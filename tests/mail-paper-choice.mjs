import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {buildFallbackLetter, composeMail, mailState, openMailEntry, syncMailState} from '../dist/game/mail.js';
import {chooseMailStationery} from '../dist/game/mail-paper-choice.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {captureTurnDomain, recordTurnCheckpoint, rewindToBeforeTurn, turnRewindTarget} from '../dist/game/turn-rewind.js';
import {bookPageFour} from '../dist/ui/climber-book-mail.js';
import {seedTrust} from './support/mail-trust.mjs';

const from = '남라온';
const basic = {from, fromKind:'fixed', kind:'greeting', topicId:'daily_episode'};
const batch = (record, changes = {}, state = {}) => {
  const affinities = new Map([[from, record]]);
  return Array.from({length:200}, (_, i) =>
    chooseMailStationery(state, {...basic, ...changes, id:'letter-' + i}, affinities));
};
const used = list => list.filter(id => id !== 'plain').length;

test('신뢰와 편지 내용에 따라 고급 편지를 더 자주 쓰되 가까운 사이도 항상 쓰지는 않는다', () => {
  const close = {trust:95, score:0};
  const daily = batch(close);
  const event = batch(close, {kind:'event'});
  const romantic = batch({...close, confirmed:'연인'}, {kind:'event'});
  assert.deepEqual(daily, batch(close));
  assert.deepEqual(daily, batch({score:95}));
  assert.ok(used(batch({trust:0, score:95})) < used(daily));
  assert.ok(used(daily) < used(batch(close, {topicId:'memory_spark'})));
  assert.ok(used(daily) < used(batch(close, {kind:'reply', appointment:{status:'confirmed'}})));
  assert.ok(used(daily) < used(event) && used(event) < used(romantic));
  assert.ok(used(romantic) < romantic.length);
  assert.equal(used(batch(close, {kind:'event', cause:'conflict:남라온:1'})), 0);
  assert.equal(used(batch(close, {fromKind:'institution'})), 0);
});

test('기본 발신지, 동행지, 고향과 탑 안의 상황에 맞춰 종이를 고른다', () => {
  const check = (changes, expected, state) => {
    const papers = batch({trust:95}, {...changes, kind:'event'}, state);
    assert.deepEqual(new Set(papers), new Set(['plain', expected]));
  };
  check({}, 'bellgate');
  check({fromPlaceId:'floodgarden', travellingTogether:true}, 'floodgarden');
  check({fromPlaceId:'yarna', travellingTogether:true}, 'yarna');
  check({cause:'home_event:남라온:cloudanchor'}, 'cloudanchor');
  check({from:'마고', fromKind:'special'}, 'tower0');
  check({from:'미리암'}, 'bellgate');
  check({from:'미리암'}, 'promisehold', {log:[{role:'system', cityEvent:'canaan-invitation'}]});
});

test('답장을 예약할 때 고른 종이는 신뢰 변경, 백업, 개봉, 다시 쓰기와 되감기에도 유지되고 받는 이에게 청구되지 않는다', () => {
  const state = createGame({name:'미라'}, {firstMeeting:from, travelTogether:false});
  // 같은 편지 ID로 신뢰 90이면 고급 종이, 0이면 일반 종이를 고르는 표본.
  state.id = '00000000-0000-4000-8000-000000000008';
  seedTrust(state, from, 90);
  const {entry} = composeMail(state, {to:from, toKind:'fixed', text:'저녁마다 가로등을 켜는 사람이 언제 오는지 궁금해.'});
  const coins = state.field.coins;
  state.clock.elapsedMinutes = entry.arriveAt;
  syncMailState(state);
  const letter = mailState(state).inbox.find(m => m.replyToOutboxId === entry.id);
  assert.equal(letter.stationery, 'bellgate');
  assert.equal(letter.stationeryFee, 1);
  state.clock.elapsedMinutes = letter.arriveAt;
  seedTrust(state, from, 0);
  const loaded = importGameBackup(exportGameBackup(state));
  syncMailState(loaded);
  const reply = () => mailState(loaded).inbox.find(m => m.id === letter.id);
  assert.equal(chooseMailStationery(loaded, reply()), 'plain');
  assert.equal(reply().stationery, 'bellgate');
  const before = captureTurnDomain(loaded);
  loaded.turn++;
  loaded.log.push({id:crypto.randomUUID(), role:'player', place:loaded.place, turn:loaded.turn, text:'잠시 주변을 본다.'});
  loaded.log.push({id:crypto.randomUUID(), role:'gm', place:loaded.place, turn:loaded.turn, text:'조용한 오후다.'});
  const body = buildFallbackLetter(loaded, reply());
  openMailEntry(loaded, letter.id, body);
  openMailEntry(loaded, letter.id, body, {isRewrite:true});
  assert.equal(reply().stationery, 'bellgate');
  const html = bookPageFour(loaded, {mailUI:{selectedId:letter.id}});
  assert.match(html, /data-stationery="bellgate"/u);
  assert.match(html, /data-hand="round"/u);
  assert.equal(loaded.field.coins, coins);
  recordTurnCheckpoint(loaded, before, loaded.turn);
  rewindToBeforeTurn(loaded, turnRewindTarget(loaded, loaded.turn));
  assert.equal(reply().openedAt, null);
  assert.equal(reply().stationery, 'bellgate');
  assert.equal(loaded.field.coins, coins);
});
