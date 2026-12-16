import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {
  buildFallbackLetter, composeMail, detectWriteMailIntent, dispatchDraftMail, eligibleMailRecipients,
  nextGreetingDaysRemaining, openMailEntry, syncMailState, updateMailSettings, visibleInbox,
} from '../dist/game/mail.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {changeParty} from '../dist/game/party.js';

const who = '남라온';
const day = 1440;
const reload = s => importGameBackup(exportGameBackup(s));
const act = (s, text) => advanceScene(s, {kind:'act', text, expectedTurn:s.turn}, false);
const toPartner = {to:who, toKind:'fixed', text:'매일 같이 길을 걸어도 이렇게 한 번쯤 편지를 써 보고 싶었어.'};
function together(relation, trust = 85) {
  const s = createGame({name:'다래', priorBonds:[{person:who, relation, trust}]}, {firstMeeting:who, travelTogether:true});
  s.field.coins = 500;
  return s;
}
const recipient = s => eligibleMailRecipients(s).find(r => r.id === who);
const greetings = s => s.field.mail.inbox.filter(m => m.from === who && m.kind === 'greeting');

test('동행 중 관계를 확정한 뒤 저장해도 편지 작성, 수신, 개봉과 답장이 모두 가능하다', () => {
  const s = together('소꿉친구', 100);
  assert.equal(recipient(s), undefined);
  assert.throws(() => composeMail(s, toPartner));
  act(s, '/관계 남라온 연인');
  const n = reload(s);
  assert.deepEqual(n.partyMembers, [who]);
  assert.equal(recipient(n).travellingTogether, true);
  assert.equal(detectWriteMailIntent(n, '남라온에게 편지를 쓴다').recipient, who);
  assert.match(bookPageFour(n, {mailUI:{mode:'compose', compose:{to:who}}}), /남라온 · 연인 · 신뢰 100\/100 · 동행 중/u);

  const sent = composeMail(n, toPartner).entry;
  assert.equal(sent.status, 'transit');
  assert.throws(() => composeMail(n, toPartner), /답장/u);
  const travel = reload(n);
  travel.clock.elapsedMinutes = sent.arriveAt;
  syncMailState(travel);
  const reply = travel.field.mail.inbox.find(m => m.replyToOutboxId === sent.id);
  assert.equal(reply.travellingTogether, true);
  assert.ok(!visibleInbox(travel).includes(reply));
  travel.clock.elapsedMinutes = reply.arriveAt;
  syncMailState(travel);
  assert.ok(visibleInbox(travel).includes(reply));
  const req = buildMailRequest(travel, reply.id);
  assert.equal(req.context.letter.travellingTogether, true);
  assert.match(req.context.senderNow, /동행 중/u);
  const fallback = buildFallbackLetter(travel, reply);
  assert.match(fallback.paragraphs[0], /편지.*옆에서/u);
  openMailEntry(travel, reply.id, fallback);
  const html = bookPageFour(travel, {mailUI:{selectedId:reply.id}});
  assert.ok(html.includes(`data-reply-to="${reply.id}" data-to="${who}">답장</button>`));
  assert.ok(composeMail(travel, toPartner).sent);
  assert.deepEqual(travel.partyMembers, [who]);
  validateRecord(travel);
});

test('연인·약혼자·부부는 매일 같이 있어도 안부가 오고 편지 간격과 미개봉 한도를 지킨다', () => {
  for (const relation of ['연인','약혼자','부부']) {
    const s = together(relation, 15);
    s.clock.elapsedMinutes = 20 * day;
    s.field.mail.meta.lastSeenDay[who] = 20;
    const saved = reload(s);
    assert.ok(recipient(saved));
    const sent = composeMail(saved, toPartner).entry;
    saved.clock.elapsedMinutes = sent.arriveAt;
    syncMailState(saved);
    assert.equal(greetings(saved).length, 0);
    for (let d = 1; d <= 7; d++) {
      saved.clock.elapsedMinutes = (20 + d) * day;
      syncMailState(saved);
      syncMailState(saved);
      assert.equal(greetings(saved).length, Math.min(3, Math.ceil(d / 2)), relation + ' day ' + d);
      if (d === 1) assert.equal(nextGreetingDaysRemaining(saved, who), 2);
    }
    const letter = greetings(saved)[0];
    assert.equal(letter.tone, '친밀');
    assert.notEqual(letter.topicId, 'town_scene');
    assert.doesNotMatch(buildFallbackLetter(saved, letter).paragraphs.join(' '), /동행 중에서|소식 전해요|화제를/u);
    changeParty(saved, 'leave', who);
    assert.ok(buildMailRequest(reload(saved), letter.id).context.letter.travellingTogether);
  }
});

test('고신뢰 일반 동료와 헤어진 상대는 동행 중에 편지를 새로 주고받지 않는다', () => {
  const s = together('연인', 100);
  act(s, '/관계 남라온 헤어진 사이');
  for (const state of [s, together('절친', 100)]) {
    state.clock.elapsedMinutes += 20 * day;
    syncMailState(state);
    assert.deepEqual(state.partyMembers, [who]);
    assert.equal(recipient(state), undefined);
    assert.equal(nextGreetingDaysRemaining(state, who), null);
    assert.equal(greetings(state).length, 0);
    assert.throws(() => composeMail(state, toPartner));
  }
});

test('우편 거점이 없는 층에서는 연인 편지도 초안으로 보관하고 거점에서 부친다', () => {
  const s = together('연인');
  s.place = 'tower5';
  const draft = composeMail(s, toPartner).entry;
  assert.equal(draft.status, 'draft');
  s.place = 'bellgate';
  assert.equal(dispatchDraftMail(s, draft.id).status, 'transit');
  assert.deepEqual(s.partyMembers, [who]);
});

test('많이에서는 동행 중인 연인의 안부가 저장과 재접속을 거쳐 매일 한 통씩 온다', () => {
  for (const relation of ['연인','약혼자','부부']) {
    let s = together(relation, 15);
    updateMailSettings(s, {frequency:'많이'});
    assert.equal(nextGreetingDaysRemaining(s, who), 1);
    for (let d = 1; d <= 7; d++) {
      s = reload(s);
      s.clock.elapsedMinutes = d * day;
      syncMailState(s);
      syncMailState(s);
      const inbox = greetings(s);
      assert.equal(inbox.length, d);
      assert.equal(recipient(s).nextGreetingDays, 1);
      assert.equal(inbox[0].sentAt, d * day);
      assert.equal(inbox[0].travellingTogether, true);
      s.clock.elapsedMinutes = inbox[0].arriveAt;
      openMailEntry(s, inbox[0].id, buildFallbackLetter(s, inbox[0]));
      syncMailState(s);
      assert.equal(greetings(s).length, d);
      assert.deepEqual(s.partyMembers, [who]);
    }
    validateRecord(s);
  }
});

test('기존 세이브의 전날 밤 안부가 자정 뒤 도착하거나 답장을 보내도 오늘 안부는 한 번만 온다', () => {
  const old = together('연인');
  old.clock.elapsedMinutes = 20 * day + 15 * 60; // 23시
  syncMailState(old);
  const first = greetings(old)[0];
  assert.equal(nextGreetingDaysRemaining(old, who), 2);
  updateMailSettings(old, {frequency:'많이'});
  const s = reload(old);
  assert.equal(nextGreetingDaysRemaining(s, who), 1);
  syncMailState(s);
  assert.equal(greetings(s).length, 1);
  s.clock.elapsedMinutes = first.arriveAt;
  assert.equal(nextGreetingDaysRemaining(s, who), 0);
  assert.equal(composeMail(s, toPartner).sent, true);
  syncMailState(s);
  assert.equal(greetings(s).length, 2);
  assert.equal(recipient(s).nextGreetingDays, 1);
  updateMailSettings(s, {frequency:'끔'});
  assert.equal(nextGreetingDaysRemaining(s, who), null);
  updateMailSettings(s, {frequency:'많이'});
  syncMailState(s);
  assert.equal(greetings(s).length, 2);
  updateMailSettings(s, {frequency:'보통'});
  assert.equal(nextGreetingDaysRemaining(s, who), 2);
  updateMailSettings(s, {frequency:'적게'});
  assert.equal(nextGreetingDaysRemaining(s, who), 4);
});

test('많이에서 파티 밖 연인도 매일 안부를 보내고 미개봉 한도가 풀리면 밀린 편지 없이 재개한다', () => {
  const s = together('연인');
  changeParty(s, 'leave', who);
  updateMailSettings(s, {frequency:'많이'});
  for (let d = 1; d <= 5; d++) {
    s.clock.elapsedMinutes = d * day;
    syncMailState(s);
    assert.equal(greetings(s).length, Math.min(3, d));
  }
  const first = greetings(s).at(-1);
  openMailEntry(s, first.id, buildFallbackLetter(s, first));
  syncMailState(s);
  assert.equal(greetings(s).length, 4);
  assert.equal(greetings(s)[0].sentAt, 5 * day);
  assert.equal(greetings(s).filter(m => m.openedAt == null).length, 3);
});

test('많이에서 안부 한 자리가 남으면 연인이 우선하고 일반 인물의 간격은 그대로다', () => {
  const s = createGame({name:'다래', priorBonds:[
    {person:who, relation:'연인', trust:15}, {person:'사현서', relation:'동문', trust:95},
    {person:'원새벽', relation:'선배', trust:95},
  ]}, {firstMeeting:who, travelTogether:true});
  updateMailSettings(s, {frequency:'많이'});
  assert.equal(nextGreetingDaysRemaining(s, '사현서'), 2);
  s.clock.elapsedMinutes = 10 * day;
  syncMailState(s);
  assert.equal(s.field.mail.inbox.filter(m => m.kind === 'greeting').length, 2);
  assert.equal(greetings(s).length, 1);
  s.clock.elapsedMinutes += day;
  syncMailState(s);
  assert.equal(s.field.mail.inbox.filter(m => m.kind === 'greeting').length, 3);
  assert.equal(greetings(s).length, 2);
});

test('기존 세이브는 전체 빈도를 따르고 연인 주기를 직접 바꾸면 마지막 안부 발송일부터 다시 센다', () => {
  const old = together('연인');
  updateMailSettings(old, {frequency:'많이'});
  old.clock.elapsedMinutes = 10 * day;
  syncMailState(old);
  delete old.field.mail.settings.loverGreetingDays;
  validateRecord(old);
  let s = reload(old);
  assert.equal(s.field.mail.settings.loverGreetingDays, null);
  assert.equal(recipient(s).nextGreetingDays, 1);
  updateMailSettings(s, {loverGreetingDays:3});
  s = reload(s);
  assert.equal(s.field.mail.settings.loverGreetingDays, 3);
  assert.equal(recipient(s).nextGreetingDays, 3);
  s.clock.elapsedMinutes += 2 * day;
  syncMailState(s);
  assert.equal(greetings(s).length, 1);
  assert.equal(recipient(s).nextGreetingDays, 1);
  updateMailSettings(s, {loverGreetingDays:2});
  syncMailState(s);
  assert.equal(greetings(s).length, 2);
  updateMailSettings(s, {loverGreetingDays:null});
  syncMailState(s);
  assert.equal(greetings(s).length, 2);
  assert.equal(recipient(s).nextGreetingDays, 1);
});

test('연인 안부 주기는 전체 빈도와 무관하고 동행 여부나 답장, 재접속으로 밀리지 않는다', () => {
  for (const [relation, frequency, days] of [['연인','끔',1], ['약혼자','적게',2], ['부부','많이',3]]) {
    let s = together(relation, 15);
    if (relation === '부부') changeParty(s, 'leave', who);
    updateMailSettings(s, {loverGreetingDays:days});
    updateMailSettings(s, {frequency});
    assert.equal(nextGreetingDaysRemaining(s, who), days);
    for (let d = 1; d <= 9; d++) {
      s = reload(s);
      s.clock.elapsedMinutes = d * day;
      if (d === days) assert.ok(composeMail(s, toPartner).sent);
      syncMailState(s);
      syncMailState(s);
      const inbox = greetings(s);
      assert.equal(inbox.length, Math.floor(d / days));
      assert.equal(nextGreetingDaysRemaining(s, who), days - d % days);
      if (d % days === 0) {
        assert.equal(inbox[0].sentAt, d * day);
        s.clock.elapsedMinutes = inbox[0].arriveAt;
        openMailEntry(s, inbox[0].id, buildFallbackLetter(s, inbox[0]));
      }
    }
    validateRecord(s);
  }
});

test('별도 주기에서는 일반 안부와 발송 한도를 나누고 미개봉 한도는 공유한다', () => {
  const s = createGame({name:'다래', priorBonds:[
    {person:who, relation:'연인', trust:15}, {person:'사현서', relation:'동문', trust:95},
  ]}, {firstMeeting:who, travelTogether:true});
  const senders = () => s.field.mail.inbox.filter(m => m.kind === 'greeting').map(m => m.from);
  updateMailSettings(s, {frequency:'적게', loverGreetingDays:1});
  s.clock.elapsedMinutes = 3 * day;
  syncMailState(s);
  assert.deepEqual(senders(), [who]);
  s.clock.elapsedMinutes += day;
  syncMailState(s);
  assert.deepEqual(senders(), ['사현서', who, who]);
  s.clock.elapsedMinutes += day;
  syncMailState(s);
  assert.equal(senders().length, 3);
  const first = greetings(s).at(-1);
  openMailEntry(s, first.id, buildFallbackLetter(s, first));
  syncMailState(s);
  assert.deepEqual(senders(), [who, '사현서', who, who]);
});

test('연인 안부만 꺼도 직접 보낸 편지에 답장이 오고 다른 인물의 안부는 계속된다', () => {
  const s = createGame({name:'다래', priorBonds:[
    {person:who, relation:'연인', trust:80}, {person:'사현서', relation:'동문', trust:95},
  ]}, {firstMeeting:who, travelTogether:true});
  s.field.coins = 500;
  updateMailSettings(s, {frequency:'많이', loverGreetingDays:0});
  assert.equal(nextGreetingDaysRemaining(s, who), null);
  const sent = composeMail(s, toPartner).entry;
  s.clock.elapsedMinutes = 5 * day;
  syncMailState(s);
  assert.equal(greetings(s).length, 0);
  assert.ok(s.field.mail.inbox.some(m => m.replyToOutboxId === sent.id));
  assert.ok(s.field.mail.inbox.some(m => m.kind === 'greeting' && m.from === '사현서'));
  updateMailSettings(s, {frequency:'끔', loverGreetingDays:1});
  assert.equal(nextGreetingDaysRemaining(s, '사현서'), null);
  syncMailState(s);
  assert.equal(greetings(s).length, 1);
});

test('연인 주기 설정은 1~30일, 끔, 전체 설정 따름만 저장한다', () => {
  const s = together('연인');
  updateMailSettings(s, {loverGreetingDays:30});
  for (const value of [-1, 0.5, '2', 31, false, NaN]) {
    assert.equal(updateMailSettings(s, {loverGreetingDays:value}).loverGreetingDays, 30);
  }
  assert.equal(nextGreetingDaysRemaining(reload(s), who), 30);
  s.field.mail.settings.loverGreetingDays = -1;
  assert.throws(() => validateRecord(s));
});
