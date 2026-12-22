import assert from 'node:assert/strict';
import {test} from 'node:test';
import {seedTrust} from './support/mail-trust.mjs';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {correctWorldClock, adventureDay} from '../dist/game/world-clock.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {fieldView} from '../dist/game/field-kit.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {captureTurnDomain, recordTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {
  buildFallbackLetter,
  cachedMailBody,
  canUseExpress,
  composeMail,
  computeDelivery,
  deleteDraftMail,
  detectWriteMailIntent,
  dispatchDraftMail,
  eligibleAppointmentDays,
  eligibleAppointmentPlaces,
  eligibleMailRecipients,
  isGiftableMailItem,
  mailAppointmentSchedules,
  mailSceneSummary,
  mailState,
  openMailEntry,
  postalContext,
  respondToAppointment,
  searchMailForJournal,
  syncMailState,
  towerNpcReunionMailGreeting,
  updateMailSettings,
  visibleInbox,
} from '../dist/game/mail.js';
import {buildHeardNews, buildMailRequest, LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {ALL_FIXED_MAIL_NAMES} from '../dist/game/mail-data.js';
import {LETTER_MAX_OUTPUT, validateLetterResponse} from '../dist/game/letter-schema.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {scheduleNotebook, schedulePopupContents} from '../dist/ui/event-schedules.js';
import {journalView} from '../dist/ui/views.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import rawWorker from '../server/index.js';
import {saveSettings} from '../server/model-vault.js';
import {AUTH_SECRET, signedRequest} from './support/signed-request.mjs';
import {createTestD1} from './support/game-test-d1.mjs';

const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

function makeState({meeting = '남라온', travelTogether = false, coins = 500} = {}) {
  const s = createGame({name: '서연'}, {firstMeeting: meeting, travelTogether});
  s.field.coins = coins;
  if (meeting && !travelTogether) {
    s.partyMembers = [];
    s.companion = null;
    if (!s.scenePeople.includes(meeting)) s.scenePeople.push(meeting);
  }
  return s;
}

function seedAffinity(state, name, score, {conflict = false, confirmed = null} = {}) {
  state.affinityCheckpoint = {
    throughTurn: state.turn,
    scores: {...(state.affinityCheckpoint?.scores || {}), [name]: score},
  };
  if (confirmed) {
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn: state.turn,
      text: `${name}과(와) ${confirmed}이 되었다.`,
      rpChange: {field: 'relationship', person: name, value: confirmed},
    });
  }
  if (conflict) {
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn: state.turn,
      text: `${name}과(와) 다퉜다.`,
      person: name,
      affinityEvent: 'insult',
    });
  }
}

function meetNpc(state, name) {
  state.log.push({
    id: crypto.randomUUID(),
    role: 'companion',
    speaker: name,
    place: state.place,
    turn: state.turn,
    text: '안녕하세요.',
  });
}

function meetTowerNpc(state, npcId, npcName, floor = 12) {
  if (!state.tower.exploredFloors.includes(floor)) state.tower.exploredFloors.push(floor);
  const stop = state.tower.regionalNpcStops?.find(r => r.npcId === npcId);
  if (stop) {
    if (!state.tower.exploredFloors.includes(stop.floor)) state.tower.exploredFloors.push(stop.floor);
    stop.met = true;
  }
  state.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: `tower${stop?.floor ?? floor}`,
    turn: state.turn,
    text: `${npcName}을(를) 만났다.`,
    npcEncounter: {id: npcId, name: npcName, floor: stop?.floor ?? floor},
  });
}

function validModelLetterJson(senderName, extra = {}) {
  return JSON.stringify({
    version: 1,
    greeting: '서연에게,',
    paragraphs: [
      '종문성 아침 공기가 제법 차가워졌어. 공방 화덕 옆에 차를 데워 두면서 네가 지난번에 남긴 이야기를 자꾸 떠올렸다.',
      '보내 준 편지는 아주 반갑게 읽었어. 무리해서 계단을 서두르지 말고, 발밑과 장비 손질부터 잘 챙기면서 걸어가길 바란다. 이쪽은 별탈 없이 지내고 있으니 걱정하지 마.',
    ],
    closing: '다시 길 위에서 만나자.',
    signature: senderName,
    postscript: '다음엔 따뜻한 차라도 한 잔 나누자.',
    gist: `${senderName}이(가) 안부와 장비 손질을 당부함`,
    ...extra,
  });
}

test('인연 기록과 편지 받는 이 목록·카드는 사전 인연과 /신뢰 변경을 같은 값으로 표시한다', () => {
  const name = '남라온';
  const s = createGame({
    name: '여울',
    priorBonds: [{person: name, relation: '소꿉친구', trust: 85, story: '한 마을에서 함께 자랐다.'}],
  }, {firstMeeting: name, travelTogether: false});
  const act = text => advanceScene(s, {kind: 'act', text, expectedTurn: s.turn}, false);
  function check(state, stage, trust, score) {
    const recipient = eligibleMailRecipients(state).find(row => row.id === name);
    assert.equal(recipient.trust, trust);
    assert.equal(recipient.score, score, '호감도는 신뢰를 따른다');
    const book = renderClimberBook(state, 'quest');
    assert.equal(book.match(/class="sb-rel-score [^"]*">([^<]+)</u)?.[1], `신뢰 ${trust}`);
    const mail = bookPageFour(state, {mailUI: {mode: 'compose', compose: {to: name}}});
    const expected = `${stage} · 신뢰 ${trust}/100`;
    assert.ok(mail.includes(`<option value="${name}" selected>${name} · ${expected} · `));
    assert.ok(mail.includes(`<b>${name}</b><span>${expected}</span>`));
  }

  check(s, '소꿉친구', 85, 85);
  act('/관계 남라온 연인');
  act('/신뢰 남라온 55');
  check(s, '연인', 55, 55);
  check(importGameBackup(exportGameBackup(s)), '연인', 55, 55);
  act('/신뢰 남라온 0');
  check(s, '연인', 0, 0);
});

test('신뢰가 없는 기록은 기존 호감도를 표시하고 탑 안 특별 인물에는 수치를 붙이지 않는다', () => {
  const s = makeState();
  delete s.career.relationshipTrust;
  seedAffinity(s, '남라온', -35);
  const fixed = bookPageFour(s, {mailUI: {mode: 'compose', compose: {to: '남라온'}}});
  assert.ok(fixed.includes('<option value="남라온" selected>남라온 · 경계하는 사이 · 호감도 -35점 · '));
  assert.ok(fixed.includes('<b>남라온</b><span>경계하는 사이 · 호감도 -35점</span>'));

  meetTowerNpc(s, 'NPC02', '울바');
  const special = bookPageFour(s, {mailUI: {mode: 'compose', compose: {group: 'special', to: '울바'}}});
  assert.ok(special.includes('<option value="울바" selected>울바 · 탑 안 특별 인물 · 안부 없음'));
  assert.ok(special.includes('<b>울바</b><span>탑 안 특별 인물</span>'));
});

test('recipient previews replay a long chronicle once and reflect later relationship changes', () => {
  const s = makeState();
  for (const name of ALL_FIXED_MAIL_NAMES) meetNpc(s, name);
  for (let turn = 1; turn <= 1078; turn++) {
    s.log.push({id: `mail-perf-${turn}`, turn, role: 'gm', place: 'bellgate', text: '나뭇잎이 천천히 흔들렸다.'});
  }
  s.turn = 1078;
  // Affinity replay slices one batch per turn. The work must not multiply by
  // the number of recipients when asking for each person's greeting estimate.
  let turnBatches = 0;
  Object.defineProperty(s.log, 'slice', {configurable: true, value(...args) {
    turnBatches++;
    return Array.prototype.slice.apply(this, args);
  }});
  const recipients = eligibleMailRecipients(s);
  assert.equal(recipients.filter(r => r.toKind === 'fixed').length, ALL_FIXED_MAIL_NAMES.length);
  assert.ok(turnBatches <= s.turn + 1, `expected one chronicle replay, got ${turnBatches} turn batches`);
  assert.equal(recipients.find(r => r.id === '남라온').nextGreetingDays, null);
  seedAffinity(s, '남라온', 70);
  assert.equal(eligibleMailRecipients(s).find(r => r.id === '남라온').nextGreetingDays, 4, 'the unified value updates the greeting estimate');
  seedTrust(s, '남라온', 30);
  const refreshed = eligibleMailRecipients(s).find(r => r.id === '남라온');
  assert.equal(refreshed.score, refreshed.trust);
  assert.notEqual(refreshed.nextGreetingDays, null, 'new trust updates the greeting estimate');
});

test('1. legacy save migration initializes empty mailbox without retroactive flood and validates toKind strictly', () => {
  const s = makeState();
  s.log.push({id: crypto.randomUUID(), role: 'system', place: 'fourways', turn: s.turn, text: '네갈래길 사건을 해결했다.', cityEvent: 'fourways-bandits'});
  delete s.field.mail;
  restoreRecord(s);
  validateRecord(s);
  assert.ok(s.field.mail);
  assert.equal(s.field.mail.inbox.length, 0);
  assert.equal(s.field.mail.outbox.length, 0);
  // Sync immediately after migration must not flood past resident/event letters
  syncMailState(s);
  assert.equal(s.field.mail.inbox.length, 0);

  // Corrupted toKind (resident / institution / improvised) must fail save validation
  for (const bad of [
    {id: 'm1', to: '임시상인', toKind: 'fixed', text: '안녕하세요 반갑습니다. 편지입니다.', sentAt: 0, arriveAt: 120, express: false, status: 'transit'},
    {id: 'm2', to: '종문성 주민', toKind: 'resident', text: '안녕하세요 반갑습니다. 편지입니다.', sentAt: 0, arriveAt: 120, express: false, status: 'transit'},
    {id: 'm3', to: '등반자 길드', toKind: 'institution', text: '안녕하세요 반갑습니다. 편지입니다.', sentAt: 0, arriveAt: 120, express: false, status: 'transit'},
  ]) {
    const broken = structuredClone(s);
    broken.field.mail.outbox.push(bad);
    assert.throws(() => validateRecord(broken), /기록|저장|손상|확인/u);
  }
});

test('2. recipient allowlist restricts to met non-party fixed NPCs and met tower special NPCs; awaiting reply blocks duplicate sends', () => {
  const s = makeState({meeting: '남라온', travelTogether: true});
  // 남라온 is currently in travelling party -> cannot send mail to active party member
  assert.ok(!eligibleMailRecipients(s).some(r => r.id === '남라온'));
  assert.throws(() => composeMail(s, {to: '남라온', toKind: 'fixed', text: '지금 같이 걷고 있는데 편지를 쓴다. 스무 자 이상.'}));

  // Remove from party, meet another fixed NPC + tower special NPC
  s.partyMembers = [];
  s.companion = null;
  meetNpc(s, '원새벽');
  meetTowerNpc(s, 'NPC02', '울바', 12);

  const recips = eligibleMailRecipients(s);
  assert.ok(recips.some(r => r.id === '남라온' && r.toKind === 'fixed'));
  assert.ok(recips.some(r => r.id === '원새벽' && r.toKind === 'fixed'));
  assert.ok(recips.some(r => r.id === '울바' && r.toKind === 'special'));
  assert.ok(!recips.some(r => r.id === '사현서'), 'unmet fixed NPC excluded');
  assert.ok(!recips.some(r => r.id === '마고'), 'unmet tower NPC excluded');

  // Send once to 남라온 -> second send blocked while awaiting reply
  const sent = composeMail(s, {to: '남라온', toKind: 'fixed', text: '종문성에서 안부를 전합니다. 요즘 별일 없이 잘 지내고 있나요?'});
  assert.equal(sent.sent, true);
  assert.throws(() => composeMail(s, {to: '남라온', toKind: 'fixed', text: '답장 오기 전에 한 통 더 보냅니다. 잘 지내시나요?'}), /답장/);

  // New letters and replies share the player's 20–3000 character range.
  assert.throws(() => composeMail(s, {to: '원새벽', toKind: 'fixed', text: '짧은 글입니다'}), /20자/);
  assert.throws(() => composeMail(s, {to: '원새벽', toKind: 'fixed', text: '가'.repeat(3001)}), /3000자/);
});

test('3. delivery uses cumulative elapsedMinutes only (clock date edit never accelerates), east pass adds +24h, tower stores drafts, express rules hold', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  meetNpc(s, '천태율'); // receivePlace: 'feverbloom' (네갈래 동쪽 고갯길 너머)

  // Before sea-merchant quest is cleared, east pass adds +24h (+1440m)
  const beforePass = computeDelivery(s, {to: '천태율', toKind: 'fixed', express: false});
  assert.ok(beforePass.minutes >= 1440 + 120, `east pass delay applied: ${beforePass.minutes}`);
  s.log.push({id: crypto.randomUUID(), role: 'system', place: 'fourways', turn: s.turn, text: '바다 상인 길 해결.', cityEvent: 'sea-merchant'});
  const afterPass = computeDelivery(s, {to: '천태율', toKind: 'fixed', express: false});
  assert.equal(beforePass.minutes - afterPass.minutes, 1440);

  // Send to 남라온 and edit calendar date forward by 10 days -> elapsedMinutes unchanged -> must NOT deliver!
  const {entry} = composeMail(s, {to: '남라온', toKind: 'fixed', text: '시계 날짜만 바꿔도 배달이 빨라지지 않는지 확인합니다.'});
  assert.equal(entry.status, 'transit');
  correctWorldClock(s, {date: '2026-12-25', time: '23:00'});
  syncMailState(s);
  assert.equal(mailState(s).outbox.find(o => o.id === entry.id).status, 'transit');

  // Advance elapsedMinutes past arriveAt -> delivers and schedules reply
  s.clock.elapsedMinutes = entry.arriveAt + 1;
  syncMailState(s);
  assert.equal(mailState(s).outbox.find(o => o.id === entry.id).status, 'delivered');

  // Express: locked before meeting 원새벽, 12닢 after meeting, 5닢 at trust 30+, 1/day cap
  assert.equal(canUseExpress(s).available, false);
  meetNpc(s, '원새벽');
  assert.equal(canUseExpress(s).available, true);
  assert.equal(canUseExpress(s).fee, 12);
  seedTrust(s, '원새벽', 35);
  assert.equal(canUseExpress(s).fee, 5);

  const coinsBefore = s.field.coins;
  const expSent = composeMail(s, {to: '천태율', toKind: 'fixed', text: '원새벽 특급으로 급히 안부를 보냅니다! 잘 지내시나요?', express: true});
  assert.equal(expSent.entry.fee, 5);
  assert.equal(expSent.entry.arriveAt - expSent.entry.sentAt, 120);
  assert.equal(s.field.coins, coinsBefore - 5);
  assert.equal(canUseExpress(s).available, false, 'express limited to 1 per day');

  // Inside tower (floor 5, no outpost/mago): compose stores as draft without charging coins
  s.place = 'tower5';
  assert.equal(postalContext(s).canSend, false);
  const coinsInTower = s.field.coins;
  const draftRes = composeMail(s, {to: '원새벽', toKind: 'fixed', text: '탑 5층에서 쉬는 동안 미리 편지를 적어 둡니다.'});
  assert.equal(draftRes.sent, false);
  assert.equal(draftRes.entry.status, 'draft');
  assert.equal(s.field.coins, coinsInTower);

  // Return to tower0 and dispatch draft
  s.place = 'tower0';
  assert.equal(postalContext(s).canSend, true);
  dispatchDraftMail(s, draftRes.entry.id);
  assert.equal(mailState(s).outbox.find(o => o.id === draftRes.entry.id).status, 'transit');
  assert.ok(s.field.coins < coinsInTower);
});

test('가나안 세 사람의 쿠두니 특급은 하루 한 통을 공유하며 답장과 저장을 거쳐도 배달자가 남는다', () => {
  const s = makeState();
  const message = {toKind: 'fixed', express: true, text: '잘 지내고 계신가요? 그쪽에도 비가 오기 시작했는지 궁금합니다.'};
  for (const to of ['모세', '미리암', '카인']) {
    meetNpc(s, to);
    const html = bookPageFour(s, {mailUI: {mode: 'compose', compose: {to, express: true}}});
    assert.match(html, /쿠두니 특급 \(1일 1통\)/u);
    assert.match(html, /쿠두니는 키가 1m인 잿빛 쥐 인수/u);
    assert.doesNotMatch(html, /원새벽 특급|폐성당|약속의 땅|성구실/u);
    assert.equal(canUseExpress(s, to).available, true);
  }
  assert.equal(canUseExpress(s, '남라온').available, false);
  const sent = composeMail(s, {...message, to: '모세'}).entry;
  assert.equal(sent.courier, 'kuduni');
  assert.equal(sent.arriveAt - sent.sentAt, 120);
  assert.equal(sent.fee, 12);
  const restored = importGameBackup(exportGameBackup(s));
  assert.throws(() => composeMail(restored, {...message, to: '미리암'}), /쿠두니 특급 한도/u);
  assert.equal(canUseExpress(restored, '카인').usedToday, true);
  meetNpc(restored, '원새벽');
  seedTrust(restored, '원새벽', 35);
  assert.equal(canUseExpress(restored, '카인').fee, 12);
  const other = composeMail(restored, {...message, to: '남라온'}).entry;
  assert.equal(other.fee, 5);
  assert.equal(other.courier, 'saebyeok');
  const normal = composeMail(restored, {...message, to: '카인', express: false}).entry;
  assert.equal(normal.express, false);
  restored.clock.elapsedMinutes = sent.arriveAt + 48 * 60;
  syncMailState(restored);
  const after = importGameBackup(exportGameBackup(restored));
  const reply = visibleInbox(after).find(m => m.replyToOutboxId === sent.id);
  assert.equal(reply.from, '모세');
  assert.equal(reply.courier, 'kuduni');
  assert.equal(reply.arriveAt - reply.sentAt, 120);
  assert.match(buildMailRequest(after, reply.id).prompt, /쿠두니/u);
  const html = bookPageFour(after, {mailUI: {selectedId: reply.id}});
  assert.match(html, /data-paper="canaan"/u);
  assert.match(html, /data-wax="kuduni"[^>]*aria-label="쿠두니 특급 봉인"/u);
  assert.doesNotMatch(html, /원새벽 특급/u);
  assert.equal(canUseExpress(after, '미리암').available, true);
  assert.equal(canUseExpress(after, '남라온').available, true);
});

test('쿠두니는 실제로 부친 날만 세며 보관 편지와 예전 특급 기록도 구별한다', () => {
  const s = makeState();
  for (const to of ['원새벽', '모세', '카인', '미리암']) meetNpc(s, to);
  const message = {toKind: 'fixed', express: true, text: '다음에 찾아갈 때 가져다 줄 물건이 있을까요? 답장 부탁합니다.'};
  s.place = 'tower5';
  const draft = composeMail(s, {...message, to: '미리암'}).entry;
  assert.equal(canUseExpress(s, '모세').available, true);
  s.place = 'tower0';
  const old = composeMail(s, {...message, to: '모세'}).entry;
  delete old.courier;
  assert.equal(canUseExpress(s).usedToday, true);
  assert.equal(canUseExpress(s, '카인').available, true);
  composeMail(s, {...message, to: '카인'});
  const coins = s.field.coins;
  assert.throws(() => dispatchDraftMail(s, draft.id), /쿠두니 특급 한도/u);
  assert.equal(s.field.coins, coins);
  assert.equal(draft.sentAt, null);
  assert.match(bookPageFour(s, {mailUI: {box: 'outbox', selectedId: draft.id}}), /data-act="mail-send-draft"[^>]*disabled[^>]*쿠두니 특급 한도/u);
  s.clock.elapsedMinutes += 1440;
  syncMailState(s);
  assert.equal(mailState(s).inbox.find(m => m.replyToOutboxId === old.id).courier, undefined);
  assert.equal(dispatchDraftMail(s, draft.id).courier, 'kuduni');
  assert.equal(canUseExpress(s, '모세').available, false);
  assert.equal(canUseExpress(s).available, true);
});

test('3b. draft deletion removes stored draft cleanly', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  s.place = 'tower5';
  const draft = composeMail(s, {to: '남라온', toKind: 'fixed', text: '지울 보관 편지 본문입니다. 스무 자 이상 길게 적어 둡니다.'}).entry;
  assert.equal(mailState(s).outbox.length, 1);
  assert.equal(deleteDraftMail(s, draft.id), true);
  assert.equal(mailState(s).outbox.length, 0);
});

test('4. trust tier greeting intervals, frequency setting, daily cap, and 3-unopened stop rule', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  s.encounter = null;
  s.scenePeople = []; // parted ways on day 0
  // Trust 20 (<=29) -> never sends greeting even after 30 days
  seedTrust(s, '남라온', 20);
  s.clock.elapsedMinutes = 30 * 24 * 60;
  syncMailState(s);
  assert.equal(mailState(s).inbox.filter(m => m.kind === 'greeting').length, 0);

  // Trust 35 -> sends greeting after 12 silent days
  seedTrust(s, '남라온', 35);
  syncMailState(s);
  assert.equal(mailState(s).inbox.filter(m => m.kind === 'greeting').length, 1);

  // Frequency '끔' stops new greetings
  updateMailSettings(s, {frequency: '끔'});
  meetNpc(s, '원새벽');
  seedAffinity(s, '원새벽', 95, {confirmed: '연인'});
  seedTrust(s, '원새벽', 95);
  s.clock.elapsedMinutes += 20 * 24 * 60;
  syncMailState(s);
  assert.equal(mailState(s).inbox.filter(m => m.from === '원새벽' && m.kind === 'greeting').length, 0);

  // Re-enable frequency '보통' and stack 3 unopened greetings -> 4th must be blocked until unsealed
  updateMailSettings(s, {frequency: '보통'});
  meetNpc(s, '사현서');
  meetNpc(s, '사현우');
  meetNpc(s, '백해든');
  seedTrust(s, '사현서', 95);
  seedTrust(s, '사현우', 95);
  seedTrust(s, '백해든', 95);
  for (let d = 1; d <= 5; d++) {
    s.clock.elapsedMinutes += 24 * 60;
    syncMailState(s);
  }
  const unopenedGreetings = mailState(s).inbox.filter(m => m.kind === 'greeting' && m.openedAt === null);
  assert.equal(unopenedGreetings.length, 3, 'stops at 3 unopened greetings');
});

test('5. reply open gives +2 affinity once per 7 days, enclosed gift settles taste reaction, apology repairs conflict, tower NPC changes reunion greeting', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  seedAffinity(s, '남라온', 40, {conflict: true});
  seedTrust(s, '남라온', 40);
  s.turn = 1; // advance past checkpoint turn 0 so reply open & gift log lines settle cleanly
  // Give a giftable item (남라온 loves 'sweet'/'craft')
  s.items['item.gift.wildflower'] = 2;
  const bagMap = new Map(fieldView(s).bag.map(i => [i.id, i]));
  const resolver = id => bagMap.get(id) || null;
  assert.equal(isGiftableMailItem(resolver('item.gift.wildflower')), true);
  assert.equal(isGiftableMailItem({id: 'item.quest.sample', category: '의뢰품'}), false);
  assert.equal(isGiftableMailItem({id: 'item.town.canaan-waymark', category: '기념품'}), false);

  const scoreBefore = characterAffinities(s).get('남라온').score;
  const sent = composeMail(s, {
    to: '남라온',
    toKind: 'fixed',
    text: '지난번에는 내가 너무 경솔했어. 미안한 마음에 작은 꽃을 함께 넣었어.',
    extras: {item: 'item.gift.wildflower', apology: true},
  }, resolver).entry;
  assert.equal(s.items['item.gift.wildflower'], 1, 'enclosed item deducted on send');

  // Deliver & wait for reply to arrive
  s.clock.elapsedMinutes = sent.arriveAt + 48 * 60;
  syncMailState(s, resolver);
  const giftLog = s.log.find(l => l.letter?.action === 'gift' && l.giftAction?.person === '남라온');
  assert.ok(giftLog, 'enclosed gift settled through giftAction on arrival');
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.ok(reply, 'reply arrived');

  // Open reply -> +2 affinity + apology repair + enclosed return gift received
  const beforeOpenScore = characterAffinities(s).get('남라온').score;
  openMailEntry(s, reply.id, buildFallbackLetter(s, reply));
  const afterOpenScore = characterAffinities(s).get('남라온').score;
  assert.ok(afterOpenScore > beforeOpenScore, `expected reply open + apology to raise affinity (${beforeOpenScore} -> ${afterOpenScore})`);
  assert.ok(afterOpenScore > scoreBefore);

  // Rewriting the same reply does NOT grant affinity a second time
  openMailEntry(s, reply.id, {...buildFallbackLetter(s, reply), source: 'model'}, {isRewrite: true});
  assert.equal(characterAffinities(s).get('남라온').score, afterOpenScore);

  // Tower special NPC ('울바'): no affinity change, reunion greeting updates after opening reply
  meetTowerNpc(s, 'NPC02', '울바', 12);
  const npcSent = composeMail(s, {to: '울바', toKind: 'special', text: '대피소에서 들른 주전자 생각이 나서 안부 편지를 보냅니다.'}).entry;
  s.clock.elapsedMinutes = npcSent.arriveAt + 72 * 60;
  syncMailState(s);
  const npcReply = visibleInbox(s).find(m => m.replyToOutboxId === npcSent.id);
  assert.ok(npcReply);
  assert.equal(towerNpcReunionMailGreeting(s, '울바'), null, 'reunion greeting only after reading reply');
  openMailEntry(s, npcReply.id, buildFallbackLetter(s, npcReply));
  assert.ok(towerNpcReunionMailGreeting(s, '울바'), 'reunion greeting active after opening reply');
  assert.equal(characterAffinities(s).get('울바'), undefined, 'tower special NPC has no affinity');
});

test('6. appointments follow trust/38F rules, show in 알아둔 일정, guarantee arrival, and leave penalty-free note if missed', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  seedTrust(s, '남라온', 35); // haunt: bellgate/redforge -> accepted at 30+; non-haunt needs 60+
  const days = eligibleAppointmentDays(s);
  assert.equal(days.length, 13, '2..14 days ahead');

  const apptDay = days[0].day;
  const sent = composeMail(s, {
    to: '남라온',
    toKind: 'fixed',
    text: '종문성에서 저녁에 잠깐 만나서 차 한 잔 마실 수 있을까?',
    extras: {appointment: {place: 'bellgate', day: apptDay, slot: '저녁'}},
  }).entry;

  s.clock.elapsedMinutes = sent.arriveAt + 24 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.equal(reply.appointment?.status, 'confirmed');
  openMailEntry(s, reply.id, buildFallbackLetter(s, reply));

  // Appears in 알아둔 일정
  const schedules = mailAppointmentSchedules(s);
  assert.equal(schedules.length, 1);
  assert.match(scheduleNotebook(s), /편지 약속/);
  assert.match(schedulePopupContents(s), /남라온/);

  // 38F cast (해원결) only gets tower38 as eligible appointment place
  const places38 = eligibleAppointmentPlaces(s, '해원결');
  assert.deepEqual(places38.map(p => p.id), ['tower38']);

  // Arrive on exact day + evening slot (19:00; day 0 starts at 08:00 so +11h) at bellgate -> guaranteed encounter!
  s.place = 'bellgate';
  s.scenePeople = [];
  s.clock.elapsedMinutes = apptDay * 24 * 60 + (19 - 8) * 60;
  syncMailState(s);
  const appt = mailState(s).appointments[0];
  assert.equal(appt.status, 'done');
  assert.ok(s.scenePeople.includes('남라온'));

  // Missed appointment leaves penalty-free note
  meetNpc(s, '원새벽');
  seedTrust(s, '원새벽', 70);
  const missDay = adventureDay(s.clock) + 3;
  const beforeMissScore = characterAffinities(s).get('원새벽').score;
  mailState(s).appointments.push({
    id: 'appt-miss-test',
    with: '원새벽',
    place: 'bellgate',
    day: missDay,
    slot: '아침',
    status: 'confirmed',
    mailId: null,
    createdAt: s.clock.elapsedMinutes,
    note: '',
  });
  s.clock.elapsedMinutes = (missDay + 1) * 24 * 60;
  syncMailState(s);
  const missed = mailState(s).appointments.find(a => a.id === 'appt-miss-test');
  assert.equal(missed.status, 'missed');
  assert.match(missed.note, /기다리다 간다/);
  assert.equal(characterAffinities(s).get('원새벽').score, beforeMissScore, 'zero affinity penalty on missed appointment');

  // NPC-proposed appointment response works without turns
  mailState(s).appointments.push({
    id: 'appt-prop-test',
    with: '원새벽',
    place: 'bellgate',
    day: adventureDay(s.clock) + 4,
    slot: '낮',
    status: 'proposed',
    mailId: null,
    createdAt: s.clock.elapsedMinutes,
    note: '',
  });
  const turnBefore = s.turn;
  respondToAppointment(s, 'appt-prop-test', true);
  assert.equal(mailState(s).appointments.find(a => a.id === 'appt-prop-test').status, 'confirmed');
  assert.equal(s.turn, turnBefore, 'appointment reply costs zero turns');
});

test('7. buildMailRequest enforces strict knowledge boundaries, context budget, useGuide default false, and scene prompt integration', () => {
  const s = makeState({meeting: '남라온', travelTogether: false, coins: 98765});
  s.player.sheet.secret = '절대비밀_숨겨둔_정체_XYZ';
  s.player.sheet.notes = '개인메모_절대노출금지_ABC';
  s.items['item.secret.bag.token'] = 7;
  meetNpc(s, '사현서');
  seedAffinity(s, '사현서', 88);
  // Solo offscreen action where 남라온 was not present
  s.log.push({
    id: crypto.randomUUID(),
    role: 'player',
    place: 'redforge',
    turn: s.turn + 1,
    text: '혼자 몰래 숨겨둔 금화를 세어 보았다_SOLO_ACT',
  });

  const sent = composeMail(s, {to: '남라온', toKind: 'fixed', text: '요즘 잘 지내고 있는지 궁금해서 편지 보냈어.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);

  const req = buildMailRequest(s, reply.id);
  assert.equal(req.useGuide, false, 'useGuide defaults to false');
  assert.equal(req.system, LETTER_SYSTEM_PROMPT);
  assert.ok(!req.prompt.includes('절대비밀_숨겨둔_정체_XYZ'), 'player sheet secret excluded');
  assert.ok(!req.prompt.includes('개인메모_절대노출금지_ABC'), 'player sheet memo excluded');
  assert.ok(!req.prompt.includes('98765'), 'player coins excluded');
  assert.ok(!req.prompt.includes('item.secret.bag.token'), 'bag items excluded');
  assert.ok(!req.prompt.includes('SOLO_ACT'), 'solo actions excluded');
  assert.ok(!req.prompt.includes('사현서'), 'other NPC affinity excluded');
  assert.ok(req.prompt.length <= 5000, `mail prompt within budget (${req.prompt.length} chars)`);

  // Tower special NPC receives zero outdoor town news
  meetTowerNpc(s, 'NPC02', '울바', 12);
  s.tower.clearedFloors = [10, 120]; // ulba ranges: 11..190 -> knows in-range tower boss only, zero outdoor news
  const heardTower = buildHeardNews(s, {from: '울바', fromKind: 'special'});
  assert.ok(heardTower.every(line => !line.includes('고향') && !line.includes('종루 소식')));

  // Opening letter feeds scene prompt mail summary + instruction line
  openMailEntry(s, reply.id, buildFallbackLetter(s, reply));
  s.encounter = '남라온';
  const summary = mailSceneSummary(s);
  assert.ok(summary && summary.includes('남라온'));
  advanceScene(s, {kind: 'act', expectedTurn: s.turn, text: '남라온에게 인사를 건넨다.'}, true);
  const sceneReq = buildSceneRequest(s, s.pendingReply.id);
  assert.match(sceneReq.system, /mail의 요지는 인물이 이미 아는 일이다\. 편지를 새로 보냈다거나 받았다고 지어내지 않는다\./);
  assert.ok(sceneReq.prompt.includes('남라온의 편지 요지'));
});

test('8. turn rewind restores inbox/outbox/appointments while preserving field.mail.bodies to avoid re-billing', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  const sent = composeMail(s, {to: '남라온', toKind: 'fixed', text: '되감기 후에도 편지 본문이 남는지 테스트합니다.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.equal(reply.openedAt, null);

  // Advance turn 1 and capture checkpoint before opening
  const beforeT1 = captureTurnDomain(s);
  s.turn += 1;
  s.log.push({id: crypto.randomUUID(), role: 'player', place: s.place, turn: s.turn, text: '잠시 주변을 본다.'});
  s.log.push({id: crypto.randomUUID(), role: 'gm', place: s.place, turn: s.turn, text: '조용한 오후다.'});
  const parsed = validateLetterResponse(validModelLetterJson('남라온'), {senderName: '남라온'}).letter;
  openMailEntry(s, reply.id, {...parsed, source: 'model', provider: 'openai', model: 'gpt-test'});
  recordTurnCheckpoint(s, beforeT1, s.turn);

  assert.notEqual(mailState(s).inbox.find(m => m.id === reply.id).openedAt, null);
  assert.ok(cachedMailBody(s, reply.id));

  // Rewind turn 1 -> inbox entry returns to sealed (openedAt = null), BUT bodies[reply.id] survives!
  const target = turnRewindTarget(s, s.turn);
  rewindToBeforeTurn(s, target);
  const afterRewind = mailState(s).inbox.find(m => m.id === reply.id);
  assert.equal(afterRewind.openedAt, null, 'envelope re-sealed on rewind');
  const surviving = cachedMailBody(s, reply.id);
  assert.ok(surviving && surviving.source === 'model', 'cached model body preserved across rewind');
  assert.equal(surviving.signature, '남라온');
});

test('9. letter schema validation + server /api/game-model/letter & local-model-store respect useGuide, LETTER_MAX_OUTPUT, and dedicated letter model', async t => {
  // Schema validator checks
  const okCheck = validateLetterResponse(validModelLetterJson('남라온'), {senderName: '남라온'});
  assert.equal(okCheck.ok, true);
  assert.equal(validateLetterResponse('{"version":1,"greeting":"안녕","paragraphs":["짧음"],"closing":"끝","signature":"남라온","postscript":"","gist":"요지"}', {senderName: '남라온'}).ok, false, 'too short rejected');
  assert.equal(validateLetterResponse(validModelLetterJson('다른사람'), {senderName: '남라온'}).ok, false, 'wrong signature rejected');
  assert.equal(validateLetterResponse(validModelLetterJson('남라온', {extraKey: 1}), {senderName: '남라온'}).ok, false, 'extra key rejected');

  // Server route test: active scene model is openai/gpt-scene, dedicated letter model is anthropic/claude-letter
  const DB = createTestD1();
  t.after(() => DB.raw.close());
  const env = {DB, TOWER_KEY_ENCRYPTION: Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const user = 'mail-fixture-user';
  const origin = 'https://tower.example';
  const headers = {'oai-authenticated-user-id': user, Origin: origin, 'Content-Type': 'application/json'};

  await saveSettings(env, user, {provider: 'anthropic', model: 'claude-letter', key: 'anth-secret-key'});
  await saveSettings(env, user, {provider: 'openai', model: 'gpt-scene', key: 'oai-secret-key'});
  const putGuide = await signedRequest(new Request(origin + '/api/game-model/instructions', {
    method: 'PUT',
    headers,
    body: JSON.stringify({text: 'PERSONAL_RP_GUIDE_MARKER'}),
  }), user);
  assert.equal((await rawWorker.fetch(putGuide, {...env, TOWER_AUTH_SECRET: AUTH_SECRET})).status, 200);

  const captured = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const body = JSON.parse(init.body);
    captured.push({url: String(url), headers: init.headers, body});
    const text = validModelLetterJson('남라온');
    if (body.stream) {
      const sse = String(url).includes('anthropic')
        ? `data: ${JSON.stringify({type: 'content_block_delta', delta: {type: 'text_delta', text}})}\n\ndata: ${JSON.stringify({type: 'message_delta', delta: {stop_reason: 'end_turn'}})}\n\n`
        : `data: ${JSON.stringify({choices: [{delta: {content: text}, finish_reason: null}]})}\n\ndata: ${JSON.stringify({choices: [{delta: {}, finish_reason: 'stop'}]})}\n\ndata: [DONE]\n\n`;
      return new Response(sse, {status: 200, headers: {'Content-Type': 'text/event-stream'}});
    }
    if (String(url).includes('anthropic')) {
      return new Response(JSON.stringify({content: [{type: 'text', text}], stop_reason: 'end_turn'}), {status: 200, headers: {'Content-Type': 'application/json'}});
    }
    return new Response(JSON.stringify({choices: [{message: {content: text}, finish_reason: 'stop'}]}), {status: 200, headers: {'Content-Type': 'application/json'}});
  });

  // Request 1: useGuide false + dedicated anthropic/claude-letter
  const req1 = await signedRequest(new Request(origin + '/api/game-model/letter', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      system: LETTER_SYSTEM_PROMPT,
      prompt: '{"test":1}',
      useGuide: false,
      targetProvider: 'anthropic',
      targetModel: 'claude-letter',
    }),
  }), user);
  const res1 = await rawWorker.fetch(req1, {...env, TOWER_AUTH_SECRET: AUTH_SECRET});
  assert.equal(res1.status, 200);
  const data1 = await res1.json();
  assert.equal(data1.provider, 'anthropic');
  assert.equal(data1.model, 'claude-letter');
  assert.equal(captured[0].body.max_tokens, LETTER_MAX_OUTPUT);
  assert.ok(!String(captured[0].body.system).includes('PERSONAL_RP_GUIDE_MARKER'), 'useGuide: false omits personal guide');

  // Request 2: useGuide true + scene default openai/gpt-scene
  const req2 = await signedRequest(new Request(origin + '/api/game-model/letter', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      system: LETTER_SYSTEM_PROMPT,
      prompt: '{"test":2}',
      useGuide: true,
    }),
  }), user);
  const res2 = await rawWorker.fetch(req2, {...env, TOWER_AUTH_SECRET: AUTH_SECRET});
  assert.equal(res2.status, 200);
  const data2 = await res2.json();
  assert.equal(data2.provider, 'openai');
  assert.equal(data2.model, 'gpt-scene');
  assert.equal(captured[1].body.max_completion_tokens, LETTER_MAX_OUTPUT);
  assert.ok(String(captured[1].body.messages[0].content).includes('PERSONAL_RP_GUIDE_MARKER'), 'useGuide: true prepends personal guide');

  // Local browser direct store mirrors useGuide + dedicated targetProvider/targetModel
  const mem = new Map();
  const storage = {getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k)};
  const local = createLocalModelClient({storage, fetch: (...args) => globalThis.fetch(...args)});
  await local.saveSettings({provider: 'anthropic', model: 'claude-local-letter', key: 'local-anth-key'});
  await local.saveSettings({provider: 'openai', model: 'gpt-local-scene', key: 'local-oai-key'});
  await local.saveInstructions('LOCAL_GUIDE_MARKER');

  const localRes = await local.letter({
    system: LETTER_SYSTEM_PROMPT,
    prompt: '{"local":1}',
    useGuide: false,
    targetProvider: 'anthropic',
    targetModel: 'claude-local-letter',
  });
  assert.equal(localRes.provider, 'anthropic');
  assert.equal(localRes.model, 'claude-local-letter');
  assert.equal(captured[2].body.max_tokens, LETTER_MAX_OUTPUT);
  assert.ok(!String(captured[2].body.system).includes('LOCAL_GUIDE_MARKER'));
});

test('10. UI renders IV 편지함 without exposing model names, keeps III 인연 untouched, puts 서신 받을 모델 in settings, supports backup/journal/intent', () => renewal(() => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  const sent = composeMail(s, {to: '남라온', toKind: 'fixed', text: '일지 검색과 백업 테스트를 위한 편지 본문입니다.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 36 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);

  // Envelope UI: no model names shown anywhere in mailbox
  const envHtml = bookPageFour(s, {modelReady: true});
  assert.match(envHtml, /뜯어 읽기/);
  assert.match(envHtml, /기본 서술로 읽기/);
  assert.doesNotMatch(envHtml, /gpt-|claude-|gemini-|openai|anthropic/i, 'never display model names in envelope view');

  // Opened letter UI: still no model names even when body stores provider/model metadata
  const parsed = validateLetterResponse(validModelLetterJson('남라온'), {senderName: '남라온'}).letter;
  openMailEntry(s, reply.id, {...parsed, source: 'model', provider: 'anthropic', model: 'claude-sonnet-4-6'});
  const openedHtml = bookPageFour(s, {modelReady: true});
  assert.match(openedHtml, /보관 원고/);
  assert.doesNotMatch(openedHtml, /claude-sonnet|anthropic|openai|gpt-|gemini-/i, 'never display model names in opened letter view');

  // Climber Book III 인연 · 기록 must NOT contain any letter/mail buttons
  const bookHtml = renderClimberBook(s, 'quest', {modelReady: true});
  const pageThree = bookHtml.match(/cb-page-quest"[^>]*data-sb-page="quest">([\s\S]*?)<div role="tabpanel"[^>]*data-sb-page="mail"/)[1];
  assert.doesNotMatch(pageThree, /data-act="mail-|편지 쓰기/, 'III 인연 · 기록 untouched');

  // Game Settings exposes dedicated 서신 받을 모델 selector
  const settingsHtml = gameSettingsView({
    state: s,
    activeTab: 'ai',
    modelStatus: {
      phase: 'ready',
      provider: 'openai',
      model: 'gpt-5',
      configuredProviders: ['openai', 'anthropic'],
      registeredModels: [{provider: 'openai', model: 'gpt-5'}, {provider: 'anthropic', model: 'claude-sonnet-4-6'}],
    },
  });
  assert.match(settingsHtml, /서신 받을 모델/);
  assert.match(settingsHtml, /data-mail-setting="letterModel"/);
  assert.match(settingsHtml, /장면 모델과 같게/);
  assert.match(settingsHtml, /claude-sonnet-4-6/);
  assert.match(settingsHtml, /기본 서술 \(모델 사용 안 함\)/);

  // Backup export/import preserves field.mail + bodies
  const exported = exportGameBackup(s);
  const imported = importGameBackup(exported);
  assert.equal(imported.field.mail.inbox.length, s.field.mail.inbox.length);
  assert.equal(imported.field.mail.bodies[reply.id].signature, '남라온');
  assert.equal(imported.field.mail.bodies[reply.id].source, 'model');

  // Journal search finds opened received letters and sent outbox letters
  assert.ok(searchMailForJournal(s, '화덕').some(r => r.direction === '받은 편지'));
  assert.ok(searchMailForJournal(s, '백업 테스트').some(r => r.direction === '보낸 편지'));
  const jHtml = journalView({state: s, places: [], companion: null, search: {query: '화덕'}});
  assert.match(jHtml, /편지함 기록/);

  // Free-text intent detection
  const intent = detectWriteMailIntent(s, '남라온에게 편지를 쓴다');
  assert.ok(intent && intent.recipient === '남라온');
}));

test('11. tower special NPCs render silhouette bust portraits in compose card, inbox list, and envelope stamp', () => {
  const s = makeState({meeting: '남라온', travelTogether: false});
  meetTowerNpc(s, 'NPC02', '울바', 12);

  const composeHtml = bookPageFour(s, {mailUI: {mode: 'compose', compose: {group: 'special', to: '울바'}}});
  assert.match(composeHtml, /cb-recip-card-face[^]*?assets\/portraits\/s\/npc-r02\.webp/);

  const sent = composeMail(s, {to: '울바', toKind: 'special', text: '대피소에서 마신 따뜻한 차가 아직도 기억에 남습니다.'}).entry;
  s.clock.elapsedMinutes = sent.arriveAt + 72 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.ok(reply);

  const envHtml = bookPageFour(s, {mailUI: {box: 'inbox', mode: 'read', selectedId: reply.id}});
  assert.match(envHtml, /cb-mail-avatar[^]*?assets\/portraits\/s\/npc-r02\.webp/);
  assert.match(envHtml, /cb-env-stamp-face[^]*?assets\/portraits\/m\/npc-r02\.webp/);
});

test('12. appointment dates stay exact across dailyClockCorrections, manual calendar edits, and legacy saves', () => renewal(() => {
  // (a) Accumulated dailyClockCorrections (+2 days in old dayIndex * 1440 math): 12월 31일 must NOT shift to 1월 2일
  const s = makeState({meeting: '남라온', travelTogether: false});
  seedTrust(s, '남라온', 40);
  s.clock = {startDate: '2026-12-12', elapsedMinutes: 16 * 24 * 60 + 17 * 60}; // 2026-12-29 01:00
  correctWorldClock(s, {date: '2026-12-28', time: '23:00'});
  s.clock.elapsedMinutes += 120; // 2026-12-29 01:00
  correctWorldClock(s, {date: '2026-12-29', time: '23:00'});

  const days = eligibleAppointmentDays(s);
  const dec31 = days.find(d => d.shortLabel === '12월 31일');
  assert.ok(dec31, '12월 31일 is selectable');

  const sent = composeMail(s, {
    to: '남라온',
    toKind: 'fixed',
    text: '12월 31일 저녁 종문성에서 잠깐 만나서 차 한 잔 어때?',
    extras: {appointment: {place: 'bellgate', day: dec31.day, slot: '저녁'}},
  }).entry;
  assert.equal(sent.extras.appointment.calendarDay, dec31.calendarDay);

  const outHtml = bookPageFour(s, {mailUI: {box: 'outbox', mode: 'read', selectedId: sent.id}});
  assert.match(outHtml, /12월 31일 저녁 · 종문성/);
  assert.doesNotMatch(outHtml, /1월 2일/);

  // Deliver and receive reply on Dec 30
  s.clock.elapsedMinutes = sent.arriveAt + 12 * 60;
  syncMailState(s);
  const reply = visibleInbox(s).find(m => m.replyToOutboxId === sent.id);
  assert.ok(reply);
  assert.equal(reply.appointment?.status, 'confirmed');
  assert.ok(reply.must.some(line => line.includes('12월 31일')), `reply.must uses 12월 31일: ${reply.must.join(' | ')}`);
  const req = buildMailRequest(s, reply.id);
  assert.match(req.context.appointment, /^12월 31일 저녁 · 종문성 \(확정\)$/);

  openMailEntry(s, reply.id, buildFallbackLetter(s, reply));
  const inboxHtml = bookPageFour(s, {mailUI: {box: 'inbox', mode: 'read', selectedId: reply.id}});
  assert.match(inboxHtml, /약속 · 12월 31일 저녁 · 종문성/);
  assert.doesNotMatch(inboxHtml, /1월 2일/);
  const scheds = mailAppointmentSchedules(s);
  assert.equal(scheds[0].dayLabel, '12월 31일');
  assert.equal(scheds[0].dayOffset, 1);

  // Backup round-trip keeps calendarDay valid
  const imported = importGameBackup(exportGameBackup(s));
  assert.equal(imported.field.mail.appointments[0].calendarDay, dec31.calendarDay);

  // Legacy appointment without calendarDay + stale must date still formats and rewrites as 12월 31일
  const legacyState = structuredClone(s);
  const legacyReply = mailState(legacyState).inbox.find(m => m.id === reply.id);
  delete legacyReply.appointment.calendarDay;
  legacyReply.must = ['1월 2일 저녁 종문성에서 만나자는 약속을 수락했다'];
  const legacyReq = buildMailRequest(legacyState, legacyReply.id);
  assert.match(legacyReq.context.appointment, /^12월 31일 저녁 · 종문성 \(확정\)$/);
  assert.ok(legacyReq.context.must.includes('12월 31일 저녁 종문성에서 만나자는 약속을 수락했다'));

  // (b) Manual calendar date jump AFTER sending keeps the confirmed appointment pinned to 12월 31일
  const s2 = makeState({meeting: '남라온', travelTogether: false});
  seedTrust(s2, '남라온', 40);
  s2.clock = {startDate: '2026-12-12', elapsedMinutes: 17 * 24 * 60}; // 2026-12-29 08:00
  const dec31b = eligibleAppointmentDays(s2).find(d => d.shortLabel === '12월 31일');
  const sent2 = composeMail(s2, {
    to: '남라온',
    toKind: 'fixed',
    text: '연말 저녁에 종문성에서 만나서 한 해 이야기를 나누고 싶어.',
    extras: {appointment: {place: 'bellgate', day: dec31b.day, slot: '저녁'}},
  }).entry;
  // Wait for reply first, then jump calendar forward to 12월 31일 18:00
  s2.clock.elapsedMinutes = sent2.arriveAt + 12 * 60;
  syncMailState(s2);
  const reply2 = visibleInbox(s2).find(m => m.replyToOutboxId === sent2.id);
  openMailEntry(s2, reply2.id, buildFallbackLetter(s2, reply2));

  correctWorldClock(s2, {date: '2026-12-31', time: '18:00'});
  const scheds2 = mailAppointmentSchedules(s2);
  assert.equal(scheds2[0].dayLabel, '12월 31일');
  assert.equal(scheds2[0].dayOffset, 0);
  assert.equal(scheds2[0].open, true);

  s2.place = 'bellgate';
  s2.scenePeople = [];
  syncMailState(s2);
  assert.equal(mailState(s2).appointments[0].status, 'done');
  assert.ok(s2.scenePeople.includes('남라온'));

  // (c) Negative calendarDay (world date edited before startDate) stays valid and formats cleanly
  const s3 = makeState({meeting: '남라온', travelTogether: false});
  seedTrust(s3, '남라온', 40);
  correctWorldClock(s3, {date: '2024-02-28', time: '10:00'});
  const mar1 = eligibleAppointmentDays(s3).find(d => d.shortLabel === '3월 1일');
  assert.ok(mar1 && mar1.calendarDay < 0);
  const sent3 = composeMail(s3, {
    to: '남라온',
    toKind: 'fixed',
    text: '3월 1일 저녁에 종문성에서 잠깐 볼 수 있을까? 기다릴게.',
    extras: {appointment: {place: 'bellgate', day: mar1.day, slot: '저녁'}},
  }).entry;
  s3.clock.elapsedMinutes = sent3.arriveAt + 12 * 60;
  syncMailState(s3);
  const reply3 = visibleInbox(s3).find(m => m.replyToOutboxId === sent3.id);
  openMailEntry(s3, reply3.id, buildFallbackLetter(s3, reply3));
  assert.equal(mailAppointmentSchedules(s3)[0].dayLabel, '3월 1일');
  assert.equal(importGameBackup(exportGameBackup(s3)).field.mail.appointments[0].calendarDay, mar1.calendarDay);
}));

test('21. 편지함 받은·보낸 편지 최신순 정렬과 필터·검색·선택 편지 동기화가 정확히 동작한다', () => {
  const s = makeState({place: 'bellgate', meeting: '사현서', travelTogether: false});
  const mail = mailState(s);
  const DAY = 24 * 60;
  s.clock.elapsedMinutes = 20 * DAY;

  // 일부러 도착 시각(arriveAt)이 뒤섞인 삽입 순서로 편지를 배치한다(미래 예약 답장이 먼저 unshift된 상황 재현)
  mail.inbox = [
    {
      id: 'm-day12-greeting', kind: 'greeting', from: '남라온', fromKind: 'fixed', fromPlace: '종문성',
      cause: 'greeting:1', sentAt: 12 * DAY, arriveAt: 12 * DAY + 60, must: [], enclosed: null, appointment: null,
      openedAt: 12 * DAY + 120, envelopeDesc: '안부 봉투', tone: '편함',
    },
    {
      id: 'm-day14-random', kind: 'random', from: '0층 구내 식당', fromKind: 'random', fromPlace: '0층 문턱도시',
      cause: 'random:1', sentAt: 14 * DAY, arriveAt: 14 * DAY + 180, must: [], enclosed: null, appointment: null,
      openedAt: null, envelopeDesc: '전단 봉투', tone: '친근', cat: 'flyer', subject: '오늘의 국밥 특가 전단',
    },
    {
      id: 'm-day15-notice', kind: 'notice', from: '종루은행', fromKind: 'institution', fromPlace: '종문성',
      cause: 'inst:bank:1', instId: 'bank', sentAt: 15 * DAY, arriveAt: 15 * DAY + 300, must: [], enclosed: null, appointment: null,
      openedAt: null, envelopeDesc: '은행 통지', tone: '공문',
      formal: {sender: '종루은행', recipient: '등반자 여울', subject: '예금 이자 500동 입금 안내', date: '4월 16일'},
    },
    {
      id: 'm-day15-reply', kind: 'reply', from: '사현서', fromKind: 'fixed', fromPlace: '돛나루',
      cause: 'reply:1', sentAt: 15 * DAY + 60, arriveAt: 15 * DAY + 300, must: [], enclosed: null, appointment: null,
      openedAt: 15 * DAY + 360, envelopeDesc: '답장 봉투', tone: '친밀', kept: true,
    },
  ];
  mail.bodies['m-day15-reply'] = {
    greeting: '여울에게,', paragraphs: ['돛나루 등대 아래에서 보낸 은빛 오르골 잘 들었어.'], closing: '곧 보자.',
    signature: '사현서', postscript: '', gist: '은빛 오르골 답장', source: 'model', provider: 'test', model: 'test', writtenAt: 15 * DAY + 360,
  };
  mail.bodies['m-day12-greeting'] = {
    greeting: '안녕,', paragraphs: ['비밀 암호문은 아직 안 읽은 편지에선 검색되면 안 된다.'], closing: '그럼.',
    signature: '남라온', postscript: '', gist: '종문성 안부', source: 'model', provider: 'test', model: 'test', writtenAt: 12 * DAY + 120,
  };
  // 안 뜯은 편지 본문(통지 원고)이 있어도 안 뜯은 상태에서는 본문 스포일러 검색 제외, formal.subject만 검색 가능 확인
  mail.bodies['m-day15-notice'] = {
    greeting: '등반자 귀하,', paragraphs: ['숨겨진내부본문키워드'], closing: '', signature: '종루은행', postscript: '',
    gist: '예금 이자 입금', source: 'template', provider: '', model: '', writtenAt: 15 * DAY,
  };

  // 1) visibleInbox와 편지함 목록이 [인물·기관 편지(도착 최신순) → 잡우편(도착 최신순)]으로 정렬됨
  //    (같은 도착 시각이면 발송 시각 최신순, 도착일 15일이 삽입 순서와 무관하게 12일보다 위에 배치)
  mail.inbox.push({
    id: 'm-day16-random-kept', kind: 'random', from: '구름닻 우체국', fromKind: 'random', fromPlace: '구름닻',
    cause: 'random:2', sentAt: 16 * DAY, arriveAt: 16 * DAY + 90, must: [], enclosed: null, appointment: null,
    openedAt: 16 * DAY + 120, envelopeDesc: '엽서 봉투', tone: '친근', cat: 'postcard', subject: '구름닻 비둘기 엽서', kept: true,
  });
  assert.deepEqual(
    visibleInbox(s).map(m => m.id),
    ['m-day15-reply', 'm-day15-notice', 'm-day12-greeting', 'm-day16-random-kept', 'm-day14-random'],
    '인물·기관 편지 최신 도착순 → 잡우편 최신 도착순 정렬 확인'
  );
  const allHtml = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'all', mode: 'read'}});
  const rowIds = [...allHtml.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]);
  assert.deepEqual(rowIds, ['m-day15-reply', 'm-day15-notice', 'm-day12-greeting', 'm-day16-random-kept', 'm-day14-random']);

  // 간직함 필터에서는 갈래(잡우편 여부)와 무관하게 순수 최신 도착순으로 정렬됨
  const keptHtml = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'kept', mode: 'read'}});
  const keptRowIds = [...keptHtml.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]);
  assert.deepEqual(keptRowIds, ['m-day16-random-kept', 'm-day15-reply'], '간직함은 잡우편 여부와 무관하게 최신 도착순');
  assert.match(keptHtml, /간직함 2/u);

  // 2) 필터 변경 시 selectedId가 필터 밖의 이전 편지에 머무르지 않고 필터 첫 편지로 동기화됨
  const instHtml = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'institution', mode: 'read', selectedId: 'm-day15-reply'}});
  const instRowIds = [...instHtml.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]);
  assert.deepEqual(instRowIds, ['m-day15-notice']);
  assert.match(instHtml, /cb-mail-row[^>]*is-selected[^>]*data-id="m-day15-notice"/u);
  assert.doesNotMatch(instHtml, /은빛 오르골 잘 들었어/u, '필터 밖 이전 편지가 오른쪽 스테이지에 남지 않는다');

  // 2-b) 「안 뜯음」 필터에서 방금 뜯은 편지(unsealedRibbonId)는 읽는 도중 다른 편지로 튕기지 않고 유지됨
  const justOpenedHtml = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'unread', mode: 'read', selectedId: 'm-day15-reply', unsealedRibbonId: 'm-day15-reply'}});
  assert.match(justOpenedHtml, /은빛 오르골 잘 들었어/u, '안 뜯음 필터에서 방금 뜯은 편지가 화면에 유지된다');

  // 3) 필터 결과가 0건일 때 다른 편지로 폴백하지 않고 빈 상태 안내를 표시함
  const emptyFilterHtml = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'resident', mode: 'read', selectedId: 'm-day15-reply'}});
  assert.match(emptyFilterHtml, /현재 조건에 맞는 편지가 없다/u);
  assert.doesNotMatch(emptyFilterHtml, /은빛 오르골 잘 들었어/u);

  // 4) 확장 검색: 기관 공문 제목(formal.subject), 뜯은 편지 본문/요지, 잡우편 갈래명 검색 지원 + 안 뜯은 편지 본문 스포일러 방지
  const byFormal = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'all', search: '예금 이자', mode: 'read'}});
  assert.deepEqual([...byFormal.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]), ['m-day15-notice']);
  const byOpenedBody = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'all', search: '은빛 오르골', mode: 'read'}});
  assert.deepEqual([...byOpenedBody.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]), ['m-day15-reply']);
  const byUnreadSpoiler = bookPageFour(s, {mailUI: {box: 'inbox', filter: 'all', search: '숨겨진내부본문키워드', mode: 'read'}});
  assert.deepEqual([...byUnreadSpoiler.matchAll(/data-act="mail-select" data-box="inbox" data-id="([^"]+)"/gu)].map(m => m[1]), []);

  // 5) 보낸 편지함: 보관 초안 우선 + 최신 발송순 정렬 + 검색 지원 + 도착한 답장 보기 필터 해제 속성
  mail.inbox.find(m => m.id === 'm-day15-reply').replyToOutboxId = 'o-old';
  mail.outbox = [
    {id: 'o-old', to: '남라온', toKind: 'fixed', fromPlace: 'bellgate', text: '옛날에 보낸 안부', sentAt: 10 * DAY, arriveAt: 11 * DAY, status: 'replied', express: false, fee: 10},
    {id: 'o-new', to: '사현서', toKind: 'fixed', fromPlace: 'bellgate', text: '방금 보낸 오르골 편지', sentAt: 18 * DAY, arriveAt: 19 * DAY, status: 'transit', express: false, fee: 10},
    {id: 'o-draft', to: '해원결', toKind: 'fixed', fromPlace: 'tower1', text: '탑에서 써 둔 초안', sentAt: null, arriveAt: null, status: 'draft', express: false, fee: 0},
  ];
  const outHtml = bookPageFour(s, {mailUI: {box: 'outbox', mode: 'read'}});
  assert.deepEqual(
    [...outHtml.matchAll(/data-act="mail-select" data-box="outbox" data-id="([^"]+)"/gu)].map(m => m[1]),
    ['o-draft', 'o-new', 'o-old'],
    '보낸 편지함은 보관 초안 → 최신 발송순으로 정렬'
  );
  const outRepliedHtml = bookPageFour(s, {mailUI: {box: 'outbox', mode: 'read', selectedId: 'o-old'}});
  assert.match(outRepliedHtml, /data-act="mail-select" data-box="inbox" data-id="m-day15-reply" data-clear-filter="1"/u);
  const outSearchHtml = bookPageFour(s, {mailUI: {box: 'outbox', search: '오르골', mode: 'read', selectedId: 'o-old'}});
  assert.deepEqual([...outSearchHtml.matchAll(/data-act="mail-select" data-box="outbox" data-id="([^"]+)"/gu)].map(m => m[1]), ['o-new']);
  assert.match(outSearchHtml, /방금 보낸 오르골 편지/u);
});
