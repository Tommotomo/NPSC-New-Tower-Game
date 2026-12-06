import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, discardPendingScene, finishScene} from '../dist/game/reply-turn.js';
import {replyControls} from '../dist/ui/reply-controls.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const link = {phase:'ready', model:'시험 모델', message:''};

test('보내려다 그만둔 행동은 기록에서 완전히 지워지고, 곧바로 새 행동을 보낼 수 있다', () => {
  const s = createGame({name:'지우는 이'});
  const before = {turn:s.turn, log:s.log.length, place:s.place, clock:s.clock.elapsedMinutes};
  advanceScene(s, {kind:'act', text:'광장 끝의 우물을 들여다본다.', expectedTurn:s.turn}, true);
  assert.ok(s.pendingReply, '모델 응답을 기다리는 대기 장면이 생긴다');
  const dropped = discardPendingScene(s, s.pendingReply.id);
  assert.equal(dropped.text, '광장 끝의 우물을 들여다본다.');
  assert.equal(s.pendingReply, undefined);
  assert.deepEqual({turn:s.turn, log:s.log.length, place:s.place, clock:s.clock.elapsedMinutes}, before);
  assert.ok(!s.log.some(line => line.text === '광장 끝의 우물을 들여다본다.'), '일지에 남지 않는다');
  validateRecord(s);
  const r = reload(s);
  assert.equal(r.pendingReply, undefined);
  advanceScene(s, {kind:'act', text:'우물 대신 종루를 올려다본다.', expectedTurn:s.turn}, true);
  finishScene(s, s.pendingReply.id);
  assert.equal(s.turn, before.turn + 1);
  assert.ok(s.log.some(line => line.text === '우물 대신 종루를 올려다본다.'));
  assert.ok(!s.log.some(line => line.text === '광장 끝의 우물을 들여다본다.'));
});

test('이동하려다 그만두면 제자리에 남는다', () => {
  const s = createGame({name:'제자리'});
  const place = s.place;
  advanceScene(s, {kind:'move', place:'redforge', expectedTurn:s.turn}, true);
  discardPendingScene(s, s.pendingReply.id);
  assert.equal(s.place, place);
  validateRecord(s);
});

test('대기 중인 행동에는 「행동 지우기」 단추가 붙고, 다른 행동은 지울 수 없다', () => {
  const s = createGame({name:'단추'});
  advanceScene(s, {kind:'act', text:'둘러본다.', expectedTurn:s.turn}, true);
  const html = replyControls({practice:false, pending:s.pendingReply, busy:false, link, failure:'요청을 중단했어.'});
  assert.match(html, /data-act="discard-pending"/);
  assert.match(html, /행동을 지우고 새로 적을 수 있어/);
  assert.doesNotMatch(replyControls({practice:false, pending:s.pendingReply, busy:true, link}), /discard-pending/, '작성 중에는 「요청 중단」만 보인다');
  assert.throws(() => discardPendingScene(s, 'other-id'), /지울 행동이 없어/);
});
