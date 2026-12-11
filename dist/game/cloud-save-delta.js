// Compare serialized values, not object identity: callers may mutate nested data.
// The server retains the unchanged checkpoint prefix; no history is discarded.
export function snapshotHead(state) {
  const fields = new Map();
  for (const [key,value] of Object.entries(state)) {
    if (['log','turnCheckpoints','revision','updatedAt'].includes(key)) continue;
    const text = JSON.stringify(value);
    if (text !== undefined) fields.set(key,text);
  }
  return {fields,checkpoints:Array.isArray(state.turnCheckpoints) ? state.turnCheckpoints.map(value=>JSON.stringify(value)) : null};
}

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
    while (first<old.length && first<next.length && old[first]===next[first]) first++;
    if (before.checkpoints===null || first!==old.length || first!==next.length) {
      checkpointFrom=first;checkpoints=next.slice(first).map(text=>JSON.parse(text));
    }
  }
  return {p_set:set,p_remove:remove,p_checkpoint_from:checkpointFrom,p_checkpoints:checkpoints,...(nested ? {p_paths:paths} : {})};
}
