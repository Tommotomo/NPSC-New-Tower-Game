import test from 'node:test';
import assert from 'node:assert/strict';
import {captureTurnDomain, compactTurnCheckpoints, mergeTurnCheckpoint, recordTurnCheckpoint, turnDomainChanges} from '../dist/game/turn-rewind.js';

// 배열은 바뀐 칸만 적는다. 덧붙은 칸은 길이만 되돌린다.
test('배열에 덧붙이거나 한 칸만 바꾸면 그 부분만 기록한다', () => {
  const before = {visited: ['a', 'b'], field: {boardQuests: [{id: 1, status: 'offered'}, {id: 2, status: 'offered'}]}};
  const after = {visited: ['a', 'b', 'c'], field: {boardQuests: [{id: 1, status: 'done'}, {id: 2, status: 'offered'}]}};
  assert.deepEqual(turnDomainChanges(before, after), [[['visited', 'length'], 2], [['field', 'boardQuests', '0', 'status'], 'offered']]);
});

test('배열이 줄어들면 이전 배열 전체를 기록한다', () => {
  assert.deepEqual(turnDomainChanges({visited: ['a', 'b']}, {visited: ['a']}), [[['visited'], ['a', 'b']]]);
});

test('새 기록에는 방식 표시(v 2)가 붙고, 같은 턴의 뒤따른 변화와 합쳐진다', () => {
  const state = {turn: 1, visited: ['a'], player: {name: 'x'}, log: []};
  const before = captureTurnDomain(state);
  state.turn = 2; state.visited.push('b');
  recordTurnCheckpoint(state, before);
  assert.deepEqual(state.turnCheckpoints, [{turn: 2, undo: [[['visited', 'length'], 1]], v: 2}]);
  const mid = captureTurnDomain(state);
  state.visited.push('c');
  mergeTurnCheckpoint(state, mid);
  assert.deepEqual(state.turnCheckpoints[0].undo, [[['visited', 'length'], 1]]);
});

test('예전 방식 기록을 줄여도 되돌린 결과가 같다', () => {
  const big = Array.from({length: 600}, (_, i) => ({id: i, note: 'x'.repeat(40)}));
  const state = {turn: 2, visited: ['a', 'b'], player: {name: 'x'}, log: [], field: {boardQuests: [...big, {id: 600, note: 'new'}]},
    turnCheckpoints: [{turn: 1, undo: [[['visited'], []]]}, {turn: 2, undo: [[['field', 'boardQuests'], big], [['visited'], ['a']]]}]};
  assert.equal(compactTurnCheckpoints(state), true);
  assert.deepEqual(state.turnCheckpoints[1], {turn: 2, undo: [[['visited', 'length'], 1], [['field', 'boardQuests', 'length'], 600]], v: 2});
  assert.deepEqual(state.turnCheckpoints[0], {turn: 1, undo: [[['visited', 'length'], 0]], v: 2});
  assert.equal(compactTurnCheckpoints(state), false);
});
