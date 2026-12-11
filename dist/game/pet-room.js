// 멍냥이 방 꾸미기(8슬롯 · 소품 장만·배치) 상태 조회와 변경.
// 턴과 게임 시간을 쓰지 않으며, 탑 밖(0층과 도시)에서 자유롭게 꾸밀 수 있다.
import {
  DEFAULT_OWNED_PET_PROPS,
  PET_COZY_TIERS,
  PET_ROOM_ACCENTS,
  PET_ROOM_PROPS,
  PET_ROOM_SLOTS,
  PET_ROOM_WALLPAPERS,
  accentById,
  defaultPlacedFor,
  defaultThemeFor,
  initialPetRoom,
  petPropById,
  petRoomCozy,
  petRoomPlaced,
  petRoomTheme,
  wallpaperById,
} from './pet-room-data.js';
import {yardBlock} from './yard.js';
import {josa} from './cats.js';

export {PET_COZY_TIERS, PET_ROOM_ACCENTS, PET_ROOM_PROPS, PET_ROOM_SLOTS, PET_ROOM_WALLPAPERS, petPropById, petRoomCozy, petRoomPlaced, petRoomTheme} from './pet-room-data.js';

function ensurePetRoom(state) {
  const yard = state?.tower?.yard;
  if (!yard || typeof yard !== 'object') return null;
  if (!yard.petRoom || typeof yard.petRoom !== 'object') yard.petRoom = initialPetRoom();
  const pr = yard.petRoom;
  if (!Array.isArray(pr.owned)) pr.owned = [...DEFAULT_OWNED_PET_PROPS];
  if (!pr.placed || typeof pr.placed !== 'object') pr.placed = {cat: defaultPlacedFor('cat'), dog: defaultPlacedFor('dog')};
  for (const sp of ['cat', 'dog']) {
    if (!pr.placed[sp] || typeof pr.placed[sp] !== 'object') pr.placed[sp] = defaultPlacedFor(sp);
  }
  return pr;
}

function pushYardLog(state, text) {
  const y = state?.tower?.yard;
  if (!y || !Array.isArray(y.log)) return;
  y.log.unshift(String(text).slice(0, 240));
  if (y.log.length > 20) y.log.length = 20;
}

function materialCount(state, material) {
  if (!material) return 0;
  let total = 0;
  for (const id of material.ids) total += Math.max(0, state?.items?.[id] || 0);
  return total;
}

function consumeMaterial(state, material) {
  if (!material) return true;
  if (materialCount(state, material) < material.qty) return false;
  let need = material.qty;
  for (const id of material.ids) {
    if (need <= 0) break;
    const have = Math.max(0, state.items?.[id] || 0);
    if (!have) continue;
    const take = Math.min(have, need);
    state.items[id] = have - take;
    if (state.items[id] <= 0) delete state.items[id];
    need -= take;
  }
  return need <= 0;
}

function bossCleared(state, floor) {
  return Boolean(state?.tower?.clearedFloors?.some(f => Number(f) >= floor));
}

export function petRoomOwnedSet(state) {
  const set = new Set(DEFAULT_OWNED_PET_PROPS);
  for (const id of state?.tower?.yard?.petRoom?.owned || []) {
    if (petPropById.has(id)) set.add(id);
  }
  for (const prop of PET_ROOM_PROPS) {
    if (prop.bossFloor != null && bossCleared(state, prop.bossFloor)) set.add(prop.id);
  }
  return set;
}

export function propCostLabel(prop) {
  if (!prop) return '';
  if (prop.defaultOwned) return '기본 보유';
  if (prop.bossFloor != null) return prop.bossFloor + '층 보스 격퇴 (무료)';
  const parts = [];
  if (prop.material) parts.push(`${prop.material.label} ${prop.material.qty}`);
  if (prop.coins > 0) parts.push(`동화 ${prop.coins}닢`);
  return parts.join(' · ') || '무료';
}

export function petRoomDecorCheck(state, propId) {
  const block = yardBlock(state);
  if (block) return {ok: false, reason: block};
  const prop = petPropById.get(propId);
  if (!prop) return {ok: false, reason: '알 수 없는 방 소품이야.'};
  const owned = petRoomOwnedSet(state);
  if (owned.has(prop.id)) return {ok: true, owned: true};
  if (prop.bossFloor != null) {
    return {ok: false, owned: false, reason: `${prop.bossFloor}층 구역 보스를 격퇴하면 무료로 열려.`};
  }
  const coins = state?.field?.coins ?? 0;
  if (prop.coins > 0 && coins < prop.coins) {
    return {ok: false, owned: false, reason: `동화 ${prop.coins}닢이 필요해 (보유 ${coins}닢).`};
  }
  if (prop.material && materialCount(state, prop.material) < prop.material.qty) {
    return {ok: false, owned: false, reason: `${prop.material.label} ${prop.material.qty}개가 필요해 (보유 ${materialCount(state, prop.material)}개).`};
  }
  return {ok: true, owned: false};
}

// 소품을 장만(미보유 시)하고 해당 슬롯에 배치한다. 이미 배치된 소품을 다시 누르면 자리를 비운다.
export function togglePetRoomProp(state, propId) {
  const check = petRoomDecorCheck(state, propId);
  if (!check.ok) return check;
  const prop = petPropById.get(propId);
  const pr = ensurePetRoom(state);
  if (!pr) return {ok: false, reason: '뒤뜰이 아직 열리지 않았어.'};

  let purchased = false;
  if (!check.owned) {
    if (prop.material && !consumeMaterial(state, prop.material)) {
      return {ok: false, reason: `${prop.material.label}이 부족해.`};
    }
    if (prop.coins > 0) state.field.coins = Math.max(0, (state.field.coins ?? 0) - prop.coins);
    if (!pr.owned.includes(prop.id)) pr.owned.push(prop.id);
    purchased = true;
  } else if (prop.bossFloor != null && !pr.owned.includes(prop.id)) {
    pr.owned.push(prop.id);
  }

  const placedMap = pr.placed[prop.species];
  const currentlyPlaced = placedMap[prop.slot] === prop.id;
  if (!purchased && currentlyPlaced) {
    placedMap[prop.slot] = null;
    if (state.field) state.field.revision++;
    const cozy = petRoomCozy(state, prop.species);
    const slotLabel = PET_ROOM_SLOTS[prop.species].find(s => s.id === prop.slot)?.label || '자리';
    const note = `${slotLabel}에서 ${josa(prop.name, '을', '를')} 치웠다 · 포근함 ${cozy.score}/${cozy.max}`;
    pushYardLog(state, note);
    return {ok: true, action: 'remove', placed: false, prop, cozy, note};
  }

  placedMap[prop.slot] = prop.id;
  if (state.field) state.field.revision++;
  const cozy = petRoomCozy(state, prop.species);
  const roomName = prop.species === 'dog' ? '강아지 방' : '고양이 방';
  const note = purchased
    ? `${roomName}에 ${josa(prop.name, '을', '를')} 장만해 놓았다 · 포근함 ${cozy.score}/${cozy.max}`
    : `${roomName}에 ${josa(prop.name, '을', '를')} 배치했다 · 포근함 ${cozy.score}/${cozy.max}`;
  pushYardLog(state, note);
  return {ok: true, action: 'place', placed: true, purchased, prop, cozy, note};
}

// 고양이 방 · 강아지 방 각각의 벽지와 포인트 가구 컬러를 무료로 즉시 변경한다.
export function setPetRoomTheme(state, species, {wallpaper, accent} = {}) {
  const sp = species === 'dog' ? 'dog' : 'cat';
  const block = yardBlock(state);
  if (block) return {ok: false, reason: block};
  const pr = ensurePetRoom(state);
  if (!pr) return {ok: false, reason: '뒤뜰이 아직 열리지 않았어.'};
  if (wallpaper !== undefined && !wallpaperById.has(wallpaper)) return {ok: false, reason: '알 수 없는 벽지 색상이야.'};
  if (accent !== undefined && !accentById.has(accent)) return {ok: false, reason: '알 수 없는 가구 색상이야.'};
  if (wallpaper === undefined && accent === undefined) return {ok: false, reason: '바꿀 색상을 골라 줘.'};

  if (!pr.theme || typeof pr.theme !== 'object') {
    pr.theme = {cat: defaultThemeFor(), dog: defaultThemeFor()};
  }
  const cur = {...defaultThemeFor(), ...(pr.theme[sp] || {})};
  const next = {
    wallpaper: wallpaper ?? cur.wallpaper,
    accent: accent ?? cur.accent,
  };
  pr.theme[sp] = next;
  if (state.field) state.field.revision++;
  const roomName = sp === 'dog' ? '강아지 방' : '고양이 방';
  const parts = [];
  if (wallpaper !== undefined) parts.push(`벽지 ${wallpaperById.get(next.wallpaper).label}`);
  if (accent !== undefined) parts.push(`포인트 가구 ${accentById.get(next.accent).label}`);
  const note = `${roomName} 분위기 변경 · ${parts.join(' / ')}`;
  pushYardLog(state, note);
  return {ok: true, species: sp, theme: next, note};
}

export function petRoomDecorView(state, species = 'cat') {
  const sp = species === 'dog' ? 'dog' : 'cat';
  const owned = petRoomOwnedSet(state);
  const placed = petRoomPlaced(state, sp);
  const cozy = petRoomCozy(state, sp);
  const theme = petRoomTheme(state, sp);
  const blocked = yardBlock(state);
  const slots = PET_ROOM_SLOTS[sp].map(slot => {
    const placedId = placed[slot.id] || null;
    const items = PET_ROOM_PROPS.filter(p => p.species === sp && p.slot === slot.id).map(prop => {
      const isOwned = owned.has(prop.id);
      const isPlaced = placedId === prop.id;
      const check = petRoomDecorCheck(state, prop.id);
      const haveMat = prop.material ? materialCount(state, prop.material) : 0;
      return {
        ...prop,
        desc: prop.note,
        owned: isOwned,
        placed: isPlaced,
        costLabel: propCostLabel(prop),
        haveMaterial: haveMat,
        ok: check.ok,
        canAct: check.ok,
        reason: check.ok ? '' : check.reason,
      };
    });
    const placedItem = items.find(i => i.placed) || null;
    return {...slot, placedId, placedItem, placed: placedItem, items};
  });
  const placedCount = slots.filter(s => s.placedItem).length;
  return {
    species: sp, cozy, theme, blocked, slots, placedCount, slotCount: slots.length,
    tiers: PET_COZY_TIERS, wallpapers: PET_ROOM_WALLPAPERS, accents: PET_ROOM_ACCENTS,
  };
}
