import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {worldTime} from '../dist/game/world-clock.js';
import {SCHEDULE_MONTH_SPAN, weeklyScheduleModel} from '../dist/game/weekly-schedule.js';
import {weeklyScheduleCount, weeklyScheduleTabContents} from '../dist/ui/weekly-schedule.js';
import {
  PLANNER_KEY_PREFIX, PLANNER_LIMITS, addPlannerEvent, addPlannerTodo, commitPlanner, dateKeyOf, dayOffset, emptyPlanner,
  forgetPlannerCache, normalizePlanner, parseClock, plannerAgenda, plannerFor, plannerToday, plannerWeekRows, prunePlanner,
  remainText, removePlannerEvent, removePlannerTodo, shiftDateKey, togglePlannerTodo,
} from '../dist/game/planner.js';
import {
  PLANNER_NOTE_DAYS, PLANNER_NOTE_PREFS_KEY, clampNotePlace, plannerNoteHTML, plannerStripHTML, readPlannerNotePrefs, writePlannerNotePrefs,
} from '../dist/ui/planner-note.js';

const root = new URL('../dist/', import.meta.url);

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {getItem: k => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data};
}

function start() {
  forgetPlannerCache();
  return createGame({name: '다온'});
}

// 지금 게임 시각에서 minutes분 뒤에 시작하는 오늘 일정을 적는다.
function addToday(state, title, minutesFromNow, length = 60, extra = {}) {
  const t = worldTime(state);
  const today = plannerToday(state);
  const startAt = t.hour * 60 + t.minute + minutesFromNow;
  const result = addPlannerEvent(plannerFor(state.id, null), {title, date: today, start: startAt, end: startAt + length, ...extra}, today);
  assert.ok(result.planner, result.error);
  commitPlanner(state.id, result.planner, null);
  return result.event;
}

test('dates are calendar keys: offsets, shifts and month ends follow the game calendar', () => {
  assert.equal(dateKeyOf({year: 2026, month: 1, dayOfMonth: 5}), '2026-01-05');
  assert.equal(shiftDateKey('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftDateKey('2026-03-01', -1), '2026-02-28');
  assert.equal(dayOffset('2026-12-17', '2026-12-19'), 2);
  assert.equal(dayOffset('2026-12-17', '2026-12-16'), -1);
});

test('clock text is 24-hour: several spellings parse, anything else is refused', () => {
  assert.equal(parseClock('18:30'), 1110);
  assert.equal(parseClock('1830'), 1110);
  assert.equal(parseClock('18'), 1080);
  assert.equal(parseClock('930'), 570);
  assert.equal(parseClock('18시 30분'), 1110);
  for (const bad of ['24:00', '18:75', '오후 6시', '', 'ab']) assert.equal(parseClock(bad), null, bad);
});

test('adding an event validates title, day range and times and names the reason when it refuses', () => {
  const today = '2026-12-17';
  let planner = emptyPlanner();
  assert.match(addPlannerEvent(planner, {title: '  ', date: today, start: 600, end: 660}, today).error, /제목/u);
  assert.match(addPlannerEvent(planner, {title: '어제', date: '2026-12-16', start: 600, end: 660}, today).error, /지난 날/u);
  assert.match(addPlannerEvent(planner, {title: '먼 날', date: shiftDateKey(today, PLANNER_LIMITS.daysAhead + 1), start: 600, end: 660}, today).error, /일 뒤까지/u);
  assert.match(addPlannerEvent(planner, {title: '거꾸로', date: today, start: 600, end: 540}, today).error, /늦어야/u);
  assert.match(addPlannerEvent(planner, {title: '시각 없음', date: today, start: NaN}, today).error, /시작 시각/u);

  const ok = addPlannerEvent(planner, {title: '  장터   옷가게 들르기 ', date: today, start: 960, end: 1020, place: 'bellgate', note: '망토'}, today);
  assert.equal(ok.event.title, '장터 옷가게 들르기');
  assert.deepEqual(ok.event, {id: 'e1', title: '장터 옷가게 들르기', date: today, start: 960, end: 1020, place: 'bellgate', note: '망토'});
  planner = ok.planner;
  assert.equal(planner.events.length, 1);
  assert.equal(removePlannerEvent(planner, 'e1').events.length, 0);
  assert.equal(removePlannerEvent(planner, 'nope'), planner, 'removing an unknown id changes nothing');

  let full = emptyPlanner();
  for (let i = 0; i < PLANNER_LIMITS.events; i++) full = addPlannerEvent(full, {title: '일 ' + i, date: today, start: 60, end: 120}, today).planner;
  assert.match(addPlannerEvent(full, {title: '하나 더', date: today, start: 60, end: 120}, today).error, new RegExp(PLANNER_LIMITS.events + '개까지', 'u'));
});

test('todos: add, check, uncheck and delete; a full list drops the oldest finished one before refusing', () => {
  let planner = addPlannerTodo(emptyPlanner(), '방수 망토 사기').planner;
  planner = addPlannerTodo(planner, '해독제 3개').planner;
  assert.match(addPlannerTodo(planner, '   ').error, /할 일/u);
  planner = togglePlannerTodo(planner, 't1', '2026-12-17');
  assert.deepEqual(planner.todos[0], {id: 't1', title: '방수 망토 사기', done: true, doneDate: '2026-12-17'});
  planner = togglePlannerTodo(planner, 't1', '2026-12-18');
  assert.deepEqual(planner.todos[0], {id: 't1', title: '방수 망토 사기', done: false});
  assert.equal(removePlannerTodo(planner, 't2').todos.length, 1);

  let full = emptyPlanner();
  for (let i = 0; i < PLANNER_LIMITS.todos; i++) full = addPlannerTodo(full, '할 일 ' + i).planner;
  assert.match(addPlannerTodo(full, '넘침').error, new RegExp(PLANNER_LIMITS.todos + '개까지', 'u'));
  full = togglePlannerTodo(full, 't3', '2026-12-17');
  const made = addPlannerTodo(full, '자리 생김');
  assert.ok(made.todo);
  assert.equal(made.planner.todos.length, PLANNER_LIMITS.todos);
  assert.ok(!made.planner.todos.some(row => row.id === 't3'), 'the finished todo made room');
});

test('stored data is not trusted: malformed rows are dropped, text is trimmed and ids stay unique', () => {
  const planner = normalizePlanner({
    seq: 2,
    events: [
      {id: 'e1', title: '좋은 일정', date: '2026-12-17', start: 600, end: 660, place: 'bellgate'},
      {id: 'e1', title: '같은 id', date: '2026-12-17', start: 600, end: 660},
      {id: 'e2', title: '', date: '2026-12-17', start: 600},
      {id: 'e3', title: '없는 날', date: '2026-02-30', start: 600},
      {id: '<x>', title: '나쁜 id', date: '2026-12-17', start: 600},
      {id: 'e9', title: 'x'.repeat(200), date: '2026-12-17', start: 1400, end: 100, place: '../etc', note: 'n'.repeat(999)},
      null, 'text',
    ],
    todos: [{id: 't4', title: '  할  일 ', done: 'yes'}, {id: 't5', title: ''}, {id: 'e1', title: '일정과 같은 id'}],
  });
  assert.deepEqual(planner.events.map(row => row.id), ['e1', 'e9']);
  assert.equal(planner.events[1].title.length, PLANNER_LIMITS.title);
  assert.equal(planner.events[1].end, 1440, 'a bad end becomes an hour, capped at midnight');
  assert.equal(planner.events[1].place, undefined);
  assert.equal(planner.events[1].note.length, PLANNER_LIMITS.note);
  assert.deepEqual(planner.todos, [{id: 't4', title: '할 일', done: false}]);
  assert.equal(planner.seq, 9, 'new ids continue after the highest stored id');
  assert.deepEqual(normalizePlanner('garbage'), emptyPlanner());
});

test('each slot keeps its own planner on the device; a blocked or broken store opens an empty one', () => {
  forgetPlannerCache();
  const storage = memoryStorage();
  const made = addPlannerTodo(plannerFor('slot-a', storage), '기억할 일');
  assert.equal(commitPlanner('slot-a', made.planner, storage), true);
  assert.ok(storage.data.has(PLANNER_KEY_PREFIX + 'slot-a'));
  forgetPlannerCache();
  assert.equal(plannerFor('slot-a', storage).todos[0].title, '기억할 일');
  assert.deepEqual(plannerFor('slot-b', storage), emptyPlanner());

  forgetPlannerCache();
  assert.deepEqual(plannerFor('slot-c', memoryStorage({[PLANNER_KEY_PREFIX + 'slot-c']: '{broken'})), emptyPlanner());
  assert.deepEqual(plannerFor('../bad id', storage), emptyPlanner());
  const throwing = {getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }};
  forgetPlannerCache();
  assert.deepEqual(plannerFor('slot-d', throwing), emptyPlanner());
  assert.equal(commitPlanner('slot-d', addPlannerTodo(emptyPlanner(), '이번 창에서만').planner, throwing), false);
  assert.equal(plannerFor('slot-d', throwing).todos.length, 1, 'what was written stays for this window even when the store is blocked');
  forgetPlannerCache();
});

test('pruning removes events more than a week old and todos finished more than a week ago', () => {
  const planner = normalizePlanner({
    events: [{id: 'e1', title: '오래전', date: '2026-12-01', start: 60}, {id: 'e2', title: '그제', date: '2026-12-15', start: 60}],
    todos: [{id: 't1', title: '오래 끝냄', done: true, doneDate: '2026-12-01'}, {id: 't2', title: '안 끝냄', done: false}, {id: 't3', title: '어제 끝냄', done: true, doneDate: '2026-12-16'}],
  });
  const pruned = prunePlanner(planner, '2026-12-17');
  assert.deepEqual(pruned.events.map(row => row.id), ['e2']);
  assert.deepEqual(pruned.todos.map(row => row.id), ['t2', 't3']);
  assert.equal(prunePlanner(pruned, '2026-12-17'), pruned, 'nothing to prune returns the same object');
});

test('my events join the weekly grid as their own kind, with a filter chip, a delete button and no game command', () => {
  const state = start();
  const before = weeklyScheduleModel(state).items.length;
  const event = addToday(state, '장터 옷가게 들르기', 90, 60, {place: state.place, note: '방수 망토'});
  const t = worldTime(state);
  const tomorrow = shiftDateKey(plannerToday(state), 1);
  commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title: '멀리 있는 일', date: shiftDateKey(plannerToday(state), 9), start: 600, end: 660}, plannerToday(state)).planner, null);
  commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title: '내일 아침', date: tomorrow, start: 420, end: 480}, plannerToday(state)).planner, null);

  const rows = plannerWeekRows(state, null);
  assert.deepEqual(rows.map(row => row.title), ['장터 옷가게 들르기', '내일 아침'], 'only the next seven days, in order');

  const model = weeklyScheduleModel(state);
  const mine = model.items.filter(item => item.kind === 'mine');
  assert.equal(model.items.length, before + 2);
  assert.equal(mine[0].id, 'mine:' + event.id);
  assert.equal(mine[0].kindLabel, '내 일정');
  assert.equal(mine[0].dayIdx, 0);
  assert.equal(mine[0].here, true);
  assert.equal(mine[0].startMin, t.hour * 60 + t.minute + 90);
  assert.equal(mine[0].note, '방수 망토');
  assert.equal(mine[1].dayIdx, 1);
  assert.equal(mine[1].placeName, '장소를 정하지 않음');

  const html = weeklyScheduleTabContents(state);
  assert.match(html, /data-sched-filter="mine"[^>]*>내 일정</u);
  assert.match(html, /class="wsched-chip ev-mine[^"]*"[^>]*data-sched-pick="mine:e1"[^>]*data-sched-kind="mine"/u);
  assert.match(html, /data-planner="event-new"/u);
  const card = html.slice(html.indexOf('data-sched-detail="mine:e1"'));
  const del = card.match(/<button[^>]*data-planner="event-del"[^>]*>/u)?.[0] || '';
  assert.match(del, /data-id="e1"/u);
  assert.doesNotMatch(del, /data-act=/u, 'deleting a note is not a game command and does not close the popup');
  forgetPlannerCache();
});

test('an event that already ended today stays as past: dimmed in the grid and left out of counts', () => {
  const state = start();
  const t = worldTime(state);
  const today = plannerToday(state);
  const now = t.hour * 60 + t.minute;
  assert.ok(now >= 120, 'the opening clock leaves room for an earlier event');
  commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title: '새벽 일', date: today, start: now - 120, end: now - 60}, today).planner, null);
  const count = weeklyScheduleCount(state);
  const item = weeklyScheduleModel(state).items.find(row => row.kind === 'mine');
  assert.equal(item.past, true);
  assert.equal(item.travelText, '지남');
  assert.match(weeklyScheduleTabContents(state), /wsched-chip ev-mine[^"]* is-past/u);
  addToday(state, '곧 할 일', 30);
  assert.equal(weeklyScheduleCount(state), count + 1, 'only the live event is counted');
  forgetPlannerCache();
});

test('agenda: ongoing first, then the nearest; recurring and unaccepted items never fill the strip', () => {
  const base = {recurring: false, title: 'x', startMin: 0, endMin: 0, dayIdx: 0};
  const items = [
    {...base, id: 'sched', kind: 'schedule', startMin: 500, endMin: 560},
    {...base, id: 'open', kind: 'open', startMin: 505, endMin: 565},
    {...base, id: 'past', kind: 'mine', startMin: 300, endMin: 360},
    {...base, id: 'soon', kind: 'mine', startMin: 520, endMin: 580},
    {...base, id: 'later', kind: 'mail', startMin: 900, endMin: 960},
    {...base, id: 'tomorrow', kind: 'climax', dayIdx: 1, startMin: 60, endMin: 240},
  ];
  const agenda = plannerAgenda(items, 480);
  assert.deepEqual(agenda.today.map(row => row.id + ':' + row.phase), ['past:past', 'soon:soon', 'later:next']);
  assert.equal(agenda.headline.id, 'soon');
  assert.equal(agenda.headline.startIn, 40);
  assert.deepEqual(agenda.upcoming.map(row => row.id), ['tomorrow']);
  assert.equal(plannerAgenda(items, 530).headline.phase, 'now');
  assert.equal(plannerAgenda(items, 1000).headline.id, 'tomorrow');
  assert.equal(plannerAgenda([items[0], items[1]], 480).headline, null);
  assert.equal(remainText(40), '40분 뒤');
  assert.equal(remainText(95), '1시간 35분 뒤');
  assert.equal(remainText(120), '2시간 뒤');
});

test('top strip: a diamond like the objective, the next event and no todo count; states follow the clock', () => {
  const state = start();
  const empty = plannerStripHTML(state);
  assert.match(empty, /^<button type="button" class="top-planner-bar" id="top-planner-bar" data-planner="toggle" data-phase="empty"/u);
  assert.match(empty, /<span class="top-plan-v">오늘 쪽지<\/span>/u);
  assert.doesNotMatch(empty, /data-act=/u);

  addToday(state, '장터 옷가게 들르기', 95);
  commitPlanner(state.id, addPlannerTodo(plannerFor(state.id, null), '방수 망토 사기').planner, null);
  const next = plannerStripHTML(state);
  assert.match(next, /data-phase="next"/u);
  assert.match(next, /<span class="top-plan-diamond" aria-hidden="true"><\/span><span class="top-plan-k">다음<\/span><span class="top-plan-time">\d\d:\d\d<\/span><span class="top-plan-v">장터 옷가게 들르기<\/span><span class="top-plan-rem">1시간 35분 뒤<\/span>/u);
  assert.doesNotMatch(next, /할 일/u, 'the strip never shows a todo label or count');

  addToday(state, '곧 시작', 20);
  assert.match(plannerStripHTML(state), /data-phase="soon"[\s\S]*<span class="top-plan-k">곧<\/span>[\s\S]*곧 시작[\s\S]*20분 뒤/u);
  addToday(state, '하는 중', -10, 60, {place: state.place});
  const now = plannerStripHTML(state);
  assert.match(now, /data-phase="now"[\s\S]*<span class="top-plan-k">지금<\/span>[\s\S]*하는 중/u);
  assert.match(now, /class="ds-badge ds-badge--status top-plan-here" data-tone="accent">여기</u);
  assert.equal(plannerStripHTML({id: 'x'}), '', 'no clock, no strip');
  forgetPlannerCache();
});

test('today note: events, todos and one-line input; pinned adds grip and fold; folded is a single bar', () => {
  const state = start();
  addToday(state, '장터 옷가게 들르기', 95);
  let planner = addPlannerTodo(plannerFor(state.id, null), '방수 망토 사기').planner;
  planner = togglePlannerTodo(addPlannerTodo(planner, '끝낸 일').planner, 't3', plannerToday(state));
  commitPlanner(state.id, planner, null);

  const open = plannerNoteHTML(state, {open: true, pinned: false, collapsed: false, adding: false});
  assert.match(open, /<b class="pn-title" id="planner-note-title">오늘<\/b>/u);
  assert.match(open, /class="pn-row is-next" data-phase="next"[\s\S]*장터 옷가게 들르기[\s\S]*data-tone="accent">1시간 35분 뒤</u);
  assert.match(open, /data-planner="event-del" data-id="e1"/u);
  assert.ok(open.indexOf('방수 망토 사기') < open.indexOf('끝낸 일'), 'finished todos sink below');
  assert.match(open, /class="pn-todo is-done">[\s\S]*data-planner="todo-toggle" data-id="t3" checked/u);
  assert.match(open, /data-planner-form="todo"[\s\S]*data-pn-field="todo" maxlength="40"/u);
  assert.doesNotMatch(open, /data-planner="collapse"|pn-grip/u, 'a dropdown note has no grip or fold button');
  assert.doesNotMatch(open, /data-act=/u, 'nothing in the note is a game command');

  const pinned = plannerNoteHTML(state, {open: true, pinned: true, collapsed: false, adding: false});
  assert.match(pinned, /class="pn-head" data-pn-drag><span class="pn-grip"/u);
  assert.match(pinned, /data-planner="collapse"[\s\S]*data-planner="pin"[^>]*aria-pressed="true"/u);

  const folded = plannerNoteHTML(state, {open: true, pinned: true, collapsed: true, adding: false});
  assert.match(folded, /^<div class="pn-bar" data-pn-drag>/u);
  assert.match(folded, /pn-bar-time">\d\d:\d\d<[\s\S]*pn-bar-title">장터 옷가게 들르기</u);
  assert.match(folded, /data-planner="expand"[\s\S]*data-planner="pin"[^>]*aria-pressed="true"/u);
  assert.doesNotMatch(folded, /pn-todo|pn-row/u);

  const form = plannerNoteHTML(state, {open: true, pinned: false, collapsed: false, adding: true, error: '제목을 적어 줘.'});
  assert.match(form, /data-planner-form="event"/u);
  assert.equal((form.match(/<option value="\d{4}-\d\d-\d\d"/gu) || []).length, PLANNER_LIMITS.daysAhead + 1, 'today through thirty days ahead');
  assert.match(form, /data-pn-field="start"[^>]*placeholder="18:00"/u);
  assert.match(form, /<option value="">장소 없음<\/option><option value="[a-z0-9_-]+" selected>[^<]* · 지금 여기</u);
  assert.match(form, /class="pn-error" role="alert">제목을 적어 줘\.</u);
  forgetPlannerCache();
});

test('pin, fold and the place the note was dropped are remembered on the device', () => {
  const storage = memoryStorage();
  assert.deepEqual(readPlannerNotePrefs(storage), {pinned: false, collapsed: false, left: null, top: null});
  assert.equal(writePlannerNotePrefs(storage, {pinned: true, collapsed: true, left: 160, top: 590}), true);
  assert.deepEqual(JSON.parse(storage.getItem(PLANNER_NOTE_PREFS_KEY)), {pinned: true, collapsed: true, left: 160, top: 590});
  assert.deepEqual(readPlannerNotePrefs(storage), {pinned: true, collapsed: true, left: 160, top: 590});
  writePlannerNotePrefs(storage, {pinned: false, collapsed: true, left: 160, top: 590});
  assert.deepEqual(readPlannerNotePrefs(storage), {pinned: false, collapsed: false, left: 160, top: 590}, 'the place survives unpinning; fold only exists while pinned');
  assert.deepEqual(readPlannerNotePrefs(memoryStorage({[PLANNER_NOTE_PREFS_KEY]: '{"pinned":true,"left":"x"}'})), {pinned: true, collapsed: false, left: null, top: null});
  assert.deepEqual(readPlannerNotePrefs(memoryStorage({[PLANNER_NOTE_PREFS_KEY]: 'nope'})), {pinned: false, collapsed: false, left: null, top: null});
  assert.equal(writePlannerNotePrefs({setItem() { throw new Error('blocked'); }}, {pinned: true}), false);
});

test('a dropped note stays eight pixels inside the screen, even when the window shrinks', () => {
  const view = {width: 372, height: 320, viewWidth: 1916, viewHeight: 908};
  assert.deepEqual(clampNotePlace({left: 650, top: 78}, view), {left: 650, top: 78});
  assert.deepEqual(clampNotePlace({left: -500, top: -20}, view), {left: 8, top: 8});
  assert.deepEqual(clampNotePlace({left: 5000, top: 5000}, view), {left: 1916 - 372 - 8, top: 908 - 320 - 8});
  assert.deepEqual(clampNotePlace({left: 300, top: 300}, {width: 372, height: 320, viewWidth: 300, viewHeight: 200}), {left: 8, top: 8});
  assert.deepEqual(clampNotePlace(null, view), {left: 8, top: 8});
});

test('wiring: the strip sits right after the objective, the note syncs after every render, styles use tokens only', () => {
  const app = readFileSync(new URL('game-app.js', root), 'utf8');
  assert.match(app, /<span class="dossier-mono top-obj-link">지도 ↗<\/span>\s*<\/button>\$\{designPreview \? '' : plannerStripHTML\(state\)\}`;/u);
  assert.match(app, /const result = withDerivedCache\(renderGame\);\s*plannerNote\.sync\(\);/u);
  assert.match(app, /isCovered: \(\) => notebookOpen,/u);
  assert.match(app, /motion\.sync\(\);\s*\}\);\s*\/\/ 수첩이 화면을 덮는 동안[^\n]*\n\s*plannerNote\.sync\(\);\s*\}/u, 'opening and closing the book also syncs the note');
  const index = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(index, /<link rel="stylesheet" href="\.\/ui\/planner\.css">/u);

  const css = readFileSync(new URL('ui/planner.css', root), 'utf8').replace(/\/\*[\s\S]*?\*\//gu, '');
  assert.equal((css.match(/\{/gu) || []).length, (css.match(/\}/gu) || []).length, 'balanced braces');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/u, 'no raw hex: colors come from --d3-* and --ds-* tokens');
  assert.doesNotMatch(css, /Pretendard|Malgun|Noto Sans|Arial|Helvetica|system-ui/u);
  assert.match(css, /\.top-planner-bar \.top-plan-diamond \{[^}]*width:8px; height:8px;[^}]*background:var\(--d3-em\); transform:rotate\(45deg\)/u);
  assert.match(css, /#game \.pn-panel\[data-collapsed="1"\] \{ width:288px; height:42px;/u);
  assert.match(css, /#game \.pn-bar-time, #game \.pn-row-time \{ flex:none; font-family:var\(--d3-ui, inherit\); font-weight:700; font-size:13px; color:rgb\(255 255 255\);/u, 'note times match the strip');
  assert.doesNotMatch(css, /--d3-num/u, 'no old-style numerals anywhere in the planner');
  // 띠의 날 · 시각(「내일 05:00」)은 뒤 제목과 같은 13px 페이퍼로지 흰색 굵은 글씨다. 옛 숫자 글꼴은 0이 o처럼 보였다.
  assert.match(css, /\.top-planner-bar \.top-plan-time \{ flex:none; font-family:var\(--d3-ui\) !important; font-weight:700; font-size:13px; color:rgb\(255 255 255\);/u);
  assert.match(css, /#game \.pn-panel \{[^}]*position:fixed; z-index:55;/u);

  const note = readFileSync(new URL('ui/planner-note.js', root), 'utf8');
  assert.doesNotMatch(note, /<svg\b/u, 'icons come from dsIcon()');
  assert.doesNotMatch(note, /data-act=/u);
});

test('monthly view: the model can gather thirty-one days while the weekly grid, counts and the strip stay at seven', () => {
  const state = start();
  const today = plannerToday(state);
  for (const [title, ahead] of [['이레 안', 3], ['두 주 뒤', 14], ['서른 날 뒤', 30]]) {
    commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title, date: shiftDateKey(today, ahead), start: 600, end: 660}, today).planner, null);
  }
  const week = weeklyScheduleModel(state);
  const month = weeklyScheduleModel(state, null, {span: SCHEDULE_MONTH_SPAN});
  assert.equal(SCHEDULE_MONTH_SPAN, PLANNER_LIMITS.daysAhead + 1, 'today through the last day an event can be written on');
  assert.deepEqual(week.items.filter(item => item.kind === 'mine').map(item => item.title), ['이레 안']);
  assert.deepEqual(month.items.filter(item => item.kind === 'mine').map(item => [item.title, item.dayIdx]), [['이레 안', 3], ['두 주 뒤', 14], ['서른 날 뒤', 30]]);
  assert.equal(week.days.length, 7);
  assert.equal(month.days.length, 7, 'the weekly columns are always the first seven days');
  assert.equal(month.allDays.length, 31);
  assert.equal(month.allDays[0].dateKey, today);
  assert.equal(month.allDays[30].dateKey, shiftDateKey(today, 30));
  assert.equal(month.clashes, week.clashes, 'clashes are counted inside the weekly grid only');
  assert.equal(weeklyScheduleCount(state), week.items.filter(item => !item.recurring && !item.past).length);
  assert.ok(week.upcomingSummary.every(item => item.dayIdx < 7));
  assert.equal(weeklyScheduleModel(state, null, {span: 999}).span, 62, 'the span is capped');
  forgetPlannerCache();
});

test('monthly view: a week-aligned grid from this Sunday through day thirty, with day buttons that open the note on that date', () => {
  const state = start();
  const today = plannerToday(state);
  commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title: '새해 종루 타종', date: shiftDateKey(today, 15), start: 0, end: 60}, today).planner, null);
  const html = weeklyScheduleTabContents(state);
  assert.match(html, /class="ds-segmented ds-segmented--sm wsched-view" role="group"[^>]*><button type="button" class="ds-segmented__item" data-sched-view="week" aria-pressed="true">주간<\/button><button type="button" class="ds-segmented__item" data-sched-view="month" aria-pressed="false">월간<\/button>/u);
  assert.match(html, /class="wsched-grid" data-sched-view-panel="week"/u);
  const month = html.slice(html.indexOf('<div class="wmonth" data-sched-view-panel="month"'), html.indexOf('data-sched-details'));
  assert.match(month, /^<div class="wmonth" data-sched-view-panel="month" role="region" aria-label="월간 일정표 · [^"]+" hidden>/u, 'the weekly grid shows first');

  const model = weeklyScheduleModel(state, null, {span: SCHEDULE_MONTH_SPAN});
  const cells = month.match(/<div class="wmonth-cell[^"]*">/gu) || [];
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.length, Math.ceil((model.todayDow + 31) / 7) * 7);
  assert.equal(cells.filter(cell => cell.includes('is-today')).length, 1);
  assert.equal(cells.filter(cell => cell.includes('is-out')).length, cells.length - 31, 'days before today and past day thirty are blank');
  assert.equal(cells.findIndex(cell => cell.includes('is-today')), model.todayDow, 'today sits under its weekday');

  const dayButtons = [...month.matchAll(/<button type="button" class="wmonth-day" data-planner="event-new" data-date="(\d{4}-\d\d-\d\d)"/gu)].map(m => m[1]);
  assert.equal(dayButtons.length, 31);
  assert.equal(dayButtons[0], today);
  assert.equal(dayButtons[30], shiftDateKey(today, 30));
  assert.doesNotMatch(month, /data-act=/u, 'the month grid has no game commands');
  assert.match(month, /class="wsched-chip ev-mine wmonth-chip[^"]*" data-sched-pick="mine:e1" data-sched-kind="mine"/u);
  assert.match(html, /data-sched-detail="mine:e1"/u, 'events past the first week have a detail card too');
  const card = html.slice(html.indexOf('data-sched-detail="mine:e1"'));
  assert.match(card.slice(0, 600), /내 일정 · \d{1,2}\/\d{1,2}\([일월화수목금토]\) 00:00–01:00/u);
  forgetPlannerCache();
});

test('monthly view wiring: the chosen view is remembered, filters apply to both grids, and the selection stays in the visible grid', () => {
  const popovers = readFileSync(new URL('ui/scene-popovers.js', root), 'utf8');
  // 되풀이되는 정기 일정은 기본으로 접혀 있다. 켠 선택만 기기에 남는다.
  const tab = readFileSync(new URL('ui/weekly-schedule.js', root), 'utf8');
  assert.match(tab, /data-sched-daily><span>반복되는 정기 일정<\/span>/u, 'the repeat toggle starts unchecked');
  assert.match(tab, /const recurring = item\.recurring \|\| item\.kind === 'schedule';/u, 'every regular schedule chip, today included, follows the repeat toggle');
  assert.match(popovers, /const dailyOk = schedDaily \|\| schedFilter === 'schedule' \|\| chip\.dataset\.recurring !== 'true';/u, 'choosing the regular-schedule filter shows them regardless');
  assert.match(popovers, /const SCHED_VIEW_KEY = 'npsc:tower:sched-view';/u);
  assert.match(popovers, /let schedDaily = \(\(\) => \{ try \{ return win\.localStorage\?\.getItem\(SCHED_DAILY_KEY\) === '1'; \} catch \{ return false; \} \}\)\(\);/u);
  assert.match(popovers, /pane\.hidden = pane\.dataset\.schedViewPanel !== schedView;/u);
  assert.match(popovers, /if \(show && !chip\.closest\('\[data-sched-view-panel\]\[hidden\]'\)\) visibleIds\.push/u);
  assert.match(popovers, /win\.localStorage\?\.setItem\(SCHED_VIEW_KEY, schedView\)/u);
  const note = readFileSync(new URL('ui/planner-note.js', root), 'utf8');
  assert.match(note, /validDateKey\(source\?\.dataset\?\.date\)\) \{ draft\.event = \{\.\.\.draft\.event, date: source\.dataset\.date\}/u);
  // 접은 칩은 화면에서도 사라져야 한다: display:flex 규칙(#game)보다 약하면 hidden이 먹지 않는다.
  const news = readFileSync(new URL('ui/news.css', root), 'utf8');
  assert.match(news, /:is\(#game, \.kit-preview\) \.scene-popover \.wsched-chip \{\s*display:flex;/u);
  assert.match(news, /:is\(#game, \.kit-preview\) \.scene-popover \.wsched-chip\[hidden\] \{ display:none; \}/u);
  assert.doesNotMatch(news, /^\.scene-popover \.wsched-chip\[hidden\]/mu);
  const css = readFileSync(new URL('ui/planner.css', root), 'utf8');
  assert.match(css, /\.scene-popover \.wmonth-grid \{ display:grid; grid-template-columns:repeat\(7, minmax\(0, 1fr\)\); \}/u);
});

test('the note and the strip look two weeks ahead with no cap; more than three rows scroll inside the list', () => {
  const state = start();
  const today = plannerToday(state);
  assert.equal(PLANNER_NOTE_DAYS, 14);
  const add = (title, ahead) => commitPlanner(state.id, addPlannerEvent(plannerFor(state.id, null), {title, date: shiftDateKey(today, ahead), start: 600, end: 660}, today).planner, null);

  add('아흐레 뒤', 9);
  const far = plannerStripHTML(state);
  assert.match(far, /data-phase="later"/u, 'an event past the first week now reaches the strip');
  assert.match(far, /<span class="top-plan-time">\d{1,2}\/\d{1,2} 10:00<\/span><span class="top-plan-v">아흐레 뒤</u);

  add('사흘 뒤', 3);
  add('열사흘 뒤', 13);
  add('열나흘 뒤', 14);
  let note = plannerNoteHTML(state, {open: true, pinned: false, collapsed: false, adding: false});
  assert.match(note, /<span class="pn-sec-k">다가오는 일정<\/span><div class="pn-rows">/u, 'three rows fit without a scrollbar');
  assert.deepEqual([...note.matchAll(/class="pn-row[^"]*" data-phase="[a-z]+">[\s\S]*?<span>([^<]+)<\/span><\/span>/gu)].map(m => m[1]), ['사흘 뒤', '아흐레 뒤', '열사흘 뒤'], 'day fourteen is outside the two weeks');
  assert.match(note, /<small>\d{1,2}\/\d{1,2}<\/small>/u, 'days past the first week show their date');

  addToday(state, '오늘 일', 60);
  note = plannerNoteHTML(state, {open: true, pinned: false, collapsed: false, adding: false});
  assert.match(note, /<span class="pn-sec-k">일정<\/span><div class="pn-rows" id="planner-note-rows" data-scroll="1" tabindex="0" role="group" aria-label="일정 4건 · 스크롤">/u);
  assert.equal((note.match(/class="pn-row[ "]/gu) || []).length, 4, 'today and every upcoming event are listed');
  assert.ok(note.indexOf('오늘 일') < note.indexOf('사흘 뒤'));

  const css = readFileSync(new URL('ui/planner.css', root), 'utf8');
  assert.match(css, /#game \.pn-rows\[data-scroll="1"\] \{ max-height:156px; overflow-y:auto;/u, 'three 48px rows and two 6px gaps');
  assert.match(css, /\.floating-scroll-track\[aria-controls="planner-note-rows"\] \{ opacity:\.6; \}/u, 'the scroll thumb stays visible for this list');
  forgetPlannerCache();
});
