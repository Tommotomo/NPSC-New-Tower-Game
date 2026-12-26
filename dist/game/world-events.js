// 종루 소식 · 세계 사건 의뢰 (WORLD-EVENTS-PLAN.md, EXPLORE-NEWS-PLAN.md 4절).
// 사건은 슬롯 ID와 게임 날짜에서 결정적으로 생성한다. 저장에는 기준일, 설정 구간,
// 등반자의 선택(수락·관심·숨김·종소리 확인)만 남긴다. 단계 · 근거 · 소문 · 결말은 일지의 영수증에서 다시 읽는다.
//
// 「살아 있는 종루」
// - 성격: 구난 · 재난은 급함, 정치 · 경제 · 축제는 보통, 역사 · 풍문은 느긋함. 급함 · 보통은 마지막 날 정해진 시각이 절정이다.
// - 근거: 사건 장소를 둘러보며 측정 · 증언 · 기록을 모은다(stroll.js가 기척으로 보인다). 근거마다 25 XP.
// - 결말: 근거가 결말 선택지를 연다. 근거 없이 고를 수 있는 결말이 늘 하나 있다. 셋을 다 모으면 숨은 결말이 열린다.
// - 늦으면: 벌칙 없이 「자력 결말 + 해 둔 몫」. 결말 XP는 절반.
// - 여파: 결말이 난 뒤 7일 동안 그곳 둘러보기에 여파 기척이 나온다. 수락하지 않은 사건도 남긴다.
import {adventureDay, advanceWorldClock, worldTime} from './world-clock.js';
import {placeById} from './data.js';
import {sharedTownChronicleLines} from './account-world.js';
import {isHomeCity} from './home-city.js';
import {formatMoney} from './currency.js';
import {effectiveStat} from './stat-growth.js';
import {STAT_FIELDS} from './stat-fields.js';
import {combatEngaged} from './combat-rules.js';
import {travellingParty} from './party.js';
import {townStanding} from './town-standing.js';
import {WORLD_EVENT_ARCHETYPES, WORLD_EVENT_CATEGORIES, WORLD_EVENT_RULES, WORLD_EVENT_SEASONALS} from './world-event-data.js';
import {WORLD_EVENT_DEPTH} from './world-event-depth.js';
import {worldEventRpHook} from './world-event-rp.js';
import {affiliationWorldEventStartBonus} from './affiliations.js';

export const WORLD_EVENT_PREFIX = 'wev.';
export const MAX_ACCEPTED_WORLD_EVENTS = WORLD_EVENT_RULES.maxAccepted;
export const WORLD_EVENT_CADENCES = Object.freeze([0, 5, 3, 2]);
export const DEFAULT_WORLD_EVENT_CADENCE = 3;
export const WORLD_EVENT_ACTIONS = Object.freeze(['wev-accept', 'wev-abandon', 'wev-watch', 'wev-hide', 'wev-unhide', 'wev-setting', 'wev-step', 'wev-late', 'wev-heard']);
export const WORLD_EVENT_STAGE_XP = WORLD_EVENT_RULES.stageXp;
export const WORLD_EVENT_RESOLVE_XP = WORLD_EVENT_RULES.resolveXp;
export {WORLD_EVENT_EVIDENCE_XP, WORLD_EVENT_LATE_XP, WORLD_EVENT_NOMINATED_XP, worldEventXp} from './world-event-xp.js';
import {WORLD_EVENT_EVIDENCE_XP, WORLD_EVENT_LATE_XP, WORLD_EVENT_NOMINATED_XP} from './world-event-xp.js';
export const SETTLE_MINUTES = 30;
export const CLIMAX_MINUTES = 180;
export const AFTERMATH_DAYS = 7;
export const RUMORS_TO_FORESEE = 2;
export const EVIDENCE_KINDS = Object.freeze(['measure', 'testimony', 'record']);
export const EVIDENCE_LABEL = Object.freeze({measure:'측정', testimony:'증언', record:'기록'});
export const TEMPERS = Object.freeze({
  urgent:Object.freeze({label:'급함', note:'수락한 뒤에도 시계가 흐른다. 절정은 한 번뿐이다.'}),
  normal:Object.freeze({label:'보통', note:'수락한 뒤에도 시계가 흐른다. 절정을 놓치면 다음 날 같은 시각에 한 번 더.'}),
  slow:Object.freeze({label:'느긋함', note:'수락하면 시계가 멈춘다. 근거가 모이면 언제든 결말을 고른다.'}),
});
const TEMPER_OF = {relief:'urgent', politics:'normal', economy:'normal', festival:'normal', history:'slow', omen:'slow'};
// 역할의 판정 능력치가 잘 모으는 근거 종류를 정한다.
const ROLE_KIND = {STR:'measure', DEX:'measure', VIT:'measure', WIS:'testimony', LUK:'testimony', INT:'record'};
const WAY_LABEL = {hand:'손을 보탠다', eye:'지켜본다', talk:'말을 건다', give:'내민다'};

const MAX_EPOCHS = 64;
const MAX_WATCHING = 24;
const MAX_HIDDEN = 120;
const MAX_HEARD = 60;
const MAX_ACCEPTED_RECORDS = 12;
const CHRONICLE_LIMIT = 200;
const RETAIN_DAYS = 30;
const CHAIN_WEIGHT = 3;
const DAY_MS = 86_400_000;
const CATEGORY_IDS = WORLD_EVENT_CATEGORIES.map(row => row.id);
const CATEGORY_LABEL = new Map(WORLD_EVENT_CATEGORIES.map(row => [row.id, row.label]));
const STAT_LABEL = new Map(STAT_FIELDS.map(field => [field.key, field.label]));
const ARCHETYPES = new Map([...WORLD_EVENT_ARCHETYPES, ...WORLD_EVENT_SEASONALS].map(row => [row.id, row]));
const SEASONAL_IDS = new Set(WORLD_EVENT_SEASONALS.map(row => row.id));
// 명시적 next가 없는 결말도 주제별 후속 사건으로 이어져 다막(多幕) 연쇄 서사를 이룬다.
const FALLBACK_CHAIN_MAP = Object.freeze({
  'bridge-pact': 'pulley-cost',
  'sluice-council': 'mosaic',
  'pulley-cost': 'spare-cart',
  'spare-cart': 'urgent-bell',
  'soup-basket': 'bread-mark',
  'mosaic': 'memorial-name',
  'survey-sheet': 'wish-claim',
  'memorial-name': 'hand-shadow',
  'urgent-bell': 'bridge-pact',
  'sunken-floor': 'sluice-council',
  'bread-mark': 'soup-basket',
  'hand-shadow': 'memorial-name',
  'wish-claim': 'survey-sheet',
  'strange-relic': 'urgent-bell',
});
const CHAIN_ACT_BONUS_COINS = 8;
const CHAIN_ACT_BONUS_XP = 35;
const ID_PATTERN = /^wev\.([1-9]\d{0,6})\.([a-z][a-z-]{1,40})$/u;

const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const today = state => adventureDay(state.clock) + 1;

// 깊이 자료를 쓰기 좋게 펼친다. 근거 길 아이디는 r1, r2, ...
const DEPTH = new Map([...ARCHETYPES.keys()].map(id => {
  const raw = WORLD_EVENT_DEPTH[id];
  if (!raw) return [id, null];
  const routes = raw.routes.map(([kind, way, see, act, done, extra = {}], index) => Object.freeze({
    id:'r' + (index + 1), kind, way, see, act, done,
    when:extra.when ? Object.freeze([...extra.when]) : null, item:extra.item || null,
  }));
  const cue = row => row ? Object.freeze({kind:row[0], best:row[1], see:row[2], act:row[3], done:row[4]}) : null;
  return [id, Object.freeze({
    hour:raw.climax[0], where:raw.climax[1], routes, free:raw.free, needs:raw.needs || {},
    hidden:raw.hidden ? Object.freeze({id:raw.hidden[0], label:raw.hidden[1], line:raw.hidden[2]}) : null,
    after:cue(raw.after), quiet:cue(raw.quiet),
  })];
}));
export const worldEventDepth = id => DEPTH.get(id) || null;

function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const str = String(part ?? '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function finalConsonant(word) {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28;
}
// 받침에 맞춰 조사를 붙인다. 한글이 아니면 둘 다 보인다.
function withRo(word) {
  const final = finalConsonant(word);
  return word + (final === null ? '(으)로' : final === 0 || final === 8 ? '로' : '으로');
}
function withSubject(word) {
  const final = finalConsonant(word);
  return word + (final === null ? '이(가)' : final === 0 ? '가' : '이');
}

export function isWorldEventId(id) {
  const match = typeof id === 'string' && ID_PATTERN.exec(id);
  return Boolean(match && ARCHETYPES.has(match[2]));
}

function parseId(id) {
  const match = ID_PATTERN.exec(id);
  return {startDay: Number(match[1]), archetype: ARCHETYPES.get(match[2])};
}

export function initialWorldEvents(state) {
  const day = today(state);
  return {
    version: 1, anchorDay: day,
    epochs: [{fromDay: day, cadence: DEFAULT_WORLD_EVENT_CADENCE, categories: [...CATEGORY_IDS]}],
    rumors: false, realtime: false, paused: false, clockFrom: day, heard: [], accepted: {}, watching: [], hidden: [],
  };
}

// 기존 세이브는 업데이트 후 처음 연 날을 기준일로 삼는다. 지난 날짜로 소급하지 않는다.
// 성격별 시계는 업데이트 뒤에 열린 사건부터 흐른다(clockFrom). 그 전에 수락한 사건은 예전처럼 기다린다.
export function restoreWorldEvents(state) {
  if (!state?.field || !state.clock || state.pendingReply) return false;
  const book = state.field.worldEvents;
  if (!book) {
    state.field.worldEvents = initialWorldEvents(state);
    return true;
  }
  if (record(book) && book.version === 1 && book.clockFrom === undefined) {
    book.clockFrom = today(state);
    return true;
  }
  return false;
}

export function validWorldEvents(book) {
  if (!record(book) || book.version !== 1 || !Number.isSafeInteger(book.anchorDay) || book.anchorDay < 1) return false;
  if (typeof book.rumors !== 'boolean' || typeof book.realtime !== 'boolean') return false;
  if (book.paused !== undefined && typeof book.paused !== 'boolean') return false;
  if (book.clockFrom !== undefined && (!Number.isSafeInteger(book.clockFrom) || book.clockFrom < 1)) return false;
  if (!Array.isArray(book.epochs) || !book.epochs.length || book.epochs.length > MAX_EPOCHS) return false;
  let previous = 0;
  for (const [index, epoch] of book.epochs.entries()) {
    if (!record(epoch) || !Number.isSafeInteger(epoch.fromDay) || !WORLD_EVENT_CADENCES.includes(epoch.cadence)) return false;
    if (index === 0 ? epoch.fromDay !== book.anchorDay : epoch.fromDay <= previous) return false;
    if (!Array.isArray(epoch.categories) || epoch.categories.length > CATEGORY_IDS.length ||
        new Set(epoch.categories).size !== epoch.categories.length || !epoch.categories.every(id => CATEGORY_IDS.includes(id))) return false;
    previous = epoch.fromDay;
  }
  if (!record(book.accepted) || Object.keys(book.accepted).length > MAX_ACCEPTED_RECORDS) return false;
  for (const [id, entry] of Object.entries(book.accepted)) {
    if (!isWorldEventId(id) || !record(entry) || !Number.isSafeInteger(entry.day) || entry.day < 1) return false;
    if (!parseId(id).archetype.roles.some(role => role.id === entry.role)) return false;
  }
  const idList = (list, max) => Array.isArray(list) && list.length <= max && new Set(list).size === list.length && list.every(isWorldEventId);
  if (book.heard !== undefined && !idList(book.heard, MAX_HEARD)) return false;
  return idList(book.watching, MAX_WATCHING) && idList(book.hidden, MAX_HIDDEN);
}

function bookOf(state) {
  return state.field?.worldEvents ?? initialWorldEvents(state);
}

function epochAt(book, day) {
  let found = null;
  for (const epoch of book.epochs) if (epoch.fromDay <= day) found = epoch;
  return found;
}

function calendarFor(state) {
  const t = worldTime(state);
  const base = Date.UTC(t.year, t.month - 1, t.dayOfMonth);
  const current = t.day;
  return day => {
    const date = new Date(base - (current - day) * DAY_MS);
    return {month: date.getUTCMonth() + 1, dayOfMonth: date.getUTCDate()};
  };
}

const evidenceCount = value => value === 2 ? 2 : 1;

// 단계 · 근거 · 소문 · 결말은 일지 영수증이 정본이다. 되돌리기·백업·세이브 이관에서 장부와 일지가 어긋나지 않는다.
export function worldEventLedger(log = []) {
  const ledger = new Map();
  const rowOf = id => {
    let row = ledger.get(id);
    if (!row) ledger.set(id, row = {stages: new Set(), choice: null, resolved: null, evidence: new Map(), rumors: 0});
    return row;
  };
  for (const line of log) {
    const entry = line?.role === 'system' && line.worldEvent;
    if (!entry || !isWorldEventId(entry.id)) continue;
    if (entry.action === 'stage') {
      const row = rowOf(entry.id);
      row.stages.add(entry.stage);
      if (EVIDENCE_KINDS.includes(entry.affiliationEvidence)) {
        row.evidence.set('affiliation', {kind: entry.affiliationEvidence, count: 1});
      }
      if (entry.option) row.choice = entry.option;
      if (entry.resolved) {
        row.resolved = {outcome: entry.outcome, role: entry.role, day: entry.day, party: entry.party || [],
          late: entry.late === true, nominated: entry.nominated === true, foresight: false};
      }
    } else if (entry.action === 'evidence' && EVIDENCE_KINDS.includes(entry.kind) && typeof entry.route === 'string' && entry.route.length <= 20) {
      rowOf(entry.id).evidence.set(entry.route, {kind: entry.kind, count: evidenceCount(entry.count)});
    } else if (entry.action === 'accept' && entry.foresight === true) {
      rowOf(entry.id).evidence.set('foresight', {kind: 'testimony', count: 1});
    } else if (entry.action === 'rumor') {
      rowOf(entry.id).rumors += evidenceCount(entry.count);
    }
  }
  for (const row of ledger.values()) if (row.resolved) row.resolved.foresight = row.evidence.has('foresight');
  return ledger;
}

export function evidenceTotals(row) {
  const totals = {measure: 0, testimony: 0, record: 0};
  for (const piece of row?.evidence?.values() || []) totals[piece.kind] += piece.count;
  return totals;
}

function makeEvent(state, archetype, startDay, duration, seasonal, follows = null, chainAct = 1) {
  const seed = hashSeed(state.id || 'slot', 'world-event', archetype.id, startDay);
  return {
    id: WORLD_EVENT_PREFIX + startDay + '.' + archetype.id,
    archetype, startDay, endDay: startDay + duration - 1, seasonal, follows, chainAct,
    place: archetype.places[seed % archetype.places.length],
  };
}

function chainTargetFor(archetype, outcome) {
  const explicit = archetype.outcomes?.[outcome]?.next;
  if (explicit && ARCHETYPES.has(explicit)) return explicit;
  const fallback = FALLBACK_CHAIN_MAP[archetype.id];
  return fallback && ARCHETYPES.has(fallback) ? fallback : null;
}

// 등반자가 관여해 맺은 결말은 다음 정기 사건으로 이어져 다막 연쇄 서사를 만든다.
function chainsFrom(ledger) {
  const chains = [];
  for (const [id, row] of ledger) {
    if (!row.resolved || row.resolved.late) continue;
    const next = chainTargetFor(parseId(id).archetype, row.resolved.outcome);
    if (next) chains.push({from: id, target: next, day: row.resolved.day});
  }
  return chains.sort((a, b) => a.day - b.day || a.from.localeCompare(b.from));
}

// 정기 사건: 설정 구간마다 cadence일 간격. 최근 3건과 같은 원형은 피하고 같은 분류는 연속 두 번까지 허용한다.
// 기간은 cadence×3−1일을 넘지 않아 동시에 열린 정기 사건이 3건을 넘지 않는다.
function regularEvents(state, book, until, ledger) {
  const events = [];
  const recent = [];
  const actById = new Map();
  const chains = chainsFrom(ledger).map(chain => ({...chain, used: false}));
  book.epochs.forEach((epoch, index) => {
    if (!epoch.cadence) return;
    const next = book.epochs[index + 1];
    const stop = Math.min(until, next ? next.fromDay - 1 : until);
    const resumed = index === 0 || !book.epochs[index - 1].cadence;
    for (let day = epoch.fromDay + (resumed ? 0 : epoch.cadence); day <= stop; day += epoch.cadence) {
      const lastTwo = recent.slice(-2).map(row => row.category);
      const sameCategory = lastTwo.length === 2 && lastTwo[0] === lastTwo[1] ? lastTwo[0] : null;
      const allowed = WORLD_EVENT_ARCHETYPES.filter(row => epoch.categories.includes(row.category) &&
        !recent.slice(-3).some(prior => prior.id === row.id));
      const pool = allowed.filter(row => row.category !== sameCategory);
      const choices = pool.length ? pool : allowed;
      if (!choices.length) continue;
      const pending = chains.filter(chain => !chain.used && chain.day < day && choices.some(row => row.id === chain.target));
      let archetype;
      let follows = null;
      if (pending.length) {
        follows = pending[0];
        archetype = ARCHETYPES.get(follows.target);
      } else {
        const weighted = [...choices, ...pending.flatMap(chain => Array(CHAIN_WEIGHT).fill(ARCHETYPES.get(chain.target)))];
        archetype = weighted[hashSeed(state.id || 'slot', 'world-event-slot', day) % weighted.length];
      }
      for (const chain of chains) if (!chain.used && chain.day < day && chain.target === archetype.id) chain.used = true;
      const chainAct = follows ? Math.min(5, (actById.get(follows.from) || 1) + 1) : 1;
      const created = makeEvent(state, archetype, day, Math.min(archetype.duration, epoch.cadence * 3 - 1), false, follows?.from || null, chainAct);
      actById.set(created.id, chainAct);
      recent.push(archetype);
      events.push(created);
    }
  });
  return events;
}

// 절기 사건: 해당 달 3일에 열린다. 기준일이 그달 4~20일이면 기준일에 연다.
function seasonalEvents(state, book, until) {
  const events = [];
  const dateOf = calendarFor(state);
  for (let day = book.anchorDay; day <= until; day++) {
    const {month, dayOfMonth} = dateOf(day);
    if (dayOfMonth !== 3 && !(day === book.anchorDay && dayOfMonth > 3 && dayOfMonth <= 20)) continue;
    const epoch = epochAt(book, day);
    if (!epoch?.cadence) continue;
    const archetype = WORLD_EVENT_SEASONALS.find(row => row.months.includes(month) && epoch.categories.includes(row.category));
    if (archetype) events.push(makeEvent(state, archetype, day, archetype.duration, true));
  }
  return events;
}

// ── 시계 ──────────────────────────────────────────────────────────
export const temperOf = archetype => TEMPER_OF[archetype.category] || 'normal';
const nowMinute = state => {
  const t = worldTime(state);
  return t.day * 1440 + t.hour * 60 + t.minute;
};

// 이 사건에 시계가 흐르는가. 시계 멈춤 설정, 느긋한 성격, 업데이트 전에 열린 사건은 멈춘다.
function clocked(book, event) {
  if (book.paused) return false;
  const from = Number.isSafeInteger(book.clockFrom) ? book.clockFrom : Infinity;
  const depth = DEPTH.get(event.archetype.id);
  return event.startDay >= from && temperOf(event.archetype) !== 'slow' && Number.isInteger(depth?.hour);
}

function climaxWindows(event) {
  const hour = DEPTH.get(event.archetype.id).hour;
  const days = temperOf(event.archetype) === 'urgent' ? [event.endDay] : [event.endDay, event.endDay + 1];
  return days.map(day => ({day, start: day * 1440 + hour * 60, end: day * 1440 + hour * 60 + CLIMAX_MINUTES}));
}

function climaxOf(state, book, event) {
  if (!clocked(book, event)) return {clocked: false, open: true, missed: false, current: null, next: null, windows: []};
  const now = nowMinute(state);
  const windows = climaxWindows(event);
  return {
    clocked: true, now, windows,
    current: windows.find(w => now >= w.start && now < w.end) || null,
    next: windows.find(w => now < w.start) || null,
    open: windows.some(w => now >= w.start && now < w.end),
    missed: now >= windows.at(-1).end,
  };
}

function eventStatus(state, book, event, day, ledger) {
  if (ledger.get(event.id)?.resolved) return 'completed';
  const accepted = book.accepted[event.id];
  if (accepted) return climaxOf(state, book, event).missed ? 'lapsed' : 'accepted';
  if (event.startDay > day) return 'upcoming';
  if (day > event.endDay || climaxOf(state, book, event).missed) return 'resolved';
  return book.hidden.includes(event.id) ? 'hidden' : 'open';
}

// 내일 열릴 사건까지 만든다. 내일 것은 「upcoming」이고 소문 기척으로만 먼저 보인다.
function allEvents(state, book = bookOf(state), day = today(state), ledger = worldEventLedger(state.log)) {
  const until = Math.max(day, book.anchorDay) + 1;
  const events = [...regularEvents(state, book, until, ledger), ...seasonalEvents(state, book, until)];
  const known = new Set(events.map(event => event.id));
  // 수락·진행 기록은 설정이 바뀌어도 남긴다. 생성 목록에서 빠진 사건도 원형과 시작일로 다시 만든다.
  for (const id of new Set([...Object.keys(book.accepted), ...ledger.keys()])) {
    if (known.has(id)) continue;
    const {startDay, archetype} = parseId(id);
    events.push(makeEvent(state, archetype, startDay, archetype.duration, SEASONAL_IDS.has(archetype.id)));
  }
  return events.map(event => ({...event, status: eventStatus(state, book, event, day, ledger)}))
    .sort((a, b) => b.startDay - a.startDay || a.id.localeCompare(b.id));
}

export function findWorldEvent(state, id) {
  if (!isWorldEventId(id)) return null;
  return allEvents(state).find(event => event.id === id) || null;
}

export function acceptedWorldEvents(state) {
  return allEvents(state).filter(event => event.status === 'accepted');
}

function dateLabel(state) {
  const dateOf = calendarFor(state);
  return day => {
    const {month, dayOfMonth} = dateOf(day);
    return month + '월 ' + dayOfMonth + '일';
  };
}

const started = progress => Boolean(progress?.stages.has(1));

function stageCheck(state, role) {
  const value = effectiveStat(state, role.stat) ?? 0;
  return {stat: role.stat, label: STAT_LABEL.get(role.stat) || role.stat, value, passed: value >= WORLD_EVENT_RULES.checkThreshold};
}

function placeBlock(state, event) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전을 마치거나 철수한 뒤 이어 갈 수 있어.';
  if (state.place !== event.place) return placeById[event.place].name + '에 가야 이어 갈 수 있어.';
  return '';
}

function followsLine(state, ledger, id, label) {
  if (!id) return null;
  const {archetype} = parseId(id);
  const resolved = ledger.get(id)?.resolved;
  if (!resolved) return null;
  return {id, title: archetype.title, dateLabel: label(resolved.day), line: outcomeLine(archetype, resolved.outcome)};
}

export function outcomeLine(archetype, outcome) {
  const hidden = DEPTH.get(archetype.id)?.hidden;
  if (hidden && outcome === hidden.id) return hidden.line;
  return archetype.outcomes[outcome]?.line || archetype.fallback;
}

const kindOfRole = role => ROLE_KIND[role.stat] || 'testimony';
const needsText = needs => Object.entries(needs).filter(([, n]) => n > 0).map(([kind, n]) => EVIDENCE_LABEL[kind] + ' ' + n).join(' · ');

// 결말 선택지. 근거가 모자란 결말은 잠긴 채 보인다. 옛 세이브에서 2단계에 고른 길은 열린 채로 둔다.
function endingsFor(event, progress) {
  const depth = DEPTH.get(event.archetype.id);
  const totals = evidenceTotals(progress);
  const list = event.archetype.choice.options.map(option => ({
    id: option.id, label: option.label, free: option.id === depth.free,
    needs: option.id === depth.free ? {} : {...(depth.needs[option.id] || {})}, hidden: false,
  }));
  if (depth.hidden) list.push({id: depth.hidden.id, label: depth.hidden.label, free: false, needs: {measure: 1, testimony: 1, record: 1}, hidden: true});
  return list.map(row => {
    const missing = Object.entries(row.needs).filter(([kind, n]) => totals[kind] < n);
    const unlocked = !missing.length || progress?.choice === row.id;
    return {...row, unlocked, needsText: needsText(row.needs),
      missingText: missing.map(([kind, n]) => EVIDENCE_LABEL[kind] + ' ' + totals[kind] + ' / ' + n).join(' · '),
      label: row.hidden && !unlocked ? '숨은 결말' : row.label};
  }).sort((a, b) => Number(b.free) - Number(a.free));
}

// 동네 사람이 된 마을의 소식에는 주민이 역할 하나를 직접 맡긴다(지명 부탁).
function nominationFor(state, event) {
  if (townStanding(state, event.place).level < 3) return null;
  const seed = hashSeed(state.id || 'slot', 'world-event-nominate', event.id);
  const role = event.archetype.roles[seed % event.archetype.roles.length];
  const person = event.archetype.people[(seed >>> 8) % event.archetype.people.length];
  return {role: role.id, roleLabel: role.label, person};
}

function itemCount(state, id) {
  const value = state.items?.[id];
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}

let itemNames = null;
export function registerWorldEventItemNames(lookup) {
  itemNames = lookup;
}
const itemName = id => itemNames?.(id) || '준비물';

function routeView(state, route, progress, roleKind, period) {
  const done = progress?.evidence.has(route.id) || false;
  const have = route.item ? itemCount(state, route.item) : 0;
  const timeOk = !route.when || route.when.includes(period);
  return {
    id: route.id, kind: route.kind, kindLabel: EVIDENCE_LABEL[route.kind], way: route.way, wayLabel: WAY_LABEL[route.way],
    see: route.see, act: route.act, when: route.when ? [...route.when] : null, item: route.item, itemName: route.item ? itemName(route.item) : '',
    have, done, timeOk, roleFit: route.kind === roleKind,
    note: done ? '얻음' : route.item && !have ? itemName(route.item) + ' 필요' : !timeOk ? route.when.join(' · ') + '에만' : '둘러보기에서',
  };
}

function hoursUntil(now, target) {
  return Math.max(0, (target - now) / 60);
}

// 남은 시간 눈금. 반나절(12시간)마다 하나, 많아도 여덟 개.
function ticksFor(state, book, event, climax) {
  if (event.status === 'accepted' && !climax.clocked) return {filled: 0, total: 0, label: '시계 멈춤', paused: true};
  const now = nowMinute(state);
  const target = climax.clocked ? (climax.current ? climax.current.end : climax.next?.start ?? now)
    : (event.endDay + 1) * 1440;
  const hours = hoursUntil(now, target);
  const total = Math.min(8, Math.max(1, (event.endDay - event.startDay + 1) * 2));
  const filled = Math.min(total, Math.ceil(hours / 12));
  const label = climax.current ? '지금 절정 · ' + String(Math.floor((climax.current.end % 1440) / 60)).padStart(2, '0') + ':00까지'
    : hours < 1 ? '곧' : hours < 12 ? Math.ceil(hours) + '시간 남음' : '반나절 ' + Math.ceil(hours / 12) + '번 남음';
  return {filled, total, label, paused: false};
}

function climaxView(state, book, event, climax, label) {
  const depth = DEPTH.get(event.archetype.id);
  if (!climax.clocked) return {clocked: false, where: depth.where, text: '정해진 때가 없다 · 근거가 모이면 언제든', open: true};
  const hour = String(depth.hour).padStart(2, '0') + ':00';
  const now = climax.now;
  const window = climax.current || climax.next || climax.windows.at(-1);
  const nowDay = Math.floor(now / 1440);
  const when = (window.day === nowDay ? '오늘 ' : window.day === nowDay + 1 ? '내일 ' : label(window.day) + ' ') + hour;
  const left = climax.next ? hoursUntil(now, window.start) : 0;
  const relative = climax.current ? '지금 · ' + String(Math.floor((window.end % 1440) / 60)).padStart(2, '0') + ':00까지'
    : !climax.next ? '지났다' : left < 1 ? Math.max(1, Math.ceil(left * 60)) + '분 뒤' : left < 24 ? Math.ceil(left) + '시간 뒤' : '약 ' + Math.round(left / 24) + '일 뒤';
  return {clocked: true, where: depth.where, when, relative, text: when + ' ' + depth.where + ' (' + relative + ')',
    startIn: window.start - now, length: window.end - window.start,
    open: climax.open, missed: climax.missed, second: temperOf(event.archetype) === 'normal' && climax.windows.length > 1 && window === climax.windows[1]};
}

function card(state, book, event, day, label, ledger) {
  const {archetype} = event;
  const depth = DEPTH.get(archetype.id);
  const accepted = book.accepted[event.id];
  const role = accepted && archetype.roles.find(row => row.id === accepted.role);
  const progress = ledger.get(event.id);
  const climax = climaxOf(state, book, event);
  const block = role ? placeBlock(state, event) : '';
  const isStarted = started(progress);
  const totals = evidenceTotals(progress);
  const roleKind = role ? kindOfRole(role) : null;
  const period = worldTime(state).period;
  const nomination = nominationFor(state, event);
  const endings = endingsFor(event, progress);
  const settleBlock = !role ? '' : !isStarted ? '먼저 착수부터 해 줘.' : block ||
    (climax.clocked && !climax.open ? (climax.next ? '절정 때 ' + depth.where + '에서 결말을 고른다.' : '절정이 지났다.') : '');
  const temper = book.paused && temperOf(archetype) !== 'slow' ? 'paused' : temperOf(archetype);
  return {
    id: event.id, archetypeId: archetype.id, title: archetype.title,
    category: archetype.category, categoryLabel: CATEGORY_LABEL.get(archetype.category),
    seasonal: event.seasonal, season: archetype.season || null,
    place: event.place, placeName: placeById[event.place]?.name || event.place,
    far: !state.visited?.includes(event.place),
    here: state.place === event.place,
    startDay: event.startDay, endDay: event.endDay,
    startLabel: label(event.startDay), endLabel: label(event.endDay),
    daysLeft: Math.max(0, event.endDay - day + 1),
    status: event.status, watching: book.watching.includes(event.id),
    omen: archetype.omen, notice: archetype.notice, people: [...archetype.people],
    follows: followsLine(state, ledger, event.follows, label),
    chainAct: event.chainAct || 1,
    temper: {id: temper, label: temper === 'paused' ? '시계 멈춤' : TEMPERS[temper].label, note: temper === 'paused' ? '소식 설정에서 시계를 멈췄다.' : TEMPERS[temper].note},
    climax: climaxView(state, book, event, climax, label),
    ticks: ticksFor(state, book, event, climax),
    roles: archetype.roles.map(row => ({id: row.id, label: row.label, summary: row.summary, stat: row.stat, statLabel: STAT_LABEL.get(row.stat),
      kind: kindOfRole(row), kindLabel: EVIDENCE_LABEL[kindOfRole(row)], nominated: nomination?.role === row.id})),
    role: role ? {id: role.id, label: role.label, summary: role.summary, acceptedDay: accepted.day, acceptedLabel: label(accepted.day),
      kind: roleKind, kindLabel: EVIDENCE_LABEL[roleKind], goals: [...role.stages]} : null,
    started: isStarted,
    stages: role ? [
      {index: 1, goal: role.stages[0], done: isStarted, current: !isStarted},
      {index: 2, goal: role.stages[1], done: isStarted && (totals.measure + totals.testimony + totals.record > 0 || progress?.stages.has(2)), current: isStarted},
      {index: 3, goal: role.stages[2], done: false, current: false},
    ] : [],
    evidence: totals, evidenceCount: progress?.evidence.size || 0,
    routes: depth.routes.map(route => routeView(state, route, progress, roleKind, period)),
    endings, chosenBefore: progress?.choice ? archetype.choice.options.find(option => option.id === progress.choice)?.label || null : null,
    check: role ? stageCheck(state, role) : null,
    start: role && !isStarted ? {minutes: WORLD_EVENT_RULES.stageMinutes[0], blocked: block, goal: role.stages[0]} : null,
    settle: role && isStarted ? {minutes: SETTLE_MINUTES, blocked: settleBlock} : null,
    late: event.status === 'lapsed' && (isStarted || (progress?.evidence.size || 0) > 0),
    blocked: block,
    nominated: nomination,
    rumors: Math.min(RUMORS_TO_FORESEE, progress?.rumors || 0), foreseen: (progress?.rumors || 0) >= RUMORS_TO_FORESEE,
    reward: {coins: archetype.coins, xp: WORLD_EVENT_STAGE_XP * 2 + WORLD_EVENT_RESOLVE_XP, evidenceXp: WORLD_EVENT_EVIDENCE_XP},
    overdue: event.status === 'accepted' && day > event.endDay,
    isHomeCity: isHomeCity(state, event.place),
  };
}

function chronicleEntry(state, event, ledger, label) {
  const resolved = ledger.get(event.id)?.resolved;
  const archetype = event.archetype;
  if (resolved) {
    const role = archetype.roles.find(row => row.id === resolved.role);
    const who = withSubject(state.player?.name || '등반자');
    const pieces = ledger.get(event.id).evidence.size;
    const involvement = resolved.late
      ? who + ' 늦었지만 해 둔 몫이 결말에 보탬이 됐다.' + (pieces ? ' 모은 근거 ' + pieces + '개.' : '')
      : who + ' ' + withRo(role?.label || '참여자') + ' 함께했다.' + (resolved.foresight ? ' 가장 먼저 알아챈 사람이었다.' : '');
    return {line: resolved.late ? archetype.fallback : outcomeLine(archetype, resolved.outcome),
      involvement: involvement + (resolved.party.length ? ' 동행 · ' + resolved.party.join(', ') : ''),
      day: resolved.day, dateLabel: label(resolved.day), outcome: resolved.outcome, late: resolved.late};
  }
  const line = archetype.fallback + (event.status === 'lapsed' ? ' 등반자는 끝까지 함께하지 못했다.' : '');
  return {line, involvement: null, day: event.endDay + 1, dateLabel: label(event.endDay + 1), outcome: null, late: false};
}

function chronicleRows(state, events, ledger, label, book) {
  return events.filter(event => ['resolved', 'lapsed', 'completed'].includes(event.status))
    .map(event => {
      const entry = chronicleEntry(state, event, ledger, label);
      return {
        id: event.id, title: event.archetype.title, category: event.archetype.category,
        categoryLabel: CATEGORY_LABEL.get(event.archetype.category), place: event.place,
        placeName: placeById[event.place]?.name || event.place, ...entry,
        watched: book.watching.includes(event.id), lapsed: event.status === 'lapsed', completed: event.status === 'completed',
      };
    })
    .sort((a, b) => b.day - a.day || b.id.localeCompare(a.id))
    .slice(0, CHRONICLE_LIMIT);
}

// 결말이 난 뒤 7일 동안 그곳 거리에 남는 여파. 참여한 결말과 수락하지 않은 결말이 다른 기척을 남긴다.
function aftermathRows(state, events, ledger, label, book, place = null) {
  const day = today(state);
  const rows = [];
  for (const row of chronicleRows(state, events, ledger, label, book)) {
    if (place && row.place !== place) continue;
    if (row.lapsed) continue;
    const until = row.day + AFTERMATH_DAYS - 1;
    if (day < row.day || day > until) continue;
    const depth = DEPTH.get(parseId(row.id).archetype.id);
    const cue = row.completed && !row.late ? depth.after : depth.quiet;
    if (!cue) continue;
    rows.push({...row, cue, until, untilLabel: label(until), daysLeft: until - day + 1, involved: row.completed});
  }
  return rows;
}

export function worldEventsView(state) {
  const book = bookOf(state);
  const day = today(state);
  const label = dateLabel(state);
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  const latest = book.epochs.at(-1);
  const cardOf = event => card(state, book, event, day, label, ledger);
  const accepted = events.filter(event => event.status === 'accepted' || event.status === 'lapsed').map(cardOf)
    .sort((a, b) => Number(b.here) - Number(a.here) || Number(a.status === 'lapsed') - Number(b.status === 'lapsed'));
  const open = events.filter(event => event.status === 'open').map(cardOf)
    .sort((a, b) => Number(b.here) - Number(a.here) || Number(b.watching) - Number(a.watching) || Number(a.seasonal) - Number(b.seasonal) || b.startDay - a.startDay);
  const foreseen = events.filter(event => event.status === 'upcoming' && !book.hidden.includes(event.id) && (ledger.get(event.id)?.rumors || 0) >= RUMORS_TO_FORESEE).map(cardOf);
  const hidden = events.filter(event => event.status === 'hidden').map(cardOf);
  const activeCount = events.filter(event => event.status === 'accepted').length;
  return {
    stored: Boolean(state.field?.worldEvents), revision: state.field?.revision ?? 0,
    day, dateLabel: label(day), enabled: latest.cadence > 0,
    settings: {cadence: latest.cadence, categories: [...latest.categories], rumors: book.rumors, paused: book.paused === true},
    categories: WORLD_EVENT_CATEGORIES.map(row => ({...row, enabled: latest.categories.includes(row.id)})),
    cadences: WORLD_EVENT_CADENCES.map(value => ({value, label: value ? value + '일마다' : '끔', active: value === latest.cadence})),
    acceptedLimit: MAX_ACCEPTED_WORLD_EVENTS, activeCount, canAccept: activeCount < MAX_ACCEPTED_WORLD_EVENTS,
    accepted, open, foreseen, hidden, chronicle: chronicleRows(state, events, ledger, label, book),
    here: {place: state.place, placeName: placeById[state.place]?.name || state.place, aftermath: aftermathRows(state, events, ledger, label, book, state.place)},
    unheard: open.filter(event => !(book.heard || []).includes(event.id)).length,
    busy: Boolean(state.pendingReply),
  };
}

function prune(book, events, day) {
  const ended = new Set(events.filter(event => event.endDay < day - RETAIN_DAYS).map(event => event.id));
  const live = new Set(events.map(event => event.id));
  book.hidden = book.hidden.filter(id => live.has(id) && !ended.has(id)).slice(-MAX_HIDDEN);
  book.watching = book.watching.filter(id => live.has(id) && !ended.has(id)).slice(-MAX_WATCHING);
  if (book.heard) book.heard = book.heard.filter(id => live.has(id) && !ended.has(id)).slice(-MAX_HEARD);
  for (const event of events) if (event.status === 'lapsed' && ended.has(event.id)) delete book.accepted[event.id];
}

function changeSetting(book, day, value) {
  const [key, option, flag] = String(value || '').split(':');
  if (key === 'rumors' || key === 'realtime' || key === 'paused') {
    if (option !== '0' && option !== '1') throw Error('알 수 없는 소식 설정이야.');
    const next = option === '1';
    if ((book[key] === true) === next) return null;
    book[key] = next;
    if (key === 'rumors') return next ? '배경 소문을 켰다. 이곳의 수락하지 않은 사건이 주변 사람의 잡담 한 줄로만 들릴 수 있다.' : '배경 소문을 껐다. 수락하지 않은 사건은 장면에 나오지 않는다.';
    if (key === 'paused') return next ? '시계를 멈췄다. 모든 사건이 느긋하게 돌고, 수락한 사건은 손을 뗄 때까지 결말을 기다린다.' : '시계를 다시 흐르게 했다. 급한 일과 보통 일은 절정 시각에 맞춰 움직인다.';
    return next ? '실시간 기한을 켰다.' : '실시간 기한을 껐다.';
  }
  const latest = book.epochs.at(-1);
  let cadence = latest.cadence;
  let categories = [...latest.categories];
  if (key === 'cadence') {
    cadence = Number(option);
    if (!WORLD_EVENT_CADENCES.includes(cadence)) throw Error('알 수 없는 소식 빈도야.');
  } else if (key === 'category') {
    if (!CATEGORY_IDS.includes(option) || (flag !== '0' && flag !== '1')) throw Error('알 수 없는 소식 분류야.');
    categories = flag === '1' ? CATEGORY_IDS.filter(id => id === option || categories.includes(id)) : categories.filter(id => id !== option);
  } else throw Error('알 수 없는 소식 설정이야.');
  const same = (a, b) => a.cadence === b.cadence && a.categories.length === b.categories.length && a.categories.every(id => b.categories.includes(id));
  const epoch = {fromDay: day, cadence, categories};
  if (same(epoch, latest)) return null;
  if (latest.fromDay === day) {
    if (book.epochs.length === 1) book.epochs[0] = epoch;
    else if (same(epoch, book.epochs.at(-2))) book.epochs.pop();
    else book.epochs[book.epochs.length - 1] = epoch;
  } else {
    if (book.epochs.length >= MAX_EPOCHS) throw Error('소식 설정을 너무 자주 바꿨어. 다음에 다시 바꿔 줘.');
    book.epochs.push(epoch);
  }
  if (key === 'cadence') return cadence ? '새 소식이 게임 ' + cadence + '일마다 도착한다.' : '새 소식을 받지 않는다. 이미 수락한 사건은 그대로 남는다.';
  const name = CATEGORY_LABEL.get(option);
  return flag === '1' ? name + ' 소식을 다시 받는다.' : name + ' 소식은 더 받지 않는다.';
}

function stageReceipt(state, event, role, stage, {check = null, minutes = 0, source = null, replyId = null} = {}) {
  const archetype = event.archetype;
  const goal = role.stages[stage - 1];
  const parts = ['종루 소식 · 「' + archetype.title + '」 ' + (stage === 1 ? '착수' : stage + '/3') + ' · ' + goal + '.'];
  if (check) parts.push(check.label + ' ' + check.value + (check.passed ? '로 수월하게 해냈다.' : '로는 벅차 시간을 더 들여 해냈다.'));
  if (minutes) parts.push('(' + minutes + '분)');
  return {
    id: crypto.randomUUID(), role: 'system', place: state.place, turn: state.turn,
    worldEvent: {id: event.id, action: 'stage', stage, role: role.id, title: archetype.title, day: today(state),
      ...(check ? {check: {stat: check.stat, value: check.value, passed: check.passed}} : {}),
      ...(minutes ? {minutes} : {})},
    ...(replyId ? {rpQuestOf: replyId, source} : {fieldAction: 'wev-step', fieldId: event.id}),
    text: parts.join(' ') + ' 원정 +' + WORLD_EVENT_STAGE_XP + ' XP.',
  };
}

function eventFor(state, book, id, day = today(state)) {
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  const event = isWorldEventId(id) && events.find(row => row.id === id);
  if (!event) throw Error('종루에서 찾을 수 없는 사건이야.');
  return {event, events, ledger};
}

// 결말 정산. 늦은 결말은 근거 없이 늘 열린 결말로, 결말 XP와 동화가 절반이다.
function settle(state, book, event, ledger, outcomeId, {late = false} = {}) {
  const archetype = event.archetype;
  const depth = DEPTH.get(archetype.id);
  const accepted = book.accepted[event.id];
  const role = archetype.roles.find(row => row.id === accepted.role);
  const progress = ledger.get(event.id);
  const outcome = late ? depth.free : outcomeId;
  const nomination = !late && nominationFor(state, event);
  const nominated = Boolean(nomination && nomination.role === role.id);
  const xp = late ? WORLD_EVENT_LATE_XP : WORLD_EVENT_RESOLVE_XP + (nominated ? WORLD_EVENT_NOMINATED_XP : 0);
  const chainAct = !late && event.follows ? Math.max(2, event.chainAct || 2) : 1;
  const chainBonusCoins = chainAct >= 2 ? CHAIN_ACT_BONUS_COINS * (chainAct - 1) : 0;
  const chainBonusXp = chainAct >= 2 ? CHAIN_ACT_BONUS_XP * (chainAct - 1) : 0;
  const coins = (late ? Math.floor(archetype.coins / 2) : archetype.coins) + chainBonusCoins;
  if (!Number.isSafeInteger(state.field.coins + coins)) throw Error('보유금이 저장 한도에 도달했어.');
  const minutes = late ? 0 : SETTLE_MINUTES;
  if (minutes) advanceWorldClock(state, minutes);
  state.field.coins += coins;
  if (chainBonusXp > 0 && state.career) state.career.bonusXp = (state.career.bonusXp || 0) + chainBonusXp;
  const party = [...travellingParty(state)];
  const pieces = progress?.evidence.size || 0;
  const line = stageReceipt(state, event, role, 3, {minutes});
  Object.assign(line.worldEvent, {
    resolved: true, outcome, coins, party, xp,
    ...(late ? {late: true} : {}),
    ...(nominated ? {nominated: true} : {}),
    ...(chainAct >= 2 ? {chainAct, chainBonusCoins, chainBonusXp} : {}),
  });
  if (late) Object.assign(line, {fieldAction: 'wev-late'});
  const lead = late
    ? archetype.fallback + (pieces ? ' 등반자가 모아 둔 근거 ' + pieces + '개가 결말에 보탬이 됐다.' : ' 등반자가 해 둔 착수가 결말에 보탬이 됐다.')
    : outcomeLine(archetype, outcome);
  const thanks = nominated ? ' ' + withSubject(nomination.person) + ' 맡긴 일을 해 줘서 고맙다며 고개를 숙였다.' : '';
  const chainNote = chainAct >= 2 ? ' 연쇄 ' + chainAct + '막 완결 보너스(+' + formatMoney(chainBonusCoins) + ' · +' + chainBonusXp + ' XP).' : '';
  line.text = '종루 소식 · 「' + archetype.title + '」 ' + (late ? '늦은 결말' : '결말') + ' · ' + lead + thanks + chainNote + ' ' +
    (coins ? formatMoney(coins) + ' · ' : '') + '원정 +' + (WORLD_EVENT_STAGE_XP + xp + chainBonusXp) + ' XP.';
  delete book.accepted[event.id];
  book.watching = book.watching.filter(row => row !== event.id);
  state.log.push(line);
  return {text: line.text, share: late ? null : {id: 'world-event:' + event.id, xp: WORLD_EVENT_RESOLVE_XP}};
}

// 소식 조작은 턴을 쓰지 않는다. 착수와 결말만 게임 시간을 쓴다. 수락·손 떼기·단계는 일지에 남긴다.
export function performWorldEventAction(state, {type, id, role, expectedRevision} = {}) {
  if (!WORLD_EVENT_ACTIONS.includes(type)) throw Error('알 수 없는 소식 행동이야.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (expectedRevision !== state.field.revision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  if (!state.field.worldEvents) state.field.worldEvents = initialWorldEvents(state);
  const book = state.field.worldEvents;
  const day = today(state);
  let message = null;
  let receipt = null;
  let share = null;
  if (type === 'wev-setting') {
    message = changeSetting(book, day, id);
    if (!message) throw Error('이미 그렇게 설정되어 있어.');
  } else {
    const {event, events, ledger} = eventFor(state, book, id, day);
    const title = event.archetype.title;
    const progress = ledger.get(event.id);
    if (type === 'wev-accept') {
      const early = event.status === 'upcoming';
      if (early && (progress?.rumors || 0) < RUMORS_TO_FORESEE) throw Error('아직 종이 울리지 않은 사건이야. 소문을 더 모아야 먼저 나설 수 있어.');
      if (!['open', 'hidden', 'upcoming'].includes(event.status)) throw Error(event.status === 'accepted' ? '이미 참여 중인 사건이야.' : '이미 결말이 난 사건이야.');
      const choice = event.archetype.roles.find(row => row.id === role);
      if (!choice) throw Error('참여할 역할을 골라 줘.');
      if (events.filter(row => row.status === 'accepted').length >= MAX_ACCEPTED_WORLD_EVENTS) {
        throw Error('사건은 동시에 ' + MAX_ACCEPTED_WORLD_EVENTS + '건까지 참여할 수 있어. 하나에서 손을 뗀 뒤 수락해 줘.');
      }
      const foresight = (progress?.rumors || 0) >= RUMORS_TO_FORESEE && !progress?.evidence.has('foresight');
      book.accepted[event.id] = {role: choice.id, day};
      book.hidden = book.hidden.filter(row => row !== event.id);
      if (!(book.heard || []).includes(event.id)) book.heard = [...(book.heard || []), event.id].slice(-MAX_HEARD);
      const next = started(progress) ? choice.stages[1] : choice.stages[0];
      message = '종루 소식 · 「' + title + '」에 ' + withRo(choice.label) + ' 참여하기로 했다. ' + placeById[event.place].name + ' · ' + next + '.' +
        (foresight ? ' 소문을 먼저 모아 둔 덕에 증언 하나를 들고 시작한다. 원정 +' + WORLD_EVENT_EVIDENCE_XP + ' XP.' : '');
      receipt = {fieldAction: type, fieldId: event.id, worldEvent: {id: event.id, action: 'accept', role: choice.id, title, ...(foresight ? {foresight: true} : {})}};
    } else if (type === 'wev-abandon') {
      if (!book.accepted[event.id] || event.status === 'completed') throw Error('참여 중인 사건이 아니야.');
      delete book.accepted[event.id];
      const ended = event.status === 'lapsed' || day > event.endDay;
      message = '종루 소식 · 「' + title + '」에서 손을 뗐다.' + (ended ? ' 기한이 지난 사건이라 등반자 없이 결말을 맞는다.' : ' 남은 기간 동안 종루에 다시 올라온다. 끝낸 단계와 모은 근거는 남는다.');
      receipt = {fieldAction: type, fieldId: event.id, worldEvent: {id: event.id, action: 'abandon', title}};
    } else if (type === 'wev-step') {
      if (event.status !== 'accepted') throw Error(event.status === 'lapsed' ? '절정이 지났어. 늦은 결말을 받거나 손을 떼 줘.' : '참여 중인 사건만 이어 갈 수 있어.');
      const blocked = placeBlock(state, event);
      if (blocked) throw Error(blocked);
      const choice = event.archetype.roles.find(row => row.id === book.accepted[event.id].role);
      if (!started(progress)) {
        const minutes = WORLD_EVENT_RULES.stageMinutes[0];
        advanceWorldClock(state, minutes);
        const line = stageReceipt(state, event, choice, 1, {minutes});
        const affBonus = affiliationWorldEventStartBonus(state);
        if (affBonus && !progress?.evidence.has('affiliation')) {
          line.worldEvent.affiliationEvidence = affBonus.kind;
          line.text = line.text.replace(/ 원정 \+/u, ` (${affBonus.note} · 기본 ${affBonus.label} +1) 이제 둘러보며 근거를 모은다. 원정 +`);
        } else {
          line.text = line.text.replace(/ 원정 \+/u, ' 이제 둘러보며 근거를 모은다. 원정 +');
        }
        state.log.push(line);
        message = line.text;
      } else {
        const climax = climaxOf(state, book, event);
        const depth = DEPTH.get(event.archetype.id);
        if (climax.clocked && !climax.open) throw Error('결말은 절정 때 고른다. ' + depth.where + ' · ' + String(depth.hour).padStart(2, '0') + ':00부터.');
        const ending = endingsFor(event, progress).find(row => row.id === role);
        if (!ending) throw Error('고를 결말을 골라 줘.');
        if (!ending.unlocked) throw Error('근거가 모자라. ' + ending.missingText);
        ({text: message, share} = settle(state, book, event, ledger, ending.id));
      }
    } else if (type === 'wev-late') {
      if (event.status !== 'lapsed') throw Error('절정을 놓친 사건만 늦은 결말을 받을 수 있어.');
      if (!started(progress) && !(progress?.evidence.size)) throw Error('해 둔 몫이 없어. 손을 떼면 등반자 없이 결말을 맞는다.');
      ({text: message} = settle(state, book, event, ledger, null, {late: true}));
    } else if (type === 'wev-heard') {
      const heard = book.heard || [];
      if (heard.includes(event.id)) throw Error('이미 들은 종소리야.');
      book.heard = [...heard, event.id].slice(-MAX_HEARD);
      message = '「' + title + '」 종소리를 들었다. 소식에서 다시 볼 수 있다.';
    } else if (type === 'wev-watch') {
      if (event.status !== 'open') throw Error('지금 열려 있는 소식만 관심을 둘 수 있어.');
      const watching = book.watching.includes(event.id);
      book.watching = watching ? book.watching.filter(row => row !== event.id) : [...book.watching, event.id].slice(-MAX_WATCHING);
      message = watching ? '「' + title + '」 관심 표시를 거뒀다.' : '「' + title + '」에 관심을 두었다. 결말이 나면 연대기 맨 위에 보인다.';
    } else if (type === 'wev-hide') {
      if (event.status !== 'open') throw Error('지금 열려 있는 소식만 숨길 수 있어.');
      book.hidden = [...book.hidden, event.id].slice(-MAX_HIDDEN);
      book.watching = book.watching.filter(row => row !== event.id);
      message = '「' + title + '」 소식을 내렸다. 숨긴 소식에서 다시 볼 수 있다.';
    } else {
      if (event.status !== 'hidden') throw Error('숨긴 소식이 아니야.');
      book.hidden = book.hidden.filter(row => row !== event.id);
      message = '「' + title + '」 소식을 다시 올렸다.';
    }
    prune(book, allEvents(state, book, today(state)), today(state));
  }
  state.field.revision = expectedRevision + 1;
  if (receipt) state.log.push({id: crypto.randomUUID(), role: 'system', text: message, place: state.place, turn: state.turn, ...receipt});
  return {text: message, share};
}

// 장면 모델이 근거 문장과 함께 보낸 questUpdates step. 착수를 기록하거나, 관련 인물과 말을 나눈 턴이면 증언 하나를 준다.
// 측정 · 기록은 게임 행동(둘러보기)으로만 얻고, 결말은 소식에서만 고른다.
export function applyWorldEventModelStep(state, {questId, replyId, source = 'ai'} = {}) {
  if (!isWorldEventId(questId) || !state.field?.worldEvents) return null;
  const book = state.field.worldEvents;
  const ledger = worldEventLedger(state.log);
  const event = allEvents(state, book, today(state), ledger).find(row => row.id === questId);
  if (!event || event.status !== 'accepted' || state.place !== event.place) return null;
  const progress = ledger.get(event.id);
  const role = event.archetype.roles.find(row => row.id === book.accepted[event.id].role);
  if (!started(progress)) {
    state.log.push(stageReceipt(state, event, role, 1, {source, replyId}));
    return {questId: event.id, stepIndex: 0, label: role.stages[0]};
  }
  if (progress.evidence.has('scene')) return null;
  state.log.push({
    id: crypto.randomUUID(), role: 'system', place: state.place, turn: state.turn, rpQuestOf: replyId, source,
    worldEvent: {id: event.id, action: 'evidence', route: 'scene', kind: 'testimony', count: 1, title: event.archetype.title, day: today(state)},
    text: '종루 소식 · 「' + event.archetype.title + '」 근거 · 장면에서 들은 증언 +1. 원정 +' + WORLD_EVENT_EVIDENCE_XP + ' XP.',
  });
  return {questId: event.id, stepIndex: 1, label: '장면에서 증언을 얻었다'};
}

// ── 둘러보기에 보이는 사건 기척 (stroll.js) ─────────────────────────
const evCard = (eventId, routeId) => 'ev:' + eventId + '|' + routeId;
export function parseEventCard(card) {
  const match = /^ev:(wev\.[^|@]+)\|(r\d{1,2})$/u.exec(card || '');
  return match && isWorldEventId(match[1]) ? {eventId: match[1], routeId: match[2]} : null;
}

// 수락하고 착수한 사건의 근거 길. 이 장소에 있을 때만, 아직 얻지 않은 길만.
export function worldEventCuesHere(state) {
  if (!state.field?.worldEvents || !state.clock) return [];
  const book = state.field.worldEvents;
  const day = today(state);
  const ledger = worldEventLedger(state.log);
  const period = worldTime(state).period;
  const out = [];
  for (const event of allEvents(state, book, day, ledger)) {
    if (event.status !== 'accepted' || event.place !== state.place) continue;
    const progress = ledger.get(event.id);
    if (!started(progress)) continue;
    const role = event.archetype.roles.find(row => row.id === book.accepted[event.id].role);
    const roleKind = kindOfRole(role);
    for (const route of DEPTH.get(event.archetype.id).routes) {
      if (progress.evidence.has(route.id)) continue;
      const view = routeView(state, route, progress, roleKind, period);
      out.push({card: evCard(event.id, route.id), eventId: event.id, title: event.archetype.title, route, view,
        roleFit: view.roleFit, roleLabel: role.label,
        available: view.timeOk && (!route.item || view.have > 0)});
    }
  }
  return out;
}

export function eventCueByCard(state, card) {
  return worldEventCuesHere(state).find(row => row.card === card) || null;
}

// 소문 기척: 이 장소에 열린(또는 내일 열릴) 사건의 징후. 다가가면 소문 조각을 얻는다.
export function worldRumorCuesHere(state) {
  if (!state.field?.worldEvents || !state.clock) return [];
  const book = state.field.worldEvents;
  const day = today(state);
  const ledger = worldEventLedger(state.log);
  return allEvents(state, book, day, ledger)
    .filter(event => event.place === state.place && (event.status === 'open' || event.status === 'upcoming') && !book.hidden.includes(event.id))
    .map(event => ({card: 'ru:' + event.id, eventId: event.id, title: event.archetype.title, see: event.archetype.omen,
      upcoming: event.status === 'upcoming', rumors: ledger.get(event.id)?.rumors || 0, notice: event.archetype.notice}));
}

export function worldAftermathCuesHere(state) {
  if (!state.field?.worldEvents || !state.clock) return [];
  const book = state.field.worldEvents;
  const day = today(state);
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  return aftermathRows(state, events, ledger, dateLabel(state), book, state.place)
    .map(row => ({card: 'af:' + row.id, eventId: row.id, title: row.title, cue: row.cue, involved: row.involved, until: row.until, line: row.line}));
}

// 종소리: 지금 있는 곳에 새 소식이 걸렸거나, 참여한 사건의 절정이 열렸을 때 장면 위에 한 줄.
export function worldEventBells(state) {
  if (!state.field?.worldEvents || !state.clock) return {fresh: null, climax: []};
  const book = state.field.worldEvents;
  const day = today(state);
  const ledger = worldEventLedger(state.log);
  const label = dateLabel(state);
  const events = allEvents(state, book, day, ledger);
  const heard = new Set(book.heard || []);
  const fresh = events.find(event => event.status === 'open' && event.place === state.place && !heard.has(event.id) && !book.watching.includes(event.id));
  const climax = events.filter(event => event.status === 'accepted' && event.place === state.place && climaxOf(state, book, event).current)
    .map(event => card(state, book, event, day, label, ledger));
  return {fresh: fresh ? {id: fresh.id, title: fresh.archetype.title, omen: fresh.archetype.omen, placeName: placeById[fresh.place]?.name} : null,
    climax, revision: state.field.revision};
}

// 지도에 다는 종 표식: 참여 중인 사건의 장소와 새 소식이 걸린 장소.
export function worldEventPlaces(state) {
  if (!state.field?.worldEvents || !state.clock) return new Map();
  const book = state.field.worldEvents;
  const ledger = worldEventLedger(state.log);
  const out = new Map();
  for (const event of allEvents(state, book, today(state), ledger)) {
    if (event.status === 'accepted') out.set(event.place, {kind: 'active', title: event.archetype.title});
    else if (event.status === 'open' && !out.has(event.place)) out.set(event.place, {kind: 'open', title: event.archetype.title});
  }
  return out;
}

// 장면 모델에 보내는 사건 문맥. 수락한 사건만 보내고, 배경 소문은 설정을 켰을 때 이 장소의 소식 한 줄만 보낸다.
export function worldEventsPrompt(state) {
  if (!state.field?.worldEvents || !state.clock) return {};
  const book = state.field.worldEvents;
  const day = today(state);
  const label = dateLabel(state);
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  const result = {};
  const accepted = events.filter(event => event.status === 'accepted').map(event => card(state, book, event, day, label, ledger));
  if (accepted.length) {
    result.worldEvents = accepted.map(event => {
      const stage = event.started ? '근거 모으는 중' : '착수 전';
      if (!event.here) return {id: event.id, title: event.title, here: false, place: event.placeName, stage};
      const e = event.evidence;
      const hook = worldEventRpHook({id: event.archetypeId, title: event.title, omen: event.omen, notice: event.notice});
      const tension = hook.sides?.length >= 2 ? hook.sides[0].label + ' vs ' + hook.sides[1].label : '';
      return {
        id: event.id, title: event.title, here: true, role: event.role.label, stage,
        known: [event.notice],
        ...(tension ? {tension} : {}),
        next: event.started ? event.role.goals[1] : event.role.goals[0],
        evidence: '측정 ' + e.measure + ' · 증언 ' + e.testimony + ' · 기록 ' + e.record,
        climax: event.climax.clocked ? event.climax.text : event.climax.where + ' · 때 없음',
        settle: '결말은 근거를 보고 소식에서 고른다.',
        people: event.people,
        ...(event.follows ? {follows: (event.chainAct >= 2 ? '연쇄 ' + event.chainAct + '막 · ' : '') + event.follows.title + ' · ' + event.follows.line} : {}),
      };
    });
  }
  if (book.rumors) {
    const rumor = events.find(event => event.status === 'open' && event.place === state.place);
    if (rumor) result.worldRumors = [{title: rumor.archetype.title, line: rumor.archetype.omen}];
  }
  const chronicle = chronicleRows(state, events, ledger, label, book).filter(row => row.place === state.place)
    .sort((a, b) => Number(b.completed) - Number(a.completed) || b.day - a.day).slice(0, 2);
  const ownChronicle = chronicle.map(row => row.dateLabel + ' · ' + row.title + ' · ' + row.line + (row.involvement ? ' ' + row.involvement : ''));
  const peerChronicle = ownChronicle.length < 2 ? sharedTownChronicleLines(state, state.place) : [];
  const combinedChronicle = [...ownChronicle, ...peerChronicle].slice(0, 2);
  if (combinedChronicle.length) result.worldChronicle = combinedChronicle;
  return result;
}
