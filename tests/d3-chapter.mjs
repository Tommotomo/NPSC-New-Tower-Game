import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {chapterArt, chapterInfo, chapterWeather, newDayInfo} from '../dist/ui/views.js';
import {seasonOfMonth, worldTime, worldWeather} from '../dist/game/world-clock.js';
import {
  CHAPTER_MODE_KEY,
  CHAPTER_MODES,
  chapterDue,
  chapterHoldMs,
  chapterModePrefs,
  chapterWeatherLine,
  closeChapter,
  dayChapterContent,
  formatChapterDescription,
  koreanDateWords,
  newDayDue,
  showChapter,
} from '../dist/ui/d3-chapter.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function withBrowserMocks(run) {
  const store = new Map();
  const prevStorage = globalThis.localStorage;
  const prevDocument = globalThis.document;
  const listeners = new Map();
  globalThis.localStorage = {
    getItem: key => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: key => { store.delete(key); },
  };
  const makeEl = tag => {
    const attrs = new Map();
    const classes = new Set();
    const elListeners = new Map();
    let html = '';
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      get innerHTML() { return html; },
      set innerHTML(value) { html = String(value); },
      setAttribute(name, value) { attrs.set(name, String(value)); },
      getAttribute(name) { return attrs.get(name) ?? null; },
      classList: {
        add: cls => { classes.add(cls); el.className = [el.className, cls].filter(Boolean).join(' '); },
      },
      addEventListener(type, fn) { elListeners.set(type, fn); },
      querySelector(sel) {
        if (sel === '[data-chapter="skip"]') return {focus() { el.skipFocused = true; }};
        return null;
      },
      remove() { el.removed = true; },
      removed: false,
      skipFocused: false,
    };
    return el;
  };
  const hostChildren = [];
  const host = {append(node) { hostChildren.push(node); }};
  globalThis.document = {
    activeElement: null,
    createElement: makeEl,
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
  };
  try { return run({host, hostChildren, store}); }
  finally {
    closeChapter();
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
}

test('chapterInfo returns town splash metadata for all regular towns and hub, floor metadata for tower floors, and null for practice/entrance', () => {
  const state = createGame({name: '시험 등반자'});
  const expectedTowns = [
    'bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0',
    'orchardfold', 'fourways', 'sunveil', 'charwood', 'sumbi',
    'cloudanchor', 'scalemere', 'glimmercove', 'snowcrest',
    'glowmarsh', 'feverbloom', 'promisehold', 'windmane',
  ];
  for (const id of expectedTowns) {
    state.place = id;
    const info = chapterInfo(state);
    assert.ok(info, `${id} should produce chapter info`);
    assert.equal(info.kind, 'town', `${id} should have town kind`);
    assert.ok(info.zone && !info.zone.startsWith('0층'), `${id} zone should be clean name`);
    assert.ok(info.subtitle, `${id} should include region subtitle`);
    assert.ok(info.description, `${id} should include description`);
  }

  state.place = 'tower0';
  assert.deepEqual(chapterInfo(state), {
    kind: 'town',
    zone: '문턱도시',
    subtitle: '원정 거점 · 마른 우물 광장',
    description: PLACES.find(p => p.id === 'tower0').description,
  });

  state.place = 'orchardfold';
  assert.deepEqual(chapterInfo(state), {
    kind: 'town',
    zone: '사과울',
    subtitle: '종문성 들녘 · 과수원 마을',
    description: PLACES.find(p => p.id === 'orchardfold').description,
  });

  state.place = 'tower1';
  const floor1 = chapterInfo(state);
  assert.equal(floor1.kind, 'floor');
  assert.equal(floor1.floor, 1);
  assert.equal(floor1.zone, '녹종의 숲');
  assert.equal(floor1.boss, true);
  state.tower.clearedFloors = [1];
  assert.equal(chapterInfo(state).boss, false);

  for (const skipped of ['prep', 'hall', 'gate', 'forestEntrance']) {
    state.place = skipped;
    assert.equal(chapterInfo(state), null, `${skipped} should not show chapter splash`);
  }
});

test('showChapter renders region subtitle for towns and Floor subtitle for tower floors', () => withBrowserMocks(({host, hostChildren}) => {
  showChapter(host, {
    kind: 'town',
    zone: '사과울',
    subtitle: '종문성 들녘 · 과수원 마을',
    description: '낮은 돌담 너머로 사과나무가 줄지어 섰다.',
  });
  const townEl = hostChildren.at(-1);
  assert.equal(townEl.className, 'd3-chapter is-town');
  assert.equal(townEl.getAttribute('aria-label'), '사과울에 들어선다');
  assert.ok(townEl.innerHTML.includes('·</span> 사과울 <span'));
  assert.ok(townEl.innerHTML.includes('<p class="d3-chapter-sub is-region">종문성 들녘 · 과수원 마을</p>'));
  assert.ok(!townEl.innerHTML.includes('Floor '));
  assert.equal(townEl.skipFocused, true);

  showChapter(host, {
    kind: 'floor',
    zone: '녹종의 숲',
    floor: 10,
    boss: true,
    description: '우거진 숲 끝자락.',
  });
  const floorEl = hostChildren.at(-1);
  assert.equal(floorEl.className, 'd3-chapter');
  assert.equal(floorEl.getAttribute('aria-label'), '10층 녹종의 숲에 들어선다');
  assert.ok(floorEl.innerHTML.includes('<p class="d3-chapter-sub">Floor 10 · Zone Boss</p>'));

  assert.equal(chapterDue('slot-1', 'orchardfold'), true);
  assert.equal(chapterDue('slot-1', 'orchardfold'), false);
  assert.equal(chapterDue('slot-1', 'fourways'), true);
}));

test('showChapter renders region illustration backdrop (Proposal C), breaks sentences on periods, and preserves loading splash without art', () => withBrowserMocks(({host, hostChildren}) => {
  assert.equal(
    formatChapterDescription('첫 문장이다. 둘째 문장이다. 말줄임... 끝이다.'),
    '첫 문장이다.\n둘째 문장이다.\n말줄임... 끝이다.',
  );

  const state = createGame({name: '시험 등반자'});
  state.place = 'cloudanchor';
  const art = chapterArt(state);
  assert.match(art, /cloudanchor\.webp$/);

  showChapter(host, {
    kind: 'town',
    zone: '구름닻',
    subtitle: '뜬섬 군도 · 닻섬',
    description: '발밑 판자 틈으로 구름 바다가 지나간다. 사슬이 아래로 늘어졌다.',
    art,
  });
  const el = hostChildren.at(-1);
  assert.equal(el.className, 'd3-chapter is-town has-art');
  assert.match(el.innerHTML, /<span class="d3-chapter-art" style="background-image:url\('[^']*cloudanchor\.webp'\)" aria-hidden="true"><\/span>/);
  assert.ok(el.innerHTML.includes('<span class="d3-chapter-scrim" aria-hidden="true"></span>'));
  assert.ok(el.innerHTML.includes('<span class="d3-chapter-rule is-top" aria-hidden="true"></span>'));
  assert.ok(el.innerHTML.includes('<span class="d3-chapter-rule is-bot" aria-hidden="true"></span>'));
  assert.ok(el.innerHTML.includes('<p class="d3-chapter-desc">발밑 판자 틈으로 구름 바다가 지나간다.\n사슬이 아래로 늘어졌다.</p>'));

  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.d3-chapter-desc \{[^}]*white-space:pre-line; word-break:keep-all;/);
  assert.match(css, /\.d3-chapter-art \{[^}]*filter:blur\(\.8px\) saturate\(\.96\) brightness\(\.84\);/);
  assert.match(css, /\.d3-chapter-scrim \{[^}]*linear-gradient\(180deg,/);
  assert.match(css, /\.d3-chapter-rule\.is-top \{ top:27%; \}/);
  assert.match(css, /\.d3-chapter-rule\.is-bot \{ bottom:27%; \}/);
}));

test('chapter splash mode option supports off, first-visit only (default), and always in settings and chapterDue', () => withBrowserMocks(({store}) => {
  assert.deepEqual(CHAPTER_MODES.map(m => [m.id, m.label]), [
    ['off', '끄기'],
    ['first', '처음 가는 곳만'],
    ['always', '모두 켜기'],
  ]);
  assert.equal(chapterModePrefs.get(), 'first');
  assert.equal(chapterModePrefs.set('invalid'), 'first');
  assert.equal(store.get(CHAPTER_MODE_KEY), 'first');

  // 끄기: 처음 가는 곳도 띄우지 않는다.
  assert.equal(chapterModePrefs.set('off'), 'off');
  assert.equal(chapterDue('slot-mode', 'cloudanchor'), false);

  // 처음 가는 곳만: 저장 기록당 한 번만 띄운다.
  assert.equal(chapterModePrefs.set('first'), 'first');
  assert.equal(chapterDue('slot-mode', 'cloudanchor'), true);
  assert.equal(chapterDue('slot-mode', 'cloudanchor'), false);

  // 모두 켜기: 이미 가 본 장소도 이동할 때마다 띄우고, 처음 간 장소는 기록에도 남긴다.
  assert.equal(chapterModePrefs.set('always'), 'always');
  assert.equal(chapterDue('slot-mode', 'cloudanchor'), true);
  assert.equal(chapterDue('slot-mode', 'floodgarden'), true);
  assert.equal(chapterDue('slot-mode', 'floodgarden'), true);
  assert.equal(chapterModePrefs.set('first'), 'first');
  assert.equal(chapterDue('slot-mode', 'floodgarden'), false, '모두 켜기 때 지나간 장소도 처음 가는 곳만 전환 시 중복 표시되지 않는다');

  const html = gameSettingsView({state: createGame({name: '시험 등반자'}), activeTab: 'general'});
  assert.match(html, /지역 이동 화면/);
  assert.match(html, /data-act="set-chapter-mode" data-id="off" aria-pressed="false"[^>]*>끄기<\/button>/);
  assert.match(html, /data-act="set-chapter-mode" data-id="first" aria-pressed="true"[^>]*>처음 가는 곳만<\/button>/);
  assert.match(html, /data-act="set-chapter-mode" data-id="always" aria-pressed="false"[^>]*>모두 켜기<\/button>/);

  const app = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /showChapter\(\$\('game'\), \{\.\.\.info, art: chapterArt\(state\), weather: chapterWeather\(state\)\}\);/);
  assert.match(app, /if \(action === 'set-chapter-mode'\)/);

  // 설정 모달(#map-dialog)의 레거시 pressed 규칙이 .ds-segmented__item 글자색(--ds-ink-on-accent)을 포인트색으로 덮어쓰지 않아야 한다.
  const themeCss = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(themeCss, /#map-dialog button\[aria-pressed="true"\]:not\(\[role="tab"\]\):not\(\.ds-btn\):not\(\.ds-chip\):not\(\.ds-segmented__item\)/);
  assert.match(themeCss, /#map-dialog button\[aria-pressed="false"\]:not\(\[role="tab"\]\):not\(\.ds-btn\):not\(\.ds-chip\):not\(\.ds-segmented__item\)/);
}));

test('chapter weather line: season, weather and period in one boxless row; tower floors keep weather and indoor rooms drop it', () => {
  const html = chapterWeatherLine({season: '겨울', label: '함박눈', icon: 'cloud-snow', period: '저녁'});
  assert.match(html, /^<p class="d3-chapter-weather" aria-label="겨울, 함박눈, 저녁">/);
  assert.match(html, /<span class="ds-icon ds-icon--xs d3-chapter-weather-ico" aria-hidden="true">/);
  assert.ok(html.includes('<span>겨울</span><i aria-hidden="true"></i><span>함박눈</span><i aria-hidden="true"></i><span>저녁</span></p>'));
  assert.equal(chapterWeatherLine(null), '');
  assert.equal(chapterWeatherLine({}), '');
  const bare = chapterWeatherLine({season: '봄', label: '', icon: '', period: '낮'});
  assert.ok(!bare.includes('ds-icon'));
  assert.ok(bare.includes('<span>봄</span><i aria-hidden="true"></i><span>낮</span>'));

  const state = createGame({name: '시험 등반자'});
  state.place = 'orchardfold';
  const time = worldTime(state), sky = worldWeather(state);
  assert.deepEqual(chapterWeather(state), {season: seasonOfMonth(time.month), period: time.period, label: sky.label, icon: sky.icon});
  state.place = 'tower1';
  const towerSky = worldWeather(state);
  assert.deepEqual(chapterWeather(state), {season: seasonOfMonth(time.month), period: time.period, label: towerSky.label, icon: towerSky.icon});
  state.place = 'hall';
  assert.equal(worldWeather(state).indoor, true);
  assert.equal(chapterWeather(state).label, '');
  assert.equal(chapterWeather({}), null);

  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const rule = css.match(/\.d3-chapter-weather \{[^}]*\}/)?.[0] || '';
  assert.ok(rule, 'weather line rule exists');
  assert.ok(!/background|border/.test(rule), 'the weather line has no box: no background, no border');
  assert.match(css, /\.d3-chapter-weather::before, \.d3-chapter-weather::after \{[^}]*height:1px;/);
});

test('new-day chapter: Korean date words, the day card markup, and when it is due', () => withBrowserMocks(({host, hostChildren}) => {
  assert.equal(koreanDateWords(12, 21), '십이월 스무하루');
  assert.deepEqual([1, 2, 10, 11, 15, 20, 29, 30, 31].map(day => koreanDateWords(6, day)),
    ['유월 초하루', '유월 이틀', '유월 열흘', '유월 열하루', '유월 열닷새', '유월 스무날', '유월 스무아흐레', '유월 서른날', '유월 서른하루']);
  assert.equal(koreanDateWords(10, 3), '시월 사흘');
  assert.equal(koreanDateWords(13, 1), '');
  assert.equal(koreanDateWords(2, 0), '');

  const body = dayChapterContent({month: 12, dayOfMonth: 21, dayCount: 3, zone: '돛나루', weather: {season: '겨울', label: '맑음', icon: 'sun', period: '아침'}});
  assert.ok(body.includes('<div class="d3-chapter-body is-day">'));
  assert.ok(body.includes('<p class="d3-chapter-kicker">새 날 · 3일차</p>'));
  assert.ok(body.includes('<h2 class="d3-chapter-date" aria-label="12월 21일"><span aria-hidden="true">12</span><i aria-hidden="true">·</i><span aria-hidden="true">21</span></h2>'));
  assert.ok(body.includes('<p class="d3-chapter-sub is-region">십이월 스무하루 · 돛나루</p>'));
  assert.ok(body.includes('<p class="d3-chapter-weather" aria-label="겨울, 맑음, 아침">'));

  showChapter(host, {kind: 'day', month: 12, dayOfMonth: 21, dayCount: 3, zone: '돛나루', weather: {season: '겨울', label: '맑음', icon: 'sun', period: '아침'}});
  const el = hostChildren.at(-1);
  assert.equal(el.className, 'd3-chapter is-day');
  assert.equal(el.getAttribute('aria-label'), '12월 21일, 새 날이 밝았다');
  assert.ok(el.innerHTML.includes('d3-chapter-date'));
  assert.ok(!el.innerHTML.includes('Floor '));

  const state = createGame({name: '시험 등반자'});
  const info = newDayInfo(state), time = worldTime(state);
  assert.deepEqual(info, {kind: 'day', month: time.month, dayOfMonth: time.dayOfMonth, dayCount: time.day, hour: time.hour, zone: info.zone});
  assert.ok(info.zone && !info.zone.startsWith('0층'));

  // 기록을 막 불러온 첫 화면은 적어만 두고 띄우지 않는다.
  assert.equal(newDayDue('slot-day', 3, 8, {sync: true}), false);
  assert.equal(newDayDue('slot-day', 3, 12), false, '같은 날에는 다시 띄우지 않는다');
  assert.equal(newDayDue('slot-day', 4, 0), false, '한밤에 넘긴 날은 날이 밝을 때까지 미룬다');
  assert.equal(newDayDue('slot-day', 4, 3), false);
  assert.equal(newDayDue('slot-day', 4, 4), true, '04시부터 새 날 표제가 뜬다');
  assert.equal(newDayDue('slot-day', 4, 9), false, '한 번 띄운 날은 다시 띄우지 않는다');
  assert.equal(newDayDue('slot-day', 5, 22), false, '21시 이후에는 미룬다');
  assert.equal(newDayDue('slot-day', 5, 6), true);
  // 장면을 되감아 날짜가 뒤로 가면 그날로 다시 맞추고, 다음 날이 오면 다시 띄운다.
  assert.equal(newDayDue('slot-day', 2, 10), false);
  assert.equal(newDayDue('slot-day', 3, 8), true);
  // 처음 보는 기록은 지금 날을 적어 두기만 한다.
  assert.equal(newDayDue('slot-fresh', 7, 8), false);
  assert.equal(newDayDue('slot-fresh', 8, 8), true);
  // 표제 화면을 끈 설정에서는 날짜만 적고 띄우지 않는다.
  assert.equal(newDayDue('slot-off', 1, 8, {sync: true}), false);
  assert.equal(newDayDue('slot-off', 2, 8, {mode: 'off'}), false);
  assert.equal(newDayDue('slot-off', 2, 9, {mode: 'always'}), false);
  assert.equal(newDayDue('slot-off', 0, 9), false);

  const app = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /newDayDue\(state\.id, day\.dayCount, day\.hour, \{sync: previousPlace === null\}\)/);
  assert.match(app, /if \(dayDue\) showChapter\(\$\('game'\), \{\.\.\.day, art: chapterArt\(state\), weather: chapterWeather\(state\)\}\);/);
  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.d3-chapter-body>h2\.d3-chapter-date>span \{ font-size:inherit; \}/);
}));

test('chapterHoldMs gives enough time to read title, weather/period line, and multi-line descriptions', () => {
  const bare = chapterHoldMs({});
  const dayWithWeather = chapterHoldMs({weather: {season: '겨울', label: '맑음', icon: 'sun', period: '아침'}});
  const shortPlace = chapterHoldMs({description: '낮은 돌담 너머로 사과나무가 줄지어 섰다.', weather: {season: '가을', label: '맑음', period: '낮'}});
  const longPlace = chapterHoldMs({
    description: '물 위의 집들이 버드나무 밧줄을 당기며 흔들린다. 배를 댈 말뚝 건너로 잠긴 돌담과 담장 끝의 마른 뜰이 보인다. 저녁 바람이 수면을 스칠 때마다 등불이 길게 번진다.',
    weather: {season: '겨울', label: '눈', period: '저녁'},
  });
  assert.equal(bare, 3500);
  assert.equal(dayWithWeather, 3500);
  assert.ok(shortPlace > dayWithWeather && shortPlace < longPlace, `expected reading duration to scale (${dayWithWeather} < ${shortPlace} < ${longPlace})`);
  assert.equal(longPlace, 7000);
});
