// Global Paperlogy custom tooltip controller for NPSC Tower Game.
// Intercepts all native `title` attributes (including on disabled controls and
// inside modal <dialog> top-layers) and renders a minimal 0px Floating Ink
// tooltip using Paperlogy typography.

import {escapeHTML} from './shared.js';
import {normalizeCurrencyText} from './money.js';

const SKIP_TAGS = new Set(['TITLE', 'IFRAME', 'LINK', 'STYLE', 'SCRIPT', 'SVG']);
const TOOLTIP_ID = 'npsc-custom-tooltip';
const WARN_RE = /불가|부족|필요|잠김|마친 뒤|마쳐|이미 채굴|이미 가진|이미 현장|해금됩니다|다시 받을 장면이 없|미충족|할 수 없어|할 수 없/u;
const BUFF_RE = /할인|시너지|집중|회복|보너스|협공|방어|경감|완전 회복|흥정|×2/u;
const VALID_TONES = new Set(['info', 'buff', 'warn']);

export function parseTooltipSpec(rawText, {disabled = false, tone = '', kicker = '', sub = ''} = {}) {
  const clean = String(rawText ?? '').replace(/\s+/gu, ' ').trim();
  if (!clean) return null;

  const resolvedTone = VALID_TONES.has(tone)
    ? tone
    : (disabled || WARN_RE.test(clean))
      ? 'warn'
      : BUFF_RE.test(clean)
        ? 'buff'
        : 'info';

  let title = clean;
  let detail = String(sub ?? '').replace(/\s+/gu, ' ').trim();
  let badge = String(kicker ?? '').replace(/\s+/gu, ' ').trim();

  if (!detail) {
    if (clean.includes(' — ')) {
      const idx = clean.indexOf(' — ');
      title = clean.slice(0, idx).trim();
      detail = clean.slice(idx + 3).trim();
      if (!badge && resolvedTone === 'info') badge = '소지품';
    } else if (/^현재 날씨\s*·\s*/u.test(clean)) {
      title = clean.replace(/^현재 날씨\s*·\s*/u, '').trim();
      if (!badge) badge = '날씨';
    } else if (clean.length > 22 && clean.includes(' · ')) {
      const idx = clean.indexOf(' · ');
      const head = clean.slice(0, idx).trim();
      const tail = clean.slice(idx + 3).trim();
      if (head && tail) {
        title = head;
        detail = tail;
      }
    }
  }

  if (!badge) {
    if (resolvedTone === 'warn') {
      badge = /잠김|해금/u.test(clean) ? '잠금' : '제한';
    } else if (resolvedTone === 'buff') {
      badge = /시너지|연인/u.test(clean) ? '시너지'
        : /여관|숙소|객잔|합숙소/u.test(clean) ? '여관'
        : '혜택';
    } else if (/^Lv\.\d+/u.test(clean)) {
      badge = '성장';
    } else if (/모닥불/u.test(clean)) {
      badge = '휴식';
    } else if (/테마|모드/u.test(clean)) {
      badge = '테마';
    } else if (/도감/u.test(clean)) {
      badge = '도감';
    } else if (/지도|목표/u.test(clean)) {
      badge = '탐색';
    }
  }

  return {
    title,
    sub: detail,
    kicker: badge,
    tone: resolvedTone,
    compact: !detail && !badge && title.length <= 16,
  };
}

export function renderTooltipInnerHTML(spec) {
  if (!spec) return '';
  const dot = (spec.tone === 'warn' || spec.tone === 'buff')
    ? `<span class="npsc-tooltip-dot" aria-hidden="true"></span>`
    : '';
  // 재화 표기는 UI 글자이므로 중립 표기로(「동화 3닢」 → 「동 3」).
  const ui = text => escapeHTML(normalizeCurrencyText(text));
  const kicker = spec.kicker ? `<span class="npsc-tooltip-kicker">${ui(spec.kicker)}</span>` : '';
  const lines = spec.lines?.length ? `<ul class="npsc-tooltip-lines">${spec.lines.map(line => `<li>${ui(line)}</li>`).join('')}</ul>` : '';
  const body = (spec.sub ? `<div class="npsc-tooltip-sub">${ui(spec.sub)}</div>` : '') + lines;
  return `<div class="npsc-tooltip-head">`
    + dot
    + `<span class="npsc-tooltip-title">${ui(spec.title)}</span>`
    + kicker
    + `</div>`
    + body;
}

function isUpgradableElement(node) {
  return Boolean(node && node.nodeType === 1 && !SKIP_TAGS.has(node.tagName) && !node.closest?.('[data-native-tooltip]'));
}

export function upgradeTitleAttribute(el) {
  if (!isUpgradableElement(el) || !el.hasAttribute('title')) return false;
  const raw = el.getAttribute('title');
  el.removeAttribute('title');
  const trimmed = String(raw ?? '').trim();
  if (trimmed) {
    el.setAttribute('data-tooltip', trimmed);
    return true;
  }
  el.removeAttribute('data-tooltip');
  return false;
}

export function upgradeTooltipsInTree(root) {
  if (!root) return 0;
  let count = 0;
  if (root.nodeType === 1 && root.hasAttribute?.('title')) {
    if (upgradeTitleAttribute(root)) count++;
  }
  const nodes = root.querySelectorAll?.('[title]') || [];
  for (const el of nodes) {
    if (upgradeTitleAttribute(el)) count++;
  }
  return count;
}

function readTriggerSpec(el) {
  if (!el) return null;
  if (el.hasAttribute('title')) upgradeTitleAttribute(el);
  const text = el.getAttribute('data-tooltip');
  if (!text) return null;
  const disabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'));
  const spec = parseTooltipSpec(text, {
    disabled,
    tone: el.getAttribute('data-tooltip-tone') || '',
    kicker: el.getAttribute('data-tooltip-kicker') || '',
    sub: el.getAttribute('data-tooltip-sub') || '',
  });
  // 여러 줄 내역(피해 계산 등): data-tooltip-lines="줄1 | 줄2 | 줄3"
  const lines = (el.getAttribute('data-tooltip-lines') || '').split(' | ').map(line => line.trim()).filter(Boolean);
  if (spec && lines.length) { spec.lines = lines; spec.compact = false; }
  return spec;
}

const initializedDocs = new WeakSet();

// 툴팁은 트리거가 놓인 상단 레이어(모달 dialog 또는 v2.4부터 popover="manual" 팝오버) 안에 둔다.
// 그렇지 않으면 상단 레이어 아래에 깔려 보이지 않는다.
function closestPopover(trigger) {
  try {
    const pop = trigger?.closest?.(':popover-open');
    return pop && !pop.classList.contains('ds-dropdown__menu') ? pop : null;
  } catch {
    return null;
  }
}

function resolveModalScope(doc, trigger) {
  try {
    return trigger?.closest?.('dialog:modal')
      || closestPopover(trigger)
      || Array.from(doc.querySelectorAll?.('dialog:modal') || []).at(-1)
      || doc.body;
  } catch {
    return doc.body;
  }
}

export function initCustomTooltips(doc = globalThis.document) {
  if (!doc || !doc.documentElement || initializedDocs.has(doc)) return null;
  initializedDocs.add(doc);

  const win = doc.defaultView || globalThis.window;
  const portal = doc.createElement('div');
  portal.id = TOOLTIP_ID;
  portal.className = 'npsc-tooltip';
  portal.setAttribute('role', 'tooltip');
  portal.setAttribute('aria-hidden', 'true');

  let activeTrigger = null;
  let openTimer = 0;
  let moveFrame = 0;
  let lastPointerEvent = null;
  let keyboardMode = false;
  let lastAnchorKey = '';

  function anchorKey(rect) {
    return `${Math.round(rect.left)},${Math.round(rect.top)},${Math.round(rect.width)},${Math.round(rect.height)}`;
  }

  function linkAria(trigger, link) {
    if (!trigger) return;
    const prev = (trigger.getAttribute('aria-describedby') || '').split(/\s+/u).filter(Boolean);
    const filtered = prev.filter(id => id !== TOOLTIP_ID);
    if (link) filtered.push(TOOLTIP_ID);
    if (filtered.length) trigger.setAttribute('aria-describedby', filtered.join(' '));
    else trigger.removeAttribute('aria-describedby');
  }

  function viewportRect() {
    const vv = win?.visualViewport;
    const left = vv?.offsetLeft ?? 0;
    const top = vv?.offsetTop ?? 0;
    return {
      left,
      top,
      right: left + (vv?.width ?? doc.documentElement.clientWidth),
      bottom: top + (vv?.height ?? doc.documentElement.clientHeight),
    };
  }

  function positionPortal(trigger) {
    if (!trigger?.isConnected) return hide();
    const rect = trigger.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return hide();

    const scope = resolveModalScope(doc, trigger);
    if (scope && portal.parentElement !== scope) scope.append(portal);

    // 이전 툴팁이 화면 오른쪽 끝 근처에 놓여 있었을 때 새 내용이 좁은 폭으로 눌려
    // 여러 줄로 잘못 측정되지 않도록, 크기를 재기 전에 기준 좌표를 (0, 0)으로 되돌린다.
    portal.style.left = '0px';
    portal.style.top = '0px';

    const vp = viewportRect();
    const tip = portal.getBoundingClientRect();
    const gap = 7;
    const pad = 8;

    let placement = 'top';
    let top = rect.top - tip.height - gap;
    if (top < vp.top + pad) {
      const below = rect.bottom + gap;
      if (below + tip.height <= vp.bottom - pad || rect.top - vp.top < vp.bottom - rect.bottom) {
        placement = 'bottom';
        top = below;
      } else {
        top = vp.top + pad;
      }
    }

    const centerX = rect.left + (rect.width / 2);
    const left = Math.max(vp.left + pad, Math.min(vp.right - tip.width - pad, centerX - (tip.width / 2)));

    portal.dataset.placement = placement;
    portal.style.left = `${Math.round(left)}px`;
    portal.style.top = `${Math.round(top)}px`;
    lastAnchorKey = anchorKey(rect);
  }

  function renderAndOpen(trigger) {
    if (!trigger?.isConnected) return hide();
    const spec = readTriggerSpec(trigger);
    if (!spec) return hide();

    if (activeTrigger && activeTrigger !== trigger) linkAria(activeTrigger, false);
    activeTrigger = trigger;

    portal.dataset.tone = spec.tone;
    portal.classList.toggle('is-compact', spec.compact);
    portal.innerHTML = renderTooltipInnerHTML(spec);

    // Mount in the right layer before measuring dimensions.
    const scope = resolveModalScope(doc, trigger);
    if (scope && portal.parentElement !== scope) scope.append(portal);

    positionPortal(trigger);
    portal.classList.add('is-open');
    portal.setAttribute('aria-hidden', 'false');
    linkAria(trigger, true);
  }

  function scheduleShow(trigger, immediate = false) {
    clearTimeout(openTimer);
    if (!trigger) return hide();
    if (activeTrigger === trigger && portal.classList.contains('is-open')) {
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return hide();
      if (anchorKey(rect) !== lastAnchorKey) positionPortal(trigger);
      return;
    }
    const delay = immediate || portal.classList.contains('is-open') ? 0 : 140;
    if (delay === 0) renderAndOpen(trigger);
    else openTimer = setTimeout(() => renderAndOpen(trigger), delay);
  }

  function hide() {
    clearTimeout(openTimer);
    openTimer = 0;
    lastAnchorKey = '';
    if (activeTrigger) {
      linkAria(activeTrigger, false);
      activeTrigger = null;
    }
    portal.classList.remove('is-open');
    portal.setAttribute('aria-hidden', 'true');
  }

  function findTriggerAtEvent(e) {
    const direct = e.target instanceof Element ? e.target.closest('[data-tooltip], [title]') : null;
    if (direct && isUpgradableElement(direct)) return direct;
    // Disabled buttons suppress normal pointer target events; inspect hit stack.
    if (typeof doc.elementsFromPoint === 'function' && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      for (const el of doc.elementsFromPoint(e.clientX, e.clientY)) {
        if (el === portal || portal.contains(el)) continue;
        const hit = el.closest?.('[data-tooltip], [title]');
        if (hit && isUpgradableElement(hit)) return hit;
      }
    }
    return null;
  }

  // 방금 누른 단추의 도움말은 포인터가 그 단추를 떠날 때까지 다시 띄우지 않는다
  // (누르자마자 뜬 창을 도움말이 가리던 문제).
  let pressedTrigger = null, pressedAt = 0;
  let longPressTimer = 0, longPressOrigin = null, suppressClickTrigger = null;

  function cancelLongPress() {
    clearTimeout(longPressTimer);
    longPressTimer = 0;
    longPressOrigin = null;
  }

  function processPointerMove() {
    moveFrame = 0;
    const e = lastPointerEvent;
    lastPointerEvent = null;
    if (!e || e.pointerType === 'touch') return;
    const trigger = findTriggerAtEvent(e);
    if (pressedTrigger && (trigger !== pressedTrigger || !pressedTrigger.isConnected)) pressedTrigger = null;
    if (trigger && trigger === pressedTrigger) { if (activeTrigger) hide(); return; }
    if (trigger) scheduleShow(trigger, false);
    else if (activeTrigger) hide();
  }

  doc.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') {
      if (longPressTimer && longPressOrigin && Math.hypot(e.clientX - longPressOrigin.x, e.clientY - longPressOrigin.y) > 10) {
        cancelLongPress();
      }
      return;
    }
    keyboardMode = false;
    lastPointerEvent = e;
    if (!moveFrame) moveFrame = requestAnimationFrame(processPointerMove);
  }, {passive: true});

  doc.addEventListener('pointerleave', hide);
  doc.documentElement.addEventListener?.('pointerleave', hide);
  doc.addEventListener('pointerdown', e => {
    cancelLongPress();
    suppressClickTrigger = null;
    if (e.pointerType === 'touch') {
      const hit = findTriggerAtEvent(e);
      if (hit && (hit.disabled || hit.getAttribute('aria-disabled') === 'true')) {
        if (activeTrigger === hit && portal.classList.contains('is-open')) hide();
        else scheduleShow(hit, true);
        return;
      }
      if (activeTrigger && activeTrigger !== hit) hide();
      if (hit) {
        longPressOrigin = {x: e.clientX, y: e.clientY};
        longPressTimer = setTimeout(() => {
          longPressTimer = 0;
          longPressOrigin = null;
          if (!hit.isConnected) return;
          renderAndOpen(hit);
          suppressClickTrigger = hit;
        }, 400);
        pressedTrigger = hit;
        pressedAt = Date.now();
        return;
      }
      hide();
      return;
    }
    pressedTrigger = findTriggerAtEvent(e);
    pressedAt = Date.now();
    hide();
  }, {capture: true, passive: true});

  doc.addEventListener('pointerup', cancelLongPress, {capture: true, passive: true});
  doc.addEventListener('pointercancel', cancelLongPress, {capture: true, passive: true});
  doc.addEventListener('click', e => {
    if (!suppressClickTrigger) return;
    const target = suppressClickTrigger;
    suppressClickTrigger = null;
    if (e.target === target || target.contains?.(e.target)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, {capture: true});

  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      hide();
      return;
    }
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) keyboardMode = true;
  }, {capture: true});

  doc.addEventListener('focusin', e => {
    const trigger = e.target instanceof Element ? e.target.closest('[data-tooltip], [title]') : null;
    // 누른 직후 프로그램이 옮긴 포커스(새 창의 닫기 단추 등)에는 띄우지 않는다.
    if (!keyboardMode && Date.now() - pressedAt < 900) return;
    if (trigger && isUpgradableElement(trigger) && (keyboardMode || trigger.matches?.(':focus-visible'))) {
      // 창을 열면서 옮긴 포커스라면 방금 바뀐 화면을 그 자리에서 재게 된다. 다음 프레임에
      // 띄워서 화면 그리기와 같은 배치 계산을 쓴다.
      const raf = win?.requestAnimationFrame;
      if (!raf) { scheduleShow(trigger, true); return; }
      raf(() => { if (trigger.isConnected && doc.activeElement && trigger.contains(doc.activeElement)) scheduleShow(trigger, true); });
    }
  });

  doc.addEventListener('focusout', e => {
    if (activeTrigger && (e.target === activeTrigger || activeTrigger.contains(e.target))) hide();
  });

  doc.addEventListener('scroll', () => {
    cancelLongPress();
    if (activeTrigger) hide();
  }, {capture: true, passive: true});

  win?.addEventListener('resize', () => {
    if (activeTrigger) positionPortal(activeTrigger);
  }, {passive: true});

  win?.addEventListener('blur', () => {
    cancelLongPress();
    hide();
  });

  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'title') {
          upgradeTitleAttribute(m.target);
          if (m.target === activeTrigger && portal.classList.contains('is-open')) {
            renderAndOpen(activeTrigger);
          }
        } else if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1 && node !== portal) upgradeTooltipsInTree(node);
          }
          if (activeTrigger && !activeTrigger.isConnected) hide();
        }
      }
    })
    : null;

  function boot() {
    if (doc.body) {
      upgradeTooltipsInTree(doc.body);
      observer?.observe(doc.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['title'],
      });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();

  return {hide, show: renderAndOpen, portal};
}

if (typeof document !== 'undefined' && document.documentElement) {
  initCustomTooltips(document);
}
