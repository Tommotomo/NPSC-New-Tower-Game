import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {changePlayResource,playResource} from '../dist/game/play-resources.js';
import {combatDamageProfile,combatSkillProfiles,validStagedCombat} from '../dist/game/expedition-combat.js';
import {learnedCombatSkills,setCombatLoadout} from '../dist/game/combat-rules.js';
import {buildCombatRound} from '../dist/game/combat-round.js';
import {STAT_PERKS,STAT_PERK_VERSION,statPerks,statPerkText,statPerkValue} from '../dist/game/stat-perks.js';
import {statEffectRows} from '../dist/game/stat-effects.js';

const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

function climber({path=['swordsman','duelist','duelist-50'],floor=40,level=80,hp=200,party=[],stats={STR:20}}={}) {
  let state=createGame({name:'문턱 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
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
  for (const [key,amount] of Object.entries(stats)) {const result=investStat(state,key,state.field.revision,amount);assert.ok(result.ok,result.reason);state=result.state;}
  for (const id of path) {const step=advanceJobWithExam(state,id);assert.ok(step.ok,step.reason);state=step.state;}
  const loaded=setCombatLoadout(state,learnedCombatSkills(state).map(row=>row.id).slice(-3));assert.ok(loaded.ok,loaded.reason);state=loaded.state;
  for (const name of party) changeParty(state,'join',name);
  validateRecord(state);
  return state;
}


const off=state=>({...state,legacyStatPerks:true});
const attack=(state,kind='melee')=>{
  const profile=combatDamageProfile(state).find(row=>row.id===kind);
  return buildCombatRound(state,{kind:'attack',profile,base:profile.playerDamage,label:profile.label});
};
const useSkill=(state,id)=>{
  const profile=combatSkillProfiles(state).find(row=>row.mode==='standard' && row.skillId===id);
  return buildCombatRound(state,{kind:'skill',profile,base:profile.baseDamage,label:profile.name});
};
const defend=state=>buildCombatRound(state,{kind:'defend',label:'방어 태세'});
const taken=(round,name)=>round.strikes.filter(row=>row.target.name===name).reduce((sum,row)=>sum+row.damage,0);
const act=(state,suffix)=>{
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  finishScene(state,state.pendingReply.id);
  return state;
};
const near=(a,b,slack=1)=>Math.abs(a-b)<=slack;

test('여섯 능력치가 구간마다 한 단계씩 오르는 전투 효과를 갖는다',()=>{
  assert.deepEqual(Object.keys(STAT_PERKS).sort(),['DEX','INT','LUK','STR','VIT','WIS']);
  assert.deepEqual([0,1,2,3,4,5].map(tier=>statPerkValue('STR',tier)),[0,6,12,18,24,24]);
  assert.equal(statPerkValue('VIT',-1),0);
  assert.equal(statPerkText('LUK',0),'');
  assert.match(statPerkText('DEX',2),/기민 · .*−16%/);
  // 기본 10(구간 0)에 힘만 20 올린 등반자: 힘 30은 둘째 구간.
  const state=climber();
  assert.deepEqual(statPerks(state),{STR:12,DEX:0,INT:0,VIT:0,WIS:0,LUK:0});
  assert.deepEqual(statPerks(off(state)),{STR:0,DEX:0,INT:0,VIT:0,WIS:0,LUK:0});
  const rows=new Map(statEffectRows(state,'STR').map(row=>[row.key,row]));
  assert.ok(rows.get('STR').now.some(text=>/밀어붙이기 · 기본 공격 피해 \+12%/.test(text)));
  assert.ok(rows.get('DEX').gains.some(text=>/기민/.test(text)),'다음 구간에 생기는 효과로 보인다');
});

test('힘 「밀어붙이기」는 기본 공격에만, 행운 「요행」은 세 라운드마다 붙는다',()=>{
  const strong=climber();
  assert.ok(near(attack(strong).playerDamage,attack(off(strong)).playerDamage*1.12));
  assert.equal(useSkill(strong,'duelist-50').playerDamage,useSkill(off(strong),'duelist-50').playerDamage);

  const lucky=climber({stats:{STR:4,LUK:20},hp:600,floor:60,level:100});
  assert.equal(statPerks(lucky).LUK,20);
  assert.equal(statPerks(lucky).STR,0);
  assert.equal(attack(lucky).playerDamage,attack(off(lucky)).playerDamage,'1라운드에는 붙지 않는다');
  act(lucky,'combat-defend');act(lucky,'combat-defend');
  const third=attack(lucky);
  assert.equal(third.round,3);
  assert.ok(third.events.some(event=>event.kind==='stat' && /요행/.test(event.label)));
  assert.ok(near(third.playerDamage,attack(off(lucky)).playerDamage*1.2));
});

test('체력 「맷집」과 지혜 「호흡」은 버티는 쪽을 돕는다',()=>{
  const tough=climber({stats:{STR:5,VIT:40}});
  assert.equal(statPerks(tough).VIT,9);
  const name=tough.player.name;
  const before=taken(attack(off(tough)),name),after=taken(attack(tough),name);
  assert.ok(before>0 && after<before && near(after,before*0.91,1));

  const calm=climber({stats:{STR:5,WIS:20}});
  const pool=playResource(calm,'hp');
  changePlayResource(calm,'hp',Math.round(pool.maximum*0.5)-pool.current);
  const heal=defend(calm).events.find(event=>event.label==='호흡');
  assert.equal(heal.heal,Math.round(playResource(calm,'hp').maximum*0.04));
  assert.ok(!defend(off(calm)).events.some(event=>event.label==='호흡'));
  assert.ok(!attack(calm).events.some(event=>event.label==='호흡'));
});

test('민첩 「기민」은 등반자를 노린 선제 행동에만 붙는다',()=>{
  // 70층 첫 라운드는 돌진(선제)이다.
  const quick=climber({floor:70,level:110,hp:900,stats:{STR:5,DEX:20}});
  assert.equal(statPerks(quick).DEX,16);
  const on=defend(quick),no=defend(off(quick));
  assert.equal(on.intent.preemptive,true);
  const name=quick.player.name;
  assert.ok(taken(on,name)<taken(no,name));
  // 40층 첫 라운드는 선제가 아니라서 그대로다.
  const slow=climber({floor:40,stats:{STR:5,DEX:20}});
  assert.notEqual(defend(slow).intent.preemptive,true);
  assert.equal(taken(defend(slow),slow.player.name),taken(defend(off(slow)),slow.player.name));
});

test('지능 「간파」는 노출된 적에게만 붙는다',()=>{
  const seer=climber({path:['spiritualist','astrologer','astrologer-50'],stats:{DEX:5,INT:20},hp:600,floor:60,level:100});
  assert.equal(statPerks(seer).INT,10);
  const first=attack(seer,'precision');
  assert.ok(!first.events.some(event=>/노출 추가/.test(event.note || '')));
  act(seer,'combat-skill-astrologer-50-standard');
  const next=attack(seer,'precision'),plain=attack(off(seer),'precision');
  assert.ok(next.events.some(event=>event.note==='노출 추가 +10%'),'노출이 이어지는 라운드에 붙는다');
  assert.ok(next.playerDamage>plain.playerDamage);
});

test('대기 장면: 문턱을 넣은 교환은 그대로 다시 계산되고, 표시 없는 예전 교환은 문턱 없이 맞춰 본다',()=>{
  const state=climber();
  advanceScene(state,{kind:'discover',discovery:state.place+'-attack-melee',expectedTurn:state.turn},true);
  const scene=state.pendingReply.scene;
  assert.equal(scene.log.find(line=>line.combatHit).combatHit.exchange.statPerks,STAT_PERK_VERSION);
  assert.ok(validStagedCombat(state,scene));
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);

  const old=off(climber());
  advanceScene(old,{kind:'discover',discovery:old.place+'-attack-melee',expectedTurn:old.turn},true);
  const stale=old.pendingReply.scene;
  assert.equal(stale.log.find(line=>line.combatHit).combatHit.exchange.statPerks,undefined);
  const now={...old};delete now.legacyStatPerks;
  assert.ok(validStagedCombat(now,stale),'예전 교환은 문턱 없이 다시 맞춰져야 한다');
});
