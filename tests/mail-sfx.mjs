import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {createSfx, SFX_CATALOG} from '../dist/ui/sfx.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function fakeAudioContext() {
  let oscCount = 0;
  let noiseCount = 0;
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    linearRampToValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    exponentialRampToValueAtTime(next) { assert.ok(Number.isFinite(next) && next > 0); this.value = next; },
    setTargetAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
  });
  return {
    state: 'running',
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    stats: () => ({oscCount, noiseCount}),
    resume: async () => {},
    createGain: () => ({gain: param(1), connect() {}}),
    createDynamicsCompressor: () => ({threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0), connect() {}}),
    createWaveShaper: () => ({curve: null, oversample: 'none', connect() {}}),
    createConvolver: () => ({buffer: null, connect() {}}),
    createBiquadFilter: () => ({type: 'lowpass', frequency: param(1000), Q: param(1), connect() {}}),
    createOscillator: () => { oscCount++; return {type: 'sine', frequency: param(440), connect() {}, start() {}, stop() {}}; },
    createBuffer: (_c, length, sampleRate) => ({duration: length / sampleRate, getChannelData: () => new Float32Array(length)}),
    createBufferSource: () => { noiseCount++; return {buffer: null, connect() {}, start() {}, stop() {}}; },
  };
}

test('편지 도착음과 편지 펼침음이 목록에 있고 소리를 내며 설정에서 미리 들을 수 있다', () => {
  const ids = ['letterArrive', 'letterOpen'];
  const catalogIds = new Set(SFX_CATALOG.map(entry => entry.id));
  for (const id of ids) assert.ok(catalogIds.has(id), `missing ${id} in SFX_CATALOG`);

  const audioCtx = fakeAudioContext();
  const engine = createSfx({storage: null, createContext: () => audioCtx});
  assert.equal(engine.play('letterArrive'), true);
  const afterArrive = audioCtx.stats();
  assert.ok(afterArrive.oscCount >= 6, '도착음에는 놋쇠 종 배음이 있어야 한다');
  assert.ok(afterArrive.noiseCount >= 3, '도착음에는 봉투가 미끄러지는 종이 소리가 있어야 한다');
  assert.equal(engine.play('letterOpen'), true);
  const afterOpen = audioCtx.stats();
  assert.ok(afterOpen.noiseCount - afterArrive.noiseCount >= 8, '펼침음은 봉인·찢김·펼침의 종이 소리로 이뤄진다');

  const settingsHtml = gameSettingsView({state: createGame({name: '백영원'})});
  for (const id of ids) {
    assert.ok(settingsHtml.includes(`data-act="test-sfx" data-id="${id}"`), `missing settings preview for ${id}`);
  }
});
