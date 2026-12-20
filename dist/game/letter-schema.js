// 편지 모델 응답 형식(7.6절)과 검증.
// 서버(server/providers.js)와 브라우저 직접 연결(dist/game/local-model-store.js)이 함께 쓴다.
import {appendSystemSuffix} from './prompt-cache.js';
import {characterCount} from './model-limits.js';

// 추론·생각 토큰이 maxOutputTokens / max_completion_tokens에 함께 잡히는 모델(Gemini 2.5, GPT-5 등)이
// 편지 JSON을 끝까지 못 닫고 MAX_TOKENS/length로 끊기지 않도록 장면 호출과 같은 4096 상한을 둔다.
export const LETTER_MAX_OUTPUT = 4096;
export const LETTER_MAX_CHARS = 1500;

const text = {type: 'string'};
const list = items => ({type: 'array', items});
const object = properties => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const LETTER_PROPERTIES = {
  version: {type: 'integer', enum: [1]},
  greeting: text,
  paragraphs: list(text),
  closing: text,
  signature: text,
  postscript: text,
  gist: text,
};

export function letterResponseSchema() {
  return object(LETTER_PROPERTIES);
}

export function applyLetterSchema(body, provider, schema = letterResponseSchema()) {
  if (provider === 'gemini') {
    Object.assign(body.generationConfig, {responseMimeType: 'application/json', responseJsonSchema: schema});
  } else if (provider === 'anthropic') {
    body.output_config = {...body.output_config, format: {type: 'json_schema', schema}};
  } else {
    body.response_format = {type: 'json_schema', json_schema: {name: 'tower_letter_v1', strict: true, schema}};
    if (provider === 'openrouter') body.provider = {...body.provider, require_parameters: true};
  }
  return body;
}

const LETTER_PLAIN_EXTRA = '\n\n[JSON 출력 형식] 설명이나 코드 블록 없이 아래 키만 담은 JSON 객체 하나만 출력한다: {"version":1,"greeting":"첫 줄 인사","paragraphs":["문단1","..."],"closing":"맺음말","signature":"서명","postscript":"추신 또는 빈 문자열","gist":"60자 안의 요지"}';

export function applyLetterPlainFormat(body, provider) {
  return appendSystemSuffix(body, provider, LETTER_PLAIN_EXTRA);
}

const ALLOWED_KEYS = new Set(Object.keys(LETTER_PROPERTIES));

function extractSingleJsonObject(raw) {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;
  // 코드 펜스가 감싸고 있으면 한 번만 벗긴다.
  const fence = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  if (fence) trimmed = fence[1].trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null;
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  return parsed;
}

// 조합형 한글과 눈에 보이지 않는 서식 문자는 이름 비교에 영향을 주지 않는다.
const signatureKey = value => String(value || '').replace(/[\s\p{Cf}]+/gu, '').normalize('NFC');

function signatureMatchesSender(signature, senderName, senderTitle) {
  const sig = signatureKey(signature);
  if (!sig) return false;
  const candidates = [];
  for (const raw of [senderName, senderTitle]) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const clean = raw.trim();
    candidates.push(clean);
    for (const part of clean.split(/[·\s,()]+/u)) {
      if (part.length >= 2) candidates.push(part);
    }
  }
  if (!candidates.length) return true;
  return candidates.some(token => signatureKey(token) && sig.includes(signatureKey(token)));
}

/**
 * 7.6절 검사 규칙:
 * - 필수 키와 타입, 모르는 키 없음
 * - paragraphs 1~6개, 빈 문단 없음
 * - 전체 150~1,500자 (인사+본문+맺음+서명+추신)
 * - 서명에 보낸 이의 이름이나 직함이 있음
 * - gist 1~60자
 * repairSignature는 발신자가 확정된 봉투를 열거나 다시 쓸 때만 사용한다.
 * 이름을 생략한 서명은 봉투의 발신자로 보완하며, 본문·타입·분량 검사는 그대로 지킨다.
 * 통과하지 못하면 {ok: false, reason}을 돌려주어 기존 편지를 보존한다.
 */
export function validateLetterResponse(rawText, {senderName = '', senderTitle = '', repairSignature = false} = {}) {
  const fail = reason => ({ok: false, reason, letter: null});
  const obj = typeof rawText === 'string' ? extractSingleJsonObject(rawText) : rawText;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('JSON 객체 형식이 아닙니다');
  const keys = Object.keys(obj);
  if (keys.length !== ALLOWED_KEYS.size || keys.some(k => !ALLOWED_KEYS.has(k))) return fail('필수 항목이나 불필요한 키가 맞지 않습니다');
  if (obj.version !== 1) return fail('서식 버전이 맞지 않습니다');
  if (typeof obj.greeting !== 'string' || !obj.greeting.trim()) return fail('첫 인사가 비어 있습니다');
  if (!Array.isArray(obj.paragraphs) || obj.paragraphs.length < 1 || obj.paragraphs.length > 6) return fail('본문 문단 수(1~6)가 범위를 벗어났습니다');
  const paragraphs = obj.paragraphs.map(p => (typeof p === 'string' ? p.trim() : ''));
  if (paragraphs.some(p => !p)) return fail('빈 문단이 들어 있습니다');
  if (typeof obj.closing !== 'string' || !obj.closing.trim()) return fail('맺음말이 비어 있습니다');
  if (typeof obj.signature !== 'string') return fail('서명 형식이 맞지 않습니다');
  if (typeof obj.postscript !== 'string') return fail('추신 형식이 맞지 않습니다');
  if (typeof obj.gist !== 'string' || !obj.gist.trim()) return fail('요지가 비어 있습니다');

  const greeting = obj.greeting.trim();
  const closing = obj.closing.trim();
  let signature = obj.signature.trim();
  if (repairSignature && !signatureMatchesSender(signature, senderName, senderTitle)) {
    // 봉투가 발신자를 결정한다. 서명만 바로잡고 유효한 원고를 재호출 없이 살린다.
    signature = [senderName, senderTitle].find(name => typeof name === 'string' && signatureKey(name))?.trim() || signature;
  }
  if (!signatureKey(signature)) return fail('서명이 비어 있습니다');
  const postscript = obj.postscript.trim();
  const gist = obj.gist.trim().slice(0, 60);

  const totalLength = [greeting, ...paragraphs, closing, signature, postscript]
    .reduce((sum, part) => sum + characterCount(part), 0);
  if (totalLength < 150 || totalLength > LETTER_MAX_CHARS) return fail(`전체 분량(${totalLength}자)이 150~${LETTER_MAX_CHARS.toLocaleString('ko-KR')}자 범위를 벗어났습니다`);
  if (!signatureMatchesSender(signature, senderName, senderTitle)) return fail('서명에 보낸 이의 이름이 들어 있지 않습니다');

  return {ok: true, reason: '', letter: {version: 1, greeting, paragraphs, closing, signature, postscript, gist}};
}
