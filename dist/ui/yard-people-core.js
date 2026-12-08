// 뒤뜰 맵을 돌아다니는 사람 캐릭터의 순수 로직. 화면(DOM)을 모른다.
// 시트 규격은 assets/yard/character/characters.json을 따른다:
//   대기 5프레임(4·5번째는 눈 깜빡임) · 걷기 6프레임 · 고유 동작 6프레임(정면만).
export const YARD_PLACES = Object.freeze(['cat','dog','ranch','lab']);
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
// cast = {player:boolean, sheet:내 스프라이트 주소|null, mate:이름|null}, entries = characters.json의 characters(NPC).
// 돌려주는 값: [{id, name, src, pose}]. 내 캐릭터의 src는 프로필의 스프라이트, NPC의 src는 characters.json의 file이다.
export function castEntries(cast,entries=[]) {
  const list=[];
  if (cast?.player && cast.sheet) list.push({id:'player',name:null,src:cast.sheet,pose:null,own:true});
  if (cast?.mate) {
    const entry=entries.find(item=>item.id!=='preset' && item.name===cast.mate);
    if (entry) list.push({id:entry.id,name:entry.name,src:entry.file,pose:entry.pose || null,own:false});
  }
  return list;
}

// 걷는 방향 → 시트의 방향 줄과 좌우 뒤집기. 옆 줄은 오른쪽을 본다.
export function facingOf(dx,dy) {
  if (Math.abs(dx)>=Math.abs(dy)) return {face:'side',flip:dx<0};
  return {face:dy>0 ? 'front' : 'back',flip:false};
}

export function newPerson(id,now,rand=Math.random,others=[]) {
  return {id,place:pickPlace(rand,null,others),until:now+between(STAY_MS,rand),geo:null,x:null,y:null,anchor:-1,
    mode:'idle',face:'front',flip:false,frame:0,frameMs:0,hold:between([600,2200],rand),
    blinkIn:Math.round(between(BLINK_EVERY,rand)),loops:0,path:[]};
}

// 보이지 않는 동안 머무는 시간이 끝났으면 다른 곳으로 옮긴다.
export function relocate(person,now,rand=Math.random,others=[]) {
  if (now<person.until) return false;
  person.place=pickPlace(rand,person.place,others);
  person.until=now+between(STAY_MS,rand);
  person.geo=null; person.x=null; person.y=null; person.anchor=-1; person.path=[];
  rest(person,rand);
  return true;
}

function rest(person,rand) {
  person.mode='idle'; person.frame=0; person.frameMs=0; person.path=[];
  person.hold=between(REST_MS,rand);
}

export const WANDER_CHANCE = 0.55;            // 쉬다가 지금 자리 근처를 서성일 확률
export const SHIFT_CHANCE = 0.15;             // 다른 자리로 옮겨 갈 확률
export const POSE_CHANCE = 0.15;              // 고유 동작을 할 확률(고유 동작이 있는 사람만)

function startWalk(person,path) {
  person.path=path.slice();
  person.mode='walk'; person.frame=0; person.frameMs=0;
  const next=person.path[0];
  Object.assign(person,facingOf(next.x-person.x,next.y-person.y));
}

// 한 틱 진행. 구역 당번 멍냥이처럼 맵마다 정해 둔 자리(anchors) 가운데 하나에 머물며 그 근처를 서성이고, 가끔 다른 자리로 옮긴다.
// geo = {anchors:[{x,y}…], near(anchor,rand):{x,y}, path(from,to):[{x,y}…]}
// anim = characters.json의 animations, pose = 고유 동작 {durations}|null.
export function stepPerson(person,elapsed,{geo,anim,pose=null,rand=Math.random,still=false}) {
  const anchors=geo.anchors;
  if (person.x===null || person.y===null || !(person.anchor>=0 && person.anchor<anchors.length)) {
    person.anchor=Math.min(anchors.length-1,Math.floor(rand()*anchors.length));
    const spot=geo.near(anchors[person.anchor],rand);
    person.x=spot.x; person.y=spot.y;
  }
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
      rest(person,rand);
      if (rand()<0.5) { person.face='front'; person.flip=false; }
      return person;
    }
  } else if (person.mode==='idle') {
    person.hold-=elapsed;
    if (person.hold<=0) {
      const roll=rand();
      const shift=roll<SHIFT_CHANCE && anchors.length>1, wander=!shift && roll<SHIFT_CHANCE+WANDER_CHANCE;
      if (shift || wander) {
        if (shift) person.anchor=(person.anchor+1+Math.floor(rand()*(anchors.length-1)))%anchors.length;
        const to=geo.near(anchors[person.anchor],rand);
        const path=geo.path({x:person.x,y:person.y},to).filter(point=>Math.hypot(point.x-person.x,point.y-person.y)>2 || point===to);
        if (path.length && Math.hypot(to.x-person.x,to.y-person.y)>=10) { startWalk(person,path); return person; }
        person.hold=between(REST_MS,rand);
      } else if (roll<SHIFT_CHANCE+WANDER_CHANCE+POSE_CHANCE && pose) {
        person.mode='pose'; person.face='front'; person.flip=false; person.frame=0; person.frameMs=0; person.loops=2;
        return person;
      } else {
        person.hold=between(REST_MS,rand);
        if (rand()<0.5) { person.face='front'; person.flip=false; }
      }
    }
  }
  // 프레임 넘기기
  const durations=person.mode==='walk' ? anim.walk.durations : person.mode==='pose' ? pose.durations : anim.idle.durations;
  person.frameMs+=elapsed;
  let guard=0;
  while (person.frameMs>=durations[person.frame] && guard++<12) {
    person.frameMs-=durations[person.frame];
    if (person.mode==='walk') person.frame=(person.frame+1)%anim.walk.frames;
    else if (person.mode==='pose') {
      person.frame++;
      if (person.frame>=anim.pose.frames) {
        person.frame=0;
        if (--person.loops<=0) { rest(person,rand); break; }
      }
    } else {
      const blink=anim.idle.blinkFrames || [], last=blink.length ? blink[0]-1 : anim.idle.frames-1;
      if (person.frame===last) {
        if (blink.length && person.blinkIn<=0) { person.frame=blink[0]; person.blinkIn=Math.round(between(BLINK_EVERY,rand)); }
        else { person.frame=0; person.blinkIn--; }
      } else if (person.frame>=anim.idle.frames-1) person.frame=0;
      else person.frame++;
    }
  }
  return person;
}

// 지금 그릴 시트 칸(줄·칸)과 뒤집기.
export function spriteCell(person,anim) {
  const set=person.mode==='walk' ? anim.walk : person.mode==='pose' ? anim.pose : anim.idle;
  const row=set.rows[person.mode==='pose' ? 'front' : person.face] ?? set.rows.front;
  return {row,col:person.frame,flip:person.mode!=='pose' && person.face==='side' && person.flip};
}
