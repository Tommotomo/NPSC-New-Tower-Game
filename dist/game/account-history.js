import {createModelRequestHistory} from './model-request-history.js';
import {scopedAccountStorage} from './account-storage.js';

export function createAccountHistory({owner,storage,onChange=()=>{}}) {
  const histories=new Map();
  function current() {
    const id=owner();
    if (!histories.has(id)) histories.set(id,createModelRequestHistory({storage:()=>scopedAccountStorage(storage(),id),onChange:()=>{if(owner()===id)onChange();}}));
    return histories.get(id);
  }
  return new Proxy({}, {get(_target,key){const value=current()[key];return typeof value==='function' ? value.bind(current()) : value;}});
}
