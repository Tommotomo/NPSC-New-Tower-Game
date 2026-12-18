// 둘러보기 「한 바퀴」 (프로젝트 문서 EXPLORE-NEWS-PLAN.md 3절).
// 한 바퀴를 돌면 지금 구역에서 눈에 띄는 기척 몇 장이 뽑힌다. 기척에 다가가는 방식을 고르면
// 능력치 구간 · 잘 맞는 방식 · 동행이 짚은 기척 · 단골 표식 · 역할로 결과 등급이 계산된다. 주사위는 없다.
// 뽑기는 슬롯 · 날짜 · 시간대 · 구역 씨앗으로 정해져서, 같은 시간대에 다시 돌아도 거리가 같다.
//
// 기척 카드 아이디
//   이야기ID          저작 사건(마을 이야기)
//   st:구역/종류      거리 기척(일손 · 사람 · 풍경). 구역마다 하루 두 번까지 몫.
//   hd:구역/hidden    숨은 기척. 그 마을의 단골부터, 한 번만.
//   ru:소식ID         소문 기척. 이 장소에 걸린(또는 내일 걸릴) 소식의 징후. 소문 조각을 준다.
//   af:소식ID         여파 기척. 결말이 난 뒤 7일 동안.
//   ev:소식ID|r1      사건 기척(근거 길). 뽑지 않고, 한 바퀴 돈 뒤 「사건」 칸에 늘 보인다.
//   zone:구역ID       어귀에서 보이는 구역. 다가가면 그 구역으로 들어간다.
import {wardrobeWearing} from './wardrobe-state.js';
import {placeById} from './data.js';
import {advanceWorldClock,worldTime,worldWeather} from './world-clock.js';
import {districtsOf,inDistrict} from './districts.js';
import {statTier} from './stat-growth.js';
import {travellingParty} from './party.js';
import {combatEngaged} from './combat-rules.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {streetCueById,STREET_CUES} from './stroll-data.js';
import {hiddenCueById,HIDDEN_CUES} from './stroll-hidden-data.js';
import {ATLAS_ZONE_XP,completesZone,standingBonus,townStanding,townStoryOf} from './town-standing.js';
import {
  EVIDENCE_LABEL,eventCueByCard,parseEventCard,RUMORS_TO_FORESEE,WORLD_EVENT_EVIDENCE_XP,
  worldAftermathCuesHere,worldEventCuesHere,worldRumorCuesHere,
} from './world-events.js';
import {gateOpenBondAtPlace} from './gate-notes-data.js';

export const STROLL_SWEEP_MINUTES = 15;
export const STROLL_DEEP_MINUTES = 30;
export const STROLL_CARDS = 3;
export const STROLL_MAX_CARDS = STROLL_CARDS + 2;
export const STROLL_DAILY_REWARDS = 2;
export const STROLL_ACTIONS = Object.freeze(['stroll-sweep','stroll-deep']);
export const STORY_XP = 60;

export const WAYS = Object.freeze({
  hand:Object.freeze({label:'손을 보탠다', stats:['STR','DEX'], minutes:15, lead:'곁으로 가서 일손을 보탰다.'}),
  eye:Object.freeze({label:'지켜본다', stats:['INT','WIS'], minutes:30, lead:'한동안 떨어져 서서 지켜보았다.'}),
  talk:Object.freeze({label:'말을 건다', stats:['WIS'], minutes:5, lead:'다가가 말을 걸었다.'}),
  give:Object.freeze({label:'내민다', stats:[], minutes:5, lead:'가방에서 꺼내 내밀었다.'}),
});
export const WAY_ORDER = Object.freeze(['hand','eye','talk']);
export const GRADES = Object.freeze({
  low:Object.freeze({label:'에둘러', mark:1, tail:'한참 걸려서야 겨우 일이 마무리되었다.'}),
  ok:Object.freeze({label:'해냄', mark:2, tail:''}),
  best:Object.freeze({label:'잘 해냄', mark:3, tail:'생각보다 일이 수월하게 풀렸다.'}),
});
export const KIND_LABEL = Object.freeze({story:'이야기', hand:'일손', talk:'사람', eye:'풍경', zone:'구역', hidden:'숨은 곳', rumor:'소문', after:'여파', event:'사건'});
const STAT_LABEL = {STR:'근력', DEX:'민첩', INT:'지능', WIS:'지혜'};
const PERIOD_END = {아침:'09:00', 낮:'17:00', 저녁:'21:00', 밤:'05:00'};
// 거리 기척 보상(일손만 동화). 이야기는 기본 60 XP 위에 등급만큼 더하거나 뺀다.
const STREET_XP = {hand:{low:8,ok:15,best:25}, talk:{low:5,ok:10,best:15}, eye:{low:5,ok:10,best:15}};
const STREET_COINS = {low:1, ok:3, best:5};
const STORY_BONUS = {low:-30, ok:0, best:30};
export const HIDDEN_XP = Object.freeze({low:20, ok:35, best:50});
const LOW_EXTRA_MINUTES = 15;
// 동행의 관심사: 성장 정본의 첫 능력치와 증거 종류에서 읽는다.
const INTEREST = {STR:'hand', DEX:'hand', VIT:'hand', WIS:'talk', LUK:'eye', INT:'eye'};
const POINT_LINES = {
  hand:name => withSubject(name)+' 소매를 걷으며 그쪽을 턱으로 가리킨다.',
  talk:name => withSubject(name)+' 그쪽으로 눈짓한다. 말을 걸어 보라는 뜻이다.',
  eye:name => withSubject(name)+' 걸음을 멈추고 그쪽을 가만히 본다.',
};

const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

function finalConsonant(word) {
  const code = String(word).trim().slice(-1).charCodeAt(0) - 0xAC00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}
export const withSubject = word => word + (finalConsonant(word) ? '이' : '가');

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
const unit = text => (hash(text) + 1) / 4294967297;

// 둘러볼 수 있는 곳: 이름 있는 고장(지역이 적힌 곳)이면서 탑 층이 아닌 곳. 0층 문턱도시는 고장으로 본다.
export function strollTown(state) {
  const place = placeById[state?.place];
  return place && place.region && (place.towerFloor == null || place.towerFloor === 0) ? place : null;
}

export function strollZone(state) {
  const town = strollTown(state);
  if (!town) return null;
  const district = inDistrict(state);
  if (district) return {id:district.id, name:district.name, town:town.id, district, gate:false};
  const gate = districtsOf(town.id).length > 0;
  return {id:town.id, name:gate ? town.name+' 어귀' : town.name, town:town.id, district:null, gate};
}

// 시간대 열쇠. 밤(21~05시)은 자정을 넘어도 같은 밤으로 본다.
export function strollMoment(state) {
  const time = worldTime(state);
  const weather = worldWeather(state);
  const day = time.hour < 5 ? time.day - 1 : time.day;
  return {day, period:time.period, key:day+':'+time.period, until:PERIOD_END[time.period], weather, time:time.time};
}

export function currentSweep(state) {
  const sweep = state?.field?.stroll?.sweep;
  if (!object(sweep) || !state.clock) return null;
  const zone = strollZone(state);
  if (!zone || sweep.zone !== zone.id || sweep.key !== strollMoment(state).key) return null;
  return sweep;
}

// 이 마을에서 한 바퀴에 뽑는 기척 수. 얼굴을 앎부터 한 장 더.
export function cardsFor(state) {
  const town = strollTown(state);
  return STROLL_CARDS + (town && townStanding(state, town.id).level >= 1 ? 1 : 0);
}

export const cueAvailableAt = (cue, period) => !cue.when || cue.when.includes(period);
export const streetCuesFor = (zoneId, period) => STREET_CUES.filter(cue => cue.zone === zoneId && cueAvailableAt(cue, period));

// 거리 기척 한 번의 영수증 ID. 같은 시간대에 같은 기척은 한 번만 다가갈 수 있다.
export const streetEventId = (cueId, key) => 'stroll:'+cueId+':'+key;

export function strollReceipts(state) {
  return (state.log || []).filter(line => line?.role === 'system' && object(line.stroll) && typeof line.cityEvent === 'string');
}

function takenStreet(state, key) {
  return new Set(strollReceipts(state).filter(line => line.stroll.key === key && line.stroll.street).map(line => line.stroll.card));
}

const everSeen = (state, card) => strollReceipts(state).some(line => line.stroll.card === card);

// 하루 두 번 몫은 거리 기척과 여파 기척(일손 · 사람 · 풍경)만 센다.
export function rewardsUsedToday(state, zoneId, day) {
  return strollReceipts(state).filter(line => line.stroll.street && ['hand','talk','eye'].includes(line.stroll.kind) &&
    line.stroll.zone === zoneId && line.stroll.day === day && line.stroll.xp > 0 && !line.stroll.atlasOnly).length;
}

// 이야기 기척의 잘 맞는 방식. 원고에 따로 적기 전까지는 행동 문장에서 읽는다.
export function storyBestWay(label = '') {
  if (/묻는다|건넨다|전한다|인사|이야기|말을|부탁|기다린다|배운다|만난다|마련한다|나눈다|듣는다/u.test(label)) return 'talk';
  if (/살핀다|살펴|본다|읽는다|찾는다|대조|확인|센다|따라간다/u.test(label)) return 'eye';
  return 'hand';
}

export function firstSentence(text = '') {
  const plain = String(text).replace(/\s+/gu, ' ').trim();
  if (!plain || /^[“"‘']/u.test(plain)) return '';
  const end = plain.search(/[.!?。](?=\s|$)/u);
  return (end >= 0 ? plain.slice(0, end + 1) : plain).replace(/[.!?。]$/u, '');
}

// 카드가 어떤 기척인지, 잘 맞는 방식이 무엇인지. 뽑기 · 동행의 눈 · 화면이 같이 쓴다.
export function cardBest(state, card, sources) {
  if (card.startsWith('st:')) return streetCueById.get(card.slice(3))?.best || null;
  if (card.startsWith('hd:')) return hiddenCueById.get(card.slice(3))?.best || null;
  if (card.startsWith('ru:')) return 'talk';
  if (card.startsWith('af:')) return worldAftermathCuesHere(state).find(row => row.card === card)?.cue.best || null;
  if (card.startsWith('zone:')) return null;
  return sources?.stories.find(row => row.id === card)?.entry.strollCue?.best || null;
}

// 뽑을 수 있는 기척. sources는 city-exploration의 strollSources(state)가 준다.
export function strollPool(state, sources) {
  const zone = strollZone(state);
  if (!zone) return [];
  const {period, key} = strollMoment(state);
  const pool = sources.stories.filter(row => row.blockKind !== 'district' && row.blockKind !== 'night').map(row => ({id:row.id, kind:'story', weight:3}));
  if (zone.gate) {
    for (const move of sources.moves) {
      if (move.entry.blocked || !move.entry.district || move.entry.district.action !== 'enter') continue;
      pool.push({id:'zone:'+move.entry.district.id, kind:'zone', weight:1});
    }
  }
  // 네 도시는 길드 지부 구역 하나만 있어 어귀가 곧 거리다. 어귀의 거리 기척은 장소 ID로 적는다.
  const taken = takenStreet(state, key);
  const openBondHere = gateOpenBondAtPlace(state, zone.town);
  for (const cue of streetCuesFor(zone.id, period)) {
    if (!taken.has('st:'+cue.id)) pool.push({id:'st:'+cue.id, kind:cue.kind, weight:cue.kind==='talk' && openBondHere ? 2 : 1});
  }
  // 소문 · 여파는 장소 단위라 어느 구역에서 돌아도 나온다.
  for (const rumor of worldRumorCuesHere(state)) if (!taken.has(rumor.card)) pool.push({id:rumor.card, kind:'rumor', weight:2});
  for (const after of worldAftermathCuesHere(state)) if (!taken.has(after.card)) pool.push({id:after.card, kind:'after', weight:2});
  // 숨은 기척은 그 마을의 단골부터, 평생 한 번.
  if (townStanding(state, zone.town).level >= 2) {
    for (const cue of HIDDEN_CUES) if (cue.zone === zone.id && !everSeen(state, 'hd:'+cue.id)) pool.push({id:'hd:'+cue.id, kind:'hidden', weight:2});
  }
  return pool;
}

// 가중치가 있는 결정적 뽑기(가중 무작위 정렬). 처음 보는 이야기가 있으면 한 장은 꼭 이야기다.
function drawCards(state, pool, count, seed) {
  const ranked = pool.map(row => ({...row, rank:-Math.log(unit(seed+'|'+row.id)) / row.weight})).sort((a,b) => a.rank - b.rank);
  const picked = ranked.slice(0, count);
  if (!picked.some(row => row.kind === 'story')) {
    const story = ranked.find(row => row.kind === 'story');
    if (story && picked.length >= count) picked[picked.length - 1] = story;
    else if (story) picked.push(story);
  }
  return picked.map(row => row.id);
}

export function interestOf(name) {
  const profile = npcGrowthProfile(name);
  if (profile.evidenceKinds?.includes('research')) return 'eye';
  return INTEREST[profile.statOrder?.[0]] || 'eye';
}

export const pointLine = (name, way) => (POINT_LINES[way] || POINT_LINES.eye)(name);

// 동행의 눈: 일행 한 사람이 관심사에 맞는 기척 하나를 짚는다.
function pointFor(state, cards, seed, sources) {
  const party = travellingParty(state);
  const choices = cards.filter(id => !id.startsWith('zone:'));
  if (!party.length || !choices.length) return null;
  const name = party[hash(seed+'|who') % party.length];
  const want = interestOf(name);
  const matching = choices.filter(card => cardBest(state, card, sources) === want);
  const list = matching.length ? matching : choices;
  return {name, card:list[hash(seed+'|point') % list.length]};
}

function slotSeed(state) {
  return String(state.id || state.player?.name || 'slot');
}

// 한 바퀴 · 더 깊이. 턴은 넘어가지 않고 게임 시간만 흐른다. 일지에 한 줄을 남긴다.
export function sweepStroll(state, {type, expectedRevision} = {}, sourcesOf) {
  if (!STROLL_ACTIONS.includes(type)) throw Error('알 수 없는 둘러보기 행동이야.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (expectedRevision !== state.field.revision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  if (combatEngaged(state)) throw Error('교전 중에는 둘러볼 수 없어. 먼저 전투를 마치거나 철수해 줘.');
  const zone = strollZone(state);
  if (!zone || !state.clock) throw Error('이곳에서는 둘러볼 거리가 없어.');
  const before = currentSweep(state);
  if (type === 'stroll-sweep' && before) throw Error('같은 시간대에는 다시 돌아도 거리가 같아. '+strollMoment(state).until+'부터 다시 돌 수 있어.');
  if (type === 'stroll-deep' && !before) throw Error('먼저 한 바퀴 돌아 줘.');
  if (type === 'stroll-deep' && before.deep) throw Error('이 시간대에는 이미 더 깊이 돌았어.');
  const minutes = type === 'stroll-deep' ? STROLL_DEEP_MINUTES : STROLL_SWEEP_MINUTES;
  advanceWorldClock(state, minutes);
  const moment = strollMoment(state);
  const seed = slotSeed(state)+'|'+moment.key+'|'+zone.id;
  const sources = sourcesOf(state);
  const pool = strollPool(state, sources);
  const count = cardsFor(state);
  const still = type === 'stroll-deep' && before.key === moment.key;
  let cards, pointed;
  if (still) {
    const rest = pool.filter(row => !before.cards.includes(row.id));
    const extra = drawCards(state, rest, 1, seed+'|deep');
    cards = [...before.cards, ...extra.filter(id => rest.some(row => row.id === id))].slice(0, STROLL_MAX_CARDS);
    pointed = before.pointed || pointFor(state, cards, seed, sources);
  } else {
    cards = drawCards(state, pool, count + (type === 'stroll-deep' ? 1 : 0), seed).slice(0, STROLL_MAX_CARDS);
    pointed = pointFor(state, cards, seed, sources);
  }
  const sweep = {version:1, zone:zone.id, key:moment.key, cards, deep:type === 'stroll-deep', ...(pointed ? {pointed} : {})};
  state.field.stroll = {version:1, sweep};
  state.field.revision = expectedRevision + 1;
  const added = still ? cards.length - before.cards.length : cards.length;
  const sights = still ? (added ? '새로 눈에 띈 것 '+added+'가지' : '새로 눈에 띈 것은 없었다')
    : cards.length ? '눈에 띈 것 '+cards.length+'가지' : '눈에 띄는 것이 없었다';
  const target = zone.name+(finalConsonant(zone.name) ? '을' : '를');
  const pal = pointed && !still ? ' · '+withSubject(pointed.name)+' 한 곳을 짚었다' : '';
  const evidence = worldEventCuesHere(state).filter(row => row.available).length;
  const clue = evidence ? ' · 사건의 근거가 눈에 띈다 '+evidence+'곳' : '';
  const text = target+' '+(type === 'stroll-deep' ? '더 깊이 돌았다' : '한 바퀴 돌았다')+' · '+sights+pal+clue+' ('+minutes+'분)';
  state.log.push({id:crypto.randomUUID(), role:'system', place:state.place, turn:state.turn, text,
    fieldAction:type, strollSweep:{action:type === 'stroll-deep' ? 'deep' : 'sweep', zone:zone.id, key:moment.key, cards:[...cards], minutes}});
  return text;
}

export function validStroll(value) {
  if (value === undefined) return true;
  if (!object(value) || value.version !== 1 || !object(value.sweep)) return false;
  const sweep = value.sweep;
  if (sweep.version !== 1 || typeof sweep.zone !== 'string' || sweep.zone.length > 80 || typeof sweep.key !== 'string' || sweep.key.length > 40) return false;
  if (!Array.isArray(sweep.cards) || sweep.cards.length > STROLL_MAX_CARDS || !sweep.cards.every(id => typeof id === 'string' && id.length > 0 && id.length <= 160)) return false;
  if (new Set(sweep.cards).size !== sweep.cards.length || typeof sweep.deep !== 'boolean') return false;
  if (sweep.pointed !== undefined && (!object(sweep.pointed) || typeof sweep.pointed.name !== 'string' || !sweep.pointed.name || sweep.pointed.name.length > 40 ||
    !sweep.cards.includes(sweep.pointed.card))) return false;
  return Object.keys(sweep).every(key => ['version','zone','key','cards','deep','pointed'].includes(key));
}

// 다가가는 방식의 등급. 화면의 예상 등급과 실제 정산이 같은 함수를 쓴다.
// extras: 기척마다 붙는 몫(예: 사건 기척의 「역할이 맞음」). 물건을 내밀면 늘 잘 해낸다.
export function approachFor(state, {card, best, way, extras = []}) {
  const chosen = Object.hasOwn(WAYS, way) ? way : best;
  const rule = WAYS[chosen];
  const parts = [];
  if (chosen === 'give') parts.push({label:'맞는 물건', value:4});
  else {
    const statKey = rule.stats.reduce((top, key) => statTier(state, key) > statTier(state, top) ? key : top);
    const tier = statTier(state, statKey);
    parts.push({label:STAT_LABEL[statKey]+(tier < 0 ? ' 낮음' : ' '+tier+'단계'), value:tier});
    if (chosen === best) parts.push({label:'잘 맞는 방식', value:1});
  }
  const sweep = currentSweep(state);
  const pointedBy = sweep?.pointed?.card === card && travellingParty(state).includes(sweep.pointed.name) ? sweep.pointed.name : null;
  if (pointedBy) parts.push({label:withSubject(pointedBy)+' 짚음', value:1});
  const standing = strollTown(state) ? standingBonus(state, strollTown(state).id) : null;
  if (standing) parts.push(standing);
  if (['belgora','yarna'].includes(strollTown(state)?.id) && wardrobeWearing(state,'belgora-lamplighter')) parts.push({label:'등불지기 외투', value:1});
  for (const extra of extras) parts.push(extra);
  const score = parts.reduce((sum, part) => sum + part.value, 0);
  const grade = score <= 0 ? 'low' : score >= 4 ? 'best' : 'ok';
  return {way:chosen, wayLabel:rule.label, grade, gradeLabel:GRADES[grade].label, score, parts, pointedBy,
    minutes:rule.minutes + (grade === 'low' ? LOW_EXTRA_MINUTES : 0)};
}

export function streetReward(state, cue, grade, zoneId = cue.zone) {
  const day = strollMoment(state).day;
  const used = rewardsUsedToday(state, zoneId, day);
  if (used >= STROLL_DAILY_REWARDS) return {xp:0, coins:0, used, capped:true, day};
  return {xp:STREET_XP[cue.kind][grade], coins:cue.kind === 'hand' && cue.coins !== false ? STREET_COINS[grade] : 0, used:used + 1, capped:false, day};
}

export const storyBonus = grade => STORY_BONUS[grade] ?? 0;

// 지금 다가갈 수 있는 사건 기척(근거 길). 한 바퀴 돈 뒤에만, 지금 시간대 · 물건이 맞는 길만.
export function eventEncounterCues(state) {
  if (!currentSweep(state)) return [];
  return worldEventCuesHere(state).filter(row => row.available);
}

// 둘러보기 기척을 장면 행동(discover)으로 쓸 수 있게 만든다. 지금 시간대에 뽑힌 기척만 고를 수 있다.
export function streetEncounters(state) {
  const sweep = currentSweep(state);
  if (!sweep) return [];
  const taken = takenStreet(state, sweep.key);
  const zone = strollZone(state);
  const out = [];
  const entry = (card, fields, meta) => out.push([card, {aliases:[], people:[], ...fields, strollCue:{card, street:true, ...meta}}]);
  for (const card of sweep.cards) {
    if (taken.has(card)) continue;
    if (card.startsWith('st:')) {
      const cue = streetCueById.get(card.slice(3));
      if (!cue || cue.zone !== zone?.id) continue;
      entry(card, {label:cue.act, invitation:cue.see, prose:cue.done, receipt:cue.see, resultEvent:streetEventId(cue.id, sweep.key)},
        {type:'street', kind:cue.kind, best:cue.best, cueId:cue.id});
    } else if (card.startsWith('hd:')) {
      const cue = hiddenCueById.get(card.slice(3));
      if (!cue || cue.zone !== zone?.id || everSeen(state, card)) continue;
      entry(card, {label:cue.act, invitation:cue.see, prose:cue.done, receipt:cue.see, resultEvent:'stroll:hd:'+cue.id},
        {type:'hidden', kind:'hidden', best:cue.best, cueId:cue.id});
    } else if (card.startsWith('ru:')) {
      const rumor = worldRumorCuesHere(state).find(row => row.card === card);
      if (!rumor) continue;
      entry(card, {label:'「'+rumor.title+'」 소문을 듣는다', invitation:rumor.see, prose:firstSentence(rumor.notice)+'.', receipt:rumor.see,
        resultEvent:'stroll:ru:'+rumor.eventId+':'+sweep.key}, {type:'rumor', kind:'rumor', best:'talk', eventId:rumor.eventId, title:rumor.title, upcoming:rumor.upcoming});
    } else if (card.startsWith('af:')) {
      const after = worldAftermathCuesHere(state).find(row => row.card === card);
      if (!after) continue;
      entry(card, {label:after.cue.act, invitation:after.cue.see, prose:after.cue.done, receipt:after.cue.see,
        resultEvent:'stroll:af:'+after.eventId+':'+sweep.key}, {type:'after', kind:after.cue.kind, best:after.cue.best, eventId:after.eventId, title:after.title});
    }
  }
  for (const cue of eventEncounterCues(state)) {
    const route = cue.route;
    entry(cue.card, {label:route.act, invitation:route.see, prose:route.done, receipt:route.see, resultEvent:'stroll:ev:'+cue.eventId+':'+route.id},
      {type:'event', kind:'event', best:route.way, eventId:cue.eventId, routeId:route.id, evidence:route.kind, title:cue.title,
        roleFit:cue.roleFit, item:route.item || null});
  }
  return out;
}

// 기척 카드의 방식 단추: 물건을 내미는 근거 길은 「내민다」 하나, 나머지는 세 방식.
export const waysFor = meta => meta?.best === 'give' ? ['give'] : WAY_ORDER;
export const extrasFor = meta => meta?.type === 'event' && meta.roleFit ? [{label:'역할이 맞음', value:1}] : [];

// 마을 도감: 이번 다가가기로 구역 칸이 다 채워지면 구역 기념물과 30 XP.
function atlasFor(state, meta) {
  if (meta.type === 'street' || meta.type === 'hidden') {
    const cue = meta.type === 'street' ? streetCueById.get(meta.cueId) : hiddenCueById.get(meta.cueId);
    return cue && completesZone(state, cue.zone, 'card:'+meta.card) ? cue.zone : null;
  }
  if (meta.kind === 'story') {
    const story = townStoryOf(meta.card);
    return story && completesZone(state, story.zone, meta.card) ? story.zone : null;
  }
  return null;
}

// 다가간 결과를 장면 글과 영수증에 붙인다. settleCityEncounter가 부른다.
export function strollSettlement(state, encounter, way) {
  const meta = encounter.strollCue;
  if (way !== undefined && !waysFor(meta).includes(way) && !(way === meta.best)) throw Error('이 기척에는 그 방식으로 다가갈 수 없어.');
  const approach = approachFor(state, {card:meta.card, best:meta.best, way:way ?? meta.best, extras:extrasFor(meta)});
  const zone = strollZone(state);
  const grade = GRADES[approach.grade];
  const leadOf = text => approach.way === meta.best && text ? text.replace(/[.。]?$/u, '.') : WAYS[approach.way].lead;
  const reasons = approach.parts.map(part => part.label).join(' · ');
  const moment = strollMoment(state);
  const base = {card:meta.card, way:approach.way, grade:approach.grade, score:approach.score, minutes:approach.minutes, zone:zone?.id ?? state.place};
  const atlasZone = atlasFor(state, meta);
  const atlas = atlasZone ? {xp:ATLAS_ZONE_XP, line:' · 구역 도감 완성 +'+ATLAS_ZONE_XP+' XP'} : {xp:0, line:''};
  const atlasMark = atlasZone ? {atlasZone} : {};
  const tail = [grade.tail].filter(Boolean);
  const wayGrade = approach.wayLabel+' · '+approach.gradeLabel;
  if (meta.type === 'street' || meta.type === 'after') {
    const cue = meta.type === 'street' ? streetCueById.get(meta.cueId) : {kind:meta.kind, coins:true};
    const reward = streetReward(state, cue, approach.grade, base.zone);
    const parts = [meta.type === 'after' ? '여파 · 「'+meta.title+'」' : zone?.name || '', encounter.invitation, wayGrade];
    if (reward.capped) parts.push('오늘 이 구역에서 받을 몫은 다 받았다');
    else parts.push('원정 +'+reward.xp+' XP'+(reward.coins ? ' · 동화 '+reward.coins+'닢' : '')+' · 오늘 이 구역 '+reward.used+' / '+STROLL_DAILY_REWARDS);
    return {
      approach, coins:reward.coins,
      playerText:encounter.invitation+' — '+approach.wayLabel,
      prose:[leadOf(encounter.label), encounter.prose, ...tail].filter(Boolean).join(' '),
      receipt:parts.filter(Boolean).join(' · ')+atlas.line,
      stroll:{...base, street:true, kind:meta.kind, key:moment.key, day:reward.day, xp:reward.xp + atlas.xp, coins:reward.coins, reasons, ...atlasMark,
        ...(reward.capped && atlas.xp ? {atlasOnly:true} : {})},
    };
  }
  if (meta.type === 'hidden') {
    const xp = HIDDEN_XP[approach.grade];
    return {
      approach, coins:0,
      playerText:encounter.invitation+' — '+approach.wayLabel,
      prose:[leadOf(encounter.label), encounter.prose, ...tail].filter(Boolean).join(' '),
      receipt:['숨은 곳', encounter.invitation, wayGrade, '원정 +'+xp+' XP'].join(' · ')+atlas.line,
      stroll:{...base, street:true, kind:'hidden', key:moment.key, day:moment.day, xp:xp + atlas.xp, reasons, ...atlasMark},
    };
  }
  if (meta.type === 'rumor') {
    const count = approach.grade === 'best' ? 2 : 1;
    return {
      approach, coins:0,
      playerText:encounter.invitation+' — '+approach.wayLabel,
      prose:[leadOf('수군거리는 사람들 틈에 끼어 이야기를 들었다.'), encounter.prose, ...tail].filter(Boolean).join(' '),
      receipt:['소문 · 「'+meta.title+'」', '조각 +'+count, wayGrade, meta.upcoming ? '아직 종이 울리지 않은 일이다' : ''].filter(Boolean).join(' · ')+
        ' · 소문 조각을 '+RUMORS_TO_FORESEE+'개 모으면 먼저 나설 수 있다',
      stroll:{...base, street:true, kind:'rumor', key:moment.key, day:moment.day, xp:0, reasons},
      worldEvent:{id:meta.eventId, action:'rumor', count, title:meta.title, day:moment.day},
    };
  }
  if (meta.type === 'event') {
    const count = approach.grade === 'best' ? 2 : 1;
    return {
      approach, coins:0, consume:meta.item || null,
      playerText:encounter.invitation+' — '+approach.wayLabel,
      prose:[leadOf(encounter.label), encounter.prose, ...tail].filter(Boolean).join(' '),
      receipt:['종루 소식 · 「'+meta.title+'」 근거', EVIDENCE_LABEL[meta.evidence]+' +'+count, wayGrade, '원정 +'+WORLD_EVENT_EVIDENCE_XP+' XP'].join(' · '),
      stroll:{...base, street:true, kind:'event', key:moment.key, day:moment.day, xp:0, reasons},
      worldEvent:{id:meta.eventId, action:'evidence', route:meta.routeId, kind:meta.evidence, count, title:meta.title, day:moment.day},
    };
  }
  const bonus = storyBonus(approach.grade);
  return {
    approach, coins:0,
    playerText:encounter.label+' · '+approach.wayLabel,
    prose:[WAYS[approach.way].lead, encounter.prose, ...tail].filter(Boolean).join('\n\n'),
    receiptSuffix:' · '+wayGrade+atlas.line,
    stroll:{...base, street:false, kind:'story', xp:bonus + atlas.xp, reasons, ...atlasMark},
  };
}

// earnedXp가 읽는 둘러보기 XP. 이야기는 등급 가감, 거리 기척은 받은 몫 전체. 같은 영수증 ID는 한 번만 센다.
export function strollXp(log = []) {
  const seen = new Map();
  for (const line of log) {
    if (line?.role !== 'system' || !object(line.stroll) || typeof line.cityEvent !== 'string' || !Number.isSafeInteger(line.stroll.xp)) continue;
    if (Math.abs(line.stroll.xp) > 100) continue;
    seen.set(line.cityEvent, line.stroll.xp);
  }
  let total = 0;
  for (const xp of seen.values()) total += xp;
  return total;
}

export {eventCueByCard,parseEventCard};
