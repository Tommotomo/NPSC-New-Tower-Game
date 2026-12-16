import test from 'node:test';
import {seedTrust} from './support/mail-trust.mjs';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {buildFallbackLetter, composeMail, syncMailState, visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest, LETTER_SYSTEM_PROMPT, senderPastLines} from '../dist/game/mail-request.js';
import {FIXED_MAIL_PROFILES, TOWER_NPC_MAIL_PROFILES} from '../dist/game/mail-data.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {speechRegister} from '../dist/game/cast-library.js';

const REGISTERS = new Set(['banmal', 'polite', 'formal', 'dialect']);

function stateWith(name, trust) {
  const s = createGame({name: '서연'}, {firstMeeting: '남라온', travelTogether: false});
  s.partyMembers = [];
  s.companion = null;
  s.log.push({id: crypto.randomUUID(), role: 'companion', speaker: name, place: s.place, turn: s.turn, text: '안녕.'});
  seedTrust(s, name, trust);
  return s;
}

function replyFrom(name, trust = 10) {
  const s = stateWith(name, trust);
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
  assert.match(sender.split('\n')[1], /^말씨: 낮고 단조로운 반말/);
  assert.match(sender, /말투 지시: .*실제 지휘.*상급자/);
  assert.match(sender, /맺음말 예시: 여기까지야\./);
  assert.ok(!sender.includes('"“'), '예문 따옴표가 겹치지 않는다');
});

test('개인 편지에는 다른 동료에게만 쓰는 호칭과 대사를 넣지 않는다',()=>{
  for (const name of ['차무연','사현서','사현우','원새벽','단우주','채이레','해원결','천태율','권파도','주연호','모세']) {
    const s=stateWith(name,40);
    const entry={id:'test-'+name,kind:'reply',from:name,fromKind:'fixed',must:[],fromPlace:'종문성',sentAt:0,arriveAt:0};
    const body=buildFallbackLetter(s,entry);
    const words=[...body.paragraphs,body.closing].join(' ');
    assert.doesNotMatch(words,/「|“|안부를 전한다|등반자에게|건승을 빕니다|누구에게나/,name);
    if (['모세','천태율','권파도','단우주','사현서'].includes(name)) assert.doesNotMatch(words,/당신|습니다|십시오|세요|니다\.|지요|하이소|주이소/,name);
  }
  for (const name of ['천태율','사현우','권파도']) {
    const {s,reply}=replyFrom(name);
    const sender=buildMailRequest(s,reply.id).context.sender;
    assert.doesNotMatch(sender.match(/말투 예문: .*/)[0], /선생님,|형, 거기 서|선장님,|주이소/,name);
  }
  assert.match(FIXED_MAIL_PROFILES.천태율.speech,/경상도.*반말/);
  assert.match(FIXED_MAIL_PROFILES.모세.speech,/부드러운 반말/);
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

test('편지 요청에 그 인물이 등반자 앞에서 한 말을 첫 만남과 최근 대사로 넘긴다',() => {
  const s = stateWith('윤가람', 40);
  const say = (text, extra = {}) => s.log.push({id: crypto.randomUUID(), role: 'companion', speaker: '윤가람', place: s.place, turn: s.turn++, text, ...extra});
  say('“발부터. 활은 그다음이야.”');
  for (let i = 1; i <= 8; i++) say(`바람이 ${i}번째로 꺾였어. 그 점만 남겨.`);
  say('바람이 8번째로 꺾였어. 그 점만 남겨.');
  say('이건 너만 보는 기록이야.', {audience: 'player'});
  s.log.push({id: crypto.randomUUID(), role: 'companion', speaker: '사공묵', place: s.place, turn: s.turn, text: '뒤는 내가 볼게.'});
  const lines = senderPastLines(s, '윤가람');
  assert.equal(lines.length, 6);
  assert.match(lines[0], /「발부터\. 활은 그다음이야\.」$/, '첫 만남 대사를 남기고 따옴표를 겹치지 않는다');
  assert.match(lines.at(-1), /8번째/);
  assert.equal(lines.filter(line => line.includes('8번째')).length, 1, '같은 말은 한 번만');
  assert.ok(!lines.some(line => line.includes('너만 보는')), '등반자만 본 줄은 빼낸다');
  assert.ok(!lines.some(line => line.includes('뒤는 내가')), '다른 인물 대사는 넣지 않는다');
  assert.match(LETTER_SYSTEM_PROMPT, /senderPastLines/);

  const sent = composeMail(s, {to: '윤가람', toKind: 'fixed', text: '요즘 바람은 어때? 궁금해서 편지 보냈어.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 72 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  const req = buildMailRequest(s, reply.id);
  assert.deepEqual(req.context.senderPastLines, senderPastLines(s, '윤가람'));
  assert.ok(req.prompt.length <= 5000, 'prompt budget ' + req.prompt.length);
});

test('사현서는 등반자에게 존댓말을 쓰지 않는다: 말씨·예문·맺음말·기본 편지 모두 반말',() => {
  const prof = FIXED_MAIL_PROFILES['사현서'];
  assert.equal(prof.register, 'banmal');
  assert.match(prof.speech, /절대 존댓말을 쓰지 않는다/);
  assert.doesNotMatch(prof.habit + prof.closing, /존대|습니다|겠습니다/);
  const {s, reply} = replyFrom('사현서', 10);
  const sender = buildMailRequest(s, reply.id).context.sender;
  assert.match(sender, /말씨: 등반자에게는 절대 존댓말을 쓰지 않는다/);
  assert.doesNotMatch(sender.match(/말투 예문: .*/)[0], /십시오|습니다/, '바깥사람에게 존대한 예문은 빼낸다');
  const fallback = buildFallbackLetter(s, reply);
  assert.doesNotMatch([...fallback.paragraphs, fallback.closing].join(' '), /습니다|바랍니다|세요/);
});
