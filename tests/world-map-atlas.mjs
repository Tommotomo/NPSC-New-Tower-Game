import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, moveTo, sailVoyage} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {OUTER_DUNGEONS} from '../dist/game/outer-dungeon-data.js';
import {CONTINENT_IDS, continentOf} from '../dist/game/continents-data.js';
import {searchDiscovery} from '../dist/game/discovery-atlas.js';
import {atlasWindowView, overseasAtlasRows, setAtlasDocTab, worldMapView} from '../dist/ui/discovery-atlas.js';
import {findMapMatch, mapPlaces, mapZonesForPlaces, outerPoints, overseasPoints, renderMap} from '../dist/ui/map.js';

const ALL_OVERSEAS = PLACES.filter(p => continentOf(p.id) !== 'tower');

test('world map asset exists and atlas window exposes unlocked worldmap tab and overseas section', () => {
  assert.ok(existsSync(new URL('../dist/assets/world-map.jpg', import.meta.url)));
  const s = createGame({name: '항해사'});
  const defaultHtml = atlasWindowView(s);
  assert.match(defaultHtml, /data-atlas-doc-tab="atlas"/);
  assert.match(defaultHtml, /data-atlas-doc-tab="worldmap"/);
  assert.doesNotMatch(defaultHtml, /data-atlas-doc-tab="worldmap"[^>]*disabled/);
  assert.doesNotMatch(defaultHtml, /data-atlas-doc-tab="blueprint"|연습층 도면/);
  assert.doesNotMatch(defaultHtml, /data-atlas-doc-tab="sketch"|중앙 홀 스케치/);
  assert.match(defaultHtml, /data-atlas-tab="overseas"/);
  assert.match(defaultHtml, /먼 대륙/);

  setAtlasDocTab(s, 'worldmap');
  const worldHtml = atlasWindowView(s);
  assert.match(worldHtml, /\.\/assets\/world-map\.jpg/);
  for (const cid of CONTINENT_IDS) {
    assert.match(worldHtml, new RegExp(`data-worldmap-continent="${cid}"`));
  }
  assert.match(worldHtml, /해외 방문 0 \/ 25/);
});

test('worldMapView reflects selected continent details, discovery state, and voyage routes', () => {
  const s = createGame({name: '측량사'});
  s.field.coins = 200;
  moveTo(s, 'orchardfold');
  moveTo(s, 'fourways');
  moveTo(s, 'sumbi');
  sailVoyage(s, 'v.sumbi-havvik');
  assert.equal(s.place, 'havvik');
  moveTo(s, 'bokholm');

  const html = worldMapView(s, 'svalen');
  assert.match(html, /해외 방문 2 \/ 25/);
  assert.match(html, /data-worldmap-continent="svalen" data-state="here"/);
  assert.match(html, /2\/4/);
  assert.match(html, /하브비크 \(관문\)/);
  assert.match(html, /보크홀름/);
  assert.match(html, /숨비곶 ↔ 하브비크/);
  assert.match(html, /북서 빙해선/);
  // Unvisited & undiscovered interior region remains masked.
  assert.match(html, /미답 지역/);
});

test('overseasAtlasRows avoids spoiling unvisited regions and records specialties, inns, and lore once visited', () => {
  const s = createGame({name: '장서가'});
  const initialRows = overseasAtlasRows(s);
  assert.equal(initialRows.length, 6);
  assert.ok(initialRows.every(r => r.status === '미답'));
  assert.ok(!JSON.stringify(initialRows).includes('양피지 금박 책갈피'));

  s.field.coins = 200;
  moveTo(s, 'orchardfold');
  moveTo(s, 'fourways');
  moveTo(s, 'sumbi');
  sailVoyage(s, 'v.sumbi-havvik');
  moveTo(s, 'bokholm');

  const rows = overseasAtlasRows(s);
  const svalen = rows.find(r => r.id === 'continent.svalen');
  assert.equal(svalen.status, '방문 2 / 4');
  const bokholm = rows.find(r => r.id === 'overseas.bokholm');
  assert.ok(bokholm);
  assert.equal(bokholm.status, '현재 위치');
  assert.match(bokholm.text, /양피지 금박 책갈피/);
  assert.match(bokholm.text, /여관 · /);
  assert.match(bokholm.text, /책 한 권, 하룻밤/);

  const found = searchDiscovery({overseas: rows}, {tab: 'overseas', query: '양피지 금박 책갈피'});
  assert.equal(found.length, 1);
  assert.equal(found[0].id, 'overseas.bokholm');
});

test('exploration map plots all 25 overseas regions with continent frames, voyage links, and zone jumps', () => {
  assert.equal(ALL_OVERSEAS.length, 25);
  for (const place of ALL_OVERSEAS) {
    assert.ok(overseasPoints[place.id], `missing overseasPoints for ${place.id}`);
    assert.ok(outerPoints[place.id], `missing outerPoints for ${place.id}`);
  }

  // Without any overseas discovery, no overseas frames appear.
  const fresh = createGame({name: '본대륙'});
  const freshMap = renderMap({
    places: mapPlaces(fresh),
    current: fresh.place,
    visited: fresh.visited,
    selected: fresh.place,
    view: 'map',
    state: fresh,
  });
  assert.doesNotMatch(freshMap, /data-continent-frame=/);

  // After sailing to Svalen, continent frame, pins, voyage link, and zone jump appear.
  fresh.field.coins = 200;
  moveTo(fresh, 'orchardfold');
  moveTo(fresh, 'fourways');
  moveTo(fresh, 'sumbi');
  sailVoyage(fresh, 'v.sumbi-havvik');
  moveTo(fresh, 'bokholm');

  const known = mapPlaces(fresh);
  const html = renderMap({
    places: known,
    current: fresh.place,
    visited: fresh.visited,
    selected: fresh.place,
    view: 'map',
    state: fresh,
  });
  assert.match(html, /data-continent-frame="svalen"/);
  assert.match(html, /data-id="havvik"/);
  assert.match(html, /data-id="bokholm"/);
  assert.match(html, /data-voyage="v\.sumbi-havvik"/);

  const zones = mapZonesForPlaces(known);
  assert.ok(zones.some(z => z.key === 'continent:svalen' && z.targetId === 'havvik'));

  // All 6 continents and 25 overseas pins render cleanly together.
  const fullHtml = renderMap({
    places: PLACES,
    current: 'kaliska',
    visited: PLACES.map(p => p.id),
    selected: 'kaliska',
    view: 'map',
  });
  for (const cid of CONTINENT_IDS.filter(id => id !== 'tower')) {
    assert.match(fullHtml, new RegExp(`data-continent-frame="${cid}"`));
  }
  for (const place of ALL_OVERSEAS) {
    assert.match(fullHtml, new RegExp(`data-id="${place.id}"`));
  }
});

test('the world map marks all 18 ruins by continent and lists their exact entrances', () => {
  const state = createGame({name:'유적 측량사'});
  const counts = {tower:5, svalen:2, valtera:2, ardena:2, mirzar:3, sarawa:2, nevra:2};
  const overview = worldMapView(state);
  assert.match(overview, /유적·던전 18곳/);
  for (const [continent, count] of Object.entries(counts)) {
    assert.match(overview, new RegExp(`data-worldmap-continent="${continent}"[^>]*data-worldmap-ruin-count="${count}"`));
    const html = worldMapView(state, continent);
    const expected = OUTER_DUNGEONS.filter(dungeon => continentOf(dungeon.town) === continent);
    assert.equal(expected.length, count);
    assert.deepEqual(Array.from(html.matchAll(/data-worldmap-ruin="([^"]+)" data-town="([^"]+)" data-gate="([^"]+)"/g), match => match.slice(1)),
      expected.map(dungeon => [dungeon.id, dungeon.town, dungeon.gate]));
    for (const dungeon of expected) assert.ok(html.includes('입구 '+dungeon.gateName), dungeon.name);
  }
});

test('exploration map marks ruin towns and visited entrances while searching only the charted places', () => {
  const state = createGame({name:'입구 측량사'});
  assert.equal(findMapMatch(mapPlaces(state), '포자막이 갱구'), null);
  assert.doesNotMatch(renderMap({places:mapPlaces(state), current:state.place, visited:state.visited, selected:state.place, view:'map', state}), /data-map-ruin-town=/);
  const places = PLACES.filter(place => OUTER_DUNGEONS.some(dungeon => dungeon.town === place.id));
  const visited = [...state.visited, ...places.map(place => place.id)];
  state.visited = visited;
  const map = {places, current:state.place, visited, view:'map', state};
  for (const dungeon of OUTER_DUNGEONS) {
    assert.equal(findMapMatch(places, dungeon.fullName)?.id, dungeon.town);
    assert.equal(findMapMatch(places, dungeon.gateName)?.id, dungeon.town);
    const html = renderMap({...map, selected:dungeon.town});
    assert.match(html, new RegExp(`data-id="${dungeon.town}"[^>]*data-map-ruin-town="${dungeon.id}"`));
    assert.ok(html.includes(`data-district="${dungeon.gate}" data-map-ruin-gate="${dungeon.id}"`), dungeon.fullName);
  }
  const list = renderMap({...map, selected:'sumbi', view:'list', search:'숨방 회랑'});
  assert.match(list, /data-id="sumbi"/);
  assert.match(list, /잠긴 유적 · 입구 숨방 회랑/);
  assert.doesNotMatch(list, /data-id="yarna"/);
});

test('map footer renders worldmap and atlas shortcuts as compact right-aligned icon buttons', async () => {
  const {readFileSync} = await import('node:fs');
  const {sceneIcons} = await import('../dist/ui/scene/icons.mjs');
  assert.ok(sceneIcons.world && sceneIcons.book, 'world and book icons exist');

  const app = readFileSync(new URL('../dist/game-app.js', import.meta.url), 'utf8');
  assert.match(app, /class="dest-atlas-group"/);
  assert.match(app, /btn\('','open-panel','world','dest-atlas-btn is-icon'/);
  assert.match(app, /btn\('','open-panel','book','dest-atlas-btn is-icon'/);
  assert.match(app, /aria-label="세계지도 열기" title="세계지도"/);
  assert.match(app, /aria-label="자료·도감 열기" title="자료·도감"/);

  const d3Theme = readFileSync(new URL('../dist/ui/d3-theme.css', import.meta.url), 'utf8');
  assert.match(d3Theme, /\.play-tool \.explore-dest \.dest-atlas-group \{ margin-left:auto; display:inline-flex; align-items:center; justify-content:flex-end; gap:4px; flex:none; \}/);
  assert.match(d3Theme, /\.play-tool \.explore-dest \.dest-atlas-btn\.is-icon \{[^}]*width:24px; height:24px;/);
  assert.match(d3Theme, /\.dest-atlas-btn:not\(\.is-icon\)/);

  const d3Home = readFileSync(new URL('../dist/ui/d3-home.css', import.meta.url), 'utf8');
  assert.match(d3Home, /\.explore-dest:has\(\.dest-current-pill\):not\(:has\(\.dest-actions\)\) \.dest-side-actions \{[^}]*justify-content:flex-start !important;/);

  const tactical = readFileSync(new URL('../dist/ui/tactical-dossier.css', import.meta.url), 'utf8');
  assert.match(tactical, /\.dest-atlas-group \{[\s\S]*?margin-left:\s*auto;/);
  assert.match(tactical, /\.dest-atlas-btn\.is-icon \{[\s\S]*?width:\s*24px;/);
});
