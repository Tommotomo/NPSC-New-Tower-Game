import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {
  buildFallbackLetter,
  mailAppointmentSchedules,
  mailHasDue,
  mailSceneSummary,
  openMailEntry,
  syncMailState,
  toggleMailKept,
  visibleInbox,
} from '../dist/game/mail.js';
import {
  activeMailCoupons,
  forceRandomMail,
  openAllRandomMail,
  randomMailFacts,
  randomMailMapMarks,
  randomTemplateEligible,
  reactToRandomMail,
  updateRandomMailSettings,
  usableMailCoupon,
} from '../dist/game/random-mail.js';
import {RANDOM_MAIL_BY_ID, RANDOM_MAIL_FREQUENCIES} from '../dist/game/random-mail-data.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {scheduleNotebook} from '../dist/ui/event-schedules.js';

const DAY = 1440;

function makeState() {
  const s = createGame({name: '서연'}, {firstMeeting: '남라온', travelTogether: false});
  s.field.coins = 500;
  s.partyMembers = [];
  s.companion = null;
  syncMailState(s);
  return s;
}

function visit(s, place) {
  if (!s.visited.includes(place)) s.visited.push(place);
  if (!s.discovered.includes(place)) s.discovered.push(place);
  s.place = place;
}

function openEntry(s, entry) {
  openMailEntry(s, entry.id, buildFallbackLetter(s, entry));
  return s.field.mail.bodies[entry.id];
}

test('새 게임과 이관한 세이브는 첫날 잡우편을 소급하지 않고, 날이 지나면 하루 최대 안에서 온다', () => {
  const s = makeState();
  const randomOf = st => st.field.mail.inbox.filter(m => m.kind === 'random');
  assert.equal(randomOf(s).length, 0);

  s.clock.elapsedMinutes += 6 * DAY;
  syncMailState(s);
  const got = randomOf(s);
  const freq = RANDOM_MAIL_FREQUENCIES['보통'];
  assert.ok(got.length > 0, '엿새가 지나도 잡우편이 한 통도 없다');
  assert.ok(got.length <= freq.dailyMax * 3, `따라잡기 사흘 한도를 넘었다: ${got.length}`);
  assert.ok(got.filter(m => m.openedAt === null).length <= freq.unopenedCap);
  const facts = randomMailFacts(s);
  for (const m of got) {
    const t = RANDOM_MAIL_BY_ID.get(m.templateId);
    assert.ok(t, `모르는 종 ${m.templateId}`);
    assert.equal(m.fromKind, 'random');
    if (!t.when.weather && !t.when.season && !t.when.weekday) assert.ok(randomTemplateEligible(t, facts), `${t.id} 조건 밖인데 왔다`);
  }
  // 잡우편만 와서는 수첩 갈피 점이 켜지지 않는다.
  if (!s.field.mail.inbox.some(m => m.kind !== 'random' && m.openedAt === null)) assert.equal(mailHasDue(s), false);
  validateRecord(s);

  // 같은 세이브를 다시 굴려도 같은 편지가 온다.
  const a = makeState();
  const b = structuredClone(a);
  a.clock.elapsedMinutes += 4 * DAY;
  b.clock.elapsedMinutes += 4 * DAY;
  syncMailState(a);
  syncMailState(b);
  assert.deepEqual(randomOf(a).map(m => [m.id, m.templateId]), randomOf(b).map(m => [m.id, m.templateId]));

  delete s.field.mail;
  restoreRecord(s);
  assert.equal(randomOf(s).length, 0, '이관한 세이브가 지난 잡우편을 소급했다');
});

test('끔이면 잡우편이 오지 않고, 끈 갈래는 뽑히지 않는다', () => {
  const s = makeState();
  updateRandomMailSettings(s, {frequency: '끔'});
  s.clock.elapsedMinutes += 5 * DAY;
  syncMailState(s);
  assert.equal(s.field.mail.inbox.filter(m => m.kind === 'random').length, 0);

  const t = makeState();
  updateRandomMailSettings(t, {frequency: '많이'});
  for (const cat of ['flyer', 'prank', 'guild']) updateRandomMailSettings(t, {toggleCat: cat});
  for (let d = 0; d < 8; d++) {
    t.clock.elapsedMinutes += DAY;
    syncMailState(t);
    for (const m of t.field.mail.inbox.filter(x => x.kind === 'random' && x.openedAt === null)) openEntry(t, m);
  }
  const cats = new Set(t.field.mail.inbox.filter(m => m.kind === 'random').map(m => m.cat));
  for (const off of ['flyer', 'prank', 'guild']) assert.ok(!cats.has(off), `${off} 갈래가 꺼졌는데 왔다`);
});

test('잡우편을 뜯으면 원고가 보관되고, 간직·버리기와 30일 정리가 동작한다', () => {
  const s = makeState();
  const entry = forceRandomMail(s, 'guild.lost-and-found.basket');
  const body = openEntry(s, entry);
  assert.equal(body.source, 'template');
  assert.ok(body.paragraphs.length >= 2);
  assert.doesNotMatch([body.greeting, ...body.paragraphs].join(''), /[{}]/u);
  assert.equal(buildFallbackLetter(s, entry).paragraphs.join(), body.paragraphs.join(), '같은 편지는 같은 원고');

  const kept = forceRandomMail(s, 'postcard.cloudanchor.pigeons');
  openEntry(s, kept);
  reactToRandomMail(s, kept.id, 'keep');
  const tossed = forceRandomMail(s, 'prank.chain-of-yawns');
  openEntry(s, tossed);
  reactToRandomMail(s, tossed.id, 'discard');
  assert.ok(!s.field.mail.inbox.some(m => m.id === tossed.id));
  assert.ok(!s.field.mail.bodies[tossed.id]);

  s.clock.elapsedMinutes += 31 * DAY;
  syncMailState(s);
  assert.ok(!s.field.mail.inbox.some(m => m.id === entry.id), '30일 지난 잡우편이 남았다');
  assert.ok(s.field.mail.inbox.some(m => m.id === kept.id), '간직한 편지가 정리됐다');
  validateRecord(s);
});

test('할인 쪽지는 그 마을 가게에서 한 번만 깎인다', () => {
  const s = makeState();
  visit(s, 'redforge');
  const entry = forceRandomMail(s, 'flyer.redforge.whetstone');
  const body = openEntry(s, entry);
  const res = reactToRandomMail(s, entry.id, 'coupon');
  assert.match(res.message, /노을쇠/u);
  const coupon = usableMailCoupon(s, 'redforge');
  assert.ok(coupon && coupon.off >= 1 && coupon.off <= 3);
  assert.ok(body.paragraphs.some(p => p.includes(`${coupon.off}닢`)), '본문 닢과 쪽지 닢이 다르다');
  assert.throws(() => reactToRandomMail(s, entry.id, 'coupon'), /이미/u);
  assert.equal(usableMailCoupon(s, 'bellgate'), null);

  const view = fieldView(s);
  const shop = view.townShops.find(st => st.id === 'general');
  const offer = shop.offers.filter(o => !o.blocked && o.price > coupon.off).sort((a, b) => a.price - b.price)[0];
  const before = s.field.coins;
  const msg = performFieldAction(s, {type: 'town-buy', id: offer.id, shopId: shop.id, shopPlace: 'redforge', tradeDay: view.tradeDay, expectedRevision: s.field.revision});
  assert.equal(s.field.coins, before - (offer.price - coupon.off));
  assert.match(msg, /할인 쪽지 -\d닢/u);
  assert.equal(usableMailCoupon(s, 'redforge'), null, '쪽지를 두 번 쓸 수 있다');
  assert.equal(activeMailCoupons(s).length, 0);

  const view2 = fieldView(s);
  const before2 = s.field.coins;
  const offer2 = view2.townShops.find(st => st.id === 'general').offers.find(o => o.id === offer.id) || offer;
  performFieldAction(s, {type: 'town-buy', id: offer2.id, shopId: shop.id, shopPlace: 'redforge', tradeDay: view2.tradeDay, expectedRevision: s.field.revision});
  assert.equal(s.field.coins, before2 - offer2.price);
});

test('일정·지도 표시 반응과 장면 한 줄', () => {
  const s = makeState();
  visit(s, 'orchardfold');
  const e1 = forceRandomMail(s, 'town.orchardfold.well-cleaning');
  openEntry(s, e1);
  reactToRandomMail(s, e1.id, 'schedule');
  const rows = mailAppointmentSchedules(s).filter(r => r.kind === 'random');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].place, 'orchardfold');
  assert.match(scheduleNotebook(s), /편지로 안 일/u);

  visit(s, 'bellgate');
  const e2 = forceRandomMail(s, 'prank.treasure-map.bakery');
  openEntry(s, e2);
  reactToRandomMail(s, e2.id, 'mapMark');
  visit(s, 'orchardfold');
  assert.equal(randomMailMapMarks(s).get('bellgate')?.kind, 'mail');
  visit(s, 'bellgate');
  syncMailState(s);
  assert.equal(randomMailMapMarks(s).has('bellgate'), false, '가 본 뒤에도 표시가 남았다');

  // 일정 당일 그곳에 있으면 장면 문맥에 한 줄이 붙는다.
  const sched = s.field.mail.random.schedules[0];
  s.clock.elapsedMinutes += (sched.day - Math.floor((8 * 60 + s.clock.elapsedMinutes) / DAY)) * DAY;
  visit(s, 'orchardfold');
  assert.match(mailSceneSummary(s) || '', /사과울 우물 청소/u);
  validateRecord(s);
});

test('연쇄 편지는 반응을 고른 뒤 정한 날수 안에 다음 편지가 온다', () => {
  const s = makeState();
  const first = forceRandomMail(s, 'prank.whiskers.watch');
  openEntry(s, first);
  const res = reactToRandomMail(s, first.id, 'reply');
  assert.equal(res.chained, true);
  const due = s.field.mail.random.chains.whiskers.dueAt;
  s.clock.elapsedMinutes = due - 1;
  syncMailState(s);
  assert.ok(!s.field.mail.inbox.some(m => m.templateId === 'prank.whiskers.boots'));
  s.clock.elapsedMinutes = due + 1;
  syncMailState(s);
  const second = s.field.mail.inbox.find(m => m.templateId === 'prank.whiskers.boots');
  assert.ok(second, '연쇄 둘째 편지가 오지 않았다');
  syncMailState(s);
  assert.equal(s.field.mail.inbox.filter(m => m.templateId === 'prank.whiskers.boots').length, 1);
});

test('모두 읽기와 편지함·설정 화면', () => {
  const s = makeState();
  forceRandomMail(s, 'news.guild-gazette.extra');
  forceRandomMail(s, 'bill.locker.key');
  const ids = new Set(visibleInbox(s).map(m => m.id));
  const n = openAllRandomMail(s, m => ids.has(m.id));
  assert.equal(n, 2);
  assert.ok(s.field.mail.inbox.every(m => m.kind !== 'random' || m.openedAt !== null));

  const unread = forceRandomMail(s, 'flyer.tower0.soup-cart');
  const envelopeHTML = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'random', mode: 'read', selectedId: unread.id}});
  assert.match(envelopeHTML, /바로 읽기/u);
  assert.match(envelopeHTML, /잡우편 모두 읽기/u);
  openEntry(s, unread);
  const coupon = forceRandomMail(s, 'flyer.tower0.boot-repair');
  openEntry(s, coupon);
  const letterHTML = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'random', mode: 'read', selectedId: coupon.id}});
  assert.match(letterHTML, /data-act="mail-random-react"[^>]*data-reaction="coupon"/u);
  assert.match(letterHTML, /data-act="mail-keep" data-id="[^"]+" aria-pressed="false"/u);
  // 목록 줄마다 별표 간직 단추가 있고, 안 뜯은 봉투 하단에는 간직 단추·설명문을 두지 않는다.
  const listKeeps = letterHTML.match(/class="cb-mail-keep[^"]*" data-act="mail-keep"/gu) || [];
  assert.ok(listKeeps.length >= 4, `목록 간직 단추 ${listKeeps.length}개`);
  assert.ok(envelopeHTML.includes(`class="cb-mail-keep" data-act="mail-keep" data-id="${unread.id}"`), '목록 줄에 간직 단추가 있다');
  const envActions = envelopeHTML.match(/<div class="cb-env-actions">[\s\S]*?<\/div>\s*<\/div><\/div>/u)?.[0] || '';
  assert.doesNotMatch(envActions, /data-act="mail-keep"|cb-env-note/u, '봉투 하단에 간직 단추와 설명문이 없다');
  assert.doesNotMatch(letterHTML, /data-act="mail-rewrite"/u);

  const settings = gameSettingsView({state: s});
  assert.match(settings, /data-act="mail-setting-random" data-id="보통"/u);
  assert.match(settings, /data-act="mail-setting-random-cat" data-id="prank"/u);
});

test('인물·기관 편지도 간직할 수 있고, 간직함 거름에 모인다', () => {
  const s = makeState();
  const random = forceRandomMail(s, 'postcard.sumbi.stone-roofs');
  // 잡우편이 아닌 인물 편지 하나를 직접 넣는다.
  const person = {...structuredClone(random), id: 'mail-test-person', kind: 'greeting', fromKind: 'fixed', from: '남라온', cause: 'greeting:test'};
  for (const key of ['templateId', 'cat', 'vars', 'subject', 'reaction', 'kept', 'formal']) delete person[key];
  s.field.mail.inbox.unshift(person);
  validateRecord(s);
  assert.equal(toggleMailKept(s, person.id).kept, true);
  assert.equal(toggleMailKept(s, random.id).kept, true);
  validateRecord(s);
  const html = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'kept', mode: 'read', selectedId: person.id}});
  assert.match(html, /남라온/u);
  assert.match(html, new RegExp(`class="cb-mail-keep is-on" data-act="mail-keep" data-id="${person.id}" aria-pressed="true"`, 'u'));
  assert.equal(toggleMailKept(s, person.id).kept, false);
  s.pendingReply = {id: 'x'};
  assert.throws(() => toggleMailKept(s, random.id), /장면/u);
});
