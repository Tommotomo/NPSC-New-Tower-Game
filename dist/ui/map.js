import { actionButton, dsIcon, escapeHTML as escape, icon, renderButton, renderTabs } from './shared.js';
import {mapSideRooms} from '../game/special-rooms.js';
import {mapNpcRooms} from '../game/tower-npc.js';
import {mapDistricts} from '../game/districts.js';
import {PLACES, placeById} from '../game/data.js';
import {canEnterFloor, floorByNumber, isFloorRecorded} from '../game/tower-db.js';
import {travelExits,visitedTravelRoute} from '../game/travel-exits.js';
import {hiddenPlace,visibleExits} from '../game/place-access.js';
import {worldEventPlaces} from '../game/world-events.js';
import {randomMailMapMarks} from '../game/random-mail.js';
import {homeCityId} from '../game/home-city.js';
import {CONTINENTS, continentOf} from '../game/continents-data.js';
import {VOYAGE_ROUTES} from '../game/voyage-routes.js';
import {OUTER_DUNGEONS,outerDungeonByGate} from '../game/outer-dungeon-data.js';

const dungeonByTown = new Map(OUTER_DUNGEONS.map(dungeon => [dungeon.town, dungeon]));
const ruinIcon = () => dsIcon('stairs-down', {size:'xs', className:'map-ruin-icon'});
const signposts = new Set(['hall','bellgate','tower0','forestEntrance']);
const rpFocusPlaces = new Set(['bellgate','redforge','sailport','floodgarden','orchardfold','tower0','forestEntrance']);

export function mapPlaces(state, current = state?.place || 'bellgate') {
  const known = new Set([current,...visibleExits(state,current),...(state?.discovered || []),...(state?.visited || [])]);
  for (const id of [...known]) if (id !== current && hiddenPlace(state,id) && !state?.visited?.includes(id)) known.delete(id);
  const fastSet = state?.ui?.rpFocus === true ? rpFocusPlaces : null;
  // 지도에 그리는 길은 지금 보이는 길이다. 옮겨 다니는 바람말은 붙어 있는 쪽 길만 그린다.
  const live = place => state ? {...place,exits:visibleExits(state,place.id)} : place;
  return PLACES.filter(place=>known.has(place.id) || signposts.has(place.id) || fastSet?.has(place.id)).map(place=>
    known.has(place.id) || fastSet?.has(place.id) ? live(chartedPlace(state,place)) : {...live(place),signposted:true});
}

export function chartedPlace(state, place) {
  if (!(place?.towerFloor > 100) || !isFloorRecorded(state,place.towerFloor)) return place;
  const floor = floorByNumber(place.towerFloor);
  return {...place,name:floor.floor+'층 '+floor.dungeonName,region:'탑 원정로 · '+floor.zoneName,description:floor.environment};
}

export function restoredRouteNote(state, place) {
  if (!(place?.towerFloor > 100)) return '';
  const receipt = state?.log.find(line => line.role === 'system' && line.place === place.id && line.npcService?.npcId === 'NPC09'
    && ['route-home','route-forage'].includes(line.npcService.kind));
  if (!receipt) return '';
  return receipt.npcService.kind === 'route-home' ? '도레가 복원한 귀환 지름길 · 문턱도시행' : '도레가 복원한 선택 채집터';
}

// Coordinate systems for architectural blueprint rendering (770x440 virtual grid).
const artSize = { width: 770, height: 440 };
const trainingPoints = {
  prep: [148, 252],
  hall: [385, 252],
  gate: [622, 252],
};
// 먼 6대륙의 지역 상대 좌표(각 대륙 구획 352×190 기준).
const OVERSEAS_ORDER = Object.freeze(['svalen', 'valtera', 'ardena', 'mirzar', 'sarawa', 'nevra']);
const OVERSEAS_BOX = Object.freeze({ width: 352, height: 190, gapY: 24, leftX: 24, rightX: 394, centerX: 209 });
const OVERSEAS_LOCAL_OFFSETS = Object.freeze({
  svalen: Object.freeze({ bokholm: [62, 134], havvik: [138, 86], lysdal: [226, 136], turna: [296, 86] }),
  valtera: Object.freeze({ blancfort: [66, 86], montpetra: [176, 66], corval: [176, 126], oliveira: [76, 162], grimont: [286, 126] }),
  ardena: Object.freeze({ vetria: [68, 114], roccava: [176, 114], vallenera: [282, 76], solfara: [282, 152] }),
  mirzar: Object.freeze({ tarkan: [68, 114], nazir: [176, 72], kasbar: [176, 156], durman: [286, 114] }),
  sarawa: Object.freeze({ 'bandar-kaya': [68, 114], tamarang: [176, 72], rumanga: [176, 156], 'prasat-mula': [286, 114] }),
  nevra: Object.freeze({ kaliska: [68, 114], belgora: [176, 114], yarna: [282, 76], sorvin: [282, 152] }),
});

function buildOverseasPoints(continents, startY) {
  const points = {};
  const boxes = [];
  for (let i = 0; i < continents.length; i++) {
    const cid = continents[i];
    const row = Math.floor(i / 2);
    const solo = i === continents.length - 1 && continents.length % 2 === 1;
    const x0 = solo ? OVERSEAS_BOX.centerX : (i % 2 === 0 ? OVERSEAS_BOX.leftX : OVERSEAS_BOX.rightX);
    const y0 = startY + row * (OVERSEAS_BOX.height + OVERSEAS_BOX.gapY);
    const info = CONTINENTS[cid];
    boxes.push({ id: cid, name: info.name, direction: info.direction, x: x0, y: y0, width: OVERSEAS_BOX.width, height: OVERSEAS_BOX.height });
    for (const [placeId, [dx, dy]] of Object.entries(OVERSEAS_LOCAL_OFFSETS[cid] || {})) {
      points[placeId] = [x0 + dx, y0 + dy];
    }
  }
  return { points, boxes };
}

export const overseasPoints = Object.freeze(buildOverseasPoints(OVERSEAS_ORDER, 920).points);

// 탑 바깥 들녘과 먼 땅의 마을. 연습층 아래·오른쪽 빈 띠에 놓아 탑 안 경로와 선이 겹치지 않게 한다.
export const outerPoints = Object.freeze({
  orchardfold: [700, 300], fourways: [700, 470], sumbi: [520, 470], charwood: [600, 590],
  scalemere: [440, 600], sunveil: [750, 640], cloudanchor: [750, 160],
  glimmercove: [610, 700],
  snowcrest: [500, 740],
  glowmarsh: [380, 700],
  windmane: [620, 385],
  feverbloom: [450, 830],
  promisehold: [505, 292],
  ...overseasPoints,
});

function packOverseasLayout(places, basePoints) {
  const active = OVERSEAS_ORDER.filter(cid => places.some(p => continentOf(p.id) === cid));
  if (!active.length) return { points: basePoints, boxes: [] };
  const maxBaseY = Math.max(
    366,
    ...places
      .filter(p => continentOf(p.id) === 'tower' && basePoints[p.id])
      .map(p => basePoints[p.id][1]),
  );
  const startY = Math.max(468, maxBaseY + 92);
  const packed = buildOverseasPoints(active, startY);
  return { points: { ...basePoints, ...packed.points }, boxes: packed.boxes };
}
const towerPoints = {
  prep: [148, 344],
  hall: [385, 344],
  gate: [622, 344],
  bellgate: [385, 198],
  redforge: [622, 198],
  sailport: [622, 76],
  floodgarden: [196, 76],
  ...outerPoints,
};
const expeditionPoints = {
  tower1: [190, -14], forestEntrance: [190, 105], tower0: [145, 222], bellgate: [388, 222],
  redforge: [622, 222], sailport: [622, 86], floodgarden: [388, 86],
  prep: [145, 366], hall: [388, 366], gate: [622, 366],
  ...outerPoints,
};
export const mapZoomLevels = Object.freeze([0.2, 0.4, 0.5, 0.6, 0.8, 1, 1.5, 2]);

// The expedition route continues above the city map. Add one row for each
// discovered pair of floors, with the path turning back at each row end.
function expeditionLayout(places) {
  const points = {...expeditionPoints};
  let top = places.some(place=>place.id === 'tower1') ? -84 : 0;
  for (const {id,towerFloor} of places) {
    if (!(towerFloor >= 2)) continue;
    const row = Math.floor((towerFloor - 2) / 2);
    const y = -132 - 96 * row;
    points[id] = [(towerFloor + row) % 2 === 0 ? 190 : 580, y];
    top = Math.min(top, y - 78);
  }
  return {points, top};
}

export function knownRoute(places, from, to) {
  const byId = new Map(places.map(place => [place.id,place]));
  if (!byId.has(from) || !byId.has(to)) return [];
  const paths = [[from]];
  const seen = new Set([from]);
  for (const path of paths) {
    const here = path.at(-1);
    if (here === to) return path;
    for (const next of byId.get(here).exits) {
      if (seen.has(next) || !byId.has(next)) continue;
      seen.add(next);
      paths.push(path.concat(next));
    }
  }
  return [];
}

export function mapTravelPlan(state,places,destination) {
  if (!state || state.place===destination) return {path:[],next:null};
  if (travelExits(state).includes(destination)) return {path:[state.place,destination],next:destination,adjacent:true};
  const visited=visitedTravelRoute(state,destination);
  if (visited.length>2) return {path:visited,next:destination,fast:true};
  if (state.ui?.rpFocus === true && Object.hasOwn(placeById, destination)) {
    const floor = placeById[destination].towerFloor;
    if (!Number.isInteger(floor) || canEnterFloor(state, floor).ok) {
      return {path:[state.place,destination],next:destination,fast:true,rpFast:true};
    }
  }
  const path=knownRoute(places,state.place,destination);
  return {path,next:path[1] || null};
}

export function routeButtonLabel(state,plan) {
  const destination=chartedPlace(state,placeById[plan.next]).name;
  if (plan.rpFast) return destination+' 빠른 이동';
  return plan.fast ? destination+' 이동 · '+(plan.path.length-1)+'칸 · 1턴' : destination+' 이동';
}

function pinState({id,signposted}, current, visited, regional) {
  if (id === current) return { key: 'here', label: '현재 위치' };
  if (visited.includes(id)) return { key: 'visited', label: '방문함' };
  if (signposted) return { key: 'signposted', label: '이정표에 표시된 곳' };
  return { key: 'visible', label: regional ? '발견한 곳' : '시야 안' };
}

// 곁방은 본길에서 바깥쪽으로 뻗은 작은 칸으로 그린다. 안쪽은 같은 줄의 본길이 지나가므로 비워 둔다.
function sideRoomBranch(room, place, x, picked) {
  if (!room) return '';
  const side = x < artSize.width / 2 ? 'is-left' : 'is-right';
  return `<span class="floor-map__side-room ${side}${room.known ? ' is-known' : ''}${picked ? ' is-picked' : ''}"${room.type ? ` data-room="${escape(room.type)}"` : ''} aria-hidden="true">` +
    `<i class="floor-map__side-door"></i>${escape(room.label)}</span>`;
}

// 탑 전용 NPC 곁 공간도 곁방과 같은 바깥쪽 곁가지 칸으로 그린다. 곁방과 같은 층에 있으면 위아래로 나란히 쌓는다.
function npcRoomBranch(npcRoom, x, picked, stacked) {
  if (!npcRoom) return '';
  const side = x < artSize.width / 2 ? 'is-left' : 'is-right';
  return `<span class="floor-map__npc-room ${side}${npcRoom.known ? ' is-known' : ''}${picked ? ' is-picked' : ''}${stacked ? ' is-stacked' : ''}"${npcRoom.npcId ? ` data-npc-room="${escape(npcRoom.npcId)}"` : ''} aria-hidden="true">` +
    `<i class="floor-map__npc-door"></i>${escape(npcRoom.label)}</span>`;
}

// 바깥 마을의 구역은 고른 마을 점에서 안쪽으로 뻗은 칸 묶음으로 그린다. 가장자리 마을을 눌러도 지도 가로 폭이 늘어나지 않게 한다.
function districtBranch(list, x, picked) {
  if (!list.length) return '';
  const side = x >= artSize.width / 2 ? 'is-left' : 'is-right';
  return `<span class="floor-map__districts ${side}">` + list.map(d => {
    const dungeon = outerDungeonByGate.get(d.id);
    const title = [d.name, dungeon?.name, d.here ? '지금 여기' : d.visited ? '가 본 구역' : '', d.blocked].filter(Boolean).join(' · ');
    return `<span class="floor-map__district${d.visited ? ' is-visited' : ''}${d.here ? ' is-here' : ''}${d.blocked ? ' is-blocked' : ''}${d.id === picked ? ' is-picked' : ''}" data-district="${escape(d.id)}"${dungeon ? ` data-map-ruin-gate="${escape(dungeon.id)}"` : ''} title="${escape(title)}">${dungeon ? ruinIcon() : ''}${escape(d.name)}</span>`;
  }).join('') + '</span>';
}

function mapPins(places, current, visited, selected, target, readonly, points, top, height = artSize.height - top, sideRooms = new Map(), roomPick = false, districtsOf = () => [], districtPick = null, npcRooms = new Map(), npcRoomPick = false, bells = new Map(), homeCity = null) {
  return places.filter(place => points[place.id]).map(place => {
    const [x, y] = points[place.id];
    const regional = points !== trainingPoints;
    const { key, label } = pinState(place, current, visited, regional);
    const chosen = place.id === selected;
    const isTarget = Boolean(target && place.id === target && place.id !== current);
    const isHome = Boolean(homeCity && place.id === homeCity);
    const region = place.region?.split(' · ')[0] || '연습층';
    const room = sideRooms.get(place.towerFloor);
    const npcRoom = npcRooms.get(place.towerFloor);
    const districts = chosen ? districtsOf(place.id) : [];
    const dungeon = dungeonByTown.get(place.id);
    const bell = bells.get(place.id);
    const title = [place.name, isHome ? '내 주거 도시' : '', regional ? region : '', label, room ? '곁방 · '+room.title : '', npcRoom ? '주민 자리 · '+npcRoom.title : '', districts.length ? '구역 '+districts.length+'곳' : '', dungeon ? '유적·던전 '+dungeon.name+' · 입구 '+dungeon.gateName : '', bell ? (bell.kind === 'mail' ? '편지 표시 · ' : bell.kind === 'active' ? '참여 중인 소식 · ' : '새 소식 · ')+bell.title : '', isTarget ? '목표 지점' : '', chosen ? (readonly ? '열람 중' : '선택됨') : ''].filter(Boolean).join(' · ');
    const position = `left:${(x / artSize.width * 100).toFixed(3)}%;top:${((y-top) / height * 100).toFixed(3)}%`;
    return renderButton({
      action: 'pick',
      className: 'floor-map__pin' + (isTarget ? ' is-target' : '') + (isHome ? ' is-home' : ''),
      attrs: `data-id="${escape(place.id)}" aria-pressed="${chosen}" aria-label="${escape(title)}" title="${escape(title)}" data-state="${key}"${dungeon ? ` data-map-ruin-town="${escape(dungeon.id)}"` : ''} style="${position}"`,
      contentHTML: `${key === 'here' ? '<span class="beacon-diamond" aria-hidden="true"></span>' : ''}` +
        `${isTarget ? '<span class="floor-map__target-bang dossier-mono" aria-hidden="true">!</span>' : ''}` +
        `${bell ? `<span class="floor-map__bell is-${bell.kind}" aria-hidden="true">${bell.kind === 'mail' ? '?' : icon('bell')}</span>` : ''}` +
        `<span class="floor-map__node-plate"><i class="floor-map__node-notch" aria-hidden="true"></i><span class="floor-map__caption">${dungeon ? ruinIcon() : ''}${isHome ? '⌂ ' : ''}${escape(place.name)}</span>${sideRoomBranch(room, place, x, roomPick && chosen && room?.known)}${npcRoomBranch(npcRoom, x, npcRoomPick && chosen && npcRoom?.known, Boolean(room))}${districtBranch(districts, x, districtPick)}</span>`,
    });
  }).join('');
}

function outerGuide(places) {
  if (!places.some(place => continentOf(place.id) === 'tower' && outerPoints[place.id]?.[1] > 420)) return '';
  return `<g fill="rgba(180,196,208,.78)" font-size="22" font-weight="800"><text x="300" y="452">바깥 세계 // 들녘·먼 땅</text></g>` +
    `<path d="M24 420H746" stroke="rgba(126,168,190,.28)" stroke-width="2" stroke-dasharray="8 8"/>`;
}

function overseasGuides(boxes) {
  if (!boxes.length) return '';
  const sepY = boxes[0].y - 38;
  const header = `<path d="M24 ${sepY}H746" stroke="rgba(126,196,216,.38)" stroke-width="2" stroke-dasharray="10 6"/>` +
    `<text x="28" y="${sepY + 26}" fill="rgba(146,214,232,.88)" font-size="20" font-weight="800" letter-spacing="1.2">OVERSEAS // 여섯 먼 대륙</text>`;
  const frames = boxes.map(box =>
    `<g data-continent-frame="${escape(box.id)}">` +
    `<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" rx="10" fill="rgba(126,196,216,.05)" stroke="rgba(126,196,216,.34)" stroke-width="1.6" stroke-dasharray="6 5"/>` +
    `<text x="${box.x + 14}" y="${box.y + 24}" fill="rgba(186,226,238,.9)" font-size="16" font-weight="800">${escape(box.name)} · ${escape(box.direction)}</text>` +
    `</g>`
  ).join('');
  return header + frames;
}

function floorGuides(places, points, boxes = []) {
  return baseGuides(places, points) + (points === trainingPoints ? '' : outerGuide(places) + overseasGuides(boxes));
}

function baseGuides(places, points) {
  const hasUpper = places.some(p => p.id === 'sailport' || p.id === 'floodgarden');
  const hasOuter = places.some(p => p.id === 'bellgate' || p.id === 'redforge');
  const hasPractice = places.some(p => p.id === 'prep' || p.id === 'hall' || p.id === 'gate');
  if (points.tower0) {
    return `<g fill="rgba(180,196,208,.84)" font-size="22" font-weight="800">
      <text x="32" y="40">탑 원정로</text>
      <text x="322" y="40">도시 생활권</text>
      ${hasPractice ? '<text x="32" y="316">연습층</text>' : ''}
      </g><g stroke="rgba(126,168,190,.28)" stroke-width="2" stroke-dasharray="8 8">
      <path d="M266 24V278"/>${hasPractice ? '<path d="M24 278H746"/>' : ''}
      </g>`;
  }
  if (points === trainingPoints) {
    return `
      <line x1="24" y1="148" x2="746" y2="148" stroke="rgba(126,168,190,0.28)" stroke-width="2" stroke-dasharray="10 10"/>
      <text x="26" y="130" fill="var(--point, rgba(237,81,53,0.92))" font-size="24" font-weight="800" letter-spacing="1.6">연습층</text>`;
  }
  let svg = '';
  if (hasUpper) {
    svg += `<text x="26" y="34" fill="rgba(180,196,208,0.72)" font-size="22" font-weight="800" letter-spacing="1.4">TOWER // 중·상층</text>`;
    svg += `<line x1="24" y1="138" x2="746" y2="138" stroke="rgba(126,168,190,0.28)" stroke-width="2" stroke-dasharray="10 10"/>`;
  }
  if (hasOuter) {
    svg += `<text x="26" y="${hasUpper ? 168 : 44}" fill="rgba(180,196,208,0.78)" font-size="22" font-weight="800" letter-spacing="1.4">OUTER · LOWER // 탑 바깥 · 하층</text>`;
  }
  if (hasPractice) {
    svg += `<line x1="24" y1="276" x2="746" y2="276" stroke="rgba(126,168,190,0.32)" stroke-width="2" stroke-dasharray="10 10"/>`;
    svg += `<text x="26" y="308" fill="var(--point, rgba(237,81,53,0.92))" font-size="22" font-weight="800" letter-spacing="1.4">연습층</text>`;
  }
  return svg;
}

function routes(places, current, visited, selected, points, route) {
  route ??= knownRoute(places, current, selected);
  const visible = new Set(places.map(place => place.id));
  const paths = [];
  for (const {id, exits} of places) {
    for (const next of exits) {
      if (id.localeCompare(next,'en',{numeric:true}) >= 0 || !visible.has(next) || !points[id] || !points[next]) continue;
      const key = id + ':' + next;
      const d = 'M' + points[id].join(' ') + 'L' + points[next].join(' ');
      const a = route.indexOf(id), b = route.indexOf(next);
      const picked = a >= 0 && b >= 0 && Math.abs(a - b) === 1;
      const touchesCurrent = id === current || next === current;
      const walked = visited.includes(id) && visited.includes(next);
      paths.push('<path class="floor-map__route' + (walked ? ' is-walked' : '') + (touchesCurrent ? ' is-active-edge' : '') + (picked ? ' is-picked' : '') + '" data-passage="' + escape(key) + '" d="' + d + '"/>');
    }
  }
  for (const r of VOYAGE_ROUTES) {
    if (!visible.has(r.from) || !visible.has(r.to) || !points[r.from] || !points[r.to]) continue;
    const [x1, y1] = points[r.from];
    const [x2, y2] = points[r.to];
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1, dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(48, dist * 0.14);
    const cx = (mx - (dy / dist) * bend).toFixed(1);
    const cy = (my + (dx / dist) * bend).toFixed(1);
    const walked = visited.includes(r.from) && visited.includes(r.to);
    const touchesCurrent = r.from === current || r.to === current;
    const cls = 'floor-map__route is-voyage' + (r.kind === 'air' ? ' is-air' : '') + (walked ? ' is-walked' : '') + (touchesCurrent ? ' is-active-edge' : '');
    paths.push(`<path class="${cls}" data-voyage="${escape(r.id)}" d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}"/>`);
  }
  return paths.join('');
}

export function mapZonesForPlaces(places) {
  const zones = [];
  const seen = new Map();
  const town = places.find(p => p.id === 'tower0') || places.find(p => p.id === 'bellgate') || places.find(p => !Number.isInteger(p.towerFloor));
  if (town) zones.push({key: 'town', label: '도시 · 0층 거점', targetId: town.id});
  const practice = places.find(p => p.id === 'hall');
  if (practice) zones.push({key: 'practice', label: '연습층 · 중앙 홀', targetId: practice.id});
  for (const place of places) {
    if (!Number.isInteger(place.towerFloor) || place.towerFloor < 1) continue;
    const zoneIndex = Math.floor((place.towerFloor - 1) / 10) + 1;
    const key = 'Z' + String(zoneIndex).padStart(2, '0');
    const zoneName = place.region?.split(' · ').at(-1) || `${(zoneIndex - 1) * 10 + 1}~${zoneIndex * 10}층`;
    const existing = seen.get(key);
    if (!existing) {
      const entry = {key, label: `${key} ${zoneName} (${place.towerFloor}층)`, minFloor: place.towerFloor, maxFloor: place.towerFloor, targetId: place.id};
      seen.set(key, entry);
      zones.push(entry);
    } else {
      existing.minFloor = Math.min(existing.minFloor, place.towerFloor);
      existing.maxFloor = Math.max(existing.maxFloor, place.towerFloor);
      existing.targetId = place.id;
      existing.label = `${key} ${zoneName} (${existing.minFloor === existing.maxFloor ? existing.maxFloor + '층' : existing.minFloor + '~' + existing.maxFloor + '층'})`;
    }
  }
  for (const cid of OVERSEAS_ORDER) {
    const group = places.filter(p => continentOf(p.id) === cid);
    if (!group.length) continue;
    const info = CONTINENTS[cid];
    const target = group.find(p => p.id === info.gateway) || group[0];
    zones.push({key: 'continent:' + cid, label: `해외 · ${info.name} (${group.length}곳)`, targetId: target.id});
  }
  return zones;
}

function mapMatches(query) {
  const floorMatch = /^(\d{1,3})\s*층?$/u.exec(query);
  if (floorMatch) return place => place.towerFloor === Number(floorMatch[1]);
  const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
  const needle = normalize(query);
  return place => {
    const dungeon = dungeonByTown.get(place.id);
    return [`${place.name} ${place.region || ''}`, dungeon?.fullName, dungeon?.gateName].some(value => value && normalize(value).includes(needle));
  };
}

export function findMapMatch(places, query) {
  const raw = String(query ?? '').trim();
  return raw ? places.find(mapMatches(raw)) || null : null;
}

function mapList(places, current, visited, selected, target, readonly, regional, search = '', sideRooms = new Map(), npcRooms = new Map(), bells = new Map(), homeCity = null) {
  const raw = String(search ?? '').trim();
  const filtered = raw ? places.filter(mapMatches(raw)) : places;
  if (!filtered.length) {
    return '<div class="floor-map__list"><p class="vx-empty">검색 조건과 일치하는 지점이 없어.</p></div>';
  }
  return '<div class="floor-map__list">' + filtered.map(place => {
    const { key } = pinState(place, current, visited, regional);
    const chosen = place.id === selected;
    const isCur = place.id === current;
    const isTarget = Boolean(target && place.id === target && !isCur);
    const isHome = Boolean(homeCity && place.id === homeCity);
    const room = sideRooms.get(place.towerFloor);
    const npcRoom = npcRooms.get(place.towerFloor);
    const bell = bells.get(place.id);
    const dungeon = dungeonByTown.get(place.id);
    const floorTag = (isHome ? '⌂ 내 주거 도시 · ' : '') + (place.region || '연습층') + (room ? ' · 곁방 '+room.label : '') + (npcRoom ? ' · 자리 '+npcRoom.label : '') + (bell ? ' · '+(bell.kind === 'mail' ? '편지 표시' : bell.kind === 'active' ? '참여 중인 소식' : '새 소식') : '');
    const stateCode = isCur ? 'HERE' : visited.includes(place.id) ? 'VISITED' : place.signposted ? '이정표' : 'NEW';
    return renderButton({
      action: 'pick',
      className: 'floor-map__row' + (isCur ? ' is-current' : ''),
      attrs: `data-id="${escape(place.id)}" aria-pressed="${chosen}" data-state="${key}"`,
      contentHTML: `<span class="floor-map__row-body"><strong>${escape(place.name)}${isCur ? ' <span class="dossier-mono floor-map__here-tag">지금</span>' : ''}${isTarget ? ' <span class="dossier-mono floor-map__target-tag">목적지</span>' : ''}</strong><small>${escape(floorTag)}</small>${dungeon ? `<small class="floor-map__ruin-label">${ruinIcon()}${escape(dungeon.name)} · 입구 ${escape(dungeon.gateName)}</small>` : ''}</span><span class="floor-map__status dossier-mono">${stateCode}</span>`,
    });
  }).join('') + '</div>';
}

function mapControls(zoom, minZoom = 0) {
  const levels = mapZoomLevels.filter(level => level >= minZoom);
  const at = levels.indexOf(zoom);
  const change = (delta, label, glyph) => {
    const next = levels[at + delta];
    return actionButton(glyph, 'zoom', '', 'dossier-mono',
      `aria-label="${escape(label)}" title="${escape(label)}" data-id="${next ?? zoom}"${next === undefined ? ' disabled' : ''}`);
  };
  return '<div class="floor-map__zoom dossier-mono" role="group" aria-label="지도 배율">' + change(-1, '지도 축소', '−') +
    '<span>' + Math.round(zoom * 100) + '%</span>' + change(1, '지도 확대', '+') + '</div>';
}

export function renderMap({ places, current, visited, selected, target = null, view, readonly = false, zoom = 1, minZoom = 0, state, search = '', searchOpen = false, roomPick = false, npcRoomPick = false, districtPick = null }) {
  if (state) places = places.map(place=>chartedPlace(state,place));
  const base = readonly ? 'floor-peek' : 'floor-explore';
  const inList = view === 'list';
  // 좁은 칸의 지도는 처음에 이름표가 겹치지 않는 150%로 열리고, 전체를 보려면 50%까지 줄일 수 있다(minZoom).
  const scale = Math.max(mapZoomLevels.includes(Number(zoom)) ? Number(zoom) : 1, mapZoomLevels.find(level => level >= minZoom) || 0);
  const regional = places.some(place => place.region);
  const expedition = places.some(place => Number.isInteger(place.towerFloor));
  const baseLayout = expedition ? expeditionLayout(places) : {points:regional ? towerPoints : trainingPoints,top:0};
  const packedOverseas = regional ? packOverseasLayout(places, baseLayout.points) : {points: baseLayout.points, boxes: []};
  const points = packedOverseas.points;
  const overseasBoxes = packedOverseas.boxes;
  const top = baseLayout.top;
  const sideRooms = expedition && state ? mapSideRooms(state) : new Map();
  const npcRooms = expedition && state ? mapNpcRooms(state) : new Map();
  const districtsOf = id => state ? mapDistricts(state, id) : [];
  // 종루 소식이 걸린 곳과 참여 중인 사건의 장소에 작은 종 표식을 단다.
  const bells = state && regional ? worldEventPlaces(state) : new Map();
  // 잡우편 「지도에 표시한다」로 그린 물음표. 종루 소식 표식이 이미 있으면 그쪽을 둔다.
  if (state && regional) for (const [place, mark] of randomMailMapMarks(state)) if (!bells.has(place)) bells.set(place, mark);
  // 먼 땅의 마을과 해외 대륙을 발견하면 지도 아래쪽을 그만큼 늘린다. 구역이 있는 마을은 구역 칸 높이도 여유 있게 확보한다.
  const boxBottom = overseasBoxes.length ? Math.max(...overseasBoxes.map(b => b.y + b.height + 24)) : 0;
  const bottom = Math.max(artSize.height, boxBottom, ...places.filter(place=>points[place.id]).map(place=>points[place.id][1] + (districtsOf(place.id).length ? 90 : 50)));
  const height = bottom - top;
  const mapName = regional ? '탑 안팎 경로도' : '연습층 경로도';
  const at = places.find(place=>place.id === current);
  const currentZone = at?.towerFloor === 0 ? at.name.replace(/^0층 /,'')
    : Number.isInteger(at?.towerFloor) ? at.region.split(' · ').at(-1) : at?.region || '연습층';
  const trail = ['prep','gate','hall','bellgate','tower0'].includes(current)
    ? knownRoute(places,current,'forestEntrance') : [];
  const directions = trail.length > 1
    ? '<p class="floor-map__directions" aria-label="던전 입구까지 가는 길">'+trail.map(id=>escape(placeById[id].name)).join(' → ')+'</p>'
    : '';
  const tabs = renderTabs({
    id: base, label: mapName + ' 표시 방식', items: [['map', '지도'], ['list', '목록']],
    value: inList ? 'list' : 'map', action: 'map-view', className: 'floor-map__tabs', tier: 'segmented'
  });
  const showQuickNav = regional && places.length >= 4;
  const hereBtn = showQuickNav
    ? '<span class="floor-map__head-sep" aria-hidden="true"></span>' +
      renderButton({label:'현위치', action:'map-focus-here', className:'floor-map__here-btn dossier-mono', attrs:
        `data-id="${escape(current)}" aria-label="현재 위치(${escape(at?.name || current)})로 지도 이동" title="현재 위치(${escape(at?.name || current)})로 지도 이동"`, contentHTML:
        '<span class="floor-map__here-text">현위치</span>' + dsIcon('target', {size: 'sm', className: 'floor-map__here-ico'})})
    : '';
  const zones = regional ? mapZonesForPlaces(places) : [];
  const searchExpanded = Boolean(searchOpen || String(search ?? '').trim());
  const zoneSelect = zones.length > 1
    ? '<span class="ds-select-wrap floor-map__zone-select"><select class="ds-select ds-select--sm" data-map-zone-jump aria-label="구역 바로가기">' +
      '<option value="" selected disabled>구역 바로가기</option>' +
      zones.map(z => `<option value="${escape(z.targetId)}">${escape(z.label)}</option>`).join('') +
      '</select></span>'
    : '';
  const searchToggle = renderButton({
    action: 'map-search-toggle',
    glyph: 'search',
    className: 'floor-map__search-toggle' + (searchExpanded ? ' is-open' : ''),
    attrs: `aria-expanded="${searchExpanded}" aria-label="${searchExpanded ? '지점 검색 닫기' : '층수·지점 검색 열기'}" title="층수·지점 검색"`,
    contentHTML: '',
  });
  const searchClose = renderButton({
    action: 'map-search-close',
    glyph: 'x',
    className: 'floor-map__search-close',
    attrs: 'aria-label="검색 닫기" title="검색 닫기"',
    contentHTML: '',
  });
  const searchBox = '<div class="floor-map__search-field"' + (searchExpanded ? '' : ' hidden') + '>' +
    '<span class="floor-map__search-glyph" aria-hidden="true">' + icon('search') + '</span>' +
    '<input type="search" class="ds-input ds-input--sm floor-map__search" data-map-search placeholder="층수·지점 검색" value="' + escape(search) + '" aria-label="층수 또는 지점명 검색">' +
    searchClose + '</div>';
  const navBar = showQuickNav
    ? '<div class="floor-map__nav"' + (searchExpanded ? ' data-search-open="1"' : '') + ' role="search" aria-label="지도 빠른 탐색">' +
      zoneSelect +
      '<div class="floor-map__search-slot">' + searchBox + searchToggle + '</div>' +
      '</div>'
    : '';
  const section = (key, content, active) => '<div class="floor-map__panel" id="' + base + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + base + '-tab-' + key + '"' +
    (active ? '' : ' hidden') + '>' + content + '</div>';
  const homeCity = state ? homeCityId(state) : null;
  const compassWatermark = '<svg class="floor-map__compass" data-ds-svg="artwork" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="22" fill="none" stroke="currentColor" stroke-width=".8" stroke-dasharray="2 2.5"/><circle cx="32" cy="32" r="14" fill="none" stroke="currentColor" stroke-width=".7"/><path d="M32 4 L35.5 28.5 L60 32 L35.5 35.5 L32 60 L28.5 35.5 L4 32 L28.5 28.5 Z" fill="none" stroke="currentColor" stroke-width=".9"/><path d="M32 6 L34.6 29.4 L32 32 Z" fill="currentColor" opacity=".45"/></svg>';
  const graphic = '<div class="floor-map__viewport" tabindex="0" aria-label="' + mapName + '. 지도를 끌어 이동하거나 지점을 눌러 선택할 수 있어.">' +
    '<div class="floor-map__world" style="--map-zoom:' + scale + ';--map-y-zoom:' + (scale * height / artSize.height) + '"><div class="floor-map__art">' +
    '<svg class="floor-map__routes" data-ds-svg="chart" viewBox="0 '+top+' '+artSize.width+' '+height+'" preserveAspectRatio="none" aria-hidden="true">' +
    floorGuides(places, points, overseasBoxes) + routes(places, current, visited, selected, points, state && mapTravelPlan(state,places,selected).path) + '</svg>' +
    mapPins(places, current, visited, selected, target, readonly, points, top, height, sideRooms, roomPick, districtsOf, districtPick, npcRooms, npcRoomPick, bells, homeCity) +
    '</div></div></div>' + compassWatermark + '<div class="floor-map__bottom"><div class="floor-map__key dossier-mono" tabindex="0" aria-label="지도 기호">' +
    '<span><i class="diamond key-dot is-here"></i><span class="d3-hide">현재</span><span class="d3-only">지금</span></span><span><i class="diamond key-dot is-target"></i>목표</span>' +
    '<span><i class="diamond key-dot is-visited"></i><span class="d3-hide">방문</span><span class="d3-only">다녀온 곳</span></span>' +
    (homeCity ? '<span>⌂ 거처</span>' : '') +
    (sideRooms.size ? '<span><i class="floor-map__key-door" aria-hidden="true"></i>곁방</span>' : '') +
    (npcRooms.size ? '<span><i class="floor-map__key-npc" aria-hidden="true"></i>주민 자리</span>' : '') +
    (places.some(place => dungeonByTown.has(place.id)) ? '<span>'+ruinIcon()+'유적·던전</span>' : '') +
    (districtsOf(selected).length ? '<span><i class="floor-map__key-district" aria-hidden="true"></i>구역</span>' : '') + '</div>' + mapControls(scale, minZoom) + '</div>';

  return '<section class="floor-map' + (regional ? ' floor-map--tower' : '') + '" aria-label="' + mapName + '">' +
    '<header class="floor-map__head hatch-strip"><span class="floor-map__title d3-only">지도</span>' +
    (readonly ? '' : '<button type="button" class="floor-map__wide d3-only" data-act="open-panel" data-id="map" data-map-wide="1" aria-haspopup="dialog" aria-controls="map-dialog" aria-label="지도 크게 보기" title="지도 크게 보기"><span class="floor-map__wide-text">넓게 ↗</span>' + dsIcon('maximize', {size: 'sm', className: 'floor-map__wide-ico'}) + '</button>') +
    '<strong class="dossier-stamp is-sub d3-hide" data-map-zone><span class="sr-only">현재 구역 </span>'+escape(currentZone)+'</strong><div class="floor-map__head-controls">' + tabs + hereBtn + '</div></header>' +
    navBar + directions + section('map', inList ? '' : graphic, !inList) +
    section('list', inList ? mapList(places, current, visited, selected, target, readonly, regional, search, sideRooms, npcRooms, bells, homeCity) : '', inList) +
    '</section>';
}

export function revealMapSelection(viewport, center=false, id='') {
  const pins = [...(viewport?.querySelectorAll('.floor-map__pin') || [])];
  const pin = (id && pins.find(node => node.dataset.id === id)) || pins.find(node => node.getAttribute('aria-pressed') === 'true');
  if (!pin) return;
  const area = viewport.getBoundingClientRect();
  const node = pin.getBoundingClientRect();
  if (center || node.top < area.top || node.bottom > area.top + viewport.clientHeight) {
    viewport.scrollTop += node.top - area.top - (viewport.clientHeight - node.height)/2;
  }
  if (center || node.left < area.left || node.right > area.left + viewport.clientWidth) {
    viewport.scrollLeft += node.left - area.left - (viewport.clientWidth - node.width)/2;
  }
}

export function readMapPosition(viewport) {
  if (!viewport?.clientWidth || !viewport.clientHeight) return null;
  const world = viewport.querySelector('.floor-map__world') || viewport.firstElementChild;
  const artEl = viewport.querySelector('.floor-map__art');
  if (!artEl) return null;
  const area = viewport.getBoundingClientRect();
  const art = artEl.getBoundingClientRect();
  if (!art.width || !art.height) return null;
  return {
    left:viewport.scrollLeft, top:viewport.scrollTop,
    x:(area.left + viewport.clientWidth/2 - art.left) / art.width,
    y:(area.top + viewport.clientHeight/2 - art.top) / art.height,
    aw:art.width, ah:art.height,
    vw:viewport.clientWidth, vh:viewport.clientHeight,
    zoom:world?.style?.getPropertyValue('--map-zoom') || '',
    pick:viewport.querySelector('.floor-map__pin[aria-pressed="true"]')?.dataset.id,
  };
}

export function restoreMapPosition(viewport, previous, {reveal = true} = {}) {
  const current = readMapPosition(viewport);
  if (!current) return;
  const worldEl = viewport.querySelector('.floor-map__world') || viewport.firstElementChild;
  const sameGeometry = Boolean(
    previous && previous.zoom && previous.zoom === current.zoom &&
    Number.isFinite(previous.left) && Number.isFinite(previous.top) &&
    Number.isFinite(previous.aw) && Number.isFinite(previous.ah) &&
    Math.abs(previous.aw - current.aw) < 0.5 && Math.abs(previous.ah - current.ah) < 0.5 &&
    previous.vw === current.vw && previous.vh === current.vh
  );
  if (sameGeometry) {
    viewport.scrollLeft = previous.left;
    viewport.scrollTop = previous.top;
  } else if (Number.isFinite(previous?.x) && Number.isFinite(previous?.y)) {
    // Return to the point the player was reading. The centre survives zoom
    // changes and a panel that is a different size after a reload.
    const art = viewport.querySelector('.floor-map__art').getBoundingClientRect();
    viewport.scrollLeft += (previous.x - current.x) * art.width;
    viewport.scrollTop += (previous.y - current.y) * art.height;
  } else if (previous && !previous.zoom && worldEl) {
    // Older saves measured offsets from the artwork without the pan margins.
    const world = getComputedStyle(worldEl);
    viewport.scrollLeft = previous.left + parseFloat(world.paddingLeft);
    viewport.scrollTop = previous.top + parseFloat(world.paddingTop);
  } else {
    viewport.scrollLeft = previous?.left ?? (viewport.scrollWidth - viewport.clientWidth)/2;
    viewport.scrollTop = previous?.top ?? (viewport.scrollHeight - viewport.clientHeight)/2;
  }
  if (reveal && current.pick !== previous?.pick) revealMapSelection(viewport);
}

export function bindMapPanning(doc) {
  let drag = null, draggedViewport = null;
  const touches = new Map();
  let pinch = null;
  const pinchDistance = () => {
    const pts = [...touches.values()];
    return pts.length === 2 ? Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) : 0;
  };
  const stepPinchZoom = (viewport, direction) => {
    const label = direction > 0 ? '지도 확대' : '지도 축소';
    const btn = viewport.closest?.('.floor-map')?.querySelector?.(`.floor-map__zoom button[data-act="zoom"][aria-label="${label}"]:not(:disabled)`);
    if (btn) btn.click();
  };
  // 마우스로 지도 안 지점이나 여백을 누를 때 브라우저 기본 포커스 스크롤이 뷰포트나 사이드바를 튕기지 않게 막는다.
  doc.addEventListener('mousedown', event => {
    if (event.button !== 0) return;
    if (!event.target.closest?.('.floor-map__viewport')) return;
    event.preventDefault();
  });
  doc.addEventListener('pointerdown', event => {
    if (event.pointerType === 'touch') {
      const viewport = event.target.closest?.('.floor-map__viewport');
      if (!viewport) return;
      touches.set(event.pointerId, {x: event.clientX, y: event.clientY, viewport});
      if (touches.size === 2) {
        const pts = [...touches.values()];
        if (pts[0].viewport === pts[1].viewport) {
          pinch = {viewport, dist: pinchDistance()};
        }
      }
      return;
    }
    if (!event.isPrimary || event.button !== 0) return;
    draggedViewport = null;
    if (event.pointerType !== 'mouse') return;
    const viewport = event.target.closest?.('.floor-map__viewport');
    if (!viewport) return;
    drag = {viewport,id:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
  });
  doc.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' && touches.has(event.pointerId)) {
      const entry = touches.get(event.pointerId);
      entry.x = event.clientX;
      entry.y = event.clientY;
      if (pinch && touches.size === 2 && pinch.viewport.isConnected) {
        const nextDist = pinchDistance();
        if (pinch.dist > 12 && nextDist > 12) {
          const ratio = nextDist / pinch.dist;
          if (ratio >= 1.18) {
            pinch.dist = nextDist;
            stepPinchZoom(pinch.viewport, 1);
          } else if (ratio <= 0.85) {
            pinch.dist = nextDist;
            stepPinchZoom(pinch.viewport, -1);
          }
        }
      }
      return;
    }
    if (drag?.id !== event.pointerId) return;
    const {viewport,x,y,left,top} = drag;
    if (event.buttons !== 1 || !viewport.isConnected) { endDrag(); return; }
    const dx = event.clientX - x, dy = event.clientY - y;
    if (!draggedViewport) {
      if (Math.hypot(dx,dy) < 5) return;
      draggedViewport = viewport;
      viewport.classList.add('is-panning');
      try { viewport.setPointerCapture(event.pointerId); } catch { /* The mouse may have left the document. */ }
    }
    viewport.scrollLeft = left - dx;
    viewport.scrollTop = top - dy;
  });
  function endDrag() {
    drag?.viewport.classList.remove('is-panning');
    drag = null;
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    doc.addEventListener(name,event => {
      if (touches.delete(event.pointerId) && touches.size < 2) pinch = null;
      if (event.pointerId === drag?.id) endDrag();
    });
  }
  doc.defaultView.addEventListener('blur',() => {
    touches.clear();
    pinch = null;
    endDrag();
  });
  doc.addEventListener('click',event => {
    if (!event.detail || !draggedViewport?.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    draggedViewport = null;
  },true);
}
