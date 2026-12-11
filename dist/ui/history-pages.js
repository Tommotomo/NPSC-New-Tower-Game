import {escapeHTML as h} from './shared.js';

export const HISTORY_PAGE_SIZE = 10;
// This is display state only. Save records and recall/memory inputs stay intact.
const lists = new Map();
let version = 0;
export const historyPageVersion = () => version;
const more = (key, entry) => entry.visible < entry.items.length
  ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary cb-link" data-act="history-more" data-history-key="${h(key)}">기록 10개 더 보기</button>` : '';

export function historyList(key, owner, items, render, {tag = 'div', className = ''} = {}) {
  const previous = lists.get(key);
  const entry = {owner, items, render, visible: previous?.owner === owner ? previous.visible : HISTORY_PAGE_SIZE};
  lists.set(key, entry);
  return `<div data-history-list="${h(key)}"><${tag} class="${h(className)}" data-history-rows>${items.slice(0, entry.visible).map(render).join('')}</${tag}>${more(key, entry)}</div>`;
}

export function bindHistoryPages(root) {
  root.addEventListener('click', event => {
    const button = event.target.closest?.('[data-act="history-more"]');
    if (!button) return;
    const entry = lists.get(button.dataset.historyKey);
    const host = button.closest('[data-history-list]');
    if (!entry || !host) return;
    const rows = host.querySelector('[data-history-rows]');
    const before = entry.visible;
    entry.visible += HISTORY_PAGE_SIZE;
    version++;
    rows.insertAdjacentHTML('beforeend', entry.items.slice(before, entry.visible).map(entry.render).join(''));
    if (entry.visible >= entry.items.length) queueMicrotask(() => button.remove());
    if (!button.dataset.historyAuto) {
      const next = rows.children[before];
      (next?.querySelector('summary,button') || next)?.focus?.({preventScroll:true});
    }
  });
  // A captured scroll also works inside nested notebook columns and floating
  // windows. Opening a list keeps exactly ten rows until the reader scrolls.
  let frame = null;
  let scrollIntentUntil = 0;
  const intend = () => { scrollIntentUntil = Date.now() + 700; };
  root.addEventListener('wheel', intend, {passive:true,capture:true});
  root.addEventListener('touchmove', intend, {passive:true,capture:true});
  root.addEventListener('keydown', event => {
    if (['PageDown','End','ArrowDown',' '].includes(event.key)) intend();
  }, true);
  root.addEventListener('pointerdown', event => {
    if (event.target.closest?.('[role="scrollbar"]')) intend();
  }, true);
  const scrollers = new Set();
  root.addEventListener('scroll', event => {
    if (Date.now() > scrollIntentUntil) return;
    scrollers.add(event.target);
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      for (const scroller of scrollers) {
        if (!scroller?.querySelectorAll) continue;
        const bounds = scroller.getBoundingClientRect?.() || {top:0,bottom:innerHeight};
        for (const button of scroller.querySelectorAll('[data-act="history-more"],[data-act="journal-more"],[data-act="journal-mail-more"]')) {
          if (!button.getClientRects().length) continue;
          const rect = button.getBoundingClientRect();
          if (rect.top > Math.min(innerHeight, bounds.bottom) + 120) continue;
          scrollIntentUntil = 0;
          button.dataset.historyAuto = 'true';
          button.click();
          delete button.dataset.historyAuto;
        }
      }
      scrollers.clear();
    });
  }, true);
}
