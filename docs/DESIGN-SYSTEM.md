# NPSC-New-Tower-Game 공식 디자인 시스템 명세서 (DESIGN-SYSTEM)

> **버전**: v2.5 (레이아웃 계약 · 정보 표시 · 진행 상태 부품 신설 — v2.4 변경 기록은 6장, v2.5는 7장)
> **적용 범위**: `dist/ui/ds/`, `dist/ui/scene/icons.mjs`, `dist/design-system.html` 및 전 게임 UI 화면
> **벤치마크 원칙**: LINE Design System (LDSM — 2단 계층 구조, Anatomy/Variants/Sizes/States 규격, LAICON 광학 아이콘 체계, Fixed vs Scrollable Tabs) + Gmarket Design System (GDS — 3계층 토큰 체계, Button/Chip/Badge/KV 정보 경계, Do/Don't 가이드)
> **기술 제약**: 순수 HTML / CSS / Vanilla ES Modules (외부 UI 프레임워크 없음). D-3 리뉴얼(`data-visual-theme="d3"`) 단일 테마 설계.

---

## 1. 아키텍처 & 거버넌스 (2-Tier Architecture)

LDSM의 2단 계층 구조를 NPSC 게임 UI에 적용한다.

| 계층 | 구성 요소 | 파일 위치 | 거버넌스 규칙 |
|---|---|---|---|
| **Tier 1 · Foundation** | 3계층 디자인 토큰(Color, Typography, Spacing, Radius, Elevation, Z-Index) · 아이콘 규격(System / Sigil / Artwork) | `dist/ui/ds/tokens.css`, `dist/ui/scene/icons.mjs` | 모든 기능 CSS와 컴포넌트는 **시맨틱 토큰만 참조**. 임의 hex/rgba 하드코딩 금지 |
| **Tier 2A · Common Primitives** | `ds-tabs`, `ds-btn`, `ds-btn-group`, `ds-stepper`, `ds-qty-action`, `ds-badge`, `ds-chip`, `ds-kv`, `ds-metric`, `ds-progress`, `ds-card` (`--parchment`), `ds-list-row`, `ds-modal`, `ds-field`, `ds-range`, `ds-disclosure`, `ds-alert`, `ds-toast`, `ds-menu`, `ds-kbd`, `ds-table`, `ds-section-head`, `ds-scroll`, `ds-icon`, `ds-thumb`, `ds-empty` (`--compact`/`--inline`), `ds-skeleton`, `ds-pagination`, `ds-name-outline`, `ds-currency`, `ds-entity`, `ds-segmented`, `ds-toolbar`, `ds-control-group`, `ds-popover`, `ds-dropdown`, `ds-checkbox`, `ds-radio`, `ds-switch`, `ds-input`, `ds-select`, `ds-textarea`, `ds-chip-group`, `ds-sigil`, `ds-badge--dot` (v2.4 목록 보강) | `dist/ui/ds/components.css`, `dist/ui/ds/primitives.js` | 전역에서 동일한 높이·색·상태·키보드 계약을 강제. 기능별 덮어쓰기(`!important` 등) 금지 |
| **Tier 2B · Domain Extensions** | 장면 포스터, 전투 인카운터 바, 등반자 수첩, 마당 디오라마, 길드 신문, 6각 레이더 차트 등 게임 고유 위젯 | `dist/ui/*.css`, `dist/ui/*.js` | 내부 버튼·탭·배지·칩·입력창·수치는 **반드시 Tier 2A 프리미티브를 조립**해서 구성 |

### CSS Cascade 계층 전략
`dist/ui/ds/tokens.css`와 `dist/ui/ds/components.css`는 CSS Cascade Layers를 선언해 우선순위 충돌과 `!important` 남용을 원천 차단한다.

```css
@layer ds-tokens, ds-base, ds-components, feature;
```

- `ds-tokens`: 원시/시맨틱/컴포넌트 토큰 선언 (`tokens.css`)
- `ds-base`: `.ds-*` 공통 리셋 및 접근성 포커스/모션 기반
- `ds-components`: 이름만 예약된 층(현재 비어 있음).
- **실제 동작 (v2.4 정정)**: `components.css`의 컴포넌트 규칙은 **레이어 밖(unlayered)** 이고 레거시 CSS 뒤에 로드된다. 그래서 같은 명시도에서는 `.ds-*`가 이기고, 레거시가 더 높은 명시도나 `!important`로 덮는 경우만 문제가 된다(→ 레거시 쪽 `:not(.ds-btn)` 가드, 묶음 5). 토큰은 `ds-tokens` 층이라 레거시가 같은 이름을 비레이어로 다시 선언하면 그쪽이 이긴다 — DS 토큰 이름을 레거시에서 재선언하지 않는다.

---

## 2. Foundation · 3계층 디자인 토큰 (Color, Type, Space, Radius, Elevation)

GDS의 **Primitive → Semantic → Component** 3계층을 따른다.

### 2-1. Color Tokens

#### Tier 1: Primitive Palette (`--ds-p-*`)
원시 색상 값은 `dist/ui/ds/tokens.css`의 `:root` 내부에만 존재하며, 컴포넌트 CSS나 기능 CSS에서 직접 참조하지 않는다.
- **Parchment Neutrals**: `--ds-p-parchment-50` (`#F3ECDC`), `--ds-p-parchment-100` (`#E9DFC8`), `--ds-p-parchment-200` (`#E2D7BE`), `--ds-p-parchment-300` (`#CBBFA6`), `--ds-p-parchment-400` (`#B5A78E`), `--ds-p-parchment-500` (`#8E7F68`, **테두리·비활성 전용** — 글자 대비 2.94:1이라 본문 글자 금지), `--ds-p-ink-900` (`#241C17`), `--ds-p-ink-700` (`#4C4032`), `--ds-p-ink-500` (`#615443`), `--ds-p-ink-400` (`#6B5E4C`)
- **Status Spectrum (Dark / Parchment 쌍)**:
  - Success: `#8CC08A` (dark) / `#2A5F33` (parchment)
  - Warning: `#E5B567` (dark) / `#754C0D` (parchment)
  - Danger: `#EB7A72` (dark) / `#992C28` (parchment)
  - Info: `#7FC2DE` (dark) / `#1C5A7C` (parchment)
  - v2.4: 양피지 값은 **자기 색 13~14% 틴트 위에서도 4.6:1 이상**이 되도록 어둡게 다시 잡았다(배지·틴트 알림이 늘 틴트 위에 놓이므로).
- **Domain Vitals & Currency**:
  - HP `#8CC08A` / `#2B6A37`, MP `#7FB6C9` / `#1B5E82`, Stamina `#E2B86B` / `#87570B`
  - Gold `#F0BC5E` / `#8A5707`, Silver `#CBD4DC` / `#4E5A65`, Copper `#D98D5F` / `#8A4519`
- **Rarity Spectrum (5단계 고정)**:
  - Common (`일반`): `#C9BBA5` / `#4C4032`
  - Uncommon (`고급`): `#7CC48A` / `#246034`
  - Rare (`희귀`): `#73B8EC` / `#1B5887`
  - Epic (`영웅`): `#B894F6` / `#5B359E`
  - Legendary (`전설`): `#F0BC5E` / `#764B0A`

#### Tier 2: Semantic Tokens (`--ds-*`)
모든 UI 표면은 **다크 크롬(`data-surface="dark"`, 기본값)** 또는 **양피지 본문(`data-surface="parchment"`)** 중 하나에 속한다. 컨테이너에 `data-surface="parchment"`만 선언하면 하위 모든 `.ds-*` 컴포넌트의 텍스트·테두리·포인트·상태·레어리티 색상이 WCAG AA(≥ 4.5:1) 기준으로 자동 전환된다.

| 역할 그룹 | 시맨틱 토큰 | 다크 크롬 (`data-surface="dark"`, D-3) | 양피지 표면 (`data-surface="parchment"`) |
|---|---|---|---|
| **Surface** | `--ds-bg-canvas` | `var(--d3-g0)` | `var(--ds-p-parchment-100)` (`#E9DFC8`) |
| | `--ds-bg-surface` | `var(--d3-g1)` | `var(--ds-p-parchment-100)` (`#E9DFC8`) |
| | `--ds-bg-elevated` | `var(--d3-g2)` | `var(--ds-p-parchment-200)` (`#E2D7BE`) |
| | `--ds-bg-deep` | `var(--d3-deep)` | `var(--ds-p-parchment-50)` (`#F3ECDC`) |
| | `--ds-bg-parchment` | `var(--d3-pp)` | `var(--ds-p-parchment-100)` |
| **Ink** | `--ds-ink-primary` | `var(--d3-t1)` (~13:1) | `var(--ds-p-ink-900)` (12.65:1) |
| | `--ds-ink-secondary` | `var(--d3-t2)` (~8.4:1) | `var(--ds-p-ink-700)` (7.60:1) |
| | `--ds-ink-muted` | `var(--d3-t3)` (~5.5:1) | `var(--ds-p-ink-500)` (5.55:1) |
| | `--ds-ink-on-accent` | `var(--d3-on-em)` | `var(--ds-p-parchment-50)` (짙은 종이 포인트 채움 위 밝은 글자, ≥ 6.3:1) |
| | `--ds-ink-on-parchment` | `var(--ds-p-ink-900)` | `var(--ds-p-ink-900)` |
| **Border** | `--ds-border-subtle` | `var(--d3-ls)` | `var(--ds-p-parchment-300)` |
| | `--ds-border-default` | `color-mix(in srgb, var(--d3-ln) 72%, var(--d3-ls))` | `var(--ds-p-parchment-400)` |
| | `--ds-border-strong` | `var(--d3-ln)` | `color-mix(in srgb, var(--ds-p-ink-700) 58%, var(--ds-p-parchment-400))` |
| | `--ds-border-control` | `color-mix(in srgb, var(--ds-ink-muted) 78%, var(--ds-border-strong))` | 같은 식(양피지 값으로 다시 계산) — 입력·칩·스테퍼·체크·스위치·range 트랙 경계, 표면·우물 대비 3:1 이상 (v2.4) |
| | `--ds-border-parchment-strong` | — | `var(--ds-p-parchment-500)` (양피지 위 강한 테두리 전용) |
| | `--ds-border-accent` | `color-mix(in srgb, var(--ds-accent-default) 65%, transparent)` | `color-mix(in srgb, var(--ds-accent-on-parchment) 68%, transparent)` |
| **Accent** | `--ds-accent-on-parchment` | — | `var(--d3-em-pp)` — **AA 보정된 짙은 종이 포인트**(맨 종이 ≥ 5.6:1 · 자기 틴트 위 ≥ 4.6:1) |
| | `--ds-accent-default` | `var(--d3-em)` | `var(--ds-accent-on-parchment)` |
| | `--ds-accent-solid` | `var(--d3-em)` (`crimson`은 `#C93B50`로 AA 4.74:1 보정) | `var(--ds-accent-on-parchment)` (**D1: 짙은 채움** — 세그먼트 썸·체크·스위치·range·주 버튼, 채움↔양피지 ≥ 5.6:1) |
| | `--ds-accent-hover` | `var(--d3-em-hover)` (= `--d3-em-hi`, `crimson`만 `#B5334A` — 흰 글자 5.66:1) | `color-mix(in srgb, var(--ds-accent-on-parchment) 84%, var(--ds-p-ink-900))` |
| | `--ds-accent-soft` | `color-mix(in srgb, var(--ds-accent-default) 14%, transparent)` | `color-mix(in srgb, var(--ds-accent-on-parchment) 14%, transparent)` |
| | `--ds-accent-ink` | `var(--d3-em-text)` (= `--d3-em`, `crimson`만 `#EE6A7C` — 자기 틴트 위 4.80:1) | `var(--ds-accent-on-parchment)` (맨 종이 5.66~5.77 / 틴트 위 4.62~4.71:1) |
| **Status** | `--ds-status-{success,warning,danger,info}` | Dark spectrum (6.03~8.88:1) | Parchment spectrum (4.67~5.35:1) |
| | `--ds-status-*-soft` / `*-border` | `color-mix(..., 14% / 48%, transparent)` | `color-mix(..., 13% / 44%, transparent)` — **양피지 블록에서 다시 계산**(아래 주의) |
| **Vitals** | `--ds-vital-{hp,mp,stamina}` | `#8CC08A` / `#7FB6C9` / `#E2B86B` | `#2B6A37` / `#1B5E82` / `#87570B` (막대 채움 전용) |
| **Currency** | `--ds-currency-{gold,silver,copper}` | `#F0BC5E` / `#CBD4DC` / `#D98D5F` | `#8A5707` / `#4E5A65` / `#8A4519` |
| **Rarity** | `--ds-rarity-{common,uncommon,rare,epic,legendary}` | Dark 5단계 (6.86~9.62:1) | Parchment 5단계 (자기 14% 틴트 위 4.6:1 이상) |

> **커스텀 속성 해석 주의 (v2.4)**: `var()`는 **선언한 요소에서 먼저 풀린 뒤** 그 결과가 상속된다. 그래서 `:root`에서 `color-mix(…var(--ds-status-success)…)`로 만든 틴트는 양피지 컨테이너가 `--ds-status-success`만 바꿔도 다크 값으로 남는다. 다른 토큰을 참조하는 파생 토큰(틴트·테두리·포인트)은 **표면 블록마다 다시 선언**한다.
>
> **다크 복귀 (`[data-surface="dark"]`)**: 양피지 패널 안에서 다크 크롬 조각이 필요하면 `data-surface="dark"`를 선언한다. 토큰 파일이 다크 시맨틱 전부(틴트 포함)를 다시 선언해 양피지 값을 물려받지 않는다.
>
> **D-3 팔레트의 대비 보조 변수**: `--d3-em-hover`(채움 위 `--d3-on-em` 글자와 AA를 지키는 올림 채움 — 레거시 `.tower-btn` 등 올림 채움도 이것만 쓴다), `--d3-em-text`(어두운 바탕·틴트 위 포인트 글자). 직접 고르기(`accent-custom.js`)는 고른 색에서 이 값들과 `--d3-em-pp`·`--d3-em-ink`를 계산할 때 위 대비 하한을 스스로 맞춘다.

#### 7종 포인트 컬러 × 이중 표면(다크/양피지) WCAG AA 매핑표

| 포인트 테마 (`data-accent-theme`) | 한국어 명칭 | 다크 캔버스 (`--d3-g0`) | 다크 표면 (`--d3-g1`) | 다크 포인트 (`--ds-accent-default`) | 다크 대비 (`em / g1`) | 버튼 전경 (`--ds-ink-on-accent`) | 버튼 대비 (`on / solid`) | 양피지 종이 포인트 (`--d3-em-pp`) | 양피지 대비 (`맨 종이 / 틴트 위 / 채움 위 글자`) |
|---|---|---|---|---|---|---|---|---|---|
| `ember` (기본) | 노을 주황 | `#1B1512` | `#241C17` | `#FF6E20` | **5.99:1** (AA) | `#1B1512` | **6.45:1** (AA) | `#893D12` | **5.77 / 4.71 / 6.49** |
| `sky` | 구름 하늘 | `#141619` | `#1A1D21` | `#74D4FF` | **10.15:1** (AAA) | `#101B24` | **10.47:1** (AAA) | `#215A79` | **5.68 / 4.66 / 6.39** |
| `jade` | 숲이끼 비취 | `#141917` | `#1A211F` | `#3CC49A` | **7.46:1** (AAA) | `#0F1E19` | **7.83:1** (AAA) | `#1E5F49` | **5.67 / 4.65 / 6.38** |
| `crimson` | 연지 다홍 | `#191415` | `#211A1B` | `#E85468` (Solid `#C93B50` · 올림 `#B5334A` · 글자 `#EE6A7C`) | **4.80:1** (틴트 위, 글자) | `#FFF8F6` | **4.74 / 올림 5.66** (AA) | `#982D3C` | **5.70 / 4.62 / 6.41** |
| `violet` | 별빛 제비꽃 | `#161419` | `#1D1A21` | `#A67BF5` | **5.54:1** (AA) | `#161124` | **5.94:1** (AA) | `#663EA4` | **5.67 / 4.64 / 6.38** |
| `gold` | 꿀빛 노랑 | `#191714` | `#211F1A` | `#F7B832` | **9.30:1** (AAA) | `#1B1512` | **10.20:1** (AAA) | `#744D10` | **5.66 / 4.66 / 6.37** |
| `custom` | 직접 고르기 | 동적 HSL (`accent-custom.js`) | 동적 HSL | 동적, 바탕·틴트 위 ≥ 4.6:1이 될 때까지 명도 보정 | **≥ 4.6:1** | 두 후보 중 대비가 큰 쪽 | **≥ 4.6:1** (올림 포함) | 동적, 하한 충족까지 어둡게 | **≥ 5.0 / ≥ 4.6 / ≥ 6.0** |

> **도메인별 그림자 토큰 별칭 금지 (Shadow Alias Zero-Lock)**: 모든 기능 CSS는 `--ds-*` 시맨틱 토큰을 직접 참조한다. `--pet-*`, `--gw-*`, `--pn-*`, `--mp-*` 색상 재별칭처럼 `--ds-*`를 도메인 접두사로 1:1 재선언하는 그림자 토큰 계층은 금지한다(`tests/design-system-audit.mjs`에서 `--pn-*`, `--gw-*`, `--pet-*` 0건 자동 검증). 단, 상태에 따라 동적으로 변하는 도메인 의미 변수(`--od-tone`, `--wev-cat`)와 순수 레이아웃 폭 변수(`--mp-col`)는 허용하며, 기본값은 반드시 `--ds-*` 시맨틱 토큰에 바인딩한다.
>
> **스프라이트·맵 이름표 윤곽선 토큰 (`--ds-name-outline` / `.ds-name-outline`)**: 552×336 픽셀 맵 위 이름표(`.cat-nest-name`, `.gate-name`)의 2px 검은 외곽선 `text-shadow`는 `tokens.css`의 `--ds-name-outline` 단일 토큰만 참조한다. 각 CSS 파일에 20방향 `text-shadow`를 중복 선언하지 않는다.

#### Tier 3: Component Tokens
컴포넌트 내부 치수·상태는 전용 변수로만 제어한다:
- `--ds-btn-h-{xs,sm,md,lg}`, `--ds-btn-px-{xs,sm,md,lg}` (모서리는 `--ds-control-radius` 하나)
- `--ds-tab-h-{primary,panel,segmented}`, `--ds-tab-indicator-h: 2px`
- `--ds-badge-h-{count,status}`, `--ds-chip-h-{sm,md}`
- `--ds-field-h-{sm,md,lg}`, `--ds-modal-w-{sm,md,lg}`

---

### 2-2. Typography Scale

**허용 폰트 패밀리** (`tests/typeface.mjs` 규칙 준수 — 기기 기본 고딕 `Inter`/`Arial`/`Pretendard`/`Malgun Gothic`/`system-ui` 선언 금지):
- `--ds-font-ui`: `"Paperlogy", "페이퍼로지", sans-serif` (모든 UI 컨트롤·본문·라벨)
- `--ds-font-display`: `"Eulyoo1945", "Noto Serif KR", "Gowun Batang", serif` (장소 제목·패널 제목·서사 강조)
- `--ds-font-numeric`: `"Playfair Display", "Eulyoo1945", "Noto Serif KR", serif` (대형 층수·연번·강조 세리프 숫자)
- `--ds-font-code`: `ui-monospace, monospace` (디자인 가이드 스니펫·토큰명 전용, 게임 화면 비사용)

| 역할 (Token) | 폰트 패밀리 | 크기 (`font-size`) | 굵기 (`weight`) | 행간 (`line-height`) | 자간 (`letter-spacing`) | 용도 |
|---|---|---|---|---|---|---|
| **Display** (`--ds-text-display`) | `--ds-font-display` | `32px` (장소 포스터 확장 `56px`) | `600` | `1.2` | `-0.02em` | 페이지 히어로, 장소명 포스터 |
| **Page Title** (`--ds-text-page`) | `--ds-font-display` | `24px` | `600` | `1.3` | `-0.015em` | 가이드 대제목, 전체 화면 헤더 |
| **Panel Title** (`--ds-text-panel`) | `--ds-font-display` | `18px` | `600` | `1.35` | `0` | **모달·드로어 최상단 헤더 제목 전용** (키커·부가설명은 `--ds-font-ui`) |
| **Section Title** (`--ds-text-section`) | `--ds-font-ui` | `14px` | `600` | `1.35` | `0` | **모든 모달 컨텐츠 본문의 섹션·구획 소제목 (페이퍼로지 통일)** |
| **Card Title** (`.ds-card__title` → `--ds-text-panel`) / **Item Title** (`--ds-text-section`) | `--ds-font-ui` | `18px` / `14px` | `600` | `1.35` | `0` | **모든 모달 본문 카드 제목, 품목·동물·시설·요리·의뢰명 (페이퍼로지 통일)** |
| **Body** (`--ds-text-body`) | `--ds-font-ui` | `13px` (서사 본문은 `--scene-font-size`, 기본 `15px`) | `400` | `1.6` | `0` | 설명 텍스트, 다이얼로그 본문 (**모든 설명·본문은 페이퍼로지**) |
| **UI Label** (`--ds-text-label`) | `--ds-font-ui` | `12px` | `600` | `1.35` | `0.01em` | 버튼, 탭, 칩, 폼 라벨 |
| **Meta** (`--ds-text-meta`) | `--ds-font-ui` | `11px` | `500` | `1.4` | `0.02em` | 보조 설명, 날짜·시간, 배지, 카운터 |
| **Numeric** (별도 토큰 없음 — 위 단계 크기 재사용 + `tabular-nums`) | **모달·금액·UI 수치 `--ds-font-ui`** / 메인·수첩 대형 장식 `--ds-font-numeric` | `12px` / `16px` / `24px` | `600` (대형 세리프 `500`) | `1.1` | `0` | **모든 모달 내 금액(`금/은/동`), 수량, HP/MP, 스탯, 카운트는 페이퍼로지 + `tabular-nums` 통일** |

> **글자 하한 · 반 픽셀 (v2.5, 결정 D5-A)**: 게임 화면 글자는 **11px 이상**(`--ds-text-meta`). 배지 안 숫자만 10px 예외. 반 픽셀 크기(11.5 · 12.5 …)는 쓰지 않는다 — 레거시 CSS 582곳을 정리했다(11px 이상은 아래 단계로 내림, 10.5px은 하한 11px로 올림). 11px 미만은 210곳 남아 래칫으로 줄인다(`tests/design-system-audit.mjs`).

> **모달 상단 헤더 vs 컨텐츠 본문 서체 원칙 (엄격 준수)**: **을유1945 명조(`--ds-font-display`, `600`) + 부가설명 페이퍼로지(`--ds-font-ui`)** 조합은 **모달 최상단 헤더(`.ds-modal__title`, `.window-titlebar h2`, `#map-dialog .drawer-top h2`, `.popup-head > h2` 등)**와 메인/등반자 수첩 대형 디스플레이 제목에만 적용한다. **모든 모달의 컨텐츠 본문**(섹션 제목, 카드·항목·동물·시설 타이틀, 부가설명, 금액 표기)은 예외 없이 **100% 페이퍼로지(`--ds-font-ui`)**로 통일한다.

---

### 2-3. Spacing, Radius & Elevation

#### Spacing Scale (`4px` 기반)
| 토큰 | 값 | 주요 용도 |
|---|---|---|
| `--ds-space-0-5` | `2px` | (v2.5) 제목-보조 줄 사이, 타일 몸 안쪽 간격 |
| `--ds-space-1` | `4px` | 아이콘-텍스트 최소 간격, 배지 내부 패딩 |
| `--ds-space-1-5` | `6px` | (v2.5) 상태 띠 · 배지 묶음 · 칸 나뉜 목록 행 사이 간격 |
| `--ds-space-2` | `8px` | **인접 버튼 그룹 기본 간격**, 칩 간격, 폼 라벨-필드 간격 |
| `--ds-space-3` | `12px` | 카드/행 내부 기본 패딩, 섹션 소단위 간격 |
| `--ds-space-4` | `16px` | 패널 본문 패딩, 카드 그리드 간격 |
| `--ds-space-5` | `20px` | 모달 헤더·푸터 좌우 패딩, 양피지 인스펙터 패딩 |
| `--ds-space-6` | `24px` | 섹션 간 간격, 탭바 항목 간격(L1) |
| `--ds-space-7` | `28px` | 3단 레이아웃 컬럼 간격 |
| `--ds-space-8` | `32px` | 페이지 최상위 좌우 여백, 대섹션 분리 |

#### Radius Scale
D-3 리뉴얼의 시각 언어는 **정교한 직각(`0px`) 크롬**이다. 둥근 모서리의 임의 혼용(예: `.kit-tab-count`의 `999px` vs `.notice-trigger-badge`의 `0px`)을 금지한다.
- `--ds-radius-none`: `0px` — **D-3 기본값** (버튼, 탭, 입력창, 카드, 모달, 사각 배지, 필터 칩)
- `--ds-radius-xs`: `2px` — 미세 완화가 필요한 프로그레스 트랙 등 예외
- `--ds-radius-sm`: `4px` — Original/RPG 호환 보조 컨트롤
- `--ds-radius-md`: `8px` — 툴팁/플로팅 카드(Original)
- `--ds-radius-lg`: `12px` — 대형 패널(Original)
- `--ds-radius-pill`: `999px` — **오직 `ds-badge--dot`(알림 점), 원형 초상화 옵션(`.ds-thumb--circle`), 라디오 점(`.ds-radio` 안쪽 점), 원형 스켈레톤(`.ds-skeleton--circle`)에만 허용** (v2.4 목록 정정)

#### Borders, Elevation & Z-Index
- **테두리**: `1px solid` (`--ds-border-subtle` 구획선, `--ds-border-default` 카드/입력, `--ds-border-strong` 상호작용 컨트롤), `2px solid` (활성 탭 언더라인, 강조 좌측 스트라이프, 포커스 링).
- **그림자**: `--ds-shadow-sm` (`0 2px 8px rgba(0,0,0,.22)`), `--ds-shadow-md` (`0 10px 28px rgba(0,0,0,.38)`), `--ds-shadow-lg` (`0 20px 52px rgba(0,0,0,.55)`).
- **Z-Index 레이어 (`--ds-z-*`)**: 주요 오버레이·팝오버·드롭다운·토스트·툴팁은 임의 숫자 대신 반드시 시맨틱 Z-Index 토큰을 사용한다.
  - `--ds-z-base: 0` · `--ds-z-sticky: 100` · `--ds-z-topbar: 200` · `--ds-z-dropdown: 400` (`.ds-dropdown__menu`, `.ds-menu`, `.rp-command-menu`) · `--ds-z-drawer: 600` · `--ds-z-modal: 800` · `--ds-z-popover: 1000` (`.pn-panel`, `.mp-panel`) · `--ds-z-toast: 1200` (`.ds-toast-stack`, `.dossier-toast-container`) · `--ds-z-tooltip: 1400` (`.npsc-tooltip`, 플로팅 드롭다운).
  - **v2.4 잠금**: 레거시 CSS도 전역 겹침(500 이상)은 숫자를 쓰지 않는다 — 층 들어서기 표제는 `--ds-z-modal`, 장면 팝업 대체 표시는 `--ds-z-popover`. 한 무대 안의 지역 순서(지도 스프라이트·말풍선 등)만 작은 숫자를 쓴다. 상단 레이어(`<dialog>` 모달·`popover`) 위에는 z-index로 올라갈 수 없으므로 툴팁·알림은 묶음 3의 상단 레이어 범위 규칙을 따른다.

### 2-4. 박스 & 보더 계층 규칙 (Container Depth & Padding Contract)
모달 내부에서 상자 안에 또 상자, 그 안에 또 보더가 중첩되는 "박스 지옥(Box-in-Box-in-Box)"과 `padding: 0`으로 글자가 테두리에 들러붙는 현상을 원천 금지한다.

| 깊이 (Depth) | 대상 컨테이너 | 보더 허용 규칙 | 내부 패딩 최소치 |
|---|---|---|---|
| **Depth 0 · Shell** | 모달 창(`.play-window`, `#map-dialog`), 전체 화면 수첩(`.climber-book`) | 외곽 `1px solid --ds-border-strong` + 상단 `2px` 포인트 바 | 본문 `0 24px 24px` (최상단 L2 탭 바는 `margin-inline: -24px` 풀폭) |
| **Depth 1 · Section / TabPanel** | 서브탭 패널(`.yard-pet-subpanel`), 섹션 그룹(`.settings-card`, `.yard-block`) | **4면 외곽 보더 금지** — 상·하 `1px solid --ds-border-subtle` 구분선과 여백(`16px~24px`)으로만 구획 | 좌우 `0`, 상단 `12px~16px` |
| **Depth 2 · Card / Row / Tile** | 개별 카드·목록 행·선택 타일(`.ds-card`, `.ranch-row`, `.yard-upg-row`, `.kit-shop-tile`, `.guild-card`) | **단일 `1px` 보더 + `background: transparent` 고정 (어두운 검정 `--d3-deep` 채우기 금지)**. 선택 시에만 `--ds-accent-soft` + 포인트 보더. 행 우측 주 액션 버튼(들이기·짓기·제작·올리기 등)은 `ds-btn--primary ds-btn--sm` 포인트 컬러로 통일 | 행 최소 `8px 10px`, 카드 최소 `12px 16px` |
| **Depth 2 · Card / Row** | 개별 아이템·의뢰·단계 카드(`.ds-card`, `.kx-pantry-row`, `.affinity-roadmap-row`, `.guild-card`) | **단일 `1px solid --ds-border-default` 보더 허용** (선택 시 `--ds-border-accent`) | 컴팩트 행 최소 **`8px 12px`**, 일반 카드 최소 **`12px 16px`** (**`padding: 0` 보더 박스 절대 금지**) |
| **Depth 3 · Atomic Control** | 카드 내부 아이콘 썸네일, 버튼(`.ds-btn`), 배지(`.ds-badge`), 입력창(`.ds-input`) | 버튼·입력·배지만 자체 `1px` 보더 허용. **장식용 아이콘 래퍼(`.kx-cardico` 등)에 별도 4면 보더·배경 박스 중복 금지** | 컴포넌트 고정 규격 준수 |

- **최대 중첩 한도**: Shell 내부에서 사면 보더(`border: 1px solid`)는 **최대 2단계(Card → 내부 Button/Badge)**까지만 허용한다.
- **리셋 격리 규칙**: 특정 화면의 CSS 리셋(`margin:0; padding:0`)은 반드시 `:where(...)`로 0-명시도 격리해, 임베드된 공통 컴포넌트의 패딩을 짓누르지 않도록 한다.

---

## 3. Iconography 규격 (LAICON 방식 — 3분류 엄격 분리)

LINE의 LAICON 원칙에 따라 모든 그래픽 심볼을 **3개 계층으로 엄격 분리**하고, 서로의 위치와 크기를 침범하지 않는다.

### 분류 ① · System UI Icon (`dsIcon(name, {size})`)
- **원천**: `dist/ui/scene/icons.mjs` 단일 레지스트리 (Tabler Icons 규격, MIT).
- **광학 그리드**: `viewBox="0 0 24 24"`, 외곽 광학 패딩 **`2px`** (실제 그려지는 Live Area `20×20`, 키라인: 원 지름 `18px`, 정사각형 `16×16`, 가로/세로 직사각형 `18×14`).
- **선 굵기 및 끝처리**:
  - 단일 토큰 **`--ds-icon-stroke: 1.75`** (`stroke-linecap="round"`, `stroke-linejoin="round"`).
  - 비례 스케일 기준: `24×24` viewBox 기준 `1.75`를 유지하여 `14px~24px`에서 자연스럽게 광학 비례(약 `1.02px~1.75px` 물리 선폭)되도록 하고, `vector-effect="non-scaling-stroke"`는 작은 `14px` 아이콘에서 선이 뭉개지므로 사용하지 않는다.
- **5단계 고정 크기 스케일**:
  - `xs`: `14px` (배지, 메타 라벨, `xs`/`sm` 버튼, 인라인 보조)
  - `sm`: `16px` (**기본값** — `md` 버튼, 탭, 칩, 리스트 행)
  - `md`: `18px` (상단 바, 입력창 선행 아이콘, `lg` 버튼 보조)
  - `lg`: `20px` (`lg` 버튼 주 아이콘, 패널 헤더 액션)
  - `xl`: `24px` (빈 상태 일러스트 보조, 피처 카드 아이콘)
- **Outline vs Solid 규칙**:
  - **기본은 100% Outline** (`fill="none"`, `stroke="currentColor"`).
  - **Solid 예외 허용 목록 (총 9종만 허용)**: 미디어 조작(`play`, `pause`, `next`, `prev`, `stop`), 활성 토글 상태(`star-filled`, `heart-filled`), 방향/위치 지시(`location-filled`, `caret-down-filled`). 이 목록 외 Solid 아이콘 추가 금지.
  - Solid 아이콘은 `fill="currentColor" stroke="none"`으로 통일해 이중 스트로크 비대화를 방지한다.

### 분류 ② · D-3 Geometric Sigil (`sigil(name)`)
- **원천**: `dist/ui/shared.js`의 `sigil()` (`SIGIL_MARKS` 21종).
- **광학 그리드**: `viewBox="0 0 32 32"`, `stroke-width="1.25"`, `stroke-linecap="round"`, `stroke-linejoin="round"`.
- **외곽 프레임 의미 고정**:
  - 마름모(`d`) = 전투 (`attack`, `guard`, `role`, `arcane`)
  - 원(`o`) = 탐색·이동·휴식 (`clue`, `search`, `move`, `gather`, `rest`)
  - 네모(`q`) = 교류·동행 (`talk`, `ally`, `retreat`)
  - 육각형(`h`) = 등반자 메뉴·시스템 (`stat`, `quest`, `job`, `gear`, `bag`, `mail`, `bell`, `guild`, `home`)
- **사용 가능 위치**: **장면 선택지 카드 · 팝업 헤더(`popupHead`) · D-3 좌측 메뉴 레일** 3곳으로만 한정. 일반 버튼·탭·배지·입력창에 System UI Icon 대신 혼용 금지.
- **크기 고정**: `sm: 20px` (팝업 헤더), `md: 24px` (메뉴 레일), `lg: 32px` (장면 선택지/피처).

### 분류 ③ · Domain Artwork / Sprites (`.ds-thumb`)
- **대상**: 아이템·장비 아이콘(`assets/icon-db`, `assets/equipment`), 인물 초상화(`assets/portraits*`), 반려동물·가축·마당 스프라이트(`assets/animals`, `cats`, `ranch`, `yard`), 브랜드 마크(`brand-mark.js`), 길드 도장/우편 소인 등.
- **등록 예외 (결정 D2 · v2.4)**: 수첩 Ⅳ 거처 일기의 `diary-glyph` 마스크 선화 23종(`residence-art.js` — 자물쇠·책·찻주전자 등)은 거처 일기 전용 **도메인 선화**로 분류 ③에 둔다. 일기 밖 UI에서는 쓰지 않으며, 새 기능 아이콘은 LAICON `dsIcon()`으로 만든다. **닫기는 예외 없이 `dsIcon('x')` + `.ds-btn--icon.ds-btn--sm`**(일기 대화상자 포함).
- **도메인 평문 기호 예외**: 멍냥이·가축 말풍선의 ♥ · ♪(`cats.js`, `ranch.js` 연출), 요리 이름에 붙는 품질 ★(아이템 이름 데이터), 평상 손님 취향 ♥, `reply-controls.js`의 「선언 ✓」「응답 수신 ✓」. 그 밖의 UI 크롬(체크·빈 원·마름모·점·외부 링크·캐럿·정렬/메뉴 화살표·닫기·저울)은 LAICON 아이콘이나 `ds-badge`로만 쓴다.
- **표준 프레임 크기 (`.ds-thumb`, 항상 `aspect-ratio: 1 / 1`)**:
  - `xs`: `24px` (인라인 인물 참조, 재화 옆 소형 썸네일)
  - `sm`: `32px` (목록 행, 반려동물 2× 픽셀 아이콘)
  - `md`: `44px` (장비 슬롯, 상점 타일, 동행자 카드)
  - `lg`: `64px` (프로필 헤더, 인스펙터 상세)
  - `xl`: `96px` (캐릭터 시트 대표 초상화)
- **맞춤 규칙**:
  - 초상화(`.ds-thumb--portrait`): `object-fit: cover; object-position: 50% 18%` (얼굴 상단 보존).
  - 아이템(`.ds-thumb--item`): `object-fit: contain; padding: 3px; image-rendering: pixelated`.
  - 픽셀아트 스프라이트(`.ds-thumb--pixel`): `image-rendering: pixelated;` 단독 선언(Chromium에서 뒤에 `crisp-edges`를 붙이면 `pixelated`를 덮어써 흐릿해지므로 금지) 및 **원본 `16px`의 정수배(`16 / 32 / 48 / 64px`) 강제** (`tests/typeface.mjs` 규칙 연동). v2.4: 틀 테두리를 안쪽 윤곽선(`outline-offset: -1px`)으로 바꿔 내용 폭을 틀 크기 그대로 두고, 그림은 `width: round(down, 100%, 16px)`로 16px 단위로 내림한다(32px 틀에 16px 그림 = 정확히 2배, 44px 틀에 32px 그림 = 1배).

### 금지 규칙 (Hard Governance)
- **인라인 `<svg>` 직접 작성 금지**: 기능 JS/HTML에서 UI 아이콘용 `<svg>`를 하드코딩하지 않는다. 필요한 아이콘은 반드시 `dist/ui/scene/icons.mjs`에 Tabler `24×24` 규격으로 등록한 뒤 `dsIcon(name, {size})`로만 렌더링한다.
- **OS 이모지 UI 삽입 금지**: `🔒`, `📍`, `⚖`, `♥`, `★`, `✓`, `✕` 등을 버튼·배지·상태 라벨에 직접 쓰지 않고 `dsIcon()` 또는 `dsBadge()`로 대체한다 (`✦`는 D-3 섹션 키커 장식용으로만 허용).

---

## 4. 핵심 컴포넌트 계약 (Anatomy · Variants · Sizes · States · Do/Don't)

모든 인터랙티브 컴포넌트는 6가지 표준 상태(`Default`, `Hover`, `Active`, `Focus-visible`, `Selected/Pressed`, `Disabled`)를 명시적으로 지원하며, 키보드 포커스는 `2px solid var(--ds-accent-default); outline-offset: 2px;`를 통일 사용한다.

---

### 4-1. Tabs (`.ds-tabs`) — 역할별 3계층 통일 계약

**핵심 원칙**: 사이트 전역에서 탭은 **정확히 3개 계층만 허용**하며, 같은 계층은 어느 화면(수첩·현장 도구·길드·뒤뜰·설정·도감·허브)에 있더라도 **100% 동일한 높이·표면·활성 인디케이터 색상**을 사용한다.

#### Anatomy (구성 슬롯)
```
[ .ds-tabs (role="tablist") ]
  └─ [ .ds-tab (role="tab", aria-selected, tabindex) ]
       ├─ [ .ds-tab__icon (선택, 16px) ]
       ├─ [ .ds-tab__label (필수, 1줄 유지) ]
       └─ [ .ds-tab__badge (선택, ds-badge--count 또는 ds-badge--dot) ]
```

#### 3계층 Variants & Size Scale
| 계층 클래스 | 용도 | 고정 높이 | 레이아웃 정책 (`data-layout`) | 비활성 색 | 활성 스타일 (전역 통일) |
|---|---|---|---|---|---|
| **`.ds-tabs--primary`** (L1) | 전역·최상위 전체 화면 전환 (**등반자 수첩 4쪽 `.cb-tabs` 전용**, 로마숫자 `Ⅰ–Ⅳ` 허용) | **`48px`** | 좌측 정렬 `flex-start` (비활성 하단 보더 없음) | `--ds-ink-muted` | 텍스트 `--ds-ink-primary` (`700`) + 하단 `2px` **`--ds-accent-default`** 언더라인 |
| **`.ds-tabs--panel`** (L2) | 모든 모달 최상단 및 내부 섹션 전환 (보급·뒤뜰·길드·일지·설정·소식·안내·서브탭) | **`40px`** | **모달 최상단은 `margin-inline: -24px` 풀폭(좌우 여백 0), 로마숫자 금지**. 2~4개 `fixed(1fr)` / 5+ `scrollable` | `--ds-ink-secondary`, **`background: transparent`** | 텍스트 **`--ds-accent-ink`** (`700`) + 하단 `2px` **`--ds-accent-default`** 언더라인 + 은은한 `--ds-accent-soft` |
| **`.ds-tabs--segmented`** (L3) | 좁은 영역의 뷰 모드 전환 (지도/목록, 수리/분해, 서술/대사) | **`32px`** | `fixed` (2~4개, `1fr` 균등 폭, 컨테이너 `2px` 패딩 + `1px` 외곽선) | `--ds-ink-secondary` | 배경 **`--ds-accent-solid`** + 텍스트 **`--ds-ink-on-accent`** (`700`) (높은 대비의 스위치 형태) |

> **탭 카운트 배지 단일 규격**: 모든 탭 옆 숫자는 괄호 `(53)`이나 평문 숫자 대신 반드시 **`<span class="ds-badge ds-badge--count">`** (`18px` 높이, `1px` 테두리, `0 5px` 패딩, `tabular-nums`) 하나로 통일한다.

#### Interactive States & Keyboard Contract
- **States**: `Default` → `Hover` (텍스트 `--ds-ink-primary`, 미세 호버 표면) → `Active` (배경 미세 진해짐) → `Focus-visible` (`outline: 2px solid var(--ds-accent-default); outline-offset: -2px`) → `Selected` (`aria-selected="true"`) → `Disabled` (`opacity: 0.42; cursor: not-allowed`).
- **Keyboard**: `dsTabsKeydown` (및 확장된 `tabsKeydown`)이 `.ds-tabs[role="tablist"]`와 `.scene-tabs[role="tablist"]` 모두 지원.
  - `ArrowRight` / `ArrowLeft`: 활성 가능 탭 순환 이동 (비활성 탭 자동 건너뜀)
  - `Home` / `End`: 첫 번째 / 마지막 탭 이동
  - `aria-controls` / `id` / `tabindex="0|-1"` 로빙 탭인덱스 자동 관리.
- **ARIA 연결 계약 (v2.4 잠금)**: 손으로 쓴 탭도 `role="tab"` 단추마다 `id` + `aria-controls`를 붙이고, 짝 패널은 `role="tabpanel"` + `id` + `aria-labelledby="<고른 탭 id>"`를 갖는다. 고른 탭의 본문 하나만 그리는 화면은 모든 탭이 같은 패널 id를 가리키고, 패널 이름은 고른 탭에서 가져온다. 패널을 새 요소로 감싸면 배치가 깨지는 곳(뒤뜰·안채 `.yard-room`)은 본문 맨 바깥 요소에 속성을 붙인다. 패널 이름을 `aria-label`로 따로 적지 않는다.

#### Do / Don't
- **Do**: 2~4개 패널 탭은 `ds-tabs--panel` + `data-layout="fixed"`로 균등 폭을 쓰고, 5개 이상이면 `data-layout="scrollable"`로 한 줄 스크롤 처리한다.
- **Don't**: 같은 L2 패널 탭인데 한 화면은 박스 테두리, 다른 화면은 밑줄, 다른 화면은 캡슐로 색과 모양을 바꾸지 않는다.
- **Don't**: 목록 필터(다중 선택/조건 좁히기)에 `role="tablist"`를 쓰지 않는다 → 반드시 `ds-chip` 그룹을 사용한다.

---

### 4-2. Buttons & Button Groups (`.ds-btn`, `.ds-btn-group`)

#### Anatomy
```
[ button.ds-btn.ds-btn--{variant}.ds-btn--{size} ]
  ├─ [ .ds-btn__icon (선택, 크기 자동 매칭) ]
  └─ [ .ds-btn__label (텍스트, 1줄 기본 / 긴 문구는 그룹 내 동일 높이 유지) ]
```

#### Variants (5종)
| Variant | 용도 | 배경 | 테두리 | 텍스트 | 화면당 권장 수 |
|---|---|---|---|---|---|
| **`primary`** | 핵심 주 행동 (확인, 구매, 저장, 전송, 휴식 실행) | `--ds-accent-solid` | `--ds-accent-solid` | `--ds-ink-on-accent` | **화면·모달당 1개** |
| **`secondary`** | 보조 행동 (취소, 닫기, 모두 팔기, 비교 액션) | `--ds-bg-elevated` | `--ds-border-strong` | `--ds-ink-primary` | 제한 없음 |
| **`ghost`** | 낮은 강조 툴바·인라인 액션 (상세 보기, 초기화, 보조 링크형) | `transparent` | `transparent` (호버 시 `--ds-border-default`) | `--ds-ink-secondary` | 툴바/보조 |
| **`danger`** | 파괴적·되돌릴 수 없는 행동 (삭제, 거처 해지, 포기, 로그아웃) | `--ds-status-danger-soft` (호버 시 `--ds-status-danger` 채움) | `--ds-status-danger-border` | `--ds-status-danger` (호버 시 반전) | 필요 시 1개 |
| **`icon`** | 정사각형 아이콘 전용 버튼 (닫기 ×, 설정, 음소거, 확대) | `transparent` 또는 `--ds-bg-elevated` | `--ds-border-default` | `--ds-ink-secondary` | 반드시 `aria-label` 필수 |

> **D-3 모따기 규칙**: 주 버튼의 우상단 모따기(`clip-path`)는 단독 대형 히어로 CTA가 아닌 **인접 버튼 그룹(`.ds-btn-group`) 내부에서는 금지**하여 좌우 버튼 외곽선과 시각적 무게가 완벽히 대칭을 이루도록 한다.

#### Fixed Height Scale (4단계 — 텍스트/아이콘 유무 무관 고정)

> v2.4: 고정 높이 프리미티브(버튼·칩·입력·셀렉트·드롭다운 트리거·스테퍼·세그먼트·L1/L2 탭·배지·kbd·페이지 버튼)는 `min-height`를 `height`와 같게 둔다. `min-height: 0`이면 세로 flex 스크롤 부모(예: `#map-dialog .tool-body`)의 직계 자식이 될 때 36px 버튼이 9px까지 찌그러졌다. 가로 줄임·말줄임은 그대로다.
| Size | 고정 높이 (`height`) | 좌우 패딩 (`padding-inline`) | 글꼴 크기 | 매칭 아이콘 크기 | `icon` 정사각 크기 | 최소 폭 (`min-width`) |
|---|---|---|---|---|---|---|
| **`lg`** | **`44px`** | `20px` | `14px` (`700`) | `lg` (`20px`) | `44 × 44px` | `96px` |
| **`md`** (기본) | **`36px`** | `14px` | `13px` (`600`) | `sm` (`16px`) | `36 × 36px` | `76px` |
| **`sm`** | **`30px`** | `10px` | `12px` (`600`) | `xs` (`14px`) | `30 × 30px` | `60px` |
| **`xs`** | **`24px`** | `8px` | `11px` (`600`) | `xs` (`14px`) | `24 × 24px` | `44px` |

#### Adjacent Button Pairing Contract (`.ds-btn-group`)
인접 버튼의 크기·높이·정렬 불일치를 근절하기 위해 아래 4개 규칙을 **예외 없이 강제**한다.

1. **동일 `size` 강제**: 같은 `.ds-btn-group` 안의 모든 버튼은 **반드시 동일한 `size` 클래스**(`md`면 전부 `md`, `sm`이면 전부 `sm`)를 사용한다.
2. **폭 배분 정책은 정확히 3종만 허용**:
   - `data-layout="equal"`: 2개 이상 동일 중요도 또는 확인/취소 쌍 → `display: grid; grid-template-columns: repeat(var(--ds-btn-cols, 2), minmax(0, 1fr)); gap: var(--ds-space-2);`로 **좌우 폭 100% 일치**.
   - `data-layout="primary-wide"`: 보조(1) + 주 행동(2)의 비대칭이 의도된 경우에만 명시적 비율 `grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);` 적용.
   - `data-layout="hug"`: 툴바·인라인 액션 → `display: inline-flex; align-items: center; gap: var(--ds-space-2);` + 그룹 내 모든 버튼에 동일한 `height`, `min-width`, `padding-inline` 강제.
3. **모달·다이얼로그 하단 배치 순서 고정**:
   - **왼쪽: 취소 / 보조 (`secondary`)** · **오른쪽: 확인 / 실행 (`primary` 또는 `danger`)**.
   - 3개 이상일 경우 파괴적 보조 액션은 좌측 끝(`margin-inline-end: auto`)으로 분리하고, 우측에 `[취소][확인]` 쌍을 고정한다.
4. **대비 강제**: `primary` 버튼 텍스트는 `#fff` 하드코딩 금지, 반드시 `var(--ds-ink-on-accent)` 사용.

#### Do / Don't
- **Do**: 확인/취소 모달 푸터에 `dsButtonGroup({layout:'equal', size:'md', buttons:[{label:'취소', variant:'secondary'}, {label:'거처에서 쉬기', variant:'primary'}]})`를 사용해 좌우 높이와 폭을 일치시킨다.
- **Don't**: 같은 행에 `sm(30px)` 버튼과 `md(36px)` 버튼을 나란히 두거나, `취소`(54px)와 `긴 확인 문구`(180px)를 `flex-end`로 방치하지 않는다.
- **Don't**: 길드 경로 마감처럼 주 버튼을 왼쪽, 포기 버튼을 오른쪽에 뒤집어 놓지 않는다.

---

### 4-3. 정보 표현 컴포넌트 경계 & 1:1 게임 도메인 매트릭스

GDS 원칙에 따라 **상호작용 여부와 정보 구조**로 4개 프리미티브의 경계를 칼같이 분리한다.

| 프리미티브 | 클릭 가능? | ARIA / 태그 | 역할 | 크기 / 형태 규격 |
|---|---|---|---|---|
| **`.ds-badge`** | ❌ **불가** | `<span>` | 상태, 등급(레어리티), 미확인 카운트, 알림 닷 | `dot`(6px 원형), `count`(높이 18px, `tabular-nums`, 직각), `status`(높이 20px, 4색 시맨틱), `rarity`(높이 20px, 5단계 고정색) |
| **`.ds-chip`** | ✅ **가능** | `<button aria-pressed>` | 목록 필터, 카테고리 선택, 조건 토글 | 높이 `md: 30px` / `sm: 26px`, `1px` 테두리, 비선택(`transparent` + `--ds-ink-secondary` · 경계 `--ds-border-control`) vs 선택(`--ds-accent-soft` + `--ds-border-accent` + `--ds-accent-ink` + 하단 2px 강조) |
| **`.ds-kv` / `.ds-metric`** | ❌ **불가** | `<dl>` / `<div>` | 구조화된 키-값 쌍(능력치, 비용, 소요 시간), 프로그레스 바(HP/MP/호감도) | 라벨(`--ds-ink-muted`, 11~12px) + 값(`--ds-ink-primary`, 13~14px `tabular-nums`). **불필요한 캡슐/테두리 남발 금지** |
| **`.ds-thumb`** | 컨테이너에 위임 | `<span>` + `<img>` | 시각 식별이 핵심인 도메인 개체 (초상화, 아이템, 반려동물) | 정사각 5단계 (`xs:24 / sm:32 / md:44 / lg:64 / xl:96px`) |

#### 게임 도메인 정보 1:1 고정 매핑표 (캡슐/이미지/텍스트 혼재 종식)

| 게임 도메인 정보 | 공식 표준 컴포넌트 | 구체적 렌더링 규칙 | 금지 표현 (Don't) |
|---|---|---|---|
| **1. 보유 재화 (금·은·동)** | **`.ds-currency`** (`renderMoney` / `formatCompactMoney` 전역 통일) | **색상 구분 없는 중립 페이퍼로지 텍스트 + `tabular-nums` 수치 전용** (`금 0 · 은 18 · 동 50` / `은 2 · 동 50` / `동 4`). 단위 라벨은 `--ds-ink-muted`(보조색), 숫자는 `--ds-font-ui`(`600`, `tabular-nums`) + `--ds-ink-primary`(기본 잉크)로 통일(보석 `0`은 숨김). 할인 시 원가 `<del>` + `ds-badge--status[data-tone="success"]` | ❌ **코인 `<img>` 스프라이트 혼용 금지**, ❌ 단위별 금/은/동 색상 구분 금지, ❌ 모달 내 세리프 숫자 혼용 금지, ❌ `120닢`/`동화 4닢` 원시 문자열, ❌ 캡슐/배지로 감싸기 |
| **2. HP / MP / 스태미나** | **`.ds-metric`** (프로그레스 바 + 수치) | 1줄 헤더(라벨 + `현재/최대` `tabular-nums`) + 고정 높이 `6px` 트랙(`--ds-vital-{hp,mp,stamina}`). 위험 임계치(`≤25%`)는 `--ds-status-danger` 전환 | ❌ 바 없이 캡슐 숫자만 나열, ❌ 임의 색상 하드코딩 |
| **3. 기본 능력치 (근력·민첩·지능·체력·지혜·행운)** | **`.ds-kv`** 그리드 (`2열` 또는 `3열`) | 라벨(`--ds-ink-muted`, 12px 한글 고정) + 수치(`--ds-ink-primary`, 15px `600` `tabular-nums`). 투자 가능 시 우측 `ds-btn--icon ds-btn--xs` `+` 결합 | ❌ 각 스탯을 알약/칩으로 감싸기, ❌ D-3에서 `STR/DEX` 영문 약어 노출 |
| **4. 아이템·스킬 등급 (레어리티)** | **`.ds-badge--rarity`** | `data-rarity="common|uncommon|rare|epic|legendary"` 5단계 고정 시맨틱 토큰. 강화 수치(`+3`)는 인접 `.ds-badge--count` 또는 `tabular-nums` 접미 | ❌ `★★` 유니코드 별표 텍스트, ❌ 임의 색 캡슐 |
| **5. 상태이상 / 버프 / 진행 상태** | **`.ds-badge--status`** | `data-tone="info|success|warning|danger|neutral"` 5톤 고정. 예: 완료(`success`), 진행중(`info`), 주의/피로(`warning`), 위험/잠김(`danger`) | ❌ 클릭 불가 상태에 `.chip` 사용, ❌ `✓ 완료`·`● 가능`·`♥ 기분 최고` 평문 이모지 |
| **6. 현재 위치 · 층수** | **`.ds-kv--inline`** (메타 바) / 대형 포스터(메인 좌측 한정) | 메타 바·팝업 헤더: `dsIcon('map-pin', {size:'xs'})` + `구역 · 장소명` (또는 `N층 · 구역명`) 구조화 텍스트. 메인 좌측만 대형 포스터 허용 | ❌ 캡슐(`.dest-current-pill`) 남발 |
| **7. 시간 · 요일 · 날씨** | **`.ds-kv--inline`** | `dsIcon(weatherIcon, {size:'xs'})` + `N일차 (요) · 시간대 · 날씨` 단일 인라인 메타 (`tabular-nums`). 팝업 헤더·포스터 메타 동일 포맷 | ❌ 반투명 캡슐(`stroll-vista-pill`)과 평문 혼용 |
| **8. 목록 필터 · 카테고리 (상점/가방/일지/길드/편지)** | **`.ds-chip-group` > `.ds-chip`** | `<button type="button" class="ds-chip" aria-pressed="true|false">` + 선택적 항목 수(`tabular-nums`). 1행 가로 나열 또는 `flex-wrap` | ❌ 필터에 `role="tablist"` 사용, ❌ D-3에서 밑줄 탭으로 변형 |
| **9. NPC · 동행자 · 고양이 · 아이템 슬롯** | **`.ds-thumb`** + 이름 텍스트 (`.ds-entity`) | `.ds-thumb` (`sm:32` 목록 / `md:44` 카드 / `lg:64` 상세) + 이름(`--ds-ink-primary`) + 보조 메타(호감도 단계 `ds-badge--status` 또는 1줄 설명). 고양이는 `16px` 정수배 `.ds-thumb--pixel` | ❌ 초상화 원형/직각 무작위 혼용, ❌ 픽셀아트 비정수(`24px`/`28px`) 축소 |
| **10. 미확인 알림 수 / 새 항목 표식** | **`.ds-badge--count`** 또는 **`.ds-badge--dot`** | 탭 내부 건수 노출 시 `.ds-badge--count` (`18px` 직각, `99+` 상한, `tabular-nums`). 새 안내·새 항목 유무만 알릴 때(장면 우상단 `안내` 버튼, 탭 알림 등)는 **숫자 없이 포인트 컬러 `.ds-badge--dot` (`6px` 원형)**만 표시 (`aria-label`로 건수 전달) | ❌ `안내` 버튼 옆에 숫자 사각 배지 부착 금지, ❌ 어떤 탭은 `999px` 알약, 어떤 탭은 무배경 숫자로 혼재 |

---

### 4-4. 기타 필수 공통 컴포넌트 계약

#### 1. Form Fields & Selection Controls (`.ds-field`, `.ds-input`, `.ds-select`, `.ds-textarea`, `.ds-checkbox`, `.ds-radio`, `.ds-switch`, `.ds-dropdown`)
- **Anatomy (`.ds-field`)**: `.ds-field` 래퍼 > `.ds-field__label` (`12px`, `600`, 필수 표식 `*`) + 컨트롤(`.ds-input` / `.ds-select` / `.ds-textarea` / `.ds-dropdown`) + `.ds-field__hint` 또는 `.ds-field__error` (`11px`).
- **높이**: 버튼과 1:1 정렬되도록 `sm: 30px`, `md: 36px`(기본), `lg: 44px` 고정 (`textarea`는 `min-height: 88px`).
- **States**: `Default` (`--ds-border-control` — v2.4, 비텍스트 3:1), `Hover` (`--ds-border-strong`), `Focus-visible` (`--ds-border-accent` + `outline: 2px solid var(--ds-accent-default)`), `Error` (`aria-invalid="true"`, `--ds-status-danger`), `Disabled` (`opacity: 0.48`).
- **Custom Select (`.ds-select` / `dsSelect()`)**: `appearance: none` + 시맨틱 토큰(`--ds-ink-secondary`) 기반 순수 CSS 기하 쉐브론(또는 `.ds-select-wrap` + LAICON `chevron-down`). 다크/양피지 양쪽 `<option>` 배경·글자색 자동 전환.
- **Custom Accessible Dropdown (`.ds-dropdown` / `dsDropdown()` / `custom-select.js` 전역 자동 전환)**: (v2.4) 원본 `<select>`에 `aria-label`이 없고 `<label for>`만 있으면 트리거는 `aria-labelledby="라벨 값"`으로 필드 이름을 함께 읽힌다. 열린 목록에서 Tab을 누르면 포커스를 트리거로 돌려준 뒤 다음 칸으로 이동한다. 양피지 판정은 `tokens.css`가 선언하는 `color-scheme: light` 하나로 한다(별도 선택자 목록 없음). 사이트 내 모든 `<select>`는 [custom-select.js](file:///D:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/ds/custom-select.js)에 의해 자동으로 커스텀 `.ds-dropdown` 트리거 + Top-Layer(`popover="manual"`) 리스트박스 메뉴로 렌더링된다(네이티브 OS 팝업 메뉴 사용 안 함). 원본 `<select>`는 숨김 상태로 2-way 동기화되어 폼 제출·`change` 위임과 100% 호환되며, 키보드 `ArrowDown/Up`, `Home/End`, `Escape`, 글자 타이핑 점프 및 양피지 표면 자동 상속을 지원한다.
- **Custom Checkbox (`.ds-checkbox` / `dsCheckbox()` / `.ds-checkbox-native`)**: `md: 18px` / `sm: 16px` 직각(`0px`) 상자, `Default / Hover / Checked / Indeterminate / Focus-visible / Disabled` 6상태 지원. 체크 시 `--ds-accent-solid` 채움 + `--ds-ink-on-accent` 체크 마크.
- **Custom Radio & Radio Group (`.ds-radio`, `.ds-radio-group`, `dsRadio()`, `dsRadioGroup()`, `.ds-radio-native`)**: `md: 18px` / `sm: 16px` 원형 링 + 중앙 도트. 그룹 레이아웃 3종(`stack` 기본 / `inline` 가로 / `cards` 선택 타일).
- **Custom Toggle Switch (`.ds-switch` / `dsSwitch()`)**: `role="switch"`, `md: 36×20px` / `sm: 30×16px` 트랙 + 직각 노브. `OFF(--ds-bg-deep + --ds-border-strong)` vs `ON(--ds-accent-solid + --ds-ink-on-accent)`.

#### 1-B. Toolbar Uniform-Height & Segmented Controls (`.ds-toolbar`, `.ds-control-group`, `.ds-segmented`)
- **같은 툴바 행의 모든 컨트롤은 반드시 동일 높이 사용**:
  - `sm` 툴바(`30px`): `.ds-input--sm` (`30px`) + `.ds-chip` (기본 `30px`) + `.ds-select--sm` (`30px`) + `.ds-btn--sm` (`30px`) + `.ds-segmented--sm` (`30px`).
  - `md` 툴바(`36px`): `.ds-input` (`36px`) + `.ds-select` (`36px`) + `.ds-btn--md` (`36px`).
- **연결 컨트롤 그룹 (`.ds-control-group`)**: `[정렬 셀렉트][오름/내림 버튼]`처럼 맞물린 쌍은 `margin-inline-start: -1px`로 경계선을 `1px` 단일 선으로 정리하고 호버/포커스 요소를 `z-index: 1`로 올린다.
- **비탭 세그먼트 토글 (`.ds-segmented`)**: `목록 | 격자`, `물건 구매 | 내 물건 되팔기`처럼 `role="group"` + `aria-pressed` 토글에 사용 (`sm: 30px` / `md: 32px`).
- **슬라이딩 인디케이터 (`.ds-segmented`, `.ds-tabs--segmented` 공통 — `custom-select.js`)**: 선택 칸 뒤의 썸(`::before`)이 `--ds-seg-x/y/w/h`로 움직인다(`--ds-motion-base`, 동작 줄이기 시 즉시). 준비되면 `data-ds-seg-ready="true"`, 움직일 때만 `data-ds-seg-anim="true"`.
- **L1/L2 슬라이딩 밑줄 (옵트인 · v2.4)**: `dsTabs({slide: true})` → `data-ds-tabs-slide`. 같은 엔진이 선택 탭의 `--ds-seg-x/w`를 재고, 목록의 `::after` 밑줄 하나가 미끄러진다(선택 탭 자체 밑줄은 투명). 가로 스크롤 목록은 `scrollLeft`를 더한다. 동작 줄이기에서는 전환 없음. 세그먼트(L3)에는 붙지 않는다.
  - 제자리 토글은 속성 변화를, `innerHTML` 재렌더는 직전 기하(600ms 안)를 이어받아 미끄러진다. **직전 요소가 아직 화면에 있으면 다른 컨트롤로 보고 이어받지 않는다.** 지문은 `data-ds-seg-key` › `id` › `aria-label` + 각 버튼의 `data-act:data-id`. 같은 화면에 비슷한 컨트롤이 둘 이상이면 `data-ds-seg-key`를 준다.
  - 위치는 CSS 좌표로 잰다: 화면 사각형을 `offsetWidth` 배율로 되돌려 조상의 `transform: scale()`·`zoom`·열림 애니메이션 중에도 어긋나지 않는다(가로 스크롤 목록은 `scrollLeft` 보정).
  - `display:none` → 표시, 글꼴 로딩, 크기 변화는 ResizeObserver·`document.fonts.ready`가 다시 맞춘다.
- **패널 탭 배경 & 카운트 배지 통일 규칙**:
  - 비선택 L2 패널 탭(`.ds-tabs--panel`)은 **어두운 별도 배경색을 깔지 않고 `transparent`를 유지**해 본문 표면과 자연스럽게 이어지도록 한다(활성 탭만 포인트 언더라인 + 은은한 `--ds-accent-soft`).
  - 모든 탭 안의 숫자/건수 배지는 예외 없이 **`.ds-badge--count` (`18px` 높이, `1px` 테두리, `0 5px` 패딩, `tabular-nums`)** 단일 규격으로 통일한다(비활성 중립 = `--ds-bg-elevated` + `--ds-border-default`, 활성/할 일 강조 = `--ds-accent-soft` + `--ds-border-accent` + `--ds-accent-ink`).
- **양피지 표면 자동 리바인딩 & 메인 우상단 크롬 통일**:
  - `tokens.css`는 `[data-surface="parchment"]`와 D-3 모든 양피지 패널(`.cb-sheet`, `.cb-paper`, `.cb-patron-body`, `.kit-bag-dock`, `.sb-bag-dock`, `.yard-hero`, `.yard-bench`, `.yard-pet-hero`, `.guild-parch`, `.guild-strip`, `.news-card[open]`, `.stroll-cue[open]` 등)의 시맨틱 토큰을 자동으로 먹색 잉크(`#241C17`)로 전환한다. 공용 양피지 집중 카드는 `.ds-card--parchment`와 `data-surface="parchment"`를 조합한다. 단, 양피지 카드 안의 어두운 사진 히어로 배너(`.news-hero-pill`)는 다크 스크림 전용 밝은 글자색(`--d3-em-hi`)을 사용한다.
  - 메인 우상단 크롬 컨트롤(뮤직플레이어 `.mp-box`, 설정/소리 아이콘 버튼, 지도 `구역 바로가기` 드롭다운, 지도 도구 아이콘 버튼)은 모두 동일 높이(`32px`), 동일 표면(`rgba(var(--d3-g0-rgb), .78)`), 동일 `1px solid var(--d3-ln)` 테두리, 동일 `var(--d3-t1)` 텍스트/아이콘 색, 동일 비례 `1.75` LAICON 선 굵기(`vector-effect: none`)를 사용한다.

#### 2. Modal / Dialog / Drawer (`.ds-modal`)
- **Anatomy (3-슬롯 고정)**:
  1. `.ds-modal__header`: 좌측 선택적 `sigil()` (`20px`) + `.ds-modal__kicker` (`11px`, `--ds-ink-muted`) + `.ds-modal__title` (`18px`, `--ds-font-display`) / 우측 닫기 버튼(`.ds-btn--icon.ds-btn--sm` `dsIcon('x')`, `30×30px` 또는 `md: 36×36px`).
  2. `.ds-modal__body`: 독립 스크롤 영역 (`padding: var(--ds-space-4) var(--ds-space-5)`).
  3. `.ds-modal__footer`: 모달 본체와 **동일한 배경색(`background: transparent`)** + 상단 `1px solid var(--ds-border-subtle)` 구분선 + `.ds-btn-group` (좌: 취소/보조, 우: 확인/실행). 하단 버튼 영역만 별도 어두운 배경색을 칠하지 않는다.
- **너비 규격**: `sm: 400px` (확인 다이얼로그), `md: 560px` (휴식·재생성·설정 폼), `lg: 840px` (수첩·도감·길드).
- **닫힌 상태 (v2.4)**: `dialog.ds-modal:not([open]) { display: none; }` — `.ds-modal`의 `display: flex`가 UA 규칙을 이겨 닫힌 대화상자가 보이던 문제를 막는다.

#### 3. Card & List Row (`.ds-card`, `.ds-list-row`)
- **`.ds-card`**: 표면 `transparent`(Depth 2 투명 원칙 · 바깥 표면을 그대로 비침, 양피지 확장 시 `data-surface="parchment"`), 테두리 `1px solid var(--ds-border-subtle)`, 패딩 `var(--ds-space-4)`. 선택/강조 상태는 `border-color: var(--ds-border-accent)` 또는 좌측 `3px solid var(--ds-accent-default)`.
- **`.ds-list-row`**: `[ .ds-thumb / .ds-icon ]` + `[ .ds-list-row__body (제목 + 보조 메타) ]` + `[ .ds-list-row__trail (수치·배지·액션 버튼) ]`. 최소 높이 `48px`, `gap: var(--ds-space-3)`, 하단 `1px solid var(--ds-border-subtle)` 구분선.
  - (v2.5) **행 단추** `.ds-list-row--interactive`: `<li class="ds-list-item">` 안의 `<button aria-pressed>`로 행 전체를 누른다(키보드 · 포커스 링 · 선택 배경 `--ds-accent-soft`). **칸 나뉜 목록** `.ds-list--boxed` + `.ds-list-row--boxed`(행마다 테두리, 행 사이 `--ds-space-1-5`, 선택 시 강조 테두리). 그림 칸 `__media`(`--ds-list-row-media` 44px), 제목 줄 `__head`(제목 + 태그, 제목은 한 줄 말줄임), 메타는 한 줄 말줄임.

#### 4. Tooltip & Popover
- **Tooltip**: 기존 `dist/ui/tooltip.css` + `tooltip.js`의 Warm Ink Note(`--d3-gp`, 직각 `0px`, Paperlogy) 규격을 공식 표준으로 채택한다. 단축키·보조 설명 전용이며 내부에 클릭 가능한 버튼을 두지 않는다.
- **Popover**: 클릭으로 열리는 보조 패널(`.ds-popover`)은 `--ds-shadow-lg`, `1px solid var(--ds-border-strong)`, 상단 `2px solid var(--ds-accent-default)` 바를 공통 적용한다.

#### 5. Empty State & Skeleton (`.ds-empty`, `.ds-skeleton`)
- **`.ds-empty`** (`dsEmpty()`): 중앙 정렬, 상단 `dsIcon(..., {size:'xl'})` (`--ds-ink-muted`) + 1줄 제목(`14px`, `--ds-ink-secondary`) + 1~2줄 안내(`12px`, `--ds-ink-muted`) + 선택적 단일 CTA(`.ds-btn--secondary.ds-btn--sm`).
- **`.ds-empty--compact` / `.ds-empty--inline`**: 좁은 패널·목록·탭 내부의 1~2줄 빈 안내 박스(`ds-empty--compact`, 패딩 `16px 12px`, 점선 테두리) 및 인라인 안내 문구(`ds-empty--inline`, 테두리 없음) 규격. 뒤뜰(`.yard-empty`, `.lab-empty`, `.gate-empty-card`, `.cat-empty`), 보급(`.kit-empty`), 수첩(`.sb-empty-box`), 길드(`.guild-empty`), 소식·일정·안내(`.wsched-empty`, `.news-empty-line`, `.stroll-empty`, `.nc-empty`) 등 모든 빈 상태가 이 단일 프리미티브를 공유한다.
- **`.ds-skeleton`**: 기존 `dist/ui/skeleton.css`의 쉬머 애니메이션 + `prefers-reduced-motion: reduce` 대응을 `.ds-skeleton` 유틸리티(`--line`, `--rect`, `--circle`)로 확장.

#### 5-B. Standalone Progress Bar (`.ds-progress` / `dsProgress()`)
- 라벨·수치가 바깥에 있거나 컴팩트 카드 안에 들어가는 단독 진행도 막대 표준 규격(`height: 6px`, `--sm: 5px`, `1px solid --ds-border-subtle`, `--ds-bg-deep` 트랙, 양피지 표면 자동 대비 전환).
- `data-tone="accent|success|warning|danger|info|hp|mp|stamina"` 및 완료 상태 `data-done="true"`(`--ds-status-success`)를 지원한다.
- 텃밭·목장(`.yard-progress`), 멍냥이 방(`.yard-pet-progress`), 주방·연구실·의상실(`.kx-bar`), 길드 공적 등급(`.guild-rank-track`) 모두 `.ds-progress` 단일 규격을 공유한다.

#### 6. Pagination (`.ds-pagination`) — 최대 5숫자 · 생략(`⋯`) 규격
상점·가방 등 다중 페이지 목록 하단에서 **`dsPagination()`** / `itemPage()`로 렌더링하는 공식 페이지네이션 규격이다.
- **Anatomy (4-슬롯 고정)**:
  1. `.ds-page-nav--prev`: `dsIcon('chevron-left', {size:'xs'})` + `이전` 텍스트 (첫 쪽에서 `disabled`)
  2. `.ds-page-list`: **최대 5개**의 `.ds-page-num` 숫자 버튼 + 생략 시 `.ds-page-ellipsis` (`⋯`, `aria-hidden="true"`)
  3. `.ds-page-nav--next`: `다음` 텍스트 + `dsIcon('chevron-right', {size:'xs'})` (마지막 쪽에서 `disabled`)
  4. `.sr-only[aria-live="polite"]`: 스크린리더용 현재 범위/쪽 안내 (`41–60 / 60 (2 / 2쪽)`)
- **5-숫자 윈도우 규칙 (`DS_PAGINATION_MAX_NUMBERS = 5`)**:
  - `total ≤ 1`: 페이지네이션 미표시
  - `2 ≤ total ≤ 5`: 전체 숫자 표시, 생략 없음 (`1 2 3 4 5`)
  - `total > 5` 앞쪽 (`cur ≤ 3`): `1 2 3 4 ⋯ N` *(숫자 5개)*
  - `total > 5` 중간 (`4 ≤ cur ≤ N-3`): `1 ⋯ cur-1 cur cur+1 ⋯ N` *(숫자 5개)*
  - `total > 5` 뒤쪽 (`cur ≥ N-2`): `1 ⋯ N-3 N-2 N-1 N` *(숫자 5개)*
- **스타일 & 상태 규격 (D-3 시맨틱 토큰)**:
  - 높이 `30px` (`--ds-btn-h-sm`), 정사각 숫자 버튼(`min-width: 30px`), 직각 모서리(`--ds-control-radius`), `Paperlogy` + `tabular-nums`.
  - **활성 쪽 (`.is-current`, `aria-current="page"`)**: `--ds-accent-solid` 채움 + `--ds-ink-on-accent` 볼드(7종/커스텀 포인트 컬러 자동 추종).
  - **비활성 숫자 · 이전/다음**: 테두리 없는 투명 플랫 버튼(`--ds-ink-secondary`), 호버 시 `--ds-accent-soft` + `--ds-border-default`, `disabled` 시 `opacity: 0.42`.
  - **좁은 칸 (v2.4: 컨테이너 쿼리 `ds-pagination`, 자기 폭 `≤380px`)**: 숫자·이전/다음 모두 `28px` · `2px` 간격으로 축소해 `1 ⋯ 49 50 51 ⋯ 99` 최장 패턴도 한 줄 유지. 뷰포트가 넓어도 데스크톱 인스펙터처럼 좁은 칸이면 줄어든다.
- **Do / Don't**:
  - **Do**: `‹ 이전  [1] 2 3 4 ⋯ 99  다음 ›`처럼 최대 5숫자 + `⋯` + 직접 쪽 이동 제공, D-3 다크/양피지 시맨틱 토큰 사용.
  - **Don't**: 6~10개 숫자를 길게 나열하거나 `이전 [41–60 / 60] 다음` 텍스트만 두어 중간 쪽 직접 점프를 막는 행위 금지. 외부 흰 배경·둥근 캡슐 스타일 복제 금지.

#### 7. Quantity Stepper & Purchase Action (`.ds-stepper`, `.ds-qty-action`)
상점 등에서 여러 개를 한 번에 살 때 `"5개 구매"` / `"1개 구매"`로 고정 묶음 버튼을 쪼개지 않고, **`dsStepper()`**와 주 구매 버튼을 결합한 **`dsQtyAction()`** 단일 패턴을 사용한다.
- **Anatomy**:
  ```
  [ .ds-qty-action (data-ds-qty-action) ]
    ├─ [ .ds-stepper (data-ds-stepper, role="group") ]
    │    ├─ [ button.ds-stepper__btn.ds-stepper__dec (dsIcon('minus')) ]
    │    ├─ [ input.ds-stepper__input.ds-num (type="text", inputmode="numeric", role="spinbutton") ]
    │    └─ [ button.ds-stepper__btn.ds-stepper__inc (dsIcon('plus')) ]
    └─ [ button.ds-btn.ds-btn--primary (동일 size 강제) ]
  ```
- **Size Scale (버튼과 1:1 높이 일치)**:
  - `sm`: 높이 `30px` (`--ds-btn-h-sm`), 폭 `102px`, 내부 정사각 증감 버튼 `24×24px`
  - `md` (기본): 높이 `36px` (`--ds-btn-h-md`), 폭 `114px`, 내부 정사각 증감 버튼 `30×30px`
  - `lg`: 높이 `44px` (`--ds-btn-h-lg`), 폭 `136px`, 내부 정사각 증감 버튼 `36×36px`
- **Interaction & Keyboard Contract (`dsBindSteppers(document)` / `dsSyncStepper()`)**:
  - 좌/우 `−` / `+` 클릭 시 `step`만큼 증감하고 `[min, max]` 범위로 클램핑하며 `ds:stepper-change` 커스텀 이벤트를 발행한다.
  - 중앙 숫자 `<input>` 클릭/포커스 시 텍스트를 자동 전체 선택해 즉시 숫자 입력이 가능하며, 숫자 외 문자는 자동 제거되고 `max` 초과 시 즉시 상한으로 보정된다. `blur` / `Enter` 확정 시 빈 값은 `min`으로 복원된다.
  - 키보드 `ArrowUp` / `ArrowDown` 증감, `Enter` 확정 지원.
  - `value <= min`이면 `−` 버튼, `value >= max`이면 `+` 버튼이 자동으로 `disabled`(은은한 음영 채움 + 흐린 아이콘) 처리된다.
- **읽기 전용 수치 스테퍼 (`.ds-stepper--auto` + `.ds-stepper__readout`)**: 주방 인분 선택(`1인분`)·연구실 제작 수량(`2개`)처럼 버튼 클릭으로 단위가 붙은 수량을 증감하는 경우에도 별도 클래스(`.kx-qty`)를 선언하지 않고 `.ds-stepper.ds-stepper--sm.ds-stepper--auto` + `.ds-stepper__btn` + `.ds-stepper__readout` 단일 구조를 사용한다. 동작/모드 전환 버튼 묶음(예: 의상실 `대기 | 걷기 | 동작`)은 스테퍼가 아니라 `.ds-segmented.ds-segmented--sm`을 사용한다.
- **도메인 버튼·배지·칩·폼 통일 원칙**:
  - 모든 도메인 버튼(`.cat-btn`, `.guild-btn`, `.news-btn`, `.stroll-walk-btn`, `.kit-action`, `.sb-job-button`)은 반드시 `.ds-btn` + variant(`primary|secondary|ghost|danger|icon`) + size(`xs|sm|md|lg`)를 함께 부여한다.
  - 모든 텍스트/검색/숫자 입력창과 `<textarea>`는 예외 없이 `.ds-input` / `.ds-textarea`를 사용한다(지도 검색, 안내 검색, 은행 금액, 캐릭터 생성·수정, 사전 인연, 장면 밖 대화, 문단 수정, 교환일기 답장, 목장·동물 이름 변경 포함).
  - 모든 클릭 불가 상태 배지(`.yard-chip`, `.wd-tag`, `.yard-kind`, `.guild-kind`, `.yard-pet-badge`, `.nc-badge`)는 `dsStatusChip()` / `dsBadge()`(`.ds-badge.ds-badge--status`)를 사용한다.
  - 클릭 가능한 토글·필터 칩(`.news-chip`, `.yard-pet-cozy-pill`, `.cand-chip` 등)은 `.ds-chip`을 사용한다.

#### 8. Disclosure · Alert · Toast · Range · Menu · Kbd · Table · Section Head & Scrollbar
사이트 전역에서 반복 사용되는 8종 보조 프리미티브를 Tier 2A 공통 규격으로 선언한다.
- **Disclosure / Accordion (`.ds-disclosure` / `dsDisclosure()` / `renderDisclosure()`)**: `<details class="ds-disclosure">` + `<summary class="ds-disclosure__summary">` + `.ds-disclosure__body` (`--bordered` 옵션). `shared.js`의 `renderDisclosure()`가 `.ds-disclosure`를 자동 부여하며, 설정·등반자 수첩·뒤뜰 일지·평상·안내 패널이 동일 계약을 공유한다.
- **Inline Alert / Callout Banner (`.ds-alert` / `dsAlert()`)**: 좌측 `3px` 시맨틱 강조선 + `1px` 테두리 + 선택적 `.ds-alert--tinted` 채움 + `data-tone="info|success|warning|danger|accent|neutral"`. 뒤뜰·안채 차단 안내(`.yard-notice`), 보급 광맥·시설 배너(`.kit-ore-banner`, `.kit-facility-banner`), 오류·경고 배너가 공유한다.
- **Toast Notification (`.ds-toast-stack`, `.ds-toast` / `dsToast()`)**: `z-index: var(--ds-z-toast)`, 좌측 `3px` 톤 강조선 + `--ds-bg-surface` + `--ds-shadow-md` + `.ds-toast__progress`. `.dossier-toast-container` / `.dossier-toast`와 라이브 가이드 토스트가 동일 규격을 따른다.
  - **상단 레이어 범위 (v2.4)**: 모달 `<dialog>`가 열려 있으면 그 안에 스택을 만들고, 상단 레이어 팝오버(`popover="manual"` — 안내 모아보기·소식 허브 등)가 열려 있으면 페이지 스택을 `popover="manual"`로 올려 그 위에 띄운다. 툴팁도 같은 규칙으로 트리거가 놓인 모달 또는 열린 팝오버 안에 붙는다. z-index만 올려서는 상단 레이어를 넘을 수 없다.
- **Range Slider (`.ds-range`, `.ds-range--sm` / `dsRange()`)**: 직각 `0px` 트랙(`4px`, `--sm: 2px`) + `--ds-accent-solid` 사각 노브(`14px`, `--sm: 10px`). 설정 효과음 볼륨(`.sfx-volume-slider`), 배경 음악 음량(`.mp-vol`), 라이브 가이드 슬라이더가 공유한다.
- **Context / Action Menu (`.ds-menu`, `.ds-menu__item` / `dsMenu()`)**: `role="menu"` / `role="menuitem"`, `z-index: var(--ds-z-dropdown)`, 상단 `2px` 포인트 바 + `.ds-menu__item--danger` 파괴적 항목 + `.ds-menu__sep` 구분선. 멍냥이 방 관리 메뉴(`.yard-pet-menu`) 등이 공유한다.
  - **키보드·닫기 계약 (v2.4)**: 트리거는 `aria-haspopup="menu"` + `aria-expanded` + `aria-controls="<메뉴 id>"`, 항목은 `tabindex="-1"`(`dsMenu({id})`가 함께 붙인다). `dsBindMenus(document)`(커스텀 셀렉트 초기화가 한 번 묶는다)가 열린 메뉴의 첫 항목에 포커스하고, `↑/↓` 순환 · `Home/End` · 첫 글자 점프 · `Esc` 닫고 트리거 복귀(창 닫기 단축키보다 먼저) · `Tab` 닫기 · 메뉴 밖 클릭 닫기를 맡는다. 트리거에서 `↓`를 누르면 열고 첫 항목으로 간다. 앱이 메뉴를 상태로 다시 그리는 구조는 그대로 두고, 닫기는 열린 트리거를 한 번 더 누르는 방식이다. 장면 명령 목록은 바깥 `#rp-command-menu`(숨김 토글) 안의 `<ul role="menu">`에 `<li role="none">`로 항목을 담는다.
- **Keyboard Shortcut Keycap (`.ds-kbd` / `dsKbd()`)**: 높이 `22px`, 하단 `2px` 입체 테두리, 직각 `0px`, `tabular-nums`. 단축키 설정표([shortcuts.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/shortcuts.js))와 장면 선택지 키 표기([views.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/views.js))가 공유한다.
- **Data Table (`.ds-table-wrap`, `.ds-table` / `dsTable()`)**: 가로 스크롤 래퍼 + 수평 구획선 + 우측 정렬 숫자 열(`.is-num` `tabular-nums`). 은행 거래 내역([bank.js](file:///d:/NPSC-Tower-Game/NPSC-New-Tower-Game/dist/ui/bank.js))과 문서 표가 공유한다.
- **Section Header (`.ds-section-head` / `dsSectionHead()`) & Thin Scrollbar (`.ds-scroll`)**: `✦` 포인트 키커 + 페이퍼로지 `14px/600` 소제목 + 우측 보조/액션 슬롯, 및 시맨틱 토큰 기반 6px 얇은 직각 스크롤바 유틸리티.

---

### 4-6. 레이아웃 계약 (v2.5)
- **창 해부 `[data-ds-window]`**: 창 몸통은 **탭 → 상태 띠 → 본문 → 바닥 띠(`data-ds-window-part="footer"`)** 순서. 몸통이 이름 있는 컨테이너 `ds-window`가 되어, 안쪽 레이아웃은 화면 폭이 아니라 **창 폭**(사용자가 바꾸는 크기)으로 반응한다. 칸 사이 간격은 `--ds-window-gap`(기본 `--ds-space-3`, 기존 여백 규칙이 있는 화면은 0으로), 바닥 띠는 남은 높이 아래로 밀린다(테두리·여백은 화면이 정한다).
- **좌우 분할 `[data-ds-split]`**: `stage-aside`(장면 + 오른쪽 칸) · `list-detail`(목록 + 상세 칸). 칸은 `data-ds-split-part="main|aside"`. 칸이 아닌 직계 자식(안내문 등)은 첫 줄 전체. 창(`ds-window`) **960px 이상**에서만 두 열 — `stage-aside`는 `--ds-split-stage`(장면 폭, 뒤뜰은 맵 554px) + 오른쪽 칸 최소 `--ds-split-aside-min`(380px), `list-detail`은 상세 칸 `--ds-split-detail-min/max`(320–380px). 두 열일 때 장면 칸은 위에 붙어 따라온다(sticky). 오른쪽 칸은 긴 글자가 칸을 밀어내지 않게 줄바꿈한다.
- **적용**: 멍냥이·강아지 방, 텃밭, 목장, 주방, 의상실, 연구실(뒤뜰·안채 창). 옛 `.yard-pane.is-pet-layout` 그리드 규칙과 `!important` 줄 배치는 걷었다.
- **기준점 허용 목록**: `@media`는 480 · 960/961(앱 셸), `@container`는 380(부품 내부) · 480 · 720 · 960. DS 부품은 이 값만 쓰고, 레거시의 목록 밖 값은 늘리지 않는다(래칫 `@media` 98 · `@container` 36).

### 4-7. 정보 표시 계약 (v2.5)
- **상태 띠 `.ds-status-bar` · `dsStatusBar({start, end})`**: 창 몸통 첫 줄. 왼쪽 상태 배지 묶음, 오른쪽 끝 칸 `__end`(재화 · 짧은 행동 **2개까지**, 더 많으면 메뉴). 높이 `--ds-status-bar-h`(38px), 간격 `--ds-space-1-5`, 메타 크기 · `tabular-nums`. 넘치면 배지가 먼저 줄을 바꾸고 끝 칸은 한 덩어리로 다음 줄 오른쪽에 붙는다. 뒤뜰 · 안채 7화면(멍냥이 · 강아지 · 텃밭 · 목장 · 평상 · 주방 · 의상실 · 연구실)이 쓴다.
- **머리줄 `.ds-section-head`**: 칸 제목 + 개수 칩 + 메타(`__meta`) + 끝 칸(`__trail`). 제목 안에 단추를 넣지 않는다(시설 이동 같은 도구 줄은 머리줄 + 끝 칸으로). 뒤뜰 · 안채의 옛 `.yard-head` 17곳을 옮겼다.
- **보조 설명 `.ds-hint` · `dsHint()`**: 메타 크기(11px) · 흐린 글자 · `word-break: keep-all`. 두 줄을 넘기면 `data-clamp="2"`로 자르고 `title`에 전문을 둔다. 더 긴 안내는 `.ds-alert`. 옛 `.yard-sub-note` · `.kx-hero-note` · `.kit-hint`(34곳)를 옮겼다. 화면이 색을 바꿔야 하면(막힘 사유 등) `.ds-hint.화면-클래스`로 덧붙인다.
- **선택 타일 `.ds-tile` · `dsTile()`**: 누르는 카드. 머리(`__media` 38px 그림 — 내부 `<img>`는 `image-rendering: pixelated` + `16px` 정수배 `32px` · `__badges`) / 몸(`__title` > `__name` 한 줄 말줄임 · `__sub`) / 바닥(`__foot` 구분선 위 `__value` 값 · `__count` 수량). 높이 `--ds-tile-h`(124px)로 격자를 맞추고, 상태는 `aria-pressed`(선택 = 강조 테두리 + 안쪽 1px 링 + `--ds-accent-soft`). 막힌 타일은 흐리게, 고른 채로 막힌 타일은 그대로. 보급 상점 · 마고 수레 · 되팔기 · 마력석 합성 선반이 쓴다(옛 3겹 레거시 규칙 제거).
- **인스펙터 `.ds-inspector` · `dsInspector()`**: 고른 것의 상세. `__top`(그림 `__media` `--ds-inspector-media` 78px + `__head`) → 본문 → `__foot`(수량 결합 · 주 버튼 하나, 남은 높이 아래로). 이름 `__name`은 `--ds-text-panel`(18px) 굵게, 메타 `__meta`. 표면은 감싼 쪽이 정한다(뒤뜰 · 안채는 `.yard-bench[data-surface="parchment"]`). 비었을 때는 `--empty` + `.ds-empty`. 주방 · 연구실 · 의상실 집중 카드 19종이 쓴다.
- **잠금**: 위 부품 규칙 · 채택 마크업, 옮긴 옛 클래스 0건(`yard-head` · `yard-sub-note` · `kx-hero-note` · `kit-hint` · `kit-tile-*` 틀), 화면별 클래스 수 래칫(늘리지 않는다): 머리줄 101 · 보조 설명 84 · 상태 띠 30 · 상세 칸 28 · 타일/카드 45종(v2.4 끝 103 · 88 · 30 · 28 · 45).

### 4-8. 입력 · 제어 계약 (v2.5)
- **단추 위계(결정 D4-A)**: 한 화면의 **주 버튼은 하나**(상세 칸 바닥 · 확인 행동). 목록 행 안의 단추는 보조(`--secondary`)나 고스트, 켜고 끄는 단추는 보조 + `aria-pressed`(눌림 모양), 하나 고르기는 `.ds-segmented`. 「데려간다」 · 「먹이 내밀기」(방문 동물 목록) · 장보기 「사기」 · 설정의 켜짐/꺼짐 단추를 주 버튼에서 내렸다.
- **글자 링크 `.ds-btn--link` · `dsButton({variant: 'link'})`**: 문장 속 · 칸 끝의 가벼운 이동(「모두 보기」 「지도에서 보기」 「편지 보기로」). 높이 · 최소 폭 없음, 밑줄(`--ds-border-default`), 라벨 크기, 마우스를 올리면 포인트 색. 수첩의 옛 `.cb-link` 7곳을 옮겼다.
- **처리 중 `.ds-btn[aria-busy="true"]` · `dsButton({busy: true})`**: 글자는 그대로, 단추 아래 2px 막대가 흐르고(줄인 모션이면 멈춤) 누르기를 막는다. 끝나면 속성을 뗀다.
- **검색 `.ds-search` · `dsSearch()` · `dsBindSearch(root)`**: 돋보기 + `.ds-input` + 지우기 단추(글자가 없으면 숨김). 지우기 · **Esc**는 값을 비우고 `input` · `change` 이벤트를 다시 보내 화면의 검색 처리기가 그대로 반응한다(대화상자 안에서도 Esc가 먼저 검색을 비운다). 남는 폭을 쓰고 기본 폭은 `--ds-search-w`(180px).
- **도구 줄 `.ds-filter-bar`**: 칩 묶음(`.ds-chip-group`)은 첫 줄 전체, 검색은 남는 폭, 끝 칸 `__end`에 토글 · 정렬. 보급 상점 · 가방 · 연구실 검색에 적용.
- **설정 한 줄 `.ds-setting-row`**: `__copy`(`__label` + `.ds-hint` 설명, 기본 폭 `--ds-setting-copy-w` 130px) | 컨트롤(`__control` 또는 바로 자식). 좁으면 컨트롤이 아래로 내려간다. 게임 설정 52곳을 옮겼고, 하나 고르기 6묶음(레이아웃 너비 · 스트리밍 · 출력 단위 · 배경 음악 · 편지 빈도 · 잡우편)은 `.ds-segmented`(캡션은 `title`)로 바꿨다. 켜고 끄는 스위치는 기존 `dsSwitch`.
- **작은 수량 결합 `.ds-qty-action--xs` · `.ds-stepper--xs`**: 상태 띠 · 도구 줄 안(높이 = `ds-btn--xs`). 둥지 간식 · 목장 건초의 5 · 10 · 30 고정 묶음 단추를 대신한다(간식은 5개 단위 · 30개까지, 건초는 1~30개, 살 수 있는 만큼으로 상한).
- **입력줄**(12월 19일 개편): 왼쪽 열 = 위 띠 40px(쓰기 방식 「행동 | 대화」 `.ds-segmented--sm` · 「/명령 · /ooc」 `.ds-btn--ghost.ds-btn--sm` | 선택지 · 모델 선택 · 다시 받기, 모두 30px) + 글 칸(1줄 → 6줄). 오른쪽 열 = 상자 높이 전체를 쓰는 보내기(폭 112px, 좁은 칸 72px, 오른쪽 위 14px 깎임 하나, 꺼짐은 어두운 채움). 모델 칸은 닫혔을 때 모델 ID만(`wa-option label`). 규칙은 `rp-commands.css` 「입력줄 개편」 한곳. 「/명령」 펼침(`aria-expanded`)은 포인트 옅은 채움. 선택지 번호는 `.ds-kbd--outline`(테두리만, 글자색을 물려받는다).
- **보조 탭 잘림(D-2)**: 고정 폭 보조 탭(`[data-ds-tabs="panel"][data-layout="fixed"]`)은 탭 줄이 480px보다 좁으면 고르지 않은 탭의 개수 배지를 숨겨 라벨을 먼저 지킨다(알림 점은 남김).

### 4-9. 진행 · 상태 계약 (v2.5)
- **진행 슬롯 `.ds-work-slot`**: 화덕 · 작업대 · 재봉틀 같은 「올려 두고 기다리는 칸」의 공통 상태 기계. `data-state="empty"`(점선 · `__plus` · 「올린다」 안내) → `"running"`(`__top` = `__media` 그림 44px + `__info` 이름 · 메타, `__foot` = `.ds-progress` + 보조 단추 「내리기 · 취소」) → `"done"`(포인트 테두리 · 옅은 포인트 바탕, 메타 굵게, 주 단추 「꺼내기 · 받기」). 고른 칸은 `data-selected="true"`(칸 전체가 단추면 `aria-pressed`) — 포인트 테두리 + 왼쪽 3px 막대. 칸 안의 고르기 단추는 `__pick`.
  - **남은 시간 갱신 계약**: `__meta`는 「N분 남음」 · 「완성!」 글자를 쓰고, 막대는 `role="progressbar"` + `aria-valuenow`. 게임 시각이 바뀌면 화면을 다시 그려 갱신한다(칸이 따로 타이머를 돌리지 않는다).
  - 적용: 주방 화덕 · 연구실 작업대 · 의상실 재봉틀. 완료 색은 세 곳 모두 포인트 강조로 맞췄다(연구실은 초록이었다). 목장 숙성 · 파견 · 텃밭 칸은 목록 행 구조라 다음 차례.
- **단계 `.ds-steps` · `dsSteps({steps, orientation})`**: 체크리스트 · 진행 단계 · 지도 단계. 항목 `data-state="done"`(체크 아이콘 · 성공 색) · `"current"`(굵게 · 포인트 점 · `aria-current="step"`) · `"todo"`(작은 네모 점). 세로(기본)/가로. 화면 읽기 프로그램에는 「완료 · 지금」을 덧붙인다. 보급 의뢰 체크리스트가 쓴다.
- **눈금 막대 `.ds-meter` · `dsMeter({value, max, cells, tone})`**: 칸 나뉜 수치(포근함 16칸 · 구역 도감 · 마나 칸). `cells`칸에 비율만큼 불을 켠다(값이 칸 수보다 크면 비율로). 높이 `--ds-meter-h`(6px, `--thin` 4px), 칸 사이 `--ds-meter-gap`(2px), 위험 임계 `data-tone="warning|danger"`, 값 글자가 옆에 있으면 `decorative`(숨김), 아니면 `role="meter"`. 연속 값은 `.ds-progress`.
  - 적용: 멍냥이 방 포근함, 산책 구역 도감(옛 점은 앞 10칸만 세어 30칸 구역에서 틀렸다 — 비율로 고쳤다).

### 4-10. 오버레이 · 표면 계약 (v2.5)
- **확인 대화상자 `dsConfirm({title, body, danger, confirmLabel, cancelLabel, showCancel, opener})`**: 네이티브 `<dialog class="ds-modal ds-modal--sm ds-confirm">`에 ds-modal 해부(머리 · 본문 문단 · 바닥 같은 폭 단추 묶음)를 그리고 `dsOpenDialog`로 연다(배경 · Esc · × = 취소, 연 단추로 포커스 복귀, 두 번 누르기 막기). 위험한 확인은 `danger`(확인 단추 = `--danger`, `role="alertdialog"`). 확인하면 `true`. 이미 열린 확인 창이 있으면 바로 `false`. 게임의 `confirmDialog` · `alertDialog`(10곳 호출)는 이 함수로 그린다.
  - 아직 DS 해부가 아닌 대화상자(래칫 — 새로 만들지 않는다): 이동 · ooc · 모닥불 2종 · 장면 다시 받기 · 거처 일기. 새 대화상자는 `ds-modal`로 만든다.
- **장면 위 표면 `data-surface="stage"`**: 장면 그림 · 어두운 배경 바로 위의 표면(메인 화면 왼쪽 칸, 던전 도크, 방 지도). 글자 · 포인트는 다크 그대로, 테두리만 순백 알파 4단 원시값(`--ds-p-white-a14/24/40/72`)으로 다시 계산하고 `--ds-border-control`까지 같은 블록에서 맞춘다. 메인 화면의 옛 `--d3-home-bd-*` 변수는 이 원시값의 별칭이 됐고, 도크 · 방 지도에서 DS 테두리를 다시 묶던 d3-home 규칙 2개는 지웠다.
- **지도 자리 `.ds-hotspot` · `.ds-hotspot__label`(Domain 2B)**: 그림 위 누르는 자리. 영역 상자는 투명(그림을 가리지 않음), 최소 누름 영역 `--ds-hotspot-min`(32px), 쌓임 `--ds-hotspot-z`(380, 인물을 눌러야 하는 길드는 150). 이름표는 자리 아래 가운데, 고른 자리 `aria-pressed="true"`(포인트 테두리 · 포인트 이름), 포커스 링은 이름표에, 강조 `data-tone="on"`(새 소식) · `"done"`(완료 채움). 키보드 순서는 마크업 순서. 주방 · 연구실 · 의상실 · 길드 지도 4곳이 쓴다.

### 4-11. 목록-상세 조립 규칙 `ds-browse` (v2.5 · L3)
- 별도 부품이 아니라 **조립 규칙**이다. `[data-ds-window]` 안에 `[data-ds-split="list-detail"]`을 두고, 목록 칸(`main`)은 **도구 줄**(`.ds-filter-bar`: 칩 묶음 → 검색 → 끝 칸 정렬/토글) → **목록**(`.ds-tile` 격자 또는 `.ds-list--boxed` 행 단추, `aria-pressed`로 고름) → 쪽 넘김(`dsPagination`), 상세 칸(`aside`)은 **인스펙터**(`.ds-inspector`, 바닥 행동 칸 `__foot` = 수량 결합 + 주 버튼 하나)로 채운다. 창 960px 미만이면 상세가 목록 아래로 내려간다.
- 기준 화면은 보급 상점(도구 줄 · 타일 · 인스펙터가 DS). 상점의 바깥 2열 틀(`kit-shop-split`)은 아직 화면 폭 기준 레거시 그리드라 다음 차례에 `list-detail`로 옮긴다. 의상실 · 연구실 · 가방 · 길드 게시판도 같은 순서로 조립한다.
- 리빙 가이드 06장 「v2.5 · 정보 표시」 데모가 이 조립을 그대로 보여 준다.

### 4-5. 공용 UI 헬퍼 및 렌더러 계약 (Single Source of Truth)

동일한 UI 포맷·렌더러·DOM 유틸리티를 파일마다 복사 선언하지 않고 아래 공용 진입점을 재사용한다.

| 공용 모듈 | 공식 Export | 재사용 대상 / 용도 |
|---|---|---|
| `dist/ui/shared.js` | `escapeHTML`, `defaultStorage`, `formatDuration`, `dsStatusChip`, 전 `ds*` 프리미티브(`dsProgress`, `dsEmpty`, `dsBadge` 등) | XSS 이스케이프(`tooltip.js` 포함), 안전한 `localStorage` 접근(설정·효과음·테마·필체 5모듈), 분→`X일 Y시간 Z분` 기간 포맷(뒤뜰·안채·멍냥이 7모듈), 도메인 상태 배지 |
| `dist/ui/yard-people-core.js` · `dist/ui/walker-dom.js` | `crosses`, `loadSheetInfo`, `popSayBubble`, `popHeartFx` | 뒤뜰(`yard-people.js`)과 길드(`guild-people.js`) 552×336 라이브 디오라마 공용 충돌 판정·시트 규격 캐시·말풍선·하트 연출 |
| `dist/ui/scene-popovers.js` | `popoverViewportEdges`, `markDraggablePopupHead`, `clampPopupWidth/Height/Place` | 드래그·리사이즈 가능 팝오버(`scene-popovers.js`, `notice-center.js`) 공용 뷰포트 경계 계산 및 제목줄 드래그 접근성 바인딩 |
| `dist/ui/field-kit.js` | `renderBagSlot`, `bagDetailBadges` | 보급 가방(`field-kit.js`)과 등반자 수첩 가방(`status-notebook.js`) 공용 아이템 슬롯·상세 배지 렌더러 |
| `dist/ui/equipment.js` | `spareCountFor`, `holdersSummary` | 장비 패널(`equipment.js`)과 인연·동료 장비(`climber-book-bonds.js`) 공용 여분·착용자 요약 |
| `dist/ui/guild-hall.js` | `guildFace` | 길드 회관(`guild-hall.js`)과 길드 창구(`guild.js`) 공용 NPC 초상화 렌더러 |

---

## 5. 자동 규칙 감사 & 마이그레이션 거버넌스

`tests/design-system-audit.mjs`가 `npm test` 실행 시 다음 항목을 자동 검증한다.
1. **`dist/ui/ds/` 무결성**: `components.css` 내 원시 `#hex`/`rgba(...)` 하드코딩 `0건` (토큰 선언부 `tokens.css`의 Primitive 섹션 제외), 금지 폰트 `0건`, `!important` 남용 금지.
2. **아이콘 레지스트리 규격**: `dist/ui/scene/icons.mjs` 내 모든 SVG가 `viewBox="0 0 24 24"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `--ds-icon-stroke` 연동 규칙과 허용 Solid 목록을 준수하는지 검증.
3. **Zero-Lock 자동 잠금**: 미등록 인라인 UI `<svg>` `0건`, 비표준 `role="tablist"` `0건`, 폐지된 도메인 그림자 토큰 별칭(`--pn-*`, `--gw-*`, `--pet-*`) `0건`, `tokens.css` 내 퇴역 `original`/`rpg` 블록 `0건`, 전 CSS 파일 중괄호 균형 검사, `scene/design-system.css`의 `non-scaling-stroke` 금지, 레거시 CSS 원시 hex 상한선(`1521` 래칫 잠금)을 매 실행 시 자동 강제한다.

---

## 6. v2.4 변경 기록 (2026-12-19 독립 감사 후속 — `claude/DS-V24-AUDIT-1219.md`)

### 묶음 1 · 대비·토큰 보정
- **양피지 포인트(D1)**: `--d3-em-pp`를 7종 모두 AA로 다시 잡고(맨 종이 ≥ 5.6:1 · 자기 틴트 위 ≥ 4.6:1), 양피지 `--ds-accent-solid`도 이 짙은 종이 포인트로 바꿨다. 채움 위 글자는 `--ds-p-parchment-50`. 세그먼트 썸·체크·스위치·range 노브·주 버튼·포커스 테두리가 양피지에서 3:1 이상을 지킨다.
- `--d3-em-ink`: 하늘 `#1A648E` · 노랑 `#825408`(레거시 양피지 글자 4.6:1 이상).
- **다홍**: 올림 채움 `--d3-em-hover: #B5334A`(흰 글자 5.66:1), 다크 포인트 글자 `--d3-em-text: #EE6A7C`(자기 틴트 위 4.80:1). 레거시 올림 채움 8곳도 `--d3-em-hover`로.
- **상태·레어리티**: 양피지 블록에서 틴트·테두리를 다시 계산하고, 양피지 원시색을 틴트 위 4.6:1로 어둡게.
- 선택 탭 안 카운트 배지는 틴트를 겹치지 않는다(바탕 `transparent`).
- `#8E7F68` 글자 → `--ds-ink-on-parchment-muted`, 비활성 → `--ds-ink-on-parchment-disabled`, 테두리 → `--ds-border-parchment-strong`.
- `[data-surface="dark"]` 다크 복귀 블록 신설.
- 직접 고르기: 어두운 바탕·틴트·채움 위 글자·양피지 하한을 계산 단계에서 보정.
- 잠금: `tests/design-system-audit.mjs` 「v2.4 contrast matrix」 — 6종 + 직접 고르기 6색 × (다크 · 양피지 · 양피지 안 다크) × 핵심 쌍을 매 실행 계산한다.

### 묶음 2 · 프리미티브 동작 결함
- 고정 높이 프리미티브 `min-height = height`(세로 flex 부모에서 찌그러짐 방지).
- `dialog.ds-modal:not([open])` 숨김, `.ds-thumb--pixel` 정수배 스케일, 체크·라디오·스위치 행간을 정의된 `--ds-leading-control`로.
- 미정의 토큰 제거: `--ds-leading-ui`, `--ds-bg-hover`(안내 모아보기), `--ds-font-mono`(의상실 → 페이퍼로지 + `tabular-nums`).
- 세그먼트 슬라이딩: 배율 보정 좌표(`segGeometry`), 충돌 없는 지문(`segFingerprint`, `data-ds-seg-key`).
- 커스텀 셀렉트: `<label for>` 이름 연결, Tab 포커스 복귀, `color-scheme` 단일 양피지 판정.
- 페이지네이션: 컨테이너 쿼리 + 이전/다음 28px 통일.
- 잠금: 고정 높이 `min-height`, 닫힌 모달, 픽셀 정수배, 컨테이너 쿼리, **미정의 `--ds-*` 참조 0건**, 세그먼트 기하·지문 단위 테스트.

### 묶음 3 · 접근성 계약
- **메뉴 키보드·닫기 계약**: `dsBindMenus` · `dsMenuKeydown` · `dsCloseMenu` · `dsMenuItems` · `dsMenuTrigger`(primitives.js). 멍냥이·목장 관리 메뉴에 메뉴 id·`aria-controls`·`tabindex="-1"`, 장면 명령 목록은 `<ul role="menu">` + `<li role="none">` 구조로.
- **손으로 쓴 탭 ARIA**: 뒤뜰·안채 상단 탭, 텃밭·주방·연구실·의상실·목장 보조 탭, 목장 품종 도감, 발견 도감 자료 탭, 길드 상단·세부 갈피, 인물 기록, 편지 보관함, 대장간 기능 탭에 `id`/`aria-controls` ↔ `tabpanel`/`aria-labelledby` 연결. 클래스와 배치는 그대로.
- **상단 레이어**: 툴팁이 열린 팝오버 안의 트리거를 따라가고, 화면 알림 스택이 열린 팝오버 위로 올라간다.
- **닫기 단추 크기**: `.popup-close`에 덮어쓰던 34px·32px·28px 크기와 `!important` 색을 걷어 DS `.ds-btn--icon.ds-btn--sm`(30px) 규격으로 통일. 내 거처 그림 위 닫기는 반투명 바탕만 남긴다.
- 잠금: 모든 `role="tab"`의 `aria-controls`, 모든 `role="tabpanel"`의 `aria-labelledby`, 메뉴 키보드 동작 단위 테스트, `.popup-close` 크기·`!important` 덮어쓰기 0건, 툴팁·알림 상단 레이어 범위.

### 묶음 5 · 레거시 감축
- **단일 D-3 테마 정리**: `theme-init.js`가 항상 `data-visual-theme="d3"` · `data-theme="night"`를 강제하므로 `[data-theme="day"]` · `:not([data-visual-theme="d3"])` · `original`/`rpg` 규칙 40여 개를 삭제했다. 직접 고르기 포인트(`accent-custom.js`)도 폐기 테마 규칙을 더는 만들지 않는다.
- **사장 클래스 규칙 정리**: 저장소의 JS·HTML·JSON 어디에도 없는 클래스·id만 겨냥하던 규칙 약 520개를 걷었다(동적 접두어 `prefix-${…}`로 만드는 클래스는 보존). 옛 종루 게시판(`.wev-card`·`.wev-board`), 옛 장면 기록(`.vx-turn`·`.vx-log`), 설정 창으로 옮긴 단축키 안내(`#shortcut-help-popover`) 등.
- **scene/ 정리**: 이전 대화형 앱 잔재(북마크·대화 목록·백업·추가 인물·방 테마)를 걷어 `scene/design-system.css`를 50KB → 4KB로. 원시 hex·비직각 모서리·z-index 0건. `--ui-tooltip-*` · `--ui-shadow-panel` 미사용 토큰 제거.
- **z-index**: 500 이상 숫자 0건(`--ds-z-modal` · `--ds-z-popover`로), 안내 모아보기의 알림 z-index 중복 선언 제거.
- **재별칭 해제**: `--tt-bg/ink/ink-sub/border/shadow`, `--kit-ready/rp/gold(-soft/-bd)`, `--yard-warn/ok/tool/gear/art/dish` → `--ds-status-*` · `--ds-rarity-*` · `--ds-*` 직접 참조(양피지에서도 대비 유지). 톤마다 바뀌는 `--tt-kicker` · `--tt-dot`, 포인트를 따르는 `--kit-act-*`만 남는다.
- **DS 버튼 덮어쓰기**: `ds-btn`과 함께 붙는 레거시 클래스(`tower-btn`·`cat-btn`·`kit-action`)에 크기·글꼴을 `!important`로 강제하던 규칙에 `:not(.ds-btn)` 가드. 수첩 시트의 주 버튼 채움은 `--ds-accent-solid`/`--ds-ink-on-accent`로 바꿔 D1(양피지 짙은 포인트 + 밝은 글자)이 적용된다.
- 래칫: 레거시 원시 hex 1,521 → **1,298**(scene/ 포함 집계).
- 잠금: 폐기 테마·미설정 상태 속성 0건, 전역 z-index 숫자 0건, 재별칭 이름공간 0건, DS 버튼 크기 `!important` 0건, scene/ 크기 상한.

### 묶음 4 · 화면 이관
- **주방 장보기**: 고정 묶음 「1개 | 5개」 → `dsQtyAction`(수량 토글 + 사기, 살 수 있는 만큼만). 앱은 `[data-ds-qty-action]` 안의 토글 값을 읽는다(`qtyActionValue`). 모자란 재료 「+N 사기」는 `ds-btn--ghost ds-btn--xs`.
- **버튼 순서**: 설정 「새 등반 기록」, 소식 카드 현장 RP — 왼쪽 보조 · 오른쪽 실행.
- **평문 기호 → LAICON**: 수첩 지도·의뢰함·가방·상점 링크(↗ → `arrow-up-right`), 정렬(↑↓ → `arrows-sort`), 캐럿(▾ → `chevron-down`), 아래 메뉴 안내(↓), 장착(●), 동향 인원(●/○ → `ds-badge--dot`), 거처 일기 체크리스트(✓/○), 이정표(◇/◆ → `star`/`star-filled`), 특산 시세(↑ → `chevron-up`), 목장 수확 표시(★ → `star-filled`), 평상 냄새 세기(●●● → 수치 배지), 요리 품질(★★ → 「품질 N」 배지), 장면 이어진 길(↗/↘ → 같은 아이콘 + 세로 뒤집기), 이번 주 일정 지금 표시(●).
- **재화 표기**: `money.js`의 `normalizeCurrencyText()` · `formatCoinPhrase()`. 알림(토스트)·툴팁은 렌더 경계에서 「동화 N닢」「은화 1닢」「N닢」을 「동 N」「은 1」로 바꾼다. 우편 삯·고급 편지지·은행 한도 문구도 중립 표기. 이야기 본문·편지·대사는 바꾸지 않는다.
- **본문 서체**: 수첩 능력치 값·장비 섹션 제목, 외곽 던전 수치(입구·도크·빚·지도 단계)를 세리프 숫자 → `--ds-font-ui` + `tabular-nums`. `--field-mono`와 빌드 표기의 기기 고정폭 글꼴 제거.
- **D2 적용**: 거처 일기 글리프는 도메인 선화 예외로 등록(분류 ③), 일기 대화상자 닫기는 `dsIcon('x')` DS 아이콘 버튼.
- **코드 한 벌**: `shared.js`의 `setActiveTab`·`tabsKeydown`은 `dsSetActiveTab`·`dsTabsKeydown`에 위임, `d3-chapter.js`는 `escapeHTML` 사용, 멍냥이 방 상태 칩은 `dsStatusChip`.
- 남은 것(다음 판): 설정의 켜짐/꺼짐·선택지 `tower-btn` 토글 15개의 `dsSwitch`/`.ds-segmented` 전환, 우편 「고정 인물 (N)」 개수 토글, 장면 쓰기 방식 「행동|대화」(`d3-mode-tabs`), 안내 모아보기 단추, `ds-btn` 옆 레거시 클래스(`tower-btn secondary` 등) 동거 정리.
- 잠금: 핵심 화면 14종을 Node에서 그려 금지 평문 기호 0건, 재화 변환 단위 테스트와 토스트·툴팁 적용, 우편·은행 「N닢」 0건, 장보기 수량 결합, 일기 닫기 `dsIcon('x')`, 버튼 순서, 본문 세리프·고정폭 0건, 탭 헬퍼 위임.

### 묶음 6 · 모션·인터렉션 고도화
- **오버레이 등장 모션**(CSS `@starting-style`만): `dialog.ds-modal[open]`(+ `::backdrop`), 떠 있는 드롭다운 목록(`.ds-dropdown__menu--floating:popover-open`), `.ds-toast`. 앱이 상태로 다시 그리는 `.ds-menu`에는 넣지 않는다(다시 그릴 때마다 깜빡임).
- **동작 줄이기**: 위 오버레이, 체크·라디오·스위치·드롭다운, 슬라이딩 밑줄, 디스클로저 전환까지 `transition: none`. 벤더·새 의사 요소(`::-webkit-slider-thumb`, `::details-content`)는 선택자 목록에 섞으면 규칙 전체가 버려지므로 따로 둔다(기존 목록의 파이어폭스 무효화 결함도 함께 고침).
- **L1/L2 슬라이딩 밑줄(옵트인)**: `data-ds-tabs-slide` — 위 4-1 참고. 리빙 가이드 L1·L2 스크롤 데모에 적용.
- **디스클로저 펼침 전환**: `@supports selector(::details-content)` 안에서 `.ds-disclosure`에만 `interpolate-size: allow-keywords`, `block-size` + `content-visibility`(allow-discrete) 전환.
- **range 채움**: 트랙이 `--ds-range-pct`까지 포인트, 나머지는 `--ds-border-control`. `dsRange()`가 첫 값을, `custom-select.js`가 입력·새로 그린 range를 맞춘다(`dsRangePercent`, `dsSyncRange`). 파이어폭스 썸 호버 규칙도 따로 둔다.
- **입력류 경계 대비**: 새 의미 토큰 `--ds-border-control`(다크·양피지·다크 복귀 블록마다 다시 계산) — 입력·셀렉트·텍스트영역·드롭다운 트리거·스테퍼·칩·세그먼트·라디오 카드·체크·라디오·스위치. 대비 행렬이 6+6색 × 3표면에서 표면·우물 대비 3:1 이상을 계산한다.
- **대화상자 제어기** `dsOpenDialog(dialog, {opener, restoreFocus, backdropClose, onClose})`: showModal, 닫히면 연 단추로 포커스 복귀(조건 함수 가능), 선택적 배경 클릭 닫기. 외곽 던전 입구 대화상자와 리빙 가이드 모달에 적용.
- 잠금: 세 오버레이의 `@starting-style`, `.ds-menu` 제외, 동작 줄이기 범위, 벤더 의사 요소 목록 혼합 0건, 디스클로저 `@supports`, range 채움·백분율 함수, 슬라이딩 옵트인·엔진 선택자, 입력류 `--ds-border-control`, 대화상자 제어기 동작 단위 테스트.

### 묶음 7 · 3자 동기화 마감
- **문서 정정**: 계층 전략(컴포넌트는 실제로 레이어 밖 · 레거시 뒤 로드), Tier 2A 목록 보강(통화·엔티티·세그먼트·툴바·컨트롤 묶음·팝오버·드롭다운·체크·라디오·스위치·입력·셀렉트·텍스트영역·칩 묶음·시길·점 배지), 토큰 이름(`--ds-badge-h-{count,status}`, `--ds-modal-w-*`, 버튼 모서리는 `--ds-control-radius`), 서체 표(섹션 14px, 카드 제목 `--ds-text-panel`, 숫자 전용 토큰 없음), 칩 비선택·카드 바탕 `transparent`, 999px 예외(라디오 점·원형 스켈레톤 추가), 메뉴 위험 항목 클래스 표기.
- **리빙 가이드**: 판 표기 v2.4(머리글·배지·소개·판 기록 표), 한국어 목차, 표면 전환을 `.ds-segmented`로, 체크·스위치·라디오 설명을 프리미티브가 받는 `description`으로(사라지던 설명 3곳 복구), 메뉴 트리거·L1/L2 슬라이딩·대화상자 제어기 데모, `--ds-border-control` 견본, 변경 처리기 `ReferenceError` 제거(묶음 3).
- **잠금**: 문서에 적힌 `--ds-*` 토큰(계열 표기 포함)이 실제 선언에 있는지 교차 검사, 가이드 v2.4·한국어 목차·세그먼트·`description`, `dsIcon('이름')` 등록 여부.
- **남은 과제(정직 기록)**: ① 768/390 미리보기는 여전히 무대 폭만 줄인다(미디어 쿼리는 창 폭 기준 — 실폭 `iframe` 미리보기는 다음 판) ② 레거시 `!important` 전반의 `@layer legacy` 편입(P2-07)과 동일 hex 기계 치환(P2-09)은 시각 검증 범위가 커서 보류(래칫 1,298 유지) ③ 손글씨 글꼴 원격 CORS(P1-24)는 운영 화면 네트워크 확인 필요 ④ 설정 토글·우편 개수 토글·쓰기 방식 탭 DS화(묶음 4 남은 것).

## 7. v2.5 변경 기록 (2026-12-19 · `claude/DS-V25-PROPOSAL-1219.md` 후속, 결정 D4~D7 모두 A)

### 묶음 A · 기반 레이아웃
- `[data-ds-window]` 창 해부 계약과 `[data-ds-split]` 좌우 분할(4-6). 뒤뜰·안채 2열 화면 6종을 DS 분할로 옮기고 레거시 2열 규칙·`!important` 줄 배치를 걷었다.
- 두 열 전환 기준을 창 폭 900 → **960**(허용 기준점)으로 맞췄다. 창 내용 폭 900–960 사이는 이제 한 열(오른쪽 칸이 326–356px로 좁아 탭 라벨이 잘리던 구간). 960 이상과 900 미만은 이전과 같은 배치(화면 조각 기하 비교로 확인).
- 레이아웃 토큰 `--ds-window-gap` · `--ds-split-stage` · `--ds-split-aside-min` · `--ds-split-detail-min/max`.
- 잠금: 창·분할 규칙, 6화면 마크업, 레거시 재정의 0건, 기준점 허용 목록과 래칫.
- 정정: 제안서 D-3(오른쪽 칸 단추가 칸 끝에서 잘림)은 캡처를 창 경계에서 자른 착시였다. 실제 문제는 900–960 구간의 좁은 오른쪽 칸이었고 위 기준 조정으로 처리했다.

### 묶음 B · 정보 표시
- 신설: `.ds-status-bar`(C1) · `.ds-inspector`(C2) · `.ds-tile`(C3) · `.ds-hint`(C5) + 헬퍼 `dsStatusBar` · `dsInspector` · `dsTile` · `dsHint`. `.ds-list-row`를 단추로 쓸 수 있게 보강(C4: `--interactive`가 `<button>`, `--boxed`, `__media` · `__head`, 선택 · 막힘 상태), `dsListRow({interactive, boxed, selected, mediaHTML, titleExtraHTML})`.
- 간격 반 칸 토큰 `--ds-space-0-5`(2px) · `--ds-space-1-5`(6px)을 결정 D6(A)대로 앞당겨 넣었다(묶음 F 계획분). 부품 토큰 `--ds-status-bar-h` · `--ds-tile-h` · `--ds-tile-media` · `--ds-list-row-media` · `--ds-inspector-media`.
- 채택: 상태 띠 7화면, 머리줄 17곳, 보조 설명 34곳, 상점 타일 3종(일반 · 합성대 · 마력석), 행 단추 6종(주방 요리 · 연구 · 합성 · 재봉 · 마네킹 칸 · 동료 장비 본문), 인스펙터 19종(주방 · 연구실 · 의상실).
- 레거시 제거: `.yard-status` 상자 규칙(yard.css + d3 덮어쓰기), `.yard-head` 계열 9규칙, `.kit-shop-tile` 3겹(field-kit.css 기본 · d3 961px · d3 창 안 `!important` 블록), `.kx-row` 틀 · `.kx-hero` 틀(`padding !important` 포함).
- 화면 차이(픽셀 비교): 상태 띠는 1000px 창에서 픽셀 동일, 좁은 창에서는 끝 칸이 다음 줄 오른쪽으로(계약). 머리줄 제목 14.5 → 14px, 타일 안쪽 여백 좌우 10 → 12px · 이름 12.5 → 13px · 「입고」 배지가 레거시 주황 덮어쓰기 대신 원래 지정한 정보 톤, 목록 행 높이 63 → 62px, 인스펙터 이름 16 → 18px, 보조 설명 11.5/12 → 11px.

### 묶음 C · 입력 · 제어
- 신설: `.ds-setting-row`(C10) · `.ds-search` + `dsSearch` · `dsBindSearch`, `.ds-filter-bar`(C9) · `.ds-btn--link` · `.ds-btn[aria-busy]`(C11) · `.ds-stepper--xs` · `.ds-qty-action--xs`(C12) · `.ds-kbd--outline` · `.ds-chip[aria-expanded]`(C13), 토큰 `--ds-setting-copy-w` · `--ds-search-w`.
- C12: 둥지 간식 · 목장 건초 고정 묶음 단추 → 수량 결합. 엔진 규칙도 맞췄다(간식 `isSnackBuyCount`: 5개 단위 · 30개까지, `SNACK_BUNDLES`는 프리셋으로 남김). `game-app.js`가 수량 결합 값을 읽는다.
- C10: 설정 줄 52곳, 하나 고르기 6묶음 → 세그먼트, 켜짐/꺼짐 5단추 · 평상 빈도 단추 → 보조 + 눌림. 레거시 `.settings-row` · `.display-setting-*` · `.layout-width-*` · `.visual-theme-*` 규칙과 d3 덮어쓰기(`!important` 포함) 제거.
- C9: 보급 상점 · 가방 · 연구실 검색을 `.ds-search`로, 상점 · 가방 검색 줄을 `.ds-filter-bar`로. 나머지 검색 6곳(편지 · 도감 · 길드 · 지도 · 안내 · 지난 장면)은 래칫.
- C11: 수첩 글자 링크 7곳 → `.ds-btn--link`. 처리 중 모양은 DS에 두었고, 지금 `aria-busy`를 쓰는 10곳은 폼 · 영역(단추가 아님)이라 바꿀 곳이 없었다.
- C13: 「행동 | 대화」 세그먼트, 「/명령 · /ooc」 칩, 선택지 번호 `.ds-kbd--outline`. 레거시 밑줄 갈피 · 번호 상자 d3 규칙 제거.
- D-1(결정 D4-A): 방문 동물 「데려간다」 · 「먹이 내밀기」, 장보기 「사기」를 보조 단추로. D-2: 보조 탭 개수 배지 숨김 규칙.

### 묶음 D · 진행 · 상태
- 신설: `.ds-work-slot`(C8) · `.ds-steps` + `dsSteps`(C6) · `.ds-meter` + `dsMeter`(C7), 토큰 `--ds-work-slot-media` · `--ds-meter-h` · `--ds-meter-gap`.
- 채택: 화덕 · 작업대 · 재봉틀 칸 7종 → `.ds-work-slot`, 보급 의뢰 체크리스트 → `.ds-steps`, 포근함 · 구역 도감 → `.ds-meter`.
- 레거시 제거: `.kx-stove-card` 틀 16규칙, `.lab-bench-card` 상태 10규칙(고른 칸 테두리가 점선 규칙에 덮이던 문제도 함께 사라짐), `.kit-checklist` 4규칙, `.yard-pet-cozy-pips` · `.stroll-atlas-pips` 6규칙.
- 고친 것: 산책 구역 도감 점이 칸 수가 10을 넘으면 앞 10칸만 세던 문제(비율로).
- 남긴 것(래칫): 목장 숙성 · 파견 · 텃밭(목록 행 구조), 수첩 의뢰 체크(`cb-checks`, 양피지 전용 표면 토큰 정리 후), 단계 · 진행 막대 화면별 구현.

### 묶음 E · 오버레이 · 표면
- 신설: `dsConfirm`(C14) + `.ds-confirm`, `[data-surface="stage"]` + 원시값 `--ds-p-white-a14/24/40/72`(C15), `.ds-hotspot` + 토큰 `--ds-hotspot-min` · `--ds-hotspot-z`(C16).
- C14: `confirm-dialog.js`를 dsConfirm 위임으로 줄였다(메시지 → 제목 · 문단 나누기만 남김). 옛 `.app-confirm-dialog` 규칙(scene-refinement · d3, `!important` 1개 포함) 제거. 나머지 대화상자 6곳은 래칫.
- C15: 메인 화면 왼쪽 칸 · 던전 도크 · 방 지도에 `data-surface="stage"`. `--d3-home-bd-*` → DS 원시값 별칭, 도크 · 지도 DS 테두리 재지정 규칙 제거. 왼쪽 칸은 픽셀 비교 동일.
- C16: `.kx-spot` · `.kx-floor`(주방 · 연구실 · 의상실 · 길드) → `.ds-hotspot`. 고른 자리 표시를 `is-active` 클래스 대신 `aria-pressed`로.

### 묶음 F · 글자 · 간격 · 가이드 마감
- L5 · D-4(결정 D5-A · D6-A): 간격 반 칸 토큰(`--ds-space-0-5` · `--ds-space-1-5`)은 묶음 B에서 넣었다. 레거시 CSS 반 픽셀 글자 582곳 → 0(11px 이상은 아래 단계로, 10.5px → 11px, 9.5px 이하는 가까운 정수). 11px 미만 328 → 210곳(래칫).
- D-5: 좁은 화면(960px 이하)에서 장면 위 바로가기(길드 게시판 · 소식 · 여관 · 안내 · RP 집중)를 오른쪽 정렬 → 왼쪽부터 흐르게. 「더 보기」 메뉴로 접는 것은 하지 않았다(두 줄 흐름으로 충분, 메인 화면 다른 작업과 겹침).
- D-6: 리빙 가이드 미리보기 칸을 `[data-ds-window]` 창 컨테이너로 만들어 768 · 390 미리보기에서 DS 분할 · 보조 탭이 실제 폭대로 반응한다(제안의 실폭 `iframe` 대신 — DS 부품이 창 폭 컨테이너 쿼리로 반응하게 바뀌었으므로. 앱 셸 `@media` 규칙은 미리보기에 걸리지 않는다). 폭 선택은 세그먼트, 좁은 화면 머리줄의 포인트 칩 7개는 셀렉트 하나로.
- D-7: 스켈레톤 하나로 — 토큰 `--ds-skeleton-bg` · `--ds-skeleton-shine`(뿌리 · 양피지 · 다크 블록), `.ds-skeleton`을 흐르는 빛 모양으로 바꾸고 `skeleton.css`(sk-*)의 값 · 키프레임(`ds-skeleton-shimmer`)을 DS에서 받게 했다.
- L3: 목록-상세 조립 규칙을 문서화(4-11).

## 8. 입력줄 개편 (2026-12-19 · `claude/COMPOSER-REDESIGN-1219.md`, B안 배치 + C안 보내기)
- 배치: 위 띠(쓰기 방식 · 명령 · ooc | 선택지 · 모델 · 다시 받기, 컨트롤 30px) + 글 칸 / 보내기 열(상자 높이 전체). 빈 상자 96px은 그대로.
- 「/명령 · /ooc」 `.ds-chip--sm` → `.ds-btn--ghost.ds-btn--sm`(테두리 없는 설정 띠). 슬래시 색 상자 제거, 「/」만 포인트색.
- 보내기: 깎인 모서리를 칸 안에서 혼자 튀던 12px → 상자 오른쪽 위 14px 하나로. 꺼짐을 투명도 .55 대신 어두운 채움 · 흐린 글자로, 기다리는 중은 포인트 옅은 채움 + 돌림표 + 「받는 중」.
- 글 칸이 실제로 자란다: `d3-home.css` 96px 고정 그리드를 없애고, `growDraft`가 글 칸의 줄 높이 · 위아래 여백으로 1줄 · 6줄 높이를 잰다.
- 기준점은 허용 목록(@container 720 · 480 · 380)만 쓴다. 옛 560 · 510 · 330 기준점 3개와 1500px 미디어 1개가 줄었다.
- 레거시 제거: `d3-theme.css` 쓰기 칸 · 한 줄 입력 · 갈피 화살표 · 여섯 줄 규칙, `d3-home.css` 96px 그리드 · 전투 한 줄 · 좁은 너비 되돌림, `outer-dungeon.css` 던전 한 줄.
