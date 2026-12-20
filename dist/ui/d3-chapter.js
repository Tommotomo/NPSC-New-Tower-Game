// 리뉴얼(D-3) 「장소 들어서기」 표제 화면. 새 층이나 마을에 처음 들어설 때 잠깐 구역·마을 이름을 보여 준다.
// 화면 연출만 맡는다. 게임 상태는 읽기만 하고, 본 장소 목록과 자동 넘김 여부만 이 브라우저에 적어 둔다.
import {escapeHTML as esc} from './shared.js';

const SEEN_KEY = 'npsc:tower:d3-chapter-seen:';
const AUTO_KEY = 'npsc:tower:d3-chapter-auto';
export const CHAPTER_MODE_KEY = 'npsc:tower:d3-chapter-mode';
export const CHAPTER_MODES = Object.freeze([
  {id: 'off', label: '끄기', caption: '장소 이동 표제 화면을 띄우지 않아.'},
  {id: 'first', label: '처음 가는 곳만', caption: '저장 기록마다 새 장소에 처음 들어설 때 한 번만 띄워.'},
  {id: 'always', label: '모두 켜기', caption: '마을이나 층을 이동할 때마다 표제 화면을 띄워.'},
]);
const CHAPTER_MODE_SET = new Set(CHAPTER_MODES.map(option => option.id));
const HOLD_MS = 2800;

export function normalizeChapterMode(mode) {
  return CHAPTER_MODE_SET.has(mode) ? mode : 'first';
}

export function chapterModeInfo(mode) {
  const id = normalizeChapterMode(mode);
  return CHAPTER_MODES.find(option => option.id === id) || CHAPTER_MODES[1];
}

export const chapterModePrefs = {
  get(store = globalThis.localStorage) {
    try { return normalizeChapterMode(store?.getItem?.(CHAPTER_MODE_KEY)); } catch { return 'first'; }
  },
  set(mode, store = globalThis.localStorage) {
    const next = normalizeChapterMode(mode);
    try { store?.setItem?.(CHAPTER_MODE_KEY, next); } catch { /* 저장이 막힌 브라우저에서도 현재 세션은 유지한다 */ }
    return next;
  },
};

export function formatChapterDescription(text) {
  return String(text || '').trim().replace(/(?<!\.)\.\s+(?=[^\s])/gu, '.\n');
}

const safeBgUrl = value => String(value || '').replace(/['"\\()\r\n]/g, '');

const VOYAGE_RE = /^(?:스발렌|발테라|아르데나|미르자르|사라와|네브라)\b/u;
const HARBOUR_ZONES = new Set(['돛나루', '숨비곶', '구름닻', '비늘못', '반짝만', '해가림']);

function voyageEmblem(zone, sub) {
  const isOverseas = VOYAGE_RE.test(sub);
  const isHarbour = !isOverseas && HARBOUR_ZONES.has(zone);
  if (!isOverseas && !isHarbour) return '';
  const tag = isOverseas ? '원양 입항 · VOYAGE PASS' : '관문 출항항 · HARBOUR';
  return `<div class="d3-chapter-voyage" aria-hidden="true">
    <svg class="d3-chapter-route" viewBox="0 0 340 46" focusable="false">
      <path class="d3-route-arc" d="M 16 38 Q 170 4 324 38" fill="none" stroke="currentColor" stroke-width="1.25" stroke-dasharray="4 4"/>
      <rect x="12" y="34" width="7" height="7" transform="rotate(45 15.5 37.5)" fill="none" stroke="currentColor" stroke-width="1.1"/>
      <rect x="321" y="34" width="7" height="7" transform="rotate(45 324.5 37.5)" fill="currentColor"/>
      <circle cx="170" cy="21" r="13" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="2.5 2"/>
      <path d="M170 11 L172.2 18.8 L180 21 L172.2 23.2 L170 31 L167.8 23.2 L160 21 L167.8 18.8 Z" fill="currentColor" opacity=".82"/>
    </svg>
    <span class="d3-chapter-stamp">${esc(tag)}</span>
  </div>`;
}

// The same artwork frames map arrivals and account loading; only copy changes.
export function chapterContent({zone,sub='',description='',isFloor=false,titleId=''}) {
  const formatted = formatChapterDescription(description);
  const voyage = !isFloor ? voyageEmblem(zone, sub) : '';
  return `<span class="d3-chapter-ring" aria-hidden="true"></span><span class="d3-chapter-orbit" aria-hidden="true"></span>
    <div class="d3-chapter-body${voyage ? ' is-voyage' : ''}">
      ${voyage}
      <span class="d3-chapter-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <h2${titleId ? ` id="${esc(titleId)}"` : ''}><span aria-hidden="true">·</span> ${esc(zone)} <span aria-hidden="true">·</span></h2>
      ${sub ? `<p class="d3-chapter-sub${isFloor ? '' : ' is-region'}">${esc(sub)}</p>` : ''}
      ${formatted ? `<p class="d3-chapter-desc"${titleId ? ` id="${esc(titleId)}-description"` : ''}>${esc(formatted)}</p>` : ''}
    </div>`;
}

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장이 막힌 브라우저에서는 매번 보여 줘도 된다 */ }
}

/** 지역 이동 화면 옵션(끄기 · 처음 가는 곳만 · 모두 켜기)에 따라 이번 이동에서 표제를 띄울지 결정한다. */
export function chapterDue(slotId, placeId, mode = chapterModePrefs.get()) {
  const resolved = normalizeChapterMode(mode);
  if (resolved === 'off') return false;
  const raw = read(SEEN_KEY + slotId, []);
  const seen = Array.isArray(raw) ? raw : [];
  const already = seen.includes(placeId);
  if (!already) write(SEEN_KEY + slotId, [...seen, placeId].slice(-400));
  if (resolved === 'always') return true;
  return !already;
}

let open = null;

export function closeChapter() {
  if (!open) return;
  const {el, timer, onKey, focusBack} = open;
  open = null;
  clearTimeout(timer);
  document.removeEventListener('keydown', onKey, true);
  el.classList.add('is-leaving');
  setTimeout(() => el.remove(), 320);
  focusBack?.focus?.({preventScroll: true});
}

export function showChapter(host, {kind = 'floor', zone, floor = null, subtitle = '', boss = false, description = '', art = ''}) {
  closeChapter();
  const auto = read(AUTO_KEY, true) !== false;
  const isFloor = kind === 'floor' && floor !== null && floor !== undefined;
  const sub = isFloor ? `Floor ${floor}${boss ? ' · Zone Boss' : ''}` : subtitle;
  const ariaLabel = isFloor ? `${floor}층 ${zone}에 들어선다` : `${zone}에 들어선다`;
  const artUrl = safeBgUrl(art);
  const el = document.createElement('div');
  el.className = 'd3-chapter' + (isFloor ? '' : ' is-town') + (artUrl ? ' has-art' : '');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', ariaLabel);
  const backdrop = artUrl
    ? `<span class="d3-chapter-art" style="background-image:url('${esc(artUrl)}')" aria-hidden="true"></span><span class="d3-chapter-scrim" aria-hidden="true"></span><span class="d3-chapter-rule is-top" aria-hidden="true"></span><span class="d3-chapter-rule is-bot" aria-hidden="true"></span>`
    : '';
  el.innerHTML = `${backdrop}<div class="d3-chapter-tools">
      <button type="button" data-chapter="auto" aria-pressed="${auto}" title="잠시 뒤 저절로 넘어가기">자동 →</button>
      <button type="button" data-chapter="skip">넘기기</button>
    </div>
    ${chapterContent({zone,sub,description,isFloor})}`;
  const state = {el, timer: 0, focusBack: document.activeElement};
  const arm = on => { clearTimeout(state.timer); state.timer = on ? setTimeout(closeChapter, HOLD_MS) : 0; };
  state.onKey = event => {
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); closeChapter(); }
  };
  el.addEventListener('click', event => {
    const button = event.target.closest('[data-chapter]');
    if (button?.dataset.chapter === 'auto') {
      const next = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(next));
      write(AUTO_KEY, next);
      arm(next);
      event.stopPropagation();
      return;
    }
    closeChapter();
  });
  document.addEventListener('keydown', state.onKey, true);
  host.append(el);
  open = state;
  el.querySelector('[data-chapter="skip"]').focus({preventScroll: true});
  arm(auto);
}
