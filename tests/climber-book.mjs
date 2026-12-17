import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {fieldView} from '../dist/game/field-kit.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderClimberBook, bookTab, bookLevel, BOOK_TABS} from '../dist/ui/climber-book.js';
import {renderStatusNotebook, selectStatusTab} from '../dist/ui/status-notebook.js';
import {tabsKeydown} from '../dist/ui/shared.js';
import {plainText} from '../dist/ui/climber-book-growth.js';
import {sceneDock, sceneView} from '../dist/ui/views.js';

const renewal = run => {
  globalThis.document = {documentElement: {dataset: {visualTheme: 'd3'}}};
  try { return run(); } finally { delete globalThis.document; }
};

test('the renewed notebook has five pages and sends old tab names to them', () => {
  assert.deepEqual(BOOK_TABS.map(([key]) => key), ['status', 'job', 'quest', 'annex', 'mail']);
  assert.deepEqual(BOOK_TABS.slice(3), [['annex', 'IV', '거처 · 일기'], ['mail', 'V', '편지함']]);
  for (const [old, page] of [['gear', 'status'], ['bag', 'status'], ['career', 'job'], ['relations', 'quest'], ['quest', 'quest'], ['home', 'annex'], ['annex','annex'], ['letter', 'mail'], ['postbox', 'mail'], ['mail', 'mail'], ['nope', 'status']]) {
    assert.equal(bookTab(old), page, old);
  }
});

test('the residence and mail aliases select the same page in the notebook and dock', () => {
  const state=createGame({name:'여진'});
  for (const [alias, id] of [['home','annex'], ['letter','mail'], ['postbox','mail']]) {
    for (const render of [renderClimberBook, renderStatusNotebook]) {
      const html=render(state,alias,{activeOnly:true});
      assert.match(html, new RegExp(`aria-selected="true" tabindex="0"[^>]*data-id="${id}"`));
      assert.ok(html.includes(`data-sb-page="${id}">`));
    }
    assert.match(sceneDock(alias,true), new RegExp(`data-id="${id}"[^>]*aria-pressed="true"`));
    assert.doesNotMatch(sceneDock(alias,false), /aria-pressed="true"/);
    renewal(() => {
      const html=sceneView({state, companion:null, statusTab:alias, notebookOpen:true});
      assert.match(html, new RegExp(`class="d3-menu-page" data-act="d3-sheet" data-id="${id}"[^>]*aria-pressed="true"`));
    });
  }
});

test('keyboard navigation selects the visible page and keeps focus on its tab', () => {
  const pages = BOOK_TABS.map(([sbPage]) => ({dataset:{sbPage}}));
  const list = {matches:()=>true, querySelectorAll:()=>tabs};
  const rail = {classList:{contains:name=>name==='climber-book'}, querySelector:sel=>sel==='.sb-tabs' ? list : null, querySelectorAll:()=>pages};
  let focused;
  const tabs = BOOK_TABS.map(([id]) => ({
    dataset:{id}, parentElement:list, isConnected:true,
    closest() { return this; }, focus() { focused=this; }, click() { selectStatusTab(rail,id); },
    setAttribute(key,value) { this[key]=value; },
  }));
  focused=tabs[2];
  for (const [key,id] of [['ArrowRight','annex'],['ArrowRight','mail'],['ArrowLeft','annex'],['Home','status'],['End','mail']]) {
    tabsKeydown({key,target:focused,preventDefault(){},stopPropagation(){}});
    assert.equal(focused.dataset.id, id);
    assert.deepEqual(tabs.filter(t=>t.tabIndex===0 && t['aria-selected']==='true').map(t=>t.dataset.id),[id]);
    assert.deepEqual(pages.filter(p=>!p.hidden).map(p=>p.dataset.sbPage),[id]);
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
  assert.equal(html.match(/role="tabpanel"/g).length, 5);
  assert.match(html, /cb-page-quest"[^>]*data-sb-page="quest">/, 'the asked page is the open one');
  assert.match(html, /cb-page-status"[^>]*data-sb-page="status" hidden>/);
  assert.match(html, /cb-page-annex"[^>]*data-sb-page="annex" hidden><\/div>/);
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

test('인연·기록의 관계 메모와 배경 전문에서만 소제목을 줄바꿈하고 원문은 유지한다', () => renewal(() => {
  const relationships='사현서 : 옛 동료였다. [첫 만남] 다리 위에서 만났다. 차무연: 길잡이였다.\n[재회] 다시 만났다.남라온 ： 동료다.';
  const state=createGame({name:'여진',sheet:{relationships,background:'한낮이었다.[탑 안] 12:30에 출발. https://example.org <약속>'}});
  const html=renderClimberBook(state,'quest');
  const lines='사현서 : 옛 동료였다.\n[첫 만남] 다리 위에서 만났다.\n차무연: 길잡이였다.\n[재회] 다시 만났다.\n남라온 ： 동료다.';
  assert.ok(html.includes('<li class="is-note">'+lines+'</li>'));
  assert.ok(html.includes('<dt>관계</dt><dd>'+lines+'</dd>'));
  assert.ok(html.includes('한낮이었다.\n[탑 안] 12:30에 출발. https://example.org &lt;약속&gt;'));
  assert.equal(state.player.sheet.relationships,relationships);
}));

test('with the renewed notebook the supply window has no commission tab, other themes keep it', () => {
  const state = createGame({name: '여진'}, {firstMeeting: null, travelTogether: false});
  assert.ok(fieldKitPanel(state, 'quests').includes('data-id="quests"'));
  renewal(() => {
    const html = fieldKitPanel(state, 'quests');
    assert.ok(!html.includes('data-id="quests"'));
    assert.match(html, /data-id="bag"[^>]*aria-selected="true"|aria-selected="true"[^>]*data-id="bag"/, 'an old request for the commission tab lands on the supply window default');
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

test('the renewed bonds person dossier renders all five sections without duplicate affinity blocks or leaked met-people list', () => renewal(() => {
  const state = createGame({name: '여진'}, {firstMeeting: '사현서', travelTogether: true});
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {'사현서': 92}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: [{name: '사현서', trust: 92}],
  };

  const html = renderClimberBook(state, 'quest', {open: true, person: '사현서', personLoreTab: 'rels'});
  assert.match(html, /class="cb-mate is-hero is-selected" data-party-member="사현서"/);
  assert.match(html, /class="cb-person" data-companion-profile="사현서"/);
  assert.match(html, /class="cb-perk-cols"/);
  assert.match(html, /data-companion-equipment="사현서"/);
  assert.match(html, /class="cb-npcg-head"/);
  assert.match(html, /class="ds-kv ds-kv--grid-3 cb-stat-grid"/);
  assert.match(html, /class="cb-patron is-dark" data-notebook-detail="patron:person:사현서"/);
  assert.match(html, /data-surface="dark"/);
  assert.match(html, /class="ds-tabs ds-tabs--segmented cb-lore-tabs" role="tablist"/);
  assert.match(html, /data-act="book-person-lore" data-id="rels" aria-selected="true"/);
  assert.match(html, /class="cb-prerel-row"/);
  // 등반 전 인연 1줄 요약이 정본 데이터에서 채워져야 한다.
  assert.match(html, /<span class="cb-prerel-info"><b>[^<]+<\/b><small>[^<]+<\/small><\/span>/);
  // 인물 상세 블록 내부에 중복 .affinity-reading 또는 누수된 원정 인물 목록이 없어야 한다.
  const personStart = html.indexOf('data-companion-profile="사현서"');
  const personEnd = html.indexOf('<div class="cb-meet">', personStart);
  const personSlice = html.slice(personStart, personEnd);
  assert.ok(!personSlice.includes('class="affinity-reading"'), 'no duplicate affinity reading block inside person dossier');
  assert.ok(!personSlice.includes('원정에서 만난 인물'), 'no leaked met-people archive inside person dossier');
  assert.ok(!personSlice.includes('스킬 MP'), 'abbreviations in perk roadmap are localized');
}));
