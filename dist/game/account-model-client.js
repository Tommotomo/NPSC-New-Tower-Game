import {createModelClient} from './model-client.js';
import {scopedAccountStorage} from './account-storage.js';

export function createAccountModelClient({owner,onChange,history,storage=globalThis.localStorage,factory=createModelClient}={}) {
  let scope,client;
  function current() {
    const next=owner();
    if (!client || next!==scope) {
      client?.cancelGeneration('pagehide');
      scope=next;
      client=factory({localFallback:true,history,storage:scopedAccountStorage(storage,next),
        onChange:status=>{if (owner()===next) onChange(status);}});
    }
    return client;
  }
  return new Proxy({}, {get(_target,key){const value=current()[key];return typeof value==='function' ? value.bind(current()) : value;}});
}
