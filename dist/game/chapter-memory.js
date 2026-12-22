// 제안 1(장 요약) · 제안 2(인물별 기억 쪽지, 편지 왕래 포함) 핵심 엔진.
// 저장 위치: state.field.chronicle (기존 세이브와 완전 하위 호환, 턴 되돌리기·완료 장면 재작성과 안전 연동).
import {placeById} from './data.js';
import {letterGist, letterReference, mailRevision} from './mail-memory.js';
import {rosterPersonCheck, validPartyName} from './party.js';
import {sceneSpeaker, turnWitnessesByTurn} from './scene-memory.js';
import {porchMemoryEvents} from './porch-memory.js';
import {recallDiary} from './diary-memory.js';
import {adoptedPetMemoryLinesForPerson} from './cats.js';
import {MAX_ROMANTIC_CHARACTER_NOTES} from './summary-schema.js';
import {validRoleEffort} from './model-effort.js';
import {activeRomanticPartners, buildRomanticMemoryDossier, isRomanticPartner} from './romantic-memory.js';

export const CHAPTER_TURN_INTERVAL = 25;
export const CHAPTER_MIN_FLOOR_TURNS = 4;
export const CHAPTER_MIN_FLOOR_CLEAR_TURNS = 2;
export const MAX_CHAPTER_SPAN = 30;
export const MAX_CHAPTERS = 120;
export const MAX_PROMPT_CHAPTERS = 4;
export const MAX_ROMANTIC_PROMPT_CHAPTERS = 4;
export const MAX_ROMANTIC_RECALLED_CHAPTERS = 2;
export const MAX_EARLIER_CHAPTER_INDEX = 8;
export const MAX_ROMANTIC_EARLIER_CHAPTER_INDEX = 12;
export const MAX_ELIGIBLE_CHARACTERS = 12;
export const MAX_PRESENT_MEMORY_CHARACTERS = 8;

const SUMMARY_TOTAL_BUDGET = 28_000;
const SUMMARY_ROMANTIC_TOTAL_BUDGET = 35_000;
const STRATA_PLACES = new Set(['bellgate', 'redforge', 'sailport', 'floodgarden', 'forestEntrance']);

const plain = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const whole = value => Number.isSafeInteger(value) && value >= 0;
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;

function clip(text, max) {
  const value = String(text ?? '').replace(/\s+/gu, ' ').trim();
  if (!Number.isFinite(max) || value.length <= max) return value;
  const keep = Math.max(24, Math.floor(max));
  const head = Math.ceil(keep * 0.6);
  const tail = keep - head;
  return value.slice(0, head).trimEnd() + ' … ' + value.slice(-tail).trimStart();
}

export const SUMMARY_SYSTEM_PROMPT = [
  '너는 NPSC 정통 판타지 탑 AU 1인 TRPG의 사실 기록자다. 주어진 턴 구간(turns), 편지 왕래(letterExchanges), 평상 경험(gateNoteExchanges: 다과·대화·쪽지·부탁·물건·답례)을 바탕으로 장(章) 요약과 인물별 기억 쪽지를 작성한다.',
  '- title: 이 구간을 대표하는 짧은 장 제목(한국어 2~40자).',
  '- summary: 등반자에게 실제로 일어난 주요 사건·약속·발견·전투·갈등·층 돌파·관계 변화를 시간순 5~8줄(짧은 층 구간은 3~6줄)로 정리한다. 입력에 없는 사건·해결·감정을 지어내지 않는다.',
  '- characterNotes: eligibleCharacters에 있는 인물에 한해, 그 인물이 등반자에 대해 기억할 핵심 사실·약속·인상·함께 겪은 일·편지나 평상 쪽지로 주고받은 내용을 인물마다 2~3줄(만남이 짧으면 1~2줄)로 정리한다.',
  '- 기존 기억 쪽지(existingCharacterNotes)가 있는 인물은 이전의 중요한 약속·인연을 유지하면서 이번 구간의 새 일을 통합해 2~3줄로 갱신한다.',
  '- 연인 이상 장기 기억 강화: romanticCharacters에 이름이 있는 인물(연인·약혼자·부부)은 characterNotes를 최대 5~6줄(각 220자 이내)까지 더 촘촘히 작성한다. existingCharacterNotes와 romanticAnchors에 적힌 고백·약혼·결혼 서약, 약혼·결혼 반지 유무와 물품명, 주고받은 선물, 함께 여행·방문한 장소, 핵심 약속은 새 사건이 쌓여도 절대 삭제하거나 빠뜨리지 않고 이번 구간의 새 추억과 함께 보존한다.',
  '- 지식 경계 엄수: 각 인물의 characterNotes에는 그 인물이 직접 자리에 있었던 턴(present에 이름이 있는 턴)과 그 인물 본인과 주고받은 편지(letterExchanges)·평상 쪽지(gateNoteExchanges에서 person이 일치하는 기록)의 내용만 쓴다. 다른 인물이 혼자 들었거나 다른 사람과 주고받은 편지·쪽지·사건은 절대 섞지 않는다.',
  '- 편지·쪽지 내용 반영: letterExchanges와 gateNoteExchanges는 등반자와 해당 인물이 실제로 주고받아 전달·정산된 기록이다. 그 속의 약속·안부·고백·선물·사과·부탁·답례·평상 방문을 장 요약과 해당 person의 기억 쪽지에 빠뜨리지 않고 반영한다.',
  '- 받은 편지를 요약할 때는 발신자와 편지 요지를 한 문장에 적고 다른 사건은 별도 문장에 쓴다. 편지 내용은 해당 원고를 우선한다.',
  '- 평상 경험 반영: gateNoteExchanges의 item·reaction은 먹은 다과와 반응, noteText는 본인이 쓴 부탁 쪽지, givenItem은 건네받은 물건, rewardItem·gift·reply는 본인이 남긴 답례, request·choice는 짧은 부탁과 선택, conversation은 완료된 실제 대화다. 신뢰가 오르지 않은 경험도 기억한다. absent는 등반자 부재 중 혼자 들른 일이므로 함께 대화했다고 쓰지 않는다. 이 목록의 person을 같은 턴의 다른 장면까지 목격한 사람으로 간주하지 않는다.',
  '- 제공된 JSON 형식의 객체 하나만 출력한다. 설명·HTML·코드 블록은 금지한다.',
].join('\n');

// ------------------------------------------------------------------ 저장 구조 · 검증 · 복원

export function initialChronicle() {
  return {
    version: 1,
    settings: {enabled: true},
    chapters: [],
    characterNotes: {},
  };
}

function validStringList(value, min, max, maxLen) {
  return Array.isArray(value) && value.length >= min && value.length <= max
    && value.every(item => nonEmpty(item) && item.length <= maxLen);
}

function validChapterCharacterNotes(map) {
  if (!plain(map)) return false;
  const entries = Object.entries(map);
  if (entries.length > 24) return false;
  return entries.every(([name, lines]) => nonEmpty(name) && name.length <= 40 && validStringList(lines, 1, MAX_ROMANTIC_CHARACTER_NOTES, 240));
}

function validChapterEntry(chapter) {
  if (!plain(chapter)) return false;
  if (!nonEmpty(chapter.id) || chapter.id.length > 96) return false;
  if (!Number.isSafeInteger(chapter.index) || chapter.index < 1) return false;
  if (!Number.isSafeInteger(chapter.fromTurn) || chapter.fromTurn < 1) return false;
  if (!Number.isSafeInteger(chapter.toTurn) || chapter.toTurn < chapter.fromTurn) return false;
  if (!['interval', 'floor', 'manual'].includes(chapter.trigger)) return false;
  if (!nonEmpty(chapter.title) || chapter.title.length > 60) return false;
  if (!Array.isArray(chapter.places) || chapter.places.length > 24 || !chapter.places.every(p => nonEmpty(p) && p.length <= 60)) return false;
  if (!validStringList(chapter.lines, 1, 8, 260)) return false;
  if (chapter.characterNotes !== undefined && !validChapterCharacterNotes(chapter.characterNotes)) return false;
  if (chapter.mailIds !== undefined && (!Array.isArray(chapter.mailIds) || chapter.mailIds.length > 64 || !chapter.mailIds.every(id => nonEmpty(id) && id.length <= 96))) return false;
  if (chapter.gateLogIds !== undefined && (!Array.isArray(chapter.gateLogIds) || chapter.gateLogIds.length > 64 || !chapter.gateLogIds.every(id => nonEmpty(id) && id.length <= 160))) return false;
  if (chapter.source !== undefined && !['model', 'manual'].includes(chapter.source)) return false;
  if (chapter.provider !== undefined && (typeof chapter.provider !== 'string' || chapter.provider.length > 40)) return false;
  if (chapter.model !== undefined && (typeof chapter.model !== 'string' || chapter.model.length > 160)) return false;
  if (chapter.createdAt !== undefined && (typeof chapter.createdAt !== 'string' || chapter.createdAt.length > 64)) return false;
  return true;
}

function validActiveCharacterNotes(map) {
  if (!plain(map)) return false;
  const entries = Object.entries(map);
  if (entries.length > 200) return false;
  return entries.every(([name, record]) =>
    nonEmpty(name) && name.length <= 40 && plain(record)
    && Number.isSafeInteger(record.throughTurn) && record.throughTurn >= 1
    && validStringList(record.lines, 1, MAX_ROMANTIC_CHARACTER_NOTES, 240));
}

function validChronicleSettings(s) {
  if (!plain(s) || typeof s.enabled !== 'boolean') return false;
  if (s.summaryModel !== undefined && (typeof s.summaryModel !== 'string' || !s.summaryModel.trim() || s.summaryModel.length > 200 || s.summaryModel === 'fallback')) return false;
  if (s.summaryEffort !== undefined && !validRoleEffort(s.summaryEffort, {allowScene: true})) return false;
  return true;
}

export function validChronicle(chronicle) {
  if (chronicle === undefined) return true;
  if (!plain(chronicle) || chronicle.version !== 1) return false;
  if (chronicle.settings !== undefined && !validChronicleSettings(chronicle.settings)) return false;
  if (!Array.isArray(chronicle.chapters) || chronicle.chapters.length > MAX_CHAPTERS) return false;
  let prevTo = 0;
  for (const ch of chronicle.chapters) {
    if (!validChapterEntry(ch)) return false;
    if (ch.toTurn < prevTo) return false;
    prevTo = ch.toTurn;
  }
  if (!validActiveCharacterNotes(chronicle.characterNotes)) return false;
  return true;
}

export function restoreChronicle(state) {
  if (!state?.field) return false;
  if (!state.field.chronicle) {
    state.field.chronicle = initialChronicle();
    return true;
  }
  const c = state.field.chronicle;
  if (!plain(c.settings)) c.settings = {enabled: true};
  if (typeof c.settings.enabled !== 'boolean') c.settings.enabled = true;
  if (!Array.isArray(c.chapters)) c.chapters = [];
  if (!plain(c.characterNotes)) c.characterNotes = rebuildCharacterNotes(c.chapters);
  return false;
}

export function chronicleState(state) {
  if (!state?.field) return initialChronicle();
  if (!state.field.chronicle) restoreChronicle(state);
  return state.field.chronicle;
}

export function updateChronicleSettings(state, patch = {}) {
  const chronicle = chronicleState(state);
  if (typeof patch.enabled === 'boolean') chronicle.settings.enabled = patch.enabled;
  if (typeof patch.summaryModel === 'string' && patch.summaryModel.trim() && patch.summaryModel.length <= 200 && patch.summaryModel !== 'fallback') {
    if (patch.summaryModel === 'scene') delete chronicle.settings.summaryModel;
    else chronicle.settings.summaryModel = patch.summaryModel.trim();
  }
  if (patch.summaryEffort !== undefined && validRoleEffort(patch.summaryEffort, {allowScene: true})) {
    if (!patch.summaryEffort || patch.summaryEffort === 'model') delete chronicle.settings.summaryEffort;
    else chronicle.settings.summaryEffort = patch.summaryEffort;
  }
  return {...chronicle.settings};
}

export function rebuildCharacterNotes(chapters = [], {beforeTurn = Infinity} = {}) {
  const active = {};
  for (const chapter of chapters) {
    if (!chapter || chapter.toTurn >= beforeTurn) continue;
    if (!plain(chapter.characterNotes)) continue;
    for (const [person, lines] of Object.entries(chapter.characterNotes)) {
      if (!nonEmpty(person) || !Array.isArray(lines) || !lines.length) continue;
      active[person] = {throughTurn: chapter.toTurn, lines: lines.slice(0, MAX_ROMANTIC_CHARACTER_NOTES)};
    }
  }
  return active;
}

// 요약은 자유 문장이므로 원고의 고유 구절을 확인한 뒤 해당 문장만 바꾼다.
// 후속 장의 누적 기억에도 남을 수 있다. 직접 쓴 장과 다른 인물의 기억은 건드리지 않는다.
export function refreshLetterMemories(state, entry, nextBody) {
  const chronicle = state.field.chronicle;
  const chapters = chronicle?.chapters || [];
  const first = chapters.findIndex(ch => ch.mailIds?.includes(entry.id));
  if (first < 0) return;
  const sender = entry.from;
  const label = `${sender}의 편지`;
  const gist = letterGist(nextBody);
  const replacement = gist ? `${label} · ${gist}` : label;
  const matches = letterReference(state.field.mail, entry);

  function refreshLines(lines, personal) {
    const updated = lines.map(line => {
      const parts = line.split(/(?<=[.!?。])\s+/u);
      const result = parts.map(part => {
        if (!personal && !part.includes(sender) && !/편지|답장|서신|추신/u.test(part)) return part;
        return matches(part) ? replacement : part;
      });
      if (!result.includes(replacement)) return line;
      return [...new Set(result)].join(' ').slice(0, personal ? 220 : 260);
    });
    return updated.some((line, i) => line !== lines[i]) ? [...new Set(updated)] : lines;
  }

  for (const chapter of chapters.slice(first)) {
    if (chapter.source === 'manual') continue;
    if (matches(chapter.title) && /편지|답장|서신/u.test(chapter.title)) chapter.title = label.slice(0, 60);
    chapter.lines = refreshLines(chapter.lines, false);
    if (chapter.characterNotes?.[sender]) {
      chapter.characterNotes[sender] = refreshLines(chapter.characterNotes[sender], true);
    }
  }
  chronicle.characterNotes = rebuildCharacterNotes(chapters);
}

export function pruneChronicleAfterTurn(state, maxTurn) {
  const chronicle = state?.field?.chronicle;
  if (!chronicle || !Array.isArray(chronicle.chapters)) return false;
  const before = chronicle.chapters.length;
  chronicle.chapters = chronicle.chapters.filter(ch => ch && ch.toTurn <= maxTurn);
  const changed = chronicle.chapters.length !== before;
  chronicle.characterNotes = rebuildCharacterNotes(chronicle.chapters);
  return changed;
}

// Preserve background-committed chapters if a pending turn finishes after the summary ran.
export function mergeChronicleForward(targetField, liveField) {
  const live = liveField?.chronicle;
  if (!live || !Array.isArray(live.chapters)) return;
  const target = targetField?.chronicle;
  const liveLast = live.chapters.at(-1)?.toTurn ?? 0;
  const targetLast = target?.chapters?.at(-1)?.toTurn ?? 0;
  if (!target || live.chapters.length > (target.chapters?.length || 0) || liveLast > targetLast) {
    targetField.chronicle = structuredClone(live);
  }
}

// ------------------------------------------------------------------ 구간 판정

function isPrivateLogEntry(entry) {
  if (!entry) return true;
  if (entry.audience === 'player') return true;
  if (entry.expeditionBackground || entry.affinityLookup) return true;
  if (['player.sheet', 'atlas.record', 'cast.testimony', 'recall.priorBond'].includes(entry.topic)) return true;
  return false;
}

function isSubstantiveTurn(entries) {
  if (!entries.length) return false;
  return entries.some(entry =>
    !isPrivateLogEntry(entry) && (
      entry.role === 'gm' || entry.role === 'companion' || entry.role === 'roll'
      || Boolean(entry.letter) || Boolean(entry.partyAction) || Boolean(entry.cityEvent)
      || Boolean(entry.combatRound) || Boolean(entry.combatHit) || Boolean(entry.giftAction) || Boolean(entry.jobQuest)
    ));
}

function hadFloorMilestone(state, fromTurn, toTurn, beforePlace) {
  const beforeFloor = placeById[beforePlace]?.towerFloor ?? null;
  for (const entry of state.log || []) {
    if (entry.turn < fromTurn || entry.turn > toTurn) continue;
    if (entry.combatRound?.victory || entry.floorRoute || entry.firstAscent) return true;
    if (entry.role === 'system' && /(?:층\s*돌파|보스|격퇴|클리어|첫\s*입탑)/u.test(entry.text || '')) return true;
  }
  if (beforeFloor != null && beforeFloor > 0 && state.tower?.clearedFloors?.includes(beforeFloor)) {
    // Confirm the clear happened during or near this span (any combat/route log on that place in span)
    return (state.log || []).some(e => e.turn >= fromTurn && e.turn <= toTurn && e.place === beforePlace && e.role === 'system');
  }
  return false;
}

function hasSubstantiveSpan(state, fromTurn, toTurn) {
  if (toTurn < fromTurn) return false;
  const entries = (state.log || []).filter(e => e.turn >= fromTurn && e.turn <= toTurn);
  return isSubstantiveTurn(entries);
}

function crossedMajorBoundary(beforePlace, afterPlace) {
  if (!beforePlace || !afterPlace || beforePlace === afterPlace) return false;
  const beforeMeta = placeById[beforePlace];
  const afterMeta = placeById[afterPlace];
  if (!beforeMeta || !afterMeta) return false;
  const beforeFloor = beforeMeta.towerFloor ?? null;
  const afterFloor = afterMeta.towerFloor ?? null;
  if (beforeFloor !== afterFloor && (beforeFloor !== null || afterFloor !== null)) return true;
  return STRATA_PLACES.has(beforePlace) && STRATA_PLACES.has(afterPlace);
}

export function pendingChapterSpan(state, {beforePlace = null, afterPlace = null, force = false} = {}) {
  if (!state || state.pendingReply || !whole(state.turn) || state.turn < 2) return null;
  const chronicle = state.field?.chronicle;
  if (!force && chronicle?.settings?.enabled === false) return null;
  const chapters = chronicle?.chapters || [];
  const lastToTurn = chapters.at(-1)?.toTurn ?? 0;

  if (force) {
    const unsummarized = state.turn - lastToTurn;
    if (unsummarized < 2) return null;
    const fromTurn = Math.max(lastToTurn + 1, state.turn - MAX_CHAPTER_SPAN + 1);
    const toTurn = state.turn;
    return hasSubstantiveSpan(state, fromTurn, toTurn) ? {fromTurn, toTurn, trigger: 'manual'} : null;
  }

  // 1) 층/구역 경계를 넘을 때: 이전 층·구역에서의 구간(직전 턴까지)을 한 장으로 마감
  if (crossedMajorBoundary(beforePlace, afterPlace)) {
    const endTurn = state.turn - 1;
    const unsummarized = endTurn - lastToTurn;
    if (unsummarized >= CHAPTER_MIN_FLOOR_CLEAR_TURNS) {
      const minTurns = hadFloorMilestone(state, Math.max(lastToTurn + 1, endTurn - MAX_CHAPTER_SPAN + 1), endTurn, beforePlace)
        ? CHAPTER_MIN_FLOOR_CLEAR_TURNS
        : CHAPTER_MIN_FLOOR_TURNS;
      if (unsummarized >= minTurns) {
        const fromTurn = Math.max(lastToTurn + 1, endTurn - MAX_CHAPTER_SPAN + 1);
        if (hasSubstantiveSpan(state, fromTurn, endTurn)) {
          return {fromTurn, toTurn: endTurn, trigger: 'floor'};
        }
      }
    }
  }

  // 2) 턴 구간 도달 (기본 25턴마다)
  const unsummarized = state.turn - lastToTurn;
  if (unsummarized >= CHAPTER_TURN_INTERVAL) {
    const fromTurn = Math.max(lastToTurn + 1, state.turn - MAX_CHAPTER_SPAN + 1);
    const toTurn = state.turn;
    if (hasSubstantiveSpan(state, fromTurn, toTurn)) {
      return {fromTurn, toTurn, trigger: 'interval'};
    }
  }

  return null;
}

// ------------------------------------------------------------------ 편지 왕래 수집 (지식 경계 엄수)

function mailBodyText(body) {
  if (!body) return '';
  return [
    body.greeting,
    ...(Array.isArray(body.paragraphs) ? body.paragraphs : []),
    body.closing,
    body.postscript ? `추신: ${body.postscript}` : '',
  ].filter(Boolean).join(' ');
}

function collectChapterLetters(state, {fromTurn, toTurn}, alreadySummarizedMailIds) {
  const mail = state?.field?.mail;
  if (!mail) return {letterExchanges: [], mailIds: [], mailPeople: new Set()};
  const now = state.clock?.elapsedMinutes ?? 0;
  const inboxById = new Map((mail.inbox || []).map(entry => [entry.id, entry]));
  const outboxById = new Map((mail.outbox || []).map(entry => [entry.id, entry]));
  const sendTurnByOutboxId = new Map();
  const openTurnByInboxId = new Map();
  const appointmentLogs = [];

  for (const entry of state.log || []) {
    if (entry.turn > toTurn) break;
    if (entry.role !== 'system' || !entry.letter) continue;
    const meta = entry.letter;
    if (meta.action === 'send' && meta.id) sendTurnByOutboxId.set(meta.id, entry.turn);
    else if (meta.action === 'open' && meta.id) openTurnByInboxId.set(meta.id, entry.turn);
    else if (meta.action === 'appointment' && entry.turn >= fromTurn && entry.turn <= toTurn) {
      appointmentLogs.push({turn: entry.turn, meta, text: entry.text});
    }
  }

  const letterExchanges = [];
  const mailIds = [];
  const seenIds = new Set();
  const mailPeople = new Set();

  const recordPerson = name => {
    if (name && name !== state.player?.name && validPartyName(name)) mailPeople.add(name);
  };

  const addOutbox = (outbox, turn) => {
    if (!outbox || seenIds.has(outbox.id) || alreadySummarizedMailIds.has(outbox.id)) return;
    // 아직 보내지 않은 초안(draft)이나 배달 중인 편지는 상대가 아직 읽지 않았으므로 제외
    const delivered = outbox.status === 'delivered' || outbox.status === 'replied'
      || (outbox.status === 'transit' && whole(outbox.arriveAt) && outbox.arriveAt <= now);
    if (!delivered) return;
    seenIds.add(outbox.id);
    mailIds.push(outbox.id);
    recordPerson(outbox.to);
    const extras = [];
    if (outbox.extras?.item?.name) extras.push(`동봉 선물: ${outbox.extras.item.name}`);
    if (outbox.extras?.apology) extras.push('사과 편지');
    if (outbox.extras?.appointment) {
      const a = outbox.extras.appointment;
      extras.push(`약속 제안: ${placeById[a.place]?.name || a.place} ${a.slot}`);
    }
    letterExchanges.push({
      turn: whole(turn) ? turn : toTurn,
      direction: 'sent',
      person: outbox.to,
      content: clip(outbox.text, 360),
      ...(extras.length ? {extras} : {}),
    });
  };

  // 1) 이 구간에서 뜯어 읽은 받은 편지 (안 뜯은 편지는 스포일러 방지를 위해 제외)
  for (const [mailId, openTurn] of openTurnByInboxId.entries()) {
    if (openTurn < fromTurn || openTurn > toTurn) continue;
    const inbox = inboxById.get(mailId);
    // 잡우편은 장 요약에도 넣지 않는다(모델 요청을 키우지 않는다).
    if (!inbox || inbox.openedAt === null || inbox.kind === 'notice' || inbox.kind === 'random') continue;
    if (seenIds.has(mailId) || alreadySummarizedMailIds.has(mailId)) continue;
    const body = mail.bodies?.[mailId];
    // 답장인 경우 원편지(outbox)가 이전 장에서 아직 배달 전이어서 빠졌을 수 있으므로 함께 싣는다
    if (inbox.replyToOutboxId) {
      const linked = outboxById.get(inbox.replyToOutboxId);
      if (linked) addOutbox(linked, sendTurnByOutboxId.get(linked.id) ?? openTurn);
    }
    seenIds.add(mailId);
    mailIds.push(mailId);
    const isNamedCharacter = inbox.fromKind === 'fixed' || inbox.fromKind === 'special' || inbox.fromKind === 'resident';
    if (isNamedCharacter) recordPerson(inbox.from);
    const extras = [];
    if (inbox.enclosed?.name || inbox.enclosed?.reason) extras.push(`동봉품: ${inbox.enclosed.name || inbox.enclosed.reason}`);
    if (inbox.appointment) {
      const a = inbox.appointment;
      extras.push(`약속(${a.status === 'confirmed' ? '확정' : '제안'}): ${placeById[a.place]?.name || a.place} ${a.slot}`);
    }
    const fullBody = mailBodyText(body);
    letterExchanges.push({
      turn: openTurn,
      direction: 'received',
      person: inbox.from,
      ...(body?.gist ? {gist: clip(body.gist, 90)} : {}),
      content: clip(fullBody || inbox.cause || '', 360),
      ...(extras.length ? {extras} : {}),
    });
  }

  // 2) 이 구간에 보냈거나 이 구간까지 배달 완료되어 아직 요약되지 않은 보낸 편지
  for (const outbox of mail.outbox || []) {
    const sendTurn = sendTurnByOutboxId.get(outbox.id);
    if (sendTurn === undefined || sendTurn > toTurn) continue;
    if (sendTurn >= fromTurn || !alreadySummarizedMailIds.has(outbox.id)) {
      addOutbox(outbox, sendTurn);
    }
  }

  // 3) 이 구간의 편지 약속 수락·거절 기록
  for (const appt of appointmentLogs) {
    const person = appt.meta.with;
    if (person) recordPerson(person);
    letterExchanges.push({
      turn: appt.turn,
      direction: 'appointment',
      person: person || '',
      content: clip(appt.text, 160),
    });
  }

  letterExchanges.sort((a, b) => a.turn - b.turn);
  return {letterExchanges, mailIds, mailPeople};
}

function collectChapterGateNotes(state, {toTurn}, alreadySummarizedIds) {
  // 0턴 행동이나 직전 장 요약 이후 같은 턴에 생긴 0턴 경험도 놓치지 않는다.
  const gateNoteExchanges = porchMemoryEvents(state,{beforeTurn:toTurn+1})
    .filter(event=>event.kind!=='porch-dialogue' && !alreadySummarizedIds.has(event.id)).slice(-48);
  const gatePeople = new Set();
  const playerName = state.player?.name || '';
  for (const {person} of gateNoteExchanges) {
    if (person && person !== playerName && validPartyName(person)) gatePeople.add(person);
  }
  return {gateNoteExchanges, gatePeople};
}

// ------------------------------------------------------------------ 요약 요청 조립

function extractSpanTranscript(state, {fromTurn, toTurn}) {
  const playerName = state.player?.name || '';
  const log = state.log || [];
  let endIdx = log.length;
  for (let i = 0; i < log.length; i++) {
    if (log[i].turn > toTurn) { endIdx = i; break; }
  }
  const witnessMap = turnWitnessesByTurn(state, endIdx, {isTrackedVisitor: rosterPersonCheck(state)});
  const turns = new Map();
  const placesOrdered = [];
  const seenPlaces = new Set();
  const personCounts = new Map();
  const porchConversations=new Map(porchMemoryEvents(state,{beforeTurn:toTurn+1})
    .filter(event=>event.kind==='tea-conversation').map(event=>[event.turn,event.person]));

  for (let i = 0; i < endIdx; i++) {
    const entry = log[i];
    if (entry.turn < fromTurn || isPrivateLogEntry(entry)) continue;

    let group = turns.get(entry.turn);
    if (!group) {
      const placeName = placeById[entry.place]?.name || entry.place;
      if (placeName && !seenPlaces.has(placeName)) {
        seenPlaces.add(placeName);
        placesOrdered.push(placeName);
      }
      group = {
        turn: entry.turn,
        place: placeName,
        present: new Set((witnessMap.get(entry.turn) || []).filter(name => name !== playerName && validPartyName(name))),
        player: '',
        narrative: [],
        events: [],
      };
      turns.set(entry.turn, group);
    }

    const markPresent = name => {
      if (typeof name !== 'string' || !name.trim() || name === playerName || !validPartyName(name)) return;
      group.present.add(name);
    };

    if (entry.role==='player' && porchConversations.has(entry.turn)) markPresent(porchConversations.get(entry.turn));
    if (Array.isArray(entry.people) && !entry.cityEvent && !entry.npcRoom) {
      for (const name of entry.people) markPresent(name);
    }

    if (entry.role === 'player') {
      if (!entry.answerDeleted || !group.player) group.player = entry.text;
    } else if (entry.role === 'gm') {
      group.narrative.push({role: 'gm', text: entry.text});
    } else if (entry.role === 'companion') {
      group.narrative.push({role: 'companion', speaker: entry.speaker || sceneSpeaker(entry, state), text: entry.text});
    } else if (entry.role === 'roll' || entry.role === 'system') {
      // 편지 · 평상 쪽지 원문은 전용 교환 목록에서 풍부하게 보내므로 중복 시스템 한 줄은 생략
      if (entry.letter || entry.gateAction) continue;
      group.events.push(entry.text);
    }
  }

  for (const group of turns.values()) {
    for (const name of group.present) {
      personCounts.set(name, (personCounts.get(name) || 0) + 1);
    }
  }

  return {
    turns: [...turns.values()].sort((a, b) => a.turn - b.turn),
    places: placesOrdered,
    personCounts,
  };
}

function packTurns(turns, narrativeCap, eventCap) {
  return turns.map(group => {
    const row = {
      turn: group.turn,
      place: group.place,
      ...(group.present.size ? {present: [...group.present]} : {}),
      ...(group.player ? {player: clip(group.player, 260)} : {}),
    };
    if (group.narrative.length) {
      const joined = group.narrative.map(line =>
        line.role === 'companion' ? `${line.speaker}: "${line.text}"` : line.text
      ).join(' / ');
      row.scene = clip(joined, narrativeCap);
    }
    if (group.events.length) {
      row.events = group.events.slice(0, 4).map(text => clip(text, eventCap));
    }
    return row;
  });
}

export function buildChapterSummaryRequest(state, span) {
  if (!state || !span || !Number.isSafeInteger(span.fromTurn) || !Number.isSafeInteger(span.toTurn) || span.toTurn < span.fromTurn) {
    throw new Error('요약할 장 구간을 확인할 수 없어.');
  }
  const chronicle = state.field?.chronicle;
  const priorChapters = (chronicle?.chapters || []).filter(ch => ch.toTurn < span.fromTurn);
  const alreadySummarizedMailIds = new Set(priorChapters.flatMap(ch => ch.mailIds || []));
  const alreadySummarizedGateIds = new Set(priorChapters.flatMap(ch => ch.gateLogIds || []));

  const {turns, places, personCounts} = extractSpanTranscript(state, span);
  const {letterExchanges, mailIds, mailPeople} = collectChapterLetters(state, span, alreadySummarizedMailIds);
  const {gateNoteExchanges, gatePeople} = collectChapterGateNotes(state, span, alreadySummarizedGateIds);

  // 편지·평상 쪽지를 주고받은 인물도 기억 쪽지 갱신 대상(eligibleCharacters)에 반드시 포함!
  for (const name of mailPeople) {
    personCounts.set(name, (personCounts.get(name) || 0) + 3);
  }
  for (const name of gatePeople) {
    personCounts.set(name, (personCounts.get(name) || 0) + 3);
  }

  // 이 구간에 등장했거나 서신·쪽지를 나눈 연인 이상(연인·약혼자·부부) 인물은 최우선 보존 대상으로 올린다.
  const romanticMap = activeRomanticPartners(state);
  for (const name of personCounts.keys()) {
    if (romanticMap.has(name)) {
      personCounts.set(name, (personCounts.get(name) || 0) + 100);
    }
  }

  const eligibleCharacters = [...personCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'))
    .slice(0, MAX_ELIGIBLE_CHARACTERS)
    .map(([name]) => name);

  const romanticCharacters = eligibleCharacters.filter(name => romanticMap.has(name));
  const extendedMemory = romanticCharacters.length > 0;

  const existingByPerson = rebuildCharacterNotes(priorChapters);
  const existingCharacterNotes = {};
  for (const name of eligibleCharacters) {
    if (existingByPerson[name]?.lines?.length) {
      const cap = romanticMap.has(name) ? MAX_ROMANTIC_CHARACTER_NOTES : 3;
      existingCharacterNotes[name] = existingByPerson[name].lines.slice(0, cap);
    }
  }

  const romanticAnchors = {};
  for (const name of romanticCharacters) {
    const dossier = buildRomanticMemoryDossier(state, name, {beforeTurn: span.toTurn + 1, maxArchiveLines: 3});
    if (!dossier) continue;
    romanticAnchors[name] = {
      stage: dossier.stage,
      ringStatus: dossier.ringStatus,
      ...(dossier.vowsAndMilestones?.length ? {vows: dossier.vowsAndMilestones.slice(-6)} : {}),
      ...(dossier.giftsExchanged?.length ? {gifts: dossier.giftsExchanged.slice(-10)} : {}),
      ...(dossier.placesTraveledTogether?.citiesAndVillages?.length
        ? {places: dossier.placesTraveledTogether.citiesAndVillages.slice(-10)}
        : {}),
    };
  }

  const previousChapters = priorChapters.slice(extendedMemory ? -3 : -2).map(ch => ({
    chapter: ch.index,
    turns: `${ch.fromTurn}~${ch.toTurn}턴`,
    title: ch.title,
    summary: ch.lines,
  }));

  const buildPayload = (narrativeCap, eventCap, letterCap) => ({
    chapterIndex: priorChapters.length + 1,
    span: {fromTurn: span.fromTurn, toTurn: span.toTurn, trigger: span.trigger},
    protagonist: {
      name: state.player?.name || '등반자',
      ...(state.player?.origin ? {origin: clip(state.player.origin, 140)} : {}),
    },
    ...(previousChapters.length ? {previousChapters} : {}),
    eligibleCharacters,
    ...(romanticCharacters.length ? {romanticCharacters} : {}),
    ...(Object.keys(romanticAnchors).length ? {romanticAnchors} : {}),
    ...(Object.keys(existingCharacterNotes).length ? {existingCharacterNotes} : {}),
    ...(letterExchanges.length ? {
      letterExchanges: letterExchanges.map(item => ({
        ...item,
        content: clip(item.content, letterCap),
      })),
    } : {}),
    ...(gateNoteExchanges.length ? {
      gateNoteExchanges: gateNoteExchanges.map(item => ({
        ...item,
        ...(item.noteText ? {noteText: clip(item.noteText, Math.min(240, letterCap))} : {}),
        ...(item.reply ? {reply: clip(item.reply, Math.min(200, letterCap))} : {}),
        ...(item.conversation ? {conversation: clip(item.conversation, narrativeCap)} : {}),
        ...(item.summary ? {summary: clip(item.summary, Math.min(200, letterCap))} : {}),
      })),
    } : {}),
    turns: packTurns(turns, narrativeCap, eventCap),
  });

  const system = SUMMARY_SYSTEM_PROMPT;
  const targetBudget = extendedMemory ? SUMMARY_ROMANTIC_TOTAL_BUDGET : SUMMARY_TOTAL_BUDGET;
  const hardCap = extendedMemory ? 37_500 : 31_500;
  let prompt = '';
  for (const [narrativeCap, eventCap, letterCap] of [
    ...(extendedMemory ? [[800, 180, 400]] : []),
    [700, 160, 360],
    [520, 140, 300],
    [360, 120, 240],
    [240, 100, 180],
    [150, 80, 140],
  ]) {
    prompt = JSON.stringify(buildPayload(narrativeCap, eventCap, letterCap));
    if (system.length + prompt.length <= targetBudget) break;
  }

  if (system.length + prompt.length > hardCap) {
    // 극단적으로 긴 구간이라도 안전 상한 안으로 줄인다
    const minimal = buildPayload(90, 60, 100);
    while (minimal.turns.length > 4 && system.length + JSON.stringify(minimal).length > hardCap) {
      minimal.turns.shift();
    }
    while (minimal.gateNoteExchanges?.length > 1 && system.length + JSON.stringify(minimal).length > hardCap) {
      minimal.gateNoteExchanges.shift();
    }
    prompt = JSON.stringify(minimal);
  }

  return {
    system,
    prompt,
    span,
    places: places.length ? places : [placeById[state.place]?.name || state.place],
    eligibleCharacters,
    romanticCharacters,
    extendedMemory,
    mailIds,
    mailRevision: mailRevision(state, mailIds),
    gateLogIds: (JSON.parse(prompt).gateNoteExchanges || []).filter(event=>eligibleCharacters.includes(event.person)).map(event=>event.id),
    letterCount: letterExchanges.length,
  };
}

// ------------------------------------------------------------------ 저장 커밋

export function commitChapterSummary(state, span, validated, {provider = '', model = '', places = [], mailIds = [], mailRevision: expectedRevision, gateLogIds = [], source = 'model'} = {}) {
  if (expectedRevision !== undefined && expectedRevision !== mailRevision(state, mailIds)) {
    throw new Error('요약하는 동안 편지가 바뀌었어. 새 내용으로 다시 요약해 줘.');
  }
  const chronicle = chronicleState(state);
  const existingLast = chronicle.chapters.at(-1)?.toTurn ?? 0;
  if (span.toTurn <= existingLast) {
    return chronicle.chapters.at(-1);
  }

  const index = chronicle.chapters.length + 1;
  const chapter = {
    id: `ch-${span.fromTurn}-${span.toTurn}`,
    index,
    fromTurn: span.fromTurn,
    toTurn: span.toTurn,
    trigger: span.trigger || 'interval',
    title: validated.title,
    places: places.length ? places.slice(0, 16) : [placeById[state.place]?.name || state.place],
    lines: validated.lines.slice(0, 8),
    characterNotes: validated.characterNotes || {},
    ...(mailIds.length ? {mailIds: mailIds.slice(0, 64)} : {}),
    ...(gateLogIds.length ? {gateLogIds: gateLogIds.slice(0, 64)} : {}),
    createdAt: new Date().toISOString(),
    source,
    ...(provider ? {provider} : {}),
    ...(model ? {model} : {}),
  };

  chronicle.chapters.push(chapter);
  if (chronicle.chapters.length > MAX_CHAPTERS) {
    chronicle.chapters = chronicle.chapters.slice(-MAX_CHAPTERS);
  }
  chronicle.characterNotes = rebuildCharacterNotes(chronicle.chapters);
  return chapter;
}

// ------------------------------------------------------------------ 매 턴 장면 프롬프트 주입

function queryKeywords(text) {
  return [...new Set(
    String(text ?? '')
      .normalize('NFKC')
      .toLowerCase()
      .match(/[가-힣a-z0-9]{2,}/gu) || []
  )].slice(0, 12);
}

export function storyChaptersForPrompt(state, {beforeTurn = Infinity, query = '', romanticNames = [], separateRecalled = false} = {}) {
  const chapters = (state?.field?.chronicle?.chapters || []).filter(ch => ch && ch.toTurn < beforeTurn);
  if (!chapters.length) {
    return separateRecalled
      ? {storyChapters: [], recalledChapters: [], earlierChapterIndex: []}
      : {storyChapters: [], earlierChapterIndex: []};
  }

  const hasRomantic = Array.isArray(romanticNames) && romanticNames.length > 0;
  const recentCap = hasRomantic ? MAX_ROMANTIC_PROMPT_CHAPTERS : MAX_PROMPT_CHAPTERS;
  const indexCap = hasRomantic ? MAX_ROMANTIC_EARLIER_CHAPTER_INDEX : MAX_EARLIER_CHAPTER_INDEX;
  const recallCap = hasRomantic ? MAX_ROMANTIC_RECALLED_CHAPTERS : 1;

  const recent = chapters.slice(-recentCap);
  const older = chapters.slice(0, -recentCap);
  const selected = [];
  const recalledSet = new Set();

  if (older.length) {
    const rawTerms = query ? queryKeywords(query) : [];
    let terms = rawTerms;
    if (separateRecalled && rawTerms.length) {
      const ignoreNames = new Set();
      if (state?.player?.name) ignoreNames.add(state.player.name.normalize('NFKC').toLowerCase());
      for (const name of romanticNames || []) {
        if (typeof name !== 'string' || !name) continue;
        ignoreNames.add(name.normalize('NFKC').toLowerCase());
        if (name.length === 3 && /^[가-힣]{3}$/u.test(name)) ignoreNames.add(name.slice(1).normalize('NFKC').toLowerCase());
      }
      terms = rawTerms.filter(term => !ignoreNames.has(term));
    }
    if (terms.length) {
      const scored = [];
      for (const ch of older) {
        const partnerNotes = hasRomantic
          ? romanticNames.flatMap(name => ch.characterNotes?.[name] || []).join(' ')
          : '';
        const hay = `${ch.title} ${ch.places.join(' ')} ${ch.lines.join(' ')} ${partnerNotes}`.normalize('NFKC').toLowerCase();
        const hits = terms.filter(term => hay.includes(term)).length;
        if (hits > 0) {
          const partnerBoost = hasRomantic && romanticNames.some(name => ch.characterNotes?.[name]?.length) ? 0.5 : 0;
          scored.push({ch, score: hits + partnerBoost});
        }
      }
      scored.sort((a, b) => b.score - a.score || a.ch.index - b.ch.index);
      for (const item of scored.slice(0, recallCap)) {
        recalledSet.add(item.ch);
      }
    }
    // separateRecalled 모드(장면 프롬프트)에서는 키워드 일치 없이 임의 옛 장을 매 턴 강제 주입하지 않는다.
    if (!separateRecalled && hasRomantic && recalledSet.size < recallCap) {
      const sharedOlder = older.filter(ch =>
        !recalledSet.has(ch) && romanticNames.some(name => Array.isArray(ch.characterNotes?.[name]) && ch.characterNotes[name].length > 0)
      );
      if (sharedOlder.length) {
        recalledSet.add(sharedOlder[0]);
        if (recalledSet.size < recallCap && sharedOlder.length >= 2) {
          recalledSet.add(sharedOlder[Math.floor(sharedOlder.length / 2)]);
        }
      }
    }
  }

  const formatChapter = (ch, extra = {}) => ({
    chapter: ch.index,
    turns: `${ch.fromTurn}~${ch.toTurn}턴`,
    title: ch.title,
    places: ch.places,
    summary: ch.lines,
    ...extra,
  });

  const formatIndex = ch => (hasRomantic && ch.places?.length
    ? `제${ch.index}장(${ch.fromTurn}~${ch.toTurn}턴 · ${ch.places.slice(0, 3).join('→')}) ${ch.title}`
    : `제${ch.index}장(${ch.fromTurn}~${ch.toTurn}턴) ${ch.title}`);

  const recalledOrdered = older.filter(ch => recalledSet.has(ch));

  if (separateRecalled) {
    // 프롬프트 앞부분(storyChapters · earlierChapterIndex)은 매 턴 쿼리에 무관하게 바이트 단위로 고정하고,
    // 키워드로 호출된 옛 장(recalledChapters)만 뒷부분 volatile tail에 실어 캐시 적중률을 100% 보존한다.
    return {
      storyChapters: recent.map(ch => formatChapter(ch)),
      recalledChapters: recalledOrdered.map(ch => formatChapter(ch, {recalled: true})),
      earlierChapterIndex: older.slice(-indexCap).map(formatIndex),
    };
  }

  for (const ch of recalledOrdered) selected.push(formatChapter(ch, {recalled: true}));
  for (const ch of recent) selected.push(formatChapter(ch));

  const remainingOlder = older.filter(ch => !recalledSet.has(ch));
  const earlierChapterIndex = remainingOlder
    .slice(-indexCap)
    .map(formatIndex);

  return {storyChapters: selected, earlierChapterIndex};
}

export function characterMemoriesForPrompt(state, presentNames = [], options = {}) {
  if (!Array.isArray(presentNames) || !presentNames.length) return [];
  const {beforeTurn = Infinity, includeAdoptedPets = true, sameTurnCommand = null} = options;
  const diary = recallDiary(state, presentNames, options);
  const chapters = state?.field?.chronicle?.chapters;
  const active = Array.isArray(chapters) && chapters.length
    ? (Number.isFinite(beforeTurn)
      ? rebuildCharacterNotes(chapters, {beforeTurn})
      : (state.field.chronicle.characterNotes || rebuildCharacterNotes(chapters)))
    : {};
  const seen = new Set();
  const memories = [];
  for (const name of presentNames) {
    if (typeof name !== 'string' || !name || seen.has(name)) continue;
    seen.add(name);
    const entry = active[name];
    const lineCap = isRomanticPartner(state, name, {sameTurnCommand}) ? MAX_ROMANTIC_CHARACTER_NOTES : 3;
    const chapterLines = entry?.lines?.length ? entry.lines.slice(0, lineCap) : [];
    const petLines = includeAdoptedPets ? adoptedPetMemoryLinesForPerson(state, name, {limit: 2}) : [];
    const notes = [...chapterLines, ...petLines];
    if (diary?.person === name) notes.unshift(diary.line);
    if (notes.length) {
      memories.push({person: name, notes});
      if (memories.length >= MAX_PRESENT_MEMORY_CHARACTERS) break;
    }
  }
  return memories;
}

export function characterMemoryLinesForPerson(state, personName, options = {}) {
  if (!personName) return [];
  const list = characterMemoriesForPrompt(state, [personName], options);
  return list[0]?.notes || [];
}
