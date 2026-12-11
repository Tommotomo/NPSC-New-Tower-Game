import {playResource} from './play-resources.js';
import {manaSlots,manaSlotMpGain,usesManaSlots} from './mana-slots.js';

export const MANA_RECOVERY_VERSION=1;

// Keep authored strengths and saved inventory intact. Recovery is converted only
// when a consumable is used; growth, costs and old receipts remain raw MP.
export const manaRecoverySlots=amount=>amount>0 ? amount>=12 ? 3 : amount>=8 ? 2 : 1 : 0;
export const kitchenManaSlots=percent=>percent>0 ? Math.min(3,Math.ceil(percent/20)) : 0;

export function usesManaRecoverySlots(state) {
  if(state.legacyManaRecovery || !usesManaSlots(state)) return false;
  const entry=state.pendingReply?.scene?.log?.find(row=>row.combatHit||row.combatTactic);
  const exchange=(entry?.combatHit||entry?.combatTactic)?.exchange;
  return !exchange || exchange.manaRecovery===MANA_RECOVERY_VERSION;
}

export function manaRecovery(state,amount,{percent=false}={}) {
  const pool=playResource(state,'mp');
  const raw=percent ? (pool.maximum===null ? 0 : Math.max(1,Math.round(pool.maximum*amount/100))) : amount;
  if(!usesManaRecoverySlots(state)) {
    const gain=pool.maximum===null ? 0 : Math.max(0,Math.min(raw,pool.maximum-pool.current));
    return {gain,slots:null,slotGain:null,label:'MP '+(percent ? amount+'%' : amount),gainedLabel:'MP '+gain};
  }
  const slots=percent ? kitchenManaSlots(amount) : manaRecoverySlots(amount);
  const poolSlots=manaSlots(state),slotGain=Math.min(slots,poolSlots.maximum-poolSlots.current);
  return {gain:manaSlotMpGain(state,slots),slots,slotGain,label:'마나 '+slots+'칸',gainedLabel:'마나 '+slotGain+'칸'};
}

// These are view-only descriptions. Never overwrite a stored RP item or its
// explicit raw-MP effect; receipt validation must still see its original amount.
export function manaRecoveryDescription(state,description) {
  if(!usesManaRecoverySlots(state) || !description) return description || '';
  return description
    .replace(/MP를 최대치의 (\d+)%만큼/gu,(_,amount)=>'마나 '+kitchenManaSlots(Number(amount))+'칸을')
    .replace(/(?:MP|마력)(?:을|를)?\s*([1-9]\d{0,3})(?:을|를|만큼)?\s*회복/gu,(_,amount)=>'마나 '+manaRecoverySlots(Number(amount))+'칸 회복')
    .replace('전투 라운드가 끝날 때마다 MP +2','전투 3라운드마다 마나 1칸 회복');
}
