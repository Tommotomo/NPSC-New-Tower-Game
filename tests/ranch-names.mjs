import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {captureTurnDomain, mergeTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {catSignFloors} from '../dist/game/cats.js';
import {DAY_MIN, INCUBATE_MIN} from '../dist/game/ranch-data.js';
import {RANCH_PET_NAMES, pickRanchName} from '../dist/game/ranch-names.js';
import {
  adoptLivestock, animalStatus, claimIncubation, livestockDisplayName, ranchPromptContext, ranchViewData,
  renameLivestock, startIncubation, validRanch,
} from '../dist/game/ranch.js';
import {ranchView} from '../dist/ui/ranch.js';

const HANGUL_NAME = /^[가-힣]+$/u;
const ranch = state => state.tower.yard.ranch;
const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const later = (state, minutes) => {state.clock = {...state.clock, elapsedMinutes:state.clock.elapsedMinutes + minutes};};
const ok = result => {assert.equal(result.ok, true, result.reason); return result;};
const denied = (state, action) => {
  const before = JSON.stringify(state);
  const result = action();
  assert.equal(result.ok, false);
  assert.ok(result.reason);
  assert.equal(JSON.stringify(state), before, 'a rejected name change leaves the entire save untouched');
};

function fixture() {
  const state = createGame({name:'목장 이름 검수', sheet:{level:'1'}});
  state.id = 'ranch-names-test-slot';
  state.place = 'tower0';
  const floors = Array.from({length:22}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:21, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 20), observedFloors:floors.slice(1).filter(floor => floor <= 20), hornObserved:true});
  state.tower.cats.signs = catSignFloors(state.id);
  state.field.coins = 5000;
  state.clock = {...state.clock, elapsedMinutes:10 * DAY_MIN};
  ranch(state).builds = {coop:3, barn:3, stable:3};
  validateRecord(state);
  return state;
}

const adopt = (state, species = 'chicken', breed = 'Orpington', name = null) => ok(adoptLivestock(state, species, breed, name)).animal;
const legacy = (uid, species = 'chicken', breed = 'Orpington', name = breed) => ({uid, species, breed, name,
  bornAt:0, lastProduceAt:0, boost:0, fedDay:-1, ...(species === 'horse' ? {tack:{bridle:false, saddle:false}} : {})});

test('the ranch name pool contains hundreds of unique Korean-written local and Western names', () => {
  assert.ok(RANCH_PET_NAMES.length >= 300);
  assert.equal(new Set(RANCH_PET_NAMES).size, RANCH_PET_NAMES.length);
  assert.ok(RANCH_PET_NAMES.every(name => name === name.normalize('NFC') && HANGUL_NAME.test(name) && name.length <= 20));
  for (const name of ['보리', '두부', '나비', '루나', '찰리', '테디', '마일로']) assert.ok(RANCH_PET_NAMES.includes(name), name);
});

test('fixed seeds reach every candidate and selecting an unused name is deterministic', () => {
  const seen = new Set();
  for (let index = 0; index < 20_000; index++) seen.add(pickRanchName('ranch-name-coverage-' + index));
  assert.deepEqual([...seen].sort(), [...RANCH_PET_NAMES].sort());
  const used = [];
  for (let index = 0; index < 30; index++) {
    const before = [...used];
    const name = pickRanchName('one-ranch-seed', used);
    assert.equal(pickRanchName('one-ranch-seed', [...used]), name);
    assert.deepEqual(used, before, 'the caller’s list is not mutated');
    assert.ok(RANCH_PET_NAMES.includes(name) && !used.includes(name));
    used.push(name);
  }
});

test('successive animals of the same breed receive different names stored once at adoption', () => {
  let state = fixture();
  const animals = [adopt(state), adopt(state), adopt(state)];
  assert.equal(new Set(animals.map(animal => animal.uid)).size, 3);
  assert.equal(new Set(animals.map(animal => animal.name)).size, 3);
  assert.ok(animals.every(animal => HANGUL_NAME.test(animal.name) && RANCH_PET_NAMES.includes(animal.name)));
  const expected = structuredClone(ranch(state).animals);
  const html = ranchView(state, {selected:animals[1].uid, facility:'coop'});
  assert.equal(ranchView(state, {selected:animals[1].uid, facility:'coop'}), html);
  assert.deepEqual(ranch(state).animals, expected, 'rendering never rerolls a saved name');
  state = reload(state);
  assert.deepEqual(ranch(state).animals, expected);
  assert.deepEqual(ranchViewData(state).animals.map(animal => animal.name), expected.map(animal => animal.name));
});

test('hatching creates one Korean name which survives later saves and failed duplicate claims', () => {
  let state = fixture();
  state.items['item.ranch.dino-egg'] = 1;
  ok(startIncubation(state, 'Dragon'));
  later(state, INCUBATE_MIN);
  state = reload(state);
  const animal = ok(claimIncubation(state)).animal;
  assert.ok(HANGUL_NAME.test(animal.name) && RANCH_PET_NAMES.includes(animal.name));
  const expected = structuredClone(animal);
  state = reload(state);
  assert.deepEqual(ranch(state).animals.find(row => row.uid === animal.uid), expected);
  assert.equal(animalStatus(state, ranch(state).animals[0]).name, animal.name);
  denied(state, () => claimIncubation(state));
});

test('explicit adoption and renaming preserve a chosen name even when it equals the breed id', () => {
  let state = fixture();
  const first = adopt(state, 'chicken', 'Orpington', '  Orpington  ');
  const second = adopt(state);
  assert.equal(first.nameCustom, true);
  assert.equal(livestockDisplayName(state, first), 'Orpington');
  ok(renameLivestock(state, second.uid, 'Orpington'));
  assert.equal(second.nameCustom, true);
  state = reload(state);
  assert.ok(ranch(state).animals.every(animal => animalStatus(state, animal).name === 'Orpington'));
});

test('rename normalizes trim and NFC, accepts twenty characters, and changes no gameplay state', () => {
  const state = fixture();
  const animal = adopt(state, 'horse', 'DappleGrey');
  animal.tack = {bridle:true, saddle:true};
  animal.boost = 123;
  animal.fedDay = 9;
  const withoutNameAndJournal = value => {
    const copy = structuredClone(value);
    for (const row of ranch(copy).animals) {delete row.name; delete row.nameCustom;}
    delete copy.tower.yard.log;
    return copy;
  };
  const before = withoutNameAndJournal(state);
  ok(renameLivestock(state, animal.uid, '  ' + '보리'.normalize('NFD') + '  '));
  assert.equal(animal.name, '보리');
  assert.equal(animal.nameCustom, true);
  assert.deepEqual(withoutNameAndJournal(state), before, 'coins, items, time, production, tack, stats and UID stay unchanged');
  ok(renameLivestock(state, animal.uid, '가'.repeat(20)));
  assert.equal(animal.name.length, 20);
  validateRecord(state);
});

test('invalid or unknown-animal name changes are rejected without partial mutation', () => {
  const state = fixture(), animal = adopt(state);
  for (const name of ['', '   ', null, 42, '가'.repeat(21), '<이름>', '보\n리', '보\u0000리', '보\u200b리']) {
    denied(state, () => renameLivestock(state, animal.uid, name));
  }
  denied(state, () => renameLivestock(state, 'missing-animal', '보리'));
});

test('pending scenes, combat and a locked ranch prevent renaming', () => {
  for (const mode of ['pending', 'combat', 'locked']) {
    const state = fixture(), animal = adopt(state);
    if (mode === 'pending') state.pendingReply = {id:'rename-pending'};
    if (mode === 'combat') {
      state.place = 'tower21';
      state.tower.activeFloor = 21;
      state.tower.combatRules.encounters[21] = {version:5, engaged:true};
    }
    if (mode === 'locked') state.tower.clearedFloors = state.tower.clearedFloors.filter(floor => floor !== 15);
    denied(state, () => renameLivestock(state, animal.uid, '보리'));
  }
});

test('the rename form targets the selected UID, escapes its current name and disables pending input', () => {
  const state = fixture(), first = adopt(state), second = adopt(state);
  const originalFirst = structuredClone(first);
  const name = '보리 "콩" & 달';
  ok(renameLivestock(state, second.uid, name));
  assert.deepEqual(first, originalFirst);
  const closed = ranchView(state, {selected:second.uid, facility:'coop'});
  assert.ok(!closed.includes('data-ranch-rename='), 'rename form stays behind the manage popover until opened');
  assert.match(closed, /data-act="ranch-more" data-id="menu" aria-haspopup="menu" aria-expanded="false"/u);
  const html = ranchView(state, {selected:second.uid, facility:'coop', more:'rename'});
  const form = html.match(/<form class="[^"]*" data-ranch-rename="[^"]+">[\s\S]*?<\/form>/u)?.[0];
  assert.ok(form);
  assert.ok(form.includes(`data-ranch-rename="${second.uid}"`));
  assert.ok(form.includes(`data-act="ranch-rename" data-id="${second.uid}"`));
  assert.ok(form.includes('name="ranch-name"'));
  assert.ok(form.includes('value="보리 &quot;콩&quot; &amp; 달"'));
  assert.ok(!form.includes(`value="${name}"`));
  state.pendingReply = {id:'rename-pending'};
  const pending = ranchView(state, {selected:second.uid, facility:'coop', more:'rename'});
  assert.match(pending, /<input[^>]*name="ranch-name"[^>]* disabled/u);
  assert.match(pending, /<button[^>]*data-act="ranch-rename"[^>]* disabled/u);
});

test('legacy automatic breed names project Korean names without rewriting old records or checkpoints', () => {
  let state = fixture();
  ranch(state).animals.push(legacy('legacy-chicken'), legacy('legacy-horse', 'horse', 'DappleGrey'),
    legacy('legacy-custom', 'chicken', 'Orpington', 'White Star'));
  advanceScene(state, {kind:'act', text:'목장의 동물들을 살핀다.', expectedTurn:state.turn}, false);
  const originalAnimals = structuredClone(ranch(state).animals), checkpoints = structuredClone(state.turnCheckpoints);
  const names = ranchViewData(state).animals.map(animal => animal.name);
  assert.ok(HANGUL_NAME.test(names[0]) && HANGUL_NAME.test(names[1]));
  assert.equal(names[2], 'White Star');
  assert.ok(ranchPromptContext(state).includes(names[1]), 'the horse’s scene description uses its projected name');
  for (const facility of ['coop', 'barn', 'stable']) ranchView(state, {facility});
  assert.deepEqual(ranch(state).animals, originalAnimals);
  assert.deepEqual(state.turnCheckpoints, checkpoints);
  state = reload(state);
  assert.deepEqual(ranch(state).animals, originalAnimals);
  assert.deepEqual(state.turnCheckpoints, checkpoints);
  assert.deepEqual(ranchViewData(state).animals.map(animal => animal.name), names);
  const imported = structuredClone(state);
  imported.id = 'ranch-imported-into-another-slot';
  assert.deepEqual(ranchViewData(reload(imported)).animals.map(animal => animal.name), names,
    'importing the backup into another slot preserves legacy projected names');
  validateRecord(state);
});

test('a projected legacy name remains stable when other livestock are adopted or renamed', () => {
  const state = fixture(), original = legacy('legacy-stable');
  ranch(state).animals.push(original);
  const before = livestockDisplayName(state, original);
  const newcomer = adopt(state);
  ok(renameLivestock(state, newcomer.uid, '새친구'));
  assert.equal(livestockDisplayName(state, original), before);
  assert.equal(original.name, 'Orpington');
});

test('formerly valid custom save names remain intact and are escaped when displayed', () => {
  const state = fixture(), original = legacy('legacy-special', 'chicken', 'Orpington', '장군 <&>');
  ranch(state).animals.push(original);
  assert.equal(validRanch(ranch(state)), true);
  const loaded = reload(state);
  assert.equal(ranch(loaded).animals[0].name, original.name);
  assert.equal(livestockDisplayName(loaded, ranch(loaded).animals[0]), original.name);
  const html = ranchView(loaded, {selected:original.uid, facility:'coop'});
  assert.ok(html.includes('장군 &lt;&amp;&gt;'));
  assert.ok(!html.includes('<strong>장군 <&></strong>'));
  validateRecord(loaded);
});

test('a saved rename rewinds with its turn and restores the original name and source metadata', () => {
  let state = fixture();
  const animal = adopt(state), original = structuredClone(animal);
  advanceScene(state, {kind:'act', text:'동물 곁에 앉는다.', expectedTurn:state.turn}, false);
  const beforeMenu = captureTurnDomain(state);
  ok(renameLivestock(state, animal.uid, '달빛'));
  mergeTurnCheckpoint(state, beforeMenu);
  state = reload(state);
  assert.equal(ranch(state).animals.find(row => row.uid === animal.uid).name, '달빛');
  const target = turnRewindTarget(state, state.turn);
  assert.ok(target);
  rewindToBeforeTurn(state, target);
  assert.deepEqual(ranch(state).animals.find(row => row.uid === animal.uid), original);
  validateRecord(reload(state));
});
