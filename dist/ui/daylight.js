// 메인 화면 시간대 빛 연출 (A안 · 해의 궤도).
// 기획 · 수치: 프로젝트 문서 claude/DAYLIGHT-MAIN-SCREEN-PLAN.md, 미리보기 「메인 화면 시간대 빛 연출 · A안」.
//
// - 해는 05시에 왼쪽 아래에서 떠서 12시에 화면 꼭대기를 지나 21시에 오른쪽으로 진다. 밤에는 같은 길로 달.
// - 빛은 게임 시각(worldTime)에서 계산한다. 새벽(03:30–05:00) · 땅거미(21:00–22:30)로 밤과 낮을 잇는다.
//   시간대 판정 넷(아침 · 낮 · 저녁 · 밤)은 world-clock.js 그대로이고, 여기서는 빛만 다룬다.
// - 층 순서: 장소 그림(.play-desk::before) → .d3-sky(먹색 · 빛 · 구름 · 안개 · 캔버스 · 궤도) → .d3-grain → 화면 요소.
//   켜져 있을 때는 책상의 ::after(주황 모서리 빛 · 궤도 원)를 끄고, 같은 먹색 그라데이션을 .d3-sky 맨 아래에 둔다.
// - 탑 층(1층 이상) · 실내(대기실 · 중앙 홀 · 관문) · 바깥 던전에서는 끈다. 해가 보일 곳이 아니다.
// - 시각이 바뀌면 지난 시각 → 새 시각으로 미끄러진다(움직임 줄이기면 바로). 매 프레임 바뀌는 것은 불투명도와 캔버스뿐이다.
// - 설정 › 화면 · 소리 › 외관: 「시간대에 따라 바탕 바꾸기」(전체, 끄면 예전 바탕)와
//   「해의 궤도 표시」(궤도선 · 해 · 달 · 렌즈 잔광만 숨김, 빛은 그대로 바뀜).

import {placeById} from '../game/data.js';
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
  [3.0,  150,170,255, 0,  0,  0,  .56,.42,.55, 0,  1,  .14,0,  0,  0,  0,  1],
  [3.5,  150,165,250, 0,  .04,0,  .52,.44,.56, 0,  .95,.26,.14,0,  0,  0,  .95],
  [4.2,  160,172,245, .10,.14,0,  .42,.50,.60, 0,  .6, .44,.42,0,  .05,0,  .85],
  [4.7,  178,182,240, .24,.26,0,  .33,.56,.64, .08,.22,.56,.68,0,  .12,0,  .6],
  [5.0,  175,195,255, .42,.40,0,  .27,.60,.68, .18,.08,.56,.72,0,  .2, 0,  .45],
  [6.0,  160,195,255, .50,.48,0,  .15,.66,.72, .40,0,  .42,.38,0,  .38,.1, .1],
  [7.5,  200,222,255, .45,.36,0,  .06,.74,.80, .40,0,  .22,.10,0,  .48,.3, 0],
  [9.0,  240,240,250, .40,.16,0,  .02,.82,.86, .30,0,  .06,0,  0,  .5, .5, 0],
  [12,   255,244,214, .44,.03,.03,0,  .90,.95, .52,0,  0,  0,  0,  .7, .6, 0],
  [14.5, 255,236,195, .40,0,  .10,.01,.88,.94, .40,0,  0,  0,  0,  .6, .55,0],
  [17,   255,214,150, .42,0,  .24,.05,.80,.95, .36,0,  0,  0,  .05,.55,.35,0],
  [19,   255,165,90,  .52,0,  .42,.14,.70,.95, .46,0,  .04,0,  .30,.55,.15,.1],
  [20.5, 255,112,62,  .56,0,  .50,.28,.60,.88, .30,.05,.08,0,  .62,.35,0,  .5],
  [21,   240,105,80,  .40,0,  .40,.34,.55,.82, .10,.15,.10,0,  .68,.15,0,  .7],
  [21.7, 190,120,170, .10,0,  .14,.46,.48,.66, 0,  .55,.10,0,  .32,0,  0,  .9],
  [22.5, 150,170,255, 0,  0,  0,  .55,.43,.56, 0,  .92,.10,0,  .04,0,  0,  1],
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
  mist: {beams:.6, stars:.5, mistAdd:.3},
  rain: {glow:.5, beams:0, dust:0, stars:.1, clouds:0, washL:.6, washR:.6, dawn:.5, dusk:.5, mistAdd:.12, darkAdd:.06},
});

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
   가운데 (50%, 104%), 가로 반지름 56%, 세로 98%인 타원의 위쪽 반. 05–12시가 앞 절반, 12–21시가 뒤 절반. */
export const ORBIT = Object.freeze({cx:50, rx:56, cy:104, ry:98});
export const arcPoint = t => [ORBIT.cx - ORBIT.rx * Math.cos(Math.PI * t), ORBIT.cy - ORBIT.ry * Math.sin(Math.PI * t)];
export function sunT(hour) {
  const h = wrapHour(hour);
  if (h < 5 || h >= 21) return null;
  return h < 12 ? (h - 5) / 7 * .5 : .5 + (h - 12) / 9 * .5;
}
export function moonT(hour) {
  const h = wrapHour(hour);
  if (h >= 5 && h < 21) return null;
  return (h >= 21 ? h - 21 : h + 3) / 8;
}

/* 해(또는 해가 뜨기 전 · 진 뒤의 지평 자리)의 화면 위치 [x%, y%]. */
export function sunPosition(hour) {
  const h = wrapHour(hour), t = sunT(h);
  return arcPoint(t !== null ? t : (h >= 21 || h < 3) ? 1.02 : -.02);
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

const PHASES = [[0,'밤'],[3.5,'새벽'],[5,'해돋이'],[6.5,'아침'],[9,'낮'],[11,'한낮'],[13.5,'오후'],[17,'저녁'],[19.5,'해넘이'],[21,'땅거미'],[22.5,'밤']];
export function lightPhase(hour) {
  const h = wrapHour(hour);
  let name = '밤';
  for (const [start, label] of PHASES) if (h >= start) name = label;
  return name;
}

/* 해가 보일 곳인가: 탑 층(1층 이상)과 실내는 끈다. 바깥 던전은 책상의 is-outer-dungeon으로 sync에서 거른다. */
export function daylightApplies(state) {
  if (!state?.clock || typeof state.place !== 'string') return false;
  if (Number(placeById[state.place]?.towerFloor) > 0) return false;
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
const TICK_HOURS = [5, 9, 12, 17, 21];
const SKY_MARKUP = '<i class="d3-sky-base"></i><i class="d3-sky-dark"></i><i class="d3-sky-hzl"></i><i class="d3-sky-hzr"></i>'
  + '<i class="d3-sky-wash is-l"></i><i class="d3-sky-wash is-r"></i><i class="d3-sky-glow"></i><i class="d3-sky-mglow"></i>'
  + '<i class="d3-sky-clouds"></i><i class="d3-sky-mist is-a"></i><i class="d3-sky-mist is-b"></i>'
  + '<canvas class="d3-sky-ray"></canvas><canvas class="d3-sky-pt"></canvas><i class="d3-sky-lantern"></i><i class="d3-sky-shade"></i>'
  + '<div class="d3-sky-orb"><canvas class="d3-sky-line"></canvas>'
  + '<i class="d3-sky-ghost"></i><i class="d3-sky-ghost"></i><i class="d3-sky-ghost"></i>'
  + '<div class="d3-sky-sun"><i class="is-co"></i><i class="is-co2"></i><i class="is-disc"></i></div>'
  + '<div class="d3-sky-moon"><i class="is-co"></i><i class="is-disc"></i></div></div>';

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

  let sky = null, desk = null, cvRay = null, cRay = null, cvPt = null, cPt = null, cvLine = null, cLine = null, orbitPts = [], emRgb = '136,173,250';
  let glowEl = null, lanternEl = null, ghostEls = [], sprites = null, skyLayer = null;
  let W = 0, H = 0, ptScale = 1, cum = [], orbitN = 140;
  let light = null, hourNow = null, sun = {x:0, y:0, up:false}, rayOrigin = null, beamNow = [];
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
    sprites = makeSprites();
    sky.dataset.orbit = orbitOn ? 'on' : 'off';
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
  function setDeskVars(l, hour) {
    if (!desk) return;
    const glare = sideShade(l, sunPosition(hour)[0]);
    const key = l.artBright.toFixed(2) + '|' + l.artSat.toFixed(2) + '|' + glare.left.toFixed(2);
    if (key === deskVarsKey) return;
    deskVarsKey = key;
    desk.style.setProperty('--d3-sky-ab', l.artBright.toFixed(3));
    desk.style.setProperty('--d3-sky-as', l.artSat.toFixed(3));
    desk.style.setProperty('--d3-sky-glare-l', glare.left.toFixed(2));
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
    st.setProperty('--sky-dawn', l.dawn.toFixed(3));
    st.setProperty('--sky-dusk', l.dusk.toFixed(3));
    st.setProperty('--sky-clouds', (l.clouds * .75).toFixed(3));
    st.setProperty('--sky-mist', l.mist.toFixed(3));
    const t = sunT(hourNow), anchor = t !== null ? t : (hourNow >= 21 || hourNow < 3) ? 1.02 : -.02;
    const [sx, sy] = arcPoint(t !== null ? t : anchor);
    st.setProperty('--sky-sx', sx.toFixed(2) + '%');
    st.setProperty('--sky-sy', sy.toFixed(2) + '%');
    const edge = t !== null ? clamp(Math.min(t, 1 - t) / .04, 0, 1) : 0, behind = t !== null ? sunBehindColumn(sx, sy) : 0;
    st.setProperty('--sky-so', (edge * (1 - .45 * behind)).toFixed(2));
    const shade = sideShade(l, sx);
    st.setProperty('--sky-shade-l', shade.left.toFixed(3));
    st.setProperty('--sky-shade-r', shade.right.toFixed(3));
    sun = {x:sx * W / 100, y:sy * H / 100, up:t !== null};
    const m = moonT(hourNow);
    if (m !== null) {
      const [mx, my] = arcPoint(m);
      st.setProperty('--sky-mx', mx.toFixed(2) + '%');
      st.setProperty('--sky-my', my.toFixed(2) + '%');
      st.setProperty('--sky-mo', (clamp(Math.min(m, 1 - m) / .06, 0, 1) * (.35 + .65 * l.stars)).toFixed(2));
    } else st.setProperty('--sky-mo', '0');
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

  /* 궤도선: 하루 길 전체는 포인트 색으로 옅게, 오늘 지나온 길은 밝게(밤엔 달의 길을 푸르게), 05 · 09 · 12 · 17 · 21시 점. */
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
      const [px, py] = arcPoint(sunT(hour === 21 ? 20.999 : hour));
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
    const sa = light.stars, starH = H * .53;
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
    cPt.globalAlpha = 1;
    cPt.globalCompositeOperation = 'source-over';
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
  }

  function loop(now) {
    raf = win.requestAnimationFrame(loop);
    if (now - lastFrame < 32) return;
    lastFrame = now;
    frame(now / 1000, false);
  }
  function startLoop() {
    if (raf || !active) return;
    if (reduced()) { frame(0, true); return; }
    lastT = win.performance?.now?.() / 1000 || 0;
    raf = win.requestAnimationFrame(loop);
  }
  function stopLoop() {
    if (raf) win.cancelAnimationFrame(raf);
    raf = 0;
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
    if (tween) win.cancelAnimationFrame(tween);
    tween = 0;
    desk?.classList.remove('has-daylight');
    desk?.style.removeProperty('--d3-sky-ab');
    desk?.style.removeProperty('--d3-sky-as');
    desk?.style.removeProperty('--d3-sky-glare-l');
    deskVarsKey = '';
    sky?.remove();
    desk = null;
    lastEpoch = null;
  }

  function themeOn() {
    const root = doc.documentElement;
    return root?.dataset?.visualTheme === 'd3' && root?.dataset?.skin === 'field';
  }

  function sync(state) {
    const nextDesk = doc.querySelector('#game .play-desk.is-reading-layout');
    const on = Boolean(enabled && state && nextDesk && themeOn() && !nextDesk.classList.contains('is-outer-dungeon') && daylightApplies(state));
    if (!on) { deactivate(); return; }
    if (!sky) build();
    if (desk !== nextDesk) {
      desk?.classList.remove('has-daylight');
      desk = nextDesk;
      deskVarsKey = '';
      lastEpoch = null;
    }
    if (sky.parentNode !== desk) desk.insertBefore(sky, desk.querySelector('.d3-grain') || desk.firstChild);
    desk.classList.add('has-daylight');
    active = true;
    const em = win.getComputedStyle?.(doc.documentElement).getPropertyValue('--d3-em-rgb').trim();
    const emChanged = Boolean(em) && em !== emRgb;
    if (em) emRgb = em;
    resize();
    if (emChanged && hourNow !== null) drawOrbit(sunT(hourNow), moonT(hourNow));
    let weather = '';
    try { weather = worldWeather(state).id || ''; } catch {}
    // 진행한 시간(elapsedMinutes)만 보면 설정에서 시각을 고친 것을 놓친다. 세계 시각 그 자체로 비교한다.
    let epoch = 0;
    try { epoch = Number(worldEpochMinutes(state.clock)) || 0; } catch {}
    const hour = daylightHour(state);
    const target = weatherLight(sampleLight(hour), weather);
    setDeskVars(target, hour);
    if (weather !== weatherId || lastEpoch === null || hourNow === null) {
      weatherId = weather;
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

  win.addEventListener?.('resize', () => { if (active && sky) resize(); });
  reduceQuery?.addEventListener?.('change', () => {
    if (!active) return;
    stopLoop();
    startLoop();
  });

  return {sync, setOrbit, setEnabled, stop:deactivate};
}
