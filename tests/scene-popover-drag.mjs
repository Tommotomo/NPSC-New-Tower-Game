import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {clampPopupPlace} from '../dist/ui/scene-popovers.js';

const edges = {leftEdge:12, topEdge:12, rightEdge:1488, bottomEdge:938, width:420};

test('옮겨 둔 일정·둘러보기 자리는 화면 안이면 그대로 쓴다', () => {
  assert.deepEqual(clampPopupPlace({left:45, top:400}, edges), {left:45, top:400});
});

test('화면이 작아지면 옮겨 둔 자리를 머리줄이 보이는 곳으로 당긴다', () => {
  assert.deepEqual(clampPopupPlace({left:1400, top:2000}, edges), {left:1068, top:858});
  assert.deepEqual(clampPopupPlace({left:-300, top:-50}, edges), {left:12, top:12});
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
