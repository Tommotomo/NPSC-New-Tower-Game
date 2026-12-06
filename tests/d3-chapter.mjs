import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {chapterInfo} from '../dist/ui/views.js';
import {chapterDue, closeChapter, showChapter} from '../dist/ui/d3-chapter.js';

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
