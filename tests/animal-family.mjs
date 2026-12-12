import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {completedSceneTarget, replaceCompletedScene} from '../dist/game/completed-scene.js';
import {animalFamilyPromptContext} from '../dist/game/animal-family-context.js';
import {characterMemoriesForPrompt} from '../dist/game/chapter-memory.js';
import {correctWorldClock} from '../dist/game/world-clock.js';
import {catWindowView} from '../dist/ui/cats.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {captureTurnDomain, mergeTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {STRAY_NAMES, STRAY_TEMPERS, STRAY_FOODS} from '../dist/game/cat-data.js';
import {
  initialCats, validCats, animalEntry, catDisplayName, catRoster, catsHere, catActions, catDuties, catMealBonus,
  activeCat, releaseCat, rehomeAnimal, reclaimAnimal, startAnimalBreeding, cancelAnimalBreeding, claimAnimalBirth,
  animalFamilyView, strayHere, VISIT_SLOT,
} from '../dist/game/cats.js';

const DAY = 24 * 60;
const EXTRA = {kind:'extra', name:'뒤뜰 돌보미', place:'tower0'};
const owned = (state, id) => state.tower.cats.owned.find(row => row.id === id);
const homes = state => state.tower.cats.homes || [];
const collected = state => state.tower.cats.owned.length + homes(state).length;
const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const later = (state, minutes) => {state.clock = {...state.clock, elapsedMinutes:state.clock.elapsedMinutes + minutes};};
const phenotype = entry => ({species:entry.species, sheet:entry.sheet, name:entry.name,
  skill:entry.skill, temper:entry.temper, food:entry.food.id});
const ok = result => {assert.equal(result.ok, true, result.reason); return result;};
const denied = (state, action) => {
  const before = JSON.stringify(state);
  const result = action();
  assert.equal(result.ok, false);
  assert.ok(result.reason);
  assert.equal(JSON.stringify(state), before, 'a rejected action leaves the save untouched');
  return result;
};

function fixture(ids = ['cheese', 'mackerel', 'calico', 'bori', 'dubu']) {
  const state = createGame({name:'동물 가족 검수', sheet:{level:'1'}});
  state.id = 'animal-family-test-slot';
  state.place = 'tower0';
  const floors = Array.from({length:11}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:10, exploredFloors:floors,
    clearedFloors:floors, observedFloors:floors.slice(1), hornObserved:true, cats:initialCats(state.id)});
  state.tower.cats.owned = ids.map(id => ({id, points:15, fedDay:null, firsts:[], minutes:0}));
  state.clock = {...state.clock, elapsedMinutes:10 * DAY};
  validateRecord(state);
  return state;
}

function ready(state, left = 'cheese', right = 'mackerel') {
  ok(startAnimalBreeding(state, left, right));
  later(state, 3 * DAY);
  return state;
}

test('old animal saves without family fields restore without losing their existing records', () => {
  const state = fixture();
  delete state.tower.cats.homes;
  delete state.tower.cats.breeding;
  const expected = structuredClone(state.tower.cats.owned);
  const restored = reload(state);
  assert.deepEqual(restored.tower.cats.owned, expected);
  assert.equal(homes(restored).length, 0);
  assert.ok(!restored.tower.cats.breeding);
  const before = JSON.stringify(restored);
  assert.deepEqual(animalFamilyView(restored, {species:'cat'}), animalFamilyView(restored, {species:'cat'}));
  assert.equal(JSON.stringify(restored), before, 'family views do not mutate an old save');
  validateRecord(restored);
});

test('rehoming an active animal preserves its bond and name, removes its effects, and reclaim restores it', () => {
  let state = fixture();
  const rec = owned(state, 'calico');
  Object.assign(rec, {nickname:'햇살', points:7, firsts:['room:7'], fedDay:9, minutes:31});
  state.tower.cats.active = {id:'calico', since:state.clock.elapsedMinutes};
  const before = structuredClone(rec), count = collected(state);
  assert.equal(catMealBonus(state), 2);
  ok(rehomeAnimal(state, 'calico', {kind:'character', name:'남라온'}));
  assert.equal(owned(state, 'calico'), undefined);
  assert.equal(activeCat(state), null);
  assert.equal(catMealBonus(state), 0);
  assert.equal(collected(state), count);
  assert.equal(catDisplayName(state, 'calico'), '햇살');
  const row = catRoster(state).find(row => row.id === 'calico');
  assert.equal(row.owned, false);
  assert.equal(row.collected, true);
  assert.equal(row.recipient.name, '남라온');
  state = reload(state);
  ok(reclaimAnimal(state, 'calico'));
  assert.deepEqual(owned(state, 'calico'), before);
  assert.equal(homes(state).length, 0);
  denied(state, () => reclaimAnimal(state, 'calico'));
  state.tower.cats.uses = {day:10, counts:{mackerel:1}};
  ok(rehomeAnimal(state, 'mackerel', EXTRA));
  ok(reclaimAnimal(state, 'mackerel'));
  assert.equal(state.tower.cats.uses.counts.mackerel, 1, 'rehoming cannot refresh a daily talent');
  validateRecord(state);
});

test('rehomed animals retain collection credit but do not perform yard duties or return as wild starters', () => {
  const state = fixture(['cheese', 'mackerel']);
  assert.equal(catDuties(state).fetch.id, 'cheese');
  ok(rehomeAnimal(state, 'cheese', EXTRA));
  assert.equal(catDuties(state).fetch, null);
  ok(rehomeAnimal(state, 'mackerel', EXTRA));
  for (let slot = 0; slot < 48; slot++) {
    later(state, VISIT_SLOT);
    assert.ok(!catsHere(state).some(row => ['cheese', 'mackerel'].includes(row.id)));
    assert.ok(!catActions(state).some(row => /-adopt-(?:cheese|mackerel)$/u.test(row.id)));
  }
  assert.equal(collected(state), 2);
  assert.equal(catRoster(state).filter(row => row.collected).length, 2);
});

test('recipient validation and duplicate operations cannot lose or duplicate an animal', () => {
  const state = fixture();
  for (const recipient of [null, {kind:'unknown', name:'돌보미'}, {kind:'extra', name:''},
    {kind:'extra', name:'<script>'}, {kind:'extra', name:state.player.name}]) {
    denied(state, () => rehomeAnimal(state, 'cheese', recipient));
  }
  ok(rehomeAnimal(state, 'cheese', EXTRA));
  assert.equal(homes(state)[0].recipient.name, EXTRA.name);
  denied(state, () => rehomeAnimal(state, 'cheese', EXTRA));
  denied(state, () => reclaimAnimal(state, 'not-owned'));
  assert.equal(collected(state), 5);
});

test('an adopted stray keeps its complete phenotype and bond when rehomed and reclaimed across saves', () => {
  let state = fixture();
  const stray = {id:'sfamily', points:8, fedDay:8, firsts:['boss:10'], minutes:55, nickname:'밤빛',
    stray:{species:'cat', sheet:'cat/SolidVoid', name:STRAY_NAMES.cat[0], skill:'cheese', temper:STRAY_TEMPERS[0], food:STRAY_FOODS[0].id}};
  state.tower.cats.owned.push(structuredClone(stray));
  const expected = phenotype(animalEntry(state, stray.id));
  ok(rehomeAnimal(state, stray.id, EXTRA));
  state = reload(state);
  assert.deepEqual(phenotype(animalEntry(state, stray.id)), expected);
  const collectionHtml = catWindowView(state, {species:'cat', tab:'collection', selected:stray.id});
  assert.ok(collectionHtml.includes('data-id="sfamily"'), 'a rehomed stray remains selectable in collection');
  assert.ok(collectionHtml.includes('data-sheet="cat/SolidVoid"'));
  assert.ok(collectionHtml.includes('밤빛'));
  assert.ok(collectionHtml.includes('다시 데려오기'));
  ok(reclaimAnimal(state, stray.id));
  assert.deepEqual(owned(state, stray.id), stray);
  validateRecord(state);
});

test('breeding requires two different owned adults of the same species with bond three', () => {
  const state = fixture();
  denied(state, () => startAnimalBreeding(state, 'cheese', 'cheese'));
  denied(state, () => startAnimalBreeding(state, 'cheese', 'bori'));
  denied(state, () => startAnimalBreeding(state, 'cheese', 'missing'));
  owned(state, 'mackerel').points = 14;
  denied(state, () => startAnimalBreeding(state, 'cheese', 'mackerel'));
  owned(state, 'mackerel').points = 15;
  ok(rehomeAnimal(state, 'mackerel', EXTRA));
  denied(state, () => startAnimalBreeding(state, 'cheese', 'mackerel'));
});

test('pending scenes and combat block all family mutations', () => {
  const cases = [
    {setup:() => {}, act:s => rehomeAnimal(s, 'cheese', EXTRA)},
    {setup:s => ok(rehomeAnimal(s, 'cheese', EXTRA)), act:s => reclaimAnimal(s, 'cheese')},
    {setup:() => {}, act:s => startAnimalBreeding(s, 'cheese', 'mackerel')},
    {setup:s => ok(startAnimalBreeding(s, 'cheese', 'mackerel')), act:s => cancelAnimalBreeding(s)},
    {setup:s => ready(s), act:s => claimAnimalBirth(s)},
  ];
  for (const mode of ['pending', 'combat']) for (const item of cases) {
    const state = fixture();
    item.setup(state);
    if (mode === 'pending') state.pendingReply = {id:'family-pending'};
    else {
      state.place = 'tower11';
      state.tower.activeFloor = 11;
      state.tower.combatRules.encounters[11] = {version:5, engaged:true};
    }
    denied(state, () => item.act(state));
  }
});

test('a running pair blocks parent release, rehoming and a second pair; cancellation keeps the cooldown', () => {
  const state = fixture();
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  denied(state, () => rehomeAnimal(state, 'cheese', EXTRA));
  assert.equal(releaseCat(state, 'mackerel'), false);
  assert.ok(owned(state, 'mackerel'));
  denied(state, () => startAnimalBreeding(state, 'bori', 'dubu'));
  ok(cancelAnimalBreeding(state));
  assert.ok(!state.tower.cats.breeding);
  denied(state, () => claimAnimalBirth(state));
  denied(state, () => startAnimalBreeding(state, 'cheese', 'mackerel'));
  later(state, 7 * DAY);
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  validateRecord(state);
});

test('birth is due after three days, inherits parent traits, and can be claimed exactly once', () => {
  let state = fixture();
  const parents = ['cheese', 'mackerel'].map(id => phenotype(animalEntry(state, id)));
  const count = collected(state), startedAt = state.clock.elapsedMinutes;
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  const reserved = structuredClone(state.tower.cats.breeding.child);
  later(state, 3 * DAY - 1);
  denied(state, () => claimAnimalBirth(state));
  later(state, 1);
  state = reload(state);
  assert.equal(collected(state), count, 'restoring a ready birth does not silently claim it');
  assert.deepEqual(state.tower.cats.breeding.child, reserved);
  const result = ok(claimAnimalBirth(state));
  const child = owned(state, result.id), entry = animalEntry(state, result.id);
  assert.ok(child);
  assert.equal(collected(state), count + 1);
  assert.equal(child.bornAt, startedAt + 3 * DAY);
  assert.deepEqual(new Set(child.parents), new Set(['cheese', 'mackerel']));
  assert.ok(entry.sheet.startsWith('cat/'));
  assert.ok(parents.some(parent => parent.skill === entry.skill));
  assert.ok(parents.some(parent => parent.food === entry.food.id));
  assert.ok(STRAY_NAMES.cat.includes(entry.name));
  assert.ok(STRAY_TEMPERS.includes(entry.temper));
  denied(state, () => claimAnimalBirth(state));
  validateRecord(state);
  const regional = ready(fixture(['frost', 'oldstar']), 'frost', 'oldstar');
  const regionalChild = ok(claimAnimalBirth(regional)).id;
  assert.ok(['loot.Z08.1', 'item.town.pure-water'].includes(animalEntry(regional, regionalChild).food.id));
  validateRecord(reload(regional));
});

test('offspring visual inherits a parent sheet about 50% of the time and otherwise resembles a parent breed or color', async () => {
  const {sheetTraits} = await import('../dist/game/cat-data.js');
  for (const [species, pair] of [['cat', ['cheese', 'mackerel']], ['dog', ['bori', 'dubu']]]) {
    let inherited = 0, random = 0;
    const trials = 80;
    for (let i = 0; i < trials; i++) {
      const s = fixture();
      s.id = `visual-mix-${species}-${i}`;
      const parentSheets = new Set(pair.map(id => animalEntry(s, id).sheet));
      const parentTraits = [...parentSheets].map(sheetTraits);
      const parentBreeds = new Set(parentTraits.map(t => t.breed).filter(Boolean));
      const parentColors = new Set(parentTraits.flatMap(t => t.colors));
      ok(startAnimalBreeding(s, pair[0], pair[1]));
      const sheet = s.tower.cats.breeding.child.stray.sheet;
      assert.ok(sheet.startsWith(species + '/'));
      if (parentSheets.has(sheet)) {
        inherited++;
      } else {
        random++;
        const t = sheetTraits(sheet);
        const matchesBreed = Boolean(t.breed && parentBreeds.has(t.breed));
        const matchesColor = t.colors.some(c => parentColors.has(c));
        assert.ok(matchesBreed || matchesColor, `${sheet} should share breed or color with parents`);
      }
    }
    assert.ok(inherited >= 24 && inherited <= 56, `${species} inherited=${inherited}/${trials}`);
    assert.ok(random >= 24 && random <= 56, `${species} random=${random}/${trials}`);
  }
});

test('a ready puppy can go directly to another home without entering the owned roster', () => {
  let state = ready(fixture(), 'bori', 'dubu');
  const count = state.tower.cats.owned.length;
  const result = ok(claimAnimalBirth(state, EXTRA));
  assert.equal(state.tower.cats.owned.length, count);
  assert.equal(owned(state, result.id), undefined);
  assert.equal(homes(state).find(row => row.id === result.id).recipient.name, EXTRA.name);
  assert.equal(animalEntry(state, result.id).species, 'dog');
  const saved = structuredClone(homes(state).find(row => row.id === result.id));
  state = reload(state);
  assert.deepEqual(homes(state).find(row => row.id === result.id), saved);
  ok(reclaimAnimal(state, result.id));
  assert.ok(owned(state, result.id));
  denied(state, () => claimAnimalBirth(state, EXTRA));
});

test('parents wait seven days from the start even after a successful birth', () => {
  const state = ready(fixture());
  ok(claimAnimalBirth(state));
  later(state, 4 * DAY - 1);
  denied(state, () => startAnimalBreeding(state, 'cheese', 'mackerel'));
  later(state, 1);
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
});

test('offspring mature after three days and cannot pair with a parent or a sibling', () => {
  const state = ready(fixture());
  const first = ok(claimAnimalBirth(state)).id;
  owned(state, first).points = 15;
  denied(state, () => startAnimalBreeding(state, first, 'calico'));
  later(state, 3 * DAY);
  ok(startAnimalBreeding(state, first, 'calico'));
  ok(cancelAnimalBreeding(state));
  later(state, 7 * DAY);
  denied(state, () => startAnimalBreeding(state, first, 'cheese'));
  ready(state);
  const second = ok(claimAnimalBirth(state)).id;
  owned(state, second).points = 15;
  later(state, 7 * DAY);
  denied(state, () => startAnimalBreeding(state, first, second));
  validateRecord(state);
});

test('saved family validation rejects duplicate ownership and missing breeding parents', () => {
  const state = fixture();
  ok(rehomeAnimal(state, 'cheese', EXTRA));
  const duplicate = structuredClone(state.tower.cats);
  duplicate.owned.push({...duplicate.homes[0]});
  assert.equal(validCats(duplicate), false);
  ok(reclaimAnimal(state, 'cheese'));
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  const orphan = structuredClone(state.tower.cats);
  orphan.owned = orphan.owned.filter(row => row.id !== 'mackerel');
  assert.equal(validCats(orphan), false);
});

test('turn rewind restores a rehomed animal and an unclaimed birth without changing the reserved child', () => {
  for (const birth of [false, true]) {
    const state = fixture();
    if (birth) ready(state);
    const beforeTurn = structuredClone(state.tower.cats);
    advanceScene(state, {kind:'act', text:'뒤뜰의 동물들을 살핀다.', expectedTurn:state.turn}, false);
    const beforeMenu = captureTurnDomain(state);
    if (birth) ok(claimAnimalBirth(state));
    else ok(rehomeAnimal(state, 'cheese', EXTRA));
    mergeTurnCheckpoint(state, beforeMenu);
    const target = turnRewindTarget(state, state.turn);
    assert.ok(target);
    rewindToBeforeTurn(state, target);
    assert.deepEqual(state.tower.cats, beforeTurn);
    validateRecord(state);
    if (birth) {
      const childId = beforeTurn.breeding.child.id;
      assert.equal(ok(claimAnimalBirth(state)).id, childId);
      assert.equal(state.tower.cats.owned.filter(row => row.id === childId).length, 1);
    }
  }
});

test('regenerating an answered scene after a menu birth cannot claim a second offspring', () => {
  const state = ready(fixture());
  advanceScene(state, {kind:'act', text:'뒤뜰에서 쉰다.', expectedTurn:state.turn}, true);
  finishScene(state, state.pendingReply.id, {provider:'test', model:'test', text:JSON.stringify({scene:[{gm:'뒤뜰의 볕이 따뜻했다.'}]})});
  const before = captureTurnDomain(state);
  const result = ok(claimAnimalBirth(state));
  mergeTurnCheckpoint(state, before);
  const count = collected(state), target = completedSceneTarget(state);
  assert.ok(target);
  assert.equal(target.mode, 'prose');
  replaceCompletedScene(state, target, {provider:'test', model:'test', text:JSON.stringify({scene:[{gm:'뒤뜰에는 부드러운 햇볕이 머물렀다.'}]})});
  assert.equal(collected(state), count);
  assert.equal(state.tower.cats.owned.filter(row => row.id === result.id).length, 1);
  denied(state, () => claimAnimalBirth(state));
  validateRecord(state);
});

test('family context includes a recipient who is present and responds to an animal nickname', () => {
  const state = fixture();
  owned(state, 'calico').nickname = '햇살';
  ok(rehomeAnimal(state, 'calico', {kind:'character', name:'남라온'}));
  const present = animalFamilyPromptContext(state, {present:['남라온']});
  assert.equal(present.rehomed.length, 1);
  assert.equal(present.rehomed[0].id, 'calico');
  assert.equal(present.rehomed[0].name, '햇살');
  assert.equal(present.rehomed[0].species, '고양이');
  assert.equal(present.rehomed[0].recipient.name, '남라온');
  assert.equal(present.rehomed[0].recipientPresent, true);
  assert.ok(present.rehomed[0].coat);
  state.place = 'bellgate';
  state.tower.activeFloor = null;
  assert.equal(animalFamilyPromptContext(state, {words:'내일 길을 떠나자.'}), null);
  const mentioned = animalFamilyPromptContext(state, {words:'햇살은 잘 지내고 있나?'});
  assert.equal(mentioned.rehomed[0].id, 'calico');
  assert.equal(mentioned.rehomed[0].recipientPresent, false, 'ownership is not physical attendance');
});

test('general animal questions keep family context bounded to eight relevant records', () => {
  const state = fixture(['cheese', 'mackerel', 'calico', 'coal', 'bell', 'rust', 'gull', 'willow', 'cream', 'bori']);
  for (const rec of [...state.tower.cats.owned]) ok(rehomeAnimal(state, rec.id, EXTRA));
  const context = animalFamilyPromptContext(state, {words:'분양한 반려동물들은 어떻게 지내?'});
  assert.equal(context.rehomed.length, 8);
  assert.equal(context.remainingRehomed, 2);
  assert.ok(context.rehomed.every(row => row.recipientPresent === false));
});

test('nursery context is shown at the nest or for animal questions without claiming a birth', () => {
  const state = fixture();
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  const count = collected(state);
  const atNest = animalFamilyPromptContext(state);
  assert.equal(atNest.nursery.parents.length, 2);
  assert.equal(atNest.nursery.remainingMinutes, 3 * DAY);
  assert.equal(atNest.nursery.child.species, '고양이');
  state.place = 'bellgate';
  state.tower.activeFloor = null;
  assert.equal(animalFamilyPromptContext(state, {words:'상점의 물건을 보자.'}), null);
  later(state, 3 * DAY);
  const before = JSON.stringify(state);
  const queried = animalFamilyPromptContext(state, {words:'새끼는 언제 맞이할 수 있어?'});
  assert.equal(queried.nursery.remainingMinutes, 0);
  assert.equal(collected(state), count);
  assert.equal(JSON.stringify(state), before, 'prompt projection does not produce a new animal');
});

test('after rehoming every owned animal, another stray can still be found and adopted', () => {
  const state = fixture(['cheese', 'mackerel']);
  for (const rec of [...state.tower.cats.owned]) ok(rehomeAnimal(state, rec.id, EXTRA));
  assert.equal(state.tower.cats.owned.length, 0);
  let visitor;
  for (let slot = 0; slot < 400 && !visitor; slot++) {
    later(state, VISIT_SLOT);
    visitor = strayHere(state);
  }
  assert.ok(visitor, 'collection history keeps stray encounters open');
  state.items[visitor.food.id] = 1;
  const id = 'tower0-cat-treat-' + visitor.id;
  const action = catActions(state).find(row => row.id === id);
  assert.ok(action && !action.blocked, action?.blocked || 'stray adoption is offered');
  advanceScene(state, {kind:'discover', discovery:id, expectedTurn:state.turn}, false);
  assert.ok(owned(state, visitor.id));
  assert.equal(homes(state).length, 2);
  assert.deepEqual(phenotype(animalEntry(state, visitor.id)), phenotype(visitor));
  validateRecord(reload(state));
});

test('releasing both parents after birth leaves a valid offspring and its ancestry intact', () => {
  let state = ready(fixture());
  const id = ok(claimAnimalBirth(state)).id;
  const child = structuredClone(owned(state, id));
  assert.equal(releaseCat(state, 'cheese'), true);
  assert.equal(releaseCat(state, 'mackerel'), true);
  state = reload(state);
  assert.deepEqual(owned(state, id), child);
  assert.deepEqual(owned(state, id).parents, ['cheese', 'mackerel']);
  assert.ok(owned(state, id).lineage.includes('cheese'));
  owned(state, id).points = 15;
  later(state, 3 * DAY);
  ok(startAnimalBreeding(state, id, 'calico'));
  validateRecord(state);
});

test('the nursery UI offers cancellation while waiting and claiming only when three days have passed', () => {
  const state = fixture();
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  const childId = state.tower.cats.breeding.child.id;
  const waiting = catWindowView(state, {species:'cat', tab:'collection'});
  assert.ok(waiting.includes('출생까지'));
  assert.ok(waiting.includes('data-act="cat-breed-cancel"'));
  assert.ok(!waiting.includes('data-act="cat-birth-keep"'));
  assert.ok(!catRoster(state).some(row => row.id === childId), 'a planned child is not yet collected');
  later(state, 3 * DAY);
  const arrived = catWindowView(state, {species:'cat', tab:'collection'});
  assert.ok(arrived.includes('새끼가 태어났어요'));
  assert.ok(arrived.includes('data-act="cat-birth-keep"'));
  assert.ok(!arrived.includes('data-act="cat-breed-cancel"'));
  assert.ok(!catRoster(state).some(row => row.id === childId), 'the ready child still requires one explicit claim');
  validateRecord(state);
});

test('pet records store birthday and adoption date, display them in animal info UI, and validate strictly', () => {
  let state = fixture();
  state.clock = {startDate: '2026-12-10', elapsedMinutes: 0};
  // Nest-born kitten: started Dec 10 -> due/born Dec 13, claimed & rehomed on Dec 15
  ok(startAnimalBreeding(state, 'cheese', 'mackerel'));
  later(state, 5 * DAY); // Dec 15
  const birth = ok(claimAnimalBirth(state, {kind: 'character', name: '남라온', place: 'bellgate'}));
  const homeRec = homes(state).find(row => row.id === birth.id);
  assert.equal(homeRec.bornDate, '2026-12-13');
  assert.equal(homeRec.adoptedDate, '2026-12-15');
  validateRecord(state);

  // Even after shifting calendar date later, stored bornDate & adoptedDate remain pinned
  correctWorldClock(state, {date: '2026-12-20', time: '10:00'});
  const row = catRoster(state).find(entry => entry.id === birth.id);
  assert.equal(row.bornDate, '2026-12-13');
  assert.equal(row.birthdayLabel, '2026년 12월 13일');
  assert.equal(row.adoptedDate, '2026-12-15');
  assert.equal(row.adoptedDateLabel, '2026년 12월 15일');

  // Rehomed animal detail card & homes list & codex lineage all display birthday + adoption date
  const rehomedHtml = catWindowView(state, {species: 'cat', tab: 'collection', selected: birth.id});
  assert.match(rehomedHtml, /<dt>생일<\/dt><dd><b>2026년 12월 13일<\/b>/);
  assert.match(rehomedHtml, /<dt>입양 보낸 날<\/dt><dd><b>2026년 12월 15일<\/b><\/dd>/);
  assert.match(rehomedHtml, /12월 15일 입양 · 생일 12월 13일/);

  // Reclaiming keeps bornDate on owned pet and strips adoptedDate; owned heroCard shows 생일
  ok(reclaimAnimal(state, birth.id));
  const reclaimed = owned(state, birth.id);
  assert.equal(reclaimed.bornDate, '2026-12-13');
  assert.equal(reclaimed.adoptedDate, undefined);
  const ownedHtml = catWindowView(state, {species: 'cat', tab: 'owned', selected: birth.id});
  assert.match(ownedHtml, /<dt>생일<\/dt><dd><b>2026년 12월 13일<\/b>/);

  // Named dog also gets a deterministic birthday and records adoptedDate on rehoming
  const boriRow = catRoster(state).find(entry => entry.id === 'bori');
  assert.match(boriRow.birthdayLabel, /^\d{1,2}월 \d{1,2}일$/);
  const boriOwnedHtml = catWindowView(state, {species: 'dog', tab: 'owned', selected: 'bori'});
  assert.match(boriOwnedHtml, new RegExp(`<dt>생일</dt><dd><b>${boriRow.birthdayLabel}</b>`));
  ok(rehomeAnimal(state, 'bori', EXTRA));
  const boriHome = homes(state).find(r => r.id === 'bori');
  assert.equal(boriHome.adoptedDate, '2026-12-20');
  state = reload(state);
  assert.equal(homes(state).find(r => r.id === 'bori').adoptedDate, '2026-12-20');

  // Validation rejects malformed dates and adoptedDate on owned records
  const badBorn = structuredClone(state.tower.cats);
  badBorn.owned[0].bornDate = '2026-02-30';
  assert.equal(validCats(badBorn), false);
  const badBday = structuredClone(state.tower.cats);
  badBday.owned[0].birthday = '13-40';
  assert.equal(validCats(badBday), false);
  const badOwnedAdopted = structuredClone(state.tower.cats);
  badOwnedAdopted.owned[0].adoptedDate = '2026-12-20';
  assert.equal(validCats(badOwnedAdopted), false);
  const badHomeAdopted = structuredClone(state.tower.cats);
  badHomeAdopted.homes[0].adoptedDate = 'not-a-date';
  assert.equal(validCats(badHomeAdopted), false);
});

test('fixed NPC adopters remember both the adoption date and pet birthday in scene context, character memories, and dossier UI', () => {
  const state = fixture();
  state.clock = {startDate: '2026-12-10', elapsedMinutes: 0};
  ok(startAnimalBreeding(state, 'bori', 'dubu'));
  later(state, 3 * DAY); // Dec 13 birth
  const born = ok(claimAnimalBirth(state));
  owned(state, born.id).nickname = '콩이';
  later(state, 2 * DAY); // Dec 15 rehome to fixed NPC 남라온
  ok(rehomeAnimal(state, born.id, {kind: 'character', name: '남라온', place: 'bellgate'}));
  ok(rehomeAnimal(state, 'cheese', EXTRA));

  // Scene family context includes adoption date, birthday, and fixedNpcAdopter flag
  const ctx = animalFamilyPromptContext(state, {present: ['남라온']});
  assert.equal(ctx.rehomed.length, 1);
  assert.equal(ctx.rehomed[0].name, '콩이');
  assert.equal(ctx.rehomed[0].bornDate, '2026년 12월 13일');
  assert.equal(ctx.rehomed[0].birthday, '12월 13일');
  assert.equal(ctx.rehomed[0].adoptedDate, '2026년 12월 15일');
  assert.equal(ctx.rehomed[0].fixedNpcAdopter, true);
  assert.equal(ctx.rehomed[0].isBirthdayToday, undefined);

  // Asking about birthday/adoption pulls context even when recipient is not present
  const asked = animalFamilyPromptContext(state, {words: '입양 보낸 강아지 생일이 언제였지?'});
  assert.ok(asked.rehomed.some(r => r.name === '콩이' && r.adoptedDate === '2026년 12월 15일'));
  const extraEntry = asked.rehomed.find(r => r.id === 'cheese');
  assert.equal(extraEntry.fixedNpcAdopter, undefined);

  // On the pet's birthday (next year Dec 13), isBirthdayToday is true and memory notes today is birthday
  correctWorldClock(state, {date: '2027-12-13', time: '09:00'});
  const bdayCtx = animalFamilyPromptContext(state, {present: ['남라온']});
  assert.equal(bdayCtx.rehomed[0].isBirthdayToday, true);

  // characterMemoriesForPrompt gives fixed NPC adopter explicit adoption date + birthday memory even with 0 chapters
  const mems = characterMemoriesForPrompt(state, ['남라온', EXTRA.name]);
  assert.equal(mems.length, 1, 'only fixed NPC gets character memory entry');
  assert.equal(mems[0].person, '남라온');
  assert.match(mems[0].notes[0], /2026년 12월 15일/);
  assert.match(mems[0].notes[0], /콩이/);
  assert.match(mems[0].notes[0], /2026년 12월 13일/);
  assert.match(mems[0].notes[0], /오늘 생일/);

  // Climber Book III bonds dossier displays the adopted pet with adoption date and birthday for 남라온
  state.encounter = '남라온';
  const bookHtml = renderClimberBook(state, 'quest', {person: '남라온', open: true});
  assert.match(bookHtml, /입양해 키우는 반려동물/);
  assert.match(bookHtml, /콩이/);
  assert.match(bookHtml, /입양일 2026년 12월 15일/);
  assert.match(bookHtml, /생일 2026년 12월 13일/);
});
