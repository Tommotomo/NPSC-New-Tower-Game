// Static game adapter for zero-gutter hover/drag overlay scrollbars.
// Native elements own scrolling; only the faint overlay thumb lives here.
// The current scene prose (.stage-prose) is intentionally excluded so it keeps a crisp visible scrollbar.
const root = document.documentElement;
const documentScroller = document.scrollingElement;
const scrollable = /^(auto|scroll|overlay)$/;
// map.css의 --hide-map-scrollbars:1 과 같은 범위.
const HIDE_MAP_SCROLLBARS = '.floor-map,.preview-map,.pathway-panel,#map-dialog[data-panel="map"]';
const DEFERRED_ROWS = '.sb-rel-row,.sb-quest-done,.journal-exchange,.vx-records>li';
const clips = /^(hidden|clip|auto|scroll|overlay)$/;
const layer = document.createElement('div');
layer.className = 'floating-scroll-layer';
const surfaces = new Map();
const watched = new Set();
const activeScrollTimers = new WeakMap();
let serial = 0, frame = 0, scanNeeded = true;
let pointerX = -1, pointerY = -1;

function schedule(scan = false) {
  scanNeeded ||= scan;
  if (!frame) frame = requestAnimationFrame(paint);
}

function viewport() {
  const visual = window.visualViewport;
  const left = visual?.offsetLeft ?? 0;
  const top = visual?.offsetTop ?? 0;
  return {
    left,
    top,
    right: left + (visual?.width ?? root.clientWidth),
    bottom: top + (visual?.height ?? root.clientHeight),
  };
}

// 그려지는 요소만 고른다. 숨은 갈피(display:none) 안쪽 요소는 계산 스타일이 미리 없어서
// 하나하나 읽을 때마다 새로 계산하느라 수첩을 열 때 150ms 넘게 걸렸다. 상자가 없는 요소는
// 그 아래를 통째로 건너뛰고, display:contents 만 안쪽을 계속 본다.
function boxedElements(scope) {
  const found = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_ELEMENT, {
    acceptNode(el) {
      if (el === layer) return NodeFilter.FILTER_REJECT;
      // 화면에 들어올 때 그리는 긴 목록의 줄(content-visibility:auto)은 안쪽을 보지 않는다.
      // 들여다보면 화면 밖 줄까지 배치를 강제해서 미뤄 둔 의미가 없어진다. 이 줄들 안에는 스크롤 영역이 없다.
      if (el.matches(DEFERRED_ROWS)) return NodeFilter.FILTER_REJECT;
      if (el.getClientRects().length) return NodeFilter.FILTER_ACCEPT;
      return getComputedStyle(el).display === 'contents' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT;
    },
  });
  for (let el = walker.nextNode(); el; el = walker.nextNode()) found.push(el);
  return found;
}

function discover() {
  const scope = document.activeElement?.closest('dialog:modal') ||
    Array.from(document.querySelectorAll('dialog:modal')).at(-1) || document.body;
  if (layer.parentElement !== scope) scope.append(layer);
  const remaining = new Set(surfaces.keys());
  const sizes = new Set([root, document.body]);
  const candidates = [scope, ...boxedElements(scope)];
  if (scope === document.body) candidates.unshift(documentScroller);
  for (const el of candidates) {
    if (!(el instanceof HTMLElement) || layer.contains(el)) continue;
    // Current scene roleplay view keeps its native thin visible scrollbar.
    // 리뉴얼(D-3)에서는 장면 글도 자리를 차지하지 않는 떠 있는 막대를 쓴다.
    if (el.matches('.stage-prose') && root.dataset.visualTheme !== 'd3') continue;
    const css = getComputedStyle(el);
    const isRoot = el === documentScroller;
    const x = scrollable.test(css.overflowX) || (isRoot && css.overflowX === 'visible');
    const y = scrollable.test(css.overflowY) || (isRoot && css.overflowY === 'visible');
    if (!x && !y) continue;
    // 지도는 제 막대 없이 끌어서 움직인다. 사용자 정의 속성(--hide-map-scrollbars)을 모든 요소에서
    // 읽으면 화면이 바뀔 때마다 수백 ms가 걸려서, 스크롤되는 요소만 선택자로 확인한다.
    if (el.closest(HIDE_MAP_SCROLLBARS)) continue;
    const surface = surfaces.get(el) ?? {el, bars: new Map(), scrolling: false};
    surface.x = x;
    surface.y = y;
    surfaces.set(el, surface);
    remaining.delete(el);
    sizes.add(el);
    for (const child of el.children) if (child !== layer) sizes.add(child);
  }
  for (const el of remaining) {
    for (const bar of surfaces.get(el).bars.values()) bar.track.remove();
    surfaces.delete(el);
  }
  for (const el of watched) if (!sizes.has(el)) { resize.unobserve(el); watched.delete(el); }
  for (const el of sizes) if (!watched.has(el)) { resize.observe(el); watched.add(el); }
}

function bounds(el, screen) {
  if (el === documentScroller) return {box: screen, clip: screen};
  const rect = el.getBoundingClientRect();
  const left = rect.left + el.clientLeft, top = rect.top + el.clientTop;
  const box = {left, top, right: left + el.clientWidth, bottom: top + el.clientHeight};
  const clip = {...screen};
  for (let p = el.parentElement; p && p !== documentScroller; p = p.parentElement) {
    const css = getComputedStyle(p);
    // display:contents 상자는 그려지지 않으므로 잘라 내는 영역도 없다.
    if (css.display === 'contents') continue;
    const pRect = p.getBoundingClientRect();
    if (clips.test(css.overflowX)) {
      clip.left = Math.max(clip.left, pRect.left + p.clientLeft);
      clip.right = Math.min(clip.right, pRect.left + p.clientLeft + p.clientWidth);
    }
    if (clips.test(css.overflowY)) {
      clip.top = Math.max(clip.top, pRect.top + p.clientTop);
      clip.bottom = Math.min(clip.bottom, pRect.top + p.clientTop + p.clientHeight);
    }
    if (p.matches('dialog:modal')) break;
  }
  return {box, clip};
}

function makeBar(el, axis) {
  const vertical = axis === 'y';
  const track = document.createElement('div'), thumb = document.createElement('div');
  track.className = 'floating-scroll-track is-' + axis;
  // 양피지(장면 글) 위 막대는 어두운 손잡이로 그린다.
  if (el.matches?.('.stage-prose')) track.classList.add('is-on-paper');
  thumb.className = 'floating-scroll-thumb';
  track.append(thumb);
  track.tabIndex = 0;
  if (!el.id) el.id = 'game-scroll-region-' + ++serial;
  track.setAttribute('role', 'scrollbar');
  track.setAttribute('aria-controls', el.id);
  track.setAttribute('aria-label', vertical ? '세로 스크롤' : '가로 스크롤');
  track.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
  track.setAttribute('aria-valuemin', '0');
  track.setAttribute('aria-valuemax', '100');
  layer.append(track);
  const position = () => vertical ? el.scrollTop : el.scrollLeft;
  const extent = () => vertical ? el.scrollHeight - el.clientHeight : el.scrollWidth - el.clientWidth;
  const page = () => vertical ? el.clientHeight : el.clientWidth;
  const point = e => vertical ? e.clientY : e.clientX;
  const set = value => {
    const next = Math.max(0, Math.min(extent(), value));
    if (vertical) el.scrollTop = next; else el.scrollLeft = next;
    schedule();
  };
  let grip = 0;
  const drag = e => {
    const rect = track.getBoundingClientRect();
    const travel = vertical ? rect.height - thumb.offsetHeight : rect.width - thumb.offsetWidth;
    if (travel > 0) set((point(e) - (vertical ? rect.top : rect.left) - grip) * extent() / travel);
  };
  track.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    track.classList.add('is-dragging');
    const rect = thumb.getBoundingClientRect();
    grip = e.target === thumb ? point(e) - (vertical ? rect.top : rect.left) : (vertical ? rect.height : rect.width) / 2;
    drag(e);
  });
  track.addEventListener('pointermove', e => { if (track.hasPointerCapture(e.pointerId)) drag(e); });
  track.addEventListener('lostpointercapture', () => track.classList.remove('is-dragging'));
  track.addEventListener('wheel', e => {
    if (e.ctrlKey) return;
    const delta = vertical ? e.deltaY : (e.deltaX || e.deltaY);
    if (!delta) return;
    const before = position();
    set(before + delta * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? page() : 1));
    if (position() !== before) e.preventDefault();
  }, {passive: false});
  track.addEventListener('keydown', e => {
    const pos = position();
    const values = {
      Home: 0, End: extent(), PageDown: pos + page(), PageUp: pos - page(),
      [vertical ? 'ArrowDown' : 'ArrowRight']: pos + 40, [vertical ? 'ArrowUp' : 'ArrowLeft']: pos - 40,
    };
    if (Object.hasOwn(values, e.key)) { e.preventDefault(); set(values[e.key]); }
  });
  return {track, thumb};
}

function isPointerInside(box, clip) {
  if (pointerX < 0 || pointerY < 0) return false;
  const left = Math.max(box.left, clip.left);
  const right = Math.min(box.right, clip.right);
  const top = Math.max(box.top, clip.top);
  const bottom = Math.min(box.bottom, clip.bottom);
  return pointerX >= left && pointerX <= right && pointerY >= top && pointerY <= bottom;
}

function draw(surface, axis, screen) {
  const {el, bars} = surface, vertical = axis === 'y';
  const page = vertical ? el.clientHeight : el.clientWidth;
  const total = vertical ? el.scrollHeight : el.scrollWidth;
  let bar = bars.get(axis);
  if (!surface[axis] || page === 0 || total - page <= 1) {
    if (bar) { bar.track.remove(); bars.delete(axis); }
    return;
  }
  if (!bar) { bar = makeBar(el, axis); bars.set(axis, bar); }
  const {track, thumb} = bar;
  const {box, clip} = bounds(el, screen);
  const left = vertical ? box.right - 10 : Math.max(box.left, clip.left) + 4;
  const top = vertical ? Math.max(box.top, clip.top) + 4 : box.bottom - 10;
  const end = vertical ? Math.min(box.bottom, clip.bottom) : Math.min(box.right, clip.right);
  const length = end - (vertical ? top : left) - 4;
  let visible = length >= 20 && (vertical ? left >= clip.left && left + 9 <= clip.right : top >= clip.top && top + 9 <= clip.bottom);
  if (visible && !track.classList.contains('is-dragging')) {
    const x = left + (vertical ? 4 : length / 2), y = top + (vertical ? length / 2 : 4);
    const hit = document.elementFromPoint(x, y);
    visible = hit != null && (el.contains(hit) || hit === el);
  }
  track.hidden = !visible;
  if (!visible) return;
  const hovered = isPointerInside(box, clip) && (el.matches(':hover') || track.matches(':hover'));
  const revealed = hovered || surface.scrolling || track.classList.contains('is-dragging');
  track.classList.toggle('is-revealed', revealed);
  const now = vertical ? el.scrollTop : el.scrollLeft;
  const fraction = Math.max(0, Math.min(1, now / (total - page)));
  const size = Math.min(length, Math.max(20, length * page / total));
  track.style.left = left + 'px';
  track.style.top = top + 'px';
  track.style.width = (vertical ? 9 : length) + 'px';
  track.style.height = (vertical ? length : 9) + 'px';
  thumb.style[vertical ? 'height' : 'width'] = size + 'px';
  thumb.style.transform = (vertical ? 'translateY(' : 'translateX(') + fraction * (length - size) + 'px)';
  track.setAttribute('aria-valuenow', String(Math.round(fraction * 100)));
}

function paint() {
  frame = 0;
  if (scanNeeded) { scanNeeded = false; discover(); }
  layer.classList.add('is-measuring');
  const screen = viewport();
  for (const s of surfaces.values()) { draw(s, 'y', screen); draw(s, 'x', screen); }
  layer.classList.remove('is-measuring');
}

function pulseScrollReveal(target) {
  const el = target === document ? documentScroller : target;
  const surface = surfaces.get(el);
  if (!surface) return;
  surface.scrolling = true;
  clearTimeout(activeScrollTimers.get(el));
  activeScrollTimers.set(el, setTimeout(() => {
    surface.scrolling = false;
    schedule();
  }, 850));
}

const resize = new ResizeObserver(() => schedule());
const observer = new MutationObserver(records => {
  // 막대 층 자신의 변화와, 같은 값으로 다시 쓴 속성(변화 없음)은 무시한다.
  const external = records.filter(r => !layer.contains(r.target) &&
    (r.type !== 'attributes' || r.oldValue !== r.target.getAttribute(r.attributeName)));
  if (!external.length) return;
  const structural = external.some(r => {
    if (r.type === 'attributes') return r.attributeName !== 'style' || !r.target.hasAttribute('data-number-range-for');
    return r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === Node.ELEMENT_NODE);
  });
  schedule(structural);
});
root.classList.add('scene-floating-scrollbars');
observer.observe(document.body, {
  subtree: true,
  childList: true,
  characterData: true,
  attributes: true,
  attributeOldValue: true,
  attributeFilter: ['class', 'style', 'hidden', 'open', 'aria-expanded', 'data-panel', 'data-theme', 'data-folded'],
});
document.addEventListener('scroll', e => { pulseScrollReveal(e.target); schedule(); }, {capture: true, passive: true});
document.addEventListener('pointermove', e => {
  pointerX = e.clientX;
  pointerY = e.clientY;
  schedule();
}, {passive: true});
document.addEventListener('pointerleave', () => {
  pointerX = -1;
  pointerY = -1;
  schedule();
}, {passive: true});
document.addEventListener('input', () => schedule(), true);
document.fonts?.addEventListener('loadingdone', () => schedule());
window.addEventListener('resize', () => schedule(true));
window.addEventListener('pageshow', () => schedule(true));
window.visualViewport?.addEventListener('resize', () => schedule(true));
window.visualViewport?.addEventListener('scroll', () => schedule());
schedule(true);
