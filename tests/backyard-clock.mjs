import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {correctWorldClock,initialWorldClock,sameClockBasis,validWorldClock,worldTime} from '../dist/game/world-clock.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {animalFamilyPromptContext} from '../dist/game/animal-family-context.js';
import {DRIED_ANCHOVY} from '../dist/game/cat-data.js';
import {animalFamilyView,claimAnimalBirth,feedNestCat,startAnimalBreeding} from '../dist/game/cats.js';
import {labResearched} from '../dist/game/lab-data.js';
import {claimFetch,fetchState,gardenPlots,labBench,plantSeed,startResearch,waterPlot} from '../dist/game/yard.js';
import {adoptLivestock,animalStatus,buyHay,claimExpedition,claimIncubation,feedLivestock,harvestLivestock,
  ranchViewData,startExpedition,startIncubation} from '../dist/game/ranch.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const ok=result=>{assert.equal(result.ok,true,result.reason);return result;};
const step=(state,command,pending=false)=>advanceScene(state,{...command,expectedTurn:state.turn},pending);

function fixture({late=true}={}) {
  const state=createGame({name:'뒤뜰 시계 검수',homeCity:'bellgate',sheet:{level:'5',
    stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:40,maxHp:40,mp:20,maxMp:20}}});
  state.createdAt='2026-12-04T00:00:00.000Z';
  state.clock=initialWorldClock(state.createdAt);
  if (late) correctWorldClock(state,{date:'2026-12-04',time:'23:40'});
  const floors=Array.from({length:22},(_,n)=>n);
  state.visited=[...new Set([...state.visited,...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{highestFloor:21,exploredFloors:floors,clearedFloors:floors.slice(0,21),
    observedFloors:floors.slice(1,21),hornObserved:true});
  state.field.coins=500;
  state.tower.cats.owned=['cheese','mackerel','coal','rust'].map(id=>({id,points:15,fedDay:null,firsts:[],minutes:0}));
  state.items['loot.Z07.2']=1;
  state.items['loot.Z01.3']=1;
  state.items['item.ranch.dino-egg']=1;
  state.items[DRIED_ANCHOVY.id]=10;
  plantSeed(state,0,'loot.Z07.2');
  // Dispatch the other pets so their passive jobs do not change the timers.
  ok(startExpedition(state,'bellgate',['coal','rust']));
  waterPlot(state,0);
  claimFetch(state);
  ok(feedNestCat(state,'mackerel'));
  startResearch(state,'lab.horn-bell');
  ok(startIncubation(state,'Dragon'));
  ok(buyHay(state,10));
  const chicken=ok(adoptLivestock(state,'chicken','Orpington')).animal;
  ok(feedLivestock(state,chicken.uid));
  ok(startAnimalBreeding(state,'cheese','mackerel'));
  validateRecord(state);
  return state;
}

function clocks(state) {
  const ranch=ranchViewData(state);
  const birth=animalFamilyView(state).breeding.remainingMinutes;
  assert.equal(animalFamilyPromptContext(state,{words:'새끼를 기다린다.'}).nursery.remainingMinutes,birth,
    'the narrator receives the same birth countdown as the backyard');
  return {garden:gardenPlots(state)[0].left,lab:labBench(state).left,
    grow:ranch.animals[0].growLeft,incubator:ranch.incubator.left,
    expedition:ranch.expeditions[0].left,birth};
}

function nextMorning(state,before) {
  const time=worldTime(state);
  assert.deepEqual([time.year,time.month,time.dayOfMonth,time.time],[2026,12,5,'08:00']);
  for (const [name,left] of Object.entries(clocks(state))) {
    assert.equal(left,Math.max(0,before[name]-(8*60+20)),name+' advances by the displayed overnight interval');
  }
  assert.equal(gardenPlots(state)[0].wateredToday,false);
  assert.equal(gardenPlots(state)[0].canWater,true);
  assert.equal(fetchState(state).ok,true);
  assert.equal(ranchViewData(state).animals[0].fedToday,false);
  ok(feedNestCat(state,'mackerel'));
  ok(feedLivestock(state,state.tower.yard.ranch.animals[0].uid));
  waterPlot(state,0);
  assert.throws(()=>waterPlot(state,0),/오늘은 이미/u);
  assert.equal(feedNestCat(state,'mackerel').ok,false);
  validateRecord(state);
}

for (const [name,advance] of [
  ['roleplay',state=>{state.ui.rpFocus=true;step(state,{kind:'act',text:'다음 날 아침이 밝았다.'});}],
  ['campfire',state=>step(state,{kind:'rest-until-morning',hour:8})],
  ['residence',state=>step(state,{kind:'inn-rest',hour:8})],
  ['settings',state=>correctWorldClock(state,{date:'2026-12-05',time:'08:00'})],
]) {
  test(name+' midnight advances every backyard timer and refreshes daily care after a clock correction',()=>{
    let state=fixture();
    const before=clocks(state),elapsed=state.clock.elapsedMinutes;
    advance(state);
    if (name==='settings') assert.equal(state.clock.elapsedMinutes,elapsed,'calendar edits do not spend adventure minutes');
    state=reload(state);
    nextMorning(state,before);
  });
}

test('a pending roleplay date change commits backyard time once, including after saving and resuming',()=>{
  let state=fixture();
  state.ui.rpFocus=true;
  const before=clocks(state);
  step(state,{kind:'act',text:'다음 날 아침이 밝았다.'},true);
  assert.deepEqual(clocks(state),before,'uncommitted scenes do not mature crops or animals');
  state=reload(state);
  assert.deepEqual(clocks(state),before);
  const id=state.pendingReply.id;
  finishScene(state,id,{provider:'test',model:'test',text:JSON.stringify({gm:'다음 날 아침, 창문을 열었다.'})});
  state=reload(state);
  nextMorning(state,before);
});

test('forward settings changes finish research, production, incubation, dispatch and birth together',()=>{
  let state=fixture({late:false});
  const elapsed=state.clock.elapsedMinutes;
  correctWorldClock(state,{date:'2026-12-07',time:'08:00'});
  state=reload(state);
  assert.equal(state.clock.elapsedMinutes,elapsed);
  assert.equal(gardenPlots(state)[0].ready,true);
  assert.equal(labBench(state),null,'completed research clears the workbench slot automatically');
  assert.equal(labResearched(state,'lab.horn-bell'),true,'completed research unlocks its craft recipe');
  const chicken=state.tower.yard.ranch.animals[0];
  assert.equal(animalStatus(state,chicken).isBaby,false);
  assert.equal(animalStatus(state,chicken).produceReady,true);
  ok(harvestLivestock(state,chicken.uid));
  ok(claimIncubation(state));
  ok(claimExpedition(state,state.tower.yard.ranch.expeditions[0].id));
  ok(claimAnimalBirth(state));
  validateRecord(reload(state));
});

test('backward settings corrections preserve backyard progress and today’s care until the next displayed midnight',()=>{
  let state=fixture({late:false});
  correctWorldClock(state,{date:'2026-12-04',time:'12:00'});
  const before=clocks(state);
  correctWorldClock(state,{date:'2024-02-28',time:'23:40'});
  state=reload(state);
  assert.deepEqual(clocks(state),before,'moving the calendar backwards does not reverse growth or add future time');
  assert.equal(gardenPlots(state)[0].wateredToday,true);
  assert.equal(fetchState(state).ok,false);
  assert.equal(feedNestCat(state,'mackerel').ok,false);
  assert.equal(ranchViewData(state).animals[0].fedToday,true);
  step(state,{kind:'camp-wait',hours:1});
  state=reload(state);
  assert.deepEqual([worldTime(state).year,worldTime(state).month,worldTime(state).dayOfMonth,worldTime(state).time],
    [2024,2,29,'00:40']);
  for (const [name,left] of Object.entries(clocks(state))) assert.equal(left,Math.max(0,before[name]-60),name);
  assert.equal(gardenPlots(state)[0].wateredToday,false);
  assert.equal(fetchState(state).ok,true);
  assert.equal(ranchViewData(state).animals[0].fedToday,false);
  ok(feedNestCat(state,'mackerel'));
  validateRecord(state);
});

test('legacy calendar corrections preserve saved backyard timestamps and follow the next displayed midnight',()=>{
  let state=fixture({late:false});
  // An old save could move the displayed clock without recording backyard time.
  state.clock={...state.clock,calendarOffsetMinutes:15*60+40,
    dailyClockCorrections:[{elapsedMinutes:0,offsetMinutes:15*60+40}]};
  const before=clocks(state),yard=structuredClone(state.tower.yard),cats=structuredClone(state.tower.cats);
  state=reload(state);
  assert.deepEqual(state.tower.yard,yard);
  assert.deepEqual(state.tower.cats,cats);
  assert.deepEqual(clocks(state),before,'loading does not guess or replay earlier calendar edits');
  assert.equal(Object.hasOwn(state.clock,'backyardOffsetMinutes'),false);
  assert.equal(Object.hasOwn(state.clock,'backyardDayOffset'),false);
  assert.equal(gardenPlots(state)[0].wateredToday,true);
  step(state,{kind:'camp-wait',hours:1});
  state=reload(state);
  assert.equal(worldTime(state).time,'00:40');
  for (const [name,left] of Object.entries(clocks(state))) assert.equal(left,Math.max(0,before[name]-60),name);
  assert.equal(gardenPlots(state)[0].wateredToday,false);
  assert.equal(fetchState(state).ok,true);
  assert.equal(ranchViewData(state).animals[0].fedToday,false);
});

test('rewinding a turn after a forward settings edit restores backyard time without applying the edit twice',()=>{
  let state=fixture({late:false});
  correctWorldClock(state,{date:'2026-12-05',time:'08:00'});
  const corrected=structuredClone(state.clock),before=clocks(state);
  step(state,{kind:'camp-wait',hours:4});
  const after=clocks(state);
  state=reload(state);
  const target=turnRewindTarget(state,state.turn);
  assert.ok(target);
  rewindToBeforeTurn(state,target);
  state=reload(state);
  assert.deepEqual(state.clock,corrected);
  assert.deepEqual(clocks(state),before);
  assert.equal(correctWorldClock(state,{date:'2026-12-05',time:'08:00'}),false);
  step(state,{kind:'camp-wait',hours:4});
  assert.deepEqual(clocks(reload(state)),after);
});

test('completed scene replay and prose rerolls retain forward settings offsets and backyard growth',()=>{
  const reply=gm=>({provider:'test',model:'test',text:JSON.stringify({gm})});
  for (const correctionAfterReply of [false,true]) {
    let state=fixture({late:false});
    state.ui.rpFocus=true;
    if (!correctionAfterReply) correctWorldClock(state,{date:'2026-12-05',time:'08:00'});
    state=reload(state);
    step(state,{kind:'act',text:'창문을 열어 뒤뜰을 바라본다.'},true);
    finishScene(state,state.pendingReply.id,reply('뒤뜰의 나뭇잎이 흔들린다.'));
    if (correctionAfterReply) correctWorldClock(state,{date:'2026-12-05',time:'08:00'});
    state=reload(state);
    const before=clocks(state),clock=structuredClone(state.clock),target=completedSceneTarget(state);
    assert.equal(target.mode,correctionAfterReply ? 'prose' : 'replay');
    replaceCompletedScene(state,target,reply('뒤뜰에 바람이 불어온다.'));
    state=reload(state);
    assert.deepEqual(state.clock,clock);
    assert.deepEqual(clocks(state),before);
  }
});

test('invalid backyard clock metadata is rejected and offset changes invalidate a scene clock basis',()=>{
  const state=fixture({late:false}),base=structuredClone(state.clock);
  assert.equal(sameClockBasis(base,{...base,backyardOffsetMinutes:0,backyardDayOffset:0}),true);
  for (const key of ['backyardOffsetMinutes','backyardDayOffset']) {
    assert.equal(sameClockBasis(base,{...base,[key]:1}),false,key);
    for (const value of [-1,0.5,Number.MAX_SAFE_INTEGER+1]) {
      const bad={...base,[key]:value};
      assert.equal(validWorldClock(bad),false,key+'='+value);
      assert.throws(()=>validateRecord({...state,clock:bad}));
    }
  }
  for (const bad of [
    {...base,elapsedMinutes:60,backyardOffsetMinutes:Number.MAX_SAFE_INTEGER},
    {...base,elapsedMinutes:24*60,backyardDayOffset:Number.MAX_SAFE_INTEGER},
  ]) {
    assert.equal(validWorldClock(bad),false,'combined time must also fit a safe integer');
    assert.throws(()=>validateRecord({...state,clock:bad}));
  }
});
