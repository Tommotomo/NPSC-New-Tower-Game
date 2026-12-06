import {discoveryAtlas, searchDiscovery} from '../game/discovery-atlas.js';
import {escapeHTML as h} from './shared.js';
import {PLACES} from '../game/data.js';
import {chartedPlace} from './map.js';
import {atlasMementos,STANDING_TOWNS,townAtlas,townStanding} from '../game/town-standing.js';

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
        text:[standing.label+(standing.count ? ' · 한 일 '+standing.count : ''), mementos.has(zone.id) ? '구역 기념물 · '+zone.name+' 표지' : '', ...seen.slice(0, 6)].filter(Boolean).join('\n')});
    }
  }
  return rows;
}
const atlasOf = state => ({...discoveryAtlas(state), towns:townRows(state)});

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

const sections = {zones:'구역',floors:'층',monsters:'몬스터',loot:'전리품',towns:'마을'};
const pageSize = 12;
let owner = '', view;

function current(state) {
  if (state.id !== owner || !view) {
    owner = state.id;
    view = {open:false,docTab:'atlas',tab:'zones',query:'',page:0};
  }
  return view;
}

function resultList(state,settings) {
  const all = searchDiscovery(atlasOf(state),settings);
  const last = Math.max(0,Math.ceil(all.length/pageSize)-1);
  settings.page = Math.min(last,Math.max(0,settings.page));
  const rows = all.slice(settings.page*pageSize,(settings.page+1)*pageSize);
  const pages = last ? `<nav class="atlas-pager" aria-label="도감 결과 페이지"><button type="button" class="tower-btn secondary" data-atlas-page="-1" ${!settings.page ? 'disabled' : ''}>이전</button>
    <span class="dossier-mono">${settings.page+1} / ${last+1}</span><button type="button" class="tower-btn secondary" data-atlas-page="1" ${settings.page===last ? 'disabled' : ''}>다음</button></nav>` : '';
  return `<p class="atlas-result-count dossier-mono" role="status">${all.length}건 기록됨</p><ul class="atlas-list">${rows.map(r=>`<li><div class="atlas-row-head"><strong>${h(r.title)}</strong>${r.title.includes(r.status) ? '' : '<span class="atlas-status-badge dossier-mono">'+h(r.status)+'</span>'}</div>${r.text ? '<p>'+h(r.text)+'</p>' : ''}</li>`).join('')}</ul>
    ${rows.length ? '' : '<p class="vx-empty">일치하는 발견 기록이 없습니다.</p>'}${pages}`;
}

function contents(state,v) {
  return `<div class="atlas-tabs" role="group" aria-label="도감 분류">${Object.entries(sections).map(([id,label])=>
    `<button type="button" class="atlas-filter-btn" data-atlas-tab="${id}" aria-pressed="${id===v.tab}">${label}</button>`).join('')}</div>
    <label class="atlas-search-field"><span class="sr-only">도감 검색</span><input type="search" maxlength="80" data-atlas-query value="${h(v.query)}" placeholder="구역·층수·몬스터·전리품·마을 검색"></label>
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
  const hasBlueprint = Boolean(state.practice?.prepared);
  const hasSketch = Boolean(state.log?.some(line => line.place === 'hall' && line.sceneAction === 'inspect'));
  const docs = [
    ['atlas', '발견 도감', true],
    ['blueprint', '연습층 도면', hasBlueprint],
    ['sketch', '중앙 홀 스케치', hasSketch],
  ];
  const validTab = docs.some(([id, , unlocked]) => id === v.docTab && unlocked) ? v.docTab : 'atlas';
  v.docTab = validTab;
  const tabBar = `<div class="atlas-doc-tabs" role="tablist" aria-label="자료 분류">${docs.map(([id, label, unlocked]) =>
    `<button type="button" role="tab" class="atlas-doc-tab" data-atlas-doc-tab="${id}" aria-selected="${id === validTab}"${unlocked ? '' : ' disabled title="현장에서 조사하면 해금됩니다."'}><span>${h(label)}</span>${unlocked ? '' : '<small class="dossier-mono">잠김</small>'}</button>`
  ).join('')}</div>`;
  let body = '';
  if (validTab === 'blueprint' && hasBlueprint) {
    body = `<figure class="atlas-doc-figure"><figcaption class="dossier-mono">준비실에서 펼친 연습층 도면</figcaption><img loading="lazy" src="./assets/map-floor.svg" alt="준비실과 중앙 홀, 통로 입구를 잇는 연습층 평면도"></figure>`;
  } else if (validTab === 'sketch' && hasSketch) {
    body = `<figure class="atlas-doc-figure"><figcaption class="dossier-mono">중앙 홀 조사 스케치</figcaption><img loading="lazy" src="./assets/hall.svg" alt="중앙 홀을 가로지르는 빛과 석조 회랑의 투시도"></figure>`;
  } else {
    body = contents(state, v);
  }
  const fan = validTab === 'atlas' ? posterFan(state) : '';
  return `<section class="discovery-atlas discovery-atlas-window${fan ? ' has-posters' : ''}" data-atlas-panel="window">${tabBar}<div class="atlas-window-body" data-atlas-body>${body}</div>${fan}</section>`;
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
    const docTab=event.target.closest('[data-atlas-doc-tab]');
    if (docTab && !docTab.disabled) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=docTab.closest('[data-atlas-panel]');
      v.docTab=docTab.dataset.atlasDocTab;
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
