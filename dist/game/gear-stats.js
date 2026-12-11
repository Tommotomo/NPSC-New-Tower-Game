import {STAT_FIELDS} from './stat-fields.js';
import {masterworkGearById} from './specialty-catalog.js';
import {weaponStockById} from './weapon-stock-catalog.js';
import {gearBaseStats} from './gear-base-stats.js';
import {labGearById} from './lab-data.js';
import {companionEquippedMap, isFixedNpcName} from './equipment.js';

const validStatKeys = new Set(STAT_FIELDS.map(f => f.key));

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
  const innate = (masterworkGearById.get(itemId) || weaponStockById.get(itemId) || labGearById.get(itemId))?.baseStats?.[key] ?? gearBaseStats(itemId)?.[key];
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
