import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {effectiveStat,investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {changePlayResource,playResource} from '../dist/game/play-resources.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {combatDamageProfile,combatSkillProfiles,validStagedCombat} from '../dist/game/expedition-combat.js';
import {learnedCombatSkills,setCombatLoadout,usesSkillRoles} from '../dist/game/combat-rules.js';
import {buildCombatRound,emptyRoundRecord} from '../dist/game/combat-round.js';
import {HEALER_GUARD_ID,SKILL_ROLE_VERSION,describeRoleSkill,dotAmount,roleSpec} from '../dist/game/skill-roles.js';
import {statEffectRows} from '../dist/game/stat-effects.js';
import {advanceJob} from '../dist/game/job-system.js';
// 전직 시험 도우미(job-trials 또는 job-exam)가 있으면 시험 통과 상태를 채워 전직하고, 없으면 바로 전직한다.
const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null)??await import('./helpers/job-exam.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

function climber(path,{floor=40,level=80,hp=200,allocation={STR:20,VIT:10,WIS:20,INT:10,DEX:10},party=[]}={}) {
  let state=createGame({name:'역할 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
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

function take(state,suffix) {
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene),'staged round must rebuild exactly');
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  return loaded;
}

const base=(state,attack)=>combatDamageProfile(state).find(row=>row.id===attack);
const skill=(state,id)=>combatSkillProfiles(state).find(row=>row.skillId===id&&row.mode==='standard');

test('134개 기술 모두 탱커·딜러·힐러·보조 가운데 하나를 갈래 단위로 가진다',()=>{
  const counts={};
  for (const job of JOB_CATALOG) {
    const rows=[job.skill,...job.branches.flatMap(branch=>[branch.skill,...branch.awakenings])];
    for (const row of rows) counts[row.combat.role]=(counts[row.combat.role]||0)+1;
    for (const branch of job.branches) {
      const roles=new Set([branch.skill,...branch.awakenings].map(row=>row.combat.role+'/'+row.combat.style));
      assert.equal(roles.size,1,branch.id+' 갈래 안의 역할이 하나여야 한다');
    }
  }
  assert.deepEqual(counts,{support:35,dealer:61,tank:17,healer:21});
  assert.equal(JOB_CATALOG.find(job=>job.id==='fighter').skill.combat.role,'dealer');
  for (const [jobId,branchId,style] of [
    ['fighter','grappler','grapple'],
    ['mechanic','puppeteer','drone'],
    ['mechanic','smith','pierce'],
    ['scholar','spellbreaker','breaker'],
    ['spiritualist','summoner','arcane'],
  ]) {
    const branch=JOB_CATALOG.find(job=>job.id===jobId).branches.find(row=>row.id===branchId);
    assert.deepEqual(branch.skill.combat,{role:'dealer',style});
  }
});

test('표의 계수: 딜러 B×1.6→2.8, 탱커 B×1.0→1.4, 보조 B×1.2→1.8, 힐러는 피해 없이 최대 HP 20→40%',()=>{
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'dealer',style:'snipe'},t).mult),[1.6,1.9,2.2,2.5,2.8]);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'tank',style:'protect'},t).mult),[1.0,1.1,1.2,1.3,1.4]);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'support',style:'expose'},t).mult),[1.2,1.35,1.5,1.65,1.8]);
  assert.equal(roleSpec({role:'dealer',style:'charge'},1).staggerCut,0.5);
  assert.equal(roleSpec({role:'tank',style:'taunt'},1).staggers,false);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'healer',style:'heal'},t).healPct),[20,25,30,35,40]);
  assert.equal(roleSpec({role:'healer',style:'heal'},4).party,true);
  const text=describeRoleSkill(roleSpec({role:'dealer',style:'snipe'},5),{attack:'precision',stats:{DEX:20,LUK:10}});
  assert.equal(text.formula,'피해 = B × 2.8');
  assert.equal(text.base,'B = 4 + DEX×1.5 + LUK÷3');
  assert.equal(text.baseNow,37);
  assert.equal(text.now,104);
  assert.equal(text.effect,'노출된 적에게 ×1.25 · 이번 라운드 적 반격 −25%');
});

test('딜러 각성기는 B×2.2, 같은 단계 탱커 기술은 B×1.2로 들어간다',()=>{
  const dealer=climber(['swordsman','duelist','duelist-50']);
  const melee=base(dealer,'melee'),awakening=skill(dealer,'duelist-50');
  assert.equal(awakening.skillRoles,SKILL_ROLE_VERSION);
  assert.equal(awakening.role,'dealer');
  assert.equal(awakening.baseDamage,Math.round(melee.baseDamage*2.2*awakening.affinity));
  assert.match(awakening.effectSummary,/강공 차단 · 이번 라운드 적 반격 −50%/);
  const tank=climber(['knight','paladin','paladin-50']);
  const paladin=skill(tank,'paladin-50');
  assert.equal(paladin.role,'tank');
  assert.equal(paladin.defenseMode,'guard');
  assert.equal(paladin.baseDamage,Math.round(base(tank,'melee').baseDamage*1.2*paladin.affinity));
});

test('다크 나이트의 도발은 동료를 노린 공격을 자신이 받는다',()=>{
  const state=climber(['knight','darkknight'],{party:['사현서']});
  state.tower.combatRules.encounters[40]={...emptyRoundRecord(state),round:1,engaged:true,participants:['사현서'],skillRoles:SKILL_ROLE_VERSION};
  const taunt=skill(state,'darkknight-30');
  const plan={tactic:'balanced',rows:[{name:'사현서',slot:'defend',auto:false}],combo:null};
  const defended=buildCombatRound(state,{kind:'defend',label:'방어 태세'},plan);
  const taunted=buildCombatRound(state,{kind:'skill',profile:taunt,base:taunt.baseDamage,label:'도발'},plan);
  assert.ok(defended.strikes.every(row=>row.target.name==='사현서'));
  assert.ok(taunted.strikes.length>0&&taunted.strikes.every(row=>row.target.name===state.player.name));
});

test('사제는 피해 없이 가장 다친 아군을 회복하고, 호신기로 스스로를 지킨다',()=>{
  let state=climber(['priest'],{level:30,hp:200,allocation:{WIS:20}});
  changePlayResource(state,'hp',-120);
  const profiles=combatSkillProfiles(state);
  const guard=profiles.find(row=>row.skillId===HEALER_GUARD_ID),heal=skill(state,'priest-15');
  assert.ok(guard,'힐러는 준비 칸과 따로 호신기를 가진다');
  assert.equal(guard.name,'정화의 일격');
  assert.equal(guard.baseDamage,Math.round(base(state,'arcane').baseDamage*1.4*guard.affinity));
  assert.equal(heal.baseDamage,0);
  const round=buildCombatRound(state,{kind:'skill',profile:heal,base:0,label:'회복'});
  const healed=round.events.find(row=>row.kind==='heal'&&row.target===state.player.name);
  const wis=Math.floor(effectiveStat(state,'WIS')/5);
  assert.equal(healed.heal,Math.round(playResource(state,'hp').maximum*(20+wis)/100));
  assert.equal(round.playerDamage,0);
  // 호신기는 실제 교환으로 저장·불러오기를 통과하고, 준 피해의 25%를 회복한다.
  const before=playResource(state,'hp').current;
  state=take(state,'combat-skill-'+HEALER_GUARD_ID+'-standard');
  const drain=state.log.findLast(row=>row.combatRound)?.combatRound.events.find(row=>row.label==='호신 회복');
  assert.ok(drain&&drain.heal>0);
  assert.equal(state.tower.combatRules.encounters[40].skillRoles,SKILL_ROLE_VERSION);
  assert.ok(playResource(state,'hp').current>0&&before>0);
});

test('보조 정찰병은 적을 노출시키고, 연계 게이지를 쌓는다',()=>{
  const state=climber(['scout'],{level:30,allocation:{DEX:20}});
  const mark=skill(state,'scout-15');
  assert.equal(mark.role,'support');
  const round=buildCombatRound(state,{kind:'skill',profile:mark,base:mark.baseDamage,label:'향표'});
  // 1라운드 노출은 이번 라운드 동료 공격에 걸리고 라운드 끝에 풀린다. 상태 부여로 게이지 +15.
  assert.ok(round.events.some(row=>row.kind==='gauge'&&row.reason==='상태 부여'));
  assert.ok(round.gauge.after>=round.gauge.before+15);
  assert.equal(round.record.statuses.enemy.expose,undefined);
});

test('업데이트 전에 시작한 라운드 교전은 예전 계수로 끝까지 간다',()=>{
  const state=climber(['swordsman','duelist','duelist-50']);
  assert.equal(usesSkillRoles(state),true);
  state.tower.combatRules.encounters[40]={...emptyRoundRecord(state),round:1,engaged:true};
  assert.equal(usesSkillRoles(state),false);
  const old=skill(state,'duelist-50');
  assert.equal(old.skillRoles,undefined);
  assert.equal(old.effect,'focus');
  assert.ok(!combatSkillProfiles(state).some(row=>row.skillId===HEALER_GUARD_ID));
});

test('보조에서 승격된 딜러 5직업의 밸런싱 계수와 전투 효과가 정상 작동한다',()=>{
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'dealer',style:'grapple'},t).mult),[1.5,1.75,2.0,2.25,2.5]);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'dealer',style:'drone'},t).mult),[1.3,1.5,1.7,1.9,2.1]);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'dealer',style:'pierce'},t).mult),[1.55,1.85,2.15,2.4,2.65]);
  assert.deepEqual([1,2,3,4,5].map(t=>roleSpec({role:'dealer',style:'breaker'},t).mult),[1.55,1.85,2.15,2.4,2.65]);

  // 1) 그래플러(제압): 딜러 피해 + 적 속박 1R(적 피해 −15%)
  const grappler=climber(['fighter','grappler','grappler-50'],{allocation:{STR:25,VIT:10}});
  const gSkill=skill(grappler,'grappler-50');
  assert.equal(gSkill.role,'dealer');
  assert.equal(gSkill.style,'grapple');
  assert.equal(gSkill.baseDamage,Math.round(base(grappler,'melee').baseDamage*2.0*gSkill.affinity));
  const gRound=buildCombatRound(grappler,{kind:'skill',profile:gSkill,base:gSkill.baseDamage,label:'제압'});
  assert.ok(gRound.events.some(row=>row.kind==='gauge'&&row.reason==='상태 부여'));

  // 2) 인형사(지속): 직격 B×1.7 + 태엽새 지속 피해 B×0.35 (3R)
  const puppeteer=climber(['mechanic','puppeteer','puppeteer-50'],{allocation:{INT:25,WIS:10}});
  const pSkill=skill(puppeteer,'puppeteer-50');
  assert.equal(pSkill.role,'dealer');
  assert.equal(pSkill.style,'drone');
  assert.equal(pSkill.baseDamage,Math.round(base(puppeteer,'arcane').baseDamage*1.7*pSkill.affinity));
  const pRound=buildCombatRound(puppeteer,{kind:'skill',profile:pSkill,base:pSkill.baseDamage,label:'태엽새'});
  const expectedTick=dotAmount(base(puppeteer,'arcane').baseDamage,0.35);
  assert.equal(pRound.record.statuses.enemy.drone.amount,expectedTick);
  assert.ok(pRound.events.some(row=>row.kind==='tick'&&row.label==='태엽새 견제'&&row.damage===expectedTick));

  // 3) 대장장이(파쇄): 방어 태세(guard) 경감 무시 (60F armor 패턴: attack, guard, heavy)
  const smith=climber(['mechanic','smith','smith-50'],{floor:60,allocation:{INT:25,WIS:10}});
  const sSkill=skill(smith,'smith-50');
  assert.equal(sSkill.role,'dealer');
  assert.equal(sSkill.style,'pierce');
  assert.equal(sSkill.interrupts,true);
  smith.tower.combatRules.encounters[60]={...emptyRoundRecord(smith),round:1,engaged:true,skillRoles:SKILL_ROLE_VERSION};
  const sNormal=buildCombatRound(smith,{kind:'attack',profile:base(smith,'arcane'),base:base(smith,'arcane').playerDamage,label:'일반'});
  const sPierce=buildCombatRound(smith,{kind:'skill',profile:sSkill,base:sSkill.baseDamage,label:'파쇄'});
  assert.equal(sNormal.intent.kind,'guard');
  assert.equal(sNormal.playerDamage,Math.max(1,Math.round(base(smith,'arcane').playerDamage*0.5)));
  assert.equal(sPierce.playerDamage,sSkill.baseDamage);
});

test('소환사(LUK)와 스펠 브레이커(WIS)는 수련 주 능력치를 공격 주 스탯(×1.5)으로 보정한다',()=>{
  // 소환사: DEX 10, LUK 40 -> B = 4 + 40×1.5 + 10÷3 = 67 (미보정이면 4 + 10×1.5 + 40÷3 = 32)
  let summoner=climber(['spiritualist','summoner','summoner-50'],{floor:60,allocation:{LUK:30}});
  const precision=base(summoner,'precision');
  assert.equal(precision.rawBaseDamage,67);
  assert.equal(precision.stat,'LUK');
  const sumSkill=skill(summoner,'summoner-50');
  assert.equal(sumSkill.role,'dealer');
  assert.equal(sumSkill.style,'arcane');
  assert.equal(sumSkill.stat,'LUK');
  assert.equal(sumSkill.ignoresEnv,true);
  assert.equal(sumSkill.baseDamage,Math.round(67*2.2*sumSkill.affinity));
  const sumText=describeRoleSkill(roleSpec({role:'dealer',style:'arcane'},3),{attack:'precision',stats:{DEX:10,LUK:40},flexStat:true});
  assert.equal(sumText.base,'B = 4 + max(DEX,LUK)×1.5 + min(DEX,LUK)÷3');
  assert.equal(sumText.baseNow,67);
  assert.ok(statEffectRows(summoner,'LUK').find(r=>r.key==='LUK').now.some(t=>/정밀 공격 주 능력치 \(소환사\)/.test(t)));
  // 소환사 라운드 교환 저장·복원 검증
  summoner=take(summoner,'combat-skill-summoner-50-standard');
  assert.equal(summoner.log.findLast(row=>row.combatRound)?.combatRound.playerDamage,sumSkill.baseDamage);

  // 스펠 브레이커: INT 10, WIS 40 -> B = 4 + 40×1.5 + 10÷3 = 67, 특수 행동 적에게 ×1.2
  const breaker=climber(['scholar','spellbreaker','spellbreaker-50'],{floor:60,allocation:{WIS:30}});
  const arcane=base(breaker,'arcane');
  assert.equal(arcane.rawBaseDamage,67);
  assert.equal(arcane.stat,'WIS');
  const bSkill=skill(breaker,'spellbreaker-50');
  assert.equal(bSkill.role,'dealer');
  assert.equal(bSkill.style,'breaker');
  assert.equal(bSkill.stat,'WIS');
  assert.equal(bSkill.interrupts,true);
  assert.equal(bSkill.baseDamage,Math.round(arcane.baseDamage*2.15*bSkill.affinity));
  // 60F 3라운드(round:2 기록 뒤 다음=3)는 armor 패턴의 heavy(special:true)
  breaker.tower.combatRules.encounters[60]={...emptyRoundRecord(breaker),round:2,engaged:true,skillRoles:SKILL_ROLE_VERSION};
  const bRound=buildCombatRound(breaker,{kind:'skill',profile:bSkill,base:bSkill.baseDamage,label:'차단'});
  assert.equal(bRound.intent.kind,'heavy');
  assert.equal(bRound.playerDamage,Math.round(bSkill.baseDamage*1.2));
  assert.ok(statEffectRows(breaker,'WIS').find(r=>r.key==='WIS').now.some(t=>/마력 공격 주 능력치 \(스펠 브레이커\)/.test(t)));
});
