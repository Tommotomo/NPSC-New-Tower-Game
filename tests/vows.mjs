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
import {breakVow,takeVow,vowBlocked,vowEffects,vowRestRemaining,vowView,VOWS} from '../dist/game/vows.js';
import {validVowRecord,VOW_REST_MINUTES} from '../dist/game/vow-data.js';

const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

function climber(path,{floor=40,level=80,hp=200,allocation={STR:20,VIT:10,WIS:20,INT:10,DEX:10},party=[]}={}) {
  let state=createGame({name:'서약 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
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

function vowed(state,id) {
  const result=takeVow(state,id);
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

// 서약·아티팩트·특성만 견주도록, 계산을 직접 부르는 도우미는 능력치 전투 문턱을 끈 기록(legacyStatPerks)을 쓴다.
const bare=state=>({...state,legacyStatPerks:true});
const attackRound=state=>{
  const profile=combatDamageProfile(state).find(row=>row.id==='melee');
  return buildCombatRound(bare(state),{kind:'attack',profile,base:profile.playerDamage,label:profile.label});
};
const strikeOn=(round,name)=>round.strikes.filter(row=>row.target.name===name).reduce((sum,row)=>sum+row.damage,0);

test('서약 다섯 가지는 제약과 보상을 한 쌍씩 가진다',()=>{
  assert.deepEqual(VOWS.map(row=>row.id),['solo','single','vanguard','command','ascetic']);
  for (const row of VOWS) {
    assert.ok(row.name.endsWith('의 서약') && row.limit && row.reward && row.line,row.id);
  }
  assert.equal(vowEffects(null).playerDamagePct,0);
  assert.equal(vowEffects({vow:{id:'vanguard',since:0}}).takenPct,30);
  assert.equal(vowEffects({vow:{id:null,last:'vanguard',brokenAt:0}}).takenPct,0);
});

test('서약이 없는 기록은 예전과 같은 라운드를 만든다',()=>{
  const state=climber(['swordsman','duelist','duelist-50'],{party:['사현서']});
  assert.equal(state.career.vow,undefined);
  const round=attackRound(state);
  assert.ok(!round.events.some(event=>event.kind==='vow'));
  assert.ok(round.plan.some(row=>row.name==='사현서'));
});

test('맺기와 내려놓기: 한 번에 하나, 내려놓으면 모험 시간 30일을 기다린다',()=>{
  let state=climber(['swordsman','duelist','duelist-50']);
  const revision=state.field.revision;
  state=vowed(state,'vanguard');
  assert.deepEqual(state.career.vow,{id:'vanguard',since:state.clock.elapsedMinutes});
  assert.equal(state.field.revision,revision+1);
  const line=state.log.at(-1);
  assert.deepEqual(line.vow,{action:'take',id:'vanguard'});
  assert.ok(isPlayerPrivateEntry(line),'서약 영수증은 인물 기억에 넣지 않는다');
  assert.match(vowBlocked(state,'solo'),/먼저 내려놓아야/);
  assert.match(vowBlocked(state,'vanguard'),/이미 맺은/);

  const broken=breakVow(state);
  assert.ok(broken.ok,broken.reason);
  state=broken.state;
  validateRecord(state);
  assert.equal(state.career.vow.id,null);
  assert.equal(state.career.vow.last,'vanguard');
  assert.equal(vowRestRemaining(state),VOW_REST_MINUTES);
  assert.match(vowBlocked(state,'solo'),/30일 뒤/);
  assert.equal(vowView(state).rows.every(row=>!row.canTake),true);
  assert.equal(breakVow(state).ok,false);

  state.clock.elapsedMinutes+=VOW_REST_MINUTES;
  assert.equal(vowBlocked(state,'solo'),'');
  state=vowed(state,'solo');
  assert.equal(state.career.vow.id,'solo');
});

test('교전 중과 장면 대기 중에는 서약을 바꾸지 못한다',()=>{
  let state=climber(['swordsman','duelist','duelist-50']);
  const waiting={...state,pendingReply:{id:'x'}};
  assert.match(vowBlocked(waiting,'vanguard'),/진행 중인 장면/);
  state=take(state,'attack-melee');
  assert.match(vowBlocked(state,'vanguard'),/교전 중/);
  assert.equal(takeVow(state,'vanguard').ok,false);
  const stale=takeVow(climber(['swordsman']),'vanguard',-1);
  assert.equal(stale.ok,false);
});

test('저장 검증: 모양이 어긋난 서약 기록은 불러오지 않는다',()=>{
  assert.ok(validVowRecord(undefined));
  assert.ok(validVowRecord({id:'solo',since:0}));
  assert.ok(validVowRecord({id:null,last:'solo',brokenAt:10}));
  assert.ok(!validVowRecord({id:'nope',since:0}));
  assert.ok(!validVowRecord({id:'solo'}));
  assert.ok(!validVowRecord({id:'solo',since:0,extra:1}));
  assert.ok(!validVowRecord({id:null,last:'solo'}));
  assert.ok(!validVowRecord({id:'single',since:0},2),'직업 둘과 외길의 서약은 함께 저장되지 않는다');
  const state=vowed(climber(['swordsman']),'solo');
  state.career.vow.since=-1;
  assert.throws(()=>validateRecord(state));
});

test('선봉의 서약: 등반자 피해 +25%, 받는 피해 +30%, 방어 태세 막힘',()=>{
  const plain=climber(['swordsman','duelist','duelist-50']);
  const sworn=vowed(plain,'vanguard');
  const before=attackRound(plain),after=attackRound(sworn);
  assert.equal(after.playerDamage,Math.max(1,Math.round(before.playerDamage*1.25)));
  const name=plain.player.name;
  assert.ok(strikeOn(before,name)>0,'비교할 반격이 있어야 한다');
  assert.ok(strikeOn(after,name)>strikeOn(before,name));
  assert.ok(Math.abs(strikeOn(after,name)-strikeOn(before,name)*1.3)<=2);
  assert.ok(after.events.some(event=>event.kind==='vow' && /선봉의 서약/.test(event.label)));
  // 방어 태세는 까닭과 함께 막힌다. 서약이 없으면 그대로 고를 수 있다.
  assert.throws(()=>advanceScene(structuredClone(sworn),{kind:'discover',discovery:sworn.place+'-combat-defend',expectedTurn:sworn.turn},true),/선봉의 서약/);
  const free=structuredClone(plain);
  advanceScene(free,{kind:'discover',discovery:free.place+'-combat-defend',expectedTurn:free.turn},true);
  assert.ok(free.pendingReply);
});

test('홀몸의 서약: 동료는 교전에 끼지 않고 등반자는 더 세고 덜 맞는다',()=>{
  const plain=climber(['swordsman','duelist','duelist-50'],{party:['사현서','권파도']});
  const sworn=vowed(plain,'solo');
  assert.equal(sworn.partyMembers.length,2,'동행은 그대로다');
  const before=attackRound(plain),after=attackRound(sworn);
  assert.ok(before.plan.length>=2);
  assert.equal(after.plan.length,0);
  assert.equal(after.partyDamage,0);
  assert.deepEqual(Object.keys(after.hp.after),['player']);
  assert.equal(partyCombatSupport(sworn).assistDamage,0);
  const alone=climber(['swordsman','duelist','duelist-50']);
  assert.equal(after.playerDamage,Math.max(1,Math.round(attackRound(alone).playerDamage*1.35)));
  assert.ok(strikeOn(after,plain.player.name)<strikeOn(attackRound(alone),alone.player.name));
  // 대기 장면으로 넘겨도 같은 라운드가 다시 계산된다.
  const done=take(sworn,'attack-melee');
  assert.equal(done.log.findLast(row=>row.combatRound).combatRound.plan.length,0);
});

test('지휘의 서약: 등반자 직접 피해 −20%, 동료 피해 +100%, 라운드마다 연계 게이지 +10',()=>{
  const plain=climber(['swordsman','duelist','duelist-50'],{party:['사현서','권파도']});
  const sworn=vowed(plain,'command');
  const before=attackRound(plain),after=attackRound(sworn);
  assert.equal(after.playerDamage,Math.max(1,Math.round(before.playerDamage*0.8)));
  assert.equal(after.gauge.after,Math.min(100,before.gauge.after+10));
  // 동료 둘에게 기본 공격을 시켜 피해를 견준다.
  const plan={tactic:'balanced',rows:[{name:'사현서',slot:'attack'},{name:'권파도',slot:'attack'}]};
  const hit=(state,name)=>{
    const profile=combatDamageProfile(state).find(row=>row.id==='melee');
    return buildCombatRound(bare(state),{kind:'attack',profile,base:profile.playerDamage,label:profile.label},plan)
      .events.find(event=>event.actor===name && event.kind==='attack').damage;
  };
  for (const name of plan.rows.map(row=>row.name)) {
    assert.ok(Math.abs(hit(sworn,name)-hit(plain,name)*2)<=1,name+' 피해가 두 배여야 한다');
  }
  // 동료가 없으면 게이지는 오르지 않는다.
  const lonely=vowed(climber(['swordsman','duelist','duelist-50']),'command');
  assert.ok(!attackRound(lonely).events.some(event=>event.kind==='gauge' && /지휘의 서약/.test(event.reason || '')));
});

test('외길의 서약: 직업 칸이 하나로 닫히고 직업 기술 계수가 0.3 오른다',()=>{
  const plain=climber(['swordsman','duelist','duelist-50'],{level:120});
  const skillOf=state=>combatSkillProfiles(state).find(row=>row.skillId==='duelist-50' && row.mode==='standard');
  assert.equal(getJobView(plain).roster.slots,3);
  const sworn=vowed(plain,'single');
  const view=getJobView(sworn).roster;
  assert.equal(view.slots,1);
  assert.equal(view.vowCap,1);
  assert.equal(view.openSlots,0);
  const refused=learnJob(sworn,'priest',{fromQuest:true});
  assert.equal(refused.ok,false);
  assert.match(refused.reason,/외길의 서약/);
  const b=skillOf(plain),a=skillOf(sworn);
  assert.ok(a.baseDamage>b.baseDamage);
  const base=combatDamageProfile(plain).find(row=>row.id==='melee').baseDamage;
  assert.equal(a.baseDamage,Math.max(1,Math.round(base*2.5*(a.affinity||1))));
  assert.equal(b.baseDamage,Math.max(1,Math.round(base*2.2*(b.affinity||1))));
  // 직업을 둘 배운 뒤에는 맺지 못한다.
  const two=learnJob(plain,'priest',{fromQuest:true});
  assert.ok(two.ok,two.reason);
  assert.match(vowBlocked(two.state,'single'),/둘 이상/);
});

test('절제의 서약: 교전 중 회복 물품이 막히고 방어 태세 끝에 체력을 10% 되찾는다',()=>{
  let state=climber(['swordsman','duelist','duelist-50'],{hp:200});
  state=take(state,'attack-melee');
  const hurt=playResource(state,'hp');
  assert.ok(hurt.current<hurt.maximum,'먼저 한 대 맞아야 한다');
  // 교전 밖으로 물러나 서약을 맺는다.
  const item={id:'item.test-potion',name:'시험 물약',resource:'hp',amount:20};
  state.items[item.id]=1;
  const open=combatRecoveryAction(state,item);
  assert.equal(open.blocked,'');
  const sworn=structuredClone(state);
  sworn.career.vow={id:'ascetic',since:0};
  const closed=combatRecoveryAction(sworn,item);
  assert.match(closed.blocked,/절제의 서약/);
  const before=buildCombatRound(bare(state),{kind:'defend',label:'방어 태세'});
  const after=buildCombatRound(bare(sworn),{kind:'defend',label:'방어 태세'});
  const heal=after.events.find(event=>event.kind==='heal' && event.label==='절제의 서약');
  assert.ok(heal,'방어 태세 회복 사건이 있어야 한다');
  assert.equal(heal.heal,Math.min(Math.round(hurt.maximum*0.1),hurt.maximum-(hurt.current-strikeOn(after,state.player.name))));
  assert.equal(after.hp.after.player,before.hp.after.player+heal.heal);
});
