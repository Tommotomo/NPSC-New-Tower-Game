import {loadGame, listGames, selectGame, saveGame, readLegacyGame, restoreRecord, validateRecord, validateUI} from './engine.js';
import {exportGameBackup, importGameBackup} from './save-backup.js';
import {gameplayBackupKey,needsGameplayBackup,originalGameplayBackup} from './gameplay-backup.js';
import {snapshotCheckpoints} from './cloud-save-delta.js';
import {
  bindWorldScope,
  extractWorldFootprint,
  scopeForObject,
  setActiveWorldScope,
  syncWorldFootprint,
} from './account-world.js';

const DB='npsc:tower:chronicle';
const USED='npsc:tower:chronicle:used';
const LEGACY_ACTIVE='npsc:tower:training:active';
const LEGACY_PREFIX='npsc:tower:training:save:';
const PAGE_SIZE=48;
const conflict=()=>Error('다른 탭에서 모험을 저장했어. 새로고침하면 최신 기록에서 이어져.');
const damaged=()=>Error('이 등반 기록의 원문을 읽을 수 없어. 저장된 기록은 보관돼 있어.');
const summary=s=>({id:s.id,name:s.player.name,place:s.place,turn:s.turn,updatedAt:s.updatedAt});
const storedSummary=s=>({...summary(s),...(s.field?.worldFootprint ? {worldFootprint:s.field.worldFootprint} : {})});
const order=(a,b)=>b.updatedAt.localeCompare(a.updatedAt);
const pageRange=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});
function ioError(error) {
  if (error?.name==='QuotaExceededError' || error?.cause?.name==='QuotaExceededError') return Object.assign(Error('기기 저장 공간이 가득 찼어. 이전 기록은 보존됐어. 기록 관리에서 JSON 백업을 내려받고 불필요한 슬롯을 삭제해 줘.'),{code:'storage_quota',detail:'원인: 브라우저 저장 용량 초과 (QuotaExceededError)',cause:error});
  if (error instanceof DOMException) return Object.assign(Error('기기 저장소를 열거나 기록하지 못했어. 브라우저의 저장 권한을 확인한 뒤 다시 시도해 줘.'),{detail:`원인: 브라우저 저장소 접근 오류 (${error.name})`});
  return error;
}
function saveError(error,state) {
  const failure=ioError(error);
  if (failure.code==='storage_quota') failure.recoveryBackup=exportGameBackup(state);
  return failure;
}
function deleteLegacy(id,expectedRevision) {
  const storage=globalThis.localStorage;
  if (!storage) return;
  const raw=storage.getItem(LEGACY_PREFIX+id);
  if (raw===null) return;
  if (expectedRevision!==undefined && readLegacyGame(id).revision!==expectedRevision) throw conflict();
  const wasActive=storage.getItem(LEGACY_ACTIVE)===id;
  if (wasActive) storage.removeItem(LEGACY_ACTIVE);
  try {storage.removeItem(LEGACY_PREFIX+id);}
  catch (error) {
    if (wasActive) try {storage.setItem(LEGACY_ACTIVE,id);} catch { /* The slot still exists in the list. */ }
    throw error;
  }
  scopeForObject(storage, storage, 'npsc:tower:world-footprints:v1').delete(id);
}
async function transaction(db,stores,mode,work) {
  const tx=db.transaction(stores,mode);
  const done=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error || Error('저장이 중단됐어. 다시 시도해 줘.'));
  });
  done.catch(()=>{}); // A failing request and its transaction notify separately.
  try {
    const value=await work(tx);
    await done;
    return value;
  } catch (error) {
    try {tx.abort();} catch { /* Request failure may have already aborted. */ }
    await done.catch(()=>{});
    throw ioError(error);
  }
}
const now=()=>globalThis.performance?.now() ?? Date.now();
const recordStores=['slots','pages','checkpoints'];
const writeStores=[...recordStores,'summaries','prefs'];
async function storedParts(tx,id) {
  return Promise.all([
    request(tx.objectStore('slots').get(id)),request(tx.objectStore('pages').getAll(pageRange(id))),
    request(tx.objectStore('checkpoints').getAll(pageRange(id))),
  ]);
}
function assembleRecord(id,[record,pages,checkpoints]) {
  if (!record) return null;
  if (record.state.id!==id || pages.length!==Math.ceil(record.count/PAGE_SIZE) ||
      record.checkpointCount!==null && (!Number.isSafeInteger(record.checkpointCount) || record.checkpointCount<0) ||
      checkpoints.length!==(record.checkpointCount ?? 0)) throw damaged();
  const log=[];
  for (const [index,page] of pages.entries()) {
    const size=Math.min(PAGE_SIZE,record.count-log.length);
    if (page.slot!==id || page.index!==index || !Array.isArray(page.entries) || page.entries.length!==size) throw damaged();
    log.push(...page.entries);
  }
  const entries=checkpoints.map((entry,index)=>{
    if (entry.slot!==id || entry.index!==index) throw damaged();
    return entry.entry;
  });
  return {...record.state,log,...(record.checkpointCount===null ? {} : {turnCheckpoints:entries})};
}
async function readRecord(db,id,{remember=()=>{},onMetrics=()=>{},immutableCheckpoints=false}={}) {
  const started=now(),parts=await transaction(db,recordStores,'readonly',tx=>storedParts(tx,id)),read=now();
  const raw=assembleRecord(id,parts),assembled=now();
  if (!raw) return null;
  // Restoring old gameplay may compact checkpoints. Compare future saves with
  // the exact disk values, not the upgraded in-memory values.
  const checkpoints=snapshotCheckpoints(raw),snapshotted=now();
  const state=restoreRecord(raw,{mutableLogStart:(parts[0].sealed || 0)*PAGE_SIZE}),restored=now();
  // Seal only after legacy migrations have finished; their exact disk snapshot
  // remains the comparison baseline for the first upgraded save.
  if (immutableCheckpoints) snapshotCheckpoints(state,{immutableCheckpoints});
  const finished=now();
  remember(state,{revision:state.revision,checkpoints});
  onMetrics(Object.freeze({source:'local',read:read-started,assemble:assembled-read,snapshot:snapshotted-assembled+finished-restored,restore:restored-snapshotted,total:finished-started}));
  return state;
}
function writeCheckpointEntries(tx,state,record,texts,previous) {
  const entries=tx.objectStore('checkpoints'),count=texts===null ? null : texts.length;
  let first=0;
  if (texts && previous?.checkpoints && previous.revision===record?.state.revision) {
    while (first<texts.length && first<previous.checkpoints.length && texts[first]===previous.checkpoints[first]) first++;
  }
  for (let index=first;index<(count ?? 0);index++) entries.put({slot:state.id,index,entry:state.turnCheckpoints[index]});
  if ((record?.checkpointCount ?? 0)>(count ?? 0)) entries.delete(IDBKeyRange.bound([state.id,count ?? 0],[state.id,Number.MAX_SAFE_INTEGER]));
  return count;
}
function writePages(tx,state,record,revision,updatedAt,changedLogIndex,checkpointTexts=snapshotCheckpoints(state),previous) {
  const {log,turnCheckpoints,...rest}=state;
  const sealedPages=record?.sealed || 0;
  if (changedLogIndex!==undefined && (!Number.isSafeInteger(changedLogIndex) || changedLogIndex<0 ||
      changedLogIndex>log.length || (record && changedLogIndex>record.count))) throw damaged();
  // Ordinary saves append to the unsealed tail. A historical edit or deletion
  // rewrites from the first affected page, including any entries shifted left.
  const first=changedLogIndex===undefined ? sealedPages : Math.min(sealedPages,Math.floor(changedLogIndex/PAGE_SIZE));
  if (first && first===sealedPages && log[first*PAGE_SIZE-1]?.id!==record.anchor) throw damaged();
  const pages=tx.objectStore('pages');
  const count=log.length;
  const pageCount=Math.ceil(count/PAGE_SIZE);
  for (let i=first;i<pageCount;i++) {
    pages.put({slot:state.id,index:i,entries:log.slice(i*PAGE_SIZE,(i+1)*PAGE_SIZE)});
  }
  if (record && Math.ceil(record.count/PAGE_SIZE)>pageCount) {
    pages.delete(IDBKeyRange.bound([state.id,pageCount],[state.id,Number.MAX_SAFE_INTEGER]));
  }
  let sealed=first;
  while ((sealed+1)*PAGE_SIZE <= count && log[(sealed+1)*PAGE_SIZE-1].turn<state.turn) sealed++;
  const checkpointCount=writeCheckpointEntries(tx,state,record,checkpointTexts,previous),entry={...summary(state),updatedAt};
  tx.objectStore('slots').put({id:state.id,state:{...rest,revision,updatedAt},count,sealed,checkpointCount,
    anchor:sealed ? log[sealed*PAGE_SIZE-1].id : null,summary:entry});
  tx.objectStore('summaries').put(storedSummary({...state,updatedAt}));
}
function legacyList(exclude) {
  try {return listGames(exclude);} catch {return [];} // IndexedDB can have a different storage permission.
}
const busyReply=()=>Error('다른 탭에서 이 장면을 받고 있어. 그 답변이 끝난 뒤 최신 기록을 열어 줘.');
function checkReplyTarget(state,id,completedRevision) {
  const matches=completedRevision===undefined ? state?.pendingReply?.id===id :
    state && !state.pendingReply && state.revision===completedRevision;
  if (!matches) throw conflict();
}
async function withReplyLock(slot,run,fallback) {
  if (!globalThis.navigator?.locks) return fallback();
  return navigator.locks.request('npsc:tower:reply:'+slot,{ifAvailable:true},async lock=>{
    if (!lock) throw busyReply();
    return run();
  });
}

function makeStore(db,{onLoadMetrics=()=>{},immutableCheckpoints=false}={}) {
  const summaries=new Map(),snapshots=new Map();
  const worldScope=scopeForObject(db);
  setActiveWorldScope(worldScope);
  let loadMetrics=null;
  const read=id=>readRecord(db,id,{
    immutableCheckpoints,remember:(state,snapshot)=>snapshots.set(state.id,snapshot),
    onMetrics:metrics=>{loadMetrics=metrics;try {onLoadMetrics(metrics);} catch { /* Diagnostics do not affect records. */ }},
  });
  async function refresh() {
    const [records,prefs]=await transaction(db,['summaries','prefs'],'readonly',tx=>Promise.all([
      request(tx.objectStore('summaries').getAll()),request(tx.objectStore('prefs').getAllKeys()),
    ]));
    const excluded=new Set([...records.map(record=>record.id),...prefs.filter(key=>typeof key==='string' && key.startsWith('deleted:')).map(key=>key.slice(8))]);
    summaries.clear();
    for (const entry of legacyList(excluded)) summaries.set(entry.id,entry);
    for (const record of records) {
      const {worldFootprint,...meta}=record;
      summaries.set(meta.id,meta);
      if (worldFootprint) worldScope.set(meta.id,worldFootprint,meta.updatedAt);
    }
    worldScope.retainOnly(summaries.keys());
    return [...summaries.values()].sort(order);
  }
  function markArchive() {
    try {globalThis.localStorage?.setItem(USED,'1');} catch { /* The archive is independently durable. */ }
  }
  async function openSlot(id,makeActive) {
    let state=await read(id);
    if (!state) {
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+id)))) throw Error('삭제한 등반 기록이야.');
      const legacy=readLegacyGame(id);
      // Leave the old JSON intact. Competing first imports re-check inside a
      // readwrite transaction and can never overwrite a more recent revision.
      await transaction(db,writeStores,'readwrite',async tx=>{
        if (await request(tx.objectStore('prefs').get('deleted:'+id))) throw Error('삭제한 등반 기록이야.');
        if (!await request(tx.objectStore('slots').get(id))) writePages(tx,legacy,null,legacy.revision,legacy.updatedAt);
        const prefs=tx.objectStore('prefs');
        if (makeActive && (makeActive!=='if-empty' || !await request(prefs.get('active')))) prefs.put(id,'active');
      });
      state=await read(id);
      markArchive();
    } else if (makeActive) {
      await transaction(db,['slots','prefs'],'readwrite',async tx=>{
        const prefs=tx.objectStore('prefs');
        if (!await request(tx.objectStore('slots').get(id)) || await request(prefs.get('deleted:'+id))) throw conflict();
        if (makeActive!=='if-empty' || !await request(prefs.get('active'))) prefs.put(id,'active');
      });
    }
    summaries.set(id,summary(state));
    bindWorldScope(state,worldScope);
    const fp=extractWorldFootprint(state);
    if (fp) worldScope.set(state.id,fp,state.updatedAt);
    return state;
  }
  async function removeSlot(id,expectedRevision) {
    await transaction(db,writeStores,'readwrite',async tx=>{
      const slots=tx.objectStore('slots'),prefs=tx.objectStore('prefs');
      const old=await request(slots.get(id));
      if (old && expectedRevision!==undefined && old.state.revision!==expectedRevision) throw conflict();
      if (!old && expectedRevision!==undefined && readLegacyGame(id).revision!==expectedRevision) throw conflict();
      if ((await request(prefs.get('reply:'+id)))?.until>Date.now()) throw busyReply();
      slots.delete(id);tx.objectStore('pages').delete(pageRange(id));
      tx.objectStore('checkpoints').delete(pageRange(id));tx.objectStore('summaries').delete(id);
      if (await request(prefs.get('active'))===id) prefs.delete('active');
      prefs.delete('reply:'+id);
      prefs.delete(gameplayBackupKey(id));
      // A surviving legacy mirror must never resurrect the deleted slot.
      prefs.put(true,'deleted:'+id);
    });
  }
  const store={
    worldScope,
    list:()=>[...summaries.values()].sort(order),refresh,get loadMetrics(){return loadMetrics;},
    async load() {
      const current=await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('active')));
      if (current) return openSlot(current,false);
      let legacy;
      try {legacy=loadGame();} catch (error) {
        if (!String(error.message).includes('기기 저장소를 열 수 없어')) throw error;
      }
      if (!legacy) return null;
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+legacy.id)))) return null;
      const imported=await openSlot(legacy.id,'if-empty');
      const active=await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('active')));
      return active===imported.id ? imported : openSlot(active,false);
    },
    select:id=>openSlot(id,true),
    async exportSlot(id,{state}={}) {
      if (state && state.id!==id) throw conflict();
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+id)))) throw Error('삭제한 등반 기록이야.');
      return exportGameBackup(state || await read(id) || readLegacyGame(id));
    },
    async importSlot(text) {
      const state=importGameBackup(text);
      await store.save(state);
      return state;
    },
    async exportMigrationBackup(id) {
      return transaction(db,[...recordStores,'prefs'],'readonly',async tx=>{
        const saved=await request(tx.objectStore('prefs').get(gameplayBackupKey(id)));
        if (saved) return saved;
        const record=await request(tx.objectStore('slots').get(id));
        if (record && !record.state.tower?.combatRules) {
          return originalGameplayBackup(assembleRecord(id,await storedParts(tx,id)));
        }
        try {
          const raw=globalThis.localStorage?.getItem(LEGACY_PREFIX+id);
          const original=raw && JSON.parse(raw);
          return original && !original.tower?.combatRules ? originalGameplayBackup(original) : null;
        } catch { return null; }
      });
    },
    async deleteSlot(id,{expectedRevision}={}) {
      const remove=()=>removeSlot(id,expectedRevision);
      await withReplyLock(id,remove,remove);
      try {deleteLegacy(id);} catch { /* The durable tombstone prevents reimport. */ }
      summaries.delete(id);snapshots.delete(id);worldScope.delete(id);
    },
    async reply(slot,id,work,completedRevision) {
      const leaseKey='reply:'+slot, token=crypto.randomUUID();
      const check=record=>checkReplyTarget(record?.state,id,completedRevision);
      return withReplyLock(slot,async()=>{
        await transaction(db,['slots'],'readonly',async tx=>check(await request(tx.objectStore('slots').get(slot))));
        return work();
      },async()=>{
        // Browsers without Web Locks recover abandoned claims after the bridge's
        // three-minute request timeout. A new scene never inherits an old claim.
        await transaction(db,['slots','prefs'],'readwrite',async tx=>{
          check(await request(tx.objectStore('slots').get(slot)));
          const prefs=tx.objectStore('prefs'), lease=await request(prefs.get(leaseKey));
          if (lease?.id===id && lease.until>Date.now()) throw busyReply();
          prefs.put({id,token,until:Date.now()+195000},leaseKey);
        });
        try { return await work(); }
        finally {
          await transaction(db,['prefs'],'readwrite',async tx=>{
            const prefs=tx.objectStore('prefs');
            if ((await request(prefs.get(leaseKey)))?.token===token) prefs.delete(leaseKey);
          });
        }
      });
    },
    async save(state,{changedLogIndex}={}) {
      bindWorldScope(state,worldScope);
      if (!state.pendingReply) syncWorldFootprint(state,{scope:worldScope});
      validateRecord(state);
      const updatedAt=new Date().toISOString(), revision=state.revision+1;
      const checkpointTexts=snapshotCheckpoints(state,{immutableCheckpoints}),previous=snapshots.get(state.id);
      try {await transaction(db,writeStores,'readwrite',async tx=>{
        const old=await request(tx.objectStore('slots').get(state.id));
        if (await request(tx.objectStore('prefs').get('deleted:'+state.id))) throw conflict();
        if (old ? old.state.revision!==state.revision : state.revision!==0) throw conflict();
        if (needsGameplayBackup(old?.state,state)) {
          const prefs=tx.objectStore('prefs'),key=gameplayBackupKey(state.id);
          if (!await request(prefs.get(key))) {
            prefs.put(originalGameplayBackup(assembleRecord(state.id,await storedParts(tx,state.id))),key);
          }
        }
        writePages(tx,state,old,revision,updatedAt,changedLogIndex,checkpointTexts,previous);
        if (!old) tx.objectStore('prefs').put(state.id,'active');
      });} catch (error) {throw saveError(error,state);}
      state.revision=revision;
      state.updatedAt=updatedAt;
      summaries.set(state.id,summary(state));snapshots.set(state.id,{revision,checkpoints:checkpointTexts}); markArchive();
    },
    async saveUI(state,ui) {
      validateUI(ui);
      const updatedAt=new Date().toISOString(),revision=state.revision+1;
      try {await transaction(db,['slots','summaries'],'readwrite',async tx=>{
        const slots=tx.objectStore('slots'),old=await request(slots.get(state.id));
        if (!old || old.state.revision!==state.revision) throw conflict();
        if (old.state.pendingReply && (ui.rpFocus!==old.state.ui.rpFocus || ui.replyMode!==old.state.ui.replyMode)) throw busyReply();
        const entry={...old.summary,updatedAt};
        slots.put({...old,state:{...old.state,ui,revision,updatedAt},summary:entry});
        tx.objectStore('summaries').put(entry);
      });} catch (error) {throw saveError(error,{...state,ui});}
      state.ui=ui;state.revision=revision;state.updatedAt=updatedAt;
      const previous=snapshots.get(state.id);
      if (previous?.revision===revision-1) snapshots.set(state.id,{...previous,revision});
      summaries.set(state.id,summary(state));
    },
    close:()=>{db.close();snapshots.clear();summaries.clear();},
  };
  return store;
}

export async function openGameStore(options={}) {
  let opened=false,upgradingExisting=false;
  try {
    if (!globalThis.indexedDB) throw Error('IndexedDB unavailable');
    const opening=indexedDB.open(DB,2);
    opening.onupgradeneeded=event=>{
      const db=opening.result,tx=opening.transaction;
      upgradingExisting=event.oldVersion>0;
      if (event.oldVersion<1) {
        db.createObjectStore('slots',{keyPath:'id'});
        db.createObjectStore('pages',{keyPath:['slot','index']});
        db.createObjectStore('prefs');
      }
      const checkpoints=db.createObjectStore('checkpoints',{keyPath:['slot','index']});
      const summaries=db.createObjectStore('summaries',{keyPath:'id'});
      // Every row move and schema change belongs to this versionchange
      // transaction. A quota/error abort leaves the complete v1 database intact.
      const cursor=tx.objectStore('slots').openCursor();
      cursor.onsuccess=()=>{
        const row=cursor.result;
        if (!row) return;
        try {
          const record=row.value,{turnCheckpoints,...state}=record.state;
          if (turnCheckpoints!==undefined && !Array.isArray(turnCheckpoints)) throw damaged();
          for (const [index,entry] of (turnCheckpoints || []).entries()) checkpoints.put({slot:record.id,index,entry});
          summaries.put(record.summary);
          row.update({...record,state,checkpointCount:turnCheckpoints===undefined ? null : turnCheckpoints.length});
          row.continue();
        } catch {tx.abort();}
      };
    };
    const db=await request(opening);
    opened=true;
    db.onversionchange=()=>db.close();
    const store=makeStore(db,options);
    await store.refresh();
    return store;
  } catch (error) {
    if (opened || upgradingExisting) throw ioError(error);
    let used=false;
    try {used=globalThis.localStorage?.getItem(USED)==='1';} catch { /* Existing storage reports access errors on use. */ }
    if (used) throw Error('등반 기록 보관소를 열 수 없어. 브라우저 저장 권한을 확인한 뒤 다시 시도해 줘.');
    if (error?.name==='VersionError') throw Error('더 새 버전에서 저장한 등반 기록이야. 페이지를 업데이트해 줘.');
    const save=async state=>{
      try {return await (globalThis.navigator?.locks
        ? navigator.locks.request('npsc:tower:legacy:'+state.id,()=>saveGame(state)) : saveGame(state));}
      catch (error) {throw saveError(error,state);}
    };
    const reply=(slot,id,work,completedRevision)=>{
      const checked=()=>{checkReplyTarget(readLegacyGame(slot),id,completedRevision);return work();};
      return withReplyLock(slot,checked,checked);
    };
    return {load:loadGame,save,list:listGames,select:selectGame,refresh:listGames,reply,close(){},
      exportMigrationBackup:async id=>{
        const storage=globalThis.localStorage;
        const saved=storage?.getItem(gameplayBackupKey(id));
        if (saved) return saved;
        const raw=storage?.getItem(LEGACY_PREFIX+id);
        const original=raw && JSON.parse(raw);
        return original && !original.tower?.combatRules ? originalGameplayBackup(original) : null;
      },
      exportSlot:async(id,{state}={})=>{
        if (state && state.id!==id) throw conflict();
        return exportGameBackup(state || readLegacyGame(id));
      },
      importSlot:async text=>{const state=importGameBackup(text);await save(state);return state;},
      deleteSlot:async(id,{expectedRevision}={})=>{
        const remove=()=>deleteLegacy(id,expectedRevision);
        return withReplyLock(id,remove,remove);
      },
      saveUI:async(state,ui)=>{
        validateUI(ui);
        const old=readLegacyGame(state.id);
        if (old.pendingReply && (ui.rpFocus!==old.ui.rpFocus || ui.replyMode!==old.ui.replyMode)) throw busyReply();
        const next={...state,ui};await save(next);Object.assign(state,{ui,revision:next.revision,updatedAt:next.updatedAt});
      },
    };
  }
}
