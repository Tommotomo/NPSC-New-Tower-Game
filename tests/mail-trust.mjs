import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {
  buildFallbackLetter, canUseExpress, composeMail, eligibleAppointmentDays,
  eligibleMailRecipients, nextGreetingDaysRemaining, openMailEntry, syncMailState,
} from '../dist/game/mail.js';
import {mailTierRules} from '../dist/game/mail-data.js';
import {initialGate} from '../dist/game/gate-notes-data.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';

const day = 1440;
const raon = '남라온';
const reload = state => importGameBackup(exportGameBackup(state));
const act = (s, text, pending = false) => advanceScene(s, {kind:'act', text, expectedTurn:s.turn}, pending);

// 고의로 반대 방향의 호감도와 신뢰를 저장해 어느 값을 읽었는지 확인한다.
function saved(trust, score, person = raon) {
  const s = createGame({name:'여울', priorBonds:[{person, relation:'옛 동문', trust, story:'같은 학교에 다녔다.'}]}, {firstMeeting:null});
  s.field.coins = 500;
  s.affinityCheckpoint = {throughTurn:s.turn, scores:{[person]:score}};
  return reload(s);
}

function invite(s, place, to = raon) {
  const appointment = {place, day:eligibleAppointmentDays(s)[5].day, slot:'저녁'};
  return composeMail(s, {to, toKind:'fixed', text:'나중에 만나서 이야기 나눌까? 요즘 어떻게 지내는지 궁금해.', extras:{appointment}}).entry;
}

function deliver(s, sent) {
  s.clock.elapsedMinutes = sent.arriveAt;
  syncMailState(s);
  return s.field.mail.inbox.find(m => m.replyToOutboxId === sent.id);
}

test('신뢰로 안부 예고, 실제 발송, 특산품과 답장 간격을 함께 결정한다', () => {
  for (const [trust, score, silent, gap, speed, gift] of [
    [0, 95, null, Infinity, 1.5, false],
    [29, 95, null, Infinity, 1.5, false],
    [30, 0, 7, 12, 1, false],
    [59, 95, 7, 12, 1, false],
    [60, 0, 4, 7, 0.75, true],
    [89, 0, 4, 7, 0.75, true],
    [90, 5, 2, 4, 0.5, true],
  ]) {
    const s = saved(trust, score);
    const row = eligibleMailRecipients(s).find(r => r.id === raon);
    assert.equal(row.nextGreetingDays, silent);
    assert.equal(nextGreetingDaysRemaining(s, raon), silent);
    assert.equal(mailTierRules(row).replyMult, speed);
    s.clock.elapsedMinutes = (silent ?? 30) * day;
    syncMailState(s);
    const greeting = s.field.mail.inbox.find(m => m.kind === 'greeting');
    assert.equal(Boolean(greeting), silent !== null);
    if (!greeting) continue;
    assert.equal(greeting.from, raon);
    assert.equal(greeting.enclosed?.reason === '지역 특산품', gift);
    assert.equal(nextGreetingDaysRemaining(s, raon), gap);
    if (trust < 60) assert.equal(greeting.appointment, null);
  }
});

test('출몰지 30, 타지 60, 38층 30 경계와 배달 시점의 신뢰를 사용한다', () => {
  for (const [place, trust, score, accepted, person = raon] of [
    ['bellgate', 29, 90, false], ['bellgate', 30, 0, true],
    ['sailport', 59, 95, false], ['sailport', 60, 0, true],
    ['tower38', 29, 100, false, '해원결'], ['tower38', 30, 0, true, '해원결'],
    ['bellgate', 85, -75, true],
  ]) {
    const s = saved(trust, score, person);
    if (place === 'sailport') {
      s.visited.push(place);
      if (!s.discovered.includes(place)) s.discovered.push(place);
    }
    const sent = invite(s, place, person);
    const loaded = reload(s);
    const reply = deliver(loaded, sent);
    assert.ok(reply);
    assert.equal(reply.appointment?.status === 'confirmed', accepted, place + ' 신뢰 ' + trust);
    assert.equal(reply.must.some(text => text.includes('거절했다')), !accepted);
    if (person === raon) assert.equal(reply.sentAt - sent.arriveAt, trust < 30 ? 270 : trust < 60 ? 180 : 135);
    validateRecord(loaded);
  }
});

test('배달 중 /신뢰가 바뀌면 새 값을 쓰고 확정된 편지와 약속은 다시 정산하지 않는다', () => {
  const s = saved(0, 0);
  const sent = invite(s, 'bellgate');
  act(s, '/신뢰 남라온 60');
  const loaded = reload(s);
  const reply = deliver(loaded, sent);
  assert.equal(reply.appointment.status, 'confirmed');
  loaded.clock.elapsedMinutes = reply.arriveAt;
  syncMailState(loaded);
  openMailEntry(loaded, reply.id, buildFallbackLetter(loaded, reply));
  assert.equal(characterAffinities(loaded).get(raon).trust, 62);
  loaded.field.mail.appointments[0].note = '예전 약속 안내 (호감 +2)';
  const settled = structuredClone(loaded.field.mail.appointments);
  assert.equal(settled.length, 1);
  act(loaded, '/신뢰 남라온 0');
  const again = reload(loaded);
  syncMailState(again);
  assert.equal(characterAffinities(again).get(raon).trust, 0);
  assert.deepEqual(again.field.mail.appointments, settled);
  assert.equal(again.field.mail.inbox.filter(m => m.replyToOutboxId === sent.id).length, 1);
  const rendered = bookPageFour(again, {mailUI:{mode:'compose',compose:{to:raon}}});
  assert.match(rendered, /예전 약속 안내 \(신뢰 최대 \+2\)/u);
  assert.doesNotMatch(rendered, /신뢰와 별개|호감 \+2/u);
});

test('옛 세이브가 응답 대기 중이어도 첫 우편 정산 전에 신뢰를 복원한다', () => {
  const s = createGame({name:'연수'}, {firstMeeting:raon, travelTogether:false});
  s.field.coins = 500;
  act(s, '/관계 남라온 부부');
  const sent = invite(s, 'bellgate');
  s.clock.elapsedMinutes = sent.arriveAt;
  act(s, '잠시 주변을 돌아본다.', true);
  delete s.career.relationshipTrust;
  delete s.pendingReply.scene.career.relationshipTrust;
  const loaded = reload(s);
  finishScene(loaded, loaded.pendingReply.id);
  const record = characterAffinities(loaded).get(raon);
  assert.equal(record.score, 0);
  assert.equal(record.trust, 90);
  const reply = loaded.field.mail.inbox.find(m => m.replyToOutboxId === sent.id);
  assert.equal(reply.appointment?.status, 'confirmed');
  assert.equal(reply.tone, '친밀');
  validateRecord(loaded);
});

test('특급 할인과 동봉 답례는 각각 신뢰 30과 10부터 적용된다', () => {
  assert.equal(canUseExpress(saved(29, 90, '원새벽')).fee, 12);
  assert.equal(canUseExpress(saved(30, 0, '원새벽')).fee, 5);
  for (const trust of [9, 10]) {
    const s = saved(trust, trust < 10 ? 95 : 0);
    s.items['item.gift.wildflower'] = 2;
    const sent = composeMail(s, {to:raon, toKind:'fixed', text:'오다가 예쁜 꽃을 찾아서 네게 한 송이 선물하고 싶어.',
      extras:{item:'item.gift.wildflower'}}).entry;
    assert.equal(deliver(s, sent).enclosed?.reason === '선물 답례', trust >= 10);
  }
});

test('일일 안부와 보스 소식은 신뢰가 더 높은 인물부터 보내고 별도의 인연 조건을 유지한다', () => {
  const s = createGame({name:'서연', priorBonds:[
    {person:raon, relation:'동문', trust:60}, {person:'사현서', relation:'동문', trust:90},
  ]}, {firstMeeting:null});
  s.affinityCheckpoint = {throughTurn:0, scores:{남라온:98, 사현서:0}};
  for (const kind of ['greeting', 'event']) {
    const n = reload(s);
    if (kind === 'event') n.tower.clearedFloors.push(10);
    n.clock.elapsedMinutes = 30 * day;
    syncMailState(n);
    assert.equal(n.field.mail.inbox.find(m => m.kind === kind)?.from, '사현서');
  }
  assert.equal(mailTierRules({trust:15, score:0, confirmed:'연인'}).band, 'lover');
  assert.equal(mailTierRules({score:-65}).band, 'hostile');
  assert.equal(mailTierRules({score:60}).band, 'friend');
});

test('신뢰 기록이 없는 세이브는 최초 복원 후 기존 호감도와 무관하게 조정할 수 있다', () => {
  const old = createGame({name:'연수'}, {firstMeeting:raon, travelTogether:false});
  delete old.career.relationshipTrust;
  old.affinityCheckpoint = {throughTurn:0, scores:{[raon]:70}};
  const loaded = reload(old);
  assert.equal(characterAffinities(loaded).get(raon).trust, 70);
  assert.equal(nextGreetingDaysRemaining(loaded, raon), 4);
  act(loaded, '/신뢰 남라온 0');
  const again = reload(loaded);
  assert.equal(characterAffinities(again).get(raon).score, 70);
  assert.equal(nextGreetingDaysRemaining(again, raon), null);
});

test('평상에서 트인 사이도 신뢰 10부터 안부 예고와 실제 발송이 일치한다', () => {
  for (const trust of [9, 10]) {
    const s = saved(trust, trust < 10 ? 95 : 0);
    s.tower.yard.gate = initialGate();
    s.tower.yard.gate.steps[raon] = {step:4, at:0, taste:'book'};
    assert.equal(nextGreetingDaysRemaining(s, raon), trust === 10 ? 7 : null);
    s.clock.elapsedMinutes = 7 * day;
    syncMailState(s);
    const letter = s.field.mail.inbox.find(m => m.kind === 'greeting');
    assert.equal(Boolean(letter), trust === 10);
    if (letter) assert.equal(nextGreetingDaysRemaining(s, raon), 12);
  }
});
