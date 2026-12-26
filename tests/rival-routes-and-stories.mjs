import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {hasPersonalStories, personalStories, privateConversation} from '../dist/game/personal-stories.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {activeRivals, rivalRecord, rivalSceneRule, rivalSummaryView} from '../dist/game/rival-routes.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

const NEW_18 = [
  '사공묵', '백해든', '위재이', '편도아', '하늘', '남라온', '도의현', '위새봄',
  '연혜성', '태사랑', '명이한', '탁나비', '남궁헌', '강서하', '미리암', '카인', '윤가람', '쿠두니',
];

const actionIds = state => cityActions(state).map(a => a.id);
const runAction = (state, id) => {
  const action = cityActions(state).find(a => a.id === id);
  assert.ok(action, `expected action ${id} at ${state.place}`);
  assert.ok(!action.blocked, `action ${id} blocked: ${action.blocked}`);
  return advanceScene(state, {kind: 'discover', discovery: id, expectedTurn: state.turn}, false);
};

test('all 18 newly expanded fixed NPCs have 2 unique personal stories gated at 60 and 90', () => {
  const canonDump = JSON.stringify(castCanon);
  for (const name of NEW_18) {
    assert.equal(hasPersonalStories(name), true, `${name} should have personal stories`);
    const closed = personalStories(name, {trust: 59});
    assert.equal(closed.filter(r => r.open).length, 0);
    const first = personalStories(name, {trust: 60});
    assert.equal(first.filter(r => r.open).length, 1);
    const all = personalStories(name, {trust: 90});
    assert.equal(all.filter(r => r.open).length, 2);
    assert.notEqual(all[0].keyword, all[1].keyword);
    assert.notEqual(all[0].title, all[1].title);
    for (const row of all) {
      assert.ok(row.question.includes(row.keyword), `${name} question must contain keyword ${row.keyword}`);
      assert.ok(row.scene.length > 10 && row.line.length > 10);
      assert.ok(!canonDump.includes(row.line), `${name} line must be private, not copied verbatim from castCanon`);
      const single = privateConversation(name, {trust: 90}, null, row.question);
      assert.equal(single.length, 1, `${name} question should resolve uniquely`);
      assert.equal(single[0].title, row.title);
    }
  }
});

test('negative affinity opens 3-stage rival route and completes into certified rival', () => {
  // 종루·주민회 시작 시 가나안 3간부(모세·미리암·카인)는 -20으로 자동 대립한다.
  const s = createGame({name: '서기손', affiliation: 'bellwatch:clerk'});
  assert.equal(characterAffinities(s).get('모세').score, -20);
  // 모세와 마주친 상태
  s.encounter = '모세';
  s.scenePeople = ['모세'];
  assert.ok(actionIds(s).includes('rival:모세:step1:clash'));
  assert.ok(actionIds(s).includes('rival:모세:step1:cold'));

  // 1단계 맞수 각인
  runAction(s, 'rival:모세:step1:clash');
  assert.deepEqual(rivalRecord(s, '모세'), {stage: 1, stance: 'rival'});
  assert.equal(s.field.focused, true);
  assert.match(rivalSceneRule(s), /날 선 라이벌/);

  // 2단계 불편한 공동 임무 → 맞수 유지
  runAction(s, 'rival:모세:step2:debt');
  assert.deepEqual(rivalRecord(s, '모세'), {stage: 2, stance: 'rival'});

  // 3단계 끝장 담판 → 공인된 맞수 확정
  runAction(s, 'rival:모세:step3:rival');
  assert.deepEqual(rivalRecord(s, '모세'), {stage: 3, stance: 'rival'});
  assert.equal(activeRivals(s)[0].mastered, true);
  assert.match(rivalSceneRule(s), /공인된 맞수/);
  assert.match(renderStatusNotebook(s, 'status'), /공인된 맞수/);
  validateRecord(s);
});

test('hostile relationship can reconcile through 3-stage arc and restore positive standing', () => {
  const s = createGame({name: '불화손'}, {firstMeeting: '사현서', travelTogether: false});
  // 사현서와 크게 충돌 (-45)
  s.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: 'bellgate',
    turn: s.turn,
    text: '갈등',
    affinityShift: [{person: '사현서', points: -45}],
  });
  assert.equal(characterAffinities(s).get('사현서').score, -45);
  assert.match(rivalSceneRule(s), /강하게 경계·적대/);

  runAction(s, 'rival:사현서:step1:cold');
  assert.equal(characterAffinities(s).get('사현서').score, -50);

  runAction(s, 'rival:사현서:step2:thaw');
  assert.equal(characterAffinities(s).get('사현서').score, -25);

  runAction(s, 'rival:사현서:step3:reconcile');
  assert.ok(characterAffinities(s).get('사현서').score >= 15);
  assert.equal(rivalRecord(s, '사현서').stance, 'reconciled');
  assert.ok(rivalSummaryView(s).some(r => r.name === '사현서' && r.stance === 'reconciled'));
  validateRecord(s);
});

test('non-custom fixed NPC (남라온) also generates tailored rival arc', () => {
  const s = createGame({name: '까칠손'}, {firstMeeting: '남라온', travelTogether: false});
  s.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: 'bellgate',
    turn: s.turn,
    text: '갈등',
    affinityShift: [{person: '남라온', points: -25}],
  });
  assert.ok(actionIds(s).includes('rival:남라온:step1:clash'));
  runAction(s, 'rival:남라온:step1:clash');
  runAction(s, 'rival:남라온:step2:debt');
  runAction(s, 'rival:남라온:step3:rival');
  assert.equal(rivalRecord(s, '남라온').stage, 3);
  validateRecord(s);
});
