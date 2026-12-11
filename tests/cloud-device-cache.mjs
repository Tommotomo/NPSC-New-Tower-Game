import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange,IDBObjectStore} from 'fake-indexeddb';
import {openCloudDeviceCache,CLOUD_DEVICE_CACHE_DB} from '../dist/game/cloud-device-cache.js';

const scope=JSON.stringify(['https://one.supabase.co','alice']);
const hash=index=>index.toString(16).padStart(32,'0');
const fixture=(revision=1,{logs=101,checkpoints=3,hashed=true}={})=>({
  version:1,revision,head:{id:'hero',revision,player:{name:'기록 검증'},memory:{people:['함께한 인물'],promise:'보존할 기억'}},
  logCount:logs,checkpointCount:checkpoints,
  pages:Array.from({length:Math.ceil(logs/48)},(_,index)=>({index,hash:hashed ? hash(index+1) : null,
    entries:Array.from({length:Math.min(48,logs-index*48)},(_,offset)=>({id:'line-'+(index*48+offset),text:'원문 '+(index*48+offset)}))})),
  checkpoints:Array.from({length:checkpoints ?? 0},(_,index)=>({index,hash:hashed ? hash(index+100) : null,entry:{turn:index+1,state:{coins:index,memory:'당시 기억'}}})),
});
const open=(indexedDB,extra={})=>openCloudDeviceCache({scope,indexedDB,IDBKeyRange,...extra});
const req=request=>new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
async function disk(indexedDB,work) {
  const db=await req(indexedDB.open(CLOUD_DEVICE_CACHE_DB,1));
  try {
    const tx=db.transaction(['records','pages','checkpoints'],'readwrite');
    const done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
    const result=await work(tx);await done;return result;
  } finally {db.close();}
}

test('complete caches preserve all rows and stay isolated by project, account and character',async()=>{
  const factory=new IDBFactory(),alice=await open(factory),bob=await open(factory,{scope:JSON.stringify(['https://one.supabase.co','bob'])}),
    elsewhere=await open(factory,{scope:JSON.stringify(['https://two.supabase.co','alice'])});
  try {
    const record=fixture();assert.equal(await alice.put('hero',record),true);
    assert.deepEqual(await alice.get('hero'),record);
    assert.equal(await bob.get('hero'),null);assert.equal(await elsewhere.get('hero'),null);
    const second=structuredClone(record);second.head.id='second';
    assert.equal(await alice.put('second',second),true);assert.deepEqual(await alice.get('second'),second);
    assert.equal(await bob.put('hero',fixture(4)),true);
    assert.equal(await alice.delete('hero'),true);assert.equal(await alice.get('hero'),null);
    assert.deepEqual(await bob.get('hero'),fixture(4));assert.deepEqual(await alice.get('second'),second);
    assert.deepEqual((await factory.databases()).map(row=>row.name),[CLOUD_DEVICE_CACHE_DB]);
  } finally {alice.close();bob.close();elsewhere.close();}
});

test('acknowledged updates rewrite only changed content, keep exact hash-null rows and remove truncated suffixes',async t=>{
  const factory=new IDBFactory(),cache=await open(factory);t.after(()=>cache.close());
  const puts=[],original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,...args){if(this.transaction.db.name===CLOUD_DEVICE_CACHE_DB)puts.push(this.name+':'+(value.index ?? 'head'));return original.call(this,value,...args);};
  t.after(()=>{IDBObjectStore.prototype.put=original;});
  const first=fixture();assert.equal(await cache.put('hero',first),true);puts.length=0;
  const same=fixture(2);assert.equal(await cache.put('hero',same),true);
  assert.deepEqual(puts,['records:head']);assert.deepEqual(await cache.get('hero'),same);puts.length=0;
  const changed=fixture(3);changed.pages[2].hash=null;changed.pages[2].entries[0].text='변경된 원문';
  changed.checkpoints[2].hash=null;changed.checkpoints[2].entry.state.coins=999;
  assert.equal(await cache.put('hero',changed),true);
  assert.deepEqual(puts,['pages:2','checkpoints:2','records:head']);assert.deepEqual(await cache.get('hero'),changed);puts.length=0;
  const repeated=structuredClone(changed);repeated.revision=4;repeated.head.revision=4;
  assert.equal(await cache.put('hero',repeated),true);assert.deepEqual(puts,['records:head']);puts.length=0;
  const shortened=fixture(5,{logs:49,checkpoints:1});shortened.pages[1].hash=hash(999);
  assert.equal(await cache.put('hero',shortened),true);assert.deepEqual(await cache.get('hero'),shortened);
  const counts=await disk(factory,async tx=>({pages:await req(tx.objectStore('pages').count()),checkpoints:await req(tx.objectStore('checkpoints').count())}));
  assert.deepEqual(counts,{pages:2,checkpoints:1});
  const noCheckpoints=fixture(6,{logs:0,checkpoints:null});assert.equal(await cache.put('hero',noCheckpoints),true);
  assert.deepEqual(await cache.get('hero'),noCheckpoints);
  const emptyCheckpoints=fixture(7,{logs:0,checkpoints:0});assert.equal(await cache.put('hero',emptyCheckpoints),true);
  assert.deepEqual(await cache.get('hero'),emptyCheckpoints);
});

test('lower revisions and malformed snapshots cannot replace a complete newer cache',async()=>{
  const factory=new IDBFactory(),first=await open(factory),second=await open(factory);
  try {
    const newer=fixture(10);assert.equal(await first.put('hero',newer),true);
    assert.equal(await second.put('hero',fixture(9)),false);
    const invalids=[{...fixture(11),version:2},{...fixture(11),logCount:102},{...fixture(11),checkpointCount:99},
      {...fixture(11),pages:[]},{...fixture(11),head:{id:'other'}}, {...fixture(11),revision:-1}];
    const unordered=fixture(11);unordered.pages[0].index=2;invalids.push(unordered);
    const badHash=fixture(11);badHash.pages[0].hash='not-a-server-hash';invalids.push(badHash);
    for(const broken of invalids)assert.equal(await second.put('hero',broken),false);
    assert.deepEqual(await first.get('hero'),newer);
  } finally {first.close();second.close();}
});

test('quota abort leaves the previous snapshot, rows and account neighbors intact',async t=>{
  const factory=new IDBFactory(),cache=await open(factory);t.after(()=>cache.close());
  const first=fixture();assert.equal(await cache.put('hero',first),true);
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,...args){
    if(this.transaction.db.name===CLOUD_DEVICE_CACHE_DB && this.name==='checkpoints')throw new DOMException('full','QuotaExceededError');
    return original.call(this,value,...args);
  };
  try {
    const next=fixture(2);next.pages[0].hash=null;next.pages[0].entries[0].text='미완성 변경';
    next.checkpoints[0].hash=null;next.checkpoints[0].entry.state.coins=44;
    assert.equal(await cache.put('hero',next),false);
  } finally {IDBObjectStore.prototype.put=original;}
  assert.deepEqual(await cache.get('hero'),first);
});

test('closing aborts an in-flight publish and prevents all later use of the old account cache',async()=>{
  const factory=new IDBFactory(),cache=await open(factory),before=fixture();
  assert.equal(await cache.put('hero',before),true);
  const pending=cache.put('hero',fixture(2));cache.close();
  assert.equal(await pending,false);assert.equal(await cache.get('hero'),null);
  assert.equal(await cache.put('hero',fixture(3)),false);assert.equal(await cache.delete('hero'),false);
  const reopened=await open(factory);
  try {assert.deepEqual(await reopened.get('hero'),before);} finally {reopened.close();}
});

test('corruption and incomplete data produce cache misses and can be replaced by verified server snapshots',async()=>{
  for(const damage of ['head','page','checkpoint','missing','metadata','version']) {
    const factory=new IDBFactory(),cache=await open(factory),before=fixture();
    try {
      assert.equal(await cache.put('hero',before),true);
      await disk(factory,async tx=>{
        if(damage==='page' || damage==='checkpoint') {
          const store=tx.objectStore(damage==='page'?'pages':'checkpoints'),row=await req(store.get([scope,'hero',0]));
          row.text=row.text.replace('원문','손상').replace('당시 기억','손상된 기억');store.put(row);
        } else if(damage==='missing')tx.objectStore('pages').delete([scope,'hero',1]);
        else {
          const store=tx.objectStore('records'),row=await req(store.get([scope,'hero']));
          if(damage==='head')row.headText=row.headText.replace('보존할 기억','덮인 기억');
          if(damage==='metadata')row.revision=999999;
          if(damage==='version')row.version=99;
          store.put(row);
        }
      });
      assert.equal(await cache.get('hero'),null,damage);
      // A verified same-revision snapshot repairs the disposable copy.
      assert.equal(await cache.put('hero',before),true,damage);
      assert.deepEqual(await cache.get('hero'),before,damage);
    } finally {cache.close();}
  }
});

test('unavailable, denied and blocked IndexedDB never reject gameplay callers',async()=>{
  for(const indexedDB of [null,{}, {open(){throw new DOMException('denied','SecurityError');}},
    {open(){const request={};queueMicrotask(()=>request.onblocked());return request;}}]) {
    const cache=await open(indexedDB);
    assert.equal(await cache.get('hero'),null);assert.equal(await cache.put('hero',fixture()),false);
    assert.equal(await cache.delete('hero'),false);cache.close();
  }
  const timed=await open({open(){return {};}},{openTimeoutMs:1});
  assert.equal(await timed.get('hero'),null);timed.close();
});


test('a cache publish captures one snapshot before yielding and concurrent writers cannot move revisions backward',async()=>{
  const factory=new IDBFactory(),first=await open(factory),second=await open(factory);
  try {
    const mutable=fixture(1,{hashed:false}),expected=structuredClone(mutable);
    const pending=first.put('hero',mutable);
    mutable.head.memory.promise='나중 상태';mutable.pages[0].entries[0].text='나중 로그';mutable.checkpoints[0].entry.state.coins=456;
    assert.equal(await pending,true);assert.deepEqual(await first.get('hero'),expected);
    const results=await Promise.all([first.put('hero',fixture(3)),second.put('hero',fixture(2))]);
    assert.deepEqual(results,[true,false]);assert.deepEqual(await second.get('hero'),fixture(3));
    const results2=await Promise.all([first.put('hero',fixture(4)),second.put('hero',fixture(5))]);
    assert.deepEqual(results2,[true,true]);assert.deepEqual(await first.get('hero'),fixture(5));
  } finally {first.close();second.close();}
});
