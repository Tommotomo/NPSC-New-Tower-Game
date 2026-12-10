import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {initialGate} from '../dist/game/gate-notes-data.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {leavePorch, movePorchSeat, newPorchActor, PORCH_MOB_ANIMATIONS, PORCH_SEATS, PORCH_WALK_SPEED, porchRoute, stepPorchActor} from '../dist/ui/porch-people-core.js';
import {spriteCell} from '../dist/ui/yard-people-core.js';

const layout=JSON.parse(readFileSync(new URL('../dist/assets/yard/character/characters.json',import.meta.url))).layouts.dir5;
const options={animations:layout.animations,rand:()=>0.8};
function advance(actor, until, callback=()=>{}) {
  for (let i=0;i<1000 && !until(actor);i++) { const from={x:actor.x,y:actor.y}; stepPorchActor(actor,50,options); callback(actor,from); }
  assert.ok(until(actor),'동작이 유한 시간 안에 끝난다');
}

test('평상의 네 자리 모두 맵 밖에서 들어와 자기 자리에 서고 출구로 걸어 나간다',()=>{
  for (const seat of Object.keys(PORCH_SEATS)) {
    const person=newPorchActor(seat,seat), start={x:person.x,y:person.y};
    assert.ok(start.y<0 || start.x<0 || start.x>552);
    const faces=new Set(), frames=new Set();
    advance(person,p=>p.phase==='present',(p,from)=>{
      assert.ok(Math.hypot(p.x-from.x,p.y-from.y)<=PORCH_WALK_SPEED*0.05+0.001,'순간 이동하지 않는다');
      if (seat!=='F') assert.ok(!(p.x>326 && p.x<394 && p.y>119 && p.y<165),'찻상을 가로지르지 않는다');
      faces.add(p.face); frames.add(spriteCell(p,layout).col);
    });
    assert.equal(person.x,PORCH_SEATS[seat].x); assert.equal(person.y,PORCH_SEATS[seat].y);
    assert.equal(frames.size,4,'걷기 네 프레임을 사용한다');
    if (seat==='L' || seat==='R') assert.ok(faces.size>=3,'길이 꺾이면 방향도 바뀐다');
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
  assert.ok(!person.path.some(point=>point.x===PORCH_SEATS.R.x),'도착하지 않은 방석을 거치지 않는다');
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
  assert.equal(person.mode,'walk');
  assert.ok(Math.abs(person.path[0].x-PORCH_SEATS.L.x)<=14);
  advance(person,p=>p.mode==='idle');
  person.hold=0;
  stepPorchActor(person,50,{...options,rand:()=>0.9});
  assert.equal(person.face,'side');
});

test('손님 순서 변경으로 자리가 달라져도 찻상 아래 통로로 걸어서 옮긴다',()=>{
  const person=newPorchActor('guest','L');
  advance(person,p=>p.phase==='present');
  const start={x:person.x,y:person.y};
  movePorchSeat(person,'R');
  assert.deepEqual({x:person.x,y:person.y},start);
  advance(person,p=>p.phase==='present',p=>assert.ok(!(p.x>326 && p.x<394 && p.y>119 && p.y<165)));
  assert.equal(person.x,PORCH_SEATS.R.x);
  assert.equal(person.flip,true);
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
  assert.equal(person.x,100); assert.equal(person.y,90);
  leavePorch(person);
  for(let n=0;n<10;n++) stepPorchActor(person,50,options);
  movePorchSeat(person,'G');
  advance(person,p=>p.phase==='present');
  assert.equal(person.y,90);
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
  assert.deepEqual(porchRoute('R').at(-1),{x:414,y:152});
});
