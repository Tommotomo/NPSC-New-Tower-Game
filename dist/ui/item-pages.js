import {dsIcon, escapeHTML as h} from './shared.js';

export const ITEM_PAGE_SIZE = 40;
export const ITEM_PAGE_MAX_NUMBERS = 5;
// Display state only: quantities, prices, and trade revisions stay in the game.
const pages = new Map();
let scope;

export function resetItemPages() { pages.clear(); scope=undefined; }
export function setItemPageScope(next) {
  if (scope !== next) { resetItemPages(); scope=next; }
}

export function stepItemPage(key, step) {
  const entry=pages.get(key);
  if (!entry || ![-1,1].includes(Number(step))) return false;
  const next=Math.max(0,Math.min(entry.last,entry.page+Number(step)));
  if (next===entry.page) return false;
  entry.page=next;
  return true;
}

export function setItemPage(key, page) {
  const entry=pages.get(key);
  const target=Number(page);
  if (!entry || !Number.isInteger(target)) return false;
  const next=Math.max(0,Math.min(entry.last,target));
  if (next===entry.page) return false;
  entry.page=next;
  return true;
}

// Compute 1-based page slots with at most `maxNumbers` (default 5) visible page numbers and 'ellipsis' markers.
export function paginationSlots(currentZeroBased, totalPages, maxNumbers = ITEM_PAGE_MAX_NUMBERS) {
  const total = Math.max(0, Math.floor(totalPages));
  if (total <= 1) return total === 1 ? [1] : [];
  const cap = Math.max(5, Math.floor(maxNumbers));
  if (total <= cap) return Array.from({length: total}, (_, i) => i + 1);
  const cur = Math.max(1, Math.min(total, Math.floor(currentZeroBased) + 1));
  const edgeSpan = cap - 1; // e.g. 4 numbers + last = 5 total numbers
  if (cur <= edgeSpan - 1) {
    return [...Array.from({length: edgeSpan}, (_, i) => i + 1), 'ellipsis', total];
  }
  if (cur >= total - (edgeSpan - 2)) {
    const start = total - edgeSpan + 1;
    return [1, 'ellipsis', ...Array.from({length: edgeSpan}, (_, i) => start + i)];
  }
  const midCount = cap - 2; // 1 + midCount + total = cap numbers
  const half = Math.floor(midCount / 2);
  const start = cur - half;
  return [1, 'ellipsis', ...Array.from({length: midCount}, (_, i) => start + i), 'ellipsis', total];
}

export function itemPage(key, items, {filter='', selectedId=null, label='물품'}={}) {
  const signature=JSON.stringify(filter);
  let entry=pages.get(key);
  if (!entry || entry.filter!==signature) {
    entry={filter:signature,page:0,selectedId:null,last:0};
    pages.set(key,entry);
  }
  // A direct item link opens its page. A trade keeps the existing page even
  // when quantities change or a sold-out item disappears from the list.
  if (selectedId && selectedId!==entry.selectedId) {
    const index=items.findIndex(item=>item.id===selectedId);
    if (index>=0) entry.page=Math.floor(index/ITEM_PAGE_SIZE);
  }
  entry.selectedId=selectedId;
  entry.last=Math.max(0,Math.ceil(items.length/ITEM_PAGE_SIZE)-1);
  entry.page=Math.min(entry.page,entry.last);
  const start=entry.page*ITEM_PAGE_SIZE, end=Math.min(items.length,start+ITEM_PAGE_SIZE);
  const totalPages = entry.last + 1;
  const prevBtn = `<button type="button" class="ds-page-nav ds-page-nav--prev" data-act="item-page" data-item-page="${h(key)}" data-item-page-step="-1" aria-label="${h(label)} 이전 페이지"${entry.page===0 ? ' disabled' : ''}>${dsIcon('chevron-left',{size:'xs'})}<span>이전</span></button>`;
  const nextBtn = `<button type="button" class="ds-page-nav ds-page-nav--next" data-act="item-page" data-item-page="${h(key)}" data-item-page-step="1" aria-label="${h(label)} 다음 페이지"${entry.page===entry.last ? ' disabled' : ''}><span>다음</span>${dsIcon('chevron-right',{size:'xs'})}</button>`;
  const slotsHTML = entry.last ? paginationSlots(entry.page, totalPages, ITEM_PAGE_MAX_NUMBERS).map(slot => {
    if (slot === 'ellipsis') return '<span class="ds-page-ellipsis" aria-hidden="true">⋯</span>';
    const current = slot - 1 === entry.page;
    return `<button type="button" class="ds-page-num${current ? ' is-current' : ''}" data-act="item-page" data-item-page="${h(key)}" data-item-page-index="${slot - 1}" aria-label="${h(label)} ${slot}페이지"${current ? ' aria-current="page"' : ''}>${slot}</button>`;
  }).join('') : '';
  const controls=entry.last ? `<nav class="item-page-controls ds-pagination" data-item-page-controls="${h(key)}" aria-label="${h(label)} 페이지">${prevBtn}<div class="ds-page-list">${slotsHTML}</div>${nextBtn}<span class="sr-only" aria-live="polite">${start+1}–${end} / ${items.length} (${entry.page+1} / ${totalPages}쪽)</span></nav>` : '';
  return {items:items.slice(start,end),controls,page:entry.page,start,end,total:items.length};
}
