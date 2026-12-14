// Generic callers can mutate checkpoints in place. The application opts into
// immutable entries. The cloud mirror and live game may share a verified
// frozen entry, while the checkpoint array itself remains replaceable.
const checkpointCache=new WeakMap();
const sealedValues=new WeakSet();
const uncacheable=Symbol('uncacheable');
function collectValues(value,nodes,seen) {
  if (value===null || ['undefined','string','number','boolean'].includes(typeof value)) return;
  if (typeof value!=='object' || 'toJSON' in value) throw uncacheable;
  if (sealedValues.has(value) || seen.has(value)) return;
  const prototype=Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype!==Object.prototype && prototype!==null) throw uncacheable;
  seen.add(value);
  for (const key of Object.keys(value)) {
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if (!descriptor || !Object.hasOwn(descriptor,'value')) throw uncacheable;
    collectValues(descriptor.value,nodes,seen);
  }
  nodes.push(value);
}
export function sealCheckpoint(value) {
  if (!value || typeof value!=='object') return false;
  if (sealedValues.has(value)) return true;
  const nodes=[];
  try {
    collectValues(value,nodes,new WeakSet());
    for (const node of nodes) Object.freeze(node);
    sealedValues.add(value);
    return true;
  } catch (error) {if (error!==uncacheable) throw error;return false;}
}
function checkpointText(value,immutable) {
  if (!immutable || !value || typeof value!=='object') return JSON.stringify(value);
  if (checkpointCache.has(value)) return checkpointCache.get(value);
  const text=JSON.stringify(value);
  if (sealCheckpoint(value)) checkpointCache.set(value,text);
  return text;
}
export function snapshotCheckpoints(state,{immutableCheckpoints=false}={}) {
  return Array.isArray(state.turnCheckpoints) ? state.turnCheckpoints.map(value=>checkpointText(value,immutableCheckpoints)) : null;
}

// The server retains the unchanged checkpoint prefix; no history is discarded.
export function snapshotHead(state,options) {
  const fields = new Map();
  for (const [key,value] of Object.entries(state)) {
    if (['log','turnCheckpoints','revision','updatedAt'].includes(key)) continue;
    const text = JSON.stringify(value);
    if (text !== undefined) fields.set(key,text);
  }
  // The cloud path only needs an equality token for the unchanged prefix.
  // Don't pin a second serialized copy of every historical checkpoint.
  const checkpoints=options?.immutableCheckpoints && Array.isArray(state.turnCheckpoints)
    ? state.turnCheckpoints.map(entry=>sealCheckpoint(entry) ? entry : JSON.stringify(entry))
    : snapshotCheckpoints(state,options);
  return {fields,checkpoints};
}

const serialized=entry=>typeof entry==='string' ? entry : JSON.stringify(entry);
const sameCheckpoint=(a,b)=>a===b || serialized(a)===serialized(b);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function leafChanges(before,after,path,changes) {
  if (JSON.stringify(before)===JSON.stringify(after)) return;
  if (object(before) && object(after) && path.length<5) {
    for (const key of Object.keys(before)) if (!Object.hasOwn(after,key)) changes.push({path:[...path,key],remove:true});
    for (const [key,value] of Object.entries(after)) leafChanges(before[key],value,[...path,key],changes);
  } else changes.push({path,value:after});
}

export function diffHead(before,after,{nested=false}={}) {
  const set = Object.create(null), remove = [];
  const paths = [];
  for (const [key,text] of after.fields) if (before.fields.get(key)!==text) {
    const next=JSON.parse(text),old=before.fields.has(key) ? JSON.parse(before.fields.get(key)) : undefined;
    if (nested && object(old) && object(next)) {
      const changes=[];
      leafChanges(old,next,[key],changes);
      if (JSON.stringify(changes).length<text.length) {paths.push(...changes);continue;}
    }
    set[key]=next;
  }
  for (const key of before.fields.keys()) if (!after.fields.has(key)) remove.push(key);
  let checkpointFrom = null, checkpoints = [];
  if (after.checkpoints===null) {
    if (before.checkpoints!==null) remove.push('turnCheckpoints');
  } else {
    const old=before.checkpoints || [],next=after.checkpoints;
    let first=0;
    while (first<old.length && first<next.length && sameCheckpoint(old[first],next[first])) first++;
    if (before.checkpoints===null || first!==old.length || first!==next.length) {
      checkpointFrom=first;checkpoints=next.slice(first).map(value=>typeof value==='string' ? JSON.parse(value) : value);
    }
  }
  return {p_set:set,p_remove:remove,p_checkpoint_from:checkpointFrom,p_checkpoints:checkpoints,...(nested ? {p_paths:paths} : {})};
}
