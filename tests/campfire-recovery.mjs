import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {campfireRestPreview} from '../dist/game/campfire.js';
import {playResource} from '../dist/game/play-resources.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';

const step = (state, command) => advanceScene(state, {...command, expectedTurn: state.turn}, false);

test('campfire wait recovers one mana slot, 10% player HP and 5% companion HP per hour', () => {
  for (const [hours, hpGain, mpGain] of [
    [1, 10, 10],
    [2, 20, 20],
    [4, 40, 40],
  ]) {
    const s = createGame(
      {name: '한별', sheet: {resources: {hp: 10, maxHp: 100, mp: 5, maxMp: 50}}},
      {firstMeeting: '남라온', travelTogether: true},
    );
    const beforeComp = companionHealth(s, '남라온');
    const compGain = Math.round(beforeComp.maximum * hours * 0.05);
    changeCompanionHp(s, '남라온', -(beforeComp.maximum - 10));
    const injuredComp = companionHealth(s, '남라온').current;

    const preview = campfireRestPreview(s, {kind: 'camp-wait', hours});
    assert.equal(preview.playerPercent, hours * 10);
    assert.equal(preview.companionPercent, hours * 5);
    assert.equal(preview.capped, false);
    assert.equal(preview.hp.gain, hpGain);
    assert.equal(preview.mp.gain, mpGain);
    assert.equal(preview.companions[0].gain, compGain);

    step(s, {kind: 'camp-wait', hours});
    assert.equal(playResource(s, 'hp').current, 10 + hpGain);
    assert.equal(playResource(s, 'mp').current, 5 + mpGain);
    assert.equal(companionHealth(s, '남라온').current, injuredComp + compGain);
    assert.equal(companionHealth(s, '남라온').maximum, beforeComp.maximum);

    const receipt = s.log.at(-1).text;
    assert.match(receipt, new RegExp(`HP \\+${hpGain}`, 'u'));
    assert.match(receipt, new RegExp(`마나 \\+${hours}칸`, 'u'));
    assert.match(receipt, new RegExp(`남라온 \\+${compGain}`, 'u'));
    assert.deepEqual(restoreRecord(structuredClone(s)), s);
  }
});

test('sleeping until morning caps recovery at eight mana slots, 80% player HP and 40% companion HP', () => {
  const s = createGame(
    {name: '한별', sheet: {resources: {hp: 10, maxHp: 100, mp: 5, maxMp: 175}}},
    {firstMeeting: '남라온', travelTogether: true},
  );
  // Start at 08:00 -> next day 08:00 is 24 hours (well over the 8h cap)
  const beforeComp = companionHealth(s, '남라온');
  const expectedCompGain = Math.round(beforeComp.maximum * 0.4);
  changeCompanionHp(s, '남라온', -(beforeComp.maximum - 10));
  const injuredComp = companionHealth(s, '남라온').current;

  const preview = campfireRestPreview(s, {kind: 'rest-until-morning', hour: 8});
  assert.equal(preview.capped, true);
  assert.equal(preview.playerPercent, 80);
  assert.equal(preview.companionPercent, 40);
  assert.equal(preview.hp.gain, 80);
  assert.equal(preview.mp.gain, 140);
  assert.equal(preview.mana.gain,8);
  assert.equal(preview.companions[0].gain, expectedCompGain);

  step(s, {kind: 'rest-until-morning', hour: 8});
  assert.equal(playResource(s, 'hp').current, 90);
  assert.equal(playResource(s, 'mp').current, 145);
  assert.equal(companionHealth(s, '남라온').current, injuredComp + expectedCompGain);
});

test('campfire recovery handles full pools, small pools minimum +1, declarations, and turn rewind', () => {
  // Full resources: no recovery note appended
  const full = createGame({name: '한별', sheet: {resources: {hp: 20, maxHp: 20, mp: 10, maxMp: 10}}});
  const fullPreview = campfireRestPreview(full, {kind: 'camp-wait', hours: 2});
  assert.equal(fullPreview.hasRecovery, false);
  step(full, {kind: 'camp-wait', hours: 2});
  assert.doesNotMatch(full.log.at(-1).text, /HP \+|MP \+|마나 \+/u);

  // Small pool: 1h on maxHp 4 -> round(0.4)=0, minimum +1
  const small = createGame({name: '한별', sheet: {resources: {hp: 1, maxHp: 4, mp: 1, maxMp: 4}}});
  step(small, {kind: 'act', text: '모닥불 곁에서 한 시간을 보낸다.'});
  assert.equal(playResource(small, 'hp').current, 2);
  assert.equal(playResource(small, 'mp').current, 2);

  // Rewind restores pre-campfire resources
  const target = turnRewindTarget(small, small.turn);
  rewindToBeforeTurn(small, target);
  assert.equal(playResource(small, 'hp').current, 1);
  assert.equal(playResource(small, 'mp').current, 1);
});
