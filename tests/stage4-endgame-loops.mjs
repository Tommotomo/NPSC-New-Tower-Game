import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {placeById} from '../dist/game/data.js';
import {settleHomeCity} from '../dist/game/home-city.js';
import {
  dailyMarketPulse,
  ENTERPRISE_OPEN_COST,
  ENTERPRISE_UPGRADE_COSTS,
  enterpriseSceneRule,
  enterpriseView,
  isMarketSurgeTown,
} from '../dist/game/home-enterprise.js';
import {
  activeAnomalyHere,
  dailyTowerAnomalies,
  towerAnomalySceneRule,
  towerAnomalyView,
} from '../dist/game/tower-anomalies.js';
import {worldEventsPrompt, worldEventsView} from '../dist/game/world-events.js';
import {newsPopupContents} from '../dist/ui/world-events.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

function warp(state, place) {
  state.place = place;
  if (!state.discovered.includes(place)) state.discovered.push(place);
  if (!state.visited.includes(place)) state.visited.push(place);
  state.tower.activeFloor = placeById[place]?.towerFloor ?? null;
}

function runDiscovery(state, id) {
  const before = state.log.length;
  advanceScene(state, {kind: 'discover', discovery: id, expectedTurn: state.turn}, false);
  return state.log.slice(before);
}

function wevAct(state, type, id, role) {
  return performFieldAction(state, {type, id, role, expectedRevision: state.field.revision});
}

test('home enterprise supports opening, daily work perks, Lv.1->3 upgrades, notebook & save validation', () => {
  const s = createGame({name: '장인손'});
  assert.equal(s.field.enterprise, undefined);
  assert.equal(enterpriseView(s).enterprise, null);
  assert.equal(enterpriseSceneRule(s), null);

  // Settle home city in bellgate
  s.field.coins = 200;
  settleHomeCity(s, 'bellgate');
  warp(s, 'bellgate');

  // Open actions appear for all 4 enterprise kinds
  const openIds = cityActions(s).map(a => a.id).filter(id => id.startsWith('enterprise:open:'));
  assert.equal(openIds.length, 4);

  // Insufficient funds blocks opening
  s.field.coins = ENTERPRISE_OPEN_COST - 1;
  assert.throws(() => runDiscovery(s, 'enterprise:open:workshop'), /개업 자금/);

  // Open workshop
  s.field.coins = 300;
  runDiscovery(s, 'enterprise:open:workshop');
  assert.equal(s.field.enterprise.kind, 'workshop');
  assert.equal(s.field.enterprise.level, 1);
  assert.equal(s.field.coins, 300 - ENTERPRISE_OPEN_COST);
  assert.match(enterpriseSceneRule(s), /작은 작업대/);

  // Daily work grants coins + XP + clears gear wear, locked until next day
  s.tower.npcTrail = {wet: 0, wind: 0, fatigue: 0, wear: {weapon: 2, armor: 1}, lining: null, brace: null, environmentFloor: null};
  const xpBefore = s.career.bonusXp;
  const coinsBefore = s.field.coins;
  runDiscovery(s, 'enterprise:work:workshop');
  assert.equal(s.field.coins, coinsBefore + 12);
  assert.equal(s.career.bonusXp, xpBefore + 45);
  assert.equal(s.tower.npcTrail.wear.weapon, 0);
  assert.equal(s.tower.npcTrail.wear.armor, 0);
  assert.equal(cityActions(s).some(a => a.id === 'enterprise:work:workshop'), false);

  // Upgrade to Lv.2 blocked until 3 operations
  assert.throws(() => runDiscovery(s, 'enterprise:upgrade:2'), /영업 실적 3회/);

  // Work 2 more days -> total 3 operations -> upgrade to Lv.2
  for (let i = 0; i < 2; i++) {
    advanceWorldClock(s, 1440);
    runDiscovery(s, 'enterprise:work:workshop');
  }
  assert.equal(s.field.enterprise.operations, 3);
  const coinsPreUp2 = s.field.coins;
  runDiscovery(s, 'enterprise:upgrade:2');
  assert.equal(s.field.enterprise.level, 2);
  assert.equal(s.field.coins, coinsPreUp2 - ENTERPRISE_UPGRADE_COSTS[2]);

  // Work 5 more days -> total 8 operations -> upgrade to Lv.3
  for (let i = 0; i < 5; i++) {
    advanceWorldClock(s, 1440);
    runDiscovery(s, 'enterprise:work:workshop');
  }
  assert.equal(s.field.enterprise.operations, 8);
  runDiscovery(s, 'enterprise:upgrade:3');
  assert.equal(s.field.enterprise.level, 3);

  // Notebook shows enterprise info & save round-trip validates
  const html = renderStatusNotebook(s, 'status');
  assert.match(html, /도시의 명품 공방/);
  assert.match(html, /거처 운영/);
  validateRecord(s);
  const restored = restoreRecord(structuredClone(s));
  assert.equal(restored.field.enterprise.level, 3);

  // Clinic cleanses environmental fatigue/wet/wind and Depot surfaces market pulse
  const c = createGame({name: '의원손'});
  c.field.coins = 100;
  settleHomeCity(c, 'bellgate');
  warp(c, 'bellgate');
  runDiscovery(c, 'enterprise:open:clinic');
  c.tower.npcTrail = {wet: 2, wind: 2, fatigue: 3, wear: {}, lining: null, brace: null, environmentFloor: null};
  runDiscovery(c, 'enterprise:work:clinic');
  assert.equal(c.tower.npcTrail.fatigue, 0);
  assert.equal(c.tower.npcTrail.wet, 0);
  assert.equal(c.tower.npcTrail.wind, 0);
  validateRecord(c);

  const d = createGame({name: '상단손'});
  d.field.coins = 100;
  settleHomeCity(d, 'bellgate');
  warp(d, 'bellgate');
  runDiscovery(d, 'enterprise:open:depot');
  assert.match(enterpriseSceneRule(d), /특산 시세 급등 도시/);
  assert.match(renderStatusNotebook(d, 'status'), /오늘 특산 급등\(\+30%\)/);
  validateRecord(d);
});

test('daily market surge boosts cross-town specialty sell prices by +30% in surge towns only', () => {
  const s = createGame({name: '교역손'});
  s.id = 'market-surge-test';
  const pulse = dailyMarketPulse(s);
  assert.equal(pulse.towns.length, 2);
  assert.notEqual(pulse.towns[0], pulse.towns[1]);

  // Pick a surge town that is NOT bellgate (origin of item.town.trade-malt)
  const surgeTown = pulse.towns.find(t => t !== 'bellgate') || pulse.towns[0];
  const itemId = surgeTown === 'bellgate' ? 'item.town.trade-cider' : 'item.town.trade-malt';
  s.items[itemId] = 2;

  // Check price in surge town
  warp(s, surgeTown);
  assert.equal(isMarketSurgeTown(s, surgeTown), true);
  const surgeOffer = fieldView(s, {mode: 'sell', itemId}).sellOffers.find(o => o.id === itemId);
  assert.equal(surgeOffer.specialtyBonus, true);
  assert.equal(surgeOffer.marketSurge, true);

  // Advance days until the same town is NOT a surge town and compare
  let normalOffer = null;
  for (let i = 0; i < 20; i++) {
    advanceWorldClock(s, 1440);
    if (!isMarketSurgeTown(s, surgeTown)) {
      normalOffer = fieldView(s, {mode: 'sell', itemId}).sellOffers.find(o => o.id === itemId);
      break;
    }
  }
  assert.ok(normalOffer, 'expected a non-surge day within 20 days');
  assert.equal(normalOffer.specialtyBonus, true);
  assert.equal(normalOffer.marketSurge, undefined);
  assert.ok(surgeOffer.price > normalOffer.price, `surge ${surgeOffer.price} should exceed normal ${normalOffer.price}`);

  // Origin town never gets market surge on its own specialty
  const origin = itemId === 'item.town.trade-malt' ? 'bellgate' : 'orchardfold';
  for (let i = 0; i < 30; i++) {
    if (isMarketSurgeTown(s, origin)) break;
    advanceWorldClock(s, 1440);
  }
  warp(s, origin);
  const originOffer = fieldView(s, {mode: 'sell', itemId}).sellOffers.find(o => o.id === itemId);
  assert.equal(originOffer.specialtyBonus, false);
  assert.equal(originOffer.marketSurge, undefined);
});

test('chained world events reliably spawn Act 2 & Act 3 follow-ups and award chain completion bonuses', () => {
  const s = createGame({name: '연쇄손'});
  s.id = 'stage4-chain-saga';
  wevAct(s, 'wev-setting', 'paused:1');

  // Resolve Act 1 using its free ending (proves even fallback-mapped endings chain!)
  const act1 = worldEventsView(s).open.find(e => !e.seasonal);
  assert.ok(act1);
  assert.equal(act1.chainAct, 1);
  warp(s, act1.place);
  wevAct(s, 'wev-accept', act1.id, act1.roles[0].id);
  wevAct(s, 'wev-step', act1.id);
  const free1 = worldEventsView(s).accepted.find(e => e.id === act1.id).endings.find(e => e.free);
  wevAct(s, 'wev-step', act1.id, free1.id);

  // Advance until Act 2 arrives
  let act2 = null;
  for (let i = 0; i < 15 && !act2; i++) {
    advanceWorldClock(s, 1440);
    act2 = worldEventsView(s).open.find(e => !e.seasonal && e.follows?.id === act1.id);
  }
  assert.ok(act2, 'Act 2 chained follow-up should arrive within a few cadence ticks');
  assert.equal(act2.chainAct, 2);
  assert.equal(act2.follows.title, act1.title);
  assert.match(newsPopupContents(s), /앞선 일 · 연쇄 2막/);

  // Accept & resolve Act 2 -> verify Act 2 bonus coins (+8) and XP (+35)
  warp(s, act2.place);
  wevAct(s, 'wev-accept', act2.id, act2.roles[0].id);
  assert.match(worldEventsPrompt(s).worldEvents[0].follows, /연쇄 2막/);
  wevAct(s, 'wev-step', act2.id);
  const coinsBefore2 = s.field.coins;
  const bonusXpBefore2 = s.career.bonusXp;
  const free2 = worldEventsView(s).accepted.find(e => e.id === act2.id).endings.find(e => e.free);
  const msg2 = wevAct(s, 'wev-step', act2.id, free2.id);
  assert.match(msg2, /연쇄 2막 완결 보너스/);
  assert.equal(s.field.coins - coinsBefore2, act2.reward.coins + 8);
  assert.equal(s.career.bonusXp - bonusXpBefore2, 35);
  assert.equal(s.log.at(-1).worldEvent.chainAct, 2);

  // Advance until Act 3 arrives and verify scaled bonus (+16 coins, +70 XP)
  let act3 = null;
  for (let i = 0; i < 15 && !act3; i++) {
    advanceWorldClock(s, 1440);
    act3 = worldEventsView(s).open.find(e => !e.seasonal && e.follows?.id === act2.id);
  }
  assert.ok(act3, 'Act 3 chained follow-up should arrive after Act 2');
  assert.equal(act3.chainAct, 3);
  warp(s, act3.place);
  wevAct(s, 'wev-accept', act3.id, act3.roles[0].id);
  wevAct(s, 'wev-step', act3.id);
  const coinsBefore3 = s.field.coins;
  const bonusXpBefore3 = s.career.bonusXp;
  const free3 = worldEventsView(s).accepted.find(e => e.id === act3.id).endings.find(e => e.free);
  const msg3 = wevAct(s, 'wev-step', act3.id, free3.id);
  assert.match(msg3, /연쇄 3막 완결 보너스/);
  assert.equal(s.field.coins - coinsBefore3, act3.reward.coins + 16);
  assert.equal(s.career.bonusXp - bonusXpBefore3, 70);
  validateRecord(s);
});

test('daily tower anomalies spawn on cleared floors, reward completion once per day, and validate cleanly', () => {
  const s = createGame({name: '변이손'});
  s.id = 'stage4-anomaly-slot';
  assert.equal(dailyTowerAnomalies(s).length, 0);
  assert.equal(towerAnomalyView(s), null);

  // Populate cleared floors 0..5 with valid tower invariants -> 2 anomalies spawn
  s.tower.exploredFloors = [0, 1, 2, 3, 4, 5];
  s.tower.clearedFloors = [0, 1, 2, 3, 4, 5];
  s.tower.observedFloors = [1, 2, 3, 4, 5];
  s.tower.highestFloor = 5;
  s.tower.hornObserved = true;
  for (const f of [0, 1, 2, 3, 4, 5]) {
    const pid = 'tower' + f;
    if (!s.discovered.includes(pid)) s.discovered.push(pid);
    if (!s.visited.includes(pid)) s.visited.push(pid);
  }
  const anomalies = dailyTowerAnomalies(s);
  assert.equal(anomalies.length, 2);
  assert.notEqual(anomalies[0].floor, anomalies[1].floor);
  assert.equal(towerAnomalyView(s).open.length, 2);

  // Notebook displays today's anomalies
  const htmlBefore = renderStatusNotebook(s, 'status');
  assert.match(htmlBefore, /오늘의 탑 변이/);
  assert.match(htmlBefore, new RegExp(`${anomalies[0].floor}층`));

  // Visit the first anomaly floor -> action & AI rule activate
  const target = anomalies[0];
  warp(s, target.place);
  assert.equal(activeAnomalyHere(s)?.floor, target.floor);
  assert.match(towerAnomalySceneRule(s), new RegExp(`${target.floor}층`));
  const action = cityActions(s).find(a => a.id.startsWith(`anomaly:${target.day}:f${target.floor}:`));
  assert.ok(action, 'anomaly discovery action should appear on the anomaly floor');

  // Complete the anomaly -> coins + bonusXp awarded, locked for the rest of today
  const coinsBefore = s.field.coins;
  const xpBefore = s.career.bonusXp;
  runDiscovery(s, action.id);
  assert.equal(s.field.coins, coinsBefore + target.coins);
  assert.equal(s.career.bonusXp, xpBefore + target.xp);
  assert.equal(s.field.anomalies.totalCleared, 1);
  assert.equal(activeAnomalyHere(s), null);
  assert.equal(cityActions(s).some(a => a.id.startsWith('anomaly:')), false);
  assert.equal(towerAnomalyView(s).open.length, 1);

  // Save validation & round-trip
  validateRecord(s);
  const restored = restoreRecord(structuredClone(s));
  assert.equal(restored.field.anomalies.totalCleared, 1);

  // Next day spawns fresh anomalies
  advanceWorldClock(s, 1440);
  const tomorrow = dailyTowerAnomalies(s);
  assert.equal(tomorrow.length, 2);
  assert.equal(tomorrow.every(a => !a.cleared), true);
});
