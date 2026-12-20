import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  classifyMailLengthTone,
  computeJumpState,
} from '../dist/ui/ux-polish.js';

const css = readFileSync(new URL('../dist/ui/ux-polish.css', import.meta.url), 'utf8');
const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
const views = readFileSync(new URL('../dist/ui/views.js', import.meta.url), 'utf8');
const tactical = readFileSync(new URL('../dist/ui/tactical-intel.js', import.meta.url), 'utf8');
const playWindows = readFileSync(new URL('../dist/ui/play-windows.js', import.meta.url), 'utf8');
const popovers = readFileSync(new URL('../dist/ui/scene-popovers.js', import.meta.url), 'utf8');

test('ux-polish.css has balanced braces and respects prefers-reduced-motion', () => {
  const opens = (css.match(/\{/gu) || []).length;
  const closes = (css.match(/\}/gu) || []).length;
  assert.equal(opens, closes, 'ux-polish.css braces should be balanced');
  assert.match(css, /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/u);
  assert.match(css, /\.scene-jump-bottom/u);
  assert.match(css, /\.cb-tab-slider/u);
  assert.match(css, /\.dossier-toast\.is-paused/u);
  assert.match(css, /\.dossier-toast\.is-leaving/u);
  assert.match(css, /\.is-kbd-hit/u);
  assert.match(css, /\.is-slot-sheen/u);
  assert.match(css, /\.is-entry-settle/u);
  assert.match(css, /ux-hearth-breathe/u);
});

test('index.html loads ux-polish.css after daylight.css and loads ux-polish.js', () => {
  const daylightIdx = html.indexOf('./ui/daylight.css');
  const polishCssIdx = html.indexOf('./ui/ux-polish.css');
  assert.ok(daylightIdx > 0 && polishCssIdx > daylightIdx, 'ux-polish.css should load after daylight.css');
  assert.ok(html.includes('./ui/ux-polish.js'), 'index.html should load ux-polish.js');
});

test('views.js renders the floating jump-to-bottom button inside stage-reading', () => {
  assert.match(views, /data-scene-jump-bottom/u);
  assert.match(views, /data-scene-jump-label/u);
});

test('computeJumpState handles bottom, scrolled-up, streaming, and grew-while-away states', () => {
  assert.deepEqual(
    computeJumpState({scrollHeight: 1000, scrollTop: 550, clientHeight: 400, streaming: false}),
    {visible: false, unread: false, label: '최신 장면으로'},
  );
  assert.deepEqual(
    computeJumpState({scrollHeight: 1200, scrollTop: 300, clientHeight: 400, streaming: false}),
    {visible: true, unread: false, label: '최신 장면으로'},
  );
  assert.deepEqual(
    computeJumpState({scrollHeight: 1200, scrollTop: 300, clientHeight: 400, streaming: true}),
    {visible: true, unread: true, label: '새 문단 읽는 중'},
  );
  assert.deepEqual(
    computeJumpState({scrollHeight: 1200, scrollTop: 300, clientHeight: 400, streaming: false, grewWhileAway: true}),
    {visible: true, unread: true, label: '새 장면 보기'},
  );
});

test('classifyMailLengthTone transitions across short, ok, near, critical, and overflow', () => {
  const limits = {minBody: 10, maxBody: 3000};
  assert.equal(classifyMailLengthTone(0, limits), 'short');
  assert.equal(classifyMailLengthTone(9, limits), 'short');
  assert.equal(classifyMailLengthTone(10, limits), 'ok');
  assert.equal(classifyMailLengthTone(2549, limits), 'ok');
  assert.equal(classifyMailLengthTone(2550, limits), 'near');
  assert.equal(classifyMailLengthTone(2849, limits), 'near');
  assert.equal(classifyMailLengthTone(2850, limits), 'critical');
  assert.equal(classifyMailLengthTone(3000, limits), 'critical');
  assert.equal(classifyMailLengthTone(3001, limits), 'overflow');
});

test('toast pause indicator, exit transition, close button right-pinning, and modal closing ghosts are wired', () => {
  assert.match(tactical, /classList\.add\('is-paused'\)/u);
  assert.match(tactical, /classList\.add\('is-leaving'\)/u);
  assert.match(tactical, /class="ds-toast__body dossier-toast-main"/u);
  assert.match(tactical, /class="ds-btn ds-btn--ghost ds-btn--icon ds-btn--xs dossier-toast-close"/u);
  assert.match(css, /\.dossier-toast-main\s*\{[^}]*flex:\s*1\s+1\s+auto;/u);
  assert.match(css, /\.dossier-toast-tools\s*\{[^}]*margin-left:\s*auto;/u);
  assert.match(playWindows, /animateClosingGhost/u);
  assert.match(popovers, /animateClosingGhost/u);
});
