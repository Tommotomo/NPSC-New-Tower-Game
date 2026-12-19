import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory, IDBKeyRange} from 'fake-indexeddb';
import {
  createGame,
  createTrainingGame,
  deleteLogEntry,
  editLogEntry,
  isDeletableLogEntry,
  isEditableLogEntry,
  isSoleTurnAnswerEntry,
  LOG_EDIT_MAX_LENGTH,
  PLACES,
  restoreRecord,
  validateRecord,
} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {openGameStore} from '../dist/game/game-store.js';
import {advanceScene, buildSceneRequest, completedSceneTarget, finishScene} from '../dist/game/reply-turn.js';
import {recallScenes} from '../dist/game/scene-memory.js';
import {deleteTurnAnswer, turnAnswerTarget} from '../dist/game/turn-answer.js';
import {statusData} from '../dist/ui/status-data.js';
import {journalView, sceneReading, sceneView} from '../dist/ui/views.js';
import {confirmTurnAnswerDeletion, journalArchive} from '../dist/ui/scene-archive.js';
import {editableLogParagraphs, logEditForm, logParagraphRange, resolveLogEntryDeletion} from '../dist/ui/log-edit.js';

test('each pencil follows the final character of its own paragraph and selects its original text range', () => {
  const text = '첫 문단 <끝>이다.  \r\n \r\n두 번째 줄\n마지막 👩‍🚀!  ';
  const entry = {id:crypto.randomUUID(), role:'gm', text, edited:true};
  const html = editableLogParagraphs(entry, {surface:'scene'});
  const paragraphs = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/g);
  assert.equal(paragraphs.length, 2);
  assert.match(paragraphs[0], /&lt;끝&gt;이<span class="log-edit-tail">다\.<button\b[^>]+data-paragraph-index="0"/);
  assert.match(paragraphs[1], /마지막 <span class="log-edit-tail">👩‍🚀!<button\b[^>]+data-paragraph-index="1"/);
  assert.doesNotMatch(html, /수정됨/);
  for (const [index, expected] of ['첫 문단 <끝>이다.', '두 번째 줄\n마지막 👩‍🚀!'].entries()) {
    const {start, end} = logParagraphRange(text, index);
    assert.equal(text.slice(start, end), expected);
  }
  assert.equal(logParagraphRange(text, 2), null);
});

function appendTurn(state, {playerText, gmText, companionSpeaker = '남라온', companionText}) {
  advanceScene(state, {kind: 'act', text: playerText, expectedTurn: state.turn}, true);
  const id = state.pendingReply.id;
  finishScene(state, id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      gm: gmText,
      dialogue: companionText ? [{speaker: companionSpeaker, text: companionText}] : [],
    }),
  });
  return id;
}

test('editLogEntry updates companion, gm, and player entries immutably and rejects protected entries', () => {
  const state = createTrainingGame({name: '단비'});
  const gmEntry = state.log.find(line => line.role === 'gm');
  const companionEntry = state.log.find(line => line.role === 'companion');
  assert.ok(isEditableLogEntry(gmEntry));
  assert.ok(isEditableLogEntry(companionEntry));

  const beforeRef = companionEntry;
  const {entry: updatedCompanion, changed, changedLogIndex} = editLogEntry(
    state,
    companionEntry.id,
    '  들었어? 처음 건 내 새고, 두 번째 건 아니야!  \r\n귀부터 대 볼까?  ',
  );
  assert.equal(changed, true);
  assert.equal(changedLogIndex,state.log.indexOf(updatedCompanion));
  assert.equal(updatedCompanion.edited, true);
  assert.equal(updatedCompanion.text, '들었어? 처음 건 내 새고, 두 번째 건 아니야!  \n귀부터 대 볼까?');
  assert.notEqual(state.log.find(l => l.id === companionEntry.id), beforeRef, 'must replace log object immutably');
  assert.match(beforeRef.text, /들으셨어요/, 'previous snapshot object must remain untouched');

  // Unchanged text is a safe no-op
  const noop = editLogEntry(state, updatedCompanion.id, updatedCompanion.text);
  assert.equal(noop.changed, false);

  // Player and GM entries can also be edited
  appendTurn(state, {
    playerText: '문지방 틈을 살피며 말을 건넨다.',
    gmText: '라온이 공구함을 내려놓고 틈새를 바라본다.',
    companionText: '잠깐만요, 이쪽을 보시겠어요?',
  });
  const playerEntry = state.log.findLast(l => l.role === 'player');
  const latestGm = state.log.findLast(l => l.role === 'gm');
  assert.equal(editLogEntry(state, playerEntry.id, '문지방 틈을 유심히 살피며 말을 건넨다.').changed, true);
  assert.equal(editLogEntry(state, latestGm.id, '라온이 공구함을 내려놓고 씩 웃는다.').changed, true);

  // Protected entries: system, roll, move/inspect, authoritative lookups
  const systemEntry = {id: crypto.randomUUID(), role: 'system', text: '경험치 +10', place: state.place, turn: state.turn};
  const rollEntry = {id: crypto.randomUUID(), role: 'roll', text: '관찰 판정 성공', place: state.place, turn: state.turn};
  const moveEntry = {id: crypto.randomUUID(), role: 'player', sceneAction: 'move', text: '준비실로 이동', place: state.place, turn: state.turn};
  const sheetEntry = {id: crypto.randomUUID(), role: 'gm', topic: 'player.sheet', text: '상태 요약', place: state.place, turn: state.turn};
  state.log.push(systemEntry, rollEntry, moveEntry, sheetEntry);

  for (const blocked of [systemEntry, rollEntry, moveEntry, sheetEntry]) {
    assert.equal(isEditableLogEntry(blocked), false);
    assert.throws(() => editLogEntry(state, blocked.id, '임의 변경'), /대사나 서술 기록만 수정/);
  }

  // Validation guards: empty, too long, unknown id, pending reply
  assert.throws(() => editLogEntry(state, companionEntry.id, '   \n\t  '), /비워 둘 수는 없어/);
  assert.throws(() => editLogEntry(state, companionEntry.id, '가'.repeat(LOG_EDIT_MAX_LENGTH + 1)), /자 안으로/);
  assert.throws(() => editLogEntry(state, crypto.randomUUID(), '정상 문구'), /찾을 수 없어/);
  assert.throws(() => editLogEntry(state, 'bad id!', '정상 문구'), /찾을 수 없어/);

  advanceScene(state, {kind: 'act', text: '다음 행동을 선언한다.', expectedTurn: state.turn}, true);
  assert.ok(state.pendingReply);
  assert.throws(() => editLogEntry(state, companionEntry.id, '대기 중 수정'), /진행 중인 장면을 먼저 마친 뒤/);
});

test('edited current and past dialogue persists through restoreRecord and immediately propagates to AI prompts', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});

  // Turn 1 (will become an older recalled turn)
  appendTurn(state, {
    playerText: '자수정 열쇠 이야기를 꺼낸다.',
    gmText: '남라온이 허리춤 열쇠꾸러미를 만지작거린다.',
    companionText: '안녕하세요 등반자님, 자수정 열쇠는 제가 꼭 챙겨드리겠습니다.',
  });
  const oldCompanion = state.log.findLast(l => l.role === 'companion');

  // Advance several intermediate turns so Turn 1 moves outside the latest 2 turns
  for (let i = 0; i < 4; i++) {
    appendTurn(state, {
      playerText: `골목 표지판을 살펴본다 (${i + 1}).`,
      gmText: `바람이 종문성 돌길을 스친다 (${i + 1}).`,
      companionText: `여기 표지판이 ${i + 1}번째로 낡았어요.`,
    });
  }

  // Latest turn with wrong formal speech style
  appendTurn(state, {
    playerText: '앞으로 길을 어떻게 잡을지 묻는다.',
    gmText: '남라온이 지도를 펼친다.',
    companionText: '존경하는 등반자님, 저는 어찌해야 좋을지 모르겠사옵니다.',
  });
  const recentCompanion = state.log.findLast(l => l.role === 'companion');

  // Fix BOTH the older turn and the latest turn speech style
  editLogEntry(state, oldCompanion.id, '야 단비야, 자수정 열쇠는 내가 챙겨 뒀으니까 걱정 마.');
  editLogEntry(state, recentCompanion.id, '단비야, 이쪽 지름길로 가자. 내가 앞장설게.');

  // Save/reload round-trip succeeds cleanly even with completedScene present
  const reloaded = restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.equal(reloaded.log.find(l => l.id === oldCompanion.id).edited, true);
  assert.equal(reloaded.log.find(l => l.id === recentCompanion.id).edited, true);
  // Editing latest turn safely degrades completedScene regeneration to prose mode (never throws)
  const target = completedSceneTarget(reloaded);
  assert.equal(target?.mode, 'prose');

  // Latest companion quote in UI / statusData immediately reflects edited speech
  assert.equal(statusData(reloaded).nearby.find(p => p.name === '남라온')?.speech, '단비야, 이쪽 지름길로 가자. 내가 앞장설게.');

  // Next AI turn prompt contains ONLY corrected speech in both previousTurns and recalledScenes
  advanceScene(reloaded, {kind: 'act', text: '아까 말한 자수정 열쇠 어디 뒀어?', expectedTurn: reloaded.turn}, true);
  const req = buildSceneRequest(reloaded, reloaded.pendingReply.id);
  const prompt = req.prompt;

  assert.match(prompt, /단비야, 이쪽 지름길로 가자\. 내가 앞장설게\./);
  assert.match(prompt, /야 단비야, 자수정 열쇠는 내가 챙겨 뒀으니까 걱정 마\./);
  assert.doesNotMatch(prompt, /존경하는 등반자님/);
  assert.doesNotMatch(prompt, /안녕하세요 등반자님/);

  // Direct recallScenes check also returns corrected text
  const recalled = recallScenes(reloaded, '자수정 열쇠', {match: 'literal', includeRecent: false});
  assert.equal(recalled.length, 1);
  assert.match(recalled[0].entries.map(e => e.text).join('\n'), /야 단비야, 자수정 열쇠는/);
  assert.doesNotMatch(recalled[0].entries.map(e => e.text).join('\n'), /안녕하세요 등반자님/);
});

test('sceneReading, sceneView, and journalArchive render edit triggers and inline forms without edited badges', () => {
  const state = createTrainingGame({name: '단비'});
  appendTurn(state, {
    playerText: '태엽새를 자세히 들여다본다.',
    gmText: '태엽새가 찰칵거리며 날개를 접는다.',
    companionText: '이 새는 제 손에 익숙해요.',
  });
  const pastCompanion = state.log.find(l => l.role === 'companion' && l.turn === 0);
  const currentCompanion = state.log.findLast(l => l.role === 'companion');
  const systemReceipt = {id: crypto.randomUUID(), role: 'system', text: '보급 기록 확인', place: state.place, turn: state.turn};
  state.log.push(systemReceipt);

  editLogEntry(state, pastCompanion.id, '들었어? 처음 건 내 새고 두 번째 건 아니야!');

  // Current scene + recent history ("앞선 대화")
  const reading = sceneReading(state);
  assert.ok(reading.includes(`data-act="edit-log" data-id="${currentCompanion.id}" data-surface="scene"`));
  assert.ok(reading.includes(`data-act="edit-log" data-id="${pastCompanion.id}" data-surface="scene"`));
  assert.ok(!reading.includes(`data-act="edit-log" data-id="${systemReceipt.id}"`), 'system entry must not be editable');
  assert.doesNotMatch(reading, /수정됨/);

  // Active inline editor in sceneView
  const editingScene = sceneView({state, companion: '남라온', editingLogId: currentCompanion.id});
  assert.ok(editingScene.includes(`class="log-edit-form" data-edit-log-id="${currentCompanion.id}" data-surface="scene"`));
  assert.ok(editingScene.includes('이 새는 제 손에 익숙해요.'));

  // Past log journalArchive + active inline editor in journalView
  const archive = journalArchive(state, {});
  assert.ok(archive.includes(`data-act="edit-log" data-id="${pastCompanion.id}" data-surface="journal"`));
  assert.ok(!archive.includes(`data-act="edit-log" data-id="${systemReceipt.id}"`));
  assert.doesNotMatch(archive, /수정됨/);

  const editingJournal = journalView({state, places: PLACES, search: {editingLogId: pastCompanion.id}});
  assert.ok(editingJournal.includes(`class="log-edit-form" data-edit-log-id="${pastCompanion.id}" data-surface="journal"`));
  assert.ok(editingJournal.includes('들었어? 처음 건 내 새고 두 번째 건 아니야!'));

  // Disabled triggers while pendingReply is active
  advanceScene(state, {kind: 'act', text: '잠시 기다린다.', expectedTurn: state.turn}, true);
  const busyReading = sceneReading(state);
  assert.match(busyReading, new RegExp(`data-act="edit-log" data-id="${currentCompanion.id}"[^>]*disabled`));
});

test('turn answer controls select a single visible reply and require a current confirmation', () => {
  const state = createTrainingGame({name:'단비'});
  for (const item of ['태엽새','은방울']) {
    appendTurn(state,{playerText:item+'에 대해 묻는다.',gmText:'라온이 '+item+'을 들어 올린다.',companionText:'내가 고쳐볼게.'});
  }
  const buttons = html => [...html.matchAll(/<button\b[^>]*data-act="delete-turn-answer"[^>]*>/gu)].map(([tag])=>({
    slot:tag.match(/data-slot="([^"]+)"/u)[1],
    turn:tag.match(/data-turn="([^"]+)"/u)[1],
    id:tag.match(/data-id="([^"]+)"/u)[1],
    answerToken:tag.match(/data-answer-token="([^"]+)"/u)[1],
  }));
  const [latest,old] = buttons(journalArchive(state));
  assert.deepEqual(buttons(sceneReading(state)),[latest]);
  assert.deepEqual(buttons(journalArchive(state,{visible:1})),[latest]);
  assert.deepEqual(buttons(journalArchive(state,{query:'태엽새에 대해 묻는다'})),[old]);
  assert.deepEqual([latest.turn,old.turn],['2','1']);
  const neverConfirm = () => assert.fail('stale controls cannot delete a replacement');
  assert.equal(confirmTurnAnswerDeletion(state,{...old,slot:crypto.randomUUID()},neverConfirm),null);
  assert.equal(confirmTurnAnswerDeletion(state,old,()=>false),null);
  const line=state.log.find(entry=>entry.role==='companion' && entry.turn===1);
  editLogEntry(state,line.id,'다른 방법으로 고쳐볼게.');
  assert.equal(confirmTurnAnswerDeletion(state,old,neverConfirm),null);

  const [updated] = buttons(journalArchive(state,{query:'태엽새에 대해 묻는다'}));
  const confirmed = confirmTurnAnswerDeletion(state,updated,message=>{
    assert.match(message,/1턴/);
    assert.match(message,/이후 대화/);
    assert.match(message,/입력한 내용과 확정된 게임 결과/);
    return true;
  });
  assert.deepEqual(confirmed,turnAnswerTarget(state,1));
  deleteTurnAnswer(state,confirmed);
  assert.deepEqual(buttons(journalArchive(state)),[latest]);
  assert.match(journalArchive(state,{query:'태엽새에 대해 묻는다'}),/답변 삭제됨/u);
  assert.match(sceneReading(state),/답변 삭제됨/u);
  assert.equal(confirmTurnAnswerDeletion(state,updated,neverConfirm),null);
  advanceScene(state,{kind:'act',text:'다음 방을 바라본다.',expectedTurn:state.turn},true);
  assert.deepEqual(buttons(sceneReading(state)),[]);
  assert.deepEqual(buttons(journalArchive(state)),[]);
});

test('deleteLogEntry removes companion dialogue immutably, preserves choices/receipts, and guards protected entries', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  advanceScene(state, {kind: 'act', text: '주변을 둘러보며 인사를 건넨다.', expectedTurn: state.turn}, true);
  const actionId = state.pendingReply.id;
  finishScene(state, actionId, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {speaker: '남라온', text: '이건 남겨 둘 대사예요.'},
        {gm: '광장 돌바닥에 저녁 햇살이 길게 드리워진다.'},
        {speaker: '지나가던 행인', text: '끼어들고 싶지 않았는데 한마디만 할게요!'},
      ],
      choices: ['돌바닥 표식을 살핀다.', '남라온에게 다음 행선지를 묻는다.'],
    }),
  });
  const firstCompanion = state.log.find(l => l.turn === 1 && l.role === 'companion' && l.speaker === '남라온');
  const unwantedCompanion = state.log.find(l => l.turn === 1 && l.role === 'companion' && l.speaker === '지나가던 행인');
  const gmLine = state.log.find(l => l.turn === 1 && l.role === 'gm');
  const playerLine = state.log.find(l => l.turn === 1 && l.role === 'player');
  assert.ok(firstCompanion && unwantedCompanion && gmLine && playerLine);
  assert.deepEqual(firstCompanion.choices, ['돌바닥 표식을 살핀다.', '남라온에게 다음 행선지를 묻는다.']);

  // Add a same-turn receipt carrying corroborating evidence from the unwanted dialogue, plus protected entries.
  const meetReceipt = {
    id: crypto.randomUUID(), role: 'system', turn: 1, place: state.place, replyTo: actionId, source: 'ai',
    partyAction: 'meet', person: '등지기', text: '만남 · 등지기',
    evidence: gmLine.text, relatedEvidence: [unwantedCompanion.text, firstCompanion.text],
  };
  const bondLine = {
    id: crypto.randomUUID(), role: 'companion', turn: 1, place: state.place, speaker: '남라온',
    bondId: 'clockwork-pin', bondEvent: 'dialogue', text: '인연 사건 대사도 필요하면 삭제할 수 있어야 해.',
  };
  const testimonyLine = {
    id: crypto.randomUUID(), role: 'companion', turn: 1, place: state.place, speaker: '남라온',
    topic: 'cast.testimony', text: '인물 증언 기록',
  };
  state.log.push(meetReceipt, bondLine, testimonyLine);

  // Guard checks: editable companion entries (including bond dialogue) can be deleted; gm/player/system/testimony cannot
  assert.equal(isDeletableLogEntry(unwantedCompanion, state), true);
  assert.equal(isDeletableLogEntry(firstCompanion, state), true);
  assert.equal(isDeletableLogEntry(bondLine, state), true);
  for (const blocked of [gmLine, playerLine, meetReceipt, testimonyLine]) {
    assert.equal(isDeletableLogEntry(blocked, state), false);
    assert.throws(() => deleteLogEntry(state, blocked.id), /다른 캐릭터의 대사 기록만 삭제/);
  }
  assert.throws(() => deleteLogEntry(state, crypto.randomUUID()), /찾을 수 없어/);
  assert.throws(() => deleteLogEntry(state, 'bad id!'), /찾을 수 없어/);

  // Deleting a bond companion line removes it and marks dismissedBonds on the turn's player action
  const removedBond = deleteLogEntry(state, bondLine.id);
  assert.equal(removedBond.deleted, true);
  assert.equal(removedBond.answerDeleted, false);
  assert.equal(state.log.some(l => l.id === bondLine.id), false);
  assert.deepEqual(state.log.find(l => l.id === playerLine.id).dismissedBonds, [{bondId: 'clockwork-pin', bondEvent: 'dialogue'}]);
  validateRecord(state);

  // Delete unwanted extra speaker: immutable log array, strips relatedEvidence, keeps GM & 남라온
  const prevLogRef = state.log;
  const prevSnapshot = structuredClone(state.log);
  const removedExtra = deleteLogEntry(state, unwantedCompanion.id);
  assert.equal(removedExtra.deleted, true);
  assert.equal(removedExtra.answerDeleted, false);
  assert.equal(removedExtra.entry.id, unwantedCompanion.id);
  assert.notEqual(state.log, prevLogRef, 'must replace state.log immutably');
  assert.deepEqual(prevLogRef, prevSnapshot, 'previous log snapshot must remain untouched');
  assert.equal(state.log.some(l => l.id === unwantedCompanion.id), false);
  assert.equal(state.log.some(l => l.id === gmLine.id), true);
  assert.equal(state.log.some(l => l.id === firstCompanion.id), true);
  const cleanedReceipt = state.log.find(l => l.id === meetReceipt.id);
  assert.deepEqual(cleanedReceipt.relatedEvidence, [firstCompanion.text]);
  assert.doesNotMatch(JSON.stringify(state), /끼어들고 싶지 않았는데/);
  validateRecord(state);

  // Deleting the first companion carrying `choices` transfers `choices` to the surviving GM entry
  const removedFirst = deleteLogEntry(state, firstCompanion.id);
  assert.equal(removedFirst.deleted, true);
  assert.equal(removedFirst.answerDeleted, false);
  const survivingGm = state.log.find(l => l.id === gmLine.id);
  assert.deepEqual(survivingGm.choices, ['돌바닥 표식을 살핀다.', '남라온에게 다음 행선지를 묻는다.']);
  validateRecord(state);

  // Turn 0 companion entry can be deleted when turn 0 still has its GM opening, but not if it is turn 0's sole line
  const turn0Companion = state.log.find(l => l.turn === 0 && l.role === 'companion');
  assert.equal(isDeletableLogEntry(turn0Companion, state), true);
  assert.equal(deleteLogEntry(state, turn0Companion.id).deleted, true);
  validateRecord(state);
  const soloTurn0 = {id: crypto.randomUUID(), role: 'companion', speaker: '남라온', text: '혼자 남은 프롤로그', place: state.place, turn: 0};
  assert.equal(isDeletableLogEntry(soloTurn0, {...state, log: [soloTurn0]}), false);

  // Rejects deletion while pendingReply is active
  const nextTurnId = appendTurn(state, {
    playerText: '잠시 숨을 고른다.',
    gmText: '종문성 바람이 옷깃을 흔든다.',
    companionText: '여울 님, 조금 쉬었다 갈까요?',
  });
  const latestCompanion = state.log.findLast(l => l.role === 'companion' && !l.bondId);
  assert.ok(nextTurnId && latestCompanion);
  advanceScene(state, {kind: 'act', text: '다음 행동을 준비한다.', expectedTurn: state.turn}, true);
  assert.throws(() => deleteLogEntry(state, latestCompanion.id), /진행 중인 장면을 먼저 마친 뒤/);
});

test('deleted companion dialogue vanishes from AI prompts, recall, and statusData while preserving committed affinity', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});

  // Turn 1: player thanks 남라온 (+2 talk affinity) and 남라온 replies
  appendTurn(state, {
    playerText: '라온아, 자수정 열쇠 챙겨 줘서 정말 고마워!',
    gmText: '남라온이 허리춤 열쇠꾸러미를 살짝 들어 올린다.',
    companionText: '별말씀을요, 자수정 열쇠는 제가 꼭 쥐고 있을게요.',
  });
  const oldCompanion = state.log.findLast(l => l.role === 'companion');
  const affinityBefore = characterAffinities(state).get('남라온').score;
  assert.ok(affinityBefore >= 2);

  for (let i = 0; i < 4; i++) {
    appendTurn(state, {
      playerText: `골목 표지판을 살펴본다 (${i + 1}).`,
      gmText: `바람이 종문성 돌길을 스친다 (${i + 1}).`,
      companionText: `여기 표지판이 ${i + 1}번째로 낡았어요.`,
    });
  }

  // Latest turn: GM + 남라온 dialogue we want removed
  appendTurn(state, {
    playerText: '지도를 펼쳐 앞길을 살핀다.',
    gmText: '지도 위에 붉은 먹선이 또렷이 그려져 있다.',
    companionText: '이 지워져야 할 대사는 절대 다음 문맥에 남으면 안 돼요.',
  });
  const recentCompanion = state.log.findLast(l => l.role === 'companion');

  deleteLogEntry(state, oldCompanion.id);
  deleteLogEntry(state, recentCompanion.id);

  // Committed affinity stays intact and reload succeeds cleanly
  assert.equal(characterAffinities(state).get('남라온').score, affinityBefore);
  const reloaded = restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.equal(completedSceneTarget(reloaded)?.mode, 'prose');

  // Latest speech in statusData falls back to previous surviving line, not the deleted one
  const raonNearby = statusData(reloaded).nearby.find(p => p.name === '남라온');
  assert.doesNotMatch(raonNearby?.speech || '', /지워져야 할 대사/);
  assert.match(raonNearby?.speech || '', /4번째로 낡았어요/);

  // Next AI prompt and recallScenes omit deleted dialogue while keeping surviving GM prose
  advanceScene(reloaded, {kind: 'act', text: '아까 자수정 열쇠 이야기 기억해?', expectedTurn: reloaded.turn}, true);
  const prompt = buildSceneRequest(reloaded, reloaded.pendingReply.id).prompt;
  assert.match(prompt, /지도 위에 붉은 먹선이 또렷이 그려져 있다/);
  assert.match(prompt, /남라온이 허리춤 열쇠꾸러미를 살짝 들어 올린다/);
  assert.doesNotMatch(prompt, /이 지워져야 할 대사/);
  assert.doesNotMatch(prompt, /자수정 열쇠는 제가 꼭 쥐고 있을게요/);
  const recalled = recallScenes(reloaded, '자수정 열쇠는 제가 꼭', {match: 'literal', includeRecent: false});
  assert.deepEqual(recalled, []);
});

test('deleting the sole remaining reply in a turn marks answerDeleted so regeneration remains available', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  appendTurn(state, {
    playerText: '라온아, 지금 기분 어때?',
    gmText: '잠시 바람이 멎는다.',
    companionText: '오늘은 바람이 시원해서 기분이 좋아요.',
  });
  // Simulate a companion-only turn (e.g. legacy local/AI reply with only a companion entry).
  state.log = state.log.filter(l => !(l.turn === 1 && l.role === 'gm'));
  delete state.completedScene;
  const onlyCompanion = state.log.find(l => l.turn === 1 && l.role === 'companion');
  assert.ok(onlyCompanion);
  assert.equal(isSoleTurnAnswerEntry(state, onlyCompanion), true);

  const resolvedNormal = resolveLogEntryDeletion(state, onlyCompanion.id);
  assert.equal(resolvedNormal.soleReply, true);
  assert.match(resolvedNormal.title, /남라온의 이 대사를 삭제할까요/);
  assert.match(resolvedNormal.body, /마지막 대사 문단/);

  const resolvedEmpty = resolveLogEntryDeletion(state, onlyCompanion.id, {emptySubmission: true});
  assert.match(resolvedEmpty.body, /내용을 비워 저장하려고 합니다/);

  const outcome = deleteLogEntry(state, onlyCompanion.id);
  assert.equal(outcome.deleted, true);
  assert.equal(outcome.answerDeleted, true);
  assert.equal(state.log.some(l => l.id === onlyCompanion.id), false);
  const playerLine = state.log.findLast(l => l.role === 'player');
  assert.equal(playerLine.answerDeleted, true);
  assert.equal(completedSceneTarget(state)?.mode, 'missing');
  validateRecord(state);
});

test('sceneView, journalView, and logEditForm show delete button only for deletable companion entries', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  appendTurn(state, {
    playerText: '태엽새를 자세히 들여다본다.',
    gmText: '태엽새가 찰칵거리며 날개를 접는다.',
    companionText: '이 새는 제 손에 익숙해요.',
  });
  const gmEntry = state.log.findLast(l => l.role === 'gm');
  const playerEntry = state.log.findLast(l => l.role === 'player');
  const companionEntry = state.log.findLast(l => l.role === 'companion');
  const bondEntry = {
    id: crypto.randomUUID(), role: 'companion', turn: state.turn, place: state.place, speaker: '남라온',
    bondId: 'clockwork-pin', bondEvent: 'dialogue', text: '인연 대사',
  };
  state.log.push(bondEntry);

  // Companion edit forms (including bond companion lines) in sceneView and journalView show delete button and omit `required`
  for (const target of [companionEntry, bondEntry]) {
    const sceneEditingCompanion = sceneView({state, companion: '남라온', editingLogId: target.id});
    assert.match(sceneEditingCompanion, new RegExp(`data-act="delete-log"[^>]*data-id="${target.id}"[^>]*data-surface="scene"`));
    assert.match(sceneEditingCompanion, /이 대사 삭제/);
    assert.doesNotMatch(sceneEditingCompanion, /<textarea class="ds-textarea log-edit-input"[^>]*\brequired\b/);
  }

  const journalEditingCompanion = journalView({state, places: PLACES, search: {editingLogId: companionEntry.id}});
  assert.match(journalEditingCompanion, new RegExp(`data-act="delete-log"[^>]*data-id="${companionEntry.id}"[^>]*data-surface="journal"`));

  // GM and player edit forms never render delete button and keep `required`
  for (const target of [gmEntry, playerEntry]) {
    const html = sceneView({state, companion: '남라온', editingLogId: target.id});
    assert.doesNotMatch(html, /data-act="delete-log"/);
    assert.match(html, /<textarea class="ds-textarea log-edit-input"[^>]*\brequired\b/);
  }

  // Disabled delete button when busy
  const busyForm = logEditForm(companionEntry, {label: '남라온', surface: 'scene', busy: true, deletable: true});
  assert.match(busyForm, /data-act="delete-log"[^>]*disabled/);
});

test('deleteLogEntry persists cleanly across sealed pages and tail entries in IndexedDB game-store', async t => {
  const factory = new IDBFactory();
  const values = new Map();
  const localStorage = {
    get length() { return values.size; },
    key: i => [...values.keys()][i] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
  for (const [name, value] of Object.entries({indexedDB: factory, IDBKeyRange, localStorage})) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, writable: true, value});
    t.after(() => (old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]));
  }

  const store = await openGameStore();
  t.after(() => store.close());

  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  // Create enough turns (> 48 entries) so early pages are sealed.
  for (let i = 1; i <= 20; i++) {
    appendTurn(state, {
      playerText: `${i}번째 골목을 살핀다.`,
      gmText: `${i}번째 골목의 등불이 흔들린다.`,
      companionText: `${i}번째 대사예요.`,
    });
  }
  await store.save(state);
  assert.ok(state.log.length > 55);

  // 1) Delete an older companion dialogue inside a sealed page
  const sealedCompanion = state.log.find(l => l.turn === 2 && l.role === 'companion');
  const firstOutcome = deleteLogEntry(state, sealedCompanion.id);
  await store.save(state, {changedLogIndex: firstOutcome.changedLogIndex});

  // 2) Delete the very last entry in state.log
  const tailCompanion = state.log.at(-1);
  assert.equal(tailCompanion.role, 'companion');
  const tailOutcome = deleteLogEntry(state, tailCompanion.id);
  await store.save(state, {changedLogIndex: tailOutcome.changedLogIndex});

  // Reload from IndexedDB and verify exact log integrity
  const reloaded = await store.select(state.id);
  assert.equal(reloaded.log.length, state.log.length);
  assert.equal(reloaded.log.some(l => l.id === sealedCompanion.id), false);
  assert.equal(reloaded.log.some(l => l.id === tailCompanion.id), false);
  assert.ok(reloaded.log.some(l => l.turn === 2 && l.role === 'gm'));
  assert.ok(reloaded.log.some(l => l.turn === 20 && l.role === 'gm'));
});

test('game-app wires delete-log action and empty-submission fallback to confirmDialog and deleteLogEntry', async () => {
  const {readFileSync} = await import('node:fs');
  const src = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(src, /if \(action === 'delete-log'\) return removeLogEntry\(button\);/);
  assert.match(src, /!nextText\.trim\(\) && resolveLogEntryDeletion\(state, id\)/);
  assert.match(src, /outcome = deleteLogEntry\(next, id\);/);
  assert.match(src, /confirmDialog\(\{[\s\S]*?title: resolved\.title/);
});
