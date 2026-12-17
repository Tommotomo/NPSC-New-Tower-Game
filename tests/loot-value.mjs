import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {fieldView} from '../dist/game/field-kit.js';
import {MANA_STONE_TIERS} from '../dist/game/mana-stones.js';
import {labProjects} from '../dist/game/yard.js';

// 던전 전리품의 판매가(12월 7일 상향). 판매가는 기준가의 절반이다.
function sellPrices(ids) {
  const state = createGame({name: '시험 등반자'});
  for (const id of ids) state.items[id] = 2;
  const offers = new Map(fieldView(state).sellOffers.map(offer => [offer.id, offer]));
  return ids.map(id => offers.get(id)?.price);
}

test('floor rewards sell by their own floor: 10 + floor×1.5, halved', () => {
  assert.deepEqual(sellPrices(['floor-reward.1', 'floor-reward.5', 'floor-reward.71', 'floor-reward.75', 'floor-reward.199']), [5, 8, 58, 61, 154]);
});

test('regional materials sell at (8 + zone×10) / 2 and zone boss rewards at (60 + zone×60) / 2', () => {
  assert.deepEqual(sellPrices(['loot.Z01.1', 'loot.Z08.1', 'loot.Z20.2']), [9, 44, 104]);
  assert.deepEqual(sellPrices(['loot.Z01.3', 'loot.Z08.3', 'loot.Z20.3']), [60, 270, 630]);
});

test('no tower loot sells for less than before the raise', () => {
  // 예전 공식: 구역 보스 보상 (24 + 구역×10) / 2, 그 밖의 층 보상 · 지역 재료 (6 + 구역×4) / 2.
  const ids = [], before = [];
  for (let zone = 1; zone <= 20; zone += 1) {
    const zoneId = 'Z' + String(zone).padStart(2, '0');
    for (let floor = (zone - 1) * 10 + 1; floor < zone * 10; floor += 1) { ids.push('floor-reward.' + floor); before.push(Math.floor((6 + zone * 4) / 2)); }
    ids.push('loot.' + zoneId + '.1', 'loot.' + zoneId + '.2', 'loot.' + zoneId + '.3');
    before.push(Math.floor((6 + zone * 4) / 2), Math.floor((6 + zone * 4) / 2), Math.floor((24 + zone * 10) / 2));
  }
  const now = sellPrices(ids);
  ids.forEach((id, index) => assert.ok(now[index] >= before[index], id + ' ' + before[index] + ' → ' + now[index]));
});

test('mana stones cost 30 / 120 / 240 / 480 at the stone merchant and sell for half', () => {
  assert.deepEqual(MANA_STONE_TIERS.map(tier => tier.price), [30, 120, 240, 480]);
  assert.deepEqual(sellPrices(['item.manastone.dim.strength', 'item.manastone.clear.wisdom', 'item.manastone.luminous.intellect', 'item.manastone.radiant.fortune']), [15, 60, 120, 240]);
});

test('a climber past floor 70 sees lab armour and an artifact for every zone reached', () => {
  const state = createGame({name: '시험 등반자'});
  state.tower.highestFloor = 71;
  const rows = labProjects(state);
  const zones = [...new Set(rows.map(row => row.project.zoneId))];
  assert.deepEqual(zones, ['Z01', 'Z02', 'Z03', 'Z04', 'Z05', 'Z06', 'Z07', 'Z08', 'manastone'], 'cooking lives in the kitchen tab');
  const z8 = rows.filter(row => row.project.zoneId === 'Z08');
  assert.deepEqual(z8.map(row => row.project.result.name), ['상아어미 온기 탕약', '이스라의 빙하 상아 도끼', '푸른 겨울털 방한복', '마지막 어금니 목걸이']);
  assert.match(z8.find(row => row.project.result.name === '푸른 겨울털 방한복').blocked, /푸른 겨울털 본보기가 필요해/u);
});
