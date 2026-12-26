import {
  PROFILE_FIELDS,
  RESOURCE_FIELDS,
  SHEET_FIELDS,
  STAT_FIELDS,
  readAffiliation,
  readArcId,
  readAvatar,
  readYardSprite,
} from './player-profile.js';
import {readPriorBonds} from './prior-bonds.js';
import {affiliationMeta, startPlaceOptionsFor} from './affiliation-data.js';
import {readHomeCity, readHomeDetail, readHomeDwelling} from './home-city.js';
import {listPartyNames, travelPartner} from './party.js';
import {
  WARDROBE_FULL_MAX,
  WARDROBE_FULL_NAME_MAX,
  normalizeLook,
  validWardrobe,
} from './wardrobe-state.js';

export const CLIMBER_REGISTRATION_SCHEMA = 'npsc-climber-registration';
export const CLIMBER_REGISTRATION_VERSION = 1;
export const CLIMBER_IMPORT_MAX_BYTES = 2_500_000;

const WORLD_START_MODES = new Set(['continue', 'today', 'custom', 'isolated']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/u;
const CUSTOM_PARTY = '@custom';

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function readFieldText(value, field) {
  if (value == null) return '';
  if (field.key === 'level' && Number.isInteger(value)) value = String(value);
  if (typeof value !== 'string') throw Error(field.label + ' 항목에는 글을 적어 줘.');
  const text = value.trim();
  if (field.options && text && !field.options.includes(text)) {
    throw Error(field.label + ' 항목은 ' + field.options.join(' 또는 ') + ' 중에서 선택해 줘.');
  }
  if (field.maxLength != null && text.length > field.maxLength) {
    throw Error(field.label + ' 항목은 ' + field.maxLength + '자 안으로 적어 줘.');
  }
  return text;
}

function readFieldNumber(value, field) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  const n = typeof value === 'string' && /^\d+$/u.test(value.trim()) ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || n < field.min || n > field.max) {
    throw Error(field.label + ' 항목은 ' + field.min + '~' + field.max + ' 사이 정수로 적어 줘.');
  }
  return n;
}

function cleanFullName(name, fallback) {
  const text = [...String(name ?? '').replace(/[\u0000-\u001f\u007f]/gu, ' ').trim()]
    .slice(0, WARDROBE_FULL_NAME_MAX).join('').trim();
  return text || fallback;
}

export function parseInitialWardrobe(raw) {
  if (raw == null) return null;
  if (!isRecord(raw)) throw Error('초기 의상실 스프라이트 형식을 확인해 줘.');
  const head = typeof raw.head === 'string' ? raw.head.trim() : '';
  const backhair = typeof raw.backhair === 'string' ? raw.backhair.trim() : '';
  const body = typeof raw.body === 'string' ? raw.body.trim() : '';
  const own = body ? (raw.own === false ? false : true) : false;
  const look = normalizeLook({...raw, head, backhair, body, own});
  if (head && !look.head) throw Error('기본 스프라이트(head) 시트는 192×720 PNG 데이터여야 해.');
  if (backhair && !look.backhair) throw Error('뒷머리(backhair) 시트는 PNG 데이터여야 해.');
  if (body && !look.body) throw Error('기본 의상(body) 시트는 192×720 PNG 데이터여야 해.');
  let fulls;
  if (raw.fulls !== undefined) {
    if (!Array.isArray(raw.fulls) || raw.fulls.length > WARDROBE_FULL_MAX) {
      throw Error(`통짜 그림 보관함은 최대 ${WARDROBE_FULL_MAX}벌까지 등록할 수 있어.`);
    }
    const list = [];
    const seen = new Set();
    for (const slot of raw.fulls) {
      if (!isRecord(slot)) throw Error('통짜 그림 보관함 항목을 확인해 줘.');
      const src = readYardSprite(slot.src);
      if (!src) throw Error('통짜 그림 시트는 192×720 PNG 형식이어야 해.');
      if (seen.has(src)) continue;
      seen.add(src);
      list.push({name: cleanFullName(slot.name, `통짜 그림 ${list.length + 1}`), src});
    }
    if (list.length) fulls = list;
  }
  const hasCustom = Boolean(look.head || look.backhair || look.body || fulls?.length);
  if (!hasCustom) return null;
  const on = typeof raw.on === 'boolean' ? raw.on : Boolean(look.head || look.body);
  const next = {v: 1, on, ...look, ...(fulls ? {fulls} : {})};
  if (!validWardrobe(next)) throw Error('의상실 스프라이트 설정이 게임 규격과 맞지 않아.');
  return next;
}

export function serializeClimberMedia(draft) {
  const media = {};
  if (typeof draft?.yardSprite === 'string' && draft.yardSprite.trim()) {
    media.yardSprite = draft.yardSprite.trim();
  }
  if (draft?.wardrobe && isRecord(draft.wardrobe)) {
    media.wardrobe = draft.wardrobe;
  }
  return Object.keys(media).length ? JSON.stringify(media) : '';
}

export function parseClimberMedia(raw) {
  if (!raw || typeof raw !== 'string' || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return {};
    const out = {};
    if (typeof parsed.yardSprite === 'string' && parsed.yardSprite.trim()) {
      out.yardSprite = readYardSprite(parsed.yardSprite);
    }
    if (parsed.wardrobe != null) {
      const wardrobe = parseInitialWardrobe(parsed.wardrobe);
      if (wardrobe) out.wardrobe = wardrobe;
    }
    return out;
  } catch {
    return {};
  }
}

export function parseClimberRegistration(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    const text = raw.replace(/^\uFEFF/u, '').trim();
    if (!text) throw Error('등록 파일이 비어 있어.');
    if (text.length > CLIMBER_IMPORT_MAX_BYTES) throw Error('등록 파일이 너무 커. 2.5MB 이하의 JSON 파일만 올릴 수 있어.');
    try { data = JSON.parse(text); } catch { throw Error('JSON 형식을 읽을 수 없어. 등반자 등록 파일인지 확인해 줘.'); }
  }
  if (!isRecord(data)) throw Error('등반자 등록 파일은 JSON 객체 형식이어야 해.');
  const src = isRecord(data.profile) ? data.profile : (isRecord(data.player) ? data.player : data);
  const sheetSrc = isRecord(src.sheet) ? src.sheet : {};

  const draft = {
    presetId: typeof src.presetId === 'string' && src.presetId.trim() ? src.presetId.trim() : null,
    sheet: {stats: {}, resources: {}},
  };

  for (const field of PROFILE_FIELDS) {
    draft[field.key] = readFieldText(src[field.key], field);
  }
  for (const field of SHEET_FIELDS) {
    const val = Object.hasOwn(sheetSrc, field.key) ? sheetSrc[field.key] : src[field.key];
    draft.sheet[field.key] = readFieldText(val, field);
  }
  const statsSrc = isRecord(sheetSrc.stats) ? sheetSrc.stats : (isRecord(src.stats) ? src.stats : {});
  for (const field of STAT_FIELDS) {
    draft.sheet.stats[field.key] = readFieldNumber(statsSrc[field.key], field);
  }
  const resourcesSrc = isRecord(sheetSrc.resources) ? sheetSrc.resources : (isRecord(src.resources) ? src.resources : {});
  for (const field of RESOURCE_FIELDS) {
    draft.sheet.resources[field.key] = readFieldNumber(resourcesSrc[field.key], field);
  }
  const {hp, maxHp, mp, maxMp} = draft.sheet.resources;
  if ((hp !== null && maxHp !== null && hp > maxHp) || (mp !== null && maxMp !== null && mp > maxMp)) {
    throw Error('현재 HP·MP는 해당 최대값을 넘을 수 없어.');
  }

  const parsedAffiliation = readAffiliation(src.affiliation ?? null);
  draft.affiliation = parsedAffiliation ? `${parsedAffiliation.group}:${parsedAffiliation.post}` : null;
  const allowedStarts = startPlaceOptionsFor(draft.affiliation);
  const rawStart = typeof src.startPlace === 'string' ? src.startPlace.trim() : '';
  if (rawStart && !allowedStarts.some(opt => opt.value === rawStart)) {
    throw Error('선택한 시작 위치는 해당 소속에서 출발할 수 없는 곳이야.');
  }
  draft.startPlace = rawStart || allowedStarts[0].value;

  draft.arcId = readArcId(src.arcId ?? null);
  draft.homeCity = readHomeCity(src.homeCity ?? null, {affiliation: parsedAffiliation, enforceCreationRule: true});
  draft.homeDwelling = readHomeDwelling(src.homeDwelling ?? '');
  draft.homeDetail = readHomeDetail(src.homeDetail ?? '');

  if (src.priorBonds !== undefined && src.priorBonds !== null) {
    draft.priorBonds = readPriorBonds(src.priorBonds, draft.name);
  } else {
    draft.priorBonds = [];
  }

  // 첫 만남 · 동행 설정
  const rawPartyChoice = typeof src.partyChoice === 'string' ? src.partyChoice.trim() : '';
  const rawPartyCustom = typeof src.partyCustom === 'string' ? src.partyCustom.trim() : '';
  let firstMeeting = typeof src.firstMeeting === 'string' ? src.firstMeeting.trim() : '';
  if (!firstMeeting && rawPartyChoice) {
    firstMeeting = rawPartyChoice === CUSTOM_PARTY ? rawPartyCustom : rawPartyChoice;
  }
  if (firstMeeting && draft.name && firstMeeting === draft.name) {
    throw Error('첫 만남 인물은 등반자 이름과 달라야 해.');
  }
  const knownNames = listPartyNames(draft.name);
  if (firstMeeting) {
    const isKnown = knownNames.includes(firstMeeting);
    draft.firstMeeting = firstMeeting;
    draft.partyChoice = isKnown ? firstMeeting : CUSTOM_PARTY;
    draft.partyCustom = isKnown ? '' : firstMeeting;
    draft.travelTogether = Boolean(src.travelTogether);
    const partner = travelPartner(firstMeeting, draft.name);
    if (draft.travelTogether && partner) {
      const tw = typeof src.travelWith === 'string' ? src.travelWith.trim() : '';
      draft.travelWith = [firstMeeting, partner, 'both'].includes(tw) ? tw : 'both';
    }
  } else {
    draft.firstMeeting = null;
    draft.partyChoice = '';
    draft.partyCustom = '';
    draft.travelTogether = false;
  }

  // 세계선 · 시작 시점
  const rawMode = typeof src.worldStartMode === 'string' ? src.worldStartMode.trim() : 'continue';
  draft.worldStartMode = WORLD_START_MODES.has(rawMode) ? rawMode : 'continue';
  const rawDate = typeof src.worldStartDate === 'string' ? src.worldStartDate.trim() : '';
  if (rawDate && !DATE_RE.test(rawDate)) throw Error('세계선 시작 날짜는 YYYY-MM-DD 형식이어야 해.');
  draft.worldStartDate = draft.worldStartMode === 'custom' ? rawDate : '';

  // 이미지 · 스프라이트 · 의상실 초기 시트
  draft.avatar = readAvatar(src.avatar ?? '');
  draft.bodyAvatar = readAvatar(src.bodyAvatar ?? '');
  const wardrobe = parseInitialWardrobe(src.wardrobe ?? null);
  let yardSprite = readYardSprite(src.yardSprite ?? '');
  if (!yardSprite && wardrobe?.fulls?.[0]?.src) yardSprite = wardrobe.fulls[0].src;
  if (yardSprite) draft.yardSprite = yardSprite;
  if (wardrobe) draft.wardrobe = wardrobe;

  const affMeta = affiliationMeta(draft.affiliation);
  const summary = {
    name: draft.name,
    hasAvatar: Boolean(draft.avatar),
    hasBodyAvatar: Boolean(draft.bodyAvatar),
    hasYardSprite: Boolean(draft.yardSprite),
    hasWardrobeHead: Boolean(draft.wardrobe?.head),
    hasWardrobeBody: Boolean(draft.wardrobe?.body),
    fullSheetCount: draft.wardrobe?.fulls?.length || 0,
    bondCount: draft.priorBonds.length,
    affiliationLabel: affMeta ? `${affMeta.group.shortName} · ${affMeta.post.name}` : '',
    startPlaceId: draft.startPlace,
  };
  return {draft, summary};
}

export function climberMediaSummary(draft) {
  const parts = [];
  if (draft?.wardrobe?.head) parts.push('기본 스프라이트(머리·맨몸)');
  if (draft?.wardrobe?.body) parts.push('기본 의상(내 옷)');
  const fulls = draft?.wardrobe?.fulls?.length || 0;
  if (fulls > 0) parts.push(`통짜 그림 ${fulls}벌`);
  else if (draft?.yardSprite) parts.push('뒤뜰 스프라이트');
  return parts;
}

export function exportClimberRegistration(draft = {}) {
  const out = {
    schema: CLIMBER_REGISTRATION_SCHEMA,
    version: CLIMBER_REGISTRATION_VERSION,
  };
  for (const {key} of PROFILE_FIELDS) out[key] = typeof draft[key] === 'string' ? draft[key] : '';
  out.sheet = {stats: {}, resources: {}};
  for (const {key} of SHEET_FIELDS) out.sheet[key] = typeof draft.sheet?.[key] === 'string' ? draft.sheet[key] : '';
  for (const {key} of STAT_FIELDS) out.sheet.stats[key] = draft.sheet?.stats?.[key] ?? null;
  for (const {key} of RESOURCE_FIELDS) out.sheet.resources[key] = draft.sheet?.resources?.[key] ?? null;
  out.affiliation = draft.affiliation || null;
  out.startPlace = draft.startPlace || 'bellgate';
  out.arcId = draft.arcId || null;
  out.homeCity = draft.homeCity || null;
  out.homeDwelling = draft.homeDwelling || '';
  out.homeDetail = draft.homeDetail || '';
  out.firstMeeting = draft.firstMeeting || '';
  out.travelTogether = Boolean(draft.travelTogether);
  if (draft.travelWith) out.travelWith = draft.travelWith;
  out.priorBonds = Array.isArray(draft.priorBonds) ? draft.priorBonds : [];
  out.worldStartMode = draft.worldStartMode || 'continue';
  if (out.worldStartMode === 'custom' && draft.worldStartDate) out.worldStartDate = draft.worldStartDate;
  if (draft.avatar) out.avatar = draft.avatar;
  if (draft.bodyAvatar) out.bodyAvatar = draft.bodyAvatar;
  if (draft.yardSprite) out.yardSprite = draft.yardSprite;
  if (draft.wardrobe) out.wardrobe = draft.wardrobe;
  return out;
}
