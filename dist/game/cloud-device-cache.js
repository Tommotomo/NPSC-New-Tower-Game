// Disposable, account-scoped copies of complete acknowledged server snapshots.
// The server remains authoritative; cache failures never become save failures.
export const CLOUD_DEVICE_CACHE_DB = 'npsc:tower:account-cache';
const STORES = ['records','pages','checkpoints'];
const PAGE_SIZE = 48;
const CACHE_BATCH_SIZE = 32;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validHash = value => value === null || typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const validId = value => typeof value === 'string' && value.length > 0 && value.length <= 256;
const disabled = () => ({get:async()=>null,put:async()=>false,delete:async()=>false,close(){}});

// A local corruption check, separate from the opaque server MD5 change tokens.
// Hashing one text synchronously avoids hundreds of asynchronous crypto jobs.
function checksum(text) {
  let first = 2166136261, second = 2654435769;
  for (let i=0;i<text.length;i++) {
    const code = text.charCodeAt(i);
    first = Math.imul(first ^ code,16777619);
    second = Math.imul(second ^ code,2246822519);
  }
  return text.length+':'+(first>>>0).toString(16)+':'+(second>>>0).toString(16);
}
function metadataChecksum(meta) {
  return checksum(JSON.stringify([meta.scope,meta.id,meta.version,meta.revision,meta.logCount,meta.checkpointCount,
    meta.headChecksum,meta.pages,meta.checkpoints]));
}
const request = value => new Promise((resolve,reject)=>{
  value.onsuccess = () => resolve(value.result);
  value.onerror = () => reject(value.error);
});
function validRecord(id,record) {
  return validId(id) && object(record) && record.version === 1 && integer(record.revision) &&
    object(record.head) && record.head.id === id && (record.head.revision === undefined || record.head.revision === record.revision) &&
    integer(record.logCount) && (record.checkpointCount === null || integer(record.checkpointCount)) &&
    Array.isArray(record.pages) && record.pages.length === Math.ceil(record.logCount/PAGE_SIZE) &&
    record.pages.every((page,index)=>object(page) && page.index === index && validHash(page.hash) &&
      Array.isArray(page.entries) && page.entries.length === Math.min(PAGE_SIZE,record.logCount-index*PAGE_SIZE) && page.entries.every(object)) &&
    Array.isArray(record.checkpoints) && record.checkpoints.length === (record.checkpointCount ?? 0) &&
    record.checkpoints.every((row,index)=>object(row) && row.index === index && validHash(row.hash) && object(row.entry));
}
function prepare(id,record,known,immutableRows) {
  if (!validRecord(id,record)) return null;
  // Sync owns immutable rows and replaces only the changed suffix. A null
  // server hash can only be reused for the exact row we verified previously.
  // Generic callers can mutate rows, so snapshot their values before yielding.
  const part = (row,previous,value) => {
    if (previous?.hash === row.hash && (row.hash !== null || immutableRows && known.rows?.has(row))) {
      return {index:row.index,hash:row.hash,checksum:previous.checksum,text:null};
    }
    if (immutableRows) return {index:row.index,hash:row.hash,value};
    const text = JSON.stringify(value);
    return {index:row.index,hash:row.hash,checksum:checksum(text),text};
  };
  const headText = JSON.stringify(record.head);
  return {version:1,revision:record.revision,logCount:record.logCount,checkpointCount:record.checkpointCount,headText,headChecksum:checksum(headText),
    pages:record.pages.map(row=>part(row,known?.pages[row.index],row.entries)),
    checkpoints:record.checkpoints.map(row=>part(row,known?.checkpoints[row.index],row.entry))};
}
function validMetadata(meta,scope,id) {
  return object(meta) && meta.scope === scope && meta.id === id && meta.version === 1 && integer(meta.revision) &&
    integer(meta.logCount) && (meta.checkpointCount === null || integer(meta.checkpointCount)) &&
    typeof meta.headText === 'string' && checksum(meta.headText) === meta.headChecksum &&
    Array.isArray(meta.pages) && meta.pages.length === Math.ceil(meta.logCount/PAGE_SIZE) &&
    Array.isArray(meta.checkpoints) && meta.checkpoints.length === (meta.checkpointCount ?? 0) &&
    [...meta.pages,...meta.checkpoints].every(row=>object(row) && validHash(row.hash) && typeof row.checksum === 'string') &&
    metadataChecksum(meta) === meta.checksum;
}

export async function openCloudDeviceCache({scope,indexedDB=globalThis.indexedDB,IDBKeyRange:keyRange=globalThis.IDBKeyRange,openTimeoutMs=1500}={}) {
  if (typeof scope !== 'string' || !scope || !indexedDB?.open || !keyRange?.bound) return disabled();
  const db = await new Promise(resolve=>{
    let settled=false,pending,timer;
    const finish = value => {if (settled) return;settled=true;clearTimeout(timer);resolve(value);};
    try {
      pending=indexedDB.open(CLOUD_DEVICE_CACHE_DB,1);
      timer=setTimeout(()=>finish(null),Math.max(0,openTimeoutMs));
      pending.onupgradeneeded=()=>{
        if (settled) {pending.transaction.abort();return;}
        const opened=pending.result;
        opened.createObjectStore('records',{keyPath:['scope','id']});
        opened.createObjectStore('pages',{keyPath:['scope','id','index']});
        opened.createObjectStore('checkpoints',{keyPath:['scope','id','index']});
      };
      pending.onsuccess=()=>{if (settled) pending.result.close();else finish(pending.result);};
      pending.onerror=()=>finish(null);
      pending.onblocked=()=>finish(null);
    } catch { finish(null); }
  });
  if (!db) return disabled();
  let closed=false;
  const active=new Set(),known=new Map();
  const range=(id,start=0)=>keyRange.bound([scope,id,start],[scope,id,Number.MAX_SAFE_INTEGER]);
  function rowSet(record) {
    const rows=new WeakSet(record.pages);
    for (const row of record.checkpoints) rows.add(row);
    return rows;
  }
  const remember=(id,meta,rows)=>known.set(id,{pages:meta.pages,checkpoints:meta.checkpoints,rows});
  async function transact(mode,work) {
    if (closed) throw Error('cache closed');
    const tx=db.transaction(STORES,mode);active.add(tx);
    const done=new Promise((resolve,reject)=>{
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error || Error('cache aborted'));
    });
    done.catch(()=>{});
    try {
      const result=await work(tx);
      await done;
      if (closed) throw Error('cache closed');
      return result;
    } catch (error) {
      try {tx.abort();} catch {}
      await done.catch(()=>{});
      throw error;
    } finally {active.delete(tx);}
  }
  const cache={
    async get(id,{immutableRows=false}={}) {
      if (closed || !validId(id)) return null;
      try {
        // Decode bounded batches in one transaction. A concurrent writer cannot
        // mix revisions, and raw strings from the entire history never coexist.
        const {meta,record}=await transact('readonly',async tx=>{
          const meta=await request(tx.objectStore('records').get([scope,id]));
          if (!validMetadata(meta,scope,id)) throw Error('cache incomplete');
          const decode=async(name,kind)=>{
            const store=tx.objectStore(name),manifest=meta[name],decoded=[];
            for (;;) {
              const batch=await request(store.getAll(range(id,decoded.length),CACHE_BATCH_SIZE));
              for (const row of batch) {
                const index=decoded.length;
                if (!manifest[index] || !object(row) || row.scope !== scope || row.id !== id || row.index !== index ||
                    typeof row.text !== 'string' || row.checksum !== manifest[index].checksum || checksum(row.text) !== row.checksum) {
                  throw Error('cache corrupt');
                }
                decoded.push({index,hash:manifest[index].hash,[kind]:JSON.parse(row.text)});
              }
              if (batch.length<CACHE_BATCH_SIZE) break;
            }
            if (decoded.length!==manifest.length) throw Error('cache incomplete');
            return decoded;
          };
          const record={version:1,revision:meta.revision,head:JSON.parse(meta.headText),logCount:meta.logCount,checkpointCount:meta.checkpointCount,
            pages:await decode('pages','entries'),checkpoints:await decode('checkpoints','entry')};
          return {meta,record};
        });
        if (!validRecord(id,record) || closed) throw Error('cache corrupt');
        remember(id,meta,immutableRows ? rowSet(record) : null);
        return record;
      } catch {known.delete(id);return null;}
    },
    async put(id,record,{immutableRows=false}={}) {
      if (closed) return false;
      try {
        const next=prepare(id,record,known.get(id),immutableRows);
        if (!next) return false;
        const rows=immutableRows ? rowSet(record) : null;
        const meta=await transact('readwrite',async tx=>{
          const records=tx.objectStore('records'),previous=await request(records.get([scope,id]));
          // A second tab can advance the cache while this snapshot is preparing.
          const old=validMetadata(previous,scope,id) ? previous : null;
          if (old && old.revision > next.revision) throw Error('cache newer');
          const publishParts=async(name,parts)=>{
            const store=tx.objectStore(name),prior=old?.[name] || [];
            let writes=0;
            for (const part of parts) {
              const before=prior[part.index];
              if (part.text === null) {
                // Even an identical in-memory row may now be stale on disk.
                if (before?.hash !== part.hash || before.checksum !== part.checksum) throw Error('cache changed');
                continue;
              }
              const text=part.text ?? JSON.stringify(part.value);
              part.checksum ??= checksum(text);
              const stored=before?.checksum === part.checksum ? await request(store.get([scope,id,part.index])) : null;
              if (stored?.text !== text || stored?.checksum !== part.checksum) {
                const write=store.put({scope,id,index:part.index,text,checksum:part.checksum});
                if (++writes % CACHE_BATCH_SIZE === 0) await request(write);
              }
            }
            // Also clear orphan suffix rows from an incomplete/corrupt cache.
            store.delete(keyRange.bound([scope,id,parts.length],[scope,id,Number.MAX_SAFE_INTEGER]));
            return parts.map(({hash,checksum})=>({hash,checksum}));
          };
          const pages=await publishParts('pages',next.pages),checkpoints=await publishParts('checkpoints',next.checkpoints);
          const value={scope,id,version:1,revision:next.revision,headText:next.headText,headChecksum:next.headChecksum,
            logCount:next.logCount,checkpointCount:next.checkpointCount,pages,checkpoints};
          value.checksum=metadataChecksum(value);
          records.put(value);
          return value;
        });
        remember(id,meta,rows);
        return true;
      } catch {known.delete(id);return false;}
    },
    async delete(id) {
      if (closed || !validId(id)) return false;
      try {
        await transact('readwrite',tx=>{
          tx.objectStore('records').delete([scope,id]);
          tx.objectStore('pages').delete(range(id));
          tx.objectStore('checkpoints').delete(range(id));
        });
        known.delete(id);return true;
      } catch {return false;}
    },
    close() {
      if (closed) return;
      closed=true;known.clear();
      for (const tx of active) {try {tx.abort();} catch {}}
      db.close();
    },
  };
  db.onversionchange=()=>cache.close();
  return cache;
}
