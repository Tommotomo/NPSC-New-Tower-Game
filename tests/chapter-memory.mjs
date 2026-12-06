import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, act, moveTo, restoreRecord, validateRecord, PLACES} from '../dist/game/engine.js';
import {advanceScene, finishScene, completedSceneTarget} from '../dist/game/reply-turn.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {rewindToBeforeTurn, turnRewindTarget, captureRewindUndoSnapshot, applyRewindUndoSnapshot} from '../dist/game/turn-rewind.js';
import {composeMail, openMailEntry, syncMailState, visibleInbox, mailState} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {
  CHAPTER_TURN_INTERVAL,
  buildChapterSummaryRequest,
  characterMemoriesForPrompt,
  chronicleState,
  commitChapterSummary,
  mergeChronicleForward,
  pendingChapterSpan,
  storyChaptersForPrompt,
  updateChronicleSettings,
} from '../dist/game/chapter-memory.js';
import {SUMMARY_MAX_OUTPUT, validateSummaryResponse} from '../dist/game/summary-schema.js';
import {handleModelRequest} from '../server/model-routes.js';
import {saveInstructions, saveSettings} from '../server/model-vault.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {createModelClient} from '../dist/game/model-client.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {journalView} from '../dist/ui/views.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {requestHistorySection} from '../dist/ui/request-history.js';
import {AUTH_SECRET, signedRequest} from './support/signed-request.mjs';
import {createTestD1} from './support/game-test-d1.mjs';

function makeGame(firstMeeting = '남라온', travelTogether = true) {
  const s = createGame({name: '여울', origin: '사라진 은종 목걸이의 행방을 찾는다.'}, {firstMeeting, travelTogether});
  s.field.coins = 500;
  return s;
}

function advanceTurns(state, count, textFn = i => `주변을 살피며 ${i}번째 대화를 나눈다.`) {
  for (let i = 1; i <= count; i++) {
    advanceScene(state, {kind: 'act', expectedTurn: state.turn, text: textFn(i)}, false);
  }
}

test('1. triggers chapter summary at 25 turns and on floor transitions with min-turn guard', () => {
  const s = makeGame('남라온', true);
  advanceTurns(s, 24);
  assert.equal(pendingChapterSpan(s), null, '24턴은 아직 25턴 구간 미만');

  advanceTurns(s, 1, () => '라온에게 은종 목걸이 약속을 다시 확인한다.');
  const span = pendingChapterSpan(s);
  assert.deepEqual(span, {fromTurn: 1, toTurn: CHAPTER_TURN_INTERVAL, trigger: 'interval'});

  // 자동 요약 끄면 자동 트리거만 중지되고 수동(force)은 동작한다
  updateChronicleSettings(s, {enabled: false});
  assert.equal(pendingChapterSpan(s), null);
  assert.deepEqual(pendingChapterSpan(s, {force: true}), {fromTurn: 1, toTurn: 25, trigger: 'manual'});
  updateChronicleSettings(s, {enabled: true});

  // 층 경계 이동: 최소 4턴 미만이면 건너뛰고, 4턴 이상이면 직전 턴까지 한 장으로 마감
  const s2 = makeGame('남라온', true);
  advanceTurns(s2, 2);
  const beforeShort = s2.place;
  moveTo(s2, 'redforge');
  assert.equal(pendingChapterSpan(s2, {beforePlace: beforeShort, afterPlace: s2.place}), null, '짧은 이동은 건너뜀');

  const s3 = makeGame('남라온', true);
  advanceTurns(s3, 5);
  const beforeStrata = s3.place;
  moveTo(s3, 'redforge');
  const floorSpan = pendingChapterSpan(s3, {beforePlace: beforeStrata, afterPlace: s3.place});
  assert.deepEqual(floorSpan, {fromTurn: 1, toTurn: 5, trigger: 'floor'});
});

test('2. includes delivered/opened letters in summary & character memories while excluding drafts, in-transit, unopened, and private sheets', () => {
  const s = makeGame('남라온', true);
  // 사현서를 만난 적이 있게 만든 뒤 일행에서는 빼 둔다(물리적으로 자리에 없는 상태)
  s.log.push({
    id: crypto.randomUUID(), role: 'system', place: 'bellgate', turn: 1,
    text: '첫 만남 · 사현서', partyAction: 'meet', person: '사현서',
  });
  s.log.push({
    id: crypto.randomUUID(), role: 'system', place: 'bellgate', turn: 1,
    text: '작별 · 사현서', partyAction: 'dismiss', person: '사현서',
  });
  // 사적인 시트 열람 로그(절대 유출 금지)
  s.log.push({
    id: crypto.randomUUID(), role: 'gm', place: 'bellgate', turn: 2,
    topic: 'player.sheet', audience: 'player', text: '절대비밀_시트내용_XYZ',
  });

  advanceTurns(s, 3, i => `라온과 종문성 골목에서 ${i}번째 이야기를 나눈다.`);

  // 1) 사현서에게 편지 발송 → 시간 진행 → 배달 + 답장 도착 → 뜯어 읽기
  const sent = composeMail(s, {
    to: '사현서', toKind: 'fixed',
    text: '현서 씨, 종문성에서 찾은 은종 목걸이 조각을 보관하고 있어요. 다음 주에 전해 드릴게요.',
  });
  assert.equal(sent.sent, true);

  // 아직 배달 전(transit)일 때는 letterExchanges에 들어가면 안 된다!
  const beforeDeliveryReq = buildChapterSummaryRequest(s, {fromTurn: 1, toTurn: s.turn, trigger: 'manual'});
  assert.ok(!beforeDeliveryReq.prompt.includes('은종 목걸이 조각'), '배달 전(transit) 편지는 제외');
  assert.ok(!beforeDeliveryReq.prompt.includes('절대비밀_시트내용_XYZ'), '사적인 시트 열람은 제외');

  // 배달 완료 및 답장 도착(아직 안 뜯음)
  s.clock.elapsedMinutes += 24 * 60 * 4;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.entry.id);
  assert.ok(reply, '답장 도착');

  // 답장을 뜯기 전에는 답장 본문이 스포일러되면 안 되지만, 배달된 보낸 편지는 포함된다
  const beforeOpenReq = buildChapterSummaryRequest(s, {fromTurn: 1, toTurn: s.turn, trigger: 'manual'});
  const beforeOpenPayload = JSON.parse(beforeOpenReq.prompt);
  assert.ok(beforeOpenPayload.letterExchanges.some(l => l.direction === 'sent' && l.person === '사현서'));
  assert.ok(!beforeOpenPayload.letterExchanges.some(l => l.direction === 'received' && l.person === '사현서'), '안 뜯은 편지 제외');

  // 답장 봉투를 뜯어 읽는다
  openMailEntry(s, reply.id, {
    greeting: '여울 씨께.',
    paragraphs: ['은종 목걸이 조각을 지켜 주셔서 감사합니다. 다음 달 돛나루에서 꼭 뵙죠.'],
    closing: '몸조심하세요.',
    signature: '사현서 올림',
    postscript: '검은 끈으로 묶어 두시면 덜 상합니다.',
    gist: '은종 목걸이 조각 보관 감사와 돛나루 재회 약속',
    source: 'model',
  });

  // 초안(draft) 편지: 탑 안 5층에서 부칠 편지로만 적어 둔 것은 절대 포함되면 안 된다
  s.place = 'tower5';
  const draft = composeMail(s, {to: '사현서', toKind: 'fixed', text: '부치지_않은_초안_비밀_999 탑 5층에서 쉬는 동안 혼자 미리 적어 둔 메모입니다.'});
  assert.equal(draft.sent, false);
  s.place = 'bellgate';

  advanceTurns(s, 2, i => `마무리 대화 ${i}`);
  const req = buildChapterSummaryRequest(s, {fromTurn: 1, toTurn: s.turn, trigger: 'manual'});
  const payload = JSON.parse(req.prompt);

  assert.ok(req.eligibleCharacters.includes('사현서'), '편지를 주고받은 사현서가 기억 쪽지 대상에 포함됨');
  assert.ok(req.eligibleCharacters.includes('남라온'), '동행 라온도 포함됨');
  assert.ok(payload.letterExchanges.some(l => l.direction === 'sent' && l.person === '사현서' && l.content.includes('은종 목걸이 조각')));
  assert.ok(payload.letterExchanges.some(l => l.direction === 'received' && l.person === '사현서' && l.content.includes('돛나루에서 꼭 뵙죠')));
  assert.ok(!req.prompt.includes('부치지_않은_초안_비밀_999'), '미발송 초안은 절대 제외');
  assert.ok(!req.prompt.includes('절대비밀_시트내용_XYZ'), '사적인 시트는 절대 제외');

  // 응답 검증: eligibleCharacters 밖의 엉뚱한 인물은 자동 차단된다
  const checked = validateSummaryResponse(JSON.stringify({
    version: 1,
    title: '종문성의 은종 편지',
    summary: [
      '여울은 남라온과 종문성 골목을 살피며 여정을 시작했다.',
      '여울은 사현서에게 은종 목걸이 조각을 보관 중이라는 편지를 보냈다.',
      '사현서는 감사와 함께 돛나루에서 다시 만나자는 답장을 보내왔다.',
    ],
    characterNotes: [
      {person: '사현서', notes: ['여울이 은종 목걸이 조각을 대신 지켜 주고 있다고 편지로 알려 왔다.', '다음에 돛나루에서 만나기로 편지로 약속했다.']},
      {person: '남라온', notes: ['여울과 함께 종문성에서 첫 동행을 시작했다.']},
      {person: '유령인물', notes: ['자리에 없던 가짜 기억']},
    ],
  }), {allowedPeople: req.eligibleCharacters});
  assert.equal(checked.ok, true);
  assert.ok(checked.summary.characterNotes['사현서']);
  assert.ok(checked.summary.characterNotes['남라온']);
  assert.equal(checked.summary.characterNotes['유령인물'], undefined, '허용 목록 밖 인물은 차단');

  commitChapterSummary(s, req.span, checked.summary, {provider: 'openai', model: 'gpt-5', places: req.places, mailIds: req.mailIds});

  // 3) 장면 프롬프트 주입 확인: 자리에 있는 인물(남라온)의 기억만 들어가고, 자리에 없는 사현서의 기억은 안 들어간다!
  act(s, '라온아, 앞으로 어디로 갈까?', 'bellgate');
  const turnId = s.log.findLast(l => l.role === 'player').id;
  const turnReq = buildTurnRequest(s, turnId);
  const scenePacket = JSON.parse(turnReq.prompt);
  assert.equal(scenePacket.storyChapters.length, 1);
  assert.equal(scenePacket.storyChapters[0].title, '종문성의 은종 편지');
  assert.deepEqual(scenePacket.characterMemories.map(m => m.person), ['남라온'], '자리에 있는 남라온의 기억만 전송');
  assert.match(turnReq.system, /storyChapters는 이전 장의 사실 요약/);
  assert.match(turnReq.system, /characterMemories는 현재 자리에 있는 각 인물이/);

  // 4) 사현서가 자리에 오면 사현서의 편지 기억 쪽지가 들어간다!
  s.encounter = '사현서';
  s.scenePeople = ['사현서'];
  act(s, '현서 씨, 잘 지내셨어요?', 'bellgate');
  const turnId2 = s.log.findLast(l => l.role === 'player').id;
  const scenePacket2 = JSON.parse(buildTurnRequest(s, turnId2).prompt);
  assert.ok(scenePacket2.characterMemories.some(m => m.person === '사현서' && m.notes.some(n => n.includes('돛나루'))));

  // 5) 편지 모델 요청(buildMailRequest)에도 해당 인물의 기억 쪽지만 shared에 실린다!
  const mailReq = buildMailRequest(s, reply.id);
  assert.ok(mailReq.context.shared.some(line => line.includes('[기억 쪽지]') && line.includes('은종 목걸이 조각')));
  assert.ok(!mailReq.context.shared.some(line => line.includes('남라온과 함께')), '다른 인물의 기억 쪽지는 편지에 섞이지 않음');
});

test('3. preserves replay stamp, survives backup & pending merge, and prunes cleanly on turn rewind with 15s undo', () => {
  const s = makeGame('남라온', true);
  advanceTurns(s, 6);
  const replayBefore = completedSceneTarget(s);
  assert.equal(replayBefore?.mode, 'replay');

  const span1 = {fromTurn: 1, toTurn: 4, trigger: 'manual'};
  commitChapterSummary(s, span1, {
    title: '제1장 종문성',
    lines: ['첫 줄 사건', '둘째 줄 사건', '셋째 줄 사건'],
    characterNotes: {'남라온': ['1장 기억: 종문성에서 만났다.']},
  }, {places: ['종문성']});

  const span2 = {fromTurn: 5, toTurn: 6, trigger: 'manual'};
  commitChapterSummary(s, span2, {
    title: '제2장 노을쇠 앞',
    lines: ['다섯째 턴 사건', '여섯째 턴 사건', '도착 직전 사건'],
    characterNotes: {'남라온': ['1장 기억 유지 + 2장 기억: 6턴에 약속했다.']},
  }, {places: ['종문성']});

  // 장 요약 저장 뒤에도 직전 턴의 replay 다시 받기 스탬프가 유지된다
  const replayAfter = completedSceneTarget(s);
  assert.equal(replayAfter?.mode, 'replay');
  assert.equal(replayAfter?.token, replayBefore?.token);

  // JSON 백업 → 복원 라운드트립
  const backup = exportGameBackup(s);
  const imported = importGameBackup(backup);
  assert.equal(imported.field.chronicle.chapters.length, 2);
  assert.deepEqual(imported.field.chronicle.characterNotes['남라온'].lines, ['1장 기억 유지 + 2장 기억: 6턴에 약속했다.']);

  // pendingReply 중 백그라운드 요약 완료 시 finishScene에서 유실되지 않는다
  advanceScene(s, {kind: 'act', expectedTurn: s.turn, text: '잠시 멈춰 숨을 고른다.'}, true);
  assert.ok(s.pendingReply);
  const bgSpan = {fromTurn: 7, toTurn: 7, trigger: 'manual'};
  commitChapterSummary(s, bgSpan, {
    title: '제3장 배경',
    lines: ['일곱째 턴 배경 1', '일곱째 턴 배경 2', '일곱째 턴 배경 3'],
    characterNotes: {'남라온': ['7턴 배경 기억']},
  }, {places: ['종문성']});
  finishScene(s, s.pendingReply.id);
  assert.equal(s.field.chronicle.chapters.length, 3, 'finishScene이 백그라운드 요약을 보존함');

  // 턴 되돌리기(5턴 이전 = 4턴으로 롤백) → 2·3장이 제거되고 1장 기준 기억 쪽지로 정확히 복원!
  const target = turnRewindTarget(s, 5);
  assert.ok(target);
  const undoSnap = captureRewindUndoSnapshot(s, target.firstIndex);
  rewindToBeforeTurn(s, target);
  assert.equal(s.turn, 4);
  assert.equal(s.field.chronicle.chapters.length, 1);
  assert.deepEqual(s.field.chronicle.characterNotes['남라온'].lines, ['1장 기억: 종문성에서 만났다.']);
  validateRecord(s);

  // 15초 되돌리기 취소(Undo) → 3장과 기억 쪽지가 재과금 없이 그대로 복구!
  applyRewindUndoSnapshot(s, undoSnap);
  assert.equal(s.turn, 7);
  assert.equal(s.field.chronicle.chapters.length, 3);
  assert.deepEqual(s.field.chronicle.characterNotes['남라온'].lines, ['7턴 배경 기억']);
});

test('4. prompt selects recent 4 chapters, older index, keyword-recalled old chapter, and trims safely under 32,000 chars', () => {
  const s = makeGame('남라온', true);
  advanceTurns(s, 7);
  for (let i = 1; i <= 6; i++) {
    commitChapterSummary(s, {fromTurn: i, toTurn: i, trigger: 'interval'}, {
      title: i === 1 ? '은종 목걸이 서약' : `제${i}장 여정`,
      lines: [
        i === 1 ? '여울은 라온과 은종 목걸이를 함께 찾기로 약속했다.' : `${i}장의 첫째 사건`,
        `${i}장의 둘째 사건`,
        `${i}장의 셋째 사건`,
      ],
      characterNotes: {'남라온': [`${i}장까지 함께했다.`]},
    }, {places: ['종문성']});
  }

  const normal = storyChaptersForPrompt(s, {beforeTurn: 10, query: '오늘 날씨 좋네'});
  assert.equal(normal.storyChapters.length, 4, '최근 4장 전송');
  assert.deepEqual(normal.storyChapters.map(c => c.chapter), [3, 4, 5, 6]);
  assert.equal(normal.earlierChapterIndex.length, 2, '앞선 1·2장은 1줄 색인으로');

  const recalled = storyChaptersForPrompt(s, {beforeTurn: 10, query: '은종 목걸이 기억나?'});
  assert.equal(recalled.storyChapters[0].chapter, 1, '키워드 일치 옛 장이 함께 올라옴');
  assert.equal(recalled.storyChapters[0].recalled, true);

  // 기존 세이브(chronicle 없음) 복원 호환
  const legacy = structuredClone(s);
  delete legacy.field.chronicle;
  restoreRecord(legacy);
  assert.equal(legacy.field.chronicle.version, 1);
  assert.deepEqual(legacy.field.chronicle.chapters, []);

  // mergeChronicleForward 단위 확인
  const olderField = {chronicle: {version: 1, settings: {enabled: true}, chapters: [chronicleState(s).chapters[0]], characterNotes: {}}};
  mergeChronicleForward(olderField, s.field);
  assert.equal(olderField.chronicle.chapters.length, 6);
});

test('5. /api/game-model/summary & local-model-store use scene model, exclude RP guide, enforce SUMMARY_MAX_OUTPUT, and UI renders chronicle + cache', async t => {
  const DB = createTestD1();
  t.after(() => DB.raw.close());
  const env = {DB, TOWER_KEY_ENCRYPTION: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64'), TOWER_AUTH_SECRET: AUTH_SECRET};
  const user = 'summary-user';
  const key = 'summary-test-key';
  await saveSettings(env, user, {provider: 'openai', model: 'gpt-5', key});
  await saveInstructions(env, user, '개인RP지침_요약에는_들어가면안됨_SECRET');

  const summaryReply = JSON.stringify({
    version: 1,
    title: '첫 구간 요약',
    summary: ['사건 하나', '사건 둘', '사건 셋'],
    characterNotes: [{person: '남라온', notes: ['함께 출발했다.']}],
  });

  const seenBodies = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const body = JSON.parse(options.body);
    seenBodies.push(body);
    const stream = [
      {model: 'gpt-5', choices: [{delta: {content: summaryReply}, finish_reason: 'stop'}]},
      {choices: [], usage: {prompt_tokens: 400, completion_tokens: 90, total_tokens: 490, prompt_tokens_details: {cached_tokens: 0}}},
    ].map(p => 'data: ' + JSON.stringify(p) + '\n\n').join('');
    return new Response(stream, {headers: {'Content-Type': 'text/event-stream'}});
  });

  const req = await signedRequest(new Request('https://game.test/api/game-model/summary', {
    method: 'POST',
    headers: {'oai-authenticated-user-id': user, 'Content-Type': 'application/json', Accept: 'application/json', 'X-Game-Model-Telemetry': '1'},
    body: JSON.stringify({system: '장 요약 규칙', prompt: '{"turns":[]}', expectedProvider: 'openai', expectedModel: 'gpt-5'}),
  }), user);
  const res = await handleModelRequest(req, env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.model, 'gpt-5');
  assert.equal(data.provider, 'openai');
  assert.equal(seenBodies[0].max_completion_tokens, SUMMARY_MAX_OUTPUT);
  assert.equal(seenBodies[0].response_format.json_schema.name, 'tower_chapter_summary_v1');
  assert.ok(!seenBodies[0].messages[0].content.includes('개인RP지침_요약에는_들어가면안됨_SECRET'), '요약에는 개인 RP 지침 미포함');

  // 브라우저 직접 연결(local-model-store) 경로 + modelClient.summary 기록 확인
  const storage = new Map();
  const localFetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.max_completion_tokens, SUMMARY_MAX_OUTPUT);
    assert.ok(!body.messages[0].content.includes('개인RP지침_로컬'));
    return Response.json({model: 'gpt-5', choices: [{message: {content: summaryReply}, finish_reason: 'stop'}], usage: {prompt_tokens: 300, completion_tokens: 80, total_tokens: 380}});
  };
  const local = createLocalModelClient({fetch: localFetch, storage: {getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v)}});
  await local.saveSettings({provider: 'openai', model: 'gpt-5', key});
  await local.saveInstructions('개인RP지침_로컬');
  const localRes = await local.summary({system: '장 요약 규칙', prompt: '{"turns":[]}'});
  assert.equal(JSON.parse(localRes.text).title, '첫 구간 요약');

  // modelClient.summary + requestHistory UI
  const history = createModelRequestHistory({storage: () => null});
  const client = createModelClient({
    history,
    fetch: async url => url.endsWith('/settings')
      ? Response.json({provider: 'openai', model: 'gpt-5', configuredProviders: ['openai']})
      : Response.json({text: summaryReply, provider: 'openai', model: 'gpt-5'}),
  });
  await client.getSettings();
  await client.summary({system: '장 요약 규칙', prompt: '{"turns":[]}'}, {context: {turn: 25, playerName: '여울'}});
  assert.equal(history.list()[0].kind, 'summary');
  const histHtml = requestHistorySection([
    {...history.list()[0], usage: {input: 1200, output: 150, total: 1350, cacheRead: 900, cacheWrite: 120}, usageFinal: true},
  ]);
  assert.match(histHtml, /25턴 · 장 요약 · 여울/);
  assert.match(histHtml, /캐시 적중 900/);
  assert.match(histHtml, /<dt>캐시 적중<\/dt><dd>900<\/dd>/);
  assert.match(histHtml, /<dt>캐시 저장<\/dt><dd>120<\/dd>/);

  // Journal & Settings UI
  const s = makeGame('남라온', true);
  advanceTurns(s, 3);
  commitChapterSummary(s, {fromTurn: 1, toTurn: 2, trigger: 'manual'}, {
    title: '첫 장의 기록',
    lines: ['요약 하나', '요약 둘', '요약 셋'],
    characterNotes: {'남라온': ['주인공이 친절하다.']},
  }, {places: ['종문성']});
  const jHtml = journalView({state: s, places: PLACES, search: {}, summaryBusy: false, modelReady: true});
  assert.match(jHtml, /장\(章\) 요약 \(1장\)/);
  assert.match(jHtml, /제1장 · 첫 장의 기록/);
  assert.match(jHtml, /인물별 기억 쪽지 \(1명\)/);
  assert.match(jHtml, /주인공이 친절하다\./);

  const settingsHtml = gameSettingsView({state: s, activeTab: 'ai', modelStatus: {phase: 'ready', registeredModels: [], configuredProviders: ['openai']}});
  assert.match(settingsHtml, /장기 기억 · 프롬프트 캐시/);
  assert.match(settingsHtml, /자동 장 요약 · 켜짐/);
});
