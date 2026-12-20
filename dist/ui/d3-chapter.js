// 리뉴얼(D-3) 「장소 들어서기」 표제 화면. 새 층이나 마을에 처음 들어설 때 잠깐 구역·마을 이름을 보여 준다.
// 화면 연출만 맡는다. 게임 상태는 읽기만 하고, 본 장소 목록과 자동 넘김 여부만 이 브라우저에 적어 둔다.
import {dsIcon, escapeHTML as esc} from './shared.js';

const SEEN_KEY = 'npsc:tower:d3-chapter-seen:';
const DAY_KEY = 'npsc:tower:d3-chapter-day:';
const AUTO_KEY = 'npsc:tower:d3-chapter-auto';
export const CHAPTER_MODE_KEY = 'npsc:tower:d3-chapter-mode';
export const CHAPTER_MODES = Object.freeze([
  {id: 'off', label: '끄기', caption: '장소 이동 · 새 날 표제 화면을 띄우지 않아.'},
  {id: 'first', label: '처음 가는 곳만', caption: '저장 기록마다 새 장소에 처음 들어설 때 한 번만 띄워. 새 날 표제는 날이 바뀔 때마다 띄워.'},
  {id: 'always', label: '모두 켜기', caption: '마을이나 층을 이동할 때마다, 그리고 날이 바뀔 때마다 표제 화면을 띄워.'},
]);
const CHAPTER_MODE_SET = new Set(CHAPTER_MODES.map(option => option.id));
const HOLD_MIN_MS = 3500;
const HOLD_BASE_MS = 3000;
const HOLD_WEATHER_MS = 500;
const HOLD_CHAR_MS = 55;
const HOLD_MAX_MS = 7000;

/** 표제 화면이 저절로 넘어가기 전 머무는 시간(ms). 글자 길이와 날씨·시간대 줄을 읽을 여유를 두고 계산한다. */
export function chapterHoldMs({description = '', weather = null} = {}) {
  const textLen = String(description || '').trim().replace(/\s+/g, ' ').length;
  const hasWeather = Boolean(weather && [weather.season, weather.label, weather.period].some(part => String(part || '').trim()));
  const total = HOLD_BASE_MS + (hasWeather ? HOLD_WEATHER_MS : 0) + textLen * HOLD_CHAR_MS;
  return Math.max(HOLD_MIN_MS, Math.min(HOLD_MAX_MS, total));
}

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

/** 표제 아래 한 줄: 계절 ◆ 날씨 ◆ 시간대. 상자 없이 표제의 가는 가로줄과 같은 결로 놓는다. 날씨가 없는 곳(탑 층 · 실내)은 계절과 시간대만. */
export function chapterWeatherLine(weather) {
  if (!weather) return '';
  const parts = [weather.season, weather.label, weather.period].map(part => String(part || '').trim()).filter(Boolean);
  if (!parts.length) return '';
  const mark = weather.label && weather.icon ? dsIcon(weather.icon, {size: 'xs', className: 'd3-chapter-weather-ico'}) : '';
  return `<p class="d3-chapter-weather" aria-label="${esc(parts.join(', '))}">${mark}${parts.map(part => `<span>${esc(part)}</span>`).join('<i aria-hidden="true"></i>')}</p>`;
}

const MONTH_WORDS = ['일월', '이월', '삼월', '사월', '오월', '유월', '칠월', '팔월', '구월', '시월', '십일월', '십이월'];
const DAY_UNITS = ['', '하루', '이틀', '사흘', '나흘', '닷새', '엿새', '이레', '여드레', '아흐레'];

/** 일력 표제의 한글 날짜: 12월 21일 → 「십이월 스무하루」. */
export function koreanDateWords(month, dayOfMonth) {
  const m = Number(month), d = Number(dayOfMonth);
  if (!Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(d) || d < 1 || d > 31) return '';
  const day = d === 1 ? '초하루' : d < 10 ? DAY_UNITS[d] : d === 10 ? '열흘' : d < 20 ? '열' + DAY_UNITS[d - 10]
    : d === 20 ? '스무날' : d < 30 ? '스무' + DAY_UNITS[d - 20] : d === 30 ? '서른날' : '서른하루';
  return MONTH_WORDS[m - 1] + ' ' + day;
}

/** 「새 날」 일력 표제 본문. 장소 표제와 같은 틀(마름모 · 큰 제목 · 버금 줄 · 날씨 한 줄)을 쓴다. */
export function dayChapterContent({month, dayOfMonth, dayCount = 0, zone = '', weather = null}) {
  const words = koreanDateWords(month, dayOfMonth);
  const sub = [words, zone].filter(Boolean).join(' · ');
  return `<span class="d3-chapter-ring" aria-hidden="true"></span><span class="d3-chapter-orbit" aria-hidden="true"></span>
    <div class="d3-chapter-body is-day">
      <span class="d3-chapter-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <p class="d3-chapter-kicker">새 날${dayCount ? ` · ${esc(dayCount)}일차` : ''}</p>
      <h2 class="d3-chapter-date" aria-label="${esc(month)}월 ${esc(dayOfMonth)}일"><span aria-hidden="true">${esc(month)}</span><i aria-hidden="true">·</i><span aria-hidden="true">${esc(dayOfMonth)}</span></h2>
      ${sub ? `<p class="d3-chapter-sub is-region">${esc(sub)}</p>` : ''}
      ${chapterWeatherLine(weather)}
    </div>`;
}

// The same artwork frames map arrivals and account loading; only copy changes.
export function chapterContent({zone,sub='',description='',isFloor=false,titleId='',weather=null}) {
  const formatted = formatChapterDescription(description);
  const voyage = !isFloor ? voyageEmblem(zone, sub) : '';
  return `<span class="d3-chapter-ring" aria-hidden="true"></span><span class="d3-chapter-orbit" aria-hidden="true"></span>
    <div class="d3-chapter-body${voyage ? ' is-voyage' : ''}">
      ${voyage}
      <span class="d3-chapter-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <h2${titleId ? ` id="${esc(titleId)}"` : ''}><span aria-hidden="true">·</span> ${esc(zone)} <span aria-hidden="true">·</span></h2>
      ${sub ? `<p class="d3-chapter-sub${isFloor ? '' : ' is-region'}">${esc(sub)}</p>` : ''}
      ${chapterWeatherLine(weather)}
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

/** 날이 바뀐 뒤 처음 맞는 낮 장면(04시~21시 전)에서 「새 날」 표제를 띄울지 정한다.
 *  sync=true(기록을 막 불러온 첫 화면)이면 지금 날만 적어 두고 띄우지 않는다. 한밤(21시~04시)에 넘긴 날은 날이 밝을 때까지 미룬다. */
export function newDayDue(slotId, dayCount, hour, {mode = chapterModePrefs.get(), sync = false} = {}) {
  const day = Number(dayCount), h = Number(hour);
  if (!Number.isInteger(day) || day < 1) return false;
  const key = DAY_KEY + slotId;
  const seen = Number(read(key, 0));
  if (sync || !Number.isInteger(seen) || seen < 1 || day < seen) { if (seen !== day) write(key, day); return false; }
  if (day === seen) return false;
  if (!(h >= 4 && h < 21)) return false;
  write(key, day);
  return normalizeChapterMode(mode) !== 'off';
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

export function showChapter(host, {kind = 'floor', zone, floor = null, subtitle = '', boss = false, description = '', art = '', weather = null, month = 0, dayOfMonth = 0, dayCount = 0}) {
  closeChapter();
  const auto = read(AUTO_KEY, true) !== false;
  const isDay = kind === 'day';
  const isFloor = !isDay && kind === 'floor' && floor !== null && floor !== undefined;
  const sub = isFloor ? `Floor ${floor}${boss ? ' · Zone Boss' : ''}` : subtitle;
  const ariaLabel = isDay ? `${month}월 ${dayOfMonth}일, 새 날이 밝았다` : isFloor ? `${floor}층 ${zone}에 들어선다` : `${zone}에 들어선다`;
  const artUrl = safeBgUrl(art);
  const el = document.createElement('div');
  el.className = 'd3-chapter' + (isDay ? ' is-day' : isFloor ? '' : ' is-town') + (artUrl ? ' has-art' : '');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', ariaLabel);
  const backdrop = artUrl
    ? `<span class="d3-chapter-art" style="background-image:url('${esc(artUrl)}')" aria-hidden="true"></span><span class="d3-chapter-scrim" aria-hidden="true"></span><span class="d3-chapter-rule is-top" aria-hidden="true"></span><span class="d3-chapter-rule is-bot" aria-hidden="true"></span>`
    : '';
  el.innerHTML = `${backdrop}<div class="d3-chapter-tools">
      <button type="button" data-chapter="auto" aria-pressed="${auto}" title="잠시 뒤 저절로 넘어가기">자동 →</button>
      <button type="button" data-chapter="skip">넘기기</button>
    </div>
    ${isDay ? dayChapterContent({month,dayOfMonth,dayCount,zone,weather}) : chapterContent({zone,sub,description,isFloor,weather})}`;
  const holdMs = chapterHoldMs({description, weather});
  el.style?.setProperty?.('--d3-chapter-hold', `${holdMs}ms`);
  const state = {el, timer: 0, focusBack: document.activeElement};
  const arm = on => { clearTimeout(state.timer); state.timer = on ? setTimeout(closeChapter, holdMs) : 0; };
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
