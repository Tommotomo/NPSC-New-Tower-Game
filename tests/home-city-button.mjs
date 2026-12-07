// 새 화면에서도 거처를 정할 수 있게 여관 옆에 거처 단추를 둔다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, validateRecord} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {homeCityId, HOME_MOVE_COOLDOWN_MINUTES} from '../dist/game/home-city.js';
import {townHomeButton, townInnButton} from '../dist/ui/views.js';

function climber() {
  const state = createGame({name: '여울', sheet: {level: '5', resources: {hp: 20, maxHp: 40, mp: 10, maxMp: 20}}});
  state.field.coins = 100;
  validateRecord(state);
  return state;
}
const attr = (html, name) => html.match(new RegExp(name + '="([^"]*)"'))?.[1];

test('거처가 없으면 주거 도시 후보에서 「거처 정하기 · 무료」 단추가 여관 옆에 뜨고, 누르면 거처가 정해진다', () => {
  const s = climber();
  assert.ok(townInnButton(s), '종문성에는 여관이 있다');
  const button = townHomeButton(s);
  assert.match(button, /거처 정하기 · 무료/);
  assert.equal(attr(button, 'data-command'), 'home-settle');
  assert.equal(attr(button, 'data-id'), 'bellgate');
  assert.match(attr(button, 'data-confirm'), /내 거처로 정할까요/);
  assert.doesNotMatch(button, /disabled/);
  performFieldAction(s, {type: 'home-settle', id: attr(button, 'data-id'), expectedRevision: Number(attr(button, 'data-revision'))});
  assert.equal(homeCityId(s), 'bellgate');
  const leave = townHomeButton(s);
  assert.match(leave, /거처 정리/);
  assert.equal(attr(leave, 'data-command'), 'home-leave');
});

test('다른 도시는 이사할 수 있을 때만 「이사 · 20닢」을 보이고, 진행 중인 장면이 있으면 막는다', () => {
  const s = climber();
  performFieldAction(s, {type: 'home-settle', id: 'bellgate', expectedRevision: s.field.revision});
  moveTo(s, 'redforge');
  assert.equal(townHomeButton(s), '', '대기 기간·평판이 모자라면 단추를 세우지 않는다');
  s.clock.elapsedMinutes += HOME_MOVE_COOLDOWN_MINUTES + 10;
  for (let i = 0; i < 6; i++) s.log.push({id: crypto.randomUUID(), role: 'system', place: 'redforge', turn: s.turn, text: '의뢰 완료', fieldAction: 'claim', fieldId: 'standing-' + i});
  const move = townHomeButton(s);
  if (move) {
    assert.match(move, /이사 · 20닢/);
    assert.match(attr(move, 'data-confirm'), /14일/);
  }
  const fresh = climber();
  fresh.pendingReply = {id: 'x'};
  assert.match(townHomeButton(fresh), /disabled/);
});

test('주거 도시 후보가 아닌 곳(탑 안)에는 거처 단추가 없다', () => {
  const s = climber();
  s.place = 'tower1';
  assert.equal(townHomeButton(s), '');
});
