import test from 'node:test';
import assert from 'node:assert/strict';
import {TOWN_SEEDS, townLocalExtras, townShopPrice} from '../dist/game/city-markets.js';
import {gardenCropBySeed} from '../dist/game/yard-data.js';

// 텃밭 씨앗을 배정한 마을은 그 씨앗 한 가지를 고정으로 판다.
test('등록된 마을마다 서로 다른 텃밭 씨앗을 하나씩 판다', () => {
  const ids = Object.values(TOWN_SEEDS).map(([id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const [place, [id, price]] of Object.entries(TOWN_SEEDS)) {
    assert.ok(gardenCropBySeed.has(id), id);
    assert.ok(townLocalExtras[place].offers.some(row => row.id === id && row.price === price), place);
    assert.equal(townShopPrice(id), price);
  }
  for (const [place, {offers}] of Object.entries(townLocalExtras)) {
    assert.deepEqual(offers.filter(row => gardenCropBySeed.has(row.id)).map(row => row.id),
      TOWN_SEEDS[place] ? [TOWN_SEEDS[place][0]] : [], place);
  }
});
