import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, restoreRecord, validateRecord, PLACES} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {addDynamicQuest, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {profileModelLimit, SHEET_FIELDS} from '../dist/game/player-profile.js';
import {townShopItems} from '../dist/game/city-markets.js';
import {expeditionItems} from '../dist/game/expedition.js';
import {yardItems} from '../dist/game/yard-data.js';
import {ranchItems} from '../dist/game/ranch-data.js';
import {labItems} from '../dist/game/lab-data.js';
import {kitchenItems} from '../dist/game/kitchen-data.js';
import {MANA_STONES} from '../dist/game/mana-stones.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {ROMANTIC_SCENE_LIMIT, SCENE_LIMIT, SYSTEM_LIMIT} from '../dist/game/model-limits.js';
import {buildChapterSummaryRequest, commitChapterSummary} from '../dist/game/chapter-memory.js';
import {validateSummaryResponse} from '../dist/game/summary-schema.js';
import {composeMail, syncMailState, visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {buildOocRequest, localOocAnswer} from '../dist/game/ooc.js';
import {MAX_REGENERATION_INSTRUCTIONS, regenerationGuidanceReserve, withRegenerationGuidance} from '../dist/game/regeneration-guidance.js';
import {journalView} from '../dist/ui/views.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {handleModelRequest} from '../server/model-routes.js';
import {saveSettings} from '../server/model-vault.js';
import {applySystemWithCache} from '../dist/game/prompt-cache.js';
import {AUTH_SECRET, signedRequest} from './support/signed-request.mjs';
import {createTestD1} from './support/game-test-d1.mjs';

function structuredReply(scene, {itemUpdates = [], updates = []} = {}) {
  return JSON.stringify({
    version: 1,
    scene,
    choices: ['미소 짓는다.', '다음 이야기를 꺼낸다.'],
    updates,
    partyEvents: [],
    questUpdates: [],
    itemUpdates: itemUpdates.map(u => ({
      id: null,
      category: null,
      subcategory: null,
      description: null,
      effect: null,
      ...u,
    })),
    coinUpdates: [],
    discoveries: [],
    travel: null,
  });
}
function stageAct(state, text, options) {
  advanceScene(state, {kind: 'act', text, expectedTurn: state.turn}, true);
  const req = buildSceneRequest(state, state.pendingReply.id, options);
  return {...req, scene: JSON.parse(req.prompt)};
}

test('1. 950-turn late-game save preserves engagement ring, all menu & RP gifts, shared travel places, and historical chapter notes under full bag/quest pressure', () => {
  const partner = '사현서';
  const s = createGame({name: '여울', homeCity: 'bellgate'}, {firstMeeting: partner, travelTogether: true});
  s.field.coins = 200_000;
  s.affinityCheckpoint = {throughTurn: 0, scores: {[partner]: 92}};

  // Turn 1~15: 종문성 동행 및 일반 취향 선물(별빛 유리 만년필 — token 없는 일반 선물)
  for (let i = 0; i < 14; i++) {
    advanceScene(s, {kind: 'act', text: `현서와 종문성 거리를 걸으며 ${i + 1}번째 이야기를 나눈다.`, expectedTurn: s.turn}, false);
  }
  s.items['item.gift.star-pen'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.star-pen', person: partner, expectedRevision: s.field.revision});

  // 자유 롤플레이(RP)로 직접 건넨 가방 아이템 선물(수공예 유리 오르골)
  grantDynamicItem(s, {name: '수공예 유리 오르골', category: '기념품', subcategory: '선물·기념품', quantity: 1});
  advanceScene(s, {kind: 'act', text: '사현서에게 수공예 유리 오르골을 선물한다.', expectedTurn: s.turn}, true);
  finishScene(s, s.pendingReply.id, {
    provider: 'test',
    model: 'test',
    text: structuredReply([
      {gm: '여울은 사현서에게 수공예 유리 오르골을 건네주었다.'},
      {speaker: partner, text: '소리가 맑군. 내 책상 위에 두지.'},
    ], {
      itemUpdates: [{action: 'remove', name: '수공예 유리 오르골', quantity: 1, evidence: '여울은 사현서에게 수공예 유리 오르골을 건네주었다.'}],
    }),
  });

  // 고백 선물 → 연인 확정 (노을쇠)
  advanceWorldClock(s, 24 * 60);
  moveTo(s, 'redforge');
  advanceScene(s, {kind: 'act', text: '노을쇠 대장간 골목을 함께 구경한다.', expectedTurn: s.turn}, false);
  s.items['item.gift.crescent-necklace'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.crescent-necklace', person: partner, expectedRevision: s.field.revision});

  // 약혼 반지 청혼 → 약혼자 확정 (돛나루)
  advanceWorldClock(s, 24 * 60);
  moveTo(s, 'sailport');
  advanceScene(s, {kind: 'act', text: '돛나루 푸른 돛 잔교 끝에서 바다 바람을 맞는다.', expectedTurn: s.turn}, false);
  s.items['item.gift.nebula-ring'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.nebula-ring', person: partner, expectedRevision: s.field.revision});

  // 함께 먼 바깥 마을들로 여행 (구름닻 → 해가림 → 윤슬개) + 기념일 선물(둘만의 별자리 랜턴)
  advanceWorldClock(s, 24 * 60);
  moveTo(s, 'cloudanchor');
  advanceScene(s, {kind: 'act', text: '구름닻 구름 바다 위 판자 길을 나란히 걷는다.', expectedTurn: s.turn}, false);
  s.items['item.gift.star-lantern'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.star-lantern', person: partner, expectedRevision: s.field.revision});

  moveTo(s, 'sunveil');
  advanceScene(s, {kind: 'act', text: '해가림 앉은탑 그늘 천막에서 차를 마신다.', expectedTurn: s.turn}, false);
  moveTo(s, 'glimmercove');
  advanceScene(s, {kind: 'act', text: '윤슬개 바닷가 모래 비탈에서 반짝이는 물결을 바라본다.', expectedTurn: s.turn}, false);

  // 탑 1~3층 동반 등반 후 다시 종문성으로 귀환해 945턴까지 진행
  s.discovered = [...new Set([...s.discovered, 'tower1', 'tower2', 'tower3'])];
  s.visited = [...new Set([...s.visited, 'tower1', 'tower2', 'tower3'])];
  s.place = s.ui.target = 'tower1';
  advanceScene(s, {kind: 'act', text: '1층 오솔길을 함께 탐색한다.', expectedTurn: s.turn}, false);
  s.place = s.ui.target = 'tower2';
  advanceScene(s, {kind: 'act', text: '2층 통로를 함께 돌파한다.', expectedTurn: s.turn}, false);
  s.place = s.ui.target = 'tower3';
  advanceScene(s, {kind: 'act', text: '3층에서 등을 맞대고 나아간다.', expectedTurn: s.turn}, false);
  s.place = s.ui.target = 'bellgate';

  while (s.turn < 940) {
    s.turn += 1;
    const t = s.turn;
    s.log.push(
      {id: `p-${t}`, role: 'player', place: 'bellgate', turn: t, text: `종문성에서 일상 대화 ${t}턴을 이어간다.`},
      {id: `g-${t}`, role: 'gm', place: 'bellgate', turn: t, text: '종문성 거리의 종소리가 잔잔하게 울렸다.'},
      {id: `c-${t}`, role: 'companion', speaker: partner, place: 'bellgate', turn: t, text: '오늘 일정도 이상 없군.'},
    );
  }

  // 37개 장 요약 누적: 후반부 장(37장)의 3줄 요약에서는 초기 오르골·반지·윤슬개 여행이 밀려난 상황을 재현!
  for (let ch = 1; ch <= 37; ch++) {
    const fromTurn = (ch - 1) * 25 + 1;
    const toTurn = ch * 25;
    const notes = ch === 1
      ? ['종문성에서 여울에게 별빛 유리 만년필과 수공예 유리 오르골을 선물받고 책상에 두기로 약속했다.']
      : ch === 2
        ? ['돛나루에서 성운석 약혼 반지를 받아 약혼했고 윤슬개 바닷가를 함께 여행하며 조용한 안식처를 약속했다.']
        : [`제${ch}장 구간에서 여울과 종문성 순찰 일정을 맞추며 차를 마셨다.`];
    commitChapterSummary(s, {fromTurn, toTurn, trigger: 'interval'}, {
      title: ch === 2 ? '돛나루의 서약과 윤슬개 여행' : `제${ch}장 일상 기록`,
      lines: [`${ch}장 사건 1`, `${ch}장 사건 2`, `${ch}장 사건 3`],
      characterNotes: {[partner]: notes},
    }, {places: ch === 2 ? ['돛나루', '구름닻', '윤슬개'] : ['종문성']});
  }

  // 극단적인 후반부 인벤토리·퀘스트·시트 압박 주입(기존 32,000자 체제에서는 관계/기억이 전부 잘리던 조건)
  for (const field of SHEET_FIELDS) {
    s.player.sheet[field.key] = '세부 설정 기록 '.repeat(Math.ceil(profileModelLimit(field) / 8)).slice(0, profileModelLimit(field));
  }
  for (const it of [...townShopItems, ...expeditionItems, ...yardItems, ...ranchItems, ...labItems, ...kitchenItems, ...MANA_STONES]) {
    s.items[it.id] = 2;
  }
  for (let i = 0; i < 60; i++) grantDynamicItem(s, {name: `후반부 수집품 ${i}`, category: '재료', quantity: 1});
  for (let i = 0; i < 40; i++) {
    addDynamicQuest(s, {
      name: `후반부 장기 의뢰 ${i}`,
      objective: `긴 의뢰 목표 설명 ${i} ` + '상세 내용 '.repeat(35),
      steps: ['첫 번째 조사 단계', '두 번째 보고 단계'],
    }, {accept: true});
  }

  // 941턴: 플레이어가 옛 선물·반지·여행지를 묻는다!
  const req = stageAct(s, '현서야, 내가 선물했던 물건들이랑 우리 약혼 반지, 같이 여행 갔던 바닷가 마을 기억나?');
  assert.equal(ROMANTIC_SCENE_LIMIT, 38_000, '연인 확장 상한은 속도·기억 균형점인 38,000자');
  assert.equal(req.extendedMemory, true, '연인 이상 캐릭터 동행 시 확장 기억 예산 활성화');
  assert.ok(req.system.length <= SYSTEM_LIMIT, 'system은 SYSTEM_LIMIT 이내');
  assert.ok(req.system.length + req.prompt.length <= ROMANTIC_SCENE_LIMIT, '전체 프롬프트는 ROMANTIC_SCENE_LIMIT(38,000자) 이내');

  // 1) 약혼 반지·관계 단계·호감도가 잘리지 않고 온전히 보존됨
  assert.ok(req.scene.confirmedRelationships?.some(r => r.person === partner && r.relationship === '약혼자'), '메뉴 약혼도 confirmedRelationships에 유지됨');
  assert.ok(req.scene.playerAffinities?.some(a => a.person === partner && a.stage === '약혼자'), 'playerAffinities 약혼자 유지');
  assert.ok(req.scene.relationshipTokens?.some(t => t.person === partner && t.tokens.some(tok => tok.includes('성운석 약혼 반지'))), 'relationshipTokens 약혼 반지 유지');

  // 2) 연인 초압축 영구 앵커(romanticMemories)에 반지·모든 선물·모든 여행지가 1,500자 이내로 온전히 살아 있음!
  const dossier = req.scene.romanticMemories?.find(m => m.person === partner);
  assert.ok(dossier, '사현서의 romanticMemories 앵커가 포함됨');
  assert.ok(JSON.stringify(req.scene.romanticMemories).length <= 1_500, '초압축 불변 앵커는 1,500자 이내 유지');
  assert.equal(dossier.stage, '약혼자');
  assert.match(dossier.ringStatus, /반지 있음.*성운석 약혼 반지.*돛나루/);

  assert.match(dossier.gifts, /별빛 유리 만년필/, '초반 일반 취향 선물 기억 보존');
  assert.match(dossier.gifts, /수공예 유리 오르골/, '자유 RP로 건넨 가방 선물 기억 보존');
  assert.match(dossier.gifts, /은빛 초승달 목걸이/, '고백 선물 기억 보존');
  assert.match(dossier.gifts, /성운석 약혼 반지/, '약혼 반지 선물 기억 보존');
  assert.match(dossier.gifts, /둘만의 별자리 랜턴/, '기념일(date) 선물 기억 보존');

  for (const town of ['종문성', '노을쇠', '돛나루', '구름닻', '해가림', '윤슬개']) {
    assert.ok(dossier.places.includes(town), `함께 여행한 ${town} 방문 기록 보존`);
  }
  assert.match(dossier.places, /1~3층/, '함께 오른 탑 층계 보존');

  // 3) 대화와 맞닿은 옛 장·기억은 volatile tail(recalledRomanticArchive · recalledChapters)로 정확히 호출됨!
  const archiveEntry = req.scene.recalledRomanticArchive?.find(m => m.person === partner);
  assert.ok(archiveEntry, '회상 턴에 recalledRomanticArchive가 활성화됨');
  const archiveJoined = archiveEntry.notes.join(' | ');
  assert.match(archiveJoined, /수공예 유리 오르골/, '37장에 덮어써진 제1장 초기 기억 쪽지도 온디맨드 아카이브로 복원됨');
  assert.match(archiveJoined, /윤슬개/, '제2장 여행 기억 쪽지도 온디맨드 아카이브로 복원됨');
  assert.ok(req.scene.recalledChapters?.some(ch => ch.chapter === 2 && ch.recalled === true), '키워드 일치 옛 장이 recalledChapters로 올라옴');

  // 4) 다시 받기 추가 지침(2,000자) 결합 시에도 38,000자 한도 안에서 안전 동작
  const maxGuidance = '현서는 약혼 반지를 만지며 차분하게 회상한다. '.repeat(120).slice(0, MAX_REGENERATION_INSTRUCTIONS).trim();
  const reserve = regenerationGuidanceReserve(maxGuidance);
  const prepared = buildSceneRequest(s, s.pendingReply.id, {reserveTotal: reserve.total, reserveSystem: reserve.system});
  const guided = withRegenerationGuidance(prepared, maxGuidance);
  assert.equal(guided.extendedMemory, true);
  assert.ok(guided.system.length + guided.prompt.length <= ROMANTIC_SCENE_LIMIT);
  finishScene(s, s.pendingReply.id);

  // 5) 일지(journalView) · 설정(gameSettingsView) · OOC에서도 연인 장기 기억이 즉시 조회됨
  const jHtml = journalView({state: s, places: PLACES, search: {}, summaryBusy: false, modelReady: true});
  assert.match(jHtml, /연인 영구 기억 원장 \(1명\)/);
  assert.match(jHtml, /성운석 약혼 반지/);
  assert.match(jHtml, /윤슬개/);

  const sHtml = gameSettingsView({state: s, activeTab: 'ai', modelStatus: {phase: 'ready', registeredModels: [], configuredProviders: ['openai']}});
  assert.match(sHtml, /연인 강화 기억 1명 활성.*38,000자/);

  const oocLocal = localOocAnswer(s, '사현서한테 준 선물이랑 같이 여행 간 곳 알려줘');
  assert.match(oocLocal, /성운석 약혼 반지/);
  assert.match(oocLocal, /윤슬개/);
  const oocReq = buildOocRequest(s, '현서와 어디 여행 갔었지?');
  assert.equal(oocReq.extendedMemory, true);
  assert.match(oocReq.prompt, /수공예 유리 오르골/);
});

test('2. accurately distinguishes verbal engagement without a ring vs pure-RP ring exchange, and enforces strict epistemic boundaries with third-party NPCs', () => {
  const s = createGame({name: '여울'}, {firstMeeting: '차무연', travelTogether: true});

  // 구두 RP로만 약혼자가 된 상태(반지 전달 없음)
  s.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: 'bellgate',
    turn: s.turn,
    text: '차무연 관계 · 약혼자',
    rpChange: {field: 'relationship', person: '차무연', value: '약혼자'},
    source: 'ai',
  });

  const noRingTurn = stageAct(s, '무연과 차를 마신다.');
  const noRingDossier = noRingTurn.scene.romanticMemories.find(m => m.person === '차무연');
  assert.ok(noRingDossier);
  assert.match(noRingDossier.ringStatus, /반지 전달 기록 없음/, '반지 없이 약혼한 경우 반지 없음을 명시');
  finishScene(s, s.pendingReply.id, {
    provider: 'test',
    model: 'test',
    text: structuredReply([
      {gm: '여울은 품에서 직접 세공한 청금석 은반지를 꺼내 차무연의 네 번째 손가락에 끼워 주었다.'},
      {speaker: '차무연', text: '이 반지, 평생 안 뺄게.'},
    ]),
  });

  // 순수 서술형 RP로 반지를 끼워 준 뒤에는 반지 유무가 즉시 '반지 있음'으로 전환됨!
  const withRingTurn = stageAct(s, '무연의 손을 바라본다.');
  const withRingDossier = withRingTurn.scene.romanticMemories.find(m => m.person === '차무연');
  assert.match(withRingDossier.ringStatus, /반지 있음.*청금석 은반지/);
  finishScene(s, s.pendingReply.id);

  // 지식 경계 검사: 차무연이 일행을 떠나고 비연인 동료(남라온)만 현장에 있을 때는 차무연의 사적 연인 원장이 노출되지 않고 기본 32,000자 한도가 유지됨!
  changeParty(s, 'leave', '차무연');
  changeParty(s, 'join', '남라온');
  const thirdPartyTurn = stageAct(s, '라온아, 오늘 날씨가 참 맑네.');
  assert.equal(thirdPartyTurn.extendedMemory, undefined, '비연인만 현장에 있을 때는 기본 SCENE_LIMIT 유지');
  assert.equal(thirdPartyTurn.scene.romanticMemories, undefined, '자리에 없는 연인의 사적 원장은 제3자 장면에 섞이지 않음');
  assert.ok(thirdPartyTurn.system.length + thirdPartyTurn.prompt.length <= SCENE_LIMIT);
  finishScene(s, s.pendingReply.id);
});

test('3. chapter summary 6-line capacity, romantic letter memory injection, and Worker 38,000-char extendedMemory transport validation', async t => {
  const partner = '해원결';
  const s = createGame({name: '여울'}, {firstMeeting: partner, travelTogether: true});
  s.field.coins = 50_000;
  s.affinityCheckpoint = {throughTurn: 0, scores: {[partner]: 96}};
  s.items['item.gift.crescent-necklace'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.crescent-necklace', person: partner, expectedRevision: s.field.revision});
  advanceWorldClock(s, 24 * 60);
  s.items['item.gift.moon-ring'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.moon-ring', person: partner, expectedRevision: s.field.revision});

  moveTo(s, 'orchardfold');
  moveTo(s, 'fourways');
  moveTo(s, 'charwood');
  moveTo(s, 'snowcrest');
  advanceScene(s, {kind: 'act', text: '눈마루 성당 계단을 원결과 함께 걷는다.', expectedTurn: s.turn}, false);

  // 장 요약 요청 & 6줄 기억 쪽지 검증
  changeParty(s, 'meet', '남라온');
  advanceScene(s, {kind: 'act', text: '원결, 라온과 함께 눈마루에서 이야기를 나눈다.', expectedTurn: s.turn}, false);
  const sumReq = buildChapterSummaryRequest(s, {fromTurn: 1, toTurn: s.turn, trigger: 'manual'});
  assert.equal(sumReq.extendedMemory, true);
  assert.deepEqual(sumReq.romanticCharacters, [partner]);
  const sumPayload = JSON.parse(sumReq.prompt);
  assert.ok(sumPayload.romanticAnchors[partner].ringStatus.includes('달빛 은 약혼 반지'));

  const sixNotes = [
    '여울에게 은빛 초승달 목걸이로 고백받아 연인이 된 뒤 달빛 은 약혼 반지로 약혼했다.',
    '종문성에서 첫 동행을 시작해 눈마루 설산 마을까지 함께 여행했다.',
    '눈마루 성당 계단을 나란히 걸으며 겨울이 지나도 함께하자고 약속했다.',
    '여울이 다치지 않도록 늘 치료 도구를 먼저 챙기기로 마음먹었다.',
    '함께 마신 따뜻한 차의 향기를 소중한 일상으로 기억하고 있다.',
    '다음 여정에서는 비늘못 차밭에도 함께 들르기로 이야기했다.',
  ];
  const checked = validateSummaryResponse(JSON.stringify({
    version: 1,
    title: '눈마루의 은반지 약속',
    summary: ['여울과 해원결은 약혼 반지를 나누고 눈마루를 여행했다.', '남라온과 눈마루에서 마주쳐 안부를 나눴다.', '다음 행선지를 함께 상의했다.'],
    characterNotes: [
      {person: partner, notes: sixNotes},
      {person: '남라온', notes: ['줄 1', '줄 2', '줄 3', '비연인은 4번째 줄부터 잘림']},
    ],
  }), {allowedPeople: sumReq.eligibleCharacters, romanticPeople: sumReq.romanticCharacters});
  assert.equal(checked.ok, true);
  assert.equal(checked.summary.characterNotes[partner].length, 6, '연인 이상 캐릭터는 6줄 모두 보존');
  assert.equal(checked.summary.characterNotes['남라온'].length, 3, '일반 캐릭터는 기존처럼 3줄 상한 유지');

  commitChapterSummary(s, sumReq.span, checked.summary, {places: sumReq.places});
  validateRecord(s);
  const reopened = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(reopened.field.chronicle.characterNotes[partner].lines.length, 6, '저장·복원 후에도 6줄 유지');

  // 연인 편지 요청(buildMailRequest)에도 반지·선물·여행지·6줄 기억 쪽지가 모두 실리고 extendedMemory 활성화
  changeParty(s, 'leave', partner);
  changeParty(s, 'dismiss', '남라온');
  s.place = 'bellgate';
  const sent = composeMail(s, {to: partner, toKind: 'fixed', text: '원결 씨, 우리 눈마루 여행이랑 약혼 반지 생각하며 편지 써요.'});
  s.clock.elapsedMinutes += 24 * 60 * 4;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.entry.id);
  assert.ok(reply);
  const mailReq = buildMailRequest(s, reply.id);
  assert.equal(mailReq.extendedMemory, true);
  assert.match(mailReq.context.bond, /달빛 은 약혼 반지/);
  assert.match(mailReq.context.bond, /눈마루/);
  assert.ok(mailReq.context.shared.some(line => line.includes('비늘못 차밭')), '6번째 기억 쪽지 줄까지 편지 문맥에 전달됨');

  // Worker 서버 엔드포인트: extendedMemory가 없으면 >32,000자 거절, extendedMemory:true면 35,000자 정상 통과, 40,000자는 거절!
  const DB = createTestD1();
  t.after(() => DB.raw.close());
  const env = {
    DB,
    TOWER_KEY_ENCRYPTION: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'),
    TOWER_AUTH_SECRET: AUTH_SECRET,
  };
  const user = 'romantic-limit-user';
  await saveSettings(env, user, {provider: 'openai', model: 'gpt-5', key: 'test-key'});
  t.mock.method(globalThis, 'fetch', async () => {
    const stream = [
      {model: 'gpt-5', choices: [{delta: {content: '{"version":1,"scene":[{"gm":"회상 장면"}],"choices":["대답한다.","웃는다."]}'}, finish_reason: 'stop'}]},
    ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join('');
    return new Response(stream, {headers: {'Content-Type': 'text/event-stream'}});
  });

  const bigPrompt = JSON.stringify({memory: '기'.repeat(35_000)});
  const rejectedReq = await signedRequest(new Request('https://game.test/api/game-model/scene', {
    method: 'POST',
    headers: {'oai-authenticated-user-id': user, 'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify({system: '규칙', prompt: bigPrompt, expectedProvider: 'openai', expectedModel: 'gpt-5'}),
  }), user);
  const rejectedRes = await handleModelRequest(rejectedReq, env);
  assert.equal(rejectedRes.status, 400, 'extendedMemory 없이는 32,000자 초과 요청 거절');

  const allowedReq = await signedRequest(new Request('https://game.test/api/game-model/scene', {
    method: 'POST',
    headers: {'oai-authenticated-user-id': user, 'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify({system: '규칙', prompt: bigPrompt, extendedMemory: true, expectedProvider: 'openai', expectedModel: 'gpt-5'}),
  }), user);
  const allowedRes = await handleModelRequest(allowedReq, env);
  assert.equal(allowedRes.status, 200, 'extendedMemory:true일 때는 38,000자 이내 연인 기억 프롬프트 정상 승인');

  const tooBigPrompt = JSON.stringify({memory: '기'.repeat(40_000)});
  const overCapReq = await signedRequest(new Request('https://game.test/api/game-model/scene', {
    method: 'POST',
    headers: {'oai-authenticated-user-id': user, 'Content-Type': 'application/json', Accept: 'application/json'},
    body: JSON.stringify({system: '규칙', prompt: tooBigPrompt, extendedMemory: true, expectedProvider: 'openai', expectedModel: 'gpt-5'}),
  }), user);
  const overCapRes = await handleModelRequest(overCapReq, env);
  assert.equal(overCapRes.status, 400, 'extendedMemory:true라도 38,000자 초과 요청은 거절');
});

test('4. prompt prefix stays 100% byte-identical across casual and memory-recall turns at Turn 940+ while keeping ordinary turns lean', () => {
  const partner = '사현서';
  const s = createGame({name: '여울', homeCity: 'bellgate'}, {firstMeeting: partner, travelTogether: true});
  s.field.coins = 50_000;
  s.affinityCheckpoint = {throughTurn: 0, scores: {[partner]: 95}};

  // 선물·약혼 반지·후원 애장품·여러 마을 여행 기록을 모두 보유한 장기 세이브 구성
  s.items['item.gift.star-pen'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.star-pen', person: partner, expectedRevision: s.field.revision});
  advanceWorldClock(s, 24 * 60);
  moveTo(s, 'redforge');
  s.items['item.gift.crescent-necklace'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.crescent-necklace', person: partner, expectedRevision: s.field.revision});
  advanceWorldClock(s, 24 * 60);
  moveTo(s, 'sailport');
  advanceScene(s, {kind: 'act', text: '돛나루 부두에서 바다를 바라본다.', expectedTurn: s.turn}, false);
  s.items['item.gift.nebula-ring'] = 1;
  performFieldAction(s, {type: 'gift', id: 'item.gift.nebula-ring', person: partner, expectedRevision: s.field.revision});
  moveTo(s, 'cloudanchor');
  moveTo(s, 'sunveil');
  moveTo(s, 'glimmercove');
  advanceScene(s, {kind: 'act', text: '윤슬개 바닷가 모래밭을 함께 걷는다.', expectedTurn: s.turn}, false);
  s.place = s.ui.target = 'bellgate';
  s.field.patronage = {
    keepsakes: {[partner]: 2},
    engraved: {[partner]: {text: '별이 식어도 함께 걷는다'}},
  };

  while (s.turn < 940) {
    s.turn += 1;
    const t = s.turn;
    s.log.push(
      {id: `p-${t}`, role: 'player', place: 'bellgate', turn: t, text: `종문성 일상 ${t}턴 대화를 이어간다.`},
      {id: `g-${t}`, role: 'gm', place: 'bellgate', turn: t, text: '저녁 바람이 잔잔하게 불었다.'},
      {id: `c-${t}`, role: 'companion', speaker: partner, place: 'bellgate', turn: t, text: '별일 없군.'},
    );
  }
  for (let ch = 1; ch <= 37; ch++) {
    commitChapterSummary(s, {fromTurn: (ch - 1) * 25 + 1, toTurn: ch * 25, trigger: 'interval'}, {
      title: ch === 2 ? '돛나루의 약혼과 윤슬개 바닷가' : `제${ch}장 종문성 일상`,
      lines: [`${ch}장 사건 1`, `${ch}장 사건 2`, `${ch}장 사건 3`],
      characterNotes: {
        [partner]: ch === 1
          ? ['여울에게 별빛 유리 만년필을 선물받아 소중히 챙겼다.']
          : ch === 2
            ? ['돛나루에서 성운석 약혼 반지를 받고 윤슬개 바닷가를 함께 여행했다.']
            : [`제${ch}장 종문성 순찰을 함께 마쳤다.`],
      },
    }, {places: ch === 2 ? ['돛나루', '윤슬개'] : ['종문성']});
  }

  // Turn 941: 평범한 일상 대화
  const casual1 = stageAct(s, '현서야, 오늘 저녁 뭐 먹을까?');
  assert.equal(casual1.scene.recalledRomanticArchive, undefined, '일상 턴에는 온디맨드 옛 장 아카이브 0줄');
  assert.equal(casual1.scene.recalledChapters, undefined, '일상 턴에는 온디맨드 옛 장 요약 0건');
  assert.equal(casual1.scene.storyChapters.length, 4, '최근 장 요약은 4장으로 고정');
  assert.ok(casual1.scene.recalledScenes.length <= 4, '일상 턴 회상 장면은 4건 이내');
  assert.ok(JSON.stringify(casual1.scene.romanticMemories).length <= 1_200, '초압축 연인 앵커는 1,200자 이내');
  finishScene(s, s.pendingReply.id);

  // Turn 942: 연속 일상 대화
  const casual2 = stageAct(s, '현서야, 오늘 바람이 참 시원하네.');
  assert.equal(casual2.scene.recalledRomanticArchive, undefined);
  assert.equal(casual2.scene.recalledChapters, undefined);
  finishScene(s, s.pendingReply.id);

  // Turn 943: 과거 반지·추억 회상 대화 (상점/도시전설 비촉발 → system과 prompt prefix 모두 100% 바이트 일치!)
  const recallTurn = stageAct(s, '현서야, 우리 약혼 반지 끼던 날이랑 예전 추억 기억나?');
  assert.ok(recallTurn.scene.recalledRomanticArchive?.some(e => e.person === partner && e.notes.some(n => n.includes('만년필') || n.includes('약혼 반지'))), '회상 턴에는 옛 장 아카이브가 꼬리에 온디맨드 주입됨');
  assert.ok(recallTurn.scene.recalledChapters?.some(ch => ch.chapter === 2), '회상 턴에는 키워드 일치 옛 장이 꼬리에 온디맨드 주입됨');
  finishScene(s, s.pendingReply.id);

  // Turn 944: 타 도시 여행지(윤슬개) 회상 대화 (cityLore가 volatile tail에 붙더라도 worldTime 앞 캐시 prefix는 100% 바이트 일치!)
  const travelRecallTurn = stageAct(s, '현서야, 같이 여행 갔던 윤슬개 바닷가 기억나?');
  assert.ok(travelRecallTurn.scene.recalledRomanticArchive?.some(e => e.person === partner && e.notes.some(n => n.includes('윤슬개'))), '여행지 회상 시 윤슬개 옛 장 아카이브 복원');
  assert.ok(travelRecallTurn.scene.recalledChapters?.some(ch => ch.chapter === 2), '여행지 회상 시 제2장 요약 복원');
  finishScene(s, s.pendingReply.id);

  // 핵심 검증: 941턴(일상) · 942턴(일상) · 943턴(반지/만년필 회상) 모두 system 100% 바이트 일치!
  assert.equal(casual1.system, casual2.system, '연속 일상 턴에서 system 100% 바이트 일치');
  assert.equal(casual2.system, recallTurn.system, '일상 턴 → 회상 턴 전환에서도 system 100% 바이트 일치');

  const prefixBeforeWorldTime = req => {
    const cut = req.prompt.indexOf(',"worldTime":');
    assert.ok(cut > 2000, '충분히 긴 캐시 prefix가 worldTime 앞에 위치');
    return req.prompt.slice(0, cut);
  };
  assert.equal(prefixBeforeWorldTime(casual1), prefixBeforeWorldTime(casual2), '연속 턴에서 romanticMemories·storyChapters 포함 전체 prefix 100% 바이트 일치');
  assert.equal(prefixBeforeWorldTime(casual2), prefixBeforeWorldTime(recallTurn), '회상 턴에서도 앞부분 캐시 prefix 100% 바이트 일치(온디맨드 회상은 worldTime 뒤에만 위치)');
  assert.equal(prefixBeforeWorldTime(casual2), prefixBeforeWorldTime(travelRecallTurn), '여행지 회상 턴에서도 앞부분 캐시 prefix 100% 바이트 일치');

  // Anthropic Opus 배경 캐시 분할(cacheOpusBackground)까지 실제 바이트 일치 확인!
  const opusBody1 = {messages: [{role: 'user', content: casual2.prompt}]};
  const opusBody2 = {messages: [{role: 'user', content: recallTurn.prompt}]};
  applySystemWithCache(opusBody1, 'anthropic', 'claude-opus-4-6', {system: casual2.system, kind: 'scene'});
  applySystemWithCache(opusBody2, 'anthropic', 'claude-opus-4-6', {system: recallTurn.system, kind: 'scene'});
  assert.ok(Array.isArray(opusBody1.messages[0].content) && opusBody1.messages[0].content[0].cache_control?.type === 'ephemeral');
  assert.equal(opusBody1.messages[0].content[0].text, opusBody2.messages[0].content[0].text, 'Opus 캐시 브레이크포인트 prefix 100% 바이트 일치');
});
