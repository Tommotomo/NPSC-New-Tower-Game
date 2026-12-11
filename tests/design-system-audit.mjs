import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {ICON_CATEGORIES, ICON_NAMES, sceneIcons, SOLID_ICON_NAMES} from '../dist/ui/scene/icons.mjs';
import * as shared from '../dist/ui/shared.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const uiDir = join(root, 'dist', 'ui');
const dsDir = join(uiDir, 'ds');

const stripCssComments = css => css.replace(/\/\*[\s\S]*?\*\//gu, '');

/**
 * Legacy Baseline Ratchet Ceilings (Phase 1 snapshot from docs/UI-AUDIT.md).
 * Any NEW violation above these ceilings fails `npm test` immediately.
 * As Phase 2 migrates existing screens to dist/ui/ds/, lower each ceiling until locked at 0.
 */
const BASELINE_MAX = Object.freeze({
  legacyInlineSvg: 19,
  legacyCssRawHex: 2166,
  legacyNonStandardTablists: 0,
});

test('dist/ui/ds/ forbids raw #hex literals, !important overrides, and banned system fonts', () => {
  const dsFiles = readdirSync(dsDir).filter(f => /\.(css|js|mjs)$/u.test(f)).sort();
  assert.deepEqual(dsFiles, ['components.css', 'primitives.js', 'tokens.css']);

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

  // 6. tokens.css may only use raw rgb() on Tier 1 Primitive (--ds-p-*) declarations
  const tokensLines = stripCssComments(readFileSync(join(dsDir, 'tokens.css'), 'utf8')).split(/\r?\n/u);
  const badTokenLines = tokensLines.filter(
    line => /\b(?:rgba?|hsla?)\s*\(/iu.test(line) && !/^\s*--ds-p-[a-z0-9-]+\s*:/iu.test(line)
  );
  assert.deepEqual(badTokenLines, [], 'dist/ui/ds/tokens.css may only define raw rgb() values on --ds-p-* primitive tokens');

  // 7. design-guide.css also stays free of raw #hex and banned fonts
  const guideCss = stripCssComments(readFileSync(join(uiDir, 'design-guide.css'), 'utf8'));
  assert.deepEqual(guideCss.match(/#[0-9a-fA-F]{3,8}\b/gu) || [], [], 'dist/ui/design-guide.css must not hardcode raw hex');
  for (const match of guideCss.matchAll(/(?:--[\w-]+|font-family|font)\s*:\s*([^;{}]+)/gu)) {
    assert.ok(!bannedFonts.test(match[1]), `dist/ui/design-guide.css contains banned font: ${match[0]}`);
  }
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

test('shared.js re-exports DS primitives with enforced button group sizing, tab auto-layout, and XSS escaping', () => {
  const expectedExports = [
    'dsBadge', 'dsButton', 'dsButtonGroup', 'dsCard', 'dsChip', 'dsChipGroup',
    'dsCurrency', 'dsEmpty', 'dsEntity', 'dsField', 'dsIcon', 'dsKv',
    'dsListRow', 'dsMetric', 'dsModal', 'dsSetActiveTab', 'dsSigil',
    'dsSkeleton', 'dsTabs', 'dsTabsKeydown', 'dsThumb',
  ];
  for (const fn of expectedExports) {
    assert.equal(typeof shared[fn], 'function', `shared.js must export ${fn}()`);
  }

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
});

test('HTML entrypoints wire dist/ui/ds/tokens.css and components.css safely', () => {
  for (const file of ['index.html', 'design-system.html', 'combat-preview-frame.html', 'field-preview.html']) {
    const html = readFileSync(join(root, 'dist', file), 'utf8');
    const tokensIdx = html.indexOf('./ui/ds/tokens.css');
    const componentsIdx = html.indexOf('./ui/ds/components.css');
    assert.ok(tokensIdx > 0, `${file} must link ./ui/ds/tokens.css`);
    assert.ok(componentsIdx > tokensIdx, `${file} must link ./ui/ds/components.css after tokens.css`);
  }
});

test('legacy codebase respects Baseline ratchet ceilings (blocks any NEW design system violations)', () => {
  const jsFiles = readdirSync(uiDir)
    .filter(f => /\.(js|mjs)$/u.test(f) && f !== 'shared.js' && f !== 'design-guide.js')
    .sort();

  let legacyInlineSvg = 0;
  let legacyNonStandardTablists = 0;
  for (const file of jsFiles) {
    const src = readFileSync(join(uiDir, file), 'utf8');
    legacyInlineSvg += (src.match(/<svg\b/giu) || []).length;
    for (const line of src.split(/\r?\n/u)) {
      if (/role=["']tablist["']/u.test(line) && !/(?:ds-tabs|data-ds-tabs=|scene-tabs)/u.test(line)) {
        legacyNonStandardTablists += 1;
      }
    }
  }

  const cssFiles = readdirSync(uiDir).filter(f => f.endsWith('.css')).sort();
  let legacyCssRawHex = 0;
  for (const file of cssFiles) {
    const cleaned = stripCssComments(readFileSync(join(uiDir, file), 'utf8'));
    legacyCssRawHex += (cleaned.match(/#[0-9a-fA-F]{3,8}\b/gu) || []).length;
  }

  assert.ok(
    legacyInlineSvg <= BASELINE_MAX.legacyInlineSvg,
    `Inline <svg> count (${legacyInlineSvg}) exceeded baseline ceiling (${BASELINE_MAX.legacyInlineSvg}). Register icons in dist/ui/scene/icons.mjs and use dsIcon().`
  );
  assert.ok(
    legacyNonStandardTablists <= BASELINE_MAX.legacyNonStandardTablists,
    `Non-standard tablist count (${legacyNonStandardTablists}) exceeded baseline ceiling (${BASELINE_MAX.legacyNonStandardTablists}). Use dsTabs() / .ds-tabs.`
  );
  assert.ok(
    legacyCssRawHex <= BASELINE_MAX.legacyCssRawHex,
    `Legacy CSS raw hex count (${legacyCssRawHex}) exceeded baseline ceiling (${BASELINE_MAX.legacyCssRawHex}). Use --ds-* semantic tokens.`
  );
});
