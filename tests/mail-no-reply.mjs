import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {
  composeMail, dispatchDraftMail, eligibleAppointmentDays, eligibleAppointmentPlaces,
  eligibleMailRecipients, mailState, syncMailState,
} from '../dist/game/mail.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';

const to = '남라온';
const note = {to, toKind:'fixed', text:'바쁜 날일 테니 답장은 안 해도 돼. 오늘도 든든하게 챙겨 먹어.', noReply:true};
const start = () => createGame({name:'연우'}, {firstMeeting:to, travelTogether:false});
const reload = state => importGameBackup(exportGameBackup(state));
const waiting = state => eligibleMailRecipients(state, {includeHand:true}).find(r => r.id === to).awaitingReply;

function checkDelivered(state, id) {
  const mail = mailState(state);
  const sent = mail.outbox.find(o => o.id === id);
  assert.equal(sent.noReply, true);
  assert.equal(sent.status, 'delivered');
  assert.equal(sent.replyScheduled, false);
  assert.ok(!mail.inbox.some(m => m.replyToOutboxId === id));
  assert.equal(waiting(state), false);
}

test('답장 금지 우편은 동봉품만 한 번 정산하고 같은 사람에게 다음 편지를 보낼 수 있다', () => {
  const state = start();
  const item = 'item.gift.wildflower';
  state.items[item] = 2;
  const {entry} = composeMail(state, {...note, extras:{item}});
  assert.equal(entry.status, 'transit');
  assert.equal(waiting(state), false);
  const saved = reload(state);
  saved.clock.elapsedMinutes = entry.arriveAt;
  syncMailState(saved);
  saved.clock.elapsedMinutes += 2 * 1440;
  syncMailState(saved);
  checkDelivered(saved, entry.id);
  assert.equal(saved.items[item], 1);
  assert.equal(saved.log.filter(l => l.letter?.action === 'gift' && l.letter.id === entry.id).length, 1);
  assert.ok(composeMail(saved, {...note, noReply:false}).sent);
  assert.equal(waiting(saved), true);
});

test('직접 전달도 처음 쓰거나 보관한 편지를 꺼내 건넬 때 답장 금지를 유지한다', () => {
  for (const draft of [false, true]) {
    let state = start();
    let entry;
    if (draft) {
      const origin = state.place;
      state.place = 'tower5';
      const stored = composeMail(state, note).entry;
      assert.equal(stored.status, 'draft');
      assert.equal(stored.noReply, true);
      state.place = origin;
      state = reload(state);
      entry = dispatchDraftMail(state, stored.id, null, {hand:true});
    } else {
      entry = composeMail(state, {...note, hand:true}).entry;
    }
    assert.equal(entry.handDelivered, true);
    checkDelivered(state, entry.id);
    const saved = reload(state);
    syncMailState(saved);
    checkDelivered(saved, entry.id);
  }
});

test('작성 화면에 답장 금지가 있고 약속·사과와 함께 보내면 비용을 받기 전에 거절한다', () => {
  const state = start();
  const html = bookPageFour(state, {mailUI:{mode:'compose', compose:note}});
  const button = html.match(/<button\b[^>]*data-id="noReply"[^>]*>[\s\S]*?<\/button>/u)?.[0];
  assert.ok(button?.includes('답장 금지'));
  const coins = state.field.coins;
  const appointment = {place:eligibleAppointmentPlaces(state, to)[0].id, day:eligibleAppointmentDays(state)[0].day, slot:'저녁'};
  for (const extras of [{appointment}, {apology:true}]) {
    assert.throws(() => composeMail(state, {...note, extras}));
  }
  assert.equal(state.field.coins, coins);
  assert.equal(mailState(state).outbox.length, 0);
});
