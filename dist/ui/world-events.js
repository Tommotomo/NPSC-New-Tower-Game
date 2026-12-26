// 종루 소식 · 통합 팝업 ② 「소식」 탭 (시각 몰입형 종루 첩보지 + RP 진입 보강).
// 이 파일은 그리기만 한다. 수락 · 착수 · 결말 · 설정은 현장 행동(field-action), 현장 끼어들기 · 화제 꺼내기는 장면 행동(news-rp)이다.
import {dsIcon, escapeHTML as h, icon} from './shared.js';
import {EVIDENCE_KINDS, EVIDENCE_LABEL, RUMORS_TO_FORESEE, worldEventBells, worldEventsView} from '../game/world-events.js';
import {placeThumbFor, waxSealForTemper, worldEventCompanionNote, worldEventRpHook} from '../game/world-event-rp.js';
import {weeklyScheduleModel} from '../game/weekly-schedule.js';
import {townStanding} from '../game/town-standing.js';
import {discoveredSchedules} from '../game/event-schedules.js';
import {mailAppointmentSchedules} from '../game/mail.js';
import {worldTime} from '../game/world-clock.js';
import {renderMoney} from './money.js';

const KIND_ICON = {measure: 'hand', testimony: 'chat', record: 'book'};
const disabledAttr = on => on ? ' disabled' : '';

function command(type, id, revision, inner, {className = 'news-btn', role = '', disabled = false, label = '', pressed = null} = {}) {
  let cls = className;
  if (/\bnews-btn\b/u.test(cls) && !/\bds-btn\b/u.test(cls)) {
    const variant = /\bis-primary\b/u.test(cls) ? 'ds-btn--primary'
      : /\bis-quiet\b/u.test(cls) ? 'ds-btn--ghost'
      : 'ds-btn--secondary';
    cls = `ds-btn ${variant} ds-btn--sm ${cls}`;
  }
  return '<button type="button" class="' + h(cls) + '" data-act="field-action" data-command="' + h(type) + '" data-id="' + h(id) + '" data-revision="' + h(revision) + '"' +
    (role ? ' data-role="' + h(role) + '"' : '') + (label ? ' aria-label="' + h(label) + '"' : '') + (pressed === null ? '' : ' aria-pressed="' + pressed + '"') +
    ' data-popover-stay' + disabledAttr(disabled) + '>' + inner + '</button>';
}

export function standingMarks(level) {
  return '<span class="news-standing-dia" aria-hidden="true">' + [1, 2, 3].map(i => '<i' + (i <= level ? ' class="f"' : '') + '></i>').join('') + '</span>';
}

function ticks(card) {
  if (card.ticks.paused) return '<span class="news-ticks is-paused">' + icon('pause') + h(card.ticks.label) + '</span>';
  if (!card.ticks.total) return '';
  return '<span class="news-ticks' + (card.climax.open && card.climax.clocked ? ' is-now' : '') + '" title="' + h(card.ticks.label) + '"><span aria-hidden="true">' +
    Array.from({length: card.ticks.total}, (_, i) => '<i' + (i < card.ticks.filled ? ' class="f"' : '') + '></i>').join('') + '</span><small>' + h(card.ticks.label) + '</small></span>';
}

function tags(card) {
  return '<span class="ds-badge ds-badge--status news-tag" data-category="' + h(card.category) + '">' + h(card.categoryLabel) + '</span>' +
    '<span class="ds-badge ds-badge--status news-tag is-temper" data-temper="' + h(card.temper.id) + '" title="' + h(card.temper.note) + '">' + h(card.temper.label) + '</span>' +
    (card.isHomeCity ? '<span class="ds-badge ds-badge--status news-tag is-home" data-tone="info">내 주거 도시</span>' : '') +
    (card.seasonal ? '<span class="ds-badge ds-badge--status news-tag is-season" data-tone="warning">절기 · ' + h(card.season) + '</span>' : '') +
    (card.far ? '<span class="ds-badge ds-badge--status news-tag is-far">먼 소식</span>' : '') +
    (card.here ? '<span class="ds-badge ds-badge--status news-tag is-here" data-tone="success">이곳</span>' : '');
}

// 펼친 카드 상단의 시네마틱 마을 파노라마 + 밀랍 봉인 헤더
function dossierHero(card, {isClimax = false, roleLabel = ''} = {}) {
  const thumb = placeThumbFor(card.place);
  const wax = waxSealForTemper(card.temper?.id, isClimax);
  const climaxPill = isClimax
    ? '<span class="news-hero-pill is-climax">' + icon('bell') + h(card.ticks.label || '지금 절정') + '</span>'
    : card.climax?.clocked
      ? '<span class="news-hero-pill is-clock">' + icon('bell') + h(card.climax.when) + ' 절정</span>'
      : '<span class="news-hero-pill">느긋한 사건</span>';
  return '<div class="news-hero">' +
    '<img class="news-hero-img" src="' + h(thumb) + '" alt="' + h(card.placeName) + '" loading="lazy">' +
    '<div class="news-hero-scrim" aria-hidden="true"></div>' +
    '<div class="news-hero-top"><span class="news-hero-cat">' + h(card.categoryLabel) + '</span>' + climaxPill + '</div>' +
    '<img class="news-hero-wax" src="' + h(wax) + '" alt="" aria-hidden="true">' +
    '<div class="news-hero-bottom">' +
      '<div class="news-hero-meta">' + icon('pin') + '<span>' + h(card.placeName) + (card.climax?.where ? ' · ' + h(card.climax.where) : '') + '</span>' +
        (roleLabel ? '<span>·</span><b>' + h(roleLabel) + '</b>' : '') + '</div>' +
      '<strong class="news-hero-title">' + h(card.title) + '</strong>' +
    '</div>' +
  '</div>';
}

// 현장 대사 훅 + 대립 저울 + 동료 초상화 말풍선
function rpStoryBlock(state, card, {showCompanion = true} = {}) {
  const hook = worldEventRpHook({id: card.archetypeId, title: card.title, omen: card.omen, notice: card.notice});
  const quoteHTML = hook.quote
    ? '<blockquote class="news-quote"><span class="news-quote-mark" aria-hidden="true">“</span><p class="news-quote-line">' + h(hook.quote.replace(/^“|”$/gu, '')) + '</p>' +
      (hook.sceneLine ? '<p class="news-quote-scene">' + h(hook.sceneLine) + '</p>' : '') + '</blockquote>'
    : '';
  const sidesHTML = hook.sides?.length >= 2
    ? '<div class="news-scales" role="group" aria-label="맞선 두 입장">' +
        '<div class="news-side is-left"><strong>' + h(hook.sides[0].label) + '</strong>' + (hook.sides[0].detail ? '<small>' + h(hook.sides[0].detail) + '</small>' : '') + '</div>' +
        '<span class="news-scales-mid" aria-hidden="true">' + dsIcon('scale', {size: 'xs'}) + '</span>' +
        '<div class="news-side is-right"><strong>' + h(hook.sides[1].label) + '</strong>' + (hook.sides[1].detail ? '<small>' + h(hook.sides[1].detail) + '</small>' : '') + '</div>' +
      '</div>'
    : '';
  const companion = showCompanion ? worldEventCompanionNote(state, card) : null;
  const companionHTML = companion
    ? '<div class="news-pal">' +
        (companion.portrait ? '<img class="news-pal-img" src="' + h(companion.portrait) + '" alt="' + h(companion.name) + '" loading="lazy">' : '<span class="news-pal-fallback" aria-hidden="true">' + h(companion.name.slice(0, 1)) + '</span>') +
        '<div class="news-pal-body"><div class="news-pal-head"><b>' + h(companion.name) + '</b><span>' + h(companion.roleTag) + '</span></div><p>' + h(companion.line) + '</p></div>' +
      '</div>'
    : '';
  return quoteHTML + sidesHTML + companionHTML;
}

// RP 장면 진입 단추 줄
function rpActionsRow(state, card, {mode = 'active'} = {}) {
  const busy = Boolean(state.pendingReply);
  const pal = worldEventCompanionNote(state, card);
  const talkLabel = pal ? pal.name + '과 화제 꺼내기 (RP)' : '이 소식으로 대화 꺼내기 (RP)';
  if (mode === 'climax') {
    return '<div class="ds-btn-group news-rp-row" data-layout="hug">' +
      '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm news-rp-btn is-primary" data-act="news-rp" data-id="' + h(card.id) + '" data-mode="climax" data-turn="' + h(state.turn) + '"' + disabledAttr(busy) + '>' +
        icon('star') + '<span>절정 현장에서 롤플레이로 결말 짓기 (RP)</span></button>' +
    '</div>';
  }
  if (mode === 'open') {
    return '<div class="ds-btn-group news-rp-row" data-layout="' + (card.here ? 'equal' : 'hug') + '">' +
      // 버튼 순서 규칙: 왼쪽 보조 · 오른쪽 실행(주 버튼)
      '<button type="button" class="ds-btn ' + (card.here ? 'ds-btn--secondary' : 'ds-btn--primary is-primary') + ' ds-btn--sm news-rp-btn" data-act="news-rp" data-id="' + h(card.id) + '" data-mode="talk" data-turn="' + h(state.turn) + '"' + disabledAttr(busy) + '>' +
        icon('chat') + '<span>' + h(talkLabel) + '</span></button>' +
      (card.here
        ? '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm news-rp-btn is-primary" data-act="news-rp" data-id="' + h(card.id) + '" data-mode="enter" data-turn="' + h(state.turn) + '"' + disabledAttr(busy) + '>' + icon('chat') + '<span>현장에 가 보기 (RP)</span></button>'
        : '') +
    '</div>';
  }
  const talkBtn = '<button type="button" class="ds-btn ' + (card.here ? 'ds-btn--secondary' : 'ds-btn--primary is-primary') + ' ds-btn--sm news-rp-btn" data-act="news-rp" data-id="' + h(card.id) + '" data-mode="talk" data-turn="' + h(state.turn) + '"' + disabledAttr(busy) + '>' +
    icon('chat') + '<span>' + h(talkLabel) + '</span></button>';
  // 버튼 순서 규칙: 왼쪽 보조 · 오른쪽 실행(주 버튼)
  return '<div class="ds-btn-group news-rp-row" data-layout="equal">' +
    (card.here
      ? talkBtn + '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm news-rp-btn is-primary" data-act="news-rp" data-id="' + h(card.id) + '" data-mode="enter" data-turn="' + h(state.turn) + '"' + disabledAttr(busy) + '>' + icon('chat') + '<span>현장에 끼어들기 (RP)</span></button>'
      : '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm news-rp-btn" data-act="map-focus-here" data-id="' + h(card.place) + '">' + icon('pin') + '<span>' + h(card.placeName) + ' 길 보기</span></button>' + talkBtn) +
  '</div>';
}

// 측정 · 증언 · 기록 근거 인장 타일 보드
function evidenceStamps(card) {
  const allThree = EVIDENCE_KINDS.every(kind => (card.evidence[kind] || 0) > 0);
  const tiles = EVIDENCE_KINDS.map(kind => {
    const value = card.evidence[kind] || 0;
    const mine = card.role?.kind === kind;
    return '<div class="news-stamp' + (value ? ' is-done' : '') + (mine ? ' is-mine' : '') + '"' + (mine ? ' title="내 역할이 잘 모으는 근거"' : '') + '>' +
      '<span class="news-stamp-ic">' + icon(KIND_ICON[kind]) + '</span>' +
      '<b>' + h(EVIDENCE_LABEL[kind]) + ' <span>' + h(value) + '</span></b>' +
      '<small>' + (value ? '인장 확보' + (mine ? ' · 내 역할' : '') : mine ? '내 역할 강점' : '미확보') + '</small>' +
    '</div>';
  }).join('');
  return '<div class="news-stamps-wrap">' +
    '<div class="news-stamps-hd"><b class="news-k">수집한 근거 인장</b>' +
      (card.here ? '<button type="button" class="news-jump-explore" data-jump-tab="explore">' + icon('compass') + '둘러보기에서 근거 찾기 →</button>' : '') +
    '</div>' +
    '<div class="news-evidence" role="group" aria-label="모은 근거">' + tiles + '</div>' +
    (allThree ? '<p class="news-seal-unlock">' + icon('star') + '측정 · 증언 · 기록 완비 — 숨은 결말 봉인 해제!</p>' : '') +
  '</div>';
}

function routesHTML(card) {
  const rows = card.routes.map(route =>
    '<li class="news-route' + (route.done ? ' is-done' : '') + (route.roleFit ? ' is-fit' : '') + '"><span class="news-route-kind">' + h(route.kindLabel) + '</span>' +
    '<span class="news-route-text"><span>' + h(route.see) + '</span><small>' + h(route.wayLabel) + (route.item ? ' · ' + h(route.itemName) + ' (가방 ' + h(route.have) + ')' : '') +
    (route.roleFit && !route.done ? ' · 역할이 맞음' : '') + '</small></span><span class="news-route-note">' + (route.done ? icon('check') : '') + h(route.note) + '</span></li>').join('');
  return '<details class="news-routes-fold"' + (card.here ? ' open' : '') + '><summary class="news-k">찾을 곳 (' + h(card.routes.filter(r => r.done).length) + ' / ' + h(card.routes.length) + ')</summary><ul class="news-routes">' + rows + '</ul>' +
    (card.here ? '<p class="news-hint">' + icon('compass') + '둘러보기 탭에서 한 바퀴 돌면 근거가 눈에 띈다.</p>'
      : '<p class="news-hint">' + icon('pin') + h(card.placeName) + '에 가서 둘러봐야 근거를 모을 수 있다.</p>') + '</details>';
}

function endingsHTML(card, view) {
  const busy = view.busy;
  const blocked = card.settle?.blocked || '';
  const buttons = card.endings.map(ending => {
    const off = busy || Boolean(blocked) || !ending.unlocked;
    const sub = ending.free ? '근거 없이도 고를 수 있다' : ending.unlocked ? (ending.needsText ? '근거 · ' + ending.needsText : '') : '모자람 · ' + ending.missingText;
    return command('wev-step', card.id, view.revision,
      '<strong>' + (ending.hidden ? icon('star') : '') + h(ending.label) + '</strong><small>' + h(sub) + '</small>', {
        className: 'news-ending' + (ending.unlocked ? '' : ' is-locked') + (ending.hidden ? ' is-hidden' : ''), role: ending.id, disabled: off,
        label: card.title + ' 결말 · ' + ending.label + (ending.unlocked ? '' : ' (잠김)'),
      });
  }).join('');
  return '<div class="news-block"><b class="news-k">결말 정산 · ' + h(card.settle.minutes) + '분</b><div class="news-endings">' + buttons + '</div>' +
    (blocked ? '<p class="news-hint is-wait">' + h(blocked) + '</p>' : '') +
    (card.chosenBefore ? '<p class="news-hint">예전에 고른 길 「' + h(card.chosenBefore) + '」은 근거 없이도 열려 있다.</p>' : '') + '</div>';
}

function acceptedCard(state, card, view, open) {
  const role = card.role;
  const isClimaxNow = Boolean(card.climax.open && card.climax.clocked && card.started);
  const thumb = placeThumbFor(card.place);
  const head = '<summary><div class="news-sum-row"><img class="news-sum-thumb" src="' + h(thumb) + '" alt="" aria-hidden="true">' +
    '<div class="news-sum-text"><span class="news-line">' + tags(card) + ticks(card) + '</span><span class="news-title">' + h(card.title) + '</span>' +
    '<span class="news-sub">' + h(card.placeName) + ' · ' + h(role.label) + (card.status === 'lapsed' ? ' · 절정을 놓쳤다' : '') + '</span></div></div></summary>';
  const parts = [];
  if (card.status === 'lapsed') {
    parts.push('<p class="news-hint is-wait">절정이 지나 사건은 등반자 없이 결말을 맞았다. 해 둔 몫으로 늦은 결말을 받을 수 있다(결말 XP 절반).</p>');
    parts.push('<div class="news-actions">' + (card.late ? command('wev-late', card.id, view.revision, '늦은 결말 받기', {className: 'news-btn is-primary', disabled: view.busy}) : '') +
      command('wev-abandon', card.id, view.revision, '손 떼기', {className: 'news-btn is-quiet', disabled: view.busy}) + '</div>');
    return '<details class="news-card is-active is-lapsed" name="news-card" data-news-card="' + h(card.id) + '"' + (open ? ' open' : '') + '>' + head + '<div class="news-body">' + parts.join('') + '</div></details>';
  }
  parts.push(dossierHero(card, {isClimax: isClimaxNow, roleLabel: role.label}));
  parts.push(rpStoryBlock(state, card, {showCompanion: true}));
  parts.push(rpActionsRow(state, card, {mode: isClimaxNow && card.here ? 'climax' : 'active'}));
  parts.push('<p class="news-role"><b>내 역할</b>' + h(role.label) + ' — ' + h(role.summary) + '<small>' + h(role.kindLabel) + '을 잘 모은다</small></p>');
  parts.push('<p class="news-climax' + (isClimaxNow ? ' is-now' : '') + '">' + icon('bell') + '<b>절정</b><span>' + h(card.climax.text) + '</span></p>');
  if (card.nominated && card.nominated.role === role.id) parts.push('<p class="news-hint is-nominated">' + icon('star') + h(card.nominated.person) + '의 지명 부탁 · 결말을 내면 +25 XP</p>');
  if (card.start) {
    parts.push('<div class="news-block"><b class="news-k">착수</b><p class="news-goal">' + h(card.start.goal) + '</p>' +
      '<div class="news-actions">' + command('wev-step', card.id, view.revision, '버튼으로 착수 · ' + h(card.start.minutes) + '분', {className: 'news-btn is-primary', disabled: view.busy || Boolean(card.start.blocked)}) + '</div>' +
      (card.start.blocked ? '<p class="news-hint is-wait">' + h(card.start.blocked) + '</p>' : '') + '</div>');
  } else {
    parts.push(evidenceStamps(card));
    parts.push(routesHTML(card));
    parts.push(endingsHTML(card, view));
  }
  parts.push('<div class="news-foot"><span>' + (card.reward.coins ? renderMoney(card.reward.coins) + ' · ' : '') + '근거마다 ' + h(card.reward.evidenceXp) + ' XP · 결말 100 XP</span>' +
    command('wev-abandon', card.id, view.revision, '손 떼기', {className: 'news-btn is-quiet', disabled: view.busy}) + '</div>');
  return '<details class="news-card is-active' + (isClimaxNow ? ' is-climax-now' : '') + '" name="news-card" data-news-card="' + h(card.id) + '"' + (open ? ' open' : '') + '>' + head + '<div class="news-body">' + parts.join('') + '</div></details>';
}

function openCard(state, card, view, open, {foreseen = false} = {}) {
  const off = view.busy || !view.canAccept;
  const thumb = placeThumbFor(card.place);
  const wax = waxSealForTemper(card.temper?.id, false);
  const hook = worldEventRpHook({id: card.archetypeId, title: card.title, omen: card.omen, notice: card.notice});
  const roles = card.roles.map(role => command('wev-accept', card.id, view.revision,
    '<strong>' + h(role.label) + (role.nominated ? ' ' + icon('star') : '') + '</strong><small>' + h(role.summary) + ' · ' + h(role.kindLabel) + '을 잘 모은다</small>', {
      className: 'news-role-btn' + (role.nominated ? ' is-nominated' : ''), role: role.id, disabled: off, label: card.title + ' · ' + role.label + ' 역할로 수락',
    })).join('');
  const head = '<summary><div class="news-sum-row">' +
    '<div class="news-sum-media"><img class="news-sum-thumb" src="' + h(thumb) + '" alt="" loading="lazy"><img class="news-sum-wax" src="' + h(wax) + '" alt="" aria-hidden="true"></div>' +
    '<div class="news-sum-text"><span class="news-line">' + tags(card) + ticks(card) + '</span><span class="news-title">' + h(card.title) + '</span>' +
    (hook.quote ? '<span class="news-sum-quote">' + h(hook.quote) + '</span>' : '') +
    '<span class="news-sub">' + h(card.placeName) + ' · ' + h(card.startLabel) + '–' + h(card.endLabel) + (foreseen ? ' · 내일 종이 울린다' : ' · 남은 ' + h(card.daysLeft) + '일') + '</span></div></div></summary>';
  const parts = [];
  parts.push(dossierHero(card));
  if (foreseen) parts.push('<p class="news-hint is-nominated">' + icon('star') + '소문 조각 ' + RUMORS_TO_FORESEE + '개를 모아 먼저 알아챘다. 지금 나서면 증언 하나를 들고 시작한다.</p>');
  else if (card.rumors) parts.push('<p class="news-hint">소문 조각 ' + h(card.rumors) + ' / ' + RUMORS_TO_FORESEE + ' · 다 모으고 수락하면 증언 하나를 들고 시작한다.</p>');
  if (card.follows) parts.push('<p class="news-follows"><b>앞선 일' + (card.chainAct >= 2 ? ' · 연쇄 ' + card.chainAct + '막' : '') + '</b>' + h(card.follows.dateLabel) + ' 「' + h(card.follows.title) + '」 · ' + h(card.follows.line) + '</p>');
  parts.push(rpStoryBlock(state, card, {showCompanion: true}));
  parts.push(rpActionsRow(state, card, {mode: 'open'}));
  parts.push('<p class="news-notice">' + h(card.notice) + '</p>');
  parts.push('<p class="news-omen"><b>징후</b>' + h(card.omen) + '</p>');
  parts.push('<p class="news-climax">' + icon('bell') + '<b>절정</b><span>' + h(card.climax.clocked ? card.climax.text : '정해진 때가 없다 · ' + card.climax.where) + '</span></p>');
  if (card.nominated) parts.push('<p class="news-hint is-nominated">' + icon('star') + h(card.nominated.person) + '이(가) 「' + h(card.nominated.roleLabel) + '」을 직접 맡겼다. 동네 사람에게 오는 지명 부탁이다.</p>');
  parts.push('<div class="news-roles" role="group" aria-label="' + h(card.title) + ' 참여 역할"><b class="news-k">역할을 골라 수락</b>' + roles + '</div>');
  if (!view.canAccept) parts.push('<p class="news-hint is-wait">사건은 동시에 ' + h(view.acceptedLimit) + '건까지 참여할 수 있다.</p>');
  if (!foreseen) {
    parts.push('<div class="news-foot"><span>' + (card.reward.coins ? renderMoney(card.reward.coins) + ' · ' : '') + '근거마다 25 XP · 결말 100 XP</span><span class="news-foot-actions">' +
      command('wev-watch', card.id, view.revision, card.watching ? '관심 거두기' : '관심 두기', {className: 'news-btn is-quiet', pressed: card.watching, disabled: view.busy}) +
      command('wev-hide', card.id, view.revision, '숨기기', {className: 'news-btn is-quiet', disabled: view.busy}) + '</span></div>');
  }
  return '<details class="news-card" name="news-card" data-news-card="' + h(card.id) + '"' + (open ? ' open' : '') + '>' + head + '<div class="news-body">' + parts.join('') + '</div></details>';
}

// ── 기존 「오늘」 12시간 계산 (호환 export 유지) ──
const TODAY_SPAN = 720;
export function todayItems(state, view) {
  const t = worldTime(state);
  const now = t.hour * 60 + t.minute;
  const from0 = Math.floor(t.hour / 3) * 180 - now;
  const items = [];
  for (const card of view.accepted) {
    if (card.climax?.clocked && !card.climax.missed && Number.isFinite(card.climax.startIn)) {
      items.push({kind: 'news', label: card.title, from: card.climax.startIn, to: card.climax.startIn + card.climax.length, ref: card});
    }
  }
  for (const row of discoveredSchedules(state)) {
    if (row.complete) continue;
    const length = row.end - row.start;
    const from = row.open ? row.start - now : row.nextMinutes;
    if (from === null || from === undefined) continue;
    items.push({kind: 'schedule', label: row.name, from, to: from + length, ref: row});
  }
  for (const row of mailAppointmentSchedules(state)) {
    if (!Number.isFinite(row.dayOffset)) continue;
    const from = row.dayOffset * 1440 + row.startHour * 60 - now;
    items.push({kind: 'mail', label: row.with, from, to: row.dayOffset * 1440 + row.endHour * 60 - now, ref: row});
  }
  const shown = items.filter(item => item.to > from0 && item.from < from0 + TODAY_SPAN).sort((a, b) => a.from - b.from).slice(0, 5);
  let clash = null;
  for (const item of shown) {
    const together = shown.filter(other => other.from <= item.from && item.from < Math.max(other.to, other.from + 1)).length;
    if (together >= 2 && (!clash || together > clash.count)) clash = {count: together, at: item.from, until: Math.min(...shown.filter(o => o.from <= item.from && item.from < o.to).map(o => o.to))};
  }
  return {now, from0, items: shown, clash, hours: [0, 3, 6, 9, 12].map(step => (Math.floor(t.hour / 3) * 3 + step) % 24)};
}

// 소식 탭 최상단의 컴팩트 「이번 주 다가오는 때」 띠 — 누르면 「일정표」 탭의 해당 칸으로 직행한다.
function weekRibbonHTML(state, view) {
  const model = weeklyScheduleModel(state, view);
  const head = '<div class="news-week-hd"><h3 class="news-hd">' + icon('calendar') + '이번 주 다가오는 때</h3>' +
    '<button type="button" class="news-week-more" data-jump-tab="schedule">일주일 시간표 전체 →</button></div>';
  if (!model.upcomingSummary.length) {
    return '<section class="news-today is-empty" aria-label="이번 주 다가오는 때">' + head +
      '<p class="ds-empty ds-empty--inline news-empty-line">앞으로 일주일 동안 잡힌 때가 없다.</p></section>';
  }
  const cards = model.upcomingSummary.map(item => {
    const day = model.days[item.dayIdx];
    const when = item.openNow ? '지금 열림!' : (item.dayIdx === 0 ? '오늘 ' : item.dayIdx === 1 ? '내일 ' : day.date + ' ') + item.startClock;
    const media = item.avatar
      ? '<img class="news-week-avatar" src="' + h(item.avatar) + '" alt="" aria-hidden="true">'
      : '<img class="news-week-thumb" src="' + h(item.thumb) + '" alt="" aria-hidden="true">';
    return '<button type="button" class="news-week-chip ev-' + h(item.kind) + '" data-jump-ev="' + h(item.id) + '" title="' + h(item.title + ' · ' + item.placeName) + '">' +
      media +
      '<span class="news-week-text"><small>' + h(when) + '</small><b>' + h(item.short) + '</b></span></button>';
  }).join('');
  return '<section class="news-today news-week-ribbon" aria-label="이번 주 다가오는 때">' + head + '<div class="news-week-grid">' + cards + '</div></section>';
}

// 여파는 둘러보기 탭에서 기척으로 본다. 여기서는 시각 배너로 곧장 둘러보기 탭으로 연결한다.
function aftermathBannerHTML(view) {
  if (!view.here.aftermath.length) return '';
  const first = view.here.aftermath[0];
  const thumb = placeThumbFor(view.here.place);
  return '<button type="button" class="news-after-banner" data-jump-tab="explore" title="둘러보기 탭에서 보기">' +
    '<img class="news-after-bg" src="' + h(thumb) + '" alt="" aria-hidden="true">' +
    '<span class="news-after-scrim" aria-hidden="true"></span>' +
    '<span class="news-after-body"><small>' + icon('repeat') + '이곳의 여파 · ' + h(view.here.aftermath.length) + '건</small>' +
      '<strong>「' + h(first.title) + '」 이후의 거리</strong>' +
      '<span>' + h(first.cue?.see || '결말 뒤의 기척이 거리에 남아 있다.') + '</span></span>' +
    '<span class="news-after-go">' + icon('compass') + '둘러보기 →</span></button>';
}

function chronicleHTML(view) {
  if (!view.chronicle.length) return '<p class="ds-empty ds-empty--inline news-empty-line">아직 결말이 난 사건이 없다.</p>';
  const rows = [...view.chronicle].sort((a, b) => Number(b.watched || b.completed) - Number(a.watched || a.completed)).slice(0, 40);
  return '<ol class="news-chronicle">' + rows.map(row =>
    '<li' + (row.completed ? ' data-completed="true"' : '') + '>' +
      '<img class="news-chron-thumb" src="' + h(placeThumbFor(row.place)) + '" alt="" loading="lazy">' +
      '<div class="news-chron-body"><div class="news-chron-top"><strong>' + h(row.title) + '</strong><span class="news-date">' + h(row.dateLabel) + '</span></div>' +
      '<small>' + h(row.categoryLabel) + ' · ' + h(row.placeName) + (row.watched ? ' · 관심 둔 소식' : '') + '</small><p>' + h(row.line) + '</p>' +
      (row.involvement ? '<p class="news-involve">' + h(row.involvement) + '</p>' : '') + '</div></li>'
  ).join('') + '</ol>';
}

function settingsHTML(view) {
  const toggle = (key, on, label, note) => '<div class="news-setting"><div><strong>' + h(label) + '</strong><small>' + h(note) + '</small></div>' +
    command('wev-setting', key + ':' + (on ? '0' : '1'), view.revision, on ? '켜짐' : '꺼짐', {className: 'news-switch', pressed: on, disabled: view.busy, label: label + (on ? ' 끄기' : ' 켜기')}) + '</div>';
  const chips = (rows, aria) => '<div class="ds-chip-group news-chips" role="group" aria-label="' + h(aria) + '">' + rows.join('') + '</div>';
  return '<div class="news-settings">' +
    '<div class="news-setting is-stack"><div><strong>새 소식 빈도</strong><small>게임 날짜 기준. 끄면 새 사건이 생기지 않고 참여 중인 사건은 남는다.</small></div>' +
    chips(view.cadences.map(row => command('wev-setting', 'cadence:' + row.value, view.revision, h(row.label), {className: 'ds-chip ds-chip--sm news-chip', pressed: row.active, disabled: view.busy || row.active, label: '새 소식 ' + row.label})), '새 소식 빈도') + '</div>' +
    '<div class="news-setting is-stack"><div><strong>받을 분류</strong><small>끈 분류는 다음 소식부터 빠진다.</small></div>' +
    chips(view.categories.map(row => command('wev-setting', 'category:' + row.id + ':' + (row.enabled ? '0' : '1'), view.revision, h(row.label), {className: 'ds-chip ds-chip--sm news-chip', pressed: row.enabled, disabled: view.busy})), '받을 소식 분류') + '</div>' +
    toggle('paused', view.settings.paused, '시계 멈춤', '켜면 모든 사건이 느긋하게 돈다. 절정 시각이 없고, 수락한 사건은 손을 뗄 때까지 결말을 기다린다.') +
    toggle('rumors', view.settings.rumors, '배경 소문', '켜면 지금 있는 곳의 수락하지 않은 사건이 주변 사람의 잡담 한 줄로만 장면에 들린다.') + '</div>';
}

export function newsPopupContents(state, action = 'discover-city') {
  if (!state?.field || !state.clock) return '<p class="ds-empty ds-empty--inline news-empty-line">아직 종루 소식이 닿지 않았다.</p>';
  const view = worldEventsView(state);
  const standing = townStanding(state);
  const status = '<p class="news-status"><span class="news-where">' + h(view.here.placeName) + '</span>' +
    (standing.count || standing.level ? '<span class="news-standing" title="' + h(standing.next ? '다음 「' + standing.next.label + '」까지 한 일 ' + standing.next.left + (standing.next.newsLeft ? ' · 소식 결말 ' + standing.next.newsLeft : '') : '') + '">' + standingMarks(standing.level) + h(standing.label) + '</span>' : '') +
    '<span class="news-when">' + h(view.dateLabel) + ' · 참여 ' + h(view.activeCount) + ' / ' + h(view.acceptedLimit) + '</span></p>';
  const parts = [status, weekRibbonHTML(state, view)];
  if (view.accepted.length) {
    const first = view.accepted.find(card => card.here) || view.accepted[0];
    parts.push('<section class="news-group" aria-label="참여 중"><h3 class="news-hd">참여 중<span>' + h(view.activeCount) + ' / ' + h(view.acceptedLimit) + '</span></h3>' +
      view.accepted.map(card => acceptedCard(state, card, view, card === first)).join('') + '</section>');
  }
  if (view.foreseen.length) {
    parts.push('<section class="news-group" aria-label="먼저 알아챈 소식"><h3 class="news-hd">먼저 알아챈 소식</h3>' +
      view.foreseen.map(card => openCard(state, card, view, false, {foreseen: true})).join('') + '</section>');
  }
  if (view.open.length) {
    parts.push('<section class="news-group" aria-label="새 소식"><h3 class="news-hd">새 소식<span>' + h(view.open.length) + '건</span></h3>' +
      view.open.map((card, index) => openCard(state, card, view, !view.accepted.length && index === 0)).join('') + '</section>');
  } else {
    parts.push('<p class="ds-empty ds-empty--inline news-empty-line">' + (view.enabled ? '지금 종루에 걸린 새 소식은 없다. 며칠 지나면 다음 종이 울린다.' : '새 소식 받기가 꺼져 있다. 아래 소식 설정에서 다시 켤 수 있다.') + '</p>');
  }
  parts.push(aftermathBannerHTML(view));
  parts.push('<details class="news-more"><summary>연대기 · 지난 소식 ' + h(view.chronicle.length) + '건</summary>' + chronicleHTML(view) + '</details>');
  if (view.hidden.length) {
    parts.push('<details class="news-more"><summary>숨긴 소식 ' + h(view.hidden.length) + '건</summary><ul class="news-hidden">' + view.hidden.map(card =>
      '<li><span>' + h(card.title) + ' <small>' + h(card.placeName) + ' · 남은 ' + h(card.daysLeft) + '일</small></span>' +
      command('wev-unhide', card.id, view.revision, '다시 보기', {className: 'news-btn is-quiet', disabled: view.busy}) + '</li>').join('') + '</ul></details>');
  }
  parts.push('<details class="news-more"><summary>소식 설정</summary>' + settingsHTML(view) + '</details>');
  return '<div class="news" data-news>' + parts.filter(Boolean).join('') + '</div>';
}

// 장면 위 종소리 한 줄. 새 소식은 「알겠다」로 접고, 절정은 결말을 고를 때까지 남는다.
export function newsBellBanner(state) {
  const bells = worldEventBells(state);
  const parts = [];
  for (const card of bells.climax) {
    parts.push('<div class="scene-mail-banner news-bell is-climax" role="status"><span>' + icon('bell') + ' 종루에서 종이 길게 울린다 — 「' + h(card.title) + '」 절정, ' + h(card.climax.relative) + '. 결말을 고를 때다.</span>' +
      '<div class="ds-btn-group scene-mail-banner-actions" data-layout="hug">' +
      '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm scene-mail-banner-btn" data-scene-popup="schedule" aria-haspopup="dialog">일정표</button>' +
      '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm scene-mail-banner-btn" data-scene-popup="news" aria-haspopup="dialog">소식 보기</button></div></div>');
  }
  if (bells.fresh) {
    const off = state.pendingReply ? ' disabled' : '';
    parts.push('<div class="scene-mail-banner news-bell" role="status"><span>' + icon('bell') + ' 종루에서 종이 세 번 울린다 — 「' + h(bells.fresh.title) + '」</span>' +
      '<div class="ds-btn-group scene-mail-banner-actions" data-layout="hug">' +
      '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm scene-mail-banner-btn" data-act="field-action" data-command="wev-heard" data-id="' + h(bells.fresh.id) + '" data-revision="' + h(bells.revision) + '"' + off + '>알겠다</button>' +
      '<button type="button" class="ds-btn ds-btn--primary ds-btn--sm scene-mail-banner-btn" data-scene-popup="news" aria-haspopup="dialog">소식 보기</button></div></div>');
  }
  return parts.join('');
}

// 소식 단추에 다는 점: 아직 듣지 않은 새 소식 수, 또는 지금 열린 절정.
export function newsTriggerBadge(state) {
  if (!state?.field?.worldEvents || !state.clock) return null;
  const bells = worldEventBells(state);
  if (bells.climax.length) return {text: '!', now: true};
  const view = worldEventsView(state);
  return view.unheard ? {text: String(view.unheard), now: false} : null;
}

// 수첩 · 다른 화면이 쓰는 짧은 요약.
export function worldEventsTitle(state) {
  const view = worldEventsView(state);
  return {title: '종루 소식', sub: '등반 ' + view.day + '일차 · ' + view.dateLabel + ' · 참여 ' + view.activeCount + ' / ' + view.acceptedLimit + ' · 새 소식 ' + view.open.length + '건'};
}
