import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_PAGE_MAX_NUMBERS,ITEM_PAGE_SIZE,itemPage,paginationSlots,setItemPage,stepItemPage,resetItemPages,setItemPageScope} from '../dist/ui/item-pages.js';
import {createGame} from '../dist/game/engine.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

test('item pages bound DOM rows, preserve order, clamp after removal, and reset on filters and slots',()=>{
  resetItemPages();setItemPageScope('first');
  const items=Array.from({length:237},(_,i)=>({id:'item-'+i}));
  let page=itemPage('bag',items,{filter:['all','']});
  assert.equal(ITEM_PAGE_SIZE,40);assert.equal(page.items.length,40);assert.equal(page.items[0],items[0]);
  assert.match(page.controls,/data-item-page-step="-1"[^>]* disabled/);
  assert.equal(stepItemPage('bag',1),true);page=itemPage('bag',items,{filter:['all','']});
  assert.equal(page.items[0],items[40]);assert.equal(page.end,80);
  for(let i=0;i<8;i++)stepItemPage('bag',1);
  page=itemPage('bag',items,{filter:['all','']});assert.equal(page.items.length,37);assert.equal(page.start,200);
  assert.equal(stepItemPage('bag',1),false);assert.equal(stepItemPage('bag',2),false);
  page=itemPage('bag',items.slice(0,195),{filter:['all','']});assert.equal(page.start,160);assert.equal(page.items.length,35);
  page=itemPage('bag',items,{filter:['material','needle']});assert.equal(page.start,0);
  stepItemPage('bag',1);setItemPageScope('second');page=itemPage('bag',items,{filter:['material','needle']});assert.equal(page.start,0);
  assert.equal(itemPage('empty',[]).controls,'');
});

test('direct selections open the correct page while unchanged selection and trade updates retain the current page',()=>{
  resetItemPages();
  const items=Array.from({length:83},(_,i)=>({id:'item-'+i,quantity:2}));
  let page=itemPage('sell',items,{selectedId:'item-81'});assert.equal(page.start,80);
  stepItemPage('sell',-1);page=itemPage('sell',items,{selectedId:'item-81'});assert.equal(page.start,40);
  items[81].quantity=1;page=itemPage('sell',items,{selectedId:'item-81'});assert.equal(page.start,40);
  page=itemPage('sell',items,{selectedId:'item-10'});assert.equal(page.start,0);
  assert.match(itemPage('escaped"',items,{label:'물품"<'}).controls,/data-item-page="escaped&quot;"/);
});

test('field and notebook render at most forty items, search the entire inventory, and keep sale pages after a trade',()=>{
  resetItemPages();
  const state=createGame({name:'목록 검사'});
  for(let i=0;i<60;i++)grantDynamicItem(state,{name:'검사 광석 '+String(i).padStart(3,'0'),category:'재료',subcategory:'광석',description:'판매와 목록 검사용 광석.',quantity:2});
  const count=(html,pattern)=>(html.match(pattern)||[]).length;
  let html=fieldKitPanel(state,'bag');assert.equal(count(html,/class="kit-inventory-row"/g),40);
  assert.match(html,/data-item-page="field-bag"/);
  stepItemPage('field-bag',1);html=fieldKitPanel(state,'bag');assert.match(html,/41–60 \/ 60/);
  const selected=fieldView(state).bag.at(-1);
  html=fieldKitPanel(state,'bag',{selectedItem:selected.id});
  assert.ok(count(html,/class="kit-inventory-row"/g)<=40);assert.match(html,/41–60 \/ 60/);assert.ok(html.includes('data-item-id="'+selected.id+'"'));
  html=fieldKitPanel(state,'bag',{search:selected.name});assert.equal(count(html,/class="kit-inventory-row"/g),1);assert.ok(html.includes(selected.name));
  html=renderStatusNotebook(state,'bag',{activeOnly:true});assert.equal(count(html,/class="sb-bag-slot"/g),40);
  stepItemPage('notebook-bag',1);html=renderStatusNotebook(state,'bag',{activeOnly:true});assert.match(html,/41–60 \/ 60/);
  html=fieldKitPanel(state,'shop',{shopId:'general',tradeMode:'sell'});assert.equal(count(html,/class="ds-tile kit-shop-tile[" ]/g),40);
  stepItemPage('field-sell',1);
  let model=fieldView(state);const offer=model.sellOffers[45];
  html=fieldKitPanel(state,'shop',{shopId:'general',tradeMode:'sell',selectedShopItem:offer.id});assert.match(html,/41–60 \/ 60/);
  performFieldAction(state,{type:'town-sell',id:offer.id,shopId:'general',shopPlace:model.shopPlace,tradeDay:model.tradeDay,expectedRevision:model.revision});
  html=fieldKitPanel(state,'shop',{shopId:'general',tradeMode:'sell',selectedShopItem:offer.id});
  assert.match(html,/41–60 \/ 60/);assert.equal(count(html,/class="ds-tile kit-shop-tile[" ]/g),20);
});

test('pagination renders prev, at most 5 page numbers with ellipsis, direct jump, and next',()=>{
  assert.equal(ITEM_PAGE_MAX_NUMBERS,5);
  assert.deepEqual(paginationSlots(0,3),[1,2,3]);
  assert.deepEqual(paginationSlots(2,5),[1,2,3,4,5]);
  assert.deepEqual(paginationSlots(0,6),[1,2,3,4,'ellipsis',6]);
  assert.deepEqual(paginationSlots(2,6),[1,2,3,4,'ellipsis',6]);
  assert.deepEqual(paginationSlots(3,6),[1,'ellipsis',3,4,5,6]);
  assert.deepEqual(paginationSlots(0,99),[1,2,3,4,'ellipsis',99]);
  assert.deepEqual(paginationSlots(49,99),[1,'ellipsis',49,50,51,'ellipsis',99]);
  assert.deepEqual(paginationSlots(98,99),[1,'ellipsis',96,97,98,99]);
  for (const total of [2,4,5,6,7,10,25,99]) {
    for (let p=0;p<total;p++) {
      const slots=paginationSlots(p,total);
      const nums=slots.filter(x=>typeof x==='number');
      assert.ok(nums.length<=5,`total=${total} p=${p} showed ${nums.length} numbers`);
      assert.ok(nums.includes(p+1),`total=${total} p=${p} missing current page`);
      assert.equal(nums[0],1);
      assert.equal(nums.at(-1),total);
    }
  }

  resetItemPages();
  const many=Array.from({length:400},(_,i)=>({id:'shop-'+i})); // 10 pages
  let page=itemPage('field-shop',many,{label:'상점 물품'});
  assert.equal((page.controls.match(/class="ds-page-num\b/g)||[]).length,5);
  assert.match(page.controls,/class="ds-page-nav ds-page-nav--prev"[^>]* disabled/);
  assert.match(page.controls,/data-item-page-index="0"[^>]* aria-current="page">1<\/button>/);
  assert.match(page.controls,/<span class="ds-page-ellipsis" aria-hidden="true">⋯<\/span>/);
  assert.match(page.controls,/data-item-page-index="9"[^>]*>10<\/button>/);
  assert.equal(setItemPage('field-shop',4),true);
  assert.equal(setItemPage('field-shop',4),false);
  assert.equal(setItemPage('field-shop',1.5),false);
  page=itemPage('field-shop',many,{label:'상점 물품'});
  assert.equal(page.page,4);
  assert.equal((page.controls.match(/class="ds-page-num\b/g)||[]).length,5);
  assert.equal((page.controls.match(/class="ds-page-ellipsis"/g)||[]).length,2);
  assert.match(page.controls,/data-item-page-index="4"[^>]* aria-current="page">5<\/button>/);
  assert.equal(setItemPage('field-shop',99),true);
  page=itemPage('field-shop',many,{label:'상점 물품'});
  assert.equal(page.page,9);
  assert.match(page.controls,/class="ds-page-nav ds-page-nav--next"[^>]* disabled/);
  assert.equal((page.controls.match(/class="ds-page-num\b/g)||[]).length,5);
});
