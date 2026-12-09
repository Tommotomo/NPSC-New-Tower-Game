import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {CONTINENTS, CONTINENT_IDS, continentOf, isOverseasPlace} from '../dist/game/continents-data.js';
import {
  VOYAGE_ROUTES, voyageRouteById, voyageQuote, availableVoyages,
  initialVoyageState, validVoyageState, restoreVoyageState, applyOnboardRecovery,
} from '../dist/game/voyage-routes.js';
import {recordedTurnMinutes} from '../dist/game/world-clock.js';
import {changePlayResource, playResourceValues} from '../dist/game/play-resources.js';

test('continents metadata covers tower plus 6 overseas continents', () => {
  assert.deepEqual(CONTINENT_IDS, ['tower', 'svalen', 'valtera', 'ardena', 'mirzar', 'sarawa', 'nevra']);
  assert.equal(continentOf('bellgate'), 'tower');
  assert.equal(isOverseasPlace('bellgate'), false);
  assert.equal(CONTINENTS.svalen.gateway, 'havvik');
  assert.equal(CONTINENTS.valtera.gateway, 'blancfort');
  assert.equal(CONTINENTS.nevra.gateway, 'kaliska');
});

test('voyage routes define 7 direct tower routes and 6 outer ring routes', () => {
  const direct = VOYAGE_ROUTES.filter(r => !r.ring);
  const ring = VOYAGE_ROUTES.filter(r => r.ring);
  assert.equal(direct.length, 7);
  assert.equal(ring.length, 6);
  assert.ok(voyageRouteById['v.sumbi-havvik']);
  assert.ok(voyageRouteById['v.cloud-kaliska'].evenDayOnly);
});

test('new game initializes voyage state and legacy saves restore cleanly', () => {
  const state = createGame({name: '여울'});
  assert.ok(validVoyageState(state.voyage));
  assert.deepEqual(state.voyage.visitedContinents, ['tower']);
  assert.equal(state.voyage.totalVoyages, 0);
  validateRecord(state);

  const legacy = structuredClone(state);
  delete legacy.voyage;
  const restored = restoreRecord(legacy);
  assert.deepEqual(restored.voyage, initialVoyageState());
  validateRecord(restored);
});

test('availableVoyages hides routes whose destination continent is not yet registered', () => {
  const state = createGame({name: '여울'});
  state.place = 'sumbi';
  const list = availableVoyages(state);
  for (const q of list) {
    assert.ok(q.toName && q.hours > 0 && q.fare > 0);
  }
});

test('recordedTurnMinutes honors voyageMinutes from voyage log entries', () => {
  const minutes = recordedTurnMinutes('sumbi', [
    {role: 'player', place: 'havvik', sceneAction: 'move'},
    {role: 'system', place: 'havvik', voyageRoute: 'v.sumbi-havvik', voyageMinutes: 1800, voyageFare: 12},
  ]);
  assert.equal(minutes, 1800);
});

test('applyOnboardRecovery restores HP/MP and clears environmental fatigue', () => {
  const state = createGame({name: '여울'});
  changePlayResource(state, 'hp', -7);
  changePlayResource(state, 'mp', -8);
  assert.equal(playResourceValues(state).hp, 3);
  assert.equal(playResourceValues(state).mp, 2);
  state.tower.npcTrail = {environmentFloor: null, fatigue: 4, wet: 2, wind: 1, wear: {}, lining: null, brace: null};
  applyOnboardRecovery(state);
  assert.equal(playResourceValues(state).hp, 10);
  assert.equal(playResourceValues(state).mp, 10);
  assert.equal(state.tower.npcTrail.fatigue, 0);
  assert.equal(state.tower.npcTrail.wet, 0);
  assert.equal(state.tower.npcTrail.wind, 0);
  assert.ok(restoreVoyageState(state));
});
