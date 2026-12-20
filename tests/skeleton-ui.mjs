import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {
  extractCssUrl,
  openingSkeletonMarkup,
  replySkeletonMarkup,
  scanSkeletonTargets,
  trackImageElement,
} from '../dist/ui/skeleton.js';

const root = new URL('..', import.meta.url);

function makeElement(tagName, {attrs = {}, classes = [], parent = null, style = {}} = {}) {
  const map = new Map(Object.entries(attrs));
  const classSet = new Set(classes);
  const children = [];
  const el = {
    tagName: tagName.toUpperCase(),
    nodeType: 1,
    isConnected: true,
    hidden: false,
    parentElement: parent,
    children,
    dataset: new Proxy({}, {
      get: (_, key) => map.get('data-' + String(key).replace(/[A-Z]/g, m => '-' + m.toLowerCase())),
      set: (_, key, value) => {
        map.set('data-' + String(key).replace(/[A-Z]/g, m => '-' + m.toLowerCase()), String(value));
        return true;
      },
      deleteProperty: (_, key) => {
        map.delete('data-' + String(key).replace(/[A-Z]/g, m => '-' + m.toLowerCase()));
        return true;
      },
    }),
    style: {
      backgroundImage: style.backgroundImage || '',
      getPropertyValue: name => style[name] || '',
    },
    getAttribute: name => (map.has(name) ? map.get(name) : null),
    setAttribute: (name, value) => { map.set(name, String(value)); },
    removeAttribute: name => { map.delete(name); },
    hasAttribute: name => map.has(name),
    matches: selector => selector.split(',').some(part => {
      const s = part.trim();
      if (s === '.play-desk.is-reading-layout') return classSet.has('play-desk') && classSet.has('is-reading-layout');
      if (s.startsWith('.')) return classSet.has(s.slice(1));
      if (s.startsWith('[') && s.endsWith(']')) return map.has(s.slice(1, -1));
      return false;
    }),
    closest(selector) {
      let cur = this;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(selector) {
      const out = [];
      const walk = node => {
        for (const child of node.children || []) {
          if (selector === 'img' ? child.tagName === 'IMG' : child.matches(selector)) out.push(child);
          walk(child);
        }
      };
      walk(this);
      return out;
    },
  };
  if (parent) parent.children.push(el);
  return el;
}

test('HTML entrypoints wire skeleton stylesheet, script, and boot skeletons', () => {
  for (const file of ['index.html', 'design-system.html']) {
    const html = readFileSync(new URL('./dist/' + file, root), 'utf8');
    assert.match(html, /href="\.\/ui\/skeleton\.css"/, `${file} should link skeleton.css`);
    assert.match(html, /src="\.\/ui\/skeleton\.js"/, `${file} should load skeleton.js`);
  }
  for (const file of ['index.html']) {
    const html = readFileSync(new URL('./dist/' + file, root), 'utf8');
    assert.match(html, /data-boot-skeleton/, `${file} should render a boot loading screen before JS finishes`);
    assert.match(html, /aria-busy="true"/, `${file} should announce busy state while booting`);
    assert.match(html, /class="d3-chapter is-town account-loading" data-boot-skeleton/, `${file} should start directly on the loading splash without flashing the main page`);
    assert.doesNotMatch(html, /boot-sk-desk|boot-sk-bar/, `${file} must not flash the 3-column main-page skeleton before account loading`);
  }
  const accountCss = readFileSync(new URL('./dist/ui/account.css', root), 'utf8');
  assert.match(accountCss, /\.d3-chapter\.account-loading\{[^}]*animation:none/, 'initial loading splash stays opaque without fade-in flash');
  const app = readFileSync(new URL('./dist/game-app.js', root), 'utf8');
  assert.match(app, /content\.firstElementChild\?\.matches\('\.d3-chapter\.account-loading'\)/, 'renderGame preserves the already-mounted loading screen to avoid animation restart flicker');
});

test('skeleton.css has balanced braces, theme tokens, and reduced-motion fallback', () => {
  const css = readFileSync(new URL('./dist/ui/skeleton.css', root), 'utf8');
  const opens = (css.match(/\{/g) || []).length;
  const closes = (css.match(/\}/g) || []).length;
  assert.equal(opens, closes, 'skeleton.css braces must be balanced');
  assert.doesNotMatch(css, /data-theme="day"/, 'v2.4: retired day theme rules are removed');
  assert.doesNotMatch(css, /html\[data-visual-theme="rpg"\]/);
  assert.match(css, /html\[data-skin="field"\]\[data-visual-theme="d3"\]/);
  assert.match(css, /img\[data-img-state="loading"\]/);
  assert.match(css, /\[data-bg-state="loading"\]/);
  assert.match(css, /\.stage-reply-skeleton/);
  assert.match(css, /\[data-model-loading="true"\]/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
});

test('trackImageElement marks pending images loading and skips fade on already-cached images', () => {
  const frame = makeElement('span', {classes: ['d3-hero-face']});
  const pendingImg = makeElement('img', {attrs: {src: './assets/portraits/hero.webp'}, parent: frame});
  pendingImg.complete = false;
  pendingImg.naturalWidth = 0;

  trackImageElement(pendingImg);
  assert.equal(pendingImg.getAttribute('data-img-state'), 'loading');
  assert.equal(pendingImg.getAttribute('data-img-fade'), '1');
  assert.equal(frame.getAttribute('data-img-loading'), 'true');

  pendingImg.complete = true;
  pendingImg.naturalWidth = 256;
  trackImageElement(pendingImg);
  assert.equal(pendingImg.getAttribute('data-img-state'), 'loaded');
  assert.equal(frame.getAttribute('data-img-loading'), null);

  const cachedFrame = makeElement('span', {classes: ['d3-mate-face']});
  const cachedImg = makeElement('img', {attrs: {src: './assets/portraits/npc.webp'}, parent: cachedFrame});
  cachedImg.complete = true;
  cachedImg.naturalWidth = 128;

  trackImageElement(cachedImg);
  assert.equal(cachedImg.getAttribute('data-img-state'), 'loaded');
  assert.equal(cachedImg.getAttribute('data-img-fade'), null);
  assert.equal(cachedFrame.getAttribute('data-img-loading'), null);
});

test('extractCssUrl and scanSkeletonTargets track CSS background artwork loading', () => {
  assert.equal(extractCssUrl("url('https://example.test/art/bellgate.webp')"), 'https://example.test/art/bellgate.webp');
  assert.equal(extractCssUrl('url("./assets/cats/nest-room.png")'), './assets/cats/nest-room.png');
  assert.equal(extractCssUrl('none'), '');

  const probes = [];
  class FakeImage {
    constructor() {
      this.complete = false;
      this.naturalWidth = 0;
      probes.push(this);
    }
    set src(value) { this._src = value; }
    get src() { return this._src; }
  }

  const desk = makeElement('div', {
    classes: ['play-desk', 'is-reading-layout'],
    style: {'--scene-art': "url('https://example.test/assets/bellgate.webp')"},
  });

  scanSkeletonTargets(desk, FakeImage);
  assert.equal(desk.getAttribute('data-bg-state'), 'loading');
  assert.equal(desk.getAttribute('data-bg-fade'), '1');
  assert.equal(probes.length, 1);

  probes[0].onload();
  assert.equal(desk.getAttribute('data-bg-state'), 'loaded');
});

test('reply and opening skeleton markups render accessible status blocks with escaped copy', () => {
  const reply = replySkeletonMarkup('장면을 <테스트> 중…');
  assert.match(reply, /id="stage-reply-skeleton"/);
  assert.match(reply, /role="status"/);
  assert.ok(reply.includes('장면을 &lt;테스트&gt; 중…'));

  const opening = openingSkeletonMarkup();
  assert.match(opening, /data-opening-skeleton/);
  assert.match(opening, /첫 장면을 준비하는 중…/);
});

test('game-app and model-settings wire content skeletons for async states without injecting an RP reply skeleton', () => {
  const app = readFileSync(new URL('./dist/game-app.js', root), 'utf8');
  assert.match(app, /import \{openingSkeletonMarkup\} from '\.\/ui\/skeleton\.js';/);
  assert.doesNotMatch(app, /syncReplySkeleton|replySkeletonMarkup/);
  assert.match(app, /openingSkeletonMarkup\(\)/);

  const modelSettings = readFileSync(new URL('./dist/ui/model-settings.js', root), 'utf8');
  assert.match(modelSettings, /container\.dataset\.modelLoading='true'/);
  assert.match(modelSettings, /container\.dataset\.modelListing='true'/);
});
