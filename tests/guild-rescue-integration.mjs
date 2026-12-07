import assert from 'node:assert/strict';
import {test} from 'node:test';
import {IDBFactory, IDBKeyRange} from 'fake-indexeddb';
import {createGame, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {initialGuild, guildRescueBoard} from '../dist/game/guild.js';
import {rescueCoins} from '../dist/game/guild-data.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {openGameStore} from '../dist/game/game-store.js';
import {captureTurnDomain, recordTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {fieldView} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {guildSceneBanners} from '../dist/ui/guild.js';

const victim = '모아린';
const ledger = '서기가 장부를 펼쳤다. 기록에는 ‘모아린, 광석 감정사’라는 이름이 있었다.';
const found = '모아린의 얼굴과 어깨가 드러났다. 몸은 아직 틈에 끼어 있었다.';
const carry = '모아린을 틈 밖의 안전한 자리로 옮겼다.';
const handoff = '모아린을 구난소 의료진에게 인계했다.';
function fixture() {
  const s = createGame({name:'구조 통합 시험', sheet:{level:'30'}});
  s.ui.rpFocus = true;
  s.tower.exploredFloors = Array.from({length:41}, (_, i) => i);
  s.tower.clearedFloors = [...s.tower.exploredFloors];
  s.tower.observedFloors = s.tower.exploredFloors.slice(1);
  s.tower.highestFloor = 40;
  s.tower.hornObserved = true;
  for (const place of ['sailport', ...s.tower.exploredFloors.map(i => 'tower'+i)]) {
    for (const list of [s.visited, s.discovered]) if (!list.includes(place)) list.push(place);
  }
  s.field.guild = initialGuild();
  s.field.guild.rescue = {enrolled:true, anchorDay:1, seenPin:null, active:{
    id:'grs.1', kind:'crevice', floor:38, partner:'남라온', solo:false, branch:'redforge', handoff:'infirmary', acceptedDay:1,
    person:{name:victim, origin:'charwood', job:'광석 감정사', habit:'날씨를 이야기한다'},
  }};
  setLocation(s, 'sailport');
  s.tower.district = 'sailport.guild';
  s.log.push({id:'accepted', role:'system', turn:s.turn, place:'sailport', text:'구조 의뢰를 받았다.',
    fieldAction:'guild-rescue-accept', guildRescue:{id:'grs.1', step:0, accepted:true, floor:38, kind:'crevice'}});
  validateRecord(s);
  return s;
}
function historical(s, gm, place = s.place) {
  const before = captureTurnDomain(s);
  s.turn++;
  setLocation(s, place);
  const id = 'old-player-'+s.turn;
  s.log.push({id, role:'player', turn:s.turn, place, text:'구조를 이어간다.'},
    {id:'old-gm-'+s.turn, role:'gm', turn:s.turn, place, text:gm, source:'ai', replyTo:id});
  recordTurnCheckpoint(s, before, s.turn);
}
function reply(s, gm, extras = {}) {
  advanceScene(s, {kind:'act', expectedTurn:s.turn, text:'구조를 이어간다.'}, true);
  const request = buildSceneRequest(s, s.pendingReply.id);
  finishScene(s, s.pendingReply.id, {provider:'test', model:'test', text:JSON.stringify({scene:[{gm}], ...extras})});
  validateRecord(s);
  return request;
}

test('기존 세이브의 장부/발견을 복구하고 배너와 다음 목적지를 함께 갱신한다', () => {
  const s = fixture();
  assert.equal(guildRescueBoard(s).active.branch, 'sailport');
  historical(s, ledger);
  historical(s, found, 'tower38');
  const original = structuredClone(s.log), resources = structuredClone({coins:s.field.coins, items:s.items, clock:s.clock});
  restoreRecord(s);
  const view = guildRescueBoard(s).active;
  assert.equal(view.nextStep, 3);
  assert.equal(view.here, true);
  assert.match(view.where, /38층/u);
  assert.doesNotMatch(view.where, /노을쇠/u);
  assert.match(guildSceneBanners(s), /다음.*데려오기/u);
  assert.deepEqual(s.log.slice(0, original.length), original);
  assert.deepEqual({coins:s.field.coins, items:s.items, clock:s.clock}, resources);
  const count = s.log.length;
  restoreRecord(s);
  assert.equal(s.log.length, count);
  validateRecord(s);
});

test('오래된 분할 저장의 봉인 페이지를 바꾸지 않고 복구 결과를 저장/재로드한다', async t => {
  for (const [name, value] of Object.entries({indexedDB:new IDBFactory(), IDBKeyRange})) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable:true, writable:true, value});
    t.after(() => descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete globalThis[name]);
  }
  const store = await openGameStore();
  t.after(() => store.close());
  const s = fixture();
  historical(s, ledger);
  for (let i=0; i<55; i++) s.log.push({id:'padding-'+i, role:'system', turn:s.turn, place:s.place, text:'기록을 보관했다.'});
  historical(s, found, 'tower38');
  const original = structuredClone(s.log);
  await store.save(s);
  const loaded = await store.load();
  assert.equal(guildRescueBoard(loaded).active.nextStep, 3);
  assert.deepEqual(loaded.log.slice(0, original.length), original);
  await store.save(loaded);
  const again = await store.load();
  assert.deepEqual(again.log, loaded.log);
  assert.equal(guildRescueBoard(again).active.nextStep, 3);
});

test('발견 턴 되돌리기는 발견만 취소하고 앞선 장부 확인은 재복구한다', () => {
  const s = fixture();
  historical(s, ledger);
  historical(s, found, 'tower38');
  restoreRecord(s);
  rewindToBeforeTurn(s, turnRewindTarget(s, 2));
  assert.equal(guildRescueBoard(s).active.nextStep, 2);
  assert.ok(s.log.every(line => line.turn <= 1));
  assert.ok(!s.log.some(line => line.guildRescue?.step === 2));
  restoreRecord(s);
  assert.equal(guildRescueBoard(s).active.nextStep, 2);
});

test('실제 응답 처리로 장부부터 인계까지 진행하고 모델의 별도 보상은 중복 지급하지 않는다', () => {
  const s = fixture(), coins = s.field.coins;
  const request = reply(s, ledger);
  assert.match(request.system, /questUpdates/u);
  assert.equal(guildRescueBoard(s).active.nextStep, 2);
  setLocation(s, 'tower38');
  reply(s, found);
  assert.equal(guildRescueBoard(s).active.nextStep, 3);
  reply(s, carry);
  assert.equal(guildRescueBoard(s).active.nextStep, 4);
  setLocation(s, 'tower0');
  const gm = handoff + ' 당번이 구조 수당 500동과 증표를 건넸다.';
  reply(s, gm, {
    questUpdates:[{questId:'grs.1', action:'complete', evidence:handoff}],
    coinUpdates:[{action:'gain', amount:500, reason:'구조 수당', evidence:gm}],
    itemUpdates:[{action:'add', name:'중복 구조 증표', quantity:1, category:'기념품', description:'중복 보상', evidence:gm}],
  });
  assert.equal(s.field.coins-coins, rescueCoins(38));
  assert.equal(earnedXp(s)-earnedXp({...s, log:s.log.filter(line => line.guildRescue?.step !== 4)}), 100);
  assert.equal(s.field.guild.rescue.active, null);
  assert.ok(!fieldView(s).bag.some(item => item.name === '중복 구조 증표'));
  restoreRecord(s);
  assert.equal(s.field.coins-coins, rescueCoins(38));
  assert.equal(s.log.filter(line => line.guildRescue?.step === 4).length, 1);
});

test('구버전 응답 대기 중 불러온 의뢰도 응답 완료 후 이전 장면을 복구한다', () => {
  const s = fixture();
  historical(s, ledger);
  historical(s, found, 'tower38');
  advanceScene(s, {kind:'act', expectedTurn:s.turn, text:'주변을 살핀다.'}, true);
  restoreRecord(s);
  assert.equal(guildRescueBoard(s).active.nextStep, 1);
  finishScene(s, s.pendingReply.id, {provider:'test', model:'test', text:JSON.stringify({scene:[{gm:'틈 주변의 돌들이 젖어 있었다.'}]})});
  assert.equal(guildRescueBoard(s).active.nextStep, 3);
  assert.equal(s.completedScene, undefined);
  validateRecord(s);
});
