import {placeById} from './data.js';
import {CONTINENTS, CONTINENT_IDS, continentInfo, continentOf} from './continents-data.js';
import {worldTime} from './world-clock.js';
import {playResource, changePlayResource} from './play-resources.js';
import {healAllCompanions} from './party-health.js';
import {homeCitySpec} from './home-city.js';

// 원양 항로 및 외곽 대륙 순환 항로 정의.
// 각 대륙이 data.js(placeById)에 등록되는 시점에 해당 항로가 자동으로 활성화된다.
export const VOYAGE_ROUTES = Object.freeze([
  // --- 본대륙 ↔ 먼 대륙 직통 노선 (7개) ---
  Object.freeze({
    id: 'v.sumbi-blancfort',
    from: 'sumbi',
    to: 'blancfort',
    name: '서대양 정기선',
    vessel: '대형 원양 범선',
    kind: 'sea',
    ring: false,
    hours: 36,
    fare: 14,
    prose: '서대양 정기선의 굵은 돛이 바닷바람을 받아 부풀었다. 수평선 너머로 탑의 그림자가 가느다란 실처럼 사라지고, 사흘 가까운 항해 끝에 목적지 항구의 등대가 모습을 드러냈다.',
  }),
  Object.freeze({
    id: 'v.sumbi-havvik',
    from: 'sumbi',
    to: 'havvik',
    name: '북서 빙해선',
    vessel: '이중 선체 쇄빙 범선',
    kind: 'sea',
    ring: false,
    hours: 30,
    fare: 12,
    winterIcebreaker: true,
    prose: '북서쪽 차가운 해류를 타고 뱃머리가 흰 물보라를 갈랐다. 선원들이 갑판에 뜨거운 어묵국을 돌리는 사이, 짙은 해무 너머로 얼음 협만의 윤곽이 다가왔다.',
  }),
  Object.freeze({
    id: 'v.glimmer-vetria',
    from: 'glimmercove',
    to: 'vetria',
    name: '남서 화산 해류선',
    vessel: '소형 유리 상선',
    kind: 'sea',
    ring: false,
    hours: 24,
    fare: 10,
    prose: '따뜻한 남서 해류를 탄 소형 상선이 물결을 미끄러지듯 건넜다. 밤바다에 붉은 지평선 기운이 비칠 무렵, 유리 가마 불빛이 점점이 떠 있는 해안이 시야에 들어왔다.',
  }),
  Object.freeze({
    id: 'v.sunveil-tarkan',
    from: 'sunveil',
    to: 'tarkan',
    name: '소금 해협 대상선',
    vessel: '평저 대상선',
    kind: 'strait',
    ring: false,
    hours: 18,
    fare: 9,
    prose: '사막 끝 얕은 소금 해협을 평저 대상선이 천천히 가로질렀다. 뱃전에 튄 물방울이 마르자마자 하얀 소금꽃이 피었고, 해협 건너편에 돛수레 깃발이 바람에 흔들렸다.',
  }),
  Object.freeze({
    id: 'v.scale-bandar',
    from: 'scalemere',
    to: 'bandar-kaya',
    name: '동남 계절풍선',
    vessel: '향신료 무역선',
    kind: 'sea',
    ring: false,
    hours: 30,
    fare: 12,
    monsoonTailwind: true,
    prose: '동남 계절풍을 등에 업은 무역선이 짙은 습기와 꽃내음이 섞인 남쪽 바다로 나아갔다. 바닷물 빛깔이 차츰 청록빛 민물로 바뀌며 울창한 해안이 펼쳐졌다.',
  }),
  Object.freeze({
    id: 'v.scale-kaliska',
    from: 'scalemere',
    to: 'kaliska',
    name: '동북 해로선',
    vessel: '동북 교역 범선',
    kind: 'sea',
    ring: false,
    hours: 30,
    fare: 13,
    prose: '동북 해로의 차가운 물안개 사이로 은은한 연보랏빛 기운이 감돌기 시작했다. 선실 창밖 수정 풍경이 바람도 없이 맑게 울리며 목적지 해안이 가까워졌음을 알렸다.',
  }),
  Object.freeze({
    id: 'v.cloud-kaliska',
    from: 'cloudanchor',
    to: 'kaliska',
    name: '하늘 기류 뗏목',
    vessel: '뜬돌 마력 기류 뗏목',
    kind: 'air',
    ring: false,
    hours: 12,
    fare: 16,
    evenDayOnly: true,
    prose: '구름닻의 뜬돌과 네브라의 지맥 기류가 맞물린 날, 돛을 편 하늘 뗏목이 구름 바다 위를 단숨에 건넜다. 발밑으로 바다가 아득히 흐른 뒤 수정 등대 위로 사뿐히 내려앉았다.',
  }),

  // --- 외곽 대륙 순환 항로 (6개) ---
  Object.freeze({
    id: 'v.havvik-blancfort',
    from: 'havvik',
    to: 'blancfort',
    name: '서북 해로선',
    vessel: '북해 정기 상선',
    kind: 'sea',
    ring: true,
    hours: 24,
    fare: 11,
    prose: '북해의 서늘한 바람을 가르며 상선이 남북을 오갔다. 갑판 위로 날아든 바닷새들이 방향을 바꿀 즈음, 목적지 항구의 방파제가 모습을 드러냈다.',
  }),
  Object.freeze({
    id: 'v.blancfort-vetria',
    from: 'blancfort',
    to: 'vetria',
    name: '서남 연안 항로선',
    vessel: '연안 쾌속 범선',
    kind: 'sea',
    ring: true,
    hours: 20,
    fare: 10,
    prose: '햇살이 부서지는 서남 연안을 따라 쾌속 범선이 경쾌하게 미끄러졌다. 하루가 채 지나지 않아 다른 빛깔의 절벽과 항구 지붕들이 수평선 너머로 다가왔다.',
  }),
  Object.freeze({
    id: 'v.vetria-tarkan',
    from: 'vetria',
    to: 'tarkan',
    name: '남쪽 내해선',
    vessel: '내해 교역선',
    kind: 'sea',
    ring: true,
    hours: 22,
    fare: 10,
    prose: '잔잔한 남쪽 내해를 건너는 동안 선원들이 화산 도기와 소금 포대를 번갈아 점검했다. 맑은 물결 끝에 다음 대륙의 선착장이 선명히 보였다.',
  }),
  Object.freeze({
    id: 'v.kasbar-bandar',
    from: 'kasbar',
    to: 'bandar-kaya',
    name: '향신료·소금 해로선',
    vessel: '삼각 무역선',
    kind: 'sea',
    ring: true,
    hours: 26,
    fare: 11,
    prose: '건조한 사암 바람이 점차 눅눅한 열대 바다 공기로 바뀌었다. 무역선은 선창 가득 짐을 실은 채 계절풍에 기대어 목적지 포구로 들어섰다.',
  }),
  Object.freeze({
    id: 'v.bandar-kaliska',
    from: 'bandar-kaya',
    to: 'kaliska',
    name: '동쪽 대양선',
    vessel: '동양 원양선',
    kind: 'sea',
    ring: true,
    hours: 32,
    fare: 13,
    prose: '동쪽의 넓은 바다를 가로지르며 열대의 습한 밤하늘과 북방의 안개 낀 해역이 차례로 바뀌었다. 긴 항해 끝에 항구의 등불이 수평선에 떠올랐다.',
  }),
  Object.freeze({
    id: 'v.kaliska-havvik',
    from: 'kaliska',
    to: 'havvik',
    name: '북빙해 쇄빙선',
    vessel: '극지 쇄빙 교역선',
    kind: 'sea',
    ring: true,
    hours: 36,
    fare: 15,
    winterIcebreaker: true,
    prose: '유빙이 떠다니는 북빙해를 쇄빙선의 단단한 뱃머리가 묵직하게 밀고 나아갔다. 차가운 밤하늘 아래 빛줄기가 흔들리는 가운데 항구의 깃발이 시야에 들어왔다.',
  }),
]);

export const voyageRouteById = Object.freeze(Object.fromEntries(VOYAGE_ROUTES.map(r => [r.id, r])));
const VALID_CONTINENT_SET = new Set(CONTINENT_IDS);

export function initialVoyageState() {
  return {
    visitedContinents: ['tower'],
    totalVoyages: 0,
    lastNewspaperDay: 0,
    donatedBooks: [],
  };
}

export function validVoyageState(voyage) {
  if (voyage === undefined) return true;
  if (!voyage || typeof voyage !== 'object' || Array.isArray(voyage)) return false;
  if (!Array.isArray(voyage.visitedContinents) || !voyage.visitedContinents.length) return false;
  if (!voyage.visitedContinents.every(id => typeof id === 'string' && VALID_CONTINENT_SET.has(id))) return false;
  if (!Number.isSafeInteger(voyage.totalVoyages) || voyage.totalVoyages < 0) return false;
  if (!Number.isSafeInteger(voyage.lastNewspaperDay) || voyage.lastNewspaperDay < 0) return false;
  if (!Array.isArray(voyage.donatedBooks) || !voyage.donatedBooks.every(id => typeof id === 'string' && id.length > 0 && id.length <= 120)) return false;
  return true;
}

export function restoreVoyageState(state) {
  if (!validVoyageState(state.voyage) || !state.voyage) {
    state.voyage = initialVoyageState();
  }
  const here = continentOf(state.place);
  if (!state.voyage.visitedContinents.includes(here)) {
    state.voyage.visitedContinents.push(here);
  }
  for (const id of state.visited || []) {
    const c = continentOf(id);
    if (!state.voyage.visitedContinents.includes(c)) state.voyage.visitedContinents.push(c);
  }
  return state.voyage;
}

export function noteContinentVisit(state, placeId) {
  const voyage = restoreVoyageState(state);
  const c = continentOf(placeId);
  if (!voyage.visitedContinents.includes(c)) voyage.visitedContinents.push(c);
}

export function routeDestination(route, fromPlace) {
  if (!route) return null;
  if (route.from === fromPlace) return route.to;
  if (route.to === fromPlace) return route.from;
  return null;
}

export function voyageQuote(state, route, fromPlace = state?.place) {
  const to = routeDestination(route, fromPlace);
  if (!to || !placeById[to]) return null;
  const time = state?.clock ? worldTime(state) : {month: 6, day: 1, hour: 8};
  const winter = time.month >= 11 || time.month <= 4;
  const monsoon = time.month >= 6 && time.month <= 9;

  let hours = route.hours;
  let fare = route.fare;
  const notes = [];

  if (route.winterIcebreaker && winter) {
    hours = route.id === 'v.sumbi-havvik' ? 48 : 44;
    fare = Math.round(fare * 1.5);
    notes.push('겨울 쇄빙선 운항');
  } else if (route.winterIcebreaker) {
    notes.push('백야철 직항');
  }

  if (route.monsoonTailwind && monsoon) {
    hours = Math.max(12, hours - 6);
    notes.push('우기 순풍 단축');
  }

  // 원양 항구 주거 도시 혜택(하브비크·블랑포르·칼리스카): 원양 항로 배표 15% 할인
  const homeSpec = homeCitySpec(state);
  if (homeSpec?.perkKind === 'voyage-discount') {
    fare = Math.max(1, Math.floor(fare * 0.85));
    notes.push(`${homeSpec.cityName} 거처 할인`);
  }

  let blocked = null;
  if (route.evenDayOnly && time.day % 2 !== 0) {
    blocked = '하늘 기류는 짝수 일차에만 열린다. 하루 뒤 다시 출항할 수 있어.';
  } else if ((state?.field?.coins ?? 0) < fare) {
    blocked = `배표가 모자라다 (필요 동화 ${fare}닢 · 보유 ${state?.field?.coins ?? 0}닢).`;
  }

  const destPlace = placeById[to];
  const destContinent = continentInfo(continentOf(to));
  const destTitle = destContinent.id === 'tower'
    ? destPlace.name
    : `${destContinent.name} · ${destPlace.name}`;

  return {
    route,
    from: fromPlace,
    to,
    toName: destPlace.name,
    toContinent: destContinent,
    hours,
    minutes: hours * 60,
    fare,
    notes,
    blocked,
    label: `${route.name}으로 ${destTitle}에 출항한다 (${hours}시간 · ${fare}닢)`,
  };
}

export function availableVoyages(state, fromPlace = state?.place) {
  if (!fromPlace) return [];
  const quotes = [];
  for (const route of VOYAGE_ROUTES) {
    const to = routeDestination(route, fromPlace);
    if (!to || !placeById[to]) continue;
    const q = voyageQuote(state, route, fromPlace);
    if (q) quotes.push(q);
  }
  return quotes;
}

export function findVoyageRoute(state, destination, fromPlace = state?.place) {
  return availableVoyages(state, fromPlace).find(q => q.to === destination || q.route.id === destination) || null;
}

// 선상 휴식: 원양 항해 중 HP·MP 100% 회복, 동행 동료 부상 회복, 환경 피로 초기화
export function applyOnboardRecovery(state) {
  const hp = playResource(state, 'hp');
  if (hp.maximum != null && hp.current != null && hp.current < hp.maximum) {
    changePlayResource(state, 'hp', hp.maximum - hp.current);
  }
  const mp = playResource(state, 'mp');
  if (mp.maximum != null && mp.current != null && mp.current < mp.maximum) {
    changePlayResource(state, 'mp', mp.maximum - mp.current);
  }
  healAllCompanions(state);
  if (state?.tower?.npcTrail) {
    state.tower.npcTrail.fatigue = 0;
    state.tower.npcTrail.wet = 0;
    state.tower.npcTrail.wind = 0;
  }
}

export function voyageActions(state) {
  const quotes = availableVoyages(state);
  return quotes.map(quote => {
    const noteSuffix = quote.notes.length ? ` · ${quote.notes.join(', ')}` : '';
    const destDesc = placeById[quote.to]?.description || '';
    return {
      id: `voyage:${quote.route.id}:${quote.to}`,
      label: quote.label,
      people: [],
      fieldUtility: true,
      voyageTo: quote.to,
      voyageMeta: {
        routeId: quote.route.id,
        from: quote.from,
        to: quote.to,
        hours: quote.hours,
        fare: quote.fare,
      },
      travelMinutes: quote.minutes,
      blocked: quote.blocked || undefined,
      invitation: `${quote.route.name}(${quote.route.vessel})이 출항을 기다리고 있다.${noteSuffix}`,
      prose: `${quote.route.prose}\n\n${destDesc}`,
      dialogue: [],
      receipt: `${placeById[quote.from].name} → ${quote.toName} (${quote.route.name} · ${quote.hours}시간 · 동화 ${quote.fare}닢${noteSuffix}) · 선상 휴식으로 체력·마력 회복`,
      applyField(next) {
        if ((next.field?.coins ?? 0) < quote.fare) throw Error(`배표가 모자라다 (필요 동화 ${quote.fare}닢).`);
        next.field.coins -= quote.fare;
        applyOnboardRecovery(next);
        const v = restoreVoyageState(next);
        v.totalVoyages += 1;
        noteContinentVisit(next, quote.to);
      },
    };
  });
}

export {CONTINENTS};
