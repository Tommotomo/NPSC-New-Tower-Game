import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {
  DAYLIGHT_KEY, LIGHT_KEYS, ORBIT, SUN_ORBIT_KEY, arcPoint, daylightApplies, daylightHour, lightPhase, moonT, sampleLight,
  daylightPrefs, precipitation, sideShade, sunBehindColumn, sunDialHTML, sunOrbitPrefs, sunPosition, sunT, topClockMarkHTML, weatherLight,
  MOON_CYCLE_DAYS, MOON_DISC, moonClipPath, moonFlip, moonLit, moonPhase, moonPhaseName,
} from '../dist/ui/daylight.js';

const memory = () => {
  const map = new Map();
  return {getItem:key => map.has(key) ? map.get(key) : null, setItem:(key, value) => map.set(key, String(value))};
};

test('the sun rises at the left at 05, tops the screen at noon and sets at the right at 19', () => {
  assert.equal(sunT(4.99), null);
  assert.equal(sunT(5), 0);
  assert.equal(sunT(12), .5);
  assert.equal(sunT(19), null);
  assert.ok(sunT(18.9) > .95);
  const [rx] = arcPoint(0), [nx, ny] = arcPoint(.5), [sx] = arcPoint(1);
  assert.ok(rx < 0, '해는 왼쪽 화면 밖 아래에서 뜬다');
  assert.equal(nx, ORBIT.cx);
  assert.ok(ny < 10, '정오의 해는 화면 꼭대기(12시 방향)');
  assert.ok(sx > 100, '해는 오른쪽 화면 밖으로 진다');
  // 밤에는 같은 길로 달이 지난다
  assert.equal(moonT(12), null);
  assert.equal(moonT(19), 0);
  assert.equal(moonT(22.5), .5);
  assert.ok(Math.abs(moonT(4.999) - 1) < .01);
  // 캐릭터들이 잠드는 자정 전에도 달이 높이 떠 있다(21시엔 화면 위쪽 1/3, 22시부터 위쪽 15% 안)
  assert.ok(arcPoint(moonT(21))[1] < 33);
  for (const hour of [22, 22.5, 23, 23.5]) assert.ok(arcPoint(moonT(hour))[1] < 15, hour + '시의 달이 너무 낮다');
});

test('dawn (03:30–05:00) and dusk (21:00–22:30) join night and day; the four judged periods stay as they are', () => {
  assert.equal(lightPhase(2), '밤');
  assert.equal(lightPhase(3.5), '새벽');
  assert.equal(lightPhase(4.9), '새벽');
  assert.equal(lightPhase(5.2), '해돋이');
  assert.equal(lightPhase(12), '한낮');
  assert.equal(lightPhase(18), '해넘이');
  assert.equal(lightPhase(19.5), '땅거미');
  assert.equal(lightPhase(21), '밤');
  assert.equal(lightPhase(23), '밤');
  // 새벽: 별이 옅어지고 왼쪽 아래 지평이 밝아진다
  assert.ok(sampleLight(4.5).stars < sampleLight(2).stars);
  assert.ok(sampleLight(4.5).dawn > .3);
  assert.equal(sampleLight(12).dawn, 0);
  // 노을은 오른쪽
  assert.ok(sampleLight(18.5).dusk > .5 && sampleLight(18.5).washR > sampleLight(18.5).washL);
  assert.ok(sampleLight(21).dark > .5 && sampleLight(21).stars > .9, '21시에는 이미 밤');
  // 아침의 푸른빛은 왼쪽
  assert.ok(sampleLight(6).washL > .4 && sampleLight(6).b > sampleLight(6).r);
});

test('the light runs on without jumps through the whole day and wraps at midnight', () => {
  assert.deepEqual(LIGHT_KEYS[0].slice(1), LIGHT_KEYS[LIGHT_KEYS.length - 1].slice(1));
  let prev = sampleLight(0);
  for (let m = 5; m <= 1440; m += 5) {
    const next = sampleLight(m / 60);
    for (const key of ['dark', 'glow', 'stars', 'beams', 'dawn', 'dusk']) {
      assert.ok(Math.abs(next[key] - prev[key]) < .12, key + ' 값이 ' + m + '분에 튄다');
    }
    prev = next;
  }
  assert.deepEqual(sampleLight(24), sampleLight(0));
  // 정오 햇살은 은은하게(예전 시안의 쨍한 줄무늬보다 약하게)
  assert.ok(sampleLight(12).beams <= .55);
});

test('overcast and rain dim the sun and the stars; mist thickens the fog', () => {
  const noon = sampleLight(12), night = sampleLight(1);
  assert.equal(weatherLight(noon, 'rain').beams, 0);
  assert.ok(weatherLight(noon, 'overcast').glow < noon.glow);
  assert.ok(weatherLight(night, 'overcast').stars < night.stars);
  assert.ok(weatherLight(sampleLight(6), 'mist').mist > sampleLight(6).mist);
  assert.deepEqual(weatherLight(noon, 'clear'), noon);
});

test('the sky shows in towns and on tower floors, and turns off indoors', () => {
  const state = createGame({name:'시험 등반자'});
  assert.equal(daylightApplies(state), true, '도시(탑 밖)에서는 켠다');
  assert.equal(typeof daylightHour(state), 'number');
  assert.equal(daylightApplies({...state, place:'tower1'}), true, '탑 층에서도 해와 날씨를 켠다');
  assert.equal(daylightApplies({...state, place:'hall'}), false, '중앙 홀(실내)은 끈다');
  assert.equal(daylightApplies(null), false);
});

test('the sun orbit option is on by default and remembers off', () => {
  const store = memory();
  assert.equal(sunOrbitPrefs.get(store), true);
  assert.equal(sunOrbitPrefs.set(false, store), false);
  assert.equal(store.getItem(SUN_ORBIT_KEY), 'off');
  assert.equal(sunOrbitPrefs.get(store), false);
  sunOrbitPrefs.set(true, store);
  assert.equal(sunOrbitPrefs.get(store), true);
});

test('the top clock carries a small orbit: warm sun by day, violet at dawn, pale moon at night', () => {
  assert.match(sunDialHTML(12), /class="top-d3-sun" data-tone="sun" style="--sun-x:50\.0%;--sun-y:17\.6%"/);
  assert.match(sunDialHTML(4), /data-tone="dawn"/);
  assert.match(sunDialHTML(23), /data-tone="moon"/);
  assert.ok(!/<svg/.test(sunDialHTML(12)), '그림 상한이 있는 인라인 SVG는 쓰지 않는다');
  const app = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /<span class="top-d3-clock" aria-label="지금 시각과 날씨">\$\{topClockMarkHTML\(daylightHour\(state\)\)\}/);
  // 빛 연출을 끄면 예전 장식선
  assert.equal(topClockMarkHTML(12, false), '<span class="top-d3-line" aria-hidden="true"></span>');
  assert.match(topClockMarkHTML(12, true), /top-d3-sun/);
  assert.match(app, /event\.target\.matches\?\.\('\[data-daylight\]'\)/);
  assert.match(app, /daylight\.sync\(playing\(\) \? state : null\)/);
  assert.match(app, /event\.target\.matches\?\.\('\[data-sun-orbit\]'\)/);
});

test('settings › screen offers the whole time-of-day background switch and, under it, the sun orbit switch', () => {
  const settings = readFileSync(new URL('../dist/ui/game-settings.js', import.meta.url), 'utf8');
  assert.match(settings, /dsSwitch\(\{label:'시간대에 따라 바탕 바꾸기',[^}]*attrs:'data-daylight'\}\)/);
  assert.match(settings, /dsSwitch\(\{label:'해의 궤도 표시',[^}]*disabled:!daylightPrefs\.get\(\),attrs:'data-sun-orbit'\}\)/);
  assert.ok(settings.indexOf("data-daylight") < settings.indexOf("data-sun-orbit"), '전체 스위치가 위');
});

test('the whole switch is on by default and remembers off', () => {
  const store = memory();
  assert.equal(daylightPrefs.get(store), true);
  daylightPrefs.set(false, store);
  assert.equal(store.getItem(DAYLIGHT_KEY), 'off');
  assert.equal(daylightPrefs.get(store), false);
  // 끄면 화면 쪽은 책상에서 .d3-sky를 떼고 has-daylight를 지운다(예전 ::after가 돌아온다)
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  assert.match(js, /const on = Boolean\(enabled && state && nextDesk/);
  assert.match(js, /desk\?\.classList\.remove\('has-daylight'\);[\s\S]*sky\?\.remove\(\);/);
});

test('the sky layer sits between the place art and the grain, and replaces the orange corner light while on', () => {
  const css = readFileSync(new URL('../dist/ui/daylight.css', import.meta.url), 'utf8');
  const desk = 'html\\[data-skin="field"\\]\\[data-visual-theme="d3"\\] \\.play-desk\\.is-reading-layout';
  assert.match(css, new RegExp(desk + '\\.has-daylight::after \\{ content:none; \\}'));
  assert.match(css, new RegExp(desk + ' > \\.d3-sky \\{\\s*display:block; position:fixed; inset:0; z-index:-2; pointer-events:none;'));
  assert.match(css, /\.d3-sky\[data-orbit="off"\] \.d3-sky-orb \{ opacity:0; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  // 별과 먼지는 흐린 덩어리가 아니라 또렷한 점(캔버스에서 arc로 그린다)
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  assert.match(js, /cPt\.arc\(x, y, s\.r \* \.72, 0, 6\.283\)/);
  assert.match(js, /cPt\.arc\(x, y, d\.r \* \.62, 0, 6\.283\)/);
  // 설정에서 시각을 고쳐도(진행 시간은 그대로) 해가 따라오도록 세계 시각 그 자체로 비교한다
  assert.match(js, /epoch = Number\(worldEpochMinutes\(state\.clock\)\)/);
  // 별 · 먼지 캔버스는 화면 해상도(devicePixelRatio)로 그려 흐려지지 않는다
  assert.match(js, /win\.devicePixelRatio/);
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.match(html, /<link rel="stylesheet" href="\.\/ui\/daylight\.css">/);
  let depth = 0;
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; assert.ok(depth >= 0, 'daylight.css: 여는 괄호 없는 닫는 괄호'); }
  }
  assert.equal(depth, 0, 'daylight.css: 닫히지 않은 블록');
});

test('single clean base dim sits above screen light layers (preventing milky washout) without relying on double shade or text-shadow', () => {
  // 해가 칸 뒤(윗줄 아래)를 지날 때만 원반을 줄인다. 정오 꼭대기(윗줄 높이)는 그대로
  const [mx, my] = sunPosition(8), [nx, ny] = sunPosition(12);
  assert.equal(sunBehindColumn(mx, my), 1);
  assert.equal(sunBehindColumn(nx, ny), 0);
  // 원화 밝기(artBright)·채도(artSat) 곡선은 시간대별로 그대로 유지한다.
  assert.equal(sampleLight(9).artBright, .82);
  assert.equal(sampleLight(9).artSat, .86);
  assert.equal(sampleLight(12).artBright, .90);
  assert.equal(sampleLight(12).artSat, .95);
  assert.equal(sampleLight(0).artBright, .42);
  assert.equal(sampleLight(0).artSat, .55);

  const css = readFileSync(new URL('../dist/ui/daylight.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  // 단일 먹색 딤(.d3-sky-base)은 screen 빛·안개·햇살(d3-sky-ray) 위에, 별·입자(d3-sky-pt)와 해·궤도(d3-sky-orb) 아래에 놓는다.
  assert.ok(js.indexOf('d3-sky-ray') < js.indexOf('d3-sky-base'), 'screen 빛 층이 단일 딤 아래에서 원화를 먼저 비춘다');
  assert.ok(js.indexOf('d3-sky-base') < js.indexOf('d3-sky-pt') && js.indexOf('d3-sky-base') < js.indexOf('d3-sky-orb'));
  assert.ok(!js.includes('d3-sky-shade') && !css.includes('.d3-sky-shade'), '이중 재딤(.d3-sky-shade)을 두지 않는다');
  assert.ok(!css.includes('text-shadow:'), '좌·우측 글자를 그림자에 의지하게 하지 않는다');
  assert.match(css, /filter:blur\(\.3px\) saturate\(var\(--d3-sky-as,\.8\)\) brightness\(var\(--d3-sky-ab,\.72\)\)/);
  assert.match(css, /var\(--sky-base-l,\.70\)/);
  assert.match(css, /var\(--sky-base-c,\.18\)/);
  assert.match(css, /var\(--sky-base-r,\.74\)/);
  assert.match(js, /'--sky-so', \(edge \* \(1 - \.45 \* behind\)/);
});

test('when the sun is strong, prism fragments drift and a lens flare passes now and then, never over the scene paper', () => {
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../dist/ui/daylight.css', import.meta.url), 'utf8');
  // 해가 강할 때만: 햇살 세기 × 구름 가림이 기준을 넘어야 생긴다(밤 · 비 · 흐림엔 없음)
  assert.match(js, /const strength = clamp\(\(light\.beams \* dim - \.2\) \/ \.32, 0, 1\)/);
  assert.equal(weatherLight(sampleLight(12), 'rain').beams, 0);
  assert.ok(weatherLight(sampleLight(12), 'overcast').beams < .2);
  // 플레어는 이따금(24–42초마다), 궤도 표시를 끄면 해에 붙은 별빛 · 플레어는 뺀다
  assert.match(js, /nextFlare = tt \+ 24 \+ Math\.random\(\) \* 18/);
  assert.match(js, /if \(!orbitOn \|\| !sun\.up\) \{ flare = null;/);
  // 장면 종이 위는 비운다(색빛이 글자를 물들이지 않게)
  assert.match(js, /desk\?\.querySelector\('\.play-stage'\)/);
  assert.match(js, /cLens\.globalCompositeOperation = 'destination-in';\s*cLens\.drawImage\(lensMask, 0, 0\)/);
  // 화면 요소 위 층이지만 누르기를 막지 않고, 수첩을 펼치면 숨는다. 움직임 줄이기면 그리지 않는다
  assert.match(css, /> \.d3-sky-lens \{\s*display:block; position:fixed; inset:0; z-index:1; width:100%; height:100%; pointer-events:none;/);
  assert.match(css, /\.play-desk\.notebook-open > \.d3-sky-lens \{ display:none; \}/);
  assert.match(js, /if \(still\) \{ prisms = \[\]; flare = null;/);
  // 프리즘은 무작위 각도·회전 없이 늘 해 → 프리즘을 잇는 직선 방사 방향을 따른다.
  assert.match(js, /p\.ang = Math\.atan2\(p\.y - sun\.y, p\.x - sun\.x\)/);
  assert.doesNotMatch(js, /p\.ang \+= p\.spin/);
});

test('rain and snow: what falls for each weather, and bad weather veils the sun', () => {
  assert.deepEqual(precipitation('rain'), {kind:'rain', amount:.42});
  assert.equal(precipitation('shower').amount, 1);
  assert.equal(precipitation('snow').kind, 'snow');
  assert.equal(precipitation('clear').kind, null);
  const noon = sampleLight(12);
  assert.ok(weatherLight(noon, 'shower').dark > weatherLight(noon, 'rain').dark);
  assert.ok(weatherLight(noon, 'snow').artSat < noon.artSat);
  assert.equal(weatherLight(noon, 'heavy-snow').beams, 0);
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  // 종이 위 쌓인 눈 · 튀는 빗방울은 찢긴 종이 그림(border-image)의 윗가장자리를 따라간다
  assert.match(js, /cs\?\.borderImageSource/);
  assert.match(js, /paperEdge = \{x0:box\.x, step, ys\}/);
  // 함박눈이 그친 뒤 남은 눈송이는 그 모양대로 잦아든다(소나기로 바뀌어도 솜뭉치가 비로 둔갑하지 않게)
  assert.match(js, /if \(precip\.kind === 'snow'\) snowHeavy = precip\.amount > \.75;/);
  // 눈 오퍼시티 추천 감량(기본 눈송이 65% · 앞눈 보케 60% · 하늘 눈 장막 65%)
  assert.match(js, /cPt\.globalAlpha = \(near \? \.60 : \.51\) \* \(night > \.5 \? \.85 : 1\)/);
  assert.match(js, /cLens\.globalAlpha = \.42 \* snowLevel/);
});

test('the moon waxes and wanes with the game date: phase, lit area, name, clip shape, halo and star dimming', () => {
  const minutes = (...utc) => Date.UTC(...utc) / 60_000;
  const near = (a, b, tolerance) => Math.min(Math.abs(a - b), 1 - Math.abs(a - b)) < tolerance;
  // 실제 삭 · 보름(일식 · 월식이 있던 날)과 맞는다.
  assert.ok(near(moonPhase(minutes(2000, 0, 6, 18, 14)), 0, .001));
  assert.ok(near(moonPhase(minutes(2024, 3, 8, 18, 21)), 0, .02), '2024년 4월 8일 개기일식은 삭');
  assert.ok(near(moonPhase(minutes(2000, 0, 21, 4, 40)), .5, .02), '2000년 1월 21일 개기월식은 보름');
  assert.ok(near(moonPhase(minutes(2025, 2, 14, 6, 55)), .5, .02), '2025년 3월 14일 개기월식은 보름');
  // 한 삭망월 뒤에는 같은 모양으로 돌아온다. 값은 늘 0 이상 1 미만.
  const base = minutes(2026, 11, 20, 12, 0);
  assert.ok(near(moonPhase(base), moonPhase(base + MOON_CYCLE_DAYS * 1440), .0001));
  for (let day = -400; day < 400; day += 7) { const p = moonPhase(base + day * 1440); assert.ok(p >= 0 && p < 1); }
  assert.equal(moonPhase(NaN), .5);

  assert.equal(moonLit(0), 0);
  assert.ok(Math.abs(moonLit(.25) - .5) < 1e-9);
  assert.equal(moonLit(.5), 1);
  assert.deepEqual([0, .125, .25, .375, .5, .625, .75, .875, .99].map(moonPhaseName),
    ['삭', '초승달', '상현달', '차는 달', '보름달', '기우는 달', '하현달', '그믐달', '삭']);

  assert.equal(MOON_DISC, 16);
  assert.equal(moonClipPath(0), 'circle(0px)');
  assert.equal(moonClipPath(.5), 'circle(50%)');
  assert.equal(moonClipPath(.25), "path('M8 0 A8 8 0 0 1 8 16 A0.00 8 0 0 1 8 0 Z')");
  assert.match(moonClipPath(.125), /^path\('M8 0 A8 8 0 0 1 8 16 A5\.66 8 0 0 0 8 0 Z'\)$/, '초승달은 안쪽 호가 밝은 쪽으로 휜다');
  assert.match(moonClipPath(.375), /A5\.66 8 0 0 1 8 0 Z'\)$/, '차는 달은 안쪽 호가 어두운 쪽으로 휜다');
  assert.equal(moonClipPath(.875), moonClipPath(.125), '기우는 달은 같은 모양을 좌우로 뒤집어 쓴다');
  assert.equal(moonFlip(.2), 'none');
  assert.equal(moonFlip(.8), 'scaleX(-1)');

  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  assert.match(js, /<div class="d3-sky-moon"><i class="is-co"><\/i><i class="is-disc"><\/i><i class="is-lit"><\/i><\/div>/);
  assert.match(js, /applyMoonPhase\(moonPhase\(epoch\)\);/);
  assert.match(js, /const sa = light\.stars \* \(1 - \.38 \* moonLitNow \* moonUp\)/, '밝은 달이 떠 있을수록 별이 옅어진다');
  const css = readFileSync(new URL('../dist/ui/daylight.css', import.meta.url), 'utf8');
  assert.match(css, /\.d3-sky-moon > \.is-co \{[^}]*width:calc\(64px \+ 80px \* var\(--sky-ml,\.5\)\)/, '달무리는 보름일수록 넓다');
  assert.match(css, /\.d3-sky-moon > \.is-lit \{[^}]*width:16px; height:16px;[^}]*clip-path:circle\(50%\);/);
});

test('background artwork stays fixed in size across tab switches and canvases re-sync on visibility return', () => {
  const css = readFileSync(new URL('../dist/ui/daylight.css', import.meta.url), 'utf8');
  const js = readFileSync(new URL('../dist/ui/daylight.js', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /d3-sky-drift/, '배경 원화 크기를 흔드는 무한 확대·이동 키프레임을 두지 않는다');
  assert.match(js, /visibilitychange', \(\) => \{[\s\S]*?if \(sky\) \{ resize\(\); measurePaper\(\); \}\s*startLoop\(\);/);
});
