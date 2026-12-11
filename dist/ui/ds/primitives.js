/**
 * NPSC Design System — Layer 2: Vanilla ES Module Primitives
 * Renders ARIA-compliant, token-driven HTML primitives compatible with shared.js.
 */
import {sceneIcons} from '../scene/icons.mjs';
import {escapeHTML as h, sigil} from '../shared.js';

const ICON_SIZES = new Set(['xs', 'sm', 'md', 'lg', 'xl']);
const SIGIL_SIZES = new Set(['sm', 'md', 'lg']);
const THUMB_SIZES = new Set(['xs', 'sm', 'md', 'lg', 'xl']);
const BTN_VARIANTS = new Set(['primary', 'secondary', 'ghost', 'danger', 'icon']);
const BTN_SIZES = new Set(['xs', 'sm', 'md', 'lg']);
const TAB_TIERS = new Set(['primary', 'panel', 'segmented']);
const BADGE_VARIANTS = new Set(['dot', 'count', 'status', 'rarity']);
const RARITIES = new Set(['common', 'uncommon', 'rare', 'epic', 'legendary']);
const RARITY_LABELS = Object.freeze({
  common: '일반',
  uncommon: '고급',
  rare: '희귀',
  epic: '영웅',
  legendary: '전설',
});

const BTN_ICON_FOR_SIZE = Object.freeze({xs: 'xs', sm: 'xs', md: 'sm', lg: 'lg'});

function joinClasses(...parts) {
  return parts.filter(Boolean).join(' ');
}

export function dsIcon(name, {size = 'sm', className = '', label = ''} = {}) {
  const safeSize = ICON_SIZES.has(size) ? size : 'sm';
  const svg = Object.hasOwn(sceneIcons, name) ? sceneIcons[name] : '';
  const cls = joinClasses('ds-icon', `ds-icon--${safeSize}`, className);
  const aria = label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  return `<span class="${h(cls)}"${aria}>${svg}</span>`;
}

export function dsSigil(name, {size = 'md', className = ''} = {}) {
  const safeSize = SIGIL_SIZES.has(size) ? size : 'md';
  const cls = joinClasses('ds-sigil', `ds-sigil--${safeSize}`, className);
  return `<span class="${h(cls)}" aria-hidden="true">${sigil(name)}</span>`;
}

export function dsThumb({
  src = '',
  alt = '',
  size = 'md',
  variant = 'item',
  circle = false,
  fallback = '',
  className = '',
} = {}) {
  const safeSize = THUMB_SIZES.has(size) ? size : 'md';
  const safeVariant = ['portrait', 'item', 'pixel'].includes(variant) ? variant : 'item';
  const cls = joinClasses(
    'ds-thumb',
    `ds-thumb--${safeSize}`,
    `ds-thumb--${safeVariant}`,
    circle ? 'ds-thumb--circle' : '',
    className
  );
  const inner = src
    ? `<img src="${h(src)}" alt="${h(alt)}" loading="lazy" draggable="false">`
    : `<span>${h(fallback || [...String(alt || '?')][0] || '?')}</span>`;
  return `<span class="${h(cls)}"${alt ? '' : ' aria-hidden="true"'}>${inner}</span>`;
}

export function dsButton({
  label = '',
  variant = 'secondary',
  size = 'md',
  icon = '',
  iconEnd = '',
  action = '',
  id = '',
  type = 'button',
  disabled = false,
  pressed = null,
  ariaLabel = '',
  className = '',
  attrs = '',
  contentHTML,
} = {}) {
  const safeVariant = BTN_VARIANTS.has(variant) ? variant : 'secondary';
  const safeSize = BTN_SIZES.has(size) ? size : 'md';
  const iconSize = BTN_ICON_FOR_SIZE[safeSize];
  const cls = joinClasses('ds-btn', `ds-btn--${safeVariant}`, `ds-btn--${safeSize}`, className);

  const attrList = [
    `type="${h(type)}"`,
    `class="${h(cls)}"`,
    action ? `data-act="${h(action)}"` : '',
    id ? `data-id="${h(id)}"` : '',
    disabled ? 'disabled' : '',
    pressed !== null && pressed !== undefined ? `aria-pressed="${Boolean(pressed)}"` : '',
    ariaLabel ? `aria-label="${h(ariaLabel)}"` : '',
    attrs,
  ].filter(Boolean).join(' ');

  const body = contentHTML !== undefined
    ? contentHTML
    : [
        icon ? dsIcon(icon, {size: iconSize}) : '',
        safeVariant === 'icon' ? '' : (label ? `<span class="ds-btn__label">${h(label)}</span>` : ''),
        iconEnd ? dsIcon(iconEnd, {size: iconSize}) : '',
      ].join('');

  return `<button ${attrList}>${body}</button>`;
}

export function dsButtonGroup({
  buttons = [],
  layout = 'equal',
  size = 'md',
  align = '',
  label = '',
  className = '',
  attrs = '',
} = {}) {
  const safeLayout = ['equal', 'primary-wide', 'hug'].includes(layout) ? layout : 'equal';
  const safeSize = BTN_SIZES.has(size) ? size : 'md';
  const cls = joinClasses('ds-btn-group', className);
  const colsStyle = safeLayout === 'equal' && buttons.length > 0
    ? ` style="--ds-btn-cols:${buttons.length}"`
    : '';
  const alignAttr = ['start', 'end'].includes(align) ? ` data-align="${align}"` : '';
  const ariaAttr = label ? ` role="group" aria-label="${h(label)}"` : '';
  const itemsHTML = buttons
    .map(btn => (typeof btn === 'string' ? btn : dsButton({...btn, size: safeSize})))
    .join('');

  return `<div class="${h(cls)}" data-layout="${safeLayout}"${alignAttr}${ariaAttr}${colsStyle}${attrs ? ' ' + attrs : ''}>${itemsHTML}</div>`;
}

export function dsBadge({
  label = '',
  variant = 'status',
  tone = 'neutral',
  rarity = 'common',
  count = null,
  max = 99,
  icon = '',
  ariaLabel = '',
  className = '',
  attrs = '',
} = {}) {
  const safeVariant = BADGE_VARIANTS.has(variant) ? variant : 'status';
  const cls = joinClasses('ds-badge', `ds-badge--${safeVariant}`, className);

  if (safeVariant === 'dot') {
    const toneAttr = tone && tone !== 'accent' ? ` data-tone="${h(tone)}"` : '';
    const aria = ariaLabel ? ` role="img" aria-label="${h(ariaLabel)}"` : ' aria-hidden="true"';
    return `<span class="${h(cls)}"${toneAttr}${aria}${attrs ? ' ' + attrs : ''}></span>`;
  }

  if (safeVariant === 'count') {
    const num = Number(count ?? 0);
    const text = Number.isFinite(num) ? (num > max ? `${max}+` : String(num)) : String(label);
    const toneAttr = tone && tone !== 'accent' ? ` data-tone="${h(tone)}"` : '';
    const aria = ariaLabel ? ` aria-label="${h(ariaLabel)}"` : '';
    return `<span class="${h(cls)}"${toneAttr}${aria}${attrs ? ' ' + attrs : ''}>${h(text)}</span>`;
  }

  if (safeVariant === 'rarity') {
    const safeRarity = RARITIES.has(rarity) ? rarity : 'common';
    const text = label || RARITY_LABELS[safeRarity];
    return `<span class="${h(cls)}" data-rarity="${safeRarity}"${attrs ? ' ' + attrs : ''}>${icon ? dsIcon(icon, {size: 'xs'}) : ''}${h(text)}</span>`;
  }

  const toneAttr = tone ? ` data-tone="${h(tone)}"` : '';
  return `<span class="${h(cls)}"${toneAttr}${attrs ? ' ' + attrs : ''}>${icon ? dsIcon(icon, {size: 'xs'}) : ''}${h(label)}</span>`;
}

export function dsTabs({
  id = 'ds-tabs',
  label = '탭 목록',
  items = [],
  value = '',
  tier = 'panel',
  layout = 'auto',
  action = '',
  className = '',
  attrs = '',
} = {}) {
  const safeTier = TAB_TIERS.has(tier) ? tier : 'panel';
  let resolvedLayout = layout;
  if (layout === 'auto') {
    if (safeTier === 'segmented') resolvedLayout = 'fixed';
    else resolvedLayout = items.length >= 5 ? 'scrollable' : 'fixed';
  }
  const cls = joinClasses('ds-tabs', `ds-tabs--${safeTier}`, className);
  const prefix = h(id);

  const tabsHTML = items.map(item => {
    const key = String(item.id ?? item[0] ?? '');
    const text = String(item.label ?? item[1] ?? '');
    const glyph = item.icon ?? item[2] ?? '';
    const active = key === value;
    const disabled = Boolean(item.disabled);
    const badgeHTML = item.dot
      ? dsBadge({variant: 'dot', ariaLabel: item.dotLabel || '새 항목'})
      : item.count !== undefined && item.count !== null
        ? dsBadge({variant: 'count', count: item.count, tone: active ? 'accent' : 'neutral'})
        : '';

    const tabAttrs = [
      'type="button"',
      'class="ds-tab"',
      'role="tab"',
      `id="${prefix}-tab-${h(key)}"`,
      `aria-controls="${prefix}-panel-${h(key)}"`,
      `aria-selected="${active}"`,
      `tabindex="${active ? 0 : -1}"`,
      `data-id="${h(key)}"`,
      action ? `data-act="${h(action)}"` : '',
      disabled ? 'disabled' : '',
    ].filter(Boolean).join(' ');

    return `<button ${tabAttrs}>${glyph ? dsIcon(glyph, {size: 'sm'}) : ''}<span class="ds-tab__label">${h(text)}</span>${badgeHTML}</button>`;
  }).join('');

  return `<div class="${h(cls)}" role="tablist" aria-label="${h(label)}" data-layout="${h(resolvedLayout)}"${attrs ? ' ' + attrs : ''}>${tabsHTML}</div>`;
}

export function dsSetActiveTab(list, key, {focus = false} = {}) {
  if (!list) return;
  for (const tab of list.querySelectorAll(':scope > [role="tab"]')) {
    const selected = tab.dataset.id === String(key);
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus({preventScroll: true});
  }
}

export function dsTabsKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tab = event.target?.closest?.('[role="tab"]');
  const list = tab?.parentElement;
  if (!list?.matches?.(':is(.ds-tabs, .scene-tabs)[role="tablist"]')) return;
  const buttons = [...list.querySelectorAll(':scope > [role="tab"]:not(:disabled)')];
  const current = buttons.indexOf(tab);
  if (current === -1 || buttons.length < 2) return;
  let next;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = buttons.length - 1;
  else next = (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
  event.preventDefault();
  event.stopPropagation();
  const destination = buttons[next];
  destination.focus({preventScroll: true});
  destination.click();
  if (!destination.isConnected && destination.id) {
    document.getElementById(destination.id)?.focus({preventScroll: true});
  }
}

export function dsChip({
  label = '',
  pressed = false,
  size = 'md',
  icon = '',
  count = null,
  action = '',
  id = '',
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-chip', size === 'sm' ? 'ds-chip--sm' : '', className);
  const attrList = [
    'type="button"',
    `class="${h(cls)}"`,
    `aria-pressed="${Boolean(pressed)}"`,
    action ? `data-act="${h(action)}"` : '',
    id ? `data-id="${h(id)}"` : '',
    disabled ? 'disabled' : '',
    attrs,
  ].filter(Boolean).join(' ');

  const countHTML = count !== null && count !== undefined
    ? `<span class="ds-chip__count">${h(count)}</span>`
    : '';
  return `<button ${attrList}>${icon ? dsIcon(icon, {size: 'xs'}) : ''}<span>${h(label)}</span>${countHTML}</button>`;
}

export function dsChipGroup({chips = [], label = '필터', size = 'md', className = '', attrs = ''} = {}) {
  const cls = joinClasses('ds-chip-group', className);
  const itemsHTML = chips
    .map(chip => (typeof chip === 'string' ? chip : dsChip({...chip, size})))
    .join('');
  return `<div class="${h(cls)}" role="group" aria-label="${h(label)}"${attrs ? ' ' + attrs : ''}>${itemsHTML}</div>`;
}

export function dsKv({items = [], layout = 'grid-3', className = '', attrs = ''} = {}) {
  const safeLayout = ['grid-2', 'grid-3', 'inline'].includes(layout) ? layout : 'grid-3';
  const cls = joinClasses('ds-kv', `ds-kv--${safeLayout}`, className);
  const rows = items.map(item => {
    const iconHTML = item.icon ? dsIcon(item.icon, {size: 'xs'}) : '';
    return `<div class="ds-kv__item"><dt class="ds-kv__label">${iconHTML}${h(item.label)}</dt><dd class="ds-kv__value">${item.valueHTML ?? h(item.value)}</dd></div>`;
  }).join('');
  return `<dl class="${h(cls)}"${attrs ? ' ' + attrs : ''}>${rows}</dl>`;
}

export function dsMetric({
  label = '',
  value = 0,
  max = 100,
  tone = 'hp',
  unit = '',
  lowThreshold = 0.25,
  showMax = true,
  className = '',
  attrs = '',
} = {}) {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.max(0, Math.min(1, value / safeMax));
  const pct = Math.round(ratio * 100);
  const isLow = tone === 'hp' && ratio <= lowThreshold;
  const cls = joinClasses('ds-metric', isLow ? 'is-low' : '', className);
  const reading = showMax
    ? `${h(value)}<span class="ds-metric__max"> / ${h(max)}${unit ? ' ' + h(unit) : ''}</span>`
    : `${h(value)}${unit ? ' ' + h(unit) : ''}`;
  return `<div class="${h(cls)}" data-tone="${h(tone)}" style="--ds-metric-pct:${pct}%"${attrs ? ' ' + attrs : ''}>` +
    `<div class="ds-metric__head"><span class="ds-metric__label">${h(label)}</span><span class="ds-metric__value">${reading}</span></div>` +
    `<div class="ds-metric__track" role="progressbar" aria-label="${h(label)}" aria-valuenow="${h(value)}" aria-valuemin="0" aria-valuemax="${h(max)}"><span class="ds-metric__fill"></span></div>` +
    '</div>';
}

export function dsCurrency({
  gold = 0,
  silver = 0,
  copper = 0,
  originalText = '',
  discountLabel = '',
  className = '',
} = {}) {
  const cls = joinClasses('ds-currency', className);
  const units = [
    ['gold', '금화', gold],
    ['silver', '은화', silver],
    ['copper', '동화', copper],
  ].filter(([, , amount]) => Number(amount) > 0);
  if (!units.length) units.push(['copper', '동화', 0]);

  const parts = units.map(([unit, unitLabel, amount]) =>
    `<span class="ds-currency__unit" data-unit="${unit}">` +
    `<span class="ds-currency__icon">${dsIcon('coins', {size: 'sm'})}</span>` +
    `<span class="ds-currency__label">${unitLabel}</span>` +
    `<b>${h(Number(amount).toLocaleString('ko-KR'))}</b>` +
    '</span>'
  ).join('');

  const orig = originalText ? `<del class="ds-currency__orig">${h(originalText)}</del>` : '';
  const disc = discountLabel ? dsBadge({variant: 'status', tone: 'success', label: discountLabel}) : '';
  return `<span class="${h(cls)}">${orig}${parts}${disc}</span>`;
}

export function dsEntity({name = '', meta = '', thumb = null, badge = '', className = ''} = {}) {
  const cls = joinClasses('ds-entity', className);
  const thumbHTML = thumb ? (typeof thumb === 'string' ? thumb : dsThumb(thumb)) : '';
  const metaHTML = (meta || badge)
    ? `<span class="ds-entity__meta">${meta ? `<span>${h(meta)}</span>` : ''}${badge}</span>`
    : '';
  return `<span class="${h(cls)}">${thumbHTML}<span class="ds-entity__body"><span class="ds-entity__name">${h(name)}</span>${metaHTML}</span></span>`;
}

export function dsField({
  id = '',
  label = '',
  kind = 'input',
  type = 'text',
  value = '',
  placeholder = '',
  options = [],
  hint = '',
  error = '',
  size = 'md',
  required = false,
  disabled = false,
  rows = 3,
  attrs = '',
} = {}) {
  const sizeCls = size === 'sm' ? '--sm' : size === 'lg' ? '--lg' : '';
  const errId = error && id ? `${id}-error` : '';
  const hintId = hint && id ? `${id}-hint` : '';
  const describedBy = [errId, hintId].filter(Boolean).join(' ');
  const commonAttrs = [
    id ? `id="${h(id)}"` : '',
    disabled ? 'disabled' : '',
    required ? 'required' : '',
    error ? 'aria-invalid="true"' : '',
    describedBy ? `aria-describedby="${h(describedBy)}"` : '',
    attrs,
  ].filter(Boolean).join(' ');

  let control = '';
  if (kind === 'textarea') {
    control = `<textarea class="ds-textarea" rows="${Number(rows) || 3}"${placeholder ? ` placeholder="${h(placeholder)}"` : ''} ${commonAttrs}>${h(value)}</textarea>`;
  } else if (kind === 'select') {
    const opts = options.map(opt => {
      const val = typeof opt === 'string' ? opt : opt.value;
      const text = typeof opt === 'string' ? opt : opt.label;
      return `<option value="${h(val)}"${String(val) === String(value) ? ' selected' : ''}>${h(text)}</option>`;
    }).join('');
    control = `<select class="${h(joinClasses('ds-select', sizeCls ? `ds-select${sizeCls}` : ''))}" ${commonAttrs}>${opts}</select>`;
  } else {
    control = `<input class="${h(joinClasses('ds-input', sizeCls ? `ds-input${sizeCls}` : ''))}" type="${h(type)}" value="${h(value)}"${placeholder ? ` placeholder="${h(placeholder)}"` : ''} ${commonAttrs}>`;
  }

  return `<div class="ds-field">` +
    (label ? `<label class="ds-field__label"${id ? ` for="${h(id)}"` : ''}>${h(label)}${required ? '<span class="ds-field__req" aria-hidden="true">*</span>' : ''}</label>` : '') +
    control +
    (error ? `<p class="ds-field__error"${errId ? ` id="${h(errId)}"` : ''} role="alert">${h(error)}</p>` : '') +
    (hint ? `<p class="ds-field__hint"${hintId ? ` id="${h(hintId)}"` : ''}>${h(hint)}</p>` : '') +
    '</div>';
}

export function dsCard({
  title = '',
  kicker = '',
  bodyHTML = '',
  footerHTML = '',
  surface = '',
  accentBar = false,
  interactive = false,
  selected = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses(
    'ds-card',
    accentBar ? 'ds-card--accent-bar' : '',
    interactive ? 'ds-card--interactive' : '',
    selected ? 'ds-card--selected' : '',
    className
  );
  const surfaceAttr = surface ? ` data-surface="${h(surface)}"` : '';
  const head = (title || kicker)
    ? `<header class="ds-card__header">${kicker ? `<span class="ds-card__kicker">${h(kicker)}</span>` : ''}${title ? `<h3 class="ds-card__title">${h(title)}</h3>` : ''}</header>`
    : '';
  const body = bodyHTML ? `<div class="ds-card__body">${bodyHTML}</div>` : '';
  const foot = footerHTML ? `<footer class="ds-card__footer">${footerHTML}</footer>` : '';
  return `<article class="${h(cls)}"${surfaceAttr}${attrs ? ' ' + attrs : ''}>${head}${body}${foot}</article>`;
}

export function dsListRow({
  leadingHTML = '',
  title = '',
  meta = '',
  trailingHTML = '',
  interactive = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-list-row', interactive ? 'ds-list-row--interactive' : '', className);
  return `<li class="${h(cls)}"${attrs ? ' ' + attrs : ''}>` +
    leadingHTML +
    `<div class="ds-list-row__body"><span class="ds-list-row__title">${h(title)}</span>${meta ? `<span class="ds-list-row__meta">${h(meta)}</span>` : ''}</div>` +
    (trailingHTML ? `<div class="ds-list-row__trail">${trailingHTML}</div>` : '') +
    '</li>';
}

export function dsModal({
  id = 'ds-modal',
  title = '',
  kicker = '',
  sigilName = '',
  bodyHTML = '',
  footerHTML = '',
  size = 'md',
  surface = '',
  closeLabel = '닫기',
  closeAttrs = '',
  className = '',
} = {}) {
  const safeSize = ['sm', 'md', 'lg'].includes(size) ? size : 'md';
  const cls = joinClasses('ds-modal', `ds-modal--${safeSize}`, className);
  const surfaceAttr = surface ? ` data-surface="${h(surface)}"` : '';
  const titleId = `${h(id)}-title`;
  return `<section class="${h(cls)}" role="dialog" aria-modal="true" aria-labelledby="${titleId}"${surfaceAttr}>` +
    `<header class="ds-modal__header">` +
      `<div class="ds-modal__heading">` +
        (sigilName ? dsSigil(sigilName, {size: 'sm'}) : '') +
        `<div class="ds-modal__heading-copy">` +
          (kicker ? `<span class="ds-modal__kicker">${h(kicker)}</span>` : '') +
          `<h2 class="ds-modal__title" id="${titleId}">${h(title)}</h2>` +
        `</div>` +
      `</div>` +
      dsButton({variant: 'icon', size: 'sm', icon: 'x', ariaLabel: closeLabel, attrs: closeAttrs}) +
    `</header>` +
    `<div class="ds-modal__body">${bodyHTML}</div>` +
    (footerHTML ? `<footer class="ds-modal__footer">${footerHTML}</footer>` : '') +
    '</section>';
}

export function dsEmpty({iconName = 'search', title = '', description = '', actionHTML = '', className = ''} = {}) {
  const cls = joinClasses('ds-empty', className);
  return `<div class="${h(cls)}">` +
    dsIcon(iconName, {size: 'xl'}) +
    (title ? `<p class="ds-empty__title">${h(title)}</p>` : '') +
    (description ? `<p class="ds-empty__desc">${h(description)}</p>` : '') +
    (actionHTML ? `<div class="ds-empty__action">${actionHTML}</div>` : '') +
    '</div>';
}

export function dsSkeleton({kind = 'line', width = '', height = '', className = ''} = {}) {
  const safeKind = ['line', 'rect', 'circle'].includes(kind) ? kind : 'line';
  const cls = joinClasses('ds-skeleton', `ds-skeleton--${safeKind}`, className);
  const styleParts = [width ? `width:${h(width)}` : '', height ? `height:${h(height)}` : ''].filter(Boolean);
  const styleAttr = styleParts.length ? ` style="${styleParts.join(';')}"` : '';
  return `<span class="${h(cls)}" aria-hidden="true"${styleAttr}></span>`;
}
