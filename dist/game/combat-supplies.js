import {fieldView} from './field-kit.js';
import {itemRecovery,companionHealAmount} from './item-recovery.js';
import {activeCombatTarget,combatRecoveryAction} from './expedition-combat.js';
import {derivedView} from './derived-cache.js';
import {usesLegacyCombatRules} from './combat-rules.js';
import {OD1_ITEMS} from './outer-dungeon-data.js';
import {outerCombatSite} from './outer-dungeon-state.js';

export function combatRecoveryItems(state) {
  // A waiting reply only locks the bag. Reuse the render's field view when nothing waits.
  const unlocked=state.pendingReply==null ? state : {...state,pendingReply:undefined};
  const outer = outerCombatSite(state);
  return fieldView(unlocked).bag.flatMap(item=>{
    if (!item.consumable || item.action!=='use' || !(item.quantity>0)) return [];
    const effect=outer && item.id===OD1_ITEMS.pouch.id ? {resource:'breath',amount:OD1_ITEMS.pouch.breath} : itemRecovery(item,true);
    const amount=effect?.amount ?? companionHealAmount(item,true);
    if (!(amount>0)) return [];
    return [{id:item.id,name:item.name,resource:effect?.resource ?? 'hp',amount,dynamic:item.dynamic===true,quantity:item.quantity}];
  });
}

export function combatSupplyActions(state) {
  if (usesLegacyCombatRules(state) || !activeCombatTarget(state)) return [];
  // The reader, action cards and composer request the same previews.
  return derivedView(state,'combat-supplies',()=>combatRecoveryItems(state)
    .map(item=>combatRecoveryAction(state,item)).filter(Boolean));
}

export function validCombatSupplyReceipt(state,scene) {
  const row=scene.log.find(line=>line.combatTactic?.kind==='item');
  if (!row) return true;
  const supplied=row.combatTactic.item;
  const actual=combatRecoveryItems(state).find(item=>item.id===supplied?.id);
  return Boolean(actual && ['id','name','resource','amount'].every(key=>actual[key]===supplied[key]) &&
    actual.dynamic===(supplied.dynamic===true));
}
