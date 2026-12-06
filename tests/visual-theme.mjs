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

test('visual theme persists independently from brightness, width, and reading size', () => {
  const storage = memoryStorage([['npsc.tower.display-theme','day'],[LAYOUT_WIDTH_KEY,'normal'],[SCENE_FONT_SIZE_KEY,'17']]);
  const root = rootElement();
  const events = new EventTarget();
  let changes = 0;
  events.addEventListener(VISUAL_THEME_EVENT, () => changes++);
  const reading = createDisplayPrefs({storage,root});
  const theme = createVisualThemePrefs({storage,root,eventTarget:events});
  assert.equal(theme.get(),'d3');
  assert.equal(theme.set('rpg'),'rpg');
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(storage.getItem(VISUAL_THEME_KEY),'rpg');
  assert.deepEqual(reading.get(),{layoutWidth:'normal',sceneFontSize:17});
  assert.equal(storage.getItem('npsc.tower.display-theme'),'day');
  const reloaded = createVisualThemePrefs({storage,root:rootElement(),eventTarget:null});
  assert.equal(reloaded.get(),'rpg');
  assert.equal(theme.set('original'),'original');
  assert.equal(changes,2);
  assert.equal(storage.getItem(VISUAL_THEME_KEY),'original');
});

test('invalid values and unavailable storage keep a usable renewal/original/RPG control', () => {
  for (const value of [null,undefined,'','night','RPG',{},1]) assert.equal(normalizeVisualTheme(value),'d3');
  for (const value of ['d3','original','rpg']) assert.equal(normalizeVisualTheme(value),value);
  const storage = memoryStorage([[VISUAL_THEME_KEY,'invalid']]);
  const theme = createVisualThemePrefs({storage,root:rootElement(),eventTarget:null});
  assert.equal(theme.get(),'d3');
  theme.set('rpg');
  assert.equal(theme.set('invalid'),'d3');
  const blocked = {getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
  const root = rootElement();
  const temporary = createVisualThemePrefs({storage:blocked,root,eventTarget:null});
  assert.equal(temporary.set('rpg'),'rpg');
  assert.equal(root.dataset.visualTheme,'rpg');
});

test('isolated design and font previews never overwrite the saved theme', () => {
  for (const preview of ['design','fonts']) {
    const storage = memoryStorage([[VISUAL_THEME_KEY,'original']]);
    const root = rootElement(); root.dataset.preview=preview;
    const theme = createVisualThemePrefs({storage,root,eventTarget:null});
    theme.set('rpg');
    assert.equal(theme.get(),'rpg');
    assert.equal(storage.getItem(VISUAL_THEME_KEY),'original');
  }
});

test('settings render the chosen visual theme without changing reading settings', () => {
  const html = gameSettingsView({state:null,visualTheme:'rpg',displaySettings:{layoutWidth:'normal',sceneFontSize:17}});
  assert.match(html,/data-act="set-visual-theme" data-id="original" aria-pressed="false">오리지널/);
  assert.match(html,/data-act="set-visual-theme" data-id="rpg" aria-pressed="true">RPG/);
  assert.match(html,/data-id="normal" aria-pressed="true"/);
  assert.match(html,/<option value="17" selected>/);
});

test('before-paint theme restoration and metadata keep original brightness independent', async () => {
  const code = await readFile(new URL('../dist/ui/theme-init.js',import.meta.url),'utf8');
  const storage = memoryStorage([[VISUAL_THEME_KEY,'rpg'],['npsc.tower.display-theme','day']]);
  const root = rootElement(), meta = {}, handlers = new Map(), windowHandlers = new Map();
  const document = {
    documentElement:root,querySelector:()=>meta,
    addEventListener(type,fn){handlers.set(type,fn);},
    dispatchEvent(event){handlers.get(event.type)?.(event);},
  };
  const window = {matchMedia:()=>({matches:true,addEventListener(){}}),addEventListener(type,fn){windowHandlers.set(type,fn);}};
  runInNewContext(code,{document,window,localStorage:storage,location:{search:''},URLSearchParams,Event});
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(root.dataset.theme,'day');
  assert.equal(meta.content,'#645040');
  handlers.get('click')({target:{closest:()=>true}});
  assert.equal(root.dataset.theme,'day','RPG does not alter saved original brightness');
  root.dataset.visualTheme='original';
  document.dispatchEvent(new Event(VISUAL_THEME_EVENT));
  assert.equal(meta.content,'#eef1f4');
  handlers.get('click')({target:{closest:()=>true}});
  assert.equal(root.dataset.theme,'night');
  assert.equal(storage.getItem('npsc.tower.display-theme'),'night');
  windowHandlers.get('storage')({key:VISUAL_THEME_KEY,newValue:'rpg'});
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(meta.content,'#645040');
  assert.equal(root.dataset.theme,'night');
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

  // Isolated previews do not overwrite stored accent
  const previewRoot = rootElement(); previewRoot.dataset.preview = 'design';
  const isolated = createAccentThemePrefs({storage,root:previewRoot,eventTarget:null});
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
  assert.match(css, /data-visual-theme="original"\]\[data-accent-theme="custom"\]\{--point:/);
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
