// 전투 지휘줄 두 줄(12월 20일): 종이 아래에는 적 한 줄과 내 행동 한 줄만 둔다.
// 동료 행동 · 동행 동물 · 진형 · 협동 · 순서는 「편성」 칩이 여는 서랍으로, 다른 조우는 적 줄의 칩으로 접는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, validateRecord} from '../dist/game/engine.js';
import {initialCats, CATS} from '../dist/game/cats.js';
import {changeParty} from '../dist/game/party.js';
import {changePlayResource} from '../dist/game/play-resources.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {combatRoundView} from '../dist/game/combat-round.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {partyRoundDock, partyRoundPanel} from '../dist/ui/party-round-panel.js';
import {sceneEncounterBars} from '../dist/ui/encounter-bar.js';

const DAY = 24 * 60;
const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

function fightState({floor = 23, party = [], pet = false} = {}) {
  const state = createGame({name: '등반자', sheet: {level: '12', stats: {STR: 18, DEX: 16, INT: 14, VIT: 16, WIS: 12, LUK: 12}, resources: {hp: 100, maxHp: 100, mp: 20, maxMp: 20}}});
  state.id = 'combat-dock-two-rows';
  const floors = Array.from({length: Math.max(30, floor) + 1}, (_, i) => i);
  const visited = floors.map(f => 'tower' + f);
  state.place = 'tower' + floor;
  state.visited = [...new Set([...state.visited, ...visited])];
  state.discovered = [...new Set([...state.discovered, ...visited])];
  state.clock = {...state.clock, elapsedMinutes: 10 * DAY + 600};
  Object.assign(state.tower, {
    activeFloor: floor, highestFloor: floors.length - 1, exploredFloors: floors,
    clearedFloors: floors.filter(f => f !== floor), observedFloors: floors.slice(1), hornObserved: true, cats: initialCats(state.id),
  });
  for (const name of party) changeParty(state, 'join', name);
  if (pet) {
    const spec = CATS.find(entry => entry.family === 'hunter');
    state.tower.cats.owned = [{id: spec.id, points: 45, fedDay: null, firsts: [], minutes: 0}];
    state.tower.cats.active = {id: spec.id, since: 0};
  }
  validateRecord(state);
  return state;
}
const pad = state => expeditionActionPad(state, cityActions(state), 'discover-city');
const count = (html, needle) => html.split(needle).length - 1;

test('renewal combat dock keeps one action row; the party panel moves into the squad drawer', () => renewal(() => {
  const state = fightState({party: ['위재이', '남라온'], pet: true});
  const view = combatRoundView(state);
  assert.ok(view && view.members.length === 2 && view.pet);
  const html = pad(state);
  assert.match(html, /<section class="expedition-action-pad is-dock" aria-label="전투 지휘">/);
  // 서랍(닫힘)이 내 행동 줄 앞에 있고, 그 안에 동료 칸 · 동물 줄 · 순서가 그대로 들어 있다
  const squadAt = html.indexOf('<div class="d3-squad"'), rowAt = html.indexOf('<div class="d3-my-row"');
  assert.ok(squadAt > 0 && squadAt < rowAt);
  assert.match(html, /<div class="d3-squad" id="d3-squad" data-squad role="group" aria-label="편성">/);
  const squad = html.slice(squadAt, rowAt);
  for (const part of ['class="ds-section-head d3-squad-top"', 'class="prc-pet-bar"', 'class="prc-roster"', 'class="prc-q"']) assert.ok(squad.includes(part), part);
  assert.equal(count(squad, 'class="prc-rcard'), 2);
  // 내 행동 줄: 공격 셋 · 방어 · 「더 보기」 · 맨 끝에 편성 칩 하나
  const row = html.slice(rowAt);
  assert.equal(count(row, 'd3-my-btn is-attack'), 3);
  assert.match(row, /data-tactic="defend"/);
  assert.equal(count(row, 'data-squad-toggle'), 1);
  assert.ok(row.lastIndexOf('data-squad-toggle') > row.lastIndexOf('d3-my-menu'), '칩은 줄의 마지막');
  assert.match(row, /class="d3-squad-chip" data-squad-toggle aria-expanded="false" aria-controls="d3-squad" aria-label="편성 열기 · 동료 2명 · [^"]* 자동 참전 · 진형 [^"]+ · 협공 게이지 0\/100"/);
  // 칩: 동료 얼굴 둘(체력 막대) + 동물 하나 + 진형
  assert.equal(count(row, 'class="d3-squad-face"'), 2);
  assert.equal(count(row, 'class="d3-squad-face is-pet"'), 1);
  assert.equal(count(row, 'class="d3-squad-hp"'), 2);
  assert.match(row, /<b class="d3-squad-tactic">(?:공세|균형|수비)<\/b>/);
  // 동료 칸: 누르면 뜨던 목록 대신 행동 단추가 칸 안에 바로 있다
  assert.doesNotMatch(html, /prc-rnow|prc-rpop|data-prc-open/);
  assert.equal(count(squad, 'class="prc-rplan"'), 2);
  assert.ok(count(squad, 'data-act="combat-plan"') >= 8, '동료마다 행동 단추 넷');
}));

test('retreat stays inside 「더 보기」 until the fight turns dangerous', () => renewal(() => {
  const calm = fightState({party: ['위재이']});
  const calmRow = pad(calm).split('<div class="d3-my-row"')[1];
  const more = calmRow.slice(calmRow.indexOf('<span>더 보기</span>'));
  assert.ok(more.includes('data-tactic="retreat"'), '평소에는 더 보기 안');
  assert.ok(calmRow.indexOf('data-tactic="retreat"') > calmRow.indexOf('<span>더 보기</span>'));
  assert.match(more, /<div class="d3-my-more-tools">/);

  const hurt = fightState({party: ['위재이']});
  changePlayResource(hurt, 'hp', -60);
  const hurtRow = pad(hurt).split('<div class="d3-my-row"')[1];
  assert.ok(hurtRow.includes('data-tactic="retreat"'));
  assert.ok(hurtRow.indexOf('data-tactic="retreat"') < hurtRow.indexOf('<span>더 보기</span>'), '체력이 절반 아래면 줄에 나온다');
}));

test('solo climber gets an order chip without faces; other themes keep the panel inline', () => {
  renewal(() => {
    const solo = fightState();
    const {chip, panel} = partyRoundDock(solo);
    assert.match(chip, /aria-label="순서 열기"/);
    assert.match(chip, /<span class="d3-squad-label">순서<\/span>/);
    assert.doesNotMatch(chip, /d3-squad-face|d3-squad-tactic/);
    assert.match(panel, /class="d3-squad is-solo"/);
    assert.match(panel, /class="prc-q"/);
  });
  // 리뉴얼이 아닌 결은 예전 원정 행동 패널 그대로(서랍 · 칩 없음)
  const state = fightState({party: ['위재이']});
  const html = pad(state);
  assert.doesNotMatch(html, /is-dock|d3-squad|data-squad/);
  assert.match(html, /class="exp-round-panel"/);
  assert.equal(partyRoundPanel(state).includes('d3-squad'), false);
});

test('during a round the other encounters fold into one chip on the enemy line', () => renewal(() => {
  const state = fightState({party: ['위재이']});
  const trace = cityActions(state).map(row => row.id).find(id => /-monster-(?:.*-)?trace$/u.test(id));
  assert.ok(trace, '이 층에 선택 조우가 있다');
  const before = sceneEncounterBars(state);
  assert.equal(count(before, '<article class="encounter-bar'), 1);
  assert.doesNotMatch(before, /encounter-others/);

  state.log.push({role: 'system', place: state.place, cityEvent: trace, text: '흔적을 따라가 다른 몬스터를 찾았다.'});
  const html = sceneEncounterBars(state);
  assert.equal(count(html, '<article class="encounter-bar'), 1, '줄은 여전히 하나');
  assert.ok(html.includes(combatRoundView(state).enemy));
  assert.match(html, /<details class="encounter-more encounter-others" name="d3-combat-pop"><summary aria-label="다른 조우 1건 · [^"]+ · 비전투 조우"><span class="encounter-others-count">\+1<\/span><span class="encounter-others-label">[^<]+ · 비전투 조우<\/span><\/summary>/);
  assert.match(html, /<div class="encounter-more-body"><p><b>[^<]+ · 일반 몬스터<\/b>비전투 조우<\/p>/);
  assert.match(html, /<p><b>대응 단서<\/b>/);
  // 리뉴얼이 아닌 결은 조우 막대를 모두 그린다
  delete globalThis.document;
  assert.equal(count(sceneEncounterBars(state), '<article class="encounter-bar'), 2);
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
}));
