import {playResource} from './play-resources.js';

export const MANA_SLOT_VERSION=1;
export const MANA_PER_EXTRA_SLOT=25;

// Keep the saved MP values (including partial recovery). Slots are a view of that
// same pool, so old inventory, growth, recovery items and saves need no migration.
export function manaSlots(state) {
  const pool=playResource(state,'mp'),maximum=pool.maximum;
  if(maximum===null) return null;
  const capacity=Math.min(maximum,3+Math.floor(maximum/MANA_PER_EXTRA_SLOT));
  const filled=maximum>0?Math.min(capacity,pool.current*capacity/maximum):0;
  return {current:Math.floor(filled),maximum:capacity,filled,mp:pool.current,maxMp:maximum,
    nextAt:maximum>0?(Math.floor(maximum/MANA_PER_EXTRA_SLOT)+1)*MANA_PER_EXTRA_SLOT:1};
}

// An unfinished encounter or staged first round keeps its promised MP rules.
export function usesManaSlots(state) {
  if(state.legacyManaSlots || playResource(state,'mp').maximum===null) return false;
  const floor=state.tower?.activeFloor;
  if(floor>0 && state.place==='tower'+floor && !state.tower.clearedFloors?.includes(floor)) {
    if(!state.tower.combatRules) return false;
    const record=state.tower.combatRules.encounters?.[floor];
    if(record) return record.version===5 && record.manaSlots===MANA_SLOT_VERSION;
    const row=state.pendingReply?.scene?.log?.find(row=>(row.combatHit||row.combatTactic)?.exchange?.floor===floor);
    const exchange=(row?.combatHit||row?.combatTactic)?.exchange;
    if(exchange) return exchange.version===5 && exchange.manaSlots===MANA_SLOT_VERSION;
  }
  return true;
}

// Round at slot boundaries: a 175 MP pool can spend all ten slots, and paying
// one slot always removes exactly one full slot even after partial recovery.
export function manaSlotMpCost(state,count) {
  const slots=manaSlots(state);
  if(!slots || !Number.isInteger(count) || count<1) return 0;
  const {mp,maxMp,current,maximum}=slots;
  if(count>current) return Math.max(mp+1,Math.ceil(count*maxMp/Math.max(1,maximum)));
  const target=Math.max(Math.ceil((current-count)*maxMp/maximum),mp-Math.ceil(count*maxMp/maximum));
  return mp-target;
}

export function manaSlotMpGain(state,count=1) {
  const slots=manaSlots(state);
  if(!slots || !slots.maximum || !Number.isInteger(count) || count<1) return 0;
  const {mp,maxMp,current,maximum}=slots;
  const target=Math.min(maxMp,Math.max(Math.ceil(Math.min(maximum,current+count)*maxMp/maximum),mp+Math.floor(count*maxMp/maximum)));
  return target-mp;
}

export function skillManaPrice(state,{tier=1,mode='standard',cross=false,discount=0,penalty=0}={}) {
  if(!usesManaSlots(state)) return null;
  const stated=Math.min(3,Math.max(1,tier)) + Number(mode==='ability') + Number(cross) + Number(penalty>0);
  // Two old MP-discount points buy at most one slot, never a free skill.
  const saving=Number(discount>=2);
  const baseManaSlots=Math.min(3,stated),count=Math.max(1,Math.min(3,stated-saving));
  return {manaSlots:count,baseManaSlots,slotDiscount:baseManaSlots-count,mpCost:manaSlotMpCost(state,count)};
}

export const skillManaLabel=skill=>skill?.manaSlots!=null?'마나 '+skill.manaSlots+'칸':'MP '+(skill?.mpCost ?? 0);
export function manaShortage(state,skill) {
  return skill?.manaSlots!=null
    ? '마나 '+skill.manaSlots+'칸 필요 (현재 '+manaSlots(state).current+'칸 · 방어 태세로 1칸 회복)'
    : 'MP '+skill.mpCost+' 필요 (현재 MP '+playResource(state,'mp').current+' · 방어 태세로 회복)';
}
