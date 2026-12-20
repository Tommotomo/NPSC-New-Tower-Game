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

test('the renewed bonds person dossier (Plan C) renders single cutout hero, top parchment chronicle, and bottom dark tactical sections without quote/gear or portrait duplication', () => renewal(() => {
  const state = createGame({name: '여진'}, {firstMeeting: '사현서', travelTogether: true});
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {'사현서': 92}};
  state.career.relationshipTrust = {
    version: 1,
    throughTurn: state.turn,
    anchorId: state.log.at(-1)?.id ?? null,
    baselines: [{name: '사현서', trust: 92}],
  };
  state.log.push({id: 'c-quote', role: 'companion', speaker: '사현서', place: state.place, turn: state.turn, text: '발밑 조심해.'});

  const html = renderClimberBook(state, 'quest', {open: true, person: '사현서', personLoreTab: 'rels'});
  const bondsStart = html.indexOf('<section class="cb-col cb-bonds is-person-open"');
  const bondsEnd = html.indexOf('<section class="cb-sheet cb-quests"', bondsStart);
  const bondsSlice = html.slice(bondsStart, bondsEnd);

  // 1) 상단 단일 누끼 히어로 + 초상화 단 1회만 등장 (일행 전환 알약·등반 전 인연·하단 목록 중복 초상 0건)
  assert.match(bondsSlice, /class="cb-mate is-hero is-selected" data-party-member="사현서" data-has-cutout="1"/);
  assert.match(bondsSlice, /class="cb-hero-cutout"[\s\S]*?portraits-cutout\/npc-02\.webp/);
  assert.equal((bondsSlice.match(/npc-02\.webp/g) || []).length, 1, 'character portrait appears strictly once across the entire dossier scroll');
  assert.equal((bondsSlice.match(/diary-사현서\.png/g) || []).length, 1, 'character ornament seal appears strictly once on parchment chronicle');
  const pills = bondsSlice.match(/<button[^>]*class="cb-party-pill[^"]*"[^>]*>[\s\S]*?<\/button>/g) || [];
  assert.ok(pills.length >= 1, 'party switcher renders active party pill');
  for (const pill of pills) assert.doesNotMatch(pill, /<img/, 'party switcher pills contain no thumbnail images');
  assert.doesNotMatch(bondsSlice, /class="cb-rels"|class="cb-meet"|class="cb-ornament-folio"/, 'met-people directory is separated while a person dossier is open');
  assert.match(bondsSlice, /class="[^"]*cb-dir-back"[^>]*data-act="book-person" data-id="사현서"/);

  // 2) 시안 C 순서: 히어로 → 양피지 인물 기록지(비밀 키워드·교류/후원·인물지) → 다크 전술(결속 혜택·성장/수련)
  const heroIdx = bondsSlice.indexOf('class="cb-mate is-hero is-selected"');
  const chronicleIdx = bondsSlice.indexOf('class="cb-chronicle-sheet" data-surface="parchment"');
  const socialIdx = bondsSlice.indexOf('aria-label="교류와 동료 후원"');
  const loreIdx = bondsSlice.indexOf('aria-label="인물지 및 원정 인연록"');
  const perksIdx = bondsSlice.indexOf('aria-label="동행 결속 혜택"');
  const growthIdx = bondsSlice.indexOf('aria-label="성장 제원과 현장 수련"');
  assert.ok(heroIdx >= 0 && heroIdx < chronicleIdx, 'hero precedes parchment chronicle');
  assert.ok(chronicleIdx < socialIdx && socialIdx < loreIdx, 'communion & lore live inside top parchment chronicle');
  assert.ok(loreIdx < perksIdx && perksIdx < growthIdx, 'dark tactical perks & growth follow below parchment chronicle');

  // 3) 마지막 대사(최근 장면 한마디/대사) 및 착용장비란 완전 제거 검증
  assert.doesNotMatch(bondsSlice, /최근 장면의 한마디|최근 장면 속 대사|cb-quote-block|cb-person-vignette|cb-person-handquote/);
  assert.doesNotMatch(bondsSlice, /data-companion-equipment=/, 'equipped gear section is removed from Tab III dossier');

  // 4) 후원(양피지 표면), 비밀 키워드, L3 인물지 세그먼트, 능력치 그리드, 약어 한글화 검증
  assert.match(bondsSlice, /class="cb-chronicle-secrets"[\s\S]*?class="story-keywords"/);
  assert.match(bondsSlice, /class="cb-patron" data-notebook-detail="patron:person:사현서"/);
  assert.match(bondsSlice, /class="cb-patron-body" data-surface="parchment"/);
  assert.match(bondsSlice, /class="ds-tabs ds-tabs--segmented cb-lore-tabs" role="tablist"/);
  assert.match(bondsSlice, /data-act="book-person-lore" data-id="rels" aria-selected="true"/);
  assert.match(bondsSlice, /class="cb-prerel-row"/);
  assert.match(bondsSlice, /<span class="cb-prerel-seal" aria-hidden="true">[^<]+<\/span>/);
  assert.match(bondsSlice, /<span class="cb-prerel-info"><b>[^<]+<\/b><small>[^<]+<\/small><\/span>/);
  assert.match(bondsSlice, /class="cb-perk-cols"/);
  assert.match(bondsSlice, /class="cb-stat-grid"/);
  assert.ok(!bondsSlice.includes('class="affinity-reading"'), 'no duplicate affinity reading block inside person dossier');
  assert.ok(!bondsSlice.includes('원정에서 만난 인물'), 'no leaked met-people archive inside person dossier');
  assert.ok(!bondsSlice.includes('스킬 MP'), 'abbreviations in perk roadmap are localized');
}));
