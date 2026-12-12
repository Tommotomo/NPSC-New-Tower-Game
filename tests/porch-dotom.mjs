import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {porchSlotKey,settleGateNotes,setPorchTea,setPorchProp,updatePorchSettings,gateNotesView} from '../dist/game/gate-notes.js';
import {porchDotomCatalog} from '../dist/game/porch-dotom.js';
import {REGION_PANTRY,KITCHEN_DISHES,kitchenDishById} from '../dist/game/kitchen-data.js';
import {cookDish,takeOutDish} from '../dist/game/kitchen.js';
import {initialKitchen} from '../dist/game/kitchen-meal.js';
import {initialHomeState} from '../dist/game/home-city.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {catSignFloors} from '../dist/game/cats.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {createPorchArrivalTracker} from '../dist/ui/porch-sfx.js';
import {interpret} from '../dist/game/narrative.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';

function atPorch({id='dotom-market-test',minutes=0,place='tower0',arrived=true}={}) {
  const s=createGame({name:'도톰 좌판 검수'}), floors=Array.from({length:24},(_,i)=>i);
  s.id=id;s.clock={startDate:'2026-12-11',elapsedMinutes:minutes};s.place=place;s.partyMembers=[];
  s.visited=[...new Set([...s.visited,'bellgate','orchardfold',...floors.map(i=>'tower'+i)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:place==='tower0' ? 0 : null,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.filter(i=>i<=22),observedFloors:floors.filter(i=>i>0&&i<=22),hornObserved:true});
  s.tower.cats.signs=catSignFloors(id);s.field.coins=10000;
  if(place!=='tower0') {s.home=initialHomeState(place);s.player.homeCity=place;}
  settleGateNotes(s);
  if(arrived) arrive(s);
  validateRecord(s);
  return s;
}
function arrive(s) {
  const key=porchSlotKey(s),g=s.tower.yard.gate;
  g.lastSlotKey=key;g.arrivalSlots[key]=true;
  g.guests=[{person:'도톰',rare:true,seat:'G',mood:'star',done:{},arrivedSlot:key,marketPlace:s.place}];
}
const market=s=>fieldView(s).dotom;
const quote=(s,id,quantity=1)=>({type:'dotom-buy',id,quantity,tradeDay:market(s).day,expectedRevision:s.field.revision});
function rejectsUnchanged(s,order,pattern) {
  const before=structuredClone(s);
  assert.throws(()=>performFieldAction(s,order),pattern);
  assert.deepEqual(s,before);
}

test('도톰은 실제 요리에 쓰이는 타지 전용 식재료 12종을 중복 없이 현지 정가로 판다',()=>{
  const used=new Set(KITCHEN_DISHES.flatMap(dish=>dish.ingredients.flatMap(x=>x.ids)));
  const stock=new Map(REGION_PANTRY.map(item=>[item.id,item]));
  for(const place of ['tower0','bellgate','orchardfold']) for(let seed=0;seed<8;seed++) {
    const s=atPorch({id:'dotom-pool-'+seed,place}),offers=market(s).offers;
    assert.equal(offers.length,12);assert.equal(new Set(offers.map(x=>x.id)).size,12);
    for(const item of offers) {
      assert.ok(used.has(item.id));assert.ok(stock.has(item.id));
      assert.notEqual(item.region,place);assert.equal(item.price,stock.get(item.id).price);
      assert.equal(item.stock,10);assert.equal(item.action,'dotom-buy');
      assert.ok(item.recipeNames.length);assert.ok(item.sourcePlaceName);
      assert.ok(existsSync(new URL('../dist/'+item.icon.replace('./',''),import.meta.url)));
    }
  }
});

test('다시 열기·저장 복원·자정·거처 이동에는 목록과 재고가 유지되고 다음 방문에 다시 뽑힌다',()=>{
  let s=atPorch({minutes:15*60,place:'bellgate'});
  const first=market(s),item=first.offers[0];
  performFieldAction(s,quote(s,item.id,5));
  const purchased=market(s);
  assert.deepEqual(market(s),purchased);
  s=restoreRecord(structuredClone(s));assert.deepEqual(market(s),purchased);
  advanceWorldClock(s,120);assert.deepEqual(market(s),purchased);
  s.place='tower0';s.tower.activeFloor=0;assert.deepEqual(market(s),purchased);
  const assortments=new Set([first.offers.map(x=>x.id).join(',')]);
  for(let i=0;i<5;i++) {
    advanceWorldClock(s,3*1440);arrive(s);
    assert.notEqual(market(s).day,first.day);
    assert.ok(market(s).offers.every(x=>x.stock===10));
    assortments.add(market(s).offers.map(x=>x.id).join(','));
  }
  assert.ok(assortments.size>1);validateRecord(s);
});

test('낱개·묶음 구매가 잔액·가방·영수증·품절에 반영되며 시간과 턴은 그대로다',()=>{
  let s=atPorch();const item=market(s).offers[0],coins=s.field.coins,turn=s.turn,clock=structuredClone(s.clock);
  for(const n of [1,5,4]) performFieldAction(s,quote(s,item.id,n));
  assert.equal(s.items[item.id],10);assert.equal(s.field.coins,coins-item.price*10);
  assert.equal(s.turn,turn);assert.deepEqual(s.clock,clock);
  assert.equal(fieldView(s).bag.find(x=>x.id===item.id).quantity,10);
  assert.equal(fieldView(s).dotomHistory.length,3);
  s=restoreRecord(structuredClone(s));
  assert.equal(market(s).offers.find(x=>x.id===item.id).stock,0);
  rejectsUnchanged(s,quote(s,item.id),/품절/);
  assert.match(fieldKitPanel(s,'shop',{shopId:'dotom',selectedShopItem:item.id}),/품절/);
  validateRecord(s);
});

test('잘못된 수량·재고 부족·잔액 부족·이전 견적·중복 구매·가방 한도는 원자적으로 차단한다',()=>{
  const s=atPorch(),item=market(s).offers[0];
  for(const qty of [0,-1,1.5,'2',NaN,21]) rejectsUnchanged(s,quote(s,item.id,qty),/1~20/);
  rejectsUnchanged(s,quote(s,item.id,11),/재고/);
  rejectsUnchanged(s,quote(s,'item.kitchen.flour'),/판매 목록/);
  rejectsUnchanged(s,{...quote(s,item.id),tradeDay:'old'},/방문이 바뀌었어/);
  s.field.coins=item.price*2-1;rejectsUnchanged(s,quote(s,item.id,2),/보유금/);
  s.field.coins=10000;s.items[item.id]=Number.MAX_SAFE_INTEGER-1;
  rejectsUnchanged(s,quote(s,item.id,2),/가방/);
  s.items[item.id]=0;s.pendingReply={id:'test'};rejectsUnchanged(s,quote(s,item.id),/진행 중/);
  delete s.pendingReply;
  const order=quote(s,item.id);performFieldAction(s,order);
  rejectsUnchanged(s,order,/현장 상황/);
  advanceWorldClock(s,3*1440);arrive(s);
  rejectsUnchanged(s,{...order,expectedRevision:s.field.revision},/방문이 바뀌었어/);
  validateRecord(s);
});

test('시간대가 끝나거나 도톰이 떠나거나 외출하면 탭과 남은 구매 요청이 닫힌다',()=>{
  for(const leave of [s=>advanceWorldClock(s,60),s=>{s.tower.yard.gate.guests=[];},s=>{s.place='orchardfold';}]) {
    const s=atPorch(),order=quote(s,market(s).offers[0].id);
    leave(s);assert.equal(market(s),null);
    assert.doesNotMatch(fieldKitPanel(s,'shop',{shopId:'dotom'}),/data-id="dotom"/);
    rejectsUnchanged(s,order,/도톰/);
  }
});

test('도톰에게 산 식재료를 뒤뜰 주방의 실제 레시피로 소비해 요리한다',()=>{
  const s=atPorch(),item=market(s).offers[0];
  const dish=KITCHEN_DISHES.find(d=>d.ingredients.some(spec=>spec.ids.includes(item.id)));
  const need=dish.ingredients.find(spec=>spec.ids.includes(item.id)).qty;
  performFieldAction(s,quote(s,item.id,need));
  for(const spec of dish.ingredients) if(!spec.ids.includes(item.id)) s.items[spec.ids[0]]=(s.items[spec.ids[0]]||0)+spec.qty;
  s.tower.yard.kitchen={...initialKitchen(),books:[dish.region]};
  cookDish(s,dish.id,1);
  assert.equal(s.items[item.id],0);
  assert.ok(s.tower.yard.kitchen.stoves[0].used.some(([id,n])=>id===item.id&&n===need));
  advanceWorldClock(s,dish.minutes);takeOutDish(s,0);
  assert.ok(dish.itemIds.some(id=>s.items[id]>0));
  validateRecord(s);
});

test('실제 특별 방문 판정으로 도톰이 오며 노크·안내·시간대당 한 명 제한이 적용된다',()=>{
  let found=false;
  for(let i=0;i<180&&!found;i++) {
    const s=atPorch({id:'dotom-visit-'+i,arrived:false});
    const tea=kitchenDishById.get('kitchen.chamomile').itemIds[0];
    s.items[tea]=5;s.items['item.gift.honey-cake']=5;
    setPorchTea(s,tea);setPorchTea(s,'item.gift.honey-cake');
    setPorchProp(s,'porch-books');setPorchProp(s,'porch-lantern');updatePorchSettings(s,{frequency:'아주 많이'});
    const knock=createPorchArrivalTracker();assert.equal(knock(s),false);
    advanceWorldClock(s,60);const result=settleGateNotes(s);
    if(!s.tower.yard.gate.guests.some(x=>x.person==='도톰')) continue;
    found=true;assert.deepEqual(result.teaArrivals,['도톰']);assert.equal(result.arrivals.length,0);
    assert.equal(s.tower.yard.gate.guests.length,1);assert.equal(market(s).offers.length,12);
    assert.equal(knock(s),true);assert.equal(knock(s),false);
    assert.match(gateNotesView(s).guide,/도톰이.*식재료 좌판/);
    assert.match(gateView(s,{selection:{kind:'tea',id:'도톰'}}),/data-shop-id="dotom"/);
    for(let hour=10;hour<17;hour++) {
      advanceWorldClock(s,60);const beat=settleGateNotes(s);
      assert.equal((beat?.arrivals.length||0)+(beat?.teaArrivals.length||0),0);
    }
    validateRecord(s);
  }
  assert.ok(found,'실제 확률 판정에서 도톰 특별 방문을 확인');
});

test('상점 탭·검색·수량 토글 구매 버튼에 도톰의 실제 방문 견적이 연결된다',()=>{
  const s=atPorch(),m=market(s),item=m.offers[0];
  assert.match(fieldKitPanel(s,'shop'),/data-id="dotom" aria-pressed="false"/);
  const html=fieldKitPanel(s,'shop',{shopId:'dotom'});
  assert.match(html,/data-id="dotom" aria-pressed="true"/);
  assert.equal((html.match(/data-act="kit-shop-item"/g)||[]).length,12);
  assert.match(html,/data-command="dotom-buy"/);
  assert.match(html,/data-ds-stepper/);assert.match(html,/data-quantity="1"/);
  const bulkHtml=fieldKitPanel(s,'shop',{shopId:'dotom',shopQty:5});
  assert.match(bulkHtml,/data-quantity="5"/);assert.match(bulkHtml,/5개 구매/);
  assert.ok(html.includes(`data-trade-day="${m.day}"`));assert.ok(html.includes(item.sourcePlaceName));
  assert.doesNotMatch(html,/data-command="mago-buy"/);
  const search=fieldKitPanel(s,'shop',{shopId:'dotom',search:item.name});
  assert.equal((search.match(/data-act="kit-shop-item"/g)||[]).length,1);
});

test('도톰 판매 질문과 장면 요청에는 실제 재료·원산지·가격·재고를 전달한다',()=>{
  const s=atPorch(),offers=market(s).offers;
  const text=interpret(s,'도톰이 파는 식재료는 뭐야?').text;
  assert.match(text,/도톰의 식재료 좌판/);assert.ok(offers.every(item=>text.includes(item.name)));
  advanceScene(s,{kind:'act',text:'도톰이 파는 식재료는 뭐야?',expectedTurn:s.turn},true);
  const shop=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).fieldKit.shop;
  assert.equal(shop.merchant,'도톰');assert.equal(shop.visitLimited,true);
  assert.deepEqual(shop.items.map(x=>[x.name,x.price,x.stock]),offers.map(x=>[x.name,x.price,x.stock]));
  assert.ok(shop.items.every(x=>x.source&&x.recipes.length));
  assert.match(shop.instruction,/도톰의 식재료 좌판/);
});
