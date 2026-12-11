import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {initialGate,PORCH_PROPS,PORCH_PROP_BY_ID,TASTE_SHORT_LABELS,isTeaTrayItem,validGate} from '../dist/game/gate-notes-data.js';
import {gateNotesView,porchAttraction,porchChance,porchScene,porchSmells,setPorchProp} from '../dist/game/gate-notes.js';
import {KITCHEN_DISHES,kitchenDishById} from '../dist/game/kitchen-data.js';
import {RANCH_PRODUCE_ITEMS} from '../dist/game/ranch-data.js';
import {gateView} from '../dist/ui/yard-gate.js';

const empty={light:null,eaves:null,deckL:null,deckR:null};
const all={light:'porch-lantern',eaves:'porch-spice',deckL:'porch-books',deckR:'porch-flower'};
const legacy={
  'porch-candle':['light','porch-lantern'],
  'porch-windbell':['eaves','porch-spice'],
  'porch-tools':['eaves','porch-tools'],
  'porch-brazier':['deckL','porch-books'],
  'porch-ore':['deckL','porch-ore'],
  'porch-yarn':['deckR','porch-yarn'],
  'porch-umbrella':['deckR','porch-flower'],
};
function fresh() {
  const s=createGame({name:'장식 교체 검수'});
  const floors=Array.from({length:12},(_,i)=>i);
  s.place='tower0';
  s.visited=[...new Set([...s.visited,...floors.map(i=>'tower'+i)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:11,exploredFloors:floors,
    clearedFloors:floors.filter(i=>i<=10),observedFloors:floors.filter(i=>i>0 && i<=10),hornObserved:true});
  s.tower.yard.gate=initialGate();
  return restoreRecord(s);
}

test('이전 장식 저장은 공구·보석·털실을 유지하고 삭제된 종류만 변환하며 음식·방문 기록을 보존한다',()=>{
  for(const [oldId,[slot,id]] of Object.entries(legacy)) {
    const s=fresh(),g=s.tower.yard.gate;
    g.todayCount=2;g.restClose={'편도아':3};g.log=['차림을 바꾸기 전 기록'];
    g.tea={...g.tea,deco:{...empty,[slot]:oldId},prop:oldId,props:[oldId]};
    g.tea.tray[0]={itemId:kitchenDishById.get('kitchen.chamomile').itemIds[0],qty:3,at:120,fresh:true};
    const before=structuredClone(g);
    assert.ok(validGate(g),oldId+' 이전 저장 읽기');
    const saved=restoreRecord(JSON.parse(JSON.stringify(s))),actual=saved.tower.yard.gate;
    assert.deepEqual(actual.tea.deco,{...empty,[slot]:id});
    assert.deepEqual(actual.tea.props,[id]);
    assert.equal(actual.tea.prop,id);
    assert.deepEqual(actual.tea.tray,before.tea.tray);
    const withoutTea=gate=>Object.fromEntries(Object.entries(gate).filter(([key])=>key!=='tea'));
    assert.deepEqual(withoutTea(actual),withoutTea(before));
    validateRecord(saved);
    assert.deepEqual(restoreRecord(structuredClone(saved)),saved,'복구를 반복해도 바뀌지 않는다');
    assert.equal(PORCH_PROP_BY_ID.has(oldId),oldId===id,'새 그림이 있는 공구·보석·털실 ID는 유지한다');
  }
});

test('단일 prop·11종 props 저장은 슬롯별로 합쳐지고 백업 가져오기도 같은 결과다',()=>{
  const s=fresh(),g=s.tower.yard.gate;
  g.tea={itemId:null,prop:'porch-umbrella',setAt:0};
  const single=restoreRecord(structuredClone(s));
  assert.deepEqual(single.tower.yard.gate.tea.deco,{...empty,deckR:'porch-flower'});
  g.tea={itemId:null,prop:'porch-candle',props:[...Object.keys(legacy),...Object.values(all)],setAt:0};
  assert.ok(validGate(g));
  const imported=importGameBackup(exportGameBackup(s));
  const firstPerSlot={...all,deckR:'porch-yarn'};
  assert.deepEqual(imported.tower.yard.gate.tea.deco,firstPerSlot);
  assert.deepEqual(imported.tower.yard.gate.tea.props,Object.values(firstPerSlot));
  assert.equal(imported.tower.yard.gate.tea.prop,'porch-lantern');
  assert.notEqual(imported.id,s.id);
  validateRecord(imported);
});

test('명시적으로 치운 장식은 다시 생기지 않고 잘못된 ID·슬롯은 거부하거나 비운다',()=>{
  const s=fresh(),g=s.tower.yard.gate;
  g.tea={...g.tea,deco:{...empty},prop:'porch-windbell',props:['porch-windbell','porch-brazier']};
  assert.deepEqual(restoreRecord(structuredClone(s)).tower.yard.gate.tea.deco,empty);
  for(const bad of [{light:'porch-brazier'},{eaves:'not-a-prop'},{deckL:'constructor'}]) {
    g.tea={...g.tea,deco:{...empty,...bad}};
    assert.equal(validGate(g),false);
    const restored=restoreRecord(structuredClone(s));
    assert.deepEqual(restored.tower.yard.gate.tea.deco,empty);
    assert.deepEqual(restored.tower.yard.gate.tea.props,[]);
    validateRecord(restored);
  }
});

test('이전 장식을 화면에 읽어도 저장을 바꾸지 않고 여덟 버튼과 네 장식을 보여 준다',()=>{
  const s=fresh(),g=s.tower.yard.gate;
  g.tea.deco={light:'porch-candle',eaves:'porch-tools',deckL:'porch-ore',deckR:'porch-yarn'};
  const before=structuredClone(s),view=gateNotesView(s),html=gateView(s);
  assert.deepEqual(view.tea.deco,{light:'porch-lantern',eaves:'porch-tools',deckL:'porch-ore',deckR:'porch-yarn'});
  assert.deepEqual(s,before);
  assert.equal((html.match(/class="gate-deco"/g)||[]).length,8);
  assert.equal((html.match(/class="gate-prop"/g)||[]).length,4);
  for(const p of PORCH_PROPS) assert.ok(html.includes(p.name) && html.includes(p.file));
  assert.match(html,/aria-label="탁상시계 · 바꾸기"/);
  assert.match(html,/aria-label="털실 바구니 · 치우기"/);
  assert.doesNotMatch(html,/종이 등불|은 촛대|유리 풍경|숯화로|광석 진열|우산꽂이/);
});

test('새 네 장식은 같은 자리만 교체하고 시간·음식·방문 기록과 백업 선택을 보존한다',()=>{
  const s=fresh(),g=s.tower.yard.gate;
  g.tea.deco={...all};
  g.tea.tray[0]={itemId:kitchenDishById.get('kitchen.chamomile').itemIds[0],qty:3,at:0,fresh:true};
  const unchanged=()=>structuredClone({clock:s.clock,turn:s.turn,items:s.items,tray:g.tea.tray,guests:g.guests,log:g.log});
  const before=unchanged();
  for(const [id,slot,tag] of [
    ['porch-tools','eaves','craft'],['porch-ore','deckL','mineral'],
    ['porch-yarn','deckR','textile'],['porch-clock','deckL','luxury'],
  ]) {
    const previous={...g.tea.deco};
    assert.equal(setPorchProp(s,id).ok,true);
    assert.deepEqual(g.tea.deco,{...previous,[slot]:id});
    assert.equal(g.tea.props.length,4);
    assert.equal(porchSmells(s)[tag],1);
    assert.deepEqual(unchanged(),before);
    const imported=importGameBackup(exportGameBackup(s));
    assert.deepEqual(imported.tower.yard.gate.tea.deco,g.tea.deco);
    validateRecord(imported);
  }
  assert.equal(porchSmells(s).mineral,undefined,'보석을 시계로 바꾸면 보석 취향은 빠진다');
  setPorchProp(s,'porch-clock');
  assert.deepEqual(g.tea.deco,{light:'porch-lantern',eaves:'porch-tools',deckL:null,deckR:'porch-yarn'});
  assert.equal(g.tea.props.length,3);
  assert.match(gateView(s),/aria-label="탁상시계 · 놓기"/);
  assert.deepEqual(unchanged(),before);
});

test('장식 여덟 취향과 올릴 수 있는 다과를 합치면 손님 취향 11종을 모두 낼 수 있다',()=>{
  const s=fresh(),g=s.tower.yard.gate,decorTags=new Set(),allTags=new Set();
  for(const prop of PORCH_PROPS) {
    g.tea.deco={...empty,[prop.slot]:prop.id};
    for(const tag of Object.keys(porchSmells(s)))decorTags.add(tag);
  }
  assert.equal(decorTags.size,8);
  for(const tag of decorTags)allTags.add(tag);
  g.tea.deco={...empty};
  const items=[...KITCHEN_DISHES.flatMap(d=>d.itemIds),...RANCH_PRODUCE_ITEMS.map(i=>i.id)];
  for(const id of items.filter(isTeaTrayItem)) {
    g.tea.tray=[{itemId:id,qty:1,at:0,fresh:false},null,null];
    for(const tag of Object.keys(porchSmells(s)))allTags.add(tag);
  }
  assert.deepEqual([...allTags].sort(),Object.keys(TASTE_SHORT_LABELS).sort());
});

test('네 장식은 각 끌림 2와 새 취향을 제공하고 밤에는 랜턴이 필요하다',()=>{
  const s=fresh(),g=s.tower.yard.gate;
  g.tea.deco={...all};
  assert.deepEqual(porchSmells(s),{practical:1,spice_drink:1,book:1,flora:1});
  const checked=new Set();
  for(const month of ['07','12'])for(let day=0;day<28;day++) {
    s.clock={startDate:`2026-${month}-01`,elapsedMinutes:day*1440+240};
    const weather=porchScene(s).weather;
    assert.equal(porchAttraction(s),weather==='snow' ? 6 : 8,'삭제된 화로·우산 보너스 없이 일반 날씨 규칙 적용');
    checked.add(weather);
  }
  assert.ok(checked.has('rain') && checked.has('snow') && checked.has('wind'));
  assert.ok(porchChance(s,3)>0);
  g.tea.deco.light=null;
  assert.equal(porchChance(s,3),0);
  assert.equal(gateNotesView(s).tea.intenseSteam,undefined);
});
