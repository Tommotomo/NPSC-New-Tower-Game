// 등반자 수첩 Ⅴ 편지함: 받은 편지 · 보낸 편지 · 새 편지 쓰기 · 약속 · 우편 거점 현황.
// 편지함 화면에는 서신 모델 이름을 노출하지 않는다(서신 받을 모델은 게임 설정에서 따로 지정).
import {dsIcon, escapeHTML as h} from './shared.js';
import {handwritingAttr} from './handwriting-map.js';
import {relationshipMetric} from './affinity.js';
import {formatCoinPhrase, formatCompactMoney, renderMoney} from './money.js';
import {npcPortrait} from './tactical-intel.js';
import {BRAND_MARK_SVG} from './brand-mark.js';
import {diaryStampUrl} from './residence-art.js';
import {stationeryPicker, stationeryPrint, stationerySurface} from './mail-stationery.js';
import {placeById} from '../game/data.js';
import {isOverseasPlace} from '../game/continents-data.js';
import {towerNpcs} from '../game/tower-npc-data.js';
import {characterAffinities} from '../game/affinity.js';
import {isRomanticStage} from '../game/affinity-perks.js';
import {fieldView} from '../game/field-kit.js';
import {adventureDay, calendarDayIndex, worldTime} from '../game/world-clock.js';
import {combatEngaged} from '../game/combat-rules.js';
import {
  appointmentCalendarDay,
  canUseExpress,
  expressLabel,
  kuduniDescription,
  computeDelivery,
  eligibleAppointmentDays,
  eligibleAppointmentPlaces,
  eligibleMailRecipients,
  formatAppointmentDay,
  isGiftableMailItem,
  mailStationeryId,
  mailState,
  postalContext,
  sentCountToday,
  visibleInbox,
  waitingAtGuildCount,
} from '../game/mail.js';
import {CANAAN_CAST, MAIL_LIMITS, MAIL_SLOTS} from '../game/mail-data.js';
import {characterCount} from '../game/model-limits.js';
import {RANDOM_MAIL_BY_ID, RANDOM_MAIL_CATEGORIES, RANDOM_MAIL_REACTIONS} from '../game/random-mail-data.js';
import {activeMailCoupons, randomMailReactions} from '../game/random-mail.js';
import {ARROW} from './climber-book.js';
import {formatTelemetryElapsed} from './reply-controls.js';

const KIND_LABELS = Object.freeze({
  reply: '답장',
  greeting: '안부',
  event: '계기',
  resident: '주민',
  institution_letter: '서한',
  notice: '통지',
  random: '잡우편',
});

const OUTBOX_STATUS = Object.freeze({
  draft: '부칠 편지 · 보관 중',
  transit: '배달 중',
  delivered: '도착 · 답장 대기',
  replied: '답장 도착',
  returned: '받지 않음 · 반송',
});

function outboxStatus(letter) {
  if (letter.status === 'returned') return OUTBOX_STATUS.returned;
  if (letter.noReply && letter.status === 'delivered') return letter.handDelivered ? '직접 전달 · 답장 금지' : '도착 · 답장 금지';
  if (letter.handDelivered && letter.status === 'delivered') return '직접 전달 · 답장 대기';
  return (OUTBOX_STATUS[letter.status] || letter.status) + (letter.noReply ? ' · 답장 금지' : '');
}

function handCost(fee) {
  return fee ? '고급 편지지 ' + formatCoinPhrase(fee) : '무료';
}

function formatShortDate(state, elapsed) {
  if (!state?.clock || !Number.isFinite(elapsed)) return '';
  const wt = worldTime({...state, clock: {...state.clock, elapsedMinutes: elapsed}});
  return `${wt.month}월 ${wt.dayOfMonth}일`;
}

function formatDateTime(state, elapsed) {
  if (!state?.clock || !Number.isFinite(elapsed)) return '';
  const wt = worldTime({...state, clock: {...state.clock, elapsedMinutes: elapsed}});
  return `${wt.month}월 ${wt.dayOfMonth}일 ${wt.time}`;
}

function senderAvatar(name, kind, cls = 'cb-mail-avatar', state = null, size = 's') {
  if (kind === 'fixed' || kind === 'special') {
    return `<span class="${cls}">${npcPortrait(name, state, {size})}</span>`;
  }
  const sealCls = 'is-seal';
  const char = String(name || '편').replace(/^0층\s*/u, '')[0] || '편';
  return `<span class="${cls} ${sealCls}">${h(char)}</span>`;
}

function defaultMailUI() {
  return {
    box: 'inbox',
    filter: 'all',
    search: '',
    mode: 'read',
    selectedId: null,
    busyMailId: null,
    busyStage: null,
    busyStartedAt: 0,
    busyTokens: 0,
    busyCanCancel: false,
    mailError: null,
    compose: {
      group: 'fixed',
      to: '',
      replyTo: null,
      text: '',
      useItem: false,
      item: '',
      useAppt: false,
      apptPlace: '',
      apptDay: 0,
      apptSlot: '저녁',
      useApology: false,
      express: false,
    },
  };
}

function normalizeSearch(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().trim();
}

function inboxKindLabel(m) {
  return m.kind === 'random'
    ? randomKindLabel(m)
    : m.fromKind === 'special' && m.kind === 'reply'
      ? '탑 안 답장'
      : (KIND_LABELS[m.kind] || '편지');
}

function filteredInbox(state, mail, ui, inboxAll = visibleInbox(state)) {
  const q = normalizeSearch(ui.search);
  const list = inboxAll.filter(m => {
    if (ui.filter === 'unread' && m.openedAt != null) return false;
    if (ui.filter === 'reply' && m.kind !== 'reply') return false;
    if (ui.filter === 'greeting' && m.kind !== 'greeting') return false;
    if (ui.filter === 'event' && m.kind !== 'event') return false;
    if (ui.filter === 'resident' && m.kind !== 'resident' && m.fromKind !== 'resident') return false;
    if (ui.filter === 'institution' && m.fromKind !== 'institution' && !['institution_letter', 'notice'].includes(m.kind)) return false;
    if (ui.filter === 'random' && m.kind !== 'random') return false;
    if (ui.filter === 'kept' && !m.kept) return false;
    if (q) {
      const body = m.openedAt != null ? mail.bodies?.[m.id] : null;
      const haystack = normalizeSearch([
        m.from,
        m.fromPlace,
        m.subject,
        m.formal?.subject,
        inboxKindLabel(m),
        m.kind === 'random' ? '잡우편' : '',
        body?.gist,
        body?.greeting,
        ...(Array.isArray(body?.paragraphs) ? body.paragraphs : []),
        body?.postscript,
      ].filter(Boolean).join(' '));
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
  // 간직함은 직접 별표를 눌러 모은 편지들이므로 갈래를 가르지 않고 최신 도착순으로 정렬한다.
  if (ui.filter === 'kept') {
    list.sort((a, b) =>
      (b.arriveAt ?? 0) - (a.arriveAt ?? 0)
      || (b.sentAt ?? 0) - (a.sentAt ?? 0)
      || ((a.kind === 'random') - (b.kind === 'random'))
    );
  }
  return list;
}

function filteredOutbox(mail, ui) {
  const q = normalizeSearch(ui.search);
  const sorted = [...mail.outbox].sort((a, b) => {
    const aDraft = a.status === 'draft' ? 0 : 1;
    const bDraft = b.status === 'draft' ? 0 : 1;
    if (aDraft !== bDraft) return aDraft - bDraft;
    return (b.sentAt ?? 0) - (a.sentAt ?? 0) || (b.arriveAt ?? 0) - (a.arriveAt ?? 0);
  });
  if (!q) return sorted;
  return sorted.filter(o => {
    const haystack = normalizeSearch([
      o.to,
      placeById[o.fromPlace]?.name || o.fromPlace,
      outboxStatus(o),
      o.text,
      o.returnedReason,
    ].filter(Boolean).join(' '));
    return haystack.includes(q);
  });
}

// 간직 단추: 목록 줄(별표)과 봉투·편지지(글자 단추)가 함께 쓴다.
function keepToggle(state, m, cls = 'ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm') {
  const blocked = Boolean(state.pendingReply);
  const label = m.kept ? '간직함에서 빼기' : '간직하기';
  if (cls === 'cb-mail-keep') {
    return `<button type="button" class="cb-mail-keep${m.kept ? ' is-on' : ''}" data-act="mail-keep" data-id="${h(m.id)}" aria-pressed="${Boolean(m.kept)}" aria-label="${h(m.from)}의 편지 ${label}" title="${label}"${blocked ? ' disabled' : ''}>${dsIcon(m.kept ? 'star-filled' : 'star', {size: 'xs'})}</button>`;
  }
  const btnCls = m.kept ? 'ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary' : cls;
  return `<button type="button" class="${btnCls}" data-act="mail-keep" data-id="${h(m.id)}" aria-pressed="${Boolean(m.kept)}"${blocked ? ' disabled' : ''}>${dsIcon(m.kept ? 'star-filled' : 'star', {size: 'xs'})}<span>${m.kept ? '간직함' : '간직하기'}</span></button>`;
}

function randomKindLabel(m) {
  return RANDOM_MAIL_CATEGORIES[m.cat]?.label || '잡우편';
}

function renderLeftColumn(state, mail, ctx, ui, inboxAll, inboxList, outboxList) {
  const unreadCount = inboxAll.filter(m => m.openedAt == null).length;
  const draftCount = mail.outbox.filter(o => o.status === 'draft').length;
  const unreadRandom = inboxAll.filter(m => m.kind === 'random' && m.openedAt == null).length;
  const keptCount = inboxAll.filter(m => m.kept).length;
  const filters = [
    ['all', '전체'],
    ['unread', `안 뜯음 ${unreadCount}`],
    ['reply', '답장'],
    ['greeting', '안부'],
    ['event', '계기'],
    ['resident', '주민'],
    ['institution', '기관'],
    ['random', unreadRandom ? `잡우편 ${unreadRandom}` : '잡우편'],
    ['kept', keptCount ? `간직함 ${keptCount}` : '간직함'],
  ];

  const rowsHTML = ui.box === 'inbox'
    ? inboxList.map(m => {
        const selected = ui.mode === 'read' && ui.selectedId === m.id;
        const unread = m.openedAt == null;
        const body = mail.bodies[m.id];
        const kindLabel = inboxKindLabel(m);
        const kindCls = unread && m.kind !== 'random' ? 'is-accent' : (['institution_letter', 'notice'].includes(m.kind) ? 'is-inst' : m.kind === 'random' ? 'is-random' : '');
        const flags = [];
        if (unread) flags.push('<span class="cb-mail-flag"><i class="cb-dia is-on"></i>봉인</span>');
        if (m.enclosed && !m.enclosed.received) flags.push('<span class="cb-mail-flag is-muted">동봉품</span>');
        if (m.appointment?.status === 'proposed') flags.push('<span class="cb-mail-flag">약속 제안</span>');
        if (m.appointment?.status === 'confirmed') flags.push('<span class="cb-mail-flag is-muted">약속 확정</span>');
        const preview = !unread && body?.gist ? body.gist : m.kind === 'random' && m.subject ? m.subject : (m.envelopeDesc || m.fromPlace);
        return `<div class="cb-mail-row-wrap${m.kept ? ' is-kept' : ''}"><button type="button" class="cb-mail-row${unread ? ' is-unread' : ''}${m.kind === 'random' ? ' is-random' : ''}${selected ? ' is-selected' : ''}" data-act="mail-select" data-box="inbox" data-id="${h(m.id)}">
          ${senderAvatar(m.from, m.fromKind, 'cb-mail-avatar', state)}
          <span class="cb-mail-row-body">
            <span class="cb-mail-row-top">
              <span class="cb-mail-row-who"><b>${h(m.from)}</b><span class="cb-mail-kind ${kindCls}">${h(kindLabel)}</span></span>
              <span class="cb-mail-row-date">${h(formatShortDate(state, m.arriveAt ?? m.sentAt))}</span>
            </span>
            <span class="cb-mail-row-preview">${h(preview)}</span>
            <span class="cb-mail-row-meta"><span>${h(m.fromPlace)}</span>${flags.join('')}</span>
          </span>
        </button>${keepToggle(state, m, 'cb-mail-keep')}</div>`;
      }).join('') || '<p class="cb-empty">조건에 맞는 편지가 없다.</p>'
    : outboxList.map(o => {
        const selected = ui.mode === 'read' && ui.selectedId === o.id;
        const kindCls = o.status === 'returned' ? 'is-returned' : o.status === 'draft' ? 'is-accent' : '';
        const dateLabel = o.sentAt !== null ? formatShortDate(state, o.sentAt) : '보관 중';
        const statusText = outboxStatus(o);
        return `<button type="button" class="cb-mail-row${o.status === 'draft' ? ' is-unread' : ''}${selected ? ' is-selected' : ''}" data-act="mail-select" data-box="outbox" data-id="${h(o.id)}">
          ${senderAvatar(o.to, o.toKind, 'cb-mail-avatar', state)}
          <span class="cb-mail-row-body">
            <span class="cb-mail-row-top">
              <span class="cb-mail-row-who"><b>${h(o.to)}</b><span class="cb-mail-kind ${kindCls}">${h(statusText)}</span></span>
              <span class="cb-mail-row-date">${h(dateLabel)}</span>
            </span>
            <span class="cb-mail-row-preview">${h(Array.from(o.text).slice(0, 80).join(''))}</span>
            <span class="cb-mail-row-meta"><span>${h(o.returnedReason || (o.arriveAt !== null ? `${formatShortDate(state, o.arriveAt)} 도착` : '탑 밖에서 부칠 수 있음'))}</span></span>
          </span>
        </button>`;
      }).join('') || `<p class="cb-empty">${mail.outbox.length ? '조건에 맞는 보낸 편지가 없다.' : '아직 보낸 편지가 없다.'}</p>`;

  const writeBlocked = state.pendingReply ? '진행 중인 장면을 마친 뒤 편지를 쓸 수 있다.'
    : combatEngaged(state) ? '교전 중에는 편지를 쓸 수 없다.' : '';

  return `<section class="cb-col cb-mail-list" aria-label="편지 목록">
    <div class="cb-sec">
      <h3>편지함</h3><span class="cb-en">Postbox</span>
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary cb-mail-compose-btn" data-act="mail-compose-open"${writeBlocked ? ` disabled title="${h(writeBlocked)}"` : ''}>${dsIcon('plus', {size: 'xs'})}<span>새 편지</span></button>
    </div>

    <div class="cb-mail-postbar${!ctx.canSend ? ' is-tower' : ''}">
      <span><i class="cb-star">✦</i><b>${h(ctx.placeLabel)}</b></span>
      <span class="ds-badge ds-badge--status cb-mail-postbar-pill" data-tone="${!ctx.canSend ? 'warning' : 'neutral'}">${h(ctx.outpostName)}</span>
    </div>

    <div class="ds-tabs ds-tabs--panel cb-mail-boxes" role="tablist" aria-label="보관함 구분" data-layout="fixed">
      <button type="button" id="cb-mail-box-tab-inbox" aria-controls="cb-mail-rows" class="ds-tab cb-mail-box-tab" role="tab" aria-selected="${ui.box === 'inbox'}" tabindex="${ui.box === 'inbox' ? 0 : -1}" data-act="mail-box" data-id="inbox">
        <span class="ds-tab__label">받은 편지</span> <b class="ds-badge ds-badge--count" data-tone="${ui.box === 'inbox' ? 'accent' : 'neutral'}">${inboxAll.length}</b>${unreadCount ? '<span class="ds-badge ds-badge--dot cb-dot" role="img" aria-label="안 뜯은 편지 있음"></span>' : ''}
      </button>
      <button type="button" id="cb-mail-box-tab-outbox" aria-controls="cb-mail-rows" class="ds-tab cb-mail-box-tab" role="tab" aria-selected="${ui.box === 'outbox'}" tabindex="${ui.box === 'outbox' ? 0 : -1}" data-act="mail-box" data-id="outbox">
        <span class="ds-tab__label">보낸 편지</span> <b class="ds-badge ds-badge--count" data-tone="${ui.box === 'outbox' ? 'accent' : 'neutral'}">${mail.outbox.length}</b>${draftCount ? `<span class="ds-badge ds-badge--status cb-mail-kind is-accent" data-tone="warning">보관 ${draftCount}</span>` : ''}
      </button>
    </div>

    <div class="cb-mail-filters">
      ${ui.box === 'inbox' ? `<div class="ds-chip-group cb-chips">
        ${filters.map(([k, lbl]) => `<button type="button" class="ds-chip ds-chip--sm cb-chip" data-act="mail-filter" data-id="${k}" aria-pressed="${ui.filter === k}">${h(lbl)}</button>`).join('')}
      </div>` : ''}
      <div class="cb-mail-search-wrap">
        <input type="search" class="ds-input ds-input--sm cb-mail-search" data-mail-search value="${h(ui.search || '')}" placeholder="${ui.box === 'inbox' ? '보낸 이 · 부친 곳 · 내용 찾기…' : '받는 이 · 보낸 내용 찾기…'}" aria-label="${ui.box === 'inbox' ? '받은 편지 검색' : '보낸 편지 검색'}">
        ${ui.search ? `<button type="button" class="ds-btn ds-btn--icon ds-btn--xs cb-mail-search-clear" data-act="mail-search-clear" aria-label="검색 지우기">${dsIcon('x', {size: 'xs'})}</button>` : ''}
      </div>
    </div>

    ${ui.box === 'inbox' && unreadRandom && ['all', 'unread', 'random'].includes(ui.filter) ? `<div class="cb-mail-random-bar">
      <span>안 뜯은 잡우편 <b>${unreadRandom}</b>통</span>
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-random-read-all"${state.pendingReply ? ' disabled' : ''}>잡우편 모두 읽기</button>
    </div>` : ''}

    <div class="cb-mail-rows" role="tabpanel" id="cb-mail-rows" aria-labelledby="cb-mail-box-tab-${ui.box === 'outbox' ? 'outbox' : 'inbox'}">${rowsHTML}</div>
  </section>`;
}

// 봉투 2안(기록국 우표 · 띠지 앞면 콜라주): 왼쪽 띠지와 노끈 위 밀랍 봉인, 오른쪽 위 발신지 우표와 겹친 물결 소인,
// 괘선 주소란과 목각 분류 도장. 봉투는 발신인에, 밀랍은 우편 종류와 실제 배달자에 맞춘다.
const ENVELOPE_WAX = Object.freeze({
  official: '기관 공문 봉인',
  express: '원새벽 특급 봉인',
  kuduni: '쿠두니 특급 봉인',
  mail: '우편 봉인',
  overseas: '해외 우편 봉인',
  animal: '동물 우편 봉인',
  affection: '친애 우편 봉인',
  mystery: '수상한 우편 봉인',
  moro: '모로 상층우편 봉인',
  trade: '상단 인장',
  beloved: '연인 인장',
  belovedRose: '연인 꽃봉오리 인장',
  traveler: '여행자 인장',
  neighbor: '이웃 인장',
  promise: '약속 인장',
  luck: '행운 인장',
  secret: '비밀 인장',
});

const UPPER_POST_SENDERS = new Set(towerNpcs
  .filter(npc => npc.floorRanges?.length && npc.floorRanges.every(([start]) => start >= 101))
  .map(npc => npc.name));

const RANDOM_WAX = Object.freeze({
  animal: 'animal', fan: 'affection', invite: 'affection', prank: 'mystery',
  misdelivered: 'mystery', mystery: 'mystery', chainletter: 'luck',
  flyer: 'trade', bill: 'trade', postcard: 'traveler', home: 'neighbor',
});
const SECRET_LETTERS = new Set([
  'mystery.numbers-only', 'mystery.key-drawing', 'mystery.rubbing-of-badge',
  'mystery.map-fragment', 'mystery.someone-waiting', 'mystery.ticking',
]);

// 연인·약혼자·부부 인장은 인물 이름마다 두 가지 밝은 밀랍(두 반지·쌍봉오리) 중 하나로 고정 배정한다.
export function belovedWaxForSender(from) {
  const hash = [...String(from || '')].reduce((s, ch) => Math.imul(s ^ ch.charCodeAt(0), 16777619) >>> 0, 1);
  return ((hash >>> 7) & 1) === 0 ? 'beloved' : 'belovedRose';
}

function isBelovedSender(m, state) {
  if (m.fromKind !== 'fixed' || !state) return false;
  const bond = characterAffinities(state).get(m.from);
  return isRomanticStage(bond?.confirmed);
}

// 공문과 특급은 원래의 봉인을 유지한다. 다른 편지는 본문을 열지 않고 겉면 정보만 사용한다.
function envelopeWax(m, official, state, placeId) {
  if (official) return 'official';
  if (m.express) return m.courier === 'kuduni' ? 'kuduni' : 'express';
  if (isOverseasPlace(placeId) || String(m.templateId || '').startsWith('mystery.bottle.')) return 'overseas';
  if (m.kind === 'random') {
    if (SECRET_LETTERS.has(m.templateId)) return 'secret';
    const template = RANDOM_MAIL_BY_ID.get(m.templateId);
    if (template?.coupon) return 'trade';
    if (m.cat === 'invite' && template?.schedule) return 'promise';
    return Object.hasOwn(RANDOM_WAX, m.cat) ? RANDOM_WAX[m.cat] : 'mail';
  }
  if (m.appointment) return 'promise';
  if (['pet_settle', 'pet_update', 'pet_growth'].includes(m.topicId)) return 'animal';
  if (m.fromKind === 'resident') return 'neighbor';
  if (m.fromKind === 'special') {
    if (UPPER_POST_SENDERS.has(m.from)) return 'moro';
    if (m.from === '마고' || m.from === '도톰') return 'trade';
  }
  if (m.fromKind === 'fixed') {
    if (isBelovedSender(m, state)) return belovedWaxForSender(m.from);
    if (String(m.cause || '').startsWith('boss:')) return 'affection';
  }
  return 'mail';
}

function envelopePaper(m, {official, beloved, canaan, placeId}) {
  if (beloved) return 'beloved';
  if (canaan) return 'canaan';
  if (!official && (isOverseasPlace(placeId) || String(m.templateId || '').startsWith('mystery.bottle.'))) return 'ocean';
  if (m.kind === 'random' && m.cat === 'nation') return 'nation';
  if ((m.kind === 'random' && m.cat === 'guild') || (m.fromKind === 'institution' && m.instId === 'guild')) return 'guild';
  if (official) return 'formal';
  if (m.express) return 'kraft';
  if (m.fromKind === 'special' && UPPER_POST_SENDERS.has(m.from)) return 'upper';
  if (['pet_settle', 'pet_update', 'pet_growth'].includes(m.topicId) || (m.kind === 'random' && m.cat === 'animal')) return 'animal';
  if (m.kind === 'random' && m.cat === 'postcard') return 'postcard';
  if ((m.kind === 'random' && m.cat === 'invite') || m.appointment) return 'festival';
  if (m.kind === 'random' && ['flyer', 'news'].includes(m.cat)) return 'flyer';
  if ((m.kind === 'random' && m.cat === 'bill') || (m.fromKind === 'special' && (m.from === '마고' || m.from === '도톰'))) return 'trade';
  if (m.kind === 'random' && ['misdelivered', 'prank'].includes(m.cat)) return 'stray';
  if (m.kind === 'random' && m.cat === 'mystery') return 'lost';
  if (m.fromKind === 'resident') return 'kraft';
  return 'ivory';
}

export function envelopeLook(m, state = null, placeId = envelopePlaceId(m)) {
  const randomOfficial = m.kind === 'random' && ['guild', 'town', 'nation'].includes(m.cat);
  const official = m.fromKind === 'institution' || m.kind === 'notice' || m.kind === 'institution_letter' || randomOfficial;
  const beloved = !official && isBelovedSender(m, state);
  const canaan = (m.fromKind === 'fixed' && CANAAN_CAST.includes(m.from)) || m.instId === 'canaan';
  const wax = envelopeWax(m, official, state, placeId);
  const paper = envelopePaper(m, {official, beloved, canaan, placeId});
  const chop = m.kind === 'random' ? randomKindLabel(m)
    : m.fromKind === 'special' && m.kind === 'reply' ? '탑 안 답장'
    : m.kind === 'notice' ? '기관 통지'
    : m.kind === 'institution_letter' ? '기관 서한'
    : `${KIND_LABELS[m.kind] || ''} 편지`.trim();
  const chopTone = m.express ? 'express' : m.enclosed ? 'enclosed' : 'ink';
  const hash = [...String(m.id || '')].reduce((sum, ch) => (sum * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const number = String(10 + hash % 90);
  return {wax, paper, chop, chopTone, number};
}

// 옛 편지에는 지역 ID 대신 '종문성 · 우편소'나 '0층 문턱도시 길드'가 남아 있다.
// 발신인의 현재 위치와 플레이어가 편지를 읽는 장소는 사용하지 않는다.
function envelopePlaceId(m) {
  if (m.fromPlaceId) return m.fromPlaceId;
  const label = String(m.fromPlace || '').split('·', 1)[0].trim();
  const place = Object.values(placeById).find(p => label === p.name || label.startsWith(p.name + ' '));
  return place?.id || label;
}

function envelopeStamp(m, number, placeId) {
  const stamp = diaryStampUrl(placeId);
  if (stamp) return `<img class="cb-env-town-stamp" src="${h(stamp)}" width="88" height="100" alt="" draggable="false">`;
  return `<span class="cb-env-stamp">
    <span class="cb-env-stamp-face">${envelopeStampFace(m)}</span>
    <span class="cb-env-stamp-foot"><i>탑 우편</i><b>${h(number)}</b></span>
  </span>`;
}

function envelopeStampFace(m) {
  if (m.fromKind === 'fixed' || m.fromKind === 'special') return npcPortrait(m.from, null, {size: 'm'});
  if (m.fromKind === 'institution' || m.kind === 'notice' || m.kind === 'institution_letter') {
    return `<span class="cb-env-stamp-mark">${BRAND_MARK_SVG.replace(' d3-only', '')}</span>`;
  }
  const char = String(m.from || '편').replace(/^0층\s*/u, '')[0] || '편';
  return `<span class="cb-env-stamp-glyph">${h(char)}</span>`;
}

function envelopePostmark(place, date) {
  const size = [...place].length > 4 ? 10 : 12;
  return `<svg class="cb-env-postmark" data-ds-svg="artwork" viewBox="0 0 178 104" aria-hidden="true" focusable="false">
    <g class="cb-env-ink">
      <g fill="none" stroke-width="1.45" opacity=".72">
        <path d="M6 34 Q18 28 30 34 T54 34 T76 34"/><path d="M2 45 Q14 39 26 45 T50 45 T72 45"/>
        <path d="M6 56 Q18 50 30 56 T54 56 T76 56"/><path d="M12 67 Q24 61 36 67 T60 67 T78 67"/>
      </g>
      <g transform="translate(124 52)">
        <circle r="44" fill="none" stroke-width="2.1"/><circle r="39" fill="none" stroke-width=".9" stroke-dasharray="3.5 2"/>
        <circle r="27" fill="none" stroke-width="1"/>
        <path d="M-33 -3.5 L-31.4 -.6 -28.5 0 -31.4 .6 -33 3.5 -34.6 .6 -37.5 0 -34.6 -.6Z M33 -3.5 L34.6 -.6 37.5 0 34.6 .6 33 3.5 31.4 .6 28.5 0 31.4 -.6Z" stroke="none"/>
        <text y="-30.5" font-size="7.5" letter-spacing="1.6" font-weight="700">우편 소인</text>
        <line x1="-22" y1="-9" x2="22" y2="-9" stroke-width=".8" opacity=".7"/>
        <text class="cb-env-postmark-place" y="3.5" font-size="${size}" font-weight="700">${h(place)}</text>
        <line x1="-22" y1="10" x2="22" y2="10" stroke-width=".8" opacity=".7"/>
        <text class="cb-env-postmark-date" y="21" font-size="9.5" font-weight="600">${h(date)}</text>
        <text y="36" font-size="6.8" letter-spacing="1.2">탑 우편</text>
      </g>
    </g>
  </svg>`;
}

function renderMailTelemetryBar(ui, {labelPrefix = ''} = {}) {
  const stage = ui.busyStage || 'requesting';
  const elapsedMs = ui.busyStartedAt ? Math.max(0, Date.now() - ui.busyStartedAt) : 0;
  const tokens = Number.isFinite(ui.busyTokens) && ui.busyTokens > 0 ? ui.busyTokens : 0;
  const statusText = stage === 'save'
    ? (labelPrefix ? `${labelPrefix} · 보관 중` : '형식 확인 · 보관 중')
    : stage === 'receiving'
      ? (labelPrefix ? `${labelPrefix} · 정리 중` : '편지 정리 중')
      : stage === 'streaming'
        ? (labelPrefix ? `${labelPrefix} · 수신 중` : '편지 본문 수신 중')
        : (labelPrefix ? `${labelPrefix} · 연결 중` : '서신 모델 연결 중');
  const stepHtml = stage === 'save' || stage === 'receiving'
    ? `<span class="cb-env-step is-done">연결 ${dsIcon('check', {size: 'xs'})}</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step is-done">수신 ${dsIcon('check', {size: 'xs'})}</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step is-active">보관</span>`
    : stage === 'streaming'
      ? `<span class="cb-env-step is-done">연결 ${dsIcon('check', {size: 'xs'})}</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step is-active">수신</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step">보관</span>`
      : '<span class="cb-env-step is-active">연결</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step">수신</span><span class="cb-env-sep" aria-hidden="true">›</span><span class="cb-env-step">보관</span>';
  const cancelBtn = ui.busyCanCancel && stage !== 'save'
    ? '<button type="button" class="cb-env-cancel" data-act="mail-cancel" aria-label="진행 중인 편지 요청 중단">중단</button>'
    : '';
  return `<div class="cb-env-telemetry" role="status" aria-live="polite">
    <div class="cb-env-scan${stage === 'streaming' ? ' is-fast' : ''}" aria-hidden="true"></div>
    <div class="cb-env-tel-body">
      <div class="cb-env-tel-left">
        <span class="cb-env-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <b>${h(statusText)}</b>
      </div>
      <div class="cb-env-tel-right">
        <span class="cb-env-steps">${stepHtml}</span>
        <span class="cb-env-tok" data-mail-tok${tokens > 0 ? '' : ' hidden'}>${tokens > 0 ? `${tokens} tok` : ''}</span>
        <span class="cb-env-timer" data-mail-timer>${h(formatTelemetryElapsed(elapsedMs))}</span>
        ${cancelBtn}
      </div>
    </div>
  </div>`;
}

function renderEnvelope(state, mail, m, ui, {modelReady = false}) {
  const isRandom = m.kind === 'random';
  const isNotice = m.kind === 'notice' || isRandom;
  const busy = ui.busyMailId === m.id;
  const otherBusy = Boolean(ui.busyMailId && ui.busyMailId !== m.id);
  const sceneBlocked = Boolean(state.pendingReply);
  const useFallbackOnly = isNotice || mail.settings.letterModel === 'fallback' || !modelReady;
  const placeId = envelopePlaceId(m);
  const look = envelopeLook(m, state, placeId);
  const tags = [];
  if (m.express) tags.push(`<span class="cb-env-tag is-em">✦ ${h(expressLabel(m.courier))}</span>`);
  if (m.enclosed) tags.push('<span class="cb-env-tag is-em">✦ 동봉품이 들어 있다</span>');
  if (m.appointment?.status === 'proposed') tags.push('<span class="cb-env-tag is-em">✦ 만날 약속 제안이 담겨 있다</span>');
  if (m.fromKind === 'resident' || m.fromKind === 'institution' || isRandom) tags.push('<span class="cb-env-tag">받기 전용 (답장 없음)</span>');
  if (isRandom && m.subject) tags.unshift(`<span class="cb-env-tag is-em">✦ ${h(m.subject)}</span>`);

  const postmarkPlace = String(m.fromPlace || '').split(/[·\s]+/u)[0] || '우편';
  const sentStr = formatShortDate(state, m.sentAt);
  const arrStr = formatShortDate(state, m.arriveAt);
  const registered = `<span class="cb-env-registered">우편 등록 · ${h(postmarkPlace)}</span>`;
  const otherMail = otherBusy ? mail.inbox.find(x => x.id === ui.busyMailId) : null;
  const otherElapsedMs = otherBusy && ui.busyStartedAt ? Math.max(0, Date.now() - ui.busyStartedAt) : 0;
  const errMsg = !busy && !otherBusy && ui.mailError?.id === m.id ? ui.mailError.message : '';

  let controlsHTML = '';
  if (busy) {
    controlsHTML = renderMailTelemetryBar(ui);
  } else if (otherBusy) {
    const who = otherMail ? `「${h(otherMail.from)}」의 편지를 여는 중…` : '다른 편지를 여는 중…';
    controlsHTML = `<div class="cb-env-telemetry is-muted" role="status">
      <div class="cb-env-tel-body">
        <div class="cb-env-tel-left"><i class="cb-dia is-on" aria-hidden="true"></i><span>${who}</span></div>
        <div class="cb-env-tel-right">
          ${ui.busyStartedAt ? `<span class="cb-env-timer" data-mail-timer>${h(formatTelemetryElapsed(otherElapsedMs))}</span>` : ''}
          ${otherMail ? `<button type="button" class="ds-btn ds-btn--link cb-link" data-act="mail-select" data-box="inbox" data-id="${h(otherMail.id)}">그 편지로 이동</button>` : ''}
        </div>
      </div>
    </div>`;
  } else {
    const singleDock = isNotice || useFallbackOnly;
    const dockBtns = isNotice
      ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--md cb-btn is-primary" data-act="mail-unseal" data-id="${h(m.id)}" data-mode="fallback"${sceneBlocked ? ' disabled' : ''}>${isRandom ? '바로 읽기' : '통지 뜯어 보기'}</button>`
      : useFallbackOnly
        ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--md cb-btn is-primary" data-act="mail-unseal" data-id="${h(m.id)}" data-mode="fallback"${sceneBlocked ? ' disabled' : ''}>뜯어 읽기</button>`
        : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--md cb-btn cb-env-fallback" data-act="mail-unseal" data-id="${h(m.id)}" data-mode="fallback"${sceneBlocked ? ' disabled' : ''}>기본 서술로 읽기</button>
           <button type="button" class="ds-btn ds-btn--primary ds-btn--md cb-btn is-primary" data-act="mail-unseal" data-id="${h(m.id)}" data-mode="model"${sceneBlocked ? ' disabled' : ''}>뜯어 읽기</button>`;
    controlsHTML = `${sceneBlocked ? '<div class="cb-env-telemetry is-muted" role="status"><div class="cb-env-tel-body"><div class="cb-env-tel-left">장면 응답을 기다리는 동안에는 봉투를 뜯을 수 없다.</div></div></div>' : ''}
      ${errMsg ? `<div class="cb-env-telemetry is-error" role="alert"><div class="cb-env-tel-body"><div class="cb-env-tel-left">${h(errMsg)}</div></div></div>` : ''}
      <div class="cb-env-dock${singleDock ? ' is-single' : ''}">${dockBtns}</div>`;
  }

  const bandNo = look.paper === 'festival' ? '입장권' : `우편 · ${look.number}`;
  const bandFoot = look.paper === 'ocean' ? '선편'
    : look.paper === 'flyer' ? '별지'
    : look.paper === 'stray' ? '미상'
    : look.paper === 'upper' ? '급함'
    : look.paper === 'trade' ? '장부'
    : look.paper === 'festival' ? `제 ${look.number} 호`
    : '봉함';
  const dispatchLabel = look.wax === 'kuduni' ? '비밀 연락함 경유'
    : look.paper === 'ocean' ? '탑 우편 발송 · 선편'
    : '탑 우편 발송';

  return `<div class="cb-env-stage${busy ? ' is-busy' : ''}">
    <article class="cb-env-card" data-paper="${look.paper}" aria-label="안 뜯은 봉투 · ${h(look.chop)} · ${h(m.from)}">
      <i class="cb-env-frame" aria-hidden="true"></i>
      <div class="cb-env-band">
        <span class="cb-env-band-no" aria-hidden="true">${h(bandNo)}</span>
        <span class="cb-env-wax" data-wax="${look.wax}" role="img" aria-label="${h(ENVELOPE_WAX[look.wax])}"></span>
        <span class="cb-env-band-foot" aria-hidden="true">${h(bandFoot)}</span>
      </div>
      <div class="cb-env-main">
        <div class="cb-env-head">
          <div class="cb-env-address">
            <p class="cb-env-from"><b>보낸 곳</b><span aria-hidden="true">·</span><span>${h(m.fromPlace)}</span></p>
            <strong class="cb-env-name">${h(m.from)}</strong>
            <p class="cb-env-route"><span>부침 <b>${h(sentStr)}</b></span><span class="cb-env-arrow" aria-hidden="true">→</span><span>도착 <b>${h(arrStr)}</b></span></p>
            <span class="cb-env-chop" data-tone="${look.chopTone}">${h(look.chop)}</span>
          </div>
          <div class="cb-env-postage" aria-hidden="true">
            <span class="cb-env-stamp-lift">${envelopeStamp(m, look.number, placeId)}</span>
            ${envelopePostmark(postmarkPlace, sentStr)}
          </div>
        </div>
        <div class="cb-env-foot">
          <p class="cb-env-desc">“${h(m.envelopeDesc || '봉인된 편지 봉투다.')}”</p>
          <div class="cb-env-meta">
            <div class="cb-env-tags">${tags.join('') || registered}</div>
            <span class="cb-env-dispatch">${h(dispatchLabel)}</span>
          </div>
        </div>
      </div>
    </article>

    <div class="cb-env-actions">${controlsHTML}</div>
  </div>`;
}

const REACTION_DONE = Object.freeze({
  return: '돌려보냈다',
  chainOn: '베껴 보냈다',
  coupon: '쪽지를 챙겼다',
  schedule: '일정에 적었다',
  mapMark: '지도에 표시했다',
  reply: '답을 남겼다',
});

function randomReactionFacts(state, mail, m) {
  const reactions = randomMailReactions(m);
  const now = state.clock?.elapsedMinutes ?? 0;
  const blocked = Boolean(state.pendingReply);
  const template = RANDOM_MAIL_BY_ID.get(m.templateId);
  let detail = '반응을 고르지 않아도 잃는 것은 없다.';
  if (m.reaction === 'coupon') {
    const c = (mail.random?.coupons || []).find(x => x.id === m.id);
    const placeName = placeById[c?.shop]?.name || c?.shop || '';
    detail = !c ? '할인 쪽지를 챙겼다.'
      : c.used ? `${placeName} 가게에서 할인 쪽지를 썼다 (−${formatCompactMoney(c.off)}).`
      : c.until < now ? '할인 쪽지 기한이 지났다.'
      : `${placeName} 가게에서 물건을 사면 한 번 ${formatCompactMoney(c.off)} 할인 · ${Math.max(1, Math.ceil((c.until - now) / 1440))}일 남음`;
  } else if (m.reaction === 'schedule') {
    const sc = (mail.random?.schedules || []).find(x => x.id === m.id);
    detail = sc ? `「알아둔 일정」에 올라 있다 · ${formatAppointmentDay(state, sc)} 낮 · ${placeById[sc.place]?.name || sc.place}` : '적어 둔 날이 지났다.';
  } else if (m.reaction === 'mapMark') {
    const mk = (mail.random?.marks || []).find(x => x.id === m.id);
    detail = mk ? `지도에 물음표가 있다 · ${placeById[mk.place]?.name || mk.place}. 가 보면 지워진다.` : '지도 표시는 지워졌다.';
  } else if (m.reaction && template?.chain && template.chain.advanceOn === m.reaction) {
    detail = '언젠가 답이 올지도 모른다.';
  } else if (m.reaction) {
    detail = REACTION_DONE[m.reaction] ? `${REACTION_DONE[m.reaction]}.` : '';
  } else if (template?.coupon) {
    detail = `할인 쪽지 · ${placeById[template.coupon.shop]?.name || template.coupon.shop} 가게에서 한 번, ${template.coupon.days}일 안.`;
  }
  const buttons = reactions.map(r => m.reaction === r
    ? `<span class="ds-badge ds-badge--status cb-mail-fact-badge is-ok" data-tone="success">${h(REACTION_DONE[r] || RANDOM_MAIL_REACTIONS[r].label)}</span>`
    : `<button type="button" class="ds-btn ${m.reaction ? 'ds-btn--secondary' : 'ds-btn--primary'} ds-btn--sm cb-btn is-sm${m.reaction ? '' : ' is-primary'}" data-act="mail-random-react" data-id="${h(m.id)}" data-reaction="${h(r)}"${blocked || m.reaction ? ' disabled' : ''}>${h(RANDOM_MAIL_REACTIONS[r].label)}</button>`).join('');
  return `<div class="cb-mail-fact-row">
    <div class="cb-mail-fact-main"><div><b>${h(randomKindLabel(m))} · ${h(m.subject || '')}</b><small>${h(detail)}</small></div></div>
    ${buttons ? `<div class="ds-btn-group cb-mail-fact-acts" data-layout="hug">${buttons}</div>` : ''}
  </div>`;
}

function renderOpenedLetter(state, mail, m, ui, itemLookup) {
  const b = mail.bodies[m.id];
  if (!b) return renderEnvelope(state, mail, m, ui, {modelReady: false});
  const isRandom = m.kind === 'random';
  const isNotice = m.kind === 'notice';
  const canReply = m.fromKind === 'fixed' || m.fromKind === 'special';
  const paragraphs = b.paragraphs.map(p => `<p>${h(p).replace(/\n/g, '<br>')}</p>`).join('');
  const canRewrite = !isNotice && !isRandom;
  const kindLabel = isRandom ? randomKindLabel(m) : m.fromKind === 'special' && m.kind === 'reply' ? '탑 안 답장' : (KIND_LABELS[m.kind] || '편지');
  const look = isRandom ? RANDOM_MAIL_BY_ID.get(m.templateId)?.look : null;
  const hand = canReply && !isNotice && !isRandom && !m.formal && m.kind !== 'institution_letter'
    ? handwritingAttr(m.from) : '';

  const formalHTML = m.formal ? `<dl class="cb-formal-box">
    <div><dt>발신</dt><dd>${h(m.formal.sender)}</dd></div>
    <div><dt>수신</dt><dd>${h(m.formal.recipient)}</dd></div>
    <div class="is-full"><dt>건명</dt><dd><b>${h(m.formal.subject)}</b></dd></div>
    <div><dt>일자</dt><dd>${h(m.formal.date)}</dd></div>
    <div><dt>구분</dt><dd>${h(isRandom ? kindLabel : isNotice ? '기관 통지 (원고 서식)' : '기관 서한')}</dd></div>
  </dl>` : '';

  const facts = [];
  if (m.enclosed) {
    const itemMeta = itemLookup(m.enclosed.id);
    const itemName = itemMeta?.name || m.enclosed.id;
    const itemIcon = itemMeta?.icon || '';
    facts.push(`<div class="cb-mail-fact-row">
      <div class="cb-mail-fact-main">
        ${itemIcon ? `<span class="cb-mail-item-ico"><img src="${h(itemIcon)}" alt=""></span>` : ''}
        <div><b>동봉품 · ${h(itemName)}</b><small>${h(m.enclosed.reason || '봉투를 뜯어 가방에 넣었다')}</small></div>
      </div>
      <span class="ds-badge ds-badge--status cb-mail-fact-badge is-ok" data-tone="success">가방에 들어옴</span>
    </div>`);
  }
  if (m.appointment) {
    const ap = mail.appointments.find(a => a.id === m.appointment.id) || m.appointment;
    const isProp = ap.status === 'proposed';
    const placeName = placeById[ap.place]?.name || ap.place;
    const dayStr = formatAppointmentDay(state, ap);
    const apptBlocked = Boolean(state.pendingReply);
    facts.push(`<div class="cb-mail-fact-row">
      <div class="cb-mail-fact-main">
        <div>
          <b>약속 · ${h(dayStr)} ${h(ap.slot)} · ${h(placeName)}</b>
          <small>${isProp ? '인물이 먼저 청한 약속이다. 턴 없이 답할 수 있다.' : ap.status === 'confirmed' ? '수락됨 · 「알아둔 일정」에 올라 있다.' : ap.status === 'done' ? '약속한 자리에서 만났다.' : ap.status === 'missed' ? '약속 시각이 지났다 (벌칙 없음).' : '사양한 약속 제안이다.'}</small>
        </div>
      </div>
      <div class="ds-btn-group cb-mail-fact-acts" data-layout="hug">
        ${isProp
          ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-appt-reply" data-id="${h(ap.id)}" data-decision="declined"${apptBlocked ? ' disabled' : ''}>어렵다</button>
             <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-appt-reply" data-id="${h(ap.id)}" data-decision="confirmed"${apptBlocked ? ' disabled' : ''}>가겠다</button>`
          : `<span class="ds-badge ds-badge--status cb-mail-fact-badge${ap.status === 'confirmed' || ap.status === 'done' ? ' is-ok' : ''}" data-tone="${ap.status === 'confirmed' || ap.status === 'done' ? 'success' : 'neutral'}">${ap.status === 'confirmed' ? '약속 확정' : ap.status === 'done' ? '만남 완료' : ap.status === 'missed' ? '지남' : '사양함'}</span>`}
      </div>
    </div>`);
  }
  if (isRandom) facts.push(randomReactionFacts(state, mail, m));
  if (m.fromKind === 'special') {
    facts.push('<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>탑 안 특별 인물</b><small>신뢰·동봉·약속은 없으며, 다음에 만나면 인사말이 달라진다.</small></div></div></div>');
  } else if (m.kind === 'reply' && m.fromKind === 'fixed') {
    facts.push(`<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>관계 기록</b><small>${m.apologyReply ? '사과를 담은 편지의 답장 확인 · 기존 사과 규칙으로 갈등 회복' : '답장 첫 열람 · 인물당 7일에 한 번 신뢰 최대 +2 (하루 한도 안)'}</small></div></div></div>`);
  }

  const recipients = eligibleMailRecipients(state, {includeHand:true});
  const recip = recipients.find(r => r.id === m.from);
  const replyBlocked = state.pendingReply ? '장면 응답 대기 중에는 답장을 쓸 수 없다.'
    : combatEngaged(state) ? '교전 중에는 답장을 쓸 수 없다.'
    : !recip ? `지금은 ${m.from}에게 답장을 보낼 수 없다.`
    : recip.awaitingReply ? `${m.from}의 답장이 오기 전에는 한 통 더 보낼 수 없다.` : '';
  const rewriting = ui.busyMailId === m.id;
  const rewriteBlocked = state.pendingReply ? '장면 응답 대기 중에는 다시 쓰기를 할 수 없다.'
    : rewriting ? '편지를 다시 쓰는 중…'
    : ui.busyMailId ? '다른 편지를 여는 동안 기다려 줘.' : '';

  const srcText = isRandom ? '원고 · 잡우편 (모델 호출 없음)'
    : b.source === 'template' ? '원고 서식 · 통지'
    : b.source === 'fallback' ? '기본 서술 · 보관 원고'
    : (m.openedAt !== null ? `${formatDateTime(state, m.openedAt)} 뜯음 · 보관 원고` : '보관 원고');

  const stationery = mailStationeryId(m.stationery);
  const freshlyUnsealed = ui?.justUnsealedId === m.id;
  const showUnsealRibbon = freshlyUnsealed || ui?.unsealedRibbonId === m.id;
  const envLook = showUnsealRibbon ? envelopeLook(m, state) : null;
  const unsealRibbon = envLook
    ? `<span class="cb-unseal-ribbon${freshlyUnsealed ? ' is-animating' : ''}" aria-hidden="true">
        <span class="cb-unseal-band is-left"></span>
        <span class="cb-unseal-wax" data-wax="${h(envLook.wax)}"><i class="is-left"></i><i class="is-right"></i></span>
        <span class="cb-unseal-band is-right"></span>
      </span>`
    : '';
  return `<section class="cb-sheet${freshlyUnsealed ? ' is-freshly-unsealed' : ''}" data-surface="parchment" aria-label="읽은 편지"${stationerySurface(stationery)}>${unsealRibbon}<div class="cb-sheet-in">
    <header class="cb-letter-head">
      <div class="cb-letter-who">
        ${senderAvatar(m.from, m.fromKind, 'cb-letter-face', state)}
        <div class="cb-letter-meta">
          <b>${h(m.from)}</b>
          <small>${h(m.fromPlace)}${m.courier === 'kuduni' ? ' · 쿠두니 특급' : ''} · ${h(formatShortDate(state, m.sentAt))} ${m.handDelivered ? '전달' : '부침'}</small>
        </div>
      </div>
      <div class="cb-letter-stamps">
        <span class="cb-stamp">${h(kindLabel)}</span>
        <span class="cb-letter-date">${h(formatShortDate(state, m.arriveAt))} 도착</span>
      </div>
    </header>

    ${formalHTML}

    <div class="cb-letter-body${isNotice ? ' is-notice' : ''}${isRandom ? ' is-random' : ''}${look ? ` is-look-${h(look)}` : ''}"${hand}>
      <div class="cb-letter-greet">${h(b.greeting)}</div>
      ${paragraphs}
      <div class="cb-letter-sign">
        <span>${h(b.closing)}</span>
        <b>${h(b.signature)}</b>
      </div>
      ${b.postscript ? `<div class="cb-letter-ps"><b>추신.</b>${h(b.postscript)}</div>` : ''}
      ${stationery !== 'plain' ? stationeryPrint(stationery) : ''}
    </div>

    ${facts.length ? `<aside class="cb-mail-facts" aria-label="게임이 확정한 내용">
      <div class="cb-mail-facts-head"><span>${isRandom ? '✦ 반응 (게임 확정)' : '✦ 동봉 · 약속 · 기록 (게임 확정)'}</span><span>본문과 별도 정산</span></div>
      ${facts.join('')}
    </aside>` : ''}

    <footer class="cb-letter-foot">
      ${rewriting ? renderMailTelemetryBar(ui, {labelPrefix: '다시 쓰기'}) : ''}
      <div class="cb-letter-foot-row">
        <div class="ds-btn-group cb-letter-acts" data-layout="hug">
          ${canReply ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-compose-open" data-reply-to="${h(m.id)}" data-to="${h(m.from)}"${replyBlocked ? ` disabled title="${h(replyBlocked)}"` : ''}>답장</button>` : ''}
          ${canRewrite ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-rewrite" data-id="${h(m.id)}"${rewriteBlocked ? ` disabled title="${h(rewriteBlocked)}"` : ''}>${b.source === 'fallback' ? '서신 다시 쓰기' : '다시 쓰기'}</button>` : ''}
          ${keepToggle(state, m)}
          ${isRandom ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-random-react" data-id="${h(m.id)}" data-reaction="discard"${state.pendingReply ? ' disabled' : ''}>버린다</button>` : ''}
        </div>
        <span class="cb-letter-src">${h(srcText)}</span>
      </div>
      ${isRandom ? `<p class="cb-letter-hint">잡우편은 받기 전용이다. 간직하지 않은 편지는 읽은 지 30일이 지나면 정리된다.</p>`
        : !canReply ? '<p class="cb-letter-hint">주민과 기관의 편지는 받기 전용이라 답장을 쓰지 않는다.</p>' : ''}
      ${canReply && replyBlocked ? `<p class="cb-letter-hint">${h(replyBlocked)}</p>` : ''}
    </footer>
  </div></section>`;
}

function postageBreakdown({fee, stationeryFee}) {
  if (!Number.isSafeInteger(stationeryFee) || stationeryFee <= 0 || !Number.isSafeInteger(fee) || fee < stationeryFee) return '';
  return `우편 삯 ${formatCoinPhrase(fee - stationeryFee)} + 고급 편지지 ${formatCoinPhrase(stationeryFee)}`;
}

function renderOutboxLetter(state, mail, ctx, o) {
  const statusText = outboxStatus(o);
  const deliv = o.status === 'draft' ? computeDelivery(state, o) : null;
  const recipient = deliv && eligibleMailRecipients(state, {includeHand:true}).find(r => r.id === o.to);
  const direct = recipient?.canHand ? computeDelivery(state, {...o, hand:true, express:false}) : null;
  const commonBlock = !deliv ? '' : state.pendingReply ? '진행 중인 장면을 마친 뒤 전할 수 있다.'
    : combatEngaged(state) ? '교전 중에는 전할 수 없다.'
    : recipient?.awaitingReply ? '답장이 오기 전에는 한 통 더 보낼 수 없다.'
    : sentCountToday(state) >= MAIL_LIMITS.maxDailySend ? `하루 편지 한도(${MAIL_LIMITS.maxDailySend}통)를 모두 채웠다.` : '';
  const handBlock = commonBlock || (direct && (state.field.coins || 0) < direct.fee ? '고급 편지지 값이 부족하다.' : '');
  const draftBlock = !deliv ? '' : commonBlock ? commonBlock : recipient?.handOnly ? '동행 중에는 손으로 전할 수 있다.'
    : !ctx.canSend ? ctx.ruleText
    : deliv.service?.reason ? deliv.service.reason
    : (state.field.coins || 0) < deliv.fee ? `우편 삯(${formatCompactMoney(deliv.fee)})이 부족하다.` : '';

  const canSend = o.status === 'draft' && !draftBlock;
  const charge = deliv || o;
  const breakdown = o.handDelivered ? '' : postageBreakdown(charge);
  const via = o.handDelivered ? `손으로 전달 · ${handCost(o.fee)} · ` : o.express ? expressLabel(deliv?.service?.courier ?? o.courier) + ' · ' : '';
  const progress = o.returnedReason || (deliv
    ? `${breakdown ? '' : `부칠 때 삯 ${formatCompactMoney(deliv.fee)} · `}${deliv.etaLabel} 도착 예정`
    : `${formatShortDate(state, o.arriveAt)} 도착${o.status === 'replied' ? ' · 답장 도착함' : ''}`);
  const replyMail = visibleInbox(state).find(m => m.replyToOutboxId === o.id);

  return `<section class="cb-sheet" data-surface="parchment" aria-label="보낸 편지"${stationerySurface(o.stationery)}><div class="cb-sheet-in">
    <header class="cb-letter-head">
      <div class="cb-letter-who">
        ${senderAvatar(o.to, o.toKind, 'cb-letter-face', state)}
        <div class="cb-letter-meta">
          <b>받는 이 · ${h(o.to)}</b>
          <small>${h(placeById[o.fromPlace]?.name || o.fromPlace)} · ${h(o.sentAt !== null ? `${formatShortDate(state, o.sentAt)} ${o.handDelivered ? '직접 전달' : '부침'}` : '보관 중')}</small>
        </div>
      </div>
      <div class="cb-letter-stamps">
        <span class="cb-stamp">${h(statusText)}</span>
      </div>
    </header>

    <div class="cb-letter-body">
      <div class="cb-letter-greet">${h(o.to)}에게,</div>
      <p>${h(o.text).replace(/\n/g, '<br>')}</p>
      <div class="cb-letter-sign"><b>${h(state.player?.name || '등반자')}</b></div>
      ${stationeryPrint(o.stationery)}
    </div>

    <aside class="cb-mail-facts">
      <div class="cb-mail-facts-head"><span>✦ 배달 · 곁들임 기록</span><span>${h(statusText)}</span></div>
      <div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>배달 현황</b><small>${h(via + progress)}</small></div></div></div>
      ${breakdown ? `<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>${deliv ? '부칠 때 낼 금액' : '낸 금액'} · ${h(formatCompactMoney(charge.fee))}</b><small>${h(breakdown)}</small></div></div></div>` : ''}
      ${o.extras?.item ? `<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>동봉 물건</b><small>${h(o.extras.item.name)} · 도착 시 선물 규칙 정산</small></div></div></div>` : ''}
      ${o.extras?.appointment ? `<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>약속 제안</b><small>${h(formatAppointmentDay(state, o.extras.appointment))} ${h(o.extras.appointment.slot)} · ${h(placeById[o.extras.appointment.place]?.name || o.extras.appointment.place)}</small></div></div></div>` : ''}
      ${o.extras?.apology ? '<div class="cb-mail-fact-row"><div class="cb-mail-fact-main"><div><b>사과를 담음</b><small>답장이 오면 기존 사과 규칙으로 갈등 회복</small></div></div></div>' : ''}
    </aside>

    <footer class="cb-letter-foot">
      <div class="cb-letter-foot-row">
        <div class="ds-btn-group cb-letter-acts" data-layout="hug">
          ${o.status === 'draft'
            ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-delete-draft" data-id="${h(o.id)}">보관 지우기</button>
               ${direct ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-hand-draft" data-id="${h(o.id)}"${handBlock ? ` disabled title="${h(handBlock)}"` : ''}>손으로 전하기 · ${handCost(direct.fee)}</button>` : ''}
               ${recipient?.handOnly ? '' : `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-send-draft" data-id="${h(o.id)}"${canSend ? '' : ` disabled title="${h(draftBlock)}"`}>지금 부치기 · ${h(formatCompactMoney(deliv.fee))}</button>`}`
            : replyMail
              ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-select" data-box="inbox" data-id="${h(replyMail.id)}" data-clear-filter="1">도착한 답장 보기</button>`
              : ''}
        </div>
        <span class="cb-letter-src">보낸 편지 원문은 일지에도 남는다</span>
      </div>
      ${o.status === 'draft' && (handBlock || draftBlock) ? `<p class="cb-letter-hint">${h(handBlock || draftBlock)}</p>` : ''}
    </footer>
  </div></section>`;
}

function recipientRelationship(recipient) {
  const metric = relationshipMetric(recipient);
  return [recipient.stage, metric?.text, recipient.travellingTogether && '동행 중'].filter(Boolean).join(' · ');
}

function composeFields(state, c, bagItems = fieldView(state).bag || []) {
  const allRecips = eligibleMailRecipients(state, {includeHand:true});
  const fixedList = allRecips.filter(r => r.toKind === 'fixed');
  const specialList = allRecips.filter(r => r.toKind === 'special');
  const group = c.group === 'special' && specialList.length ? 'special' : (fixedList.length ? 'fixed' : 'special');
  const list = group === 'special' ? specialList : fixedList;
  const recip = list.find(r => r.id === c.to) || list[0] || null;
  if (!recip) return {recip};
  const charLen = characterCount(String(c.text || '').trim());
  const tooShort = charLen < MAIL_LIMITS.minBody;
  const tooLong = charLen > MAIL_LIMITS.maxBody;
  const giftables = bagItems.filter(isGiftableMailItem);
  const hasExistingAppt = mailState(state).appointments.some(a => a.with === recip.id && (a.status === 'proposed' || a.status === 'confirmed'));
  return {
    fixedList, specialList, group, list, recip, giftables, hasExistingAppt, charLen, tooShort, tooLong,
    sentToday: sentCountToday(state), isFixed: recip.toKind === 'fixed', stationery: mailStationeryId(c.stationery),
  };
}

function renderCompose(state, mail, ctx, ui, fields) {
  const c = ui.compose;
  const {fixedList, specialList, group, list, recip, giftables, hasExistingAppt, charLen, tooShort, tooLong, sentToday, isFixed, stationery} = fields;
  const replySrc = c.replyTo ? mail.inbox.find(m => m.id === c.replyTo) : null;

  if (!recip) {
    return `<section class="cb-sheet" data-surface="parchment" aria-label="새 편지 쓰기"><div class="cb-sheet-in">
      <div class="cb-compose-head"><h3>새 편지 쓰기</h3><button type="button" class="ds-btn ds-btn--link cb-link" data-act="mail-compose-close">편지 보기로</button></div>
      <p class="cb-empty" style="margin-top:20px;">만난 적 있는 고정 인물이나 탑 안 특별 인물에게 편지를 쓸 수 있다. 일행이나 같은 장면에 있는 인물에게는 손으로 전할 수 있다.</p>
    </div></section>`;
  }

  const apptPlaces = isFixed ? eligibleAppointmentPlaces(state, recip.id) : [];
  const apptDays = isFixed ? eligibleAppointmentDays(state) : [];

  const selItem = giftables.find(g => g.id === c.item) || giftables[0] || null;
  const selPlace = apptPlaces.find(p => p.id === c.apptPlace) || apptPlaces[0] || null;
  const selDay = apptDays.find(d => d.day === Number(c.apptDay)) || apptDays[0] || null;
  const selSlot = MAIL_SLOTS.some(s => s.id === c.apptSlot) ? c.apptSlot : '저녁';

  return `<section class="cb-sheet" data-surface="parchment" aria-label="새 편지 쓰기"><div class="cb-sheet-in">
    <div class="cb-compose-head">
      <div><h3>${replySrc ? `${h(replySrc.from)}에게 답장` : '새 편지 쓰기'}</h3></div>
      <div class="cb-compose-head-r">
        <span>오늘 보냄 <b>${sentToday}</b> / ${MAIL_LIMITS.maxDailySend}통</span>
        <button type="button" class="ds-btn ds-btn--link cb-link" data-act="mail-compose-close">편지 보기로</button>
      </div>
    </div>

    ${replySrc ? `<details class="cb-reply-ref">
      <summary><span>받은 편지 요지 보기 (${h(formatShortDate(state, replySrc.sentAt))} · ${h(replySrc.from)})</span><span>펼치기 ▾</span></summary>
      <p>${h(mail.bodies[replySrc.id]?.gist || replySrc.envelopeDesc || '')}</p>
    </details>` : ''}

    <div class="cb-compose-field">
      <div class="cb-compose-label">
        <span>받는 이</span>
        <div class="cb-recip-groups">
          <button type="button" class="cb-recip-tab" data-act="mail-compose-group" data-id="fixed" aria-pressed="${group === 'fixed'}"${fixedList.length ? '' : ' disabled'}>고정 인물 (${fixedList.length})</button>
          <button type="button" class="cb-recip-tab" data-act="mail-compose-group" data-id="special" aria-pressed="${group === 'special'}"${specialList.length ? '' : ' disabled'}>탑 안 특별 인물 (${specialList.length})</button>
        </div>
      </div>

      <select class="ds-select cb-recip-select" data-mail-field="to" aria-label="받는 이 선택">
        ${list.map(r => `<option value="${h(r.id)}"${r.id === recip.id ? ' selected' : ''}>${h(r.name)} · ${h(recipientRelationship(r))} · ${h(r.nextGreetingLabel)}${r.awaitingReply ? ' [답장 대기]' : ''}</option>`).join('')}
      </select>

      <div class="cb-recip-card">
        ${senderAvatar(recip.name, recip.toKind, 'cb-recip-card-face', state)}
        <div class="cb-recip-card-info">
          <div><b>${h(recip.name)}</b><span>${h(recipientRelationship(recip))}</span></div>
          <small>${recip.handOnly ? '손으로 전하기만 가능' : `${h(recip.receivePlaceName)}${recip.canHand ? ' · 손으로 전하기 가능' : ''}`} · ${h(recip.nextGreetingLabel)}</small>
        </div>
      </div>
    </div>

    <div class="cb-compose-field cb-paper-field">
      <label class="sr-only" for="mail-body">본문</label>
      <div class="cb-writing-paper">
        ${stationeryPrint(stationery)}
        <textarea id="mail-body" class="ds-textarea cb-compose-textarea" data-mail-field="text" placeholder="전할 말이나 근황을 자유롭게 적는다. 본문은 답장을 쓰는 인물이 읽고, 물건·약속·사과는 아래 곁들임에서 직접 고른다.">${h(c.text || '')}</textarea>
      </div>
      <div class="cb-compose-label cb-paper-footer">
        ${stationeryPicker(stationery, state)}
        <small class="${tooShort || tooLong ? 'is-warn' : ''}" data-mail-char-count>${charLen} / ${MAIL_LIMITS.maxBody}자 (최소 ${MAIL_LIMITS.minBody}자)</small>
      </div>
    </div>

    <div class="cb-extras">
      <div class="cb-extra-item${c.noReply ? ' is-on' : ''}">
        <button type="button" class="cb-extra-toggle" data-act="mail-compose-extra" data-id="noReply" aria-pressed="${Boolean(c.noReply)}"${c.useAppt || c.useApology ? ' disabled' : ''}>
          <span><i class="cb-dia${c.noReply ? ' is-on' : ''}"></i>답장 금지</span>
          <small>${c.useAppt || c.useApology ? '약속과 사과는 답장이 필요하다' : c.noReply ? '이 편지에는 답장이 오지 않는다' : '이 편지에만 적용'}</small>
        </button>
      </div>
      <div class="cb-compose-label">
        <span>곁들임 (고정 인물만 · 게임이 정산)</span>
        <small>${isFixed ? '원하는 것만 고른다' : '탑 안 특별 인물에게는 본문만 보낸다'}</small>
      </div>

      <div class="cb-extra-item${isFixed && c.useItem ? ' is-on' : ''}">
        <button type="button" class="cb-extra-toggle" data-act="mail-compose-extra" data-id="useItem"${isFixed ? '' : ' disabled'}>
          <span><i class="cb-dia${isFixed && c.useItem ? ' is-on' : ''}"></i>① 물건 동봉</span>
          <small>${isFixed && c.useItem && selItem ? h(selItem.name) : `가방의 선물 가능한 물건 (${giftables.length}종)`}</small>
        </button>
        ${isFixed && c.useItem ? `<div class="cb-extra-body is-one">
          ${giftables.length
            ? `<label>가방에서 고르기<select class="ds-select ds-select--sm" data-mail-field="item">${giftables.map(g => `<option value="${h(g.id)}"${g.id === selItem?.id ? ' selected' : ''}>${h(g.name)} (보유 ${g.quantity})</option>`).join('')}</select></label>`
            : '<span class="cb-extra-note">가방에 동봉할 수 있는 물건이 없다.</span>'}
          <span class="cb-extra-note">편지가 닿을 때 기존 선물 규칙의 취향 점수로 정산한다. 의뢰품과 팔 수 없는 기념품은 넣지 못한다.</span>
        </div>` : ''}
      </div>

      <div class="cb-extra-item${isFixed && c.useAppt ? ' is-on' : ''}">
        <button type="button" class="cb-extra-toggle" data-act="mail-compose-extra" data-id="useAppt"${isFixed && !hasExistingAppt && !c.noReply ? '' : ' disabled'}>
          <span><i class="cb-dia${isFixed && c.useAppt ? ' is-on' : ''}"></i>② 만날 약속</span>
          <small>${c.noReply ? '답장 금지를 해제하면 선택 가능' : hasExistingAppt ? '이미 잡힌 약속이 있음' : isFixed && c.useAppt && selDay && selPlace ? `${h(selDay.shortLabel)} ${h(selSlot)} · ${h(selPlace.name)}` : '장소 · 날짜(2~14일 뒤) · 시간대'}</small>
        </button>
        ${isFixed && c.useAppt && !hasExistingAppt ? `<div class="cb-extra-body">
          <label>장소<select class="ds-select ds-select--sm" data-mail-field="apptPlace">${apptPlaces.map(p => `<option value="${h(p.id)}"${p.id === selPlace?.id ? ' selected' : ''}>${h(p.name)}</option>`).join('')}</select></label>
          <label>날짜<select class="ds-select ds-select--sm" data-mail-field="apptDay">${apptDays.map(d => `<option value="${d.day}"${d.day === selDay?.day ? ' selected' : ''}>${h(d.label)}</option>`).join('')}</select></label>
          <label>시간대<select class="ds-select ds-select--sm" data-mail-field="apptSlot">${MAIL_SLOTS.map(s => `<option value="${h(s.id)}"${s.id === selSlot ? ' selected' : ''}>${h(s.label)} (${h(s.hours)})</option>`).join('')}</select></label>
          <span class="cb-extra-note">신뢰 30부터는 평소 머무는 곳에서, 60부터는 다른 지역에서도 만날 수 있다. 38층 세 사람은 38층에서만 만난다. 약속은 인물당 한 건까지 잡을 수 있다.</span>
        </div>` : ''}
      </div>

      <div class="cb-extra-item${isFixed && c.useApology ? ' is-on' : ''}">
        <button type="button" class="cb-extra-toggle" data-act="mail-compose-extra" data-id="useApology"${isFixed && !c.noReply ? '' : ' disabled'}>
          <span><i class="cb-dia${isFixed && c.useApology ? ' is-on' : ''}"></i>③ 사과를 담는다</span>
          <small>${c.noReply ? '답장 금지를 해제하면 선택 가능' : recip.canApologize ? '풀리지 않은 갈등 있음 · 답장 시 최대 +8 회복' : '갈등 기록 없음 (선택 가능)'}</small>
        </button>
      </div>
    </div>

    ${renderMailDispatch(state, c, fields, ctx)}
  </div></section>`;
}

// 편지지를 넘길 때 본문·받는 이·곁들임 입력칸은 건드리지 않고 삯과 부치기 조건만 갱신한다.
export function renderMailDispatch(state, c, fields = composeFields(state, c), ctx = postalContext(state)) {
  const {recip, stationery, sentToday, tooShort, tooLong, charLen, isFixed, giftables, hasExistingAppt} = fields;
  if (!recip) return '';
  const destination = {to: recip.id, toKind: recip.toKind, stationery};
  const normalDeliv = computeDelivery(state, destination);
  const expressDeliv = computeDelivery(state, {...destination, express: true});
  const direct = recip.canHand ? computeDelivery(state, {...destination, hand:true}) : null;
  const exp = expressDeliv.service;
  const useHand = Boolean(direct && (c.hand || recip.handOnly));
  const useExpress = !useHand && Boolean(c.express && exp.available);
  const deliv = useHand ? direct : useExpress ? expressDeliv : normalDeliv;
  const sendNow = useHand || ctx.canSend;

  let blockReason = '';
  if (state.pendingReply) blockReason = '진행 중인 장면을 마친 뒤 편지를 부칠 수 있다.';
  else if (combatEngaged(state)) blockReason = '교전 중에는 편지를 부칠 수 없다.';
  else if (recip.awaitingReply) blockReason = `${recip.name}의 답장이 오기 전에는 한 통 더 보낼 수 없다.`;
  else if ((c.to && c.to !== recip.id) || (c.hand && !direct)) blockReason = '지금은 전할 수 없다. 받는 이와 전달 방법을 다시 확인해 줘.';
  else if (sendNow && sentToday >= MAIL_LIMITS.maxDailySend) blockReason = `하루 편지 한도(${MAIL_LIMITS.maxDailySend}통)를 모두 채웠다.`;
  else if (sendNow && (state.field.coins || 0) < deliv.fee) blockReason = useHand ? '고급 편지지 값이 부족하다.' : `우편 삯(${formatCompactMoney(deliv.fee)})이 부족하다.`;
  else if (tooShort) blockReason = `본문을 ${MAIL_LIMITS.minBody}자 이상 적어 줘 (현재 ${charLen}자).`;
  else if (tooLong) blockReason = `본문은 ${MAIL_LIMITS.maxBody}자 안으로 적어 줘 (현재 ${charLen}자).`;
  else if (isFixed && c.useItem && !giftables.length) blockReason = '가방에 동봉할 수 있는 물건이 없다.';
  else if (isFixed && c.useAppt && hasExistingAppt) blockReason = `${recip.name}과는 이미 잡힌 약속이 있다.`;

  return `<div class="cb-dispatch">
      <div class="cb-post-modes">
        ${recip.handOnly ? '' : `<button type="button" class="cb-post-mode" data-act="mail-compose-mode" data-id="normal" aria-pressed="${!useExpress && !useHand}">
          <span><span>보통 편</span><b>${renderMoney(normalDeliv.fee)}</b></span>
          <small>${h(normalDeliv.etaLabel)}</small>
        </button>
        <button type="button" class="cb-post-mode" data-act="mail-compose-mode" data-id="express" aria-pressed="${useExpress}"${exp.available ? '' : ` disabled title="${h(exp.reason)}"`}>
          <span><span>${h(exp.label)}</span><b>${renderMoney(expressDeliv.fee)}</b></span>
          <small>${h(exp.available ? (c.noReply ? '2시간 · 하루 1통' : '2시간 · 답장도 특급 · 하루 1통') : exp.reason)}</small>
        </button>`}
        ${direct ? `<button type="button" class="cb-post-mode" data-act="mail-compose-mode" data-id="hand" aria-pressed="${useHand}">
          <span><span>손으로 전하기</span><b>${direct.fee ? renderMoney(direct.fee) : '무료'}</b></span>
          <small>${recip.travellingTogether ? '같은 일행' : '같은 장면'} · 즉시 전달</small>
        </button>` : ''}
      </div>

      <div class="cb-dispatch-bar">
        <div class="cb-dispatch-eta">
          <span><b>${useHand ? handCost(deliv.fee) : sendNow ? `합계 ${renderMoney(deliv.fee)}` : '부칠 편지 보관'}</b> · ${h(deliv.etaLabel)}${c.noReply ? ' · 답장 금지' : ''}</span>
          ${!useHand && deliv.stationeryFee ? `<small>${sendNow ? h(postageBreakdown(deliv)) : `보관은 무료. 부칠 때 고급 편지지 값 ${formatCoinPhrase(deliv.stationeryFee)}을 더 낸다.`}</small>` : ''}
          <small>${useHand ? '우편 삯과 시간 소모 없이 직접 건넨다.' : sendNow ? `발신 거점 · ${h(ctx.placeLabel)} (턴·시간 소모 없음)` : '탑 밖이나 우편 거점에 가면 바로 부칠 수 있다.'}</small>
        </div>
        <button type="button" class="ds-btn ds-btn--primary ds-btn--md cb-btn is-primary" data-act="mail-compose-submit"${blockReason ? ` disabled title="${h(blockReason)}"` : ''}>
          ${useHand ? '지금 건네기' : sendNow ? `부치기 · ${h(formatCompactMoney(deliv.fee))}` : '부칠 편지로 보관'}
        </button>
      </div>
      ${blockReason ? `<p class="cb-letter-hint">${h(blockReason)}</p>` : ''}
    </div>`;
}

// 이전 저장본의 약속 안내 문구만 바꾸고 이미 정산된 기록은 유지한다.
function appointmentNote(appointment) {
  return String(appointment.note || '').replace('(호감 +2)', '(신뢰 최대 +2)');
}

function renderRightColumn(state, mail, ctx, exp) {
  const active = mail.appointments.filter(a => a.status === 'proposed' || a.status === 'confirmed');
  const past = mail.appointments.filter(a => a.status !== 'proposed' && a.status !== 'confirmed');
  const transitCount = mail.outbox.filter(o => o.status === 'transit').length;
  const draftCount = mail.outbox.filter(o => o.status === 'draft').length;
  const waitingGuild = waitingAtGuildCount(state);
  const today = state?.clock ? adventureDay(state.clock) : 0;
  const todayCal = state?.clock ? calendarDayIndex(state.clock) : 0;
  const apptBlocked = Boolean(state.pendingReply);
  const coupons = activeMailCoupons(state);

  const kraftRows = ctx.canSend
    ? [
        [placeById[state.place]?.name || '거점', `${ctx.outpostName}에서 턴과 시간 없이 부치고 받는다.`],
        ['배달 시간', '걷는 이동 시간의 3배(최소 2시간). 탑 위층은 하루~이틀.'],
        ['편지 설정', `빈도 ${mail.settings.frequency} · 기관 우편 ${mail.settings.institutions ? '켜짐' : '꺼짐'} · 개인 지침 ${mail.settings.useGuide ? '켜짐' : '꺼짐'}`],
      ]
    : [
        ['부칠 편지', '탑 안에서 쓴 편지는 보관해 두고, 0층·마을·임시 거점에서 부친다.'],
        ['도착 대기', waitingGuild ? `0층 길드 우편함에 새 편지 ${waitingGuild}통이 기다리고 있다.` : '0층 길드 우편함에 대기 중인 새 편지는 없다.'],
        ['예외 거점', '연 임시 거점, 원새벽을 만난 층, 마고 수레(부치기 동 +2), 상층 우편함'],
      ];

  if (exp.courier === 'kuduni') kraftRows.push(['쿠두니', kuduniDescription(state)]);

  return `<section class="cb-col cb-mail-side" aria-label="약속과 우편 현황">
    <div class="cb-sec"><h3>약속</h3><span class="cb-en">Appointments</span><span class="cb-cnt">진행 <b>${active.length}</b></span></div>

    <div class="cb-appt-list">
      ${active.length ? active.map(a => {
        const dDiff = state?.clock ? (appointmentCalendarDay(state.clock, a) - todayCal) : (a.day - today);
        const dLabel = dDiff <= 0 ? '오늘' : dDiff === 1 ? '내일' : `${dDiff}일 뒤`;
        const placeName = placeById[a.place]?.name || a.place;
        return `<article class="cb-appt${a.status === 'proposed' ? ' is-pending' : ''}">
          <div class="cb-appt-top">
            <span class="cb-appt-who">
              <span class="cb-appt-face">${npcPortrait(a.with, state, {size: 's'})}</span>
              <b>${h(a.with)}</b>
            </span>
            <span class="ds-badge ds-badge--status cb-appt-badge" data-tone="${a.status === 'proposed' ? 'warning' : 'success'}">${a.status === 'proposed' ? '응답 대기' : '일정 확정'}</span>
          </div>
          <div class="cb-appt-when">
            <i class="cb-dia${a.status === 'confirmed' ? ' is-on' : ''}"></i>
            <span>${h(formatAppointmentDay(state, a))} ${h(a.slot)} · ${h(placeName)}</span>
            <small>${h(dLabel)}</small>
          </div>
          <p class="cb-appt-note">${h(appointmentNote(a))}</p>
          <div class="ds-btn-group cb-appt-acts" data-layout="hug">
            ${a.status === 'proposed'
              ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="mail-appt-reply" data-id="${h(a.id)}" data-decision="declined"${apptBlocked ? ' disabled' : ''}>어렵다</button>
                 <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cb-btn is-sm is-primary" data-act="mail-appt-reply" data-id="${h(a.id)}" data-decision="confirmed"${apptBlocked ? ' disabled' : ''}>가겠다</button>`
              : ''}
            ${a.mailId ? `<button type="button" class="ds-btn ds-btn--link cb-link" style="margin-left:auto;align-self:center;" data-act="mail-select" data-box="inbox" data-id="${h(a.mailId)}" data-clear-filter="1">편지 보기</button>` : ''}
          </div>
        </article>`;
      }).join('') : '<p class="cb-empty">진행 중인 약속이 없다.</p>'}
    </div>

    ${past.length ? `<details class="cb-appt-past" data-notebook-detail="mail-past-appts">
      <summary>지난 약속 <b>${past.length}</b> ${ARROW}</summary>
      <div>${past.map(a => `<div class="cb-appt-past-row">
        <div><b>${h(a.with)}</b> · ${h(formatAppointmentDay(state, a))} ${h(a.slot)} · ${h(placeById[a.place]?.name || a.place)}</div>
        <small>${h(appointmentNote(a))}</small>
      </div>`).join('')}</div>
    </details>` : ''}

    <div class="cb-sec is-sm"><h3>오가는 우편</h3><span class="cb-en">Transit</span></div>
    <div class="cb-transit-rows">
      <div class="cb-transit-row"><span>오늘 보낸 편지</span><b>${sentCountToday(state)} / ${MAIL_LIMITS.maxDailySend}</b></div>
      <div class="cb-transit-row"><span>${h(exp.label)} (1일 1통)</span><b${exp.available ? ' class="is-em"' : ''}>${!exp.unlocked ? '미해금' : exp.usedToday ? '사용함' : `기본 삯 · ${renderMoney(exp.fee)}`}</b></div>
      <div class="cb-transit-row"><span>배달 중인 편지</span><b>${transitCount}통</b></div>
      <div class="cb-transit-row"><span>부칠 편지 (보관 중)</span><b${draftCount ? ' class="is-em"' : ''}>${draftCount}통</b></div>
      ${waitingGuild ? `<div class="cb-transit-row"><span>0층 길드 우편함 대기</span><b class="is-em">${waitingGuild}통</b></div>` : ''}
      <div class="cb-transit-row"><span>잡우편 빈도</span><b>${h(mail.settings.random || '보통')}</b></div>
      ${coupons.map(c => `<div class="cb-transit-row"><span>할인 쪽지 · ${h(placeById[c.shop]?.name || c.shop)}</span><b class="is-em">${renderMoney(c.off)} · ${Math.max(1, Math.ceil((c.until - (state.clock?.elapsedMinutes ?? 0)) / 1440))}일</b></div>`).join('')}
    </div>

    <aside class="cb-kraft" aria-label="우편 거점 안내">
      <h3>${ctx.canSend ? '지금 있는 우편 거점' : '탑 안 우편 안내'}</h3>
      <ul>${kraftRows.map(([k, v]) => `<li><b>${h(k)}</b><span>${h(v)}</span></li>`).join('')}</ul>
    </aside>
  </section>`;
}

export function bookPageFour(state, {mailUI = null, modelReady = false} = {}) {
  const mail = mailState(state);
  const ctx = postalContext(state);
  const kit = fieldView(state);
  const bagItems = kit.bag || [];
  const itemMap = new Map([...bagItems, ...(kit.shop?.items || [])].map(i => [i.id, i]));
  const itemLookup = id => itemMap.get(id) || null;
  const ui = {...defaultMailUI(), ...(mailUI || {}), compose: {...defaultMailUI().compose, ...(mailUI?.compose || {})}};
  const inboxAll = visibleInbox(state);
  const inboxList = filteredInbox(state, mail, ui, inboxAll);
  const outboxList = filteredOutbox(mail, ui);

  // 선택된 편지를 현재 필터·검색 결과와 정확히 동기화한다.
  // 단, 「안 뜯음」 필터에서 방금 막 뜯어 읽은 편지는 읽는 도중 화면이 튕기지 않도록 유지한다.
  const keepJustOpened = ui.box === 'inbox' && ui.filter === 'unread'
    && Boolean(ui.selectedId)
    && (ui.selectedId === ui.justUnsealedId || ui.selectedId === ui.unsealedRibbonId)
    && inboxAll.some(m => m.id === ui.selectedId);
  if (ui.mode === 'read') {
    if (ui.box === 'inbox') {
      if (!keepJustOpened && (!ui.selectedId || !inboxList.some(m => m.id === ui.selectedId))) {
        ui.selectedId = inboxList[0]?.id || null;
      }
    } else if (!ui.selectedId || !outboxList.some(o => o.id === ui.selectedId)) {
      ui.selectedId = outboxList[0]?.id || null;
    }
  }

  const fields = ui.mode === 'compose' ? composeFields(state, ui.compose, bagItems) : null;
  const o = !fields && ui.box === 'outbox' ? outboxList.find(x => x.id === ui.selectedId) : null;
  const m = !fields && ui.box === 'inbox' ? (keepJustOpened ? inboxAll : inboxList).find(x => x.id === ui.selectedId) : null;
  const exp = canUseExpress(state, fields?.recip?.id ?? o?.to ?? m?.from);
  let center = '';
  if (fields) {
    center = renderCompose(state, mail, ctx, ui, fields);
  } else if (ui.box === 'outbox') {
    center = o ? renderOutboxLetter(state, mail, ctx, o)
      : `<div class="cb-env-stage"><p class="cb-empty">${mail.outbox.length ? '조건에 맞는 보낸 편지가 없다.' : '아직 보낸 편지가 없다. 왼쪽 위 「+ 새 편지」로 소식을 전할 수 있다.'}</p></div>`;
  } else {
    center = !m
      ? `<div class="cb-env-stage"><p class="cb-empty">${inboxAll.length ? '현재 조건에 맞는 편지가 없다.' : waitingAtGuildCount(state) ? `도착한 편지 ${waitingAtGuildCount(state)}통이 0층 길드 우편함에서 기다리고 있다.` : '아직 도착한 편지가 없다. 왼쪽 위 「+ 새 편지」로 먼저 안부를 보내 보자.'}</p></div>`
      : m.openedAt != null ? renderOpenedLetter(state, mail, m, ui, itemLookup)
      : renderEnvelope(state, mail, m, ui, {modelReady});
  }

  return renderLeftColumn(state, mail, ctx, ui, inboxAll, inboxList, outboxList) +
    `<div class="cb-mail-stage">${center}</div>` +
    renderRightColumn(state, mail, ctx, exp);
}
