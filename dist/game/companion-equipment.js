import {
  EQUIPMENT_SLOTS,
  cleanupCompanionEquipped,
  companionEquippedMap,
  equipmentHolders,
  isFixedNpcName,
  pickEquipmentSlot,
  playerFallbackWeaponId,
  slotKind,
  totalEquippedCount,
} from './equipment.js';
import {companionEquipmentBonuses} from './gear-stats.js';
import {characterAffinities} from './affinity.js';
import {companionPerkProfile} from './affinity-perks.js';
import {travellingParty} from './party.js';
import {clampCompanionHealth} from './party-health.js';
import {npcGrowthPower, npcProgress} from './npc-progression.js';
import {companionGrowthPlan} from './companion-growth.js';
import {STAT_FIELDS} from './stat-fields.js';

export const COMPANION_EQUIP_MIN_AFFINITY = 60;

export function companionEquipEligibility(state, name, affinitiesMap = null) {
  const fixed = isFixedNpcName(name) && name !== state?.player?.name;
  const travelling = fixed && travellingParty(state).includes(name);
  const map = fixed ? companionEquippedMap(state, name) : null;
  const equippedCount = map ? Object.values(map).filter(Boolean).length : 0;
  if (!fixed) {
    return {
      name,
      fixed: false,
      travelling: false,
      trusted: false,
      isNegative: false,
      score: 0,
      minScore: COMPANION_EQUIP_MIN_AFFINITY,
      scoreLabel: '신뢰',
      stage: '',
      canEquip: false,
      canUnequip: false,
      equippedCount: 0,
      reason: '고정 인물에게만 장비를 장착시켜 줄 수 있어.',
    };
  }
  const affinities = affinitiesMap || characterAffinities(state);
  const perk = companionPerkProfile(state, name, affinities);
  const isTrust = perk.trust !== undefined;
  const scoreLabel = isTrust ? '신뢰' : '호감도';
  const score = perk.effectiveScore;
  const trusted = !perk.isNegative && score >= COMPANION_EQUIP_MIN_AFFINITY;
  const canEquip = travelling && trusted;
  const canUnequip = equippedCount > 0;
  const reason = !travelling
    ? '파티로 동행 중일 때만 새 장비를 장착시켜 줄 수 있어.'
    : perk.isNegative
      ? '관계가 악화되어 새 장비를 맡길 수 없어.'
      : !trusted
        ? `친구 단계 이상(${scoreLabel} ${COMPANION_EQUIP_MIN_AFFINITY}+)이 되어야 장비를 맡길 수 있어 (현재 ${score}/${COMPANION_EQUIP_MIN_AFFINITY}).`
        : '';
  return {
    name,
    fixed: true,
    travelling,
    trusted,
    isNegative: perk.isNegative,
    score,
    minScore: COMPANION_EQUIP_MIN_AFFINITY,
    scoreLabel,
    stage: perk.stage || '',
    canEquip,
    canUnequip,
    equippedCount,
    reason,
  };
}

export function companionEquippedSlots(state, name, bag, careerWeapon = null) {
  const map = companionEquippedMap(state, name);
  const fallbackId = playerFallbackWeaponId(state, bag, careerWeapon);
  return EQUIPMENT_SLOTS.map(([id, label]) => {
    const kind = slotKind(id);
    const candidates = bag.filter(item => item.wearSlot === kind);
    const wornId = map && Object.hasOwn(map, id) ? map[id] : null;
    const item = wornId ? candidates.find(entry => entry.id === wornId) || null : null;
    return {id, label, kind, item, candidates, person: name, playerFallbackId: fallbackId};
  });
}

export function companionCombatEffectSummary(state, name) {
  const bonuses = companionEquipmentBonuses(state, name);
  const statParts = STAT_FIELDS
    .filter(({key}) => bonuses[key] > 0)
    .map(({key, label}) => `${label} +${bonuses[key]}`);
  const statCodeParts = STAT_FIELDS
    .filter(({key}) => bonuses[key] > 0)
    .map(({key}) => `${key} +${bonuses[key]}`);
  const plan = companionGrowthPlan(name);
  const power = npcGrowthPower(state, name);
  const eq = power.equip || {attack: 0, otherOff: 0, WIS: 0, VIT: 0, role: 0, DEX: 0, LUK: 0};
  const progress = npcProgress(state, name);
  const baseStats = progress?.stats || {};
  const baseSpeed = (baseStats.DEX ?? 10) + Math.floor((baseStats.LUK ?? 10) / 2);
  const effSpeed = (baseStats.DEX ?? 10) + (bonuses.DEX || 0) + Math.floor(((baseStats.LUK ?? 10) + (bonuses.LUK || 0)) / 2);
  const speedAdd = Math.max(0, effSpeed - baseSpeed);

  const maxHpAdd = 3 * (eq.VIT || 0);
  const dmgPctAdd = 2 * (eq.attack || 0);
  const flatDmg = power.flatDamage || 0;
  const armorAdd = power.armor || 0;
  const healPctAdd = 2 * (eq.WIS || 0);
  const flatHeal = power.flatHeal || 0;
  const rolePctAdd = Math.floor((eq.role || 0) / 2);
  const roleRallyAdd = (eq.role || 0) / 100;
  const roleGaugeAdd = 2 * (eq.role || 0);

  const effects = [];
  if (maxHpAdd > 0) effects.push(`최대 HP +${maxHpAdd}`);
  if (dmgPctAdd > 0 || flatDmg > 0) {
    const bits = [dmgPctAdd > 0 && `+${dmgPctAdd}%`, flatDmg > 0 && `직접 +${flatDmg}`].filter(Boolean).join(' · ');
    effects.push(`공격 피해 ${bits}`);
  }
  if (armorAdd > 0) effects.push(`피격 방어 +${armorAdd}`);
  if (healPctAdd > 0 || flatHeal > 0) {
    const bits = [healPctAdd > 0 && `+${healPctAdd}%`, flatHeal > 0 && `+${flatHeal}`].filter(Boolean).join(' · ');
    effects.push(`회복 ${bits}`);
  }
  if (rolePctAdd > 0) effects.push(`역할 효과 +${rolePctAdd}%p`);
  if (speedAdd > 0) effects.push(`행동 속도 +${speedAdd}`);

  return {
    bonuses,
    statSummary: statParts.join(' · '),
    statCodeSummary: statCodeParts.join(' · '),
    effects,
    effectsSummary: effects.join(' · '),
    plan,
    maxHpAdd,
    dmgPctAdd,
    flatDmg,
    armorAdd,
    healPctAdd,
    flatHeal,
    rolePctAdd,
    roleRallyAdd,
    roleGaugeAdd,
    speedAdd,
    effSpeed,
    baseSpeed,
  };
}

export function companionEquipmentRoster(state, bag, careerWeapon = null, affinitiesMap = null) {
  const affinities = affinitiesMap || characterAffinities(state);
  const names = new Set();
  for (const name of travellingParty(state)) {
    if (isFixedNpcName(name) && name !== state?.player?.name) names.add(name);
  }
  const stored = state?.field?.companionEquipped;
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    for (const [name, map] of Object.entries(stored)) {
      if (isFixedNpcName(name) && name !== state?.player?.name && map && Object.values(map).some(Boolean)) {
        names.add(name);
      }
    }
  }
  return [...names].map(name => {
    const eligibility = companionEquipEligibility(state, name, affinities);
    const slots = companionEquippedSlots(state, name, bag, careerWeapon);
    const summary = companionCombatEffectSummary(state, name);
    return {
      name,
      ...eligibility,
      slots,
      summary,
    };
  });
}

export function changeCompanionEquipment(state, person, bag, careerWeapon, type, id, requestedSlot) {
  if (!isFixedNpcName(person) || person === state.player?.name) {
    throw Error('고정 인물에게만 장비를 장착하거나 해제할 수 있어.');
  }
  if (type !== 'equip' && type !== 'unequip') {
    throw Error('장비 장착 또는 해제를 선택해 줘.');
  }
  const eligibility = companionEquipEligibility(state, person);
  if (type === 'equip' && !eligibility.canEquip) {
    throw Error(eligibility.reason || '지금은 이 인물에게 장비를 장착시켜 줄 수 없어.');
  }
  const view = companionEquippedSlots(state, person, bag, careerWeapon);
  const slot = pickEquipmentSlot(view, id, type, requestedSlot);
  if (!slot) throw Error(requestedSlot ? '그 칸에는 끼울 수 없는 장비야.' : '가방에 있는 착용 가능한 장비를 선택해 줘.');
  const selected = slot.candidates.find(item => item.id === id);
  const alreadyWorn = slot.item?.id === id;
  if (type === 'unequip' && !alreadyWorn) throw Error(`${person}이(가) 현재 장착 중인 장비만 해제할 수 있어.`);
  if (type === 'equip' && alreadyWorn) throw Error(`${person}이(가) 이미 장착 중인 장비야.`);
  if (type === 'equip' && slot.kind === 'stone') {
    const other = view.find(s => s.kind === 'stone' && s.id !== slot.id && s.item?.id === id);
    if (other) throw Error(`같은 마력석은 한 사람의 한 칸에만 끼울 수 있어. ${person}의 ${other.label}에서 먼저 빼 줘.`);
  }
  if (type === 'equip') {
    const fallbackId = slot.playerFallbackId || null;
    const used = totalEquippedCount(state, id, {playerFallbackWeaponId: fallbackId});
    if (used >= selected.quantity) {
      const holders = equipmentHolders(state, id, {playerFallbackWeaponId: fallbackId});
      const who = holders.map(h => (h.owner || '등반자') + '(' + h.label + ')').join('·');
      throw Error('가방에 남은 여분이 없어. ' + (who ? who + '에서 먼저 해제해 줘.' : '먼저 해제해 줘.'));
    }
    state.field.companionEquipped ??= {};
    state.field.companionEquipped[person] ??= {};
    state.field.companionEquipped[person][slot.id] = id;
  } else {
    if (state.field.companionEquipped?.[person]) {
      delete state.field.companionEquipped[person][slot.id];
      cleanupCompanionEquipped(state);
    }
  }
  clampCompanionHealth(state);
  return `${person} · ${slot.label} ${type === 'equip' ? '장착' : '해제'} · ${selected.name}`;
}
