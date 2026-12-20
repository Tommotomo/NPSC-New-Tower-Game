// 맵 · 배경 · 핵심 UI 이미지 메모리 디코드 캐시 및 유휴 프리워머.
// - 새로고침 직후에도 마지막 장소 풍경과 탐색 지도를 <head> 단계에서 선행 preload 할 수 있게 기록한다.
// - 맵이 들어간 메뉴(뒤뜰 · 목장 · 고양이방 · 안채 · 의상실 · 평상 · 길드 · 수첩)의 배경 이미지를
//   유휴 시간과 버튼 호버 시점에 미리 받아 decode()까지 끝내 두어, 메뉴를 열 때 번쩍임 없이 즉시 그린다.

const LAST_ART_KEY = 'npsc:tower:last-art:v1';
const MAX_DECODED = 96;

export const CORE_UI_ART = Object.freeze([
  './assets/cutaway.webp',
  './assets/d3/sheet.webp',
  './assets/d3/sheet-soft.webp',
  './assets/d3/kraft.webp',
  './assets/d3/strip.webp',
  './assets/d3/noise-k.png',
  './assets/d3/noise-w.png',
  './assets/d3/crumple.webp',
]);

export const MENU_MAP_GROUPS = Object.freeze({
  map: Object.freeze(['./assets/cutaway.webp']),
  book: Object.freeze([
    './assets/d3/sheet.webp',
    './assets/d3/sheet-soft.webp',
    './assets/d3/kraft.webp',
    './assets/d3/strip.webp',
    './assets/d3/noise-k.png',
    './assets/d3/noise-w.png',
    './assets/d3/crumple.webp',
  ]),
  house: Object.freeze([
    './assets/yard/kitchen.png',
    './assets/yard/lab.png',
    './assets/yard/wardrobe/map.png',
    './assets/yard/annex-morning.png',
    './assets/yard/annex-sunset.png',
    './assets/yard/annex-night-rain.png',
  ]),
  cat: Object.freeze([
    './assets/yard/garden.png',
    './assets/yard/porch-garden.png',
    './assets/yard/ranch.png',
    './assets/yard/ranch-barn.png',
    './assets/yard/ranch-stable.png',
    './assets/cats/nest-room.png?v=3',
    './assets/cats/dog-room.png?v=3',
  ]),
  guild: Object.freeze([
    './assets/guild/hall-lounge.png',
    './assets/guild/hall-board.png',
    './assets/guild/hall-training.png',
    './assets/guild/hall-press.png',
  ]),
});

const decodedCache = new Map();
const inflight = new Map();
const listeners = new Set();

export function resolveAssetUrl(raw, base = globalThis.document?.baseURI || globalThis.location?.href) {
  const clean = String(raw || '').trim();
  if (!clean || clean.startsWith('data:') || clean.startsWith('blob:')) return '';
  try {
    return base ? new URL(clean, base).href : clean;
  } catch {
    return clean;
  }
}

export function isImageWarm(raw) {
  const key = resolveAssetUrl(raw);
  return Boolean(key && decodedCache.has(key));
}

export function markImageWarm(raw, img = null) {
  const key = resolveAssetUrl(raw);
  if (!key) return;
  if (decodedCache.has(key)) {
    const existing = decodedCache.get(key);
    decodedCache.delete(key);
    decodedCache.set(key, img || existing);
    return;
  }
  while (decodedCache.size >= MAX_DECODED) {
    decodedCache.delete(decodedCache.keys().next().value);
  }
  decodedCache.set(key, img || true);
  for (const fn of listeners) {
    try { fn(key); } catch {}
  }
}

export function onImageWarm(fn) {
  if (typeof fn !== 'function') return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function warmImage(raw, {priority = 'low', ImageCtor = globalThis.Image} = {}) {
  const key = resolveAssetUrl(raw);
  if (!key || typeof ImageCtor !== 'function') return Promise.resolve(false);
  if (decodedCache.has(key)) {
    markImageWarm(key);
    return Promise.resolve(true);
  }
  if (inflight.has(key)) return inflight.get(key);

  const task = new Promise(resolve => {
    const img = new ImageCtor();
    img.decoding = 'async';
    if ('fetchPriority' in img) img.fetchPriority = priority;
    const finish = ok => {
      if (ok) markImageWarm(key, img);
      resolve(ok);
    };
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true), () => finish(true));
      } else {
        finish(true);
      }
    };
    img.onerror = () => finish(false);
    img.src = raw;
    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(() => finish(true), () => finish(true));
      } else {
        finish(true);
      }
    }
  }).finally(() => inflight.delete(key));

  inflight.set(key, task);
  return task;
}

export function warmImages(urls, {concurrency = 3, priority = 'low', ImageCtor = globalThis.Image} = {}) {
  const queue = [...new Set((urls || []).filter(Boolean))].filter(url => !isImageWarm(url));
  if (!queue.length) return Promise.resolve();
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));
  const workers = Array.from({length: workerCount}, async () => {
    while (cursor < queue.length) {
      const next = queue[cursor++];
      await warmImage(next, {priority, ImageCtor});
    }
  });
  return Promise.all(workers).then(() => {});
}

export function warmMenuGroup(group, {priority = 'high'} = {}) {
  const list = MENU_MAP_GROUPS[group];
  if (!list?.length) return Promise.resolve();
  return warmImages(list, {concurrency: 4, priority});
}

export function extractArtUrl(value = '') {
  const match = /url\(\s*(['"]?)(.*?)\1\s*\)/u.exec(String(value || ''));
  return match?.[2]?.trim() || '';
}

export function rememberLastSceneArt(rawUrl, storage = null) {
  const store = storage ?? (() => { try { return globalThis.sessionStorage || null; } catch { return null; } })();
  const clean = String(rawUrl || '').trim();
  if (!store || !clean || clean.startsWith('data:') || clean.startsWith('blob:')) return;
  if (!/^(?:\.\/|\/)?assets\/[a-zA-Z0-9._/-]+(?:\?v=[a-zA-Z0-9._-]+)?$/u.test(clean)) return;
  try {
    store.setItem(LAST_ART_KEY, clean);
  } catch { /* Private browsing or full storage should never block rendering. */ }
}

let idleStarted = false;

export function scheduleIdleMapWarmup(extraUrls = []) {
  const win = globalThis.window;
  if (!win) return;
  // Save-data 모드에서는 불필요한 배경 프리워밍을 건너뛴다.
  if (globalThis.navigator?.connection?.saveData) return;
  const highPriority = [...new Set(extraUrls.filter(Boolean))];
  if (highPriority.length) void warmImages(highPriority, {concurrency: 3, priority: 'high'});
  if (idleStarted) return;
  idleStarted = true;
  const idle = win.requestIdleCallback || (fn => win.setTimeout(fn, 600));
  const allMaps = [
    ...CORE_UI_ART,
    ...MENU_MAP_GROUPS.house,
    ...MENU_MAP_GROUPS.cat,
    ...MENU_MAP_GROUPS.guild,
  ];
  idle(() => {
    void warmImages(allMaps, {concurrency: 3, priority: 'low'});
  }, {timeout: 3000});
}

// 메뉴 버튼에 마우스를 올리거나 키보드 포커스를 두면 클릭 직전에 해당 맵 이미지를 선행 디코드한다.
let hoverBound = false;
export function bindMenuMapPrefetch(doc = globalThis.document) {
  if (!doc || hoverBound) return;
  hoverBound = true;
  const resolveGroup = target => {
    const btn = target?.closest?.('[data-act="open-panel"], [data-act="d3-sheet"], [data-act="toggle-notebook"], [data-d3-menu-toggle]');
    if (!btn) return null;
    const panel = btn.dataset?.panel;
    if (panel && Object.hasOwn(MENU_MAP_GROUPS, panel)) return panel;
    const toggle = btn.dataset?.d3MenuToggle;
    if (toggle === 'yard') return 'cat';
    if (toggle && Object.hasOwn(MENU_MAP_GROUPS, toggle)) return toggle;
    if (btn.dataset?.act === 'd3-sheet' || btn.dataset?.act === 'toggle-notebook') return 'book';
    return null;
  };
  const onHint = event => {
    const group = resolveGroup(event.target);
    if (group) void warmMenuGroup(group, {priority: 'high'});
  };
  doc.addEventListener('pointerenter', onHint, true);
  doc.addEventListener('focusin', onHint, true);
}

if (typeof globalThis.document !== 'undefined') {
  const doc = globalThis.document;
  const boot = () => bindMenuMapPrefetch(doc);
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();
}
