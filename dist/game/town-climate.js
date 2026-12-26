import {worldTime} from './world-clock.js';
import {isSarawaMonsoon} from './sarawa-river.js';
import {wardrobeCovers} from './wardrobe-state.js';
import {affiliationClimateResist} from './affiliations.js';
import {flawClimateResilience} from './flaw-triggers.js';

// 바깥 마을 가운데 날씨나 관습이 장면 규칙이 되는 곳.
// 한기: 따뜻한 옷 없이 바깥일을 하면 환경 피로가 쌓인다. 여관에서 자면 풀린다.
// 묵언 시각: 매시 정각부터 종이 울리는 동안은 말 없이 장면이 흐른다.
const SVALEN_COLD = Object.freeze({
  label: '극지 한기',
  warmItems: Object.freeze(['item.town.polar-parka', 'item.town.fur-cloak', 'item.town.trade-woolshawl']),
  warmNames: '방풍 털망토나 설산 털외투',
});

const MIRZAR_GLARE = Object.freeze({
  label: '소금 눈부심',
  warmItems: Object.freeze(['item.town.salt-goggles', 'item.town.shade-hood']),
  warmNames: '소금 눈부심 색안경이나 차양 두건',
});

const SARAWA_JUNGLE = Object.freeze({
  label: '정글 습기·독초',
  warmItems: Object.freeze(['item.town.jungle-balm']),
  warmNames: '정글 방충 수지 연고',
});

const NEVRA_MANA = Object.freeze({
  label: '마력 과포화',
  warmItems: Object.freeze(['item.town.lead-coat', 'item.town.mana-umbrella']),
  warmNames: '납실 안감 외투나 마력 차단 우산',
});

export const COLD_TOWNS = Object.freeze({
  snowcrest: Object.freeze({
    label: '한기',
    warmItems: Object.freeze(['item.town.fur-cloak', 'item.town.trade-woolshawl']),
    warmNames: '설산 털외투나 양털 숄',
  }),
  havvik: SVALEN_COLD,
  bokholm: SVALEN_COLD,
  lysdal: SVALEN_COLD,
  turna: SVALEN_COLD,
  tarkan: MIRZAR_GLARE,
  nazir: MIRZAR_GLARE,
  rumanga: SARAWA_JUNGLE,
  'prasat-mula': SARAWA_JUNGLE,
  kaliska: NEVRA_MANA,
  belgora: NEVRA_MANA,
  yarna: NEVRA_MANA,
  // 열꽃성 성 안(검역 관문을 지난 뒤)에서는 마스크나 검역 외투 없이 오래 머물면 열기가 오른다.
  feverbloom: Object.freeze({
    label: '열기',
    warmItems: Object.freeze(['item.field.herb-mask', 'item.town.quarantine-coat']),
    warmNames: '약초 마스크나 검역 외투',
    afterEvent: 'quarantine-gate',
  }),
  solfara: Object.freeze({
    label: '유황 연기',
    warmItems: Object.freeze(['item.town.sulfur-mask', 'item.field.herb-mask', 'item.town.quarantine-coat']),
    warmNames: '유황 차단 천 마스크나 약초 마스크',
  }),
});

export const SVALEN_PLACES = new Set(['havvik', 'bokholm', 'lysdal', 'turna']);

export function polarLight(state) {
  if (!SVALEN_PLACES.has(state?.place) || !state?.clock) return null;
  const {month} = worldTime(state);
  if (month >= 5 && month <= 8) return {kind: 'midnight-sun', label: '백야'};
  if (month >= 11 || month <= 2) return {kind: 'polar-night', label: '극야'};
  return null;
}

export function montpetraDebate(state) {
  if (state?.place !== 'montpetra' || !state?.clock) return false;
  const {weekday, hour} = worldTime(state);
  return weekday === '수' && hour >= 13 && hour < 17;
}

export function blancfortNewspaper(state) {
  if (state?.place !== 'blancfort' || !state?.clock) return false;
  const {day, hour} = worldTime(state);
  return day % 3 === 1 && hour >= 12 && hour < 18;
}

export function kasbarNoonShade(state) {
  if (state?.place !== 'kasbar' || !state?.clock) return false;
  const {hour} = worldTime(state);
  return hour >= 12 && hour < 14;
}

export function isNullMagicZone(state) {
  return state?.place === 'sorvin';
}

export function belgoraManaCurfew(state) {
  if (state?.place !== 'belgora' || !state?.clock) return false;
  const {hour} = worldTime(state);
  return hour >= 0 && hour < 5;
}

export const BELL_SILENCE_TOWNS = Object.freeze({
  snowcrest: Object.freeze({minutes: 10, from: 5, to: 22}),
});

const newTrail = () => ({environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {}, lining: null, brace: null});

export function coldExposure(state) {
  const cold = COLD_TOWNS[state?.place];
  if (!cold) return null;
  if (cold.afterEvent && !state.log?.some(line => line.role === 'system' && line.cityEvent === cold.afterEvent)) return null;
  const outfit = wardrobeCovers(state, state.place);
  const affResist = affiliationClimateResist(state, state.place);
  const flawResist = flawClimateResilience(state, state.place);
  const warm = cold.warmItems.some(id => (state.items?.[id] || 0) > 0) || Boolean(outfit) || affResist || flawResist;
  return {label: cold.label, warm, warmNames: cold.warmNames, ...(outfit ? {outfit: outfit.name} : {}), ...(affResist ? {affiliationResist: true} : {}), ...(flawResist ? {flawResist: true} : {})};
}

// 바깥일 한 번마다 환경 피로 +1 (최대 5). 막았거나 쌓이지 않았으면 빈 문자열.
export function applyColdExposure(state) {
  const cold = coldExposure(state);
  if (!cold || cold.warm || !state.tower) return '';
  const trail = (state.tower.npcTrail ||= newTrail());
  if ((trail.fatigue || 0) >= 5) return '';
  trail.fatigue = (trail.fatigue || 0) + 1;
  return `${cold.label} · 환경 피로 +1 (${cold.warmNames}이 있거나 의상실 기후복을 입으면 막을 수 있다)`;
}

export function bellSilence(state) {
  const rule = BELL_SILENCE_TOWNS[state?.place];
  if (!rule || !state.clock) return null;
  const time = worldTime(state);
  return time.hour >= rule.from && time.hour < rule.to && time.minute < rule.minutes ? {hour: time.hour} : null;
}

// AI 장면에 붙이는 이 마을만의 규칙 한 줄.
export function localSceneRule(state) {
  const rules = [];
  if (bellSilence(state)) rules.push('지금은 눈마루의 묵언 시각이다. 종이 울리는 동안 현지 주민과 순례자는 말하지 않고 손짓·눈빛·행동으로만 반응한다. 등반자가 말을 걸면 손바닥을 펴 보인다. 대사는 종이 그친 뒤에만 쓴다.');
  if (state?.place === 'feverbloom') rules.push('열꽃성은 역병으로 성문을 닫은 폐허다. 쓸쓸함과 애도를 중심으로 쓰고, 시신·병든 몸·고어는 묘사하지 않는다. 남겨진 물건과 이름으로 그날을 보여 준다. 빈집의 물건은 등반자가 고르기 전에는 줍거나 가져가지 않는다.');
  const cold = coldExposure(state);
  if (cold && state.place === 'feverbloom') rules.push(cold.warm
    ? '등반자는 약초 마스크나 검역 외투를 갖추고 성 안을 걷는다.'
    : '등반자는 마스크 없이 성 안에 있어 머리가 무겁고 열기가 오른다.');
  else if (cold && ['kaliska', 'belgora', 'yarna'].includes(state?.place)) rules.push(cold.warm
    ? '네브라의 짙은 지맥 안개에 마력이 가득하다. 등반자는 납실 안감 외투나 마력 차단 우산으로 마력 멀미를 막는다.'
    : '네브라의 짙은 지맥 안개에 마력이 가득하다. 등반자는 차단 장비가 없어 관자놀이가 지끈거리는 마력 멀미를 느낀다.');
  else if (cold && (state?.place === 'rumanga' || state?.place === 'prasat-mula')) rules.push(cold.warm
    ? '울창한 원시 정글의 습기와 독초 기운이 짙다. 등반자는 방충 수지 연고를 발라 숲의 피로를 막는다.'
    : '울창한 원시 정글의 습기와 독초 기운이 짙다. 등반자는 방충 연고가 없어 습기와 벌레에 금세 지친다.');
  else if (cold && (state?.place === 'tarkan' || state?.place === 'nazir')) rules.push(cold.warm
    ? '하얀 소금 평원에 햇볕이 강하게 반사된다. 등반자는 색안경이나 차양 두건으로 눈부심을 막는다.'
    : '하얀 소금 평원에 햇볕이 강하게 반사된다. 등반자는 눈부심을 가릴 도구가 없어 눈을 찡그리며 걷는다.');
  else if (cold && state?.place === 'solfara') rules.push(cold.warm
    ? '솔파라 고원은 유황 연기가 피어오르는 화산 지대다. 등반자는 마스크를 갖추어 매캐한 연기를 막는다.'
    : '솔파라 고원은 유황 연기가 피어오르는 화산 지대다. 등반자는 마스크가 없어 목이 칼칼하고 눈이 시리다.');
  else if (cold && SVALEN_PLACES.has(state?.place)) rules.push(cold.warm
    ? '스발렌은 매서운 빙해 바람이 부는 극지다. 등반자는 방한 외투를 갖추어 한기를 막는다.'
    : '스발렌은 매서운 빙해 바람이 부는 극지다. 등반자는 방한 외투가 없어 손끝이 얼고 숨이 하얗게 흩어진다.');
  else if (cold) rules.push(cold.warm
    ? '눈마루는 늘 눈이 내리는 추운 고을이다. 등반자는 따뜻한 옷을 갖추어 한기를 견딘다.'
    : '눈마루는 늘 눈이 내리는 추운 고을이다. 등반자는 따뜻한 옷이 없어 손발이 시리고 숨이 하얗게 언다.');
  const polar = polarLight(state);
  if (polar?.kind === 'midnight-sun') rules.push('지금 스발렌은 백야 철이다. 밤늦은 시각에도 수평선 위로 해가 완전히 지지 않아 하늘이 은빛으로 훤하다.');
  else if (polar?.kind === 'polar-night') rules.push('지금 스발렌은 극야 철이다. 한낮에도 밤하늘에 별빛과 오로라가 흔들리며 거리마다 등불을 밝힌다.');
  if (state?.place === 'bokholm') rules.push('보크홀름은 대도서관을 품은 조용한 책마을이다. 골목과 도서관 안뜰에서는 모두 발소리와 말소리를 낮추고, 급한 소식은 종 대신 창틀에 색 리본을 걸어 알린다.');
  if (montpetraDebate(state)) rules.push('지금은 몬트페트라의 수요일 오후 공개 변론 시각이다. 가장 높은 석림 다리 한가운데서 두 학파가 논쟁을 벌이고, 행인들은 돌멩이로 찬반 표를 던진다.');
  if (blancfortNewspaper(state)) rules.push('오늘은 블랑포르 조간 항해지 발행일이다. 부두 계단마다 갓 찍어 낸 잉크 냄새 나는 원양 신문을 외치는 아이들이 뛰어다니며 동해 통신과 먼 바다 소식을 전한다.');
  if (state?.place === 'roccava') rules.push('로카바는 분화구 호수의 지열 수증기가 도시 전체를 감싸는 온천 수도다. 공화국 회의도 노천 온천탕에서 열린다.');
  if (kasbarNoonShade(state)) rules.push('지금은 카스바르의 정오 그늘 종 시각(12:00~14:00)이다. 공중 도르래 바구니가 멈추고 모두가 절벽 동굴 찻집으로 들어가 민트차를 마시며 쉬어 간다.');
  if (state?.place === 'nazir') rules.push('나지르 거울호수에서는 수면에 비친 하늘과 별자리가 흐트러지지 않도록 호숫가에서 돌을 던지거나 크게 걷지 않는 것이 예의다.');
  if (['bandar-kaya', 'tamarang', 'rumanga', 'prasat-mula'].includes(state?.place)) {
    rules.push(isSarawaMonsoon(state)
      ? '지금 사라와는 우기다. 큰 강물이 불어 타마랑 뗏목 시장이 상류 만으로 올라가 있고, 열대 소나기가 수시로 쏟아진다.'
      : '지금 사라와는 건기다. 강폭이 차분히 줄어 타마랑 뗏목 시장이 하류 포구 곁에 닻을 내리고 있다.');
  }
  if (state?.place === 'rumanga') rules.push('루망가에서는 해가 지면 땅으로 내려가는 밧줄 사다리를 모두 걷어 올리고 거목 위 현수교로만 오간다.');
  if (belgoraManaCurfew(state)) rules.push('지금은 벨고라의 심야 운하 통금 시각(00:00~05:00)이다. 지맥 운하가 짙은 보라색으로 가라앉아 개인 마법 사용을 멈추고 조용히 밤을 보낸다.');
  if (isNullMagicZone(state)) rules.push('소르빈은 거대 피뢰탑이 과잉 마력을 모두 빨아들이는 무마력 구역이다. 이곳에서는 마법 도구와 이능이 작동하지 않지만, 머리가 맑아지고 마력 피로가 씻긴다.');
  return rules.length ? rules.join(' ') : null;
}
