import {placeById} from './data.js';
import {canEnterFloor} from './tower-db.js';
import {visibleExits} from './place-access.js';

function returnGate(line) {
  return line.role==='system' && (line.relicGateName || line.npcService?.kind==='route-home');
}

export function travelExits(state,from=state.place,returnGates=null) {
  const place=placeById[from];
  if (!place?.towerFloor || place.exits.includes('tower0')) return visibleExits(state,from);
  const unlocked=returnGates ? returnGates.has(from) : state.log?.some(line=>line.place===from && returnGate(line));
  return unlocked ? [...place.exits,'tower0'] : place.exits;
}

export function visitedTravelRoute(state,destination) {
  if (destination===state.place || !state.visited?.includes(destination)) return [];
  const visited=new Set(state.visited);
  const gates=new Set((state.log || []).filter(returnGate).map(line=>line.place));
  const previous=new Map([[state.place,null]]);
  const queue=[state.place];
  for (let cursor=0;cursor<queue.length;cursor++) {
    const from=queue[cursor];
    for (const next of travelExits(state,from,gates)) {
      if (!visited.has(next) || previous.has(next)) continue;
      const floor=placeById[next].towerFloor;
      if (Number.isInteger(floor) && !canEnterFloor(state,floor).ok) continue;
      previous.set(next,from);
      if (next===destination) {
        const route=[];
        for (let at=next;at!==null;at=previous.get(at)) route.push(at);
        return route.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

// 「/이동 장소」 명령이 쓰는 길: 지도에 이어진 길이면 가 보지 않은 곳도 지나간다.
// 숨은 길(visibleExits)과 입장 조건이 걸린 탑 층은 그대로 막힌다.
export function commandTravelRoute(state,destination) {
  if (destination===state.place || !placeById[destination]) return [];
  const gates=new Set((state.log || []).filter(returnGate).map(line=>line.place));
  const previous=new Map([[state.place,null]]);
  const queue=[state.place];
  for (let cursor=0;cursor<queue.length;cursor++) {
    const from=queue[cursor];
    for (const next of travelExits(state,from,gates)) {
      if (previous.has(next) || !placeById[next]) continue;
      const floor=placeById[next].towerFloor;
      if (Number.isInteger(floor) && !canEnterFloor(state,floor).ok) continue;
      previous.set(next,from);
      if (next===destination) {
        const route=[];
        for (let at=next;at!==null;at=previous.get(at)) route.push(at);
        return route.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}
