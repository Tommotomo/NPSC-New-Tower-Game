import {facingOf} from './yard-people-core.js';

export const PORCH_SEATS = Object.freeze({
  L: {x:302, y:152, sit:true},
  R: {x:414, y:152, sit:true},
  G: {x:100, y:90, sit:false},
  F: {x:236, y:60, sit:false, clip:46},
});
const ROAD = [[100,-12],[100,65],[142,85],[150,120],[232,152]];
const ROUTES = {
  L:[...ROAD,[266,160],[302,152]],
  R:[...ROAD,[266,174],[414,174],[414,152]],
  G:[...ROAD.slice(0,2),[100,90]],
  F:[[-32,60],[236,60]], // 오른쪽 지붕 아래를 가로지르지 않고 담장 바깥 왼쪽 길로 온다.
};
export const PORCH_WALK_SPEED = 42;
export const porchRoute = seat => (ROUTES[seat] || ROUTES.G).map(([x,y]) => ({x,y}));
const wait = rand => 3500 + rand()*4500;
const faceSeat = actor => Object.assign(actor, {face:PORCH_SEATS[actor.seat].sit ? 'downSide' : 'down', flip:actor.seat==='R'});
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
      if (choice<0.3) {
        // 방석·대문·담장 주변만 잠깐 서성인다. 찻상이나 다른 손님 자리로 들어가지 않는다.
        actor.path=[{x:seat.x+(rand()<0.5 ? -1 : 1)*(8+rand()*6), y:seat.y+(seat.clip ? 0 : (rand()*2-1)*4)}];
        mode(actor,'walk');
      } else if (choice<0.55 && animations.act) {
        faceSeat(actor); mode(actor,'act');
      } else {
        actor.face=rand()<0.6 ? 'downSide' : 'side'; actor.flip=rand()<0.5;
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
