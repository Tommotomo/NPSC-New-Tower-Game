// Static game adapter for zero-gutter hover/drag overlay scrollbars.
// Native elements own scrolling; only the faint overlay thumb lives here.
// The current scene prose (.stage-prose) is intentionally excluded so it keeps a crisp visible scrollbar.
const root = document.documentElement;
const documentScroller = document.scrollingElement;
const scrollable = /^(auto|scroll|overlay)$/;
// map.css의 --hide-map-scrollbars:1 과 같은 범위.
const HIDE_MAP_SCROLLBARS = '.floor-map,.preview-map,.pathway-panel,#map-dialog[data-panel="map"]';
const DEFERRED_ROWS = '.sb-rel-row,.sb-quest-done,.journal-exchange,.vx-records>li';
// Item buttons contain artwork and labels, never independent scroll regions.
const SCROLL_LEAVES = DEFERRED_ROWS + ',.kit-shop-tile,.kit-bag-slot,.sb-bag-slot';
const clips = /^(hidden|clip|auto|scroll|overlay)$/;
const layer = document.createElement('div');
layer.className = 'floating-scroll-layer';
const surfaces = new Map();
const watched = new Set();
const activeScrollTimers = new WeakMap();
let serial = 0, frame = 0, scanNeeded = true, idleScan = 0, lastScope = null;
// 바뀐 곳만 다시 살핀다. 창 하나를 그릴 때마다 문서 전체(요소 2,500개 남짓)를 훑으면
// 수첩·창을 열 때마다 데스크톱에서도 30~70ms가 더 들었다.
const dirtyRoots = new Set();
let pointerX = -1, pointerY = -1, pointerTarget = null, geometryNeeded = true;

function schedule(scan = false, geometry = true) {
  if (geometry) geometryNeeded = true;
  if (scan === true) scanNeeded = true;
  else if (scan) for (const el of scan) dirtyRoots.add(el);
  if (!frame) frame = requestAnimationFrame(paint);
}

// 부분 검사는 선택자(:has 등)로 먼 조상의 스크롤이 바뀌는 경우를 놓칠 수 있다.
// 화면이 한가할 때 전체를 한 번 더 훑어 맞춘다.
function scheduleIdleScan() {
  if (idleScan) return;
  const idle = window.requestIdleCallback || (fn => setTimeout(fn, 600));
  idleScan = idle(() => { idleScan = 0; schedule(true); }, {timeout: 2500});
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
      if (el.matches(SCROLL_LEAVES)) return NodeFilter.FILTER_REJECT;
      if (el.getClientRects().length) return NodeFilter.FILTER_ACCEPT;
      return getComputedStyle(el).display === 'contents' ? NodeFilter.FILTER_SKIP : NodeFilter.FILTER_REJECT;
    },
  });
  for (let el = walker.nextNode(); el; el = walker.nextNode()) found.push(el);
  return found;
}

function modalScope() {
  return document.activeElement?.closest('dialog:modal') ||
    Array.from(document.querySelectorAll('dialog:modal')).at(-1) || document.body;
}

// 바뀐 요소들 가운데 서로 겹치지 않는 가장 바깥 것만 남긴다.
function outermost(nodes, scope) {
  const candidates = new Set([...nodes].filter(el => el.isConnected && scope.contains(el) && !layer.contains(el) && !el.closest(SCROLL_LEAVES)));
  return [...candidates].filter(el => {
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      if (candidates.has(parent)) return false;
      if (parent === scope) break;
    }
    return true;
  });
}

function forget(el) {
  for (const bar of surfaces.get(el).bars.values()) bar.track.remove();
  surfaces.delete(el);
}

function discoverChanged(scope) {
  const roots = outermost(dirtyRoots, scope);
  dirtyRoots.clear();
  for (const el of [...surfaces.keys()]) {
    if (el !== documentScroller && (!el.isConnected || !scope.contains(el))) forget(el);
  }
  for (const rootEl of roots) {
    const inside = new Set();
    // 상자가 없는(숨은) 갈래는 통째로 건너뛴다. 그 안의 막대는 아래에서 지운다.
    const boxed = rootEl.getClientRects().length || getComputedStyle(rootEl).display === 'contents';
    const candidates = boxed ? [rootEl, ...boxedElements(rootEl)] : [];
    for (const el of candidates) if (consider(el)) inside.add(el);
    for (const el of [...surfaces.keys()]) {
      if (el !== documentScroller && rootEl.contains(el) && !inside.has(el)) forget(el);
    }
  }
  scheduleIdleScan();
}

function consider(el, sizes = null) {
  if (!(el instanceof HTMLElement) || layer.contains(el)) return false;
  // Current scene roleplay view keeps its native thin visible scrollbar.
  // 리뉴얼(D-3)에서는 장면 글도 자리를 차지하지 않는 떠 있는 막대를 쓴다.
  if (el.matches('.stage-prose') && root.dataset.visualTheme !== 'd3') return false;
  const css = getComputedStyle(el);
  const isRoot = el === documentScroller;
  const x = scrollable.test(css.overflowX) || (isRoot && css.overflowX === 'visible');
  const y = scrollable.test(css.overflowY) || (isRoot && css.overflowY === 'visible');
  if (!x && !y) return false;
  // 지도는 제 막대 없이 끌어서 움직인다. 사용자 정의 속성(--hide-map-scrollbars)을 모든 요소에서
  // 읽으면 화면이 바뀔 때마다 수백 ms가 걸려서, 스크롤되는 요소만 선택자로 확인한다.
  if (el.closest(HIDE_MAP_SCROLLBARS)) return false;
  const surface = surfaces.get(el) ?? {el, bars: new Map(), scrolling: false};
  surface.x = x;
  surface.y = y;
  surfaces.set(el, surface);
  const watch = sizes || new Set();
  watch.add(el);
  for (const child of el.children) if (child !== layer) watch.add(child);
  if (!sizes) for (const node of watch) if (!watched.has(node)) { resize.observe(node); watched.add(node); }
  return true;
}

function discover() {
  const scope = modalScope();
  lastScope = scope;
  dirtyRoots.clear();
  if (layer.parentElement !== scope) scope.append(layer);
  const remaining = new Set(surfaces.keys());
  const sizes = new Set([root, document.body]);
  const candidates = [scope, ...boxedElements(scope)];
  if (scope === document.body) candidates.unshift(documentScroller);
  for (const el of candidates) {
    if (consider(el, sizes)) remaining.delete(el);
  }
  for (const el of remaining) forget(el);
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

// 읽기와 쓰기를 나눈다. 막대 하나를 그리고(쓰기) 다음 막대의 위치를 재면(읽기) 그때마다
// 문서 전체 스타일을 다시 계산해서, 막대가 여럿인 수첩·창에서는 한 프레임에 100ms 넘게 걸렸다.
function measure(surface, axis, screen) {
  const {el, bars} = surface, vertical = axis === 'y';
  const page = vertical ? el.clientHeight : el.clientWidth;
  const total = vertical ? el.scrollHeight : el.scrollWidth;
  if (!surface[axis] || page === 0 || total - page <= 1) return {surface, axis, remove: true};
  const bar = bars.get(axis);
  const {box, clip} = bounds(el, screen);
  const left = vertical ? box.right - 10 : Math.max(box.left, clip.left) + 4;
  const top = vertical ? Math.max(box.top, clip.top) + 4 : box.bottom - 10;
  const end = vertical ? Math.min(box.bottom, clip.bottom) : Math.min(box.right, clip.right);
  const length = end - (vertical ? top : left) - 4;
  const dragging = Boolean(bar?.track.classList.contains('is-dragging'));
  let visible = length >= 20 && (vertical ? left >= clip.left && left + 9 <= clip.right : top >= clip.top && top + 9 <= clip.bottom);
  if (visible && !dragging) {
    const x = left + (vertical ? 4 : length / 2), y = top + (vertical ? length / 2 : 4);
    const hit = document.elementFromPoint(x, y);
    visible = hit != null && (el.contains(hit) || hit === el);
  }
  if (!visible) return {surface, axis, visible: false};
  const hovered = isPointerInside(box, clip) && pointerWithin(surface, bar);
  const now = vertical ? el.scrollTop : el.scrollLeft;
  return {
    surface, axis, visible: true, left, top, length, box, clip,
    revealed: hovered || surface.scrolling || dragging,
    fraction: Math.max(0, Math.min(1, now / (total - page))),
    size: Math.min(length, Math.max(20, length * page / total)),
  };
}

function pointerWithin(surface, bar) {
  return Boolean(pointerTarget && (surface.el.contains(pointerTarget) || bar?.track.contains(pointerTarget)));
}

// A pointer move changes the reveal state, not any scrollbar dimensions.
// Keep the measured geometry until scrolling, layout, or content invalidates it.
function revealMeasured() {
  for (const surface of surfaces.values()) for (const [axis, bar] of surface.bars) {
    const plan = surface.plans?.get(axis);
    if (!plan?.visible) continue;
    const hovered = isPointerInside(plan.box, plan.clip) && pointerWithin(surface, bar);
    bar.track.classList.toggle('is-revealed', hovered || surface.scrolling || bar.track.classList.contains('is-dragging'));
  }
}

function draw(plan) {
  const {surface, axis} = plan, {el, bars} = surface, vertical = axis === 'y';
  let bar = bars.get(axis);
  (surface.plans ??= new Map()).set(axis, plan);
  if (plan.remove) {
    if (bar) { bar.track.remove(); bars.delete(axis); }
    return;
  }
  if (!bar) { bar = makeBar(el, axis); bars.set(axis, bar); }
  const {track, thumb} = bar;
  if (track.hidden !== !plan.visible) track.hidden = !plan.visible;
  if (!plan.visible) return;
  const {left, top, length, size, fraction} = plan;
  track.classList.toggle('is-revealed', plan.revealed);
  track.style.left = left + 'px';
  track.style.top = top + 'px';
  track.style.width = (vertical ? 9 : length) + 'px';
  track.style.height = (vertical ? length : 9) + 'px';
  thumb.style[vertical ? 'height' : 'width'] = size + 'px';
  thumb.style.transform = (vertical ? 'translateY(' : 'translateX(') + fraction * (length - size) + 'px)';
  const value = String(Math.round(fraction * 100));
  if (track.getAttribute('aria-valuenow') !== value) track.setAttribute('aria-valuenow', value);
}

function paint() {
  frame = 0;
  if (!geometryNeeded && !scanNeeded && !dirtyRoots.size) {
    revealMeasured();
    return;
  }
  geometryNeeded = false;
  // 모달이 열리거나 닫혀 막대 층이 옮겨 가야 하면 전체를 다시 훑는다.
  if (!scanNeeded && dirtyRoots.size && modalScope() !== lastScope) scanNeeded = true;
  if (scanNeeded) { scanNeeded = false; discover(); }
  else if (dirtyRoots.size) discoverChanged(lastScope);
  layer.classList.add('is-measuring');
  const screen = viewport();
  const plans = [];
  for (const s of surfaces.values()) plans.push(measure(s, 'y', screen), measure(s, 'x', screen));
  layer.classList.remove('is-measuring');
  for (const plan of plans) draw(plan);
}

function pulseScrollReveal(target) {
  const el = target === document ? documentScroller : target;
  const surface = surfaces.get(el);
  if (!surface) return;
  surface.scrolling = true;
  clearTimeout(activeScrollTimers.get(el));
  activeScrollTimers.set(el, setTimeout(() => {
    surface.scrolling = false;
    schedule(false, false);
  }, 850));
}

const resize = new ResizeObserver(() => schedule());
const observer = new MutationObserver(records => {
  // 고정 크기로 잘라 그리는 배경 하늘(.d3-sky)·목장·길드·고양이·탭 슬라이더의
  // 프레임 단위 style 변화는 스크롤 범위를 바꾸지 않는다. 이를 그대로 관찰하면
  // 매 프레임(초당 30회)마다 전체 스크롤 영역의 치수를 다시 읽게 된다.
  const animatedFrame = r => {
    if (r.type !== 'attributes' || r.attributeName !== 'style') return false;
    const t = r.target;
    if (t.closest?.('.d3-sky') || t.closest?.('.page-cat-layer') || t.closest?.('.guild-stage')) return true;
    if (t.matches?.('.cb-tab-slider') && t.closest?.('.cb-tabs')) return true;
    if (t.matches?.('.cat-sprite,.gate-npc,.yard-actor') && t.closest?.('.cat-nest-stage')) return true;
    const actor = t.closest?.('.ranch-pasture-stage > .ranch-actor[data-ranch-actor]');
    return Boolean(actor && (t === actor || t.matches('.ranch-sprite,.ranch-tack')));
  };
  const inTooltip = node => {
    const el = node?.nodeType === 1 ? node : node?.parentElement;
    return Boolean(el && (el.id === 'npsc-custom-tooltip' || el.closest?.('.npsc-tooltip')));
  };
  const tooltipOnlyChildList = r => {
    if (r.type !== 'childList') return false;
    const nodes = [...r.addedNodes, ...r.removedNodes];
    return nodes.length > 0 && nodes.every(n => inTooltip(n));
  };
  // 막대 층·툴팁 자신의 변화와, 같은 값으로 다시 쓴 속성(변화 없음)은 무시한다.
  const external = records.filter(r => !layer.contains(r.target) && !inTooltip(r.target) && !tooltipOnlyChildList(r) && !animatedFrame(r) &&
    (r.type !== 'attributes' || r.oldValue !== r.target.getAttribute(r.attributeName)));
  if (!external.length) return;
  const changed = [];
  for (const r of external) {
    if (r.type === 'attributes') {
      if (r.attributeName !== 'style' || !r.target.hasAttribute('data-number-range-for')) changed.push(r.target);
    } else if (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === Node.ELEMENT_NODE && !inTooltip(n))) {
      changed.push(r.target);
    }
  }
  schedule(changed.length ? changed : false);
});
const isTouchPrimary = Boolean(window.matchMedia?.('(pointer: coarse) and (hover: none)')?.matches);
if (!isTouchPrimary) {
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
    pointerTarget = e.target;
    schedule(false, false);
  }, {passive: true});
  document.addEventListener('pointerleave', () => {
    pointerX = -1;
    pointerY = -1;
    pointerTarget = null;
    schedule(false, false);
  }, {passive: true});
  document.addEventListener('input', () => schedule(), true);
  document.fonts?.addEventListener('loadingdone', () => schedule());
  window.addEventListener('resize', () => schedule(true));
  window.addEventListener('pageshow', () => schedule(true));
  window.visualViewport?.addEventListener('resize', () => schedule(true));
  window.visualViewport?.addEventListener('scroll', () => schedule());
  schedule(true);
}
