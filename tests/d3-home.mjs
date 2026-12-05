import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {d3Left, sceneView, sceneWriter, topPurse} from '../dist/ui/views.js';

const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

test('the renewed left column names the place, describes it and carries the menu', () => renewal(() => {
  const state = createGame({name: '시험 등반자'});
  const html = d3Left(state);
  const here = placeById[state.place];
  assert.ok(html.includes('<h2 class="scene-poster-title">' + here.name + '</h2>'));
  assert.ok(html.includes('<p class="scene-poster-desc">' + here.description + '</p>'), '이름 아래에 지역 설명');
  // 갈피 줄: 수첩과 쪽 바로가기 셋, 보급, 일지. 예전 단추와 같은 처리기를 쓴다.
  assert.match(html, /class="d3-menu-item" data-act="open-panel" data-id="character" data-menu="book"/);
  for (const id of ['status', 'job', 'quest']) assert.ok(html.includes(`class="d3-menu-page" data-act="d3-sheet" data-id="${id}"`), id);
  for (const id of ['field', 'journal']) assert.ok(html.includes(`class="d3-menu-item" data-act="open-panel" data-id="${id}"`), id);
  assert.ok(!html.includes('data-id="cat"'), '뒤뜰은 열렸을 때만');
  assert.ok(d3Left(state, {yard: true}).includes('class="d3-menu-item" data-act="open-panel" data-id="cat"'));
  // 등반자: 이름과 레벨이 한 줄, 직업은 그 아래.
  assert.match(html, /<span class="d3-hero-top"><strong class="d3-hero-name">[^<]+<\/strong><span class="d3-hero-lv"[^>]*><i aria-hidden="true">Lv<\/i><b data-d3-track="level"/);
}));

test('the menu marks the notebook page that has something to do', () => renewal(() => {
  const state = createGame({name: '시험 등반자'});
  assert.ok(!d3Left(state).includes('d3-menu-due'));
  state.career = {...state.career, statGrowth: {...(state.career?.statGrowth || {}), earned: (state.career?.statGrowth?.earned ?? 0) + 3}};
  const html = d3Left(state);
  assert.match(html, /data-id="job" aria-label="등반자 수첩 전직 · 강화 · 남은 포인트 3"/);
  assert.match(html, /<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"><\/i>남은 포인트 3<\/span>/);
}));

test('the purse opens the bag and the scene passes the yard flag through', () => renewal(() => {
  const state = createGame({name: '시험 등반자'});
  const purse = topPurse(state);
  assert.match(purse, /^<button type="button" class="top-purse d3-only" data-act="open-panel" data-id="field" data-field-tab="bag"/);
  assert.match(purse, /<span>가방<b>\d+<\/b><\/span><\/button>$/);
  assert.ok(sceneView({state, yard: true}).includes('data-id="cat"'));
  assert.ok(!sceneView({state}).includes('class="d3-menu-item" data-act="open-panel" data-id="cat"'));
}));

test('the composer offers a fold for the choices and remembers that it is open', () => {
  const state = createGame({name: '시험 등반자'});
  const closed = sceneWriter(state);
  if (closed.includes('data-composer-choices role="group"')) {
    assert.match(closed, /data-d3-choices-toggle aria-controls="action-form" aria-expanded="false"/);
    globalThis.document = {documentElement: {dataset: {d3Choices: 'open'}}};
    try { assert.match(sceneWriter(state), /data-d3-choices-toggle aria-controls="action-form" aria-expanded="true"/); }
    finally { delete globalThis.document; }
  } else {
    assert.ok(!closed.includes('data-d3-choices-toggle'));
  }
});

test('the main-screen styles load after the renewed skin and stay off narrow screens', () => {
  for (const page of ['index.html', 'combat-preview-frame.html']) {
    const html = readFileSync(new URL('../dist/' + page, import.meta.url), 'utf8');
    assert.ok(html.indexOf('./ui/d3-theme.css') < html.indexOf('./ui/d3-home.css'), page);
  }
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(min-width:961px\) \{/);
  assert.match(css, /@media \(max-width:960px\) \{\s+html\[data-visual-theme="d3"\] :is\(\.top-purse,\.d3-choices-toggle,\.d3-menu\) \{ display:none !important; \}/);
  assert.ok(readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8').includes("import './ui/d3-home.js';"));
});
