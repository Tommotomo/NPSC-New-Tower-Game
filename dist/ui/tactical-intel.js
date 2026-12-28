import {placeById} from '../game/data.js';
import {fieldView} from '../game/field-kit.js';
import {canEnterFloor} from '../game/tower-db.js';
import {isCampaignOpening} from '../game/campaign-opening.js';
import {extraNpcPortrait,localNpcPortrait,npcPortraitUrl,towerNpcBannerFocus} from '../game/portraits.js';
import {canSeparateIre,npcPortraitLevel,partyAdmission,travelPartner,withTravelPartners} from '../game/party.js';
import {companionHealth} from '../game/party-health.js';
import {npcProgress} from '../game/npc-progression.js';
import {presenceStatusData} from './status-data.js';
import {affinityReading} from './affinity.js';
import {cityNpc,metCityNpc} from '../game/city-npcs.js';
import {castCurrentJobLabel, castPerson} from '../game/cast-library.js';
import {actionButton, dsIcon, escapeHTML as h, themeLabel} from './shared.js';
import {normalizeCurrencyText} from './money.js';
import {classifyNotice, NOTICE_CATEGORY_LABELS, normalizeNoticeBadge, openNoticeCenterFromToast, recordRuntimeNotice} from './notice-center.js';

const presenceLabels = {party:'파티원', npc:'현장 NPC', extra:'엑스트라'};
const presenceOrder = {party:0, npc:1, extra:2};
const genericPartyRoles = new Set(['장면에서 만난 인물', '이 장면에서 만남', '직접 등록한 인물']);
const isPresenceCharacter = (state,person) => person.kind === 'party' || Boolean(castPerson(person.name) || metCityNpc(state,person.name));

const activeToasts = new Map();

const TOAST_CLOSE_ICON = dsIcon('x', {size: 'xs'});

// A modal <dialog> sits in the browser's top layer, so page-level toasts would hide behind it.
// While one is open, toasts go into a stack inside that dialog instead.
// 상단 레이어 팝오버(안내 모아보기·장면 허브 등 popover="manual")가 열려 있으면 화면 알림 스택도
// 상단 레이어로 올려 그 위에 보이게 한다(v2.4). 팝오버가 없으면 평소 자리로 돌아간다.
function openTopLayerPopover() {
  try {
    return [...document.querySelectorAll(':popover-open')]
      .some(el => el.id !== 'toast-container' && el.id !== 'npsc-custom-tooltip' && !el.classList.contains('ds-dropdown__menu'));
  } catch {
    return false;
  }
}

function promoteToastHost(host) {
  if (!host || typeof host.showPopover !== 'function') return host;
  const want = openTopLayerPopover();
  try {
    if (want) {
      if (!host.hasAttribute('popover')) host.setAttribute('popover', 'manual');
      if (host.matches(':popover-open')) host.hidePopover();
      host.showPopover();
    } else if (host.hasAttribute('popover')) {
      if (host.matches(':popover-open')) host.hidePopover();
      host.removeAttribute('popover');
    }
  } catch { /* 팝오버를 지원하지 않으면 평소 자리 그대로 */ }
  return host;
}

function toastContainer() {
  const modal = [...document.querySelectorAll('dialog[open]')].pop();
  if (!modal) return promoteToastHost(document.getElementById('toast-container'));
  let host = modal.querySelector(':scope > .dossier-toast-container');
  if (!host) {
    host = document.createElement('div');
    host.className = 'ds-toast-stack dossier-toast-container is-in-dialog';
    host.setAttribute('aria-live', 'polite');
    modal.prepend(host);
  }
  return host;
}

/**
 * One toast style for every HUD message.
 * tone: 'info' (default, steel) · 'notice' (blocked action, steel) · 'error' (vermilion).
 * sticky: stays until closed or its action is used (used for save failures).
 * Hovering or focusing a toast pauses its timer.
 */
// 리뉴얼은 알림 머리말도 우리말로 보인다. 영문/코드 표기는 모두 한국어로 정규화한다.
export function toastBadge(badge) {
  return normalizeNoticeBadge(badge);
}

export function showToast(badge, text, options = {}) {
  const normalizedBadge = normalizeNoticeBadge(badge);
  const {
    actionLabel = '',
    onAction = null,
    onExpire = null,
    countdown = false,
    id = '',
    tone = 'info',
    detail = '',
    sticky = false,
    category = '',
    logId = '',
    record = true,
  } = options || {};

  const resolvedCategory = classifyNotice({badge: normalizedBadge, text, tone, category});
  const catLabel = NOTICE_CATEGORY_LABELS[resolvedCategory] || '안내';
  const recorded = record
    ? recordRuntimeNotice({badge: normalizedBadge, text, detail, tone, category: resolvedCategory, logId})
    : null;

  const container = toastContainer();
  if (!container) return {dismiss() {}, notice: recorded};

  const isLong = String(text ?? '').trim().length > 48;
  const duration = Number.isFinite(options?.duration)
    ? options.duration
    : (tone === 'error' ? 9000 : isLong ? 7000 : 4500);

  if (id && activeToasts.has(id)) {
    activeToasts.get(id).dismiss({silent: true, immediate: true});
  }

  const actionable = Boolean(actionLabel && typeof onAction === 'function');
  const openable = Boolean(recorded);
  const item = document.createElement('div');
  item.className = 'ds-toast dossier-toast' + (actionable ? ' is-actionable' : '') + (openable ? ' is-openable' : '');
  item.dataset.tone = tone === 'error' || tone === 'notice' ? tone : 'info';
  item.dataset.category = resolvedCategory;
  if (actionable || sticky) item.dataset.stickyAction = 'true';
  if (sticky) item.dataset.sticky = 'true';
  if (id) item.dataset.toastId = id;
  if (openable) item.title = '클릭하면 안내 모아보기에서 전체 내용을 봅니다';
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  const totalSec = Math.max(1, Math.ceil(duration / 1000));
  const actionHTML = actionable
    ? `<button type="button" class="dossier-toast-action dossier-mono" data-toast-action>${h(actionLabel)}${countdown && !sticky ? ` <span class="dossier-toast-sec" data-toast-sec>(${totalSec}초)</span>` : ''}</button>`
    : '';
  const progressHTML = sticky ? '' : `<span class="dossier-toast-progress" style="animation-duration:${duration}ms" aria-hidden="true"></span>`;
  const moreHTML = openable && isLong ? '<span class="dossier-toast-more">전체 보기</span>' : '';

  item.innerHTML = progressHTML
    + `<div class="ds-toast__body dossier-toast-main"><div class="dossier-toast-head"><span class="ds-badge ds-badge--status dossier-toast-cat dossier-mono" data-tone="${tone === 'error' ? 'danger' : 'info'}">${h(catLabel)}</span><span class="dossier-toast-badge">${h(normalizedBadge)}</span>${moreHTML}</div>`
    + `<span class="dossier-toast-text">${h(normalizeCurrencyText(text))}${detail ? `<small class="dossier-toast-detail">${h(normalizeCurrencyText(detail))}</small>` : ''}</span></div>`
    + `<div class="dossier-toast-tools">${actionHTML}`
    + `<button type="button" class="ds-btn ds-btn--ghost ds-btn--icon ds-btn--xs dossier-toast-close" data-toast-close aria-label="알림 닫기" title="닫기">${TOAST_CLOSE_ICON}</button></div>`;

  let closed = false;
  let expireTimer = 0;
  let tickTimer = 0;
  let remaining = duration;
  let startedAt = 0;
  let paused = false;
  const progress = item.querySelector('.dossier-toast-progress');

  function cleanup({silent = false, expired = false, immediate = false} = {}) {
    if (closed) return;
    closed = true;
    window.clearTimeout(expireTimer);
    window.clearInterval(tickTimer);
    if (id && activeToasts.get(id)?.item === item) activeToasts.delete(id);
    const reduced = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    const rect = item.getBoundingClientRect?.();
    if (immediate || reduced || !rect || rect.height <= 0) {
      item.remove();
    } else {
      item.classList.add('is-leaving');
      window.setTimeout(() => item.remove(), 170);
    }
    if (expired && !silent && typeof onExpire === 'function') {
      try { onExpire(); } catch {}
    }
  }

  const left = () => paused ? remaining : remaining - (Date.now() - startedAt);
  function run() {
    if (closed || sticky) return;
    paused = false;
    startedAt = Date.now();
    expireTimer = window.setTimeout(() => cleanup({expired: true}), Math.max(0, remaining));
    item.classList.remove('is-paused');
    if (progress) progress.style.animationPlayState = 'running';
  }
  function hold() {
    if (closed || sticky || paused) return;
    window.clearTimeout(expireTimer);
    remaining = left();
    paused = true;
    item.classList.add('is-paused');
    if (progress) progress.style.animationPlayState = 'paused';
  }
  item.addEventListener('pointerenter', hold);
  item.addEventListener('pointerleave', () => { if (!item.contains(document.activeElement)) run(); });
  item.addEventListener('focusin', hold);
  item.addEventListener('focusout', event => { if (!item.contains(event.relatedTarget) && !item.matches(':hover')) run(); });

  item.querySelector('[data-toast-action]')?.addEventListener('click', event => {
    event.stopPropagation();
    if (closed) return;
    cleanup({silent: true});
    onAction();
  });
  item.querySelector('[data-toast-close]')?.addEventListener('click', event => {
    event.stopPropagation();
    cleanup({expired: true});
  });
  if (openable) {
    item.addEventListener('click', event => {
      if (closed || event.target.closest?.('button, a')) return;
      cleanup({silent: true});
      openNoticeCenterFromToast(recorded);
    });
  }
  if (actionable && countdown && !sticky) {
    const secEl = item.querySelector('[data-toast-sec]');
    tickTimer = window.setInterval(() => {
      if (closed || !secEl) return;
      secEl.textContent = `(${Math.max(1, Math.ceil(left() / 1000))}초)`;
    }, 250);
  }

  container.appendChild(item);
  const maxToasts = window.matchMedia?.('(max-width: 480px)')?.matches ? 2 : 3;
  while (container.children.length > maxToasts) {
    const victim = [...container.children].find(node => node !== item && !node.dataset.stickyAction) || container.firstElementChild;
    if (!victim || victim === item) break;
    victim.remove();
  }

  run();
  const handle = {item, notice: recorded, dismiss: opts => cleanup(opts)};
  if (id) activeToasts.set(id, handle);
  return handle;
}

export function operatorPortraitSVG(presetId = '') {
  const hair = presetId === 'baek-eunjae' ? '#d4d8de' : presetId === 'yeon-woojin' ? '#2c313a' : '#181a1f';
  const coat = presetId === 'yeon-woojin' ? '#cfd4dc' : '#262930';
  const eyes = presetId === 'baek-youngwon' ? '#7ea8be' : presetId === 'baek-eunjae' ? '#eef0f3' : '#181a1f';
  return `<svg data-ds-svg="artwork" viewBox="0 0 64 64" class="dossier-portrait-svg" aria-hidden="true">
    <rect width="64" height="64" fill="#171a1f"/>
    <line x1="0" y1="16" x2="64" y2="16" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
    <line x1="16" y1="0" x2="16" y2="64" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
    <circle cx="32" cy="23" r="10" fill="#d8d4d0"/>
    <path d="M21 24 C20 13, 28 9, 35 10 C42 11, 45 17, 43 25 C41 18, 37 16, 32 16 C27 16, 23 19, 21 24Z" fill="${hair}"/>
    <rect x="27" y="23" width="3" height="1.6" fill="${eyes}"/>
    <rect x="34" y="23" width="3" height="1.6" fill="${eyes}"/>
    <path d="M12 64 C14 46, 22 40, 32 40 C42 40, 50 46, 52 64 Z" fill="${coat}"/>
    <path d="M25 40 L32 51 L39 40 L36 38 L32 45 L28 38 Z" fill="var(--point)"/>
  </svg>`;
}

const NPC_ARCHETYPES = [
  {
    id: 'merchant',
    re: /상인|점원|보부상|중개|환전|은행|주인|여관|약초|수매|장수/u,
    bg: '#231b16', coat: '#3c2d22', hair: '#2a2019', accent: '#c9974c',
    head: '<path d="M18 22 C19 11, 29 8, 39 10 C45 12, 47 18, 45 23 L19 23 Z" fill="#4e3929"/><rect x="17" y="21" width="30" height="2.4" fill="#c9974c" opacity="0.65"/>',
    collar: '<path d="M21 41 L32 54 L43 41" fill="none" stroke="#c9974c" stroke-width="1.8"/><circle cx="32" cy="48" r="2.2" fill="#c9974c"/>',
    crest: '<circle cx="53" cy="11" r="4.2" fill="none" stroke="#c9974c" stroke-width="1.3"/><circle cx="53" cy="11" r="1.4" fill="#c9974c"/>',
  },
  {
    id: 'guard',
    re: /경비|병사|수비|문지기|기사|순찰|대장|무사|파수|호위/u,
    bg: '#1e1b1a', coat: '#35312f', hair: '#23201f', accent: '#b78962',
    head: '<path d="M20 24 C20 11, 26 8, 32 8 C38 8, 44 11, 44 24 L39 20 L32 22 L25 20 Z" fill="#46413e"/><line x1="32" y1="8" x2="32" y2="21" stroke="#b78962" stroke-width="1.4"/>',
    collar: '<path d="M18 43 L32 50 L46 43" fill="none" stroke="#b78962" stroke-width="1.8"/><line x1="32" y1="43" x2="32" y2="60" stroke="#b78962" stroke-width="1.3" opacity="0.7"/>',
    crest: '<path d="M49 7 H57 V12 C57 15, 53 17, 53 17 C53 17, 49 15, 49 12 Z" fill="none" stroke="#b78962" stroke-width="1.3"/>',
  },
  {
    id: 'scholar',
    re: /학자|서기|기록|사서|연구|박사|관측|조교|서기관|교수/u,
    bg: '#201a17', coat: '#332a24', hair: '#2c231e', accent: '#b99b72',
    head: '<path d="M19 20 C22 10, 34 9, 44 14 C46 16, 45 20, 42 22 C37 16, 26 16, 19 20 Z" fill="#3a2f28"/><circle cx="28" cy="24" r="3.1" fill="none" stroke="#b99b72" stroke-width="1.1"/><circle cx="36" cy="24" r="3.1" fill="none" stroke="#b99b72" stroke-width="1.1"/>',
    collar: '<path d="M24 40 L32 55 L40 40" fill="none" stroke="#b99b72" stroke-width="1.6"/><line x1="29" y1="46" x2="35" y2="46" stroke="#b99b72" stroke-width="1.2"/>',
    crest: '<path d="M48 14 L53 7 L58 9 L51 16 Z" fill="none" stroke="#b99b72" stroke-width="1.2"/>',
  },
  {
    id: 'sailor',
    re: /선원|항해|선장|사공|부두|해적|어부|갑판|뱃사공|도선/u,
    bg: '#1b1e20', coat: '#2b353b', hair: '#21272b', accent: '#7fa7b8',
    head: '<path d="M20 21 C22 12, 31 10, 42 13 C44 15, 44 19, 43 22 C37 17, 26 17, 20 21 Z" fill="#36444c"/><path d="M20 19 Q32 16 44 19" fill="none" stroke="#7fa7b8" stroke-width="2"/>',
    collar: '<path d="M20 41 L32 53 L44 41" fill="none" stroke="#7fa7b8" stroke-width="1.8"/><line x1="24" y1="53" x2="40" y2="53" stroke="rgba(127,167,184,0.45)" stroke-width="1.2"/>',
    crest: '<line x1="53" y1="7" x2="53" y2="16" stroke="#7fa7b8" stroke-width="1.3"/><path d="M49 13 C49 16, 57 16, 57 13" fill="none" stroke="#7fa7b8" stroke-width="1.3"/>',
  },
  {
    id: 'smith',
    re: /대장|공방|장인|주조|재단|석공|목수|기술|수리|화덕/u,
    bg: '#231916', coat: '#3b2821', hair: '#261b17', accent: '#cf7c48',
    head: '<path d="M21 23 C21 12, 29 9, 37 11 C42 12, 44 17, 43 24 C40 18, 35 16, 28 17 Z" fill="#2e211c"/>',
    collar: '<rect x="24" y="44" width="16" height="18" fill="none" stroke="#cf7c48" stroke-width="1.6"/><line x1="26" y1="40" x2="26" y2="44" stroke="#cf7c48" stroke-width="1.6"/><line x1="38" y1="40" x2="38" y2="44" stroke="#cf7c48" stroke-width="1.6"/>',
    crest: '<path d="M48 9 H58 L56 13 H50 Z M52 13 V17" fill="none" stroke="#cf7c48" stroke-width="1.3"/>',
  },
  {
    id: 'cleric',
    re: /사제|수녀|성직|수도|기도|신관|순례|치유|약사|성당/u,
    bg: '#211d1a', coat: '#38322c', hair: '#2a2521', accent: '#d6BE8A',
    head: '<path d="M17 38 C17 14, 24 8, 32 8 C40 8, 47 14, 47 38 L42 36 C42 19, 38 14, 32 14 C26 14, 22 19, 22 36 Z" fill="#474039"/>',
    collar: '<line x1="32" y1="43" x2="32" y2="57" stroke="#d6be8a" stroke-width="1.6"/><line x1="27" y1="48" x2="37" y2="48" stroke="#d6be8a" stroke-width="1.6"/>',
    crest: '<path d="M53 6 L54.5 10.5 L59 12 L54.5 13.5 L53 18 L51.5 13.5 L47 12 L51.5 10.5 Z" fill="#d6be8a" opacity="0.85"/>',
  },
  {
    id: 'climber',
    re: /등반|길잡이|정찰|탐사|사냥|용병|모험|선발|원정/u,
    bg: '#201915', coat: '#362922', hair: '#251c17', accent: '#d4783c',
    head: '<path d="M20 23 C21 11, 31 9, 41 12 C45 15, 45 21, 43 25 C40 18, 34 16, 26 17 Z" fill="#2c211b"/>',
    collar: '<path d="M17 42 L32 49 L47 42 L44 37 L32 43 L20 37 Z" fill="#46342a" stroke="#d4783c" stroke-width="1.2"/>',
    crest: '<path d="M53 6 L58 12 L53 18 L48 12 Z" fill="none" stroke="#d4783c" stroke-width="1.3"/>',
  },
];

export function npcPortraitSVG(name = '') {
  const label = String(name);
  const hash = [...label].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const matched = NPC_ARCHETYPES.find(item => item.re.test(label));
  if (matched) {
    return `<svg data-ds-svg="artwork" data-npc-archetype="${matched.id}" viewBox="0 0 64 64" class="dossier-portrait-svg" aria-hidden="true">
      <rect width="64" height="64" fill="${matched.bg}"/>
      <path d="M0 12 H64 M0 28 H64 M0 44 H64" stroke="rgba(232,218,195,0.05)" stroke-width="1"/>
      <circle cx="32" cy="24" r="17" fill="none" stroke="${matched.accent}" stroke-width="0.8" opacity="0.28"/>
      <path d="M12 64 C14 45, 22 39, 32 39 C42 39, 50 45, 52 64 Z" fill="${matched.coat}"/>
      <circle cx="32" cy="24" r="9.6" fill="#d9cfc0"/>
      ${matched.head}
      <rect x="27.2" y="23.4" width="2.8" height="1.6" fill="#2a211c"/>
      <rect x="34" y="23.4" width="2.8" height="1.6" fill="#2a211c"/>
      ${matched.collar}
      ${matched.crest}
    </svg>`;
  }
  const tones = [
    {bg: '#211b18', coat: '#382e28', hair: '#27201c', accent: '#b38c62'},
    {bg: '#1e1b18', coat: '#322d28', hair: '#3b332c', accent: '#9e8b74'},
    {bg: '#231c18', coat: '#3d3028', hair: '#221b17', accent: '#c08457'},
    {bg: '#1d1c1a', coat: '#302e2b', hair: '#2b2825', accent: '#a8967e'},
  ][hash % 4];
  const scarf = hash % 2 === 0
    ? `<path d="M21 40 Q32 47 43 40 L41 46 Q32 52 23 46 Z" fill="${tones.accent}" opacity="0.55"/>`
    : `<path d="M23 41 L32 53 L41 41" fill="none" stroke="${tones.accent}" stroke-width="1.6"/>`;
  return `<svg data-ds-svg="artwork" data-npc-archetype="townsfolk" viewBox="0 0 64 64" class="dossier-portrait-svg" aria-hidden="true">
    <rect width="64" height="64" fill="${tones.bg}"/>
    <path d="M0 14 H64 M0 30 H64 M0 46 H64" stroke="rgba(232,218,195,0.05)" stroke-width="1"/>
    <circle cx="32" cy="24" r="16.5" fill="none" stroke="${tones.accent}" stroke-width="0.75" opacity="0.24"/>
    <path d="M12 64 C14 46, 22 40, 32 40 C42 40, 50 46, 52 64 Z" fill="${tones.coat}"/>
    <circle cx="32" cy="23.5" r="9.6" fill="#d8cec0"/>
    <path d="M20 22 C22 10, 32 8, 42 13 C45 16, 45 22, 43 26 C40 18, 34 16, 26 17 Z" fill="${tones.hair}"/>
    <rect x="27.2" y="23.2" width="2.8" height="1.6" fill="#2a211c"/>
    <rect x="34" y="23.2" width="2.8" height="1.6" fill="#2a211c"/>
    ${scarf}
    <circle cx="53" cy="11" r="2.2" fill="none" stroke="${tones.accent}" stroke-width="1.1" opacity="0.75"/>
  </svg>`;
}

// 두상(avatar)은 일행 칸·대화·저장 목록, 반신(bodyAvatar)은 수첩 능력 화면에 쓴다.
// 한쪽만 있으면 다른 쪽을 대신 쓴다(반신은 CSS로 윗부분을 잘라 두상처럼 보인다).
export function operatorPortrait(player = {}, {body = false} = {}) {
  const fallback = operatorPortraitSVG(player?.presetId);
  const pick = value => typeof value === 'string' ? value.trim() : '';
  const head = pick(player?.avatar), half = pick(player?.bodyAvatar);
  const src = body ? (half || head) : (head || half);
  if (!src) return fallback;
  const kind = body ? (half ? 'body' : 'head') : (head ? 'head' : 'body');
  return `${fallback}<img class="dossier-portrait-img" src="${h(src)}" alt="${h((player?.name || '등반자') + (body ? ' 반신 이미지' : ' 두상 이미지'))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-portrait-img data-portrait-kind="${kind}">`;
}

export function npcPortrait(name = '', state, {size = 'm', cutout = false} = {}) {
  const fallback = npcPortraitSVG(name);
  const src = npcPortraitUrl(name);
  const localSrc = src ? localNpcPortrait(src, {size, cutout}) : extraNpcPortrait(size);
  const resident = cityNpc(name);
  const focus = resident ? ` style="object-position:${towerNpcBannerFocus(resident.sourceId)}"` : '';
  const image = `<img class="dossier-portrait-img" src="${h(localSrc)}"${focus}${src ? ` data-portrait-original="${h(src)}"` : ' data-portrait-fallback="1"'} alt="${h(src ? name : name + ' 공용 실루엣 초상')}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-portrait-img>`;
  const level = state ? npcPortraitLevel(state, name) : null;
  if (level === null) return fallback + image;
  const label = level === '???' ? '레벨 미확인' : '레벨 ' + level;
  const text = level === '???' ? level : 'LV.' + String(level).padStart(2,'0');
  return `${fallback}${image}<span class="sb-lv-badge dossier-mono" role="img" aria-label="${label}" title="${label}">${text}</span>`;
}

export function objectiveTargetRoom(state) {
  if (!state) return 'bellgate';
  const here = placeById[state.place];
  if (here?.id === 'forestEntrance') return canEnterFloor(state,1).ok ? 'tower1' : 'tower0';
  if (Number.isInteger(here?.towerFloor)) {
    if (here.ascentTo && state.tower?.clearedFloors?.includes(here.towerFloor)) return here.ascentTo;
    return state.place;
  }
  const known = new Set([state.place, ...(state.discovered || []), ...(state.visited || []), ...(here?.exits || [])]);
  if (isCampaignOpening(state)) return known.has('redforge') ? 'redforge' : state.place;
  if (!here?.region) {
    if (!state.completed && known.has('gate')) return 'gate';
    if (state.completed && known.has('hall')) return 'hall';
  }
  const field = fieldView(state);
  const ready = field.quests.find(q => q.status === 'ready' && known.has(q.returnTo));
  if (ready) return ready.returnTo;
  const active = field.quests.find(q => q.status === 'active' && known.has(q.returnTo));
  if (active) return active.returnTo;
  const nextExit = (here?.exits || []).find(id => !state.visited?.includes(id) && known.has(id));
  return nextExit || state.place;
}

// 파티 초대와 별개로, 두 사람을 만난 장면에서 한 명만 먼저 보낼 수 있는지 표시한다.
export function individualTravelName(state, name) {
  const short=name==='위새봄' ? '새봄' : name==='채이레' ? '이레' : '';
  if (!short || ['채이레','위새봄'].includes(state.player.name)) return '';
  return canSeparateIre(state) ? short : '';
}

function presencePartyActions(state, person, {party:members,nearby}, index) {
  const name = `data-name="${h(person.name)}"`;
  const partner = travelPartner(person.name,state.player.name);
  const locked = Boolean(state.pendingReply);
  const waiting = '장면 응답이 끝나면 파티를 변경할 수 있습니다.';
  const hintId = `presence-action-hint-${index}`;
  const hint = text => text ? `<p class="presence-action-note" id="${hintId}">${h(text)}</p>` : '';
  if (person.kind !== 'party') {
    const canInvitePair = nearby.some(candidate => candidate.name===partner && candidate.kind!=='party');
    const {blocked} = partyAdmission(members,person.name,state.player.name,state,partner ? 'only' : 'linked');
    const pairBlocked = canInvitePair ? partyAdmission(members,person.name,state.player.name,state,'pair').blocked : '';
    const joinButton = (label,command,reason,variant) => {
      const disabled = locked || Boolean(reason);
      return actionButton(label,'party-change','','ds-btn ds-btn--'+variant+' ds-btn--xs presence-action is-join',
        `${name} data-command="${command}"${reason ? ' data-presence-locked' : ''}${disabled ? ` disabled aria-describedby="${hintId}"` : ''}`);
    };
    const join = joinButton(partner ? person.name+'만 합류' : '파티 맺기',partner ? 'join-only' : 'join',blocked,'primary');
    const joinPair = canInvitePair ? joinButton('두 사람 함께 합류','join-pair',pairBlocked,'secondary') : '';
    const single = individualTravelName(state,person.name);
    const dismiss = actionButton(single ? single+'만 보내기' : '동행 끝내기','party-change','','ds-btn ds-btn--secondary ds-btn--xs presence-action is-dismiss',
      `${name} data-command="dismiss"${locked ? ' disabled' : ''}${locked ? ` aria-describedby="${hintId}"` : ''}`);
    return `<div class="ds-btn-group presence-action-row" data-layout="equal" data-presence-actions>${join}${joinPair}${dismiss}</div>${hint(locked ? waiting : blocked || pairBlocked)}`;
  }

  const disabled = locked ? ` disabled aria-describedby="${hintId}"` : '';
  const promptId = `presence-action-prompt-${index}`;
  return `<div class="ds-btn-group presence-action-row" data-layout="equal" data-presence-actions>
      ${actionButton(partner ? person.name+'만 보내기' : '추방하기','presence-confirm','','ds-btn ds-btn--secondary ds-btn--xs presence-action',`${name} data-command="${partner ? 'leave-only' : 'leave'}"${disabled}`)}
      ${actionButton('파티 해산','presence-confirm','','ds-btn ds-btn--secondary ds-btn--xs presence-action',`${name} data-command="disband"${disabled}`)}
    </div>${hint(locked ? waiting : '')}
    <div class="presence-confirmation" data-presence-confirmation hidden>
      <p class="presence-action-note" id="${promptId}" data-presence-prompt></p>
      <div class="ds-btn-group presence-action-row" data-layout="equal">
        ${actionButton('취소','presence-cancel','','ds-btn ds-btn--secondary ds-btn--xs presence-action',`${name} aria-describedby="${promptId}"`)}
        ${actionButton('확인','party-change','','ds-btn ds-btn--danger ds-btn--xs presence-action is-destructive',`${name} data-command="" aria-describedby="${promptId}"${locked ? ' disabled' : ''}`)}
      </div>
    </div>`;
}

export function setPresenceConfirmation(card, command, state) {
  const panel = card.querySelector('[data-presence-confirmation]');
  if (!panel) return;
  const confirm = panel.querySelector('[data-act="party-change"]');
  const previous = confirm.dataset.command;
  card.querySelector('[data-presence-actions]').hidden = Boolean(command);
  panel.hidden = !command;
  confirm.dataset.command = command || '';
  if (!command) {
    if (previous && card.open) card.querySelector(`[data-act="presence-confirm"][data-command="${previous}"]`)?.focus();
    return;
  }
  const disbanding = command === 'disband';
  const person = card.dataset.presencePerson;
  const single = command === 'leave-only';
  const names = disbanding ? state.partyMembers : single ? [person] : withTravelPartners([person],state.player.name,state);
  panel.querySelector('[data-presence-prompt]').textContent = single ? names[0]+'만 먼저 보낼까요?' : (disbanding
    ? '파티를 해산하면 다음 파티원 전원이 떠납니다. '
    : '다음 인물을 파티에서 추방할까요? ') + names.join(' · ');
  confirm.textContent = disbanding ? '파티 해산' : single ? person+'만 보내기' : '추방하기';
  panel.querySelector('[data-act="presence-cancel"]').focus();
}

export function focusPresenceCard(host, name, index) {
  // 같은 인물이 오른쪽 칸과 팝업에 함께 있을 수 있다. 팝업이 열려 있으면 팝업 안에서, 아니면 보이는 카드에서 고른다.
  const pop = openPresencePopover(host);
  const all = [...host.querySelectorAll('[data-presence-person]')];
  const shown = pop ? [...pop.querySelectorAll('[data-presence-person]')] : all.filter(card => card.getClientRects().length);
  const cards = shown.length ? shown : all;
  const next = cards.find(card => card.dataset.presencePerson === name) || cards[Math.min(index,cards.length - 1)];
  (next?.querySelector('summary') || host.querySelector('.presence-manage-btn'))?.focus();
}

function presenceCompanionHeal(state, person, health, kit) {
  if (person.kind !== 'party' || !health || health.current >= health.maximum) return '';
  const locked = Boolean(state.pendingReply);
  const items = (kit.bag || []).filter(item => item.companionHeal > 0)
    .sort((a, b) => b.companionHeal - a.companionHeal)
    .slice(0, 4);
  const statusNote = health.current === 0 ? '전투 불능 · 치료 필요' : `HP ${health.current}/${health.maximum}`;
  if (!items.length) {
    return `<div class="presence-heal-row"><span class="presence-heal-label dossier-mono">${h(statusNote)} · 가방에 회복 물품 없음</span></div>`;
  }
  const btns = items.map(item => actionButton(
    `${item.name} +${item.companionHeal} (×${item.quantity})`,
    'field-action',
    '',
    'ds-btn ds-btn--secondary ds-btn--xs presence-action is-heal',
    `data-command="heal-companion" data-id="${h(item.id)}" data-person="${h(person.name)}" data-revision="${h(kit.revision)}" aria-label="${h(`${person.name}에게 ${item.name} 사용 · HP +${item.companionHeal}`)}"${locked ? ' disabled' : ''}`,
  )).join('');
  return `<div class="presence-heal-row" data-presence-heal>
    <span class="presence-heal-label dossier-mono">동료 치료 (${h(statusNote)})</span>
    <div class="presence-heal-actions">${btns}</div>
  </div>`;
}

function presenceTelemetry(health, progress, id) {
  const rows = [];
  if (health) {
    const hpPct = health.maximum > 0
      ? Number(Math.max(0, Math.min(100, (100 * health.current) / health.maximum)).toFixed(2))
      : 0;
    const isDown = health.current === 0;
    const isInjured = !isDown && health.current < health.maximum;
    const hpState = isDown ? 'down' : isInjured ? 'injured' : '';
    const hpAria = `HP ${health.current}/${health.maximum}${isDown ? ' · 전투 불능' : ''}`;
    rows.push(`<div class="presence-meter-row is-hp"${hpState ? ` data-state="${hpState}"` : ''} aria-label="${h(hpAria)}">
      <span class="presence-meter-key dossier-mono"><i class="presence-meter-dot" aria-hidden="true"></i>HP</span>
      <div class="presence-hp-track" aria-hidden="true"><div class="presence-hp-fill" style="width:${hpPct}%"></div></div>
      <span class="presence-meter-val dossier-mono">${h(health.current)}/${h(health.maximum)}</span>
    </div>`);
  }
  if (progress) {
    const isMax = !progress.nextXp;
    const expPct = isMax
      ? 100
      : Number(Math.max(0, Math.min(100, (100 * progress.xp) / progress.nextXp)).toFixed(2));
    const expState = isMax ? 'max' : expPct >= 85 ? 'near' : '';
    const expValue = isMax ? 'MAX' : `${progress.xp}/${progress.nextXp}`;
    const expAria = isMax
      ? 'EXP 최고 레벨'
      : `EXP ${progress.xp}/${progress.nextXp}`;
    rows.push(`<div class="presence-meter-row is-exp"${expState ? ` data-state="${expState}"` : ''} aria-label="${h(expAria)}">
      <span class="presence-meter-key dossier-mono"><i class="presence-meter-dot" aria-hidden="true"></i>EXP</span>
      <div class="presence-exp-wrap" aria-hidden="true">
        <span class="presence-exp-bracket dossier-mono">[</span>
        <div class="presence-exp-track"><div class="presence-exp-fill" style="width:${expPct}%"></div></div>
        <span class="presence-exp-bracket dossier-mono">]</span>
      </div>
      <span class="presence-meter-val dossier-mono">${h(expValue)}</span>
    </div>`);
  }
  return rows.length ? `<div class="presence-telemetry" id="${h(id)}">${rows.join('')}</div>` : '';
}

function presenceCardHTML(state, model, kit, person, index, extraClass = '') {
  const isParty = person.kind === 'party';
  const isHelper = model.helpers.includes(person.name);
  const health = companionHealth(state,person.name);
  const progress = isParty ? npcProgress(state,person.name) : null;
  const isDown = Boolean(health && health.current === 0);
  const currentJob = castCurrentJobLabel(person.progression);
  const partyRole = person.role && !genericPartyRoles.has(person.role) ? person.role : '';
  const description = isParty
    ? [isHelper && '현장 협력', state.encounter === person.name && '대화 중', partyRole].filter(Boolean).join(' · ')
    : [isHelper && '현장 협력', state.encounter === person.name && '대화 중', person.role, currentJob].filter(Boolean).join(' · ');
  const showQuote = !isParty && Boolean(person.speech);
  const telemetryHTML = isParty ? presenceTelemetry(health, progress, `presence-telemetry-${index}`) : '';
  const telemetryId = telemetryHTML ? ` presence-telemetry-${index}` : '';
  const quoteId = showQuote ? ` presence-quote-${index}` : '';
  return `
    <article class="presence-card${extraClass ? ' '+extraClass : ''}" data-kind="${person.kind}"${isDown ? ' data-down="true"' : ''}>
      <details class="presence-person" name="presence-party-actions" data-presence-person="${h(person.name)}">
        <summary class="presence-summary" aria-label="${h(person.name)} 파티 행동" aria-describedby="presence-info-${index}${telemetryId}${quoteId}">
          <div class="presence-card-top" id="presence-info-${index}">
            <div class="presence-avatar">${npcPortrait(person.name,state,{size:'s'})}</div>
            <div class="presence-meta">
              <div class="presence-head-block">
                <div class="presence-name-row">
                  <div class="presence-identity">
                    <strong class="presence-name">${h(person.name)}</strong>
                    ${isParty && currentJob ? `<span class="presence-job">${h(currentJob)}</span>` : ''}
                  </div>
                  <span class="ds-badge ds-badge--status dossier-mono presence-status" data-tone="${isParty ? 'success' : 'neutral'}">${presenceLabels[person.kind]}</span>
                </div>
                ${description ? `<div class="dossier-mono presence-role">${h(description)}</div>` : ''}
              </div>
              ${affinityReading(person.affection)}
            </div>
          </div>
          ${telemetryHTML}
          ${showQuote ? `<p class="presence-quote" id="presence-quote-${index}">"${h(person.speech)}"</p>` : ''}
        </summary>
        <div class="presence-party-menu" role="group" aria-label="${h(person.name)} 파티 행동">
          ${presenceCompanionHeal(state,person,health,kit)}
              ${presencePartyActions(state,person,model,index)}
        </div>
      </details>
    </article>
  `;
}

const PRESENCE_POP_ID = 'presence-local-pop';
const PRESENCE_PICKER_VISIBLE = 5;
const CHEVRON = dsIcon('chevron-right', {size: 'xs'});
const CROSS = dsIcon('x', {size: 'xs'});

function presenceLocalHead(count) {
  const right = count > PRESENCE_PICKER_VISIBLE
    ? `<button type="button" class="presence-local-more" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="이곳의 인물 ${count}명 모두 보기"><b>${count}</b>명 · 모두 보기${CHEVRON}</button>`
    : `<span class="presence-local-count"><b>${count}</b>명</span>`;
  return `<div class="presence-local-head"><span class="presence-local-title">이곳의 인물</span>${right}</div>`;
}

// 리뉴얼 2안: 현장 인물이 2명 이상이면 초상+이름을 가로로 나열하고, 누른 인물의 정보와 행동을 아래 고정 자리에 펼친다.
function presencePicker(state, locals, activeName) {
  const items = locals.map(person => {
    const picked = person.name === activeName;
    return `<button type="button" class="presence-pick" data-act="presence-pick" data-person="${h(person.name)}" aria-pressed="${picked}" aria-label="${h(person.name)} 선택"><span class="presence-pick-face" aria-hidden="true">${npcPortrait(person.name, state, {size: 's'})}</span><span class="presence-pick-name">${h(person.name)}</span></button>`;
  }).join('');
  return `<div class="presence-picker d3-only" role="group" aria-label="이곳의 인물 선택">${items}</div>`;
}

export function selectPresencePickerPerson(panel, name) {
  if (!panel || !name) return null;
  const body = panel.querySelector('.presence-body');
  if (!body) return null;
  const cards = [...body.querySelectorAll(':scope > .presence-card:not([data-kind="party"])')];
  const target = cards.find(card => card.querySelector('.presence-person')?.dataset?.presencePerson === name);
  if (!target) return null;
  const details = target.querySelector('.presence-person');
  const alreadyPicked = target.classList.contains('is-picked');
  if (alreadyPicked) {
    if (details) details.open = !details.open;
    return {name, open: Boolean(details?.open)};
  }
  for (const card of cards) {
    const isTarget = card === target;
    card.classList.toggle('is-picked', isTarget);
    card.classList.toggle('is-overflow', !isTarget);
    const personDetails = card.querySelector('.presence-person');
    if (personDetails) personDetails.open = isTarget;
  }
  for (const btn of panel.querySelectorAll('.presence-pick')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.person === name));
  }
  return {name, open: Boolean(details?.open)};
}

// 리뉴얼 오른쪽 칸(1안): 곁에 있는 이들은 얼굴 한 줄로 줄이고, 누르면 전원 팝업이 열린다.
// 칸이 넉넉할 때만 카드 목록을 보이는 것은 스타일이 맡는다(d3-home.css).
const PRESENCE_STRIP_FACES = 2;
function presenceStrip(state, locals) {
  const chips = locals.slice(0, PRESENCE_STRIP_FACES).map(person => `<button type="button" class="presence-chip" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="${h(person.name)} · 곁에 있는 이들 보기"><span class="presence-chip-face" aria-hidden="true">${npcPortrait(person.name,state,{size:'s'})}</span><span class="presence-chip-name">${h(person.name)}</span></button>`).join('');
  const rest = locals.length - PRESENCE_STRIP_FACES;
  const more = rest > 0
    ? `<button type="button" class="presence-strip-more" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="곁에 있는 이들 ${locals.length}명 모두 보기">외 <b>${rest}</b>명${CHEVRON}</button>`
    : '';
  return `<div class="presence-strip d3-only" role="group" aria-label="곁에 있는 이들 ${locals.length}명"><span class="presence-strip-count">곁에 <b>${locals.length}</b></span>${chips}${more}</div>`;
}

function presenceLocalPopover(state, model, kit, locals) {
  const cards = locals.map((person,index) => presenceCardHTML(state,model,kit,person,'pop-'+index)).join('');
  return `<div class="presence-local-pop" id="${PRESENCE_POP_ID}" popover role="dialog" aria-labelledby="${PRESENCE_POP_ID}-title">
    <header class="presence-local-pop-head"><h3 id="${PRESENCE_POP_ID}-title">이곳의 인물 <b>${locals.length}</b>명</h3><button type="button" class="ds-btn ds-btn--icon ds-btn--xs presence-local-pop-close" popovertarget="${PRESENCE_POP_ID}" popovertargetaction="hide" aria-label="이곳의 인물 닫기" title="닫기">${CROSS}</button></header>
    <div class="presence-local-pop-list">${cards}</div>
  </div>`;
}

// :popover-open을 모르는 브라우저는 선택자에서 오류를 낸다.
export function openPresencePopover(root = globalThis.document) {
  try { return root?.querySelector('.presence-local-pop:popover-open') || null; } catch { return null; }
}

// 팝업은 최상위 층에 떠서 오른쪽 칸(넘치면 잘리는 칸)에 갇히지 않는다. 자리는 「모두 보기」 바로 아래, 폭은 칸에 맞춘다.
export function placePresencePopover(pop) {
  const doc = pop.ownerDocument, view = doc.defaultView;
  // 여는 단추가 여럿이다(얼굴 한 줄의 얼굴 · 「외 N명」, 목록 머리줄의 「모두 보기」). 지금 화면에 보이는 것을 기준으로 삼는다.
  const triggers = [...doc.querySelectorAll(`[popovertarget="${pop.id}"]:not([popovertargetaction="hide"])`)];
  const shown = triggers.filter(node => node.getClientRects?.().length);
  const trigger = shown.find(node => node.matches?.('.presence-strip-more, .presence-local-more')) || shown[0] || triggers[0];
  if (!trigger || !view) return;
  const anchor = trigger.getBoundingClientRect();
  const column = (trigger.closest('.play-tool') || trigger.closest('.presence-panel') || trigger).getBoundingClientRect();
  const width = Math.max(260, Math.min(column.width, 380, view.innerWidth - 24));
  const left = Math.max(12, Math.min(column.right - width, view.innerWidth - width - 12));
  const below = view.innerHeight - anchor.bottom - 18, above = anchor.top - 18;
  // 열기 전이라 잴 수 없으니 카드 수로 높이를 어림한다(머리줄·여백 66, 카드 한 장 66 + 사이 6).
  const need = 66 + pop.querySelectorAll('.presence-card').length * 72;
  pop.style.left = Math.round(left)+'px';
  pop.style.width = Math.round(width)+'px';
  if (need <= below || below >= above) {
    pop.style.top = Math.round(anchor.bottom + 6)+'px';
    pop.style.bottom = 'auto';
    pop.style.maxHeight = Math.round(below)+'px';
  } else {
    pop.style.top = 'auto';
    pop.style.bottom = Math.round(view.innerHeight - anchor.top + 6)+'px';
    pop.style.maxHeight = Math.round(above)+'px';
  }
}

export function bindPresencePopover(doc = globalThis.document) {
  if (!doc || doc.presencePopoverBound) return;
  doc.presencePopoverBound = true;
  doc.addEventListener('beforetoggle', event => {
    if (event.newState === 'open' && event.target.matches?.('.presence-local-pop')) placePresencePopover(event.target);
  }, true);
  // 팝업 안에서 카드를 펼치면 펼친 행동 줄이 보이게 스크롤을 맞춘다.
  doc.addEventListener('toggle', event => {
    const card = event.target;
    if (card.open && card.matches?.('.presence-local-pop .presence-person')) card.closest('.presence-card').scrollIntoView({block:'nearest'});
  }, true);
  doc.defaultView?.addEventListener('resize', () => {
    const pop = openPresencePopover(doc);
    if (pop) placePresencePopover(pop);
  });
}

export function renderPresenceIntelPanel(state, {pickedName = null} = {}) {
  const model = presenceStatusData(state);
  const kit = {get bag(){return fieldView(state).bag;},get revision(){return state.field.revision;}};
  const nearby = model.nearby
    .filter(person=>isPresenceCharacter(state,person))
    .sort((left,right) => presenceOrder[left.kind] - presenceOrder[right.kind]);
  const activeCount = nearby.length;

  const badgeHTML = activeCount > 0
    ? `<span class="dossier-mono presence-count is-active"><span class="ds-badge ds-badge--dot" data-tone="success" aria-hidden="true"></span> ${activeCount}${themeLabel(' ACTIVE', '명')}</span>`
    : `<span class="dossier-mono presence-count"><span class="ds-badge ds-badge--dot" data-tone="neutral" aria-hidden="true"></span> 0${themeLabel(' ACTIVE', '명')}</span>`;

  // 리뉴얼 오른쪽 칸(2안): 1명이면 단일 행, 2명 이상이면 초상 선택 줄 + 고른 1명의 상세·행동을 고정 자리에 둔다.
  const renewal = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';
  const locals = nearby.filter(person => person.kind !== 'party')
    .sort((left,right) => (right.name === state.encounter) - (left.name === state.encounter));
  const activeLocal = (pickedName && locals.find(person => person.name === pickedName)?.name) || locals[0]?.name || null;
  const multiLocal = renewal && locals.length > 1;
  let peopleHTML;
  if (!activeCount) {
    peopleHTML = `
      <div class="presence-empty">
        <div class="presence-empty-title">현재 대면 중인 인물이 없습니다</div>
        <div class="presence-empty-sub">주변 조사, 인접 구역 이동 또는 만남 관리에서 인물을 불러올 수 있습니다.</div>
        ${actionButton('만남·동행 관리 ›', 'open-panel', '', 'presence-manage-inline', 'data-id="companion"')}
      </div>
    `;
  } else {
    peopleHTML = nearby.map((person,index) => {
      let extraClass = '';
      if (renewal && person.kind !== 'party') {
        if (multiLocal) extraClass = person.name === activeLocal ? 'is-picked' : 'is-overflow';
        else extraClass = 'is-picked';
      }
      return presenceCardHTML(state,model,kit,person,index,extraClass);
    }).join('');
  }
  const localHeadHTML = renewal && locals.length
    ? presenceStrip(state,locals) + presenceLocalHead(locals.length) + (multiLocal ? presencePicker(state,locals,activeLocal) : '')
    : '';
  // 얼굴 한 줄에서는 카드가 보이지 않으므로 한 명뿐이어도 팝업으로 행동을 연다.
  const localPopHTML = renewal && locals.length ? presenceLocalPopover(state,model,kit,locals) : '';

  return `
    <section class="dossier-panel presence-panel" aria-label="현장 대면">
      <div class="dossier-panel-head hatch-strip">
        <span class="dossier-stamp">${themeLabel('[ ↘ PRESENCE // INTEL ]', '곁에 있는 이들')}</span>
        <div class="presence-head-actions">
          ${badgeHTML}
          ${actionButton('MANAGE ›', 'open-panel', '', 'presence-manage-btn dossier-mono', 'data-id="companion" aria-label="동반자 및 만남 관리 열기"', '인연 ›')}
        </div>
      </div>
      ${localHeadHTML}
      <div class="presence-body">
        ${peopleHTML}
      </div>
      ${localPopHTML}
    </section>
  `;
}
