import {derivedView} from './derived-cache.js';
import {flatCurve,growingCurve,MAX_LEVEL} from './level-xp.js';
import {FIRST_VISIT_XP,RP_DISCOVERY_XP} from './rp-exploration.js';
import {STAT_FIELDS} from './stat-fields.js';
import {DISTRICT_FIRST_VISIT_XP,visitedDistricts} from './district-state.js';
import {initialNpcGrowth} from './npc-progression.js';
import {jobQuestBonusXp} from './job-quest-data.js';
import {worldEventXp} from './world-event-xp.js';
import {OUTER_DUNGEON_LOOK_XP,outerDungeonBossXp,outerDungeonLookCount} from './outer-dungeon-state.js';

// Keep progression queries independent of scenes, equipment and the NPC roster.
export const JOB_STAGE_LEVELS = [1,15,30,50,75,100,150,MAX_LEVEL];

// Permanent receipts survive revisions, interrupted scenes and pre-career saves.
// Reopening a notebook or replaying a resolved encounter never awards XP again.
export function earnedXp(state) {
  return derivedView(state,'earnedXp',calculateEarnedXp);
}

function calculateEarnedXp(state) {
  const events = new Set(), firstVisits = new Set(), findings = new Set(), guildRescues = new Set(), guildExpeditions = new Set(), guildArticles = new Set();
  // 둘러보기(stroll.js) 영수증. 이야기는 등급만큼 가감, 거리 기척은 받은 몫 전체. 같은 영수증은 한 번만.
  const strolls = new Map();
  for (const line of state.log || []) {
    if (line?.role !== 'system') continue;
    if (line.stroll && typeof line.cityEvent === 'string' && Number.isSafeInteger(line.stroll.xp) && Math.abs(line.stroll.xp) <= 100) strolls.set(line.cityEvent,line.stroll.xp);
    // 길드 구조 의뢰는 인계 영수증 한 줄로 한 번 센다.
    if (line.guildRescue?.step === 4 && typeof line.guildRescue.id === 'string') guildRescues.add(line.guildRescue.id);
    if (line.guildExpedition?.done && typeof line.guildExpedition.id === 'string') guildExpeditions.add(line.guildExpedition.id);
    if (line.guildArticle?.action === 'submit' && Number.isSafeInteger(line.guildArticle.issue)) guildArticles.add(line.guildArticle.issue+':'+line.guildArticle.topic);
    if (line.cityEvent && !line.fieldUtility && !line.cityEvent.startsWith('stroll:') && !line.cityEvent.startsWith('job-quest:') && !line.cityEvent.startsWith('job-skill-trial:') && !/^tower\d+-(?:trace|response|register)$/.test(line.cityEvent)) events.add(line.cityEvent);
    if (Array.isArray(line.firstVisits)) for (const place of line.firstVisits) firstVisits.add(place);
    if (line.rpDiscovery?.key) findings.add(line.place+':'+line.rpDiscovery.key);
  }
  const field = state.field || {};
  const tower = state.tower || {};
  return 100 * ((tower.clearedFloors?.length || 0) + (field.trips || 0) + Number(state.completed === true)
      + Object.values(field.quests || {}).filter(q=>q === 'claimed').length)
    + 25 * ((tower.observedFloors?.length || 0) + (field.discoveries?.length || 0))
    + 60 * events.size + FIRST_VISIT_XP * firstVisits.size + RP_DISCOVERY_XP * findings.size
    + worldEventXp(state.log || []) + 100 * (guildRescues.size + guildExpeditions.size) + 25 * guildArticles.size
    + [...strolls.values()].reduce((sum,xp) => sum+xp, 0)
    // 마을 안 구역은 처음 들어설 때 한 번 원정 XP를 준다.
    + DISTRICT_FIRST_VISIT_XP * visitedDistricts(state).size
    // 바깥 마을 던전은 방을 처음 살필 때마다 한 번 원정 XP를 준다.
    + OUTER_DUNGEON_LOOK_XP * outerDungeonLookCount(state) + outerDungeonBossXp(state)
    // 직업 이야기는 의뢰 기본 100 XP 위에 편마다 몫을 더 준다(1편 200·2편 300·3편 500).
    + jobQuestBonusXp(field.quests);
}

export function sheetLevel(sheet) {
  const match = /^(?:(?:lv\.?|level|레벨)\s*)?(\d+)(?:\s*레벨)?$/iu.exec(String(sheet?.level ?? '').trim());
  return match ? Number(match[1]) : null;
}

export const supportedLevel = value=>value === null ? null : Math.min(MAX_LEVEL,Math.max(1,value));
export const curveFor = career=>career.xpCurve===growingCurve.version ? growingCurve : flatCurve;

export function initialStatGrowth(receiptXp=0,earned=0) {
  return {earned,receiptXp,allocated:Object.fromEntries(STAT_FIELDS.map(({key})=>[key,0]))};
}

export function initialCareer(state,{legacy=false}={}) {
  const start = supportedLevel(sheetLevel(state.player?.sheet));
  const receipts=earnedXp(state);
  const curve=legacy ? flatCurve : growingCurve;
  return {stage:0,jobId:null,branchId:null,weaponSlot:'main',syncedSheetLevel:start,
    xpCurve:curve.version,xpOffset:start===null ? 0 : curve.xpAt(start)-receipts,
    bonusXp:0,prepared:null,readyAt:{},lastUse:null,masteredId:null,jobs:[],pioneer:0,
    ...(!legacy ? {npcGrowth:initialNpcGrowth(state)} : {}),
    statGrowth:initialStatGrowth(Math.min(Number.MAX_SAFE_INTEGER,receipts),start===null ? curve.levelAt(receipts)-1 : 0)};
}

// 예전 단계 번호(0~7). 직업 단계에 개척기 단계를 더한다.
const legacyRank = career=>Math.min(7,(career.stage || 0)+(Number.isInteger(career.pioneer) ? career.pioneer : 0));

export function progression(state,career) {
  const curve=curveFor(career);
  const earned = earnedXp(state)+career.bonusXp;
  let offset = career.xpOffset;
  const raw = Math.max(0,earned+offset);
  const previousLevel=curve.levelAt(raw);
  const entered = sheetLevel(state.player?.sheet);
  const recorded = supportedLevel(entered);
  const legacy = career.syncedSheetLevel === undefined;
  if (recorded !== null && recorded !== career.syncedSheetLevel && (!legacy || previousLevel !== recorded)) {
    // A numeric setting is the player's chosen level, even after advancement.
    offset = curve.xpAt(recorded)-earned;
  } else if (legacy && recorded === null && previousLevel<JOB_STAGE_LEVELS[legacyRank(career)]) {
    // An unnumbered old sheet keeps its previously displayed career level.
    const withinLevel=raw-curve.xpAt(previousLevel);
    offset = curve.xpAt(JOB_STAGE_LEVELS[legacyRank(career)])+withinLevel-earned;
  }
  const xp = Math.max(0,earned+offset);
  return {curve,offset,xp,level:curve.levelAt(xp),entered,receipts:Math.min(Number.MAX_SAFE_INTEGER,earned)};
}

export function getCharacterLevel(state) {
  return progression(state,state.career || initialCareer(state)).level;
}
