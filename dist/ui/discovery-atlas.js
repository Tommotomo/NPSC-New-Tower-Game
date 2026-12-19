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
    view = {open:false,docTab:'atlas',tab:'zones',query:'',page:0,worldContinent:continentOf(state.place)};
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
  const ruinItems = ruins.map(dungeon => `<li data-worldmap-ruin="${h(dungeon.id)}" data-town="${h(dungeon.town)}" data-gate="${h(dungeon.gate)}">` +
    `<strong>${h(dungeon.name)}</strong><span>${h(placeById[dungeon.town].name)} · 입구 ${h(dungeon.gateName)}</span></li>`).join('');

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

export function atlasWindowView(state) {
  if (!state) return '';
  const v = current(state);
  const docs = [
    ['atlas', '발견 도감'],
    ['worldmap', '세계지도'],
  ];
  const validTab = docs.some(([id]) => id === v.docTab) ? v.docTab : 'atlas';
  v.docTab = validTab;
  const tabBar = `<div class="ds-tabs ds-tabs--panel atlas-doc-tabs" role="tablist" aria-label="자료 분류" data-layout="fixed">${docs.map(([id, label]) =>
    `<button type="button" role="tab" id="atlas-doc-tab-${id}" aria-controls="atlas-doc-panel" class="ds-tab atlas-doc-tab" data-atlas-doc-tab="${id}" aria-selected="${id === validTab}" tabindex="${id === validTab ? 0 : -1}"><span class="ds-tab__label">${h(label)}</span></button>`
  ).join('')}</div>`;
  const body = validTab === 'worldmap' ? worldMapView(state, v.worldContinent) : contents(state, v);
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
