// 뒤뜰·안채·길드 552×336 라이브 디오라마 공용 DOM 연출 헬퍼.
// 시트 규격 판별 캐시(loadSheetInfo), 머리 위 말풍선(popSayBubble), 하트 파티클(popHeartFx).
import {layoutForSize} from './yard-people-core.js';

const CHAR_BASE = new URL('../assets/yard/character/', import.meta.url).href;
export const WALKER_HEART_URL = CHAR_BASE + 'heart.png';
const SAY_MS = 2800;

const sheetCache = new Map();

export function loadSheetInfo(win, url, config, {defaultLayout = null, detectPose = false} = {}) {
  let info = sheetCache.get(url);
  if (info) return info;
  info = {ready: false, ok: false, layout: defaultLayout, hasPose: false};
  sheetCache.set(url, info);
  if (sheetCache.size > 128) sheetCache.delete(sheetCache.keys().next().value);
  const ImageCtor = win?.Image || globalThis.Image;
  if (!ImageCtor) return info;
  const img = new ImageCtor();
  img.onload = () => {
    const key = layoutForSize(config?.layouts, img.naturalWidth, img.naturalHeight);
    info.ok = Boolean(key);
    if (key) info.layout = key;
    const layout = info.ok ? config?.layouts?.[key] : null;
    if (detectPose && layout?.animations?.pose) {
      const w = layout.cell * layout.columns;
      try {
        const canvas = win.document.createElement('canvas');
        canvas.width = w;
        canvas.height = layout.cell;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, (layout.rows - 1) * layout.cell, w, layout.cell, 0, 0, w, layout.cell);
        const data = ctx.getImageData(0, 0, w, layout.cell).data;
        for (let i = 3; i < data.length; i += 4) if (data[i]) { info.hasPose = true; break; }
      } catch { info.hasPose = false; }
    }
    info.ready = true;
  };
  img.onerror = () => { info.ready = true; info.ok = false; };
  img.src = url;
  return info;
}

export function popSayBubble(doc, stage, text, {x, top, className = 'gate-bubble wd-say', duration = SAY_MS} = {}) {
  if (!text || !stage?.isConnected) return;
  const el = doc.createElement('span');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  el.textContent = text;
  el.style.left = Math.max(76, Math.min(476, Math.round(x))) + 'px';
  el.style.top = Math.round(top) + 'px';
  stage.append(el);
  setTimeout(() => el.remove(), duration);
}

export function popHeartFx(doc, stage, x, y, heartUrl = WALKER_HEART_URL) {
  if (!stage?.isConnected) return;
  const heart = doc.createElement('span');
  heart.className = 'yard-pet-heart';
  heart.setAttribute('aria-hidden', 'true');
  heart.style.cssText = `position:absolute;left:${Math.round(x - 8)}px;top:${Math.round(y - 16)}px;width:16px;height:16px;z-index:999;`
    + `pointer-events:none;image-rendering:pixelated;background:url("${heartUrl}") 0 0/16px 16px no-repeat`;
  stage.append(heart);
  const done = () => heart.remove();
  const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduced && typeof heart.animate === 'function') {
    const run = heart.animate(
      [{transform: 'translateY(0)', opacity: 1}, {transform: 'translateY(-8px)', opacity: 1, offset: 0.75}, {transform: 'translateY(-12px)', opacity: 0}],
      {duration: 1500, easing: 'steps(12,end)', fill: 'forwards'},
    );
    run.onfinish = done;
  }
  setTimeout(done, 1700);
}
