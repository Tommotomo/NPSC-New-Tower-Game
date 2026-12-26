// 등반자 길드 (GUILD-PLAN.md). G0 지점·행선지 적기·등반패 도장, G1 구조 의뢰.
// 저장(field.guild)에는 등록·행선지·지금 맡은 구조만 둔다. 구조 단계와 완료, 인사는 일지 영수증에서 다시 읽는다.
// 모델 없이 끝까지 진행된다. 장면 서술이 "구했다"고 써도 단계는 넘어가지 않는다.
import {placeById} from './data.js';
import {combatEngaged} from './combat-rules.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {zoneRouteSupports} from './floor-route-content.js';
import {adventureDay, advanceWorldClock, worldTime} from './world-clock.js';
import {formatMoney} from './currency.js';
import {travellingParty} from './party.js';
import {npcOnActivity} from './npc-activities.js';
import {characterAffinities} from './affinity.js';
import {effectiveStat} from './stat-growth.js';
import {derivedView} from './derived-cache.js';
import {inDistrict} from './districts.js';
import {
  GUILD_BRANCHES, GUILD_VERSION, LOW_FLOOR_LINES, NAMED_RESCUES, RESCUE_BASE_CARRY_MINUTES, RESCUE_CADENCE_DAYS,
  RESCUE_ENROLL_FLOOR, RESCUE_HABITS, RESCUE_HANDOFF_MINUTES, RESCUE_JOBS, RESCUE_KINDS, RESCUE_LEDGER_MINUTES,
  RESCUE_NAMES, RESCUE_ORIGINS, RESCUE_PREFIX, RESCUE_STEP_NAMES, RESCUE_XP, ROUTE_DUE_OPTIONS, ROUTE_EFFECTS,
  guildBranchById, guildKeepsakeFor, namedRescueById, originGift, rescueCoins, clearStipend, rescueKindById,
} from './guild-data.js';
import {overseasExpeditionById, regularKindById, storyExpeditionById} from './guild-expedition-data.js';
import {validGazette} from './guild-gazette-data.js';
import {hasGuildPigeonPerch, validGuildHall} from './guild-hall-data.js';
import {PURCHASE_ACTION, PURCHASE_LIMIT, guildPurchaseView, sellToGuild, validGuildPurchase} from './guild-purchase.js';
import {affiliationGuildRegisterRule} from './affiliations.js';

export {GUILD_BRANCHES, RESCUE_STEP_NAMES, ROUTE_DUE_OPTIONS} from './guild-data.js';
export const GUILD_ACTIONS = Object.freeze(['guild-register', 'guild-expedition-join', 'guild-expedition-act', 'guild-expedition-drop', 'guild-enroll', 'guild-route', 'guild-route-close',
  'guild-rescue-accept', 'guild-rescue-step', 'guild-rescue-drop', 'guild-pin-seen', 'guild-greet', 'guild-stipend', PURCHASE_ACTION]);

const floorRows = new Map(TOWER_FLOORS.map(row => [row.floor, row]));
const supports = new Map(zoneRouteSupports.map(([zone, passage, preserved]) => [zone, {passage, preserved}]));
const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const day = state => adventureDay(state.clock) + 1;
const ID_PATTERN = /^grs\.([1-9]\d{0,6})$/u;

export function hashSeed(...parts) {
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
const pick = (list, seed, salt) => list[hashSeed(seed, salt) % list.length];

// 받침에 맞춰 조사를 붙인다.
function josa(word, withFinal, withoutFinal) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return word + withFinal + '(' + withoutFinal + ')';
  return word + (code % 28 ? withFinal : withoutFinal);
}
const subj = word => josa(word, '이', '가');
const obj = word => josa(word, '을', '를');
const topic = word => josa(word, '은', '는');
const wa = word => josa(word, '과', '와');
const placeName = id => placeById[id]?.name || id;
const floorName = floor => floor + '층 ' + (floorRows.get(floor)?.dungeonName || '');

// ---------------------------------------------------------------- 저장

export function initialGuild() {
  return {version:GUILD_VERSION, stamps:[], route:null, rescue:{enrolled:false, anchorDay:null, active:null, seenPin:null}};
}

const validPerson = p => record(p) && typeof p.name === 'string' && p.name.length > 0 && p.name.length <= 30
  && typeof p.origin === 'string' && Boolean(placeById[p.origin]) && typeof p.job === 'string' && p.job.length <= 40
  && typeof p.habit === 'string' && p.habit.length <= 60;

function validActive(a) {
  if (a === null) return true;
  if (!record(a) || !isRescueId(a.id) || !rescueKindById.has(a.kind)) return false;
  if (!Number.isSafeInteger(a.floor) || a.floor < 1 || a.floor > 200 || !floorRows.has(a.floor)) return false;
  if (!guildBranchById.has(a.branch) || !['infirmary', 'sanatorium'].includes(a.handoff)) return false;
  if (typeof a.partner !== 'string' || a.partner.length > 20 || typeof a.solo !== 'boolean') return false;
  if (a.named !== undefined && !namedRescueById.has(a.named)) return false;
  return validPerson(a.person) && Number.isSafeInteger(a.acceptedDay) && a.acceptedDay >= 1;
}

export function validGuild(g) {
  if (g === undefined) return true;
  if (!record(g) || g.version !== GUILD_VERSION) return false;
  if (!Array.isArray(g.stamps) || g.stamps.length > GUILD_BRANCHES.length || new Set(g.stamps).size !== g.stamps.length
      || !g.stamps.every(id => guildBranchById.has(id))) return false;
  if (g.route !== null) {
    const r = g.route;
    if (!record(r) || typeof r.to !== 'string' || !placeById[r.to] || !Number.isSafeInteger(r.due) || r.due < 0
        || !Number.isSafeInteger(r.at) || r.at < 0 || !guildBranchById.has(r.branch) || !Number.isSafeInteger(r.logIndex) || r.logIndex < 0) return false;
  }
  const rescue = g.rescue;
  if (!record(rescue) || typeof rescue.enrolled !== 'boolean') return false;
  if (rescue.anchorDay !== null && (!Number.isSafeInteger(rescue.anchorDay) || rescue.anchorDay < 1)) return false;
  if (rescue.enrolled && rescue.anchorDay === null) return false;
  if (rescue.seenPin !== null && !isRescueId(rescue.seenPin)) return false;
  if (!validActive(rescue.active)) return false;
  if (g.stipend !== undefined) {
    const paid = g.stipend?.paid;
    if (!record(g.stipend) || !Array.isArray(paid) || paid.length > 200 || new Set(paid).size !== paid.length
        || !paid.every(n => Number.isSafeInteger(n) && n >= 1 && n <= 200)) return false;
  }
  if (!validGuildPurchase(g.purchase)) return false;
  if (g.gazette !== undefined && !validGazette(g.gazette)) return false;
  if (!validGuildHall(g.hall)) return false;
  return g.expedition === undefined || validExpedition(g.expedition);
}

const EXPEDITION_ID = /^(?:gx\d{2}|gxo\d{2}|gxr\.(?:hq|bellgate|redforge|sailport|floodgarden|fourways)\.[1-9]\d{0,6})$/u;
export const isExpeditionId = id => typeof id === 'string' && EXPEDITION_ID.test(id)
  && (!/^gx\d{2}$/u.test(id) || storyExpeditionById.has(id))
  && (!/^gxo\d{2}$/u.test(id) || overseasExpeditionById.has(id));

function validExpedition(e) {
  if (!record(e)) return false;
  const a = e.active;
  if (a === null) return true;
  if (!record(a) || !isExpeditionId(a.id) || !['story', 'overseas', 'regular'].includes(a.kind)) return false;
  if (a.kind === 'overseas') {
    if (a.floor !== null) return false;
    if (typeof a.targetPlace !== 'string' || !Object.hasOwn(placeById, a.targetPlace)) return false;
  } else if (!Number.isSafeInteger(a.floor) || !floorRows.has(a.floor) || a.floor < 1) {
    return false;
  }
  if (typeof a.leader !== 'string' || !a.leader || a.leader.length > 20) return false;
  if (a.companion !== null && (typeof a.companion !== 'string' || a.companion.length > 20)) return false;
  if (!guildBranchById.has(a.branch) || !Number.isSafeInteger(a.acceptedDay) || a.acceptedDay < 1) return false;
  return a.kind === 'story' ? storyExpeditionById.has(a.id)
    : a.kind === 'overseas' ? overseasExpeditionById.has(a.id)
    : regularKindById.has(a.regularKind);
}

export const isRescueId = id => typeof id === 'string' && ID_PATTERN.test(id);
const guildOf = state => state.field?.guild ?? initialGuild();
function ensureGuild(state) {
  if (!state.field.guild) state.field.guild = initialGuild();
  return state.field.guild;
}

// ---------------------------------------------------------------- 지점

export function currentGuildBranch(state) {
  if (!state?.place) return null;
  const here = inDistrict(state);
  for (const branch of GUILD_BRANCHES) {
    if (branch.place !== state.place) continue;
    if (!branch.district || here?.id === branch.district) return branch;
  }
  return null;
}

// 이 마을에 있는 지점(구역 밖 어귀에 있어도). 장면에서 "지부로 간다"를 안내할 때 쓴다.
export function townGuildBranch(place) {
  return GUILD_BRANCHES.find(branch => branch.place === place) || null;
}

function regularStatus(state, name) {
  if (travellingParty(state).includes(name)) return 'party';
  if (npcOnActivity(state, name)) return 'away';
  return 'here';
}

export function branchRegulars(state, branch) {
  return branch.regulars.map(([name, why]) => ({name, why, status:regularStatus(state, name)}));
}

// ---------------------------------------------------------------- 일지에서 읽는 장부

export function guildLedger(state) {
  return derivedView(state, 'guild-ledger', computeLedger);
}

function computeLedger(state) {
  const steps = new Map(), done = new Map(), greeted = new Set(), routes = [], pairs = new Map();
  for (const line of state.log || []) {
    if (line?.role !== 'system') continue;
    const g = line.guildRescue;
    if (record(g) && isRescueId(g.id) && Number.isInteger(g.step)) {
      if (!steps.has(g.id)) steps.set(g.id, new Map());
      steps.get(g.id).set(g.step, g.choice || null);
      if (g.step === 4 && !done.has(g.id)) {
        done.set(g.id, {...g, turn:line.turn, text:line.text});
        if (g.partner && !g.solo && !pairs.has(g.partner)) pairs.set(g.partner, {name:g.partner, first:g.id, floor:g.floor, kind:g.kind});
      }
      if (g.step === 0 && g.dropped) steps.get(g.id).set('dropped', true);
    }
    if (record(line.guildGreet) && isRescueId(line.guildGreet.id)) greeted.add(line.guildGreet.id);
    if (record(line.guildRoute) && ['stamp', 'late'].includes(line.guildRoute.action)) routes.push({...line.guildRoute, turn:line.turn});
  }
  return {steps, done, greeted, routes, pairs};
}

export function guildRescueXp(state) {
  return RESCUE_XP * guildLedger(state).done.size;
}

// ---------------------------------------------------------------- 구조 의뢰 · 슬롯

const clearedFloors = state => [...new Set((state.tower?.clearedFloors || []).filter(n => Number.isInteger(n) && n >= 1 && floorRows.has(n)))].sort((a, b) => a - b);
export const clearedFloorList = clearedFloors;
export const highestCleared = state => Math.max(0, ...clearedFloors(state));

function terrainText(floor) {
  const row = floorRows.get(floor);
  return row ? [row.dungeonName, row.zoneName, row.environment, row.encounterType].filter(Boolean).join(' ') : '';
}

function kindFloors(state, kind, range = {}) {
  const min = Math.max(kind.minFloor ?? 1, range.minFloor ?? 1), max = Math.min(kind.maxFloor ?? 200, range.maxFloor ?? 200);
  return clearedFloors(state).filter(n => n >= min && n <= max && (!kind.terrain || kind.terrain.test(terrainText(n))));
}

function namedDone(state) {
  const ids = new Set();
  for (const info of guildLedger(state).done.values()) if (info.named) ids.add(info.named);
  return ids;
}

function namedEligible(state, named) {
  const kind = rescueKindById.get(named.kind);
  // 이름 있는 의뢰는 장부의 낯선 이름을 한 번 데려온 뒤부터 나온다.
  if (![...guildLedger(state).done.values()].some(info => !info.named)) return false;
  if (named.victim && (travellingParty(state).includes(named.victim) || npcOnActivity(state, named.victim))) return false;
  if (named.client && npcOnActivity(state, named.client)) return false;
  if (named.clientAffinity) {
    const score = characterAffinities(state).get(named.client)?.score ?? 0;
    if (score < named.clientAffinity) return false;
  }
  const floors = kindFloors(state, kind, {minFloor:named.minFloor});
  const loose = clearedFloors(state).filter(n => n >= (named.minFloor ?? kind.minFloor ?? 1) && n <= (kind.maxFloor ?? 200));
  return floors.length > 0 || (named.victim && loose.length > 0);
}

function partnerFor(state, kind, fixed = null) {
  const names = fixed ? [fixed] : kind.partners;
  const available = names.find(name => !npcOnActivity(state, name));
  return available ? {partner:available, solo:false} : {partner:names[0], solo:true};
}

function branchOfRegular(name) {
  return GUILD_BRANCHES.find(branch => branch.regulars.some(([regular]) => regular === name)) || guildBranchById.get('hq');
}

function slotStart(state, rescue, today) {
  if (!rescue.enrolled || !rescue.anchorDay || today < rescue.anchorDay) return null;
  return rescue.anchorDay + Math.floor((today - rescue.anchorDay) / RESCUE_CADENCE_DAYS) * RESCUE_CADENCE_DAYS;
}

// 슬롯 씨앗으로 만든 구조 한 건. 받기 전에는 지금 기록에서 다시 만든다(받으면 active에 고정된다).
export function rescueSpec(state, startDay) {
  const seed = hashSeed(state.id || 'slot', 'guild-rescue', startDay);
  const doneNamed = namedDone(state);
  const named = NAMED_RESCUES.find(entry => !doneNamed.has(entry.id) && namedEligible(state, entry) && hashSeed(seed, entry.id) % 2 === 0)
    || null;
  let kind, floors;
  if (named) {
    kind = rescueKindById.get(named.kind);
    floors = kindFloors(state, kind, {minFloor:named.minFloor});
    if (!floors.length) floors = clearedFloors(state).filter(n => n >= (named.minFloor ?? kind.minFloor ?? 1) && n <= (kind.maxFloor ?? 200));
  } else {
    const kinds = RESCUE_KINDS.filter(entry => kindFloors(state, entry).length);
    if (!kinds.length) return null;
    kind = pick(kinds, seed, 'kind');
    floors = kindFloors(state, kind);
  }
  if (!floors.length) return null;
  const floor = pick(floors, seed, 'floor');
  const {partner, solo} = partnerFor(state, kind, named?.partner);
  const branch = named ? guildBranchById.get(named.branch) : branchOfRegular(partner);
  const [origin] = pick(RESCUE_ORIGINS, seed, 'origin');
  const person = named?.victim
    ? {name:named.victim, origin:branch.place === 'tower0' ? 'bellgate' : branch.place, job:'고정 인물', habit:'—'}
    : named?.person ? {...named.person}
      : {name:pick(RESCUE_NAMES, seed, 'name'), origin, job:pick(RESCUE_JOBS, seed, 'job'), habit:pick(RESCUE_HABITS, seed, 'habit')};
  const heavy = floor >= 31 && floor <= 50 && ['leg', 'debris', 'fall'].includes(kind.id) && state.tower?.exploredFloors?.includes(38);
  return {id:RESCUE_PREFIX + startDay, startDay, kind:kind.id, floor, partner, solo, branch:branch.id,
    handoff:heavy ? 'sanatorium' : 'infirmary', person, ...(named ? {named:named.id} : {})};
}

// 그 층을 푼 방식(3.4). 일지가 아니라 층 공략 기록(routeBook)을 정본으로 본다.
export function rescueRouteEffect(state, floor, partner = null, solo = false) {
  const outcome = state.tower?.routeBook?.outcomes?.[floor];
  const row = floorRows.get(floor);
  let effect;
  if (outcome?.routeId === 'bypass' || outcome?.routeId === 'preserve') {
    const zone = supports.get(row?.zoneId);
    const line = LOW_FLOOR_LINES[floor] || (zone ? (outcome.routeId === 'bypass' ? zone.passage : zone.preserved) + ' 쪽으로 ' + ROUTE_EFFECTS.second.line : ROUTE_EFFECTS.second.line);
    effect = {id:'second', ...ROUTE_EFFECTS.second, line};
  } else if (outcome?.routeId === 'combat') effect = {id:'rushed', ...ROUTE_EFFECTS.rushed};
  else effect = {id:'fought', ...ROUTE_EFFECTS.fought};
  const helped = !solo && partner && (state.log || []).some(line => line?.role === 'system' && line.place === 'tower' + floor
    && !line.guildRescue && Array.isArray(line.npcParticipants) && line.npcParticipants.includes(partner));
  return {...effect, helped:helped ? {...ROUTE_EFFECTS.helped} : null};
}

// Older active rescues kept the partner's usual branch instead of the counter
// that accepted the request. Its acceptance receipt records the real town.
export function rescueLedgerBranch(state, active) {
  const receipt = (state.log || []).findLast(line => line?.role === 'system'
    && line.fieldAction === 'guild-rescue-accept' && line.guildRescue?.id === active.id
    && line.guildRescue.step === 0 && line.guildRescue.accepted === true);
  return guildBranchById.get(receipt?.guildRescue.branch)
    || townGuildBranch(receipt?.place) || guildBranchById.get(active.branch);
}

function stepLocation(state, active, step) {
  if (step === 1) {
    const branch = rescueLedgerBranch(state, active);
    return {ok:currentGuildBranch(state)?.id === branch.id, where:townLabel(branch)};
  }
  if (step === 2 || step === 3) return {ok:state.place === 'tower' + active.floor, where:floorName(active.floor)};
  if (active.handoff === 'sanatorium') return {ok:state.place === 'tower38', where:'38층 요양소'};
  const ok = state.place === 'tower0' || state.place === 'sailport';
  return {ok, where:'구난소 가마솥 (0층 문턱도시 · 돛나루 지부)'};
}

export function townLabel(branch) {
  return branch.id === 'hq' ? '0층 문턱도시 본부' : placeName(branch.place) + ' · ' + (branch.grade === '출장소' ? '길드 바깥 출장소' : '등반자 길드 지부');
}

function progressOf(state, id) {
  const steps = guildLedger(state).steps.get(id) || new Map();
  let next = 1;
  while (steps.has(next) && next <= 4) next++;
  return {steps, next:next > 4 ? null : next};
}

// 지금 게시판에 붙은 붉은 핀(받기 전) 또는 맡은 구조.
export function guildRescueBoard(state) {
  const g = guildOf(state);
  const rescue = g.rescue;
  const ledger = guildLedger(state);
  const today = day(state);
  const active = rescue.active ? describeRescue(state, rescue.active, {accepted:true}) : null;
  let pin = null;
  const start = slotStart(state, rescue, today);
  if (!rescue.active && start !== null) {
    const id = RESCUE_PREFIX + start;
    const dropped = ledger.steps.get(id)?.get('dropped');
    if (!ledger.done.has(id) && !dropped) {
      const spec = rescueSpec(state, start);
      if (spec) pin = describeRescue(state, spec, {accepted:false, endDay:start + RESCUE_CADENCE_DAYS});
    }
  }
  return {enrolled:rescue.enrolled, canEnroll:highestCleared(state) >= RESCUE_ENROLL_FLOOR, highest:highestCleared(state),
    active, pin, nextDay:start !== null ? start + RESCUE_CADENCE_DAYS : null, today};
}

function describeRescue(state, spec, {accepted, endDay = null}) {
  const kind = rescueKindById.get(spec.kind);
  const named = spec.named ? namedRescueById.get(spec.named) : null;
  const branch = accepted ? rescueLedgerBranch(state, spec)
    : currentGuildBranch(state) || guildBranchById.get(spec.branch);
  const route = rescueRouteEffect(state, spec.floor, spec.partner, spec.solo);
  const progress = accepted ? progressOf(state, spec.id) : {steps:new Map(), next:null};
  const nextStep = progress.next;
  const where = nextStep ? stepLocation(state, spec, nextStep) : null;
  const choices = accepted && nextStep && where.ok ? stepChoices(state, spec, nextStep, kind, route) : [];
  return {
    id:spec.id, kind:kind.id, kindName:kind.name, cause:kind.cause, method:kind.method, floor:spec.floor, floorName:floorName(spec.floor),
    partner:spec.partner, partners:kind.partners, solo:spec.solo, branch:branch.id, branchName:townLabel(branch), handoff:spec.handoff,
    handoffName:spec.handoff === 'sanatorium' ? '38층 요양소 · 해원결' : '구난소 가마솥 (0층 · 돛나루)',
    person:spec.person, named:named?.id || null, client:named?.client || null, victim:named?.victim || null,
    intro:named?.intro || (spec.person.origin && placeById[spec.person.origin] ? placeName(spec.person.origin) + ' 출신 ' + spec.person.job + ' ' + spec.person.name + ', ' + kind.cause + '.' : ''),
    route, accepted, endDay, startDay:spec.startDay ?? Number(spec.id.slice(RESCUE_PREFIX.length)),
    reward:{xp:RESCUE_XP, coins:rescueCoins(spec.floor), keepsake:named?.keepsake?.name || null},
    steps:RESCUE_STEP_NAMES.map((name, index) => ({name, done:progress.steps.has(index + 1), now:nextStep === index + 1})),
    nextStep, where:where?.where || '', here:Boolean(where?.ok), choices,
  };
}

// 짝 없이 혼자 갈 때의 문장. 짝의 이능 없이 같은 일을 더디게 해낸다.
function soloLine(active, step, label) {
  const who = active.person.name;
  return step === 2 ? '혼자 ' + label.replace(/다$/u, '며') + ' 한참을 헤맨다. 끝내 ' + obj(who) + ' 찾는다.'
    : '혼자 ' + label.replace(/다$/u, '고') + ' 들것을 끈다. 짝이 없으니 몇 번이고 쉬어 가며 ' + obj(who) + ' 데리고 나온다.';
}

function stepChoices(state, spec, step, kind, route) {
  const mult = spec.solo ? 2 : 1;
  if (step === 1) return [{key:'ledger', label:'서기와 장부를 본다', minutes:RESCUE_LEDGER_MINUTES, tags:['15분']}];
  if (step === 2) return kind.search.map(option => ({key:option.key, label:option.label, minutes:option.minutes * mult,
    talk:Boolean(option.talk) && !spec.solo, tags:[option.minutes * mult + '분']}));
  if (step === 3) return kind.carry.map(option => {
    const extra = route.minutes + (route.helped ? route.helped.minutes : 0);
    const minutes = Math.max(15, (RESCUE_BASE_CARRY_MINUTES + option.minutes) * mult + extra);
    const tags = [route.label + ' ' + signed(route.minutes) + '분', ...(route.helped ? [route.helped.label + ' ' + signed(route.helped.minutes) + '분'] : []),
      ...(option.minutes ? [signed(option.minutes * mult) + '분'] : []), ...(option.check ? ['근력·민첩 판정'] : [])];
    return {key:option.key, label:option.label, minutes, talk:Boolean(option.talk) && !spec.solo, check:Boolean(option.check), tags};
  });
  return [{key:'handoff', label:spec.handoff === 'sanatorium' ? '요양소에 넘긴다' : '구난소 가마솥에 넘긴다', minutes:RESCUE_HANDOFF_MINUTES, tags:['15분']}];
}
const signed = n => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n);

// ---------------------------------------------------------------- 알림 · 인사

// 탑 밖에서 새 붉은 핀이 꽂혔을 때 장면 위 한 줄.
export function guildPinNotice(state) {
  if (Number.isInteger(placeById[state.place]?.towerFloor) && state.place !== 'tower0') return null;
  const board = guildRescueBoard(state);
  if (!board.pin || guildOf(state).rescue.seenPin === board.pin.id) return null;
  const branch = guildBranchById.get(board.pin.branch);
  return {id:board.pin.id, text:(branch.id === 'hq' ? '문턱도시 본부' : branch.name) + ' 게시판에 붉은 핀이 꽂혔다.'};
}

// 구한 사람이 출신 마을에서 한 번 인사를 건넨다.
export {subj as withSubject, wa as withWa, obj as withObject, topic as withTopic};

export function guildGreeting(state) {
  if (Number.isInteger(placeById[state.place]?.towerFloor)) return null;
  const ledger = guildLedger(state);
  for (const info of ledger.done.values()) {
    if (info.named || ledger.greeted.has(info.id) || info.person?.origin !== state.place) continue;
    return {id:info.id, name:info.person.name, floor:info.floor, line:greetingLine(info), gift:originGift.get(info.person.origin) || null};
  }
  return null;
}

function greetingLine(info) {
  const name = info.person.name;
  const special = info.kind === 'leg' && info.carry === 'victim' ? '"그날 들것 위에서 본 하늘을 아직 기억해요. 부축받던 분께도 꼭 전해 주세요."'
    : info.kind === 'leg' && info.carry === 'taeyul' ? '"다리를 끌면서 걸었던 그 길, 그래서 끝까지 기억해요. 손잡이를 놓지 않게 해 줘서 고마워요."'
      : info.kind === 'relic' && info.carry === 'jaei' ? '"그때 유물을 붙잡아 준 분이 저를 기억 못 하셔도, 저는 기억할게요."'
        : '"' + info.floor + '층에서 저를 데리고 나와 준 분이죠? 고향 것이라 별건 아니지만."';
  const scarecrow = info.person.origin === 'orchardfold' ? ' 밭 가장자리에 세워 두었던 허수아비 외투는 거두어져 있다.' : '';
  return subj(name) + ' 다가와 인사한다. ' + special + ' ' + info.person.habit.replace(/다$/u, '는 버릇은 여전하다.') + scarecrow;
}

// 편지(편지 기획 5.4 주민의 편지와 같은 방식). mail.js가 읽는다.
export function guildRescueLetters(state) {
  return [...guildLedger(state).done.values()].filter(info => !info.named && validPerson(info.person) && Number.isSafeInteger(info.minute))
    .map(info => ({id:info.id, sender:info.person.name, placeName:placeName(info.person.origin), minute:info.minute,
      must:[info.floor + '층에서 길드 구조로 데려와 준 일에 고맙다', '버릇: ' + info.person.habit, '직업: ' + info.person.job]}));
}

// ---------------------------------------------------------------- 행선지 적기

export function routeDestinations(state) {
  const floors = [];
  const top = Math.min(200, highestCleared(state) + 1);
  for (let n = top; n >= 1 && floors.length < 40; n--) {
    if (state.tower?.exploredFloors?.includes(n) || n === top) floors.push('tower' + n);
  }
  const towns = (state.visited || []).filter(id => placeById[id] && !Number.isInteger(placeById[id].towerFloor) && placeById[id].region && id !== 'forestEntrance');
  return [...floors.filter(id => placeById[id]), ...towns].map(id => ({id, name:placeById[id].name}));
}

export function routeDueMinute(state, optionId) {
  const option = ROUTE_DUE_OPTIONS.find(entry => entry.id === optionId);
  if (!option) return null;
  const t = worldTime(state);
  const start = state.clock.elapsedMinutes - (t.hour * 60 + t.minute);
  const due = start + option.days * 1440 + option.hour * 60;
  return due > state.clock.elapsedMinutes ? due : null;
}

export function routeView(state) {
  const route = guildOf(state).route;
  if (!route) return null;
  const reached = (state.log || []).slice(route.logIndex).some(line => line?.place === route.to);
  const now = state.clock.elapsedMinutes;
  return {to:route.to, toName:placeName(route.to), due:route.due, dueLabel:dueLabel(state, route.due), reached, late:now > route.due,
    branch:route.branch, branchName:townLabel(guildBranchById.get(route.branch))};
}

function dueLabel(state, minute) {
  const t = worldTime(state);
  const startToday = state.clock.elapsedMinutes - (t.hour * 60 + t.minute);
  const days = Math.floor((minute - startToday) / 1440);
  const hour = Math.floor(((minute - startToday) % 1440 + 1440) % 1440 / 60);
  const when = days === 0 ? '오늘' : days === 1 ? '내일' : days === -1 ? '어제' : days > 1 ? days + '일 뒤' : (-days) + '일 전';
  return when + ' ' + String(hour).padStart(2, '0') + '시';
}

// ---------------------------------------------------------------- 공략 수당
// 층을 처음 공략하면 귀환 장부에 수당이 쌓이고, 길드 지점 창구에서 한꺼번에 받는다. 받은 층은 guild.stipend.paid에 적는다.
// 이 기능을 넣기 전에 공략한 층도 아직 받지 않은 층으로 센다(12월 7일, 사용자 결정: 소급).
export function guildStipend(state) {
  const paid = new Set(guildOf(state).stipend?.paid || []);
  const floors = clearedFloors(state).filter(floor => !paid.has(floor));
  const coins = floors.reduce((sum, floor) => sum + clearStipend(floor, Boolean(floorRows.get(floor)?.isZoneBoss)), 0);
  return {floors, coins, from:floors[0] ?? null, to:floors.at(-1) ?? null, paid:paid.size};
}

// ---------------------------------------------------------------- 창구 화면 자료

export function guildCounterView(state) {
  const branch = currentGuildBranch(state);
  const g = guildOf(state);
  const ledger = guildLedger(state);
  return {
    branch, open:Boolean(branch), stamped:branch ? g.stamps.includes(branch.id) : false,
    regulars:branch ? branchRegulars(state, branch) : [],
    stamps:GUILD_BRANCHES.map(entry => ({id:entry.id, name:entry.name, grade:entry.grade, done:g.stamps.includes(entry.id)})),
    rescue:guildRescueBoard(state), route:routeView(state), destinations:routeDestinations(state), dueOptions:ROUTE_DUE_OPTIONS,
    saved:[...ledger.done.values()].map(info => ({id:info.id, name:info.person?.name || '', origin:placeName(info.person?.origin), floor:info.floor,
      kind:rescueKindById.get(info.kind)?.name || '', partner:info.solo ? '혼자' : info.partner, greeted:ledger.greeted.has(info.id), named:info.named || null})).reverse(),
    pairs:[...ledger.pairs.values()].map(pair => ({...pair, kindName:rescueKindById.get(pair.kind)?.name || ''})),
    returns:ledger.routes.slice(-8).reverse().map(entry => ({...entry, toName:placeName(entry.to)})),
    stipend:guildStipend(state),
    purchase:guildPurchaseView(state),
    revision:state.field?.revision ?? 0,
  };
}

// 장면 버튼의 붉은 핀 표시.
export function guildBadge(state) {
  const board = guildRescueBoard(state);
  return board.pin ? 1 : 0;
}

// ---------------------------------------------------------------- 행동

function requireBranch(state) {
  const branch = currentGuildBranch(state);
  if (!branch) throw Error('길드 지점 창구에서만 할 수 있어. 0층 문턱도시 본부나 도시의 길드 지부로 가 줘.');
  return branch;
}

// 전서구 횃대를 갖춘 등반자는 지부가 없는 안전한 바깥 마을에서도 공략 수당 정산과 행선지 귀환 장부를 처리할 수 있다.
function requireBranchOrPigeon(state) {
  const branch = currentGuildBranch(state);
  if (branch) return branch;
  const floor = placeById[state?.place]?.towerFloor;
  const inOuterDungeon = Boolean(state?.field?.outerDungeons && Object.values(state.field.outerDungeons).some(e => e && e.inside === true));
  const safeOuterTown = Boolean(state?.place && placeById[state.place] && !Number.isInteger(floor) && state.place !== 'forestEntrance' && !combatEngaged(state) && !inOuterDungeon);
  if (safeOuterTown && hasGuildPigeonPerch(state)) {
    const homeCity = state?.home?.city || state?.player?.homeCity || '';
    return GUILD_BRANCHES.find(b => b.place === homeCity) || guildBranchById.get('hq');
  }
  return requireBranch(state);
}

export function performGuildAction(state, {type, id, choice}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  const g = ensureGuild(state);
  if (type === 'guild-register') {
    const branch = requireBranch(state);
    if (g.stamps.includes(branch.id)) throw Error('이 지점 도장은 이미 받았어.');
    const affRule = affiliationGuildRegisterRule(state, branch.id);
    if (affRule.blocked) throw Error(affRule.blocked);
    if (affRule.fee > 0) {
      if ((state.field?.coins ?? 0) < affRule.fee) {
        throw Error(`등록비 ${formatMoney(affRule.fee)}이 부족해 (${affRule.note}).`);
      }
      state.field.coins -= affRule.fee;
    }
    g.stamps.push(branch.id);
    const feeNote = affRule.fee > 0 ? ` (${affRule.note} 차감)` : '';
    return {text:'길드 ' + branch.name + '에 등반패를 내밀었다. 서기가 장부에 이름을 옮겨 적고 등반패에 ' + branch.name + ' 도장을 찍는다' + feeNote + '. (등반패 도장 ' + g.stamps.length + '/' + GUILD_BRANCHES.length + ')',
      extra:{guildStamp:branch.id, ...(affRule.fee > 0 ? {guildRegisterFee: affRule.fee} : {})}};
  }
  if (type === 'guild-stipend') {
    const branch = requireBranchOrPigeon(state);
    const due = guildStipend(state);
    if (!due.floors.length) throw Error('받을 공략 수당이 없어. 층을 새로 공략하면 귀환 장부에 쌓여.');
    if (!Number.isSafeInteger(state.field.coins + due.coins)) throw Error('보유금이 저장 한도에 도달했어.');
    state.field.coins += due.coins;
    g.stipend = {paid:[...new Set([...(g.stipend?.paid || []), ...due.floors])].sort((a, b) => a - b)};
    const span = due.floors.length === 1 ? due.from + '층' : due.from + '~' + due.to + '층 사이 ' + due.floors.length + '개 층';
    return {text:'길드 ' + branch.name + ' 창구에 귀환 장부를 내밀었다. 서기가 새로 공략한 ' + span + '의 기록을 하나씩 짚어 확인하고 공략 수당을 세어 내준다. ' + formatMoney(due.coins) + '.',
      extra:{guildStipend:{floors:due.floors.length, from:due.from, to:due.to, coins:due.coins}}};
  }
  if (type === PURCHASE_ACTION) {
    const branch = requireBranch(state);
    const {offer, quantity, coins} = sellToGuild(state, g, id, choice);
    return {text:'길드 ' + branch.name + ' 수매 창구에 「' + offer.name + '」 ' + quantity + '개를 올렸다. 서기가 하나씩 저울에 달아 보고 수매 장부에 적는다. ' + formatMoney(coins) + '. (이번 이레 ' + (offer.sold + quantity) + '/' + PURCHASE_LIMIT + ')',
      extra:{guildPurchase:{id:offer.id, quantity, coins}}};
  }
  if (type === 'guild-enroll') {
    const branch = requireBranch(state);
    if (id === 'on') {
      if (g.rescue.enrolled) throw Error('이미 구조 명부에 이름이 올라 있어.');
      if (highestCleared(state) < RESCUE_ENROLL_FLOOR) throw Error(RESCUE_ENROLL_FLOOR + '층 이상 공략한 등반자만 구조 명부에 이름을 올릴 수 있어.');
      g.rescue.enrolled = true;
      g.rescue.anchorDay = day(state);
      g.rescue.seenPin = null;
      return {text:branch.name + ' 서기가 구조 명부에 이름을 올린다. "사흘에 한 번쯤 붉은 핀이 꽂힐 거예요. 공략한 층에서만 부릅니다."', extra:{guildEnroll:'on'}};
    }
    if (id === 'off') {
      if (!g.rescue.enrolled) throw Error('구조 명부에 이름이 없어.');
      g.rescue.enrolled = false;
      g.rescue.anchorDay = null;
      return {text:branch.name + ' 서기가 구조 명부에서 이름에 줄을 긋는다. "언제든 다시 올려요."', extra:{guildEnroll:'off'}};
    }
    throw Error('구조 명부 선택을 다시 확인해 줘.');
  }
  if (type === 'guild-route') {
    const branch = requireBranchOrPigeon(state);
    if (g.route) throw Error('이미 적어 둔 행선지가 있어. 귀환 도장을 받거나 지운 뒤 다시 적어 줘.');
    if (!routeDestinations(state).some(entry => entry.id === id)) throw Error('행선지를 다시 골라 줘.');
    const due = routeDueMinute(state, choice);
    if (due === null) throw Error('귀환 예정을 다시 골라 줘. 이미 지난 때는 적을 수 없어.');
    g.route = {to:id, due, at:state.clock.elapsedMinutes, branch:branch.id, logIndex:(state.log || []).length};
    return {text:'행선지 적기 · ' + placeName(id) + ', 귀환 예정 ' + dueLabel(state, due) + '. 서기가 말한다. "안 적으면 아무도 찾으러 안 가요."',
      extra:{guildRoute:{action:'set', to:id, due}}};
  }
  if (type === 'guild-route-close') {
    const branch = requireBranchOrPigeon(state);
    const view = routeView(state);
    if (!view) throw Error('적어 둔 행선지가 없어.');
    if (id === 'clear') {
      g.route = null;
      return {text:'적어 둔 행선지(' + view.toName + ')를 지웠다.', extra:{guildRoute:{action:'clear', to:view.to}}};
    }
    if (id !== 'stamp') throw Error('귀환 장부 선택을 다시 확인해 줘.');
    if (!view.reached) throw Error(view.toName + '에 다녀온 뒤 도장을 받을 수 있어. 가지 않았다면 행선지를 지워 줘.');
    g.route = null;
    const late = view.late;
    return {text:late ? view.toName + '에서 돌아왔다. 예정을 넘겨 서기가 장부 귀퉁이에 늦은 표시를 한다. "다음엔 넉넉히 적어요."'
      : view.toName + '에서 예정 안에 돌아왔다. ' + branch.name + ' 서기가 귀환 장부에 도장을 찍는다.',
    extra:{guildRoute:{action:late ? 'late' : 'stamp', to:view.to}}};
  }
  if (type === 'guild-pin-seen') {
    const board = guildRescueBoard(state);
    if (!board.pin || board.pin.id !== id) throw Error('지금 붙은 붉은 핀이 아니야.');
    g.rescue.seenPin = id;
    return {text:board.pin.branchName + ' 게시판의 붉은 핀을 기억해 둔다.', extra:{}, silent:true};
  }
  if (type === 'guild-rescue-accept') {
    const branch = requireBranch(state);
    if (g.rescue.active) throw Error('맡은 구조를 먼저 마쳐 줘.');
    const board = guildRescueBoard(state);
    if (!board.pin || board.pin.id !== id) throw Error('게시판의 붉은 핀이 바뀌었어. 다시 확인해 줘.');
    const spec = rescueSpec(state, board.pin.startDay);
    g.rescue.active = {id:spec.id, kind:spec.kind, floor:spec.floor, partner:spec.partner, solo:spec.solo, branch:branch.id,
      handoff:spec.handoff, person:spec.person, acceptedDay:day(state), ...(spec.named ? {named:spec.named} : {})};
    g.rescue.seenPin = id;
    const where = townLabel(branch);
    return {text:'붉은 핀을 뽑았다 · ' + floorName(spec.floor) + ' · ' + rescueKindById.get(spec.kind).name + '. ' + pairLine(spec, where),
      extra:{guildRescue:{id:spec.id, step:0, accepted:true, floor:spec.floor, kind:spec.kind, branch:branch.id}}};
  }
  if (type === 'guild-rescue-drop') {
    const active = g.rescue.active;
    if (!active || active.id !== id) throw Error('맡은 구조가 아니야.');
    g.rescue.active = null;
    return {text:'구조 의뢰를 내려놓았다. 장부의 이름은 다른 등반대가 데려온다.', extra:{guildRescue:{id, step:0, dropped:true}}};
  }
  if (type === 'guild-rescue-step') return rescueStep(state, g, id, choice);
  if (type === 'guild-greet') {
    const greeting = guildGreeting(state);
    if (!greeting || greeting.id !== id) throw Error('지금 인사를 건네는 사람이 없어.');
    const gift = greeting.gift;
    if (gift) state.items[gift] = (state.items[gift] || 0) + 1;
    return {text:greeting.line + (gift ? ' 고향 특산품을 하나 건네받았다.' : ''), extra:{guildGreet:{id, ...(gift ? {gift} : {})}}};
  }
  throw Error('알 수 없는 길드 행동이야.');
}

function pairLine(spec, where) {
  return spec.solo ? '구조 짝이 될 사람이 모두 다른 일로 떠나 있어 혼자 간다(시간 두 배). ' + where + '에서 장부부터 본다.'
    : '구조 짝 ' + subj(spec.partner) + ' ' + where + '에서 기다린다.';
}

export function performNarratedRescueStep(state, {id, choice}) {
  return rescueStep(state, ensureGuild(state), id, choice, {advanceTime:false});
}

function rescueStep(state, g, id, choice, {advanceTime = true} = {}) {
  const active = g.rescue.active;
  if (!active || active.id !== id) throw Error('맡은 구조가 아니야.');
  const view = describeRescue(state, active, {accepted:true});
  const step = view.nextStep;
  if (!step) throw Error('이미 끝난 구조야.');
  if (!view.here) throw Error(view.where + '에서 이어 갈 수 있어.');
  const narrated = !advanceTime && (step === 2 || step === 3) && choice === 'narrated';
  const option = narrated ? {key:'narrated', minutes:0} : view.choices.find(entry => entry.key === choice);
  if (!option) throw Error('고를 방식을 다시 확인해 줘.');
  const kind = rescueKindById.get(active.kind);
  const named = active.named ? namedRescueById.get(active.named) : null;
  const partner = active.solo ? null : active.partner;
  const base = {id, step, choice:option.key, floor:active.floor, kind:active.kind, partner:active.partner, solo:active.solo};
  let minutes = option.minutes, text;
  if (step === 1) {
    const intro = named?.intro || (placeName(active.person.origin) + ' 출신 ' + active.person.job + ' ' + active.person.name + ', 귀환 예정을 넘겼다. 마지막 목격은 ' + floorName(active.floor) + '.');
    text = '장부 · 서기가 붉은 줄 하나를 짚는다. ' + intro + (partner ? ' ' + subj(partner) + ' 와 있다. 짝의 방식 — ' + kind.method : ' 짝 없이 혼자 길을 나선다.');
  } else if (narrated) {
    text = step === 2 ? '찾기 · 장면에서 조난자를 찾아 위치를 확인했다.' : '데려오기 · 장면에서 조난자를 위험한 자리 밖으로 데리고 나왔다.';
  } else if (step === 2) {
    const entry = kind.search.find(row => row.key === option.key);
    text = '찾기 · ' + (partner ? entry.result : soloLine(active, 2, entry.label));
  } else if (step === 3) {
    const entry = kind.carry.find(row => row.key === option.key);
    let result = entry.result;
    if (entry.check) {
      const value = Math.max(effectiveStat(state, 'STR') ?? 0, effectiveStat(state, 'DEX') ?? 0);
      const need = 10 + Math.floor(active.floor / 20);
      if (value < need) {
        minutes += 30;
        result = entry.failResult;
      }
      base.check = {value, need, passed:value >= need};
    }
    const route = rescueRouteEffect(state, active.floor, active.partner, active.solo);
    text = '데려오기 · ' + route.line + (route.helped ? ' ' + route.helped.line : '') + ' ' + (partner ? result : soloLine(active, 3, entry.label));
  } else {
    const coins = rescueCoins(active.floor);
    if (!Number.isSafeInteger(state.field.coins + coins)) throw Error('보유금이 저장 한도에 도달했어.');
    state.field.coins += coins;
    const ledger = guildLedger(state);
    const firstPair = partner && !ledger.pairs.has(partner);
    const keepsake = named ? guildKeepsakeFor(named.id) : null;
    if (keepsake) state.items[keepsake.id] = (state.items[keepsake.id] || 0) + 1;
    const handoff = active.handoff === 'sanatorium'
      ? '38층 요양소에서 해원결이 조난자를 받는다. 밤이면 권파도가 격리 병동 쪽 문을 먼저 열어 침상을 비워 둔다.'
      : '구난소 가마솥 곁에 조난자를 내려놓는다. 당번이 국 한 그릇부터 내민다.';
    // 고정 인물이 조난된 의뢰는 의뢰인 +5 · 조난자 +5(3.7). 의뢰인이 구조 짝이면 짝 몫 대신 +5를 받는다.
    const clientBonus = Boolean(named?.victim && named.client);
    const pairPoints = partner && !(clientBonus && named.client === partner) ? (firstPair ? 3 : 2) : 0;
    const rewardText = [formatMoney(coins) + ' 길드 수당', keepsake && keepsake.name + ' ×1', pairPoints && partner + ' 신뢰 +' + pairPoints,
      clientBonus && named.client + ' 신뢰 +5', named?.victim && named.victim + ' 신뢰 +5'].filter(Boolean).join(' · ');
    text = '인계 · ' + handoff + (named ? ' ' + named.outro : ' ' + subj(active.person.name) + ' 고개를 숙인다. 나중에 ' + placeName(active.person.origin) + '에서 인사하겠다고 한다.')
      + (firstPair ? ' 수첩에 ' + wa(partner) + ' 처음 짝을 지은 구조로 한 줄 남긴다.' : '') + ' ' + rewardText + ' 획득 · 원정 +' + RESCUE_XP + ' XP.';
    const shifts = [
      ...(clientBonus ? [{person:named.client, points:5}] : []),
      ...(named?.victim ? [{person:named.victim, points:5}] : []),
    ];
    g.rescue.active = null;
    if (advanceTime) advanceWorldClock(state, minutes);
    return {text, settled:true, extra:{
      guildRescue:{...base, step:4, person:active.person, carry:carryChoice(state, id), minute:state.clock.elapsedMinutes, ...(named ? {named:named.id} : {})},
      ...(pairPoints ? {questAffinity:{person:partner, points:pairPoints}} : {}),
      ...(shifts.length ? {affinityShift:shifts} : {}),
    }};
  }
  if (advanceTime) advanceWorldClock(state, minutes);
  return {text:text + (advanceTime ? ' (' + minutes + '분)' : ''), extra:{guildRescue:base}};
}

function carryChoice(state, id) {
  return guildLedger(state).steps.get(id)?.get(3) || null;
}

export function guildPrompt(state) {
  const active = guildOf(state).rescue.active;
  if (!active) return '';
  const view = describeRescue(state, active, {accepted:true});
  return '길드 구조 의뢰 진행 중: ' + view.floorName + ' ' + view.kindName + ' · 조난자 ' + view.person.name + (view.solo ? ' · 혼자' : ' · 구조 짝 ' + view.partner)
    + ' · 다음 단계 ' + (view.nextStep ? RESCUE_STEP_NAMES[view.nextStep - 1] + '(' + view.where + ')' : '없음') + '. 구조 행동 단추 또는 해당 장소에서 실제로 완료한 구조 행동으로 한 단계씩 진행한다. 계획·전언·도착만으로는 완료되지 않는다.';
}
