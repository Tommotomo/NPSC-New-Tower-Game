import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo, sailVoyage, setLocation, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {continentOf} from '../dist/game/continents-data.js';
import {blancfortNewspaper, localSceneRule, montpetraDebate} from '../dist/game/town-climate.js';
import {townShops, townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {hasTownInn} from '../dist/game/town-inns.js';

const VALTERA_IDS = ['blancfort', 'corval', 'montpetra', 'oliveira', 'grimont'];

test('Valtera 5 regions register with continent art, have inns, and connect cleanly', () => {
  for (const id of VALTERA_IDS) {
    assert.ok(placeById[id]);
    assert.equal(continentOf(id), 'valtera');
    assert.equal(placeById[id].art, './assets/valtera.webp');
    assert.equal(hasTownInn(id), true);
  }
  assert.deepEqual(placeById.corval.exits, ['blancfort', 'montpetra', 'oliveira', 'grimont']);
});

test('direct sailing sumbi -> blancfort and outer ring sailing blancfort <-> havvik work seamlessly', () => {
  const state = createGame({name: '여울'});
  state.field.coins = 80;
  setLocation(state, 'sumbi');

  const q = sailVoyage(state, 'blancfort');
  assert.equal(q.hours, 36);
  assert.equal(q.fare, 14);
  assert.equal(state.place, 'blancfort');

  moveTo(state, 'montpetra');
  moveTo(state, 'corval');
  moveTo(state, 'oliveira');
  moveTo(state, 'corval');
  moveTo(state, 'grimont');
  moveTo(state, 'corval');
  moveTo(state, 'blancfort');

  // Outer ring sea route: Valtera <-> Svalen!
  const ring = sailVoyage(state, 'havvik');
  assert.equal(ring.route.ring, true);
  assert.equal(ring.hours, 24);
  assert.equal(state.place, 'havvik');

  validateRecord(state);
  const restored = restoreRecord(structuredClone(state));
  assert.ok(restored.voyage.visitedContinents.includes('valtera'));
  assert.ok(restored.voyage.visitedContinents.includes('svalen'));
});

test('Montpetra Wednesday bridge debate and Blancfort newspaper schedule trigger local rules', () => {
  const state = createGame({name: '여울'});
  // 2026-12-09 is Wednesday; 08:00 + 360m = 14:00
  state.clock = {startDate: '2026-12-09', elapsedMinutes: 360};
  setLocation(state, 'montpetra');
  assert.equal(montpetraDebate(state), true);
  assert.match(localSceneRule(state), /공개 변론/);

  // Day 1 at 14:00 in Blancfort -> newspaper day (day % 3 === 1)
  setLocation(state, 'blancfort');
  assert.equal(blancfortNewspaper(state), true);
  assert.match(localSceneRule(state), /조간 항해지/);
});

test('Valtera 10 unique specialties sell at cross-continent premium in bellgate and havvik', () => {
  const expected = [
    ['blancfort', 'item.town.trade-copperchart'],
    ['blancfort', 'item.town.trade-fennelcandy'],
    ['corval', 'item.town.trade-agedvinegar'],
    ['corval', 'item.town.trade-pocketsundial'],
    ['montpetra', 'item.town.trade-movabletype'],
    ['montpetra', 'item.town.trade-paperarmillary'],
    ['oliveira', 'item.town.trade-greenoliveoil'],
    ['oliveira', 'item.town.trade-lavendersoap'],
    ['grimont', 'item.town.trade-cresttapestry'],
    ['grimont', 'item.town.trade-blacktruffle'],
  ];
  const state = createGame({name: '여울'});
  for (const [place, itemId] of expected) {
    setLocation(state, place);
    const ids = townShops(state).flatMap(shop => shop.items.map(i => i.id));
    assert.ok(ids.includes(itemId), `${place} should sell ${itemId}`);
    assert.ok(townSpecialtySellPrice(itemId, 'bellgate') > townSpecialtySellPrice(itemId, place === 'corval' ? 'blancfort' : 'corval'));
    assert.ok(townSpecialtySellPrice(itemId, 'havvik') > townSpecialtySellPrice(itemId, place === 'corval' ? 'blancfort' : 'corval'));
  }
});
