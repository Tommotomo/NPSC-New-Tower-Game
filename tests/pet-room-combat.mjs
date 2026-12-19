// 강아지·고양이 방 꾸미기, 직접 돌봄, 12성향 라운드 전투 자동 참전 통합 검증.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {
  initialCats, CATS, DOGS, CAT_FAMILIES, SPECIES,
  performPetCare, petCareActionState, petHappy, feedNestCat, petCodexSummary,
  startAnimalBreeding, claimAnimalBirth,
} from '../dist/game/cats.js';
import {STRAY_FOODS, STRAY_NAMES} from '../dist/game/cat-data.js';
import {CAT_TREAT_ID} from '../dist/game/lab-data.js';
import {PET_ROOM_PROPS, PET_ROOM_SLOTS, PET_ROOM_WALLPAPERS, PET_ROOM_ACCENTS, petRoomCozy, petRoomPlaced, petRoomTheme} from '../dist/game/pet-room-data.js';
import {togglePetRoomProp, setPetRoomTheme, petRoomDecorView} from '../dist/game/pet-room.js';
import {PET_COMBAT_TRAITS, activePetCombat, buildPetRoundPlan} from '../dist/game/pet-combat.js';
import {buildCombatRound, applyCombatRoundEffects, combatRoundView} from '../dist/game/combat-round.js';
import {validStagedCombat} from '../dist/game/expedition-combat.js';
import {changeParty} from '../dist/game/party.js';
import {playResource, changePlayResource} from '../dist/game/play-resources.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {catWindowView} from '../dist/ui/cats.js';
import {partyRoundPanel} from '../dist/ui/party-round-panel.js';

const DAY = 24 * 60;

function makeBaseState({floor = 0, party = [], coins = 500} = {}) {
  const state = createGame({name: '등반자', sheet: {level: '12', stats: {STR: 18, DEX: 16, INT: 14, VIT: 16, WIS: 12, LUK: 12}, resources: {hp: 100, maxHp: 100, mp: 20, maxMp: 20}}});
  state.id = 'pet-room-combat-test';
  const maxFloor = Math.max(10, floor);
  const floors = Array.from({length: maxFloor + 1}, (_, i) => i);
  const visited = floors.map(f => 'tower' + f);
  state.place = 'tower' + floor;
  state.visited = [...new Set([...state.visited, ...visited])];
  state.discovered = [...new Set([...state.discovered, ...visited])];
  state.field.coins = coins;
  state.clock = {...state.clock, elapsedMinutes: 10 * DAY + 600};
  Object.assign(state.tower, {
    activeFloor: floor,
    highestFloor: maxFloor,
    exploredFloors: floors,
    clearedFloors: floor > 0 ? floors.filter(f => f !== floor) : floors,
    observedFloors: floors.slice(1),
    hornObserved: true,
    cats: initialCats(state.id),
  });
  for (const name of party) changeParty(state, 'join', name);
  validateRecord(state);
  return state;
}

function equipFamilyPet(state, family, {species = 'cat', points = 30, happy = false} = {}) {
  const catalog = species === 'dog' ? DOGS : CATS;
  const spec = catalog.find(entry => entry.family === family) || [...CATS, ...DOGS].find(entry => entry.family === family);
  const now = state.clock.elapsedMinutes;
  let id, record;
  if (spec) {
    id = spec.id;
    record = {
      id,
      points,
      fedDay: null,
      firsts: [],
      minutes: 0,
      ...(happy ? {happyUntil: now + DAY} : {}),
    };
  } else {
    id = 's' + family.slice(0, 6);
    record = {
      id,
      points,
      fedDay: null,
      firsts: [],
      minutes: 0,
      stray: {
        species,
        sheet: species + '/' + SPECIES[species].sheets[0],
        name: STRAY_NAMES[species][0],
        skill: family,
        temper: '씩씩하다',
        food: STRAY_FOODS[0].id,
      },
      ...(happy ? {happyUntil: now + DAY} : {}),
    };
  }
  state.tower.cats.owned = [record];
  state.tower.cats.active = {id, since: 0};
  return {id, family, species};
}

test('all 32 pet room decor props exist as real PNG files and cover 8 slots per species', () => {
  assert.equal(PET_ROOM_PROPS.length, 32);
  assert.equal(PET_ROOM_SLOTS.cat.length, 8);
  assert.equal(PET_ROOM_SLOTS.dog.length, 8);
  const dir = path.resolve('dist/assets/cats/props');
  for (const prop of PET_ROOM_PROPS) {
    const filePath = path.join(dir, prop.file);
    assert.ok(fs.existsSync(filePath), `missing prop PNG: ${prop.file}`);
    const buf = fs.readFileSync(filePath);
    assert.ok(buf.length > 100, `prop PNG is non-empty: ${prop.file}`);
    const pw = buf.readUInt32BE(16), ph = buf.readUInt32BE(20);
    assert.equal(pw * 2, prop.w, `${prop.id} width matches 2x PNG`);
    assert.equal(ph * 2, prop.h, `${prop.id} height matches 2x PNG`);
  }
});

test('room decor purchase, placement, cozy tiers, boss trophies, save validation and UI rendering work end to end', () => {
  const state = makeBaseState({floor: 0, coins: 300});
  equipFamilyPet(state, 'hunter', {species: 'cat', points: 30});
  state.items['loot.Z01.2'] = 10;
  state.items['loot.Z02.1'] = 10;
  state.items['loot.Z02.2'] = 10;
  state.items['loot.Z05.1'] = 10;
  state.items['item.yard.crop.z01'] = 10;
  state.items['item.ranch.cloth.wool'] = 10;

  assert.equal(petRoomCozy(state, 'cat').score, 3, '3 default props start at cozy 3');
  assert.equal(petRoomCozy(state, 'cat').combatBonusPct, 15);

  // Place 8 cat props (2*8 = 16 -> 최고의 보금자리 +50% & playBonus 1)
  state.items['item.ranch.cloth.white'] = 10;
  const picks = ['cat-tower', 'cat-house', 'cat-tunnel', 'cat-hammock', 'cat-teaser', 'cat-stove', 'cat-trophy', 'cat-catnip'];
  for (const id of picks) {
    const res = togglePetRoomProp(state, id);
    assert.equal(res.ok, true, `${id}: ${res.reason}`);
    assert.equal(res.action, 'place');
  }
  const cozy = petRoomCozy(state, 'cat');
  assert.equal(cozy.score, 16);
  assert.equal(cozy.combatBonusPct, 50);
  assert.equal(cozy.playBonus, 1);
  assert.equal(Object.values(petRoomPlaced(state, 'cat')).filter(Boolean).length, 8);

  // Remove a placed prop and place it back for free
  const coinsBefore = state.field.coins;
  assert.equal(togglePetRoomProp(state, 'cat-tower').action, 'remove');
  assert.equal(petRoomCozy(state, 'cat').score, 14);
  assert.equal(togglePetRoomProp(state, 'cat-tower').action, 'place');
  assert.equal(state.field.coins, coinsBefore, 're-placing owned prop costs 0 coins');

  // New dog room slots (house & play) also purchase and place cleanly
  for (const id of ['dog-house', 'dog-hurdle']) {
    const res = togglePetRoomProp(state, id);
    assert.equal(res.ok, true, `${id}: ${res.reason}`);
  }
  assert.equal(petRoomPlaced(state, 'dog').house, 'dog-house');
  assert.equal(petRoomPlaced(state, 'dog').play, 'dog-hurdle');

  // Legacy 6-slot saved records remain valid and upgrade smoothly with null for the 2 new slots
  const legacy = structuredClone(state);
  legacy.tower.yard.petRoom.placed.cat = {tower:'cat-tower', rug:'cat-yarn', window:null, hearth:'cat-cushion', wall:null, dish:'cat-bowl'};
  legacy.tower.yard.petRoom.placed.dog = {rug:'dog-cushion', window:null, corner:'dog-toybox', side:null, wall:null, dish:'dog-bowl'};
  validateRecord(legacy);
  assert.equal(petRoomPlaced(legacy, 'cat').hideout, null);
  assert.equal(petRoomPlaced(legacy, 'dog').house, null);

  // Boss trophy lock check when floor 10 not cleared
  const locked = makeBaseState({floor: 0, coins: 300});
  locked.tower.clearedFloors = [0, 1, 2];
  const trophyTry = togglePetRoomProp(locked, 'cat-trophy');
  assert.equal(trophyTry.ok, false);
  assert.match(trophyTry.reason, /10층/u);

  // Save validation & round-trip restore
  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.equal(petRoomCozy(restored, 'cat').score, 16);

  // UI includes placed prop img tags and decor tab
  const html = catWindowView(state, {species: 'cat', sub: 'decor'});
  assert.match(html, /props\/cat-tower\.png/u);
  assert.match(html, /props\/cat-house\.png/u);
  assert.match(html, /포근함 16\/16/u);
  assert.match(html, /data-act="pet-room-prop" data-id="cat-tower"/u);
  assert.match(html, /class="ds-chip ds-chip--sm yard-pet-cozy-pill"/u);
});

test('cat and dog rooms support independent wallpaper and accent furniture color combinations with real overlay PNGs', () => {
  const themesDir = path.resolve('dist/assets/cats/themes');
  for (const sp of ['cat', 'dog']) {
    for (const w of PET_ROOM_WALLPAPERS) {
      if (w.isDefault) continue;
      const p = path.join(themesDir, `${sp}-wall-${w.id}.png`);
      assert.ok(fs.existsSync(p), `missing theme layer: ${p}`);
      const buf = fs.readFileSync(p);
      assert.equal(buf.readUInt32BE(16), 276);
      assert.equal(buf.readUInt32BE(20), 168);
    }
    for (const a of PET_ROOM_ACCENTS) {
      if (a.isDefault) continue;
      const p = path.join(themesDir, `${sp}-accent-${a.id}.png`);
      assert.ok(fs.existsSync(p), `missing theme layer: ${p}`);
      const buf = fs.readFileSync(p);
      assert.equal(buf.readUInt32BE(16), 276);
      assert.equal(buf.readUInt32BE(20), 168);
    }
  }

  const state = makeBaseState({floor: 0});
  assert.deepEqual(petRoomTheme(state, 'cat'), {wallpaper: 'cream', accent: 'sage'});
  assert.deepEqual(petRoomTheme(state, 'dog'), {wallpaper: 'cream', accent: 'sage'});

  // Customize cat and dog independently
  assert.equal(setPetRoomTheme(state, 'cat', {wallpaper: 'slate'}).ok, true);
  assert.equal(setPetRoomTheme(state, 'cat', {accent: 'honey'}).ok, true);
  assert.equal(setPetRoomTheme(state, 'dog', {wallpaper: 'sky', accent: 'rose'}).ok, true);
  assert.deepEqual(petRoomTheme(state, 'cat'), {wallpaper: 'slate', accent: 'honey'});
  assert.deepEqual(petRoomTheme(state, 'dog'), {wallpaper: 'sky', accent: 'rose'});

  // Invalid theme ids are rejected
  assert.equal(setPetRoomTheme(state, 'cat', {wallpaper: 'neon-garbage'}).ok, false);
  assert.equal(setPetRoomTheme(state, 'dog', {accent: 'invalid'}).ok, false);

  // Save validation & restore round-trip
  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.deepEqual(petRoomTheme(restored, 'cat'), {wallpaper: 'slate', accent: 'honey'});
  assert.deepEqual(petRoomTheme(restored, 'dog'), {wallpaper: 'sky', accent: 'rose'});

  // UI renders overlay layers and swatch buttons
  const catHtml = catWindowView(state, {species: 'cat', sub: 'decor'});
  assert.match(catHtml, /themes\/cat-wall-slate\.png/u);
  assert.match(catHtml, /themes\/cat-accent-honey\.png/u);
  assert.match(catHtml, /data-act="pet-room-theme" data-species="cat" data-part="wallpaper" data-id="slate" aria-pressed="true"/u);
  assert.match(catHtml, /data-act="pet-room-theme" data-species="cat" data-part="accent" data-id="honey" aria-pressed="true"/u);

  const dogHtml = catWindowView(state, {species: 'dog', sub: 'decor'});
  assert.match(dogHtml, /themes\/dog-wall-sky\.png/u);
  assert.match(dogHtml, /themes\/dog-accent-rose\.png/u);
});

test('direct care actions enforce daily limits, apply cozy play bonus, grant 24h happy mood, and update codex', () => {
  const state = makeBaseState({floor: 0, coins: 300});
  const cat = equipFamilyPet(state, 'charm', {species: 'cat', points: 10});
  state.items['loot.Z01.2'] = 10;
  state.items['loot.Z02.1'] = 10;
  state.items['loot.Z05.1'] = 10;
  state.items['item.yard.crop.z01'] = 10;
  // Place props to reach cozy >= 6 (playBonus +1)
  for (const id of ['cat-tower', 'cat-hammock', 'cat-stove']) assert.equal(togglePetRoomProp(state, id).ok, true);
  assert.equal(petRoomCozy(state, 'cat').playBonus, 1);

  assert.equal(petHappy(state, cat.id), false);
  const rPet = performPetCare(state, cat.id, 'pet');
  assert.equal(rPet.ok, true);
  assert.ok(rPet.gain >= 1);
  assert.equal(petCareActionState(state, cat.id, 'pet').ok, false, 'cannot pet twice on same day');

  const rGroom = performPetCare(state, cat.id, 'groom');
  assert.equal(rGroom.ok, true);
  assert.equal(rGroom.happy, true);
  assert.equal(petHappy(state, cat.id), true);

  const rPlay = performPetCare(state, cat.id, 'play');
  assert.equal(rPlay.ok, true);
  assert.equal(rPlay.gain, 2, 'cozy >= 6 adds +1 play bond bonus');

  // Mood expires after 24h
  state.clock = {...state.clock, elapsedMinutes: state.clock.elapsedMinutes + DAY + 1};
  assert.equal(petHappy(state, cat.id), false);
  assert.equal(petCareActionState(state, cat.id, 'pet').ok, true, 'next day resets direct care');

  // Favorite/treat feeding also grants 24h happy mood
  state.items[CAT_TREAT_ID] = 1;
  const feedRes = feedNestCat(state, cat.id);
  assert.equal(feedRes.ok, true);
  assert.equal(petHappy(state, cat.id), true);

  // Breeding & codex summary
  const mate = CATS.find(c => c.id !== cat.id);
  state.tower.cats.owned.push({id: mate.id, points: 30, fedDay: null, firsts: [], minutes: 0});
  assert.equal(startAnimalBreeding(state, cat.id, mate.id).ok, true);
  state.clock = {...state.clock, elapsedMinutes: state.clock.elapsedMinutes + 3 * DAY + 10};
  const birth = claimAnimalBirth(state);
  assert.equal(birth.ok, true);
  const codex = petCodexSummary(state, 'cat');
  assert.ok(codex.seenSheets >= 2);
  assert.equal(codex.lineage.length, 1);
  validateRecord(state);
});

test('all 12 pet families automatically participate in round combat without any extra skill button', () => {
  assert.equal(Object.keys(PET_COMBAT_TRAITS).length, 12);
  assert.deepEqual(Object.keys(PET_COMBAT_TRAITS).sort(), Object.keys(CAT_FAMILIES).sort());

  // 1. Hunter: Stage 3 expose + Stage 4 strike
  {
    const s = makeBaseState({floor: 11});
    equipFamilyPet(s, 'hunter');
    const round = buildCombatRound(s, {kind: 'attack', base: 20, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 3 && e.label === '빈틈 노출'));
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 4 && e.damage > 0));
    assert.ok(round.partyDamage > 0);
  }

  // 2. Forager: Stage 4 strike + Stage 6 petDot bleed tick
  {
    const s = makeBaseState({floor: 11});
    equipFamilyPet(s, 'forager');
    const round = buildCombatRound(s, {kind: 'attack', base: 20, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 4 && e.damage > 0));
    assert.ok(round.events.some(e => e.kind === 'tick' && e.label === '발톱 출혈' && e.damage > 0));
    assert.ok(round.record.statuses.enemy.petDot, 'petDot persists to next round');
  }

  // 3. Watch: Stage 1 party damage cut + Stage 3 preemptive push (floor 11 is charge/preemptive)
  {
    const sNoPet = makeBaseState({floor: 11});
    const baseRound = buildCombatRound(sNoPet, {kind: 'attack', base: 15, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(baseRound, 'floor 11 has an active combat round');
    const sWatch = makeBaseState({floor: 11});
    equipFamilyPet(sWatch, 'watch', {points: 45, happy: true});
    const round = buildCombatRound(sWatch, {kind: 'attack', base: 15, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 1 && /피해 −/.test(e.note)));
    assert.equal(baseRound.intent.preemptive, true, 'floor 11 R1 is preemptive charge');
    assert.equal(round.intent.pushed, true, 'watch pushes preemptive enemy intent');
    assert.ok(round.events.some(e => e.kind === 'pet' && e.label === '선제 둔화'));
    if (baseRound.strikes[0]?.damage > 0 && round.strikes[0]?.damage > 0) {
      assert.ok(round.strikes[0].damage < baseRound.strikes[0].damage, 'watch guard reduces incoming strike damage');
    }
  }

  // 4. Lead: Stage 3 player buff + Stage 4 auxiliary hit
  {
    const sBase = makeBaseState({floor: 11});
    const rBase = buildCombatRound(sBase, {kind: 'attack', base: 30, label: '근접 공격', profile: {affinity: 1}});
    const sLead = makeBaseState({floor: 11});
    equipFamilyPet(sLead, 'lead', {points: 45});
    const rLead = buildCombatRound(sLead, {kind: 'attack', base: 30, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(rLead.playerDamage > rBase.playerDamage, 'lead buffs climber attack damage');
    assert.ok(rLead.events.some(e => e.kind === 'pet' && e.stage === 4 && e.damage > 0));
  }

  // 5. Lap: Stage 6 lowest HP% heal (×1.5 when defending)
  {
    const s = makeBaseState({floor: 11});
    changePlayResource(s, 'hp', -40);
    equipFamilyPet(s, 'lap', {points: 45});
    const rAtk = buildCombatRound(s, {kind: 'attack', base: 10, label: '근접 공격', profile: {affinity: 1}});
    const rDef = buildCombatRound(s, {kind: 'defend', label: '방어 태세'});
    const hAtk = rAtk.events.find(e => e.kind === 'pet' && e.stage === 6)?.heal || 0;
    const hDef = rDef.events.find(e => e.kind === 'pet' && e.stage === 6)?.heal || 0;
    assert.ok(hAtk > 0);
    assert.ok(hDef > hAtk, 'lap heals 1.5x when climber defends');
  }

  // 6. Brooder: R1 shield + Stage 6 party heal
  {
    const s = makeBaseState({floor: 11, party: ['남라온']});
    changePlayResource(s, 'hp', -30);
    changeCompanionHp(s, '남라온', -25);
    equipFamilyPet(s, 'brooder', {points: 45});
    const round = buildCombatRound(s, {kind: 'attack', base: 10, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 1 && e.label === '포근한 결계'));
    const heals = round.events.filter(e => e.kind === 'pet' && e.stage === 6 && e.heal > 0);
    assert.equal(heals.length, 2, 'brooder heals both climber and companion');
  }

  // 7. Charm: Stage 3 gauge + companion rally
  {
    const sBase = makeBaseState({floor: 11, party: ['남라온']});
    const rBase = buildCombatRound(sBase, {kind: 'attack', base: 20, label: '근접 공격', profile: {affinity: 1}});
    const sCharm = makeBaseState({floor: 11, party: ['남라온']});
    equipFamilyPet(sCharm, 'charm', {points: 45});
    const rCharm = buildCombatRound(sCharm, {kind: 'attack', base: 20, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(rCharm.gauge.after > rBase.gauge.after, 'charm raises combo gauge');
    assert.ok(rCharm.events.some(e => e.kind === 'pet' && e.stage === 3));
  }

  // 8. Herder: Stage 3 read status + Stage 4 hit
  {
    const s = makeBaseState({floor: 11});
    equipFamilyPet(s, 'herder', {species: 'dog', points: 45});
    const round = buildCombatRound(s, {kind: 'attack', base: 15, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 3 && /적 위력 −/.test(e.note)));
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 4 && e.damage > 0));
  }

  // 9. Curious: Stage 3 futureIntent reveal + mark stacks
  {
    const s = makeBaseState({floor: 11});
    equipFamilyPet(s, 'curious', {points: 30});
    const round = buildCombatRound(s, {kind: 'attack', base: 10, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.futureIntent, 'curious reveals future intent');
    assert.equal(round.record.statuses.enemy.mark?.stacks, 1, 'curious applies mark stack on odd round');
  }

  // 10. Outrider: Stage 4 hit (+ Stage 3 terrain clear when terrain/env bonus present)
  {
    const s = makeBaseState({floor: 11});
    equipFamilyPet(s, 'outrider', {species: 'dog', points: 30});
    const round = buildCombatRound(s, {kind: 'attack', base: 15, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.events.some(e => e.kind === 'pet' && e.stage === 4 && e.damage > 0));
  }

  // 11. Fetch: Stage 4 hit + victory bonus coins applied in applyCombatRoundEffects
  {
    const s = makeBaseState({floor: 11, coins: 100});
    s.tower.enemyHp[11] = 15;
    equipFamilyPet(s, 'fetch', {points: 45});
    const round = buildCombatRound(s, {kind: 'attack', base: 20, label: '근접 공격', profile: {affinity: 1}});
    assert.equal(round.victory, true);
    assert.ok(round.pet.coinsGain > 0);
    assert.ok(round.events.some(e => e.kind === 'pet' && e.label === '추가 보수'));
    applyCombatRoundEffects(s, round);
    assert.equal(s.field.coins, 100 + round.pet.coinsGain);
  }

  // 12. Artisan: Stage 3 buff + Stage 6 MP gain applied in applyCombatRoundEffects
  {
    const s = makeBaseState({floor: 11});
    s.legacyManaRecovery = true;
    changePlayResource(s, 'mp', -10);
    equipFamilyPet(s, 'artisan', {species: 'dog', points: 45, happy: true});
    const round = buildCombatRound(s, {kind: 'attack', base: 15, label: '근접 공격', profile: {affinity: 1}});
    assert.ok(round.pet.mpGain > 0, 'happy artisan triggers MP gain on R1');
    const mpBefore = playResource(s, 'mp').current;
    applyCombatRoundEffects(s, round);
    assert.equal(playResource(s, 'mp').current, mpBefore + round.pet.mpGain);
  }
});

test('staged v5 round combat with active pet passes full advanceScene, finishScene, validateRecord and restoreRecord', () => {
  // Test hunter, forager, watch, artisan MP gain mid-fight AND fetch victory coin bonus
  for (const family of ['hunter', 'forager', 'watch', 'artisan', 'fetch']) {
    const s = makeBaseState({floor: 11, party: ['남라온'], coins: 100});
    if (family === 'fetch') s.tower.enemyHp[11] = 15;
    if (family === 'artisan') { s.legacyManaRecovery = true; changePlayResource(s, 'mp', -8); }
    equipFamilyPet(s, family, {points: 45, happy: true});
    advanceScene(s, {kind: 'discover', discovery: s.place + '-attack-melee', expectedTurn: s.turn}, true);
    assert.ok(validStagedCombat(s, s.pendingReply.scene), `${family} staged round must rebuild exactly`);
    validateRecord(s);
    const loaded = restoreRecord(structuredClone(s));
    finishScene(loaded, loaded.pendingReply.id);
    validateRecord(loaded);
    assert.ok(loaded.log.some(line => line.combatRound?.pet?.family === family), `${family} round recorded and restored`);
  }
});

test('partyRoundPanel renders read-only pet combat bar and timeline token with zero pet buttons in solo and party combat', () => {
  for (const party of [[], ['남라온', '서이안']]) {
    const s = makeBaseState({floor: 11, party});
    equipFamilyPet(s, 'hunter', {points: 45, happy: true});
    const view = combatRoundView(s);
    assert.ok(view?.pet);
    assert.equal(view.pet.family, 'hunter');
    const html = partyRoundPanel(s);
    assert.match(html, /class="prc-pet-bar"/u);
    assert.match(html, /자동 합산 · 무적/u);
    assert.match(html, /class="prc-qtoken is-pet is-auto"/u);
    const barStart = html.indexOf('class="prc-pet-bar"');
    const barEnd = html.indexOf('</div>', html.indexOf('prc-pet-auto', barStart));
    const barSlice = html.slice(barStart, barEnd);
    assert.ok(!barSlice.includes('<button'), 'pet combat bar has ZERO clickable skill buttons');
  }
});
