// 등반자 길드 G2 합동 원정 (GUILD-PLAN.md 4절). 고정 인물이 대장인 원정에 합류한다.
// 저장(field.guild.expedition.active)에는 지금 합류한 원정만 둔다. 막 진행·결말·사이 기록은 일지 영수증에서 다시 읽는다.
import {placeById} from './data.js';
import {continentInfo, continentOf} from './continents-data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {advanceWorldClock, adventureDay} from './world-clock.js';
import {formatMoney} from './currency.js';
import {travellingParty} from './party.js';
import {npcOnActivity} from './npc-activities.js';
import {effectiveStat} from './stat-growth.js';
import {derivedView} from './derived-cache.js';
import {guildBranchById, GUILD_BRANCHES, RESCUE_STEP_NAMES} from './guild-data.js';
import {clearedFloorList, currentGuildBranch, guildRescueBoard, hashSeed, initialGuild, townLabel, withSubject, withTopic, withWa} from './guild.js';
import {
  EXPEDITION_ACT_NAMES, EXPEDITION_CAMP_MINUTES, EXPEDITION_CHECK_MINUTES, EXPEDITION_FORK_MINUTES, EXPEDITION_XP,
  OVERSEAS_ACT_NAMES, OVERSEAS_CAMP_MINUTES, OVERSEAS_EXPEDITIONS, OVERSEAS_REWARD,
  REGULAR_CADENCE_DAYS, REGULAR_KINDS, RELAY_OPTIONS, STORY_EXPEDITIONS, STORY_REWARD, expeditionKeepsakeFor,
  overseasExpeditionById, regularCoins, regularKindById, storyExpeditionById,
} from './guild-expedition-data.js';

export {EXPEDITION_ACT_NAMES} from './guild-expedition-data.js';

const floorRows = new Map(TOWER_FLOORS.map(row => [row.floor, row]));
const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const day = state => adventureDay(state.clock) + 1;
const floorName = floor => floor + '층 ' + (floorRows.get(floor)?.dungeonName || '');
const REGULAR_ACTS = Object.freeze(['출발 점검', '현장 일']);
const MAX_STORY_POSTINGS = 3; // 36편으로 늘린 뒤 한 번에 세 편까지 붙인다(12월 8일, 그전에는 두 편).
const MAX_OVERSEAS_POSTINGS = 2; // 해외 원정 공고는 지점당 최대 두 편까지 함께 붙인다.
const overseasPlaceLabel = placeId => {
  const place = placeById[placeId];
  if (!place) return placeId;
  const cont = continentInfo(continentOf(placeId));
  return cont.id === 'tower' ? place.name : `${cont.name} · ${place.name}`;
};

function guildOf(state) {
  return state.field?.guild ?? initialGuild();
}

function ensureExpedition(state) {
  if (!state.field.guild) state.field.guild = initialGuild();
  if (!state.field.guild.expedition) state.field.guild.expedition = {active:null};
  return state.field.guild.expedition;
}

// ---------------------------------------------------------------- 일지에서 읽는 원정 장부

export function expeditionLedger(state) {
  return derivedView(state, 'guild-expedition-ledger', computeLedger);
}

function computeLedger(state) {
  const acts = new Map(), done = new Map(), dropped = new Set();
  for (const line of state.log || []) {
    if (line?.role !== 'system' || !record(line.guildExpedition)) continue;
    const g = line.guildExpedition;
    if (typeof g.id !== 'string') continue;
    if (g.dropped) {
      // 빠진 원정은 처음부터 다시 한다. 이야기 공고는 한 번뿐인 원고라 게시판에 도로 붙고(잘못 눌러도 잃지 않는다),
      // 정기 공고만 그 회차가 끝날 때까지 내려간다.
      acts.delete(g.id);
      if (!storyExpeditionById.has(g.id) && !overseasExpeditionById.has(g.id)) dropped.add(g.id);
      continue;
    }
    if (!Number.isInteger(g.act)) continue;
    if (!acts.has(g.id)) acts.set(g.id, new Map());
    acts.get(g.id).set(g.act, g.choice || null);
    if (g.done && !done.has(g.id)) done.set(g.id, {...g, turn:line.turn});
  }
  return {acts, done, dropped};
}

export function guildExpeditionXp(state) {
  let total = 0;
  for (const info of expeditionLedger(state).done.values()) {
    total += info.kind === 'overseas' ? OVERSEAS_REWARD.xp : EXPEDITION_XP;
  }
  return total;
}

// 두 사람 사이에 남은 한 줄(4.4 사이 기록). 수치는 없다.
export function pairNotes(state) {
  const notes = [];
  for (const info of expeditionLedger(state).done.values()) {
    if (!['story', 'overseas'].includes(info.kind) || !info.note || !info.companion) continue;
    notes.push({a:info.leader, b:info.companion, line:withWa(info.leader) + ' ' + info.companion + ' · ' + info.note, id:info.id});
  }
  return notes;
}

// ---------------------------------------------------------------- 공고

const available = (state, name) => !npcOnActivity(state, name);

function storyFloors(state, story) {
  const [min, max] = story.floors;
  return clearedFloorList(state).filter(n => n >= min && n <= max);
}

function storyFloor(state, story) {
  const floors = storyFloors(state, story);
  if (!floors.length) return null;
  return floors[hashSeed(state.id || 'slot', 'guild-expedition', story.id) % floors.length];
}

function storyOpen(state, story, ledger) {
  if (ledger.done.has(story.id) || ledger.dropped.has(story.id)) return false;
  if (![story.leader, story.companion].every(name => available(state, name))) return false;
  if (story.needsExplored && !state.tower?.exploredFloors?.includes(story.needsExplored)) return false;
  return storyFloor(state, story) !== null;
}

function regularSlot(state, branch) {
  const today = day(state);
  const start = 1 + Math.floor((today - 1) / REGULAR_CADENCE_DAYS) * REGULAR_CADENCE_DAYS;
  const id = 'gxr.' + branch.id + '.' + start;
  const seed = hashSeed(state.id || 'slot', 'guild-regular', id);
  const leaders = branch.regulars.map(([name]) => name).filter(name => available(state, name));
  const floors = clearedFloorList(state);
  if (!leaders.length || !floors.length) return null;
  const leader = leaders[seed % leaders.length];
  const kind = REGULAR_KINDS[hashSeed(seed, 'kind') % REGULAR_KINDS.length];
  const floor = floors[hashSeed(seed, 'floor') % floors.length];
  return {id, kind:'regular', regularKind:kind.id, leader, companion:null, floor, branch:branch.id, startDay:start, endDay:start + REGULAR_CADENCE_DAYS};
}

function overseasOpen(state, entry, ledger) {
  if (ledger.done.has(entry.id) || ledger.dropped.has(entry.id)) return false;
  if (!Object.hasOwn(placeById, entry.targetPlace)) return false;
  return [entry.leader, entry.companion].every(name => available(state, name));
}

function specOf(state, id) {
  const story = storyExpeditionById.get(id);
  if (story) {
    const floor = storyFloor(state, story);
    return floor === null ? null : {id, kind:'story', leader:story.leader, companion:story.companion, floor, branch:story.branch};
  }
  const overseas = overseasExpeditionById.get(id);
  if (overseas) {
    return Object.hasOwn(placeById, overseas.targetPlace)
      ? {id, kind:'overseas', leader:overseas.leader, companion:overseas.companion, floor:null, targetPlace:overseas.targetPlace, branch:overseas.branch}
      : null;
  }
  const match = /^gxr\.([a-z]+)\.(\d+)$/u.exec(id);
  const branch = match && guildBranchById.get(match[1]);
  const slot = branch && regularSlot(state, branch);
  return slot && slot.id === id ? slot : null;
}

// 지점 게시판의 원정 공고. 이야기·해외 공고는 모든 지점에 같이 붙고, 정기 공고는 그 지점 것만 붙는다.
export function expeditionPostings(state, branch = currentGuildBranch(state)) {
  const ledger = expeditionLedger(state);
  const active = guildOf(state).expedition?.active || null;
  const list = [];
  if (active) list.push(describe(state, active, {accepted:true}));
  if (!branch) return list;
  for (const story of STORY_EXPEDITIONS) {
    if (list.filter(entry => entry.kind === 'story' && !entry.accepted).length >= MAX_STORY_POSTINGS) break;
    if (active?.id === story.id || !storyOpen(state, story, ledger)) continue;
    list.push(describe(state, specOf(state, story.id), {accepted:false}));
  }
  // 해외 원정 공고: 현재 지점이 출발지인 원정을 먼저 보여 주고, 최대 2편까지 붙인다.
  const orderedOverseas = [
    ...OVERSEAS_EXPEDITIONS.filter(entry => entry.branch === branch.id),
    ...OVERSEAS_EXPEDITIONS.filter(entry => entry.branch !== branch.id),
  ];
  for (const entry of orderedOverseas) {
    if (list.filter(item => item.kind === 'overseas' && !item.accepted).length >= MAX_OVERSEAS_POSTINGS) break;
    if (active?.id === entry.id || !overseasOpen(state, entry, ledger)) continue;
    list.push(describe(state, specOf(state, entry.id), {accepted:false}));
  }
  const slot = regularSlot(state, branch);
  if (slot && active?.id !== slot.id && !ledger.done.has(slot.id) && !ledger.dropped.has(slot.id)) list.push(describe(state, slot, {accepted:false}));
  return list;
}

function actPlace(spec, act) {
  if (act === 1) return {branch:spec.branch};
  if (spec.kind === 'overseas') {
    const entry = overseasExpeditionById.get(spec.id);
    return {place: act === 3 && entry?.campPlace ? entry.campPlace : entry.targetPlace};
  }
  if (spec.kind === 'story' && act === 3) {
    const story = storyExpeditionById.get(spec.id);
    if (story.campPlace) return {place:story.campPlace};
  }
  return {place:'tower' + spec.floor};
}

function placeLabel(spec, act) {
  const at = actPlace(spec, act);
  if (at.branch) return townLabel(guildBranchById.get(at.branch));
  if (spec.kind === 'overseas') return overseasPlaceLabel(at.place);
  return at.place === 'tower' + spec.floor ? floorName(spec.floor) : placeById[at.place]?.name || at.place;
}

function atActPlace(state, spec, act) {
  const at = actPlace(spec, act);
  if (at.branch) return currentGuildBranch(state)?.id === at.branch;
  return state.place === at.place;
}

function describe(state, spec, {accepted}) {
  const story = spec.kind === 'story' ? storyExpeditionById.get(spec.id)
    : spec.kind === 'overseas' ? overseasExpeditionById.get(spec.id) : null;
  const overseas = spec.kind === 'overseas';
  const kind = spec.kind === 'regular' ? regularKindById.get(spec.regularKind) : null;
  const names = overseas ? OVERSEAS_ACT_NAMES : story ? EXPEDITION_ACT_NAMES : REGULAR_ACTS;
  const acts = accepted ? expeditionLedger(state).acts.get(spec.id) || new Map() : new Map();
  let next = 1;
  while (acts.has(next) && next <= names.length) next++;
  const nextAct = accepted && next <= names.length ? next : null;
  const here = nextAct ? atActPlace(state, spec, nextAct) : false;
  const rewardRule = overseas ? OVERSEAS_REWARD : STORY_REWARD;
  const destLabel = overseas ? overseasPlaceLabel(spec.targetPlace || story?.targetPlace) : floorName(spec.floor);
  return {
    id:spec.id, kind:spec.kind, accepted, title:story ? story.title : kind.name + ' · ' + spec.leader,
    leader:spec.leader, companion:spec.companion, extras:story?.extras || [], floor:spec.floor, floorName:destLabel,
    targetPlace:overseas ? (spec.targetPlace || story?.targetPlace) : null,
    branch:spec.branch, branchName:townLabel(guildBranchById.get(spec.branch)),
    purpose:story ? story.purpose : kind.purpose(spec.leader), relay:Boolean(story?.fork.relay), no:story?.no || null,
    reward:story ? {xp:overseas ? OVERSEAS_REWARD.xp : EXPEDITION_XP, coins:rewardRule.coins, keepsake:story.keepsake.name, affinity:spec.leader + ' +' + rewardRule.leader + ' · ' + spec.companion + ' +' + rewardRule.companion}
      : {xp:EXPEDITION_XP, coins:regularCoins(spec.floor), material:kind.material, affinity:spec.leader + ' +2'},
    acts:names.map((name, index) => ({name, done:acts.has(index + 1), now:nextAct === index + 1})),
    nextAct, where:nextAct ? placeLabel(spec, nextAct) : '', here, endDay:spec.endDay || null,
    choices:accepted && nextAct && here ? actChoices(state, spec, nextAct, acts) : [],
    sceneText:accepted && nextAct && here ? actText(state, spec, nextAct, acts) : '',
  };
}

function actText(state, spec, act, acts) {
  const story = spec.kind === 'story' ? storyExpeditionById.get(spec.id)
    : spec.kind === 'overseas' ? overseasExpeditionById.get(spec.id) : null;
  if (act === 1) return story ? story.check : regularKindById.get(spec.regularKind).purpose(spec.leader);
  if (!story) return regularKindById.get(spec.regularKind).purpose(spec.leader);
  if (act === 2) return story.fork.text;
  const lead = story.camp.lead?.[acts.get(2)] || '';
  return [lead, story.camp.text].filter(Boolean).join(' ');
}

function actChoices(state, spec, act, acts) {
  const story = spec.kind === 'story' ? storyExpeditionById.get(spec.id)
    : spec.kind === 'overseas' ? overseasExpeditionById.get(spec.id) : null;
  if (act === 1) {
    const party = travellingParty(state).filter(name => name !== spec.leader && name !== spec.companion);
    return [{key:'check', label:'출발 점검을 마치고 떠난다' + (party.length ? ' · ' + party[0] + ' 셋째 자리' : ''), minutes:EXPEDITION_CHECK_MINUTES, tags:['15분']}];
  }
  if (!story) return regularKindById.get(spec.regularKind).options.map(option => ({key:option.key, label:option.label, minutes:option.minutes, tags:[option.minutes + '분'],
    side:option.key === 'leader' ? '대장 편' : '내 제안'}));
  if (act === 2) {
    if (story.fork.relay) return RELAY_OPTIONS.map(option => {
      const row = story.fork.options.find(entry => entry.key === option.key);
      const minutes = EXPEDITION_FORK_MINUTES + (row.minutes || 0);
      return {key:option.key, label:option.label, minutes, tags:[minutes + '분'], side:'말 전하기'};
    });
    return story.fork.options.map(option => {
      const minutes = EXPEDITION_FORK_MINUTES + (option.minutes || 0);
      const side = option.key === 'leader' ? '대장 편' : option.key === 'companion' ? '동행 편' : '절충';
      return {key:option.key, label:option.label, minutes, side, check:option.check || null,
        tags:[side, ...(option.check ? ['지혜 판정 · 실패 +30분'] : []), minutes + '분']};
    });
  }
  const campMinutes = spec.kind === 'overseas' ? OVERSEAS_CAMP_MINUTES : EXPEDITION_CAMP_MINUTES;
  return story.camp.options.map(option => ({key:option.key, label:option.label, minutes:campMinutes, tags:[spec.kind === 'overseas' ? '현지 결말' : '야영 · 결말'], side:'결말'}));
}

// ---------------------------------------------------------------- 행동

export const EXPEDITION_ACTIONS = Object.freeze(['guild-expedition-join', 'guild-expedition-act', 'guild-expedition-drop']);

export function performExpeditionAction(state, {type, id, choice}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  const expedition = ensureExpedition(state);
  if (type === 'guild-expedition-join') {
    const branch = currentGuildBranch(state);
    if (!branch) throw Error('길드 지점 창구에서 공고를 보고 합류할 수 있어.');
    if (expedition.active) throw Error('합류한 원정을 먼저 마쳐 줘.');
    const posting = expeditionPostings(state, branch).find(entry => entry.id === id && !entry.accepted);
    if (!posting) throw Error('게시판의 원정 공고가 바뀌었어. 다시 확인해 줘.');
    const spec = specOf(state, id);
    expedition.active = {id, kind:spec.kind, floor:spec.floor, leader:spec.leader, companion:spec.companion, branch:spec.branch,
      acceptedDay:day(state), ...(spec.targetPlace ? {targetPlace:spec.targetPlace} : {}), ...(spec.regularKind ? {regularKind:spec.regularKind} : {})};
    const where = townLabel(guildBranchById.get(spec.branch));
    const dest = spec.kind === 'overseas' ? overseasPlaceLabel(spec.targetPlace) : floorName(spec.floor);
    return {text:'원정 공고에 합류했다 · 「' + posting.title + '」 · ' + dest + '. 출발 점검은 ' + where + '에서 한다.',
      extra:{guildExpedition:{id, act:0, kind:spec.kind, floor:spec.floor, ...(spec.targetPlace ? {targetPlace:spec.targetPlace} : {}), leader:spec.leader, companion:spec.companion}}};
  }
  if (type === 'guild-expedition-drop') {
    const active = expedition.active;
    if (!active || active.id !== id) throw Error('합류한 원정이 아니야.');
    expedition.active = null;
    const story = storyExpeditionById.get(id) || overseasExpeditionById.get(id);
    return {text:story ? '원정에서 빠졌다. 「' + story.title + '」 공고는 게시판에 다시 붙는다. 합류하면 출발 점검부터 다시 한다.'
      : '원정에서 빠졌다. ' + withTopic(active.leader) + ' 다른 일손을 구해 떠난다.', extra:{guildExpedition:{id, dropped:true}}};
  }
  if (type === 'guild-expedition-act') return expeditionAct(state, expedition, id, choice);
  throw Error('알 수 없는 원정 행동이야.');
}

function expeditionAct(state, expedition, id, choice) {
  const active = expedition.active;
  if (!active || active.id !== id) throw Error('합류한 원정이 아니야.');
  const view = describe(state, active, {accepted:true});
  if (!view.nextAct) throw Error('이미 끝난 원정이야.');
  if (!view.here) throw Error(view.where + '에서 이어 갈 수 있어.');
  const option = view.choices.find(entry => entry.key === choice);
  if (!option) throw Error('고를 방식을 다시 확인해 줘.');
  const story = active.kind === 'story' ? storyExpeditionById.get(active.id)
    : active.kind === 'overseas' ? overseasExpeditionById.get(active.id) : null;
  const act = view.nextAct;
  const base = {id, act, choice:option.key, kind:active.kind, floor:active.floor, ...(active.targetPlace ? {targetPlace:active.targetPlace} : {}), leader:active.leader, companion:active.companion};
  let minutes = option.minutes, text;
  if (act === 1) {
    const party = travellingParty(state).filter(name => name !== active.leader && name !== active.companion);
    text = '출발 점검 · ' + view.sceneText + (party.length ? ' ' + party[0] + '도 셋째 자리로 따라나선다.' : '');
  } else if (story && act === 2) {
    const row = story.fork.options.find(entry => entry.key === option.key);
    let result = row.result;
    if (row.check) {
      const value = effectiveStat(state, row.check) ?? 0;
      const passed = value >= 10;
      if (!passed) {
        minutes += 30;
        result += ' 절충을 찾느라 시간이 더 들었다.';
      }
      base.check = {stat:row.check, value, passed};
    }
    text = (active.kind === 'overseas' ? '현지 조사 · ' : '길 위의 갈림 · ') + (story.fork.relay ? story.fork.text + ' ' : '') + result;
  } else if (story && act === 3) {
    const row = story.camp.options.find(entry => entry.key === option.key);
    return settleStory(state, expedition, story, active, base, row, view.sceneText, minutes);
  } else {
    const kind = regularKindById.get(active.regularKind);
    const row = kind.options.find(entry => entry.key === option.key);
    return settleRegular(state, expedition, kind, active, base, row, minutes);
  }
  advanceWorldClock(state, minutes);
  return {text:text + ' (' + minutes + '분)', extra:{guildExpedition:base}};
}

function settleStory(state, expedition, story, active, base, row, lead, minutes) {
  const isOverseas = active.kind === 'overseas';
  const reward = isOverseas ? OVERSEAS_REWARD : STORY_REWARD;
  const xp = isOverseas ? OVERSEAS_REWARD.xp : EXPEDITION_XP;
  if (!Number.isSafeInteger(state.field.coins + reward.coins)) throw Error('보유금이 저장 한도에 도달했어.');
  state.field.coins += reward.coins;
  const keepsake = expeditionKeepsakeFor(story.id);
  if (keepsake) state.items[keepsake.id] = (state.items[keepsake.id] || 0) + 1;
  expedition.active = null;
  advanceWorldClock(state, minutes);
  const pair = withWa(story.leader) + ' ' + story.companion + ' · ' + row.note;
  const goods = [formatMoney(reward.coins), keepsake && keepsake.name + ' ×1', story.leader + ' 호감도 +' + reward.leader,
    story.companion + ' 호감도 +' + reward.companion].filter(Boolean).join(' · ');
  const prefix = isOverseas ? '현지 결말 · ' : '목적과 야영 · ';
  return {text:prefix + lead + ' ' + row.result + ' 사이 기록: ' + pair + '. ' + goods + ' 획득 · 원정 +' + xp + ' XP.',
    settled:true, extra:{guildExpedition:{...base, done:true, note:row.note, title:story.title, day:day(state)},
      affinityShift:[{person:story.leader, points:reward.leader}, {person:story.companion, points:reward.companion}]}};
}

function settleRegular(state, expedition, kind, active, base, row, minutes) {
  const coins = regularCoins(active.floor);
  if (!Number.isSafeInteger(state.field.coins + coins)) throw Error('보유금이 저장 한도에 도달했어.');
  state.field.coins += coins;
  state.items[kind.material] = (state.items[kind.material] || 0) + 1;
  expedition.active = null;
  advanceWorldClock(state, minutes);
  return {text:'현장 일 · ' + row.result + ' ' + withSubject(active.leader) + ' 일을 마치고 고개를 끄덕인다. ' + formatMoney(coins) + ' · 재료 1 · ' + active.leader + ' 호감도 +2 획득 · 원정 +' + EXPEDITION_XP + ' XP.',
    settled:true, extra:{guildExpedition:{...base, done:true, title:kind.name, day:day(state)}, questAffinity:{person:active.leader, points:2}}};
}

// ---------------------------------------------------------------- 장면 문맥

export function activeExpeditionView(state) {
  const active = guildOf(state).expedition?.active;
  return active ? describe(state, active, {accepted:true}) : null;
}

// 장면 서술에 넣을 길드 문맥: 맡은 구조, 합류한 원정, 이 장면에 함께 있는 두 사람의 사이 기록.
export function guildPromptContext(state) {
  const result = {};
  const rescue = guildRescueBoard(state).active;
  if (rescue) result.rescue = {id:rescue.id, floor:rescue.floorName, kind:rescue.kindName, person:rescue.person.name, partner:rescue.solo ? null : rescue.partner,
    nextStep:rescue.nextStep, stepName:rescue.nextStep ? RESCUE_STEP_NAMES[rescue.nextStep - 1] : null,
    here:rescue.here, where:rescue.where, choices:rescue.choices.map(({key,label})=>({key,label})),
    next:rescue.nextStep ? RESCUE_STEP_NAMES[rescue.nextStep - 1] + ' · ' + rescue.where : null,
    rule:'구조 행동 단추 또는 현장에서 실제로 끝낸 롤플레이로 현재 단계 하나를 진행한다. 계획·전언·이동만으로 단계를 넘기지 않는다. 인계 보상은 게임이 정산한다.'};
  const expedition = activeExpeditionView(state);
  if (expedition) {
    const acts = expeditionLedger(state).acts.get(expedition.id) || new Map();
    const story = storyExpeditionById.get(expedition.id) || overseasExpeditionById.get(expedition.id);
    const actNames = expedition.kind === 'overseas' ? OVERSEAS_ACT_NAMES : story ? EXPEDITION_ACT_NAMES : REGULAR_ACTS;
    const fork = story && acts.get(2) ? story.fork.options.find(option => option.key === acts.get(2)) : null;
    result.expedition = {title:expedition.title, leader:expedition.leader, companion:expedition.companion, floor:expedition.floorName,
      next:expedition.nextAct ? actNames[expedition.nextAct - 1] + ' · ' + expedition.where : null,
      ...(fork ? {forkChosen:fork.result} : {}), rule:'대장이 길을 이끈다. 막은 원정 행동 단추로만 넘어간다.'};
  }
  const present = new Set([state.companion, state.encounter, ...(state.scenePeople || []), ...travellingParty(state),
    ...(expedition ? [expedition.leader, expedition.companion] : [])].filter(Boolean));
  const notes = pairNotes(state).filter(note => present.has(note.a) && present.has(note.b)).map(note => note.line);
  if (notes.length) result.pairNotes = notes;
  return Object.keys(result).length ? {guild:result} : {};
}

export const ALL_BRANCH_IDS = GUILD_BRANCHES.map(branch => branch.id);
