import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {initialGate} from '../dist/game/gate-notes-data.js';
import {nextGateMorningAt, setPorchProp, setPorchTea, settleGateNotes} from '../dist/game/gate-notes.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {createPorchArrivalTracker} from '../dist/ui/porch-sfx.js';
import {createSfx, SFX_CATALOG} from '../dist/ui/sfx.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function stateAtPorch() {
  const state = createGame({name: '노크 검수'});
  state.id = 'porch-p2-slot';
  state.place = 'tower0';
  state.partyMembers = [];
  state.clock = {startDate: '2026-12-11', elapsedMinutes: 0};
  state.tower.clearedFloors = Array.from({length: 23}, (_, n) => n);
  state.tower.yard.gate = initialGate();
  for (const person of ['편도아', '권파도', '하늘', '원새벽', '위새봄']) {
    state.log.push({id: `meet-${person}`, role: 'companion', place: 'bellgate', turn: 0, speaker: person, text: '안녕.'});
  }
  return state;
}

const gate = state => state.tower.yard.gate;
const guest = (person = '편도아', arrivedSlot = '1:1', extra = {}) => ({person, arrivedSlot, done: {}, ...extra});
const visit = (at = 60) => ({step: 3, at, visitUntil: 8});

function fakeAudioContext() {
  const starts = [], stops = [], gains = [];
  const param = (value = 0) => ({
    value,
    setValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    linearRampToValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    exponentialRampToValueAtTime(next) { assert.ok(Number.isFinite(next) && next > 0); this.value = next; },
    setTargetAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
  });
  const source = kind => ({
    type: 'sine', frequency: param(440), buffer: null, connect() {},
    start(time) { starts.push({kind, time}); }, stop(time) { stops.push(time); },
  });
  return {
    state: 'running', sampleRate: 44100, currentTime: 2, destination: {}, starts, stops, gains,
    createGain() { const gain = param(1); gains.push(gain); return {gain, connect() {}}; },
    createDynamicsCompressor: () => ({threshold: param(), knee: param(), ratio: param(1), attack: param(), release: param(), connect() {}}),
    createConvolver: () => ({buffer: null, connect() {}}),
    createBiquadFilter: () => ({type: 'lowpass', frequency: param(1000), Q: param(1), connect() {}}),
    createOscillator: () => source('tone'),
    createBufferSource: () => source('noise'),
    createBuffer: (_channels, length, rate) => ({duration: length / rate, getChannelData: () => new Float32Array(length)}),
  };
}

test('노크는 짧은 세 타격으로 합성되고 효과음 음량·끄기와 설정 미리듣기를 따른다', () => {
  assert.ok(SFX_CATALOG.some(sound => sound.id === 'porchKnock'));
  const ctx = fakeAudioContext();
  const sfx = createSfx({storage: null, createContext: () => ctx});
  assert.equal(sfx.play('porchKnock'), true);
  const hits = [...new Set(ctx.starts.map(source => source.time))];
  assert.equal(hits.length, 3, '세 번의 분리된 노크 타격');
  for (const time of hits) {
    assert.ok(ctx.starts.some(source => source.time === time && source.kind === 'tone'), '목재 울림');
    assert.ok(ctx.starts.some(source => source.time === time && source.kind === 'noise'), '손마디 타격');
  }
  assert.ok(hits.every((time, i) => !i || time - hits[i - 1] >= 0.1));
  assert.ok(Math.max(...ctx.stops) - ctx.currentTime < 1, '짧은 알림음');
  const normalGain = ctx.gains[0].value;
  sfx.setVolume(0.2);
  assert.ok(ctx.gains[0].value > 0 && ctx.gains[0].value < normalGain);
  const count = ctx.starts.length;
  sfx.setEnabled(false);
  assert.equal(sfx.play('porchKnock'), false);
  sfx.setEnabled(true);
  sfx.setVolume(0);
  assert.equal(sfx.play('porchKnock'), false);
  assert.equal(ctx.starts.length, count, '무음일 때 새 소리를 합성하지 않는다');
  assert.match(gameSettingsView({state: stateAtPorch()}), /data-act="test-sfx" data-id="porchKnock"/);
});

test('동시에 온 손님은 한 번 알리고 화면 갱신·다과·대화로는 반복하지 않는다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  assert.equal(arrived(state), false);
  gate(state).guests = [guest(), guest('권파도')];
  const unchanged = structuredClone(state);
  assert.equal(arrived(state), true);
  assert.deepEqual(state, unchanged, '도착 감지가 저장 데이터를 바꾸지 않는다');
  gate(state).guests[0].done = {share: {item: '꿀 케이크'}, talk: true};
  assert.equal(arrived(structuredClone(state)), false);
  gate(state).guests.reverse();
  assert.equal(arrived(state), false);
  gate(state).guests = [guest('편도아', '4:1')];
  assert.equal(arrived(state), true, '같은 인물의 다음 방문은 다시 알린다');
});

for (const [name, arrive] of [
  ['귀한 손님 마고', state => gate(state).guests.push(guest('마고', '1:1', {rare: true}))],
  ['단골 손님', state => gate(state).guests.push(guest('편도아', '1:1', {close: true}))],
  ['잠깐 들른 손님', state => gate(state).guests.push(guest('권파도', '1:1', {dropIn: true, leaveAt: 150}))],
  ['쪽지 답례 뒤 약속한 손님', state => { gate(state).steps['편도아'] = visit(); }],
]) {
  test(`${name}도 새로 도착하면 한 번 노크한다`, () => {
    const state = stateAtPorch(), arrived = createPorchArrivalTracker();
    arrived(state);
    arrive(state);
    assert.equal(arrived(state), true);
    assert.equal(arrived(state), false);
  });
}

test('저장 열기·다른 저장 전환·되돌리기는 기존 손님에게 노크하지 않는다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  gate(state).guests = [guest()];
  gate(state).steps['권파도'] = visit();
  assert.equal(arrived(state), false);
  const other = structuredClone(state);
  other.id = 'another-slot';
  other.turn = 8;
  other.clock.elapsedMinutes = 100;
  gate(other).guests = [guest('마고', '3:1', {rare: true})];
  assert.equal(arrived(other), false);
  assert.equal(arrived(state), false);
  state.turn = 2;
  state.clock.elapsedMinutes = 60;
  gate(state).guests = [guest('마고', '1:2', {rare: true})];
  assert.equal(arrived(state), true);
  state.turn = 0;
  state.clock.elapsedMinutes = 0;
  gate(state).guests = [guest()];
  assert.equal(arrived(state), false);
  assert.equal(arrived(state), false);
  assert.equal(arrived(null), false);
  assert.equal(arrived(state), false);
});

test('부재중 흔적과 외출 중 대기한 손님은 귀가해도 뒤늦게 울리지 않는다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  arrived(state);
  state.place = 'tower3';
  gate(state).traces.push({person: '편도아', ate: '꿀 케이크', day: 1, slot: 1});
  gate(state).steps['권파도'] = visit();
  assert.equal(arrived(state), false);
  state.place = 'tower0';
  assert.equal(arrived(state), false);
  gate(state).guests.push(guest('마고', '1:2', {rare: true}));
  assert.equal(arrived(state), true);
});

test('진행 중인 턴의 도착은 완료 후 울리고 취소하면 울리지 않는다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  arrived(state);
  const before = structuredClone(state);
  state.pendingReply = {id: 'turn-1', turn: 1};
  gate(state).guests = [guest()];
  assert.equal(arrived(state), false);
  assert.equal(arrived(before), false, '취소된 방문');
  assert.equal(arrived(state), false);
  delete state.pendingReply;
  assert.equal(arrived(state), true, '완료된 방문');
  assert.equal(arrived(state), false);
});

test('동행 중인 인물의 방문 대기는 실제 손님으로 알리지 않는다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  arrived(state);
  state.partyMembers = ['편도아'];
  gate(state).steps['편도아'] = visit();
  assert.equal(arrived(state), false);
  state.partyMembers = [];
  assert.equal(arrived(state), false);
});

test('실제 시간대 정산과 아침 약속 방문을 도착 감지에 연결한다', () => {
  const state = stateAtPorch(), arrived = createPorchArrivalTracker();
  settleGateNotes(state);
  const tea = kitchenDishById.get('kitchen.chamomile').itemIds[0];
  state.items[tea] = 3;
  state.items['item.gift.honey-cake'] = 2;
  setPorchTea(state, tea);
  setPorchTea(state, 'item.gift.honey-cake');
  for (const prop of ['porch-books', 'porch-flower', 'porch-lantern']) setPorchProp(state, prop);
  assert.equal(arrived(state), false);
  state.clock.elapsedMinutes += 60;
  const result = settleGateNotes(state);
  assert.ok(result?.teaArrivals.length);
  assert.equal(arrived(state), true);
  settleGateNotes(state);
  assert.equal(arrived(state), false);

  const promised = stateAtPorch(), promisedArrived = createPorchArrivalTracker();
  settleGateNotes(promised);
  gate(promised).settings.frequency = 'off';
  gate(promised).steps['편도아'] = {step: 2, at: 0, replyDay: 1};
  promisedArrived(promised);
  promised.clock.elapsedMinutes = nextGateMorningAt(promised);
  assert.ok(settleGateNotes(promised)?.arrivals.includes('편도아'));
  assert.equal(promisedArrived(promised), true);
  assert.equal(promisedArrived(promised), false);
});
