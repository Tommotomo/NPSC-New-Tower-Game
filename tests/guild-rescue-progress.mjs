import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, setLocation} from '../dist/game/engine.js';
import {initialGuild, guildRescueBoard} from '../dist/game/guild.js';
import {rescueCoins} from '../dist/game/guild-data.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {applyGuildRescueProgress, recoverGuildRescueProgress} from '../dist/game/guild-rescue-progress.js';

const who = '모아린';
function fixture({branch = 'hq', acceptedPlace = 'tower0'} = {}) {
  const state = createGame({name:'구조 시험', sheet:{level:'30'}});
  state.tower.clearedFloors = Array.from({length:40}, (_, i) => i + 1);
  state.field.guild = initialGuild();
  state.field.guild.rescue = {enrolled:true, anchorDay:1, seenPin:null, active:{
    id:'grs.1', kind:'crevice', floor:38, partner:'남라온', solo:false, branch, handoff:'infirmary', acceptedDay:1,
    person:{name:who, origin:'charwood', job:'광석 감정사', habit:'날씨를 이야기한다'},
  }};
  state.turn = 1;
  setLocation(state, acceptedPlace);
  state.log.push({id:'accepted', role:'system', turn:1, place:acceptedPlace, text:'붉은 핀을 받았다.', fieldAction:'guild-rescue-accept',
    guildRescue:{id:'grs.1', step:0, accepted:true, floor:38, kind:'crevice'}});
  return state;
}

function scene(state, gm, place = state.place) {
  state.turn++;
  setLocation(state, place);
  const id = 'player-' + state.turn;
  state.log.push({id, role:'player', turn:state.turn, place, text:'구조를 이어간다.'},
    {id:'gm-' + state.turn, role:'gm', turn:state.turn, place, text:gm, replyTo:id, source:'ai'});
  return {id, gm, source:'ai', structured:true};
}
const ledger = '서기가 장부를 펼쳤다. 장부의 날짜 칸을 넘겼다. 기록에는 ‘모아린, 광석 감정사’라는 이름이 있었다.';
const found = '모아린의 얼굴과 오른쪽 어깨가 드러났고 눈꺼풀이 깜박였다.';
const carried = '모아린을 틈 밖의 안전한 자리로 옮겼다.';
const handed = '모아린을 구난소 의료진에게 인계했다.';

function toCarry(state) {
  applyGuildRescueProgress(state, scene(state, ledger, 'tower0'));
  applyGuildRescueProgress(state, scene(state, found, 'tower38'));
}

test('확정 장부/발견/운반/인계는 한 장면에 다음 단계 하나만, 정산은 한 번만 진행한다', () => {
  const state = fixture(), clock = structuredClone(state.clock), coins = state.field.coins, xp = earnedXp(state);
  const options = scene(state, ledger);
  assert.deepEqual(applyGuildRescueProgress(state, options).map(r => r.step), [1]);
  assert.deepEqual(applyGuildRescueProgress(state, options), []);
  const search = scene(state, found, 'tower38');
  search.questUpdates = [{questId:'grs.1', action:'step', step:'bird', evidence:found}];
  assert.equal(applyGuildRescueProgress(state, search)[0].receipt.guildRescue.choice, 'bird');
  const carry = applyGuildRescueProgress(state, scene(state, carried));
  assert.equal(carry[0].receipt.guildRescue.choice, 'narrated');
  assert.equal(carry[0].receipt.guildRescue.check, undefined);
  assert.equal(state.field.coins, coins);
  const final = scene(state, handed, 'tower0');
  final.questUpdates = [{questId:'grs.1', action:'complete', step:null, evidence:handed, coins:99999}];
  assert.equal(applyGuildRescueProgress(state, final)[0].settled, true);
  assert.equal(state.field.coins - coins, rescueCoins(38));
  assert.equal(earnedXp(state) - xp, 100);
  assert.equal(state.field.guild.rescue.active, null);
  assert.deepEqual(applyGuildRescueProgress(state, final), []);
  assert.deepEqual(state.clock, clock, 'narration has already accounted for elapsed time');
});

test('예정, 인용, 전언, 다른 대상, 다른 층, 아직 끼인 몸은 완료 근거가 아니다', () => {
  for (const gm of [
    '모아린을 틈 밖으로 꺼낼 계획이다.',
    '“모아린을 구출했다.”라고 누군가 말했다.',
    '모아린을 구출했다고 들었다.',
    '모아린은 아직 틈 안에 있다. 다른 조난자를 안전한 자리로 옮겼다.',
    '모아린을 안전한 자리로 옮겼지만 허리 아래쪽은 아직 깊게 걸려 있었다.',
    '모아린을 구출했는지 물었다.',
    '모아린의 팔을 틈 밖의 안전한 자리로 옮겼다.',
    '모아린 곁에서 큰 바위를 꺼냈다.',
    '모아린을 바라보며 큰 바위를 꺼냈다.',
  ]) {
    const state = fixture();
    toCarry(state);
    assert.deepEqual(applyGuildRescueProgress(state, scene(state, gm)), [], gm);
    assert.equal(guildRescueBoard(state).active.nextStep, 3);
  }
  const state = fixture();
  toCarry(state);
  assert.deepEqual(applyGuildRescueProgress(state, scene(state, carried, 'tower37')), []);
});

test('complete 필드와 보상 숫자로 단계 생략이나 현장 인계를 할 수 없다', () => {
  const state = fixture();
  const coins = state.field.coins;
  const options = scene(state, handed);
  options.questUpdates = [{questId:'grs.1', action:'complete', evidence:handed, coins:99999}];
  assert.deepEqual(applyGuildRescueProgress(state, options), []);
  toCarry(state);
  applyGuildRescueProgress(state, scene(state, carried));
  assert.deepEqual(applyGuildRescueProgress(state, scene(state, handed, 'tower38')), []);
  assert.deepEqual(applyGuildRescueProgress(state, scene(state, '모아린을 위한 보고서를 구난소 의료진에게 인계했다.', 'tower0')), []);
  for (const gm of ["'모아린을 의료진에게 인계했다'라고 남라온이 말했다.", '모아린을 의료진에게 인계했다고 남라온이 주장했다.', '모아린을 의료진에게 인계했다고 생각했다.', '모아린을 의료진에게 인계했다는 보고가 전해졌다.', '모아린을 의료진에게 인계했다고 짐작했다.']) {
    assert.deepEqual(applyGuildRescueProgress(state, scene(state, gm, 'tower0')), [], gm);
  }
  assert.equal(state.field.coins, coins);
});

test('조난자의 짐이나 지도 발견은 사람 발견으로 처리하지 않는다', () => {
  const state = fixture();
  applyGuildRescueProgress(state, scene(state, ledger));
  assert.deepEqual(applyGuildRescueProgress(state, scene(state, '모아린의 짐을 발견했다.', 'tower38')), []);
  assert.equal(guildRescueBoard(state).active.nextStep, 2);
});

test('대상 이름 없는 일반 행동과 잘못된 구조 id만으로 진행을 만들지 않는다', () => {
  const state = fixture();
  const options = scene(state, '서기가 장부를 펼쳤다.');
  options.questUpdates = [{questId:'grs.999', action:'step', step:'ledger', evidence:options.gm}];
  assert.deepEqual(applyGuildRescueProgress(state, options), []);
  assert.deepEqual(applyGuildRescueProgress(state, scene(state, '서기는 모아린의 장부를 읽고 싶었다.')), []);
});

test('단추 영수증이나 장면 조회의 AI 서술은 추가 구조 단계를 만들지 않는다', () => {
  for (const aftermath of [[{guildRescue:{id:'grs.1',step:1}}], [{topic:'player.sheet'}], [{topic:'cast.record'}]]) {
    const state = fixture();
    assert.deepEqual(applyGuildRescueProgress(state, {...scene(state, ledger), aftermath}), []);
  }
});

test('예전 장부/찾기/운반만 tail에 복구하고 기존 로그·보상·시계는 그대로 둔다', () => {
  const state = fixture({branch:'redforge', acceptedPlace:'sailport'});
  scene(state, ledger, 'sailport');
  scene(state, found + ' 허리 아래쪽에는 짐틀이 아직 깊게 걸려 있었다.', 'tower38');
  scene(state, carried);
  scene(state, handed, 'tower0');
  const oldLog = state.log.slice(), coins = state.field.coins, items = structuredClone(state.items), clock = structuredClone(state.clock);
  state.completedScene = {id:'stale', stamp:'before-recovery'};
  const out = recoverGuildRescueProgress(state);
  assert.deepEqual(out.map(r => r.step), [1,2,3]);
  assert.deepEqual(out.map(r => r.receipt.recoveredFrom.turn), [2,3,4]);
  assert.ok(out.every(r => r.receipt.turn === state.turn && !r.settled));
  assert.ok(oldLog.every((line,index) => state.log[index] === line), 'sealed log entries and indexes are untouched');
  assert.equal(guildRescueBoard(state).active.nextStep, 4);
  assert.equal(state.field.coins, coins);
  assert.deepEqual(state.items, items);
  assert.deepEqual(state.clock, clock);
  assert.equal(state.completedScene, undefined);
  assert.deepEqual(recoverGuildRescueProgress(state), []);
});

test('하나의 과거 장면으로 모든 단계를 복구하지 않으며 수락 전 서술은 무시한다', () => {
  const state = fixture();
  state.log.unshift({id:'old', role:'gm', turn:0, place:'tower0', text:ledger});
  scene(state, found, 'tower38');
  assert.deepEqual(recoverGuildRescueProgress(state), []);
  scene(state, ledger + found + carried, 'tower0');
  assert.deepEqual(recoverGuildRescueProgress(state).map(r => r.step), [1]);
});

test('되돌린 뒤 남은 원문만으로 복구하며 삭제된 미래 근거는 다시 적용하지 않는다', () => {
  const state = fixture();
  scene(state, ledger, 'tower0');
  scene(state, found, 'tower38');
  scene(state, carried);
  recoverGuildRescueProgress(state);
  // The rewind command truncates the log and restores the domain before this call.
  state.log = state.log.filter(line => line.turn <= 3);
  state.turn = 3;
  state.field.revision = 0;
  assert.deepEqual(recoverGuildRescueProgress(state).map(r => r.step), [1,2]);
  assert.equal(guildRescueBoard(state).active.nextStep, 3);
  state.log = state.log.filter(line => line.turn <= 1);
  state.turn = 1;
  assert.deepEqual(recoverGuildRescueProgress(state), []);
  assert.equal(guildRescueBoard(state).active.nextStep, 1);
});

test('응답 대기 중인 저장은 복구하지 않는다', () => {
  const state = fixture();
  scene(state, ledger);
  state.pendingReply = {id:'waiting'};
  assert.deepEqual(recoverGuildRescueProgress(state), []);
});
