// 배경 음악 목록. 곡을 바꾸려면 dist/assets/music/에 파일을 넣고 이 목록만 고친다.
// title은 플레이어에 보이는 이름, file은 index.html 기준 경로. 순서가 재생 순서다.
// loop: {start, end, crossfade?} — 「한 곡 반복」 시 Web Audio API 무끊김 루프 구간(초). 인트로는 1회 재생 후 [start, end]를 반복.
export const MUSIC_TRACKS = Object.freeze([
  Object.freeze({
    id: 'time-flows', title: 'Time Flows', file: './assets/music/01-time-flows.mp3',
    loop: Object.freeze({start: 8.75, end: 86.12, crossfade: 0.04}),
  }),
  Object.freeze({
    id: 'the-great-discovery', title: 'The Great Discovery', file: './assets/music/02-the-great-discovery.mp3',
    loop: Object.freeze({start: 7.25, end: 69.25, crossfade: 0.04}),
  }),
  Object.freeze({
    id: 'the-perfect-formula', title: 'The Perfect Formula', file: './assets/music/03-the-perfect-formula.mp3',
    loop: Object.freeze({start: 8.66, end: 96.8239, crossfade: 0.08}),
  }),
  Object.freeze({
    id: 'whispers-in-crescarium', title: 'Whispers in Crescarium', file: './assets/music/04-whispers-in-crescarium.mp3',
    loop: Object.freeze({start: 28.72, end: 118.7597, crossfade: 0.05}),
  }),
  Object.freeze({
    id: 'an-empty-flask', title: 'An Empty Flask', file: './assets/music/05-an-empty-flask.mp3',
    loop: Object.freeze({start: 24.0, end: 187.2, crossfade: 0.015}),
  }),
  Object.freeze({
    id: 'the-moonlit-edge-of-the-abyss', title: 'The Moonlit Edge of the Abyss', file: './assets/music/06-the-moonlit-edge-of-the-abyss.mp3',
    loop: Object.freeze({start: 2.2, end: 95.8, crossfade: 2.0}),
  }),
  Object.freeze({
    id: 'an-old-grimoire', title: 'An Old Grimoire', file: './assets/music/07-an-old-grimoire.mp3',
    loop: Object.freeze({start: 59.98, end: 299.98, crossfade: 0.08}),
  }),
  Object.freeze({
    id: 'the-summer-you-were-here', title: 'The Summer You Were Here', file: './assets/music/08-the-summer-you-were-here.mp3',
    loop: Object.freeze({start: 52.3, end: 244.3, crossfade: 0.03}),
  }),
  Object.freeze({
    id: 'snowy-day-3', title: 'Snowy Day 3', file: './assets/music/09-snowy-day-3.mp3',
    loop: Object.freeze({start: 32.7943, end: 151.9667, crossfade: 0.015}),
  }),
  Object.freeze({
    id: 'seaside-after-school', title: 'Seaside After School', file: './assets/music/10-seaside-after-school.mp3',
    loop: Object.freeze({start: 29.75, end: 149.75, crossfade: 0.015}),
  }),
  Object.freeze({
    id: 'piano-melancholy-3', title: 'Piano Melancholy 3', file: './assets/music/11-piano-melancholy-3.mp3',
    loop: Object.freeze({start: 10.4856, end: 106.1499, crossfade: 0.015}),
  }),
  Object.freeze({
    id: 'memories-6', title: 'Memories 6', file: './assets/music/12-memories-6.mp3',
    loop: Object.freeze({start: 40.7044, end: 157.3711, crossfade: 0.015}),
  }),
  Object.freeze({
    id: 'starry', title: 'Starry', file: './assets/music/13-starry.mp3',
    loop: Object.freeze({start: 7.5338, end: 122.8585, crossfade: 0.015}),
  }),
]);

// 마을 · 던전별 배경 음악 (옵션에서 「마을에 따라 틀기」 선택 시 장소 이동에 맞춰 페이드인 재생).
// loop: {start, end, crossfade?} — Web Audio API 무끊김 루프 구간(초). 인트로는 1회 재생 후 [start, end]를 반복.
export const TOWN_BGM_TRACKS = Object.freeze({
  bellgate: Object.freeze({
    id: 'town-bellgate', place: 'bellgate', title: '종문성 · Snowy Village 2', file: './assets/music/town-bellgate.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 15.853651, end: 118.126372, crossfade: 0.015}),
  }),
  orchardfold: Object.freeze({
    id: 'town-orchardfold', place: 'orchardfold', title: '사과울 · Harvest 2', file: './assets/music/town-orchardfold.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 6.6562, end: 94.5133, crossfade: 0.015}),
  }),
  fourways: Object.freeze({
    id: 'town-fourways', place: 'fourways', title: '네갈래 · Two Violins', file: './assets/music/town-fourways.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 14.7692, end: 48.2, crossfade: 1.2}),
  }),
  sunveil: Object.freeze({
    id: 'town-sunveil', place: 'sunveil', title: '해가림 · Southern Cross', file: './assets/music/town-sunveil.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 39.627, end: 94.4841, crossfade: 0.02}),
  }),
  charwood: Object.freeze({
    id: 'town-charwood', place: 'charwood', title: '숯메 · Bonfire', file: './assets/music/town-charwood.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 14.4493, end: 96.735, crossfade: 0.015}),
  }),
  sumbi: Object.freeze({
    id: 'town-sumbi', place: 'sumbi', title: '숨비곶 · Cerulean Relics', file: './assets/music/town-sumbi.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 4.5, end: 114.5, crossfade: 2.5}),
  }),
  cloudanchor: Object.freeze({
    id: 'town-cloudanchor', place: 'cloudanchor', title: '구름닻 · Whistling Winds', file: './assets/music/town-cloudanchor.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 8.4803, end: 96.5238, crossfade: 0.015}),
  }),
  scalemere: Object.freeze({
    id: 'town-scalemere', place: 'scalemere', title: '비늘못 · Dream of That Day', file: './assets/music/town-scalemere.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 20.6868, end: 152.4515, crossfade: 0.015}),
  }),
  snowcrest: Object.freeze({
    id: 'town-snowcrest', place: 'snowcrest', title: '눈마루 · Holy Night', file: './assets/music/town-snowcrest.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 17.4, end: 115.6, crossfade: 1.8}),
  }),
  glowmarsh: Object.freeze({
    id: 'town-glowmarsh', place: 'glowmarsh', title: '반딧늪 · Sky of Fireflies', file: './assets/music/town-glowmarsh.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 1.0096, end: 207.7789, crossfade: 0.02}),
  }),
  feverbloom: Object.freeze({
    id: 'town-feverbloom', place: 'feverbloom', title: '열꽃성 · Starry Sky and Blossoms', file: './assets/music/town-feverbloom.mp3', credit: 'Amacha Music',
    loop: Object.freeze({start: 12.4747, end: 140.4747, crossfade: 0.02}),
  }),
  redforge: Object.freeze({
    id: 'town-redforge', place: 'redforge', title: '노을쇠 · Burnished Silver Tavern', file: './assets/music/town-redforge.mp3', credit: 'alaki paca / OpenTracks',
    loop: Object.freeze({start: 17.983832, end: 113.983832, crossfade: 0.015}),
  }),
  sailport: Object.freeze({
    id: 'town-sailport', place: 'sailport', title: '돛나루 · Memories', file: './assets/music/town-sailport.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 18.603764, end: 136.050567, crossfade: 0.015}),
  }),
  floodgarden: Object.freeze({
    id: 'town-floodgarden', place: 'floodgarden', title: '물버들뜰 · Starry', file: './assets/music/town-floodgarden.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 7.5338, end: 122.8585, crossfade: 0.015}),
  }),
  tower: Object.freeze({
    id: 'town-tower', place: 'tower0', title: '문턱도시 · Dungeon Tower', file: './assets/music/town-tower.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 3.544014, end: 88.294014, crossfade: 0.015}),
  }),
});

export const CONTINENT_BGM_TRACKS = Object.freeze({
  svalen: Object.freeze({
    id: 'continent-svalen', continent: 'svalen', title: '스발렌 · Snowy Day 4', file: './assets/music/continent-svalen.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 39.2273, end: 146.5214, crossfade: 0.015}),
  }),
  valtera: Object.freeze({
    id: 'continent-valtera', continent: 'valtera', title: '발테라 · Nostalgic 2', file: './assets/music/continent-valtera.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 14.9577, end: 166.9249, crossfade: 0.015}),
  }),
  ardena: Object.freeze({
    id: 'continent-ardena', continent: 'ardena', title: '아르데나 · Folk Roma', file: './assets/music/continent-ardena.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 15.1623, end: 86.001, crossfade: 0.015}),
  }),
  mirzar: Object.freeze({
    id: 'continent-mirzar', continent: 'mirzar', title: '미르자르 · Deep Valley 2', file: './assets/music/continent-mirzar.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 14.7915, end: 172.9091, crossfade: 0.015}),
  }),
  sarawa: Object.freeze({
    id: 'continent-sarawa', continent: 'sarawa', title: '사라와 · Holy Place', file: './assets/music/continent-sarawa.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 11.2497, end: 120.3406, crossfade: 0.015}),
  }),
  nevra: Object.freeze({
    id: 'continent-nevra', continent: 'nevra', title: '네브라 · Whisper 3', file: './assets/music/continent-nevra.mp3', credit: 'PeriTune (CC BY 4.0)',
    loop: Object.freeze({start: 34.3797, end: 135.713, crossfade: 0.015}),
  }),
});

const OVERSEAS_PLACE_CONTINENT = Object.freeze({
  havvik: 'svalen', bokholm: 'svalen', lysdal: 'svalen', turna: 'svalen',
  blancfort: 'valtera', corval: 'valtera', montpetra: 'valtera', oliveira: 'valtera', grimont: 'valtera',
  vetria: 'ardena', roccava: 'ardena', vallenera: 'ardena', solfara: 'ardena',
  tarkan: 'mirzar', nazir: 'mirzar', kasbar: 'mirzar', durman: 'mirzar',
  'bandar-kaya': 'sarawa', tamarang: 'sarawa', rumanga: 'sarawa', 'prasat-mula': 'sarawa',
  kaliska: 'nevra', belgora: 'nevra', yarna: 'nevra', sorvin: 'nevra',
});

export function townTrackForPlace(placeId) {
  if (!placeId || typeof placeId !== 'string') return null;
  if (TOWN_BGM_TRACKS[placeId]) return TOWN_BGM_TRACKS[placeId];
  const continent = OVERSEAS_PLACE_CONTINENT[placeId];
  if (continent && CONTINENT_BGM_TRACKS[continent]) return CONTINENT_BGM_TRACKS[continent];
  if (placeId === 'forestEntrance' || /^tower\d+$/u.test(placeId)) return TOWN_BGM_TRACKS.tower;
  return null;
}
