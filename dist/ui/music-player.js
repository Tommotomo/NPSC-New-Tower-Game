// 배경 음악 미니플레이어 — 머리줄 상자(재생 · 곡 이름 · 다음 곡 · 펼치기)와 펼치는 재생 창.
// 곡 목록은 music-tracks.js. 효과음(sfx.js)과 따로 돈다.
//
// 들어오면 바로 재생을 시도한다. 브라우저가 소리 나는 자동 재생을 막으면 「눌러서 음악 켜기」로 기다리다가
// 화면을 처음 누르거나 글쇠를 누르는 순간 시작한다. 직접 멈췄으면 그 뜻을 기억해 다음에도 켜지 않는다.
//
// 보호된 배포(비밀번호 문)는 서비스 워커가 파일을 통째로 풀어 주고 범위 요청을 받지 않는다. 일부 브라우저는
// 그런 응답으로 소리를 틀지 않으므로, 곡 파일을 fetch로 받아 blob 주소로 튼다(되감기·건너뛰기도 된다).
import {MUSIC_TRACKS, townTrackForPlace} from './music-tracks.js';
import {defaultStorage, dsIcon} from './shared.js';

export const MUSIC_PREFS_KEY = 'npsc:tower:bgm:v1';
export const MUSIC_MODES = Object.freeze([
  Object.freeze({id: 'playlist', label: '플레이리스트 틀기'}),
  Object.freeze({id: 'town', label: '마을에 따라 틀기'}),
]);
const KEEP_BLOBS = 4;
const DEFAULT_FADE_IN_MS = 1200;
const DEFAULT_FADE_OUT_MS = 320;

const h = value => String(value ?? '').replace(/[&<>"']/gu, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

// ------------------------------------------------------------------ 저장 · 계산 (DOM 없이 시험할 수 있는 부분)

export function defaultMusicPrefs(tracks = MUSIC_TRACKS) {
  return {track: tracks[0]?.id || null, volume: 60, muted: false, repeatOne: false, paused: false, mode: 'town'};
}

export function readMusicPrefs(storage, tracks = MUSIC_TRACKS) {
  const base = defaultMusicPrefs(tracks);
  let raw = null;
  try { raw = JSON.parse(storage?.getItem(MUSIC_PREFS_KEY) || 'null'); } catch { raw = null; }
  if (!raw || typeof raw !== 'object') return base;
  return {
    track: tracks.some(t => t.id === raw.track) ? raw.track : base.track,
    volume: Number.isFinite(raw.volume) ? Math.min(100, Math.max(0, Math.round(raw.volume))) : base.volume,
    muted: raw.muted === true,
    repeatOne: raw.repeatOne === true,
    paused: raw.paused === true,
    mode: raw.mode === 'playlist' || raw.mode === 'town' ? raw.mode : base.mode,
  };
}

export function writeMusicPrefs(storage, prefs) {
  try { storage?.setItem(MUSIC_PREFS_KEY, JSON.stringify(prefs)); } catch { /* 저장 공간이 없어도 재생은 된다 */ }
}

export function nextTrackIndex(index, step, count) {
  if (!count) return 0;
  return ((index + step) % count + count) % count;
}

export function formatMusicTime(seconds) {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function loopPlaybackPosition(startOffset, elapsed, loopStart, loopEnd) {
  const raw = Math.max(0, (Number.isFinite(startOffset) ? startOffset : 0) + Math.max(0, Number.isFinite(elapsed) ? elapsed : 0));
  if (!(loopEnd > loopStart) || raw < loopEnd) return raw;
  return loopStart + ((raw - loopStart) % (loopEnd - loopStart));
}

export function prepareLoopBuffer(audioBuffer, loop) {
  if (!audioBuffer || !loop) return null;
  const sr = Number(audioBuffer.sampleRate);
  const len = Number(audioBuffer.length);
  const start = Number(loop.start);
  const end = Number(loop.end);
  if (!(sr > 0) || !(len > 2) || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || !(end > start)) return null;
  const periodSamples = Math.round((end - start) * sr);
  if (periodSamples <= 0) return null;
  const startIdx = Math.max(0, Math.min(len - 2, Math.round(start * sr)));
  const endIdx = Math.min(len, startIdx + periodSamples);
  if (endIdx <= startIdx) return null;
  const crossfadeSec = Number.isFinite(loop.crossfade) && loop.crossfade >= 0 ? loop.crossfade : 0.015;
  const fadeN = Math.min(Math.round(crossfadeSec * sr), startIdx, Math.floor((endIdx - startIdx) / 4));
  const equalPower = crossfadeSec >= 0.1;
  if (fadeN > 0 && typeof audioBuffer.getChannelData === 'function') {
    const chCount = Math.max(1, Number(audioBuffer.numberOfChannels) || 1);
    for (let ch = 0; ch < chCount; ch++) {
      const data = audioBuffer.getChannelData(ch);
      if (!data || data.length < endIdx) continue;
      for (let k = 0; k < fadeN; k++) {
        const t = (k + 1) / (fadeN + 1);
        const a = equalPower ? Math.cos(0.5 * Math.PI * t) : 1 - (0.5 - 0.5 * Math.cos(Math.PI * t));
        const b = equalPower ? Math.sin(0.5 * Math.PI * t) : 0.5 - 0.5 * Math.cos(Math.PI * t);
        const ePos = endIdx - fadeN + k;
        const sPos = startIdx - fadeN + k;
        data[ePos] = a * data[ePos] + b * data[sPos];
      }
    }
  }
  return {buffer: audioBuffer, loopStart: startIdx / sr, loopEnd: endIdx / sr};
}

// ------------------------------------------------------------------ 아이콘 (LAICON 24x24 통일)

const ICON = {
  play: () => dsIcon('play', {size: 'xs'}),
  pause: () => dsIcon('pause', {size: 'xs'}),
  next: () => dsIcon('next', {size: 'xs'}),
  prev: () => dsIcon('prev', {size: 'xs'}),
  repeat: () => dsIcon('repeat', {size: 'sm'}),
  sound: () => dsIcon('vol', {size: 'xs'}),
  muted: () => dsIcon('mute', {size: 'xs'}),
  caret: () => dsIcon('chevron-down', {size: 'xs'}),
  caretUp: () => dsIcon('chevron-up', {size: 'xs'}),
  alert: () => dsIcon('alert-triangle', {size: 'xs'}),
};

// ------------------------------------------------------------------ 머리줄 상자 (header()가 그릴 때마다 지금 상태로 만든다)

let player = null;

function viewState() {
  if (player) return player.view();
  const prefs = defaultMusicPrefs();
  return {status: 'idle', open: false, playing: false, title: MUSIC_TRACKS[0]?.title || '', ...prefs};
}

function boxInner(v) {
  const playing = v.status === 'playing';
  const titleText = v.status === 'blocked' ? '눌러서 음악 켜기'
    : v.status === 'error' ? '음악을 불러오지 못함'
    : v.title;
  const playIcon = v.status === 'error' ? ICON.alert(12) : playing ? ICON.pause(12) : ICON.play(12);
  const playLabel = v.status === 'error' ? '음악 다시 불러오기' : playing ? '배경 음악 일시정지' : '배경 음악 재생';
  return `<button type="button" class="mp-seg mp-play" data-music="toggle" aria-label="${playLabel}" title="${playLabel}">${playIcon}</button>`
    + `<span class="mp-now" aria-live="polite"><span class="mp-eq" aria-hidden="true"><i></i><i></i><i></i></span><span class="mp-now-title">${h(titleText)}</span></span>`
    + `<button type="button" class="mp-seg" data-music="next" aria-label="다음 곡" title="다음 곡">${ICON.next(12)}</button>`
    + `<button type="button" class="mp-seg mp-caret" data-music="open" aria-label="배경 음악 재생 창 ${v.open ? '닫기' : '열기'}" aria-haspopup="dialog" aria-controls="music-panel" aria-expanded="${v.open}" title="재생 창">${v.open ? ICON.caretUp(11) : ICON.caret(11)}</button>`;
}

export function musicBoxHTML() {
  const v = viewState();
  if (!MUSIC_TRACKS.length) return '';
  return `<div class="mp-box" id="music-box" role="group" aria-label="배경 음악" data-status="${h(v.status)}"${v.open ? ' data-open="1"' : ''}${v.muted ? ' data-muted="1"' : ''}>${boxInner(v)}</div>`;
}

// ------------------------------------------------------------------ 재생 창 (한 번 만들고 부분만 고친다: 음량을 끄는 중에 다시 그리지 않도록)

const BRASS_ORGEL_SVG = `<svg class="mp-orgel-disc" data-ds-svg="artwork" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
  <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" stroke-width="1.1"/>
  <circle cx="18" cy="18" r="11" fill="none" stroke="currentColor" stroke-width=".75" stroke-dasharray="2.4 2"/>
  <circle cx="18" cy="18" r="6.5" fill="none" stroke="currentColor" stroke-width=".75"/>
  <path d="M18 2.5v3M18 30.5v3M2.5 18h3M30.5 18h3M7 7l2.2 2.2M26.8 26.8L29 29M29 7l-2.2 2.2M9.2 26.8L7 29" stroke="currentColor" stroke-width="1"/>
  <rect x="15.6" y="15.6" width="4.8" height="4.8" transform="rotate(45 18 18)" fill="currentColor"/>
</svg>`;

function panelHTML(tracks) {
  const modes = MUSIC_MODES.map(m => `<button type="button" class="mp-mode-btn" data-music="mode" data-mode="${h(m.id)}" aria-pressed="false">${h(m.label)}</button>`).join('');
  const list = tracks.map((t, i) => `<li><button type="button" class="mp-trk" data-music="pick" data-index="${i}"><span class="mp-no">${String(i + 1).padStart(2, '0')}</span><span class="mp-name">${h(t.title)}</span><i class="mp-dot" aria-hidden="true"></i></button></li>`).join('');
  return `<div class="mp-mode" role="group" aria-label="배경 음악 재생 방식">${modes}</div>
  <div class="mp-orgel">
    <span class="mp-orgel-wheel" aria-hidden="true">${BRASS_ORGEL_SVG}</span>
    <div class="mp-orgel-meta">
      <span class="mp-orgel-kicker" data-mp="mood">마을 선율 · 황동 오르골</span>
      <div class="mp-row"><span class="mp-title" data-mp="title"></span><span class="mp-time" data-mp="time">0:00 / 0:00</span></div>
    </div>
  </div>
  <div class="mp-line" data-music="seek" role="slider" tabindex="0" aria-label="재생 위치" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-mp="line"><i data-mp="progress"></i></div>
  <div class="mp-ctrl">
    <button type="button" class="mp-ib mp-rep" data-music="repeat" aria-label="한 곡 반복" aria-pressed="false" title="한 곡 반복">${ICON.repeat(15)}<b aria-hidden="true">1</b></button>
    <button type="button" class="mp-ib" data-music="prev" aria-label="이전 곡" title="이전 곡">${ICON.prev(13)}</button>
    <button type="button" class="mp-ib mp-big" data-music="toggle" data-mp="toggle" aria-label="재생">${ICON.play(15)}</button>
    <button type="button" class="mp-ib" data-music="next" aria-label="다음 곡" title="다음 곡">${ICON.next(13)}</button>
    <span class="mp-fill"></span>
    <button type="button" class="mp-ib mp-mute" data-music="mute" data-mp="mute" aria-label="음소거" aria-pressed="false" title="음소거">${ICON.sound(14)}</button>
    <input type="range" class="ds-range ds-range--sm mp-vol" data-mp="volume" min="0" max="100" step="1" value="60" aria-label="배경 음악 음량">
  </div>
  <ol class="mp-list" aria-label="곡 목록">${list}</ol>`;
}

// ------------------------------------------------------------------ 실행부

export function createMusicPlayer({
  doc = globalThis.document,
  win = globalThis.window,
  storage = defaultStorage(),
  tracks = MUSIC_TRACKS,
  fetchImpl = globalThis.fetch?.bind(globalThis),
  AudioCtor = globalThis.Audio,
  AudioContextCtor = globalThis.AudioContext || globalThis.webkitAudioContext || null,
  autoplay = true,
  suspended = false,
  placeResolver = townTrackForPlace,
  fadeInMs = DEFAULT_FADE_IN_MS,
  fadeOutMs = DEFAULT_FADE_OUT_MS,
} = {}) {
  const prefs = readMusicPrefs(storage, tracks);
  const st = {
    ...prefs,
    index: Math.max(0, tracks.findIndex(t => t.id === prefs.track)),
    place: null,
    status: 'idle',
    suspended: Boolean(suspended),
    open: false,
    time: 0,
    duration: 0,
  };
  const audio = new AudioCtor();
  audio.preload = 'auto';
  audio.volume = st.volume / 100;
  audio.muted = st.muted;
  audio.loop = st.repeatOne;
  const blobs = new Map();
  const buffers = new Map();
  let loadToken = 0;
  let unlockArmed = false;
  let panel = null;
  let seeking = false;
  let fadeTimer = null;
  let fadeResolve = null;
  let resumeFrame = null;
  let webCtx = null;
  let webGain = null;
  let webSource = null;
  let webTrackId = null;
  let webLoop = null;
  let webStartCtxTime = 0;
  let webStartOffset = 0;
  let webPausedOffset = 0;
  let webTimeTimer = null;
  let webFading = false;

  const currentTownTrack = () => (st.mode === 'town' ? placeResolver(st.place) : null);
  const activeTrack = () => currentTownTrack() || tracks[st.index] || null;
  const isTownActive = () => Boolean(currentTownTrack());
  const targetVolume = () => st.volume / 100;
  const effectiveGain = () => (st.muted ? 0 : targetVolume());
  const hasValidLoop = track => Boolean(
    track?.loop && Number.isFinite(track.loop.start) && Number.isFinite(track.loop.end)
    && track.loop.start >= 0 && track.loop.end > track.loop.start,
  );
  const shouldUseWebAudio = track => Boolean(AudioContextCtor && fetchImpl && hasValidLoop(track) && (isTownActive() || st.repeatOne));

  const save = () => writeMusicPrefs(storage, {
    track: tracks[st.index]?.id || null,
    volume: st.volume,
    muted: st.muted,
    repeatOne: st.repeatOne,
    paused: st.paused,
    mode: st.mode,
  });

  function ensureWebContext() {
    if (!webCtx && AudioContextCtor) {
      webCtx = new AudioContextCtor();
      webGain = webCtx.createGain();
      applyWebGain(effectiveGain());
      webGain.connect(webCtx.destination);
    }
    return webCtx;
  }

  function unlockWebContextSync() {
    if (!webCtx && shouldUseWebAudio(activeTrack())) ensureWebContext();
    if (webCtx?.state === 'suspended') {
      try { void Promise.resolve(webCtx.resume?.()).catch(() => {}); } catch { /* 브라우저 정책 */ }
    }
  }

  function applyWebGain(value) {
    if (!webGain || !webCtx) return;
    const clamped = Math.max(0, Math.min(1, value));
    const now = webCtx.currentTime || 0;
    if (typeof webGain.gain?.cancelScheduledValues === 'function') webGain.gain.cancelScheduledValues(now);
    if (typeof webGain.gain?.setValueAtTime === 'function') webGain.gain.setValueAtTime(clamped, now);
    else if (webGain.gain) webGain.gain.value = clamped;
  }

  function webAudioPosition() {
    if (!webLoop) return 0;
    if (!webSource || !webCtx) return webPausedOffset;
    return loopPlaybackPosition(webStartOffset, (webCtx.currentTime || 0) - webStartCtxTime, webLoop.loopStart, webLoop.loopEnd);
  }

  function stopWebSource({rememberOffset = false} = {}) {
    if (webTimeTimer !== null) {
      clearInterval(webTimeTimer);
      webTimeTimer = null;
    }
    if (webSource) {
      if (rememberOffset && webLoop) webPausedOffset = webAudioPosition();
      const src = webSource;
      webSource = null;
      try { src.stop?.(); } catch { /* 이미 정지된 노드 */ }
      try { src.disconnect?.(); } catch { /* 이미 연결 해제 */ }
    }
  }

  function clearWebTrack() {
    stopWebSource({rememberOffset: false});
    webTrackId = null;
    webLoop = null;
    webPausedOffset = 0;
  }

  function cancelFade() {
    webFading = false;
    if (fadeTimer !== null) {
      clearInterval(fadeTimer);
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
    if (fadeResolve) {
      const done = fadeResolve;
      fadeResolve = null;
      done();
    }
  }

  function startFadeIn() {
    cancelFade();
    if (fadeInMs <= 0 || st.muted || st.volume <= 0) {
      audio.volume = targetVolume();
      return;
    }
    const start = Date.now();
    audio.volume = 0;
    fadeTimer = setInterval(() => {
      const progress = Math.min(1, (Date.now() - start) / fadeInMs);
      audio.volume = Math.max(0, Math.min(1, targetVolume() * progress));
      if (progress >= 1) {
        clearInterval(fadeTimer);
        fadeTimer = null;
      }
    }, 30);
  }

  function startWebFadeIn() {
    cancelFade();
    const goal = effectiveGain();
    if (!webGain || !webCtx || fadeInMs <= 0 || goal <= 0) {
      applyWebGain(goal);
      return;
    }
    const now = webCtx.currentTime || 0;
    webFading = true;
    webGain.gain.cancelScheduledValues?.(now);
    webGain.gain.setValueAtTime?.(0, now);
    if (typeof webGain.gain?.linearRampToValueAtTime === 'function') {
      webGain.gain.linearRampToValueAtTime(goal, now + fadeInMs / 1000);
      fadeTimer = setTimeout(() => {
        fadeTimer = null;
        webFading = false;
      }, fadeInMs);
    } else {
      webFading = false;
      applyWebGain(goal);
    }
  }

  function fadeOut() {
    cancelFade();
    if (webSource && webCtx && webGain) {
      const from = effectiveGain();
      if (fadeOutMs <= 0 || from <= 0.005) return Promise.resolve();
      const now = webCtx.currentTime || 0;
      const current = Number.isFinite(webGain.gain?.value) ? Math.min(from, Math.max(0, webGain.gain.value)) : from;
      if (current <= 0.005) return Promise.resolve();
      webFading = true;
      webGain.gain.cancelScheduledValues?.(now);
      webGain.gain.setValueAtTime?.(current, now);
      if (typeof webGain.gain?.linearRampToValueAtTime === 'function') {
        webGain.gain.linearRampToValueAtTime(0, now + fadeOutMs / 1000);
      } else if (webGain.gain) {
        webGain.gain.value = 0;
      }
      return new Promise(resolve => {
        fadeResolve = resolve;
        fadeTimer = setTimeout(() => {
          fadeTimer = null;
          fadeResolve = null;
          webFading = false;
          resolve();
        }, fadeOutMs);
      });
    }
    const from = Number.isFinite(audio.volume) ? audio.volume : targetVolume();
    if (fadeOutMs <= 0 || st.muted || from <= 0.005 || audio.paused) {
      return Promise.resolve();
    }
    return new Promise(resolve => {
      fadeResolve = resolve;
      const start = Date.now();
      fadeTimer = setInterval(() => {
        const progress = Math.min(1, (Date.now() - start) / fadeOutMs);
        audio.volume = Math.max(0, from * (1 - progress));
        if (progress >= 1) {
          clearInterval(fadeTimer);
          fadeTimer = null;
          fadeResolve = null;
          resolve();
        }
      }, 25);
    });
  }

  async function bufferFor(track) {
    if (buffers.has(track.id)) return buffers.get(track.id);
    const response = await fetchImpl(track.file);
    if (!response.ok) throw new Error(`음원을 받지 못했다: ${response.status}`);
    const raw = typeof response.arrayBuffer === 'function'
      ? await response.arrayBuffer()
      : await (await response.blob()).arrayBuffer();
    const ctx = ensureWebContext();
    let decoded;
    try {
      decoded = await ctx.decodeAudioData(typeof raw.slice === 'function' ? raw.slice(0) : raw);
    } catch (cause) {
      const err = new Error('음원을 해독하지 못했다');
      err.name = 'DecodeError';
      err.cause = cause;
      throw err;
    }
    const prepared = prepareLoopBuffer(decoded, track.loop);
    if (!prepared) {
      const err = new Error('루프 구간이 올바르지 않다');
      err.name = 'DecodeError';
      throw err;
    }
    buffers.set(track.id, prepared);
    while (buffers.size > KEEP_BLOBS) {
      const [oldId] = buffers.entries().next().value;
      if (oldId === track.id) break;
      buffers.delete(oldId);
    }
    return prepared;
  }

  function startWebSource(prepared, offset, {fadeIn = false} = {}) {
    stopWebSource({rememberOffset: false});
    if (!audio.paused) audio.pause();
    const src = webCtx.createBufferSource();
    src.buffer = prepared.buffer;
    src.loop = true;
    src.loopStart = prepared.loopStart;
    src.loopEnd = prepared.loopEnd;
    src.connect(webGain);
    const maxOffset = Math.max(0, prepared.loopEnd - 0.05);
    const safeOffset = Math.max(0, Math.min(maxOffset, Number.isFinite(offset) ? offset : 0));
    if (fadeIn && fadeInMs > 0 && effectiveGain() > 0) {
      startWebFadeIn();
    } else {
      cancelFade();
      applyWebGain(effectiveGain());
    }
    src.start(0, safeOffset);
    webSource = src;
    webLoop = prepared;
    webStartCtxTime = webCtx.currentTime || 0;
    webStartOffset = safeOffset;
    webPausedOffset = safeOffset;
    st.time = safeOffset;
    st.duration = prepared.loopEnd;
    updateTime();
    webTimeTimer = setInterval(() => {
      if (!seeking && webSource) {
        st.time = webAudioPosition();
        updateTime();
      }
    }, 250);
  }

  async function sourceFor(track) {
    if (blobs.has(track.id)) return blobs.get(track.id);
    let url = track.file;
    if (fetchImpl && globalThis.URL?.createObjectURL) {
      const response = await fetchImpl(track.file);
      if (!response.ok) throw new Error(`음원을 받지 못했다: ${response.status}`);
      url = URL.createObjectURL(await response.blob());
    }
    blobs.set(track.id, url);
    // 최근 몇 곡만 들고 있는다.
    while (blobs.size > KEEP_BLOBS) {
      const [oldId, oldUrl] = blobs.entries().next().value;
      if (oldId === track.id) break;
      blobs.delete(oldId);
      if (oldUrl.startsWith('blob:')) URL.revokeObjectURL(oldUrl);
    }
    return url;
  }

  function setStatus(status) {
    st.status = status;
    refresh();
  }

  async function playAudioFallback(track, token, {fadeIn = false, startAt = null} = {}) {
    clearWebTrack();
    audio.loop = isTownActive() ? true : st.repeatOne;
    const changed = audio.dataset?.track !== track.id || !audio.src;
    if (changed) {
      setStatus('loading');
      const src = await sourceFor(track);
      if (token !== loadToken) return;
      audio.src = src;
      if (audio.dataset) audio.dataset.track = track.id;
      st.time = 0;
      st.duration = 0;
    }
    if (Number.isFinite(startAt) && startAt >= 0) {
      const applyOffset = () => {
        const maxT = Number.isFinite(audio.duration) && audio.duration > 0.25 ? audio.duration - 0.25 : startAt;
        try { audio.currentTime = Math.max(0, Math.min(maxT, startAt)); } catch { /* 브라우저 정책 */ }
      };
      if (!('readyState' in audio) || audio.readyState >= 1 || !changed) applyOffset();
      else audio.addEventListener('loadedmetadata', applyOffset, {once: true});
      st.time = startAt;
    }
    if (fadeIn && fadeInMs > 0 && !st.muted && st.volume > 0) {
      audio.volume = 0;
    } else {
      audio.volume = targetVolume();
    }
    await audio.play();
    if (token !== loadToken) return;
    if (fadeIn) startFadeIn();
    setStatus('playing');
    mediaSession();
  }

  async function play({fadeIn = false, startAt = null, keepAudioUntilReady = false} = {}) {
    if (st.suspended) return;
    const track = activeTrack();
    if (!track) return;
    const token = ++loadToken;
    cancelFade();
    audio.loop = isTownActive() ? true : st.repeatOne;
    try {
      if (shouldUseWebAudio(track)) {
        try {
          const keepPlaying = Boolean(keepAudioUntilReady && !audio.paused && audio.dataset?.track === track.id);
          if (!keepPlaying && !audio.paused) audio.pause();
          const changed = webTrackId !== track.id || !webLoop;
          let prepared = webLoop;
          if (changed) {
            stopWebSource({rememberOffset: false});
            if (!keepPlaying) setStatus('loading');
            prepared = await bufferFor(track);
            if (token !== loadToken) return;
            webTrackId = track.id;
            webLoop = prepared;
            webPausedOffset = 0;
            if (!keepPlaying) {
              st.time = 0;
              st.duration = prepared.loopEnd;
            }
          }
          const ctx = ensureWebContext();
          if (ctx.state === 'suspended') {
            await Promise.race([
              Promise.resolve(ctx.resume?.()).catch(() => {}),
              new Promise(resolve => setTimeout(resolve, 60)),
            ]);
            if (token !== loadToken) return;
            if (ctx.state !== 'running') {
              const err = new Error('AudioContext suspended');
              err.name = 'NotAllowedError';
              throw err;
            }
          }
          let offset = Number.isFinite(startAt) && startAt >= 0
            ? startAt
            : keepPlaying ? audio.currentTime
            : changed ? 0
            : webPausedOffset;
          if (offset >= prepared.loopEnd && prepared.loopEnd > prepared.loopStart) {
            offset = loopPlaybackPosition(0, offset, prepared.loopStart, prepared.loopEnd);
          }
          startWebSource(prepared, offset, {fadeIn});
          setStatus('playing');
          mediaSession();
          return;
        } catch (webError) {
          if (token !== loadToken) return;
          if (webError?.name === 'DecodeError') {
            buffers.delete(track.id);
            await playAudioFallback(track, token, {fadeIn, startAt});
            return;
          }
          throw webError;
        }
      }
      await playAudioFallback(track, token, {fadeIn, startAt});
    } catch (error) {
      if (token !== loadToken) return;
      if (error?.name === 'NotAllowedError') {
        audio.volume = targetVolume();
        applyWebGain(effectiveGain());
        setStatus('blocked');
        armUnlock();
      } else if (error?.name === 'AbortError') {
        // 곡을 빨리 넘기면 앞의 재생 약속이 끊긴다. 다음 재생이 상태를 정한다.
      } else {
        audio.volume = targetVolume();
        applyWebGain(effectiveGain());
        blobs.delete(track.id);
        buffers.delete(track.id);
        clearWebTrack();
        if (audio.dataset) delete audio.dataset.track;
        setStatus('error');
      }
    }
  }

  function pause() {
    loadToken++;
    cancelFade();
    stopWebSource({rememberOffset: true});
    audio.pause();
    audio.volume = targetVolume();
    applyWebGain(effectiveGain());
    setStatus('paused');
  }

  // 화면 로딩으로 멈추는 것은 사용자가 저장한 일시정지 설정과 별개다.
  function setSuspended(value) {
    if (value) {
      if (resumeFrame !== null) {
        win?.cancelAnimationFrame?.(resumeFrame);
        resumeFrame = null;
      }
      if (st.suspended) return;
      st.suspended = true;
      pause();
      return;
    }
    if (!st.suspended || resumeFrame !== null) return;
    const resume = () => {
      resumeFrame = null;
      st.suspended = false;
      if (autoplay && !st.paused) void play({fadeIn: isTownActive()});
    };
    // 로딩 화면을 치우고 완성된 화면이 한 번 그려진 다음 음악을 시작한다.
    if (win?.requestAnimationFrame) {
      resumeFrame = win.requestAnimationFrame(() => {
        resumeFrame = win.requestAnimationFrame(resume);
      });
    } else resume();
  }

  function toggle() {
    if (st.status === 'playing' || st.status === 'loading') {
      st.paused = true;
      save();
      pause();
    } else {
      unlockWebContextSync();
      st.paused = false;
      save();
      void play({fadeIn: isTownActive()});
    }
  }

  async function transitionToActive({fadeIn = true} = {}) {
    const token = ++loadToken;
    const wasActive = st.status === 'playing' || st.status === 'loading';
    if (wasActive) {
      await fadeOut();
      if (token !== loadToken) return;
    }
    clearWebTrack();
    audio.pause();
    if (audio.dataset) delete audio.dataset.track;
    st.time = 0;
    st.duration = 0;
    audio.loop = isTownActive() ? true : st.repeatOne;
    if (!st.paused && (wasActive || st.status === 'idle')) {
      void play({fadeIn});
    } else {
      refresh();
    }
  }

  function setPlace(placeId) {
    const nextPlace = placeId || null;
    if (st.place === nextPlace) return;
    const prevTrack = activeTrack();
    st.place = nextPlace;
    const nextTrack = activeTrack();
    if (st.mode !== 'town') return;
    if (prevTrack?.id === nextTrack?.id) return;
    if (st.paused || st.status === 'blocked') {
      clearWebTrack();
      if (audio.dataset) delete audio.dataset.track;
      st.time = 0;
      st.duration = 0;
      refresh();
      return;
    }
    void transitionToActive({fadeIn: true});
  }

  function setMode(mode) {
    const nextMode = mode === 'playlist' ? 'playlist' : 'town';
    if (st.mode === nextMode) return;
    unlockWebContextSync();
    const prevTrack = activeTrack();
    st.mode = nextMode;
    save();
    audio.loop = isTownActive() ? true : st.repeatOne;
    const nextTrack = activeTrack();
    if (prevTrack?.id !== nextTrack?.id) {
      if (st.paused || st.status === 'blocked') {
        clearWebTrack();
        if (audio.dataset) delete audio.dataset.track;
        st.time = 0;
        st.duration = 0;
        refresh();
      } else {
        void transitionToActive({fadeIn: true});
      }
    } else {
      refresh();
    }
  }

  function select(index, {start = true} = {}) {
    unlockWebContextSync();
    if (st.mode === 'town' && isTownActive()) {
      st.mode = 'playlist';
    }
    st.index = nextTrackIndex(index, 0, tracks.length);
    st.time = 0;
    st.duration = 0;
    cancelFade();
    clearWebTrack();
    audio.pause();
    audio.volume = targetVolume();
    if (audio.dataset) delete audio.dataset.track;
    save();
    if (start) {
      st.paused = false;
      save();
      void play();
    } else refresh();
  }

  function step(delta) {
    if (st.mode === 'town' && isTownActive()) {
      st.mode = 'playlist';
      save();
      select(st.index);
      return;
    }
    const currentPos = webTrackId && webLoop ? webAudioPosition() : audio.currentTime;
    if (delta < 0 && currentPos > 3) {
      if (webTrackId && webLoop) seekTo(0);
      else audio.currentTime = 0;
      return;
    }
    select(nextTrackIndex(st.index, delta, tracks.length));
  }

  function setVolume(value) {
    st.volume = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
    if (fadeTimer === null) audio.volume = st.volume / 100;
    if (st.volume > 0 && st.muted) {
      st.muted = false;
      audio.muted = false;
    }
    if (webGain && !fadeResolve) {
      if (webFading) cancelFade();
      applyWebGain(effectiveGain());
    }
    save();
    refresh({keepVolume: true});
  }

  function toggleMute() {
    st.muted = !st.muted;
    audio.muted = st.muted;
    if (webGain && !fadeResolve) {
      if (webFading) cancelFade();
      applyWebGain(effectiveGain());
    }
    save();
    refresh();
  }

  function toggleRepeat() {
    st.repeatOne = !st.repeatOne;
    audio.loop = isTownActive() ? true : st.repeatOne;
    save();
    const track = activeTrack();
    if (!isTownActive() && track && hasValidLoop(track) && AudioContextCtor && fetchImpl && st.status === 'playing' && !st.suspended) {
      if (st.repeatOne) {
        unlockWebContextSync();
        if (!(webTrackId === track.id && webSource)) {
          refresh();
          void play({fadeIn: false, keepAudioUntilReady: true});
          return;
        }
      } else if (webTrackId === track.id && webLoop) {
        const pos = webAudioPosition();
        refresh();
        void play({fadeIn: false, startAt: pos});
        return;
      }
    }
    refresh();
  }

  function armUnlock() {
    if (unlockArmed || !doc) return;
    unlockArmed = true;
    const unlock = event => {
      if (st.suspended) return;
      // 플레이어 단추를 누른 경우는 그 단추가 처리한다(바로 다시 멈추지 않도록).
      if (event.target?.closest?.('[data-music]')) return;
      unlockWebContextSync();
      doc.removeEventListener('pointerdown', unlock, true);
      doc.removeEventListener('keydown', unlock, true);
      unlockArmed = false;
      if (st.status === 'blocked' && !st.paused) void play({fadeIn: isTownActive()});
    };
    doc.addEventListener('pointerdown', unlock, true);
    doc.addEventListener('keydown', unlock, true);
  }

  function mediaSession() {
    const ms = globalThis.navigator?.mediaSession;
    const track = activeTrack();
    if (!ms || !track || typeof globalThis.MediaMetadata !== 'function') return;
    try {
      ms.metadata = new MediaMetadata({title: track.title, artist: 'NPSC 탑 등반', album: '배경 음악'});
      ms.setActionHandler('play', () => { if (st.status !== 'playing') toggle(); });
      ms.setActionHandler('pause', () => { if (st.status === 'playing') toggle(); });
      ms.setActionHandler('previoustrack', () => step(-1));
      ms.setActionHandler('nexttrack', () => step(1));
    } catch { /* 지원하지 않는 동작은 건너뛴다 */ }
  }

  // ---------------------------------------------------------------- 화면

  function ensurePanel() {
    if (panel || !doc) return panel;
    panel = doc.createElement('section');
    panel.className = 'mp-panel';
    panel.id = 'music-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '배경 음악');
    panel.hidden = true;
    panel.innerHTML = panelHTML(tracks);
    (doc.getElementById('game') || doc.body).append(panel);
    panel.querySelector('[data-mp="volume"]').addEventListener('input', event => setVolume(event.target.value));
    return panel;
  }

  function placePanel() {
    if (!panel || panel.hidden) return;
    const box = doc.getElementById('music-box');
    if (!box) { setOpen(false); return; }
    // 재생 창은 머리줄 상자 왼쪽 끝부터 오른쪽 단추 묶음 끝까지(= 오른쪽 칸 너비)에 맞춘다.
    const r = box.getBoundingClientRect();
    const util = box.parentElement?.querySelector('.top-util-group');
    const right = util ? util.getBoundingClientRect().right : r.right;
    const width = Math.max(270, Math.round(right - r.left));
    panel.style.top = `${Math.round(r.bottom + 6)}px`;
    panel.style.left = `${Math.max(8, Math.round(right - width))}px`;
    panel.style.right = 'auto';
    panel.style.width = `${width}px`;
  }

  function setOpen(open) {
    st.open = Boolean(open);
    if (st.open) ensurePanel();
    if (panel) panel.hidden = !st.open;
    refresh();
    placePanel();
  }

  function refresh({keepVolume = false} = {}) {
    if (!doc) return;
    const v = view();
    const box = doc.getElementById('music-box');
    if (box) {
      box.dataset.status = v.status;
      if (v.open) box.dataset.open = '1'; else delete box.dataset.open;
      if (v.muted) box.dataset.muted = '1'; else delete box.dataset.muted;
      box.innerHTML = boxInner(v);
    }
    if (!panel) return;
    const playing = v.status === 'playing';
    panel.dataset.status = v.status;
    if (v.muted) panel.dataset.muted = '1'; else delete panel.dataset.muted;
    panel.querySelector('[data-mp="title"]').textContent = v.status === 'error' ? '음악을 불러오지 못함' : v.title;
    const moodEl = panel.querySelector('[data-mp="mood"]');
    if (moodEl) {
      moodEl.textContent = v.townTrack
        ? `현장 선율 · ${v.gaplessLoop ? '무끊김 공명' : '지역 테마'}`
        : `등반자 오르골 · ${v.repeatOne ? '한 곡 되감기' : '연속 연주'}`;
    }
    updateTime();
    const toggleBtn = panel.querySelector('[data-mp="toggle"]');
    toggleBtn.innerHTML = playing ? ICON.pause(15) : ICON.play(15);
    toggleBtn.setAttribute('aria-label', playing ? '일시정지' : '재생');
    toggleBtn.title = playing ? '일시정지' : '재생';
    panel.querySelector('[data-music="repeat"]').setAttribute('aria-pressed', String(v.repeatOne));
    const mute = panel.querySelector('[data-mp="mute"]');
    mute.setAttribute('aria-pressed', String(v.muted));
    mute.setAttribute('aria-label', v.muted ? '소리 켜기' : '음소거');
    mute.innerHTML = v.muted ? ICON.muted(14) : ICON.sound(14);
    const vol = panel.querySelector('[data-mp="volume"]');
    if (!keepVolume) vol.value = String(v.volume);
    vol.style.setProperty('--mp-vol', `${v.muted ? 0 : v.volume}%`);
    panel.querySelectorAll('[data-music="mode"]').forEach(btn => {
      const on = btn.dataset.mode === v.mode;
      btn.setAttribute('aria-pressed', String(on));
      btn.classList.toggle('is-on', on);
    });
    panel.querySelectorAll('.mp-trk').forEach((btn, i) => {
      const current = !v.townTrack && i === st.index;
      btn.classList.toggle('is-on', current);
      btn.classList.toggle('is-playing', current && playing && !v.muted);
      if (current) btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current');
    });
  }

  function updateTime() {
    if (!panel || panel.hidden) return;
    const duration = st.duration || 0;
    const ratio = duration ? Math.min(1, st.time / duration) : 0;
    panel.querySelector('[data-mp="time"]').textContent = `${formatMusicTime(st.time)} / ${formatMusicTime(duration)}`;
    panel.querySelector('[data-mp="progress"]').style.width = `${(ratio * 100).toFixed(2)}%`;
    panel.querySelector('[data-mp="line"]').setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }

  function view() {
    const active = activeTrack();
    const townTrack = currentTownTrack();
    return {
      status: st.status,
      open: st.open,
      title: active?.title || '',
      trackId: active?.id || null,
      index: st.index,
      mode: st.mode,
      place: st.place,
      townTrack: townTrack?.id || null,
      gaplessLoop: Boolean(webTrackId && webLoop && active?.id === webTrackId),
      volume: st.volume,
      muted: st.muted,
      repeatOne: st.repeatOne,
      paused: st.paused,
    };
  }

  function seekTo(ratio) {
    if (!st.duration) return;
    if (webTrackId && webLoop) {
      const nextPos = Math.min(webLoop.loopEnd - 0.25, Math.max(0, ratio * webLoop.loopEnd));
      webPausedOffset = nextPos;
      st.time = nextPos;
      updateTime();
      if (webSource) startWebSource(webLoop, nextPos, {fadeIn: false});
      return;
    }
    audio.currentTime = Math.min(st.duration - 0.25, Math.max(0, ratio * st.duration));
    st.time = audio.currentTime;
    updateTime();
  }

  // ---------------------------------------------------------------- 이벤트

  audio.addEventListener('timeupdate', () => { if (!seeking) { st.time = audio.currentTime; updateTime(); } });
  audio.addEventListener('loadedmetadata', () => { st.duration = audio.duration; updateTime(); });
  audio.addEventListener('durationchange', () => { st.duration = audio.duration; updateTime(); });
  audio.addEventListener('ended', () => {
    if (isTownActive()) {
      audio.currentTime = 0;
      void play();
      return;
    }
    if (!st.repeatOne) select(nextTrackIndex(st.index, 1, tracks.length));
  });
  audio.addEventListener('pause', () => { if (st.status === 'playing' && !audio.ended && !webSource) setStatus('paused'); });
  audio.addEventListener('play', () => { if (st.status === 'paused') setStatus('playing'); });

  if (doc) {
    doc.addEventListener('click', event => {
      const target = event.target?.closest?.('[data-music]');
      if (!target) {
        if (st.open && panel && !panel.contains(event.target) && !doc.getElementById('music-box')?.contains(event.target)) setOpen(false);
        return;
      }
      const act = target.dataset.music;
      if (act === 'toggle') toggle();
      else if (act === 'next') step(1);
      else if (act === 'prev') step(-1);
      else if (act === 'open') setOpen(!st.open);
      else if (act === 'repeat') toggleRepeat();
      else if (act === 'mute') toggleMute();
      else if (act === 'mode') setMode(target.dataset.mode);
      else if (act === 'pick') select(Number(target.dataset.index));
      else if (act === 'seek') {
        const r = target.getBoundingClientRect();
        if (r.width) seekTo((event.clientX - r.left) / r.width);
      }
    });
    doc.addEventListener('keydown', event => {
      if (event.key === 'Escape' && st.open) {
        setOpen(false);
        doc.querySelector('#music-box [data-music="open"]')?.focus({preventScroll: true});
        return;
      }
      const line = event.target?.closest?.('[data-mp="line"]');
      if (line && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault();
        if (st.duration) seekTo((st.time + (event.key === 'ArrowRight' ? 5 : -5)) / st.duration);
      }
    });
  }
  win?.addEventListener?.('resize', placePanel);

  const api = {
    view,
    play,
    pause,
    toggle,
    next: () => step(1),
    prev: () => step(-1),
    select,
    setMode,
    setPlace,
    setSuspended,
    setVolume,
    toggleMute,
    toggleRepeat,
    setOpen,
    refresh,
    audio,
  };
  if (autoplay && !st.paused && tracks.length) void play({fadeIn: isTownActive()});
  return api;
}

export function initMusicPlayer(options = {}) {
  if (player) return player;
  player = createMusicPlayer(options);
  return player;
}

export function syncMusicLoading(loading) {
  player?.setSuspended?.(loading);
}

export function syncMusicPlace(placeId) {
  player?.setPlace?.(placeId);
}

export function setMusicMode(mode) {
  if (player) {
    player.setMode(mode);
    return player.view().mode;
  }
  const storage = (() => { try { return globalThis.localStorage; } catch { return null; } })();
  const next = mode === 'playlist' ? 'playlist' : 'town';
  writeMusicPrefs(storage, {...readMusicPrefs(storage), mode: next});
  return next;
}

export function getMusicMode() {
  if (player) return player.view().mode;
  const storage = (() => { try { return globalThis.localStorage; } catch { return null; } })();
  return readMusicPrefs(storage).mode;
}

export function nextMusicTrack() {
  if (!player) return '';
  player.next();
  return player.view()?.title || '';
}
