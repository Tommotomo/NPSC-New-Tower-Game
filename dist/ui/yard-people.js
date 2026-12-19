// 뒤뜰 맵(고양이 방 · 강아지 방 · 목장 · 연구실)을 돌아다니는 사람 캐릭터.
// 누가 나오는지는 뒤뜰 창의 「함께 사는 사람」 설정(tower.yard.home)이 정한다:
// 동거인을 정했거나 「혼자서도 돌아다니기」를 켰으면 내 캐릭터가, 동거인의 뒤뜰용 그림이 등록돼 있으면 동거인도 나온다.
// 내 캐릭터 그림은 의상실 차림(구운 시트)이거나 의상실 보관함에서 고른 통짜 그림(player.yardSprite) 한 장이고, NPC 그림은 assets/yard/character/characters.json에 등록한다.
// 칸 배치와 재생 시간도 characters.json 한 곳에서 읽는다. 시트 규격은 둘이고(layouts) 그림 크기로 고른다:
// 새 16x32 통합 시트 dir5(192×720, 48px 칸 4×15)와 예전 시트 dir3(384×448, 64px 칸 6×7).
import {NEST_ROOMS,planNestPath,setAnimalPose} from './cats.js';
import {ranchSceneOf} from './ranch.js';
import {tickAnnexDog} from './yard-annex.js';
import {yardSheetOf} from './yard-sheets.js';
import {canCouple,castEntries,endCouple,LAB_FLOOR,layoutForSize,newPerson,planLabPath,relocate,spriteCell,startCouple,stepCouple,stepPerson} from './yard-people-core.js';

const BASE = new URL('../assets/yard/character/',import.meta.url).href;
const CAST_EVERY_MS = 400;
const loops = new WeakMap();

// 맵마다 사람이 주로 서 있는 자리(발끝, 552×336 표시 좌표). 사용자가 맵 위에 직접 찍어 준 자리다(12월 8일).
// 구역 당번 멍냥이처럼 한 자리 근처를 서성이다가 가끔 다른 자리로 옮긴다.
// 목장의 둘째 채(coop2 · barn2)는 첫째 채 그림을 좌우로 뒤집은 것이라 자리도 뒤집어 쓴다.
const STAGE_W = 552;
export const YARD_ANCHORS = Object.freeze({
  cat:[[294,108],[425,105],[38,216],[239,283]],             // 큰방 화분 옆 · 쪽방 창 아래 · 큰방 왼쪽 벽 · 큰방 러그 아래
  dog:[[259,123],[452,154],[298,225],[68,311]],             // 큰방 책상 옆 · 큰방 오른쪽 · 러그 위 탁자 앞 · 쪽방 아래
  'ranch:coop':[[43,104],[154,121],[498,106],[197,319]],    // 울타리 왼쪽 끝 · 울타리 아래 · 물통 옆 · 연못 아래
  'ranch:barn':[[183,102],[508,155],[60,228],[317,320]],    // 외양간 왼쪽 앞 · 물통 오른쪽 · 왼쪽 풀밭 · 아래 울타리 틈
  'ranch:stable':[[147,77],[199,120],[293,110],[308,314]],  // 표지판 위 · 울타리 왼쪽 끝 · 마구간 앞 문 옆 · 아래 울타리 틈
  lab:[[276,132],[86,206],[464,206],[276,302]],             // 벽난로·칠판 앞 러그 · 왼쪽 진열장 통로 · 오른쪽 선반 통로 · 아래 현관 매트 앞
  wardrobe:[[40,128],[158,126],[305,124],[377,124],[341,152],[292,228],[180,302],[400,302],[60,214],[492,184],[276,306]], // 거울 앞 · 칸막이 앞 · 마네킹 앞 둘 · 깔개 아래 · 가운데 통로 · 재봉 탁자 아래 · 수선 탁자 아래 · 원단 선반 앞 · 갑옷 선반 앞 · 현관 매트
  annex:[[157,146],[72,146],[342,150],[476,142],[494,280],[150,282],[284,288]], // 벽난로 앞 · 창가 창빛 · 협탁 앞 · 문 앞 · 멍냥이 방석 아래 · 식탁 아래 · 현관 매트 위(12월 18일 새 맵)
});
// 별채(552×336, 12월 18일 새 맵) 발끝이 들어가지 못하는 가구 자리와 돌아가는 길목.
// 바닥은 x 40~516 · y 136~314이고 왼쪽 아래 화분 자리는 뺀다. 벽난로 · 궤짝 · 협탁은 바닥선(y 136) 위라 따로 막지 않는다.
const ANNEX_FLOOR = Object.freeze({x0:40,x1:516,y0:136,y1:314});
const ANNEX_PLANTS = Object.freeze([0,252,104,336]); // 화분 셋
const ANNEX_BLOCKS = Object.freeze([
  [48,160,228,244],   // 식탁 · 스툴 둘
  [356,100,442,170],  // 침대
  [332,184,474,258],  // 소파 옆 탁자 · 소파
  [470,222,518,256],  // 멍냥이 방석
]);
// 벽난로 앞(식탁 위쪽 띠)과 침대 오른쪽(문 앞)은 각각 좁은 틈으로만 이어진다.
// 길목 넷: 장작 앞 · 통로 위 · 통로 아래 · 침대 발치 오른쪽(침대와 소파 사이 틈 y 170~184).
const ANNEX_HUBS = Object.freeze({upLeft:{x:240,y:150}, top:{x:300,y:178}, mid:{x:300,y:276}, right:{x:476,y:178}});
const ANNEX_ROUTES = (()=>{
  const hubs=Object.values(ANNEX_HUBS), out=[];
  const grow=route=>{ if (route.length) out.push(route); if (route.length<hubs.length) for (const h of hubs) if (!route.includes(h)) grow([...route,h]); };
  grow([]);
  return Object.freeze(out);
})();
// 안채 의상실(552×336, 12월 18일 새 맵). 바닥은 x 8~512 · y 110~322, 가구는 막힌 네모.
// 두 탁자 사이 가운데 통로(폭 60)와 탁자 아래 · 양옆 길목을 거쳐 돈다. 탁자 뒤(위쪽)에는 서지 않는다.
const WARDROBE_FLOOR = Object.freeze({x0:8,x1:512,y0:110,y1:322});
const WARDROBE_BLOCKS = Object.freeze([
  [8,140,44,280],     // 원단 선반
  [8,282,82,326],     // 털실 바구니
  [88,168,262,282],   // 재봉 탁자와 스툴
  [322,170,464,282],  // 수선 탁자와 스툴
  [510,64,546,286],   // 갑옷 선반
  [462,284,546,326],  // 궤짝과 통
]);
const WARDROBE_HUBS = Object.freeze([{x:292,y:150},{x:292,y:228},{x:292,y:302},{x:66,y:150},{x:488,y:150},{x:488,y:232},{x:176,y:302},{x:404,y:302}]);
// 의상실 가구 앞 손질 자리: 서는 곳(stand) · 바라볼 곳(look) · 그때 하는 말(사람 위 말풍선).
export const WARDROBE_SPOTS = Object.freeze([
  {kind:'mirror',stand:{x:40,y:128},look:{x:35,y:90}},
  {kind:'mannequin',stand:{x:305,y:124},look:{x:305,y:80}},
  {kind:'mannequin',stand:{x:377,y:124},look:{x:377,y:80}},
  {kind:'sewing',stand:{x:176,y:296},look:{x:176,y:240}},
  {kind:'repair',stand:{x:404,y:296},look:{x:404,y:240}},
  {kind:'fabric',stand:{x:60,y:214},look:{x:24,y:214}},
  {kind:'armor',stand:{x:492,y:184},look:{x:528,y:184}},
]);
export const WARDROBE_LINES = Object.freeze({
  mirror:['옷깃이 좀 삐뚤었네.','이 차림, 괜찮아 보여?','뒤도 한번 봐야지.'],
  mannequin:['끈을 한 칸 더 조여 둘까.','이 묶음이면 탑 위에서도 든든하겠어.','손잡이 가죽을 다시 감아 둬야겠다.'],
  sewing:['안감을 한 겹 더 대야겠어.','바늘땀이 고르게 나왔네.','실이 모자라려나.'],
  repair:['이 버클은 손 좀 봐야겠어.','장갑 실밥이 터졌네.'],
  fabric:['이 옷감 색, 마음에 든다.','양모가 꽤 쌓였네.'],
  armor:['투구에 녹이 슬지 않게 닦아 둬야지.','장화 밑창이 닳았나 보네.'],
});
const SPOT_REACH = 240;
function wardrobeSeeker() {
  return person=>{
    if (Math.random()<0.5) return null;   // 쉬는 틈의 30% × 절반 = 대략 15%만 가구로 간다
    const from={x:person.x,y:person.y};
    const near=WARDROBE_SPOTS.filter(spot=>Math.hypot(spot.stand.x-from.x,spot.stand.y-from.y)<=SPOT_REACH);
    if (!near.length) return null;
    const spot=near[Math.floor(Math.random()*near.length)];
    const lines=WARDROBE_LINES[spot.kind];
    return {stand:spot.stand,look:spot.look,spot:spot.kind,line:lines[Math.floor(Math.random()*lines.length)]};
  };
}
// 사람 머리 위에 잠깐 뜨는 말풍선(의상실 손질 대사).
const SAY_MS = 2800;
function popSay(doc,stage,text,name,person) {
  const el=doc.createElement('span');
  el.className='gate-bubble wd-say';
  el.setAttribute('aria-hidden','true');
  el.textContent=text;
  el.style.left=Math.max(76,Math.min(476,Math.round(person.x)))+'px';
  el.style.top=bubbleTop(name,person)+'px';
  stage.append(el);
  setTimeout(()=>el.remove(),SAY_MS);
}
const WARDROBE_ROUTES = (()=>{
  const out=[];
  const grow=route=>{ if (route.length) out.push(route); if (route.length<3) for (const h of WARDROBE_HUBS) if (!route.includes(h)) grow([...route,h]); };
  grow([]);
  return Object.freeze(out);
})();
// 멍냥이 방에서 서성일 수 있는 바닥(방마다 [x0,x1], 공통 [y0,y1]). 칸막이 벽을 넘지 않는다.
const NEST_FLOORS = Object.freeze({
  cat:{rooms:[[20,342],[370,532]],y:[86,314]},
  dog:{rooms:[[20,184],[208,532]],y:[86,314]},
});
// 목장에서 곧장 가로지르면 안 되는 곳과 돌아가는 길목. 선분이 막힌 곳을 지나면 길목을 거쳐 간다.
const RANCH_DETOURS = Object.freeze({
  coop:{blocks:[[30,152,206,252],[60,252,178,300]],hub:[232,140]},                         // 연못
  stable:{blocks:[[20,124,212,150],[330,124,552,150],[20,296,212,320],[330,296,552,320]],hub:[272,132]}, // 마장 울타리(위 · 아래 문 틈은 x 212~330)
});
const WANDER = Object.freeze({nest:[24,8],ranch:[20,8]});
const mirrorX = x=>STAGE_W-x;
const anchorsOf=key=>{
  const base=YARD_ANCHORS[key.replace(/2$/u,'')];
  return (key.endsWith('2') ? base.map(([x,y])=>[mirrorX(x),y]) : base).map(([x,y])=>({x,y}));
};
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
// 선분이 직사각형을 지나는지(Liang–Barsky).
function crosses(a,b,[x0,y0,x1,y1]) {
  let t0=0, t1=1;
  const dx=b.x-a.x, dy=b.y-a.y;
  for (const [p,q] of [[-dx,a.x-x0],[dx,x1-a.x],[-dy,a.y-y0],[dy,y1-a.y]]) {
    if (p===0) { if (q<0) return false; continue; }
    const r=q/p;
    if (p<0) { if (r>t1) return false; if (r>t0) t0=r; }
    else { if (r<t0) return false; if (r<t1) t1=r; }
  }
  return t0<t1;
}

// 지금 보이는 장면이 어느 곳인지와, 그 장면에서 서 있을 자리와 걷는 길.
export function stageGeo(stage) {
  if (stage.classList.contains('ranch-pasture-stage')) {
    const facility=ranchSceneOf(stage.dataset.ranchFacility) ? stage.dataset.ranchFacility : 'coop';
    const key='ranch:'+facility, mirror=facility.endsWith('2');
    const detour=RANCH_DETOURS[facility.replace(/2$/u,'')];
    const blocks=detour ? detour.blocks.map(([x0,y0,x1,y1])=>mirror ? [mirrorX(x1),y0,mirrorX(x0),y1] : [x0,y0,x1,y1]) : [];
    const hub=detour ? {x:mirror ? mirrorX(detour.hub[0]) : detour.hub[0],y:detour.hub[1]} : null;
    const [wx,wy]=WANDER.ranch;
    return {place:'ranch',key,depth:y=>y+4,anchors:anchorsOf(key),
      inside:pt=>pt.x>=24 && pt.x<=528 && pt.y>=70 && pt.y<=322 && !blocks.some(([x0,y0,x1,y1])=>pt.x>=x0 && pt.x<=x1 && pt.y>=y0 && pt.y<=y1),
      near:(a,rand)=>({x:clamp(a.x+(rand()*2-1)*wx,24,528),y:clamp(a.y+(rand()*2-1)*wy,70,322)}),
      path:(from,to)=>hub && blocks.some(block=>crosses(from,to,block)) ? [hub,to] : [to]};
  }
  if (stage.closest('.wd-scene')) {
    const {x0,x1,y0,y1}=WARDROBE_FLOOR;
    const within=(pt,[bx0,by0,bx1,by1])=>pt.x>=bx0 && pt.x<=bx1 && pt.y>=by0 && pt.y<=by1;
    const inside=pt=>pt.x>=x0 && pt.x<=x1 && pt.y>=y0 && pt.y<=y1 && !WARDROBE_BLOCKS.some(b=>within(pt,b));
    const clear=(from,pts)=>pts.every((p,i)=>!WARDROBE_BLOCKS.some(b=>crosses(i ? pts[i-1] : from,p,b)));
    const length=(from,pts)=>pts.reduce((sum,p,i)=>{ const q=i ? pts[i-1] : from; return sum+Math.hypot(p.x-q.x,p.y-q.y); },0);
    const [wx,wy]=WANDER.nest;
    return {place:'wardrobe',key:'wardrobe',depth:y=>y,anchors:anchorsOf('wardrobe'),
      inside,
      near(a,rand) {
        for (let i=0;i<8;i++) {
          const cand={x:clamp(a.x+(rand()*2-1)*wx,x0+2,x1-2),y:clamp(a.y+(rand()*2-1)*wy,y0+2,y1-2)};
          if (inside(cand)) return cand;
        }
        return {x:a.x,y:a.y};
      },
      path(from,to) {
        if (clear(from,[to])) return [to];
        let best=null, bestLen=Infinity;
        for (const route of WARDROBE_ROUTES) {
          const pts=[...route,to];
          if (!clear(from,pts)) continue;
          const len=length(from,pts);
          if (len<bestLen) { best=pts; bestLen=len; }
        }
        return best || [WARDROBE_HUBS[1],to];
      }};
  }
  if (stage.closest('.yard-lab-scene')) {
    const [wx,wy]=WANDER.nest;
    const zoneOf=a=>LAB_FLOOR.zones.find(z=>a.x>=z.x0 && a.x<=z.x1 && a.y>=z.y0 && a.y<=z.y1) || LAB_FLOOR.zones[0];
    return {place:'lab',key:'lab',depth:y=>y,anchors:anchorsOf('lab'),
      inside:pt=>LAB_FLOOR.zones.some(z=>pt.x>=z.x0 && pt.x<=z.x1 && pt.y>=z.y0 && pt.y<=z.y1),
      near(a,rand) {
        const z=zoneOf(a);
        return {x:clamp(a.x+(rand()*2-1)*wx,z.x0,z.x1),y:clamp(a.y+(rand()*2-1)*wy,z.y0,z.y1)};
      },
      path:(from,to)=>planLabPath(from,to)};
  }
  if (stage.classList.contains('annex-stage')) {
    const {x0,x1,y0,y1}=ANNEX_FLOOR;
    const within=(pt,[bx0,by0,bx1,by1])=>pt.x>=bx0 && pt.x<=bx1 && pt.y>=by0 && pt.y<=by1;
    const inside=pt=>pt.x>=x0 && pt.x<=x1 && pt.y>=y0 && pt.y<=y1 && !within(pt,ANNEX_PLANTS) && !ANNEX_BLOCKS.some(b=>within(pt,b));
    const clear=(from,pts)=>pts.every((p,i)=>!ANNEX_BLOCKS.some(b=>crosses(i ? pts[i-1] : from,p,b)));
    const length=(from,pts)=>pts.reduce((sum,p,i)=>{ const q=i ? pts[i-1] : from; return sum+Math.hypot(p.x-q.x,p.y-q.y); },0);
    const [wx,wy]=WANDER.nest;
    return {place:'annex',key:'annex:'+(stage.dataset.annexPartner || ''),depth:y=>y,anchors:anchorsOf('annex'),
      inside,
      near(a,rand) {
        for (let i=0;i<8;i++) {
          const cand={x:clamp(a.x+(rand()*2-1)*wx,x0+2,x1-2),y:clamp(a.y+(rand()*2-1)*wy,y0+2,y1-2)};
          if (inside(cand)) return cand;
        }
        return {x:a.x,y:a.y};
      },
      // 곧장 갈 수 있으면 곧장, 아니면 길목을 거치는 길 가운데 가구를 지나지 않는 가장 짧은 길.
      path(from,to) {
        if (clear(from,[to])) return [to];
        let best=null, bestLen=Infinity;
        for (const route of ANNEX_ROUTES) {
          const pts=[...route,to];
          if (!clear(from,pts)) continue;
          const len=length(from,pts);
          if (len<bestLen) { best=pts; bestLen=len; }
        }
        return best || [ANNEX_HUBS.top,to];
      }};
  }
  const species=stage.closest('[data-species]')?.dataset.species;
  if (!Object.hasOwn(NEST_ROOMS,species)) return null;
  const floor=NEST_FLOORS[species];
  const roomOf=a=>floor.rooms.find(([x0,x1])=>a.x>=x0 && a.x<=x1) || [a.x,a.x];
  const [wx,wy]=WANDER.nest;
  // 큰방과 쪽방 사이는 칸막이 문 틈으로 지난다(고양이와 같은 길). 멍냥이 방 좌표는 32px 칸의 왼쪽 위라 발끝은 (x+16, y+34).
  return {place:species,key:species,depth:y=>y-34,anchors:anchorsOf(species),
    inside:(pt,from)=>{
      const room=floor.rooms.find(([x0,x1])=>from.x>=x0 && from.x<=x1);
      return Boolean(room) && pt.x>=room[0] && pt.x<=room[1] && pt.y>=floor.y[0] && pt.y<=floor.y[1];
    },
    near(a,rand) {
      const [x0,x1]=roomOf(a);
      return {x:clamp(a.x+(rand()*2-1)*wx,x0,x1),y:clamp(a.y+(rand()*2-1)*wy,floor.y[0],floor.y[1])};
    },
    path:(from,to)=>planNestPath(species,from.x-16,from.y-34,to.x-16,to.y-34).map(point=>({x:point.x+16,y:point.y+34}))};
}

// 시트 그림을 한 번 불러 크기로 규격(layout)을 고른다. 예전 시트(dir3)는 일곱째 줄(고유 동작)에 그림이 있는지도 본다.
// 결과는 주소마다 기억한다.
const sheets = new Map();
function sheetInfo(win,url,config) {
  let info=sheets.get(url);
  if (info) return info;
  info={ready:false,ok:false,layout:null,hasPose:false};
  sheets.set(url,info);
  if (sheets.size>96) sheets.delete(sheets.keys().next().value);
  const img=new win.Image();
  img.onload=()=>{
    info.layout=layoutForSize(config.layouts,img.naturalWidth,img.naturalHeight);
    info.ok=Boolean(info.layout);
    const layout=info.ok ? config.layouts[info.layout] : null;
    if (layout?.animations?.pose) {
      const w=layout.cell*layout.columns;
      try {
        const canvas=win.document.createElement('canvas');
        canvas.width=w; canvas.height=layout.cell;
        const ctx=canvas.getContext('2d');
        ctx.drawImage(img,0,(layout.rows-1)*layout.cell,w,layout.cell,0,0,w,layout.cell);
        const data=ctx.getImageData(0,0,w,layout.cell).data;
        for (let i=3;i<data.length;i+=4) if (data[i]) { info.hasPose=true; break; }
      } catch { info.hasPose=false; } // 다른 곳의 주소라 픽셀을 읽을 수 없으면 고유 동작은 쓰지 않는다.
    }
    info.ready=true;
  };
  img.onerror=()=>{ info.ready=true; info.ok=false; };
  img.src=url;
  return info;
}

// 별채 동거인의 이름 말풍선. 사람 그림과 따로 두고 매 틱 머리 위로 옮긴다(그림이 좌우로 뒤집혀도 글자는 뒤집히지 않는다).
const BUBBLE_GAP = 6;       // 정수리와 말풍선 꼬리 사이(표시 픽셀)
const BUBBLE_HEAD = 30;     // 시트에 키가 적혀 있지 않을 때 대기 정면의 키(원본 픽셀)
export function bubbleTop(name,person,scale=2) {
  return Math.round(person.y-(yardSheetOf(name)?.head ?? BUBBLE_HEAD)*scale-BUBBLE_GAP);
}
function bubbleElement(doc,name,romantic) {
  const el=doc.createElement('span');
  el.className='gate-bubble annex-name-bubble';
  el.dataset.yardBubble=name;
  el.setAttribute('aria-hidden','true');
  const label=doc.createElement('span');
  label.className='gate-bubble-name';
  label.textContent=name;
  el.append(label);
  if (romantic) {
    const heart=doc.createElement('span');
    heart.className='gate-bubble-heart';
    heart.textContent='♥';
    el.append(heart);
  }
  return el;
}

function personElement(doc,entry,layout,interactive=false) {
  const size=layout.cell*(layout.displayScale || 2);
  const el=doc.createElement(interactive ? 'button' : 'span');
  if (interactive) {
    el.type='button';
    el.dataset.act='annex-talk';
    const label=`${entry.name || '동반자'}에게 말 걸기`;
    el.title=label;
    el.setAttribute('aria-label',label);
  } else {
    el.setAttribute('aria-hidden','true');
  }
  el.className='yard-person'+(interactive ? ' is-clickable' : '');
  el.dataset.yardPerson=entry.id;
  el.style.cssText=`position:absolute;left:0;top:0;width:${size}px;height:${size}px;${interactive ? 'border:0;padding:0;margin:0;background-color:transparent;pointer-events:auto;cursor:pointer;' : 'pointer-events:none;'}image-rendering:pixelated;`+
    `background-repeat:no-repeat;background-size:${layout.columns*size}px ${layout.rows*size}px`;
  el.style.backgroundImage=`url("${entry.url}")`;
  return el;
}

function draw(person,el,layout,geo,entry) {
  const size=layout.cell*(layout.displayScale || 2);
  const scale=layout.displayScale || 2;
  const cell=spriteCell(person,layout);
  // 발끝(anchor)이 사람 좌표에 오게 놓는다.
  const ax=(layout.anchor?.x ?? layout.cell/2)*scale, ay=(layout.anchor?.y ?? layout.cell)*scale;
  const left=Math.round(person.x-ax)+'px', top=Math.round(person.y-ay)+'px';
  if (el.style.left!==left) el.style.left=left;
  if (el.style.top!==top) el.style.top=top;
  const depth=String(Math.round(geo.depth(person.y)));
  if (el.style.zIndex!==depth) el.style.zIndex=depth;
  const pos=`${-cell.col*size}px ${-cell.row*size}px`;
  if (el.style.backgroundPosition!==pos) el.style.backgroundPosition=pos;
  const flip=cell.flip ? 'scaleX(-1)' : '';
  if (el.style.transform!==flip) {
    el.style.transform=flip;
    if (entry.leftUrl) el.style.backgroundImage=`url("${cell.flip ? entry.leftUrl : entry.url}")`;
  }
}

// ---------------------------------------------------------------- 멍냥이와 놀기
// 같은 장면의 고양이·강아지(멍냥이 방의 동물, 연구실의 호기심 당번)를 찾아, 사람이 쉬는 틈에 곁으로 가서 쓰다듬는다.
// 동물은 사람 쪽을 보고 고양이는 벌러덩 눕고 강아지는 옆으로 앉아 헥헥대며, 머리 위로 하트가 떠오른다.
const PET_REACH = 150;      // 이만큼 안의 멍냥이만 찾아간다(표시 픽셀)
const PET_GAP = 40;         // 쓰다듬을 때 사람 발끝과 동물 발끝 사이
const PET_HOLD_MS = 3200;   // 동물이 반응 자세를 지키는 시간
const HEART_DELAY_MS = 420; // 손이 닿은 뒤 하트가 뜨기까지
const HEART_URL = BASE+'heart.png';
const PET_SELECTOR = '[data-nest-cat], .yard-duty-cat';

// 동물 그림 칸(.cat-sprite)의 아래 가운데 = 발끝. 장면이 확대돼 있어도 장면 좌표로 바꾼다.
function petFoot(stage,sprite) {
  const box=stage.getBoundingClientRect(), r=sprite.getBoundingClientRect();
  const scale=box.width && stage.offsetWidth ? box.width/stage.offsetWidth : 1;
  return {x:(r.left+r.width/2-box.left)/scale,y:(r.bottom-box.top)/scale};
}
function petsOn(stage,now) {
  const list=[];
  for (const el of stage.querySelectorAll(PET_SELECTOR)) {
    const sprite=el.querySelector('.cat-sprite');
    if (!sprite || sprite.classList.contains('is-walk') || now<Number(el.dataset.petHold || 0)) continue;
    list.push({el,sprite,dog:String(sprite.dataset.sheet || '').startsWith('dog/'),...petFoot(stage,sprite)});
  }
  return list;
}
function petSeeker(stage,geo,now) {
  return person=>{
    const from={x:person.x,y:person.y};
    const pets=petsOn(stage,now).filter(pet=>Math.hypot(pet.x-from.x,pet.y-from.y)<=PET_REACH)
      .sort((a,b)=>Math.hypot(a.x-from.x,a.y-from.y)-Math.hypot(b.x-from.x,b.y-from.y));
    for (const pet of pets) {
      const near=from.x<=pet.x ? -1 : 1;
      for (const side of [near,-near]) {
        const stand={x:pet.x+side*PET_GAP,y:pet.y+1};
        if (geo.inside(stand,from)) return {stand,look:{x:pet.x,y:pet.y},pet:pet.el};
      }
    }
    return null;
  };
}
function popHeart(doc,stage,x,y) {
  const heart=doc.createElement('span');
  heart.className='yard-pet-heart';
  heart.setAttribute('aria-hidden','true');
  heart.style.cssText=`position:absolute;left:${Math.round(x-8)}px;top:${Math.round(y-16)}px;width:16px;height:16px;z-index:999;`+
    `pointer-events:none;image-rendering:pixelated;background:url("${HEART_URL}") 0 0/16px 16px no-repeat`;
  stage.append(heart);
  const done=()=>heart.remove();
  const reduced=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduced && typeof heart.animate==='function') {
    const run=heart.animate([{transform:'translateY(0)',opacity:1},{transform:'translateY(-8px)',opacity:1,offset:.75},{transform:'translateY(-12px)',opacity:0}],
      {duration:1500,easing:'steps(12,end)',fill:'forwards'});
    run.onfinish=done;
  }
  setTimeout(done,1700);
}
// 쓰다듬기 시작: 동물이 아직 곁에 있고 걷는 중이 아니면 반응시키고 하트를 띄운다. 끝나면 원래 자세로 되돌린다.
function petReact(doc,stage,person,target,win) {
  const el=target.pet;
  const sprite=el?.isConnected ? el.querySelector('.cat-sprite') : null;
  if (!sprite || sprite.classList.contains('is-walk')) return;
  const foot=petFoot(stage,sprite);
  if (Math.hypot(foot.x-person.x,foot.y-person.y)>PET_GAP+18) return;
  const now=win.performance.now();
  if (now<Number(el.dataset.petHold || 0)) return;
  const until=now+PET_HOLD_MS;
  el.dataset.petHold=String(until);
  const saved={className:sprite.className,style:sprite.getAttribute('style') || ''};
  const dog=String(sprite.dataset.sheet || '').startsWith('dog/');
  const pose=dog ? 'look' : 'lie';
  setAnimalPose(sprite,pose,person.x<foot.x ? 2 : 6);
  win.setTimeout(()=>{ if (stage.isConnected) popHeart(doc,stage,foot.x,foot.y-(dog ? 50 : 30)); },HEART_DELAY_MS);
  win.setTimeout(()=>{
    if (el.dataset.petHold!==String(until)) return;
    delete el.dataset.petHold;
    // 다른 쪽(멍냥이 방·연구실 움직임)이 그 사이 자세를 바꾸지 않았으면 원래대로 돌린다.
    if (sprite.isConnected && sprite.classList.contains('is-'+pose)) { sprite.className=saved.className; sprite.setAttribute('style',saved.style); }
  },PET_HOLD_MS);
}

// 앱이 한 번 부른다. getCast(place)는 그 맵에서의 {player:boolean, sheet:내 스프라이트 주소|null, mate:이름|null, npcSheets}를 돌려준다.
export function startYardPeople(doc=globalThis.document,getCast=()=>null) {
  if (!doc) return;
  if (loops.has(doc)) return loops.get(doc);
  const win=doc.defaultView || globalThis;
  if (!win.requestAnimationFrame || !win.fetch) return;
  const reduced=win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const people=new Map(), elements=new Map();
  let config=null, handle=null, previous=null, stopped=false, cast=[], castAt=-Infinity, lastGeoKey=null, coupleRomantic=false;
  win.fetch(BASE+'characters.json').then(res=>res.ok ? res.json() : null).then(json=>{
    if (json && Array.isArray(json.characters) && json.layouts && Object.values(json.layouts).every(layout=>layout.animations?.idle && layout.animations?.walk)) config=json;
  }).catch(()=>{});
  const bubbles=new Map();
  const drop=id=>{ elements.get(id)?.remove(); elements.delete(id); bubbles.get(id)?.remove(); bubbles.delete(id); };
  const stop=()=>{
    if (stopped) return;
    stopped=true;
    win.cancelAnimationFrame(handle);
    for (const id of [...elements.keys()]) drop(id);
    loops.delete(doc);
  };
  const pickStage=()=>{
    if (doc.hidden) return null;
    const stages=[...doc.querySelectorAll('.cat-nest-stage')].filter(el=>el.isConnected && !el.closest('[hidden]'));
    if (stages.length<=1) return stages[0] || null;
    // 안채와 뒤뜰 창이 동시에 열려 있을 때는 맨 앞 창(.is-front / 가장 높은 z-index)의 장면을 우선한다.
    let best=stages[0], bestRank=-Infinity;
    for (const s of stages) {
      const winEl=s.closest('.play-window');
      const rank=(winEl?.classList.contains('is-front') ? 1e9 : 0) + (Number(winEl?.style.zIndex) || 0);
      if (rank>bestRank) { best=s; bestRank=rank; }
    }
    return best;
  };
  const tick=now=>{
    if (stopped) return;
    handle=win.requestAnimationFrame(tick);
    if (!config) return;
    const stage=pickStage();
    const geo=stage ? stageGeo(stage) : null;
    if (!stage || !geo) {
      if (lastGeoKey!==null) {
        for (const p of people.values()) if (p.couple) endCouple(p.couple);
        for (const id of [...elements.keys()]) drop(id);
        lastGeoKey=null;
      }
      previous=null;
      return;
    }
    const isAnnex=geo.place==='annex';
    const annexPartner=isAnnex ? (stage.dataset.annexPartner || null) : null;
    const geoChanged=geo.key !== lastGeoKey;
    if (now-castAt>=CAST_EVERY_MS || geoChanged) {
      castAt=now;
      lastGeoKey=geo.key;
      let wanted=null;
      try { wanted=getCast(geo.place || ''); } catch { wanted=null; }   // 맵마다 차림이 다를 수 있어 지금 맵을 넘긴다
      coupleRomantic=isAnnex ? stage.dataset.annexRomantic==='1' : Boolean(wanted?.romantic);
      // 별채에서는 내 캐릭터(스프라이트가 있으면)와 현재 별채 연인(또는 동거인)이 함께 나타난다.
      const effective=isAnnex
        ? {player:Boolean(wanted?.sheet), sheet:wanted?.sheet || null, mate:annexPartner || wanted?.mate || null, npcSheets:wanted?.npcSheets}
        : wanted;
      const entries=castEntries(effective,config.characters);
      // 별채 동거인에게 뒤뜰 그림이 없으면 흰 기본 틀(preset)로 세운다. 평상의 흰 모브 손님과 같은 약속이다.
      const preset=config.characters.find(item=>item.id==='preset');
      if (isAnnex && effective.mate && preset && !entries.some(entry=>!entry.own && entry.name===effective.mate))
        entries.push({id:'mate-preset',name:effective.mate,src:preset.file,pose:null,layout:preset.layout || null,own:false,standIn:true});
      cast=entries.map(entry=>{
        const url=entry.own || entry.dressed ? entry.src : BASE+entry.src;   // 내 그림 · 옷을 갈아입힌 인물은 구운 시트 주소 그대로
        const info=sheetInfo(win,url,config);
        const leftUrl=entry.own ? wanted?.leftSheet : entry.dressed ? wanted?.npcLeftSheets?.[entry.name] : undefined;
        return {...entry,url,leftUrl,info};
      });
      for (const id of [...people.keys()]) {
        const next=cast.find(entry=>entry.id===id);
        // 사람이 빠졌거나 그림이 바뀌면 그림을 새로 붙인다.
        if (!next) { if (people.get(id).couple) endCouple(people.get(id).couple); people.delete(id); drop(id); }
        else {
          const el=elements.get(id);
          if (el && (el.dataset.url!==next.url || el.dataset.leftUrl!==next.leftUrl)) drop(id);
        }
      }
    }
    const elapsed=previous===null ? 0 : Math.min(50,Math.max(0,now-previous));
    previous=geo ? now : null;
    const still=Boolean(reduced?.matches);
    if (isAnnex) tickAnnexDog(stage,elapsed,now,still);
    const animById=new Map(cast.filter(entry=>entry.info.ready && entry.info.ok).map(entry=>[entry.id,config.layouts[entry.info.layout].animations]));
    const stepped=new Set();
    for (const entry of cast) {
      const id=entry.id;
      if (!entry.info.ready) continue;
      if (!entry.info.ok) { drop(id); continue; }  // 규격이 다른 그림은 보이지 않는다.
      const layout=config.layouts[entry.info.layout];
      const legacyPose=layout.animations.pose?.durations ? {durations:layout.animations.pose.durations} : null;
      const pose=layout.animations.act ? null : (entry.pose || (entry.own && entry.info.hasPose ? legacyPose : null));
      // 다른 사람이 있는 곳을 알려 주어, 보통은 서로 다른 맵에 있고 드물게만 같은 맵에서 만나게 한다.
      const elsewhere=[...people.values()].filter(other=>other.id!==id).map(other=>other.place);
      let person=people.get(id);
      if (!person) people.set(id,person=newPerson(id,now,Math.random,elsewhere));
      if (isAnnex) {
        person.place='annex';
      } else if (person.place==='annex') {
        person.place='cat';
      }
      if (!geo || geo.place!==person.place) {
        if (person.couple) endCouple(person.couple);
        drop(id);
        relocate(person,now,Math.random,elsewhere);
        continue;
      }
      if (person.geo!==geo.key) {
        if (person.couple) endCouple(person.couple);
        person.geo=geo.key; person.path=[]; person.mode='idle'; person.frame=0;
        if (isAnnex) {
          // 별채에 들어오면 둘이 벽난로 앞에서 자연스럽게 나란히 시작한다.
          const startIdx=entry.own ? 0 : 1;
          person.anchor=startIdx;
          person.x=geo.anchors[startIdx].x;
          person.y=geo.anchors[startIdx].y;
          person.hold=700 + Math.random()*1200;
        } else {
          person.x=null; person.y=null;
        }
      }
      const allowCouple=isAnnex ? stage.dataset.annexRomantic==='1' : coupleRomantic;
      if (person.couple && (still || !allowCouple)) endCouple(person.couple);
      if (person.couple) {
        // 두 사람이 함께 하는 일은 한 틱에 한 번만 진행한다.
        const pair=person.couple;
        if (!stepped.has(pair)) {
          stepped.add(pair);
          stepCouple(pair,elapsed,{animOf:p=>animById.get(p.id) || layout.animations,geo});
          for (const cue of pair.cues.splice(0)) popHeart(doc,stage,cue.x,cue.y-62);
        }
      } else {
        const seek=still || geo.place==='ranch' ? null : geo.place==='wardrobe' ? wardrobeSeeker() : petSeeker(stage,geo,now);
        stepPerson(person,elapsed,{geo,anim:layout.animations,pose,still,seek});
        if (person.cue) {
          const cue=person.cue; person.cue=null;
          if (cue.spot) popSay(doc,stage,cue.line,entry.own ? '' : entry.name,person);
          else petReact(doc,stage,person,cue,win);
        }
      }
      let el=elements.get(id);
      if (!el || el.parentNode!==stage) {
        el?.remove();
        el=personElement(doc,entry,layout,isAnnex && !entry.own);
        el.dataset.url=entry.url;
        if (entry.leftUrl) el.dataset.leftUrl=entry.leftUrl;
        stage.append(el);
        elements.set(id,el);
      }
      draw(person,el,layout,geo,entry);
      if (isAnnex && !entry.own && entry.name) {
        const romantic=stage.dataset.annexRomantic==='1';
        let bubble=bubbles.get(id);
        if (!bubble || bubble.parentNode!==stage || bubble.dataset.yardBubble!==entry.name || (bubble.querySelector('.gate-bubble-heart')!==null)!==romantic) {
          bubble?.remove();
          bubble=bubbleElement(doc,entry.name,romantic);
          stage.append(bubble);
          bubbles.set(id,bubble);
        }
        const left=Math.round(person.x)+'px', top=bubbleTop(entry.name,person,layout.displayScale || 2)+'px';
        if (bubble.style.left!==left) bubble.style.left=left;
        if (bubble.style.top!==top) bubble.style.top=top;
      }
    }
    // 같은 맵에서 연인(부부·약혼자·연인) 두 사람이 마주치면 마주 보기나 나란히 걷기를 한다. 비커플 동거인·손님은 하지 않는다.
    const allowCouple=isAnnex ? stage.dataset.annexRomantic==='1' : coupleRomantic;
    if (geo && !still && allowCouple) {
      // 잠시 들른 손님(마고 · 도톰)은 마주 보기·나란히 걷기를 하지 않는다.
      const guests=new Set(cast.filter(entry=>entry.visitor).map(entry=>entry.id));
      const here=[...people.values()].filter(p=>p.place===geo.place && p.geo===geo.key && elements.has(p.id) && !guests.has(p.id));
      if (here.length>=2 && canCouple(here[0],here[1])) startCouple(here[0],here[1],{geo});
    }
  };
  loops.set(doc,stop);
  handle=win.requestAnimationFrame(tick);
  return stop;
}
