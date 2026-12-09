import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {availableVoyages} from '../dist/game/voyage-routes.js';
import {applyColdExposure, coldExposure, localSceneRule, polarLight} from '../dist/game/town-climate.js';
import {applyInnStay, innStayPreview} from '../dist/game/town-inns.js';
import {townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {citySection} from '../dist/game/city-lore.js';

const SVALEN_IDS = ['havvik', 'bokholm', 'lysdal', 'turna'];

test('Svalen 4 regions register without art and link internally', () => {
  for (const id of SVALEN_IDS) {
    const place = placeById[id];
    assert.ok(place, id + ' should exist');
    assert.equal(continentOf(id), 'svalen');
    assert.equal(place.art, undefined, 'art should remain empty until user supplies assets');
    assert.ok(citySection(id, place.id === 'bokholm' ? 'book-for-night' : citySection(id, 'ice-greeting') ? 'ice-greeting' : citySection(id, 'story-relay') ? 'story-relay' : 'ice-knock'));
  }
  assert.deepEqual(placeById.havvik.exits, ['bokholm', 'lysdal']);
  assert.deepEqual(placeById.bokholm.exits, ['havvik']);
  assert.deepEqual(placeById.lysdal.exits, ['havvik', 'turna']);
  assert.deepEqual(placeById.turna.exits, ['lysdal']);
});

test('sailing sumbi <-> havvik adjusts for summer vs winter icebreaker and traverses all 4 Svalen towns', () => {
  const state = createGame({name: '여울'});
  state.clock = {startDate: '2026-07-01', elapsedMinutes: 0};
  state.field.coins = 50;
  setLocation(state, 'sumbi');

  const summer = availableVoyages(state).find(q => q.to === 'havvik');
  assert.equal(summer.hours, 30);
  assert.equal(summer.fare, 12);

  state.clock = {startDate: '2026-12-10', elapsedMinutes: 0};
  const winter = availableVoyages(state).find(q => q.to === 'havvik');
  assert.equal(winter.hours, 48);
  assert.equal(winter.fare, 18);

  const sailed = sailVoyage(state, 'havvik');
  assert.equal(sailed.to, 'havvik');
  assert.equal(state.place, 'havvik');
  assert.equal(state.field.coins, 32);
  assert.equal(state.clock.elapsedMinutes, 48 * 60);
  assert.ok(state.voyage.visitedContinents.includes('svalen'));

  moveTo(state, 'bokholm');
  assert.equal(state.place, 'bokholm');
  moveTo(state, 'havvik');
  moveTo(state, 'lysdal');
  moveTo(state, 'turna');
  assert.equal(state.place, 'turna');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.equal(restored.place, 'turna');
  assert.ok(restored.voyage.visitedContinents.includes('svalen'));
});

test('Svalen climate enforces polar light, cold exposure, parka defense, and Bokholm silence', () => {
  const state = createGame({name: '여울'});
  setLocation(state, 'bokholm');

  state.clock = {startDate: '2026-07-15', elapsedMinutes: 0};
  assert.equal(polarLight(state)?.kind, 'midnight-sun');
  assert.match(localSceneRule(state), /백야/);
  assert.match(localSceneRule(state), /대도서관을 품은 조용한 책마을/);

  state.clock = {startDate: '2026-12-20', elapsedMinutes: 0};
  assert.equal(polarLight(state)?.kind, 'polar-night');
  assert.match(localSceneRule(state), /극야/);

  assert.equal(coldExposure(state).warm, false);
  const chill = applyColdExposure(state);
  assert.match(chill, /극지 한기/);
  assert.equal(state.tower.npcTrail.fatigue, 1);

  state.items['item.town.polar-parka'] = 1;
  assert.equal(coldExposure(state).warm, true);
  assert.equal(applyColdExposure(state), '');
});

test('Bokholm book-for-a-night grants free stays per unique visited travelogue', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 10;
  setLocation(state, 'bokholm');
  // Visited so far: ['bellgate', 'bokholm'] -> only bellgate is donatable!
  const firstPreview = innStayPreview(state);
  assert.equal(firstPreview.price, 0);
  assert.equal(firstPreview.free, true);
  assert.equal(firstPreview.discountBy?.name, '책 한 권, 하룻밤');

  const firstStay = applyInnStay(state);
  assert.equal(firstStay.price, 0);
  assert.deepEqual(state.voyage.donatedBooks, ['bellgate']);
  assert.equal(state.field.coins, 10);

  // Second night without visiting any new place charges normal 4 coins.
  const secondPreview = innStayPreview(state);
  assert.equal(secondPreview.price, 4);
  assert.equal(secondPreview.free, false);
});

test('Svalen has 8 unique specialties with overseas cross-continent pricing in bellgate', () => {
  const expected = [
    ['havvik', 'item.town.trade-birchtar'],
    ['havvik', 'item.town.trade-boneship'],
    ['bokholm', 'item.town.trade-giltbookmark'],
    ['bokholm', 'item.town.trade-cedartag'],
    ['lysdal', 'item.town.trade-arcticcod'],
    ['lysdal', 'item.town.trade-aurorahorn'],
    ['turna', 'item.town.trade-feltslippers'],
    ['turna', 'item.town.trade-cloudberryjam'],
  ];
  const state = createGame({name: '여울'});
  for (const [place, itemId] of expected) {
    setLocation(state, place);
    const ids = townShops(state).flatMap(shop => shop.items.map(i => i.id));
    assert.ok(ids.includes(itemId), `${place} shop should sell ${itemId}`);
    assert.equal(townSpecialtySellPrice(itemId, place), null);
    const overseasPrice = townSpecialtySellPrice(itemId, 'bellgate');
    const localContinentPrice = townSpecialtySellPrice(itemId, place === 'havvik' ? 'turna' : 'havvik');
    assert.ok(overseasPrice > localContinentPrice, `${itemId} should pay more overseas than locally`);
  }
});
