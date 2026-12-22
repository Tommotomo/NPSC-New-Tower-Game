import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createGame} from '../dist/game/engine.js';
import {openCloudGameStore} from '../dist/game/cloud-game-store.js';
import {exportGameBackup} from '../dist/game/save-backup.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {createDiaryWriter} from '../dist/ui/residence-actions.js';
import {setImmediate as flush} from 'node:timers/promises';
import {captureTurnDomain,mergeTurnCheckpoint,rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {checkAccountConfig} from '../dist/game/account-config-check.js';
import {accountView} from '../dist/ui/account.js';
import {scopedAccountStorage} from '../dist/game/account-storage.js';
import {createAccountHistory} from '../dist/game/account-history.js';

const alice='11111111-1111-4111-8111-111111111111',bob='22222222-2222-4222-8222-222222222222';
const memory=()=>{const values=new Map();return {getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
const migrations=(await Promise.all(['202612110001_player_characters.sql','202612110002_large_player_records.sql','202612110003_character_delta_saves.sql','202612110004_interaction_saves.sql'].map(name=>readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8')))).join('\n');

test('PostgreSQL: account ownership, cloud revisions, paged logs and device locks',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;
    create table auth.users(id uuid primary key);
    insert into auth.users values('${alice}'),('${bob}');
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  await db.exec(migrations);
  async function asUser(id,work){return db.transaction(async tx=>{await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[id || '']);await tx.exec('set local role '+(id ? 'authenticated' : 'anon'));return work(tx);});}
  function account(id) {
    const calls=[];
    const value={user:{id},calls,client:{async rpc(name,args){
      assert.match(name,/^npsc_[a-z_0-9]+$/);calls.push({name,args:structuredClone(args)});
      try {return {data:await asUser(value.user.id,async tx=>{
        const keys=Object.keys(args),sql=`select public.${name}(${keys.map((key,i)=>key+'=> $'+(i+1)).join(',')}) as value`;
        return (await tx.query(sql,Object.values(args).map((item,i)=>keys[i]==='p_remove' ? item : typeof item==='object' && item!==null ? JSON.stringify(item) : item))).rows[0].value;
      }),error:null};} catch(error){return {data:null,error};}
    }}};
    return value;
  }
  const a=account(alice),b=account(bob);
  const first=await openCloudGameStore(a,{storage:memory()}),second=await openCloudGameStore(a,{storage:memory()}),other=await openCloudGameStore(b,{storage:memory()});
  const state=createGame({name:'민하'}),another=createGame({name:'유리'});

  await t.test('each account owns several characters; another device loads the same full record',async()=>{
    await first.save(state);await first.save(another);
    assert.equal(state.revision,1);
    assert.equal((await second.refresh()).length,2);
    const loaded=await second.select(state.id);
    assert.deepEqual(loaded.player,state.player);assert.deepEqual(loaded.log,state.log);assert.equal(loaded.id,state.id);
    assert.equal((await other.refresh()).length,0);
    await assert.rejects(other.select(state.id));
    assert.equal(await asUser(bob,async tx=>(await tx.query('select count(*)::int n from public.npsc_log_pages')).rows[0].n),0);
  });
  await t.test('anonymous reads and direct writes cannot bypass account authorization',async()=>{
    await assert.rejects(asUser(null,tx=>tx.query('select public.npsc_list_characters()')),/permission denied/);
    await assert.rejects(asUser(alice,tx=>tx.query("update public.npsc_characters set head='{}'")),/permission denied/);
    await assert.rejects(asUser(bob,tx=>tx.query('select public.npsc_delete_character($1,1,$2)',[state.id,crypto.randomUUID()])),/save_conflict/);
    assert.equal((await second.select(state.id)).player.name,'민하');
  });
  await t.test('a stale device cannot overwrite a newer save, and gets an exact recovery backup',async()=>{
    const stale=await second.select(state.id);
    state.ui.draft='첫 기기에서 저장';await first.saveUI(state,state.ui);
    stale.ui.draft='다른 기기의 초안';
    await assert.rejects(second.saveUI(stale,stale.ui),failure=>{
      assert.equal(failure.code,'cloud_conflict');assert.equal(JSON.parse(failure.recoveryBackup).state.ui.draft,'다른 기기의 초안');return true;
    });
    assert.equal((await second.select(state.id)).ui.draft,'첫 기기에서 저장');
  });
  await t.test('sealed log pages are reused, UI saves upload none, and historical edits rewrite the right pages',async()=>{
    for(let i=0;i<110;i++)state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:'지난 모험 '+i});
    state.turn++;await first.save(state);
    const original=state.log.map(line=>line.text);
    state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:'새 모험'});
    await first.save(state);
    const append=a.calls.findLast(call=>call.name==='npsc_patch_character_v2');
    assert.ok(append.args.p_from_page>=2);assert.equal(append.args.p_pages.length,1);
    state.ui.draft='UI만 변경';await first.saveUI(state,state.ui);
    const ui=a.calls.findLast(call=>call.name==='npsc_save_character');assert.equal(ui.args.p_ui_only,true);assert.deepEqual(ui.args.p_pages,[]);
    state.log[3]={...state.log[3],text:'수정한 지난 기록'};await first.save(state,{changedLogIndex:3});
    const loaded=await second.select(state.id);
    assert.equal(loaded.log[3].text,'수정한 지난 기록');assert.equal(loaded.log.at(-1).text,'새 모험');assert.equal(loaded.log[50].text,original[50]);
  });
  await t.test('the original slot ID and world seed survive a device-to-account migration',async()=>{
    const local=createGame({name:'기존 등반자'});local.revision=82;
    const migrated=await first.migrateSlot(exportGameBackup(local));
    assert.equal(migrated.id,local.id);assert.equal(migrated.revision,1);assert.equal(local.revision,82);
    assert.deepEqual(migrated.tower,local.tower);
    await assert.rejects(first.migrateSlot(exportGameBackup(local)),/이미 계정/);
    const imported=await first.importSlot(exportGameBackup(local));assert.notEqual(imported.id,local.id);
  });
  await t.test('long rewind history above the former 8 MiB head limit survives a complete cloud round trip',async()=>{
    const long=createGame({name:'긴 모험'});long.turn=1000;
    long.turnCheckpoints=Array.from({length:1000},(_,i)=>({turn:i+1,undo:[[['field','savedNote'],'지난 모험의 기록 '.repeat(450)+i]]}));
    const {log,...head}=long;
    assert.ok(Buffer.byteLength(JSON.stringify(head))>8*1024*1024);
    for(let i=0;i<1500;i++)long.log.push({id:crypto.randomUUID(),role:'system',place:long.place,turn:long.turn,text:'긴 모험의 일지 '+i});
    await first.save(long);
    const restored=await second.select(long.id);
    assert.deepEqual(restored.turnCheckpoints,long.turnCheckpoints);
    assert.deepEqual(restored.log,long.log);
    assert.deepEqual(restored.player,long.player);
    long.turn++;
    long.turnCheckpoints.push({turn:long.turn,undo:[[['clock','elapsedMinutes'],long.clock.elapsedMinutes]]});
    long.field.savedNote='기억은 그대로 보존';
    const originalHistory=structuredClone(long.turnCheckpoints);
    await first.save(long);
    const patch=a.calls.findLast(call=>call.name==='npsc_patch_character_v2');
    assert.equal(patch.args.p_checkpoint_from,1000);
    assert.equal(patch.args.p_checkpoints.length,1);
    assert.ok(Buffer.byteLength(JSON.stringify(patch.args))<Buffer.byteLength(JSON.stringify(head))/10);
    assert.deepEqual((await second.select(long.id)).turnCheckpoints,originalHistory);
    long.turnCheckpoints[600].undo[0][1]='예전 기억 직접 수정';
    await first.save(long);
    assert.equal(a.calls.findLast(call=>call.name==='npsc_patch_character_v2').args.p_checkpoint_from,600);
    assert.deepEqual((await second.select(long.id)).turnCheckpoints,long.turnCheckpoints);
    long.turnCheckpoints=long.turnCheckpoints.slice(0,700);
    await first.save(long);
    assert.deepEqual((await second.select(long.id)).turnCheckpoints,long.turnCheckpoints);
    delete long.field.savedNote;
    delete long.turnCheckpoints;
    await first.save(long);
    const final=await second.select(long.id);
    assert.equal(final.turnCheckpoints,undefined);
    assert.equal(final.field.savedNote,undefined);
    assert.deepEqual(final.log,long.log);
    assert.deepEqual(final.player,long.player);
    const config=(await db.query("select proname,proconfig from pg_proc where proname in ('npsc_save_character','npsc_load_character','npsc_list_characters')")).rows;
    for(const fn of config)assert.equal(fn.proconfig?.includes('statement_timeout=60s') ?? false,fn.proname!=='npsc_list_characters');
  });
  await t.test('only one device may request a paid reply for a character',async()=>{
    const pending=createGame({name:'장면 잠금'});
    advanceScene(pending,{kind:'act',text:'주변을 살핀다.',expectedTurn:pending.turn},true);
    await first.save(pending);const stale=await second.select(pending.id);
    let entered,finish;const started=new Promise(resolve=>entered=resolve),waiting=new Promise(resolve=>finish=resolve);
    const work=first.reply(pending.id,pending.pendingReply.id,async()=>{entered();await waiting;pending.ui.draft='잠금 주인 초안';await first.saveUI(pending,pending.ui);});
    await started;
    await assert.rejects(second.reply(stale.id,stale.pendingReply.id,()=>assert.fail('duplicate model call')),/다른 기기/);
    await assert.rejects(second.saveUI(stale,{...stale.ui,draft:'경쟁 초안'}),/다른 기기/);
    finish();await work;
    const loaded=await second.select(pending.id);assert.equal(loaded.ui.draft,'잠금 주인 초안');
    await second.reply(loaded.id,loaded.pendingReply.id,async()=>{});
  });
  await t.test('자동 일기는 장면 저장과 잠금 해제 후 한 번만 저장하고 요청한다',async()=>{
    for (const [mate,hour,minute,wait] of [
      ['모세',8,50,'24시간'],['사현서',8,59,'5분'],
    ]) {
      const device=account(alice);
      const rpc=device.client.rpc;
      const events=[];
      const unlock=Promise.withResolvers(),started=Promise.withResolvers();
      device.client.rpc=async(name,args)=>{
        if (name==='npsc_release_reply') {
          started.resolve();
          await unlock.promise;
          const result=await rpc(name,args);
          events.push('released');
          return result;
        }
        if (name==='npsc_patch_character_v2') events.push(args.p_claim?'prepare':args.p_lease?'scene':'diary');
        return rpc(name,args);
      };
      const store=await openCloudGameStore(device,{storage:memory()});
      let game=createGame({name:'일기 검수',homeCity:'bellgate'});
      const floors=Array.from({length:24},(_,i)=>i);
      game.place='tower0';
      game.visited=[...new Set([...game.visited,'bellgate',...floors.map(n=>'tower'+n)])];
      game.discovered=[...new Set([...game.discovered,...game.visited])];
      Object.assign(game.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
        clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
      game.tower.yard.home={mate,solo:false};
      game.clock.elapsedMinutes=40*1440+(hour-8)*60+minute;
      await store.save(game);
      advanceScene(game,{kind:'act',text:'/대기 '+wait,expectedTurn:game.turn},true);
      await store.save(game,{claimReply:true});
      const before=structuredClone(game);
      let saving=Promise.resolve();
      const update=change=>saving=saving.then(async()=>{
        const next=structuredClone(game);
        if (change(next)?.skipSave) return false;
        await store.save(next);
        game=next;
        return true;
      });
      const writer=createDiaryWriter({read:()=>game,getStore:()=>store,update,
        selectModel:()=>({ready:true}),onWriting:()=>{},onFallback:()=>events.push('failure'),
        client:{async letter(){
          events.push('letter');
          return {text:JSON.stringify({version:1,signature:mate,paragraphs:['어제 적어 두신 글을 다시 읽었어요. 내일도 함께 걸어요.'],gist:'편지'})};
        }}});
      let writing,duplicate;
      const scene=store.reply(game.id,game.pendingReply.id,async()=>{
        await update(s=>finishScene(s,s.pendingReply.id));
        writing=writer.tick(before);
        duplicate=writer.tick(before);
      });
      await started.promise;
      await flush();
      assert.deepEqual(events,['prepare','scene']);
      assert.equal((await second.select(game.id)).turn,1);
      unlock.resolve();
      await scene;
      await Promise.all([writing,duplicate]);
      assert.deepEqual(events,['prepare','scene','released','diary','letter','diary']);
      const loaded=await second.select(game.id);
      assert.equal(loaded.tower.yard.annex.diary.length,1);
      const [entry]=loaded.tower.yard.annex.diary;
      assert.equal(entry.writtenAt,'09:00');
      assert.equal(entry.fromAi,true);
      assert.equal(loaded.revision,5);
      assert.ok(!loaded.pendingReply);
      store.close();
    }
  });
  await t.test('기존 초안 저장과 잠금 해제, 새 초안 저장의 순서가 뒤바뀌지 않는다',async()=>{
    const device=account(alice),rpc=device.client.rpc;
    const saved=Promise.withResolvers(),saving=Promise.withResolvers();
    const released=Promise.withResolvers(),releasing=Promise.withResolvers();
    const events=[];
    device.client.rpc=async(name,args)=>{
      if (name==='npsc_save_character' && args.p_ui_only) {
        if (args.p_lease) {events.push('draft');saving.resolve();await saved.promise;}
        else events.push('later');
      }
      if (name==='npsc_release_reply') {events.push('release');releasing.resolve();await released.promise;}
      return rpc(name,args);
    };
    const store=await openCloudGameStore(device,{storage:memory()});
    const slot=createGame({name:'연속 저장'}),otherSlot=createGame({name:'다른 캐릭터'});
    await store.save(slot);
    let draft;
    const work=store.reply(slot.id,'refresh',async()=>{
      draft=store.saveUI(slot,{...slot.ui,draft:'먼저'});
      await saving.promise;
    },slot.revision);
    await saving.promise;
    await flush();
    assert.deepEqual(events,['draft']);
    saved.resolve();
    await draft;
    await releasing.promise;
    const later=store.saveUI(slot,{...slot.ui,draft:'나중'});
    await store.save(otherSlot);
    assert.deepEqual(events,['draft','release']);
    released.resolve();
    await Promise.all([work,later]);
    assert.deepEqual(events,['draft','release','later']);
    assert.equal((await second.select(slot.id)).ui.draft,'나중');
    store.close();
  });
  await t.test('잠금 해제 응답만 유실되면 같은 키로 재확인하고 장면을 다시 요청하지 않는다',async()=>{
    const device=account(alice),rpc=device.client.rpc;
    const releases=[];
    device.client.rpc=async(name,args)=>{
      const result=await rpc(name,args);
      if (name==='npsc_release_reply') {
        releases.push(args.p_lease);
        if (releases.length===1) throw Error('lost response');
      }
      return result;
    };
    const store=await openCloudGameStore(device,{storage:memory()});
    const game=createGame({name:'재시도'});
    await store.save(game);
    let runs=0,followup;
    await store.reply(game.id,'refresh',async()=>{
      runs++;
      followup=store.afterReply(game.id,()=>releases.length);
    },game.revision);
    assert.equal(await followup,2);
    assert.equal(releases[0],releases[1]);
    assert.equal(runs,1);
    store.close();
  });
  await t.test('deletion leaves a tombstone so an offline device cannot resurrect a character',async()=>{
    const stale=await second.select(another.id);
    await first.deleteSlot(another.id,{expectedRevision:another.revision});
    await assert.rejects(second.save(stale),/다른 기기/);
    stale.revision=0;
    await assert.rejects(other.select(another.id));
    const fresh=await openCloudGameStore(a,{storage:memory()});await assert.rejects(fresh.save(stale),/다른 기기/);
    assert.ok(!(await first.refresh()).some(record=>record.id===another.id));
  });
  await t.test('an in-memory stale revision keeps a recovery backup without sending a request',async()=>{
    const current=await first.select(state.id),stale=structuredClone(current);
    await first.saveUI(current,{...current.ui,draft:'최신 초안'});
    stale.ui.draft='아직 보관할 초안';const sent=a.calls.length;
    await assert.rejects(first.save(stale),failure=>JSON.parse(failure.recoveryBackup).state.ui.draft==='아직 보관할 초안');
    assert.equal(a.calls.length,sent);
  });
  await t.test('malformed pages and nullable flags roll back; retried mutation receipts do not write twice',async()=>{
    const fresh=createGame({name:'원자성 검증'}),{log,...head}=fresh;
    const args={p_id:fresh.id,p_expected:0,p_head:head,p_log_count:log.length,p_from_page:0,p_pages:[log],p_mutation:crypto.randomUUID()};
    const bad=await a.client.rpc('npsc_save_character',{...args,p_pages:[]});assert.equal(bad.error.code,'22023');
    assert.equal((await a.client.rpc('npsc_load_character',{p_id:fresh.id})).data,null);
    const first=await a.client.rpc('npsc_save_character',args),retry=await a.client.rpc('npsc_save_character',args);
    assert.equal(first.error,null);assert.deepEqual(retry.data,first.data);
    const invalid=await a.client.rpc('npsc_save_character',{...args,p_expected:1,p_mutation:crypto.randomUUID(),p_ui_only:null});
    assert.equal(invalid.error.code,'22023');assert.equal((await a.client.rpc('npsc_load_character',{p_id:fresh.id})).data.revision,1);
  });
  await t.test('a switched account invalidates every old store before another write',async()=>{
    const scoped=account(alice),store=await openCloudGameStore(scoped,{storage:memory()}),record=await store.select(state.id);
    scoped.user={id:bob};await assert.rejects(store.save(record),/계정이 바뀌었어/);await assert.rejects(store.exportSlot(record.id),/계정이 바뀌었어/);
    assert.equal((await other.refresh()).length,0);
  });
  await t.test('delta saves enforce ownership, revisions, leases and atomic validation',async()=>{
    const source=await first.select(state.id);
    source.ui.draft='변경분 원자성';await first.save(source);
    const call=a.calls.findLast(call=>call.name==='npsc_patch_character_v2'),args=call.args;
    const receipt=await a.client.rpc(call.name,args);
    assert.equal(receipt.error,null);assert.equal(receipt.data.revision,source.revision);
    assert.equal((await b.client.rpc(call.name,{...args,p_mutation:crypto.randomUUID()})).error.code,'40001');
    assert.equal((await a.client.rpc(call.name,{...args,p_mutation:crypto.randomUUID()})).error.code,'40001');
    const invalid=await a.client.rpc(call.name,{...args,p_expected:source.revision,p_mutation:crypto.randomUUID(),p_checkpoint_from:999999,p_checkpoints:[]});
    assert.equal(invalid.error.code,'22023');
    assert.equal((await second.select(source.id)).revision,source.revision);
    await assert.rejects(asUser(null,tx=>tx.query('select public.npsc_patch_character($1,1,$2,$3,null,$4,1,0,$5,$6)',[source.id,{},[],[],[],crypto.randomUUID()])),/permission denied/);
  });
  await t.test('saving a new pending scene also claims its lease atomically without another claim request',async()=>{
    const scene=createGame({name:'즉시 전송'});await first.save(scene);
    advanceScene(scene,{kind:'act',text:'주변을 살핀다.',expectedTurn:scene.turn},true);
    const start=a.calls.length;await first.save(scene,{claimReply:true});
    const call=a.calls.at(-1);assert.equal(call.name,'npsc_patch_character_v2');assert.ok(call.args.p_claim);
    assert.equal((await a.client.rpc(call.name,call.args)).error,null,'a lost-response retry retains the same lease');
    const competing=await second.select(scene.id);
    await assert.rejects(second.reply(competing.id,competing.pendingReply.id,()=>assert.fail('duplicate reply')),/다른 기기/);
    const claimsBefore=a.calls.filter(call=>call.name==='npsc_claim_reply').length;
    await first.reply(scene.id,scene.pendingReply.id,async()=>{
      scene.ui.draft='입력 보존';await first.saveUI(scene,scene.ui);
    });
    assert.equal(a.calls.filter(call=>call.name==='npsc_claim_reply').length,claimsBefore);
    const loaded=await second.select(scene.id);await second.reply(loaded.id,loaded.pendingReply.id,async()=>{});
    const before=await first.select(scene.id);
    const invalid=await a.client.rpc(call.name,{...call.args,p_expected:before.revision,p_mutation:crypto.randomUUID(),p_claim:crypto.randomUUID(),p_reply_id:'wrong-reply'});
    assert.equal(invalid.error.code,'40001');
    assert.deepEqual(await first.select(scene.id),before,'failed claim rolls back the staged save too');
  });
  await t.test('ordinary edits leave archived checkpoint rows untouched and legacy full saves still work',async()=>{
    const record=createGame({name:'분리 보관'});record.turn=30;
    record.turnCheckpoints=Array.from({length:30},(_,i)=>({turn:i+1,undo:[[['field','coins'],i]]}));
    await first.save(record);
    const archived=async()=> (await db.query('select position,ctid::text,entry from public.npsc_checkpoint_entries where character_id=$1 order by position',[record.id])).rows;
    const original=await archived();
    record.field.coins+=1;await first.save(record);
    assert.deepEqual(await archived(),original);
    assert.equal((await db.query("select head ? 'turnCheckpoints' contained from public.npsc_characters where id=$1",[record.id])).rows[0].contained,false);
    assert.equal(await asUser(bob,async tx=>(await tx.query('select count(*)::int n from public.npsc_checkpoint_entries')).rows[0].n),0);
    await assert.rejects(asUser(alice,tx=>tx.query('delete from public.npsc_checkpoint_entries')),/permission denied/);
    const {log,...head}=record;
    const legacy=await a.client.rpc('npsc_save_character',{p_id:record.id,p_expected:record.revision,p_head:head,p_log_count:log.length,p_from_page:0,p_pages:[log],p_mutation:crypto.randomUUID()});
    assert.equal(legacy.error,null);assert.deepEqual((await second.select(record.id)).turnCheckpoints,record.turnCheckpoints);
    await first.deleteSlot(record.id,{expectedRevision:legacy.data.revision});assert.equal((await archived()).length,0);
  });
  await t.test('immutable account histories survive staged play, menu merge, import, rewind and conflict backups',async()=>{
    const store=await openCloudGameStore(account(alice),{storage:memory(),immutableCheckpoints:true});
    const record=createGame({name:'불변 기록'});
    for(let i=0;i<3;i++)advanceScene(record,{kind:'act',text:'정확한 장면',expectedTurn:record.turn},false);
    await store.save(record);assert.ok(Object.isFrozen(record.turnCheckpoints[0].undo));
    const checkpoint=record.turnCheckpoints.at(-1),before=captureTurnDomain(record);
    record.field.coins++;mergeTurnCheckpoint(record,before);await store.save(record);
    assert.notEqual(record.turnCheckpoints.at(-1),checkpoint);
    const loaded=await store.select(record.id);assert.deepEqual(loaded,record);assert.ok(Object.isFrozen(loaded.turnCheckpoints[0]));
    const imported=await store.importSlot(exportGameBackup(loaded));assert.deepEqual(imported.turnCheckpoints,loaded.turnCheckpoints);
    const outcome=rewindToBeforeTurn(imported,turnRewindTarget(imported,2));
    await store.save(imported,{changedLogIndex:outcome.changedLogIndex});assert.equal(imported.turn,1);
    advanceScene(imported,{kind:'act',text:'이어서 진행',expectedTurn:imported.turn},true);
    await store.save(imported,{claimReply:true});await store.releasePreparedReply(imported.id);
    assert.deepEqual(await store.select(imported.id),imported);
    const stale=structuredClone(imported);await store.saveUI(imported,{...imported.ui,draft:'새 입력'});
    await assert.rejects(store.save(stale),error=>{
      assert.equal(error.code,'cloud_conflict');assert.deepEqual(JSON.parse(error.recoveryBackup).state,stale);return true;
    });
    store.close();
  });
  await t.test('lost network responses preserve a backup and can be recovered from the committed server revision',async()=>{
    const target=account(alice),store=await openCloudGameStore(target,{storage:memory()}),record=await store.select(state.id);
    const send=target.client.rpc;target.client.rpc=async(name,args)=>{const result=await send(name,args);if(name==='npsc_save_character' && !result.error)throw new TypeError('connection dropped');return result;};
    const revision=record.revision;record.ui.draft='응답을 못 받은 저장';
    await assert.rejects(store.saveUI(record,record.ui),failure=>Boolean(failure.recoveryBackup));assert.equal(record.revision,revision);
    target.client.rpc=send;const committed=await store.select(record.id);assert.equal(committed.revision,revision+1);assert.equal(committed.ui.draft,'응답을 못 받은 저장');
  });
});

test('checkpoint migration reconstructs existing production-format records exactly',async t=>{
  const db=new PGlite();t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);
    insert into auth.users values('${alice}');create function auth.uid() returns uuid language sql stable as $$select '${alice}'::uuid$$;`);
  for(const name of ['202612110001_player_characters.sql','202612110002_large_player_records.sql','202612110003_character_delta_saves.sql'])
    await db.exec(await readFile(new URL('../supabase/migrations/'+name,import.meta.url),'utf8'));
  const record=createGame({name:'기존 기록'});record.turn=3;record.revision=1;
  record.turnCheckpoints=[{turn:1,undo:[[['field','coins'],42]]},{turn:3,undo:[[['field','savedNote'],'기억을 유지한다']]}];
  const {log,...head}=record;
  await db.query('insert into public.npsc_characters(owner_id,id,head,revision,log_count) values($1,$2,$3,1,$4)',[alice,record.id,JSON.stringify(head),log.length]);
  await db.query('insert into public.npsc_log_pages values($1,$2,0,$3)',[alice,record.id,JSON.stringify(log)]);
  const before=(await db.query('select public.npsc_load_character($1) data',[record.id])).rows[0].data;
  await db.exec(await readFile(new URL('../supabase/migrations/202612110004_interaction_saves.sql',import.meta.url),'utf8'));
  const after=(await db.query('select public.npsc_load_character($1) data',[record.id])).rows[0].data;
  assert.deepEqual(after,before);
  assert.equal((await db.query('select count(*)::int n from public.npsc_checkpoint_entries')).rows[0].n,2);
});

test('database timeouts explain the actual failure and retain the exact recovery backup',async()=>{
  const store=await openCloudGameStore({user:{id:alice},client:{rpc:async name=>name==='npsc_list_characters' ? {data:[],error:null} : {data:null,error:{code:'57014',message:'private database details'}}}},{storage:memory()});
  const state=createGame({name:'시간 초과 복구'});
  await assert.rejects(store.save(state),error=>{
    assert.equal(error.code,'cloud_timeout');assert.match(error.message,/서버 처리 시간/);assert.doesNotMatch(error.message,/private database/);
    assert.equal(error.detail,'원인: 기록 저장 · 응답 시간 초과 (57014)');
    assert.doesNotMatch(error.detail,/private database/);
    assert.deepEqual(JSON.parse(error.recoveryBackup).state,state);return true;
  });
});

test('stale JWT (HTTP 401 / PGRST303) auto-refreshes once, and unrecoverable save failures attach safe diagnostic details',async()=>{
  // 1) 만료 직전 토큰으로 자동 저장이 먼저 실행되면 세션을 1회 갱신하고 무중단 성공한다
  let saveAttempts=0,refreshes=0;
  const recoveringStore=await openCloudGameStore({
    user:{id:alice},
    client:{
      auth:{async refreshSession(){refreshes++;return {data:{session:{user:{id:alice}}},error:null};}},
      async rpc(name){
        if (name==='npsc_list_characters') return {data:[],error:null,status:200};
        saveAttempts++;
        if (saveAttempts===1) return {data:null,error:{code:'PGRST303',message:'JWT expired (secret-token)'},status:401};
        return {data:{revision:1,updatedAt:new Date().toISOString(),logCount:1},error:null,status:200};
      },
    },
  },{storage:memory()});
  const recovered=createGame({name:'세션 복구'});
  await recoveringStore.save(recovered);
  assert.equal(refreshes,1);assert.equal(saveAttempts,2);assert.equal(recovered.revision,1);
  recoveringStore.close();

  // 2) 갱신까지 실패한 진짜 세션 만료는 login_required + 안전한 원인(detail) 표시
  const expiredStore=await openCloudGameStore({
    user:{id:alice},
    client:{
      auth:{async refreshSession(){return {data:{session:null},error:{message:'refresh_token_not_found'}};}},
      async rpc(name){
        if (name==='npsc_list_characters') return {data:[],error:null,status:200};
        return {data:null,error:{code:'PGRST303',message:'JWT expired raw detail'},status:401};
      },
    },
  },{storage:memory()});
  await assert.rejects(expiredStore.save(createGame({name:'만료 확인'})),error=>{
    assert.equal(error.code,'login_required');
    assert.match(error.message,/로그인이 만료됐어/);
    assert.equal(error.detail,'원인: 기록 저장 · 로그인 세션 만료 (HTTP 401 · PGRST303)');
    assert.doesNotMatch(error.detail,/raw detail/);
    assert.ok(error.recoveryBackup);
    return true;
  });
  expiredStore.close();

  // 3) 503 서버 오류 · 413 용량 초과 · 429 요청 과다 · TimeoutError · 네트워크 끊김 모두 정확한 원인 표시
  const cases=[
    {res:{data:null,error:{message:'upstream 503 secret'},status:503},code:'cloud_unavailable',msg:/일시적인 오류/,detail:'원인: 기록 저장 · 서버 일시 오류 (HTTP 503)'},
    {res:{data:null,error:{message:'body too large'},status:413},code:'cloud_unavailable',msg:/서버 한도를 넘었어/,detail:'원인: 기록 저장 · 전송 크기 초과 (HTTP 413)'},
    {res:{data:null,error:{message:'too many'},status:429},code:'cloud_unavailable',msg:/요청이 몰려/,detail:'원인: 기록 저장 · 요청 한도 초과 (HTTP 429)'},
    {throwErr:new DOMException('The operation timed out','TimeoutError'),code:'cloud_timeout',msg:/서버 처리 시간/,detail:'원인: 기록 저장 · 응답 시간 초과 (TimeoutError)'},
    {throwErr:new TypeError('Failed to fetch'),code:'cloud_unavailable',msg:/연결을 확인해 줘/,detail:'원인: 기록 저장 · 네트워크 연결 실패'},
  ];
  for (const row of cases) {
    const store=await openCloudGameStore({
      user:{id:alice},
      client:{async rpc(name){
        if (name==='npsc_list_characters') return {data:[],error:null,status:200};
        if (row.throwErr) throw row.throwErr;
        return row.res;
      }},
    },{storage:memory()});
    await assert.rejects(store.save(createGame({name:'원인 검증'})),error=>{
      assert.equal(error.code,row.code);
      assert.match(error.message,row.msg);
      assert.equal(error.detail,row.detail);
      assert.doesNotMatch(error.detail,/secret|upstream/);
      assert.ok(error.recoveryBackup);
      return true;
    });
    store.close();
  }
});

test('public configuration refuses secret keys, malformed URLs and partially configured deployments',()=>{
  assert.equal(checkAccountConfig({}),null);
  assert.equal(checkAccountConfig({url:'https://game.supabase.co',publishableKey:'sb_publishable_1234567890'}).url,'https://game.supabase.co');
  for(const value of [{url:'https://game.supabase.co'},{url:'http://game.supabase.co',publishableKey:'sb_publishable_1234567890'},
    {url:'https://game.supabase.co',publishableKey:'sb_secret_1234567890'},
    {url:'https://evil.example',publishableKey:'sb_publishable_1234567890'}])assert.throws(()=>checkAccountConfig(value));
});

test('shared browsers keep model keys and private request histories separate by account',()=>{
  const local=memory(),one=scopedAccountStorage(local,alice),two=scopedAccountStorage(local,bob);
  one.setItem('api-key','test-only-key');assert.equal(two.getItem('api-key'),null);assert.equal(one.getItem('api-key'),'test-only-key');
  let owner=alice;const history=createAccountHistory({owner:()=>owner,storage:()=>local});
  history.begin({turn:1,kind:'scene',playerName:'첫 계정'},{system:'개인 설정',prompt:'개인 이야기'},{provider:'openai',model:'test'});
  owner=bob;assert.deepEqual(history.list(),[]);owner=alice;assert.equal(history.list().length,1);
});

test('account screens escape player content and expose Google sign-in and character controls',()=>{
  const auth=accountView({error:'<script>alert(1)</script>'});
  assert.ok(auth.includes('data-act="account-google"'));assert.ok(!auth.includes('type="password"'));assert.ok(!auth.includes('<script>'));
  assert.ok(!auth.includes('가입 확인 메일'));assert.ok(auth.includes('계정이 자동으로 만들어져요.'));
  const view=accountView({user:{id:alice,email:'one@example.test'},records:[{id:'one',name:'<민하>',place:'town',turn:5,revision:1,updatedAt:new Date().toISOString()}],localRecords:[]});
  assert.ok(view.includes('&lt;민하&gt;'));assert.ok(view.includes('data-act="account-select"'));assert.ok(view.includes('data-account-import'));
  const disconnected=accountView({user:{email:'one@example.test'},connected:false});
  assert.match(disconnected,/data-act="account-create" disabled/);assert.match(disconnected,/data-account-import[^>]+disabled/);
});
