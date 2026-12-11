import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCloudCharacterSync,assembleCloudRecord} from '../dist/game/cloud-character-sync.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {createGame} from '../dist/game/engine.js';

const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
const migrationNames=['202612110001_player_characters.sql','202612110002_large_player_records.sql','202612110003_character_delta_saves.sql','202612110004_interaction_saves.sql','202612110005_character_sync.sql'];
const migrations=await Promise.all(migrationNames.map(name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8')));
const code=expected=>error=>error.code===expected;
function character(id,{logCount=2450,checkpointCount=140}={}) {
  const state={id,version:1,revision:0,updatedAt:'2026-12-11T00:00:00Z',player:{name:'보존 검증'},ui:{draft:'입력 원문',replyMode:'practice'},
    field:{coins:20,chronicle:{characterNotes:{'검증 인물':{lines:['약속과 기억 원문']}}}},items:{stone:2},turn:200,
    log:Array.from({length:logCount},(_,i)=>({id:'log-'+i,turn:Math.floor(i/16),role:i%2?'gm':'player',place:'hall',text:'보존할 기록 '+i})),
    turnCheckpoints:Array.from({length:checkpointCount},(_,i)=>({turn:i+1,undo:[[['field','coins'],i],[['field','memo'],'과거 원문 '+i]]}))};
  if(checkpointCount===null)delete state.turnCheckpoints;
  return state;
}

test('incremental account sync preserves exact data, permissions, hashes and revision snapshots',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
    insert into auth.users values('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  for(const migration of migrations.slice(0,4))await db.exec(migration);
  async function asUser(actor,work,role=actor?'authenticated':'anon') {
    return db.transaction(async tx=>{await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actor||'']);await tx.exec('set local role '+role);return work(tx);});
  }
  const rpc=(actor,name,args)=>asUser(actor,async tx=>{
    const keys=Object.keys(args),values=Object.values(args).map((value,i)=>
      keys[i]==='p_remove' || name==='npsc_character_parts' && ['p_pages','p_checkpoints'].includes(keys[i])
        ? value : value!==null&&typeof value==='object'?JSON.stringify(value):value);
    return (await tx.query(`select public.${name}(${keys.map((key,i)=>key+'=> $'+(i+1)).join(',')}) value`,values)).rows[0].value;
  });
  const load=(state,actor=alice)=>rpc(actor,'npsc_load_character',{p_id:state.id});
  const manifest=(state,revision=null,actor=alice)=>rpc(actor,'npsc_character_manifest',{p_id:state.id,p_revision:revision});
  const parts=(state,revision,pages=[],checkpoints=[],actor=alice)=>rpc(actor,'npsc_character_parts',{p_id:state.id,p_revision:revision,p_pages:pages,p_checkpoints:checkpoints});
  async function save(state,actor=alice) {
    const {log,...head}=state,pages=[];for(let i=0;i<log.length;i+=48)pages.push(log.slice(i,i+48));
    const receipt=await rpc(actor,'npsc_save_character',{p_id:state.id,p_expected:state.revision,p_head:head,p_log_count:log.length,p_from_page:0,p_pages:pages,p_mutation:crypto.randomUUID()});
    state.revision=receipt.revision;state.updatedAt=receipt.updatedAt;return receipt;
  }
  async function reconstruct(state,actor=alice) {
    const m=await manifest(state,null,actor),logs=[],checkpoints=[];
    for(let i=0;i<m.logPages.length;i+=48){const response=await parts(state,m.revision,m.logPages.slice(i,i+48).map(p=>p.index),[],actor);assert.equal(response.revision,m.revision);for(const page of response.pages){assert.equal(page.hash,m.logPages[page.index].hash);logs[page.index]=page.entries;}}
    for(let i=0;i<m.checkpoints.length;i+=128){const response=await parts(state,m.revision,[],m.checkpoints.slice(i,i+128).map(p=>p.index),actor);for(const entry of response.checkpoints){assert.equal(entry.hash,m.checkpoints[entry.index].hash);checkpoints[entry.index]=entry.entry;}}
    assert.deepEqual(await manifest(state,m.revision,actor),{revision:m.revision,unchanged:true});
    return {...m.head,log:logs.flat(),...(m.checkpointCount===null?{}:{turnCheckpoints:checkpoints})};
  }
  const state=character('history');await save(state);
  const noCheckpoints=character('absent',{logCount:0,checkpointCount:null}),emptyCheckpoints=character('empty',{logCount:0,checkpointCount:0});
  await save(noCheckpoints);await save(emptyCheckpoints);
  const original=await load(state);
  const digestBefore=(await db.query('select md5(public.npsc_load_character($1)::text) checksum',[state.id])).rows[0].checksum;
  await db.exec(migrations[4]);

  await t.test('migration preserves whole-state checksum and generated hashes without exposing any history in unchanged replies',async()=>{
    assert.deepEqual(await load(state),original);
    assert.equal((await db.query('select md5(public.npsc_load_character($1)::text) checksum',[state.id])).rows[0].checksum,digestBefore);
    const validity=await db.query(`select (select bool_and(content_hash=md5(entries::text)) from public.npsc_log_pages) logs,(select bool_and(content_hash=md5(entry::text)) from public.npsc_checkpoint_entries) checkpoints`);
    assert.deepEqual(validity.rows[0],{logs:true,checkpoints:true});
    const m=await manifest(state);assert.equal(m.head.id,state.id);assert.equal(m.head.revision,state.revision);
    assert.equal(Object.hasOwn(m.head,'log'),false);assert.equal(Object.hasOwn(m.head,'turnCheckpoints'),false);
    assert.equal(m.logPages.length,Math.ceil(state.log.length/48));assert.equal(m.checkpoints.length,state.turnCheckpoints.length);
    assert.ok(m.logPages.every(row=>Object.keys(row).length===2 && /^[0-9a-f]{32}$/.test(row.hash)));
    const unchanged=await manifest(state,state.revision);assert.deepEqual(unchanged,{revision:state.revision,unchanged:true});assert.ok(JSON.stringify(unchanged).length<80);
    assert.deepEqual(await reconstruct(state),original);
    for(const sample of [noCheckpoints,emptyCheckpoints])assert.deepEqual(await reconstruct(sample),await load(sample));
  });

  await t.test('legacy positional inserts and all existing save paths remain compatible with generated columns',async()=>{
    state.ui.draft='구형 저장 API';await save(state);assert.deepEqual(await reconstruct(state),await load(state));
    const entry={turn:999,undo:[]};
    await db.query('insert into public.npsc_checkpoint_entries values($1,$2,$3,$4,$5)',[alice,state.id,999,JSON.stringify(entry),JSON.stringify(entry).length]);
    assert.equal((await db.query('select content_hash=md5(entry::text) ok from public.npsc_checkpoint_entries where position=999')).rows[0].ok,true);
    await db.query('delete from public.npsc_checkpoint_entries where position=999');
    await db.query('insert into public.npsc_log_pages values($1,$2,$3,$4)',[alice,state.id,999,JSON.stringify([state.log[0]])]);
    assert.equal((await db.query('select content_hash=md5(entries::text) ok from public.npsc_log_pages where page=999')).rows[0].ok,true);
    await db.query('delete from public.npsc_log_pages where page=999');
    const before=await manifest(state),logPages=[];const from=Math.floor(state.log.length/48);
    logPages.push(state.log.slice(from*48));
    const receipt=await rpc(alice,'npsc_patch_character_v2',{p_id:state.id,p_expected:state.revision,p_set:{},p_remove:[],p_checkpoint_from:null,p_checkpoints:[],p_log_count:state.log.length,p_from_page:from,p_pages:logPages,p_mutation:crypto.randomUUID(),p_paths:[{path:['field','coins'],value:25}]});
    Object.assign(state,{revision:receipt.revision,updatedAt:receipt.updatedAt});state.field.coins=25;
    const after=await manifest(state);assert.deepEqual(after.logPages,before.logPages);assert.deepEqual(after.checkpoints,before.checkpoints);assert.equal(after.head.field.coins,25);
    assert.deepEqual(await reconstruct(state),await load(state));
    const v1=await rpc(alice,'npsc_patch_character',{p_id:state.id,p_expected:state.revision,p_set:{items:{stone:3}},p_remove:[],p_checkpoint_from:null,p_checkpoints:[],p_log_count:state.log.length,p_from_page:from,p_pages:logPages,p_mutation:crypto.randomUUID()});
    Object.assign(state,{revision:v1.revision,updatedAt:v1.updatedAt});state.items.stone=3;
    const ui={...state.ui,draft:'UI만 바꾼 원문'},uiResult=await rpc(alice,'npsc_save_character',{p_id:state.id,p_expected:state.revision,p_head:{ui},p_log_count:state.log.length,p_from_page:from,p_pages:[],p_mutation:crypto.randomUUID(),p_ui_only:true});
    Object.assign(state,{revision:uiResult.revision,updatedAt:uiResult.updatedAt,ui});
    const afterUI=await manifest(state);assert.deepEqual(afterUI.logPages,before.logPages);assert.deepEqual(afterUI.checkpoints,before.checkpoints);assert.deepEqual(afterUI.head.ui,ui);assert.equal(afterUI.head.items.stone,3);
    assert.deepEqual(await reconstruct(state),await load(state));
  });

  await t.test('append, historical edits and rewind truncate only their exact changed content',async()=>{
    let before=await manifest(state);
    state.log.push({...state.log.at(-1),id:'appended',text:'추가 원문'});state.turnCheckpoints.push({turn:141,undo:[[['field','coins'],25]]});await save(state);
    let after=await manifest(state);assert.deepEqual(after.logPages.slice(0,-1),before.logPages.slice(0,-1));assert.deepEqual(after.checkpoints.slice(0,-1),before.checkpoints);
    assert.notEqual(after.logPages.at(-1).hash,before.logPages.at(-1).hash);
    before=after;state.log[17]={...state.log[17],text:'과거 편집 원문'};state.turnCheckpoints[3].undo[1][1]='수정한 과거 기억';await save(state);after=await manifest(state);
    assert.notEqual(after.logPages[0].hash,before.logPages[0].hash);assert.deepEqual(after.logPages.slice(1),before.logPages.slice(1));
    assert.notEqual(after.checkpoints[3].hash,before.checkpoints[3].hash);assert.deepEqual(after.checkpoints.filter(row=>row.index!==3),before.checkpoints.filter(row=>row.index!==3));
    assert.deepEqual(await reconstruct(state),await load(state));
    state.log=state.log.slice(0,97);state.turnCheckpoints=state.turnCheckpoints.slice(0,2);await save(state);after=await manifest(state);
    assert.equal(after.logCount,97);assert.equal(after.logPages.length,3);assert.equal(after.checkpointCount,2);assert.equal(after.checkpoints.length,2);
    await assert.rejects(parts(state,after.revision,[3],[]),code('22023'));await assert.rejects(parts(state,after.revision,[],[2]),code('22023'));
    assert.deepEqual(await reconstruct(state),await load(state));
  });

  await t.test('acknowledged client mirrors equal real SQL for root edits, nested edits, UI saves and truncation',async()=>{
    const sample=character('ack-mirror',{logCount:99,checkpointCount:4});sample.obsolete={memo:'remove'};await save(sample);
    const calls=[],sync=createCloudCharacterSync({rpc:async(name,args)=>{calls.push(name);return rpc(alice,name,args);},scope:'ack-test',cacheFactory:async()=>null});
    try {
      const initial=await sync.read(sample.id);sync.accept(sample.id,initial.record);
      let current=await load(sample);
      const base=()=>({p_id:sample.id,p_expected:current.revision,p_log_count:current.log.length,p_from_page:Math.floor(current.log.length/48),
        p_pages:current.log.length%48?[current.log.slice(Math.floor(current.log.length/48)*48)]:[],p_mutation:crypto.randomUUID()});
      const patch=()=>({...base(),p_set:{},p_remove:[],p_checkpoint_from:null,p_checkpoints:[]});
      async function commit(name,args) {
        const wire=JSON.parse(JSON.stringify(args)),receipt=await rpc(alice,name,wire);sync.acknowledge(name,wire,receipt);await sync.flush();
        current=await load(sample);calls.length=0;
        const cached=await sync.read(sample.id);assert.deepEqual(assembleCloudRecord(cached.record),current);
        assert.deepEqual(calls,['npsc_character_manifest']);assert.equal(cached.metrics.source,'cache');
      }
      await commit('npsc_patch_character',{...patch(),p_set:{items:{stone:9}},p_remove:['items','obsolete']});
      await commit('npsc_patch_character_v2',{...patch(),p_paths:[
        {path:['field','coins'],value:31},{path:['field','chronicle','memo'],value:'nested memory'},
        {path:['field','chronicle','characterNotes'],remove:true},{path:['ui','draft'],value:'nested draft'}]});
      await commit('npsc_patch_character',{...patch(),p_checkpoint_from:4,p_checkpoints:[{turn:201,undo:[[['field','coins'],31]]}]});
      await commit('npsc_patch_character',{...patch(),p_checkpoint_from:1,p_checkpoints:[]});
      await commit('npsc_patch_character',{...patch(),p_remove:['turnCheckpoints']});
      assert.equal(Object.hasOwn(current,'turnCheckpoints'),false);
      await commit('npsc_patch_character',{...patch(),p_checkpoint_from:0,p_checkpoints:[{turn:202,undo:[]}]});
      await commit('npsc_patch_character',{...patch(),p_checkpoint_from:0,p_checkpoints:[],p_from_page:1,p_log_count:49,p_pages:[current.log.slice(48,49)]});
      assert.deepEqual(current.turnCheckpoints,[]);assert.equal(current.log.length,49);
      await commit('npsc_save_character',{...base(),p_head:{ui:{draft:'UI 원문',replyMode:'practice'}},p_pages:[],p_ui_only:true});
      const {log,turnCheckpoints,...head}=current;
      await commit('npsc_save_character',{...base(),p_head:head});assert.equal(Object.hasOwn(current,'turnCheckpoints'),false);
      await commit('npsc_save_character',{...base(),p_head:{...head,turnCheckpoints:[]}});assert.deepEqual(current.turnCheckpoints,[]);
    } finally {sync.close();}
  });

  await t.test('the store acknowledges JSON wire values rather than undefined source properties',async()=>{
    const cache=new Map(),client={async rpc(name,args){try{return {data:await rpc(alice,name,args)};}catch(error){return {error};}}};
    const store=await openCloudGameStore({user:{id:alice},projectUrl:'https://test.invalid',client},{storage:null,
      cacheFactory:async()=>({get:async id=>cache.get(id),put:async(id,record)=>{cache.set(id,record);},close(){}})});
    try {
      const sample=createGame({name:'Wire 보존'});sample.turnCheckpoints=undefined;
      await store.save(sample);await store.flushCache();
      const actual=await load(sample);assert.equal(Object.hasOwn(actual,'turnCheckpoints'),false);
      assert.deepEqual(assembleCloudRecord(cache.get(sample.id)),actual);
      sample.field.memo=undefined;sample.ui.draft='wire edit';await store.save(sample);await store.flushCache();
      assert.deepEqual(assembleCloudRecord(cache.get(sample.id)),await load(sample));
    } finally {store.close();}
  });

  await t.test('a save between chunks rejects the stale revision and final manifest verification exposes the change',async()=>{
    const before=await manifest(state);await parts(state,before.revision,[0],[]);
    state.field.coins++;await save(state);
    await assert.rejects(parts(state,before.revision,[1],[]),code('40001'));
    const final=await manifest(state,before.revision);assert.notEqual(final.unchanged,true);assert.equal(final.revision,state.revision);
    assert.deepEqual(await reconstruct(state),await load(state));
  });

  await t.test('anonymous, signed-out, other-owner, deleted and direct-write access cannot bypass permissions',async()=>{
    await assert.rejects(manifest(state,null,null),code('42501'));await assert.rejects(parts(state,state.revision,[],[],null),code('42501'));
    await assert.rejects(asUser(null,tx=>tx.query('select public.npsc_character_manifest($1)',[state.id]),'authenticated'),code('28000'));
    await assert.rejects(manifest(state,null,bob),code('40001'));await assert.rejects(parts(state,state.revision,[0],[],bob),code('40001'));
    for(const table of ['npsc_log_pages','npsc_checkpoint_entries'])await assert.rejects(asUser(alice,tx=>tx.query(`delete from public.${table}`)),code('42501'));
    const own=character(state.id,{logCount:3,checkpointCount:1});own.player.name='다른 계정';await save(own,bob);
    assert.equal((await manifest(own,null,bob)).head.player.name,'다른 계정');assert.notDeepEqual(await reconstruct(own,bob),await reconstruct(state));
    const doomed=character('deleted',{logCount:2,checkpointCount:1});await save(doomed);
    await rpc(alice,'npsc_delete_character',{p_id:doomed.id,p_expected:doomed.revision,p_mutation:crypto.randomUUID()});
    await assert.rejects(manifest(doomed,doomed.revision),code('40001'));await assert.rejects(parts(doomed,doomed.revision,[],[]),code('40001'));
  });

  await t.test('bounded valid requests are sorted and invalid indexes, duplicate/null arrays and mixed revisions are rejected',async()=>{
    const response=await parts(state,state.revision,[2,0],[1,0]);assert.deepEqual(response.pages.map(row=>row.index),[0,2]);assert.deepEqual(response.checkpoints.map(row=>row.index),[0,1]);
    assert.deepEqual(await parts(state,state.revision),{revision:state.revision,pages:[],checkpoints:[]});
    for(const [pages,checkpoints] of [[null,[]],[[],null],[[null],[]],[[-1],[]],[[0,0],[]],[[],[0,0]],[[],[null]],[[[0]],[]],[Array.from({length:49},(_,i)=>i),[]],[[],Array.from({length:129},(_,i)=>i)]])await assert.rejects(parts(state,state.revision,pages,checkpoints),code('22023'));
    await assert.rejects(parts(state,null),code('22023'));await assert.rejects(manifest(state,-1),code('22023'));
    const empty=await manifest(emptyCheckpoints);await assert.rejects(parts(emptyCheckpoints,empty.revision,[0]),code('22023'));
  });

  await t.test('oversized batches can be split without making a legacy single large checkpoint unreadable',async()=>{
    const large=character('large-part',{logCount:0,checkpointCount:2});large.turnCheckpoints[0].undo.push([['field','legacyMemo'],'x'.repeat(9*1024*1024)]);await save(large);
    const m=await manifest(large);assert.ok(JSON.stringify(m).length<5000);
    await assert.rejects(parts(large,m.revision,[],[0,1]),code('54000'));
    const single=await parts(large,m.revision,[],[0]);assert.deepEqual(single.checkpoints[0].entry,large.turnCheckpoints[0]);assert.equal(single.checkpoints[0].hash,m.checkpoints[0].hash);
    const last=await parts(large,m.revision,[],[1]);assert.deepEqual(last.checkpoints[0].entry,large.turnCheckpoints[1]);
    assert.deepEqual(await manifest(large,m.revision),{revision:m.revision,unchanged:true});
  });
});
