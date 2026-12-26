import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {
  bindMapPanning,
  mapPlaces,
  readMapPosition,
  renderMap,
  restoreMapPosition,
} from '../dist/ui/map.js';
import {initCustomTooltips} from '../dist/ui/tooltip.js';

test('edge towns branch districts inward so selecting them never widens the minimap scroll area', () => {
  const state = createGame({name: '측량자'});
  const visited = ['bellgate', 'orchardfold', 'fourways', 'sunveil', 'cloudanchor', 'charwood', 'snowcrest', 'bokholm', 'corval', 'roccava', 'tarkan', 'glowmarsh'];
  state.visited = visited;
  state.discovered = [...visited];
  const places = PLACES.filter(p => visited.includes(p.id));

  for (const rightSideTown of ['orchardfold', 'fourways', 'sunveil', 'cloudanchor', 'charwood', 'snowcrest', 'corval', 'tarkan']) {
    const html = renderMap({places, current: 'bellgate', visited, selected: rightSideTown, view: 'map', state});
    assert.match(html, /<span class="floor-map__districts is-left">/, `${rightSideTown} districts should branch inward (is-left)`);
  }
  for (const leftSideTown of ['bokholm', 'roccava', 'glowmarsh']) {
    const html = renderMap({places, current: 'bellgate', visited, selected: leftSideTown, view: 'map', state});
    assert.match(html, /<span class="floor-map__districts is-right">/, `${leftSideTown} districts should branch inward (is-right)`);
  }
});

test('compass watermark sits outside .floor-map__viewport and has absolute non-interactive CSS with overflow-anchor disabled', () => {
  const state = createGame({name: '측량자'});
  const html = renderMap({places: mapPlaces(state), current: state.place, visited: state.visited, selected: state.place, view: 'map', state});
  const vpStart = html.indexOf('<div class="floor-map__viewport"');
  const worldStart = html.indexOf('<div class="floor-map__world"');
  const compassStart = html.indexOf('<svg class="floor-map__compass"');
  assert.ok(vpStart >= 0 && worldStart > vpStart && compassStart > worldStart);
  assert.doesNotMatch(html.slice(vpStart, worldStart), /floor-map__compass/, 'viewport first child must be .floor-map__world');

  const css = readFileSync(new URL('../dist/ui/map.css', import.meta.url), 'utf8');
  assert.match(css, /\.floor-map__panel\s*\{\s*position:\s*relative;\s*\}/);
  assert.match(css, /\.floor-map__compass\s*\{[^}]*position:\s*absolute;[^}]*pointer-events:\s*none;/);
  assert.match(css, /\.floor-map__viewport\s*\{[^}]*overflow-anchor:\s*none;/);
  assert.match(css, /\.play-tool\s*\{\s*overflow-anchor:\s*none;\s*\}/);
});

test('readMapPosition reads .floor-map__world zoom and restoreMapPosition respects reveal:false on direct clicks', () => {
  function makeMockViewport({scrollLeft = 80, scrollTop = 60, pick = 'bellgate', clippedPinLeft = 1070} = {}) {
    const world = {
      style: {getPropertyValue: prop => (prop === '--map-zoom' ? '1.5' : '')},
    };
    const art = {
      getBoundingClientRect: () => ({left: 1000 - viewport.scrollLeft, top: 100 - viewport.scrollTop, width: 410, height: 340}),
    };
    const pin = {
      dataset: {id: pick},
      getAttribute: name => (name === 'aria-pressed' ? 'true' : null),
      getBoundingClientRect: () => ({left: clippedPinLeft, right: clippedPinLeft + 68, top: 200, bottom: 224, width: 68, height: 24}),
    };
    const viewport = {
      clientWidth: 318,
      clientHeight: 318,
      scrollWidth: 477,
      scrollHeight: 450,
      scrollLeft,
      scrollTop,
      firstElementChild: {style: {getPropertyValue: () => ''}}, // Simulate unrelated first child
      getBoundingClientRect: () => ({left: 1081, top: 138, width: 318, height: 318}),
      querySelector(sel) {
        if (sel === '.floor-map__world') return world;
        if (sel === '.floor-map__art') return art;
        if (sel === '.floor-map__pin[aria-pressed="true"]') return pin;
        return null;
      },
      querySelectorAll(sel) {
        if (sel === '.floor-map__pin') return [pin];
        return [];
      },
    };
    return viewport;
  }

  const prevVp = makeMockViewport({scrollLeft: 80, scrollTop: 60, pick: 'bellgate'});
  const prev = readMapPosition(prevVp);
  assert.equal(prev.zoom, '1.5');
  assert.equal(prev.pick, 'bellgate');

  // Direct click on a partially clipped pin (left 1070 < viewport left 1081): reveal:false keeps exact scroll.
  const nextDirectVp = makeMockViewport({scrollLeft: 0, scrollTop: 0, pick: 'prep', clippedPinLeft: 1070});
  restoreMapPosition(nextDirectVp, prev, {reveal: false});
  assert.equal(nextDirectVp.scrollLeft, 80);
  assert.equal(nextDirectVp.scrollTop, 60);

  // Programmatic jump (default reveal:true) reveals the clipped selection.
  const nextJumpVp = makeMockViewport({scrollLeft: 0, scrollTop: 0, pick: 'prep', clippedPinLeft: 1070});
  restoreMapPosition(nextJumpVp, prev);
  assert.notEqual(nextJumpVp.scrollLeft, 80);
});

test('bindMapPanning prevents mouse focus-scroll inside .floor-map__viewport without blocking outside clicks', () => {
  const listeners = new Map();
  const doc = {
    addEventListener(type, fn) {
      listeners.set(type, [...(listeners.get(type) || []), fn]);
    },
    defaultView: {addEventListener() {}},
  };
  bindMapPanning(doc);

  let preventedInside = false;
  for (const fn of listeners.get('mousedown') || []) {
    fn({
      button: 0,
      target: {closest: sel => (sel === '.floor-map__viewport' ? {} : null)},
      preventDefault() { preventedInside = true; },
    });
  }
  assert.equal(preventedInside, true);

  let preventedOutside = false;
  for (const fn of listeners.get('mousedown') || []) {
    fn({
      button: 0,
      target: {closest: () => null},
      preventDefault() { preventedOutside = true; },
    });
  }
  assert.equal(preventedOutside, false);
});

test('custom tooltip resets portal position before measuring so right-edge hovers never squish or jump', () => {
  const listeners = new Map();
  const makeStyle = () => ({left: '', top: ''});
  const makeClassList = () => {
    const set = new Set();
    return {
      add: c => set.add(c),
      remove: c => set.delete(c),
      contains: c => set.has(c),
      toggle: (c, v) => (v ? set.add(c) : set.delete(c)),
    };
  };
  const bodyChildren = [];
  let portalEl = null;
  const doc = {
    readyState: 'complete',
    documentElement: {clientWidth: 1440, clientHeight: 900, addEventListener() {}},
    body: {
      append(node) { node.parentElement = this; bodyChildren.push(node); },
      querySelectorAll: () => [],
    },
    createElement() {
      const attrs = new Map();
      portalEl = {
        nodeType: 1,
        tagName: 'DIV',
        id: '',
        className: '',
        dataset: {},
        style: makeStyle(),
        classList: makeClassList(),
        innerHTML: '',
        parentElement: null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: k => attrs.get(k) ?? null,
        contains: () => false,
        // Simulate browser wrapping tightly whenever left is still near the right edge (> 1200).
        getBoundingClientRect() {
          const curLeft = parseFloat(this.style.left) || 0;
          if (curLeft > 1200) return {width: 96, height: 128};
          return {width: 240, height: 42};
        },
      };
      return portalEl;
    },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
    defaultView: {
      visualViewport: {offsetLeft: 0, offsetTop: 0, width: 1440, height: 900},
      addEventListener() {},
    },
  };

  const api = initCustomTooltips(doc);
  assert.ok(api && portalEl);
  // Pre-seed stale right-edge coordinate from an earlier hover.
  portalEl.style.left = '1336px';
  portalEl.style.top = '200px';

  const pinAttrs = new Map([['data-tooltip', '과수원 골짜기 · 바깥 들녘 · 방문함 · 구역 3곳']]);
  const trigger = {
    nodeType: 1,
    tagName: 'BUTTON',
    isConnected: true,
    disabled: false,
    hasAttribute: k => pinAttrs.has(k),
    getAttribute: k => pinAttrs.get(k) ?? null,
    setAttribute: (k, v) => pinAttrs.set(k, String(v)),
    removeAttribute: k => pinAttrs.delete(k),
    closest: () => null,
    getBoundingClientRect: () => ({left: 1320, right: 1388, top: 300, bottom: 324, width: 68, height: 24}),
  };

  api.show(trigger);
  // Natural height 42 (not squished 128): top = 300 - 42 - 7 = 251, left clamped to 1440 - 240 - 8 = 1192.
  assert.equal(portalEl.style.top, '251px');
  assert.equal(portalEl.style.left, '1192px');
});

test('game-app and observers prevent sidebar jump on minimap hover and click', () => {
  const app = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /const directMapPick = action === 'pick' && Boolean\(trigger\.closest\('\.floor-map__viewport'\)\);/);
  assert.match(app, /renderRightHud\(\{reveal: !directMapPick\}\)/);
  assert.match(app, /if \(oldPick !== mapUI\(\)\.mapPick && \(inModal \|\| !sidebarMode\(\)\)\) motion\.reveal\(host\.querySelector\('\.explore-dest'\)\);/);
  assert.match(app, /const prevHostScroll = host\.scrollTop;/);
  assert.match(app, /patchPathwayMapPanel\(host\.firstElementChild, nextPanel, \{reveal\}\)/);

  const scrollbars = readFileSync(new URL('../dist/ui/floating-scrollbars.js', import.meta.url), 'utf8');
  assert.match(scrollbars, /npsc-custom-tooltip/);
  const motion = readFileSync(new URL('../dist/ui/d3-motion.js', import.meta.url), 'utf8');
  assert.match(motion, /npsc-custom-tooltip/);
});
