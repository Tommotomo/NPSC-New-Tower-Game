import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GEAR_FRAME_NAMES, enhancePips, gearFrame, gearFrameAttr} from '../dist/ui/gear-frame.js';
import {MAX_ENHANCE_LEVEL} from '../dist/game/equipment-enhance.js';
import {MANA_STONE_TIERS} from '../dist/game/mana-stones.js';

const read = name => readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8');

test('gear frame: every tier name in the game maps to none, iron, brass or gold', () => {
  assert.deepEqual(GEAR_FRAME_NAMES, ['', '무광 철', '황동', '금박']);
  assert.deepEqual(['', '기본', '일반', '하급'].map(gearFrame), [0, 0, 0, 0]);
  assert.deepEqual(['정제', '고급', '중급', '장인', '연구'].map(gearFrame), [1, 1, 1, 1, 1]);
  assert.deepEqual(['희귀', '상급', '명품', '보스 연구'].map(gearFrame), [2, 2, 2, 2]);
  assert.deepEqual(['영웅', '전설', '최상급', '특주', '아티팩트'].map(gearFrame), [3, 3, 3, 3, 3]);
  assert.equal(gearFrame(' 명품 '), 2);
  assert.equal(gearFrame('처음 보는 등급'), 0);
  assert.equal(gearFrame(null), 0);
  // 마력석 네 단계는 차례로 없음 · 철 · 황동 · 금박.
  assert.deepEqual(MANA_STONE_TIERS.map(tier => gearFrame(tier.gearTier)), [0, 1, 2, 3]);
  // 게임 데이터에 적힌 등급 이름은 모두 표에 있어야 한다(새 등급이 생기면 여기서 걸린다).
  const known = new Set(['기본', '일반', '하급', '정제', '고급', '중급', '장인', '연구', '희귀', '상급', '명품', '보스 연구', '영웅', '전설', '최상급', '특주', '아티팩트']);
  for (const file of ['game/specialty-catalog.js', 'game/lab-data.js', 'game/mana-stones.js', 'game/weapon-stock-catalog.js']) {
    for (const [, name] of read(file).matchAll(/gearTier:\s*'([^']+)'/g)) assert.ok(known.has(name), file + ': ' + name);
  }
  for (const [, name] of read('game/weapon-stock-catalog.js').matchAll(/label:'([^']+)',primary/g)) assert.ok(known.has(name), '무기 재고 등급 ' + name);

  assert.equal(gearFrameAttr('기본'), '');
  assert.equal(gearFrameAttr('특주'), ' data-gear-frame="3"');
});

test('gear frame: enhancement pips, tile markup and styles', () => {
  assert.equal(enhancePips(0), '');
  assert.equal(enhancePips(undefined), '');
  assert.equal(enhancePips(3), '<span class="kit-enh-pips" data-pips="3" aria-hidden="true"><i></i><i></i><i></i></span>');
  assert.equal((enhancePips(99).match(/<i><\/i>/g) || []).length, MAX_ENHANCE_LEVEL);

  assert.match(read('ui/inventory.js'), /class="kit-inventory-row"\$\{gearFrameAttr\(item\.gearTier\)\} data-act="kit-item"/);
  assert.match(read('ui/inventory.js'), /<\/span>\$\{enhancePips\(item\.enhancement\?\.level\)\}/);
  assert.match(read('ui/field-kit.js'), /class="ds-tile kit-shop-tile"\$\{gearFrameAttr\(item\.gearTier\)\} data-act="kit-shop-item"/);
  assert.match(read('ui/field-kit.js'), /<\/span>\$\{enhancePips\(item\.enhancement\?\.level\)\}\$\{badgeHTML\}<\/span>/);

  const css = read('ui/field-kit.css');
  const block = css.slice(css.indexOf('장비 등급 재질 테두리'));
  assert.ok(block.length > 200);
  assert.match(block, /\[data-gear-frame="1"\] \{ --gear-frame: color-mix\(in srgb, var\(--ds-rarity-common\)/);
  assert.match(block, /\[data-gear-frame="3"\] \{ --gear-frame: var\(--ds-rarity-legendary\); \}/);
  assert.match(block, /\[data-gear-frame\]::before \{/, '꺾쇠는 ::before(::after는 슬롯 광택이 쓴다)');
  assert.ok(!/\[data-gear-frame\][^{]*::after/.test(block));
  assert.equal((block.match(/\/ 10px 2px no-repeat/g) || []).length, 4, '네 모서리 가로 획');
  assert.equal((block.match(/\/ 2px 10px no-repeat/g) || []).length, 4, '네 모서리 세로 획');
  assert.ok(!/border-radius|!important|#[0-9a-fA-F]{3,8}\b/.test(block), '직각 · 토큰 색만 · !important 없음');
  assert.match(block, /\.kit-inventory-items:not\(\[data-layout="grid"\]\) \.kit-enh-pips \{ display: none; \}/);
});
