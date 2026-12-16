// 일정표 개편 1단계 — 플레이어가 직접 적는 「내 일정」과 「할 일」.
// 플레이어의 메모라서 세이브 본문(턴 되돌리기 · 장면 대기)과 따로, 슬롯별로 기기에 둔다.
// 날짜는 게임 달력의 날짜 문자열(YYYY-MM-DD)로 적는다. 시계를 바로잡아도 적어 둔 날이 밀리지 않는다.
// 메모는 사실을 만들지 않는다: 여기 적은 약속으로 인물이 그 자리에 나오지 않는다(그건 편지 약속의 몫이다).
import {worldTime} from './world-clock.js';

export const PLANNER_VERSION = 1;
export const PLANNER_KEY_PREFIX = 'npsc:tower:planner:v1:';
export const PLANNER_LIMITS = Object.freeze({events: 60, todos: 40, title: 40, note: 200, daysAhead: 30, keepDays: 7});

const DAY_MS = 86_400_000;
const DAY_MINUTES = 1440;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/u;
const ID_RE = /^[a-z]\d{1,9}$/u;
const WEEKDAYS = Object.freeze(['일', '월', '화', '수', '목', '금', '토']);

export function emptyPlanner() {
  return {version: PLANNER_VERSION, seq: 0, events: [], todos: []};
}

const cleanText = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max);

function utcOf(key) {
  const m = DATE_RE.exec(String(key || ''));
  if (!m) return NaN;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(utc);
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? utc : NaN;
}

export const validDateKey = key => Number.isFinite(utcOf(key));

export function dateKeyOf({year, month, dayOfMonth}) {
  return String(year).padStart(4, '0') + '-' + String(month).padStart(2, '0') + '-' + String(dayOfMonth).padStart(2, '0');
}

export function shiftDateKey(key, days) {
  const d = new Date(utcOf(key) + Math.trunc(days) * DAY_MS);
  return dateKeyOf({year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, dayOfMonth: d.getUTCDate()});
}

// to가 from보다 며칠 뒤인가(앞이면 음수).
export function dayOffset(fromKey, toKey) {
  return Math.round((utcOf(toKey) - utcOf(fromKey)) / DAY_MS);
}

export function dateLabel(key) {
  const d = new Date(utcOf(key));
  return (d.getUTCMonth() + 1) + '월 ' + d.getUTCDate() + '일 (' + WEEKDAYS[d.getUTCDay()] + ')';
}

export function clockText(minutes) {
  const m = ((Math.round(minutes) % DAY_MINUTES) + DAY_MINUTES) % DAY_MINUTES;
  return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

// "18:30" · "1830" · "18" → 분. 게임 시계는 24시간제라 오전 · 오후를 받지 않는다. 형식이 아니면 null.
export function parseClock(text) {
  const m = /^(\d{1,2})(?:\s*[:시]\s*(\d{1,2})?\s*분?|(\d{2}))?$/u.exec(String(text ?? '').trim());
  if (!m) return null;
  const hour = Number(m[1]), minute = Number(m[2] ?? m[3] ?? 0);
  return hour < 24 && minute < 60 ? hour * 60 + minute : null;
}

function normalEvent(raw) {
  if (!raw || typeof raw !== 'object' || !ID_RE.test(raw.id) || !validDateKey(raw.date)) return null;
  const title = cleanText(raw.title, PLANNER_LIMITS.title);
  const start = Number(raw.start);
  if (!title || !Number.isInteger(start) || start < 0 || start >= DAY_MINUTES) return null;
  const end = Number.isInteger(raw.end) && raw.end > start && raw.end <= DAY_MINUTES ? raw.end : Math.min(DAY_MINUTES, start + 60);
  const event = {id: raw.id, title, date: raw.date, start, end};
  const place = typeof raw.place === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/u.test(raw.place) ? raw.place : '';
  if (place) event.place = place;
  const note = cleanText(raw.note, PLANNER_LIMITS.note);
  if (note) event.note = note;
  return event;
}

function normalTodo(raw) {
  if (!raw || typeof raw !== 'object' || !ID_RE.test(raw.id)) return null;
  const title = cleanText(raw.title, PLANNER_LIMITS.title);
  if (!title) return null;
  const todo = {id: raw.id, title, done: raw.done === true};
  if (todo.done && validDateKey(raw.doneDate)) todo.doneDate = raw.doneDate;
  return todo;
}

// 기기에서 읽은 값은 믿지 않는다. 형식이 어긋난 줄은 버리고 한도 안으로 자른다.
export function normalizePlanner(raw) {
  const out = emptyPlanner();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const seen = new Set();
  const take = (list, normal, limit) => {
    const rows = [];
    for (const row of Array.isArray(list) ? list : []) {
      const item = normal(row);
      if (!item || seen.has(item.id)) continue;
      seen.add(item.id);
      rows.push(item);
      if (rows.length >= limit) break;
    }
    return rows;
  };
  out.events = take(raw.events, normalEvent, PLANNER_LIMITS.events);
  out.todos = take(raw.todos, normalTodo, PLANNER_LIMITS.todos);
  const highest = Math.max(0, ...[...seen].map(id => Number(id.slice(1))));
  out.seq = Math.max(Number.isSafeInteger(raw.seq) && raw.seq >= 0 ? raw.seq : 0, highest);
  return out;
}

// 오래 지난 일정과, 끝낸 지 이레가 넘은 할 일을 걷어 낸다. 바뀐 것이 없으면 같은 객체를 돌려준다.
export function prunePlanner(planner, todayKey) {
  if (!validDateKey(todayKey)) return planner;
  const keep = PLANNER_LIMITS.keepDays;
  const events = planner.events.filter(row => dayOffset(row.date, todayKey) <= keep);
  const todos = planner.todos.filter(row => !row.done || !row.doneDate || dayOffset(row.doneDate, todayKey) <= keep);
  return events.length === planner.events.length && todos.length === planner.todos.length ? planner : {...planner, events, todos};
}

// 일정 하나를 더한다. 실패하면 {error}에 사유를 적어 돌려준다(단추를 숨기지 않고 사유를 보이기 위해).
export function addPlannerEvent(planner, input, todayKey) {
  const title = cleanText(input?.title, PLANNER_LIMITS.title);
  if (!title) return {error: '제목을 적어 줘.'};
  if (planner.events.length >= PLANNER_LIMITS.events) return {error: '일정은 ' + PLANNER_LIMITS.events + '개까지 적을 수 있어. 지난 일정을 지워 줘.'};
  if (!validDateKey(input?.date)) return {error: '날짜를 골라 줘.'};
  const ahead = dayOffset(todayKey, input.date);
  if (ahead < 0) return {error: '지난 날에는 적을 수 없어.'};
  if (ahead > PLANNER_LIMITS.daysAhead) return {error: PLANNER_LIMITS.daysAhead + '일 뒤까지만 적을 수 있어.'};
  const start = Number(input.start);
  if (!Number.isInteger(start) || start < 0 || start >= DAY_MINUTES) return {error: '시작 시각을 확인해 줘.'};
  let end = Number(input.end);
  if (!Number.isInteger(end)) end = start + 60;
  if (end <= start) return {error: '끝나는 시각이 시작보다 늦어야 해.'};
  const seq = planner.seq + 1;
  const event = normalEvent({id: 'e' + seq, title, date: input.date, start, end: Math.min(DAY_MINUTES, end), place: input.place, note: input.note});
  if (!event) return {error: '일정을 확인해 줘.'};
  return {planner: {...planner, seq, events: [...planner.events, event]}, event};
}

export function removePlannerEvent(planner, id) {
  const events = planner.events.filter(row => row.id !== id);
  return events.length === planner.events.length ? planner : {...planner, events};
}

export function addPlannerTodo(planner, titleText) {
  const title = cleanText(titleText, PLANNER_LIMITS.title);
  if (!title) return {error: '할 일을 적어 줘.'};
  let todos = planner.todos;
  if (todos.length >= PLANNER_LIMITS.todos) {
    // 자리가 없으면 가장 먼저 끝낸 할 일 하나를 걷어 낸다. 끝낸 것이 없으면 사유와 함께 막는다.
    const done = todos.findIndex(row => row.done);
    if (done < 0) return {error: '할 일은 ' + PLANNER_LIMITS.todos + '개까지 적을 수 있어.'};
    todos = todos.filter((_, index) => index !== done);
  }
  const seq = planner.seq + 1;
  const todo = {id: 't' + seq, title, done: false};
  return {planner: {...planner, seq, todos: [...todos, todo]}, todo};
}

export function togglePlannerTodo(planner, id, todayKey) {
  let changed = false;
  const todos = planner.todos.map(row => {
    if (row.id !== id) return row;
    changed = true;
    return row.done ? {id: row.id, title: row.title, done: false} : {...row, done: true, ...(validDateKey(todayKey) ? {doneDate: todayKey} : {})};
  });
  return changed ? {...planner, todos} : planner;
}

export function removePlannerTodo(planner, id) {
  const todos = planner.todos.filter(row => row.id !== id);
  return todos.length === planner.todos.length ? planner : {...planner, todos};
}

// ---------------------------------------------------------------- 기기 저장 (슬롯별)

const cache = new Map(); // slotId -> planner
const defaultStorage = () => { try { return globalThis.localStorage || null; } catch { return null; } };
const goodSlot = id => typeof id === 'string' && /^[a-z0-9-]{1,96}$/iu.test(id);

export function plannerFor(slotId, storage = defaultStorage()) {
  if (!goodSlot(slotId)) return emptyPlanner();
  if (cache.has(slotId)) return cache.get(slotId);
  let planner = emptyPlanner();
  try {
    const raw = storage?.getItem(PLANNER_KEY_PREFIX + slotId);
    if (raw) planner = normalizePlanner(JSON.parse(raw));
  } catch { /* 읽지 못하면 빈 일정표로 연다. */ }
  cache.set(slotId, planner);
  return planner;
}

// 저장소가 막혀 있어도 이번에 적은 것은 창을 닫을 때까지 남는다.
export function commitPlanner(slotId, planner, storage = defaultStorage()) {
  if (!goodSlot(slotId)) return false;
  const next = normalizePlanner(planner);
  cache.set(slotId, next);
  try {
    storage?.setItem(PLANNER_KEY_PREFIX + slotId, JSON.stringify(next));
    return Boolean(storage);
  } catch { return false; }
}

export function forgetPlannerCache(slotId) {
  if (slotId === undefined) cache.clear();
  else cache.delete(slotId);
}

// ---------------------------------------------------------------- 게임 시각과 맞추기

export function plannerToday(state) {
  return state?.clock ? dateKeyOf(worldTime(state)) : '';
}

// 일정표 격자에 올릴 내 일정 줄. 오늘부터 span일 치(기본 이레)만 돌려준다.
export function plannerWeekRows(state, storage, span = 7) {
  if (!state?.clock || !goodSlot(state.id)) return [];
  const today = plannerToday(state);
  const t = worldTime(state);
  const nowMinutes = t.hour * 60 + t.minute;
  return plannerFor(state.id, storage).events
    .map(row => ({...row, dayOffset: dayOffset(today, row.date)}))
    .filter(row => row.dayOffset >= 0 && row.dayOffset < span)
    .map(row => ({...row, past: row.dayOffset === 0 && nowMinutes >= row.end, openNow: row.dayOffset === 0 && nowMinutes >= row.start && nowMinutes < row.end}))
    .sort((a, b) => a.dayOffset - b.dayOffset || a.start - b.start || a.id.localeCompare(b.id));
}

// 남은 때를 말로. 60분 안쪽은 분, 그 뒤는 시간 · 분.
export function remainText(minutes) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 1) return '곧';
  if (m < 60) return m + '분 뒤';
  const hours = Math.floor(m / 60), rest = m % 60;
  return rest ? hours + '시간 ' + rest + '분 뒤' : hours + '시간 뒤';
}

const HEADLINE_KINDS = new Set(['mine', 'climax', 'mail']);
export const PLANNER_SOON_MINUTES = 60;

// 윗줄 띠와 오늘 쪽지에 올릴 것을 일주일 일정 모델에서 고른다.
// 내 일정 · 참여 중인 소식의 절정 · 편지 약속만 본다(매일 도는 정기 일정과 아직 받지 않은 소식은 띠를 채우지 않는다).
export function plannerAgenda(items, nowMinutes) {
  const rows = (Array.isArray(items) ? items : [])
    .filter(item => HEADLINE_KINDS.has(item.kind) && !item.recurring)
    .map(item => {
      const startIn = item.dayIdx * DAY_MINUTES + item.startMin - nowMinutes;
      const endIn = item.dayIdx * DAY_MINUTES + Math.max(item.endMin, item.startMin + 1) - nowMinutes;
      const phase = endIn <= 0 ? 'past' : startIn <= 0 ? 'now' : startIn <= PLANNER_SOON_MINUTES ? 'soon' : 'next';
      return {...item, startIn, endIn, phase};
    })
    .sort((a, b) => a.startIn - b.startIn || String(a.id).localeCompare(String(b.id)));
  const live = rows.filter(row => row.phase !== 'past');
  const headline = live.find(row => row.phase === 'now') || live[0] || null;
  const today = rows.filter(row => row.dayIdx === 0);
  const upcoming = live.filter(row => row.dayIdx > 0);
  return {headline, today, upcoming};
}
