import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {initialCats, catDuties, rehomeAnimal, reclaimAnimal} from '../dist/game/cats.js';
import {gardenPlots, plantSeed, waterPlot} from '../dist/game/yard.js';
import {YARD_ZONE_CROPS} from '../dist/game/yard-data.js';
import {backyardWindowView, resetGardenDutyPreview} from '../dist/ui/yard.js';

const GARDEN_FAMILIES = ['fetch', 'lap', 'hunter', 'lead'];
const DEFAULT_PETS = ['cheese', 'calico', 'mackerel', 'rust', 'coal'];
const RECIPIENT = {kind:'extra', name:'텃밭 돌보미', place:'tower0'};
const ok = result => {assert.equal(result.ok, true, result.reason); return result;};
const pet = id => ({id, points:5, fedDay:null, firsts:[], minutes:0});

function controlRandom(t, initial = 0) {
  let value = initial, calls = 0;
  const original = Math.random;
  Math.random = () => {calls++; return value;};
  resetGardenDutyPreview();
  t.after(() => {Math.random = original; resetGardenDutyPreview();});
  return {roll:next => {value = next;}, calls:() => calls};
}

function fixture(ids = DEFAULT_PETS, id = 'garden-preview-slot-a') {
  const state = createGame({name:'텃밭 당번 검수', sheet:{level:'1'}});
  state.id = id;
  state.place = 'tower0';
  const floors = Array.from({length:22}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:21, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 20), observedFloors:floors.slice(1).filter(floor => floor <= 20),
    hornObserved:true, cats:initialCats(id)});
  state.tower.cats.owned = ids.map(pet);
  validateRecord(state);
  return state;
}

function preview(state, options = {}) {
  const html = backyardWindowView(state, {tab:'garden', ...options});
  return [...html.matchAll(/<span\b[^>]*class="yard-duty-cat"[^>]*>/gu)].map(([tag]) => ({
    id:tag.match(/data-pet-id="([^"]+)"/u)?.[1],
    family:tag.match(/data-duty="([^"]+)"/u)?.[1],
  }));
}
const ids = rows => rows.map(row => row.id);

test('the garden draws one to three distinct representatives only from its four actual helper duties', t => {
  const random = controlRandom(t);
  const state = fixture(), duties = catDuties(state);
  const one = preview(state);
  assert.equal(one.length, 1);
  random.roll(0.999999);
  resetGardenDutyPreview();
  const three = preview(state);
  assert.equal(three.length, 3);
  assert.equal(new Set(ids(three)).size, 3);
  for (const row of three) {
    assert.ok(GARDEN_FAMILIES.includes(row.family));
    assert.equal(duties[row.family].id, row.id);
  }
  assert.ok(!three.some(row => row.id === 'coal'), 'a non-garden duty is not an appearance candidate');
});

test('zero, one and two available candidates respect their limits, and an empty view consumes no draw', t => {
  const random = controlRandom(t, 0.999999);
  const empty = fixture([], 'empty-garden');
  const before = random.calls();
  assert.deepEqual(preview(empty), []);
  assert.equal(random.calls(), before);
  empty.tower.cats.owned.push(pet('cheese'));
  assert.deepEqual(ids(preview(empty)), ['cheese'], 'an initially empty session can acquire its first candidate');
  const one = fixture(['cheese'], 'one-garden');
  const two = fixture(['cheese', 'calico'], 'two-garden');
  assert.equal(preview(one).length, 1);
  assert.equal(preview(two).length, 2);
});

test('plot selection, watering and save restoration keep the same garden helpers without redrawing', t => {
  const random = controlRandom(t, 0.999999);
  const state = fixture(), seed = YARD_ZONE_CROPS[0].seed.id;
  state.items[seed] = 1;
  plantSeed(state, 0, seed);
  const first = preview(state, {plot:0}), draws = random.calls();
  random.roll(0);
  assert.deepEqual(preview(state, {plot:1}), first);
  waterPlot(state, 0);
  assert.deepEqual(preview(state, {plot:0}), first);
  const restored = restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(preview(restored, {plot:2}), first);
  assert.equal(random.calls(), draws, 'unchanged candidates do not consume new random draws');
});

test('slots keep independent selections and resetting starts a fresh garden preview', t => {
  const random = controlRandom(t);
  const a = fixture(DEFAULT_PETS, 'garden-slot-a'), aShown = preview(a);
  random.roll(0.999999);
  const b = fixture(DEFAULT_PETS, 'garden-slot-b'), bShown = preview(b);
  assert.equal(aShown.length, 1);
  assert.equal(bShown.length, 3);
  assert.deepEqual(preview(a), aShown);
  assert.deepEqual(preview(b), bShown);
  resetGardenDutyPreview();
  assert.equal(preview(a).length, 3);
});

test('departed candidates are replaced while valid selections and the original target size are retained', t => {
  controlRandom(t, 0.999999);
  const state = fixture(), first = preview(state);
  const removed = first[0].id;
  ok(rehomeAnimal(state, removed, RECIPIENT));
  const replacement = preview(state);
  assert.equal(replacement.length, 3);
  assert.ok(!ids(replacement).includes(removed));
  for (const kept of first.slice(1)) assert.ok(ids(replacement).includes(kept.id));
  const survivor = replacement[0].id;
  for (const rec of [...state.tower.cats.owned]) if (rec.id !== survivor) ok(rehomeAnimal(state, rec.id, RECIPIENT));
  assert.deepEqual(ids(preview(state)), [survivor]);
  for (const rec of [...state.tower.cats.homes]) ok(reclaimAnimal(state, rec.id));
  const replenished = preview(state);
  assert.equal(replenished.length, 3, 'the earlier three-pet target returns when candidates return');
  assert.ok(ids(replenished).includes(survivor));
  assert.equal(new Set(ids(replenished)).size, 3);
});

test('previews leave real garden bonuses and state untouched and exclude travelling or rehomed pets', t => {
  const random = controlRandom(t);
  const state = fixture(), seed = YARD_ZONE_CROPS[0].seed.id;
  state.items[seed] = 1;
  plantSeed(state, 0, seed);
  const before = JSON.stringify(state), duties = structuredClone(catDuties(state)), plots = structuredClone(gardenPlots(state));
  assert.equal(preview(state).length, 1);
  random.roll(0.999999);
  resetGardenDutyPreview();
  assert.equal(preview(state).length, 3);
  assert.equal(JSON.stringify(state), before);
  assert.deepEqual(catDuties(state), duties);
  assert.deepEqual(gardenPlots(state), plots);
  assert.ok(GARDEN_FAMILIES.every(family => catDuties(state)[family]), 'all four actual bonuses still apply');
  state.tower.cats.active = {id:'rust', since:state.clock.elapsedMinutes};
  ok(rehomeAnimal(state, 'calico', RECIPIENT));
  const reduced = preview(state);
  assert.equal(reduced.length, 2);
  assert.ok(!ids(reduced).some(id => ['rust', 'calico'].includes(id)));
  validateRecord(state);
});
