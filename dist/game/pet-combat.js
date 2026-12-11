// 동행 동물 12성향 라운드 전투 자동 참전 엔진.
// 전투 중 별도의 펫 스킬 버튼 없이, 등반자의 행동과 함께 자동 합산·버프·지원된다.
// 동행 동물은 파티 정원(등반자 1 + 동료 4)과 별개이며, 피격·사망하지 않는다.
import {activeCat, CAT_FAMILIES, petHappy} from './cats.js';
import {petRoomCozy} from './pet-room-data.js';
import {usesManaRecoverySlots} from './mana-recovery.js';
import {manaSlotMpGain} from './mana-slots.js';

export const PET_COMBAT_SCALE_CAP = 2.25;

// 12성향별 자동 전투 역할과 종족(고양이·강아지) 연출 이름.
export const PET_COMBAT_TRAITS = Object.freeze({
  hunter:   Object.freeze({family:'hunter',   role:'추격 · 노출',      stage:4, catAct:'그림자 할퀴기',     dogAct:'급소 물어뜯기'}),
  forager:  Object.freeze({family:'forager',  role:'출혈 · 교란',      stage:4, catAct:'발톱 긁기',         dogAct:'흙먼지 교란'}),
  watch:    Object.freeze({family:'watch',    role:'방호 · 둔화',      stage:1, catAct:'하악질 경계',       dogAct:'경계 짖기'}),
  lead:     Object.freeze({family:'lead',     role:'선봉 · 공격 버프', stage:3, catAct:'앞장 유인',         dogAct:'선봉 돌격'}),
  lap:      Object.freeze({family:'lap',      role:'단일 치유',        stage:6, catAct:'골골 치유',         dogAct:'따뜻한 기대기'}),
  brooder:  Object.freeze({family:'brooder',  role:'전원 회복 · 결계', stage:6, catAct:'포근한 감싸기',     dogAct:'품어 지키기'}),
  charm:    Object.freeze({family:'charm',    role:'게이지 · 사기',    stage:3, catAct:'꼬리 응원',         dogAct:'신나는 환호'}),
  herder:   Object.freeze({family:'herder',   role:'위력 억제',        stage:3, catAct:'동선 방해',         dogAct:'발목 몰이'}),
  curious:  Object.freeze({family:'curious',  role:'예지 · 표식',      stage:3, catAct:'약점 콕 찌르기',    dogAct:'냄새 추적 표식'}),
  outrider: Object.freeze({family:'outrider', role:'지형 해제 · 질주', stage:3, catAct:'높은 곳 정찰',      dogAct:'거친 길 돌파'}),
  fetch:    Object.freeze({family:'fetch',    role:'추격 · 추가 보수', stage:4, catAct:'재빠른 덮치기',     dogAct:'달려가 물어뜯기'}),
  artisan:  Object.freeze({family:'artisan',  role:'버프 · 마력 보조', stage:6, catAct:'마력 방울 흔들기',  dogAct:'보급 주머니 전달'}),
});

export function petBondCombatMult(stageKey) {
  if (stageKey === 'bestie') return 1.5;
  if (stageKey === 'familiar') return 1.25;
  return 1.0;
}

export function petCombatStats(state, pet) {
  if (!pet) return null;
  const trait = PET_COMBAT_TRAITS[pet.family] || PET_COMBAT_TRAITS.fetch;
  const cozy = petRoomCozy(state, pet.species);
  const happy = petHappy(state, pet.id);
  const bondMult = petBondCombatMult(pet.stage?.key);
  const cozyMult = 1 + (cozy.combatBonusPct || 0) / 100;
  const happyMult = happy ? 1.25 : 1.0;
  const scale = Math.min(PET_COMBAT_SCALE_CAP, Math.round(bondMult * cozyMult * happyMult * 100) / 100);
  return {
    id: pet.id,
    name: pet.name,
    species: pet.species,
    sheet: pet.sheet,
    family: pet.family,
    familyLabel: CAT_FAMILIES[pet.family]?.label || pet.family,
    role: trait.role,
    stage: trait.stage,
    actName: pet.species === 'dog' ? trait.dogAct : trait.catAct,
    bondStage: pet.stage?.label || '낯가림',
    bondMult,
    cozyScore: cozy.score,
    cozyLabel: cozy.label,
    cozyBonusPct: cozy.combatBonusPct,
    happy,
    scale,
  };
}

export function activePetCombat(state) {
  const pet = activeCat(state);
  return pet ? petCombatStats(state, pet) : null;
}

// 등반자 최고 기본 공격력을 기준으로 펫 보조 피해 기준값을 계산한다.
export function petStrikeDamage(bestBase, scale, ratio = 0.12) {
  return Math.max(1, Math.round(Math.max(1, bestBase) * ratio * scale));
}

// 상세 카드 · 전투 띠에 표시할 성향별 자동 효과 요약 문장.
export function petCombatSummary(profile, {bestBase = 24, round = 1, intent = null, env = null, slowUsed = 0, state = null} = {}) {
  if (!profile) return '';
  const s = profile.scale;
  const dmg = petStrikeDamage(bestBase, s, 0.12);
  switch (profile.family) {
    case 'hunter':
      return `Stage 4 추격 피해 ~${dmg} · 홀수/방어 라운드 적 노출(+25%)`;
    case 'forager': {
      const hit = petStrikeDamage(bestBase, s, 0.10);
      const tick = Math.max(1, Math.round(hit * 0.55));
      return `Stage 4 피해 ~${hit} · 2R마다 지속 출혈(틱 ${tick})`;
    }
    case 'watch': {
      const cut = Math.min(20, Math.round(8 * s));
      const cap = profile.happy ? 2 : 1;
      const left = Math.max(0, cap - slowUsed);
      const push = intent?.preemptive && left > 0 ? ' · 이번 라운드 선제 둔화!' : ` · 선제 둔화 ${left}/${cap}`;
      return `Stage 1 파티 피해 −${cut}%${push}`;
    }
    case 'lead': {
      const buff = Math.round(6 * s);
      const hit = petStrikeDamage(bestBase, s, 0.08);
      return `등반자 피해 +${buff}% 버프 · Stage 4 보조 피해 ~${hit}`;
    }
    case 'lap': {
      const pct = Math.min(12, Math.round(4 * s));
      return `Stage 6 최소 HP 아군 +${pct}% 치유 (방어 시 1.5배)`;
    }
    case 'brooder': {
      const pct = Math.min(8, Math.round(3 * s));
      const shield = Math.min(22, Math.round(10 * s));
      return `1R 결계 −${shield}% · Stage 6 파티 전원 HP +${pct}%`;
    }
    case 'charm': {
      const g = Math.min(22, Math.round(8 * s));
      const r = Math.min(20, Math.round(8 * s));
      return `Stage 3 연계 게이지 +${g} · 동료 피해 +${r}%`;
    }
    case 'herder': {
      const cut = Math.min(22, Math.round(10 * s));
      const hit = petStrikeDamage(bestBase, s, 0.08);
      return `Stage 3 적 위력 −${cut}% · Stage 4 보조 피해 ~${hit}`;
    }
    case 'curious':
      return `Stage 3 다다음 의도 예지 · 홀수 라운드 표식 +1(적 피격 +5%/중첩)`;
    case 'outrider': {
      const hit = petStrikeDamage(bestBase, s, 0.11);
      const activeTerr = intent?.terrain || (env?.enemyPowerBonus || 0) > 0;
      return `${activeTerr ? '적 지형·환경 보정 무력화 · ' : '지형·환경 보정 무력화 · '}Stage 4 질주 피해 ~${hit}`;
    }
    case 'fetch': {
      const hit = petStrikeDamage(bestBase, s, 0.10);
      const coins = Math.max(2, Math.round(2.5 * s));
      return `Stage 4 피해 ~${hit} · 격퇴 시 추가 동화 +${coins}닢`;
    }
    case 'artisan': {
      const buff = Math.round(5 * s);
      const slotMode = state ? usesManaRecoverySlots(state) : false;
      const mpText = slotMode ? '3R마다 마나 1칸' : `2R마다 MP +${Math.max(2, Math.round(2 * s))}`;
      return `등반자 피해 +${buff}% 버프 · Stage 6 ${mpText}`;
    }
    default:
      return '';
  }
}

// 라운드 컨텍스트에서 동행 동물이 이번 라운드에 수행할 자동 계획(타임라인 + 실제 효과 파라미터).
export function buildPetRoundPlan(state, {round, intent, env, statuses, bestBase}) {
  const profile = activePetCombat(state);
  if (!profile) return null;
  const s = profile.scale;
  const slowUsed = statuses?.party?.petSlowUsed?.stacks || 0;
  const slowCap = profile.happy ? 2 : 1;
  const pushesPreemptive = profile.family === 'watch' && Boolean(intent?.preemptive) && slowUsed < slowCap;
  const triggersExpose = profile.family === 'hunter' && (round % 2 === 1 || Boolean(intent?.defensive));
  const triggersDot = profile.family === 'forager' && round % 2 === 1;
  const triggersMark = profile.family === 'curious' && round % 2 === 1;
  const triggersTerrain = profile.family === 'outrider' && (Boolean(intent?.terrain) || (env?.enemyPowerBonus || 0) > 0);
  const triggersBrooderShield = profile.family === 'brooder' && round === 1;
  const slotMode = usesManaRecoverySlots(state);
  const triggersArtisanMp = profile.family === 'artisan' && (slotMode ? round % 3 === 0 : (round % 2 === 0 || (round === 1 && profile.happy)));

  const mpGain = triggersArtisanMp
    ? (slotMode ? manaSlotMpGain(state, 1) : Math.max(2, Math.round(2 * s)))
    : 0;

  // 타임라인에 표시할 펫의 자동 행동 토큰 목록 (조작 버튼 없음)
  const tokens = [];
  if (profile.family === 'watch') {
    tokens.push({stage: 1, label: profile.actName + ' (자동)'});
    if (pushesPreemptive) tokens.push({stage: 3, label: '선제 둔화 (자동)'});
  } else if (profile.family === 'brooder') {
    if (triggersBrooderShield) tokens.push({stage: 1, label: '포근한 결계 (자동)'});
    tokens.push({stage: 6, label: profile.actName + ' (자동)'});
  } else if (profile.family === 'lead' || profile.family === 'herder') {
    tokens.push({stage: 3, label: profile.actName + ' (자동)'});
    tokens.push({stage: 4, label: '보조 타격 (자동)'});
  } else if (profile.family === 'outrider') {
    if (triggersTerrain) tokens.push({stage: 3, label: '지형 해제 (자동)'});
    tokens.push({stage: 4, label: profile.actName + ' (자동)'});
  } else if (profile.family === 'hunter') {
    if (triggersExpose) tokens.push({stage: 3, label: '빈틈 노출 (자동)'});
    tokens.push({stage: 4, label: profile.actName + ' (자동)'});
  } else if (profile.family === 'artisan') {
    tokens.push({stage: 3, label: '공격 보조 (자동)'});
    if (mpGain > 0) tokens.push({stage: 6, label: profile.actName + ' (자동)'});
  } else {
    tokens.push({stage: profile.stage, label: profile.actName + ' (자동)'});
  }

  return {
    ...profile,
    summary: petCombatSummary(profile, {bestBase, round, intent, env, slowUsed, state}),
    tokens,
    pushesPreemptive,
    slowUsed,
    slowCap,
    triggersExpose,
    triggersDot,
    triggersMark,
    triggersTerrain,
    triggersBrooderShield,
    mpGain,
    guardPct: profile.family === 'watch' ? Math.min(20, Math.round(8 * s)) : 0,
    shieldPct: triggersBrooderShield ? Math.min(22, Math.round(10 * s)) : 0,
    playerBuffPct: profile.family === 'lead' ? Math.round(6 * s) : profile.family === 'artisan' ? Math.round(5 * s) : 0,
    rallyBonus: profile.family === 'charm' ? Math.min(0.20, Math.round(8 * s) / 100) : 0,
    gaugeGain: profile.family === 'charm' ? Math.min(22, Math.round(8 * s)) : 0,
    readPct: profile.family === 'herder' ? Math.min(22, Math.round(10 * s)) : 0,
    healPct: profile.family === 'lap' ? Math.min(12, Math.round(4 * s)) : profile.family === 'brooder' ? Math.min(8, Math.round(3 * s)) : 0,
    strikeRatio: {hunter:0.12, outrider:0.11, forager:0.10, fetch:0.10, lead:0.08, herder:0.08}[profile.family] || 0,
    coinsBonus: profile.family === 'fetch' ? Math.max(2, Math.round(2.5 * s)) : 0,
  };
}
