import {sceneIcons} from './scene/icons.mjs';
import {dsBadge} from './ds/primitives.js';

const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

// 안전한 localStorage 접근자 (사생활 보호·스토리지 제한 환경 대응).
export function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

// 분 단위 게임 시간 → 한국어 기간 표기 ('X일 Y시간', 'Y시간 Z분', 'Z분').
export function formatDuration(minutes, {
  days = true,
  round = 'round',
  minMinute = 1,
  keepMinutesUnderHours = 3,
  zeroHours = false,
} = {}) {
  const raw = Math.max(0, Number(minutes) || 0);
  const m = round === 'ceil' ? Math.ceil(raw) : Math.round(raw);
  const d = days ? Math.floor(m / 1440) : 0;
  const rem = days ? m % 1440 : m;
  const hr = Math.floor(rem / 60);
  const mi = rem % 60;
  if (d) return `${d}일${(hr || zeroHours) ? ` ${hr}시간` : ''}`;
  if (hr) {
    const showMin = mi > 0 && (keepMinutesUnderHours === Infinity || hr < keepMinutesUnderHours);
    return `${hr}시간${showMin ? ` ${mi}분` : ''}`;
  }
  return `${Math.max(minMinute, mi)}분`;
}

// 도메인 상태 배지(yard-chip 등) → 디자인 시스템 dsBadge() 단일 통로.
const CHIP_TONES = Object.freeze({point: 'accent', ok: 'success', warn: 'warning', sub: 'info'});
export function dsStatusChip(label, tone = '', className = 'yard-chip') {
  const mapped = CHIP_TONES[tone] || (tone || 'neutral');
  return dsBadge({label, tone: mapped, className});
}

// 리뉴얼(d3) 단일 테마용 라벨: 두 번째 인자(한국어 리뉴얼 문구)를 우선 표시한다.
export function themeLabel(original, rpg) {
  return escapeHTML(rpg ?? original);
}

// 리뉴얼 화면 결에서는 화면 글자에 영문 약어와 옛 표지를 쓰지 않는다.
// 규칙·기록 쪽 문자열은 그대로 두고, 화면에 붙이기 직전의 글자와 도움말 속성만 바꾼다.
const STAT_KO = {STR:'근력', DEX:'민첩', INT:'지능', VIT:'체력', WIS:'지혜', LUK:'행운'};
const SLOT_CODES = /\b(?:WPN|ACC|ARM|ARMOR|GEM|ORB|ACCESSORY|WEAPON)\s*·\s*/g;
export function renewalText(text) {
  if (!/[A-Z]{2}|T-\d|Z\d\d/.test(text)) return text;
  return text
    .replace(/\[ ?T-(\d+) \/\/ ([^\]]*?) ?\]/g,'$1턴 · $2')
    .replace(/\[ ?EDIT \/\/ ([^\]]*?) ?\]/g,'$1')
    .replace(/\b[A-Z]{3,}(?: [A-Z]+)* \/\/ /g,'')
    .replace(/\b(?:ABILITY|JOB SKILLS) · /g,'')
    .replace(SLOT_CODES,'')
    .replace(/\bNEXT · /g,'다음 · ')
    .replace(/\bCOMPLETED · /g,'완료 · ')
    .replace(/\bT-(\d+)\b/g,'$1턴')
    .replace(/\b(STR|DEX|INT|VIT|WIS|LUK)\b/g,code => STAT_KO[code])
    .replace(/^(\s*)SYSTEM(\s*)$/,'$1기록$2')
    .replace(/^(\s*)Z\d\d (?=\S)/,'$1');
}
const COPY_PARTS = /(<textarea\b[^>]*>[\s\S]*?<\/textarea>)|(>)([^<]+)(?=<)|\b(data-tooltip(?:-sub|-lines|-kicker)?|title|aria-label)="([^"]*)"/g;
export function renewalCopy(html) {
  if (globalThis.document?.documentElement?.dataset?.visualTheme !== 'd3' || typeof html !== 'string') return html;
  return html.replace(COPY_PARTS,(all, area, open, text, attr, value) =>
    area ? area : open ? open + renewalText(text) : attr + '="' + renewalText(value) + '"');
}

// 리뉴얼 문양: 바깥 틀이 갈래(마름모=전투, 원=탐색, 네모=교류, 육각=등반자 메뉴), 안쪽 무늬가 행동을 나타낸다.
const SIGIL_FRAMES = {
  d:'<path d="M16 2 30 16 16 30 2 16z"/>', o:'<circle cx="16" cy="16" r="14"/>',
  q:'<rect x="3" y="3" width="26" height="26"/>', h:'<path d="M16 2 28 9v14L16 30 4 23V9z"/>',
};
const SIGIL_MARKS = {
  attack:['d','<path d="M16 9l6 10H10z"/><path d="M16 19v5"/>'],
  guard:['d','<path d="M16 9l7 7-7 7-7-7z"/><path d="M9 16h14"/>'],
  role:['d','<circle cx="16" cy="16" r="5"/><path d="M16 2v9M16 21v9M2 16h9M21 16h9"/>'],
  arcane:['d','<path d="M16 8v16M8 16h16M10.5 10.5l11 11M21.5 10.5l-11 11"/><circle cx="16" cy="16" r="2"/>'],
  clue:['o','<circle cx="16" cy="16" r="6"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4"/>'],
  search:['o','<path d="M16 6v20M6 16h20"/><rect x="13" y="13" width="6" height="6"/>'],
  move:['o','<path d="M10 10l6 6-6 6M17 10l6 6-6 6"/>'],
  gather:['o','<path d="M16 10 10.5 20h11z"/><circle cx="16" cy="10" r="2.5"/><circle cx="10.5" cy="20" r="2.5"/><circle cx="21.5" cy="20" r="2.5"/>'],
  rest:['o','<path d="M7 20h18M10 20a6 6 0 0 1 12 0"/>'],
  talk:['q','<path d="M13 9a8 8 0 0 0 0 14M19 9a8 8 0 0 1 0 14"/><circle cx="16" cy="16" r="1.5" fill="currentColor"/>'],
  ally:['q','<circle cx="13" cy="16" r="5"/><circle cx="19" cy="16" r="5"/>'],
  retreat:['q','<path d="M17 10l-6 6 6 6M11 16h11"/>'],
  stat:['h','<path d="M16 10l5 3.5-1.5 6.5-3.5 1.5-4.5-3 .5-5.5z"/>'],
  quest:['h','<path d="M11 10h10M11 15h10M11 20h6"/>'],
  job:['h','<path d="M10 20.5l6-6 6 6M10 15l6-6 6 6"/>'],
  gear:['h','<path d="M10.5 10.5l11 11M21.5 10.5l-11 11"/><circle cx="16" cy="16" r="2.5" fill="currentColor"/>'],
  bag:['h','<rect x="10.5" y="14" width="11" height="8.5"/><path d="M13 14v-1.5a3 3 0 0 1 6 0V14"/>'],
  mail:['h','<rect x="9.5" y="11.5" width="13" height="9"/><path d="M9.5 12l6.5 5 6.5-5"/>'],
  bell:['h','<path d="M11 20.5h10M12 20.5v-5a4 4 0 0 1 8 0v5"/><path d="M15 23h2"/>'],
  guild:['h','<path d="M16 9.5l5.5 2v4c0 3.4-2.5 5.8-5.5 7-3-1.2-5.5-3.6-5.5-7v-4z"/><path d="M13.5 16l2 2 3.5-3.8"/>'],
  home:['h','<path d="M9.5 16.5 16 11l6.5 5.5"/><path d="M11.5 15.2V22h9v-6.8"/><path d="M14.5 22v-3.5h3V22"/>'],
};
export const SIGIL_NAMES = Object.freeze(Object.keys(SIGIL_MARKS));
export function sigil(name, className = '') {
  const mark = SIGIL_MARKS[name] || SIGIL_MARKS.clue;
  return `<svg class="sigil${className ? ' ' + escapeHTML(className) : ''}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIGIL_FRAMES[mark[0]]}${mark[1]}</svg>`;
}

export function icon(name) {
  const svg = Object.hasOwn(sceneIcons, name) ? sceneIcons[name] : '';
  return `<span class="icon scene-icon" aria-hidden="true">${svg}</span>`;
}

// attrs and HTML slots contain markup assembled by renderers. Plain labels are escaped.
export function renderButton({label='', action='', glyph='', className='', type='button', attrs='', contentHTML, rpgLabel}) {
  const classes = className ? ` class="${escapeHTML(className)}"` : '';
  const command = action ? ` data-act="${escapeHTML(action)}"` : '';
  const content = (glyph ? icon(glyph) : '') + (contentHTML ?? (rpgLabel === undefined ? escapeHTML(label) : themeLabel(label, rpgLabel)));
  return `<button type="${escapeHTML(type)}"${classes}${command}${attrs ? ' '+attrs : ''}>${content}</button>`;
}

export function actionButton(label, action, glyph, className = '', attrs = '', rpgLabel) {
  return renderButton({label,action,glyph,className,attrs,rpgLabel});
}

// One header for every popup: "CODE // 제목" plus the boxed × (the × always means cancel).
// titleHTML must already be escaped.
// 리뉴얼(D-3)에서는 영문 코드 대신 한국어 머리글과 문양을 보여 준다.
const POPUP_KICKERS = {CAMP:['시간 보내기','rest'], INN:['여관 · 하룻밤','rest'], HOME:['내 거처 · 휴식','home'], REROLL:['이 장면만 다시','move'], MOVE:['길 떠나기','move'],
  SCHEDULE:['이번 주 일정','quest'], EXPLORE:['이 거리에서','search'], NEWS:['종루와 일정','bell'], HUB:['일정 · 소식 · 둘러보기','bell'], NOTICES:['안내 · 기록','bell']};
export function popupHead({titleId, code, titleHTML, closeLabel, closeAttrs = '', extraHTML = ''}) {
  const key = String(code).split(/\s/u)[0];
  const [kicker, mark] = POPUP_KICKERS[key] || ['', ''];
  return `<header class="popup-head hatch-strip">${mark ? `<span class="popup-sigil d3-only" aria-hidden="true">${sigil(mark)}</span>` : ''}<h2 id="${escapeHTML(titleId)}"><span class="window-code dossier-mono" aria-hidden="true"><span class="d3-hide">${code} // </span>${kicker ? `<span class="d3-only">${escapeHTML(kicker)}</span>` : ''}</span>${titleHTML}</h2>${extraHTML}`
    + renderButton({glyph:'x', className:'window-control popup-close ds-btn ds-btn--icon ds-btn--sm', attrs:`aria-label="${escapeHTML(closeLabel)}" title="닫기"${closeAttrs ? ' '+closeAttrs : ''}`})
    + '</header>';
}

export function drawerCloseButton(title,action='close-panel') {
  return actionButton('',action,'x','window-control popup-close ds-btn ds-btn--icon ds-btn--sm',`aria-label="${escapeHTML(title)} 닫기" title="닫기"`);
}

export function actionLink(label,href,{className='link-btn',glyph='',newTab=false}={}) {
  const target = newTab ? ` target="_blank" rel="noopener noreferrer" aria-label="${escapeHTML(label)} (새 탭에서 열기)"` : '';
  return `<a class="${escapeHTML(className)}" href="${escapeHTML(href)}"${target}>${glyph ? icon(glyph) : ''}${escapeHTML(label)}</a>`;
}

export function renderDisclosure({summary='', summaryHTML, bodyHTML='', className='', attrs='', summaryAttrs='', open=false}) {
  const classes = className ? 'ds-disclosure scene-disclosure '+className : 'ds-disclosure scene-disclosure';
  const heading = `<summary class="ds-disclosure__summary scene-disclosure-summary"${summaryAttrs ? ' '+summaryAttrs : ''}>${summaryHTML ?? escapeHTML(summary)}</summary>`;
  return `<details class="${escapeHTML(classes)}" data-disclosure-skin="inline"${attrs ? ' '+attrs : ''}${open ? ' open' : ''}>${heading}${bodyHTML}</details>`;
}

// The static renderer follows components/scene-tabs.tsx. Actions are dispatched
// by the game's delegate so both the exploration and lookup maps share one UI.
export function renderTabs({id, label, items, value, action, className = '', tabClass = '', tier = '', layout = ''}) {
  const dsTier = tier ? ` ds-tabs ds-tabs--${escapeHTML(tier)}` : '';
  const dsLayout = tier ? ` data-layout="${escapeHTML(layout || (tier === 'segmented' ? 'fixed' : items.length >= 5 ? 'scrollable' : 'fixed'))}"` : '';
  const mergedTabClass = tier ? `ds-tab${tabClass ? ' ' + tabClass : ''}` : tabClass;
  const tabs = items.map(([key, text, glyph]) => {
    const prefix = escapeHTML(id);
    const name = escapeHTML(key);
    const active = key === value;
    return renderButton({label:text,action,glyph,className:mergedTabClass,
      attrs:`role="tab" id="${prefix}-tab-${name}" aria-controls="${prefix}-panel-${name}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-id="${name}"`});
  }).join('');
  return `<div class="scene-tabs${dsTier}${className ? ' ' + escapeHTML(className) : ''}" role="tablist" aria-label="${escapeHTML(label)}"${dsLayout}>${tabs}</div>`;
}

export function setActiveTab(list,key,{focus=false}={}) {
  if (!list) return;
  for (const tab of list.querySelectorAll(':scope > [role="tab"]')) {
    const selected = tab.dataset.id === key;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
}

// Register this handler once on the game shell or document, including dialogs.
export function tabsKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tab = event.target.closest?.('[role="tab"]');
  const list = tab?.parentElement;
  if (!list?.matches(':is(.scene-tabs, .ds-tabs, [data-ds-tabs])[role="tablist"]')) return;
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
  // A delegated change can replace the entire tablist synchronously.
  if (!destination.isConnected) document.getElementById(destination.id)?.focus({preventScroll: true});
}

export {
  dsAlert,
  dsBadge,
  dsBindSteppers,
  dsButton,
  dsButtonGroup,
  dsCard,
  dsCheckbox,
  dsChip,
  dsChipGroup,
  dsCurrency,
  dsDisclosure,
  dsDropdown,
  dsDropdownKeydown,
  dsEmpty,
  dsEntity,
  dsField,
  dsIcon,
  dsKbd,
  dsKv,
  dsListRow,
  dsMenu,
  dsMetric,
  dsModal,
  DS_PAGINATION_MAX_NUMBERS,
  dsPagination,
  dsPaginationSlots,
  dsProgress,
  dsQtyAction,
  dsRadio,
  dsRadioGroup,
  dsRange,
  dsSectionHead,
  dsSelect,
  dsSetActiveTab,
  dsSigil,
  dsSkeleton,
  dsStepper,
  dsSwitch,
  dsSyncStepper,
  dsTable,
  dsTabs,
  dsTabsKeydown,
  dsThumb,
  dsToast,
  dsToggleDropdown,
} from './ds/primitives.js';
export {
  enhanceCustomSelect,
  enhanceAllCustomSelects,
  initCustomSelects,
} from './ds/custom-select.js';
