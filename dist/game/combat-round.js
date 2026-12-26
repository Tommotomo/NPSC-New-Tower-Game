// Party round combat (encounter version 5).
// One round = one scene turn. The climber chooses one action, every living
// companion acts (auto recommendation unless the player overrides it), and the
// enemy acts according to the intent revealed before the round. Everything is
// deterministic so a staged round can be rebuilt and compared exactly.
import {mealCombatEffects,spendMealOnRound} from './kitchen-meal.js';
import {travellingParty} from './party.js';
import {vowEffects} from './vow-data.js';
import {relicEffect} from './relic-data.js';
import {STAT_PERK_ROUND,STAT_PERKS,statPerks} from './stat-perks.js';
import {zoneModifier} from './zone-modifiers.js';
import {companionHealth,changeCompanionHp} from './party-health.js';
import {playResource,changePlayResource} from './play-resources.js';
import {effectiveStat} from './stat-growth.js';
import {npcGrowthBonus,npcGrowthPower,npcProgress} from './npc-progression.js';
import {companionEquipmentBonuses} from './gear-stats.js';
import {companionEquippedMap} from './equipment.js';
import {growthNote,scalePct} from './companion-growth.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {companionPerkProfile} from './affinity-perks.js';
import {characterAffinities} from './affinity.js';
import {enemyCombatTrait} from './combat-traits.js';
import {combatSiteKey,encounterRules} from './combat-rules.js';
import {canalMagicBlock} from './outer-dungeon-rules.js';
import {healAmountFor} from './skill-roles.js';
import {COMPANION_ROLES,COMBO_SKILLS,companionKit,innateTree,mutualPartners} from './companion-kits.js';
import {activeCombatTarget,combatOpponent,combatDamageProfile,environmentalCombatModifiers,partyCombatSupport} from './expedition-combat.js';
import {buildPetRoundPlan,petStrikeDamage} from './pet-combat.js';

export const ROUND_COMBAT_VERSION=5;
export const COMBO_GAUGE_COST=100;
export const COMBAT_TACTICS=Object.freeze({aggressive:'공세',balanced:'균형',defensive:'수비'});
const SLOT_LABEL={attack:'공격',defend:'방어',role:'역할기',ability:'이능기'};
const STAGE_LABEL={1:'즉발',2:'선제 의도',3:'준비',4:'공격',5:'일반 의도',6:'회복·종료'};
const unwillingRelations=new Set(['원수','적대 관계','경계하는 사이','서먹한 사이','헤어진 사이']);
const NAME_PLAYER='player';

const INTENTS=Object.freeze({
  attack:{label:'공격',mult:1},
  heavy:{label:'강공',mult:1.25,special:true},
  guard:{label:'외피 강화',defensive:true},
  charge:{label:'돌진',mult:1.1,preemptive:true,special:true},
  recover:{label:'숨 고르기',vulnerable:true},
  hover:{label:'상공 체류',defensive:true},
  dive:{label:'강하',mult:0.6,aoe:true,preemptive:true,special:true},
  hide:{label:'은신',defensive:true},
  ambush:{label:'기습',mult:1.25,preemptive:true,special:true},
  terrain:{label:'지형 강공',mult:1.25,special:true,terrain:true},
  sweep:{label:'휩쓸기',mult:0.5,aoe:true,special:true},
  regroup:{label:'전열 재정비',defensive:true,steadfast:true},
  stunned:{label:'기절'},
});
const INTENT_HINT={
  attack:'대상 1명에게 공격한다.',heavy:'대상 1명에게 강하게 친다. 방어·대신 맞기로 받아내면 다음 라운드 노출.',
  guard:'공격하지 않고 받는 피해 −50%. 노출시키면 무효.',charge:'아군보다 먼저 돌진한다. 받아내면 다음 라운드 기절. 둔화·속박으로 순서를 밀 수 있다.',
  recover:'공격하지 않고 숨을 고른다. 받는 피해 +25%.',hover:'공중에 떠 받는 피해 −50%. 노출·추락시키면 무효.',
  dive:'아군보다 먼저 파티 전원에게 내리꽂힌다. 둔화·속박으로 순서를 밀 수 있다.',hide:'몸을 숨겨 받는 피해 −50%. 노출시키면 무효.',
  ambush:'아군보다 먼저 대상 1명을 기습한다. 받아내면 다음 라운드 기절.',terrain:'지형을 이용해 강하게 친다. 지형 보정을 없애면 일반 공격.',
  sweep:'파티 전원에게 휘두른다.',stunned:'이번 라운드 행동하지 못한다.',
  regroup:'체력이 절반 아래로 떨어져 전열을 가다듬는다. 공격하지 않지만 받는 피해 −50% (노출로도 풀리지 않는다).',
};
const PATTERNS=Object.freeze({
  armor:['attack','guard','heavy'],
  charge:['charge','recover','attack'],
  airborne:['hover','dive','attack'],
  elusive:['hide','ambush','attack'],
  environment:['attack','terrain','sweep'],
});

const plain=value=>Boolean(value && typeof value==='object' && !Array.isArray(value));
const keyOf=member=>member.kind==='player' ? NAME_PLAYER : member.name;

export function roundIntentLabel(kind) {return INTENTS[kind]?.label || kind;}

export function emptyRoundRecord(state) {
  return {version:ROUND_COMBAT_VERSION,round:0,skillReady:{},commandReady:{},healed:[],
    participants:[...travellingParty(state)],engaged:false,
    statuses:{enemy:{},party:{},allies:{}},companionReady:{},companionUses:{},gauge:0,tactic:'balanced'};
}

// 곁방 준비실에서 고른 준비. 해당 층의 조우를 끝내기 전까지만 쓴다.
function roomPrep(state,floor) {
  const room=state.tower?.specialRooms?.find(row=>row.floor===floor);
  return room?.type==='prep' && !state.tower.clearedFloors?.includes(floor) ? room.prep || null : null;
}

function currentRecord(state,floor) {
  const record=encounterRules(state,floor);
  return record?.version===ROUND_COMBAT_VERSION ? record : emptyRoundRecord(state);
}

function participantsOf(state,record) {
  // 홀몸의 서약: 동행은 곁에 있어도 교전에는 끼어들지 않는다.
  if (vowEffects(state.career).soloCombat) return [];
  const roster=travellingParty(state);
  return (record.engaged ? record.participants : roster).filter(name=>roster.includes(name));
}

function active(map,tag,round) {
  const entry=map?.[tag];
  return Boolean(entry && (entry.until==null || entry.until>=round));
}

function cloneStatuses(statuses) {
  return {enemy:{...structuredClone(statuses?.enemy || {})},party:{...structuredClone(statuses?.party || {})},
    allies:{...structuredClone(statuses?.allies || {})}};
}

function speedOf(state,name) {
  if (name===NAME_PLAYER) return (effectiveStat(state,'DEX') ?? 10)+Math.floor((effectiveStat(state,'LUK') ?? 10)/2);
  const stats=state.career?.npcGrowth ? npcProgress(state,name)?.stats : npcGrowthProfile(name).stats;
  const equip=state.legacyCompanionGrowth===true ? null : companionEquipmentBonuses(state,name);
  return (stats?.DEX ?? 10)+(equip?.DEX || 0)+Math.floor(((stats?.LUK ?? 10)+(equip?.LUK || 0))/2);
}

function relationBlocks(state,name,affinities) {
  const relation=affinities.get(name);
  return (relation?.trust ?? relation?.score ?? 0)<0 || unwillingRelations.has(relation?.stage) || unwillingRelations.has(relation?.confirmed);
}

// ---------------------------------------------------------------- intents

export function roundIntent(state,{floor,site,round,enemyHp,maxHp,statuses,party}) {
  const foe=combatOpponent(state,site ?? floor);
  const trait=site ? {kind:foe?.trait} : enemyCombatTrait(floor);
  const zone=Boolean(foe?.isZoneBoss),phase=zone && enemyHp*2<=maxHp ? 2 : 1;
  const living=party.filter(member=>member.alive);
  const pick=offset=>living.length ? living[(round-1+offset)%living.length] : null;
  if (active(statuses.enemy,'stun',round)) return {kind:'stunned',label:INTENTS.stunned.label,hint:INTENT_HINT.stunned,phase,mult:0};
  // A zone boss spends its first second-phase round regrouping.
  if (phase===2 && !statuses.enemy?.regrouped) return {kind:'regroup',label:INTENTS.regroup.label,hint:INTENT_HINT.regroup,phase,mult:0,defensive:true,steadfast:true};
  let cycle;
  if (floor<=10) cycle=zone && phase===2 ? ['heavy','attack'] : ['attack'];
  else {
    const full=PATTERNS[trait?.kind] || PATTERNS.environment;
    cycle=zone ? full : full.slice(0,2);
  }
  const kind=cycle[(round-1)%cycle.length],spec=INTENTS[kind];
  const attacks=spec.mult>0;
  const target=attacks && !spec.aoe ? pick(0) : null;
  const secondary=zone && phase===2 && floor>10 && living.length ? {kind:'attack',label:'추격',mult:0.6,target:pick(1)} : null;
  return {kind,label:spec.label,hint:INTENT_HINT[kind],phase,mult:spec.mult||0,
    ...(spec.preemptive?{preemptive:true}:{}),...(spec.aoe?{aoe:true}:{}),...(spec.special?{special:true}:{}),
    ...(spec.defensive?{defensive:true}:{}),...(spec.vulnerable?{vulnerable:true}:{}),...(spec.terrain?{terrain:true}:{}),
    ...(target?{target:{kind:target.kind,name:target.name}}:{}),...(secondary?.target?{secondary:{...secondary,target:{kind:secondary.target.kind,name:secondary.target.name}}}:{})};
}

// ---------------------------------------------------------------- context

function partyMembers(state,record) {
  const pool=playResource(state,'hp');
  const rows=[{kind:'player',name:state.player.name,key:NAME_PLAYER,current:pool.current,maximum:pool.maximum,alive:pool.current>0,speed:speedOf(state,NAME_PLAYER)}];
  for (const name of participantsOf(state,record)) {
    const hp=companionHealth(state,name);
    if (!hp) continue;
    rows.push({kind:'companion',name,key:name,current:hp.current,maximum:hp.maximum,alive:hp.current>0,speed:speedOf(state,name)});
  }
  return rows;
}

function companionBase(state) {
  const best=Math.max(1,...combatDamageProfile(state).map(row=>row.baseDamage));
  const support=partyCombatSupport(state);
  const assist=new Map(support.members.map(row=>[row.name,row.active ? row.assist : 0]));
  return {best,assist};
}

// 동료 피해는 등반자 최고 피해 × 역할 계수에, 동료 자신의 공격 능력치 성장·장비(+2%/점 + 장비 직접 피해)를 반영한다.
function companionDamage(state,name,base) {
  const kit=companionKit(name,null),coefficient=COMPANION_ROLES[kit.role]?.coefficient ?? 0.14;
  const power=npcGrowthPower(state,name);
  const own=Math.max(1,Math.floor(scalePct(base.best*coefficient,power.damagePct))+(power.flatDamage || 0)+(base.assist.get(name) || 0));
  // 지휘의 서약: 동료 피해가 늘어난다.
  // 아티팩트 「옮겨 붙는 불씨」도 같은 자리에 더한다.
  const worn=relicEffect(state);
  const vowPct=vowEffects(state.career).companionPct+(worn?.type==='kindle' ? worn.value : 0);
  return vowPct ? Math.max(1,Math.round(own*(1+vowPct/100))) : own;
}

// 회복은 치유하는 동료의 WIS 성장·장비(+2%/점 + 장비 고정 회복)를 반영한다.
function healAmount(member,effect,grower,state) {
  if (!(member?.maximum>0)) return 0;
  const power=npcGrowthPower(state,grower);
  const amount=Math.max(1,Math.round(member.maximum*effect.pct/100)+(effect.step||0)*npcGrowthBonus(state,grower));
  const scaled=power.healPct===100 ? amount : Math.max(1,Math.round(amount*power.healPct/100));
  return scaled+(power.flatHeal || 0);
}

// ---------------------------------------------------------------- availability

function skillForSlot(kit,slot) {
  return slot==='role' ? kit.roleSkill : slot==='ability' ? kit.ability : slot==='attack' ? kit.attack : null;
}

function slotState(ctx,name,slot) {
  const {record,round}=ctx,skill=skillForSlot(ctx.kits.get(name),slot);
  if ((slot==='role' || slot==='ability') && !skill) return {blocked:'이 동료는 이 칸의 기술이 없습니다.'};
  if (ctx.magicBlock && (slot==='role' || slot==='ability')) return {blocked:ctx.magicBlock,skill};
  const pain=active(record.statuses?.allies?.[name],'pain',round);
  if (pain && (slot==='attack' || skill?.effect.type==='damage' || skill?.effect.type==='bomb' || skill?.effect.type==='dot'))
    return {blocked:'통증으로 이번 라운드에는 공격할 수 없습니다.',skill};
  if (skill && slot!=='attack') {
    const ready=record.companionReady?.[name+':'+slot] ?? 0;
    if (ready>round) return {blocked:(ready-round)+'라운드 뒤에 다시 쓸 수 있습니다.',remaining:ready-round,skill};
    const used=record.companionUses?.[name+':'+slot] ?? 0;
    if (skill.uses && used>=skill.uses) return {blocked:'이 조우에서 이미 '+skill.uses+'회 사용했습니다.',skill};
  }
  return {skill};
}

function effectNeedsTarget(skill) {return skill?.target==='ally' || skill?.target==='companion';}

function reducibleWait(ctx,name) {
  const ability=ctx.kits.get(name)?.ability;
  const key=name+':ability';
  if (!ability || (ctx.record.companionUses?.[key] ?? 0)>=(ability.uses ?? Infinity)) return 0;
  return Math.max(0,(ctx.record.companionReady?.[key] ?? 0)-ctx.round-1);
}

function defaultTarget(ctx,name,skill) {
  const effect=skill?.effect;
  if (!effect) return null;
  const living=ctx.party.filter(member=>member.alive);
  if (skill.target==='companion') {
    const cooling=living.filter(member=>member.kind==='companion' && member.name!==name)
      .map(member=>({member,remaining:effect.reduce ? reducibleWait(ctx,member.name) : Math.max(0,(ctx.record.companionReady?.[member.name+':ability'] ?? 0)-ctx.round)}))
      .sort((a,b)=>b.remaining-a.remaining);
    return cooling[0]?.member.name ?? null;
  }
  if (effect.type==='heal') {
    const hurt=living.filter(member=>member.maximum>0 && member.current<member.maximum && !(effect.costRatio && member.name===name))
      .sort((a,b)=>a.current/a.maximum-b.current/b.maximum);
    return hurt[0]?.name ?? (living.find(member=>member.name!==name || !effect.costRatio)?.name ?? null);
  }
  const intentTarget=ctx.intent.target?.name;
  if (effect.type==='protect') return intentTarget && intentTarget!==name ? intentTarget : living.find(member=>member.name!==name)?.name ?? null;
  return intentTarget ?? living.find(member=>member.name!==name)?.name ?? living[0]?.name ?? null;
}

function targetBlock(ctx,name,skill,target) {
  if (!effectNeedsTarget(skill)) return '';
  const member=ctx.party.find(row=>row.name===target);
  if (!member) return '대상을 골라 주세요.';
  if (!member.alive) return '행동 불능인 대상입니다.';
  const effect=skill.effect;
  if (skill.target==='companion' && member.kind!=='companion') return '동료를 대상으로 골라 주세요.';
  if (effect.type==='cooldown' && effect.reduce) {
    if (target===name) return '다른 동료를 골라 주세요.';
    if (!reducibleWait(ctx,target)) return '줄일 수 있는 이능기 대기가 없습니다.';
  }
  if (effect.type==='protect' && target===name) return '자신을 호위할 수 없습니다.';
  if (effect.type==='heal') {
    if (!(member.maximum>0)) return '최대 HP가 기록된 대상이 필요합니다.';
    if (effect.costRatio && target===name) return '자기 상처를 자신에게 옮길 수 없습니다.';
  }
  return '';
}

function costBlock(ctx,name,skill,target) {
  const effect=skill?.effect,self=ctx.party.find(row=>row.name===name);
  if (!effect || !self) return '';
  if (effect.selfCost) {
    const cost=Math.max(1,Math.ceil(self.maximum*effect.selfCost/100));
    if (self.current<=cost) return '대가로 치를 체력이 부족합니다.';
  }
  if (effect.costRatio) {
    const member=ctx.party.find(row=>row.name===target),amount=healAmount(member,effect,name,ctx.state);
    if (self.current<=Math.ceil(amount*effect.costRatio)) return '상처를 받아낼 체력이 부족합니다.';
  }
  return '';
}

// ---------------------------------------------------------------- auto plan

function protective(effect) {return ['protect','taunt','absorb','evade','shield'].includes(effect?.type) || effect?.type==='guard' && effect.who==='ally';}

function threatening(intent) {return Boolean(intent.mult>0 && (intent.special || intent.aoe));}

function useful(ctx,name,skill,planned) {
  const effect=skill.effect,intent=ctx.intent;
  switch (effect.type) {
    case 'damage': case 'bomb': case 'dot': case 'buff': case 'rally': case 'mark': return true;
    case 'gauge':
      // 모세의 1회 공명을 연계할 짝도, 막아 줄 공격도 없는 차례에 낭비하지 않는다.
      return !effect.comboSupport || planned.canCharge || Boolean(effect.ward && intent.mult>0 && !intent.preemptive && !planned.shield);
    case 'status':
      if (planned.statuses.has(effect.tag)) return false;
      if (active(ctx.statuses.enemy,effect.tag,ctx.round)) return false;
      if (effect.tag==='slow') return Boolean(intent.preemptive);
      if (effect.tag==='seal') return Boolean(intent.special);
      if (effect.tag==='bind' || effect.tag==='read') return intent.mult>0;
      return true;
    case 'terrain': return Boolean(intent.terrain || ctx.env.enemyPowerBonus>0) && !planned.terrain;
    case 'protect': case 'guard': case 'evade': case 'absorb': case 'taunt': return intent.mult>0 && !planned.covered;
    case 'shield': return intent.mult>0 && !planned.shield;
    case 'react': return intent.mult>0 && !planned.react;
    case 'heal': return ctx.party.some(member=>member.alive && member.maximum>0 && member.current<=member.maximum*0.85);
    case 'regen': {const self=ctx.party.find(row=>row.name===name);return Boolean(self && self.current<=self.maximum*0.7);}
    case 'cooldown': return ctx.party.some(member=>member.kind==='companion' && member.name!==name && (ctx.record.companionReady?.[member.name+':ability'] ?? 0)>ctx.round+0);
    default: return false;
  }
}

function recordPlanned(planned,skill) {
  const effect=skill?.effect;
  if (!effect) return;
  if (effect.type==='status') planned.statuses.add(effect.tag);
  if (effect.type==='terrain') planned.terrain=true;
  if (['protect','evade','absorb','taunt'].includes(effect.type) || effect.type==='guard' && effect.who==='ally') planned.covered=true;
  if (effect.type==='shield') planned.shield=true;
  if (effect.type==='react') planned.react=true;
}

function canUse(ctx,name,slot) {
  const status=slotState(ctx,name,slot);
  if (status.blocked) return null;
  const target=effectNeedsTarget(status.skill) ? defaultTarget(ctx,name,status.skill) : null;
  if (targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target)) return null;
  return {slot,skill:status.skill,...(target?{target}:{})};
}

function recommend(ctx,name,planned,tactic) {
  const kit=ctx.kits.get(name),intent=ctx.intent;
  const options=['role','ability'].map(slot=>canUse(ctx,name,slot)).filter(Boolean);
  const pick=choice=>{recordPlanned(planned,choice.skill);return {slot:choice.slot,...(choice.target?{target:choice.target}:{}),auto:true};};
  const attack=canUse(ctx,name,'attack');
  if (threatening(intent)) {
    const guard=options.find(row=>(protective(row.skill.effect) || row.skill.effect.type==='guard' && row.skill.effect.who==='self' && intent.target?.name===name) &&
      useful(ctx,name,row.skill,planned) && (row.skill.effect.type==='shield' || !intent.aoe || intent.aoe && row.skill.effect.type!=='protect'));
    if (guard) return pick(guard);
  }
  const heal=options.find(row=>row.skill.effect.type==='heal' && ctx.party.some(member=>member.alive && member.maximum>0 && member.current<=member.maximum*0.35));
  if (heal) return pick(heal);
  if (intent.preemptive) {
    const slow=options.find(row=>row.skill.effect.type==='status' && ['slow','bind'].includes(row.skill.effect.tag) && !planned.statuses.has('slow') && !planned.statuses.has('bind'));
    if (slow) return pick(slow);
  }
  const damageAbility=options.find(row=>row.slot==='ability' && ['damage','bomb','dot'].includes(row.skill.effect.type));
  if (kit.role==='dealer' && damageAbility && (active(ctx.statuses.enemy,'expose',ctx.round) || planned.statuses.has('expose'))) return pick(damageAbility);
  if (tactic==='defensive') {
    const guard=options.find(row=>protective(row.skill.effect) && useful(ctx,name,row.skill,planned));
    if (guard) return pick(guard);
    return {slot:'defend',auto:true};
  }
  if (tactic==='aggressive') {
    if (damageAbility) return pick(damageAbility);
    return attack ? {slot:'attack',auto:true} : {slot:'defend',auto:true};
  }
  const roleChoice=options.find(row=>row.slot==='role' && useful(ctx,name,row.skill,planned));
  if (roleChoice) return pick(roleChoice);
  if (damageAbility) return pick(damageAbility);
  const abilityChoice=options.find(row=>row.slot==='ability' && useful(ctx,name,row.skill,planned) && !protective(row.skill.effect));
  if (abilityChoice) return pick(abilityChoice);
  return attack ? {slot:'attack',auto:true} : {slot:'defend',auto:true};
}

function comboChoices(ctx) {
  const living=new Set(ctx.party.filter(member=>member.alive && member.kind==='companion').map(member=>member.name));
  return COMBO_SKILLS.map(combo=>{
    const [a,b]=combo.pair;
    const present=living.has(a) && living.has(b);
    const trusted=present && combo.pair.every(name=>{
      const perk=companionPerkProfile(ctx.state,name,ctx.affinities);
      return !perk.isNegative && perk.effectiveScore>=60;
    });
    const blocked=ctx.magicBlock || (!present ? '두 사람이 모두 파티에서 싸울 수 있어야 합니다.' : !mutualPartners(a,b) ? '서로의 협력 대상이 아닙니다.' :
      !trusted ? '두 사람 모두 신뢰 60 이상이어야 합니다.' : ctx.record.gauge<COMBO_GAUGE_COST ? '연계 게이지 '+COMBO_GAUGE_COST+'이 필요합니다 (현재 '+ctx.record.gauge+').' :
      combo.pair.some(name=>active(ctx.record.statuses?.allies?.[name],'pain',ctx.round)) ? '통증이 남은 동료가 있습니다.' : '');
    return {id:combo.id,name:combo.name,pair:[...combo.pair],text:combo.text,present,blocked,canCharge:!ctx.magicBlock && trusted && mutualPartners(a,b) && ctx.record.gauge<COMBO_GAUGE_COST};
  }).filter(row=>row.present);
}

export function companionPlan(state,ctx) {
  const tactic=COMBAT_TACTICS[state.ui?.combatTactic] ? state.ui.combatTactic : COMBAT_TACTICS[ctx.record.tactic] ? ctx.record.tactic : 'balanced';
  const drafts=plain(state.ui?.combatPlan) ? state.ui.combatPlan : {};
  const combos=comboChoices(ctx),comboId=state.ui?.combatCombo;
  const combo=comboId ? combos.find(row=>row.id===comboId && !row.blocked) : null;
  const planned={statuses:new Set(),covered:false,shield:false,terrain:false,react:false,canCharge:combos.some(row=>row.canCharge)};
  const rows=[];
  const ordered=ctx.party.filter(member=>member.kind==='companion').sort((a,b)=>ctx.order.indexOf(a.name)-ctx.order.indexOf(b.name));
  for (const member of ordered) {
    const name=member.name,unwilling=relationBlocks(state,name,ctx.affinities);
    if (!member.alive) {rows.push({name,slot:'down',auto:true,blocked:'행동 불능'});continue;}
    if (combo?.pair.includes(name)) {rows.push({name,slot:'combo',combo:combo.id,auto:false});continue;}
    const draft=unwilling ? null : drafts[name];
    if (draft && draft.slot && draft.slot!=='auto') {
      const status=slotState(ctx,name,draft.slot);
      const target=effectNeedsTarget(status.skill) ? (draft.target ?? defaultTarget(ctx,name,status.skill)) : null;
      const blocked=status.blocked || targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target);
      if (!blocked) {
        recordPlanned(planned,status.skill);
        rows.push({name,slot:draft.slot,...(target?{target}:{}),auto:false});
        continue;
      }
    }
    rows.push({name,...recommend(ctx,name,planned,unwilling ? 'balanced' : tactic),...(unwilling?{unwilling:true}:{})});
  }
  return {tactic,rows,combo:combo ? {id:combo.id,pair:combo.pair} : null,combos};
}

// ---------------------------------------------------------------- context build

export function roundContext(state,{floor:requested=combatSiteKey(state)}={}) {
  const foe=combatOpponent(state,requested),target=activeCombatTarget(state);
  if (!foe || !target || (target.site ?? target.floor)!==requested) return null;
  const {floor,site}=target;
  const record=currentRecord(state,requested);
  const round=(record.round||0)+1;
  const enemyHp=target.hp,maxHp=target.maxHp;
  const party=partyMembers(state,record);
  const statuses=cloneStatuses(record.statuses);
  if (round===1 && !site && roomPrep(state,floor)==='guard' && !statuses.party.shield) statuses.party.shield={pct:30,until:2};
  // 주방 식사 효과(KITCHEN-PLAN.md 3.2): 뱃심은 첫 라운드 받는 피해 −15%, 불씨는 1~3라운드 등반자 피해 +10%.
  // 아티팩트 「밀물 장막」: 교전 첫 라운드의 파티 보호막.
  const relic=relicEffect(state);
  if (round===1 && relic?.type==='tide' && !statuses.party.shield) statuses.party.shield={pct:relic.value,until:2};
  const meal=mealCombatEffects(state,round);
  if (meal.guard && !statuses.party.shield) statuses.party.shield={pct:meal.guard,until:1};
  const intent=roundIntent(state,{floor,site,round,enemyHp,maxHp,statuses,party});
  const order=[...party].sort((a,b)=>b.speed-a.speed || (a.kind==='player' ? -1 : b.kind==='player' ? 1 : 0)).map(row=>row.name);
  const env=environmentalCombatModifiers(state);
  const bestBase=Math.max(1,...combatDamageProfile(state).map(row=>row.baseDamage));
  const pet=buildPetRoundPlan(state,{round,intent,env,statuses,bestBase});
  const kits=new Map();
  for (const {kind,name} of party) if (kind==='companion') {
    const level=innateTree(name) && !state.legacyInnateSkills ? npcProgress(state,name).level : null;
    kits.set(name,companionKit(name,level));
  }
  const ctx={state,floor,site,foe,record,round,enemyHp,maxHp,party,kits,statuses,intent,order,meal,pet,vow:vowEffects(state.career),relic,perks:statPerks(state),zone:zoneModifier(state,floor,site),
    env,magicBlock:site ? canalMagicBlock(state) : '',affinities:characterAffinities(state)};
  return ctx;
}

// ---------------------------------------------------------------- resolution

// 아티팩트가 맞는 쪽에 주는 경감. 공격 종류에 따른 경감(선제·강공·광역)은 resolveIntent가 따로 곱한다.
function relicTaken(ctx,member) {
  const relic=ctx.relic;
  if (!relic) return 1;
  if (member.kind==='companion') return relic.type==='ward' ? 1-relic.value/100 : 1;
  if (relic.type==='lastStand') return member.maximum>0 && member.current/member.maximum<=0.4 ? 1-relic.value/100 : 1;
  if (relic.type==='twoSeason') return ctx.round%2===0 ? 1-relic.value/100 : 1;
  return 1;
}

function strikeRaw(ctx,member,terrain) {
  const foe=ctx.foe,env=ctx.env;
  const armor=member.kind==='player' ? Math.floor((effectiveStat(ctx.state,'VIT') ?? 0)/4) :
    (companionPerkProfile(ctx.state,member.name,ctx.affinities).guard || 0)+(npcGrowthPower(ctx.state,member.name).armor || 0);
  const power=foe.power+(terrain ? 0 : env.enemyPowerBonus);
  const effective=Math.max(Math.ceil(power/2),power-armor);
  const hpCap=ctx.floor<=10 ? 100 : 100+Math.floor((ctx.floor-1)/10)*12;
  const scale=Math.min(member.maximum ?? 100,hpCap)/100;
  // 서약(홀몸 −25% · 선봉 +30%)은 등반자가 맞는 피해에만 붙는다.
  const vowTaken=member.kind==='player' ? 1+(ctx.vow?.takenPct || 0)/100 : 1;
  // 능력치 문턱 「맷집」(체력): 등반자가 받는 피해를 줄인다.
  const tough=member.kind==='player' ? 1-(ctx.perks?.VIT || 0)/100 : 1;
  return Math.max(1,Math.round(effective*scale*vowTaken*relicTaken(ctx,member)*tough));
}

export function buildCombatRound(state,player={kind:'attack'},plan=null,{noKill=false}={}) {
  const ctx=roundContext(state);
  if (!ctx) return null;
  const {floor,site,round,intent,record}=ctx;
  const chosen=plan || companionPlan(state,ctx);
  const party=ctx.party.map(member=>({...member}));
  const memberOf=name=>party.find(row=>row.name===name);
  const statuses=ctx.statuses;
  const base=companionBase(state);
  // 동료 능력치 성장 몫(역할 능력치·공격·WIS·VIT). 라운드 안에서는 같은 값을 쓴다.
  const powers=new Map(),power=name=>{if (!powers.has(name)) powers.set(name,npcGrowthPower(state,name));return powers.get(name);};
  const events=[],strikes=[];
  let enemyHp=ctx.enemyHp,victory=false,gauge=record.gauge||0;
  const companionReady={...record.companionReady},companionUses={...record.companionUses};
  const personal=new Map(),redirect={protect:new Map(),taunt:null,absorb:null},evade=new Set();
  const pet=player.kind==='retreat' ? null : ctx.pet;
  let shieldNow=active(statuses.party,'shield',round) ? statuses.party.shield.pct : 0;
  let petGuardPct=0;
  let playerBuff=0,rally=1,terrain=active(statuses.enemy,'terrain',round),react=null,stagger=false,staggerCut=0.25,interrupted=false;
  const statusesApplied=[];
  const stageOf=new Map();
  // 구역 변조. 그 구역의 라운드 규칙을 한쪽은 불리하게, 다른 쪽은 유리하게 비튼다.
  const zone=ctx.zone,zfx=zone?.fx || {};
  const gain=(raw,reason)=>{const amount=zfx.gaugePct ? Math.max(1,Math.round(raw*(1+zfx.gaugePct/100))) : raw;
    const before=gauge;gauge=Math.min(100,gauge+amount);if(gauge>before) events.push({stage:0,actor:'party',kind:'gauge',amount:gauge-before,reason});};
  if (zone && player.kind!=='retreat') {
    events.push({stage:0,actor:'구역 변조',kind:'zone',label:round===1 ? zone.name+' · '+zone.text : zone.name});
    const kind=player.kind==='skill' ? player.profile?.baseAttack : player.kind==='attack' ? player.profile?.id : null;
    playerBuff+=(zfx.playerDamagePct || 0)+(kind && zfx.attack?.[kind] || 0);
  }
  // 적이 주는 피해(차오르는 기세)와 맞는 쪽에 따른 가감(옅은 숨 · 무리 사냥).
  const zoneEnemy=!zfx.enemyRampPct ? 1 : round<zfx.enemyRampFrom ? 1+zfx.enemyEarlyPct/100 :
    1+Math.min(zfx.enemyRampMax,zfx.enemyRampPct*(round-zfx.enemyRampFrom+1))/100;
  const zoneTaken=member=>(1+(zfx.partyTakenPct || 0)/100)*(1+((member.kind==='player' ? zfx.playerTakenPct : zfx.companionTakenPct) || 0)/100);

  if (round===1 && !site && roomPrep(state,floor)==='vanguard') gain(25,'준비실 · 선제 진형');
  if (ctx.meal?.guard && round===1 && statuses.party.shield?.pct===ctx.meal.guard) events.push({stage:0,actor:'식사 효과',kind:'meal',label:'뱃심 · 받는 피해 −'+ctx.meal.guard+'%'});
  if (ctx.meal?.ember) {playerBuff+=ctx.meal.ember;events.push({stage:0,actor:'식사 효과',kind:'meal',label:'불씨 · 등반자 피해 +'+ctx.meal.ember+'%'});}
  if (intent.kind==='stunned') gain(20,'기절로 적 행동 무효');
  // 등반 서약. 피해 가감은 식사·동물 보조와 같은 자리(playerBuff)에 더한다.
  const vow=ctx.vow;
  if (vow?.id) {
    const bits=[];
    if (vow.playerDamagePct) {playerBuff+=vow.playerDamagePct;bits.push('등반자 피해 '+(vow.playerDamagePct>0?'+':'−')+Math.abs(vow.playerDamagePct)+'%');}
    if (vow.takenPct) bits.push('받는 피해 '+(vow.takenPct>0?'+':'−')+Math.abs(vow.takenPct)+'%');
    if (vow.companionPct && party.some(member=>member.kind==='companion' && member.alive)) bits.push('동료 피해 +'+vow.companionPct+'%');
    if (bits.length) events.push({stage:0,actor:'서약',kind:'vow',label:vow.name+' · '+bits.join(' · ')});
    if (vow.gaugePerRound && player.kind!=='retreat' && party.some(member=>member.kind==='companion' && member.alive)) gain(vow.gaugePerRound,vow.name);
  }

  // 아티팩트 고유 효과. 조건은 라운드를 시작할 때의 체력으로 본다.
  const relic=player.kind==='retreat' ? null : ctx.relic;
  if (relic) {
    const me=ctx.party.find(member=>member.kind==='player');
    const myPct=me?.maximum>0 ? me.current/me.maximum : 1;
    const foePct=ctx.maxHp>0 ? ctx.enemyHp/ctx.maxHp : 1;
    const strikes=player.kind==='attack' || player.kind==='skill';
    const boost=relic.type==='opening' ? round===1 : relic.type==='execute' ? foePct<=0.3 : relic.type==='reversal' ? myPct<=0.5 :
      relic.type==='pristine' ? myPct>=0.9 : relic.type==='plain' ? player.kind==='attack' : relic.type==='twoSeason' ? round%2===1 : false;
    if (boost && strikes) {playerBuff+=relic.value;events.push({stage:0,actor:'아티팩트',kind:'relic',label:relic.label+' · 등반자 피해 +'+relic.value+'%'});}
    if (relic.type==='gauge' && player.kind==='skill') gain(relic.value,relic.label);
    if (relic.type==='tide' && round===1 && statuses.party.shield?.pct===relic.value) events.push({stage:0,actor:'아티팩트',kind:'relic',label:relic.label+' · 파티 보호막 '+relic.value+'%'});
    if (relic.type==='kindle' && party.some(member=>member.kind==='companion' && member.alive)) events.push({stage:0,actor:'아티팩트',kind:'relic',label:relic.label+' · 동료 피해 +'+relic.value+'%'});
  }

  // 능력치 전투 문턱. 힘은 기본 공격에, 행운은 세 라운드마다 붙는다. 나머지는 맞는 자리 · 노출 · 방어 회복에서 읽는다.
  const perks=player.kind==='retreat' ? {} : ctx.perks || {};
  if (perks.STR && player.kind==='attack') {playerBuff+=perks.STR;events.push({stage:0,actor:'능력치',kind:'stat',label:STAT_PERKS.STR.name+' · 기본 공격 피해 +'+perks.STR+'%'});}
  if (perks.LUK && round%STAT_PERK_ROUND===0 && (player.kind==='attack' || player.kind==='skill')) {playerBuff+=perks.LUK;events.push({stage:0,actor:'능력치',kind:'stat',label:STAT_PERKS.LUK.name+' · 등반자 피해 +'+perks.LUK+'%'});}

  // Personal guard of the player chosen this round.
  let playerGuards=false;
  if (player.kind==='defend' || player.kind==='skill' && player.profile?.defenseMode==='guard') {
    // 방호 기술의 경감은 갈래 특성(버팀목 60% · 되받아치기 35%)을 따르고, 아티팩트 「박힌 쐐기」는 10%p를 더한다(최대 60%).
    const cut=player.kind==='skill' ? player.profile.guardCut ?? 0.5 : 0.5;
    personal.set(NAME_PLAYER,relic?.type==='bulwark' ? Math.min(0.6,cut+relic.value/100) : cut);
    playerGuards=true;
  }

  // 역할군 기술(skillRoles): 탱커의 보호는 적의 선제 행동보다 먼저 자리를 잡는다.
  const roleSkill=player.kind==='skill' && player.profile?.skillRoles ? player.profile : null;
  const roleFx=roleSkill?.roleEffect || {};
  // 기술을 쓰는 라운드에는 적의 반격이 약해진다(탱커는 자신 −50%로 대신한다). 돌격은 −50%.
  if (roleSkill?.staggers) {stagger=true;staggerCut=roleSkill.staggerCut || 0.25;}
  if (roleSkill?.role==='tank') {
    const aimed=intent.target?.name,ally=aimed && aimed!==state.player.name ? aimed : null;
    if (roleFx.type==='protect' && ally) redirect.protect.set(ally,state.player.name);
    if (roleFx.type==='taunt') redirect.taunt=state.player.name;
    if (roleFx.type==='evade' && aimed) evade.add(aimed);
    const shields=[roleFx.type==='shield' ? roleFx : null,roleSkill.partyShield].filter(Boolean);
    for (const shield of shields) if (shield.pct>shieldNow) {
      shieldNow=shield.pct;statuses.party.shield={pct:shield.pct,until:round+shield.turns-1};
    }
  }

  // Plan rows → scheduled entries.
  const entries=[];
  if (player.kind!=='retreat') {
    const stage=player.kind==='defend' || player.kind==='item' ? 1 :
      roleSkill?.role==='healer' ? 6 : roleSkill?.role==='support' ? 3 : 4;
    entries.push({actor:state.player.name,key:NAME_PLAYER,kind:'player',slot:player.kind,stage});
  }
  const comboRow=chosen.combo ? COMBO_SKILLS.find(row=>row.id===chosen.combo.id) : null;
  if (comboRow) {
    const type=comboRow.effect.type;
    entries.push({actor:comboRow.pair.join('·'),key:comboRow.pair[0],kind:'combo',combo:comboRow,
      stage:['shield','absorb'].includes(type) ? 1 : type==='status' ? 3 : 4});
  }
  for (const row of chosen.rows) {
    if (row.slot==='down' || row.slot==='combo') continue;
    const skill=skillForSlot(ctx.kits.get(row.name),row.slot);
    const type=skill?.effect.type;
    const stage=row.slot==='attack' ? 4 : row.slot==='defend' ? 1 :
      ['protect','taunt','absorb','guard','shield','evade','react'].includes(type) ? 1 :
      ['status','buff','rally','terrain','mark','cooldown','gauge'].includes(type) ? 3 :
      ['damage','bomb','dot'].includes(type) ? 4 : 6;
    entries.push({actor:row.name,key:row.name,kind:'companion',slot:row.slot,skill,target:row.target,auto:row.auto,stage});
  }
  // 동행 동물 자동 참전 엔트리 (조작 버튼 없이 성향별 자동 합산·버프·지원)
  if (pet) {
    if (pet.guardPct>0) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'guard',stage:1});
    if (pet.triggersBrooderShield) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'brooderShield',stage:1});
    if (pet.pushesPreemptive) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'slow',stage:3});
    if (pet.triggersExpose) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'expose',stage:3});
    if (pet.playerBuffPct>0) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'playerBuff',stage:3});
    if (pet.family==='charm') entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'charm',stage:3});
    if (pet.readPct>0) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'herder',stage:3});
    if (pet.family==='curious') entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'curious',stage:3});
    if (pet.triggersTerrain) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'terrain',stage:3});
    if (pet.strikeRatio>0) entries.push({actor:pet.name,key:'__pet__',kind:'pet',petRole:'strike',stage:4});
  }
  const speedRank=entry=>entry.kind==='pet' ? (entry.stage<=3 ? -1 : 999) : ctx.order.indexOf(entry.key);
  entries.sort((a,b)=>a.stage-b.stage || speedRank(a)-speedRank(b));

  // Slows chosen this round push preemptive intents to stage 5.
  const slowPlanned=entries.some(entry=>entry.kind==='companion' && entry.skill?.effect.type==='status' && ['slow','bind'].includes(entry.skill.effect.tag)) ||
    comboRow?.effect.status==='slow' || roleSkill?.role==='support' && roleFx.type==='status' && ['slow','bind'].includes(roleFx.tag) ||
    Boolean(pet?.pushesPreemptive);
  const slowed=active(statuses.enemy,'slow',round) || active(statuses.enemy,'bind',round) || slowPlanned;
  const intentStage=intent.preemptive && !slowed ? 2 : 5;
  if (intent.preemptive && slowed && intent.kind!=='stunned') {events.push({stage:3,actor:'party',kind:'pushed',label:intent.label+'이(가) 아군 공격 뒤로 밀렸다'});gain(20,'선제 의도 지연');}

  const exposedNow=()=>active(statuses.enemy,'expose',round) || active(statuses.enemy,'fall',round);
  const takenMult=({pierce=false}={})=>{
    let m=1;
    if (!pierce && intent.defensive && (intent.steadfast || !exposedNow())) m*=0.5;
    if (intent.vulnerable) m*=1.25;
    const marks=statuses.enemy.mark?.stacks || 0;
    // 구역 변조 「두꺼운 거죽」: 처음 몇 라운드는 덜 들어가고 그 뒤로는 더 들어간다. 지속 피해에는 붙지 않는다.
    const hide=zfx.enemyTakenUntil ? 1+(round<=zfx.enemyTakenUntil ? zfx.enemyTakenEarlyPct : zfx.enemyTakenLatePct)/100 : 1;
    return m*(1+0.05*marks)*hide;
  };
  const anyStatus=()=>['expose','slow','bind','read','seal','poison','drone','fall','stun','petDot','relicBurn'].some(tag=>active(statuses.enemy,tag,round));
  const dealDamage=(amount,source)=>{
    if (victory || amount<=0) return 0;
    // Item and field rounds carry no floor reward, so companions leave the foe at 1 HP.
    const dealt=Math.min(noKill ? enemyHp-1 : enemyHp,amount);
    if (dealt<=0) return 0;
    if (anyStatus() && source!=='tick') gain(10,'상태 연계');
    enemyHp-=dealt;
    if (enemyHp<=0) {enemyHp=0;victory=true;}
    return dealt;
  };
  const addStatus=(tag,data,actor)=>{
    if (victory) return;
    if (tag==='stun' && active(statuses.enemy,'stunImmune',data.until)) return;
    const previous=statuses.enemy[tag];
    const pct=data.pct!==undefined && previous?.pct!==undefined ? Math.max(previous.pct,data.pct) : (data.pct ?? previous?.pct);
    statuses.enemy[tag]={...previous,...data,...(pct!==undefined?{pct}:{}),until:Math.max(previous?.until ?? 0,data.until)};
    if (tag==='stun') statuses.enemy.stunImmune={until:data.until+2};
    statusesApplied.push(tag);
    if (actor!=='enemy') gain(15,'상태 부여');
  };
  const changeHp=(member,delta)=>{
    if (!member) return 0;
    const before=member.current;
    const ceiling=member.maximum ?? before;
    // 구역 변조 「옅은 숨」: 라운드 안에서 일어나는 회복이 줄어든다.
    if (delta>0 && zfx.healPct) delta=Math.max(1,Math.round(delta*(1+zfx.healPct/100)));
    member.current=Math.max(0,Math.min(Math.max(ceiling,before),before+delta));
    if (member.current===0) member.alive=false;
    return member.current-before;
  };
  const alliesCharged=name=>statuses.allies?.[name]?.charged || 0;

  const resolveIntent=(spec,stage)=>{
    if (victory || spec.mult<=0) return;
    let kind=spec.kind,mult=spec.mult,label=spec.label;
    if (spec.special && active(statuses.enemy,'seal',round)) {kind='attack';mult=1;label=label+' (봉인됨 → 공격)';gain(20,'특수 행동 봉인');}
    if (kind==='terrain' && terrain) {mult=1;label=label+' (지형 보정 제거)';}
    if ((kind==='heavy' || kind==='terrain') && interrupted) {mult=1;label=label+' (기술로 차단)';}
    const reduction=Math.max(active(statuses.enemy,'bind',round) ? statuses.enemy.bind.pct||25 : 0,
      active(statuses.enemy,'read',round) ? statuses.enemy.read.pct||15 : 0)/100;
    const staggerMult=stagger && stage===5 ? 1-staggerCut : 1;
    // 아티팩트: 선제 행동 · 강공과 지형 공격 · 광역 공격을 파티 전체가 덜 아프게 받는다.
    const relicCut=!relic ? 1 : relic.type==='preempt' && spec.preemptive && stage===2 ? 1-relic.value/100 :
      relic.type==='brace' && (kind==='heavy' || kind==='terrain') ? 1-relic.value/100 :
      relic.type==='anchor' && spec.aoe ? 1-relic.value/100 : 1;
    if (relicCut<1) events.push({stage,actor:'아티팩트',kind:'relic',label:relic.label+' · 받는 피해 −'+relic.value+'%'});
    const targets=spec.aoe ? party.filter(member=>member.alive && !evade.has(member.name)) :
      spec.target ? [party.find(member=>member.name===spec.target.name)].filter(Boolean) : [];
    for (const original of targets) {
      if (!original.alive) continue;
      let target=original,redirectedBy=null;
      if (!spec.aoe) {
        if (evade.has(original.name)) {strikes.push({stage,intent:kind,label,target:{kind:original.kind,name:original.name},damage:0,hp:original.current,evaded:true});
          events.push({stage,actor:ctx.foe.name,kind:'strike',label,target:original.name,damage:0,note:'회피'});continue;}
        const absorber=redirect.absorb && memberOf(redirect.absorb);
        const taunter=redirect.taunt && memberOf(redirect.taunt);
        const protector=redirect.protect.get(original.name) && memberOf(redirect.protect.get(original.name));
        const swap=[absorber,taunter,protector].find(row=>row && row.alive && row.name!==original.name);
        if (swap) {target=swap;redirectedBy=swap.name;}
      }
      const raw=strikeRaw(ctx,target,terrain);
      const personalCut=personal.get(target.key) || 0;
      const shieldFactor=(1-shieldNow/100)*(1-petGuardPct/100);
      const total=Math.min(0.6,1-(1-personalCut)*shieldFactor);
      // 능력치 문턱 「기민」(민첩): 선제 행동이 등반자를 노릴 때만 덜 맞는다.
      const nimble=perks.DEX && spec.preemptive && stage===2 && target.kind==='player' ? 1-perks.DEX/100 : 1;
      let damage=Math.round(raw*mult*(1-reduction)*staggerMult*(1-total)*relicCut*nimble*zoneEnemy*zoneTaken(target));
      // 등반자의 방어 태세·방호 기술은 경감 값이 50%보다 낮아도(되받아치기) 막아선 것으로 본다.
      const guarding=personalCut>=0.5 || target.key===NAME_PLAYER && playerGuards;
      if (guarding) damage-=ctx.env.mistDefendBonus || 0;
      damage=Math.max(1,damage);
      let absorbed=0;
      if (redirectedBy && redirectedBy===redirect.absorb) {absorbed=damage;damage=0;redirect.absorb=null;
        statuses.allies[target.name]={...statuses.allies[target.name],charged:alliesCharged(target.name)+absorbed};}
      damage=Math.min(target.current,damage);
      changeHp(target,-damage);
      const blocked=!spec.aoe && (Boolean(redirectedBy) || guarding);
      strikes.push({stage,intent:kind,label,target:{kind:target.kind,name:target.name},damage,hp:target.current,
        ...(redirectedBy?{redirectedFrom:original.name}:{}),...(absorbed?{absorbed}:{}),...(blocked?{blocked:true}:{})});
      events.push({stage,actor:ctx.foe.name,kind:'strike',label,target:target.name,damage,
        ...(redirectedBy?{note:original.name+' 대신 '+target.name+(absorbed?' (흡수)':'')}:{})});
      if (blocked && spec.special) {
        if (kind==='heavy' || kind==='terrain') {addStatus('expose',{until:round+1},'enemy');gain(20,'강공 받아냄');events.push({stage,actor:'party',kind:'blocked',label:'강공을 받아내 다음 라운드 노출'});}
        if (kind==='charge' || kind==='ambush') {
          const immune=active(statuses.enemy,'stunImmune',round+1);
          if (!immune) {addStatus('stun',{until:round+1},'enemy');events.push({stage,actor:'party',kind:'blocked',label:spec.label+'을(를) 받아내 다음 라운드 기절'});}
          gain(20,'돌진 받아냄');
        }
      }
      if (react && damage>0 && target.alive && target.kind) {
        const healer=memberOf(react.healer);
        if (healer?.alive) {
          const amount=healAmount(target,react.effect,react.healer,state);
          const healed=changeHp(target,amount);
          events.push({stage,actor:react.healer,kind:'heal',label:'시점 치료',target:target.name,heal:healed});
        }
        react=null;
      }
    }
  };

  const companionHit=(entry,mult,pierce=false)=>{
    const D=companionDamage(state,entry.actor,base);
    const exposure=exposedNow() ? 1.25 : 1;
    const charged=alliesCharged(entry.actor);
    if (charged) statuses.allies[entry.actor]={...statuses.allies[entry.actor],charged:0};
    return Math.max(1,Math.round((D*mult*exposure*rally+charged)*takenMult({pierce})));
  };

  // 역할군 기술의 부가 효과 (딜러 돌격·보조·힐러 호신기)
  const heavyNow=()=>intent.kind==='heavy' || intent.kind==='terrain';
  const runRoleEffect=(skill,dealt)=>{
    const fx=skill.roleEffect || {};
    if (skill.interrupts && heavyNow()) {interrupted=true;addStatus('expose',{until:round+1},'player');}
    if (skill.role==='healer-guard') {
      const me=memberOf(state.player.name);
      const heal=me?.alive ? changeHp(me,Math.round(dealt*(fx.pct||25)/100)) : 0;
      if (heal) events.push({stage:4,actor:state.player.name,kind:'heal',label:'호신 회복',target:me.name,heal});
      return;
    }
    if (skill.role==='dealer') {
      if (fx.type==='status') addStatus(fx.tag,{until:round+fx.turns-1,...(fx.pct?{pct:fx.pct}:{})},'player');
      else if (fx.type==='dot') addStatus(fx.tag,{until:round+fx.turns-1,amount:fx.amount},'player');
      return;
    }
    if (skill.role!=='support') return;
    if (fx.type==='status') addStatus(fx.tag,{until:round+fx.turns-1,...(fx.pct?{pct:fx.pct}:{})},'player');
    else if (fx.type==='dot') addStatus(fx.tag,{until:round+fx.turns-1,amount:fx.amount},'player');
    else if (fx.type==='rally') rally=Math.max(rally,fx.mult);
    else if (fx.type==='gauge') gain(fx.amount,skill.name);
    else if (fx.type==='supply') {gain(fx.amount,skill.name);rally=Math.max(rally,fx.mult);}
  };
  const runRoleHeal=skill=>{
    const fx=skill.roleEffect || {},wis=effectiveStat(state,'WIS') ?? 0;
    const living=party.filter(member=>member.alive && member.maximum>0);
    const targets=skill.partyHealing ? living :
      living.slice().sort((a,b)=>a.current/a.maximum-b.current/b.maximum).slice(0,1);
    for (const target of targets) {
      const amount=healAmountFor({healPct:skill.healPct,party:skill.partyHealing},target.maximum,wis);
      const heal=changeHp(target,amount);
      events.push({stage:6,actor:state.player.name,kind:'heal',label:player.label,target:target.name,heal});
      if (fx.type==='haste' && target.kind==='companion') {
        const key=target.name+':ability';
        if ((companionReady[key]??0)>round+1) companionReady[key]--;
      }
      if ((fx.type==='regen' || fx.type==='delay') && fx.pct) {
        statuses.allies[target.key]={...statuses.allies[target.key],regen:{at:round+1,amount:Math.max(1,Math.round(amount*fx.pct/100))}};
      }
    }
  };

  const runEntry=entry=>{
    if (entry.kind==='pet' && pet) {
      const role=entry.petRole;
      if (role==='guard') {
        petGuardPct=pet.guardPct;
        events.push({stage:1,actor:pet.name,kind:'pet',label:pet.actName,note:'파티 받는 피해 −'+pet.guardPct+'%'});
      } else if (role==='brooderShield') {
        shieldNow=Math.max(shieldNow,pet.shieldPct);
        statuses.party.shield={pct:Math.max(statuses.party.shield?.pct || 0,pet.shieldPct),until:Math.max(statuses.party.shield?.until || 0,round)};
        events.push({stage:1,actor:pet.name,kind:'pet',label:'포근한 결계',note:'1R 파티 피해 −'+pet.shieldPct+'%'});
      } else if (role==='slow') {
        const nextUsed=pet.slowUsed+1;
        statuses.party.petSlowUsed={until:null,stacks:nextUsed};
        events.push({stage:3,actor:pet.name,kind:'pet',label:'선제 둔화',note:intent.label+' 순서 지연 ('+nextUsed+'/'+pet.slowCap+')'});
      } else if (role==='expose') {
        if (!victory) addStatus('expose',{until:round},pet.name);
        events.push({stage:3,actor:pet.name,kind:'pet',label:'빈틈 노출',note:'적 받는 피해 +25%'});
      } else if (role==='playerBuff') {
        playerBuff+=pet.playerBuffPct;
        events.push({stage:3,actor:pet.name,kind:'pet',label:pet.family==='lead' ? pet.actName : '공격 보조',note:'등반자 피해 +'+pet.playerBuffPct+'%'});
      } else if (role==='charm') {
        gain(pet.gaugeGain,pet.name+' · '+pet.actName);
        rally=Math.round((rally+pet.rallyBonus)*100)/100;
        events.push({stage:3,actor:pet.name,kind:'pet',label:pet.actName,note:'연계 +'+pet.gaugeGain+' · 동료 피해 +'+Math.round(pet.rallyBonus*100)+'%'});
      } else if (role==='herder') {
        const pct=Math.max(statuses.enemy.read?.pct || 0,pet.readPct);
        addStatus('read',{until:round,pct},pet.name);
        events.push({stage:3,actor:pet.name,kind:'pet',label:pet.actName,note:'적 위력 −'+pet.readPct+'%'});
      } else if (role==='curious') {
        let note='다다음 의도 예지';
        if (pet.triggersMark && !victory) {
          const stacks=Math.min(3,(statuses.enemy.mark?.stacks || 0)+1);
          statuses.enemy.mark={stacks,until:null};
          note+=' · 표식 '+stacks+'중첩';
        }
        events.push({stage:3,actor:pet.name,kind:'pet',label:pet.actName,reveal:true,note});
      } else if (role==='terrain') {
        terrain=true;statuses.enemy.terrain={until:round};
        events.push({stage:3,actor:pet.name,kind:'pet',label:'지형 해제',note:'적 지형·환경 보정 무력화'});
      } else if (role==='strike') {
        if (victory) {events.push({stage:4,actor:pet.name,kind:'idle',label:pet.actName});return;}
        const raw=petStrikeDamage(base.best,pet.scale,pet.strikeRatio);
        const dmg=Math.max(1,Math.round(raw*(exposedNow()?1.25:1)*takenMult()));
        const dealt=dealDamage(dmg,'pet');
        let note='';
        if (pet.triggersDot && !victory) {
          const dotAmt=Math.max(1,Math.round(raw*0.55));
          addStatus('petDot',{until:round+1,amount:dotAmt},pet.name);
          note='2라운드 출혈 '+dotAmt;
        }
        const label=(pet.family==='lead' || pet.family==='herder') ? '보조 타격' : pet.actName;
        events.push({stage:4,actor:pet.name,kind:'pet',label,damage:dealt,...(note?{note}:{})});
      }
      return;
    }
    const self=entry.kind==='player' ? memberOf(state.player.name) : entry.kind==='combo' ? null : memberOf(entry.actor);
    if (entry.kind==='combo') {
      if (entry.combo.pair.some(name=>!memberOf(name)?.alive) || victory && entry.stage>=4) {events.push({stage:entry.stage,actor:entry.actor,kind:victory?'idle':'skipped',label:entry.combo.name});return;}
      gauge=Math.max(0,gauge-COMBO_GAUGE_COST);
      const effect=entry.combo.effect,[a,b]=entry.combo.pair;
      const D=companionDamage(state,a,base)+companionDamage(state,b,base);
      const event={stage:entry.stage,actor:entry.actor,kind:'combo',label:entry.combo.name,combo:entry.combo.id};
      if (effect.type==='damage') {
        event.damage=dealDamage(Math.max(1,Math.round(D*effect.mult*(exposedNow()?1.25:1)*rally*takenMult())));
        if (effect.status) addStatus(effect.status,{until:round+(effect.turns||1)},a);
        if (effect.terrain) {terrain=true;statuses.enemy.terrain={until:round+effect.terrain-1};}
      } else if (effect.type==='shield') {
        shieldNow=Math.max(shieldNow,effect.pct);statuses.party.shield={pct:effect.pct,until:round+effect.turns-1};
        if (effect.taunt) redirect.taunt=effect.taunt;
      } else if (effect.type==='dot') {
        const amount=Math.max(1,Math.floor(D*effect.mult));
        addStatus(effect.tag,{until:round+effect.turns-1,amount},a);
        if (effect.status) addStatus(effect.status,{until:round+(effect.statusTurns||1)},a);
        event.note=effect.turns+'라운드 지속 피해 '+amount;
      } else if (effect.type==='status') {
        addStatus(effect.tag,{until:round+effect.turns-1,...(effect.pct?{pct:effect.pct}:{})},a);
        if (effect.reveal) event.reveal=true;
      } else if (effect.type==='absorb') {
        redirect.absorb=a;
        if (effect.seal) addStatus('seal',{until:round+effect.seal},b);
      }
      events.push(event);
      return;
    }
    if (!self?.alive) {events.push({stage:entry.stage,actor:entry.actor,kind:'skipped',label:entry.kind==='player' ? '행동 불능' : SLOT_LABEL[entry.slot]});return;}
    if (entry.kind==='player') {
      if (entry.slot==='attack' || entry.slot==='skill') {
        if (victory) {events.push({stage:entry.stage,actor:entry.actor,kind:'idle',label:player.label});return;}
        const profile=player.profile,affinity=profile.affinity||1;
        if (roleSkill?.role==='healer') {
          events.push({stage:entry.stage,actor:entry.actor,kind:'skill',label:player.label});
          player.acted=true;
          runRoleHeal(roleSkill);
          return;
        }
        const exposedOrStunned=exposedNow() || active(statuses.enemy,'stun',round);
        // 조건부 배율은 기술 프로필의 값을 읽는다(갈래 특성 「흐름 타기」가 올린다).
        const style=roleSkill?.style==='snipe' && exposedNow() ? roleFx.mult ?? 1.25 :
          roleSkill?.style==='assassin' ? (exposedOrStunned ? roleFx.mult ?? 1.5 : roleFx.otherwise ?? 0.85) :
          roleSkill?.style==='breaker' && intent.special ? roleFx.mult ?? 1.2 : 1;
        const exposure=exposedNow() && affinity<1.25 ? 1.25/affinity : 1;
        // 노출된 적에게는 아티팩트 「비추는 심지」와 능력치 문턱 「간파」(지능)가 함께 붙는다.
        const litPct=exposedNow() ? (relic?.type==='exposed' ? relic.value : 0)+(perks.INT || 0) : 0;
        const lit=1+litPct/100;
        const amount=Math.max(1,Math.round(player.base*exposure*style*lit*(1+playerBuff/100)*takenMult({pierce:roleSkill?.style==='pierce'})));
        const dealt=dealDamage(amount);
        events.push({stage:entry.stage,actor:entry.actor,kind:entry.slot,label:player.label,damage:dealt,...(litPct?{note:'노출 추가 +'+litPct+'%'}:{})});
        player.acted=true;
        if (relic?.type==='burn' && entry.slot==='attack' && dealt>0 && !victory) {
          statuses.enemy.relicBurn={amount:Math.max(1,Math.round((profile.baseDamage || player.base)*relic.value/100)),until:round+1};
          events.push({stage:entry.stage,actor:'아티팩트',kind:'relic',label:relic.label+' · 화상'});
        }
        if (relic?.type==='leech' && dealt>0 && self.maximum>0) {
          const healed=changeHp(self,Math.min(Math.max(1,Math.round(dealt*relic.value/100)),Math.ceil(self.maximum*relic.value/100)));
          if (healed) events.push({stage:entry.stage,actor:entry.actor,kind:'heal',label:relic.label,target:self.name,heal:healed});
        }
        if (entry.slot==='skill' && roleSkill) runRoleEffect(roleSkill,dealt);
        else if (entry.slot==='skill') {
          if (profile.defenseMode!=='guard') {stagger=true;if ((intent.kind==='heavy' || intent.kind==='terrain') && profile.interrupts!==false) {interrupted=true;addStatus('expose',{until:round+1},'player');}}
          if (profile.effect==='insight') addStatus('expose',{until:round+1},'player');
        }
      } else if (entry.slot==='defend') events.push({stage:1,actor:entry.actor,kind:'defend',label:'방어 태세'});
      else if (entry.slot==='item') events.push({stage:1,actor:entry.actor,kind:'item',label:player.label});
      else if (entry.slot==='field') events.push({stage:4,actor:entry.actor,kind:'field',label:player.label});
      return;
    }
    const name=entry.actor,skill=entry.skill,effect=skill?.effect;
    const event={stage:entry.stage,actor:name,kind:entry.slot,label:skill?.name || SLOT_LABEL[entry.slot],...(entry.auto?{auto:true}:{})};
    if (skill && entry.slot!=='attack') {
      const cooldown=skill.cooldown ?? 1;
      companionReady[name+':'+entry.slot]=round+1+cooldown;
      if (skill.uses) companionUses[name+':'+entry.slot]=(companionUses[name+':'+entry.slot] || 0)+1;
    }
    if (entry.slot==='attack') {
      if (victory) {event.kind='idle';events.push(event);return;}
      const counter=effect?.counterMult && intent.mult>0;
      event.damage=dealDamage(companionHit(entry,counter ? effect.counterMult : effect?.mult ?? 1,effect?.pierce));
      if (counter) event.note=skill.upgrade;
      if (effect?.onHitGauge && event.damage) {
        const before=gauge;
        gain(effect.onHitGauge,skill.upgrade);
        if (gauge>before) event.note=skill.upgrade+' · 연계 +'+(gauge-before);
      }
    } else if (entry.slot==='defend') {
      personal.set(name,Math.max(personal.get(name)||0,0.5));
    } else switch (effect.type) {
      case 'damage':
        if (victory) {event.kind='idle';break;}
        event.damage=dealDamage(companionHit(entry,effect.mult));
        if (effect.buff) playerBuff+=effect.buff;
        if (effect.status) addStatus(effect.status,{until:round+(effect.turns||1)},name);
        break;
      case 'bomb': {
        const amount=Math.max(1,Math.round(companionDamage(state,name,base)*effect.mult*rally));
        statuses.enemy.bomb={at:round+1,until:round+1,amount};event.note='다음 라운드 끝 폭발 '+amount;break;
      }
      case 'dot': {
        const amount=Math.max(1,Math.floor(companionDamage(state,name,base)*effect.mult));
        addStatus(effect.tag,{until:round+effect.turns-1,amount},name);event.note=effect.turns+'라운드 지속 피해 '+amount;break;
      }
      case 'status':
        if (effect.selfCost) {const cost=Math.max(1,Math.ceil(self.maximum*effect.selfCost/100));changeHp(self,-cost);event.cost=cost;}
        addStatus(effect.tag,{until:round+effect.turns-1,...(effect.pct?{pct:effect.pct+power(name).pct}:{})},name);
        if (effect.reveal) event.reveal=true;
        if (effect.expose) addStatus('expose',{until:round+effect.expose-1},name);
        if (skill.upgrade) event.note=skill.upgrade+' · '+(effect.expose?'약점 노출 '+effect.expose:'간파 '+effect.turns)+'라운드';
        break;
      case 'protect': redirect.protect.set(entry.target,name);event.target=entry.target;break;
      case 'taunt': redirect.taunt=name;break;
      case 'absorb': redirect.absorb=name;break;
      case 'guard': {
        const who=effect.who==='self' ? name : entry.target;
        const key=who===state.player.name ? NAME_PLAYER : who;
        personal.set(key,Math.max(personal.get(key)||0,(effect.pct+power(name).pct)/100));
        if (effect.who!=='self') event.target=who;
        break;
      }
      case 'shield': {
        const pct=effect.pct+power(name).pct;
        shieldNow=Math.max(shieldNow,pct);statuses.party.shield={pct,until:round+effect.turns-1};break;
      }
      case 'evade': evade.add(entry.target);event.target=entry.target;break;
      case 'react': react={healer:name,effect};break;
      case 'buff': playerBuff+=effect.pct+power(name).pct;break;
      case 'rally': rally=Math.max(rally,effect.mult+power(name).rally);break;
      case 'terrain': terrain=true;statuses.enemy.terrain={until:round+effect.turns-1};break;
      case 'mark': {
        const stacks=Math.min(3,(statuses.enemy.mark?.stacks||0)+1);
        statuses.enemy.mark={stacks,until:null};event.note='기록 '+stacks+'회';break;
      }
      case 'cooldown': {
        const key=entry.target+':ability';
        const cut=Math.min(effect.reduce ?? 1,Math.max(0,(companionReady[key]??0)-round-1));
        if (cut) companionReady[key]-=cut;
        if (effect.reduce) event.note=(skill.upgrade ? skill.upgrade+' · ' : '')+'이능기 대기 −'+cut+'라운드';
        event.target=entry.target;break;
      }
      case 'gauge': {
        const before=gauge;
        gain(Math.round(scalePct(effect.amount,power(name).gaugePct)),skill.name);
        if (effect.ward && shieldNow<effect.ward) {
          shieldNow=effect.ward;
          event.note=skill.upgrade+' · 아군 보호 '+effect.ward+'%';
        }
        if (skill.upgrade) event.note=(event.note ? event.note+' · ' : '')+'연계 +'+(gauge-before);
        break;
      }
      case 'heal': {
        const target=memberOf(entry.target);
        if (!target?.alive) {event.kind='skipped';break;}
        const amount=healAmount(target,effect,name,state);
        if (effect.costRatio) {
          const cost=Math.ceil(Math.min(amount,target.maximum-target.current)*effect.costRatio);
          if (self.current<=cost) {event.kind='skipped';event.note='체력 부족';break;}
          changeHp(self,-cost);event.cost=cost;
        }
        event.heal=changeHp(target,amount);event.target=target.name;break;
      }
      case 'regen': {
        event.heal=changeHp(self,healAmount(self,effect,name,state));
        statuses.allies[name]={...statuses.allies[name],pain:{until:round+1}};break;
      }
    }
    events.push(event);
  };

  // Rally from the climber's skill doubles companion damage this round.
  if (player.kind==='skill' && player.profile?.effect==='rally') rally=2;

  const enemyPhases=[];
  if (!player.safe && intent.mult>0) enemyPhases.push({stage:intentStage,spec:intent});
  if (!player.safe && intent.secondary) enemyPhases.push({stage:5,spec:{...intent.secondary,special:false}});
  const timeline=[...entries.map(entry=>({stage:entry.stage,entry})),...enemyPhases.map(row=>({stage:row.stage,enemy:row.spec,order:1}))]
    .sort((a,b)=>a.stage-b.stage || (a.enemy?1:0)-(b.enemy?1:0));
  // Within stage 6 heals resolve after damage-over-time ticks.
  for (const item of timeline) {
    if (item.enemy) resolveIntent(item.enemy,item.stage);
    else runEntry(item.entry);
  }
  // Stage 6: ticks, bombs and the climber's restorative skills.
  if (!victory) for (const tag of ['poison','drone','petDot','relicBurn']) if (active(statuses.enemy,tag,round)) {
    const dealt=dealDamage(statuses.enemy[tag].amount,'tick');
    const actor=tag==='poison' ? '독' : tag==='drone' ? '태엽새' : tag==='relicBurn' ? '아티팩트' : '출혈';
    const label=tag==='poison' ? '독 피해' : tag==='drone' ? '태엽새 견제' : tag==='relicBurn' ? '달군 쇠 화상' : '발톱 출혈';
    events.push({stage:6,actor,kind:'tick',label,damage:dealt});
  }
  // 지난 라운드 힐러의 재생·지연 회복
  for (const [key,entry] of Object.entries(statuses.allies)) {
    if (entry.regen?.at!==round) continue;
    const member=party.find(row=>row.key===key);
    if (member?.alive) {
      const heal=changeHp(member,entry.regen.amount);
      if (heal) events.push({stage:6,actor:state.player.name,kind:'heal',label:'이어지는 회복',target:member.name,heal});
    }
    const next={...entry};delete next.regen;statuses.allies[key]=next;
  }
  if (!victory && statuses.enemy.bomb?.at===round) {
    const dealt=dealDamage(statuses.enemy.bomb.amount,'tick');
    events.push({stage:6,actor:'카인',kind:'tick',label:'정밀 발파 폭발',damage:dealt});
    delete statuses.enemy.bomb;
  }
  if (player.acted || player.kind==='defend') {
    const me=memberOf(state.player.name);
    // 절제의 서약: 방어 태세를 취한 라운드 끝에 숨을 고른다.
    if (player.kind==='defend' && vow?.defendHealPct && me?.alive && me.maximum>0) {
      const healed=changeHp(me,Math.max(1,Math.round(me.maximum*vow.defendHealPct/100)));
      if (healed) events.push({stage:6,actor:state.player.name,kind:'heal',label:vow.name,target:me.name,heal:healed});
    }
    // 능력치 문턱 「호흡」(지혜): 방어 태세를 취한 라운드 끝의 회복.
    if (player.kind==='defend' && perks.WIS && me?.alive && me.maximum>0) {
      const healed=changeHp(me,Math.max(1,Math.round(me.maximum*perks.WIS/100)));
      if (healed) events.push({stage:6,actor:state.player.name,kind:'heal',label:STAT_PERKS.WIS.name,target:me.name,heal:healed});
    }
    // 아티팩트 「숨 고르기」: 방어 태세를 취한 라운드 끝의 회복.
    if (player.kind==='defend' && relic?.type==='breath' && me?.alive && me.maximum>0) {
      const healed=changeHp(me,Math.max(1,Math.round(me.maximum*relic.value/100)));
      if (healed) events.push({stage:6,actor:state.player.name,kind:'heal',label:relic.label,target:me.name,heal:healed});
    }
    if (player.profile?.selfHeal>0 && me?.alive) events.push({stage:6,actor:state.player.name,kind:'heal',label:'방호 회복',target:me.name,heal:changeHp(me,player.profile.selfHeal)});
    if (player.profile?.partyHeal>0) for (const member of party) if (member.alive) {
      const healed=changeHp(member,player.profile.partyHeal);
      if (healed) events.push({stage:6,actor:state.player.name,kind:'heal',label:'파티 치유',target:member.name,heal:healed});
    }
  }
  // 아티팩트 「첫비」: 라운드 끝마다 살아 있는 파티 전원이 조금씩 회복한다.
  if (relic?.type==='rain') for (const member of party) if (member.alive && member.maximum>0) {
    const healed=changeHp(member,Math.max(1,Math.round(member.maximum*relic.value/100)));
    if (healed) events.push({stage:6,actor:'아티팩트',kind:'heal',label:relic.label,target:member.name,heal:healed});
  }
  // Stage 6: 동행 동물 자동 치유 · 마력 보조 · 추가 보수
  let petMpGain=0,petCoinsGain=0;
  if (pet) {
    if (pet.family==='lap') {
      const living=party.filter(m=>m.alive && m.maximum>0).sort((a,b)=>a.current/a.maximum-b.current/b.maximum);
      const target=living[0];
      if (target) {
        const pct=pet.healPct*(player.kind==='defend' ? 1.5 : 1);
        const amt=Math.max(1,Math.round(target.maximum*pct/100));
        const heal=changeHp(target,amt);
        events.push({stage:6,actor:pet.name,kind:'pet',label:pet.actName,target:target.name,heal,...(heal===0?{note:'체력 가득'}:{})});
      }
    } else if (pet.family==='brooder') {
      let anyHealed=false;
      for (const member of party) if (member.alive && member.maximum>0) {
        const amt=Math.max(1,Math.round(member.maximum*pet.healPct/100));
        const heal=changeHp(member,amt);
        if (heal) {anyHealed=true;events.push({stage:6,actor:pet.name,kind:'pet',label:pet.actName,target:member.name,heal});}
      }
      if (!anyHealed) events.push({stage:6,actor:pet.name,kind:'pet',label:pet.actName,note:'파티 전원 체력 유지'});
    } else if (pet.family==='artisan' && pet.mpGain>0) {
      petMpGain=pet.mpGain;
      events.push({stage:6,actor:pet.name,kind:'pet',label:pet.actName,note:'MP +'+petMpGain});
    }
    if (victory && pet.coinsBonus>0) {
      petCoinsGain=pet.coinsBonus;
      events.push({stage:6,actor:pet.name,kind:'pet',label:'추가 보수',note:'동화 +'+petCoinsGain+'닢'});
    }
  }

  // Expire statuses that ended this round.
  for (const [tag,entry] of Object.entries(statuses.enemy)) if (entry.until!=null && entry.until<round+1 && tag!=='bomb') delete statuses.enemy[tag];
  for (const [tag,entry] of Object.entries(statuses.party)) if (entry.until!=null && entry.until<round+1) delete statuses.party[tag];
  for (const [name,entry] of Object.entries(statuses.allies)) {
    const next={...entry};
    if (next.pain && next.pain.until<round+1) delete next.pain;
    if (next.regen && next.regen.at<round+1) delete next.regen;
    if (!next.charged) delete next.charged;
    if (Object.keys(next).length) statuses.allies[name]=next; else delete statuses.allies[name];
  }
  if (intent.kind==='regroup') statuses.enemy.regrouped={until:null};
  if (victory) {statuses.enemy={};statuses.party={};}

  const hpAfter=Object.fromEntries(party.map(member=>[member.key,member.current]));
  const hpBefore=Object.fromEntries(ctx.party.map(member=>[member.key,member.current]));
  const nextParty=party.map(member=>({...member}));
  const nextIntent=victory ? null : roundIntent(state,{floor,site,round:round+1,enemyHp,maxHp:ctx.maxHp,statuses,party:nextParty});
  const reveal=events.some(event=>event.reveal) || (round<=2 && !site && roomPrep(state,floor)==='scout');
  const futureIntent=reveal && !victory ? roundIntent(state,{floor,site,round:round+2,enemyHp,maxHp:ctx.maxHp,statuses:{enemy:{},party:{},allies:{}},party:nextParty}) : null;
  const playerEvent=events.find(event=>event.actor===state.player.name && (event.kind==='attack' || event.kind==='skill'));
  const petResult=pet ? {id:pet.id,name:pet.name,species:pet.species,sheet:pet.sheet,family:pet.family,
    familyLabel:pet.familyLabel,actName:pet.actName,scale:pet.scale,mpGain:petMpGain,coinsGain:petCoinsGain} : null;
  return {version:ROUND_COMBAT_VERSION,floor,...(site?{site}:{}),round,phase:intent.phase,enemy:ctx.foe.name,
    ...(chosen.rows.some(row=>ctx.kits.get(row.name)?.attack)?{innateSkills:1}:{}),
    intent:{kind:intent.kind,label:intent.label,...(intent.target?{target:intent.target}:{}),...(intent.preemptive?{preemptive:true}:{}),
      ...(intent.aoe?{aoe:true}:{}),...(intent.secondary?{secondary:intent.secondary}:{}),...(intent.preemptive && slowed?{pushed:true}:{})},
    tactic:chosen.tactic,plan:chosen.rows.map(row=>({name:row.name,slot:row.slot,...(row.target?{target:row.target}:{}),...(row.combo?{combo:row.combo}:{}),...(row.auto?{auto:true}:{})})),
    ...(comboRow?{combo:comboRow.id}:{}),...(petResult?{pet:petResult}:{}),
    events:events.map(event=>({...event,...(event.stage?{stageLabel:STAGE_LABEL[event.stage]}:{})})),
    strikes,enemyHp:{before:ctx.enemyHp,after:enemyHp,max:ctx.maxHp},victory,
    playerDamage:playerEvent?.damage || 0,
    partyDamage:events.filter(event=>(event.actor!==state.player.name || event.kind==='pet') && event.damage>0 && event.kind!=='strike').reduce((sum,event)=>sum+event.damage,0),
    playerActed:Boolean(player.acted),
    hp:{before:hpBefore,after:hpAfter},gauge:{before:record.gauge||0,after:gauge},
    record:{statuses,companionReady,companionUses,gauge,tactic:chosen.tactic},
    ...(nextIntent?{nextIntent:{kind:nextIntent.kind,label:nextIntent.label,...(nextIntent.target?{target:nextIntent.target}:{})}}:{}),
    ...(futureIntent?{futureIntent:{kind:futureIntent.kind,label:futureIntent.label}}:{})};
}

// ---------------------------------------------------------------- apply

export function checkCombatRound(state,round) {
  const target=activeCombatTarget(state);
  if (!target || (target.site ?? target.floor)!==(round.site ?? round.floor) || target.floor!==round.floor || target.hp!==round.enemyHp.before || target.maxHp!==round.enemyHp.max) throw Error('적의 상태가 바뀌었어. 현재 체력을 확인해 줘.');
  const pool=playResource(state,'hp');
  if (pool.current!==round.hp.before[NAME_PLAYER]) throw Error('등반자의 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  for (const [name,hp] of Object.entries(round.hp.before)) {
    if (name===NAME_PLAYER) continue;
    if (companionHealth(state,name)?.current!==hp) throw Error('동료의 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  }
}

// HP effects of the round. Enemy HP and completion follow the action receipt.
export function applyCombatRoundEffects(state,round) {
  if (!round) return;
  // 마력 순환: 3라운드마다 1칸. 이전 대기 응답은 당시의 MP +2를 유지한다.
  const meal=mealCombatEffects(state,round.round);
  if (meal.mana) changePlayResource(state,'mp',meal.mana);
  if (round.pet?.mpGain>0) changePlayResource(state,'mp',round.pet.mpGain);
  if (round.pet?.coinsGain>0 && state.field && Number.isSafeInteger((state.field.coins ?? 0)+round.pet.coinsGain)) {
    state.field.coins=(state.field.coins ?? 0)+round.pet.coinsGain;
  }
  spendMealOnRound(state,round.round);
  const pool=playResource(state,'hp');
  const delta=round.hp.after[NAME_PLAYER]-round.hp.before[NAME_PLAYER];
  if (delta && pool.current!=null) changePlayResource(state,'hp',delta);
  for (const [name,after] of Object.entries(round.hp.after)) {
    if (name===NAME_PLAYER) continue;
    const change=after-round.hp.before[name];
    if (change) changeCompanionHp(state,name,change);
  }
  if (round.site || state.tower.clearedFloors.includes(round.floor)) return;
  if (!round.victory && round.enemyHp.after>0 && round.enemyHp.after<round.enemyHp.max) state.tower.enemyHp={...state.tower.enemyHp,[round.floor]:round.enemyHp.after};
  else if (!round.victory && round.enemyHp.after>=round.enemyHp.max) {
    const enemyHp={...state.tower.enemyHp};delete enemyHp[round.floor];state.tower.enemyHp=enemyHp;
  }
}

export function roundRecordAfter(previous,round,state) {
  return {...previous,statuses:structuredClone(round.record.statuses),companionReady:{...round.record.companionReady},
    companionUses:{...round.record.companionUses},gauge:round.record.gauge,tactic:round.record.tactic};
}

export function roundEvidence(round) {
  const kinds={protect:'protection',taunt:'protection',absorb:'protection',guard:'protection',shield:'protection',evade:'protection',
    status:'research',terrain:'research',mark:'research',heal:'healing',react:'healing',regen:'healing'};
  const rows=[];
  for (const entry of round.plan || []) {
    if (!['role','ability'].includes(entry.slot)) continue;
    const skill=entry.slot==='role' ? companionKit(entry.name).roleSkill : companionKit(entry.name).ability;
    const kind=kinds[skill?.effect.type];
    if (kind) rows.push({name:entry.name,kind});
  }
  return rows;
}

// ---------------------------------------------------------------- drafts

export function setCombatPlanDraft(state,name,choice) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  const ctx=roundContext(state);
  if (!ctx) return {ok:false,state,reason:'교전 중인 적이 없습니다.'};
  const member=ctx.party.find(row=>row.kind==='companion' && row.name===name);
  if (!member) return {ok:false,state,reason:'이 전투에 참가한 동료가 아닙니다.'};
  if (relationBlocks(state,name,ctx.affinities)) return {ok:false,state,reason:'협력을 받아들이지 않는 관계라 직접 지시할 수 없습니다.'};
  const slot=choice?.slot || 'auto';
  if (!['auto','attack','defend','role','ability'].includes(slot)) return {ok:false,state,reason:'지원하지 않는 행동입니다.'};
  const next={...state,ui:{...state.ui,combatPlan:{...(plain(state.ui?.combatPlan)?state.ui.combatPlan:{})}}};
  if (slot==='auto') {delete next.ui.combatPlan[name];return {ok:true,state:next};}
  if (!member.alive) return {ok:false,state,reason:'행동 불능인 동료입니다.'};
  const status=slotState(ctx,name,slot);
  const target=effectNeedsTarget(status.skill) ? (choice.target ?? defaultTarget(ctx,name,status.skill)) : null;
  const blocked=status.blocked || targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target);
  if (blocked) return {ok:false,state,reason:blocked};
  next.ui.combatPlan[name]={slot,...(target?{target}:{})};
  if (next.ui.combatCombo && COMBO_SKILLS.find(row=>row.id===next.ui.combatCombo)?.pair.includes(name)) delete next.ui.combatCombo;
  return {ok:true,state:next};
}

export function setCombatTacticDraft(state,tactic) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  if (!COMBAT_TACTICS[tactic]) return {ok:false,state,reason:'공세·균형·수비 중에서 골라 주세요.'};
  return {ok:true,state:{...state,ui:{...state.ui,combatTactic:tactic}}};
}

export function setCombatComboDraft(state,id) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  const next={...state,ui:{...state.ui}};
  if (!id) {delete next.ui.combatCombo;return {ok:true,state:next};}
  const ctx=roundContext(state);
  const combo=ctx && comboChoices(ctx).find(row=>row.id===id);
  if (!combo) return {ok:false,state,reason:'지금 쓸 수 없는 협동 기술입니다.'};
  if (combo.blocked) return {ok:false,state,reason:combo.blocked};
  next.ui.combatCombo=id;
  if (plain(next.ui.combatPlan)) {next.ui.combatPlan={...next.ui.combatPlan};for (const name of combo.pair) delete next.ui.combatPlan[name];}
  return {ok:true,state:next};
}

export function clearCombatDrafts(state) {
  if (!state?.ui) return;
  delete state.ui.combatPlan;delete state.ui.combatCombo;delete state.ui.combatTactic;
}

// ---------------------------------------------------------------- view

export function combatRoundView(state) {
  const ctx=roundContext(state);
  if (!ctx) return null;
  const plan=companionPlan(state,ctx);
  const rows=ctx.party.filter(member=>member.kind==='companion').map(member=>{
    const name=member.name,kit=ctx.kits.get(name),chosen=plan.rows.find(row=>row.name===name);
    const unwilling=relationBlocks(state,name,ctx.affinities),grown=npcGrowthPower(state,name);
    const slots=['attack','defend','role','ability'].map(slot=>{
      const status=slotState(ctx,name,slot);
      const skill=status.skill;
      const target=effectNeedsTarget(skill) ? (chosen?.slot===slot && chosen.target ? chosen.target : defaultTarget(ctx,name,skill)) : null;
      const blocked=!member.alive ? '행동 불능' : unwilling ? '협력을 받아들이지 않는 관계' :
        status.blocked || targetBlock(ctx,name,skill,target) || costBlock(ctx,name,skill,target);
      const note=growthNote(skill?.effect,grown,slot);
      return {slot,label:skill?.name || SLOT_LABEL[slot],slotLabel:SLOT_LABEL[slot],text:(skill?.text || (slot==='attack' ? '적에게 공격한다.' : slot==='defend' ? '이번 라운드 자신이 받는 피해 −50%.' : ''))+(note ? ' ('+note+')' : ''),
        blocked,...(status.remaining?{remaining:status.remaining}:{}),...(target?{target}:{}),...(skill?.target?{targetKind:skill.target}:{})};
    }).filter(row=>row.slot==='attack' || row.slot==='defend' || kit[row.slot==='role'?'roleSkill':'ability']);
    const eqMap=companionEquippedMap(state,name);
    const equippedCount=eqMap ? Object.values(eqMap).filter(Boolean).length : 0;
    const gearNotes=[
      grown.equip?.VIT ? 'HP +'+(3*grown.equip.VIT)+' · 방어 +'+grown.armor : '',
      grown.flatDamage ? '공격 +'+(2*(grown.equip?.attack || 0))+'% (직접 +'+grown.flatDamage+')' : '',
      grown.equip?.WIS ? '회복 +'+(2*grown.equip.WIS)+'%'+(grown.flatHeal ? ' (+'+grown.flatHeal+')' : '') : '',
      grown.equip?.DEX || grown.equip?.LUK ? '속도 반영' : '',
    ].filter(Boolean).join(' · ');
    return {name,role:kit.role,roleLabel:kit.roleLabel ?? COMPANION_ROLES[kit.role]?.label,hp:member.current,maxHp:member.maximum,alive:member.alive,unwilling,
      equippedCount,gearNotes,
      chosen:chosen ? {slot:chosen.slot,label:chosen.slot==='combo' ? COMBO_SKILLS.find(row=>row.id===chosen.combo)?.name : chosen.slot==='down' ? '행동 불능' :
        (skillForSlot(kit,chosen.slot)?.name || SLOT_LABEL[chosen.slot]),auto:Boolean(chosen.auto),...(chosen.target?{target:chosen.target}:{})} : null,
      slots,manual:Boolean(state.ui?.combatPlan?.[name])};
  });
  const statusLabels={expose:'노출',slow:'둔화',bind:'속박',read:'간파',seal:'봉인',poison:'중독',drone:'태엽새',petDot:'출혈',stun:'기절',terrain:'지형 무력화',mark:'기록',bomb:'폭약'};
  const enemyStatuses=Object.entries(ctx.statuses.enemy).filter(([tag,entry])=>statusLabels[tag] && (tag==='bomb' || active(ctx.statuses.enemy,tag,ctx.round)))
    .map(([tag,entry])=>statusLabels[tag]+(entry.stacks?' '+entry.stacks:'')+(tag==='bomb'?' (이번 라운드 끝 폭발)':''));
  return {floor:ctx.floor,...(ctx.site?{site:ctx.site}:{}),round:ctx.round,enemy:ctx.foe.name,enemyHp:ctx.enemyHp,maxHp:ctx.maxHp,intent:ctx.intent,
    ...(ctx.zone?{zoneModifier:{id:ctx.zone.id,name:ctx.zone.name,text:ctx.zone.text}}:{}),
    phase:ctx.intent.phase,gauge:ctx.record.gauge||0,tactic:plan.tactic,tactics:COMBAT_TACTICS,members:rows,combos:plan.combos,
    combo:plan.combo,order:ctx.order,enemyStatuses,shield:active(ctx.statuses.party,'shield',ctx.round)?ctx.statuses.party.shield.pct:0,
    ...(ctx.pet?{pet:{id:ctx.pet.id,name:ctx.pet.name,species:ctx.pet.species,sheet:ctx.pet.sheet,family:ctx.pet.family,
      familyLabel:ctx.pet.familyLabel,role:ctx.pet.role,actName:ctx.pet.actName,bondStage:ctx.pet.bondStage,
      cozyScore:ctx.pet.cozyScore,cozyLabel:ctx.pet.cozyLabel,cozyBonusPct:ctx.pet.cozyBonusPct,
      happy:ctx.pet.happy,scale:ctx.pet.scale,summary:ctx.pet.summary,tokens:ctx.pet.tokens}}:{})};
}

export function roundSummary(round) {
  return roundEventLines(round).join(' / ');
}

export function roundEventLines(round) {
  if (!round) return [];
  const lines=round.events.filter(event=>event.kind!=='gauge' && event.kind!=='idle').map(event=>{
    const bits=[event.actor+' · '+event.label];
    if (event.kind==='strike') bits.push('→ '+event.target+' 피해 '+event.damage+(event.note?' ('+event.note+')':''));
    else {
      if (event.damage) bits.push('피해 '+event.damage);
      if (event.heal) bits.push((event.target?event.target+' ':'')+'HP +'+event.heal);
      if (event.cost) bits.push('대가 HP −'+event.cost);
      if (event.target && !event.heal && event.kind!=='strike') bits.push('대상 '+event.target);
      if (event.note) bits.push(event.note);
      if (event.kind==='skipped') bits.push('(행동 못 함)');
    }
    return bits.join(' ');
  });
  return lines;
}
