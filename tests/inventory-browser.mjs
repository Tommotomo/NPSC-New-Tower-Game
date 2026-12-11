import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,performFieldAction,grantDynamicItem,takeDynamicItem} from '../dist/game/field-kit.js';
import {INVENTORY_CATEGORIES,inventoryEntries,filterInventory,inventoryAcquisitions,matchesInventorySearch} from '../dist/game/inventory.js';
import {recordInventoryAcquisitions,validInventoryAcquisitions} from '../dist/game/inventory-acquisitions.js';
import {manaSlots} from '../dist/game/mana-slots.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {inventoryControl,freshInventoryOptions} from '../dist/ui/inventory.js';

function fixture() {
  const s=createGame({name:'가방 검사'});
  s.player.sheet.resources={hp:100,maxHp:100,mp:175,maxMp:175};
  Object.assign(s.items,{'item.town.mana':53,'loot.Z07.2':91,'item.room.seed.z07':11,'item.ranch.hay':23,
    'item.cat.dried-anchovy':21,'item.room.crop.z07':2,'item.kitchen.flour':10,'item.ranch.dino-egg':1,
    'item.manastone.clear.fortune':1});
  s.field.dynamicItems=[
    {id:'item.rp.oldmana',name:'마력 포션',quantity:4,category:'기념품',subcategory:'장면 소지품',description:'마력 포션 · 장면에서 얻은 소지품이다.',usable:true,sourcePlace:s.place,sourceTurn:0},
    {id:'item.rp.oldfish',name:'마른 멸치',quantity:1,category:'식료품',subcategory:'보존식·간식',description:'마른 멸치 · 장면에서 얻은 소지품이다.',usable:true,sourcePlace:s.place,sourceTurn:0},
    {id:'item.rp.ringpair',name:'백은 합금 반지 한 쌍',quantity:1,category:'장비',subcategory:'반지',description:'직접 만든 반지 한 쌍.',usable:true,sourcePlace:s.place,sourceTurn:0},
    {id:'item.rp.memory',name:'추억의 쪽지',quantity:1,category:'기념품',subcategory:'선물·기념품',description:'여행에서 받은 쪽지.',usable:true,sourcePlace:s.place,sourceTurn:0},
  ];
  return s;
}
const entries=s=>inventoryEntries(s,fieldView(s));
const owned=s=>[s.items,s.field.dynamicItems,s.field.equipped,s.field.enhancements,s.log,s.turnCheckpoints];

test('browsing canonical facets keeps IDs, quantities, prose, equipment and history untouched across reload',()=>{
  const s=fixture(),before=structuredClone(owned(s));
  const rows=entries(s);
  for(const row of rows) {
    const category=INVENTORY_CATEGORIES.find(c=>c.id===row.browse.category);
    assert.ok(category.subs.includes(row.browse.subcategory));
  }
  fieldKitPanel(s,'bag',{search:'마나 회복',inventory:{purposes:['mp']}});
  assert.deepEqual(owned(s),before);
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(owned(loaded),before);
  assert.deepEqual(entries(loaded).map(i=>[i.id,i.quantity]),rows.map(i=>[i.id,i.quantity]));
});

test('seeds, animal feed, cooking ingredients and story jewelry have separate canonical places',()=>{
  const rows=entries(fixture()),get=id=>rows.find(i=>i.id===id).browse;
  assert.equal(get('item.ranch.hay').subcategory,'목장 사료');
  assert.equal(get('item.ranch.dino-egg').subcategory,'알·영물');
  assert.equal(get('item.rp.ringpair').category,'record');
  assert.equal(get('item.room.crop.z07').subcategory,'식재료');
  assert.ok(get('item.room.crop.z07').purposes.includes('mp'));
  assert.ok(get('item.room.crop.z07').purposes.includes('cooking'));
  assert.ok(get('item.ranch.dino-egg').purposes.includes('ranch'));
  const seeds=filterInventory(rows,{purposes:['planting']});
  assert.deepEqual(seeds.map(i=>i.quantity).sort((a,b)=>a-b),[11,91]);
  assert.equal(seeds[0].name,seeds[1].name);
  assert.notEqual(seeds[0].browse.distinction,seeds[1].browse.distinction);
  const fish=rows.filter(i=>i.name==='마른 멸치');
  assert.equal(fish.length,2);assert.notEqual(fish[0].browse.category,fish[1].browse.category);
});

test('multiword and MP synonyms search all fields; purpose and present availability are independent',()=>{
  const s=fixture(),rows=entries(s);
  const found=filterInventory(rows,{search:'마나 회복'});
  assert.ok(found.some(i=>i.id==='item.town.mana'));
  assert.deepEqual(filterInventory(rows,{search:'MP 회복'}).map(i=>i.id),found.map(i=>i.id));
  assert.deepEqual(filterInventory(rows,{search:'마력 회복'}).map(i=>i.id),found.map(i=>i.id));
  assert.ok(filterInventory(rows,{purposes:['mp']}).length>=3);
  assert.equal(filterInventory(rows,{purposes:['mp'],usableOnly:true}).length,0);
  assert.equal(rows.find(i=>i.id==='item.rp.memory').browse.available,false);
  assert.ok(matchesInventorySearch({name:'물냉이',description:'마나 1칸 회복'},'마나 회복'));
  assert.equal(matchesInventorySearch({name:'물냉이',description:'마나 1칸 회복'},'마나 검'),false);
  const union=filterInventory(rows,{purposes:['mp','planting']});
  assert.ok(union.some(i=>i.id==='item.room.seed.z07'));
  assert.ok(union.some(i=>i.id==='item.town.mana'));
  assert.equal(filterInventory(rows,{category:'life',purposes:['mp']}).length,0);
});

test('legacy placeholder potion is usable for one slot without rewriting or merging its stored record',()=>{
  const s=fixture();s.player.sheet.resources.mp=0;
  const item=structuredClone(s.field.dynamicItems[0]),log=structuredClone(s.log);
  assert.match(fieldView(s).bag.find(i=>i.id===item.id).actionLabel,/마나 1칸/);
  assert.deepEqual(s.field.dynamicItems[0],item);
  performFieldAction(s,{type:'use',id:item.id,expectedRevision:s.field.revision});
  assert.equal(manaSlots(s).current,1);
  assert.equal(s.field.dynamicItems[0].quantity,3);
  assert.deepEqual({...s.field.dynamicItems[0],quantity:4},item);
  assert.equal(s.items['item.town.mana'],53);
  assert.deepEqual(s.log.slice(0,log.length),log);
  takeDynamicItem(s,'마력 포션',1);
  assert.equal(s.field.dynamicItems[0].quantity,2);
  assert.equal(s.items['item.town.mana'],53);
  validateRecord(s);
});

test('future plain potion grants resolve to the catalog while custom story bottles keep their authored behavior',()=>{
  const s=fixture();
  const result=grantDynamicItem(s,{name:'마나 포션',quantity:2});
  assert.equal(result.id,'item.town.mana');assert.equal(s.items[result.id],55);
  s.field.dynamicItems[0].description='마력을 담았던 빈 포션병. 마실 수 없다.';
  const old=fieldView(s).bag.find(i=>i.id==='item.rp.oldmana');
  assert.equal(old.effect,undefined);assert.equal(old.actionLabel,'기념품 확인');
});

test('gain metadata captures every net gain, not sales or UI operations, and never edits historical receipts',()=>{
  const before=fixture(),next=structuredClone(before),log=structuredClone(before.log);
  next.items['item.ranch.hay']+=3;
  next.field.dynamicItems[0].quantity++;
  recordInventoryAcquisitions(before,next);
  assert.equal(next.field.inventoryAcquired['item.ranch.hay'],1);
  assert.equal(next.field.inventoryAcquired['item.rp.oldmana'],1);
  assert.deepEqual(next.log,log);
  const sold=structuredClone(next);sold.items['item.ranch.hay']--;
  recordInventoryAcquisitions(next,sold);assert.deepEqual(sold.field.inventoryAcquired,next.field.inventoryAcquired);
  const gained=structuredClone(sold);gained.items['item.room.seed.z07']++;
  recordInventoryAcquisitions(sold,gained);assert.equal(gained.field.inventoryAcquired['item.room.seed.z07'],2);
  const sorted=filterInventory(entries(gained),{sort:'recent'});assert.equal(sorted[0].id,'item.room.seed.z07');
  const rewound=structuredClone(before);recordInventoryAcquisitions(gained,rewound,{historyChanged:true});
  assert.equal(rewound.field.inventoryAcquired,undefined);
  assert.equal(validInventoryAcquisitions({a:-1}),false);
  const reloaded=restoreRecord(gained);validateRecord(reloaded);
  assert.deepEqual(reloaded.field.inventoryAcquired,gained.field.inventoryAcquired);
});

test('receipt acquisition index ignores spends, appends gains and resets after rewind or replacement',()=>{
  const log=[{turn:1,itemChange:{action:'add',id:'a'}},{turn:1,fieldAction:'town-buy',fieldId:'b'}];
  const first=inventoryAcquisitions(log);assert.equal(first.get('b').sequence,1);
  log.push({turn:2,fieldAction:'town-sell',fieldId:'a'});
  assert.equal(inventoryAcquisitions(log).get('a').sequence,0);
  log.push({turn:3,crafted:{itemId:'a',quantity:2}});
  assert.equal(inventoryAcquisitions(log).get('a').sequence,3);
  log.length=1;assert.equal(inventoryAcquisitions(log).has('b'),false);
  log[0]={turn:4,mined:{items:[{id:'c',quantity:1}]}};
  assert.deepEqual([...inventoryAcquisitions(log).keys()],['c']);
});

test('sort directions are explicit and unknown dates, untradeable items, and non-gear sort last',()=>{
  const mock=(id,price,extra={})=>({id,name:id,quantity:price,wearSlot:extra.slot,browse:{category:'equipment',subcategory:'무기',purposes:[],available:true,price,sellable:true,recent:price,grade:price,enhancement:price,categoryOrder:0,subOrder:0,...extra}});
  const rows=[mock('a',2,{slot:'weapon'}),mock('b',4,{slot:'weapon'}),mock('c',9,{sellable:false,recent:-1,grade:-1})];
  assert.deepEqual(filterInventory(rows,{sort:'price',direction:'asc'}).map(i=>i.id),['a','b','c']);
  assert.deepEqual(filterInventory(rows,{sort:'price',direction:'desc'}).map(i=>i.id),['b','a','c']);
  assert.deepEqual(filterInventory(rows,{sort:'recent'}).map(i=>i.id),['b','a','c']);
  assert.deepEqual(filterInventory(rows,{sort:'grade'}).map(i=>i.id),['b','a','c']);
});

test('UI controls combine purposes, select direction, escape content and keep zero-result reset available',()=>{
  let options=inventoryControl(freshInventoryOptions(),'purpose','mp');
  options=inventoryControl(options,'purpose','planting');
  options=inventoryControl(options,'purpose','mp');
  assert.deepEqual(options.purposes,['mp','planting']);
  options=inventoryControl(options,'sort','qty');assert.equal(options.direction,'desc');
  options=inventoryControl(options,'remove-purpose','mp');assert.deepEqual(options.purposes,['planting']);
  const s=fixture();const html=fieldKitPanel(s,'bag',{category:'life',search:'<script>',inventory:options});
  assert.match(html,/0종 \/ 전체/);assert.match(html,/data-act="kit-inventory-reset"/);
  assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
  assert.match(html,/data-inventory-control="sort"/);assert.match(html,/data-inventory-control="direction"/);
});
