import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {
  buildFallbackLetter, composeMail, detectWriteMailIntent, dispatchDraftMail, eligibleMailRecipients,
  nextGreetingDaysRemaining, openMailEntry, syncMailState, visibleInbox,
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
