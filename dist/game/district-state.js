// 구역 위치와 방문 기록만 다루는 가벼운 모듈. 저장 검증(tower-db)과 XP 계산(character-progression)이
// 쓰므로 다른 게임 모듈을 불러오지 않는다. 행동과 장면은 districts.js에 있다.
import {DISTRICTS} from './district-data.js';
import {HIDDEN_DISTRICTS} from './hidden-districts.js';
import {GUILD_DISTRICTS} from './guild-districts.js';
import {VALTERA_DISTRICTS} from './valtera-districts.js';
import {ARDENA_DISTRICTS} from './ardena-districts.js';
import {MIRZAR_DISTRICTS} from './mirzar-districts.js';
import {SARAWA_DISTRICTS} from './sarawa-districts.js';
import {NEVRA_DISTRICTS} from './nevra-districts.js';
import {SVALEN_DISTRICTS} from './svalen-districts.js';

export const DISTRICT_FIRST_VISIT_XP = 10;
// 네 도시(종문성·노을쇠·돛나루·물버들뜰)의 길드 지부는 곁방처럼 따로 이동하지 않고 마을에서 바로 연다.
// 과거 저장의 구역 ID와 방문 경험치 호환을 위해 레거시 ID는 known에만 남겨 둔다.
export const ALL_DISTRICTS = Object.freeze([...DISTRICTS,...VALTERA_DISTRICTS,...ARDENA_DISTRICTS,...MIRZAR_DISTRICTS,...SARAWA_DISTRICTS,...NEVRA_DISTRICTS,...SVALEN_DISTRICTS,...HIDDEN_DISTRICTS]);
const known = new Set([...ALL_DISTRICTS.map(d => d.id), ...GUILD_DISTRICTS.map(d => d.id)]);

export function validDistrictPresence(tower) {
  return tower.district === undefined || known.has(tower.district);
}

export function exitDistrict(state) {
  if (state?.tower && Object.hasOwn(state.tower, 'district')) delete state.tower.district;
}

// 한 번이라도 들어가 본 구역. 첫 방문 XP와 지도 표시에 쓴다.
export function visitedDistricts(state) {
  const ids = new Set();
  for (const line of state?.log || []) {
    if (line?.role === 'system' && known.has(line.district?.id) && ['enter','trip'].includes(line.district.action)) ids.add(line.district.id);
  }
  return ids;
}
