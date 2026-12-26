import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,getJobView,learnJob,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {playResource} from '../dist/game/play-resources.js';
import {combatDamageProfile,combatRecoveryAction,combatSkillProfiles,partyCombatSupport,validStagedCombat} from '../dist/game/expedition-combat.js';
import {learnedCombatSkills,setCombatLoadout} from '../dist/game/combat-rules.js';
import {buildCombatRound} from '../dist/game/combat-round.js';
import {isPlayerPrivateEntry} from '../dist/game/scene-memory.js';
import {BRANCH_TRAITS,healerGuardSpec,roleSpec} from '../dist/game/skill-roles.js';
import {branchTraitView,chooseBranchTrait,traitBlocked,TRAIT_REST_MINUTES} from '../dist/game/branch-traits.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {switchJob} from '../dist/game/job-system.js';

const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

function climber(path,{floor=40,level=80,hp=200,allocation={STR:20,VIT:10,WIS:20,INT:10,DEX:10},party=[]}={}) {
  let state=createGame({name:'특성 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp,maxHp:hp,mp:40,maxMp:40}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  // 이 파일은 구역 변조 없이 계산을 견준다. 변조는 tests/zone-modifiers.mjs가 따로 본다.
  state.tower.zoneModifierStart=21;
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  for (const [stat,amount] of Object.entries(allocation)) {
    const result=investStat(state,stat,state.field.revision,amount);assert.ok(result.ok,result.reason);state=result.state;
  }
  for (const id of path) {const result=advanceJobWithExam(state,id);assert.ok(result.ok,result.reason);state=result.state;}
  const ids=learnedCombatSkills(state).map(row=>row.id).slice(-3);
  const loaded=setCombatLoadout(state,ids);assert.ok(loaded.ok,loaded.reason);state=loaded.state;
  for (const name of party) changeParty(state,'join',name);
  validateRecord(state);
  return state;
}


function chosen(state,branch,id) {
  const result=chooseBranchTrait(state,branch,id);
  assert.ok(result.ok,result.reason);
  validateRecord(result.state);
  return result.state;
}
function take(state,suffix) {
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene),'대기 장면의 라운드가 그대로 다시 계산되어야 한다');
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  return loaded;
}
const skillOf=(state,id)=>combatSkillProfiles(state).find(row=>row.skillId===id && row.mode==='standard');
const bare=state=>({...state,legacyStatPerks:true});
const useSkill=(state,id)=>{const profile=skillOf(state,id);return buildCombatRound(bare(state),{kind:'skill',profile,base:profile.baseDamage,label:profile.name});};
const taken=(round,name)=>round.strikes.filter(row=>row.target.name===name).reduce((sum,row)=>sum+row.damage,0);

test('역할군마다 특성 둘, 서른 갈래 모두 고를 특성이 있다',()=>{
  assert.deepEqual(Object.keys(BRANCH_TRAITS).sort(),['dealer','healer','support','tank']);
  for (const rows of Object.values(BRANCH_TRAITS)) assert.equal(rows.length,2);
  let branches=0;
  for (const job of JOB_CATALOG) for (const branch of job.branches) {
    branches++;
    assert.equal(BRANCH_TRAITS[branch.skill.combat.role].length,2,branch.id);
  }
  assert.equal(branches,30);
});

test('특성이 없으면 역할 값이 예전과 같고, 다른 역할의 특성은 붙지 않는다',()=>{
  const plain=roleSpec({role:'dealer',style:'snipe'},3);
  assert.equal(plain.mult,2.2);
  assert.equal(plain.trait,undefined);
  assert.deepEqual(roleSpec({role:'dealer',style:'snipe'},3,{trait:'wall'}),plain);
  assert.equal(roleSpec({role:'tank',style:'protect'},3).guardCut,0.5);
});

test('특성 값: 딜러 · 탱커 · 힐러 · 보조',()=>{
  const burst=roleSpec({role:'dealer',style:'charge'},3,{trait:'burst'});
  assert.equal(burst.mult,2.45);assert.equal(burst.staggers,false);assert.equal(burst.interrupts,true);
  const flowCharge=roleSpec({role:'dealer',style:'charge'},3,{trait:'flow'});
  assert.equal(flowCharge.mult,2);assert.equal(flowCharge.staggerCut,0.75);
  assert.equal(roleSpec({role:'dealer',style:'snipe'},3,{trait:'flow'}).effect.mult,1.45);
  assert.equal(roleSpec({role:'dealer',style:'assassin'},3,{trait:'flow'}).effect.mult,1.75);
  assert.equal(roleSpec({role:'dealer',style:'breaker'},3,{trait:'flow'}).effect.mult,1.45);
  assert.deepEqual(roleSpec({role:'dealer',style:'grapple'},3,{trait:'flow'}).effect,{type:'status',tag:'bind',pct:25,turns:2});
  assert.equal(roleSpec({role:'dealer',style:'drone'},3,{trait:'flow'}).effect.scale,0.5);
  assert.equal(roleSpec({role:'dealer',style:'arcane'},3,{trait:'flow'}).staggerCut,0.5);

  const wall=roleSpec({role:'tank',style:'protect'},3,{trait:'wall'}),thorn=roleSpec({role:'tank',style:'protect'},3,{trait:'thorn'});
  assert.equal(wall.guardCut,0.6);assert.equal(wall.mult,1);
  assert.equal(thorn.guardCut,0.35);assert.equal(thorn.mult,1.6);

  assert.equal(roleSpec({role:'healer',style:'heal'},3,{trait:'mercy'}).healPct,38);
  assert.equal(roleSpec({role:'healer',style:'heal'},3,{trait:'smite'}).healPct,25);
  assert.equal(healerGuardSpec(3,{trait:'mercy'}).mult,1.3);
  assert.equal(healerGuardSpec(3,{trait:'smite'}).mult,2);
  assert.equal(healerGuardSpec(3,{trait:'smite'}).effect.pct,40);
  assert.equal(healerGuardSpec(3).effect.pct,25);

  const lead=(style)=>roleSpec({role:'support',style},3,{trait:'lead'}),strike=(style)=>roleSpec({role:'support',style},3,{trait:'strike'});
  assert.equal(lead('rally').mult,1.2);assert.equal(lead('rally').effect.mult,2);
  assert.equal(strike('rally').mult,1.9);assert.equal(strike('rally').effect.mult,1.5);
  assert.equal(lead('expose').effect.turns,3);assert.equal(strike('expose').effect.turns,1);
  assert.equal(lead('gauge').effect.amount,40);assert.equal(strike('gauge').effect.amount,20);
  assert.equal(lead('poison').effect.scale,0.55);assert.equal(strike('poison').effect.scale,0.3);
  assert.equal(lead('supply').effect.amount,20);assert.equal(strike('supply').effect.mult,1.15);
});

test('고르기: 전직한 갈래에서만, 바꾸려면 모험 시간 30일',()=>{
  const novice=climber(['swordsman']);
  assert.equal(branchTraitView(novice),null);
  assert.match(traitBlocked(novice,'duelist','burst'),/전직한 갈래/);

  let state=climber(['swordsman','duelist','duelist-50']);
  const view=branchTraitView(state);
  assert.equal(view.role,'dealer');
  assert.deepEqual(view.rows.map(row=>[row.id,row.canTake]),[['burst',true],['flow',true]]);
  assert.match(traitBlocked(state,'duelist','wall'),/고를 수 없는 특성/);
  state=chosen(state,'duelist','burst');
  assert.deepEqual(state.career.traits,{duelist:{id:'burst',since:state.clock.elapsedMinutes}});
  assert.deepEqual(state.log.at(-1).branchTrait,{branch:'duelist',id:'burst'});
  assert.match(traitBlocked(state,'duelist','burst'),/이미 고른/);
  assert.match(traitBlocked(state,'duelist','flow'),/30일 뒤/);
  state.clock.elapsedMinutes+=TRAIT_REST_MINUTES;
  state=chosen(state,'duelist','flow');
  assert.equal(state.career.traits.duelist.id,'flow');

  const waiting={...climber(['swordsman','duelist']),pendingReply:{id:'x'}};
  assert.match(traitBlocked(waiting,'duelist','burst'),/진행 중인 장면/);
  const fighting=take(climber(['swordsman','duelist','duelist-50']),'attack-melee');
  assert.match(traitBlocked(fighting,'duelist','burst'),/교전 중/);

  const broken=chosen(climber(['swordsman','duelist']),'duelist','burst');
  broken.career.traits.duelist.id='wall';
  assert.throws(()=>validateRecord(broken));
  const stray=climber(['swordsman','duelist']);
  stray.career.traits={paladin:{id:'wall',since:0}};
  assert.throws(()=>validateRecord(stray),'배우지 않은 갈래의 특성은 저장되지 않는다');
});

test('전투: 한 점 돌파는 세지만 반격을 그대로 맞고, 흐름 타기는 약하지만 덜 맞는다',()=>{
  const plain=climber(['swordsman','duelist','duelist-50']);
  const burst=chosen(plain,'duelist','burst'),flow=chosen(plain,'duelist','flow');
  const base=combatDamageProfile(plain).find(row=>row.id==='melee').baseDamage;
  const affinity=skillOf(plain,'duelist-50').affinity||1;
  assert.equal(skillOf(plain,'duelist-50').baseDamage,Math.round(base*2.2*affinity));
  assert.equal(skillOf(burst,'duelist-50').baseDamage,Math.round(base*2.45*affinity));
  assert.equal(skillOf(flow,'duelist-50').baseDamage,Math.round(base*2*affinity));
  assert.equal(skillOf(burst,'duelist-50').trait,'burst');
  // 기본직 기술에는 붙지 않는다.
  assert.equal(skillOf(burst,'swordsman-15')?.baseDamage,skillOf(plain,'swordsman-15')?.baseDamage);
  const name=plain.player.name;
  const hit=state=>taken(useSkill(state,'duelist-50'),name);
  assert.ok(hit(burst)>hit(plain),'한 점 돌파는 반격 경감이 없다');
  assert.ok(hit(flow)<hit(plain),'흐름 타기는 반격을 더 줄인다');
  // 대기 장면으로 넘겨도 같은 값이 다시 계산된다.
  take(burst,'combat-skill-duelist-50-standard');
});

test('전투: 탱커의 버팀목과 되받아치기는 받는 피해와 주는 피해를 맞바꾼다',()=>{
  const plain=climber(['knight','paladin','paladin-50']);
  const wall=chosen(plain,'paladin','wall'),thorn=chosen(plain,'paladin','thorn');
  const name=plain.player.name;
  const round=state=>useSkill(state,'paladin-50');
  assert.ok(taken(round(wall),name)<taken(round(plain),name));
  assert.ok(taken(round(thorn),name)>taken(round(plain),name));
  assert.ok(round(thorn).playerDamage>round(plain).playerDamage);
  assert.ok(round(wall).playerDamage<round(plain).playerDamage);
});

test('곁기술은 그 기술이 속한 갈래의 특성을 따른다',()=>{
  let state=climber(['swordsman','duelist','duelist-50'],{level:120});
  const learned=learnJob(state,'knight',{fromQuest:true});
  assert.ok(learned.ok,learned.reason);
  state=learned.state;
  // 기사로는 아직 전직 전이라 고를 갈래가 없다. 검사로 돌아가 듀얼리스트 특성을 고른다.
  assert.equal(branchTraitView(state),null);
  const back=switchJob(state,'swordsman');
  assert.ok(back.ok,back.reason);
  state=chosen(back.state,'duelist','burst');
  const again=switchJob(state,'knight');
  assert.ok(again.ok,again.reason);
  state=again.state;
  validateRecord(state);
  assert.equal(state.career.traits.duelist.id,'burst','직업을 바꿔도 특성은 남는다');
  const cross=learnedCombatSkills(state).find(row=>row.id==='duelist-50');
  assert.ok(cross.cross);
  const loaded=setCombatLoadout(state,['duelist-50']);
  assert.ok(loaded.ok,loaded.reason);
  assert.equal(skillOf(loaded.state,'duelist-50').trait,'burst');
});
