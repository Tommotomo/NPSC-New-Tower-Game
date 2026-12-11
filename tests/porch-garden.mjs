import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {initialGate, PORCH_PROPS, PORCH_TRAY_SLOTS} from '../dist/game/gate-notes-data.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {gateView} from '../dist/ui/yard-gate.js';

function state() {
  const s=createGame({name:'정원 배치 검수'});
  s.place='tower0'; s.tower.clearedFloors=[10]; s.tower.yard.gate=initialGate();
  s.clock={startDate:'2026-07-11',elapsedMinutes:0};
  return s;
}

test('정원 배경은 24색 276×106 원본이며 표시 크기는 모든 시간대에서 552×212다',()=>{
  const png=readFileSync(new URL('../dist/assets/yard/porch-garden.png',import.meta.url));
  assert.equal(png.subarray(1,4).toString(),'PNG');
  assert.equal(png.readUInt32BE(16),276);
  assert.equal(png.readUInt32BE(20),106);
  assert.equal(png[25],3,'팔레트 PNG');
  let colors=0;
  for(let p=8;p<png.length;) {
    const length=png.readUInt32BE(p), type=png.subarray(p+4,p+8).toString();
    if(type==='PLTE')colors=length/3;
    p+=length+12;
  }
  assert.equal(colors,24);
  for(const month of ['07','12'])for(const hour of [6,12,18,22]) {
    const s=state();s.clock={startDate:`2026-${month}-11`,elapsedMinutes:hour*60};
    const html=gateView(s);
    assert.match(html,/class="gate-map" src="\.\/assets\/yard\/porch-garden\.png" width="552" height="212"/);
    assert.doesNotMatch(html,/src="[^" ]*porch-(?:day|mist|sunset|night|rain|snow)\.png"/);
  }
});

test('음식 세 칸은 각 상판 안에 있고 장식은 음식·의자와 다른 영역에 배치된다',()=>{
  const tops=[[166,110,234,150],[288,88,356,128],[412,110,480,150]];
  PORCH_TRAY_SLOTS.forEach((slot,i)=>{
    const [x0,y0,x1,y1]=tops[i];
    // 공용 차·음식은 원본 위 4px, 아래 2px가 투명하다. 실제 그림이 상판 안에 들어간다.
    assert.ok(slot.x-18>=x0 && slot.x+18<=x1 && slot.y-28>=y0 && slot.y-4<=y1);
    for(const prop of PORCH_PROPS) {
      const px=prop.x-prop.ax,py=prop.y-prop.ay;
      assert.ok(px+prop.w<=x0 || px>=x1 || py+prop.h<=y0 || py>=y1,`${prop.file}: 음식 상판을 덮지 않는다`);
    }
  });
});

test('세 음식과 여러 손님을 함께 그려도 자리 중복·저장 데이터 변경이 없다',()=>{
  const s=state(),g=s.tower.yard.gate;
  const dish=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  g.tea.tray=Array.from({length:3},()=>({itemId:dish,qty:2,at:0,fresh:true}));
  g.guests=['편도아','권파도','채이레'].map((person,i)=>({person,seat:['L','R','G'][i],done:{},arrivedSlot:'1:1'}));
  const before=structuredClone(s),html=gateView(s);
  assert.deepEqual(s,before);
  const seats=[...html.matchAll(/data-porch-seat="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(seats).size,3);
  assert.deepEqual(seats.sort(),['C','L','R']);
  assert.equal((html.match(/class="gate-dish"/g)||[]).length,3);
});

test('첫 인사 손님은 대문에서 맞이하고 재방문한 세 번째 손님은 가운데 의자를 쓴다',()=>{
  const s=state(),g=s.tower.yard.gate;
  g.guests=[{person:'채이레',seat:'G',first:true,done:{},arrivedSlot:'1:1'}];
  assert.match(gateView(s),/data-porch-seat="G"/);
  g.guests[0].first=false;
  assert.match(gateView(s),/data-porch-seat="C"/);
  assert.equal(g.guests[0].seat,'G','기존 저장 좌석은 유지한다');
});
