import {validateRecord,restoreRecord} from './engine.js';
import {recoverGuildRescueProgress} from './guild-rescue-progress.js';
import {pruneChronicleAfterTurn} from './chapter-memory.js';
import {syncWorldFootprint, worldScopeOf} from './account-world.js';

const DOMAIN_FIELDS = [
  'player', 'home', 'career', 'place', 'clock', 'encounter', 'companion',
  'partyMembers', 'scenePeople', 'collaborators', 'removedPeople', 'visited', 'discovered',
  'items', 'completed', 'practice', 'field', 'tower', 'affinityCheckpoint',
];
const ALLOWED_ROOTS = new Set(DOMAIN_FIELDS);

// 등반자 이미지(두상·반신)는 턴 기록에 넣지 않는다. 용량이 크고, 되감아도 사용자가 올린 그림은 그대로 둔다.
const PORTRAIT_KEYS = ['avatar', 'bodyAvatar'];
const withoutPortraits = player => {
  const rest = {...player};
  for (const key of PORTRAIT_KEYS) delete rest[key];
  return rest;
};
// 편지 원고(field.mail.bodies)는 턴 되돌리기에서 제외해 같은 봉투를 다시 뜯어도 재과금하지 않는다(11.1절).
// 장 요약·인물 기억 쪽지(field.chronicle)는 되감기 시 해당 턴 이후 장만 잘라내고 이전 장은 그대로 유지한다.
const withoutNonRewindField = field => {
  if (!field || typeof field !== 'object') return field;
  let next = field;
  if (field.mail && typeof field.mail === 'object' && Object.hasOwn(field.mail, 'bodies')) {
    const mail = {...field.mail};
    delete mail.bodies;
    next = {...next, mail};
  }
  if (Object.hasOwn(field, 'chronicle')) {
    next = next === field ? {...field} : next;
    delete next.chronicle;
  }
  if (Object.hasOwn(field, 'worldFootprint')) {
    next = next === field ? {...field} : next;
    delete next.worldFootprint;
  }
  return next;
};

const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function captureTurnDomain(state) {
  const out = {};
  for (const key of DOMAIN_FIELDS) {
    if ((key === 'affinityCheckpoint' || key === 'removedPeople') && state[key] === undefined) continue;
    if (key === 'player' && state.player) {
      out.player = structuredClone(withoutPortraits(state.player));
    } else if (key === 'field' && state.field) {
      out.field = structuredClone(withoutNonRewindField(state.field));
    } else {
      out[key] = structuredClone(state[key]);
    }
  }
  return out;
}

function reverseChanges(before, after, path, result) {
  if (before === after) return;
  if (isPlain(before) && isPlain(after)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      reverseChanges(before[key], after[key], [...path, key], result);
    }
  } else if (path.length && Array.isArray(before) && Array.isArray(after) && after.length >= before.length) {
    // 배열은 바뀐 칸만 적는다. 한 칸이 바뀌거나 뒤에 덧붙을 때마다 배열 전체를 적으면
    // 의뢰 목록·성장 기록처럼 큰 배열이 턴마다 통째로 쌓여 저장이 수십 MB로 불어났다.
    // 덧붙은 칸은 길이만 되돌린다(length를 줄이면 뒤 칸이 잘린다).
    for (let i = 0; i < before.length; i++) reverseChanges(before[i], after[i], [...path, String(i)], result);
    if (after.length > before.length) result.push([[...path, 'length'], before.length]);
  } else if (!sameValue(before, after)) {
    result.push(before === undefined ? [path] : [path, structuredClone(before)]);
  }
}

function sameValue(before, after) {
  if (before === after) return true;
  if (Array.isArray(before) && Array.isArray(after)) {
    return before.length === after.length && before.every((value,index) => sameValue(value,after[index]));
  }
  if (isPlain(before) && isPlain(after)) {
    const keys = Object.keys(before);
    return keys.length === Object.keys(after).length && keys.every(key => Object.hasOwn(after,key) && sameValue(before[key],after[key]));
  }
  return false;
}

// Compare committed and candidate states directly. Only changed values need
// cloning, and the same delta is reused by checkpoint merging.
export function turnDomainChanges(before, after) {
  const delta = [];
  for (const key of DOMAIN_FIELDS) {
    const value = state => {
      if (key === 'player' && state.player) return withoutPortraits(state.player);
      if (key === 'field' && state.field) return withoutNonRewindField(state.field);
      return state[key];
    };
    reverseChanges(value(before),value(after),[key],delta);
  }
  return delta;
}

function sameOrAncestorPath(ancestor, candidate) {
  if (ancestor.length > candidate.length) return false;
  for (let i = 0; i < ancestor.length; i++) {
    if (ancestor[i] !== candidate[i]) return false;
  }
  return true;
}

function validUndoPath(path) {
  return Array.isArray(path) && path.length > 0 && ALLOWED_ROOTS.has(path[0])
    && path.every(key => typeof key === 'string' && !['__proto__', 'constructor', 'prototype'].includes(key));
}

function applyUndoEntries(state, undo) {
  const saved = Object.fromEntries(PORTRAIT_KEYS.map(key => [key, state.player?.[key]]));
  const savedMailBodies = state.field?.mail?.bodies ? structuredClone(state.field.mail.bodies) : null;
  const savedChronicle = state.field?.chronicle ? structuredClone(state.field.chronicle) : null;
  const savedWorldFootprint = state.field?.worldFootprint ? structuredClone(state.field.worldFootprint) : null;
  for (const [path, value] of undo) {
    if (!validUndoPath(path)) continue;
    if (path.length === 1) {
      const root = path[0];
      if (value === undefined) delete state[root];
      else state[root] = structuredClone(value);
      continue;
    }
    let target = state;
    let ok = true;
    for (const key of path.slice(0, -1)) {
      if (!Object.hasOwn(target, key) || !(isPlain(target[key]) || Array.isArray(target[key]))) {
        ok = false;
        break;
      }
      target = target[key];
    }
    if (!ok) continue;
    // 배열 칸은 지우지 않는다(구멍이 생긴다). 길이는 0 이상의 정수만 받는다.
    if (Array.isArray(target)) {
      const key = path.at(-1);
      if (key === 'length') { if (Number.isSafeInteger(value) && value >= 0 && value <= target.length) target.length = value; continue; }
      if (value === undefined || !/^(?:0|[1-9]\d*)$/.test(key) || Number(key) >= target.length) continue;
    }
    if (value === undefined) delete target[path.at(-1)];
    else target[path.at(-1)] = structuredClone(value);
  }
  for (const key of PORTRAIT_KEYS) {
    if (state.player && saved[key] !== undefined && !Object.hasOwn(state.player, key)) state.player[key] = saved[key];
  }
  if (savedMailBodies && state.field?.mail && typeof state.field.mail === 'object') {
    state.field.mail.bodies = {...(state.field.mail.bodies || {}), ...savedMailBodies};
  }
  if (savedChronicle && state.field && typeof state.field === 'object') {
    state.field.chronicle = savedChronicle;
  }
  if (savedWorldFootprint && state.field && typeof state.field === 'object') {
    state.field.worldFootprint = savedWorldFootprint;
  }
}

// 예전 방식(배열 통째 저장)으로 쌓인 기록을 한 번 다시 적는다. 최신 턴부터 거꾸로 되감으며
// 각 턴의 '이전 상태'를 구하고, 지금 방식(바뀐 칸만)으로 차이를 다시 뽑는다. 되감기 결과는 같다.
const BULKY_UNDO = 20000;
export function compactTurnCheckpoints(state) {
  const list = state?.turnCheckpoints;
  if (!Array.isArray(list) || !list.length || state.pendingReply) return false;
  const start = exactRewindStart(state);
  // 이미 새 방식으로 적힌 기록(v 2)은 다시 보지 않는다. 되감을 수 없는 끊긴 옛 구간도 그대로 둔다.
  const bulky = cp => cp?.turn >= start && cp.v !== 2 && Array.isArray(cp.undo)
    && cp.undo.some(entry => entry.length === 2 && Array.isArray(entry[1]) && JSON.stringify(entry[1]).length > BULKY_UNDO);
  if (!list.some(bulky)) return false;
  let after = captureTurnDomain(state);
  const rewritten = new Map();
  for (let i = list.length - 1; i >= 0 && list[i].turn >= start; i--) {
    const cp = list[i];
    const before = structuredClone(after);
    applyUndoEntries(before, cp.undo);
    if (before.player) for (const key of PORTRAIT_KEYS) delete before.player[key];
    if (before.field?.mail) delete before.field.mail.bodies;
    if (before.field) {
      delete before.field.chronicle;
      delete before.field.worldFootprint;
    }
    const undo = [];
    reverseChanges(before, after, [], undo);
    rewritten.set(cp.turn, {...cp, undo, v: 2});
    after = before;
  }
  state.turnCheckpoints = list.map(cp => rewritten.get(cp.turn) || cp);
  return true;
}

export function recordTurnCheckpoint(state, beforeDomain, turn = state.turn) {
  if (!beforeDomain || !Number.isSafeInteger(turn) || turn < 1) return;
  const undo = [];
  reverseChanges(beforeDomain, captureTurnDomain(state), [], undo);
  const existing = Array.isArray(state.turnCheckpoints)
    ? state.turnCheckpoints.filter(cp => cp && Number.isSafeInteger(cp.turn) && cp.turn >= 1 && cp.turn < turn)
    : [];
  existing.push({turn, undo, v: 2});
  state.turnCheckpoints = existing;
}

// Keep the latest turn's checkpoint exact even when zero-turn menu actions
// (shopping, equipping, stat investment, party invites, clock edits) happen
// after the turn was committed.
export function mergeTurnCheckpoint(state, beforeDomain, delta = turnDomainChanges(beforeDomain || {},state)) {
  if (!beforeDomain || !state || state.pendingReply || !Number.isSafeInteger(state.turn) || state.turn < 1) return;
  const list = state.turnCheckpoints;
  if (!Array.isArray(list) || !list.length) return;
  const latest = list.at(-1);
  if (!latest || latest.turn !== state.turn || !Array.isArray(latest.undo)) return;
  if (!delta.length) return;
  const kept = delta.filter(([path]) => !latest.undo.some(([existingPath]) => sameOrAncestorPath(existingPath, path)));
  if (kept.length) list[list.length - 1] = {...latest, undo: [...kept, ...latest.undo]};
}

export function exactRewindStart(state) {
  let cursor = state?.turn;
  const list = state?.turnCheckpoints || [];
  for (let i = list.length - 1; i >= 0 && list[i].turn === cursor; i--) cursor--;
  return cursor + 1;
}

export function validTurnCheckpoints(state) {
  const list = state?.turnCheckpoints;
  if (list === undefined) return true;
  if (!Array.isArray(list)) return false;
  let prev = 0;
  for (const cp of list) {
    if (!isPlain(cp) || !Number.isSafeInteger(cp.turn) || cp.turn <= prev || cp.turn > state.turn) return false;
    if (!Array.isArray(cp.undo) || !cp.undo.every(entry => Array.isArray(entry) && (entry.length === 1 || entry.length === 2) && validUndoPath(entry[0]))) {
      return false;
    }
    prev = cp.turn;
  }
  return true;
}

function firstIndexForTurn(log, turn) {
  let low = 0, high = log.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (log[mid].turn < turn) low = mid + 1;
    else high = mid;
  }
  return low < log.length && log[low].turn === turn ? low : -1;
}

export function turnRewindTarget(state, turn) {
  if (!state || state.pendingReply || !Array.isArray(state.log) || !Number.isSafeInteger(turn) || turn < 1 || turn > state.turn) {
    return null;
  }
  if (turn < exactRewindStart(state)) return null;
  const firstIndex = firstIndexForTurn(state.log, turn);
  if (firstIndex < 0) return null;
  let anchor = state.log[firstIndex];
  for (let i = firstIndex; i < state.log.length && state.log[i].turn === turn; i++) {
    if (state.log[i].role === 'player') {
      anchor = state.log[i];
      break;
    }
  }
  if (!anchor?.id) return null;
  const payload = JSON.stringify([state.id, state.turn, state.log.length, turn, anchor.id, anchor.text]);
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash = Math.imul(hash ^ payload.charCodeAt(i), 16777619);
  }
  return {
    turn,
    toTurn: turn - 1,
    fromTurn: state.turn,
    removedTurns: state.turn - turn + 1,
    firstIndex,
    id: anchor.id,
    token: (hash >>> 0).toString(36),
  };
}

export function rewindToBeforeTurn(state, target) {
  if (target?.turn < exactRewindStart(state)) {
    throw Error('이 구간에는 정확한 상태 복원 기록이 없어 되돌릴 수 없어. 이전 JSON 백업을 새 슬롯으로 가져와 줘.');
  }
  const current = turnRewindTarget(state, target?.turn);
  if (!current || current.id !== target.id || current.token !== target.token) {
    throw Error('지울 턴 기록이 바뀌었어. 현재 화면에서 다시 선택해 줘.');
  }
  const {turn: targetTurn, toTurn, fromTurn, removedTurns, firstIndex} = current;
  const removedLog = state.log.slice(firstIndex);
  state.log = state.log.slice(0, firstIndex);

  // Apply per-turn checkpoints from latest turn backward as far as contiguous coverage exists.
  const checkpoints = Array.isArray(state.turnCheckpoints) ? state.turnCheckpoints : [];
  const cpByTurn = new Map(checkpoints.map(cp => [cp.turn, cp]));
  let cursor = fromTurn;
  while (cursor >= targetTurn && cpByTurn.has(cursor)) {
    applyUndoEntries(state, cpByTurn.get(cursor).undo);
    cursor--;
  }
  const exact = cursor < targetTurn;

  state.turn = toTurn;
  pruneChronicleAfterTurn(state, toTurn);
  delete state.completedScene;
  delete state.pendingReply;
  if (Array.isArray(state.turnCheckpoints)) {
    const kept = state.turnCheckpoints.filter(cp => cp.turn < targetTurn);
    if (kept.length) state.turnCheckpoints = kept;
    else delete state.turnCheckpoints;
  }
  if (state.ui) {
    state.ui.target = state.ui.explorePick = state.ui.mapPick = state.place;
    state.ui.scrollTop = 0;
  }

  if (!state.tower?.routeBook || !state.field?.scheduleBook || !state.tower?.combatRules || !state.career?.relationshipTrust) restoreRecord(state);
  recoverGuildRescueProgress(state);
  if (worldScopeOf(state) || state.field?.worldFootprint !== undefined) {
    syncWorldFootprint(state);
  }
  validateRecord(state);

  return {
    changedLogIndex: firstIndex,
    targetTurn,
    fromTurn,
    toTurn,
    removedTurns,
    removedEntries: removedLog.length,
    exact,
  };
}

export function captureRewindUndoSnapshot(state, firstIndex) {
  return {
    slotId: state.id,
    changedLogIndex: firstIndex,
    fromTurn: state.turn,
    state: structuredClone(state),
  };
}

export function applyRewindUndoSnapshot(next, snapshot) {
  if (!snapshot?.state || snapshot.state.id !== next.id) {
    throw Error('되돌릴 기록이 현재 모험과 맞지 않아.');
  }
  const revision = next.revision;
  const updatedAt = next.updatedAt;
  const restored = structuredClone(snapshot.state);
  for (const key of Object.keys(next)) {
    if (!Object.hasOwn(restored, key)) delete next[key];
  }
  Object.assign(next, restored);
  next.revision = revision;
  next.updatedAt = updatedAt;
  if (worldScopeOf(next) || next.field?.worldFootprint !== undefined) {
    syncWorldFootprint(next);
  }
  validateRecord(next);
  return {changedLogIndex: snapshot.changedLogIndex};
}
