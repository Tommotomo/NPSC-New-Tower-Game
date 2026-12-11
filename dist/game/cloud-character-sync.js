import {openCloudDeviceCache} from './cloud-device-cache.js';

const PAGE_SIZE=48;
const now=()=>globalThis.performance?.now() ?? Date.now();
const clone=value=>structuredClone(value);
const damaged=()=>Object.assign(Error('계정 기록의 일부를 확인하지 못했어. 원본은 보존되어 있어. 다시 불러와 줘.'),{code:'cloud_sync_invalid'});
const integer=value=>Number.isSafeInteger(value) && value>=0;
const hash=value=>typeof value==='string' && /^[a-f0-9]{32}$/.test(value);
function checkManifest(value,id) {
  if (!value || !integer(value.revision)) throw damaged();
  if (value.unchanged===true) return value;
  if (!value.head || value.head.id!==id || value.head.revision!==value.revision || !integer(value.logCount) ||
      value.checkpointCount!==null && !integer(value.checkpointCount) || !Array.isArray(value.logPages) || !Array.isArray(value.checkpoints) ||
      value.logPages.length!==Math.ceil(value.logCount/PAGE_SIZE) || value.checkpoints.length!==(value.checkpointCount ?? 0)) throw damaged();
  for (const entries of [value.logPages,value.checkpoints]) for (const [index,entry] of entries.entries()) {
    if (entry.index!==index || !hash(entry.hash)) throw damaged();
  }
  return value;
}
export function assembleCloudRecord(record,{copy=true}={}) {
  if (!record || record.version!==1 || !integer(record.revision) || record.head?.revision!==record.revision ||
      !integer(record.logCount) || record.checkpointCount!==null && !integer(record.checkpointCount) ||
      !Array.isArray(record.pages) || record.pages.length!==Math.ceil(record.logCount/PAGE_SIZE) ||
      !Array.isArray(record.checkpoints) || record.checkpoints.length!==(record.checkpointCount ?? 0)) throw damaged();
  const log=[];
  for (const [index,page] of record.pages.entries()) {
    if (page?.index!==index || !Array.isArray(page.entries) || page.entries.length!==Math.min(PAGE_SIZE,record.logCount-log.length)) throw damaged();
    log.push(...page.entries);
  }
  const checkpoints=record.checkpoints.map((entry,index)=>{
    if (entry?.index!==index || !entry.entry || typeof entry.entry!=='object') throw damaged();
    return entry.entry;
  });
  // Restore/migration code is allowed to mutate its input, never the exact server cache.
  const state={...record.head,log,...(record.checkpointCount===null ? {} : {turnCheckpoints:checkpoints})};
  return copy ? clone(state) : state;
}
function splitRecord(state) {
  if (!state || !Array.isArray(state.log)) throw damaged();
  const {log,turnCheckpoints,...head}=state,pages=[];
  for (let index=0;index<Math.ceil(log.length/PAGE_SIZE);index++) pages.push({index,hash:null,entries:log.slice(index*PAGE_SIZE,(index+1)*PAGE_SIZE)});
  return {version:1,revision:state.revision,head,logCount:log.length,checkpointCount:turnCheckpoints?.length ?? null,pages,
    checkpoints:(turnCheckpoints || []).map((entry,index)=>({index,hash:null,entry}))};
}
function networkDuration(intervals) {
  const sorted=intervals.slice().sort((a,b)=>a[0]-b[0]);let total=0,start=null,end=0;
  for (const [a,b] of sorted) {
    if (start===null) {start=a;end=b;}
    else if (a<=end) end=Math.max(end,b);
    else {total+=end-start;start=a;end=b;}
  }
  return total+(start===null ? 0 : end-start);
}
function changedRecord(previous,name,args,result) {
  if (!previous && name!=='npsc_save_character') return null;
  if (previous && previous.revision!==args.p_expected) return null;
  let head,checkpoints;
  if (args.p_ui_only) {
    if (!previous) return null;
    head={...previous.head,ui:clone(args.p_head.ui)};checkpoints=previous.checkpoints;
  } else if (name==='npsc_save_character') {
    const {turnCheckpoints,log,...fields}=clone(args.p_head);
    head=fields;checkpoints=(turnCheckpoints || []).map((entry,index)=>({index,hash:null,entry}));
  } else {
    head={...previous.head};
    for (const key of args.p_remove || []) delete head[key];
    Object.assign(head,clone(args.p_set));
    for (const edit of args.p_paths || []) {
      const [root,...path]=edit.path;
      head[root]=clone(head[root]);let parent=head[root];
      for (const key of path.slice(0,-1)) parent=parent[key];
      if (edit.remove===true) delete parent[path.at(-1)];else parent[path.at(-1)]=clone(edit.value);
    }
    checkpoints=args.p_remove?.includes('turnCheckpoints') ? [] : args.p_checkpoint_from===null ? previous.checkpoints : previous.checkpoints.slice(0,args.p_checkpoint_from)
      .concat(clone(args.p_checkpoints).map((entry,index)=>({index:args.p_checkpoint_from+index,hash:null,entry})));
  }
  const pages=previous?.pages.slice(0,args.p_from_page) || [];
  if (args.p_ui_only) pages.push(...previous.pages.slice(args.p_from_page));
  else for (const [offset,entries] of clone(args.p_pages).entries()) pages.push({index:args.p_from_page+offset,hash:null,entries});
  head={...head,id:args.p_id,revision:result.revision,updatedAt:result.updatedAt};
  const checkpointCount=args.p_ui_only ? previous.checkpointCount : name==='npsc_save_character'
    ? (Object.hasOwn(args.p_head,'turnCheckpoints') ? checkpoints.length : null)
    : args.p_remove?.includes('turnCheckpoints') ? null : args.p_checkpoint_from===null ? previous.checkpointCount : checkpoints.length;
  return {version:1,revision:result.revision,head,logCount:args.p_log_count,checkpointCount,pages,checkpoints};
}

/** Device data is an optional mirror. The server revision always authorizes a load. */
export function createCloudCharacterSync({rpc,guard=()=>{},scope,cacheFactory=openCloudDeviceCache,onPreview=()=>{},onLoadProgress=()=>{}}) {
  const records=new Map();let closed=false,supported=true,cachePromise=null,writeQueue=Promise.resolve();
  function active() {guard();if (closed) throw Object.assign(Error('계정이 바뀌었어. 다시 로그인해 줘.'),{code:'login_required'});}
  function cache() {
    if (!cachePromise) cachePromise=Promise.resolve().then(()=>cacheFactory({scope})).catch(()=>null);
    return cachePromise;
  }
  function publish(id,record) {
    active();
    if ((records.get(id)?.revision ?? -1)>record.revision) return;
    records.set(id,record);
    writeQueue=writeQueue.then(async()=>{
      if (closed) return;
      const device=await cache();if (closed) return;
      await device?.put(id,record);
    }).catch(()=>{});
  }
  async function read(id,{ignoreCache=false}={}) {
    active();
    if (ignoreCache) records.delete(id);
    const started=now(),metrics={source:'cloud',cacheRead:0,rpc:0,preview:0,syncRequests:0,downloadBytes:0},intervals=[];
    const call=async(name,args)=>{
      active();const start=now();metrics.syncRequests++;
      let value;
      try {value=await rpc(name,args);} finally {intervals.push([start,now()]);}
      active();
      metrics.downloadBytes+=new TextEncoder().encode(JSON.stringify(value)).byteLength;
      return value;
    };
    let cached=null;
    const cacheStart=now();
    if (!ignoreCache) {
      cached=records.get(id) || null;
      if (!cached) try {cached=await (await cache())?.get(id);} catch {}
      if (cached) try {assembleCloudRecord(cached,{copy:false});} catch {cached=null;}
    }
    metrics.cacheRead=now()-cacheStart;active();
    const finish=record=>{metrics.rpc=networkDuration(intervals);return {record,metrics};};
    if (!supported) return finish(splitRecord(await call('npsc_load_character',{p_id:id})));
    let candidate=cached;
    for (let attempt=0;attempt<3;attempt++) {
      try {
        const manifest=checkManifest(await call('npsc_character_manifest',{p_id:id,p_revision:candidate?.revision ?? null}),id);
        if (manifest.unchanged) {
          if (!candidate || candidate.revision!==manifest.revision) throw damaged();
          metrics.source=cached ? 'cache' : 'cloud';return finish(candidate);
        }
        metrics.source=cached ? 'delta' : 'cloud';
        const record={version:1,revision:manifest.revision,head:manifest.head,logCount:manifest.logCount,checkpointCount:manifest.checkpointCount,
          pages:manifest.logPages.map(entry=>candidate?.pages[entry.index]?.hash===entry.hash ? candidate.pages[entry.index] : null),
          checkpoints:manifest.checkpoints.map(entry=>candidate?.checkpoints[entry.index]?.hash===entry.hash ? candidate.checkpoints[entry.index] : null)};
        let completed=0;
        const total=record.pages.filter(entry=>!entry).length+record.checkpoints.filter(entry=>!entry).length;
        const progress=()=>{try {onLoadProgress({completed,total,phase:'history'});} catch {}};
        const parts=async(pages,checkpoints)=>{
          if (!pages.length && !checkpoints.length) return;
          let data;
          try {data=await call('npsc_character_parts',{p_id:id,p_revision:manifest.revision,p_pages:pages,p_checkpoints:checkpoints});}
          catch (error) {
            if (error.code==='cloud_sync_parts_too_large' && pages.length+checkpoints.length>1) {
              if (pages.length && checkpoints.length) {await parts(pages,[]);await parts([],checkpoints);}
              else {
                const entries=pages.length ? pages : checkpoints,half=Math.ceil(entries.length/2);
                await parts(pages.length ? entries.slice(0,half) : [],checkpoints.length ? entries.slice(0,half) : []);
                await parts(pages.length ? entries.slice(half) : [],checkpoints.length ? entries.slice(half) : []);
              }
              return;
            }
            throw error;
          }
          if (data?.revision!==manifest.revision || !Array.isArray(data.pages) || !Array.isArray(data.checkpoints) ||
              data.pages.length!==pages.length || data.checkpoints.length!==checkpoints.length) throw damaged();
          for (const [kind,requested,expected] of [['pages',pages,manifest.logPages],['checkpoints',checkpoints,manifest.checkpoints]]) {
            const seen=new Set();
            for (const entry of data[kind]) {
              if (!requested.includes(entry.index) || seen.has(entry.index) || entry.hash!==expected[entry.index]?.hash) throw damaged();
              if (kind==='pages' ? !Array.isArray(entry.entries) || entry.entries.length!==Math.min(PAGE_SIZE,manifest.logCount-entry.index*PAGE_SIZE)
                : !entry.entry || typeof entry.entry!=='object') throw damaged();
              seen.add(entry.index);record[kind][entry.index]=entry;
            }
          }
          completed+=pages.length+checkpoints.length;progress();
        };
        progress();
        const recent=manifest.logPages.slice(-4).map(entry=>entry.index);
        await parts(recent.filter(index=>!record.pages[index]),[]);
        active();
        if (!metrics.preview) metrics.preview=now()-started;
        try {onPreview({head:clone(manifest.head),log:clone(recent.flatMap(index=>record.pages[index].entries)),revision:manifest.revision,source:metrics.source});} catch {}
        const jobs=[];
        for (const [kind,size] of [['pages',16],['checkpoints',64]]) {
          const missing=record[kind].flatMap((entry,index)=>entry ? [] : [index]);
          for (let index=0;index<missing.length;index+=size) jobs.push({kind,indices:missing.slice(index,index+size)});
        }
        let next=0,failure=null;
        await Promise.all(Array.from({length:Math.min(3,jobs.length)},async()=>{
          while (!failure && next<jobs.length) {
            const job=jobs[next++];
            try {await parts(job.kind==='pages' ? job.indices : [],job.kind==='checkpoints' ? job.indices : []);}
            catch (error) {failure ??= error;}
          }
        }));
        if (failure) throw failure;
        const verified=checkManifest(await call('npsc_character_manifest',{p_id:id,p_revision:record.revision}),id);
        if (!verified.unchanged || verified.revision!==record.revision) {
          candidate=record;continue;
        }
        assembleCloudRecord(record,{copy:false});
        return finish(record);
      } catch (error) {
        if (error.code==='cloud_sync_missing') {supported=false;return finish(splitRecord(await call('npsc_load_character',{p_id:id})));}
        if (error.code==='cloud_conflict' && attempt<2) continue;
        throw error;
      }
    }
    throw Object.assign(Error('다른 기기에서 기록이 바뀌었어. 최신 기록을 다시 불러와 줘.'),{code:'cloud_conflict'});
  }
  return {
    read,accept:publish,
    acknowledge(name,args,result) {
      try {
        active();const record=changedRecord(records.get(args.p_id),name,args,result);
        if (record) {assembleCloudRecord(record,{copy:false});publish(args.p_id,record);}
        else records.delete(args.p_id);
      } catch {records.delete(args.p_id); /* A failed optional mirror cannot turn a successful save into failure. */}
    },
    async forget(id) {records.delete(id);await writeQueue;try {await (await cache())?.delete(id);} catch {}},
    async flush() {await writeQueue;},
    close() {closed=true;records.clear();void cachePromise?.then(device=>device?.close()).catch(()=>{});},
  };
}
