import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame,moveTo} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {sceneView,sceneStoryBody,scenePopovers} from '../dist/ui/views.js';
import {cityActions} from '../dist/game/city-exploration.js';

const render = state => sceneView({state, companion:null});

test('integrated banner keeps navigation and bordered-action hooks inside the artwork', () => {
  const state = createTrainingGame({name:'단비'});
  const html = render(state);
  const banner = html.match(/<header class="vx-scene-art[\s\S]*?<\/header>/u)?.[0];
  assert.ok(banner);
  assert.match(banner, /지금 머무는 곳/u);
  assert.match(banner, /scene-banner-navigation[\s\S]*aria-label="인접 장소로 이동"/u);
  assert.match(banner, /data-act="campfire-open"/u);
  assert.match(banner, /data-act="toggle-rp-focus"/u);
  assert.doesNotMatch(banner, /던전 상시상점|data-shop-id="dungeon"/u);
  assert.doesNotMatch(html, /class="vx-scene-meta|class="stage-reading-head|id="stance-btn"/u);
  assert.equal((html.match(/data-scene-font-size/g) || []).length, 1);
  assert.match(html, /id="stage-reading-title" class="sr-only"/u);
  assert.match(html, /id="scene-send"/u);
});

test('history and reading controls share a toolbar without hiding the latest narration', () => {
  const state = createTrainingGame({name:'단비'});
  advanceScene(state, {kind:'act', text:'주변을 살핀다.', expectedTurn:state.turn}, false);
  const html = render(state);
  const toolbarStart = html.indexOf('class="stage-reading-toolbar"');
  const historyStart = html.indexOf('stage-history', toolbarStart);
  const controlsStart = html.indexOf('class="stage-reading-control-group"', toolbarStart);
  const playerStart = html.indexOf('class="stage-player-line', controlsStart);
  assert.ok(toolbarStart >= 0 && historyStart > toolbarStart && controlsStart > historyStart);
  assert.ok(playerStart > controlsStart);
  assert.match(html.slice(playerStart).replace(/<[^>]+>/gu, ''), /주변을 살핀다\./u);
  assert.match(html, /data-act="request-turn-rewind"/u);
  assert.match(html, /class="stage-gm-block"/u);
});

test('pending replies keep the composer editable and disable game actions after their relocation', () => {
  const state = createTrainingGame({name:'단비'});
  advanceScene(state, {kind:'act', text:'문을 연다.', expectedTurn:state.turn}, true);
  state.ui.draft = '다음 행동';
  const html = render(state);
  assert.match(html, /data-act="campfire-open"[^>]*disabled/u);
  assert.match(html, /data-act="toggle-rp-focus"[^>]*disabled/u);
  assert.match(html, /id="scene-send"[^>]*disabled/u);
  assert.doesNotMatch(html, /<textarea[^>]*disabled/u);
  assert.match(html, /다음 행동<\/textarea>/u);
  assert.match(html, /data-pending-declaration/u);
});

test('calendar and neighborhood actions move out of the transcript into named popups beside the inn', () => {
  const state=createGame({name:'단비'});
  moveTo(state,'redforge'); moveTo(state,'sailport');
  const html=render(state),body=sceneStoryBody(state,null);
  assert.doesNotMatch(body,/schedule-notebook|city-discoveries|data-act="discover-city"/u);
  assert.match(body,/stage-gm-block/u);
  assert.doesNotMatch(html,/scene-reticle-frame/u);
  // 일정 · 소식 · 둘러보기는 하나의 3탭 통합 팝업(hub)으로 합쳐졌다.
  assert.doesNotMatch(html,/data-scene-popup="schedule"/u);
  const hub=html.indexOf('data-scene-popup="hub"');
  const inn=html.indexOf('data-act="inn-open"');
  assert.ok(hub>0 && inn>hub);
  const popupHTML=scenePopovers(state);
  assert.equal((popupHTML.match(/popover="manual" role="dialog"/gu)||[]).length,1);
  assert.match(popupHTML,/aria-labelledby="scene-hub-title"/u);
  assert.match(popupHTML,/data-hub-tab="schedule"/u);
  assert.match(popupHTML,/data-hub-tab="news"/u);
  assert.match(popupHTML,/data-hub-tab="explore"/u);
  assert.match(popupHTML,/data-weekly-schedule/u);
  assert.match(popupHTML,/class="news-today/u);
  assert.match(popupHTML,/data-news-fold="schedule"/u);
  assert.match(popupHTML,/data-command="wev-accept"/u);
  // 둘러보기: 한 바퀴를 돌기 전에는 기척 대신 한 바퀴 단추. 일정 · 대기는 일정표 탭에 있다.
  assert.match(popupHTML,/data-command="stroll-sweep"/u);
  for (const item of cityActions(state).filter(item=>/-wait$|dispatch-boat/u.test(item.id))) assert.ok(popupHTML.includes('data-id="'+item.id+'"'));
  assert.match(scenePopovers(state,'preview-discover'),/data-act="preview-discover"/u);
});
