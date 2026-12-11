# NPSC-New-Tower-Game UI 전수 감사 보고서 (UI-AUDIT)

> **감사 대상**: `dist/ui/` 전체 (CSS 58개, JS/MJS 96개) 및 `dist/game-app.js`, `dist/index.html`, `dist/design-system.html`
> **기준 테마**: D-3 리뉴얼 (`data-visual-theme="d3"`) 최우선, `original` / `rpg` 호환성 병행 점검
> **목적**: 공식 디자인 시스템(`docs/DESIGN-SYSTEM.md`, `dist/ui/ds/`) 설계 및 2단계 리팩토링 착수 전 4대 핵심 불일치 영역의 정확한 현황과 수치를 기록한다.

---

## 요약 지표 (Baseline Snapshot)

| 감사 영역 | 주요 발견 수치 | 핵심 문제 |
|---|---|---|
| **1. 탭(Tabs)** | `role="tablist"` **21개** · 독립 CSS 탭 클래스 **16종** | `tabsKeydown` 키보드 탐색이 `.scene-tabs`에만 걸려 **13개 탭리스트가 키보드 방향키 미지원**. 높이 `20px~64px`, 활성 인디케이터 6종 혼재 |
| **2. 버튼 & 버튼 그룹** | 버튼 시스템 **14종** · 고유 높이 값 **13종**(`24px~48px`) | `min-height: 0 !important` 강제 덮어쓰기 19건. 좌우 인접 버튼의 폭·높이·패딩·모양(`clip-path` 유무) 어긋남이 11개 주요 화면에서 확인 |
| **3. 정보 표현** | 배지/필/칩/태그 클래스 **120+종** | 동일 정보(재화, 등급, 상태, 날씨, 호감도, 미확인 수 등)가 화면마다 캡슐(`999px`)·사각 박스·이모지·비트맵·평문으로 제각각 표현 |
| **4. 아이콘** | `icons.mjs` 73개 + `sigil()` 21개 + **인라인 `<svg>` 63개** + 유니코드/이모지 **16개 파일** | `icons.mjs`는 `stroke-width="2"` 고정(`--ui-icon-stroke: 1.5px` 미연동). 인라인 SVG가 `12×12`~`32×32`, `stroke-width` `1.3~2.1`로 파편화 |
| **토큰 위생** | `dist/ui/*.css` 원시 `#hex` **2,254건** | D-3 기본 팔레트 외 파일마다 임의 hex/rgba 하드코딩 다수 존재 |

---

## 1. 탭 (Tabs) 전수 현황

### 1-1. 전체 탭 렌더러 및 스타일 비교표

`dist/ui/` 내 모든 `role="tablist"` 및 탭 역할 `role="group"`을 전수 조사한 결과, **21개 탭리스트**가 **16개의 서로 다른 CSS 클래스 체계**로 분산되어 있다.

| # | 화면 / 기능 | JS 렌더러 위치 | 컨테이너 / 탭 클래스 | `renderTabs` / `.scene-tabs` | 키보드 탐색 (`tabsKeydown`) | 유효 높이 (D-3 기준) | 폭 배분 정책 | 활성 표시 방식 & 색상 |
|---|---|---|---|---|---|---|---|---|
| 1 | **등반자 수첩 L1** | `climber-book.js:180` | `.cb-tabs.sb-tabs` | 미사용 (커스텀) | ❌ 미지원 | 데스크톱 `var(--cb-top)`(`64px`) / 모바일 `48px` | `flex` auto + `gap: 34px` | `t1` 텍스트 + `2px` `--em` 밑줄 + 중앙 `9px` 회전 마름모(`::before`) + 세리프 번호(`--em`) |
| 2 | **편지함 보관함** | `climber-book-mail.js:201` | `.cb-mail-boxes` / `.cb-mail-box-tab` | 미사용 | ❌ 미지원 | `34px` | `flex` auto | `t1` 텍스트 + `2px` `--em` 밑줄 + 숫자(`--em`) |
| 3 | **현장 수첩 (의뢰·상점·가방)** | `field-kit.js:1042` | `.scene-tabs.kit-tabs` | `.scene-tabs` 수동 조합 | ✅ 지원 | D-3 `42px` / Original `38px` | D-3 `flex` auto (`gap:26px`) / Original `grid 4~5등분` | D-3 `--d3-em` 텍스트 + `2px` 밑줄 / Original `inset 0 -2px` + 배경 변경 |
| 4 | **대장간 기능 (수리/분해)** | `field-kit.js:635` | `.kit-seg-group.kit-smith-modes` / `.kit-seg-btn` | 미사용 | ❌ 미지원 | `30~32px` | `inline-flex` 세그먼트 | `.play-window [role="tab"]` 규칙과 세그먼트 규칙 충돌 |
| 5 | **길드 창구** | `guild.js:321` | `.scene-tabs.guild-tabs` | `.scene-tabs` 수동 조합 | ✅ 지원 | 부모 bar stretch (`~44px`) | `flex` auto (`gap: 26px`) | `--gw-em` 텍스트 + `2px` 밑줄 (별도 `--gw-*` 토큰 체계) |
| 6 | **탐색 지도 (지도/목록)** | `map.js:455` | `.scene-tabs.floor-map__tabs` | ✅ `renderTabs()` | ✅ 지원 | `map.css` `44px` → `tactical-dossier.css` `20px` → D-3 밑줄 | `grid 1fr` / `inline-flex` | `map.css` 원형 캡슐(`#dce7d3`) → `tactical-dossier` `--sub` 채움 → D-3 `--d3-em` 밑줄 (3중 덮어쓰기) |
| 7 | **게임 설정** | `game-settings.js:298` | `.scene-tabs.settings-tabs` | ✅ `renderTabs()` | ✅ 지원 | `34px` / `36px` | `grid repeat(3, 1fr)` | Original `border-bottom: var(--point)` + 배경 / D-3 `.play-window` 밑줄 |
| 8 | **등반자 편집 섹션** | `player-editor.js:329` | `.scene-tabs.player-edit-tabs` / `.player-edit-tab` | ✅ `renderTabs()` | ✅ 지원 | `28px` | `flex-wrap`, `flex: 1 1 auto` | 박스 테두리(`--point-border`) + `inset 0 -2px` + `5px` dirty 사각점 |
| 9 | **상태 수첩 (레거시/모바일)** | `status-notebook.js:774` | `.scene-tabs.sb-tabs` | ✅ `renderTabs()` | ✅ 지원 | `36px` / D-3 `40px` | `grid 3~5등분` / D-3 `flex` 박스 (`min-width:84px`) | D-3에서 박스 테두리(`border:1px solid var(--d3-ln)`)로 다른 탭과 이질적 |
| 10 | **도감 문서 분류** | `discovery-atlas.js:241` | `.atlas-doc-tabs` / `.atlas-doc-tab` | 미사용 | ❌ 미지원 | `34px` | Original `auto-fit 1fr` / D-3 `flex` (`gap:22px`) | D-3 `--d3-em` + `2px` 밑줄 |
| 11 | **도감 항목 분류** | `discovery-atlas.js:219` | `.atlas-tabs` (`role="group"`) | 미사용 | ❌ 미지원 | `30~34px` | `flex-wrap` (`gap: 6px`) | `aria-pressed="true"` + D-3 밑줄 (역할은 탭이나 `role="group"` 혼용) |
| 12 | **소식·일정·둘러보기 허브** | `scene-popovers.js:74` | `.hub-tabs` / `.hub-tab` | 미사용 | ❌ 미지원 | `38px` | `grid repeat(3, 1fr)` | `.is-active` 클래스 + `t1` 텍스트 + `2px` `--d3-em` 밑줄 + `rgba(--d3-em-rgb,.10)` 배경 |
| 13 | **안내 모아보기 카테고리** | `notice-center.js:738` | `.nc-cats` / `.nc-cat-chip` | 미사용 | ❌ 미지원 | `28~30px` | 가로 스크롤/랩 칩 형태 | 칩 외형인데 `role="tablist"` 사용 (Tabs와 Chip 경계 혼선) |
| 14 | **뒤뜰 메인 탭 (최대 6~7개)** | `yard.js:105` | `.yard-tabs` / `.yard-tab` | 미사용 | ❌ 미지원 | `36px` | `grid repeat(auto-fit)` → 좁은 화면 `repeat(4, 1fr)` 2줄 꺾임 | `--point-soft` 배경 + `inset 0 -2px` |
| 15 | **뒤뜰 밭 칸 선택** | `yard.js:394` | `.yard-plotbar` | 미사용 | ❌ 미지원 | 가변 | 가로 칩/칸 나열 | `data-tone`별 커스텀 색 |
| 16 | **뒤뜰 보조 탭 (텃밭/멍냥/주방/목장/공방)** | `cats.js:959`, `kitchen.js:425`, `laboratory.js:451`, `ranch.js:927`, `yard.js:466` | `.yard-pet-subtabs` / `.yard-pet-subtab` | 미사용 | ❌ 미지원 | 패딩 기반 `~32px` | `grid 2/3/4등분` (`is-three`, `is-four`) | `--pet-em` 사각 테두리 + `--pet-em-soft` 채움 (밑줄 없음, 별도 `--pet-*` 토큰) |
| 17 | **멍냥이 목록 필터 (보유/전체)** | `cats.js:545` | `.yard-pet-filter` (`role="group"`) / `.cat-tabs` | 미사용 | ❌ 미지원 | `32px` | `grid repeat(2, 1fr)` | `aria-pressed="true"` + `--point-soft` + `inset 0 -2px` |
| 18 | **목장 도감 종족** | `ranch.js:874` | `.ranch-chips` | 미사용 | ❌ 미지원 | 칩 높이 | `flex-wrap` 칩 | 칩 외형인데 `role="tablist"` 사용 |
| 19 | **별채 꾸미기 자리** | `yard-annex.js:204` | `.annex-drawer-tabs` / `.annex-drawer-tab` | 미사용 | ❌ 미지원 | 가변 | `flex-wrap` | `.is-selected` 클래스 + 잠금 이모지 `🔒` |
| 20 | **평상 손님/다과/흔적** | `yard-gate.js:398` | `.gate-gtabs` / `.gate-gtab` | 미사용 | ❌ 미지원 | 2줄 카드(`~42px`) | `flex-wrap` | `role="tablist"` 안에 `aria-pressed` 사용(ARIA 규격 불일치: `role="tab"` + `aria-selected` 누락) |
| 21 | **작성기 쓰기 방식 (서술/대사)** | `views.js:299` | `.d3-mode-tabs` (`role="group"`) | 미사용 | ❌ 미지원 | `28~30px` | `inline-flex` 세그먼트 | D-3 전용 세그먼트 |

### 1-2. 탭 핵심 불일치 진단
1. **키보드 접근성 단절**: `dist/ui/shared.js:148`의 `tabsKeydown`이 `.scene-tabs[role="tablist"]`만 검사해 **21개 중 13개 탭리스트**에서 `←/→/Home/End` 키가 동작하지 않는다.
2. **역할·외형 혼재**:
   - 같은 L2 패널 탭인데 현장 수첩은 `42px` 언더라인(`--d3-em`), 허브 팝업은 `38px` 언더라인 + 10% 배경, 뒤뜰 보조 탭은 `32px` 사각 박스(`--pet-em`), 등반자 편집은 `28px` 박스+언더라인으로 화면마다 색·높이·모양이 제각각이다.
   - 필터 칩(`.nc-cats`, `.ranch-chips`)에 `role="tablist"`를 붙이거나, 반대로 탭(`.gate-gtabs`)에 `aria-pressed`를 쓰는 ARIA 오용이 존재한다.
3. **고정/스크롤 정책 부재**: 6~7개인 `.yard-tabs`는 좁은 화면에서 2줄로 꺾이고(`.yard-tab:nth-child(n+5)`), `.cb-tabs`는 가로 스크롤로 처리해 통일된 임계치(2~4개 Fixed vs 5개+ Scrollable)가 없다.

---

## 2. 버튼 & 버튼 그룹 (Buttons & Button Groups) 전수 현황

### 2-1. 버튼 변형 및 높이 파편화 목록

`dist/ui/game-controls.css`가 `--game-action-height: 40px`, `--game-compact-height: 32px`, `--game-icon-size: 36px` 3단계만 선언했으나, 실제 기능 CSS들이 각자 버튼 시스템을 새로 만들어 **13가지 이상의 높이 값**이 공존한다.

| 버튼 시스템 / 클래스 | 정의 위치 | 높이 (px) | 패딩 / 모양 | 주 강조 스타일 (D-3) | 비고 |
|---|---|---|---|---|---|
| `.tower-btn` (기본) | `game-controls.css:18` | `min-height: 40px` | `5px 10px`, 직각 | `--point` / D-3 일부 `clip-path` 모따기 | `.secondary`, `.is-primary` 혼용 |
| `.tower-btn` (컴팩트) | `game-controls.css:28` | `min-height: 32px` | `3px 7px` | 테두리/밑줄 | `.vx-scene-exits`, `.sb-shortcut` 등 |
| `.cb-btn` / `.cb-btn.is-sm` | `climber-book.css:124-125` | `40px` / `32px` | `0 18px` / `0 12px` | `--em` 채움, `--d3-on-em` 텍스트 | 양피지 위 별도 색(`#8E7F68`) 하드코딩 |
| `.guild-btn` | `guild.css:40, 16, 380, 422` | `36px` / `32px` / `30px` / **`46px`** | `0 16px` / `0 12px` | `--gw-em` 채움 | 한 모듈 안에서 4가지 높이 사용 |
| `.cat-btn` / `.cat-btn.is-mini` | `cats.css:147, 348` | `32px` / `26~28px` / `38px` | `5px 11px` | `.is-accent`(소프트 채움) vs `.is-primary` vs `.is-danger`(`#b4533f` 하드코딩) | 텃밭·주방·목장·공방이 `.cat-btn` 차용 |
| `.kit-action` | `field-kit.css:306, 331, 668, 856, 1051` | `32px` / `28px !important` / **`27px !important`** | 주 `5px 12px` vs 보조 `5px 11px` | D-3에서 주 버튼만 `clip-path` + `padding-inline: 18px` | `!important` 다수 사용 |
| `.campfire-actions button` / `.scene-travel-actions` | `tactical-dossier.css:3518, 3551` | `min-height: 36px` | `padding-inline: 14px` | `button[type="submit"]` `#ffffff` 고정 텍스트 (노랑/하늘 포인트에서 대비 저하!) | `min-width` 없음 → "취소" vs 긴 확인 문구 폭 불균형 |
| `.regeneration-actions button` | `regeneration-dialog.css:47` | `min-height: 36px` | `0 14px`, `min-width: 72px` | `color: #fff` 하드코딩 | 모바일(`<=420px`)에서만 `flex: 1` |
| `.stroll-walk-btn` | `stroll.css:33` | `min-height: 34px` | `0 11px` | `--d3-em` 채움 | `rgba(255,255,255,.32)` 테두리 하드코딩 |
| `.top-drawer-btn` / `.window-control` | `d3-theme.css:243, 251, 513` | `34px` | `0 4px` / `34×34` 정사각 | 밑줄 / 사각 테두리 | `game-controls.css`의 `36px`과 2px 불일치 |
| `.annex-edit-btn` / `.dest-atlas-btn.is-icon` | `yard.css:1291`, `d3-theme.css` | `24px` | `0 10px` / `24×24` | `--pet-em` 채움 / 테두리 | 최소 높이 |
| `.player-edit-bar-actions .tower-btn` | `player-editor.css:121` | `min-height: 28px` | `4px 10px` | `.secondary` + 기본 | 하단 `.player-editor-actions`(`40px`)와 12px 차이 |
| `.d3-choices-toggle` vs `.vx-send` | `d3-home.css:137-138` | `28px` vs `36px` (기존 `40px`) | `0` vs `36×36` | 텍스트 링크 vs 주 버튼 | 같은 `.composer-actions` 행에 혼재 |
| `.log-edit-actions .tower-btn` / `.side-door-stop .tower-btn` | `tactical-dossier.css:4587, 4614` | `28px` / `38px` | 개별 지정 | 개별 지정 | 임의 중간 치수(`38px`) 발생 |

### 2-2. 인접한 좌우 버튼 크기·높이·정렬 불일치 구체 사례 목록

| # | 화면 / 다이얼로그 | 파일 및 위치 | 인접 버튼 구성 (좌 ↔ 우) | 구체적 불일치 현상 |
|---|---|---|---|---|
| 1 | **확인/알림 다이얼로그** | `confirm-dialog.js:51`, `tactical-dossier.css:3551` | `취소` ↔ `확인 / 이동하기 / 삭제하기` | `display: flex; justify-content: flex-end` + 고정 `min-width` 없음. 좌측 `취소`는 매우 좁고 우측 확인 버튼은 텍스트 길이에 따라 과도하게 넓어 좌우 비례가 무너짐. 확인 버튼 `color:#fff` 하드코딩으로 `gold`/`sky` 포인트에서 저대비 발생 |
| 2 | **캠프파이어 / 여관 / 거처 휴식** | `campfire.js:47, 271, 355`, `tactical-dossier.css:3518` | `취소` ↔ `거처에서 쉬기 · 무료` | 동일 문제: 짧은 `취소` 버튼(~54px)과 긴 확인 버튼(~160px+)이 비대칭 배치. 거처 하단 `.home-manage-bar`의 `.home-util-btn`과도 높이·패딩 규칙 분리 |
| 3 | **장면 재생성 다이얼로그** | `regeneration-dialog.js:28`, `regeneration-dialog.css:45` | `취소` ↔ `이 방향으로 다시 생성` | 데스크톱에서 `min-width: 72px`만 걸려 좌우 폭이 2배 이상 차이남(420px 이하에서만 `flex:1` 적용) |
| 4 | **상점/가방 인스펙터 액션** | `field-kit.js:379, 445`, `field-kit.css:306, 331, 832`, `d3-theme.css:603` | `모두 팔기 / 묶음 구매` ↔ `구매 / 사용` | `.kit-inspector-actions`가 `flex: 1 1 auto`로 내용 길이에 따라 좌우 폭이 달라짐. 또한 D-3에서 주 버튼에만 `clip-path` 모따기 + `padding-inline: 18px`가 적용되고 보조 버튼은 `11px` 직각이라 모양·좌우 여백이 어긋남 |
| 5 | **의뢰 카드 정산 푸터** | `field-kit.js:168`, `field-kit.css:366` | `의뢰 포기` ↔ `완료 보고 / 수락` | 주/보조 버튼 패딩 차이(`12px` vs `11px`) + D-3 모따기 비대칭. 보상 텍스트와 한 줄에 묶여 좁은 카드에서 비정형 줄바꿈 발생 |
| 6 | **길드 수매 / 경로 마감 / 기사 메모** | `guild.js:419, 529, 718`, `guild.css:86, 109, 422` | `귀환 도장 받기`(좌) ↔ `포기`(우) / `메모 버리기` ↔ `제출` | ① `guild.js:529`는 **주 행동이 왼쪽, 보조/취소가 오른쪽**으로 다른 다이얼로그(좌:취소, 우:확인)와 배치 순서 반대! ② `guild-buy-go` 버튼은 `46px`, 일반 `guild-btn`은 `36px`, 상단 바는 `32px`, 창구 인물은 `30px` |
| 7 | **등반자 편집 상단 바 vs 하단 바** | `player-editor.js:353, 463`, `player-editor.css:121`, `game-controls.css:78` | `취소` ↔ `저장` | 상단 sticky 바는 `28px` `inline-flex` 폭 자동, 하단 액션 바는 `40px` `grid auto-fit` 균등 폭. 같은 폼 안에서 취소/저장 버튼의 높이와 정렬 방식이 상반됨 |
| 8 | **장면 작성기 하단 도구줄** | `views.js:281-285`, `d3-home.css:136-138` | `선택지 토글 (28px)` ↔ `모델 선택 (36px)` ↔ `전송 (36px/40px)` | 한 가로줄(`.composer-actions`) 안에서 `28px` 텍스트 버튼, `36px` 드롭다운, `36~40px` 전송 버튼의 높이와 테두리 스타일이 제각각 |
| 9 | **장면 상단 이동/행동 바** | `views.js:535-595`, `d3-theme.css:364, 821`, `notice-center.css:5` | `이어진 길 / 구역 행동 (28px 밑줄)` ↔ `안내 [N]` | 왼쪽은 밑줄 텍스트 링크(`28px`), 우측 끝 `.notice-center-trigger`는 배지가 붙어 수직 중심선과 시각적 무게감이 다름 |
| 10 | **지도 하단 목적지 바** | `map.js`, `game-app.js`, `d3-home.css:308-311`, `d3-theme.css` | `이동하기` ↔ `세계지도(24×24)` · `자료도감(24×24)` | 목적지 이동 버튼(`32~36px` 또는 `24px` 강제 축소)과 우측 `24×24` 정사각 아이콘 버튼이 공존하며 `d3-home.css`에서 `!important` 6연타로 강제 정렬 중 |
| 11 | **편지함 하단 & 반려동물/주방/목장** | `climber-book-mail.js:509-574`, `cats.js:375, 407`, `kitchen.js:109` | `보관(★)` ↔ `답장` / `취소(is-mini)` ↔ `요리하기(is-primary)` | 편지함 하단에 `cb-btn`(40px)과 `cb-btn.is-sm`(32px) 혼용 가능 구조. 주방/목장/공방에서 `.cat-btn`(32px)과 `.cat-btn.is-mini`(26px), `.yard-animal-form-foot .cat-btn`(38px)이 인접 배치됨 |

---

## 3. 정보 표현 (Data Representation) 불일치 현황

동일한 게임 도메인 정보가 화면마다 **캡슐(pill) / 사각 배지 / 비트맵 이미지 / 유니코드 기호 / 평문** 중 서로 다른 형태로 표현되어 사용자가 "클릭 가능한 버튼/필터인지, 읽기 전용 정보인지" 즉시 구분하기 어렵다.

| 게임 정보 도메인 | 화면 A 표현 | 화면 B 표현 | 화면 C 표현 | 핵심 불일치 문제 |
|---|---|---|---|---|
| **1. 보유 재화 (금화/은화/동화)** | `money.js` `renderMoney()` — `16px` 코인 PNG(`assets/field-kit/coin.png` 등) + 볼드 숫자 (`field-kit`, `climber-book`, `views.js`, `laboratory.js`) | `status-notebook.js:755` — 텍스트 코드(`G/S/C` 또는 한글 라벨) + 모노 숫자 (이미지 없음) | `guild.js:416, 480` (`formatMoney`), `ranch.js:621`, `kitchen.js:162`, `climber-book-mail.js:721`, `discovery-atlas.js:188` — **`45닢` / `동화 12닢` 순수 텍스트** | 같은 "돈"이 어떤 곳은 코인 아이콘+숫자, 어떤 곳은 텍스트 라벨, 어떤 곳은 `N닢` 평문으로 3원화. 할인 원가도 `<s class="inn-price-orig">`, `<s class="kit-price-orig">`, `<del class="lab-orig-cost">`로 제각각 |
| **2. HP / MP / 스태미나** | `status-notebook.js:100` — 세그먼트 바(`.seg-bar`) + 미니 ECG SVG + 도트 + `HP · 체력` | `encounter-bar.js:57` — 연속 프로그레스 바 + `HP 72/100` + `%` | `party-round-panel.js:149` / `views.js:791` — 얇은 바(`.prc-hp-bar`, `.d3-mate-hp`) + 작은 숫자 | 바 높이·세그먼트 유무·색상 변수(`--fantasy-hp` vs 톤 클래스 `hpTone` vs `--d3-em`)가 화면마다 상이 |
| **3. 기본 능력치 (근력·민첩·지능·체력·지혜·행운)** | `stat-allocation.js:60` — 사각 카드 그리드(`.sb-stat-grid`) + 투자 버튼 | `climber-book.js:108` — 행 리스트 + 마름모 구간 핍(`.cb-dia`) + 최고치 강조 | `status-notebook.js:139` — 6각 레이더 SVG 차트 / `climber-book-growth.js` — 가로 눈금 바 | 라벨/수치 위계(보조색 라벨 + 강조색 `tabular-nums`)는 유사하나 영문 약어(`STR`) vs 한글(`근력`) 변환이 `renewalCopy` 문자열 치환에 의존 |
| **4. 아이템·장비 등급 / 강화 / 품질** | `blacksmith.js:28`, `equipment.js:37, 65` — `.kit-gear-tier` 사각 태그 + `+N` `.kit-blacksmith-enhance` | `field-kit.css` — `.bag-enh-pill` / `.equip-enh-badge` 캡슐/배지 | `yard-gate.js:320, 339`, `kitchen.js:186` — 유니코드 별 **`★★`** 평문 / `stroll.css:118` — 회전 마름모 핍(`.stroll-dia`) | 등급/레어리티/품질 표현이 사각 배지, 캡슐, `★★` 텍스트, 마름모 핍 4종으로 파편화되었고 고정 레어리티 컬러 토큰이 없음 |
| **5. 상태이상 / 버프 / 진행 상태** | `expedition-action-pad.js:227-374` — `.exp-charge-pill`, `.exp-assist-pill`, `.exp-guard-pill`, `.exp-mp-pill` (다중 캡슐 남발) | `cats.js:237`, `party-round-panel.js:227` — `♥ 기분 최고` 텍스트 칩 / `yard-annex.js:112, 223` — `.annex-rose-pill`, `.annex-rose-badge` | `discovery-atlas.js:199` `.atlas-status-badge`, `status-notebook.js:490` `완료 ✓` / `진행 중`, `field-kit.js:988` `✓ 완료` / `● 채굴 가능` | 클릭 불가 상태가 캡슐(`.pill`), 칩(`.chip`), 배지(`.badge`), 이모지 평문(`✓`, `●`, `♥`)으로 혼용되어 클릭 가능한 필터 칩과 시각적 충돌 발생 |
| **6. 현재 위치 · 층수** | `views.js:619` — 대형 장소 포스터(`.scene-poster` 56px 명조 / 132px 이탤릭 층수) | `map.js` / `d3-home.css` — `.dest-current-pill` 캡슐 | `climber-book-mail.js:197` — `✦ 장소명` / `stroll.js` — 비스타 오버레이 텍스트 | 헤더·수첩·팝업에서 위치를 표시하는 표준 메타 포맷이 없음 |
| **7. 시간 · 요일 · 날씨** | `views.js:582-585` — `.scene-world-clock` + `.scene-world-weather` (아이콘 + 라벨) | `views.js:624` — 포스터 하단 평문(`1일차 (월) · 오전 · 맑음`) | `stroll.js:66` — `.stroll-vista-pill` 반투명 캡슐 + 아이콘 / `scene-popovers.js:84` — `.hub-head-clock` 평문 / `yard-annex.js:114` — `D+N` 캡슐 | 같은 시간·날씨가 평문·아이콘 결합·반투명 캡슐로 화면마다 다름 |
| **8. NPC · 동행자 · 반려동물 · 호감도** | `climber-book-bonds.js`, `climber-book-mail.js`, `party-controls.js` — `npcPortrait()` 사각/원형 초상화 + 이름 | `stroll.css:93` — `16px` 원형(`.stroll-pal-av`) + 칩(`.stroll-flag.is-pal`) | `cats.js` — `animalIcon()` 16px 정수배 픽셀 스프라이트 / `affinity.js` — `.affinity-perk-chip` + `.affinity-track` / `status-notebook.js:293` — `♥ 취향` 칩 | 썸네일 프레임 크기·모서리(직각 vs 원형 `50%`)·호감도 단계 표기가 제각각 |
| **9. 미확인 알림 수 / 카운트** | `field-kit.css:565` — `.kit-tab-count` **완전 원형 캡슐(`border-radius: 999px`)** | `notice-center.css:11` — `.notice-trigger-badge` **직각 사각 채움(`17px`)** | `scene-popovers.js:78` — `.hub-tab-badge` **배경 없는 숫자** / `climber-book-mail.js:203` — 볼드 숫자 + `.cb-dot` / `guild.js:324` — `6px` 원형 닷(`.guild-tab-due`) | D-3 전체가 직각 기조인데 `.kit-tab-count`만 `999px` 원형이며, 나머지는 직각 채움·무배경 숫자·원형 닷·사각 닷(`5px` dirty)으로 모두 다름 |
| **10. 목록 필터 · 카테고리** | `field-kit.js:287`, `inventory.js:92` — `.kit-cat-chip` (`aria-pressed`, `30px` 사각 테두리) | `climber-book-bonds.js:111`, `climber-book-mail.js:212` — `.cb-chip` (`aria-pressed`) | `discovery-atlas.js:220` — `.atlas-filter-btn` (D-3에서 밑줄 탭으로 변형!) / `notice-center.js:726` — `role="tab"` 칩 | 같은 "필터 선택"이 어떤 곳은 칩, 어떤 곳은 밑줄 탭, 어떤 곳은 `role="tab"`으로 구현 |

---

## 4. 아이콘 (Iconography) 전수 현황

### 4-1. 4개 아이콘 소스의 규격 불일치 요약

| 소스 | 위치 | 수량 | `viewBox` | `stroke-width` | 선 끝/꺾임 | 문제점 |
|---|---|---|---|---|---|---|
| **① 시스템 아이콘 레지스트리** | `dist/ui/scene/icons.mjs` | 73개 | `0 0 24 24` | **`2` 하드코딩** | `round / round` | `design-tokens.css`의 `--ui-icon-stroke: 1.5px`가 실제 SVG에 미적용. `play/pause/next/prev`는 `fill="currentColor"`와 `stroke="currentColor"`가 동시 적용되어 선이 두꺼워짐. `stop`·`location-filled`만 `stroke="none"` |
| **② D-3 기하학 문양** | `dist/ui/shared.js` `sigil()` | 21개 | `0 0 32 32` | `1.25` | `round / round` | 규격 자체는 일관적이나, `encounter-bar.js`나 `guild.js`가 별도 `SIGILS`/`CREST` 이름으로 자체 SVG를 만들어 혼용 |
| **③ 인라인 `<svg>` (JS 하드코딩)** | `dist/ui/` 내 **20개 파일** | **63개** (UI 아이콘 44개 + 도메인 아트/차트/defs 19개) | `12×12`, `14×14`, `16×13`, `16×16`, `20×20`, `24×24`, `32×32`, 기타 | `1.3`, `1.4`, `1.5`, `1.6`, `1.8`, `1.85`, `1.9`, `2`, `2.1`, 미지정 | `round`, `square`/`miter`, 미지정 혼재 | `icons.mjs`에 이미 존재하는 아이콘(`play/pause/next/prev/repeat/vol/mute/x/plus/chevron/pin/check`)을 8개 파일에서 중복 재구현 |
| **④ 비트맵(PNG/WebP) & 유니코드/이모지** | `dist/assets/` (3,500+개) & JS **16개 파일** | PNG/WebP + 기호 13종 | — | — | — | `🔒`, `📍`, `⚖`, `♥`, `★`, `✓`, `✕` 등 플랫폼/글꼴마다 모양이 달라지는 유니코드·이모지가 UI 상태/버튼 라벨에 직접 삽입됨 |

### 4-2. JS 인라인 `<svg>` 63건 전수 목록 및 분류

#### A. 시스템 UI 아이콘으로 편입(`icons.mjs` 이관) 대상 — 44건 (13개 파일)

| 파일 | 위치 | 개수 | 현재 `viewBox` | 현재 `stroke-width` | 아이콘 용도 | 조치 (1단계 `icons.mjs` 편입 / 2단계 치환) |
|---|---|---|---|---|---|---|
| `ui/music-player.js` | L60–69 | 10 | `0 0 16 16` | 없음 / `1.3` / `1.4` / `1.6` / `1.8` | `play`, `pause`, `next`, `prev`, `repeat`, `sound`, `muted`, `caret`, `caretUp`, `alert` | 기존 `icons.mjs` 중복(8종) + **`chevron-up`**, **`alert-triangle`** 신규 등록 |
| `ui/expedition-action-pad.js` | L24–30 | 7 | `0 0 24 24` | `2` | `sword`, `target`, `spark`, `heart`, `bolt`, `shield`, `retreat` | `retreat`→`arrow-back-up` 재사용, 나머지 6종 **`sword`, `target`, `spark`, `heart`, `bolt`, `shield`** 신규 등록 |
| `ui/equipment.js` | L6–9 | 4 | `0 0 24 24` | `1.8` | 빈 슬롯 4종 (무기·방어구·마력석·장신구) | `sword`, `shield` 재사용 + **`diamond`**, **`ring`** 신규 등록 |
| `ui/encounter-bar.js` | L25–27 | 3 | `0 0 24 24` | `2` | 구역 보스(왕관), 층 보스(과녁), 사이드 조우(레이더) | `target` 재사용 + **`crown`**, **`radar`** 신규 등록 |
| `ui/tactical-intel.js` | L22, L435–436 | 3 | `14×14`, `12×12` | `1.6`, `1.3` | 토스트 닫기(`x`), 꺾쇠(`chevron-right`), X(`x`) | 기존 `x`, `chevron-right`로 완전 치환 가능 |
| `ui/cats.js` | L698, L996 | 2 (맵 5종 포함) | `16×13`, `16×16` | 없음 / `1.6` | 선택 마커(역삼각), 페이지 고양이 행동(`sleep`, `groom`, `free`, `roam`, `home`) | **`caret-down-filled`**, **`zzz`**, **`paw`**, **`clock`**, **`arrows-horizontal`**, **`home`** 신규 등록 |
| `ui/climber-book.js` | L29–30 | 2 | `16×16`, `12×12` | `1.5`, `1.4` | 뒤로(`chevron-left`), 화살표(`arrow-right`) | `chevron-left` 재사용 + **`arrow-right`** 신규 등록 |
| `ui/map.js` | L464, L516 | 2 | `0 0 16 16` | `1.4` | 현위치 과녁(`target`), 지도 확대(`maximize`) | `target` 재사용 + **`maximize`** 신규 등록 |
| `ui/sfx.js` | L1424–1425 | 2 | `0 0 24 24` | `2.1` (`square/miter`) | 효과음 켜짐/꺼짐 | 기존 `vol`, `mute`로 완전 치환 가능 |
| `ui/yard-gate.js` | L69–70 | 2 | `0 0 20 20` | 없음/커스텀 | 찻잔(`cup`), 소포(`package`) | **`cup`**, **`package`** 신규 등록 |
| `ui/climber-book-growth.js` | L13 | 1 | `0 0 12 12` | `1.6` | 스탯 투자 `+` | 기존 `plus`로 완전 치환 가능 |
| `ui/field-kit.js` | L654 | 1 | `0 0 24 24` | `1.6` | 합성/융합 (`fuse`) | **`fuse`** 신규 등록 |
| `ui/guild.js` | L16–17 | 2 | `24×24`, `32×32` | `1.9`, `1.4` | 압정(`pin`), 길드 문장(`crest`/방패) | `pin` 재사용 + `sigil('guild')` 또는 `shield` 통일 |
| `ui/party-round-panel.js` | L22 | 1 (맵 8종) | `0 0 24 24` | CSS 지정 | `attack`, `defend`, `role`, `ability`, `combo`, `down`, `check`, `cross` | `sword`, `shield`, `star`, `bolt`, `x`, `check` 재사용 + **`link`** 신규 등록 |
| `ui/notice-center.js` / `ui/scene-popovers.js` | L763 / L91 | 2 | `0 0 14 14` | `1.4` | 팝오버 리사이즈 손잡이 | **`resize-handle`** 신규 등록 |

#### B. 도메인 아트워크 / 데이터 시각화 / 장식용 `<svg>` (시스템 아이콘과 분리 유지) — 19건

| 파일 | 위치 | 개수 | 용도 | 분류 및 유지 사유 |
|---|---|---|---|---|
| `ui/brand-mark.js` | L4 | 1 | NPSC 좌상단 브랜드 마크 (`6 7.5 88 88`) | **브랜드 심볼** (`.d3-mark-point`/`base` 테마 연동 유지) |
| `ui/job-marks.js` | L279, L303 | 2 | 직업 고유 문장(32×32) 및 직업 글리프(24×24) | **도메인 엠블럼** (단, 24×24 직업 글리프는 `stroke-linecap`/`stroke-width` 정렬 검토 대상) |
| `ui/climber-book.js` | L60, L71 | 2 | 배경 궤도선(`620×620`), 모서리 장식(`1400×900`) | **배경 그래픽** |
| `ui/climber-book-mail.js` | L264 | 1 | 봉투 소인 스탬프(`178×104`) | **도메인 아트워크** |
| `ui/guild.js` | L18, L131, L145, L156, L165, L548, L636 | 7 | 등불 일러스트, 길드 도장/인장/낙관/서기 스탬프, 잉크 SVG `<filter>` defs | **도메인 아트워크 / 필터 정의** |
| `ui/map.js` | L503 | 1 | 지도 경로선 오버레이(`.floor-map__routes`) | **데이터 시각화** |
| `ui/status-notebook.js` | L83, L139 | 2 | 미니 ECG 파형(`28×10`), 6능력치 레이더 차트(`220×156`) | **데이터 시각화** |
| `ui/tactical-intel.js` | L191, L207 | 2 | 등반자/NPC 폴백 초상화(`64×64`) | **도메인 아트워크** |
| `ui/yard-gate.js` | L63 | 1 | 등급별 SVG `<filter>` defs (`0×0`) | **필터 정의** |

### 4-3. 유니코드·이모지 아이콘 혼용 현황 (16개 파일)

| 기호 | 사용 파일 예시 | 문제점 | 디자인 시스템 표준 대체안 |
|---|---|---|---|
| `🔒` / `📍` | `yard-annex.js:54, 174` | OS별 컬러 이모지로 렌더링되어 D-3 다크/양피지 톤을 깨뜨림 | `dsIcon('lock', {size:'xs'})`, `dsIcon('map-pin', {size:'xs'})` |
| `⚖` | `world-events.js:74` | 이모지 변형(VS16) 위험 및 폰트별 글리프 편차 | `dsIcon('scale', {size:'sm'})` |
| `♥` | `cats.js`, `party-round-panel.js`, `status-notebook.js`, `yard-annex.js`, `yard-gate.js`, `yard.js`, `ranch.js` | 기분 최고·연인 단계·취향·도트 말풍선에 모두 동일 `♥` 문자 혼용 | UI 메타/배지에서는 `dsIcon('heart-filled', {size:'xs'})` (단, 캔버스 위 플로팅 말풍선 이펙트는 게임 연출 예외) |
| `★` / `☆` | `climber-book-mail.js:119`, `ranch.js:451`, `status-notebook.js:289`, `yard-gate.js:320-603`, `kitchen.js:186` | 즐겨찾기 토글, 품질 등급, 특수 의뢰 표식이 텍스트 별표로 혼재 | 즐겨찾기: `dsIcon('star')`/`dsIcon('star-filled')`, 품질/등급: `dsBadge({variant:'rarity'})` |
| `✓` / `✕` / `●` / `○` | `field-kit.js`, `kitchen.js`, `laboratory.js`, `reply-controls.js`, `status-notebook.js`, `yard-annex.js` | 체크/미달/진행 상태가 문자 기호로 박혀 정렬·크기 불균일 | `dsIcon('check')` / `dsIcon('x')` 또는 `dsBadge({variant:'status'|'dot'})` |
| `✦` | `campfire.js`, `climber-book*.js`, `guild.js`, `views.js`, `yard-annex.js` | 섹션 키커 장식(D-3 아이덴티티 요소) | **장식용 타이포 불릿으로만 허용** (인터랙션 아이콘 대체 금지) |

### 4-4. 비트맵(PNG/WebP) 에셋 규격 현황

| 디렉터리 | 파일 수 | 주요 용도 | 현재 규격 및 문제 |
|---|---|---|---|
| `dist/assets/field-kit/` | 51개 | 통화 코인(`coin.png` 등), 보급 아이템 | `16×16`~`36×36` 혼용, 일부 픽셀아트 `image-rendering` 누락 |
| `dist/assets/icon-db/` & `equipment/` | 2,180개 | 아이템·장비 아이콘 | 컨테이너 크기가 화면마다 `24px`, `28px`, `32px`, `36px`, `40px`, `44px`, `48px`로 비규격화 |
| `dist/assets/portraits*` | 205개 | NPC/등반자 초상화 (일반/컷아웃/전신) | `object-position`(`50% 18%` vs `center` vs `top`) 및 `border-radius`(`0` vs `50%`) 혼재 |
| `dist/assets/animals/`, `cats/`, `ranch/`, `yard/` | 1,205개 | 반려동물·가축·마당 스프라이트 | `tests/typeface.mjs`에서 `animalIcon` 16px 정수배 규칙은 검증 중이나 타 픽셀 스프라이트는 공통 프레임 클래스 부재 |

---

## 5. 2단계 리팩토링 우선순위 제안

1. **P0 (즉시 효과 · 시각 불일치 해소)**:
   - 모든 `role="tablist"`에 `.ds-tabs` 3계층 규격 적용 및 `tabsKeydown` 범용화 (키보드 접근성 13건 일괄 해결)
   - 다이얼로그/모달/인스펙터 하단 버튼 쌍을 `.ds-btn-group[data-layout="equal"]` + 좌(취소/보조) · 우(확인/주 행동) 규격으로 일괄 정렬 (`confirm-dialog`, `campfire`, `regeneration-dialog`, `field-kit`, `guild`, `player-editor`)
2. **P1 (정보 위계 명확화)**:
   - 재화(`renderMoney`), 상태 배지(`.ds-badge`), 필터 칩(`.ds-chip`), 능력치 키-값(`.ds-kv`)을 정보 표현 매트릭스(`docs/DESIGN-SYSTEM.md` §6)에 따라 일원화
   - `color: #fff` 하드코딩 주 버튼을 `--ds-ink-on-accent`로 교체해 7종 포인트 컬러(특히 `gold`, `sky`) WCAG AA 대비 확보
3. **P2 (아이콘 및 토큰 위생 마감)**:
   - 인라인 UI `<svg>` 44건과 이모지(`🔒`, `📍`, `⚖`, `♥`, `★`)를 `dsIcon()`으로 치환하고 `tests/design-system-audit.mjs` 상한선을 `0`으로 잠금
