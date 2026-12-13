import assert from 'node:assert/strict';
import {existsSync, readFileSync, statSync} from 'node:fs';
import test from 'node:test';
import {CONTINENT_BGM_TRACKS, MUSIC_TRACKS, TOWN_BGM_TRACKS, townTrackForPlace} from '../dist/ui/music-tracks.js';
import {
  MUSIC_PREFS_KEY,
  createMusicPlayer,
  formatMusicTime,
  musicBoxHTML,
  nextTrackIndex,
  readMusicPrefs,
  writeMusicPrefs,
} from '../dist/ui/music-player.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

const root = new URL('../dist/', import.meta.url);

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {getItem: k => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)), data};
}

class FakeAudio {
  constructor() {
    this.dataset = {};
    this.listeners = {};
    this.currentTime = 0;
    this.duration = 120;
    this.paused = true;
    this.ended = false;
    this.src = '';
    FakeAudio.last = this;
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  emit(type) { for (const fn of this.listeners[type] || []) fn(); }
  async play() {
    if (FakeAudio.block) { const e = new Error('blocked'); e.name = 'NotAllowedError'; throw e; }
    this.paused = false;
    this.emit('play');
  }
  pause() { this.paused = true; this.emit('pause'); }
}

function fakeDoc() {
  const listeners = {};
  return {
    listeners,
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    removeEventListener(type, fn) { listeners[type] = (listeners[type] || []).filter(f => f !== fn); },
    getElementById() { return null; },
    querySelector() { return null; },
    fire(type, event) { for (const fn of [...(listeners[type] || [])]) fn(event); },
  };
}

const fetchOk = async () => ({ok: true, status: 200, blob: async () => new Blob(['x'])});
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('곡 목록 파일이 모두 있고 mp3다', () => {
  assert.ok(MUSIC_TRACKS.length >= 1);
  const ids = new Set();
  for (const t of MUSIC_TRACKS) {
    assert.ok(!ids.has(t.id), `겹치는 id ${t.id}`);
    ids.add(t.id);
    assert.ok(t.title.trim());
    const path = new URL(t.file.replace(/^\.\//u, ''), root);
    assert.ok(existsSync(path), `파일 없음 ${t.file}`);
    assert.ok(statSync(path).size > 10_000, `${t.file}이 너무 작다`);
    assert.match(t.file, /\.mp3$/u);
  }
});

test('설정 저장값은 범위를 지키고, 모르는 곡은 첫 곡으로 돌아간다', () => {
  const store = memoryStorage({[MUSIC_PREFS_KEY]: JSON.stringify({track: 'nope', volume: 250, muted: 'yes', repeatOne: true, paused: true, mode: 'invalid'})});
  const prefs = readMusicPrefs(store);
  assert.deepEqual(prefs, {track: MUSIC_TRACKS[0].id, volume: 100, muted: false, repeatOne: true, paused: true, mode: 'town'});
  writeMusicPrefs(store, {...prefs, volume: 30, mode: 'playlist'});
  assert.equal(readMusicPrefs(store).volume, 30);
  assert.equal(readMusicPrefs(store).mode, 'playlist');
  assert.equal(readMusicPrefs(memoryStorage({[MUSIC_PREFS_KEY]: '{깨진'})).volume, 60);
  assert.equal(nextTrackIndex(0, -1, 7), 6);
  assert.equal(nextTrackIndex(6, 1, 7), 0);
  assert.equal(formatMusicTime(125.7), '2:05');
  assert.equal(formatMusicTime(NaN), '0:00');
});

test('들어오면 자동 재생을 시도하고, 막히면 첫 누름에 시작한다', async () => {
  FakeAudio.block = true;
  const doc = fakeDoc();
  const store = memoryStorage();
  const p = createMusicPlayer({doc, win: null, storage: store, fetchImpl: fetchOk, AudioCtor: FakeAudio});
  await tick(); await tick();
  assert.equal(p.view().status, 'blocked');
  FakeAudio.block = false;
  doc.fire('pointerdown', {target: {closest: () => null}});
  await tick(); await tick();
  assert.equal(p.view().status, 'playing');
  assert.equal(FakeAudio.last.paused, false);
});

test('직접 멈추면 기억해서 다음에 자동으로 켜지 않는다', async () => {
  FakeAudio.block = false;
  const store = memoryStorage();
  const p = createMusicPlayer({doc: fakeDoc(), win: null, storage: store, fetchImpl: fetchOk, AudioCtor: FakeAudio});
  await tick(); await tick();
  assert.equal(p.view().status, 'playing');
  p.toggle();
  assert.equal(p.view().status, 'paused');
  assert.equal(readMusicPrefs(store).paused, true);
  const again = createMusicPlayer({doc: fakeDoc(), win: null, storage: store, fetchImpl: fetchOk, AudioCtor: FakeAudio});
  await tick(); await tick();
  assert.equal(again.view().status, 'idle');
});

test('다음 곡 · 이전 곡 · 한 곡 반복 · 곡이 끝나면 다음 곡', async () => {
  FakeAudio.block = false;
  const store = memoryStorage();
  const p = createMusicPlayer({doc: fakeDoc(), win: null, storage: store, fetchImpl: fetchOk, AudioCtor: FakeAudio});
  await tick(); await tick();
  p.next();
  await tick(); await tick();
  assert.equal(p.view().index, 1);
  assert.equal(readMusicPrefs(store).track, MUSIC_TRACKS[1].id);
  FakeAudio.last.currentTime = 1;
  p.prev();
  await tick(); await tick();
  assert.equal(p.view().index, 0);
  FakeAudio.last.emit('ended');
  await tick(); await tick();
  assert.equal(p.view().index, 1);
  p.toggleRepeat();
  assert.equal(FakeAudio.last.loop, true);
  assert.equal(readMusicPrefs(store).repeatOne, true);
  p.setVolume(25);
  assert.equal(FakeAudio.last.volume, 0.25);
  p.toggleMute();
  assert.equal(FakeAudio.last.muted, true);
  assert.equal(readMusicPrefs(store).muted, true);
});

test('파일을 못 받으면 오류 상태가 되고, 다시 누르면 다시 시도한다', async () => {
  FakeAudio.block = false;
  let fail = true;
  const fetchImpl = async () => (fail ? {ok: false, status: 404} : {ok: true, status: 200, blob: async () => new Blob(['x'])});
  const p = createMusicPlayer({doc: fakeDoc(), win: null, storage: memoryStorage(), fetchImpl, AudioCtor: FakeAudio});
  await tick(); await tick();
  assert.equal(p.view().status, 'error');
  fail = false;
  p.toggle();
  await tick(); await tick();
  assert.equal(p.view().status, 'playing');
});

test('머리줄 상자와 연결 지점', () => {
  const box = musicBoxHTML();
  assert.match(box, /id="music-box"/u);
  for (const act of ['toggle', 'next', 'open']) assert.match(box, new RegExp(`data-music="${act}"`, 'u'));
  assert.match(box, /aria-controls="music-panel"/u);
  const app = readFileSync(new URL('game-app.js', root), 'utf8');
  assert.match(app, /\$\{!fault \? musicBoxHTML\(\) : ''\}\s*<div class="top-util-group">/u);
  assert.match(app, /initMusicPlayer\(\{autoplay: !designPreview, suspended: true\}\)/u);
  const html = readFileSync(new URL('index.html', root), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="\.\/ui\/music-player\.css">/u);
  const pages = readFileSync(new URL('../scripts/build-pages.mjs', root), 'utf8');
  assert.match(pages, /'\.mp3': 'audio\/mpeg'/u);
  const css = readFileSync(new URL('ui/music-player.css', root), 'utf8');
  assert.match(css, /#game \.mp-box \{[^}]*border-radius:0;[^}]*background:rgba\(var\(--mp-g0\),\.78\)/u);
});

test('마을 · 던전 BGM 파일 15개가 모두 있고 장소 매핑이 동작한다', () => {
  const list = Object.values(TOWN_BGM_TRACKS);
  assert.equal(list.length, 15);
  for (const t of list) {
    const path = new URL(t.file.replace(/^\.\//u, ''), root);
    assert.ok(existsSync(path), `파일 없음 ${t.file}`);
    assert.ok(statSync(path).size > 10_000, `${t.file}이 너무 작다`);
    assert.match(t.file, /\.mp3$/u);
  }
  assert.equal(townTrackForPlace('bellgate')?.id, 'town-bellgate');
  assert.equal(townTrackForPlace('redforge')?.id, 'town-redforge');
  assert.equal(townTrackForPlace('floodgarden')?.id, 'town-floodgarden');
  assert.equal(townTrackForPlace('tower0')?.id, 'town-tower');
  assert.equal(townTrackForPlace('forestEntrance')?.id, 'town-tower');
  assert.equal(townTrackForPlace('tower42')?.id, 'town-tower');
  assert.equal(townTrackForPlace('hall'), null);

  const continents = Object.values(CONTINENT_BGM_TRACKS);
  assert.equal(continents.length, 6);
  for (const t of continents) {
    const path = new URL(t.file.replace(/^\.\//u, ''), root);
    assert.ok(existsSync(path), `파일 없음 ${t.file}`);
    assert.ok(statSync(path).size > 10_000, `${t.file}이 너무 작다`);
    assert.match(t.file, /\.mp3$/u);
  }
  assert.equal(townTrackForPlace('havvik')?.id, 'continent-svalen');
  assert.equal(townTrackForPlace('corval')?.id, 'continent-valtera');
  assert.equal(townTrackForPlace('vetria')?.id, 'continent-ardena');
  assert.equal(townTrackForPlace('tarkan')?.id, 'continent-mirzar');
  assert.equal(townTrackForPlace('bandar-kaya')?.id, 'continent-sarawa');
  assert.equal(townTrackForPlace('belgora')?.id, 'continent-nevra');
});

test('마을에 따라 틀기 모드에서 마을 이동 시 페이드인으로 전환되고, 플레이리스트 모드는 유지된다', async () => {
  FakeAudio.block = false;
  const store = memoryStorage();
  const p = createMusicPlayer({
    doc: fakeDoc(),
    win: null,
    storage: store,
    fetchImpl: fetchOk,
    AudioCtor: FakeAudio,
    fadeInMs: 60,
    fadeOutMs: 10,
  });
  await tick(); await tick();
  assert.equal(p.view().mode, 'town');

  p.setPlace('bellgate');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(p.view().trackId, 'town-bellgate');
  assert.equal(FakeAudio.last.loop, true);
  // 페이드인 완료 대기
  await new Promise(r => setTimeout(r, 90));
  assert.equal(p.view().status, 'playing');
  assert.ok(FakeAudio.last.volume >= 0.55, `페이드인 후 볼륨 복원: ${FakeAudio.last.volume}`);

  // 문턱도시 -> 던전 입구 -> 1층 이동 시 같은 곡은 끊기지 않고 유지된다
  p.setPlace('tower0');
  await new Promise(r => setTimeout(r, 120));
  assert.equal(p.view().trackId, 'town-tower');
  const prevSrc = FakeAudio.last.src;
  p.setPlace('forestEntrance');
  p.setPlace('tower1');
  await tick();
  assert.equal(p.view().trackId, 'town-tower');
  assert.equal(FakeAudio.last.src, prevSrc);

  // 플레이리스트 모드로 전환하면 마을 이동이 재생 곡을 바꾸지 않는다
  p.setMode('playlist');
  await new Promise(r => setTimeout(r, 120));
  assert.equal(p.view().mode, 'playlist');
  assert.equal(readMusicPrefs(store).mode, 'playlist');
  assert.equal(p.view().trackId, MUSIC_TRACKS[0].id);
  p.setPlace('snowcrest');
  await new Promise(r => setTimeout(r, 30));
  assert.equal(p.view().trackId, MUSIC_TRACKS[0].id);

  // 설정 화면에 두 선택지가 표시된다
  const settingsHtml = gameSettingsView({musicMode: 'town'});
  assert.match(settingsHtml, /data-act="set-music-mode" data-id="playlist"/u);
  assert.match(settingsHtml, /data-act="set-music-mode" data-id="town"/u);
  assert.match(settingsHtml, /플레이리스트 틀기/u);
  assert.match(settingsHtml, /마을에 따라 틀기/u);
});

function animationFrames() {
  const pending = new Map();
  let id = 0;
  return {
    addEventListener() {},
    requestAnimationFrame(fn) { pending.set(++id, fn); return id; },
    cancelAnimationFrame(key) { pending.delete(key); },
    frame() { const callbacks = [...pending.values()]; pending.clear(); callbacks.forEach(fn => fn()); },
  };
}

test('로딩 중 클릭·장소 변경은 음악을 시작하지 않고 완성된 화면 다음 프레임에 최종 장소 곡을 한 번만 시작한다', async () => {
  FakeAudio.block = false;
  const doc = fakeDoc(), win = animationFrames(), requested = [], storage = memoryStorage();
  const p = createMusicPlayer({doc, win, storage, AudioCtor: FakeAudio, suspended: true, fadeInMs: 0, fadeOutMs: 0,
    fetchImpl: async file => { requested.push(file); return fetchOk(); }});
  p.setPlace('bellgate'); p.setPlace('snowcrest');
  doc.fire('pointerdown', {target: {closest: () => null}});
  doc.fire('keydown', {target: {closest: () => null}});
  await tick(); await tick();
  assert.deepEqual(requested, []); assert.equal(p.audio.paused, true);
  p.setSuspended(false); p.setSuspended(false);
  win.frame(); await tick();
  assert.deepEqual(requested, [], '화면을 그리는 첫 프레임에는 음원도 요청하지 않는다');
  win.frame(); await tick(); await tick();
  assert.deepEqual(requested, [TOWN_BGM_TRACKS.snowcrest.file]);
  assert.equal(p.view().status, 'playing'); assert.equal(p.audio.dataset.track, 'town-snowcrest');
  assert.equal(readMusicPrefs(storage).paused, false);
  p.setSuspended(false); win.frame(); win.frame(); await tick();
  assert.equal(requested.length, 1);
  p.pause();
});

test('다시 로딩하면 즉시 멈추고 예약된 재생도 취소하며 사용자 일시정지 설정은 바꾸지 않는다', async () => {
  FakeAudio.block = false;
  const win = animationFrames(), storage = memoryStorage(), requested = [];
  const p = createMusicPlayer({doc: fakeDoc(), win, storage, AudioCtor: FakeAudio, fadeInMs: 0, fadeOutMs: 0,
    fetchImpl: async file => { requested.push(file); return fetchOk(); }});
  await tick(); await tick(); assert.equal(p.audio.paused, false);
  const prefsBefore = storage.getItem(MUSIC_PREFS_KEY);
  p.setSuspended(true); assert.equal(p.audio.paused, true);
  assert.equal(storage.getItem(MUSIC_PREFS_KEY), prefsBefore);
  p.setPlace('redforge');
  p.setSuspended(false); win.frame();
  p.setSuspended(true); win.frame(); win.frame(); await tick();
  assert.equal(p.audio.paused, true); assert.equal(requested.length, 1);
  p.setSuspended(false); win.frame(); win.frame(); await tick(); await tick();
  assert.equal(p.audio.dataset.track, 'town-redforge'); assert.equal(p.audio.paused, false);
  assert.equal(requested.length, 2); assert.equal(storage.getItem(MUSIC_PREFS_KEY), prefsBefore);
  p.pause();
});

test('로딩 시작 전에 요청한 음원이 늦게 도착해도 로딩 화면에서 재생하지 않는다', async () => {
  FakeAudio.block = false;
  let deliver;
  const pending = new Promise(resolve => { deliver = resolve; }), win = animationFrames();
  const p = createMusicPlayer({doc: fakeDoc(), win, storage: memoryStorage(), AudioCtor: FakeAudio, fadeInMs: 0, fadeOutMs: 0,
    fetchImpl: () => pending});
  assert.equal(p.view().status, 'loading');
  p.setSuspended(true);
  deliver(await fetchOk()); await tick(); await tick();
  assert.equal(p.audio.src, ''); assert.equal(p.audio.paused, true);
  p.setPlace('bellgate');
  p.setSuspended(false); win.frame(); win.frame(); await tick(); await tick();
  assert.equal(p.audio.dataset.track, 'town-bellgate'); assert.equal(p.audio.paused, false);
  p.pause();
});

test('로딩 보류는 저장된 정지·음소거·음량을 유지하고 수동 재생으로도 우회되지 않는다', async () => {
  FakeAudio.block = false;
  const win = animationFrames(), storage = memoryStorage();
  writeMusicPrefs(storage, {track: MUSIC_TRACKS[2].id, mode: 'playlist', paused: true, muted: true, volume: 24, repeatOne: true});
  const requested = [], prefsBefore = storage.getItem(MUSIC_PREFS_KEY);
  const p = createMusicPlayer({doc: fakeDoc(), win, storage, AudioCtor: FakeAudio, suspended: true, fadeInMs: 0,
    fetchImpl: async file => { requested.push(file); return fetchOk(); }});
  p.setSuspended(false); win.frame(); win.frame(); await tick();
  assert.deepEqual(requested, []); assert.equal(p.audio.paused, true);
  assert.equal(storage.getItem(MUSIC_PREFS_KEY), prefsBefore);
  assert.equal(p.audio.muted, true); assert.equal(p.audio.volume, 0.24);
  p.setSuspended(true); p.toggle(); await p.play(); p.next(); await tick();
  assert.deepEqual(requested, []); assert.equal(p.audio.paused, true);
  p.setSuspended(false); win.frame(); win.frame(); await tick(); await tick();
  assert.equal(requested.length, 1); assert.equal(p.audio.paused, false);
  assert.equal(p.audio.muted, true); assert.equal(p.audio.volume, 0.24);
  p.pause();
});

test('자동재생이 막혔어도 로딩 중 입력은 음악을 켜지 않고 완료 후 입력으로만 재개한다', async () => {
  FakeAudio.block = true;
  const doc = fakeDoc(), win = animationFrames();
  const p = createMusicPlayer({doc, win, storage: memoryStorage(), AudioCtor: FakeAudio, fetchImpl: fetchOk, fadeInMs: 0});
  await tick(); await tick(); assert.equal(p.view().status, 'blocked');
  p.setSuspended(true); FakeAudio.block = false;
  doc.fire('pointerdown', {target: {closest: () => null}}); await tick();
  assert.equal(p.audio.paused, true);
  FakeAudio.block = true;
  p.setSuspended(false); win.frame(); win.frame(); await tick(); await tick();
  assert.equal(p.view().status, 'blocked');
  FakeAudio.block = false;
  doc.fire('pointerdown', {target: {closest: () => null}}); await tick(); await tick();
  assert.equal(p.audio.paused, false); assert.equal(p.view().status, 'playing');
  p.pause();
});

test('디자인 미리보기의 자동재생 비활성화는 로딩 완료 후에도 유지한다', async () => {
  FakeAudio.block = false;
  const win = animationFrames(), requested = [];
  const p = createMusicPlayer({doc: fakeDoc(), win, storage: memoryStorage(), AudioCtor: FakeAudio,
    autoplay: false, suspended: true, fadeInMs: 0,
    fetchImpl: async file => { requested.push(file); return fetchOk(); }});
  p.setPlace('bellgate'); p.setSuspended(false); win.frame(); win.frame(); await tick();
  assert.deepEqual(requested, []); assert.equal(p.audio.paused, true);
});
