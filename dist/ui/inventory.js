import {dsIcon, dsSearch, escapeHTML as h} from './shared.js';
import {itemPage} from './item-pages.js';
import {enhancePips, gearFrameAttr} from './gear-frame.js';
import {gameNumber} from './play-motion.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {INVENTORY_CATEGORIES,INVENTORY_PURPOSES,INVENTORY_SORTS,inventoryEntries,filterInventory,defaultInventoryDirection} from '../game/inventory.js';
import {itemSubcategoryLabel} from '../game/equipment.js';

export const freshInventoryOptions=()=>({subcategory:'all',purposes:[],direction:null,layout:'grid',filterOpen:false});
export function inventoryControl(options,key,value) {
  const next={...freshInventoryOptions(),...options};
  if(key==='subcategory') next.subcategory=value || 'all';
  if(key==='purpose' && INVENTORY_PURPOSES.some(p=>p.id===value)) next.purposes=[...new Set([...next.purposes,value])];
  if(key==='toggle-purpose' && INVENTORY_PURPOSES.some(p=>p.id===value)) {
    next.purposes=next.purposes.includes(value) ? next.purposes.filter(p=>p!==value) : [...next.purposes,value];
  }
  if(key==='remove-purpose') next.purposes=next.purposes.filter(p=>p!==value);
  if(key==='direction') next.direction=value==='asc' ? 'asc' : 'desc';
  if(key==='layout') next.layout=value==='list' ? 'list' : 'grid';
  if(key==='sort') next.direction=defaultInventoryDirection(value);
  if(key==='toggle-filter') next.filterOpen=!next.filterOpen;
  return next;
}
const option=(value,label,selected)=>`<option value="${h(value)}"${selected===value ? ' selected' : ''}>${h(label)}</option>`;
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
  const b=item.browse,enh=item.enhancement?.level ? '+'+item.enhancement.level : '';
  const detail=b.weaponType
    ? [itemSubcategoryLabel(item,b.subcategory),b.distinction].filter(Boolean).join(' · ')
    : [b.distinction,b.summary!==b.distinction && b.summary].filter(Boolean).join(' · ');
  const priceText=b.sellable ? formatCompactMoney(b.price) : '판매 불가';
  const priceHTML=b.sellable && b.price>0
    ? `<span class="kit-price">${renderMoney(b.price)}</span>`
    : `<span class="kit-price is-blocked">판매 불가</span>`;
  const badgeText=[b.equipped && '장착 중',item.gearTier,enh].filter(Boolean).join(' · ');
  const label=[item.name,detail,badgeText,item.quantity+'개','개당 '+priceText].filter(Boolean).join(' · ');
  // 우상단 뱃지는 상태 1개(장착 중 / 사용)만 두고, 등급과 강화(+N)는 이름 앞뒤로 인라인 배치해 셀 높이를 고정한다.
  const statusBadge=b.equipped
    ? '<span class="ds-badge ds-badge--status kit-inv-badge is-eq" data-tone="info"><em>장착 중</em></span>'
    : b.available ? '<span class="ds-badge ds-badge--status kit-inv-badge is-ready" data-tone="success">사용</span>' : '';
  const tierPrefix=item.gearTier ? `<span class="kit-name-tier">${h(item.gearTier)}</span>` : '';
  const enhSuffix=enh ? `<span class="kit-name-enh dossier-mono">${h(enh)}</span>` : '';
  return `<button type="button" class="kit-inventory-row"${gearFrameAttr(item.gearTier)} data-act="kit-item" data-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" aria-pressed="${item.id===selectedId}" aria-label="${h(label)}" title="${h(label)}">
    <span class="kit-inventory-head">
      <span class="kit-inventory-ico"><img class="kit-inventory-art" src="${h(item.icon)}" width="32" height="32" alt="" draggable="false"></span>${enhancePips(item.enhancement?.level)}
      ${statusBadge ? `<span class="kit-inventory-badges">${statusBadge}</span>` : ''}
    </span>
    <span class="kit-inventory-copy"><span class="kit-inventory-title">${tierPrefix}<strong>${h(item.name)}</strong>${enhSuffix}${statusBadge ? `<span class="kit-inventory-inline-badges">${statusBadge}</span>` : ''}</span><small>${h(detail)}</small></span>
    <span class="kit-inventory-amount">${priceHTML}<b class="kit-tile-own dossier-mono"><span class="sr-only">보유 </span>×${gameNumber('item:'+item.id,item.quantity)}</b></span>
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
  const usableCount=filterInventory(rows,{...filters,usableOnly:true}).length;
  const extraCount=(opts.subcategory!=='all' ? 1 : 0)+opts.purposes.length;
  const active=category!=='all' || extraCount>0 || Boolean(search) || Boolean(usableOnly);

  // Row 1: Category chips (30px) + List/Grid segmented switch (30px)
  const categoryButton=(key,label,n)=>`<button type="button" class="ds-chip kit-cat-chip" data-act="kit-category" data-id="${key}" aria-pressed="${category===key}"><span>${h(label)}</span><b class="ds-chip__count dossier-mono">${n}</b></button>`;
  const topRow=`<div class="ds-toolbar kit-inventory-top">
    <div class="ds-chip-group kit-cat-filters kit-inventory-categories" role="group" aria-label="가방 분류">${categoryButton('all','전체',categoryRows.length)}${INVENTORY_CATEGORIES.map(c=>categoryButton(c.id,c.label,count(categoryRows,'category',c.id))).join('')}</div>
    <div class="ds-segmented ds-segmented--sm kit-inventory-layout kit-seg-group" role="group" aria-label="가방 보기 방식">${[['list','목록'],['grid','격자']].map(([key,label])=>`<button type="button" class="ds-segmented__item kit-seg-btn" data-act="kit-inventory-layout" data-id="${key}" aria-pressed="${opts.layout===key}">${label}</button>`).join('')}</div>
  </div>`;

  // Row 2: All 5 toolbar controls locked to exact 30px height (sm input/select/btn + md 30px chips)
  const sortSelect=`<select class="ds-select ds-select--sm kit-inventory-sort-select" data-inventory-control="sort" aria-label="정렬 기준">${INVENTORY_SORTS.map(([key,label])=>option(key,'정렬 · '+label,sort)).join('')}</select>`;
  const dirBtn=`<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm kit-inventory-dir-btn dossier-mono" data-act="kit-inventory-direction" data-inventory-control="direction" data-id="${direction==='asc' ? 'desc' : 'asc'}" aria-label="정렬 순서 전환 · 현재 ${direction==='asc' ? '오름차순' : '내림차순'}" title="${direction==='asc' ? '오름차순 (클릭해 내림차순으로 전환)' : '내림차순 (클릭해 오름차순으로 전환)'}">${dsIcon('arrows-sort',{size:'xs'})}<span>${direction==='asc' ? '오름' : '내림'}</span></button>`;
  const filterTrigger=`<button type="button" class="ds-chip kit-cat-chip kit-inventory-filter-btn" data-act="kit-inventory-filter-toggle" aria-expanded="${Boolean(opts.filterOpen)}" aria-pressed="${Boolean(opts.filterOpen || extraCount)}"><span>세부·용도 필터</span>${extraCount ? `<em class="ds-badge ds-badge--count kit-filter-badge dossier-mono" data-tone="accent">${extraCount}</em>` : ''}<span class="kit-filter-caret" aria-hidden="true">${dsIcon(opts.filterOpen ? 'chevron-up' : 'chevron-down', {size: 'xs'})}</span></button>`;
  const searchBar=`<div class="ds-toolbar ds-filter-bar kit-search-bar kit-inventory-search" role="search" aria-label="가방 검색">
    ${dsSearch({value: search, placeholder: '이름·용도 검색 · 예: 마나 회복', label: '가방 이름·용도 검색', inputClass: 'kit-search-input', attrs: 'data-kit-search'})}
    <div class="ds-filter-bar__end kit-inventory-tools">
      <button type="button" class="ds-chip kit-cat-chip kit-usable-toggle" data-act="kit-usable-only" aria-pressed="${Boolean(usableOnly)}"><span>사용 가능</span><b class="ds-chip__count dossier-mono">${usableCount}</b></button>
      <div class="ds-control-group kit-inventory-sort-group">${sortSelect}${dirBtn}</div>
      ${filterTrigger}
    </div>
  </div>`;

  // Expandable Filter Tray (Subcategory chips + Purpose multi-select chips)
  const subChips=activeCategory?.subs?.length
    ? `<div class="kit-tray-row" role="group" aria-label="세부 분류"><span class="kit-tray-label">세부 분류</span><div class="ds-chip-group kit-tray-chips"><button type="button" class="ds-chip ds-chip--sm kit-cat-chip" data-act="kit-inventory-sub" data-id="all" aria-pressed="${opts.subcategory==='all'}"><span>전체</span></button>${activeCategory.subs.map(s=>`<button type="button" class="ds-chip ds-chip--sm kit-cat-chip" data-act="kit-inventory-sub" data-id="${h(s)}" aria-pressed="${opts.subcategory===s}"><span>${h(s)}</span><b class="ds-chip__count dossier-mono">${count(subRows,'subcategory',s)}</b></button>`).join('')}</div></div>`
    : '';
  const purposeTrayChips=`<div class="kit-tray-row" role="group" aria-label="용도 다중 선택"><span class="kit-tray-label">용도 다중</span><div class="ds-chip-group kit-tray-chips">${INVENTORY_PURPOSES.map(p=>{
    const on=opts.purposes.includes(p.id);
    const n=count(purposeRows,'purpose',p.id);
    return `<button type="button" class="ds-chip ds-chip--sm kit-cat-chip" data-act="kit-purpose-toggle" data-id="${p.id}" aria-pressed="${on}"><span>${h(p.label)}</span><b class="ds-chip__count dossier-mono">${n}</b></button>`;
  }).join('')}</div></div>`;
  const filterTray=opts.filterOpen ? `<div class="kit-inventory-tray">${subChips}${purposeTrayChips}</div>` : '';

  // Compact Active Filter & Result Count Strip
  const activePills=[
    opts.subcategory!=='all' ? `<button type="button" class="ds-chip ds-chip--sm kit-active-pill" data-act="kit-inventory-sub" data-id="all" aria-pressed="true" aria-label="세부 분류 ${h(opts.subcategory)} 해제">세부: ${h(opts.subcategory)} <span aria-hidden="true">×</span></button>` : '',
    ...opts.purposes.map(id=>{
      const label=INVENTORY_PURPOSES.find(p=>p.id===id)?.label || id;
      return `<button type="button" class="ds-chip ds-chip--sm kit-active-pill" data-act="kit-purpose-remove" data-id="${id}" aria-pressed="true" aria-label="${h(label)} 필터 해제">${h(label)} <span aria-hidden="true">×</span></button>`;
    }),
  ].filter(Boolean).join('');
  const resultStrip=`<div class="kit-inventory-results">
    <div class="kit-inventory-results-left">
      <span class="kit-inventory-count dossier-mono" role="status" aria-live="polite">${visible.length}종 / 전체 ${rows.length}종</span>
      ${activePills}
    </div>
    ${active ? '<button type="button" class="ds-btn ds-btn--ghost ds-btn--xs kit-inventory-reset" data-act="kit-inventory-reset">필터 초기화</button>' : ''}
  </div>`;

  const page=itemPage('field-bag',visible,{filter:[category,opts.subcategory,opts.purposes,search,usableOnly,sort,direction],selectedId:selectedItem,label:'가방 물품'});
  const selected=visible.find(i=>i.id===selectedItem) || (globalThis.document?.documentElement?.dataset?.visualTheme==='d3' ? page.items[0] : null) || null;
  const list=visible.length ? `<div class="kit-inventory-items" data-layout="${opts.layout}" role="group" aria-label="가방 물품">${page.items.map(i=>inventoryRow(i,selected?.id,opts.layout)).join('')}</div>`
    : `<div class="ds-empty ds-empty--compact kit-empty" data-empty-art="${rows.length ? 'magnifier' : 'shelf'}"><p>${rows.length ? '조건에 맞는 물품이 없어.' : '가방이 비어 있어.'}</p>${active ? '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary" data-act="kit-inventory-reset">필터 초기화</button>' : ''}</div>`;
  const recentNote=sort==='recent' && visible.some(i=>i.browse.recent<0) ? '<p class="kit-inventory-note">획득 시점을 알 수 없는 예전 물품은 마지막에 표시돼.</p>' : '';
  const scrollFilter=JSON.stringify([category,opts.subcategory,opts.purposes,search,usableOnly,sort,direction,opts.layout,page.page]);
  return `<section class="kit-inventory" aria-label="가방 찾기" data-inventory-scope="${h(state.id)}" data-inventory-filter="${h(scrollFilter)}">${topRow}${searchBar}${filterTray}${resultStrip}${recentNote}<div class="kit-bag-split"><div class="kit-inventory-shelf"><div class="kit-bag-grid-scroll">${list}</div>${page.controls}</div>${selected ? detailDock(model,selected) : '<aside class="kit-bag-placeholder"><p>물품을 선택하면 상세 정보를 볼 수 있어.</p></aside>'}</div></section>`;
}
