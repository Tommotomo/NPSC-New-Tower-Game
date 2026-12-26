// 비등반 메인 루프 — 주거 도시 거처 업소 운영(공방·객주·상단 지부·진료소) & 오늘의 교역 시세 급등.
// 탑에 오르지 않는 생활/교역/장인 캐릭터도 독립적으로 부와 경험치, 명성을 쌓을 수 있다.

import {adventureDay} from './world-clock.js';
import {homeCitySpec, isAtHomeCity} from './home-city.js';
import {placeById} from './data.js';
import {formatMoney} from './currency.js';
import {changePlayResource, playResource} from './play-resources.js';
import {restCompanions} from './party-health.js';

export const ENTERPRISE_VERSION = 1;
export const ENTERPRISE_OPEN_COST = 25;
export const ENTERPRISE_UPGRADE_COSTS = Object.freeze({2: 40, 3: 80});
export const ENTERPRISE_UPGRADE_OPS = Object.freeze({2: 3, 3: 8});
export const MARKET_SURGE_MULTIPLIER = 1.30;

const PULSE_TOWNS = Object.freeze([
  'bellgate', 'redforge', 'sailport', 'floodgarden', 'orchardfold',
  'fourways', 'sunveil', 'charwood', 'sumbi', 'cloudanchor',
  'scalemere', 'glimmercove', 'snowcrest', 'glowmarsh', 'feverbloom', 'windmane',
]);

export const ENTERPRISE_KINDS = Object.freeze({
  workshop: Object.freeze({
    id: 'workshop',
    name: '제작 공방',
    shortName: '공방',
    summary: '이웃 장비 수선과 재료 가공 납품. 매일 영업 시 수익·XP와 장착품 무료 정비를 얻는다.',
    levelTitles: Object.freeze(['', '작은 작업대', '단골 수선 공방', '도시의 명품 공방']),
    baseCoins: 12,
    coinsPerLevel: 6,
    baseXp: 45,
    xpPerLevel: 15,
    workLabel: '공방 문을 열고 오늘의 수선·가공 주문을 마감한다',
    workProse: '화덕 불을 지피고 밀린 농기구와 여행자 장비의 경첩을 손본다. 일감을 마친 뒤 내 장비의 닳은 자리까지 말끔히 정비했다.',
  }),
  inn: Object.freeze({
    id: 'inn',
    name: '작은 객주 · 찻집',
    shortName: '객주',
    summary: '길손과 동료를 대접하는 사랑방. 매일 영업 시 수익·XP와 동행 동료 회복·집중(+1)을 얻는다.',
    levelTitles: Object.freeze(['', '소박한 찻집', '길손의 단골 객주', '도시의 이름난 사랑방']),
    baseCoins: 12,
    coinsPerLevel: 6,
    baseXp: 45,
    xpPerLevel: 15,
    workLabel: '객주 불을 밝히고 오늘의 찻상과 길손 이야기를 받는다',
    workProse: '따뜻한 차와 국을 데워 먼 길을 건너온 길손들을 맞는다. 화기애애한 저녁 장사를 마치고 나자 동행 동료들의 기운도 한결 맑아졌다.',
  }),
  depot: Object.freeze({
    id: 'depot',
    name: '상단 교역 지부',
    shortName: '교역 지부',
    summary: '특산 물류 중개와 시세 정보망. 매일 최고 수준의 수익·XP와 오늘의 특산 급등 도시(+30%) 정보를 얻는다.',
    levelTitles: Object.freeze(['', '작은 물류 창구', '믿음직한 교역 지부', '대륙을 잇는 상단 본거지']),
    baseCoins: 16,
    coinsPerLevel: 7,
    baseXp: 50,
    xpPerLevel: 15,
    workLabel: '교역 지부 장부를 마감하고 오늘의 특산 물류를 출하한다',
    workProse: '각 마을에서 올라온 특산 시세표를 대조하고 오늘 치 화물 송장을 깔끔하게 마감했다. 오늘 특산품 수요가 치솟은 도시 이름까지 한눈에 들어온다.',
  }),
  clinic: Object.freeze({
    id: 'clinic',
    name: '구호 진료소',
    shortName: '진료소',
    summary: '이웃과 다친 등반자를 돌보는 약방. 매일 영업 시 수익·XP와 환경 피로 전면 해소·체력 회복을 얻는다.',
    levelTitles: Object.freeze(['', '작은 약초방', '단골 구호 진료소', '도시의 믿음직한 의원']),
    baseCoins: 12,
    coinsPerLevel: 5,
    baseXp: 45,
    xpPerLevel: 15,
    workLabel: '진료소 문을 열고 이웃 환자와 등반자를 돌본다',
    workProse: '약초를 달이고 찰과상과 피로를 호소하는 이웃들을 정성껏 살핀다. 따뜻한 약탕 냄새 덕에 몸에 쌓여 있던 피로와 젖음·바람 기운까지 말끔히 가셨다.',
  }),
});

export const ENTERPRISE_ORDER = Object.freeze(['workshop', 'inn', 'depot', 'clinic']);

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

function hash32(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// ------------------------------------------------------------------ 오늘의 특산 시세 급등 (+30%)

export function dailyMarketPulse(state) {
  const day = state?.clock ? adventureDay(state.clock) + 1 : 1;
  const seed = `${state?.id || 'slot'}|market-pulse|${day}`;
  const firstIdx = hash32(seed + '|a') % PULSE_TOWNS.length;
  let secondIdx = hash32(seed + '|b') % PULSE_TOWNS.length;
  if (secondIdx === firstIdx) secondIdx = (firstIdx + 5) % PULSE_TOWNS.length;
  const towns = [PULSE_TOWNS[firstIdx], PULSE_TOWNS[secondIdx]];
  return {
    day,
    towns,
    labels: towns.map(id => placeById[id]?.name || id),
    multiplier: MARKET_SURGE_MULTIPLIER,
  };
}

export function isMarketSurgeTown(state, place = state?.place) {
  if (!place) return false;
  return dailyMarketPulse(state).towns.includes(place);
}

// ------------------------------------------------------------------ 저장 · 검증

export function validEnterpriseState(rec) {
  if (rec === undefined) return true;
  if (!plain(rec)) return false;
  if (rec.version !== ENTERPRISE_VERSION) return false;
  if (typeof rec.kind !== 'string' || !Object.hasOwn(ENTERPRISE_KINDS, rec.kind)) return false;
  if (typeof rec.city !== 'string' || !placeById[rec.city]) return false;
  if (!Number.isSafeInteger(rec.level) || rec.level < 1 || rec.level > 3) return false;
  if (!whole(rec.operations) || rec.operations > 100000) return false;
  if (!(rec.lastWorkDay === null || (Number.isSafeInteger(rec.lastWorkDay) && rec.lastWorkDay >= 1))) return false;
  return true;
}

export function enterpriseState(state) {
  const rec = state?.field?.enterprise;
  return plain(rec) && validEnterpriseState(rec) ? rec : null;
}

function addCoinsSafe(state, amount) {
  if (!(amount > 0)) return;
  if (Number.isSafeInteger((state.field?.coins ?? 0) + amount)) {
    state.field.coins = (state.field?.coins ?? 0) + amount;
  }
}

// ------------------------------------------------------------------ 현장 행동 카드 (개업 · 일일 영업 · 확장)

export function enterpriseActions(state) {
  if (!state || state.pendingReply || !isAtHomeCity(state)) return [];
  const home = homeCitySpec(state);
  if (!home) return [];
  const rec = enterpriseState(state);
  const coins = state.field?.coins ?? 0;
  const today = state.clock ? adventureDay(state.clock) + 1 : 1;
  const actions = [];

  // 1) 미개업 또는 다른 도시에 있던 거처를 옮긴 경우 → 4개 업종 중 선택 개업
  if (!rec || rec.city !== home.id) {
    const reopen = Boolean(rec && rec.city !== home.id);
    const cost = reopen ? 15 : ENTERPRISE_OPEN_COST;
    const blocked = coins < cost ? `개업 자금 ${formatMoney(cost)}이 필요해 (보유 ${formatMoney(coins)}).` : '';
    for (const kindId of ENTERPRISE_ORDER) {
      const spec = ENTERPRISE_KINDS[kindId];
      actions.push({
        id: `enterprise:open:${kindId}`,
        place: home.id,
        fieldUtility: true,
        label: `[거처 운영] ${home.cityName} 거처에 「${spec.name}」 문을 연다 (${formatMoney(cost)})`,
        invitation: `${home.cityName}의 내 거처 한쪽에 간판을 걸고 ${spec.name}을(를) 열 수 있다. ${spec.summary}`,
        people: [],
        prose: `${home.cityName} 거처 앞마당에 단정한 나무 간판을 걸고 「${spec.name}」 문을 열었다. 지나가던 이웃들이 고개를 내밀어 개업을 축하해 준다.`,
        dialogue: [],
        receipt: `${home.cityName} 거처에 「${spec.name}」 개업 완료 · ${formatMoney(cost)} 사용 (Lv.1 ${spec.levelTitles[1]}).`,
        ...(blocked ? {blocked} : {}),
        applyField(s) {
          s.field.coins = Math.max(0, (s.field.coins ?? 0) - cost);
          s.field.enterprise = {
            version: ENTERPRISE_VERSION,
            kind: kindId,
            city: home.id,
            level: 1,
            operations: 0,
            lastWorkDay: null,
          };
        },
      });
    }
    return actions;
  }

  // 2) 일일 영업 / 납품 정산 (하루 1회)
  const spec = ENTERPRISE_KINDS[rec.kind];
  const level = rec.level;
  const rankTitle = spec.levelTitles[level] || spec.name;
  const earnCoins = spec.baseCoins + (level - 1) * spec.coinsPerLevel;
  const earnXp = spec.baseXp + (level - 1) * spec.xpPerLevel;
  const pulse = dailyMarketPulse(state);
  const pulseNote = rec.kind === 'depot'
    ? ` 오늘 특산 시세 급등(+30%): ${pulse.labels.join(' · ')}.`
    : '';

  if (rec.lastWorkDay !== today) {
    actions.push({
      id: `enterprise:work:${rec.kind}`,
      place: home.id,
      repeatable: true,
      fieldUtility: true,
      label: `[${rankTitle} Lv.${level}] ${spec.workLabel} (+${formatMoney(earnCoins)} · +${earnXp} XP)`,
      invitation: `${home.cityName}의 「${rankTitle}」에 오늘 손님과 일감이 들어왔다. 하루 한 번 영업·납품을 마감할 수 있다.${pulseNote}`,
      people: [],
      prose: spec.workProse + pulseNote,
      dialogue: [],
      receipt: `[거처 운영 · ${rankTitle} Lv.${level}] 일일 영업 완료 · ${formatMoney(earnCoins)} 획득 · 원정 +${earnXp} XP.${pulseNote}`,
      applyField(s) {
        const cur = enterpriseState(s);
        if (!cur) return;
        addCoinsSafe(s, earnCoins);
        if (s.career) s.career.bonusXp = (s.career.bonusXp || 0) + earnXp;
        cur.operations += 1;
        cur.lastWorkDay = today;

        if (cur.kind === 'workshop' && s.tower?.npcTrail?.wear) {
          for (const key of Object.keys(s.tower.npcTrail.wear)) s.tower.npcTrail.wear[key] = 0;
        } else if (cur.kind === 'inn') {
          restCompanions(s);
          s.field.focused = true;
          const hp = playResource(s, 'hp');
          if (hp.maximum !== null && hp.current < hp.maximum) changePlayResource(s, 'hp', Math.min(hp.maximum - hp.current, 6));
        } else if (cur.kind === 'clinic') {
          if (s.tower?.npcTrail) {
            s.tower.npcTrail.fatigue = 0;
            s.tower.npcTrail.wet = 0;
            s.tower.npcTrail.wind = 0;
          }
          const hp = playResource(s, 'hp');
          if (hp.maximum !== null && hp.current < hp.maximum) changePlayResource(s, 'hp', Math.min(hp.maximum - hp.current, 10));
        }
      },
    });
  }

  // 3) 업소 확장 (Lv.1 → 2 → 3)
  if (level < 3) {
    const nextLv = level + 1;
    const needOps = ENTERPRISE_UPGRADE_OPS[nextLv];
    const needCoins = ENTERPRISE_UPGRADE_COSTS[nextLv];
    const nextTitle = spec.levelTitles[nextLv];
    const blocked = rec.operations < needOps
      ? `영업 실적 ${needOps}회 이상 필요해 (현재 ${rec.operations}회).`
      : coins < needCoins
        ? `확장 자금 ${formatMoney(needCoins)}이 필요해 (보유 ${formatMoney(coins)}).`
        : '';
    actions.push({
      id: `enterprise:upgrade:${nextLv}`,
      place: home.id,
      fieldUtility: true,
      label: `[거처 확장] 「${rankTitle}」을 Lv.${nextLv} 「${nextTitle}」으로 키운다 (${formatMoney(needCoins)})`,
      invitation: `단골이 늘어나 거처 업소를 확장할 때가 됐다 (필요 실적 ${needOps}회 · 비용 ${formatMoney(needCoins)}).`,
      people: [],
      prose: `간판을 새로 깎아 올리고 작업 공간과 손님 자리를 넓혔다. 이제 ${home.cityName}에서 「${nextTitle}」의 이름을 모르는 이가 드물다.`,
      dialogue: [],
      receipt: `[거처 확장] ${home.cityName}의 ${spec.name}이(가) Lv.${nextLv} 「${nextTitle}」으로 성장했다 · ${formatMoney(needCoins)} 사용 · 원정 +100 XP.`,
      ...(blocked ? {blocked} : {}),
      applyField(s) {
        const cur = enterpriseState(s);
        if (!cur) return;
        s.field.coins = Math.max(0, (s.field.coins ?? 0) - needCoins);
        cur.level = nextLv;
        if (s.career) s.career.bonusXp = (s.career.bonusXp || 0) + 100;
      },
    });
  }

  return actions;
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델 & AI 문맥

export function enterpriseView(state) {
  const rec = enterpriseState(state);
  const pulse = dailyMarketPulse(state);
  if (!rec) return {enterprise: null, pulse};
  const spec = ENTERPRISE_KINDS[rec.kind];
  const today = state?.clock ? adventureDay(state.clock) + 1 : 1;
  return {
    enterprise: {
      kind: rec.kind,
      name: spec.name,
      shortName: spec.shortName,
      title: spec.levelTitles[rec.level] || spec.name,
      city: rec.city,
      cityName: placeById[rec.city]?.name || rec.city,
      level: rec.level,
      operations: rec.operations,
      workedToday: rec.lastWorkDay === today,
    },
    pulse,
  };
}

export function enterpriseSceneRule(state) {
  const {enterprise, pulse} = enterpriseView(state);
  if (!enterprise) return null;
  const atShop = state?.place === enterprise.city;
  const base = atShop
    ? `등반자는 이곳 ${enterprise.cityName} 거처에서 Lv.${enterprise.level} 「${enterprise.title}」(${enterprise.name})을 직접 운영하고 있다.`
    : `등반자는 ${enterprise.cityName}에 Lv.${enterprise.level} 「${enterprise.title}」(${enterprise.name})을 두고 있다.`;
  const market = enterprise.kind === 'depot'
    ? ` 오늘 특산 시세 급등 도시는 ${pulse.labels.join('·')}다.`
    : '';
  return base + market;
}
