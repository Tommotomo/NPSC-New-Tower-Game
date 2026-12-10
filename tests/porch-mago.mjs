import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {porchSlotKey,settleGateNotes} from '../dist/game/gate-notes.js';
import {advanceWorldClock,worldTime} from '../dist/game/world-clock.js';
import {catSignFloors} from '../dist/game/cats.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {interpret} from '../dist/game/narrative.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';

function stateAtPorch({id='porch-market-test',minutes=0,place='tower0'}={}) {
  const s=createGame({name:'마고 상점 검수'});
  s.id=id;
  s.clock={startDate:'2026-12-11',elapsedMinutes:minutes};
  s.place=place;
  const floors=Array.from({length:24},(_,i)=>i);
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(i=>'tower'+i)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.filter(i=>i<=22),observedFloors:floors.filter(i=>i>0 && i<=22),hornObserved:true});
  s.tower.cats.signs=catSignFloors(s.id);
  s.field.coins=10000;
  settleGateNotes(s);
  arrive(s);
  validateRecord(s);
  return s;
}

function arrive(s) {
  const key=porchSlotKey(s);
  s.tower.yard.gate.lastSlotKey=key;
  s.tower.yard.gate.guests=[{person:'마고',rare:true,seat:'G',mood:'star',done:{},arrivedSlot:key}];
}
const market=s=>fieldView(s).mago;
const quote=(s,id,type='mago-buy')=>({type,id,tradeDay:market(s).day,expectedRevision:s.field.revision});
function rejectsUnchanged(s,order,pattern) {
  const before=structuredClone(s);
  assert.throws(()=>performFieldAction(s,order),pattern);
  assert.deepEqual(s,before);
}

test('평상 방문 중 기존 상점 옆에 짐수레 탭과 고등급 상품 다섯 점을 표시한다',()=>{
  const s=stateAtPorch();
  const m=market(s);
  assert.equal(m.porch,true);
  assert.equal(m.offers.length,5);
  assert.equal(new Set(m.offers.map(x=>x.id)).size,5);
  assert.equal(m.offers.filter(x=>['명품','특주'].includes(x.gearTier)).length,3);
  assert.equal(m.offers.filter(x=>x.stoneTier==='radiant').length,2);
  assert.ok(m.offers.every(x=>x.stock===1 && x.price>0 && x.baseStatsSummary && x.icon));
  const normal=fieldKitPanel(s,'shop');
  assert.match(normal,/data-id="mago" aria-pressed="false"[^>]*>[^]*마고의 짐수레/);
  assert.doesNotMatch(normal,/data-mago-offer=/);
  const selected=fieldKitPanel(s,'shop',{shopId:'mago'});
  assert.match(selected,/data-id="mago" aria-pressed="true"/);
  assert.match(selected,/data-mago-offer=/);
  assert.match(selected,/기본 능력치/);
  assert.doesNotMatch(selected,/data-command="mago-(?:barter|reserve)"/);
  assert.match(gateView(s,{selection:{kind:'tea',id:'마고'}}),/data-shop-id="mago"/);
});

test('상품과 재고는 다시 열기와 저장 복원으로 바뀌지 않으며 다음 방문에 새로 뽑는다',()=>{
  const s=stateAtPorch();
  const first=market(s);
  assert.deepEqual(market(s),first);
  assert.deepEqual(market(restoreRecord(structuredClone(s))),first);
  const assortments=new Set([first.offers.map(x=>x.id).join(',')]);
  for(let i=0;i<6;i++) {
    advanceWorldClock(s,3*24*60);
    arrive(s);
    const next=market(s);
    assert.notEqual(next.day,first.day);
    assortments.add(next.offers.map(x=>x.id).join(','));
  }
  assert.ok(assortments.size>1);
});

test('장비와 마력석 구매가 가방·장착·잔액·영수증에 반영되고 품절은 저장에 남는다',()=>{
  let s=stateAtPorch();
  const offers=market(s).offers;
  const gear=offers.find(x=>!x.stoneTier), stone=offers.find(x=>x.stoneTier);
  const beforeCoins=s.field.coins, turn=s.turn, clock=structuredClone(s.clock);
  for(const item of [gear,stone]) {
    performFieldAction(s,quote(s,item.id));
    const bagItem=fieldView(s).bag.find(x=>x.id===item.id);
    assert.equal(bagItem.quantity,1);
    assert.ok(bagItem.wearSlot);
    performFieldAction(s,{type:'equip',id:item.id,expectedRevision:s.field.revision});
    assert.ok(Object.values(s.field.equipped).includes(item.id));
    rejectsUnchanged(s,quote(s,item.id),/품절/);
  }
  assert.equal(s.field.coins,beforeCoins-gear.price-stone.price);
  assert.equal(s.turn,turn);
  assert.deepEqual(s.clock,clock);
  s=restoreRecord(structuredClone(s));
  assert.equal(market(s).offers.find(x=>x.id===gear.id).stock,0);
  assert.equal(market(s).offers.find(x=>x.id===stone.id).stock,0);
  assert.equal(fieldView(s).magoHistory.filter(x=>x.market==='porch').length,2);
  assert.match(fieldKitPanel(s,'shop',{shopId:'mago',selectedShopItem:gear.id}),/품절/);
  validateRecord(s);
});

test('마고가 떠나거나 장소가 바뀌면 탭을 숨기고 남아 있던 구매 요청도 거절한다',()=>{
  const s=stateAtPorch();
  const order=quote(s,market(s).offers[0].id);
  advanceWorldClock(s,8*60);
  assert.equal(market(s),null);
  assert.doesNotMatch(fieldKitPanel(s,'shop',{shopId:'mago'}),/data-id="mago"/);
  rejectsUnchanged(s,order,/마고/);
  const away=stateAtPorch();
  const awayOrder=quote(away,market(away).offers[0].id);
  away.place='bellgate';
  assert.equal(market(away),null);
  rejectsUnchanged(away,awayOrder,/마고/);
  const gone=stateAtPorch();
  gone.tower.yard.gate.guests=[];
  assert.equal(market(gone),null);
});

test('거처 도시에서도 거래하며 같은 밤 자정에는 상품과 구매 기록이 유지된다',()=>{
  const s=stateAtPorch({minutes:15*60}); // 시작 08:00 + 15시간 = 23:00
  s.home={...(s.home || {}),city:'bellgate'};
  s.place='bellgate';
  assert.equal(market(s).porch,true);
  const offer=market(s).offers[0];
  const visit=market(s).day;
  const day=worldTime(s).day;
  performFieldAction(s,quote(s,offer.id));
  advanceWorldClock(s,120);
  assert.equal(worldTime(s).day,day+1);
  assert.equal(market(s).day,visit);
  assert.equal(market(s).offers.find(x=>x.id===offer.id).stock,0);
});

test('돈 부족·이전 방문 견적·중복 클릭·교환·예약을 원자적으로 차단한다',()=>{
  const s=stateAtPorch();
  const item=market(s).offers[0];
  s.field.coins=item.price-1;
  rejectsUnchanged(s,quote(s,item.id),/보유금/);
  s.field.coins=10000;
  rejectsUnchanged(s,quote(s,item.id,'mago-barter'),/동화/);
  rejectsUnchanged(s,quote(s,item.id,'mago-reserve'),/예약/);
  const duplicate=quote(s,item.id);
  performFieldAction(s,duplicate);
  rejectsUnchanged(s,duplicate,/현장 상황/);
  const old=quote(s,item.id);
  advanceWorldClock(s,3*24*60);
  arrive(s);
  rejectsUnchanged(s,old,/영업일/);
  assert.ok(market(s).offers.every(x=>x.stock===1));
});

test('마고 상품을 물으면 실제 재고와 가격을 알려 주고 장면 요청에도 방문 한정 판매를 전달한다',()=>{
  const s=stateAtPorch();
  const offers=market(s).offers;
  const text=interpret(s,'마고가 파는 물건은 뭐야?').text;
  assert.match(text,/평상 방문 한정/);
  assert.ok(offers.every(item=>text.includes(item.name)));
  advanceScene(s,{kind:'act',text:'마고가 파는 물건은 뭐야?',expectedTurn:s.turn},true);
  const shop=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).fieldKit.shop;
  assert.equal(shop.visitLimited,true);
  assert.equal(shop.requestedMaterial,undefined);
  assert.deepEqual(shop.items.map(x=>[x.name,x.price,x.stock]),offers.map(x=>[x.name,x.price,x.stock]));
  assert.ok(shop.items.every(x=>x.gearTier && x.baseStats && !x.barterCost));
});
