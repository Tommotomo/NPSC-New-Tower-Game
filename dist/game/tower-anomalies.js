// 탑 변이 재도전 원정 (Tower Anomalies).
// 이미 공략 완료한 탑 층(1~200층) 중 매일 1~2개 층에 변이 규칙과 고보상 재도전이 열린다.

import {adventureDay, seasonOfMonth, worldTime} from './world-clock.js';
import {floorByNumber, lootInZone, towerItemSpec} from './tower-db.js';
import {formatMoney} from './currency.js';
import {changePlayResource, playResource} from './play-resources.js';

export const ANOMALY_VERSION = 1;

export const ANOMALY_KINDS = Object.freeze({
  'veil-mist': Object.freeze({
    id: 'veil-mist',
    name: '짙은 침식 안개',
    shortName: '침식 안개',
    rule: '시야가 가려진 변이 층에서 흔적과 바람결만으로 길을 가른다.',
    xpBase: 85,
    coinsBase: 14,
  }),
  'mana-surge': Object.freeze({
    id: 'mana-surge',
    name: '마력 역류',
    shortName: '마력 역류',
    rule: '불안정하게 솟구치는 지맥 마력을 진정시키고 순도 높은 잔류를 회수한다.',
    xpBase: 90,
    coinsBase: 16,
  }),
  'echo-boss': Object.freeze({
    id: 'echo-boss',
    name: '잔향 강적 재출현',
    shortName: '강적 잔향',
    rule: '격퇴했던 층 주인의 변이 잔향과 다시 맞붙어 한계를 시험한다.',
    xpBase: 110,
    coinsBase: 18,
  }),
  'golden-vein': Object.freeze({
    id: 'golden-vein',
    name: '황금 침식 맥',
    shortName: '침식 광맥',
    rule: '변이 틈새로 드러난 희귀 광맥과 지역 재료를 발 빠르게 수확한다.',
    xpBase: 80,
    coinsBase: 22,
  }),
});

const ANOMALY_ORDER = Object.freeze(['veil-mist', 'mana-surge', 'echo-boss', 'golden-vein']);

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

// ------------------------------------------------------------------ 저장 · 검증

export function validAnomalyState(rec) {
  if (rec === undefined) return true;
  if (!plain(rec) || rec.version !== ANOMALY_VERSION) return false;
  if (!whole(rec.totalCleared) || rec.totalCleared > 100000) return false;
  if (!plain(rec.clearedByDay)) return false;
  const entries = Object.entries(rec.clearedByDay);
  if (entries.length > 30) return false;
  for (const [dayKey, floors] of entries) {
    if (!/^[1-9]\d{0,6}$/u.test(dayKey) || !Array.isArray(floors) || floors.length > 4) return false;
    if (!floors.every(f => Number.isSafeInteger(f) && f >= 1 && f <= 200)) return false;
  }
  return true;
}

function ensureAnomalyState(state) {
  if (!plain(state?.field)) return null;
  if (!plain(state.field.anomalies) || !validAnomalyState(state.field.anomalies)) {
    state.field.anomalies = {version: ANOMALY_VERSION, totalCleared: 0, clearedByDay: {}};
  }
  return state.field.anomalies;
}

function clearedFloorsForDay(state, day) {
  const rec = state?.field?.anomalies;
  if (!plain(rec) || !validAnomalyState(rec)) return [];
  return rec.clearedByDay[String(day)] || [];
}

// ------------------------------------------------------------------ 오늘의 변이 층 계산

export function dailyTowerAnomalies(state) {
  const cleared = (state?.tower?.clearedFloors || [])
    .filter(f => Number.isSafeInteger(f) && f >= 1 && f <= 200)
    .sort((a, b) => a - b);
  if (!cleared.length) return [];

  const day = state?.clock ? adventureDay(state.clock) + 1 : 1;
  const month = state?.clock ? worldTime(state).month : 1;
  const season = seasonOfMonth(month);
  const done = new Set(clearedFloorsForDay(state, day));
  const count = cleared.length >= 4 ? 2 : 1;
  const picked = [];
  const used = new Set();

  for (let slot = 0; slot < count; slot++) {
    const h = hash32(`${state?.id || 'slot'}|anomaly|${day}|${slot}`);
    let idx = h % cleared.length;
    while (used.has(cleared[idx]) && used.size < cleared.length) {
      idx = (idx + 1) % cleared.length;
    }
    const floor = cleared[idx];
    used.add(floor);
    const kindId = ANOMALY_ORDER[(h >>> 4) % ANOMALY_ORDER.length];
    const kind = ANOMALY_KINDS[kindId];
    const meta = floorByNumber(floor);
    picked.push({
      day,
      season,
      floor,
      place: 'tower' + floor,
      zoneId: meta?.zoneId || 'Z01',
      zoneName: meta?.zoneName || '탑',
      dungeonName: meta?.dungeonName || `${floor}층`,
      boss: meta?.boss || '변이 개체',
      kindId,
      kindName: kind.name,
      shortName: kind.shortName,
      rule: kind.rule,
      xp: kind.xpBase + floor * 2,
      coins: kind.coinsBase + floor,
      cleared: done.has(floor),
    });
  }
  return picked;
}

export function activeAnomalyHere(state) {
  const floor = state?.tower?.activeFloor;
  if (!Number.isInteger(floor) || state?.place !== 'tower' + floor) return null;
  return dailyTowerAnomalies(state).find(a => a.floor === floor && !a.cleared) || null;
}

// ------------------------------------------------------------------ 현장 행동 카드

export function towerAnomalyActions(state) {
  if (!state || state.pendingReply) return [];
  const anomaly = activeAnomalyHere(state);
  if (!anomaly) return [];

  const zoneMats = lootInZone(anomaly.zoneId).filter(item => item.acquisitionType === '지역 재료');
  const bonusMat = anomaly.kindId === 'golden-vein' && zoneMats.length
    ? towerItemSpec(zoneMats[0].name)
    : null;

  const title = anomaly.kindId === 'echo-boss'
    ? `[변이 원정 · ${anomaly.kindName}] ${anomaly.floor}층 ${anomaly.boss}의 변이 잔향에 재도전한다`
    : `[변이 원정 · ${anomaly.kindName}] ${anomaly.season} 변이가 열린 ${anomaly.floor}층을 돌파한다`;

  const extraText = anomaly.kindId === 'veil-mist'
    ? '짙은 안개 결을 끝까지 읽어 내 집중(+1)을 얻었다.'
    : anomaly.kindId === 'mana-surge'
      ? '역류하던 마력을 안정화하며 MP를 회복했다.'
      : anomaly.kindId === 'golden-vein' && bonusMat
        ? `변이 틈새에서 ${bonusMat.name} 1개를 추가로 캐냈다.`
        : `${anomaly.boss}의 변이 잔향을 정면으로 꺾고 한 단계 더 단련했다.`;

  return [{
    id: `anomaly:${anomaly.day}:f${anomaly.floor}:${anomaly.kindId}`,
    place: anomaly.place,
    repeatable: true,
    fieldUtility: true,
    label: `${title} (+${formatMoney(anomaly.coins)} · +${anomaly.xp} XP)`,
    invitation: `오늘(${anomaly.season}) ${anomaly.floor}층 ${anomaly.dungeonName}에 「${anomaly.kindName}」 변이가 열렸다. ${anomaly.rule}`,
    people: [],
    prose: `${anomaly.dungeonName} 안쪽에 평소와 다른 ${anomaly.kindName} 기운이 감돈다. 이미 밟아 본 지형 감각과 실전 경험을 총동원해 변이 구간을 돌파했다. ${extraText}`,
    dialogue: [],
    receipt: `[변이 원정 · ${anomaly.floor}층 ${anomaly.kindName}] 돌파 완료 · ${formatMoney(anomaly.coins)} · 원정 +${anomaly.xp} XP${bonusMat ? ` · ${bonusMat.name} ×1` : ''}.`,
    applyField(s) {
      const rec = ensureAnomalyState(s);
      if (!rec) return;
      const key = String(anomaly.day);
      const list = rec.clearedByDay[key] || [];
      if (!list.includes(anomaly.floor)) list.push(anomaly.floor);
      rec.clearedByDay[key] = list;
      // 최근 14일 기록만 보관해 저장 비대 방지
      const keys = Object.keys(rec.clearedByDay).map(Number).sort((a, b) => a - b);
      while (keys.length > 14) delete rec.clearedByDay[String(keys.shift())];
      rec.totalCleared += 1;

      if (Number.isSafeInteger((s.field?.coins ?? 0) + anomaly.coins)) {
        s.field.coins = (s.field?.coins ?? 0) + anomaly.coins;
      }
      if (s.career) s.career.bonusXp = (s.career.bonusXp || 0) + anomaly.xp;
      if (anomaly.kindId === 'veil-mist') s.field.focused = true;
      if (anomaly.kindId === 'mana-surge') {
        const mp = playResource(s, 'mp');
        if (mp.maximum !== null && mp.current < mp.maximum) {
          changePlayResource(s, 'mp', Math.min(mp.maximum - mp.current, 6));
        }
      }
      if (bonusMat) s.items[bonusMat.id] = (s.items[bonusMat.id] || 0) + 1;
    },
  }];
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델 & AI 문맥

export function towerAnomalyView(state) {
  const list = dailyTowerAnomalies(state);
  if (!list.length) return null;
  const totalCleared = state?.field?.anomalies?.totalCleared || 0;
  return {
    list,
    open: list.filter(a => !a.cleared),
    totalCleared,
  };
}

export function towerAnomalySceneRule(state) {
  const here = activeAnomalyHere(state);
  if (!here) return null;
  return `현재 ${here.floor}층 ${here.dungeonName}에는 오늘의 변이 「${here.kindName}」이(가) 열려 있다(${here.rule}). 평소보다 낯설고 긴장된 분위기를 살린다.`;
}
