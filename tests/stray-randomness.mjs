import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {CATS, SPECIES, STRAY_NAMES, STRAY_TEMPERS, STRAY_FOODS, STRAY_SKILL_POOL, knownSheet} from '../dist/game/cat-data.js';
import {initialCats, strayHere, catsHere, animalEntry, VISIT_SLOT} from '../dist/game/cats.js';
import {catWindowView} from '../dist/ui/cats.js';

const SPECIES_IDS = ['cat', 'dog'];
const SAMPLE_SEEDS = 12;
const SLOTS_PER_SEED = 10_000;
const sorted = values => [...values].sort();
const bump = (map, key) => map.set(key, (map.get(key) || 0) + 1);
const phenotype = entry => ({species:entry.species, sheet:entry.sheet, name:entry.name,
  skill:entry.skill, temper:entry.temper, food:entry.food.id});
let sampled;

function census() {
  if (sampled) return sampled;
  const bySpecies = Object.fromEntries(SPECIES_IDS.map(species => [species, {
    count:0, sheets:new Map(), names:new Set(), tempers:new Set(), skills:new Set(), foods:new Set(), voidCount:0, first:null, voidFirst:null,
  }]));
  // The public encounter API needs only an open nest and an owned first pet.
  // Reuse that small state for 120,000 deterministic encounters, without replaying a save each time.
  const state = {id:'', place:'bellgate', tower:{clearedFloors:[10], cats:{owned:[{id:'cheese'}]}}, clock:{elapsedMinutes:0}};
  for (let seed = 0; seed < SAMPLE_SEEDS; seed++) {
    state.id = 'stray-census-' + seed;
    for (let slot = 0; slot < SLOTS_PER_SEED; slot++) {
      const entry = strayHere(state, slot * VISIT_SLOT);
      if (!entry) continue;
      assert.ok(SPECIES_IDS.includes(entry.species), 'registered species');
      assert.ok(knownSheet(entry.sheet) && entry.sheet.startsWith(entry.species + '/'), 'valid species appearance');
      const seen = bySpecies[entry.species];
      seen.count++;
      bump(seen.sheets, entry.sheet);
      seen.names.add(entry.name);
      seen.tempers.add(entry.temper);
      seen.skills.add(entry.skill);
      seen.foods.add(entry.food.id);
      seen.first ??= {id:state.id, slot, entry};
      if (entry.sheet.endsWith('Void')) {
        seen.voidCount++;
        seen.voidFirst ??= {id:state.id, slot, entry};
      }
    }
  }
  return sampled = bySpecies;
}

function fixture({id = 'stray-stability-slot', slot = 0} = {}) {
  const state = createGame({name:'떠돌이 검수', sheet:{level:'1'}});
  state.id = id;
  state.place = 'bellgate';
  const floors = Array.from({length:11}, (_, index) => index);
  state.visited = [...new Set([...state.visited, 'bellgate', ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:null, highestFloor:10, exploredFloors:floors,
    clearedFloors:floors, observedFloors:floors.slice(1), hornObserved:true, cats:initialCats(id)});
  state.tower.cats.owned.push({id:'cheese', points:0, fedDay:null, firsts:[], minutes:0});
  state.clock = {...state.clock, elapsedMinutes:slot * VISIT_SLOT};
  validateRecord(state);
  return state;
}

test('fixed encounter seeds produce both species near 50/50', t => {
  const seen = census();
  const total = seen.cat.count + seen.dog.count;
  assert.ok(total > 30_000, 'the town sample has enough actual visitors');
  const fraction = seen.cat.count / total;
  // Wide bounds on fixed inputs catch a biased species gate without a flaky statistical test.
  assert.ok(fraction > 0.45 && fraction < 0.55, 'cat share ' + fraction);
  t.diagnostic(`120000 encounter slots: cats=${seen.cat.count}, dogs=${seen.dog.count}`);
});

for (const species of SPECIES_IDS) {
  test(`${species}: every registered appearance, including every Void, is reachable without a rarity gate`, () => {
    const seen = census()[species];
    const expected = SPECIES[species].sheets.map(sheet => species + '/' + sheet);
    assert.deepEqual(sorted(seen.sheets.keys()), sorted(expected), 'all appearance sheets are available');
    const mean = seen.count / expected.length;
    // All registered sheets share one uniform pool. The sample is fixed and these
    // generous bounds also reject severe weighting of a breed or an individual coat.
    for (const [sheet, count] of seen.sheets) {
      assert.ok(count > mean * 0.35 && count < mean * 1.9, `${sheet}: ${count}, mean ${mean.toFixed(1)}`);
    }
    const expectedVoid = expected.filter(sheet => sheet.endsWith('Void')).length / expected.length;
    if (expectedVoid > 0) {
      assert.ok(seen.voidCount > 0, 'Void can occur in this species');
      assert.ok(Math.abs(seen.voidCount / seen.count - expectedVoid) < 0.025, 'Void shares the same appearance pool');
    }
  });

  test(`${species}: all names, temperaments, talents and favourite foods remain available`, () => {
    const seen = census()[species];
    assert.deepEqual(sorted(seen.names), sorted(STRAY_NAMES[species]), 'all registered species names');
    assert.deepEqual(sorted(seen.tempers), sorted(STRAY_TEMPERS), 'all 10 temperaments');
    assert.deepEqual(sorted(seen.skills), sorted(new Set(STRAY_SKILL_POOL)), 'all tower and ranch talents');
    assert.deepEqual(sorted(seen.foods), sorted(STRAY_FOODS.map(food => food.id)), 'all 6 foods');
  });

  test(`${species}: one visitor survives UI re-queries and save restoration unchanged throughout its slot`, () => {
    const sample = census()[species].voidFirst || census()[species].first;
    assert.ok(sample, 'a visitor is available for this species');
    let state = fixture(sample);
    const entry = strayHere(state);
    assert.deepEqual(entry, sample.entry);
    const before = JSON.stringify(state);
    const html = catWindowView(state, {species});
    assert.ok(html.includes(`data-sheet="${entry.sheet}"`), 'the recruitment UI shows this exact appearance');
    assert.equal(catWindowView(state, {species}), html);
    assert.deepEqual(catsHere(state).find(row => row.id === entry.id), entry);
    assert.deepEqual(strayHere(state), entry);
    assert.equal(JSON.stringify(state), before, 'viewing cannot reroll or mutate an encounter');
    state = restoreRecord(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(strayHere(state), entry);
    assert.deepEqual(strayHere(state, (sample.slot + 1) * VISIT_SLOT - 1), entry, 'the whole six-hour slot is stable');
    validateRecord(state);
  });

  test(`${species}: adopting a stray persists its full identity after the encounter expires`, () => {
    const sample = census()[species].voidFirst || census()[species].first;
    assert.ok(sample);
    let state = fixture(sample);
    const entry = strayHere(state), expected = phenotype(entry);
    state.items[entry.food.id] = 1;
    const actionId = 'bellgate-cat-treat-' + entry.id;
    const action = cityActions(state).find(row => row.id === actionId);
    assert.ok(action && !action.blocked, action?.blocked || 'the visitor can be adopted');
    advanceScene(state, {kind:'discover', discovery:actionId, expectedTurn:state.turn}, true);
    state = restoreRecord(structuredClone(state));
    finishScene(state, state.pendingReply.id);
    const owned = state.tower.cats.owned.find(row => row.id === entry.id);
    assert.deepEqual(owned.stray, expected, 'adoption captures every generated trait');
    state.clock = {...state.clock, elapsedMinutes:state.clock.elapsedMinutes + VISIT_SLOT * 37};
    state = restoreRecord(JSON.parse(JSON.stringify(state)));
    assert.deepEqual(phenotype(animalEntry(state, entry.id)), expected);
    assert.deepEqual(state.tower.cats.owned.find(row => row.id === entry.id).stray, expected);
    validateRecord(state);
  });
}

test('existing saved stray identities are independent of the current encounter generator', () => {
  let state = fixture();
  const snapshots = SPECIES_IDS.map((species, index) => ({id:'sold' + species, points:0, fedDay:null, firsts:[], minutes:0,
    stray:{species, sheet:species + '/' + (SPECIES[species].sheets.find(sheet => sheet.endsWith('Void')) || SPECIES[species].sheets[0]),
      name:STRAY_NAMES[species][index], skill:CATS[index].id, temper:STRAY_TEMPERS[index], food:STRAY_FOODS[index].id}}));
  state.tower.cats.owned.push(...structuredClone(snapshots));
  state.clock = {...state.clock, elapsedMinutes:VISIT_SLOT * 8000};
  state = restoreRecord(JSON.parse(JSON.stringify(state)));
  for (const snapshot of snapshots) {
    assert.deepEqual(phenotype(animalEntry(state, snapshot.id)), snapshot.stray);
    assert.deepEqual(state.tower.cats.owned.find(row => row.id === snapshot.id), snapshot);
  }
  validateRecord(state);
});
