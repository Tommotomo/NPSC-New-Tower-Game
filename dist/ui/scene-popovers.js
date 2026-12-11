import {escapeHTML as h, icon, popupHead, renderButton} from './shared.js';
import {scheduleOpenCount} from './event-schedules.js';
import {strollPopupContents} from './stroll.js';
import {newsPopupContents, newsTriggerBadge} from './world-events.js';
import {weeklyScheduleCount, weeklyScheduleTabContents} from './weekly-schedule.js';
import {worldEventsView} from '../game/world-events.js';
import {currentSweep, strollZone} from '../game/stroll.js';
import {worldTime} from '../game/world-clock.js';

// 둘러보기 · 소식 · 일정표를 하나의 3탭 통합 팝업으로 합쳤다.
// 장면 메뉴 단추는 하나(「소식 · 둘러보기」)이며, 종소리 배너나 내부 링크는 data-scene-popup="news"|"explore"|"schedule"|"hub"로 원하는 탭을 곧장 연다.
const TABS = [
  ['schedule', '일정표', 'calendar'],
  ['news', '소식', 'bell'],
  ['explore', '둘러보기', 'compass'],
];

function triggerBadge(state) {
  const news = newsTriggerBadge(state);
  if (news?.now) return {text: '!', now: true, title: '소식 · 절정'};
  const unheard = news ? Number(news.text) || 0 : 0;
  const open = scheduleOpenCount(state);
  if (!unheard && !open) return null;
  const title = ['소식 · 둘러보기', unheard ? '새 소식 ' + unheard + '건' : '', open ? '지금 참여할 일정 ' + open + '건' : ''].filter(Boolean).join(' · ');
  return {text: String(unheard + open), now: false, title};
}

export function scenePopupTriggers(state = null) {
  const badge = state ? triggerBadge(state) : null;
  const label = '소식 · 둘러보기';
  const title = badge ? badge.title : label;
  return renderButton({
    glyph: 'compass',
    contentHTML: badge
      ? `<span class="d3-only scene-popup-label">${h(label)}<span class="scene-popup-dot" aria-hidden="true"></span></span><span class="scene-popup-dot d3-hide" aria-hidden="true"></span>`
      : `<span class="d3-only">${h(label)}</span>`,
    className: 'tower-btn secondary linked-action-btn scene-popup-trigger',
    attrs: `data-scene-popup="hub" aria-label="${h(title)}" title="${h(title)}" aria-haspopup="dialog" aria-expanded="false" aria-controls="scene-hub-popup"`,
  });
}

function defaultTabFor(state) {
  const badge = triggerBadge(state);
  if (badge?.now) return 'news';
  return 'news';
}

function tabBadges(state, view) {
  const schedCount = weeklyScheduleCount(state, view);
  const openSched = scheduleOpenCount(state);
  const newsParts = [];
  if (view?.activeCount) newsParts.push('참여 ' + view.activeCount);
  if (view?.open?.length) newsParts.push('새 ' + view.open.length);
  const sweep = state?.clock ? currentSweep(state) : null;
  const zone = state?.clock ? strollZone(state) : null;
  const exploreBadge = !zone ? '' : sweep ? '기척 ' + sweep.cards.length : '한 바퀴';
  return {
    schedule: openSched ? '지금 ' + openSched : (schedCount ? String(schedCount) : ''),
    news: newsParts.join(' · '),
    explore: exploreBadge,
  };
}

function hubClockLabel(state) {
  if (!state?.clock) return '';
  const t = worldTime(state);
  return t.month + '월 ' + t.dayOfMonth + '일(' + t.weekday + ') ' + t.time;
}

export function scenePopovers(state, action = 'discover-city') {
  const context = [state.id, state.place, state.turn, state.pendingReply?.id || ''].join('/');
  const view = state?.field && state.clock ? worldEventsView(state) : null;
  const initialTab = defaultTabFor(state);
  const badges = tabBadges(state, view);
  const clock = hubClockLabel(state);
  const nav = `<nav class="hub-tabs" role="tablist" aria-label="소식과 둘러보기 갈피">${TABS.map(([id, label, glyph]) => {
    const active = id === initialTab;
    const count = badges[id];
    return `<button type="button" class="hub-tab${active ? ' is-active' : ''}" role="tab" id="hub-tab-${id}" data-hub-tab="${id}" aria-selected="${active}" aria-controls="hub-panel-${id}">` +
      `${icon(glyph)}<span>${h(label)}</span>${count ? `<span class="hub-tab-badge">${h(count)}</span>` : ''}</button>`;
  }).join('')}</nav>`;
  const panelsHTML =
    `<div id="hub-panel-schedule" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-schedule" data-hub-panel="schedule"${initialTab === 'schedule' ? '' : ' hidden'}>${weeklyScheduleTabContents(state, action, view)}</div>` +
    `<div id="hub-panel-news" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-news" data-hub-panel="news"${initialTab === 'news' ? '' : ' hidden'}>${newsPopupContents(state, action)}</div>` +
    `<div id="hub-panel-explore" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-explore" data-hub-panel="explore"${initialTab === 'explore' ? '' : ' hidden'}>${strollPopupContents(state, action)}</div>`;
  const headTools = '<div class="hub-head-tools">' +
    (clock ? '<span class="hub-head-clock">' + h(clock) + '</span>' : '') +
    '<button type="button" class="hub-width-btn" data-hub-width title="팝업 폭 바꾸기 · 좌우 테두리를 끌어도 조절할 수 있다" aria-label="팝업 폭 바꾸기">' +
    '<span class="hub-width-icon" aria-hidden="true">↔</span><span class="hub-width-val">560px</span></button></div>';
  const headHTML = popupHead({titleId: 'scene-hub-title', code: 'HUB', titleHTML: '소식 · 둘러보기', closeLabel: '소식 · 둘러보기 닫기', closeAttrs: 'data-scene-popup-close'})
    .replace('<button type="button" class="window-control popup-close"', headTools + '<button type="button" class="window-control popup-close"');
  const resizeEdges =
    '<span class="hub-resize-edge is-left" data-popup-resize="left" role="separator" aria-orientation="vertical" tabindex="0" aria-label="팝업 왼쪽 테두리 폭 조절, 끌거나 좌우 방향키로 조절하고 Home으로 기본 폭" aria-keyshortcuts="ArrowLeft ArrowRight Home" title="끌어서 폭 조절 · 두 번 누르면 기본 폭(560px)"></span>' +
    '<span class="hub-resize-edge is-right" data-popup-resize="right" role="separator" aria-orientation="vertical" tabindex="0" aria-label="팝업 오른쪽 테두리 폭 조절, 끌거나 좌우 방향키로 조절하고 Home으로 기본 폭" aria-keyshortcuts="ArrowLeft ArrowRight Home" title="끌어서 폭 조절 · 두 번 누르면 기본 폭(560px)"></span>';
  return `<div class="scene-popovers" data-scene-popup-context="${h(context)}">` +
    `<section id="scene-hub-popup" class="scene-popover scene-hub-popover" data-scene-popover="hub" popover="manual" role="dialog" aria-modal="false" aria-labelledby="scene-hub-title" tabindex="-1">` +
      `${headHTML}` +
      `${nav}` +
      `<div class="scene-popover-body">${panelsHTML}</div>` +
      `${resizeEdges}` +
    `</section></div>`;
}

export const POPUP_MIN_WIDTH = 400;
export const POPUP_DEFAULT_WIDTH = 560;
export const POPUP_MAX_WIDTH = 920;
export const POPUP_WIDTH_PRESETS = Object.freeze([474, 560, 680, 820]);

// 화면 폭에 맞춰 팝업 폭을 안전한 범위 안으로 줄여 쓴다.
export function clampPopupWidth(width, {leftEdge, rightEdge}) {
  const avail = Math.max(0, rightEdge - leftEdge);
  const max = Math.min(POPUP_MAX_WIDTH, avail);
  const min = Math.min(POPUP_MIN_WIDTH, max);
  const target = Number.isFinite(width) ? width : POPUP_DEFAULT_WIDTH;
  return Math.round(Math.max(min, Math.min(target, max)));
}

export function nextPopupWidth(currentWidth, {leftEdge, rightEdge}) {
  const avail = Math.max(0, rightEdge - leftEdge);
  const presets = POPUP_WIDTH_PRESETS.filter(w => w <= Math.min(POPUP_MAX_WIDTH, avail));
  const list = presets.length ? presets : [clampPopupWidth(POPUP_DEFAULT_WIDTH, {leftEdge, rightEdge})];
  const next = list.find(w => w > currentWidth + 12);
  return next ?? list[0];
}

// 옮겨 둔 자리는 화면 크기가 바뀌어도 머리줄이 화면 안에 남도록 줄여 쓴다.
export function clampPopupPlace(place, {leftEdge, topEdge, rightEdge, bottomEdge, width}) {
  return {
    left: Math.max(leftEdge, Math.min(place.left, rightEdge - width)),
    top: Math.max(topEdge, Math.min(place.top, bottomEdge - 80)),
  };
}

const validPlace = place => Boolean(place) && Number.isFinite(place.left) && Number.isFinite(place.top);
const validWidth = value => Number.isFinite(value) && value >= 200;
const VALID_TABS = new Set(['schedule', 'news', 'explore']);

// These controls only expose current game commands. They never mutate a save.
// 통합 팝업은 머리줄을 끌어 옮기고, 좌우 테두리를 끌거나 폭 단추로 폭을 조절한다. 마지막 자리·폭은 기기에 남긴다.
export function bindScenePopovers(root) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const events = new win.AbortController();
  const opts = {signal: events.signal};
  let active = null, drag = null, resize = null, rememberedTab = 'news';
  let schedFilter = 'all', schedDaily = true, schedSelectedId = null;

  const storeKey = () => (doc.documentElement.dataset.preview === 'design' ? 'npsc:tower:preview-scene-popups' : 'npsc:tower:scene-popups')
    + (doc.documentElement.dataset.visualTheme === 'd3' ? ':d3' : '');

  function savedPlaces() {
    try {
      const all = JSON.parse(win.localStorage?.getItem(storeKey()) || '{}');
      return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    } catch { return {}; }
  }
  function savedPlace(kind) {
    const all = savedPlaces();
    const place = all[kind] || all.news || all.explore;
    return validPlace(place) ? place : null;
  }
  function savedWidth(kind) {
    const all = savedPlaces();
    const w = all[kind]?.width;
    return validWidth(w) ? w : null;
  }
  function savePlace(kind, place) {
    try {
      const all = savedPlaces();
      const prev = all[kind] && typeof all[kind] === 'object' ? all[kind] : {};
      if (place) all[kind] = {...prev, left: Math.round(place.left), top: Math.round(place.top)};
      else if (validWidth(prev.width)) all[kind] = {width: Math.round(prev.width)};
      else delete all[kind];
      win.localStorage?.setItem(storeKey(), JSON.stringify(all));
    } catch { /* 저장소가 막혀도 이번에 옮긴 자리는 열려 있는 동안 그대로 쓴다. */ }
  }
  function saveWidth(kind, width) {
    try {
      const all = savedPlaces();
      const prev = all[kind] && typeof all[kind] === 'object' ? all[kind] : {};
      if (validWidth(width)) all[kind] = {...prev, width: Math.round(width)};
      else {
        const next = {...prev};
        delete next.width;
        if (validPlace(next)) all[kind] = next;
        else delete all[kind];
      }
      win.localStorage?.setItem(storeKey(), JSON.stringify(all));
    } catch { /* 저장소가 막혀도 이번 폭은 열려 있는 동안 그대로 쓴다. */ }
  }

  const headOf = panel => panel?.querySelector('.popup-head');
  function markHead(panel) {
    const head = headOf(panel);
    if (!head || head.dataset.popupDrag) return;
    head.dataset.popupDrag = 'true';
    head.tabIndex = 0;
    head.setAttribute('role', 'group');
    head.setAttribute('aria-label', '소식 · 둘러보기 제목 표시줄, 끌거나 방향키로 옮기고 Home으로 처음 자리');
    head.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Home');
    head.title = '끌어서 옮기기 · 두 번 누르면 처음 자리';
  }

  const triggers = () => root.querySelectorAll('[data-scene-popup]');
  const hubTrigger = () => root.querySelector('[data-scene-popup="hub"]') || triggers()[0] || null;
  const hubPanel = () => root.querySelector('[data-scene-popover="hub"]');

  function applyScheduleState(panel) {
    const box = panel?.querySelector('[data-weekly-schedule]');
    if (!box) return;
    for (const btn of box.querySelectorAll('[data-sched-filter]')) {
      const on = btn.dataset.schedFilter === schedFilter;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    const dailyBox = box.querySelector('[data-sched-daily]');
    if (dailyBox) dailyBox.checked = schedDaily;

    let visibleIds = [];
    for (const chip of box.querySelectorAll('[data-sched-pick]')) {
      const kindOk = schedFilter === 'all' || chip.dataset.schedKind === schedFilter;
      const dailyOk = schedDaily || chip.dataset.recurring !== 'true';
      const show = kindOk && dailyOk;
      chip.hidden = !show;
      if (show) visibleIds.push(chip.dataset.schedPick);
    }
    for (const cell of box.querySelectorAll('.wsched-cell')) {
      const count = [...cell.querySelectorAll('[data-sched-pick]')].filter(node => !node.hidden).length;
      const clash = cell.querySelector('[data-sched-clash]');
      if (clash) {
        clash.hidden = count < 2;
        if (count >= 2) clash.lastChild.textContent = count + '건';
      }
    }
    if (!schedSelectedId || !visibleIds.includes(schedSelectedId)) {
      schedSelectedId = visibleIds[0] || null;
    }
    for (const chip of box.querySelectorAll('[data-sched-pick]')) {
      const on = chip.dataset.schedPick === schedSelectedId;
      chip.classList.toggle('is-selected', on);
      chip.setAttribute('aria-pressed', String(on));
    }
    for (const detail of box.querySelectorAll('[data-sched-detail]')) {
      detail.hidden = detail.dataset.schedDetail !== schedSelectedId;
    }
  }

  function setTab(panel, tabId, {focusPanel = false} = {}) {
    if (!panel || !VALID_TABS.has(tabId)) return;
    rememberedTab = tabId;
    for (const btn of panel.querySelectorAll('[data-hub-tab]')) {
      const on = btn.dataset.hubTab === tabId;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    }
    for (const pane of panel.querySelectorAll('[data-hub-panel]')) {
      pane.hidden = pane.dataset.hubPanel !== tabId;
    }
    if (tabId === 'schedule') applyScheduleState(panel);
    if (focusPanel) panel.querySelector('[data-hub-tab="' + tabId + '"]')?.focus({preventScroll: true});
    position();
  }

  function close({restoreFocus = false} = {}) {
    if (!active) return;
    const {panel} = active;
    active = null;
    drag = null;
    resize = null;
    panel.classList.remove('is-dragging', 'is-resizing');
    if (panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
    panel.classList.remove('is-open', 'is-kept');
    if (!panel.showPopover) panel.hidden = true;
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) hubTrigger()?.focus({preventScroll: true});
  }

  function viewportEdges() {
    const viewport = win.visualViewport;
    const leftEdge = (viewport?.offsetLeft || 0) + 12;
    const topEdge = (viewport?.offsetTop || 0) + 12;
    const rightEdge = leftEdge + (viewport?.width || win.innerWidth) - 24;
    const bottomEdge = topEdge + (viewport?.height || win.innerHeight) - 24;
    return {leftEdge, topEdge, rightEdge, bottomEdge};
  }

  function syncWidthLabel(panel, width) {
    const btn = panel?.querySelector('[data-hub-width]');
    if (!btn) return;
    const span = btn.querySelector('.hub-width-val');
    if (span) span.textContent = width + 'px';
    btn.title = '팝업 폭 바꾸기 · 현재 ' + width + 'px · 좌우 테두리를 끌어도 조절할 수 있다';
    btn.setAttribute('aria-label', '팝업 폭 바꾸기, 현재 ' + width + '픽셀');
  }

  function position() {
    if (!active) return;
    const {panel, kind} = active;
    const trigger = hubTrigger();
    if (!panel.isConnected || !trigger) return close();
    const stage = trigger.closest('.scene-refined');
    const banner = stage?.querySelector('.scene-integrated-banner');
    const bannerRect = banner?.getBoundingClientRect();
    const anchor = bannerRect?.width ? bannerRect : trigger.getBoundingClientRect();
    const {leftEdge, topEdge, rightEdge, bottomEdge} = viewportEdges();
    const rawWidth = resize?.kind === kind ? resize.width : (savedWidth(kind) ?? POPUP_DEFAULT_WIDTH);
    const width = clampPopupWidth(rawWidth, {leftEdge, rightEdge});
    markHead(panel);
    syncWidthLabel(panel, width);
    const moved = resize?.kind === kind ? resize.place : drag?.kind === kind ? drag.place : savedPlace(kind);
    if (moved) {
      const place = clampPopupPlace(moved, {leftEdge, topEdge, rightEdge, bottomEdge, width});
      Object.assign(panel.style, {width: width + 'px', left: place.left + 'px', top: place.top + 'px', maxHeight: Math.max(0, bottomEdge - place.top) + 'px'});
      return;
    }
    const below = anchor.bottom + 6;
    const naturalHeight = panel.scrollHeight;
    const above = trigger.getBoundingClientRect().top - 6;
    const lowTrigger = trigger.getBoundingClientRect().top > (topEdge + bottomEdge) / 2;
    const top = (lowTrigger || bottomEdge - below < Math.min(200, naturalHeight)) && above - topEdge > bottomEdge - below
      ? Math.max(topEdge, above - Math.min(naturalHeight, above - topEdge))
      : Math.max(topEdge, Math.min(below, bottomEdge - 80));
    Object.assign(panel.style, {
      width: width + 'px',
      left: Math.max(leftEdge, Math.min(anchor.right - width, rightEdge - width)) + 'px',
      top: top + 'px',
      maxHeight: Math.max(0, bottomEdge - top) + 'px',
    });
  }

  function open(trigger) {
    const requested = trigger.dataset.scenePopup;
    const targetTab = VALID_TABS.has(requested) ? requested : rememberedTab;
    const panel = hubPanel();
    if (!panel) return;
    if (active && requested === 'hub') return close({restoreFocus: true});
    if (active && VALID_TABS.has(requested)) {
      setTab(active.panel, requested);
      return;
    }
    close();
    active = {panel, kind: 'hub', context: panel.parentElement.dataset.scenePopupContext};
    if (panel.showPopover) panel.showPopover();
    else panel.hidden = false;
    panel.classList.add('is-open');
    for (const node of triggers()) node.setAttribute('aria-expanded', String(node.dataset.scenePopup === 'hub'));
    setTab(panel, targetTab);
    position();
    (panel.querySelector('[data-scene-popup-close]') || panel).focus({preventScroll: true});
  }

  // 같은 장면(턴)에서 다시 그려지면 새 패널로 이어 연다. 한 바퀴 · 수락 · 설정처럼 턴을 쓰지 않는 행동 뒤에도 현재 탭을 유지한다.
  function reattach() {
    const again = hubPanel();
    if (!again || again.parentElement.dataset.scenePopupContext !== active.context) return false;
    again.classList.add('is-kept');
    if (again.showPopover) { if (!again.matches(':popover-open')) again.showPopover(); }
    else again.hidden = false;
    again.classList.add('is-open');
    active.panel = again;
    setTab(again, rememberedTab);
    return true;
  }

  function sync() {
    if (active && !active.panel.isConnected && !reattach()) close();
    else if (active && active.context !== active.panel.parentElement.dataset.scenePopupContext) close();
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded', String(Boolean(active) && trigger.dataset.scenePopup === 'hub'));
    for (const panel of root.querySelectorAll('[data-scene-popover]')) {
      if (!panel.showPopover) panel.hidden = panel !== active?.panel;
    }
    if (active) applyScheduleState(active.panel);
    position();
  }

  // 머리줄 끌기 · 좌우 테두리 폭 조절.
  root.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0) return;
    const edge = event.target.closest?.('[data-popup-resize]');
    if (edge && active.panel.contains(edge)) {
      const box = active.panel.getBoundingClientRect();
      resize = {
        kind: active.kind, side: edge.dataset.popupResize, pointer: event.pointerId,
        startX: event.clientX, startLeft: box.left, startRight: box.right, startTop: box.top, startWidth: box.width,
        width: box.width, place: {left: box.left, top: box.top}, moved: false, edge,
      };
      edge.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    const head = event.target.closest?.('.popup-head');
    if (!head || !active.panel.contains(head) || event.target.closest('button, a, input, select, textarea')) return;
    const box = active.panel.getBoundingClientRect();
    drag = {kind: active.kind, pointer: event.pointerId, startX: event.clientX, startY: event.clientY, left: box.left, top: box.top, place: {left: box.left, top: box.top}, moved: false, head};
    head.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }, opts);
  root.addEventListener('pointermove', event => {
    if (resize && event.pointerId === resize.pointer) {
      const dx = event.clientX - resize.startX;
      if (!resize.moved && Math.abs(dx) < 3) return;
      resize.moved = true;
      active?.panel.classList.add('is-resizing');
      const {leftEdge, rightEdge} = viewportEdges();
      if (resize.side === 'left') {
        const maxLeftWidth = Math.min(POPUP_MAX_WIDTH, resize.startRight - leftEdge);
        const w = clampPopupWidth(resize.startWidth - dx, {leftEdge, rightEdge: leftEdge + maxLeftWidth});
        resize.width = w;
        resize.place = {left: Math.max(leftEdge, resize.startRight - w), top: resize.startTop};
      } else {
        const w = clampPopupWidth(resize.startWidth + dx, {leftEdge, rightEdge});
        resize.width = w;
        resize.place = {left: Math.min(resize.startLeft, rightEdge - w), top: resize.startTop};
      }
      position();
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    active?.panel.classList.add('is-dragging');
    drag.place = {left: drag.left + dx, top: drag.top + dy};
    position();
  }, opts);
  function endPointer(event) {
    if (resize && event.pointerId === resize.pointer) {
      const {kind, moved, edge} = resize;
      edge.releasePointerCapture?.(event.pointerId);
      active?.panel.classList.remove('is-resizing');
      if (moved && active?.kind === kind) {
        const box = active.panel.getBoundingClientRect();
        saveWidth(kind, box.width);
        if (savedPlace(kind) || resize.side === 'left') savePlace(kind, {left: box.left, top: box.top});
      }
      resize = null;
      position();
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const {kind, moved, head} = drag;
    head.releasePointerCapture?.(event.pointerId);
    active?.panel.classList.remove('is-dragging');
    if (moved && active?.kind === kind) {
      const box = active.panel.getBoundingClientRect();
      savePlace(kind, {left: box.left, top: box.top});
    }
    drag = null;
    position();
  }
  root.addEventListener('pointerup', endPointer, opts);
  root.addEventListener('pointercancel', endPointer, opts);
  root.addEventListener('dblclick', event => {
    const edge = event.target.closest?.('[data-popup-resize]');
    if (active && edge && active.panel.contains(edge)) {
      saveWidth(active.kind, null);
      position();
      return;
    }
    const head = event.target.closest?.('.popup-head');
    if (!active || !head || !active.panel.contains(head) || event.target.closest('button')) return;
    savePlace(active.kind, null);
    position();
  }, opts);
  root.addEventListener('keydown', event => {
    if (!active) return;
    const edge = event.target.closest?.('[data-popup-resize]');
    if (edge && event.target === edge && active.panel.contains(edge)) {
      const {leftEdge, rightEdge} = viewportEdges();
      if (event.key === 'Home') { event.preventDefault(); saveWidth(active.kind, null); position(); return; }
      const step = event.shiftKey ? 64 : 24;
      const dir = edge.dataset.popupResize === 'left' ? -1 : 1;
      const delta = event.key === 'ArrowRight' ? step * dir : event.key === 'ArrowLeft' ? -step * dir : 0;
      if (!delta) return;
      event.preventDefault();
      const box = active.panel.getBoundingClientRect();
      const nextW = clampPopupWidth(box.width + delta, {leftEdge, rightEdge});
      saveWidth(active.kind, nextW);
      if (savedPlace(active.kind) || edge.dataset.popupResize === 'left') {
        const nextLeft = edge.dataset.popupResize === 'left' ? Math.max(leftEdge, box.right - nextW) : box.left;
        savePlace(active.kind, {left: nextLeft, top: box.top});
      }
      position();
      return;
    }
    const head = event.target.closest?.('.popup-head');
    if (!head || event.target !== head || !active.panel.contains(head)) return;
    const step = event.shiftKey ? 64 : 16;
    const delta = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[event.key];
    if (event.key==='Home') { event.preventDefault(); savePlace(active.kind, null); position(); return; }
    if (!delta) return;
    event.preventDefault();
    const box = active.panel.getBoundingClientRect();
    savePlace(active.kind, {left: box.left + delta[0], top: box.top + delta[1]});
    position();
    const placed = active.panel.getBoundingClientRect();
    savePlace(active.kind, {left: placed.left, top: placed.top});
  }, opts);

  root.addEventListener('change', event => {
    if (!active?.panel.contains(event.target)) return;
    const daily = event.target.closest('[data-sched-daily]');
    if (daily) {
      schedDaily = daily.checked;
      applyScheduleState(active.panel);
      position();
    }
  }, opts);

  root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-scene-popup]');
    if (trigger && !trigger.disabled) { event.preventDefault(); open(trigger); return; }
    if (!active?.panel.contains(event.target)) return;

    // 팝업 폭 프리셋 순환 단추
    const widthBtn = event.target.closest('[data-hub-width]');
    if (widthBtn) {
      event.preventDefault();
      const {leftEdge, rightEdge} = viewportEdges();
      const cur = active.panel.getBoundingClientRect().width || savedWidth(active.kind) || POPUP_DEFAULT_WIDTH;
      saveWidth(active.kind, nextPopupWidth(cur, {leftEdge, rightEdge}));
      position();
      return;
    }

    // 3탭 전환
    const tabBtn = event.target.closest('[data-hub-tab]');
    if (tabBtn) {
      event.preventDefault();
      setTab(active.panel, tabBtn.dataset.hubTab);
      return;
    }
    // 내부 링크: 다른 탭으로 점프 (선택한 일정이나 소식 카드까지 함께 열기)
    const jumpEv = event.target.closest('[data-jump-ev]');
    if (jumpEv) {
      event.preventDefault();
      schedSelectedId = jumpEv.dataset.jumpEv;
      schedFilter = 'all';
      setTab(active.panel, 'schedule');
      return;
    }
    const jumpTab = event.target.closest('[data-jump-tab]');
    if (jumpTab) {
      event.preventDefault();
      const target = jumpTab.dataset.jumpTab;
      setTab(active.panel, target);
      if (jumpTab.dataset.todayGoto) {
        const card = [...active.panel.querySelectorAll('[data-news-card]')].find(node => node.dataset.newsCard === jumpTab.dataset.todayGoto);
        if (card) { card.open = true; card.scrollIntoView({block: 'nearest', behavior: 'smooth'}); card.querySelector('summary')?.focus({preventScroll: true}); }
      }
      return;
    }
    // 일정표 필터 & 칸 선택
    const filterBtn = event.target.closest('[data-sched-filter]');
    if (filterBtn) {
      event.preventDefault();
      schedFilter = filterBtn.dataset.schedFilter;
      applyScheduleState(active.panel);
      position();
      return;
    }
    const pickBtn = event.target.closest('[data-sched-pick]');
    if (pickBtn) {
      event.preventDefault();
      schedSelectedId = pickBtn.dataset.schedPick;
      applyScheduleState(active.panel);
      position();
      return;
    }
    // 소식 카드 바로가기
    const goto = event.target.closest('[data-today-goto]');
    if (goto) {
      event.preventDefault();
      setTab(active.panel, 'news');
      const card = [...active.panel.querySelectorAll('[data-news-card]')].find(node => node.dataset.newsCard === goto.dataset.todayGoto);
      if (card) { card.open = true; card.scrollIntoView({block: 'nearest', behavior: 'smooth'}); card.querySelector('summary')?.focus({preventScroll: true}); }
      return;
    }

    if (event.target.closest('[data-scene-popup-close]')) close({restoreFocus: true});
    else if (event.target.closest('[data-act]:not(:disabled)') && !event.target.closest('[data-popover-stay]')) close({restoreFocus: true});
  }, opts);

  doc.addEventListener('pointerdown', event => {
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  }, {...opts, capture: true});
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      event.preventDefault(); event.stopImmediatePropagation(); close({restoreFocus: true});
    }
  }, {...opts, capture: true});
  doc.addEventListener('focusin', event => {
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  }, opts);
  win.addEventListener('resize', position, opts);
  doc.addEventListener('scroll', position, {...opts, capture: true, passive: true});
  win.visualViewport?.addEventListener('resize', position, opts);
  win.visualViewport?.addEventListener('scroll', position, opts);
  sync();
  return {sync, close, destroy() { close(); events.abort(); }};
}
