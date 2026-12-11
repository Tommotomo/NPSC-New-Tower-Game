import {escapeHTML as h} from './shared.js';
import {itemPage} from './item-pages.js';
import {gameNumber} from './play-motion.js';
import {formatMoney} from '../game/currency.js';
import {INVENTORY_CATEGORIES,INVENTORY_PURPOSES,INVENTORY_SORTS,inventoryEntries,filterInventory,defaultInventoryDirection} from '../game/inventory.js';

export const freshInventoryOptions=()=>({subcategory:'all',purposes:[],direction:null,layout:'list'});
export function inventoryControl(options,key,value) {
  const next={...freshInventoryOptions(),...options};
  if(key==='subcategory') next.subcategory=value;
  if(key==='purpose' && INVENTORY_PURPOSES.some(p=>p.id===value)) next.purposes=[...new Set([...next.purposes,value])];
  if(key==='remove-purpose') next.purposes=next.purposes.filter(p=>p!==value);
  if(key==='direction') next.direction=value==='asc' ? 'asc' : 'desc';
  if(key==='layout') next.layout=value==='grid' ? 'grid' : 'list';
  if(key==='sort') next.direction=defaultInventoryDirection(value);
  return next;
}
const option=(value,label,selected)=>`<option value="${h(value)}"${selected===value ? ' selected' : ''}>${h(label)}</option>`;
const select=(key,label,options)=>`<label class="kit-inventory-select"><span>${h(label)}</span><select data-inventory-control="${key}" aria-label="${h(label)}">${options}</select></label>`;
const count=(rows,key,value)=>rows.filter(i=>key==='purpose' ? i.browse.purposes.includes(value) : i.browse[key]===value).length;
const scrollPositions=new Map();
export function bindInventoryScroll(doc) {
  doc.addEventListener('scroll',({target})=>{
    if(!target.matches?.('.kit-bag-grid-scroll')) return;
    const host=target.closest('[data-inventory-scope]');
    if(!host) return;
    if(scrollPositions.size>32) scrollPositions.delete(scrollPositions.keys().next().value);
    scrollPositions.set(host.dataset.inventoryScope,{filter:host.dataset.inventoryFilter,top:target.scrollTop});
  },true);
}
export function restoreInventoryScroll(root) {
  const host=root.querySelector('[data-inventory-scope]');
  const saved=host && scrollPositions.get(host.dataset.inventoryScope);
  const scroller=host?.querySelector('.kit-bag-grid-scroll');
  if(!scroller) return;
  const filter=host.dataset.inventoryFilter,top=saved?.filter===filter ? saved.top : 0;
  scroller.scrollTop=top;
  // A reopening window finishes its layout on the next frame.
  if(typeof requestAnimationFrame==='function') requestAnimationFrame(()=>{
    if(scroller.isConnected && host.dataset.inventoryFilter===filter) scroller.scrollTop=top;
  });
}

function inventoryRow(item,selectedId,layout) {
  const b=item.browse,enh=item.enhancement?.level ? ' +'+item.enhancement.level : '';
  const detail=[b.distinction,b.summary!==b.distinction && b.summary].filter(Boolean).join(' · ');
  const price=b.sellable ? formatMoney(b.price) : '판매 불가';
  const badges=[b.equipped && '장착 중',item.gearTier,enh.trim()].filter(Boolean).join(' · ');
  const label=[item.name,detail,badges,item.quantity+'개','개당 '+price].filter(Boolean).join(' · ');
  return `<button type="button" class="kit-inventory-row" data-act="kit-item" data-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" aria-pressed="${item.id===selectedId}" aria-label="${h(label)}" title="${h(label)}">
    <img class="kit-inventory-art" src="${h(item.icon)}" width="32" height="32" alt="" draggable="false">
    <span class="kit-inventory-copy"><span class="kit-inventory-title"><strong>${h(item.name)}</strong>${badges ? `<em>${h(badges)}</em>` : ''}</span><small>${h(detail)}</small></span>
    <span class="kit-inventory-amount"><b>×${gameNumber("item:"+item.id,item.quantity)}</b><small>${h(price)}</small></span>
  </button>`;
}

export function inventoryPane(state,model,{category='all',selectedItem=null,search='',usableOnly=false,sort='default',inventory={}}={},detailDock) {
  const opts={...freshInventoryOptions(),...inventory};
  if(!INVENTORY_CATEGORIES.some(c=>c.id===category)) category='all';
  if(!INVENTORY_SORTS.some(([key])=>key===sort)) sort='default';
  opts.purposes=opts.purposes.filter(p=>INVENTORY_PURPOSES.some(x=>x.id===p));
  const activeCategory=INVENTORY_CATEGORIES.find(c=>c.id===category);
  if(!activeCategory?.subs.includes(opts.subcategory)) opts.subcategory='all';
  const direction=opts.direction || defaultInventoryDirection(sort);
  const rows=inventoryEntries(state,model);
  const filters={...opts,category,search,usableOnly,sort,direction};
  const visible=filterInventory(rows,filters);
  const categoryRows=filterInventory(rows,{...filters,category:'all',subcategory:'all'});
  const subRows=filterInventory(rows,{...filters,subcategory:'all'});
  const purposeRows=filterInventory(rows,{...filters,purposes:[]});
  const categoryButton=(key,label,n)=>`<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="${key}" aria-pressed="${category===key}"><span>${h(label)}</span><b>${n}</b></button>`;
  const categories=`<div class="kit-cat-filters kit-inventory-categories" role="group" aria-label="가방 분류">${categoryButton('all','전체',categoryRows.length)}${INVENTORY_CATEGORIES.map(c=>categoryButton(c.id,c.label,count(categoryRows,'category',c.id))).join('')}</div>`;
  const sub=select('subcategory','세부 분류',option('all','전체',opts.subcategory)+(activeCategory?.subs || []).map(s=>option(s,`${s} (${count(subRows,'subcategory',s)})`,opts.subcategory)).join(''));
  const purpose=select('purpose','용도 추가',option('','용도 선택','')+INVENTORY_PURPOSES.filter(p=>!opts.purposes.includes(p.id)).map(p=>option(p.id,`${p.label} (${count(purposeRows,'purpose',p.id)})`,'')).join(''));
  const sortMenu=select('sort','정렬',INVENTORY_SORTS.map(([key,label])=>option(key,label,sort)).join(''));
  const sortDirection=select('direction','순서',option('asc','오름차순',direction)+option('desc','내림차순',direction));
  const active=category!=='all' || opts.subcategory!=='all' || opts.purposes.length || search || usableOnly;
  const purposeChips=opts.purposes.map(id=>`<button type="button" class="kit-cat-chip" data-act="kit-purpose-remove" data-id="${id}" aria-label="${h(INVENTORY_PURPOSES.find(p=>p.id===id).label)} 필터 해제">${h(INVENTORY_PURPOSES.find(p=>p.id===id).label)} <span aria-hidden="true">×</span></button>`).join('');
  const searchBar=`<div class="kit-search-bar kit-inventory-search" role="search" aria-label="가방 검색"><input type="search" class="kit-search-input" data-kit-search value="${h(search)}" placeholder="이름·용도 검색 · 예: 마나 회복" aria-label="가방 이름·용도 검색"><button type="button" class="kit-cat-chip" data-act="kit-usable-only" aria-pressed="${Boolean(usableOnly)}">지금 사용 가능</button></div>`;
  const controls=`<div class="kit-inventory-filters">${sub}${purpose}${sortMenu}${sortDirection}</div>
    <div class="kit-inventory-results"><span role="status" aria-live="polite">${visible.length}종 / 전체 ${rows.length}종</span>${active ? '<button type="button" class="kit-inventory-reset" data-act="kit-inventory-reset">필터 초기화</button>' : ''}
      <div class="kit-inventory-layout" role="group" aria-label="가방 보기 방식">${[['list','목록'],['grid','격자']].map(([key,label])=>`<button type="button" class="kit-cat-chip" data-act="kit-inventory-layout" data-id="${key}" aria-pressed="${opts.layout===key}">${label}</button>`).join('')}</div></div>
    ${purposeChips ? `<div class="kit-inventory-purposes" role="group" aria-label="선택한 용도 · 하나 이상 일치">${purposeChips}<small>선택한 용도 중 하나 이상</small></div>` : ''}`;
  const page=itemPage('field-bag',visible,{filter:[category,opts.subcategory,opts.purposes,search,usableOnly,sort,direction],selectedId:selectedItem,label:'가방 물품'});
  const selected=visible.find(i=>i.id===selectedItem) || (globalThis.document?.documentElement?.dataset?.visualTheme==='d3' ? page.items[0] : null) || null;
  const list=visible.length ? `<div class="kit-inventory-items" data-layout="${opts.layout}" role="group" aria-label="가방 물품">${page.items.map(i=>inventoryRow(i,selected?.id,opts.layout)).join('')}</div>`
    : `<div class="kit-empty"><p>${rows.length ? '조건에 맞는 물품이 없어.' : '가방이 비어 있어.'}</p>${active ? '<button type="button" class="tower-btn secondary" data-act="kit-inventory-reset">필터 초기화</button>' : ''}</div>`;
  const recentNote=sort==='recent' && visible.some(i=>i.browse.recent<0) ? '<p class="kit-inventory-note">획득 시점을 알 수 없는 예전 물품은 마지막에 표시돼.</p>' : '';
  const scrollFilter=JSON.stringify([category,opts.subcategory,opts.purposes,search,usableOnly,sort,direction,opts.layout,page.page]);
  return `<section class="kit-inventory" aria-label="가방 찾기" data-inventory-scope="${h(state.id)}" data-inventory-filter="${h(scrollFilter)}">${searchBar}${categories}${controls}${recentNote}<div class="kit-bag-split"><div class="kit-inventory-shelf"><div class="kit-bag-grid-scroll">${list}</div>${page.controls}</div>${selected ? detailDock(model,selected) : '<aside class="kit-bag-placeholder"><p>물품을 선택하면 상세 정보를 볼 수 있어.</p></aside>'}</div></section>`;
}
