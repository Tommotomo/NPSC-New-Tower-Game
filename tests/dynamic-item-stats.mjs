import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {fieldView, grantDynamicItem, MAX_ITEM_OPTION_TEXT, performFieldAction} from '../dist/game/field-kit.js';
import {equipmentStatBonus, equipmentTotalBonuses} from '../dist/game/equipment-enhance.js';
import {companionEquipmentHpBonus, companionEquipmentStatBonus, MAX_CUSTOM_ITEM_STAT} from '../dist/game/gear-stats.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {combatDamageProfile} from '../dist/game/expedition-combat.js';
import {companionHealth} from '../dist/game/party-health.js';
import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {fieldCommand, fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {characterView} from '../dist/ui/views.js';

const restored = state => restoreRecord(JSON.parse(JSON.stringify(state)));

test('descriptive RP options survive saving and appear in both bag details without changing equipment stats', () => {
  const state = createGame({name: '백영원'});
  const weapon = grantDynamicItem(state, {
    name: '달빛 접이식 소환서', category: '장비', subcategory: '무기',
    description: '저녁빛으로 물들인 표지.', optionText: ' WIS +12\n<은빛 문양> ',
  });
  const stack = grantDynamicItem(state, {name: weapon.name, optionText: 'WIS +30'});
  assert.equal(stack.id, weapon.id);
  assert.equal(stack.total, 2);
  const saved = restored(state);
  const stored = saved.field.dynamicItems.find(item => item.id === weapon.id);
  assert.equal(stored.optionText, 'WIS +12 <은빛 문양>');
  assert.equal(stored.description, '저녁빛으로 물들인 표지.');
  assert.equal(stored.customStats, undefined);

  performFieldAction(saved, {type: 'equip', id: weapon.id, expectedRevision: saved.field.revision});
  const modelItem = fieldView(saved).bag.find(item => item.id === weapon.id);
  assert.equal(modelItem.optionText, stored.optionText);
  assert.equal(modelItem.baseStatsSummary, '');
  assert.equal(modelItem.enhancement, null);
  assert.equal(equipmentStatBonus(saved, 'WIS'), 0);
  assert.equal(saved.field.enhancements, undefined);

  for (const html of [fieldKitPanel(saved, 'bag', {selectedItem: weapon.id}), renderStatusNotebook(saved, 'bag', {bagItem: weapon.id})]) {
    assert.match(html, /<strong>RP 옵션<\/strong> · WIS \+12 &lt;은빛 문양&gt;/u);
    assert.doesNotMatch(html, /<은빛 문양>/u);
  }
});

test('descriptive options are bounded and do not create a consumable effect or alter catalog entries', () => {
  const state = createGame({name: '백영원'});
  const potion = grantDynamicItem(state, {
    name: '월광 과실 물약', category: '소모품', subcategory: '물약·비약',
    description: '밤에 빛나는 열매를 달인 물약.', optionText: 'MP 20 회복',
  });
  const keepsake = grantDynamicItem(state, {name: '접은 지도', optionText: '가'.repeat(MAX_ITEM_OPTION_TEXT + 1)});
  const catalog = grantDynamicItem(state, {id: 'item.weapon.rare.소환서', optionText: 'WIS +30'});
  assert.equal(catalog.dynamic, false);
  const bag = fieldView(state).bag;
  assert.equal(bag.find(item => item.id === potion.id).effect, undefined);
  assert.equal(bag.find(item => item.id === catalog.id).optionText, undefined);
  assert.equal(bag.find(item => item.id === keepsake.id).optionText.length, MAX_ITEM_OPTION_TEXT);
  validateRecord(state);
  state.field.dynamicItems.find(item => item.id === keepsake.id).optionText += '가';
  assert.throws(() => validateRecord(state));
});

test('scene-acquired weapon (통기 덮개 소환서) infers weapon slot, accepts custom stats, applies to combat/effective stats/AI prompt, and survives restore', () => {
  let state = createGame({name: '백영원', sheet: {stats: {STR: 8, DEX: 10, INT: 14, VIT: 10, WIS: 12, LUK: 10}}});

  // Even without explicit subcategory, "소환서" under 장비 infers 무기 -> weapon slot
  const book = grantDynamicItem(state, {
    name: '통기 덮개 소환서',
    category: '장비',
    description: '재료를 들여 기존 소환서를 크게 보강해 엮은 맞춤 소환서.',
  });
  assert.ok(book?.dynamic);
  const bagEntry = fieldView(state).bag.find(i => i.id === book.id);
  assert.equal(bagEntry.subcategory, '무기');
  assert.equal(bagEntry.wearSlot, 'weapon');
  assert.equal(bagEntry.weaponType, '소환서');
  assert.equal(bagEntry.baseStatsSummary, '');

  // Also allow explicit weapon-type subcategory (e.g. subcategory: '소환서')
  const explicitSub = grantDynamicItem(state, {
    name: '별결 수정구',
    category: '장비',
    subcategory: '수정구',
    description: '장면에서 얻은 수정구.',
  });
  assert.equal(fieldView(state).bag.find(i => i.id === explicitSub.id).wearSlot, 'weapon');

  const baseInt = effectiveStat(state, 'INT');
  const baseWis = effectiveStat(state, 'WIS');
  const baseArcane = combatDamageProfile(state).find(m => m.id === 'arcane').damage;

  // Equip and apply custom stats
  performFieldAction(state, {type: 'equip', id: book.id, expectedRevision: state.field.revision});
  const receipt = performFieldAction(state, {
    type: 'set-item-stats',
    id: book.id,
    expectedRevision: state.field.revision,
    stats: {STR: 0, DEX: 0, INT: 6, VIT: 0, WIS: 4, LUK: 2},
  });
  assert.match(receipt, /통기 덮개 소환서/u);
  assert.match(receipt, /INT \+6 · WIS \+4 · LUK \+2/u);

  validateRecord(state);
  state = restored(state);

  assert.equal(equipmentStatBonus(state, 'INT'), 6);
  assert.equal(equipmentStatBonus(state, 'WIS'), 4);
  assert.equal(equipmentStatBonus(state, 'LUK'), 2);
  assert.deepEqual(equipmentTotalBonuses(state), {INT: 6, WIS: 4, LUK: 2});
  assert.equal(effectiveStat(state, 'INT'), baseInt + 6);
  assert.equal(effectiveStat(state, 'WIS'), baseWis + 4);
  assert.ok(combatDamageProfile(state).find(m => m.id === 'arcane').damage > baseArcane);

  const updatedEntry = fieldView(state).bag.find(i => i.id === book.id);
  assert.equal(updatedEntry.baseStatsSummary, 'INT +6 · WIS +4 · LUK +2');

  // Stacks with lab enhancements and respects wear multiplier
  const enhancedClone = structuredClone(state);
  enhancedClone.field.enhancements = {[book.id]: {level: 2, stats: {INT: 2}}};
  assert.equal(equipmentStatBonus(enhancedClone, 'INT'), 8);
  enhancedClone.tower.npcTrail = {wear: {[book.id]: 2}};
  assert.equal(equipmentStatBonus(enhancedClone, 'INT'), 4);
  enhancedClone.tower.npcTrail = {wear: {[book.id]: 3}};
  assert.equal(equipmentStatBonus(enhancedClone, 'INT'), 0);

  // AI scene prompt includes custom baseStats and equipmentBonuses
  const promptState = structuredClone(state);
  advanceScene(promptState, {kind: 'act', text: '소환서를 펼친다.', expectedTurn: promptState.turn}, true);
  const req = JSON.parse(buildSceneRequest(promptState, promptState.pendingReply.id).prompt);
  const promptWeapon = req.player.equipped.find(slot => slot.name === '통기 덮개 소환서');
  assert.equal(promptWeapon?.baseStats, 'INT +6 · WIS +4 · LUK +2');
  assert.deepEqual(req.player.equipmentBonuses, {INT: 6, WIS: 4, LUK: 2});

  // Reset clears customStats cleanly
  const resetReceipt = performFieldAction(state, {
    type: 'set-item-stats',
    id: book.id,
    expectedRevision: state.field.revision,
    stats: {},
  });
  assert.match(resetReceipt, /초기화/u);
  assert.equal(equipmentStatBonus(state, 'INT'), 0);
  assert.equal(state.field.dynamicItems.find(i => i.id === book.id).customStats, undefined);
  validateRecord(state);
});

test('custom stats apply to companion equipment and clamp companion HP when VIT changes', () => {
  const state = createGame({name: '백영원'}, {firstMeeting: '사현서', travelTogether: true});
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {'사현서': 65}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: [{name: '사현서', trust: 65}],
  };
  const cloak = grantDynamicItem(state, {
    name: '맞춤 직조 망토',
    category: '장비',
    subcategory: '방어구',
    description: '장면에서 짜 만든 방어구.',
  });
  const hpBefore = companionHealth(state, '사현서').maximum;
  performFieldAction(state, {type: 'equip', id: cloak.id, person: '사현서', expectedRevision: state.field.revision});
  performFieldAction(state, {
    type: 'set-item-stats',
    id: cloak.id,
    expectedRevision: state.field.revision,
    stats: {VIT: 4, DEX: 2},
  });
  assert.equal(companionEquipmentStatBonus(state, '사현서', 'VIT'), 4);
  assert.equal(companionEquipmentStatBonus(state, '사현서', 'DEX'), 2);
  assert.equal(companionEquipmentHpBonus(state, '사현서'), 12);
  assert.equal(companionHealth(state, '사현서').maximum, hpBefore + 12);

  // Lowering VIT clamps companion HP cleanly
  state.partyHealth = state.partyHealth || {};
  state.partyHealth['사현서'] = hpBefore + 12;
  performFieldAction(state, {
    type: 'set-item-stats',
    id: cloak.id,
    expectedRevision: state.field.revision,
    stats: {},
  });
  assert.equal(companionEquipmentHpBonus(state, '사현서'), 0);
  assert.equal(companionHealth(state, '사현서').current, hpBefore);
});

test('set-item-stats strictly rejects catalog items, non-equippable dynamic items, invalid values, and corrupted saves', () => {
  const state = createGame({name: '백영원'});
  state.items['item.weapon.rare.소환서'] = 1;
  const keepsake = grantDynamicItem(state, {name: '유리 구슬', category: '기념품', description: '기념품.'});
  const fakeStone = grantDynamicItem(state, {name: '가짜 마력석', category: '장비', subcategory: '마력석', description: '돌.'});
  const weapon = grantDynamicItem(state, {name: '맞춤 소환서', category: '장비', subcategory: '무기', description: '무기.'});

  // Fixed catalog item rejected
  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: 'item.weapon.rare.소환서',
    expectedRevision: state.field.revision,
    stats: {INT: 5},
  }), /장면에서 얻은 아이템/u);

  // Non-equippable dynamic items & dynamic mana stone rejected
  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: keepsake.id,
    expectedRevision: state.field.revision,
    stats: {INT: 5},
  }), /착용할 수 있는 장면 장비/u);

  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: fakeStone.id,
    expectedRevision: state.field.revision,
    stats: {INT: 5},
  }), /착용할 수 있는 장면 장비/u);

  // Out-of-range, non-integer, unknown key, and no-op rejected
  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: weapon.id,
    expectedRevision: state.field.revision,
    stats: {INT: MAX_CUSTOM_ITEM_STAT + 1},
  }), /0부터 30/u);

  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: weapon.id,
    expectedRevision: state.field.revision,
    stats: {INT: -1},
  }), /0부터 30/u);

  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: weapon.id,
    expectedRevision: state.field.revision,
    stats: {ATK: 5},
  }), /알 수 없는 능력치/u);

  assert.throws(() => performFieldAction(state, {
    type: 'set-item-stats',
    id: weapon.id,
    expectedRevision: state.field.revision,
    stats: {},
  }), /변경된 추가 능력치가 없어/u);

  // Corrupted customStats rejected by validateRecord
  const corrupted = structuredClone(state);
  corrupted.field.dynamicItems.find(i => i.id === weapon.id).customStats = {INT: 99};
  assert.throws(() => validateRecord(corrupted));
});

test('bag docks, equipment panels, climber book, and fieldCommand wire custom stats editor only for scene-acquired gear', () => {
  const state = createGame({name: '백영원'});
  state.items['item.weapon.rare.소환서'] = 1;
  const dynamicWeapon = grantDynamicItem(state, {
    name: '통기 덮개 소환서',
    category: '장비',
    subcategory: '무기',
    description: '직접 보강한 소환서.',
  });
  const keepsake = grantDynamicItem(state, {name: '조약돌', category: '기념품', description: '소지품.'});

  performFieldAction(state, {type: 'equip', id: dynamicWeapon.id, expectedRevision: state.field.revision});
  performFieldAction(state, {
    type: 'set-item-stats',
    id: dynamicWeapon.id,
    expectedRevision: state.field.revision,
    stats: {INT: 7, WIS: 3},
  });

  // Scene-acquired gear shows custom stats editor in all bag & equipment surfaces
  const views = [
    fieldKitPanel(state, 'bag', {selectedItem: dynamicWeapon.id}),
    renderStatusNotebook(state, 'bag', {bagItem: dynamicWeapon.id}),
    renderStatusNotebook(state, 'gear'),
    characterView({state}),
    renderClimberBook(state, 'status'),
  ];
  for (const html of views) {
    assert.match(html, /data-custom-stats-host/u);
    assert.match(html, /class="ds-btn ds-btn--secondary ds-btn--sm equipment-button bag-custom-stats__toggle"/u);
    assert.match(html, /data-act="custom-stats-toggle"/u);
    assert.match(html, /data-command="set-item-stats"/u);
    assert.match(html, /data-custom-stat="INT"/u);
    assert.match(html, /data-custom-stat="WIS"/u);
    assert.match(html, /INT \+7 · WIS \+3/u);
    assert.doesNotMatch(html, /bag-custom-stats__summary/u);
  }
  assert.match(views[4], /지능 \+7 · 지혜 \+3/u, 'climber book gearTotals must include dynamic item customStats');

  // Catalog weapon and non-equipment dynamic item do NOT render the editor
  const catalogBag = fieldKitPanel(state, 'bag', {selectedItem: 'item.weapon.rare.소환서'});
  assert.doesNotMatch(catalogBag, /data-custom-stats-host/u);
  const keepsakeBag = fieldKitPanel(state, 'bag', {selectedItem: keepsake.id});
  assert.doesNotMatch(keepsakeBag, /data-custom-stats-host/u);

  // fieldCommand collects all 6 inputs on save and empty object on reset
  const inputs = [
    {dataset: {customStat: 'STR'}, value: '0'},
    {dataset: {customStat: 'DEX'}, value: ''},
    {dataset: {customStat: 'INT'}, value: '8'},
    {dataset: {customStat: 'VIT'}, value: '1'},
    {dataset: {customStat: 'WIS'}, value: '5'},
    {dataset: {customStat: 'LUK'}, value: '0'},
  ];
  const saveBtn = {
    dataset: {command: 'set-item-stats', customStatsForm: 'save'},
    closest: sel => (sel === '[data-custom-stats-host]' ? {querySelectorAll: () => inputs} : null),
  };
  const saveCmd = fieldCommand({
    command: 'set-item-stats',
    id: dynamicWeapon.id,
    revision: String(state.field.revision),
  }, saveBtn);
  assert.deepEqual(saveCmd.stats, {STR: 0, DEX: 0, INT: 8, VIT: 1, WIS: 5, LUK: 0});

  const resetBtn = {
    dataset: {command: 'set-item-stats', customStatsMode: 'reset'},
    closest: () => null,
  };
  const resetCmd = fieldCommand({
    command: 'set-item-stats',
    id: dynamicWeapon.id,
    revision: String(state.field.revision),
  }, resetBtn);
  assert.deepEqual(resetCmd.stats, {});

  // Climber book equipment slot grid must span .bag-custom-stats across full width and preserve .ds-stepper__btn styling
  const cbCss = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  assert.match(cbCss, /\.bag-custom-stats\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/u);
  assert.match(cbCss, /:not\(\.ds-stepper__btn\)/u);
  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(d3Css, /label>span:first-child:not\(\.bag-custom-stats__name\)/u);
});
