import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const uiDir = new URL('../dist/ui/', import.meta.url);
const css = readFileSync(new URL('skeleton.css', uiDir), 'utf8');
const block = css.slice(css.indexOf('빈 상태 판화 비네트'));
const ARTS = ['shelf', 'crate', 'magnifier', 'board', 'ledger', 'frame', 'plate', 'flask', 'bell', 'basket', 'hanger', 'calendar', 'mailbox', 'pot'];

test('empty-state vignettes: fourteen line engravings drawn as masks that follow the text colour, one accent patch each', () => {
  assert.ok(block.length > 2000);
  const defined = [...block.matchAll(/^\[data-empty-art="([a-z]+)"\] \{ --ea-x: [\d.]+; --ea-y: [\d.]+; --ea-w: [\d.]+; --ea-h: [\d.]+; --ea-art: url\("data:image\/svg\+xml,%3Csvg [^"]+%3C\/svg%3E"\); \}$/gm)].map(m => m[1]);
  assert.deepEqual(defined, ARTS);
  // 그림은 64×48 선 그림, 화면에는 0.75배(48×36).
  assert.equal((block.match(/viewBox='0 0 64 48'/g) || []).length, ARTS.length);
  assert.match(block, /\[data-empty-art\]::before \{[^}]*width: 48px;\s*height: 36px;/);
  assert.match(block, /-webkit-mask: var\(--ea-art\) center \/ 100% 100% no-repeat;\s*mask: var\(--ea-art\) center \/ 100% 100% no-repeat;/);
  assert.match(block, /linear-gradient\(var\(--ds-accent-default\), var\(--ds-accent-default\)\)/, '포인트 칸은 포인트색을 따른다');
  assert.match(block, /color-mix\(in srgb, currentColor 82%, transparent\)/, '나머지는 글자색을 따른다');
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(block), '원시 색 없음');
  assert.ok(!block.includes('!important'));
  // 포인트 칸은 그림 안에 있어야 한다.
  for (const [, x, y, w, h] of block.matchAll(/--ea-x: ([\d.]+); --ea-y: ([\d.]+); --ea-w: ([\d.]+); --ea-h: ([\d.]+);/g)) {
    assert.ok(Number(x) >= 0 && Number(x) + Number(w) <= 64 && Number(y) >= 0 && Number(y) + Number(h) <= 48, [x, y, w, h].join(' '));
  }
});

test('empty-state vignettes: every screen names a drawn vignette, and inline or icon-bearing empties stay bare', () => {
  const used = new Map();
  for (const file of readdirSync(uiDir).filter(name => name.endsWith('.js') && name !== 'design-guide.js')) {
    const src = readFileSync(new URL(file, uiDir), 'utf8');
    for (const tag of src.match(/class="[^"]*\bds-empty\b[^"]*"[^>]*>/g) || []) {
      const names = [...tag.matchAll(/data-empty-art="([^"]*)"/g)].map(m => m[1]);
      if (/ds-empty--inline|ds-empty__/.test(tag)) { assert.equal(names.length, 0, file + ': 줄 안 빈 상태에는 그림을 두지 않는다'); continue; }
      for (const name of names) {
        // 조건에 따라 고르는 자리는 두 이름을 모두 센다.
        for (const one of name.match(/[a-z]+/g) || []) if (ARTS.includes(one)) used.set(one, (used.get(one) || 0) + 1);
        if (!name.includes('$') && !name.includes("'")) assert.ok(ARTS.includes(name), file + ': 없는 그림 ' + name);
      }
    }
  }
  assert.deepEqual([...used.keys()].sort(), [...ARTS].sort(), '그린 그림은 모두 어딘가에서 쓰인다');
  assert.ok([...used.values()].reduce((a, b) => a + b, 0) >= 46);
  // 이미 아이콘을 가진 빈 상태(산책 나침반 · 목장 발바닥)는 그대로 둔다.
  assert.match(readFileSync(new URL('stroll.js', uiDir), 'utf8'), /class="ds-empty ds-empty--compact stroll-empty">' \+ icon\('compass'\)/);
  assert.match(readFileSync(new URL('ranch.js', uiDir), 'utf8'), /<div class="ds-empty">\s*\$\{dsIcon\('paw'/);
  assert.match(readFileSync(new URL('inventory.js', uiDir), 'utf8'), /data-empty-art="\$\{rows\.length \? 'magnifier' : 'shelf'\}"/);
});
