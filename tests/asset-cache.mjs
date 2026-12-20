import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {
  CORE_UI_ART,
  MENU_MAP_GROUPS,
  isImageWarm,
  markImageWarm,
  rememberLastSceneArt,
  warmImage,
} from '../dist/ui/asset-cache.js';
import {scanSkeletonTargets, trackImageElement} from '../dist/ui/skeleton.js';

const buildScript = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
const workerScript = readFileSync(new URL('../scripts/pages/worker.js', import.meta.url), 'utf8');
const themeInit = readFileSync(new URL('../dist/ui/theme-init.js', import.meta.url), 'utf8');
const skeletonCss = readFileSync(new URL('../dist/ui/skeleton.css', import.meta.url), 'utf8');
const indexHtml = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');

test('build.mjs sets long-lived Cache-Control for /assets/* and immutable for /assets/fonts/* and /bundles/*', () => {
  assert.match(buildScript, /\/bundles\/\*[\s\S]*max-age=31536000, immutable/u);
  assert.match(buildScript, /\/assets\/fonts\/\*[\s\S]*max-age=31536000, immutable/u);
  assert.match(buildScript, /\/assets\/\*[\s\S]*max-age=604800, stale-while-revalidate=2592000/u);
});

test('pages worker raises visual asset cache limits and prevents music streams from evicting artwork', () => {
  assert.match(workerScript, /plaintextLimit\s*=\s*64\s*\*\s*1024\s*\*\s*1024/u);
  assert.match(workerScript, /ciphertextLimit\s*=\s*96\s*\*\s*1024\s*\*\s*1024/u);
  assert.match(workerScript, /isLargeAudio/u);
  assert.match(workerScript, /assets\/music\//u);
});

test('asset-cache warms images once, guards sessionStorage scene art, and covers all map menus', async () => {
  let created = 0;
  class FakeImage {
    constructor() {
      created++;
      this.complete = false;
      this.naturalWidth = 0;
    }
    set src(value) {
      this._src = value;
      queueMicrotask(() => {
        this.complete = true;
        this.naturalWidth = 512;
        this.onload?.();
      });
    }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
  }

  const url = './assets/yard/test-map-warm.png';
  assert.equal(isImageWarm(url), false);
  const [a, b] = await Promise.all([
    warmImage(url, {ImageCtor: FakeImage}),
    warmImage(url, {ImageCtor: FakeImage}),
  ]);
  assert.equal(a, true);
  assert.equal(b, true);
  assert.equal(created, 1, 'concurrent warmImage calls should deduplicate');
  assert.equal(isImageWarm(url), true);

  const mem = new Map();
  const fakeStorage = {setItem: (k, v) => mem.set(k, v), getItem: k => mem.get(k) ?? null};
  rememberLastSceneArt('./assets/bellgate.webp', fakeStorage);
  assert.equal(mem.get('npsc:tower:last-art:v1'), './assets/bellgate.webp');
  rememberLastSceneArt('data:image/png;base64,AAA', fakeStorage);
  rememberLastSceneArt('https://evil.example/a.png', fakeStorage);
  assert.equal(mem.get('npsc:tower:last-art:v1'), './assets/bellgate.webp', 'rejects data/external URLs');

  assert.ok(CORE_UI_ART.includes('./assets/cutaway.webp'));
  assert.ok(MENU_MAP_GROUPS.house.includes('./assets/yard/kitchen.png'));
  assert.ok(MENU_MAP_GROUPS.cat.includes('./assets/yard/garden.png'));
  assert.ok(MENU_MAP_GROUPS.guild.includes('./assets/guild/hall-lounge.png'));
});

test('skeleton skips loading shimmer and fade for pre-warmed images and guild stages', () => {
  const warmedImgUrl = './assets/yard/prewarmed-porch.png';
  const warmedGuildUrl = './assets/guild/prewarmed-hall.png';
  markImageWarm(warmedImgUrl);
  markImageWarm(warmedGuildUrl);

  const makeEl = (tag, {classes = [], attrs = {}, style = {}} = {}) => {
    const map = new Map(Object.entries(attrs));
    const cls = new Set(classes);
    return {
      tagName: tag.toUpperCase(),
      isConnected: true,
      hidden: false,
      complete: false,
      naturalWidth: 0,
      parentElement: null,
      dataset: new Proxy({}, {
        get(_, key) { return map.get('data-' + String(key).replace(/[A-Z]/g, m => '-' + m.toLowerCase())); },
      }),
      style: {
        backgroundImage: style.backgroundImage || '',
        getPropertyValue: name => style[name] || '',
      },
      getAttribute: k => (map.has(k) ? map.get(k) : null),
      setAttribute: (k, v) => map.set(k, String(v)),
      removeAttribute: k => map.delete(k),
      hasAttribute: k => map.has(k),
      matches: sel => sel.split(',').some(part => {
        const clean = part.trim();
        return clean.startsWith('.') ? clean.slice(1).split('.').every(c => cls.has(c)) : false;
      }),
      querySelectorAll: () => [],
      closest: () => null,
    };
  };

  const img = makeEl('img', {attrs: {src: warmedImgUrl}});
  trackImageElement(img);
  assert.equal(img.getAttribute('data-img-state'), 'loaded');
  assert.equal(img.getAttribute('data-img-fade'), null);

  let probeCount = 0;
  class CountImage { constructor() { probeCount++; } }
  const guildStage = makeEl('div', {
    classes: ['guild-stage'],
    style: {backgroundImage: `url("${warmedGuildUrl}")`},
  });
  scanSkeletonTargets(guildStage, CountImage);
  assert.equal(guildStage.getAttribute('data-bg-state'), 'loaded');
  assert.equal(guildStage.getAttribute('data-bg-fade'), null);
  assert.equal(probeCount, 0, 'pre-warmed guild stage should not probe again');
});

test('theme-init preloads last scene art and skeleton.css delays shimmer overlay for fast cache hits', () => {
  assert.match(themeInit, /npsc:tower:last-art:v1/u);
  assert.match(themeInit, /cutaway\.webp/u);
  assert.ok(indexHtml.includes('./ui/asset-cache.js'));
  assert.match(skeletonCss, /\.guild-stage\[data-bg-state="loading"\]::after/u);
  assert.match(skeletonCss, /110ms both/u);
});
