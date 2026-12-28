// 등반 동기 5단계 개인 아크(Personal Arc) 핵심 규칙 · 사건 생성 · 영구 패시브 · AI 문맥.

import {
  ARC_KEEPSAKES,
  PERSONAL_ARCS,
  PERSONAL_ARC_ORDER,
  PERSONAL_ARC_VERSION,
  detectPersonalArcId,
} from './personal-arc-data.js';

export {
  ARC_KEEPSAKES,
  PERSONAL_ARCS,
  PERSONAL_ARC_ORDER,
  PERSONAL_ARC_VERSION,
  detectPersonalArcId,
};

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;

// ------------------------------------------------------------------ 저장 · 검증 · 복원

export function initialPersonalArcState(player) {
  const arcId = detectPersonalArcId(player);
  if (!arcId) return null;
  return {
    version: PERSONAL_ARC_VERSION,
    arcId,
    stage: 0,      // 완료한 단계 수 (0~5)
    branch: null,  // 3단계에서 고른 분기 ('A' | 'B' | null)
    endingTitle: '',
  };
}

export function validPersonalArcState(rec) {
  if (rec === undefined) return true;
  if (!plain(rec)) return false;
  if (rec.version !== PERSONAL_ARC_VERSION) return false;
  if (typeof rec.arcId !== 'string' || !Object.hasOwn(PERSONAL_ARCS, rec.arcId)) return false;
  if (!whole(rec.stage) || rec.stage > 5) return false;
  if (!(rec.branch === null || rec.branch === 'A' || rec.branch === 'B')) return false;
  if (typeof rec.endingTitle !== 'string' || rec.endingTitle.length > 60) return false;
  return true;
}

export function restorePersonalArcState(state) {
  if (!plain(state) || !plain(state.field)) return null;
  if (plain(state.field.personalArc) && validPersonalArcState(state.field.personalArc)) {
    return state.field.personalArc;
  }
  const detected = initialPersonalArcState(state.player);
  if (detected) state.field.personalArc = detected;
  return detected;
}

export function personalArcState(state) {
  if (plain(state?.field?.personalArc) && validPersonalArcState(state.field.personalArc)) {
    return state.field.personalArc;
  }
  return initialPersonalArcState(state?.player);
}

export function ensurePersonalArcState(state) {
  if (!plain(state?.field)) return null;
  if (plain(state.field.personalArc) && validPersonalArcState(state.field.personalArc)) {
    return state.field.personalArc;
  }
  const created = initialPersonalArcState(state.player);
  if (created) state.field.personalArc = created;
  return created;
}

// 기존 캐릭터 프로필 편집 시 등반 동기·아크 변경을 동기화한다.
// 이미 1단계 이상 진행한 아크는 진행 기록을 보호하기 위해 유지한다.
export function syncPersonalArcAfterProfileEdit(state) {
  if (!plain(state?.field)) return null;
  const current = plain(state.field.personalArc) && validPersonalArcState(state.field.personalArc)
    ? state.field.personalArc
    : null;
  if (current && current.stage > 0) return current;
  const next = initialPersonalArcState(state.player);
  if (next) state.field.personalArc = next;
  else delete state.field.personalArc;
  return next;
}

// ------------------------------------------------------------------ 조건 판정 & 현장 행동

function matchesStepLocation(state, stepSpec) {
  const place = state?.place || '';
  if (stepSpec.places?.includes(place)) return true;
  if (Number.isInteger(stepSpec.minFloor)) {
    const floor = state?.tower?.activeFloor;
    if (Number.isInteger(floor) && floor >= stepSpec.minFloor && place === 'tower' + floor) {
      return true;
    }
  }
  return false;
}

function addCoinsSafe(state, amount) {
  if (!(amount > 0)) return;
  if (Number.isSafeInteger((state.field?.coins ?? 0) + amount)) {
    state.field.coins = (state.field?.coins ?? 0) + amount;
  }
}

export function personalArcActions(state) {
  const rec = personalArcState(state);
  if (!rec || rec.stage >= 5 || !state?.place) return [];
  const arc = PERSONAL_ARCS[rec.arcId];
  if (!arc) return [];
  const nextStepIndex = rec.stage;
  const stepSpec = arc.steps[nextStepIndex];
  if (!stepSpec || !matchesStepLocation(state, stepSpec)) return [];

  // 3단계: A/B 갈림길
  if (stepSpec.branches) {
    const actions = [];
    for (const [branchKey, branch] of Object.entries(stepSpec.branches)) {
      const needCoins = branch.requiresCoins || 0;
      const blocked = needCoins > 0 && (state.field?.coins ?? 0) < needCoins
        ? `정식 상환에는 동화 ${needCoins}닢이 필요해 (보유 ${state.field?.coins ?? 0}닢).`
        : '';
      actions.push({
        id: `arc:${arc.id}:step3:${branchKey}`,
        place: state.place,
        label: branch.label,
        invitation: branch.invitation,
        people: [...(branch.people || [])],
        prose: branch.prose,
        dialogue: [...(branch.dialogue || [])],
        receipt: branch.receipt,
        ...(branch.affinityShift ? {affinityShift: [...branch.affinityShift]} : {}),
        ...(blocked ? {blocked} : {}),
        applyField(s) {
          const cur = ensurePersonalArcState(s);
          if (!cur) return;
          if (branch.costCoins > 0) s.field.coins = Math.max(0, (s.field.coins ?? 0) - branch.costCoins);
          if (branch.coins > 0) addCoinsSafe(s, branch.coins);
          cur.stage = 3;
          cur.branch = branchKey;
        },
      });
    }
    return actions;
  }

  // 5단계: 결말 (3단계 분기에 따라 A 또는 B 결말)
  if (stepSpec.endings) {
    const branchKey = rec.branch === 'B' ? 'B' : 'A';
    const ending = stepSpec.endings[branchKey];
    return [{
      id: `arc:${arc.id}:step5:${branchKey}`,
      place: state.place,
      label: stepSpec.label,
      invitation: stepSpec.invitation,
      people: [...(stepSpec.people || [])],
      prose: ending.prose,
      dialogue: [],
      receipt: ending.receipt,
      applyField(s) {
        const cur = ensurePersonalArcState(s);
        if (!cur) return;
        cur.stage = 5;
        cur.endingTitle = ending.title;
        if (stepSpec.coins > 0) addCoinsSafe(s, stepSpec.coins);
        if (arc.keepsakeId) s.items[arc.keepsakeId] = Math.max(1, s.items[arc.keepsakeId] || 0);
        if (stepSpec.xp > 0 && s.career) s.career.bonusXp = (s.career.bonusXp || 0) + stepSpec.xp;
      },
    }];
  }

  // 1·2·4단계 일반 진행
  return [{
    id: `arc:${arc.id}:step${stepSpec.step}`,
    place: state.place,
    label: stepSpec.label,
    invitation: stepSpec.invitation,
    people: [...(stepSpec.people || [])],
    prose: stepSpec.prose,
    dialogue: [...(stepSpec.dialogue || [])],
    receipt: stepSpec.receipt,
    applyField(s) {
      const cur = ensurePersonalArcState(s);
      if (!cur) return;
      cur.stage = stepSpec.step;
      if (stepSpec.coins > 0) addCoinsSafe(s, stepSpec.coins);
    },
  }];
}

// ------------------------------------------------------------------ 5단계 완료 영구 패시브

export function completedPersonalArcId(state) {
  const rec = personalArcState(state);
  return rec && rec.stage >= 5 ? rec.arcId : null;
}

export function personalArcMailDeliveryMultiplier(state) {
  return completedPersonalArcId(state) === 'missing-letter' ? 0.75 : 1;
}

export function personalArcSellBonusRate(state) {
  return completedPersonalArcId(state) === 'homeland-debt' ? 0.05 : 0;
}

export function personalArcFirstVisitBonusXp(state) {
  return completedPersonalArcId(state) === 'vanishing-map' ? 5 : 0;
}

export function personalArcObserveGrantsFocus(state) {
  return completedPersonalArcId(state) === 'wish-truth';
}

export function personalArcCompanionCareBonus(state) {
  return completedPersonalArcId(state) === 'kept-promise' ? 1 : 0;
}

// ------------------------------------------------------------------ 수첩 UI 뷰 모델 & AI 문맥

export function personalArcView(state) {
  const rec = personalArcState(state);
  if (!rec) return null;
  const arc = PERSONAL_ARCS[rec.arcId];
  if (!arc) return null;
  const completed = rec.stage >= 5;
  const nextStep = !completed ? arc.steps[rec.stage] : null;
  return {
    arcId: arc.id,
    name: arc.name,
    shortName: arc.shortName,
    summary: arc.summary,
    stage: rec.stage,
    total: 5,
    completed,
    branch: rec.branch,
    endingTitle: rec.endingTitle,
    nextTitle: nextStep?.title || '',
    nextHint: nextStep?.hint || '',
    passiveTitle: arc.passiveTitle,
    passiveSummary: arc.passiveSummary,
    keepsakeName: arc.keepsakeName,
  };
}

export function personalArcSceneRule(state) {
  const view = personalArcView(state);
  if (!view) return null;
  if (view.completed) {
    return `등반자는 개인 동기 「${view.name}」를 「${view.endingTitle}」 결말로 완결했고 기념품 「${view.keepsakeName}」을 지녔다.`;
  }
  const branchText = view.branch ? ` (갈림길 ${view.branch} 선택)` : '';
  return `등반자의 개인 동기 아크는 「${view.name}」(${view.stage}/5단계${branchText})이며, 다음 목표는 「${view.nextTitle}」(${view.nextHint})다.`;
}
