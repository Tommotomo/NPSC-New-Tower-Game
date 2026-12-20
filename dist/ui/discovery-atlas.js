import {discoveryAtlas, searchDiscovery} from '../game/discovery-atlas.js';
import {dsIcon,escapeHTML as h} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {PLACES, placeById} from '../game/data.js';
import {chartedPlace} from './map.js';
import {atlasMementos,STANDING_TOWNS,townAtlas,townStanding} from '../game/town-standing.js';
import {CONTINENTS, CONTINENT_IDS, continentOf} from '../game/continents-data.js';
import {VOYAGE_ROUTES} from '../game/voyage-routes.js';
import {townShopItems} from '../game/city-markets.js';
import {townInn} from '../game/town-inns.js';
import {settingRecords} from '../game/city-lore-data.js';
import {homeCityId} from '../game/home-city.js';
import {OUTER_DUNGEONS} from '../game/outer-dungeon-data.js';
import {endReached, outerDungeonDecision, outerDungeonKeepsakeGiven} from '../game/outer-dungeon-state.js';
import {TOWER_ZONES} from '../game/tower-db.js';
import {travellingParty} from '../game/party.js';

const OVERSEAS_CONTINENTS = Object.freeze(CONTINENT_IDS.filter(id => id !== 'tower'));
const ruinsByContinent = new Map(CONTINENT_IDS.map(id => [id, OUTER_DUNGEONS.filter(dungeon => continentOf(dungeon.town) === id)]));
const TOWER_GATEWAYS = Object.freeze(['sumbi', 'glimmercove', 'sunveil', 'scalemere', 'cloudanchor']);
const specialtiesByPlace = new Map();
for (const item of townShopItems) {
  if (!item.originPlace) continue;
  const list = specialtiesByPlace.get(item.originPlace) || [];
  list.push(item);
  specialtiesByPlace.set(item.originPlace, list);
}
const loreByPlace = new Map(settingRecords.map(rec => [rec.id, rec]));

// 마을 도감: 다녀온 마을의 구역마다 칸(이야기 · 거리 기척 · 숨은 곳)을 채운다. 다 채우면 구역 기념물.
function townRows(state) {
  const visited = new Set(state.visited || []);
  const mementos = new Set(atlasMementos(state).map(row => row.zone));
  const rows = [];
  for (const town of STANDING_TOWNS()) {
    if (!visited.has(town)) continue;
    const place = PLACES.find(row => row.id === town);
    const standing = townStanding(state, town);
    for (const zone of townAtlas(state, town)) {
      const seen = zone.cells.filter(cell => cell.seen).map(cell => cell.label);
      rows.push({id:'town.'+zone.id, zoneId:town, title:(place?.name || town)+' · '+zone.name, status:zone.complete ? '완성' : zone.seen+' / '+zone.total,
        text:[standing.label+(standing.count ? ' · 한 일 '+standing.count : ''), mementos.has(zone.id) ? '구역 기념물 · '+zone.name+' 표지' : '', ...standing.deeds.filter(deed => deed.kind==='dungeon').map(deed => deed.label), ...seen.slice(0, 6)].filter(Boolean).join('\n')});
    }
  }
  return rows;
}

function continentPlaces(continentId) {
  return PLACES.filter(place => continentOf(place.id) === continentId);
}

function routesForContinent(continentId) {
  return VOYAGE_ROUTES.filter(route => continentOf(route.from) === continentId || continentOf(route.to) === continentId);
}

// 먼 대륙 도감: 6개 해외 대륙의 항로 개요와 방문·발견한 25개 지역의 특산물·여관·풍속을 기록한다.
export function overseasAtlasRows(state) {
  const visited = new Set(state?.visited || []);
  const discovered = new Set(state?.discovered || []);
  const home = state ? homeCityId(state) : null;
  const rows = [];
  for (const cid of OVERSEAS_CONTINENTS) {
    const info = CONTINENTS[cid];
    const places = continentPlaces(cid);
    const visitedPlaces = places.filter(p => visited.has(p.id));
    const directRoutes = routesForContinent(cid).filter(r => !r.ring);
    const routeHint = directRoutes.map(r => {
      const fromName = placeById[r.from]?.name || r.from;
      const toName = placeById[r.to]?.name || r.to;
      return `${fromName} ↔ ${toName} (${r.name}, ${r.hours}시간 · ${formatCompactMoney(r.fare)}${r.evenDayOnly ? ' · 짝수 날' : ''})`;
    }).join(' / ');
    rows.push({
      id: 'continent.' + cid,
      zoneId: cid,
      title: `${info.name} 대륙 (${info.direction})`,
      status: visitedPlaces.length ? `방문 ${visitedPlaces.length} / ${places.length}` : '미답',
      text: [`기후 · ${info.climate}`, routeHint ? `관문 항로 · ${routeHint}` : ''].filter(Boolean).join('\n'),
    });
    for (const place of places) {
      const isVisited = visited.has(place.id);
      const isKnown = isVisited || discovered.has(place.id) || home === place.id;
      if (!isKnown) continue;
      const isHere = state?.place === place.id;
      const isHome = home === place.id;
      const status = isHere ? '현재 위치' : isHome && isVisited ? '거처 · 방문' : isHome ? '거처 · 발견' : isVisited ? '방문' : '발견';
      const lines = [place.description];
      if (isVisited) {
        const specs = specialtiesByPlace.get(place.id) || [];
        if (specs.length) lines.push('특산물 · ' + specs.map(s => `${s.name}(${formatCompactMoney(s.price)})`).join(', '));
        const inn = townInn(place.id);
        if (inn) lines.push(`여관 · ${inn.name} (${formatCompactMoney(inn.price)})`);
        const lore = loreByPlace.get(place.id);
        if (lore?.sections?.length) {
          lines.push('풍속 · ' + lore.sections.map(sec => sec.title).join(' · '));
        }
      }
      rows.push({
        id: 'overseas.' + place.id,
        zoneId: cid,
        title: `${info.name} · ${place.name}`,
        status,
        text: lines.filter(Boolean).join('\n'),
      });
    }
  }
  return rows;
}

const atlasOf = state => ({...discoveryAtlas(state), towns:townRows(state), overseas:overseasAtlasRows(state)});

// 리뉴얼(D-3) 도감 오른쪽: 다녀온 곳의 그림을 포스터 카드로 펼친다. 다른 화면 결에서는 숨긴다.
function posterFan(state) {
  const seen = new Set(state.visited || []);
  const cards = PLACES.filter(place => seen.has(place.id) && place.art).slice(-9).map(place => {
    const at = chartedPlace(state, place);
    const sub = Number.isInteger(place.towerFloor) ? place.towerFloor + '층' : (at.region || '탑 바깥');
    return `<li class="atlas-poster${place.id === state.place ? ' is-here' : ''}"><img src="${h(place.art)}" alt="" loading="lazy"><span><strong>${h(at.name)}</strong><small>${h(sub)}</small></span></li>`;
  });
  return cards.length ? `<ul class="atlas-posters d3-only" aria-label="다녀온 곳 그림">${cards.join('')}</ul>` : '';
}

const sections = {zones:'구역',floors:'층',monsters:'몬스터',loot:'전리품',towns:'마을',overseas:'먼 대륙'};
const pageSize = 12;
let owner = '', view;

function current(state) {
  if (state.id !== owner || !view) {
    owner = state.id;
    view = {open:false,docTab:'atlas',tab:'zones',query:'',page:0,worldContinent:continentOf(state.place),ruinContinent:'all',ruinPick:null};
  }
  return view;
}

export function setAtlasDocTab(state, docTab) {
  if (!state) return;
  const v = current(state);
  v.docTab = docTab;
}

export function worldMapView(state, selectedContinent = null) {
  const visited = new Set(state?.visited || []);
  const discovered = new Set(state?.discovered || []);
  const home = state ? homeCityId(state) : null;
  const currentContinent = continentOf(state?.place);
  const picked = selectedContinent && CONTINENTS[selectedContinent] ? selectedContinent : currentContinent;
  const allOverseas = PLACES.filter(p => continentOf(p.id) !== 'tower');
  const visitedOverseasCount = allOverseas.filter(p => visited.has(p.id)).length;

  const pins = CONTINENT_IDS.map(cid => {
    const info = CONTINENTS[cid];
    const [x, y] = info.mapPin;
    const isHere = cid === currentContinent;
    const isPicked = cid === picked;
    let badge = '본대륙';
    let pinState = isHere ? 'here' : 'visited';
    if (cid !== 'tower') {
      const places = continentPlaces(cid);
      const count = places.filter(p => visited.has(p.id)).length;
      badge = count ? `${count}/${places.length}` : '미답';
      pinState = isHere ? 'here' : count ? 'visited' : 'unvisited';
    } else if (isHere) {
      badge = '지금';
    }
    const ruinCount = ruinsByContinent.get(cid).length;
    const label = `${info.name} (${info.direction}) · ${isHere ? '현재 대륙' : badge}${ruinCount ? ` · 유적·던전 ${ruinCount}곳` : ''}`;
    return `<button type="button" class="atlas-worldmap__pin" data-worldmap-continent="${h(cid)}" data-state="${pinState}" data-worldmap-ruin-count="${ruinCount}" aria-pressed="${isPicked}" aria-label="${h(label)}" style="left:${x}%;top:${y}%">` +
      `<span class="atlas-worldmap__pin-dot" aria-hidden="true"></span>` +
      `<span class="atlas-worldmap__pin-tag"><strong>${h(info.name)}</strong><small class="dossier-mono">${h(badge)}</small>${ruinCount ? `<span class="atlas-worldmap__ruin-count" aria-hidden="true">${dsIcon('stairs-down', {size:'xs', className:'map-ruin-icon'})}${ruinCount}</span>` : ''}</span>` +
      `</button>`;
  }).join('');

  const info = CONTINENTS[picked];
  const isHereContinent = picked === currentContinent;
  const placesList = picked === 'tower'
    ? TOWER_GATEWAYS.map(id => placeById[id]).filter(Boolean)
    : continentPlaces(picked);
  const placeChips = placesList.map(place => {
    const isHere = state?.place === place.id;
    const isVisited = visited.has(place.id);
    const isKnown = isVisited || discovered.has(place.id) || home === place.id || place.id === info.gateway;
    const isHome = home === place.id;
    const chipClass = isHere ? 'is-here' : isVisited ? 'is-visited' : isKnown ? 'is-known' : 'is-unknown';
    const text = isKnown
      ? `${isHome ? '⌂ ' : ''}${place.name}${place.id === info.gateway && picked !== 'tower' ? ' (관문)' : ''}`
      : '미답 지역';
    const chipTone = isHere ? 'warning' : isVisited ? 'success' : 'neutral';
    return `<span class="ds-badge ds-badge--status atlas-worldmap__chip ${chipClass}" data-tone="${chipTone}">${h(text)}</span>`;
  }).join('');

  const ruins = ruinsByContinent.get(picked);
  const ruinItems = ruins.map(dungeon => {
    const cleared = endReached(state, dungeon.id);
    const thumb = cleared && dungeon.end?.image
      ? `<span class="atlas-wm-ruin-thumb"><img src="${h(dungeon.end.image)}" alt="" loading="lazy"></span>`
      : `<span class="atlas-wm-ruin-thumb is-unexplored" aria-hidden="true">❖</span>`;
    const badge = cleared
      ? `<span class="ds-badge ds-badge--status dossier-mono" data-tone="success">답사 완료</span>`
      : `<span class="ds-badge ds-badge--status dossier-mono" data-tone="neutral">미답사</span>`;
    return `<li class="${cleared ? 'is-cleared' : 'is-unexplored'}" data-worldmap-ruin="${h(dungeon.id)}" data-town="${h(dungeon.town)}" data-gate="${h(dungeon.gate)}">` +
      `<button type="button" class="atlas-wm-ruin-btn" data-atlas-open-ruin="${h(dungeon.id)}">` +
      `${thumb}<span class="atlas-wm-ruin-copy"><strong>${h(dungeon.name)}</strong><span>${h(placeById[dungeon.town].name)} · 입구 ${h(dungeon.gateName)}</span></span>${badge}` +
      `</button></li>`;
  }).join('');

  const routes = routesForContinent(picked);
  const routeItems = routes.map(r => {
    const a = placeById[r.from]?.name || r.from;
    const b = placeById[r.to]?.name || r.to;
    const kind = r.kind === 'air' ? '하늘 항로' : r.kind === 'strait' ? '해협 항로' : r.ring ? '외곽 순환' : '직통 해로';
    const note = r.evenDayOnly ? ' · 짝수 날' : '';
    return `<li><strong>${h(a)} ↔ ${h(b)}</strong><span class="dossier-mono">${h(kind)} · ${h(r.name)} · ${r.hours}시간 · ${renderMoney(r.fare)}${note}</span></li>`;
  }).join('');

  return `<figure class="atlas-doc-figure atlas-worldmap">` +
    `<figcaption class="atlas-worldmap__head"><span class="dossier-mono">세계지도 · 탑 본대륙과 여섯 먼 대륙</span><span class="atlas-worldmap__summary"><span class="atlas-worldmap__ruin-key">${dsIcon('stairs-down', {size:'xs', className:'map-ruin-icon'})}유적·던전 ${OUTER_DUNGEONS.length}곳</span><span class="ds-badge ds-badge--status atlas-status-badge dossier-mono" data-tone="info">해외 방문 ${visitedOverseasCount} / ${allOverseas.length}</span></span></figcaption>` +
    `<div class="atlas-worldmap__canvas" role="group" aria-label="세계지도 대륙 선택">` +
      `<img loading="lazy" src="./assets/world-map.jpg" alt="탑 본대륙과 여섯 먼 대륙, 원양 항로가 그려진 세계지도">` +
      `<div class="atlas-worldmap__pins">${pins}</div>` +
    `</div>` +
    `<div class="atlas-worldmap__detail" data-worldmap-detail="${h(picked)}">` +
      `<div class="atlas-row-head"><strong>${h(info.name)} <small class="dossier-mono">${h(info.direction)}</small></strong>` +
      `<span class="ds-badge ds-badge--status atlas-status-badge dossier-mono" data-tone="${isHereContinent ? 'success' : 'info'}">${isHereContinent ? '현재 대륙' : h(info.climate)}</span></div>` +
      `<p class="atlas-worldmap__climate">${h(info.climate)}${picked === 'tower' ? ' · 다섯 관문에서 여섯 먼 대륙으로 출항할 수 있다.' : ` · 관문 ${h(placeById[info.gateway]?.name || info.gateway)}`}</p>` +
      `<div class="atlas-worldmap__places" aria-label="${h(info.name)} 지역 목록">${placeChips}</div>` +
      (ruins.length ? `<section class="atlas-worldmap__ruins" aria-label="${h(info.name)} 유적·던전"><h3 class="atlas-result-count dossier-mono">유적·던전 (${ruins.length})</h3><ul>${ruinItems}</ul></section>` : '') +
      `<div class="atlas-worldmap__routes"><p class="atlas-result-count dossier-mono">연결 원양 항로 (${routes.length})</p><ul>${routeItems}</ul></div>` +
    `</div>` +
  `</figure>`;
}

function resultList(state,settings) {
  const all = searchDiscovery(atlasOf(state),settings);
  const last = Math.max(0,Math.ceil(all.length/pageSize)-1);
  settings.page = Math.min(last,Math.max(0,settings.page));
  const rows = all.slice(settings.page*pageSize,(settings.page+1)*pageSize);
  const pages = last ? `<nav class="atlas-pager" aria-label="도감 결과 페이지"><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary" data-atlas-page="-1" ${!settings.page ? 'disabled' : ''}>이전</button>
    <span class="dossier-mono">${settings.page+1} / ${last+1}</span><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary" data-atlas-page="1" ${settings.page===last ? 'disabled' : ''}>다음</button></nav>` : '';
  return `<p class="atlas-result-count dossier-mono" role="status">${all.length}건 기록됨</p><ul class="atlas-list">${rows.map(r=>{const stTone=/완성|현재 위치|거처/.test(r.status)?'success':/미답/.test(r.status)?'neutral':'info';return `<li><div class="atlas-row-head"><strong>${h(r.title)}</strong>${r.title.includes(r.status) ? '' : `<span class="ds-badge ds-badge--status atlas-status-badge dossier-mono" data-tone="${stTone}">${h(r.status)}</span>`}</div>${r.text ? '<p>'+h(r.text)+'</p>' : ''}</li>`;}).join('')}</ul>
    ${rows.length ? '' : '<p class="vx-empty">일치하는 발견 기록이 없습니다.</p>'}${pages}`;
}

function contents(state,v) {
  return `<div class="ds-chip-group atlas-tabs" role="group" aria-label="도감 분류">${Object.entries(sections).map(([id,label])=>
    `<button type="button" class="ds-chip ds-chip--sm atlas-filter-btn" data-atlas-tab="${id}" aria-pressed="${id===v.tab}">${label}</button>`).join('')}</div>
    <label class="atlas-search-field"><span class="sr-only">도감 검색</span><input type="search" class="ds-input ds-input--sm" maxlength="80" data-atlas-query value="${h(v.query)}" placeholder="구역·층수·몬스터·전리품·마을·대륙 검색"></label>
    <div data-atlas-results>${resultList(state,v)}</div>`;
}

export function atlasPanel(state) {
  if (!state) return '';
  const v = current(state);
  return `<details class="discovery-atlas" data-atlas-panel ${v.open ? 'open' : ''}><summary>발견 도감</summary>
    <div data-atlas-body>${v.open ? contents(state,v) : ''}</div></details>`;
}

export function towerElevationView(state) {
  const clearedSet = new Set(state?.tower?.clearedFloors || []);
  const exploredSet = new Set(state?.tower?.exploredFloors || []);
  const visited = new Set(state?.visited || []);
  const herePlace = placeById[state?.place];
  const currentFloor = Number.isInteger(herePlace?.towerFloor) ? herePlace.towerFloor : null;
  const highestFloor = Math.max(
    0,
    Number(state?.tower?.highestFloor) || 0,
    currentFloor ?? 0,
    ...clearedSet,
    ...exploredSet,
  );
  const party = state ? travellingParty(state) : [];
  const zonesAsc = TOWER_ZONES.filter(z => z.ordinal >= 1).sort((a, b) => b.ordinal - a.ordinal);
  const clearedBossZones = zonesAsc.filter(z => clearedSet.has(z.endFloor)).length;
  const pct = Math.min(100, Math.round((highestFloor / 200) * 100));

  const tierRows = zonesAsc.map(zone => {
    const {startFloor, endFloor, ordinal} = zone;
    let zoneVisited = highestFloor >= startFloor;
    for (let f = startFloor; f <= endFloor && !zoneVisited; f++) {
      if (visited.has('tower' + f) || clearedSet.has(f) || exploredSet.has(f)) zoneVisited = true;
    }
    const unchartedUpper = ordinal >= 11 && !zoneVisited && highestFloor < 100;
    const isHereZone = currentFloor !== null && currentFloor >= startFloor && currentFloor <= endFloor;
    const bossCleared = clearedSet.has(endFloor);
    let clearedInZone = 0;
    const pips = [];
    for (let f = startFloor; f <= endFloor; f++) {
      const done = clearedSet.has(f);
      if (done) clearedInZone += 1;
      const seen = done || exploredSet.has(f) || visited.has('tower' + f);
      const here = currentFloor === f;
      const boss = f === endFloor;
      pips.push(`<i class="atlas-elev__pip${done ? ' is-cleared' : seen ? ' is-seen' : ''}${here ? ' is-here' : ''}${boss ? ' is-boss' : ''}" title="${unchartedUpper ? `${f}층 (미답 상층)` : `${f}층 · ${zone.name}${boss ? ' (구역 보스)' : ''}${done ? ' · 공략 완료' : here ? ' · 현재 위치' : ''}`}"></i>`);
    }
    const stratumDivider = endFloor === 200
      ? '<div class="atlas-elev__stratum is-crown"><span>✦ 200층 · 첫비의 첨탑 정점</span></div>'
      : endFloor === 100
        ? '<div class="atlas-elev__stratum is-gate"><span>══ 100층 · 인류 기록 경계 성문 ══</span></div>'
        : '';
    const stateCls = isHereZone ? 'is-here' : bossCleared ? 'is-conquered' : zoneVisited ? 'is-reached' : 'is-unreached';
    const title = unchartedUpper ? '미답 상층 구역' : zone.name;
    const attr = unchartedUpper ? '성문 너머' : (zone.attribute || '');
    const statusBadge = isHereZone
      ? `<span class="ds-badge ds-badge--status atlas-elev__badge" data-tone="warning">${dsIcon('location-filled', {size: 'xs'})}지금 ${currentFloor}층${party.length > 1 ? ` · ${party.length}인` : ''}</span>`
      : bossCleared
        ? `<span class="ds-badge ds-badge--status atlas-elev__badge" data-tone="success">${dsIcon('crown', {size: 'xs'})}정복</span>`
        : zoneVisited
          ? `<span class="ds-badge ds-badge--status atlas-elev__badge" data-tone="info">${clearedInZone}/10층</span>`
          : `<span class="ds-badge ds-badge--status atlas-elev__badge" data-tone="neutral">미도달</span>`;

    return `${stratumDivider}<div class="atlas-elev__tier ${stateCls}${unchartedUpper ? ' is-shrouded' : ''}" data-zone="${h(zone.id)}">
      <span class="atlas-elev__range dossier-mono">${startFloor}–${endFloor}F</span>
      <div class="atlas-elev__core">
        <div class="atlas-elev__top">
          <strong class="atlas-elev__name">${h(title)}</strong>
          ${attr ? `<small class="atlas-elev__attr">${h(attr)}</small>` : ''}
          ${statusBadge}
        </div>
        <div class="atlas-elev__pips" aria-hidden="true">${pips.join('')}</div>
      </div>
    </div>`;
  }).join('');

  const baseHere = currentFloor === 0;
  const baseRow = `<div class="atlas-elev__stratum is-base"><span>── 기단 · 0층 문턱도시 ──</span></div>
    <div class="atlas-elev__tier is-threshold${baseHere ? ' is-here' : ' is-reached'}" data-zone="Z00">
      <span class="atlas-elev__range dossier-mono">0F</span>
      <div class="atlas-elev__core">
        <div class="atlas-elev__top">
          <strong class="atlas-elev__name">문턱도시</strong>
          <small class="atlas-elev__attr">원정 출발 기단 · 마른 우물 광장</small>
          <span class="ds-badge ds-badge--status atlas-elev__badge" data-tone="${baseHere ? 'warning' : 'neutral'}">${baseHere ? '현재 체류' : '출발 거점'}</span>
        </div>
      </div>
    </div>`;

  return `<figure class="atlas-doc-figure atlas-elevation" aria-label="탑 200층 수직 단면도">
    <figcaption class="atlas-elev__head">
      <div>
        <span class="atlas-elev__kicker dossier-mono">TOWER ELEVATION · 수직 측량 단면도</span>
        <strong>최고 도달 <b>${highestFloor}</b>층 <small>/ 200층 (${pct}%)</small></strong>
      </div>
      <div class="atlas-elev__stats">
        <span class="ds-badge ds-badge--status dossier-mono" data-tone="success">구역 정복 ${clearedBossZones} / 20</span>
        <span class="ds-badge ds-badge--status dossier-mono" data-tone="${currentFloor !== null ? 'warning' : 'neutral'}">${currentFloor !== null ? `현재 탑 ${currentFloor}층` : `탑 바깥 (${placeById[state?.place]?.name || '마을'})`}</span>
      </div>
    </figcaption>
    <div class="atlas-elev__bar" aria-hidden="true"><i style="width:${pct}%"></i></div>
    <div class="atlas-elev__monolith">
      <div class="atlas-elev__spine" aria-hidden="true"></div>
      <div class="atlas-elev__shaft">${tierRows}${baseRow}</div>
    </div>
  </figure>`;
}

export function ruinsSketchbookView(state, {continent = 'all', selectedId = null} = {}) {
  const endLines = new Map();
  for (const row of state?.log || []) {
    if (row?.role === 'system' && row.odEnd?.d && !endLines.has(row.odEnd.d)) endLines.set(row.odEnd.d, row.odEnd);
  }
  const entries = OUTER_DUNGEONS.map(dungeon => {
    const cid = continentOf(dungeon.town);
    const cont = CONTINENTS[cid] || {name: '탑 본대륙'};
    const cleared = endLines.has(dungeon.id) || endReached(state, dungeon.id);
    const endReceipt = endLines.get(dungeon.id);
    const dayLabel = Number.isInteger(endReceipt?.day) ? `${endReceipt.day + 1}일차 답사` : '답사 완료';
    const decision = cleared ? outerDungeonDecision(state, dungeon) : null;
    const chronicle = cleared ? [dungeon.end?.chronicle, decision?.chronicle].filter(Boolean).join(' ') : '';
    const keepsakeName = dungeon.end?.keepsake?.name || '';
    const hasKeepsake = Boolean(keepsakeName && outerDungeonKeepsakeGiven(state, dungeon.id));
    const townName = placeById[dungeon.town]?.name || dungeon.town;
    return {dungeon, cid, contName: cont.name, townName, cleared, dayLabel, chronicle, keepsakeName, hasKeepsake};
  });

  const totalCleared = entries.filter(e => e.cleared).length;
  const pct = Math.round((totalCleared / Math.max(1, entries.length)) * 100);
  const activeCont = continent === 'all' || CONTINENTS[continent] ? continent : 'all';
  const filtered = activeCont === 'all' ? entries : entries.filter(e => e.cid === activeCont);
  const picked = filtered.find(e => e.dungeon.id === selectedId)
    || filtered.find(e => e.cleared)
    || filtered[0]
    || null;

  const filterBtns = [
    ['all', `전체 (${entries.length})`],
    ...CONTINENT_IDS.filter(cid => (ruinsByContinent.get(cid)?.length || 0) > 0)
      .map(cid => [cid, `${CONTINENTS[cid].name} (${ruinsByContinent.get(cid).length})`]),
  ].map(([cid, label]) =>
    `<button type="button" class="ds-chip ds-chip--sm atlas-ruins-filter" data-ruin-continent="${h(cid)}" aria-pressed="${cid === activeCont}">${h(label)}</button>`
  ).join('');

  const cards = filtered.map(item => {
    const {dungeon, contName, townName, cleared, dayLabel, keepsakeName, hasKeepsake} = item;
    const isSel = picked?.dungeon.id === dungeon.id;
    if (cleared) {
      return `<button type="button" class="atlas-ruin-card is-cleared${isSel ? ' is-selected' : ''}" data-ruin-select="${h(dungeon.id)}" data-surface="parchment" aria-pressed="${isSel}">`
        + `<div class="atlas-ruin-card-top"><span class="atlas-ruin-code dossier-mono">${h(dungeon.code)} · ${h(contName)}</span><span class="atlas-ruin-stamp dossier-mono">답사 완료</span></div>`
        + `<div class="atlas-ruin-plate"><i class="atlas-ruin-corner is-tl" aria-hidden="true"></i><i class="atlas-ruin-corner is-tr" aria-hidden="true"></i><i class="atlas-ruin-corner is-bl" aria-hidden="true"></i><i class="atlas-ruin-corner is-br" aria-hidden="true"></i><div class="atlas-ruin-img-box"><img src="${h(dungeon.end.image)}" alt="${h(dungeon.end.imageAlt || dungeon.fullName)}" loading="lazy"></div></div>`
        + `<div class="atlas-ruin-title-block"><strong>${h(dungeon.fullName)}</strong><span>${h(townName)} · 입구 ${h(dungeon.gateName)}</span></div>`
        + `<div class="atlas-ruin-foot"><span>${h(hasKeepsake ? `기념품 · ${keepsakeName}` : dungeon.rule?.name ? `규칙 · ${dungeon.rule.name}` : '끝방 기록됨')}</span><em class="dossier-mono">${h(dayLabel)}</em></div>`
        + `</button>`;
    }
    return `<button type="button" class="atlas-ruin-card is-unexplored${isSel ? ' is-selected' : ''}" data-ruin-select="${h(dungeon.id)}" aria-pressed="${isSel}">`
      + `<div class="atlas-ruin-card-top"><span class="atlas-ruin-code dossier-mono">${h(dungeon.code)} · ${h(contName)}</span><span class="atlas-ruin-stamp is-pending dossier-mono">미답사</span></div>`
      + `<div class="atlas-ruin-hatch" aria-hidden="true"><strong>❖ 미답 유적 ❖</strong><span>끝방 도달 시 풍경 화첩 기록</span></div>`
      + `<div class="atlas-ruin-title-block"><strong>${h(dungeon.fullName)}</strong><span>${h(townName)} · 입구 ${h(dungeon.gateName)}</span></div>`
      + `<div class="atlas-ruin-foot"><span>입구 단서 확인</span><em class="dossier-mono">기록 대기</em></div>`
      + `</button>`;
  }).join('');

  let detailHTML = '';
  if (picked) {
    const {dungeon, contName, townName, cleared, dayLabel, chronicle, keepsakeName, hasKeepsake} = picked;
    if (cleared) {
      detailHTML = `<article class="atlas-ruin-detail is-cleared" data-surface="parchment" aria-label="${h(dungeon.fullName)} 답사 기록">`
        + `<div class="atlas-ruin-detail-art"><img src="${h(dungeon.end.image)}" alt="${h(dungeon.end.imageAlt || dungeon.fullName)}"></div>`
        + `<div class="atlas-ruin-detail-copy">`
        + `<div class="atlas-ruin-detail-top"><div><span class="atlas-ruin-detail-kicker dossier-mono">${h(dungeon.code)} · ${h(contName)} · ${h(dayLabel)}</span><h3>${h(dungeon.fullName)}</h3></div><span class="atlas-ruin-seal dossier-mono">✦ 끝방 답사 필 ✦</span></div>`
        + `<p class="atlas-ruin-chronicle">“${h(chronicle || dungeon.end.scene || '')}”</p>`
        + `<div class="atlas-ruin-detail-meta"><span>${h(townName)} · 입구 ${h(dungeon.gateName)}</span>${keepsakeName ? `<span class="atlas-ruin-keepsake">${h(hasKeepsake ? `보유 기념품 · ${keepsakeName}` : `기념품 · ${keepsakeName}`)}</span>` : ''}</div>`
        + `</div></article>`;
    } else {
      detailHTML = `<article class="atlas-ruin-detail is-unexplored" aria-label="${h(dungeon.fullName)} 미답사 안내">`
        + `<div class="atlas-ruin-detail-copy">`
        + `<span class="atlas-ruin-detail-kicker dossier-mono">${h(dungeon.code)} · ${h(contName)} · 미답사 유적</span>`
        + `<h3>${h(dungeon.fullName)}</h3>`
        + `<p class="atlas-ruin-chronicle">${h(townName)}의 「${h(dungeon.gateName)}」에서 진입하는 바깥 유적입니다. 심층 끝방에 도달하면 전용 풍경 일러스트와 답사 연대기가 화첩에 영구 기록됩니다.</p>`
        + `</div></article>`;
    }
  }

  return `<figure class="atlas-doc-figure atlas-ruins-book">`
    + `<figcaption class="atlas-ruins-top">`
    + `<div><span class="atlas-ruins-kicker dossier-mono">RUINS FIELD SKETCHBOOK · 바깥 유적 18곳</span><strong>유적 답사 화첩</strong></div>`
    + `<div class="atlas-ruins-summary"><span class="ds-badge ds-badge--status dossier-mono" data-tone="${totalCleared === entries.length ? 'success' : 'info'}">화첩 수집 ${totalCleared} / ${entries.length}</span></div>`
    + `</figcaption>`
    + `<div class="atlas-elev__bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`
    + `<div class="ds-chip-group atlas-ruins-filters" role="group" aria-label="대륙별 유적 분류">${filterBtns}</div>`
    + `${detailHTML}`
    + `<div class="atlas-ruins-grid">${cards}</div>`
    + `</figure>`;
}

export function atlasWindowView(state) {
  if (!state) return '';
  const v = current(state);
  const docs = [
    ['atlas', '발견 도감'],
    ['worldmap', '세계지도'],
    ['elevation', '탑 단면도'],
    ['ruins', '유적 화첩'],
  ];
  const validTab = docs.some(([id]) => id === v.docTab) ? v.docTab : 'atlas';
  v.docTab = validTab;
  const tabBar = `<div class="ds-tabs ds-tabs--panel atlas-doc-tabs" role="tablist" aria-label="자료 분류" data-layout="fixed">${docs.map(([id, label]) =>
    `<button type="button" role="tab" id="atlas-doc-tab-${id}" aria-controls="atlas-doc-panel" class="ds-tab atlas-doc-tab" data-atlas-doc-tab="${id}" aria-selected="${id === validTab}" tabindex="${id === validTab ? 0 : -1}"><span class="ds-tab__label">${h(label)}</span></button>`
  ).join('')}</div>`;
  const body = validTab === 'worldmap'
    ? worldMapView(state, v.worldContinent)
    : validTab === 'elevation'
      ? towerElevationView(state)
      : validTab === 'ruins'
        ? ruinsSketchbookView(state, {continent: v.ruinContinent, selectedId: v.ruinPick})
        : contents(state, v);
  const fan = validTab === 'atlas' ? posterFan(state) : '';
  return `<section class="discovery-atlas discovery-atlas-window${fan ? ' has-posters' : ''}" data-atlas-panel="window">${tabBar}<div class="atlas-window-body" role="tabpanel" id="atlas-doc-panel" aria-labelledby="atlas-doc-tab-${validTab}" data-atlas-body>${body}</div>${fan}</section>`;
}

export function bindAtlas(stateNow) {
  document.addEventListener('toggle',event=>{
    const panel=event.target, state=stateNow();
    if (!state || !panel.matches?.('details[data-atlas-panel]')) return;
    const v=current(state);
    v.open=panel.open;
    if (panel.open) panel.querySelector('[data-atlas-body]').innerHTML=contents(state,v);
  },true);
  document.addEventListener('input',event=>{
    if (!event.target.matches('[data-atlas-query]')) return;
    const state=stateNow();
    if (!state) return;
    const v=current(state);
    v.page=0; v.query=event.target.value;
    event.target.closest('[data-atlas-panel]').querySelector('[data-atlas-results]').innerHTML=resultList(state,v);
  });
  document.addEventListener('click',event=>{
    const openDoc=event.target.closest?.('[data-atlas-open-doc]');
    if (openDoc) {
      const state=stateNow();
      if (state) setAtlasDocTab(state, openDoc.dataset.atlasOpenDoc);
    }
  },true);
  document.addEventListener('click',event=>{
    const openRuin=event.target.closest('[data-atlas-open-ruin]');
    if (openRuin) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=openRuin.closest('[data-atlas-panel]');
      v.docTab='ruins';
      v.ruinContinent='all';
      v.ruinPick=openRuin.dataset.atlasOpenRuin;
      if (panel?.parentElement) {
        const host=panel.parentElement;
        host.innerHTML=atlasWindowView(state);
        host.querySelector(`[data-ruin-select="${CSS.escape(v.ruinPick)}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    const ruinFilter=event.target.closest('[data-ruin-continent]');
    if (ruinFilter) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=ruinFilter.closest('[data-atlas-panel]');
      v.ruinContinent=ruinFilter.dataset.ruinContinent;
      v.ruinPick=null;
      if (panel?.parentElement) {
        const host=panel.parentElement;
        host.innerHTML=atlasWindowView(state);
        host.querySelector(`[data-ruin-continent="${CSS.escape(v.ruinContinent)}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    const ruinCard=event.target.closest('[data-ruin-select]');
    if (ruinCard) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=ruinCard.closest('[data-atlas-panel]');
      v.ruinPick=ruinCard.dataset.ruinSelect;
      if (panel?.parentElement) {
        const host=panel.parentElement;
        host.innerHTML=atlasWindowView(state);
        host.querySelector(`[data-ruin-select="${CSS.escape(v.ruinPick)}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    const worldPin=event.target.closest('[data-worldmap-continent]');
    if (worldPin) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=worldPin.closest('[data-atlas-panel]');
      v.worldContinent=worldPin.dataset.worldmapContinent;
      if (panel) {
        const host=panel.parentElement;
        if (host) {
          host.innerHTML=atlasWindowView(state);
          host.querySelector(`[data-worldmap-continent="${CSS.escape(v.worldContinent)}"]`)?.focus({preventScroll:true});
        }
      }
      return;
    }
    const docTab=event.target.closest('[data-atlas-doc-tab]');
    if (docTab && !docTab.disabled) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=docTab.closest('[data-atlas-panel]');
      v.docTab=docTab.dataset.atlasDocTab;
      if (v.docTab === 'worldmap' && !v.worldContinent) v.worldContinent = continentOf(state.place);
      if (panel) {
        const host=panel.parentElement;
        if (host) {
          host.innerHTML=atlasWindowView(state);
          host.querySelector(`[data-atlas-doc-tab="${CSS.escape(v.docTab)}"]`)?.focus({preventScroll:true});
        }
      }
      return;
    }
    const button=event.target.closest('[data-atlas-tab],[data-atlas-page]');
    if (!button) return;
    const state=stateNow();
    if (!state) return;
    const v=current(state), panel=button.closest('[data-atlas-panel]');
    if (button.dataset.atlasTab) {
      v.tab=button.dataset.atlasTab; v.page=0;
      for (const tab of panel.querySelectorAll('[data-atlas-tab]')) tab.setAttribute('aria-pressed',String(tab.dataset.atlasTab===v.tab));
    } else v.page+=Number(button.dataset.atlasPage);
    panel.querySelector('[data-atlas-results]').innerHTML=resultList(state,v);
    if (button.dataset.atlasPage) {
      (panel.querySelector(`[data-atlas-page="${button.dataset.atlasPage}"]:enabled`) || panel.querySelector('[data-atlas-page]:enabled'))?.focus();
    }
  });
}
