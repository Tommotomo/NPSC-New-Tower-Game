import {escapeHTML as h} from './shared.js';

export const ITEM_PAGE_SIZE = 40;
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
  const button=(step,text,disabled)=>`<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary" data-act="item-page" data-item-page="${h(key)}" data-item-page-step="${step}" aria-label="${h(label)} ${text} 페이지"${disabled ? ' disabled' : ''}>${text}</button>`;
  const controls=entry.last ? `<nav class="item-page-controls" data-item-page-controls="${h(key)}" aria-label="${h(label)} 페이지">${button(-1,'이전',entry.page===0)}<span aria-live="polite">${start+1}–${end} / ${items.length}<small>${entry.page+1} / ${entry.last+1}쪽</small></span>${button(1,'다음',entry.page===entry.last)}</nav>` : '';
  return {items:items.slice(start,end),controls,page:entry.page,start,end,total:items.length};
}
