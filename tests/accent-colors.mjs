import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

// 포인트 컬러(주황·하늘·비취·진홍·보라·금빛·직접 고른 색)를 따라야 하는 곳에 주황을 박아 두지 않는다.
const fixed = /(?<![\w-]\s?,\s?)(?<!--d3-[a-z-]+, ?)(rgba\((255,110,32|194,80,15|150,64,10|233,185,138),|#FF6E20\b|#C2500F\b|#96400A\b|#8A3506\b|#D4560C\b|#E9B98A\b)/i;

test('편지함과 장면 우편 알림은 고른 포인트 컬러를 따른다', () => {
  const css = readFileSync(new URL('../dist/ui/climber-book.css', import.meta.url), 'utf8');
  const lines = css.split('\n').filter(line => /cb-mail|cb-env|cb-postmark|cb-wax|cb-letter|cb-recip|cb-extra|cb-post-mode|cb-appt|scene-mail-banner/.test(line) || /^\s*(border|background|color)/.test(line));
  const offenders = lines.filter(line => fixed.test(line.replace(/var\(--[a-z0-9-]+, ?[^()]*\)/gi, '')));
  assert.deepEqual(offenders, []);
});

test('거처 초상 빛과 소품·일상 칸은 테마 색을 쓰고 버튼 배경의 프레임을 보간하지 않는다', () => {
  const css = readFileSync(new URL('../dist/ui/residence-diary.css', import.meta.url), 'utf8');
  const controls = css.split('\n').filter(line => /^\s*\.(?:portrait-stage|keepsakes|choice|story|talk-row)\b/u.test(line));
  const direct = /(?:background|border(?:-color)?|color):[^;}]*?(?:#[a-f0-9]{3,8}\b|rgba?\(\s*\d+)/iu;
  assert.deepEqual(controls.filter(line => direct.test(line.replace(/box-shadow:[^;}]+/gu,''))), []);
  assert.doesNotMatch(css, /transition:[^;}]*\bbackground(?:-position)?\s/iu);
});

test('장면 종이 위 메뉴의 열림 색은 포인트 컬러의 종이용 색이다', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.ok(!/#D4560C/i.test(css));
});

test('d3-theme·등반가 수첩·음악 플레이어·뒤뜰·보급·전투바·지도·레이더에 주황 포인트색을 고정해 두지 않는다', () => {
  const stripVarFallbacks = line => line.replace(/var\(--[a-z0-9-]+\s*,\s*(?:[^()]|\([^()]*\))+\)/gi, '');
  const d3Fixed = /(rgba\(\s*(255,\s*110,\s*32|255,\s*138,\s*69|194,\s*80,\s*15|150,\s*64,\s*10|233,\s*185,\s*138)\s*,|#FF6E20\b|#FF8A45\b|#C2500F\b|#96400A\b|#963B0A\b|#D95D17\b|#E0570F\b|#E68042\b|#E9B98A\b|#FFB37E\b)/i;

  const d3Css = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  const d3Offenders = d3Css.split('\n').slice(175).filter(line => !/^\s*--d3-/.test(line) && d3Fixed.test(stripVarFallbacks(line)));
  assert.deepEqual(d3Offenders, []);

  for (const rel of ['../dist/ui/climber-book.css', '../dist/ui/music-player.css', '../dist/ui/yard.css']) {
    const css = readFileSync(new URL(rel, import.meta.url), 'utf8');
    const offenders = css.split('\n').filter(line => d3Fixed.test(stripVarFallbacks(line)));
    assert.deepEqual(offenders, [], `${rel}에 고정 주황이 남아 있음`);
  }

  const kitCss = readFileSync(new URL('../dist/ui/field-kit.css', import.meta.url), 'utf8');
  assert.match(kitCss, /html\[data-skin="field"\]\[data-visual-theme="d3"\] \.field-kit[\s\S]*--kit-act-bg:\s*var\(--d3-em\)/);

  const encCss = readFileSync(new URL('../dist/ui/encounter-bar.css', import.meta.url), 'utf8');
  assert.ok(!/rgba\(237,\s*81,\s*53|#b62f18|#ff7d63/i.test(stripVarFallbacks(encCss)));

  const nbJs = readFileSync(new URL('../dist/ui/status-notebook.js', import.meta.url), 'utf8');
  assert.match(nbJs, /data-radar-poly="stat-radar"[^>]*fill="var\(--point-soft/);

  const mapJs = readFileSync(new URL('../dist/ui/map.js', import.meta.url), 'utf8');
  assert.ok(!/fill="rgba\(237,81,53/.test(mapJs));

  const refineCss = readFileSync(new URL('../dist/ui/scene-refinement.css', import.meta.url), 'utf8');
  assert.ok(!/#e9573a|#f36546/i.test(stripVarFallbacks(refineCss)));
});
