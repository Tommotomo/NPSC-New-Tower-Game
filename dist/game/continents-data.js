import {placeById} from './data.js';

// 탑 본대륙과 6개의 먼 대륙 정본 메타데이터.
// 기획: CONTINENTS-LORE-PLAN.md, CONTINENTS-SYSTEM-PLAN.md.
export const CONTINENTS = Object.freeze({
  tower: Object.freeze({
    id: 'tower',
    name: '탑 본대륙',
    label: 'TOWER CONTINENT',
    direction: '중앙',
    climate: '온대 · 사계절',
    gateway: 'bellgate',
    mapPin: Object.freeze([50, 46]),
  }),
  svalen: Object.freeze({
    id: 'svalen',
    name: '스발렌',
    label: 'SVALEN',
    direction: '북서',
    climate: '극지 · 빙해 · 백야/극야',
    gateway: 'havvik',
    art: './assets/svalen.webp',
    mapPin: Object.freeze([18, 17]),
  }),
  valtera: Object.freeze({
    id: 'valtera',
    name: '발테라',
    label: 'VALTERA',
    direction: '서',
    climate: '온대 · 구대륙 · 석림',
    gateway: 'blancfort',
    art: './assets/valtera.webp',
    mapPin: Object.freeze([16, 48]),
  }),
  ardena: Object.freeze({
    id: 'ardena',
    name: '아르데나',
    label: 'ARDENA',
    direction: '남서',
    climate: '화산 · 지열 · 지중해',
    gateway: 'vetria',
    art: './assets/ardena.webp',
    mapPin: Object.freeze([19, 81]),
  }),
  mirzar: Object.freeze({
    id: 'mirzar',
    name: '미르자르',
    label: 'MIRZAR',
    direction: '남',
    climate: '건조 고원 · 소금 평원 · 대협곡',
    gateway: 'tarkan',
    art: './assets/mirzar.webp',
    mapPin: Object.freeze([50, 83]),
  }),
  sarawa: Object.freeze({
    id: 'sarawa',
    name: '사라와',
    label: 'SARAWA',
    direction: '동남',
    climate: '열대 · 원시 정글 · 대하',
    gateway: 'bandar-kaya',
    art: './assets/sarawa.webp',
    mapPin: Object.freeze([82, 81]),
  }),
  nevra: Object.freeze({
    id: 'nevra',
    name: '네브라',
    label: 'NEVRA',
    direction: '동북',
    climate: '마력 안개 · 지맥 고지',
    gateway: 'kaliska',
    art: './assets/nevra.webp',
    mapPin: Object.freeze([82, 19]),
  }),
});

export const CONTINENT_IDS = Object.freeze(Object.keys(CONTINENTS));

export function continentOf(placeId) {
  return placeById[placeId]?.continent || 'tower';
}

export function continentInfo(continentId) {
  return CONTINENTS[continentId] || CONTINENTS.tower;
}

export function isOverseasPlace(placeId) {
  return continentOf(placeId) !== 'tower';
}
