import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {GATE_NOTES_28, PORCH_FREQUENCIES, PORCH_SLOT_HOURS, validGate} from '../dist/game/gate-notes-data.js';
import {gateMorningDay,gateNotesView,porchSlotIndex,porchSlotKey,setPorchProp,setPorchTea,settleGateNotes,updatePorchSettings} from '../dist/game/gate-notes.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {correctWorldClock,worldTime} from '../dist/game/world-clock.js';
import {gateView} from '../dist/ui/yard-gate.js';

const gate=state=>state.tower.yard.gate;
const at=(state,day,hour,minute=0)=>{state.clock.elapsedMinutes=(day-1)*1440+hour*60+minute-480;};
const newGuests=result=>(result?.arrivals.length || 0)+(result?.teaArrivals.length || 0);
function prepared(id='porch-limit') {
  const state=createGame({name:'방문 한도 검수'}), floors=Array.from({length:24},(_,i)=>i);
  state.id=id;state.place='tower0';state.partyMembers=[];
  state.clock={startDate:'2026-12-11',elapsedMinutes:0};
  state.visited=[...new Set([...state.visited,'bellgate','sailport','orchardfold',...floors.map(i=>'tower'+i)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,clearedFloors:floors.filter(i=>i<=22),observedFloors:floors.filter(i=>i>0&&i<=22),hornObserved:true});
  state.tower.cats.signs=catSignFloors(id);
  ['편도아','사현서','단우주','권파도','채이레'].forEach((person,i)=>state.log.push({id:'meet-'+i,role:'companion',turn:0,place:'bellgate',speaker:person,text:'반가워.'}));
  settleGateNotes(state);
  const tea=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  state.items[tea]=5;state.items['item.gift.honey-cake']=5;
  setPorchTea(state,tea);setPorchTea(state,'item.gift.honey-cake');
  for(const prop of ['porch-books','porch-flower','porch-lantern']) setPorchProp(state,prop);
  updatePorchSettings(state,{frequency:'아주 많이'});
  validateRecord(state);
  return state;
}

test('평상 시간대는 05·09·17·21시에 바뀌며 자정은 전날 밤과 같은 타임이다',()=>{
  const state=prepared();
  assert.deepEqual(PORCH_SLOT_HOURS,[5,9,17,21]);
  for(const [hour,minute,index,next] of [[4,59,3,'아침 05:00'],[5,0,0,'낮 09:00'],[8,59,0,'낮 09:00'],[9,0,1,'저녁 17:00'],[16,59,1,'저녁 17:00'],[17,0,2,'밤 21:00'],[20,59,2,'밤 21:00'],[21,0,3,'아침 05:00']]) {
    at(state,2,hour,minute);
    assert.equal(porchSlotIndex(state),index);
    assert.equal(gateNotesView(state).nextSlotLabel,next);
  }
  at(state,1,21);const night=porchSlotKey(state);
  at(state,2,0);assert.equal(porchSlotKey(state),night);
  at(state,2,4,59);assert.equal(porchSlotKey(state),night);
  at(state,2,5);assert.notEqual(porchSlotKey(state),night);
});

test('모든 빈도에서 첫 판정·시간별 추가 판정을 합쳐 시간대당 한 명만 온다',()=>{
  for(const frequency of Object.keys(PORCH_FREQUENCIES)) for(let seed=0;seed<12;seed++) {
    const state=prepared('one-slot-'+seed),counts=new Map();
    updatePorchSettings(state,{frequency});
    for(let tick=0;tick<80;tick++) {
      state.clock.elapsedMinutes+=30;
      const key=porchSlotKey(state), result=settleGateNotes(state);
      counts.set(key,(counts.get(key)||0)+newGuests(result));
      assert.ok(counts.get(key)<=1,`${frequency} ${seed} ${key}: ${counts.get(key)}명`);
      assert.ok((gate(state).todayCount || 0)<=PORCH_FREQUENCIES[frequency].dailyCap);
    }
    validateRecord(state);
  }
});

test('아침에 약속 손님 다섯 명이 몰려도 한 명씩 다음 시간대로 미룬다',()=>{
  let state=prepared(),g=gate(state);
  const people=['편도아','사현서','단우주','권파도','채이레'];
  people.forEach((person,i)=>{g.steps[person]={step:2,at:i,replyDay:1};});
  at(state,2,6);
  const first=settleGateNotes(state);
  assert.deepEqual(first.arrivals,[people[0]]);assert.equal(first.teaArrivals.length,0);
  assert.equal(people.filter(person=>g.steps[person].step===2).length,4);
  at(state,2,7);assert.equal(newGuests(settleGateNotes(state)),0);
  state=restoreRecord(structuredClone(state));g=gate(state);
  for(const [index,day,hour] of [[1,2,9],[2,2,17],[3,2,21],[4,3,5]]) {
    at(state,day,hour);const result=settleGateNotes(state);
    assert.deepEqual(result.arrivals,[people[index]]);
    assert.equal(result.teaArrivals.length,0);
    assert.equal(g.steps[people[index]].visitSlot,porchSlotKey(state));
  }
  assert.ok(people.every(person=>g.steps[person].step===3));
  validateRecord(state);
});

test('05시 방문 한도를 썼으면 06시 약속 손님도 09시까지 기다린다',()=>{
  const state=prepared(),g=gate(state);
  at(state,2,5);
  g.steps['편도아']={step:2,at:0,replyDay:0};
  g.steps['사현서']={step:2,at:1,replyDay:1};
  assert.deepEqual(settleGateNotes(state).arrivals,['편도아']);
  assert.equal(gateMorningDay(state),1);
  at(state,2,6);
  assert.equal(newGuests(settleGateNotes(state)),0);
  assert.equal(g.steps['사현서'].step,2);
  at(state,2,9);
  assert.deepEqual(settleGateNotes(state).arrivals,['사현서']);
});

test('손님이 떠나고 차림·빈도를 바꾸거나 저장을 다시 열어도 같은 시간대는 차 있다',()=>{
  let state=prepared(),g=gate(state);
  g.steps['편도아']={step:2,at:0,replyDay:0};
  g.lastMorning=0;
  assert.deepEqual(settleGateNotes(state)?.arrivals,['편도아']);
  const key=porchSlotKey(state);
  g.steps['편도아'].step=4;
  g.guests=[];
  state=restoreRecord(structuredClone(state));g=gate(state);
  for(const frequency of ['끔','적게','많이','아주 많이']) {
    updatePorchSettings(state,{frequency});setPorchProp(state,'porch-books');
    state.clock.elapsedMinutes+=10;
    assert.equal(porchSlotKey(state),key);
    assert.equal(newGuests(settleGateNotes(state)),0);
  }
  assert.equal(g.arrivalSlots[key],true);
  assert.match(gateView(state),/data-gate-collapse="tray-scent"[\s\S]*이번 시간대에는 손님이 다녀갔어\./);
});

test('밤의 자정과 같은 날짜의 시각 되돌리기가 방문 한도를 초기화하지 않는다',()=>{
  const state=prepared(),g=gate(state);
  g.steps['편도아']={step:2,at:0,replyDay:0};
  g.steps['사현서']={step:2,at:1,replyDay:0};
  at(state,1,21);assert.equal(newGuests(settleGateNotes(state)),1);
  const night=porchSlotKey(state);
  for(const [hour,minute] of [[0,0],[1,0],[4,59]]) {
    at(state,2,hour,minute);assert.equal(porchSlotKey(state),night);
    assert.equal(newGuests(settleGateNotes(state)),0);
  }
  at(state,2,9);assert.equal(newGuests(settleGateNotes(state)),1);
  const key=porchSlotKey(state), t=worldTime(state), date=new Date(Date.UTC(t.year,t.month-1,t.dayOfMonth)).toISOString().slice(0,10);
  correctWorldClock(state,{date,time:'10:00'});settleGateNotes(state);
  correctWorldClock(state,{date,time:'09:00'});
  assert.equal(porchSlotKey(state),key);assert.equal(newGuests(settleGateNotes(state)),0);
});

test('마고와 단골도 한 시간대의 유일한 손님이며 추가 방문이 붙지 않는다',()=>{
  let rare=false,close=false;
  for(let seed=0;seed<80 && (!rare || !close);seed++) {
    const state=prepared('rare-limit-'+seed);
    if(rare) GATE_NOTES_28.forEach((entry,i)=>state.log.push({id:'close-'+i,role:'system',turn:0,place:'bellgate',affinityShift:{person:entry.person,points:40},text:'친한 사이'}));
    at(state,1,9);const result=settleGateNotes(state),guests=gate(state).guests;
    if(!guests.some(guest=>guest.rare || guest.close)) continue;
    assert.equal(newGuests(result),1);assert.equal(guests.length,1);
    rare ||= Boolean(guests[0].rare);close ||= Boolean(guests[0].close);
    for(let hour=10;hour<17;hour++) {at(state,1,hour);assert.equal(newGuests(settleGateNotes(state)),0);}
    validateRecord(state);
  }
  assert.ok(rare && close,'귀한 손님과 단골의 실제 방문 경로를 모두 확인');
});

test('옛 저장의 이미 온 손님·완료된 약속도 현재 시간대 한도를 복구한다',()=>{
  for(const kind of ['guest','dropIn','promise']) {
    const state=prepared(),g=gate(state),key=porchSlotKey(state);
    delete g.arrivalSlots;
    if(kind==='guest') g.guests=[{person:'마고',rare:true,seat:'G',mood:'star',done:{},arrivedSlot:key}];
    if(kind==='dropIn') g.dropSlot={key,n:2};
    if(kind==='promise') g.steps['편도아']={step:4,at:state.clock.elapsedMinutes};
    state.clock.elapsedMinutes+=15;
    assert.equal(newGuests(settleGateNotes(state)),0,kind);
    assert.equal(g.arrivalSlots[key],true,kind);
    g.guests=[];
    assert.equal(newGuests(settleGateNotes(restoreRecord(structuredClone(state)))),0);
    validateRecord(state);
  }
});

test('부재 중 흔적도 시간대당 하나이며 한도 기록은 오래 플레이해도 작게 유지된다',()=>{
  const state=prepared();state.place='tower3';
  for(let day=1;day<=20;day++) for(const hour of [9,17,21]) {
    at(state,day,hour);settleGateNotes(state);
    const traces=gate(state).traces.map(trace=>`${trace.day}:${trace.slot}`);
    assert.equal(new Set(traces).size,traces.length);
    assert.ok(Object.keys(gate(state).arrivalSlots).length<=12);
  }
  assert.ok(Object.keys(gate(state).arrivalSlots).length>0);
  assert.equal(validGate(gate(state)),true);
  state.place='tower0';
  validateRecord(state);
  const bad=structuredClone(gate(state));bad.arrivalSlots={'invalid':true};
  assert.equal(validGate(bad),false);
});
