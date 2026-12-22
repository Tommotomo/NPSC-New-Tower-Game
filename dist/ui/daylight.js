// 메인 화면 시간대 빛 연출 (A안 · 해의 궤도).
// 기획 · 수치: 프로젝트 문서 claude/DAYLIGHT-MAIN-SCREEN-PLAN.md, 미리보기 「메인 화면 시간대 빛 연출 · A안」.
//
// - 해는 05시에 왼쪽 아래에서 떠서 12시에 화면 꼭대기를 지나 19시에 오른쪽으로 진다.
//   달은 해 질 무렵(19시) 떠서 22시 반에 꼭대기, 05시에 진다. 캐릭터들이 자정 전에 잠들어도 높이 뜬 달을 보게(12월 19일 사용자 요청).
// - 달은 게임 날짜에 따라 차고 기운다(삭망월 29.53일). 보름에는 달무리가 넓어지고 별이 옅어지며, 삭에는 달무리가 줄고 별이 또렷하다.
// - 빛은 게임 시각(worldTime)에서 계산한다. 새벽(03:30–05:00) · 땅거미(19:00–20:30)로 밤과 낮을 잇는다.
//   시간대 판정 넷(아침 · 낮 · 저녁 · 밤)은 world-clock.js 그대로이고, 여기서는 빛만 다룬다.
// - 층 순서: 장소 그림(.play-desk::before) → .d3-sky(먹색 · 빛 · 구름 · 안개 · 캔버스 · 궤도) → .d3-grain → 화면 요소.
//   켜져 있을 때는 책상의 ::after(주황 모서리 빛 · 궤도 원)를 끄고, 같은 먹색 그라데이션을 .d3-sky 맨 아래에 둔다.
// - 탑 층과 바깥 마을에서 모두 켜고, 실내(대기실 · 중앙 홀 · 관문) · 바깥 던전에서만 끈다.
// - 시각이 바뀌면 지난 시각 → 새 시각으로 미끄러진다(움직임 줄이기면 바로). 매 프레임 바뀌는 것은 불투명도와 캔버스뿐이다.
// - 설정 › 화면 · 소리 › 외관: 「시간대에 따라 바탕 바꾸기」(전체, 끄면 예전 바탕)와
//   「해의 궤도 표시」(궤도선 · 해 · 달 · 렌즈 잔광만 숨김, 빛은 그대로 바뀜).

import {worldEpochMinutes, worldTime, worldWeather} from '../game/world-clock.js';

export const DAYLIGHT_KEY = 'npsc:tower:daylight:v1';
export const SUN_ORBIT_KEY = 'npsc:tower:sun-orbit:v1';

function storage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

/* 「시간대에 따라 바탕 바꾸기」 전체 스위치. 끄면 예전 바탕(주황 모서리 빛 · 궤도 원)과 윗줄 장식선으로 돌아간다. */
export const daylightPrefs = {
  get(store = storage()) {
    try { return store?.getItem(DAYLIGHT_KEY) !== 'off'; } catch { return true; }
  },
  set(on, store = storage()) {
    try { store?.setItem(DAYLIGHT_KEY, on ? 'on' : 'off'); } catch {}
    return Boolean(on);
  },
};

export const sunOrbitPrefs = {
  get(store = storage()) {
    try { return store?.getItem(SUN_ORBIT_KEY) !== 'off'; } catch { return true; }
  },
  set(on, store = storage()) {
    try { store?.setItem(SUN_ORBIT_KEY, on ? 'on' : 'off'); } catch {}
    return Boolean(on);
  },
};

/* ---------- 빛 열쇠값 ----------
   시각마다: 빛 색(r,g,b) · 해빛 · 왼쪽 번짐 · 오른쪽 번짐 · 어둠 · 그림 밝기 · 채도 · 햇살 · 별 · 물안개 ·
   새벽 지평 · 노을 지평 · 먼지 · 구름 그림자 · 등불. 사이는 직선으로 잇는다. */
const FIELDS = ['r','g','b','glow','washL','washR','dark','artBright','artSat','beams','stars','mist','dawn','dusk','dust','clouds','lantern'];
export const LIGHT_KEYS = Object.freeze([
  [0,    150,170,255, 0,  0,  0,  .56,.42,.55, 0,  1,  .10,0,  0,  0,  0,  1],
  [3.0,  150,170,255, 0,  0,  0,  .56,.42,.55, 0,  1,  .12,0,  0,  0,  0,  1],
  [3.5,  150,165,250, 0,  .04,0,  .52,.44,.56, 0,  .95,.18,.14,0,  0,  0,  .95],
  [4.2,  160,172,245, .10,.14,0,  .42,.50,.60, 0,  .6, .26,.42,0,  .05,0,  .85],
  [4.7,  178,182,240, .22,.26,0,  .33,.56,.64, .08,.22,.32,.68,0,  .12,0,  .6],
  [5.0,  175,195,255, .32,.36,0,  .27,.60,.68, .18,.08,.34,.72,0,  .2, 0,  .45],
  [6.0,  160,195,255, .36,.42,0,  .15,.66,.72, .40,0,  .22,.38,0,  .38,.08,.1],
  [7.5,  200,222,255, .25,.16,0,  .06,.74,.80, .40,0,  .09,.10,0,  .48,.14,0],
  [9.0,  240,240,250, .16,.03,0,  .02,.82,.86, .30,0,  .02,0,  0,  .5, .16,0],
  [12,   255,244,214, .16,0,  0,  0,  .90,.95, .52,0,  0,  0,  0,  .7, .16,0],
  [14,   255,236,195, .17,0,  .03,.01,.88,.94, .40,0,  0,  0,  0,  .6, .16,0],
  [16,   255,214,150, .22,0,  .10,.05,.80,.95, .36,0,  0,  0,  .05,.55,.14,0],
  [17.5, 255,165,90,  .34,0,  .22,.14,.70,.95, .46,0,  .02,0,  .30,.55,.10,.1],
  [18.5, 255,112,62,  .42,0,  .34,.28,.60,.88, .30,.05,.06,0,  .62,.35,0,  .5],
  [19,   240,105,80,  .32,0,  .28,.34,.55,.82, .10,.15,.08,0,  .68,.15,0,  .7],
  [19.7, 190,120,170, .10,0,  .14,.46,.48,.66, 0,  .55,.08,0,  .32,0,  0,  .9],
  [20.5, 150,170,255, 0,  0,  0,  .55,.43,.56, 0,  .92,.08,0,  .04,0,  0,  1],
  [24,   150,170,255, 0,  0,  0,  .56,.42,.55, 0,  1,  .10,0,  0,  0,  0,  1],
]);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, f) => a + (b - a) * f;
const wrapHour = hour => ((Number(hour) % 24) + 24) % 24;

export function sampleLight(hour) {
  const h = wrapHour(hour);
  let row = LIGHT_KEYS[LIGHT_KEYS.length - 1];
  for (let i = 1; i < LIGHT_KEYS.length; i++) {
    if (h <= LIGHT_KEYS[i][0]) {
      const a = LIGHT_KEYS[i - 1], b = LIGHT_KEYS[i], f = (h - a[0]) / ((b[0] - a[0]) || 1);
      row = a.map((v, j) => lerp(v, b[j], f));
      break;
    }
  }
  const light = {hour:h};
  FIELDS.forEach((name, i) => { light[name] = row[i + 1]; });
  return light;
}

/* 날씨: 흐림 · 비에는 해빛과 햇살 · 별을 줄이고, 안개에는 물안개를 더한다. */
const WEATHER_MOD = Object.freeze({
  'partly-cloudy': {clouds:1.5},
  windy: {clouds:1.3},
  overcast: {glow:.6, beams:.25, dust:.4, stars:.25, clouds:.4, washL:.7, washR:.7, dawn:.6, dusk:.6},
  mist: {beams:.6, stars:.5, mistAdd:.12},
  rain: {glow:.5, beams:0, dust:0, stars:.1, clouds:0, washL:.6, washR:.6, dawn:.5, dusk:.5, mistAdd:.10, darkAdd:.06, artSat:.8, artBright:.88},
  // 소나기 · 눈 · 함박눈: 계절 날씨(world-clock.js weatherTableFor)에서 나온다.
  shower: {glow:.32, beams:0, dust:0, stars:0, clouds:0, washL:.45, washR:.45, dawn:.4, dusk:.4, mistAdd:.2, darkAdd:.12, artSat:.68, artBright:.76},
  snow: {glow:.6, beams:.15, dust:0, stars:.25, clouds:0, washL:.75, washR:.75, dawn:.7, dusk:.7, mistAdd:.14, darkAdd:-.03, artSat:.6},
  'heavy-snow': {glow:.42, beams:0, dust:0, stars:0, clouds:0, washL:.6, washR:.6, dawn:.55, dusk:.55, mistAdd:.28, artSat:.5, artBright:.9},
});

/* 비 · 눈: 날씨마다 무엇이 얼마나 내리는지(0–1). rain 가랑비 · shower 소나기 · snow 눈 · heavy-snow 함박눈. */
const PRECIP = Object.freeze({
  rain: {kind:'rain', amount:.42},
  shower: {kind:'rain', amount:1},
  snow: {kind:'snow', amount:.5},
  'heavy-snow': {kind:'snow', amount:1},
});
export function precipitation(weatherId) {
  return PRECIP[weatherId] || {kind:null, amount:0};
}

export function weatherLight(light, weatherId) {
  const mod = WEATHER_MOD[weatherId];
  if (!mod) return light;
  const out = {...light};
  for (const [key, value] of Object.entries(mod)) {
    if (key === 'mistAdd') out.mist = clamp(out.mist + value, 0, 1);
    else if (key === 'darkAdd') out.dark = clamp(out.dark + value, 0, 1);
    else out[key] = clamp(out[key] * value, 0, 1);
  }
  return out;
}

/* ---------- 해 · 달의 길 ----------
   가운데 (50%, 104%), 가로 반지름 56%, 세로 98%인 타원의 위쪽 반.
   해: 05–12시가 앞 절반, 12–19시가 뒤 절반. 달: 19–22:30이 앞 절반(빨리 오른다), 22:30–05시가 뒤 절반. */
export const ORBIT = Object.freeze({cx:50, rx:56, cy:104, ry:98});
export const arcPoint = t => [ORBIT.cx - ORBIT.rx * Math.cos(Math.PI * t), ORBIT.cy - ORBIT.ry * Math.sin(Math.PI * t)];
export const SUNSET = 19;
export const MOON_TOP = 22.5;
export function sunT(hour) {
  const h = wrapHour(hour);
  if (h < 5 || h >= SUNSET) return null;
  return h < 12 ? (h - 5) / 7 * .5 : .5 + (h - 12) / (SUNSET - 12) * .5;
}
export function moonT(hour) {
  const h = wrapHour(hour);
  if (h >= 5 && h < SUNSET) return null;
  const since = h >= SUNSET ? h - SUNSET : h + 24 - SUNSET, rise = MOON_TOP - SUNSET;
  return since <= rise ? since / rise * .5 : .5 + (since - rise) / (24 - MOON_TOP + 5) * .5;
}

/* ---------- 달의 위상 ----------
   게임 달력은 실제 날짜를 쓰므로 실제 삭망월(29.530588853일)과 2000년 1월 6일 18:14(UTC)의 삭을 기준으로 센다.
   위상 0 = 삭, .25 = 상현, .5 = 보름, .75 = 하현. 밝은 넓이는 (1 − cos 2πp) / 2. */
export const MOON_CYCLE_DAYS = 29.530588853;
const MOON_EPOCH_MINUTES = Date.UTC(2000, 0, 6, 18, 14) / 60_000;
export const MOON_DISC = 16;
export function moonPhase(epochMinutes) {
  const days = (Number(epochMinutes) - MOON_EPOCH_MINUTES) / 1440;
  if (!Number.isFinite(days)) return .5;
  const p = (days / MOON_CYCLE_DAYS) % 1;
  return p < 0 ? p + 1 : p;
}
export const moonLit = phase => (1 - Math.cos(2 * Math.PI * phase)) / 2;
const MOON_NAMES = ['삭', '초승달', '상현달', '차는 달', '보름달', '기우는 달', '하현달', '그믐달'];
export function moonPhaseName(phase) {
  const p = ((Number(phase) % 1) + 1) % 1;
  return MOON_NAMES[Math.round(p * 8) % 8];
}
/* 밝은 쪽 모양을 원반 크기에 맞춘 clip-path 값으로. 차는 달(오른쪽이 밝다) 기준이고, 기우는 달은 moonFlip으로 좌우를 뒤집는다. */
export function moonClipPath(phase, size = MOON_DISC) {
  const p = ((Number(phase) % 1) + 1) % 1, q = p < .5 ? p : 1 - p, r = size / 2;
  if (q < .012) return 'circle(0px)';
  if (q > .488) return 'circle(50%)';
  const rx = Math.abs(Math.cos(2 * Math.PI * q)) * r;
  return "path('M" + r + ' 0 A' + r + ' ' + r + ' 0 0 1 ' + r + ' ' + size + ' A' + rx.toFixed(2) + ' ' + r + ' 0 0 ' + (q < .25 ? 0 : 1) + ' ' + r + " 0 Z')";
}
export const moonFlip = phase => (((Number(phase) % 1) + 1) % 1 > .5 ? 'scaleX(-1)' : 'none');

/* 해(또는 해가 뜨기 전 · 진 뒤의 지평 자리)의 화면 위치 [x%, y%]. */
export function sunPosition(hour) {
  const h = wrapHour(hour), t = sunT(h);
  return arcPoint(t !== null ? t : (h >= SUNSET || h < 3) ? 1.02 : -.02);
}

/* 읽기 그늘: 빛이 센 쪽 칸(아침 왼쪽 · 저녁 오른쪽) 뒤에만 옅게 까는 그늘의 세기(0–1).
   그 쪽 번짐 + 해가 그 쪽에 있을수록의 해빛 + 그림이 기본보다 밝아진 만큼. 밤에는 0. */
export function sideShade(light, sunX) {
  const left = clamp((30 - sunX) / 30, 0, 1), right = clamp((sunX - 70) / 30, 0, 1), lift = Math.max(0, light.artBright - .72);
  return {
    left:clamp(light.washL + light.glow * left * .8 + lift, 0, 1),
    right:clamp(light.washR + light.glow * right * .8 + lift, 0, 1),
  };
}

/* 해가 왼쪽 · 오른쪽 칸 뒤(윗줄 아래)를 지나는 정도(0–1). 이때 해 원반 · 잔광을 조금 줄여 글자를 가리지 않게 한다. */
export function sunBehindColumn(x, y) {
  const side = Math.max(clamp((30 - x) / 6, 0, 1), clamp((x - 70) / 6, 0, 1));
  return side * clamp((y - 6) / 6, 0, 1);
}

const PHASES = [[0,'밤'],[3.5,'새벽'],[5,'해돋이'],[6.5,'아침'],[9,'낮'],[11,'한낮'],[13.5,'오후'],[16.5,'저녁'],[17.5,'해넘이'],[19,'땅거미'],[20.5,'밤']];
export function lightPhase(hour) {
  const h = wrapHour(hour);
  let name = '밤';
  for (const [start, label] of PHASES) if (h >= start) name = label;
  return name;
}

/* 해가 보일 곳인가: 탑 층과 바깥 마을에서 켜고, 실내는 끈다. 바깥 던전은 책상의 is-outer-dungeon으로 sync에서 거른다. */
export function daylightApplies(state) {
  if (!state?.clock || typeof state.place !== 'string') return false;
  try { if (worldWeather(state).indoor) return false; } catch { return false; }
  return true;
}

export function daylightHour(state) {
  const t = worldTime(state);
  return t.hour + t.minute / 60;
}

/* 윗줄 시각 앞 장식: 빛 연출이 켜져 있으면 작은 궤도, 꺼져 있으면 예전 장식선. */
export function topClockMarkHTML(hour, on = daylightPrefs.get()) {
  return on ? sunDialHTML(hour) : '<span class="top-d3-line" aria-hidden="true"></span>';
}

/* 윗줄 시각 앞의 작은 궤도(30×17). 반원 · 지평선은 CSS, 점의 자리와 색만 여기서 준다.
   해는 따뜻한 흰빛, 새벽은 연보라, 달은 푸른 흰빛. */
export function sunDialHTML(hour) {
  const h = wrapHour(hour), t = sunT(h), m = moonT(h);
  const p = t !== null ? t : (m !== null ? m : 0);
  const x = (15 - 13 * Math.cos(Math.PI * p)) / 30 * 100, y = (15.5 - 12.5 * Math.sin(Math.PI * p)) / 17 * 100;
  const tone = t !== null ? 'sun' : (h >= 3.5 && h < 5) ? 'dawn' : 'moon';
  return '<span class="top-d3-sun" data-tone="' + tone + '" style="--sun-x:' + x.toFixed(1) + '%;--sun-y:' + y.toFixed(1) + '%" aria-hidden="true"><i></i></span>';
}

/* ---------- 화면 ---------- */
const TICK_HOURS = [5, 9, 12, 17, SUNSET];
const SKY_MARKUP = '<i class="d3-sky-hzl"></i><i class="d3-sky-hzr"></i>'
  + '<i class="d3-sky-wash is-l"></i><i class="d3-sky-wash is-r"></i><i class="d3-sky-glow"></i><i class="d3-sky-mglow"></i>'
  + '<i class="d3-sky-clouds"></i><i class="d3-sky-mist is-a"></i><i class="d3-sky-mist is-b"></i>'
  + '<canvas class="d3-sky-ray"></canvas><i class="d3-sky-dark"></i><i class="d3-sky-veil is-rain"></i><i class="d3-sky-veil is-snow"></i>'
  + '<i class="d3-sky-base"></i><canvas class="d3-sky-pt"></canvas><i class="d3-sky-lantern"></i>'
  + '<div class="d3-sky-orb"><canvas class="d3-sky-line"></canvas>'
  + '<i class="d3-sky-ghost"></i><i class="d3-sky-ghost"></i><i class="d3-sky-ghost"></i>'
  + '<div class="d3-sky-sun"><i class="is-co"></i><i class="is-co2"></i><i class="is-disc"></i></div>'
  + '<div class="d3-sky-moon"><i class="is-co"></i><i class="is-disc"></i><i class="is-lit"></i></div></div>';

const STAR_COLORS = ['250,251,255', '208,224,255', '255,233,198', '255,198,172'];
// 렌즈 잔광은 해와 화면 가운데 사이에만 둔다(가운데를 넘어 반대편에 두면 해가 둘로 보인다).
const GHOSTS = [[.35, 40, .08], [.62, 18, .12], [.9, 70, .05]];

function seeded(seed) {
  let v = seed >>> 0 || 1;
  return () => (v = (v * 16807) % 2147483647) / 2147483647;
}

export function createDaylight({doc = globalThis.document, win = globalThis.window} = {}) {
  if (!doc || !win) return {sync() {}, setOrbit() {}, setEnabled() {}, stop() {}};
  const reduceQuery = win.matchMedia?.('(prefers-reduced-motion: reduce)');
  const rnd = seeded(20261219);
  const range = (a, b) => a + rnd() * (b - a);
  const beams = Array.from({length:9}, (_, i) => ({o:-1 + 2 * i / 8 + range(-.06, .06), w:range(.018, .048),
    p:[range(0, 6.3), range(0, 6.3), range(0, 6.3), range(0, 6.3)], f:[range(.07, .16), range(.19, .33), range(.11, .23), range(.13, .29)]}));
  const dust = Array.from({length:90}, () => ({x:rnd(), y:rnd(), r:range(.6, 2), vx:range(-4, 7), vy:range(-3, 2), p:range(0, 6.3), f:range(.3, .9)}));
  const stars = Array.from({length:140}, () => {
    const q = rnd();
    return {x:rnd(), y:.47 * Math.pow(rnd(), 1.5), r:range(.45, 1.1), f:range(.5, 2.2), p:range(0, 6.3), tc:q < .55 ? 0 : q < .85 ? 1 : q < .95 ? 2 : 3, big:false, L:0};
  });
  stars.slice(0, 7).forEach(star => { star.r = range(1.15, 1.6); star.big = true; star.L = range(7, 15); star.tc = rnd() < .6 ? 0 : 1; star.y = range(.02, .35); });

  let lensCv = null, cLens = null, prisms = [], flare = null, nextFlare = 8, prismSprites = null, paperRect = null, lensMask = null, lensMaskKey = '';
  // 비 · 눈: 내리는 양은 날씨가 바뀌면 몇 초에 걸쳐 따라간다(갑자기 쏟아지거나 끊기지 않게).
  let paperEdge = null, paperEdgeKey = '', sheetImg = null, sheetSrc = '';
  let precip = {kind:null, amount:0}, snowHeavy = false, rainLevel = 0, snowLevel = 0, splashes = [], edgeDrops = [], glassDrops = [], residue = [], microDrops = [], capLevel = 0;
  let dropSprites = [], crystalSprites = [], crystalSoft = [], clumpSprites = [], clumpSoft = [];
  const fx = {glass:true, caps:true};
  const raindrops = Array.from({length:340}, () => ({x:rnd(), y:rnd(), z:range(.3, 1), len:range(12, 26), spd:range(900, 1300)}));
  const flakes = Array.from({length:320}, () => ({x:rnd(), y:rnd(), z:Math.pow(rnd(), .8) * .75 + .25, f:range(.3, 1), p:range(0, 6.3), v:Math.floor(rnd() * 6), c:rnd(), rot:range(0, 6.3), spin:range(-.9, .9), tumble:range(.4, 1.3)}));
  const nearFlakes = Array.from({length:14}, () => ({x:rnd(), y:rnd(), r:range(9, 17), spd:range(70, 120), f:range(.4, .9), p:range(0, 6.3), v:Math.floor(rnd() * 6), c:rnd(), rot:range(0, 6.3), spin:range(-.7, .7)}));
  let sky = null, desk = null, cvRay = null, cRay = null, cvPt = null, cPt = null, cvLine = null, cLine = null, orbitPts = [], emRgb = '136,173,250';
  let glowEl = null, lanternEl = null, ghostEls = [], sprites = null, skyLayer = null;
  let W = 0, H = 0, ptScale = 1, cum = [], orbitN = 140;
  let light = null, hourNow = null, sun = {x:0, y:0, up:false}, rayOrigin = null, beamNow = [];
  // 달: 지금 위상(0–1) · 밝은 넓이(0–1) · 하늘에 떠 있는 정도(0–1). 별빛은 밝은 달이 떠 있을수록 옅어진다.
  let moonLitEl = null, moonPhaseNow = null, moonLitNow = .5, moonUp = 0;
  let lastEpoch = null, tween = 0, raf = 0, lastFrame = 0, lastT = 0, meteor = null, nextMeteor = 6;
  let orbitOn = sunOrbitPrefs.get(), enabled = daylightPrefs.get(), active = false, weatherId = '', deskVarsKey = '';

  const reduced = () => Boolean(reduceQuery?.matches);

  function sprite(size, stops) {
    const c = doc.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    if (!x) return c;
    const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    x.fillStyle = g;
    x.fillRect(0, 0, size, size);
    return c;
  }
  function makeSprites() {
    const glow = sprite(40, [[0,'rgba(210,225,255,.95)'],[.08,'rgba(170,198,255,.55)'],[.25,'rgba(115,150,250,.16)'],[.55,'rgba(90,120,235,.04)'],[1,'rgba(80,110,230,0)']]);
    const cross = doc.createElement('canvas');
    cross.width = cross.height = 128;
    const x = cross.getContext('2d');
    if (x) {
      x.globalCompositeOperation = 'lighter';
      for (const horizontal of [true, false]) {
        const g = horizontal ? x.createLinearGradient(0, 0, 128, 0) : x.createLinearGradient(0, 0, 0, 128);
        g.addColorStop(0,'rgba(170,195,255,0)'); g.addColorStop(.42,'rgba(200,218,255,.55)'); g.addColorStop(.5,'rgba(245,248,255,1)');
        g.addColorStop(.58,'rgba(200,218,255,.55)'); g.addColorStop(1,'rgba(170,195,255,0)');
        x.fillStyle = g;
        if (horizontal) x.fillRect(0, 63.4, 128, 1.2); else x.fillRect(63.4, 0, 1.2, 128);
      }
    }
    return {glow, cross};
  }

  /* 은하수: 위쪽을 비스듬히 가로지르는 옅은 푸른 · 보랏빛 띠와 아주 작은 별가루. 크기가 바뀔 때만 다시 그린다. */
  function buildSkyLayer() {
    const k = ptScale, h = Math.round(H * .58);
    const c = doc.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d');
    if (!x) return null;
    x.setTransform(k, 0, 0, k, 0, 0);
    x.globalCompositeOperation = 'lighter';
    const R = seeded(7), G = () => (R() + R() + R() - 1.5) / 1.5, sx = W / 1440;
    x.translate(W / 2, h * .45);
    x.rotate(Math.atan2(-h * .72, W * 1.04));
    x.scale(sx, sx);
    const cols = ['105,128,235', '150,118,225', '90,150,235', '125,140,240'];
    for (let i = 0; i < 46; i++) {
      const px = -860 + R() * 1720, py = G() * 38, rx = 110 + R() * 170, ry = 26 + R() * 36, col = cols[i % 4], al = .035 + R() * .05;
      x.save(); x.translate(px, py); x.scale(rx / ry, 1);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, ry);
      g.addColorStop(0, 'rgba(' + col + ',' + al + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, ry, 0, 6.283); x.fill(); x.restore();
    }
    for (let i = 0; i < 1100; i++) {
      const px = -880 + R() * 1760, py = G() * 52, r = (.25 + R() * .45) / sx, al = .10 + R() * .38;
      x.fillStyle = 'rgba(' + (R() < .7 ? '235,240,255' : '185,205,255') + ',' + al + ')';
      x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill();
    }
    return {canvas:c, h};
  }

  function build() {
    sky = doc.createElement('div');
    sky.className = 'd3-sky';
    sky.setAttribute('aria-hidden', 'true');
    sky.innerHTML = SKY_MARKUP;
    cvRay = sky.querySelector('.d3-sky-ray');
    cvPt = sky.querySelector('.d3-sky-pt');
    cRay = cvRay.getContext?.('2d') || null;
    cPt = cvPt.getContext?.('2d') || null;
    cvLine = sky.querySelector('.d3-sky-line');
    cLine = cvLine.getContext?.('2d') || null;
    glowEl = sky.querySelector('.d3-sky-glow');
    lanternEl = sky.querySelector('.d3-sky-lantern');
    ghostEls = [...sky.querySelectorAll('.d3-sky-ghost')];
    moonLitEl = sky.querySelector('.d3-sky-moon > .is-lit');
    sprites = makeSprites();
    sky.dataset.orbit = orbitOn ? 'on' : 'off';
    // 빛 번짐 층(프리즘 · 플레어): 화면 요소 위에 아주 옅게. 수첩을 펼치면 CSS가 숨긴다.
    lensCv = doc.createElement('canvas');
    lensCv.className = 'd3-sky-lens';
    lensCv.setAttribute('aria-hidden', 'true');
    cLens = lensCv.getContext?.('2d') || null;
    prismSprites = makePrismSprites();
    makeWeatherSprites();
  }

  /* ---------- 비 · 눈 그림(한 번만 그려 두고 크기 · 각도만 바꿔 찍는다) ---------- */
  function canvasOf(size) {
    const c = doc.createElement('canvas');
    c.width = c.height = size;
    return [c, c.getContext('2d')];
  }
  function softened(src, px) {
    const [c, x] = canvasOf(src.width);
    if (!x) return src;
    if ('filter' in x) { x.filter = 'blur(' + px + 'px)'; x.drawImage(src, 0, 0); x.filter = 'none'; }
    else { x.globalAlpha = .5; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) x.drawImage(src, dx * px, dy * px); }
    return c;
  }
  /* 유리 물방울: 불규칙한 둥근 모양, 아래로 살짝 처짐. 그림자 · 몸통(아래가 밝은 굴절) · 위쪽 어두운 띠 · 아래 안쪽 빛 테 · 테두리 · 하이라이트. */
  function makeDropSprite(seed) {
    const S = 72, R = 24, cx = 36, cy = 33, [c, x] = canvasOf(S);
    if (!x) return c;
    const r0 = seeded(seed * 97 + 11), pts = [];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, rr = R * (1 + (r0() - .5) * .12), sy = Math.sin(a);
      pts.push([Math.cos(a) * rr * (1 + (r0() - .5) * .05), sy * rr * (sy > 0 ? 1.08 : .95)]);
    }
    const path = () => {
      x.beginPath();
      for (let i = 0; i <= 16; i++) {
        const [ax, ay] = pts[i % 16], [bx, by] = pts[(i + 1) % 16], mx = (ax + bx) / 2, my = (ay + by) / 2;
        if (i === 0) x.moveTo(mx, my); else x.quadraticCurveTo(ax, ay, mx, my);
      }
      x.closePath();
    };
    x.save(); x.translate(cx - 1000, cy); x.shadowColor = 'rgba(0,0,0,.34)'; x.shadowBlur = 5; x.shadowOffsetX = 1001.5; x.shadowOffsetY = 2.5; path(); x.fillStyle = 'rgb(0,0,0)'; x.fill(); x.restore();
    x.save(); x.translate(cx, cy); path(); x.clip();
    const body = x.createRadialGradient(0, R * .35, 0, 0, R * .35, R * 1.3);
    body.addColorStop(0, 'rgba(232,242,255,.30)'); body.addColorStop(.55, 'rgba(160,182,212,.14)'); body.addColorStop(1, 'rgba(16,24,38,.34)');
    x.fillStyle = body; x.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6);
    const band = x.createLinearGradient(0, -R, 0, R * .15);
    band.addColorStop(0, 'rgba(8,12,22,.38)'); band.addColorStop(1, 'rgba(8,12,22,0)');
    x.fillStyle = band; x.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 1.5);
    x.save(); x.translate(0, R * .6); x.scale(1, .45);
    const caustic = x.createRadialGradient(0, 0, 0, 0, 0, R * .8);
    caustic.addColorStop(0, 'rgba(255,255,255,.55)'); caustic.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = caustic; x.beginPath(); x.arc(0, 0, R * .8, 0, 6.283); x.fill(); x.restore();
    for (let i = 0; i < 40; i++) {
      const a = r0() * 6.283, d = Math.sqrt(r0()) * R * .85;
      x.fillStyle = r0() < .5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)';
      x.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.2, 1.2);
    }
    x.restore();
    x.save(); x.translate(cx, cy); path();
    const rim = x.createLinearGradient(0, -R, 0, R);
    rim.addColorStop(0, 'rgba(0,0,0,.55)'); rim.addColorStop(.5, 'rgba(40,52,72,.28)'); rim.addColorStop(1, 'rgba(255,255,255,.5)');
    x.strokeStyle = rim; x.lineWidth = 1.5; x.stroke();
    x.strokeStyle = 'rgba(255,255,255,.38)'; x.lineWidth = 1.8; x.lineCap = 'round';
    x.beginPath(); x.arc(0, 0, R * .8, Math.PI * .18, Math.PI * .82); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.94)';
    x.beginPath(); x.ellipse(-R * .36, -R * .42, R * .25, R * .13, -.6, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(255,255,255,.7)'; x.beginPath(); x.arc(R * .3, -R * .52, 1.7, 0, 6.283); x.fill();
    x.fillStyle = 'rgba(255,255,255,.32)'; x.beginPath(); x.arc(R * .36, R * .44, R * .09, 0, 6.283); x.fill();
    x.restore();
    return c;
  }
  /* 눈 결정: 여섯 갈래. 0 가지 결정 · 1 판 결정 · 2 고사리 결정. 가지 길이 · 자리는 씨앗마다 다르다. */
  function makeCrystalSprite(seed) {
    const S = 96, L = S * .44, [c, x] = canvasOf(S);
    if (!x) return c;
    const r0 = seeded(seed * 131 + 7), type = seed % 3;
    x.translate(S / 2, S / 2);
    x.lineCap = 'round'; x.lineJoin = 'round';
    x.strokeStyle = 'rgba(255,255,255,.96)'; x.fillStyle = 'rgba(255,255,255,.92)';
    x.shadowColor = 'rgba(180,208,255,.9)'; x.shadowBlur = 3;
    const branches = [];
    const count = type === 2 ? 6 : 3 + Math.floor(r0() * 2);
    for (let i = 0; i < count; i++) branches.push([.28 + (i + r0() * .6) / count * .62, .2 + r0() * .25]);
    for (let arm = 0; arm < 6; arm++) {
      x.save(); x.rotate(arm * Math.PI / 3);
      if (type === 1) {
        x.lineWidth = S * .022; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L * .92); x.stroke();
        x.lineWidth = S * .016; x.beginPath(); x.moveTo(-L * .2, -L * .6); x.lineTo(0, -L * .74); x.lineTo(L * .2, -L * .6); x.stroke();
      } else {
        x.lineWidth = S * .028; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -L); x.stroke();
        x.lineWidth = S * (type === 2 ? .014 : .02);
        for (const [t, k] of branches) {
          const y = -t * L, bl = (1 - t) * L * (k + (type === 2 ? .25 : .35));
          x.beginPath(); x.moveTo(0, y); x.lineTo(-Math.sin(Math.PI / 3) * bl, y - Math.cos(Math.PI / 3) * bl);
          x.moveTo(0, y); x.lineTo(Math.sin(Math.PI / 3) * bl, y - Math.cos(Math.PI / 3) * bl); x.stroke();
        }
        x.beginPath(); x.moveTo(0, -L - 2.4); x.lineTo(2, -L + .6); x.lineTo(0, -L + 2.6); x.lineTo(-2, -L + .6); x.closePath(); x.fill();
      }
      x.restore();
    }
    x.shadowBlur = 0;
    const hex = (r, fill) => {
      x.beginPath();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + Math.PI / 6; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      x.closePath();
      if (fill) x.fill(); else x.stroke();
    };
    if (type === 1) { x.fillStyle = 'rgba(235,244,255,.38)'; hex(L * .62, true); x.lineWidth = 1.2; x.strokeStyle = 'rgba(255,255,255,.85)'; hex(L * .62, false); hex(L * .34, false); }
    x.fillStyle = 'rgba(255,255,255,.95)'; hex(S * .075, true);
    x.fillStyle = 'rgba(200,222,255,.8)'; hex(S * .035, true);
    for (let i = 0; i < 26; i++) {
      const a = Math.floor(r0() * 6) * Math.PI / 3, d = r0() * L * .9;
      x.fillStyle = 'rgba(255,255,255,' + (.4 + r0() * .6) + ')';
      x.fillRect(Math.sin(a) * d - .7, -Math.cos(a) * d - .7, 1.4, 1.4);
    }
    return c;
  }
  /* 함박눈 송이: 결정 여러 개가 엉긴 솜뭉치. 아래쪽 옅은 그늘로 부피, 가장자리 결정 조각과 알갱이로 결. */
  function makeClumpSprite(seed) {
    const S = 96, [c, x] = canvasOf(S);
    if (!x) return c;
    const r0 = seeded(seed * 53 + 3), lobes = [];
    for (let i = 0; i < 11 + Math.floor(r0() * 5); i++) { const a = r0() * 6.283, d = Math.sqrt(r0()) * S * .2; lobes.push([Math.cos(a) * d, Math.sin(a) * d, S * (.08 + r0() * .09)]); }
    x.translate(S / 2, S / 2);
    for (const [lx, ly, lr] of lobes) {
      const g = x.createRadialGradient(lx + 1.5, ly + 2, 0, lx + 1.5, ly + 2, lr);
      g.addColorStop(0, 'rgba(178,196,222,.45)'); g.addColorStop(1, 'rgba(178,196,222,0)');
      x.fillStyle = g; x.beginPath(); x.arc(lx + 1.5, ly + 2, lr, 0, 6.283); x.fill();
    }
    for (const [lx, ly, lr] of lobes) {
      const g = x.createRadialGradient(lx - lr * .2, ly - lr * .25, 0, lx, ly, lr);
      g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.6, 'rgba(246,250,255,.7)'); g.addColorStop(1, 'rgba(240,246,255,0)');
      x.fillStyle = g; x.beginPath(); x.arc(lx, ly, lr, 0, 6.283); x.fill();
    }
    x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineCap = 'round'; x.lineWidth = 1.3;
    for (let i = 0; i < 9; i++) {
      const a = r0() * 6.283, d = S * (.2 + r0() * .12), sx = Math.cos(a) * d, sy = Math.sin(a) * d, L = S * (.05 + r0() * .05);
      x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx + Math.cos(a) * L, sy + Math.sin(a) * L);
      x.moveTo(sx + Math.cos(a) * L * .5, sy + Math.sin(a) * L * .5); x.lineTo(sx + Math.cos(a + .9) * L * .45 + Math.cos(a) * L * .5, sy + Math.sin(a + .9) * L * .45 + Math.sin(a) * L * .5);
      x.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const a = r0() * 6.283, d = Math.sqrt(r0()) * S * .3;
      x.fillStyle = r0() < .6 ? 'rgba(255,255,255,.6)' : 'rgba(170,190,220,.35)';
      x.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1.2, 1.2);
    }
    return c;
  }
  function makeWeatherSprites() {
    dropSprites = Array.from({length:6}, (_, i) => makeDropSprite(i + 1));
    crystalSprites = Array.from({length:6}, (_, i) => makeCrystalSprite(i + 1));
    crystalSoft = crystalSprites.map(c => softened(c, 2.2));
    clumpSprites = Array.from({length:4}, (_, i) => makeClumpSprite(i + 1));
    clumpSoft = clumpSprites.map(c => softened(c, 2.6));
  }
  /* 유리에 맺힌 잔물방울: 화면 크기가 바뀔 때만 자리를 다시 잡는다. 작은 것이 대부분, 큰 것 몇. */
  function placeMicroDrops() {
    const r0 = seeded(4242), n = Math.round(W * H / 6500);
    microDrops = Array.from({length:n}, () => ({x:r0() * W, y:r0() * H, r:.6 + Math.pow(r0(), 2.6) * 2.6, v:Math.floor(r0() * 6), t:r0()}));
  }
  /* 눈송이 하나를 찍는다: 결정은 천천히 돌고, 뒤집히듯 가로 폭이 줄었다 늘어난다. */
  function stamp(ctx, img, x, y, size, rot, flip, k) {
    const c = Math.cos(rot) * k, s = Math.sin(rot) * k, h = size / 2;
    ctx.setTransform(c * flip, s * flip, -s, c, x * k, y * k);
    ctx.drawImage(img, -h, -h, size, size);
  }

  /* 프리즘 빛 조각: 가운데는 희고 가장자리로 무지개 띠가 번지는 길쭉한 타원. 두 가지(색 순서 반대). */
  function makePrismSprites() {
    const bands = ['255,92,110', '255,196,96', '160,255,170', '110,214,255', '176,140,255'];
    return [bands, [...bands].reverse()].map(order => {
      const c = doc.createElement('canvas');
      c.width = 192; c.height = 64;
      const x = c.getContext('2d');
      if (!x) return c;
      const g = x.createLinearGradient(0, 0, 192, 0);
      g.addColorStop(0, 'rgba(' + order[0] + ',0)');
      order.forEach((col, i) => g.addColorStop(.12 + i * .19, 'rgba(' + col + ',.85)'));
      g.addColorStop(1, 'rgba(' + order[4] + ',0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 192, 64);
      const core = x.createRadialGradient(96, 32, 0, 96, 32, 40);
      core.addColorStop(0, 'rgba(255,252,244,.75)'); core.addColorStop(1, 'rgba(255,252,244,0)');
      x.fillStyle = core;
      x.fillRect(0, 0, 192, 64);
      x.globalCompositeOperation = 'destination-in';
      x.save(); x.translate(96, 32); x.scale(3, 1);
      const mask = x.createRadialGradient(0, 0, 0, 0, 0, 32);
      mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(.55, 'rgba(0,0,0,.7)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = mask; x.fillRect(-32, -32, 64, 64); x.restore();
      return c;
    });
  }

  function resize() {
    const w = win.innerWidth || 1440, h = win.innerHeight || 900;
    const dpr = win.devicePixelRatio || 1;
    let k = Math.min(2, Math.max(1, dpr));
    if (w * h * k * k > 8.3e6) k = Math.max(1, Math.sqrt(8.3e6 / (w * h)));
    if (w === W && h === H && k === ptScale && cvPt.width) return;
    W = w; H = h; ptScale = k;
    cvRay.width = Math.max(1, Math.round(W / 2));
    cvRay.height = Math.max(1, Math.round(H / 2));
    // 빛 번짐 층은 물방울 · 눈 결정의 결이 보이도록 화면 해상도로(최대 1.5배)
    const lensK = Math.min(1.5, Math.max(1, win.devicePixelRatio || 1));
    lensCv.width = Math.round(W * lensK);
    lensCv.height = Math.round(H * lensK);
    placeMicroDrops();
    cvPt.width = Math.round(W * k);
    cvPt.height = Math.round(H * k);
    cPt?.setTransform(k, 0, 0, k, 0, 0);
    skyLayer = cPt ? buildSkyLayer() : null;
    cvLine.width = cvPt.width;
    cvLine.height = cvPt.height;
    cLine?.setTransform(k, 0, 0, k, 0, 0);
    // 궤도선은 화면 픽셀 좌표로(비율이 달라도 선 굵기가 같고, 지나온 길 길이를 잴 수 있게).
    orbitPts = [];
    cum = [0];
    for (let i = 0; i <= orbitN; i++) {
      const [px, py] = arcPoint(-.04 + 1.08 * i / orbitN), X = px * W / 100, Y = py * H / 100;
      if (orbitPts.length) { const [qx, qy] = orbitPts[orbitPts.length - 1]; cum.push(cum[cum.length - 1] + Math.hypot(X - qx, Y - qy)); }
      orbitPts.push([X, Y]);
    }
    if (hourNow !== null) applyHour(hourNow);
  }

  function trailFraction(t) {
    const p = clamp((t + .04) / 1.08, 0, 1) * orbitN, i = Math.floor(p), f = p - i, total = cum[orbitN] || 1;
    return (cum[i] + ((cum[Math.min(orbitN, i + 1)] ?? cum[i]) - cum[i]) * f) / total;
  }

  // 책상 변수는 시각이 바뀔 때 한 번만(책상 아래 전체가 다시 계산되므로 매 프레임 바꾸지 않는다).
  function setDeskVars(l) {
    if (!desk) return;
    const nightness = clamp(l.dark / .56, 0, 1);
    const gk = lerp(.11, .28, nightness), gw = lerp(.03, .07, nightness);
    const key = l.artBright.toFixed(2) + '|' + l.artSat.toFixed(2) + '|' + gk.toFixed(2);
    if (key === deskVarsKey) return;
    deskVarsKey = key;
    desk.style.setProperty('--d3-sky-ab', l.artBright.toFixed(3));
    desk.style.setProperty('--d3-sky-as', l.artSat.toFixed(3));
    desk.style.setProperty('--d3-sky-gk', gk.toFixed(3));
    desk.style.setProperty('--d3-sky-gw', gw.toFixed(3));
  }

  function applyHour(hour) {
    hourNow = wrapHour(hour);
    const l = weatherLight(sampleLight(hourNow), weatherId);
    light = l;
    const st = sky.style, rgb = Math.round(l.r) + ',' + Math.round(l.g) + ',' + Math.round(l.b);
    st.setProperty('--sky-c', rgb);
    st.setProperty('--sky-glow', l.glow.toFixed(3));
    st.setProperty('--sky-wl', l.washL.toFixed(3));
    st.setProperty('--sky-wr', l.washR.toFixed(3));
    st.setProperty('--sky-dark', l.dark.toFixed(3));
    const nightness = clamp(l.dark / .56, 0, 1);
    st.setProperty('--sky-base-l', lerp(.70, .76, nightness).toFixed(3));
    st.setProperty('--sky-base-c', lerp(.18, .28, nightness).toFixed(3));
    st.setProperty('--sky-base-r', lerp(.74, .80, nightness).toFixed(3));
    st.setProperty('--sky-base-b', lerp(.72, .80, nightness).toFixed(3));
    st.setProperty('--sky-rainveil', (precip.kind === 'rain' ? precip.amount * (.65 - .25 * nightness) : 0).toFixed(3));
    st.setProperty('--sky-snowveil', (precip.kind === 'snow' ? precip.amount * (.455 - .228 * nightness) : 0).toFixed(3));
    st.setProperty('--sky-dawn', l.dawn.toFixed(3));
    st.setProperty('--sky-dusk', l.dusk.toFixed(3));
    st.setProperty('--sky-clouds', (l.clouds * .75).toFixed(3));
    st.setProperty('--sky-mist', l.mist.toFixed(3));
    const t = sunT(hourNow), anchor = t !== null ? t : (hourNow >= SUNSET || hourNow < 3) ? 1.02 : -.02;
    const [sx, sy] = arcPoint(t !== null ? t : anchor);
    st.setProperty('--sky-sx', sx.toFixed(2) + '%');
    st.setProperty('--sky-sy', sy.toFixed(2) + '%');
    const edge = t !== null ? clamp(Math.min(t, 1 - t) / .04, 0, 1) : 0, behind = t !== null ? sunBehindColumn(sx, sy) : 0;
    // 흐림 · 비 · 눈에는 해 원반도 구름에 가린 만큼 흐리게
    const veiled = Math.pow(clamp(WEATHER_MOD[weatherId]?.glow ?? 1, 0, 1), 1.5);
    st.setProperty('--sky-so', (edge * (1 - .45 * behind) * veiled).toFixed(2));
    sun = {x:sx * W / 100, y:sy * H / 100, up:t !== null, behind};
    const m = moonT(hourNow);
    if (m !== null) {
      const [mx, my] = arcPoint(m);
      st.setProperty('--sky-mx', mx.toFixed(2) + '%');
      st.setProperty('--sky-my', my.toFixed(2) + '%');
      moonUp = clamp(Math.min(m, 1 - m) / .06, 0, 1);
      st.setProperty('--sky-mo', (moonUp * (.35 + .65 * l.stars)).toFixed(2));
    } else { moonUp = 0; st.setProperty('--sky-mo', '0'); }
    const cx = W / 2, cy = H * .58;
    ghostEls.forEach((el, i) => {
      const [f, size, alpha] = GHOSTS[i], gx = sun.x + (cx - sun.x) * f, gy = sun.y + (cy - sun.y) * f;
      el.style.transform = 'translate(' + (gx - size / 2).toFixed(1) + 'px,' + (gy - size / 2).toFixed(1) + 'px)';
      el.style.width = el.style.height = size + 'px';
      el.style.background = 'radial-gradient(circle,rgba(' + rgb + ',' + alpha + '),rgba(' + rgb + ',' + (alpha * .3).toFixed(3) + ') 55%,transparent 72%)';
      el.dataset.a = String(edge * (1 - behind) * alpha * 6 * clamp(l.glow / .4, 0, 1.2));
    });
    drawOrbit(t, m);
    if (reduced()) frame(0, true);
  }

  /* 궤도선: 하루 길 전체는 포인트 색으로 옅게, 오늘 지나온 길은 밝게(밤엔 달의 길을 푸르게), 05 · 09 · 12 · 17 · 19시 점. */
  function drawOrbit(t, m) {
    if (!cLine || !orbitPts.length) return;
    cLine.clearRect(0, 0, W, H);
    cLine.lineCap = 'round';
    cLine.lineJoin = 'round';
    cLine.beginPath();
    orbitPts.forEach(([x, y], i) => (i ? cLine.lineTo(x, y) : cLine.moveTo(x, y)));
    cLine.strokeStyle = 'rgba(' + emRgb + ',.16)';
    cLine.lineWidth = 1;
    cLine.stroke();
    const along = t !== null ? t : m;
    if (along !== null) {
      const goal = trailFraction(along) * (cum[orbitN] || 1);
      cLine.beginPath();
      cLine.moveTo(orbitPts[0][0], orbitPts[0][1]);
      for (let i = 1; i <= orbitN; i++) {
        if (cum[i] >= goal) {
          const f = (goal - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), [ax, ay] = orbitPts[i - 1], [bx, by] = orbitPts[i];
          cLine.lineTo(ax + (bx - ax) * f, ay + (by - ay) * f);
          break;
        }
        cLine.lineTo(orbitPts[i][0], orbitPts[i][1]);
      }
      cLine.strokeStyle = t !== null ? 'rgba(255,236,204,.42)' : 'rgba(176,194,255,.32)';
      cLine.lineWidth = 1.4;
      cLine.stroke();
    }
    for (const hour of TICK_HOURS) {
      const [px, py] = arcPoint(sunT(hour === SUNSET ? SUNSET - .001 : hour));
      cLine.fillStyle = t !== null && hourNow >= hour ? 'rgba(255,236,204,.75)' : 'rgba(' + emRgb + ',.42)';
      cLine.beginPath(); cLine.arc(px * W / 100, py * H / 100, 2.6, 0, 6.283); cLine.fill();
    }
  }

  /* 해에서 갈라지는 빛줄기. 줄마다 각도 · 굵기 · 세기가 따로 천천히 흔들린다. 절반 해상도로 부드럽게. */
  function drawRays(tt, dim) {
    if (!cRay) return;
    const w = cvRay.width, h = cvRay.height;
    cRay.clearRect(0, 0, w, h);
    beamNow = [];
    const strength = light.beams * dim;
    if (strength < .01 || typeof cRay.createConicGradient !== 'function') return;
    const ox = sun.x / 2, oy = Math.min(sun.y, H * .97) / 2, tx = w / 2, ty = h * .65, dir = Math.atan2(ty - oy, tx - ox);
    const spread = lerp(.80, .40, clamp(sun.y / H, 0, 1)), col = Math.round(light.r) + ',' + Math.round(light.g) + ',' + Math.round(light.b);
    cRay.globalCompositeOperation = 'lighter';
    for (const b of beams) {
      const ang = dir + b.o * spread + Math.sin(tt * b.f[0] + b.p[0]) * .035 + Math.sin(tt * b.f[1] + b.p[1]) * .015;
      const wid = b.w * (.75 + .35 * (.5 + .5 * Math.sin(tt * b.f[2] + b.p[2])));
      const a = (.30 + .70 * Math.pow(.5 + .5 * Math.sin(tt * b.f[3] + b.p[3]), 1.6)) * strength * .62;
      beamNow.push([ang, wid, a]);
      const g = cRay.createConicGradient(ang - Math.PI, ox, oy), hw = wid / (2 * Math.PI);
      g.addColorStop(.5 - 2.2 * hw, 'rgba(' + col + ',0)');
      g.addColorStop(.5 - hw, 'rgba(' + col + ',' + (a * .45) + ')');
      g.addColorStop(.5, 'rgba(' + col + ',' + a + ')');
      g.addColorStop(.5 + hw, 'rgba(' + col + ',' + (a * .45) + ')');
      g.addColorStop(.5 + 2.2 * hw, 'rgba(' + col + ',0)');
      cRay.fillStyle = g;
      cRay.fillRect(0, 0, w, h);
    }
    cRay.globalCompositeOperation = 'destination-in';
    const reach = Math.hypot(w, h) * .78, fade = cRay.createRadialGradient(ox, oy, 0, ox, oy, reach);
    fade.addColorStop(0, 'rgba(0,0,0,.25)'); fade.addColorStop(.07, 'rgba(0,0,0,1)'); fade.addColorStop(.42, 'rgba(0,0,0,.6)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    cRay.fillStyle = fade;
    cRay.fillRect(0, 0, w, h);
    cRay.globalCompositeOperation = 'source-over';
    rayOrigin = [ox * 2, oy * 2];
  }

  /* 별(또렷한 흰 점 + 좁은 푸른 빛무리, 밝은 별만 십자 빛) · 은하수 · 별똥별 · 떠다니는 먼지(또렷한 점). */
  function drawPoints(tt, dt) {
    if (!cPt) return;
    cPt.clearRect(0, 0, W, H);
    cPt.globalCompositeOperation = 'lighter';
    const sa = light.stars * (1 - .38 * moonLitNow * moonUp), starH = H * .53;
    if (sa > .02) {
      if (skyLayer) { cPt.globalAlpha = sa * .9; cPt.drawImage(skyLayer.canvas, 0, 0, W, skyLayer.h); }
      for (const s of stars) {
        const tw = .5 + .5 * Math.sin(tt * s.f + s.p), x = s.x * W, y = s.y * H;
        const a = (1 - y / starH) * sa * (.62 + .38 * tw);
        if (a < .02) continue;
        const gz = s.big ? s.r * (8 + 3 * tw) : s.r * 3.4;
        cPt.globalAlpha = Math.min(1, a * (s.big ? .7 : .42));
        cPt.drawImage(sprites.glow, x - gz, y - gz, gz * 2, gz * 2);
        if (s.big) { const L = s.L * (.8 + .3 * tw); cPt.globalAlpha = Math.min(1, a * .8); cPt.drawImage(sprites.cross, x - L, y - L, L * 2, L * 2); }
        cPt.globalAlpha = Math.min(1, a * 1.15);
        cPt.fillStyle = 'rgb(' + STAR_COLORS[s.tc] + ')';
        cPt.beginPath(); cPt.arc(x, y, s.r * .72, 0, 6.283); cPt.fill();
      }
      if (dt && sa > .6 && tt > nextMeteor && !meteor) {
        meteor = {x:W * (.2 + Math.random() * .7), y:H * (.03 + Math.random() * .17), vx:-(380 + Math.random() * 140), vy:120 + Math.random() * 70, life:0, dur:.7 + Math.random() * .4};
        nextMeteor = tt + 7 + Math.random() * 9;
      }
      if (meteor) {
        meteor.life += dt;
        const f = meteor.life / meteor.dur;
        if (f >= 1) meteor = null;
        else {
          const hx = meteor.x + meteor.vx * meteor.life, hy = meteor.y + meteor.vy * meteor.life, n = Math.hypot(meteor.vx, meteor.vy);
          const ex = hx - meteor.vx / n * 110, ey = hy - meteor.vy / n * 110, al = Math.sin(Math.PI * f) * sa;
          const g = cPt.createLinearGradient(hx, hy, ex, ey);
          g.addColorStop(0, 'rgba(228,236,255,' + al + ')'); g.addColorStop(.35, 'rgba(160,185,255,' + (al * .5) + ')'); g.addColorStop(1, 'rgba(110,140,255,0)');
          cPt.globalAlpha = 1; cPt.strokeStyle = g; cPt.lineWidth = 1.3;
          cPt.beginPath(); cPt.moveTo(hx, hy); cPt.lineTo(ex, ey); cPt.stroke();
        }
      }
    } else meteor = null;
    const du = light.dust;
    if (du > .02) {
      const o = rayOrigin || [sun.x, sun.y];
      const col = 'rgb(' + [light.r, light.g, light.b].map(v => Math.round(255 - (255 - v) * .55)).join(',') + ')';
      cPt.fillStyle = col;
      for (const d of dust) {
        if (dt) {
          d.x += (d.vx + 4) * dt / W; d.y += (d.vy * dt + Math.sin(tt * d.f + d.p) * .18) / H;
          if (d.x > 1.01) d.x = -.01; if (d.x < -.01) d.x = 1.01; if (d.y > 1.01) d.y = -.01; if (d.y < -.01) d.y = 1.01;
        }
        const x = d.x * W, y = d.y * H, an = Math.atan2(y - o[1], x - o[0]);
        let lit = .18;
        for (const [ba, bw, bA] of beamNow) {
          let df = Math.abs(an - ba);
          if (df > Math.PI) df = 2 * Math.PI - df;
          if (df < bw * 2) lit = Math.max(lit, .18 + bA * 14 * (1 - df / (bw * 2)));
        }
        const near = clamp(1 - Math.hypot(x - sun.x, y - sun.y) / (W * .76), 0, 1);
        const a = du * clamp(lit + near * .25, 0, 1) * (.55 + .45 * Math.sin(tt * d.f * 2.3 + d.p));
        if (a < .02) continue;
        cPt.globalAlpha = Math.min(1, a);
        cPt.beginPath(); cPt.arc(x, y, d.r * .62, 0, 6.283); cPt.fill();
      }
    }
    drawPrecipBack(tt, dt);
    cPt.globalAlpha = 1;
    cPt.globalCompositeOperation = 'source-over';
  }

  /* 비 · 눈(바탕 쪽, 화면 요소 뒤). 비: 깊이 세 겹의 비스듬한 빗줄기와 바닥 물튀김. 눈: 또렷한 눈송이가 흔들리며 내린다. */
  function drawPrecipBack(tt, dt) {
    const target = precip.amount;
    rainLevel += ((precip.kind === 'rain' ? target : 0) - rainLevel) * Math.min(1, dt * .6);
    snowLevel += ((precip.kind === 'snow' ? target : 0) - snowLevel) * Math.min(1, dt * .5);
    if (!dt) { rainLevel = precip.kind === 'rain' ? target : rainLevel; snowLevel = precip.kind === 'snow' ? target : snowLevel; }
    const night = clamp(light.dark / .56, 0, 1);
    if (rainLevel > .01) {
      const n = Math.round(raindrops.length * rainLevel), slant = .1 + .1 * rainLevel, col = night > .5 ? '170,186,214' : '205,218,238';
      cPt.globalCompositeOperation = 'source-over';
      for (const [lo, hi, width, alpha] of [[0, .55, .8, .2], [.55, .8, 1.1, .34], [.8, 1.01, 1.4, .5]]) {
        cPt.beginPath();
        for (let i = 0; i < n; i++) {
          const d = raindrops[i];
          if (d.z < lo || d.z >= hi) continue;
          if (dt) {
            d.y += d.spd * d.z * dt / H; d.x += d.spd * d.z * slant * dt / W;
            if (d.y > 1.04) {
              if (d.z > .7 && splashes.length < 60) splashes.push({x:d.x * W, y:H * (.93 + Math.random() * .07), age:0, r:2 + d.z * 4});
              d.y = -Math.random() * .2; d.x = Math.random() * 1.1 - .1;
            }
          }
          const x = d.x * W, y = d.y * H, L = d.len * d.z * (.7 + .5 * rainLevel);
          cPt.moveTo(x, y); cPt.lineTo(x - slant * L, y - L);
        }
        cPt.strokeStyle = 'rgba(' + col + ',' + (alpha * (.6 + .4 * rainLevel) * (1 - .3 * night)) + ')';
        cPt.lineWidth = width;
        cPt.globalAlpha = 1;
        cPt.stroke();
      }
      for (const sp of splashes) {
        sp.age += dt;
        const f = sp.age / .32;
        if (f >= 1) continue;
        cPt.globalAlpha = (1 - f) * .45 * rainLevel;
        cPt.strokeStyle = 'rgb(' + col + ')'; cPt.lineWidth = .8;
        cPt.beginPath(); cPt.ellipse(sp.x, sp.y, sp.r * (.4 + f), sp.r * (.4 + f) * .32, 0, 0, 6.283); cPt.stroke();
      }
      splashes = splashes.filter(sp => sp.age < .32);
    } else splashes = [];
    if (snowLevel > .01) {
      const n = Math.round(flakes.length * snowLevel), wind = 8 + 16 * snowLevel, col = night > .5 ? '226,233,255' : '255,255,255';
      const heavy = snowHeavy, k = ptScale;
      cPt.globalCompositeOperation = 'source-over';
      // 먼 눈: 또렷한 작은 점(한 번에)
      cPt.beginPath();
      for (let i = 0; i < n; i++) {
        const f = flakes[i];
        if (dt) {
          f.y += (16 + 62 * f.z) * dt / H;
          f.x += (Math.sin(tt * f.f + f.p) * (6 + 16 * f.z) * f.f + wind * f.z) * dt / W;
          f.rot += f.spin * dt;
          if (f.y > 1.02) { f.y = -.02; f.x = Math.random() * 1.1 - .1; }
          if (f.x > 1.02) f.x = -.02;
        }
        if (f.z >= .45) continue;
        const x = f.x * W, y = f.y * H, r = .6 + 1.6 * f.z;
        cPt.moveTo(x + r, y); cPt.arc(x, y, r, 0, 6.283);
      }
      cPt.fillStyle = 'rgba(' + col + ',.36)'; cPt.globalAlpha = 1; cPt.fill();
      // 가까울수록 결정 모양이 보인다(함박눈은 솜뭉치가 섞인다)
      for (let i = 0; i < n; i++) {
        const f = flakes[i];
        if (f.z < .45) continue;
        const near = f.z >= .78, clump = f.c < (heavy ? .6 : .1) && f.z > .6;
        const size = clump ? (8 + 14 * f.z) * (heavy ? 1.2 : 1) : near ? 9 + 9 * f.z : 4.5 + 6 * f.z;
        const img = clump ? clumpSprites[f.v % clumpSprites.length] : crystalSprites[f.v];
        cPt.globalAlpha = (near ? .60 : .51) * (night > .5 ? .85 : 1);
        stamp(cPt, img, f.x * W, f.y * H, size, f.rot, clump ? 1 : .55 + .45 * Math.abs(Math.cos(tt * f.tumble + f.p)), k);
      }
      cPt.setTransform(k, 0, 0, k, 0, 0);
    }
  }

  /* 비 · 눈(화면 앞쪽). 유리에 맺혀 흘러내리는 물방울, 가까이 스쳐 떨어지는 큰 눈송이. 종이 위는 maskPaper가 비운다. */
  function drawPrecipFront(tt, dt) {
    const k = lensCv.width / W;
    cLens.globalCompositeOperation = 'source-over';
    if (fx.glass && rainLevel > .05) {
      // 잔물방울 맺힘: 비가 오래 내릴수록 촘촘(앞쪽 몇 할만 보이다가 다 보인다)
      const shown = Math.round(microDrops.length * clamp(rainLevel * 1.15, 0, 1));
      for (let i = 0; i < shown; i++) {
        const m = microDrops[i];
        cLens.globalAlpha = .55 + .4 * m.t;
        if (m.r < 1.1) { cLens.fillStyle = 'rgba(225,235,250,.55)'; cLens.fillRect(m.x, m.y, m.r, m.r); continue; }
        cLens.drawImage(dropSprites[m.v], m.x - m.r * 1.5, m.y - m.r * 1.375, m.r * 3, m.r * 3);
      }
      if (dt && glassDrops.length < 8 + 12 * rainLevel && Math.random() < dt * (.5 + 1.1 * rainLevel)) {
        for (let tries = 0; tries < 10; tries++) {
          const x = Math.random() * W, y = Math.random() * H * .9;
          if (offPaper(x, y, 10)) {
            const r = 2.4 + Math.pow(Math.random(), 2.2) * 7.5;
            glassDrops.push({x, y, r, v:Math.floor(Math.random() * 6), age:0, life:5 + Math.random() * 8, slide:r > 4.5 && Math.random() < .55, sv:0, trail:[], drip:0});
            break;
          }
        }
      }
      for (const g of glassDrops) {
        g.age += dt;
        if (g.slide && g.age > 1.4) {
          g.sv = Math.min(110, g.sv + 70 * dt);
          g.trail.push([g.x, g.y]); if (g.trail.length > 40) g.trail.shift();
          g.y += g.sv * dt; g.x += Math.sin(g.age * 2.6 + g.r) * .22;
          g.drip += g.sv * dt;
          if (g.drip > 11 && residue.length < 80) { g.drip = 0; residue.push({x:g.x + (Math.random() - .5) * 2, y:g.y - g.r, r:.8 + Math.random() * 1.3, v:g.v, age:0, life:5 + Math.random() * 5}); }
        }
      }
      for (const d of residue) {
        d.age += dt;
        const a = Math.min(1, (d.life - d.age) / 1.5) * rainLevel;
        if (a <= 0) continue;
        cLens.globalAlpha = a;
        cLens.drawImage(dropSprites[d.v], d.x - d.r * 1.5, d.y - d.r * 1.375, d.r * 3, d.r * 3);
      }
      residue = residue.filter(d => d.age < d.life);
      for (const g of glassDrops) {
        const env = Math.min(1, g.age / .5) * Math.min(1, (g.life - g.age) / 1.4), a = Math.max(0, env) * rainLevel;
        if (a < .02) continue;
        if (g.trail.length > 2) {
          // 흘러내린 자국: 어두운 가장자리 위에 옅은 물길, 왼쪽에 가는 빛
          const line = (w, style) => { cLens.lineWidth = w; cLens.strokeStyle = style; cLens.beginPath(); g.trail.forEach(([x, y], i) => (i ? cLens.lineTo(x, y) : cLens.moveTo(x, y))); cLens.stroke(); };
          cLens.globalAlpha = a; cLens.lineCap = 'round';
          line(g.r * .78 + 1.4, 'rgba(8,14,24,.16)');
          line(g.r * .78, 'rgba(175,195,222,.14)');
          cLens.save(); cLens.translate(-g.r * .22, 0); line(.8, 'rgba(255,255,255,.16)'); cLens.restore();
        }
        const stretch = 1 + Math.min(.4, g.sv / 160);
        cLens.globalAlpha = a;
        cLens.save(); cLens.translate(g.x, g.y); cLens.scale(1 / Math.sqrt(stretch), stretch);
        cLens.drawImage(dropSprites[g.v], -g.r * 1.5, -g.r * 1.375, g.r * 3, g.r * 3);
        cLens.restore();
      }
      glassDrops = glassDrops.filter(g => g.age < g.life && g.y < H + 20);
    } else { glassDrops = []; residue = []; }
    if (snowLevel > .05 && crystalSoft.length) {
      // 화면 앞을 스치는 큰 눈송이: 초점이 나간 듯 흐리게(함박눈은 솜뭉치)
      const n = Math.round(nearFlakes.length * snowLevel), heavy = snowHeavy;
      for (let i = 0; i < n; i++) {
        const f = nearFlakes[i];
        if (dt) {
          f.y += f.spd * dt / H; f.x += (Math.sin(tt * f.f + f.p) * 22 + 20 * snowLevel) * dt / W; f.rot += f.spin * dt;
          if (f.y > 1.05) { f.y = -.05; f.x = Math.random(); }
          if (f.x > 1.05) f.x = -.05;
        }
        const clump = heavy ? f.c < .7 : f.c < .15, img = clump ? clumpSoft[f.v % clumpSoft.length] : crystalSoft[f.v];
        cLens.globalAlpha = .42 * snowLevel;
        stamp(cLens, img, f.x * W, f.y * H, f.r * (clump ? 2.6 : 2.2) * (heavy ? 1.15 : 1), f.rot, 1, k);
      }
      cLens.setTransform(k, 0, 0, k, 0, 0);
    }
  }

  /* 종이 위 가장자리(가림판 뒤에 그린다): 빗방울이 종이 윗변에 튀고, 눈은 윗변에 조금씩 쌓였다 녹는다. */
  function drawPrecipEdge(tt, dt) {
    if (!paperRect) { edgeDrops = []; return; }
    const edge = paperEdge || straightEdge();
    const edgeAt = x => edge.ys[clamp(Math.round((x - edge.x0) / edge.step), 0, edge.ys.length - 1)];
    if (rainLevel > .05) {
      if (dt && Math.random() < dt * 14 * rainLevel) {
        const x = edge.x0 + edge.step * (2 + Math.random() * (edge.ys.length - 4)), base = edgeAt(x);
        if (base !== null) {
          for (let i = 0; i < 2 + Math.round(Math.random() * 2); i++) edgeDrops.push({x, y:base - 1, base, vx:(Math.random() - .5) * 60, vy:-30 - Math.random() * 50, age:0});
        }
      }
      cLens.fillStyle = 'rgba(215,228,246,.75)';
      for (const d of edgeDrops) {
        d.age += dt; d.vy += 260 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        if (d.y > d.base + 1) continue;
        cLens.globalAlpha = Math.max(0, 1 - d.age / .45) * rainLevel;
        cLens.beginPath(); cLens.arc(d.x, d.y, .9, 0, 6.283); cLens.fill();
      }
      edgeDrops = edgeDrops.filter(d => d.age < .45 && d.y <= d.base + 1);
    } else edgeDrops = [];
    // 눈이 그치면 천천히 녹고, 비가 오면 더 빨리 녹는다.
    capLevel = clamp(capLevel + (snowLevel > .05 ? dt / 50 * (.5 + snowLevel) : -dt / (rainLevel > .05 ? 10 : 25)), 0, 1);
    if (fx.caps && capLevel > .01) {
      // 종이 윗가장자리(찢긴 모양 그대로)를 따라 눈이 소복이 얹힌다. 가장자리 끝은 얇게 줄어든다.
      const th = 1.2 + 4.2 * capLevel, n = edge.ys.length;
      let lo = Infinity, hi = -Infinity;
      for (const y of edge.ys) if (y !== null) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
      if (lo === Infinity) return;
      const g = cLens.createLinearGradient(0, lo - th, 0, hi + 2);
      g.addColorStop(0, 'rgba(255,255,255,.96)'); g.addColorStop(.6, 'rgba(238,243,252,.93)'); g.addColorStop(1, 'rgba(206,217,236,.7)');
      cLens.fillStyle = g; cLens.globalAlpha = .92 * Math.min(1, capLevel / .15);
      let run = [];
      const flush = () => {
        if (run.length > 2) {
          cLens.beginPath();
          run.forEach(([x, y], i) => {
            const t = Math.min(i, run.length - 1 - i) / 6, taper = Math.min(1, t);
            const bump = .55 + .25 * Math.sin(x * .045) + .2 * Math.sin(x * .13 + 1.7);
            cLens[i ? 'lineTo' : 'moveTo'](x, y - th * bump * taper);
          });
          for (let i = run.length - 1; i >= 0; i--) { const [x, y] = run[i]; cLens.lineTo(x, y + 1.6 + .6 * Math.sin(x * .21)); }
          cLens.closePath(); cLens.fill();
        }
        run = [];
      };
      for (let i = 0; i < n; i++) {
        const y = edge.ys[i];
        if (y === null) flush(); else run.push([edge.x0 + i * edge.step, y]);
      }
      flush();
    }
  }

  /* 종이 윗가장자리의 생김새: 종이는 .play-stage::before의 border-image(찢긴 종이 그림)라서
     그 그림의 윗줄을 종이 너비로 늘여 그려 보고, 칸마다 처음 불투명해지는 높이를 잰다(종이 자리가 바뀔 때만).
     그림을 못 읽으면 곧은 줄로 둔다. */
  function straightEdge() {
    const step = 3, x0 = paperRect.x + 8, n = Math.max(2, Math.round((paperRect.w - 16) / step));
    return {x0, step, ys:Array.from({length:n}, () => paperRect.y)};
  }
  function measurePaperEdge(el) {
    if (!paperRect) { paperEdge = null; paperEdgeKey = ''; return; }
    let cs = null;
    try { cs = win.getComputedStyle?.(el, '::before'); } catch {}
    const src = /url\(["']?([^"')]+)["']?\)/.exec(cs?.borderImageSource || '')?.[1] || '';
    const key = [src, paperRect.x, paperRect.y, paperRect.w].map(v => typeof v === 'number' ? Math.round(v) : v).join(',');
    if (key === paperEdgeKey) return;
    paperEdgeKey = key; paperEdge = null;
    if (!src || typeof win.Image !== 'function') return;
    const width = parseFloat(cs.borderTopWidth) || 30;
    const slice = (cs.borderImageSlice || '').match(/[\d.]+%?/g) || [];
    const pct = v => (v && v.endsWith('%') ? parseFloat(v) / 100 : NaN);
    const sTop = pct(slice[0]) || .09, sRight = pct(slice[1]) || sTop, sLeft = pct(slice[3]) || pct(slice[1]) || sTop;
    const box = {x:paperRect.x + (parseFloat(cs.marginLeft) || 0), y:paperRect.y + (parseFloat(cs.marginTop) || 0)};
    box.w = paperRect.w - (parseFloat(cs.marginLeft) || 0) - (parseFloat(cs.marginRight) || 0);
    const build = () => {
      if (paperEdgeKey !== key || !sheetImg?.naturalWidth) return;
      const iw = sheetImg.naturalWidth, ih = sheetImg.naturalHeight, w = Math.max(60, Math.round(box.w)), h = Math.round(width);
      const c = doc.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d', {willReadFrequently:true});
      if (!x) return;
      try {
        x.drawImage(sheetImg, 0, 0, iw * sLeft, ih * sTop, 0, 0, width, h);
        x.drawImage(sheetImg, iw * sLeft, 0, iw * (1 - sLeft - sRight), ih * sTop, width, 0, w - 2 * width, h);
        x.drawImage(sheetImg, iw * (1 - sRight), 0, iw * sRight, ih * sTop, w - width, 0, width, h);
        const data = x.getImageData(0, 0, w, h).data, step = 3, ys = [];
        for (let px = 0; px < w; px += step) {
          let found = null;
          for (let py = 0; py < h; py++) if (data[(py * w + px) * 4 + 3] > 150) { found = py; break; }
          ys.push(found === null ? null : box.y + found);
        }
        paperEdge = {x0:box.x, step, ys};
      } catch { paperEdge = null; }
    };
    if (sheetSrc === src && sheetImg) { if (sheetImg.complete) build(); else sheetImg.addEventListener('load', build, {once:true}); return; }
    sheetSrc = src; sheetImg = new win.Image();
    sheetImg.addEventListener('load', build, {once:true});
    sheetImg.src = src;
  }

  /* 장면 종이(가운데 칸)는 비켜 간다: 종이 위에 색빛이 얹히면 글자가 물들어 읽기 나빠진다.
     종이 자리를 재어 그 안을 부드럽게 비운 가림판을 만들어 둔다(자리 · 크기가 바뀔 때만 다시 만든다). */
  function measurePaper() {
    const el = desk?.querySelector('.play-stage');
    const r = el?.getBoundingClientRect?.();
    paperRect = r && r.width > 40 && r.height > 40 ? {x:r.left, y:r.top, w:r.width, h:r.height} : null;
    measurePaperEdge(el);
    const key = paperRect ? [paperRect.x, paperRect.y, paperRect.w, paperRect.h, lensCv.width].map(v => Math.round(v)).join(',') : 'none';
    if (key === lensMaskKey) return;
    lensMaskKey = key;
    lensMask = null;
    if (!paperRect || !lensCv.width) return;
    const k = lensCv.width / W, m = doc.createElement('canvas');
    m.width = lensCv.width; m.height = lensCv.height;
    const x = m.getContext('2d');
    if (!x) return;
    x.fillStyle = 'rgb(255,255,255)';
    x.fillRect(0, 0, m.width, m.height);
    x.globalCompositeOperation = 'destination-out';
    x.filter = 'blur(' + Math.round(14 * k) + 'px)';
    x.fillRect((paperRect.x + 6) * k, (paperRect.y + 6) * k, (paperRect.w - 12) * k, (paperRect.h - 12) * k);
    lensMask = m;
  }
  function offPaper(x, y, pad = 24) {
    return !paperRect || x < paperRect.x - pad || x > paperRect.x + paperRect.w + pad || y < paperRect.y - pad || y > paperRect.y + paperRect.h + pad;
  }

  /* 해가 강할 때(맑은 아침 · 낮 · 저녁): 프리즘 빛 조각이 떠돌고, 이따금 렌즈 플레어가 지나간다.
     세기는 햇살 세기 × 구름 가림. 궤도 표시를 끄면 해에 붙은 별빛 · 플레어는 빼고 프리즘만 남긴다. */
  const FLARE_GHOSTS = [[-.22, 14, 'hex', '176,150,255', .14], [.12, 8, 'dot', '255,236,220', .5], [.24, 36, 'hex', '120,220,210', .10],
    [.36, 6, 'dot', '255,200,230', .55], [.5, 58, 'hex', '255,190,130', .08], [.6, 16, 'dot', '230,190,255', .4],
    [.78, 90, 'hex', '150,170,255', .07], [1.02, 30, 'hex', '255,150,200', .10], [1.3, 130, 'hex', '140,160,255', .05], [1.55, 12, 'dot', '220,230,255', .35]];
  function hexPath(x, y, r, rot) {
    cLens.beginPath();
    for (let i = 0; i < 6; i++) { const a = rot + i * Math.PI / 3; cLens[i ? 'lineTo' : 'moveTo'](x + r * Math.cos(a), y + r * Math.sin(a)); }
    cLens.closePath();
  }
  function drawLens(tt, dt, dim) {
    if (!cLens || !lensCv.width) return;
    const w = lensCv.width, h = lensCv.height, k = w / W;
    cLens.setTransform(1, 0, 0, 1, 0, 0);
    cLens.clearRect(0, 0, w, h);
    const strength = clamp((light.beams * dim - .2) / .32, 0, 1);
    const wet = rainLevel > .01 || snowLevel > .01 || capLevel > .01 || glassDrops.length || edgeDrops.length || residue.length;
    if (strength <= 0 && !prisms.length && !flare && !wet) return;
    cLens.setTransform(k, 0, 0, k, 0, 0);
    if (strength > 0 || prisms.length || flare) drawSunLens(tt, dt, strength);
    if (wet) drawPrecipFront(tt, dt);
    cLens.globalAlpha = 1;
    cLens.globalCompositeOperation = 'source-over';
    maskPaper();
    if (wet) {
      cLens.setTransform(k, 0, 0, k, 0, 0);
      drawPrecipEdge(tt, dt);
      cLens.globalAlpha = 1;
      cLens.setTransform(1, 0, 0, 1, 0, 0);
    }
  }
  function drawSunLens(tt, dt, strength) {
    cLens.globalCompositeOperation = 'lighter';
    const tx = W / 2, ty = H * .6, dir = Math.atan2(ty - sun.y, tx - sun.x);
    const spread = lerp(.80, .40, clamp(sun.y / H, 0, 1)), maxDist = Math.hypot(W, H) * .82;
    // 프리즘: 해에서 곧게 뻗어 나오는 직선 방사 방향을 따라 생기고 미끄러진다. 7–13초 살다 사라진다.
    const want = strength > 0 ? Math.round(3 + 4 * strength) : 0;
    let spot = null;
    if (dt && prisms.length < want && Math.random() < dt * (prisms.length < 2 ? 2 : .7)) {
      // 햇살 줄기(beamNow) 또는 해 부채꼴 안의 직선 위에만 놓고, 종이 위는 비켜 간다.
      for (let tries = 0; tries < 18 && !spot; tries++) {
        const rayAng = beamNow.length
          ? beamNow[Math.floor(Math.random() * beamNow.length)][0] + (Math.random() - .5) * .03
          : dir + (Math.random() - .5) * spread * 1.6;
        const dist = 60 + Math.pow(Math.random(), 1.35) * (maxDist - 60);
        const px = sun.x + Math.cos(rayAng) * dist, py = sun.y + Math.sin(rayAng) * dist;
        if (px >= 12 && px <= W - 12 && py >= 12 && py <= H - 12 && offPaper(px, py)) spot = [px, py, rayAng];
      }
    }
    if (spot) {
      prisms.push({x:spot[0], y:spot[1],
        ang:spot[2], len:110 + Math.random() * 190, wid:26 + Math.random() * 38, age:0, life:7 + Math.random() * 6,
        v:4 + Math.random() * 6, kind:0});
    }
    for (const p of prisms) {
      p.age += dt;
      p.ang = Math.atan2(p.y - sun.y, p.x - sun.x);
      p.x += Math.cos(p.ang) * p.v * dt; p.y += Math.sin(p.ang) * p.v * dt;
      const env = Math.pow(Math.sin(Math.PI * clamp(p.age / p.life, 0, 1)), 1.4), a = env * Math.max(strength, .15) * .8 * (.85 + .15 * Math.sin(tt * 1.7 + p.len));
      if (a < .01) continue;
      cLens.save(); cLens.translate(p.x, p.y); cLens.rotate(p.ang);
      cLens.globalAlpha = Math.min(1, a);
      cLens.drawImage(prismSprites[p.kind], -p.len / 2, -p.wid / 2, p.len, p.wid);
      cLens.restore();
    }
    prisms = prisms.filter(p => p.age < p.life);
    if (!orbitOn || !sun.up) { flare = null; return; }
    // 해의 별빛: 가는 빛살 여덟 갈래가 천천히 돌며 반짝인다(해가 칸 뒤면 약하게).
    const star = strength * (1 - .6 * (sun.behind || 0));
    if (star > .02) {
      const rot = tt * .03, col = Math.round(light.r) + ',' + Math.round(light.g) + ',' + Math.round(light.b);
      for (let i = 0; i < 8; i++) {
        const a = rot + i * Math.PI / 4, L = (i % 2 ? 50 : 120) * (.8 + .25 * Math.sin(tt * 1.3 + i * 1.7));
        const g = cLens.createLinearGradient(sun.x, sun.y, sun.x + Math.cos(a) * L, sun.y + Math.sin(a) * L);
        g.addColorStop(0, 'rgba(255,252,240,' + (.55 * star) + ')'); g.addColorStop(.35, 'rgba(' + col + ',' + (.22 * star) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
        cLens.strokeStyle = g; cLens.lineWidth = i % 2 ? 1 : 1.6; cLens.globalAlpha = 1;
        cLens.beginPath(); cLens.moveTo(sun.x, sun.y); cLens.lineTo(sun.x + Math.cos(a) * L, sun.y + Math.sin(a) * L); cLens.stroke();
      }
    }
    // 이따금 지나가는 렌즈 플레어: 해에서 화면 가운데를 지나는 줄을 따라 육각 잔상 · 빛방울이 미끄러진다.
    if (!flare && dt && strength > .25 && tt > nextFlare) {
      // 플레어 줄은 종이 옆 빈 자리(해 반대쪽)를 지나게 겨눈다. 종이가 없으면 화면 가운데.
      let aimX = W / 2;
      if (paperRect) {
        const leftLane = paperRect.x / 2, rightLane = (paperRect.x + paperRect.w + W) / 2;
        aimX = Math.abs(sun.x - W / 2) < W * .08 ? (Math.random() < .5 ? leftLane : rightLane) : sun.x < W / 2 ? rightLane : leftLane;
      }
      flare = {age:0, dur:4.2 + Math.random() * 1.4, slide:.22 + Math.random() * .16, aimX, aimY:H * (.62 + Math.random() * .18)};
      nextFlare = tt + 24 + Math.random() * 18;
    }
    if (flare) {
      flare.age += dt;
      const f = flare.age / flare.dur;
      if (f >= 1) flare = null;
      else {
        const env = Math.pow(Math.sin(Math.PI * f), 1.5) * Math.max(strength, .3) * Math.min(1, strength / .15) * 2.8, vx = flare.aimX - sun.x, vy = flare.aimY - sun.y, shift = (f - .5) * flare.slide;
        for (const [at, size, shape, col, alpha] of FLARE_GHOSTS) {
          const x = sun.x + vx * (at + shift), y = sun.y + vy * (at + shift), a = alpha * env;
          if (a < .005) continue;
          if (shape === 'dot') {
            const g = cLens.createRadialGradient(x, y, 0, x, y, size);
            g.addColorStop(0, 'rgba(' + col + ',' + a + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
            cLens.fillStyle = g; cLens.globalAlpha = 1;
            cLens.beginPath(); cLens.arc(x, y, size, 0, 6.283); cLens.fill();
          } else {
            const g = cLens.createRadialGradient(x, y, 0, x, y, size);
            g.addColorStop(0, 'rgba(' + col + ',' + (a * .35) + ')'); g.addColorStop(.8, 'rgba(' + col + ',' + (a * .8) + ')'); g.addColorStop(1, 'rgba(' + col + ',' + (a * .25) + ')');
            hexPath(x, y, size, .3);
            cLens.fillStyle = g; cLens.globalAlpha = 1; cLens.fill();
            cLens.strokeStyle = 'rgba(' + col + ',' + (a * .9) + ')'; cLens.lineWidth = 1; cLens.stroke();
          }
        }
        // 플레어가 지나는 동안 해 둘레가 잠깐 더 번진다
        const bloom = cLens.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 140);
        bloom.addColorStop(0, 'rgba(255,248,230,' + (.09 * env) + ')'); bloom.addColorStop(1, 'rgba(255,248,230,0)');
        cLens.fillStyle = bloom; cLens.globalAlpha = 1;
        cLens.beginPath(); cLens.arc(sun.x, sun.y, 140, 0, 6.283); cLens.fill();
      }
    }
    cLens.globalAlpha = 1;
    cLens.globalCompositeOperation = 'source-over';
  }
  function maskPaper() {
    if (!lensMask) return;
    cLens.setTransform(1, 0, 0, 1, 0, 0);
    cLens.globalCompositeOperation = 'destination-in';
    cLens.drawImage(lensMask, 0, 0);
    cLens.globalCompositeOperation = 'source-over';
  }

  function frame(tt, still) {
    if (!light || !sky) return;
    const cover = still ? 0 : Math.pow(clamp(.5 + .5 * (Math.sin(tt * .13) * .6 + Math.sin(tt * .051 + 1.3) * .4), 0, 1), 2);
    const dim = 1 - .32 * cover * clamp(light.clouds / .5, 0, 1);
    glowEl.style.opacity = dim.toFixed(3);
    ghostEls.forEach(el => { el.style.opacity = ((Number(el.dataset.a) || 0) * dim * dim).toFixed(3); });
    const flicker = still ? .9 : (.84 + .08 * Math.sin(tt * 7.3) + .05 * Math.sin(tt * 13.1 + 1) + .03 * Math.sin(tt * 2.1));
    lanternEl.style.opacity = (light.lantern * flicker).toFixed(3);
    const dt = still ? 0 : Math.min(.1, Math.max(0, tt - lastT));
    lastT = tt;
    drawRays(still ? 0 : tt, dim);
    drawPoints(still ? 0 : tt, dt);
    if (still) { prisms = []; flare = null; glassDrops = []; edgeDrops = []; residue = []; cLens?.clearRect(0, 0, lensCv.width, lensCv.height); }
    else drawLens(tt, dt, dim);
  }

  function isCovered() {
    if (doc.hidden) return true;
    return Boolean(desk?.classList?.contains('notebook-open') && doc.querySelector?.('.play-desk.notebook-open > .climber-book'));
  }

  function loop(now) {
    if (isCovered()) { raf = 0; return; }
    raf = win.requestAnimationFrame(loop);
    if (now - lastFrame < 32) return;
    lastFrame = now;
    frame(now / 1000, false);
  }
  function startLoop() {
    if (raf || !active || isCovered()) return;
    if (reduced()) { frame(0, true); return; }
    lastT = win.performance?.now?.() / 1000 || 0;
    raf = win.requestAnimationFrame(loop);
  }
  function stopLoop() {
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
  }

  let deskObserver = null;
  function watchDesk(targetDesk) {
    deskObserver?.disconnect();
    deskObserver = null;
    if (!targetDesk || typeof win.MutationObserver !== 'function') return;
    deskObserver = new win.MutationObserver(() => {
      if (!active) return;
      if (isCovered()) stopLoop();
      else {
        if (sky) { resize(); measurePaper(); }
        startLoop();
      }
    });
    deskObserver.observe(targetDesk, {attributes: true, attributeFilter: ['class']});
  }

  function tweenTo(fromHour, toHour, minutes) {
    if (tween) win.cancelAnimationFrame(tween);
    tween = 0;
    if (reduced() || !(minutes > 0)) { applyHour(toHour); return; }
    const dur = Math.min(2600, 900 + minutes * 12), start = win.performance.now(), span = minutes / 60;
    const step = now => {
      const f = Math.min(1, (now - start) / dur), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      applyHour(fromHour + span * e);
      tween = f < 1 ? win.requestAnimationFrame(step) : 0;
    };
    tween = win.requestAnimationFrame(step);
  }

  function deactivate() {
    if (!active && !desk) return;
    active = false;
    stopLoop();
    deskObserver?.disconnect();
    deskObserver = null;
    if (tween) win.cancelAnimationFrame(tween);
    tween = 0;
    desk?.classList.remove('has-daylight');
    desk?.style.removeProperty('--d3-sky-ab');
    desk?.style.removeProperty('--d3-sky-as');
    desk?.style.removeProperty('--d3-sky-gk');
    desk?.style.removeProperty('--d3-sky-gw');
    desk?.style.removeProperty('--d3-sky-glare-l');
    deskVarsKey = '';
    sky?.remove();
    lensCv?.remove();
    prisms = []; flare = null;
    desk = null;
    lastEpoch = null;
  }

  function themeOn() {
    const root = doc.documentElement;
    return root?.dataset?.visualTheme === 'd3' && root?.dataset?.skin === 'field';
  }

  /* 달의 모양은 날짜가 바뀔 때만 달라진다. 하루에 3% 남짓 변하므로 눈에 띄게 바뀐 때에만 다시 그린다. */
  function applyMoonPhase(phase) {
    if (moonPhaseNow !== null && Math.abs(phase - moonPhaseNow) < .004) return;
    moonPhaseNow = phase;
    moonLitNow = moonLit(phase);
    sky.style.setProperty('--sky-ml', moonLitNow.toFixed(3));
    if (moonLitEl?.style) {
      moonLitEl.style.clipPath = moonClipPath(phase);
      moonLitEl.style.transform = moonFlip(phase);
    }
  }

  function sync(state) {
    const nextDesk = doc.querySelector('#game .play-desk.is-reading-layout');
    const on = Boolean(enabled && state && nextDesk && themeOn() && !nextDesk.classList.contains('is-outer-dungeon') && daylightApplies(state));
    if (!on) { deactivate(); return; }
    if (!sky) build();
    if (desk !== nextDesk) {
      desk?.classList.remove('has-daylight');
      desk = nextDesk;
      watchDesk(desk);
      deskVarsKey = '';
      lastEpoch = null;
    }
    if (sky.parentNode !== desk) desk.insertBefore(sky, desk.querySelector('.d3-grain') || desk.firstChild);
    if (lensCv.parentNode !== desk || lensCv.nextSibling) desk.appendChild(lensCv);
    desk.classList.add('has-daylight');
    active = true;
    const em = win.getComputedStyle?.(doc.documentElement).getPropertyValue('--d3-em-rgb').trim();
    const emChanged = Boolean(em) && em !== emRgb;
    if (em) emRgb = em;
    resize();
    measurePaper();
    if (emChanged && hourNow !== null) drawOrbit(sunT(hourNow), moonT(hourNow));
    let weather = '';
    try { weather = worldWeather(state).id || ''; } catch {}
    // 진행한 시간(elapsedMinutes)만 보면 설정에서 시각을 고친 것을 놓친다. 세계 시각 그 자체로 비교한다.
    let epoch = 0;
    try { epoch = Number(worldEpochMinutes(state.clock)) || 0; } catch {}
    applyMoonPhase(moonPhase(epoch));
    const hour = daylightHour(state);
    const target = weatherLight(sampleLight(hour), weather);
    setDeskVars(target, hour);
    if (weather !== weatherId || lastEpoch === null || hourNow === null) {
      weatherId = weather;
      precip = precipitation(weather);
      // 눈이 그친 뒤에도 남은 눈송이는 내리던 눈의 모양(함박눈이면 솜뭉치) 그대로 잦아든다.
      if (precip.kind === 'snow') snowHeavy = precip.amount > .75;
      if (lastEpoch === null || hourNow === null || epoch <= lastEpoch) applyHour(hour);
      else tweenTo(hourNow, hourNow + (epoch - lastEpoch) / 60, epoch - lastEpoch);
    } else if (epoch !== lastEpoch) {
      if (epoch < lastEpoch || epoch - lastEpoch > 24 * 60) applyHour(hour);
      else tweenTo(hourNow, hourNow + (epoch - lastEpoch) / 60, epoch - lastEpoch);
    }
    lastEpoch = epoch;
    startLoop();
  }

  function setEnabled(on, state) {
    enabled = Boolean(on);
    sync(state);
  }

  function setOrbit(on) {
    orbitOn = Boolean(on);
    if (sky) sky.dataset.orbit = orbitOn ? 'on' : 'off';
  }

  win.addEventListener?.('resize', () => { if (active && sky && !isCovered()) { resize(); measurePaper(); } });
  doc.addEventListener?.('visibilitychange', () => {
    if (!active) return;
    if (isCovered()) stopLoop();
    else {
      if (sky) { resize(); measurePaper(); }
      startLoop();
    }
  });
  reduceQuery?.addEventListener?.('change', () => {
    if (!active) return;
    stopLoop();
    startLoop();
  });

  // 유리 물방울 · 종이 위 쌓인 눈을 켜고 끈다(기본은 둘 다 켬).
  function setEffects(next = {}) { Object.assign(fx, next); }

  return {sync, setOrbit, setEnabled, setEffects, stop:deactivate};
}
