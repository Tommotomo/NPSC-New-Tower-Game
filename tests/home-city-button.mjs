// 새 화면에서도 거처를 정할 수 있게 여관 옆에 거처 단추를 둔다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, validateRecord} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {homeCityId} from '../dist/game/home-city.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {innStayPreview} from '../dist/game/town-inns.js';
import {restPlan} from '../dist/game/world-clock.js';
import {homeDwellingDialogHTML} from '../dist/ui/campfire.js';
import {sceneView, townHomeButton, townInnButton} from '../dist/ui/views.js';
import {readFileSync} from 'node:fs';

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
  assert.equal(townHomeButton(s), '', '현재 거처에서는 상단 바에 거처 정리 단추를 두지 않고 내 거처 창 안으로 옮긴다');

  const dialogHtml = homeDwellingDialogHTML(s, innStayPreview(s, 8));
  assert.match(dialogHtml, /class="home-hero"/);
  assert.match(dialogHtml, /내 거처 · 종문성/);
  assert.match(dialogHtml, /무료 휴식/);
  assert.match(dialogHtml, /class="home-vital-grid"/);
  assert.match(dialogHtml, /class="home-perk-list"/);
  assert.match(dialogHtml, /class="home-perk-badge is-ok dossier-mono">휴식 버프<\/span>/);
  assert.match(dialogHtml, /class="home-perk-badge is-em dossier-mono">도시 특전<\/span>/);
  assert.match(dialogHtml, /class="home-perk-badge is-sub dossier-mono">상시 단골<\/span>/);
  assert.match(dialogHtml, /class="home-manage-bar"/);
  assert.match(dialogHtml, /data-act="inn-edit-home"/);
  assert.match(dialogHtml, /data-act="inn-leave-home" data-id="bellgate"/);
  assert.match(dialogHtml, /거처 정리/);

  // 낮잠자기(1·2·4·6시간)가 「기상 시각 · 다음 날 아침」 위에 놓인다.
  const napIndex = dialogHtml.indexOf('<legend>낮잠자기</legend>');
  const wakeIndex = dialogHtml.indexOf('<legend>기상 시각 · 다음 날 아침</legend>');
  assert.ok(napIndex >= 0 && wakeIndex > napIndex, '낮잠자기는 기상 시각 위에 있어야 한다');
  for (const h of [1, 2, 4, 6]) {
    assert.match(dialogHtml, new RegExp(`data-kind="nap" value="${h}"><span>${h}시간<`));
  }

  // 도시에서는 모닥불 버튼을 숨기고, 탑 안 등 비도시에서만 모닥불 버튼을 보여 준다.
  assert.doesNotMatch(sceneView({state: s, companion: null}), /data-act="campfire-open"/);
  const towerState = climber();
  towerState.place = 'tower1';
  assert.match(sceneView({state: towerState, companion: null}), /data-act="campfire-open"/);

  // 낮잠 실행 시 시간 경과·부분 회복·기록 저장이 정상 동작한다.
  const beforeMinutes = s.clock.elapsedMinutes;
  advanceScene(s, {kind: 'nap', hours: 6, expectedTurn: s.turn}, false);
  validateRecord(s);
  assert.equal(s.clock.elapsedMinutes, beforeMinutes + 360);
  assert.match(s.log.at(-1).text, /낮잠 휴식/);
  assert.throws(() => restPlan(s, {kind: 'nap', hours: 3}), /1시간, 2시간, 4시간, 6시간/);

  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(d3Css, /\.inn-dialog\.is-home-dialog \.home-perk-badge \{ width:68px; min-width:68px;/);
  const baseCss = readFileSync(new URL('../dist/ui/tactical-dossier.css', import.meta.url), 'utf8');
  assert.match(baseCss, /\.home-perk-badge \{[\s\S]*?width:\s*66px;[\s\S]*?min-width:\s*66px;/);
});

test('다른 도시는 이사할 수 있을 때만 「이사 · 20닢」을 보이고, 진행 중인 장면이 있으면 막는다', () => {
  const s = climber();
  performFieldAction(s, {type: 'home-settle', id: 'bellgate', expectedRevision: s.field.revision});
  moveTo(s, 'redforge');
  assert.equal(townHomeButton(s), '', '이사할 도시의 평판이 모자라면 단추를 세우지 않는다');
  for (let i = 0; i < 3; i++) s.log.push({id:crypto.randomUUID(),role:'system',place:s.place,turn:s.turn,text:'동네 활동',cityEvent:'standing-'+i,stroll:{}});
  const move = townHomeButton(s);
  assert.match(move, /이사 · 동 20/);
  assert.doesNotMatch(move, /disabled/);
  assert.match(attr(move,'data-confirm'), /이사 비용 동 20/);
  const notebook=renderStatusNotebook(s);
  assert.match(notebook,/이사 비용 동 20/);
  assert.match(notebook,/동화 20닢으로 바로 재정착/);
  assert.doesNotMatch(move+notebook,/14일간 재이사|14일을 기다려|14일 동안 다시/);
  const arrival=s.clock.elapsedMinutes;
  performFieldAction(s,{type:'home-settle',id:attr(move,'data-id'),expectedRevision:Number(attr(move,'data-revision'))});
  assert.equal(s.field.coins,80);
  assert.equal(homeCityId(s),'redforge');
  assert.equal(s.clock.elapsedMinutes,arrival);
  validateRecord(s);
  const fresh = climber();
  fresh.pendingReply = {id: 'x'};
  assert.match(townHomeButton(fresh), /disabled/);
});

test('정리 후 재정착 조건을 충족하지 못한 경우에도 무료라고 표시하지 않는다',()=>{
  const s=climber();
  for (const type of ['home-settle','home-leave']) performFieldAction(s,{type,id:s.place,expectedRevision:s.field.revision});
  const blocked=townHomeButton(s);
  assert.match(blocked,/이사 · 동 20/);
  assert.match(blocked,/얼굴을 앎/);
  assert.match(blocked,/disabled/);
  assert.doesNotMatch(blocked,/무료|data-confirm/);
  assert.throws(()=>performFieldAction(s,{type:'home-settle',id:s.place,expectedRevision:s.field.revision}),/얼굴을 앎/);
  assert.equal(s.field.coins,100);
  assert.equal(homeCityId(s),null);
});

test('주거 도시 후보가 아닌 곳(탑 안)에는 거처 단추가 없다', () => {
  const s = climber();
  s.place = 'tower1';
  assert.equal(townHomeButton(s), '');
});
