import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createGame} from '../dist/game/engine.js';
import {derivedView, withDerivedCache} from '../dist/game/derived-cache.js';
import {createSfx} from '../dist/ui/sfx.js';
import {renderClimberBook, renderClimberBookPatch} from '../dist/ui/climber-book.js';
import {patchNode} from '../dist/ui/hud-patch.js';
import {createDaylight} from '../dist/ui/daylight.js';

test('derived-cache handles large strings via reference equality and invalidates on 1-char edits', () => {
  const state = createGame({name: '여진'});
  const bigA = 'data:image/png;base64,' + 'A'.repeat(24000);
  const bigB = 'data:image/png;base64,' + 'A'.repeat(23999) + 'B';
  state.player.avatar = bigA;
  state.field.mail = {bodies: {m1: '가'.repeat(3000)}};

  let runs = 0;
  const read = () => withDerivedCache(() => derivedView(state, 'heavy', s => ({
    runs: ++runs,
    head: s.player.avatar.slice(-4),
    mailTail: s.field.mail.bodies.m1.slice(-2),
    marker: s.ui?.note ?? null,
  })));

  const first = read();
  assert.equal(first.runs, 1);
  // Unchanged big strings hit the cache
  const second = read();
  assert.equal(second, first);
  assert.equal(runs, 1);

  // 1-char edit at the very end of a 24KB string invalidates the cache
  state.player.avatar = bigB;
  const third = read();
  assert.equal(third.runs, 2);
  assert.equal(third.head, 'AAAB');

  // 1-char edit inside mail body invalidates the cache
  state.field.mail.bodies.m1 = '가'.repeat(2999) + '나';
  const fourth = read();
  assert.equal(fourth.runs, 3);
  assert.equal(fourth.mailTail, '가나');

  // Literal \u0001-prefixed strings never collide with big-string placeholders
  state.ui = {note: '\u0001B0'};
  const fifth = read();
  assert.equal(fifth.runs, 4);
  state.ui.note = '\u0001B1';
  const sixth = read();
  assert.equal(sixth.runs, 5);
});

test('sfx.unlock and lightweight UI clicks do not eagerly construct convolvers or whiteNoise', () => {
  let convolvers = 0;
  let buffers = 0;
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(n) { this.value = n; },
    linearRampToValueAtTime(n) { this.value = n; },
    exponentialRampToValueAtTime(n) { this.value = n; },
    setTargetAtTime(n) { this.value = n; },
  });
  const fakeCtx = {
    state: 'running',
    sampleRate: 48000,
    currentTime: 0,
    destination: {},
    resume: async () => {},
    createGain: () => ({gain: param(1), connect() {}}),
    createDynamicsCompressor: () => ({threshold: param(), knee: param(), ratio: param(1), attack: param(), release: param(), connect() {}}),
    createWaveShaper: () => ({curve: null, oversample: 'none', connect() {}}),
    createConvolver: () => { convolvers++; return {buffer: null, connect() {}}; },
    createBiquadFilter: () => ({type: 'lowpass', frequency: param(1000), Q: param(1), connect() {}}),
    createOscillator: () => ({type: 'sine', frequency: param(440), connect() {}, start() {}, stop() {}}),
    createBuffer: (_c, length, rate) => { buffers++; return {duration: length / rate, getChannelData: () => new Float32Array(length)}; },
    createBufferSource: () => ({buffer: null, connect() {}, start() {}, stop() {}}),
  };

  const engine = createSfx({storage: null, createContext: () => fakeCtx});
  assert.equal(engine.unlock(), true);
  assert.equal(convolvers, 0, 'unlock() should not create ConvolverNodes');
  assert.equal(buffers, 0, 'unlock() should not allocate noise or impulse buffers');

  assert.equal(engine.play('click'), true);
  assert.equal(engine.play('panelOpen'), true);
  assert.equal(engine.play('paper'), true);
  assert.equal(convolvers, 0, 'UI clicks/panel sounds should not construct convolvers');
  assert.equal(buffers, 1, 'UI sounds should only allocate the pinkNoise buffer');

  assert.equal(engine.play('hitMelee'), true);
  assert.equal(convolvers, 1, 'hitMelee lazily creates only the room convolver');

  assert.equal(engine.play('combatEncounter', {boss: true}), true);
  assert.equal(convolvers, 2, 'combatEncounter lazily creates the cavern convolver');
});

test('climber-book uses data-active-tab, keeps cb-tab-slider and avoids :has(.cb-page-*) in CSS', () => {
  const state = createGame({name: '여진'});
  const html = renderClimberBook(state, 'job');
  assert.match(html, /<aside id="play-status-rail" class="play-rail climber-book" data-active-tab="job"/);
  assert.match(html, /class="cb-tab-slider" data-cb-slider aria-hidden="true"/);
  assert.match(html, /class="cb-purse" data-amount="\d+"/);

  const annexHtml = renderClimberBook(state, 'annex');
  assert.match(annexHtml, /data-active-tab="annex"/);
  assert.match(annexHtml, /class="cb-hero" aria-hidden="true"><div class="cb-glow">/);

  const patch = renderClimberBookPatch(state, 'quest');
  assert.equal(patch.selected, 'quest');
  assert.equal(typeof patch.pageHtml, 'string');
  assert.ok(patch.pageHtml.includes('data-act="book-edit-profile"'));

  const css = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /:has\([^)]*\.cb-page-/u, 'climber-book.css should replace root :has(.cb-page-*) selectors with [data-active-tab]');
  assert.match(css, /&\[data-active-tab="annex"\] \.cb-hero/u);
  assert.match(css, /contain:layout style;/u);
});

test('hud-patch preserves live cb-tab-slider transform and cb-tabs.has-slider class', () => {
  const makeEl = (tag, attrs = {}, children = []) => {
    const attrMap = new Map(Object.entries(attrs));
    const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      namespaceURI: 'http://www.w3.org/1999/xhtml',
      style: {transform: '', width: ''},
      dataset: Object.fromEntries(
        [...attrMap.entries()]
          .filter(([k]) => k.startsWith('data-'))
          .map(([k, v]) => [k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v]),
      ),
      get attributes() {
        return [...attrMap.entries()].map(([name, value]) => ({name, value}));
      },
      getAttribute(name) { return attrMap.has(name) ? attrMap.get(name) : null; },
      hasAttribute(name) { return attrMap.has(name); },
      setAttribute(name, value) {
        attrMap.set(name, String(value));
        if (name === 'class') {
          classes.clear();
          for (const c of String(value).split(/\s+/).filter(Boolean)) classes.add(c);
        }
      },
      removeAttribute(name) { attrMap.delete(name); },
      classList: {
        contains: c => classes.has(c),
        add: c => { classes.add(c); attrMap.set('class', [...classes].join(' ')); },
        remove: c => { classes.delete(c); attrMap.set('class', [...classes].join(' ')); },
      },
      childNodes: [],
      get firstChild() { return this.childNodes[0] || null; },
      get nextSibling() {
        if (!this.parentNode) return null;
        const i = this.parentNode.childNodes.indexOf(this);
        return this.parentNode.childNodes[i + 1] || null;
      },
      insertBefore(node, ref) {
        node.remove?.();
        node.parentNode = this;
        const idx = ref ? this.childNodes.indexOf(ref) : -1;
        if (idx >= 0) this.childNodes.splice(idx, 0, node);
        else this.childNodes.push(node);
      },
      remove() {
        if (!this.parentNode) return;
        const i = this.parentNode.childNodes.indexOf(this);
        if (i >= 0) this.parentNode.childNodes.splice(i, 1);
        this.parentNode = null;
      },
      replaceWith() {},
    };
    for (const c of children) el.insertBefore(c, null);
    return el;
  };

  const liveSlider = makeEl('span', {class: 'cb-tab-slider is-ready is-animating', 'data-cb-slider': '', 'aria-hidden': 'true'});
  liveSlider.style.transform = 'translateX(120px)';
  liveSlider.style.width = '88px';
  const curNav = makeEl('nav', {class: 'ds-tabs cb-tabs has-slider'}, [
    makeEl('button', {class: 'ds-tab', 'data-act': 'status-tab', 'data-id': 'status', 'aria-selected': 'true'}),
    liveSlider,
  ]);
  const nextNav = makeEl('nav', {class: 'ds-tabs cb-tabs'}, [
    makeEl('button', {class: 'ds-tab', 'data-act': 'status-tab', 'data-id': 'status', 'aria-selected': 'false'}),
    makeEl('span', {class: 'cb-tab-slider', 'data-cb-slider': '', 'aria-hidden': 'true'}),
  ]);

  patchNode(curNav, nextNav);
  assert.equal(curNav.childNodes[1], liveSlider, 'should retain live slider node identity');
  assert.equal(liveSlider.style.transform, 'translateX(120px)', 'should preserve live slider transform');
  assert.equal(liveSlider.classList.contains('is-ready'), true, 'should preserve is-ready class');
  assert.equal(curNav.classList.contains('has-slider'), true, 'should preserve has-slider class on cb-tabs');
});

test('floating-scrollbars ignores animated style mutations in daylight, guild, cats, and tab slider', () => {
  const source = readFileSync(new URL('../dist/ui/floating-scrollbars.js', import.meta.url), 'utf8');
  const frames = new Map();
  let serial = 0;
  let observeCallback = null;

  class MockEl {
    constructor(tag = 'div', attrs = {}) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map(Object.entries(attrs));
      this.children = [];
      this.parentElement = null;
      this.nodeType = 1;
      this.dataset = {};
      this.clientWidth = 640;
      this.clientHeight = 480;
      this.classList = {
        add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/u).filter(Boolean), ...names])].join(' '); },
        remove: (...names) => { this.className = this.className.split(/\s+/u).filter(n => !names.includes(n)).join(' '); },
        contains: n => this.className.split(/\s+/u).includes(n),
      };
    }
    get className() { return this.getAttribute('class') || ''; }
    set className(v) { this.setAttribute('class', v); }
    get isConnected() { return this.tagName === 'HTML' || Boolean(this.parentElement?.isConnected); }
    getAttribute(n) { return this.attrs.get(n) ?? null; }
    hasAttribute(n) { return this.attrs.has(n); }
    setAttribute(n, v) { this.attrs.set(n, String(v)); }
    append(c) { c.parentElement = this; this.children.push(c); return c; }
    contains(node) {
      for (let cur = node; cur; cur = cur.parentElement) if (cur === this) return true;
      return false;
    }
    matches(selector) {
      return selector.split(',').some(part => {
        const child = part.trim().split(/\s*>\s*/u);
        if (child.length > 1) return this.matches(child.at(-1)) && Boolean(this.parentElement?.matches(child.slice(0, -1).join('>')));
        const simple = child[0];
        return [...simple.matchAll(/\.([\w-]+)/gu)].every(([, name]) => this.classList.contains(name));
      });
    }
    closest(selector) {
      for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(selector)) return cur;
      return null;
    }
    getClientRects() { return [{}]; }
  }

  const root = new MockEl('html');
  const body = root.append(new MockEl('body'));
  const doc = {
    documentElement: root,
    scrollingElement: root,
    body,
    activeElement: null,
    createElement: tag => new MockEl(tag),
    querySelectorAll: () => [],
    addEventListener() {},
    createTreeWalker: () => ({nextNode: () => null}),
  };
  const win = {addEventListener() {}, requestIdleCallback: () => ++serial};
  runInNewContext(source, {
    document: doc,
    window: win,
    HTMLElement: MockEl,
    Node: {ELEMENT_NODE: 1},
    NodeFilter: {SHOW_ELEMENT: 1, FILTER_ACCEPT: 1, FILTER_REJECT: 2, FILTER_SKIP: 3},
    getComputedStyle: () => ({display: 'block', overflowX: 'hidden', overflowY: 'hidden'}),
    requestAnimationFrame: fn => { const id = ++serial; frames.set(id, fn); return id; },
    MutationObserver: class { constructor(cb) { observeCallback = cb; } observe() {} },
    ResizeObserver: class { observe() {} unobserve() {} },
  }, {filename: 'floating-scrollbars.js'});

  // Flush initial startup scan
  for (const fn of [...frames.values()]) fn();
  frames.clear();

  const skyStar = body.append(new MockEl('div', {class: 'd3-sky'})).append(new MockEl('div', {class: 'd3-sky-stars'}));
  const guildActor = body.append(new MockEl('div', {class: 'guild-stage'})).append(new MockEl('div', {class: 'guild-actor'}));
  const pageCat = body.append(new MockEl('div', {class: 'page-cat-layer'}));
  const catSprite = body.append(new MockEl('div', {class: 'cat-nest-stage'})).append(new MockEl('div', {class: 'cat-sprite'}));
  const tabSlider = body.append(new MockEl('nav', {class: 'cb-tabs'})).append(new MockEl('span', {class: 'cb-tab-slider'}));

  for (const target of [skyStar, guildActor, pageCat, catSprite, tabSlider]) {
    observeCallback([{type: 'attributes', attributeName: 'style', target}]);
  }
  assert.equal(frames.size, 0, 'style mutations on animated actors/layers should not schedule scrollbar scans');

  const panel = body.append(new MockEl('div', {class: 'play-window'}));
  observeCallback([{type: 'attributes', attributeName: 'style', target: panel}]);
  assert.equal(frames.size, 1, 'regular style changes should still trigger scrollbar scan');
});

test('daylight pauses animation loop while climber-book covers the viewport and resumes on close', () => {
  const deskClasses = new Set(['play-desk', 'is-reading-layout']);
  let bookMounted = false;
  let deskObserverCb = null;
  let cancelled = 0;
  const rafQueue = [];

  const stubEl = () => ({
    className: '',
    dataset: {},
    style: {setProperty() {}, removeProperty() {}, opacity: '', transform: ''},
    width: 0,
    height: 0,
    parentNode: null,
    firstChild: null,
    nextSibling: null,
    setAttribute() {},
    append() {},
    remove() {},
    getContext: () => null,
    querySelector(sel) {
      if (sel.startsWith('.d3-sky-')) return stubEl();
      return null;
    },
    querySelectorAll() { return []; },
    getBoundingClientRect: () => ({width: 1200, height: 800, left: 0, top: 0}),
  });

  const desk = {
    ...stubEl(),
    classList: {
      contains: c => deskClasses.has(c),
      add: c => deskClasses.add(c),
      remove: c => deskClasses.delete(c),
      toggle: (c, f) => (f ? deskClasses.add(c) : deskClasses.delete(c)),
    },
    insertBefore(node) { node.parentNode = this; return node; },
    appendChild(node) { node.parentNode = this; return node; },
  };

  const doc = {
    hidden: false,
    documentElement: {dataset: {visualTheme: 'd3', skin: 'field'}, classList: {contains: () => false}},
    querySelector(sel) {
      if (sel === '#game .play-desk.is-reading-layout') return desk;
      if (sel === '.play-desk.notebook-open > .climber-book') return bookMounted ? {} : null;
      return null;
    },
    createElement: () => stubEl(),
    createElementNS: () => stubEl(),
    addEventListener() {},
    removeEventListener() {},
  };
  const win = {
    document: doc,
    innerWidth: 1200,
    innerHeight: 800,
    devicePixelRatio: 1,
    performance: {now: () => 1000},
    getComputedStyle: () => ({getPropertyValue: () => ''}),
    matchMedia: () => ({matches: false, addEventListener() {}, removeEventListener() {}}),
    requestAnimationFrame: fn => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => { cancelled++; },
    addEventListener() {},
    removeEventListener() {},
    MutationObserver: class {
      constructor(cb) { deskObserverCb = cb; }
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class { observe() {} disconnect() {} },
  };

  const daylight = createDaylight({win, doc});
  const state = createGame({name: '여진'});
  state.place = 'bellgate';
  daylight.sync(state);

  assert.ok(rafQueue.length > 0, 'daylight loop should start on an outdoor scene');

  // Open climber-book covering the viewport
  deskClasses.add('notebook-open');
  bookMounted = true;
  deskObserverCb?.();
  assert.ok(cancelled > 0, 'daylight loop should cancel its pending rAF when book covers screen');
  const queuedWhenCovered = rafQueue.length;
  // Executing any callback while covered must NOT re-queue another frame
  rafQueue.at(-1)?.(2000);
  assert.equal(rafQueue.length, queuedWhenCovered, 'daylight loop must not re-schedule while book covers screen');

  // Close climber-book: loop should resume
  deskClasses.delete('notebook-open');
  bookMounted = false;
  deskObserverCb?.();
  assert.ok(rafQueue.length > queuedWhenCovered, 'daylight loop should resume once book closes');

  daylight.stop();
});
