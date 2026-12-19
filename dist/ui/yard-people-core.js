// 뒤뜰 맵을 돌아다니는 사람 캐릭터의 순수 로직. 화면(DOM)을 모른다.
// 시트 규격은 assets/yard/character/characters.json의 layouts를 따른다:
//   dir5(16x32 통합 시트) — 대기 · 걷기 · 액션 각 4프레임 × 다섯 방향(정면 · 정면 비스듬 · 옆 · 뒤 비스듬 · 뒤).
//   dir3(예전 64px 시트) — 대기 5프레임(4·5번째는 눈 깜빡임) · 걷기 6프레임 · 고유 동작 6프레임(정면만) × 세 방향.
// 사람의 방향(face)은 늘 다섯 방향 가운데 하나로 기억하고, 그릴 때 시트 규격에 맞춰 접는다. 비스듬·옆 그림은 오른쪽을 보고, 왼쪽은 뒤집는다.
export const YARD_PLACES = Object.freeze(['cat','dog','ranch','lab','wardrobe']);
export const WALK_SPEED = 30;                 // 표시 픽셀/초

// 연구실(552×336)의 바닥 통로 4곳과 중앙 작업대·의자 우회 모서리 경유점(발끝 좌표 기준).
// 작업대·스툴 섬(x:120~432, y:152~276)을 피해 사방 통로를 한 바퀴 도는 고리 경로를 쓴다.
export const LAB_FLOOR = Object.freeze({
  zones: Object.freeze([
    Object.freeze({id:'top',    x0:64,  x1:488, y0:120, y1:146}),
    Object.freeze({id:'left',   x0:64,  x1:108, y0:146, y1:264}),
    Object.freeze({id:'right',  x0:442, x1:490, y0:146, y1:264}),
    Object.freeze({id:'bottom', x0:154, x1:434, y0:286, y1:314}),
  ]),
  corners: Object.freeze({
    tl:  Object.freeze({x:88,  y:136}),
    tr:  Object.freeze({x:464, y:136}),
    blL: Object.freeze({x:96,  y:262}),
    blB: Object.freeze({x:158, y:294}),
    brR: Object.freeze({x:452, y:264}),
    brB: Object.freeze({x:432, y:294}),
  }),
});

export function pickLabTarget(rand=Math.random) {
  const zones=LAB_FLOOR.zones;
  const weights=zones.map(z=>(z.x1-z.x0)*(z.y1-z.y0));
  const total=weights.reduce((sum,w)=>sum+w,0);
  let r=rand()*total, zone=zones[0];
  for (let i=0;i<zones.length;i++) { r-=weights[i]; if (r<=0) { zone=zones[i]; break; } }
  return {x:zone.x0+rand()*(zone.x1-zone.x0),y:zone.y0+rand()*(zone.y1-zone.y0)};
}

function labZoneOf(point) {
  const exact=LAB_FLOOR.zones.find(z=>point.x>=z.x0 && point.x<=z.x1 && point.y>=z.y0 && point.y<=z.y1);
  if (exact) return exact.id;
  if (point.y<=152) return 'top';
  if (point.y>=276) return 'bottom';
  return point.x<276 ? 'left' : 'right';
}

export function planLabPath(from,to) {
  const a=labZoneOf(from), b=labZoneOf(to);
  if (a===b) return [to];
  const {tl,tr,blL,blB,brR,brB}=LAB_FLOOR.corners;
  const pair=`${a}>${b}`;
  if (pair==='top>left' || pair==='left>top') return [tl,to];
  if (pair==='top>right' || pair==='right>top') return [tr,to];
  if (pair==='left>bottom') return [blL,blB,to];
  if (pair==='bottom>left') return [blB,blL,to];
  if (pair==='right>bottom') return [brR,brB,to];
  if (pair==='bottom>right') return [brB,brR,to];
  if (pair==='top>bottom') return (from.x+to.x)<=552 ? [tl,blL,blB,to] : [tr,brR,brB,to];
  if (pair==='bottom>top') return (from.x+to.x)<=552 ? [blB,blL,tl,to] : [brB,brR,tr,to];
  if (pair==='left>right') return (from.y+to.y)<=424 ? [tl,tr,to] : [blL,blB,brB,brR,to];
  if (pair==='right>left') return (from.y+to.y)<=424 ? [tr,tl,to] : [brR,brB,blB,blL,to];
  return [to];
}
const STAY_MS = [150000,330000];              // 한 곳에 머무는 시간(실시간)
const REST_MS = [2600,5600];
const BLINK_EVERY = [2,4];                    // 대기 몇 바퀴마다 눈을 깜빡일지

const between = ([lo,hi],rand)=>lo+rand()*(hi-lo);

export const TOGETHER_CHANCE = 0.15;           // 다른 사람과 같은 맵에 있게 될 확률

// except: 지금 있는 곳(옮길 때는 반드시 다른 곳으로 간다). others: 다른 사람들이 있는 곳.
// 보통은 다른 사람이 없는 맵을 고르고, 드물게(TOGETHER_CHANCE) 다른 사람이 있는 맵으로 간다.
export function pickPlace(rand=Math.random,except=null,others=[]) {
  const pool=YARD_PLACES.filter(place=>place!==except);
  const any=list=>list[Math.min(list.length-1,Math.floor(rand()*list.length))];
  const taken=pool.filter(place=>others.includes(place));
  if (!taken.length) return any(pool);
  const free=pool.filter(place=>!others.includes(place));
  if (!free.length || rand()<TOGETHER_CHANCE) return any(taken);
  return any(free);
}

// 누가 뒤뜰에 나타나는지와 그 사람의 그림.
// cast = {player:boolean, sheet:내 스프라이트 주소|null, mate:이름|null, visitors:[이름]}, entries = characters.json의 characters(NPC).
// 돌려주는 값: [{id, name, src, pose, layout}]. 내 캐릭터의 src는 의상실 차림 또는 통짜 그림, NPC의 src는 characters.json의 file이다.
// layout은 등록된 시트 규격 이름이다(내 캐릭터는 null — 그림 크기로 알아낸다).
// cast.npcSheets = {이름: 구운 시트 주소}: 의상실에서 옷을 갈아입힌 고정 인물은 그 시트로 나온다(dressed:true, 주소를 그대로 쓴다).
export function castEntries(cast,entries=[]) {
  const list=[];
  if (cast?.player && cast.sheet) list.push({id:'player',name:null,src:cast.sheet,pose:null,layout:null,own:true});
  if (cast?.mate) {
    const entry=entries.find(item=>item.id!=='preset' && item.name===cast.mate);
    const dressed=cast.npcSheets && Object.hasOwn(cast.npcSheets,entry?.name) ? cast.npcSheets[entry.name] : '';
    if (entry) list.push({id:entry.id,name:entry.name,src:dressed || entry.file,pose:dressed ? null : entry.pose || null,layout:entry.layout || null,own:false,...(dressed ? {dressed:true} : {})});
  }
  // 잠시 들른 비고정 NPC(마고 · 도톰). 동거인과 같은 사람이면 한 번만 나온다.
  for (const name of Array.isArray(cast?.visitors) ? cast.visitors : []) {
    const entry=entries.find(item=>item.id!=='preset' && item.name===name);
    if (entry && !list.some(item=>item.id===entry.id)) list.push({id:entry.id,name:entry.name,src:entry.file,pose:entry.pose || null,layout:entry.layout || null,own:false,visitor:true});
  }
  return list;
}

// 걷는 방향 → 다섯 방향(down · downSide · side · upSide · up)과 좌우 뒤집기. 화면 아래가 +y다.
// 여덟 방위를 45°씩 나눠, 대각선은 비스듬 그림을 쓴다.
export const FACES = Object.freeze(['down','downSide','side','upSide','up']);
export function facingOf(dx,dy) {
  if (!dx && !dy) return {face:'down',flip:false};
  const octant=((Math.round(Math.atan2(dy,dx)/(Math.PI/4))%8)+8)%8;  // 0 오른쪽 · 2 아래 · 4 왼쪽 · 6 위
  return [
    {face:'side',flip:false},{face:'downSide',flip:false},{face:'down',flip:false},{face:'downSide',flip:true},
    {face:'side',flip:true},{face:'upSide',flip:true},{face:'up',flip:false},{face:'upSide',flip:false},
  ][octant];
}
// 예전 세 방향 시트에서 쓸 줄 이름. 비스듬은 옆 그림으로 접는다.
const FACE3 = {down:'front',downSide:'side',side:'side',upSide:'side',up:'back'};

export function newPerson(id,now,rand=Math.random,others=[]) {
  return {id,place:pickPlace(rand,null,others),until:now+between(STAY_MS,rand),geo:null,x:null,y:null,anchor:-1,
    mode:'idle',face:'down',flip:false,frame:0,frameMs:0,hold:between([600,2200],rand),intent:null,cue:null,petRest:0,couple:null,coupleRest:0,
    blinkIn:Math.round(between(BLINK_EVERY,rand)),loops:0,path:[]};
}

// 보이지 않는 동안 머무는 시간이 끝났으면 다른 곳으로 옮긴다.
export function relocate(person,now,rand=Math.random,others=[]) {
  if (now<person.until) return false;
  person.place=pickPlace(rand,person.place,others);
  person.until=now+between(STAY_MS,rand);
  person.geo=null; person.x=null; person.y=null; person.anchor=-1; person.path=[]; person.intent=null; person.cue=null; person.couple=null;
  rest(person,rand);
  return true;
}

function rest(person,rand) {
  person.mode='idle'; person.frame=0; person.frameMs=0; person.path=[];
  person.hold=between(REST_MS,rand);
}

export const WANDER_CHANCE = 0.55;            // 쉬다가 지금 자리 근처를 서성일 확률
export const SHIFT_CHANCE = 0.15;             // 다른 자리로 옮겨 갈 확률
export const POSE_CHANCE = 0.15;              // 고유 동작을 할 확률(고유 동작이 있는 예전 시트만)
export const ACT_CHANCE = 0.12;               // 새 시트: 서 있던 방향으로 몸을 숙여 무언가를 살펴볼 확률
export const PET_CHANCE = 0.3;                // 새 시트: 쉬다가 가까운 멍냥이에게 다가가 쓰다듬을 확률(곁에 멍냥이가 있을 때)
const PET_REST_MS = [20000,45000];            // 한 번 쓰다듬은 뒤 다시 찾지 않는 시간

// 멍냥이 쪽을 보고 액션을 시작한다. 정면·뒤로 마주하면 숙인 모습이 잘 안 보여 비스듬·옆 가운데서 고른다.
function petAct(person,target) {
  const dx=target.look.x-person.x, dy=target.look.y-person.y;
  Object.assign(person,facingOf(dx,dy));
  if (person.face==='down') Object.assign(person,{face:'downSide',flip:dx<0});
  if (person.face==='up') Object.assign(person,{face:'upSide',flip:dx<0});
  person.mode='act'; person.frame=0; person.frameMs=0; person.path=[];
  person.intent=null; person.cue=target;
}

function startWalk(person,path) {
  person.path=path.slice();
  person.mode='walk'; person.frame=0; person.frameMs=0;
  const next=person.path[0];
  Object.assign(person,facingOf(next.x-person.x,next.y-person.y));
}

// 한 틱 진행. 구역 당번 멍냥이처럼 맵마다 정해 둔 자리(anchors) 가운데 하나에 머물며 그 근처를 서성이고, 가끔 다른 자리로 옮긴다.
// geo = {anchors:[{x,y}…], near(anchor,rand):{x,y}, path(from,to):[{x,y}…]}
// anim = 시트 규격(layouts의 한 항목)의 animations, pose = 예전 시트의 고유 동작 {durations}|null.
// 새 시트(anim.act가 있음)는 고유 동작 대신 지금 보는 방향으로 액션(몸 숙여 살펴보기)을 한 번 한다.
// seek(person) → {stand:{x,y}, look:{x,y}, ...}|null: 곁의 멍냥이. 주면 쉬는 틈에 PET_CHANCE로 그 옆(stand)까지 걸어가
// 멍냥이(look) 쪽을 보고 액션(쓰다듬기)을 한다. 액션을 시작하는 틱에 person.cue에 그 대상을 남긴다(화면 쪽이 읽고 지운다).
export function stepPerson(person,elapsed,{geo,anim,pose=null,rand=Math.random,still=false,seek=null}) {
  const anchors=geo.anchors;
  if (person.x===null || person.y===null || !(person.anchor>=0 && person.anchor<anchors.length)) {
    person.anchor=Math.min(anchors.length-1,Math.floor(rand()*anchors.length));
    const spot=geo.near(anchors[person.anchor],rand);
    person.x=spot.x; person.y=spot.y;
  }
  if (!FACES.includes(person.face)) person.face='down';
  if (person.coupleRest>0) person.coupleRest-=elapsed;
  // 그림이 다른 규격으로 바뀌었으면, 그 규격에 없는 동작은 멈춘다.
  if ((person.mode==='act' && !anim.act) || (person.mode==='pose' && (!pose || !anim.pose))) rest(person,rand);
  if (still) { person.mode='idle'; person.frame=0; person.frameMs=0; return person; }
  if (person.mode==='walk') {
    let left=WALK_SPEED*elapsed/1000;
    while (left>0 && person.path.length) {
      const next=person.path[0];
      const dx=next.x-person.x, dy=next.y-person.y, dist=Math.hypot(dx,dy);
      if (dist<=left) {
        person.x=next.x; person.y=next.y; left-=dist; person.path.shift();
        if (person.path.length) Object.assign(person,facingOf(person.path[0].x-person.x,person.path[0].y-person.y));
      } else {
        person.x+=dx/dist*left; person.y+=dy/dist*left; left=0;
      }
    }
    if (!person.path.length) {
      if (person.intent && anim.act) { petAct(person,person.intent); person.petRest=between(PET_REST_MS,rand); return person; }
      person.intent=null;
      rest(person,rand);
      if (rand()<0.5) { person.face='down'; person.flip=false; }
      return person;
    }
  } else if (person.mode==='idle') {
    person.hold-=elapsed;
    if (person.petRest>0) person.petRest-=elapsed;
    if (person.hold<=0) {
      if (seek && anim.act && !(person.petRest>0) && rand()<PET_CHANCE) {
        const target=seek(person);
        if (target) {
          const path=geo.path({x:person.x,y:person.y},target.stand).filter(point=>Math.hypot(point.x-person.x,point.y-person.y)>2 || point===target.stand);
          if (!path.length || Math.hypot(target.stand.x-person.x,target.stand.y-person.y)<4) { petAct(person,target); person.petRest=between(PET_REST_MS,rand); return person; }
          startWalk(person,path); person.intent=target;
          return person;
        }
      }
      const roll=rand();
      const shift=roll<SHIFT_CHANCE && anchors.length>1, wander=!shift && roll<SHIFT_CHANCE+WANDER_CHANCE;
      if (shift || wander) {
        if (shift) person.anchor=(person.anchor+1+Math.floor(rand()*(anchors.length-1)))%anchors.length;
        const to=geo.near(anchors[person.anchor],rand);
        const path=geo.path({x:person.x,y:person.y},to).filter(point=>Math.hypot(point.x-person.x,point.y-person.y)>2 || point===to);
        if (path.length && Math.hypot(to.x-person.x,to.y-person.y)>=10) { startWalk(person,path); return person; }
        person.hold=between(REST_MS,rand);
      } else if (anim.act && roll<SHIFT_CHANCE+WANDER_CHANCE+ACT_CHANCE) {
        person.mode='act'; person.frame=0; person.frameMs=0;
        return person;
      } else if (!anim.act && roll<SHIFT_CHANCE+WANDER_CHANCE+POSE_CHANCE && pose) {
        person.mode='pose'; person.face='down'; person.flip=false; person.frame=0; person.frameMs=0; person.loops=2;
        return person;
      } else {
        person.hold=between(REST_MS,rand);
        if (rand()<0.5) { person.face='down'; person.flip=false; }
      }
    }
  }
  // 프레임 넘기기
  const set=person.mode==='walk' ? anim.walk : person.mode==='act' ? anim.act : person.mode==='pose' ? null : anim.idle;
  const durations=set ? set.durations : pose.durations;
  person.frameMs+=elapsed;
  let guard=0;
  while (person.frameMs>=durations[person.frame] && guard++<12) {
    person.frameMs-=durations[person.frame];
    if (person.mode==='walk') person.frame=(person.frame+1)%anim.walk.frames;
    else if (person.mode==='act') {
      person.frame++;
      if (person.frame>=anim.act.frames) { rest(person,rand); break; }
    } else if (person.mode==='pose') {
      person.frame++;
      if (person.frame>=anim.pose.frames) {
        person.frame=0;
        if (--person.loops<=0) { rest(person,rand); break; }
      }
    } else {
      const blink=anim.idle.blinkFrames || [];
      if (!blink.length) { person.frame=(person.frame+1)%anim.idle.frames; continue; }
      const last=blink[0]-1;
      if (person.frame===last) {
        if (person.blinkIn<=0) { person.frame=blink[0]; person.blinkIn=Math.round(between(BLINK_EVERY,rand)); }
        else { person.frame=0; person.blinkIn--; }
      } else if (person.frame>=anim.idle.frames-1) person.frame=0;
      else person.frame++;
    }
  }
  return person;
}

// 지금 그릴 시트 칸(줄·칸)과 뒤집기. layout = characters.json의 layouts 한 항목.
export function spriteCell(person,layout) {
  const anim=layout.animations;
  const face=FACES.includes(person.face) ? person.face : 'down';
  const flip=face!=='down' && face!=='up' && Boolean(person.flip);
  if (anim.act) {
    const set=person.mode==='walk' ? anim.walk : person.mode==='act' ? anim.act : anim.idle;
    const rows=layout.faces || FACES;
    const col=Math.min(person.frame,set.frames-1);
    return {row:set.row+Math.max(0,rows.indexOf(face)),col,flip};
  }
  const set=person.mode==='walk' ? anim.walk : person.mode==='pose' ? anim.pose : anim.idle;
  if (person.mode==='pose') return {row:set.rows.front,col:person.frame,flip:false};
  const face3=FACE3[face];
  return {row:set.rows[face3] ?? set.rows.front,col:Math.min(person.frame,set.frames-1),flip:face3==='side' && flip};
}

// 그림의 가로·세로로 시트 규격을 고른다. 맞는 규격이 없으면 null.
export function layoutForSize(layouts,width,height) {
  for (const [key,layout] of Object.entries(layouts || {})) {
    if (layout.cell*layout.columns===width && layout.cell*layout.rows===height) return key;
  }
  return null;
}

// ---------------------------------------------------------------- 두 사람이 마주쳤을 때(커플)
// 같은 맵의 두 사람이 COUPLE_RANGE 안으로 가까워지면 둘 중 하나를 한다. 그동안 두 사람은 stepPerson 대신 stepCouple로 움직인다.
//   face   — 마주 보기: 둘이 가운데로 모여 서로를 보고 서면 둘 사이 위로 하트가 뜬다.
//   stroll — 나란히 걷기: 한 사람이 곁으로 와서 둘이 같은 곳까지 나란히 걸어가, 함께 정면을 보고 서면 하트가 뜬다.
export const COUPLE_RANGE = 64;               // 이만큼 가까워지면 마주친 것으로 본다(발끝 사이, 표시 픽셀)
export const COUPLE_CHANCE = 0.7;             // 마주쳤을 때 둘이 무언가를 할 확률(안 하면 잠시 다시 보지 않는다)
const COUPLE_GAP = 30;                        // 마주 볼 때 두 사람 발끝 사이
const COUPLE_REST_MS = [45000,90000];         // 한 번 하고 나서 다시 하지 않는 시간
const COUPLE_SKIP_MS = 12000;                 // 마주쳤지만 그냥 지나친 뒤 다시 보지 않는 시간
const FACE_HOLD_MS = 2800, STROLL_HOLD_MS = 2200, HEART_AT_MS = 500;

export function canCouple(a,b) {
  const free=p=>p && p.x!==null && p.y!==null && !p.couple && !p.intent && (p.mode==='idle' || p.mode==='walk') && !(p.coupleRest>0);
  return Boolean(free(a) && free(b) && a.geo && a.geo===b.geo && Math.hypot(a.x-b.x,a.y-b.y)<=COUPLE_RANGE);
}

const okSpot=(geo,pt,a,b)=>!geo.inside || (geo.inside(pt,a) && geo.inside(pt,b));
const freshPath=(geo,from,to)=>{
  const path=geo.path({x:from.x,y:from.y},to).filter(point=>Math.hypot(point.x-from.x,point.y-from.y)>2 || point===to);
  return path.length ? path : [to];
};

// 마주친 두 사람에게 할 일을 정한다. 하지 않기로 하면 null(둘 다 잠시 다시 보지 않는다).
export function startCouple(a,b,{geo,rand=Math.random}) {
  if (rand()>=COUPLE_CHANCE) { a.coupleRest=b.coupleRest=COUPLE_SKIP_MS; return null; }
  let pair=null;
  if (rand()<0.5) pair=faceCouple(a,b,geo);
  if (!pair) pair=strollCouple(a,b,geo,rand);
  if (!pair) pair=faceCouple(a,b,geo);
  if (!pair) { a.coupleRest=b.coupleRest=COUPLE_SKIP_MS; return null; }
  for (const p of [a,b]) { p.couple=pair; p.intent=null; p.cue=null; p.frame=0; p.frameMs=0; }
  return pair;
}

function faceCouple(a,b,geo) {
  const [left,right]=a.x<=b.x ? [a,b] : [b,a];
  const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  const spots=[{x:mid.x-COUPLE_GAP/2,y:mid.y},{x:mid.x+COUPLE_GAP/2,y:mid.y}];
  if (!spots.every(pt=>okSpot(geo,pt,a,b))) return null;
  const pair={kind:'face',a,b,phase:'gather',ms:0,cues:[],heart:false};
  walkTo(left,spots[0],geo); walkTo(right,spots[1],geo);
  pair.look=[[left,{face:'side',flip:false}],[right,{face:'side',flip:true}]];
  return pair;
}

function strollCouple(a,b,geo,rand) {
  const [lead,follow]=rand()<0.5 ? [a,b] : [b,a];
  // 데려갈 곳: 데려가는 사람의 다른 자리 근처. 너무 가까우면 다른 자리를 본다.
  const anchors=geo.anchors || [];
  const order=anchors.map((anchor,i)=>i).sort(()=>rand()-0.5);
  for (const i of order) {
    const dest=geo.near(anchors[i],rand);
    const dx=dest.x-lead.x, dy=dest.y-lead.y;
    if (Math.hypot(dx,dy)<70) continue;
    // 옆으로 가면 곁 사람은 한 발 뒤 · 아래(화면 앞), 위아래로 가면 옆에 선다.
    const sideways=Math.abs(dx)>=Math.abs(dy);
    for (const sign of [1,-1]) {
      const off=sideways ? {x:-Math.sign(dx)*14,y:12*sign} : {x:26*sign,y:0};
      const join={x:lead.x+off.x,y:lead.y+off.y}, end={x:dest.x+off.x,y:dest.y+off.y};
      if (!okSpot(geo,join,a,b) || !okSpot(geo,end,a,b) || !okSpot(geo,dest,a,b)) continue;
      const pair={kind:'stroll',a,b,lead,follow,phase:'gather',ms:0,cues:[],heart:false,dest,off};
      lead.mode='idle'; lead.path=[]; Object.assign(lead,facingOf(follow.x-lead.x,follow.y-lead.y));
      walkTo(follow,join,geo);
      return pair;
    }
  }
  return null;
}

function walkTo(p,to,geo) {
  p.path=Math.hypot(to.x-p.x,to.y-p.y)<2 ? [] : freshPath(geo,p,to);
  p.mode=p.path.length ? 'walk' : 'idle'; p.frame=0; p.frameMs=0;
  if (p.path.length) Object.assign(p,facingOf(p.path[0].x-p.x,p.path[0].y-p.y));
}

function moveCouple(p,elapsed) {
  let left=WALK_SPEED*elapsed/1000;
  while (left>0 && p.path.length) {
    const next=p.path[0];
    const dx=next.x-p.x, dy=next.y-p.y, dist=Math.hypot(dx,dy);
    if (dist<=left) {
      p.x=next.x; p.y=next.y; left-=dist; p.path.shift();
      if (p.path.length) Object.assign(p,facingOf(p.path[0].x-p.x,p.path[0].y-p.y));
    } else { p.x+=dx/dist*left; p.y+=dy/dist*left; left=0; }
  }
  if (!p.path.length && p.mode==='walk') { p.mode='idle'; p.frame=0; p.frameMs=0; }
}

// 대기·걷기 프레임만 돌린다(눈 깜빡임 칸은 건너뛴다).
function loopFrames(p,elapsed,anim) {
  const set=p.mode==='walk' ? anim.walk : anim.idle;
  const count=p.mode==='walk' ? set.frames : (set.blinkFrames?.length ? set.blinkFrames[0] : set.frames);
  if (p.frame>=count) p.frame=0;
  p.frameMs+=elapsed;
  let guard=0;
  while (p.frameMs>=set.durations[p.frame] && guard++<12) { p.frameMs-=set.durations[p.frame]; p.frame=(p.frame+1)%count; }
}

// 한 틱 진행. animOf(person) = 그 사람 시트의 animations. 끝나면 true를 돌려주고 두 사람을 놓아준다.
// pair.cues에 하트를 띄울 자리({x,y}: 두 사람 발끝 가운데)를 남긴다(화면 쪽이 읽고 비운다).
export function stepCouple(pair,elapsed,{animOf,geo,rand=Math.random}) {
  const {a,b}=pair;
  pair.ms+=elapsed;
  if (pair.phase==='gather' || pair.phase==='stroll') {
    moveCouple(a,elapsed); moveCouple(b,elapsed);
    const arrived=!a.path.length && !b.path.length;
    if (arrived && pair.phase==='gather' && pair.kind==='stroll') {
      // 곁에 오면 둘이 함께 출발한다. 곁 사람의 길은 데려가는 사람의 길을 옆으로 옮긴 것이다.
      const lead=pair.lead, follow=pair.follow;
      walkTo(lead,pair.dest,geo);
      follow.path=lead.path.map(pt=>({x:pt.x+pair.off.x,y:pt.y+pair.off.y}));
      follow.mode=follow.path.length ? 'walk' : 'idle'; follow.frame=lead.frame; follow.frameMs=lead.frameMs;
      if (follow.path.length) Object.assign(follow,facingOf(follow.path[0].x-follow.x,follow.path[0].y-follow.y));
      pair.phase='stroll'; pair.ms=0;
    } else if (arrived && pair.kind==='stroll' && !pair.settled && pair.off.y!==0) {
      // 다 와서는 곁 사람이 데려간 사람 옆으로 한 발 옮겨, 둘이 나란히 선다.
      pair.settled=true;
      const side=Math.sign(pair.off.x) || 1;
      const spots=[{x:pair.lead.x+side*28,y:pair.lead.y},{x:pair.lead.x-side*28,y:pair.lead.y}];
      const spot=spots.find(pt=>okSpot(geo,pt,a,b));
      if (spot) walkTo(pair.follow,spot,geo);
    } else if (arrived) {
      pair.phase='together'; pair.ms=0;
      if (pair.kind==='face') for (const [p,look] of pair.look) Object.assign(p,look,{mode:'idle',frame:0,frameMs:0});
      else for (const p of [a,b]) Object.assign(p,{face:'down',flip:false,mode:'idle',frame:0,frameMs:0});
    } else if (pair.ms>20000) return endCouple(pair,rand);   // 길이 막혀 못 모이면 그만둔다
  } else if (pair.phase==='together') {
    if (!pair.heart && pair.ms>=HEART_AT_MS) {
      pair.heart=true;
      pair.cues.push({x:(a.x+b.x)/2,y:Math.min(a.y,b.y)});
    }
    if (pair.ms>=(pair.kind==='face' ? FACE_HOLD_MS : STROLL_HOLD_MS)) return endCouple(pair,rand);
  }
  loopFrames(a,elapsed,animOf(a)); loopFrames(b,elapsed,animOf(b));
  return false;
}

export function endCouple(pair,rand=Math.random) {
  for (const p of [pair.a,pair.b]) {
    if (p.couple!==pair) continue;
    p.couple=null; p.path=[];
    p.coupleRest=between(COUPLE_REST_MS,rand);
    rest(p,rand);
  }
  return true;
}

// 선분(a→b)이 직사각형([x0,y0,x1,y1])을 지나는지 판정(Liang–Barsky).
export function crosses(a, b, [x0, y0, x1, y1], {strict = false} = {}) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) {
    if (p === 0) { if (strict ? q <= 0 : q < 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 < t1;
}
