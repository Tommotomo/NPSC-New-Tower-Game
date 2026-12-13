import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {buildChapterSummaryRequest, commitChapterSummary} from '../dist/game/chapter-memory.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {composeMail} from '../dist/game/mail.js';

function stageAct(state, text) {
  advanceScene(state, {kind: 'act', text, expectedTurn: state.turn}, true);
  const req = buildSceneRequest(state, state.pendingReply.id);
  return {...req, scene: JSON.parse(req.prompt)};
}

test('bag items are explicitly distinguished from externally visible equipped gear in prompt data and instructions', () => {
  const s = createGame({name: '여울'}, {firstMeeting: '모세'});
  s.items['item.job.weapon.한손검'] = 1;
  performFieldAction(s, {type: 'equip', id: 'item.job.weapon.한손검', expectedRevision: s.field.revision});
  grantDynamicItem(s, {name: '비밀 은열쇠', category: '문서·단서', subcategory: '열쇠', quantity: 1});

  const normal = stageAct(s, '모세에게 오늘 날씨 이야기를 꺼낸다.');
  assert.match(normal.scene.fieldKit.npcVisibility, /equipped.*겉으로 보임/);
  assert.match(normal.scene.fieldKit.npcVisibility, /items.*NPC 비공개/);
  assert.match(normal.system, /착용 장비\(player\.equipped\)만 겉으로 보이며/);
  assert.match(normal.system, /가방 속 fieldKit\.items·소지금\(coins·wallet\)·의뢰\(quests\)는 PC가 꺼내 보이거나 말하기 전에는 NPC가 알거나 먼저 언급하지 않는다/);
  assert.match(normal.system, /가방 속 미착용 물품\(fieldKit\.items\)은 NPC가 볼 수 없다/);
  assert.ok(normal.system.length < 3500);
  finishScene(s, s.pendingReply.id);

  // RP focus mode inherits the same epistemic & bag-visibility rules.
  s.ui.rpFocus = true;
  const focused = stageAct(s, '잠시 숨을 고르며 모세를 바라본다.');
  assert.match(focused.system, /착용 장비\(player\.equipped\)만 겉으로 보이며/);
  assert.match(focused.system, /가방 속 fieldKit\.items/);
  assert.match(focused.scene.fieldKit.npcVisibility, /NPC 비공개/);
});

test('previousTurns, recalledScenes, and chapter summaries track exact per-turn witnesses without post-turn menu bleed', () => {
  const s = createGame({name: '여울'}, {firstMeeting: null});

  // Turn 1: PC acts completely alone.
  advanceScene(s, {kind: 'act', text: '혼자 뒷골목 돌틈에 은화 주머니를 숨겨 둔다.', expectedTurn: s.turn}, false);

  // Between Turn 1 and Turn 2, player meets 모세 via the party menu (logged at turn 1 with source: 'menu').
  changeParty(s, 'meet', '모세');

  // Turn 2: PC talks to 모세 (모세 should NOT appear in Turn 1's witnesses!).
  const req2 = stageAct(s, '모세, 안녕.');
  const turn1InReq2 = req2.scene.previousTurns.find(t => t.turn === 1);
  assert.ok(turn1InReq2, 'turn 1 is included in previousTurns');
  assert.deepEqual(turn1InReq2.witnesses, [], 'solo turn 1 must have empty witnesses even after post-turn menu meet');

  // Chapter summary transcript must also exclude post-turn menu meet from Turn 1 present.
  const chapReq = buildChapterSummaryRequest(s, {fromTurn: 1, toTurn: 1, trigger: 'manual'});
  const chapTurn1 = JSON.parse(chapReq.prompt).turns.find(t => t.turn === 1);
  assert.ok(!chapTurn1.present?.includes('모세'), 'post-turn menu meet must not pollute chapter summary turn 1 present');

  finishScene(s, s.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '모세가 공방 문턱에서 고개를 들었다.',
      dialogue: [{speaker: '모세', text: '왔군. 청동 반지는 아직 못 찾았어.'}],
    }),
  });

  // Between Turn 2 and Turn 3, dismiss 모세 and meet 남라온 via menu.
  changeParty(s, 'dismiss', '모세');
  changeParty(s, 'meet', '남라온');

  const req3 = stageAct(s, '라온아, 오랜만이야.');
  const turn2InReq3 = req3.scene.previousTurns.find(t => t.turn === 2);
  assert.deepEqual(turn2InReq3.witnesses, ['모세'], 'turn 2 was witnessed only by 모세, not 남라온');
  assert.ok(!turn2InReq3.witnesses.includes('남라온'));
  finishScene(s, s.pendingReply.id);

  // Move to another town: non-travelling visitor 남라온 stays behind; travelling companion follows.
  changeParty(s, 'join', '백해든');
  moveTo(s, 'redforge');
  advanceScene(s, {kind: 'act', text: '노을쇠 거리를 함께 걷는다.', expectedTurn: s.turn}, false);

  // Advance enough turns so Turn 2 ("청동 반지") rolls out of previousTurns into recalledScenes.
  for (let i = 0; i < 13; i++) {
    advanceScene(s, {kind: 'act', text: `노을쇠에서 ${i + 1}번째로 주변을 살핀다.`, expectedTurn: s.turn}, false);
  }
  const recallReq = stageAct(s, '예전에 청동 반지 얘기 나왔던 거 기억나?');
  assert.ok(!recallReq.scene.previousTurns.some(t => t.turn === 2), 'turn 2 rolled out of previousTurns');
  const recalledTurn2 = recallReq.scene.recalledScenes.find(t => t.turn === 2);
  assert.ok(recalledTurn2, 'turn 2 is surfaced via recalledScenes');
  assert.deepEqual(recalledTurn2.witnesses, ['모세'], 'recalledScenes preserves exact witnesses without leaking to 백해든');
  const walkTurn = recallReq.scene.previousTurns.at(-1);
  assert.deepEqual(walkTurn.witnesses, ['백해든'], 'travelling companion persists across move while town visitors clear');
});

test('private UI receipts (letters, porch notes, stat investment) are tagged audience:"player" in previousTurns', () => {
  const s = createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
  changeParty(s, 'meet', '사현서');
  changeParty(s, 'dismiss', '사현서');
  advanceScene(s, {kind: 'act', text: '라온과 골목을 걷는다.', expectedTurn: s.turn}, false);

  // Player sends a private letter to offstage 사현서 via UI between turns.
  const sent = composeMail(s, {
    to: '사현서', toKind: 'fixed',
    text: '현서 씨, 종문성에서 따로 전할 이야기가 있어 편지를 보냅니다.',
  });
  assert.equal(sent.sent, true);

  // Also simulate a porch note and stat investment receipt on the same turn.
  s.log.push({
    id: crypto.randomUUID(), role: 'system', place: s.place, turn: s.turn,
    text: '평상 부탁 쪽지 · 편도아: 조용히 남긴 메모',
    gateAction: {person: '편도아', kind: 'note', noteId: 'n1'},
  });
  s.log.push({
    id: crypto.randomUUID(), role: 'system', place: s.place, turn: s.turn,
    text: '능력치 투자 · STR +1',
    statInvestment: 'STR',
  });

  const next = stageAct(s, '라온아, 저녁은 뭐 먹을까?');
  const prevEntries = next.scene.previousTurns.flatMap(t => t.entries);
  const mailEntry = prevEntries.find(e => e.text.includes('편지') && e.text.includes('사현서'));
  const noteEntry = prevEntries.find(e => e.text.includes('평상 부탁 쪽지'));
  const statEntry = prevEntries.find(e => e.text.includes('능력치 투자'));
  assert.equal(mailEntry?.audience, 'player', 'mail receipt is tagged player-only');
  assert.equal(noteEntry?.audience, 'player', 'porch note receipt is tagged player-only');
  assert.equal(statEntry?.audience, 'player', 'stat investment receipt is tagged player-only');
  assert.ok(
    !next.scene.offstageReferences.people.some(p => p.name === '사현서'),
    'private mail receipt does not leak 사현서 into offstageReferences',
  );
});

test('system instructions enforce per-NPC boundaries on storyChapters, mail, gateNotes, homeCity, and companionPatronage', () => {
  const s = createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
  advanceScene(s, {kind: 'act', text: '종문성 거리를 거닌다.', expectedTurn: s.turn}, false);
  commitChapterSummary(s, {fromTurn: 1, toTurn: 1, trigger: 'manual'}, {
    title: '제1장 첫걸음',
    lines: ['여울은 사현서와 비밀 편지를 주고받았다.'],
    characterNotes: {'남라온': ['여울과 종문성을 함께 걸었다.']},
  }, {places: ['종문성']});

  const req = stageAct(s, '라온아, 다음엔 어디로 갈까?');
  assert.match(req.system, /storyChapters는 이전 장의 사실 요약이자 진행자·PC용 전체 연대기/);
  assert.match(req.system, /PC가 혼자 했거나 다른 인물과 겪은 사건은 모른다/);

  const rich = buildSceneInstructions({
    thisTurn: {action: 'act', declaration: '이야기를 나눈다.'},
    mail: '모세의 편지 요지: 공방 열쇠',
    gateNotes: '편도아: 평상 찻자리 기억',
    homeCity: '주거 도시: 종문성(작은 집).',
    companionPatronage: [{person: '남라온', note: '애장품'}],
  });
  assert.match(rich, /mail의 요지는 인물이 이미 아는 일이다\..*이름이 적힌 해당 인물만 알며/);
  assert.match(rich, /gateNotes는 평상에서 주고받은.*해당 인물 본인만 알며/);
  assert.match(rich, /거처에 들른 적이 있거나 직접 듣기 전에는 NPC가 등반자의 주거 도시·거처를 저절로 알지 못한다/);
  assert.match(rich, /각 항목은 해당 person만 알며/);
});
