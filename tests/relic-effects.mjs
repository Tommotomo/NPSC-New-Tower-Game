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
import {LAB_PROJECTS} from '../dist/game/lab-data.js';
import {RELIC_EFFECTS,RELIC_EFFECT_VERSION,relicEffect,relicEffectText} from '../dist/game/relic-data.js';

const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

function climber({path=['swordsman','duelist','duelist-50'],floor=40,level=80,hp=200,party=[],relic=null}={}) {
  let state=createGame({name:'유물 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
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
  const result=investStat(state,'STR',state.field.revision,20);assert.ok(result.ok,result.reason);state=result.state;
  for (const id of path) {const step=advanceJobWithExam(state,id);assert.ok(step.ok,step.reason);state=step.state;}
  const loaded=setCombatLoadout(state,learnedCombatSkills(state).map(row=>row.id).slice(-3));assert.ok(loaded.ok,loaded.reason);state=loaded.state;
  for (const name of party) changeParty(state,'join',name);
  if (relic) wear(state,relic);
  validateRecord(state);
  return state;
}

// 능력치가 같이 바뀌지 않게, 견줄 때는 두 기록 모두 같은 아티팩트를 끼고 한쪽만 효과를 끈다(legacyRelics).
function wear(state,key) {
  const id='item.lab.'+key;
  state.items[id]=1;
  state.field.equipped.accessory=id;
  return state;
}
const off=state=>({...state,legacyRelics:true});
// 서약·아티팩트·특성만 견주도록, 계산을 직접 부르는 도우미는 능력치 전투 문턱을 끈 기록(legacyStatPerks)을 쓴다.
const bare=state=>({...state,legacyStatPerks:true});
const attack=(state,kind='melee')=>{
  const profile=combatDamageProfile(state).find(row=>row.id===kind);
  return buildCombatRound(bare(state),{kind:'attack',profile,base:profile.playerDamage,label:profile.label});
};
const skill=(state)=>{
  const profile=combatSkillProfiles(state).find(row=>row.mode==='standard' && row.skillId==='duelist-50');
  return buildCombatRound(bare(state),{kind:'skill',profile,base:profile.baseDamage,label:profile.name});
};
const defend=state=>buildCombatRound(bare(state),{kind:'defend',label:'방어 태세'});
const taken=(round,name)=>round.strikes.filter(row=>row.target.name===name).reduce((sum,row)=>sum+row.damage,0);
const hurt=(state,pct)=>{const pool=playResource(state,'hp');changePlayResource(state,'hp',Math.round(pool.maximum*pct)-pool.current);return state;};
const near=(a,b,slack=1)=>Math.abs(a-b)<=slack;

test('아티팩트 20종이 저마다 다른 전투 고유 효과를 갖고 설명에 적힌다',()=>{
  const artifacts=LAB_PROJECTS.filter(row=>row.kind==='artifact');
  assert.equal(artifacts.length,20);
  assert.equal(RELIC_EFFECTS.length,20);
  assert.equal(new Set(RELIC_EFFECTS.map(row=>row.type)).size,20);
  for (const project of artifacts) {
    const text=relicEffectText(project.result.id);
    assert.ok(text,project.result.name+'의 효과가 있어야 한다');
    assert.ok(project.result.description.endsWith(text));
    assert.match(project.result.description,/착용 시 기본/);
  }
});

test('액세서리 칸에 낀 아티팩트만 효과를 낸다',()=>{
  const state=climber();
  assert.equal(relicEffect(state),null);
  state.items['item.lab.stormfeather-brooch']=1;
  assert.equal(relicEffect(state),null,'가방에만 있으면 효과가 없다');
  wear(state,'stormfeather-brooch');
  assert.equal(relicEffect(state).type,'opening');
  assert.equal(relicEffect(off(state)),null);
  assert.ok(!attack(climber()).events.some(event=>event.kind==='relic'));
});

test('피해를 올리는 아티팩트: 첫 낙뢰 · 정오의 조준 · 뒤집힌 바늘 · 흠 없는 인장 · 여백의 한 줄 · 두 철',()=>{
  const opening=climber({relic:'stormfeather-brooch'});
  assert.ok(near(attack(opening).playerDamage,attack(off(opening)).playerDamage*1.4));

  const pristine=climber({relic:'blank-seal-pendant'});
  assert.ok(near(attack(pristine).playerDamage,attack(off(pristine)).playerDamage*1.25));
  hurt(pristine,0.6);
  assert.equal(attack(pristine).playerDamage,attack(off(pristine)).playerDamage);

  const reversal=climber({relic:'inverted-compass-charm'});
  assert.equal(attack(reversal).playerDamage,attack(off(reversal)).playerDamage);
  hurt(reversal,0.5);
  assert.ok(near(attack(reversal).playerDamage,attack(off(reversal)).playerDamage*1.35));

  const execute=climber({relic:'noon-eye-monocle'});
  assert.equal(attack(execute).playerDamage,attack(off(execute)).playerDamage);
  // 이어 싸우는 교전은 최대 체력 기준이 달라질 수 있어, 먼저 그 기준을 읽고 30% 아래로 맞춘다.
  execute.tower.enemyHp={[execute.tower.activeFloor]:1};
  const wounded=attack(execute).enemyHp.max;
  execute.tower.enemyHp={[execute.tower.activeFloor]:Math.max(2,Math.floor(wounded*0.3))};
  const finishing=buildCombatRound(bare(execute),{kind:'attack',profile:combatDamageProfile(execute).find(row=>row.id==='melee'),base:4,label:'근접 공격'});
  const ordinary=buildCombatRound(bare(off(execute)),{kind:'attack',profile:combatDamageProfile(execute).find(row=>row.id==='melee'),base:4,label:'근접 공격'});
  assert.ok(finishing.events.some(event=>event.kind==='relic' && /정오의 조준/.test(event.label)));
  assert.ok(!ordinary.events.some(event=>event.kind==='relic'));
  assert.ok(finishing.enemyHp.before>=6,'피해가 남은 체력에 잘리지 않아야 한다');
  assert.equal(finishing.playerDamage,Math.round(ordinary.playerDamage*1.3));
  assert.ok(finishing.playerDamage>ordinary.playerDamage);

  const plain=climber({relic:'margin-bookmark'});
  assert.ok(near(attack(plain).playerDamage,attack(off(plain)).playerDamage*1.3));
  assert.equal(skill(plain).playerDamage,skill(off(plain)).playerDamage,'기술에는 붙지 않는다');

  const season=climber({relic:'twoseason-seed-locket'});
  assert.ok(near(attack(season).playerDamage,attack(off(season)).playerDamage*1.2),'1라운드는 홀수');
  assert.equal(taken(attack(season),season.player.name),taken(attack(off(season)),season.player.name));
});

test('받는 피해를 줄이는 아티팩트: 박힌 쐐기 · 귀환의 맹세 · 덜어 주는 몫',()=>{
  const bulwark=climber({relic:'last-molar-pendant'});
  const name=bulwark.player.name;
  const plainGuard=taken(defend(off(bulwark)),name),strongGuard=taken(defend(bulwark),name);
  assert.ok(plainGuard>0 && strongGuard<plainGuard);
  assert.ok(near(strongGuard,plainGuard*0.8,1),'50% 경감이 60% 경감으로');

  const stand=climber({relic:'returner-signet'});
  assert.equal(taken(attack(stand),stand.player.name),taken(attack(off(stand)),stand.player.name));
  hurt(stand,0.4);
  assert.ok(near(taken(attack(stand),stand.player.name),taken(attack(off(stand)),stand.player.name)*0.65,1));

  // 동료가 맞도록 등반자를 쓰러진 상태 가까이 두지 않고, 대신 맞기를 하는 동료의 피해를 견준다.
  const ward=climber({relic:'guest-spoon-pin',party:['사현서','권파도']});
  const companionHit=round=>round.strikes.filter(row=>row.target.kind==='companion').reduce((sum,row)=>sum+row.damage,0);
  const before=companionHit(attack(off(ward))),after=companionHit(attack(ward));
  if (before>0) assert.ok(after<before && near(after,before*0.75,1));
});

test('방어 태세와 흐름을 바꾸는 아티팩트: 숨 고르기 · 실 감기 · 달군 쇠 · 물레 돌리기 · 첫비 · 밀물 장막 · 옮겨 붙는 불씨',()=>{
  const breath=hurt(climber({relic:'keel-whistle-pendant'}),0.5);
  const heal=defend(breath).events.find(event=>event.label==='숨 고르기');
  assert.equal(heal.heal,Math.round(playResource(breath,'hp').maximum*0.08));
  assert.ok(!attack(breath).events.some(event=>event.label==='숨 고르기'));

  const leech=hurt(climber({relic:'crescent-spool-ring'}),0.5);
  const round=attack(leech);
  const drained=round.events.find(event=>event.label==='실 감기');
  assert.equal(drained.heal,Math.min(Math.max(1,Math.round(round.playerDamage*0.1)),Math.ceil(playResource(leech,'hp').maximum*0.1)));

  const burn=climber({relic:'anvil-seal'});
  const burning=attack(burn);
  const tick=burning.events.find(event=>event.label==='달군 쇠 화상');
  const base=combatDamageProfile(burn).find(row=>row.id==='melee').baseDamage;
  assert.equal(tick.damage,Math.max(1,Math.round(base*0.3)));
  assert.equal(burning.record.statuses.enemy.relicBurn.until,2);
  assert.ok(!skill(burn).events.some(event=>event.label==='달군 쇠 화상'),'기술로는 화상을 걸지 않는다');

  const gauge=climber({relic:'wheel-charm'});
  assert.equal(skill(gauge).gauge.after,Math.min(100,skill(off(gauge)).gauge.after+8));
  assert.equal(attack(gauge).gauge.after,attack(off(gauge)).gauge.after);

  const rain=hurt(climber({relic:'firstrain-dewdrop',party:['사현서']}),0.5);
  const drops=attack(rain).events.filter(event=>event.label==='첫비');
  assert.ok(drops.some(event=>event.target===rain.player.name && event.heal===Math.round(playResource(rain,'hp').maximum*0.04)));

  const tide=climber({relic:'tide-lamp-charm'});
  assert.deepEqual(attack(tide).record.statuses.party.shield,{pct:20,until:2});
  assert.ok(taken(attack(tide),tide.player.name)<taken(attack(off(tide)),tide.player.name));

  const kindle=climber({relic:'firststep-flint-charm',party:['사현서','권파도']});
  const plan={tactic:'balanced',rows:[{name:'사현서',slot:'attack'},{name:'권파도',slot:'attack'}]};
  const hit=(state,who)=>{
    const profile=combatDamageProfile(state).find(row=>row.id==='melee');
    return buildCombatRound(bare(state),{kind:'attack',profile,base:profile.playerDamage,label:profile.label},plan).events.find(event=>event.actor===who && event.kind==='attack').damage;
  };
  for (const who of ['사현서','권파도']) assert.ok(near(hit(kindle,who),hit(off(kindle),who)*1.25,1));
});

test('대기 장면: 효과를 넣은 교환은 그대로 다시 계산되고, 표시 없는 예전 교환은 효과 없이 맞춰 본다',()=>{
  const state=climber({relic:'stormfeather-brooch'});
  advanceScene(state,{kind:'discover',discovery:state.place+'-attack-melee',expectedTurn:state.turn},true);
  const scene=state.pendingReply.scene;
  const row=scene.log.find(line=>line.combatHit);
  assert.equal(row.combatHit.exchange.relics,RELIC_EFFECT_VERSION);
  assert.ok(row.combatRound.events.some(event=>event.kind==='relic'));
  assert.ok(validStagedCombat(state,scene));
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);

  // 업데이트 전에 만든 교환을 흉내 낸다: 효과 없이 계산하고 표시를 뺀다.
  const old=off(climber({relic:'stormfeather-brooch'}));
  advanceScene(old,{kind:'discover',discovery:old.place+'-attack-melee',expectedTurn:old.turn},true);
  const stale=old.pendingReply.scene;
  assert.equal(stale.log.find(line=>line.combatHit).combatHit.exchange.relics,undefined);
  const now={...old};delete now.legacyRelics;
  assert.ok(validStagedCombat(now,stale),'예전 교환은 효과 없이 다시 맞춰져야 한다');
});

test('공격 종류를 가리는 아티팩트: 종소리 경고(선제) · 지반 읽기(강공·지형) · 내린 닻(광역)',()=>{
  const total=round=>round.strikes.reduce((sum,row)=>sum+row.damage,0);
  // [아티팩트, 층, 그 의도가 나오는 라운드, 기록에 뜨는 이름]
  for (const [key,floor,at,label] of [['horn-bell',70,1,'종소리 경고'],['fork-pendant',20,2,'지반 읽기'],['star-anchor-earring',20,3,'내린 닻']]) {
    const state=climber({floor,level:floor+40,hp:900,relic:key,party:['사현서']});
    for (let round=1;round<at;round++) {
      advanceScene(state,{kind:'discover',discovery:state.place+'-combat-defend',expectedTurn:state.turn},true);
      finishScene(state,state.pendingReply.id);
    }
    const on=defend(state),no=defend(off(state));
    assert.ok(on.events.some(event=>event.kind==='relic' && event.label.startsWith(label)),label+'이(가) '+floor+'층 '+at+'라운드에 걸려야 한다');
    assert.ok(!no.events.some(event=>event.kind==='relic'));
    assert.ok(total(on)<total(no),label+' 경감');
  }
});
