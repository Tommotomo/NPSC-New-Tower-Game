import {facingOf} from './yard-people-core.js';

export const PORCH_SEATS = Object.freeze({
  L: {x:134, y:152, sit:true, label:'테이블 1 · 왼쪽'},
  C: {x:258, y:130, sit:true, label:'테이블 2 · 가운데'},
  R: {x:384, y:152, sit:true, label:'테이블 3 · 오른쪽'},
  G: {x:80, y:196, sit:false, label:'대문 앞'},
  F: {x:46, y:100, sit:false, label:'담장 너머'},
});
// 원본 276×106의 좌표를 2배로 표시한다. 아래 돌길에서 각 의자로 접근한다.
const ROAD = [[64,228],[64,192],[114,192]];
const ROUTES = {
  L:[...ROAD,[134,192],[134,152]],
  C:[...ROAD,[258,192],[258,130]],
  R:[...ROAD,[384,192],[384,152]],
  G:[...ROAD.slice(0,2),[80,196]],
  F:[[46,-12],[46,44],[46,100]],
};

// C는 화면 전용 자리다. 기존 저장의 L/R/G/F, 방문 횟수와 확률은 바꾸지 않는다.
// 쪽지·찻자리 손님을 함께 배정하여 의자 중복을 막는다. 넘친 손님은 상세 목록에 남긴다.
export function assignPorchSeats(actors) {
  const result=actors.map(actor=>({...actor,seatKey:null})), taken=new Set();
  const priority=a=>a.rare ? 0 : a.unmet || a.preferredSeat==='F' ? 1 : a.kind==='note' ? 2 : 3;
  const order=result.slice().sort((a,b)=>priority(a)-priority(b) || Number(b.active)-Number(a.active));
  for (const actor of order) {
    const preferred=actor.rare ? 'G' : actor.unmet || actor.preferredSeat==='F' ? 'F'
      : actor.kind==='note' ? 'G' : actor.preferredSeat;
    if (PORCH_SEATS[preferred] && !taken.has(preferred)) { actor.seatKey=preferred; taken.add(preferred); }
  }
  for (const actor of order) {
    if (actor.seatKey || actor.rare || actor.unmet || actor.preferredSeat==='F') continue;
    const seat=['L','C','R','G'].find(key=>!taken.has(key));
    if (seat) { actor.seatKey=seat; taken.add(seat); }
  }
  return result;
}
export const PORCH_WALK_SPEED = 42;
export const porchRoute = seat => (ROUTES[seat] || ROUTES.G).map(([x,y]) => ({x,y}));
const wait = rand => 3500 + rand()*4500;
const faceSeat = actor => Object.assign(actor, {face:PORCH_SEATS[actor.seat].sit ? 'downSide' : 'down', flip:false});
const mode = (actor, value) => { actor.mode=value; actor.frame=0; actor.frameMs=0; };

export function newPorchActor(key, seat, {delay=0, rand=Math.random}={}) {
  const route=porchRoute(seat);
  const actor={key, seat, ...route[0], phase:'enter', mode:'walk', face:'down', flip:false,
    frame:0, frameMs:0, delay, hold:wait(rand), path:route.slice(1), trail:[route[0]]};
  Object.assign(actor,facingOf(actor.path[0].x-actor.x,actor.path[0].y-actor.y));
  return actor;
}

export function leavePorch(actor) {
  if (actor.phase==='leave' || actor.phase==='gone') return;
  // 도착 도중 돌아가면 이미 걸어온 길만 되짚는다.
  actor.path=actor.phase==='enter' ? actor.trail.slice().reverse() : porchRoute(actor.seat).reverse();
  actor.phase='leave'; actor.delay=0;
  mode(actor,'walk');
}

export function movePorchSeat(actor, seat) {
  if (actor.seat===seat && actor.phase!=='leave') return;
  const from=porchRoute(actor.seat), to=porchRoute(seat);
  let common=0;
  while (common<Math.min(from.length,to.length) && from[common].x===to[common].x && from[common].y===to[common].y) common++;
  let segment=0, nearest=Infinity;
  for (let i=0;i<from.length-1;i++) {
    const a=from[i], b=from[i+1], dx=b.x-a.x, dy=b.y-a.y;
    const t=Math.max(0,Math.min(1,((actor.x-a.x)*dx+(actor.y-a.y)*dy)/(dx*dx+dy*dy)));
    const distance=Math.hypot(actor.x-a.x-t*dx,actor.y-a.y-t*dy);
    if (distance<nearest) { nearest=distance; segment=i; }
  }
  // 대문 앞 손님 순서가 바뀌어도 순간 이동하지 않고 같은 돌길로 자리를 옮긴다.
  actor.path=segment<common-1 ? to.slice(segment+1)
    : [...from.slice(Math.max(0,common-1),segment+1).reverse(),...to.slice(common)];
  actor.trail=[...from.slice(0,segment+1),{x:actor.x,y:actor.y}];
  actor.seat=seat; actor.phase='enter'; actor.delay=0;
  mode(actor,'walk');
}

function settle(actor, rand) {
  actor.phase='present'; actor.path=[]; actor.hold=wait(rand);
  mode(actor,'idle'); faceSeat(actor);
}

export function stepPorchActor(actor, elapsed, {animations, still=false, rand=Math.random}={}) {
  if (actor.phase==='gone') return actor;
  if (still) {
    if (actor.phase==='leave') { actor.phase='gone'; return actor; }
    Object.assign(actor,PORCH_SEATS[actor.seat]);
    actor.delay=0; settle(actor,rand);
    return actor;
  }
  if (actor.delay>0) { actor.delay=Math.max(0,actor.delay-elapsed); return actor; }
  if (actor.mode==='walk') {
    let distance=PORCH_WALK_SPEED*elapsed/1000;
    while (distance>0 && actor.path.length) {
      const next=actor.path[0], dx=next.x-actor.x, dy=next.y-actor.y, length=Math.hypot(dx,dy);
      if (length>0) Object.assign(actor,facingOf(dx,dy));
      if (length<=distance) {
        actor.x=next.x; actor.y=next.y; distance-=length; actor.path.shift();
        if (actor.phase==='enter') actor.trail.push({...next});
      } else { actor.x+=dx/length*distance; actor.y+=dy/length*distance; distance=0; }
    }
    if (!actor.path.length) {
      if (actor.phase==='leave') actor.phase='gone';
      else settle(actor,rand);
      return actor;
    }
  } else if (actor.mode==='idle') {
    actor.hold-=elapsed;
    if (actor.hold<=0) {
      const seat=PORCH_SEATS[actor.seat], choice=rand();
      if (choice<0.3 && !seat.sit) {
        // 앉은 손님은 의자에서 미끄러지지 않는다. 대문·담장 손님만 주변을 서성인다.
        // 두 대기 손님은 서로 바깥쪽으로 서성여 확대된 말풍선·이름표 사이 간격을 유지한다.
        actor.path=[{x:seat.x+(actor.seat==='F' ? -1 : 1)*(8+rand()*6), y:seat.y+(rand()*2-1)*4}];
        mode(actor,'walk');
      } else if (choice<0.55 && animations.act) {
        faceSeat(actor); mode(actor,'act');
      } else {
        if (seat.sit) faceSeat(actor);
        else { actor.face=rand()<0.6 ? 'downSide' : 'side'; actor.flip=rand()<0.5; }
        actor.hold=wait(rand);
      }
    }
  }
  const animation=animations[actor.mode] || animations.idle;
  actor.frameMs+=elapsed;
  while (actor.frameMs>=animation.durations[actor.frame]) {
    actor.frameMs-=animation.durations[actor.frame];
    actor.frame++;
    if (actor.frame>=animation.frames) {
      if (actor.mode==='act') { settle(actor,rand); break; }
      actor.frame=0;
    }
  }
  return actor;
}

export const PORCH_MOB_ANIMATIONS = Object.freeze({
  idle:{frames:1,durations:[1100]}, walk:{frames:3,durations:[150,150,150]},
});
