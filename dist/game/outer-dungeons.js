// 바깥 마을 던전. 마을 설정 속의 유적 · 굴 · 숲길에 들어가 방을 지나고, 살피고, 거두고, 올라온다.
// 기획: OUTER-DUNGEONS-PLAN.md 2절(뼈대). 방은 숨은 구역처럼 실제로 걸어 들어가는 자리이고,
// 던전마다 고유 규칙 게이지 하나(숨비곶은 「숨」)가 있다. 게이지가 바닥나도 죽지 않고 어귀로 밀려난다.
// 행동은 마을 구역 행동과 같은 모양으로 만들어 city-exploration.js의 행동 처리에 그대로 태운다.
// 한 번뿐인 일(처음 살핀 방 · 주인 · 끝자리)은 일지 영수증에서 다시 계산한다(outer-dungeon-state.js).
import {placeById} from './data.js';
import {combatEngaged} from './combat-rules.js';
import {getCharacterLevel} from './character-progression.js';
import {travellingParty} from './party.js';
import {adventureDay,calendarDayIndex,WORLD_MINUTES} from './world-clock.js';
import {emptyRoundRecord} from './combat-round.js';
import {combatSupplyActions} from './combat-supplies.js';
import {combatVictoryBonus,outerDungeonRoundActions,outerOpponent,outerOpponentHp} from './expedition-combat.js';
import {EXPEDITION_DISCOVERY_XP,floorClearCoins,floorClearXp,sideEncounterLoot} from './expedition.js';
import {luckyMaterialHarvest} from './expedition-stats.js';
import {monsterManaStoneDrop} from './mana-stone-loot.js';
import {formatMoney} from './currency.js';
import {playResource} from './play-resources.js';
import {SKILL_ROLE_VERSION} from './skill-roles.js';
import {wardrobeDungeonPerk} from './wardrobe-state.js';
import {OD1_ITEMS,OUTER_DUNGEONS,ROOM_WATER_LABEL,outerDungeonByGate,outerDungeonById} from './outer-dungeon-data.js';
import {
  archiveFoeAwake,dungeonEntryStatus,dungeonMoves,dungeonRecoveryAction,dungeonRoundChange,dungeonRuleFailed,dungeonTimeWindow,
  canalMagicBlock,carriesDungeonTool,elapsedDungeonClosure,glareLookDelay,heardBirdWarning,initialRuleValue,leafSide,leafSideLabel,
  icePassage,notaryPresent,outerDungeonTide,predatorRoute,ruleChangeLabel,soundedIce,sporePathErased,steamObscuresRoom,
} from './outer-dungeon-rules.js';
import {
  OUTER_DUNGEON_LOOK_XP,bagRooms,bossSettled,dungeonRecord,endReached,foeReceipt,initialDungeonRecord,insideOuterDungeon,lookedRooms,
  outerCombatSite,outerDungeonBossClear,outerDungeonBossReward,outerDungeonDecision,outerDungeonItemFound,outerDungeonKeepsakeGiven,reachedRooms,
} from './outer-dungeon-state.js';

export {insideOuterDungeon} from './outer-dungeon-state.js';
export {outerDungeonTide} from './outer-dungeon-rules.js';

const actionId = (dungeon, verb) => 'od-'+dungeon.id+'-'+verb;
export const isOuterDungeonActionId = id => typeof id === 'string' && /^od-[a-z]\d+-/.test(id);
export const outerDungeonEnterId = dungeon => actionId(dungeon,'enter');

const seenEvents = state => new Set((state.log || []).filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));
const companionsOf = state => [...travellingParty(state)].filter(name => name !== state.player?.name);
const today = state => adventureDay(state.clock);
const sum = ledger => Object.values(ledger || {}).reduce((total,count) => total + count, 0);
// 받침에 맞춰 조사를 붙인다. ㄹ받침은 '로'를 쓴다.
const final = word => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code <= 11171 ? code % 28 : 0; };
const ro = word => word + (final(word) && final(word) !== 8 ? '으로' : '로');
const eul = word => word + (final(word) ? '을' : '를');
const iga = word => word + (final(word) ? '이' : '가');

// 기준 층: 들어가는 순간의 등반자 레벨 − 5(최소 1). 마을로 나올 때까지 바뀌지 않는다(2.2절).
export function outerDungeonBaseFloor(state) {
  return Math.max(1, getCharacterLevel(state) - 5);
}



export const durationText = minutes => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return (hours ? hours+'시간' : '')+(hours && rest ? ' ' : '')+(rest || !hours ? rest+'분' : '');
};

// 마을에서 한 일로 받는 이점.
function perksOf(state, dungeon, seen = seenEvents(state)) {
  return dungeon.perks.map(perk => ({...perk, done:seen.has(perk.event)}));
}

function entryConditionsMet(state,dungeon,seen) {
  const {event,quest}=dungeon.needs;
  return seen.has(event) && (!quest || Boolean(state.field.quests[quest]));
}

function entryBlock(state, dungeon, seen = seenEvents(state)) {
  if (combatEngaged(state)) return '교전 중에는 내려갈 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  return dungeonEntryStatus(state,dungeon)?.blocked || (!entryConditionsMet(state,dungeon,seen) ? dungeon.needs.reason : '');
}

// 지금 선 구역이 입구인 던전(안에 있지 않을 때).
export function outerDungeonAtGate(state) {
  if (insideOuterDungeon(state)) return null;
  const dungeon = outerDungeonByGate.get(state?.tower?.district);
  return dungeon && dungeon.town === state.place ? dungeon : null;
}

const bagsLeft = (run, room) => Math.max(0, (room.bags || 0) - (run.borrowed[room.index] || 0) - (run.debt[room.index] || 0));

// 방 사이 길. 앞으로 가는 길과 돌아가는 길을 함께 준다.
function linksFrom(dungeon, index) {
  const forward = dungeon.links.filter(link => link.from === index).map(link => ({...link, forward:true, target:link.to}));
  const back = [];
  for (const link of dungeon.links) {
    if (link.to === index && !back.some(row => row.target === link.from)) back.push({from:link.from, to:link.to, perk:link.perk, forward:false, target:link.from,ice:link.ice});
  }
  return [...forward, ...back];
}

function moveCost(dungeon, link, tide, seen) {
  const rule = dungeon.rule;
  const room = dungeon.rooms[link.target];
  if (room.water === 'sill') return {cost:0, note:''};
  if (link.perk?.free && seen.has(link.perk.event)) return {cost:0, note:link.perk.note};
  const base = room.water === 'flooded' ? rule.moveFlooded : tide?.ebb ? rule.moveAirEbb : rule.moveAirFlood;
  return {cost:base + (link.extra || 0), note:''};
}

const terrainOf = room => room.terrain || ROOM_WATER_LABEL[room.water];
const gatherAt = (room,run) => room.gather && (!room.gather.route || room.gather.route===run?.routes?.[room.index]);

function costLabel(dungeon,room,move) {
  const rule=dungeon.rule;
  const effect=move.unknown ? '잎 방향 미확인'
    : move.delta!==0 || (rule.limit ?? rule.empty)!=null ? ruleChangeLabel(rule,move.delta) : '';
  return [terrainOf(room),effect,move.unknown ? dungeon.moveMinutes+'~'+(dungeon.moveMinutes+30)+'분' : move.minutes+'분'].filter(Boolean).join(' · ');
}

function adjustRule(run,delta) {
  run.rule = Math.max(0,Math.min(run.max,run.rule+delta));
}

function entry(dungeon, verb, spec) {
  const {minutes,receiptMeta,apply,afterFight,validate,...rest} = spec;
  const row = {
    id:actionId(dungeon,verb), people:[], fieldUtility:true, scheduleWaitMinutes:minutes,
    invitation:dungeon.fullName, prose:spec.prose || spec.receipt,
    outerDungeon:{d:dungeon.id, verb},
    ...rest,
  };
  if (receiptMeta || validate) row.outerDungeonReceipt = {...receiptMeta, ...(validate ? {odAction:row.id} : {})};
  // 숨이 바닥나 떠오르는 것처럼 결과가 정산할 때 정해지는 일은 영수증과 시간에 덧붙인다.
  const applyResult = (s, effect) => {
    const result = effect(s, s.field.outerDungeons?.[dungeon.id]);
    if (!result) return;
    if (result.prose) row.prose += '\n\n'+result.prose;
    if (result.receipt) row.receipt += ' · '+result.receipt;
    if (result.minutes) row.scheduleWaitMinutes += result.minutes;
    if (result.receiptMeta) row.outerDungeonReceipt = {...row.outerDungeonReceipt, ...result.receiptMeta};
  };
  if (apply) row.applyField = s => applyResult(s,apply);
  if (afterFight) row.afterCombat = s => applyResult(s,afterFight);
  return row;
}

function enterAction(state,dungeon,approach=null,primary=true) {
  const seen = seenEvents(state);
  const blocked = entryBlock(state, dungeon, seen);
  const base = outerDungeonBaseFloor(state);
  const rule = dungeon.rule;
  const first = dungeon.rooms[0];
  const commonAliases=[ro(dungeon.name)+' 내려간다',dungeon.name+'에 들어간다',ro(dungeon.name)+' 들어간다','유적으로 내려간다'];
  return entry(dungeon,primary ? 'enter' : 'enter-'+approach.key,{
    validate:rule.id!=='breath',
    minutes:dungeon.moveMinutes,
    label:(approach?.label ?? ro(dungeon.name)+' 내려간다')+' ('+dungeon.moveMinutes+'분)',
    aliases:[...(primary ? commonAliases : []),...(approach ? [approach.label] : [])],
    invitation:dungeon.gateName+' 아래로 '+iga(dungeon.name)+' 이어진다.',
    prose:[approach?.prose,dungeon.enterText].filter(Boolean).join(' '),
    receipt:dungeon.fullName+'에 내려섰다. '+first.name+' · 지금 깊이 '+base+'층 상당.'
      +(approach ? ' · '+rule.labels[approach.value] : ''),
    receiptMeta:{odRoom:{d:dungeon.id,room:0,act:'enter',base,...(approach ? {approach:approach.key} : {})}},
    ...(blocked ? {blocked} : {}),
    apply:s => {
      const book = s.field.outerDungeons ||= {version:1};
      const run = book[dungeon.id] ||= initialDungeonRecord();
      // 다른 길로 떠밀려 나갔던 지난 입장의 주머니는 갚지 않은 것으로 넘긴다.
      if (run.inside) settleLeave(dungeon, run, false);
      const outfit = wardrobeDungeonPerk(s, dungeon.id);
      const bonus = run.credit + (outfit?.kind==='breath' ? 1 : 0);
      run.inside = true;
      run.room = 0;
      run.base = base;
      run.max = rule.max + bonus;
      run.rule = approach?.value ?? initialRuleValue(rule,bonus);
      if (rule.id==='keys') run.notaryRoom=0;
      // 김: 욕장 가운을 입고 들어오면 첫 김 구멍 방에 줄을 맨 것처럼 김이 차지 않는다.
      const firstSteam = outfit?.kind==='steam' ? dungeon.rooms.find(room=>room.steam) : null;
      if (firstSteam) (run.anchors ||= {})[firstSteam.index] = true;
      const credit = run.credit;
      run.credit = 0;
      run.borrowed = {};
      run.entered++;
      const notes = [credit ? '지난번에 주머니를 다 채워 걸었다 · '+rule.name+' +'+credit : '', outfit ? outfit.name+' · '+(outfit.kind==='breath' ? rule.name+' +1' : outfit.kind==='steam' ? '첫 김 구멍에 김이 차지 않는다' : '무기를 맡겨도 공격이 무뎌지지 않는다') : ''].filter(Boolean);
      return notes.length ? {receipt:notes.join(' · ')} : null;
    },
  });
}

// 숨이 바닥나면 어귀로 떠오른다. 지닌 것 · 살핀 방 · 빌린 주머니 기록은 그대로다.
function surface(dungeon, run, from) {
  const {rule} = dungeon;
  run.room = 0;
  if (rule.limit === rule.max) run.rule = rule.start;
  if (rule.id==='damp') run.archiveWet=true;
  return {prose:rule.surfaceText, minutes:rule.surfaceMinutes,
    receipt:(rule.surfaceReceipt || iga(rule.name)+' 다해 어귀로 떠올랐다')+' ('+rule.surfaceMinutes+'분)',
    receiptMeta:{odRoom:{d:dungeon.id, room:0, act:'surface', from}}};
}

function encounterHere(state, dungeon, run) {
  const boss = run.room === dungeon.boss.room;
  const route=run.routes?.[run.room];
  const enemy=boss ? dungeon.boss : dungeon.foes.find(foe=>foe.room===run.room && (!foe.route || foe.route===route) &&
    (!foe.predatorTrail || predatorRoute(state,dungeon,run.combat?.day)?.key===route) &&
    (!foe.sleeping || archiveFoeAwake(state,dungeon,run.room,run.combat?.day)));
  if (!enemy) return null;
  const site = dungeon.id+'.'+(boss ? 'boss' : enemy.id);
  const day = boss ? undefined : run.combat?.day ?? today(state);
  if (boss ? bossSettled(state, dungeon.id) : foeReceipt(state, site, day, ['answer','defeat'])) return null;
  const observed = boss ? state.log.some(line => line.role === 'system' && line.odBoss?.d === dungeon.id && line.odBoss.how === 'observe')
    : foeReceipt(state, site, day, ['observe']);
  return {enemy,site,day,boss,observed};
}

function encounterReceipt(dungeon, encounter, how, extra = {}) {
  const {enemy,site,day,boss} = encounter;
  if (boss) return {odBoss:{d:dungeon.id, how, ...extra}};
  return {odFoe:{d:dungeon.id, site, room:enemy.room, foe:enemy.id, day, how, ...extra}};
}

function takeDungeonItem(state, item) {
  const count = (state.items[item.id] || 0) + 1;
  if (!Number.isSafeInteger(count)) throw Error('가방 보유 수량이 한도에 도달했어.');
  state.items[item.id] = count;
}

function giveBossReward(state, dungeon, base, how) {
  const item = dungeon.boss.loot;
  const {isZoneBoss} = outerOpponent(dungeon.boss,base,true);
  const bonus = how === 'defeat' ? combatVictoryBonus(base,{isZoneBoss}) : {xp:0,coins:0};
  const xp = floorClearXp(base) + bonus.xp;
  const coins = Math.min(floorClearCoins(base) + bonus.coins, Number.MAX_SAFE_INTEGER - state.field.coins);
  takeDungeonItem(state,item);
  state.field.coins += coins;
  return {
    prose:dungeon.id==='d1' ? '돌문이 비켜난 자리에서 푸른 돌 한 조각을 건져 가방에 넣었다.' : eul(item.name)+' 챙겼다.',
    receipt:'공략 보수 · 원정 +'+xp+' XP · '+formatMoney(coins)+' · '+item.name+' ×1',
    receiptMeta:{odReward:{d:dungeon.id, base, xp, coins, item:item.id}},
  };
}

function giveFoeReward(state,encounter,floor) {
  const key='outer:'+encounter.site+'/'+encounter.day;
  const {rewards}=luckyMaterialHarvest(state,{id:key,rewards:sideEncounterLoot(floor),receipt:'',prose:''});
  const stone=monsterManaStoneDrop(state,floor,key);
  const granted=new Map();
  for (const item of stone ? [...rewards,stone] : rewards) {
    if (!Number.isSafeInteger((state.items[item.id] || 0)+1)) continue;
    takeDungeonItem(state,item);
    granted.set(item.id,{id:item.id,name:item.name,quantity:(granted.get(item.id)?.quantity || 0)+1});
  }
  return [...granted.values()];
}

function settleEncounter(state, dungeon, encounter, how, base) {
  const receiptMeta = encounterReceipt(dungeon, encounter, how);
  if (encounter.boss) {
    const opened = ro(dungeon.rooms[dungeon.end.room].name)+' 가는 길이 열렸다';
    if (state.legacyOuterDungeonReward) return {receiptMeta, receipt:opened};
    const reward = giveBossReward(state,dungeon,base,how);
    return {...reward, receipt:opened+' · '+reward.receipt, receiptMeta:{...receiptMeta,...reward.receiptMeta}};
  }
  state.career.bonusXp = Math.min(Number.MAX_SAFE_INTEGER, state.career.bonusXp + EXPEDITION_DISCOVERY_XP);
  const xp='원정 +'+EXPEDITION_DISCOVERY_XP+' XP';
  if (state.legacyOuterDungeonFoeReward) return {receiptMeta,receipt:xp};
  const items=giveFoeReward(state,encounter,base);
  receiptMeta.odFoe.reward={floor:base,items:items.map(({id,quantity})=>({id,quantity}))};
  return {receiptMeta,receipt:[xp,...items.map(({name,quantity})=>name+' ×'+quantity+' 획득')].join(' · ')};
}

function encounterActions(state, dungeon, run, encounter, seen) {
  if (!encounter) return [];
  const {enemy,site,day,boss,observed} = encounter;
  if (!observed) return [entry(dungeon,'observe-'+enemy.id,{
    validate:true,
    minutes:dungeon.lookMinutes,
    label:eul(enemy.name)+' 관찰한다',
    aliases:[eul(enemy.name)+' 관찰한다', '상대를 관찰한다'],
    prose:enemy.habit+'. '+enemy.clue+'.',
    receipt:enemy.name+' 관찰 · '+enemy.clue,
    receiptMeta:encounterReceipt(dungeon, encounter, 'observe'),
  })];

  const rule = dungeon.rule;
  const delta = boss && enemy.answerCost ? Number(seen.has(enemy.answerPerk)) - enemy.answerCost : enemy.delta ?? 0;
  const answerMinutes = enemy.answerMinutes ?? WORLD_MINUTES.action;
  const blocked = delta < -run.rule ? rule.name+' '+(-delta)+'칸이 필요해.'
    : enemy.requiresValue != null && run.rule!==enemy.requiresValue ? rule.name+' '+enemy.requiresValue+'일 때만 이 길을 내 줄 수 있어.'
    : enemy.minimumValue != null && run.rule<enemy.minimumValue ? rule.name+' '+enemy.minimumValue+'칸 이상이 필요해.'
    : enemy.requiresAnchor && !run.anchors?.[run.room] ? (enemy.anchorBlocked || '이 마디에 매듭을 걸고 내려와야 해.')
    : enemy.requiresNotary && !notaryPresent(run) ? '공증인과 함께 만기 표지를 보여 줘야 해.' : '';
  const answer = extra => entry(dungeon,'answer-'+enemy.id+(extra ? '-hung' : ''),{
    validate:true,
    minutes:answerMinutes,
    ruleCost:delta ? ruleChangeLabel(rule,delta) : '',
    label:(extra?.label ?? enemy.answer)+' ('+(delta ? ruleChangeLabel(rule,delta)+' · ' : '')+answerMinutes+'분)',
    aliases:[extra?.label ?? enemy.answer,...(boss && rule.id==='breath' ? ['숨비소리를 낸다'] : [])],
    prose:extra?.prose ?? enemy.resolution ?? enemy.answer+'. 길을 막던 '+iga(enemy.name)+' 자리를 비켰다.',
    receipt:enemy.name+' 대응'+(delta ? ' · '+ruleChangeLabel(rule,delta) : ''),
    blocked,
    apply:(s,r) => {
      adjustRule(r,delta);
      const result = settleEncounter(s, dungeon, encounter, 'answer', r.base);
      if (!dungeonRuleFailed(rule,r.rule)) return result;
      const rising = surface(dungeon, r, enemy.room);
      return {...rising, prose:[result.prose,rising.prose].filter(Boolean).join('\n\n'), receipt:result.receipt+' · '+rising.receipt,
        receiptMeta:{...result.receiptMeta, ...rising.receiptMeta}};
    },
  });
  const hp = outerOpponentHp(state,dungeon,enemy,run.base,boss);
  const {maxHp} = outerOpponent(enemy,run.base,boss);
  const start = entry(dungeon,'fight-'+enemy.id,{
    validate:true,
    minutes:WORLD_MINUTES.action,
    label:enemy.name+'와 싸운다 (HP '+hp+'/'+maxHp+')',
    aliases:[enemy.name+'와 싸운다', '전투를 시작한다'],
    receipt:enemy.name+' 교전 시작 · 적 HP '+hp+'/'+maxHp,
    prose:enemy.name+' 쪽으로 다가가 '+(rule.id==='blade' && run.rule>0 ? '자세를 낮췄다.' : '무기를 들었다.'),
    blocked:playResource(state,'hp').current <= 0 ? '체력이 바닥났어. 마을에 돌아가 회복해 줘.' : '',
    apply:(s,r) => {
      r.combat = {site,...(boss ? {} : {day}),hp,rules:{...emptyRoundRecord(s),engaged:true,
        skillRoles:SKILL_ROLE_VERSION,balanceVersion:2}};
    },
  });
  const unarmedAnswer=rule.id==='blade' && run.rule>0 ? enemy.hungAnswer : null;
  return [answer(),...(unarmedAnswer ? [answer(unarmedAnswer)] : []),start];
}

function battleActions(state, active) {
  const {dungeon,run,room,enemy,boss,combat} = active;
  const {rule} = dungeon;
  const encounter = {enemy,boss,site:combat.site,day:combat.day};
  const period=rule.roundsPerBreath ?? 3;
  const delta = (combat.rules.round + 1) % period === 0 ? dungeonRoundChange(state,dungeon,run,room) : 0;
  const noKill = delta!==0 && dungeonRuleFailed(rule,run.rule+delta);
  const maxHp = outerOpponent(enemy,run.base,boss).maxHp;
  const magicBlock=canalMagicBlock(state);
  const actions = [...outerDungeonRoundActions(state,combat.site,{noKill}), ...combatSupplyActions(state)].map(action => {
    const {combatRound:round,combatTactic:tactic} = action;
    const retreat = tactic?.kind === 'retreat';
    return entry(dungeon,retreat ? 'retreat' : 'round',{
      ...action,
      blocked:magicBlock && (action.combatSkill || action.combatHit?.attack==='arcane') ? magicBlock : action.blocked,
      validate:true,
      minutes:retreat ? rule.surfaceMinutes : WORLD_MINUTES.combat,
      afterFight:(s,r) => {
        if (round) adjustRule(r,delta);
        if (retreat || dungeonRuleFailed(rule,r.rule)) {
          delete r.combat;
          const hp = retreat ? tactic.recoveredHp : round.enemyHp.after;
          const receiptMeta = encounterReceipt(dungeon, encounter, 'retreat', {hp,maxHp});
          if (retreat) {
            r.room = 0;
            if (rule.id==='keys') r.notaryRoom=0;
            return {receiptMeta};
          }
          const rising = surface(dungeon, r, enemy.room);
          return {...rising, receipt:ruleChangeLabel(rule,delta)+' · 전투 철수 · '+rising.receipt,
            receiptMeta:{...receiptMeta, ...rising.receiptMeta}};
        }
        if (!round) return null;
        const pushed = rule.id==='knot' && !r.anchors?.[r.room] && round.strikes.some(strike=>strike.damage>0);
        const push = pushed ? pushUpChain(dungeon,r) : null;
        if (round.victory) {
          delete r.combat;
          const result = settleEncounter(s, dungeon, encounter, 'defeat', r.base);
          if (push) return {...push,prose:[result.prose,push.prose].filter(Boolean).join('\n\n'),
            receipt:result.receipt+' · '+push.receipt,receiptMeta:{...result.receiptMeta,...push.receiptMeta}};
          return delta ? {...result,receipt:ruleChangeLabel(rule,delta)+' · '+result.receipt} : result;
        }
        if (push) {
          delete r.combat;
          return {...push,receiptMeta:{...push.receiptMeta,
            ...encounterReceipt(dungeon,encounter,'retreat',{hp:round.enemyHp.after,maxHp})}};
        }
        r.combat.hp = round.enemyHp.after;
        return delta ? {receipt:ruleChangeLabel(rule,delta)} : null;
      },
    });
  });
  if (rule.id==='light') actions.push(lightLantern(dungeon,active));
  return actions;
}

function pushUpChain(dungeon,run) {
  const from = run.room;
  run.room = dungeon.links.find(link => link.to===from)?.from ?? 0;
  return {prose:'충격에 발이 미끄러졌다. 위쪽 고리를 붙들고 한 마디 올라선다.',
    receipt:'걸지 않은 마디에서 맞아 '+ro(dungeon.rooms[run.room].name)+' 밀려났다',
    receiptMeta:{odRoom:{d:dungeon.id,room:run.room,from,act:'pushback'}}};
}

function lightLantern(dungeon,active=null) {
  return entry(dungeon,'light-lantern',{
    validate:true,minutes:WORLD_MINUTES.action,
    label:'등불을 켠다 (길빛 0 · 어귀로)',
    aliases:['등불을 켠다','불을 켠다'],
    prose:'등불에 불을 붙이자 주위 물길의 반딧불이 한꺼번에 흩어진다.',
    receipt:'등불을 켰다 · 길빛 0',
    apply:(s,r) => {
      const from=r.room;
      r.rule=0;
      delete r.combat;
      const rising=surface(dungeon,r,from);
      if (!active) return rising;
      const {combat,enemy,boss,run}=active;
      const maxHp=outerOpponent(enemy,run.base,boss).maxHp;
      return {...rising,receiptMeta:{...rising.receiptMeta,
        ...encounterReceipt(dungeon,{enemy,boss,site:combat.site,day:combat.day},'retreat',{hp:combat.hp,maxHp})}};
    },
  });
}

export function outerDungeonEncounterDetails(state) {
  const inside = insideOuterDungeon(state);
  if (!inside) return null;
  const encounter = encounterHere(state, inside.dungeon, inside.run);
  if (!encounter?.observed) return [];
  const {dungeon,run} = inside;
  const {enemy,boss} = encounter;
  const hp = run.combat?.hp ?? outerOpponentHp(state,dungeon,enemy,run.base,boss);
  return [{name:enemy.name,kind:boss ? '유적 주인' : '일반종',appearance:enemy.habit,clue:enemy.clue,
    hp,maxHp:outerOpponent(enemy,run.base,boss).maxHp}];
}

function bossRewardDue(state,dungeon) {
  return !outerDungeonBossReward(state,dungeon.id) && outerDungeonBossClear(state,dungeon.id);
}

function recordEnd(state,dungeon,minutes=0) {
  if (endReached(state,dungeon.id)) return null;
  const due = bossRewardDue(state,dungeon);
  const reward = due && giveBossReward(state,dungeon,due.base,due.how);
  return {
    prose:reward?.prose,
    receipt:[reward?.receipt,dungeon.end.chronicle].filter(Boolean).join(' · '),
    receiptMeta:{...reward?.receiptMeta,odEnd:{d:dungeon.id,room:dungeon.end.room,
      ...(dungeon.hospitality?.days ? {day:adventureDay(state.clock,state.clock.elapsedMinutes+minutes)} : {})}},
  };
}

function moveActions(state, dungeon, run, seen, tide, encounter) {
  const rule = dungeon.rule;
  const here = dungeon.rooms[run.room];
  const settled = bossSettled(state, dungeon.id);
  const breath = rule.id==='breath';
  const flagged=rule.id==='smoke' && here.kind==='gate' ? dungeonEntryStatus(state,dungeon).blocked : '';
  const looked = lookedRooms(state,dungeon.id);
  return linksFrom(dungeon, here.index).flatMap(link => {
    const room = dungeon.rooms[link.target];
    const variants = breath ? [{...moveCost(dungeon,link,tide,seen),key:link.key ?? '',minutes:dungeon.moveMinutes}]
      : dungeonMoves(state,dungeon,run,link,looked);
    return variants.map(move => {
      const delta = breath ? -move.cost : move.delta;
      const {key,minutes} = move;
      const note = move.note || link.note || '';
      const failed = (delta!==0 || rule.id==='breath') && dungeonRuleFailed(rule,run.rule+delta);
      const empties = !move.unknown && failed && room.index!==0;
      const blocked = move.blocked || (link.forward && flagged ? flagged
        : link.forward && link.needsBoss && !settled ? dungeon.boss.blockText
        : link.forward && encounter?.enemy.link && link.key === encounter.enemy.link ? encounter.enemy.name+' 때문에 아래 계단이 막혀 있다.'
        : link.forward && rule.id==='knot' && run.rule===0 ? '돌톱니 유적으로 돌아가 허리끈을 새로 받아 줘.'
        : delta < -run.rule ? (rule.id==='water' ? '어귀에서 밖으로 나가 물통을 다시 받아 줘.'
          : iga(rule.name)+' 모자라. '+(breath ? '숨을 고르거나 공기주머니를 빌려 줘.' : '규칙 행동으로 한 칸 더 마련해 줘.'))
        : '');
      const way = link.label ? link.label+' ' : '';
      const verb = move.verb ? way+ro(room.name)+' '+move.verb
        : link.forward ? way+ro(room.name)+' 내려간다' : (room.index === 0 ? '어귀 ' : '')+ro(room.name)+' 돌아간다';
      const aliases = move.verb ? [verb,way+move.verb] : [ro(room.name)+' 간다',verb,...(link.label ? [link.label+' 간다'] : [])];
      return entry(dungeon,'go-'+room.index+(key ? '-'+key : ''),{
        validate:!breath || room.kind === 'end',
        minutes, label:verb+' ('+costLabel(dungeon,room,{...move,delta})+')', aliases,
        prose:room.arrive,
        receipt:move.iceFail ? room.name+' 쪽으로 얼음을 건너려 했다.' : here.name+'에서 '+ro(room.name)+' 옮겼다. '+(delta!==0 || (rule.limit ?? rule.empty)!=null ? ruleChangeLabel(rule,delta)+(note ? ' ('+note+')' : '') : (note || terrainOf(room)))+'.',
        receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'move',from:here.index,...(key&&!breath?{path:key}:{}),...(move.cutRoot ? {cutRoot:move.cutRoot} : {}),
          ...(move.loud ? {noiseDay:adventureDay(state.clock,state.clock.elapsedMinutes+minutes)} : {})}},
        move:{to:room.index,forward:link.forward,cost:Math.max(0,-delta),delta,minutes,water:room.water,terrain:terrainOf(room),
          unknown:move.unknown,note,empties,key,alert:move.alert,summary:costLabel(dungeon,room,{...move,delta})},
        ...(blocked ? {blocked} : {}),
        apply:(s,r) => {
          if (move.iceFail) return surface(dungeon,r,here.index);
          if (room.kind==='end' && dungeonTimeWindow(s,dungeon)) {
            const arrival={...s,clock:{...s.clock,elapsedMinutes:s.clock.elapsedMinutes+minutes}};
            if (elapsedDungeonClosure(arrival,dungeon,s.clock)) {
              return {receipt:'통행 시각이 끝나 끝자리에 닿지 못했다.',receiptMeta:{odRoom:{d:dungeon.id,room:r.room,act:'time-stop'}}};
            }
          }
          adjustRule(r,delta);
          r.room = room.index;
          if (move.route) (r.routes ||= {})[room.index]=move.route;
          if (move.anchor===true) (r.anchors ||= {})[room.index]=true;
          if (move.anchor===false && r.anchors) delete r.anchors[room.index];
          if (move.cutRoot) (r.rootCuts ||= []).push(move.cutRoot);
          if (rule.id==='keys') {
            if (move.notaryStays) return {prose:'두 열쇠로 곁문을 연 뒤 공증인은 앞방에서 장부를 베껴 쓴다. 필요한 경우 이 방 대화 구멍으로 부를 수 있다.'};
            r.notaryRoom=room.index;
          }
          if (failed && room.index!==0) return surface(dungeon,r,room.index);
          if (room.sporePath) (r.sporePaths ||= {})[room.index]=calendarDayIndex(s.clock,s.clock.elapsedMinutes+minutes);
          return room.kind==='end' ? recordEnd(s,dungeon,minutes) : null;
        },
      });
    });
  });
}

function dungeonRewardActions(state,dungeon,room,looked) {
  if (room.loot && looked.has(room.index) && !outerDungeonItemFound(state,dungeon.id,room.loot.item.id)) {
    const {item,text} = room.loot;
    return [entry(dungeon,item.id===OD1_ITEMS.pouch.id?'take-pouch':'take-loot',{
      validate:true, minutes:WORLD_MINUTES.action, label:eul(item.name)+' 챙긴다',
      prose:text, receipt:item.name+' ×1 획득',
      receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'loot',item:item.id}},
      apply:s => { takeDungeonItem(s,item); },
    })];
  }
  if (room.kind === 'end' && !endReached(state,dungeon.id) && bossSettled(state,dungeon.id)) {
    return [entry(dungeon,'record-end',{
      validate:true, minutes:WORLD_MINUTES.action, label:'끝자리를 연대기에 남긴다',
      prose:room.look, receipt:'끝자리 기록', apply:s => recordEnd(s,dungeon),
    })];
  }
  const due = room.kind === 'boss' && bossRewardDue(state,dungeon);
  return due ? [entry(dungeon,'claim-keeper',{
    validate:true, minutes:WORLD_MINUTES.action, label:'주인 공략 보수를 챙긴다',
    prose:room.look, receipt:'지난 공략의 보수를 챙겼다', apply:s => giveBossReward(s,dungeon,due.base,due.how),
  })] : [];
}

function lookAction(state, dungeon, run, looked) {
  const room = dungeon.rooms[run.room];
  if (looked.has(room.index)) return [];
  if (steamObscuresRoom(run,room)) return [entry(dungeon,'look-obscured',{
    validate:true,minutes:dungeon.lookMinutes,label:eul(room.name)+' 살핀다 ('+dungeon.lookMinutes+'분)',
    aliases:['방을 살핀다','주변을 살핀다',eul(room.name)+' 살핀다'],
    prose:'희게 찬 김 너머로 난간 끝이 어디인지 보이지 않는다. 높은 돌고리에 줄을 매어 바깥 턱까지 길을 내야 한다.',
    receipt:room.name+' 조사 실패 · 김에 가림',
    receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'look-obscured'}},
  })];
  const glare=glareLookDelay(state,dungeon,run,room);
  const minutes=dungeon.lookMinutes+glare;
  return [entry(dungeon,'look',{
    validate:Boolean(glare),minutes,
    resultEvent:actionId(dungeon,'look-'+room.index),
    label:eul(room.name)+' 살핀다 ('+minutes+'분)',
    aliases:['방을 살핀다','주변을 살핀다',eul(room.name)+' 살핀다'],
    ruleCost:glare ? '소금 눈부심 +'+glare+'분' : '',
    prose:(glare ? '반사광을 피해 그늘에서 돌의 윤곽이 보일 때마다 눈을 가리고 조금씩 살핀다. ' : '')+room.look+(dungeon.rule.id==='lost' ? ' 누운 잎은 '+leafSideLabel(leafSide(state,room.index))+' 길을 가리킨다.' : ''),
    receipt:dungeon.name+' · '+eul(room.name)+' 처음 살폈다 · 원정 +'+OUTER_DUNGEON_LOOK_XP+' XP'+(glare ? ' · 소금 눈부심 +'+glare+'분' : '')+(gatherAt(room,run) ? ' · '+room.gather.spot+'에서 '+eul(room.gather.name)+' 거둘 수 있다' : ''),
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'look'}},
  })];
}

function gatherAction(state, dungeon, run, looked) {
  const room = dungeon.rooms[run.room];
  if (!gatherAt(room,run) || !looked.has(room.index) || steamObscuresRoom(run,room)) return [];
  const {gather} = room;
  const day = today(state);
  const quantity = gather.qty ?? 1;
  const blocked = run.gathered[room.index] === day ? '오늘은 이미 거뒀어. 하루가 지나면 다시 찬다.'
    : gather.foe && !foeReceipt(state,dungeon.id+'.'+gather.foe,day,['observe']) ? '덩굴을 관찰해 약이 되는 뿌리를 알아봐 줘.'
    : !Number.isSafeInteger((state.items[gather.id] || 0) + quantity) ? '가방 보유 수량이 한도에 도달했어.' : '';
  return [entry(dungeon,'gather',{
    validate:dungeon.rule.id!=='breath',
    minutes:dungeon.gatherMinutes,
    resultEvent:actionId(dungeon,'gather-'+room.index+'-d'+day),
    label:room.gather.spot+'에서 '+eul(room.gather.name)+' 거둔다 ('+dungeon.gatherMinutes+'분)',
    aliases:[eul(room.gather.name)+' 거둔다', eul(room.gather.name)+' 채집한다', '채집한다'],
    prose:room.gather.text,
    receipt:room.name+'에서 '+room.gather.name+' '+quantity+'개를 거뒀다. 하루 한 번.',
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'gather'}},
    rewards:Array.from({length:quantity},()=>({id:gather.id,name:gather.name})),
    ...(blocked ? {blocked} : {}),
    apply:(s,r) => { r.gathered[room.index] = day; },
  })];
}

// 숨방의 공기주머니. 일행이 있으면 한 사람마다 주머니를 하나 더 빌려야 같은 칸을 번다.
function bagActions(state, dungeon, run) {
  const room = dungeon.rooms[run.room];
  if (!(room.bags > 0)) return [];
  const rule = dungeon.rule;
  const need = 1 + companionsOf(state).length;
  const left = bagsLeft(run, room);
  const gain = Math.min(rule.bagGain, run.max - run.rule);
  const blocked = run.rule >= run.max ? iga(rule.name)+' 가득 찼어.'
    : left < need ? (left ? '일행까지 숨을 돌리려면 주머니 '+need+'개가 필요해. 남은 주머니는 '+left+'개야.' : '이 방의 주머니는 모두 비었어.')
    : '';
  return [entry(dungeon,'borrow',{
    minutes:5,
    label:'공기주머니'+(need > 1 ? ' '+need+'개' : '')+'를 빌린다 ('+rule.name+' +'+rule.bagGain+' · 남은 '+left+')',
    aliases:['공기주머니를 빌린다','주머니를 빌린다','숨을 채운다'],
    prose:'벽 고리에서 공기주머니를 내려 주둥이를 문다. 가죽이 납작하게 줄어드는 만큼 가슴이 다시 찬다. 빈 주머니는 허리에 맨다. 올라갈 때 채워 걸어야 한다.',
    receipt:room.name+'에서 공기주머니 '+need+'개를 빌렸다. '+rule.name+' +'+gain+'. 나올 때 채워 건다.',
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'borrow', bags:need}},
    bag:{need, left, gain:rule.bagGain},
    ...(blocked ? {blocked} : {}),
    apply:(s,r) => {
      r.borrowed[room.index] = (r.borrowed[room.index] || 0) + need;
      r.rule = Math.min(r.max, r.rule + rule.bagGain);
    },
  })];
}

// 어귀에서는 물 위 공기로 숨을 끝까지 고를 수 있다.
function refillAction(state, dungeon, run) {
  if (dungeon.rule.id !== 'breath' || run.room !== 0 || run.rule >= run.max) return [];
  const rule = dungeon.rule;
  return [entry(dungeon,'refill',{
    minutes:rule.refillMinutes,
    label:'어귀에서 '+eul(rule.name)+' 고른다 ('+rule.name+' '+run.max+'까지 · '+rule.refillMinutes+'분)',
    aliases:['숨을 고른다','숨을 채운다'],
    prose:'천장에 고인 공기에 얼굴을 내밀고 숨을 고른다. 가슴이 가라앉을 때까지 기다린다.',
    receipt:'어귀에서 '+eul(rule.name)+' 골랐다. '+rule.name+' '+run.max+' / '+run.max+'.',
    receiptMeta:{odRoom:{d:dungeon.id, room:0, act:'refill'}},
    apply:(s,r) => { r.rule = r.max; },
  })];
}

function dungeonRuleActions(state,dungeon,run,room) {
  const recovery = dungeonRecoveryAction(state,dungeon,run,room);
  const rows = [];
  if (recovery) {
    const {rule} = dungeon;
    const {verb,label,delta,prose,anchor,minutes=15,receipt} = recovery;
    const actual = delta > 0 ? Math.min(delta,run.max-run.rule) : -Math.min(-delta,run.rule);
    rows.push(entry(dungeon,verb,{
      validate:true,minutes,label:label+' ('+(delta ? ruleChangeLabel(rule,delta)+' · ' : '')+minutes+'분)',
      aliases:[label],prose,ruleCost:actual ? ruleChangeLabel(rule,actual) : '',receipt:receipt || ruleChangeLabel(rule,actual),
      blocked:actual===0 && !anchor && !receipt ? (delta>0 ? '이미 가득 찼어.' : rule.id==='smoke' ? '아직 숨이 가빠지지 않았어.'
        : rule.id==='mana' ? '아직 마력 멀미가 없어.' : rule.id==='damp' ? '아직 습기가 차지 않았어.' : '식힐 열기가 없어.') : '',
      receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:verb,delta:actual}},
      apply:(s,r) => {
        adjustRule(r,delta);
        if (anchor) (r.anchors ||= {})[room.index]=true;
      },
    }));
  }
  if (dungeon.rule.id==='ice') for (const link of linksFrom(dungeon,room.index)) {
    if (!link.ice || soundedIce(state,dungeon,link)) continue;
    const target=dungeon.rooms[link.target].name;
    const thin=link.ice==='thin';
    const label=target+' 쪽 얼음을 세 번 두드린다';
    rows.push(entry(dungeon,'tap-ice-'+link.target,{
      validate:true,minutes:5,label,aliases:[label],
      prose:thin ? '쇠막대로 세 번째 두드리자 낮은 울림이 끊겨 번진다. 이쪽 얼음은 얇아 가장자리 줄로 돌아야 한다.'
        : '세 번 두드리자 울림이 또렷하게 되돌아온다. 이 통로의 얼음은 두껍다.',
      receipt:target+' 쪽 얼음 두께 확인 · '+(thin ? '얇은 얼음' : '두꺼운 얼음'),
      receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'tap-ice',edge:icePassage(link),
        day:adventureDay(state.clock,state.clock.elapsedMinutes+5)}},
    }));
  }
  if (run.archiveWet) rows.push(entry(dungeon,'dry-records',{
    validate:true,minutes:15,label:'젖은 책과 기록을 말린다',aliases:['젖은 기록을 말린다'],
    prose:'방수문 앞 선반에 마른 천을 펴고 젖은 책등과 기록 종이를 받쳐 물기를 뺀다.',
    receipt:'책과 기록을 말렸다 · 서고 안으로 다시 갈 수 있다',
    receiptMeta:{odRoom:{d:dungeon.id,room:0,act:'dry-records'}},apply:(s,r)=>{delete r.archiveWet;},
  }));
  if (room.sporePath && !run.anchors?.[room.index]) rows.push(entry(dungeon,'tie-bell-thread',{
    validate:true,minutes:5,label:'방울 달린 노래 실타래를 묶는다',aliases:['방울 실을 묶는다','노래 실타래를 묶는다'],
    prose:'길목의 굳은 갱목에 방울 실을 느슨하게 감는다. 포자가 자취를 덮어도 이 방은 소리로 찾을 수 있다.',
    receipt:'방울 실을 묶었다 · 자정에도 길이 남는다',receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'tie-bell-thread'}},
    apply:(s,r)=>{(r.anchors ||= {})[room.index]=true;},
  }));
  if (room.clockwork && !run.anchors?.[room.index]) {
    const open={validate:true,receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'open-clockwork'}},
      apply:(s,r)=>{(r.anchors ||= {})[room.index]=true;}};
    rows.push(entry(dungeon,'wind-clockwork',{
      ...open,minutes:15,label:'태엽을 손으로 감아 연다',aliases:['태엽을 감는다','태엽을 손으로 감아 연다'],
      prose:'손잡이를 여러 번 잡아 돌리자 오래된 톱니가 차례차례 맞물리고 앞길이 열린다.',
      receipt:'손으로 태엽을 감아 장치를 열었다',
    }),entry(dungeon,'light-clockwork',{
      ...open,minutes:5,label:'운하 불빛을 빌려 장치를 연다',aliases:['운하 불빛으로 연다'],
      prose:'청록빛을 작동판에 모으자 태엽이 짧게 돌고 앞길이 열린다.',
      receipt:'청록빛으로 운하 장치를 열었다',blocked:canalMagicBlock(state),
    }));
  }
  if (dungeon.rule.id==='light') rows.push(lightLantern(dungeon));
  if (room.kind!=='gate' && room.kind!=='end' && run.rootCuts?.length) {
    rows.push(entry(dungeon,'waterfall-retreat',{
      validate:true,minutes:dungeon.rule.surfaceMinutes,label:'폭포 바깥줄을 잡고 철수한다',
      aliases:['폭포 바깥줄로 철수한다','폭포 바깥줄을 잡고 철수한다'],receipt:'바깥줄로 철수',
      apply:(s,r)=>({...surface(dungeon,r,room.index),minutes:0}),
    }));
  }
  if (room.birdPost && !heardBirdWarning(state,dungeon,room)) {
    const route=predatorRoute(state,dungeon);
    rows.push(entry(dungeon,'listen-birds',{
      validate:true,minutes:5,label:'파수꾼의 새 울음을 듣는다',aliases:['파수꾼의 새 울음을 듣는다','새 울음을 듣는다'],
      prose:route.label+'에서 새 울음이 끊긴다. 위 파수꾼이 보내는 같은 신호가 그쪽 아래에 맹수가 있다고 알린다.',
      receipt:'새 울음 경보 · '+route.label+'에 맹수 흔적',
      receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'listen-birds',day:today(state),route:route.key}},
    }));
  }
  if (dungeon.rule.id==='keys' && !notaryPresent(run)) {
    rows.push(entry(dungeon,'call-notary',{
      validate:true,minutes:5,label:'대화 구멍으로 공증인을 부른다',aliases:['공증인을 부른다','공증인과 합류한다'],
      prose:'대화 구멍으로 부르는 소리에 공증인이 장부를 덮고, 같이 열어 둔 곁문으로 들어온다. 다시 두 열쇠를 쓸 수 있다.',
      receipt:'공증인과 합류 · 열쇠 2 / 2',receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'rejoin-notary'}},
      apply:(s,r)=>{r.notaryRoom=r.room;},
    }));
  }
  return rows;
}

// 나갈 때의 정산. 다 채워 걸면 빚이 없어지고 다음 입장에 덤이 붙는다. 그냥 올라가면 그 방 주머니가 비어 있다.
function settleLeave(dungeon, run, repay) {
  if (repay) {
    run.debt = {};
    run.credit = dungeon.rule.creditGain;
  } else {
    for (const room of bagRooms(dungeon)) {
      const owed = Math.min(room.bags, (run.debt[room.index] || 0) + (run.borrowed[room.index] || 0));
      if (owed) run.debt[room.index] = owed;
    }
    run.credit = 0;
  }
  delete run.combat;
  delete run.routes;
  if (dungeon.rule.id!=='mana') delete run.anchors;
  delete run.notaryRoom;
  delete run.rootCuts;
  delete run.archiveWet;
  run.borrowed = {};
  run.inside = false;
  run.room = 0;
  run.rule = 0;
}

// 빌린 주머니와 갚지 않고 남긴 주머니. 방 이름과 함께 적는다.
export function owedBags(dungeon, run) {
  const rooms = bagRooms(dungeon).map(room => ({room, count:(run.borrowed[room.index] || 0) + (run.debt[room.index] || 0)})).filter(row => row.count);
  return {total:rooms.reduce((n,row) => n + row.count, 0), rooms};
}

function endChoiceActions(state,dungeon,room) {
  if (room.kind!=='end' || !bossSettled(state,dungeon.id) || outerDungeonDecision(state,dungeon)) return [];
  return (dungeon.end.choices || []).map(choice=>entry(dungeon,'choose-'+choice.id,{
    validate:true,minutes:WORLD_MINUTES.action,label:choice.label,aliases:[choice.label],
    prose:choice.text,receipt:choice.chronicle,receiptMeta:{odDecision:{d:dungeon.id,id:choice.id}},
  }));
}

function finishDungeonVisit(state,dungeon,run,repay) {
  const decision=outerDungeonDecision(state,dungeon);
  const finished = run.room === dungeon.end.room || reachedRooms(state,dungeon.id).has(dungeon.end.room);
  const end = finished && bossSettled(state,dungeon.id) ? recordEnd(state,dungeon) : null;
  const memento=(end || endReached(state,dungeon.id)) && (!dungeon.end.choices || decision) && !outerDungeonKeepsakeGiven(state,dungeon.id);
  settleLeave(dungeon,run,repay);
  if (!memento) return end;
  const item = dungeon.end.keepsake;
  takeDungeonItem(state,item);
  if (decision?.cargo) takeDungeonItem(state,decision.cargo);
  return {
    prose:[end?.prose,decision?.returnText,dungeon.end.keepsakeText].filter(Boolean).join('\n\n'),
    receipt:[end?.receipt,item.name+' ×1 획득',decision?.cargo && decision.cargo.name+' ×1 인수'].filter(Boolean).join(' · '),
    receiptMeta:{...end?.receiptMeta,odKeepsake:{d:dungeon.id,item:item.id}},
  };
}

function leaveActions(state, dungeon, run) {
  const room = dungeon.rooms[run.room];
  if (room.index !== 0 && room.kind !== 'end') return [];
  const rule = dungeon.rule;
  const owed = owedBags(dungeon, run);
  const climb = dungeon.moveMinutes + (room.kind === 'end' ? dungeon.moveMinutes * 2 : 0);
  const plain = entry(dungeon,'leave',{
    validate:true,
    minutes:climb,
    label:(rule.id!=='breath' ? '마을로 돌아간다' : owed.total ? '그냥 올라간다' : '물 위로 올라간다')+' ('+climb+'분)',
    aliases:['물 위로 올라간다','올라간다','유적에서 나간다','그냥 올라간다','마을로 돌아간다'],
    prose:dungeon.leaveText,
    receipt:dungeon.fullName+'에서 올라왔다.'+(owed.total ? ' 빌린 주머니 '+owed.total+'개를 채우지 않았다. 다음에는 그 방 주머니가 비어 있다.' : ''),
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'leave', repaid:false, owed:owed.total}},
    leave:{repay:false, owed:owed.total, minutes:climb},
    ...(room.kind==='end' && dungeon.end.choices && !outerDungeonDecision(state,dungeon)
      ? {blocked:dungeon.end.choiceHint || '상자 앞에서 기록을 어떻게 할지 정해 줘.'} : {}),
    apply:(s,r) => finishDungeonVisit(s,dungeon,r,false),
  });
  if (!owed.total) return [plain];
  const minutes = climb + owed.total * rule.bagFillMinutes;
  const repay = entry(dungeon,'leave-repay',{
    validate:true,
    minutes,
    label:'채워 걸고 올라간다 ('+durationText(minutes)+')',
    aliases:['채워 걸고 올라간다','주머니를 채워 건다','빚을 갚고 올라간다'],
    prose:dungeon.repayText+'\n\n'+dungeon.leaveText,
    receipt:dungeon.fullName+'에서 올라왔다. 빌린 주머니 '+owed.total+'개를 모두 채워 걸었다 · 빚 없음 · 불턱의 대접 · 다음에 내려갈 때 '+rule.name+' +'+rule.creditGain+'.',
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'leave', repaid:true, owed:owed.total}},
    leave:{repay:true, owed:owed.total, minutes},
    apply:(s,r) => finishDungeonVisit(s,dungeon,r,true),
  });
  return [repay, plain];
}

function finishTimedVisit(state,inside,window,arrivedEnd=false) {
  const {dungeon,run,room} = inside;
  const active=outerCombatSite(state);
  const retreat=active?.boss ? {hp:active.combat.hp,maxHp:outerOpponent(active.enemy,run.base,true).maxHp} : null;
  const memento=(arrivedEnd || endReached(state,dungeon.id)) && !outerDungeonKeepsakeGiven(state,dungeon.id);
  const receiptMeta={odTimeExit:{d:dungeon.id,reason:window.reason,room:room.index,...(retreat?{retreat}:{})}};
  settleLeave(dungeon,run,false);
  if (!memento) return {prose:window.prose,receipt:window.receipt,receiptMeta};
  const item=dungeon.end.keepsake;
  takeDungeonItem(state,item);
  return {prose:window.prose+'\n\n'+dungeon.end.keepsakeText,receipt:window.receipt+' · '+item.name+' ×1 획득',
    receiptMeta:{...receiptMeta,odKeepsake:{d:dungeon.id,item:item.id}}};
}

export function closeOuterDungeonDuring(state,beforeClock,arrivedEnd=false) {
  const inside=insideOuterDungeon(state);
  if (!inside) return null;
  const ended=elapsedDungeonClosure(state,inside.dungeon,beforeClock);
  return ended ? finishTimedVisit(state,inside,ended,arrivedEnd) : null;
}

// 지금 고를 수 있는 던전 행동. 입구 구역에서는 내려가는 행동 하나, 안에서는 그 방의 행동만 준다.
export function outerDungeonActions(state) {
  const inside = insideOuterDungeon(state);
  if (!inside) {
    const dungeon = outerDungeonAtGate(state);
    if (!dungeon) return [];
    return dungeon.approaches ? dungeon.approaches.map((approach,i)=>enterAction(state,dungeon,approach,i===0)) : [enterAction(state,dungeon)];
  }
  const {dungeon,run,room} = inside;
  const closed=dungeonTimeWindow(state,dungeon);
  if (closed?.closed) return [entry(dungeon,'time-return',{
    validate:true,minutes:WORLD_MINUTES.action,label:'마을로 돌아간다',receipt:'귀환',
    apply:s => finishTimedVisit(s,insideOuterDungeon(s),closed),
  })];
  const active = outerCombatSite(state);
  if (active) return battleActions(state, active);
  const encounter = encounterHere(state, dungeon, run);
  const seen = seenEvents(state);
  const tide = outerDungeonTide(state, dungeon);
  const looked = lookedRooms(state, dungeon.id);
  return [
    ...lookAction(state, dungeon, run, looked),
    ...bagActions(state, dungeon, run),
    ...refillAction(state, dungeon, run),
    ...dungeonRuleActions(state,dungeon,run,room),
    ...gatherAction(state, dungeon, run, looked),
    ...dungeonRewardActions(state, dungeon, inside.room, looked),
    ...endChoiceActions(state,dungeon,room),
    ...encounterActions(state, dungeon, run, encounter, seen),
    ...moveActions(state, dungeon, run, seen, tide, encounter),
    ...leaveActions(state, dungeon, run),
  ];
}

// 장면 문맥. 지금 던전 · 방 · 고유 규칙 한 줄만 준다(약 50토큰).
export function outerDungeonScene(state) {
  const inside = insideOuterDungeon(state);
  if (!inside) return null;
  const {dungeon,run,room} = inside;
  const town = placeById[dungeon.town];
  const tide = outerDungeonTide(state, dungeon);
  const clock=dungeon.rule.id==='waterclock' || dungeon.rule.window ? dungeonTimeWindow(state,dungeon) : null;
  const value=dungeon.rule.labels?.[run.rule] ?? (clock ? (dungeon.rule.window ? clock.status+' · '+durationText(clock.minutesLeft)+' 남음' : '저녁 종까지 '+durationText(clock.minutesLeft))
    : ['shade','canal'].includes(dungeon.rule.id) ? dungeonEntryStatus(state,dungeon).label
    : dungeon.rule.id==='keys' ? (notaryPresent(run) ? '공증인과 함께 · 2/2' : '공증인과 떨어짐 · 1/2')
    : dungeon.rule.id==='ice' ? iceProgress(state,dungeon,room) : run.rule+'/'+run.max);
  const rule=dungeon.rule.name+' '+value+(tide ? ' · '+(tide.ebb ? '썰물' : '밀물') : '');
  const obscured=steamObscuresRoom(run,room);
  const looked = lookedRooms(state,dungeon.id).has(room.index) && !obscured;
  const guide = looked && dungeon.rule.id==='lost' ? ' 누운 잎은 '+leafSideLabel(leafSide(state,room.index))+'을 가리킨다.' : '';
  return {zone:(town.region || town.name)+' · '+dungeon.name, situation:dungeon.name+' · '+room.name+' ('+terrainOf(room)+')',
    beat:looked ? room.arrive+' '+room.look+guide : room.arrive+(obscured ? ' 김에 가려 살피려면 먼저 높은 곳에 줄을 맨다.' : ''),boss:null,
    outerDungeon:{name:dungeon.fullName,room:room.name,water:terrainOf(room),rule,
      law:dungeon.rule.law ?? iga(dungeon.rule.meterName || dungeon.rule.name)+' '+(dungeon.rule.limit ?? dungeon.rule.empty)+'이 되면 어귀로 돌아간다. 끝자리 너머로는 들어가지 않는다.'}};
}

// ------------------------------------------------------------------ 화면 모델

function iceProgress(state,dungeon,room) {
  const passages=linksFrom(dungeon,room.index);
  return '확인 '+passages.filter(link=>soundedIce(state,dungeon,link)).length+' / '+passages.length;
}

function roomMap(state, dungeon, run) {
  const reached = reachedRooms(state, dungeon.id);
  const looked = lookedRooms(state, dungeon.id);
  const settled = bossSettled(state, dungeon.id);
  const forks = new Set(dungeon.links.filter((link,i,all) => all.some((other,j) => j !== i && other.from === link.from)).map(link => link.from));
  return dungeon.rooms.map(room => {
    const erased=sporePathErased(state,run,room);
    return {
      index:room.index, name:room.name, short:room.short, water:room.water, terrain:terrainOf(room), kind:room.kind,
      here:Boolean(run?.inside) && run.room === room.index,
      reached:reached.has(room.index), looked:looked.has(room.index) && !erased,
      ...(room.sporePath ? {erased,thread:Boolean(run?.anchors?.[room.index])} : {}),
      fork:room.kind==='fork' || forks.has(room.index),
      ...(room.bags ? {bags:room.bags, bagsLeft:run ? bagsLeft(run, room) : room.bags} : {}),
      ...(gatherAt(room,run) ? {gather:room.gather.name, gathered:Boolean(run) && run.gathered[room.index] === today(state)} : {}),
      ...(room.kind === 'boss' ? {boss:dungeon.boss.name, bossSettled:settled} : {}),
    };
  });
}

function tideView(state, dungeon) {
  const tide = outerDungeonTide(state, dungeon);
  if (!tide) return null;
  return {ebb:tide.ebb, label:tide.ebb ? '썰물' : '밀물', minutesLeft:tide.minutesLeft, leftText:durationText(tide.minutesLeft),
    percent:tide.ebb && tide.span ? Math.round(tide.minutesLeft * 100 / tide.span) : 0,
    note:tide.ebb ? dungeon.rule.ebbNote : dungeon.rule.floodNote, nextText:tide.ebb ? '' : '썰물까지 '+durationText(tide.minutesLeft)};
}

// 입구 카드. 입구 구역에 서 있을 때만 준다.
export function outerDungeonGateView(state) {
  const dungeon = outerDungeonAtGate(state);
  if (!dungeon) return null;
  const seen = seenEvents(state);
  const run = dungeonRecord(state, dungeon.id);
  const rule = dungeon.rule;
  const blocked = entryBlock(state, dungeon, seen);
  const base = outerDungeonBaseFloor(state);
  const level = getCharacterLevel(state);
  const companions = companionsOf(state).length;
  const debt = run ? bagRooms(dungeon).map(room => ({name:room.name, count:run.debt[room.index] || 0})).filter(row => row.count) : [];
  return {
    id:dungeon.id, code:dungeon.code, name:dungeon.name, fullName:dungeon.fullName, gateName:dungeon.gateName, summary:dungeon.summary, tone:dungeon.tone,
    actionId:outerDungeonEnterId(dungeon),blocked,
    entryChoices:dungeon.approaches?.map((choice,i)=>({id:actionId(dungeon,i===0 ? 'enter' : 'enter-'+choice.key),label:choice.label})),
    base, level, roomCount:dungeon.rooms.length - 1, foeCount:dungeon.foes.length, bossName:dungeon.boss.name,
    foes:dungeon.foes.map(foe => foe.name),
    need:{label:dungeon.needs.label,done:entryConditionsMet(state,dungeon,seen),reason:dungeon.needs.reason},
    perks:perksOf(state, dungeon, seen),
    rule:{id:rule.id,icon:rule.icon || 'bubble',name:rule.name,meterName:rule.meterName,max:rule.max+(run?.credit || 0),
      start:initialRuleValue(rule,run?.credit || 0),bonus:run?.credit || 0,
      valueLabel:rule.labels ? '입장할 때 선택' : rule.id==='waterclock' ? '12:00~18:00' : rule.id==='shade' ? '12:00~14:00 볕' : rule.id==='dusk' ? '05:00~19:00' : rule.id==='canal' ? '00:00~05:00 통금' : rule.id==='ice' ? '쇠막대 · 5분' : '',lines:rule.lines.map(([tone,text]) => ({tone,text}))},
    status:dungeonEntryStatus(state,dungeon)?.label,
    cedar:rule.cedar ? carriesDungeonTool(state,rule.cedar) : null,
    coat:rule.coat ? carriesDungeonTool(state,rule.coat) : null,
    mask:rule.mask ? carriesDungeonTool(state,rule.mask) : null,
    goggles:rule.goggles ? carriesDungeonTool(state,rule.goggles) : null,
    tide:tideView(state, dungeon),
    companions, bagNeed:1 + companions,
    debt, entered:run?.entered || 0,
    cleared:endReached(state, dungeon.id),
    rooms:roomMap(state, dungeon, run),
    minutes:dungeon.moveMinutes,
  };
}

const ACT_KIND = Object.freeze({look:'clue','dry-records':'rest','hang-cedar':'rest','rest-on-felt':'rest','close-lead-coat':'rest','wind-clockwork':'rest', 'listen-birds':'clue', 'waterfall-retreat':'move', 'fill-flask':'rest', 'wait-shade':'rest', 'call-notary':'clue', 'look-obscured':'clue', 'rig-line':'rest', 'breathe-on-ledge':'rest', borrow:'rest', refill:'rest', gather:'gather', 'take-pouch':'gather', 'claim-keeper':'gather', cool:'rest', 'wind-rope':'rest', 'wait-dark':'rest', 'light-lantern':'clue', leave:'move', 'leave-repay':'move', 'time-return':'move'});

// 던전 안 화면: 포스터 · 규칙 띠 · 방 단면 · 행동 띠 · 방 지도가 함께 쓰는 모델.
export function outerDungeonView(state) {
  const inside = insideOuterDungeon(state);
  if (!inside) return null;
  const {dungeon,run,room} = inside;
  const rule = dungeon.rule;
  const looked = lookedRooms(state, dungeon.id);
  const owed = owedBags(dungeon, run);
  const borrowedNow = sum(run.borrowed);
  const cleared = endReached(state,dungeon.id);
  const roundDelta = run.combat ? dungeonRoundChange(state,dungeon,run,room) : 0;
  const period=rule.roundsPerBreath ?? 3;
  const obscured=steamObscuresRoom(run,room);
  const lookedHere = looked.has(room.index);
  const decision=outerDungeonDecision(state,dungeon);
  const clock=rule.id==='waterclock' || rule.window ? dungeonTimeWindow(state,dungeon) : null;
  const end = room.kind === 'end' ? {
    image:dungeon.end.image, imageAlt:dungeon.end.imageAlt, scene:dungeon.end.scene,
    chronicle:cleared ? [dungeon.end.chronicle,decision?.chronicle].filter(Boolean).join(' ') : '',
    choiceRequired:Boolean(dungeon.end.choices && !decision),
    choiceHint:dungeon.end.choiceHint,
    cargo:decision?.cargo && !outerDungeonKeepsakeGiven(state,dungeon.id) ? decision.cargo.name : '',
    loot:[{item:dungeon.boss.loot,icon:'diamond'}, ...dungeon.rooms.flatMap(row=>[
      ...(row.loot ? [{item:row.loot.item,icon:'pouch'}] : []),
      ...(rule.id!=='breath' && row.gather ? [{item:row.gather,icon:'diamond'}] : []),
    ])]
      .filter(({item}) => state.items[item.id] > 0)
      .map(({item,icon}) => ({name:item.name, quantity:state.items[item.id], icon})),
    keepsake:{name:dungeon.end.keepsake.name, received:outerDungeonKeepsakeGiven(state,dungeon.id)},
    deeds:[bossSettled(state,dungeon.id) && dungeon.deeds.boss, cleared && dungeon.deeds.end].filter(Boolean),
  } : null;
  const rows=!run.combat || dungeonTimeWindow(state,dungeon)?.closed ? outerDungeonActions(state)
    : rule.id==='light' ? [lightLantern(dungeon,outerCombatSite(state))] : [];
  const actions = rows.map(row => ({
    id:row.id, verb:row.outerDungeon.verb, label:row.label, minutes:row.scheduleWaitMinutes,
    kind:row.move ? 'move' : row.outerDungeon.verb.startsWith('fight-') ? 'combat' : ACT_KIND[row.outerDungeon.verb] || 'clue',
    ...(row.blocked ? {blocked:row.blocked} : {}),
    ...(row.move ? {move:row.move, target:dungeon.rooms[row.move.to].name} : {}),
    ...(row.bag ? {bag:row.bag} : {}),
    ...(row.ruleCost ? {ruleCost:row.ruleCost} : {}),
    ...(row.leave ? {leave:row.leave} : {}),
  }));
  return {
    id:dungeon.id, code:dungeon.code, name:dungeon.name, fullName:dungeon.fullName, tone:dungeon.tone, base:run.base,
    room:{index:room.index, name:room.name, short:room.short, water:room.water, waterLabel:terrainOf(room), kind:room.kind,
      arrive:room.arrive,looked:lookedHere,look:lookedHere && !obscured ? room.look : '',
      ...(room.bags ? {bags:room.bags, bagsLeft:bagsLeft(run, room)} : {}),
      ...(gatherAt(room,run) && !obscured ? {gather:{name:room.gather.name, spot:room.gather.spot, done:run.gathered[room.index] === today(state)}} : {}),
      ...(room.kind === 'boss' ? {boss:{name:dungeon.boss.name, clue:dungeon.boss.clue, settled:bossSettled(state, dungeon.id)}} : {})},
    step:room.index, steps:dungeon.rooms.length - 1,
    rule:{id:rule.id,icon:rule.icon || 'bubble',name:rule.name,meterName:rule.meterName,now:rule.id==='keys' ? 1+Number(notaryPresent(run)) : run.rule,max:run.max,
      valueLabel:rule.labels?.[run.rule] ?? (clock ? (clock.closed ? '통행 종료' : durationText(clock.minutesLeft)+' 남음')
        : ['shade','canal'].includes(rule.id) ? dungeonEntryStatus(state,dungeon).label : rule.id==='ice' ? iceProgress(state,dungeon,room) : ''),
      low:clock ? clock.minutesLeft<=30 : dungeonRuleFailed(rule,run.rule+(rule.limit===rule.max ? 1 : -1))},
    roundChange:roundDelta ? {rounds:period-run.combat.rules.round%period,label:ruleChangeLabel(rule,roundDelta),
      withdraws:dungeonRuleFailed(rule,run.rule+roundDelta)} : null,
    status:['shade','canal'].includes(rule.id) ? '' : dungeonEntryStatus(state,dungeon)?.label,
    notary:rule.id==='keys' ? notaryPresent(run) : null,
    cedar:rule.cedar ? carriesDungeonTool(state,rule.cedar) : null,
    archiveWet:run.archiveWet===true,
    coat:rule.coat ? carriesDungeonTool(state,rule.coat) : null,
    spore:room.sporePath ? {thread:Boolean(run.anchors?.[room.index]),erased:sporePathErased(state,run,room)} : null,
    clockwork:room.clockwork ? Boolean(run.anchors?.[room.index]) : null,
    birdWarning:heardBirdWarning(state,dungeon,room)?.label,
    steam:rule.id==='steam' ? {obscured,lined:Boolean(run.anchors?.[room.index])} : null,
    mask:rule.mask ? carriesDungeonTool(state,rule.mask) : null,
    goggles:rule.goggles ? carriesDungeonTool(state,rule.goggles) : null,
    leafGuide:rule.id==='lost' && lookedHere ? leafSideLabel(leafSide(state,room.index)) : '',
    anchored:rule.id==='knot' && room.index>0 ? Boolean(run.anchors?.[room.index]) : null,
    borrowed:{count:borrowedNow,minutes:borrowedNow*(rule.bagFillMinutes || 0)},
    owed:{total:owed.total,rooms:owed.rooms.map(row=>({name:row.room.name,count:row.count})),creditGain:rule.creditGain},
    tide:tideView(state, dungeon),
    rooms:roomMap(state, dungeon, run),
    actions,
    lookedCount:looked.size, gatherToday:Object.values(run.gathered).filter(day => day === today(state)).length,
    entered:run.entered, cleared, end,
  };
}

// 저장 기록을 읽을 때 쓰는 목록.
export const outerDungeonList = () => OUTER_DUNGEONS;
export const outerDungeonOf = id => outerDungeonById.get(id) || null;
