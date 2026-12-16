import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {MAIL_LIMITS} from '../dist/game/mail-data.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {
  composeMail, computeDelivery, dispatchDraftMail, eligibleMailRecipients, mailState,
  mailSceneSummary, sentCountToday, syncMailState, visibleInbox, waitingAtGuildCount,
} from '../dist/game/mail.js';

const to = '남라온';
const letter = {to, toKind:'fixed', text:'바로 옆에 있어도 오늘은 이 말을 편지로 건네고 싶었어.'};
const hand = {...letter, hand:true};
const start = (travelTogether = false) => createGame({name:'다래'}, {firstMeeting:to, travelTogether});
const recipient = s => eligibleMailRecipients(s, {includeHand:true}).find(r => r.id === to);
const replies = (s, id) => mailState(s).inbox.filter(m => m.replyToOutboxId === id);

test('우편 거점이 없는 층에서도 일반 동료에게 무지를 무료로 건네고 답장 쓰는 시간만 기다린다', () => {
  const s = start(true);
  const floors = [0,1,2,3,4,5];
  s.place = 'tower5';
  s.visited.push(...floors.map(n => 'tower' + n));
  s.discovered = [...new Set([...s.discovered, ...s.visited])];
  Object.assign(s.tower, {activeFloor:5, highestFloor:5, exploredFloors:floors, clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1), hornObserved:true});
  s.field.coins = 0;
  const now = s.clock.elapsedMinutes;
  assert.ok(!eligibleMailRecipients(s).some(r => r.id === to));
  assert.ok(recipient(s).canHand && recipient(s).handOnly);
  assert.throws(() => composeMail(s, letter));
  const quote = computeDelivery(s, hand);
  assert.equal(quote.minutes, 0);
  assert.equal(quote.fee, 0);
  const {sent, entry} = composeMail(s, hand);
  assert.ok(sent && entry.handDelivered);
  assert.equal(entry.status, 'delivered');
  assert.equal(entry.sentAt, now);
  assert.equal(entry.arriveAt, now);
  assert.equal(entry.express, false);
  assert.equal(s.field.coins, 0);
  assert.equal(s.clock.elapsedMinutes, now);
  const [reply] = replies(s, entry.id);
  assert.ok(reply.sentAt > now);
  assert.equal(reply.arriveAt, reply.sentAt);
  assert.ok(!visibleInbox(s).includes(reply));
  assert.throws(() => composeMail(s, hand));
  s.clock.elapsedMinutes = reply.arriveAt;
  syncMailState(s);
  assert.equal(entry.status, 'replied');
  assert.ok(visibleInbox(s).includes(reply));
  assert.equal(waitingAtGuildCount(s),0);
  const loaded = importGameBackup(exportGameBackup(s));
  const req = buildMailRequest(loaded,reply.id);
  assert.equal(req.context.letter.receivedByHand,true);
  assert.match(req.context.letter.delivery,/손으로/u);
  assert.equal(req.context.playerLetter,letter.text);
  assert.ok(visibleInbox(loaded).some(m => m.id === reply.id));
});

test('장면에서 떠난 사람이나 멀리 있는 사람에게는 직접 전달하지 않고 현장에 돌아오면 동봉품을 한 번만 정산한다', () => {
  const s = start();
  assert.ok(recipient(s).canHand && !recipient(s).handOnly);
  const item = 'item.gift.wildflower';
  const note = {...hand, stationery:'belgora', extras:{item}};
  s.items[item] = 2;
  s.field.coins = 1;
  s.scenePeople = [];
  s.encounter = null;
  assert.ok(eligibleMailRecipients(s).some(r => r.id === to));
  assert.ok(!recipient(s).canHand);
  assert.throws(() => composeMail(s, note));
  assert.throws(() => composeMail(s, {...note, to:'단우주'}));
  assert.equal(mailState(s).outbox.length, 0);
  assert.equal(s.field.coins, 1);
  assert.equal(s.items[item], 2);
  s.scenePeople = [to];
  const {entry} = composeMail(s, note);
  assert.equal(entry.status, 'delivered');
  assert.equal(entry.fee, 1);
  assert.equal(s.items[item], 1);
  const gifts = state => state.log.filter(l => l.letter?.action === 'gift' && l.letter.id === entry.id);
  assert.equal(gifts(s).length, 1);
  const saved = importGameBackup(exportGameBackup(s));
  syncMailState(saved);
  syncMailState(saved);
  assert.ok(mailState(saved).outbox[0].handDelivered);
  assert.equal(saved.field.coins, 0);
  assert.equal(saved.items[item], 1);
  assert.equal(gifts(saved).length, 1);
  assert.equal(replies(saved, entry.id).length, 1);
});

test('탑 안 보관 편지는 건넬 때 현장과 잔액을 확인하고 고급 편지지 값만 한 번 받는다', () => {
  const s = start();
  s.place = 'tower5';
  s.field.coins = 1;
  const {entry} = composeMail(s, {...letter, stationery:'sailport'});
  const deliver = () => dispatchDraftMail(s, entry.id, null, {hand:true});
  s.encounter = null;
  s.scenePeople = [];
  assert.throws(deliver);
  assert.equal(s.field.coins, 1);
  s.scenePeople = [to];
  s.field.coins = 0;
  assert.throws(deliver);
  assert.equal(entry.status, 'draft');
  s.field.coins = 1;
  assert.equal(computeDelivery(s, {...hand, stationery:entry.stationery}).fee, 1);
  const sent = deliver();
  assert.ok(sent.handDelivered && !sent.express);
  assert.equal(sent.status, 'delivered');
  assert.equal(sent.sentAt, sent.arriveAt);
  assert.equal(sent.stationeryFee, 1);
  assert.equal(s.field.coins, 0);
  assert.throws(deliver);
  assert.equal(replies(s, entry.id).length, 1);
});

test('우편과 직접 전달은 같은 하루 한도를 사용한다', () => {
  const s = start();
  s.scenePeople.push('단우주', '위재이', '사현서');
  composeMail(s, letter);
  assert.throws(() => composeMail(s, hand));
  for (const name of ['단우주', '위재이']) composeMail(s, {...hand, to:name});
  assert.equal(sentCountToday(s), MAIL_LIMITS.maxDailySend);
  assert.throws(() => composeMail(s, {...hand, to:'사현서'}));
  assert.equal(mailState(s).outbox.length, MAIL_LIMITS.maxDailySend);
});

test('손으로만 전할 수 있는 동료와 같은 장면의 특별 인물에게 맞는 전달 방법을 표시한다', () => {
  const s = start(true);
  const render = (to,group) => bookPageFour(s,{mailUI:{mode:'compose',compose:{to,group,text:letter.text}}});
  const html = render(to,'fixed');
  assert.match(html,/data-id="hand" aria-pressed="true"/u);
  assert.doesNotMatch(html,/data-act="mail-compose-mode" data-id="(?:normal|express)"/u);
  assert.match(html,/지금 건네기/u);
  s.scenePeople.push('울바');
  assert.match(render('울바','special'),/손으로 전하기/u);
  const special = {...hand, to:'울바', toKind:'special'};
  assert.throws(() => composeMail(s, {...special,express:true}));
  assert.equal(composeMail(s, special).entry.status,'delivered');
  s.scenePeople = [];
  assert.throws(() => computeDelivery(s,special));
});

test('직접 건넨 편지를 물을 때만 둘이 있는 자리에서 원문을 떠올린다', () => {
  const s = start(true);
  composeMail(s,{...hand,noReply:true});
  const summary = words => mailSceneSummary(s,{addressed:to,words}) || '';
  assert.ok(summary('방금 건넨 편지 봤어?').includes(letter.text));
  assert.ok(!summary('점심은 먹었어?').includes(letter.text));
  s.scenePeople.push('단우주');
  assert.ok(!summary('편지 말이야.').includes(letter.text));
});
