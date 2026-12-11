import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {recordedTurnMinutes} from '../dist/game/world-clock.js';
import {HIRED_HORSE} from '../dist/game/windmane.js';

function resident() {
  const s = createGame({name:'단골길 등반자', homeCity:'sailport', sheet:{level:'30'}});
  setLocation(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.exploredFloors = Array.from({length:41}, (_, i) => i);
  s.tower.clearedFloors = [...s.tower.exploredFloors];
  s.tower.observedFloors = s.tower.exploredFloors.slice(1);
  s.tower.hornObserved = true;
  s.tower.highestFloor = 40;
  for (const place of ['redforge','sailport','forestEntrance', ...s.tower.exploredFloors.map(n => 'tower'+n)]) {
    for (const list of [s.visited,s.discovered]) if (!list.includes(place)) list.push(place);
  }
  setLocation(s, 'sailport');
  s.tower.district = 'sailport.guild';
  validateRecord(s);
  return s;
}

function savedArrival(s, command, expectedMinutes) {
  const from = s.place, before = s.clock.elapsedMinutes;
  advanceScene(s, {...command,expectedTurn:s.turn}, true);
  assert.equal(s.pendingReply.scene.clock.elapsedMinutes-before, expectedMinutes);
  validateRecord(s);
  const restored = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(restored.pendingReply.scene.clock.elapsedMinutes-before, expectedMinutes);
  finishScene(restored, restored.pendingReply.id);
  validateRecord(restored);
  assert.equal(restored.clock.elapsedMinutes-before, expectedMinutes);
  assert.equal(recordedTurnMinutes(from,restored.log.filter(line => line.turn === restored.turn)), expectedMinutes);
  assert.equal(restoreRecord(JSON.parse(JSON.stringify(restored))).clock.elapsedMinutes, restored.clock.elapsedMinutes);
  return restored;
}

for (const [place,label,minutes] of [['forestEntrance','녹종의 숲',96],['tower38','38층',1008]]) {
  for (const mode of ['map','command']) test(`home travel discount survives ${mode} pending save and reload to ${place}`, () => {
    const command = mode === 'map' ? {kind:'move',place} : {kind:'act',text:`*구조 장소로 길을 나선다. /이동 ${label}*`};
    const arrived = savedArrival(resident(), command, minutes);
    assert.equal(arrived.place, place);
  });
}

test('home travel discount keeps the ten-minute district arrival charge', () => {
  const s = createGame({name:'단골길 등반자', homeCity:'cloudanchor', sheet:{level:'30'}});
  for (const place of ['bellgate','redforge','sailport','cloudanchor']) {
    for (const list of [s.visited, s.discovered]) if (!list.includes(place)) list.push(place);
  }
  setLocation(s, 'sailport');
  const arrived = savedArrival(s, {kind:'move',place:'cloudanchor',district:'cloudanchor.nets'}, 130);
  assert.equal(arrived.tower.district, 'cloudanchor.nets');
});

test('a hired horse and home travel discount both survive a pending save', () => {
  const s = createGame({name:'초원의 단골',homeCity:'windmane'});
  setLocation(s, 'windmane');
  s.items[HIRED_HORSE] = 1;
  const arrived = savedArrival(s, {kind:'move',place:'orchardfold'}, 42);
  const receipt = arrived.log.findLast(line => line.homeSavedMinutes);
  assert.equal(receipt.horseSavedMinutes, 60);
  assert.equal(receipt.homeSavedMinutes, 18);
});
