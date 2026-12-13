import {cityNpcs} from './cast-canon-data.js';

const byName = new Map(cityNpcs.map(person => [person.name,person]));
export const cityNpc = name => byName.get(name);

export function cityNpcHere(state,name) {
  const district = cityNpc(name)?.encounter.district;
  return Boolean(district && district === state.tower?.district && district.startsWith(state.place+'.'));
}

// 예전 세이브에는 성소에서 직접 등록한 만남만 있다. 다른 마을에서 같은 이름을
// 입력했거나 특급 편지를 부쳤다는 이유로 성소 안의 인물 기록을 열지 않는다.
export function metCityNpc(state,name) {
  const person = cityNpc(name);
  if (!person) return null;
  const town = person.encounter.district.split('.')[0];
  const met = state?.log?.some(line => line.role === 'system' && line.place === town &&
    (line.partyAction === 'meet' && line.person === name || line.cityEvent && line.people?.includes(name)));
  return met ? person : null;
}

// 쿠두니는 말로 답하지 않는다. 성소에서 만난 기록이 있으면 예전 세이브도 대사 없이 인연을 이어 간다.
export function kuduniRecognition(state,name) {
  return name==='쿠두니' && state?.player?.name==='오데트'
    ? '쿠두니는 자신에게 ‘작은 종’이라는 뜻의 이름을 지어 준 오데트를 한눈에 알아본다.' : '';
}
