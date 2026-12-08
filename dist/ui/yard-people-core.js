// 뒤뜰 맵을 돌아다니는 사람 캐릭터의 순수 로직. 화면(DOM)을 모른다.
// 시트 규격은 assets/yard/character/characters.json을 따른다:
//   대기 5프레임(4·5번째는 눈 깜빡임) · 걷기 6프레임 · 고유 동작 6프레임(정면만).
export const YARD_PLACES = Object.freeze(['cat','dog','ranch']);
export const WALK_SPEED = 30;                 // 표시 픽셀/초
const STAY_MS = [150000,330000];              // 한 곳에 머무는 시간(실시간)
const REST_MS = [1800,5200];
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

// 누가 뒤뜰에 나타나는지. cast = {player:boolean, mate:이름|null}, entries = characters.json의 characters.
export function castIds(cast,entries=[]) {
  const ids=[];
  if (cast?.player && entries.some(entry=>entry.id==='player')) ids.push('player');
  if (cast?.mate) {
    const entry=entries.find(item=>item.id!=='player' && item.id!=='preset' && item.name===cast.mate);
    if (entry) ids.push(entry.id);
  }
  return ids;
}

// 걷는 방향 → 시트의 방향 줄과 좌우 뒤집기. 옆 줄은 오른쪽을 본다.
export function facingOf(dx,dy) {
  if (Math.abs(dx)>=Math.abs(dy)) return {face:'side',flip:dx<0};
  return {face:dy>0 ? 'front' : 'back',flip:false};
}

export function newPerson(id,now,rand=Math.random,others=[]) {
  return {id,place:pickPlace(rand,null,others),until:now+between(STAY_MS,rand),geo:null,x:null,y:null,
    mode:'idle',face:'front',flip:false,frame:0,frameMs:0,hold:between([600,2200],rand),
    blinkIn:Math.round(between(BLINK_EVERY,rand)),loops:0,path:[]};
}

// 보이지 않는 동안 머무는 시간이 끝났으면 다른 곳으로 옮긴다.
export function relocate(person,now,rand=Math.random,others=[]) {
  if (now<person.until) return false;
  person.place=pickPlace(rand,person.place,others);
  person.until=now+between(STAY_MS,rand);
  person.geo=null; person.x=null; person.y=null; person.path=[];
  rest(person,rand);
  return true;
}

function rest(person,rand) {
  person.mode='idle'; person.frame=0; person.frameMs=0; person.path=[];
  person.hold=between(REST_MS,rand);
}

function startWalk(person,path) {
  person.path=path.slice();
  person.mode='walk'; person.frame=0; person.frameMs=0;
  const next=person.path[0];
  Object.assign(person,facingOf(next.x-person.x,next.y-person.y));
}

// 한 틱 진행. geo = {pick():{x,y}, path(from,to):[{x,y}…]}, anim = characters.json의 animations, pose = 캐릭터의 pose|null.
export function stepPerson(person,elapsed,{geo,anim,pose=null,rand=Math.random,still=false}) {
  if (person.x===null || person.y===null) {
    const spot=geo.pick();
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
      if (roll<0.6) {
        const to=geo.pick();
        const path=geo.path({x:person.x,y:person.y},to).filter(point=>Math.hypot(point.x-person.x,point.y-person.y)>2 || point===to);
        if (path.length && Math.hypot(to.x-person.x,to.y-person.y)>=10) { startWalk(person,path); return person; }
        person.hold=between(REST_MS,rand);
      } else if (roll<0.8 && pose) {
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
