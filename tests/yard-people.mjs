// 뒤뜰을 돌아다니는 사람 캐릭터의 순수 로직.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canCouple,COUPLE_CHANCE,COUPLE_RANGE,endCouple,startCouple,stepCouple,castEntries,facingOf,FACES,LAB_FLOOR,layoutForSize,newPerson,PET_CHANCE,pickLabTarget,pickPlace,planLabPath,relocate,spriteCell,stepPerson,TOGETHER_CHANCE,YARD_PLACES} from '../dist/ui/yard-people-core.js';
import {pngDataSize,readYardSprite,validPlayerProfile,editedPlayerProfile,playerEdits,validYardSprite} from '../dist/game/player-profile.js';
import {YARD_DROP_INS,yardCast,yardDropIns} from '../dist/game/yard.js';
import {initialWorldClock} from '../dist/game/world-clock.js';
import {createGame} from '../dist/game/engine.js';
import {annexStage,resetAnnexPetPreview,tickAnnexDog} from '../dist/ui/yard-annex.js';

const config=JSON.parse(readFileSync(new URL('../dist/assets/yard/character/characters.json',import.meta.url),'utf8'));
const L5=config.layouts.dir5, L3=config.layouts.dir3;
const anim=L3.animations, anim5=L5.animations;
const seq=values=>{ let i=0; return ()=>values[i++%values.length]; };
// 자리 하나짜리 장면: near()가 돌려줄 곳을 spot.next로 정한다.
const geo=spot=>({anchors:[{x:0,y:0}],near:()=>({...spot.next}),path:(from,to)=>[to]});

test('NPC 통합 시트 목록: characters.json과 평상용 yard-sheets.js가 같고, 그림은 모두 192×720 PNG다',async()=>{
  const {YARD_SHEETS,yardSheetOf}=await import('../dist/ui/yard-sheets.js');
  const listed=config.characters.filter(entry=>entry.id!=='preset');
  assert.deepEqual(Object.keys(YARD_SHEETS).sort(),listed.map(entry=>entry.name).sort());
  for (const entry of config.characters) {
    assert.equal(entry.layout,'dir5',entry.name);
    if (entry.id!=='preset') assert.equal(YARD_SHEETS[entry.name].file,entry.file);
    const head=readFileSync(new URL('../dist/assets/yard/character/'+entry.file,import.meta.url));
    assert.equal(head.readUInt32BE(16),192,entry.file); assert.equal(head.readUInt32BE(20),720,entry.file);
  }
  for (const sheet of Object.values(YARD_SHEETS)) assert.ok(sheet.head>=24 && sheet.head<=34,String(sheet.head));
  assert.equal(yardSheetOf('사현서').file,'npc-02.png');
  assert.equal(yardSheetOf('마고').file,'npc-r01.png');
  assert.equal(yardSheetOf('도톰').file,'npc-r04.png');
  assert.equal(yardSheetOf('윤가람'),null);
});

test('시트 규격은 새 16x32 통합 시트와 예전 64px 시트 둘이다',()=>{
  // 새 시트: 192×720, 48px 칸 4×15. 대기 · 걷기 · 액션이 다섯 방향씩 다섯 줄.
  assert.equal(config.defaultLayout,'dir5');
  assert.deepEqual([L5.cell,L5.columns,L5.rows,L5.width,L5.height],[48,4,15,192,720]);
  assert.deepEqual(L5.faces,[...FACES]);
  assert.deepEqual([anim5.idle.row,anim5.walk.row,anim5.act.row],[0,5,10]);
  for (const set of [anim5.idle,anim5.walk,anim5.act]) { assert.equal(set.frames,4); assert.equal(set.durations.length,4); }
  // 예전 시트: 384×448, 64px 칸 6×7.
  assert.deepEqual([L3.cell,L3.columns,L3.rows,L3.width,L3.height],[64,6,7,384,448]);
  assert.equal(anim.idle.durations.length,anim.idle.frames);
  assert.equal(anim.walk.durations.length,anim.walk.frames);
  for (const entry of config.characters) {
    assert.match(entry.file,/^[a-z0-9-]+\.png$/u);
    assert.ok(config.layouts[entry.layout],entry.id);
    if (entry.pose) assert.equal(entry.pose.durations.length,config.layouts[entry.layout].animations.pose.frames);
  }
  assert.equal(layoutForSize(config.layouts,192,720),'dir5');
  assert.equal(layoutForSize(config.layouts,384,448),'dir3');
  assert.equal(layoutForSize(config.layouts,192,240),null);
  // 플레이어 그림은 저장 기록마다 프로필에서 넣는다. 공용 목록에 박아 두지 않는다.
  assert.ok(!config.characters.some(entry=>entry.id==='player'));
  assert.equal(anim.pose.durations.length,anim.pose.frames);
});

test('동거인 설정과 프로필 스프라이트에 따라 나타나는 사람이 정해진다',()=>{
  const list=config.characters, sheet='data:image/png;base64,AAAA';
  const ids=cast=>castEntries(cast,list).map(entry=>entry.id);
  assert.deepEqual(ids({player:false,sheet:null,mate:null}),[]);
  assert.deepEqual(ids({player:true,sheet,mate:null}),['player']);
  assert.deepEqual(ids({player:true,sheet,mate:'사현서'}),['player','npc-02']);
  // 내 스프라이트가 없으면 내 캐릭터는 나오지 않고, 동거인은 따로 나온다.
  assert.deepEqual(ids({player:true,sheet:null,mate:'사현서'}),['npc-02']);
  // 뒤뜰용 그림이 없는 동거인은 보이지 않는다. 기본 몸은 누구의 그림도 아니다.
  assert.deepEqual(ids({player:true,sheet,mate:'그림 없는 사람'}),['player']);
  assert.deepEqual(ids({player:true,sheet,mate:'기본 몸'}),['player']);
  assert.deepEqual(ids(null),[]);
  const [mine,mate]=castEntries({player:true,sheet,mate:'사현서'},list);
  assert.equal(mine.src,sheet); assert.equal(mine.own,true);
  assert.equal(mate.src,'npc-02.png'); assert.equal(mate.own,false); assert.equal(mate.pose,null);
  assert.equal(mine.layout,null); assert.equal(mate.layout,'dir5');
  // 잠시 들른 마고 · 도톰은 동거인 뒤에 나오고, 손님 표시가 붙는다. 동거인과 겹치면 한 번만.
  assert.deepEqual(ids({player:true,sheet,mate:'사현서',visitors:['마고','도톰']}),['player','npc-02','npc-r01','npc-r04']);
  assert.deepEqual(ids({player:false,sheet:null,mate:'마고',visitors:['마고']}),['npc-r01']);
  assert.deepEqual(ids({player:false,sheet:null,mate:null,visitors:['그림 없는 사람']}),[]);
  const guest=castEntries({visitors:['도톰']},list)[0];
  assert.equal(guest.visitor,true); assert.equal(guest.src,'npc-r04.png');
});

test('마고와 도톰은 게임 날마다 정해진 시간에 가끔 뒤뜰에 들른다',()=>{
  const clock=initialWorldClock(Date.parse('2026-03-01T00:00:00Z'));
  const at=(id,day,hour,gate)=>({id,clock:{...clock,elapsedMinutes:(day+1)*1440+hour*60-8*60},player:{name:'갑'},
    tower:{clearedFloors:[10],yard:{v:1,home:{mate:null,solo:false},...(gate ? {gate} : {})}}});
  // 저장 기록 여러 개 × 날 여러 날 동안: 들르는 시간은 정해진 범위 안이고, 머무는 시간만큼 이어진다.
  const seen={마고:0,도톰:0};
  for (let id=1; id<=20; id++) for (let day=0; day<10; day++) {
    const hours=Object.fromEntries(YARD_DROP_INS.map(v=>[v.name,[]]));
    for (let hour=0; hour<24; hour++) for (const name of yardDropIns(at('s'+id,day,hour))) hours[name].push(hour);
    for (const v of YARD_DROP_INS) {
      const list=hours[v.name];
      if (!list.length) continue;
      seen[v.name]++;
      assert.equal(list.length,v.stay);
      assert.ok(list[0]>=v.hours[0] && list[0]<v.hours[1]);
      assert.deepEqual(list,Array.from({length:v.stay},(_,i)=>list[0]+i));
    }
  }
  assert.ok(seen.마고>20 && seen.마고<140,'마고가 들르는 날 '+seen.마고);
  assert.ok(seen.도톰>20 && seen.도톰<140,'도톰이 들르는 날 '+seen.도톰);
  // 평상 손님으로 와 있으면 뒤뜰에는 나오지 않는다.
  let hit=null;
  for (let id=1; id<=40 && !hit; id++) for (let hour=8; hour<20 && !hit; hour++) if (yardDropIns(at('p'+id,0,hour)).includes('마고')) hit=[id,hour];
  assert.ok(hit);
  assert.ok(!yardDropIns(at('p'+hit[0],0,hit[1],{guests:[{person:'마고',rare:true}]})).includes('마고'));
  // 뒤뜰이 열리기 전에는 아무도 오지 않는다.
  assert.deepEqual(yardDropIns({...at('s1',0,12),tower:{clearedFloors:[],yard:{v:1}}}),[]);
});

// 규격대로의 PNG 머리만 만든다(IHDR까지). 뒤의 내용은 크기 판정에 쓰이지 않는다.
const pngHead=(w,h)=>{
  const b=Buffer.alloc(33); Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]).copy(b,0);
  b.writeUInt32BE(13,8); b.write('IHDR',12,'latin1'); b.writeUInt32BE(w,16); b.writeUInt32BE(h,20);
  return 'data:image/png;base64,'+b.toString('base64');
};

test('뒤뜰 스프라이트는 192×720 통합 시트(예전 384×448 시트도) PNG 또는 http(s) 주소만 받는다',()=>{
  const real='data:image/png;base64,'+readFileSync(new URL('../dist/assets/yard/character/npc-02.png',import.meta.url)).toString('base64');
  assert.deepEqual(pngDataSize(real),{width:192,height:720});
  assert.ok(validYardSprite(real));
  assert.ok(validYardSprite(pngHead(384,448)));
  assert.ok(validYardSprite(pngHead(192,720)));
  assert.ok(!validYardSprite(pngHead(192,240)));
  assert.ok(!validYardSprite(pngHead(576,240)));
  assert.ok(!validYardSprite(pngHead(384,384)));
  assert.ok(!validYardSprite(pngHead(768,896)));
  assert.ok(!validYardSprite('data:image/webp;base64,AAAA'));
  assert.ok(validYardSprite('https://example.com/me.png'));
  assert.ok(!validYardSprite('javascript:alert(1)'));
  assert.equal(readYardSprite('  '),'');
  assert.throws(()=>readYardSprite(pngHead(64,64)),/192×720/u);
});

test('프로필 편집에서 스프라이트를 넣고 빼면 저장 기록의 내 캐릭터에 반영된다',()=>{
  const base={name:'나',presetId:null,aliases:[],avatar:'',sheet:{stats:{},resources:{}}};
  const sprite=pngHead(384,448);
  assert.deepEqual(playerEdits({...base},{...base,yardSprite:sprite}),{yardSprite:sprite});
  assert.deepEqual(playerEdits({...base,yardSprite:sprite},{...base,yardSprite:sprite}),{});
  assert.deepEqual(playerEdits({...base,yardSprite:sprite},{...base,yardSprite:''}),{yardSprite:''});
  assert.deepEqual(playerEdits({...base},{...base}),{});
  const added=editedPlayerProfile({...base,description:'',sheet:base.sheet},{yardSprite:sprite},0);
  assert.equal(added.yardSprite,sprite);
  const removed=editedPlayerProfile(added,{yardSprite:''},0);
  assert.ok(!Object.hasOwn(removed,'yardSprite'));
  assert.throws(()=>editedPlayerProfile(added,{yardSprite:pngHead(10,10)},0));
});

test('뒤뜰에 나올 사람은 저장 기록의 내 스프라이트를 쓴다',()=>{
  const sprite=pngHead(384,448);
  const state=(player,home,floors=[10])=>({player,tower:{clearedFloors:floors,yard:{v:1,home}}});
  assert.deepEqual(yardCast(state({name:'갑',yardSprite:sprite},{mate:'사현서',solo:false})),{player:true,sheet:sprite,mate:'사현서',visitors:[]});
  // 플레이어마다 저장 기록이 따로라, 스프라이트를 넣지 않은 기록의 내 캐릭터는 나오지 않는다.
  assert.deepEqual(yardCast(state({name:'을'},{mate:'사현서',solo:false})),{player:false,sheet:null,mate:'사현서',visitors:[]});
  assert.deepEqual(yardCast(state({name:'병',yardSprite:sprite},{mate:null,solo:false})),{player:false,sheet:sprite,mate:null,visitors:[]});
  assert.deepEqual(yardCast(state({name:'정',yardSprite:sprite},{mate:null,solo:true})),{player:true,sheet:sprite,mate:null,visitors:[]});
  assert.deepEqual(yardCast(state({name:'무',yardSprite:sprite},{mate:'사현서',solo:true},[])),{player:false,sheet:null,mate:null,visitors:[]});
});

test('장소는 고양이 방·강아지 방·목장·연구실·의상실 가운데 하나다',()=>{
  assert.deepEqual(YARD_PLACES,['cat','dog','ranch','lab','wardrobe']);
  for (const r of [0,0.26,0.51,0.76,0.999]) assert.ok(YARD_PLACES.includes(pickPlace(()=>r)));
  for (const place of YARD_PLACES) assert.notEqual(pickPlace(()=>0,place),place);
});

test('연구실 경로는 중앙 작업대와 의자를 가로지르지 않고 사방 통로로 우회한다',()=>{
  const table={x0:122,x1:430,y0:154,y1:272};
  const hitsTable=(a,b)=>{
    for (let i=0;i<=40;i++) {
      const t=i/40, x=a.x+(b.x-a.x)*t, y=a.y+(b.y-a.y)*t;
      if (x>table.x0 && x<table.x1 && y>table.y0 && y<table.y1) return true;
    }
    return false;
  };
  let seed=42;
  const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  assert.equal(LAB_FLOOR.zones.length,4);
  for (let i=0;i<300;i++) {
    const a=pickLabTarget(rand), b=pickLabTarget(rand);
    const pts=[a,...planLabPath(a,b)];
    for (let k=0;k<pts.length-1;k++) {
      assert.equal(hitsTable(pts[k],pts[k+1]),false,`segment ${k} crossed table: ${JSON.stringify([pts[k],pts[k+1]])}`);
    }
  }
});

test('두 사람은 보통 다른 맵에 있고 드물게만 같은 맵에 있다',()=>{
  assert.equal(TOGETHER_CHANCE,0.15);
  // 난수를 고정해 갈림길을 확인한다: 첫 값이 확률 판정, 다음 값이 후보 고르기.
  assert.equal(pickPlace(seq([0.14,0]),null,['dog']),'dog');
  assert.notEqual(pickPlace(seq([0.15,0]),null,['dog']),'dog');
  assert.notEqual(pickPlace(seq([0.99,0.99]),null,['dog']),'dog');
  // 옮길 때는 지금 있는 곳으로 돌아가지 않는다. 남은 곳이 상대가 있는 맵뿐이면 그리로 간다.
  assert.equal(pickPlace(seq([0.5,0]),'cat',['dog']),'ranch');
  assert.equal(pickPlace(seq([0.1,0]),'cat',['dog']),'dog');
  assert.notEqual(pickPlace(seq([0.5,0.5]),'cat',['cat']),'cat');
  // 여러 번 굴리면 같은 맵에 있는 비율이 15% 언저리다.
  let n=20000, same=0, seed=12345;
  const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  for (let i=0;i<n;i++) {
    const a=newPerson('player',0,rand), b=newPerson('npc-02',0,rand,[a.place]);
    if (a.place===b.place) same++;
  }
  assert.ok(Math.abs(same/n-TOGETHER_CHANCE)<0.02,String(same/n));
  let moved=0; same=0; let a=newPerson('player',0,rand), b=newPerson('npc-02',0,rand,[a.place]);
  for (let i=0;i<n;i++) {
    const who=i%2 ? a : b, other=i%2 ? b : a;
    who.until=0; relocate(who,1,rand,[other.place]); moved++;
    if (a.place===b.place) same++;
  }
  assert.ok(Math.abs(same/moved-TOGETHER_CHANCE)<0.03,String(same/moved));
});

test('걷는 방향이 여덟 방위의 다섯 방향 그림과 뒤집기로 바뀐다',()=>{
  assert.deepEqual(facingOf(10,2),{face:'side',flip:false});
  assert.deepEqual(facingOf(-10,2),{face:'side',flip:true});
  assert.deepEqual(facingOf(1,9),{face:'down',flip:false});
  assert.deepEqual(facingOf(1,-9),{face:'up',flip:false});
  assert.deepEqual(facingOf(10,10),{face:'downSide',flip:false});
  assert.deepEqual(facingOf(-10,10),{face:'downSide',flip:true});
  assert.deepEqual(facingOf(10,-10),{face:'upSide',flip:false});
  assert.deepEqual(facingOf(-10,-10),{face:'upSide',flip:true});
  // 새 시트는 방향마다 제 줄을 쓰고, 예전 시트는 비스듬을 옆 줄로 접는다.
  const p={mode:'walk',frame:2,face:'upSide',flip:true};
  assert.deepEqual(spriteCell(p,L5),{row:anim5.walk.row+3,col:2,flip:true});
  assert.deepEqual(spriteCell(p,L3),{row:anim.walk.rows.side,col:2,flip:true});
  for (const [i,face] of FACES.entries()) {
    assert.equal(spriteCell({mode:'idle',frame:0,face,flip:false},L5).row,anim5.idle.row+i);
    assert.equal(spriteCell({mode:'act',frame:1,face,flip:false},L5).row,anim5.act.row+i);
  }
  // 정면 · 뒤는 뒤집지 않는다.
  assert.equal(spriteCell({mode:'idle',frame:0,face:'down',flip:true},L5).flip,false);
  assert.deepEqual(spriteCell({mode:'idle',frame:0,face:'down',flip:false},L3),{row:anim.idle.rows.front,col:0,flip:false});
  assert.deepEqual(spriteCell({mode:'idle',frame:0,face:'up',flip:false},L3),{row:anim.idle.rows.back,col:0,flip:false});
});

test('쉬다가 걸어가서 도착하면 다시 쉰다',()=>{
  const p=newPerson('player',0,()=>0.5);
  const spot={next:{x:100,y:100}};
  stepPerson(p,16,{geo:geo(spot),anim,rand:()=>0.5});
  assert.deepEqual([p.x,p.y,p.mode],[100,100,'idle']);
  spot.next={x:160,y:100};
  p.hold=0;
  stepPerson(p,16,{geo:geo(spot),anim,rand:seq([0.4])});
  assert.equal(p.mode,'walk'); assert.equal(p.face,'side'); assert.equal(p.flip,false);
  assert.deepEqual(spriteCell(p,L3),{row:anim.walk.rows.side,col:0,flip:false});
  assert.deepEqual(spriteCell(p,L5),{row:anim5.walk.row+2,col:0,flip:false});
  let frames=new Set();
  for (let i=0;i<200 && p.mode==='walk';i++) { stepPerson(p,50,{geo:geo(spot),anim,rand:()=>0.9}); frames.add(p.frame); }
  assert.equal(p.mode,'idle'); assert.equal(p.x,160); assert.ok(frames.size>=5);
});

test('대기는 세 프레임을 돌다가 가끔 눈을 깜빡인다',()=>{
  const p=newPerson('player',0,()=>0.5);
  p.x=10; p.y=10; p.anchor=0; p.hold=1e9; p.blinkIn=1;
  const seen=[];
  for (let i=0;i<400;i++) { stepPerson(p,20,{geo:geo({next:{x:10,y:10}}),anim,rand:()=>0.5}); if (seen.at(-1)!==p.frame) seen.push(p.frame); }
  assert.deepEqual(seen.slice(0,9),[0,1,2,0,1,2,3,4,0]);
  assert.ok(seen.every(frame=>frame>=0 && frame<anim.idle.frames));
});

test('고유 동작은 정면으로 두 바퀴 돌고 끝난다',()=>{
  const pose={durations:anim.pose.durations};  // 예전 시트의 고유 동작
  const p=newPerson('npc-02',0,()=>0.5);
  p.x=10; p.y=10; p.anchor=0; p.hold=0; p.face='side'; p.flip=true;
  stepPerson(p,16,{geo:geo({next:{x:10,y:10}}),anim,pose,rand:seq([0.75])});
  assert.equal(p.mode,'pose');
  assert.deepEqual(spriteCell(p,L3),{row:anim.pose.rows.front,col:0,flip:false});
  let ms=0; const total=pose.durations.reduce((sum,v)=>sum+v,0)*2;
  while (p.mode==='pose' && ms<total+500) { stepPerson(p,10,{geo:geo({next:{x:10,y:10}}),anim,pose,rand:()=>0.5}); ms+=10; }
  assert.equal(p.mode,'idle'); assert.ok(Math.abs(ms-total)<=20);
  // 고유 동작이 없는 캐릭터는 그 차례에 그냥 쉰다.
  const q=newPerson('player',0,()=>0.5); q.x=10; q.y=10; q.anchor=0; q.hold=0;
  stepPerson(q,16,{geo:geo({next:{x:10,y:10}}),anim,pose:null,rand:seq([0.75])});
  assert.equal(q.mode,'idle');
});

test('새 시트의 대기는 네 프레임을 돌고, 가끔 보던 방향으로 몸을 숙여 액션을 한 번 한다',()=>{
  const p=newPerson('player',0,()=>0.5);
  p.x=10; p.y=10; p.anchor=0; p.hold=1e9; p.face='downSide'; p.flip=true;
  const seen=[];
  for (let i=0;i<200;i++) { stepPerson(p,20,{geo:geo({next:{x:10,y:10}}),anim:anim5,rand:()=>0.5}); if (seen.at(-1)!==p.frame) seen.push(p.frame); }
  assert.deepEqual(seen.slice(0,6),[0,1,2,3,0,1]);
  // 쉬는 틈의 판정값이 서성이기(0.70)와 액션(0.82) 사이면 액션이다. 방향은 그대로다.
  p.hold=0;
  stepPerson(p,16,{geo:geo({next:{x:10,y:10}}),anim:anim5,rand:seq([0.75])});
  assert.equal(p.mode,'act'); assert.equal(p.face,'downSide'); assert.equal(p.flip,true);
  assert.deepEqual(spriteCell(p,L5),{row:anim5.act.row+1,col:0,flip:true});
  let ms=0; const total=anim5.act.durations.reduce((sum,v)=>sum+v,0);
  const cols=new Set();
  while (p.mode==='act' && ms<total+500) { stepPerson(p,10,{geo:geo({next:{x:10,y:10}}),anim:anim5,rand:()=>0.5}); cols.add(spriteCell(p,L5).col); ms+=10; }
  assert.equal(p.mode,'idle'); assert.ok(Math.abs(ms-total)<=20,String(ms));
  assert.deepEqual([...cols].sort(),[0,1,2,3]);
  // 새 시트는 고유 동작을 쓰지 않는다. 예전 시트는 액션 차례에 쉰다.
  const q=newPerson('npc-02',0,()=>0.5); q.x=10; q.y=10; q.anchor=0; q.hold=0;
  stepPerson(q,16,{geo:geo({next:{x:10,y:10}}),anim:anim5,pose:{durations:anim.pose.durations},rand:seq([0.83])});
  assert.equal(q.mode,'idle');
  // 그림이 예전 규격으로 바뀌면 하던 액션은 멈춘다.
  const r=newPerson('player',0,()=>0.5); r.x=10; r.y=10; r.anchor=0; r.mode='act'; r.frame=2; r.hold=1e9;
  stepPerson(r,16,{geo:geo({next:{x:10,y:10}}),anim,rand:()=>0.5});
  assert.equal(r.mode,'idle');
});

test('곁에 멍냥이가 있으면 가끔 옆으로 걸어가 그쪽을 보고 쓰다듬는다',()=>{
  assert.equal(PET_CHANCE,0.3);
  const pet={stand:{x:40,y:12},look:{x:70,y:12},pet:'고양이'};
  const p=newPerson('player',0,()=>0.5);
  p.x=10; p.y=10; p.anchor=0; p.hold=0;
  let asked=0; const seek=()=>{ asked++; return pet; };
  const g=geo({next:{x:10,y:10}});
  stepPerson(p,16,{geo:g,anim:anim5,rand:seq([0.2]),seek});
  assert.equal(asked,1); assert.equal(p.mode,'walk'); assert.equal(p.intent,pet);
  for (let i=0;i<100 && p.mode==='walk';i++) stepPerson(p,50,{geo:g,anim:anim5,rand:()=>0.9,seek});
  // 도착하면 멍냥이 쪽(오른쪽)을 보고 액션을 시작하고, 화면 쪽에 신호(cue)를 남긴다.
  assert.deepEqual([p.x,p.y,p.mode,p.face,p.flip],[40,12,'act','side',false]);
  assert.equal(p.cue,pet); assert.equal(p.intent,null);
  // 한 번 쓰다듬으면 한동안(20~45초) 다시 찾지 않는다.
  assert.ok(p.petRest>=20000 && p.petRest<=45000,String(p.petRest));
  p.mode='idle'; p.hold=0; asked=0;
  stepPerson(p,16,{geo:g,anim:anim5,rand:seq([0.2,0.9]),seek});
  assert.equal(asked,0);
  // 멍냥이가 바로 아래에 있어도 정면이 아니라 비스듬히 몸을 숙인다.
  const q=newPerson('player',0,()=>0.5); q.x=50; q.y=10; q.anchor=0; q.hold=0;
  stepPerson(q,16,{geo:geo({next:{x:50,y:10}}),anim:anim5,rand:seq([0.2]),seek:()=>({stand:{x:50,y:10},look:{x:44,y:40},pet:'강아지'})});
  assert.deepEqual([q.mode,q.face,q.flip],['act','downSide',true]);
  // 확률을 넘기거나 곁에 멍냥이가 없으면 여느 때처럼 쉰다/서성인다. 예전 시트는 찾지 않는다.
  for (const [rand,s] of [[seq([0.5,0.9]),seek],[seq([0.2,0.9]),()=>null]]) {
    const r=newPerson('player',0,()=>0.5); r.x=10; r.y=10; r.anchor=0; r.hold=0;
    stepPerson(r,16,{geo:geo({next:{x:10,y:10}}),anim:anim5,rand,seek:s});
    assert.equal(r.mode,'idle'); assert.equal(r.cue,null);
  }
  asked=0;
  const old=newPerson('npc-02',0,()=>0.5); old.x=10; old.y=10; old.anchor=0; old.hold=0;
  stepPerson(old,16,{geo:geo({next:{x:10,y:10}}),anim,rand:seq([0.2,0.9]),seek});
  assert.equal(asked,0);
});

test('두 사람이 마주치면 가운데로 모여 마주 보고 서고, 하트가 뜬 뒤 각자 쉰다',()=>{
  assert.equal(COUPLE_RANGE,64); assert.equal(COUPLE_CHANCE,0.7);
  const g={anchors:[{x:0,y:0}],near:()=>({x:0,y:0}),path:(from,to)=>[to],inside:()=>true};
  const pp=(id,x,y)=>Object.assign(newPerson(id,0,()=>0.5),{x,y,anchor:0,geo:'cat'});
  const a=pp('player',100,100), b=pp('npc-02',150,104);
  assert.ok(canCouple(a,b));
  assert.ok(!canCouple(a,pp('npc-02',170,100)));                 // 70px: 아직 멀다
  assert.ok(!canCouple(a,Object.assign(pp('npc-02',150,100),{geo:'dog'})));
  assert.ok(!canCouple(a,Object.assign(pp('npc-02',150,100),{mode:'act'})));
  const pair=startCouple(a,b,{geo:g,rand:seq([0.1,0.1])});
  assert.equal(pair.kind,'face'); assert.equal(a.couple,pair); assert.equal(b.couple,pair);
  const animOf=()=>anim5;
  let hearts=[], ms=0, done=false;
  while (!done && ms<20000) { done=stepCouple(pair,50,{animOf,geo:g,rand:()=>0.5}); hearts.push(...pair.cues.splice(0)); ms+=50;
    if (pair.phase==='together' && !pair.checked) {
      pair.checked=true;
      // 왼쪽 사람은 오른쪽을, 오른쪽 사람은 왼쪽을 본다. 발끝 사이 30px.
      assert.deepEqual([a.face,a.flip,b.face,b.flip],['side',false,'side',true]);
      assert.equal(Math.round(b.x-a.x),30); assert.equal(a.y,b.y);
    } }
  assert.ok(done); assert.equal(hearts.length,1);
  assert.equal(Math.round(hearts[0].x),125);
  assert.equal(a.couple,null); assert.equal(b.couple,null);
  assert.ok(a.coupleRest>=45000 && b.coupleRest>=45000);
  assert.ok(!canCouple(a,b));
  // 마주쳐도 30%는 그냥 지나치고, 한동안 다시 보지 않는다.
  const c=pp('player',0,0), d=pp('npc-02',20,0);
  assert.equal(startCouple(c,d,{geo:g,rand:seq([0.8])}),null);
  assert.ok(c.coupleRest>0 && !canCouple(c,d));
});

test('나란히 걷기: 한 사람이 곁으로 와서 둘이 같은 곳까지 걸어가 함께 정면을 본다',()=>{
  const g={anchors:[{x:300,y:100},{x:120,y:100}],near:a=>({...a}),path:(from,to)=>[to],inside:()=>true};
  const pp=(id,x,y)=>Object.assign(newPerson(id,0,()=>0.5),{x,y,anchor:0,geo:'cat'});
  const a=pp('player',100,100), b=pp('npc-02',140,100);
  // 판정값: 함·0.1, 마주 보기 아님·0.9, 데려가는 사람 a·0.1, 자리 섞기…
  const pair=startCouple(a,b,{geo:g,rand:seq([0.1,0.9,0.1,0.5,0.5,0.5])});
  assert.equal(pair.kind,'stroll'); assert.equal(pair.lead,a); assert.equal(pair.follow,b);
  assert.deepEqual(pair.dest,{x:300,y:100});
  let hearts=[], ms=0, done=false, together=0;
  while (!done && ms<30000) {
    done=stepCouple(pair,50,{animOf:()=>anim5,geo:g,rand:()=>0.5}); hearts.push(...pair.cues.splice(0)); ms+=50;
    if (pair.phase==='stroll' && a.mode==='walk') {
      together++;
      // 걷는 동안 곁 사람은 늘 같은 자리(한 발 뒤 · 화면 앞)에 있고 같은 방향을 본다.
      if (!pair.settled) { assert.equal(Math.round(b.x-a.x),pair.off.x); assert.equal(Math.round(b.y-a.y),pair.off.y); }
      if (!pair.settled) assert.equal(b.face,a.face);
    }
    if (pair.phase==='together' && !pair.checked) {
      pair.checked=true; assert.deepEqual([a.face,b.face],['down','down']); assert.deepEqual([a.x,a.y],[300,100]);
      // 다 와서는 곁 사람이 옆으로 한 발 옮겨 나란히(28px) 선다.
      assert.equal(Math.abs(Math.round(b.x-a.x)),28); assert.equal(Math.round(b.y),100);
    }
  }
  assert.ok(done); assert.ok(together>50,String(together)); assert.equal(hearts.length,1);
  assert.equal(a.couple,null);
  // 중간에 한 사람이 맵을 떠나면 그만둔다.
  const c=pp('player',100,100), d=pp('npc-02',140,100);
  const q=startCouple(c,d,{geo:g,rand:seq([0.1,0.1])});
  endCouple(q); assert.equal(c.couple,null); assert.equal(d.couple,null); assert.equal(c.mode,'idle');
});

test('보이지 않는 동안 시간이 다 되면 다른 곳으로 옮긴다',()=>{
  const p=newPerson('player',0,()=>0);
  const first=p.place;
  assert.equal(relocate(p,p.until-1,()=>0),false);
  assert.equal(relocate(p,p.until+1,()=>0),true);
  assert.notEqual(p.place,first); assert.equal(p.x,null);
});

test('움직임 줄이기 설정에서는 서 있는 그림 하나만 쓴다',()=>{
  const p=newPerson('player',0,()=>0.5);
  for (let i=0;i<50;i++) stepPerson(p,50,{geo:geo({next:{x:40,y:40}}),anim,rand:()=>0.1,still:true});
  assert.deepEqual([p.mode,p.frame,p.x,p.y],['idle',0,40,40]);
});

test('정해 둔 자리 근처를 서성이다가 가끔 다른 자리로 옮긴다',()=>{
  const anchors=[{x:100,y:100},{x:400,y:200},{x:250,y:300}];
  const g={anchors,near:(a,rand)=>({x:a.x+(rand()*2-1)*26,y:a.y+(rand()*2-1)*12}),path:(from,to)=>[to]};
  let seed=7; const rand=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
  const p=newPerson('npc-02',0,rand);
  let shifts=0, last=-1, far=0;
  for (let i=0;i<40000;i++) {
    stepPerson(p,50,{geo:g,anim,pose:{durations:anim.pose.durations},rand});
    if (p.anchor!==last) { if (last>=0) shifts++; last=p.anchor; }
    const a=anchors[p.anchor];
    // 다른 자리로 걸어가는 중이 아니면 언제나 지금 자리 근처에 있다.
    if (p.mode!=='walk' && (Math.abs(p.x-a.x)>26.5 || Math.abs(p.y-a.y)>12.5)) far++;
  }
  assert.equal(far,0);
  assert.ok(shifts>=5,String(shifts));
});

test('사람이 서 있는 자리는 맵마다 네 곳이고 맵 안에 있다',async()=>{
  const {YARD_ANCHORS}=await import('../dist/ui/yard-people.js');
  for (const key of ['cat','dog','ranch:coop','ranch:barn','ranch:stable','lab']) {
    assert.equal(YARD_ANCHORS[key].length,4,key);
    for (const [x,y] of YARD_ANCHORS[key]) assert.ok(x>=20 && x<=532 && y>=64 && y<=324,key+' '+x+','+y);
  }
});

const petRoom=(s,preview=false)=>annexStage(s,{
  slots:[],roomLabel:'우리 방',tod:{title:'아침',file:'annex-morning.png'},milestones:[],
}, {},preview);
const ownPets=(s,...ids)=>{ s.tower.cats.owned=ids.map(id=>({id,points:0,fedDay:null,firsts:[],minutes:0})); };

test('방을 열 때마다 보유 고양이와 강아지를 따로 고르고 같은 방문과 꾸미기 미리보기에서는 다시 뽑지 않는다',()=>{
  const s=createGame({name:'반려동물 검수'});
  const picks=()=>Array.from(petRoom(s).matchAll(/data-pet-id="([^"]+)"/g),m=>m[1]);
  ownPets(s);
  assert.deepEqual(picks(),[]);
  ownPets(s,'cheese','mackerel','bori','dubu');
  const first=picks();
  assert.equal(first.length,2);
  assert.ok(['cheese','mackerel'].includes(first[0]));
  assert.ok(['bori','dubu'].includes(first[1]));
  assert.doesNotMatch(petRoom(s,true),/data-pet-id/);
  assert.deepEqual(picks(),first);
  resetAnnexPetPreview();
  const second=picks();
  assert.notEqual(second[0],first[0]);
  assert.notEqual(second[1],first[1]);
  ownPets(s,second[0]);
  assert.deepEqual(picks(),[second[0]]);
  ownPets(s,'bori');
  assert.deepEqual(picks(),['bori']);
  assert.doesNotMatch(petRoom(s),/is-sleep/);
});

test('방의 강아지는 가구와 방석을 피해 걷고 화면 갱신·쓰다듬기·움직임 줄이기에서도 위치가 이어진다',async()=>{
  const {stageGeo}=await import('../dist/ui/yard-people.js');
  const s=createGame({name:'방 산책 검수'});
  ownPets(s,'cheese','bori');
  const html=petRoom(s);
  const dogStyle=markup=>markup.match(/data-pet-species="dog"[^>]*style="([^"]+)"/)[1];
  const sprite={dataset:{sheet:'dog/Golden_01_medium_gold'},style:{setProperty(){}},classList:['cat-sprite']};
  const el={dataset:{petId:'bori'},style:Object.fromEntries(dogStyle(html).split(';').map(part=>part.split(':'))),querySelector:()=>sprite};
  el.style.zIndex=el.style['z-index'];
  const stage={classList:{contains:name=>name==='annex-stage'},closest:()=>null,dataset:{},querySelector:()=>el};
  const floor=stageGeo(stage);
  const foot=()=>({x:parseInt(el.style.left)+16,y:parseInt(el.style.top)+32});
  let seed=17,now=0;
  const rand=()=>((seed=(seed*16807)%2147483647)/2147483647);
  const tick=(still=false)=>tickAnnexDog(stage,50,now+=50,still,rand);
  const start=foot();
  assert.equal(el.style.zIndex,String(start.y),'강아지 초기 z-index는 발끝 y와 같다');
  for (let i=0;i<55;i++) tick();
  const walking=foot();
  assert.notDeepEqual(walking,start);
  assert.match(sprite.className,/is-walk/);
  assert.equal(el.style.zIndex,String(walking.y),'강아지가 걸을 때도 z-index가 발끝 y를 따른다');
  assert.equal(dogStyle(petRoom(s)),`left:${el.style.left};top:${el.style.top};z-index:${el.style.zIndex}`);
  assert.match(petRoom(s),/data-pet-species="cat"[^>]*left:477px;top:214px;z-index:246[^>]*><span class="cat-sprite is-sleep/);
  assert.ok(246 < floor.depth(286),'방석 위 고양이(y=246)는 앞쪽 사람(y=286)보다 뒤에 그려진다');
  assert.ok(246 > floor.depth(220),'방석 위 고양이(y=246)는 뒤쪽 사람(y=220)보다 앞에 그려진다');
  el.dataset.petHold=String(now+2000);
  for (let i=0;i<30;i++) tick();
  assert.deepEqual(foot(),walking);
  delete el.dataset.petHold;
  for (let i=0;i<30;i++) tick(true);
  assert.deepEqual(foot(),walking);
  assert.doesNotMatch(sprite.className,/is-walk/);
  const seen=new Set();
  for (let i=0;i<6000;i++) {
    const from=foot();
    tick();
    const p=foot();
    assert.ok(Math.hypot(p.x-from.x,p.y-from.y)<2.5);
    assert.ok(floor.inside(p));
    assert.ok(Math.hypot(p.x-493,p.y-246)>48);
    if (p.x<180) seen.add('left');
    if (p.x>390) seen.add('right');
    if (p.y<170) seen.add('top');
  }
  assert.equal(seen.size,3);
});

test('우리방 동거인 이름 말풍선은 고정 자리 없이 그 사람 머리 위에 붙는다',async()=>{
  const {bubbleTop}=await import('../dist/ui/yard-people.js');
  // 사현서는 대기 정면 키 30px(원본) → 2배 60px + 꼬리 틈 6px
  assert.equal(bubbleTop('사현서',{x:300,y:200}),134);
  assert.equal(bubbleTop('채이레',{x:300,y:200}),200-26*2-6);
  assert.equal(bubbleTop('그림 없는 사람',{x:300,y:200}),134);
  const s=createGame({name:'말풍선 검수'});
  const html=annexStage(s,{slots:[],roomLabel:'우리 방',tod:{title:'아침',file:'annex-morning.png'},milestones:[],
    companion:{name:'윤가람',sprite:null,isRomantic:true},roomPets:[]},{});
  assert.doesNotMatch(html,/annex-name-bubble/);
  assert.match(html,/data-annex-partner="윤가람" data-annex-romantic="1"/);
});
