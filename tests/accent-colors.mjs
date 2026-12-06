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

test('장면 종이 위 메뉴의 열림 색은 포인트 컬러의 종이용 색이다', () => {
  const css = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.ok(!/#D4560C/i.test(css));
});
