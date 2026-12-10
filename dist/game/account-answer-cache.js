import {createAnswerCache} from './answer-cache.js';
import {scopedAccountStorage} from './account-storage.js';
export function createAccountAnswerCache(owner,storage=()=>globalThis.sessionStorage) {
  const caches=new Map();
  function current(){const id=owner();if(!caches.has(id))caches.set(id,createAnswerCache(()=>scopedAccountStorage(storage(),id)));return caches.get(id);}
  return {read:(...args)=>current().read(...args),apply:(...args)=>current().apply(...args),clear:(...args)=>current().clear(...args)};
}
