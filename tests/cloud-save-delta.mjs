import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshotHead,diffHead} from '../dist/game/cloud-save-delta.js';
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
