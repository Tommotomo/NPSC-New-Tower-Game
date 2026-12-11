import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {clampPopupPlace, clampPopupWidth, nextPopupWidth, scenePopovers} from '../dist/ui/scene-popovers.js';
import {createGame} from '../dist/game/engine.js';

const edges = {leftEdge:12, topEdge:12, rightEdge:1488, bottomEdge:938, width:420};

test('옮겨 둔 일정·둘러보기 자리는 화면 안이면 그대로 쓴다', () => {
  assert.deepEqual(clampPopupPlace({left:45, top:400}, edges), {left:45, top:400});
});

test('화면이 작아지면 옮겨 둔 자리를 머리줄이 보이는 곳으로 당긴다', () => {
  assert.deepEqual(clampPopupPlace({left:1400, top:2000}, edges), {left:1068, top:858});
  assert.deepEqual(clampPopupPlace({left:-300, top:-50}, edges), {left:12, top:12});
});

test('팝업 폭은 최소·최대와 화면 폭 안으로 맞추고 프리셋을 순환한다', () => {
  assert.equal(clampPopupWidth(200, edges), 400);
  assert.equal(clampPopupWidth(720, edges), 720);
  assert.equal(clampPopupWidth(1400, edges), 920);
  assert.equal(clampPopupWidth(720, {leftEdge:12, rightEdge:400}), 388);
  assert.equal(nextPopupWidth(474, edges), 560);
  assert.equal(nextPopupWidth(560, edges), 680);
  assert.equal(nextPopupWidth(680, edges), 820);
  assert.equal(nextPopupWidth(820, edges), 474);
});

test('통합 팝업은 다른 모달과 같은 문양·머리글과 좌우 폭 조절 핸들, 폭 단추를 갖춘다', () => {
  const html = scenePopovers(createGame({name:'단비'}));
  assert.match(html, /class="popup-sigil d3-only"/);
  assert.match(html, /일정 · 소식 · 둘러보기/);
  assert.match(html, /data-hub-width/);
  assert.match(html, /data-popup-resize="left"/);
  assert.match(html, /data-popup-resize="right"/);
});

test('머리줄을 끌어 옮기고, 마지막 자리를 기기에 남기며, 두 번 누르거나 Home으로 처음 자리로 돌린다', () => {
  const source = readFileSync(new URL('../dist/ui/scene-popovers.js', import.meta.url), 'utf8');
  assert.match(source, /'npsc:tower:scene-popups'/);
  assert.match(source, /addEventListener\('pointerdown'/);
  assert.match(source, /addEventListener\('dblclick'/);
  assert.match(source, /event\.key==='Home'/);
  const css = readFileSync(new URL('../dist/ui/scene-refinement.css', import.meta.url), 'utf8');
  assert.match(css, /\.scene-popover \.popup-head \{[^}]*cursor: grab;/);
});
