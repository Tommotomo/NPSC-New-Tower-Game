import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {composeMail, visibleInbox, openMailEntry, mailSceneSummary, cachedMailBody, syncMailState} from '../dist/game/mail.js';
import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {buildChapterSummaryRequest, commitChapterSummary, characterMemoryLinesForPerson} from '../dist/game/chapter-memory.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {snapshotHead, diffHead} from '../dist/game/cloud-save-delta.js';
import {gatherAnnexVoiceContext, buildAnnexVoiceRequest} from '../dist/game/annex-voice.js';
import {captureTurnDomain, recordTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';

const who = '남라온';
const say = (s, text, request = false) => advanceScene(s, {kind:'act', text, expectedTurn:s.turn}, request);
const letter = (gist, detail, postscript = '') => ({
  greeting:'다래 님께', paragraphs:[detail], closing:'다음에 만나요.', signature:who, postscript, gist, source:'model',
});
const old = letter('빨간 유리구슬을 주웠다.', '빨간 유리구슬을 주웠다. 금요일에 네게 가져갈게.');
const fresh = letter('초록 나뭇잎을 주웠다.', '초록 나뭇잎을 주웠다. 내 공책 사이에 잘 말려두었어.', '뒷장에 그림도 그렸어.');
const last = letter('하얀 민들레를 보았다.', '하얀 민들레를 보았다. 성문 근처에 피었어.');
const rewrite = (s, id, body) => openMailEntry(s, id, body, {isRewrite:true});

function delivered() {
  const s = createGame({name:'다래'}, {firstMeeting:who, travelTogether:false});
  s.field.coins = 500;
  say(s, '가방을 정리한다.');
  const sent = composeMail(s, {to:who, toKind:'fixed', text:'종문성에 도착하고 얼마 안 되어 소식을 전해. 잘 지내고 있니?'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(s);
  const m = visibleInbox(s).find(e => e.replyToOutboxId === sent.id);
  return {s, m, sent};
}

function opened() {
  const {s, m, sent} = delivered();
  openMailEntry(s, m.id, old);
  say(s, '수첩을 펼친다.');
  const req = buildChapterSummaryRequest(s, {fromTurn:1, toTurn:2, trigger:'manual'});
  assert.ok(req.mailIds.includes(m.id));
  const summary = {
    title:'유리구슬을 주운 날의 편지',
    lines:['가방을 정리했다.', '남라온의 편지에 빨간 유리구슬을 주웠다고 적혀 있다.'],
    characterNotes:{[who]:['다래에게 빨간 유리구슬을 주웠다고 썼다.', '고장 난 시계를 고쳐 주기로 했다.']},
  };
  return {s, m, req, summary, sent};
}

function packet(s) {
  const copy = structuredClone(s);
  say(copy, '라온아, 네가 지난 편지에 뭐라고 썼지?', true);
  return JSON.parse(buildSceneRequest(copy, copy.pendingReply.id).prompt);
}

test('a rewritten letter replaces linked memories, survives reload, and is not fed back into its own rewrite', () => {
  const {s, m, req, summary, sent} = opened();
  commitChapterSummary(s, req.span, summary, req);
  const before = buildMailRequest(s, m.id).context;
  assert.doesNotMatch(JSON.stringify(before.shared), /빨간 유리구슬/);
  assert.match(JSON.stringify(before.shared), /고장 난 시계/);
  assert.ok(JSON.stringify(before).includes(sent.text));

  const loaded = importGameBackup(exportGameBackup(s));
  const snapshot = snapshotHead(loaded);
  rewrite(loaded, m.id, fresh);
  const delta = diffHead(snapshot, snapshotHead(loaded), {nested:true});
  const paths = delta.p_paths.map(change => change.path.join('.'));
  assert.ok(paths.includes(`field.mail.bodies.${m.id}.paragraphs`));
  assert.ok(paths.includes('field.chronicle.chapters'));
  assert.ok(paths.includes(`field.chronicle.characterNotes.${who}.lines`));
  const n = importGameBackup(exportGameBackup(loaded));
  const scene = packet(n);
  assert.match(scene.mail, /공책 사이/);
  assert.match(scene.mail, /뒷장에 그림/);
  assert.match(JSON.stringify(scene.storyChapters), /초록 나뭇잎/);
  assert.match(JSON.stringify(scene.characterMemories), /초록 나뭇잎/);
  assert.doesNotMatch(JSON.stringify(scene), /유리구슬|금요일에 네게/);
  assert.match(characterMemoryLinesForPerson(n, who).join(' '), /고장 난 시계/);
  assert.doesNotMatch(buildMailRequest(n, m.id).prompt, /유리구슬|나뭇잎|공책 사이/);

  const firstId = cachedMailBody(n, m.id).rewriteId;
  rewrite(n, m.id, last);
  assert.notEqual(cachedMailBody(n, m.id).rewriteId, firstId);
  assert.doesNotMatch(JSON.stringify(packet(n)), /유리구슬|나뭇잎/);
  assert.match(JSON.stringify(packet(n).characterMemories), /하얀 민들레/);
  say(n, '다시 창가를 본다.');
  const next = buildChapterSummaryRequest(n, {fromTurn:3, toTurn:3, trigger:'manual'});
  assert.match(next.prompt, /민들레/);
  assert.doesNotMatch(next.prompt, /유리구슬|나뭇잎/);
  validateRecord(n);
});

test('late summaries cannot restore superseded letters even within the same game minute', () => {
  const {s, m, req, summary} = opened();
  rewrite(s, m.id, fresh);
  const second = buildChapterSummaryRequest(s, req.span);
  assert.doesNotMatch(second.prompt, /빨간 유리구슬/);
  assert.match(second.prompt, /공책 사이/);
  rewrite(s, m.id, last);
  for (const pending of [req, second]) {
    assert.throws(() => commitChapterSummary(s, pending.span, summary, pending), /편지가 바뀌/);
  }
  assert.equal(s.field.chronicle.chapters.length, 0);
});

test('preserves other senders, different letters by the same sender, manual chapters and unrelated facts', () => {
  const {s, m, req, summary} = opened();
  const other = {...m, id:'unrelated', arriveAt:m.arriveAt - 60};
  s.field.mail.inbox.push(other);
  const previous = letter('달맞이꽃 화분을 샀다.', '달맞이꽃 화분을 샀다. 금요일에 네게 가져갈게.');
  openMailEntry(s, other.id, previous);
  summary.characterNotes[who][0] += ' 길가에서 함께 달렸다.';
  summary.characterNotes[who].push('금요일에 네게 가져갈게. 달맞이꽃 화분을 샀다.');
  summary.characterNotes['사현서'] = ['빨간 유리구슬을 주웠다.'];
  const first = commitChapterSummary(s, req.span, summary, {...req, mailIds:[...req.mailIds, other.id]});
  const manual = commitChapterSummary(s, {fromTurn:3, toTurn:3}, structuredClone(summary), {source:'manual'});
  const untouched = structuredClone(manual);
  const later = commitChapterSummary(s, {fromTurn:4, toTurn:4}, structuredClone(summary));
  rewrite(s, m.id, fresh);
  assert.deepEqual(manual, untouched);
  for (const ch of [first, later]) {
    assert.deepEqual(ch.characterNotes['사현서'], ['빨간 유리구슬을 주웠다.']);
    assert.match(ch.characterNotes[who][0], /나뭇잎.*길가에서/);
    assert.equal(ch.characterNotes[who][2], '금요일에 네게 가져갈게. 달맞이꽃 화분을 샀다.');
  }
  const companion = {name:who};
  const ctx = gatherAnnexVoiceContext(s, {companion});
  assert.equal(ctx.latestMailIn.gist, fresh.gist);
  const annex = buildAnnexVoiceRequest(s, {companion, ctx});
  assert.match(annex.prompt, /공책 사이/);
  assert.doesNotMatch(annex.prompt, /유리구슬/);
  const next = buildMailRequest(s, other.id).context.pastLetters;
  assert.match(next.join(' '), /나뭇잎.*공책 사이/);
  assert.doesNotMatch(next.join(' '), /유리구슬/);
});

test('rewind keeps the current version but hides it until the envelope is reopened', () => {
  const {s, m} = delivered();
  assert.throws(() => rewrite(s, m.id, fresh));
  const before = captureTurnDomain(s);
  s.turn++;
  for (const role of ['player','gm']) {
    s.log.push({id:crypto.randomUUID(), role, place:s.place, turn:s.turn, text:'잠시 주변을 본다.'});
  }
  openMailEntry(s, m.id, old);
  rewrite(s, m.id, fresh);
  const current = cachedMailBody(s, m.id);
  recordTurnCheckpoint(s, before, s.turn);
  rewindToBeforeTurn(s, turnRewindTarget(s, s.turn));
  assert.equal(cachedMailBody(s, m.id).gist, fresh.gist);
  assert.doesNotMatch(mailSceneSummary(s) || '', /공책 사이|나뭇잎|유리구슬/);
  openMailEntry(s, m.id, cachedMailBody(s, m.id));
  assert.equal(cachedMailBody(s, m.id).rewriteId, current.rewriteId);
  assert.match(mailSceneSummary(s), /공책 사이/);
  s.encounter = null;
  s.scenePeople = [];
  s.partyMembers = [];
  assert.doesNotMatch(mailSceneSummary(s) || '', /공책 사이|나뭇잎/);
});

test('a delayed rewrite cannot replace a live scene or reveal an unread or absent sender', () => {
  const {s, m} = opened();
  say(s, '라온아, 편지 잘 읽었어.', true);
  assert.throws(() => rewrite(s, m.id, fresh), /장면/);
  assert.equal(cachedMailBody(s, m.id).gist, old.gist);

  const {s: party, m: target} = opened();
  const mail = party.field.mail;
  const others = ['사현서', '원새벽'];
  party.scenePeople.push(...others);
  for (const from of others) {
    const entry = {...target, id:from, from, arriveAt:party.clock.elapsedMinutes};
    mail.inbox.unshift(entry);
    mail.bodies[entry.id] = letter('다른 사람 소식', '다른 사람 소식');
  }
  mail.inbox.unshift({...target, id:'sealed', openedAt:null});
  mail.bodies.sealed = letter('봉인한 소식', '봉인한 소식');
  rewrite(party, target.id, fresh);
  const text = mailSceneSummary(party, {addressed:who, words:'보낸 편지 내용 기억해?'});
  assert.match(text, /^남라온.*공책 사이/);
  assert.doesNotMatch(text, /봉인한 소식|유리구슬/);
});

test('a freshly rewritten older envelope is remembered alongside the newest delivery', () => {
  const {s, m} = opened();
  for (const id of ['중간', '최신']) {
    const entry = {...m, id, arriveAt:++s.clock.elapsedMinutes, openedAt:null};
    s.field.mail.inbox.unshift(entry);
    openMailEntry(s, id, letter(id + ' 소식', id + ' 소식'));
  }
  rewrite(s, m.id, fresh);
  const text = mailSceneSummary(s, {addressed:who, words:'전에 보낸 편지 얘기야.'});
  assert.match(text, /최신 소식.*공책 사이/);
  assert.doesNotMatch(text, /유리구슬|중간 소식/);
});
