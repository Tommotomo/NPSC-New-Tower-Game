// 리뉴얼(d3) 단일 화면 테마와 포인트 컬러 설정.
export const VISUAL_THEME_KEY = 'npsc:tower:visual-theme:renewal-v1';
export const VISUAL_THEME_EVENT = 'npsc:visual-theme-change';
export const VISUAL_THEMES = [
  {id: 'd3', label: '리뉴얼'},
];
export const DEFAULT_VISUAL_THEME = 'd3';

export const ACCENT_THEME_KEY = 'npsc:tower:accent-theme:v1';
export const ACCENT_THEME_EVENT = 'npsc:accent-theme-change';
// bgSwatch: 리뉴얼 테마에서 포인트색과 함께 바뀌는 어두운 바탕(--d3-g0).
export const ACCENT_THEMES = [
  {id: 'ember', bgSwatch: '#1B1512', label: '노을 주황', swatch: '#FF6E20', inkSwatch: '#96400A'},
  {id: 'sky', bgSwatch: '#141619', label: '구름 하늘', swatch: '#74D4FF', inkSwatch: '#1874A8'},
  {id: 'jade', bgSwatch: '#141917', label: '숲이끼 비취', swatch: '#3CC49A', inkSwatch: '#14664D'},
  {id: 'crimson', bgSwatch: '#191415', label: '연지 다홍', swatch: '#E85468', inkSwatch: '#942336'},
  {id: 'violet', bgSwatch: '#161419', label: '별빛 제비꽃', swatch: '#A67BF5', inkSwatch: '#59329C'},
  {id: 'gold', bgSwatch: '#191714', label: '꿀빛 노랑', swatch: '#F7B832', inkSwatch: '#9A6204'},
  // 직접 고르기: 견본 색은 저장된 색으로 그때그때 채운다(ui/accent-custom.js).
  {id: 'custom', bgSwatch: '#151819', label: '직접 고르기', swatch: '#4FB3A8', inkSwatch: '#1E6E66', custom: true},
];
export const DEFAULT_ACCENT_THEME = 'ember';
const accentById = new Map(ACCENT_THEMES.map(item => [item.id, item]));

export function normalizeVisualTheme() {
  return DEFAULT_VISUAL_THEME;
}

export function normalizeAccentTheme(value) {
  return accentById.has(value) ? value : DEFAULT_ACCENT_THEME;
}

export function accentThemeInfo(id) {
  return accentById.get(normalizeAccentTheme(id));
}

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function createVisualThemePrefs({root = globalThis.document?.documentElement} = {}) {
  if (root) root.dataset.visualTheme = DEFAULT_VISUAL_THEME;
  return {
    get() { return DEFAULT_VISUAL_THEME; },
    set() {
      if (root) root.dataset.visualTheme = DEFAULT_VISUAL_THEME;
      return DEFAULT_VISUAL_THEME;
    },
  };
}

export const visualThemePrefs = createVisualThemePrefs();

export function createAccentThemePrefs({storage = defaultStorage(), root = globalThis.document?.documentElement, eventTarget = globalThis.document} = {}) {
  const isolated = Boolean(root?.hasAttribute?.('data-design-guide'));
  let accent = normalizeAccentTheme(root?.dataset?.accentTheme);
  try { if (storage) accent = normalizeAccentTheme(storage.getItem(ACCENT_THEME_KEY)); } catch {}
  if (root) root.dataset.accentTheme = accent;

  function get() {
    return root ? normalizeAccentTheme(root.dataset.accentTheme) : accent;
  }

  function set(next) {
    accent = normalizeAccentTheme(next);
    if (root) root.dataset.accentTheme = accent;
    if (storage && !isolated) {
      try { storage.setItem(ACCENT_THEME_KEY, accent); } catch { /* Keep the current tab usable. */ }
    }
    eventTarget?.dispatchEvent?.(new Event(ACCENT_THEME_EVENT));
    return accent;
  }

  return {get, set};
}

export const accentThemePrefs = createAccentThemePrefs();
