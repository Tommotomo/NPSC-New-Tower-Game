import {GUIDE_TITLE, splitGuideAndSystem} from './model-limits.js';

// Shared prompt-caching utilities for both the hosted Cloudflare Worker
// (server/providers.js) and the browser-direct adapter (dist/game/local-model-store.js).
//
// Provider strategies:
// - Anthropic: explicit content-block array on `system` with `cache_control: {type: 'ephemeral'}`
//   on the personal RP guide block, static game rules block, and (unless one-off regeneration)
//   turn rules block. Long Opus scenes can use a fourth point after the roster.
// - OpenRouter: explicit `cache_control: {type: 'ephemeral'}` content blocks on `messages[0]`
//   for Anthropic Claude slugs (`anthropic/*`); static-first string for other slugs (implicit
//   caching without risking unsupported-parameter 404s on non-Anthropic endpoints).
// - OpenAI: automatic prefix caching via byte-stable static-first prefix + opaque
//   `prompt_cache_key` routing hint for caching-capable OpenAI model families.
// - Gemini: automatic implicit prefix caching via byte-stable static-first `systemInstruction`.

const SCENE_HEAD = '너는 NPSC 정통 판타지 탑 AU의 한국어 1인 TRPG 진행자다.';
const STATIC_SCENE_ENDINGS = [
  '재화·소지품 변경은 보유 한도 안에서 근거 문장과 함께 기록한다.',
];
const VOLATILE_MARKERS = [
  '\n\n[이번 장면 재작성 지침]',
  '\n이미 확정된 일지의 지문과 대사를 다시 쓴다.',
  '\n\n[다시 쓰기 추가 지침]',
];

export function supportsOpenRouterExplicitCache(model) {
  return typeof model === 'string' && /^anthropic\//i.test(model.trim());
}

export function supportsOpenAIPromptCacheKey(model) {
  return typeof model === 'string' && /^(?:gpt-4o|gpt-4\.1|gpt-5|o1|o3|o4)(?:$|[-.])/i.test(model.trim());
}

function hashPairHex(text) {
  let a = 2166136261 >>> 0;
  let b = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    a = Math.imul(a ^ ch, 16777619) >>> 0;
    b = Math.imul(b ^ ((ch + i) & 0xffff), 2246822519) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

export function buildPromptCacheKey(kind, guide, staticRules) {
  return `npsc-${kind || 'scene'}-${hashPairHex(`${kind || 'scene'}\0${guide || ''}\0${staticRules || ''}`)}`;
}

function splitStaticAndDynamic(baseSystem, kind) {
  const text = typeof baseSystem === 'string' ? baseSystem : '';
  if (!text) return {staticRules: '', dynamicRules: '', dynamicVolatile: false};

  if (kind === 'letter') {
    const marker = '\n\n[다시 쓰기 추가 지침]';
    const idx = text.indexOf(marker);
    if (idx > 0) {
      return {
        staticRules: text.slice(0, idx),
        dynamicRules: text.slice(idx + 2),
        dynamicVolatile: true,
      };
    }
    return {staticRules: text, dynamicRules: '', dynamicVolatile: false};
  }

  if (kind === 'scene' && text.startsWith(SCENE_HEAD)) {
    for (const ending of STATIC_SCENE_ENDINGS) {
      const endIdx = text.indexOf(ending);
      if (endIdx < 0) continue;
      const boundary = endIdx + ending.length;
      if (boundary < text.length && text[boundary] === '\n') {
        const staticRules = text.slice(0, boundary);
        const dynamicRules = text.slice(boundary + 1);
        const dynamicVolatile = VOLATILE_MARKERS.some(marker => text.includes(marker));
        return {staticRules, dynamicRules, dynamicVolatile};
      }
    }
  }

  for (const marker of VOLATILE_MARKERS) {
    const idx = text.indexOf(marker);
    if (idx > 0) {
      const skip = marker.startsWith('\n\n') ? 2 : 1;
      return {
        staticRules: text.slice(0, idx),
        dynamicRules: text.slice(idx + skip),
        dynamicVolatile: true,
      };
    }
  }

  return {staticRules: text, dynamicRules: '', dynamicVolatile: false};
}

export function splitSystemForCache(system, {roleplayInstructions = '', kind = 'scene'} = {}) {
  const {guide, system: baseSystem} = splitGuideAndSystem(system, roleplayInstructions);
  const cacheEnabled = kind === 'scene' || (kind === 'letter' && Boolean(guide));
  const {staticRules, dynamicRules, dynamicVolatile} = splitStaticAndDynamic(baseSystem, kind);

  const blocks = [];
  if (guide) blocks.push({role: 'guide', text: guide, cache: cacheEnabled});
  if (staticRules) blocks.push({role: 'static', text: staticRules, cache: cacheEnabled});
  if (dynamicRules) blocks.push({role: 'dynamic', text: dynamicRules, cache: cacheEnabled && !dynamicVolatile});

  const flatRules = dynamicRules ? staticRules + '\n' + dynamicRules : staticRules;
  const flatText = guide ? (flatRules ? guide + '\n\n' + flatRules : guide) : flatRules;
  const cacheKey = cacheEnabled ? buildPromptCacheKey(kind, guide, staticRules) : '';
  return {blocks, flatText, guide, staticRules, dynamicRules, cacheEnabled, cacheKey};
}

function toCacheBlocks(blocks) {
  return blocks.map(block => ({
    type: 'text',
    text: block.text,
    ...(block.cache ? {cache_control: {type: 'ephemeral'}} : {}),
  }));
}

// The companion's latest line and voiceGuide can change even when the roster
// and location stay identical. End the reusable part before those fields.
// Split only at a top-level JSON boundary, without changing the prompt.
function cacheOpusBackground(body,model,plan) {
  const user=body.messages?.[0];
  if (user?.role!=='user' || typeof user.content!=='string' ||
      !/^claude-(?:\d+[.-])?opus(?:[.:-]|$)/i.test(model) ||
      !plan.staticRules.startsWith(SCENE_HEAD) || plan.blocks.some(b=>!b.cache) ||
      plan.blocks.length>=4) return;
  const prompt=user.content;
  if (prompt.length<4096) return;
  let parsed;
  try { parsed=JSON.parse(prompt); } catch { return; }
  if (!parsed?.thisTurn || !parsed.player || typeof parsed.worldTime!=='string' || parsed.responseKind==='opening') return;
  const keys=Object.keys(parsed);
  const cut=keys.findIndex(key=>['companion','voiceGuide','playerAffinities','worldTime'].includes(key));
  if (cut<1 || keys.indexOf('thisTurn')<cut || keys.slice(0,cut).includes('previousTurns')) return;
  const prefix=JSON.stringify(Object.fromEntries(keys.slice(0,cut).map(key=>[key,parsed[key]]))).slice(0,-1);
  if (prefix.length<2048 || !prompt.startsWith(prefix+',"'+keys[cut]+'":')) return;
  user.content=[
    {type:'text',text:prefix,cache_control:{type:'ephemeral'}},
    {type:'text',text:prompt.slice(prefix.length)},
  ];
}

export function applySystemWithCache(body, provider, model, {system, roleplayInstructions = '', kind = 'scene', allowCacheKey = true} = {}) {
  const plan = splitSystemForCache(system, {roleplayInstructions, kind});
  if (provider === 'anthropic') {
    body.system = plan.cacheEnabled ? toCacheBlocks(plan.blocks) : plan.flatText;
    if (kind==='scene') cacheOpusBackground(body,model,plan);
    return plan;
  }
  if (provider === 'openrouter') {
    const content = plan.cacheEnabled && supportsOpenRouterExplicitCache(model)
      ? toCacheBlocks(plan.blocks)
      : plan.flatText;
    body.messages[0] = {role: 'system', content};
    return plan;
  }
  if (provider === 'gemini') {
    body.systemInstruction = {parts: [{text: plan.flatText}]};
    return plan;
  }
  // OpenAI: byte-stable static-first prefix + optional prompt_cache_key routing hint.
  body.messages[0] = {role: 'system', content: plan.flatText};
  if (allowCacheKey && plan.cacheEnabled && plan.cacheKey && supportsOpenAIPromptCacheKey(model)) {
    body.prompt_cache_key = plan.cacheKey;
  }
  return plan;
}

function appendToBlockList(list, extra) {
  if (!Array.isArray(list) || !list.length) return;
  // Place static wire-format instructions inside the static-rules block
  // (index 1 after the personal RP guide block, or index 0 when no guide is attached)
  // so they remain inside the cached prefix even when dynamic turn rules vary.
  const hasGuide = typeof list[0]?.text === 'string' && list[0].text.startsWith(GUIDE_TITLE + '\n\n');
  const target = hasGuide ? (list.length >= 2 ? 1 : 0) : 0;
  if (list[target] && typeof list[target].text === 'string') {
    list[target].text += extra;
  }
}

function insertAfterStaticRules(text, extra) {
  const base = text || '';
  if (extra.startsWith('\n\n[')) {
    for (const ending of STATIC_SCENE_ENDINGS) {
      const idx = base.indexOf(ending);
      if (idx >= 0) {
        const boundary = idx + ending.length;
        if (boundary < base.length && base[boundary] === '\n') {
          return base.slice(0, boundary) + extra + base.slice(boundary);
        }
      }
    }
  }
  return base + extra;
}

export function appendSystemSuffix(body, provider, extra) {
  if (typeof extra !== 'string' || !extra) return body;
  if (provider === 'gemini') {
    const parts = body.systemInstruction?.parts;
    if (Array.isArray(parts) && parts.length) parts[parts.length - 1].text = insertAfterStaticRules(parts[parts.length - 1].text, extra);
    return body;
  }
  if (provider === 'anthropic') {
    if (Array.isArray(body.system)) appendToBlockList(body.system, extra);
    else body.system = insertAfterStaticRules(body.system, extra);
    return body;
  }
  const first = body.messages?.[0];
  if (first) {
    if (Array.isArray(first.content)) appendToBlockList(first.content, extra);
    else first.content = insertAfterStaticRules(first.content, extra);
  }
  return body;
}

function joinBlockTexts(blocks) {
  const texts = blocks.filter(b => typeof b?.text === 'string').map(b => b.text);
  if (texts.length <= 1) return texts[0] || '';
  let out = texts[0];
  for (let i = 1; i < texts.length; i++) {
    // Separate the RP guide block from game rules with a blank line, and rules blocks with a newline.
    const sep = i === 1 && out.startsWith('[탑 등반 개인 RP 지침]\n\n') ? '\n\n' : '\n';
    out += sep + texts[i];
  }
  return out;
}

export function readSystemText(body, provider) {
  if (!body || typeof body !== 'object') return '';
  if (provider === 'gemini') {
    const parts = body.systemInstruction?.parts;
    if (!Array.isArray(parts)) return '';
    return parts.filter(part => typeof part?.text === 'string').map(part => part.text).join('\n');
  }
  if (provider === 'anthropic') {
    if (typeof body.system === 'string') return body.system;
    if (Array.isArray(body.system)) return joinBlockTexts(body.system);
    return '';
  }
  const content = body.messages?.[0]?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return joinBlockTexts(content);
  return '';
}

export function readPromptText(body, provider) {
  if (!body || typeof body !== 'object') return '';
  if (provider === 'gemini') {
    const parts = body.contents?.[0]?.parts;
    return Array.isArray(parts) ? parts.filter(part => typeof part?.text === 'string').map(part => part.text).join('') : '';
  }
  const content = body.messages?.at(-1)?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.filter(part => typeof part?.text === 'string').map(part => part.text).join('');
  return '';
}

export function isPromptCacheKeyError(data) {
  const raw = JSON.stringify(data || '');
  return /prompt_cache_key/i.test(raw);
}
