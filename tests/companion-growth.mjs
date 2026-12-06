import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {companionMaximumHealth} from '../dist/game/party-health.js';
import {awardNpcXp,npcGrowthPower,npcProgress} from '../dist/game/npc-progression.js';
import {NPC_GROWTH_PROFILES} from '../dist/game/npc-growth-data.js';
import {COMPANION_KITS} from '../dist/game/companion-kits.js';
import {COMPANION_GROWTH_VERSION,GROWTH_CAP,companionGrowthBonus,companionGrowthPlan} from '../dist/game/companion-growth.js';
import {activeCombatTarget,combatActions,validStagedCombat} from '../dist/game/expedition-combat.js';
import {buildCombatRound,combatRoundView} from '../dist/game/combat-round.js';

function climber({floor=40,level=60,party=[]}={}) {
  let state=createGame({name:'동료 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:200,maxHp:200,mp:40,maxMp:40}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  const result=investStat(state,'STR',state.field.revision,30);assert.ok(result.ok,result.reason);state=result.state;
  for (const name of party) changeParty(state,'join',name);
  validateRecord(state);
  return state;
}

const plan=rows=>({tactic:'balanced',rows,combo:null});

// 동료가 출발 레벨에서 levels만큼 오르게 경험치를 준다.
function grow(state,name,levels,id='growth-'+name) {
  const base=npcProgress(state,name).baseLevel;
  awardNpcXp(state,{id,names:[name],xp:growingCurve.xpAt(base+levels)-growingCurve.xpAt(base),reason:'함께 오른 층',kind:'combat'});
  assert.equal(npcProgress(state,name).level,base+levels);
}

test('저작 동료 28명 모두 전투 키트 역할에 맞춘 투자 순서를 가진다',()=>{
  const names=Object.keys(NPC_GROWTH_PROFILES);
  assert.equal(names.length,28);
  for (const name of names) {
    const plan=companionGrowthPlan(name);
    assert.equal(plan.role,COMPANION_KITS[name].role,name);
    assert.equal(plan.order.length,6);
    assert.equal(plan.order.filter(key=>key===plan.roleStat).length,3,name+' 역할 능력치가 절반');
    if (plan.role==='tank') assert.equal(plan.roleStat,'VIT');
    if (plan.role==='healer') assert.equal(plan.roleStat,'WIS');
    if (plan.role==='dealer') assert.equal(plan.roleStat,plan.attack);
  }
  assert.deepEqual(companionGrowthPlan('사현서').order,['STR','VIT','STR','DEX','STR','VIT']);
  assert.deepEqual(companionGrowthPlan('권파도').order,['VIT','STR','VIT','DEX','VIT','STR']);
  assert.deepEqual(companionGrowthPlan('해원결').order,['WIS','INT','WIS','VIT','WIS','INT']);
  assert.equal(companionGrowthPlan('지어낸 사람'),null);
  assert.equal(companionGrowthPlan('__proto__'),null);
});

test('기존 세이브도 레벨로 받은 점수를 역할 순서로 다시 나누고, 점수 총량은 그대로다',()=>{
  const state=climber({party:['권파도']});
  grow(state,'권파도',12);
  const member=state.career.npcGrowth.members['@권파도'];
  assert.deepEqual(member.statOrder,[...NPC_GROWTH_PROFILES['권파도'].statOrder],'기록의 예전 순서는 건드리지 않는다');
  const progress=npcProgress(state,'권파도');
  const total=stats=>Object.values(stats).reduce((a,b)=>a+b,0);
  assert.equal(total(progress.stats)-total(progress.baseStats),12);
  assert.equal(progress.stats.VIT-progress.baseStats.VIT,6);
  assert.equal(progress.stats.STR-progress.baseStats.STR,4);
  assert.equal(progress.stats.DEX-progress.baseStats.DEX,2);
  assert.equal(progress.stats.WIS,progress.baseStats.WIS,'예전 순서라면 WIS가 올랐다');
  const legacy=npcProgress({...state,legacyCompanionGrowth:true},'권파도');
  assert.equal(legacy.stats.WIS-legacy.baseStats.WIS,4,'예전 대기 교환 검증은 예전 순서');
});

test('늘어난 능력치가 피해·회복·효과·최대 HP가 되고, 40점에서 멈춘다',()=>{
  const plan=companionGrowthPlan('사현서');
  const base={STR:18,DEX:16,INT:10,VIT:17,WIS:13,LUK:9};
  const bonus=companionGrowthBonus('사현서',{...base,STR:28,VIT:21,WIS:15},base);
  assert.equal(plan.attack,'STR');
  assert.equal(bonus.damagePct,120);
  assert.equal(bonus.healPct,104);
  assert.equal(bonus.pct,5);
  assert.equal(bonus.hp,12);
  const capped=companionGrowthBonus('사현서',{...base,STR:base.STR+90},base);
  assert.equal(capped.damagePct,100+2*GROWTH_CAP);
  assert.equal(capped.pct,GROWTH_CAP/2);
});

test('탱커 동료는 VIT가 오른 만큼 최대 HP가 늘고, 방어 기술의 경감도 커진다',()=>{
  const state=climber({party:['권파도']});
  const before=companionMaximumHealth(state,'권파도');
  grow(state,'권파도',20);
  const power=npcGrowthPower(state,'권파도');
  assert.equal(power.growth.VIT,10);
  assert.equal(power.hp,30);
  assert.equal(companionMaximumHealth(state,'권파도')-before,30+5*(Math.floor((npcProgress(state,'권파도').level)/5)-Math.floor((npcProgress(state,'권파도').level-20)/5)));
  assert.equal(power.pct,5);
  const view=combatRoundView(state);
  const slot=view.members.find(row=>row.name==='권파도').slots.find(row=>row.slot==='role');
  assert.match(slot.text,/성장 · 효과 \+5%p/);
  const round=buildCombatRound(state,{kind:'defend',label:'방어 태세'},plan([{name:'권파도',slot:'role'}]));
  assert.ok(round.events.some(event=>event.actor==='권파도' && event.kind==='role'));
});

test('딜러 동료는 공격 능력치 성장만큼 피해가 늘고, 치유 동료는 WIS만큼 회복이 늘어난다',()=>{
  const plain=climber({party:['사현서','해원결']});
  const grown=climber({party:['사현서','해원결']});
  grow(grown,'사현서',30);grow(grown,'해원결',30);
  const dealer=npcGrowthPower(grown,'사현서'),healer=npcGrowthPower(grown,'해원결');
  assert.equal(dealer.growth.attack,15);assert.equal(dealer.damagePct,130);
  assert.equal(healer.growth.WIS,15);assert.equal(healer.healPct,130);
  const hit=state=>buildCombatRound(state,{kind:'defend',label:'방어 태세'},plan([{name:'사현서',slot:'attack'},{name:'해원결',slot:'defend'}]))
    .events.find(event=>event.actor==='사현서' && event.damage>0)?.damage;
  assert.ok(hit(grown)>hit(plain),'성장한 딜러가 더 아프게 친다 '+hit(plain)+' → '+hit(grown));
});

test('교환에는 동료 성장 버전이 남고, 표시 없는 예전 대기 교환은 예전 규칙으로 검증된다',()=>{
  let state=climber({party:['권파도','해원결']});
  grow(state,'권파도',20);grow(state,'해원결',20);
  const pick=current=>combatActions(current,{completeFloor:40}).find(action=>action.combatHit && !action.blocked);
  const action=pick(state);
  assert.equal(action.combatHit.exchange.companionGrowth,COMPANION_GROWTH_VERSION);
  // 업데이트 전 코드가 만든 교환: 예전 순서·성능으로 계산되고 표시가 없다.
  const legacy=pick({...state,legacyCompanionGrowth:true});
  assert.equal(legacy.combatHit.exchange.companionGrowth,undefined);
  advanceScene(state,{kind:'discover',discovery:action.id,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  const tampered=structuredClone(state.pendingReply.scene);
  for (const row of tampered.log) if (row.combatHit?.exchange) delete row.combatHit.exchange.companionGrowth;
  assert.equal(validStagedCombat(state,tampered),false,'표시만 지운 교환은 예전 규칙과 맞지 않는다');
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  assert.ok(activeCombatTarget(loaded)||loaded.tower.clearedFloors.includes(40));
});
