import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord, updatePlayerProfile, validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {
  AFFILIATION_GROUPS,
  AFFILIATION_ITEMS,
  OUTCAST_INITIAL_DEBT,
  WHITEBELL_GUILD_FEE,
  activeAffiliation,
  adjustBellwatchDiscipline,
  adjustCanaanSuspicion,
  affiliationMagoPrice,
  affiliationSceneRule,
  affiliationView,
  bellwatchSuspended,
  caravanDutyOverdue,
  joinableAffiliationsHere,
  outcastDebt,
  outcastNeedsGuildVouch,
  recordWhitebellAscent,
  startPlaceOptionsFor,
  whitebellSuspended,
} from '../dist/game/affiliations.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {playerEdits} from '../dist/game/player-profile.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {innStayPreview} from '../dist/game/town-inns.js';
import {bankQuote, bankView} from '../dist/game/bank.js';
import {townStanding} from '../dist/game/town-standing.js';
import {coldExposure} from '../dist/game/town-climate.js';
import {canaanInvitationReady} from '../dist/game/canaan.js';
import {expeditionEncounter} from '../dist/game/expedition.js';
import {performWorldEventAction, worldEventsView} from '../dist/game/world-events.js';
import {playerEditor} from '../dist/ui/player-editor.js';

const score = (state, name) => characterAffinities(state).get(name)?.score ?? 0;
const actionIds = state => cityActions(state).map(a => a.id);
const runCityEvent = (state, id) => {
  const action = cityActions(state).find(a => a.id === id);
  assert.ok(action, `expected city action ${id} at ${state.place}`);
  assert.ok(!action.blocked, `action ${id} unexpectedly blocked: ${action.blocked}`);
  return advanceScene(state, {kind: 'discover', discovery: id, expectedTurn: state.turn}, false);
};

test('all 5 affiliations expose start places with autonomous 종문성 last', () => {
  for (const group of Object.values(AFFILIATION_GROUPS)) {
    for (const post of Object.values(group.posts)) {
      const opts = startPlaceOptionsFor(`${group.id}:${post.id}`);
      assert.ok(opts.length >= 1);
      assert.equal(opts.at(-1).value, 'bellgate');
      if (post.defaultStartPlace !== 'bellgate') {
        assert.equal(opts[0].value, post.defaultStartPlace);
        assert.equal(opts.length, 2);
      }
    }
  }
  const html = playerEditor({player: {name: '시험자', sheet: {stats: {}, resources: {}}}, mode: 'create'});
  for (const key of ['bellwatch:clerk', 'caravan:deckhand', 'whitebell:pilgrim', 'outcast:debtor', 'canaan:procession']) {
    assert.match(html, new RegExp(key));
  }
  assert.match(html, /name="startPlace"/);
});

test('bellwatch starts at 종문성 with standing bonus, quarantine pass, mago surcharge, world-event evidence and discipline loop', () => {
  const s = createGame({name: '서기손', affiliation: 'bellwatch:clerk'});
  assert.equal(s.place, 'bellgate');
  assert.equal(s.field.coins, 10);
  assert.equal(s.items[AFFILIATION_ITEMS.bellwatchSeal], 1);
  assert.equal(score(s, '위새봄'), 35);
  assert.equal(score(s, '주연호'), 20);
  assert.equal(score(s, '모세'), -20);
  assert.equal(townStanding(s, 'bellgate').affiliationBonus, 2);
  assert.equal(affiliationMagoPrice(s, 10).price, 12);

  // 가나안 초대 문턱이 75로 상승한다.
  s.log.push({id: crypto.randomUUID(), role: 'system', place: 'bellgate', turn: s.turn, text: '신뢰', affinityShift: [
    {person: '모세', points: 85}, {person: '미리암', points: 85}, {person: '카인', points: 85},
  ]});
  assert.equal(canaanInvitationReady(s), false);
  s.log.push({id: crypto.randomUUID(), role: 'system', place: 'bellgate', turn: s.turn, text: '신뢰', affinityShift: [
    {person: '모세', points: 15}, {person: '미리암', points: 15}, {person: '카인', points: 15},
  ]});
  assert.equal(canaanInvitationReady(s), true);

  // 종루 소식 착수 시 기본 근거 +1
  const news = worldEventsView(s);
  const openEv = news.open[0];
  if (openEv) {
    performWorldEventAction(s, {type: 'wev-accept', id: openEv.id, role: openEv.roles[0].id, expectedRevision: s.field.revision});
    s.place = openEv.place;
    performWorldEventAction(s, {type: 'wev-step', id: openEv.id, expectedRevision: s.field.revision});
    const after = worldEventsView(s).accepted.find(ev => ev.id === openEv.id);
    assert.ok(after.evidence.record >= 1 || after.evidence.testimony >= 1);
  }

  // 규율 경고 3 도달 → 혜택 정지 → 종문성 소명으로 복구
  s.place = 'bellgate';
  adjustBellwatchDiscipline(s, 3);
  assert.equal(bellwatchSuspended(s), true);
  assert.equal(townStanding(s, 'bellgate').affiliationBonus, 0);
  runCityEvent(s, 'aff-bellwatch-hearing');
  assert.equal(bellwatchSuspended(s), false);
  assert.equal(townStanding(s, 'bellgate').affiliationBonus, 2);

  // 열꽃성 검역 관문 간소 통과
  s.place = 'feverbloom';
  assert.ok(actionIds(s).includes('gate-credentials'));

  // 도입 사건 후 소속 이탈
  s.place = 'bellgate';
  runCityEvent(s, 'aff-bellwatch-briefing');
  runCityEvent(s, 'aff-bellwatch-resign');
  assert.equal(activeAffiliation(s), null);
  assert.equal(townStanding(s, 'bellgate').affiliationBonus, 0);
  validateRecord(s);
});

test('caravan starts at faction hub or autonomous 종문성, gets trade/travel perks, and pauses when duty is overdue', () => {
  const s = createGame({name: '선원손', affiliation: 'caravan:deckhand'});
  assert.equal(s.place, 'sailport');
  assert.equal(s.field.coins, 18);
  assert.equal(s.items[AFFILIATION_ITEMS.caravanPass], 1);
  assert.equal(score(s, '차무연'), 35);
  assert.match(s.log[0].text, /돛나루/);

  // 자율형 종문성 시작 선택
  const free = createGame({name: '자율선원', affiliation: 'caravan:broker', startPlace: 'bellgate'});
  assert.equal(free.place, 'bellgate');
  assert.equal(free.field.coins, 18);

  // 이동 시간 -15% 검증 (돛나루 → 노을쇠 기본 30분 → 25분)
  const beforeClock = s.clock.elapsedMinutes;
  advanceScene(s, {kind: 'move', place: 'redforge', expectedTurn: s.turn}, false);
  assert.ok(s.clock.elapsedMinutes - beforeClock < 30);

  // 특산품 매입 -10% / 타 지역 매도 +20% 비교 (종문성 맷돌골 발효 맥아)
  s.place = 'bellgate';
  const plain = createGame({name: '보통손'});
  plain.field.coins = 50;
  s.field.coins = 50;
  const caravanOffer = fieldView(s, {mode: 'buy'}).townShops.flatMap(sh => sh.offers).find(o => o.id === 'item.town.trade-malt');
  const plainOffer = fieldView(plain, {mode: 'buy'}).townShops.flatMap(sh => sh.offers).find(o => o.id === 'item.town.trade-malt');
  assert.ok(caravanOffer.price < plainOffer.price);

  // 7일 경과 시 당번 연체 → 혜택 정지 → 물류 보고로 복구
  s.clock.elapsedMinutes += 7 * 24 * 60;
  assert.equal(caravanDutyOverdue(s), true);
  s.place = 'sailport';
  runCityEvent(s, 'aff-caravan-duty');
  assert.equal(caravanDutyOverdue(s), false);
  validateRecord(s);
});

test('whitebell starts at 눈마루 with climate resist, free lodging, guild fee and ascent scrutiny loop', () => {
  const s = createGame({name: '순례손', affiliation: 'whitebell:pilgrim'});
  assert.equal(s.place, 'snowcrest');
  assert.equal(s.items[AFFILIATION_ITEMS.whitebellRosary], 1);
  assert.equal(s.items['item.town.fur-cloak'], 1);
  assert.equal(coldExposure(s).warm, true);
  assert.equal(innStayPreview(s, 8).free, true);

  // 0층 무료 보급 제외
  s.place = 'tower0';
  s.tower.activeFloor = 0;
  assert.equal(expeditionEncounter(s).rewards.length, 0);

  // 길드 본부 첫 등록 시 등록비 15닢 요구
  s.field.coins = 10;
  assert.throws(() => performFieldAction(s, {type: 'guild-register', expectedRevision: s.field.revision}), /등록비/);
  s.field.coins = WHITEBELL_GUILD_FEE + 5;
  performFieldAction(s, {type: 'guild-register', expectedRevision: s.field.revision});
  assert.equal(s.field.coins, 5);

  // 탑 신규 층 5회 돌파 → 교단의 시선 5/5 정지 → 눈마루 변론으로 복구
  for (let f = 1; f <= 5; f++) recordWhitebellAscent(s, f);
  assert.equal(whitebellSuspended(s), true);
  s.place = 'snowcrest';
  s.tower.activeFloor = null;
  assert.equal(innStayPreview(s, 8).free, false);
  runCityEvent(s, 'aff-whitebell-apologia');
  assert.equal(whitebellSuspended(s), false);
  assert.equal(innStayPreview(s, 8).free, true);
  validateRecord(s);
});

test('outcast debtor starts at 노을쇠 with debt/vouch gates, mago discount, bank block and clearable path', () => {
  const s = createGame({name: '채무손', affiliation: 'outcast:debtor'});
  assert.equal(s.place, 'redforge');
  assert.equal(s.field.coins, 2);
  assert.equal(outcastDebt(s), OUTCAST_INITIAL_DEBT);
  assert.equal(outcastNeedsGuildVouch(s), true);
  assert.equal(affiliationMagoPrice(s, 10).price, 8);

  // 중심 도시 여관 +2닢 할증 & 종루은행 예금 제한
  const plainRedforge = createGame({name: '보통손'});
  plainRedforge.place = 'redforge';
  assert.equal(innStayPreview(s, 8).price, innStayPreview(plainRedforge, 8).price + 2);
  assert.match(bankQuote(bankView(s), 'deposit', 1).error, /채무/);

  // 0층 길드 등록은 신원 보증 전 차단
  s.place = 'tower0';
  assert.throws(() => performFieldAction(s, {type: 'guild-register', expectedRevision: s.field.revision}), /신원 보증/);

  // 노을쇠에서 신원 보증 + 뒷골목 의뢰 + 채무 완제
  s.place = 'redforge';
  runCityEvent(s, 'aff-outcast-vouch');
  assert.equal(outcastNeedsGuildVouch(s), false);
  assert.equal(innStayPreview(s, 8).price, innStayPreview(plainRedforge, 8).price);

  runCityEvent(s, 'aff-outcast-blackmarket');
  assert.equal(s.field.coins, 26);
  s.field.coins = 100;
  runCityEvent(s, 'aff-outcast-pay-debt');
  assert.equal(outcastDebt(s), 0);
  assert.equal(bankView(s).depositBlocked, '');
  validateRecord(s);
});

test('canaan supports sanctuary start, suspicion loop, legacy save restoration and prompt rule', () => {
  // 구버전 호출은 종문성 유지, 명시적 promisehold 시작 지원
  const legacy = createGame({name: '옛간부', affiliation: 'canaan:procession'});
  assert.equal(legacy.place, 'bellgate');
  delete legacy.field.affiliation;
  restoreRecord(legacy);
  assert.equal(legacy.field.affiliation.group, 'canaan');

  const base = createGame({name: '성소간부', affiliation: 'canaan:procession', startPlace: 'promisehold'});
  assert.equal(base.place, 'promisehold');
  assert.match(base.log[0].text, /약속의 땅/);

  // 종문성 비밀 임무 → 의심도 +2 → 추가 상승 시 프롬프트 주의 문구 → 성소 흔적 정리
  base.place = 'bellgate';
  runCityEvent(base, 'aff-canaan-smuggle-list');
  adjustCanaanSuspicion(base, 1);
  assert.equal(base.field.affiliation.suspicion, 3);
  assert.match(affiliationSceneRule(base), /의심도가 높아/);
  assert.match(affiliationView(base).statusText, /감시 주의/);

  base.place = 'promisehold';
  runCityEvent(base, 'aff-canaan-cover-tracks');
  assert.equal(base.field.affiliation.suspicion, 0);
  validateRecord(base);
});

test('existing unaffiliated characters can join affiliations & select arcs mid-game without losing progress', () => {
  // 1) 기존 무소속 캐릭터 (보유금 250닢, 길드 등록 완료 상태)
  const s = createGame({name: '기존무소속'});
  s.field.coins = 250;
  assert.equal(s.player.affiliation, undefined);
  assert.equal(s.field.affiliation, undefined);

  // 편집 UI · 상태 수첩 · 등반자 수첩에 무소속 합류 경로가 노출된다
  const editHtml = playerEditor({mode: 'edit', player: s.player, origin: s.player, state: s});
  assert.match(editHtml, /소속 합류 \(중도 가입\)/);
  assert.match(editHtml, /name="affiliation"/);
  assert.match(editHtml, /name="arcId"/);
  assert.match(renderStatusNotebook(s, 'status'), /무소속 \(자유 등반자\)/);
  assert.match(renderStatusNotebook(s, 'status'), /data-command="aff-join"/);
  const bookHtml = renderClimberBook(s, 'quest');
  assert.match(bookHtml, /소속 합류/);
  assert.match(bookHtml, /data-command="aff-join"/);

  // 프로필 편집으로 중도 합류 (항로·대상로 조합 + 개인 아크 선택)
  const patch = playerEdits(s.player, {...s.player, affiliation: 'caravan:deckhand', arcId: 'missing-letter'});
  assert.equal(patch.affiliation, 'caravan:deckhand');
  assert.equal(patch.arcId, 'missing-letter');
  updatePlayerProfile(s, patch);
  assert.equal(s.field.coins, 250, '기존 보유금이 덮어쓰여서는 안 된다');
  assert.equal(activeAffiliation(s)?.group.id, 'caravan');
  assert.equal(s.items[AFFILIATION_ITEMS.caravanPass], 1);
  assert.ok(s.discovered.includes('sailport'));
  assert.equal(s.field.personalArc?.arcId, 'missing-letter');
  assert.ok((characterAffinities(s).get('차무연')?.score ?? 0) >= 10);
  validateRecord(s);

  // 현직 활동 중에는 프로필 편집으로 소속을 임의 변경할 수 없다
  assert.throws(() => updatePlayerProfile(s, {affiliation: 'bellwatch:clerk'}), /이미 항로·대상로 조합/);
  // 편집 창에서도 현직 소속은 읽기 전용 안내로 전환된다
  const activeEditHtml = playerEditor({mode: 'edit', player: s.player, origin: s.player, state: s});
  assert.match(activeEditHtml, /현재 소속/);
  assert.doesNotMatch(activeEditHtml, /name="affiliation"/);

  // 2) 이탈 후 자유 신분이 되면 같은/다른 소속으로 재합류할 수 있다
  s.place = 'sailport';
  if (!s.visited.includes('sailport')) s.visited.push('sailport');
  runCityEvent(s, 'aff-caravan-manifest');
  runCityEvent(s, 'aff-caravan-resign');
  assert.equal(activeAffiliation(s), null);
  assert.equal(s.field.affiliation.left, true);
  const rejoinEdit = playerEditor({mode: 'edit', player: s.player, origin: s.player, state: s});
  assert.match(rejoinEdit, /data-affiliation-left="1"/);
  assert.match(rejoinEdit, /name="affiliation"/);

  // 재합류(무적자 · 이미 길드 등록된 상태라면 guildVouched 보존)
  s.place = 'tower0';
  if (!s.discovered.includes('tower0')) s.discovered.push('tower0');
  if (!s.visited.includes('tower0')) s.visited.push('tower0');
  s.tower.exploredFloors = [0];
  s.tower.activeFloor = 0;
  performFieldAction(s, {type: 'guild-register', expectedRevision: s.field.revision});
  updatePlayerProfile(s, {affiliation: 'outcast:smuggler'});
  assert.equal(activeAffiliation(s)?.group.id, 'outcast');
  assert.equal(s.field.affiliation.left, false);
  assert.equal(outcastNeedsGuildVouch(s), false);
  assert.equal(outcastDebt(s), 0);
  validateRecord(s);

  // 3) 거점 도시 현장 합류(aff-join): 종문성에서 종루·주민회 입단, 잘못된 도시는 차단
  const townChar = createGame({name: '거점합류'});
  townChar.field.coins = 120;
  assert.ok(joinableAffiliationsHere(townChar).some(o => o.value === 'bellwatch:clerk'));
  assert.throws(() => performFieldAction(townChar, {type: 'aff-join', id: 'whitebell:pilgrim', expectedRevision: townChar.field.revision}), /눈마루/);
  assert.throws(() => performFieldAction(townChar, {type: 'aff-join', id: 'canaan:procession', expectedRevision: townChar.field.revision}), /약속의 땅/);
  const joinMsg = performFieldAction(townChar, {type: 'aff-join', id: 'bellwatch:clerk', expectedRevision: townChar.field.revision});
  assert.match(joinMsg, /거점 입단/);
  assert.equal(townChar.field.coins, 120);
  assert.equal(activeAffiliation(townChar)?.group.id, 'bellwatch');
  assert.equal(townChar.items[AFFILIATION_ITEMS.bellwatchSeal], 1);
  validateRecord(townChar);
});
