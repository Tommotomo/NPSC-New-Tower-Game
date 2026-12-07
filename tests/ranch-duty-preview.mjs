import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {initialCats} from '../dist/game/cats.js';
import {RANCH_HAY} from '../dist/game/ranch-data.js';
import {adoptLivestock, assignDutyPet, feedLivestock, removeDutyPet, ranchViewData} from '../dist/game/ranch.js';
import {ranchView, resetRanchDutyPreview} from '../dist/ui/ranch.js';

const ASSIGNED = {coop:['cheese', 'mackerel', 'calico'], barn:['coal', 'bell', 'rust'], stable:['gull', 'willow']};
const ok = result => {assert.equal(result.ok, true, result.reason); return result;};
const ranch = state => state.tower.yard.ranch;

function controlRandom(t, initial = 0) {
  let value = initial;
  const original = Math.random;
  Math.random = () => value;
  resetRanchDutyPreview();
  t.after(() => {Math.random = original; resetRanchDutyPreview();});
  return next => {value = next;};
}

function fixture(id = 'ranch-duty-preview-a') {
  const state = createGame({name:'목장 당번 검수', sheet:{level:'1'}});
  state.id = id;
  state.place = 'tower0';
  const floors = Array.from({length:22}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:21, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 20), observedFloors:floors.slice(1).filter(floor => floor <= 20),
    hornObserved:true, cats:initialCats(id)});
  state.field.coins = 5000;
  state.tower.cats.owned = [...Object.values(ASSIGNED).flat(), 'cream']
    .map(petId => ({id:petId, points:5, fedDay:null, firsts:[], minutes:0}));
  ranch(state).builds = {coop:3, barn:3, stable:3};
  for (const [zone, ids] of Object.entries(ASSIGNED)) for (const petId of ids) ok(assignDutyPet(state, zone, petId));
  ok(adoptLivestock(state, 'chicken', 'Orpington'));
  ok(adoptLivestock(state, 'horse', 'DappleGrey'));
  state.items[RANCH_HAY.id] = 10;
  validateRecord(state);
  return state;
}

function actors(html) {
  return [...html.matchAll(/<span\b[^>]*class="yard-duty-cat"[^>]*>/gu)].map(([tag]) => ({
    id:tag.match(/data-ranch-duty="([^"]+)"/u)?.[1],
    zone:tag.match(/data-ranch-duty-zone="([^"]+)"/u)?.[1],
  }));
}
const preview = (state, options = {}) => (options.facility ? [options.facility] : Object.keys(ASSIGNED))
  .flatMap(facility => actors(ranchView(state, {...options, facility})));

test('the pasture shows at most one assigned pet per facility while preserving the true assignment count', t => {
  controlRandom(t);
  const state = fixture(), shown = preview(state);
  assert.equal(shown.length, 3);
  assert.equal(new Set(shown.map(row => row.zone)).size, 3);
  for (const row of shown) assert.ok(ASSIGNED[row.zone].includes(row.id));
  assert.ok(!shown.some(row => row.id === 'cream'), 'an unassigned pet is never selected');
  for (const [facility, assigned] of Object.entries(ASSIGNED)) {
    const html = ranchView(state, {facility});
    assert.equal(actors(html).length, 1, 'only the current facility representative appears');
    assert.ok(html.includes(`당번 ${assigned.length}마리`), 'the label reports all helpers assigned to this facility');
  }
});

test('selection and feeding rerenders keep the same preview for the whole viewing session', t => {
  const roll = controlRandom(t);
  const state = fixture(), first = preview(state);
  roll(0.999999);
  const chicken = ranch(state).animals[0], horse = ranch(state).animals[1];
  assert.deepEqual(preview(state, {selected:horse.uid, sub:'process'}), first);
  ok(feedLivestock(state, chicken.uid));
  assert.deepEqual(preview(state, {selected:chicken.uid, facility:'coop'}), first.filter(row => row.zone === 'coop'));
  assert.deepEqual(preview(state), first);
});

test('reset starts a new draw instead of reusing the previous facility representatives', t => {
  const roll = controlRandom(t);
  const state = fixture(), first = preview(state);
  for (const row of first) assert.equal(row.id, ASSIGNED[row.zone][0]);
  roll(0.999999);
  resetRanchDutyPreview();
  const second = preview(state);
  for (const row of second) assert.equal(row.id, ASSIGNED[row.zone].at(-1));
  assert.notDeepEqual(second, first);
});

test('empty facilities show no representative and can select a newly assigned pet later', t => {
  controlRandom(t);
  const state = fixture();
  preview(state);
  for (const id of [...ASSIGNED.coop]) ok(removeDutyPet(state, id));
  const reduced = preview(state);
  assert.equal(reduced.length, 2);
  assert.ok(!reduced.some(row => row.zone === 'coop'));
  ok(assignDutyPet(state, 'coop', 'cheese'));
  assert.equal(preview(state).find(row => row.zone === 'coop').id, 'cheese');
  for (const ids of Object.values(ranch(state).duties)) for (const id of [...ids]) ok(removeDutyPet(state, id));
  assert.deepEqual(preview(state), []);
});

test('removing the displayed pet selects another valid assignee, but adding a candidate does not reroll it', t => {
  const roll = controlRandom(t);
  const state = fixture();
  assert.equal(preview(state).find(row => row.zone === 'coop').id, 'cheese');
  roll(0.999999);
  ok(removeDutyPet(state, 'cheese'));
  const replacement = preview(state).find(row => row.zone === 'coop');
  assert.equal(replacement.id, 'calico');
  ok(assignDutyPet(state, 'coop', 'cream'));
  assert.deepEqual(preview(state).find(row => row.zone === 'coop'), replacement);
});

test('random display choices do not change the save, full assignments, production or travel effects', t => {
  const roll = controlRandom(t);
  const state = fixture(), before = JSON.stringify(state), effects = structuredClone(ranchViewData(state));
  for (const value of [0, 0.45, 0.999999]) {
    roll(value);
    resetRanchDutyPreview();
    preview(state);
    assert.equal(JSON.stringify(state), before);
    assert.deepEqual(ranchViewData(state), effects);
  }
});

test('different slots retain independent previews and a restored copy keeps its slot’s selection', t => {
  const roll = controlRandom(t);
  const first = fixture('ranch-preview-slot-a'), firstShown = preview(first);
  roll(0.999999);
  const second = fixture('ranch-preview-slot-b'), secondShown = preview(second);
  assert.notDeepEqual(secondShown, firstShown);
  assert.deepEqual(preview(first), firstShown);
  const loaded = restoreRecord(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(preview(loaded), firstShown);
  assert.deepEqual(preview(second), secondShown);
});
