// 생체 형질 · 약점 돌발 이벤트 (Flaw & Bio Triggers) 및 3회 극복 성장 시스템.
// 최소 게임 24시간 쿨다운을 두며, 3회 극복 시 영구 보정(「극복한 흔적」)으로 승화한다.

import {isNightHour, isRainyWeather, worldTime, worldWeather} from './world-clock.js';
import {travellingParty} from './party.js';
import {changePlayResource} from './play-resources.js';
import {personalArcCompanionCareBonus} from './personal-arcs.js';

export const FLAW_STATE_VERSION = 1;
export const FLAW_COOLDOWN_MINUTES = 24 * 60;
export const FLAW_OVERCOME_TARGET = 3;
export const INSOMNIA_HOURS_THRESHOLD = 20;

// 도시록 정본상 강한 형질 또는 요양소 전문 동료.
// 원새벽은 미진단 지연성 오메가이므로 공명 대상에 포함하지 않는다(비밀 보호).
const STRONG_BIO_COMPANIONS = new Set(['사현서', '사현우', '해원결', '채이레', '천태율']);
const NOISE_PLACES = new Set(['bellgate', 'redforge']);
const WET_PLACES = new Set(['floodgarden', 'sumbi', 'glowmarsh']);
const TEMP_PLACES = new Set(['snowcrest', 'feverbloom', 'sunveil', 'havvik', 'bokholm', 'lysdal', 'turna', 'solfara']);

export const FLAW_CATALOG = Object.freeze({
  'bio-resonance': Object.freeze({
    id: 'bio-resonance',
    name: '형질 공명',
    shortName: '형질 과민',
    resilienceTitle: '길들인 파장',
    resilienceSummary: '비·안개 날과 동행 중 호흡 안정 · 형질 돌발 종료.',
    triggerLabel: '비·안개 날, 밀폐된 탑 층, 강한 형질 동료와 동행 시',
  }),
  'flaw-noise': Object.freeze({
    id: 'flaw-noise',
    name: '청각 과부하',
    shortName: '소음 과민',
    resilienceTitle: '맑은 귀',
    resilienceSummary: '종소리·소음 흔들림 해소 · 조사 집중 안정.',
    triggerLabel: '종문성·노을쇠·전투 직후 탑 층',
  }),
  'flaw-wet': Object.freeze({
    id: 'flaw-wet',
    name: '감각 번짐',
    shortName: '젖음 과민',
    resilienceTitle: '젖지 않는 감각',
    resilienceSummary: '비·물가 환경 피로 저항 · 감각 혼선 해소.',
    triggerLabel: '비 오는 날, 물버들뜰·숨비곶·반딧늪',
  }),
  'flaw-solitude': Object.freeze({
    id: 'flaw-solitude',
    name: '고독 동요',
    shortName: '고독 트라우마',
    resilienceTitle: '혼자서도 딛는 발',
    resilienceSummary: '단독 탐사 시 동요 해소 · 심리 안정.',
    triggerLabel: '동료 없이 탑 층 또는 밤 낯선 마을에 있을 때',
  }),
  'flaw-insomnia': Object.freeze({
    id: 'flaw-insomnia',
    name: '과로·불면 탈진',
    shortName: '불면·과로',
    resilienceTitle: '긴 밤의 호흡',
    resilienceSummary: '장기 야간 활동 피로 저항.',
    triggerLabel: '휴식·숙박 없이 20시간 이상 활동 시',
  }),
  'flaw-temperature': Object.freeze({
    id: 'flaw-temperature',
    name: '체온 과민',
    shortName: '한기·열기 취약',
    resilienceTitle: '단단해진 체온',
    resilienceSummary: '한기·열기 환경 피로 기본 저항.',
    triggerLabel: '눈마루·열꽃성·해가림·극지/고열 지역',
  }),
});

export const FLAW_ORDER = Object.freeze([
  'bio-resonance',
  'flaw-noise',
  'flaw-wet',
  'flaw-solitude',
  'flaw-insomnia',
  'flaw-temperature',
]);

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

// ------------------------------------------------------------------ 감지

export function detectFlawIds(player) {
  if (!player) return [];
  const found = [];
  const add = id => {
    if (Object.hasOwn(FLAW_CATALOG, id) && !found.includes(id) && found.length < 2) found.push(id);
  };
  const bio = String(player.bio || '');
  const limits = String(player.sheet?.limits || '');
  const traits = player.traits || {};

  // 1. 생체 형질 공명 (알파/오메가이면서 강도 7 이상이거나 향/페로몬 민감·억제제 언급)
  if ((traits.type === '알파' || traits.type === '오메가')
    && ((traits.strength != null && traits.strength >= 7)
      || /향|페로몬|억제제|러트|히트|민감|예민|극우성|우성/u.test(bio + ' ' + limits))) {
    add('bio-resonance');
  }
  // 2. 약점·제약 및 감각 과민
  if (/소음|종소리|종이\s*울린|망치|큰\s*소리|청각|진동/u.test(limits) || traits.senses?.includes('청각')) {
    add('flaw-noise');
  }
  if (/젖|물기|비에|손이\s*젖|습기|촉각/u.test(limits) || traits.senses?.includes('촉각')) {
    add('flaw-wet');
  }
  if (/혼자|고독|동료와\s*약속|어둠|외로|홀로/u.test(limits)) {
    add('flaw-solitude');
  }
  if (/불면|잠이\s*안|과로|밤샘|수면/u.test(limits)) {
    add('flaw-insomnia');
  }
  if (/추위|한기|열기|더위|저체온|고열|체온/u.test(limits) || traits.senses?.includes('추위') || traits.senses?.includes('열')) {
    add('flaw-temperature');
  }
  return found;
}

// ------------------------------------------------------------------ 저장 · 검증 · 복원

export function initialFlawState(player) {
  const active = detectFlawIds(player);
  if (!active.length) return null;
  return {
    version: FLAW_STATE_VERSION,
    overcome: {},
    lastTriggeredAt: {},
    stabilizedUntil: 0,
  };
}

export function validFlawState(rec) {
  if (rec === undefined) return true;
  if (!plain(rec)) return false;
  if (rec.version !== FLAW_STATE_VERSION) return false;
  if (!plain(rec.overcome) || !plain(rec.lastTriggeredAt)) return false;
  if (!whole(rec.stabilizedUntil)) return false;
  for (const [k, v] of Object.entries(rec.overcome)) {
    if (!Object.hasOwn(FLAW_CATALOG, k) || !whole(v) || v > 99) return false;
  }
  for (const [k, v] of Object.entries(rec.lastTriggeredAt)) {
    if (!Object.hasOwn(FLAW_CATALOG, k) || !whole(v)) return false;
  }
  return true;
}

export function restoreFlawState(state) {
  if (!plain(state) || !plain(state.field)) return null;
  if (plain(state.field.flawState) && validFlawState(state.field.flawState)) {
    return state.field.flawState;
  }
  const detected = initialFlawState(state.player);
  if (detected) state.field.flawState = detected;
  return detected;
}

export function flawState(state) {
  if (plain(state?.field?.flawState) && validFlawState(state.field.flawState)) {
    return state.field.flawState;
  }
  return initialFlawState(state?.player);
}

export function ensureFlawState(state) {
  if (!plain(state?.field)) return null;
  if (plain(state.field.flawState) && validFlawState(state.field.flawState)) {
    return state.field.flawState;
  }
  const created = initialFlawState(state.player);
  if (created) state.field.flawState = created;
  return created;
}

// ------------------------------------------------------------------ 극복 & 패시브 조회

export function hasFlawResilience(state, flawId) {
  const rec = flawState(state);
  return Boolean(rec && (rec.overcome?.[flawId] || 0) >= FLAW_OVERCOME_TARGET);
}

export function flawResilienceList(state) {
  const ids = detectFlawIds(state?.player);
  return ids.filter(id => hasFlawResilience(state, id)).map(id => FLAW_CATALOG[id]);
}

export function flawClimateResilience(state, place) {
  if (hasFlawResilience(state, 'flaw-temperature') && TEMP_PLACES.has(place)) return true;
  if (hasFlawResilience(state, 'flaw-wet') && WET_PLACES.has(place)) return true;
  return false;
}

// ------------------------------------------------------------------ 조건 체크 & 돌발 행동 카드

function minutesSinceLastRest(state) {
  const now = state?.clock?.elapsedMinutes ?? 0;
  let lastRest = 0;
  for (let i = (state?.log?.length || 0) - 1; i >= 0; i--) {
    const line = state.log[i];
    if (line?.role === 'player' && ['inn-rest', 'rest-until-morning', 'nap'].includes(line.sceneAction)) {
      if (Number.isSafeInteger(line.clockMinutes)) { lastRest = line.clockMinutes; break; }
      // 근사치: 최근 휴식 턴이 3턴 이내면 충분한 휴식으로 간주
      if ((state.turn - (line.turn || 0)) <= 3) return 0;
      break;
    }
  }
  return Math.max(0, now - lastRest);
}

function triggerMatchesCondition(state, flawId) {
  const place = state?.place || '';
  const now = state?.clock?.elapsedMinutes ?? 0;
  const time = state?.clock ? worldTime(state) : {hour: 8};
  const weather = state?.clock ? worldWeather(state) : {id: 'clear'};
  const party = travellingParty(state);
  const inTower = /^tower[1-9]/u.test(place);

  switch (flawId) {
    case 'bio-resonance': {
      const rec = flawState(state);
      if (rec && rec.stabilizedUntil > now) return false;
      const wetWeather = isRainyWeather(weather.id) || weather.id === 'mist';
      const strongPartner = party.some(name => STRONG_BIO_COMPANIONS.has(name));
      return wetWeather || inTower || strongPartner;
    }
    case 'flaw-noise':
      return NOISE_PLACES.has(place) || inTower;
    case 'flaw-wet':
      return isRainyWeather(weather.id) || WET_PLACES.has(place);
    case 'flaw-solitude':
      return party.length === 0 && (inTower || isNightHour(time.hour));
    case 'flaw-insomnia':
      return minutesSinceLastRest(state) >= INSOMNIA_HOURS_THRESHOLD * 60;
    case 'flaw-temperature':
      return TEMP_PLACES.has(place);
    default:
      return false;
  }
}

export function activeFlawTrigger(state) {
  // 0턴 프롤로그 직후에는 뜨지 않게 한다.
  if (!state || !(state.turn >= 1) || state.pendingReply) return null;
  const ids = detectFlawIds(state.player);
  if (!ids.length) return null;
  const rec = flawState(state);
  const now = state.clock?.elapsedMinutes ?? 0;

  for (const id of ids) {
    if (hasFlawResilience(state, id)) continue;
    const last = rec?.lastTriggeredAt?.[id];
    if (Number.isSafeInteger(last) && (now - last) < FLAW_COOLDOWN_MINUTES) continue;
    if (triggerMatchesCondition(state, id)) return FLAW_CATALOG[id];
  }
  return null;
}

function companionCareLine(flawId, partner) {
  if (flawId === 'bio-resonance') {
    if (partner === '해원결') return '숨을 먼저 천천히 맞추세요. 제가 시간 간격을 짚어 드릴 테니, 괜찮아질 때까지 여기 앉아 계셔도 됩니다.';
    if (partner === '천태율') return '야, 얼굴이 하얗네. 억제제 무리해서 먹지 말고 물부터 한 모금 넘겨라. 잠시 쉬었다 가자.';
    if (partner === '사현서') return '⋯무리하지 마. 숨이 가빠지면 먼저 말해. 내가 바람막이 쪽에 설 테니 여기서 잠깐 쉬어.';
    if (partner === '사현우') return '괜찮으세요⋯? 제 외투라도 덮고 계세요. 향이 잦아들 때까지 곁에 있을게요.';
    return '잠깐 숨부터 돌리자. 혼자 버티려고 하지 말고, 내가 곁에서 속도 맞춰 줄게.';
  }
  if (flawId === 'flaw-noise') return '종소리 멎을 때까지 내가 앞쪽 신호를 대신 볼게. 귀 막고 잠깐 쉬어.';
  if (flawId === 'flaw-wet') return '수건부터 써. 손이 마를 때까지 지도는 내가 대신 들고 갈게.';
  if (flawId === 'flaw-temperature') return '손끝이 차네. 잠깐 바람 피해서 몸 좀 녹이고 가자.';
  return '무리하지 마. 잠깐 멈춰 서서 호흡부터 고르고 가자.';
}

export function flawTriggerActions(state) {
  const trigger = activeFlawTrigger(state);
  if (!trigger || !state?.place) return [];
  const rec = flawState(state);
  const currentCount = rec?.overcome?.[trigger.id] || 0;
  const nextCount = currentCount + 1;
  const willMaster = nextCount >= FLAW_OVERCOME_TARGET;
  const party = travellingParty(state);
  const helper = party.find(name => STRONG_BIO_COMPANIONS.has(name)) || party[0] || null;
  const careBonus = personalArcCompanionCareBonus(state);
  const actions = [];

  const markOvercome = (s, {mpCost = 0, hpCost = 0, focus = false, stabilize = false} = {}) => {
    const cur = ensureFlawState(s);
    if (!cur) return;
    cur.lastTriggeredAt[trigger.id] = s.clock?.elapsedMinutes ?? 0;
    if (stabilize) {
      cur.stabilizedUntil = (s.clock?.elapsedMinutes ?? 0) + (3 * 24 * 60);
    } else {
      cur.overcome[trigger.id] = Math.min(FLAW_OVERCOME_TARGET, (cur.overcome[trigger.id] || 0) + 1);
    }
    if (mpCost > 0) changePlayResource(s, 'mp', -mpCost);
    if (hpCost > 0) changePlayResource(s, 'hp', -hpCost);
    if (focus && s.field) s.field.focused = true;
  };

  const masterTail = willMaster
    ? ` — 극복 완료! 영구 보정 「${trigger.resilienceTitle}」(${trigger.resilienceSummary}) 획득.`
    : ` (극복 ${nextCount}/${FLAW_OVERCOME_TARGET})`;

  // 선택 1: 스스로 정면 극복
  const soloMp = trigger.id === 'bio-resonance' ? 2 : 0;
  const soloHp = trigger.id === 'flaw-insomnia' || trigger.id === 'flaw-solitude' ? 1 : 0;
  actions.push({
    id: `flaw:${trigger.id}:endure`,
    place: state.place,
    repeatable: true,
    fieldUtility: true,
    label: `[${trigger.name}] 호흡을 고르고 스스로 버텨 낸다${soloMp ? ` (MP −${soloMp})` : soloHp ? ` (HP −${soloHp})` : ''} · 극복 ${nextCount}/${FLAW_OVERCOME_TARGET}`,
    invitation: `${trigger.name} 기운이 밀려온다(${trigger.triggerLabel}). 스스로 버텨 내면 약점을 다스리는 힘이 쌓인다.`,
    people: [],
    prose: `${trigger.name}의 파동이 한 차례 스치고 지나간다. 벽에 손을 짚고 길게 숨을 내쉬며 흐트러진 감각을 제자리로 돌려놓는다. 버텨 낸 만큼 다음번에는 한결 덜 흔들릴 것 같다.`,
    dialogue: [],
    receipt: `[${trigger.name}] 스스로 버텨 냈다${soloMp ? ` · MP −${soloMp}` : soloHp ? ` · HP −${soloHp}` : ''}${masterTail}`,
    applyField(s) { markOvercome(s, {mpCost: soloMp, hpCost: soloHp, focus: willMaster}); },
  });

  // 선택 2: 동행 동료에게 도움 청하기 (동료가 있을 때)
  if (helper) {
    const trustGain = (trigger.id === 'bio-resonance' ? 3 : 2) + careBonus;
    actions.push({
      id: `flaw:${trigger.id}:partner`,
      place: state.place,
      repeatable: true,
      fieldUtility: true,
      label: `[${trigger.name}] ${helper}에게 곁을 부탁해 함께 넘긴다 (신뢰 +${trustGain} · 집중 +1)`,
      invitation: `곁에 ${helper}이(가) 있다. 혼자 참는 대신 솔직하게 상태를 알리고 도움을 청할 수 있다.`,
      people: [helper],
      affinityShift: [{person: helper, points: trustGain}],
      prose: `${helper}에게 지금 상태를 짧게 알리자, ${helper}이(가) 걸음을 늦추고 바람을 막아 서며 숨을 고를 시간을 만들어 준다. 덕분에 흔들리던 감각이 금세 가라앉고 머리가 맑아진다.`,
      dialogue: [{speaker: helper, text: companionCareLine(trigger.id, helper)}],
      receipt: `[${trigger.name}] ${helper}의 도움으로 넘겼다 · ${helper} 신뢰 +${trustGain} · 집중(+1)${masterTail}`,
      applyField(s) { markOvercome(s, {focus: true}); },
    });
  }

  // 선택 3: 형질 전용 약초 안정화 (3일간 발작 면제)
  if (trigger.id === 'bio-resonance') {
    const hasHerb = (state.items?.['item.town.herb-bundle'] || 0) > 0;
    actions.push({
      id: `flaw:${trigger.id}:stabilize`,
      place: state.place,
      repeatable: true,
      fieldUtility: true,
      label: hasHerb
        ? '[형질 공명] 약초 다발로 진정제를 달여 3일간 파장을 안정시킨다'
        : '[형질 공명] 잠시 한쪽에 물러나 파장이 가라앉길 기다린다 (패널티 없음)',
      invitation: '억지로 버티지 않고 파장을 가라앉힐 수 있다. 약초 다발이 있으면 사흘 동안 안정 상태가 이어진다.',
      people: [],
      prose: hasHerb
        ? '가방에서 약초 다발을 꺼내 진정 차를 우려 마신다. 어지럽던 형질의 파장이 차분하게 가라앉아 사흘쯤은 무리 없이 걸을 수 있겠다.'
        : '바람이 잘 통하는 처마 아래에 잠깐 앉아 어지러움이 가라앉기를 기다린다. 무리하지 않은 덕에 큰 소모 없이 다시 일어설 수 있었다.',
      dialogue: [],
      receipt: hasHerb
        ? '[형질 공명] 약초 다발 ×1을 사용해 3일간 형질 파장을 안정시켰다.'
        : '[형질 공명] 잠시 물러나 파장을 진정시켰다 (24시간 쿨다운).',
      applyField(s) {
        if (hasHerb) s.items['item.town.herb-bundle'] = Math.max(0, (s.items['item.town.herb-bundle'] || 0) - 1);
        markOvercome(s, {stabilize: true});
      },
    });
  }

  return actions;
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델 & AI 문맥

export function flawTriggerView(state) {
  const ids = detectFlawIds(state?.player);
  if (!ids.length) return null;
  const rec = flawState(state);
  const current = activeFlawTrigger(state);
  const items = ids.map(id => {
    const spec = FLAW_CATALOG[id];
    const count = rec?.overcome?.[id] || 0;
    const mastered = count >= FLAW_OVERCOME_TARGET;
    return {
      id,
      name: spec.name,
      shortName: spec.shortName,
      count: Math.min(FLAW_OVERCOME_TARGET, count),
      target: FLAW_OVERCOME_TARGET,
      mastered,
      activeNow: current?.id === id,
      resilienceTitle: spec.resilienceTitle,
      resilienceSummary: spec.resilienceSummary,
      triggerLabel: spec.triggerLabel,
    };
  });
  return {items, activeNow: current};
}

export function flawTriggerSceneRule(state) {
  const view = flawTriggerView(state);
  if (!view) return null;
  const parts = [];
  if (view.activeNow) {
    parts.push(`현재 등반자에게 「${view.activeNow.name}」 기운이 올라오고 있어(${view.activeNow.triggerLabel}) 숨이 가쁘거나 감각이 예민하다.`);
  }
  const mastered = view.items.filter(i => i.mastered).map(i => i.resilienceTitle);
  if (mastered.length) {
    parts.push(`등반자는 자신의 제약을 이겨 내 「${mastered.join(' · ')}」의 침착함을 갖췄다.`);
  }
  return parts.length ? parts.join(' ') : null;
}
