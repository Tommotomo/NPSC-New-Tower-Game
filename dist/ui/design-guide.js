/**
 * NPSC Living Design System Portal Controller (dist/design-system.html)
 * Isolated from saved game preferences (data-design-guide).
 */
import {BRAND_MARK_SVG} from './brand-mark.js';
import {ACCENT_THEMES} from './visual-theme.js';
import {applyCustomAccent, DEFAULT_CUSTOM_ACCENT} from './accent-custom.js';
import {ICON_CATEGORIES, ICON_NAMES, SOLID_ICON_NAMES} from './scene/icons.mjs';
import {formatCompactMoney, renderMoney} from './money.js';
import {dsOpenDialog} from './ds/primitives.js';
import {
  dsAlert,
  dsBadge,
  dsBindSearch,
  dsBindSteppers,
  dsButton,
  dsButtonGroup,
  dsCard,
  dsCheckbox,
  dsChip,
  dsChipGroup,
  dsConfirm,
  dsCurrency,
  dsDisclosure,
  dsDropdown,
  dsDropdownKeydown,
  dsEmpty,
  dsEntity,
  dsField,
  dsHint,
  dsIcon,
  dsKbd,
  dsInspector,
  dsKv,
  dsListRow,
  dsMenu,
  dsMeter,
  dsMetric,
  dsModal,
  dsPagination,
  dsProgress,
  dsQtyAction,
  dsRadio,
  dsRadioGroup,
  dsRange,
  dsSectionHead,
  dsSelect,
  dsSetActiveTab,
  dsSearch,
  dsSigil,
  dsSkeleton,
  dsStatusBar,
  dsStepper,
  dsSteps,
  dsSwitch,
  dsTable,
  dsTabs,
  dsTabsKeydown,
  dsThumb,
  dsTile,
  dsToast,
  dsToggleDropdown,
  escapeHTML as h,
  SIGIL_NAMES,
} from './shared.js';

const rootEl = document.documentElement;
const shell = document.getElementById('guide-root');
const statusToast = document.getElementById('guide-toast-status');
const liveModal = document.getElementById('guide-live-modal');

// Force D-3 renewal theme in this isolated living portal
rootEl.dataset.visualTheme = 'd3';
if (!rootEl.dataset.accentTheme) rootEl.dataset.accentTheme = 'ember';

const state = {
  accent: rootEl.dataset.accentTheme || 'ember',
  customHex: DEFAULT_CUSTOM_ACCENT,
  surface: 'dark',
  viewport: 'desktop',
  iconQuery: '',
  iconCategory: 'all',
  iconSize: 'md',
  primaryTab: 'status',
  panelFixedTab: 'shop',
  panelScrollTab: 'garden',
  segmentedTab: 'map',
  btnGroupLayout: 'equal',
  btnGroupSize: 'md',
  chipFilter: 'all',
  hpValue: 72,
  selectedCardId: 'card-1',
  popoverOpen: false,
  checkA: true,
  checkB: false,
  radioMode: 'balanced',
  radioCard: 'scout',
  switchSfx: true,
  switchAuto: false,
  dropdownOpen: false,
  dropdownValue: 'category',
  toolbarUsable: false,
  toolbarView: 'grid',
  toolbarSortDir: 'asc',
  pageDemoTotal: 9,
  pageDemoCurrent: 0,
  shopDemoQty: 4,
  demoVolume: 70,
  demoVolumeSm: 45,
  demoMenuOpen: true,
};

let toastTimer = 0;
function announce(message) {
  if (!statusToast) return;
  statusToast.textContent = message;
  statusToast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => statusToast.classList.remove('is-visible'), 2200);
}

function snippetBox(title, code) {
  const id = 'snip-' + Math.random().toString(36).slice(2, 8);
  return `<div class="guide-snippet">` +
    `<div class="guide-snippet__head"><span>${h(title)}</span>` +
    dsButton({
      label: '복사',
      variant: 'ghost',
      size: 'xs',
      icon: 'copy',
      action: 'copy-snippet',
      id,
      attrs: `data-snippet-target="${id}"`,
    }) +
    `</div><pre id="${id}"><code>${h(code)}</code></pre></div>`;
}

function stageWrap(title, subtitle, bodyHTML, extraClass = '') {
  const surfaceLabel = state.surface === 'parchment' ? '양피지 표면 (parchment)' : '다크 크롬 (dark)';
  return `<div class="guide-canvas-wrap">` +
    `<div class="guide-canvas-bar"><strong>${h(title)}</strong><span>${h(subtitle)} · ${h(surfaceLabel)}</span></div>` +
    // v2.5 D-6: 미리보기 칸이 창 컨테이너(ds-window)라 768 · 390 미리보기에서 DS 분할 · 보조 탭이 실제 폭대로 반응한다.
    `<div class="guide-stage ds-surface${extraClass ? ' ' + extraClass : ''}" data-preview-stage data-ds-window data-surface="${h(state.surface)}">${bodyHTML}</div>` +
    `</div>`;
}

// =============================================================================
// Top Toolbar Renderers
// =============================================================================
function renderBrandMark() {
  const slot = document.getElementById('guide-brand-mark');
  if (slot) slot.innerHTML = BRAND_MARK_SVG;
}

function renderToolbar() {
  const accentHost = document.getElementById('guide-accent-switcher');
  if (accentHost) {
    accentHost.innerHTML = ACCENT_THEMES.map(item => {
      const swatch = item.id === 'custom' ? state.customHex : item.swatch;
      return `<button type="button" class="guide-accent-btn" data-act="set-accent" data-id="${item.id}" aria-pressed="${state.accent === item.id}" title="${h(item.label)}">` +
        `<span class="guide-accent-swatch" style="--swatch-color:${h(swatch)}" aria-hidden="true"></span>` +
        `<span>${h(item.id === 'custom' ? '직접' : item.label.split(' ').at(-1))}</span>` +
        `</button>`;
    }).join('') +
      `<input type="color" class="guide-custom-picker" id="guide-custom-color" value="${h(state.customHex)}" aria-label="직접 고르기 포인트 컬러 선택" title="직접 포인트 컬러 고르기">` +
      // v2.5 D-6: 좁은 화면에서는 칩 7개 대신 셀렉트 하나(CSS가 480px 미만에서 바꿔 보인다).
      `<select class="ds-select ds-select--sm guide-accent-select" id="guide-accent-select" aria-label="포인트 컬러">${ACCENT_THEMES.map(item => `<option value="${h(item.id)}"${state.accent === item.id ? ' selected' : ''}>${h(item.label)}</option>`).join('')}</select>`;
  }

  const surfaceHost = document.getElementById('guide-surface-switcher');
  if (surfaceHost) {
    // v2.4: 표면 전환은 2택 토글이라 .ds-segmented(슬라이딩 썸)로 그린다.
    const seg = (id, label, glyph) => `<button type="button" data-act="set-surface" data-id="${id}" aria-pressed="${state.surface === id}">${dsIcon(glyph, {size: 'xs'})}<span>${label}</span></button>`;
    surfaceHost.innerHTML = `<div class="ds-segmented ds-segmented--sm" role="group" aria-label="미리보기 표면" data-ds-seg-key="guide-surface">${seg('dark', '다크 크롬', 'moon')}${seg('parchment', '양피지', 'sun')}</div>`;
  }

  const vpHost = document.getElementById('guide-viewport-switcher');
  if (vpHost) {
    // v2.5 D-6: 미리보기 폭은 하나 고르기 → 세그먼트(주 버튼으로 칠하지 않는다).
    vpHost.innerHTML = `<div class="ds-segmented ds-segmented--sm" role="group" aria-label="미리보기 폭" data-ds-seg-key="guide-viewport">` + [
      ['desktop', '데스크톱', 'device-desktop'],
      ['tablet', '768px', 'layout-outside'],
      ['mobile', '390px', 'layout-inside'],
    ].map(([id, label, icon]) =>
      `<button type="button" class="ds-segmented__item" data-act="set-viewport" data-id="${id}" aria-pressed="${state.viewport === id}">${dsIcon(icon, {size: 'xs'})}<span>${label}</span></button>`
    ).join('') + '</div>';
  }
}

function applyAccent(id, customHex = state.customHex) {
  state.accent = id;
  state.customHex = customHex;
  if (id === 'custom') {
    applyCustomAccent(customHex, {persist: false});
  }
  rootEl.dataset.accentTheme = id;
  document.dispatchEvent(new Event('npsc:accent-theme-change'));
  renderToolbar();
  renderFoundationSection();
}

function applySurface(surface) {
  state.surface = surface;
  shell.dataset.previewSurface = surface;
  for (const el of document.querySelectorAll('[data-preview-stage]')) {
    el.dataset.surface = surface;
  }
  renderToolbar();
  renderFoundationSection();
  // Update stage bar surface labels
  for (const bar of document.querySelectorAll('.guide-canvas-bar span')) {
    bar.textContent = bar.textContent.replace(
      /(다크 크롬 \(dark\)|양피지 표면 \(parchment\))$/,
      surface === 'parchment' ? '양피지 표면 (parchment)' : '다크 크롬 (dark)'
    );
  }
}

function applyViewport(vp) {
  state.viewport = vp;
  shell.dataset.previewViewport = vp;
  renderToolbar();
}

// =============================================================================
// 1. Overview Section
// =============================================================================
function renderOverviewSection() {
  const el = document.getElementById('overview');
  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">01 · 개요 · v2.5</span>
      <h1 id="sec-overview">NPSC 공식 디자인 시스템</h1>
      <p class="guide-sec-desc">
        LINE Design System(LDSM)의 <strong>2단 계층 구조 · 광학 아이콘 규격</strong>과
        Gmarket Design System(GDS)의 <strong>3계층 토큰 · 정보 표현 경계 · Do/Don't</strong> 원칙을
        순수 Vanilla ES Modules + CSS 아키텍처로 구현한 <strong>v2.5 리빙 가이드</strong>입니다.
        상단 툴바에서 <strong>7종 포인트 컬러</strong>와 <strong>다크 크롬 / 양피지 표면</strong>을 실시간으로 전환하며 모든 공통 프리미티브를 직접 점검할 수 있습니다.
      </p>
    </header>

    <div class="guide-grid-4">
      <div class="guide-kpi">
        <span class="guide-kpi__num">0 / 0</span>
        <span class="guide-kpi__label">감사 위반 잠금 (Zero-Lock)</span>
        <span class="guide-kpi__desc">인라인 UI &lt;svg&gt; · 비표준 tablist · 그림자 별칭(--pn/--gw/--pet) · 폐기 테마 블록 전부 0건 잠금.</span>
      </div>
      <div class="guide-kpi">
        <span class="guide-kpi__num">3 Tiers</span>
        <span class="guide-kpi__label">토큰 계층 구조</span>
        <span class="guide-kpi__desc">Primitive → Semantic → Component. D-3 단일 테마 × 이중 표면 × 7종 포인트 자동 WCAG AA 대비.</span>
      </div>
      <div class="guide-kpi">
        <span class="guide-kpi__num">29종</span>
        <span class="guide-kpi__label">Tier 2A 공통 프리미티브</span>
        <span class="guide-kpi__desc">탭 3계층 · 버튼 4크기 · 폼/선택 7종 · 피드백/메뉴/표/단축키 8종 · 진행바/유틸리티 통합.</span>
      </div>
      <div class="guide-kpi">
        <span class="guide-kpi__num">${ICON_NAMES.length} + ${SIGIL_NAMES.length}</span>
        <span class="guide-kpi__label">LAICON 아이콘 레지스트리</span>
        <span class="guide-kpi__desc">Tabler 24×24 단일 스트로크(1.75) UI 아이콘과 D-3 32×32 기하학 문양의 엄격한 분리.</span>
      </div>
    </div>

    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead>
          <tr><th>계층</th><th>책임 영역</th><th>원본 파일</th><th>거버넌스 규칙</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Tier 1 · Foundation</strong></td>
            <td>3계층 색상·타이포·4px 간격·직각 반경·Z-Index·이름 윤곽선·아이콘 레지스트리</td>
            <td><code class="guide-code-inline">dist/ui/ds/tokens.css</code> · <code class="guide-code-inline">dist/ui/scene/icons.mjs</code></td>
            <td>DS 레이어 raw hex / !important / 폐기 테마 블록 0건, <code class="guide-code-inline">@layer ds-tokens</code> 선언</td>
          </tr>
          <tr>
            <td><strong>Tier 2A · Primitives</strong></td>
            <td>Tabs, Button/Group, Stepper/QtyAction, Badge, Chip, KV, Metric, Progress, Currency, Field/Select/Dropdown/Checkbox/Radio/Switch/Range, Card(--parchment), ListRow, Modal, Popover, Empty(--compact/--inline), Skeleton, Pagination, Disclosure, Alert, Toast, Menu, Kbd, Table, SectionHead, Scroll, NameOutline</td>
            <td><code class="guide-code-inline">dist/ui/ds/components.css</code> · <code class="guide-code-inline">dist/ui/ds/primitives.js</code></td>
            <td>전역 높이·색·상태·키보드 계약 강제, <code class="guide-code-inline">shared.js</code>에서 단일 재export</td>
          </tr>
          <tr>
            <td><strong>Tier 2C · Layout</strong> (v2.5)</td>
            <td>창 해부(탭 → 상태 띠 → 본문 → 바닥 띠) · 좌우 분할(장면 + 오른쪽 칸 / 목록 + 상세) · 기준점 허용 목록</td>
            <td><code class="guide-code-inline">[data-ds-window]</code> · <code class="guide-code-inline">[data-ds-split]</code></td>
            <td>창(<code class="guide-code-inline">ds-window</code> 컨테이너) 960px 이상에서만 두 열, 칸이 아닌 직계 자식은 첫 줄 전체</td>
          </tr>
          <tr>
            <td><strong>Tier 2B · Domain</strong></td>
            <td>전역 셸·장면·전투·지도·수첩·보급·뒤뜰·길드·은행·소식/안내·음악 (v2.4 전 화면 완료 · v2.5 레이아웃 · 정보 표시 채택 중)</td>
            <td><code class="guide-code-inline">dist/ui/*.css</code> · <code class="guide-code-inline">dist/ui/*.js</code></td>
            <td><code class="guide-code-inline">tests/design-system-audit.mjs</code> Zero-Lock 상시 검증 (인라인 UI SVG 0 · 비표준 탭 0 · 그림자 별칭 0 · 중괄호 균형)</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="ds-card guide-layout-demo">
      ${dsSectionHead({kicker: 'LAYOUT · v2.5', title: '창 해부 · 좌우 분할 (오른쪽 아래 모서리를 끌어 창 폭을 바꿔 보세요)'})}
      <div class="ds-card__body">
        <div data-ds-window style="resize: horizontal; overflow: auto; width: 100%; max-width: 100%; min-width: 320px; border: 1px solid var(--ds-border-default); padding: var(--ds-space-3)">
          <div class="ds-alert" data-tone="info">안내문은 칸이 아니라서 첫 줄 전체를 씁니다.</div>
          <div data-ds-split="stage-aside" style="--ds-split-stage: minmax(0, 1.4fr)">
            <div class="ds-alert" data-tone="neutral">창 폭 960px 미만이면 장면과 오른쪽 칸이 위아래로 쌓입니다.</div>
            <div data-ds-split-part="main"><div style="min-height: 160px; border: 1px dashed var(--ds-border-strong); display: grid; place-items: center; color: var(--ds-ink-muted)">장면 칸 (main)</div></div>
            <div data-ds-split-part="aside"><div style="min-height: 160px; border: 1px dashed var(--ds-border-accent); display: grid; place-items: center; color: var(--ds-ink-muted)">오른쪽 칸 (aside · 최소 380px)</div></div>
          </div>
          <div data-ds-window-part="footer" style="border-top: 1px solid var(--ds-border-subtle); padding-top: var(--ds-space-2); color: var(--ds-ink-muted); font-size: var(--ds-text-meta)">바닥 띠 (footer)</div>
        </div>
      </div>
    </div>

    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead>
          <tr><th>버전 / 배치</th><th>적용 화면 및 모듈</th><th>핵심 통일 성과</th><th>상태</th></tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>v2.0 · Batch 1~4</strong></td>
            <td>전역 셸, 장면·지도·도감, 수첩·보급·장비, 뒤뜰·길드·음악·소식·산책</td>
            <td>L1/L2/L3 탭 3계층, 버튼 4크기 + 3배치, 폼·페이지네이션·스테퍼 통일, 인라인 UI SVG 0건 달성</td>
            <td>${dsBadge({variant: 'status', tone: 'success', label: '완료', icon: 'check'})}</td>
          </tr>
          <tr>
            <td><strong>v2.1 · Batch 5</strong></td>
            <td><code class="guide-code-inline">d3-theme.css</code> 및 기능 CSS 데드 코드 삭제, 감사 테스트 0-잠금</td>
            <td>중복 레거시 CSS ~560줄 제거, 신규 위반 즉시 실패 Zero-Lock 구축</td>
            <td>${dsBadge({variant: 'status', tone: 'success', label: '잠금됨', icon: 'lock'})}</td>
          </tr>
          <tr>
            <td><strong>v2.2 · 중복 통합</strong></td>
            <td><code class="guide-code-inline">shared.js</code>, 뒤뜰/길드 디오라마, 보급/수첩 가방, 장비, 그림자 토큰</td>
            <td><code class="guide-code-inline">.ds-progress</code> · <code class="guide-code-inline">.ds-empty--compact/--inline</code> · <code class="guide-code-inline">.ds-stepper--auto</code> · <code class="guide-code-inline">.ds-card--parchment</code> · <code class="guide-code-inline">--ds-name-outline</code> 신설, <code class="guide-code-inline">--pn/--gw/--pet</code> 0건 잠금</td>
            <td>${dsBadge({variant: 'status', tone: 'success', label: '잠금됨', icon: 'lock'})}</td>
          </tr>
          <tr>
            <td><strong>v2.3 · 전역 완성</strong></td>
            <td>누락 프리미티브 8종 신설, 전 화면 폼·아이콘·Z-Index·폐기 테마 정비</td>
            <td><code class="guide-code-inline">.ds-disclosure</code> · <code class="guide-code-inline">.ds-alert</code> · <code class="guide-code-inline">.ds-toast</code> · <code class="guide-code-inline">.ds-range</code> · <code class="guide-code-inline">.ds-menu</code> · <code class="guide-code-inline">.ds-kbd</code> · <code class="guide-code-inline">.ds-table</code> · <code class="guide-code-inline">.ds-section-head</code> · <code class="guide-code-inline">.ds-scroll</code> 신설, 금지 평문 기호 LAICON 교체, 퇴역 original/rpg 블록 0건 잠금</td>
            <td>${dsBadge({variant: 'status', tone: 'accent', label: '잠금됨', icon: 'lock'})}</td>
          </tr>
          <tr>
            <td><strong>v2.4 · 독립 감사 후속</strong></td>
            <td>양피지·다홍 대비 재보정, 프리미티브 결함, 메뉴·탭 접근성, 레거시 감축, 화면 이관, 모션·인터렉션</td>
            <td><code class="guide-code-inline">--ds-border-control</code> · <code class="guide-code-inline">dsBindMenus</code> · <code class="guide-code-inline">dsOpenDialog</code> · <code class="guide-code-inline">data-ds-tabs-slide</code> · <code class="guide-code-inline">normalizeCurrencyText</code></td>
            <td>${dsBadge({variant: 'status', tone: 'success', label: '잠금됨', icon: 'lock'})}</td>
          </tr>
          <tr>
            <td><strong>v2.5 · 레이아웃 · 정보 표시</strong></td>
            <td>창 해부 · 좌우 분할 · 기준점 허용 목록, 상태 띠 · 선택 타일 · 행 단추 · 인스펙터 · 보조 설명 · 머리줄 채택, 설정 한 줄 · 검색 · 도구 줄 · 글자 링크 · 처리 중 · 작은 수량 결합 · 주 버튼 하나, 진행 슬롯 · 단계 · 눈금 막대, 확인 대화상자 · 장면 위 표면 · 지도 자리, 글자 하한 11px · 반 픽셀 0 · 스켈레톤 하나로</td>
            <td><code class="guide-code-inline">[data-ds-window]</code> · <code class="guide-code-inline">[data-ds-split]</code> · <code class="guide-code-inline">.ds-status-bar</code> · <code class="guide-code-inline">.ds-tile</code> · <code class="guide-code-inline">.ds-inspector</code> · <code class="guide-code-inline">.ds-list-row--interactive</code> · <code class="guide-code-inline">.ds-hint</code> · <code class="guide-code-inline">.ds-setting-row</code> · <code class="guide-code-inline">.ds-search</code> · <code class="guide-code-inline">.ds-btn--link</code> · <code class="guide-code-inline">.ds-work-slot</code> · <code class="guide-code-inline">.ds-steps</code> · <code class="guide-code-inline">.ds-meter</code> · <code class="guide-code-inline">dsConfirm</code> · <code class="guide-code-inline">data-surface="stage"</code> · <code class="guide-code-inline">.ds-hotspot</code> · <code class="guide-code-inline">--ds-space-0-5/1-5</code></td>
            <td>${dsBadge({variant: 'status', tone: 'accent', label: '최신 v2.5', icon: 'spark'})}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

// =============================================================================
// 2. Foundation Section (Dynamic Live Token Readout)
// =============================================================================
function formatComputedColor(raw) {
  const text = String(raw || '').trim();
  const srgb = text.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/iu);
  if (srgb) {
    const hex = '#' + srgb.slice(1, 4).map(v => Math.max(0, Math.min(255, Math.round(Number(v) * 255))).toString(16).padStart(2, '0')).join('').toUpperCase();
    const alpha = srgb[4] !== undefined ? Number(srgb[4]) : 1;
    return alpha < 0.995 ? `${hex} · ${Math.round(alpha * 100)}%` : hex;
  }
  const rgb = text.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/iu);
  if (rgb) {
    const hex = '#' + rgb.slice(1, 4).map(v => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, '0')).join('').toUpperCase();
    const alpha = rgb[4] !== undefined ? Number(rgb[4]) : 1;
    return alpha < 0.995 ? `${hex} · ${Math.round(alpha * 100)}%` : hex;
  }
  return text || '-';
}

function readTokenHex(probeEl, prop) {
  probeEl.style.color = `var(${prop})`;
  return formatComputedColor(getComputedStyle(probeEl).color);
}

function renderFoundationSection() {
  const el = document.getElementById('foundation');
  const semanticGroups = [
    {
      title: 'Surface & Border Tokens',
      tokens: ['--ds-bg-canvas', '--ds-bg-surface', '--ds-bg-elevated', '--ds-bg-deep', '--ds-border-subtle', '--ds-border-default', '--ds-border-strong', '--ds-border-control', '--ds-border-accent'],
    },
    {
      title: 'Ink & Accent Tokens (7종 포인트 연동)',
      tokens: ['--ds-ink-primary', '--ds-ink-secondary', '--ds-ink-muted', '--ds-ink-on-accent', '--ds-accent-default', '--ds-accent-solid', '--ds-accent-hover', '--ds-accent-ink'],
    },
    {
      title: 'Status · Vitals · Currency · Rarity Tokens',
      tokens: [
        '--ds-status-success', '--ds-status-warning', '--ds-status-danger', '--ds-status-info',
        '--ds-vital-hp', '--ds-vital-mp', '--ds-vital-stamina', '--ds-currency-gold',
        '--ds-rarity-common', '--ds-rarity-uncommon', '--ds-rarity-rare', '--ds-rarity-epic', '--ds-rarity-legendary',
      ],
    },
  ];

  // Probe live computed values for the currently selected surface + accent
  const probe = document.createElement('div');
  probe.dataset.surface = state.surface;
  probe.style.cssText = 'position:fixed;left:-9999px;visibility:hidden;';
  document.body.append(probe);

  const tokenBlocksHTML = semanticGroups.map(group => {
    const cards = group.tokens.map(tok => {
      const hex = readTokenHex(probe, tok);
      return `<div class="guide-token-card">` +
        `<span class="guide-token-chip" style="--token-preview:var(${tok})" aria-hidden="true"></span>` +
        `<div class="guide-token-info"><span class="guide-token-name">${tok}</span><span class="guide-token-val">${h(hex)}</span></div>` +
        `</div>`;
    }).join('');
    return `<div class="guide-stack"><h3 class="guide-subhead">${h(group.title)}</h3><div class="guide-swatch-grid">${cards}</div></div>`;
  }).join('');

  probe.remove();

  // v2.4: 양피지 열은 AA 보정된 --d3-em-pp 기준 (맨 양피지 / 자기 14% 틴트 위 / 짙은 채움 위 밝은 글자).
  const accentRows = [
    ['ember', '노을 주황', '#1B1512', '#FF6E20', '5.99:1', '6.45:1', '#893D12', '5.77 / 4.71', '6.49:1'],
    ['sky', '구름 하늘', '#141619', '#74D4FF', '10.15:1', '10.47:1', '#215A79', '5.68 / 4.66', '6.39:1'],
    ['jade', '숲이끼 비취', '#141917', '#3CC49A', '7.46:1', '7.83:1', '#1E5F49', '5.67 / 4.65', '6.38:1'],
    ['crimson', '연지 다홍', '#191415', '#E85468 · 글자 #EE6A7C · 채움 #C93B50 · 올림 #B5334A', '틴트 위 4.80:1', '4.74 · 올림 5.66:1', '#982D3C', '5.70 / 4.62', '6.41:1'],
    ['violet', '별빛 제비꽃', '#161419', '#A67BF5', '5.54:1', '5.94:1', '#663EA4', '5.67 / 4.64', '6.38:1'],
    ['gold', '꿀빛 노랑', '#191714', '#F7B832', '9.30:1', '10.20:1', '#744D10', '5.66 / 4.66', '6.37:1'],
    ['custom', '직접 고르기', '동적 HSL', state.customHex, '≥ 4.6:1 (틴트 위 포함)', '≥ 4.6:1', '자동 보정', '≥ 5.0 / ≥ 4.6', '≥ 6.0:1'],
  ].map(([id, name, bg, em, c1, c2, pp, c3, c4]) =>
    `<tr><td><strong>${h(name)}</strong> <code class="guide-code-inline">${id}</code>${state.accent === id ? ' ' + dsBadge({variant: 'status', tone: 'accent', label: '적용 중'}) : ''}</td>` +
    `<td><code class="guide-code-inline">${h(bg)}</code></td><td><code class="guide-code-inline">${h(em)}</code></td>` +
    `<td class="ds-num">${h(c1)}</td><td class="ds-num">${h(c2)}</td><td><code class="guide-code-inline">${h(pp)}</code></td><td class="ds-num">${h(c3)}</td><td class="ds-num">${h(c4)}</td></tr>`
  ).join('');

  const typeSpecs = [
    ['Display', '--ds-font-display', '32px / 600 / 1.2', '종문성 · 탑 바깥의 도시', 'font-family:var(--ds-font-display);font-size:var(--ds-text-display);font-weight:600;line-height:1.2;'],
    ['Page Title', '--ds-font-display', '24px / 600 / 1.3', '등반자 수첩과 여정 기록', 'font-family:var(--ds-font-display);font-size:var(--ds-text-page);font-weight:600;line-height:1.3;'],
    ['Panel Title (모달 상단 헤더 전용)', '--ds-font-display', '18px / 600 / 1.35', '뒤뜰 · 현장 수첩 · 길드 창구', 'font-family:var(--ds-font-display);font-size:var(--ds-text-panel);font-weight:600;line-height:1.35;'],
    ['Section Title (모달 본문)', '--ds-font-ui', '15px / 600 / 1.35', '숙성 · 압착 · 직조대 · 목장 편의 증축', 'font-family:var(--ds-font-ui);font-size:15px;font-weight:600;line-height:1.35;'],
    ['Card / Item Title (모달 본문)', '--ds-font-ui', '13.5px / 600 / 1.35', '쿠앤크 · 용알 호박 공예품 · 자동 여물통 설비', 'font-family:var(--ds-font-ui);font-size:13.5px;font-weight:600;line-height:1.35;'],
    ['Body', '--ds-font-ui', '13px / 400 / 1.6', '오래된 종루 너머로 붉은 노을이 깔리며 탑문이 천천히 열린다.', 'font-family:var(--ds-font-ui);font-size:var(--ds-text-body);font-weight:400;line-height:1.6;'],
    ['UI Label', '--ds-font-ui', '12px / 600 / 1.35', '가방 열기 · 동행 수락 · 전체 보기', 'font-family:var(--ds-font-ui);font-size:var(--ds-text-label);font-weight:600;line-height:1.35;'],
    ['Meta', '--ds-font-ui', '11px / 500 / 1.4', '14일차 (수) · 저녁 · 안개 · 미확인 3건', 'font-family:var(--ds-font-ui);font-size:var(--ds-text-meta);font-weight:500;line-height:1.4;color:var(--ds-ink-muted);'],
    ['Numeric / Currency (모달·UI)', '--ds-font-ui (tabular-nums)', '13px / 600 / tabular-nums', '금 0 · 은 14 · 동 40 · 개당 동 90 · HP 72/100', 'font-family:var(--ds-font-ui);font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;line-height:1.2;'],
  ].map(([role, family, spec, sample, style]) =>
    `<tr><td><strong>${h(role)}</strong><br><code class="guide-code-inline">${h(family)}</code></td><td class="ds-num">${h(spec)}</td><td><span style="${style}">${h(sample)}</span></td></tr>`
  ).join('');

  // v2.5: 반 칸 단계 0-5(2px) · 1-5(6px)는 배지 안쪽 · 촘촘한 묶음 간격 전용.
  const spacingHTML = ['0-5', 1, '1-5', 2, 3, 4, 5, 6, 7, 8].map(n => {
    const px = typeof n === 'number' ? n * 4 : Number(String(n).replace('-', '.')) * 4;
    return `<div class="guide-space-row"><code class="guide-code-inline">--ds-space-${n}</code><span class="ds-num">${px}px</span><div class="guide-space-bar" style="--bar-w:${px * 4}px"></div></div>`;
  }).join('');

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">02 · Foundation</span>
      <h2 id="sec-foundation">3계층 디자인 토큰 · 타이포 · 간격</h2>
      <p class="guide-sec-desc">
        모든 색상은 <strong>Primitive → Semantic → Component</strong> 3단계를 거칩니다.
        컨테이너에 <code class="guide-code-inline">data-surface="parchment"</code>를 선언하면 하위 모든 텍스트·테두리·포인트·상태·레어리티 색상이 WCAG AA(≥ 4.5:1)로 자동 전환됩니다.
        v2.4부터 양피지 위 포인트는 짙은 종이 포인트 한 색이 글자·채움·포커스를 모두 맡고(채움 위 글자는 밝은 종이색), 양피지 안의 <code class="guide-code-inline">data-surface="dark"</code>는 다크 크롬으로 되돌아갑니다. 7종 × 3표면 대비는 <code class="guide-code-inline">tests/design-system-audit.mjs</code>가 매 실행 계산해 잠급니다.
      </p>
    </header>

    ${stageWrap('실시간 시맨틱 토큰 팔레트', `현재 포인트: ${state.accent}`, `<div class="guide-stack">${tokenBlocksHTML}</div>`)}

    <h3 class="guide-subhead">7종 포인트 컬러 × 이중 표면 WCAG AA 명도 대비 매핑표</h3>
    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead><tr><th>포인트 테마</th><th>다크 바탕</th><th>다크 포인트</th><th>다크 대비 (em/g1)</th><th>버튼 대비 (on/solid)</th><th>양피지 종이 포인트</th><th>양피지 대비 (맨 종이 / 틴트 위)</th><th>양피지 채움 위 글자</th></tr></thead>
        <tbody>${accentRows}</tbody>
      </table>
    </div>

    <div class="guide-grid-2">
      <div>
        <h3 class="guide-subhead">Typography Scale (Paperlogy · Eulyoo1945 · Playfair Display)</h3>
        <div class="guide-table-wrap" style="margin-top:8px">
          <table class="guide-table">
            <thead><tr><th>역할</th><th>크기 / 굵기 / 행간</th><th>실제 렌더링</th></tr></thead>
            <tbody>${typeSpecs}</tbody>
          </table>
        </div>
      </div>
      <div class="guide-stack">
        <div>
          <h3 class="guide-subhead">4px 기반 간격 스케일 (--ds-space-0-5 ~ 8)</h3>
          <div class="ds-card" style="margin-top:8px"><div class="guide-space-list">${spacingHTML}</div></div>
        </div>
        <div>
          <h3 class="guide-subhead">Radius &amp; Z-Index 레이어 규격</h3>
          <div class="guide-table-wrap" style="margin-top:8px">
            <table class="guide-table">
              <thead><tr><th>구분</th><th>토큰 및 수치</th><th>적용 규칙</th></tr></thead>
              <tbody>
                <tr><td><strong>D-3 직각 크롬</strong></td><td><code class="guide-code-inline">--ds-control-radius: 0px</code></td><td>버튼, 탭, 입력창, 카드, 모달, 배지, 칩, 슬라이더 기본값</td></tr>
                <tr><td><strong>원형 예외</strong></td><td><code class="guide-code-inline">--ds-radius-pill: 999px</code></td><td>오직 <code class="guide-code-inline">ds-badge--dot</code> 및 원형 아바타(<code class="guide-code-inline">.ds-thumb--circle</code>)만 허용</td></tr>
                <tr><td><strong>Z-Index (--ds-z-*)</strong></td><td class="ds-num">base 0 · sticky 100 · topbar 200 · dropdown 400 · drawer 600 · modal 800 · popover 1000 · toast 1200 · tooltip 1400</td><td>모든 오버레이는 <code class="guide-code-inline">--ds-z-*</code> 토큰만 사용 (임의 숫자 금지 · 500 이상 숫자는 감사 테스트가 막는다. 장면 안 스프라이트 겹침처럼 한 무대 안의 지역 순서만 작은 숫자 허용)</td></tr>
                <tr><td><strong>이름표 윤곽선</strong></td><td><code class="guide-code-inline">--ds-name-outline</code> · <code class="guide-code-inline">.ds-name-outline</code></td><td>552×336 픽셀 맵 이름표 2px 검은 외곽선 단일 토큰</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <h3 class="guide-subhead">박스 &amp; 보더 계층 규칙 (Container Depth 0–3 · 최대 2단 보더)</h3>
    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead><tr><th>깊이 (Depth)</th><th>대상 컨테이너</th><th>보더 규칙</th><th>최소 내부 패딩</th></tr></thead>
        <tbody>
          <tr><td><strong>Depth 0 · Shell</strong></td><td>모달 창(<code class="guide-code-inline">.play-window</code>, <code class="guide-code-inline">#map-dialog</code>), 등반자 수첩</td><td>외곽 1px + 상단 2px 포인트 바</td><td>본문 <code class="guide-code-inline">0 24px 24px</code> (최상단 L2 탭 <code class="guide-code-inline">-24px</code> 풀폭)</td></tr>
          <tr><td><strong>Depth 1 · Section</strong></td><td>서브탭 패널(<code class="guide-code-inline">.yard-pet-subpanel</code>), 섹션 묶음</td><td><strong>4면 외곽 보더 금지</strong> (1px 구분선과 여백만 사용)</td><td>좌우 <code class="guide-code-inline">0</code>, 상단 <code class="guide-code-inline">12~16px</code></td></tr>
          <tr><td><strong>Depth 2 · Card / Row</strong></td><td>개별 카드·목록 행(<code class="guide-code-inline">.ds-card</code>, <code class="guide-code-inline">.ranch-row</code>, <code class="guide-code-inline">.yard-upg-row</code>)</td><td>단일 1px 보더 + <strong>투명 배경(어두운 검정 채우기 금지)</strong> · 우측 주 액션 버튼은 포인트 컬러 통일</td><td>행 최소 <strong>8px 10px</strong>, 카드 최소 <strong>12px 16px</strong> (<code class="guide-code-inline">0px</code> 금지)</td></tr>
          <tr><td><strong>Depth 3 · Atomic</strong></td><td>카드 내부 버튼·배지·입력창·아이콘</td><td>컨트롤만 1px 보더 (장식 아이콘 박스 중복 보더 금지)</td><td>각 프리미티브 고정 높이·패딩 준수</td></tr>
        </tbody>
      </table>
    </div>
  `;
}

// =============================================================================
// 3. Iconography Section (LAICON 3-Category Separation)
// =============================================================================
function renderIconographySection() {
  const el = document.getElementById('iconography');
  const categoryLabels = [
    ['all', '전체'],
    ['navigation', '탐색'],
    ['actions', '액션'],
    ['status', '상태'],
    ['media', '미디어'],
    ['editor', '편집'],
    ['world', '세계·날씨'],
    ['rpg', 'RPG 도메인'],
  ];

  const pool = state.iconCategory === 'all' ? ICON_NAMES : (ICON_CATEGORIES[state.iconCategory] || []);
  const q = state.iconQuery.trim().toLowerCase();
  const filtered = q ? pool.filter(name => name.includes(q)) : pool;

  const iconGrid = filtered.length
    ? `<div class="guide-icon-grid">${filtered.map(name => {
        const isSolid = SOLID_ICON_NAMES.includes(name);
        return `<button type="button" class="guide-icon-tile" data-act="copy-icon" data-id="${h(name)}" title="클릭해 dsIcon('${h(name)}') 복사">` +
          dsIcon(name, {size: state.iconSize}) +
          `<span class="guide-icon-tile__name">${h(name)}${isSolid ? ' ●' : ''}</span>` +
          `</button>`;
      }).join('')}</div>`
    : dsEmpty({iconName: 'search', title: '일치하는 시스템 아이콘이 없어', description: `"${state.iconQuery}" 검색어와 맞는 등록 아이콘이 없습니다.`});

  const sigilGrid = `<div class="guide-icon-grid">${SIGIL_NAMES.map(name =>
    `<div class="guide-icon-tile" style="cursor:default">${dsSigil(name, {size: 'lg'})}<span class="guide-icon-tile__name">sigil('${h(name)}')</span></div>`
  ).join('')}</div>`;

  const thumbDemo = `
    <div class="guide-stack">
      <div class="guide-row">
        ${['xs', 'sm', 'md', 'lg', 'xl'].map(size =>
          `<div style="display:flex;flex-direction:column;align-items:center;gap:6px">` +
          dsThumb({src: './assets/portraits/npc-01.webp', alt: '인물 초상화', size, variant: 'portrait'}) +
          `<code class="guide-code-inline">${size}</code></div>`
        ).join('')}
      </div>
      <div class="guide-row">
        ${dsEntity({name: '단비 (인물 초상화)', meta: 'portrait · object-position 50% 18%', thumb: {src: './assets/portraits/npc-02.webp', alt: '단비', size: 'md', variant: 'portrait'}})}
        ${dsEntity({name: '노을쇠 장검 (아이템)', meta: 'item · contain + 3px padding', thumb: {src: './assets/equipment/item102.png', alt: '장검', size: 'md', variant: 'item'}})}
        ${dsEntity({name: '고양이 밥그릇 (픽셀아트)', meta: 'pixel · pixelated 32px (16×2)', thumb: {src: './assets/cats/props/cat-bowl.png', alt: '밥그릇', size: 'sm', variant: 'pixel'}})}
      </div>
    </div>
  `;

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">03 · Iconography (LAICON)</span>
      <h2 id="sec-iconography">3분류 아이콘 규격 · System / Sigil / Artwork</h2>
      <p class="guide-sec-desc">
        모든 UI 아이콘은 <code class="guide-code-inline">dist/ui/scene/icons.mjs</code> 단일 레지스트리(Tabler 24×24, 패딩 2px, <code class="guide-code-inline">--ds-icon-stroke: 1.75</code>)를 통해 <code class="guide-code-inline">dsIcon()</code>으로만 렌더링합니다.
        기능 JS/HTML 내 인라인 <code class="guide-code-inline">&lt;svg&gt;</code> 직접 작성 및 OS 이모지(<code class="guide-code-inline">🔒📍⚖♥★</code>) 혼용을 금지합니다.
      </p>
    </header>

    ${stageWrap(
      `분류 ① · System UI Icons (${filtered.length} / ${ICON_NAMES.length}종)`,
      `24×24 · stroke-width 1.75 · ● = Solid 허용 예외 9종 · 클릭 시 호출 코드 복사`,
      `<div class="guide-stack">
        <div class="guide-icon-controls">
          ${dsChipGroup({
            label: '아이콘 분류 필터',
            size: 'sm',
            chips: categoryLabels.map(([id, label]) => ({
              label,
              id,
              action: 'icon-cat',
              pressed: state.iconCategory === id,
              count: id === 'all' ? ICON_NAMES.length : (ICON_CATEGORIES[id]?.length || 0),
            })),
          })}
          <div class="guide-row">
            <input type="search" class="ds-input ds-input--sm" id="guide-icon-search" value="${h(state.iconQuery)}" placeholder="아이콘 이름 검색 (예: sword, lock)" style="width:210px" aria-label="아이콘 검색">
            ${dsTabs({
              id: 'icon-size-tabs',
              label: '아이콘 크기 미리보기',
              tier: 'segmented',
              action: 'icon-size',
              value: state.iconSize,
              items: [['xs', '14'], ['sm', '16'], ['md', '18'], ['lg', '20'], ['xl', '24']],
            })}
          </div>
        </div>
        <div id="guide-icon-grid-host">${iconGrid}</div>
      </div>`
    )}

    ${stageWrap(
      `분류 ② · D-3 Geometric Sigils (${SIGIL_NAMES.length}종)`,
      '32×32 · stroke-width 1.25 · 장면 선택지 / 팝업 헤더 / 메뉴 레일 전용 (System Icon과 혼용 금지)',
      sigilGrid
    )}

    ${stageWrap(
      '분류 ③ · Domain Artwork & Sprites (.ds-thumb)',
      'xs(24) / sm(32) / md(44) / lg(64) / xl(96) · 픽셀아트는 16px 정수배 + pixelated 고정',
      thumbDemo
    )}

    ${snippetBox('Iconography 호출 스니펫 (JS)', `import {dsIcon, dsSigil, dsThumb} from './shared.js';

// 1. System UI Icon (xs:14 / sm:16 / md:18 / lg:20 / xl:24)
const btnIcon = dsIcon('sword', {size: 'sm'});

// 2. D-3 Geometric Sigil (장면 선택지 · 팝업 헤더 · 메뉴 레일 한정)
const headerMark = dsSigil('quest', {size: 'sm'});

// 3. Domain Artwork Thumbnail (portrait / item / pixel)
const avatar = dsThumb({src: './assets/portraits/npc-01.webp', alt: '단비', size: 'md', variant: 'portrait'});`)}
  `;
}

// =============================================================================
// 4. Tabs Section (3 Tiers + Keyboard Nav + Spec)
// =============================================================================
function renderTabsSection() {
  const el = document.getElementById('tabs');

  const primaryCopy = {
    status: 'L1 Primary 탭(48px) — 등반자 수첩·뒤뜰 등 최상위 영역을 전환합니다. 활성 시 1차 텍스트와 하단 2px 포인트 언더라인으로 명확한 위치를 표시합니다.',
    bonds: '인연과 동행 목록 영역입니다. 키보드 ← / → / Home / End 키로 탭을 이동할 수 있습니다.',
    quests: '수락한 의뢰와 완료된 여정 기록을 모아 봅니다.',
    mail: '미확인 편지 유무는 ds-badge--dot(6px 원형)으로 표시합니다.',
    gear: '장착한 무기와 방어구, 마력석 슬롯을 관리합니다.',
  };

  const panelFixedCopy = {
    quest: '2~4개 패널 탭은 data-layout="fixed"(1fr 균등 폭)를 강제해 항목 길이에 관계없이 안정된 격자를 유지합니다.',
    shop: '준비실 상점 탭입니다. 카운트 배지(ds-badge--count)는 18px 직각 숫자 표식을 사용합니다.',
    bag: '가방 탭입니다. 다크 크롬과 양피지 표면 어디에서나 동일한 40px 높이와 활성 규칙이 유지됩니다.',
  };

  const panelScrollCopy = {
    garden: '5개 이상 탭은 data-layout="scrollable"로 전환되어 2줄 꺾임 없이 한 줄 가로 스크롤을 유지합니다.',
    pets: '멍냥이 방 영역입니다. 새 알림이 있을 때 dot 배지가 붙습니다.',
    ranch: '목장 영역입니다.',
    kitchen: '주방 요리 영역입니다.',
    lab: '공방 연구 영역입니다.',
    annex: '별채 꾸미기 영역입니다.',
  };

  const segCopy = {
    map: 'L3 Segmented 탭(32px) — 지도/목록, 수리/분해 등 2~4개 컴팩트 뷰 모드 전환에 사용합니다.',
    list: '목록 보기 모드로 전환되었습니다. 활성 항목은 --ds-accent-solid 채움 + --ds-ink-on-accent로 높은 대비를 제공합니다.',
  };

  const body = `
    <div class="guide-stack">
      <div>
        <h3 class="guide-subhead" style="margin-top:0">L1 · Primary Tabs (<code class="guide-code-inline">.ds-tabs--primary</code> · 48px)</h3>
        <div style="margin-top:8px">
          ${dsTabs({
            id: 'demo-tabs-l1',
            label: 'L1 기본 탭 예시',
            tier: 'primary',
            slide: true,
            action: 'demo-tab-l1',
            value: state.primaryTab,
            items: [
              {id: 'status', label: '상태', icon: 'notebook'},
              {id: 'bonds', label: '인연', icon: 'users', count: 4},
              {id: 'quests', label: '의뢰', icon: 'bookmarks'},
              {id: 'mail', label: '편지함', icon: 'chat', dot: true},
              {id: 'gear', label: '장비', icon: 'shield'},
            ],
          })}
          <div class="guide-demo-tabpanel" role="tabpanel" id="demo-tabs-l1-panel-${h(state.primaryTab)}" aria-labelledby="demo-tabs-l1-tab-${h(state.primaryTab)}">${h(primaryCopy[state.primaryTab])}</div>
        </div>
      </div>

      <div class="guide-grid-2">
        <div>
          <h3 class="guide-subhead" style="margin-top:0">L2 · Panel Fixed (2~4개 균등 폭 · 40px)</h3>
          <div style="margin-top:8px">
            ${dsTabs({
              id: 'demo-tabs-l2-fixed',
              label: 'L2 고정 패널 탭 예시',
              tier: 'panel',
              layout: 'fixed',
              action: 'demo-tab-l2-fixed',
              value: state.panelFixedTab,
              items: [
                {id: 'quest', label: '의뢰', icon: 'bookmarks', count: 2},
                {id: 'shop', label: '상점', icon: 'coins'},
                {id: 'bag', label: '가방', icon: 'package', count: 14},
              ],
            })}
            <div class="guide-demo-tabpanel" role="tabpanel" id="demo-tabs-l2-fixed-panel-${h(state.panelFixedTab)}" aria-labelledby="demo-tabs-l2-fixed-tab-${h(state.panelFixedTab)}">${h(panelFixedCopy[state.panelFixedTab])}</div>
          </div>
        </div>

        <div>
          <h3 class="guide-subhead" style="margin-top:0">L2 · Panel Scrollable (5개 이상 · 40px)</h3>
          <div style="margin-top:8px">
            ${dsTabs({
              id: 'demo-tabs-l2-scroll',
              label: 'L2 스크롤 패널 탭 예시',
              tier: 'panel',
              slide: true,
              layout: 'scrollable',
              action: 'demo-tab-l2-scroll',
              value: state.panelScrollTab,
              items: [
                {id: 'garden', label: '텃밭'},
                {id: 'pets', label: '멍냥이', dot: true},
                {id: 'ranch', label: '목장'},
                {id: 'kitchen', label: '주방', count: 3},
                {id: 'lab', label: '공방'},
                {id: 'annex', label: '별채', disabled: true},
              ],
            })}
            <div class="guide-demo-tabpanel" role="tabpanel" id="demo-tabs-l2-scroll-panel-${h(state.panelScrollTab)}" aria-labelledby="demo-tabs-l2-scroll-tab-${h(state.panelScrollTab)}">${h(panelScrollCopy[state.panelScrollTab])}</div>
          </div>
        </div>
      </div>

      <div>
        <h3 class="guide-subhead" style="margin-top:0">L3 · Segmented Control (<code class="guide-code-inline">.ds-tabs--segmented</code> · 32px)</h3>
        <div class="guide-row" style="margin-top:8px">
          ${dsTabs({
            id: 'demo-tabs-l3',
            label: '뷰 모드 전환',
            tier: 'segmented',
            action: 'demo-tab-l3',
            value: state.segmentedTab,
            items: [
              {id: 'map', label: '지도 보기', icon: 'compass'},
              {id: 'list', label: '목록 보기', icon: 'list-details'},
            ],
          })}
          <span id="guide-seg-copy" style="color:var(--ds-ink-secondary);font-size:12px">${h(segCopy[state.segmentedTab])}</span>
        </div>
      </div>
    </div>
  `;

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">04 · Tabs</span>
      <h2 id="sec-tabs">탭 (Tabs) — 3계층 전역 통일 계약</h2>
      <p class="guide-sec-desc">
        같은 계층의 탭은 사이트 전역 어느 창에서나 100% 동일한 높이·표면·활성 인디케이터 색상을 사용합니다.
        탭에 초점을 두고 <kbd>←</kbd> <kbd>→</kbd> <kbd>Home</kbd> <kbd>End</kbd> 키로 탐색을 테스트해 보세요 (비활성 탭 자동 건너뜀).
      </p>
    </header>

    ${stageWrap('인터랙티브 탭 3계층 라이브 데모', 'role="tablist" / aria-selected / roving tabindex', body)}

    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead><tr><th>계층</th><th>높이</th><th>폭 정책</th><th>활성 표현</th><th>실제 적용 화면</th></tr></thead>
        <tbody>
          <tr><td><code class="guide-code-inline">ds-tabs--primary</code> (L1)</td><td class="ds-num"><strong>48px</strong></td><td>좌측 정렬 (비활성 밑선 없음, 로마숫자 전용)</td><td>1차 텍스트(700) + 하단 2px <code class="guide-code-inline">--ds-accent-default</code></td><td>등반자 수첩 4쪽 (<code class="guide-code-inline">.cb-tabs</code>)</td></tr>
          <tr><td><code class="guide-code-inline">ds-tabs--panel</code> (L2 Fixed)</td><td class="ds-num"><strong>40px</strong></td><td>2~4 fixed(1fr) · 모달 최상단 풀폭(<code class="guide-code-inline">-24px</code>) · 로마숫자 금지</td><td>비활성 <code class="guide-code-inline">transparent</code> / 활성 <code class="guide-code-inline">--ds-accent-ink</code> + soft + 2px 밑줄</td><td>보급(<code class="guide-code-inline">.kit-tabs</code>), 길드(<code class="guide-code-inline">.guild-tabs</code>), 일지, 소식, 설정, 서브탭</td></tr>
          <tr><td><code class="guide-code-inline">ds-tabs--panel</code> (L2 Scroll)</td><td class="ds-num"><strong>40px</strong></td><td>5+ scrollable · 모달 최상단 풀폭(<code class="guide-code-inline">-24px</code>) · 18px <code class="guide-code-inline">.ds-badge--count</code></td><td>비활성 <code class="guide-code-inline">transparent</code> / 활성 <code class="guide-code-inline">--ds-accent-ink</code> + soft + 2px 밑줄</td><td>뒤뜰 8탭(<code class="guide-code-inline">.yard-tabs</code>), 안내 센터(<code class="guide-code-inline">.nc-cats</code>), 목장 10종, 편집 5탭</td></tr>
          <tr><td><code class="guide-code-inline">ds-tabs--segmented</code> (L3)</td><td class="ds-num"><strong>32px</strong></td><td>2~4 fixed(1fr)</td><td><code class="guide-code-inline">--ds-accent-solid</code> 채움 + <code class="guide-code-inline">--ds-ink-on-accent</code></td><td>지도/목록(<code class="guide-code-inline">.floor-map__tabs</code>), 대장간 모드, 가방 보기 전환</td></tr>
        </tbody>
      </table>
    </div>

    ${snippetBox('Tabs 호출 스니펫 (JS)', `import {dsTabs, dsTabsKeydown} from './shared.js';

// L2 패널 탭 (2~4개는 자동 fixed 균등 폭, 5개 이상은 자동 scrollable)
container.innerHTML = dsTabs({
  id: 'field-kit',
  label: '현장 수첩',
  tier: 'panel', // 'primary' | 'panel' | 'segmented'
  action: 'field-tab',
  value: 'shop',
  items: [
    {id: 'quest', label: '의뢰', icon: 'bookmarks', count: 2},
    {id: 'shop', label: '상점', icon: 'coins'},
    {id: 'bag', label: '가방', icon: 'package', dot: true},
  ],
});
container.addEventListener('keydown', dsTabsKeydown);`)}
  `;
}

// =============================================================================
// 5. Buttons & Button Groups Section
// =============================================================================
function renderButtonsSection() {
  const el = document.getElementById('buttons');

  const variants = [
    ['primary', '주 행동 (Primary)', 'check'],
    ['secondary', '보조 (Secondary)', 'book'],
    ['ghost', '고스트 (Ghost)', 'refresh'],
    ['danger', '파괴적 (Danger)', 'trash'],
    ['icon', '아이콘 (Icon)', 'settings'],
  ];

  const matrixRows = ['lg', 'md', 'sm', 'xs'].map(size => {
    const px = {lg: '44px', md: '36px', sm: '30px', xs: '24px'}[size];
    return `<div class="guide-row">` +
      `<span style="width:68px;color:var(--ds-ink-muted);font-size:11px" class="ds-num"><strong>${size}</strong> (${px})</span>` +
      variants.map(([variant, label, icon]) =>
        dsButton({
          label: variant === 'icon' ? '' : label.split(' ')[0],
          ariaLabel: variant === 'icon' ? `${size} 설정 버튼` : '',
          variant,
          size,
          icon,
          action: 'demo-btn-click',
          id: `${variant}-${size}`,
        })
      ).join('') +
      `</div>`;
  }).join('');

  const statesHTML = `
    <div class="guide-state-matrix">
      <div class="guide-state-cell">${dsButton({label: '기본', variant: 'primary', size: 'md'})}<small>Default</small></div>
      <div class="guide-state-cell">${dsButton({label: '호버', variant: 'primary', size: 'md', className: 'is-sim-hover'})}<small>Hover</small></div>
      <div class="guide-state-cell">${dsButton({label: '누름', variant: 'primary', size: 'md', className: 'is-sim-active'})}<small>Active</small></div>
      <div class="guide-state-cell">${dsButton({label: '초점', variant: 'secondary', size: 'md', className: 'is-sim-focus'})}<small>Focus-visible</small></div>
      <div class="guide-state-cell">${dsButton({label: '선택됨', variant: 'secondary', size: 'md', pressed: true, icon: 'check'})}<small>Selected</small></div>
      <div class="guide-state-cell">${dsButton({label: '비활성', variant: 'primary', size: 'md', disabled: true})}<small>Disabled</small></div>
    </div>
  `;

  const groupButtons = state.btnGroupLayout === 'hug'
    ? [
        {label: '초기화', variant: 'ghost', icon: 'refresh', action: 'demo-btn-click', id: 'hug-reset'},
        {label: '취소', variant: 'secondary', action: 'demo-btn-click', id: 'hug-cancel'},
        {label: '저장하기', variant: 'primary', icon: 'check', action: 'demo-btn-click', id: 'hug-save'},
      ]
    : [
        {label: '취소', variant: 'secondary', action: 'demo-btn-click', id: 'pair-cancel'},
        {label: '거처에서 하룻밤 쉬기 · 무료', variant: 'primary', icon: 'moon', action: 'demo-btn-click', id: 'pair-confirm'},
      ];

  const playground = `
    <div class="guide-stack">
      <div class="guide-row" style="justify-content:space-between">
        <div class="guide-row">
          <span style="font-size:12px;color:var(--ds-ink-muted)">그룹 레이아웃:</span>
          ${dsTabs({
            id: 'btn-group-layout-tabs',
            label: '버튼 그룹 레이아웃',
            tier: 'segmented',
            action: 'btn-group-layout',
            value: state.btnGroupLayout,
            items: [['equal', 'equal (1:1)'], ['primary-wide', 'primary-wide (1:2)'], ['hug', 'hug (인라인)']],
          })}
        </div>
        <div class="guide-row">
          <span style="font-size:12px;color:var(--ds-ink-muted)">크기 통일:</span>
          ${dsTabs({
            id: 'btn-group-size-tabs',
            label: '버튼 그룹 크기',
            tier: 'segmented',
            action: 'btn-group-size',
            value: state.btnGroupSize,
            items: [['lg', 'lg 44'], ['md', 'md 36'], ['sm', 'sm 30'], ['xs', 'xs 24']],
          })}
        </div>
      </div>

      <div class="ds-card">
        <div class="ds-card__header">
          <span class="ds-card__kicker">인접 버튼 페어링 미리보기 · 좌(보조/취소) ↔ 우(주 행동)</span>
        </div>
        <div class="ds-card__body">
          텍스트 길이가 크게 달라도 <code class="guide-code-inline">ds-btn-group</code> 안에서 높이와 폭 배분이 계약대로 정렬됩니다.
        </div>
        <div class="ds-card__footer" id="guide-btn-group-preview">
          ${dsButtonGroup({
            layout: state.btnGroupLayout,
            size: state.btnGroupSize,
            align: state.btnGroupLayout === 'hug' ? 'end' : '',
            label: '확인 및 취소',
            buttons: groupButtons,
          })}
        </div>
      </div>
    </div>
  `;

  const shopDemoUnitBase = 160;
  const shopDemoUnitPrice = 128;
  const shopDemoQty = Math.max(1, Math.min(10, Math.floor(state.shopDemoQty || 1)));

  const stepperShowcase = `
    <div class="guide-grid-2">
      <div class="ds-card">
        <div class="ds-card__header">
          <span class="ds-card__kicker">NUMERIC STEPPER · .ds-stepper (3 Sizes &amp; Boundary States)</span>
        </div>
        <div class="ds-card__body">
          <div class="guide-stack" style="gap:10px">
            <div class="guide-row" style="justify-content:space-between">
              <span style="color:var(--ds-ink-muted);font-size:12px" class="ds-num"><strong>lg</strong> (44px) · 범위 1~99</span>
              ${dsStepper({value: 3, min: 1, max: 99, size: 'lg', label: '대형 수량 예시'})}
            </div>
            <div class="guide-row" style="justify-content:space-between">
              <span style="color:var(--ds-ink-muted);font-size:12px" class="ds-num"><strong>md</strong> (36px) · 최대치(4/4)</span>
              ${dsStepper({value: 4, min: 1, max: 4, size: 'md', label: '기본 수량 최대치 예시'})}
            </div>
            <div class="guide-row" style="justify-content:space-between">
              <span style="color:var(--ds-ink-muted);font-size:12px" class="ds-num"><strong>sm</strong> (30px) · 최소치(1/10)</span>
              ${dsStepper({value: 1, min: 1, max: 10, size: 'sm', label: '소형 수량 최소치 예시'})}
            </div>
            <div class="guide-row" style="justify-content:space-between">
              <span style="color:var(--ds-ink-muted);font-size:12px" class="ds-num"><strong>disabled</strong> · 구매 불가</span>
              ${dsStepper({value: 1, min: 1, max: 1, size: 'md', disabled: true, label: '비활성 수량 예시'})}
            </div>
          </div>
        </div>
        <div class="ds-card__footer" style="font-size:11.5px;color:var(--ds-ink-muted)">
          가운데 숫자를 클릭하면 직접 입력(숫자 키·↑/↓·Enter)이 가능하며, min/max 경계에서는 해당 방향 버튼이 자동 비활성화됩니다.
        </div>
      </div>

      <div class="ds-card" id="guide-shop-qty-demo" data-unit-price="${shopDemoUnitPrice}" data-unit-base="${shopDemoUnitBase}">
        <div class="ds-card__header">
          <span class="ds-card__kicker">LIVE DEMO · .ds-qty-action (상점 수량 토글 구매 버튼)</span>
        </div>
        <div class="ds-card__body">
          <div class="guide-stack" style="gap:10px">
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px">
              <div>
                <strong style="font-size:14px;font-weight:600;color:var(--ds-ink-primary)">오로라 수정구</strong>
                <div style="font-size:11.5px;color:var(--ds-ink-muted)">장비 · 무기 · 수정구 · 최대 10개 구매 가능</div>
              </div>
              <span class="ds-badge ds-badge--status" data-tone="accent">단골 -20%</span>
            </div>
            <div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--ds-border-subtle)">
              <span style="font-size:12px;color:var(--ds-ink-secondary)">보유 <strong class="ds-num">0</strong>개</span>
              <span id="guide-shop-qty-price" style="display:inline-flex;align-items:baseline;gap:6px">
                <s class="ds-num" style="color:var(--ds-ink-muted);font-size:12px">${h(formatCompactMoney(shopDemoUnitBase * shopDemoQty))}</s>
                ${renderMoney(shopDemoUnitPrice * shopDemoQty)}
              </span>
            </div>
          </div>
        </div>
        <div class="ds-card__footer">
          ${dsQtyAction({
            size: 'md',
            stepper: {
              id: 'guide-shop-stepper',
              value: shopDemoQty,
              min: 1,
              max: 10,
              label: '오로라 수정구 구매 수량',
              inputLabel: '오로라 수정구 구매 수량 직접 입력',
            },
            button: {
              label: `${shopDemoQty}개 구매`,
              variant: 'primary',
              action: 'demo-shop-buy',
              id: 'aurora-orb',
              attrs: `data-quantity="${shopDemoQty}"`,
            },
          })}
        </div>
      </div>
    </div>
  `;

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">05 · Buttons &amp; Groups</span>
      <h2 id="sec-buttons">버튼 · 인접 버튼 그룹 · 수량 구매 토글 계약</h2>
      <p class="guide-sec-desc">
        5종 강조 계층(<code class="guide-code-inline">primary / secondary / ghost / danger / icon</code>)과
        4단계 고정 높이(<code class="guide-code-inline">lg 44 / md 36 / sm 30 / xs 24</code>)를 사용합니다.
        같은 행에 붙은 버튼은 반드시 동일한 <code class="guide-code-inline">size</code>를 쓰며, 모달 하단은 항상 <strong>좌: 취소/보조 · 우: 확인/실행</strong> 순서를 고정합니다.
        상점의 다수량 구매는 5개/1개 분할 대신 <code class="guide-code-inline">.ds-stepper</code>와 주 구매 버튼을 결합한 <code class="guide-code-inline">.ds-qty-action</code> 패턴을 사용합니다.
      </p>
    </header>

    ${stageWrap('5 Variants × 4 Fixed Heights', '텍스트 길이·아이콘 유무와 무관한 고정 높이 & 자동 아이콘 매칭', `<div class="guide-stack">${matrixRows}</div>`)}
    ${stageWrap('6 Interactive States', 'Default / Hover / Active / Focus-visible / Selected / Disabled', statesHTML)}
    ${stageWrap('Button Group Playground (.ds-btn-group)', 'equal · primary-wide · hug 3종 정책 실시간 전환', playground)}
    ${stageWrap('Quantity Stepper & Purchase Action (.ds-stepper · .ds-qty-action)', '좌/우 증감 버튼 + 중앙 직접 숫자 입력 + 동일 높이 구매 버튼 결합', stepperShowcase)}

    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead><tr><th>Size</th><th>고정 높이</th><th>좌우 패딩</th><th>최소 폭</th><th>글꼴</th><th>자동 매칭 아이콘</th></tr></thead>
        <tbody>
          <tr><td><code class="guide-code-inline">lg</code></td><td class="ds-num"><strong>44px</strong></td><td class="ds-num">20px</td><td class="ds-num">96px</td><td>14px / 700</td><td><code class="guide-code-inline">lg (20px)</code></td></tr>
          <tr><td><code class="guide-code-inline">md</code> (기본)</td><td class="ds-num"><strong>36px</strong></td><td class="ds-num">14px</td><td class="ds-num">76px</td><td>13px / 600</td><td><code class="guide-code-inline">sm (16px)</code></td></tr>
          <tr><td><code class="guide-code-inline">sm</code></td><td class="ds-num"><strong>30px</strong></td><td class="ds-num">10px</td><td class="ds-num">60px</td><td>12px / 600</td><td><code class="guide-code-inline">xs (14px)</code></td></tr>
          <tr><td><code class="guide-code-inline">xs</code></td><td class="ds-num"><strong>24px</strong></td><td class="ds-num">8px</td><td class="ds-num">44px</td><td>11px / 600</td><td><code class="guide-code-inline">xs (14px)</code></td></tr>
        </tbody>
      </table>
    </div>

    ${snippetBox('Button Group & Quantity Purchase 호출 스니펫 (JS)', `import {dsBindSteppers, dsButtonGroup, dsQtyAction} from './shared.js';

// 모달 하단 확인/취소 쌍: 항상 equal + 좌(secondary) · 우(primary/danger)
const footer = dsButtonGroup({
  layout: 'equal', // 'equal' | 'primary-wide' | 'hug'
  size: 'md',      // 그룹 내 모든 버튼에 동일 size 강제
  buttons: [
    {label: '취소', variant: 'secondary', action: 'dialog-cancel'},
    {label: '거처에서 쉬기', variant: 'primary', icon: 'moon', action: 'dialog-confirm'},
  ],
});

// 상점 수량 토글 결합 구매 버튼: 중앙 숫자 직접 입력 + 동일 높이 primary 버튼
const buyBar = dsQtyAction({
  size: 'md', // 'sm' | 'md' | 'lg' (토글과 구매 버튼 높이 자동 통일)
  stepper: {value: 1, min: 1, max: 10, label: '구매 수량'},
  button: {label: '1개 구매', variant: 'primary', action: 'field-action'},
});
dsBindSteppers(document); // 클릭 증감 · 직접 숫자 입력 · ↑/↓ 키보드 + ds:stepper-change 이벤트`)}
  `;
}

// =============================================================================
// 6. Data Representation Matrix Section
// =============================================================================
function renderDataMatrixSection() {
  const el = document.getElementById('data-matrix');

  const sampleItems = [
    {id: 'i1', cat: 'weapon', name: '노을쇠 장검 +3', rarity: 'epic', price: {silver: 4, copper: 50}, img: './assets/equipment/item102.png'},
    {id: 'i2', cat: 'consumable', name: '반달 빵', rarity: 'common', price: {copper: 18}, img: './assets/field-kit/halfmoon-bread.png'},
    {id: 'i3', cat: 'weapon', name: '성채 수호 방패', rarity: 'rare', price: {silver: 2, copper: 20}, img: './assets/equipment/item103.png'},
    {id: 'i4', cat: 'relic', name: '별빛 공명석', rarity: 'legendary', price: {gold: 1, silver: 2}, img: './assets/equipment/item126.png'},
  ];

  const visibleItems = state.chipFilter === 'all'
    ? sampleItems
    : sampleItems.filter(it => it.cat === state.chipFilter);

  const interactivePrimitives = `
    <div class="guide-stack">
      <div class="guide-grid-2">
        <div class="ds-card">
          <div class="ds-card__header">
            <span class="ds-card__kicker">INTERACTIVE · .ds-chip (클릭 필터/토글)</span>
          </div>
          <div class="ds-card__body guide-stack">
            ${dsChipGroup({
              label: '품목 필터',
              chips: [
                {id: 'all', label: '전체', count: sampleItems.length, action: 'demo-chip', pressed: state.chipFilter === 'all'},
                {id: 'weapon', label: '장비', count: 2, icon: 'sword', action: 'demo-chip', pressed: state.chipFilter === 'weapon'},
                {id: 'consumable', label: '식량', count: 1, icon: 'cup', action: 'demo-chip', pressed: state.chipFilter === 'consumable'},
                {id: 'relic', label: '유물', count: 1, icon: 'diamond', action: 'demo-chip', pressed: state.chipFilter === 'relic'},
              ],
            })}
            <ul class="ds-list">
              ${visibleItems.map(it =>
                dsListRow({
                  leadingHTML: dsThumb({src: it.img, alt: it.name, size: 'sm', variant: 'item'}),
                  title: it.name,
                  meta: it.cat === 'weapon' ? '장착 가능' : it.cat === 'relic' ? '고유 유물' : '소모품',
                  trailingHTML: dsBadge({variant: 'rarity', rarity: it.rarity}) + dsCurrency(it.price),
                })
              ).join('')}
            </ul>
          </div>
        </div>

        <div class="ds-card">
          <div class="ds-card__header">
            <span class="ds-card__kicker">NON-INTERACTIVE · .ds-badge (클릭 불가 상태/등급/수)</span>
          </div>
          <div class="ds-card__body guide-stack">
            <div>
              <small style="color:var(--ds-ink-muted)">Status (5톤 고정)</small>
              <div class="guide-row" style="margin-top:6px">
                ${dsBadge({variant: 'status', tone: 'neutral', label: '대기 중'})}
                ${dsBadge({variant: 'status', tone: 'info', label: '진행 중', icon: 'clock'})}
                ${dsBadge({variant: 'status', tone: 'success', label: '완료', icon: 'check'})}
                ${dsBadge({variant: 'status', tone: 'warning', label: '피로 누적', icon: 'alert-triangle'})}
                ${dsBadge({variant: 'status', tone: 'danger', label: '잠김', icon: 'lock'})}
              </div>
            </div>
            <div>
              <small style="color:var(--ds-ink-muted)">Rarity (5단계 고정 레어리티)</small>
              <div class="guide-row" style="margin-top:6px">
                ${['common', 'uncommon', 'rare', 'epic', 'legendary'].map(r => dsBadge({variant: 'rarity', rarity: r})).join('')}
              </div>
            </div>
            <div>
              <small style="color:var(--ds-ink-muted)">Count (18px 직각) &amp; Dot (6px 원형)</small>
              <div class="guide-row" style="margin-top:6px">
                ${dsBadge({variant: 'count', count: 3})}
                ${dsBadge({variant: 'count', count: 128, max: 99})}
                ${dsBadge({variant: 'count', count: 14, tone: 'neutral'})}
                ${dsBadge({variant: 'dot', ariaLabel: '새 알림'})}
                ${dsBadge({variant: 'dot', tone: 'success', ariaLabel: '완료'})}
                ${dsBadge({variant: 'dot', tone: 'danger', ariaLabel: '경고'})}
              </div>
            </div>
            <div>
              <small style="color:var(--ds-ink-muted)">Vital Progress Bar (HP 슬라이더로 ≤25% 위험 전환 확인)</small>
              <div class="guide-stack" style="margin-top:6px;gap:10px">
                ${dsMetric({label: 'HP · 체력', value: state.hpValue, max: 100, tone: 'hp'})}
                <input type="range" class="ds-range" id="guide-hp-slider" min="0" max="100" value="${state.hpValue}" aria-label="HP 수치 조절">
                ${dsMetric({label: 'MP · 마력', value: 28, max: 40, tone: 'mp'})}
                ${dsMetric({label: '스태미나', value: 64, max: 80, tone: 'stamina'})}
                <small style="color:var(--ds-ink-muted);margin-top:4px">Standalone Progress Track (.ds-progress — 텃밭·주방·연구실·길드 공용)</small>
                ${dsProgress({percent: 62, label: '연구 진행률'})}
                ${dsProgress({percent: 100, label: '수확 완료', done: true, size: 'sm'})}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const domainRows = [
    ['1. 보유 재화 (금/은/동)', '<code class="guide-code-inline">.ds-currency</code>', dsCurrency({gold: 1, silver: 24, copper: 50, originalText: '금 1 · 은 30', discountLabel: '−10%'}), '색상 구분 없는 중립 페이퍼로지 텍스트(보조색 단위 + 페이퍼로지 tabular-nums 숫자), 코인 이미지·단위별 색상·세리프 숫자·캡슐·N닢 금지'],
    ['2. HP / MP / 스태미나', '<code class="guide-code-inline">.ds-metric</code>', dsMetric({label: 'HP', value: 72, max: 100, tone: 'hp'}), '6px 바 + 수치, ≤25% 자동 danger 전환'],
    ['3. 기본 능력치 (6스탯)', '<code class="guide-code-inline">.ds-kv--grid-3</code>', dsKv({layout: 'grid-3', items: [{label: '근력', value: 14}, {label: '민첩', value: 18}, {label: '지혜', value: 16}]}), '보조색 한글 라벨 + 강조색 tabular-nums, 캡슐 금지'],
    ['4. 아이템·스킬 등급', '<code class="guide-code-inline">.ds-badge--rarity</code>', `${dsBadge({variant: 'rarity', rarity: 'rare'})} ${dsBadge({variant: 'rarity', rarity: 'legendary'})}`, '5단계 고정 시맨틱 색, ★ 평문 금지'],
    ['5. 상태이상·버프·진행', '<code class="guide-code-inline">.ds-badge--status</code>', `${dsBadge({variant: 'status', tone: 'success', label: '기분 최고', icon: 'heart-filled'})} ${dsBadge({variant: 'status', tone: 'info', label: '반격 태세 +30%'})}`, '클릭 불가 배지, 이모지 평문 금지'],
    ['6. 현재 위치 · 층수', '<code class="guide-code-inline">.ds-kv--inline</code>', dsKv({layout: 'inline', items: [{label: '위치', value: '탑 4층 · 종루 회랑', icon: 'map-pin'}]}), '메타 바 단일 포맷, 캡슐 금지'],
    ['7. 시간 · 요일 · 날씨', '<code class="guide-code-inline">.ds-kv--inline</code>', dsKv({layout: 'inline', items: [{label: '시각', value: '14일차 (수) · 저녁 · 안개', icon: 'mist'}]}), '날씨 아이콘 + 단일 인라인 텍스트'],
    ['8. 목록 필터·카테고리', '<code class="guide-code-inline">.ds-chip</code>', dsChipGroup({size: 'sm', chips: [{label: '전체', pressed: true, count: 12}, {label: '장비', pressed: false, count: 5}]}), '클릭 가능 aria-pressed 토글 전용'],
    ['9. NPC·동행·고양이·아이템', '<code class="guide-code-inline">.ds-entity</code> + <code class="guide-code-inline">.ds-thumb</code>', dsEntity({name: '세린', meta: '신뢰 +42', thumb: {src: './assets/portraits/npc-03.webp', alt: '세린', size: 'sm', variant: 'portrait'}, badge: dsBadge({variant: 'status', tone: 'accent', label: '동행 중'})}), '표준 썸네일 프레임 + 이름 + 메타'],
    ['10. 미확인 알림 · 새 안내', '<code class="guide-code-inline">.ds-badge--count / dot</code>', `${dsBadge({variant: 'count', count: 5})} ${dsBadge({variant: 'dot', ariaLabel: '새 안내'})}`, '탭 건수는 18px 직각 count, 새 안내 트리거는 숫자 없이 6px 포인트 dot 전용'],
  ].map(([domain, comp, live, rule]) =>
    `<tr><td><strong>${domain}</strong></td><td>${comp}</td><td>${live}</td><td>${h(rule)}</td></tr>`
  ).join('');

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">06 · Data Representation Matrix</span>
      <h2 id="sec-data">정보 표현 경계 &amp; 1:1 게임 도메인 매트릭스</h2>
      <p class="guide-sec-desc">
        GDS 원칙에 따라 <strong>클릭 가능한 필터(.ds-chip)</strong>와 <strong>읽기 전용 상태/등급(.ds-badge)</strong>,
        <strong>구조화 수치(.ds-kv / .ds-metric / .ds-currency)</strong>를 엄격히 분리해 캡슐 남발과 혼재를 종식합니다.
      </p>
    </header>

    ${stageWrap('인터랙티브 칩 · 비인터랙션 배지 · 바이탈 바 라이브 데모', '칩을 눌러 목록을 필터링하고 HP 슬라이더를 움직여 보세요', interactivePrimitives)}

    <h3 class="guide-subhead">게임 도메인 정보 1:1 공식 매핑표 (라이브 렌더링)</h3>
    <div class="guide-table-wrap">
      <table class="guide-table">
        <thead><tr><th>게임 도메인 정보</th><th>공식 컴포넌트</th><th>라이브 예시</th><th>고정 규칙</th></tr></thead>
        <tbody>${domainRows}</tbody>
      </table>
    </div>

    ${snippetBox('Data Representation 호출 스니펫 (JS)', `import {dsCurrency, dsMetric, dsKv, dsBadge, dsChipGroup} from './shared.js';

const wallet = dsCurrency({gold: 1, silver: 24, copper: 50});
const hpBar = dsMetric({label: 'HP · 체력', value: 72, max: 100, tone: 'hp'});
const stats = dsKv({layout: 'grid-3', items: [{label: '근력', value: 14}, {label: '민첩', value: 18}, {label: '지혜', value: 16}]});
const grade = dsBadge({variant: 'rarity', rarity: 'epic'});
const filters = dsChipGroup({label: '분류', chips: [{id: 'all', label: '전체', pressed: true, count: 12}]});`)}
  `;
}

// =============================================================================
// 7. Overlays, Forms, Cards, Empty & Skeleton Section
// =============================================================================
function renderOverlaysFormsSection() {
  const el = document.getElementById('overlays-forms');

  const body = `
    <div class="guide-stack">
      <div class="guide-grid-2">
        <div class="ds-card">
          <div class="ds-card__header">
            <span class="ds-card__kicker">FORM FIELDS · .ds-field / .ds-select / .ds-dropdown</span>
            <h3 class="ds-card__title">입력 · 커스텀 셀렉트 · 커스텀 드롭다운</h3>
          </div>
          <div class="ds-card__body guide-stack">
            ${dsField({id: 'demo-name', label: '등반자 이름', value: '백영원', required: true, hint: '높이 36px — md 버튼과 1:1 정렬됩니다.'})}
            ${dsField({id: 'demo-job', label: '원정 직업 (Native Custom Select)', kind: 'select', value: 'scout', options: [{value: 'scout', label: '정찰병'}, {value: 'warden', label: '수호자'}, {value: 'scribe', label: '기록관'}]})}
            <div class="ds-field">
              <span class="ds-field__label">커스텀 드롭다운 (.ds-dropdown · 키보드 ↑↓/Home/End/Esc)</span>
              ${dsDropdown({
                id: 'demo-custom-dd',
                label: '정렬 기준 선택',
                placeholder: '정렬 기준 선택',
                value: state.dropdownValue,
                open: state.dropdownOpen,
                size: 'md',
                optionAction: 'demo-dd-select',
                options: [
                  {value: 'category', label: '분류순', icon: 'list-details', meta: '기본'},
                  {value: 'rarity', label: '등급 높은 순', icon: 'crown', meta: '레어리티'},
                  {value: 'name', label: '이름순 (가나다)', icon: 'arrows-sort'},
                  {value: 'price', label: '거래가 높은 순', icon: 'coins', meta: '은화'},
                  {value: 'locked', label: '잠긴 정렬 (비활성 예시)', icon: 'lock', disabled: true},
                ],
              })}
            </div>
            ${dsField({id: 'demo-err', label: '약속 시간 입력 (오류 상태)', value: '25:99', error: '00:00 ~ 23:59 형식으로 입력해 주세요.'})}
            ${dsField({id: 'demo-note', label: '행동 선언 (Textarea)', kind: 'textarea', placeholder: '등불을 들어 어두운 회랑 끝을 살핀다.'})}
          </div>
        </div>

        <div class="guide-stack">
          <div class="ds-card">
            <div class="ds-card__header">
              <span class="ds-card__kicker">SELECTION CONTROLS · Checkbox / Radio / Switch</span>
              <h3 class="ds-card__title">체크박스 · 라디오 · 토글 스위치</h3>
            </div>
            <div class="ds-card__body guide-stack">
              <div class="guide-stack" style="gap:8px">
                <strong style="font-size:12px;color:var(--ds-ink-secondary)">커스텀 체크박스 (.ds-checkbox)</strong>
                ${dsCheckbox({id: 'demo-chk-a', name: 'demo-chk-a', label: '매일 반복 일정 함께 표시', description: '체크 시 시맨틱 포인트 채움 + 먹색 체크 마크', checked: state.checkA, attrs: 'data-guide-check="checkA"'})}
                ${dsCheckbox({id: 'demo-chk-b', name: 'demo-chk-b', label: '동거인이 없어도 뒤뜰 돌아다니기', checked: state.checkB, size: 'sm', attrs: 'data-guide-check="checkB"'})}
                ${dsCheckbox({id: 'demo-chk-ind', name: 'demo-chk-ind', label: '일부 선택 상태 (Indeterminate)', indeterminate: true})}
                ${dsCheckbox({id: 'demo-chk-dis', name: 'demo-chk-dis', label: '비활성 체크됨 (Disabled)', checked: true, disabled: true})}
              </div>

              <div class="guide-stack" style="gap:8px">
                <strong style="font-size:12px;color:var(--ds-ink-secondary)">커스텀 라디오 그룹 (.ds-radio-group)</strong>
                ${dsRadioGroup({
                  name: 'demo-radio-mode',
                  legend: '기사 각도 선택 (Inline)',
                  layout: 'inline',
                  value: state.radioMode,
                  size: 'sm',
                  options: [
                    {value: 'fact', label: '사실 중심'},
                    {value: 'balanced', label: '균형 보도'},
                    {value: 'human', label: '사람 이야기'},
                  ],
                })}
                ${dsRadioGroup({
                  name: 'demo-radio-card',
                  legend: '탐험 역할 (Card 타일)',
                  layout: 'cards',
                  value: state.radioCard,
                  options: [
                    {value: 'scout', label: '선봉 정찰', description: '선제 발견 · 함정 감지'},
                    {value: 'warden', label: '후방 호위', description: '일행 방어 · 위기 철수'},
                  ],
                })}
              </div>

              <div class="guide-stack" style="gap:8px">
                <strong style="font-size:12px;color:var(--ds-ink-secondary)">토글 스위치 (.ds-switch · role="switch")</strong>
                ${dsSwitch({id: 'demo-sw-sfx', label: '효과음 재생', description: '클릭·발걸음·우편 도착음 포함', checked: state.switchSfx, attrs: 'data-guide-switch="switchSfx"'})}
                ${dsSwitch({id: 'demo-sw-auto', label: '소식 시계 자동 멈춤 (sm)', checked: state.switchAuto, size: 'sm', attrs: 'data-guide-switch="switchAuto"'})}
                ${dsSwitch({id: 'demo-sw-dis', label: '비활성 스위치', checked: true, disabled: true})}
              </div>
            </div>
          </div>

          <div class="ds-card">
            <div class="ds-card__header">
              <span class="ds-card__kicker">TOOLBAR UNIFORM HEIGHT · .ds-toolbar + .ds-control-group</span>
              <h3 class="ds-card__title">툴바 혼합 컨트롤 30px 높이 통일 규격</h3>
            </div>
            <div class="ds-card__body guide-stack">
              <div class="ds-toolbar">
                <input type="search" class="ds-input ds-input--sm" style="flex:1 1 150px;min-width:130px" placeholder="이름·용도 검색 · 예: 마나 회복" aria-label="예시 검색">
                ${dsChip({label: '사용 가능', count: 26, pressed: state.toolbarUsable, action: 'demo-tb-usable'})}
                <div class="ds-control-group">
                  ${dsSelect({
                    size: 'sm',
                    ariaLabel: '정렬 기준',
                    value: 'category',
                    options: [
                      {value: 'category', label: '정렬 · 분류순'},
                      {value: 'name', label: '정렬 · 이름순'},
                      {value: 'qty', label: '정렬 · 수량순'},
                    ],
                  })}
                  ${dsButton({
                    label: state.toolbarSortDir === 'asc' ? '오름' : '내림',
                    icon: 'arrows-sort',
                    variant: 'secondary',
                    size: 'sm',
                    action: 'demo-tb-dir',
                  })}
                </div>
                <div class="ds-segmented ds-segmented--sm" role="group" aria-label="보기 방식">
                  <button type="button" class="ds-segmented__item" data-act="demo-tb-view" data-id="list" aria-pressed="${state.toolbarView === 'list'}">목록</button>
                  <button type="button" class="ds-segmented__item" data-act="demo-tb-view" data-id="grid" aria-pressed="${state.toolbarView === 'grid'}">격자</button>
                </div>
              </div>
              <p style="margin:0;font-size:12px;color:var(--ds-ink-muted)">
                같은 행의 입력창(<code class="guide-code-inline">.ds-input--sm</code>) · 필터 칩(<code class="guide-code-inline">.ds-chip</code>) · 셀렉트(<code class="guide-code-inline">.ds-select--sm</code>) · 버튼(<code class="guide-code-inline">.ds-btn--sm</code>) · 세그먼트(<code class="guide-code-inline">.ds-segmented--sm</code>)가 모두 정확히 <strong>30px</strong>로 수평 정렬됩니다.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div class="guide-grid-2">
        <div class="ds-card">
          <div class="ds-card__header">
            <span class="ds-card__kicker">OVERLAYS · Modal / Popover / Tooltip</span>
            <h3 class="ds-card__title">모달 · 팝오버 · 툴팁</h3>
          </div>
          <div class="ds-card__body guide-stack">
            <div class="guide-row">
              ${dsButton({label: '표준 모달 열기', variant: 'primary', size: 'md', icon: 'maximize', action: 'open-demo-modal'})}
              ${dsButton({
                label: '팝오버 토글',
                variant: 'secondary',
                size: 'md',
                icon: 'bell',
                action: 'toggle-demo-popover',
                pressed: state.popoverOpen,
              })}
              ${dsButton({
                label: '툴팁 확인',
                variant: 'ghost',
                size: 'md',
                icon: 'info-circle',
                attrs: 'data-tooltip="따뜻한 먹물 메모 규격 · 0px 직각 · Paperlogy" data-tooltip-kicker="TOOLTIP"',
              })}
            </div>
            <div class="ds-popover guide-popover-box" id="guide-demo-popover"${state.popoverOpen ? '' : ' hidden'}>
              <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
                <strong style="font-size:13px">안내 팝오버 (.ds-popover)</strong>
                ${dsBadge({variant: 'status', tone: 'info', label: '2건'})}
              </div>
              <p style="margin:0;color:var(--ds-ink-secondary);font-size:12px">상단 2px 포인트 바와 강한 테두리, 그림자 토큰으로 배경과 명확히 분리됩니다.</p>
            </div>
          </div>
        </div>

        <div class="guide-grid-2">
          ${dsCard({
            kicker: 'SELECTABLE CARD',
            title: '종문성 여관',
            accentBar: true,
            interactive: true,
            selected: state.selectedCardId === 'card-1',
            attrs: 'data-act="select-demo-card" data-id="card-1" tabindex="0"',
            bodyHTML: '<p style="margin:0">클릭해 선택 상태를 전환할 수 있습니다.</p>',
            footerHTML: dsCurrency({copper: 3}),
          })}
          ${dsCard({
            kicker: 'PARCHMENT NESTED · .ds-card--parchment',
            title: '양피지 상세 메모',
            surface: 'parchment',
            className: 'ds-card--parchment',
            interactive: true,
            selected: state.selectedCardId === 'card-2',
            attrs: 'data-act="select-demo-card" data-id="card-2" tabindex="0"',
            bodyHTML: '<p style="margin:0"><code class="guide-code-inline">.ds-card--parchment</code> + <code class="guide-code-inline">data-surface="parchment"</code> 조합으로 다크 크롬 안에서도 양피지 AA 대비를 자동 적용합니다.</p>',
            footerHTML: dsBadge({variant: 'status', tone: 'success', label: 'AA 자동 대비'}),
          })}
        </div>
      </div>

      <div class="guide-grid-2">
        <div class="guide-stack" style="gap:10px">
          ${dsEmpty({
            iconName: 'bookmarks',
            title: '아직 수락한 의뢰가 없어',
            description: '종문성 길드 창구나 현장 수첩에서 새로운 의뢰를 살펴볼 수 있어.',
            actionHTML: dsButton({label: '길드 창구 살펴보기', variant: 'secondary', size: 'sm', icon: 'compass'}),
          })}
          ${dsEmpty({
            iconName: '',
            description: '컴팩트 빈 상태(.ds-empty--compact) — 목록·탭·상점 공용',
            compact: true,
          })}
          <p class="ds-empty ds-empty--inline" style="margin:0">인라인 빈 상태(.ds-empty--inline) — 테두리 없는 1줄 안내 문구 공용</p>
        </div>
        <div class="ds-card">
          <div class="ds-card__header"><span class="ds-card__kicker">SKELETON · .ds-skeleton</span></div>
          <div class="ds-card__body guide-stack" id="guide-pagination-host" style="gap:10px">
            <div class="guide-row">
              ${dsSkeleton({kind: 'circle'})}
              <div style="flex:1;display:flex;flex-direction:column;gap:8px">
                ${dsSkeleton({kind: 'line', width: '58%'})}
                ${dsSkeleton({kind: 'line', width: '86%'})}
              </div>
            </div>
            ${dsSkeleton({kind: 'rect', height: '44px'})}
          </div>
        </div>
      </div>

      <div class="ds-card">
        <div class="ds-card__header" style="flex-direction:row;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <span class="ds-card__kicker">PAGINATION · .ds-pagination (최대 5숫자 · ⋯ 생략 · D-3 시맨틱 토큰)</span>
          <div class="ds-segmented" role="group" aria-label="페이지 수 예시 전환" style="width:auto">
            ${[
              [3, '3쪽 (전체)'],
              [9, '9쪽 (상점)'],
              [99, '99쪽 (대규모)'],
            ].map(([n, txt]) => `<button type="button" class="ds-segmented__item" data-act="demo-page-total" data-id="${n}" aria-pressed="${state.pageDemoTotal === n}">${txt}</button>`).join('')}
          </div>
        </div>
        <div class="ds-card__body guide-stack" id="guide-pagination-host" style="gap:10px">
          ${dsPagination({
            current: state.pageDemoCurrent,
            total: state.pageDemoTotal,
            label: '예시 상점 물품',
            action: 'demo-page',
          })}
          <div class="guide-row" style="justify-content:space-between;font-size:12px;color:var(--ds-ink-muted);border-top:1px solid var(--ds-border-subtle);padding-top:8px">
            <span>현재 선택: <strong style="color:var(--ds-ink-primary)">${state.pageDemoCurrent + 1} / ${state.pageDemoTotal}쪽</strong></span>
            <span>규칙: <code class="guide-code-inline">‹ 이전</code> + 숫자 최대 <strong>5개</strong>(<code class="guide-code-inline">⋯</code> 생략) + <code class="guide-code-inline">다음 ›</code> · 높이 30px (모바일 28px)</span>
          </div>
        </div>
      </div>

      <div class="guide-grid-2">
        <div class="ds-card">
          ${dsSectionHead({
            kicker: 'ALERTS & TOAST',
            title: '인라인 알림(.ds-alert) · 토스트(.ds-toast)',
            trailHTML: dsButton({label: '토스트 띄우기', variant: 'ghost', size: 'xs', icon: 'bell', action: 'demo-toast-fire'}),
          })}
          <div class="ds-card__body guide-stack" style="gap:8px">
            ${dsAlert({tone: 'info', title: '탐사 안내', description: '0층 뒤뜰과 마을에서만 시설을 돌볼 수 있어.'})}
            ${dsAlert({tone: 'warning', tinted: true, title: '재료 부족 (--tinted)', description: '제작에 필요한 안개 약초가 1개 모자라.'})}
            ${dsAlert({tone: 'danger', title: '작업 불가', description: '연결이 끊어져 저장에 실패했어.'})}
            ${dsToast({tone: 'success', badge: '보급', title: '일일 보급품 수령 완료', description: '가방에 응급 붕대 2개가 들어왔어.'})}
          </div>
        </div>
        <div class="ds-card">
          ${dsSectionHead({kicker: 'DISCLOSURE · RANGE · KBD · MENU', title: '접기 · 슬라이더 · 단축키 · 메뉴'})}
          <div class="ds-card__body guide-stack" id="guide-pagination-host" style="gap:10px">
            ${dsDisclosure({summary: '접기 · 펼치기 (.ds-disclosure)', bordered: true, open: true, bodyHTML: '설정·등반자 수첩·뒤뜰 일지·평상 등 전역 아코디언 공통 규격입니다.'})}
            <div class="guide-row" style="justify-content:space-between;gap:12px">
              <span style="font-size:12px;color:var(--ds-ink-secondary)">단축키 키캡 (.ds-kbd)</span>
              <span class="guide-row" style="gap:4px">${dsKbd(['N', 'P', 'H', 'Y', 'Esc'])}</span>
            </div>
            <div class="guide-row" style="gap:12px">
              <span style="font-size:12px;color:var(--ds-ink-secondary);white-space:nowrap">효과음 (.ds-range)</span>
              ${dsRange({id: 'guide-demo-vol', value: state.demoVolume, min: 0, max: 100, ariaLabel: '효과음 음량 예시'})}
              <span class="ds-num" id="guide-demo-vol-val" style="font-size:12px;min-width:34px;text-align:right;color:var(--ds-ink-primary)">${state.demoVolume}%</span>
            </div>
            <div class="guide-row" style="gap:12px">
              <span style="font-size:12px;color:var(--ds-ink-secondary);white-space:nowrap">배경음 (.ds-range--sm)</span>
              ${dsRange({id: 'guide-demo-vol-sm', size: 'sm', value: state.demoVolumeSm, min: 0, max: 100, ariaLabel: '배경음 음량 예시'})}
              <span class="ds-num" id="guide-demo-vol-sm-val" style="font-size:12px;min-width:34px;text-align:right;color:var(--ds-ink-muted)">${state.demoVolumeSm}%</span>
            </div>
            <div class="guide-stack" style="gap:6px">
            ${dsButton({
              label: '관리',
              variant: 'secondary',
              size: 'sm',
              iconEnd: 'chevron-down',
              action: 'demo-menu-toggle',
              attrs: `aria-haspopup="menu" aria-expanded="${state.demoMenuOpen}" aria-controls="guide-demo-menu"`,
            })}
            ${dsMenu({
              id: 'guide-demo-menu',
              label: '예시 관리 메뉴',
              open: state.demoMenuOpen,
              items: [
                {label: '이름 바꾸기', icon: 'edit', action: 'demo-menu-pick', id: '이름 바꾸기'},
                {label: '분양 보내기', icon: 'home', action: 'demo-menu-pick', id: '분양 보내기'},
                '---',
                {label: '놓아주기', icon: 'trash', danger: true, action: 'demo-menu-pick', id: '놓아주기'},
              ],
            })}
            <span style="font-size:12px;color:var(--ds-ink-muted)">${dsKbd(['↑', '↓'])} 순환 · ${dsKbd(['Home', 'End'])} · 첫 글자 점프 · ${dsKbd(['Esc'])} 닫고 트리거로 · ${dsKbd(['Tab'])} 닫기 · 밖 클릭 닫기 (<code class="guide-code-inline">dsBindMenus</code>)</span>
            </div>
          </div>
        </div>
      </div>

      <div class="guide-grid-2">
        <div class="ds-card">
          ${dsSectionHead({kicker: 'DATA TABLE', title: '데이터 표 (.ds-table)', badgeHTML: dsBadge({variant: 'count', count: 3, tone: 'neutral'})})}
          <div class="ds-card__body">
            ${dsTable({
              caption: '최근 은행 거래 예시',
              columns: ['날짜', '거래', {label: '보유금 변동', numeric: true}, {label: '거래 후 보유금', numeric: true}],
              rows: [
                ['14일차', '예금 입금', '−1,000동', '2,450동'],
                ['15일차', '이자 정산', '+35동', '2,485동'],
                ['16일차', '원정 출금', '−250동', '2,235동'],
              ],
            })}
          </div>
        </div>

        <div class="ds-card guide-info-demo">
          ${dsSectionHead({kicker: 'v2.5 · 정보 표시', title: '상태 띠 · 선택 타일 · 행 단추 · 인스펙터 · 보조 설명'})}
          <div class="ds-card__body guide-stack" style="gap:16px">
            ${dsStatusBar({
              start: dsBadge({variant: 'status', tone: 'neutral', label: '화덕 1 / 2'}) + dsBadge({variant: 'status', tone: 'accent', label: '완료 1'}),
              end: renderMoney(1250, {all: true}) + dsButtonGroup({layout: 'hug', size: 'xs', buttons: [{label: '모두 꺼내기', variant: 'secondary'}]}),
            })}
            ${dsHint('상태 띠: 왼쪽 상태 배지, 오른쪽 끝 칸(재화 · 짧은 행동 2개까지). 넘치면 끝 칸이 한 덩어리로 다음 줄 오른쪽에 붙는다.')}
            <div data-ds-split="list-detail" class="guide-info-split">
              <div data-ds-split-part="main">
                <div class="guide-tile-grid" style="display:grid; grid-template-columns:repeat(auto-fill, minmax(150px, 1fr)); gap:var(--ds-space-1-5)">
                  ${dsTile({mediaHTML: dsIcon('flame', {size: 'lg'}), name: '작은 체력 포션', sub: '물약 · 비약', valueHTML: renderMoney(3), countHTML: '×<b>2</b>', selected: true})}
                  ${dsTile({mediaHTML: dsIcon('book', {size: 'lg'}), badgesHTML: dsBadge({variant: 'status', tone: 'info', label: '입고'}), name: '귀환 두루마리', sub: '도구 · 이동', valueHTML: renderMoney(40), countHTML: '×<b>0</b>'})}
                  ${dsTile({mediaHTML: dsIcon('diamond', {size: 'lg'}), name: '맑은 마력석', sub: '판매 불가', valueHTML: '판매 불가', countHTML: '×<b>1</b>', disabled: true})}
                </div>
                <ul class="ds-list ds-list--boxed" style="margin-top:var(--ds-space-3)">
                  ${dsListRow({interactive: true, boxed: true, selected: true, mediaHTML: dsIcon('leaf', {size: 'lg'}), title: '원정 비상식', titleExtraHTML: dsBadge({variant: 'status', tone: 'neutral', label: '간식'}), meta: 'HP 8 · 마나 1칸 회복 · 30분', trailingHTML: dsBadge({variant: 'status', tone: 'success', label: '조리 가능'})})}
                  ${dsListRow({interactive: true, boxed: true, mediaHTML: dsIcon('cup', {size: 'lg'}), title: '향기로운 원정 차 세트', titleExtraHTML: dsBadge({variant: 'status', tone: 'neutral', label: '차'}), meta: '마나 1칸 회복 + 집중(+1) · 20분', trailingHTML: dsBadge({variant: 'status', tone: 'neutral', label: '재료 부족'})})}
                </ul>
              </div>
              <div data-ds-split-part="aside">
                <div class="ds-card--parchment" data-surface="parchment">
                  ${dsInspector({
                    mediaHTML: dsIcon('flame', {size: 'xl'}),
                    name: '작은 체력 포션',
                    titleExtraHTML: dsBadge({variant: 'status', tone: 'neutral', label: '물약'}),
                    meta: '보유 2 · 재고 8',
                    bodyHTML: dsHint('HP를 30 회복한다. 전투 중에도 쓸 수 있다.'),
                    footHTML: dsQtyAction({size: 'sm', stepper: {id: 'guide-inspector-qty', value: 1, min: 1, max: 8, label: '살 개수'}, button: {label: '사기'}}),
                    label: '작은 체력 포션 상세',
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="ds-card guide-progress-demo">
          ${dsSectionHead({kicker: 'v2.5 · 진행 · 상태', title: '진행 슬롯 · 단계 · 눈금 막대'})}
          <div class="ds-card__body guide-stack" style="gap:16px">
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:var(--ds-space-2)">
              <div class="ds-work-slot" data-state="empty"><span class="ds-work-slot__plus" aria-hidden="true">+</span><span class="ds-work-slot__info"><b class="ds-work-slot__title">화덕 2 · 비어 있음</b><small class="ds-work-slot__meta">요리를 골라 올린다</small></span></div>
              <div class="ds-work-slot" data-state="running"><div class="ds-work-slot__top"><span class="ds-work-slot__media">${dsIcon('flame', {size: 'lg'})}</span><span class="ds-work-slot__info"><b class="ds-work-slot__title">원정 비상식</b><small class="ds-work-slot__meta">화덕 1 · 2인분 · 12분 남음</small></span></div><div class="ds-work-slot__foot">${dsProgress({value: 60, label: '조리 진행률'})}${dsButton({label: '내리기', variant: 'secondary', size: 'sm'})}</div></div>
              <div class="ds-work-slot" data-state="done"><div class="ds-work-slot__top"><span class="ds-work-slot__media">${dsIcon('cup', {size: 'lg'})}</span><span class="ds-work-slot__info"><b class="ds-work-slot__title">향기로운 원정 차</b><small class="ds-work-slot__meta">화덕 3 · 완성!</small></span></div><div class="ds-work-slot__foot">${dsProgress({value: 100, label: '조리 진행률'})}${dsButton({label: '꺼내기', variant: 'primary', size: 'sm'})}</div></div>
            </div>
            ${dsHint('진행 슬롯: 비어 있음(점선 · 올리기) → 진행 중(남은 시간 + 막대) → 완료(포인트 강조 · 꺼내기). 고른 칸은 data-selected.')}
            <div class="guide-row" style="gap:32px; align-items:flex-start; flex-wrap:wrap">
              ${dsSteps({label: '예시 의뢰 단계', steps: [{label: '마을 우물 살피기', state: 'done'}, {label: '약초 세 묶음 모으기', state: 'current'}, {label: '의뢰인에게 돌아가기', state: 'todo'}]})}
              ${dsSteps({orientation: 'horizontal', label: '예시 지도 단계', steps: [{label: '입구', state: 'done'}, {label: '곁방', state: 'current'}, {label: '보스', state: 'todo'}]})}
            </div>
            <div class="guide-stack" style="gap:8px; max-width:320px">
              <span class="ds-hint">포근함 9 / 16</span>${dsMeter({value: 9, max: 16, label: '포근함'})}
              <span class="ds-hint">마나 1 / 4 (위험)</span>${dsMeter({value: 1, max: 4, label: '마나', tone: 'danger'})}
              <span class="ds-hint">구역 도감 23 / 30 (10칸 비율)</span>${dsMeter({value: 23, max: 30, cells: 10, thin: true, label: '구역 도감'})}
            </div>
          </div>
        </div>

        <div class="ds-card">
          ${dsSectionHead({kicker: 'UTILITIES · .ds-scroll & .ds-name-outline', title: '얇은 스크롤바 · 맵 이름표 윤곽선'})}
          <div class="ds-card__body guide-stack" id="guide-pagination-host" style="gap:10px">
            <div class="guide-scroll-demo ds-scroll" tabindex="0" aria-label=".ds-scroll 미리보기">
              <span>1. <code class="guide-code-inline">.ds-scroll</code> — 시맨틱 토큰 기반 6px 직각 스크롤바</span>
              <span>2. 트랙: <code class="guide-code-inline">--ds-bg-deep</code> / 손잡이: <code class="guide-code-inline">--ds-border-strong</code></span>
              <span>3. 호버 시 <code class="guide-code-inline">--ds-accent-default</code> 강조 전환</span>
              <span>4. 뒤뜰 · 길드 · 수첩 · 상점 스크롤 영역 공용</span>
              <span>5. 다크 크롬과 양피지 표면에서 자동 대비 유지</span>
              <span>6. 아래로 스크롤해 실제 막대 스타일을 점검해 보세요.</span>
            </div>
            <div class="guide-outline-demo">
              <span class="ds-name-outline">쿠앤크 (2px 윤곽선)</span>
              <span class="ds-name-outline">단비 · 마당 이름표</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">07 · Forms, Overlays &amp; Feedback</span>
      <h2 id="sec-overlays">폼 컨트롤 · 툴바 · 오버레이 · 피드백 · 표 · 유틸리티</h2>
      <p class="guide-sec-desc">
        모든 폼 컨트롤(<code class="guide-code-inline">.ds-input</code>·<code class="guide-code-inline">.ds-textarea</code>·셀렉트·드롭다운·체크박스·라디오·스위치·<code class="guide-code-inline">.ds-range</code>),
        피드백(<code class="guide-code-inline">.ds-alert</code>·<code class="guide-code-inline">.ds-toast</code>·<code class="guide-code-inline">.ds-disclosure</code>),
        메뉴·키캡·표(<code class="guide-code-inline">.ds-menu</code>·<code class="guide-code-inline">.ds-kbd</code>·<code class="guide-code-inline">.ds-table</code>·<code class="guide-code-inline">.ds-pagination</code>)와
        유틸리티(<code class="guide-code-inline">.ds-section-head</code>·<code class="guide-code-inline">.ds-scroll</code>·<code class="guide-code-inline">.ds-name-outline</code>)를 한 화면에서 조작하며 점검할 수 있습니다.
      </p>
    </header>

    ${stageWrap('폼 컨트롤 · 툴바 30px 정렬 · 오버레이 · 알림/토스트 · 메뉴 · 표 · 유틸리티 라이브 데모', '체크박스·라디오·스위치·슬라이더·드롭다운·메뉴·모달·페이지네이션 모두 직접 조작 가능', body)}

    <div class="ds-card guide-input-demo" style="margin-top:var(--ds-space-4)">
      ${dsSectionHead({kicker: 'v2.5 · 입력 · 제어', title: '도구 줄 · 검색 · 설정 한 줄 · 글자 링크 · 처리 중 · 작은 수량 결합'})}
      <div class="ds-card__body guide-stack" style="gap:14px">
        <div class="ds-toolbar ds-filter-bar" role="search" aria-label="예시 도구 줄">
          ${dsChipGroup({label: '예시 갈래', chips: [{label: '전체', count: 24, pressed: true}, {label: '물약', count: 8}, {label: '도구', count: 5}]})}
          ${dsSearch({placeholder: '이름 · 용도 검색', label: '예시 검색', attrs: 'data-guide-search'})}
          <div class="ds-filter-bar__end">${dsSelect({ariaLabel: '정렬 기준', size: 'sm', options: [{value: 'default', label: '정렬 · 기본순'}, {value: 'name', label: '정렬 · 이름순'}]})}</div>
        </div>
        ${dsHint('도구 줄: 칩 묶음은 첫 줄 전체, 검색은 남는 폭, 정렬 · 토글은 끝 칸. 검색은 지우기 단추와 Esc로 비운다.')}
        <div>
          <div class="ds-setting-row">
            <div class="ds-setting-row__copy"><span class="ds-setting-row__label">실시간 스트리밍 출력</span><small class="ds-hint">응답이 생성되는 대로 바로 표시해.</small></div>
            <div class="ds-segmented ds-segmented--sm" role="group" aria-label="예시 스트리밍"><button type="button" class="ds-segmented__item" aria-pressed="true">켜짐</button><button type="button" class="ds-segmented__item" aria-pressed="false">꺼짐</button></div>
          </div>
          <div class="ds-setting-row">
            <div class="ds-setting-row__copy"><span class="ds-setting-row__label">효과음</span><small class="ds-hint">켜고 끄는 단추는 보조 단추 + 눌림 상태(주 버튼으로 칠하지 않는다).</small></div>
            ${dsButton({label: '효과음 켜짐', variant: 'secondary', size: 'sm', pressed: true})}
          </div>
        </div>
        <div class="guide-row" style="gap:16px; align-items:center; flex-wrap:wrap">
          ${dsButton({label: '모두 보기', variant: 'link'})}
          ${dsButton({label: '응답 기다리는 중', variant: 'primary', size: 'sm', busy: true})}
          ${dsQtyAction({size: 'xs', stepper: {value: 5, min: 5, max: 30, step: 5, label: '간식 살 개수'}, button: {label: '사기', variant: 'secondary'}})}
          <span class="guide-row" style="gap:6px; align-items:center">선택지 ${dsKbd('1')} <kbd class="ds-kbd ds-kbd--outline">2</kbd></span>
        </div>
      </div>
    </div>

    <div class="ds-card guide-overlay-demo" style="margin-top:var(--ds-space-4)">
      ${dsSectionHead({kicker: 'v2.5 · 오버레이 · 표면', title: '확인 대화상자 · 장면 위 표면 · 지도 자리'})}
      <div class="ds-card__body guide-stack" style="gap:14px">
        <div class="guide-row" style="gap:8px; flex-wrap:wrap">
          ${dsButton({label: '확인 대화상자 열기', variant: 'secondary', size: 'sm', attrs: 'data-guide-confirm="plain"'})}
          ${dsButton({label: '위험한 확인 열기', variant: 'secondary', size: 'sm', attrs: 'data-guide-confirm="danger"'})}
        </div>
        ${dsHint('dsConfirm({title, body, danger}) 한 함수: 머리 · 본문 · 같은 폭 단추 묶음, 배경을 누르거나 Esc로 닫으면 false, 연 단추로 포커스가 돌아간다.')}
        <div data-surface="stage" style="position:relative; height:150px; overflow:hidden; border:1px solid var(--ds-border-default); background:linear-gradient(160deg, var(--ds-bg-deep), var(--ds-bg-elevated))">
          <button type="button" class="ds-hotspot" aria-pressed="true" style="left:4%; top:22px; width:28%; height:60px" title="화덕 · 요리하기"><span class="ds-hotspot__label"><b>화덕</b><small>2칸 조리 중</small></span></button>
          <button type="button" class="ds-hotspot" aria-pressed="false" style="left:38%; top:30px; width:24%; height:50px" title="조리대"><span class="ds-hotspot__label" data-tone="on"><b>조리대</b><small>새 요리책</small></span></button>
          <button type="button" class="ds-hotspot" aria-pressed="false" style="left:68%; top:26px; width:26%; height:56px" title="식탁"><span class="ds-hotspot__label" data-tone="done"><b>식탁</b><small>완성 2</small></span></button>
          <span class="ds-hint" style="position:absolute; right:8px; bottom:6px">data-surface="stage": 테두리 순백 14 · 24 · 40%</span>
        </div>
      </div>
    </div>

    ${snippetBox('v2.4 공용 프리미티브 호출 스니펫 (JS)', `import {
  dsAlert, dsToast, dsDisclosure, dsRange, dsMenu, dsKbd, dsTable, dsSectionHead,
  dsCheckbox, dsRadioGroup, dsSwitch, dsSelect, dsDropdown, dsPagination,
} from './shared.js';

const panelHTML = [
  dsSectionHead({kicker: 'BANK', title: '최근 거래 내역'}),
  dsAlert({tone: 'warning', tinted: true, title: '재료 부족', description: '안개 약초가 1개 모자라.'}),
  dsDisclosure({summary: '세부 설정 열기', bordered: true, bodyHTML: dsRange({value: 70, ariaLabel: '효과음'})}),
  dsMenu({label: '관리 메뉴', items: [{label: '이름 바꾸기', icon: 'edit'}, '---', {label: '놓아주기', icon: 'trash', danger: true}]}),
  dsKbd(['N', 'Esc']),
  dsTable({columns: ['날짜', {label: '금액', numeric: true}], rows: [['15일차', '+35동']]}),
  dsPagination({current: 4, total: 99, label: '상점 물품', action: 'item-page', dataPrefix: 'item-page', key: 'field-shop'}),
].join('');`)}
  `;

  // Sync DOM indeterminate property for visual demo
  for (const inp of el.querySelectorAll('input[data-indeterminate="true"]')) {
    inp.indeterminate = true;
  }
}

function openLiveModal() {
  if (!liveModal) return;
  liveModal.dataset.surface = state.surface;
  liveModal.innerHTML = `
    <header class="ds-modal__header">
      <div class="ds-modal__heading">
        ${dsSigil('home', {size: 'sm'})}
        <div class="ds-modal__heading-copy">
          <span class="ds-modal__kicker">내 거처 · 휴식</span>
          <h2 class="ds-modal__title" id="guide-live-modal-title">표준 3-슬롯 모달 미리보기</h2>
        </div>
      </div>
      ${dsButton({variant: 'icon', size: 'sm', icon: 'x', ariaLabel: '모달 닫기', action: 'close-demo-modal'})}
    </header>
    <div class="ds-modal__body">
      <p style="margin:0 0 12px">모든 다이얼로그는 <strong>헤더(선택적 문양 + 키커 + 제목 + 닫기)</strong>, <strong>본문</strong>, <strong>푸터(equal 버튼 그룹)</strong> 구조를 공유합니다.</p>
      ${dsKv({layout: 'grid-2', items: [{label: '회복 예정 HP', value: '+100%'}, {label: '비용', value: '무료'}]})}
    </div>
    <footer class="ds-modal__footer">
      ${dsButtonGroup({
        layout: 'equal',
        size: 'md',
        buttons: [
          {label: '취소', variant: 'secondary', action: 'close-demo-modal'},
          {label: '거처에서 쉬기', variant: 'primary', icon: 'moon', action: 'confirm-demo-modal'},
        ],
      })}
    </footer>
  `;
  // v2.4: DS 대화상자 제어기 — 닫히면 연 단추로 포커스 복귀, 배경을 누르면 닫힌다.
  if (!liveModal.open) dsOpenDialog(liveModal, {backdropClose: true});
}

// =============================================================================
// 8. Do & Don't Visual Comparison Section
// =============================================================================
function renderDoDontSection() {
  const el = document.getElementById('do-dont');

  const pairs = [
    {
      title: '1. 인접 좌우 버튼: 높이·폭·배치 일치',
      doHTML: dsButtonGroup({
        layout: 'equal',
        size: 'md',
        buttons: [
          {label: '취소', variant: 'secondary'},
          {label: '거처에서 쉬기 · 무료', variant: 'primary', icon: 'moon'},
        ],
      }),
      doNote: '같은 ds-btn-group 안에서 동일한 size(md 36px)와 equal 1:1 폭, 좌(취소) · 우(확인) 순서를 유지하고 --ds-ink-on-accent로 대비를 보장합니다.',
      dontHTML: `<div class="dont-bad-btns"><button type="button" class="bad-cancel">취소</button><button type="button" class="bad-ok">거처에서 쉬기 · 무료</button></div>`,
      dontNote: '취소(28px 좁은 폭)와 확인(40px 모따기 + #fff 고정 텍스트)을 섞어 두면 좌우 정렬과 노랑/하늘 포인트 대비가 무너집니다.',
    },
    {
      title: '2. 패널 탭: 같은 계층은 전역 동일 스타일',
      doHTML: dsTabs({
        id: 'dodont-tabs',
        label: '통일 패널 탭',
        tier: 'panel',
        layout: 'fixed',
        value: 'shop',
        items: [{id: 'quest', label: '의뢰', count: 2}, {id: 'shop', label: '상점'}, {id: 'bag', label: '가방'}],
      }),
      doNote: 'L2 패널 탭은 어느 창이든 동일한 40px 높이, 1fr 균등 폭, --ds-accent-default 밑줄을 사용합니다.',
      dontHTML: `<div class="dont-bad-tabs"><span class="t-pill">의뢰 (24px 알약)</span><span class="t-box">상점 (36px 파란 박스)</span><span class="t-line">가방 (44px 노란 밑줄)</span></div>`,
      dontNote: '모듈마다 별도 탭 CSS(--pet-em, --gw-em, 캡슐, 박스)를 만들면 사용자가 현재 위치를 직관적으로 파악하기 어렵습니다.',
    },
    {
      title: '3. 정보 표현: 캡슐 남발 금지 & 1:1 규칙 매핑',
      doHTML: `<div class="guide-stack" style="gap:10px">${dsCurrency({gold: 1, silver: 12, copper: 50})}${dsKv({layout: 'inline', items: [{label: '시각', value: '14일차 (수) · 맑음', icon: 'sun'}, {label: '근력', value: 16}]})}</div>`,
      doNote: '재화는 .ds-currency, 시각·능력치는 .ds-kv로 구조화해 정보 위계를 선명하게 유지합니다.',
      dontHTML: `<div class="dont-bad-pills"><span>💰 11,250닢</span><span>☀️ 14일차 맑음</span><span>근력 16</span><span>종문성</span><span>진행 중</span></div>`,
      dontNote: '서로 다른 성격의 정보(재화, 날씨, 능력치, 위치, 상태)를 전부 둥근 캡슐로 감싸면 클릭 가능한 버튼/필터와 구별되지 않습니다.',
    },
    {
      title: '4. 상태 표시(Badge) vs 인터랙션 필터(Chip)',
      doHTML: `<div class="guide-row">${dsChip({label: '장비 필터', pressed: true, count: 8})}${dsBadge({variant: 'status', tone: 'success', label: '완료', icon: 'check'})}${dsBadge({variant: 'rarity', rarity: 'epic'})}</div>`,
      doNote: '클릭 가능한 필터만 <button class="ds-chip" aria-pressed>, 클릭 불가 상태/등급은 <span class="ds-badge">로 명확히 분리합니다.',
      dontHTML: `<div class="guide-row"><span style="padding:4px 10px;border:1px solid var(--ds-accent-default);font-size:12px">♥ 기분 최고 (클릭 불가)</span><span style="padding:4px 10px;border:1px solid var(--ds-border-strong);font-size:12px">🔒 잠김</span><span style="font-size:12px">★★ 고급</span></div>`,
      dontNote: 'OS 이모지(♥, 🔒)와 별표 텍스트(★★)를 버튼처럼 보이는 테두리 박스에 넣으면 클릭 가능 여부가 혼란스럽습니다.',
    },
    {
      title: '5. 툴바 혼합 컨트롤: 동일 행 30px 높이 & 연결 그룹 통일',
      doHTML: `<div class="ds-toolbar"><input type="search" class="ds-input ds-input--sm" style="flex:1 1 110px;min-width:90px" placeholder="검색" aria-label="정렬 예시 검색">${dsChip({label: '사용 가능', count: 26})}<div class="ds-control-group">${dsSelect({size: 'sm', ariaLabel: '정렬', value: 'category', options: [{value: 'category', label: '정렬 · 분류순'}]})}${dsButton({label: '오름', icon: 'arrows-sort', variant: 'secondary', size: 'sm'})}</div></div>`,
      doNote: '같은 툴바 행의 검색창(.ds-input--sm), 칩(.ds-chip), 셀렉트(.ds-select--sm), 버튼(.ds-btn--sm)을 전부 30px로 통일하고 .ds-control-group으로 맞물린 테두리를 1px로 정리합니다.',
      dontHTML: `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><input type="search" style="height:34px;padding:0 8px;border:1px solid var(--ds-border-strong);background:var(--ds-bg-deep);color:var(--ds-ink-primary);width:100px" placeholder="34px"><button type="button" style="height:24px;padding:0 6px;border:1px solid var(--ds-border-default);background:transparent;color:var(--ds-ink-secondary);font-size:11px">24px 칩</button><select data-ds-custom-select="skip" style="height:28px;font-size:12px"><option>28px OS셀렉트</option></select><button type="button" style="height:32px;padding:0 10px;border:1px solid var(--ds-border-strong);background:transparent;color:var(--ds-ink-primary)">32px</button></div>`,
      dontNote: '입력창(34px)·칩(24px)·OS 기본 셀렉트(28px)·버튼(32px)의 높이가 제각각이면 툴바 기준선이 들쭉날쭉해지고 조작감이 깨집니다.',
    },
    {
      title: '6. 타이포 분리: 모달 상단 헤더만 을유1945(600) · 모달 본문 타이틀·설명·금액은 모두 페이퍼로지',
      doHTML: `<div class="guide-stack" style="gap:8px"><div style="padding-bottom:6px;border-bottom:1px solid var(--ds-border-subtle)"><span style="display:block;font-size:11px;color:var(--ds-ink-muted)">고양이와 텃밭</span><strong style="font-family:var(--ds-font-display);font-size:18px;font-weight:600;color:var(--ds-ink-primary)">뒤뜰</strong></div><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px"><strong style="font-family:var(--ds-font-ui);font-size:14.5px;font-weight:600;color:var(--ds-ink-primary)">숙성 · 압착 · 직조대</strong><span style="font-family:var(--ds-font-ui);font-size:12px;color:var(--ds-ink-muted)">개당 ${dsCurrency({copper: 90})}</span></div></div>`,
      doNote: '명조(을유1945 600) + 부가설명 페이퍼로지 조합은 모달 최상단 헤더에만 적용하고, 모달 본문의 모든 섹션·카드·항목 타이틀과 설명, 금액 표기는 100% 페이퍼로지(tabular-nums)로 통일합니다.',
      dontHTML: `<div class="guide-stack" style="gap:4px"><strong style="font-family:var(--ds-font-display);font-size:15px;font-weight:600;color:var(--ds-ink-primary)">숙성 · 압착 · 직조대</strong><span style="font-family:var(--ds-font-ui);font-size:12px;color:var(--ds-ink-muted)">개당 동 <b style="font-family:var(--ds-font-numeric);font-size:14px;color:var(--ds-ink-primary)">90</b> (본문에 명조·세리프 숫자 혼재)</span></div>`,
      dontNote: '모달 본문 소제목과 금액 숫자에 명조/세리프를 섞어 쓰면 헤더와 본문의 시각 위계가 무너지고 표 읽기 밀도가 흐려집니다.',
    },
    {
      title: '7. 보더 박스 투명 배경 & 우측 주 액션 버튼 포인트 컬러 통일',
      doHTML: `<div style="padding:8px 10px;border:1px solid var(--ds-border-subtle);background:transparent;display:flex;align-items:center;justify-content:space-between;gap:12px"><div><strong style="font-family:var(--ds-font-ui);font-size:13px;font-weight:600;display:block">Wattle</strong><small style="font-size:11.5px;color:var(--ds-ink-muted)">돼지 · 오늘의 가축 분양</small></div>${dsButton({label: '들이기 · 동 44', variant: 'primary', size: 'sm'})}</div>`,
      doNote: '보더 박스 내부는 어두운 검정 채우기 없이 transparent를 유지하고, 행 우측의 주 액션 버튼은 통일된 ds-btn--primary ds-btn--sm 포인트 컬러를 적용합니다.',
      dontHTML: `<div style="padding:8px 10px;border:1px solid var(--ds-border-strong);background:var(--ds-bg-deep);display:flex;align-items:center;justify-content:space-between;gap:12px"><div><strong style="font-size:13px;display:block">Wattle</strong><small style="font-size:11.5px;color:var(--ds-ink-muted)">어두운 검정 배경 + 무채색 버튼</small></div><button type="button" style="height:26px;padding:0 10px;border:1px solid var(--ds-border-strong);background:transparent;color:var(--ds-ink-primary);font-size:11.5px">들이기 (동 44)</button></div>`,
      dontNote: '보더 박스 안을 --d3-deep 검정색으로 채우거나 같은 모달 안에서 어떤 행은 포인트 컬러 버튼, 어떤 행은 무채색 테두리 버튼으로 섞으면 통일감이 무너집니다.',
    },
    {
      title: '8. 재화 표기 통일: 색상 구분 없는 중립 페이퍼로지 텍스트 (코인 이미지 · 단위색 · 닢 금지)',
      doHTML: `<div class="guide-row" style="gap:18px">${dsCurrency({gold: 0, silver: 18, copper: 50})}${dsCurrency({silver: 2, copper: 50})}${dsCurrency({copper: 4})}</div>`,
      doNote: '상단바·수첩·상점·주방·길드·목장 전 화면에서 코인 이미지나 단위별 색상 구분 없이 중립 보조색 단위(금/은/동) + 페이퍼로지 tabular-nums 숫자로 통일합니다.',
      dontHTML: `<div class="guide-row" style="gap:14px;font-size:12px;color:var(--ds-ink-secondary)"><span>🟡0 ⚪18 🟠50</span><span>4닢</span><span>동화 1850닢</span><span>은화 2닢 · 동화 50닢</span></div>`,
      dontNote: '한 화면은 코인 그림, 다른 화면은 단위별 색상이나 "4닢"/"은화 2닢"으로 섞어 쓰면 시각적 노이즈가 커지고 일관성이 깨집니다. 알림·툴팁은 money.js normalizeCurrencyText()가 렌더 경계에서 「동화 N닢」을 「동 N」으로 바꾼다.',
    },
    {
      title: '9. 페이지네이션: ‹ 이전 + 최대 5숫자(⋯ 생략) + 다음 › & D-3 시맨틱 토큰',
      doHTML: dsPagination({current: 4, total: 99, label: '페이지네이션 올바른 예시', action: ''}),
      doNote: '숫자 버튼은 최대 5개(1 ⋯ 4 [5] 6 ⋯ 99)로 제한하고 현재 쪽만 --ds-accent-solid 직각 채움으로 강조하며, 이전/다음은 테두리 없는 플랫 버튼으로 통일합니다.',
      dontHTML: `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;font-size:12px;color:var(--ds-ink-secondary)"><span>‹ 이전</span><span>1</span><span>2</span><span>3</span><span>4</span><span>5</span><span>6</span><span>7</span><span>8</span><span>9</span><span>10</span><span>다음 ›</span></div>`,
      dontNote: '6~10개 이상 숫자를 한 줄에 길게 나열해 좁은 화면에서 줄바꿈을 유발하거나, 숫자 없이 "이전 · 41–60 / 60 · 다음"만 두어 원하는 쪽으로 바로 이동하지 못하게 만들면 안 됩니다.',
    },
    {
      title: '10. 상점 수량 구매: 고정 묶음 버튼 분할 대신 수량 토글 결합 구매 버튼 (.ds-qty-action)',
      doHTML: dsQtyAction({
        size: 'md',
        stepper: {value: 4, min: 1, max: 10, label: '올바른 상점 수량 예시'},
        button: {label: '4개 구매', variant: 'primary'},
      }),
      doNote: '좌측 .ds-stepper(− / 중앙 숫자 직접 입력 / +)와 우측 단일 주 구매 버튼(.ds-btn--primary)을 동일 높이 .ds-qty-action 행으로 결합해 원하는 수량을 자유롭게 고릅니다.',
      dontHTML: dsButtonGroup({
        layout: 'equal',
        size: 'md',
        buttons: [
          {label: '5개 구매', variant: 'secondary'},
          {label: '1개 구매', variant: 'primary'},
        ],
      }),
      dontNote: '"5개 구매"와 "1개 구매"처럼 고정 수량 버튼 두 개로 쪼개면 2·3·10개 같은 원하는 수량을 한 번에 살 수 없고 구매 액션이 불필요하게 중복됩니다.',
    },
    {
      title: '11. 금지 평문 기호·중복 알림 박스 대신 LAICON dsIcon() · .ds-alert · .ds-kbd 사용 (v2.3)',
      doHTML: `<div class="guide-stack" style="gap:8px">${dsAlert({tone: 'success', title: '제작 가능', description: '재료가 모두 준비되어 있어.'})}<div class="guide-row" style="gap:8px">${dsBadge({variant: 'status', tone: 'info', label: '무게 4.2kg', icon: 'scale'})}${dsKbd(['N', 'Esc'])}</div></div>`,
      doNote: '체크·닫기·저울·상태 점은 반드시 LAICON dsIcon()과 .ds-badge로, 안내 배너는 .ds-alert, 단축키는 .ds-kbd, 오버레이 계층은 --ds-z-* 토큰으로 통일합니다.',
      dontHTML: `<div class="guide-stack" style="gap:6px;font-size:12px;color:var(--ds-ink-secondary)"><div style="padding:6px 10px;border:1px solid var(--ds-border-strong)">✓ 제작 가능 · ✕ 재료 부족 · ● 가능 · ⚖ 4.2kg</div><div>단축키: [N] / [Esc] (임의 span + z-index: 9999)</div></div>`,
      dontNote: 'UI 라벨에 평문 기호(✓, ✕, ⚖, ●)를 섞거나 모듈마다 별도 알림 박스·그림자 토큰(--pet-*, --gw-*, --pn-*)·임의 z-index 숫자를 선언하면 일관성과 레이어 질서가 무너집니다.',
    },
  ];

  const cardsHTML = pairs.map(p => `
    <div class="guide-stack" style="gap:8px">
      <h3 class="guide-subhead" style="margin-top:0">${h(p.title)}</h3>
      <div class="guide-dodont-pair">
        <article class="guide-dodont-card is-do">
          <header class="guide-dodont-card__head">${dsIcon('circle-check', {size: 'sm'})}<span>DO · 공식 규칙</span></header>
          <div class="guide-dodont-card__demo ds-surface" data-preview-stage data-surface="${h(state.surface)}">${p.doHTML}</div>
          <p class="guide-dodont-card__note">${h(p.doNote)}</p>
        </article>
        <article class="guide-dodont-card is-dont">
          <header class="guide-dodont-card__head">${dsIcon('circle-x', {size: 'sm'})}<span>DON'T · 금지 오용</span></header>
          <div class="guide-dodont-card__demo ds-surface" data-preview-stage data-surface="${h(state.surface)}">${p.dontHTML}</div>
          <p class="guide-dodont-card__note">${h(p.dontNote)}</p>
        </article>
      </div>
    </div>
  `).join('');

  el.innerHTML = `
    <header class="guide-sec-head">
      <span class="guide-sec-kicker">08 · Do &amp; Don't</span>
      <h2 id="sec-dodont">Do / Don't 시각 비교 가이드</h2>
      <p class="guide-sec-desc">
        공식 디자인 시스템(<code class="guide-code-inline">docs/DESIGN-SYSTEM.md</code>) 기준으로 대표 오용 사례와 올바른 해법을 나란히 비교합니다.
      </p>
    </header>
    <div class="guide-stack" style="gap:24px">${cardsHTML}</div>
  `;
}

// =============================================================================
// Render All + Event Delegation + Scrollspy
// =============================================================================
function renderAll() {
  renderBrandMark();
  renderToolbar();
  renderOverviewSection();
  renderFoundationSection();
  renderIconographySection();
  renderTabsSection();
  renderButtonsSection();
  renderDataMatrixSection();
  renderOverlaysFormsSection();
  renderDoDontSection();
}

renderAll();

// Keyboard support for ALL .ds-tabs, .ds-dropdown & .ds-stepper
document.addEventListener('keydown', dsTabsKeydown);
document.addEventListener('keydown', dsDropdownKeydown);
dsBindSteppers(document);
dsBindSearch(document); // v2.5: 검색 지우기 단추 · Esc
// v2.5 C14: dsConfirm 데모
document.addEventListener('click', event => {
  const btn = event.target.closest?.('[data-guide-confirm]');
  if (!btn) return;
  const danger = btn.dataset.guideConfirm === 'danger';
  dsConfirm({
    title: danger ? '거처를 정리할까요?' : '이 요리를 화덕에 올릴까요?',
    body: danger ? ['정리하면 보관함이 비워지고 되돌릴 수 없어.', '동화 20닢으로 바로 다시 정착할 수 있어.'] : ['재료 3개를 쓰고 30분 뒤에 완성돼.'],
    danger,
    confirmLabel: danger ? '거처 정리' : '올리기',
    opener: btn,
  }).then(ok => { btn.dataset.guideResult = String(ok); });
});

document.addEventListener('ds:stepper-change', event => {
  const stepper = event.target?.closest?.('[data-ds-stepper]');
  const demo = stepper?.closest?.('#guide-shop-qty-demo');
  if (!demo) return;
  const qty = Math.max(1, Math.min(10, Math.floor(Number(event.detail?.value) || 1)));
  state.shopDemoQty = qty;
  const unitPrice = Number(demo.dataset.unitPrice) || 128;
  const unitBase = Number(demo.dataset.unitBase) || 160;
  const priceEl = demo.querySelector('#guide-shop-qty-price');
  if (priceEl) {
    priceEl.innerHTML = `<s class="ds-num" style="color:var(--ds-ink-muted);font-size:12px">${h(formatCompactMoney(unitBase * qty))}</s> ${renderMoney(unitPrice * qty)}`;
  }
  const buyBtn = demo.querySelector('[data-act="demo-shop-buy"]');
  if (buyBtn) {
    buyBtn.dataset.quantity = String(qty);
    const labelEl = buyBtn.querySelector('.ds-btn__label');
    if (labelEl) labelEl.textContent = `${qty}개 구매`;
    else buyBtn.textContent = `${qty}개 구매`;
  }
});

document.addEventListener('click', async event => {
  // Handle custom .ds-dropdown trigger click & outside-click close
  const ddTrigger = event.target.closest('[data-ds-dropdown-trigger]');
  if (ddTrigger) {
    const host = ddTrigger.closest('[data-ds-dropdown]');
    if (host?.id === 'demo-custom-dd') {
      state.dropdownOpen = !state.dropdownOpen;
      renderOverlaysFormsSection();
      if (state.dropdownOpen) document.querySelector('#demo-custom-dd [role="option"][aria-selected="true"]')?.focus({preventScroll: true});
    } else if (host) {
      dsToggleDropdown(host);
    }
    return;
  }
  if (state.dropdownOpen && !event.target.closest('#demo-custom-dd')) {
    state.dropdownOpen = false;
    renderOverlaysFormsSection();
  }

  const btn = event.target.closest('[data-act]');
  if (!btn || btn.disabled) return;
  const {act, id} = btn.dataset;

  if (act === 'set-accent') {
    applyAccent(id);
    announce(`포인트 컬러를 "${id}"로 전환했어.`);
  } else if (act === 'set-surface') {
    applySurface(id);
    announce(`미리보기 표면을 "${id === 'parchment' ? '양피지' : '다크 크롬'}"으로 전환했어.`);
  } else if (act === 'set-viewport') {
    applyViewport(id);
    announce(`뷰포트 미리보기를 "${id}" 크기로 바꿨어.`);
  } else if (act === 'icon-cat') {
    state.iconCategory = id;
    renderIconographySection();
  } else if (act === 'icon-size') {
    state.iconSize = id;
    const tabsEl = btn.closest('[role="tablist"]');
    if (tabsEl) dsSetActiveTab(tabsEl, id);
    const gridHost = document.getElementById('guide-icon-grid-host');
    if (gridHost) {
      const pool = state.iconCategory === 'all' ? ICON_NAMES : (ICON_CATEGORIES[state.iconCategory] || []);
      const q = state.iconQuery.trim().toLowerCase();
      const filtered = q ? pool.filter(name => name.includes(q)) : pool;
      gridHost.innerHTML = filtered.length
        ? `<div class="guide-icon-grid">${filtered.map(name => {
            const isSolid = SOLID_ICON_NAMES.includes(name);
            return `<button type="button" class="guide-icon-tile" data-act="copy-icon" data-id="${h(name)}" title="클릭해 dsIcon('${h(name)}') 복사">` +
              dsIcon(name, {size: state.iconSize}) +
              `<span class="guide-icon-tile__name">${h(name)}${isSolid ? ' ●' : ''}</span>` +
              `</button>`;
          }).join('')}</div>`
        : dsEmpty({iconName: 'search', title: '일치하는 시스템 아이콘이 없어', description: `"${state.iconQuery}" 검색어와 맞는 등록 아이콘이 없습니다.`});
    } else {
      renderIconographySection();
    }
  } else if (act === 'copy-icon') {
    const code = `dsIcon('${id}', {size: '${state.iconSize}'})`;
    try { await navigator.clipboard?.writeText(code); } catch {}
    announce(`복사됨: ${code}`);
  } else if (act === 'copy-snippet') {
    const pre = document.getElementById(btn.dataset.snippetTarget);
    const text = pre?.textContent || '';
    try { await navigator.clipboard?.writeText(text); } catch {}
    announce('코드 스니펫을 클립보드에 복사했어.');
  } else if (act === 'demo-tab-l1') {
    state.primaryTab = id;
    renderTabsSection();
    dsSetActiveTab(document.querySelector('#demo-tabs-l1-tab-' + CSS.escape(id))?.parentElement, id, {focus: true});
  } else if (act === 'demo-tab-l2-fixed') {
    state.panelFixedTab = id;
    renderTabsSection();
    document.getElementById('demo-tabs-l2-fixed-tab-' + id)?.focus({preventScroll: true});
  } else if (act === 'demo-tab-l2-scroll') {
    state.panelScrollTab = id;
    renderTabsSection();
    document.getElementById('demo-tabs-l2-scroll-tab-' + id)?.focus({preventScroll: true});
  } else if (act === 'demo-tab-l3') {
    state.segmentedTab = id;
    const tabsEl = btn.closest('[role="tablist"]');
    if (tabsEl) {
      dsSetActiveTab(tabsEl, id, {focus: true});
      const copyEl = document.getElementById('guide-seg-copy');
      if (copyEl) {
        copyEl.textContent = id === 'list'
          ? '목록 보기 — 텍스트 목록 뷰로 즉시 전환되었습니다.'
          : '지도 보기 — 좁은 영역의 뷰 모드 전환은 L3 세그먼트(32px, 채움형)를 사용합니다.';
      }
    } else {
      renderTabsSection();
    }
  } else if (act === 'btn-group-layout' || act === 'btn-group-size') {
    if (act === 'btn-group-layout') state.btnGroupLayout = id;
    else state.btnGroupSize = id;
    const tabsEl = btn.closest('[role="tablist"]');
    const previewEl = document.getElementById('guide-btn-group-preview');
    if (tabsEl && previewEl) {
      dsSetActiveTab(tabsEl, id);
      const groupButtons = state.btnGroupLayout === 'hug'
        ? [
            {label: '초기화', variant: 'ghost', icon: 'refresh', action: 'demo-btn-click', id: 'hug-reset'},
            {label: '취소', variant: 'secondary', action: 'demo-btn-click', id: 'hug-cancel'},
            {label: '저장하기', variant: 'primary', icon: 'check', action: 'demo-btn-click', id: 'hug-save'},
          ]
        : [
            {label: '취소', variant: 'secondary', action: 'demo-btn-click', id: 'pair-cancel'},
            {label: '거처에서 하룻밤 쉬기 · 무료', variant: 'primary', icon: 'moon', action: 'demo-btn-click', id: 'pair-confirm'},
          ];
      previewEl.innerHTML = dsButtonGroup({
        layout: state.btnGroupLayout,
        size: state.btnGroupSize,
        align: state.btnGroupLayout === 'hug' ? 'end' : '',
        label: '확인 및 취소',
        buttons: groupButtons,
      });
    } else {
      renderButtonsSection();
    }
  } else if (act === 'demo-btn-click') {
    announce(`버튼 동작 확인: ${id}`);
  } else if (act === 'demo-shop-buy') {
    const qty = Math.max(1, Math.floor(Number(btn.dataset.quantity) || state.shopDemoQty || 1));
    announce(`오로라 수정구 ${qty}개 구매 (${formatCompactMoney(128 * qty)}) 동작을 확인했어.`);
  } else if (act === 'demo-chip') {
    state.chipFilter = id;
    renderDataMatrixSection();
  } else if (act === 'open-demo-modal') {
    openLiveModal();
  } else if (act === 'close-demo-modal') {
    liveModal?.close?.();
  } else if (act === 'confirm-demo-modal') {
    liveModal?.close?.();
    announce('표준 모달 확인 액션이 실행되었어.');
  } else if (act === 'toggle-demo-popover') {
    state.popoverOpen = !state.popoverOpen;
    renderOverlaysFormsSection();
  } else if (act === 'select-demo-card') {
    state.selectedCardId = id;
    renderOverlaysFormsSection();
  } else if (act === 'demo-dd-select') {
    state.dropdownValue = id;
    state.dropdownOpen = false;
    renderOverlaysFormsSection();
    announce(`드롭다운 선택됨: ${btn.querySelector('.ds-dropdown__opt-label')?.textContent || id}`);
  } else if (act === 'demo-tb-usable') {
    state.toolbarUsable = !state.toolbarUsable;
    renderOverlaysFormsSection();
  } else if (act === 'demo-tb-dir') {
    state.toolbarSortDir = state.toolbarSortDir === 'asc' ? 'desc' : 'asc';
    renderOverlaysFormsSection();
  } else if (act === 'demo-tb-view') {
    state.toolbarView = id;
    const seg = btn.closest('.ds-segmented');
    if (seg) {
      for (const b of seg.querySelectorAll('button[data-act="demo-tb-view"]')) {
        b.setAttribute('aria-pressed', String(b.dataset.id === id));
      }
    } else {
      renderOverlaysFormsSection();
    }
  } else if (act === 'demo-page-total') {
    state.pageDemoTotal = Number(id) || 9;
    state.pageDemoCurrent = Math.min(state.pageDemoCurrent, state.pageDemoTotal - 1);
    const seg = btn.closest('.ds-segmented');
    const host = document.getElementById('guide-pagination-host');
    if (seg && host) {
      for (const b of seg.querySelectorAll('button[data-act="demo-page-total"]')) {
        b.setAttribute('aria-pressed', String(Number(b.dataset.id) === state.pageDemoTotal));
      }
      host.innerHTML =
        dsPagination({
          current: state.pageDemoCurrent,
          total: state.pageDemoTotal,
          label: '예시 상점 물품',
          action: 'demo-page',
        }) +
        `<div class="guide-row" style="justify-content:space-between;font-size:12px;color:var(--ds-ink-muted);border-top:1px solid var(--ds-border-subtle);padding-top:8px">` +
          `<span>현재 선택: <strong style="color:var(--ds-ink-primary)">${state.pageDemoCurrent + 1} / ${state.pageDemoTotal}쪽</strong></span>` +
          `<span>규칙: <code class="guide-code-inline">‹ 이전</code> + 숫자 최대 <strong>5개</strong>(<code class="guide-code-inline">⋯</code> 생략) + <code class="guide-code-inline">다음 ›</code> · 높이 30px (모바일 28px)</span>` +
        `</div>`;
    } else {
      renderOverlaysFormsSection();
    }
  } else if (act === 'demo-page') {
    const idx = btn.dataset.pageIndex != null ? Number(btn.dataset.pageIndex) : null;
    const step = btn.dataset.pageStep != null ? Number(btn.dataset.pageStep) : null;
    if (idx !== null && Number.isInteger(idx)) {
      state.pageDemoCurrent = Math.max(0, Math.min(state.pageDemoTotal - 1, idx));
    } else if (step === -1 || step === 1) {
      state.pageDemoCurrent = Math.max(0, Math.min(state.pageDemoTotal - 1, state.pageDemoCurrent + step));
    }
    const host = document.getElementById('guide-pagination-host');
    if (host) {
      host.innerHTML =
        dsPagination({
          current: state.pageDemoCurrent,
          total: state.pageDemoTotal,
          label: '예시 상점 물품',
          action: 'demo-page',
        }) +
        `<div class="guide-row" style="justify-content:space-between;font-size:12px;color:var(--ds-ink-muted);border-top:1px solid var(--ds-border-subtle);padding-top:8px">` +
          `<span>현재 선택: <strong style="color:var(--ds-ink-primary)">${state.pageDemoCurrent + 1} / ${state.pageDemoTotal}쪽</strong></span>` +
          `<span>규칙: <code class="guide-code-inline">‹ 이전</code> + 숫자 최대 <strong>5개</strong>(<code class="guide-code-inline">⋯</code> 생략) + <code class="guide-code-inline">다음 ›</code> · 높이 30px (모바일 28px)</span>` +
        `</div>`;
    } else {
      renderOverlaysFormsSection();
    }
  } else if (act === 'demo-toast-fire') {
    announce('라이브 토스트(.ds-toast / --ds-z-toast) 표시 동작을 확인했어.');
  } else if (act === 'demo-menu-toggle') {
    state.demoMenuOpen = !state.demoMenuOpen;
    renderOverlaysFormsSection();
  } else if (act === 'demo-menu-pick') {
    announce(`컨텍스트 메뉴(.ds-menu) 항목 선택: ${id}`);
  }
});

document.addEventListener('change', event => {
  const target = event.target;
  if (target.dataset?.guideCheck) {
    state[target.dataset.guideCheck] = Boolean(target.checked);
    renderOverlaysFormsSection();
  } else if (target.dataset?.guideSwitch) {
    state[target.dataset.guideSwitch] = Boolean(target.checked);
    renderOverlaysFormsSection();
  } else if (target.name === 'demo-radio-mode') {
    state.radioMode = target.value;
    renderOverlaysFormsSection();
  } else if (target.name === 'demo-radio-card') {
    state.radioCard = target.value;
    renderOverlaysFormsSection();
  }
});

document.addEventListener('change', event => {
  if (event.target.id === 'guide-accent-select') applyAccent(event.target.value);
});

document.addEventListener('input', event => {
  if (event.target.id === 'guide-custom-color') {
    applyAccent('custom', event.target.value);
  } else if (event.target.id === 'guide-icon-search') {
    state.iconQuery = event.target.value;
    const caret = event.target.selectionStart;
    renderIconographySection();
    const input = document.getElementById('guide-icon-search');
    if (input) {
      input.focus({preventScroll: true});
      if (typeof caret === 'number') input.setSelectionRange(caret, caret);
    }
  } else if (event.target.id === 'guide-hp-slider') {
    state.hpValue = Number(event.target.value);
    renderDataMatrixSection();
    document.getElementById('guide-hp-slider')?.focus({preventScroll: true});
  } else if (event.target.id === 'guide-demo-vol') {
    state.demoVolume = Number(event.target.value);
    const out = document.getElementById('guide-demo-vol-val');
    if (out) out.textContent = `${state.demoVolume}%`;
  } else if (event.target.id === 'guide-demo-vol-sm') {
    state.demoVolumeSm = Number(event.target.value);
    const out = document.getElementById('guide-demo-vol-sm-val');
    if (out) out.textContent = `${state.demoVolumeSm}%`;
  }
});

// Close live modal on backdrop click
liveModal?.addEventListener('click', event => {
  if (event.target === liveModal) liveModal.close();
});

// Left Rail Scrollspy
const sections = [...document.querySelectorAll('.guide-section')];
const navLinks = [...document.querySelectorAll('#guide-nav a')];
function syncScrollSpy() {
  const passed = sections.filter(sec => sec.getBoundingClientRect().top <= innerHeight * 0.28);
  const currentId = (passed.at(-1) || sections[0])?.id;
  for (const link of navLinks) {
    if (link.hash === '#' + currentId) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
let spyFrame = 0;
function onScroll() {
  if (spyFrame) return;
  spyFrame = requestAnimationFrame(() => { spyFrame = 0; syncScrollSpy(); });
}
window.addEventListener('scroll', onScroll, {passive: true});
window.addEventListener('resize', onScroll);
syncScrollSpy();
