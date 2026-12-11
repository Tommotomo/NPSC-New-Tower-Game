// Small optional metadata for gains that have no main-journal receipt (e.g. harvests).
// Never rewrite quantities, names, descriptions, or historical receipts.
function quantities(state) {
  return new Map([...Object.entries(state.items || {}),
    ...(state.field?.dynamicItems || []).map(i=>[i.id,i.quantity])]);
}
export function validInventoryAcquisitions(value) {
  return value===undefined || (value && typeof value==='object' && !Array.isArray(value)
    && Object.keys(value).length<=10000 && Object.entries(value).every(([id,n])=>id.length>0 && id.length<=200 && Number.isSafeInteger(n) && n>0));
}
export function recordInventoryAcquisitions(before,next,{historyChanged=false}={}) {
  if(historyChanged || before.id!==next.id || next.turn<before.turn || next.log.length<before.log.length) return;
  const previous=quantities(before),current=quantities(next);
  const gains=[...current].filter(([id,qty])=>qty>(previous.get(id) || 0));
  if(!gains.length) return;
  const saved=validInventoryAcquisitions(next.field.inventoryAcquired) ? next.field.inventoryAcquired || {} : {};
  const order=Math.max(0,...Object.values(saved))+1;
  if(!Number.isSafeInteger(order)) return;
  next.field.inventoryAcquired=Object.fromEntries([
    ...Object.entries(saved).filter(([id])=>current.get(id)>0),
    ...gains.map(([id])=>[id,order]),
  ]);
}
