import {STAT_FIELDS} from './stat-fields.js';
import {masterworkGearById} from './specialty-catalog.js';
import {weaponStockById} from './weapon-stock-catalog.js';
import {gearBaseStats} from './gear-base-stats.js';
import {labGearById} from './lab-data.js';
import {companionEquippedMap, isFixedNpcName} from './equipment.js';

const validStatKeys = new Set(STAT_FIELDS.map(f => f.key));
export const MAX_CUSTOM_ITEM_STAT = 30;

export function validCustomItemStats(stats) {
  if (stats === undefined) return true;
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return false;
  return Object.entries(stats).every(([k, v]) =>
    validStatKeys.has(k) && Number.isInteger(v) && v >= 1 && v <= MAX_CUSTOM_ITEM_STAT
  );
}

export function parseCustomItemStats(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw Error('추가 능력치 형식을 확인해 줘.');
  }
  const next = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!validStatKeys.has(key)) throw Error('알 수 없는 능력치 항목이야.');
    if (value === '' || value === null || value === undefined) continue;
    const num = typeof value === 'number' ? value : Number(String(value).trim());
    if (!Number.isInteger(num) || num < 0 || num > MAX_CUSTOM_ITEM_STAT) {
      throw Error(`추가 능력치는 0부터 ${MAX_CUSTOM_ITEM_STAT} 사이의 정수로 입력해 줘.`);
    }
    if (num > 0) next[key] = num;
  }
  return Object.keys(next).length ? next : null;
}

export function sameCustomItemStats(a, b) {
  const left = a && typeof a === 'object' ? a : {};
  const right = b && typeof b === 'object' ? b : {};
  return STAT_FIELDS.every(({key}) => (left[key] || 0) === (right[key] || 0));
}

export function canEditDynamicItemStats(item) {
  return Boolean(item?.dynamic && item.wearSlot && item.wearSlot !== 'stone');
}

export function ownsItem(state, id) {
  if (!id) return false;
  if ((state?.items?.[id] || 0) > 0) return true;
  return Boolean(state?.field?.dynamicItems?.some(item => item.id === id && item.quantity > 0));
}

export function wearStatMultiplier(wear = 0) {
  const level = Math.floor(Number(wear) || 0);
  if (level >= 3) return 0;
  if (level === 2) return 0.5;
  return 1;
}

export function itemGearStat(state, itemId, key) {
  if (!itemId || !validStatKeys.has(key) || !ownsItem(state, itemId)) return 0;
  const mult = wearStatMultiplier(state?.tower?.npcTrail?.wear?.[itemId]);
  if (mult <= 0) return 0;
  let itemTotal = 0;
  const dynItem = state?.field?.dynamicItems?.find(item => item.id === itemId && item.quantity > 0);
  const innate = (masterworkGearById.get(itemId) || weaponStockById.get(itemId) || labGearById.get(itemId))?.baseStats?.[key]
    ?? gearBaseStats(itemId)?.[key]
    ?? dynItem?.customStats?.[key];
  if (Number.isInteger(innate) && innate > 0) itemTotal += innate;
  const bonus = state?.field?.enhancements?.[itemId]?.stats?.[key];
  if (Number.isInteger(bonus) && bonus > 0) itemTotal += bonus;
  return itemTotal > 0 ? Math.floor(itemTotal * mult) : 0;
}

export function equippedMapStatBonus(state, equippedMap, key) {
  if (!equippedMap || !validStatKeys.has(key)) return 0;
  let total = 0;
  const seen = new Set();
  for (const itemId of Object.values(equippedMap)) {
    if (!itemId || seen.has(itemId)) continue;
    seen.add(itemId);
    total += itemGearStat(state, itemId, key);
  }
  return total;
}

export function companionEquipmentStatBonus(state, name, key) {
  if (!isFixedNpcName(name) || name === state?.player?.name) return 0;
  return equippedMapStatBonus(state, companionEquippedMap(state, name), key);
}

export function companionEquipmentBonuses(state, name) {
  const out = {};
  for (const {key} of STAT_FIELDS) out[key] = companionEquipmentStatBonus(state, name, key);
  return out;
}

export function companionEquipmentHpBonus(state, name) {
  return 3 * companionEquipmentStatBonus(state, name, 'VIT');
}

export function hasCompanionEquipment(state, name) {
  const map = companionEquippedMap(state, name);
  return Boolean(map && Object.values(map).some(Boolean));
}
