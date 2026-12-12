import {MANA_STONE_SLOTS,MANA_STONE_SUBCATEGORY,isManaStoneId} from './mana-stones.js';
import {castCanon} from './cast-canon-data.js';

export const EQUIPMENT_SLOTS = Object.freeze([
  Object.freeze(['weapon','무기']),
  Object.freeze(['accessory','액세서리']),
  Object.freeze(['armor','방어구']),
  ...MANA_STONE_SLOTS,
]);

const slots = EQUIPMENT_SLOTS;
const slotLabels = new Map(slots);
const FIXED_NPC_NAMES = new Set(castCanon.map(person => person.name));

// 마력석 칸은 둘이지만 받는 장비의 종류는 같다.
export const slotKind = slot => /^stone\d$/.test(slot) ? 'stone' : slot;
export const isStoneSlot = slot => slotKind(slot) === 'stone';
export const slotLabel = slot => slotLabels.get(slot) || slot;
export const isFixedNpcName = name => typeof name === 'string' && FIXED_NPC_NAMES.has(name);

// 무기 아이템의 세부 카테고리(예: 수정구, 한손검, 장검, 지팡이)를 돌려준다.
// 도감에 명시된 weaponType을 우선 쓰고, 장면에서 얻은 동적 무기는 이름·설명에서 판별한다.
const WEAPON_TYPE_HINTS = Object.freeze([
  ['철제 프라이팬', /철제\s*프라이팬|프라이팬/u, true],
  ['치유 지팡이', /치유\s*지팡이/u, true],
  ['마력 건틀릿', /마력\s*건틀릿/u, true],
  ['투척 단검', /투척\s*단검|비수/u, true],
  ['투척 약병', /투척\s*약병/u, true],
  ['마력 수정', /마력\s*수정/u, true],
  ['마법 류트', /마법\s*류트|류트/u, true],
  ['마법 카드', /마법\s*카드/u, true],
  ['전투인형', /전투\s*인형/u, true],
  ['전투망치', /전투\s*망치|워해머/u, true],
  ['양손망치', /양손\s*망치|대망치/u, true],
  ['양손도끼', /양손\s*도끼|양날\s*도끼|배틀액스/u, true],
  ['한손도끼', /한손\s*도끼|손도끼/u, true],
  ['쌍단검', /쌍단검/u, true],
  ['한손검', /한손검|직검/u, true],
  ['장검', /장검|롱소드/u, true],
  ['대검', /대검|양손검|클레이모어/u, true],
  ['단검', /단검|대거/u, true],
  ['레이피어', /레이피어|세검/u, true],
  ['세이버', /세이버|사브르/u, true],
  ['장창', /장창|할버드|랜스/u, true],
  ['단궁', /단궁|숏보우/u, true],
  ['장궁', /장궁|롱보우/u, true],
  ['중석궁', /중석궁/u, true],
  ['손쇠뇌', /손쇠뇌/u, true],
  ['석궁', /석궁|쇠뇌/u, true],
  ['지팡이', /지팡이|스태프/u, true],
  ['마법봉', /마법봉|완드/u, true],
  ['수정구', /수정구|보주/u, true],
  ['마도서', /마도서|그리모어/u, true],
  ['소환서', /소환서/u, true],
  ['사슬낫', /사슬낫/u, true],
  ['건틀릿', /건틀릿|너클/u, true],
  ['톤파', /톤파/u, true],
  ['철퇴', /철퇴|메이스|모닝스타/u, true],
  ['곤봉', /곤봉|몽둥이/u, true],
  ['식칼', /식칼/u, true],
  ['도끼', /도끼/u, true],
  ['망치', /망치/u, true],
  ['활', /활$|활\b/u, false],
  ['창', /창$|창\b|삼지창/u, false],
  ['낫', /대낫|낫$|낫\b/u, false],
  ['봉', /장봉|철봉|목봉|봉$/u, false],
  ['검', /검$|도$/u, false],
]);

export function wearSlot(item) {
  if (item?.category !== '장비') return null;
  if (item.kind && /재료|보강재|부재|부속|제작|보수|등껍질 가공/.test(item.usage || '')) return null;
  if (item.subcategory === '무기') return 'weapon';
  if (item.subcategory === '방어구') return 'armor';
  if (['장신구·부적','아티팩트'].includes(item.subcategory)) return 'accessory';
  // 마력석 칸에는 도감에 있는 마력석만 끼운다. 장면에서 생긴 이름만 같은 돌은 능력치가 없다.
  if (item.subcategory === MANA_STONE_SUBCATEGORY) return isManaStoneId(item.id) ? 'stone' : null;
  // 장면에서 얻은 장비에 세부 무기명(예: 소환서, 수정구)이 subcategory로 직접 들어온 경우도 무기로 착용한다.
  if (typeof item.subcategory === 'string' && WEAPON_TYPE_HINTS.some(([, pattern]) => pattern.test(item.subcategory.trim()))) {
    return 'weapon';
  }
  return null;
}

export function weaponTypeLabel(item) {
  if (!item) return '';
  if (typeof item.weaponType === 'string' && item.weaponType.trim()) return item.weaponType.trim();
  const isWeapon = item.wearSlot === 'weapon' || wearSlot(item) === 'weapon' || item.subcategory === '무기';
  if (!isWeapon) return '';
  const name = String(item.name || '').trim();
  for (const [label, pattern] of WEAPON_TYPE_HINTS) {
    if (pattern.test(name)) return label;
  }
  const desc = String(item.description || '').trim();
  for (const [label, pattern, allowDesc] of WEAPON_TYPE_HINTS) {
    if (allowDesc && pattern.test(desc)) return label;
  }
  return '';
}

export function itemSubcategoryLabel(item, baseSubcategory = '') {
  const sub = baseSubcategory || item?.subcategory || item?.category || '';
  const weaponType = weaponTypeLabel(item);
  if (!weaponType) return sub;
  if (!sub || sub === weaponType) return weaponType;
  return `${sub} · ${weaponType}`;
}

export function companionEquippedMap(state, name) {
  const all = state?.field?.companionEquipped;
  if (!all || typeof all !== 'object' || Array.isArray(all) || !isFixedNpcName(name) || !Object.hasOwn(all, name)) return null;
  const map = all[name];
  return map && typeof map === 'object' && !Array.isArray(map) ? map : null;
}

export function allCompanionEquippedEntries(state) {
  const all = state?.field?.companionEquipped;
  if (!all || typeof all !== 'object' || Array.isArray(all)) return [];
  const entries = [];
  for (const [person, map] of Object.entries(all)) {
    if (!isFixedNpcName(person) || !map || typeof map !== 'object' || Array.isArray(map)) continue;
    for (const [slot, id] of Object.entries(map)) {
      if (id && slotLabels.has(slot)) entries.push({person, slot, label: slotLabels.get(slot), id});
    }
  }
  return entries;
}

export function companionEquippedCount(state, id) {
  if (!id) return 0;
  let count = 0;
  for (const entry of allCompanionEquippedEntries(state)) {
    if (entry.id === id) count++;
  }
  return count;
}

export function equipmentHolders(state, id, {playerFallbackWeaponId = null} = {}) {
  if (!id) return [];
  const holders = [];
  const saved = state?.field?.equipped;
  for (const [slot, worn] of Object.entries(saved || {})) {
    if (worn === id && slotLabels.has(slot)) holders.push({owner: null, slot, label: slotLabels.get(slot)});
  }
  if (playerFallbackWeaponId && playerFallbackWeaponId === id && (!saved || !Object.hasOwn(saved, 'weapon'))) {
    holders.push({owner: null, slot: 'weapon', label: slotLabels.get('weapon')});
  }
  for (const entry of allCompanionEquippedEntries(state)) {
    if (entry.id === id) holders.push({owner: entry.person, slot: entry.slot, label: entry.label});
  }
  return holders;
}

export function totalEquippedCount(state, id, options) {
  return equipmentHolders(state, id, options).length;
}

export function spareEquipmentCount(state, id, owned, options) {
  return Math.max(0, (Number(owned) || 0) - totalEquippedCount(state, id, options));
}

function ownedQuantityForValidation(state, id) {
  if (!id) return 0;
  const fixed = state?.items?.[id];
  if (Number.isSafeInteger(fixed) && fixed > 0) return fixed;
  const dynamic = state?.field?.dynamicItems?.find(item => item.id === id);
  return Number.isSafeInteger(dynamic?.quantity) && dynamic.quantity > 0 ? dynamic.quantity : 0;
}

function validSlotMap(saved, findItem) {
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
  // 같은 마력석 한 점을 두 칸에 동시에 끼울 수 없다.
  const stones = Object.entries(saved).filter(([slot,id]) => isStoneSlot(slot) && id).map(([,id]) => id);
  if (new Set(stones).size !== stones.length) return false;
  return Object.entries(saved).every(([slot,id]) => slots.some(([key])=>key === slot)
    && (id === null || (typeof id === 'string' && wearSlot(findItem(id)) === slotKind(slot))));
}

export function validEquipment(state, findItem) {
  const saved = state.field.equipped;
  if (saved !== undefined && !validSlotMap(saved, findItem)) return false;
  const companions = state.field.companionEquipped;
  if (companions === undefined) return true;
  if (!companions || typeof companions !== 'object' || Array.isArray(companions)) return false;
  const usage = new Map();
  const track = id => {
    if (!id) return true;
    const next = (usage.get(id) || 0) + 1;
    usage.set(id, next);
    return next <= ownedQuantityForValidation(state, id);
  };
  for (const id of Object.values(saved || {})) {
    if (!track(id)) return false;
  }
  for (const [person, map] of Object.entries(companions)) {
    if (!isFixedNpcName(person) || person === state.player?.name) return false;
    if (!validSlotMap(map, findItem)) return false;
    for (const id of Object.values(map)) {
      if (!track(id)) return false;
    }
  }
  return true;
}

export function cleanupCompanionEquipped(state) {
  const all = state?.field?.companionEquipped;
  if (!all || typeof all !== 'object' || Array.isArray(all)) return;
  for (const [person, map] of Object.entries(all)) {
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      delete all[person];
      continue;
    }
    for (const [slot, id] of Object.entries(map)) {
      if (!id) delete map[slot];
    }
    if (!Object.keys(map).length) delete all[person];
  }
  if (!Object.keys(all).length) delete state.field.companionEquipped;
}

// 아이템 수량이 줄거나 착용 가능 부위가 바뀌었을 때 초과 장착분을 정리한다.
export function pruneExcessEquipped(state, id, remainingQty = 0, allowedKind = undefined) {
  if (!id || !state?.field) return;
  const qty = Math.max(0, Number(remainingQty) || 0);
  if (allowedKind !== undefined) {
    for (const [slot, worn] of Object.entries(state.field.equipped || {})) {
      if (worn === id && slotKind(slot) !== allowedKind) state.field.equipped[slot] = null;
    }
    for (const map of Object.values(state.field.companionEquipped || {})) {
      if (!map || typeof map !== 'object') continue;
      for (const [slot, worn] of Object.entries(map)) {
        if (worn === id && slotKind(slot) !== allowedKind) delete map[slot];
      }
    }
    cleanupCompanionEquipped(state);
  }
  if (qty <= 0) {
    for (const [slot, worn] of Object.entries(state.field.equipped || {})) {
      if (worn === id) state.field.equipped[slot] = null;
    }
    for (const map of Object.values(state.field.companionEquipped || {})) {
      if (!map || typeof map !== 'object') continue;
      for (const [slot, worn] of Object.entries(map)) {
        if (worn === id) delete map[slot];
      }
    }
    cleanupCompanionEquipped(state);
    return;
  }
  let excess = totalEquippedCount(state, id) - qty;
  if (excess <= 0) return;
  const all = state.field.companionEquipped;
  if (all && typeof all === 'object') {
    for (const person of Object.keys(all).reverse()) {
      const map = all[person];
      if (!map || typeof map !== 'object') continue;
      for (const slot of Object.keys(map).reverse()) {
        if (map[slot] === id && excess > 0) {
          delete map[slot];
          excess--;
        }
      }
    }
    cleanupCompanionEquipped(state);
  }
  if (excess > 0 && state.field.equipped) {
    for (const [slot, worn] of Object.entries(state.field.equipped)) {
      if (worn === id && excess > 0) {
        state.field.equipped[slot] = null;
        excess--;
      }
    }
  }
}

export function playerFallbackWeaponId(state, bag, careerWeapon) {
  const saved = state?.field?.equipped;
  if (!careerWeapon || (saved && Object.hasOwn(saved, 'weapon'))) return null;
  const found = bag.find(item => item.wearSlot === 'weapon' && item.name === careerWeapon
    && companionEquippedCount(state, item.id) < item.quantity);
  return found?.id || null;
}

export function equippedSlots(state, bag, careerWeapon) {
  const saved = state.field.equipped;
  const fallbackId = playerFallbackWeaponId(state, bag, careerWeapon);
  return slots.map(([id,label])=>{
    const kind = slotKind(id);
    const candidates = bag.filter(item=>item.wearSlot === kind);
    const item = saved && Object.hasOwn(saved,id)
      ? candidates.find(entry=>entry.id === saved[id])
      : id === 'weapon' && fallbackId && candidates.find(entry=>entry.id === fallbackId);
    return {id,label,kind,item:item || null,candidates,playerFallbackId:fallbackId};
  });
}

// 등반자 장비가 끼워진 칸들. 마력석이 아닌 장비는 한 칸에만 놓인다.
export function slotsHolding(state, id) {
  return Object.entries(state.field?.equipped || {}).filter(([,worn]) => worn === id).map(([slot]) => slot);
}

export function pickEquipmentSlot(view, id, type, requested) {
  const fitting = view.filter(s=>s.candidates.some(item=>item.id === id));
  if (!fitting.length) return null;
  if (requested) return fitting.find(s=>s.id === requested) || null;
  if (type === 'unequip') return fitting.find(s=>s.item?.id === id) || fitting[0];
  if (fitting.length === 1) return fitting[0];
  // 마력석: 이미 끼운 칸이 있으면 그 칸, 아니면 첫 빈 칸, 모두 차 있으면 첫 칸을 교체한다.
  return fitting.find(s=>s.item?.id === id) || fitting.find(s=>!s.item) || fitting[0];
}

export function changeEquipment(state, view, type, id, requestedSlot) {
  const slot = pickEquipmentSlot(view, id, type, requestedSlot);
  if (!slot) throw Error(requestedSlot ? '그 칸에는 끼울 수 없는 장비야.' : '가방에 있는 착용 가능한 장비를 선택해 줘.');
  const selected = slot.candidates.find(item=>item.id === id);
  const alreadyWorn = slot.item?.id === id;
  if (type === 'unequip' && !alreadyWorn) throw Error('현재 장착 중인 장비만 해제할 수 있어.');
  if (type === 'equip' && alreadyWorn) throw Error('이미 장착 중인 장비야.');
  if (type === 'equip' && slot.kind === 'stone') {
    const other = view.find(s=>s.kind === 'stone' && s.id !== slot.id && s.item?.id === id);
    if (other) throw Error('같은 마력석은 한 칸에만 끼울 수 있어. '+other.label+'에서 먼저 빼 줘.');
  }
  if (type === 'equip') {
    const fallbackId = view[0]?.playerFallbackId || null;
    const used = totalEquippedCount(state, id, {playerFallbackWeaponId: fallbackId});
    if (used >= selected.quantity) {
      const holders = equipmentHolders(state, id, {playerFallbackWeaponId: fallbackId});
      const who = holders.map(h => (h.owner || '등반자') + '(' + h.label + ')').join('·');
      throw Error('가방에 남은 여분이 없어. ' + (who ? who + '에서 먼저 해제해 줘.' : '먼저 해제해 줘.'));
    }
  }
  state.field.equipped ??= {};
  state.field.equipped[slot.id] = type === 'equip' ? id : null;
  return slot.label+' '+(type === 'equip' ? '장착' : '해제')+' · '+selected.name;
}
