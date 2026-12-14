import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createCloudCharacterSync,assembleCloudRecord} from '../dist/game/cloud-character-sync.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {createGame} from '../dist/game/engine.js';
const clone=value=>structuredClone(value),hash=value=>createHash('md5').update(JSON.stringify(value)).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function cacheFixture() {
  const data=new Map();let writes=0;
  return {data,get writes(){return writes;},factory:async()=>({get:async id=>clone(data.get(id) || null),put:async(id,value)=>{writes++;data.set(id,clone(value));return true;},delete:async id=>data.delete(id),close(){}})};
}
function fixture() {
  const state=createGame({name:'기록 보존'});state.revision=3;
  for (let index=0;index<530;index++) state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:'남겨둘 기록 '+index});
  state.turn++;return state;
}
function backend(initial) {
  let state=clone(initial),hook=async()=>{},limit=Infinity;const calls=[];
  const raw=()=>{const {log,turnCheckpoints,...head}=state;return {head,log,turnCheckpoints};};
  const allPages=()=>{const {log}=raw(),result=[];for(let index=0;index<Math.ceil(log.length/48);index++){const entries=log.slice(index*48,(index+1)*48);result.push({index,hash:hash(entries),entries});}return result;};
  const allCheckpoints=()=>(state.turnCheckpoints || []).map((entry,index)=>({index,hash:hash(entry),entry}));
  const manifest=()=>({revision:state.revision,head:raw().head,logCount:state.log.length,checkpointCount:state.turnCheckpoints?.length ?? null,
    logPages:allPages().map(({index,hash})=>({index,hash})),checkpoints:allCheckpoints().map(({index,hash})=>({index,hash}))});
  async function rpc(name,args) {
    calls.push({name,args:clone(args)});await hook(name,args);
    if(name==='npsc_list_characters')return [{id:state.id,name:state.player.name,revision:state.revision,updatedAt:state.updatedAt}];
    if(name==='npsc_load_character')return clone(state);
    if(name==='npsc_character_manifest')return clone(args.p_revision===state.revision ? {revision:state.revision,unchanged:true} : manifest());
    if(name==='npsc_character_parts') {
      if(args.p_revision!==state.revision)throw Object.assign(Error('revision changed'),{code:'cloud_conflict'});
      if(args.p_pages.length+args.p_checkpoints.length>limit)throw Object.assign(Error('split'),{code:'cloud_sync_parts_too_large'});
      return clone({revision:state.revision,pages:args.p_pages.map(index=>allPages()[index]),checkpoints:args.p_checkpoints.map(index=>allCheckpoints()[index])});
    }
    if(args.p_expected!==state.revision)throw Object.assign(Error('revision changed'),{code:'cloud_conflict'});
    if(name==='npsc_save_character' && args.p_ui_only) state.ui=clone(args.p_head.ui);
    else {
      if(name==='npsc_save_character')state={...clone(args.p_head),log:state.log};
      else {
        Object.assign(state,clone(args.p_set));for(const key of args.p_remove)delete state[key];
        for(const edit of args.p_paths || []) {let parent=state;for(const key of edit.path.slice(0,-1))parent=parent[key];if(edit.remove)delete parent[edit.path.at(-1)];else parent[edit.path.at(-1)]=clone(edit.value);}
        if(args.p_checkpoint_from!==null)state.turnCheckpoints=(state.turnCheckpoints || []).slice(0,args.p_checkpoint_from).concat(clone(args.p_checkpoints));
      }
      state.log=state.log.slice(0,args.p_from_page*48).concat(clone(args.p_pages).flat());
    }
    state.revision++;state.updatedAt=new Date().toISOString();return {revision:state.revision,updatedAt:state.updatedAt};
  }
  return {rpc,calls,get state(){return state;},set state(value){state=clone(value);},set hook(value){hook=value;},set limit(value){limit=value;},
    account:{user:{id:'alice'},projectUrl:'https://project.test',client:{async rpc(name,args){try{return {data:await rpc(name,args)};}catch(error){return {error:{...error,code:error.code==='cloud_conflict' ? '40001' : error.code}};}}}}};
}
async function load(sync,id) {const result=await sync.read(id);const state=assembleCloudRecord(result.record);sync.accept(id,result.record);await sync.flush();return {state,...result};}

test('cold load previews only the recent tail, then publishes an exact full record; warm load downloads no history',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture(),preview=[];
  const sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory,onPreview:value=>preview.push(value)});
  const first=await load(sync,original.id);assert.deepEqual(first.state,original);
  assert.equal(preview.length,1);assert.ok(preview[0].log.length<original.log.length);assert.deepEqual(preview[0].log.at(-1),original.log.at(-1));
  assert.equal(server.calls[1].name,'npsc_character_parts');assert.equal(server.calls[1].args.p_pages.length,4);
  sync.close();server.calls.length=0;
  const second=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});
  const warm=await load(second,original.id);assert.deepEqual(warm.state,original);assert.equal(warm.metrics.source,'cache');
  assert.deepEqual(server.calls.map(call=>call.name),['npsc_character_manifest']);assert.ok(warm.metrics.downloadBytes<100);second.close();
});

test('another device append, old-page edit, checkpoint edit and rewind only fetch changed pieces',async()=>{
  const original=fixture();original.turnCheckpoints=[{turn:1,undo:[['memory','preserved']]}];
  const server=backend(original),cache=cacheFixture(),sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});
  await load(sync,original.id);server.calls.length=0;
  server.state.log[2].text='수정한 원문';server.state.log.push({id:'later',turn:2,text:'추가'});server.state.turnCheckpoints[0].undo.push(['old','exact']);server.state.revision++;
  let result=await load(sync,original.id);assert.deepEqual(result.state,server.state);assert.equal(result.metrics.source,'delta');
  let requests=server.calls.filter(call=>call.name==='npsc_character_parts');
  assert.deepEqual(requests.flatMap(call=>call.args.p_pages).sort((a,b)=>a-b),[0,11]);assert.deepEqual(requests.flatMap(call=>call.args.p_checkpoints),[0]);
  server.calls.length=0;server.state.log=server.state.log.slice(0,75);server.state.turnCheckpoints=[];server.state.revision++;
  result=await load(sync,original.id);assert.deepEqual(result.state,server.state);assert.equal(result.record.pages.length,2);assert.equal(result.record.checkpoints.length,0);sync.close();
});

test('a failed background history load never publishes a partial cache',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture(),preview=[];
  server.hook=async(name,args)=>{if(name==='npsc_character_parts' && args.p_pages.includes(0))throw Error('network interrupted');};
  const sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory,onPreview:value=>preview.push(value)});
  await assert.rejects(sync.read(original.id),/network interrupted/);await sync.flush();assert.equal(preview.length,1);assert.equal(cache.writes,0);sync.close();
});

test('concurrent server saves are retried without mixing revisions',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture();let changed=false;
  server.hook=async(name,args)=>{if(!changed && name==='npsc_character_parts' && args.p_pages.includes(0)){changed=true;server.state.log[0].text='다른 기기의 수정';server.state.revision++;}};
  const sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});
  const result=await load(sync,original.id);assert.deepEqual(result.state,server.state);assert.equal(result.state.revision,original.revision+1);sync.close();
});

test('oversized batches split, unavailable caches fall back, and closed account loads cannot publish',async()=>{
  const original=fixture(),server=backend(original);server.limit=2;
  const sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:async()=>{throw Error('IDB denied');}});
  assert.deepEqual((await load(sync,original.id)).state,original);sync.close();
  const gate=deferred(),cache=cacheFixture();server.hook=async name=>{if(name==='npsc_character_manifest')await gate.promise;};
  const late=createCloudCharacterSync({rpc:server.rpc,scope:'two',cacheFactory:cache.factory});const result=late.read(original.id);await tick();late.close();gate.resolve();
  await assert.rejects(result,{code:'login_required'});assert.equal(cache.writes,0);
});

test('missing sync RPC uses the complete legacy loader and preserves all fields',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture();server.hook=async name=>{if(name==='npsc_character_manifest')throw Object.assign(Error('not deployed'),{code:'cloud_sync_missing'});};
  const sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});
  const result=await load(sync,original.id);assert.deepEqual(result.state,original);assert.equal(server.calls.at(-1).name,'npsc_load_character');sync.close();
});

test('an RPC timeout splits only the failed reads and lowers the next batch size without fetching a whole record',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture();
  const received=[];
  server.hook=async(name,args)=>{
    if(name!=='npsc_character_parts')return;
    if(args.p_pages.length>2)throw Object.assign(Error('timed out'),{code:'57014'});
    received.push(...args.p_pages);
  };
  const store=await openCloudGameStore(server.account,{storage:null,cacheFactory:cache.factory});
  assert.deepEqual((await store.select(original.id)).log,original.log);
  assert.deepEqual(received.sort((a,b)=>a-b),Array.from({length:Math.ceil(original.log.length/48)},(_,i)=>i));
  assert.equal(server.calls.filter(c=>c.name==='npsc_character_parts' && c.args.p_pages.length>2).length,1);
  assert.equal(server.calls.some(c=>c.name==='npsc_load_character'),false);
  store.close();
});

test('successful UI and gameplay saves update the cache from the acknowledged payload, failed saves leave it intact',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture();
  let store=await openCloudGameStore(server.account,{storage:null,cacheFactory:cache.factory});
  let state=await store.select(original.id);await store.flushCache();
  await store.saveUI(state,{...state.ui,draft:'기억할 초안'});await store.flushCache();
  assert.deepEqual(assembleCloudRecord(cache.data.get(state.id)),server.state);
  state.log[3]={...state.log[3],text:'과거 원문 수정'};await store.save(state,{changedLogIndex:3});await store.flushCache();
  assert.deepEqual(assembleCloudRecord(cache.data.get(state.id)),server.state);
  const saved=clone(cache.data.get(state.id));server.hook=async name=>{if(name.startsWith('npsc_patch_'))throw Error('save failed');};
  state.ui.draft='실패한 초안';await assert.rejects(store.save(state));await store.flushCache();assert.deepEqual(cache.data.get(state.id),saved);
  server.hook=async()=>{};store.close();server.calls.length=0;
  store=await openCloudGameStore(server.account,{storage:null,cacheFactory:cache.factory});state=await store.select(original.id);
  assert.equal(state.ui.draft,'기억할 초안');assert.equal(state.log[3].text,'과거 원문 수정');assert.equal(store.loadMetrics.source,'cache');store.close();
});

test('cache corruption cannot authorize a partial record and a server failure never falls back to stale play',async()=>{
  const original=fixture(),server=backend(original),cache=cacheFixture(),sync=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});
  await load(sync,original.id);sync.close();cache.data.get(original.id).pages.pop();
  const next=createCloudCharacterSync({rpc:server.rpc,scope:'one',cacheFactory:cache.factory});assert.deepEqual((await load(next,original.id)).state,original);
  server.hook=async()=>{throw Error('offline');};await assert.rejects(next.read(original.id),/offline/);next.close();
});

test('device backlog keeps only the newest confirmed revision without skipping server saves',async()=>{
  const original=fixture(),server=backend(original),gate=deferred(),started=deferred(),writes=[];
  const device={async put(id,record,options){
    writes.push({record,options});
    if(writes.length===1){started.resolve();await gate.promise;}
  },close(){}};
  const store=await openCloudGameStore(server.account,{storage:null,immutableCheckpoints:true,cacheFactory:async()=>device});
  const state=await store.select(original.id);await started.promise;
  for(let n=1;n<=12;n++)await store.saveUI(state,{...state.ui,draft:String(n)});
  assert.equal(server.state.revision,original.revision+12);
  assert.equal(writes.length,1);
  gate.resolve();await store.flushCache();
  assert.deepEqual(writes.map(row=>row.record.revision),[original.revision,server.state.revision]);
  assert.equal(writes[1].options.immutableRows,true);
  assert.deepEqual(assembleCloudRecord(writes[1].record),server.state);
  assert.equal(writes[0].record.head.ui.draft,original.ui.draft);
  store.close();
});

test('queued mirrors isolate slots, cancel deleted records and recover after a device failure',async()=>{
  const gate=deferred(),started=deferred(),writes=[];
  const sync=createCloudCharacterSync({scope:'one',cacheFactory:async()=>({
    async put(id,record){
      writes.push(id+record.revision);
      if(writes.length===1){started.resolve();await gate.promise;throw Error('device full');}
    },
    async delete(id){writes.push('delete '+id);},close(){}
  })});
  sync.accept('A',{revision:1});await started.promise;
  sync.accept('B',{revision:2});sync.accept('A',{revision:2});sync.accept('B',{revision:3});
  sync.accept('C',{revision:3});sync.accept('C',{revision:2});
  const forgotten=sync.forget('A');
  sync.accept('A',{revision:1});
  gate.resolve();await forgotten;await sync.flush();
  assert.deepEqual(writes,['A1','B3','C3','delete A','A1']);
  sync.close();
});

test('warm account resume shares only frozen checkpoints and does not rewrite the verified mirror',async()=>{
  const original=fixture();
  original.turnCheckpoints=[{turn:1,undo:[[['field','coins'],4]]}];
  const server=backend(original),cache=cacheFixture();
  let deviceRecord;
  const factory=async()=>{
    const device=await cache.factory();
    return {...device,async get(id,options){
      assert.equal(options.immutableRows,true);
      deviceRecord=await device.get(id);return deviceRecord;
    }};
  };
  const open=()=>openCloudGameStore(server.account,{storage:null,cacheFactory:factory,immutableCheckpoints:true});
  const first=await open();await first.select(original.id);await first.flushCache();first.close();
  const second=await open(),next=await second.select(original.id);await second.flushCache();
  assert.equal(second.loadMetrics.source,'cache');assert.equal(cache.writes,1);
  assert.equal(next.turnCheckpoints[0],deviceRecord.checkpoints[0].entry);
  assert.ok(Object.isFrozen(next.turnCheckpoints[0].undo[0]));
  assert.notEqual(next.log[0],deviceRecord.pages[0].entries[0]);
  next.log[0].text='local';next.ui.draft='local';
  assert.deepEqual(assembleCloudRecord(deviceRecord),original);
  const editable=assembleCloudRecord(deviceRecord);
  editable.turnCheckpoints[0].undo[0][1]=99;
  assert.equal(next.turnCheckpoints[0].undo[0][1],4);
  second.close();
});
