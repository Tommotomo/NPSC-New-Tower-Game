// 등반자 길드 4개 탭(휴게실 · 게시판 · 훈련장 · 회보실) 552×336 라이브 디오라마 다중 캐릭터 루프.
// 의상실 'guild'(길드·원정) 차림 구운 시트와 기본 통합 시트(192×720 dir5)를 실시간 합성하며,
// 가구 충돌 회피 경로, 가구 앞 손질 말풍선, 2인 조우 만담, 게시판 작전 브리핑 집결, 훈련장 목인 1합 시연, 스냅샷 PNG 저장을 담당한다.
import {
  FACES, canCouple, endCouple, facingOf, layoutForSize, newPerson, spriteCell, startCouple, stepCouple, stepPerson,
} from './yard-people-core.js';
import {YARD_SHEET_DIR, yardSheetOf} from './yard-sheets.js';
import {lookSheetUrl, npcLookFull} from './wardrobe-render.js';
import {npcZoneLook, playerZoneLook} from '../game/wardrobe-zones.js';
import {withDerivedCache} from '../game/derived-cache.js';
import {characterAffinities} from '../game/affinity.js';
import {isRomanticStage} from '../game/relationship-value.js';
import {GUILD_SPOT_LINES, LOUNGE_PAIR_BANTERS, SNAPSHOT_BACKDROPS} from '../game/guild-hall-data.js';
import {guildBriefingCast, guildLoungeCast, guildPressCast, guildTrainingCast} from '../game/guild-hall.js';

const CHAR_BASE = new URL('../assets/yard/character/', import.meta.url).href;
const PRESET_URL = CHAR_BASE + 'preset.png';
const HEART_URL = CHAR_BASE + 'heart.png';
const SAY_MS = 2800;
const SPOT_REACH = 260;
const BANTER_RANGE = 88;

const loops = new WeakMap();
const demoStates = new WeakMap();
const sheetsCache = new Map();

// 4개 길드 맵(552×336) 실측 바닥 영역 · 가구 장애물 · 우회 길목 · 기본 서성임 앵커 · 상호작용 자리.
export const GUILD_MAP_SPECS = Object.freeze({
  lounge: Object.freeze({
    bg: './assets/guild/hall-lounge.png',
    floor: Object.freeze({x0:28, x1:524, y0:132, y1:312}),
    blocks: Object.freeze([
      [14, 140, 42, 278],   // 좌측 벽 선반
      [64, 152, 238, 278],  // 좌측 ㄷ자 카운터 · 바 스툴
      [338, 176, 526, 288], // 우측 소파 · 다과 탁자 · 지구본
    ]),
    hubs: Object.freeze([
      {x:284, y:144}, {x:284, y:228}, {x:284, y:298},
      {x:52,  y:144}, {x:52,  y:298}, {x:150, y:298},
      {x:430, y:152}, {x:430, y:298},
    ]),
    anchors: Object.freeze([
      [284, 232], [254, 196], [316, 274], [220, 140], [408, 152], [150, 298], [452, 302],
    ]),
    spots: Object.freeze([
      {kind:'bar',     stand:{x:250, y:214}, look:{x:180, y:214}},
      {kind:'bar',     stand:{x:154, y:294}, look:{x:154, y:240}},
      {kind:'sofa',    stand:{x:326, y:232}, look:{x:400, y:232}},
      {kind:'lockers', stand:{x:406, y:142}, look:{x:406, y:100}},
      {kind:'globe',   stand:{x:500, y:302}, look:{x:500, y:260}},
    ]),
    namedSpots: Object.freeze({}),
  }),
  board: Object.freeze({
    bg: './assets/guild/hall-board.png',
    floor: Object.freeze({x0:28, x1:524, y0:132, y1:312}),
    blocks: Object.freeze([
      [14, 170, 56, 250],   // 좌측 두루마리 통
      [94, 166, 238, 254],  // 중앙 좌측 작전 지도 탁자
      [372, 196, 536, 296], // 우측 하단 황동 저울 수매대 · 상자
    ]),
    hubs: Object.freeze([
      {x:304, y:148}, {x:304, y:232}, {x:304, y:298},
      {x:76,  y:148}, {x:76,  y:216}, {x:76,  y:284},
      {x:172, y:148}, {x:172, y:284},
    ]),
    anchors: Object.freeze([
      [304, 224], [172, 142], [392, 142], [78, 214], [254, 214], [352, 254], [176, 286],
    ]),
    spots: Object.freeze([
      {kind:'pinboard',   stand:{x:172, y:140}, look:{x:172, y:92}},
      {kind:'dailyboard', stand:{x:396, y:140}, look:{x:396, y:92}},
      {kind:'maptable',   stand:{x:254, y:214}, look:{x:166, y:214}},
      {kind:'scales',     stand:{x:356, y:248}, look:{x:430, y:248}},
    ]),
    namedSpots: Object.freeze({
      mapLeft:    {x:78,  y:214, face:'side', flip:false},
      mapRight:   {x:254, y:214, face:'side', flip:true},
      pinboard:   {x:172, y:140, face:'up',   flip:false},
      dailyboard: {x:396, y:140, face:'up',   flip:false},
      scales:     {x:356, y:248, face:'side', flip:false},
    }),
  }),
  training: Object.freeze({
    bg: './assets/guild/hall-training.png',
    floor: Object.freeze({x0:28, x1:524, y0:136, y1:312}),
    blocks: Object.freeze([
      [28, 132, 74, 174],   // 좌측 상단 과녁
      [110, 154, 170, 222], // 상단 짚 목인
      [56, 216, 116, 288],  // 하단 짚 목인
      [488, 210, 538, 300], // 우측 하단 물통 · 수건 상자
    ]),
    hubs: Object.freeze([
      {x:228, y:146}, {x:228, y:236}, {x:228, y:298},
      {x:132, y:298}, {x:368, y:146}, {x:368, y:228}, {x:368, y:298},
    ]),
    anchors: Object.freeze([
      [336, 224], [420, 224], [186, 198], [132, 264], [426, 144], [252, 294],
    ]),
    spots: Object.freeze([
      {kind:'dummies',    stand:{x:186, y:198}, look:{x:140, y:198}},
      {kind:'dummies',    stand:{x:132, y:264}, look:{x:86,  y:264}},
      {kind:'arena',      stand:{x:340, y:224}, look:{x:416, y:224}},
      {kind:'chalkboard', stand:{x:430, y:142}, look:{x:430, y:96}},
    ]),
    namedSpots: Object.freeze({
      dummyTop:    {x:186, y:198, face:'side', flip:true},
      dummyBottom: {x:132, y:264, face:'side', flip:true},
      arenaLeft:   {x:326, y:222, face:'side', flip:false},
      arenaRight:  {x:426, y:222, face:'side', flip:true},
      chalkboard:  {x:430, y:142, face:'up',   flip:false},
    }),
  }),
  press: Object.freeze({
    bg: './assets/guild/hall-press.png',
    floor: Object.freeze({x0:28, x1:524, y0:134, y1:312}),
    blocks: Object.freeze([
      [14, 170, 142, 282],  // 좌측 철제 금고 + ㄱ자 귀환 장부 카운터
      [256, 158, 424, 262], // 중앙 주철 인쇄기 + 교정 책상
      [470, 182, 534, 298], // 우측 3단 신문 가판대 · 묶음
    ]),
    hubs: Object.freeze([
      {x:198, y:146}, {x:198, y:228}, {x:198, y:298},
      {x:446, y:146}, {x:446, y:236}, {x:446, y:298}, {x:340, y:298},
    ]),
    anchors: Object.freeze([
      [198, 224], [156, 232], [242, 214], [450, 240], [116, 142], [350, 294],
    ]),
    spots: Object.freeze([
      {kind:'pressdesk', stand:{x:242, y:216}, look:{x:320, y:216}},
      {kind:'counter',   stand:{x:156, y:232}, look:{x:90,  y:232}},
      {kind:'newsstand', stand:{x:454, y:242}, look:{x:500, y:242}},
    ]),
    namedSpots: Object.freeze({
      counter:   {x:156, y:232, face:'side', flip:true},
      pressdesk: {x:242, y:216, face:'side', flip:false},
      newsstand: {x:454, y:242, face:'side', flip:false},
      bookshelf: {x:116, y:140, face:'up',   flip:false},
    }),
  }),
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function crosses(a, b, [x0, y0, x1, y1]) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - x0], [dx, x1 - a.x], [-dy, a.y - y0], [dy, y1 - a.y]]) {
    if (!p) { if (q <= 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t0 < t1;
}

function insideFloor(spec, pt) {
  const {floor, blocks} = spec;
  if (pt.x < floor.x0 || pt.x > floor.x1 || pt.y < floor.y0 || pt.y > floor.y1) return false;
  return !blocks.some(([x0, y0, x1, y1]) => pt.x > x0 && pt.x < x1 && pt.y > y0 && pt.y < y1);
}

function clearSegment(spec, a, b) {
  return !spec.blocks.some(box => crosses(a, b, box));
}

function buildRoutes(hubs) {
  const out = [];
  const grow = route => {
    if (route.length) out.push(route);
    if (route.length < 3) {
      for (const h of hubs) if (!route.includes(h)) grow([...route, h]);
    }
  };
  grow([]);
  return out;
}

const ROUTES_BY_TAB = Object.fromEntries(
  Object.entries(GUILD_MAP_SPECS).map(([tab, spec]) => [tab, buildRoutes(spec.hubs)])
);

export function guildMapGeo(tab) {
  const key = Object.hasOwn(GUILD_MAP_SPECS, tab) ? tab : 'lounge';
  const spec = GUILD_MAP_SPECS[key];
  const routes = ROUTES_BY_TAB[key];
  const anchors = spec.anchors.map(([x, y]) => ({x, y}));
  const near = (anchor, rand = Math.random) => {
    for (let i = 0; i < 8; i++) {
      const pt = {
        x: clamp(anchor.x + (rand() * 2 - 1) * 18, spec.floor.x0, spec.floor.x1),
        y: clamp(anchor.y + (rand() * 2 - 1) * 10, spec.floor.y0, spec.floor.y1),
      };
      if (insideFloor(spec, pt)) return pt;
    }
    return {x:anchor.x, y:anchor.y};
  };
  const path = (from, to) => {
    const dest = insideFloor(spec, to) ? to : near(anchors[0], () => 0.5);
    if (clearSegment(spec, from, dest)) return [dest];
    let best = null, bestLen = Infinity;
    for (const route of routes) {
      const chain = [from, ...route, dest];
      let ok = true, len = 0;
      for (let i = 0; i < chain.length - 1; i++) {
        if (!clearSegment(spec, chain[i], chain[i + 1])) { ok = false; break; }
        len += Math.hypot(chain[i + 1].x - chain[i].x, chain[i + 1].y - chain[i].y);
      }
      if (ok && len < bestLen) { best = [...route, dest]; bestLen = len; }
    }
    return best || [spec.hubs[0], dest];
  };
  return {
    key:`guild:${key}`,
    tab:key,
    spec,
    anchors,
    near,
    path,
    inside:(pt) => insideFloor(spec, pt),
    depth:y => 30 + Math.round(y),
  };
}

// 나 또는 고정 인물의 길드('guild') 영역 스프라이트 주소를 구한다(10층 전에도 항상 동작).
export function resolveGuildActorSheet(state, name = '') {
  if (!name) {
    const fallback = (typeof state?.player?.yardSprite === 'string' && state.player.yardSprite) || PRESET_URL;
    try {
      const mine = playerZoneLook(state, 'guild');
      if (mine?.on) {
        const url = lookSheetUrl(mine, false) || fallback;
        const leftUrl = lookSheetUrl(mine, true) || undefined;
        return {url, leftUrl, head:29};
      }
      return {url:mine?.fullSrc || fallback, leftUrl:undefined, head:29};
    } catch {
      return {url:fallback, leftUrl:undefined, head:29};
    }
  }
  const sheet = yardSheetOf(name);
  const rawUrl = sheet ? CHAR_BASE + sheet.file : PRESET_URL;
  const head = sheet?.head || 28;
  try {
    const look = npcZoneLook(state, name, 'guild');
    if (look) {
      const full = npcLookFull(name, look);
      const url = lookSheetUrl(full, false) || rawUrl;
      const leftUrl = lookSheetUrl(full, true) || undefined;
      return {url, leftUrl, head, dressed:Boolean(url && url !== rawUrl)};
    }
  } catch {}
  return {url:rawUrl, leftUrl:undefined, head, dressed:false};
}

function sheetInfo(win, url, config) {
  let info = sheetsCache.get(url);
  if (info) return info;
  info = {ready:false, ok:false, layout:'dir5'};
  sheetsCache.set(url, info);
  const ImageCtor = win?.Image || globalThis.Image;
  if (!ImageCtor) return info;
  const img = new ImageCtor();
  img.onload = () => {
    const key = layoutForSize(config?.layouts, img.naturalWidth, img.naturalHeight);
    info.ready = true;
    info.ok = Boolean(key);
    if (key) info.layout = key;
  };
  img.onerror = () => { info.ready = true; info.ok = false; };
  img.src = url;
  return info;
}

function guildSpotSeeker(tab) {
  const spots = GUILD_MAP_SPECS[tab]?.spots || [];
  return person => {
    if (!spots.length || Math.random() < 0.45) return null;
    const near = spots.filter(s => Math.hypot(s.stand.x - person.x, s.stand.y - person.y) <= SPOT_REACH);
    if (!near.length) return null;
    const spot = near[Math.floor(Math.random() * near.length)];
    const lines = GUILD_SPOT_LINES[spot.kind] || ['잠깐 살펴보자.'];
    return {stand:spot.stand, look:spot.look, spot:spot.kind, line:lines[Math.floor(Math.random() * lines.length)]};
  };
}

function popSay(doc, stage, text, person, head = 28, extraClass = '') {
  if (!text || !stage?.isConnected) return;
  const el = doc.createElement('span');
  el.className = 'gate-bubble wd-say guild-say' + (extraClass ? ' ' + extraClass : '');
  el.setAttribute('aria-hidden', 'true');
  el.textContent = text;
  el.style.left = Math.max(76, Math.min(476, Math.round(person.x))) + 'px';
  el.style.top = Math.max(18, Math.round(person.y - head * 2 - 14)) + 'px';
  stage.append(el);
  setTimeout(() => el.remove(), SAY_MS);
}

function popHeart(doc, stage, x, y) {
  if (!stage?.isConnected) return;
  const heart = doc.createElement('span');
  heart.className = 'yard-pet-heart';
  heart.setAttribute('aria-hidden', 'true');
  heart.style.cssText = `position:absolute;left:${Math.round(x - 8)}px;top:${Math.round(y - 16)}px;width:16px;height:16px;z-index:999;pointer-events:none;image-rendering:pixelated;background:url("${HEART_URL}") 0 0/16px 16px no-repeat`;
  stage.append(heart);
  const done = () => heart.remove();
  const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduced && typeof heart.animate === 'function') {
    const run = heart.animate(
      [{transform:'translateY(0)', opacity:1}, {transform:'translateY(-8px)', opacity:1, offset:0.75}, {transform:'translateY(-12px)', opacity:0}],
      {duration:1500, easing:'steps(12,end)', fill:'forwards'},
    );
    run.onfinish = done;
  }
  setTimeout(done, 1700);
}

// 같은 상위 탭 안에서 우측 서브 탭·카드·수량을 바꿀 때 .guild-stage와 걷고 있는 인물 노드를 보존한다.
export function patchGuildSurface(surface, html) {
  const current = surface?.querySelector('.guild-stage[data-guild-stage]');
  if (!current) return false;
  const doc = surface.ownerDocument;
  const template = doc.createElement('template');
  template.innerHTML = html;
  const next = template.content.querySelector('.guild-stage[data-guild-stage]');
  if (!next || next.dataset.guildStage !== current.dataset.guildStage || next.dataset.guildSave !== current.dataset.guildSave) {
    return false;
  }
  const focused = doc.activeElement;
  const focusField = focused && surface.contains(focused) ? focused.dataset?.guildField || focused.dataset?.guildInput || null : null;
  const scroll = surface.scrollTop;
  const listScroll = surface.querySelector('.guild-right-scroll')?.scrollTop ?? 0;
  const boardListScroll = surface.querySelector('.guild-list')?.scrollTop ?? 0;

  // 정적 오버레이(액자 · 설비 배지 · 조명 클래스)만 새 것으로 갱신하고 걷는 인물(.guild-person, .guild-name-tag, .guild-say)은 유지한다.
  for (const attr of [...current.attributes]) {
    if (!next.hasAttribute(attr.name)) current.removeAttribute(attr.name);
  }
  for (const attr of next.attributes) current.setAttribute(attr.name, attr.value);

  for (const staticEl of [...current.querySelectorAll('[data-guild-overlay]')]) staticEl.remove();
  for (const incomingOverlay of [...next.querySelectorAll('[data-guild-overlay]')]) current.append(incomingOverlay);

  const selectedWho = next.dataset.selectedWho || '';
  for (const btn of current.querySelectorAll('.guild-person')) {
    const isSel = (btn.dataset.id || '') === selectedWho;
    btn.classList.toggle('is-selected', isSel);
    btn.setAttribute('aria-pressed', String(isSel));
  }
  for (const nm of current.querySelectorAll('.guild-person-name')) {
    nm.classList.toggle('is-selected', (nm.dataset.forId || '') === selectedWho);
  }

  next.replaceWith(current);
  surface.replaceChildren(template.content);

  const nextScrollBox = surface.querySelector('.guild-right-scroll');
  if (nextScrollBox) nextScrollBox.scrollTop = listScroll;
  const nextBoardList = surface.querySelector('.guild-list');
  if (nextBoardList) nextBoardList.scrollTop = boardListScroll;
  surface.scrollTop = scroll;
  if (focusField) {
    const target = surface.querySelector(`[data-guild-field="${focusField}"], [data-guild-input="${focusField}"]`);
    target?.focus({preventScroll:true});
  }
  return true;
}

// 훈련장 「목인 1합 시연」 연출 트리거: 파티원이 짚 목인 앞에 일렬로 서서 손질/타격 모션과 예상 수치를 띄운다.
export function triggerGuildDummyDemo(doc, simResult) {
  const stage = doc?.querySelector('.guild-stage[data-guild-stage="training"]');
  if (!stage || !simResult) return false;
  demoStates.set(stage, {until:performance.now() + 2500, started:false, simResult});
  return true;
}

// 사진관 552×336 도트 스냅샷 PNG 내보내기 (모델·서버 호출 0, 브라우저 캔버스 즉시 합성).
export async function exportGuildSnapshotPng(doc, state, photo = {}) {
  const win = doc?.defaultView || globalThis;
  const backdrop = SNAPSHOT_BACKDROPS.find(b => b.id === photo.backdrop) || SNAPSHOT_BACKDROPS[0];
  const canvas = doc.createElement('canvas');
  canvas.width = 552;
  canvas.height = 336;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const loadImg = src => new Promise((resolve, reject) => {
    const img = new win.Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

  const bgImg = await loadImg(backdrop.src);
  ctx.drawImage(bgImg, 0, 0, 552, 336);

  const actors = [...(photo.actors || [])].sort((a, b) => (a.y || 0) - (b.y || 0));
  const OCTANT_FACE = [
    {row:0, flip:false}, {row:1, flip:false}, {row:2, flip:false}, {row:3, flip:false},
    {row:4, flip:false}, {row:3, flip:true},  {row:2, flip:true},  {row:1, flip:true},
  ];
  const ANIM_ROW = {idle:0, walk:5, act:10};

  for (const actor of actors) {
    const sheet = resolveGuildActorSheet(state, actor.who || '');
    const dirInfo = OCTANT_FACE[Math.max(0, Math.min(7, Number(actor.dir) | 0))];
    const srcUrl = dirInfo.flip && sheet.leftUrl ? sheet.leftUrl : sheet.url;
    let img;
    try { img = await loadImg(srcUrl); } catch { continue; }
    const row = (ANIM_ROW[actor.anim] ?? 0) + dirInfo.row;
    const col = Math.max(0, Math.min(3, Number(actor.frame) | 0));
    const sx = col * 48, sy = row * 48;
    const dx = Math.round((actor.x || 276) - 48);
    const dy = Math.round((actor.y || 224) - 80);
    ctx.save();
    if (dirInfo.flip) {
      ctx.translate(dx + 96, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, sx, sy, 48, 48, 0, 0, 96, 96);
    } else {
      ctx.drawImage(img, sx, sy, 48, 48, dx, dy, 96, 96);
    }
    ctx.restore();
  }

  const link = doc.createElement('a');
  const safeTitle = String(photo.title || '길드-휴게실-스냅샷').replace(/[\\/:*?"<>|]/gu, '-').trim() || '길드-스냅샷';
  link.download = `${safeTitle}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  return true;
}

function buildStageCast(state, tab, selectedItem = null) {
  const list = [];
  let affinities = null;
  try { affinities = characterAffinities(state); } catch { affinities = null; }
  const playerSheet = resolveGuildActorSheet(state, '');
  list.push({
    id:'__player__',
    who:'',
    label:state?.player?.name || '나',
    roleTag:'player',
    romantic:false,
    spot:'',
    line:'',
    ...playerSheet,
  });

  const raw = tab === 'board' ? guildBriefingCast(state, selectedItem).npcs
    : tab === 'training' ? guildTrainingCast(state).npcs
    : tab === 'press' ? guildPressCast(state).npcs
    : guildLoungeCast(state).npcs;

  for (const item of raw) {
    const sheet = resolveGuildActorSheet(state, item.name);
    const rec = affinities?.get(item.name);
    const romantic = Boolean(rec && !(rec.score < 0) && isRomanticStage(rec.confirmed || rec.stage));
    list.push({
      id:item.name,
      who:item.name,
      label:item.name,
      roleTag:item.roleTag || 'regular',
      romantic,
      spot:item.spot || '',
      line:item.line || '',
      ...sheet,
    });
  }
  return list;
}

function createPersonNode(doc, entry, layout, selectedWho) {
  const scale = layout.displayScale || 2;
  const size = layout.cell * scale;
  const btn = doc.createElement('button');
  btn.type = 'button';
  btn.dataset.act = 'guild-person-pick';
  btn.dataset.id = entry.id;
  const isSel = selectedWho === entry.id;
  btn.className = 'yard-person guild-person is-clickable' + (entry.who ? '' : ' is-player') + (isSel ? ' is-selected' : '');
  btn.title = `${entry.label} · 클릭하여 집중 카드로 보기`;
  btn.setAttribute('aria-label', `${entry.label} 선택`);
  btn.setAttribute('aria-pressed', String(isSel));
  btn.style.cssText = `position:absolute;left:0;top:0;width:${size}px;height:${size}px;border:0;padding:0;margin:0;background-color:transparent;pointer-events:auto;cursor:pointer;image-rendering:pixelated;background-repeat:no-repeat;background-size:${layout.columns * size}px ${layout.rows * size}px`;
  btn.style.backgroundImage = `url("${entry.url}")`;
  return btn;
}

function createNameBadge(doc, entry, isSelected = false) {
  const tag = doc.createElement('span');
  tag.className = 'cat-nest-name guild-person-name' + (isSelected ? ' is-selected' : '');
  tag.dataset.forId = entry.id;
  tag.setAttribute('aria-hidden', 'true');
  tag.textContent = entry.label;
  return tag;
}

function drawGuildPerson(person, el, tag, layout, geo, entry) {
  const scale = layout.displayScale || 2;
  const size = layout.cell * scale;
  const cell = spriteCell(person, layout);
  const ax = (layout.anchor?.x ?? layout.cell / 2) * scale;
  const ay = (layout.anchor?.y ?? layout.cell) * scale;
  const x = Math.round(person.x / 2) * 2;
  const y = Math.round(person.y / 2) * 2;
  const left = Math.round(x - ax) + 'px';
  const top = Math.round(y - ay) + 'px';
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
  const z = String(geo.depth(y));
  if (el.style.zIndex !== z) el.style.zIndex = z;
  const pos = `${-cell.col * size}px ${-cell.row * size}px`;
  if (el.style.backgroundPosition !== pos) el.style.backgroundPosition = pos;
  // 좌우 비대칭 옷(leftUrl)도 머리와 몸은 오른쪽을 보고 구워지므로 왼쪽을 볼 때는 항상 scaleX(-1)로 뒤집는다.
  const flip = cell.flip ? 'scaleX(-1)' : '';
  if (el.style.transform !== flip) el.style.transform = flip;
  const wantImg = `url("${cell.flip && entry.leftUrl ? entry.leftUrl : entry.url}")`;
  if (el.style.backgroundImage !== wantImg) el.style.backgroundImage = wantImg;

  if (tag) {
    const tx = x + 'px';
    const ty = Math.min(322, y + 1) + 'px';
    const tz = String(geo.depth(y) + 120);
    if (tag.style.left !== tx) tag.style.left = tx;
    if (tag.style.top !== ty) tag.style.top = ty;
    if (tag.style.zIndex !== tz) tag.style.zIndex = tz;
  }
}

export function startGuildPeople(doc = globalThis.document, getContext = () => null) {
  if (!doc) return;
  if (loops.has(doc)) return loops.get(doc);
  const win = doc.defaultView || globalThis;
  if (!win.requestAnimationFrame || !win.fetch) return;
  const reduced = win.matchMedia?.('(prefers-reduced-motion: reduce)');

  let config = null, handle = null, previous = null, stopped = false;
  let cast = [], lastState = null, lastBakeVersion = -1, lastGeoKey = null, lastBriefingKey = '';
  const people = new Map(), elements = new Map(), tags = new Map();

  win.fetch(CHAR_BASE + 'characters.json').then(r => r.ok ? r.json() : null).then(json => {
    if (json?.layouts?.dir5) config = json;
  }).catch(() => {});

  const drop = id => {
    elements.get(id)?.remove(); elements.delete(id);
    tags.get(id)?.remove(); tags.delete(id);
  };
  const clearAll = () => {
    for (const p of people.values()) if (p.couple) endCouple(p.couple);
    people.clear();
    for (const id of [...elements.keys()]) drop(id);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    win.cancelAnimationFrame(handle);
    clearAll();
    loops.delete(doc);
  };

  const pickStage = () => {
    if (doc.hidden) return null;
    const stages = [...doc.querySelectorAll('.guild-stage[data-guild-stage]')].filter(el => el.isConnected && !el.closest('[hidden]'));
    if (stages.length <= 1) return stages[0] || null;
    let best = stages[0], bestRank = -Infinity;
    for (const s of stages) {
      const w = s.closest('.play-window');
      const rank = (w?.classList.contains('is-front') ? 1e9 : 0) + (Number(w?.style.zIndex) || 0);
      if (rank > bestRank) { best = s; bestRank = rank; }
    }
    return best;
  };

  const tick = now => {
    if (stopped) return;
    handle = win.requestAnimationFrame(tick);
    if (!config) return;
    const stage = pickStage();
    if (!stage) { previous = null; return; }

    const tab = stage.dataset.guildStage || 'lounge';
    const geo = guildMapGeo(tab);
    const ctx = getContext() || {};
    const state = ctx.state;
    if (!state) return;

    const geoChanged = geo.key !== lastGeoKey;
    const briefingKey = stage.dataset.briefingKey || '';
    const briefingChanged = briefingKey !== lastBriefingKey;
    const bakeVersion = ctx.bakeVersion || 0;
    const stateChanged = state !== lastState || bakeVersion !== lastBakeVersion;

    if (geoChanged) {
      clearAll();
      lastGeoKey = geo.key;
    }

    if (stateChanged || geoChanged || briefingChanged) {
      lastState = state;
      lastBakeVersion = bakeVersion;
      const rawCast = withDerivedCache(() => {
        const selectedBoard = tab === 'board' && typeof ctx.resolveBoardItem === 'function'
          ? ctx.resolveBoardItem()
          : null;
        return buildStageCast(state, tab, selectedBoard);
      });
      cast = rawCast.map(entry => ({...entry, info:sheetInfo(win, entry.url, config)}));
      for (const id of [...people.keys()]) {
        const next = cast.find(e => e.id === id);
        if (!next) {
          if (people.get(id)?.couple) endCouple(people.get(id).couple);
          people.delete(id);
          drop(id);
        } else {
          const el = elements.get(id);
          if (el && (el.dataset.url !== next.url || (el.dataset.leftUrl || '') !== (next.leftUrl || ''))) drop(id);
        }
      }
    }

    const elapsed = previous === null ? 0 : Math.min(50, Math.max(0, now - previous));
    previous = now;
    const still = Boolean(reduced?.matches);
    const selectedWho = stage.dataset.selectedWho || '__player__';
    const demo = demoStates.get(stage);

    // 캐릭터 초기화 및 배치
    cast.forEach((entry, idx) => {
      if (!entry.info.ready || !entry.info.ok) return;
      let person = people.get(entry.id);
      if (!person) {
        person = newPerson(entry.id, now, Math.random, []);
        person.place = geo.tab;
        person.geo = geo.key;
        const named = entry.spot && geo.spec.namedSpots?.[entry.spot];
        if (named) {
          person.x = named.x; person.y = named.y;
          person.face = named.face; person.flip = named.flip;
          person.anchor = idx % geo.anchors.length;
        } else {
          person.anchor = idx % geo.anchors.length;
          const pt = geo.near(geo.anchors[person.anchor]);
          person.x = pt.x; person.y = pt.y;
        }
        person.hold = 900 + idx * 450;
        people.set(entry.id, person);
      }
      // 게시판 탭에서 의뢰 카드를 새로 고르면 대장·짝·수매 담당이 브리핑 자리로 걸어와 도착한 뒤 한마디 건넨다.
      if (briefingChanged && tab === 'board' && entry.spot && geo.spec.namedSpots?.[entry.spot]) {
        const named = geo.spec.namedSpots[entry.spot];
        if (person.couple) endCouple(person.couple);
        const route = geo.path({x:person.x, y:person.y}, {x:named.x, y:named.y})
          .filter(pt => Math.hypot(pt.x - person.x, pt.y - person.y) > 2);
        person.path = route;
        person.mode = route.length ? 'walk' : 'idle';
        if (route.length) {
          Object.assign(person, facingOf(route[0].x - person.x, route[0].y - person.y));
          person.arriveCue = {face:named.face, flip:named.flip, line:entry.line, head:entry.head};
        } else {
          person.arriveCue = null;
          person.face = named.face;
          person.flip = named.flip;
          person.hold = 3200;
          if (entry.line) popSay(doc, stage, entry.line, person, entry.head);
        }
      }
    });
    lastBriefingKey = briefingKey;

    // 훈련장 목인 1합 시연 처리
    if (demo && now < demo.until) {
      if (!demo.started) {
        demo.started = true;
        const rows = demo.simResult.lineup || [];
        rows.forEach((row, i) => {
          const id = row.isPlayer ? '__player__' : row.name;
          const p = people.get(id);
          const entry = cast.find(e => e.id === id);
          if (!p) return;
          if (p.couple) endCouple(p.couple);
          p.path = [];
          p.x = i % 2 === 0 ? 186 : 134;
          p.y = Math.min(296, 186 + i * 32);
          p.face = 'side';
          p.flip = true;
          p.mode = 'act';
          p.frame = 0;
          p.frameMs = 0;
          const tagText = `${row.skillName || '타격'} · ${row.finalDamage || row.damage || 0}`;
          win.setTimeout(() => popSay(doc, stage, tagText, p, entry?.head || 28, 'is-damage'), i * 180);
        });
        if (demo.simResult.activeCombos?.length) {
          const combo = demo.simResult.activeCombos[0];
          const p0 = people.get('__player__');
          if (p0) win.setTimeout(() => popSay(doc, stage, `✦ 합동 「${combo.name}」 +${demo.simResult.comboDamage || 0}`, {x:152, y:166}, 26, 'is-combo'), 520);
        }
      }
    } else if (demo) {
      demoStates.delete(stage);
    }

    // 휴게실 2인 상호작용:
    // 1) 커플 상호작용(나란히 걷기·하트)은 오직 '나'와 실제 연인(연인·약혼자·부부) 사이에서만 허용한다.
    // 2) 비커플 동료끼리는 커플 동작·하트 없이, 집필된 2인 만담(LOUNGE_PAIR_BANTERS)이 있을 때만 제자리에서 안부를 주고받는다.
    if (tab === 'lounge' && !still && cast.length >= 2) {
      for (let i = 0; i < cast.length; i++) {
        for (let j = i + 1; j < cast.length; j++) {
          const ea = cast[i], eb = cast[j];
          const pa = people.get(ea.id), pb = people.get(eb.id);
          if (!pa || !pb) continue;
          const isPlayerRomanticCouple = (!ea.who && eb.romantic) || (!eb.who && ea.romantic);
          if (isPlayerRomanticCouple) {
            if (canCouple(pa, pb)) startCouple(pa, pb, {geo});
            continue;
          }
          if (!ea.who || !eb.who || pa.couple || pb.couple) continue;
          if (pa.mode !== 'idle' || pb.mode !== 'idle' || pa.banterRest > 0 || pb.banterRest > 0) continue;
          if (Math.hypot(pa.x - pb.x, pa.y - pb.y) > BANTER_RANGE) continue;
          const banter = LOUNGE_PAIR_BANTERS.find(b => (b.a === ea.who && b.b === eb.who) || (b.a === eb.who && b.b === ea.who));
          if (!banter) continue;
          pa.banterRest = 55000 + Math.random() * 35000;
          pb.banterRest = 55000 + Math.random() * 35000;
          pa.hold = Math.max(pa.hold || 0, 3200);
          pb.hold = Math.max(pb.hold || 0, 3200);
          Object.assign(pa, facingOf(pb.x - pa.x, pb.y - pa.y));
          Object.assign(pb, facingOf(pa.x - pb.x, pa.y - pb.y));
          const firstPerson = people.get(banter.a), secondPerson = people.get(banter.b);
          const firstEntry = cast.find(e => e.who === banter.a), secondEntry = cast.find(e => e.who === banter.b);
          if (firstPerson) popSay(doc, stage, banter.lineA, firstPerson, firstEntry?.head || 28);
          if (secondPerson && banter.lineB) {
            win.setTimeout(() => {
              if (stage.isConnected) popSay(doc, stage, banter.lineB, secondPerson, secondEntry?.head || 28);
            }, 1350);
          }
          if (typeof ctx.onPairBanter === 'function') ctx.onPairBanter(banter.id);
        }
      }
    }

    // 프레임 진행 & 렌더링
    const animById = new Map(cast.filter(e => e.info.ready && e.info.ok).map(e => [e.id, config.layouts[e.info.layout].animations]));
    const steppedPairs = new Set();
    const seeker = still || (demo && now < demo.until) ? null : guildSpotSeeker(tab);

    for (const entry of cast) {
      if (!entry.info.ready || !entry.info.ok) continue;
      const layout = config.layouts[entry.info.layout] || config.layouts.dir5;
      const person = people.get(entry.id);
      if (!person) continue;
      if (person.banterRest > 0) person.banterRest = Math.max(0, person.banterRest - elapsed);

      if (person.couple && still) endCouple(person.couple);
      if (person.couple) {
        const pair = person.couple;
        if (!steppedPairs.has(pair)) {
          steppedPairs.add(pair);
          stepCouple(pair, elapsed, {animOf:p => animById.get(p.id) || layout.animations, geo});
          for (const cue of pair.cues.splice(0)) {
            popHeart(doc, stage, cue.x, cue.y - 62);
          }
        }
      } else {
        stepPerson(person, elapsed, {geo, anim:layout.animations, pose:null, still, seek:seeker});
        if (person.arriveCue && person.mode !== 'walk' && !person.path.length) {
          const ac = person.arriveCue;
          person.arriveCue = null;
          person.face = ac.face;
          person.flip = ac.flip;
          person.hold = Math.max(person.hold || 0, 3200);
          if (ac.line) popSay(doc, stage, ac.line, person, ac.head);
        }
        if (person.cue) {
          const cue = person.cue;
          person.cue = null;
          if (cue.line) popSay(doc, stage, cue.line, person, entry.head);
        }
      }

      const isSel = selectedWho === entry.id;
      let el = elements.get(entry.id);
      let tag = tags.get(entry.id);
      if (!el || el.parentNode !== stage) {
        el?.remove(); tag?.remove();
        el = createPersonNode(doc, entry, layout, isSel ? entry.id : '');
        el.dataset.url = entry.url;
        if (entry.leftUrl) el.dataset.leftUrl = entry.leftUrl;
        tag = createNameBadge(doc, entry, isSel);
        stage.append(el, tag);
        elements.set(entry.id, el);
        tags.set(entry.id, tag);
      } else {
        if (el.classList.contains('is-selected') !== isSel) {
          el.classList.toggle('is-selected', isSel);
          el.setAttribute('aria-pressed', String(isSel));
        }
        if (tag && tag.classList.contains('is-selected') !== isSel) {
          tag.classList.toggle('is-selected', isSel);
        }
      }
      drawGuildPerson(person, el, tag, layout, geo, entry);
    }
  };

  loops.set(doc, stop);
  handle = win.requestAnimationFrame(tick);
  return stop;
}
