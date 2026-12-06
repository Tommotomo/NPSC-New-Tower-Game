import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {buildFallbackLetter, composeMail, syncMailState, visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest, LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {FIXED_MAIL_PROFILES, TOWER_NPC_MAIL_PROFILES} from '../dist/game/mail-data.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {speechRegister} from '../dist/game/cast-library.js';

const REGISTERS = new Set(['banmal', 'polite', 'formal', 'dialect']);

function stateWith(name, score) {
  const s = createGame({name: '서연'}, {firstMeeting: '남라온', travelTogether: false});
  s.partyMembers = [];
  s.companion = null;
  s.log.push({id: crypto.randomUUID(), role: 'companion', speaker: name, place: s.place, turn: s.turn, text: '안녕.'});
  s.affinityCheckpoint = {throughTurn: s.turn, scores: {[name]: score}};
  return s;
}

function replyFrom(name, score = 10) {
  const s = stateWith(name, score);
  const sent = composeMail(s, {to: name, toKind: 'fixed', text: '요즘 잘 지내고 있는지 궁금해서 편지 보냈어.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 72 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.ok(reply, name + ' 답장이 와야 한다');
  return {s, reply};
}

test('고정 인물 28명과 탑 안 인물 10명 모두 편지 말씨(register·speech)가 있다',() => {
  assert.equal(Object.keys(FIXED_MAIL_PROFILES).length, 28);
  for (const [name, prof] of [...Object.entries(FIXED_MAIL_PROFILES), ...Object.entries(TOWER_NPC_MAIL_PROFILES)]) {
    assert.ok(REGISTERS.has(prof.register), name + ' register');
    assert.ok(prof.speech?.length > 8, name + ' speech');
  }
});

test('편지 말씨는 장면 대사 예문의 말씨와 어긋나지 않는다',() => {
  // 예문이 있는 인물만. 반말 인물에게 존댓말 말씨를, 존댓말 인물에게 반말 말씨를 주지 않는다.
  const mixed = new Set(['사현서', '천태율', '태사랑', '미리암', '해원결', '편도아']);
  for (const person of castCanon) {
    if (!person.profile?.speech?.length || mixed.has(person.name)) continue;
    const prof = FIXED_MAIL_PROFILES[person.name];
    const spoken = speechRegister(person);
    if (prof.register === 'dialect') continue;
    if (spoken === 'banmal') assert.equal(prof.register, 'banmal', person.name);
    else assert.notEqual(prof.register, 'banmal', person.name);
  }
});

test('편지 요청은 말씨를 앞에 두고, 호감 어조 대신 마음의 거리만 넘긴다',() => {
  assert.match(LETTER_SYSTEM_PROMPT, /말씨/);
  assert.match(LETTER_SYSTEM_PROMPT, /distance는 마음의 거리일 뿐 말씨가 아니다/);
  const {s, reply} = replyFrom('단우주', 10);
  const req = buildMailRequest(s, reply.id);
  assert.equal(req.context.letter.tone, undefined, '격식·편함 같은 어조 이름을 넘기지 않는다');
  assert.match(req.context.letter.distance, /서먹|안부|가까운/);
  const sender = req.context.sender;
  assert.match(sender, /^이름·역할: 단우주/);
  assert.match(sender.split('\n')[1], /^말씨: 누구에게나 반말/);
  assert.match(sender, /말투 지시: 누구에게나 반말을 쓴다/);
  assert.match(sender, /맺음말 예시: 다음에 또 기록을 나눠 보자\./);
  assert.ok(!sender.includes('"“'), '예문 따옴표가 겹치지 않는다');
});

test('모델 없이 쓰는 기본 편지도 인물 말씨를 따른다',() => {
  const banmal = replyFrom('윤가람');
  const b = buildFallbackLetter(banmal.s, banmal.reply);
  const text = [b.greeting, ...b.paragraphs, b.closing].join(' ');
  assert.match(text, /잘 받았어\./);
  assert.ok(!/습니다|바랍니다/.test(b.paragraphs.join(' ')), '반말 인물의 기본 편지에 하십시오체가 없다: ' + text);
  assert.match(b.greeting, /에게,$/);

  const polite = replyFrom('남라온');
  const p = buildFallbackLetter(polite.s, polite.reply);
  assert.match(p.paragraphs[0], /잘 받았어요\./);
  assert.equal(p.closing, '조심해서 다녀오세요!');

  const busan = replyFrom('권파도');
  const d = buildFallbackLetter(busan.s, busan.reply);
  assert.match(d.paragraphs[0], /받았데이/);
  assert.equal(d.closing, '살아서 내려온나.');
});
