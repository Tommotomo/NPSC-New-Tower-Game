import test from 'node:test';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {assembleCloudRecord} from '../dist/game/cloud-character-sync.js';

const owner='11111111-1111-4111-8111-111111111111';
const response=(data,status=200)=>Response.json(data,{status});
const timeout=()=>response({code:'57014',message:'statement timeout'},500);
function fixture(large=false) {
  const state=createGame({name:'분할 검증'});
  state.revision=5;
  state.turn=large ? 1900 : 20;
  const logs=large ? 20500 : 582;
  for (let i=state.log.length;i<logs;i++) state.log.push({
    id:'row-'+i,role:'system',place:state.place,turn:Math.floor(i*state.turn/logs),
    text:i+' '+(large ? '가나다라마바사 '.repeat(23) : '기록'),
  });
  state.turnCheckpoints=Array.from({length:large ? 1450 : 12},(_,i)=>({
    turn:i+1,undo:[[['field','savedNote'],i+' '+(large ? '되돌리기 '.repeat(810) : '기억')]],
  }));
  validateRecord(state);
  return state;
}

// Exercise the actual SDK's query encoding. The only transport is this
// in-memory fixture; reject every write and every unscoped table request.
function backend(state,{inline=false,manifestCode='PGRST202',intercept=()=>{}}={}) {
  const calls=[],cache=new Map(),published=[],selected=[];
  const sdk=createClient('https://fixture.invalid','test',{
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
    global:{fetch:async(input,init)=>{
      const url=new URL(input),params=url.searchParams,table=url.pathname.split('/').at(-1);
      const header=table==='npsc_characters',pages=table==='npsc_log_pages';
      const select=params.get('select');
      assert.equal(init.method,'GET');
      assert.equal(params.get('owner_id'),'eq.'+owner);
      assert.equal(params.get(header ? 'id' : 'character_id'),'eq.'+state.id);
      if (header) assert.equal(params.get('deleted_at'),'is.null');
      const indices=header ? [] : params.get(pages ? 'page' : 'position').slice(4,-1).split(',').map(Number);
      const call={table,indices,select};
      calls.push(call);
      const intercepted=await intercept(call);
      if (intercepted) return intercepted;
      const {log,turnCheckpoints,...head}=state;
      let data;
      if (header) {
        if (select==='revision') data=[{revision:state.revision}];
        else {
          if (inline && select.includes('checkpoint_count')) return response({code:'42703'},400);
          const row={revision:state.revision,head,log_count:log.length};
          if (inline) {if (turnCheckpoints) head.turnCheckpoints=turnCheckpoints;}
          else row.checkpoint_count=turnCheckpoints?.length ?? null;
          data=[row];
        }
      } else {
        assert.equal(table,pages ? 'npsc_log_pages' : 'npsc_checkpoint_entries');
        assert.equal(select,pages ? 'index:page,entries' : 'index:position,entry');
        data=indices.map(index=>pages ? {index,entries:log.slice(48*index,48*index+48)} :
          {index,entry:turnCheckpoints[index]}).reverse();
      }
      call.bytes=Buffer.byteLength(JSON.stringify(data));
      return response(data);
    }},
  });
  const account={user:{id:owner},client:{from:name=>sdk.from(name),async rpc(name) {
    calls.push({rpc:name});
    if (name==='npsc_list_characters') return {data:[{id:state.id,revision:state.revision,updatedAt:state.updatedAt}]};
    if (name==='npsc_character_manifest') return {error:{code:manifestCode}};
    throw Error('Whole-record reads and all writes are forbidden');
  }}};
  const open=()=>openCloudGameStore(account,{
    storage:{getItem:()=>state.id,setItem:(_key,id)=>selected.push(id)},
    cacheFactory:async()=>({get:id=>cache.get(id),put:(id,value)=>{cache.set(id,value);published.push(value.revision);},close(){}}),
  });
  return {open,calls,cache,published,selected,account,upgrade(){inline=false;}};
}

test('a >25 MiB save loads through bounded owner-only queries without the sync RPCs; restart checks only revision',async t=>{
  const state=fixture(true),server=backend(state),size=Buffer.byteLength(JSON.stringify(state));
  assert.ok(size>25*1024*1024);
  const store=await server.open();
  const restored=await store.load();
  assert.deepEqual(restored.log,state.log);
  assert.deepEqual(restored.turnCheckpoints,state.turnCheckpoints);
  await store.flushCache();
  assert.deepEqual(assembleCloudRecord(server.cache.get(state.id)),state);
  assert.deepEqual(server.published,[state.revision]);
  const chunks=server.calls.filter(c=>c.indices?.length);
  assert.equal(chunks[0].indices.length,4);
  const peak=Math.max(...chunks.map(c=>c.bytes));
  assert.ok(peak<1024*1024);
  assert.equal(server.calls.some(c=>c.rpc==='npsc_load_character'),false);
  store.close();
  server.calls.length=0;
  const reopened=await server.open();
  assert.deepEqual((await reopened.load()).log,state.log);
  assert.equal(reopened.loadMetrics.source,'cache');
  assert.deepEqual(server.calls.filter(c=>!c.rpc).map(c=>c.select),['revision']);
  t.diagnostic(JSON.stringify({size,chunks:chunks.length,peak,warmBytes:reopened.loadMetrics.downloadBytes}));
  reopened.close();
});

test('timeouts on the manifest and on history batches recover with smaller reads, preserving updated rows',async()=>{
  const state=fixture(),server=backend(state,{manifestCode:'57014',intercept:({indices})=>indices.length>4 ? timeout() : null});
  const store=await server.open();
  assert.deepEqual((await store.select(state.id)).log,state.log);
  assert.ok(server.calls.some(c=>c.indices?.length>4));
  state.revision++;
  state.log[0].text='수정 기록';
  state.turnCheckpoints[1].undo[0][1]='수정 기억';
  const edited=await store.select(state.id);
  assert.deepEqual(edited.log,state.log);
  assert.deepEqual(edited.turnCheckpoints,state.turnCheckpoints);
  store.close();
});

test('a concurrent rewind changes the revision, so the entire unhashed snapshot is checked again',async()=>{
  const state=fixture();
  let changed=false;
  const server=backend(state,{intercept:({indices})=>{
    if (!changed && indices.includes(0)) {
      changed=true;
      state.revision++;
      state.log=state.log.slice(0,100);
      state.log[0].text='최신 기록';
      return response([]);
    }
  }});
  const store=await server.open();
  const result=await store.select(state.id);
  await store.flushCache();
  assert.deepEqual(result.log,state.log);
  assert.deepEqual(server.published,[state.revision]);
  assert.deepEqual(server.selected,[state.id]);
  store.close();
});

test('an edit that keeps page counts identical cannot mix two revisions; deletion invalidates a warm cache',async()=>{
  const state=fixture();
  let changed=false,deleted=false;
  const server=backend(state,{intercept:({select,indices})=>{
    if (deleted && select==='revision') return response([]);
    if (!changed && indices.includes(0)) {
      changed=true;
      state.revision++;
      state.log.at(-1).text='다른 기기에서 바꾼 마지막 장면';
      state.turnCheckpoints[0].undo[0][1]='변경된 기억';
    }
  }});
  const store=await server.open();
  const result=await store.select(state.id);
  await store.flushCache();
  assert.deepEqual(result.log,state.log);
  assert.deepEqual(result.turnCheckpoints,state.turnCheckpoints);
  assert.deepEqual(server.published,[state.revision]);
  deleted=true;
  await assert.rejects(store.select(state.id),{code:'cloud_conflict'});
  assert.deepEqual(server.selected,[state.id]);
  store.close();
});

test('HTTP 504 and 413 are recoverable on table batches, but a missing checkpoint count is never treated as an empty history',async()=>{
  for (const status of [504,413]) {
    const state=fixture(),server=backend(state,{intercept:({indices})=>indices.length>4 ? response({},status) : null});
    const store=await server.open();
    assert.deepEqual((await store.load()).turnCheckpoints,state.turnCheckpoints);
    store.close();
  }
  const state=fixture(),server=backend(state,{intercept:({select})=>{
    if (!select.includes('checkpoint_count')) return;
    const {log,turnCheckpoints,...head}=state;
    return response([{revision:state.revision,log_count:log.length,head}]);
  }});
  const store=await server.open();
  await assert.rejects(store.select(state.id),{code:'cloud_sync_invalid'});
  assert.equal(server.published.length+server.selected.length,0);
  store.close();
});

test('a missing page, denied read, changed account or persistent timeout cannot publish or activate a partial slot',async()=>{
  for (const problem of ['missing','denied','identity','timeout']) {
    const state=fixture(),server=backend(state,{intercept:({indices})=>{
      if (!indices.includes(0)) return;
      if (problem==='missing') return response([]);
      if (problem==='denied') return response({code:'42501'},403);
      if (problem==='identity') server.account.user=null;
      if (problem==='timeout') return timeout();
    }});
    const store=await server.open();
    await assert.rejects(store.select(state.id),{code:{missing:'cloud_sync_invalid',denied:'cloud_unavailable',identity:'login_required',timeout:'cloud_timeout'}[problem]});
    await store.flushCache();
    assert.equal(server.published.length+server.selected.length,0);
    assert.ok(server.calls.length<20);
    store.close();
  }
});

test('older embedded checkpoints and absent versus empty histories survive without a whole-record read',async()=>{
  for (const inline of [true,false]) for (const history of ['absent','empty','full']) {
    const state=fixture();
    if (history==='absent') delete state.turnCheckpoints;
    if (history==='empty') state.turnCheckpoints=[];
    const server=backend(state,{inline}),store=await server.open();
    const result=await store.select(state.id);
    assert.deepEqual(result.turnCheckpoints,state.turnCheckpoints);
    if (inline) assert.equal(server.calls.some(c=>c.table==='npsc_checkpoint_entries'),false);
    if (inline && history==='full') {
      server.upgrade();
      state.revision++;
      state.turnCheckpoints[0].undo[0][1]='업데이트 후 첫 기록';
      assert.deepEqual((await store.select(state.id)).turnCheckpoints,state.turnCheckpoints);
      assert.ok(server.calls.some(c=>c.table==='npsc_checkpoint_entries'));
    }
    store.close();
  }
});
