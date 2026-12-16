import {dsIcon} from './primitives.js';

const PARCHMENT_SELECTOR = [
  '[data-surface="parchment"]',
  '.cb-sheet',
  '.cb-patron-body',
  '.kit-bag-dock',
  '.kit-shop-inspector',
  '.kit-blacksmith-head',
  '.kit-supply-summary',
  '.yard-hero',
  '.yard-bench',
  '.guild-parch',
  '.news-card[open]',
  '.stroll-cue[open]',
].join(',');

const AUTO_WIDTH_SELECTOR = '.ds-control-group, .kx-selects, .yard-home-field, .supply-choice, .display-font-row';
const AUTO_WIDTH_CLASSES = ['kit-inventory-sort-select', 'kit-sort-select', 'kx-select'];

let uid = 0;
let activeEntry = null;
let globalsBound = false;
const entries = new WeakMap();
const observers = new WeakMap();

const supportsPopover = typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;

function escText(value) {
  return String(value ?? '');
}

function selectedOptionOf(select) {
  if (!select) return null;
  if (select.selectedIndex >= 0 && select.options[select.selectedIndex]) {
    return select.options[select.selectedIndex];
  }
  return select.options[0] || null;
}

function sizeClassOf(select) {
  if (select.classList.contains('ds-select--sm')) return 'ds-dropdown--sm';
  if (select.classList.contains('ds-select--lg')) return 'ds-dropdown--lg';
  return '';
}

function isAutoWidth(select, host) {
  if (AUTO_WIDTH_CLASSES.some(cls => select.classList.contains(cls))) return true;
  if (select.style?.width === 'auto') return true;
  if (host?.parentElement?.matches?.(AUTO_WIDTH_SELECTOR)) return true;
  if (select.parentElement?.matches?.(AUTO_WIDTH_SELECTOR)) return true;
  return false;
}

function isParchmentContext(el) {
  return Boolean(el?.closest?.(PARCHMENT_SELECTOR));
}

function setMenuOpenState(entry, open) {
  const {wrapper, trigger, menu} = entry;
  if (open) {
    if (supportsPopover) {
      menu.hidden = false;
      try {
        if (!menu.matches(':popover-open')) menu.showPopover();
      } catch {
        menu.hidden = false;
      }
    } else {
      menu.hidden = false;
    }
    wrapper.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
  } else {
    if (supportsPopover) {
      try {
        if (menu.matches(':popover-open')) menu.hidePopover();
      } catch {}
      menu.hidden = true;
    } else {
      menu.hidden = true;
    }
    wrapper.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  }
}

function positionMenu(entry) {
  const {trigger, menu} = entry;
  const rect = trigger.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
  const vh = window.innerHeight || document.documentElement.clientHeight || 800;
  const margin = 8;
  const gap = 4;

  const minWidth = Math.max(Math.round(rect.width), 148);
  const maxWidth = Math.max(minWidth, Math.min(vw - margin * 2, Math.max(Math.round(rect.width), 360)));
  menu.style.minWidth = `${minWidth}px`;
  menu.style.maxWidth = `${maxWidth}px`;
  menu.style.width = 'max-content';
  menu.style.maxHeight = '260px';

  const mRect = menu.getBoundingClientRect();
  const spaceBelow = vh - rect.bottom - margin - gap;
  const spaceAbove = rect.top - margin - gap;
  const openUp = spaceBelow < Math.min(mRect.height || 180, 200) && spaceAbove > spaceBelow;
  const avail = Math.max(112, Math.min(260, openUp ? spaceAbove : spaceBelow));
  menu.style.maxHeight = `${Math.floor(avail)}px`;

  const finalRect = menu.getBoundingClientRect();
  const top = openUp
    ? Math.max(margin, Math.round(rect.top - finalRect.height - gap))
    : Math.min(vh - margin - finalRect.height, Math.round(rect.bottom + gap));
  const left = Math.min(
    Math.max(margin, Math.round(rect.left)),
    Math.max(margin, Math.round(vw - finalRect.width - margin))
  );

  menu.style.top = `${top}px`;
  menu.style.left = `${left}px`;
  menu.dataset.placement = openUp ? 'top' : 'bottom';
}

function buildOptionItem(opt, currentValue, doc) {
  const li = doc.createElement('li');
  li.setAttribute('role', 'presentation');
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.className = 'ds-dropdown__option';
  btn.setAttribute('role', 'option');
  const isSelected = opt.selected || opt.value === currentValue;
  btn.setAttribute('aria-selected', String(isSelected));
  btn.dataset.value = opt.value;
  if (opt.disabled) btn.disabled = true;

  const main = doc.createElement('span');
  main.className = 'ds-dropdown__option-main';
  const copy = doc.createElement('span');
  copy.className = 'ds-dropdown__option-copy';
  const label = doc.createElement('span');
  label.className = 'ds-dropdown__option-label';
  label.textContent = escText(opt.textContent?.trim() || opt.label || '');
  copy.appendChild(label);
  main.appendChild(copy);

  const check = doc.createElement('span');
  check.className = 'ds-dropdown__check';
  check.setAttribute('aria-hidden', 'true');
  check.innerHTML = dsIcon('check', {size: 'xs'});

  btn.appendChild(main);
  btn.appendChild(check);
  li.appendChild(btn);
  return li;
}

function rebuildMenu(entry) {
  const {select, menu} = entry;
  const doc = select.ownerDocument;
  menu.textContent = '';
  const curVal = select.value;
  const frag = doc.createDocumentFragment();

  for (const child of select.children) {
    if (child.tagName === 'OPTGROUP') {
      const groupLi = doc.createElement('li');
      groupLi.className = 'ds-dropdown__group-label';
      groupLi.setAttribute('role', 'presentation');
      groupLi.textContent = escText(child.label || '');
      frag.appendChild(groupLi);
      for (const opt of child.children) {
        if (opt.tagName === 'OPTION') {
          const item = buildOptionItem(opt, curVal, doc);
          if (child.disabled) item.querySelector('button').disabled = true;
          frag.appendChild(item);
        }
      }
    } else if (child.tagName === 'OPTION') {
      frag.appendChild(buildOptionItem(child, curVal, doc));
    }
  }
  menu.appendChild(frag);
}

function syncTrigger(entry) {
  const {select, wrapper, trigger, valueEl} = entry;
  const opt = selectedOptionOf(select);
  const label = opt ? escText(opt.textContent?.trim() || opt.label || '') : '선택';
  valueEl.textContent = opt?.dataset.shortLabel || label;
  valueEl.classList.toggle('is-placeholder', Boolean(opt && opt.value === '' && opt.disabled));
  trigger.disabled = Boolean(select.disabled);
  const ariaLabel = select.getAttribute('aria-label');
  if (ariaLabel) trigger.setAttribute('aria-label', `${ariaLabel}: ${label}`);
  else if (select.title) trigger.title = select.title;

  wrapper.classList.toggle('ds-dropdown--sm', select.classList.contains('ds-select--sm'));
  wrapper.classList.toggle('ds-dropdown--lg', select.classList.contains('ds-select--lg'));
  wrapper.classList.toggle('ds-dropdown--auto', isAutoWidth(select, wrapper));
}

function closeActive({restoreFocus = false} = {}) {
  const entry = activeEntry;
  if (!entry) return;
  activeEntry = null;
  setMenuOpenState(entry, false);
  if (restoreFocus && entry.trigger.isConnected) {
    entry.trigger.focus({preventScroll: true});
  }
}

function openEntry(entry) {
  if (entry.select.disabled) return;
  if (activeEntry && activeEntry !== entry) closeActive();

  rebuildMenu(entry);
  if (isParchmentContext(entry.wrapper)) entry.menu.dataset.surface = 'parchment';
  else delete entry.menu.dataset.surface;

  activeEntry = entry;
  setMenuOpenState(entry, true);
  positionMenu(entry);

  const selectedBtn = entry.menu.querySelector('.ds-dropdown__option[aria-selected="true"]:not(:disabled)')
    || entry.menu.querySelector('.ds-dropdown__option:not(:disabled)');
  if (selectedBtn) {
    selectedBtn.scrollIntoView({block: 'nearest'});
    selectedBtn.focus({preventScroll: true});
  }
}

function selectValue(entry, nextValue) {
  const {select} = entry;
  const changed = select.value !== nextValue;
  select.value = nextValue;
  syncTrigger(entry);
  closeActive({restoreFocus: true});
  if (changed) {
    select.dispatchEvent(new Event('input', {bubbles: true}));
    select.dispatchEvent(new Event('change', {bubbles: true}));
  }
}

function bindGlobals(doc) {
  if (globalsBound) return;
  globalsBound = true;

  doc.addEventListener('pointerdown', event => {
    if (!activeEntry) return;
    const t = event.target;
    if (activeEntry.wrapper.contains(t) || activeEntry.menu.contains(t)) return;
    closeActive();
  }, true);

  doc.addEventListener('click', event => {
    const label = event.target?.closest?.('label');
    if (!label || event.target.closest('[data-ds-select-host]')) return;
    const ctrl = label.control || (label.htmlFor ? doc.getElementById(label.htmlFor) : label.querySelector('select'));
    if (!ctrl || ctrl.tagName !== 'SELECT') return;
    const entry = entries.get(ctrl);
    if (!entry) return;
    event.preventDefault();
    entry.trigger.focus({preventScroll: true});
    if (activeEntry === entry) closeActive();
    else openEntry(entry);
  });

  doc.addEventListener('keydown', event => {
    if (!activeEntry) return;
    const {menu} = activeEntry;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      closeActive({restoreFocus: true});
      return;
    }
    if (event.key === 'Tab') {
      closeActive();
      return;
    }
    const opts = [...menu.querySelectorAll('.ds-dropdown__option:not(:disabled)')];
    if (!opts.length) return;
    const cur = doc.activeElement?.closest?.('.ds-dropdown__option');
    const idx = cur ? opts.indexOf(cur) : -1;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      opts[(idx + 1) % opts.length].focus({preventScroll: true});
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      opts[(idx - 1 + opts.length) % opts.length].focus({preventScroll: true});
    } else if (event.key === 'Home') {
      event.preventDefault();
      opts[0].focus({preventScroll: true});
    } else if (event.key === 'End') {
      event.preventDefault();
      opts[opts.length - 1].focus({preventScroll: true});
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const ch = event.key.toLowerCase();
      const start = idx >= 0 ? idx + 1 : 0;
      const hit = opts.slice(start).concat(opts.slice(0, start))
        .find(btn => btn.textContent.trim().toLowerCase().startsWith(ch));
      if (hit) {
        event.preventDefault();
        hit.focus({preventScroll: true});
      }
    }
  });

  doc.addEventListener('scroll', event => {
    if (!activeEntry) return;
    if (activeEntry.menu.contains(event.target)) return;
    closeActive();
  }, true);

  window.addEventListener('resize', () => {
    if (!activeEntry) return;
    closeActive();
  });
}

export function enhanceCustomSelect(select) {
  if (!select || select.tagName !== 'SELECT') return null;
  if (select.dataset.dsCustomSelect === 'skip') return null;
  if (select.multiple || Number(select.size) > 1) return null;
  if (entries.has(select)) {
    const existing = entries.get(select);
    syncTrigger(existing);
    return existing.wrapper;
  }

  const doc = select.ownerDocument;
  bindGlobals(doc);

  const id = `ds-cs-${++uid}`;
  const existingWrap = select.parentElement?.classList?.contains('ds-select-wrap')
    ? select.parentElement
    : null;
  let wrapper;
  if (existingWrap) {
    wrapper = existingWrap;
    wrapper.classList.remove('ds-select-wrap');
    wrapper.querySelector('.ds-select-wrap__caret')?.remove();
  } else {
    wrapper = doc.createElement('span');
    select.parentNode?.insertBefore(wrapper, select);
    wrapper.appendChild(select);
  }

  wrapper.classList.add('ds-dropdown');
  const sizeCls = sizeClassOf(select);
  if (sizeCls) wrapper.classList.add(sizeCls);
  if (isAutoWidth(select, wrapper)) wrapper.classList.add('ds-dropdown--auto');
  wrapper.setAttribute('data-ds-dropdown', '');
  wrapper.setAttribute('data-ds-select-host', '1');

  select.dataset.dsCustomSelect = '1';
  select.classList.add('ds-select-native');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const trigger = doc.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ds-dropdown__trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', `${id}-menu`);

  const valueEl = doc.createElement('span');
  valueEl.className = 'ds-dropdown__value';
  const caretEl = doc.createElement('span');
  caretEl.className = 'ds-dropdown__caret';
  caretEl.setAttribute('aria-hidden', 'true');
  caretEl.innerHTML = dsIcon('chevron-down', {size: 'xs'});

  trigger.appendChild(valueEl);
  trigger.appendChild(caretEl);

  const menu = doc.createElement('ul');
  menu.className = 'ds-dropdown__menu ds-dropdown__menu--floating';
  menu.id = `${id}-menu`;
  menu.setAttribute('role', 'listbox');
  menu.tabIndex = -1;
  menu.hidden = true;
  if (supportsPopover) menu.setAttribute('popover', 'manual');
  if (select.getAttribute('aria-label')) menu.setAttribute('aria-label', select.getAttribute('aria-label'));

  wrapper.appendChild(trigger);
  wrapper.appendChild(menu);

  const entry = {select, wrapper, trigger, valueEl, menu};
  entries.set(select, entry);
  syncTrigger(entry);

  trigger.addEventListener('click', event => {
    event.preventDefault();
    event.stopPropagation();
    if (activeEntry === entry) closeActive();
    else openEntry(entry);
  });

  trigger.addEventListener('keydown', event => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      if (activeEntry !== entry) openEntry(entry);
    }
  });

  menu.addEventListener('click', event => {
    const optBtn = event.target?.closest?.('.ds-dropdown__option');
    if (!optBtn || optBtn.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    selectValue(entry, optBtn.dataset.value ?? '');
  });

  select.addEventListener('change', () => {
    syncTrigger(entry);
  });

  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => {
      syncTrigger(entry);
      if (activeEntry === entry) {
        rebuildMenu(entry);
        positionMenu(entry);
      }
    });
    obs.observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'class', 'aria-label'],
    });
    observers.set(select, obs);
  }

  return wrapper;
}

export function enhanceAllCustomSelects(root = typeof document !== 'undefined' ? document : null) {
  if (!root) return 0;
  let count = 0;
  if (root.tagName === 'SELECT') {
    if (enhanceCustomSelect(root)) count++;
    return count;
  }
  const list = root.querySelectorAll ? root.querySelectorAll('select:not([data-ds-custom-select])') : [];
  for (const sel of list) {
    if (enhanceCustomSelect(sel)) count++;
  }
  return count;
}

let rootObserver = null;
export function initCustomSelects(root = typeof document !== 'undefined' ? document.body : null) {
  if (!root) return;
  enhanceAllCustomSelects(root);
  if (rootObserver || typeof MutationObserver === 'undefined') return;
  rootObserver = new MutationObserver(mutations => {
    let dirty = false;
    for (const m of mutations) {
      for (const node of m.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.tagName === 'SELECT' || node.querySelector?.('select:not([data-ds-custom-select])')) {
          dirty = true;
          break;
        }
      }
      if (dirty) break;
    }
    if (dirty) enhanceAllCustomSelects(root);
  });
  rootObserver.observe(root, {childList: true, subtree: true});
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initCustomSelects(document.body), {once: true});
  } else {
    initCustomSelects(document.body);
  }
}
