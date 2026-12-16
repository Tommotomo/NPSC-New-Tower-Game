import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {buildFallbackLetter, composeMail, dispatchDraftMail, mailState, openMailEntry, syncMailState} from '../dist/game/mail.js';
import {buildMailRequest, LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {validateLetterResponse} from '../dist/game/letter-schema.js';
import {SCENE_LIMIT} from '../dist/game/model-limits.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';

const to = '남라온';
const start = () => createGame({name:'연우'}, {firstMeeting:to, travelTogether:false});
const question = '\n그날 문 앞에 놓인 작은 등불은 누가 켰어?';
const text = '💌' + '가'.repeat(2999 - question.length) + question;
const message = {to, toKind:'fixed', text};
const reload = state => importGameBackup(exportGameBackup(state));

function checkComposer(state, replyTo = null) {
  for (const body of [text, text + '끝']) {
    const compose = {...message, text:body, replyTo};
    const html = bookPageFour(state, {mailUI:{mode:'compose', compose}});
    assert.ok(html.includes(replyTo ? '<h3>남라온에게 답장</h3>' : '<h3>새 편지 쓰기</h3>'));
    assert.ok(html.includes(`data-mail-char-count>${[...body].length} / 3000자`));
    assert.ok(html.includes(body + '</textarea>'));
    const submit = html.match(/<button\b[^>]*data-act="mail-compose-submit"[^>]*>/u)?.[0];
    assert.ok(submit);
    assert.equal(submit.includes(' disabled'), body !== text);
  }
}

test('새 편지와 답장은 이모지 포함 3000자까지 부치고 처음 읽기와 다시 쓰기에 마지막 질문까지 보낸다', () => {
  const state = start();
  checkComposer(state);
  const {entry} = composeMail(state, message);
  state.clock.elapsedMinutes = entry.arriveAt;
  syncMailState(state);
  const reply = mailState(state).inbox.find(m => m.replyToOutboxId === entry.id);
  assert.ok(reply);
  state.clock.elapsedMinutes = reply.arriveAt;
  syncMailState(state);
  for (const extraGuidance of ['', '마지막 질문도 짚어 줘.']) {
    const {prompt, system} = buildMailRequest(state, reply.id, {extraGuidance});
    assert.equal(JSON.parse(prompt).playerLetter, text);
    assert.ok(system.length + prompt.length <= SCENE_LIMIT);
    if (!extraGuidance) openMailEntry(state, reply.id, buildFallbackLetter(state, reply));
  }
  checkComposer(state, reply.id);
  assert.equal(composeMail(state, message).sent, true);
});

test('3000자 보관 편지는 백업 복원과 거점 발송 뒤에도 원문이 남는다', () => {
  const state = start();
  const origin = state.place;
  state.place = 'tower5';
  const {entry} = composeMail(state, message);
  assert.equal(entry.status, 'draft');
  state.place = origin;
  const restored = reload(state);
  assert.equal(dispatchDraftMail(restored, entry.id).text, text);
  assert.equal(mailState(reload(restored)).outbox[0].text, text);
});

test('인물은 사연이 있을 때만 길게 쓰고 이모지와 추신을 합쳐 최대 1500자다', () => {
  assert.match(LETTER_SYSTEM_PROMPT, /최대 1,500자/u);
  assert.match(LETTER_SYSTEM_PROMPT, /사연이 많을 때만 평소보다 길게/u);
  const letter = {version:1, greeting:'안녕', closing:'잘 지내', signature:to, postscript:'💌', gist:'답장'};
  const fixed = [...(letter.greeting + letter.closing + letter.signature + letter.postscript)].length;
  letter.paragraphs = ['가'.repeat(1500 - fixed)];
  assert.ok(validateLetterResponse(letter, {senderName:to}).ok);
  letter.postscript += '끝';
  const tooLong = validateLetterResponse(letter, {senderName:to});
  assert.equal(tooLong.ok, false);
  assert.match(tooLong.reason, /1501자/u);
});
