import {manaRecoveryDescription} from '../game/mana-recovery.js';
// 뒤뜰 창. 고양이 방 · 강아지 방 · 텃밭 · 목장 · 주방 · 연구실 탭으로 나눈다.
// A안 공통 틀: 상태 띠 + [왼쪽 552×336 장면과 고르는 타일 | 오른쪽 집중 카드와 서브 탭]. 멍냥이 방은 cats.js가 그린다.
import {escapeHTML as h} from './shared.js';
import {animalIcon,catSprite,catWindowView,setAnimalPose} from './cats.js';
import {catDuties,catNestState,catRoster,CAT_FAMILIES,DUTY_TEXT,josa} from '../game/cats.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {
  fetchState,gardenPlots,gardenReadyCount,LAB_RESEARCH_TOTAL,labBench,labBlock,labDoneCount,labOpen,labProjects,seedBag,tendingRemotely,yardBlock,yardHome,yardLog,yardNextExpand,yardOpen,
} from '../game/yard.js';
import {listPartyNames} from '../game/party.js';
import {craftRecipesView} from '../game/field-crafting.js';
import {LAB_PROJECTS} from '../game/lab-data.js';
import {GARDEN_CROPS,WATER_MINUTES,YARD_LAB_FLOOR,YARD_MAX_PLOTS} from '../game/yard-data.js';
import {RANCH_OPEN_FLOOR} from '../game/ranch-data.js';
import {ranchOpen,ranchReadyCount} from '../game/ranch.js';
import {ranchView,syncRanchStage} from './ranch.js';
import {pickLabTarget,planLabPath} from './yard-people-core.js';
import {kitchenView} from './kitchen.js';
import {kitchenReadyCount} from '../game/kitchen.js';
import {isKitchenIcon} from '../game/kitchen-data.js';
import {gateView} from './yard-gate.js';
import {patchPorchSurface} from './porch-people.js';
import {gateBadgeCount} from '../game/gate-notes.js';
import {annexView,resetAnnexPetPreview} from './yard-annex.js';
import {activeAnnexPartner,annexBadgeCount,annexOpen} from '../game/annex.js';
export {resetAnnexPetPreview};

const ART = './assets/yard/';
// 텃밭 그림(276×168, Little Dreamyland 타일로 만든 뒤뜰)의 밭 자리. 2배로 그리고 창 안에 통째로 보인다.
// 흙밭 자리(4×3, 최대 12칸). 밭 한 칸은 고랑 흙 세 칸(48×16)이고 작물 셋이 선다. 미개방 칸도 반투명 고랑으로 보인다.
const BEDS = [
  [31,85],[85,85],[139,85],[193,85],
  [31,117],[85,117],[139,117],[193,117],
  [31,149],[85,149],[139,149],[193,149],
];
// 뒤뜰 일을 맡은 고양이가 앉는 자리(2배 좌표)와 자기 풀밭 가장자리 산책 범위 [x, y, 기본방향, minX, maxX, minY, maxY].
const DUTY_SPOTS = {
  fetch:[10,212,6,4,34,166,242],
  lead:[512,212,2,492,518,166,242],
  hunter:[10,278,6,4,34,254,318],
  lap:[512,278,2,492,518,254,318],
};
const GARDEN_IDLE_POSES = ['look','sleep','sit'];
const initialGardenPose = (id,family)=>{
  let hash=0;
  for (const ch of `${family}:${id}`) hash=(hash*31+ch.charCodeAt(0))>>>0;
  return GARDEN_IDLE_POSES[hash%GARDEN_IDLE_POSES.length];
};
const gardenLoops = new WeakMap();
const gardenMotion = new WeakMap();
const labMotion = new WeakMap();
const GARDEN_WALK_SPEED = 22; // 표시 픽셀/초
const LAB_WALK_SPEED = 24;    // 연구실 호기심꾼 산책 속도(표시 픽셀/초)
const LAB_CURIOUS_BASE = {x:142,y:102}; // 벽난로·러그 앞 시작 자리(32px 스프라이트 좌상단, 발끝 158, 132)
const gardenDutyPreviews = new Map();

// 창을 새로 열 때만 다시 고른다. 게임의 당번 배치와 보너스는 손대지 않는 화면용 기록이다.
export function resetGardenDutyPreview() {
  gardenDutyPreviews.clear();
}
// 작물 그림: Fantasy Crops 시트(224×128). 16px 칸, 한 줄에 작물 둘(각 7칸: 자라는 5단계 · 시듦 · 거둔 모습).
// 우리 작물(GARDEN_CROPS 순서) → 시트의 작물 번호(0~15, 줄마다 왼쪽·오른쪽).
const CROP_ART = [9,8,0,11,2,7,14,6,13,5,15,12,3,8,4,1,10,11,12,1,14,7];
const STAGE_FRAME = [0,1,3,4];

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hr=Math.floor(m%1440/60), mi=m%60;
  if (d) return d+'일'+(hr ? ' '+hr+'시간' : '');
  if (hr) return hr+'시간'+(mi && hr<3 ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

// stage 0~3은 자라는 단계, 'item'은 거둔 모습(씨앗 주머니에 쓴다).
function cropSprite(crop,stage,className='') {
  const size=className.includes('is-big') ? 64 : 32;
  const art=CROP_ART[crop.row] ?? 0;
  const frame=stage==='item' ? 6 : STAGE_FRAME[Math.max(0,Math.min(3,stage))];
  const col=(art%2)*7+frame, row=Math.floor(art/2);
  return `<span class="yard-crop${className ? ' '+className : ''}" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url('${ART}crops.png');background-size:${size*14}px ${size*8}px;background-position:${-col*size}px ${-row*size}px"></span>`;
}

// 상단 메뉴 배지: 거둘 칸이 있으면 그 수.
export function yardNavBadge(state) {
  const ready=yardOpen(state) ? gardenReadyCount(state)+ranchReadyCount(state)+kitchenReadyCount(state)+(labOpen(state) && labBench(state)?.done ? 1 : 0)+gateBadgeCount(state)+annexBadgeCount(state) : 0;
  // 의뢰·보급 버튼과 같은 네모 두 자리 배지.
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:count" data-game-value="${ready}" data-game-pad="2" data-d3-track="yard" data-d3-kind="roll" data-d3-value="${ready}" aria-label="뒤뜰에서 마무리할 일 ${ready}개"><span data-number-visual>${String(ready).padStart(2,'0')}</span></span>` : '';
}

const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

function tabs(state,tab) {
  const ready=gardenReadyCount(state), ranchReady=ranchReadyCount(state), rOpen=ranchOpen(state), lab=labOpen(state), bench=lab ? labBench(state) : null;
  const rows=catRoster(state);
  const owned=species=>rows.filter(row=>row.owned && row.species===species).length;
  const ranchChip=!rOpen ? chip('잠김') : ranchReady ? chip('할 일 '+ranchReady,'point') : '';
  const labChip=!lab ? chip('잠김') : bench ? (bench.done ? chip('완료','point') : chip(Math.round(bench.progress*100)+'%')) : '';
  const kReady=kitchenReadyCount(state);
  const kitchenChip=kReady ? chip('완료 '+kReady,'point') : '';
  const gBadge=gateBadgeCount(state);
  const gateChip=gBadge ? chip(String(gBadge),'point') : '';
  const aOpen=annexOpen(state);
  const aStage=aOpen ? (activeAnnexPartner(state)?.stage || '연인') : '';
  const annexChip=aOpen ? chip('♥ '+aStage,'rose') : '';
  const item=(id,label,badge,extra='')=>`<button type="button" class="yard-tab" role="tab" data-act="yard-tab" data-id="${id}" aria-selected="${tab===id}"${extra}>${label}${badge}</button>`;
  return `<div class="yard-tabs" role="tablist" aria-label="뒤뜰">
    ${item('cats','고양이 방',chip(String(owned('cat'))))}
    ${item('dogs','강아지 방',chip(String(owned('dog'))))}
    ${item('garden','텃밭',ready ? chip(String(ready),'point') : '',ready ? ' title="거둘 칸 '+ready+'개"' : '')}
    ${item('ranch','목장',ranchChip,rOpen ? '' : ` title="${RANCH_OPEN_FLOOR}층을 공략하면 열린다"`)}
    ${item('kitchen','주방',kitchenChip)}
    ${item('lab','연구실',labChip,lab ? '' : ` title="${YARD_LAB_FLOOR}층을 공략하면 열린다"`)}
    ${item('gate','평상',gateChip,gBadge ? ` title="새 쪽지·손님 ${gBadge}"` : '')}
    ${aOpen ? item('annex','별채',annexChip,' data-tone="rose" title="연인과 함께하는 별채"') : ''}
  </div>`;
}

// ---------------------------------------------------------------- 텃밭
function bedMarkup(plot,selected) {
  const [x,y]=BEDS[plot.index] || BEDS[0];
  const crops=plot.empty ? '' : [0,1,2].map(n=>`<span class="yard-bed-plant" style="left:${n*32}px">${cropSprite(plot.crop,plot.stage)}</span>`).join('');
  const label=plot.empty ? '빈 칸' : plot.crop.name+(plot.ready ? ' · 다 자람' : ' · '+Math.round(plot.progress*100)+'%');
  const flag=plot.empty ? '' : plot.ready
    ? `<span class="yard-bed-flag" data-kind="${plot.inSeason ? 'season' : 'ready'}">${plot.inSeason ? '제철' : '수확'}</span>`
    : plot.wateredToday ? '<span class="yard-bed-flag" data-kind="wet">물 줌</span>' : '';
  return `<button type="button" class="yard-bed${plot.index===selected ? ' is-selected' : ''}" data-act="yard-plot" data-id="${plot.index}"
    data-wet="${!plot.empty && plot.wateredToday}" aria-pressed="${plot.index===selected}" aria-label="${plot.index+1}번 칸 · ${h(label)}"
    style="left:${x*2}px;top:${y*2}px;z-index:${y*2};background-image:url('${ART}bed.png')">
    <span class="yard-bed-no dossier-mono" aria-hidden="true">${plot.index+1}</span>${crops}${flag}
  </button>`;
}
function lockedBedMarkup(index) {
  const [x,y]=BEDS[index] || BEDS[0];
  return `<span class="yard-bed is-locked" aria-hidden="true" style="left:${x*2}px;top:${y*2}px;z-index:${y*2};background-image:url('${ART}bed.png')"></span>`;
}

function gardenDutyPreview(state) {
  const duties=catDuties(state);
  const candidates=new Map(GARDEN_HELPERS.flatMap(([family])=>duties[family] ? [[duties[family].id,{family,cat:duties[family]}]] : []));
  const key=state?.id ?? '';
  let preview=gardenDutyPreviews.get(key);
  if (!candidates.size) {
    if (preview) preview.ids=[];
    return [];
  }
  if (!preview) {
    preview={count:1+Math.floor(Math.random()*Math.min(3,candidates.size)),ids:[]};
    gardenDutyPreviews.set(key,preview);
  }
  // 동행·분양·당번 교체로 빠진 아이만 보충하고, 여전히 유효한 선택은 계속 보인다.
  const ids=preview.ids.filter(id=>candidates.has(id));
  const pool=[...candidates.keys()].filter(id=>!ids.includes(id));
  const count=Math.min(preview.count,candidates.size);
  while (ids.length<count) ids.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  preview.ids=ids;
  return ids.map(id=>candidates.get(id));
}

function dutyCats(state) {
  return gardenDutyPreview(state).map(({family,cat})=>{
    const [x,y,dir]=DUTY_SPOTS[family];
    const pose=initialGardenPose(cat.id,family);
    return `<span class="yard-duty-cat" data-pet-id="${h(cat.id)}" data-duty="${family}" data-duty-pose="${pose}" data-duty-dir="${dir}" style="left:${x}px;top:${y}px;z-index:${y}" title="${h(cat.name+' · '+DUTY_TEXT[family])}">
      ${catSprite(cat.sheet,{size:32,pose,dir})}<span class="cat-nest-name">${h(cat.name)}</span></span>`;
  }).join('');
}

function gardenTick(stage,elapsed) {
  for (const el of stage.querySelectorAll('.yard-duty-cat[data-duty]')) {
    const spot=DUTY_SPOTS[el.dataset.duty];
    const sprite=el.querySelector?.('.cat-sprite');
    if (!spot || !sprite) continue;
    const [baseX,baseY,baseDir,minX,maxX,minY,maxY]=spot;
    let m=gardenMotion.get(el);
    if (!m) {
      m={
        x:baseX, y:baseY, dir:baseDir,
        pose:el.dataset.dutyPose || 'look',
        leftMs:1800+Math.floor(Math.random()*2400),
        tx:baseX, ty:baseY,
      };
      gardenMotion.set(el,m);
    }
    if (m.pose==='walk') {
      const dx=m.tx-m.x, dy=m.ty-m.y;
      const dist=Math.hypot(dx,dy);
      const step=GARDEN_WALK_SPEED*elapsed/1000;
      if (dist<=step || m.leftMs<=0) {
        m.x=m.tx; m.y=m.ty;
        const r=Math.random();
        m.pose=r<0.46 ? 'look' : r<0.78 ? 'sleep' : 'sit';
        m.dir=baseDir;
        m.leftMs=m.pose==='sleep' ? 4200+Math.floor(Math.random()*2400) : 2400+Math.floor(Math.random()*2400);
        setAnimalPose(sprite,m.pose,m.dir);
        el.dataset.dutyPose=m.pose;
      } else {
        m.x+=dx/dist*step;
        m.y+=dy/dist*step;
        m.leftMs-=elapsed;
      }
      const ox=Math.round(m.x)-baseX, oy=Math.round(m.y)-baseY;
      const tr=ox || oy ? `translate(${ox}px, ${oy}px)` : '';
      if (el.style.transform!==tr) el.style.transform=tr;
      const z=String(Math.round(m.y));
      if (el.style.zIndex!==z) el.style.zIndex=z;
      continue;
    }
    m.leftMs-=elapsed;
    if (m.leftMs<=0) {
      const r=Math.random();
      if (r<0.58) {
        // 자기 풀밭 가장자리 안에서 상하좌우로 여유롭게 걸어다닌다.
        m.tx=minX+Math.round(Math.random()*(maxX-minX));
        m.ty=minY+Math.round(Math.random()*(maxY-minY));
        const dx=m.tx-m.x, dy=m.ty-m.y;
        if (Math.hypot(dx,dy)>=12) {
          m.pose='walk';
          m.dir=Math.abs(dy)>=Math.abs(dx) ? (dy>0 ? 0 : 4) : (dx>0 ? 6 : 2);
          m.leftMs=4200;
          setAnimalPose(sprite,'walk',m.dir);
          el.dataset.dutyPose='walk';
          continue;
        }
      }
      const next=r<0.74 ? 'look' : r<0.90 ? 'sleep' : 'sit';
      m.pose=next===m.pose ? GARDEN_IDLE_POSES[(GARDEN_IDLE_POSES.indexOf(next)+1)%GARDEN_IDLE_POSES.length] : next;
      m.dir=baseDir;
      m.leftMs=m.pose==='sleep' ? 4200+Math.floor(Math.random()*2400) : 2400+Math.floor(Math.random()*2400);
      setAnimalPose(sprite,m.pose,m.dir);
      el.dataset.dutyPose=m.pose;
    }
  }
}

function labTick(stage,elapsed) {
  const el=stage.querySelector('.yard-duty-cat[data-duty="curious"]');
  const sprite=el?.querySelector?.('.cat-sprite');
  if (!el || !sprite) return;
  const {x:baseX,y:baseY}=LAB_CURIOUS_BASE;
  let m=labMotion.get(el);
  if (!m) {
    m={
      x:baseX, y:baseY, dir:Number(el.dataset.dutyDir) || 0,
      pose:el.dataset.dutyPose || 'sit',
      leftMs:2000+Math.floor(Math.random()*2400),
      path:[],
    };
    labMotion.set(el,m);
  }
  if (m.pose==='walk') {
    let step=LAB_WALK_SPEED*elapsed/1000;
    while (step>0 && m.path.length) {
      const next=m.path[0];
      const dx=next.x-m.x, dy=next.y-m.y, dist=Math.hypot(dx,dy);
      if (dist<=step) {
        m.x=next.x; m.y=next.y; step-=dist; m.path.shift();
        if (m.path.length) {
          const ndx=m.path[0].x-m.x, ndy=m.path[0].y-m.y;
          m.dir=Math.abs(ndy)>=Math.abs(ndx) ? (ndy>0 ? 0 : 4) : (ndx>0 ? 6 : 2);
          setAnimalPose(sprite,'walk',m.dir);
        }
      } else {
        m.x+=dx/dist*step; m.y+=dy/dist*step; step=0;
      }
    }
    if (!m.path.length) {
      const r=Math.random();
      m.pose=r<0.42 ? 'sit' : r<0.74 ? 'look' : 'sleep';
      m.dir=m.y>220 ? 4 : 0;
      m.leftMs=m.pose==='sleep' ? 4200+Math.floor(Math.random()*2600) : 2400+Math.floor(Math.random()*2400);
      setAnimalPose(sprite,m.pose,m.dir);
      el.dataset.dutyPose=m.pose;
    }
    const ox=Math.round(m.x)-baseX, oy=Math.round(m.y)-baseY;
    const tr=ox || oy ? `translate(${ox}px, ${oy}px)` : '';
    if (el.style.transform!==tr) el.style.transform=tr;
    const z=String(Math.round(m.y+30));
    if (el.style.zIndex!==z) el.style.zIndex=z;
    return;
  }
  // 뒤뜰 사람이 쓰다듬는 동안(data-pet-hold)은 자세를 바꾸지 않는다.
  if (performance.now()<Number(el.dataset.petHold || 0)) return;
  m.leftMs-=elapsed;
  if (m.leftMs<=0) {
    const r=Math.random();
    if (r<0.62) {
      const fromFoot={x:m.x+16,y:m.y+30};
      const toFoot=pickLabTarget();
      if (Math.hypot(toFoot.x-fromFoot.x,toFoot.y-fromFoot.y)>=24) {
        m.path=planLabPath(fromFoot,toFoot).map(pt=>({x:Math.round(pt.x-16),y:Math.round(pt.y-30)}));
        const dx=m.path[0].x-m.x, dy=m.path[0].y-m.y;
        m.pose='walk';
        m.dir=Math.abs(dy)>=Math.abs(dx) ? (dy>0 ? 0 : 4) : (dx>0 ? 6 : 2);
        setAnimalPose(sprite,'walk',m.dir);
        el.dataset.dutyPose='walk';
        return;
      }
    }
    const next=r<0.76 ? 'look' : r<0.90 ? 'sleep' : 'sit';
    m.pose=next===m.pose ? GARDEN_IDLE_POSES[(GARDEN_IDLE_POSES.indexOf(next)+1)%GARDEN_IDLE_POSES.length] : next;
    m.dir=m.y>220 ? 4 : 0;
    m.leftMs=m.pose==='sleep' ? 4200+Math.floor(Math.random()*2600) : 2400+Math.floor(Math.random()*2400);
    setAnimalPose(sprite,m.pose,m.dir);
    el.dataset.dutyPose=m.pose;
  }
}

export function startGardenHelpers(doc=globalThis.document) {
  if (!doc) return;
  if (gardenLoops.has(doc)) return gardenLoops.get(doc);
  const win=doc.defaultView || globalThis;
  if (!win.requestAnimationFrame) return;
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  let handle=null, previous=null, stopped=false;
  const stop=()=>{
    if (stopped) return;
    stopped=true;
    win.cancelAnimationFrame(handle);
    gardenLoops.delete(doc);
  };
  const tick=now=>{
    if (stopped) return;
    const gardenStage=doc.querySelector('.yard-garden-scene .cat-nest-stage');
    const labStage=doc.querySelector('.yard-lab-scene .cat-nest-stage');
    const live=stage=>Boolean(stage?.isConnected && !stage.closest?.('[hidden]'));
    const hasGarden=live(gardenStage), hasLab=live(labStage);
    if (doc.hidden || reduced?.matches || (!hasGarden && !hasLab)) {
      previous=null;
    } else {
      const elapsed=previous===null ? 0 : Math.min(50,Math.max(0,now-previous));
      previous=now;
      if (hasGarden) gardenTick(gardenStage,elapsed);
      if (hasLab) labTick(labStage,elapsed);
    }
    handle=win.requestAnimationFrame(tick);
  };
  gardenLoops.set(doc,stop);
  handle=win.requestAnimationFrame(tick);
  return stop;
}

// 텃밭을 거드는 네 성향. 수치는 game/yard.js의 규칙과 같다(물 주기 +3시간, 제철 +6시간, 수확 1/4 덤, 하루 씨앗 1개).
const GARDEN_HELPERS = [
  ['fetch','심어 본 씨앗 하루 1개'],
  ['lap','제철 기간 +6시간'],
  ['hunter','거둘 때 1/4 확률 +1개'],
  ['lead','물 주기 성장 +3시간'],
];
const LEAD_WATER_MINUTES = 3*60;

// 오른쪽 위 양피지 카드: 고른 밭 칸 + 그 칸의 거두기 · 물 주기 + 밭 전체 일괄 작업.
function plotDetail(state,plot,block,{waterable=0,ready=0}={}) {
  if (!plot) return '';
  const off=block ? ` disabled title="${h(block)}"` : '';
  const lead=catDuties(state).lead;
  const waterGain=span(WATER_MINUTES+(lead ? LEAD_WATER_MINUTES : 0));
  const bulk=`<div class="yard-plot-bulk" role="group" aria-label="밭 전체">
      <button type="button" class="cat-btn" data-act="yard-water-all"${off || (waterable ? '' : ' disabled title="물을 줄 칸이 없어."')}><span>모두 물 주기</span>${chip(waterable+'칸')}</button>
      <button type="button" class="cat-btn${ready ? ' is-ripe' : ''}" data-act="yard-harvest-all"${off || (ready ? '' : ' disabled title="거둘 칸이 없어."')}><span>모두 거두기</span>${chip(ready+'칸',ready ? 'point' : '')}</button>
    </div>`;
  if (plot.empty) {
    return `<section class="yard-hero yard-plot is-empty" aria-label="${plot.index+1}번 칸">
      <div class="yard-plot-head">
        <div class="yard-hero-pic is-soil"><span class="yard-plot-plus" aria-hidden="true">+</span></div>
        <div class="yard-hero-info"><div class="yard-hero-name"><strong>빈 칸</strong><span>${plot.index+1}번 칸</span></div>
          <p>아래 씨앗 주머니에서 씨앗을 누르면 바로 심는다. 물을 주면 하루 한 번 ${h(waterGain)} 앞당겨진다.</p></div>
      </div>
      ${bulk}
    </section>`;
  }
  const crop=plot.crop;
  const line=plot.ready
    ? plot.inSeason ? `다 자랐다 · <b class="is-point">제철 ${h(span(plot.seasonLeft))} 남음</b>` : '다 자랐다 · 제철은 지났다(시들지 않는다)'
    : `다 자라기까지 ${h(span(plot.left))}`+(plot.wateredToday ? ' · 오늘 물 줌' : '');
  const reward=plot.ready && plot.inSeason ? '제철에 거두면 '+(crop.kind==='food' ? josa(crop.ripeName,'이','가')+' 되고' : '1개를 더 거두고')+' 씨앗이 돌아온다(50%로 1개 더)' : crop.origin+' · '+crop.use;
  return `<section class="yard-hero yard-plot" aria-label="${plot.index+1}번 칸">
    <div class="yard-plot-head">
      <div class="yard-hero-pic is-soil">${cropSprite(crop,plot.stage,'is-big')}</div>
      <div class="yard-hero-info">
        <div class="yard-hero-name"><strong>${h(crop.name)}</strong><span>${plot.index+1}번 칸</span></div>
        <p>${line}</p>
        <span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(plot.progress*100)}%"></i></span>
        <p class="is-muted">${h(reward)}</p>
      </div>
    </div>
    <div class="yard-hero-acts yard-plot-acts">
      <button type="button" class="cat-btn is-primary" data-act="yard-harvest" data-id="${plot.index}"${off || (plot.ready ? '' : ' disabled title="아직 자라는 중이야."')}><span>거두기</span></button>
      <button type="button" class="cat-btn" data-act="yard-water" data-id="${plot.index}"${off || (plot.canWater ? '' : ` disabled title="${plot.ready ? '다 자랐어.' : '오늘은 이미 물을 줬어.'}"`)}><span>물 주기${plot.canWater ? ' · −'+h(waterGain) : ''}</span></button>
    </div>
    ${bulk}
  </section>`;
}

function plotBar(plots,pick) {
  return `<div class="yard-plotbar" role="tablist" aria-label="밭 칸">${plots.map(plot=>{
    const tone=plot.empty ? 'empty' : plot.ready ? 'ready' : plot.wateredToday ? 'wet' : 'grow';
    const note=plot.empty ? '씨앗 심기' : plot.ready ? (plot.inSeason ? '제철 · '+span(plot.seasonLeft) : '다 자람') : (plot.wateredToday ? '물 줌 · ' : '')+Math.round(plot.progress*100)+'%';
    return `<button type="button" role="tab" data-act="yard-plot" data-id="${plot.index}" data-tone="${tone}" aria-selected="${plot.index===pick}">
      <b>${plot.index+1} ${h(plot.empty ? '빈 칸' : plot.crop.name)}</b><small>${h(note)}</small>
      <i aria-hidden="true"><i style="width:${plot.empty ? 0 : Math.round(plot.progress*100)}%"></i></i>
    </button>`;
  }).join('')}</div>`;
}

// 서브 탭 1 · 씨앗 주머니. 고른 칸이 비어 있으면 그 칸에, 아니면 남은 빈 칸(1~4번 순)에 심는다.
function seedPanel(state,plots,plot,block) {
  const bag=seedBag(state);
  const target=plot?.empty ? plot : plots.find(p=>p.empty) || null;
  const canPlant=Boolean(target) && !block;
  const hint=target ? (target.index+1)+'번 칸에 심는다' : '빈 칸이 없다';
  const list=bag.length ? `<div class="yard-seeds">${bag.map(({crop,count})=>`<button type="button" class="yard-seed" data-act="yard-plant" data-id="${target ? target.index : (plot?.index ?? 0)}" data-seed="${h(crop.seedId)}"${canPlant ? '' : ` disabled title="${h(block || hint)}"`}>
      ${cropSprite(crop,'item','is-small')}<span><b>${h(crop.name)} ×${count}</b><small>${h(span(crop.grow)+' · '+crop.use)}</small></span></button>`).join('')}</div>`
    : '<p class="yard-empty">씨앗이 없다 · 탑의 층 첫 공략과 채집에서 줍는다.</p>';
  return {count:bag.length,html:`<p class="yard-sub-note">${h(hint)}</p>${list}`};
}

// 서브 탭 2 · 텃밭 도우미. 방 동물 가운데 네 성향을 맡은 아이와 그 효과.
function helperPanel(state) {
  const duties=catDuties(state);
  const filled=GARDEN_HELPERS.filter(([family])=>duties[family]).length;
  const cells=GARDEN_HELPERS.map(([family,effect])=>{
    const cat=duties[family];
    return `<li class="yard-helper${cat ? '' : ' is-empty'}" title="${h(cat ? DUTY_TEXT[family] : '이 성향의 고양이나 강아지를 방에 두면 맡는다')}">
      ${cat ? animalIcon(cat.sheet,{size:32}) : '<span class="yard-duty-empty" aria-hidden="true"></span>'}
      <span><b>${h(CAT_FAMILIES[family].label)} <em>${h(cat ? cat.name : '비어 있음')}</em></b><small>${h(effect)}</small></span>
    </li>`;
  }).join('');
  return {filled,html:`<p class="yard-sub-note">성향마다 정이 가장 높은 방 동물이 맡는다</p><ul class="yard-helpers">${cells}</ul>`};
}

function gardenView(state,selected,sub='seeds') {
  const plots=gardenPlots(state);
  const pick=plots[selected] ? selected : 0;
  const block=yardBlock(state);
  const growing=plots.filter(plot=>!plot.empty);
  const seasonal=growing.filter(plot=>plot.ready && plot.inSeason).length, ready=growing.filter(plot=>plot.ready).length;
  const fetch=fetchState(state);
  const log=yardLog(state).slice(0,6);
  const waterable=growing.filter(plot=>plot.canWater).length;
  const seeds=seedPanel(state,plots,plots[pick],block), helpers=helperPanel(state);
  const subKey=sub==='helpers' ? 'helpers' : 'seeds';
  return `<div class="yard-room yard-garden">
    <div class="yard-status">
      ${seasonal ? chip('제철 '+seasonal,'point') : ''}${ready-seasonal ? chip('다 자람 '+(ready-seasonal),'point') : ''}${growing.length-ready ? chip('자라는 중 '+(growing.length-ready),'sub') : ''}${plots.length-growing.length ? chip('빈 칸 '+(plots.length-growing.length)) : ''}
      <span class="yard-status-gap"></span>
      ${fetch.hidden ? '' : `${animalIcon(fetch.duty.sheet,{size:16})}<button type="button" class="cat-btn is-mini" data-act="yard-fetch"${fetch.ok ? '' : ` disabled title="${h(fetch.reason)}"`}><span>${h(josa(fetch.duty.name,'이','가'))} 물어 온 씨앗</span></button>`}
    </div>
    <div class="yard-pane is-pet-layout is-garden-layout">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <div class="yard-pet-left">
        <section class="cat-nest yard-field yard-garden-scene" aria-label="텃밭">
          <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}garden.png')">
            ${plots.map(plot=>bedMarkup(plot,pick)).join('')}${Array.from({length:Math.max(0,YARD_MAX_PLOTS-plots.length)},(_,i)=>lockedBedMarkup(plots.length+i)).join('')}
            ${dutyCats(state)}
          </div></div>
        </section>
        <section class="yard-block yard-plots" aria-label="밭 칸 현황">
          <h3 class="yard-head">밭 칸 현황 ${chip(plots.length+'칸')}<span class="yard-head-note">· ${(()=>{const nxt=yardNextExpand(state);return nxt ? `Lv.${nxt.level}에 ${nxt.plots}칸 확장` : '최대 확장';})()}</span></h3>
          ${plotBar(plots,pick)}
        </section>
        ${log.length ? `<details class="yard-block yard-log"><summary><b>뒤뜰 일지</b> <span>· ${h(log[0])}</span></summary><ul>${log.map(line=>`<li>${h(line)}</li>`).join('')}</ul></details>` : ''}
        <p class="yard-foot">${tendingRemotely(state) ? '탑 밖이라 뒤뜰 관리인에게 맡긴다' : (state.place === 'tower0' ? '0층 뒤뜰에서 직접 돌본다' : '내 집 뒤뜰에서 직접 돌본다')} · 턴과 시간은 들지 않는다</p>
      </div>
      <div class="yard-pet-right">
        ${plotDetail(state,plots[pick],block,{waterable,ready})}
        <section class="yard-pet-subpanel yard-garden-sub" aria-label="씨앗 주머니와 텃밭 도우미">
          <div class="yard-pet-subtabs" role="tablist" aria-label="텃밭 보조 정보">
            <button type="button" class="yard-pet-subtab" role="tab" data-act="yard-sub" data-id="seeds" aria-selected="${subKey==='seeds'}">씨앗 주머니 (${seeds.count}종)</button>
            <button type="button" class="yard-pet-subtab" role="tab" data-act="yard-sub" data-id="helpers" aria-selected="${subKey==='helpers'}">텃밭 도우미 (${helpers.filled}/${GARDEN_HELPERS.length})</button>
          </div>
          <div class="yard-pet-subbody" role="tabpanel" aria-label="씨앗 주머니"${subKey==='seeds' ? '' : ' hidden'}>${seeds.html}</div>
          <div class="yard-pet-subbody" role="tabpanel" aria-label="텃밭 도우미"${subKey==='helpers' ? '' : ' hidden'}>${helpers.html}</div>
        </section>
      </div>
    </div>
  </div>`;
}

// 텃밭 · 연구실 · 목장이 이미 열려 있으면 장면(.cat-nest)은 그대로 두고 바뀐 곳만 갈아 끼운다.
// 칸 · 구역 · 가축이나 서브 탭을 고를 때 지도가 깜빡이지 않고, 누른 단추의 초점과 창 스크롤도 그대로 남는다.
// 목장은 같은 시설의 모션을 유지하고, 시설 이동 때는 배경과 가축을 함께 바꾼다(syncRanchStage).
export function patchYardSurface(surface,html) {
  if (!surface || typeof document==='undefined') return false;
  if (surface.querySelector('.gate-stage')) return patchPorchSurface(surface,html);
  // 별채(B안): 2단 그리드(.annex-top-grid + .annex-bottom-grid)에서 라이브 룸(.annex-stage)과 걷는 캐릭터를 그대로 유지한다.
  if (surface.querySelector('.yard-annex .annex-stage')) {
    const tpl=document.createElement('template');
    tpl.innerHTML=html;
    const curStage=surface.querySelector('.yard-annex .annex-stage');
    const nextStage=tpl.content.querySelector('.yard-annex .annex-stage');
    if (!curStage || !nextStage) return false;
    if (curStage.style.backgroundImage!==nextStage.style.backgroundImage) curStage.style.backgroundImage=nextStage.style.backgroundImage;
    if (curStage.dataset.annexPartner!==nextStage.dataset.annexPartner) curStage.dataset.annexPartner=nextStage.dataset.annexPartner || '';
    const curKids=[...curStage.children], nextKids=[...nextStage.children];
    const curPets=new Map(curKids.filter(el=>el.dataset?.petId).map(el=>[el.dataset.petId,el]));
    for (const el of curKids) {
      if (el.classList?.contains('yard-person') || el.classList?.contains('yard-pet-heart')) continue;
      if (!el.dataset?.petId || !nextKids.some(n=>n.dataset?.petId===el.dataset.petId)) el.remove();
    }
    for (const el of nextKids) {
      const pid=el.dataset?.petId;
      const old=pid ? curPets.get(pid) : null;
      if (old && old.dataset.duty===el.dataset.duty) { old.title=el.title; continue; }
      curStage.append(el);
    }
    for (const sel of ['.yard-tabs','.yard-status','.annex-hero-col','.annex-bottom-grid','.yard-home']) {
      const a=surface.querySelector(sel), b=tpl.content.querySelector(sel);
      if (a && b) a.replaceWith(b);
    }
    return true;
  }
  const room=['.yard-garden','.yard-lab','.yard-ranch','.yard-kitchen'].find(sel=>surface.querySelector(sel+' .yard-pet-left>.cat-nest'));
  if (!room) return false;
  const tpl=document.createElement('template');
  tpl.innerHTML=html;
  const pick=root=>({
    pane:root.querySelector(room+'>.yard-pane'),
    left:root.querySelector(room+' .yard-pet-left'),
    nest:root.querySelector(room+' .yard-pet-left>.cat-nest'),
    stage:root.querySelector(room+' .yard-pet-left>.cat-nest .cat-nest-stage'),
    right:root.querySelector(room+' .yard-pet-right'),
  });
  const cur=pick(surface), next=pick(tpl.content);
  if (!cur.stage || !cur.right || !next.stage || !next.right) return false;
  if (Boolean(cur.pane.querySelector(':scope>.yard-notice'))!==Boolean(next.pane.querySelector(':scope>.yard-notice'))) return false;
  const active=document.activeElement;
  const focusKey=active && surface.contains(active) && active.dataset?.act
    ? `[data-act="${active.dataset.act}"]`+(active.dataset.id!==undefined ? `[data-id="${CSS.escape(active.dataset.id)}"]` : '')
      +(active.dataset.seed ? `[data-seed="${CSS.escape(active.dataset.seed)}"]` : '')+(active.dataset.kind ? `[data-kind="${CSS.escape(active.dataset.kind)}"]` : '')
    : '';
  const focusInNest=Boolean(focusKey && cur.nest.contains(active));
  const listScroll=cur.right.querySelector('.kx-list')?.scrollTop || 0;
  // 장면: 칸 수가 같으면 바뀐 칸만, 다르면(말풍선이 생기는 등) 무대 안쪽만 바꾼다.
  const curKids=[...cur.stage.children], nextKids=[...next.stage.children];
  if (room==='.yard-ranch') syncRanchStage(cur.stage,next.stage);
  else if (room==='.yard-garden' || room==='.yard-lab' || room==='.yard-kitchen' || room==='.yard-annex') {
    if (room==='.yard-annex') {
      if (cur.stage.style.backgroundImage!==next.stage.style.backgroundImage) cur.stage.style.backgroundImage=next.stage.style.backgroundImage;
      if (cur.stage.dataset.annexPartner!==next.stage.dataset.annexPartner) cur.stage.dataset.annexPartner=next.stage.dataset.annexPartner || '';
    }
    const curPets=new Map(curKids.filter(el=>el.dataset?.petId).map(el=>[el.dataset.petId,el]));
    for (const el of curKids) {
      if (el.classList?.contains('yard-person') || el.classList?.contains('yard-pet-heart')) continue;
      if (!el.dataset?.petId || !nextKids.some(n=>n.dataset?.petId===el.dataset.petId)) el.remove();
    }
    for (const el of nextKids) {
      const pid=el.dataset?.petId;
      const old=pid ? curPets.get(pid) : null;
      if (old && old.dataset.duty===el.dataset.duty) { old.title=el.title; continue; }
      cur.stage.append(el);
    }
  } else if (curKids.length===nextKids.length) {
    curKids.forEach((kid,index)=>{ if (kid.outerHTML!==nextKids[index].outerHTML) kid.replaceWith(nextKids[index]); });
  } else cur.stage.replaceChildren(...nextKids);
  // 왼쪽 열의 나머지와 오른쪽 열, 탭 바 · 상태 띠.
  for (const kid of [...cur.left.children]) if (kid!==cur.nest) kid.remove();
  cur.left.append(...[...next.left.children].filter(kid=>kid!==next.nest));
  cur.right.replaceWith(next.right);
  const nextList=surface.querySelector(room+' .kx-list');
  if (nextList && listScroll>0) nextList.scrollTop=listScroll;
  for (const sel of ['.yard-tabs','.yard-status','.yard-home']) {
    const a=surface.querySelector(sel), b=tpl.content.querySelector(sel);
    if (a && b) a.replaceWith(b);
  }
  if (focusKey && !surface.contains(document.activeElement)) {
    const hits=[...surface.querySelectorAll(focusKey)];
    (hits.find(el=>cur.nest.contains(el)===focusInNest) || hits[0])?.focus({preventScroll:true});
  }
  return true;
}

const STAT_ORDER = ['STR','DEX','INT','VIT','WIS','LUK'];
function statLine(stats) {
  return STAT_ORDER.filter(key=>stats[key]).map(key=>key+' +'+stats[key]).join(' · ');
}
function resultLine(state,item) {
  return item.baseStats ? statLine(item.baseStats) : manaRecoveryDescription(state,item.description.split('. ').slice(1).join('. ').replace(/ 연구실에서.*$/u,'') || item.description);
}

// 원본 16px 아이콘은 32px(2배), 뒤뜰 원본 시트 36px 아이콘은 36px(1배). 상자는 둘 다 48px.
const cardIcon = src=>isKitchenIcon(src)
  ? `<img class="yard-card-ico is-36" src="${h(src)}" width="36" height="36" alt="" draggable="false">`
  : `<img class="yard-card-ico" src="${h(src)}" width="32" height="32" alt="" draggable="false">`;

const KIND_LABEL = {tool:'도구',supply:'소지품',weapon:'무기',gear:'방어구',artifact:'아티팩트',dish:'조리'};

// 오른쪽 위 양피지 카드: 지금 연구대에 올린 과제.
function benchPanel(state,block) {
  const bench=labBench(state);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const curious=catDuties(state).curious;
  if (!bench) return `<section class="yard-bench is-empty" aria-label="연구대"><span class="yard-label">연구대</span><b>비어 있다</b><span class="yard-head-note">본보기를 갖춘 과제를 골라 연구를 시작한다${curious ? ' · '+h(curious.name)+' 덕에 6시간 빨라진다' : ''}</span></section>`;
  return `<section class="yard-bench" aria-label="연구대" data-done="${bench.done}">
    <div class="yard-bench-top"><span class="yard-label">연구대</span><span class="yard-kind" data-kind="${h(bench.project.kind)}">${h(KIND_LABEL[bench.project.kind])}</span><span class="yard-status-gap"></span>
      ${bench.done ? chip('완료 · 아래에서 만든다','point') : `<button type="button" class="cat-btn is-mini" data-act="yard-research-cancel"${off} title="연구비를 돌려받는다"><span>연구 취소</span></button>`}</div>
    <b class="yard-bench-name">${h(bench.project.result.name)}</b>
    <div class="yard-bench-bar"><span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(bench.progress*100)}%"></i></span>
      <span>${bench.done ? '연구가 끝났다' : h(span(bench.left))+' 남음'}</span>${!bench.done && curious ? `<span class="yard-bench-help">${h(curious.name)} −6시간</span>` : ''}</div>
  </section>`;
}

// 과제 한 줄: [그림 | 종류 · 이름 · 효과 · 재료 | 연구 / 만들기]
function projectCard(state,row,recipes,block) {
  const {project}=row;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const needs=row.needs.map(need=>`<span data-ok="${need.ok}">${need.ok ? '✓' : '✕'} ${h(need.name)}</span>`).join('');
  let action, extra='';
  if (row.done) {
    const recipe=recipes.get('craft.'+project.id);
    const lock=block || recipe?.blocked || '';
    extra=recipe ? `<span class="yard-needs">${recipe.ingredients.map(ing=>`<span data-ok="${ing.ok}">${h(ing.label)} ${ing.owned}/${ing.qty}</span>`).join('')}${recipe.coins ? `<span data-ok="${(state.field?.coins ?? 0)>=recipe.coins}">동화 ${recipe.coins}닢</span>` : ''}</span>` : '';
    action=`<button type="button" class="cat-btn is-primary" data-act="yard-craft" data-id="${h('craft.'+project.id)}"${lock ? ` disabled title="${h(lock)}"` : ''}><span>만들기</span></button>`;
  } else if (row.active) {
    action=`<span class="yard-card-state">연구 중 ${Math.round((labBench(state)?.progress ?? 0)*100)}%</span>`;
  } else {
    action=`<button type="button" class="cat-btn" data-act="yard-research" data-id="${h(project.id)}"${off || (row.blocked ? ` disabled title="${h(row.blocked)}"` : '')}><span>연구</span><small>${h(span(row.minutes))} · ${project.coins}닢</small></button>`;
  }
  const owned=state.items?.[project.result.id] || 0;
  return `<li class="yard-card" data-kind="${h(project.kind)}" data-state="${row.done ? 'done' : row.active ? 'active' : 'idle'}">
    ${cardIcon(resolveItemIcon(project.result))}
    <div class="yard-card-body">
      <div class="yard-card-top"><span class="yard-kind" data-kind="${h(project.kind)}">${h(row.kind)}</span><b>${h(project.result.name)}</b>${owned ? `<span class="yard-own">보유 ${owned}</span>` : ''}</div>
      <small>${h(resultLine(state,project.result))}</small>
      ${row.done ? extra : `<span class="yard-needs">${needs}</span>`}
    </div>
    <div class="yard-card-act">${action}</div>
  </li>`;
}

const LAB_FILTERS = [['all','전체'],['ready','연구 가능'],['done','완료 · 제작']];
const labReady = row=>!row.done && !row.active && row.needs.every(need=>need.ok);
const labMatch = (row,filter)=>filter==='ready' ? labReady(row) : filter==='done' ? row.done : true;
// 구역을 고르지 않았을 때: 연구대에 올린 과제의 구역 → 연구할 수 있는 첫 구역 → 첫 구역.
function labDefaultZone(state,rows) {
  return labBench(state)?.project.zoneId || rows.find(labReady)?.project.zoneId || rows[0]?.project.zoneId || null;
}
// 걸러 보기를 바꿨을 때 볼 구역: 지금 구역에 맞는 과제가 있으면 그대로, 없으면 맞는 과제가 있는 첫 구역.
export function labZoneForFilter(state,zone,filter) {
  if (filter!=='ready' && filter!=='done') return zone;
  const rows=labProjects(state);
  const current=rows.some(row=>row.project.zoneId===zone) ? zone : labDefaultZone(state,rows);
  if (rows.some(row=>row.project.zoneId===current && labMatch(row,filter))) return current;
  return rows.find(row=>labMatch(row,filter))?.project.zoneId ?? zone;
}

function labView(state,zonePick,filterPick='all') {
  if (!labOpen(state)) {
    return `<div class="yard-room"><p class="yard-notice">물레방앗골(11~${YARD_LAB_FLOOR}층)을 공략하면 연구실이 열린다. 탑의 전리품을 연구해 아티팩트·도구·장비를 만든다.</p></div>`;
  }
  const block=labBlock(state);
  const rows=labProjects(state);
  const recipes=new Map(craftRecipesView(state).map(recipe=>[recipe.id,recipe]));
  const bench=labBench(state);
  const curious=catDuties(state).curious;
  const filter=LAB_FILTERS.some(([id])=>id===filterPick) ? filterPick : 'all';
  const zones=[...new Set(rows.map(row=>row.project.zoneId))];
  const zone=zones.includes(zonePick) ? zonePick : labDefaultZone(state,rows);
  const group=rows.filter(row=>row.project.zoneId===zone);
  const list=group.filter(row=>labMatch(row,filter));
  const done=labDoneCount(state), canStart=rows.filter(labReady).length;
  const filterLabel=LAB_FILTERS.find(([id])=>id===filter)[1];
  const filterButtons=LAB_FILTERS.map(([id,label])=>{
    const count=id==='all' ? '' : ' '+rows.filter(row=>labMatch(row,id)).length;
    return `<button type="button" data-act="yard-lab-filter" data-id="${id}" aria-pressed="${id===filter}">${label}${count}</button>`;
  }).join('');
  const zoneTiles=zones.map(id=>{
    const rowsIn=rows.filter(row=>row.project.zoneId===id);
    const n=rowsIn.filter(row=>row.done).length;
    const dim=filter!=='all' && !rowsIn.some(row=>labMatch(row,filter));
    return `<button type="button" role="tab" data-act="yard-zone" data-id="${h(id)}" aria-selected="${id===zone}"${dim ? ' class="is-dim"' : ''}><b>${h(rowsIn[0].project.zoneName)}</b>${rowsIn.some(labReady) ? '<i class="yard-dot" aria-label="연구 가능"></i>' : ''}<span>${n} / ${rowsIn.length}</span></button>`;
  }).join('');
  const zoneName=group[0]?.project.zoneName || '';
  return `<div class="yard-room yard-lab">
    <div class="yard-status">${chip('완료 '+done+' / '+LAB_RESEARCH_TOTAL)}${canStart ? chip('연구 가능 '+canStart,'ok') : ''}<span class="yard-status-gap"></span><span class="yard-status-muted">동화 <b>${state.field?.coins ?? 0}</b>닢</span></div>
    <div class="yard-pane is-pet-layout is-lab-layout">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <div class="yard-pet-left">
        <section class="cat-nest yard-field yard-lab-scene" aria-label="연구실">
          <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}lab.png')">
            ${bench ? `<span style="--lab-progress:${bench.done ? 100 : Math.round(bench.progress*100)}%" class="yard-lab-bubble" data-done="${bench.done}">${h(bench.project.result.name)} · ${bench.done ? '완료' : Math.round(bench.progress*100)+'%'}</span>` : ''}
            ${curious ? `<span class="yard-duty-cat" data-pet-id="${h(curious.id)}" data-duty="curious" data-duty-pose="${initialGardenPose(curious.id,'curious')}" data-duty-dir="0" style="left:${LAB_CURIOUS_BASE.x}px;top:${LAB_CURIOUS_BASE.y}px;z-index:${LAB_CURIOUS_BASE.y+30}" title="${h(curious.name+' · '+DUTY_TEXT.curious)}">${catSprite(curious.sheet,{size:32,pose:initialGardenPose(curious.id,'curious'),dir:0})}<span class="cat-nest-name">${h(curious.name)}</span></span>` : ''}
          </div></div>
        </section>
        <section class="yard-block yard-lab-zones" aria-label="구역별 과제 탐색">
          <h3 class="yard-head">구역별 과제 ${chip(zones.length+'구역')}<span class="yard-status-gap"></span>
            <span class="yard-seg" role="group" aria-label="과제 걸러 보기">${filterButtons}</span></h3>
          <div class="yard-zone-grid" role="tablist" aria-label="구역">${zoneTiles}</div>
        </section>
        <p class="yard-foot">본보기 전리품은 갖고만 있으면 된다 · 연구를 마치면 여기와 제작 탭에서 만든다</p>
      </div>
      <div class="yard-pet-right">
        ${benchPanel(state,block)}
        <section class="yard-pet-subpanel yard-lab-list" aria-label="${h(zoneName)} 과제">
          <h3 class="yard-head">${h(zoneName)} 과제 ${chip(group.filter(row=>row.done).length+' / '+group.length)}${filter==='all' ? '' : `<span class="yard-head-note">· ${h(filterLabel)}만 보는 중</span>`}</h3>
          ${list.length ? `<ul class="yard-cards">${list.map(row=>projectCard(state,row,recipes,block)).join('')}</ul>`
            : `<p class="yard-empty">이 구역에는 「${h(filterLabel)}」 과제가 없다.</p>`}
        </section>
      </div>
    </div>
  </div>`;
}

// 함께 사는 사람: 동거인과, 동거인이 없어도 내 캐릭터가 뒤뜰 맵을 돌아다닐지를 고른다.
// 호감도와 무관하게 누구든 고를 수 있다. 뒤뜰용 그림이 등록된 사람만 맵에 보인다(assets/yard/character/characters.json).
function homeBar(state) {
  const home=yardHome(state);
  const names=listPartyNames(state.player?.name);
  const list=home.mate && !names.includes(home.mate) ? [home.mate,...names] : names;
  const options=['<option value="">없음</option>',...list.map(name=>`<option value="${h(name)}"${name===home.mate ? ' selected' : ''}>${h(name)}</option>`)].join('');
  const mine=Boolean(state.player?.yardSprite);
  const missing=mine ? '' : ' 내 캐릭터는 프로필 편집에서 뒤뜰 스프라이트를 넣어야 보인다.';
  const note=home.mate ? `나와 ${josa(home.mate,'이','가')} 고양이 방 · 강아지 방 · 목장 · 연구실 가운데 어딘가를 돌아다닌다. 뒤뜰용 그림이 없는 사람은 보이지 않는다.`+missing
    : home.solo ? '내 캐릭터가 고양이 방 · 강아지 방 · 목장 · 연구실 가운데 어딘가를 돌아다닌다.'+missing
      : '동거인을 정하면 나와 동거인이 뒤뜰 맵에 나타난다. 호감도와 상관없이 누구든 고를 수 있다.';
  return `<div class="yard-home" role="group" aria-label="함께 사는 사람">
    <label class="yard-home-field"><span>동거인</span><select data-yard-mate aria-label="동거인">${options}</select></label>
    <label class="yard-home-check"><input type="checkbox" data-yard-solo${home.solo ? ' checked' : ''}><span>동거인이 없어도 돌아다니기</span></label>
    <small class="yard-home-note">${h(note)}</small>
  </div>`;
}

export function backyardWindowView(state,{tab='cats',selected=null,list='owned',plot=0,zone=null,more=null,catSub='family',gardenSub='seeds',labFilter='all',ranchSub='crew',ranchCodex='chicken',ranchPicked=[],ranchFacility='coop',ranchSelected=null,kitchen={},gate={},annex={}}={}) {
  if (!catNestState(state).open) return catWindowView(state,{selected,tab:list});
  const effectiveTab=tab==='annex' && !annexOpen(state) ? 'cats' : tab;
  const body=effectiveTab==='garden' ? gardenView(state,plot,gardenSub)
    : effectiveTab==='ranch' ? ranchView(state,{sub:ranchSub,codexSpecies:ranchCodex,pickedPets:ranchPicked,facility:ranchFacility,selected:ranchSelected})
      : effectiveTab==='kitchen' ? kitchenView(state,kitchen)
      : effectiveTab==='lab' ? labView(state,zone,labFilter)
      : effectiveTab==='gate' ? gateView(state,gate)
      : effectiveTab==='annex' ? annexView(state,annex)
        : catWindowView(state,{selected,tab:list,species:effectiveTab==='dogs' ? 'dog' : 'cat',more,sub:catSub});
  return `<div class="yard-window">${tabs(state,effectiveTab)}${body}${homeBar(state)}</div>`;
}
