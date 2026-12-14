import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotHead,diffHead,snapshotCheckpoints} from '../dist/game/cloud-save-delta.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {createGame} from '../dist/game/engine.js';

test('delta snapshots detect in-place edits, deletions and exact checkpoint suffix changes',()=>{
  const state={version:1,player:{notes:['記憶']},field:{note:'保留'},turnCheckpoints:[{turn:1,undo:[]},{turn:2,undo:[]}],log:[],revision:3};
  const before=snapshotHead(state);
  state.player.notes.push('new');delete state.field;state.revision++;
  state.turnCheckpoints[1].undo.push([['field','note'],'old']);
  const patch=diffHead(before,snapshotHead(state));
  assert.deepEqual({...patch.p_set},{player:state.player});assert.deepEqual(patch.p_remove,['field']);
  assert.equal(patch.p_checkpoint_from,1);assert.deepEqual(patch.p_checkpoints,[state.turnCheckpoints[1]]);
  assert.equal(diffHead(snapshotHead(state),snapshotHead(state)).p_checkpoint_from,null);
  const last=snapshotHead(state);state.turnCheckpoints=[];
  assert.equal(diffHead(last,snapshotHead(state)).p_checkpoint_from,0);
  const empty=snapshotHead(state);delete state.turnCheckpoints;
  assert.deepEqual(diffHead(empty,snapshotHead(state)).p_remove,['turnCheckpoints']);
});

test('an older backend falls back once without losing fields or advancing snapshots on failure',async()=>{
  const state=createGame({name:'보존 확인'});state.revision=1;
  const calls=[];let fail=false;
  const store=await openCloudGameStore({user:{id:'test'},client:{async rpc(name,args){
    calls.push({name,args});
    if(name==='npsc_list_characters')return {data:[{id:state.id,revision:1,updatedAt:state.updatedAt}]};
    if(name==='npsc_load_character')return {data:structuredClone(state)};
    if(name==='npsc_character_manifest')return {error:{code:'PGRST202'}};
    if(name==='npsc_patch_character' || name==='npsc_patch_character_v2')return {error:{code:'PGRST202'}};
    if(fail)return {error:{code:'57014'}};
    return {data:{revision:args.p_expected+1,updatedAt:new Date().toISOString()}};
  }}},{storage:null});
  const loaded=await store.select(state.id);const before=loaded.revision;
  loaded.ui.draft='살아 있는 기억';await store.save(loaded);
  assert.equal(loaded.revision,before+1);
  await store.save(loaded);
  assert.equal(calls.filter(c=>c.name==='npsc_patch_character').length,1);
  fail=true;const rev=loaded.revision;
  await assert.rejects(store.save(loaded),e=>JSON.parse(e.recoveryBackup).state.ui.draft==='살아 있는 기억');
  assert.equal(loaded.revision,rev);
});

test('nested deltas preserve untouched memories, distinguish deletion from null and replace arrays exactly',()=>{
  const state={field:{coins:90,chronicle:{notes:'기억'.repeat(10000)},mail:{draft:'남길 초안',old:'삭제할 값'},rows:[1,2]},items:{a:2},log:[]};
  const original=structuredClone(state),before=snapshotHead(state);
  state.field.coins=80;state.items.a=3;delete state.field.mail.old;state.field.mail.empty=null;state.field.rows=[2];
  const patch=diffHead(before,snapshotHead(state),{nested:true});
  assert.ok(!Object.hasOwn(patch.p_set,'field'));
  assert.ok(JSON.stringify(patch).length<1000);
  const applied=structuredClone(original);
  Object.assign(applied,patch.p_set);
  for(const change of patch.p_paths){let parent=applied;for(const key of change.path.slice(0,-1))parent=parent[key];if(change.remove)delete parent[change.path.at(-1)];else parent[change.path.at(-1)]=change.value;}
  assert.deepEqual(applied,state);
  assert.equal(applied.field.chronicle.notes,original.field.chronicle.notes);
});

test('immutable checkpoint snapshots serialize once, freeze nested history, and accept replacement entries',t=>{
  const state={turnCheckpoints:[{turn:1,undo:[[['field','history'],{lines:['exact memory']}]]}]};
  const stringify=JSON.stringify,calls=[];
  t.mock.method(JSON,'stringify',function(value,...args){calls.push(value);return stringify.call(this,value,...args);});
  const first=snapshotCheckpoints(state,{immutableCheckpoints:true});
  const again=snapshotCheckpoints(state,{immutableCheckpoints:true});
  assert.deepEqual(again,first);assert.equal(calls.length,1);
  assert.ok(Object.isFrozen(state.turnCheckpoints[0].undo[0][1].lines));
  assert.throws(()=>state.turnCheckpoints[0].undo[0][1].lines.push('lost edit'),TypeError);
  state.turnCheckpoints[0]={...state.turnCheckpoints[0],undo:[...state.turnCheckpoints[0].undo,[['field','coins'],10]]};
  const changed=snapshotCheckpoints(state,{immutableCheckpoints:true});
  assert.notDeepEqual(changed,first);assert.equal(calls.length,2);
});

test('immutable caching falls back for dynamic JSON objects without freezing their owners',()=>{
  let value=1;
  const dynamic={toJSON:()=>value},entry={turn:1,undo:[[['field','value'],dynamic]]},state={turnCheckpoints:[entry]};
  const before=snapshotCheckpoints(state,{immutableCheckpoints:true});value=2;
  assert.notDeepEqual(snapshotCheckpoints(state,{immutableCheckpoints:true}),before);
  assert.equal(Object.isFrozen(entry),false);
});

test('loaded account UI saves do not traverse history and load diagnostics cannot break loading',async()=>{
  const state=createGame({name:'계정 초안'});state.revision=1;
  const calls=[],store=await openCloudGameStore({user:{id:'ui-test'},client:{async rpc(name,args){
    calls.push({name,args});
    if(name==='npsc_list_characters')return {data:[{id:state.id,revision:1,updatedAt:state.updatedAt}]};
    if(name==='npsc_load_character')return {data:structuredClone(state)};
    if(name==='npsc_character_manifest')return {error:{code:'PGRST202'}};
    return {data:{revision:args.p_expected+1,updatedAt:new Date().toISOString()}};
  }}},{storage:null,immutableCheckpoints:true,onLoadMetrics(){throw Error('diagnostics failure');}});
  const loaded=await store.select(state.id),entry=loaded.log[0];
  Object.defineProperty(entry,'text',{get(){assert.fail('UI save must not validate journal entries');},configurable:true});
  await store.saveUI(loaded,{...loaded.ui,draft:'새 초안'});
  assert.equal(loaded.revision,2);
  assert.equal(calls.at(-1).args.p_ui_only,true);assert.deepEqual(calls.at(-1).args.p_pages,[]);
  assert.ok(['restore','rpc','snapshot','source','total','cacheRead','syncRequests','downloadBytes'].every(key=>Object.hasOwn(store.loadMetrics,key)));
  assert.equal(store.loadMetrics.source,'cloud');
  assert.ok(store.loadMetrics.total>=0);store.close();
});

test('immutable cloud snapshots share sealed checkpoints and compare replacements by content',t=>{
  const old={turn:1,undo:[[['field','memory'],['지난 기록']]]},last={turn:2,undo:[]};
  const state={turnCheckpoints:[old,last]},options={immutableCheckpoints:true};
  const stringify=JSON.stringify;
  let oldEncodings=0;
  t.mock.method(JSON,'stringify',function(value,...args){
    if(value===old)oldEncodings++;
    return stringify.call(this,value,...args);
  });
  const before=snapshotHead(state,options);
  assert.equal(before.checkpoints[0],old);
  assert.ok(Object.isFrozen(old.undo[0][1]));
  state.turnCheckpoints[1]=structuredClone(last);
  assert.equal(diffHead(before,snapshotHead(state,options)).p_checkpoint_from,null);
  state.turnCheckpoints[1]={turn:2,undo:[[['field','coins'],9]]};
  const diff=diffHead(before,snapshotHead(state,options));
  assert.equal(diff.p_checkpoint_from,1);
  assert.deepEqual(diff.p_checkpoints,[state.turnCheckpoints[1]]);
  assert.equal(oldEncodings,0);
  assert.equal(diffHead(before,snapshotHead({turnCheckpoints:[old]},options)).p_checkpoint_from,1);
});
