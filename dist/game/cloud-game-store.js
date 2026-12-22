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
const SAFE_CODE_RE=/^(?:PGRST\d{3}|[0-9A-Z]{5})$/;
const RPC_LABELS={
  npsc_patch_character_v2:'변경분 저장',
  npsc_patch_character:'변경분 저장',
  npsc_save_character:'기록 저장',
  npsc_list_characters:'캐릭터 목록 조회',
  npsc_load_character:'기록 불러오기',
  npsc_character_manifest:'동기화 확인',
  npsc_character_parts:'기록 조각 수신',
  npsc_delete_character:'슬롯 삭제',
  npsc_claim_reply:'장면 잠금 요청',
  npsc_release_reply:'장면 잠금 해제',
};
const summary=state=>({id:state.id,name:state.player.name,place:state.place,turn:state.turn,revision:state.revision,updatedAt:state.updatedAt});
const safeStatusOf=(error,status)=>{
  const value=Number.isInteger(status) ? status : (Number.isInteger(error?.status) ? error.status : (Number.isInteger(error?.statusCode) ? error.statusCode : null));
  return value && value>=400 && value<=599 ? value : null;
};
const safeCodeOf=error=>{
  const code=typeof error?.code==='string' ? error.code.trim() : '';
  return SAFE_CODE_RE.test(code) ? code : '';
};
const isTimeoutError=(error,httpStatus)=>
  error?.code==='57014' || httpStatus===504 || httpStatus===408 || error?.name==='TimeoutError' || /^TimeoutError:/u.test(error?.message || '');
const isAuthError=(error,httpStatus)=>
  error?.code==='28000' || error?.code==='PGRST301' || error?.code==='PGRST303' || httpStatus===401;

function formatCloudErrorDetail(error,status=error?.status,{operation='',reason=''}={}) {
  const httpStatus=safeStatusOf(error,status);
  const code=safeCodeOf(error);
  const opLabel=RPC_LABELS[operation] || operation;
  let cause=reason;
  if (!cause) {
    if (code==='40001') cause='다른 기기·탭에서 먼저 저장됨';
    else if (isTimeoutError(error,httpStatus)) cause='응답 시간 초과';
    else if (code==='55P03' && error?.message==='reply_lease_expired') cause='장면 저장 잠금 만료';
    else if (code==='55P03') cause='다른 기기·탭에서 장면 진행 중';
    else if (isAuthError(error,httpStatus)) cause='로그인 세션 만료';
    else if (code==='PGRST202' || code==='42P01' || code==='42883') cause='서버 저장 함수 미준비';
    else if (code==='22023') cause='기록 형식 검증 실패';
    else if (code==='42501' || httpStatus===403) cause='접근 권한 거부';
    else if (code==='54000' || httpStatus===413) cause='전송 크기 초과';
    else if (httpStatus===429) cause='요청 한도 초과';
    else if (httpStatus && httpStatus>=500) cause='서버 일시 오류';
    else if (httpStatus && httpStatus>=400) cause='요청 처리 오류';
    else if (error?.name==='AbortError') cause='요청 중단됨';
    else if (globalThis.navigator?.onLine===false) cause='오프라인 상태';
    else if (error instanceof TypeError) cause='네트워크 연결 실패';
    else cause='서버 통신 오류';
  }
  const tags=[];
  if (httpStatus) tags.push('HTTP '+httpStatus);
  if (code) tags.push(code);
  else if (error?.name==='TimeoutError') tags.push('TimeoutError');
  const head=[opLabel,cause].filter(Boolean).join(' · ');
  return '원인: '+head+(tags.length ? ' ('+tags.join(' · ')+')' : '');
}

const conflict=(detail='원인: 다른 기기·탭에서 먼저 저장됨 (40001)')=>
  Object.assign(Error('다른 기기에서 더 최근 기록을 저장했어. 현재 내용을 JSON으로 보관한 뒤 계정에서 최신 기록을 열어 줘.'),{code:'cloud_conflict',detail});

function cloudError(error,status=error?.status,context={}) {
  const httpStatus=safeStatusOf(error,status);
  const detail=formatCloudErrorDetail(error,httpStatus,context);
  if (error?.code==='40001') return conflict(detail);
  if (isTimeoutError(error,httpStatus)) return Object.assign(Error('긴 기록을 저장하거나 불러오는 중 서버 처리 시간이 초과됐어. 이전 저장은 보존되어 있어. 잠시 뒤 다시 시도해 줘.'),{code:'cloud_timeout',detail});
  if (error?.code==='55P03' && error.message==='reply_lease_expired') return Object.assign(Error('이 장면의 저장 잠금이 만료됐어. 계정에서 최신 기록을 확인해 줘.'),{code:'cloud_reply_expired',detail});
  if (error?.code==='55P03') return Object.assign(Error('다른 기기나 탭에서 이 장면을 진행 중일 수 있어. 장면이 끝난 뒤 최신 기록을 열어 줘.'),{code:'cloud_reply_busy',detail});
  if (isAuthError(error,httpStatus)) return Object.assign(Error('로그인이 만료됐어. 다시 로그인해 줘.'),{code:'login_required',detail});
  if (error?.code==='PGRST202' || error?.code==='42P01') return Object.assign(Error('계정 저장소가 아직 준비되지 않았어. 운영자에게 알려 줘.'),{detail});
  if (error?.code==='22023') return Object.assign(Error('이 기록을 계정에 저장할 수 없어. JSON 백업으로 보관해 줘.'),{detail});
  if (error?.code==='54000' || httpStatus===413) return Object.assign(Error('저장할 기록 크기가 서버 한도를 넘었어. 이전 저장은 보존되어 있고, 현재 내용은 JSON으로 내려받을 수 있어.'),{code:'cloud_unavailable',detail});
  if (httpStatus===429) return Object.assign(Error('잠시 요청이 몰려 계정에 저장하지 못했어. 잠시 뒤 다시 시도해 줘. 이전 저장은 보존되어 있어.'),{code:'cloud_unavailable',detail});
  if (httpStatus && httpStatus>=500) return Object.assign(Error('계정 저장 서버에 일시적인 오류가 생겼어. 잠시 뒤 다시 시도해 줘. 이전 저장은 보존되어 있고, 현재 내용은 JSON으로 내려받을 수 있어.'),{code:'cloud_unavailable',detail});
  return Object.assign(Error('계정에 저장하지 못했어. 연결을 확인해 줘. 이전 저장은 보존되어 있고, 현재 내용은 JSON으로 내려받을 수 있어.'),{code:'cloud_unavailable',detail});
}

function historyError(error,status=error?.status,context={}) {
  const httpStatus=safeStatusOf(error,status);
  if (error?.code==='54000' || httpStatus===413) return Object.assign(Error('기록 조각 나누기'),{code:'cloud_sync_parts_too_large'});
  if (isTimeoutError(error,httpStatus)) return cloudError({code:'57014',name:error?.name},httpStatus,context);
  if (isAuthError(error,httpStatus)) return cloudError(error,httpStatus,context);
  return cloudError(error,httpStatus,context);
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
  let closed=false,patchSupported=true,patchV2Supported=true,refreshing=null,status={phase:'saved',message:'계정에 저장됨'};
  function guard() {if (closed || account.user?.id!==owner) throw Object.assign(Error('계정이 바뀌었어. 다시 로그인해 줘.'),{code:'login_required',detail:'원인: 활성 계정 변경'});}
  const announce=(phase,message)=>{status={phase,message};onStatus(status);};
  // 만료 직전의 액세스 토큰으로 자동 저장이 먼저 실행된 경우 세션을 한 번 갱신해 무중단 재시도한다.
  async function refreshAuthSession() {
    if (typeof client.auth?.refreshSession!=='function') return false;
    if (!refreshing) {
      refreshing=Promise.resolve().then(()=>client.auth.refreshSession())
        .then(res=>Boolean(!res?.error && res?.data?.session?.user?.id===owner))
        .catch(()=>false)
        .finally(()=>{refreshing=null;});
    }
    const ok=await refreshing;
    guard();
    return ok;
  }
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
  async function rpc(name,args,{retriedAuth=false,operation=name}={}) {
    guard();
    const reading=name==='npsc_character_manifest' || name==='npsc_character_parts';
    let result;
    try {result=await client.rpc(name,args);}
    catch (error) {throw reading ? historyError(error,error?.status,{operation}) : cloudError(error,error?.status,{operation});}
    guard();
    if (result.error) {
      const httpStatus=safeStatusOf(result.error,result.status);
      if (!retriedAuth && isAuthError(result.error,httpStatus) && await refreshAuthSession()) {
        return rpc(name,args,{retriedAuth:true,operation});
      }
      if (reading) {
        if (['PGRST202','42883'].includes(result.error.code)) throw Object.assign(Error('기록 동기화 준비 중'),{code:'cloud_sync_missing'});
        throw historyError(result.error,httpStatus,{operation});
      }
      if (name==='npsc_patch_character_v2' && ['PGRST202','42883'].includes(result.error.code)) throw Object.assign(Error('세부 변경분 저장 준비 중'),{code:'cloud_patch_v2_missing'});
      if (name==='npsc_patch_character' && ['PGRST202','42883'].includes(result.error.code)) throw Object.assign(Error('변경분 저장 준비 중'),{code:'cloud_patch_missing'});
      throw cloudError(result.error,httpStatus,{operation});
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
  const historyReader=createHistoryReader({client,owner,guard,historyError,conflict,refreshAuth:refreshAuthSession});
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
      if (!Array.isArray(data)) throw cloudError(null,null,{operation:'npsc_list_characters',reason:'서버 응답 형식 불일치'});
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
      const stale=()=>{const error=conflict('원인: 로컬 버전 불일치 (다른 기기·탭 변경 감지)');error.recoveryBackup=exportGameBackup(state);announce('error',error.message);return error;};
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
        const result=await rpc(name,wire,{operation:mode==='ui' ? '화면 상태 저장' : name});acknowledged={name,payload:wire};return result;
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
        if (result?.revision!==state.revision+1 || typeof result.updatedAt!=='string') throw cloudError(null,null,{operation:uiOnly ? '화면 상태 저장' : (acknowledged?.name || 'npsc_save_character'),reason:'서버 저장 응답 불일치'});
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
