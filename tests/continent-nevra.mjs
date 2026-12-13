import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {CONTINENT_IDS, continentOf, isOverseasPlace} from '../dist/game/continents-data.js';
import {availableVoyages} from '../dist/game/voyage-routes.js';
import {applyColdExposure, belgoraManaCurfew, coldExposure, isNullMagicZone, localSceneRule} from '../dist/game/town-climate.js';
import {applyInnStay, hasTownInn} from '../dist/game/town-inns.js';
import {townLocalExtras, townShopItems, townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';

const NEVRA_IDS = ['kaliska', 'belgora', 'yarna', 'sorvin'];

test('Nevra 4 regions register with continent art, have inns, and connect via Belgora', () => {
  for (const id of NEVRA_IDS) {
    assert.ok(placeById[id]);
    assert.equal(continentOf(id), 'nevra');
    assert.equal(placeById[id].art, './assets/nevra.webp');
    assert.equal(hasTownInn(id), true);
  }
  assert.deepEqual(placeById.belgora.exits, ['kaliska', 'yarna', 'sorvin']);
});

test('Cloudanchor sky-raft to Kaliska enforces even-day window and 12h flight', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 50;
  setLocation(state, 'cloudanchor');

  // Day 1 (odd) -> blocked
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 0};
  const oddQuote = availableVoyages(state).find(q => q.to === 'kaliska');
  assert.ok(oddQuote.blocked);
  assert.throws(() => sailVoyage(state, 'kaliska'), /짝수 일차/);

  // Day 2 (even) -> open (12h)
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 24 * 60};
  const flight = sailVoyage(state, 'kaliska');
  assert.equal(flight.hours, 12);
  assert.equal(state.place, 'kaliska');
});

test('complete 6-continent outer ring circumnavigation works end-to-end and persists', () => {
  const state = createGame({name: '여울'});
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 0};
  state.field.coins = 300;
  setLocation(state, 'sumbi');

  sailVoyage(state, 'havvik');     // Tower -> Svalen
  sailVoyage(state, 'blancfort');  // Svalen -> Valtera
  sailVoyage(state, 'vetria');     // Valtera -> Ardena
  sailVoyage(state, 'tarkan');     // Ardena -> Mirzar
  moveTo(state, 'kasbar');         // Mirzar internal
  sailVoyage(state, 'bandar-kaya');// Mirzar -> Sarawa
  sailVoyage(state, 'kaliska');    // Sarawa -> Nevra
  moveTo(state, 'belgora');
  moveTo(state, 'yarna');
  moveTo(state, 'belgora');
  moveTo(state, 'sorvin');
  moveTo(state, 'belgora');
  moveTo(state, 'kaliska');
  sailVoyage(state, 'havvik');     // Nevra -> Svalen (full ring complete!)

  assert.equal(state.place, 'havvik');
  assert.deepEqual([...state.voyage.visitedContinents].sort(), [...CONTINENT_IDS].sort());
  assert.equal(state.voyage.totalVoyages, 7);

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.equal(restored.voyage.totalVoyages, 7);
});

test('Nevra mana saturation, Belgora midnight curfew, and Sorvin null-magic sanctuary work', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 20;
  setLocation(state, 'yarna');
  assert.equal(coldExposure(state).label, '마력 과포화');
  assert.match(applyColdExposure(state), /마력 과포화/);
  state.items['item.town.mana-umbrella'] = 1;
  assert.equal(applyColdExposure(state), '');

  // 08:00 + 18h = next day 02:00 -> Belgora curfew
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 18 * 60};
  setLocation(state, 'belgora');
  assert.equal(belgoraManaCurfew(state), true);
  assert.match(localSceneRule(state), /운하 통금/);

  setLocation(state, 'sorvin');
  assert.equal(isNullMagicZone(state), true);
  assert.equal(coldExposure(state), null);
  assert.match(localSceneRule(state), /무마력 구역/);
  const stay = applyInnStay(state);
  assert.equal(stay.focusGranted, true);
});

test('all 25 overseas regions provide 50 completely unique specialties with zero overlap against Tower continent', () => {
  const overseasPlaces = Object.keys(placeById).filter(isOverseasPlace);
  assert.equal(overseasPlaces.length, 25);

  const byId = new Map(townShopItems.map(i => [i.id, i]));
  const towerNames = new Set(
    townShopItems.filter(i => !i.originPlace || !isOverseasPlace(i.originPlace)).map(i => i.name),
  );
  const overseasIds = new Set();
  const overseasNames = new Set();

  const state = createGame({name: '여울'});
  for (const placeId of overseasPlaces) {
    const offers = townLocalExtras[placeId]?.offers || [];
    assert.equal(offers.length, 2, `${placeId} should have 2 trade specialties`);
    setLocation(state, placeId);
    const shopIds = new Set(townShops(state).flatMap(s => s.items.map(i => i.id)));
    for (const offer of offers) {
      const item = byId.get(offer.id);
      assert.ok(item, `${offer.id} should be registered`);
      assert.ok(shopIds.has(offer.id), `${placeId} shops should stock ${offer.id}`);
      assert.ok(!overseasIds.has(offer.id), `duplicate overseas specialty id: ${offer.id}`);
      assert.ok(!overseasNames.has(item.name), `duplicate overseas specialty name: ${item.name}`);
      assert.ok(!towerNames.has(item.name), `overlaps Tower continent item name: ${item.name}`);
      assert.ok(townSpecialtySellPrice(offer.id, 'bellgate') > offer.price, `${offer.id} should earn overseas premium`);
      overseasIds.add(offer.id);
      overseasNames.add(item.name);
    }
  }
  assert.equal(overseasIds.size, 50);
});
