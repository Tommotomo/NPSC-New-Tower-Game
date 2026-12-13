import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {availableVoyages} from '../dist/game/voyage-routes.js';
import {visibleExits} from '../dist/game/place-access.js';
import {applyColdExposure, coldExposure, localSceneRule} from '../dist/game/town-climate.js';
import {townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {hasTownInn} from '../dist/game/town-inns.js';

const SARAWA_IDS = ['bandar-kaya', 'tamarang', 'rumanga', 'prasat-mula'];

test('Sarawa 4 regions register with continent art and have inns', () => {
  for (const id of SARAWA_IDS) {
    assert.ok(placeById[id]);
    assert.equal(continentOf(id), 'sarawa');
    assert.equal(placeById[id].art, './assets/sarawa.webp');
    assert.equal(hasTownInn(id), true);
  }
});

test('sailing scalemere -> bandar-kaya gets monsoon tailwind and Tamarang shifts upstream in monsoon', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 60;
  setLocation(state, 'scalemere');

  // Dry season (March) -> 30h
  state.clock = {startDate: '2026-03-10', elapsedMinutes: 0};
  assert.equal(availableVoyages(state).find(q => q.to === 'bandar-kaya').hours, 30);

  // Monsoon season (July) -> 24h tailwind
  state.clock = {startDate: '2026-07-10', elapsedMinutes: 0};
  const q = sailVoyage(state, 'bandar-kaya');
  assert.equal(q.hours, 24);
  assert.equal(state.place, 'bandar-kaya');

  // In monsoon, Tamarang moved upstream -> cannot go directly from bandar-kaya to tamarang!
  assert.deepEqual(visibleExits(state, 'bandar-kaya'), ['rumanga']);
  assert.throws(() => moveTo(state, 'tamarang'), /우기 상류 정박/);
  moveTo(state, 'rumanga');
  assert.deepEqual(visibleExits(state, 'tamarang'), ['rumanga', 'prasat-mula']);
  moveTo(state, 'tamarang');
  moveTo(state, 'prasat-mula');

  // Switch to dry season (December) -> Tamarang drops back downstream!
  state.clock = {startDate: '2026-12-10', elapsedMinutes: 0};
  assert.throws(() => moveTo(state, 'tamarang'), /건기 하류 정박/);
  moveTo(state, 'rumanga');
  moveTo(state, 'tamarang');
  moveTo(state, 'bandar-kaya');

  // Outer ring route: bandar-kaya <-> kasbar
  const ring = sailVoyage(state, 'kasbar');
  assert.equal(ring.hours, 26);
  assert.equal(state.place, 'kasbar');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.ok(restored.voyage.visitedContinents.includes('sarawa'));
});

test('Rumanga & Prasat Mula jungle exposure is blocked by jungle-balm', () => {
  const state = createGame({name: '여울'});
  state.clock = {startDate: '2026-07-10', elapsedMinutes: 0};
  setLocation(state, 'rumanga');
  assert.equal(coldExposure(state).label, '정글 습기·독초');
  assert.match(applyColdExposure(state), /정글 습기·독초/);
  assert.match(localSceneRule(state), /우기/);
  assert.match(localSceneRule(state), /밧줄 사다리/);

  state.items['item.town.jungle-balm'] = 1;
  assert.equal(applyColdExposure(state), '');
});

test('Sarawa 8 unique specialties sell at overseas premium', () => {
  const expected = [
    ['bandar-kaya', 'item.town.trade-palmsugar'],
    ['bandar-kaya', 'item.town.trade-batikcloth'],
    ['tamarang', 'item.town.trade-rattanbasket'],
    ['tamarang', 'item.town.trade-driedmango'],
    ['rumanga', 'item.town.trade-rawrubber'],
    ['rumanga', 'item.town.trade-wildcacao'],
    ['prasat-mula', 'item.town.trade-waterfalljade'],
    ['prasat-mula', 'item.town.trade-agarwood'],
  ];
  const state = createGame({name: '여울'});
  for (const [place, itemId] of expected) {
    setLocation(state, place);
    const ids = townShops(state).flatMap(shop => shop.items.map(i => i.id));
    assert.ok(ids.includes(itemId), `${place} should sell ${itemId}`);
    assert.ok(townSpecialtySellPrice(itemId, 'bellgate') > townSpecialtySellPrice(itemId, place === 'rumanga' ? 'tamarang' : 'rumanga'));
  }
});
