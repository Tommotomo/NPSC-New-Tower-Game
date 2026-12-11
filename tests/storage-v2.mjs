import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange,IDBObjectStore} from 'fake-indexeddb';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {openGameStore} from '../dist/game/game-store.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {captureTurnDomain,mergeTurnCheckpoint,rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

const DB='npsc:tower:chronicle';
const request=req=>new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
const complete=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);});
function environment(t) {
  const factory=new IDBFactory(),values=new Map();
  const localStorage={get length(){return values.size;},key:i=>[...values.keys()][i]??null,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
  for(const [name,value] of Object.entries({indexedDB:factory,IDBKeyRange,localStorage})){
    const old=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,name,old):delete globalThis[name]);
  }
  return factory;
}
function game(turns=3) {
  const state=createGame({name:'보존 검증'});
  for(let i=0;i<turns;i++)advanceScene(state,{kind:'act',text:'주변을 살핀다.',expectedTurn:state.turn},false);
  return state;
}
async function seedV1(factory,states) {
  const opening=factory.open(DB,1);
  opening.onupgradeneeded=()=>{const db=opening.result;db.createObjectStore('slots',{keyPath:'id'});db.createObjectStore('pages',{keyPath:['slot','index']});db.createObjectStore('prefs');};
  const db=await request(opening),tx=db.transaction(['slots','pages','prefs'],'readwrite'),done=complete(tx);
  for(const state of states){
    const {log,...head}=state,count=log.length;
    let sealed=0;while((sealed+1)*48<=count && log[(sealed+1)*48-1].turn<state.turn)sealed++;
    tx.objectStore('slots').put({id:state.id,state:head,count,sealed,anchor:sealed?log[sealed*48-1].id:null,summary:{id:state.id,name:state.player.name,place:state.place,turn:state.turn,updatedAt:state.updatedAt}});
    for(let i=0;i<Math.ceil(count/48);i++)tx.objectStore('pages').put({slot:state.id,index:i,entries:log.slice(i*48,(i+1)*48)});
  }
  tx.objectStore('prefs').put(states[0].id,'active');await done;db.close();
}
async function inspect(factory) {
  const db=await request(factory.open(DB));
  const names=[...db.objectStoreNames],tx=db.transaction(names,'readonly');
  const entries=await Promise.all(names.map(name=>request(tx.objectStore(name).getAll())));
  const result={version:db.version,...Object.fromEntries(names.map((name,i)=>[name,entries[i]]))};db.close();return result;
}

test('v1 migration atomically preserves exact checkpoints, absent/empty histories, pages and summaries',async t=>{
  const factory=environment(t),states=[game(),game(0),game(0)];
  states[0].revision=4;delete states[1].turnCheckpoints;states[2].turnCheckpoints=[];
  await seedV1(factory,states);
  const store=await openGameStore({immutableCheckpoints:true});t.after(()=>store.close());
  const raw=await inspect(factory);assert.equal(raw.version,2);assert.equal(raw.summaries.length,3);
  assert.equal(raw.checkpoints.length,states[0].turnCheckpoints.length);
  for(const original of states){
    const row=raw.slots.find(row=>row.id===original.id);assert.equal(Object.hasOwn(row.state,'turnCheckpoints'),false);
    const loaded=await store.select(original.id);assert.deepEqual(loaded,original);
    if(loaded.turnCheckpoints?.length)assert.ok(Object.isFrozen(loaded.turnCheckpoints[0].undo));
  }
  assert.equal(store.loadMetrics.source,'local');assert.ok(store.loadMetrics.total>=0);
});

test('a failed v1 migration keeps the original database version and every original byte',async t=>{
  const factory=environment(t),state=game();await seedV1(factory,[state]);
  const before=await inspect(factory),put=IDBObjectStore.prototype.put;let fail=true,writes=0;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){if(fail && this.name==='checkpoints' && ++writes===2)throw new DOMException('full','QuotaExceededError');return put.apply(this,args);});
  await assert.rejects(openGameStore());fail=false;
  assert.deepEqual(await inspect(factory),before);
  const store=await openGameStore();t.after(()=>store.close());assert.deepEqual(await store.load(),state);
});

test('normal local saves reuse checkpoint prefixes and mutable callers retain exact edit/delete behavior',async t=>{
  const factory=environment(t),store=await openGameStore();t.after(()=>store.close());
  const state=game();await store.save(state);
  const calls=[],put=IDBObjectStore.prototype.put,getAll=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){if(this.name==='checkpoints')calls.push(args[0].index);return put.apply(this,args);});
  const reads=[];t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){reads.push(this.name);return getAll.apply(this,args);});
  state.ui.draft='변경 없는 기록';await store.save(state);assert.deepEqual(calls,[]);
  state.turnCheckpoints[1].undo.push([['field','savedNote'],'이전 기억 직접 수정']);
  await store.save(state);assert.deepEqual(calls,[1,2]);
  assert.deepEqual((await store.load()).turnCheckpoints,state.turnCheckpoints);
  calls.length=0;reads.length=0;await store.refresh();assert.deepEqual(reads,['summaries']);
  await store.saveUI(state,{...state.ui,draft:'작은 초안'});assert.deepEqual(calls,[]);
  state.turnCheckpoints=state.turnCheckpoints.slice(0,1);await store.save(state);
  assert.equal((await inspect(factory)).checkpoints.length,1);
  delete state.turnCheckpoints;await store.save(state);assert.equal((await store.load()).turnCheckpoints,undefined);
});

test('checkpoint and summary failures roll back all local writes and keep a complete recovery backup',async t=>{
  const factory=environment(t),store=await openGameStore();t.after(()=>store.close());
  const state=game();await store.save(state);const before=await inspect(factory),candidate=structuredClone(state);
  candidate.turnCheckpoints[0].undo.push([['field','savedNote'],'저장 실패 시에도 보관']);
  candidate.ui.draft='미저장 초안';
  const put=IDBObjectStore.prototype.put;let fail=true;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){if(fail && this.name==='summaries')throw new DOMException('full','QuotaExceededError');return put.apply(this,args);});
  await assert.rejects(store.save(candidate),error=>{
    assert.equal(error.code,'storage_quota');assert.deepEqual(JSON.parse(error.recoveryBackup).state,candidate);return true;
  });
  fail=false;assert.deepEqual(await inspect(factory),before);assert.equal(candidate.revision,state.revision);
});

test('immutable local histories survive play, zero-turn merge, load, import, rewind and further play',async t=>{
  environment(t);const store=await openGameStore({immutableCheckpoints:true,onLoadMetrics(){throw Error('diagnostic');}});t.after(()=>store.close());
  let state=game();await store.save(state);
  const objects=(value,set=new Set())=>{if(value && typeof value==='object' && !set.has(value)){set.add(value);for(const child of Object.values(value))objects(child,set);}return set;};
  const {turnCheckpoints,...active}=state,history=objects(turnCheckpoints),domain=objects(active);
  assert.equal([...history].some(value=>domain.has(value)),false,'history must not freeze active gameplay objects');
  const checkpoint=state.turnCheckpoints.at(-1),before=captureTurnDomain(state);
  assert.ok(Object.isFrozen(checkpoint.undo));assert.equal(Object.isFrozen(state.field),false);
  state.field.coins++;mergeTurnCheckpoint(state,before);await store.save(state);
  assert.notEqual(state.turnCheckpoints.at(-1),checkpoint);
  advanceScene(state,{kind:'act',text:'다음 장면',expectedTurn:state.turn},false);await store.save(state);
  state=await store.load();assert.ok(Object.isFrozen(state.turnCheckpoints[0]));
  const imported=await store.importSlot(await store.exportSlot(state.id));assert.deepEqual(imported.turnCheckpoints,state.turnCheckpoints);
  assert.ok(Object.isFrozen(imported.turnCheckpoints[0]));
  const result=rewindToBeforeTurn(imported,turnRewindTarget(imported,2));
  await store.save(imported,{changedLogIndex:result.changedLogIndex});assert.equal(imported.turn,1);
  advanceScene(imported,{kind:'act',text:'되감기 뒤 계속',expectedTurn:imported.turn},false);await store.save(imported);
  validateRecord(imported);assert.deepEqual(await store.select(imported.id),imported);
});
