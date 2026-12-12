import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {fieldView, performFieldAction, takeDynamicItem} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {companionEquipEligibility, companionCombatEffectSummary} from '../dist/game/companion-equipment.js';
import {companionEquipmentBonuses} from '../dist/game/gear-stats.js';
import {buildCombatRound, combatRoundView, roundContext} from '../dist/game/combat-round.js';
import {validStagedCombat} from '../dist/game/expedition-combat.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {manaStoneId} from '../dist/game/mana-stones.js';
import {stoneFusePreview} from '../dist/game/mana-stone-fuse.js';
import {dismantleView} from '../dist/game/floor-dismantle.js';
import {LAB_PROJECTS} from '../dist/game/lab-data.js';
import {equipJobWeapon} from '../dist/game/job-system.js';
import {advanceJob} from './helpers/job-trials.mjs';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {companionView} from '../dist/ui/views.js';
import {bagEquipmentControl} from '../dist/ui/equipment.js';
import {buildRelationEntries, relationRowHTML} from '../dist/ui/status-notebook.js';
import {statusData} from '../dist/ui/status-data.js';
import {npcGrowthPanel} from '../dist/ui/npc-growth.js';
import {partyRoundPanel} from '../dist/ui/party-round-panel.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

function setTrust(state, scores) {
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {...scores}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: Object.entries(scores).map(([name, score]) => ({name, trust: Math.max(0, Math.min(100, score))})),
  };
}

function equipCmd(state, {type, id, person, slot}) {
  return performFieldAction(state, {
    type,
    id,
    person,
    ...(slot ? {slot} : {}),
    expectedRevision: state.field.revision,
  });
}

function setupPartyState() {
  const state = createGame({name: '장비시험자', stats: {STR: 18, DEX: 14, INT: 14, VIT: 16, WIS: 14, LUK: 12}, hp: 120, maxHp: 120, mp: 40, maxMp: 40}, {
    firstMeeting: '사현서',
    travelTogether: true,
  });
  changeParty(state, 'join', '해원결');
  changeParty(state, 'join', '남라온');
  setTrust(state, {'사현서': 70, '해원결': 65, '남라온': 42});
  state.items['item.gear.crimson-blade'] = 1; // STR +3, VIT +1 (무기)
  state.items['item.gear.forge-aegis'] = 1;   // VIT +4, STR +2 (방어구)
  state.items['item.gear.bell-seal'] = 1;     // WIS +2, VIT +2 (액세서리)
  state.items['item.gear.lotus-staff'] = 1;   // INT +3, WIS +1 (무기)
  state.items['item.gear.willow-circlet'] = 1;// INT +3, WIS +3 (액세서리)
  state.items['item.gear.brass-cuirass'] = 2; // VIT +2, STR +1 (보유 2개)
  state.items[manaStoneId('STR', 'radiant')] = 2; // STR +3 (보유 2개)
  state.items[manaStoneId('VIT', 'clear')] = 1;   // VIT +2
  state.items[manaStoneId('WIS', 'radiant')] = 1; // WIS +3
  state.items[manaStoneId('DEX', 'radiant')] = 1; // DEX +3
  return state;
}

test('고정 NPC 장비 장착은 친구(신뢰 60+) 이상이고 파티 동행 중일 때만 허용되며 비고정 인물은 차단된다', () => {
  const state = setupPartyState();
  // 신뢰 42(동료)인 남라온은 장착 불가
  const lowElig = companionEquipEligibility(state, '남라온');
  assert.equal(lowElig.canEquip, false);
  assert.match(lowElig.reason, /60/);
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '남라온'}), /60/);

  // 신뢰 60+라도 파티 비동행 중이면 장착 불가
  setTrust(state, {'사현서': 70, '해원결': 65, '남라온': 42, '편도아': 80});
  assert.equal(companionEquipEligibility(state, '편도아').canEquip, false);
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '편도아'}), /동행/);

  // 비고정(직접 등록한) 인물은 신뢰 80 + 동행 중이어도 불가
  changeParty(state, 'join', '임시용병');
  setTrust(state, {'사현서': 70, '해원결': 65, '남라온': 42, '임시용병': 90});
  assert.equal(companionEquipEligibility(state, '임시용병').fixed, false);
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '임시용병'}), /고정 인물/);

  // 친구(60+) + 동행 중인 고정 NPC 사현서는 5파츠 모두 장착 가능
  equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서', slot: 'weapon'});
  equipCmd(state, {type: 'equip', id: 'item.gear.forge-aegis', person: '사현서', slot: 'armor'});
  equipCmd(state, {type: 'equip', id: 'item.gear.bell-seal', person: '사현서', slot: 'accessory'});
  equipCmd(state, {type: 'equip', id: manaStoneId('STR', 'radiant'), person: '사현서', slot: 'stone1'});
  equipCmd(state, {type: 'equip', id: manaStoneId('VIT', 'clear'), person: '사현서', slot: 'stone2'});

  // 같은 마력석을 한 사람의 두 번째 마력석 칸에 중복 장착할 수 없다
  assert.throws(
    () => equipCmd(state, {type: 'equip', id: manaStoneId('STR', 'radiant'), person: '사현서', slot: 'stone2'}),
    /한 칸에만/,
  );

  const bonuses = companionEquipmentBonuses(state, '사현서');
  assert.deepEqual(bonuses, {STR: 9, DEX: 0, INT: 0, VIT: 9, WIS: 2, LUK: 0});
  const restored = reload(state);
  assert.deepEqual(companionEquipmentBonuses(restored, '사현서'), bonuses);
});

test('파티를 떠나거나 신뢰가 내려가도 장착은 유지되며 언제든 해제할 수 있고 재합류 시 그대로 남는다', () => {
  const state = setupPartyState();
  const baseHp = companionHealth(state, '사현서').maximum;
  equipCmd(state, {type: 'equip', id: 'item.gear.forge-aegis', person: '사현서', slot: 'armor'}); // VIT +4 -> +12 maxHp
  assert.equal(companionHealth(state, '사현서').maximum, baseHp + 12);

  // 소량 피해를 입은 뒤(새 최대치 바로 아래)
  changeCompanionHp(state, '사현서', -3);
  assert.equal(companionHealth(state, '사현서').current, baseHp + 9);

  // 동행 종료: 장비 유지 + 저장 검증 통과
  changeParty(state, 'leave', '사현서');
  assert.equal(state.field.companionEquipped['사현서'].armor, 'item.gear.forge-aegis');
  const afterLeave = reload(state);
  assert.equal(afterLeave.field.companionEquipped['사현서'].armor, 'item.gear.forge-aegis');

  // 재합류: 장비와 스펙 그대로 유지
  changeParty(afterLeave, 'join', '사현서');
  assert.equal(companionHealth(afterLeave, '사현서').maximum, baseHp + 12);

  // 다시 동행 종료 + 신뢰 하락(30) 상태에서도 새 장착은 불가하지만 기존 장비 해제는 가능!
  changeParty(afterLeave, 'leave', '사현서');
  setTrust(afterLeave, {'사현서': 30, '해원결': 65, '남라온': 42});
  assert.throws(() => equipCmd(afterLeave, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서'}), /동행/);

  equipCmd(afterLeave, {type: 'unequip', id: 'item.gear.forge-aegis', person: '사현서', slot: 'armor'});
  assert.equal(afterLeave.field.companionEquipped, undefined);
  // 최대 HP 축소 후에도 companionHp가 클램프되어 세이브 검증 통과
  const afterUnequip = reload(afterLeave);
  changeParty(afterUnequip, 'join', '사현서');
  assert.equal(companionHealth(afterUnequip, '사현서').current, baseHp);
  assert.equal(companionHealth(afterUnequip, '사현서').maximum, baseHp);
});

test('공유 가방 수량 불변식: 보유 1개는 1인만 착용, 보유 2개는 등반자·동료 동시 착용, 판매·합성·분해·선물 보호', () => {
  const state = setupPartyState();
  // 보유 1개인 적열 단조 대검을 사현서가 장착
  equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서'});
  // 등반자도, 해원결도 같은 1개를 중복 장착 불가
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade'}), /여분이 없어/);
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '해원결'}), /여분이 없어/);

  // 판매 불가(여분 0)
  const offer = fieldView(state).sellOffers.find(row => row.id === 'item.gear.crimson-blade');
  assert.equal(offer.sellableQuantity, 0);
  assert.match(offer.blocked, /동료가 장착 중/);

  // 보유 2개인 황동장 파수 흉갑: 등반자 + 사현서 동시 착용 가능
  equipCmd(state, {type: 'equip', id: 'item.gear.brass-cuirass'});
  equipCmd(state, {type: 'equip', id: 'item.gear.brass-cuirass', person: '사현서'});
  assert.throws(() => equipCmd(state, {type: 'equip', id: 'item.gear.brass-cuirass', person: '해원결'}), /여분이 없어/);
  assert.ok(reload(state));

  // 마력석 합성: 동료가 낀 마력석은 합성 재료 여분에서 제외
  const dimStr = manaStoneId('STR', 'dim');
  state.items[dimStr] = 3;
  equipCmd(state, {type: 'equip', id: dimStr, person: '사현서', slot: 'stone1'});
  const fuse = stoneFusePreview(state, [dimStr, dimStr, dimStr]);
  assert.equal(fuse.full, false);
  assert.equal(fuse.tray.length, 2);

  // 층 완료 보상 분해: 연구가 끝난 장비라도 동료가 착용 중이면 여분에서 제외되어 '장착 중'으로 보호된다
  const dismantleState = structuredClone(state);
  dismantleState.place = 'bellgate';
  dismantleState.tower.highestFloor = 35;
  dismantleState.items['floor-reward.2'] = 1; // 벌집 어깨덮개 (방어구)
  const hiveProj = LAB_PROJECTS.find(entry => entry.kind === 'gear' && entry.needs.some(need => need.ids.includes('floor-reward.2')));
  dismantleState.tower.yard = {...(dismantleState.tower.yard || {}), lab: {...(dismantleState.tower.yard?.lab || {}), done: [hiveProj.id], task: null}};
  equipCmd(dismantleState, {type: 'equip', id: 'floor-reward.2', person: '해원결', slot: 'armor'});
  const dvLocked = dismantleView(dismantleState);
  const lockedEntry = dvLocked.locked.find(row => row.id === 'floor-reward.2');
  assert.ok(lockedEntry && lockedEntry.spare === 0 && lockedEntry.why?.tag === '장착 중');
  equipCmd(dismantleState, {type: 'unequip', id: 'floor-reward.2', person: '해원결', slot: 'armor'});
  const dvReady = dismantleView(dismantleState);
  assert.ok(dvReady.ready.some(row => row.id === 'floor-reward.2' && row.spare === 1));

  // 동적 아이템 회수 시 초과 장착 자동 정리
  takeDynamicItem(state, 'item.gear.crimson-blade', 1);
  assert.equal(state.field.companionEquipped['사현서']?.weapon, undefined);
  assert.ok(reload(state));

  // 변조된 세이브(수량 초과 중복 장착 / 비고정 NPC 키)는 restoreRecord에서 거부
  const forgedQty = JSON.parse(JSON.stringify(state));
  forgedQty.items['item.gear.lotus-staff'] = 1;
  forgedQty.field.equipped = {...forgedQty.field.equipped, weapon: 'item.gear.lotus-staff'};
  forgedQty.field.companionEquipped = {'사현서': {weapon: 'item.gear.lotus-staff'}};
  assert.throws(() => restoreRecord(forgedQty));

  const forgedNpc = JSON.parse(JSON.stringify(state));
  forgedNpc.field.companionEquipped = {'지어낸사람': {weapon: 'item.gear.lotus-staff'}};
  assert.throws(() => restoreRecord(forgedNpc));
});

function enterCombatFloor(state, floor = 10) {
  const floors = Array.from({length: floor + 1}, (_, n) => n);
  state.place = 'tower' + floor;
  state.visited = [...new Set([...state.visited, ...floors.map(n => 'tower' + n)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {
    activeFloor: floor,
    highestFloor: floor,
    exploredFloors: floors,
    clearedFloors: floors.slice(0, -1),
    observedFloors: floors.slice(1),
    hornObserved: true,
    gate100Opened: floor > 100,
  });
  return state;
}

test('고정 NPC 장비 스펙(공격·치유·최대HP·피격방어·역할효과·행동속도)이 라운드 전투에 실제 반영되고 검증을 통과한다', () => {
  const base = enterCombatFloor(setupPartyState(), 10);

  // 장비 착용 전 라운드 시뮬레이션
  const beforeCtx = roundContext(base);
  const beforeRound = buildCombatRound(base, {kind: 'attack', profile: {affinity: 1}, base: 40, label: '근접 공격'}, {
    tactic: 'balanced',
    combo: null,
    combos: [],
    rows: [
      {name: '사현서', slot: 'attack', auto: false},
      {name: '해원결', slot: 'ability', target: '사현서', auto: false},
      {name: '남라온', slot: 'defend', auto: false},
    ],
  });
  const beforeSahyunAtk = beforeRound.events.find(e => e.actor === '사현서' && e.kind === 'attack').damage;

  // 장비 착용 후 동일 전투 비교
  const geared = structuredClone(base);
  equipCmd(geared, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서', slot: 'weapon'});  // STR +3, VIT +1
  equipCmd(geared, {type: 'equip', id: 'item.gear.forge-aegis', person: '사현서', slot: 'armor'});     // VIT +4, STR +2
  equipCmd(geared, {type: 'equip', id: manaStoneId('STR', 'radiant'), person: '사현서', slot: 'stone1'}); // STR +3
  equipCmd(geared, {type: 'equip', id: manaStoneId('DEX', 'radiant'), person: '사현서', slot: 'stone2'}); // DEX +3
  equipCmd(geared, {type: 'equip', id: 'item.gear.lotus-staff', person: '해원결', slot: 'weapon'});    // INT +3, WIS +1
  equipCmd(geared, {type: 'equip', id: 'item.gear.willow-circlet', person: '해원결', slot: 'accessory'}); // INT +3, WIS +3
  equipCmd(geared, {type: 'equip', id: manaStoneId('WIS', 'radiant'), person: '해원결', slot: 'stone1'}); // WIS +3

  // 1) 최대 HP 증가 & 행동 속도 증가
  const afterCtx = roundContext(geared);
  const beforeSahyun = beforeCtx.party.find(m => m.name === '사현서');
  const afterSahyun = afterCtx.party.find(m => m.name === '사현서');
  assert.equal(afterSahyun.maximum, beforeSahyun.maximum + 15); // VIT +5 -> +15 HP
  assert.equal(afterSahyun.speed, beforeSahyun.speed + 4); // DEX +4

  // 2) 공격 피해 증가 & 치유량 증가 & 피격 피해 경감
  // 치유 차이를 측정하기 위해 사현서 체력을 깎아 둔다
  changeCompanionHp(base, '사현서', -60);
  changeCompanionHp(geared, '사현서', -60);
  const baseHealRound = buildCombatRound(base, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'attack', auto: false},
      {name: '해원결', slot: 'ability', target: '사현서', auto: false},
      {name: '남라온', slot: 'defend', auto: false},
    ],
  });
  const gearedHealRound = buildCombatRound(geared, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'attack', auto: false},
      {name: '해원결', slot: 'ability', target: '사현서', auto: false},
      {name: '남라온', slot: 'defend', auto: false},
    ],
  });
  const afterSahyunAtk = gearedHealRound.events.find(e => e.actor === '사현서' && e.kind === 'attack').damage;
  const beforeHeal = baseHealRound.events.find(e => e.actor === '해원결' && e.kind === 'ability').heal;
  const afterHeal = gearedHealRound.events.find(e => e.actor === '해원결' && e.kind === 'ability').heal;
  assert.ok(afterSahyunAtk > beforeSahyunAtk, `expected geared attack (${afterSahyunAtk}) > base (${beforeSahyunAtk})`);
  assert.ok(afterHeal > beforeHeal, `expected geared heal (${afterHeal}) > base (${beforeHeal})`);

  // 3) 피격 방어력: 사현서가 직접 맞을 때 방어구 VIT로 피해 경감
  const baseDefTest = structuredClone(base);
  const gearedDefTest = structuredClone(geared);
  const strikeBase = buildCombatRound(baseDefTest, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'role', target: baseDefTest.player.name, auto: false}, // 호위 자세로 등반자 대신 피격
      {name: '해원결', slot: 'defend', auto: false},
      {name: '남라온', slot: 'defend', auto: false},
    ],
  });
  const strikeGeared = buildCombatRound(gearedDefTest, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'role', target: gearedDefTest.player.name, auto: false},
      {name: '해원결', slot: 'defend', auto: false},
      {name: '남라온', slot: 'defend', auto: false},
    ],
  });
  const dmgBefore = strikeBase.strikes.find(s => s.target.name === '사현서')?.damage ?? 0;
  const dmgAfter = strikeGeared.strikes.find(s => s.target.name === '사현서')?.damage ?? 0;
  assert.ok(dmgBefore > 0 && dmgAfter < dmgBefore, `expected geared damage taken (${dmgAfter}) < base (${dmgBefore})`);

  // 4) 실제 라운드 스테이징 + validStagedCombat 검증 + 리로드 후 커밋 + 교전 중 동료 장비 변경 차단
  advanceScene(geared, {kind: 'discover', discovery: 'tower10-attack-melee', expectedTurn: geared.turn}, true);
  assert.ok(geared.pendingReply?.scene);
  assert.ok(validStagedCombat(geared, geared.pendingReply.scene));
  const loaded = reload(geared);
  finishScene(loaded, loaded.pendingReply.id);
  assert.ok(reload(loaded));
  if (!loaded.tower.clearedFloors.includes(10)) {
    assert.throws(() => equipCmd(loaded, {type: 'unequip', id: 'item.gear.crimson-blade', person: '사현서'}), /교전 중/);
  }
});

test('탱커·지휘 동료의 역할 스탯 장비와 장비 마모·수리가 전투 성능에 정확히 반영된다', () => {
  const state = enterCombatFloor(setupPartyState(), 10);
  changeParty(state, 'leave', '남라온');
  changeParty(state, 'join', '사현우'); // 얼음 방벽: 2라운드 동안 파티 피해 −25% (역할 스탯 VIT)
  setTrust(state, {'사현서': 70, '해원결': 65, '사현우': 75});

  // 사현우 기본 얼음 방벽: 25%
  const roundBefore = buildCombatRound(state, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'defend', auto: false},
      {name: '해원결', slot: 'defend', auto: false},
      {name: '사현우', slot: 'ability', auto: false},
    ],
  });
  assert.equal(roundBefore.record.statuses.party.shield.pct, 25);

  // 사현우에게 VIT +4 방어구 + VIT +2 마력석 = VIT +6 (+3%p 방벽) 장착
  equipCmd(state, {type: 'equip', id: 'item.gear.forge-aegis', person: '사현우', slot: 'armor'});
  equipCmd(state, {type: 'equip', id: manaStoneId('VIT', 'clear'), person: '사현우', slot: 'stone1'});
  const roundAfter = buildCombatRound(state, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'defend', auto: false},
      {name: '해원결', slot: 'defend', auto: false},
      {name: '사현우', slot: 'ability', auto: false},
    ],
  });
  assert.equal(roundAfter.record.statuses.party.shield.pct, 28);

  // 마모 3단계(수리 필요) 시 해당 방어구 스펙이 비활성화되어 마력석 VIT +2(+1%p)만 남는다
  state.tower.npcTrail = {environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {'item.gear.forge-aegis': 3}, lining: null, brace: null};
  const roundWorn = buildCombatRound(state, {kind: 'defend', label: '방어 태세'}, {
    tactic: 'balanced', combo: null, combos: [],
    rows: [
      {name: '사현서', slot: 'defend', auto: false},
      {name: '해원결', slot: 'defend', auto: false},
      {name: '사현우', slot: 'ability', auto: false},
    ],
  });
  assert.equal(roundWorn.record.statuses.party.shield.pct, 26);
});

test('UI 렌더링: 수첩 I 전환 바, 수첩 III 인물 기록·보관 회수, 가방 상세, 성장, 전투 라운드 카드 모두 정상 표시', () => {
  const state = setupPartyState();
  equipCmd(state, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서', slot: 'weapon'});
  equipCmd(state, {type: 'equip', id: 'item.gear.forge-aegis', person: '사현서', slot: 'armor'});

  // ① 등반자 수첩 I: 착용자 전환 바 & 동료 선택 시 5파츠 패널 + 스탯 요약
  const bookDefault = renderClimberBook(state, 'status', {open: true});
  assert.match(bookDefault, /data-act="book-gear-wearer"/);
  assert.match(bookDefault, /사현서/);
  assert.match(bookDefault, /남라온/);

  const bookAlly = renderClimberBook(state, 'status', {open: true, gearWearer: '사현서'});
  assert.match(bookAlly, /data-companion-equipment="사현서"/);
  assert.match(bookAlly, /적열 단조 대검/);
  assert.match(bookAlly, /단련 흑철 갑옷/);
  assert.match(bookAlly, /최대 HP \+15/);

  // ② 동반자 뷰(수첩 III / 클래식 동반자 창): 신뢰 60+ 해제/교체 + 신뢰 미만 잠금 안내
  const compUnlocked = companionView({state, places: PLACES, selectedCompanion: '사현서'});
  assert.match(compUnlocked, /data-companion-equipment="사현서"/);
  assert.match(compUnlocked, /data-person="사현서"/);
  const compLocked = companionView({state, places: PLACES, selectedCompanion: '남라온'});
  assert.match(compLocked, /equip-lock-note/);
  assert.match(compLocked, /60/);

  // ③ 가방 상세: 보유/여분 + 등반자·동료 원클릭 장착/해제
  const fv = fieldView(state);
  const crimson = fv.bag.find(i => i.id === 'item.gear.crimson-blade');
  const bagHtml = bagEquipmentControl(crimson, fv);
  assert.match(bagHtml, /사현서 · 무기 · 착용 중/);
  assert.match(bagHtml, /data-person="사현서"/);
  assert.match(bagHtml, /여분 없음/);

  // ④ 비동행 시 만난 사람 목록의 보관 장비 회수 블록
  changeParty(state, 'leave', '사현서');
  const entries = buildRelationEntries(statusData(state));
  const sahyunRow = relationRowHTML(entries.find(e => e.name === '사현서'), state);
  assert.match(sahyunRow, /장착 보관 중인 장비/);
  assert.match(sahyunRow, /적열 단조 대검/);
  assert.match(sahyunRow, /data-command="unequip"/);

  // ⑤ 성장 패널 & 전투 라운드 패널
  changeParty(state, 'join', '사현서');
  const growthHtml = npcGrowthPanel(state, '사현서');
  assert.match(growthHtml, /장착 장비 보정/);
  enterCombatFloor(state, 10);
  const roundView = combatRoundView(state);
  assert.equal(roundView.members.find(m => m.name === '사현서').equippedCount, 2);
  const roundHtml = partyRoundPanel(state);
  assert.match(roundHtml, /장비 2/);
});

test('레거시 호감도 모드(친구 60+·연인·부정 관계)와 직업 무기 자동 지급·교체 충돌 방지 검증', () => {
  // 1) 레거시 호감도 모드(relationshipTrust 부재)에서도 60+ 친구·확정 연인은 해금, 부정 관계(헤어진 사이)는 차단
  const legacy = setupPartyState();
  delete legacy.career.relationshipTrust;
  legacy.affinityCheckpoint = {throughTurn: legacy.turn, scores: {'사현서': 62, '해원결': 55, '남라온': 75}};
  legacy.log.push(
    {id: 'rel-lover', role: 'system', place: legacy.place, turn: legacy.turn, text: '해원결과 연인 사이가 되었다.', rpChange: {field: 'relationship', person: '해원결', value: '연인'}},
    {id: 'rel-breakup', role: 'system', place: legacy.place, turn: legacy.turn, text: '남라온과 헤어진 사이가 되었다.', rpChange: {field: 'relationship', person: '남라온', value: '헤어진 사이'}},
  );
  assert.equal(companionEquipEligibility(legacy, '사현서').canEquip, true);
  assert.equal(companionEquipEligibility(legacy, '해원결').canEquip, true);
  assert.equal(companionEquipEligibility(legacy, '남라온').canEquip, false);
  equipCmd(legacy, {type: 'equip', id: 'item.gear.crimson-blade', person: '사현서', slot: 'weapon'});
  equipCmd(legacy, {type: 'equip', id: 'item.gear.lotus-staff', person: '해원결', slot: 'weapon'});
  assert.throws(() => equipCmd(legacy, {type: 'equip', id: 'item.gear.forge-aegis', person: '남라온', slot: 'armor'}));
  assert.ok(reload(legacy));

  // 2) 동료가 직업 기본 무기의 유일한 1자루를 끼고 있을 때 전직·무기 교체가 수량 불변식을 깨뜨리지 않는다
  const jobState = createGame({name: '전직시험자', sheet: {level: '15'}}, {firstMeeting: '사현서', travelTogether: true});
  setTrust(jobState, {'사현서': 70});
  const swordsmanRes = advanceJob(jobState, 'swordsman');
  assert.ok(swordsmanRes.ok, swordsmanRes.reason);
  const s = swordsmanRes.state;
  const mainId = s.field.equipped.weapon;
  assert.ok(mainId);
  // 등반자가 기본 무기를 벗고 사현서에게 유일한 1자루를 장착시킨 뒤, 등반자가 직업 주무기 장착을 시도
  equipCmd(s, {type: 'unequip', id: mainId, slot: 'weapon'});
  equipCmd(s, {type: 'equip', id: mainId, person: '사현서', slot: 'weapon'});
  const blockedSwap = equipJobWeapon(s, 'main');
  assert.equal(blockedSwap.ok, false);
  assert.match(blockedSwap.reason, /가방에 해당 무기가 없습니다/);
  assert.ok(reload(s));

  // 사현서가 낀 무기를 보유 2자루로 늘리면 등반자와 사현서가 동시에 장착할 수 있고 세이브 검증 통과
  s.items[mainId] = 2;
  const okSwap = equipJobWeapon(s, 'main');
  assert.ok(okSwap.ok, okSwap.reason);
  assert.equal(okSwap.state.field.equipped.weapon, mainId);
  assert.equal(okSwap.state.field.companionEquipped['사현서'].weapon, mainId);
  assert.ok(reload(okSwap.state));
});
