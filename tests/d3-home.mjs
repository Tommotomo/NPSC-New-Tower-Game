import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {d3Left, d3PartyPanel, sceneView, sceneWriter, topPurse} from '../dist/ui/views.js';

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
  // 갈피 줄: 등반자 수첩 · 보급 · 안채 · 뒤뜰(단독 펼침 아코디언). 일지는 제외, 단축키 kbd 대신 화살표만 둔다.
  assert.match(html, /class="d3-menu-group is-open" data-menu-group="book"/);
  assert.match(html, /class="d3-menu-item" data-d3-menu-toggle="book" data-menu="book" aria-expanded="true"/);
  assert.match(html, /class="d3-menu-group" data-menu-group="field"/);
  assert.match(html, /class="d3-menu-item" data-d3-menu-toggle="field" data-menu="field" aria-expanded="false"/);
  assert.match(html, /class="d3-menu-group" data-menu-group="house"/);
  assert.match(html, /class="d3-menu-item" data-d3-menu-toggle="house" data-menu="house" aria-expanded="false"/);
  assert.deepEqual([...html.matchAll(/class="d3-menu-page" data-act="d3-sheet" data-id="(\w+)"/gu)].map(m => m[1]), ['status', 'job', 'quest', 'annex', 'mail']);
  assert.match(html, /data-id="annex" aria-label="등반자 수첩 거처 · 일기" aria-pressed="false"><i aria-hidden="true">Ⅳ<\/i>/);
  assert.match(html, /data-id="mail"[^>]*><i aria-hidden="true">Ⅴ<\/i>/);
  for (const tab of ['bag', 'shop', 'craft']) assert.ok(html.includes(`data-act="open-panel" data-id="field" data-field-tab="${tab}"`), tab);
  assert.ok(!html.includes('data-id="journal"'), '좌측 메뉴에서 일지 제거');
  assert.ok(!html.includes('<kbd'), '아코디언 옆 단축키 표기 없음');
  assert.ok(html.includes('class="d3-menu-chev"'), '아코디언 화살표 표기');
  assert.ok(html.includes('data-act="open-panel" data-id="house" data-house-tab="lab"'), '초반 제작·강화는 안채 연구실로 진입');
  assert.ok(!html.includes('data-menu-group="cat"'), '10층 전에는 뒤뜰 메뉴 숨김');
  assert.ok(!html.includes('data-yard-tab="garden"'), '다른 뒤뜰 시설의 개방 조건은 유지');

  const withYard = d3Left(state, {yard: true});
  assert.match(withYard, /class="d3-menu-group" data-menu-group="house"/);
  assert.match(withYard, /class="d3-menu-group" data-menu-group="cat"/);
  assert.ok(withYard.indexOf('data-menu-group="field"') < withYard.indexOf('data-menu-group="house"'), '보급 다음 안채');
  assert.ok(withYard.indexOf('data-menu-group="house"') < withYard.indexOf('data-menu-group="cat"'), '안채 다음 뒤뜰');
  for (const tab of ['kitchen', 'lab']) assert.ok(withYard.includes(`data-act="open-panel" data-id="house" data-house-tab="${tab}"`), tab);
  for (const tab of ['cats', 'dogs', 'garden', 'ranch', 'gate']) assert.ok(withYard.includes(`data-act="open-panel" data-id="cat" data-yard-tab="${tab}"`), tab);
  for (const tab of ['kitchen', 'lab', 'annex']) assert.ok(!withYard.includes(`data-yard-tab="${tab}"`), '뒤뜰 메뉴에서 주방·연구실·별채 제거');

  // 해금되어도 방은 수첩에만 있고 알림 역시 수첩에 붙는다.
  const withHome = createGame({name: '시험 등반자', homeCity: 'bellgate'});
  withHome.tower.clearedFloors = Array.from({length: 11}, (_, n) => n);
  const homeMenu = d3Left(withHome, {yard: true});
  assert.doesNotMatch(homeMenu, /data-(?:house|yard)-tab="annex"/);
  assert.match(homeMenu, /data-act="d3-sheet" data-id="annex" aria-label="등반자 수첩 거처 · 일기 · 오늘"/);
  assert.match(homeMenu, /등반자 수첩<\/b><em>Note<\/em><i class="d3-menu-dot d3-menu-head-dot"/);
  assert.doesNotMatch(homeMenu, /안채<\/b><em>House<\/em><i class="d3-menu-dot/);
  withHome.tower.yard.home = {mate: '사현서', solo: false};
  const togetherMenu = d3Left(withHome, {yard: true});
  assert.doesNotMatch(togetherMenu, /data-(?:house|yard)-tab="annex"/);
  assert.match(togetherMenu, /data-act="d3-sheet" data-id="annex" aria-label="등반자 수첩 거처 · 일기 · 오늘"/);

  // 다른 아코디언(안채 · 뒤뜰)이 열리면 등반자 수첩도 접힌다.
  globalThis.document.documentElement.dataset.d3MenuOpen = 'house';
  const houseOpen = d3Left(state, {yard: true});
  assert.match(houseOpen, /class="d3-menu-group" data-menu-group="book"/);
  assert.match(houseOpen, /class="d3-menu-group is-open" data-menu-group="house"/);
  globalThis.document.documentElement.dataset.d3MenuOpen = 'cat';
  const yardOpen = d3Left(state, {yard: true});
  assert.match(yardOpen, /class="d3-menu-group" data-menu-group="book"/);
  assert.match(yardOpen, /class="d3-menu-group is-open" data-menu-group="cat"/);
  delete globalThis.document.documentElement.dataset.d3MenuOpen;

  // 등반자: 이름과 레벨이 한 줄, 직업은 그 아래.
  assert.match(html, /<span class="d3-hero-top"><strong class="d3-hero-name">[^<]+<\/strong><span class="d3-hero-lv"[^>]*><i aria-hidden="true">Lv<\/i><b data-d3-track="level"/);
}));

test('the menu marks the notebook page that has something to do', () => renewal(() => {
  const state = createGame({name: '시험 등반자'});
  assert.ok(!d3Left(state).includes('d3-menu-due'));
  assert.ok(!d3Left(state).includes('d3-menu-head-dot'));
  state.career = {...state.career, statGrowth: {...(state.career?.statGrowth || {}), earned: (state.career?.statGrowth?.earned ?? 0) + 3}};
  const html = d3Left(state);
  assert.match(html, /<em>Note<\/em><i class="d3-menu-dot d3-menu-head-dot" aria-hidden="true"><\/i>/);
  assert.match(html, /data-id="job" aria-label="등반자 수첩 전직 · 강화 · 남은 포인트 3"/);
  assert.match(html, /<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"><\/i>남은 포인트 3<\/span>/);
}));

test('the purse opens the bag and the scene passes the yard flag through', () => renewal(() => {
  const state = createGame({name: '시험 등반자'});
  const purse = topPurse(state);
  assert.match(purse, /^<button type="button" class="top-purse d3-only" data-act="open-panel" data-id="field" data-field-tab="bag"/);
  assert.match(purse, /<span>가방<b>\d+<\/b><\/span><\/button>$/);
  assert.ok(sceneView({state, yard: true}).includes('data-menu-group="house"'));
  assert.ok(sceneView({state, yard: true}).includes('data-menu-group="cat"'));
  assert.ok(sceneView({state}).includes('data-house-tab="lab"'));
  assert.ok(!sceneView({state}).includes('data-yard-tab="garden"'));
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
  for (const page of ['index.html']) {
    const html = readFileSync(new URL('../dist/' + page, import.meta.url), 'utf8');
    assert.ok(html.indexOf('./ui/d3-theme.css') < html.indexOf('./ui/d3-home.css'), page);
  }
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.match(css, /@media \(min-width:961px\) \{/);
  assert.match(css, /@media \(max-width:960px\) \{\s+html\[data-visual-theme="d3"\] :is\(\.top-purse,\.d3-choices-toggle,\.d3-menu,\.d3-party-panel\) \{ display:none !important; \}/);
  assert.ok(readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8').includes("import './ui/d3-home.js';"));
});

test('the party sits in the right column: rows for companions, a way to manage them, none in the left column', () => renewal(() => {
  const alone = createGame({name: '시험 등반자'}, {firstMeeting: null, travelTogether: false});
  const empty = d3PartyPanel(alone);
  assert.match(empty, /^<section class="d3-party-panel d3-only" aria-label="일행">/);
  assert.ok(empty.includes('<b>0</b> / 4'));
  assert.ok(empty.includes('<p class="d3-party-none">곁에 아무도 없다.</p>'));
  assert.match(empty, /class="d3-party-manage" data-act="open-panel" data-id="companion"/);

  const pair = createGame({name: '시험 등반자'}, {firstMeeting: '사현서', travelTogether: true});
  const panel = d3PartyPanel(pair);
  assert.ok(panel.includes('<b>1</b> / 4'));
  assert.match(panel, /class="d3-mate" data-act="open-panel" data-id="companion" data-person="사현서"/);
  assert.match(panel, /<span class="d3-mate-top"><strong>사현서<\/strong><span class="d3-mate-lv"[^>]*><i aria-hidden="true">Lv<\/i><b>\d+<\/b><\/span><\/span>/);
  assert.match(panel, /data-d3-track="hp:사현서"/);
  // 왼쪽 칸에는 등반자만 남는다.
  const left = d3Left(pair);
  assert.ok(!left.includes('d3-mate'));
  assert.ok(!left.includes('d3-party-foot'));
  assert.ok(left.includes('class="d3-hero"'));
}));

test('the right map: no sky blue or teal left inside; legend, zoom and the place card float over one square map', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  const d3 = 'html\\[data-skin="field"\\]\\[data-visual-theme="d3"\\]';
  // 지도 속 그림의 색: 다녀온 곳 · 목표 · 지금 · 구역 칸
  assert.match(css, new RegExp(d3 + ' \\.floor-map__pin\\[data-state="visited"\\] \\.floor-map__node-plate \\{ border-color:var\\(--d3-t3\\) !important; \\}'));
  assert.match(css, new RegExp(d3 + ' \\.floor-map__pin\\.is-target \\.floor-map__node-plate \\{ border:1px dashed #C9AEE6 !important; \\}'));
  assert.match(css, new RegExp(d3 + ' \\.floor-map__pin\\[data-state="here"\\] \\.floor-map__node-plate \\{[^}]*border:2px solid var\\(--d3-em\\) !important;'));
  assert.match(css, new RegExp(d3 + ' \\.floor-map__district \\{ border:1px dashed var\\(--d3-ln\\) !important;'));
  const mapRules = css.slice(css.indexOf('지도 속 그림'), css.indexOf('장면 종이의 「일정」'));
  assert.ok(!/126, ?168, ?190|7ea8be|6fc3b8|a8e3da/i.test(mapRules));
  // 1안(12월 7일): 기호 · 배율 · 장소 카드는 지도 그림 위에 겹친다. 지도 덩어리는 정사각 한 장.
  assert.match(css, /\.floor-map \.floor-map__bottom \{ position:absolute !important; inset:0; z-index:3;[^}]*pointer-events:none; \}/);
  assert.match(css, /\.floor-map__zoom \{ position:absolute; top:8px; right:8px;[^}]*pointer-events:auto; \}/);
  // 기호는 왼쪽 위의 쪽지: 접힌 동안 항목을 그리지 않고, 올리거나 초점이 있으면 펼친다.
  assert.match(css, /\.floor-map__key \{ position:absolute; top:8px; left:8px;/);
  assert.match(css, /\.floor-map__key:not\(:hover,:focus,:focus-within\)>span \{ display:none !important; \}/);
  assert.ok(readFileSync(new URL('../dist/ui/map.js', import.meta.url), 'utf8').includes('<div class="floor-map__key dossier-mono" tabindex="0" aria-label="지도 기호">'), '기호 쪽지는 글쇠로도 펼친다');
  // 장소 카드는 지도 아래쪽에 겹쳐 아래 칸을 밀지 않는다. 지금 있는 곳이면 44px 한 줄.
  assert.match(css, /#game \.play-tool \.explore-board \{ gap:0 !important; \}/);
  assert.match(css, /\.explore-board>\.explore-dest \{ position:absolute !important; left:0; right:0; bottom:0; z-index:4;[^}]*min-height:0 !important; max-height:calc\(100% - 84px\);/);
  assert.match(css, /\.explore-dest:has\(\.dest-current-pill\):not\(:has\(\.dest-actions\)\) \{ flex-direction:row !important; align-items:center !important; height:44px !important;/);
  // 지도는 정사각. 낮은 화면에서만 높이에 뚜껑을 씌운다.
  assert.match(css, /\.floor-map__viewport \{ flex:none !important; width:100% !important; aspect-ratio:1 \/ 1; height:auto !important; min-height:0 !important; max-height:var\(--d3-map-cap,none\) !important; \}/);
  assert.match(css, /@media \(max-height:800px\) \{[^}]*\.play-tool \{ --d3-map-cap:278px; \} \}/);
  // 세리프 글꼴은 공통 글꼴 규칙에 밀리지 않게 강제한다(일행 · Party · 인원 수 · 배율).
  assert.ok(!/font-family:var\(--d3-(?:num|disp)\)(?! !important)/.test(css));
  assert.match(css, /\.d3-party-head>span \{ margin-left:auto; font-family:var\(--d3-num\) !important;/);
});

test('right column plan 1: party rows share the leftover height, nearby people fold into one row of faces', () => renewal(() => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  // 일행 줄은 44–72px 사이에서 남는 높이를 나눠 쓴다. 고정 높이를 쓰지 않는다.
  assert.match(css, /\.d3-party-panel \.d3-mate \{[^}]*flex:1 1 0; width:100%; height:auto; min-height:44px; max-height:72px;[^}]*container-type:size; \}/);
  assert.ok(!/\.d3-party-panel \.d3-mate \{ height:\d+px; \}/.test(css));
  assert.match(css, /\.play-tool>\.d3-party-panel \{ display:flex; flex-direction:column; flex:1 1 0; min-height:37px; margin-top:16px; container:d3party \/ size; \}/);
  assert.match(css, /\.play-tool>\.d3-party-panel:has\(\.d3-mate:nth-child\(4\)\) \{ min-height:213px; \}/);
  // 체력은 「바 · 수치」 한 단: 「체력」 글자는 접는다.
  assert.match(css, /\.d3-party-panel \.d3-mate-hp>span:first-child \{ display:none; \}/);
  // 관리 줄은 줄이 모두 72px로 펴지고도 남을 때만(넷이면 37 + 72×4 + 44 = 369).
  assert.match(css, /\.d3-party-manage \{ display:none;/);
  assert.match(css, /@container d3party \(min-height:369px\) \{ html[^{]+\.d3-party-panel:has\(\.d3-mate:nth-child\(4\)\) \.d3-party-manage \{ display:flex; \} \}/);
  assert.match(css, /@container d3party \(min-height:132px\) \{ html[^{]+\.d3-party-panel:not\(:has\(\.d3-mate\)\) \.d3-party-manage \{ display:flex; \} \}/);
  // 곁에 있는 이들: 평소에는 얼굴 한 줄, 넉넉한 화면에서만 2안(초상 선택 줄 + 고른 1명의 상세·행동).
  assert.match(css, /\.play-tool \.presence-panel>\.presence-local-head,\s+html[^{]+\.play-tool \.presence-panel>\.presence-picker,\s+html[^{]+\.play-tool \.presence-panel>\.presence-body \{ display:none !important; \}/);
  assert.match(css, /\.play-tool \.presence-strip \{ display:flex; align-items:center; gap:8px; flex:none; height:44px;/);
  assert.match(css, /@media \(min-height:1040px\) \{[^@]*\.presence-panel>\.presence-strip \{ display:none; \}[^@]*\.presence-panel>\.presence-picker \{ display:grid !important; \}/);
  assert.match(css, /@media \(max-width:960px\) \{[^@]*html\[data-visual-theme="d3"\] :is\(\.presence-strip,\.presence-picker\) \{ display:none !important; \}/);
  // 예전의 「인물이 있으면 일행 칸을 굳힌다」 규칙은 남기지 않는다(일행이 잘리던 원인).
  assert.ok(!css.includes('>.d3-party-panel { flex:none; }'));

  // 체력이 낮거나 쓰러진 동료는 이름 옆에 글자로 알린다.
  const state = createGame({name: '시험 등반자'}, {firstMeeting: '사현서', travelTogether: true});
  assert.ok(!d3PartyPanel(state).includes('d3-mate-flag'));
  state.tower = {...state.tower, companionHp: {...(state.tower?.companionHp || {}), '@사현서': 1}};
  const low = d3PartyPanel(state);
  assert.match(low, /class="d3-mate" data-act="open-panel" data-id="companion" data-person="사현서" data-hp="low" aria-label="사현서 인물 기록 열기 · 체력 위험"/);
  assert.match(low, /<strong>사현서<\/strong><em class="d3-mate-flag">위험<\/em><span class="d3-mate-lv"/);
  state.tower.companionHp['@사현서'] = 0;
  assert.match(d3PartyPanel(state), /data-hp="down"[^>]*>[\s\S]*<em class="d3-mate-flag">쓰러짐<\/em>/);
}));

test('the climber card shows experience under health and mana, and the portrait stretches down to it', () => renewal(() => {
  const html = d3Left(createGame({name: '시험 등반자'}));
  assert.match(html, /<div class="[^"]*d3-meter" data-tone="hp"[\s\S]*<div class="[^"]*d3-meter" data-tone="mp"[\s\S]*<div class="[^"]*d3-meter" data-tone="xp"/);
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.ok(!/\.d3-meter\[data-tone="xp"\] \{ display:none; \}/.test(css), '경험치 줄을 숨기지 않는다');
  assert.match(css, /\.d3-left \.d3-hero \{ width:100%; height:auto; min-height:112px; gap:14px; align-items:stretch; \}/);
  assert.match(css, /\.d3-left \.d3-hero-face \{ width:112px; height:auto; min-height:112px; align-self:stretch; \}/);
  // 경험치 바는 포인트 컬러가 아니라 흰색.
  assert.match(css, /\.d3-left \.d3-hero \.d3-meter\[data-tone="xp"\] \.d3-meter-bar>i,\s+html[^{]+\.d3-left \.d3-hero \.d3-meter\[data-tone="xp"\] \.d3-meter-bar>em \{ background:#FFFFFF; \}/);
  // 초상 그림은 틀 안쪽 3px을 띄운 공통 크기를 그대로 쓴다. 100%로 덮으면 오른쪽 · 아래 테두리 쪽이 잘린다.
  assert.match(css, /\.d3-left \.d3-hero-face :is\(svg,img\) \{ object-position:50% 16%; \}/);
  assert.match(readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8'), /:is\(\.d3-hero-face,\.d3-mate-face\) :is\(svg,img\) \{ position:absolute; inset:3px; width:calc\(100% - 6px\); height:calc\(100% - 6px\);/);
}));

test('closing the notebook: a short fade and slide respect reduced motion', () => {
  const css = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  assert.match(css, /\.climber-book\.cb-leaving \{\s*pointer-events:none;\s*animation:cb-out \.32s/);
  assert.match(css, /@keyframes cb-out \{[^@]*to \{ opacity:0; translate:min\(28px,3vw\) 6px; \}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\) \{[^@]*\.climber-book:is\(\.cb-entering,\.cb-leaving\) \* \{ animation:none; \}/);
});

test('the top buttons and the map buttons are one set: same backing, cream 16px icons, same stroke', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  const set = '#game :is\\(\\.topbar \\.top-util-group \\.topbutton,\\.play-tool \\.floor-map__search-toggle,\\.play-tool \\.floor-map__here-btn,\\.play-tool \\.floor-map__wide\\)';
  assert.match(css, new RegExp(set + ':not\\(\\.is-open\\) \\{[^}]*background-color:rgba\\(var\\(--d3-g0-rgb\\),\\.78\\) !important;[^}]*color:var\\(--d3-t1\\) !important;'));
  assert.match(css, new RegExp(set + ' :is\\(\\.icon,\\.ds-icon,\\.sfx-toggle-icon,svg\\) \\{[^}]*width:16px !important; height:16px !important; color:inherit !important;'));
  assert.match(css, new RegExp(set + ' svg[^{}]+\\{[^}]*stroke-width:var\\(--ds-icon-stroke, 1\\.75\\) !important;'));
  assert.match(css, /#game \.play-tool \.floor-map \{ gap:0 8px !important;/);
});

test('every modal (windows, dialogs, scene popovers, shortcut help) fades in and rises the same way; the box around the map has no blur', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  // 모달 팝업은 모두 같은 등장: 창 · 대화 상자 · 장면 팝업(일정 · 둘러보기) · 단축키 안내
  const d3 = 'html\\[data-skin="field"\\]\\[data-visual-theme="d3"\\]';
  // v2.4: 단축키 안내는 설정 창 안으로 옮겨져 #shortcut-help-popover 규칙은 사장 규칙으로 걷어 냈다.
  assert.doesNotMatch(css, /#shortcut-help-popover/);
  assert.match(css, new RegExp(d3 + ' #play-windows \\.play-window,\\s+' + d3 + ' dialog\\[open\\],\\s+' + d3 + ' #game \\.scene-popover\\.is-open \\{ animation:d3-window-fade \\.28s ease-out backwards, d3-window-rise \\.44s cubic-bezier\\(\\.16,1,\\.3,1\\) backwards; \\}'));
  // 뒤 어둠도 함께 옅게 깔린다
  assert.match(css, new RegExp(d3 + ' dialog\\[open\\]::backdrop,\\s+' + d3 + ' #game \\.scene-popover\\.is-open::backdrop \\{ animation:d3-window-fade \\.28s ease-out backwards; \\}'));
  assert.match(css, /@keyframes d3-window-fade \{ from \{ opacity:0; \} \}/);
  assert.match(css, /@keyframes d3-window-rise \{ from \{ translate:0 18px; \} \}/);
  assert.match(css, /@media \(prefers-reduced-motion:reduce\) \{\s+html[^{]+#play-windows \.play-window,[^{]+dialog\[open\]::backdrop,[^{]+#game \.scene-popover\.is-open::backdrop \{ animation:none; \}/);
  assert.match(css, /#game \.play-tool>\.pathway-panel,\s+html[^{]+:is\(\.floor-map,\.explore-board\) \{[^}]*backdrop-filter:none !important; \}/);
});

test('combat dock: two rows under the paper, one gap value, single-row input only where there is room', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  const theme = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const part = css.slice(css.indexOf('전투 지휘줄(두 줄 · 12월 20일)'), css.indexOf('장면 종이 위의 메뉴(여관'));
  const dock = '#game \\.d3-actions \\.expedition-action-pad\\.is-dock';
  // 한 줄 입력 칸은 1500px 이상에서만(입력줄 개편 뒤로는 rp-commands.css 좁힘 갈래가 맡는다)
  const rp = readFileSync(new URL('../dist/ui/rp-commands.css', import.meta.url), 'utf8');
  assert.match(rp, /@media \(min-width:1500px\) \{\s+html\[data-visual-theme="d3"\]:not\(\[data-layout-width="narrow"\]\) #game :is\(\.play-desk\.is-reading-layout \.play-stage\.vx-scene:has\(\.expedition-action-pad\.is-dock\), \.play-desk\.is-reading-layout\.is-outer-dungeon \.play-stage\.vx-scene\) #action-form \.composer-main \{\s+grid-template-columns:auto minmax\(0,1fr\) auto; grid-template-rows:52px;/);
  assert.doesNotMatch(part, /\.vx-compose-box \{ grid-template-columns/);
  // 내 행동 단추에 아이콘 없음, 적 공격 예고는 자리가 남을 때만
  assert.match(part, new RegExp('@media \\(min-width:961px\\) \\{[^@]*' + dock + ' \\.d3-my-btn :is\\(svg,\\.scene-icon\\) \\{ display:none !important; \\}'));
  assert.match(part, new RegExp(dock + ' \\.d3-my-shared \\{ display:flex !important; flex-wrap:wrap !important; justify-content:flex-end !important; flex:1 1 0 !important; min-width:0 !important; height:18px !important;'));
  assert.match(part, new RegExp(dock + ' \\.d3-my-shared::before \\{ content:""; flex:none; width:1px; height:18px; \\}'));
  // 「내 행동」 이름표는 넓은 화면에서 숨기고 그 자리를 편성 칩이 쓴다
  assert.match(part, new RegExp(dock + ' \\.d3-my-label \\{ display:none !important; \\}'));
  // 동료 칸 · 협공 줄을 종이 아래에 늘어놓던 규칙은 남기지 않는다(편성 서랍으로 옮김)
  assert.doesNotMatch(css, /\.prc-rnow|\.prc-rpop/);
  assert.doesNotMatch(theme, /\.prc-rnow|\.prc-rpop/);
  assert.doesNotMatch(theme, new RegExp(dock + ' \\.exp-round-panel \\{ display:contents'));

  // 종이 아래 줄 사이는 값 하나: 종이 → 조우 줄 → 행동 줄 → 입력줄
  assert.match(css, /#game \.play-desk\.is-reading-layout \{ --d3-stack-gap:12px; \}/);
  assert.match(css, /\.play-stage\.vx-scene \.scene-writer \{ margin-top:var\(--d3-stack-gap\) !important; gap:12px !important; \}/);
  assert.match(theme, /#game \.scene-refined>\.d3-actions \{ margin-top:var\(--d3-stack-gap,14px\);/);
  assert.match(theme, /#game \.scene-refined \.stage-encounters \{ order:2; margin:var\(--d3-stack-gap,14px\) 0 0;/);
  assert.match(theme, /#game \.scene-refined>\.d3-actions:has\(\.d3-act-fold\) \{\s+margin-top:var\(--d3-stack-gap,10px\);/);
  assert.match(theme, /:has\(\.expedition-action-pad\.is-dock\)>\.d3-actions \{ max-height:none !important; overflow:visible !important; margin-top:var\(--d3-stack-gap\) !important;/);
  assert.match(theme, /:has\(\.expedition-action-pad\.is-dock\) \.stage-encounters \{ margin:var\(--d3-stack-gap\) 0 0 !important;/);
  assert.match(theme, new RegExp(dock + ' \\{ position:relative !important; display:flex !important; flex-direction:column !important; gap:var\\(--d3-stack-gap\\) !important; \\}'));
  const od = readFileSync(new URL('../dist/ui/outer-dungeon.css', import.meta.url), 'utf8');
  assert.match(od, /\.d3-actions:has\(\.od-dock\) \{\s+display: block; margin-top: var\(--d3-stack-gap, 10px\);/);

  // 편성 서랍: 적 줄(46px) 위에서 종이 위로 뜨고, 닫혀 있으면 자리를 차지하지 않는다
  assert.match(theme, new RegExp(dock + ' \\.d3-squad \\{ display:none !important; position:absolute !important; left:0 !important; right:0 !important; bottom:calc\\(100% \\+ var\\(--d3-stack-gap\\) \\* 2 \\+ 46px\\) !important;'));
  assert.match(theme, new RegExp(dock + ' \\.d3-squad\\.is-open \\{ display:flex !important;'));
  assert.match(theme, new RegExp(dock + ' \\.d3-squad-chip \\{ position:relative !important; display:inline-flex !important;[^}]*margin-left:auto !important;'));
  assert.match(theme, new RegExp(dock + ' \\.prc-rplan \\.prc-slots \\{ display:grid !important; grid-template-columns:repeat\\(4,minmax\\(0,1fr\\)\\) !important;'));
  // 칩과 서랍 머리줄은 넓은 리뉴얼 화면 밖에서는 보이지 않는다(서랍 내용은 펼쳐진 채)
  const pad = readFileSync(new URL('../dist/ui/expedition-action-pad.css', import.meta.url), 'utf8');
  assert.match(pad, /\.d3-squad-chip, \.d3-squad-top \{ display: none; \}/);
});

test('the home stylesheet has balanced braces (a stray closing brace silently drops the rule after it)', () => {
  for (const file of ['d3-home.css', 'd3-theme.css', 'tooltip.css', 'climber-book.css']) {
    const css = readFileSync(new URL('../dist/ui/' + file, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    let depth = 0;
    for (const ch of css) {
      if (ch === '{') depth += 1;
      else if (ch === '}') { depth -= 1; assert.ok(depth >= 0, file + ': a closing brace without an opening one'); }
    }
    assert.equal(depth, 0, file + ': an unclosed block');
  }
});

test('paper menu (inn, campfire, shop, schedule, look around): the chosen accent color with no backing while pressed or open', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.match(css, /#game\.tower-app \.scene-refined \.scene-banner-navigation \.linked-action-btn:is\(:active,\[aria-expanded="true"\]\) \{ border-color:transparent !important; border-bottom-color:var\(--d3-em-pp\) !important; background:none !important; box-shadow:none !important; color:var\(--d3-em-pp\) !important; \}/);
  // 대화 상자로 열리는 여관 · 모닥불은 열려 있는 동안 같은 색
  assert.match(css, /:has\(dialog\.inn-dialog\[open\]\) #game\.tower-app \.scene-refined \.scene-banner-navigation \.linked-action-btn\.inn-open,/);
  assert.match(css, /:has\(dialog\.campfire-dialog:not\(\.inn-dialog\)\[open\]\) #game\.tower-app \.scene-refined \.scene-banner-navigation \.linked-action-btn\.campfire-open,\s+[^{}]*\.linked-action-btn\.guild-open \{[^}]*background:none !important;[^}]*color:var\(--d3-em-pp\) !important; \}/);
  // 예전의 하늘색 · 옅은 주황 바탕은 남기지 않는다
  const part = css.slice(css.indexOf('장면 종이 위의 메뉴'));
  assert.ok(!/rgba\(150,64,10,\.12\)|rgba\(255,110,32,\.14\)|8cc2dd/i.test(part));
  // 주황을 박아 두지 않고 고른 포인트 컬러를 따른다(하늘·비취·진홍·보라·금빛·직접 고른 색)
  assert.ok(!/#D4560C/i.test(css));
});

test('main background: the scene art keeps its blur and a grain layer sits above it (renewal only)', () => renewal(() => {
  const html = sceneView({state: createGame({name: '시험 등반자'}), companion: null});
  // 알갱이 층은 책상 안에 hidden으로 들어가고 리뉴얼 결만 켠다.
  assert.match(html, /<div class="play-desk is-reading-layout[^"]*"[^>]*>\s*<div class="d3-grain" hidden aria-hidden="true"><\/div>/);
  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const desk = 'html\\[data-skin="field"\\]\\[data-visual-theme="d3"\\] \\.play-desk\\.is-reading-layout';
  // 그림의 블러는 그대로(블러 + 노이즈안)
  assert.match(css, new RegExp(desk + '::before \\{[^}]*filter:blur\\(1\\.5px\\) saturate\\(\\.8\\) brightness\\(\\.72\\);'));
  // 빛 · 어둠 층은 그림과 같은 층(-2), 알갱이는 그 위(-1)
  assert.match(css, new RegExp(desk + '::after \\{\\s*content:""; position:fixed; inset:0; z-index:-2;'));
  assert.match(css, new RegExp(desk + ' > \\.d3-grain \\{\\s*display:block; position:fixed; inset:0; z-index:-1; pointer-events:none;'));
  assert.match(css, new RegExp(desk + ' > \\.d3-grain::before \\{ background-image:url\\(\\.\\./assets/d3/noise-w\\.png\\); opacity:\\.08; \\}'));
  assert.match(css, new RegExp(desk + ' > \\.d3-grain::after \\{ background-image:url\\(\\.\\./assets/d3/noise-k\\.png\\); opacity:\\.34; \\}'));
}));

test('settings dialog scrolls its body (it shares #map-dialog, whose map body must not scroll)', () => {
  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const d = 'html\\[data-skin="field"\\]\\[data-visual-theme="d3"\\] #map-dialog';
  assert.match(css, new RegExp(d + ' \\.tool-body \\{ display:flex; flex-direction:column; min-height:0; overflow:hidden; \\}'), '지도는 그대로');
  assert.match(css, new RegExp(d + '\\[data-panel="settings"\\] \\.tool-body \\{ overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain; \\}'));
  assert.match(css, new RegExp(d + '\\[data-panel="settings"\\] \\.tool-body>\\.vx-sheet \\{ flex:none; \\}'));
});

test('renewal layout honors game settings layout-width options (wide, normal, narrow) instead of locking max-width:none', () => {
  const themeCss = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const homeCss = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.doesNotMatch(themeCss, /\.topbar\s*>\s*\.topinner\s*\{[^}]*max-width\s*:\s*none\s*!important/);
  assert.doesNotMatch(themeCss, /\.play-desk\.is-reading-layout\s*\{[^}]*max-width\s*:\s*none\s*!important/);
  assert.match(themeCss, /max-width:var\(--layout-max-width,none\) !important/);
  assert.match(homeCss, /\.topinner\[data-in-play="1"\][^{]*\{[^}]*max-width:var\(--layout-max-width,none\) !important;[^}]*margin:0 auto !important/);
  for (const width of ['wide', 'normal', 'narrow']) {
    assert.match(homeCss, new RegExp(`\\[data-layout-width="${width}"\\]`));
  }
});

test('left column pins the player profile at the bottom and uses slim Proposal A accordion scroll', () => renewal(() => {
  const html = d3Left(createGame({name: '시험 등반자'}));
  assert.match(html, /<div class="d3-menu-wrap"><nav class="d3-menu" aria-label="메뉴">[\s\S]*<\/nav><button type="button" class="d3-menu-more" data-d3-menu-more hidden aria-label="아래 메뉴 더 보기"><span class="ds-icon ds-icon--xs" aria-hidden="true">[\s\S]*?<\/span><span>아래 메뉴 더 있음<\/span><\/button><\/div>/);
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.match(css, /\.play-desk\.is-reading-layout \{[^}]*height:calc\(100dvh - 72px\) !important; min-height:0 !important;/);
  assert.match(css, /\.d3-left \{ justify-content:flex-start; gap:0; height:100%; max-height:100%; min-height:0; overflow:visible; \}/);
  assert.match(css, /\.d3-menu-wrap \{ position:relative; display:flex; flex-direction:column; flex:0 1 auto; min-height:0; margin-top:18px; \}/);
  assert.match(css, /\.d3-menu \{ display:flex; flex-direction:column; flex:0 1 auto; min-height:0;[^}]*overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain;[^}]*mask-image:linear-gradient\(to bottom, transparent 0, #000 var\(--d3-menu-fade-top, 0px\), #000 calc\(100% - var\(--d3-menu-fade-bot, 0px\)\), transparent 100%\); \}/);
  assert.match(css, /\.d3-menu-group \{ flex:none; border-bottom:1px solid var\(--d3-ls\); \}/);
  assert.match(css, /\.d3-menu-item \{[^}]*min-height:44px;/);
  assert.match(css, /\.d3-menu-sub \{ display:none; \}/);
  assert.match(css, /\.d3-menu-more \{ position:absolute;[^}]*color:var\(--d3-em\);/);
  assert.match(css, /\.d3-left \.d3-party \{ margin-top:auto;[^}]*flex:none; \}/);
  assert.doesNotMatch(css, /\.d3-left \{[^}]*overflow:hidden auto;/, '왼쪽 칸 전체가 스크롤되어 프로필이 아래로 밀려나지 않는다');
}));

test('main page borders use pure white with opacity tiers across topbar, left, center and right columns', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  // v2.5 C15: 순백 오퍼시티 4단은 DS Stage 표면 원시값(tokens.css)에서 오고, 메인 화면 변수는 별칭이다.
  const dsTokens = readFileSync(new URL('../dist/ui/ds/tokens.css', import.meta.url), 'utf8');
  assert.match(dsTokens, /--ds-p-white-a14: rgb\(255 255 255 \/ 0\.14\);/);
  assert.match(dsTokens, /--ds-p-white-a24: rgb\(255 255 255 \/ 0\.24\);/);
  assert.match(dsTokens, /--ds-p-white-a40: rgb\(255 255 255 \/ 0\.4\);/);
  assert.match(dsTokens, /--ds-p-white-a72: rgb\(255 255 255 \/ 0\.72\);/);
  assert.match(css, /--d3-home-bd-subtle:\s*var\(--ds-p-white-a14\);/);
  assert.match(css, /--d3-home-bd:\s*var\(--ds-p-white-a24\);/);
  assert.match(css, /--d3-home-bd-mid:\s*var\(--ds-p-white-a40\);/);
  assert.match(css, /--d3-home-bd-strong:\s*var\(--ds-p-white-a72\);/);
  assert.match(css, /#game\.tower-app \.topbar \.topinner\[data-in-play="1"\] \.top-planner-bar/);
  assert.match(css, /#game \.topbar \.mp-box \{ --mp-ln:var\(--d3-home-bd\); --mp-ls:var\(--d3-home-bd-subtle\); \}/);
  assert.match(css, /#game \.d3-left \.d3-menu \{ border-top-color:var\(--d3-home-bd\); \}/);
  assert.match(css, /#game \.d3-left \.d3-menu-group \{ border-bottom-color:var\(--d3-home-bd-subtle\); \}/);
  assert.match(css, /#game \.d3-left \.d3-hero-face \{ border-color:var\(--d3-home-bd\); \}/);
  assert.match(css, /#game\.tower-app \.play-stage \.scene-writer \.vx-compose-box \{ border-color:var\(--d3-home-bd\); \}/);
  assert.match(css, /#game \.play-stage \.reply-telemetry \{ border-top-color:var\(--d3-home-bd\); border-bottom-color:var\(--d3-home-bd-subtle\); \}/);
  assert.match(css, /#game \.play-tool \.floor-map>\.floor-map__panel:not\(\[hidden\]\) \{ border-color:var\(--d3-home-bd\) !important; \}/);
  assert.match(css, /#game \.play-tool \.explore-board>\.explore-dest \{ border-color:var\(--d3-home-bd\) !important; \}/);
  assert.match(css, /#game \.play-tool \.d3-party-head \{ border-bottom-color:var\(--d3-home-bd\); \}/);
  assert.match(css, /#game \.play-tool \.d3-party-panel \.d3-mate-face \{ border-color:var\(--d3-home-bd\); \}/);
});

test('main page topbar uses pure white opacity tiers and contrast shadow for bright backgrounds', () => {
  const homeCss = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  const plannerCss = readFileSync(new URL('../dist/ui/planner.css', import.meta.url), 'utf8');
  assert.match(homeCss, /--d3-top-ink-strong:\s*rgb\(255 255 255 \/ 0\.98\);/);
  assert.match(homeCss, /--d3-top-ink:\s*rgb\(255 255 255 \/ 0\.92\);/);
  assert.match(homeCss, /--d3-top-ink-sub:\s*rgb\(255 255 255 \/ 0\.80\);/);
  assert.match(homeCss, /--d3-top-ink-muted:\s*rgb\(255 255 255 \/ 0\.68\);/);
  assert.match(homeCss, /--d3-top-shadow:\s*0 1px 3px rgba\(0, 0, 0, \.72\), 0 0 8px rgba\(0, 0, 0, \.36\);/);
  // 지갑(금 · 은 · 동 · 가방)과 숫자는 회색(--d3-t3) 대신 순백 오퍼시티 + 그림자를 쓴다.
  assert.match(homeCss, /#game \.top-purse \{[^}]*color:var\(--d3-top-ink-sub\);[^}]*text-shadow:var\(--d3-top-shadow\); \}/);
  assert.match(homeCss, /#game \.top-purse b \{[^}]*color:var\(--d3-top-ink-strong\); \}/);
  assert.match(homeCss, /#game \.top-purse :is\(\.ds-currency__label,\.money-name\) \{ color:var\(--d3-top-ink-sub\); font-weight:500; \}/);
  assert.doesNotMatch(homeCss, /#game \.top-purse[^{]*\{[^}]*var\(--d3-t[123]\)/);
  // 시각 · 목적지 · 음악 플레이어 보조 글자도 순백 오퍼시티 통일
  assert.match(homeCss, /#game \.topbar \.top-d3-clock \{ color:var\(--d3-top-ink-sub\); text-shadow:var\(--d3-top-shadow\); \}/);
  assert.match(homeCss, /#game\.tower-app \.topbar \.top-objective-bar \{ color:var\(--d3-top-ink\); text-shadow:var\(--d3-top-shadow\); \}/);
  assert.match(homeCss, /#game \.topbar \.mp-box:not\(\[data-open\]\) \.mp-caret:not\(:hover\):not\(:focus-visible\) \{ color:var\(--d3-top-ink-muted\); \}/);
  // 일정 띠(다음 · 빈 일정 · 남은 시간 · 화살표 · 마름모)도 회색(--d3-t2/--d3-t3)을 남기지 않는다.
  const topStrip = plannerCss.slice(plannerCss.indexOf('/* ---- 윗줄 일정 띠 ---- */'), plannerCss.indexOf('/* ---- 오늘 쪽지 ---- */'));
  assert.doesNotMatch(topStrip, /var\(--d3-t[123]\)/);
  assert.match(topStrip, /\.top-planner-bar\[data-phase="later"\] \.top-plan-k \{ color:var\(--d3-top-ink-sub/);
  assert.match(topStrip, /\.top-planner-bar \.top-plan-rem \{[^}]*color:var\(--d3-top-ink-sub/);
  assert.match(topStrip, /\.top-planner-bar \.top-plan-caret \{[^}]*color:var\(--d3-top-ink-muted/);
  // #content가 양피지 위쪽 drop-shadow를 y=72px 경계에서 수평으로 자르지 않도록 overflow:visible을 유지한다.
  assert.match(homeCss, /#game\.app\.tower-app:has\(\.play-desk\) #content \{ overflow:visible; \}/);
});
