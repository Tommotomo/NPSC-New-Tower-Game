import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {canRemoveMetPerson, changeParty, includeScenePeople, partyRoster, removeMetPerson} from '../dist/game/party.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {snapshotHead, diffHead} from '../dist/game/cloud-save-delta.js';
import {captureTurnDomain, mergeTurnCheckpoint, recordTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderClimberBook} from '../dist/ui/climber-book.js';

const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

test('고정 인물·탑 안 특별 인물은 삭제할 수 없고 엑스트라·오류 낱말만 삭제할 수 있다', () => {
  for (const name of ['남라온', '사현서', '하늘', '모세', '마고', '보리 영감', '도톰']) {
    assert.equal(canRemoveMetPerson(name), false, name);
  }
  for (const name of ['짐꾼', '야간 짐꾼', '수린', '하나', '시선<', '준비실 보급 상인']) {
    assert.equal(canRemoveMetPerson(name), true, name);
  }
});

test('만난 사람 목록에서 엑스트라·오류 항목을 삭제하면 명단·관계·현장에서 사라지고 일지는 남는다', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  changeParty(state, 'meet', '시선<');
  changeParty(state, 'join', '짐꾼');
  changeParty(state, 'cooperate', '짐꾼');
  applyConfirmedUpdates(state, {id: crypto.randomUUID(), declaration: '나와 시선<은 경계하는 사이가 되었다.'});
  const logCountBefore = state.log.length;

  const headBefore = snapshotHead(state);
  assert.equal(removeMetPerson(state, '시선<'), true);
  assert.equal(removeMetPerson(state, '짐꾼'), true);
  assert.equal(removeMetPerson(state, '시선<'), false, '이미 삭제한 항목은 다시 바뀌지 않는다');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.deepEqual(restored.removedPeople, ['시선<', '짐꾼']);
  assert.equal(restored.log.length, logCountBefore, '기존 일지 기록은 지우지 않는다');

  const delta = diffHead(headBefore, snapshotHead(state));
  assert.deepEqual(delta.p_set.removedPeople, ['시선<', '짐꾼']);

  const roster = partyRoster(restored);
  assert.deepEqual(roster.travellers, ['남라온']);
  assert.ok(!roster.present.includes('시선<') && !roster.present.includes('짐꾼'));
  assert.ok(!roster.known.includes('시선<') && !roster.known.includes('짐꾼'));

  const model = statusData(restored);
  assert.ok(model.affinities.has('남라온'));
  assert.ok(!model.affinities.has('시선<') && !model.affinities.has('짐꾼'));
  assert.ok(!model.pastPeople.some(p => p.name === '시선<' || p.name === '짐꾼'));
  assert.ok(!model.nearby.some(p => p.name === '시선<' || p.name === '짐꾼'));
  assert.ok(!model.reportedRelationships.some(r => r.name === '시선<'));

  // 서술로 다시 넣으려 해도 돌아오지 않고, 메뉴로 직접 들이면 다시 복구된다.
  includeScenePeople(restored, ['시선<', '짐꾼']);
  assert.ok(!restored.scenePeople.includes('시선<') && !restored.scenePeople.includes('짐꾼'));
  assert.equal(changeParty(restored, 'meet', '짐꾼'), true);
  assert.deepEqual(restored.removedPeople, ['시선<']);
  assert.ok(partyRoster(restored).present.includes('짐꾼'));
  validateRecord(restored);
});

test('고정 인물·탑 안 특별 인물 삭제와 진행 중 삭제는 막는다', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  assert.throws(() => removeMetPerson(state, '남라온'), /고정 인물/);
  assert.throws(() => removeMetPerson(state, '마고'), /고정 인물/);

  changeParty(state, 'meet', '짐꾼');
  state.pendingReply = {id: crypto.randomUUID(), turn: state.turn};
  assert.throws(() => removeMetPerson(state, '짐꾼'), /진행 중인 장면/);
});

test('리뉴얼 수첩과 기존 수첩 모두 엑스트라·오류 항목에만 삭제 단추를 표시하고 삭제 뒤 숨긴다', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  changeParty(state, 'meet', '시선<');
  changeParty(state, 'meet', '짐꾼');
  changeParty(state, 'dismiss', '짐꾼');

  const classicBefore = renderStatusNotebook(state, 'status', {relationFilter: 'all'});
  assert.match(classicBefore, /data-act="remove-met-person" data-name="시선&lt;"/);
  assert.match(classicBefore, /data-act="remove-met-person" data-name="짐꾼"/);
  assert.doesNotMatch(classicBefore, /data-act="remove-met-person" data-name="남라온"/);

  const bookBefore = renewal(() => renderClimberBook(state, 'quest', {relationFilter: 'all'}));
  assert.match(bookBefore, /data-act="remove-met-person" data-name="시선&lt;"/);
  assert.match(bookBefore, /data-act="remove-met-person" data-name="짐꾼"/);
  assert.doesNotMatch(bookBefore, /data-act="remove-met-person" data-name="남라온"/);

  // 진행 중에는 삭제 단추를 잠근다.
  state.pendingReply = {id: crypto.randomUUID(), turn: state.turn + 1};
  const lockedBook = renewal(() => renderClimberBook(state, 'quest', {relationFilter: 'all'}));
  assert.match(lockedBook, /data-act="remove-met-person" data-name="짐꾼"[^>]*disabled/);
  delete state.pendingReply;

  removeMetPerson(state, '시선<');
  removeMetPerson(state, '짐꾼');

  const classicAfter = renderStatusNotebook(state, 'status', {relationFilter: 'all'});
  assert.doesNotMatch(classicAfter, /data-rel-person="시선&lt;"/);
  assert.doesNotMatch(classicAfter, /data-rel-person="짐꾼"/);
  assert.match(classicAfter, /data-rel-person="남라온"/);

  const bookAfter = renewal(() => renderClimberBook(state, 'quest', {relationFilter: 'all'}));
  assert.doesNotMatch(bookAfter, /data-rel-person="시선&lt;"/);
  assert.doesNotMatch(bookAfter, /data-rel-person="짐꾼"/);
  assert.match(bookAfter, /data-rel-person="남라온"/);
});

test('만난 사람 삭제 뒤 턴 되감기를 해도 상태 검증이 깨지지 않는다', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  const beforeTurn1 = captureTurnDomain(state);
  state.turn = 1;
  state.log.push(
    {id: crypto.randomUUID(), role: 'player', turn: 1, place: state.place, sceneAction: 'act', text: '주위를 살핀다.'},
    {id: crypto.randomUUID(), role: 'gm', turn: 1, place: state.place, text: '짐꾼이 지나간다.'},
  );
  changeParty(state, 'meet', '짐꾼');
  recordTurnCheckpoint(state, beforeTurn1, 1);

  const beforeZeroTurn = captureTurnDomain(state);
  removeMetPerson(state, '짐꾼');
  mergeTurnCheckpoint(state, beforeZeroTurn);
  validateRecord(state);

  const target = turnRewindTarget(state, 1);
  assert.ok(target);
  rewindToBeforeTurn(state, target);
  validateRecord(state);
  assert.equal(state.removedPeople, undefined);
  assert.ok(!state.scenePeople.includes('짐꾼'));
});
