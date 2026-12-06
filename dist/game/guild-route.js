// 행선지 적기의 가벼운 판정. 전투 모듈(위기 철수 구조비)이 불러 쓰므로 다른 게임 모듈을 거의 불러오지 않는다.
import {placeById} from './data.js';

// 적어 둔 행선지 길 위에 있는지. 탑 층을 적었다면 그 층까지 오르는 길(1층~그 층)을 모두 덮는다.
export function guildRouteCovers(state, place = state?.place) {
  const route = state?.field?.guild?.route;
  if (!route || typeof route.to !== 'string' || !placeById[route.to] || !placeById[place]) return false;
  if (route.to === place) return true;
  const target = placeById[route.to].towerFloor, here = placeById[place].towerFloor;
  return Number.isInteger(target) && Number.isInteger(here) && here >= 1 && here <= target;
}
