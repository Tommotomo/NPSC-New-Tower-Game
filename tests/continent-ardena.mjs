import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {applyColdExposure, coldExposure, localSceneRule} from '../dist/game/town-climate.js';
import {applyInnStay} from '../dist/game/town-inns.js';
import {townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';

const ARDENA_IDS = ['vetria', 'roccava', 'vallenera', 'solfara'];

test('Ardena 4 regions register with continent art and connect via Roccava', () => {
  for (const id of ARDENA_IDS) {
    assert.ok(placeById[id]);
    assert.equal(continentOf(id), 'ardena');
    assert.equal(placeById[id].art, './assets/ardena.webp');
  }
  assert.deepEqual(placeById.roccava.exits, ['vetria', 'vallenera', 'solfara']);
});

test('sailing glimmercove -> vetria and outer ring blancfort <-> vetria work and persist', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 60;
  setLocation(state, 'glimmercove');
  const q = sailVoyage(state, 'vetria');
  assert.equal(q.hours, 24);
  assert.equal(q.fare, 10);
  assert.equal(state.place, 'vetria');

  moveTo(state, 'roccava');
  moveTo(state, 'vallenera');
  moveTo(state, 'roccava');
  moveTo(state, 'solfara');
  moveTo(state, 'roccava');
  moveTo(state, 'vetria');

  const ring = sailVoyage(state, 'blancfort');
  assert.equal(ring.hours, 20);
  assert.equal(state.place, 'blancfort');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.ok(restored.voyage.visitedContinents.includes('ardena'));
});

test('Solfara sulfur exposure is blocked by sulfur-mask and Roccava bath grants morning focus', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 20;
  setLocation(state, 'solfara');
  assert.equal(coldExposure(state).label, '유황 연기');
  assert.match(applyColdExposure(state), /유황 연기/);
  state.items['item.town.sulfur-mask'] = 1;
  assert.equal(applyColdExposure(state), '');

  setLocation(state, 'roccava');
  assert.match(localSceneRule(state), /분화구 호수/);
  const stay = applyInnStay(state);
  assert.equal(stay.focusGranted, true);
  assert.equal(state.field.focused, true);
});

test('Ardena 8 unique specialties sell at overseas premium', () => {
  const expected = [
    ['vetria', 'item.town.trade-kaleidoscope'],
    ['vetria', 'item.town.trade-monocle'],
    ['roccava', 'item.town.trade-pumiceset'],
    ['roccava', 'item.town.trade-smokedfigs'],
    ['vallenera', 'item.town.trade-candiedorange'],
    ['vallenera', 'item.town.trade-saffronvial'],
    ['solfara', 'item.town.trade-obsidianknife'],
    ['solfara', 'item.town.trade-cobaltplate'],
  ];
  const state = createGame({name: '여울'});
  for (const [place, itemId] of expected) {
    setLocation(state, place);
    const ids = townShops(state).flatMap(shop => shop.items.map(i => i.id));
    assert.ok(ids.includes(itemId), `${place} should sell ${itemId}`);
    assert.ok(townSpecialtySellPrice(itemId, 'bellgate') > townSpecialtySellPrice(itemId, place === 'roccava' ? 'vetria' : 'roccava'));
  }
});
