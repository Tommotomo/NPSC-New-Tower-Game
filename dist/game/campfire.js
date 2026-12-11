import {changePlayResource, playResource} from './play-resources.js';
import {changeCompanionHp, injuredCompanions} from './party-health.js';
import {restPlan} from './world-clock.js';
import {manaSlots,manaSlotMpGain,usesManaSlots} from './mana-slots.js';

export const CAMPFIRE_PLAYER_RATE_PER_HOUR = 0.1;
export const CAMPFIRE_COMPANION_RATE_PER_HOUR = 0.05;
export const CAMPFIRE_MAX_EFFECTIVE_HOURS = 8;
export const CAMPFIRE_MANA_SLOTS_PER_HOUR = 1;

function plannedGain(current, maximum, rate) {
  if (maximum === null || !Number.isInteger(maximum) || maximum <= 0 || current >= maximum || rate <= 0) return 0;
  const missing = maximum - current;
  const raw = Math.max(1, Math.round(maximum * rate));
  return Math.min(missing, raw);
}

export function campfireRestPreview(state, command) {
  const plan = restPlan(state, command);
  const hours = plan.minutes / 60;
  const effectiveHours = Math.min(CAMPFIRE_MAX_EFFECTIVE_HOURS, Math.max(0, hours));
  const playerRate = effectiveHours * CAMPFIRE_PLAYER_RATE_PER_HOUR;
  const companionRate = effectiveHours * CAMPFIRE_COMPANION_RATE_PER_HOUR;

  const hp = playResource(state, 'hp');
  const mp = playResource(state, 'mp');
  const hpGain = plannedGain(hp.current, hp.maximum, playerRate);
  const slots=usesManaSlots(state) ? manaSlots(state) : null;
  // Only completed hours restore slots. The existing partial MP charge remains.
  const slotGain=slots ? Math.min(slots.maximum-slots.current,Math.floor(effectiveHours)*CAMPFIRE_MANA_SLOTS_PER_HOUR) : 0;
  const mpGain = slots ? manaSlotMpGain(state,slotGain) : plannedGain(mp.current, mp.maximum, playerRate);

  const companions = injuredCompanions(state).map(({name, current, maximum}) => {
    const gain = plannedGain(current, maximum, companionRate);
    return {name, current, maximum, gain, after: current + gain};
  }).filter(entry => entry.gain > 0);

  return {
    plan,
    minutes: plan.minutes,
    hours,
    effectiveHours,
    capped: hours > CAMPFIRE_MAX_EFFECTIVE_HOURS,
    playerPercent: Math.round(playerRate * 100),
    companionPercent: Math.round(companionRate * 100),
    mana:slots ? {current:slots.current,maximum:slots.maximum,gain:slotGain,after:slots.current+slotGain} : null,
    hp: {
      current: hp.current,
      maximum: hp.maximum,
      gain: hpGain,
      after: hp.maximum !== null ? hp.current + hpGain : hp.current,
    },
    mp: {
      current: mp.current,
      maximum: mp.maximum,
      gain: mpGain,
      after: mp.maximum !== null ? mp.current + mpGain : mp.current,
    },
    companions,
    hasRecovery: hpGain > 0 || mpGain > 0 || companions.length > 0,
  };
}

export function applyCampfireRest(state, command) {
  const preview = campfireRestPreview(state, command);
  const hpGain = preview.hp.gain > 0 ? changePlayResource(state, 'hp', preview.hp.gain) : 0;
  const mpGain = preview.mp.gain > 0 ? changePlayResource(state, 'mp', preview.mp.gain) : 0;
  const healedCompanions = [];
  for (const comp of preview.companions) {
    if (comp.gain <= 0) continue;
    const amount = changeCompanionHp(state, comp.name, comp.gain);
    if (amount > 0) healedCompanions.push({name: comp.name, amount, current: comp.current + amount, maximum: comp.maximum});
  }
  const notes = [];
  if (hpGain > 0) notes.push(`HP +${hpGain}`);
  if (mpGain > 0) notes.push(preview.mana ? `마나 +${preview.mana.gain}칸` : `MP +${mpGain}`);
  if (healedCompanions.length) {
    notes.push(`동료 회복 (${healedCompanions.map(c => `${c.name} +${c.amount}`).join(', ')})`);
  }
  return {
    ...preview,
    hpGain,
    mpGain,
    healedCompanions,
    notes,
    summary: notes.join(' · '),
    hasRecovery: hpGain > 0 || mpGain > 0 || healedCompanions.length > 0,
  };
}
