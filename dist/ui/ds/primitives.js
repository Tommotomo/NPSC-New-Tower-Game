/**
 * NPSC Design System — Layer 2: Vanilla ES Module Primitives
 * Renders ARIA-compliant, token-driven HTML primitives compatible with shared.js.
 */
import {sceneIcons} from '../scene/icons.mjs';
import {escapeHTML as h, sigil} from '../shared.js';

const ICON_SIZES = new Set(['xs', 'sm', 'md', 'lg', 'xl']);
const SIGIL_SIZES = new Set(['sm', 'md', 'lg']);
const THUMB_SIZES = new Set(['xs', 'sm', 'md', 'lg', 'xl']);
const BTN_VARIANTS = new Set(['primary', 'secondary', 'ghost', 'danger', 'icon', 'link']);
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
  busy = false,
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
    busy ? 'aria-busy="true"' : '',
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
  slide = false,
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

  // v2.4: L1/L2 슬라이딩 밑줄은 선택(옵트인). 세그먼트와 같은 엔진(custom-select.js)이 --ds-seg-x/w를 잰다.
  const slideAttr = slide && safeTier !== 'segmented' ? ' data-ds-tabs-slide' : '';
  return `<div class="${h(cls)}" role="tablist" aria-label="${h(label)}" data-layout="${h(resolvedLayout)}"${slideAttr}${attrs ? ' ' + attrs : ''}>${tabsHTML}</div>`;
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
  if (!list?.matches?.(':is(.ds-tabs, .scene-tabs, [data-ds-tabs])[role="tablist"]')) return;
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

export function dsProgress({
  percent = null,
  value = 0,
  max = 100,
  label = '',
  tone = 'accent',
  size = 'md',
  done = false,
  className = '',
  attrs = '',
} = {}) {
  const safeMax = max > 0 ? max : 1;
  const pct = percent !== null && percent !== undefined
    ? Math.max(0, Math.min(100, Math.round(Number(percent) || 0)))
    : Math.max(0, Math.min(100, Math.round((Number(value) || 0) / safeMax * 100)));
  const cls = joinClasses('ds-progress', size === 'sm' ? 'ds-progress--sm' : '', className);
  const roleAttrs = label
    ? ` role="progressbar" aria-label="${h(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"`
    : ' aria-hidden="true"';
  const toneAttr = tone && tone !== 'accent' ? ` data-tone="${h(tone)}"` : '';
  const doneAttr = done ? ' data-done="true"' : '';
  return `<div class="${h(cls)}"${toneAttr}${doneAttr}${roleAttrs}${attrs ? ' ' + attrs : ''}><i class="ds-progress__fill" style="width:${pct}%"></i></div>`;
}

export function dsCurrency({
  gem = 0,
  gold = 0,
  silver = 0,
  copper = 0,
  showAll = false,
  originalText = '',
  discountLabel = '',
  className = '',
} = {}) {
  const cls = joinClasses('ds-currency', 'tower-money', className);
  const allUnits = [
    ['gem', '보석', gem],
    ['gold', '금', gold],
    ['silver', '은', silver],
    ['copper', '동', copper],
  ];
  const units = showAll
    ? allUnits.filter(([u, , amount]) => u !== 'gem' || Number(amount) > 0)
    : allUnits.filter(([, , amount]) => Number(amount) > 0);
  if (!units.length) units.push(['copper', '동', 0]);

  const parts = units.map(([unit, unitLabel, amount]) =>
    `<span class="ds-currency__unit money-part" data-unit="${unit}">` +
    `<span class="ds-currency__label money-name">${unitLabel}</span>` +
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
    control = dsSelect({id, size, value, options, disabled, required, error: Boolean(error), describedBy, attrs});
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
  mediaHTML = '',
  title = '',
  titleExtraHTML = '',
  meta = '',
  trailingHTML = '',
  interactive = false,
  selected = false,
  boxed = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-list-row', interactive ? 'ds-list-row--interactive' : '', boxed ? 'ds-list-row--boxed' : '', className);
  const media = mediaHTML ? `<span class="ds-list-row__media">${mediaHTML}</span>` : '';
  const titleHTML = `<span class="ds-list-row__title">${h(title)}</span>`;
  const body = `<span class="ds-list-row__body">${titleExtraHTML ? `<span class="ds-list-row__head">${titleHTML}${titleExtraHTML}</span>` : titleHTML}${meta ? `<span class="ds-list-row__meta">${h(meta)}</span>` : ''}</span>`;
  const trail = trailingHTML ? `<span class="ds-list-row__trail">${trailingHTML}</span>` : '';
  const extra = attrs ? ' ' + attrs : '';
  // v2.5 C4: 행 전체가 단추일 때는 <li> 안에 <button>을 두어 키보드 · 선택 상태(aria-pressed)를 갖게 한다.
  if (interactive) {
    return `<li class="ds-list-item"><button type="button" class="${h(cls)}" aria-pressed="${selected ? 'true' : 'false'}"${extra}>` +
      leadingHTML + media + body + trail + '</button></li>';
  }
  return `<li class="${h(cls)}"${extra}>` + leadingHTML + media + body + trail + '</li>';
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

export function dsEmpty({iconName = 'search', title = '', description = '', actionHTML = '', compact = false, className = ''} = {}) {
  const cls = joinClasses('ds-empty', compact ? 'ds-empty--compact' : '', className);
  return `<div class="${h(cls)}">` +
    (iconName ? dsIcon(iconName, {size: compact ? 'lg' : 'xl'}) : '') +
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

export function dsSelect({
  id = '',
  name = '',
  size = 'md',
  value = '',
  options = [],
  ariaLabel = '',
  disabled = false,
  required = false,
  error = false,
  describedBy = '',
  className = '',
  attrs = '',
} = {}) {
  const sizeCls = size === 'sm' ? 'ds-select--sm' : size === 'lg' ? 'ds-select--lg' : '';
  const selectCls = joinClasses('ds-select', sizeCls, className);
  const attrList = [
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    `class="${h(selectCls)}"`,
    ariaLabel ? `aria-label="${h(ariaLabel)}"` : '',
    disabled ? 'disabled' : '',
    required ? 'required' : '',
    error ? 'aria-invalid="true"' : '',
    describedBy ? `aria-describedby="${h(describedBy)}"` : '',
    attrs,
  ].filter(Boolean).join(' ');
  const opts = options.map(opt => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const text = typeof opt === 'string' ? opt : opt.label;
    const optDisabled = typeof opt === 'object' && opt?.disabled ? ' disabled' : '';
    return `<option value="${h(val)}"${String(val) === String(value) ? ' selected' : ''}${optDisabled}>${h(text)}</option>`;
  }).join('');
  return `<span class="ds-select-wrap"><select ${attrList}>${opts}</select><span class="ds-select-wrap__caret" aria-hidden="true">${dsIcon('chevron-down', {size: 'xs'})}</span></span>`;
}

export function dsCheckbox({
  id = '',
  name = '',
  value = '',
  label = '',
  description = '',
  checked = false,
  indeterminate = false,
  size = 'md',
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-checkbox', size === 'sm' ? 'ds-checkbox--sm' : '', className);
  const inputAttrs = [
    'type="checkbox"',
    'class="ds-checkbox__input"',
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    value ? `value="${h(value)}"` : '',
    checked ? 'checked' : '',
    indeterminate ? 'data-indeterminate="true"' : '',
    disabled ? 'disabled' : '',
    attrs,
  ].filter(Boolean).join(' ');
  return `<label class="${h(cls)}">` +
    `<input ${inputAttrs}>` +
    `<span class="ds-checkbox__box" aria-hidden="true"></span>` +
    (label || description
      ? `<span class="ds-checkbox__text">${label ? `<span class="ds-checkbox__label">${h(label)}</span>` : ''}${description ? `<span class="ds-checkbox__desc">${h(description)}</span>` : ''}</span>`
      : '') +
    `</label>`;
}

export function dsRadio({
  id = '',
  name = '',
  value = '',
  label = '',
  description = '',
  checked = false,
  size = 'md',
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-radio', size === 'sm' ? 'ds-radio--sm' : '', className);
  const inputAttrs = [
    'type="radio"',
    'class="ds-radio__input"',
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    `value="${h(value)}"`,
    checked ? 'checked' : '',
    disabled ? 'disabled' : '',
    attrs,
  ].filter(Boolean).join(' ');
  return `<label class="${h(cls)}">` +
    `<input ${inputAttrs}>` +
    `<span class="ds-radio__dot" aria-hidden="true"></span>` +
    `<span class="ds-radio__text">${label ? `<span class="ds-radio__label">${h(label)}</span>` : ''}${description ? `<span class="ds-radio__desc">${h(description)}</span>` : ''}</span>` +
    `</label>`;
}

export function dsRadioGroup({
  name = '',
  label = '',
  value = '',
  options = [],
  layout = 'stack',
  size = 'md',
  className = '',
  attrs = '',
} = {}) {
  const layoutCls = layout === 'inline' ? 'ds-radio-group--inline' : layout === 'cards' ? 'ds-radio-group--cards' : '';
  const cls = joinClasses('ds-radio-group', layoutCls, className);
  const itemsHTML = options.map(opt => dsRadio({
    ...opt,
    name: opt.name || name,
    size: opt.size || size,
    checked: opt.checked !== undefined ? opt.checked : String(opt.value) === String(value),
  })).join('');
  return `<div class="${h(cls)}" role="radiogroup"${label ? ` aria-label="${h(label)}"` : ''}${attrs ? ' ' + attrs : ''}>${itemsHTML}</div>`;
}

export function dsSwitch({
  id = '',
  name = '',
  label = '',
  description = '',
  checked = false,
  size = 'md',
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-switch', size === 'sm' ? 'ds-switch--sm' : '', className);
  const inputAttrs = [
    'type="checkbox"',
    'role="switch"',
    'class="ds-switch__input"',
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    checked ? 'checked' : '',
    disabled ? 'disabled' : '',
    attrs,
  ].filter(Boolean).join(' ');
  return `<label class="${h(cls)}">` +
    `<input ${inputAttrs}>` +
    `<span class="ds-switch__track" aria-hidden="true"><span class="ds-switch__thumb"></span></span>` +
    (label || description
      ? `<span class="ds-switch__text">${label ? `<span class="ds-switch__label">${h(label)}</span>` : ''}${description ? `<span class="ds-switch__desc">${h(description)}</span>` : ''}</span>`
      : '') +
    `</label>`;
}

export function dsDropdown({
  id = 'ds-dropdown',
  label = '',
  placeholder = '선택하세요',
  value = '',
  options = [],
  size = 'md',
  open = false,
  disabled = false,
  action = '',
  optionAction = '',
  className = '',
  attrs = '',
} = {}) {
  const sizeCls = size === 'sm' ? 'ds-dropdown--sm' : size === 'lg' ? 'ds-dropdown--lg' : '';
  const cls = joinClasses('ds-dropdown', sizeCls, open ? 'is-open' : '', className);
  const menuId = `${h(id)}-menu`;
  const normalized = options.map(opt => (typeof opt === 'string' ? {value: opt, label: opt} : opt));
  const selected = normalized.find(opt => String(opt.value) === String(value));
  const triggerAttrs = [
    'type="button"',
    'class="ds-dropdown__trigger"',
    `id="${h(id)}"`,
    'aria-haspopup="listbox"',
    `aria-expanded="${Boolean(open)}"`,
    `aria-controls="${menuId}"`,
    label ? `aria-label="${h(label)}"` : '',
    action ? `data-act="${h(action)}"` : '',
    action ? `data-id="${h(id)}"` : '',
    disabled ? 'disabled' : '',
  ].filter(Boolean).join(' ');

  const itemsHTML = normalized.map(opt => {
    const isSelected = String(opt.value) === String(value);
    const optAttrs = [
      'type="button"',
      'class="ds-dropdown__option"',
      'role="option"',
      `aria-selected="${isSelected}"`,
      `data-value="${h(opt.value)}"`,
      optionAction ? `data-act="${h(optionAction)}"` : '',
      optionAction ? `data-id="${h(opt.value)}"` : '',
      opt.disabled ? 'disabled' : '',
    ].filter(Boolean).join(' ');
    return `<li role="presentation"><button ${optAttrs}>` +
      `<span class="ds-dropdown__option-main">${opt.icon ? dsIcon(opt.icon, {size: 'xs'}) : ''}<span class="ds-dropdown__option-copy"><span class="ds-dropdown__option-label">${h(opt.label)}</span>${opt.meta ? `<span class="ds-dropdown__option-meta">${h(opt.meta)}</span>` : ''}</span></span>` +
      `<span class="ds-dropdown__check" aria-hidden="true">${dsIcon('check', {size: 'xs'})}</span>` +
      `</button></li>`;
  }).join('');

  return `<div class="${h(cls)}" data-ds-dropdown${attrs ? ' ' + attrs : ''}>` +
    `<button ${triggerAttrs}>` +
      `<span class="ds-dropdown__value${selected ? '' : ' is-placeholder'}">${selected?.icon ? dsIcon(selected.icon, {size: 'xs'}) : ''}${h(selected ? selected.label : placeholder)}</span>` +
      `<span class="ds-dropdown__caret" aria-hidden="true">${dsIcon('chevron-down', {size: 'xs'})}</span>` +
    `</button>` +
    `<ul class="ds-dropdown__menu" id="${menuId}" role="listbox" tabindex="-1"${label ? ` aria-label="${h(label)}"` : ''}${open ? '' : ' hidden'}>${itemsHTML}</ul>` +
    `</div>`;
}

export function dsToggleDropdown(dropdown, open) {
  if (!dropdown) return false;
  const trigger = dropdown.querySelector('.ds-dropdown__trigger');
  const menu = dropdown.querySelector('.ds-dropdown__menu');
  if (!trigger || !menu) return false;
  const next = open === undefined ? menu.hidden : Boolean(open);
  menu.hidden = !next;
  trigger.setAttribute('aria-expanded', String(next));
  dropdown.classList.toggle('is-open', next);
  return next;
}

export function dsDropdownKeydown(event) {
  const dropdown = event.target?.closest?.('[data-ds-dropdown]:not([data-ds-select-host])');
  if (!dropdown) return;
  const trigger = dropdown.querySelector('.ds-dropdown__trigger');
  const menu = dropdown.querySelector('.ds-dropdown__menu');
  if (!trigger || !menu) return;
  const options = [...menu.querySelectorAll('.ds-dropdown__option:not(:disabled)')];
  if (!options.length) return;

  if (event.key === 'Escape' && !menu.hidden) {
    event.preventDefault();
    dsToggleDropdown(dropdown, false);
    trigger.focus({preventScroll: true});
    return;
  }

  if (event.target === trigger && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
    event.preventDefault();
    dsToggleDropdown(dropdown, true);
    const active = options.find(el => el.getAttribute('aria-selected') === 'true') || options[0];
    active.focus({preventScroll: true});
    return;
  }

  if (!menu.hidden && event.target.closest?.('.ds-dropdown__option')) {
    const idx = options.indexOf(event.target.closest('.ds-dropdown__option'));
    if (idx === -1) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      options[(idx + 1) % options.length].focus({preventScroll: true});
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      options[(idx - 1 + options.length) % options.length].focus({preventScroll: true});
    } else if (event.key === 'Home') {
      event.preventDefault();
      options[0].focus({preventScroll: true});
    } else if (event.key === 'End') {
      event.preventDefault();
      options.at(-1).focus({preventScroll: true});
    }
  }
}

const STEPPER_SIZES = new Set(['xs', 'sm', 'md', 'lg']);

function clampStepperInt(value, min, max) {
  const safeMin = Number.isFinite(Number(min)) ? Math.floor(Number(min)) : 1;
  const safeMax = Number.isFinite(Number(max)) ? Math.max(safeMin, Math.floor(Number(max))) : safeMin;
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed)) return safeMin;
  return Math.max(safeMin, Math.min(safeMax, parsed));
}

export function dsStepper({
  id = '',
  name = '',
  value = 1,
  min = 1,
  max = 99,
  step = 1,
  size = 'md',
  disabled = false,
  label = '수량',
  inputLabel = '수량 직접 입력',
  decLabel = '수량 줄이기',
  incLabel = '수량 늘리기',
  inputAttrs = '',
  className = '',
  attrs = '',
} = {}) {
  const safeSize = STEPPER_SIZES.has(size) ? size : 'md';
  const safeMin = Number.isFinite(Number(min)) ? Math.floor(Number(min)) : 1;
  const safeMax = Number.isFinite(Number(max)) ? Math.max(safeMin, Math.floor(Number(max))) : safeMin;
  const safeStep = Number.isFinite(Number(step)) && Number(step) > 0 ? Math.floor(Number(step)) : 1;
  const safeVal = clampStepperInt(value, safeMin, safeMax);
  const iconSize = safeSize === 'lg' ? 'md' : 'xs';
  const cls = joinClasses(
    'ds-stepper',
    safeSize !== 'md' ? `ds-stepper--${safeSize}` : '',
    disabled ? 'is-disabled' : '',
    className,
  );
  const decDisabled = disabled || safeVal <= safeMin;
  const incDisabled = disabled || safeVal >= safeMax;
  const inputAttrList = [
    'type="text"',
    'inputmode="numeric"',
    'pattern="[0-9]*"',
    'autocomplete="off"',
    'role="spinbutton"',
    'class="ds-stepper__input ds-num"',
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    `value="${h(safeVal)}"`,
    `aria-label="${h(inputLabel)}"`,
    `aria-valuemin="${h(safeMin)}"`,
    `aria-valuemax="${h(safeMax)}"`,
    `aria-valuenow="${h(safeVal)}"`,
    disabled ? 'disabled' : '',
    inputAttrs,
  ].filter(Boolean).join(' ');

  return `<div class="${h(cls)}" data-ds-stepper data-min="${h(safeMin)}" data-max="${h(safeMax)}" data-step="${h(safeStep)}" role="group" aria-label="${h(label)}"${attrs ? ' ' + attrs : ''}>` +
    `<button type="button" class="ds-stepper__btn ds-stepper__dec" data-ds-stepper-step="-1" aria-label="${h(decLabel)}"${decDisabled ? ' disabled' : ''}>${dsIcon('minus', {size: iconSize})}</button>` +
    `<input ${inputAttrList}>` +
    `<button type="button" class="ds-stepper__btn ds-stepper__inc" data-ds-stepper-step="1" aria-label="${h(incLabel)}"${incDisabled ? ' disabled' : ''}>${dsIcon('plus', {size: iconSize})}</button>` +
    `</div>`;
}

export function dsQtyAction({
  stepper = {},
  button = {},
  size = 'md',
  className = '',
  attrs = '',
} = {}) {
  const safeSize = STEPPER_SIZES.has(size) ? size : 'md';
  const cls = joinClasses('ds-qty-action', safeSize !== 'md' ? `ds-qty-action--${safeSize}` : '', className);
  const stepperHTML = typeof stepper === 'string' ? stepper : dsStepper({...stepper, size: safeSize});
  const buttonHTML = typeof button === 'string' ? button : dsButton({variant: 'primary', ...button, size: safeSize});
  return `<div class="${h(cls)}" data-ds-qty-action${attrs ? ' ' + attrs : ''}>${stepperHTML}${buttonHTML}</div>`;
}

export function dsSyncStepper(stepper, rawValue, {commit = true, emit = false, source = 'api'} = {}) {
  if (!stepper) return 1;
  const input = stepper.querySelector('.ds-stepper__input');
  const dec = stepper.querySelector('.ds-stepper__dec');
  const inc = stepper.querySelector('.ds-stepper__inc');
  const min = Number.isFinite(Number(stepper.dataset.min)) ? Math.floor(Number(stepper.dataset.min)) : 1;
  const max = Number.isFinite(Number(stepper.dataset.max)) ? Math.max(min, Math.floor(Number(stepper.dataset.max))) : min;
  const disabled = stepper.classList.contains('is-disabled') || Boolean(input?.disabled);
  const cleaned = String(rawValue ?? '').replace(/\D+/gu, '');
  const emptyWhileEditing = !commit && cleaned === '';
  let next = emptyWhileEditing ? min : clampStepperInt(cleaned, min, max);

  if (input) {
    if (emptyWhileEditing) {
      input.value = '';
    } else if (commit || cleaned !== String(rawValue ?? '') || Number.parseInt(cleaned, 10) > max) {
      input.value = String(next);
    }
    input.setAttribute('aria-valuenow', String(next));
  }
  if (dec) dec.disabled = disabled || next <= min;
  if (inc) inc.disabled = disabled || next >= max;

  if (emit && typeof CustomEvent === 'function') {
    stepper.dispatchEvent(new CustomEvent('ds:stepper-change', {
      bubbles: true,
      detail: {value: next, min, max, committed: commit, source},
    }));
  }
  return next;
}

const boundStepperRoots = new WeakSet();
export function dsBindSteppers(root = globalThis.document) {
  if (!root || boundStepperRoots.has(root)) return;
  boundStepperRoots.add(root);

  root.addEventListener('click', event => {
    const stepBtn = event.target?.closest?.('[data-ds-stepper-step]');
    if (!stepBtn || stepBtn.disabled) return;
    const stepper = stepBtn.closest('[data-ds-stepper]');
    const input = stepper?.querySelector('.ds-stepper__input');
    if (!stepper || !input || input.disabled) return;
    const dir = Number(stepBtn.dataset.dsStepperStep) < 0 ? -1 : 1;
    const step = Number.isFinite(Number(stepper.dataset.step)) && Number(stepper.dataset.step) > 0
      ? Math.floor(Number(stepper.dataset.step))
      : 1;
    const current = clampStepperInt(input.value, stepper.dataset.min, stepper.dataset.max);
    dsSyncStepper(stepper, current + dir * step, {commit: true, emit: true, source: 'step'});
  });

  root.addEventListener('focusin', event => {
    const input = event.target?.closest?.('.ds-stepper__input');
    if (!input || input.disabled) return;
    try { input.select(); } catch {}
  });

  root.addEventListener('input', event => {
    const input = event.target?.closest?.('.ds-stepper__input');
    if (!input || input.disabled) return;
    const stepper = input.closest('[data-ds-stepper]');
    if (!stepper) return;
    dsSyncStepper(stepper, input.value, {commit: false, emit: true, source: 'input'});
  });

  root.addEventListener('change', event => {
    const input = event.target?.closest?.('.ds-stepper__input');
    if (!input || input.disabled) return;
    const stepper = input.closest('[data-ds-stepper]');
    if (!stepper) return;
    dsSyncStepper(stepper, input.value, {commit: true, emit: true, source: 'commit'});
  });

  root.addEventListener('focusout', event => {
    const input = event.target?.closest?.('.ds-stepper__input');
    if (!input || input.disabled) return;
    const stepper = input.closest('[data-ds-stepper]');
    if (!stepper) return;
    dsSyncStepper(stepper, input.value, {commit: true, emit: true, source: 'blur'});
  });

  root.addEventListener('keydown', event => {
    const input = event.target?.closest?.('.ds-stepper__input');
    if (!input || input.disabled) return;
    const stepper = input.closest('[data-ds-stepper]');
    if (!stepper) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const step = Number.isFinite(Number(stepper.dataset.step)) && Number(stepper.dataset.step) > 0
        ? Math.floor(Number(stepper.dataset.step))
        : 1;
      const current = clampStepperInt(input.value, stepper.dataset.min, stepper.dataset.max);
      dsSyncStepper(stepper, current + (event.key === 'ArrowUp' ? step : -step), {commit: true, emit: true, source: 'key'});
    } else if (event.key === 'Enter') {
      event.preventDefault();
      dsSyncStepper(stepper, input.value, {commit: true, emit: true, source: 'commit'});
    }
  });
}

// =============================================================================
// 11. Pagination (.ds-pagination) — ‹ 이전  [최대 5숫자 · ⋯]  다음 ›
// =============================================================================
export const DS_PAGINATION_MAX_NUMBERS = 5;

export function dsPaginationSlots(currentZeroBased, totalPages, maxNumbers = DS_PAGINATION_MAX_NUMBERS) {
  const total = Math.max(0, Math.floor(totalPages));
  if (total <= 1) return total === 1 ? [1] : [];
  const cap = Math.max(5, Math.floor(maxNumbers));
  if (total <= cap) return Array.from({length: total}, (_, i) => i + 1);
  const cur = Math.max(1, Math.min(total, Math.floor(currentZeroBased) + 1));
  const edgeSpan = cap - 1;
  if (cur <= edgeSpan - 1) {
    return [...Array.from({length: edgeSpan}, (_, i) => i + 1), 'ellipsis', total];
  }
  if (cur >= total - (edgeSpan - 2)) {
    const start = total - edgeSpan + 1;
    return [1, 'ellipsis', ...Array.from({length: edgeSpan}, (_, i) => start + i)];
  }
  const midCount = cap - 2;
  const half = Math.floor(midCount / 2);
  const start = cur - half;
  return [1, 'ellipsis', ...Array.from({length: midCount}, (_, i) => start + i), 'ellipsis', total];
}

export function dsPagination({
  current = 0,
  total = 1,
  maxNumbers = DS_PAGINATION_MAX_NUMBERS,
  label = '목록',
  action = 'page',
  dataPrefix = 'page',
  key = '',
  liveSummary = '',
  className = '',
  attrs = '',
} = {}) {
  const totalPages = Math.max(0, Math.floor(total));
  if (totalPages <= 1) return '';
  const page = Math.max(0, Math.min(totalPages - 1, Math.floor(current)));
  const last = totalPages - 1;
  const keyAttr = key ? ` data-${dataPrefix}="${h(key)}"` : '';
  const navKeyAttr = key ? ` data-${dataPrefix}-controls="${h(key)}"` : '';
  const actAttr = action ? ` data-act="${h(action)}"` : '';
  const prevBtn = `<button type="button" class="ds-page-nav ds-page-nav--prev"${actAttr}${keyAttr} data-${dataPrefix}-step="-1" aria-label="${h(label)} 이전 페이지"${page === 0 ? ' disabled' : ''}>${dsIcon('chevron-left', {size: 'xs'})}<span>이전</span></button>`;
  const nextBtn = `<button type="button" class="ds-page-nav ds-page-nav--next"${actAttr}${keyAttr} data-${dataPrefix}-step="1" aria-label="${h(label)} 다음 페이지"${page === last ? ' disabled' : ''}><span>다음</span>${dsIcon('chevron-right', {size: 'xs'})}</button>`;
  const slotsHTML = dsPaginationSlots(page, totalPages, maxNumbers).map(slot => {
    if (slot === 'ellipsis') return '<span class="ds-page-ellipsis" aria-hidden="true">⋯</span>';
    const isCurrent = slot - 1 === page;
    return `<button type="button" class="ds-page-num${isCurrent ? ' is-current' : ''}"${actAttr}${keyAttr} data-${dataPrefix}-index="${slot - 1}" aria-label="${h(label)} ${slot}페이지"${isCurrent ? ' aria-current="page"' : ''}>${slot}</button>`;
  }).join('');
  const summary = liveSummary || `${page + 1} / ${totalPages}쪽`;
  const cls = ['ds-pagination', className].filter(Boolean).join(' ');
  return `<nav class="${h(cls)}"${navKeyAttr} aria-label="${h(label)} 페이지"${attrs ? ' ' + attrs : ''}>${prevBtn}<div class="ds-page-list">${slotsHTML}</div>${nextBtn}<span class="sr-only" aria-live="polite">${h(summary)}</span></nav>`;
}

// =============================================================================
// 12. Disclosure / Alert / Toast / Range / Menu / Kbd / Table / Section Head
// =============================================================================
export function dsDisclosure({
  summary = '',
  summaryHTML,
  bodyHTML = '',
  open = false,
  bordered = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-disclosure', bordered ? 'ds-disclosure--bordered' : '', className);
  const head = summaryHTML !== undefined
    ? summaryHTML
    : `<span>${h(summary)}</span><span class="ds-disclosure__chev" aria-hidden="true">${dsIcon('chevron-down', {size: 'xs'})}</span>`;
  return `<details class="${h(cls)}"${open ? ' open' : ''}${attrs ? ' ' + attrs : ''}>` +
    `<summary class="ds-disclosure__summary">${head}</summary>` +
    `<div class="ds-disclosure__body">${bodyHTML}</div>` +
    '</details>';
}

export function dsAlert({
  title = '',
  description = '',
  bodyHTML = '',
  tone = 'info',
  icon = '',
  tinted = false,
  actionHTML = '',
  role = '',
  className = '',
  attrs = '',
} = {}) {
  const safeTone = ['info', 'success', 'warning', 'danger', 'accent', 'neutral'].includes(tone) ? tone : 'info';
  const defaultIcon = safeTone === 'danger' ? 'circle-x' : safeTone === 'warning' ? 'alert-triangle' : safeTone === 'success' ? 'circle-check' : '';
  const resolvedIcon = icon === false ? '' : (icon || defaultIcon);
  const resolvedRole = role || (safeTone === 'danger' ? 'alert' : 'status');
  const cls = joinClasses('ds-alert', tinted ? 'ds-alert--tinted' : '', className);
  return `<div class="${h(cls)}" data-tone="${safeTone}" role="${h(resolvedRole)}"${attrs ? ' ' + attrs : ''}>` +
    (resolvedIcon ? `<span class="ds-alert__icon">${dsIcon(resolvedIcon, {size: 'sm'})}</span>` : '') +
    `<div class="ds-alert__body">${title ? `<strong class="ds-alert__title">${h(title)}</strong>` : ''}${bodyHTML || (description ? `<p class="ds-alert__desc">${h(description)}</p>` : '')}</div>` +
    (actionHTML ? `<div class="ds-alert__action">${actionHTML}</div>` : '') +
    '</div>';
}

export function dsToast({
  title = '',
  description = '',
  tone = 'accent',
  badge = '',
  closeAction = '',
  className = '',
  attrs = '',
} = {}) {
  const safeTone = ['accent', 'info', 'success', 'warning', 'danger'].includes(tone) ? tone : 'accent';
  const cls = joinClasses('ds-toast', className);
  const badgeHTML = badge ? dsBadge({variant: 'status', tone: safeTone, label: badge}) : '';
  const closeHTML = closeAction
    ? dsButton({variant: 'icon', size: 'xs', icon: 'x', ariaLabel: '알림 닫기', action: closeAction})
    : '';
  return `<div class="${h(cls)}" data-tone="${safeTone}" role="status"${attrs ? ' ' + attrs : ''}>` +
    badgeHTML +
    `<div class="ds-toast__body">${title ? `<span class="ds-toast__title">${h(title)}</span>` : ''}${description ? `<p class="ds-toast__desc">${h(description)}</p>` : ''}</div>` +
    closeHTML +
    '</div>';
}

// v2.4: range 채움 비율(0–100). dsRange()의 첫 그림과 custom-select.js의 input 동기화가 같은 식을 쓴다.
export function dsRangePercent(value, min = 0, max = 100) {
  const lo = Number(min), hi = Number(max), v = Number(value);
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo || !Number.isFinite(v)) return 0;
  return Math.round(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 1000) / 10;
}

export function dsSyncRange(input) {
  if (!input?.style) return;
  input.style.setProperty('--ds-range-pct', dsRangePercent(input.value, input.min || 0, input.max || 100) + '%');
}

export function dsRange({
  id = '',
  name = '',
  min = 0,
  max = 100,
  step = 1,
  value = 50,
  size = 'md',
  ariaLabel = '조절',
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-range', size === 'sm' ? 'ds-range--sm' : '', className);
  const attrList = [
    'type="range"',
    `class="${h(cls)}"`,
    `style="--ds-range-pct: ${dsRangePercent(value, min, max)}%"`,
    id ? `id="${h(id)}"` : '',
    name ? `name="${h(name)}"` : '',
    `min="${h(min)}"`,
    `max="${h(max)}"`,
    `step="${h(step)}"`,
    `value="${h(value)}"`,
    ariaLabel ? `aria-label="${h(ariaLabel)}"` : '',
    disabled ? 'disabled' : '',
    attrs,
  ].filter(Boolean).join(' ');
  return `<input ${attrList}>`;
}

export function dsMenu({items = [], label = '메뉴', open = true, id = '', className = '', attrs = ''} = {}) {
  const cls = joinClasses('ds-menu', className);
  const body = items.map(item => {
    if (item === '---' || item?.separator) return '<hr class="ds-menu__sep" role="separator">';
    const itemCls = joinClasses('ds-menu__item', item.danger ? 'ds-menu__item--danger' : '', item.className);
    const itemAttrs = [
      'type="button"',
      `class="${h(itemCls)}"`,
      'role="menuitem"',
      'tabindex="-1"',
      item.action ? `data-act="${h(item.action)}"` : '',
      item.id !== undefined && item.id !== '' ? `data-id="${h(item.id)}"` : '',
      item.disabled ? 'disabled' : '',
      item.attrs || '',
    ].filter(Boolean).join(' ');
    return `<button ${itemAttrs}>${item.icon ? dsIcon(item.icon, {size: 'xs'}) : ''}<span>${h(item.label)}</span></button>`;
  }).join('');
  return `<div class="${h(cls)}" role="menu"${id ? ` id="${h(id)}"` : ''} aria-label="${h(label)}"${open ? '' : ' hidden'}${attrs ? ' ' + attrs : ''}>${body}</div>`;
}

// -----------------------------------------------------------------------------
// Menu keyboard & dismissal contract (role="menu") — v2.4
// - 열리면 첫 항목에 포커스, ↑/↓ 순환 · Home/End · 글자 점프, Esc는 닫고 트리거로 복귀,
//   Tab은 닫기, 메뉴·트리거 밖을 누르면(그 클릭을 앱이 처리한 다음 프레임에) 닫기.
// - 앱이 메뉴를 상태로 다시 그리는 구조를 그대로 쓴다: 닫기 = 열린 트리거를 한 번 더 누르기.
// -----------------------------------------------------------------------------
const MENU_ITEM = '[role="menuitem"]:not(:disabled):not([aria-disabled="true"])';
const MENU_TRIGGER = '[aria-haspopup="menu"]';
const nextFrame = run => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 0));

function menuIsShown(menu) {
  return Boolean(menu?.isConnected) && !menu.closest('[hidden]') && menu.getClientRects().length > 0;
}

export function dsMenuItems(menu) {
  return menu ? [...menu.querySelectorAll(MENU_ITEM)].filter(el => !el.closest('[hidden]')) : [];
}

function triggerKey(trigger) {
  if (!trigger) return null;
  return {controls: trigger.getAttribute('aria-controls') || '', act: trigger.dataset?.act || '', id: trigger.dataset?.id || ''};
}

function findTrigger(doc, key) {
  if (!doc || !key) return null;
  const all = [...doc.querySelectorAll(MENU_TRIGGER)];
  return all.find(t => key.controls && t.getAttribute('aria-controls') === key.controls)
    || all.find(t => key.act && t.dataset.act === key.act && (t.dataset.id || '') === key.id)
    || null;
}

export function dsMenuTrigger(menu) {
  if (!menu) return null;
  const doc = menu.ownerDocument;
  const ids = [menu.id, menu.parentElement?.id].filter(Boolean);
  const triggers = [...doc.querySelectorAll(MENU_TRIGGER)];
  for (const id of ids) {
    const byId = triggers.find(t => t.getAttribute('aria-controls') === id);
    if (byId) return byId;
  }
  for (let node = menu.parentElement; node && node !== doc.body; node = node.parentElement) {
    const near = [...node.querySelectorAll(MENU_TRIGGER)].find(t => t.getAttribute('aria-expanded') === 'true');
    if (near) return near;
  }
  return null;
}

function menuFor(trigger) {
  if (!trigger) return null;
  const doc = trigger.ownerDocument;
  const controls = trigger.getAttribute('aria-controls');
  const target = controls ? doc.getElementById(controls) : null;
  const menu = target?.matches?.('[role="menu"]') ? target : target?.querySelector?.('[role="menu"]');
  if (menu) return menu;
  for (let node = trigger.parentElement; node && node !== doc.body; node = node.parentElement) {
    const near = node.querySelector('[role="menu"]');
    if (near) return near;
  }
  return null;
}

export function dsCloseMenu(menu, {focusTrigger = true} = {}) {
  const trigger = dsMenuTrigger(menu);
  if (!trigger) return false;
  const key = triggerKey(trigger);
  const doc = trigger.ownerDocument;
  if (trigger.getAttribute('aria-expanded') === 'true') trigger.click();
  if (focusTrigger) {
    const refocus = () => (trigger.isConnected ? trigger : findTrigger(doc, key))?.focus?.({preventScroll: true});
    refocus();
    nextFrame(refocus);
  }
  return true;
}

export function dsMenuKeydown(event) {
  const item = event.target?.closest?.('[role="menuitem"]');
  const menu = item?.closest?.('[role="menu"]');
  if (!menu) return;
  const items = dsMenuItems(menu);
  if (!items.length) return;
  const idx = items.indexOf(item);
  let next = null;
  if (event.key === 'ArrowDown') next = items[(idx + 1) % items.length];
  else if (event.key === 'ArrowUp') next = items[(idx - 1 + items.length) % items.length];
  else if (event.key === 'Home') next = items[0];
  else if (event.key === 'End') next = items.at(-1);
  else if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    dsCloseMenu(menu, {focusTrigger: true});
    return;
  } else if (event.key === 'Tab') {
    dsCloseMenu(menu, {focusTrigger: false});
    return;
  } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.trim()) {
    const ch = event.key.toLowerCase();
    const order = items.slice(idx + 1).concat(items.slice(0, idx + 1));
    next = order.find(el => el.textContent.trim().toLowerCase().startsWith(ch)) || null;
  }
  if (next) {
    event.preventDefault();
    next.focus({preventScroll: true});
  }
}

const boundMenuRoots = new WeakSet();
export function dsBindMenus(root = globalThis.document) {
  if (!root || boundMenuRoots.has(root)) return;
  boundMenuRoots.add(root);
  const doc = root.ownerDocument || root;
  // 캡처 단계: 메뉴 안의 Esc가 창 닫기 같은 바깥 단축키보다 먼저 처리된다.
  root.addEventListener('keydown', dsMenuKeydown, true);
  // 트리거로 연 메뉴는 앱이 다시 그린 뒤 첫 항목에 포커스한다.
  const focusOpened = key => nextFrame(() => {
    const trigger = findTrigger(doc, key);
    if (!trigger || trigger.getAttribute('aria-expanded') !== 'true') return;
    const menu = menuFor(trigger);
    if (!menuIsShown(menu) || menu.contains(doc.activeElement)) return;
    dsMenuItems(menu)[0]?.focus({preventScroll: true});
  });
  root.addEventListener('click', event => {
    const trigger = event.target?.closest?.(MENU_TRIGGER);
    if (trigger) {
      focusOpened(triggerKey(trigger));
      return;
    }
    const pending = [];
    for (const menu of doc.querySelectorAll('[role="menu"]')) {
      if (!menuIsShown(menu) || menu.contains(event.target)) continue;
      const owner = dsMenuTrigger(menu);
      if (owner && owner.getAttribute('aria-expanded') === 'true') pending.push(triggerKey(owner));
    }
    if (!pending.length) return;
    nextFrame(() => {
      for (const key of pending) {
        const owner = findTrigger(doc, key);
        if (owner?.getAttribute('aria-expanded') === 'true' && menuIsShown(menuFor(owner))) owner.click();
      }
    });
  });
  root.addEventListener('keydown', event => {
    const trigger = event.target?.closest?.(MENU_TRIGGER);
    if (!trigger || event.key !== 'ArrowDown' || trigger.getAttribute('aria-expanded') === 'true') return;
    event.preventDefault();
    trigger.click();
    focusOpened(triggerKey(trigger));
  });
}

// -----------------------------------------------------------------------------
// Dialog controller (v2.4) — 모달 <dialog>를 여는 한 가지 방법.
// showModal + 닫히면 연 단추로 포커스 복귀(restoreFocus가 함수면 그 결과로 결정) + 선택적 바깥(배경) 클릭 닫기.
// Esc는 브라우저 기본 cancel → close를 그대로 쓴다. 돌려주는 close(value)로 닫는다.
// -----------------------------------------------------------------------------
export function dsOpenDialog(dialog, {opener = null, restoreFocus = true, backdropClose = false, onClose = null} = {}) {
  if (!dialog) return {close() {}};
  const doc = dialog.ownerDocument;
  const from = opener || doc?.activeElement || null;
  const onBackdrop = event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    if (!inside) dialog.close();
  };
  if (backdropClose) dialog.addEventListener('click', onBackdrop);
  dialog.addEventListener('close', () => {
    if (backdropClose) dialog.removeEventListener('click', onBackdrop);
    const back = typeof restoreFocus === 'function' ? restoreFocus(dialog.returnValue) : restoreFocus;
    onClose?.(dialog.returnValue);
    if (back && from?.isConnected) from.focus?.({preventScroll: true});
  }, {once: true});
  if (!dialog.open) {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }
  return {close: value => dialog.close(value)};
}

// v2.5 C14: 확인 대화상자 한 함수. 네이티브 <dialog class="ds-modal ds-modal--sm ds-confirm"> + ds-modal 해부(머리 · 본문 · 바닥 단추 묶음)
// + dsOpenDialog(배경 누르면 닫힘 · 연 단추로 포커스 복귀). 확인하면 true, 취소 · 닫기면 false. 이미 열린 확인 창이 있으면 false.
export function dsConfirm({
  title = '확인할까요?',
  body = [],
  kicker = '',
  danger = false,
  confirmLabel = '확인',
  cancelLabel = '취소',
  showCancel = true,
  opener = null,
  className = '',
} = {}) {
  const doc = opener?.ownerDocument || globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') return Promise.resolve(false);
  if (doc.querySelector('dialog.ds-confirm[open]')) return Promise.resolve(false);
  const paragraphs = (Array.isArray(body) ? body : [body]).map(p => String(p ?? '').trim()).filter(Boolean);
  const modal = doc.createElement('dialog');
  modal.className = joinClasses('ds-modal', 'ds-modal--sm', 'ds-confirm', danger ? 'ds-confirm--danger' : '', className);
  modal.setAttribute('aria-labelledby', 'ds-confirm-title');
  if (paragraphs.length) modal.setAttribute('aria-describedby', 'ds-confirm-desc');
  if (danger) modal.setAttribute('role', 'alertdialog');
  const head = '<header class="ds-modal__header"><div class="ds-modal__heading"><div class="ds-modal__heading-copy">' +
    (kicker ? `<span class="ds-modal__kicker">${h(kicker)}</span>` : '') +
    `<h2 class="ds-modal__title" id="ds-confirm-title">${h(title)}</h2></div></div>` +
    dsButton({variant: 'icon', size: 'sm', icon: 'x', ariaLabel: showCancel ? cancelLabel : '닫기', attrs: 'data-ds-confirm-close'}) + '</header>';
  const bodyHTML = paragraphs.length ? `<div class="ds-modal__body" id="ds-confirm-desc">${paragraphs.map(p => `<p>${h(p)}</p>`).join('')}</div>` : '';
  const buttons = [
    showCancel ? dsButton({label: cancelLabel, variant: 'secondary', attrs: 'data-ds-confirm-cancel autofocus'}) : '',
    dsButton({label: confirmLabel, variant: danger ? 'danger' : 'primary', type: 'submit', attrs: `data-ds-confirm-ok${showCancel ? '' : ' autofocus'}`}),
  ].filter(Boolean);
  modal.innerHTML = `<form method="dialog" class="ds-confirm__form">${head}${bodyHTML}<footer class="ds-modal__footer">${dsButtonGroup({buttons, layout: 'equal'})}</footer></form>`;
  return new Promise(resolve => {
    let confirmed = false;
    const form = modal.querySelector('form');
    const ok = modal.querySelector('[data-ds-confirm-ok]');
    const dismiss = () => modal.close();
    if (showCancel) modal.querySelector('[data-ds-confirm-cancel]')?.addEventListener('click', dismiss);
    modal.querySelector('[data-ds-confirm-close]')?.addEventListener('click', dismiss);
    form.addEventListener('submit', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!modal.open || ok?.disabled) return;
      confirmed = true;
      if (ok) ok.disabled = true;
      modal.close();
    });
    modal.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    doc.body.append(modal);
    dsOpenDialog(modal, {opener, backdropClose: true, onClose: () => { modal.remove(); resolve(confirmed); }});
  });
}

export function dsKbd(keys = '', {className = ''} = {}) {
  const list = Array.isArray(keys) ? keys : [keys];
  const cls = joinClasses('ds-kbd', className);
  return list.map(k => `<kbd class="${h(cls)}">${h(k)}</kbd>`).join('');
}

export function dsTable({caption = '', columns = [], rows = [], className = '', attrs = ''} = {}) {
  const cls = joinClasses('ds-table', className);
  const head = columns.map(col => {
    const label = typeof col === 'string' ? col : col.label;
    const isNum = typeof col === 'object' && col.numeric;
    return `<th scope="col"${isNum ? ' class="is-num"' : ''}>${h(label)}</th>`;
  }).join('');
  const body = rows.map(row => `<tr>${row.map((cell, i) => {
    const isNum = typeof columns[i] === 'object' && columns[i].numeric;
    const html = typeof cell === 'object' && cell !== null && 'html' in cell ? cell.html : h(cell);
    return `<td${isNum ? ' class="is-num"' : ''}>${html}</td>`;
  }).join('')}</tr>`).join('');
  return `<div class="ds-table-wrap"><table class="${h(cls)}"${caption ? ` aria-label="${h(caption)}"` : ''}${attrs ? ' ' + attrs : ''}><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// v2.5 C1: 상태 띠. start = 왼쪽 상태 배지 HTML, end = 오른쪽 끝 칸(재화 · 짧은 행동 2개까지) HTML.
export function dsStatusBar({start = '', end = '', label = '', className = ''} = {}) {
  const cls = joinClasses('ds-status-bar', className);
  const role = label ? ` role="group" aria-label="${h(label)}"` : '';
  return `<div class="${h(cls)}"${role}>${start}${end ? `<div class="ds-status-bar__end">${end}</div>` : ''}</div>`;
}

// v2.5 C5: 보조 설명 한 줄. clamp=true면 두 줄에서 자르고 title에 전문을 둔다.
export function dsHint(text = '', {tag = 'p', clamp = false, className = ''} = {}) {
  const safeTag = ['p', 'span', 'small', 'div'].includes(tag) ? tag : 'p';
  const cls = joinClasses('ds-hint', className);
  const clampAttrs = clamp ? ` data-clamp="2" title="${h(text)}"` : '';
  return `<${safeTag} class="${h(cls)}"${clampAttrs}>${h(text)}</${safeTag}>`;
}

// v2.5 C9: 검색 입력. attrs는 입력에 붙는다(data-kit-search 등). 지우기 · Esc는 dsBindSearch가 맡는다.
export function dsSearch({value = '', placeholder = '', label = '검색', size = 'sm', className = '', inputClass = '', attrs = ''} = {}) {
  const safeSize = size === 'md' ? 'md' : 'sm';
  const inputCls = joinClasses('ds-input', safeSize === 'sm' ? 'ds-input--sm' : '', 'ds-search__input', inputClass);
  return `<span class="${h(joinClasses('ds-search', className))}">` +
    dsIcon('search', {size: 'sm', className: 'ds-search__icon'}) +
    `<input type="search" class="${h(inputCls)}" value="${h(value)}" placeholder="${h(placeholder || ' ')}" aria-label="${h(label)}"${attrs ? ' ' + attrs : ''}>` +
    `<button type="button" class="ds-btn ds-btn--icon ds-btn--xs ds-search__clear" data-ds-search-clear aria-label="${h(label)} 지우기">${dsIcon('x', {size: 'xs'})}</button>` +
    '</span>';
}

// 지우기 단추 · Esc: 값을 비우고 input 이벤트를 다시 보내 화면의 검색 처리기가 그대로 반응하게 한다.
export function dsBindSearch(root = document) {
  if (!root || root.__dsSearchBound) return;
  root.__dsSearchBound = true;
  const clear = input => {
    if (!input || !input.value) return false;
    input.value = '';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
    input.focus();
    return true;
  };
  root.addEventListener('click', event => {
    const btn = event.target?.closest?.('[data-ds-search-clear]');
    if (!btn) return;
    event.preventDefault();
    clear(btn.closest('.ds-search')?.querySelector('.ds-search__input'));
  });
  root.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const input = event.target?.closest?.('.ds-search__input');
    if (input && clear(input)) { event.preventDefault(); event.stopPropagation(); }
  }, true);
}

// v2.5 C6: 단계 목록. steps = [{label, state:'done'|'current'|'todo'}]. 완료는 체크 아이콘.
export function dsSteps({steps = [], orientation = 'vertical', label = '', className = ''} = {}) {
  const cls = joinClasses('ds-steps', className);
  const orient = orientation === 'horizontal' ? ' data-orientation="horizontal"' : '';
  const aria = label ? ` aria-label="${h(label)}"` : '';
  const items = steps.map(step => {
    const state = ['done', 'current', 'todo'].includes(step?.state) ? step.state : (step?.done ? 'done' : 'todo');
    const mark = state === 'done' ? dsIcon('check', {size: 'xs'}) : '';
    const sr = state === 'done' ? '<span class="ds-sr-only">완료 </span>' : state === 'current' ? '<span class="ds-sr-only">지금 </span>' : '';
    return `<li class="ds-steps__item" data-state="${state}"${state === 'current' ? ' aria-current="step"' : ''}><span class="ds-steps__mark" aria-hidden="true">${mark}</span><span class="ds-steps__label">${sr}${h(step?.label ?? '')}</span></li>`;
  }).join('');
  return `<ol class="${h(cls)}"${orient}${aria}>${items}</ol>`;
}

// v2.5 C7: 눈금 막대. cells 칸에 value/max 비율만큼 불을 켠다. decorative=true면 옆 글자가 값을 말하므로 숨긴다.
export function dsMeter({value = 0, max = 1, cells = null, label = '', tone = '', thin = false, decorative = false, className = ''} = {}) {
  const safeMax = Math.max(1, Number(max) || 1);
  const v = Math.max(0, Math.min(safeMax, Number(value) || 0));
  const count = Math.max(1, Math.min(48, Math.round(cells ?? safeMax)));
  const on = Math.round((v / safeMax) * count);
  const cls = joinClasses('ds-meter', thin ? 'ds-meter--thin' : '', className);
  const toneAttr = ['success', 'warning', 'danger'].includes(tone) ? ` data-tone="${tone}"` : '';
  const role = decorative ? ' aria-hidden="true"' : ` role="meter" aria-valuenow="${v}" aria-valuemin="0" aria-valuemax="${safeMax}"${label ? ` aria-label="${h(label)}"` : ''}`;
  const items = Array.from({length: count}, (_, i) => `<span class="ds-meter__cell"${i < on ? ' data-on="true"' : ''}></span>`).join('');
  return `<div class="${h(cls)}"${toneAttr}${role}>${items}</div>`;
}

// v2.5 C3: 선택 타일. mediaHTML · badgesHTML · valueHTML · countHTML은 이미 안전한 HTML, name · sub는 글자.
export function dsTile({
  mediaHTML = '',
  badgesHTML = '',
  name = '',
  nameHTML = '',
  sub = '',
  valueHTML = '',
  countHTML = '',
  selected = false,
  disabled = false,
  className = '',
  attrs = '',
} = {}) {
  const cls = joinClasses('ds-tile', className);
  const foot = valueHTML || countHTML
    ? `<span class="ds-tile__foot">${valueHTML ? `<span class="ds-tile__value">${valueHTML}</span>` : ''}${countHTML ? `<span class="ds-tile__count">${countHTML}</span>` : ''}</span>`
    : '';
  return `<button type="button" class="${h(cls)}" aria-pressed="${selected ? 'true' : 'false'}"${disabled ? ' disabled' : ''}${attrs ? ' ' + attrs : ''}>` +
    `<span class="ds-tile__head"><span class="ds-tile__media">${mediaHTML}</span>${badgesHTML ? `<span class="ds-tile__badges">${badgesHTML}</span>` : ''}</span>` +
    `<span class="ds-tile__body"><span class="ds-tile__title">${nameHTML || `<span class="ds-tile__name">${h(name)}</span>`}</span>${sub ? `<span class="ds-tile__sub">${h(sub)}</span>` : ''}</span>` +
    foot + '</button>';
}

// v2.5 C2: 인스펙터. 비었으면 emptyText만 받아 .ds-empty를 넣는다.
export function dsInspector({
  mediaHTML = '',
  name = '',
  titleExtraHTML = '',
  meta = '',
  bodyHTML = '',
  footHTML = '',
  emptyText = '',
  label = '',
  className = '',
  attrs = '',
} = {}) {
  const aria = label ? ` aria-label="${h(label)}"` : '';
  const extra = attrs ? ' ' + attrs : '';
  if (emptyText) {
    return `<section class="${h(joinClasses('ds-inspector ds-inspector--empty', className))}"${aria}${extra}><p class="ds-empty ds-empty--compact">${h(emptyText)}</p></section>`;
  }
  const head = `<div class="ds-inspector__head"><div class="ds-inspector__title"><strong class="ds-inspector__name">${h(name)}</strong>${titleExtraHTML}</div>${meta ? `<span class="ds-inspector__meta">${h(meta)}</span>` : ''}</div>`;
  const top = mediaHTML ? `<div class="ds-inspector__top"><div class="ds-inspector__media">${mediaHTML}</div>${head}</div>` : head;
  return `<section class="${h(joinClasses('ds-inspector', className))}"${aria}${extra}>${top}${bodyHTML}${footHTML ? `<div class="ds-inspector__foot">${footHTML}</div>` : ''}</section>`;
}

export function dsSectionHead({kicker = '', title = '', meta = '', badgeHTML = '', trailHTML = '', tag = 'h3', className = ''} = {}) {
  const safeTag = ['h2', 'h3', 'h4', 'div'].includes(tag) ? tag : 'h3';
  const cls = joinClasses('ds-section-head', className);
  return `<div class="${h(cls)}">` +
    (kicker ? `<span class="ds-section-head__kicker">${h(kicker)}</span>` : '') +
    (title ? `<${safeTag} class="ds-section-head__title">${h(title)}</${safeTag}>` : '') +
    badgeHTML +
    (meta ? `<span class="ds-section-head__meta">${h(meta)}</span>` : '') +
    (trailHTML ? `<div class="ds-section-head__trail">${trailHTML}</div>` : '') +
    '</div>';
}
