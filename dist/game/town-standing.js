// 단골 표식과 마을 도감 (프로젝트 문서 EXPLORE-NEWS-PLAN.md 3.6 · 3.8절, 5단계).
// 숫자로 쌓는 평판이 아니라 그 마을에서 한 일을 일지 영수증에서 센다. 따로 저장하지 않는다.
// 마을 이야기 목록은 city-exploration.js가 불러올 때 등록한다(서로 불러오는 고리를 만들지 않으려고).
import {placeById} from './data.js';
import {districtById,districtsOf} from './districts.js';
import {STREET_CUES} from './stroll-data.js';
import {HIDDEN_CUES} from './stroll-hidden-data.js';
import {HOME_STANDING_BONUS} from './home-city-data.js';
import {affiliationStandingBonus} from './affiliations.js';
import {dungeonDeedsFromReceipt} from './outer-dungeon-state.js';

export const STANDING = Object.freeze([
  Object.freeze({level:0, label:'낯선 사람', need:0, news:0, gift:''}),
  Object.freeze({level:1, label:'얼굴을 앎', need:3, news:0, gift:'한 바퀴에 기척 한 장 더'}),
  Object.freeze({level:2, label:'단골', need:8, news:0, gift:'숨은 기척 · 판정 +1'}),
  Object.freeze({level:3, label:'동네 사람', need:15, news:1, gift:'지명 부탁 · 판정 +2'}),
]);
export const ATLAS_ZONE_XP = 30;

let storyIndex = () => new Map();
let built = null;
// id -> {town, zone, label}. city-exploration.js가 마을 이야기를 등록한다.
export function registerTownStories(provider) {
  storyIndex = provider;
  built = null;
}
function stories() {
  built ??= storyIndex();
  return built;
}
export const townStoryOf = id => stories().get(id) || null;

const object = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

// 일지를 한 번만 훑도록 길이와 마지막 줄로 기억해 둔다.
const memo = new WeakMap();
function scan(log) {
  const key = log.length+':'+(log.at(-1)?.id ?? '');
  const hit = memo.get(log);
  if (hit?.key === key) return hit.value;
  const towns = new Map();
  const seen = new Set();
  const townOf = place => {
    let row = towns.get(place);
    if (!row) towns.set(place, row = {deeds:new Map(), news:0});
    return row;
  };
  for (const line of log) {
    if (line?.role !== 'system' || typeof line.place !== 'string') continue;
    const wev = line.worldEvent;
    if (wev?.action === 'stage' && wev.resolved && typeof wev.id === 'string') {
      const row = townOf(line.place);
      if (!row.deeds.has('news:'+wev.id)) {
        row.deeds.set('news:'+wev.id, {kind:'news', label:'종루 소식 「'+String(wev.title || '').slice(0, 40)+'」'+(wev.late ? '에 늦게나마 몫을 보탰다' : '의 결말을 맺었다')});
        if (!wev.late) row.news++;
      }
    }
    if (line.guildRescue?.step === 4 && typeof line.guildRescue.id === 'string') {
      townOf(line.place).deeds.set('rescue:'+line.guildRescue.id, {kind:'guild', label:'길드 구조 의뢰를 마쳤다'});
    }
    for (const {key,...deed} of dungeonDeedsFromReceipt(line)) townOf(line.place).deeds.set('dungeon:'+key,deed);
    const id = line.cityEvent;
    if (typeof id !== 'string') continue;
    seen.add(id);
    if (object(line.stroll)) {
      if (typeof line.stroll.card === 'string') seen.add('card:'+line.stroll.card);
      const short = String(line.text || '').split(' · ').filter(Boolean);
      if (!line.stroll.street) townOf(line.place).deeds.set('story:'+id, {kind:'story', label:townStoryOf(id)?.label || short[0] || id});
      else if (line.stroll.kind === 'hidden') townOf(line.place).deeds.set('hidden:'+id, {kind:'hidden', label:short[1] || short[0] || '숨은 곳을 찾았다'});
      else if (line.stroll.grade === 'best' && ['hand','talk','eye'].includes(line.stroll.kind) && !line.worldEvent) {
        townOf(line.place).deeds.set('best:'+id, {kind:'street', label:(short[1] || short[0] || '거리의 일')+' — 잘 해냈다'});
      }
    } else if (townStoryOf(id)?.town === line.place) {
      townOf(line.place).deeds.set('story:'+id, {kind:'story', label:townStoryOf(id).label});
    }
  }
  const value = {towns, seen};
  memo.set(log, {key, value});
  return value;
}

export function townStanding(state, town = state?.place) {
  const row = scan(state?.log || []).towns.get(town) || {deeds:new Map(), news:0};
  const homeCity = state?.home?.city ?? state?.player?.homeCity ?? null;
  const homeBonus = homeCity && homeCity === town ? HOME_STANDING_BONUS : 0;
  const affBonus = affiliationStandingBonus(state, town);
  const count = row.deeds.size + homeBonus + affBonus;
  let level = 0;
  for (const step of STANDING) if (count >= step.need && row.news >= step.news) level = step.level;
  const next = STANDING[level + 1] || null;
  return {
    town, level, label:STANDING[level].label, count, news:row.news,
    isHome: homeBonus > 0, homeBonus, affiliationBonus: affBonus,
    deeds:[...row.deeds.values()],
    next:next ? {label:next.label, gift:next.gift, left:Math.max(0, next.need - count), newsLeft:Math.max(0, next.news - row.news)} : null,
  };
}

// 판정에 더하는 단골 몫. 단골 +1, 동네 사람 +2.
export function standingBonus(state, town = state?.place) {
  const level = townStanding(state, town).level;
  return level >= 3 ? {label:'동네 사람', value:2} : level >= 2 ? {label:'단골', value:1} : null;
}

// 마을 도감의 구역 칸: 어귀(또는 네 도시의 거리) + 공개 구역. 칸은 이야기 · 거리 기척 · 숨은 기척.
function zonesOf(town) {
  const place = placeById[town];
  if (!place) return [];
  const districts = districtsOf(town);
  const list = [{id:town, name:districts.some(d => !/\.guild$/u.test(d.id)) ? place.name+' 어귀' : place.name}];
  for (const district of districts) list.push({id:district.id, name:district.name});
  return list;
}

export function zoneCells(zoneId) {
  const district = districtById(zoneId);
  const town = district ? district.town : zoneId;
  const cells = [];
  for (const [id, story] of stories()) if (story.town === town && story.zone === zoneId) cells.push({key:id, kind:'story', label:story.label});
  for (const cue of STREET_CUES) if (cue.zone === zoneId) cells.push({key:'card:st:'+cue.id, kind:cue.kind, label:cue.see});
  for (const cue of HIDDEN_CUES) if (cue.zone === zoneId) cells.push({key:'card:hd:'+cue.id, kind:'hidden', label:cue.see});
  return cells;
}

export function townAtlas(state, town = state?.place) {
  const seen = scan(state?.log || []).seen;
  return zonesOf(town).map(zone => {
    const cells = zoneCells(zone.id).map(cell => ({...cell, seen:seen.has(cell.key)}));
    const got = cells.filter(cell => cell.seen).length;
    return {...zone, cells, seen:got, total:cells.length, complete:cells.length > 0 && got === cells.length};
  }).filter(zone => zone.total > 0);
}

// 이번 다가가기로 구역 칸이 다 채워지는가. 정산 전에 부른다.
export function completesZone(state, zoneId, key) {
  const cells = zoneCells(zoneId);
  if (!cells.some(cell => cell.key === key)) return false;
  const seen = scan(state?.log || []).seen;
  if (seen.has(key)) return false;
  return cells.every(cell => cell.key === key || seen.has(cell.key));
}

// 도감에 남는 구역 기념물. 일지에서 다시 읽는다.
export function atlasMementos(state) {
  const out = [];
  for (const line of state?.log || []) {
    if (line?.role === 'system' && object(line.stroll) && typeof line.stroll.atlasZone === 'string') {
      const district = districtById(line.stroll.atlasZone);
      out.push({zone:line.stroll.atlasZone, name:district ? district.name : placeById[line.stroll.atlasZone]?.name || line.stroll.atlasZone});
    }
  }
  return out;
}

export const STANDING_TOWNS = () => [...new Set([...STREET_CUES.map(cue => districtById(cue.zone)?.town || cue.zone)])].filter(id => placeById[id]);
