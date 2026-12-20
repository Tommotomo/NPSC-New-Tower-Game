// 이미지 · 배경 아트 스켈레톤 추적기.
// 새로 붙거나 src가 바뀐 <img>와 CSS 배경(--scene-art, .cat-nest-stage, .guild-stage)의 로딩 상태를
// data-img-state / data-img-loading / data-bg-state 속성으로 유지해,
// 이미 캐시·프리디코드된 이미지는 번쩍임 없이 즉시 표시하고 느린 네트워크 로딩에만 스켈레톤을 띄운다.

import {isImageWarm, markImageWarm, rememberLastSceneArt} from './asset-cache.js';

const FAST_CACHE_MS = 90;

const FRAME_SELECTOR = [
  '.vx-entry-art',
  '.vx-scene-art',
  '.d3-hero-face',
  '.d3-mate-face',
  '.cb-mate-face',
  '.cb-profile-space',
  '.sb-portrait-box',
  '.presence-avatar',
  '.vx-person-avatar',
  '.climber-avatar',
  '.prc-avatar',
  '.prc-rart',
  '.sb-rel-avatar',
  '.equip-ico-frame',
  '.kit-blacksmith-icon',
  '.sb-dock-icon',
  '.job-record-art',
  '.weapon-stance-ico',
  '[data-img-frame]',
].join(', ');

const BG_SELECTOR = '.play-desk.is-reading-layout, .cat-nest-stage, .guild-stage';

const initializedDocs = new WeakSet();
const loadedBgUrls = new Set();
const loadingSince = new WeakMap();
const nowMs = () => globalThis.performance?.now?.() ?? Date.now();

export function extractCssUrl(value = '') {
  const match = /url\(\s*(['"]?)(.*?)\1\s*\)/u.exec(String(value || ''));
  return match?.[2]?.trim() || '';
}

function setAttrIfChanged(el, name, value) {
  if (!el) return;
  if (value === null || value === undefined) {
    if (el.hasAttribute(name)) el.removeAttribute(name);
    return;
  }
  const next = String(value);
  if (el.getAttribute(name) !== next) el.setAttribute(name, next);
}

function frameForImage(img) {
  const frame = img?.parentElement?.closest?.(FRAME_SELECTOR) || null;
  // .vx-scene-art 안의 작은 날씨 아이콘 등은 배너 프레임 로딩으로 취급하지 않는다.
  if (frame?.matches?.('.vx-scene-art, .vx-entry-art') && img.parentElement !== frame) return null;
  return frame;
}

function syncFrameLoading(frame) {
  if (!frame?.isConnected) return;
  const stillLoading = [...frame.querySelectorAll('img')].some(img => {
    if (img.hidden) return false;
    if (frame.matches('.vx-scene-art, .vx-entry-art') && img.parentElement !== frame) return false;
    return img.dataset.imgState === 'loading';
  });
  setAttrIfChanged(frame, 'data-img-loading', stillLoading ? 'true' : null);
}

export function trackImageElement(img) {
  if (!img || img.tagName !== 'IMG') return;
  const src = img.getAttribute('src');
  if (!src || img.hidden) {
    setAttrIfChanged(img, 'data-img-state', null);
    syncFrameLoading(frameForImage(img));
    return;
  }
  const frame = frameForImage(img);
  if (img.complete) {
    const state = img.naturalWidth > 0 ? 'loaded' : 'error';
    if (state === 'loaded') markImageWarm(src, img);
    setAttrIfChanged(img, 'data-img-state', state);
    syncFrameLoading(frame);
    return;
  }
  if (isImageWarm(src)) {
    // 이미 프리디코드·메모리 캐시된 이미지는 스켈레톤·페이드 없이 즉시 표시한다.
    setAttrIfChanged(img, 'data-img-fade', null);
    setAttrIfChanged(img, 'data-img-state', 'loaded');
    syncFrameLoading(frame);
    return;
  }
  loadingSince.set(img, nowMs());
  setAttrIfChanged(img, 'data-img-state', 'loading');
  setAttrIfChanged(img, 'data-img-fade', '1');
  if (frame) setAttrIfChanged(frame, 'data-img-loading', 'true');
}

function finishImage(img, outcome) {
  if (!img || img.tagName !== 'IMG') return;
  const frame = frameForImage(img);
  if (outcome === 'error') {
    const failedSrc = img.getAttribute('src');
    // 초상·아이콘 오류 폴백 핸들러가 src를 교체할 수 있으므로 마이크로태스크 뒤 다시 확인한다.
    queueMicrotask(() => {
      if (!img.isConnected) return;
      if (!img.hidden && img.getAttribute('src') !== failedSrc) {
        trackImageElement(img);
        return;
      }
      setAttrIfChanged(img, 'data-img-state', 'error');
      syncFrameLoading(frameForImage(img));
    });
    return;
  }
  const src = img.getAttribute('src');
  if (src) markImageWarm(src, img);
  const started = loadingSince.get(img);
  loadingSince.delete(img);
  // 브라우저 디스크 캐시·SW 메모리에서 즉시(90ms 미만) 내려온 이미지는 불필요한 페이드 번쩍임을 생략한다.
  if (started !== undefined && (nowMs() - started) < FAST_CACHE_MS) {
    setAttrIfChanged(img, 'data-img-fade', null);
  }
  setAttrIfChanged(img, 'data-img-state', 'loaded');
  syncFrameLoading(frame);
}

function trackBackgroundElement(el, ImageCtor = globalThis.Image) {
  if (!el || !el.matches?.(BG_SELECTOR)) return;
  const isDesk = el.matches('.play-desk');
  const raw = isDesk
    ? el.style?.getPropertyValue?.('--scene-art')
    : el.style?.backgroundImage;
  const url = extractCssUrl(raw);
  if (!url || url.startsWith('data:')) {
    setAttrIfChanged(el, 'data-bg-state', null);
    setAttrIfChanged(el, 'data-bg-url', null);
    return;
  }
  if (isDesk) rememberLastSceneArt(url);
  if (loadedBgUrls.has(url) || isImageWarm(url)) {
    loadedBgUrls.add(url);
    setAttrIfChanged(el, 'data-bg-url', url);
    setAttrIfChanged(el, 'data-bg-fade', null);
    setAttrIfChanged(el, 'data-bg-state', 'loaded');
    return;
  }
  if (el.getAttribute('data-bg-url') === url && el.getAttribute('data-bg-state') === 'loading') return;
  const started = nowMs();
  setAttrIfChanged(el, 'data-bg-url', url);
  setAttrIfChanged(el, 'data-bg-state', 'loading');
  setAttrIfChanged(el, 'data-bg-fade', '1');
  if (typeof ImageCtor !== 'function') return;
  const probe = new ImageCtor();
  const settle = loaded => {
    if (loaded) {
      loadedBgUrls.add(url);
      markImageWarm(url, probe);
    }
    if (!el.isConnected || el.getAttribute('data-bg-url') !== url) return;
    if (loaded && (nowMs() - started) < FAST_CACHE_MS) {
      setAttrIfChanged(el, 'data-bg-fade', null);
    }
    setAttrIfChanged(el, 'data-bg-state', loaded ? 'loaded' : 'error');
  };
  probe.onload = () => settle(true);
  probe.onerror = () => settle(false);
  probe.src = url;
  if (probe.complete && probe.naturalWidth > 0) settle(true);
}

export function scanSkeletonTargets(root, ImageCtor = globalThis.Image) {
  if (!root) return;
  if (root.tagName === 'IMG') trackImageElement(root);
  if (root.matches?.(BG_SELECTOR)) trackBackgroundElement(root, ImageCtor);
  if (typeof root.querySelectorAll !== 'function') return;
  for (const img of root.querySelectorAll('img')) trackImageElement(img);
  for (const bg of root.querySelectorAll(BG_SELECTOR)) trackBackgroundElement(bg, ImageCtor);
}

export function initImageSkeletons(doc = globalThis.document) {
  if (!doc || !doc.documentElement || initializedDocs.has(doc)) return null;
  initializedDocs.add(doc);

  doc.addEventListener('load', event => {
    const target = event.target;
    if (target?.tagName === 'IMG') finishImage(target, 'loaded');
  }, true);

  doc.addEventListener('error', event => {
    const target = event.target;
    if (target?.tagName === 'IMG') finishImage(target, 'error');
  }, true);

  const pendingNodes = new Set();
  let frame = 0;

  function flush() {
    frame = 0;
    const batch = [...pendingNodes];
    pendingNodes.clear();
    for (const node of batch) {
      if (node.isConnected) scanSkeletonTargets(node);
    }
  }

  function schedule(node) {
    if (!node || node.nodeType !== 1) return;
    pendingNodes.add(node);
    if (!frame) {
      const raf = globalThis.requestAnimationFrame || (fn => setTimeout(fn, 0));
      frame = raf(flush);
    }
  }

  function boot() {
    scanSkeletonTargets(doc.body || doc.documentElement);
    if (typeof globalThis.MutationObserver !== 'function' || !doc.body) return;
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'childList') {
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.tagName === 'IMG') trackImageElement(node);
            else if (node.matches?.(BG_SELECTOR)) trackBackgroundElement(node);
            if (node.childElementCount > 0) schedule(node);
          }
        } else if (record.type === 'attributes') {
          const target = record.target;
          if (record.attributeName === 'src' && target.tagName === 'IMG') {
            trackImageElement(target);
          } else if (
            record.attributeName === 'style' &&
            (target.classList?.contains('play-desk') || target.classList?.contains('cat-nest-stage') || target.classList?.contains('guild-stage')) &&
            target.matches?.(BG_SELECTOR)
          ) {
            trackBackgroundElement(target);
          }
        }
      }
    });
    observer.observe(doc.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['src', 'style'],
    });
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();
  return true;
}

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}

export function replySkeletonMarkup(label = '장면을 써 내려가는 중…') {
  return `<div id="stage-reply-skeleton" class="stage-reply-skeleton" role="status" aria-live="polite" data-reply-skeleton>
    <div class="stage-reply-skeleton-head dossier-mono">
      <span class="stage-reply-skeleton-dot" aria-hidden="true"></span>
      <span data-reply-skeleton-label>${escapeText(label)}</span>
    </div>
    <div class="stage-reply-skeleton-para" aria-hidden="true">
      <span class="sk-block stage-reply-skeleton-line w-94"></span>
      <span class="sk-block stage-reply-skeleton-line"></span>
      <span class="sk-block stage-reply-skeleton-line w-86"></span>
      <span class="sk-block stage-reply-skeleton-line w-56"></span>
    </div>
    <div class="stage-reply-skeleton-quote" aria-hidden="true">
      <span class="sk-block stage-reply-skeleton-speaker"></span>
      <span class="sk-block stage-reply-skeleton-line w-86"></span>
      <span class="sk-block stage-reply-skeleton-line w-72"></span>
    </div>
  </div>`;
}

export function openingSkeletonMarkup() {
  return `<div class="create-opening-skeleton" role="status" aria-live="polite" data-opening-skeleton>
    <div class="stage-reply-skeleton-head dossier-mono">
      <span class="stage-reply-skeleton-dot" aria-hidden="true"></span>
      <span>첫 장면을 준비하는 중…</span>
    </div>
    <div class="stage-reply-skeleton-para" aria-hidden="true">
      <span class="sk-block stage-reply-skeleton-line w-94"></span>
      <span class="sk-block stage-reply-skeleton-line"></span>
      <span class="sk-block stage-reply-skeleton-line w-86"></span>
      <span class="sk-block stage-reply-skeleton-line w-72"></span>
    </div>
  </div>`;
}

if (typeof document !== 'undefined') {
  initImageSkeletons(document);
}
