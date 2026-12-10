const storageError=()=>Object.assign(Error('로그인 상태를 저장하지 못했어. 브라우저의 사이트 데이터 허용 설정을 확인해 줘.'),{code:'auth_storage_unavailable'});
function browserStorage(name) {try{return globalThis[name];}catch{return null;}}

// The preference is shared by this browser. Session-only credentials stay in
// sessionStorage, including the PKCE verifier needed after Google's redirect.
export function createAccountSessionStorage(key,{persistent=browserStorage('localStorage'),session=browserStorage('sessionStorage')}={}) {
  const preference=key+':remember-login';
  const own=name=>name===key || name?.startsWith(key+'-');
  const keys=storage=>Array.from({length:storage?.length || 0},(_,i)=>storage.key(i)).filter(own);
  const entries=storage=>keys(storage).map(name=>[name,storage.getItem(name)]);
  const remember=()=>{try{return persistent?.getItem(preference)!=='false';}catch{return true;}};
  const selected=()=>remember() ? persistent : session;
  function requireStorage(storage) {if(!storage)throw storageError();return storage;}
  function restore(storage,values) {
    const kept=new Set(values.map(([name])=>name));
    for(const [name,value] of values)if(storage.getItem(name)!==value)storage.setItem(name,value);
    for(const name of keys(storage))if(!kept.has(name))storage.removeItem(name);
  }
  const api={
    get rememberLogin(){return remember();},
    getItem(name) {try{return selected()?.getItem(name) ?? null;}catch{throw storageError();}},
    setItem(name,value) {
      try {
        const target=requireStorage(selected());target.setItem(name,value);
        (target===persistent ? session : persistent)?.removeItem(name);
      } catch {throw storageError();}
    },
    removeItem(name) {
      try {persistent?.removeItem(name);session?.removeItem(name);}catch{throw storageError();}
    },
    hasSession(userId) {
      try{return Boolean(userId && JSON.parse(api.getItem(key) || 'null')?.user?.id===userId);}catch{return false;}
    },
    setRememberLogin(value) {
      const enabled=Boolean(value),old=remember();
      if(enabled===old)return;
      let source,target,sourceValues,targetValues,oldPreference;
      try {
        requireStorage(persistent);requireStorage(session);
        source=old ? persistent : session;target=enabled ? persistent : session;
        sourceValues=entries(source);targetValues=entries(target);oldPreference=persistent.getItem(preference);
        // Copy before deleting so a quota error cannot discard the active login.
        for(const [name,data] of sourceValues)target.setItem(name,data);
        const kept=new Set(sourceValues.map(([name])=>name));
        for(const name of keys(target))if(!kept.has(name))target.removeItem(name);
        for(const [name] of sourceValues)source.removeItem(name);
        persistent.setItem(preference,String(enabled));
      } catch {
        if(sourceValues && targetValues) {
          try {restore(source,sourceValues);restore(target,targetValues);
            if(oldPreference===null)persistent.removeItem(preference);else persistent.setItem(preference,oldPreference);
          } catch { /* Report failure; never claim that the setting was saved. */ }
        }
        throw storageError();
      }
    },
    clear() {for(const name of new Set([...keys(persistent),...keys(session)]))api.removeItem(name);},
  };
  return api;
}
