import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  classifyMailLengthTone,
  computeJumpState,
  flushMailUnfold,
  markMailUnfolded,
} from '../dist/ui/ux-polish.js';
import {createGame} from '../dist/game/engine.js';
import {mailState, openMailEntry} from '../dist/game/mail.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';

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
  assert.match(css, /\.dossier-toast-main\s*\{[^}]*flex:\s*1\s+1\s+auto;/u);
  assert.match(css, /\.dossier-toast-tools\s*\{[^}]*margin-left:\s*auto;/u);
  assert.match(tactical, /class="ds-toast__body dossier-toast-main"/u);
  assert.match(tactical, /class="ds-btn ds-btn--ghost ds-btn--icon ds-btn--xs dossier-toast-close"/u);
  assert.match(playWindows, /animateClosingGhost/u);
  assert.match(popovers, /animateClosingGhost/u);
});

test('mail unseal plays a single smooth unfold animation without double-triggering or replaying on re-renders', () => {
  const aestheticCss = readFileSync(new URL('../dist/ui/aesthetic-polish.css', import.meta.url), 'utf8');
  const gameApp = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');

  // 1) ux-polish.css must never override .is-freshly-unsealed
  assert.match(css, /\.cb-sheet\.is-letter-unfold:not\(\.is-freshly-unsealed\)/u);
  assert.doesNotMatch(aestheticCss, /@keyframes\s+npsc-stationery-unfurl\s*\{[^}]*scaleY/u);
  assert.match(aestheticCss, /\.cb-unseal-ribbon\.is-animating\s+\.cb-unseal-band\.is-left/u);
  assert.match(aestheticCss, /\.cb-unseal-ribbon\.is-animating\s+\.cb-unseal-wax\s*>\s*i\.is-left/u);

  // 2) flushMailUnfold does not add .is-letter-unfold when .is-freshly-unsealed is already active
  const sheetClasses = new Set(['cb-sheet', 'is-freshly-unsealed']);
  const ribbonClasses = new Set(['cb-unseal-ribbon', 'is-animating']);
  let animEndHandler = null;
  const ribbonEl = {
    classList: {
      contains: c => ribbonClasses.has(c),
      add: c => ribbonClasses.add(c),
      remove: (...cs) => cs.forEach(c => ribbonClasses.delete(c)),
    },
  };
  const sheetEl = {
    dataset: {},
    classList: {
      contains: c => sheetClasses.has(c),
      add: c => sheetClasses.add(c),
      remove: (...cs) => cs.forEach(c => sheetClasses.delete(c)),
    },
    querySelector: sel => (sel.includes('cb-unseal-ribbon') ? ribbonEl : null),
    addEventListener(type, fn) { if (type === 'animationend') animEndHandler = fn; },
  };
  const rail = {
    ownerDocument: {defaultView: {matchMedia: () => ({matches: false})}},
    querySelector: sel => (sel === '.cb-mail-stage > .cb-sheet' ? sheetEl : null),
  };
  markMailUnfolded('m-test');
  flushMailUnfold(rail);
  assert.equal(sheetClasses.has('is-letter-unfold'), false, 'should not stack .is-letter-unfold on top of .is-freshly-unsealed');
  assert.equal(sheetEl.dataset.unfoldedMail, 'm-test');
  assert.ok(typeof animEndHandler === 'function', 'should bind animationend cleanup for .is-freshly-unsealed');
  animEndHandler({target: sheetEl});
  assert.equal(sheetClasses.has('is-freshly-unsealed'), false, 'should remove .is-freshly-unsealed once animation ends');

  // 3) climber-book-mail renders animating classes only on justUnsealedId, and static ribbon on unsealedRibbonId
  const state = createGame({name: '여진'});
  const ms = mailState(state);
  ms.inbox.push({
    id: 'm-1', kind: 'greeting', from: '남라온', fromKind: 'fixed', fromPlace: '종문성',
    sentAt: 0, arriveAt: 0, openedAt: null, kept: false, stationery: 'plain',
  });
  openMailEntry(state, 'm-1', {greeting: '안녕', paragraphs: ['잘 지내니.'], signature: '남라온', source: 'fallback'});

  const firstHtml = bookPageFour(state, {mailUI: {box: 'inbox', mode: 'read', selectedId: 'm-1', justUnsealedId: 'm-1', unsealedRibbonId: 'm-1'}});
  assert.match(firstHtml, /class="cb-sheet is-freshly-unsealed"/u);
  assert.match(firstHtml, /class="cb-unseal-ribbon is-animating"/u);

  const rerenderHtml = bookPageFour(state, {mailUI: {box: 'inbox', mode: 'read', selectedId: 'm-1', justUnsealedId: null, unsealedRibbonId: 'm-1'}});
  assert.doesNotMatch(rerenderHtml, /is-freshly-unsealed/u, 'subsequent re-renders must not replay sheet unfurl');
  assert.doesNotMatch(rerenderHtml, /cb-unseal-ribbon is-animating/u, 'subsequent re-renders must not replay wax split');
  assert.match(rerenderHtml, /class="cb-unseal-ribbon"/u, 'settled split wax ribbon stays visible without layout shift');

  // 4) game-app clears justUnsealedId right after revealOpenedMail and guards double-click with unsealingMailId
  assert.match(gameApp, /function revealOpenedMail\(id\)/u);
  assert.match(gameApp, /justUnsealedId:\s*null,\s*unsealedRibbonId:\s*id/u);
  assert.match(gameApp, /unsealingMailId/u);
});
