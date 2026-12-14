import {restoreRecord,validateRecord,validateUI} from './engine.js';
import {exportGameBackup,importGameBackup} from './save-backup.js';
import {snapshotHead,diffHead} from './cloud-save-delta.js';
import {createCloudCharacterSync,assembleCloudRecord} from './cloud-character-sync.js';
import {createHistoryReader} from './cloud-history-reader.js';
import {
  bindWorldScope,
  createWorldScope,
  extractWorldFootprint,
  extractWorldFootprintFromHead,
  setActiveWorldScope,
  syncWorldFootprint,
} from './account-world.js';

const PAGE_SIZE=48;
const summary=state=>({id:state.id,name:state.player.name,place:state.place,turn:state.turn,revision:state.revision,updatedAt:state.updatedAt});
const conflict=()=>Object.assign(Error('다른 기기에서 더 최근 기록을 저장했어. 현재 내용을 JSON으로 보관한 뒤 계정에서 최신 기록을 열어 줘.'),{code:'cloud_conflict'});
function cloudError(error) {
  if (error?.code==='40001') return conflict();
  if (error?.code==='57014') return Object.assign(Error('긴 기록을 저장하거나 불러오는 중 서버 처리 시간이 초과됐어. 이전 저장은 보존되어 있어. 잠시 뒤 다시 시도해 줘.'),{code:'cloud_timeout'});
  if (error?.code==='55P03' && error.message==='reply_lease_expired') return Object.assign(Error('이 장면의 저장 잠금이 만료됐어. 계정에서 최신 기록을 확인해 줘.'),{code:'cloud_reply_expired'});
  if (error?.code==='55P03') return Object.assign(Error('다른 기기나 탭에서 이 장면을 진행 중일 수 있어. 장면이 끝난 뒤 최신 기록을 열어 줘.'),{code:'cloud_reply_busy'});
  if (error?.code==='28000' || error?.code==='PGRST301' || error?.status===401) return Object.assign(Error('로그인이 만료됐어. 다시 로그인해 줘.'),{code:'login_required'});
  if (error?.code==='PGRST202' || error?.code==='42P01') return Error('계정 저장소가 아직 준비되지 않았어. 운영자에게 알려 줘.');
  if (error?.code==='22023') return Error('이 기록을 계정에 저장할 수 없어. JSON 백업으로 보관해 줘.');
  return Object.assign(Error('계정에 저장하지 못했어. 연결을 확인해 줘. 이전 저장은 보존되어 있고, 현재 내용은 JSON으로 내려받을 수 있어.'),{code:'cloud_unavailable'});
}

function historyError(error,status=error?.status) {
  if (error?.code==='54000' || status===413) return Object.assign(Error('기록 조각 나누기'),{code:'cloud_sync_parts_too_large'});
  if (status===504 || status===408 || error?.name==='TimeoutError' || /^TimeoutError:/u.test(error?.message)) return cloudError({code:'57014'});
  if (status===401) return cloudError({status});
  return cloudError(error);
}

// One store belongs to one signed-in account for its entire lifetime.
export async function openCloudGameStore(account,{onStatus=()=>{},onLoadMetrics=()=>{},immutableCheckpoints=false,storage=globalThis.localStorage,cacheFactory,onPreview=()=>{},onLoadProgress=()=>{}}={}) {
  const owner=account.user?.id,client=account.client;
  if (!owner) throw Error('먼저 로그인해 줘.');
  const activeKey='npsc:account:active:'+owner;
  const worldScope=createWorldScope();
  setActiveWorldScope(worldScope);
  const records=new Map(),snapshots=new Map(),leases=new Map(),preparedLeases=new Map();
  const replies=new Map(), writes=new Map();
  let loadMetrics=null;
  const now=()=>globalThis.performance?.now() ?? Date.now();
  let closed=false,patchSupported=true,patchV2Supported=true,status={phase:'saved',message:'계정에 저장됨'};
  function guard() {if (closed || account.user?.id!==owner) throw Object.assign(Error('계정이 바뀌었어. 다시 로그인해 줘.'),{code:'login_required'});}
  const announce=(phase,message)=>{status={phase,message};onStatus(status);};
  // A release must not overtake a save that already carries its lease. A
  // later save must wait for release before it chooses a lease. Only order
  // mutations for the same character, never the model call that awaits them.
  function inOrder(slot,work) {
    const task=(writes.get(slot) ?? Promise.resolve()).then(work);
    const clear=()=>{if (writes.get(slot)===tail) writes.delete(slot);};
    const tail=task.then(clear,clear);
    writes.set(slot,tail);
    return task;
  }
  function orderedSave(persist) {
    return (state,options)=>inOrder(state.id,()=>persist(state,options));
  }
  async function rpc(name,args) {
    guard();
    const reading=name==='npsc_character_manifest' || name==='npsc_character_parts';
    let result;
    try {result=await client.rpc(name,args);} catch (error) {throw reading ? historyError(error) : cloudError(error);}
    guard();
    if (result.error) {
      if (reading) {
        if (['PGRST202','42883'].includes(result.error.code)) throw Object.assign(Error('기록 동기화 준비 중'),{code:'cloud_sync_missing'});
        throw historyError(result.error,result.status);
      }
      if (name==='npsc_patch_character_v2' && result.error.code==='PGRST202') throw Object.assign(Error('세부 변경분 저장 준비 중'),{code:'cloud_patch_v2_missing'});
      if (name==='npsc_patch_character' && result.error.code==='PGRST202') throw Object.assign(Error('변경분 저장 준비 중'),{code:'cloud_patch_missing'});
      throw cloudError(result.error);
    }
    return result.data;
  }
  function remember(state,head=snapshotHead(state,{immutableCheckpoints})) {
    records.set(state.id,summary(state));
    bindWorldScope(state,worldScope);
    const fp=extractWorldFootprint(state);
    if (fp) worldScope.set(state.id,fp,state.updatedAt);
    const sealed=Math.floor(state.log.findIndex(entry=>entry.turn>=state.turn)/PAGE_SIZE);
    const end=sealed<0 ? Math.floor(state.log.length/PAGE_SIZE) : sealed;
    snapshots.set(state.id,{revision:state.revision,count:state.log.length,sealed:end,anchor:end ? state.log[end*PAGE_SIZE-1].id : null,head});
  }
  const historyReader=createHistoryReader({client,owner,guard,historyError,conflict});
  async function hydrateSiblings(excludeId=null) {
    if (!historyReader || records.size<=1) return;
    for (const [otherId,meta] of records.entries()) {
      if (otherId===excludeId) continue;
      const cached=worldScope.footprints.get(otherId);
      if (cached && meta?.updatedAt && cached.updatedAt===meta.updatedAt) continue;
      try {
        const row=await historyReader.header(otherId);
        const fp=extractWorldFootprintFromHead(row?.head,otherId);
        if (fp) worldScope.set(otherId,fp,meta?.updatedAt);
      } catch { /* Sibling hydration is best-effort and never blocks loading the active character. */ }
    }
  }
  const sync=createCloudCharacterSync({rpc,guard,historyReader,scope:JSON.stringify([account.projectUrl || client.supabaseUrl || 'default',owner]),cacheFactory,onPreview,onLoadProgress,immutableRows:true});
  async function read(id) {
    const started=now();let loaded=await sync.read(id),state,restored,received=now();
    try {state=restoreRecord(assembleCloudRecord(loaded.record,{immutableCheckpoints}));}
    catch (error) {
      // A damaged/incompatible mirror is dispensable; retry the authoritative server.
      if (loaded.metrics.source!=='cache' && loaded.metrics.source!=='delta') throw error;
      loaded=await sync.read(id,{ignoreCache:true});received=now();
      state=restoreRecord(assembleCloudRecord(loaded.record,{immutableCheckpoints}));
    }
    restored=now();guard();
    remember(state);
    await hydrateSiblings(id);
    const finished=now();
    sync.accept(id,loaded.record,{persist:loaded.metrics.source!=='cache'});
    loadMetrics=Object.freeze({...loaded.metrics,restore:restored-received,snapshot:finished-restored,total:finished-started});
    try {onLoadMetrics(loadMetrics);} catch { /* Diagnostics cannot interrupt loading. */ }
    return state;
  }
  async function release(slot,lease) {
    // Releasing this exact UUID is idempotent, including a lost acknowledgement.
    const args={p_id:slot,p_lease:lease};
    try {await rpc('npsc_release_reply',args);}
    catch (error) {
      if (error.code!=='cloud_unavailable' && error.code!=='cloud_timeout') throw error;
      await rpc('npsc_release_reply',args);
    }
  }
  const store={
    cloud:true,owner,get status(){return status;},get loadMetrics(){return loadMetrics;},
    worldScope,
    list:()=>[...records.values()].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)),
    async refresh() {
      const data=await rpc('npsc_list_characters',{});
      if (!Array.isArray(data)) throw cloudError();
      records.clear();for (const entry of data) records.set(entry.id,entry);
      worldScope.retainOnly(records.keys());
      return store.list();
    },
    async load() {
      let id;try {id=storage?.getItem(activeKey);} catch {}
      return id && records.has(id) ? read(id) : null;
    },
    async select(id) {const state=await read(id);try {storage?.setItem(activeKey,id);} catch {}return state;},
    save:orderedSave(async (state,{changedLogIndex,uiOnly=false,onMetrics,claimReply=false}={})=>{
      guard();
      // A UI-only RPC can change only ui on an already loaded/saved revision.
      // Its trusted durable head is retained by the server; do not replay logs.
      bindWorldScope(state,worldScope);
      const known=snapshots.get(state.id);
      if (!uiOnly && !state.pendingReply) syncWorldFootprint(state,{scope:worldScope});
      if (uiOnly && known) validateUI(state.ui); else validateRecord(state);
      const stale=()=>{const error=conflict();error.recoveryBackup=exportGameBackup(state);announce('error',error.message);return error;};
      const old=snapshots.get(state.id);
      if (old && old.revision!==state.revision) throw stale();
      if (!old && state.revision!==0) throw stale();
      if (changedLogIndex!==undefined && (!Number.isSafeInteger(changedLogIndex) || changedLogIndex<0 || changedLogIndex>state.log.length || old && changedLogIndex>old.count)) throw stale();
      const from=old ? changedLogIndex===undefined ? old.sealed : Math.min(old.sealed,Math.floor(changedLogIndex/PAGE_SIZE)) : 0;
      if (from && old?.anchor!==state.log[from*PAGE_SIZE-1]?.id && from===old.sealed) throw stale();
      const {log,...head}=state,pages=[];
      if (!uiOnly) for (let i=from;i<Math.ceil(log.length/PAGE_SIZE);i++) pages.push(log.slice(i*PAGE_SIZE,(i+1)*PAGE_SIZE));
      const args={p_id:state.id,p_expected:state.revision,p_head:uiOnly ? {ui:state.ui} : head,p_log_count:log.length,p_from_page:from,
        p_pages:pages,p_mutation:crypto.randomUUID(),p_lease:leases.get(state.id) || preparedLeases.get(state.id)?.lease || null,p_ui_only:uiOnly};
      const nextHead=uiOnly && old ? {fields:new Map(old.head.fields),checkpoints:old.head.checkpoints} : snapshotHead(state,{immutableCheckpoints});
      if (uiOnly) nextHead.fields.set('ui',JSON.stringify(state.ui));
      let acknowledged=null;
      const sendSave=async(name,payload,mode)=>{
        // Cache exactly the JSON accepted by the server, including omitted undefined fields.
        const text=JSON.stringify(payload),wire=JSON.parse(text);
        try {onMetrics?.({mode,bytes:new TextEncoder().encode(text).byteLength});} catch {}
        const result=await rpc(name,wire);acknowledged={name,payload:wire};return result;
      };
      announce('saving','계정에 저장 중…');
      try {
        let result;
        const claim=claimReply && state.pendingReply ? {lease:crypto.randomUUID(),id:state.pendingReply.id} : null;
        if (old && !uiOnly && patchV2Supported) {
          const {p_head,p_ui_only,...base}=args;
          try {
            result=await sendSave('npsc_patch_character_v2',{...base,...diffHead(old.head,nextHead,{nested:true}),
              p_claim:claim?.lease || null,p_reply_id:claim?.id || null},'delta-v2');
            if (claim) preparedLeases.set(state.id,claim);
          } catch (error) {
            if (error.code!=='cloud_patch_v2_missing') throw error;
            patchV2Supported=false;
          }
        }
        if (!result && old && !uiOnly && patchSupported) {
          const {p_head,p_ui_only,...base}=args;
          try {result=await sendSave('npsc_patch_character',{...base,...diffHead(old.head,nextHead)},'delta');}
          catch (error) {
            if (error.code!=='cloud_patch_missing') throw error;
            patchSupported=false;
            result=await sendSave('npsc_save_character',args,'full');
          }
        } else if (!result) result=await sendSave('npsc_save_character',args,uiOnly ? 'ui' : 'full');
        if (result?.revision!==state.revision+1 || typeof result.updatedAt!=='string') throw cloudError();
        state.revision=result.revision;state.updatedAt=result.updatedAt;
        if (uiOnly && old) {
          records.set(state.id,{...records.get(state.id),revision:state.revision,updatedAt:state.updatedAt});
          snapshots.set(state.id,{...old,revision:state.revision,head:nextHead});
        } else remember(state,nextHead);
        try {storage?.setItem(activeKey,state.id);} catch {}
        sync.acknowledge(acknowledged.name,acknowledged.payload,result);
        announce('saved','계정에 저장됨');
      } catch (error) {
        error.recoveryBackup=exportGameBackup(state);
        announce('error',error.message);throw error;
      }
    }),
    async saveUI(state,ui,options={}) {
      validateUI(ui);
      const next={...state,ui};await store.save(next,{...options,uiOnly:true});
      Object.assign(state,{ui,revision:next.revision,updatedAt:next.updatedAt});
    },
    async exportSlot(id,{state}={}) {
      guard();if (state && state.id!==id) throw conflict();
      return exportGameBackup(state || await read(id));
    },
    async exportMigrationBackup(){return null;},
    async importSlot(text) {const state=importGameBackup(text);await store.save(state);return state;},
    async migrateSlot(text) {
      const backup=JSON.parse(text);
      if (backup.format!=='npsc-tower-save' || backup.version!==1) throw Error('게임에서 내보낸 백업을 골라 줘.');
      const state=restoreRecord(backup.state);
      // Preserve the original ID: it seeds world generation and visit schedules.
      if (records.has(state.id) || snapshots.has(state.id)) throw Error('이미 계정으로 가져온 캐릭터야. 계정의 기록을 열어 줘.');
      state.revision=0;
      await store.save(state);return state;
    },
    async deleteSlot(id,{expectedRevision}={}) {
      const revision=expectedRevision ?? records.get(id)?.revision;
      if (!Number.isSafeInteger(revision)) throw conflict();
      await rpc('npsc_delete_character',{p_id:id,p_expected:revision,p_mutation:crypto.randomUUID()});
      records.delete(id);snapshots.delete(id);worldScope.delete(id);void sync.forget(id);
      try {if (storage?.getItem(activeKey)===id) storage.removeItem(activeKey);} catch {}
    },
    // The caller must wait outside the application's save chain: the
    // current reply still needs that chain to persist its completed scene.
    async afterReply(slot,work) {
      while (replies.has(slot)) {
        if (!await replies.get(slot)) return false;
      }
      guard();
      return work();
    },
    async reply(slot,id,work,completedRevision) {
      if (replies.has(slot)) throw cloudError({code:'55P03'});
      let finish,released=false;
      replies.set(slot,new Promise(resolve=>{finish=resolve;}));
      try {
        await inOrder(slot,async()=>{
          const prepared=preparedLeases.get(slot);
          if (prepared && (prepared.id!==id || completedRevision!==undefined)) await releasePrepared(slot);
          const reserved=preparedLeases.get(slot);
          const old=snapshots.get(slot),lease=reserved?.lease || crypto.randomUUID();
          if (!reserved) await rpc('npsc_claim_reply',{p_id:slot,p_expected:completedRevision ?? old?.revision,p_reply_id:id,p_lease:lease,p_completed:completedRevision!==undefined});
          preparedLeases.delete(slot);
          leases.set(slot,lease);
        });
        try {return await work();}
        finally {
          await inOrder(slot,async()=>{
            const lease=leases.get(slot);
            if (!lease) return;
            try {await release(slot,lease);released=true;}
            finally {leases.delete(slot);}
          });
        }
      } finally {
        replies.delete(slot);
        finish(released);
      }
    },
    async releasePreparedReply(slot) {
      const prepared=preparedLeases.get(slot);
      if (!prepared) return;
      await inOrder(slot,async()=>{
        if (preparedLeases.get(slot)===prepared) await releasePrepared(slot);
      }).catch(()=>{ /* Keep the reservation for the next attempt. */ });
    },
    flushCache:()=>sync.flush(),
    close(){closed=true;sync.close();records.clear();snapshots.clear();leases.clear();preparedLeases.clear();},
  };
  async function releasePrepared(slot) {
    const prepared=preparedLeases.get(slot);
    if (!prepared) return;
    await release(slot,prepared.lease);
    preparedLeases.delete(slot);
  }
  await store.refresh();return store;
}
