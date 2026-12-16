// 바깥 마을 던전. 마을 설정 속의 유적 · 굴 · 숲길에 들어가 방을 지나고, 살피고, 거두고, 올라온다.
// 기획: OUTER-DUNGEONS-PLAN.md 2절(뼈대). 방은 숨은 구역처럼 실제로 걸어 들어가는 자리이고,
// 던전마다 고유 규칙 게이지 하나(숨비곶은 「숨」)가 있다. 게이지가 바닥나도 죽지 않고 어귀로 밀려난다.
// 행동은 마을 구역 행동과 같은 모양으로 만들어 city-exploration.js의 행동 처리에 그대로 태운다.
// 한 번뿐인 일(처음 살핀 방 · 주인 · 끝자리)은 일지 영수증에서 다시 계산한다(outer-dungeon-state.js).
import {placeById} from './data.js';
import {combatEngaged} from './combat-rules.js';
import {getCharacterLevel} from './character-progression.js';
import {travellingParty} from './party.js';
import {adventureDay,worldTime,WORLD_MINUTES} from './world-clock.js';
import {emptyRoundRecord} from './combat-round.js';
import {combatSupplyActions} from './combat-supplies.js';
import {combatVictoryBonus,outerDungeonRoundActions,outerOpponent,outerOpponentHp} from './expedition-combat.js';
import {floorClearCoins,floorClearXp} from './expedition.js';
import {formatMoney} from './currency.js';
import {playResource} from './play-resources.js';
import {SKILL_ROLE_VERSION} from './skill-roles.js';
import {OUTER_DUNGEONS,ROOM_WATER_LABEL,outerDungeonByGate,outerDungeonById} from './outer-dungeon-data.js';
import {
  OUTER_DUNGEON_LOOK_XP,bagRooms,bossSettled,dungeonRecord,endReached,foeReceipt,initialDungeonRecord,insideOuterDungeon,lookedRooms,
  outerCombatSite,outerDungeonBossClear,outerDungeonBossReward,outerDungeonItemFound,outerDungeonKeepsakeGiven,reachedRooms,
} from './outer-dungeon-state.js';

export {insideOuterDungeon} from './outer-dungeon-state.js';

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

// 썰물 시각표. 썰물 동안에는 공기 고인 방으로 옮길 때 숨이 들지 않는다.
export function outerDungeonTide(state, dungeon) {
  if (!dungeon.tide || !state?.clock) return null;
  const {hour,minute} = worldTime(state);
  const now = hour * 60 + minute;
  const day = 24 * 60;
  let nextEbb = Infinity;
  for (const [start,end] of dungeon.tide.ebb) {
    for (const shift of [0,-day]) {
      const from = start + shift, to = end + shift;
      if (now >= from && now < to) return {ebb:true, minutesLeft:to - now, span:end - start};
    }
    nextEbb = Math.min(nextEbb, ((start - now) % day + day) % day || day);
  }
  return {ebb:false, minutesLeft:nextEbb, span:0};
}

export const durationText = minutes => {
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  return (hours ? hours+'시간' : '')+(hours && rest ? ' ' : '')+(rest || !hours ? rest+'분' : '');
};

// 마을에서 한 일로 받는 이점.
function perksOf(state, dungeon, seen = seenEvents(state)) {
  return dungeon.perks.map(perk => ({...perk, done:seen.has(perk.event)}));
}

function entryBlock(state, dungeon, seen = seenEvents(state)) {
  if (combatEngaged(state)) return '교전 중에는 내려갈 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  if (!seen.has(dungeon.needs.event)) return dungeon.needs.reason;
  return '';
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
    if (link.to === index && !back.some(row => row.target === link.from)) back.push({from:link.from, to:link.to, perk:link.perk, forward:false, target:link.from});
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

function costLabel(dungeon, room, cost, minutes) {
  const rule = dungeon.rule;
  return [ROOM_WATER_LABEL[room.water], cost ? rule.name+' −'+cost : rule.name+' 그대로', minutes+'분'].join(' · ');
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

function enterAction(state, dungeon) {
  const seen = seenEvents(state);
  const blocked = entryBlock(state, dungeon, seen);
  const base = outerDungeonBaseFloor(state);
  const rule = dungeon.rule;
  const first = dungeon.rooms[0];
  return entry(dungeon,'enter',{
    minutes:dungeon.moveMinutes,
    label:ro(dungeon.name)+' 내려간다 ('+dungeon.moveMinutes+'분)',
    aliases:[ro(dungeon.name)+' 내려간다', dungeon.name+'에 들어간다', ro(dungeon.name)+' 들어간다', '유적으로 내려간다'],
    invitation:dungeon.gateName+' 아래로 '+iga(dungeon.name)+' 이어진다.',
    prose:dungeon.enterText,
    receipt:dungeon.fullName+'에 내려섰다. '+first.name+' · 지금 깊이 '+base+'층 상당.',
    receiptMeta:{odRoom:{d:dungeon.id, room:0, act:'enter', base}},
    ...(blocked ? {blocked} : {}),
    apply:s => {
      const book = s.field.outerDungeons ||= {version:1};
      const run = book[dungeon.id] ||= initialDungeonRecord();
      // 다른 길로 떠밀려 나갔던 지난 입장의 주머니는 갚지 않은 것으로 넘긴다.
      if (run.inside) settleLeave(dungeon, run, false);
      const bonus = run.credit;
      run.inside = true;
      run.room = 0;
      run.base = base;
      run.max = rule.max + bonus;
      run.rule = run.max;
      run.credit = 0;
      run.borrowed = {};
      run.entered++;
      return bonus ? {receipt:'지난번에 주머니를 다 채워 걸었다 · '+rule.name+' +'+bonus} : null;
    },
  });
}

// 숨이 바닥나면 어귀로 떠오른다. 지닌 것 · 살핀 방 · 빌린 주머니 기록은 그대로다.
function surface(dungeon, run, from) {
  run.room = 0;
  return {prose:dungeon.rule.surfaceText, minutes:dungeon.rule.surfaceMinutes,
    receipt:iga(dungeon.rule.name)+' 다해 어귀로 떠올랐다 ('+dungeon.rule.surfaceMinutes+'분)',
    receiptMeta:{odRoom:{d:dungeon.id, room:0, act:'surface', from}}};
}

function encounterHere(state, dungeon, run) {
  const boss = run.room === dungeon.boss.room;
  const enemy = boss ? dungeon.boss : dungeon.foes.find(foe => foe.room === run.room);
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
    prose:'돌문이 비켜난 자리에서 푸른 돌 한 조각을 건져 가방에 넣었다.',
    receipt:'공략 보수 · 원정 +'+xp+' XP · '+formatMoney(coins)+' · '+item.name+' ×1',
    receiptMeta:{odReward:{d:dungeon.id, base, xp, coins, item:item.id}},
  };
}

function settleEncounter(state, dungeon, encounter, how, base) {
  const receiptMeta = encounterReceipt(dungeon, encounter, how);
  if (encounter.boss) {
    const opened = '우물방 문턱으로 가는 길이 열렸다';
    if (state.legacyOuterDungeonReward) return {receiptMeta, receipt:opened};
    const reward = giveBossReward(state,dungeon,base,how);
    return {...reward, receipt:opened+' · '+reward.receipt, receiptMeta:{...receiptMeta,...reward.receiptMeta}};
  }
  // 탑 샛길 일반종과 같은 원정 XP. 날짜가 바뀌면 새 조우를 정산한다.
  state.career.bonusXp = Math.min(Number.MAX_SAFE_INTEGER, state.career.bonusXp + 60);
  return {receiptMeta, receipt:'원정 +60 XP'};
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

  const cost = boss ? enemy.answerCost - Number(seen.has(enemy.answerPerk)) : 0;
  const answerMinutes = enemy.answerMinutes ?? WORLD_MINUTES.action;
  const answer = entry(dungeon,'answer-'+enemy.id,{
    validate:true,
    minutes:answerMinutes,
    breathCost:cost,
    label:enemy.answer+(cost ? ' (숨 −'+cost+' · '+answerMinutes+'분)' : ' ('+answerMinutes+'분)'),
    aliases:[enemy.answer, ...(boss ? ['숨비소리를 낸다'] : [])],
    prose:enemy.resolution ?? enemy.answer+'. 길을 막던 '+iga(enemy.name)+' 자리를 비켰다.',
    receipt:enemy.name+' 대응'+(cost ? ' · 숨 −'+cost : ''),
    blocked:cost > run.rule ? '숨이 '+cost+'칸 필요해. 숨방에서 주머니를 빌리거나 전투를 골라 줘.' : '',
    apply:(s,r) => {
      r.rule -= cost;
      const result = settleEncounter(s, dungeon, encounter, 'answer', r.base);
      if (r.rule > dungeon.rule.empty) return result;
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
    prose:enemy.name+' 쪽으로 다가가 무기를 들었다.',
    blocked:playResource(state,'hp').current <= 0 ? '체력이 바닥났어. 물 위로 올라가 회복해 줘.' : '',
    apply:(s,r) => {
      r.combat = {site,...(boss ? {} : {day}),hp,rules:{...emptyRoundRecord(s),engaged:true,
        skillRoles:SKILL_ROLE_VERSION,balanceVersion:2}};
    },
  });
  return [answer, start];
}

function battleActions(state, active) {
  const {dungeon,run,enemy,boss,combat} = active;
  const encounter = {enemy,boss,site:combat.site,day:combat.day};
  const {rule} = dungeon;
  const spend = (combat.rules.round + 1) % rule.roundsPerBreath === 0;
  const noKill = spend && run.rule <= 1;
  const maxHp = outerOpponent(enemy,run.base,boss).maxHp;

  return [...outerDungeonRoundActions(state,combat.site,{noKill}), ...combatSupplyActions(state)].map(action => {
    const {combatRound:round,combatTactic:tactic} = action;
    const retreat = tactic?.kind === 'retreat';
    return entry(dungeon,retreat ? 'retreat' : 'round',{
      ...action,
      validate:true,
      minutes:retreat ? rule.surfaceMinutes : WORLD_MINUTES.combat,
      afterFight:(s,r) => {
        if (round && spend) r.rule--;
        if (retreat || r.rule <= rule.empty) {
          delete r.combat;
          const hp = retreat ? tactic.recoveredHp : round.enemyHp.after;
          const receiptMeta = encounterReceipt(dungeon, encounter, 'retreat', {hp,maxHp});
          if (retreat) {
            r.room = 0;
            return {receiptMeta};
          }
          const rising = surface(dungeon, r, enemy.room);
          return {...rising, receipt:'숨 −1 · 전투 철수 · '+rising.receipt,
            receiptMeta:{...receiptMeta, ...rising.receiptMeta}};
        }
        if (round.victory) {
          delete r.combat;
          const result = settleEncounter(s, dungeon, encounter, 'defeat', r.base);
          return spend ? {...result, receipt:'숨 −1 · '+result.receipt} : result;
        }
        r.combat.hp = round.enemyHp.after;
        return spend ? {receipt:'숨 −1'} : null;
      },
    });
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

function recordEnd(state,dungeon) {
  if (endReached(state,dungeon.id)) return null;
  const due = bossRewardDue(state,dungeon);
  const reward = due && giveBossReward(state,dungeon,due.base,due.how);
  return {
    prose:reward?.prose,
    receipt:[reward?.receipt,dungeon.end.chronicle].filter(Boolean).join(' · '),
    receiptMeta:{...reward?.receiptMeta,odEnd:{d:dungeon.id, room:dungeon.end.room}},
  };
}

function moveActions(state, dungeon, run, seen, tide, encounter) {
  const rule = dungeon.rule;
  const here = dungeon.rooms[run.room];
  const settled = bossSettled(state, dungeon.id);
  return linksFrom(dungeon, here.index).map(link => {
    const room = dungeon.rooms[link.target];
    const {cost,note} = moveCost(dungeon, link, tide, seen);
    const minutes = dungeon.moveMinutes;
    const blocked = link.forward && link.needsBoss && !settled ? dungeon.boss.blockText
      : link.forward && encounter?.enemy.link && link.key === encounter.enemy.link ? encounter.enemy.name+' 때문에 아래 계단이 막혀 있다.'
      : cost > run.rule ? iga(rule.name)+' 모자라. '+(here.index === 0 ? '어귀에서 숨을 고르고 내려가 줘.' : '공기주머니를 빌리거나 어귀 쪽으로 돌아가 줘.')
      : '';
    const empties = cost > 0 && cost === run.rule && room.index !== 0;
    const way = link.label ? link.label+' ' : '';
    return entry(dungeon,'go-'+room.index+(link.key ? '-'+link.key : ''),{
      validate:room.kind === 'end',
      minutes,
      label:(link.forward ? way+ro(room.name)+' 내려간다' : room.index === 0 ? '어귀 '+ro(room.name)+' 돌아간다' : ro(room.name)+' 돌아간다')+' ('+costLabel(dungeon, room, cost, minutes)+')',
      aliases:[ro(room.name)+' 간다', ro(room.name)+' 내려간다', ro(room.name)+' 돌아간다', ...(link.label ? [link.label+' 간다'] : [])],
      prose:room.arrive,
      receipt:here.name+'에서 '+ro(room.name)+' 옮겼다. '+(cost ? rule.name+' −'+cost : rule.name+' 그대로')+(note ? ' ('+note+')' : '')+'.',
      receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'move', from:here.index}},
      move:{to:room.index, forward:link.forward, cost, minutes, water:room.water, key:link.key || '', note:note || link.note || '', empties},
      ...(blocked ? {blocked} : {}),
      apply:(s,r) => {
        r.rule -= cost;
        r.room = room.index;
        if (room.kind === 'end') return recordEnd(s,dungeon);
        return r.rule <= rule.empty && room.index !== 0 ? surface(dungeon, r, room.index) : null;
      },
    });
  });
}

function dungeonRewardActions(state,dungeon,room,looked) {
  if (room.loot && looked.has(room.index) && !outerDungeonItemFound(state,dungeon.id,room.loot.item.id)) {
    const {item,text} = room.loot;
    return [entry(dungeon,'take-pouch',{
      validate:true, minutes:WORLD_MINUTES.action, label:eul(item.name)+' 챙긴다',
      prose:text, receipt:item.name+' ×1 획득',
      receiptMeta:{odRoom:{d:dungeon.id,room:room.index,act:'loot',item:item.id}},
      apply:s => { takeDungeonItem(s,item); },
    })];
  }
  if (room.kind === 'end' && !endReached(state,dungeon.id) && bossSettled(state,dungeon.id)) {
    return [entry(dungeon,'record-end',{
      validate:true, minutes:WORLD_MINUTES.action, label:'우물방 문턱을 연대기에 남긴다',
      prose:room.look, receipt:'끝자리 기록', apply:s => recordEnd(s,dungeon),
    })];
  }
  const due = room.kind === 'boss' && bossRewardDue(state,dungeon);
  return due ? [entry(dungeon,'claim-keeper',{
    validate:true, minutes:WORLD_MINUTES.action, label:'소라지기 공략 보수를 챙긴다',
    prose:room.look, receipt:'지난 공략의 보수를 챙겼다', apply:s => giveBossReward(s,dungeon,due.base,due.how),
  })] : [];
}

function lookAction(state, dungeon, run, looked) {
  const room = dungeon.rooms[run.room];
  if (looked.has(room.index)) return [];
  return [entry(dungeon,'look',{
    minutes:dungeon.lookMinutes,
    resultEvent:actionId(dungeon,'look-'+room.index),
    label:eul(room.name)+' 살핀다 ('+dungeon.lookMinutes+'분)',
    aliases:['방을 살핀다','주변을 살핀다',eul(room.name)+' 살핀다'],
    prose:room.look,
    receipt:dungeon.name+' · '+eul(room.name)+' 처음 살폈다 · 원정 +'+OUTER_DUNGEON_LOOK_XP+' XP'+(room.gather ? ' · '+room.gather.spot+'에서 '+eul(room.gather.name)+' 거둘 수 있다' : ''),
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'look'}},
  })];
}

function gatherAction(state, dungeon, run, looked) {
  const room = dungeon.rooms[run.room];
  if (!room.gather || !looked.has(room.index)) return [];
  const done = run.gathered[room.index] === today(state);
  const blocked = done ? '오늘은 이미 거뒀어. 하루가 지나면 다시 찬다.'
    : !Number.isSafeInteger((state.items[room.gather.id] || 0) + 1) ? '가방 보유 수량이 한도에 도달했어.' : '';
  return [entry(dungeon,'gather',{
    minutes:dungeon.gatherMinutes,
    resultEvent:actionId(dungeon,'gather-'+room.index+'-d'+today(state)),
    label:room.gather.spot+'에서 '+eul(room.gather.name)+' 거둔다 ('+dungeon.gatherMinutes+'분)',
    aliases:[eul(room.gather.name)+' 거둔다', eul(room.gather.name)+' 채집한다', '채집한다'],
    prose:room.gather.text,
    receipt:room.name+'에서 '+room.gather.name+' 1개를 거뒀다. 하루 한 번.',
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'gather'}},
    rewards:[{id:room.gather.id, name:room.gather.name}],
    ...(blocked ? {blocked} : {}),
    apply:(s,r) => { r.gathered[room.index] = today(s); },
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
  if (run.room !== 0 || run.rule >= run.max) return [];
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

function finishDungeonVisit(state,dungeon,run,repay) {
  const finished = run.room === dungeon.end.room || reachedRooms(state,dungeon.id).has(dungeon.end.room);
  const end = finished && bossSettled(state,dungeon.id) ? recordEnd(state,dungeon) : null;
  const memento = (end || endReached(state,dungeon.id)) && !outerDungeonKeepsakeGiven(state,dungeon.id);
  settleLeave(dungeon,run,repay);
  if (!memento) return end;
  const item = dungeon.end.keepsake;
  takeDungeonItem(state,item);
  return {
    prose:[end?.prose,dungeon.end.keepsakeText].filter(Boolean).join('\n\n'),
    receipt:[end?.receipt,item.name+' ×1 획득'].filter(Boolean).join(' · '),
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
    label:(owed.total ? '그냥 올라간다' : '물 위로 올라간다')+' ('+climb+'분)',
    aliases:['물 위로 올라간다','올라간다','유적에서 나간다','그냥 올라간다'],
    prose:dungeon.leaveText,
    receipt:dungeon.fullName+'에서 올라왔다.'+(owed.total ? ' 빌린 주머니 '+owed.total+'개를 채우지 않았다. 다음에는 그 방 주머니가 비어 있다.' : ''),
    receiptMeta:{odRoom:{d:dungeon.id, room:room.index, act:'leave', repaid:false, owed:owed.total}},
    leave:{repay:false, owed:owed.total, minutes:climb},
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

// 지금 고를 수 있는 던전 행동. 입구 구역에서는 내려가는 행동 하나, 안에서는 그 방의 행동만 준다.
export function outerDungeonActions(state) {
  const inside = insideOuterDungeon(state);
  if (!inside) {
    const dungeon = outerDungeonAtGate(state);
    return dungeon ? [enterAction(state, dungeon)] : [];
  }
  const active = outerCombatSite(state);
  if (active) return battleActions(state, active);
  const {dungeon,run} = inside;
  const encounter = encounterHere(state, dungeon, run);
  const seen = seenEvents(state);
  const tide = outerDungeonTide(state, dungeon);
  const looked = lookedRooms(state, dungeon.id);
  return [
    ...lookAction(state, dungeon, run, looked),
    ...bagActions(state, dungeon, run),
    ...refillAction(state, dungeon, run),
    ...gatherAction(state, dungeon, run, looked),
    ...dungeonRewardActions(state, dungeon, inside.room, looked),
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
  const rule = dungeon.rule.name+' '+run.rule+'/'+run.max+(tide ? ' · '+(tide.ebb ? '썰물' : '밀물') : '');
  const looked = lookedRooms(state, dungeon.id).has(room.index);
  return {zone:(town.region || town.name)+' · '+dungeon.name, situation:dungeon.name+' · '+room.name+' ('+ROOM_WATER_LABEL[room.water]+')',
    beat:looked ? room.arrive+' '+room.look : room.arrive, boss:null,
    outerDungeon:{name:dungeon.fullName, room:room.name, water:ROOM_WATER_LABEL[room.water], rule,
      law:iga(dungeon.rule.name)+' 0이 되면 어귀로 떠오른다. 끝자리 너머로는 들어가지 않는다.'}};
}

// ------------------------------------------------------------------ 화면 모델

function roomMap(state, dungeon, run) {
  const reached = reachedRooms(state, dungeon.id);
  const looked = lookedRooms(state, dungeon.id);
  const settled = bossSettled(state, dungeon.id);
  const forks = new Set(dungeon.links.filter((link,i,all) => all.some((other,j) => j !== i && other.from === link.from)).map(link => link.from));
  return dungeon.rooms.map(room => ({
    index:room.index, name:room.name, short:room.short, water:room.water, kind:room.kind,
    here:Boolean(run?.inside) && run.room === room.index,
    reached:reached.has(room.index), looked:looked.has(room.index),
    fork:forks.has(room.index),
    ...(room.bags ? {bags:room.bags, bagsLeft:run ? bagsLeft(run, room) : room.bags} : {}),
    ...(room.gather ? {gather:room.gather.name, gathered:Boolean(run) && run.gathered[room.index] === today(state)} : {}),
    ...(room.kind === 'boss' ? {boss:dungeon.boss.name, bossSettled:settled} : {}),
  }));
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
    actionId:outerDungeonEnterId(dungeon), blocked,
    base, level, roomCount:dungeon.rooms.length - 1, foeCount:dungeon.foes.length, bossName:dungeon.boss.name,
    foes:dungeon.foes.map(foe => foe.name),
    need:{label:dungeon.needs.label, done:seen.has(dungeon.needs.event), reason:dungeon.needs.reason},
    perks:perksOf(state, dungeon, seen),
    rule:{name:rule.name, max:rule.max, start:rule.max + (run?.credit || 0), bonus:run?.credit || 0, lines:rule.lines.map(([tone,text]) => ({tone,text}))},
    tide:tideView(state, dungeon),
    companions, bagNeed:1 + companions,
    debt, entered:run?.entered || 0,
    cleared:endReached(state, dungeon.id),
    rooms:roomMap(state, dungeon, run),
    minutes:dungeon.moveMinutes,
  };
}

const ACT_KIND = Object.freeze({look:'clue', borrow:'rest', refill:'rest', gather:'gather', 'take-pouch':'gather', 'claim-keeper':'gather', leave:'move', 'leave-repay':'move'});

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
  const end = room.kind === 'end' ? {
    image:dungeon.end.image, imageAlt:dungeon.end.imageAlt, scene:dungeon.end.scene,
    chronicle:cleared ? dungeon.end.chronicle : '',
    loot:[{item:dungeon.boss.loot,icon:'diamond'}, ...dungeon.rooms.filter(row => row.loot).map(row => ({item:row.loot.item,icon:'pouch'}))]
      .filter(({item}) => state.items[item.id] > 0)
      .map(({item,icon}) => ({name:item.name, quantity:state.items[item.id], icon})),
    keepsake:{name:dungeon.end.keepsake.name, received:outerDungeonKeepsakeGiven(state,dungeon.id)},
    deeds:[bossSettled(state,dungeon.id) && dungeon.deeds.boss, cleared && dungeon.deeds.end].filter(Boolean),
  } : null;
  const actions = (run.combat ? [] : outerDungeonActions(state)).map(row => ({
    id:row.id, verb:row.outerDungeon.verb, label:row.label, minutes:row.scheduleWaitMinutes,
    kind:row.move ? 'move' : row.outerDungeon.verb.startsWith('fight-') ? 'combat' : ACT_KIND[row.outerDungeon.verb] || 'clue',
    ...(row.blocked ? {blocked:row.blocked} : {}),
    ...(row.move ? {move:row.move, target:dungeon.rooms[row.move.to].name} : {}),
    ...(row.bag ? {bag:row.bag} : {}),
    ...(row.breathCost ? {breathCost:row.breathCost} : {}),
    ...(row.leave ? {leave:row.leave} : {}),
  }));
  return {
    id:dungeon.id, code:dungeon.code, name:dungeon.name, fullName:dungeon.fullName, tone:dungeon.tone, base:run.base,
    room:{index:room.index, name:room.name, short:room.short, water:room.water, waterLabel:ROOM_WATER_LABEL[room.water], kind:room.kind,
      arrive:room.arrive, looked:looked.has(room.index), look:looked.has(room.index) ? room.look : '',
      ...(room.bags ? {bags:room.bags, bagsLeft:bagsLeft(run, room)} : {}),
      ...(room.gather ? {gather:{name:room.gather.name, spot:room.gather.spot, done:run.gathered[room.index] === today(state)}} : {}),
      ...(room.kind === 'boss' ? {boss:{name:dungeon.boss.name, clue:dungeon.boss.clue, settled:bossSettled(state, dungeon.id)}} : {})},
    step:room.index, steps:dungeon.rooms.length - 1,
    rule:{id:rule.id, name:rule.name, now:run.rule, max:run.max, low:run.rule <= 1},
    roundsUntilBreath:run.combat ? rule.roundsPerBreath - run.combat.rules.round % rule.roundsPerBreath : null,
    borrowed:{count:borrowedNow, minutes:borrowedNow * rule.bagFillMinutes},
    owed:{total:owed.total, rooms:owed.rooms.map(row => ({name:row.room.name, count:row.count})), minutes:owed.total * rule.bagFillMinutes, creditGain:rule.creditGain},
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
