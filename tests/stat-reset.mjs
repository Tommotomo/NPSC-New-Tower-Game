import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat,resetStatAllocation,statGrowthView,statResetAvailable,STAT_RESET_VERSION} from '../dist/game/stat-growth.js';
import {playResource} from '../dist/game/play-resources.js';
import {statAllocation} from '../dist/ui/stat-allocation.js';

function climber(level=40) {
  const state=createGame({name:'초기화 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:30,maxMp:30}}});
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  return state;
}

function invest(state,key,amount) {
  const result=investStat(state,key,state.field.revision,amount);
  assert.ok(result.ok,result.reason);
  return result.state;
}

const attributes=state=>['STR','DEX','INT','VIT','WIS','LUK'].map(key=>[key,key,state.player.sheet.stats[key]]);

test('무료 초기화는 투자한 포인트를 모두 돌려주고, 체력·지혜로 늘린 최대 HP·MP도 되돌린다',()=>{
  let state=climber();
  assert.equal(statResetAvailable(state),false,'아직 쓴 포인트가 없으면 초기화할 것도 없다');
  const hp0=playResource(state,'hp'),mp0=playResource(state,'mp');
  state=invest(state,'STR',20);state=invest(state,'VIT',10);state=invest(state,'WIS',5);
  assert.equal(playResource(state,'hp').maximum,hp0.maximum+30);
  assert.equal(playResource(state,'mp').maximum,mp0.maximum+10);
  const earned=statGrowthView(state).earned;
  assert.equal(statResetAvailable(state),true);
  assert.match(statAllocation(state,attributes(state)),/data-act="stat-reset"/);

  const result=resetStatAllocation(state,state.field.revision);
  assert.ok(result.ok,result.reason);
  const after=result.state;
  assert.equal(result.refund,35);
  assert.deepEqual(Object.values(statGrowthView(after).allocated),[0,0,0,0,0,0]);
  assert.equal(statGrowthView(after).available,earned);
  assert.equal(playResource(after,'hp').maximum,hp0.maximum);
  assert.equal(playResource(after,'mp').maximum,mp0.maximum);
  assert.ok(playResource(after,'hp').current<=playResource(after,'hp').maximum);
  assert.deepEqual(after.career.statGrowth.freeResets,[STAT_RESET_VERSION]);
  assert.equal(after.log.at(-1).statReset,STAT_RESET_VERSION);
  validateRecord(after);
  const loaded=restoreRecord(structuredClone(after));
  assert.deepEqual(loaded.career.statGrowth.freeResets,[STAT_RESET_VERSION]);

  // 다시 찍으면 HP가 그대로 돌아오고, 두 번째 무료 초기화는 없다.
  const again=invest(after,'VIT',10);
  assert.equal(playResource(again,'hp').maximum,hp0.maximum+30);
  assert.equal(statResetAvailable(again),false);
  assert.doesNotMatch(statAllocation(again,attributes(again)),/data-act="stat-reset"/);
  const second=resetStatAllocation(again,again.field.revision);
  assert.equal(second.ok,false);
});

test('진행 중인 장면이나 바뀐 기록에서는 초기화하지 않는다',()=>{
  let state=invest(climber(),'STR',5);
  assert.equal(resetStatAllocation(state,state.field.revision-1).ok,false);
  const pending={...state,pendingReply:{id:'x'}};
  assert.equal(resetStatAllocation(pending,state.field.revision).ok,false);
});

test('잘못된 무료 초기화 기록은 저장 검증에서 걸러진다',()=>{
  const state=invest(climber(),'STR',5);
  const result=resetStatAllocation(state,state.field.revision);
  const broken=structuredClone(result.state);
  broken.career.statGrowth.freeResets=[STAT_RESET_VERSION+1];
  assert.throws(()=>validateRecord(broken));
});
