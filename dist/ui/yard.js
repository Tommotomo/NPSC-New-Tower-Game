// 뒤뜰 창(고양이 방 · 강아지 방 · 텃밭 · 목장 · 평상)과 안채 창(주방 · 연구실)을 그린다.
// A안 공통 틀: 상태 띠 + [왼쪽 552×336 장면과 고르는 타일 | 오른쪽 집중 카드와 서브 탭]. 멍냥이 방은 cats.js가 그린다.
import {dsIcon, dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {animalIcon,catSprite,catWindowView,setAnimalPose} from './cats.js';
import {catDuties,catNestState,catRoster,CAT_FAMILIES,DUTY_TEXT,josa} from '../game/cats.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {
  fetchState,gardenPlots,gardenReadyCount,labBenches,labReadyCount,seedBag,tendingRemotely,yardBlock,yardHome,yardLog,yardNextExpand,yardOpen,
} from '../game/yard.js';
import {COMPOST_SPEC,hasYardUpgrade} from '../game/yard-upgrades-data.js';
import {apiaryStatus} from '../game/yard-upgrades.js';
import {yardUpgradeCards} from './yard-upgrades.js';
import {listPartyNames} from '../game/party.js';
import {laboratoryMapZones,laboratoryView} from './laboratory.js';
import {GARDEN_CROPS,WATER_MINUTES,YARD_MAX_PLOTS} from '../game/yard-data.js';
import {RANCH_OPEN_FLOOR} from '../game/ranch-data.js';
import {ranchOpen,ranchReadyCount} from '../game/ranch.js';
import {ranchView,syncRanchStage} from './ranch.js';
import {pickLabTarget,planLabPath} from './yard-people-core.js';
import {kitchenView} from './kitchen.js';
import {wardrobeView} from './wardrobe.js';
import {sewingJob,wardrobeReadyCount} from '../game/wardrobe-sew.js';
import {wardrobeState} from '../game/wardrobe.js';
import {kitchenReadyCount} from '../game/kitchen.js';
import {gateView} from './yard-gate.js';
import {patchPorchSurface} from './porch-people.js';
import {gateBadgeCount} from '../game/gate-notes.js';
import {annexOpen,romanticPartners} from '../game/annex.js';
import {worldTime,worldWeather} from '../game/world-clock.js';
export {resetAnnexPetPreview} from './yard-annex.js';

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

const span = minutes => formatDuration(minutes);

// stage 0~3은 자라는 단계, 'item'은 거둔 모습(씨앗 주머니에 쓴다).
function cropSprite(crop,stage,className='') {
  const size=className.includes('is-big') ? 64 : 32;
  const art=CROP_ART[crop.row] ?? 0;
  const frame=stage==='item' ? 6 : STAGE_FRAME[Math.max(0,Math.min(3,stage))];
  const col=(art%2)*7+frame, row=Math.floor(art/2);
  return `<span class="yard-crop${className ? ' '+className : ''}" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url('${ART}crops.png');background-size:${size*14}px ${size*8}px;background-position:${-col*size}px ${-row*size}px"></span>`;
}

export const YARD_TABS = Object.freeze(['cats','dogs','garden','ranch','gate']);
export const HOUSE_TABS = Object.freeze(['kitchen','wardrobe','lab']);

// 상단 메뉴 배지: 뒤뜰(텃밭·목장·평상)에서 마무리할 일 수.
export function yardNavBadge(state) {
  const ready=yardOpen(state) ? gardenReadyCount(state)+ranchReadyCount(state)+gateBadgeCount(state) : 0;
  // 의뢰·보급 버튼과 같은 네모 두 자리 배지.
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:count" data-game-value="${ready}" data-game-pad="2" data-d3-track="yard" data-d3-kind="roll" data-d3-value="${ready}" aria-label="뒤뜰에서 마무리할 일 ${ready}개"><span data-number-visual>${String(ready).padStart(2,'0')}</span></span>` : '';
}

// 상단 메뉴 배지: 안채(주방·연구실)에서 마무리할 일 수.
export function houseNavBadge(state) {
  const open=yardOpen(state);
  const ready=labReadyCount(state)+(open ? kitchenReadyCount(state)+wardrobeReadyCount(state) : 0);
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="house:count" data-game-value="${ready}" data-game-pad="2" data-d3-track="house" data-d3-kind="roll" data-d3-value="${ready}" aria-label="안채에서 마무리할 일 ${ready}개"><span data-number-visual>${String(ready).padStart(2,'0')}</span></span>` : '';
}

const chip = (text,tone='')=>dsStatusChip(text,tone);
const tabBadge = (text,tone='')=>`<span class="ds-badge ds-badge--count yard-chip" data-tone="${tone === 'point' ? 'accent' : (tone || 'neutral')}">${h(text)}</span>`;

function tabs(state,tab) {
  const ready=gardenReadyCount(state), ranchReady=ranchReadyCount(state), rOpen=ranchOpen(state);
  const rows=catRoster(state);
  const owned=species=>rows.filter(row=>row.owned && row.species===species).length;
  const ranchChip=!rOpen ? tabBadge('잠김') : ranchReady ? tabBadge('할 일 '+ranchReady,'point') : '';
  const gBadge=gateBadgeCount(state);
  const gateChip=gBadge ? tabBadge(String(gBadge),'point') : '';
  const item=(id,label,badge,extra='')=>`<button type="button" id="yard-tab-${id}" aria-controls="yard-room-panel" class="yard-tab" role="tab" tabindex="${tab===id ? 0 : -1}" data-act="yard-tab" data-id="${id}" aria-selected="${tab===id}"${extra}><span class="ds-tab__label">${label}</span>${badge}</button>`;
  return `<div class="yard-tabs" data-ds-tabs="panel" data-layout="scrollable" role="tablist" aria-label="뒤뜰">
    ${item('cats','고양이 방',tabBadge(String(owned('cat'))))}
    ${item('dogs','강아지 방',tabBadge(String(owned('dog'))))}
    ${item('garden','텃밭',ready ? tabBadge(String(ready),'point') : '',ready ? ' title="거둘 칸 '+ready+'개"' : '')}
    ${item('ranch','목장',ranchChip,rOpen ? '' : ` title="${RANCH_OPEN_FLOOR}층을 공략하면 열린다"`)}
    ${item('gate','평상',gateChip,gBadge ? ` title="새 쪽지·손님 ${gBadge}"` : '')}
  </div>`;
}

// 탭 접근성 계약(v2.4): 위쪽 탭이 고르는 방 본문(.yard-room)의 맨 바깥 요소를 tabpanel로 표시한다.
// 감싸는 요소를 새로 넣지 않으므로 .yard-window > … 배치 규칙은 그대로다.
function asTabPanel(html,panelId,tabId) {
  return String(html).replace(/^(\s*<(?:div|section))\b/u,`$1 role="tabpanel" id="${panelId}" aria-labelledby="${tabId}"`);
}

function houseTabs(state,tab) {
  const labReady=labReadyCount(state), labBusy=labBenches(state).filter(row=>row.project && !row.done).length;
  const labChip=labReady ? tabBadge('완료 '+labReady,'point') : labBusy ? tabBadge('연구 '+labBusy+'/3') : '';
  const kReady=kitchenReadyCount(state);
  const kitchenChip=kReady ? tabBadge('완료 '+kReady,'point') : '';
  const sewJob=sewingJob(state);
  const wardrobeChip=sewJob ? (sewJob.done ? tabBadge('재봉 완료','point') : tabBadge('재봉 중')) : '';
  const item=(id,label,badge)=>`<button type="button" id="house-tab-${id}" aria-controls="house-room-panel" class="yard-tab" role="tab" tabindex="${tab===id ? 0 : -1}" data-act="house-tab" data-id="${id}" aria-selected="${tab===id}"><span class="ds-tab__label">${label}</span>${badge}</button>`;
  return `<div class="yard-tabs" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="안채">
    ${item('kitchen','주방',kitchenChip)}
    ${item('wardrobe','의상실',wardrobeChip)}
    ${item('lab','연구실',labChip)}
  </div>`;
}

// ---------------------------------------------------------------- 텃밭
function bedMarkup(plot,selected) {
  const [x,y]=BEDS[plot.index] || BEDS[0];
  const crops=plot.empty ? '' : [0,1,2].map(n=>`<span class="yard-bed-plant" style="left:${n*32}px">${cropSprite(plot.crop,plot.stage)}</span>`).join('');
  const label=plot.empty ? '빈 칸' : plot.crop.name+(plot.ready ? ' · 다 자람' : ' · '+Math.round(plot.progress*100)+'%');
  const flag=plot.empty ? '' : plot.ready
    ? `<span class="yard-bed-flag" data-kind="${plot.inSeason ? 'season' : 'ready'}">${plot.inSeason ? '제철' : '수확'}</span>`
    : plot.compost ? '<span class="yard-bed-flag" data-kind="season">퇴비</span>'
      : plot.wateredToday ? `<span class="yard-bed-flag" data-kind="wet">${plot.autoWatered ? '자동 물' : '물 줌'}</span>` : '';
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

// 오른쪽 위 양피지 카드 (DS v2.2 통합 4-Zone): 고른 밭 칸 + 거두기 · 물 주기 + 밭 전체 일괄 작업.
function plotDetail(state,plot,block,{waterable=0,ready=0}={}) {
  if (!plot) return '';
  const off=block ? ` disabled title="${h(block)}"` : '';
  const lead=catDuties(state).lead;
  const waterGain=span(WATER_MINUTES+(lead ? LEAD_WATER_MINUTES : 0));
  const bulk=`<div class="yard-entity-aux yard-plot-bulk" role="group" aria-label="밭 전체">
      <div class="ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="yard-water-all"${off || (waterable ? '' : ' disabled title="물을 줄 칸이 없어."')}><span>모두 물 주기</span><span class="ds-badge ds-badge--count" data-tone="neutral">${waterable}칸</span></button>
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn${ready ? ' is-ripe' : ''}" data-act="yard-harvest-all"${off || (ready ? '' : ' disabled title="거둘 칸이 없어."')}><span>모두 거두기</span><span class="ds-badge ds-badge--count" data-tone="${ready ? 'accent' : 'neutral'}">${ready}칸</span></button>
      </div>
    </div>`;
  if (plot.empty) {
    return `<section class="ds-card yard-entity-card yard-hero yard-plot is-empty" data-surface="parchment" aria-label="${plot.index+1}번 칸">
      <div class="yard-entity-top">
        <div class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb is-soil"><span class="yard-plot-plus" aria-hidden="true">${dsIcon('plus', {size: 'lg'})}</span></div>
        <div class="yard-entity-id">
          <div class="yard-entity-nameline">
            <span class="yard-entity-nameset"><strong>빈 칸</strong><span class="yard-entity-tag">${plot.index+1}번 칸</span></span>
            <span class="yard-entity-state">비어 있음</span>
          </div>
          <p class="yard-entity-sub">아래 씨앗 주머니에서 씨앗을 누르면 바로 심는다. 물을 주면 하루 한 번 ${h(waterGain)} 앞당겨진다.</p>
        </div>
      </div>
      ${bulk}
    </section>`;
  }
  const crop=plot.crop;
  const pct=Math.round(plot.progress*100);
  const statusBadge=plot.ready && plot.inSeason
    ? '<span class="ds-badge ds-badge--status" data-tone="accent">제철 수확</span>'
    : plot.ready
      ? '<span class="ds-badge ds-badge--status" data-tone="success">수확 가능</span>'
      : plot.wateredToday
        ? '<span class="ds-badge ds-badge--status" data-tone="info">오늘 물 줌</span>'
        : '';
  const metricLabel=plot.ready
    ? (plot.inSeason ? `성장 · <b>제철 ${h(span(plot.seasonLeft))} 남음</b>` : '성장 · <b>다 자람 (시들지 않음)</b>')
    : `성장 · <b>${h(span(plot.left))} 남음</b>`;
  const compostBtn=(()=>{
    if (!hasYardUpgrade(state,'garden-compost') || plot.ready) return '';
    const richCount=state.items?.[COMPOST_SPEC[2].id] || 0;
    const manureCount=state.items?.[COMPOST_SPEC[1].id] || 0;
    const have=richCount+manureCount;
    if (plot.compost) return '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" disabled title="이미 발효 퇴비가 투입돼 수확 +1이 예약되어 있어."><span>퇴비 투입됨 (+1)</span></button>';
    const label=richCount>0 ? `고급 퇴비 (${richCount})` : `말 거름 (${manureCount})`;
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="yard-compost" data-id="${plot.index}"${off || (have>0 ? '' : ' disabled title="가방에 말 거름이나 고급 발효 퇴비가 없어."')}><span>${h(label)}</span></button>`;
  })();
  const waterBtn=`<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cat-btn" data-act="yard-water" data-id="${plot.index}"${off || (plot.canWater ? '' : ` disabled title="${plot.ready ? '다 자랐어.' : plot.autoWatered ? '돌우물 물길로 자동 물주기 중이야.' : '오늘은 이미 물을 줬어.'}"`)}><span>${plot.autoWatered ? '자동 물 줌' : '물 주기'+(plot.canWater ? ' · −'+h(waterGain) : '')}</span></button>`;
  const harvestBtn=`<button type="button" class="ds-btn ds-btn--primary ds-btn--sm cat-btn is-primary" data-act="yard-harvest" data-id="${plot.index}"${off || (plot.ready ? '' : ' disabled title="아직 자라는 중이야."')}><span>거두기</span></button>`;
  return `<section class="ds-card yard-entity-card yard-hero yard-plot" data-surface="parchment" aria-label="${plot.index+1}번 칸">
    <div class="yard-entity-top">
      <div class="ds-thumb ds-thumb--lg ds-thumb--pixel yard-entity-thumb is-soil">${cropSprite(crop,plot.stage,'is-big')}</div>
      <div class="yard-entity-id">
        <div class="yard-entity-nameline">
          <span class="yard-entity-nameset"><strong>${h(crop.name)}</strong><span class="yard-entity-tag">${plot.index+1}번 칸</span>${statusBadge}</span>
          <span class="yard-entity-state">${plot.ready ? '성장 완료' : '재배 중'}</span>
        </div>
        <p class="yard-entity-sub">${h(crop.origin)} · ${h(crop.use)}</p>
        <div class="ds-metric yard-entity-metric" data-tone="accent" style="--ds-metric-pct:${pct}%">
          <div class="ds-metric__head"><span class="ds-metric__label">${metricLabel}</span><span class="ds-metric__value">${pct}%</span></div>
          <div class="ds-metric__track" role="progressbar" aria-label="작물 성장도" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span class="ds-metric__fill"></span></div>
        </div>
      </div>
    </div>
    <dl class="yard-entity-facts">
      <dt>제철 보상</dt><dd><b>${h(crop.kind==='food' ? crop.ripeName : crop.name+' +1')}</b> <span>${plot.ready && !plot.inSeason ? '· 제철 경과(기본 수확)' : '· 씨앗 반환 (50%로 +1)'}</span></dd>
      <dt>물 주기</dt><dd><b>${plot.autoWatered ? '자동 물길 적용' : plot.wateredToday ? '오늘 물 줌' : '가능'}</b> <span>· 물 주기 −${h(waterGain)}</span></dd>
      ${hasYardUpgrade(state,'garden-compost') && !plot.ready ? `<dt>퇴비</dt><dd><b>${plot.compost ? '투입됨 (수확 +1)' : '미투입'}</b></dd>` : ''}
    </dl>
    <div class="yard-entity-acts">
      <div class="ds-btn-group yard-plot-acts" data-layout="hug">${compostBtn}${waterBtn}${harvestBtn}</div>
    </div>
    ${bulk}
  </section>`;
}

function plotBar(plots,pick) {
  return `<div class="yard-plotbar" role="listbox" aria-label="밭 칸">${plots.map(plot=>{
    const tone=plot.empty ? 'empty' : plot.ready ? 'ready' : plot.wateredToday ? 'wet' : 'grow';
    const note=plot.empty ? '씨앗 심기' : plot.ready ? (plot.inSeason ? '제철 · '+span(plot.seasonLeft) : '다 자람') : (plot.wateredToday ? '물 줌 · ' : '')+Math.round(plot.progress*100)+'%';
    return `<button type="button" role="option" data-act="yard-plot" data-id="${plot.index}" data-tone="${tone}" aria-selected="${plot.index===pick}">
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
    : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="pot">씨앗이 없다 · 탑의 층 첫 공략과 채집에서 줍는다.</p>';
  return {count:bag.length,html:`<p class="ds-hint">${h(hint)}</p>${list}`};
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
  return {filled,html:`<p class="ds-hint">성향마다 정이 가장 높은 방 동물이 맡는다</p><ul class="yard-helpers">${cells}</ul>`};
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
  const seeds=seedPanel(state,plots,plots[pick],block), helpers=helperPanel(state), upgs=yardUpgradeCards(state,'garden');
  const apiary=apiaryStatus(state);
  const subKey=sub==='helpers' ? 'helpers' : sub==='upgrades' ? 'upgrades' : 'seeds';
  const wellChip=hasYardUpgrade(state,'garden-well') ? chip('돌우물 자동 물길','sub') : '';
  const glassChip=hasYardUpgrade(state,'garden-greenhouse') ? chip('유리 온실 · 제철 2배','point') : '';
  const apiaryBtn=apiary.owned
    ? `<button type="button" class="ds-btn ${apiary.canHarvest ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} ds-btn--xs cat-btn is-mini" data-act="yard-apiary"${apiary.canHarvest ? '' : ` disabled title="${h(apiary.blockReason)}"`}><span>${apiary.doneToday ? '양봉장 수확 완료' : `양봉장 수확 (꿀×${apiary.honeyQty}·밀랍×1)`}</span></button>`
    : '';
  const fetchBtn=fetch.hidden ? '' : `<span class="yard-status-fetch">${animalIcon(fetch.duty.sheet,{size:16})}<button type="button" class="ds-btn ds-btn--secondary ds-btn--xs cat-btn is-mini" data-act="yard-fetch"${fetch.ok ? '' : ` disabled title="${h(fetch.reason)}"`}><span>${h(josa(fetch.duty.name,'이','가'))} 물어 온 씨앗</span></button></span>`;
  return `<div class="yard-room yard-garden">
    ${dsStatusBar({className:'yard-status',
      start:`${seasonal ? chip('제철 '+seasonal,'point') : ''}${ready-seasonal ? chip('다 자람 '+(ready-seasonal),'point') : ''}${growing.length-ready ? chip('자라는 중 '+(growing.length-ready),'sub') : ''}${plots.length-growing.length ? chip('빈 칸 '+(plots.length-growing.length)) : ''}${wellChip}${glassChip}`,
      end:apiaryBtn || fetchBtn ? `<div class="ds-btn-group" data-layout="hug">${apiaryBtn}${fetchBtn}</div>` : ''})}
    <div class="yard-pane is-pet-layout is-garden-layout" data-ds-split="stage-aside">
      ${block ? `<p class="ds-alert yard-notice" data-tone="accent" data-kind="blocked" role="status">${h(block)}</p>` : ''}
      <div class="yard-pet-left" data-ds-split-part="main">
        <section class="cat-nest yard-field yard-garden-scene" data-diorama-grade="${dioramaGrade(state)}" aria-label="텃밭">
          <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}garden.png')">
            ${plots.map(plot=>bedMarkup(plot,pick)).join('')}${Array.from({length:Math.max(0,YARD_MAX_PLOTS-plots.length)},(_,i)=>lockedBedMarkup(plots.length+i)).join('')}
            ${dutyCats(state)}
            <span class="cat-nest-note" aria-hidden="true">밭 ${growing.length}/${plots.length}칸 · 칸을 눌러 선택</span>
          </div></div>
        </section>
        <section class="yard-block yard-plots" aria-label="밭 칸 현황">
          <div class="ds-section-head"><h3 class="ds-section-head__title">밭 칸 현황</h3>${chip(plots.length+'칸')}<span class="ds-section-head__meta">· ${(()=>{const nxt=yardNextExpand(state);return nxt ? `Lv.${nxt.level}에 ${nxt.plots}칸 확장` : '최대 확장';})()}</span></div>
          ${plotBar(plots,pick)}
        </section>
        ${log.length ? `<details class="ds-disclosure yard-block yard-log"><summary><b>뒤뜰 일지</b> <span>· ${h(log[0])}</span></summary><ul>${log.map(line=>`<li>${h(line)}</li>`).join('')}</ul></details>` : ''}
        <p class="yard-foot">${tendingRemotely(state) ? '탑 밖이라 뒤뜰 관리인에게 맡긴다' : (state.place === 'tower0' ? '0층 뒤뜰에서 직접 돌본다' : '내 집 뒤뜰에서 직접 돌본다')} · 턴과 시간은 들지 않는다</p>
      </div>
      <div class="yard-pet-right" data-ds-split-part="aside">
        ${plotDetail(state,plots[pick],block,{waterable,ready})}
        <section class="yard-pet-subpanel yard-garden-sub" aria-label="씨앗 주머니와 텃밭 도우미와 증축">
          <div class="yard-pet-subtabs is-three" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="텃밭 보조 정보">
            <button type="button" id="garden-subtab-seeds" aria-controls="garden-subpanel-seeds" class="yard-pet-subtab" role="tab" tabindex="${subKey==='seeds' ? 0 : -1}" data-act="yard-sub" data-id="seeds" aria-selected="${subKey==='seeds'}"><span class="ds-tab__label">씨앗 주머니</span><span class="ds-badge ds-badge--count" data-tone="${subKey==='seeds' ? 'accent' : 'neutral'}">${seeds.count}</span></button>
            <button type="button" id="garden-subtab-helpers" aria-controls="garden-subpanel-helpers" class="yard-pet-subtab" role="tab" tabindex="${subKey==='helpers' ? 0 : -1}" data-act="yard-sub" data-id="helpers" aria-selected="${subKey==='helpers'}"><span class="ds-tab__label">텃밭 도우미</span><span class="ds-badge ds-badge--count" data-tone="${subKey==='helpers' ? 'accent' : 'neutral'}">${helpers.filled}/${GARDEN_HELPERS.length}</span></button>
            <button type="button" id="garden-subtab-upgrades" aria-controls="garden-subpanel-upgrades" class="yard-pet-subtab" role="tab" tabindex="${subKey==='upgrades' ? 0 : -1}" data-act="yard-sub" data-id="upgrades" aria-selected="${subKey==='upgrades'}"><span class="ds-tab__label">증축</span><span class="ds-badge ds-badge--count" data-tone="${subKey==='upgrades' ? 'accent' : 'neutral'}">${upgs.ownedCount}/${upgs.totalCount}</span></button>
          </div>
          <div class="yard-pet-subbody" role="tabpanel" id="garden-subpanel-seeds" aria-labelledby="garden-subtab-seeds"${subKey==='seeds' ? '' : ' hidden'}>${seeds.html}</div>
          <div class="yard-pet-subbody" role="tabpanel" id="garden-subpanel-helpers" aria-labelledby="garden-subtab-helpers"${subKey==='helpers' ? '' : ' hidden'}>${helpers.html}</div>
          <div class="yard-pet-subbody" role="tabpanel" id="garden-subpanel-upgrades" aria-labelledby="garden-subtab-upgrades"${subKey==='upgrades' ? '' : ' hidden'}><p class="ds-hint">뒤뜰 수익을 텃밭 편의 설비에 재투자한다</p>${upgs.html}</div>
        </section>
      </div>
    </div>
  </div>`;
}

// 텃밭 · 연구실 · 목장 · 주방 · 의상실이 이미 열려 있으면 장면(.cat-nest)은 그대로 두고 바뀐 곳만 갈아 끼운다.
// 칸 · 구역 · 가축이나 서브 탭을 고를 때 지도가 깜빡이지 않고, 누른 단추의 초점과 창 스크롤도 그대로 남는다.
// 목장은 같은 시설의 모션을 유지하고, 시설 이동 때는 배경과 가축을 함께 바꾼다(syncRanchStage).
export function patchYardSurface(surface,html) {
  if (!surface || typeof document==='undefined') return false;
  if (surface.querySelector('.gate-stage')) return patchPorchSurface(surface,html);
  const room=['.yard-garden','.yard-lab','.yard-ranch','.yard-kitchen','.yard-wardrobe'].find(sel=>surface.querySelector(sel+' .yard-pet-left>.cat-nest'));
  if (!room) return false;
  const tpl=document.createElement('template');
  tpl.innerHTML=html;
  const pick=root=>({
    el:root.querySelector(room),
    pane:root.querySelector(room+'>.yard-pane'),
    left:root.querySelector(room+' .yard-pet-left'),
    nest:root.querySelector(room+' .yard-pet-left>.cat-nest'),
    stage:root.querySelector(room+' .yard-pet-left>.cat-nest .cat-nest-stage'),
    right:root.querySelector(room+' .yard-pet-right'),
  });
  const cur=pick(surface), next=pick(tpl.content);
  if (!cur.el || !next.el || !cur.stage || !cur.right || !next.stage || !next.right) return false;
  if (Boolean(cur.pane.querySelector(':scope>.yard-notice'))!==Boolean(next.pane.querySelector(':scope>.yard-notice'))) return false;
  const active=document.activeElement;
  const focusKey=active && surface.contains(active)
    ? (active.dataset?.act
      ? `[data-act="${active.dataset.act}"]`+(active.dataset.id!==undefined ? `[data-id="${CSS.escape(active.dataset.id)}"]` : '')
        +(active.dataset.count!==undefined ? `[data-count="${CSS.escape(active.dataset.count)}"]` : '')
        +(active.dataset.seed ? `[data-seed="${CSS.escape(active.dataset.seed)}"]` : '')+(active.dataset.kind ? `[data-kind="${CSS.escape(active.dataset.kind)}"]` : '')
      : active.dataset?.wdCrew!==undefined
        ? `[data-wd-crew="${CSS.escape(active.dataset.wdCrew)}"][data-slot="${CSS.escape(active.dataset.slot || '')}"]`
        : active.dataset?.wdMqName!==undefined
          ? `[data-wd-mq-name="${CSS.escape(active.dataset.wdMqName)}"]`
          : active.dataset?.wdFullName!==undefined
            ? `[data-wd-full-name="${CSS.escape(active.dataset.wdFullName)}"]`
            : '')
    : '';
  const focusInNest=Boolean(focusKey && cur.nest.contains(active));
  const oldList=cur.right.querySelector('.kx-list,.lab-list');
  const listScroll=oldList?.scrollTop || 0;
  for (const attr of [...cur.el.attributes]) {
    if (attr.name.startsWith('data-') && !next.el.hasAttribute(attr.name)) cur.el.removeAttribute(attr.name);
  }
  for (const attr of next.el.attributes) {
    if (attr.name.startsWith('data-')) cur.el.setAttribute(attr.name,attr.value);
  }
  if (next.nest.dataset?.dioramaGrade) cur.nest.dataset.dioramaGrade=next.nest.dataset.dioramaGrade;
  else delete cur.nest.dataset.dioramaGrade;
  if (room==='.yard-ranch') syncRanchStage(cur.stage,next.stage);
  else {
    // 텃밭·주방·연구실·의상실에서 돌아다니는 동거인·말풍선·당번 동물의 움직임을 이어 간다.
    const curKids=[...cur.stage.children], nextKids=[...next.stage.children];
    const curPets=new Map(curKids.filter(el=>el.dataset?.petId).map(el=>[el.dataset.petId,el]));
    for (const el of curKids) {
      if (el.classList?.contains('yard-person') || el.classList?.contains('yard-pet-heart') || el.classList?.contains('wd-say')) continue;
      if (!el.dataset?.petId || !nextKids.some(n=>n.dataset?.petId===el.dataset.petId)) el.remove();
    }
    for (const el of nextKids) {
      const pid=el.dataset?.petId;
      const old=pid ? curPets.get(pid) : null;
      if (old && old.dataset.duty===el.dataset.duty) { old.title=el.title; continue; }
      cur.stage.append(el);
    }
  }
  // 왼쪽 열의 나머지와 오른쪽 열, 탭 바 · 상태 띠.
  for (const kid of [...cur.left.children]) if (kid!==cur.nest) kid.remove();
  cur.left.append(...[...next.left.children].filter(kid=>kid!==next.nest));
  cur.right.replaceWith(next.right);
  const nextList=surface.querySelector(room+' .kx-list,'+room+' .lab-list');
  if (nextList && oldList?.dataset.listKey===nextList.dataset.listKey && listScroll>0) nextList.scrollTop=listScroll;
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

function labView(state,ui) {
  const curious=catDuties(state).curious;
  const scene=`<section class="cat-nest yard-field yard-lab-scene" aria-label="연구실">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}lab.png')">
      ${laboratoryMapZones(state,ui)}
      ${curious ? `<span class="yard-duty-cat" data-pet-id="${h(curious.id)}" data-duty="curious" data-duty-pose="${initialGardenPose(curious.id,'curious')}" data-duty-dir="0" style="left:${LAB_CURIOUS_BASE.x}px;top:${LAB_CURIOUS_BASE.y}px;z-index:${LAB_CURIOUS_BASE.y+30}" title="${h(curious.name+' · '+DUTY_TEXT.curious)}">${catSprite(curious.sheet,{size:32,pose:initialGardenPose(curious.id,'curious'),dir:0})}<span class="cat-nest-name">${h(curious.name)}</span></span>` : ''}
      <span class="cat-nest-note" aria-hidden="true">작업대를 눌러 이동</span>
    </div></div></section>`;
  return laboratoryView(state,ui,scene);
}

// 함께 사는 사람: 동거인 한 사람과, 동거인이 없어도 내 캐릭터가 뒤뜰 맵을 돌아다닐지를 고른다.
// 안채 「우리 방」·의상실 안채/뒤뜰 차림·목장 탈것이 모두 이 동거인을 따른다. 연인을 고르면 연인 방이 된다.
// 신뢰와 무관하게 누구든 고를 수 있다. 뒤뜰용 그림이 등록된 사람만 맵에 보인다(assets/yard/character/characters.json).
function homeBar(state) {
  const home=yardHome(state);
  const lovers=annexOpen(state) ? romanticPartners(state) : [];
  const loverStage=new Map(lovers.map(({name,stage})=>[name,stage]));
  const names=[...lovers.map(row=>row.name),...listPartyNames(state.player?.name).filter(name=>!loverStage.has(name))];
  const list=home.mate && !names.includes(home.mate) ? [home.mate,...names] : names;
  const options=['<option value="">없음</option>',...list.map(name=>`<option value="${h(name)}"${name===home.mate ? ' selected' : ''}>${h(name)}${loverStage.has(name) ? ' · '+h(loverStage.get(name)) : ''}</option>`)].join('');
  const mine=Boolean(state.player?.yardSprite) || wardrobeState(state).on;   // 의상실 차림을 입었으면 통짜 그림이 없어도 나온다
  const missing=mine ? '' : ' 내 캐릭터는 안채 의상실에서 차림을 입거나 통짜 그림을 올려야 보인다.';
  const note=home.mate ? `나와 ${josa(home.mate,'이','가')} 안채 「우리 방」에서 함께 지내고, 안채와 뒤뜰(고양이 방 · 강아지 방 · 목장 · 연구실) 가운데 어딘가를 돌아다닌다. 뒤뜰용 그림이 없는 사람은 보이지 않는다.`+missing
    : home.solo ? '내 캐릭터가 안채와 뒤뜰(고양이 방 · 강아지 방 · 목장 · 연구실) 가운데 어딘가를 돌아다닌다.'+missing
      : '동거인을 정하면 나와 동거인이 안채·뒤뜰 맵에 나타난다. 신뢰와 상관없이 누구든 고를 수 있다.';
  return `<div class="yard-home" role="group" aria-label="함께 사는 사람" data-ds-window-part="footer">
    <label class="yard-home-field"><span>동거인</span><select class="ds-select ds-select--sm" data-yard-mate aria-label="동거인">${options}</select></label>
    <label class="yard-home-check"><input type="checkbox" class="ds-checkbox-native ds-checkbox--sm" data-yard-solo${home.solo ? ' checked' : ''}><span>동거인이 없어도 돌아다니기</span></label>
    <small class="yard-home-note">${h(note)}</small>
  </div>`;
}

export function houseWindowView(state,{tab='kitchen',laboratory={},kitchen={},wardrobe={}}={}) {
  if (!catNestState(state).open) return `<div class="yard-window is-house-window" data-ds-window>${labView(state,laboratory)}</div>`;
  const effectiveTab=HOUSE_TABS.includes(tab) ? tab : 'kitchen';
  const body=effectiveTab==='lab' ? labView(state,laboratory) : effectiveTab==='wardrobe' ? wardrobeView(state,wardrobe) : kitchenView(state,kitchen);
  return `<div class="yard-window is-house-window" data-ds-window>${houseTabs(state,effectiveTab)}${asTabPanel(body,'house-room-panel','house-tab-'+effectiveTab)}${homeBar(state)}</div>`;
}

export function backyardWindowView(state,{tab='cats',selected=null,list='owned',plot=0,zone=null,more=null,ranchMore=null,catSub='family',gardenSub='seeds',laboratory={},ranchSub='crew',ranchCodex='chicken',ranchPicked=[],ranchFacility='coop',ranchSelected=null,kitchen={},gate={}}={}) {
  if (HOUSE_TABS.includes(tab)) return houseWindowView(state,{tab,laboratory,kitchen});
  if (!catNestState(state).open) return catWindowView(state,{selected,tab:list});
  const effectiveTab=YARD_TABS.includes(tab) ? tab : 'cats';
  const body=effectiveTab==='garden' ? gardenView(state,plot,gardenSub)
    : effectiveTab==='ranch' ? ranchView(state,{sub:ranchSub,codexSpecies:ranchCodex,pickedPets:ranchPicked,facility:ranchFacility,selected:ranchSelected,more:ranchMore})
      : effectiveTab==='gate' ? gateView(state,gate)
        : catWindowView(state,{selected,tab:list,species:effectiveTab==='dogs' ? 'dog' : 'cat',more,sub:catSub});
  return `<div class="yard-window" data-ds-window>${tabs(state,effectiveTab)}${asTabPanel(body,'yard-room-panel','yard-tab-'+effectiveTab)}${homeBar(state)}</div>`;
}
