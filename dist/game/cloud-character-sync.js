import {openCloudDeviceCache} from './cloud-device-cache.js';
import {sealCheckpoint} from './cloud-save-delta.js';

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
function checkRecord(record) {
  if (!record || record.version!==1 || !integer(record.revision) || record.head?.revision!==record.revision ||
      !integer(record.logCount) || record.checkpointCount!==null && !integer(record.checkpointCount) ||
      !Array.isArray(record.pages) || record.pages.length!==Math.ceil(record.logCount/PAGE_SIZE) ||
      !Array.isArray(record.checkpoints) || record.checkpoints.length!==(record.checkpointCount ?? 0)) throw damaged();
  for (const [index,page] of record.pages.entries()) {
    if (page?.index!==index || !Array.isArray(page.entries) || page.entries.length!==Math.min(PAGE_SIZE,record.logCount-index*PAGE_SIZE)) throw damaged();
  }
  for (const [index,entry] of record.checkpoints.entries()) {
    if (entry?.index!==index || !entry.entry || typeof entry.entry!=='object') throw damaged();
  }
}
export function assembleCloudRecord(record,{copy=true,immutableCheckpoints=false}={}) {
  checkRecord(record);
  // Restore may edit the head and old log entries. Copy these page by page
  // so structuredClone never has to encode a whole campaign in one buffer.
  const state=copy ? clone(record.head) : {...record.head};
  state.log=[];
  for (const page of record.pages) state.log.push(...(copy ? clone(page.entries) : page.entries));
  if (record.checkpointCount!==null) {
    state.turnCheckpoints=record.checkpoints.map(({entry})=>
      !copy || (immutableCheckpoints && sealCheckpoint(entry)) ? entry : clone(entry));
  }
  return state;
}
function splitRecord(state) {
  if (!state || !Array.isArray(state.log)) throw damaged();
  const {log,turnCheckpoints,...head}=state,pages=[];
  for (let index=0;index<Math.ceil(log.length/PAGE_SIZE);index++) pages.push({index,hash:null,entries:log.slice(index*PAGE_SIZE,(index+1)*PAGE_SIZE)});
  return {version:1,revision:state.revision,head,logCount:log.length,checkpointCount:turnCheckpoints?.length ?? null,pages,
    checkpoints:(turnCheckpoints || []).map((entry,index)=>({index,hash:null,entry}))};
}
// The pre-sync schema has no row hashes. Reuse a snapshot only when its
// revision still matches; never merge rows across two different revisions.
function recordFromHeader(row,id) {
  if (!row || !integer(row.revision) || row.head?.id!==id || row.head.revision!==row.revision ||
      !integer(row.log_count) || row.log_count>1_000_000 || Object.hasOwn(row.head,'log')) throw damaged();
  const {turnCheckpoints,...head}=row.head;
  const inline=row.inline;
  if (turnCheckpoints!==undefined && (!inline || !Array.isArray(turnCheckpoints))) throw damaged();
  const count=inline ? turnCheckpoints?.length ?? null : row.checkpoint_count;
  if (count!==null && (!integer(count) || count>1_000_000)) throw damaged();
  return {version:1,revision:row.revision,head,logCount:row.log_count,checkpointCount:count,
    pages:Array(Math.ceil(row.log_count/PAGE_SIZE)).fill(null),
    checkpoints:inline ? (turnCheckpoints || []).map((entry,index)=>({index,hash:null,entry})) : Array(count ?? 0).fill(null)};
}

// Fetch a small recent preview, then fill the rest. Split only the failed
// batch. After a timeout later requests use the smaller size as well.
async function fillHistory(record,{readBatch,preview,onLoadProgress}) {
  const limits={pages:16,checkpoints:64};
  const total=record.pages.filter(entry=>!entry).length+record.checkpoints.filter(entry=>!entry).length;
  let completed=0;
  const progress=()=>{try {onLoadProgress({completed,total,phase:'history'});} catch {}};
  async function parts(kind,indices) {
    if (!indices.length) return;
    let entries;
    try {entries=await readBatch(kind,indices);}
    catch (error) {
      if (!['cloud_sync_parts_too_large','cloud_timeout'].includes(error.code) || indices.length===1) throw error;
      const half=Math.ceil(indices.length/2);
      if (error.code==='cloud_timeout') limits[kind]=Math.min(limits[kind],half);
      await parts(kind,indices.slice(0,half));
      return parts(kind,indices.slice(half));
    }
    if (!Array.isArray(entries) || entries.length!==indices.length) throw damaged();
    for (const entry of entries) {
      if (!indices.includes(entry?.index) || record[kind][entry.index]) throw damaged();
      if (kind==='pages' ? !Array.isArray(entry.entries) || entry.entries.length!==Math.min(PAGE_SIZE,record.logCount-entry.index*PAGE_SIZE)
          : !entry.entry || typeof entry.entry!=='object') throw damaged();
      record[kind][entry.index]=entry;
    }
    completed+=entries.length;progress();
  }
  progress();
  const recent=[];
  for (let i=Math.max(0,record.pages.length-4);i<record.pages.length;i++) if (!record.pages[i]) recent.push(i);
  await parts('pages',recent);
  await preview();
  const jobs=[];
  for (const kind of ['pages','checkpoints']) {
    const missing=record[kind].flatMap((entry,index)=>entry ? [] : [index]);
    if (missing.length) jobs.push({kind,missing,next:0});
  }
  let failure=null;
  await Promise.all(Array.from({length:3},async()=>{
    while (!failure && jobs.length) {
      const job=jobs[0],start=job.next;
      job.next+=limits[job.kind];
      if (job.next>=job.missing.length) jobs.shift();
      try {await parts(job.kind,job.missing.slice(start,job.next));}
      catch (error) {failure ??= error;}
    }
  }));
  if (failure) throw failure;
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
    const copied=new Set();
    for (const edit of args.p_paths || []) {
      const [root,...path]=edit.path;
      if (!copied.has(root)) {head[root]=clone(head[root]);copied.add(root);}
      let parent=head[root];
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
export function createCloudCharacterSync({rpc,historyReader,guard=()=>{},scope,cacheFactory=openCloudDeviceCache,onPreview=()=>{},onLoadProgress=()=>{},immutableRows=false}) {
  const records=new Map(),queued=new Map();
  let closed=false,supported=true,cachePromise=null,writeQueue=Promise.resolve();
  function active() {guard();if (closed) throw Object.assign(Error('계정이 바뀌었어. 다시 로그인해 줘.'),{code:'login_required'});}
  function cache() {
    if (!cachePromise) cachePromise=Promise.resolve().then(()=>cacheFactory({scope})).catch(()=>null);
    return cachePromise;
  }
  // Only the optional device mirror can skip intermediate revisions. Keep
  // one pending write per slot and look up its latest acknowledged record
  // when it starts, never capture a chain of full records in closures.
  function scheduleWrite(id) {
    if (queued.has(id)) return;
    const ticket={};
    queued.set(id,ticket);
    writeQueue=writeQueue.then(async()=>{
      if (closed || queued.get(id)!==ticket) return;
      const device=await cache();
      if (closed || queued.get(id)!==ticket) return;
      queued.delete(id);
      const latest=records.get(id);
      if (latest) await device?.put(id,latest,{immutableRows});
    }).catch(()=>{});
  }
  function publish(id,record,{persist=true}={}) {
    active();
    if ((records.get(id)?.revision ?? -1)>record.revision) return;
    records.set(id,record);
    if (persist) scheduleWrite(id);
  }
  async function read(id,{ignoreCache=false}={}) {
    active();
    if (ignoreCache) records.delete(id);
    const started=now(),metrics={source:'cloud',cacheRead:0,rpc:0,preview:0,syncRequests:0,downloadBytes:0},intervals=[];
    const measure=async work=>{
      active();const start=now();metrics.syncRequests++;
      let value;
      try {value=await work();} finally {intervals.push([start,now()]);}
      active();
      metrics.downloadBytes+=new TextEncoder().encode(JSON.stringify(value)).byteLength;
      return value;
    };
    const call=(name,args)=>measure(()=>rpc(name,args));
    let cached=null;
    const cacheStart=now();
    if (!ignoreCache) {
      cached=records.get(id) || null;
      if (!cached) try {cached=await (await cache())?.get(id,{immutableRows});} catch {}
      if (cached?.head?.id!==id) cached=null;
      if (cached) try {checkRecord(cached);} catch {cached=null;}
    }
    metrics.cacheRead=now()-cacheStart;active();
    const finish=record=>{metrics.rpc=networkDuration(intervals);return {record,metrics};};
    const legacy=async()=>finish(splitRecord(await call('npsc_load_character',{p_id:id})));
    if (!supported && !historyReader) return legacy();
    let rows=!supported,candidate=cached;
    const current=async revision=>{
      const version=await measure(()=>historyReader.revision(id));
      if (!integer(version?.revision)) throw damaged();
      return version.revision===revision;
    };
    for (let attempt=0;attempt<3;attempt++) {
      let record;
      try {
        let readBatch;
        if (rows) {
          if (cached && await current(cached.revision)) {
            metrics.source='cache';
            return finish(cached);
          }
          metrics.source='cloud';
          record=recordFromHeader(await measure(()=>historyReader.header(id)),id);
          readBatch=async(kind,indices)=>{
            const entries=await measure(()=>historyReader.parts(id,kind,indices));
            if (!Array.isArray(entries)) throw damaged();
            return entries.map(entry=>({...entry,hash:null}));
          };
        } else {
          const manifest=checkManifest(await call('npsc_character_manifest',{p_id:id,p_revision:candidate?.revision ?? null}),id);
          if (manifest.unchanged) {
            if (!candidate || candidate.revision!==manifest.revision) throw damaged();
            metrics.source=cached ? 'cache' : 'cloud';return finish(candidate);
          }
          metrics.source=cached ? 'delta' : 'cloud';
          record={version:1,revision:manifest.revision,head:manifest.head,logCount:manifest.logCount,checkpointCount:manifest.checkpointCount,
            pages:manifest.logPages.map(entry=>candidate?.pages[entry.index]?.hash===entry.hash ? candidate.pages[entry.index] : null),
            checkpoints:manifest.checkpoints.map(entry=>candidate?.checkpoints[entry.index]?.hash===entry.hash ? candidate.checkpoints[entry.index] : null)};
          readBatch=async(kind,indices)=>{
            const pages=kind==='pages',expected=pages ? manifest.logPages : manifest.checkpoints;
            const data=await call('npsc_character_parts',{p_id:id,p_revision:record.revision,
              p_pages:pages ? indices : [],p_checkpoints:pages ? [] : indices});
            const other=data?.[pages ? 'checkpoints' : 'pages'];
            if (data?.revision!==record.revision || !Array.isArray(other) || other.length || !Array.isArray(data[kind]) ||
                data[kind].some(entry=>!entry || entry.hash!==expected[entry.index]?.hash)) throw damaged();
            return data[kind];
          };
        }
        await fillHistory(record,{readBatch,onLoadProgress,preview:async()=>{
          active();
          if (rows && !await current(record.revision)) throw Object.assign(Error('기록 변경'),{code:'cloud_conflict'});
          if (!metrics.preview) metrics.preview=now()-started;
          try {onPreview({head:clone(record.head),log:clone(record.pages.slice(-4).flatMap(page=>page.entries)),revision:record.revision,source:metrics.source});} catch {}
        }});
        if (rows) {
          if (!await current(record.revision)) continue;
        } else {
          const verified=checkManifest(await call('npsc_character_manifest',{p_id:id,p_revision:record.revision}),id);
          if (!verified.unchanged || verified.revision!==record.revision) {
            candidate=record;continue;
          }
        }
        checkRecord(record);
        return finish(record);
      } catch (error) {
        if (!rows && (error.code==='cloud_sync_missing' || historyReader && ['cloud_timeout','cloud_sync_parts_too_large'].includes(error.code))) {
          if (error.code==='cloud_sync_missing') supported=false;
          if (!historyReader) return legacy();
          rows=true;
          attempt--;
          continue;
        }
        // A concurrent rewind can make the requested page range shorter.
        if (rows && error.code==='cloud_sync_invalid' && record && !await current(record.revision)) continue;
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
        if (record) {checkRecord(record);publish(args.p_id,record);}
        else records.delete(args.p_id);
      } catch {records.delete(args.p_id); /* A failed optional mirror cannot turn a successful save into failure. */}
    },
    async forget(id) {
      records.delete(id);queued.delete(id);
      writeQueue=writeQueue.then(async()=>{if (!closed) await (await cache())?.delete(id);}).catch(()=>{});
      await writeQueue;
    },
    async flush() {await writeQueue;},
    close() {closed=true;queued.clear();records.clear();void cachePromise?.then(device=>device?.close()).catch(()=>{});},
  };
}
