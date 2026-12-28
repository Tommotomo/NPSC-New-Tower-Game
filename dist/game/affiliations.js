// 시작 소속(Life Path) 핵심 규칙 · 혜택 · 제약 · 프롬프트 문맥.
// 가나안 간부를 포함한 5대 소속의 공통 파사드 역할을 맡는다.

import {
  AFFILIATION_GROUPS,
  AFFILIATION_GROUP_ORDER,
  AFFILIATION_ITEMS,
  AFFILIATION_VERSION,
  CANAAN_POSTS,
  CARAVAN_DUTY_INTERVAL_DAYS,
  CORE_CITIES,
  OUTCAST_INITIAL_DEBT,
  WHITEBELL_GUILD_FEE,
  affiliationMeta,
  parseAffiliationInput,
  resolveStartPlace,
  startPlaceOptionsFor,
} from './affiliation-data.js';
import {placeById} from './data.js';
import {adventureDay} from './world-clock.js';
import {canaanOpen, canaanSceneRule, openCanaanWay, startCanaanExecutive} from './canaan.js';
import {combatEngaged} from './combat-rules.js';

export {
  AFFILIATION_GROUPS,
  AFFILIATION_GROUP_ORDER,
  AFFILIATION_ITEMS,
  AFFILIATION_VERSION,
  CANAAN_POSTS,
  CARAVAN_DUTY_INTERVAL_DAYS,
  CORE_CITIES,
  OUTCAST_INITIAL_DEBT,
  WHITEBELL_GUILD_FEE,
  affiliationMeta,
  parseAffiliationInput,
  resolveStartPlace,
  startPlaceOptionsFor,
};

const CORE_CITY_SET = new Set(CORE_CITIES);
const FIXED_CAST_ONLY_CHECK = new Set([
  '차무연','사현서','사현우','원새벽','백해든','단우주','하늘','남라온','탁나비','강서하','윤가람',
  '사공묵','편도아','위새봄','위재이','채이레','도의현','해원결','천태율','권파도','명이한',
  '연혜성','주연호','태사랑','남궁헌','모세','미리암','카인',
]);

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

// ------------------------------------------------------------------ 저장 · 복원 · 검증

export function initialAffiliationState(affiliation, day = 1) {
  const meta = affiliationMeta(affiliation);
  if (!meta) return null;
  const group = meta.group.id;
  const post = meta.post.id;
  const safeDay = Number.isSafeInteger(day) && day >= 1 ? day : 1;
  return {
    version: AFFILIATION_VERSION,
    group,
    post,
    left: false,
    debt: group === 'outcast' ? (meta.post.startDebt || 0) : 0,
    guildVouched: group !== 'outcast',
    discipline: 0,
    lastDutyDay: safeDay,
    scrutiny: 0,
    suspicion: 0,
    settledFlags: [],
  };
}

export function validAffiliationState(record) {
  if (record === undefined) return true;
  if (!plain(record)) return false;
  if (record.version !== AFFILIATION_VERSION) return false;
  const meta = affiliationMeta({group: record.group, post: record.post});
  if (!meta) return false;
  if (typeof record.left !== 'boolean') return false;
  if (!whole(record.debt) || record.debt > 10000) return false;
  if (typeof record.guildVouched !== 'boolean') return false;
  if (!whole(record.discipline) || record.discipline > 3) return false;
  if (!Number.isSafeInteger(record.lastDutyDay) || record.lastDutyDay < 1 || record.lastDutyDay > 1000000) return false;
  if (!whole(record.scrutiny) || record.scrutiny > 5) return false;
  if (!whole(record.suspicion) || record.suspicion > 5) return false;
  if (!Array.isArray(record.settledFlags) || record.settledFlags.length > 32) return false;
  if (!record.settledFlags.every(flag => typeof flag === 'string' && flag.length > 0 && flag.length <= 48)) return false;
  return new Set(record.settledFlags).size === record.settledFlags.length;
}

export function restoreAffiliationState(state) {
  if (!plain(state) || !plain(state.field)) return null;
  const meta = affiliationMeta(state.player?.affiliation);
  if (!meta) return null;
  const day = state.clock ? adventureDay(state.clock) + 1 : 1;
  if (!validAffiliationState(state.field.affiliation) || !state.field.affiliation) {
    state.field.affiliation = initialAffiliationState(state.player.affiliation, day);
  }
  return state.field.affiliation;
}

export function affiliationState(state) {
  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta) return null;
  if (plain(state?.field?.affiliation) && validAffiliationState(state.field.affiliation)) {
    return state.field.affiliation;
  }
  const day = state?.clock ? adventureDay(state.clock) + 1 : 1;
  return initialAffiliationState(state.player.affiliation, day);
}

export function ensureAffiliationState(state) {
  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta || !plain(state?.field)) return null;
  if (!plain(state.field.affiliation) || !validAffiliationState(state.field.affiliation)) {
    const day = state.clock ? adventureDay(state.clock) + 1 : 1;
    state.field.affiliation = initialAffiliationState(state.player.affiliation, day);
  }
  return state.field.affiliation;
}

export function activeAffiliation(state) {
  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta) return null;
  const rec = affiliationState(state);
  if (rec?.left) return null;
  return {...meta, state: rec};
}

export function affiliationGroupId(state) {
  return activeAffiliation(state)?.group.id || null;
}

export function isAffiliationLeft(state) {
  const rec = affiliationState(state);
  return Boolean(rec?.left);
}

// ------------------------------------------------------------------ 제약 상태 판정

export function caravanDutyOverdue(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'caravan') return false;
  const day = state?.clock ? adventureDay(state.clock) + 1 : 1;
  return (day - active.state.lastDutyDay) >= CARAVAN_DUTY_INTERVAL_DAYS;
}

export function caravanDutyDaysLeft(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'caravan') return 0;
  const day = state?.clock ? adventureDay(state.clock) + 1 : 1;
  return Math.max(0, CARAVAN_DUTY_INTERVAL_DAYS - (day - active.state.lastDutyDay));
}

export function bellwatchSuspended(state) {
  const active = activeAffiliation(state);
  return Boolean(active && active.group.id === 'bellwatch' && active.state.discipline >= 3);
}

export function whitebellSuspended(state) {
  const active = activeAffiliation(state);
  return Boolean(active && active.group.id === 'whitebell' && active.state.scrutiny >= 5);
}

export function outcastDebt(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'outcast') return 0;
  return active.state.debt || 0;
}

export function outcastNeedsGuildVouch(state) {
  const active = activeAffiliation(state);
  return Boolean(active && active.group.id === 'outcast' && !active.state.guildVouched);
}

export function canaanSuspicion(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'canaan') return 0;
  return active.state.suspicion || 0;
}

export function affiliationBenefitsActive(state) {
  const active = activeAffiliation(state);
  if (!active) return false;
  switch (active.group.id) {
    case 'bellwatch': return !bellwatchSuspended(state);
    case 'caravan': return !caravanDutyOverdue(state);
    case 'whitebell': return !whitebellSuspended(state);
    case 'outcast': return true;
    case 'canaan': return true;
    default: return false;
  }
}

// ------------------------------------------------------------------ 게임 초기화

export function applyStartingAffiliation(state, addLine) {
  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta) return;
  const day = state.clock ? adventureDay(state.clock) + 1 : 1;
  state.field.affiliation = initialAffiliationState(state.player.affiliation, day);

  // 가나안은 기존 startCanaanExecutive 규칙과 로그 형식을 그대로 유지한다.
  if (meta.group.id === 'canaan') {
    startCanaanExecutive(state, addLine);
    return;
  }

  const {group, post} = meta;
  // 시작 자금(기본 8닢 대신 소속 시작 자금 적용)
  if (Number.isSafeInteger(group.startCoins)) {
    state.field.coins = group.startCoins;
  }
  // 시작 아이템
  for (const itemId of post.startItems || []) {
    state.items[itemId] = (state.items[itemId] || 0) + 1;
  }
  // 개방 지도
  for (const placeId of group.discovered || []) {
    if (placeById[placeId] && !state.discovered.includes(placeId)) {
      state.discovered.push(placeId);
    }
  }
  // 시작 장소가 개방·방문 목록에 포함되도록 보장
  if (state.place && !state.discovered.includes(state.place)) {
    state.discovered.push(state.place);
  }

  // 초기 인연 · 상성 (고정 인물만 호감도 시프트 기록, 자기 이름 제외)
  const selfName = state.player?.name || '';
  const shifts = new Map();
  for (const npc of group.allies || []) {
    if (npc !== selfName && FIXED_CAST_ONLY_CHECK.has(npc)) shifts.set(npc, group.allyScore);
  }
  if (post.superior && post.superior !== selfName && FIXED_CAST_ONLY_CHECK.has(post.superior)) {
    shifts.set(post.superior, group.superiorScore);
  }
  for (const npc of group.rivals || []) {
    if (npc !== selfName && FIXED_CAST_ONLY_CHECK.has(npc) && !shifts.has(npc)) {
      shifts.set(npc, group.rivalScore);
    }
  }
  const affinityShift = [...shifts.entries()].map(([person, points]) => ({person, points}));

  const extras = [];
  if (post.superior) extras.push(`연줄 ${post.superior}`);
  if (group.id === 'outcast' && post.startDebt > 0) extras.push(`채무 동화 ${post.startDebt}닢`);
  if (group.id === 'caravan') extras.push(`운송 밑천 동화 ${group.startCoins}닢`);

  addLine(
    state,
    'system',
    `${group.name} · ${post.name}${extras.length ? ' · ' + extras.join(' · ') : ''}`,
    {
      openingChoice: true,
      affiliationStart: `${group.id}:${post.id}`,
      ...(affinityShift.length ? {affinityShift} : {}),
    }
  );
}

export const AFFILIATION_JOIN_HUBS = Object.freeze({
  bellwatch: Object.freeze(['bellgate']),
  caravan: Object.freeze(['sailport', 'redforge', 'fourways']),
  whitebell: Object.freeze(['snowcrest']),
  outcast: Object.freeze(['redforge']),
  canaan: Object.freeze(['promisehold']),
});

export function canJoinAffiliation(state) {
  return Boolean(state?.field && !activeAffiliation(state));
}

// 현재 위치에서 무소속(또는 이탈 후 자유 신분) 캐릭터가 즉시 합류할 수 있는 소속·직책 목록.
export function joinableAffiliationsHere(state) {
  if (!state?.place || !canJoinAffiliation(state)) return [];
  const place = state.place;
  const blocked = state.pendingReply
    ? '진행 중인 장면을 먼저 마쳐 줘.'
    : combatEngaged(state)
      ? '교전 중에는 소속에 합류할 수 없어.'
      : '';
  const list = [];
  for (const groupId of AFFILIATION_GROUP_ORDER) {
    const hubs = AFFILIATION_JOIN_HUBS[groupId] || [];
    if (!hubs.includes(place)) continue;
    if (groupId === 'canaan' && !canaanOpen(state)) continue;
    const group = AFFILIATION_GROUPS[groupId];
    for (const post of Object.values(group.posts)) {
      // 항로·대상로 조합은 각 거점(돛나루·노을쇠·네갈래)에 맞는 직책을 우선 보여 주고,
      // 다른 거점은 해당 소속의 3개 직책을 모두 제공한다.
      if (groupId === 'caravan' && post.defaultStartPlace !== place) continue;
      list.push({
        value: `${group.id}:${post.id}`,
        groupId: group.id,
        groupName: group.name,
        shortName: group.shortName,
        postId: post.id,
        postName: post.name,
        superior: post.superior,
        label: `${group.shortName} · ${post.name}`,
        confirmText: `「${group.name} · ${post.name}」(직속 ${post.superior}) 소속으로 합류할까요? 보유 동화와 기존 인연은 그대로 유지되며, 전용 신표·혜택·제약이 즉시 적용됩니다.`,
        blocked,
      });
    }
  }
  return list;
}

// 무소속 기존 캐릭터(또는 소속 이탈 후 자유 신분)의 중도 소속 합류.
// 기존 보유금·진행 기록을 덮어쓰지 않으면서 신표·거점 지도·완만한 인연 보정을 부여한다.
export function applyMidGameAffiliation(state, affiliation, {source = 'profile', requireHub = false, skipLog = false} = {}) {
  if (!plain(state) || !plain(state.field) || !plain(state.player)) {
    throw Error('등반자 상태를 확인할 수 없어.');
  }
  const current = activeAffiliation(state);
  if (current) {
    throw Error(`이미 ${current.group.name} (${current.post.name}) 소속으로 활동 중이야. 먼저 거점에서 소속 이탈을 마쳐 줘.`);
  }
  const parsed = parseAffiliationInput(affiliation);
  if (!parsed) throw Error('합류할 소속과 직책을 골라 줘.');
  const {group, post} = affiliationMeta(parsed);

  if (requireHub) {
    const hubs = AFFILIATION_JOIN_HUBS[group.id] || [];
    if (!hubs.includes(state.place)) {
      const names = hubs.map(id => placeById[id]?.name || id).join('·');
      throw Error(`${group.name} 합류는 ${names}에서만 할 수 있어.`);
    }
    if (group.id === 'canaan' && !canaanOpen(state)) {
      throw Error('약속의 땅을 열고 세 간부와의 신뢰를 쌓아야 가나안 간부로 서약할 수 있어.');
    }
  }

  const day = state.clock ? adventureDay(state.clock) + 1 : 1;
  state.player.affiliation = {group: group.id, post: post.id};
  const nextState = initialAffiliationState(state.player.affiliation, day);
  // 이미 0층 길드에 등록된 기존 캐릭터가 무적자에 합류할 때는 기존 길드 자격을 보존한다.
  if (group.id === 'outcast' && (state.field?.guild?.stamps?.length || 0) > 0) {
    nextState.guildVouched = true;
    if (!nextState.settledFlags.includes('vouched')) nextState.settledFlags.push('vouched');
  }
  state.field.affiliation = nextState;

  // 전용 신표 및 직책 물품(이미 보유한 물품은 중복 지급하지 않음)
  const grantedItems = [];
  for (const itemId of post.startItems || []) {
    if (!((state.items?.[itemId] || 0) > 0)) {
      state.items[itemId] = 1;
      grantedItems.push(itemId);
    }
  }

  // 거점 지도 개방
  if (group.id === 'canaan') {
    openCanaanWay(state);
  }
  for (const placeId of group.discovered || []) {
    if (placeById[placeId] && !state.discovered.includes(placeId)) {
      state.discovered.push(placeId);
    }
  }

  // 중도 합류 인연 보정 (기존 관계를 덮어쓰지 않고 완만하게 반영)
  const selfName = state.player?.name || '';
  const shifts = new Map();
  for (const npc of group.allies || []) {
    if (npc !== selfName && FIXED_CAST_ONLY_CHECK.has(npc)) shifts.set(npc, 5);
  }
  if (post.superior && post.superior !== selfName && FIXED_CAST_ONLY_CHECK.has(post.superior)) {
    shifts.set(post.superior, 10);
  }
  for (const npc of group.rivals || []) {
    if (npc !== selfName && FIXED_CAST_ONLY_CHECK.has(npc) && !shifts.has(npc)) {
      shifts.set(npc, -5);
    }
  }
  const affinityShift = [...shifts.entries()].map(([person, points]) => ({person, points}));

  const notes = [];
  if (post.superior) notes.push(`직속 ${post.superior}`);
  if (group.id === 'outcast' && nextState.debt > 0) notes.push(`채무 동화 ${nextState.debt}닢`);
  if (group.id === 'canaan') notes.push('약속의 땅 개방');
  const viaLabel = source === 'town' ? '거점 입단' : '중도 합류';
  const text = `[소속 합류 · ${viaLabel}] ${group.name} · ${post.name}${notes.length ? ' (' + notes.join(' · ') + ')' : ''} 소속으로 합류했다. 보유 동화와 기존 기록은 그대로 유지된다.`;

  if (!skipLog && Array.isArray(state.log)) {
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn: state.turn,
      affiliationJoin: `${group.id}:${post.id}`,
      ...(affinityShift.length ? {affinityShift} : {}),
      text,
    });
  }

  return {text, group, post, grantedItems, affinityShift};
}

// ------------------------------------------------------------------ 경제 · 이동 · 길드 · 기후 · 탑 훅

// 공식 마을 상점 구매가 배율 보정 (할인은 음수, 할증은 양수)
export function affiliationTownShopRate(state, {isSpecialty = false} = {}) {
  const active = activeAffiliation(state);
  if (!active) return {rate: 0, label: ''};
  if (active.group.id === 'caravan' && isSpecialty && !caravanDutyOverdue(state)) {
    return {rate: -0.10, label: '조합 특산 도매 (-10%)'};
  }
  if (active.group.id === 'outcast' && outcastDebt(state) > 0) {
    return {rate: 0.15, label: '채무자 상점 할증 (+15%)'};
  }
  return {rate: 0, label: ''};
}

// 특산품 타 지역 매도가 보너스 (항로·대상로 조합 +20%)
export function affiliationSpecialtySellMultiplier(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'caravan' || caravanDutyOverdue(state)) {
    return {multiplier: 1, label: ''};
  }
  return {multiplier: 1.20, label: '조합 교역 마진 (+20%)'};
}

// 마고 수레(비공식 상점) 가격 보정: 무적자 -20%, 종루·주민회 +20%
export function affiliationMagoPrice(state, basePrice) {
  if (!(basePrice > 0)) return {price: 0, basePrice: 0, note: ''};
  const active = activeAffiliation(state);
  if (!active) return {price: basePrice, basePrice, note: ''};
  if (active.group.id === 'outcast') {
    const price = Math.max(1, Math.floor(basePrice * 0.80));
    return {price, basePrice, note: price < basePrice ? '무적자 우대 (-20%)' : ''};
  }
  if (active.group.id === 'bellwatch') {
    const price = Math.max(basePrice + 1, Math.ceil(basePrice * 1.20));
    return {price, basePrice, note: '공직자 경계 (+20%)'};
  }
  return {price: basePrice, basePrice, note: ''};
}

// 여관 숙박 보정: 수도회(눈마루·열꽃성 무료), 무적자(4개 중심 도시 +2닢)
export function affiliationInnModifier(state, place) {
  const active = activeAffiliation(state);
  if (!active) return {free: false, surcharge: 0, label: ''};
  if (active.group.id === 'whitebell' && !whitebellSuspended(state) && (place === 'snowcrest' || place === 'feverbloom')) {
    return {free: true, surcharge: 0, label: '백종 수도회 구호 숙박'};
  }
  if (active.group.id === 'outcast' && !active.state.guildVouched && CORE_CITY_SET.has(place)) {
    return {free: false, surcharge: 2, label: '무적자 신원 할증 (+2닢)'};
  }
  return {free: false, surcharge: 0, label: ''};
}

// 은행 예금 제한: 채무자(outcast:debtor)는 채무 완제 전까지 예금 불가
export function affiliationBankDepositBlock(state) {
  const debt = outcastDebt(state);
  if (debt > 0) {
    return `미상환 채무(${debt}닢)가 남아 있어 종루은행에 예금할 수 없어. 노을쇠에서 빚을 먼저 갚아 줘.`;
  }
  return '';
}

// 이동 시간 단축: 항로·대상로 조합 -15% (당번 미연체 시)
export function affiliationTravelSavedMinutes(state, from, to, baseMinutes) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'caravan' || caravanDutyOverdue(state)) return 0;
  if (!(baseMinutes >= 5)) return 0;
  // 탑 내부 층간 이동은 제외하고, 도시·마을·0층·항로 이동에 적용
  if (/^tower[1-9]/u.test(from || '') || /^tower[1-9]/u.test(to || '')) return 0;
  return Math.max(1, Math.round(baseMinutes * 0.15));
}

// 가나안 의심도 3+일 때 중심 도시 상점/여관 우회 알림
export function canaanCoreCityDetourMinutes(state, place) {
  if (affiliationGroupId(state) !== 'canaan') return 0;
  if (!CORE_CITY_SET.has(place)) return 0;
  return canaanSuspicion(state) >= 3 ? 15 : 0;
}

// 중심 도시 단골 보정: 종루·주민회 +2 (혜택 정지 아닐 때)
export function affiliationStandingBonus(state, town) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'bellwatch' || bellwatchSuspended(state)) return 0;
  return CORE_CITY_SET.has(town) ? 2 : 0;
}

// 0층 길드 지점 등록 제한/수수료
export function affiliationGuildRegisterRule(state, branchId) {
  const active = activeAffiliation(state);
  if (!active) return {blocked: '', fee: 0, note: ''};
  if (active.group.id === 'outcast' && !active.state.guildVouched) {
    return {
      blocked: '장부 밖 신분이라 길드 서기가 등록을 보류했어. 먼저 노을쇠에서 신원 보증 사건을 마쳐 줘.',
      fee: 0,
      note: '신원 보증 필요',
    };
  }
  if (active.group.id === 'whitebell' && branchId === 'hq' && !(state?.field?.guild?.stamps?.length)) {
    return {
      blocked: '',
      fee: WHITEBELL_GUILD_FEE,
      note: `수도회 소속 등반 등록비 동화 ${WHITEBELL_GUILD_FEE}닢`,
    };
  }
  return {blocked: '', fee: 0, note: ''};
}

// 0층 마른 우물 광장 초기 무료 보급(로프·분필) 제외 여부
export function affiliationSkipsFreeGuildStarterKit(state) {
  const group = affiliationGroupId(state);
  return group === 'caravan' || group === 'whitebell';
}

// 종루 소식 착수 시 기본 근거 지급 (종루·주민회 전용)
export function affiliationWorldEventStartBonus(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'bellwatch' || bellwatchSuspended(state)) return null;
  const kind = active.post.bonusEvidenceKind || 'record';
  return {
    kind,
    label: kind === 'testimony' ? '증언' : '기록',
    note: `${active.group.name} (${active.post.name}) 직무 열람`,
  };
}

// 휴식·응급처치 회복 배율: 백종 수도회 +30% (혜택 활성 시)
export function affiliationRestHealMultiplier(state) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'whitebell' || whitebellSuspended(state)) return 1;
  return 1.3;
}

// 기후 저항: 백종 수도회는 눈마루 한기·열꽃성 열기에 기본 내성 (혜택 활성 시)
export function affiliationClimateResist(state, place) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'whitebell' || whitebellSuspended(state)) return false;
  return place === 'snowcrest' || place === 'feverbloom';
}

// 열꽃성 검역 관문 간소 통과 여부 (종루·주민회 / 백종 수도회)
export function affiliationQuarantineExempt(state) {
  const active = activeAffiliation(state);
  if (!active) return false;
  if (active.group.id === 'bellwatch' && !bellwatchSuspended(state)) return true;
  if (active.group.id === 'whitebell' && !whitebellSuspended(state)) return true;
  return false;
}

// 가나안 초대 문턱: 종루·주민회는 75+, 그 외 60+
export function canaanInviteThresholdFor(state) {
  return affiliationGroupId(state) === 'bellwatch' ? 75 : 60;
}

// 곁방/유적 보물·채집 우대: 무적자 +15%p
export function affiliationLootBonusPct(state) {
  return affiliationGroupId(state) === 'outcast' ? 15 : 0;
}

// ------------------------------------------------------------------ 게이지 변경 (사건·탑 돌파 연동)

// 백종 수도회: 탑 신규 층 돌파 시 교단의 시선 +1
export function recordWhitebellAscent(state, floor) {
  const active = activeAffiliation(state);
  if (!active || active.group.id !== 'whitebell' || !(floor > 0)) return '';
  const rec = ensureAffiliationState(state);
  if (!rec || rec.scrutiny >= 5) return '';
  rec.scrutiny = Math.min(5, rec.scrutiny + 1);
  if (rec.scrutiny >= 5) {
    return `백종 수도회 교단의 시선 ${rec.scrutiny}/5 — 등반 교리 갈등으로 눈마루에서 변론·참회할 때까지 수도회 혜택이 잠시 멈춘다.`;
  }
  return `백종 수도회 교단의 시선 +1 (${rec.scrutiny}/5)`;
}

export function adjustBellwatchDiscipline(state, delta) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'bellwatch' || rec.left) return 0;
  rec.discipline = Math.max(0, Math.min(3, rec.discipline + delta));
  return rec.discipline;
}

export function adjustCanaanSuspicion(state, delta) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'canaan' || rec.left) return 0;
  rec.suspicion = Math.max(0, Math.min(5, rec.suspicion + delta));
  return rec.suspicion;
}

export function markCaravanDutyReported(state) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'caravan' || rec.left) return false;
  rec.lastDutyDay = state?.clock ? adventureDay(state.clock) + 1 : 1;
  return true;
}

export function resetWhitebellScrutiny(state) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'whitebell' || rec.left) return false;
  rec.scrutiny = 0;
  return true;
}

export function grantOutcastGuildVouch(state) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'outcast' || rec.left) return false;
  rec.guildVouched = true;
  if (!rec.settledFlags.includes('vouched')) rec.settledFlags.push('vouched');
  return true;
}

export function payOutcastDebt(state, amount) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.group !== 'outcast' || rec.left) return {paid: 0, remaining: 0, cleared: false};
  const pay = Math.max(0, Math.min(rec.debt, amount, state.field?.coins || 0));
  if (!pay) return {paid: 0, remaining: rec.debt, cleared: rec.debt === 0};
  state.field.coins -= pay;
  rec.debt -= pay;
  const cleared = rec.debt === 0;
  if (cleared && !rec.settledFlags.includes('debt-cleared')) rec.settledFlags.push('debt-cleared');
  return {paid: pay, remaining: rec.debt, cleared};
}

export function leaveAffiliation(state) {
  const rec = ensureAffiliationState(state);
  if (!rec || rec.left) return false;
  rec.left = true;
  rec.debt = 0;
  rec.guildVouched = true;
  rec.discipline = 0;
  rec.scrutiny = 0;
  rec.suspicion = 0;
  if (!rec.settledFlags.includes('left')) rec.settledFlags.push('left');
  return true;
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델

export function affiliationView(state) {
  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta) return null;
  const rec = affiliationState(state);
  const {group, post} = meta;
  const left = Boolean(rec?.left);
  let statusTone = group.badgeTone;
  let statusText = '활동 중';
  let meterText = '';
  let warningText = '';

  if (left) {
    statusTone = 'neutral';
    statusText = '이탈 · 자유 신분';
  } else if (group.id === 'bellwatch') {
    meterText = `규율 경고 ${rec.discipline}/3`;
    if (rec.discipline >= 3) {
      statusTone = 'danger';
      statusText = '혜택 일시 정지';
      warningText = '종문성에서 공직 규율 소명을 마치면 혜택이 복구된다.';
    }
  } else if (group.id === 'caravan') {
    const daysLeft = caravanDutyDaysLeft(state);
    const overdue = caravanDutyOverdue(state);
    meterText = overdue ? '물류 보고 연체' : `다음 물류 보고까지 ${daysLeft}일`;
    if (overdue) {
      statusTone = 'danger';
      statusText = '당번 연체 (혜택 정지)';
      warningText = '돛나루·네갈래·노을쇠에서 조합 물류 보고를 마치면 즉시 복구된다.';
    }
  } else if (group.id === 'whitebell') {
    meterText = `교단의 시선 ${rec.scrutiny}/5`;
    if (rec.scrutiny >= 5) {
      statusTone = 'danger';
      statusText = '교리 갈등 (혜택 정지)';
      warningText = '눈마루 회랑에서 변론·참회 사건을 마치면 수도회 혜택이 복구된다.';
    }
  } else if (group.id === 'outcast') {
    const parts = [];
    parts.push(rec.guildVouched ? '길드 신원 보증 완료' : '길드 신원 미보증');
    if (post.id === 'debtor' || rec.debt > 0) {
      parts.push(rec.debt > 0 ? `남은 채무 ${rec.debt}닢` : '채무 완제');
    }
    meterText = parts.join(' · ');
    if (rec.debt > 0 || !rec.guildVouched) {
      statusTone = 'warning';
      statusText = rec.debt > 0 ? '채무 상환 중' : '장부 밖 신분';
      warningText = rec.debt > 0
        ? '노을쇠 뒷골목에서 채무를 갚고 신원 보증을 받으면 공식 상점·은행·길드 제약이 풀린다.'
        : '노을쇠 뒷골목에서 신원 보증을 받으면 0층 길드 등록과 중심 도시 여관 할증이 풀린다.';
    } else {
      statusTone = 'success';
      statusText = '신원 회복';
    }
  } else if (group.id === 'canaan') {
    meterText = `이중생활 의심도 ${rec.suspicion}/5`;
    if (rec.suspicion >= 5) {
      statusTone = 'danger';
      statusText = '신분 노출 위기';
      warningText = '종문성이나 노을쇠에서 흔적을 정리하고 은신 사건을 치러야 한다.';
    } else if (rec.suspicion >= 3) {
      statusTone = 'warning';
      statusText = '감시 주의 (중심 도시 우회 +15분)';
      warningText = '종문성·노을쇠 순찰을 피해 움직여야 한다. 약속의 땅에서 흔적을 정리할 수 있다.';
    }
  }

  return {
    groupId: group.id,
    groupName: group.name,
    shortName: group.shortName,
    postId: post.id,
    postName: post.name,
    superior: post.superior,
    badgeTone: statusTone,
    left,
    statusText,
    meterText,
    warningText,
    perkSummary: group.perkSummary,
    tradeoffSummary: group.tradeoffSummary,
    benefitsActive: affiliationBenefitsActive(state),
  };
}

// ------------------------------------------------------------------ AI 장면 규칙 문맥

export function affiliationSceneRule(state) {
  const parts = [];
  const canaanRule = canaanSceneRule(state);
  if (canaanRule) parts.push(canaanRule);

  const meta = affiliationMeta(state?.player?.affiliation);
  if (!meta) return parts.length ? parts.join(' ') : null;
  const rec = affiliationState(state);
  const {group, post} = meta;

  if (rec?.left) {
    parts.push(`등반자는 예전에 ${group.name}(${post.name}) 소속이었으나 지금은 이탈해 자유 신분으로 지낸다.`);
    return parts.join(' ');
  }

  if (group.id === 'canaan') {
    if (rec.suspicion >= 3 && CORE_CITY_SET.has(state?.place)) {
      parts.push(`현재 지상 이중생활 의심도가 높아(${rec.suspicion}/5) 중심 도시에서는 순찰병과 종루 관계자의 눈을 피해 조심스럽게 움직인다.`);
    }
    return parts.join(' ');
  }

  if (group.id === 'bellwatch') {
    parts.push(`등반자는 ${group.name} 소속 ${post.name}(직속 ${post.superior})다. 공식 출입패를 지녀 검문과 행정 절차에 익숙하지만, 공직 규율에 매여 있고 가나안이나 뒷거래와는 선을 긋는다.`
      + (rec.discipline >= 3 ? ' 현재 공직 규율 경고가 쌓여(3/3) 공식 혜택이 정지된 상태다.' : ''));
  } else if (group.id === 'caravan') {
    parts.push(`등반자는 ${group.name} 소속 ${post.name}(연줄 ${post.superior})다. 승강로와 대상로 물류·교역에 밝고 통행증을 지녔다.`
      + (caravanDutyOverdue(state) ? ' 조합 물류 보고 기한이 지나 당번을 채워야 혜택을 되찾는다.' : ''));
  } else if (group.id === 'whitebell') {
    parts.push(`등반자는 눈마루 ${group.name} 소속 ${post.name}(연줄 ${post.superior})다. 멈춤과 구호를 중시하는 교단 출신이라 탑을 오를수록 교단의 시선(${rec.scrutiny}/5)을 의식한다.`
      + (rec.scrutiny >= 5 ? ' 현재 교리 갈등이 커져 눈마루 회랑에서 변론하기 전까지 수도회 혜택이 멈춘 상태다.' : ''));
  } else if (group.id === 'outcast') {
    const detail = rec.debt > 0
      ? `동화 ${rec.debt}닢의 빚을 갚아 나가며 공식 상점과 은행의 문턱을 겪고 있다.`
      : !rec.guildVouched ? '장부 밖 무적자 신분이라 공식 길드와 중심 도시 여관의 경계를 받지만 마고 같은 비공식 상인들과는 통한다.'
      : '장부 밖 뒷골목 출신이지만 신원 보증을 마쳐 활동 폭을 넓혔다.';
    parts.push(`등반자는 ${group.name}의 ${post.name} 출신이다. ${detail}`);
  }

  return parts.length ? parts.join(' ') : null;
}
