import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {
  ACCENT_THEMES,
  ACCENT_THEME_EVENT,
  ACCENT_THEME_KEY,
  accentThemeInfo,
  createAccentThemePrefs,
  createVisualThemePrefs,
  normalizeAccentTheme,
  normalizeVisualTheme,
  VISUAL_THEME_EVENT,
  VISUAL_THEME_KEY,
} from '../dist/ui/visual-theme.js';
import {createDisplayPrefs, LAYOUT_WIDTH_KEY, SCENE_FONT_SIZE_KEY} from '../dist/ui/display-prefs.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function memoryStorage(entries = []) {
  const values = new Map(entries);
  return {values, getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,String(value))};
}
const rootElement = () => ({dataset: {}, style: {setProperty(){}}, hasAttribute: () => false});

test('visual theme is locked to renewal (d3) while keeping reading settings independent', () => {
  const storage = memoryStorage([[LAYOUT_WIDTH_KEY,'normal'],[SCENE_FONT_SIZE_KEY,'17']]);
  const root = rootElement();
  const reading = createDisplayPrefs({storage,root});
  const theme = createVisualThemePrefs({storage,root});
  assert.equal(theme.get(),'d3');
  assert.equal(root.dataset.visualTheme,'d3');
  assert.equal(theme.set('rpg'),'d3');
  assert.equal(theme.set('original'),'d3');
  assert.equal(root.dataset.visualTheme,'d3');
  assert.deepEqual(reading.get(),{layoutWidth:'normal',sceneFontSize:17});
});

test('all legacy or invalid visual theme values normalize cleanly to d3', () => {
  for (const value of [null,undefined,'','night','rpg','original','RPG',{},1,'d3']) {
    assert.equal(normalizeVisualTheme(value),'d3');
  }
  const root = rootElement();
  const temporary = createVisualThemePrefs({root});
  assert.equal(temporary.get(),'d3');
  assert.equal(temporary.set('rpg'),'d3');
  assert.equal(root.dataset.visualTheme,'d3');
});

test('settings omit legacy theme switcher and preserve accent and reading controls', () => {
  const html = gameSettingsView({state:null,displaySettings:{layoutWidth:'normal',sceneFontSize:17}});
  assert.doesNotMatch(html,/data-act="set-visual-theme"/);
  assert.match(html,/data-id="normal" aria-pressed="true"/);
  assert.match(html,/<option value="17" selected>/);
});

test('before-paint theme-init always locks d3 night mode and syncs accent metadata', async () => {
  const code = await readFile(new URL('../dist/ui/theme-init.js',import.meta.url),'utf8');
  const storage = memoryStorage([[VISUAL_THEME_KEY,'rpg'],[ACCENT_THEME_KEY,'sky']]);
  const root = rootElement(), meta = {}, handlers = new Map(), windowHandlers = new Map();
  const document = {
    documentElement:root,querySelector:()=>meta,
    addEventListener(type,fn){handlers.set(type,fn);},
    dispatchEvent(event){handlers.get(event.type)?.(event);},
  };
  const window = {addEventListener(type,fn){windowHandlers.set(type,fn);}};
  runInNewContext(code,{document,window,localStorage:storage,Event});
  assert.equal(root.dataset.visualTheme,'d3');
  assert.equal(root.dataset.theme,'night');
  assert.equal(root.dataset.accentTheme,'sky');
  assert.equal(meta.content,'#141619');
  windowHandlers.get('storage')({key:ACCENT_THEME_KEY,newValue:'gold'});
  assert.equal(root.dataset.accentTheme,'gold');
  assert.equal(meta.content,'#191714');
});

test('accent theme supports all 6 palettes, persists independently, and syncs before paint', async () => {
  assert.deepEqual(ACCENT_THEMES.map(item => item.id), ['ember','sky','jade','crimson','violet','gold','custom']);
  assert.equal(accentThemeInfo('sky').swatch, '#74D4FF');
  assert.equal(accentThemeInfo('gold').swatch, '#F7B832');
  for (const invalid of [null,undefined,'','orange',{},42]) assert.equal(normalizeAccentTheme(invalid), 'ember');
  for (const valid of ['ember','sky','jade','crimson','violet','gold']) assert.equal(normalizeAccentTheme(valid), valid);

  const storage = memoryStorage([[VISUAL_THEME_KEY,'d3']]);
  const root = rootElement();
  const events = new EventTarget();
  let changes = 0;
  events.addEventListener(ACCENT_THEME_EVENT, () => changes++);
  const accent = createAccentThemePrefs({storage,root,eventTarget:events});
  assert.equal(accent.get(),'ember');
  assert.equal(root.dataset.accentTheme,'ember');
  assert.equal(accent.set('sky'),'sky');
  assert.equal(root.dataset.accentTheme,'sky');
  assert.equal(storage.getItem(ACCENT_THEME_KEY),'sky');
  assert.equal(accent.set('gold'),'gold');
  assert.equal(changes,2);

  // Isolated design guide does not overwrite stored accent
  const guideRoot = rootElement(); guideRoot.hasAttribute = attr => attr === 'data-design-guide';
  const isolated = createAccentThemePrefs({storage,root:guideRoot,eventTarget:null});
  assert.equal(isolated.set('violet'),'violet');
  assert.equal(storage.getItem(ACCENT_THEME_KEY),'gold');

  // Settings render all 6 accent controls with the chosen one active
  const html = gameSettingsView({state:null,visualTheme:'d3',accentTheme:'sky'});
  for (const item of ACCENT_THEMES) {
    assert.match(html, new RegExp(`data-act="set-accent-theme" data-id="${item.id}" aria-pressed="${item.id === 'sky'}"`));
  }

  // theme-init restores accent before paint and syncs cross-tab storage updates
  const code = await readFile(new URL('../dist/ui/theme-init.js',import.meta.url),'utf8');
  const initRoot = rootElement(), meta = {}, handlers = new Map(), windowHandlers = new Map();
  let accentEvents = 0;
  const document = {
    documentElement:initRoot,querySelector:()=>meta,
    addEventListener(type,fn){handlers.set(type,fn);},
    dispatchEvent(event){if (event.type===ACCENT_THEME_EVENT) accentEvents++; handlers.get(event.type)?.(event);},
  };
  const window = {matchMedia:()=>({matches:true,addEventListener(){}}),addEventListener(type,fn){windowHandlers.set(type,fn);}};
  runInNewContext(code,{document,window,localStorage:storage,location:{search:''},URLSearchParams,Event});
  assert.equal(initRoot.dataset.accentTheme,'gold');
  windowHandlers.get('storage')({key:ACCENT_THEME_KEY,newValue:'jade'});
  assert.equal(initRoot.dataset.accentTheme,'jade');
  assert.equal(accentEvents,1);

  // D-3 stylesheet defines all 5 non-default accent overrides with confirmed sky & honey gold values
  const d3Css = await readFile(new URL('../dist/ui/d3-theme.css',import.meta.url),'utf8');
  for (const id of ['sky','jade','crimson','violet','gold']) {
    assert.match(d3Css, new RegExp(`\\[data-accent-theme="${id}"\\]`));
  }
  assert.match(d3Css, /\[data-accent-theme="sky"\][\s\S]*--d3-em:#74D4FF/i);
  assert.match(d3Css, /\[data-accent-theme="gold"\][\s\S]*--d3-em:#F7B832/i);
});

test('renewal accent themes also swap the dark backing set to the same hue', async () => {
  const {readFileSync} = await import('node:fs');
  const css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  for (const id of ['sky', 'jade', 'crimson', 'violet', 'gold']) {
    const block = css.match(new RegExp(`\\[data-accent-theme="${id}"\\] \\{([^}]*)\\}`))?.[1] || '';
    for (const name of ['g0', 'g1', 'g2', 'ls', 'ln', 't1', 't2', 't3', 'gp', 'deep', 'g0-rgb', 'deep-rgb', 't1-rgb', 'back-rgb']) {
      assert.match(block, new RegExp(`--d3-${name}:`), `${id} 테마에 --d3-${name}이 없다`);
    }
  }
  // 어두운 면은 값 대신 변수를 따라야 테마와 함께 바뀐다.
  const body = css.slice(css.indexOf('.dossier-mono { letter-spacing'));
  assert.ok(!/rgba\((27,21,18|18,14,11|14,10,8),/.test(body));
  assert.ok(!/background[a-z-]*:[^;{}]*#(1B1512|1E1814)\b/i.test(body));
});

test('renewal top-left mark is a vector that follows the accent theme', async () => {
  const {BRAND_MARK_SVG} = await import('../dist/ui/brand-mark.js');
  assert.match(BRAND_MARK_SVG, /class="d3-mark d3-only"/);
  assert.match(BRAND_MARK_SVG, /class="d3-mark-point"/);
  assert.match(BRAND_MARK_SVG, /class="d3-mark-base"/);
  const css = await readFile(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.d3-mark-point \{ fill:var\(--d3-em\); \}/);
  assert.match(css, /\.d3-mark-base \{ fill:var\(--d3-t1\); \}/);
  const home = await readFile(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.ok(!home.includes('mark.png'));
});

test('renewal dialogue keeps dark ink text and follows the accent for name, rule and backing', async () => {
  const css = await readFile(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(css, /\.stage-prose blockquote :is\(p,div,em,strong,b,i\) \{ color:var\(--d3-pp-ink\) !important; \}/);
  assert.match(css, /border-left:2px solid rgba\(var\(--d3-em-pp-rgb\),\.6\) !important;/);
  assert.match(css, /blockquote>span:first-child \{ color:var\(--d3-em-pp\) !important;/);
});

test('custom accent: a picked color builds a full theme set and is restored before paint', async () => {
  const {customAccentCSS, customAccentPalette, normalizeHex, ACCENT_CUSTOM_KEY} = await import('../dist/ui/accent-custom.js');
  assert.equal(normalizeHex('#abc'), '#AABBCC');
  assert.equal(normalizeHex('nope'), null);
  const pal = customAccentPalette('#74D4FF');
  assert.match(pal.em, /^#[0-9A-F]{6}$/);
  assert.match(pal.dark.g0, /^#[0-9A-F]{6}$/);
  const css = customAccentCSS('#74D4FF');
  for (const name of ['em','em-pp','on-em','g0','g1','g2','ls','ln','t1','t2','t3','gp','deep','g0-rgb','back-rgb']) assert.match(css, new RegExp(`--d3-${name}:`));
  // v2.4: 단일 D-3 테마 — 폐기된 original·rpg·낮 테마 규칙은 만들지 않는다.
  assert.match(css, /^html\[data-skin="field"\]\[data-visual-theme="d3"\]\[data-accent-theme="custom"\]\{--d3-em:/);
  assert.doesNotMatch(css, /data-visual-theme="(?:original|rpg)"|data-theme="day"/);
  assert.ok(!/[<>@]/.test(css));
  // 설정에 컬러피커가 있다
  const html = gameSettingsView({state:null,visualTheme:'d3',accentTheme:'custom'});
  assert.match(html, /<input type="color" data-accent-custom value="#[0-9a-f]{6}"/);
  assert.match(html, /data-act="set-accent-theme" data-id="custom" aria-pressed="true"/);
  // theme-init가 저장된 규칙을 첫 화면 전에 붙인다
  const storage = memoryStorage([[ACCENT_THEME_KEY,'custom'],[ACCENT_CUSTOM_KEY, JSON.stringify({hex:'#74D4FF', css, canvas:pal.dark.g0})]]);
  const code = await readFile(new URL('../dist/ui/theme-init.js',import.meta.url),'utf8');
  const root = rootElement(), meta = {}, appended = [];
  const document = {
    documentElement:root, querySelector:()=>meta, head:{append:node => appended.push(node)},
    createElement:() => ({}), addEventListener(){}, dispatchEvent(){},
  };
  const window = {matchMedia:()=>({matches:true,addEventListener(){}}),addEventListener(){}};
  runInNewContext(code,{document,window,localStorage:storage,location:{search:''},URLSearchParams,Event});
  assert.equal(root.dataset.accentTheme,'custom');
  assert.equal(appended[0]?.id, 'accent-custom-style');
  assert.equal(appended[0]?.textContent, css);
  assert.equal(meta.content, pal.dark.g0);
});
