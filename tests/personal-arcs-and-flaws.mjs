import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {
  ARC_KEEPSAKES,
  PERSONAL_ARC_ORDER,
  completedPersonalArcId,
  detectPersonalArcId,
  personalArcMailDeliveryMultiplier,
  personalArcSceneRule,
  personalArcSellBonusRate,
  personalArcView,
} from '../dist/game/personal-arcs.js';
import {
  FLAW_COOLDOWN_MINUTES,
  activeFlawTrigger,
  detectFlawIds,
  flawClimateResilience,
  flawTriggerSceneRule,
  flawTriggerView,
  hasFlawResilience,
} from '../dist/game/flaw-triggers.js';
import {coldExposure} from '../dist/game/town-climate.js';
import {fieldView} from '../dist/game/field-kit.js';
import {playerEditor} from '../dist/ui/player-editor.js';

const actionIds = state => cityActions(state).map(a => a.id);
const runAction = (state, id) => {
  const action = cityActions(state).find(a => a.id === id);
  assert.ok(action, `expected action ${id} at ${state.place}`);
  assert.ok(!action.blocked, `action ${id} blocked: ${action.blocked}`);
  return advanceScene(state, {kind: 'discover', discovery: id, expectedTurn: state.turn}, false);
};
const movePlace = (state, place, floor = null) => {
  state.place = place;
  if (!state.discovered.includes(place)) state.discovered.push(place);
  if (!state.visited.includes(place)) state.visited.push(place);
  state.tower.activeFloor = floor;
};

test('personal arcs auto-detect from origin prose or explicit arcId, and blank profiles stay untouched', () => {
  const blank = createGame({name: '빈손'});
  assert.equal(detectPersonalArcId(blank.player), null);
  assert.equal(blank.field.personalArc, undefined);
  assert.equal(blank.field.flawState, undefined);
  assert.equal(personalArcSceneRule(blank), null);
  assert.equal(flawTriggerSceneRule(blank), null);

  const auto = createGame({name: '여울', origin: '죽은 언니 이름으로 온 편지의 발송지를 찾는다.'});
  assert.equal(detectPersonalArcId(auto.player), 'missing-letter');
  assert.equal(auto.field.personalArc.arcId, 'missing-letter');
  assert.match(personalArcSceneRule(auto), /끊긴 편지/);

  const explicit = createGame({name: '측량손', arcId: 'vanishing-map'});
  assert.equal(explicit.player.arcId, 'vanishing-map');
  assert.equal(explicit.field.personalArc.arcId, 'vanishing-map');

  const html = playerEditor({player: {name: '시험자', sheet: {stats: {}, resources: {}}}, mode: 'create'});
  assert.match(html, /name="arcId"/);
  for (const id of PERSONAL_ARC_ORDER) assert.match(html, new RegExp(id));
});

test('missing-letter 5-stage arc completes with A/B branch, keepsake, mail passive and legacy save restore', () => {
  const s = createGame({name: '우편손', origin: '매년 오던 편지가 올해만 끊겼다.'});
  assert.ok(actionIds(s).includes('arc:missing-letter:step1'));
  runAction(s, 'arc:missing-letter:step1');
  assert.equal(personalArcView(s).stage, 1);

  movePlace(s, 'sailport');
  runAction(s, 'arc:missing-letter:step2');
  assert.equal(personalArcView(s).stage, 2);

  // 3단계: A/B 갈림길 모두 표시, B 선택
  assert.ok(actionIds(s).includes('arc:missing-letter:step3:A'));
  assert.ok(actionIds(s).includes('arc:missing-letter:step3:B'));
  runAction(s, 'arc:missing-letter:step3:B');
  assert.equal(personalArcView(s).branch, 'B');

  // 4단계: 노을쇠에서 진행
  movePlace(s, 'redforge');
  runAction(s, 'arc:missing-letter:step4');
  assert.equal(personalArcView(s).stage, 4);

  // 5단계: 종문성에서 B 결말 완결
  movePlace(s, 'bellgate');
  runAction(s, 'arc:missing-letter:step5:B');
  assert.equal(completedPersonalArcId(s), 'missing-letter');
  assert.equal(personalArcView(s).endingTitle, '장부에 되돌린 이름');
  assert.equal(s.items[ARC_KEEPSAKES['missing-letter']], 1);
  assert.equal(personalArcMailDeliveryMultiplier(s), 0.75);
  validateRecord(s);

  // 구버전 세이브 복원 확인
  const legacy = createGame({name: '옛손', origin: '수문이 열리기 전에 잠길 길을 지도에 옮긴다.'});
  delete legacy.field.personalArc;
  restoreRecord(legacy);
  assert.equal(legacy.field.personalArc.arcId, 'vanishing-map');
});

test('homeland-debt 5-stage arc requires coins for honest branch A and grants sell bonus passive', () => {
  const s = createGame({name: '밀손', arcId: 'homeland-debt'});
  runAction(s, 'arc:homeland-debt:step1');
  movePlace(s, 'fourways');
  runAction(s, 'arc:homeland-debt:step2');

  // 동화 부족 시 갈림길 A는 막히고 B는 열림
  s.field.coins = 10;
  const branchA = cityActions(s).find(a => a.id === 'arc:homeland-debt:step3:A');
  assert.ok(branchA.blocked);
  s.field.coins = 30;
  runAction(s, 'arc:homeland-debt:step3:A');
  assert.equal(s.field.coins, 5);

  movePlace(s, 'sailport');
  runAction(s, 'arc:homeland-debt:step4');
  movePlace(s, 'bellgate');
  runAction(s, 'arc:homeland-debt:step5:A');
  assert.equal(personalArcSellBonusRate(s), 0.05);
  assert.equal(s.items[ARC_KEEPSAKES['homeland-debt']], 1);

  // 매각가 +5% 실반영 확인
  const plain = createGame({name: '비교손'});
  s.items['item.town.trade-bell'] = 1;
  plain.items['item.town.trade-bell'] = 1;
  movePlace(s, 'redforge');
  movePlace(plain, 'redforge');
  const boosted = fieldView(s, {mode: 'sell'}).sellOffers.find(o => o.id === 'item.town.trade-bell');
  const normal = fieldView(plain, {mode: 'sell'}).sellOffers.find(o => o.id === 'item.town.trade-bell');
  assert.ok(boosted.price > normal.price);
  validateRecord(s);
});

test('bio-resonance triggers with strong partner, respects 24h cooldown, protects 원새벽 secret, and masters at 3 overcomes', () => {
  const s = createGame(
    {name: '향손', bio: '오메가 · 향 강도 8 · 페로몬에 민감하다'},
    {firstMeeting: '사현서', travelTogether: true}
  );
  assert.deepEqual(detectFlawIds(s.player), ['bio-resonance']);
  // 0턴에는 발동하지 않는다
  assert.equal(activeFlawTrigger(s), null);

  // 1턴 이후 강한 형질 동료 사현서와 동행 중 발동
  s.turn = 1;
  assert.equal(activeFlawTrigger(s)?.id, 'bio-resonance');
  assert.match(flawTriggerSceneRule(s), /형질 공명/);
  assert.ok(actionIds(s).includes('flaw:bio-resonance:partner'));
  assert.ok(actionIds(s).includes('flaw:bio-resonance:endure'));
  assert.ok(actionIds(s).includes('flaw:bio-resonance:stabilize'));

  const trustBefore = characterAffinities(s).get('사현서')?.score ?? 0;
  runAction(s, 'flaw:bio-resonance:partner');
  assert.equal((characterAffinities(s).get('사현서')?.score ?? 0) - trustBefore, 3);
  assert.equal(s.field.focused, true);

  // 24시간 쿨다운 동안 재발동 금지
  assert.equal(activeFlawTrigger(s), null);

  // 2회·3회 극복 → 영구 보정 「길들인 파장」 획득 후 돌발 종료
  s.clock.elapsedMinutes += FLAW_COOLDOWN_MINUTES + 10;
  runAction(s, 'flaw:bio-resonance:endure');
  s.clock.elapsedMinutes += FLAW_COOLDOWN_MINUTES + 10;
  runAction(s, 'flaw:bio-resonance:endure');
  assert.equal(hasFlawResilience(s, 'bio-resonance'), true);
  assert.equal(flawTriggerView(s).items[0].mastered, true);
  s.clock.elapsedMinutes += FLAW_COOLDOWN_MINUTES + 10;
  assert.equal(activeFlawTrigger(s), null);
  assert.match(flawTriggerSceneRule(s), /길들인 파장/);
  validateRecord(s);
});

test('temperature flaw masters into climate resistance after 3 overcomes', () => {
  const s = createGame({
    name: '설산손',
    sheet: {limits: '매서운 추위와 한기에 약해 금세 기력이 빠진다.'},
  });
  assert.ok(detectFlawIds(s.player).includes('flaw-temperature'));
  movePlace(s, 'snowcrest');
  s.turn = 1;
  assert.equal(coldExposure(s).warm, false);
  assert.equal(activeFlawTrigger(s)?.id, 'flaw-temperature');

  for (let i = 0; i < 3; i++) {
    runAction(s, 'flaw:flaw-temperature:endure');
    s.clock.elapsedMinutes += FLAW_COOLDOWN_MINUTES + 10;
  }
  assert.equal(hasFlawResilience(s, 'flaw-temperature'), true);
  assert.equal(flawClimateResilience(s, 'snowcrest'), true);
  assert.equal(coldExposure(s).warm, true);
  validateRecord(s);
});
