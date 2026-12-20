import {dsIcon, escapeHTML as h, icon, popupHead, renderButton} from './shared.js';
import {animateClosingGhost} from './ux-polish.js';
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
  const newsCount = (view?.activeCount || 0) + (view?.open?.length || 0);
  const sweep = state?.clock ? currentSweep(state) : null;
  const zone = state?.clock ? strollZone(state) : null;
  const exploreCount = zone && sweep ? sweep.cards.length : 0;
  return {
    schedule: schedCount || openSched ? String(schedCount || openSched) : '',
    news: newsCount ? String(newsCount) : '',
    explore: exploreCount ? String(exploreCount) : '',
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
  const nav = `<nav class="ds-tabs ds-tabs--panel hub-tabs" data-layout="fixed" role="tablist" aria-label="소식과 둘러보기 갈피">${TABS.map(([id, label, glyph]) => {
    const active = id === initialTab;
    const count = badges[id];
    return `<button type="button" class="ds-tab hub-tab${active ? ' is-active' : ''}" role="tab" id="hub-tab-${id}" data-hub-tab="${id}" aria-selected="${active}" tabindex="${active ? 0 : -1}" aria-controls="hub-panel-${id}">` +
      `${dsIcon(glyph, {size: 'xs'})}<span class="ds-tab__label">${h(label)}</span>${count ? `<span class="ds-badge ds-badge--count hub-tab-badge" data-tone="${active ? 'accent' : 'neutral'}">${h(count)}</span>` : ''}</button>`;
  }).join('')}</nav>`;
  const panelsHTML =
    `<div id="hub-panel-schedule" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-schedule" data-hub-panel="schedule"${initialTab === 'schedule' ? '' : ' hidden'}>${weeklyScheduleTabContents(state, action, view)}</div>` +
    `<div id="hub-panel-news" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-news" data-hub-panel="news"${initialTab === 'news' ? '' : ' hidden'}>${newsPopupContents(state, action)}</div>` +
    `<div id="hub-panel-explore" class="hub-panel" role="tabpanel" aria-labelledby="hub-tab-explore" data-hub-panel="explore"${initialTab === 'explore' ? '' : ' hidden'}>${strollPopupContents(state, action)}</div>`;
  const headTools = clock ? '<span class="hub-head-clock">' + h(clock) + '</span>' : '';
  const headHTML = popupHead({titleId: 'scene-hub-title', code: 'HUB', titleHTML: '소식 · 둘러보기', closeLabel: '소식 · 둘러보기 닫기', closeAttrs: 'data-scene-popup-close', extraHTML: headTools});
  const resizeCorner =
    '<span class="hub-resize-corner" data-popup-resize="corner" role="separator" aria-orientation="horizontal" tabindex="0" ' +
    'aria-label="팝업 우측 하단 크기 조절, 끌거나 방향키로 크기를 바꾸고 Home으로 기본 크기" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" ' +
    'title="끌어서 크기 조절 · 두 번 누르면 기본 크기">' +
    `${dsIcon('resize-handle', {size: 'xs'})}</span>`;
  return `<div class="scene-popovers" data-scene-popup-context="${h(context)}">` +
    `<section id="scene-hub-popup" class="scene-popover scene-hub-popover" data-scene-popover="hub" popover="manual" role="dialog" aria-modal="false" aria-labelledby="scene-hub-title" tabindex="-1">` +
      `${headHTML}` +
      `${nav}` +
      `<div class="scene-popover-body">${panelsHTML}</div>` +
      `${resizeCorner}` +
    `</section></div>`;
}

export const POPUP_MIN_WIDTH = 400;
export const POPUP_DEFAULT_WIDTH = 560;
export const POPUP_MAX_WIDTH = 920;
export const POPUP_MIN_HEIGHT = 320;

// 화면 폭에 맞춰 팝업 폭을 안전한 범위 안으로 줄여 쓴다.
export function clampPopupWidth(width, {leftEdge, rightEdge}) {
  const avail = Math.max(0, rightEdge - leftEdge);
  const max = Math.min(POPUP_MAX_WIDTH, avail);
  const min = Math.min(POPUP_MIN_WIDTH, max);
  const target = Number.isFinite(width) ? width : POPUP_DEFAULT_WIDTH;
  return Math.round(Math.max(min, Math.min(target, max)));
}

export function clampPopupHeight(height, {topEdge, bottomEdge, top = topEdge}) {
  const max = Math.max(160, bottomEdge - Math.max(topEdge, top));
  const min = Math.min(POPUP_MIN_HEIGHT, max);
  if (!Number.isFinite(height)) return null;
  return Math.round(Math.max(min, Math.min(height, max)));
}

// 옮겨 둔 자리는 화면 크기가 바뀌어도 머리줄이 화면 안에 남도록 줄여 쓴다.
export function clampPopupPlace(place, {leftEdge, topEdge, rightEdge, bottomEdge, width}) {
  return {
    left: Math.max(leftEdge, Math.min(place.left, rightEdge - width)),
    top: Math.max(topEdge, Math.min(place.top, bottomEdge - 80)),
  };
}

export function popoverViewportEdges(win, margin = 12) {
  const viewport = win.visualViewport;
  const leftEdge = (viewport?.offsetLeft || 0) + margin;
  const topEdge = (viewport?.offsetTop || 0) + margin;
  const rightEdge = leftEdge + (viewport?.width || win.innerWidth) - margin * 2;
  const bottomEdge = topEdge + (viewport?.height || win.innerHeight) - margin * 2;
  return {leftEdge, topEdge, rightEdge, bottomEdge};
}

export function markDraggablePopupHead(panel, titleLabel = '팝업') {
  const head = panel?.querySelector('.popup-head');
  if (!head || head.dataset.popupDrag) return;
  head.dataset.popupDrag = 'true';
  head.tabIndex = 0;
  head.setAttribute('role', 'group');
  head.setAttribute('aria-label', `${titleLabel} 제목 표시줄, 끌거나 방향키로 옮기고 Home으로 처음 자리`);
  head.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Home');
  head.title = '끌어서 옮기기 · 두 번 누르면 처음 자리';
}

const validPlace = place => Boolean(place) && Number.isFinite(place.left) && Number.isFinite(place.top);
const validSize = value => Number.isFinite(value) && value >= 200;
const VALID_TABS = new Set(['schedule', 'news', 'explore']);

// These controls only expose current game commands. They never mutate a save.
// 통합 팝업은 머리줄을 끌어 옮기고, 우측 하단 모서리를 끌어 크기를 조절한다. 마지막 자리·크기는 기기에 남긴다.
export function bindScenePopovers(root) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const events = new win.AbortController();
  const opts = {signal: events.signal};
  let active = null, drag = null, resize = null, rememberedTab = 'news';
  let schedFilter = 'all', schedSelectedId = null;
  // 되풀이되는 정기 일정(화덕 교대 · 소식배 등)은 기본으로 접어 둔다. 꺼 두면 오늘 것도 격자에 나오지 않는다. 켠 선택은 기기에 남긴다.
  const SCHED_DAILY_KEY = 'npsc:tower:sched-daily';
  let schedDaily = (() => { try { return win.localStorage?.getItem(SCHED_DAILY_KEY) === '1'; } catch { return false; } })();
  // 일정표 보기(주간 · 월간)는 기기에 남긴다.
  const SCHED_VIEW_KEY = 'npsc:tower:sched-view';
  let schedView = (() => { try { return win.localStorage?.getItem(SCHED_VIEW_KEY) === 'month' ? 'month' : 'week'; } catch { return 'week'; } })();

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
  function savedSize(kind) {
    const entry = savedPlaces()[kind];
    return {
      width: validSize(entry?.width) ? entry.width : null,
      height: validSize(entry?.height) ? entry.height : null,
    };
  }
  function savePlace(kind, place) {
    try {
      const all = savedPlaces();
      const prev = all[kind] && typeof all[kind] === 'object' ? all[kind] : {};
      const kept = {};
      if (validSize(prev.width)) kept.width = Math.round(prev.width);
      if (validSize(prev.height)) kept.height = Math.round(prev.height);
      if (place) all[kind] = {...kept, left: Math.round(place.left), top: Math.round(place.top)};
      else if (Object.keys(kept).length) all[kind] = kept;
      else delete all[kind];
      win.localStorage?.setItem(storeKey(), JSON.stringify(all));
    } catch { /* 저장소가 막혀도 이번에 옮긴 자리는 열려 있는 동안 그대로 쓴다. */ }
  }
  function saveSize(kind, size) {
    try {
      const all = savedPlaces();
      const prev = all[kind] && typeof all[kind] === 'object' ? all[kind] : {};
      const next = {...prev};
      if (size && validSize(size.width)) next.width = Math.round(size.width);
      else delete next.width;
      if (size && validSize(size.height)) next.height = Math.round(size.height);
      else delete next.height;
      if (Object.keys(next).length) all[kind] = next;
      else delete all[kind];
      win.localStorage?.setItem(storeKey(), JSON.stringify(all));
    } catch { /* 저장소가 막혀도 이번 크기는 열려 있는 동안 그대로 쓴다. */ }
  }

  const markHead = panel => markDraggablePopupHead(panel, '소식 · 둘러보기');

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
    for (const btn of box.querySelectorAll('[data-sched-view]')) btn.setAttribute('aria-pressed', String(btn.dataset.schedView === schedView));
    for (const pane of box.querySelectorAll('[data-sched-view-panel]')) pane.hidden = pane.dataset.schedViewPanel !== schedView;

    let visibleIds = [];
    for (const chip of box.querySelectorAll('[data-sched-pick]')) {
      const kindOk = schedFilter === 'all' || chip.dataset.schedKind === schedFilter;
      // 「정기 일정」만 골라 볼 때는 체크와 상관없이 보인다.
      const dailyOk = schedDaily || schedFilter === 'schedule' || chip.dataset.recurring !== 'true';
      const show = kindOk && dailyOk;
      chip.hidden = !show;
      // 고른 일정은 지금 보는 격자(주간 · 월간) 안의 것이어야 한다.
      if (show && !chip.closest('[data-sched-view-panel][hidden]')) visibleIds.push(chip.dataset.schedPick);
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
    animateClosingGhost(panel);
    if (panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
    panel.classList.remove('is-open', 'is-kept');
    if (!panel.showPopover) panel.hidden = true;
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) hubTrigger()?.focus({preventScroll: true});
  }

  const viewportEdges = () => popoverViewportEdges(win);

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
    const stored = savedSize(kind);
    const rawWidth = resize?.kind === kind ? resize.width : (stored.width ?? POPUP_DEFAULT_WIDTH);
    const rawHeight = resize?.kind === kind ? resize.height : stored.height;
    const width = clampPopupWidth(rawWidth, {leftEdge, rightEdge});
    markHead(panel);
    const moved = resize?.kind === kind ? resize.place : drag?.kind === kind ? drag.place : savedPlace(kind);
    if (moved) {
      const place = clampPopupPlace(moved, {leftEdge, topEdge, rightEdge, bottomEdge, width});
      const height = clampPopupHeight(rawHeight, {topEdge, bottomEdge, top: place.top});
      Object.assign(panel.style, {
        width: width + 'px',
        height: height ? height + 'px' : '',
        left: place.left + 'px',
        top: place.top + 'px',
        maxHeight: Math.max(0, bottomEdge - place.top) + 'px',
      });
      return;
    }
    const below = anchor.bottom + 6;
    const naturalHeight = panel.scrollHeight;
    const above = trigger.getBoundingClientRect().top - 6;
    const lowTrigger = trigger.getBoundingClientRect().top > (topEdge + bottomEdge) / 2;
    const top = (lowTrigger || bottomEdge - below < Math.min(200, naturalHeight)) && above - topEdge > bottomEdge - below
      ? Math.max(topEdge, above - Math.min(naturalHeight, above - topEdge))
      : Math.max(topEdge, Math.min(below, bottomEdge - 80));
    const height = clampPopupHeight(rawHeight, {topEdge, bottomEdge, top});
    Object.assign(panel.style, {
      width: width + 'px',
      height: height ? height + 'px' : '',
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

  // 머리줄 끌기 · 우측 하단 모서리 크기 조절.
  root.addEventListener('pointerdown', event => {
    if (!active || event.button !== 0) return;
    const corner = event.target.closest?.('[data-popup-resize]');
    if (corner && active.panel.contains(corner)) {
      const box = active.panel.getBoundingClientRect();
      resize = {
        kind: active.kind, pointer: event.pointerId,
        startX: event.clientX, startY: event.clientY,
        startLeft: box.left, startTop: box.top, startWidth: box.width, startHeight: box.height,
        width: box.width, height: box.height, place: {left: box.left, top: box.top}, moved: false, corner,
      };
      corner.setPointerCapture?.(event.pointerId);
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
      const dx = event.clientX - resize.startX, dy = event.clientY - resize.startY;
      if (!resize.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      resize.moved = true;
      active?.panel.classList.add('is-resizing');
      const {leftEdge, topEdge, rightEdge, bottomEdge} = viewportEdges();
      const w = clampPopupWidth(resize.startWidth + dx, {leftEdge, rightEdge});
      const hVal = clampPopupHeight(resize.startHeight + dy, {topEdge, bottomEdge, top: resize.startTop});
      resize.width = w;
      resize.height = hVal;
      resize.place = {left: Math.min(resize.startLeft, rightEdge - w), top: resize.startTop};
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
      const {kind, moved, corner} = resize;
      corner.releasePointerCapture?.(event.pointerId);
      active?.panel.classList.remove('is-resizing');
      if (moved && active?.kind === kind) {
        const box = active.panel.getBoundingClientRect();
        saveSize(kind, {width: box.width, height: box.height});
        if (savedPlace(kind)) savePlace(kind, {left: box.left, top: box.top});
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
    const corner = event.target.closest?.('[data-popup-resize]');
    if (active && corner && active.panel.contains(corner)) {
      saveSize(active.kind, null);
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
    const corner = event.target.closest?.('[data-popup-resize]');
    if (corner && event.target === corner && active.panel.contains(corner)) {
      const {leftEdge, topEdge, rightEdge, bottomEdge} = viewportEdges();
      if (event.key === 'Home') { event.preventDefault(); saveSize(active.kind, null); position(); return; }
      const step = event.shiftKey ? 64 : 24;
      const delta = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[event.key];
      if (!delta) return;
      event.preventDefault();
      const box = active.panel.getBoundingClientRect();
      const nextW = clampPopupWidth(box.width + delta[0], {leftEdge, rightEdge});
      const nextH = delta[1] ? clampPopupHeight(box.height + delta[1], {topEdge, bottomEdge, top: box.top}) : savedSize(active.kind).height;
      saveSize(active.kind, {width: nextW, height: nextH});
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
      try { win.localStorage?.setItem(SCHED_DAILY_KEY, schedDaily ? '1' : '0'); } catch { /* 저장소가 막혀도 열려 있는 동안은 그대로 쓴다. */ }
      applyScheduleState(active.panel);
      position();
    }
  }, opts);

  root.addEventListener('click', event => {
    const trigger = event.target.closest('[data-scene-popup]');
    if (trigger && !trigger.disabled) { event.preventDefault(); open(trigger); return; }
    if (!active?.panel.contains(event.target)) return;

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
    // 일정표 보기(주간 · 월간)
    const viewBtn = event.target.closest('[data-sched-view]');
    if (viewBtn) {
      event.preventDefault();
      schedView = viewBtn.dataset.schedView === 'month' ? 'month' : 'week';
      try { win.localStorage?.setItem(SCHED_VIEW_KEY, schedView); } catch { /* 저장소가 막혀도 열려 있는 동안은 그대로 쓴다. */ }
      applyScheduleState(active.panel);
      position();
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
