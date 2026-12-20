// 첫 페인트 전에 리뉴얼(d3) 테마 · 포인트 컬러 · 레이아웃 너비 · 본문 크기를 적용한다.
(() => {
  const accentKey = 'npsc:tower:accent-theme:v1';
  const accents = new Set(['ember', 'sky', 'jade', 'crimson', 'violet', 'gold', 'custom']);
  const customKey = 'npsc:tower:accent-custom:v1';
  let customCanvas = '#151819';
  const accentOf = value => accents.has(value) ? value : 'ember';
  const widthKey = 'npsc:tower:layout-width:v1';
  const fontKey = 'npsc:tower:scene-font-size:v1';
  const widthMap = {full: 'none', wide: '1600px', normal: '1400px', narrow: '1200px'};
  const fontSizes = new Set([12, 13, 14, 15, 16, 17, 18, 20]);
  const root = document.documentElement;
  const isolated = root.hasAttribute('data-design-guide');
  root.dataset.visualTheme = 'd3';
  root.dataset.theme = 'night';
  root.dataset.accentTheme = 'ember';
  try {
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

  // 새로고침 직후 마지막 장소 풍경과 탐색 지도를 <head> 단계에서 선행 preload 해 번쩍임을 줄인다.
  try {
    if (!isolated && document.head) {
      const lastArt = sessionStorage.getItem('npsc:tower:last-art:v1') || '';
      const preload = (href, high) => {
        const link = document.createElement('link');
        link.rel = 'preload';
        link.as = 'image';
        link.href = href;
        if (high) link.setAttribute('fetchpriority', 'high');
        document.head.append(link);
      };
      if (/^(?:\.\/|\/)?assets\/[a-zA-Z0-9._/-]+(?:\?v=[a-zA-Z0-9._-]+)?$/.test(lastArt)) preload(lastArt, true);
      preload('./assets/cutaway.webp', false);
    }
  } catch { /* Preload hint is strictly best-effort. */ }

  // 리뉴얼 테마의 바탕색(--d3-g0)은 포인트 컬러를 따라 바뀐다.
  const d3Canvas = {ember:'#1b1512', sky:'#141619', jade:'#141917', crimson:'#191415', violet:'#161419', gold:'#191714'};
  function customCanvasNow() {
    try { const c = JSON.parse(localStorage.getItem(customKey) || 'null')?.canvas; if (/^#[0-9a-f]{6}$/i.test(c || '')) return c; } catch {}
    return customCanvas;
  }
  function update() {
    root.dataset.visualTheme = 'd3';
    root.dataset.theme = 'night';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.accentTheme === 'custom' ? customCanvasNow() : d3Canvas[root.dataset.accentTheme] || '#1b1512';
  }

  update();
  document.addEventListener('npsc:accent-theme-change', update);
  window.addEventListener('storage', event => {
    if (isolated) return;
    if (event.key !== accentKey && event.key !== widthKey && event.key !== fontKey && event.key !== null) return;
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
})();
