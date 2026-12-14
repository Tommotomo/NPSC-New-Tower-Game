import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,PLACES,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {syncCharacterLevel} from '../dist/game/job-system.js';
import {investStat} from '../dist/game/stat-growth.js';
import {companionKit,innateTree} from '../dist/game/companion-kits.js';
import {castPerson} from '../dist/game/cast-library.js';
import {buildCombatRound,combatRoundView,emptyRoundRecord,roundContext,setCombatPlanDraft} from '../dist/game/combat-round.js';
import {validStagedCombat} from '../dist/game/expedition-combat.js';
import {companionView} from '../dist/ui/views.js';

const y='연혜성',m='모세';
function tower(names=[y,m],floor=30) {
  const s=createGame({name:'별이',sheet:{level:'1',resources:{hp:500,maxHp:500,mp:20,maxMp:20}}});
  const floors=Array.from({length:floor+1},(_,i)=>i);
  s.place='tower'+floor;
  s.visited.push(...floors.map(i=>'tower'+i));
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true});
  for (const name of names) changeParty(s,'join',name);
  validateRecord(s);
  return s;
}
function level(s,name,target) {
  const member=s.career.npcGrowth.members['@'+name];
  member.earnedXp=growingCurve.xpAt(target)-growingCurve.xpAt(member.baseLevel);
}
const resolve=(s,...rows)=>buildCombatRound(s,{kind:'defend',label:'방어 태세'},{rows,tactic:'balanced',combo:null});
const act=(name,slot,target)=>({name,slot,target});
const event=(r,name)=>r.events.find(e=>e.actor===name);

test('두 인물은 미전직을 유지하고, 고유 스킬 세 갈래가 동료 자신의 레벨에서만 열린다',()=>{
  const s=tower();
  for (const name of [y,m]) {
    assert.equal(castPerson(name).progression.jobId,null);
    const html=companionView({state:s,places:PLACES,selectedCompanion:name});
    const tree=innateTree(name);
    assert.equal(tree.paths.length,3);
    for (const p of tree.paths) {
      const k=p.slot==='role'?'roleSkill':p.slot;
      const {upgrade:u}=p;
      assert.ok(html.includes(p.name) && html.includes(u.name));
      assert.equal(companionKit(name,u.level-1)[k].upgrade,undefined);
      assert.equal(companionKit(name,u.level)[k].upgrade,u.name);
    }
    assert.ok(html.includes('미습득'));
  }
  assert.equal(innateTree('사현서'),undefined);
  assert.equal(companionKit('사현서',200).attack,undefined);
});

test('한 수 앞과 반향을 연속으로 지시할 수 있고, 공격·대기·피해와 RP 전투 기록을 복원한다',()=>{
  let s=tower();
  for (const name of [y,m]) s=setCombatPlanDraft(s,name,{slot:'attack'}).state;
  const view=combatRoundView(s);
  for (const [name,label] of [[y,'한 수 앞'],[m,'반향']]) {
    const row=view.members.find(r=>r.name===name);
    assert.equal(row.chosen.label,label);
    assert.equal(row.slots.find(skill=>skill.slot==='attack').label,label);
  }
  advanceScene(s,{kind:'discover',discovery:s.place+'-combat-defend',expectedTurn:s.turn},true);
  const round=s.pendingReply.scene.log.find(r=>r.combatRound).combatRound;
  assert.equal(round.innateSkills,1);
  const prompt=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  for (const name of [y,m]) {
    assert.ok(event(round,name).damage>0);
    assert.equal(round.record.companionReady[name+':attack'],undefined);
    assert.ok(prompt.innateCombat.members.some(row=>row.name===name));
    assert.ok(JSON.stringify(prompt.thisTurn).includes(event(round,name).label));
  }
  assert.ok(validStagedCombat(s,s.pendingReply.scene));
  const loaded=restoreRecord(structuredClone(s));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  for(const row of combatRoundView(loaded).members) assert.ok(!row.slots.find(x=>x.slot==='attack').blocked);
});

test('업데이트 전 대기하던 공격은 기존 피해와 이름으로 검증하고 새 라운드에 고유 공격을 쓴다',()=>{
  let s=tower();
  s=setCombatPlanDraft(s,y,{slot:'attack'}).state;
  s.legacyInnateSkills=true;
  advanceScene(s,{kind:'discover',discovery:s.place+'-combat-defend',expectedTurn:s.turn},true);
  delete s.legacyInnateSkills;
  const old=s.pendingReply.scene.log.find(r=>r.combatRound).combatRound;
  assert.equal(old.innateSkills,undefined);
  assert.equal(event(old,y).label,'공격');
  const restored=restoreRecord(structuredClone(s));
  finishScene(restored,restored.pendingReply.id);
  assert.equal(event(resolve(restored,act(y,'attack')),y).label,'한 수 앞');
});

test('연혜성의 엇박자·뒷생각·반문은 공격 예고, 간파 지속, 약점 노출에 적용된다',()=>{
  const s=tower([y],10);
  assert.ok(roundContext(s).intent.mult>0);
  level(s,y,45);
  assert.equal(event(resolve(s,act(y,'attack')),y).note,'엇박자');
  const read=resolve(s,act(y,'role'));
  assert.equal(read.record.statuses.enemy.read.until,2);
  assert.ok(event(read,y).reveal);
  const bind=resolve(s,act(y,'ability'));
  assert.equal(bind.record.statuses.enemy.expose.until,2);
  assert.equal(bind.record.companionUses[y+':ability'],1);
});

test('모세의 메아리·화답·피난처는 연계 게이지, 대기 단축, 받는 피해에 적용된다',()=>{
  const s=tower([m,'차무연'],10);
  level(s,m,70);
  const hit=resolve(s,act(m,'attack'));
  assert.ok(hit.events.some(e=>e.kind==='gauge' && e.reason==='메아리' && e.amount===8));
  const record=emptyRoundRecord(s);
  record.companionReady['차무연:ability']=5;
  s.tower.combatRules.encounters[10]=record;
  const aided=resolve(s,act(m,'role','차무연'));
  assert.equal(aided.record.companionReady['차무연:ability'],3);
  const ward=resolve(s,act(m,'ability'));
  assert.ok(ward.gauge.after>=40);
  assert.ok(ward.strikes[0].damage<hit.strikes[0].damage);
  assert.equal(ward.record.companionUses[m+':ability'],1);
});

test('고유 이능은 동행 중인 인물만 RP에 전달하고 일상 장면에 반복하지 않는다',()=>{
  const s=createGame({name:'초행자'},{firstMeeting:y,travelTogether:true});
  const ask=text=>{
    const staged=structuredClone(s);
    advanceScene(staged,{kind:'act',text,expectedTurn:staged.turn},true);
    return JSON.parse(buildSceneRequest(staged,staged.pendingReply.id).prompt);
  };
  assert.equal(ask('따뜻한 차 한 잔 마실까?').innateCombat,undefined);
  const info=ask('탑에서 어떤 스킬을 써?').innateCombat;
  assert.deepEqual(info.members.map(member=>member.name),[y]);
  assert.match(JSON.stringify(info),/한 수 앞/);
  assert.doesNotMatch(JSON.stringify(info),/반향|엇박자/);
});

test('공세에서 두 사람은 고유 공격을 쓰고, 방어 행동은 반향의 피해를 줄이지 못한다',()=>{
  let s=tower([y,m],16);
  // 최저 피해 1에 가려지지 않도록 기본 공격력을 확보한다.
  s.career.bonusXp+=growingCurve.xpAt(60);
  syncCharacterLevel(s);
  s=investStat(s,'STR',s.field.revision,45).state;
  s.ui={...s.ui,combatTactic:'aggressive'};
  const first=buildCombatRound(s,{kind:'defend'});
  assert.equal(event(first,m).label,'반향');
  assert.equal(event(first,y).label,'한 수 앞');
  s.tower.combatRules.encounters[16]={...emptyRoundRecord(s),round:1};
  assert.equal(roundContext(s).intent.kind,'guard');
  const second=buildCombatRound(s,{kind:'defend'});
  assert.ok(event(first,m).damage>1);
  assert.equal(event(first,m).damage,event(second,m).damage);
  assert.ok(event(first,y).damage>event(second,y).damage);
});

test('균형 자동 전투는 선제 행동을 중재하고 불필요한 정신 감응을 피한다',()=>{
  const s=tower([y,m],11);
  const first=buildCombatRound(s,{kind:'defend'});
  assert.equal(first.intent.pushed,true);
  assert.equal(event(first,y).label,'중재');
  assert.equal(event(first,m).label,'반향');
  assert.equal(setCombatPlanDraft(s,m,{slot:'role',target:y}).ok,false);
  const ready={[y+':ability']:4};
  s.tower.combatRules.encounters[11]={...emptyRoundRecord(s),companionReady:ready};
  const second=buildCombatRound(s,{kind:'defend'});
  assert.equal(event(second,m).label,'정신 감응');
  assert.equal(second.record.companionReady[y+':ability'],3);
  s.tower.combatRules.encounters[11].companionUses[y+':ability']=1;
  assert.equal(event(buildCombatRound(s,{kind:'defend'}),m).label,'반향');
});
