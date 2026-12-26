import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {changePlayResource,playResource} from '../dist/game/play-resources.js';
import {combatDamageProfile,combatSkillProfiles,isCombatFloor,validStagedCombat} from '../dist/game/expedition-combat.js';
import {learnedCombatSkills,setCombatLoadout} from '../dist/game/combat-rules.js';
import {buildCombatRound,combatRoundView} from '../dist/game/combat-round.js';
import {ZONE_MODIFIERS,zoneModifier,zoneModifierForZone,zoneModifierLayout,zoneModifierStartAfter} from '../dist/game/zone-modifiers.js';

const examHelper=await import('./helpers/job-trials.mjs').catch(()=>null);
const advanceJobWithExam=examHelper?.advanceJobWithExam??examHelper?.advanceJob??((state,id,...rest)=>advanceJob(state,id,...rest));

// 구역 안에서 층 주인과 싸우는 첫 층(구역 보스 층은 뺀다).
const combatFloorIn=zone=>Array.from({length:9},(_,i)=>(zone-1)*10+1+i).find(isCombatFloor);

// kind: 그 변조가 걸린 구역을 이 저장 칸에서 찾아 그 구역의 전투 층에 세운다. floor를 주면 그 층에 세운다.
function climber({kind=null,floor=null,hp=600,party=[],stats={STR:20}}={}) {
  let state=createGame({name:'변조 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp,maxHp:hp,mp:40,maxMp:40}}});
  if (kind) {
    const zone=Object.entries(zoneModifierLayout(state.id)).find(([,id])=>id===kind)[0];
    floor=combatFloorIn(Number(zone.slice(1)));
  }
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  state.career.bonusXp+=growingCurve.xpAt(Math.min(200,floor+40))-getJobView(state).totalXp;
  syncCharacterLevel(state);
  for (const [key,amount] of Object.entries(stats)) {const result=investStat(state,key,state.field.revision,amount);assert.ok(result.ok,result.reason);state=result.state;}
  for (const id of ['swordsman','duelist','duelist-50']) {const step=advanceJobWithExam(state,id);assert.ok(step.ok,step.reason);state=step.state;}
  const loaded=setCombatLoadout(state,learnedCombatSkills(state).map(row=>row.id).slice(-3));assert.ok(loaded.ok,loaded.reason);state=loaded.state;
  for (const name of party) changeParty(state,'join',name);
  validateRecord(state);
  return state;
}

// 변조만 견주도록 능력치 전투 문턱은 끄고, 「변조 없음」은 시작 구역을 21로 둔 사본이다.
const bare=state=>({...state,legacyStatPerks:true});
const off=state=>({...state,tower:{...state.tower,zoneModifierStart:21}});
const attack=(state,kind='melee',plan=null)=>{
  const profile=combatDamageProfile(state).find(row=>row.id===kind);
  // 구역마다 적 체력이 달라서, 남은 체력에 잘리지 않도록 등반자 몫을 10으로 고정해 배율만 견준다.
  return buildCombatRound(bare(state),{kind:'attack',profile,base:10,label:profile.label},plan);
};
// 층마다 적의 순환이 다르다(공격하지 않는 라운드가 섞인다). 등반자가 맞는 라운드가 올 때까지 방어로 넘긴다.
const untilStruck=(state,build=defend)=>{
  for (let i=0;i<6;i++) {
    if (taken(build(off(state)),state.player.name)>0) return state;
    act(state,'combat-defend');
  }
  throw Error('등반자가 맞는 라운드를 찾지 못했다');
};
const defend=state=>buildCombatRound(bare(state),{kind:'defend',label:'방어 태세'});
const taken=(round,name)=>round.strikes.filter(row=>row.target.name===name).reduce((sum,row)=>sum+row.damage,0);
const act=(state,suffix)=>{
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene),'대기 장면의 라운드가 그대로 다시 계산되어야 한다');
  finishScene(state,state.pendingReply.id);
  validateRecord(state);
  return state;
};
const near=(a,b,slack=1)=>Math.abs(a-b)<=slack;

test('배치: 2~20구역에 하나씩, 여덟 가지가 고루, 이웃 구역은 다르게, 저장 칸마다 다르게',()=>{
  assert.equal(ZONE_MODIFIERS.length,8);
  const layouts=[];
  for (let n=0;n<40;n++) {
    const layout=zoneModifierLayout('slot-'+n),zones=Object.keys(layout),ids=Object.values(layout);
    assert.deepEqual(zones,Array.from({length:19},(_,i)=>'Z'+String(i+2).padStart(2,'0')));
    assert.equal(new Set(ids).size,8,'여덟 가지가 모두 나온다');
    assert.ok(ids.every((id,i)=>!i || id!==ids[i-1]),'이웃한 두 구역이 같으면 안 된다');
    assert.deepEqual(zoneModifierLayout('slot-'+n),layout,'같은 저장 칸은 같은 배치');
    layouts.push(ids.join(','));
  }
  assert.ok(new Set(layouts).size>30,'저장 칸마다 배치가 달라야 한다');
});

test('시작 구역: 새 등반자는 2구역부터, 예전 슬롯은 오르던 구역 다음부터',()=>{
  const fresh=createGame({name:'새 등반자',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:50,maxHp:50,mp:10,maxMp:10}}});
  assert.equal(fresh.tower.zoneModifierStart,2);
  assert.equal(zoneModifier(fresh,5),null,'첫 구역에는 변조가 없다');
  assert.ok(zoneModifier(fresh,11));
  assert.equal(zoneModifier(fresh,11,'d1.boss'),null,'바깥 던전에는 걸리지 않는다');
  assert.deepEqual([0,7,10,11,45,100,191,200].map(zoneModifierStartAfter),[2,2,2,3,6,11,21,21]);

  // 변조가 생기기 전의 슬롯(값 없음): 45층까지 오른 등반자는 6구역(51층)부터 변조를 만난다.
  const old=climber({floor:combatFloorIn(5)});
  const reached=old.tower.activeFloor;
  delete old.tower.zoneModifierStart;
  const loaded=restoreRecord(structuredClone(old));
  assert.equal(loaded.tower.zoneModifierStart,6);
  assert.equal(zoneModifier(loaded,reached),null);
  assert.ok(combatRoundView(loaded),'전투 층이어야 한다');
  assert.equal(combatRoundView(loaded).zoneModifier,undefined);
  assert.ok(zoneModifierForZone(loaded,'Z06'));
  assert.equal(zoneModifierForZone(loaded,'Z05'),null);

  for (const bad of [1,22,2.5,'2']) {
    const broken=climber({floor:15});
    broken.tower.zoneModifierStart=bad;
    assert.throws(()=>validateRecord(broken));
  }
});

test('전투 화면: 변조 구역에서는 라운드 보기와 기록 첫 줄에 변조가 뜬다',()=>{
  const state=climber({kind:'dull-edge'});
  const mod=zoneModifier(state);
  assert.equal(mod.id,'dull-edge');
  assert.deepEqual(combatRoundView(state).zoneModifier,{id:mod.id,name:mod.name,text:mod.text});
  const first=attack(state).events.find(event=>event.kind==='zone');
  assert.equal(first.label,mod.name+' · '+mod.text);
  act(state,'combat-defend');
  assert.equal(attack(state).events.find(event=>event.kind==='zone').label,mod.name,'둘째 라운드부터는 이름만');
  assert.ok(!attack(off(state)).events.some(event=>event.kind==='zone'));
});

test('공격 종류 변조: 무딘 날 · 엇바람 · 잠든 지맥',()=>{
  for (const [kind,weak] of [['dull-edge','melee'],['cross-wind','precision'],['still-vein','arcane']]) {
    const state=climber({kind});
    for (const type of ['melee','precision','arcane']) {
      const on=attack(state,type).playerDamage,no=attack(off(state),type).playerDamage;
      assert.ok(near(on,no*(type===weak ? 0.8 : 1.1)),kind+' '+type+' '+no+' → '+on);
    }
  }
});

test('풀린 매듭: 연계 게이지 획득 −50%, 등반자 피해 +10%',()=>{
  const state=climber({kind:'frayed-link'});
  const on=attack(state),no=attack(off(state));
  assert.ok(near(on.playerDamage,no.playerDamage*1.1));
  // 늘 같은 게이지 획득으로 견준다: 아티팩트 「물레 돌리기」는 기술을 쓴 라운드마다 +8이다.
  state.items['item.lab.wheel-charm']=1;
  state.field.equipped.accessory='item.lab.wheel-charm';
  const wheel=s=>{
    const profile=combatSkillProfiles(s).find(row=>row.mode==='standard' && row.skillId==='duelist-50');
    return buildCombatRound(bare(s),{kind:'skill',profile,base:10,label:profile.name}).events.find(event=>event.kind==='gauge' && event.reason==='물레 돌리기').amount;
  };
  assert.equal(wheel(off(state)),8);
  assert.equal(wheel(state),4);
});

test('옅은 숨: 라운드 안의 회복 −50%, 파티가 받는 피해 −10%',()=>{
  const state=climber({kind:'thin-air',stats:{STR:5,WIS:20}});
  const pool=playResource(state,'hp');
  changePlayResource(state,'hp',Math.round(pool.maximum*0.5)-pool.current);
  // 지혜 「호흡」의 방어 회복(최대 체력의 4%)으로 견준다. 여기서는 문턱을 켠 채로 계산한다.
  const round=s=>buildCombatRound(s,{kind:'defend',label:'방어 태세'});
  const heal=s=>round(s).events.find(event=>event.label==='호흡').heal;
  assert.equal(heal(off(state)),Math.round(pool.maximum*0.04));
  assert.equal(heal(state),Math.round(heal(off(state))*0.5));
  const name=state.player.name;
  untilStruck(state,round);
  assert.ok(near(taken(round(state),name),taken(round(off(state)),name)*0.9,1));
});

test('무리 사냥: 등반자는 덜 맞고 동료는 더 맞는다',()=>{
  const state=untilStruck(climber({kind:'pack-hunt',hp:1500}));
  const name=state.player.name;
  const no=taken(defend(off(state)),name),on=taken(defend(state),name);
  assert.ok(no>0 && near(on,no*0.85,1),no+' → '+on);
});

test('두꺼운 거죽: 1~2라운드는 덜 들어가고 3라운드부터 더 들어간다',()=>{
  const state=climber({kind:'thick-hide',hp:900});
  assert.ok(near(attack(state).playerDamage,attack(off(state)).playerDamage*0.7));
  act(state,'combat-defend');act(state,'combat-defend');
  const third=attack(state);
  assert.equal(third.round,3);
  assert.ok(near(third.playerDamage,attack(off(state)).playerDamage*1.1));
});

test('차오르는 기세: 1~4라운드는 덜 아프고 5라운드부터 라운드마다 더 아프다',()=>{
  const state=climber({kind:'rising-fury',hp:2000});
  const name=state.player.name;
  const ratio=s=>{const on=taken(defend(s),name),no=taken(defend(off(s)),name);return no>0 ? on/no : null;};
  const seen=[];
  for (let round=1;round<=8;round++) {
    seen.push(ratio(state));
    act(state,'combat-defend');
    if (state.tower.clearedFloors.includes(state.tower.activeFloor)) break;
  }
  const expected=[0.9,0.9,0.9,0.9,1.1,1.2,1.3,1.4];
  let checked=0;
  seen.forEach((value,i)=>{if (value!==null) {checked++;assert.ok(Math.abs(value-expected[i])<0.06,(i+1)+'라운드 '+value);}});
  assert.ok(checked>=3,'맞은 라운드가 셋은 되어야 한다');
  assert.ok(seen.slice(4).some(value=>value>1),'5라운드 뒤로는 더 아파야 한다');
});
