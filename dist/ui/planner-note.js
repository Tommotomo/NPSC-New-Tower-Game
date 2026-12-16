// 일정표 개편 — 윗줄 일정 띠와 「오늘 쪽지」(C안 확정, 12월 17일).
// 띠: 목적지 바로 뒤에 다음 일정 하나. 누르면 띠 아래로 쪽지가 내려 펼쳐진다.
// 쪽지: 오늘 일정 · 할 일 · 한 줄 입력. 핀을 켜면 떠 있는 창이 되어 머리줄을 끌어 옮기고, 접으면 한 줄만 남는다.
// 핀 · 접힘 · 놓은 자리는 기기에 남긴다. 일정과 할 일 자체는 game/planner.js가 슬롯별로 보관한다.
// 여기의 단추는 게임 명령이 아니다(data-act를 쓰지 않는다). 턴 · 시간 · 세이브를 건드리지 않는다.
import {dsIcon, escapeHTML as h} from './shared.js';
import {placeById} from '../game/data.js';
import {worldTime} from '../game/world-clock.js';
import {weeklyScheduleModel} from '../game/weekly-schedule.js';
import {
  PLANNER_LIMITS, addPlannerEvent, addPlannerTodo, clockText, commitPlanner, dateLabel, parseClock, plannerAgenda, plannerFor,
  plannerToday, prunePlanner, remainText, removePlannerEvent, removePlannerTodo, shiftDateKey, togglePlannerTodo, validDateKey,
} from '../game/planner.js';

export const PLANNER_NOTE_PREFS_KEY = 'npsc:tower:planner-note:v1';
// 띠와 쪽지가 내다보는 날 수(오늘 포함). 일정표 주간 격자는 이레, 월간은 31일이지만 쪽지는 두 주를 본다.
export const PLANNER_NOTE_DAYS = 14;
const EDGE = 8;
const ANCHOR_GAP = 6;

// 띠(머리줄 렌더)와 쪽지(컨트롤러)가 함께 보는 화면 상태.
const ui = {open: false, pinned: false, collapsed: false, left: null, top: null, adding: false, error: '', todoError: ''};
const draft = {todo: '', event: null};

export function readPlannerNotePrefs(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(PLANNER_NOTE_PREFS_KEY) || 'null');
    if (!raw || typeof raw !== 'object') return {pinned: false, collapsed: false, left: null, top: null};
    const num = value => (Number.isFinite(value) ? Math.round(value) : null);
    const left = num(raw.left), top = num(raw.top);
    const pinned = raw.pinned === true;
    return {pinned, collapsed: pinned && raw.collapsed === true, left: left === null || top === null ? null : left, top: left === null || top === null ? null : top};
  } catch { return {pinned: false, collapsed: false, left: null, top: null}; }
}

export function writePlannerNotePrefs(storage, prefs) {
  try {
    storage?.setItem(PLANNER_NOTE_PREFS_KEY, JSON.stringify({pinned: Boolean(prefs.pinned), collapsed: Boolean(prefs.pinned && prefs.collapsed), left: prefs.left, top: prefs.top}));
    return true;
  } catch { return false; }
}

// 놓은 자리는 화면 가장자리 8px 안으로만. 쪽지가 화면보다 크면 왼쪽 위에 붙인다.
export function clampNotePlace(place, {width, height, viewWidth, viewHeight, edge = EDGE}) {
  const maxLeft = Math.max(edge, viewWidth - width - edge);
  const maxTop = Math.max(edge, viewHeight - height - edge);
  return {
    left: Math.round(Math.min(Math.max(Number.isFinite(place?.left) ? place.left : edge, edge), maxLeft)),
    top: Math.round(Math.min(Math.max(Number.isFinite(place?.top) ? place.top : edge, edge), maxTop)),
  };
}

function dayWord(dayIdx, days) {
  return dayIdx === 0 ? '오늘' : dayIdx === 1 ? '내일' : dayIdx === 2 ? '모레' : (days?.[dayIdx]?.date || dayIdx + '일 뒤');
}

let memo = null;
function viewFor(state) {
  const planner = plannerFor(state.id);
  const key = [state.id, state.revision, state.updatedAt, state.turn, state.place, state.clock?.elapsedMinutes, state.pendingReply?.id || ''].join('/');
  if (memo && memo.key === key && memo.planner === planner) return memo.view;
  const model = weeklyScheduleModel(state, null, {span: PLANNER_NOTE_DAYS});
  const view = {model, planner, today: plannerToday(state), time: worldTime(state), agenda: plannerAgenda(model.items, model.nowMinutes)};
  memo = {key, planner, view};
  return view;
}

const noteShown = () => ui.open && !(ui.pinned && ui.collapsed);

function headlineParts(view) {
  const head = view.agenda.headline;
  if (!head) return {phase: 'empty', key: '', time: '', title: '오늘 쪽지', rem: '', here: false, label: '오늘 쪽지 열기 · 잡힌 일정 없음'};
  const later = head.dayIdx > 0;
  const phase = head.phase === 'now' ? 'now' : head.phase === 'soon' ? 'soon' : later ? 'later' : 'next';
  const key = phase === 'now' ? '지금' : phase === 'soon' ? '곧' : '다음';
  const time = (later ? dayWord(head.dayIdx, view.model.allDays) + ' ' : '') + head.startClock;
  const here = phase === 'now' && head.here;
  const rem = phase === 'now' ? (here || !head.place ? '' : head.placeName) : later ? '' : remainText(head.startIn);
  const label = [key, time, head.title, here ? '지금 여기' : rem].filter(Boolean).join(' · ');
  return {phase, key, time, title: head.title, rem, here, label};
}

// 머리줄(game-app.js header)에 끼우는 띠. 일정이 없어도 쪽지를 여는 손잡이로 남긴다.
export function plannerStripHTML(state) {
  if (!state?.clock) return '';
  const part = headlineParts(viewFor(state));
  return '<button type="button" class="top-planner-bar" id="top-planner-bar" data-planner="toggle" data-phase="' + part.phase + '"' +
    ' aria-haspopup="dialog" aria-controls="planner-note" aria-expanded="' + noteShown() + '" aria-label="' + h(part.label) + '" title="' + h(part.label) + '">' +
    '<span class="top-plan-diamond" aria-hidden="true"></span>' +
    (part.key ? '<span class="top-plan-k">' + h(part.key) + '</span>' : '') +
    (part.time ? '<span class="top-plan-time">' + h(part.time) + '</span>' : '') +
    '<span class="top-plan-v">' + h(part.title) + '</span>' +
    (part.here ? '<span class="ds-badge ds-badge--status top-plan-here" data-tone="accent">여기</span>' : '') +
    (part.rem ? '<span class="top-plan-rem">' + h(part.rem) + '</span>' : '') +
    '<span class="top-plan-caret" aria-hidden="true">' + dsIcon('chevron-down', {size: 'xs'}) + '</span>' +
  '</button>';
}

function iconButton(action, glyph, label, {pressed = null, extra = ''} = {}) {
  return '<button type="button" class="ds-btn ds-btn--icon ds-btn--sm pn-tool" data-planner="' + action + '" aria-label="' + h(label) + '" title="' + h(label) + '"' +
    (pressed === null ? '' : ' aria-pressed="' + pressed + '"') + extra + '>' + dsIcon(glyph, {size: 'xs'}) + '</button>';
}

function eventRowHTML(item, view, isNext) {
  const later = item.dayIdx > 0;
  const badge = item.phase === 'past' ? ['neutral', '지남']
    : item.phase === 'now' ? ['accent', item.here ? '지금 · 여기' : '지금']
    : later ? null
    : [isNext ? 'accent' : 'neutral', remainText(item.startIn)];
  const meta = [item.place ? item.placeName : '', item.kindLabel].filter(Boolean).join(' · ');
  return '<div class="pn-row' + (isNext ? ' is-next' : '') + '" data-phase="' + h(item.phase) + '">' +
    '<span class="pn-row-time">' + h(item.startClock) + (later ? '<small>' + h(dayWord(item.dayIdx, view.model.allDays)) + '</small>' : '') + '</span>' +
    '<span class="pn-row-body">' +
      '<span class="pn-row-title"><i class="pn-mark" data-kind="' + h(item.kind) + '" aria-hidden="true"></i><span>' + h(item.title) + '</span></span>' +
      '<span class="pn-row-meta">' + h(meta) + '</span>' +
    '</span>' +
    (badge ? '<span class="ds-badge ds-badge--status" data-tone="' + badge[0] + '">' + h(badge[1]) + '</span>' : '') +
    (item.kind === 'mine' ? '<button type="button" class="ds-btn ds-btn--icon ds-btn--xs pn-x" data-planner="event-del" data-id="' + h(item.plannerId) + '" aria-label="' + h(item.title) + ' 지우기" title="지우기">' + dsIcon('x', {size: 'xs'}) + '</button>' : '') +
  '</div>';
}

function defaultEventDraft(state, view) {
  const t = view.time;
  let start = (t.hour + 1) * 60, date = view.today;
  if (start >= 1440) { start = 9 * 60; date = shiftDateKey(view.today, 1); }
  return {title: '', date, start: clockText(start), end: clockText(Math.min(start + 60, 1439)), place: placeById[state.place] ? state.place : '', note: ''};
}

function eventFormHTML(state, view) {
  const d = draft.event || defaultEventDraft(state, view);
  const days = Array.from({length: PLANNER_LIMITS.daysAhead + 1}, (_, i) => {
    const key = shiftDateKey(view.today, i);
    const label = (i === 0 ? '오늘 · ' : i === 1 ? '내일 · ' : i === 2 ? '모레 · ' : '') + dateLabel(key);
    return '<option value="' + key + '"' + (key === d.date ? ' selected' : '') + '>' + h(label) + '</option>';
  }).join('');
  const seen = new Set();
  const places = [state.place, ...(Array.isArray(state.visited) ? state.visited : [])]
    .filter(id => placeById[id] && !seen.has(id) && seen.add(id))
    .map(id => '<option value="' + h(id) + '"' + (id === d.place ? ' selected' : '') + '>' + h(placeById[id].name + (id === state.place ? ' · 지금 여기' : '')) + '</option>').join('');
  return '<form class="pn-form" data-planner-form="event" novalidate>' +
    '<label>제목<input type="text" class="ds-input ds-input--sm" data-pn-field="title" maxlength="' + PLANNER_LIMITS.title + '" value="' + h(d.title) + '" placeholder="무슨 일정인지" autocomplete="off" required></label>' +
    '<div class="pn-form-row">' +
      '<label>날<select class="ds-select ds-select--sm ds-select-native" data-pn-field="date">' + days + '</select></label>' +
      '<label>시작<input type="text" class="ds-input ds-input--sm" data-pn-field="start" inputmode="numeric" maxlength="5" value="' + h(d.start) + '" placeholder="18:00" autocomplete="off" required></label>' +
      '<label>끝<input type="text" class="ds-input ds-input--sm" data-pn-field="end" inputmode="numeric" maxlength="5" value="' + h(d.end) + '" placeholder="19:00" autocomplete="off"></label>' +
    '</div>' +
    '<div class="pn-form-row is-two">' +
      '<label>장소 · 가 본 곳<select class="ds-select ds-select--sm ds-select-native" data-pn-field="place"><option value="">장소 없음</option>' + places + '</select></label>' +
      '<label>메모<input type="text" class="ds-input ds-input--sm" data-pn-field="note" maxlength="' + PLANNER_LIMITS.note + '" value="' + h(d.note) + '" placeholder="챙길 것" autocomplete="off"></label>' +
    '</div>' +
    '<div class="pn-form-acts">' +
      (ui.error ? '<span class="pn-error" role="alert">' + h(ui.error) + '</span>' : '<span class="pn-hint">게임 시각 기준 · 적어 두는 약속이라 인물이 꼭 오지는 않는다</span>') +
      '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-planner="event-cancel">그만두기</button>' +
      '<button type="submit" class="ds-btn ds-btn--primary ds-btn--sm">적어 두기</button>' +
    '</div>' +
  '</form>';
}

function noteHTML(state, view) {
  const t = view.time;
  if (ui.pinned && ui.collapsed) {
    const part = headlineParts(view);
    return '<div class="pn-bar" data-pn-drag>' +
      '<span class="pn-grip" aria-hidden="true">' + dsIcon('grip-vertical', {size: 'xs'}) + '</span>' +
      (part.time ? '<span class="pn-bar-time">' + h(part.time) + '</span>' : '<span class="pn-bar-diamond" aria-hidden="true"></span>') +
      '<span class="pn-bar-title">' + h(part.title) + '</span>' +
    '</div>' +
    iconButton('expand', 'chevron-down', '쪽지 펼치기') +
    iconButton('pin', 'pin', '띄워 두기 끄기', {pressed: true});
  }

  const head = '<div class="pn-head" data-pn-drag>' +
    (ui.pinned ? '<span class="pn-grip" aria-hidden="true">' + dsIcon('grip-vertical', {size: 'xs'}) + '</span>' : '') +
    '<b class="pn-title" id="planner-note-title">오늘</b>' +
    '<span class="pn-date">' + h(t.month + '월 ' + t.dayOfMonth + '일 (' + t.weekday + ')') + '</span>' +
    '<span class="pn-tools">' +
      (ui.pinned ? iconButton('collapse', 'chevron-up', '쪽지 접기') : '') +
      iconButton('pin', 'pin', ui.pinned ? '띄워 두기 끄기' : '띄워 두기 · 끌어 옮길 수 있다', {pressed: ui.pinned}) +
      iconButton('open-schedule', 'calendar', '일정표 열기') +
      '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-planner="event-new"' + (ui.adding ? ' aria-pressed="true"' : '') + '>' + dsIcon('plus', {size: 'xs'}) + '일정</button>' +
    '</span>' +
  '</div>';

  // 오늘 것과 앞으로 두 주 안의 것을 개수 제한 없이 모두 보인다. 세 줄을 넘으면 목록 안에서 스크롤한다.
  const {today, upcoming, headline} = view.agenda;
  const rows = [...today, ...upcoming];
  const events = rows.length
    ? '<span class="pn-sec-k">' + (today.length ? '일정' : '다가오는 일정') + '</span>' +
      '<div class="pn-rows"' + (rows.length > 3 ? ' id="planner-note-rows" data-scroll="1" tabindex="0" role="group" aria-label="일정 ' + rows.length + '건 · 스크롤"' : '') + '>' +
        rows.map(item => eventRowHTML(item, view, item === headline)).join('') + '</div>'
    : '<span class="pn-sec-k">일정</span><p class="pn-empty">두 주 안에 잡힌 일이 없다. 「+ 일정」으로 적어 둔다.</p>';

  const todos = [...view.planner.todos].sort((a, b) => Number(a.done) - Number(b.done));
  const todoRows = todos.length
    ? '<div class="pn-todos">' + todos.map(row =>
        '<div class="pn-todo' + (row.done ? ' is-done' : '') + '">' +
          '<label><input type="checkbox" class="ds-checkbox-native ds-checkbox--sm" data-planner="todo-toggle" data-id="' + h(row.id) + '"' + (row.done ? ' checked' : '') + '>' +
          '<span class="pn-todo-title">' + h(row.title) + '</span></label>' +
          '<button type="button" class="ds-btn ds-btn--icon ds-btn--xs pn-x" data-planner="todo-del" data-id="' + h(row.id) + '" aria-label="' + h(row.title) + ' 지우기" title="지우기">' + dsIcon('x', {size: 'xs'}) + '</button>' +
        '</div>').join('') + '</div>'
    : '<p class="pn-empty">적어 둔 할 일이 없다.</p>';

  return head +
    (ui.adding ? eventFormHTML(state, view) : '') +
    '<div class="pn-sec">' + events + '</div>' +
    '<div class="pn-sec"><span class="pn-sec-k">할 일</span>' + todoRows + '</div>' +
    '<form class="pn-add" data-planner-form="todo" novalidate>' +
      '<input type="text" class="ds-input ds-input--sm" data-pn-field="todo" maxlength="' + PLANNER_LIMITS.title + '" value="' + h(draft.todo) + '" placeholder="할 일 적기… (Enter)" aria-label="할 일 적기" autocomplete="off">' +
    '</form>' +
    (ui.todoError ? '<span class="pn-add-note" role="alert">' + h(ui.todoError) + '</span>' : '');
}

// 시험과 미리보기에서 쪽지 마크업만 볼 때 쓴다.
export function plannerNoteHTML(state, overrides = null) {
  if (!state?.clock) return '';
  const before = {...ui};
  if (overrides) Object.assign(ui, overrides);
  try { return noteHTML(state, viewFor(state)); }
  finally { Object.assign(ui, before); }
}

export function createPlannerNote({
  doc = globalThis.document,
  win = globalThis.window,
  storage = (() => { try { return globalThis.localStorage; } catch { return null; } })(),
  getState = () => null,
  isCovered = () => false,
  rerender = () => {},
  openSchedule = null,
  closeSchedule = null,
} = {}) {
  Object.assign(ui, {open: false, adding: false, error: '', todoError: ''}, readPlannerNotePrefs(storage));
  ui.open = ui.pinned;
  let panel = null, lastHTML = null, drag = null;

  const savePrefs = () => writePlannerNotePrefs(storage, ui);

  function ensurePanel() {
    if (panel?.isConnected) return panel;
    panel = doc.createElement('section');
    panel.id = 'planner-note';
    panel.className = 'pn-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '오늘 쪽지');
    (doc.getElementById('game') || doc.body).appendChild(panel);
    lastHTML = null;
    return panel;
  }

  const strip = () => doc.getElementById('top-planner-bar');

  function place() {
    if (!panel || panel.hidden) return;
    const size = {width: panel.offsetWidth, height: panel.offsetHeight, viewWidth: win.innerWidth, viewHeight: win.innerHeight};
    let want;
    if (ui.pinned && ui.left !== null) want = {left: ui.left, top: ui.top};
    else {
      const rect = strip()?.getBoundingClientRect();
      want = rect && rect.width ? {left: rect.left, top: rect.bottom + ANCHOR_GAP} : {left: win.innerWidth - size.width - EDGE, top: 72 + ANCHOR_GAP};
    }
    const at = clampNotePlace(want, size);
    panel.style.left = at.left + 'px';
    panel.style.top = at.top + 'px';
    // 펼치거나 창이 줄어 화면 밖이 되면 보이는 자리만 안쪽으로 민다. 기억해 둔 자리는 플레이어가 놓은 그대로 둔다.
    if (ui.pinned && ui.left === null) { ui.left = at.left; ui.top = at.top; }
  }

  function paint() {
    const state = getState();
    const el = ensurePanel();
    const bar = strip();
    if (bar) bar.setAttribute('aria-expanded', String(Boolean(state) && noteShown()));
    if (!state?.clock || !ui.open || isCovered()) { el.hidden = true; return; }
    const view = viewFor(state);
    const html = noteHTML(state, view);
    el.dataset.pinned = ui.pinned ? '1' : '0';
    el.dataset.collapsed = ui.pinned && ui.collapsed ? '1' : '0';
    if (html !== lastHTML) {
      const active = doc.activeElement;
      const field = el.contains(active) ? active?.dataset?.pnField : null;
      const caret = field && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
      el.innerHTML = html;
      lastHTML = html;
      if (field) {
        const again = el.querySelector('[data-pn-field="' + field + '"]');
        again?.focus({preventScroll: true});
        if (again && caret) { try { again.setSelectionRange(caret[0], caret[1]); } catch { /* 고르기 칸은 선택 범위가 없다. */ } }
      }
    }
    el.hidden = false;
    place();
  }

  function refresh({persist = false} = {}) {
    if (persist) savePrefs();
    paint();
  }

  function mutate(change) {
    const state = getState();
    if (!state?.clock) return null;
    const result = change(plannerFor(state.id), plannerToday(state), state);
    const next = result?.planner || (result && !result.error && result.events ? result : null);
    if (next) commitPlanner(state.id, next);
    return result;
  }

  function readEventDraft() {
    const form = panel?.querySelector('[data-planner-form="event"]');
    if (!form) return draft.event;
    const value = name => form.querySelector('[data-pn-field="' + name + '"]')?.value ?? '';
    return {title: value('title'), date: value('date'), start: value('start'), end: value('end'), place: value('place'), note: value('note')};
  }

  function act(action, source) {
    const state = getState();
    if (!state?.clock) return;
    const id = source?.dataset?.id || '';
    if (action === 'toggle') {
      if (ui.pinned) ui.collapsed = !ui.collapsed;
      else { ui.open = !ui.open; if (!ui.open) { ui.adding = false; ui.error = ''; } }
      refresh({persist: ui.pinned});
    } else if (action === 'pin') {
      if (ui.pinned) { ui.pinned = false; ui.collapsed = false; }
      else {
        ui.pinned = true; ui.collapsed = false; ui.open = true;
        // 처음 띄울 때는 지금 보이는 자리에서 시작하고, 옮겨 둔 적이 있으면 그 자리로 간다.
        if (ui.left === null && panel && !panel.hidden) { const r = panel.getBoundingClientRect(); ui.left = Math.round(r.left); ui.top = Math.round(r.top); }
      }
      refresh({persist: true});
    } else if (action === 'collapse' || action === 'expand') {
      ui.collapsed = action === 'collapse';
      if (ui.collapsed) { ui.adding = false; ui.error = ''; }
      refresh({persist: true});
    } else if (action === 'open-schedule') {
      // 내려 펼친 쪽지는 일정표 뒤에 깔리므로 닫는다. 띄워 둔 쪽지는 그대로 둔다.
      if (!ui.pinned) { ui.open = false; ui.adding = false; ui.error = ''; refresh(); }
      openSchedule?.();
    } else if (action === 'event-new') {
      // 쪽지 안의 단추는 여닫고, 일정표 갈피의 「+ 일정」처럼 밖에서 누르면 늘 연다.
      const inside = Boolean(panel?.contains(source));
      ui.adding = inside && noteShown() ? !ui.adding : true;
      if (!inside) closeSchedule?.();
      ui.open = true; ui.collapsed = false; ui.error = '';
      if (ui.adding && !draft.event) draft.event = defaultEventDraft(state, viewFor(state));
      // 월간 보기에서 날짜를 눌러 왔으면 그날로 맞춘다.
      if (ui.adding && validDateKey(source?.dataset?.date)) { draft.event = {...draft.event, date: source.dataset.date}; lastHTML = null; }
      refresh({persist: ui.pinned});
      if (ui.adding) panel?.querySelector('[data-pn-field="title"]')?.focus({preventScroll: true});
    } else if (action === 'event-cancel') {
      ui.adding = false; ui.error = ''; draft.event = null;
      refresh();
    } else if (action === 'event-del') {
      mutate(planner => removePlannerEvent(planner, id));
      rerender();
    } else if (action === 'todo-del') {
      mutate(planner => removePlannerTodo(planner, id));
      rerender();
    } else if (action === 'todo-toggle') {
      mutate((planner, today) => togglePlannerTodo(planner, id, today));
      rerender();
    }
  }

  function submit(form) {
    const kind = form.dataset.plannerForm;
    if (kind === 'todo') {
      const result = mutate(planner => addPlannerTodo(planner, form.querySelector('[data-pn-field="todo"]')?.value));
      if (!result) return;
      ui.todoError = result.error && draft.todo.trim() ? result.error : '';
      if (!result.error) draft.todo = '';
      lastHTML = null;
      rerender();
    } else if (kind === 'event') {
      draft.event = readEventDraft();
      const start = parseClock(draft.event.start), end = draft.event.end ? parseClock(draft.event.end) : null;
      const result = start === null ? {error: '시작 시각을 확인해 줘.'}
        : draft.event.end && end === null ? {error: '끝나는 시각을 확인해 줘.'}
        : mutate((planner, today) => addPlannerEvent(planner, {...draft.event, start, end: end ?? start + 60}, today));
      if (!result) return;
      if (result.error) { ui.error = result.error; refresh(); return; }
      ui.adding = false; ui.error = ''; draft.event = null;
      rerender();
    }
  }

  if (doc?.addEventListener) {
    doc.addEventListener('click', event => {
      const source = event.target.closest?.('[data-planner]');
      if (!source || source.disabled || source.matches('input')) return;
      event.preventDefault();
      act(source.dataset.planner, source);
    });
    doc.addEventListener('change', event => {
      const box = event.target.closest?.('input[data-planner="todo-toggle"]');
      if (box) act('todo-toggle', box);
    });
    doc.addEventListener('input', event => {
      const field = event.target?.dataset?.pnField;
      if (!field || !panel?.contains(event.target)) return;
      if (field === 'todo') { draft.todo = event.target.value; ui.todoError = ''; }
      else draft.event = readEventDraft();
    });
    doc.addEventListener('submit', event => {
      const form = event.target.closest?.('[data-planner-form]');
      if (!form) return;
      event.preventDefault();
      submit(form);
    });
    // 내려 펼친 쪽지는 밖을 누르면 닫힌다. 띄워 둔 쪽지는 그대로 둔다.
    doc.addEventListener('pointerdown', event => {
      if (!ui.open || ui.pinned || !panel || panel.hidden) return;
      if (panel.contains(event.target) || event.target.closest?.('[data-planner]')) return;
      ui.open = false; ui.adding = false; ui.error = '';
      refresh();
    }, true);
    doc.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !ui.open || ui.pinned || !panel || panel.hidden) return;
      ui.open = false; ui.adding = false; ui.error = '';
      refresh();
      strip()?.focus({preventScroll: true});
    });

    // 띄워 둔 쪽지: 머리줄(접었을 때는 한 줄 전체)을 끌어 옮긴다.
    doc.addEventListener('pointerdown', event => {
      if (!ui.pinned || !panel || panel.hidden || event.button > 0) return;
      const grip = event.target.closest?.('[data-pn-drag]');
      if (!grip || !panel.contains(grip) || event.target.closest('button,input,select,label,a')) return;
      const rect = panel.getBoundingClientRect();
      drag = {pointerId: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top};
      panel.classList.add('is-dragging');
      try { panel.setPointerCapture?.(event.pointerId); } catch { /* 잡지 못해도 문서 이벤트로 따라간다. */ }
      event.preventDefault();
    });
    doc.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.pointerId || !panel) return;
      const at = clampNotePlace({left: event.clientX - drag.dx, top: event.clientY - drag.dy},
        {width: panel.offsetWidth, height: panel.offsetHeight, viewWidth: win.innerWidth, viewHeight: win.innerHeight});
      ui.left = at.left; ui.top = at.top;
      panel.style.left = at.left + 'px';
      panel.style.top = at.top + 'px';
    });
    const endDrag = event => {
      if (!drag || (event.pointerId !== undefined && event.pointerId !== drag.pointerId)) return;
      try { panel?.releasePointerCapture?.(drag.pointerId); } catch { /* 이미 풀렸다. */ }
      drag = null;
      panel?.classList.remove('is-dragging');
      savePrefs();
    };
    doc.addEventListener('pointerup', endDrag);
    doc.addEventListener('pointercancel', endDrag);
    win?.addEventListener?.('resize', place);
  }

  return {
    // 화면을 다시 그린 뒤마다 부른다. 지난 일정 · 오래 끝낸 할 일을 걷고 쪽지를 맞춘다.
    sync() {
      const state = getState();
      if (state?.clock) {
        const planner = plannerFor(state.id);
        const pruned = prunePlanner(planner, plannerToday(state));
        if (pruned !== planner) commitPlanner(state.id, pruned);
      }
      paint();
    },
    close() {
      if (ui.pinned) return;
      ui.open = false; ui.adding = false; ui.error = '';
      paint();
    },
    get state() { return {...ui}; },
  };
}

let instance = null;
export function initPlannerNote(options = {}) {
  if (!instance) instance = createPlannerNote(options);
  return instance;
}
