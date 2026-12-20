// 제공사·모델별 답변 수준(추론 강도 / 생각 예산) 지원 판별과 전송 어댑터.
// 서버(server/providers.js)와 브라우저 직접 연결(dist/game/local-model-store.js), 설정 UI가 함께 쓴다.

export const EFFORT_LEVELS = Object.freeze([
  'none',
  'minimal',
  'low',
  'medium',
  'high',
  'xhigh',
  'max',
]);

const EFFORT_LEVEL_SET = new Set(EFFORT_LEVELS);
const ROLE_SPECIAL_VALUES = new Set(['model', 'scene', 'default']);

export const EFFORT_LABELS = Object.freeze({
  default: '제공사 기본값',
  none: '생각 끔 (none)',
  minimal: '최소 (minimal)',
  low: '낮음 (low)',
  medium: '보통 (medium)',
  high: '높음 (high)',
  xhigh: '매우 높음 (xhigh)',
  max: '최대 (max)',
});

export const EFFORT_SHORT_LABELS = Object.freeze({
  default: '기본값',
  none: '생각 끔',
  minimal: '최소',
  low: '낮음',
  medium: '보통',
  high: '높음',
  xhigh: '매우 높음',
  max: '최대',
});

const ANTHROPIC_THINKING_BUDGETS = Object.freeze({
  low: 1024,
  medium: 2048,
  high: 4096,
});

const GEMINI_25_BUDGETS = Object.freeze({
  none: 0,
  low: 1024,
  medium: 4096,
  high: 8192,
});

const UNSUPPORTED = Object.freeze({supported: false, levels: Object.freeze([]), transport: 'none'});

export function isKnownEffortLevel(value) {
  return typeof value === 'string' && EFFORT_LEVEL_SET.has(value);
}

export function validSavedEffort(value) {
  return value === undefined || value === '' || value === 'default' || isKnownEffortLevel(value);
}

export function validRoleEffort(value, {allowScene = false} = {}) {
  if (value === undefined || value === '') return true;
  if (value === 'scene') return allowScene;
  if (value === 'model' || value === 'default') return true;
  return isKnownEffortLevel(value);
}

function openAiSlugLevels(slug) {
  if (!slug) return null;
  // 비추론 대화 전용 모델과 초기 o1-preview/mini는 reasoning_effort를 받지 않는다.
  if (/^(?:gpt-[34](?:[.-]|o|$)|chatgpt-|gpt-5(?:\.\d+)?-chat(?:[-:]|$)|o1-(?:preview|mini)(?:[-:]|$))/i.test(slug)) {
    return null;
  }
  if (/^o(?:1|3|4|[5-9])(?:[-:]|$)/i.test(slug)) {
    return ['low', 'medium', 'high'];
  }
  // GPT-5.2+ / 5.4 / 5.5 및 상위 세대
  if (/^gpt-(?:5\.(?:[2-9]|\d{2,})|[6-9](?:\.\d+)?)(?:[-:]|$)/i.test(slug)) {
    return ['none', 'low', 'medium', 'high', 'xhigh'];
  }
  // GPT-5.1 계열
  if (/^gpt-5\.1(?:[-:]|$)/i.test(slug)) {
    return ['none', 'low', 'medium', 'high'];
  }
  // 초기 GPT-5 (5.0 · mini · nano · 날짜 스냅샷)
  if (/^gpt-5(?:[-:]|$)/i.test(slug)) {
    return ['minimal', 'low', 'medium', 'high'];
  }
  return null;
}

function anthropicDirectCapabilities(slug) {
  if (!slug) return null;
  // Claude 4.7+ 및 Claude 5+: output_config.effort (low / medium / high / xhigh / max)
  if (/^claude-(?:(?:opus|sonnet|haiku)-(?:4[-.](?:[7-9]|\d{2,})|[5-9](?:[-.]\d+)?)|(?:4[-.](?:[7-9]|\d{2,})|[5-9](?:[-.]\d+)?)-(?:opus|sonnet|haiku))(?:[-.:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['low', 'medium', 'high', 'xhigh', 'max']), transport: 'anthropic-effort'};
  }
  // Claude 4.6 (Opus · Sonnet): output_config.effort 정식 지원 (low / medium / high / max)
  if (/^claude-(?:(?:opus|sonnet)-4[-.]6|4[-.]6-(?:opus|sonnet))(?:[-.:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['low', 'medium', 'high', 'max']), transport: 'anthropic-effort'};
  }
  // Claude Opus 4.5: output_config.effort + effort 베타 헤더 (low / medium / high)
  if (/^claude-(?:opus-4[-.]5|4[-.]5-opus)(?:[-.:]|$)/i.test(slug)) {
    return {
      supported: true,
      levels: Object.freeze(['low', 'medium', 'high']),
      transport: 'anthropic-effort',
      beta: 'effort-2025-11-24',
    };
  }
  // Claude 3.7 Sonnet · Claude 4.0 / 4.1 · Sonnet/Haiku 4.5: 확장 사고(thinking budget) 지원
  if (/^claude-(?:3[-.]7-sonnet|(?:opus|sonnet)-4(?:[-.](?:0|1|2025\d{4}))?|(?:sonnet|haiku)-4[-.]5|4[-.]5-(?:sonnet|haiku))(?:[-.:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['none', 'low', 'medium', 'high']), transport: 'anthropic-thinking'};
  }
  return null;
}

function geminiDirectCapabilities(rawSlug) {
  const slug = rawSlug.replace(/^models\//i, '');
  if (!slug) return null;
  // Gemini 2.5 Pro: thinkingBudget (0 비활성 미지원)
  if (/^gemini-2\.5-pro(?:[-:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['low', 'medium', 'high']), transport: 'gemini-budget'};
  }
  // Gemini 2.5 Flash / Flash-Lite: thinkingBudget (0 = 생각 끔 지원)
  if (/^gemini-2\.5-flash(?:[-:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['none', 'low', 'medium', 'high']), transport: 'gemini-budget'};
  }
  // Gemini 3.0 Flash: thinkingLevel (MINIMAL 포함)
  if (/^gemini-3(?:\.0)?-flash(?:[-:]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['minimal', 'low', 'medium', 'high']), transport: 'gemini-level'};
  }
  // Gemini 3+ Pro / 3.1+ / 3.8+ / Gemini 4+ (Argon · Carbon 등): thinkingLevel (LOW / MEDIUM / HIGH)
  if (/^gemini-(?:[3-9]|\d{2,})(?:[.-]|$)/i.test(slug)) {
    return {supported: true, levels: Object.freeze(['low', 'medium', 'high']), transport: 'gemini-level'};
  }
  return null;
}

function openRouterCapabilities(rawModel) {
  const hasThinkingVariant = /:thinking(?:$|:)/i.test(rawModel);
  const base = rawModel.split(':')[0];
  const slash = base.indexOf('/');
  const vendor = slash >= 0 ? base.slice(0, slash).toLowerCase() : '';
  const slug = slash >= 0 ? base.slice(slash + 1).toLowerCase() : base.toLowerCase();

  if (vendor === 'openai') {
    const levels = openAiSlugLevels(slug);
    return levels ? {supported: true, levels: Object.freeze(levels), transport: 'openrouter'} : UNSUPPORTED;
  }
  if (vendor === 'anthropic') {
    const direct = anthropicDirectCapabilities(slug);
    if (!direct) return hasThinkingVariant ? {supported: true, levels: Object.freeze(['low', 'medium', 'high']), transport: 'openrouter'} : UNSUPPORTED;
    // OpenRouter의 통합 reasoning.effort 규격은 max 대신 xhigh를 사용한다.
    const mapped = [...new Set(direct.levels.map(level => (level === 'max' ? 'xhigh' : level)))];
    return {supported: true, levels: Object.freeze(mapped), transport: 'openrouter'};
  }
  if (vendor === 'google') {
    const direct = geminiDirectCapabilities(slug);
    return direct ? {supported: true, levels: direct.levels, transport: 'openrouter'} : UNSUPPORTED;
  }
  if (
    hasThinkingVariant ||
    /(?:^|[-_/.])(?:thinking|reasoner|reasoning|r1|qwq)(?:[-_/.]|$)/i.test(base) ||
    /^(?:deepseek\/deepseek-(?:r1|v3\.[2-9])|x-ai\/grok-(?:3-mini|[4-9])|moonshotai\/kimi-k2(?:\.[5-9]|-thinking)|minimax\/minimax-m2|z(?:-ai|ai-org)\/glm-4\.[5-9])/i.test(base)
  ) {
    return {supported: true, levels: Object.freeze(['low', 'medium', 'high']), transport: 'openrouter'};
  }
  return UNSUPPORTED;
}

export function modelEffortCapabilities(provider, model) {
  if (typeof provider !== 'string' || typeof model !== 'string') return UNSUPPORTED;
  const cleanProvider = provider.trim().toLowerCase();
  const cleanModel = model.trim();
  if (!cleanProvider || !cleanModel) return UNSUPPORTED;

  if (cleanProvider === 'openai') {
    const levels = openAiSlugLevels(cleanModel.toLowerCase());
    return levels ? {supported: true, levels: Object.freeze(levels), transport: 'openai'} : UNSUPPORTED;
  }
  if (cleanProvider === 'anthropic') {
    return anthropicDirectCapabilities(cleanModel.toLowerCase()) || UNSUPPORTED;
  }
  if (cleanProvider === 'gemini') {
    return geminiDirectCapabilities(cleanModel.toLowerCase()) || UNSUPPORTED;
  }
  if (cleanProvider === 'openrouter') {
    return openRouterCapabilities(cleanModel);
  }
  return UNSUPPORTED;
}

export function normalizeSavedModelEffort(provider, model, effort) {
  if (effort === undefined || effort === null || effort === '' || effort === 'default') return '';
  if (!isKnownEffortLevel(effort)) return null;
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported || !caps.levels.includes(effort)) return null;
  return effort;
}

export function clampEffortToModel(provider, model, effort) {
  if (!effort || effort === 'default' || ROLE_SPECIAL_VALUES.has(effort)) return '';
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported || !caps.levels.length) return '';
  if (caps.levels.includes(effort)) return effort;

  if (effort === 'max') {
    if (caps.levels.includes('xhigh')) return 'xhigh';
    if (caps.levels.includes('high')) return 'high';
  } else if (effort === 'xhigh') {
    if (caps.levels.includes('max')) return 'max';
    if (caps.levels.includes('high')) return 'high';
  } else if (effort === 'none') {
    if (caps.levels.includes('minimal')) return 'minimal';
    if (caps.levels.includes('low')) return 'low';
  } else if (effort === 'minimal') {
    if (caps.levels.includes('none')) return 'none';
    if (caps.levels.includes('low')) return 'low';
  }
  return '';
}

export function findRegisteredModelEffort(registeredModels, provider, model) {
  if (!Array.isArray(registeredModels) || !provider || !model) return '';
  const found = registeredModels.find(item => item && item.provider === provider && item.model === model);
  return typeof found?.effort === 'string' && isKnownEffortLevel(found.effort) ? found.effort : '';
}

export function resolveEffectiveEffort({provider, model, registeredModels = [], requestedEffort = ''} = {}) {
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported) return '';
  if (requestedEffort === 'default') return '';
  if (requestedEffort && requestedEffort !== 'model') {
    return clampEffortToModel(provider, model, requestedEffort);
  }
  const saved = findRegisteredModelEffort(registeredModels, provider, model);
  return saved ? clampEffortToModel(provider, model, saved) : '';
}

export function effortOutputLimit(provider, model, baseLimit, currentCap, resolvedEffort) {
  if (!resolvedEffort) return currentCap;
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported) return currentCap;
  if (caps.transport === 'anthropic-thinking') {
    if (resolvedEffort === 'none') return currentCap;
    const budget = ANTHROPIC_THINKING_BUDGETS[resolvedEffort] || 0;
    return budget > 0 ? Math.max(currentCap, budget + baseLimit) : currentCap;
  }
  if (resolvedEffort === 'medium') return Math.max(currentCap, 8192);
  if (resolvedEffort === 'high') return Math.max(currentCap, 12288);
  if (resolvedEffort === 'xhigh' || resolvedEffort === 'max') return Math.max(currentCap, 16384);
  return currentCap;
}

export function applyModelEffort(body, headers, provider, model, resolvedEffort) {
  if (!body || !resolvedEffort) return body;
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported || !caps.levels.includes(resolvedEffort)) return body;

  if (caps.transport === 'openai') {
    body.reasoning_effort = resolvedEffort;
  } else if (caps.transport === 'openrouter') {
    body.reasoning = {...body.reasoning, effort: resolvedEffort};
  } else if (caps.transport === 'anthropic-effort') {
    body.output_config = {...body.output_config, effort: resolvedEffort};
    if (caps.beta && headers && typeof headers === 'object') {
      const existing = headers['anthropic-beta'];
      if (!existing) headers['anthropic-beta'] = caps.beta;
      else if (!String(existing).split(',').map(s => s.trim()).includes(caps.beta)) {
        headers['anthropic-beta'] = `${existing},${caps.beta}`;
      }
    }
  } else if (caps.transport === 'anthropic-thinking') {
    if (resolvedEffort === 'none') {
      body.thinking = {type: 'disabled'};
    } else {
      const budget = ANTHROPIC_THINKING_BUDGETS[resolvedEffort];
      if (budget) body.thinking = {type: 'enabled', budget_tokens: budget};
    }
  } else if (caps.transport === 'gemini-budget') {
    if (Object.hasOwn(GEMINI_25_BUDGETS, resolvedEffort)) {
      body.generationConfig = {
        ...body.generationConfig,
        thinkingConfig: {thinkingBudget: GEMINI_25_BUDGETS[resolvedEffort]},
      };
    }
  } else if (caps.transport === 'gemini-level') {
    body.generationConfig = {
      ...body.generationConfig,
      thinkingConfig: {thinkingLevel: resolvedEffort.toUpperCase()},
    };
  }
  return body;
}

export function formatEffortLabel(effort, {short = false} = {}) {
  const key = effort && EFFORT_LABELS[effort] ? effort : 'default';
  return short ? EFFORT_SHORT_LABELS[key] : EFFORT_LABELS[key];
}

export function buildRoleEffortOptions({
  provider = '',
  model = '',
  registeredModels = [],
  allowScene = false,
  sceneEffortLabel = '',
} = {}) {
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported) return [];
  const saved = findRegisteredModelEffort(registeredModels, provider, model);
  const savedShort = formatEffortLabel(saved || 'default', {short: true});
  const items = [];
  if (allowScene) {
    const suffix = sceneEffortLabel ? ` (${sceneEffortLabel})` : '';
    items.push({value: 'scene', label: `장면 답변 수준과 같게${suffix}`});
  }
  items.push({value: 'model', label: `등록 모델 기본값 (${savedShort})`});
  items.push({value: 'default', label: EFFORT_LABELS.default});
  for (const level of caps.levels) {
    items.push({value: level, label: EFFORT_LABELS[level] || level});
  }
  return items;
}
