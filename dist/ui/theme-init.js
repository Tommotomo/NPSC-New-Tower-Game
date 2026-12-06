// Apply the saved mode before the first paint. Save it separately from game slots.
(() => {
  const key = 'npsc.tower.display-theme';
  const visualKey = 'npsc:tower:visual-theme:renewal-v1';
  const visualOf = value => value === 'rpg' || value === 'original' ? value : 'd3';
  const accentKey = 'npsc:tower:accent-theme:v1';
  const accents = new Set(['ember', 'sky', 'jade', 'crimson', 'violet', 'gold', 'custom']);
  const customKey = 'npsc:tower:accent-custom:v1';
  let customCanvas = '#151819';
  const accentOf = value => accents.has(value) ? value : 'ember';
  const widthKey = 'npsc:tower:layout-width:v1';
  const fontKey = 'npsc:tower:scene-font-size:v1';
  const widthMap = {full: 'none', wide: '1600px', normal: '1400px', narrow: '1200px'};
  const fontSizes = new Set([12, 13, 14, 15, 16, 17, 18, 20]);
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const preview = new URLSearchParams(location.search).get('preview');
  const playPreview = preview === 'design' || preview === 'fonts';
  const isolated = playPreview || root.hasAttribute('data-design-guide');
  if (playPreview) root.dataset.preview = preview;
  let preference = null;
  const valid = value => value === 'day' || value === 'night';
  root.dataset.visualTheme = 'd3';
  root.dataset.accentTheme = 'ember';
  try {
    const stored = localStorage.getItem(key);
    if (valid(stored)) preference = stored;
    root.dataset.visualTheme = visualOf(localStorage.getItem(visualKey));
    root.dataset.accentTheme = accentOf(localStorage.getItem(accentKey));
    // 직접 고른 포인트 컬러: 저장해 둔 규칙을 첫 화면 전에 붙인다(ui/accent-custom.js가 만든 것).
    const custom = JSON.parse(localStorage.getItem(customKey) || 'null');
    if (custom && typeof custom.css === 'string' && custom.css.startsWith('html[') && !/[<>@]/.test(custom.css)) {
      const node = document.createElement('style');
      node.id = 'accent-custom-style';
      node.textContent = custom.css;
      document.head.append(node);
      if (/^#[0-9a-f]{6}$/i.test(custom.canvas || '')) customCanvas = custom.canvas;
    }
    const storedWidth = localStorage.getItem(widthKey);
    const layoutId = Object.hasOwn(widthMap, storedWidth) ? storedWidth : 'full';
    root.dataset.layoutWidth = layoutId;
    root.style.setProperty('--layout-max-width', widthMap[layoutId]);
    const storedFont = Number(localStorage.getItem(fontKey));
    const fontSize = fontSizes.has(storedFont) ? storedFont : 15;
    root.style.setProperty('--scene-font-size', fontSize + 'px');
  } catch { /* The control still works when browser storage is unavailable. */ }

  // 리뉴얼 테마의 바탕색(--d3-g0)은 포인트 컬러를 따라 바뀐다.
  const d3Canvas = {ember:'#1b1512', sky:'#141619', jade:'#141917', crimson:'#191415', violet:'#161419', gold:'#191714'};
  function customCanvasNow() {
    try { const c = JSON.parse(localStorage.getItem(customKey) || 'null')?.canvas; if (/^#[0-9a-f]{6}$/i.test(c || '')) return c; } catch {}
    return customCanvas;
  }
  function update() {
    const mode = root.dataset.visualTheme === 'd3' ? 'night' : preference || (system.matches ? 'night' : 'day');
    root.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.visualTheme === 'd3' ? (root.dataset.accentTheme === 'custom' ? customCanvasNow() : d3Canvas[root.dataset.accentTheme] || '#1b1512') : root.dataset.visualTheme === 'rpg' ? '#645040' : mode === 'day' ? '#eef1f4' : '#0f1114';
  }

  update();
  system.addEventListener('change', update);
  document.addEventListener('npsc:visual-theme-change', update);
  document.addEventListener('npsc:accent-theme-change', update);
  window.addEventListener('storage', event => {
    if (isolated) return;
    if (event.key !== key && event.key !== visualKey && event.key !== accentKey && event.key !== widthKey && event.key !== fontKey && event.key !== null) return;
    if (event.key === key || event.key === null) preference = valid(event.newValue) ? event.newValue : null;
    if (event.key === visualKey || event.key === null) {
      root.dataset.visualTheme = visualOf(event.newValue);
      document.dispatchEvent?.(new Event('npsc:visual-theme-change'));
    }
    if (event.key === accentKey || event.key === null) {
      root.dataset.accentTheme = accentOf(event.newValue);
      document.dispatchEvent?.(new Event('npsc:accent-theme-change'));
    }
    if (event.key === widthKey || event.key === null) {
      const nextWidth = Object.hasOwn(widthMap, event.newValue) ? event.newValue : 'full';
      root.dataset.layoutWidth = nextWidth;
      root.style.setProperty('--layout-max-width', widthMap[nextWidth]);
    }
    if (event.key === fontKey || event.key === null) {
      const nextFont = fontSizes.has(Number(event.newValue)) ? Number(event.newValue) : 15;
      root.style.setProperty('--scene-font-size', nextFont + 'px');
    }
    update();
  });
  document.addEventListener('click', event => {
    if (!event.target.closest?.('[data-act="theme-toggle"]')) return;
    if (root.dataset.visualTheme !== 'original') return;
    preference = root.dataset.theme === 'night' ? 'day' : 'night';
    update();
    if (isolated) return;
    try { localStorage.setItem(key, preference); } catch { /* Keep the tab's preference. */ }
  });
})();
