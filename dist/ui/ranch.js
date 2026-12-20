// 목장 창(뒤뜰의 목장 탭). 멍냥이 방 · 텃밭 · 연구실과 같은 A안 2열 틀을 쓴다.
// 왼쪽: 시설별 552×336 방목장 그림(가축이 걸어 다닌다) + 시설 이동 · 가축 타일 · 부화기
// 오른쪽: 고른 가축 양피지 카드 + 서브 탭 [당번 · 파견대 | 가공 · 분양 | 도감]
import {dsIcon, dsQtyAction, dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {SHIP_HOUR,shipPrice} from '../game/ranch-shipping.js';
import {yardUpgradeCards} from './yard-upgrades.js';
import {animalIcon,catSprite,setAnimalPose} from './cats.js';
import {CAT_FAMILIES} from '../game/cat-data.js';
import {animalEntry,catDisplayName,josa} from '../game/cats.js';
import {
  BABY_GROW_MIN,FEED_BOOST_MIN,INCUBATE_MIN,RANCH_ALL_BREEDS,RANCH_FACILITIES,RANCH_HAY,RANCH_HAY_BUNDLES,RANCH_OPEN_FLOOR,RANCH_PRODUCE_ITEMS,RANCH_RECIPES,
  RANCH_SPECIES,RANCH_SPECIES_LIST,RANCH_SPRITE_TYPES,RANCH_STOCK_MAX,WATCH_FEED_BONUS_MIN,
} from '../game/ranch-data.js';
import {catDuties} from '../game/cats.js';
import {facilityCapacity,ranchMounts,ranchViewData,breedingCheck} from '../game/ranch.js';
import {yardItems} from '../game/yard-data.js';
import {worldTime,worldWeather} from '../game/world-clock.js';

function dioramaGrade(state) {
  if (!state?.clock) return 'day';
  try {
    const t=worldTime(state), wx=String(worldWeather(state)?.id || '');
    if (t.period==='밤') return 'night';
    if (t.period==='저녁') return 'sunset';
    if (wx.includes('rain') || wx.includes('storm')) return 'rain';
    if (wx.includes('snow')) return 'snow';
    if (wx.includes('mist') || wx.includes('fog')) return 'mist';
    return t.period==='아침' ? 'dawn' : 'day';
  } catch {
    return 'day';
  }
}

const RANCH_ART = './assets/ranch/';
const YARD_ART = './assets/yard/';
const chip = (text,tone='')=>dsStatusChip(text,tone);
const span = minutes => formatDuration(minutes);

// 4가지 시트 규격(small/duck/barn/horse) + 말 마구(Bridle/Saddle) 오버레이 렌더러
export function ranchSprite(sheet,spriteType='small',{size=null,row=0,col=0,tack=null,flip=false,silhouette=false}={}) {
  const spec=RANCH_SPRITE_TYPES[spriteType] || RANCH_SPRITE_TYPES.small;
  const px=size || spec.display;
  const bgW=px*spec.cols, bgH=px*spec.rows;
  const pos=`${-col*px}px ${-row*px}px`;
  const xform=flip ? 'transform:scaleX(-1);' : '';
  const filt=silhouette ? 'filter:brightness(0) opacity(.35);' : '';
  const style=`width:${px}px;height:${px}px;display:inline-block;position:relative;image-rendering:pixelated;background-repeat:no-repeat;background-image:url('${RANCH_ART}${sheet}.png');background-size:${bgW}px ${bgH}px;background-position:${pos};${xform}${filt}`;
  const overlay=file=>`<span class="ranch-tack" aria-hidden="true" style="position:absolute;inset:0;image-rendering:pixelated;background-repeat:no-repeat;background-image:url('${RANCH_ART}horse/Tack/${file}.png');background-size:${bgW}px ${bgH}px;background-position:${pos}"></span>`;
  const tackHtml=!silhouette && spriteType==='horse' && tack
    ? (tack.saddle ? overlay('Saddle') : '')+(tack.bridle ? overlay('Bridle') : '')
    : '';
  return `<span class="ranch-sprite" data-px="${px}" aria-hidden="true" style="${style}">${tackHtml}</span>`;
}

// ------------------------------------------------------------------ 방목장 그림의 땅과 물
// 방목장 그림(276×168, 2배로 그려 552×336)에서 걸을 수 있는 풀밭과 헤엄칠 연못. [x1,y1,x2,y2].
// 풀밭은 발끝, 연못은 몸 가운데가 이 안에 있어야 한다. 위쪽 울타리 · 축사 · 연못 · 오른쪽 덤불은 비켜 간다.
// 64px 프레임의 오른쪽 절반(32px)도 552px 무대 안에 남도록 발끝을 520px까지 허용한다.
export const RANCH_SCENES = Object.freeze({
  coop:{image:'ranch.png',
    land:[[240,146,520,312],[226,108,366,146]],
    shore:[[186,216,240,246]],
    pond:[[50,206,186,252],[74,252,160,286],[104,182,134,206]],
    landSpots:[[272,184],[348,204],[424,190],[494,214],[304,252],[386,272],[462,258],[508,304],[262,304],[334,312],[300,134],[252,226]],
    pondSpots:[[82,228],[132,240],[172,224],[110,268],[142,276],[118,194],[66,244],[152,216]],
    dutySpot:[452,90], dutyDir:2, dutyZone:[376,86,474,146]},
  barn:{image:'ranch-barn.png',
    land:[[112,216,500,278]], shore:[], pond:[],
    landSpots:[[120,218],[240,218],[360,218],[480,218],[112,274],[216,274],[336,274],[456,274]],
    pondSpots:[], dutySpot:[194,98], dutyDir:6, dutyZone:[180,94,384,162]},
  stable:{image:'ranch-stable.png',
    land:[[72,220,488,278]], shore:[], pond:[],
    landSpots:[[120,248],[276,268],[432,238],[352,252]], pondSpots:[], dutySpot:[298,88], dutyDir:6, dutyZone:[274,78,468,98]},
});
// 둘째 채의 맵: 첫째 채 그림을 좌우로 뒤집고 지붕을 푸르게 칠한 그림을 쓴다. 걸을 수 있는 자리도 같이 뒤집는다.
const STAGE_W=552;
const flipDir=dir=>dir===2 ? 6 : dir===6 ? 2 : dir;
const mirrorZone=([a,b,c,d])=>[STAGE_W-32-c,b,STAGE_W-32-a,d];
const mirrorScene=(scene,image)=>({image,
  land:scene.land.map(([a,b,c,d])=>[STAGE_W-c,b,STAGE_W-a,d]),
  shore:(scene.shore || []).map(([a,b,c,d])=>[STAGE_W-c,b,STAGE_W-a,d]),
  pond:scene.pond.map(([a,b,c,d])=>[STAGE_W-c,b,STAGE_W-a,d]),
  landSpots:scene.landSpots.map(([x,y])=>[STAGE_W-x,y]),pondSpots:scene.pondSpots.map(([x,y])=>[STAGE_W-x,y]),
  dutySpot:[STAGE_W-32-scene.dutySpot[0],scene.dutySpot[1]], dutyDir:flipDir(scene.dutyDir ?? 0), dutyZone:mirrorZone(scene.dutyZone)});
const ALL_SCENES=Object.freeze({...RANCH_SCENES,
  coop2:mirrorScene(RANCH_SCENES.coop,'ranch-2.png'),barn2:mirrorScene(RANCH_SCENES.barn,'ranch-barn-2.png')});
export const ranchSceneOf=key=>ALL_SCENES[key] || null;
const sceneKey=facility=>Object.hasOwn(ALL_SCENES,facility) ? facility : 'coop';
// 갈피 열쇠(coop · coop2 · barn · barn2 · stable) → 시설과 채.
const baseOf=key=>key.endsWith('2') ? key.slice(0,-1) : key;
const houseOfKey=key=>key.endsWith('2') ? 2 : 1;
const houseLabel=key=>RANCH_FACILITIES[baseOf(key)].label+(key.endsWith('2') ? ' 둘째 채' : '');
// 창을 연 동안 시설별로 한 당번만 보여 준다. 실제 배치와 효과는 저장 상태를 그대로 쓴다.
const ranchDutyPreviews=new Map();
export function resetRanchDutyPreview() {
  ranchDutyPreviews.clear();
}

function pickRanchDutyPreview(state,zone,candidates) {
  const saveKey=state.id || state;
  let choices=ranchDutyPreviews.get(saveKey);
  if (!choices) ranchDutyPreviews.set(saveKey,choices=new Map());
  if (!candidates.length) {
    choices.delete(zone);
    return null;
  }
  const previous=choices.get(zone);
  const pick=candidates.find(candidate=>candidate.pid===previous)
    || candidates[Math.floor(Math.random()*candidates.length)];
  choices.set(zone,pick.pid);
  return pick;
}
const inZone=(zones,x,y)=>zones.some(([a,b,c,d])=>x>=a && x<=c && y>=b && y<=d);
// 그림 칸의 왼쪽 위 좌표 ↔ 발끝(연못은 몸 가운데).
const footOf=(x,y,size,swim)=>swim ? [x+size/2,y+size*.6] : [x+size/2,y+size-4];
const cornerOf=(fx,fy,size,swim)=>swim ? [Math.round(fx-size/2),Math.round(fy-size*.6)] : [Math.round(fx-size/2),Math.round(fy-size+4)];

// ------------------------------------------------------------------ 라이브 방목장 애니메이션
const pastureLoops=new WeakMap();
const pastureMotion=new WeakMap();
const dutyMotion=new WeakMap();
// 위치는 화면 갱신마다 보간하고 걷기 그림은 8fps로 넘긴다. 행동 결정은 기존 220ms 주기를 유지한다.
const WALK_FRAME_MS=125, REST_FRAME_MS=220, BEHAVIOUR_MS=220;
const WALK_SPEED={small:32,duck:32,barn:24,horse:40}; // 표시 픽셀/초
const DUTY_POSES=['look','sleep','sit'];
const initialDutyPose=(pid,zone)=>{
  let h=0;
  for (const ch of `${zone}:${pid}`) h=(h*31+ch.charCodeAt(0))>>>0;
  return DUTY_POSES[h%DUTY_POSES.length];
};
const pickDutyPose=(prev='')=>{
  const r=Math.random();
  let next=r<0.46 ? 'look' : r<0.80 ? 'sleep' : 'sit';
  if (next===prev) next=DUTY_POSES[(DUTY_POSES.indexOf(next)+1)%DUTY_POSES.length];
  return next;
};

function setSpriteFrame(actor,row,col,flip=false) {
  const sp=actor.querySelector('.ranch-sprite');
  if (!sp) return;
  const px=Number(sp.dataset.px) || 32;
  const pos=`${-col*px}px ${-row*px}px`;
  if (sp.style.backgroundPosition!==pos) sp.style.backgroundPosition=pos;
  const transform=flip ? 'scaleX(-1)' : '';
  if (sp.style.transform!==transform) sp.style.transform=transform;
  for (const ov of sp.querySelectorAll('.ranch-tack')) {
    if (ov.style.backgroundPosition!==pos) ov.style.backgroundPosition=pos;
  }
}

function pastureTick(stage,elapsed) {
  const scene=ALL_SCENES[sceneKey(stage.dataset?.ranchFacility)];
  for (const actor of stage.querySelectorAll('[data-ranch-actor]')) {
    let motion=pastureMotion.get(actor);
    if (!motion) {
      motion={frameMs:0,behaviourMs:0,pose:actor.dataset.pose || 'walk'};
      pastureMotion.set(actor,motion);
    }
    const type=actor.dataset.spriteType || 'small';
    let swim=actor.dataset.swim==='1';
    const amphibious=actor.dataset.amphibious==='1';
    const size=Number(actor.dataset.size) || 32;
    const zones=swim ? scene.pond : scene.land;
    let x=Number(actor.dataset.x) || 0;
    let y=Number(actor.dataset.y) || 0;
    let frame=Number(actor.dataset.frame) || 0;
    let pose=actor.dataset.pose || 'walk';
    let dir=Number(actor.dataset.dir) || 0; // 0:아래 1:오른쪽 2:위 3:왼쪽
    let hold=Number(actor.dataset.hold) || 0;

    motion.behaviourMs+=elapsed;
    if (motion.behaviourMs+1e-7>=BEHAVIOUR_MS) {
      motion.behaviourMs=Math.max(0,motion.behaviourMs-BEHAVIOUR_MS);
      if (hold>0) {
        hold--;
      } else if (Math.random()<0.16) {
        const r=Math.random();
        pose=r<0.55 ? 'walk' : r<0.82 ? 'graze' : 'idle';
        dir=Math.floor(Math.random()*4);
        hold=pose==='walk' ? 6+Math.floor(Math.random()*8) : 5+Math.floor(Math.random()*6);
      }
    }
    if (motion.pose!==pose) {
      motion.pose=pose;
      motion.frameMs=0;
      frame=0;
    }
    motion.frameMs+=elapsed;
    const frameMs=pose==='walk' ? WALK_FRAME_MS : REST_FRAME_MS;
    const frames=Math.floor((motion.frameMs+1e-7)/frameMs);
    motion.frameMs=Math.max(0,motion.frameMs-frames*frameMs);
    frame+=frames;

    if (pose==='walk') {
      const step=(WALK_SPEED[type] || WALK_SPEED.small)*elapsed/1000;
      const nx=x+(dir===1 ? step : dir===3 ? -step : 0), ny=y+(dir===0 ? step : dir===2 ? -step : 0);
      let nextSwim=swim, canMove=false;
      if (amphibious && scene.pond.length) {
        const landZones=scene.shore?.length ? [...scene.land,...scene.shore] : scene.land;
        const onPond=inZone(scene.pond,...footOf(nx,ny,size,true));
        const onLand=inZone(landZones,...footOf(nx,ny,size,false));
        if (swim) {
          if (onPond) { nextSwim=true; canMove=true; }
          else if (onLand) { nextSwim=false; canMove=true; }
        } else {
          if (onLand) { nextSwim=false; canMove=true; }
          else if (onPond) { nextSwim=true; canMove=true; }
        }
      } else {
        canMove=inZone(zones,...footOf(nx,ny,size,swim));
      }
      // 풀밭(연못) 밖으로 나가려 하면 그 자리에서 돌아선다.
      if (canMove) {
        x=nx; y=ny;
        swim=nextSwim;
        // 바깥 버튼만 이동시켜 안쪽 그림의 좌우 반전 · 마구 프레임과 분리한다.
        // 정수 픽셀로 그리되 논리 좌표는 소수로 보존해 60/120Hz에서 같은 속도로 걷는다.
        const dx=Math.round(x)-(parseFloat(actor.style.left) || 0);
        const dy=Math.round(y)-(parseFloat(actor.style.top) || 0);
        const transform=`translate(${dx}px, ${dy}px)`;
        if (actor.style.transform!==transform) actor.style.transform=transform;
        const depth=String(Math.round(y+size));
        if (actor.style.zIndex!==depth) actor.style.zIndex=depth;
      } else dir=(dir+2)%4;
    }

    let row=0, col=0, flip=false;
    if (type==='horse') {
      if (pose==='graze') { row=3; col=frame%4; }
      else if (pose==='idle') { row=1; col=0; flip=dir===3; }
      else {
        row=dir===0 ? 0 : dir===2 ? 2 : 1;
        flip=dir===3;
        col=1+(frame%6);
      }
    } else if (type==='barn') {
      if (pose==='graze') { row=4; col=frame%4; }
      else if (pose==='idle') { row=3; col=dir===0 ? 0 : dir===2 ? 3 : 2; flip=dir===3; }
      else {
        row=dir===0 ? 0 : dir===2 ? 2 : 1;
        flip=dir===3;
        col=frame%4;
      }
    } else if (type==='duck' && swim) {
      if (pose==='idle') { row=11; col=frame%2; }
      else if (pose==='graze') { row=13; col=frame%4; }
      else { row=7+dir; col=frame%4; }
    } else {
      // small (chicken/rabbit) or duck/dino on land
      if (pose==='graze') { row=6; col=frame%4; }
      else if (pose==='idle') { row=4; col=frame%2; }
      else { row=dir; col=frame%4; }
    }

    // 클릭한 말의 당근 그림은 다음 휴식 프레임까지 유지한다.
    if (type==='horse' && pose==='graze' && motion.carrot && !frames) col=5;
    else motion.carrot=false;
    const spriteKey=`${row}|${col}|${flip}`;
    if (motion.spriteKey!==spriteKey) {
      setSpriteFrame(actor,row,col,flip);
      motion.spriteKey=spriteKey;
    }
    for (const [key,value] of Object.entries({x,y,frame,pose,dir,hold,swim:swim ? '1' : '0'})) {
      const text=String(value);
      if (actor.dataset[key]!==text) actor.dataset[key]=text;
    }
  }
  // 구역 당번 멍냥이: 건물 앞마당 근방을 상하좌우로 천천히 돌아다니다가 앞발 핥기/할딱이기 · 자기 · 앉아 쉬기를 번갈아 한다.
  const [baseX,baseY]=scene.dutySpot;
  const [minX,minY,maxX,maxY]=scene.dutyZone || [baseX-24,baseY-12,baseX+24,baseY+18];
  const DUTY_WALK_SPEED=24;
  for (const duty of stage.querySelectorAll('[data-ranch-duty]')) {
    const sprite=duty.querySelector?.('.cat-sprite');
    if (!sprite) continue;
    let st=dutyMotion.get(duty);
    if (!st) {
      st={
        x:baseX, y:baseY, dir:Number(duty.dataset.dutyDir) || 6,
        pose:duty.dataset.dutyPose || 'look',
        leftMs:2200+Math.floor(Math.random()*2400),
        tx:baseX, ty:baseY,
      };
      dutyMotion.set(duty,st);
    }
    if (st.pose==='walk') {
      const dx=st.tx-st.x, dy=st.ty-st.y;
      const dist=Math.hypot(dx,dy);
      const step=DUTY_WALK_SPEED*elapsed/1000;
      if (dist<=step || st.leftMs<=0) {
        st.x=st.tx; st.y=st.ty;
        st.pose=pickDutyPose(st.pose);
        st.dir=st.dir===2 || st.dir===6 ? st.dir : (Number(duty.dataset.dutyDir) || 6);
        st.leftMs=st.pose==='sleep' ? 4600+Math.floor(Math.random()*2600) : 2600+Math.floor(Math.random()*2400);
        setAnimalPose(sprite,st.pose,st.dir);
        duty.dataset.dutyPose=st.pose;
      } else {
        st.x+=dx/dist*step;
        st.y+=dy/dist*step;
        st.leftMs-=elapsed;
      }
      const ox=Math.round(st.x)-baseX, oy=Math.round(st.y)-baseY;
      const tr=ox || oy ? `translate(${ox}px, ${oy}px)` : '';
      if (duty.style.transform!==tr) duty.style.transform=tr;
      const z=String(Math.round(st.y)+32);
      if (duty.style.zIndex!==z) duty.style.zIndex=z;
      continue;
    }
    st.leftMs-=elapsed;
    if (st.leftMs<=0) {
      if (Math.random()<0.58) {
        st.tx=minX+Math.round(Math.random()*(maxX-minX));
        st.ty=minY+Math.round(Math.random()*(maxY-minY));
        const dx=st.tx-st.x, dy=st.ty-st.y;
        if (Math.hypot(dx,dy)>=14) {
          st.pose='walk';
          st.dir=Math.abs(dx)>=Math.abs(dy) ? (dx>0 ? 6 : 2) : (dy>0 ? 0 : 4);
          st.leftMs=4800;
          setAnimalPose(sprite,'walk',st.dir);
          duty.dataset.dutyPose='walk';
          continue;
        }
      }
      st.pose=pickDutyPose(st.pose);
      st.dir=st.dir===2 || st.dir===6 ? st.dir : (Number(duty.dataset.dutyDir) || 6);
      st.leftMs=st.pose==='sleep' ? 4600+Math.floor(Math.random()*2600) : 2600+Math.floor(Math.random()*2400);
      setAnimalPose(sprite,st.pose,st.dir);
      duty.dataset.dutyPose=st.pose;
    }
  }
}

export function startRanchPasture(doc=globalThis.document) {
  if (!doc) return;
  if (pastureLoops.has(doc)) return pastureLoops.get(doc);
  const win=doc.defaultView || globalThis;
  if (!win.requestAnimationFrame) return;
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let handle=null, previous=null, stopped=false;
  const stop=()=>{
    if (stopped) return;
    stopped=true;
    win.cancelAnimationFrame(handle);
    pastureLoops.delete(doc);
  };
  const tick=now=>{
    if (stopped) return;
    const stage=doc.querySelector('.ranch-pasture-stage');
    if (doc.hidden || reduced?.matches || !stage?.isConnected || stage.closest?.('[hidden]')) {
      previous=null;
    } else {
      // 배경 탭이나 일시적인 지연 뒤에 밀린 거리를 한꺼번에 뛰지 않는다.
      const elapsed=previous===null ? 0 : Math.min(50,Math.max(0,now-previous));
      previous=now;
      pastureTick(stage,elapsed);
    }
    handle=win.requestAnimationFrame(tick);
  };
  pastureLoops.set(doc,stop);
  handle=win.requestAnimationFrame(tick);
  return stop;
}

// 방목장 동물 클릭 시 말풍선·행동 반응
export function reactRanchActor(button) {
  if (!button) return;
  const motion=pastureMotion.get(button) || {};
  Object.assign(motion,{frameMs:0,behaviourMs:0,pose:'graze',carrot:false,spriteKey:null});
  pastureMotion.set(button,motion);
  button.dataset.frame='0';
  const type=button.dataset.spriteType || 'small';
  if (type==='horse') {
    button.dataset.pose='graze';
    button.dataset.hold='10';
    motion.carrot=true;
    setSpriteFrame(button,3,5,false); // 당근 먹기!
  } else {
    button.dataset.pose='graze';
    button.dataset.hold='8';
  }
  const existing=button.querySelector('.ranch-pop');
  if (existing) existing.remove();
  const pop=button.ownerDocument.createElement('span');
  pop.className='ranch-pop';
  pop.textContent=type==='horse' ? '🥕♥' : '♥';
  button.appendChild(pop);
  setTimeout(()=>pop.remove(),1100);
}

// 창을 다시 그릴 때 방목장 무대를 맞춘다. 걷던 가축은 그 자리에서 계속 걷고(노드를 그대로 둔다),
// 떠난 가축은 빼고 새 가축은 넣으며, 이름 · 고른 표시와 당번 동물 · 쪽지는 새 것으로 바꾼다.
export function syncRanchStage(cur,next) {
  if (!cur || !next) return false;
  if (cur.dataset?.ranchFacility!==next.dataset?.ranchFacility) {
    // 시설 이동은 배경과 무대를 함께 바꾼다. 다른 맵의 걷던 좌표를 가져오지 않는다.
    cur.dataset.ranchFacility=next.dataset.ranchFacility;
    cur.style.backgroundImage=next.style.backgroundImage;
    cur.setAttribute('aria-label',next.getAttribute('aria-label'));
    cur.replaceChildren(...next.children);
    return true;
  }
  const actorsOf=stage=>new Map([...stage.querySelectorAll(':scope>[data-ranch-actor]')].map(el=>[el.dataset.ranchActor,el]));
  const curActors=actorsOf(cur), nextActors=actorsOf(next);
  const findDuty=stage=>[...(stage.children || [])].find(el=>el.hasAttribute?.('data-ranch-duty')) || null;
  const curDuty=findDuty(cur), nextDuty=findDuty(next);
  const keepDuty=Boolean(curDuty && nextDuty && curDuty.dataset.ranchDuty===nextDuty.dataset.ranchDuty && curDuty.dataset.ranchDutyZone===nextDuty.dataset.ranchDutyZone);
  for (const [uid,el] of curActors) if (!nextActors.has(uid)) el.remove();
  for (const el of [...cur.children]) if (!el.hasAttribute('data-ranch-actor') && !(keepDuty && el===curDuty)) el.remove();
  for (const el of [...next.children]) {
    if (keepDuty && el===nextDuty) { curDuty.title=el.title; continue; }
    const uid=el.dataset?.ranchActor;
    const old=uid ? curActors.get(uid) : null;
    if (!uid) { cur.append(el); continue; }
    if (old && old.dataset.sig===el.dataset.sig) {
      old.classList.toggle('is-selected',el.classList.contains('is-selected'));
      old.setAttribute('aria-pressed',el.getAttribute('aria-pressed'));
      old.title=el.title;
      const a=old.querySelector('.cat-nest-name'), b=el.querySelector('.cat-nest-name');
      if (a && b && a.textContent!==b.textContent) a.textContent=b.textContent;
      continue;
    }
    if (old) {
      // 모습이 바뀐 가축(새끼가 자랐거나 털을 깎았거나 마구를 얹었거나)은 서 있던 자리에서 갈아 끼운다.
      if (old.dataset.size===el.dataset.size && old.dataset.swim===el.dataset.swim) {
        for (const key of ['x','y','dir','pose','hold','frame']) el.dataset[key]=old.dataset[key];
        el.style.left=old.style.left; el.style.top=old.style.top; el.style.zIndex=old.style.zIndex;
        el.style.transform=old.style.transform;
        const motion=pastureMotion.get(old);
        if (motion) pastureMotion.set(el,{...motion,spriteKey:null});
      }
      old.replaceWith(el);
    } else cur.append(el);
  }
  return true;
}

// ------------------------------------------------------------------ 왼쪽: 방목장 그림

function pastureScene(state,view,facility,list,pickUid) {
  const scene=ALL_SCENES[facility], label=houseLabel(facility);
  let land=0, pond=0, dino=0;
  const animalNodes=list.map((a,i)=>{
    const inCoop=baseOf(facility)==='coop';
    const amphibious=inCoop && ((a.species==='duck' && !a.isBaby) || a.species==='dino');
    const swim=inCoop && ((a.species==='duck' && !a.isBaby) || (a.species==='dino' && dino++%2===0));
    const size=(RANCH_SPRITE_TYPES[a.spriteType] || RANCH_SPRITE_TYPES.small).display;
    const spots=swim ? scene.pondSpots : scene.landSpots;
    const n=swim ? pond++ : land++;
    const [fx,fy]=spots[n%spots.length];
    // 자리가 모자라 같은 곳에 겹치면 조금씩 비켜 세운다.
    const shift=Math.floor(n/spots.length)*10;
    const [x,y]=cornerOf(fx-shift,fy-shift,size,swim);
    const row=swim ? 8 : 1;
    const picked=a.uid===pickUid;
    const sig=[a.sheet,a.spriteType,swim ? 1 : 0,a.tack?.bridle ? 1 : 0,a.tack?.saddle ? 1 : 0].join('|');
    return `<button type="button" class="ranch-actor${picked ? ' is-selected' : ''}" data-act="ranch-pet" data-id="${h(a.uid)}" data-ranch-actor="${h(a.uid)}" data-sig="${h(sig)}"
      data-sprite-type="${h(a.spriteType)}" data-swim="${swim ? '1' : '0'}" data-amphibious="${amphibious ? '1' : '0'}" data-size="${size}" data-x="${x}" data-y="${y}" data-dir="1" data-pose="walk" data-frame="${i}"
      aria-pressed="${picked}" style="left:${x}px;top:${y}px;z-index:${y+size};width:${size}px;height:${size}px"
      title="${h(a.name+' ('+a.speciesLabel+') · 눌러서 고르고 쓰다듬기')}">
      ${ranchSprite(a.sheet,a.spriteType,{row,col:0,tack:a.tack})}
      <span class="cat-nest-name">${h(a.name)}${a.produceReady ? dsIcon('star-filled',{size:'xs',label:'거둘 것 있음'}) : ''}</span>
    </button>`;
  }).join('');

  let dutyCount=0;
  const petNodes=[baseOf(facility)].map(zone=>{
    const candidates=[...new Set(view.duties[zone] || [])]
      .map(pid=>({pid,entry:animalEntry(state,pid)})).filter(candidate=>candidate.entry);
    dutyCount+=candidates.length;
    const chosen=pickRanchDutyPreview(state,zone,candidates);
    if (!chosen) return '';
    const {pid,entry}=chosen;
    const [x,y]=scene.dutySpot;
    const dir=scene.dutyDir ?? 0;
    const initialPose=initialDutyPose(pid,zone);
    return `<span class="yard-duty-cat" data-ranch-duty="${h(pid)}" data-ranch-duty-zone="${h(zone)}" data-duty-pose="${initialPose}" data-duty-dir="${dir}" style="left:${x}px;top:${y}px;z-index:${y+32}" title="${h(catDisplayName(state,pid)+' · '+RANCH_FACILITIES[zone].label+' 당번 · '+CAT_FAMILIES[entry.family].label)}">
      ${catSprite(entry.sheet,{size:32,pose:initialPose,dir})}
      <span class="cat-nest-name">${h(catDisplayName(state,pid))}</span>
    </span>`;
  }).join('');

  return `<section class="cat-nest yard-field yard-ranch-scene" data-diorama-grade="${dioramaGrade(state)}" aria-label="목장 방목장">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage ranch-pasture-stage" data-ranch-facility="${facility}" role="group" aria-label="${h(label)} 지도" style="background-image:url('${YARD_ART}${scene.image}')">
        ${animalNodes || '<span class="ranch-empty-note">아직 가축이 없다</span>'}
        ${petNodes}
        <span class="cat-nest-note">${h(label)} · 가축 ${list.length}마리 · 당번 ${dutyCount}마리</span>
      </div>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ 왼쪽: 시설 이동 · 가축 타일 · 부화기

// 생산(새끼는 성장)이 얼마나 찼는지 0~1. 말처럼 생산이 없으면 null.
function animalProgress(a) {
  if (a.isBaby) return Math.max(0,Math.min(1,1-a.growLeft/BABY_GROW_MIN));
  const cycle=RANCH_SPECIES[a.species]?.produceMin || 0;
  if (!cycle) return null;
  return a.produceReady ? 1 : Math.max(0,Math.min(1,1-a.produceLeft/cycle));
}
const tackLine=a=>a.tack?.bridle && a.tack?.saddle ? '굴레 · 안장' : a.tack?.bridle ? '굴레' : a.tack?.saddle ? '안장' : '마구 없음';

function mountLabel(mounts,uid) {
  if (mounts?.player?.uid===uid) return mounts.housemateName ? '내 RP 탈것' : 'RP 탈것';
  if (mounts?.housemate?.uid===uid) return '동거인 RP 탈것';
  return '';
}

function herdSection(state,view,facility,pickUid,list,mounts) {
  const blocked=Boolean(view.blocked);
  const tabKey=facility;
  facility=baseOf(tabKey);
  // 둘째 채를 지으면 그 채의 갈피가 따로 생긴다.
  const filterButtons=Object.values(RANCH_FACILITIES).map(f=>{
      const [one,two]=view.houses[f.id];
      const button=(key,label,row)=>`<button type="button" data-act="ranch-facility" data-id="${key}" aria-pressed="${tabKey===key}" title="${h(f.hint)}">${h(label)} ${row.capacity ? row.count+'/'+row.capacity : '미건설'}</button>`;
      return two.capacity ? button(f.id,f.label+' 1',one)+button(f.id+'2',f.label+' 2',two) : button(f.id,f.label,one);
    }).join('');

  let side='<span class="ds-section-head__meta">가축을 누르면 오른쪽에서 돌본다</span>';
  const f=RANCH_FACILITIES[facility];
  if (f) {
    // 첫 채가 최대 규모가 되면 둘째 채를 짓는다(작은 우리 · 큰 축사, 최대 2채).
    const step=view.upgrades[f.id];
    const total=facilityCapacity(state,f.id);
    const label=!step ? '' : step.second ? (step.first ? '둘째 채 짓기 → '+(total+step.adds)+'칸' : '둘째 채 증축 → '+(total+step.adds)+'칸')
      : step.first ? '짓기' : '증축 → '+(total+step.adds)+'칸';
    side=step
      ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-upgrade" data-id="${f.id}"${blocked ? ` disabled title="${h(view.blocked)}"` : ''}><span>${label} (${h(formatCompactMoney(step.cost))})</span></button>`
      : chip('최대 규모','ok');
  }

  const tiles=list.map(a=>{
    const progress=animalProgress(a);
    const note=a.isBaby ? '새끼 · '+Math.round((progress || 0)*100)+'%'
      : a.breeding ? '새끼 기다리는 중'
      : a.produceReady ? (a.stored>1 ? '수확 '+a.stored+'번분' : '수확 가능')+(a.storedFull ? ' · 가득' : '') : (a.sheared ? '털 자라는 중 · ' : '')+Math.round((progress || 0)*100)+'%';
    return `<button type="button" class="ranch-tile${a.uid===pickUid ? ' is-selected' : ''}" data-act="ranch-select" data-id="${h(a.uid)}" aria-pressed="${a.uid===pickUid}" title="${h(a.name+' · '+a.speciesLabel+' · '+a.breed)}">
      <span class="ranch-tile-pic">${ranchSprite(a.sheet,a.spriteType,{size:32,row:1,col:0,tack:a.tack})}</span>
      <span class="ranch-tile-text"><b>${h(a.name)}</b><small>${h((mountLabel(mounts,a.uid) || a.speciesLabel)+' · '+note)}</small></span>
      ${a.produceReady ? `<i class="ranch-tile-flag">수확${a.stored>1 ? ' ×'+a.stored : ''}</i>` : ''}
    </button>`;
  }).join('');
  const empty=f && !(view.builds[f.id] || 0) ? '아직 짓지 않았다 · 지으면 이 구역 가축을 기를 수 있다.'
    : f ? (tabKey.endsWith('2') ? '둘째 채는 아직 비어 있다 · 가축 카드의 「관리」에서 옮겨 온다.' : '이 구역에는 아직 들인 가축이 없다.') : '아직 가축이 없다 · 오른쪽 「가공 · 분양」에서 첫 가축을 들인다.';

  const coopBuilt=(view.builds.coop || 0)>0;
  const coopFull=view.animals.filter(a=>a.facility==='coop').length>=facilityCapacity(state,'coop');
  const inc=view.incubator;
  const incubator=tabKey!=='coop' || !coopBuilt ? '' : `<div class="ranch-incubator">
      <b>부화기</b>
      ${inc
        ? `<span>${inc.ready ? '부화 완료!' : '알 부화 중 · '+Math.round(Math.max(0,Math.min(1,1-inc.left/INCUBATE_MIN))*100)+'% ('+h(span(inc.left))+' 남음)'}</span>`
        : `<span class="is-muted">비어 있음 · 공룡·용 알 ${view.dinoEggs}개</span>`}
      <span class="yard-status-gap"></span>
      ${inc
        ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-incubate-claim"${blocked || !inc.ready ? ' disabled' : ''}><span>부화 받기</span></button>`
        : `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-incubate"${blocked || view.dinoEggs<=0 || coopFull ? ` disabled title="${h(blocked ? view.blocked : view.dinoEggs<=0 ? '공룡·용 알이 없어.' : '작은 우리에 빈 칸이 없어.')}"` : ''}><span>알 넣기</span></button>`}
    </div>`;

  // 축산: 이 시설에서 새끼를 기다리는 한 쌍.
  const pair=view.breeding.find(row=>row.facility===facility);
  const full=view.animals.filter(a=>a.facility===facility).length>=facilityCapacity(state,facility);
  const nursery=!pair ? '' : `<div class="ranch-incubator ranch-nursery">
      <b>새끼 맞이</b>
      <span>${h(pair.names.join(' × '))} · ${pair.ready ? '새끼가 태어났다!' : Math.round(Math.max(0,Math.min(1,1-pair.left/pair.total))*100)+'% ('+h(span(pair.left))+' 남음)'}</span>
      <span class="yard-status-gap"></span>
      <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-breed-claim" data-id="${h(facility)}"${blocked || !pair.ready || full ? ` disabled title="${h(blocked ? view.blocked : !pair.ready ? '아직 태어날 때가 아니야.' : '빈 자리가 없어 · 증축하거나 한 마리를 출하해 줘.')}"` : ''}><span>새끼 맞이하기</span></button>
    </div>`;

  return `<section class="yard-block ranch-herd" aria-label="가축 목록">
    <div class="ds-section-head ranch-facility-bar"><span class="yard-seg" role="group" aria-label="목장 시설 이동">${filterButtons}</span><div class="ds-section-head__trail">${side}</div></div>
    ${tiles ? `<div class="ranch-tiles">${tiles}</div>` : `<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="basket">${empty}</p>`}
    ${nursery}
    ${incubator}
  </section>`;
}

// ------------------------------------------------------------------ 오른쪽 위: 고른 가축 양피지 카드

function mountButtons(a,mounts,blocked) {
  const {player,housemate,housemateName}=mounts;
  const selectedByPlayer=player?.uid===a.uid;
  const selectedByHousemate=housemate?.uid===a.uid;
  const button=(rider,label,reason='',clear=false)=>{
    const disabled=blocked || reason;
    const accessible=rider==='housemate' ? label.replace('동거인',()=>housemateName+'의') : label;
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="ranch-select-mount" data-id="${h(a.uid)}" data-rider="${rider}"${clear ? ' data-ranch-mount-clear' : ''} aria-label="${h(a.name+' · '+accessible)}"${disabled ? ` disabled title="${h(disabled)}"` : ''}><span>${label}</span></button>`;
  };
  const mine=selectedByPlayer ? '' : button('player',housemateName ? '내 RP 탈것으로 지정' : 'RP 탈것으로 지정',
    selectedByHousemate ? '동거인의 RP 탈것이야. 먼저 지정 해제해 줘.' : '');
  if (!housemateName) return mine;
  const other=selectedByHousemate ? button('housemate','동거인 RP 탈것 지정 해제','',true)
    : button('housemate','동거인 RP 탈것으로 지정',selectedByPlayer ? '내 RP 탈것이야. 먼저 내 탈것을 바꿔 줘.' : '');
  return mine+other;
}

function animalCard(state,view,a,mounts,more=null) {
  if (!a) {
    return `<section class="ds-card yard-entity-card yard-hero yard-plot ranch-hero is-empty" data-surface="parchment" aria-label="가축">
      <div class="ds-empty">
        ${dsIcon('paw', {size: 'xl'})}
        <p class="ds-empty__title"><strong>가축이 없다</strong></p>
        <p class="ds-empty__desc">아래 「가공 · 분양」에서 오늘의 분양 품종을 들이면 방목장에 풀어 기른다.</p>
      </div>
    </section>`;
  }
  const blocked=view.blocked;
  const off=blocked ? ` disabled title="${h(blocked)}"` : '';
  const sp=RANCH_SPECIES[a.species];
  const horse=a.species==='horse';
  const riderLabel=mountLabel(mounts,a.uid);
  const progress=animalProgress(a);
  const picSize=Math.max(48,RANCH_SPRITE_TYPES[a.spriteType].display);
  const houses=view.houses[a.facility] || [];
  const hasSecondHouse=Boolean(houses[1]?.capacity>0);
  const facilityLabel=RANCH_FACILITIES[a.facility].label+(hasSecondHouse ? (a.house===2 ? ' 둘째 채' : ' 첫째 채') : '');
  const statusBadges=[
    riderLabel ? chip(riderLabel,'ok') : '',
    a.isBaby ? '<span class="ds-badge ds-badge--status" data-tone="warning">새끼</span>' : '',
    !a.isBaby && a.produceReady
      ? `<span class="ds-badge ds-badge--status" data-tone="accent">${sp.shearable ? '털 깎기 가능' : horse ? '빗질 가능' : '수확 가능'}${a.stored>1 ? ' ×'+a.stored : ''}</span>`
      : '',
    a.breeding ? '<span class="ds-badge ds-badge--status" data-tone="info">새끼 기다리는 중</span>' : '',
  ].filter(Boolean).join('');
  const subDetail=a.isBaby
    ? `${h(span(a.growLeft))} 뒤 다 자란다`
    : a.produceReady
      ? (a.storedFull ? `${RANCH_STOCK_MAX}번분 가득 · 더 쌓이지 않는다` : `다음 번분까지 ${h(span(a.produceLeft))}`)
      : `${a.sheared ? '털 자라는 중 · ' : ''}${h(span(a.produceLeft))} 뒤 수확 · 최대 ${RANCH_STOCK_MAX}번분 누적`;
  const metricHtml=progress===null ? '' : (()=>{
    const pct=Math.round(progress*100);
    const metricLabel=a.isBaby
      ? `성장 · <b>다 자라기까지 ${h(span(a.growLeft))}</b>`
      : a.produceReady
        ? `${sp.shearable ? '양털' : horse ? '갈기' : '생산'} · <b>${a.stored>1 ? a.stored+'번분 수확 가능' : sp.shearable ? '깎을 수 있음' : horse ? '빗질 가능' : '수확 가능'}</b>`
        : `${a.sheared ? '털 자람' : sp.shearable ? '양털' : horse ? '갈기' : '생산'} · <b>${h(span(a.produceLeft))} 남음</b>`;
    return `<div class="ds-metric yard-entity-metric" data-tone="accent" style="--ds-metric-pct:${pct}%">
      <div class="ds-metric__head"><span class="ds-metric__label">${metricLabel}</span><span class="ds-metric__value">${pct}%</span></div>
      <div class="ds-metric__track" role="progressbar" aria-label="${h(a.isBaby ? '성장 진행도' : '생산 진행도')}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span class="ds-metric__fill"></span></div>
    </div>`;
  })();
  const feedGain=span(FEED_BOOST_MIN+(catDuties(state).watch ? WATCH_FEED_BONUS_MIN : 0));
  const feedBtn=a.fedToday
    ? '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" disabled title="오늘은 이미 먹이를 줬어."><span>오늘 먹임</span></button>'
    : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="ranch-feed" data-id="${h(a.uid)}"${off || (view.hay<=0 ? ' disabled title="목장 건초·모이가 부족해."' : '')}><span>건초 먹이기 · −${h(feedGain)}</span></button>`;
  const harvestBtn=`<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="ranch-harvest" data-id="${h(a.uid)}"${off || (a.produceReady ? '' : ` disabled title="${a.isBaby ? (horse ? '아직 망아지야.' : '아직 새끼야.') : (horse ? '아직 갈기가 덜 자랐어.' : '아직 생산 중이야.')}"`)}><span>${horse ? '빗질하기' : sp.shearable ? '양털 깎기' : '거두기'}</span></button>`;
  // 말 전용 하단 보조바 (Zone 4: 마구 2열 + RP 탈것 지정)
  const tackBar=!horse ? '' : (()=>{
    const slotBtn=(kind,label,doneLabel,itemId,itemName)=>a.tack?.[kind]
      ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-done" disabled><span>${doneLabel}</span></button>`
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="ranch-tack" data-id="${h(a.uid)}" data-kind="${kind}"${off || ((state.items?.[itemId] || 0)>0 ? '' : ` disabled title="${itemName} 필요해 · 「가공 · 분양」에서 만든다."`)}><span>${label}</span></button>`;
    const mountRow=mounts ? mountButtons(a,mounts,blocked) : '';
    return `<div class="yard-entity-aux" role="group" aria-label="마구 및 탈것 설정">
      <div class="ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
        ${slotBtn('bridle','굴레 채우기','굴레 장착됨','item.ranch.bridle','가죽 굴레가')}
        ${slotBtn('saddle','안장 얹기','안장 장착됨','item.ranch.saddle','여행용 안장이')}
      </div>
      ${mountRow ? `<div class="ds-btn-group" data-layout="hug">${mountRow}</div>` : ''}
    </div>`;
  })();
  // 관리 팝오버 & 인라인 패널 (이름 바꾸기 · 짝짓기 · 채 옮기기 · 출하)
  const mates=view.animals.filter(other=>other.uid!==a.uid && other.species===a.species);
  const mateRows=mates.map(other=>{
    const check=breedingCheck(state,a.uid,other.uid);
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="ranch-breed" data-id="${h(a.uid)}" data-mate="${h(other.uid)}"${off || (check.ok ? ` title="새끼는 ${h(span(check.minutes))} 뒤 · 건초 ${check.hay}개"` : ` disabled title="${h(check.reason)}"`)}><span>${h(josa(other.name,'과','와'))} 짝짓기</span></button>`;
  }).join('');
  const breedNote=sp.eggOnly ? '공룡·용은 알을 부화기에 넣어 깨운다.'
    : a.breeding ? '지금 새끼를 기다리고 있다.'
    : a.isBaby ? '다 자라면 짝지을 수 있다.'
    : a.restLeft>0 ? '새끼를 낳고 쉬는 중 · '+span(a.restLeft)+' 뒤 다시 짝지을 수 있다.'
    : !mates.length ? '같은 종('+sp.label+')이 한 마리 더 있어야 한다.'
    : '같은 종의 어른과 짝지으면 새끼가 태어난다 · 건초 '+view.breedHay+'개 · 시설마다 한 쌍씩.';
  const value=a.value;
  const sellNote=value.baby ? '새끼는 분양가의 절반을 받는다. 다 자라면 값이 오른다.'
    : value.max ? '값이 가장 높은 때다.'
    : horse ? '빗질하거나 하루를 기를 때마다 값이 오른다(12번까지).' : '생산품을 거둘 때마다 값이 오른다(12번까지).';
  const other=houses[a.house===2 ? 0 : 1];
  const otherLabel=a.house===2 ? '첫째 채' : '둘째 채';
  const menuOpen=more==='menu';
  const menu=menuOpen ? `<div class="ds-menu ds-popover yard-pet-menu" role="menu" id="ranch-more-menu-${h(a.uid)}" aria-label="${h(a.name)} 관리">
      <button type="button" class="ds-menu__item" role="menuitem" tabindex="-1" data-act="ranch-more" data-id="rename">이름 바꾸기</button>
      <button type="button" class="ds-menu__item" role="menuitem" tabindex="-1" data-kind="sub" data-act="ranch-more" data-id="breed">짝짓기 · 축산</button>
      ${hasSecondHouse ? `<button type="button" class="ds-menu__item" role="menuitem" tabindex="-1" data-act="ranch-more" data-id="move">${otherLabel}로 옮기기</button>` : ''}
      <button type="button" class="ds-menu__item ds-menu__item--danger" role="menuitem" tabindex="-1" data-kind="danger" data-act="ranch-more" data-id="sell">가축 시장에 출하</button>
    </div>` : '';
  const panel=more==='rename' ? `<form class="yard-pet-panel ranch-rename-panel" data-ranch-rename="${h(a.uid)}">
      <div class="yard-pet-panel-row">
        <label class="sr-only" for="ranch-name-${h(a.uid)}">새 이름</label>
        <input id="ranch-name-${h(a.uid)}" class="ds-input ds-input--sm" type="text" name="ranch-name" maxlength="20" required value="${h(a.name)}" autocomplete="off" aria-describedby="ranch-name-help-${h(a.uid)}"${off}>
        <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="ranch-rename" data-id="${h(a.uid)}"${off}><span>이름 저장</span></button>
      </div>
      <p id="ranch-name-help-${h(a.uid)}" class="yard-pet-hint">${h(blocked || '1~20자 · 이름은 언제든 다시 바꿀 수 있어요.')}</p>
    </form>`
    : more==='breed' ? `<div class="yard-pet-panel ranch-breed-panel">
      <p>${h(breedNote)}</p>
      ${mateRows && !a.breeding && !a.isBaby && !sp.eggOnly ? `<div class="ds-btn-group" data-layout="hug">${mateRows}</div>` : ''}
    </div>`
    : more==='move' && hasSecondHouse ? `<div class="yard-pet-panel ranch-move-panel">
      <p>지금 ${a.house===2 ? '둘째 채' : '첫째 채'}에 산다 · ${otherLabel} ${other.count}/${other.capacity}</p>
      <div class="ds-btn-group" data-layout="hug"><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="ranch-move" data-id="${h(a.uid)}"${off || (other.count<other.capacity ? '' : ` disabled title="${otherLabel}에 빈 자리가 없어."`)}><span>${otherLabel}로 옮기기</span></button></div>
    </div>`
    : more==='sell' ? `<div class="yard-pet-panel is-release ranch-sell-panel">
      <p>출하하면 ${h(josa(a.name,'은','는'))} 목장을 떠나고 되돌릴 수 없다. ${h(sellNote)}${a.tack?.bridle || a.tack?.saddle ? ' 채워 둔 마구는 가방으로 돌아온다.' : ''}</p>
      <div class="ds-btn-group" data-layout="hug"><button type="button" class="ds-btn ds-btn--danger ds-btn--sm cat-btn is-danger" data-act="ranch-sell" data-id="${h(a.uid)}"${off || (a.breeding ? ' disabled title="새끼를 맞이한 뒤에 출하할 수 있어."' : '')}><span>가축 시장에 출하 · ${h(formatCompactMoney(value.price))}</span></button></div>
    </div>` : '';
  return `<section class="ds-card yard-entity-card yard-hero yard-plot ranch-hero" data-surface="parchment" data-ranch-selected="${h(a.uid)}" aria-label="${h(a.name)}">
    <div class="yard-entity-top">
      <div class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb ranch-hero-pic">${ranchSprite(a.sheet,a.spriteType,{size:picSize,row:1,col:0,tack:a.tack})}</div>
      <div class="yard-entity-id">
        <div class="yard-entity-nameline">
          <span class="yard-entity-nameset"><strong>${h(a.name)}</strong><span class="yard-entity-tag">${h(a.speciesLabel)}</span>${statusBadges}</span>
          <span class="yard-entity-state">${h(facilityLabel)}</span>
        </div>
        <p class="yard-entity-sub">${h(a.breed)} 품종 · ${subDetail}</p>
        ${metricHtml}
      </div>
    </div>
    <dl class="yard-entity-facts">
      <dt>생산품</dt><dd><b>${h(sp.produceLabel)}${horse && view.travelReduction ? ' −'+Math.round(view.travelReduction*100)+'%' : ''}</b>${a.stored>0 ? ` <span>· 누적 ${a.stored}/${RANCH_STOCK_MAX}번분</span>` : ''}</dd>
      ${horse ? `<dt>마구</dt><dd><b>${h(tackLine(a))}</b></dd>` : ''}
      <dt>급여</dt><dd><b>${a.fedToday ? '오늘 먹임' : '미급여'}</b> <span>· 건초 먹이기 −${h(feedGain)}</span></dd>
      ${a.breeding || a.restLeft>0 ? `<dt>축산</dt><dd><b>${a.breeding ? '새끼 기다리는 중' : '휴식 중'}</b>${a.restLeft>0 ? ` <span>· ${h(span(a.restLeft))} 뒤 짝짓기 가능</span>` : ''}</dd>` : ''}
      <dt>출하가</dt><dd>${renderMoney(value.price)} <span>· ${h(value.baby ? '새끼(분양가 절반)' : value.max ? '최고가 도달' : horse ? '빗질·성장 시 상승' : '수확 시 상승')}</span></dd>
    </dl>
    <div class="yard-entity-acts yard-pet-acts">
      <div class="ds-btn-group" data-layout="hug">${feedBtn}${harvestBtn}</div>
      <span class="yard-pet-managewrap"><button type="button" class="ds-btn ds-btn--ghost ds-btn--sm yard-pet-manage" data-act="ranch-more" data-id="menu" aria-haspopup="menu" aria-expanded="${menuOpen}" aria-controls="ranch-more-menu-${h(a.uid)}"><span>관리</span>${dsIcon('chevron-down', {size: 'xs'})}</button>${menu}</span>
    </div>
    ${tackBar}
    ${panel}
  </section>`;
}

// ------------------------------------------------------------------ 서브 탭 1: 당번 · 파견대

function crewSection(state,view,pickedPets=[]) {
  const blocked=Boolean(view.blocked);
  const idleIds=new Set(view.idlePets.map(p=>p.id));
  const selected=pickedPets.filter(id=>idleIds.has(id)).slice(0,4);
  const selectedSet=new Set(selected);
  const singlePick=selected[0] || view.idlePets[0]?.id || null;

  // 여유 동물 고르기 (최대 4마리 → 당번 배치 또는 파견 팀)
  const pickerCards=view.idlePets.map(p=>{
    const on=selectedSet.has(p.id);
    return `<button type="button" class="ranch-pick" data-act="ranch-pet-toggle" data-id="${h(p.id)}" aria-pressed="${on}">
      ${animalIcon(p.sheet,{size:16})}<b>${h(p.name)}</b><small>${h(p.familyLabel)}</small>
    </button>`;
  }).join('');

  // 고른 팀의 조합 효과 미리 보기
  const selEntries=selected.map(id=>animalEntry(state,id)).filter(Boolean);
  const synergies=[];
  if (selEntries.some(e=>e.species==='dog') && selEntries.some(e=>e.species==='cat')) synergies.push('강아지+고양이 건초 +2');
  if (selEntries.some(e=>e.family==='lead')) synergies.push('길잡이 시간 -20%');
  if (selEntries.some(e=>e.family==='herder')) synergies.push('목양꾼 건초 +2');
  if (selEntries.some(e=>e.family==='forager')) synergies.push('땅파기 트러플 +1');
  if (selEntries.some(e=>e.family==='fetch')) synergies.push('물어오기 깃털 +1');
  if (selEntries.some(e=>e.family==='watch')) synergies.push('파수꾼 꽝 방지');

  const dutyRows=Object.values(RANCH_FACILITIES).map(f=>{
    const assigned=view.duties[f.id] || [];
    const badges=assigned.map(pid=>{
      const entry=animalEntry(state,pid);
      const fam=entry ? CAT_FAMILIES[entry.family]?.label : '';
      return `<button type="button" class="ranch-badge" data-act="ranch-duty-remove" data-id="${h(pid)}"${blocked ? ' disabled' : ''} title="누르면 당번 해제">${h(catDisplayName(state,pid))}${fam ? ' · '+h(fam) : ''} ×</button>`;
    }).join('');
    const built=facilityCapacity(state,f.id)>0;
    const canAdd=!blocked && built && assigned.length<f.dutyMax && singlePick;
    const addBtn=canAdd
      ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-duty-add" data-id="${f.id}" data-pet="${h(singlePick)}"><span>+ ${h(catDisplayName(state,singlePick))} 배치</span></button>`
      : '';
    const favLabels=f.favFamilies.map(k=>CAT_FAMILIES[k]?.label).filter(Boolean).join(' · ');
    return `<li class="ranch-row">
      <span class="ranch-row-main"><b>${h(f.label)}</b>${chip(built ? assigned.length+'/'+f.dutyMax : '미건설')}<small>추천 ${h(favLabels)}</small></span>
      <span class="ranch-row-side">${badges}${addBtn}</span>
    </li>`;
  }).join('');

  const expList=view.expeditions.map(e=>`<li class="ranch-row${e.ready ? ' is-ready' : ''}">
    <span class="ranch-row-main"><b>${h(e.targetLabel)}</b><small>${h(e.petNames.join(', '))}</small></span>
    <span class="ranch-row-side">${e.ready
      ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-exp-claim" data-id="${h(e.id)}"${blocked ? ' disabled' : ''}><span>꾸러미 받기</span></button>`
      : chip(span(e.left)+' 남음')}</span>
  </li>`).join('');

  const teamForSend=selected.length>=2 ? selected : view.idlePets.slice(0,3).map(p=>p.id);
  const canSend=!blocked && view.expeditions.length<view.maxTeams && teamForSend.length>=2 && view.targets.length>0;
  const targetBtns=canSend ? view.targets.map(t=>
    `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-exp-start" data-id="${h(t.id)}" data-pets="${h(teamForSend.join(','))}"><span>${h(t.label)} (${Math.round(t.minutes/60)}시간)</span></button>`
  ).join('') : '';
  const sendNote=view.expeditions.length>=view.maxTeams ? '보낼 수 있는 팀이 모두 나가 있다.' : '여유 동물이 2마리 이상이면 보낼 수 있다.';

  return `<div class="ranch-group" aria-label="여유 강아지·고양이 선택">
    <div class="ds-section-head"><h4 class="ds-section-head__title">여유 강아지·고양이</h4>${chip(selected.length+' / 4 고름')}<span class="ds-section-head__meta">· 당번 · 파견에 보낼 동물</span></div>
    ${pickerCards ? `<div class="ranch-picks">${pickerCards}</div>` : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="basket">지금 여유 있는 강아지·고양이가 없다.</p>'}
    ${synergies.length ? `<p class="ranch-synergy">${synergies.map(s=>chip(s,'ok')).join('')}</p>` : ''}
  </div>
  <div class="ranch-group" aria-label="목장 당번 배치">
    <div class="ds-section-head"><h4 class="ds-section-head__title">목장 구역 당번</h4><span class="ds-section-head__meta">· 고른 첫 동물을 세운다</span></div>
    <ul class="ranch-rows">${dutyRows}</ul>
  </div>
  <div class="ranch-group" aria-label="동물 심부름 파견대">
    <div class="ds-section-head"><h4 class="ds-section-head__title">심부름 파견대</h4>${chip(view.expeditions.length+' / '+view.maxTeams+'팀')}<span class="ds-section-head__meta">· 2~4마리를 도시 · 탑 저층으로</span></div>
    ${expList ? `<ul class="ranch-rows">${expList}</ul>` : ''}
    ${targetBtns ? `<div class="ranch-sends">${targetBtns}</div>` : `<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="basket">${sendNote}</p>`}
    ${view.recentExpeditionRewards.length ? `<div class="ds-section-head"><h5 class="ds-section-head__title">최근 받은 꾸러미</h5></div>
      <ul class="ranch-rows" aria-label="최근 받은 파견 꾸러미">${view.recentExpeditionRewards.map(line=>
        `<li class="ranch-row"><span class="ranch-reward-text">${h(line)}</span></li>`
      ).join('')}</ul>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ 서브 탭 2: 가공 · 분양

const ITEM_NAME = new Map([...RANCH_PRODUCE_ITEMS,...yardItems].map(item=>[item.id,item.name]));
ITEM_NAME.set(RANCH_HAY.id,RANCH_HAY.name);
const haveInput = (state,inp)=>(state.items?.[inp.id] || 0)+(inp.altIds || []).reduce((s,id)=>s+(state.items?.[id] || 0),0);

function marketAndProcessSection(state,view) {
  const blocked=Boolean(view.blocked);
  const agingFull=view.aging.length>=view.agingSlots;
  const agingReadyCount=view.aging.filter(j=>j.ready).length;
  const agingJobs=view.aging.map(job=>{
    const price=shipPrice(job.outputId);
    const pct=job.total>0 ? Math.min(100,Math.round((job.total-job.left)*100/job.total)) : 100;
    return `<li class="ranch-row">
      <span class="ranch-row-main"><b>${h(job.label)}</b><small>${job.ready ? '완성!' : `${h(job.method)} 중 · 남은 ${span(job.left)} (${pct}%)`}${price ? ` · 개당 ${renderMoney(price)}` : ''}</small></span>
      <span class="ranch-row-side">${job.ready
        ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-age-claim" data-id="${h(job.id)}"${blocked ? ' disabled' : ''}><span>꺼내기</span></button>`
        : chip(pct+'%')}</span>
    </li>`;
  }).join('');
  const agingRecipeItems=view.agingRecipes.map(r=>{
    const canMake=r.inputs.every(inp=>haveInput(state,inp)>=inp.count);
    const needs=r.inputs.map(inp=>(inp.label || ITEM_NAME.get(inp.id) || '재료')+' '+haveInput(state,inp)+'/'+inp.count).join(' · ');
    const unitPrice=shipPrice(r.output.id);
    const timeLabel=span(r.duration);
    const off=blocked ? view.blocked : agingFull ? `숙성·압착·직조대(${view.agingSlots}칸)가 가득 찼어.` : '재료가 부족해.';
    const disabled=blocked || agingFull || !canMake;
    return `<div class="ranch-recipe${!canMake ? ' is-empty' : ''}" title="${h(disabled ? off : `${r.label} · ${timeLabel} ${r.method}`)}">
      <span class="ranch-recipe-head"><b>${h(r.label)}</b>${unitPrice ? `<span class="ranch-recipe-price">개당 ${renderMoney(unitPrice)}</span>` : ''}</span>
      <small>${h(needs)} · ${h(timeLabel)}</small>
      <div class="ranch-recipe-acts">
        <button type="button" class="ds-btn ${disabled ? 'ds-btn--secondary' : 'ds-btn--primary is-primary'} ds-btn--xs cat-btn is-mini" data-act="ranch-age-start" data-id="${h(r.id)}"${disabled ? ` disabled title="${h(off)}"` : ''}><span>${h(r.method)} 시작 (${h(timeLabel)})</span></button>
      </div>
    </div>`;
  }).join('');

  const recipeItems=RANCH_RECIPES.map(r=>{
    const maxTimes=Math.min(...r.inputs.map(inp=>Math.floor(haveInput(state,inp)/inp.count)));
    const needs=r.inputs.map(inp=>(ITEM_NAME.get(inp.id) || '재료')+' '+haveInput(state,inp)+'/'+inp.count).join(' · ');
    const off=blocked ? view.blocked : '재료가 부족해.';
    const unitPrice=shipPrice(r.output.id);
    const btn=(count,label,ok)=>`<button type="button" class="ds-btn ${count==='all' && ok && !blocked ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} ds-btn--xs cat-btn is-mini" data-act="ranch-process" data-id="${h(r.id)}" data-count="${count}"${blocked || !ok ? ` disabled title="${h(off)}"` : ` title="${h(r.label+' · '+label)}"`}><span>${h(label)}</span></button>`;
    return `<div class="ranch-recipe${maxTimes<1 ? ' is-empty' : ''}" title="${h(blocked ? view.blocked : needs)}">
      <span class="ranch-recipe-head"><b>${h(r.label)}</b>${unitPrice ? `<span class="ranch-recipe-price">개당 ${renderMoney(unitPrice)}</span>` : ''}</span><small>${h(needs)}</small>
      <div class="ranch-recipe-acts">${btn(1,'1개',maxTimes>=1)}${btn(5,'5개',maxTimes>=5)}${btn('all',maxTimes>0 ? '전부 ('+maxTimes+')' : '전부',maxTimes>=1)}</div>
    </div>`;
  }).join('');

  const marketItems=view.market.map(m=>`<li class="ranch-row">
    <span class="ranch-row-pic">${ranchSprite(m.sheet,RANCH_SPECIES[m.species].sprite,{size:32,row:1,col:0})}</span>
    <span class="ranch-row-main"><b>${h(m.breed)}</b><small>${h(m.speciesLabel)}${m.rare ? ' · 희귀' : ''}${m.ownedInCodex ? ' · 도감 등록됨' : ''}</small></span>
    <span class="ranch-row-side"><button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-adopt" data-species="${h(m.species)}" data-id="${h(m.breed)}"${blocked ? ' disabled' : ''}><span>들이기 · ${h(formatCompactMoney(m.price))}</span></button></span>
  </li>`).join('');

  const aging=`<div class="ranch-group" aria-label="숙성 · 압착 · 직조대">
    <div class="ds-section-head"><h4 class="ds-section-head__title">숙성 · 압착 · 직조대</h4>${chip(view.aging.length+' / '+view.agingSlots+'칸',agingReadyCount ? 'point' : '')}<span class="ds-section-head__meta">· 시간이 걸리는 대신 고가 · 솜씨꾼 당번 시 25% 단축</span></div>
    ${agingReadyCount>=2 ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary ranch-aging-claim-all" data-act="ranch-age-claim-all"${blocked ? ' disabled' : ''}><span>완성품 ${agingReadyCount}개 모두 꺼내기</span></button>` : ''}
    ${agingJobs ? `<ul class="ranch-rows">${agingJobs}</ul>` : ''}
    <div class="ranch-recipes">${agingRecipeItems}</div>
  </div>`;
  const process=`<div class="ranch-group" aria-label="목장 가공">
    <div class="ds-section-head"><h4 class="ds-section-head__title">목장 즉시 가공</h4><span class="ds-section-head__meta">· 솜씨꾼이 당번이면 1/4 확률로 1개 더</span></div>
    <div class="ranch-recipes">${recipeItems}</div>
  </div>`;
  const market=`<div class="ranch-group" aria-label="가축 분양">
    <div class="ds-section-head"><h4 class="ds-section-head__title">오늘의 가축 분양</h4><span class="ds-section-head__meta">· 날마다 품종이 바뀐다</span></div>
    ${marketItems ? `<ul class="ranch-rows">${marketItems}</ul>` : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="basket">시설을 지으면 오늘의 분양 품종이 나타난다.</p>'}
  </div>`;
  const upgs=yardUpgradeCards(state,'ranch');
  const upgradeGroup=`<div class="ranch-group" aria-label="목장 편의 증축">
    <div class="ds-section-head"><h4 class="ds-section-head__title">목장 편의 증축</h4>${chip(upgs.ownedCount+' / '+upgs.totalCount)}<span class="ds-section-head__meta">· 자동 급이 · 보온등 · 숙성고 12칸 · 전속 수거인</span></div>
    ${upgs.html}
  </div>`;
  // 가축이 한 마리도 없을 때는 먼저 들일 수 있게 분양을 위에 둔다.
  return (view.animals.length ? aging+process+market : market+aging+process)+upgradeGroup;
}

// ------------------------------------------------------------------ 서브 탭: 납품 상자

const ITEM_DEF = new Map(RANCH_PRODUCE_ITEMS.map(item=>[item.id,item]));
const shipIcon = id=>`<img class="ranch-ship-ico" src="${h(resolveItemIcon(ITEM_DEF.get(id) || {id}))}" width="32" height="32" alt="" draggable="false">`;

function shipSection(view) {
  const ship=view.shipping;
  const blocked=Boolean(view.blocked);
  const off=blocked ? ` disabled title="${h(view.blocked)}"` : '';
  const when=ship.pickupLeft===null ? ''
    : ship.due ? '수거 시각이 지났다 · 곧 정산된다'
      : `아침 ${SHIP_HOUR}시 수거까지 ${span(ship.pickupLeft)}`;
  const boxRows=ship.lines.map(row=>`<li class="ranch-row">
    <span class="ranch-row-pic">${shipIcon(row.id)}</span>
    <span class="ranch-row-main"><b>${h(row.name)} ×${row.count}</b><small>한 개 ${renderMoney(row.price)} · 합 ${renderMoney(row.total)}</small></span>
    <span class="ranch-row-side"><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn is-mini" data-act="ranch-unship" data-id="${h(row.id)}"${off}><span>꺼내기</span></button></span>
  </li>`).join('');
  const bagRows=ship.bag.map(row=>`<li class="ranch-row">
    <span class="ranch-row-pic">${shipIcon(row.id)}</span>
    <span class="ranch-row-main"><b>${h(row.name)} ×${row.count}</b><small>한 개 ${renderMoney(row.price)}${row.skipAll ? ' · 「모두 넣기」에서 빠짐' : ''}</small></span>
    <span class="ranch-row-side">
      <button type="button" class="ds-btn ${row.count>1 ? 'ds-btn--secondary' : 'ds-btn--primary is-primary'} ds-btn--sm cat-btn is-mini" data-act="ranch-ship" data-id="${h(row.id)}" data-count="1"${off}><span>1개</span></button>
      ${row.count>1 ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-mini is-primary" data-act="ranch-ship" data-id="${h(row.id)}"${off}><span>모두 · ${h(formatCompactMoney(row.total))}</span></button>` : ''}
    </span>
  </li>`).join('');
  const broker=ship.broker;
  const brokerPct=broker?.active ? Math.round(broker.totalRate*100) : 0;
  const brokerNote=broker?.active
    ? ` · 전속 수거인 +${brokerPct}%${broker.perkBy ? ' ('+broker.perkBy.name+' 흥정 포함)' : ''}`
    : '';
  const shipAllOff=blocked || !ship.allCoins;
  return `<div class="ranch-group ranch-ship" aria-label="납품 상자">
    <div class="ds-section-head"><h4 class="ds-section-head__title">납품 상자</h4><span class="ds-section-head__meta">· 아침 ${SHIP_HOUR}시에 수거꾼이 가져가고 값을 치른다${h(brokerNote)}</span></div>
    <div class="ranch-ship-box${ship.count ? ' has-items' : ''}">
      <p class="ranch-ship-sum">${ship.count
        ? `<b>상자 안 ${ship.count}개</b><span>수거 때 ${renderMoney(ship.coins)}${ship.bonus ? ` <small>(+${h(formatCompactMoney(ship.bonus))} 보너스)</small>` : ''}</span><small>${h(when)}</small>`
        : `<b>상자가 비어 있다</b><small>목장 생산품 · 가공품만 넣을 수 있다. ${broker?.active ? `전속 수거인 계약으로 기본가 대비 +${brokerPct}% 정산된다.` : '상점과 같은 값(정가의 절반)을 받는다.'}</small>`}</p>
      ${boxRows ? `<ul class="ranch-rows">${boxRows}</ul>` : ''}
    </div>
    <button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary ranch-ship-all" data-act="ranch-ship-all"${shipAllOff ? (blocked ? off : ' disabled title="상자에 넣을 목장 물건이 없어."') : ''}><span>목장 물건 모두 넣기${ship.allCoins ? ' · '+h(formatCompactMoney(ship.allCoins)) : ''}</span></button>
    <div class="ds-section-head"><h4 class="ds-section-head__title">가방의 목장 물건</h4><span class="ds-section-head__meta">· 건초는 넣지 않는다. 부화용 알 · 굴레 · 안장은 하나씩만</span></div>
    ${bagRows ? `<ul class="ranch-rows">${bagRows}</ul>` : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="crate">가방에 목장 물건이 없다. 가축의 생산품을 거두거나 가공해 보자.</p>'}
    ${ship.last ? `<p class="ds-empty ds-empty--inline yard-empty ranch-ship-last">지난 수거 · ${ship.last.count}개 · ${renderMoney(ship.last.coins)}</p>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ 서브 탭 3: 122품종 도감

function codexSection(view,speciesPick='chicken') {
  const owned=new Set(view.codex || []);
  const spId=RANCH_SPECIES[speciesPick] ? speciesPick : 'chicken';
  const spTabs=RANCH_SPECIES_LIST.map(sp=>{
    const all=RANCH_ALL_BREEDS.filter(b=>b.species===sp.id);
    const have=all.filter(b=>owned.has(sp.id+'/'+b.id)).length;
    return `<button type="button" id="ranch-codex-tab-${sp.id}" aria-controls="ranch-codex-panel" class="ds-tab" role="tab" data-act="ranch-codex-sp" data-id="${sp.id}" aria-selected="${sp.id===spId}" tabindex="${sp.id===spId ? 0 : -1}"><span class="ds-tab__label">${h(sp.label)}</span> <span class="ds-badge ds-badge--count">${have}/${all.length}</span></button>`;
  }).join('');

  const sp=RANCH_SPECIES[spId];
  const cards=RANCH_ALL_BREEDS.filter(b=>b.species===spId).map(b=>{
    const known=owned.has(spId+'/'+b.id);
    const hint=sp.eggOnly ? '공룡·용 알 부화'
      : b.rareFloor ? b.rareFloor+'층 보스 격퇴 뒤 분양'
        : '0층 · 바깥 도시 분양';
    return `<li class="ranch-breed${known ? '' : ' is-unknown'}" title="${h(known ? b.id+' · '+sp.produceLabel : hint)}">
      ${ranchSprite(b.sheet,sp.sprite,{size:32,row:1,col:0,silhouette:!known})}
      <b>${h(known ? b.id : '???')}</b>
      <small>${h(known ? sp.produceLabel : hint)}</small>
    </li>`;
  }).join('');

  return `<div class="ranch-group" aria-label="목장 품종 도감">
    <div class="ds-section-head"><h4 class="ds-section-head__title">품종 도감</h4>${chip(view.codexCount+' / '+view.codexTotal+' 품종')}<span class="ds-section-head__meta">· 10종 가축 ${view.codexTotal}품종</span></div>
    <div class="ds-tabs ds-tabs--panel ranch-chips" data-layout="scrollable" role="tablist" aria-label="가축 종족">${spTabs}</div>
    <div role="tabpanel" id="ranch-codex-panel" aria-labelledby="ranch-codex-tab-${spId}"><ul class="ranch-breeds">${cards}</ul></div>
  </div>`;
}

// ------------------------------------------------------------------ 메인 뷰

const RANCH_SUBS = ['crew','process','ship','codex'];

export function ranchView(state,{sub='crew',codexSpecies='chicken',pickedPets=[],facility='coop',selected=null,more=null}={}) {
  const view=ranchViewData(state);
  if (!view.open) {
    return `<div class="yard-room"><div class="yard-pane"><p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">목장은 ${RANCH_OPEN_FLOOR}층을 공략하면 열립니다.</p></div></div>`;
  }
  const blocked=Boolean(view.blocked);
  const readyHarvest=view.animals.filter(a=>a.produceReady).length;
  const subKey=RANCH_SUBS.includes(sub) ? sub : 'crew';
  // 둘째 채 갈피는 지은 뒤에만 열린다.
  const wanted=sceneKey(facility);
  const facilityKey=wanted.endsWith('2') && !(view.houses[baseOf(wanted)]?.[1]?.capacity>0) ? baseOf(wanted) : wanted;
  const list=view.animals.filter(a=>a.facility===baseOf(facilityKey) && a.house===houseOfKey(facilityKey));
  // 고른 가축: 고른 것이 목록에 있으면 그것, 없으면 거둘 수 있는 첫 가축 → 목록의 첫 가축.
  const pick=list.find(a=>a.uid===selected) || list.find(a=>a.produceReady) || list[0] || null;
  const mounts=facilityKey==='stable' ? ranchMounts(state) : null;
  const subBtn=(id,label,{dot=false,count=''}={})=>`<button type="button" id="ranch-subtab-${id}" aria-controls="ranch-subpanel" class="yard-pet-subtab" role="tab" tabindex="${subKey===id ? 0 : -1}" data-act="ranch-sub" data-id="${id}" aria-selected="${subKey===id}"><span class="ds-tab__label">${h(label)}</span>${count ? `<span class="ds-badge ds-badge--count" data-tone="${subKey===id ? 'accent' : 'neutral'}">${h(count)}</span>` : ''}${dot ? '<i class="ds-badge ds-badge--dot yard-dot" aria-label="받을 꾸러미 있음"></i>' : ''}</button>`;
  const body=subKey==='process' ? marketAndProcessSection(state,view)
    : subKey==='ship' ? shipSection(view)
    : subKey==='codex' ? codexSection(view,codexSpecies)
      : crewSection(state,view,pickedPets);
  const expReady=view.expeditions.some(e=>e.ready);
  const agingReady=view.aging.some(j=>j.ready);
  const coins=state.field?.coins ?? 0;
  // v2.5 C12: 5 · 10 · 30 고정 묶음 단추 대신 수량 결합(1~30개, 처음 값은 첫 묶음 5개).
  const hayMax=Math.max(...RANCH_HAY_BUNDLES);
  const hayAffordable=Math.min(hayMax,Math.floor(coins/RANCH_HAY.price));
  const hayReason=view.blocked
    || (hayAffordable<1 ? '동화 '+RANCH_HAY.price+'닢이 필요해.' : '')
    || (!Number.isSafeInteger(view.hay+1) ? '가방 보유 수량이 한도에 도달했어.' : '');
  const hayStart=Math.max(1,Math.min(RANCH_HAY_BUNDLES[0],hayAffordable));
  const hayQty=dsQtyAction({
    size:'xs',
    className:'yard-buy-pack__qty',
    stepper:{value:hayStart,min:1,max:Math.max(1,hayAffordable),disabled:Boolean(hayReason),label:'건초 살 개수',inputLabel:'건초 살 개수 입력'},
    button:{label:'사기',variant:'secondary',action:'ranch-buy-hay',disabled:Boolean(hayReason),attrs:`data-count="${hayStart}" title="${h(hayReason || '목장 건초·모이 사기 (개당 '+formatCompactMoney(RANCH_HAY.price)+')')}"`},
  });
  const hayBuyGroup=`<span class="yard-buy-pack" role="group" aria-label="건초 사기"><span class="yard-buy-pack__label">건초 · 개당 ${h(formatCompactMoney(RANCH_HAY.price))}</span>${hayQty}</span>`;

  return `<div class="yard-room yard-ranch">
    ${dsStatusBar({className:'yard-status',
      start:`${chip('가축 '+view.animals.length+'마리')}${chip('건초 '+view.hay+'개')}${view.travelReduction ? chip('도시 이동 -'+Math.round(view.travelReduction*100)+'%','ok') : ''}${view.hasAutofeed ? chip('자동 여물통','sub') : ''}${view.hasIncubatorLamp ? chip('보온등 −25%','sub') : ''}${readyHarvest ? chip('수확 '+readyHarvest,'point') : ''}${view.shipping.count ? chip('납품 '+view.shipping.count+'개 · '+formatCompactMoney(view.shipping.coins),'ok') : ''}`,
      end:`${hayBuyGroup}<div class="ds-btn-group" data-layout="hug">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini" data-act="ranch-feed-all"${blocked || view.hay<=0 ? ' disabled' : ''}><span>모두 먹이</span></button>
        <button type="button" class="ds-btn ${readyHarvest ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} ds-btn--xs cat-btn is-mini" data-act="ranch-harvest-all"${blocked || !readyHarvest ? ' disabled' : ''}><span>모두 거두기</span></button>
      </div><span class="yard-status-muted">${renderMoney(coins, {all: true, balance: true})}</span>`})}
    <div class="yard-pane is-pet-layout is-ranch-layout" data-ds-split="stage-aside">
      ${view.blocked ? `<p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">${h(view.blocked)}</p>` : ''}
      <div class="yard-pet-left" data-ds-split-part="main">
        ${pastureScene(state,view,facilityKey,list,pick?.uid)}
        ${herdSection(state,view,facilityKey,pick?.uid,list,mounts)}
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside">
        ${animalCard(state,view,pick,mounts,more)}
        <section class="yard-pet-subpanel ranch-sub" aria-label="당번 · 가공 · 납품 · 도감">
          <div class="yard-pet-subtabs is-four" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="목장 보조 정보">
            ${subBtn('crew','당번 · 파견대',{dot:expReady})}
            ${subBtn('process','가공 · 분양',{dot:agingReady})}
            ${subBtn('ship','납품 상자',{count:view.shipping.count ? String(view.shipping.count) : ''})}
            ${subBtn('codex','도감',{count:`${view.codexCount}/${view.codexTotal}`})}
          </div>
          <div class="yard-pet-subbody" role="tabpanel" id="ranch-subpanel" aria-labelledby="ranch-subtab-${subKey}">${body}</div>
        </section>
      </div>
    </div>
  </div>`;
}
