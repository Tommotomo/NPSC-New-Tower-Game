import {DS_PAGINATION_MAX_NUMBERS, dsPagination, dsPaginationSlots} from './shared.js';

export const ITEM_PAGE_SIZE = 40;
export const ITEM_PAGE_MAX_NUMBERS = DS_PAGINATION_MAX_NUMBERS;
export const paginationSlots = dsPaginationSlots;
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
  const controls = entry.last ? dsPagination({
    current: entry.page,
    total: totalPages,
    maxNumbers: ITEM_PAGE_MAX_NUMBERS,
    label,
    action: 'item-page',
    dataPrefix: 'item-page',
    key,
    className: 'item-page-controls',
    liveSummary: `${start+1}–${end} / ${items.length} (${entry.page+1} / ${totalPages}쪽)`,
  }) : '';
  return {items:items.slice(start,end),controls,page:entry.page,start,end,total:items.length};
}
