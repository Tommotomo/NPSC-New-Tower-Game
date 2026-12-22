// 사소한 UX · 미세 인터랙션 컨트롤러 (ux-polish.js)
// 1) 장면 읽기 영역 「↓ 최신 장면으로」 플로팅 버튼
// 2) 편지 봉인 개봉 / 간직하기 별표 팝
// 3) 등반자 수첩 탭 슬라이딩 인디케이터 & 창 닫힘 고스트 전환
// 4) 단축키 입력 시각 피드백 & 장비·아이템 슬롯 광택(Sheen)
// 5) 편지 글자 수 임계점 호흡 & 행동 전송 안착 모션

const JUMP_THRESHOLD_PX = 120;
const NEAR_RATIO = 0.85;
const CRITICAL_RATIO = 0.95;

export function prefersReducedMotion(win = globalThis.window) {
  try {
    return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
  } catch {
    return false;
  }
}

/* ── 1. 장면 읽기 영역 「↓ 최신 장면으로」 플로팅 버튼 ── */
export function computeJumpState({scrollHeight = 0, scrollTop = 0, clientHeight = 0, streaming = false, grewWhileAway = false} = {}) {
  const distanceFromBottom = Math.max(0, scrollHeight - scrollTop - clientHeight);
  const visible = distanceFromBottom > JUMP_THRESHOLD_PX;
  const unread = visible && Boolean(streaming || grewWhileAway);
  return {
    visible,
    unread,
    label: unread ? (streaming ? '새 문단 읽는 중' : '새 장면 보기') : '최신 장면으로',
  };
}

function initSceneJumpButton(doc = globalThis.document) {
  if (!doc) return;
  let lastReader = null;
  let lastScrollHeight = 0;
  let grewWhileAway = false;
  let syncFrame = 0;

  function update() {
    syncFrame = 0;
    const reader = doc.getElementById('scene-reading-scroll');
    const btn = doc.querySelector('[data-scene-jump-bottom]');
    if (!reader || !btn) {
      lastReader = null;
      lastScrollHeight = 0;
      grewWhileAway = false;
      return;
    }
    if (reader !== lastReader) {
      lastReader = reader;
      lastScrollHeight = reader.scrollHeight;
      grewWhileAway = false;
    }
    const distance = Math.max(0, reader.scrollHeight - reader.scrollTop - reader.clientHeight);
    if (distance <= JUMP_THRESHOLD_PX) {
      grewWhileAway = false;
    } else if (reader.scrollHeight > lastScrollHeight + 24) {
      grewWhileAway = true;
    }
    lastScrollHeight = reader.scrollHeight;

    const streaming = Boolean(reader.querySelector('#stage-stream-preview[aria-busy="true"]'));
    const next = computeJumpState({
      scrollHeight: reader.scrollHeight,
      scrollTop: reader.scrollTop,
      clientHeight: reader.clientHeight,
      streaming,
      grewWhileAway,
    });
    if (next.visible) {
      if (btn.hidden) {
        btn.hidden = false;
        void btn.offsetWidth;
      }
      btn.classList.add('is-visible');
    } else {
      btn.classList.remove('is-visible');
      if (!btn.hidden) btn.hidden = true;
    }
    btn.classList.toggle('has-unread', next.unread);
    const labelEl = btn.querySelector('[data-scene-jump-label]');
    if (labelEl && labelEl.textContent !== next.label) labelEl.textContent = next.label;
  }

  function schedule() {
    if (!syncFrame) syncFrame = requestAnimationFrame(update);
  }

  doc.addEventListener('scroll', event => {
    if (event.target instanceof Element && event.target.id === 'scene-reading-scroll') schedule();
  }, true);

  doc.addEventListener('click', event => {
    const btn = event.target?.closest?.('[data-scene-jump-bottom]');
    if (!btn) return;
    const reader = doc.getElementById('scene-reading-scroll');
    if (!reader) return;
    grewWhileAway = false;
    const behavior = prefersReducedMotion(doc.defaultView) ? 'auto' : 'smooth';
    if (typeof reader.scrollTo === 'function') reader.scrollTo({top: reader.scrollHeight, behavior});
    else reader.scrollTop = reader.scrollHeight;
    schedule();
  });

  doc.defaultView?.addEventListener('resize', schedule, {passive: true});

  if (typeof MutationObserver === 'function') {
    const target = doc.getElementById('content') || doc.body;
    if (target) {
      new MutationObserver(records => {
        for (const record of records) {
          const el = record.target instanceof Element ? record.target : null;
          // 수첩·팝업 창 내부 변경으로 장면 스크롤 측정(scrollHeight)을 유발하지 않는다.
          if (el?.closest?.('.climber-book,.play-window')) continue;
          schedule();
          return;
        }
      }).observe(target, {childList: true, subtree: true});
    }
  }
  schedule();
}

/* ── 2. 편지 봉인 개봉 / 간직하기 별표 팝 ── */
let pendingUnfoldMailId = null;

export function markMailUnfolded(id) {
  pendingUnfoldMailId = id || null;
}

export function playMailUnsealBeat(rail, {delayMs = 220} = {}) {
  if (!rail || prefersReducedMotion(rail.ownerDocument?.defaultView)) return Promise.resolve();
  const stage = rail.querySelector('.cb-env-stage');
  if (!stage) return Promise.resolve();
  if (!stage.classList.contains('is-unsealing')) {
    stage.classList.add('is-unsealing');
  }
  return new Promise(resolve => setTimeout(resolve, delayMs));
}

export function flushMailUnfold(rail) {
  if (!pendingUnfoldMailId || !rail) return;
  const id = pendingUnfoldMailId;
  pendingUnfoldMailId = null;
  const sheet = rail.querySelector('.cb-mail-stage > .cb-sheet');
  if (!sheet) return;
  sheet.dataset.unfoldedMail = id;
  if (prefersReducedMotion(rail.ownerDocument?.defaultView)) {
    sheet.classList.remove('is-freshly-unsealed', 'is-letter-unfold');
    sheet.querySelector('.cb-unseal-ribbon')?.classList.remove('is-animating');
    return;
  }
  // aesthetic-polish.css의 .is-freshly-unsealed가 이미 1회 펼침 연출을 담당하므로
  // .is-letter-unfold를 덧씌워 애니메이션을 중단·재시작하지 않는다.
  if (sheet.classList.contains('is-freshly-unsealed')) {
    let cleaned = false;
    const cleanupSheet = () => {
      if (cleaned) return;
      cleaned = true;
      sheet.classList.remove('is-freshly-unsealed');
    };
    sheet.addEventListener?.('animationend', event => {
      if (event.target === sheet) cleanupSheet();
    }, {once: true});
    setTimeout(cleanupSheet, 420);
    const ribbon = sheet.querySelector('.cb-unseal-ribbon.is-animating');
    if (ribbon) setTimeout(() => ribbon.classList.remove('is-animating'), 560);
    return;
  }
  sheet.classList.remove('is-letter-unfold');
  void sheet.offsetWidth;
  sheet.classList.add('is-letter-unfold');
  setTimeout(() => sheet.classList.remove('is-letter-unfold'), 340);
}

export function pulseMailKeepStar(rail, id) {
  if (!rail || !id || prefersReducedMotion(rail.ownerDocument?.defaultView)) return;
  const esc = globalThis.CSS?.escape ? globalThis.CSS.escape(String(id)) : String(id).replace(/"/g, '\\"');
  const buttons = rail.querySelectorAll(`[data-act="mail-keep"][data-id="${esc}"]`);
  for (const btn of buttons) {
    btn.classList.remove('is-star-pop');
    void btn.offsetWidth;
    btn.classList.add('is-star-pop');
    setTimeout(() => btn.classList.remove('is-star-pop'), 360);
  }
}

/* ── 3. 등반자 수첩 탭 슬라이딩 인디케이터 & 창 닫힘 고스트 전환 ── */
let lastBookTabBox = null;

export function syncBookTabSlider(doc = globalThis.document, {animate = true} = {}) {
  if (!doc) return;
  const tablist = doc.querySelector('.climber-book .cb-tabs.ds-tabs');
  if (!tablist) {
    lastBookTabBox = null;
    return;
  }
  const active = tablist.querySelector('.ds-tab[aria-selected="true"]');
  if (!active) return;

  let slider = tablist.querySelector('.cb-tab-slider');
  if (!slider) {
    slider = doc.createElement('span');
    slider.className = 'cb-tab-slider';
    slider.setAttribute('data-cb-slider', '');
    slider.setAttribute('aria-hidden', 'true');
    tablist.appendChild(slider);
  }
  if (!tablist.classList.contains('has-slider')) tablist.classList.add('has-slider');

  const left = active.offsetLeft;
  const width = active.offsetWidth;
  if (width <= 0) return;

  const reduced = prefersReducedMotion(doc.defaultView);
  const moved = !lastBookTabBox || lastBookTabBox.left !== left || lastBookTabBox.width !== width;
  if (!moved && slider.classList.contains('is-ready')) return;

  if (!reduced && animate && slider.classList.contains('is-ready')) {
    // 기존 슬라이더 DOM이 그대로 유지되므로 강제 리플로우 없이 목표 위치로만 이동한다.
    slider.classList.add('is-animating');
  } else if (animate && !reduced && lastBookTabBox && moved) {
    slider.classList.remove('is-animating');
    slider.style.transform = `translateX(${lastBookTabBox.left}px)`;
    slider.style.width = `${lastBookTabBox.width}px`;
    slider.classList.add('is-ready');
    void slider.offsetWidth;
    slider.classList.add('is-animating');
  } else {
    slider.classList.remove('is-animating');
    slider.classList.add('is-ready');
  }

  slider.style.transform = `translateX(${left}px)`;
  slider.style.width = `${width}px`;
  lastBookTabBox = {left, width};
}

export function animateClosingGhost(el) {
  const doc = el?.ownerDocument;
  const win = doc?.defaultView;
  if (!el || !doc?.body || prefersReducedMotion(win)) return;
  if (doc.documentElement?.dataset?.visualTheme !== 'd3') return;
  const rect = el.getBoundingClientRect?.();
  if (!rect || rect.width <= 0 || rect.height <= 0) return;

  const ghost = el.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.removeAttribute('popover');
  ghost.removeAttribute('hidden');
  ghost.querySelectorAll?.('[id]').forEach(node => node.removeAttribute('id'));
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');
  ghost.classList.add('ux-modal-closing-ghost');
  const computed = win?.getComputedStyle?.(el);
  if (computed?.display && computed.display !== 'none') ghost.style.display = computed.display;
  ghost.style.left = `${rect.left}px`;
  ghost.style.top = `${rect.top}px`;
  ghost.style.width = `${rect.width}px`;
  ghost.style.height = `${rect.height}px`;
  ghost.style.right = 'auto';
  ghost.style.bottom = 'auto';
  doc.body.appendChild(ghost);
  setTimeout(() => ghost.remove(), 180);
}

/* ── 5. 단축키 입력 시각 피드백 & 장비·아이템 슬롯 광택(Sheen) ── */
export function flashShortcutTarget(el) {
  if (!el || prefersReducedMotion(el.ownerDocument?.defaultView)) return;
  el.classList.remove('is-kbd-hit');
  void el.offsetWidth;
  el.classList.add('is-kbd-hit');
  setTimeout(() => el.classList.remove('is-kbd-hit'), 220);
}

export function flashSlotSheen(targets) {
  const list = Array.isArray(targets) ? targets : targets ? [targets] : [];
  for (const el of list) {
    if (!el || prefersReducedMotion(el.ownerDocument?.defaultView)) continue;
    el.classList.remove('is-slot-sheen');
    void el.offsetWidth;
    el.classList.add('is-slot-sheen');
    setTimeout(() => el.classList.remove('is-slot-sheen'), 460);
  }
}

/* ── 6. 편지 글자 수 임계점 호흡 & 행동 전송 안착 모션 ── */
export function classifyMailLengthTone(len, {minBody = 1, maxBody = 3000} = {}) {
  if (len > maxBody) return 'overflow';
  if (len < minBody) return 'short';
  if (len >= Math.ceil(maxBody * CRITICAL_RATIO)) return 'critical';
  if (len >= Math.ceil(maxBody * NEAR_RATIO)) return 'near';
  return 'ok';
}

const lastOverflowState = new WeakMap();

export function applyMailLengthMood(counterEl, len, limits = {}) {
  if (!counterEl) return 'ok';
  const mood = classifyMailLengthTone(len, limits);
  const wasOverflow = lastOverflowState.get(counterEl) === true;
  const isOverflow = mood === 'overflow';
  lastOverflowState.set(counterEl, isOverflow);

  counterEl.classList.toggle('is-warn', mood === 'short' || mood === 'overflow');
  counterEl.classList.toggle('is-near', mood === 'near');
  counterEl.classList.toggle('is-critical', mood === 'critical');

  if (isOverflow && !wasOverflow && !prefersReducedMotion(counterEl.ownerDocument?.defaultView)) {
    counterEl.classList.remove('is-shake');
    void counterEl.offsetWidth;
    counterEl.classList.add('is-shake');
    setTimeout(() => counterEl.classList.remove('is-shake'), 220);
  }
  return mood;
}

export function pulseSendButton(form) {
  const btn = form?.querySelector?.('button[type="submit"]');
  if (!btn || prefersReducedMotion(btn.ownerDocument?.defaultView)) return;
  btn.classList.remove('is-send-pulse');
  void btn.offsetWidth;
  btn.classList.add('is-send-pulse');
  setTimeout(() => btn.classList.remove('is-send-pulse'), 220);
}

let pendingSettleMark = false;

export function markPlayerEntrySettle() {
  pendingSettleMark = true;
}

export function flushPlayerEntrySettle(doc = globalThis.document) {
  if (!pendingSettleMark || !doc) return;
  pendingSettleMark = false;
  if (prefersReducedMotion(doc.defaultView)) return;
  const reader = doc.getElementById('scene-reading-scroll');
  if (!reader) return;
  const target = reader.querySelector('.stage-pending:last-of-type')
    || [...reader.querySelectorAll('.stage-player-line')].at(-1);
  if (!target) return;
  target.classList.remove('is-entry-settle');
  void target.offsetWidth;
  target.classList.add('is-entry-settle');
  setTimeout(() => target.classList.remove('is-entry-settle'), 280);
}

/* ── 자동 초기화 (브라우저 환경) ── */
if (typeof globalThis.document !== 'undefined') {
  const doc = globalThis.document;
  const boot = () => {
    initSceneJumpButton(doc);
    // 수첩 탭 슬라이더는 DOM 변경 및 리사이즈에 따라 자동 동기화한다.
    let tabFrame = 0;
    const scheduleTabs = () => {
      if (!tabFrame) tabFrame = requestAnimationFrame(() => {
        tabFrame = 0;
        syncBookTabSlider(doc, {animate: true});
      });
    };
    const rootTarget = doc.getElementById('content') || doc.body;
    if (rootTarget && typeof MutationObserver === 'function') {
      new MutationObserver(records => {
        for (const record of records) {
          const el = record.target instanceof Element ? record.target : null;
          if (!el) continue;
          if (record.type === 'attributes') {
            if (el.matches('.cb-tabs [role="tab"]')) { scheduleTabs(); return; }
            continue;
          }
          // 수첩 본문(.cb-pages)이나 장면 영역 변경이 아닌, 수첩 마운트·탭 바 변경에만 반응한다.
          if (el === rootTarget || el.id === 'play-status-rail' || el.classList.contains('play-desk') || el.classList.contains('cb-top') || el.classList.contains('cb-tabs')) {
            scheduleTabs();
            return;
          }
        }
      }).observe(rootTarget, {childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected']});
    }
    doc.defaultView?.addEventListener('resize', () => syncBookTabSlider(doc, {animate: false}), {passive: true});
    scheduleTabs();
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();
}
