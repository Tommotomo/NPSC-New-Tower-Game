import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {initialGate} from '../dist/game/gate-notes-data.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {assignPorchSeats, leavePorch, movePorchSeat, newPorchActor, PORCH_MOB_ANIMATIONS, PORCH_SEATS, PORCH_WALK_SPEED, porchRoute, stepPorchActor} from '../dist/ui/porch-people-core.js';
import {spriteCell} from '../dist/ui/yard-people-core.js';

const layout=JSON.parse(readFileSync(new URL('../dist/assets/yard/character/characters.json',import.meta.url))).layouts.dir5;
const options={animations:layout.animations,rand:()=>0.8};
function advance(actor, until, callback=()=>{}) {
  for (let i=0;i<1000 && !until(actor);i++) { const from={x:actor.x,y:actor.y}; stepPorchActor(actor,50,options); callback(actor,from); }
  assert.ok(until(actor),'동작이 유한 시간 안에 끝난다');
}

const tableBounds=[[166,110,234,158],[288,88,356,136],[412,110,480,158]];
function outsideTables(p) {
  assert.ok(tableBounds.every(([x0,y0,x1,y1])=>!(p.x>x0 && p.x<x1 && p.y>y0 && p.y<y1)),'세 테이블을 가로지르지 않는다');
}

test('정원 세 의자와 대문·담장 자리 모두 맵 밖에서 들어와 자기 자리에서 출구로 걸어 나간다',()=>{
  for (const seat of Object.keys(PORCH_SEATS)) {
    const person=newPorchActor(seat,seat), start={x:person.x,y:person.y};
    assert.ok(start.y<0 || start.y>212 || start.x<0 || start.x>552);
    const faces=new Set(), frames=new Set();
    advance(person,p=>p.phase==='present',(p,from)=>{
      assert.ok(Math.hypot(p.x-from.x,p.y-from.y)<=PORCH_WALK_SPEED*0.05+0.001,'순간 이동하지 않는다');
      outsideTables(p);
      faces.add(p.face); frames.add(spriteCell(p,layout).col);
    });
    assert.equal(person.x,PORCH_SEATS[seat].x); assert.equal(person.y,PORCH_SEATS[seat].y);
    assert.equal(frames.size,4,'걷기 네 프레임을 사용한다');
    if (PORCH_SEATS[seat].sit) assert.ok(faces.size>=2,'길이 꺾이면 방향도 바뀐다');
    leavePorch(person);
    advance(person,p=>p.phase==='gone');
    assert.deepEqual({x:person.x,y:person.y},start);
  }
});

test('입장 도중 손님이 떠나면 이미 걸어온 길로 돌아가고 출발 시차를 준다',()=>{
  const person=newPorchActor('guest','R',{delay:650});
  const start={x:person.x,y:person.y};
  stepPorchActor(person,500,options);
  assert.deepEqual({x:person.x,y:person.y},start);
  stepPorchActor(person,150,options);
  for(let n=0;n<70;n++) stepPorchActor(person,50,options);
  const distance=Math.hypot(person.x-start.x,person.y-start.y);
  assert.ok(distance>30);
  leavePorch(person);
  const path=structuredClone(person.path);
  leavePorch(person);
  assert.deepEqual(person.path,path,'화면 재갱신으로 퇴장 경로를 다시 시작하지 않는다');
  assert.ok(!person.path.some(point=>point.x===PORCH_SEATS.R.x),'도착하지 않은 의자를 거치지 않는다');
  advance(person,p=>p.phase==='gone');
});

test('머무는 중 방향별 대기·서성임·액션 프레임을 사용한다',()=>{
  const person=newPorchActor('guest','L');
  advance(person,p=>p.phase==='present');
  person.hold=0;
  stepPorchActor(person,50,{...options,rand:()=>0.4});
  assert.equal(person.mode,'act');
  const cells=new Set();
  for(let n=0;n<40 && person.mode==='act';n++) {
    stepPorchActor(person,50,options);
    if(person.mode==='act') cells.add(spriteCell(person,layout).col);
  }
  assert.equal(cells.size,4); assert.equal(person.mode,'idle');
  person.hold=0;
  stepPorchActor(person,50,{...options,rand:()=>0.1});
  assert.equal(person.mode,'act','앉은 손님은 의자에서 서성이지 않는다');
  advance(person,p=>p.mode==='idle');
  assert.equal(person.x,PORCH_SEATS.L.x);
  assert.equal(person.y,PORCH_SEATS.L.y);
  person.hold=0;
  stepPorchActor(person,50,{...options,rand:()=>0.9});
  assert.equal(person.face,'downSide');
  assert.equal(person.flip,false,'세 의자 모두 오른쪽 테이블을 본다');
  const waiting=newPorchActor('waiting','G');
  advance(waiting,p=>p.phase==='present');
  waiting.hold=0;
  stepPorchActor(waiting,50,{...options,rand:()=>0.1});
  assert.equal(waiting.mode,'walk','서 있는 손님은 주변을 서성인다');
});

test('손님 순서 변경으로 자리가 달라져도 찻상 아래 통로로 걸어서 옮긴다',()=>{
  const person=newPorchActor('guest','L');
  advance(person,p=>p.phase==='present');
  const start={x:person.x,y:person.y};
  movePorchSeat(person,'R');
  assert.deepEqual({x:person.x,y:person.y},start);
  advance(person,p=>p.phase==='present',outsideTables);
  assert.equal(person.x,PORCH_SEATS.R.x);
  assert.equal(person.flip,false);
});

test('마고 등 모브 손님도 입퇴장하며 움직임 줄이기는 즉시 정적인 자리로 간다',()=>{
  const person=newPorchActor('mago','G');
  for(let i=0;i<80;i++) stepPorchActor(person,50,{animations:PORCH_MOB_ANIMATIONS,rand:()=>0.8});
  assert.equal(person.phase,'present');
  person.hold=0;
  stepPorchActor(person,50,{animations:PORCH_MOB_ANIMATIONS,rand:()=>0.4});
  assert.equal(person.mode,'idle','없는 액션 프레임을 사용하지 않는다');
  const quiet=newPorchActor('quiet','R',{delay:500});
  stepPorchActor(quiet,0,{...options,still:true});
  assert.equal(quiet.phase,'present'); assert.equal(quiet.x,PORCH_SEATS.R.x); assert.equal(quiet.frame,0);
  leavePorch(quiet);
  stepPorchActor(quiet,0,{...options,still:true});
  assert.equal(quiet.phase,'gone');
});

test('입장 중 자리 변경과 퇴장 취소도 현재 위치에서 경로를 이어 간다',()=>{
  const person=newPorchActor('guest','R');
  for(let n=0;n<80;n++) stepPorchActor(person,50,options);
  movePorchSeat(person,'G');
  advance(person,p=>p.phase==='present');
  assert.equal(person.x,PORCH_SEATS.G.x); assert.equal(person.y,PORCH_SEATS.G.y);
  leavePorch(person);
  for(let n=0;n<10;n++) stepPorchActor(person,50,options);
  movePorchSeat(person,'G');
  advance(person,p=>p.phase==='present');
  assert.equal(person.y,PORCH_SEATS.G.y);
  movePorchSeat(person,'R');
  for(let n=0;n<30;n++) stepPorchActor(person,50,options);
  leavePorch(person);
  advance(person,p=>p.phase==='gone');
  assert.deepEqual({x:person.x,y:person.y},porchRoute('R')[0]);
});

test('화면 생성은 입장 여부나 저장 데이터를 바꾸지 않고 방문별 키를 만든다',()=>{
  const state=createGame({name:'평상 동작 검수'});
  state.place='tower0'; state.tower.clearedFloors=[10]; state.tower.yard.gate=initialGate();
  state.tower.yard.gate.guests=[{person:'편도아',seat:'L',arrivedSlot:'1:1',done:{}}];
  const before=structuredClone(state), first=gateView(state);
  assert.equal(gateView(state),first);
  assert.deepEqual(state,before);
  assert.match(first,/data-porch-actor=/);
  assert.match(first,/data-porch-seat="L"/);
  assert.doesNotMatch(first,/is-walk|is-late/);
  state.tower.yard.gate.guests[0].arrivedSlot='4:1';
  assert.notEqual(gateView(state),first);
  assert.deepEqual(porchRoute('R').at(-1),{x:384,y:152});
});

test('쪽지·찻자리 손님을 함께 배정하고 세 번째 의자는 저장 데이터를 바꾸지 않고 사용한다',()=>{
  const guests=[
    {kind:'note',person:'쪽지 손님',preferredSeat:'G'},
    {kind:'tea',person:'왼쪽',preferredSeat:'L'},
    {kind:'tea',person:'오른쪽',preferredSeat:'R'},
    {kind:'tea',person:'추가 손님',preferredSeat:'G'},
    {kind:'tea',person:'초면',preferredSeat:'F',unmet:true},
  ];
  const before=structuredClone(guests), placed=assignPorchSeats(guests);
  assert.deepEqual(guests,before);
  assert.equal(new Set(placed.map(a=>a.seatKey)).size,5);
  assert.equal(placed.find(a=>a.person==='추가 손님').seatKey,'C');
  assert.equal(placed.find(a=>a.person==='초면').seatKey,'F');
});

test('귀한 손님은 대문 자리를 사용하고 넘친 손님은 선택할 때 중복 없이 표시한다',()=>{
  const guests=[
    {kind:'note',person:'쪽지 손님',preferredSeat:'G'},
    {kind:'tea',person:'마고',rare:true,preferredSeat:'G'},
    ...['A','B','C','D'].map(person=>({kind:'tea',person,preferredSeat:'L'})),
  ];
  const placed=assignPorchSeats(guests);
  assert.equal(placed.find(a=>a.person==='마고').seatKey,'G');
  const seats=placed.map(a=>a.seatKey).filter(Boolean);
  assert.equal(new Set(seats).size,seats.length);
  const overflow=placed.find(a=>!a.seatKey);
  const selected=assignPorchSeats(guests.map(a=>({...a,active:a.person===overflow.person})));
  assert.ok(selected.find(a=>a.person===overflow.person).seatKey);
});
