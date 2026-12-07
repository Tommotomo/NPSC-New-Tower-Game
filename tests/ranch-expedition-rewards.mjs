import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {initialCats} from '../dist/game/cats.js';
import {STRAY_FOODS, STRAY_NAMES, STRAY_TEMPERS} from '../dist/game/cat-data.js';
import {EXPEDITION_TARGETS} from '../dist/game/ranch-data.js';
import {claimExpedition, ranchViewData, startExpedition} from '../dist/game/ranch.js';
import {ranchView} from '../dist/ui/ranch.js';

const NAMES = {
  'item.ranch.hay':'목장 건초·모이',
  'item.ranch.wool.white':'하얀 양털',
  'item.ranch.duck-feather':'고운 오리 깃털',
  'item.ranch.truffle':'향긋한 트러플',
  'item.ranch.milk':'신선한 우유',
  'item.ranch.clover':'네잎클로버',
  'item.ranch.dino-egg':'공룡·용 알',
  'item.yard.seed.z01':'안개 약초 씨앗',
  'item.yard.seed.z02':'물냉이 씨앗',
  'item.yard.seed.z03':'붉은 순무 씨앗',
};
const ok = result => { assert.equal(result.ok, true, result.reason); return result; };
const ranch = state => state.tower.yard.ranch;
const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

function fixture(team = [['cat', 'brooder'], ['cat', 'artisan']]) {
  const state = createGame({name:'파견 보상 검수', sheet:{level:'30'}});
  state.id = 'ranch-expedition-rewards';
  state.place = 'tower0';
  const floors = Array.from({length:72}, (_, index) => index);
  state.visited = [...new Set([...state.visited, ...EXPEDITION_TARGETS.filter(target => target.kind === 'town').map(target => target.id),
    ...floors.map(floor => 'tower' + floor)])];
  state.discovered = [...new Set([...state.discovered, ...state.visited])];
  Object.assign(state.tower, {activeFloor:0, highestFloor:71, exploredFloors:floors,
    clearedFloors:floors.filter(floor => floor <= 70), observedFloors:floors.slice(1).filter(floor => floor <= 70),
    hornObserved:true, cats:initialCats(state.id)});
  state.tower.cats.owned = team.map(([species, skill], index) => ({
    id:'s' + String(index + 1).padStart(5, '0'), points:5, minutes:0, fedDay:null, firsts:[],
    stray:{species, skill, sheet:species === 'cat' ? 'cat/StripedVanilla' : 'dog/Collie_01_black_white',
      name:STRAY_NAMES[species][index], temper:STRAY_TEMPERS[0], food:STRAY_FOODS[0].id},
  }));
  state.items['item.ranch.hay'] = 11;
  state.items['item.ranch.truffle'] = 2;
  state.items['item.ranch.duck-feather'] = 4;
  validateRecord(state);
  return state;
}

function depart(state, target = 'bellgate') {
  return ok(startExpedition(state, target, state.tower.cats.owned.map(pet => pet.id))).expedition;
}

function collect(state, targetId, expected) {
  const expedition = depart(state, targetId);
  state.clock = {...state.clock, elapsedMinutes:expedition.readyAt};
  const before = structuredClone(state.items), clock = structuredClone(state.clock), coins = state.field.coins;
  const result = ok(claimExpedition(state, expedition.id));
  const rewardRows = expected.map(([id, count]) => ({id, count}));
  assert.deepEqual(result.rewards, rewardRows);
  assert.equal(new Set(result.rewards.map(reward => reward.id)).size, result.rewards.length, 'each item has one total');
  const delta = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(state.items)])) {
    const count = (state.items[id] ?? 0) - (before[id] ?? 0);
    if (count) delta[id] = count;
  }
  assert.deepEqual(delta, Object.fromEntries(expected), 'receipt quantities match every actual inventory change');
  const target = EXPEDITION_TARGETS.find(row => row.id === targetId);
  const message = '파견 꾸러미 · ' + target.label + ' — ' + expected.map(([id, count]) => NAMES[id] + ' ' + count + '개').join(' · ');
  assert.equal(result.message, message);
  assert.equal(state.tower.yard.log[0], message);
  assert.ok(!message.includes('item.'), 'the player sees Korean names instead of item identifiers');
  assert.equal(ranch(state).expeditions.length, 0);
  assert.deepEqual(state.clock, clock, 'opening the completed parcel does not advance time');
  assert.equal(state.field.coins, coins);
  validateRecord(state);
  return result;
}

test('all nine destinations report Korean reward names and the exact inventory quantities paid', () => {
  for (const target of EXPEDITION_TARGETS) {
    const state = fixture();
    collect(state, target.id, [[target.rewardId, target.rewardCount]]);
  }
});

test('base hay, mixed species and herder bonuses combine once while other traits keep their rewards', () => {
  const state = fixture([['cat','herder'], ['dog','forager'], ['cat','cheese'], ['dog','watch']]);
  const result = collect(state, 'bellgate', [
    ['item.ranch.hay',7], ['item.ranch.truffle',1], ['item.ranch.duck-feather',1],
  ]);
  assert.equal(result.rewards.filter(row => row.id === 'item.ranch.hay').length, 1);
  assert.equal(state.items['item.ranch.hay'], 18);
  assert.ok(!result.rewards.some(row => row.id === 'item.ranch.clover'));
});

test('matching destination and trait items merge without multiplying repeated team traits', () => {
  for (const [target, skill, rewardId] of [
    ['fourways','forager','item.ranch.truffle'],
    ['floodgarden','cheese','item.ranch.duck-feather'],
  ]) {
    const state = fixture([['cat',skill], ['cat',skill]]);
    collect(state, target, [[rewardId,2]]);
  }
});

test('watch adds clover only when no other bonus exists, including before duplicate-item merging', () => {
  collect(fixture([['cat','watch'], ['cat','brooder']]), 'bellgate', [
    ['item.ranch.hay',3], ['item.ranch.clover',1],
  ]);
  collect(fixture([['cat','watch'], ['cat','herder']]), 'bellgate', [['item.ranch.hay',5]]);
});

test('unfinished and duplicate parcel claims leave inventory, expedition and logs unchanged', () => {
  const state = fixture(), expedition = depart(state);
  const denied = () => {
    const before = JSON.stringify(state), result = claimExpedition(state, expedition.id);
    assert.equal(result.ok, false);
    assert.ok(result.reason);
    assert.equal(result.message, undefined);
    assert.equal(result.rewards, undefined);
    assert.equal(JSON.stringify(state), before);
  };
  state.clock = {...state.clock, elapsedMinutes:expedition.readyAt - 1};
  denied();
  state.clock = {...state.clock, elapsedMinutes:expedition.readyAt};
  ok(claimExpedition(state, expedition.id));
  denied();
  validateRecord(reload(state));
});

test('the latest three parcel receipts survive restoration and appear on the crew tab in newest-first order', () => {
  let state = fixture();
  const messages = [];
  state.tower.yard.log = ['이전 목장 기록', '종문성 들녘 파견대가 무사히 돌아와 꾸러미를 내려놓았다.'];
  for (const targetId of ['bellgate','orchardfold','Z01','windmane']) {
    const target = EXPEDITION_TARGETS.find(row => row.id === targetId);
    messages.push(collect(state, targetId, [[target.rewardId,target.rewardCount]]).message);
  }
  const expected = messages.slice(-3).reverse(), log = structuredClone(state.tower.yard.log);
  const before = JSON.stringify(state);
  assert.deepEqual(ranchViewData(state).recentExpeditionRewards, expected);
  assert.equal(JSON.stringify(state), before, 'projecting recent receipts does not rewrite the yard log');
  state = reload(state);
  assert.deepEqual(state.tower.yard.log, log);
  assert.ok(log.includes('이전 목장 기록'));
  assert.deepEqual(ranchViewData(state).recentExpeditionRewards, expected);
  const html = ranchView(state, {sub:'crew'});
  for (const message of expected) assert.ok(html.includes(message));
  assert.ok(html.indexOf(expected[0]) < html.indexOf(expected[1]) && html.indexOf(expected[1]) < html.indexOf(expected[2]));
  assert.ok(!html.includes(messages[0]), 'only three parcel receipts appear');
  for (const sub of ['process','codex']) assert.ok(!ranchView(state, {sub}).includes(expected[0]));
  validateRecord(state);
});

test('old generic logs produce no invented receipts and receipt text is escaped in the UI', () => {
  const state = fixture();
  state.tower.yard.log = ['종문성 들녘 파견대가 무사히 돌아와 꾸러미를 내려놓았다.', '가축에게 건초를 주었다.'];
  assert.deepEqual(ranchViewData(state).recentExpeditionRewards, []);
  const receipt = '파견 꾸러미 · <img src=x onerror=alert(1)> & "들녘" — 건초 3개';
  state.tower.yard.log.unshift(receipt);
  const loaded = reload(state), html = ranchView(loaded, {sub:'crew'});
  assert.deepEqual(ranchViewData(loaded).recentExpeditionRewards, [receipt]);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;들녘&quot;'));
  assert.ok(!html.includes('<img src=x'));
  assert.equal(loaded.tower.yard.log[0], receipt, 'escaping changes presentation only');
  validateRecord(loaded);
});
