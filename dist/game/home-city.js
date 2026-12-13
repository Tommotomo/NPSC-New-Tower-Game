// 플레이어 캐릭터의 주거 도시(거처) 핵심 규칙.
// 기획: HOME-CITY-PLAN.md (H1~H7).
// 순환 참조를 피하기 위해 town-standing.js·field-kit.js·town-inns.js를 여기서 부르지 않고,
// 필요한 정보(평판 단계 등)는 호출부에서 받거나 home-city-data.js만 공유한다.

import {profileExcerpt} from './model-limits.js';
import {
  HOME_CITIES,
  HOME_CITY_IDS,
  HOME_CITY_LIST,
  HOME_CITY_SET,
  HOME_ENHANCE_DISCOUNT_CAP,
  HOME_ENHANCE_DISCOUNT_RATE,
  HOME_MOVE_COOLDOWN_DAYS,
  HOME_MOVE_COOLDOWN_MINUTES,
  HOME_MOVE_COST,
  HOME_NEIGHBOR_DINNER_COOLDOWN_DAYS,
  HOME_SHOP_DISCOUNT_CAP,
  HOME_SHOP_DISCOUNT_RATE,
  HOME_STANDING_BONUS,
  HOMECOMING_AWAY_MINUTES,
} from './home-city-data.js';
import {placeById} from './data.js';
import {adventureDay} from './world-clock.js';
import {travellingParty} from './party.js';
import {activeCat, BOND_MAX, catBond, playBondGain} from './cats.js';
import {formatMoney} from './currency.js';

export {
  HOME_CITIES,
  HOME_CITY_IDS,
  HOME_CITY_LIST,
  HOME_CITY_SET,
  HOME_MOVE_COOLDOWN_DAYS,
  HOME_MOVE_COOLDOWN_MINUTES,
  HOME_MOVE_COST,
  HOME_STANDING_BONUS,
  HOMECOMING_AWAY_MINUTES,
};

const DAY_MINUTES = 24 * 60;
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

export const HOME_DWELLING_MAX = 80;
export const HOME_DETAIL_MODEL_LIMIT = 500;

// ------------------------------------------------------------------ 검증 · 저장

export function readHomeCity(value, {affiliation = null, enforceCreationRule = false} = {}) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') throw Error('주거 도시를 다시 골라 줘.');
  const id = value.trim();
  if (!id) return null;
  if (!HOME_CITY_SET.has(id)) throw Error('주거 도시를 다시 골라 줘.');
  if (enforceCreationRule && HOME_CITIES[id].requiresCanaan && affiliation?.group !== 'canaan') {
    throw Error('약속의 땅은 가나안 간부로 시작하거나 플레이 중 발견한 뒤에 주거 도시로 정할 수 있어.');
  }
  return id;
}

export function readHomeDwelling(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('거처 이름 항목에는 글을 적어 줘.');
  const text = value.trim();
  if (text.length > HOME_DWELLING_MAX) throw Error(`거처 이름은 ${HOME_DWELLING_MAX}자 안으로 적어 줘.`);
  return text;
}

export function readHomeDetail(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('거처 설정 항목에는 글을 적어 줘.');
  return value.trim();
}

function playerOf(stateOrPlayer) {
  if (!plain(stateOrPlayer)) return null;
  return plain(stateOrPlayer.player) ? stateOrPlayer.player : stateOrPlayer;
}

export function homeCustomDwelling(stateOrPlayer) {
  const raw = playerOf(stateOrPlayer)?.homeDwelling;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function homeDwellingDetail(stateOrPlayer) {
  const raw = playerOf(stateOrPlayer)?.homeDetail;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function hasCustomHomeDwelling(stateOrPlayer) {
  return Boolean(homeCustomDwelling(stateOrPlayer) || homeDwellingDetail(stateOrPlayer));
}

export function homeDwellingName(stateOrPlayer, spec = null) {
  const custom = homeCustomDwelling(stateOrPlayer);
  if (custom) return custom;
  if (homeDwellingDetail(stateOrPlayer)) return '내 거처';
  const resolved = spec || (typeof stateOrPlayer === 'string' ? HOME_CITIES[stateOrPlayer] : homeCitySpec(stateOrPlayer));
  return resolved?.dwelling || '';
}

export function initialHomeState(city = null, elapsedMinutes = 0) {
  const validCity = city && HOME_CITY_SET.has(city) ? city : null;
  return {
    city: validCity,
    settledAt: validCity ? (whole(elapsedMinutes) ? elapsedMinutes : 0) : null,
    lastAwayAt: null,
    lastRestDay: null,
    morningBuff: null,
    lastHomecomingDay: null,
    lastPetRestWeek: null,
    lastDinnerDay: null,
    invitedCompanions: [],
  };
}

export function restoreHomeState(state) {
  if (!plain(state)) return;
  if (plain(state.player)) {
    if (!Object.hasOwn(state.player, 'homeCity')) state.player.homeCity = null;
    if (!Object.hasOwn(state.player, 'homeDwelling')) state.player.homeDwelling = '';
    if (!Object.hasOwn(state.player, 'homeDetail')) state.player.homeDetail = '';
  }
  const city = typeof state.player?.homeCity === 'string' && HOME_CITY_SET.has(state.player.homeCity)
    ? state.player.homeCity
    : null;
  if (!plain(state.home)) {
    state.home = initialHomeState(city, state.clock?.elapsedMinutes ?? 0);
    return;
  }
  const h = state.home;
  if (!Object.hasOwn(h, 'city')) h.city = city;
  if (city !== null && h.city === null) h.city = city;
  if (!Object.hasOwn(h, 'settledAt')) h.settledAt = h.city ? 0 : null;
  if (!Object.hasOwn(h, 'lastAwayAt')) h.lastAwayAt = null;
  if (!Object.hasOwn(h, 'lastRestDay')) h.lastRestDay = null;
  if (!Object.hasOwn(h, 'morningBuff')) h.morningBuff = null;
  if (!Object.hasOwn(h, 'lastHomecomingDay')) h.lastHomecomingDay = null;
  if (!Object.hasOwn(h, 'lastPetRestWeek')) h.lastPetRestWeek = null;
  if (!Object.hasOwn(h, 'lastDinnerDay')) h.lastDinnerDay = null;
  if (!Array.isArray(h.invitedCompanions)) h.invitedCompanions = [];
}

function validMorningBuff(buff) {
  if (buff === null) return true;
  return plain(buff)
    && whole(buff.day)
    && whole(buff.fatigue) && buff.fatigue <= 4
    && whole(buff.wet) && buff.wet <= 4
    && whole(buff.wind) && buff.wind <= 4
    && whole(buff.campBonus) && buff.campBonus <= 10;
}

export function validHomeState(state) {
  const h = state?.home;
  if (h === undefined) return true;
  if (!plain(h)) return false;
  if (!(h.city === null || (typeof h.city === 'string' && HOME_CITY_SET.has(h.city)))) return false;
  const profileCity = state?.player?.homeCity ?? null;
  if (h.city !== profileCity) return false;
  for (const key of ['settledAt', 'lastAwayAt', 'lastRestDay', 'lastHomecomingDay', 'lastPetRestWeek', 'lastDinnerDay']) {
    if (!(h[key] === null || whole(h[key]))) return false;
  }
  if (!validMorningBuff(h.morningBuff)) return false;
  if (!Array.isArray(h.invitedCompanions)) return false;
  return h.invitedCompanions.every(name => typeof name === 'string' && name.trim().length > 0 && name.length <= 48);
}

// ------------------------------------------------------------------ 조회

export function homeCityId(state) {
  const id = state?.home?.city ?? state?.player?.homeCity ?? null;
  return typeof id === 'string' && HOME_CITY_SET.has(id) ? id : null;
}

export function homeCitySpec(stateOrId) {
  const id = typeof stateOrId === 'string' ? stateOrId : homeCityId(stateOrId);
  return id && HOME_CITY_SET.has(id) ? HOME_CITIES[id] : null;
}

export function isHomeCity(state, placeId = state?.place) {
  const home = homeCityId(state);
  return Boolean(home && home === placeId);
}

export function isAtHomeCity(state) {
  return isHomeCity(state, state?.place);
}

export function homeStandingBonus(state, town = state?.place) {
  return isHomeCity(state, town) ? HOME_STANDING_BONUS : 0;
}

export function activeMorningBuff(state) {
  const buff = state?.home?.morningBuff;
  if (!buff || !state?.clock) return null;
  const today = adventureDay(state.clock);
  if (buff.day !== today) return null;
  if (buff.fatigue <= 0 && buff.wet <= 0 && buff.wind <= 0 && buff.campBonus <= 0) return null;
  return buff;
}

export function morningBuffSummary(state) {
  const buff = activeMorningBuff(state);
  if (!buff) return '';
  const parts = [];
  if (buff.fatigue > 0) parts.push(`환경 피로 경감 ×${buff.fatigue}`);
  if (buff.wet > 0) parts.push(`젖음 방어 ×${buff.wet}`);
  if (buff.wind > 0) parts.push(`바람 방어 ×${buff.wind}`);
  if (buff.campBonus > 0) parts.push(`야영 식사 +${buff.campBonus}`);
  return parts.length ? `집밥의 여운 (${parts.join(' · ')})` : '';
}

// ------------------------------------------------------------------ 거처 무료 휴식 · 혜택

export function homeDwellingInn(state) {
  if (!isAtHomeCity(state)) return null;
  const spec = homeCitySpec(state);
  if (!spec) return null;
  const customized = hasCustomHomeDwelling(state);
  const dwelling = homeDwellingName(state, spec);
  const detail = homeDwellingDetail(state);
  const flavor = customized
    ? (detail || `${spec.cityName}에 마련한 내 거처(${dwelling}). 익숙한 공간에서 편히 쉴 수 있다.`)
    : spec.flavor;
  const prose = customized
    ? `${spec.cityName}의 내 거처(${dwelling})로 돌아와 익숙한 공간에서 편히 몸을 눕혔다. 밤새 깊이 잠든 뒤, 다음 날 {wake}에 개운하게 눈을 떴다.`
    : spec.prose;
  return {
    id: 'home.' + spec.id,
    place: spec.id,
    name: dwelling,
    price: 0,
    isHome: true,
    flavor,
    prose,
    perkTitle: spec.perkTitle,
    perkSummary: spec.perkSummary,
  };
}

export function homePerksForState(state, basePerks = {}) {
  if (!isAtHomeCity(state)) return basePerks;
  const spec = homeCitySpec(state);
  if (!spec) return basePerks;
  const tag = {name: `${spec.cityName} 단골`, stage: '주거 도시'};
  const shopBuyDiscountRate = Math.min(HOME_SHOP_DISCOUNT_CAP, (basePerks.shopBuyDiscountRate || 0) + HOME_SHOP_DISCOUNT_RATE);
  const extraEnhance = spec.perkKind === 'free-repair' ? 0.05 : 0;
  const enhanceDiscountRate = Math.min(HOME_ENHANCE_DISCOUNT_CAP, (basePerks.enhanceDiscountRate || 0) + HOME_ENHANCE_DISCOUNT_RATE + extraEnhance);
  const herbCraft = spec.perkKind === 'herb-craft' ? 1 : 0;
  const craftDailyBonus = (basePerks.craftDailyBonus || 0) + herbCraft;
  const craftBonusUsed = basePerks.craftBonusUsed || 0;
  const craftBonusRemaining = Math.max(0, craftDailyBonus - craftBonusUsed);
  return {
    ...basePerks,
    shopBuyDiscountRate,
    shopBuyBy: basePerks.shopBuyBy || tag,
    enhanceDiscountRate,
    enhanceBy: basePerks.enhanceBy || tag,
    craftDailyBonus,
    craftBonusRemaining,
    craftBy: basePerks.craftBy || (herbCraft ? {name: `${spec.cityName} 약초방`, stage: '주거 도시'} : null),
    homeFreeRepair: spec.perkKind === 'free-repair',
    homeCityPerk: {
      id: spec.id,
      cityName: spec.cityName,
      dwelling: homeDwellingName(state, spec),
      detail: homeDwellingDetail(state),
      perkTitle: spec.perkTitle,
      perkSummary: spec.perkSummary,
      freeRepair: spec.perkKind === 'free-repair',
    },
  };
}

export function isHomeFreeRepair(state) {
  if (!isAtHomeCity(state)) return false;
  return homeCitySpec(state)?.perkKind === 'free-repair';
}

// 주거 도시 특색 이동 시간 단축 (돛나루 -20%, 네갈래 출발 -15%, 바람말 목초지 인접 -30%)
export function homeTravelSavedMinutes(state, from, to, baseMinutes) {
  const home = homeCityId(state);
  if (!home || !(baseMinutes >= 5)) return 0;
  const spec = HOME_CITIES[home];
  if (!spec) return 0;
  if (spec.perkKind === 'travel-speed' && (from === 'sailport' || to === 'sailport')) {
    return Math.max(1, Math.round(baseMinutes * 0.20));
  }
  if (spec.perkKind === 'crossroads-speed' && from === home) {
    return Math.max(1, Math.round(baseMinutes * 0.15));
  }
  if (spec.perkKind === 'nomad-speed') {
    const pair = (from === 'windmane' && (to === 'orchardfold' || to === 'sunveil'))
      || (to === 'windmane' && (from === 'orchardfold' || from === 'sunveil'));
    if (pair) return Math.max(1, Math.round(baseMinutes * 0.30));
  }
  if (spec.perkKind === 'raft-speed' && (from === 'tamarang' || to === 'tamarang')) {
    return Math.max(1, Math.round(baseMinutes * 0.30));
  }
  return 0;
}

// 이동 시 부재 시각 기록. 주거 도시를 떠날 때 lastAwayAt을 남기고, 타지 이동 중에는 유지한다.
export function noteHomeMovement(state, fromPlace, toPlace) {
  const home = homeCityId(state);
  if (!home || !state?.home) return;
  const now = state.clock?.elapsedMinutes ?? 0;
  if (fromPlace === home && toPlace !== home && state.home.lastAwayAt === null) {
    state.home.lastAwayAt = now;
  }
}

export function awayMinutesFromHome(state) {
  const awayAt = state?.home?.lastAwayAt;
  if (awayAt == null) return 0;
  const now = state.clock?.elapsedMinutes ?? 0;
  return Math.max(0, now - awayAt);
}

export function homecomingPending(state) {
  if (!isAtHomeCity(state) || state.pendingReply) return false;
  if (awayMinutesFromHome(state) < HOMECOMING_AWAY_MINUTES) return false;
  const today = state.clock ? adventureDay(state.clock) : 0;
  return state.home?.lastHomecomingDay !== today;
}

// 거처 휴식(applyInnStay) 직후 호출한다. nextDay는 기상 후 날짜(하루 뒤)다.
export function applyHomeRestBonuses(state, {wakeDay} = {}) {
  if (!isAtHomeCity(state)) return {notes: [], focusGranted: false, dinnerPeople: []};
  restoreHomeState(state);
  const spec = homeCitySpec(state);
  const day = Number.isInteger(wakeDay) ? wakeDay : adventureDay(state.clock);
  const notes = [];
  let focusGranted = false;
  const dinnerPeople = [];

  state.home.lastRestDay = day;
  if (awayMinutesFromHome(state) < HOMECOMING_AWAY_MINUTES) {
    state.home.lastAwayAt = null;
  }

  // 하루 1회 출발 버프: 집밥의 여운
  const isNewDay = state.home.morningBuff?.day !== day;
  if (isNewDay) {
    const buff = {
      day,
      fatigue: ['resist-fatigue', 'resist-cold', 'cleanse-ward'].includes(spec.perkKind) ? 2 : 1,
      wet: spec.perkKind === 'resist-wet' ? 1 : 0,
      wind: spec.perkKind === 'resist-wind' ? 1 : 0,
      campBonus: spec.perkKind === 'camp-ember' ? 2 : 0,
    };
    state.home.morningBuff = buff;
    const extras = [];
    if (buff.fatigue > 1) extras.push(`환경 피로 ×${buff.fatigue}`);
    else extras.push('환경 피로 1회 경감');
    if (buff.wet > 0) extras.push('젖음 1회 방어');
    if (buff.wind > 0) extras.push('바람 피로 1회 방어');
    if (buff.campBonus > 0) extras.push(`야영 식사 +${buff.campBonus}`);
    notes.push(`집밥의 여운 (${extras.join(' · ')})`);
  }

  // 도시별 즉발 거처 휴식 혜택
  if (spec.perkKind === 'morning-bread') {
    const breadId = 'item.bellgate.halfmoon-bread';
    if ((state.items?.[breadId] || 0) === 0) {
      state.items[breadId] = 1;
      notes.push('아침 보리빵 · 반달표 빵 1개 챙김');
    }
  } else if (spec.perkKind === 'morning-fruit') {
    const fruitId = 'item.npc.dry-fruit';
    if ((state.items?.[fruitId] || 0) === 0) {
      state.items[fruitId] = 1;
      notes.push('과수원 꾸러미 · 마른 과일 1개 챙김');
    }
  } else if (['cleanse-mp', 'tea-focus', 'underground-focus', 'scholar-focus'].includes(spec.perkKind)) {
    if (state.field) {
      focusGranted = !state.field.focused;
      state.field.focused = true;
      notes.push(focusGranted ? `${spec.perkTitle} · 다음 판정 집중(+1)` : `${spec.perkTitle} · 집중 유지`);
    }
  } else if (spec.perkKind === 'cleanse-ward') {
    const trail = state.tower?.npcTrail;
    if (trail) {
      trail.fatigue = 0;
      trail.wet = 0;
      trail.wind = 0;
      trail.stickyFloor = null;
      trail.hazardFloor = null;
    }
    notes.push('회복자 마을 요양 · 모든 환경 상태 정화');
  } else if (spec.perkKind === 'neighbor-dinner') {
    const companions = travellingParty(state);
    const canDinner = companions.length > 0 && (state.home.lastDinnerDay === null || (day - state.home.lastDinnerDay) >= HOME_NEIGHBOR_DINNER_COOLDOWN_DAYS);
    if (canDinner) {
      state.home.lastDinnerDay = day;
      dinnerPeople.push(...companions);
      notes.push(`이웃 반찬 한 상 · ${companions.join('·')}와 따뜻한 식사`);
    }
  }

  // 주 1회 동행 펫 거처 휴식 정 보너스 (성격별 친화 속도 적용)
  const cat = activeCat(state);
  const week = Math.floor(day / 7);
  if (cat && state.home.lastPetRestWeek !== week) {
    state.home.lastPetRestWeek = week;
    const rec = state.tower?.cats?.owned?.find(r => r.id === cat.id);
    const before = rec ? catBond(state, cat.id) : BOND_MAX;
    if (rec && before < BOND_MAX) {
      const added = Math.min(playBondGain(cat), BOND_MAX - before);
      rec.points += added;
      notes.push(`거처 휴식 · ${cat.name} 정 +${added} (${catBond(state, cat.id)}/${BOND_MAX})`);
    }
  }

  return {notes, focusGranted, dinnerPeople};
}

// 탑 이동 시 환경 피로 경감 (recordNpcFloorPassage에서 호출)
export function homePassageRelief(state, exposure) {
  const buff = activeMorningBuff(state);
  if (!buff || !exposure) return null;
  if (exposure.wet > 0 && buff.wet > 0) {
    exposure.wet = Math.max(0, exposure.wet - 1);
    buff.wet -= 1;
    return '바닷바람 방습 손질 · 젖음 경감';
  }
  if (exposure.wind > 0 && buff.wind > 0) {
    exposure.wind = Math.max(0, exposure.wind - 1);
    buff.wind -= 1;
    return '바람막이 단속 · 바람 피로 경감';
  }
  if (exposure.fatigue > 0 && buff.fatigue > 0) {
    exposure.fatigue = Math.max(0, exposure.fatigue - 1);
    buff.fatigue -= 1;
    return '집밥의 여운 · 환경 피로 경감';
  }
  return null;
}

export function homeCampMealBonus(state) {
  const buff = activeMorningBuff(state);
  return buff?.campBonus || 0;
}

// ------------------------------------------------------------------ 정착 · 이사 · 해제 (턴 미소모)

export function settleHomeState(state, placeId = state?.place, {standingLevel = 0} = {}) {
  if (!HOME_CITY_SET.has(placeId)) return {ok: false, reason: '주거 도시로 정할 수 없는 곳이야.'};
  if (state?.pendingReply) return {ok: false, reason: '진행 중인 장면을 먼저 마쳐 줘.'};
  if (state?.place !== placeId) return {ok: false, reason: `${HOME_CITIES[placeId].cityName}에 직접 머물러야 거처를 정할 수 있어.`};
  const current = homeCityId(state);
  if (current === placeId) return {ok: false, reason: '이미 이곳이 주거 도시야.'};
  const now = state.clock?.elapsedMinutes ?? 0;
  const settledAt = state.home?.settledAt ?? null;
  const firstSettle = current === null && settledAt === null;
  if (!firstSettle && settledAt !== null && (now - settledAt) < HOME_MOVE_COOLDOWN_MINUTES) {
    const leftDays = Math.max(1, Math.ceil((HOME_MOVE_COOLDOWN_MINUTES - (now - settledAt)) / DAY_MINUTES));
    return {ok: false, reason: `이사한 지 얼마 안 됐어. ${leftDays}일 뒤에 다시 옮길 수 있어.`};
  }
  if (!firstSettle && standingLevel < 1) {
    return {ok: false, reason: `${HOME_CITIES[placeId].cityName}에서 ‘얼굴을 앎’ 평판이 된 뒤에 이사할 수 있어.`};
  }
  const cost = firstSettle ? 0 : HOME_MOVE_COST;
  const coins = state.field?.coins ?? 0;
  if (coins < cost) {
    return {ok: false, reason: `이사 비용 ${formatMoney(cost)}이 부족해 (보유 ${formatMoney(coins)}).`};
  }
  return {ok: true, firstSettle, cost, spec: HOME_CITIES[placeId]};
}

export function settleHomeCity(state, placeId = state?.place, {standingLevel = 0} = {}) {
  const check = settleHomeState(state, placeId, {standingLevel});
  if (!check.ok) return check;
  restoreHomeState(state);
  const now = state.clock?.elapsedMinutes ?? 0;
  if (check.cost > 0) state.field.coins -= check.cost;
  const prevId = state.home.city;
  state.player.homeCity = placeId;
  state.home.city = placeId;
  state.home.settledAt = now;
  state.home.lastAwayAt = null;
  if (!state.discovered.includes(placeId)) state.discovered.push(placeId);
  const spec = check.spec;
  const dwelling = homeDwellingName(state, spec);
  const note = check.firstSettle
    ? `${spec.cityName}의 「${dwelling}」에 첫 거처를 정했다.`
    : `${prevId ? HOME_CITIES[prevId].cityName + '에서 ' : ''}${spec.cityName}의 「${dwelling}」로 이사했다 (${formatMoney(check.cost)} 사용).`;
  return {ok: true, firstSettle: check.firstSettle, cost: check.cost, spec, dwelling, note};
}

export function leaveHomeState(state) {
  if (state?.pendingReply) return {ok: false, reason: '진행 중인 장면을 먼저 마쳐 줘.'};
  const current = homeCityId(state);
  if (!current) return {ok: false, reason: '정해 둔 주거 도시가 없어.'};
  return {ok: true, spec: HOME_CITIES[current]};
}

export function leaveHomeCity(state) {
  const check = leaveHomeState(state);
  if (!check.ok) return check;
  restoreHomeState(state);
  const now = state.clock?.elapsedMinutes ?? 0;
  state.player.homeCity = null;
  state.home.city = null;
  state.home.settledAt = now;
  state.home.lastAwayAt = null;
  return {ok: true, spec: check.spec, note: `${check.spec.cityName} 거처를 정리했다.`};
}

// ------------------------------------------------------------------ 도시 장면 행동 (귀가 · 집들이)

function pickIndex(seed, length) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % length;
}

export function homeCityActions(state) {
  if (!isAtHomeCity(state) || state.pendingReply) return [];
  const spec = homeCitySpec(state);
  if (!spec) return [];
  const customized = hasCustomHomeDwelling(state);
  const dwelling = homeDwellingName(state, spec);
  const out = [];
  const today = state.clock ? adventureDay(state.clock) : 0;

  // 1) 장기 부재 후 귀가 이벤트
  if (homecomingPending(state)) {
    const awayDays = Math.max(3, Math.floor(awayMinutesFromHome(state) / DAY_MINUTES));
    const homecomingPool = customized
      ? [
          `${spec.cityName} 이웃이 문 앞에 안부 쪽지와 작은 꾸러미를 남겨 두었다.`,
          `창문을 열어 환기하자 ${spec.cityName}의 익숙한 거리 공기와 생활 소리가 안으로 들어온다.`,
          '오래 비워 둔 집 안을 둘러보니 두고 간 물건들이 모두 제자리에 가지런히 놓여 있다.',
        ]
      : spec.homecomingLines;
    const idx = pickIndex(`${state.id || 'slot'}|${spec.id}|${today}`, homecomingPool.length);
    const line = homecomingPool[idx];
    const giftItem = spec.perkKind === 'morning-bread'
      ? {id: 'item.bellgate.halfmoon-bread', name: '반달표 빵'}
      : {id: 'item.npc.dry-fruit', name: '마른 과일'};
    const giveGift = (state.items?.[giftItem.id] || 0) < 3;
    out.push({
      id: `${spec.id}-home-homecoming`,
      place: spec.id,
      people: [],
      fieldUtility: true,
      scheduleWaitMinutes: 10,
      label: `내 거처(${dwelling})에 들러 집과 우편을 살핀다 (10분)`,
      invitation: `${awayDays}일 만에 ${spec.cityName}의 자기 거처로 돌아왔다. 문 앞에 이웃이 남긴 기척이 보인다.`,
      prose: `${awayDays}일 만에 ${dwelling} 문을 열었다. ${line}`,
      receipt: `${spec.cityName} 귀가 · ${dwelling}을 둘러보았다.${giveGift ? ` 이웃 꾸러미(${giftItem.name} 1개)` : ''}`,
      ...(giveGift ? {rewards: [giftItem]} : {}),
      homeEvent: 'homecoming',
      applyField: s => {
        restoreHomeState(s);
        s.home.lastAwayAt = null;
        s.home.lastHomecomingDay = s.clock ? adventureDay(s.clock) : 0;
      },
    });
  }

  // 2) 동행 동료 집들이 (아직 내 거처에 와 보지 않은 동료)
  const invited = new Set(state.home?.invitedCompanions || []);
  const uninvited = travellingParty(state).filter(name => !invited.has(name));
  const housewarmingLine = customized
    ? `${dwelling}을 구경시켜 주고 따뜻한 차를 나누며 ${spec.cityName}에서 지내는 일상을 함께 이야기했다.`
    : spec.housewarmingLine;
  for (const name of uninvited.slice(0, 2)) {
    out.push({
      id: `${spec.id}-home-housewarming-${name}`,
      place: spec.id,
      people: [name],
      fieldUtility: true,
      scheduleWaitMinutes: 20,
      resultEvent: `home-housewarming-${spec.id}-${name}`,
      label: `${name}에게 내 거처(${dwelling})와 동네를 보여 준다 (20분)`,
      invitation: `${name}과 함께 자기 주거 도시 ${spec.cityName}에 왔다. 잠시 거처에 들러 차를 내어 줄 수 있다.`,
      prose: `${name}을 ${dwelling}으로 안내했다. ${housewarmingLine}`,
      receipt: `${spec.cityName} 집들이 · ${name}에게 ${dwelling}과 동네를 보여 주었다.`,
      homeEvent: 'housewarming',
      applyField: s => {
        restoreHomeState(s);
        if (!s.home.invitedCompanions.includes(name)) s.home.invitedCompanions.push(name);
      },
    });
  }

  return out;
}

// ------------------------------------------------------------------ AI 서술 문맥 (1~2줄)

export function homePromptContext(state,project=profileExcerpt) {
  const spec = homeCitySpec(state);
  const customDwelling = homeCustomDwelling(state);
  const detail = project(homeDwellingDetail(state),HOME_DETAIL_MODEL_LIMIT,'homeDetail');
  if (!spec && !customDwelling && !detail) return null;
  const here = placeById[state.place];
  const parts = [];
  if (spec) {
    const dwelling = homeDwellingName(state, spec);
    const buff = morningBuffSummary(state);
    const invited = (state.home?.invitedCompanions || []).filter(n =>
      state.partyMembers?.includes(n) || state.scenePeople?.includes(n)
    );
    if (state.place === spec.id) {
      parts.push(`주거 도시: ${spec.cityName}(${dwelling}). 지금 자기 동네에 머물고 있어 거리와 이웃이 익숙하다.`);
      if (homecomingPending(state)) {
        parts.push(`오랜만에(${Math.floor(awayMinutesFromHome(state) / DAY_MINUTES)}일 만에) 자기 주거 도시로 돌아왔다.`);
      }
    } else {
      parts.push(`주거 도시: ${spec.cityName}(${dwelling}). 현재는 타지(${here?.name || state.place})에 머물고 있다.`);
    }
    if (detail) parts.push(`거처 설정: ${detail}`);
    if (buff) parts.push(`오늘 적용 중: ${buff}.`);
    if (invited.length) parts.push(`${invited.join('·')}은(는) 이미 등반자의 거처에 들른 적이 있다.`);
  } else {
    if (customDwelling) parts.push(`거처: ${customDwelling}.`);
    if (detail) parts.push(`거처 설정: ${detail}`);
  }
  return parts.join(' ');
}
