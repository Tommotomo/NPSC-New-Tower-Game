import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {applyColdExposure, coldExposure, kasbarNoonShade, localSceneRule} from '../dist/game/town-climate.js';
import {townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {hasTownInn} from '../dist/game/town-inns.js';

const MIRZAR_IDS = ['tarkan', 'nazir', 'kasbar', 'durman'];

test('Mirzar 4 regions register with continent art, have inns, and form a full loop', () => {
  for (const id of MIRZAR_IDS) {
    assert.ok(placeById[id]);
    assert.equal(continentOf(id), 'mirzar');
    assert.equal(placeById[id].art, './assets/mirzar.webp');
    assert.equal(hasTownInn(id), true);
  }
  assert.deepEqual(placeById.tarkan.exits, ['nazir', 'kasbar']);
  assert.deepEqual(placeById.durman.exits, ['nazir', 'kasbar']);
});

test('sailing sunveil -> tarkan and outer ring tarkan <-> vetria traverse loop cleanly', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 60;
  setLocation(state, 'sunveil');

  const q = sailVoyage(state, 'tarkan');
  assert.equal(q.hours, 18);
  assert.equal(q.fare, 9);
  assert.equal(state.place, 'tarkan');

  moveTo(state, 'nazir');
  moveTo(state, 'durman');
  moveTo(state, 'kasbar');
  moveTo(state, 'tarkan');

  const ring = sailVoyage(state, 'vetria');
  assert.equal(ring.hours, 22);
  assert.equal(state.place, 'vetria');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.ok(restored.voyage.visitedContinents.includes('mirzar'));
});

test('Tarkan/Nazir salt glare and Kasbar noon bell work as designed', () => {
  const state = createGame({name: '여울'});
  setLocation(state, 'nazir');
  assert.equal(coldExposure(state).label, '소금 눈부심');
  assert.match(applyColdExposure(state), /소금 눈부심/);
  assert.match(localSceneRule(state), /거울호수/);
  state.items['item.town.salt-goggles'] = 1;
  assert.equal(applyColdExposure(state), '');

  // 08:00 + 270m = 12:30 -> noon shade bell active
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 270};
  setLocation(state, 'kasbar');
  assert.equal(kasbarNoonShade(state), true);
  assert.match(localSceneRule(state), /정오 그늘 종/);
});

test('Mirzar 8 unique specialties sell at overseas premium', () => {
  const expected = [
    ['tarkan', 'item.town.trade-windbrooch'],
    ['tarkan', 'item.town.trade-pistachionougat'],
    ['nazir', 'item.town.trade-astrolabe'],
    ['nazir', 'item.town.trade-lapispigment'],
    ['kasbar', 'item.town.trade-kasbarrug'],
    ['kasbar', 'item.town.trade-pomegranatesyrup'],
    ['durman', 'item.town.trade-pinksaltlamp'],
    ['durman', 'item.town.trade-sealbox'],
  ];
  const state = createGame({name: '여울'});
  for (const [place, itemId] of expected) {
    setLocation(state, place);
    const ids = townShops(state).flatMap(shop => shop.items.map(i => i.id));
    assert.ok(ids.includes(itemId), `${place} should sell ${itemId}`);
    assert.ok(townSpecialtySellPrice(itemId, 'bellgate') > townSpecialtySellPrice(itemId, place === 'tarkan' ? 'durman' : 'tarkan'));
  }
});
