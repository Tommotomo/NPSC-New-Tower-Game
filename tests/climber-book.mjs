import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {fieldView} from '../dist/game/field-kit.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderClimberBook, bookTab, bookLevel, BOOK_TABS} from '../dist/ui/climber-book.js';
import {plainText} from '../dist/ui/climber-book-growth.js';
import {sceneView} from '../dist/ui/views.js';

const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

test('the renewed notebook has four pages and sends old tab names to them', () => {
  assert.deepEqual(BOOK_TABS.map(([key]) => key), ['status', 'job', 'quest', 'mail']);
  for (const [old, page] of [['gear', 'status'], ['bag', 'status'], ['career', 'job'], ['relations', 'quest'], ['quest', 'quest'], ['letter', 'mail'], ['postbox', 'mail'], ['mail', 'mail'], ['nope', 'status']]) {
    assert.equal(bookTab(old), page, old);
  }
});

test('the level block keeps one layout from level 1 to 200', () => {
  for (const level of [1, 97, 200]) {
    const html = bookLevel({level, xp: 10, nextXp: level === 200 ? null : 100});
    assert.match(html, new RegExp('<span class="cb-level-num"><i>Lv</i><b[^>]*>' + level + '</b></span>'));
    assert.ok(html.includes(level === 200 ? '최고 레벨' : '다음 레벨까지 90'));
  }
});

test('the book gathers the climber on one screen and every action keeps its existing handler', () => renewal(() => {
  const state = createGame({name: '여진'}, {firstMeeting: '남라온', travelTogether: true});
  const html = renderClimberBook(state, 'quest');
  assert.match(html, /<aside id="play-status-rail" class="play-rail climber-book"/);
  assert.equal(html.match(/role="tabpanel"/g).length, 4);
  assert.match(html, /cb-page-quest"[^>]*data-sb-page="quest">/, 'the asked page is the open one');
  assert.match(html, /cb-page-status"[^>]*data-sb-page="status" hidden>/);
  assert.match(html, /cb-page-mail"[^>]*data-sb-page="mail" hidden>/);
  // Ⅰ 장비, Ⅱ 능력치 나누기, Ⅲ 프로필 편집·일행·임무
  assert.ok(!html.includes('data-equipment-slot="weapon"'), 'inactive pages are not rendered');
  assert.ok(renderClimberBook(state,'status').includes('data-equipment-slot="weapon"'));
  assert.equal(renderClimberBook(state,'job').match(/class="cb-grow-plus" data-act="stat-invest"/g).length, 6);
  assert.ok(html.includes('data-act="book-edit-profile"'));
  assert.ok(html.includes('data-act="book-person" data-id="남라온"'));
  assert.ok(html.includes('data-act="relation-filter" data-id="current"'));
  const kit = fieldView(state);
  for (const quest of kit.quests.filter(entry => entry.action && entry.status !== 'claimed')) {
    assert.ok(html.includes(`data-act="field-action" data-id="${quest.id}" data-revision="${kit.revision}" data-command="${quest.action}"`), quest.name);
  }
  assert.ok(!html.includes('data-field-tab="quests"'), 'no link back to the removed commission tab');
}));

test('with the renewed notebook the supply window has no commission tab, other themes keep it', () => {
  const state = createGame({name: '여진'}, {firstMeeting: null, travelTogether: false});
  assert.ok(fieldKitPanel(state, 'quests').includes('data-id="quests"'));
  renewal(() => {
    const html = fieldKitPanel(state, 'quests');
    assert.ok(!html.includes('data-id="quests"'));
    assert.match(html, /data-id="shop"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-id="shop"/, 'an old request for the commission tab lands on the shop');
  });
});

test('the scene mounts the book only for the renewed theme', () => {
  const state = createGame({name: '여진'}, {firstMeeting: null, travelTogether: false});
  assert.ok(sceneView({state, companion: null}).includes('status-notebook'));
  renewal(() => {
    const html = sceneView({state, companion: null});
    assert.ok(html.includes('climber-book') && !html.includes('class="play-rail status-notebook'));
    assert.ok(!html.includes('cb-profile') && !html.includes('cb-pages'), 'closed book contains no hidden pages');
    assert.match(html, /data-act="d3-sheet" data-id="quest" aria-label="인연 · 기록/);
  });
});

test('abbreviations carried over from older panels are written out', () => {
  assert.equal(plainText('위력 1 · 2 MP · 쿨 3T'), '위력 1 · 마나 2 · 대기 3턴');
  assert.equal(plainText('동화 10닢 · 200 XP'), '동화 10닢 · 200 경험치');
  assert.equal(plainText('협공 +6 · 스킬 MP -1'), '협공 +6 · 기술 마나 -1');
  assert.equal(plainText('HP 195/195'), '체력 195/195');
});
