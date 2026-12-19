import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {ICON_CATEGORIES, ICON_NAMES, sceneIcons, SOLID_ICON_NAMES} from '../dist/ui/scene/icons.mjs';
import * as shared from '../dist/ui/shared.js';
import * as money from '../dist/ui/money.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const uiDir = join(root, 'dist', 'ui');
const dsDir = join(uiDir, 'ds');

const stripCssComments = css => css.replace(/\/\*[\s\S]*?\*\//gu, '');

/**
 * Design System Enforcement Locks (Phase 2 Batch 5 — Zero-Lock).
 * - UI inline <svg> violations: LOCKED AT 0 (every non-icon SVG must declare data-ds-svg="artwork|chart|brand|defs").
 * - Non-standard tablist violations: LOCKED AT 0 (every role="tablist" must use .ds-tabs or data-ds-tabs="...").
 * - Annotated permanent artwork/chart/brand/defs SVGs: bounded at 19.
 * - Legacy theme/artwork CSS raw hex ceiling: see ENFORCEMENT_LOCKS.legacyCssRawHexMax (ratchet; only ever lowered).
 */
const ALLOWED_SVG_ROLES = new Set(['artwork', 'chart', 'brand', 'defs']);
const ENFORCEMENT_LOCKS = Object.freeze({
  untaggedInlineUiSvg: 0,
  nonStandardTablists: 0,
  annotatedNonIconSvgMax: 19,
  legacyCssRawHexMax: 1298, // v2.4 묶음 5: 사장 테마·사장 클래스 규칙 정리, scene/ 포함 집계 (1521 → 1298)
  bannedShadowTokenRefs: 0,
});

test('dist/ui/ds/ forbids raw #hex literals, !important overrides, and banned system fonts', () => {
  const dsFiles = readdirSync(dsDir).filter(f => /\.(css|js|mjs)$/u.test(f)).sort();
  assert.deepEqual(dsFiles, ['components.css', 'custom-select.js', 'primitives.js', 'tokens.css']);

  const bannedFonts = /(?:^|[\s,(])(?:"?SUIT"?|"?Pretendard"?|"Noto Sans CJK KR"|"Noto Sans KR"|"Apple SD Gothic Neo"|"Malgun Gothic"|system-ui|Inter|Arial|Helvetica)\s*(?:,|\)|$|!)/u;

  for (const file of dsFiles) {
    const raw = readFileSync(join(dsDir, file), 'utf8');
    const cleaned = file.endsWith('.css') ? stripCssComments(raw) : raw;

    // 1. Zero hardcoded #hex literals anywhere in dist/ui/ds/
    const hexHits = cleaned.match(/#[0-9a-fA-F]{3,8}\b/gu) || [];
    assert.deepEqual(hexHits, [], `dist/ui/ds/${file} must not contain raw hex literals`);

    if (file.endsWith('.css')) {
      // 2. Balanced braces
      const opens = (cleaned.match(/\{/gu) || []).length;
      const closes = (cleaned.match(/\}/gu) || []).length;
      assert.equal(opens, closes, `dist/ui/ds/${file} must have balanced braces`);

      // 3. Zero !important in DS layer
      assert.doesNotMatch(cleaned, /!important\b/iu, `dist/ui/ds/${file} must not use !important`);

      // 4. Zero banned system fonts
      for (const match of cleaned.matchAll(/(?:--[\w-]+|font-family|font)\s*:\s*([^;{}]+)/gu)) {
        assert.ok(!bannedFonts.test(match[1]), `dist/ui/ds/${file} contains banned font: ${match[0]}`);
      }
    }
  }

  // 5. components.css must have zero raw rgb()/rgba()/hsl() color literals (semantic tokens only)
  const componentsCss = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  const rawFuncColors = componentsCss.match(/\b(?:rgba?|hsla?)\s*\(/giu) || [];
  assert.deepEqual(rawFuncColors, [], 'dist/ui/ds/components.css must reference semantic tokens, not raw rgb/hsl colors');

  // 6. tokens.css may only use raw rgb() on Tier 1 Primitive (--ds-p-*) declarations and must not keep retired original/rpg theme blocks
  const tokensRaw = stripCssComments(readFileSync(join(dsDir, 'tokens.css'), 'utf8'));
  const tokensLines = tokensRaw.split(/\r?\n/u);
  const badTokenLines = tokensLines.filter(
    line => /\b(?:rgba?|hsla?)\s*\(/iu.test(line) && !/^\s*--ds-p-[a-z0-9-]+\s*:/iu.test(line)
  );
  assert.deepEqual(badTokenLines, [], 'dist/ui/ds/tokens.css may only define raw rgb() values on --ds-p-* primitive tokens');
  assert.doesNotMatch(tokensRaw, /data-visual-theme="(?:original|rpg)"/u, 'dist/ui/ds/tokens.css must not contain retired original/rpg theme blocks');

  // 7. design-guide.css also stays free of raw #hex and banned fonts
  const guideCss = stripCssComments(readFileSync(join(uiDir, 'design-guide.css'), 'utf8'));
  assert.deepEqual(guideCss.match(/#[0-9a-fA-F]{3,8}\b/gu) || [], [], 'dist/ui/design-guide.css must not hardcode raw hex');
  for (const match of guideCss.matchAll(/(?:--[\w-]+|font-family|font)\s*:\s*([^;{}]+)/gu)) {
    assert.ok(!bannedFonts.test(match[1]), `dist/ui/design-guide.css contains banned font: ${match[0]}`);
  }

  // 8. scene/design-system.css must not re-enable non-scaling-stroke on .scene-icon (causes uneven icon stroke weights)
  const sceneDsCss = stripCssComments(readFileSync(join(uiDir, 'scene', 'design-system.css'), 'utf8'));
  assert.doesNotMatch(sceneDsCss, /vector-effect\s*:\s*non-scaling-stroke/iu, 'scene/design-system.css must not use non-scaling-stroke (diverges from LAICON proportional 1.75 stroke)');
});

test('icons.mjs enforces LAICON 24x24 viewBox, unified stroke-width 1.75, and solid allowlist', () => {
  const solidSet = new Set(SOLID_ICON_NAMES);
  assert.ok(ICON_NAMES.length >= 100, `Expected >= 100 registered UI icons, found ${ICON_NAMES.length}`);

  // Every required audit-discovered icon exists
  const required = [
    'sword', 'shield', 'target', 'spark', 'heart', 'heart-filled', 'bolt', 'crown', 'radar',
    'diamond', 'ring', 'link', 'chevron-up', 'arrow-right', 'maximize', 'resize-handle',
    'cup', 'package', 'fuse', 'home', 'clock', 'zzz', 'paw', 'arrows-horizontal', 'lock',
    'map-pin', 'star-filled', 'scale', 'caret-down-filled', 'filter', 'arrows-sort',
    'alert-triangle', 'circle-check', 'circle-x',
  ];
  for (const name of required) {
    assert.ok(Object.hasOwn(sceneIcons, name), `icons.mjs is missing audited system icon "${name}"`);
  }

  for (const [name, svg] of Object.entries(sceneIcons)) {
    assert.match(svg, /^<svg\b[^>]*\bviewBox="0 0 24 24"/u, `Icon "${name}" must use viewBox="0 0 24 24"`);
    assert.match(svg, /\bfocusable="false"/u, `Icon "${name}" must include focusable="false"`);
    assert.match(svg, /\baria-hidden="true"/u, `Icon "${name}" must include aria-hidden="true"`);

    if (solidSet.has(name)) {
      assert.match(svg, /\bfill="currentColor"/u, `Solid icon "${name}" must use fill="currentColor"`);
      assert.match(svg, /\bstroke="none"/u, `Solid icon "${name}" must use stroke="none"`);
    } else {
      assert.match(svg, /\bfill="none"/u, `Outline icon "${name}" must use fill="none"`);
      assert.match(svg, /\bstroke="currentColor"/u, `Outline icon "${name}" must use stroke="currentColor"`);
      assert.match(svg, /\bstroke-width="1\.75"/u, `Outline icon "${name}" must use unified stroke-width="1.75"`);
      assert.match(svg, /\bstroke-linecap="round"/u, `Outline icon "${name}" must use stroke-linecap="round"`);
      assert.match(svg, /\bstroke-linejoin="round"/u, `Outline icon "${name}" must use stroke-linejoin="round"`);
      assert.doesNotMatch(svg.slice(svg.indexOf('>') + 1), /\bfill="currentColor"/u, `Outline icon "${name}" cannot mix solid fill unless listed in SOLID_ICON_NAMES`);
    }
  }

  // Every icon belongs to exactly one category, and every category entry exists
  const categorized = new Set();
  for (const [cat, list] of Object.entries(ICON_CATEGORIES)) {
    for (const name of list) {
      assert.ok(Object.hasOwn(sceneIcons, name), `ICON_CATEGORIES.${cat} references unknown icon "${name}"`);
      assert.ok(!categorized.has(name), `Icon "${name}" is duplicated across categories`);
      categorized.add(name);
    }
  }
  assert.equal(categorized.size, ICON_NAMES.length, 'Every icon in icons.mjs must be listed in ICON_CATEGORIES');
});

test('shared.js re-exports DS primitives with enforced button group sizing, tab auto-layout, custom form controls, and XSS escaping', () => {
  const expectedExports = [
    'defaultStorage', 'dsAlert', 'dsBadge', 'dsBindSteppers', 'dsButton', 'dsButtonGroup', 'dsCard', 'dsCheckbox', 'dsChip', 'dsChipGroup',
    'dsCurrency', 'dsDisclosure', 'dsDropdown', 'dsDropdownKeydown', 'dsEmpty', 'dsEntity', 'dsField', 'dsIcon', 'dsKbd',
    'dsKv', 'dsListRow', 'dsMenu', 'dsMetric', 'dsModal', 'dsPagination', 'dsPaginationSlots', 'dsProgress', 'dsQtyAction', 'dsRadio', 'dsRadioGroup', 'dsRange', 'dsSectionHead', 'dsSelect',
    'dsSetActiveTab', 'dsSigil', 'dsSkeleton', 'dsStatusChip', 'dsStepper', 'dsSwitch', 'dsSyncStepper', 'dsTable', 'dsTabs', 'dsTabsKeydown',
    'dsThumb', 'dsToast', 'dsToggleDropdown', 'formatDuration',
  ];
  for (const fn of expectedExports) {
    assert.equal(typeof shared[fn], 'function', `shared.js must export ${fn}()`);
  }

  // Custom form primitives: Checkbox, RadioGroup, Switch, Select, Dropdown
  const chk = shared.dsCheckbox({id: 'c1', label: '<b>반복</b>', checked: true, indeterminate: true, size: 'sm'});
  assert.match(chk, /class="ds-checkbox ds-checkbox--sm"/u);
  assert.match(chk, /data-indeterminate="true"/u);
  assert.match(chk, /&lt;b&gt;반복&lt;\/b&gt;/u);

  const rg = shared.dsRadioGroup({
    name: 'mode',
    legend: '각도',
    layout: 'inline',
    value: 'b',
    options: [{value: 'a', label: 'A'}, {value: 'b', label: 'B'}],
  });
  assert.match(rg, /role="radiogroup"/u);
  assert.match(rg, /ds-radio-group--inline/u);
  assert.match(rg, /value="b"[^>]*checked/u);

  const sw = shared.dsSwitch({id: 'sw1', label: '효과음', checked: true});
  assert.match(sw, /role="switch"/u);
  assert.match(sw, /class="ds-switch"/u);

  const sel = shared.dsSelect({size: 'sm', ariaLabel: '정렬', value: 'name', options: [{value: 'name', label: '이름순'}]});
  assert.match(sel, /class="ds-select ds-select--sm"/u);
  assert.match(sel, /<option value="name" selected>이름순<\/option>/u);

  const dd = shared.dsDropdown({
    id: 'dd1',
    label: '정렬',
    value: 'a',
    open: true,
    options: [{value: 'a', label: '분류순', icon: 'list-details'}, {value: 'b', label: '이름순'}],
  });
  assert.match(dd, /data-ds-dropdown/u);
  assert.match(dd, /role="listbox"/u);
  assert.match(dd, /role="option"[^>]*aria-selected="true"/u);

  const pager = shared.dsPagination({current: 4, total: 99, label: '상점 물품', action: 'item-page', dataPrefix: 'item-page', key: 'field-shop'});
  assert.match(pager, /class="ds-pagination"/u);
  assert.equal((pager.match(/class="ds-page-num\b/gu) || []).length, 5, 'dsPagination renders at most 5 page numbers');
  assert.match(pager, /aria-current="page">5<\/button>/u);
  assert.equal((pager.match(/class="ds-page-ellipsis"/gu) || []).length, 2);

  // Quantity stepper & attached purchase action
  const stepper = shared.dsStepper({value: 4, min: 1, max: 4, size: 'md', label: '수량 <테스트>'});
  assert.match(stepper, /data-ds-stepper\b/u);
  assert.match(stepper, /role="spinbutton"/u);
  assert.match(stepper, /inputmode="numeric"/u);
  assert.match(stepper, /aria-label="수량 &lt;테스트&gt;"/u);
  assert.match(stepper, /ds-stepper__inc"[^>]*disabled/u, 'inc button must be disabled at max');
  assert.doesNotMatch(stepper, /ds-stepper__dec"[^>]*disabled/u, 'dec button must remain enabled above min');

  const qtyAction = shared.dsQtyAction({
    size: 'sm',
    stepper: {value: 2, min: 1, max: 8, size: 'lg'},
    button: {label: '2개 구매', variant: 'primary', size: 'lg'},
  });
  assert.match(qtyAction, /class="ds-qty-action ds-qty-action--sm"/u);
  assert.match(qtyAction, /class="ds-stepper ds-stepper--sm"/u, 'dsQtyAction must enforce uniform size on stepper');
  assert.match(qtyAction, /ds-btn--sm/u, 'dsQtyAction must enforce uniform size on button');
  assert.doesNotMatch(qtyAction, /ds-stepper--lg|ds-btn--lg/u);

  // Button group forces uniform size across adjacent buttons
  const group = shared.dsButtonGroup({
    layout: 'equal',
    size: 'sm',
    buttons: [
      {label: '취소', variant: 'secondary', size: 'lg'},
      {label: '<확인>', variant: 'primary', size: 'xs'},
    ],
  });
  assert.match(group, /data-layout="equal"/u);
  assert.match(group, /--ds-btn-cols:2/u);
  assert.equal((group.match(/ds-btn--sm/gu) || []).length, 2, 'dsButtonGroup must force uniform size across all children');
  assert.doesNotMatch(group, /ds-btn--(lg|xs)/u);
  assert.match(group, /&lt;확인&gt;/u, 'dsButton must escape HTML labels');

  // Tabs auto-layout: 2-4 => fixed, 5+ => scrollable
  const tabs3 = shared.dsTabs({
    id: 't3',
    label: '세 탭',
    tier: 'panel',
    value: 'a',
    items: [{id: 'a', label: 'A'}, {id: 'b', label: 'B'}, {id: 'c', label: 'C'}],
  });
  assert.match(tabs3, /class="ds-tabs ds-tabs--panel"/u);
  assert.match(tabs3, /data-layout="fixed"/u);
  assert.match(tabs3, /aria-selected="true" tabindex="0"/u);

  const tabs5 = shared.dsTabs({
    id: 't5',
    label: '다섯 탭',
    tier: 'panel',
    value: 'a',
    items: ['a', 'b', 'c', 'd', 'e'].map(k => ({id: k, label: k})),
  });
  assert.match(tabs5, /data-layout="scrollable"/u);

  // Badge count respects max cap
  assert.match(shared.dsBadge({variant: 'count', count: 142, max: 99}), />99\+</u);

  // Metric marks <= 25% HP as is-low
  assert.match(shared.dsMetric({label: 'HP', value: 20, max: 100, tone: 'hp'}), /class="ds-metric is-low"/u);
  assert.doesNotMatch(shared.dsMetric({label: 'HP', value: 80, max: 100, tone: 'hp'}), /is-low/u);

  // Standalone progress bar, compact empty state, status chip, duration formatter, and v2.3 primitives
  assert.match(shared.dsProgress({percent: 65, label: '진행', done: true, size: 'sm'}), /class="ds-progress ds-progress--sm" data-done="true" role="progressbar"/u);
  assert.match(shared.dsEmpty({description: '비어 있음', compact: true, iconName: ''}), /class="ds-empty ds-empty--compact"/u);
  assert.match(shared.dsStatusChip('가능', 'ok'), /class="ds-badge ds-badge--status yard-chip" data-tone="success"/u);
  assert.equal(shared.formatDuration(150), '2시간 30분');
  assert.equal(shared.formatDuration(1500), '1일 1시간');
  assert.match(shared.dsDisclosure({summary: '세부 정보', bordered: true, bodyHTML: '내용'}), /class="ds-disclosure ds-disclosure--bordered"/u);
  assert.match(shared.dsAlert({tone: 'warning', title: '주의', description: '재료 부족', tinted: true}), /class="ds-alert ds-alert--tinted" data-tone="warning" role="status"/u);
  assert.match(shared.dsToast({tone: 'success', badge: '알림', title: '완료'}), /class="ds-toast" data-tone="success" role="status"/u);
  assert.match(shared.dsRange({value: 50, size: 'sm', ariaLabel: '음량'}), /class="ds-range ds-range--sm"/u);
  assert.match(shared.dsMenu({label: '관리', items: [{label: '삭제', danger: true}]}), /class="ds-menu" role="menu"/u);
  assert.match(shared.dsKbd(['N', 'Esc']), /<kbd class="ds-kbd">N<\/kbd><kbd class="ds-kbd">Esc<\/kbd>/u);
  assert.match(shared.dsTable({columns: ['항목', {label: '금액', numeric: true}], rows: [['입금', '100동']]}), /class="ds-table"/u);
  assert.match(shared.dsSectionHead({kicker: 'TEST', title: '제목'}), /class="ds-section-head"/u);

  // Unified monochrome text-only currency (0 coin images, 0 coin SVGs, 0 per-unit color styling)
  const renderedWallet = money.renderMoney(1850, {all: true});
  assert.doesNotMatch(renderedWallet, /<img\b|<svg\b/iu, 'renderMoney must be text-only without coin images');
  assert.match(renderedWallet, /data-unit="gold"[^>]*><span class="ds-currency__label money-name"[^>]*>금<\/span><b>0<\/b>/u);
  assert.match(renderedWallet, /data-unit="silver"[^>]*><span class="ds-currency__label money-name"[^>]*>은<\/span><b>18<\/b>/u);
  assert.match(renderedWallet, /data-unit="copper"[^>]*><span class="ds-currency__label money-name"[^>]*>동<\/span><b>50<\/b>/u);
  assert.equal(money.formatCompactMoney(250), '은 2 · 동 50');
  assert.equal(money.formatCompactMoney(4), '동 4');
  const dsCur = shared.dsCurrency({gold: 0, silver: 18, copper: 50});
  assert.doesNotMatch(dsCur, /<img\b|<svg\b/iu, 'dsCurrency must be text-only without coin icons');
  assert.match(dsCur, /data-unit="silver"/u);

  const compCss = readFileSync(join(root, 'dist/ui/ds/components.css'), 'utf8');
  assert.match(compCss, /\.ds-modal__footer\s*\{[^}]*background:\s*transparent;/u, 'modal footer must match modal background');
  assert.doesNotMatch(compCss, /--ds-currency-(?:gold|silver|copper)/u, 'currency labels must not use per-unit color differentiation');
});

test('HTML entrypoints wire dist/ui/ds/tokens.css, components.css, and custom-select.js safely', () => {
  for (const file of ['index.html', 'design-system.html']) {
    const html = readFileSync(join(root, 'dist', file), 'utf8');
    const tokensIdx = html.indexOf('./ui/ds/tokens.css');
    const componentsIdx = html.indexOf('./ui/ds/components.css');
    const customSelectIdx = html.indexOf('./ui/ds/custom-select.js');
    assert.ok(tokensIdx > 0, `${file} must link ./ui/ds/tokens.css`);
    assert.ok(componentsIdx > tokensIdx, `${file} must link ./ui/ds/components.css after tokens.css`);
    assert.ok(customSelectIdx > 0, `${file} must load ./ui/ds/custom-select.js for universal custom dropdowns`);
  }
});

test('all feature UI screens respect zero-locked DS enforcement (0 UI inline SVGs, 0 non-standard tablists, balanced CSS)', () => {
  const jsFiles = readdirSync(uiDir)
    .filter(f => /\.(js|mjs)$/u.test(f) && f !== 'shared.js' && f !== 'design-guide.js')
    .sort();

  const untaggedSvgs = [];
  const invalidRoleSvgs = [];
  let annotatedSvgCount = 0;
  const badTablists = [];

  for (const file of jsFiles) {
    const src = readFileSync(join(uiDir, file), 'utf8');
    for (const match of src.matchAll(/<svg\b[^>]*>/giu)) {
      const tag = match[0];
      const roleMatch = tag.match(/\bdata-ds-svg=["']([^"']+)["']/u);
      if (!roleMatch) {
        untaggedSvgs.push(`${file}: ${tag.slice(0, 80)}`);
      } else if (!ALLOWED_SVG_ROLES.has(roleMatch[1])) {
        invalidRoleSvgs.push(`${file}: data-ds-svg="${roleMatch[1]}"`);
      } else {
        annotatedSvgCount += 1;
      }
    }
    const lines = src.split(/\r?\n/u);
    lines.forEach((line, idx) => {
      if (/role=["']tablist["']/u.test(line) && !/(?:ds-tabs|data-ds-tabs=)/u.test(line)) {
        badTablists.push(`${file}:${idx + 1}`);
      }
    });
  }

  // v2.4: scene/ 하위 스타일도 같은 래칫으로 센다.
  const cssFiles = [
    ...readdirSync(uiDir).filter(f => f.endsWith('.css')),
    ...readdirSync(join(uiDir, 'scene')).filter(f => f.endsWith('.css')).map(f => join('scene', f)),
  ].sort();
  let legacyCssRawHex = 0;
  const unbalancedCss = [];
  const shadowTokenHits = [];
  for (const file of cssFiles) {
    const cleaned = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    legacyCssRawHex += (cleaned.match(/#[0-9a-fA-F]{3,8}\b/gu) || []).length;
    // 사장 그림자 이름공간 + v2.4에서 걷은 1:1 재별칭(--tt-*, --kit-ready/rp/gold, --yard-* 의미 색)
    const shadow = cleaned.match(/--(?:pn|gw|pet)-[a-z0-9-]+|--tt-(?:bg|ink|ink-sub|border|shadow)\b|--kit-(?:ready|rp|gold)\b[a-z-]*|--yard-(?:warn|ok|tool|gear|art|dish)\b[a-z-]*/gu);
    if (shadow) shadowTokenHits.push(`${file} (${shadow.length})`);
    const opens = (cleaned.match(/\{/gu) || []).length;
    const closes = (cleaned.match(/\}/gu) || []).length;
    if (opens !== closes) unbalancedCss.push(`${file} (${opens}/{ vs ${closes}/})`);
  }

  assert.equal(
    untaggedSvgs.length,
    ENFORCEMENT_LOCKS.untaggedInlineUiSvg,
    `Untagged inline UI <svg> forbidden (found ${untaggedSvgs.length}): ${untaggedSvgs.join('; ')}. Use dsIcon()/sigil() or tag permanent non-icon SVGs with data-ds-svg="artwork|chart|brand|defs".`
  );
  assert.deepEqual(
    invalidRoleSvgs,
    [],
    `Invalid data-ds-svg roles (allowed: artwork, chart, brand, defs): ${invalidRoleSvgs.join(', ')}`
  );
  assert.ok(
    annotatedSvgCount <= ENFORCEMENT_LOCKS.annotatedNonIconSvgMax,
    `Annotated non-icon <svg> count (${annotatedSvgCount}) exceeded ceiling (${ENFORCEMENT_LOCKS.annotatedNonIconSvgMax}).`
  );
  assert.equal(
    badTablists.length,
    ENFORCEMENT_LOCKS.nonStandardTablists,
    `Non-standard role="tablist" forbidden (found ${badTablists.length}): ${badTablists.join(', ')}. Use dsTabs() / .ds-tabs / data-ds-tabs="panel".`
  );
  assert.deepEqual(
    unbalancedCss,
    [],
    `Every stylesheet under dist/ui/ must have balanced braces: ${unbalancedCss.join(', ')}`
  );
  assert.ok(
    legacyCssRawHex <= ENFORCEMENT_LOCKS.legacyCssRawHexMax,
    `Legacy CSS raw hex count (${legacyCssRawHex}) exceeded ceiling (${ENFORCEMENT_LOCKS.legacyCssRawHexMax}). Use --ds-* semantic tokens.`
  );
  assert.equal(
    shadowTokenHits.length,
    ENFORCEMENT_LOCKS.bannedShadowTokenRefs,
    `Retired shadow token namespaces and 1:1 aliases (--pn-*, --gw-*, --pet-*, --tt-bg…, --kit-ready…, --yard-warn…) must stay at 0 (found: ${shadowTokenHits.join(', ')}). Use --ds-* semantic tokens.`
  );
});

test('DS typography and surface contract: serif only on modal top headers, Paperlogy on modal body/currency, transparent bordered boxes', () => {
  const compCss = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));

  // Modal header title keeps display serif (Eulyoo1945)
  assert.match(
    compCss,
    /\.ds-modal__title\s*\{[^}]*font-family:\s*var\(--ds-font-display\)/u,
    '.ds-modal__title must use --ds-font-display (Eulyoo1945)'
  );

  // Content body titles & currency readouts must use Paperlogy (--ds-font-ui)
  for (const selector of [
    /\.ds-card__title\s*\{[^}]*font-family:\s*var\(--ds-font-ui\)/u,
    /\.ds-list-row__title\s*\{[^}]*font-family:\s*var\(--ds-font-ui\)/u,
    /\.ds-empty__title\s*\{[^}]*font-family:\s*var\(--ds-font-ui\)/u,
    /\.ds-currency__unit\s*>\s*b,\s*\.money-part\s*>\s*b\s*\{[^}]*font-family:\s*var\(--ds-font-ui\)/u,
  ]) {
    assert.match(compCss, selector, `Expected Paperlogy (--ds-font-ui) for ${selector}`);
  }

  // Bordered cards, empty panels, KV boxes, and chips must not fill with dark --ds-bg-deep slabs
  for (const selector of [
    /\.ds-card\s*\{[^}]*background:\s*transparent/u,
    /\.ds-empty\s*\{[^}]*background:\s*transparent/u,
    /\.ds-kv__item\s*\{[^}]*background:\s*transparent/u,
    /\.ds-chip\s*\{[^}]*background:\s*transparent/u,
  ]) {
    assert.match(compCss, selector, `Expected transparent fill (no dark black slab) for ${selector}`);
  }
});

test('small modal footers and ds-btn-group rows are never broken by unlayered display:flex or negative bleed', () => {
  const checks = [
    ['scene-refinement.css', /\.scene-travel-actions\s*\{[^}]*display:\s*flex/u],
    ['scene-refinement.css', /\.scene-travel-actions\s+\[data-travel-confirm\]\s*\{/u],
    ['tactical-dossier.css', /\.campfire-actions\s*\{[^}]*display:\s*flex/u],
    ['tactical-dossier.css', /\.campfire-actions\s+button\[type="submit"\]\s*\{/u],
    ['tactical-dossier.css', /\.presence-action-row\s*\{[^}]*display:\s*flex/u],
    ['game-settings.css', /\.settings-actions\s*\{[^}]*display:\s*flex/u],
    ['player-editor.css', /\.player-editor-actions\s*,\s*\.player-profile-head\s*\{[^}]*display:\s*flex/u],
    ['d3-theme.css', /\.scene-travel-dialog\s+\.scene-travel-actions[^}]*margin:\s*[^;]*-22px/u],
    ['d3-theme.css', /#map-dialog\s+\.tower-btn\.secondary:not\(\.visual-theme-btn\)/u],
    ['app.css', /\.tower-btn\.secondary\s*\{/u],
  ];
  for (const [file, pattern] of checks) {
    const css = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    assert.doesNotMatch(
      css,
      pattern,
      `${file} must not override .ds-btn-group / .ds-btn layout or bleed .scene-travel-actions outside the modal`
    );
  }
});

// ---------------------------------------------------------------------------
// v2.4 Contrast Matrix — tokens.css + d3-theme.css (+ custom accent CSS) are
// resolved like the browser does (custom properties resolve on the element that
// declares them, then inherit) and every text pair must keep WCAG AA (4.5:1),
// every state-bearing non-text fill 3:1, on both dark chrome and parchment.
// ---------------------------------------------------------------------------
function cssBlocks(css) {
  const out = [];
  const stack = [];
  let selStart = 0;
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i];
    if (ch === '{') { stack.push({at: i, sel: css.slice(selStart, i).trim()}); selStart = i + 1; }
    else if (ch === '}') {
      const open = stack.pop();
      if (open) {
        const body = css.slice(open.at + 1, i);
        if (!body.includes('{')) out.push({sel: open.sel.replace(/\s+/gu, ' '), body});
      }
      selStart = i + 1;
    } else if (ch === ';' && !stack.length) selStart = i + 1;
  }
  return out;
}
function declsOf(body) {
  const decls = {};
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/gu)) decls[m[1]] = m[2].trim();
  return decls;
}
function splitArgs(text) {
  const args = [];
  let depth = 0, cur = '';
  for (const ch of text) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    if (ch === ',' && depth === 0) { args.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}
function makeEnv(decls, parent = null) {
  const memo = new Map();
  const env = {
    get(name) {
      if (Object.hasOwn(decls, name)) {
        if (!memo.has(name)) { memo.set(name, null); memo.set(name, evaluate(decls[name], env)); }
        return memo.get(name);
      }
      return parent ? parent.get(name) : null;
    },
  };
  return env;
}
function evaluate(raw, env) {
  const v = String(raw).trim();
  if (v === 'transparent') return [0, 0, 0, 0];
  let m = v.match(/^#([0-9a-f]{3,8})$/iu);
  if (m) {
    let hx = m[1];
    if (hx.length === 3) hx = [...hx].map(c => c + c).join('');
    const n = hx.match(/../gu).map(x => parseInt(x, 16));
    return [n[0], n[1], n[2], n.length > 3 ? n[3] / 255 : 1];
  }
  m = v.match(/^rgba?\(([^)]*)\)$/iu);
  if (m) {
    const p = m[1].split(/[\s,/]+/u).filter(Boolean).map(Number);
    return [p[0], p[1], p[2], p[3] ?? 1];
  }
  m = v.match(/^var\((.*)\)$/su);
  if (m) {
    const [name, ...fb] = splitArgs(m[1]);
    const got = env.get(name);
    if (got !== null && got !== undefined) return got;
    return fb.length ? evaluate(fb.join(','), env) : null;
  }
  m = v.match(/^color-mix\(in srgb,(.*)\)$/su);
  if (m) {
    const [a, b] = splitArgs(m[1]);
    const pa = a.match(/^(.*?)\s+([\d.]+)%$/su);
    const pb = b.match(/^(.*?)\s+([\d.]+)%$/su);
    const ca = evaluate(pa ? pa[1] : a, env), cb = evaluate(pb ? pb[1] : b, env);
    if (!ca || !cb) return null;
    let wa = pa ? Number(pa[2]) / 100 : null, wb = pb ? Number(pb[2]) / 100 : null;
    if (wa === null) wa = 1 - (wb ?? 0.5);
    if (wb === null) wb = 1 - wa;
    const alpha = ca[3] * wa + cb[3] * wb;
    if (alpha === 0) return [0, 0, 0, 0];
    return [0, 1, 2].map(i => (ca[i] * ca[3] * wa + cb[i] * cb[3] * wb) / alpha).concat(alpha);
  }
  return v;
}
const over = (top, bottom) => {
  const a = top[3] + bottom[3] * (1 - top[3]);
  return [0, 1, 2].map(i => (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a).concat(a);
};
const luminanceOf = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
function lin(v) { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }
const contrastOf = (fg, bg) => {
  const f = fg[3] < 1 ? over(fg, bg) : fg;
  const a = luminanceOf(f), b = luminanceOf(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

test('v2.4 contrast matrix: 7 accents x dark/parchment keep AA text and 3:1 state fills', async () => {
  const tokens = stripCssComments(readFileSync(join(dsDir, 'tokens.css'), 'utf8'));
  const d3 = stripCssComments(readFileSync(join(uiDir, 'd3-theme.css'), 'utf8'));
  const tb = cssBlocks(tokens);
  const db = cssBlocks(d3);
  const root = declsOf(tb.find(b => b.sel === ':root').body);
  const crimsonTokens = declsOf(tb.find(b => /data-accent-theme="crimson"/u.test(b.sel)).body);
  const parchment = declsOf(tb.find(b => b.sel.startsWith('[data-surface="parchment"]')).body);
  const darkReset = declsOf(tb.find(b => b.sel === '[data-surface="dark"]').body);
  const d3Base = declsOf(db.find(b => b.sel === 'html[data-skin="field"][data-visual-theme="d3"]').body);
  const accentBlock = id => declsOf(db.find(b => b.sel === `html[data-skin="field"][data-visual-theme="d3"][data-accent-theme="${id}"]`)?.body || '');
  const {customAccentCSS} = await import('../dist/ui/accent-custom.js');

  const cases = ['ember', 'sky', 'jade', 'crimson', 'violet', 'gold'].map(id => [id, id === 'ember' ? {} : accentBlock(id)]);
  for (const hex of ['#4FB3A8', '#3355FF', '#FFE14D', '#9B9B9B', '#C2185B', '#7FDBFF']) {
    const css = customAccentCSS(hex);
    const block = cssBlocks(css).find(b => /data-visual-theme="d3"\]\[data-accent-theme="custom"\]$/u.test(b.sel));
    cases.push([`custom ${hex}`, declsOf(block.body)]);
  }

  const failures = [];
  const need = (label, fg, bg, min) => {
    const ratio = contrastOf(fg, bg);
    if (!(ratio >= min)) failures.push(`${label}: ${ratio.toFixed(2)} < ${min}`);
  };
  for (const [id, accent] of cases) {
    const html = makeEnv({...root, ...d3Base, ...accent, ...(id === 'crimson' ? crimsonTokens : {})});
    const surfaces = [
      ['dark', html],
      ['parchment', makeEnv(parchment, html)],
      ['dark-in-parchment', makeEnv(darkReset, makeEnv(parchment, html))],
    ];
    for (const [surface, env] of surfaces) {
      const t = name => env.get(name);
      const bg = t('--ds-bg-surface');
      const tag = `${id}/${surface}`;
      assert.ok(Array.isArray(bg), `${tag}: --ds-bg-surface must resolve to a color`);
      need(`${tag} ink-on-accent / accent-solid`, t('--ds-ink-on-accent'), t('--ds-accent-solid'), 4.5);
      need(`${tag} ink-on-accent / accent-hover`, t('--ds-ink-on-accent'), t('--ds-accent-hover'), 4.5);
      need(`${tag} accent-ink / surface`, t('--ds-accent-ink'), bg, 4.5);
      need(`${tag} accent-ink / accent-soft`, t('--ds-accent-ink'), over(t('--ds-accent-soft'), bg), 4.5);
      need(`${tag} accent-default (focus ring) / surface`, t('--ds-accent-default'), bg, 3);
      need(`${tag} accent-solid (state fill) / surface`, t('--ds-accent-solid'), bg, 3);
      // v2.4 묶음 6: 입력·칩·스테퍼·range 트랙 경계(비텍스트 1.4.11)
      need(`${tag} border-control / surface`, t('--ds-border-control'), bg, 3);
      need(`${tag} border-control / deep (input well)`, t('--ds-border-control'), t('--ds-bg-deep'), 3);
      for (const ink of ['primary', 'secondary', 'muted']) need(`${tag} ink-${ink}`, t(`--ds-ink-${ink}`), bg, 4.5);
      for (const tone of ['success', 'warning', 'danger', 'info']) {
        need(`${tag} status-${tone} / own tint`, t(`--ds-status-${tone}`), over(t(`--ds-status-${tone}-soft`), bg), 4.5);
      }
      need(`${tag} danger-ink / danger fill`, t('--ds-status-danger-ink'), t('--ds-status-danger'), 4.5);
      for (const rarity of ['common', 'uncommon', 'rare', 'epic', 'legendary']) {
        const color = t(`--ds-rarity-${rarity}`);
        need(`${tag} rarity-${rarity} / own 14% tint`, color, over([...color.slice(0, 3), 0.14], bg), 4.5);
      }
    }
  }
  assert.deepEqual(failures, [], `Contrast regressions:\n${failures.join('\n')}`);

  // Selected tab counts sit on an accent tint already: never stack a second tint.
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  assert.match(comp, /\[role="tab"\]\[aria-selected="true"\] :is\(\.ds-badge--count, \[data-ds-badge="count"\]\):not\(\[data-tone="rose"\]\) \{[^}]*background: transparent;/u);
  // Legacy hover fills carrying --d3-on-em text must use the AA-safe --d3-em-hover.
  assert.doesNotMatch(d3, /background:\s*var\(--d3-em-hi\)/u, 'hover fills must use var(--d3-em-hover)');
  // The low-contrast parchment grey #8E7F68 is tokenized (text → --ds-ink-on-parchment-muted, borders → --ds-border-parchment-strong).
  for (const file of readdirSync(uiDir).filter(f => f.endsWith('.css'))) {
    assert.doesNotMatch(readFileSync(join(uiDir, file), 'utf8'), /#8e7f68/iu, `${file} must not hardcode #8E7F68`);
  }
});

test('v2.4 primitive behaviour locks: fixed heights survive flex parents, closed modals stay hidden, pixel art scales by integers', () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  // min-height = height so a column-flex scroll parent can never squash fixed-height controls
  for (const [label, pattern] of [
    ['.ds-btn', /\.ds-btn \{[^}]*min-height: var\(--ds-btn-h, var\(--ds-btn-h-md\)\);/u],
    ['.ds-chip', /\.ds-chip \{[^}]*min-height: var\(--ds-chip-h-md\);/u],
    ['.ds-chip--sm', /\.ds-chip--sm \{[^}]*min-height: var\(--ds-chip-h-sm\);/u],
    ['.ds-input/.ds-select', /\.ds-input,\s*\.ds-select \{[^}]*min-height: var\(--ds-field-h-md\);/u],
    ['.ds-dropdown__trigger', /\.ds-dropdown__trigger \{[^}]*min-height: var\(--ds-field-h-md\);/u],
    ['.ds-stepper', /\.ds-stepper \{[^}]*min-height: var\(--ds-stepper-h, var\(--ds-btn-h-md\)\);/u],
    ['segmented', /\.ds-segmented \{[^}]*min-height: var\(--ds-tab-h-segmented\);/u],
    ['L2 tab', /\[data-ds-tabs="panel"\] > \[role="tab"\] \{[^}]*min-height: var\(--ds-tab-h-panel\);/u],
    ['count badge', /\[data-ds-badge="count"\] \{[^}]*min-height: var\(--ds-badge-h-count\);/u],
    ['page buttons', /\.ds-page-num \{[^}]*min-height: var\(--ds-btn-h-sm\);/u],
  ]) {
    assert.match(comp, pattern, `${label} must pin min-height to its fixed height`);
  }
  assert.match(comp, /dialog\.ds-modal:not\(\[open\]\) \{\s*display: none;/u, 'closed dialog.ds-modal must stay hidden');
  assert.match(comp, /\.ds-thumb--pixel > img \{[^}]*width: round\(down, 100%, 16px\);[^}]*image-rendering: pixelated;/u, 'pixel sprites snap to 16px multiples and use pixelated rendering');
  assert.match(comp, /\.ds-thumb--item > img \{[^}]*image-rendering: pixelated;/u, 'item thumbnails use pixelated rendering');
  assert.match(comp, /\.ds-tile__media > img \{[^}]*width: round\(down, 100%, 16px\);[^}]*image-rendering: pixelated;/u, 'tile media pixel icons snap to 16px multiples and stay crisp');
  assert.doesNotMatch(comp, /image-rendering:\s*crisp-edges/u, 'never override image-rendering: pixelated with crisp-edges (blurs in Chromium)');
  const kitCss = stripCssComments(readFileSync(join(uiDir, 'field-kit.css'), 'utf8'));
  assert.match(kitCss, /\.ds-tile__media\) img,[\s\S]*?\.kit-tile-art,\.kit-item-art,\.kit-inventory-art,\.kit-slot-art\)[\s\S]*?image-rendering:\s*pixelated;/u, 'bag and shop pixel icons enforce image-rendering: pixelated');
  assert.match(comp, /container: ds-pagination \/ inline-size;/u, 'pagination shrinks by its own width (container query)');
  assert.match(comp, /@container ds-pagination \(max-width: 380px\) \{[\s\S]*?\.ds-page-nav \{[^}]*height: 28px;/u, 'compact pagination keeps prev/next at the 28px number height');
});

test('v2.4 token references: every var(--ds-*) used in dist/ui resolves to a declared token', () => {
  const files = [];
  const walk = dir => {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      if (entry.isDirectory()) { if (entry.name !== 'vendor') walk(join(dir, entry.name)); }
      else if (/\.(css|js|mjs)$/u.test(entry.name)) files.push(join(dir, entry.name));
    }
  };
  walk(uiDir);
  const declared = new Set();
  const used = new Map();
  for (const file of files) {
    const raw = readFileSync(file, 'utf8');
    const src = file.endsWith('.css') ? stripCssComments(raw) : raw;
    for (const m of src.matchAll(/(--ds-[\w-]+)\s*:/gu)) declared.add(m[1]);
    for (const m of src.matchAll(/setProperty\(\s*['"`](--ds-[\w-]+)/gu)) declared.add(m[1]);
    for (const m of src.matchAll(/var\(\s*(--ds-[\w-]+)/gu)) {
      if (!used.has(m[1])) used.set(m[1], file.slice(uiDir.length + 1));
    }
  }
  const missing = [...used].filter(([name]) => !declared.has(name)).map(([name, file]) => `${name} (${file})`);
  assert.deepEqual(missing, [], `Undefined --ds-* tokens referenced: ${missing.join(', ')}`);
});

test('v2.4 custom-select runtime: one parchment truth, scale-safe segmented geometry, collision-safe fingerprints', async () => {
  const src = readFileSync(join(dsDir, 'custom-select.js'), 'utf8');
  assert.doesNotMatch(src, /PARCHMENT_SELECTOR/u, 'parchment detection must come from tokens.css (color-scheme), not a second selector list');
  assert.match(src, /colorScheme === 'light'/u);
  assert.match(src, /aria-labelledby/u, 'triggers named only by <label for> must reference that label');
  const {segGeometry, segFingerprint} = await import('../dist/ui/ds/custom-select.js');
  // transform: scale(.8) → screen rects are 80% of layout; geometry must come back in CSS px
  const g = segGeometry({left: 100, top: 50, width: 160, height: 25.6}, {left: 180, top: 51.6, width: 76.8, height: 22.4}, {offsetWidth: 200, clientLeft: 1, clientTop: 1});
  assert.deepEqual(g, {x: 99, y: 1, w: 96, h: 28});
  // scrollable tablists: thumb lives in scrolled content coordinates
  assert.equal(segGeometry({left: 0, top: 0, width: 300, height: 40}, {left: 20, top: 0, width: 60, height: 40}, {offsetWidth: 300, scrollLeft: 120}).x, 140);
  const mk = (label, acts) => ({dataset: {}, id: '', getAttribute: () => label, children: acts.map(([act, id, text]) => ({tagName: 'BUTTON', dataset: {act, id}, textContent: text}))});
  assert.notEqual(segFingerprint(mk('보기', [['view', 'list'], ['view', 'grid']])), segFingerprint(mk('보기', [['view', 'map'], ['view', 'grid']])), 'buttons sharing data-act must still be told apart by data-id');
  assert.equal(segFingerprint({...mk('x', []), dataset: {dsSegKey: 'shop-trade'}}), 'key:shop-trade');
  assert.match(src, /!prev\.el \|\| prev\.el === seg \|\| !prev\.el\.isConnected/u, 'FLIP only from the same control that was re-rendered');
});

// v2.4 묶음 3 — 접근성 계약 잠금
function tagAround(src, idx) {
  // 템플릿 문자열 속 태그 하나: 앞쪽 '<'부터 ${…} 깊이 0에서 처음 만나는 '>'까지.
  const start = src.lastIndexOf('<', idx);
  let depth = 0;
  for (let i = idx; i < src.length && i < idx + 1200; i++) {
    if (src.startsWith('${', i)) { depth++; i++; continue; }
    if (src[i] === '}' && depth > 0) { depth--; continue; }
    if (depth === 0 && (src[i] === '>' || src[i] === '`')) return src.slice(start, i);
  }
  return src.slice(start, idx + 1200);
}

test('v2.4 accessibility contracts: tab ARIA links, menu keyboard, close-button size, top-layer scope', async () => {
  const uiFiles = readdirSync(uiDir).filter(f => f.endsWith('.js')).sort();
  const missingControls = [];
  const missingLabelledby = [];
  for (const file of uiFiles) {
    const src = readFileSync(join(uiDir, file), 'utf8');
    for (const m of src.matchAll(/(?<!\[)role="tab"(?!list|panel)/gu)) {
      const tag = tagAround(src, m.index);
      // shared.js·field-kit.js는 attrs 문자열로 넘긴다 — 같은 문자열 안에서 확인
      const scope = tag.includes('<button') ? tag : src.slice(m.index, m.index + 240);
      if (!/aria-controls=/u.test(scope)) missingControls.push(`${file}:${src.slice(0, m.index).split('\n').length}`);
    }
    for (const m of src.matchAll(/(?<!\[)role="tabpanel"/gu)) {
      const tag = tagAround(src, m.index);
      if (!/aria-labelledby=/u.test(tag)) missingLabelledby.push(`${file}:${src.slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(missingControls, [], 'every role="tab" names its panel with aria-controls');
  assert.deepEqual(missingLabelledby, [], 'every role="tabpanel" takes its name from the selected tab (aria-labelledby)');

  // 메뉴 키보드 계약
  const prim = await import('../dist/ui/ds/primitives.js');
  for (const name of ['dsBindMenus', 'dsMenuKeydown', 'dsCloseMenu', 'dsMenuItems', 'dsMenuTrigger']) assert.equal(typeof prim[name], 'function', name);
  assert.match(prim.dsMenu({id: 'm1', items: [{label: '가'}]}), /role="menu" id="m1"[\s\S]*role="menuitem" tabindex="-1"/u);
  assert.match(readFileSync(join(dsDir, 'custom-select.js'), 'utf8'), /dsBindMenus\(root\.ownerDocument\)/u, 'custom-select boot binds the menu contract once');
  const focused = [];
  let clicks = 0;
  const trigger = {
    getAttribute: name => ({'aria-controls': 'm1', 'aria-expanded': 'true'})[name] ?? null,
    dataset: {}, isConnected: true,
    click() { clicks++; },
    focus() { focused.push('trigger'); },
  };
  const menu = {
    id: 'm1', parentElement: null,
    ownerDocument: {querySelectorAll: () => [trigger], body: {}},
    querySelectorAll: () => items,
  };
  const items = ['이름 바꾸기', '분양 보내기', '놓아주기'].map(text => ({
    textContent: text,
    focus() { focused.push(text); },
    closest(sel) { return sel === '[role="menuitem"]' ? this : sel === '[role="menu"]' ? menu : null; },
  }));
  const press = (key, at = 0) => {
    const ev = {key, target: items[at], defaultPrevented: false, stopped: false,
      preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.stopped = true; }};
    prim.dsMenuKeydown(ev);
    return ev;
  };
  press('ArrowDown', 2); press('ArrowUp', 0); press('End', 0); press('Home', 2); press('놓', 0);
  assert.deepEqual(focused, ['이름 바꾸기', '놓아주기', '놓아주기', '이름 바꾸기', '놓아주기'], 'wraps with arrows, Home/End, typeahead');
  const esc = press('Escape', 1);
  assert.ok(esc.defaultPrevented && esc.stopped, 'Esc is consumed before window-level shortcuts');
  assert.equal(clicks, 1, 'Esc closes by toggling the expanded trigger');
  assert.equal(focused.at(-1), 'trigger', 'focus returns to the trigger');

  // 손으로 쓴 관리 메뉴·명령 목록
  const cats = readFileSync(join(uiDir, 'cats.js'), 'utf8');
  const ranch = readFileSync(join(uiDir, 'ranch.js'), 'utf8');
  const views = readFileSync(join(uiDir, 'views.js'), 'utf8');
  assert.match(cats, /aria-haspopup="menu" aria-expanded="\$\{menuOpen\}" aria-controls="cat-more-menu-/u);
  assert.match(ranch, /aria-haspopup="menu" aria-expanded="\$\{menuOpen\}" aria-controls="ranch-more-menu-/u);
  assert.match(views, /<ul role="menu"[^>]*>/u);
  assert.match(views, /<li role="none">/u);

  // 닫기 단추: DS 규격(.ds-btn--icon.ds-btn--sm)을 크기·!important로 덮어쓰지 않는다
  for (const file of ['d3-theme.css', 'notice-center.css', 'news.css']) {
    const css = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    for (const rule of css.matchAll(/([^{}]*\.(?:popup-close|window-control)[^{}]*)\{([^}]*)\}/gu)) {
      const [, sel, body] = rule;
      if (/:not\(\.ds-btn\)/u.test(sel)) continue;
      assert.doesNotMatch(body, /(?:^|;)\s*(?:min-)?(?:width|height)\s*:/u, `${file}: ${sel.trim()} must not resize the DS close button`);
      assert.doesNotMatch(body, /!important/u, `${file}: ${sel.trim()} must not force colours`);
    }
  }

  // 상단 레이어 범위: 툴팁·화면 알림이 열린 팝오버 위에 보인다
  assert.match(readFileSync(join(uiDir, 'tooltip.js'), 'utf8'), /closest\?\.\(':popover-open'\)/u);
  const intel = readFileSync(join(uiDir, 'tactical-intel.js'), 'utf8');
  assert.match(intel, /function promoteToastHost/u);
  assert.match(intel, /querySelectorAll\(':popover-open'\)/u);
  assert.match(stripCssComments(readFileSync(join(uiDir, 'tactical-dossier.css'), 'utf8')), /\.dossier-toast-container:popover-open \{[^}]*inset: auto;[^}]*background: transparent;/u);
});

// v2.4 묶음 5 — 레거시 감축 잠금
test('v2.4 legacy reduction: no retired themes, tokenised global layers, no size overrides on DS buttons', () => {
  const files = [
    ...readdirSync(uiDir).filter(f => f.endsWith('.css')),
    ...readdirSync(join(uiDir, 'scene')).filter(f => f.endsWith('.css')).map(f => join('scene', f)),
  ];
  const deadTheme = [];
  const hardLayers = [];
  const sizeOverrides = [];
  for (const file of files) {
    const css = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    if (/\[data-theme="day"\]|:not\(\[data-visual-theme="d3"\]\)|\[data-visual-theme="(?:original|rpg)"\]|\[data-dark="true"\]|\[data-input-method=/u.test(css)) deadTheme.push(file);
    for (const m of css.matchAll(/z-index\s*:\s*(\d+)/gu)) if (Number(m[1]) >= 500) hardLayers.push(`${file}:${m[1]}`);
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
      const [, sel, body] = m;
      if (!/(?:^|;)\s*(?:min-)?(?:height|font-size|padding|font-family|letter-spacing)\s*:[^;]*!important/u.test(body)) continue;
      for (const part of sel.split(/,(?![^(]*\))/u)) {
        const subject = part.trim().split(/\s+|>|\+|~(?![^(]*\))/u).filter(Boolean).at(-1) || '';
        if (/\.(?:tower-btn|cat-btn|kit-action|sb-job-button|ds-btn)\b/u.test(subject) && !/:not\([^)]*\.ds-btn/u.test(subject)) sizeOverrides.push(`${file}: ${part.trim().slice(-90)}`);
      }
    }
  }
  assert.deepEqual(deadTheme, [], 'single D-3 theme: day / original / rpg / non-d3 / never-set state blocks are gone');
  assert.deepEqual(hardLayers, [], 'global stacking layers (>= 500) use --ds-z-* tokens');
  assert.deepEqual(sizeOverrides, [], 'legacy co-classes must not force DS button size with !important (guard with :not(.ds-btn))');
  // 직접 고르기 포인트도 폐기 테마 규칙을 만들지 않는다
  const accentCustom = readFileSync(join(uiDir, 'accent-custom.js'), 'utf8');
  assert.doesNotMatch(accentCustom, /data-visual-theme="(?:original|rpg)"|data-theme="day"/u);
  // scene/ 정리: 사장 클래스 규칙 없이 작게 유지(이전 대화형 앱 잔재 645줄 → 장면 아이콘·셀렉트·서랍만)
  const sceneDs = readFileSync(join(uiDir, 'scene', 'design-system.css'), 'utf8');
  assert.ok(sceneDs.length < 8000, `scene/design-system.css should stay trimmed (now ${sceneDs.length} chars)`);
  assert.doesNotMatch(sceneDs, /\.(?:bookmark|conversation-row|backup|extra-character|memory-floating|receipt-head)\b/u);
});

// v2.4 묶음 4 — 화면 이관 잠금
test('v2.4 screen migration: no plain UI glyphs on core screens, neutral currency text, DS quantity and close controls', async () => {
  const {createGame, validateRecord} = await import('../dist/game/engine.js');
  const {renderStatusNotebook} = await import('../dist/ui/status-notebook.js');
  const {backyardWindowView, houseWindowView} = await import('../dist/ui/yard.js');
  const {fieldKitPanel} = await import('../dist/ui/field-kit.js');
  const {sceneView} = await import('../dist/ui/views.js');
  const {gameSettingsView} = await import('../dist/ui/game-settings.js');
  const state = createGame({name: '검수', sheet: {level: '12', stats: {STR: 10, DEX: 10, INT: 10, VIT: 10, WIS: 10, LUK: 10}, resources: {hp: 100, maxHp: 100, mp: 40, maxMp: 40}}});
  const floors = Array.from({length: 62}, (_, n) => n);
  state.place = 'tower0';
  state.visited.push(...floors.map(n => 'tower' + n));
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor: 0, highestFloor: 61, exploredFloors: floors, clearedFloors: floors.filter(n => n <= 60), observedFloors: floors.slice(1).filter(n => n <= 60), hornObserved: true});
  state.field.coins = 500;
  validateRecord(state);
  const quiet = console.error; console.error = () => {};
  const screens = {};
  try {
    for (const tab of ['status', 'quest', 'job', 'gear', 'bag']) screens['notebook:' + tab] = renderStatusNotebook(state, tab, {activeOnly: true});
    for (const tab of ['cats', 'garden', 'gate']) screens['yard:' + tab] = backyardWindowView(state, {tab});
    screens['house:pantry'] = houseWindowView(state, {tab: 'kitchen', kitchen: {sub: 'pantry'}});
    for (const tab of ['quests', 'bag', 'shop']) screens['kit:' + tab] = fieldKitPanel(state, tab);
    screens.scene = sceneView({state});
    screens.settings = gameSettingsView({state, visualTheme: 'd3', accentTheme: 'ember'});
  } finally { console.error = quiet; }
  // 금지 평문 기호(체크·빈 원·마름모·점·별·외부 링크·삼각 캐럿·정렬/메뉴 화살표·닫기·저울). 값 사이 「→」는 문장 표기라 허용.
  const banned = /[✓○◇◆●★☆↗↘▾▴↓↑✕⚖]/u;
  const hits = [];
  for (const [name, html] of Object.entries(screens)) {
    const visible = html.replace(/<svg[\s\S]*?<\/svg>/gu, '');
    for (const m of visible.matchAll(/>([^<]+)<|(?:title|aria-label)="([^"]*)"/gu)) {
      const text = m[1] ?? m[2];
      if (banned.test(text)) hits.push(`${name}: ${text.trim().slice(0, 40)}`);
    }
  }
  assert.deepEqual(hits, [], 'UI glyphs must be LAICON dsIcon()/ds-badge (exceptions: reply-controls 선언 ✓/응답 수신 ✓, pet bubbles)');
  // 「N닢」 재화 표기는 UI 경계에서 중립 표기로
  const money = await import('../dist/ui/money.js');
  assert.equal(money.normalizeCurrencyText('동화 30닢이 필요해. 은화 1닢 · 할인 −2닢'), '동 30이 필요해. 은 1 · 할인 동 −2');
  assert.equal(money.formatCoinPhrase(150), '은 1 · 동 50');
  assert.match(readFileSync(join(uiDir, 'tactical-intel.js'), 'utf8'), /h\(normalizeCurrencyText\(text\)\)/u, 'toasts normalise currency text');
  assert.match(readFileSync(join(uiDir, 'tooltip.js'), 'utf8'), /escapeHTML\(normalizeCurrencyText\(text\)\)/u, 'tooltips normalise currency text');
  for (const file of ['climber-book-mail.js', 'bank.js']) assert.doesNotMatch(readFileSync(join(uiDir, file), 'utf8'), /\d\s*닢|\}닢|'닢/u, `${file}: UI currency uses neutral text`);
  // 주방 장보기: 고정 묶음 「1개 | 5개」 대신 수량 토글 결합
  assert.match(screens['house:pantry'], /data-ds-qty-action>[\s\S]*?data-act="kitchen-buy"/u);
  assert.doesNotMatch(screens['house:pantry'], /<span>5개<\/span>/u);
  // D2: 거처 일기 글리프는 도메인 선화 예외, 닫기는 반드시 dsIcon('x')
  const diary = readFileSync(join(uiDir, 'residence-diary.js'), 'utf8');
  assert.doesNotMatch(diary, /icon\('close'/u);
  assert.match(diary, /btn\('dismiss',dsIcon\('x'/u);
  // 버튼 순서: 왼쪽 보조 · 오른쪽 실행 — 소식 카드의 현장 RP(주)는 대화(보조) 뒤에 온다
  const news = readFileSync(join(uiDir, 'world-events.js'), 'utf8');
  assert.ok(news.indexOf("talkBtn + '<button type=\"button\" class=\"ds-btn ds-btn--primary") > 0);
  // 모달·수첩 본문 숫자는 UI 글꼴 + tabular-nums (세리프·고정폭 금지)
  const od = stripCssComments(readFileSync(join(uiDir, 'outer-dungeon.css'), 'utf8'));
  assert.doesNotMatch(od, /font-family:\s*var\(--ds-font-numeric\)/u);
  assert.doesNotMatch(stripCssComments(readFileSync(join(uiDir, 'tower.css'), 'utf8')), /IBM Plex Mono|SFMono|Consolas/u);
  // 탭 헬퍼는 DS 한 벌로 위임
  assert.match(readFileSync(join(uiDir, 'shared.js'), 'utf8'), /return dsTabsKeydown\(event\);/u);
});

// v2.4 묶음 6 — 모션·인터렉션 잠금
test('v2.4 motion & interaction: overlay entry motion, reduced motion, sliding tabs, range fill, control borders, dialog controller', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  for (const sel of ['dialog.ds-modal[open]', '.ds-dropdown__menu--floating:popover-open', '.ds-toast']) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    assert.match(comp, new RegExp(`@starting-style \\{\\s*${esc} \\{[^}]*opacity: 0;`, 'u'), `${sel} has an entry transition`);
  }
  assert.doesNotMatch(comp, /@starting-style \{\s*\.ds-menu\b/u, 're-rendered .ds-menu must not animate on every render');
  // 동작 줄이기: 새 오버레이·슬라이딩·디스클로저 포함, 벤더/새 의사 요소는 목록에 섞지 않는다(규칙 전체가 버려짐)
  const reduced = comp.slice(comp.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const sel of ['dialog.ds-modal', '.ds-toast', '.ds-dropdown__menu--floating', '[data-ds-tabs-slide][data-ds-seg-anim="true"]::after', '.ds-disclosure::details-content']) assert.ok(reduced.includes(sel), `reduced motion covers ${sel}`);
  for (const m of comp.matchAll(/([^{}]+)\{[^{}]*\}/gu)) {
    const parts = m[1].split(/,(?![^(]*\))/u).map(x => x.trim()).filter(Boolean);
    if (parts.length < 2) continue;
    const vendor = parts.filter(x => /::(?:-webkit-|-moz-|details-content)/u.test(x));
    assert.ok(vendor.length === 0 || vendor.length === parts.length && new Set(vendor.map(x => x.match(/::(-webkit-|-moz-|details-content)/u)[1])).size === 1, `vendor pseudo-elements must not share a selector list: ${m[1].trim().slice(0, 80)}`);
  }
  // 디스클로저 높이 전환은 지원 브라우저·디스클로저 안에서만
  assert.match(comp, /@supports selector\(::details-content\) \{\s*\.ds-disclosure \{\s*interpolate-size: allow-keywords;/u);
  // range 채움
  assert.match(comp, /\.ds-range \{[^}]*linear-gradient\(to right, var\(--ds-accent-solid\) var\(--ds-range-pct, 0%\), var\(--ds-border-control\)/u);
  const prim = await import('../dist/ui/ds/primitives.js');
  assert.equal(prim.dsRangePercent(25, 0, 50), 50);
  assert.equal(prim.dsRangePercent(5, 10, 20), 0);
  assert.match(prim.dsRange({value: 30, min: 0, max: 60}), /style="--ds-range-pct: 50%"/u);
  assert.match(readFileSync(join(dsDir, 'custom-select.js'), 'utf8'), /dsSyncRange\(event\.target\)/u);
  // 슬라이딩 밑줄(옵트인)
  assert.match(prim.dsTabs({items: [{id: 'a', label: '가'}], tier: 'primary', slide: true}), /data-ds-tabs-slide/u);
  assert.doesNotMatch(prim.dsTabs({items: [{id: 'a', label: '가'}], tier: 'segmented', slide: true}), /data-ds-tabs-slide/u);
  assert.match(readFileSync(join(dsDir, 'custom-select.js'), 'utf8'), /const SEG_SELECTOR = '[^']*\[data-ds-tabs-slide\]'/u);
  assert.match(comp, /\[data-ds-tabs-slide\]\[data-ds-seg-ready="true"\]::after \{[^}]*transform: translateX\(var\(--ds-seg-x, 0px\)\);/u);
  // 입력류 경계는 --ds-border-control(비텍스트 3:1, 대비 행렬에서 계산)
  for (const sel of ['.ds-chip', '.ds-textarea', '.ds-dropdown__trigger', '.ds-stepper', '.ds-segmented']) {
    const esc = sel.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    assert.match(comp, new RegExp(`${esc} \\{[^}]*border: 1px solid var\\(--ds-border-control\\);`, 'u'), `${sel} uses the 3:1 control border`);
  }
  // 대화상자 제어기
  assert.equal(typeof prim.dsOpenDialog, 'function');
  const log = [];
  const listeners = {};
  const opener = {isConnected: true, focus: () => log.push('focus-opener')};
  const dialog = {
    open: false, returnValue: '',
    ownerDocument: {activeElement: opener},
    addEventListener: (type, fn) => { listeners[type] = fn; },
    removeEventListener: () => {},
    showModal() { this.open = true; log.push('showModal'); },
    close(v) { this.open = false; this.returnValue = v ?? ''; listeners.close?.(); },
    getBoundingClientRect: () => ({left: 0, top: 0, right: 10, bottom: 10}),
  };
  const ctl = prim.dsOpenDialog(dialog, {onClose: () => log.push('onClose')});
  ctl.close('ok');
  assert.deepEqual(log, ['showModal', 'onClose', 'focus-opener']);
  assert.match(readFileSync(join(uiDir, 'outer-dungeon.js'), 'utf8'), /dsOpenDialog\(modal, \{opener: button/u);
});

// v2.4 묶음 7 — 문서·가이드·코드 3자 동기화 잠금
test('v2.4 three-way sync: documented tokens exist, guide speaks v2.4 in Korean, icons are registered', async () => {
  const doc = readFileSync(join(root, 'docs', 'DESIGN-SYSTEM.md'), 'utf8');
  assert.match(doc, /v2\.4/u);
  const spec = doc.split('## 6. v2.4 변경 기록')[0]; // 변경 기록은 걷어 낸 토큰 이름을 역사로 남긴다
  const dsCss = readFileSync(join(dsDir, 'tokens.css'), 'utf8') + readFileSync(join(dsDir, 'components.css'), 'utf8');
  const declared = [...new Set([...dsCss.matchAll(/(--ds-[a-z0-9-]+)\s*:/gu)].map(m => m[1]))];
  const runtime = new Set(['--ds-btn-cols', '--ds-seg-x', '--ds-seg-y', '--ds-seg-w', '--ds-seg-h', '--ds-range-pct']);
  const unknown = [];
  for (const m of spec.matchAll(/--ds-[a-z0-9-]*[a-z0-9](-\*|-?\{[^}]*\})?/gu)) {
    const base = m[0].replace(/-?(\*|\{[^}]*\})$/u, '').replace(/-$/u, '');
    const family = Boolean(m[1]);
    const ok = runtime.has(base) || (family ? declared.some(d => d === base || d.startsWith(base + '-')) : declared.includes(base));
    if (!ok) unknown.push(m[0]);
  }
  assert.deepEqual([...new Set(unknown)], [], 'every --ds-* token named in DESIGN-SYSTEM.md must exist in tokens.css/components.css');
  // 리빙 가이드: 판 표기 v2.4, 한국어 목차, 표면 전환은 세그먼트, 프리미티브가 받는 이름(description)만 넘긴다
  const html = readFileSync(join(root, 'dist', 'design-system.html'), 'utf8');
  assert.doesNotMatch(html, /v2\.3/u);
  assert.match(html, /디자인 시스템 v2\.5/u);
  assert.doesNotMatch(html.match(/<nav class="guide-nav"[\s\S]*?<\/nav>/u)[0], /Overview|Foundation|Iconography|Data Representation|Do &amp; Don't/u);
  const guide = readFileSync(join(uiDir, 'design-guide.js'), 'utf8');
  assert.doesNotMatch(guide, /ds(?:Checkbox|Switch)\(\{[^}]*\bhint:/u, 'dsCheckbox/dsSwitch take description, not hint');
  assert.doesNotMatch(guide, /\{value: '[a-z]+', label: '[^']*', hint:/u, 'radio options take description, not hint');
  assert.match(guide, /class="ds-segmented ds-segmented--sm" role="group" aria-label="미리보기 표면"/u);
  assert.match(guide, /최신 v2\.5/u);
  // dsIcon('이름') 문자열은 모두 등록된 LAICON 이름
  const names = new Set(ICON_NAMES);
  const missingIcons = [];
  for (const file of readdirSync(uiDir).filter(f => f.endsWith('.js'))) {
    const src = readFileSync(join(uiDir, file), 'utf8');
    for (const m of src.matchAll(/dsIcon\(\s*'([a-z0-9-]+)'\s*[,)]/gu)) if (!names.has(m[1])) missingIcons.push(`${file}:${m[1]}`);
  }
  assert.deepEqual(missingIcons, [], 'dsIcon() names must exist in scene/icons.mjs');
});

// v2.5 묶음 A — 기반 레이아웃 잠금
test('v2.5 layout foundation: window anatomy, stage-aside split, breakpoint allowlist', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  assert.match(comp, /\[data-ds-window\] \{[^}]*container: ds-window \/ inline-size;/u);
  assert.match(comp, /\[data-ds-window\] > \[data-ds-window-part="footer"\] \{[^}]*margin-top: auto;/u);
  assert.match(comp, /\[data-ds-split\] > :not\(\[data-ds-split-part\]\) \{[^}]*grid-column: 1 \/ -1;/u, 'non-part children (notices) span the first row');
  assert.match(comp, /@container ds-window \(min-width: 960px\) \{[\s\S]*?\[data-ds-split="stage-aside"\] \{[^}]*grid-template-columns: var\(--ds-split-stage\) minmax\(var\(--ds-split-aside-min\), 1fr\);/u);
  // 뒤뜰·안채 2열 화면 6종은 DS 분할을 쓰고, 레거시가 2열 틀을 다시 덮지 않는다
  for (const file of ['cats.js', 'kitchen.js', 'laboratory.js', 'ranch.js', 'wardrobe.js', 'yard.js']) {
    const src = readFileSync(join(uiDir, file), 'utf8');
    assert.match(src, /class="yard-pane is-pet-layout[^"]*" data-ds-split="stage-aside"/u, file);
    assert.match(src, /class="yard-pet-left" data-ds-split-part="main"/u, file);
    assert.match(src, /class="yard-pet-right" data-ds-split-part="aside"/u, file);
  }
  assert.match(readFileSync(join(uiDir, 'yard.js'), 'utf8'), /class="yard-window" data-ds-window>/u);
  const d3 = stripCssComments(readFileSync(join(uiDir, 'd3-theme.css'), 'utf8'));
  assert.doesNotMatch(d3, /\.yard-pane\.is-pet-layout[^{]*\{[^}]*grid-(?:row|template-columns)/u);
  assert.doesNotMatch(d3, /\.yard-pane \{\s*display:grid !important/u, 'generic yard-pane grid must exclude [data-ds-split] panes');
  // 기준점 허용 목록: @media 480 · 960/961, @container 380(부품) · 480 · 720 · 960. 레거시 밖 값은 래칫(늘리지 않는다).
  const mediaAllowed = new Set(['480', '960', '961']);
  const containerAllowed = new Set(['380', '480', '720', '960']);
  let mediaOutside = 0, containerOutside = 0;
  for (const file of readdirSync(uiDir).filter(f => f.endsWith('.css'))) {
    const css = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    for (const m of css.matchAll(/@(media|container)[^{]*/gu)) {
      const vals = [...m[0].matchAll(/width\s*:\s*([\d.]+)px/gu)].map(x => x[1]);
      if (!vals.length) continue;
      const allowed = m[1] === 'media' ? mediaAllowed : containerAllowed;
      if (vals.some(v => !allowed.has(v))) m[1] === 'media' ? mediaOutside++ : containerOutside++;
    }
  }
  for (const m of comp.matchAll(/@(media|container)[^{]*/gu)) {
    for (const v of [...m[0].matchAll(/width\s*:\s*([\d.]+)px/gu)].map(x => x[1])) {
      assert.ok((m[1] === 'media' ? mediaAllowed : containerAllowed).has(v), `DS components use only allowed breakpoints: ${m[0].trim()}`);
    }
  }
  assert.ok(mediaOutside <= 98, `@media widths outside the allowlist must not grow (now ${mediaOutside}, ceiling 98)`);
  assert.ok(containerOutside <= 36, `@container widths outside the allowlist must not grow (now ${containerOutside}, ceiling 36)`);
});

// v2.5 묶음 B — 정보 표시 잠금
test('v2.5 info display: status bar, hint, tile, inspector, interactive list row adopted on reference screens', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  const tokens = readFileSync(join(dsDir, 'tokens.css'), 'utf8');
  for (const t of ['--ds-space-0-5: 2px', '--ds-space-1-5: 6px', '--ds-status-bar-h: 38px', '--ds-tile-h: 124px', '--ds-tile-media: 38px', '--ds-list-row-media: 44px', '--ds-inspector-media: 78px']) assert.ok(tokens.includes(t), t);
  assert.match(comp, /\.ds-status-bar \{[^}]*flex-wrap: wrap;[^}]*min-height: var\(--ds-status-bar-h\);/u);
  assert.match(comp, /\.ds-status-bar__end \{[^}]*margin-inline-start: auto;/u);
  assert.match(comp, /\.ds-hint \{[^}]*font-size: var\(--ds-text-meta\);/u);
  assert.match(comp, /\.ds-tile \{[^}]*height: var\(--ds-tile-h\);/u);
  assert.match(comp, /\.ds-tile:is\(\[aria-pressed="true"\], \[aria-selected="true"\]\)/u);
  assert.match(comp, /\.ds-inspector__top \{[^}]*grid-template-columns: var\(--ds-inspector-media\) minmax\(0, 1fr\);/u);
  assert.match(comp, /\.ds-list-row--interactive \{[^}]*width: 100%;/u);
  assert.match(comp, /\.ds-list-row \{[^}]*border: 0;/u, 'list row must reset native button borders');
  assert.match(shared.dsStatusBar({start: 'a', end: 'b'}), /^<div class="ds-status-bar">a<div class="ds-status-bar__end">b<\/div><\/div>$/u);
  assert.match(shared.dsTile({name: '가', selected: true}), /<button type="button" class="ds-tile" aria-pressed="true">/u);
  assert.match(shared.dsListRow({interactive: true, title: '가'}), /^<li class="ds-list-item"><button type="button" class="ds-list-row ds-list-row--interactive" aria-pressed="false">/u);
  assert.match(shared.dsInspector({emptyText: '비었다'}), /class="ds-inspector ds-inspector--empty"[\s\S]*class="ds-empty ds-empty--compact"/u);
  assert.match(shared.dsHint('긴 설명', {clamp: true}), /data-clamp="2" title="긴 설명"/u);
  // 채택 화면
  const src = f => readFileSync(join(uiDir, f), 'utf8');
  for (const f of ['cats.js', 'yard.js', 'kitchen.js', 'laboratory.js', 'ranch.js', 'wardrobe.js', 'yard-gate.js']) {
    assert.match(src(f), /dsStatusBar\(\{className:'yard-status/u, `${f} status strip uses dsStatusBar`);
  }
  for (const f of ['kitchen.js', 'laboratory.js', 'wardrobe.js']) {
    assert.match(src(f), /class="yard-bench ds-inspector kx-hero/u, `${f} hero uses ds-inspector`);
    assert.match(src(f), /class="ds-list-row ds-list-row--interactive ds-list-row--boxed kx-row/u, `${f} rows are DS row buttons`);
  }
  assert.match(src('field-kit.js'), /class="ds-tile kit-shop-tile"/u);
  assert.match(src('ranch.js'), /class="ds-section-head ranch-facility-bar"/u);
  // 옮긴 옛 클래스는 다시 쓰지 않는다
  const legacy = /class="[^"]*\b(?:yard-head|yard-head-note|yard-sub-note|kx-hero-note|kit-hint|kit-tile-(?:head|copy|title|name|sub|bottom|meta|badges|ico)|kx-row-body|kx-row-top|kx-hero-(?:top|info|title|meta|acts)|yard-status-acts)\b/u;
  const offenders = readdirSync(uiDir).filter(f => f.endsWith('.js') && legacy.test(readFileSync(join(uiDir, f), 'utf8')));
  assert.deepEqual(offenders, [], 'migrated legacy info-display classes must stay at 0');
  const legacyCss = readdirSync(uiDir).filter(f => f.endsWith('.css')).map(f => stripCssComments(readFileSync(join(uiDir, f), 'utf8'))).join('\n');
  assert.doesNotMatch(legacyCss, /\.kit-shop-tile/u, 'shop tile frame belongs to .ds-tile');
  assert.doesNotMatch(legacyCss, /\.yard-head\b|\.kx-hero-(?:top|info|title|meta|acts)\b|\.kx-row-(?:body|top)\b/u);
  assert.doesNotMatch(legacyCss, /\.yard-status \{[^}]*(?:border|background|min-height)/u, 'status strip box belongs to .ds-status-bar');
  // 화면별 정보 표시 클래스 래칫(늘리지 않는다)
  const fam = {head: [/-(?:head|header)$/u, 101], note: [/-(?:note|hint|foot)$/u, 84], status: [/-(?:status|strip)$/u, 30], inspector: [/-(?:inspector|detail|hero|focus-card)$/u, 28], tile: [/-(?:tile|card)$/u, 45]};
  for (const [name, [re, ceiling]] of Object.entries(fam)) {
    const names = new Set();
    for (const f of readdirSync(uiDir).filter(x => x.endsWith('.js') && !x.startsWith('design-guide'))) {
      const s = readFileSync(join(uiDir, f), 'utf8');
      const lists = [...s.matchAll(/class="([^"]*)"/gu), ...s.matchAll(/className\s*:\s*'([^']*)'/gu)].map(m => m[1]);
      for (const list of lists) for (const c of list.split(/\s+/u)) {
        const base = c.split('$')[0];
        if (base && !base.startsWith('ds-') && re.test(base)) names.add(base);
      }
    }
    assert.ok(names.size <= ceiling, `custom ${name} classes must not grow (now ${names.size}, ceiling ${ceiling})`);
  }
});

// v2.5 묶음 C — 입력 · 제어 잠금
test('v2.5 input & control: setting row, search, filter bar, link/busy buttons, xs quantity, composer, button hierarchy', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  for (const re of [
    /\.ds-setting-row \{[^}]*justify-content: space-between;/u,
    /\.ds-setting-row__copy \{[^}]*flex: 1 1 var\(--ds-setting-copy-w\);/u,
    /\.ds-search:has\(> \.ds-input:placeholder-shown\) > \.ds-search__clear \{[^}]*display: none;/u,
    /\.ds-filter-bar > \.ds-chip-group \{[^}]*flex: 1 0 100%;/u,
    /\.ds-btn\[aria-busy="true"\] \{[^}]*pointer-events: none;/u,
    /\.ds-btn--link \{[^}]*border-bottom: 1px solid var\(--ds-border-default\);/u,
    /\.ds-stepper--xs \{[^}]*--ds-stepper-h: var\(--ds-btn-h-xs\);/u,
    /\.ds-qty-action--xs \{[^}]*width: auto;/u,
    /\.ds-kbd--outline \{[^}]*border-color: currentColor;/u,
    /@container \(max-width: 480px\) \{\s*:is\(\.ds-tabs--panel, \[data-ds-tabs="panel"\]\)\[data-layout="fixed"\] > \[role="tab"\]:not\(\[aria-selected="true"\]\) > :is\(\.ds-badge--count, \[data-ds-badge="count"\]\) \{\s*display: none;/u,
  ]) assert.match(comp, re);
  assert.match(shared.dsButton({label: '보기', variant: 'link'}), /class="ds-btn ds-btn--link ds-btn--md"/u);
  assert.match(shared.dsButton({label: '보내는 중', busy: true}), /aria-busy="true"/u);
  assert.match(shared.dsSearch({value: '', attrs: 'data-x'}), /<span class="ds-search">[\s\S]*class="ds-input ds-input--sm ds-search__input"[^>]*data-x>[\s\S]*data-ds-search-clear/u);
  assert.equal(typeof shared.dsBindSearch, 'function');
  const src = f => readFileSync(join(uiDir, f), 'utf8');
  const app = readFileSync(join(root, 'dist', 'game-app.js'), 'utf8');
  assert.match(app, /dsBindSearch\(document\);/u);
  // 설정: DS 설정 줄 · 세그먼트, 옛 줄 클래스 0, 주 버튼으로 칠한 선택 0
  const settings = src('game-settings.js');
  assert.ok((settings.match(/class="ds-setting-row/gu) || []).length >= 40, 'settings rows use .ds-setting-row');
  assert.ok((settings.match(/class="ds-segmented ds-segmented--sm settings-seg"/gu) || []).length >= 6, 'one-of-many settings use .ds-segmented');
  assert.doesNotMatch(settings, /class="settings-row|display-setting-(?:label|help)|settings-seg-bar|layout-width-btn|visual-theme-btn/u);
  assert.doesNotMatch(settings, /ds-btn--\$\{[^}]*\? 'primary' : 'secondary'\}/u, 'selected state is aria-pressed, not a primary fill');
  // 간식 · 건초: 고정 묶음 단추 대신 수량 결합
  for (const f of ['cats.js', 'ranch.js']) {
    assert.match(src(f), /dsQtyAction\(\{\s*size:'xs'/u, f);
    assert.doesNotMatch(src(f), /yard-buy-pack__btn/u, f);
  }
  assert.match(app, /const count = qtyActionValue\(button\) \|\|/u);
  // 목록 행 단추는 보조(D4-A)
  assert.doesNotMatch(src('cats.js'), /optButton\(state,option,'(?:데려간다|먹이 내밀기)','primary'\)/u);
  assert.match(src('kitchen.js'), /button:\{label:'사기',variant:'secondary',action:'kitchen-buy'/u);
  // 검색 · 도구 줄 · 글자 링크 · 입력줄
  assert.match(src('field-kit.js'), /class="ds-toolbar ds-filter-bar kit-search-bar"[\s\S]*?dsSearch\(/u);
  assert.match(src('inventory.js'), /dsSearch\(/u);
  assert.match(src('laboratory.js'), /dsSearch\(/u);
  let rawSearch = 0;
  for (const f of readdirSync(uiDir).filter(x => x.endsWith('.js') && x !== 'design-guide.js')) rawSearch += (src(f).match(/type="search"/gu) || []).length;
  assert.ok(rawSearch <= 6, `raw search inputs outside .ds-search must not grow (now ${rawSearch}, ceiling 6)`);
  for (const f of ['climber-book-bonds.js', 'climber-book-mail.js']) assert.doesNotMatch(src(f), /class="cb-link"/u, f);
  const views = src('views.js');
  assert.match(views, /class="ds-segmented ds-segmented--sm d3-mode-tabs d3-only" role="group" aria-label="쓰기 방식"/u);
  // 12월 19일 입력줄 개편: 「/명령 · /ooc」는 위 띠의 고스트 단추(테두리 없는 30px)로 옮겼다.
  assert.match(views, /class="ds-btn ds-btn--ghost ds-btn--sm rp-command-toggle"/u);
  assert.match(views, /<kbd class="ds-kbd ds-kbd--outline">/u);
  const legacy = readdirSync(uiDir).filter(f => f.endsWith('.css')).map(f => stripCssComments(readFileSync(join(uiDir, f), 'utf8'))).join('\n');
  assert.doesNotMatch(legacy, /\.d3-mode-tabs>button|\.choice-key kbd \{|#game \.rp-command-toggle \{|\.settings-seg-bar|\.layout-width-btn \{|\.visual-theme-btn \{|\.settings-row \{|\.yard-buy-pack__btn/u);
});

// v2.5 묶음 D — 진행 · 상태 잠금
test('v2.5 progress & state: work slot state machine, steps, segmented meter adopted', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  for (const re of [
    /\.ds-work-slot\[data-state="empty"\] \{[^}]*border-style: dashed;/u,
    /\.ds-work-slot\[data-state="done"\] \{[^}]*background: var\(--ds-accent-soft\);/u,
    /\.ds-work-slot:is\(\[data-selected="true"\], button\[aria-pressed="true"\]\) \{[^}]*box-shadow: inset 3px 0 0 var\(--ds-accent-default\);/u,
    /\.ds-work-slot__media \{[^}]*width: var\(--ds-work-slot-media\);/u,
    /\.ds-steps__item\[data-state="done"\] \.ds-steps__mark \{[^}]*color: var\(--ds-status-success\);/u,
    /\.ds-meter \{[^}]*height: var\(--ds-meter-h\);/u,
    /\.ds-meter\[data-tone="danger"\] > \.ds-meter__cell\[data-on="true"\]/u,
  ]) assert.match(comp, re);
  assert.match(shared.dsSteps({steps: [{label: '가', state: 'done'}, {label: '나', state: 'current'}]}), /<ol class="ds-steps">[\s\S]*data-state="done"[\s\S]*class="ds-sr-only">완료 [\s\S]*data-state="current" aria-current="step"/u);
  const meter = shared.dsMeter({value: 23, max: 30, cells: 10});
  assert.equal((meter.match(/data-on="true"/gu) || []).length, 8, 'meter lights cells by ratio (23/30 of 10 → 8)');
  assert.match(meter, /role="meter" aria-valuenow="23" aria-valuemin="0" aria-valuemax="30"/u);
  const src = f => readFileSync(join(uiDir, f), 'utf8');
  for (const f of ['kitchen.js', 'laboratory.js', 'wardrobe.js']) {
    assert.match(src(f), /class="ds-work-slot[^"]*" data-state="empty"/u, f);
    assert.match(src(f), /data-state="\$\{[a-z]+\.done \? 'done' : 'running'\}"/u, f);
    assert.doesNotMatch(src(f), /kx-stove-(?:card|plus|info|top|ico|foot)|lab-bench-(?:pick|ico)/u, f);
  }
  assert.match(src('field-kit.js'), /dsSteps\(\{steps: quest\.steps/u);
  assert.match(src('cats.js'), /dsMeter\(\{value:cozy\.score,max:PET_ROOM_COZY_MAX/u);
  assert.match(src('stroll.js'), /dsMeter\(\{value: atlasZone\.seen, max: atlasZone\.total/u);
  const legacy = readdirSync(uiDir).filter(f => f.endsWith('.css')).map(f => stripCssComments(readFileSync(join(uiDir, f), 'utf8'))).join('\n');
  assert.doesNotMatch(legacy, /\.kx-stove-card|\.lab-bench-card|\.kit-checklist|\.yard-pet-cozy-pips|\.stroll-atlas-pips/u);
});

// v2.5 묶음 E — 오버레이 · 표면 잠금
test('v2.5 overlay & surface: dsConfirm, stage surface tokens, hotspot contract', async () => {
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  const tokens = stripCssComments(readFileSync(join(dsDir, 'tokens.css'), 'utf8'));
  // 장면 위 표면: 원시값 4단 + 표면 블록이 테두리와 입력 테두리를 함께 다시 계산
  for (const a of ['14', '24', '40', '72']) assert.match(tokens, new RegExp(`--ds-p-white-a${a}: rgb\\(255 255 255 / 0\\.${a.replace(/0$/u, '')}\\);`, 'u'));
  assert.match(tokens, /\[data-surface="stage"\] \{[^}]*--ds-border-subtle: var\(--ds-p-white-a14\);[^}]*--ds-border-default: var\(--ds-p-white-a24\);[^}]*--ds-border-strong: var\(--ds-p-white-a40\);[^}]*--ds-border-control: var\(--ds-p-white-a40\);/u);
  const home = stripCssComments(readFileSync(join(uiDir, 'd3-home.css'), 'utf8'));
  assert.match(home, /--d3-home-bd: var\(--ds-p-white-a24\);/u);
  assert.doesNotMatch(home, /--ds-border-(?:subtle|default|strong):var\(--d3-home-bd/u, 'stage surface owns DS border rebinding');
  assert.match(readFileSync(join(uiDir, 'views.js'), 'utf8'), /class="d3-left" data-surface="stage"/u);
  assert.match(readFileSync(join(uiDir, 'outer-dungeon.js'), 'utf8'), /visualTheme === 'd3' \? ' data-surface="stage"'/u);
  // 지도 자리
  assert.match(comp, /\.ds-hotspot \{[^}]*z-index: var\(--ds-hotspot-z\);[^}]*min-width: var\(--ds-hotspot-min\);/u);
  assert.match(comp, /\.ds-hotspot:focus-visible \.ds-hotspot__label \{[^}]*outline: 2px solid var\(--ds-accent-default\);/u);
  for (const f of ['kitchen.js', 'laboratory.js', 'wardrobe.js', 'guild-hall.js']) {
    const src = readFileSync(join(uiDir, f), 'utf8');
    assert.match(src, /class="ds-hotspot[^"]*"[^>]*aria-pressed=/u, f);
    assert.doesNotMatch(src, /kx-spot|kx-floor/u, f);
  }
  // 확인 대화상자: 한 함수, confirm-dialog.js는 위임만
  assert.match(comp, /\.ds-confirm \.ds-modal__body \{[^}]*font-family: var\(--ds-font-ui\);/u);
  const confirmSrc = readFileSync(join(uiDir, 'confirm-dialog.js'), 'utf8');
  assert.match(confirmSrc, /return dsConfirm\(\{title: heading, body: paragraphs/u);
  assert.doesNotMatch(confirmSrc, /createElement\('dialog'\)|popupHead|scene-travel-dialog/u);
  const legacy = readdirSync(uiDir).filter(f => f.endsWith('.css')).map(f => stripCssComments(readFileSync(join(uiDir, f), 'utf8'))).join('\n');
  assert.doesNotMatch(legacy, /\.app-confirm-dialog|\.kx-spot|\.kx-floor/u);
  // DS 해부가 아닌 대화상자는 늘리지 않는다(새 대화상자는 ds-modal)
  const allowed = new Set(['campfire.js', 'ooc-dialog.js', 'regeneration-dialog.js', 'residence-diary.js', 'scene-travel.js']);
  const offenders = [];
  for (const f of readdirSync(uiDir).filter(x => x.endsWith('.js') && x !== 'design-guide.js')) {
    const src = readFileSync(join(uiDir, f), 'utf8');
    if (/createElement\('dialog'\)|<dialog class=/u.test(src) && !allowed.has(f) && !/ds-modal/u.test(src)) offenders.push(f);
  }
  assert.deepEqual(offenders, [], 'new dialogs must use the ds-modal anatomy');
});

// v2.5 묶음 F — 글자 · 간격 · 가이드 마감 잠금
test('v2.5 type floor, half-pixel zero, skeleton unification, guide preview containers', async () => {
  // 반 픽셀 글자 0, 11px 미만 래칫
  let half = 0, under = 0;
  const fs = /font-size\s*:\s*([0-9.]+)px/gu;
  const font = /(?<![-\w])font\s*:\s*[^;{}]*?\b([0-9.]+)px(?=\s*(?:\/|\s|;|!|\}|$))/gu;
  for (const file of readdirSync(uiDir).filter(f => f.endsWith('.css'))) {
    const css = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    for (const re of [fs, font]) for (const m of css.matchAll(re)) {
      const v = Number(m[1]);
      if (!Number.isInteger(v)) half++;
      if (v < 11) under++;
    }
  }
  assert.equal(half, 0, 'no half-pixel font sizes in legacy CSS');
  assert.ok(under <= 210, `font sizes under 11px must not grow (now ${under}, ceiling 210)`);
  // 스켈레톤 하나로
  const tokens = readFileSync(join(dsDir, 'tokens.css'), 'utf8');
  assert.equal((tokens.match(/--ds-skeleton-bg:/gu) || []).length, 3, 'skeleton tokens in root, parchment and dark blocks');
  const comp = stripCssComments(readFileSync(join(dsDir, 'components.css'), 'utf8'));
  assert.match(comp, /\.ds-skeleton \{[^}]*background-color: var\(--ds-skeleton-bg\);[^}]*animation: ds-skeleton-shimmer/u);
  const sk = stripCssComments(readFileSync(join(uiDir, 'skeleton.css'), 'utf8'));
  assert.match(sk, /--sk-bg: var\(--ds-skeleton-bg\);/u);
  assert.doesNotMatch(sk, /npsc-sk-shimmer/u);
  // 가이드: 미리보기 칸 = 창 컨테이너, 폭 선택 세그먼트, 좁은 머리줄 셀렉트
  const guide = readFileSync(join(uiDir, 'design-guide.js'), 'utf8');
  assert.match(guide, /data-preview-stage data-ds-window/u);
  assert.match(guide, /class="ds-segmented ds-segmented--sm" role="group" aria-label="미리보기 폭"/u);
  assert.match(guide, /class="ds-select ds-select--sm guide-accent-select"/u);
  // 장면 위 바로가기: 좁은 화면에서 왼쪽부터
  const scene = stripCssComments(readFileSync(join(uiDir, 'scene-refinement.css'), 'utf8'));
  assert.match(scene, /\.scene-banner-navigation \.linked-actions \{[^}]*justify-content: flex-start;/u);
});
