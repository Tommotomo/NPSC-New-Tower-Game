// 장(章) 요약 + 인물별 기억 쪽지 모델 응답 형식과 검증.
// 서버(server/providers.js)와 브라우저 직접 연결(dist/game/local-model-store.js)이 함께 쓴다.
import {appendSystemSuffix} from './prompt-cache.js';

// 추론·생각 토큰이 maxOutputTokens / max_completion_tokens에 함께 잡히는 모델(Gemini 2.5, GPT-5 등)이
// 장 요약 JSON을 끝까지 못 닫고 MAX_TOKENS/length로 끊기지 않도록 장면·편지 호출과 같은 4096 상한을 둔다.
export const SUMMARY_MAX_OUTPUT = 4096;
export const MAX_ROMANTIC_CHARACTER_NOTES = 6;

const text = {type: 'string'};
const list = items => ({type: 'array', items});
const object = properties => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const CHARACTER_NOTE_ENTRY = object({
  person: text,
  notes: list(text),
});

const SUMMARY_PROPERTIES = {
  version: {type: 'integer', enum: [1]},
  title: text,
  summary: list(text),
  characterNotes: list(CHARACTER_NOTE_ENTRY),
};

export function summaryResponseSchema() {
  return object(SUMMARY_PROPERTIES);
}

export function applySummarySchema(body, provider, schema = summaryResponseSchema()) {
  if (provider === 'gemini') {
    Object.assign(body.generationConfig, {responseMimeType: 'application/json', responseJsonSchema: schema});
  } else if (provider === 'anthropic') {
    body.output_config = {...body.output_config, format: {type: 'json_schema', schema}};
  } else {
    body.response_format = {type: 'json_schema', json_schema: {name: 'tower_chapter_summary_v1', strict: true, schema}};
    if (provider === 'openrouter') body.provider = {...body.provider, require_parameters: true};
  }
  return body;
}

const SUMMARY_PLAIN_EXTRA = '\n\n[JSON 출력 형식] 설명이나 코드 블록 없이 아래 키만 담은 JSON 객체 하나만 출력한다: {"version":1,"title":"장 제목(2~40자)","summary":["사건 요약 1","... (5~8줄)"],"characterNotes":[{"person":"인물 이름","notes":["기억 쪽지 1","... (2~3줄)"]}]}';

export function applySummaryPlainFormat(body, provider) {
  return appendSystemSuffix(body, provider, SUMMARY_PLAIN_EXTRA);
}

const ALLOWED_KEYS = new Set(Object.keys(SUMMARY_PROPERTIES));
const UNSAFE_TEXT = /[\u0000-\u0008\u000b-\u001f\u007f]|<\/?[a-zA-Z][\s\S]*?>/u;

function extractSingleJsonObject(raw) {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;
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

function cleanLine(value, maxLen) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(/\r\n?/g, ' ').replace(/\s+/gu, ' ').trim();
  if (!cleaned || UNSAFE_TEXT.test(cleaned)) return '';
  return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen - 1).trimEnd() + '…';
}

/**
 * 장 요약 + 인물별 기억 쪽지 응답 검사:
 * - 필수 키(version, title, summary, characterNotes), 모르는 키 없음
 * - title: 2~48자
 * - summary: 3~8줄 (짧은 층 돌파 장은 3~4줄도 허용, 일반 구간은 5~8줄), 각 220자 이내
 * - characterNotes: 일반 인물 1~3줄(각 180자 이내), 연인 이상(romanticPeople) 인물 1~6줄(각 220자 이내). allowedPeople이 주어지면 현장에 있던 인물만 보존
 */
export function validateSummaryResponse(rawText, {allowedPeople = null, romanticPeople = null} = {}) {
  const fail = reason => ({ok: false, reason, summary: null});
  const obj = typeof rawText === 'string' ? extractSingleJsonObject(rawText) : rawText;
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return fail('JSON 객체 형식이 아닙니다');
  const keys = Object.keys(obj);
  if (keys.length !== ALLOWED_KEYS.size || keys.some(k => !ALLOWED_KEYS.has(k))) {
    return fail('필수 항목이나 불필요한 키가 맞지 않습니다');
  }
  if (obj.version !== 1) return fail('서식 버전이 맞지 않습니다');
  if (typeof obj.title !== 'string') return fail('장 제목이 문자열이 아닙니다');
  const title = cleanLine(obj.title, 48);
  if (title.length < 2) return fail('장 제목이 비어 있거나 너무 짧습니다');

  if (!Array.isArray(obj.summary)) return fail('요약 줄 목록 형식이 맞지 않습니다');
  const lines = [];
  const seenLines = new Set();
  for (const rawLine of obj.summary) {
    if (typeof rawLine !== 'string') return fail('요약 항목은 문자열이어야 합니다');
    const line = cleanLine(rawLine, 220);
    if (!line || seenLines.has(line)) continue;
    seenLines.add(line);
    lines.push(line);
    if (lines.length >= 8) break;
  }
  if (lines.length < 3) return fail(`장 요약 줄 수(${lines.length})가 너무 적습니다`);

  if (!Array.isArray(obj.characterNotes)) return fail('인물별 기억 쪽지 형식이 맞지 않습니다');
  const allowed = allowedPeople ? new Set(allowedPeople) : null;
  const romanticSet = romanticPeople ? new Set(romanticPeople) : null;
  const characterNotes = {};
  for (const item of obj.characterNotes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return fail('인물 기억 항목 형식이 맞지 않습니다');
    if (typeof item.person !== 'string' || !Array.isArray(item.notes)) return fail('인물 이름 또는 기억 목록 형식이 맞지 않습니다');
    const person = cleanLine(item.person, 40);
    if (!person || (allowed && !allowed.has(person))) continue;
    const isRomantic = Boolean(romanticSet?.has(person));
    const maxNoteLines = isRomantic ? MAX_ROMANTIC_CHARACTER_NOTES : 3;
    const maxNoteLen = isRomantic ? 220 : 180;
    const notes = [];
    const seenNotes = new Set();
    for (const rawNote of item.notes) {
      if (typeof rawNote !== 'string') continue;
      const note = cleanLine(rawNote, maxNoteLen);
      if (!note || seenNotes.has(note)) continue;
      seenNotes.add(note);
      notes.push(note);
      if (notes.length >= maxNoteLines) break;
    }
    if (notes.length) characterNotes[person] = notes;
    if (Object.keys(characterNotes).length >= 16) break;
  }

  return {
    ok: true,
    reason: '',
    summary: {
      version: 1,
      title,
      lines,
      characterNotes,
    },
  };
}
