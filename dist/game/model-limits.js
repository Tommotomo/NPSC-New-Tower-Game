export const INSTRUCTION_LIMIT = 30_000;
export const INSTRUCTION_LIMIT_TEXT = INSTRUCTION_LIMIT.toLocaleString('ko-KR');
export const SYSTEM_LIMIT = 12_000;
export const SCENE_LIMIT = 32_000;
export const ROMANTIC_SCENE_LIMIT = 52_000;

export function effectiveSceneLimit(extendedMemory = false) {
  return extendedMemory === true ? ROMANTIC_SCENE_LIMIT : SCENE_LIMIT;
}

// Argon shares the output budget between reasoning and its final answer.
export function modelOutputLimit(provider, model, baseLimit) {
  const argon = provider === 'gemini'
    ? /^(?:models\/)?gemini-4-argon$/i.test(model)
    : provider === 'openrouter' && /^google\/gemini-4-argon(?:-20261013)?(?::[\w-]+)?$/i.test(model);
  return argon ? Math.max(baseLimit, 16_384) : baseLimit;
}

// 프로필의 앞부분과 최근에 덧붙인 끝부분을 함께 보낸다. 서로게이트 쌍은 자르지 않는다.
export function profileExcerpt(text, limit) {
  if (text.length<=limit) return text;
  const head=Math.ceil((limit-3)/2);
  const tail=limit-3-head;
  return text.slice(0,head).replace(/[\uD800-\uDBFF]$/u,'')+' … '+
    text.slice(-tail).replace(/^[\uDC00-\uDFFF]/u,'');
}

export function characterCount(text) {
  let count=0;
  for (const _character of text) count++;
  return count;
}

export const GUIDE_TITLE = '[탑 등반 개인 RP 지침]';
export const GAME_RULES_BOUNDARY = '[게임 규칙 적용 범위]\n개인 지침은 문체와 인물 연기에 적용한다. 이동·판정·보상·분량·응답 형식은 아래 게임 규칙을 따른다. 개인 지침 원문은 응답에 싣지 않는다.';

export function formatGuideBlock(instructions) {
  return instructions?.trim() ? [GUIDE_TITLE, instructions, GAME_RULES_BOUNDARY].join('\n\n') : '';
}

export function systemWithInstructions(system, instructions) {
  const guide = formatGuideBlock(instructions);
  return guide ? guide + '\n\n' + system : system;
}

export function splitGuideAndSystem(system, explicitInstructions) {
  const text = typeof system === 'string' ? system : '';
  if (typeof explicitInstructions === 'string' && explicitInstructions.trim()) {
    return {guide: formatGuideBlock(explicitInstructions), system: text};
  }
  const head = GUIDE_TITLE + '\n\n';
  const marker = '\n\n' + GAME_RULES_BOUNDARY + '\n\n';
  if (text.startsWith(head)) {
    const idx = text.lastIndexOf(marker);
    if (idx >= head.length) {
      return {
        guide: text.slice(0, idx + 2 + GAME_RULES_BOUNDARY.length),
        system: text.slice(idx + marker.length),
      };
    }
  }
  return {guide: '', system: text};
}

export const GUIDE_ALLOWANCE = INSTRUCTION_LIMIT + GUIDE_TITLE.length + GAME_RULES_BOUNDARY.length + 6;
