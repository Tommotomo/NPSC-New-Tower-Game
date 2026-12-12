import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {STONE_FUSE_FEES, fuseManaStones, stoneFusePreview, stoneFuseView} from '../dist/game/mana-stone-fuse.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';

const DIM = stat => 'item.manastone.dim.' + stat, CLEAR = stat => 'item.manastone.clear.' + stat, LUMINOUS = stat => 'item.manastone.luminous.' + stat, RADIANT = stat => 'item.manastone.radiant.' + stat;
const op = (s, ids) => {
  const text = performFieldAction(s, {type:'stone-fuse', id:ids.join('|'), expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};
function atEntrance(items = {}, coins = 500) {
  const s = createGame({name:'합성 시험'});
  setLocation(s, 'tower0'); setLocation(s, 'forestEntrance');
  Object.assign(s.items, items);
  s.field.coins = coins;
  return s;
}

test('마력석 합성: 같은 등급 셋 → 윗등급 하나, 능력치는 많은 쪽, 수수료 30 · 120 · 240', () => {
  assert.deepEqual(STONE_FUSE_FEES, {dim:30, clear:120, luminous:240});
  const s = atEntrance({[DIM('strength')]:2, [DIM('vitality')]:1, [CLEAR('wisdom')]:3, [LUMINOUS('intellect')]:3}, 800);
  const text = op(s, [DIM('strength'), DIM('vitality'), DIM('strength')]);
  assert.match(text, /탁한 힘 · 탁한 체력 · 탁한 힘 세 점을 올렸다.*맑은 힘의 마력석 ×1 획득 · 수수료 동화 30닢/u);
  assert.equal(s.items[CLEAR('strength')], 1);
  assert.equal(s.items[DIM('strength')], undefined);
  assert.equal(s.items[DIM('vitality')], undefined);
  assert.equal(s.field.coins, 770);
  assert.deepEqual(s.log.at(-1).stoneFuse, {used:[DIM('strength'), DIM('vitality'), DIM('strength')], result:CLEAR('strength'), fee:30, mixed:false});
  op(s, [CLEAR('wisdom'), CLEAR('wisdom'), CLEAR('wisdom')]);
  assert.equal(s.items[LUMINOUS('wisdom')], 1);
  assert.equal(s.field.coins, 650);
  op(s, [LUMINOUS('intellect'), LUMINOUS('intellect'), LUMINOUS('intellect')]);
  assert.equal(s.items[RADIANT('intellect')], 1);
  assert.equal(s.field.coins, 410);
  assert.ok(restoreRecord(JSON.parse(JSON.stringify(s))));
});

test('마력석 합성: 셋이 모두 다르면 그중 하나가 되고, 미리 본 결과와 실제 결과가 같다', () => {
  const s = atEntrance({[DIM('strength')]:1, [DIM('agility')]:1, [DIM('fortune')]:1});
  const ids = [DIM('strength'), DIM('agility'), DIM('fortune')];
  const preview = stoneFusePreview(s, ids);
  assert.equal(preview.mixed, true);
  assert.ok([CLEAR('strength'), CLEAR('agility'), CLEAR('fortune')].includes(preview.result.id));
  assert.equal(stoneFusePreview(s, [...ids].reverse()).result.id, preview.result.id, '담는 순서는 결과를 바꾸지 않는다');
  op(s, ids);
  assert.equal(s.items[preview.result.id], 1);
  assert.equal(s.log.at(-1).stoneFuse.mixed, true);
});

test('마력석 합성: 등급이 섞이거나 가장 높은 등급이거나 장착한 돌이면 담기지 않는다', () => {
  const s = atEntrance({[DIM('strength')]:2, [CLEAR('strength')]:2, [RADIANT('intellect')]:3});
  assert.deepEqual(stoneFusePreview(s, [DIM('strength'), CLEAR('strength'), DIM('strength')]).tray.map(stone => stone.id), [DIM('strength'), DIM('strength')]);
  assert.deepEqual(stoneFusePreview(s, [RADIANT('intellect'), RADIANT('intellect'), RADIANT('intellect')]).tray, []);
  assert.throws(() => op(s, [DIM('strength'), DIM('strength'), CLEAR('strength')]), /담은 마력석을 다시 확인해 줘/u);
  assert.throws(() => op(s, [RADIANT('intellect'), RADIANT('intellect'), RADIANT('intellect')]), /담은 마력석을 다시 확인해 줘/u);
  assert.throws(() => op(s, [DIM('strength'), DIM('strength')]), /셋을 담아 줘/u);
  // 장착한 돌은 재료로 세지 않는다.
  const worn = atEntrance({[DIM('wisdom')]:3});
  worn.field.equipped = {...(worn.field.equipped || {}), stone1:DIM('wisdom')};
  const view = stoneFuseView(worn, [DIM('wisdom'), DIM('wisdom'), DIM('wisdom')]);
  assert.equal(view.tray.length, 2);
  assert.deepEqual([view.stones[0].owned, view.stones[0].spare, view.stones[0].note], [3, 2, '모두 담음']);
  assert.throws(() => fuseManaStones(worn, [DIM('wisdom'), DIM('wisdom'), DIM('wisdom')].join('|')), /장착한 돌은 쓸 수 없어/u);
});

test('마력석 합성: 수수료가 모자라거나 마석상이 없는 곳에서는 할 수 없다', () => {
  const poor = atEntrance({[CLEAR('vitality')]:3}, 100);
  assert.equal(stoneFusePreview(poor, [CLEAR('vitality'), CLEAR('vitality'), CLEAR('vitality')]).blocked, '수수료 은화 1닢 · 동화 20닢이 필요해.');
  assert.throws(() => op(poor, [CLEAR('vitality'), CLEAR('vitality'), CLEAR('vitality')]), /수수료 은화 1닢 · 동화 20닢/u);
  assert.equal(poor.items[CLEAR('vitality')], 3);
  const town = createGame({name:'마을'});
  town.items[DIM('strength')] = 3; town.field.coins = 500;
  assert.throws(() => op(town, [DIM('strength'), DIM('strength'), DIM('strength')]), /떠돌이 마석상이 있는 던전 입구나 던전 안에서/u);
  // 뒤뜰 연구실 합성(source: 'lab')은 마을에서도 가능하다.
  const labText = performFieldAction(town, {
    type:'stone-fuse', id:[DIM('strength'), DIM('strength'), DIM('strength')].join('|'), source:'lab', expectedRevision:town.field.revision,
  });
  validateRecord(town);
  assert.match(labText, /뒤뜰 연구실 합성대.*맑은 힘의 마력석 ×1 획득 · 합성비 동화 30닢/u);
  assert.equal(town.items[CLEAR('strength')], 1);
  assert.equal(town.log.at(-1).stoneFuse.source, 'lab');
});

test('마력석 합성: 던전 상시상점 선반에 합성대 칸이 있고, 고르면 가진 돌과 합성대가 펼쳐진다', () => {
  const s = atEntrance({[CLEAR('strength')]:2, [CLEAR('vitality')]:1, [DIM('agility')]:4});
  const shelf = fieldKitPanel(s, 'shop', {shopId:'dungeon'});
  assert.match(shelf, /class="kit-shop-tile kit-item kit-fuse-tile" data-act="kit-shop-item" data-id="stone-fuse"/u);
  assert.ok(!shelf.includes('kit-fuse-head'), '합성대를 고르기 전에는 가진 돌을 펼치지 않는다');
  const tray = [CLEAR('strength'), CLEAR('strength'), CLEAR('vitality')];
  const open = fieldKitPanel(s, 'shop', {shopId:'dungeon', selectedShopItem:'stone-fuse', fuseTray:tray});
  assert.match(open, /<div class="kit-fuse-head"><b>가진 마력석<\/b>.*담은 돌 <b>3<\/b> \/ 3/u);
  assert.match(open, /data-act="kit-fuse-add" data-id="item\.manastone\.dim\.agility" aria-pressed="false" disabled/u, '다른 등급은 담을 수 없다');
  assert.equal((open.match(/class="kit-fuse-slot is-filled" data-act="kit-fuse-remove"/gu) || []).length, 3);
  assert.match(open, /<div class="kit-fuse-result">.*<strong>영롱한 힘의 마력석<\/strong><span>힘 \+3 · 마력석 칸에 끼운다<\/span>/u);
  assert.match(open, /data-command="stone-fuse" data-id="item\.manastone\.clear\.strength\|item\.manastone\.clear\.strength\|item\.manastone\.clear\.vitality" data-revision="\d+">/u);
  const empty = fieldKitPanel(s, 'shop', {shopId:'dungeon', selectedShopItem:'stone-fuse', fuseTray:[]});
  assert.match(empty, /data-command="stone-fuse" data-id="" data-revision="\d+" disabled/u);
  const css = readFileSync(new URL('../dist/ui/field-kit.css', import.meta.url), 'utf8');
  assert.match(css, /\.field-kit \.kit-fuse-slots \{ display: grid; grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/u);
});
