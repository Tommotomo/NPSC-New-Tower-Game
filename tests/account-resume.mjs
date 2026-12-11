import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountFlow} from '../dist/ui/account-flow.js';
import {accountView} from '../dist/ui/account.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((done,fail)=>{resolve=done;reject=fail;});return {promise,resolve,reject};};
const character=(id,updatedAt)=>({id,player:{name:id},place:'bellgate',turn:12,revision:3,updatedAt,ui:{draft:'이어 쓸 장면',rpFocus:true},log:[{text:'마지막 장면'}]});
const older=character('last-selected','2026-12-10T00:00:00Z'),newer=character('latest-saved','2026-12-11T00:00:00Z');
function cloud(records,{active=records[0]?.id,load}={}) {
  const calls=[];
  return {cloud:true,calls,closed:false,status:{phase:'saved',message:'계정에 저장됨'},
    list:()=>records.map(state=>({...state,name:state.player.name})).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)),
    async load(){calls.push(['load']);return load ? load() : records.find(state=>state.id===active) || null;},
    async select(id){calls.push(['select',id]);active=id;return records.find(state=>state.id===id);},
    async refresh(){calls.push(['refresh']);return this.list();},close(){this.closed=true;},
  };
}
function harness(stores,{signedIn=true,localStoreFactory=async()=>({refresh:async()=>{},list:()=>[]})}={}) {
  let user=signedIn ? {id:'alice',email:'alice@example.test'} : null,notify,store=null,state=null,flow,rememberLogin=true;
  const opened=[],errors=[],frames=[];
  flow=createAccountFlow({config:{},getState:()=>state,getStore:()=>store,setStore:next=>{store=next;},setGame:next=>{state=next;if(next)opened.push(next);},
    show:()=>frames.push(flow.markup),closePanels:()=>{},beforeSwitch:async()=>true,blocked:()=>false,onError:error=>errors.push(error),
    accountFactory:(_config,{onChange})=>{notify=onChange;return {get user(){return user;},initialize:async()=>user,get rememberLogin(){return rememberLogin;},setRememberLogin:async value=>{rememberLogin=value;}};},
    cloudStoreFactory:async (account,callbacks)=>{const store=stores[account.user.id];store.callbacks=callbacks;return store;},localStoreFactory,
  });
  return {flow,opened,errors,frames,get state(){return state;},get store(){return store;},
    signIn(id){user=id ? {id,email:id+'@example.test'} : null;notify({event:id ? 'SIGNED_IN' : 'SIGNED_OUT',user});},
  };
}

test('login opens the last selected character with its saved scene and draft',async()=>{
  const store=cloud([newer,older],{active:older.id}),app=harness({alice:store});
  await app.flow.initialize();
  assert.equal(app.flow.screen,false);assert.equal(app.flow.busy,false);
  assert.equal(app.state,older);assert.deepEqual(store.calls,[['load']]);
  assert.equal(app.state.ui.draft,'이어 쓸 장면');assert.equal(app.state.log[0].text,'마지막 장면');
});

test('a new device or deleted last selection resumes the newest remaining cloud character',async()=>{
  for(const active of [null,'deleted-character']) {
    const store=cloud([older,newer],{active}),app=harness({alice:store});
    await app.flow.initialize();
    assert.equal(app.state,newer);assert.equal(app.flow.screen,false);
    assert.deepEqual(store.calls,[['load'],['select',newer.id]]);
    assert.equal(await store.load(),newer);
  }
});

test('an empty account stays on the create/import screen',async()=>{
  const app=harness({alice:cloud([])});await app.flow.initialize();
  assert.equal(app.state,null);assert.equal(app.flow.screen,true);assert.equal(app.flow.busy,false);
  assert.match(app.flow.markup,/첫 등반자를 기다리고/);assert.match(app.flow.markup,/data-act="account-create"/);
});

test('slow loading keeps the map-style splash until the saved scene is ready',async()=>{
  const pending=deferred(),app=harness({alice:cloud([older],{load:()=>pending.promise})});
  const initializing=app.flow.initialize();await tick();
  assert.equal(app.flow.busy,true);assert.match(app.flow.markup,/모험의 기록/);
  assert.match(app.flow.markup,/class="d3-chapter is-town account-loading"/);
  assert.match(app.flow.markup,/마지막으로 머물렀던 장면과 기록을 불러오고 있어요/);
  assert.doesNotMatch(app.flow.markup,/data-chapter=|<button/);
  assert.doesNotMatch(app.flow.markup,/data-act="account-(select|create|logout)"/);
  pending.resolve(older);await initializing;assert.equal(app.state,older);assert.equal(app.flow.screen,false);
});

test('a failed resume keeps a visible error and the existing records available for retry',async()=>{
  const store=cloud([older,newer],{load:async()=>{throw Error('불러오기 실패');}}),app=harness({alice:store});
  await app.flow.initialize();assert.equal(app.state,null);assert.equal(app.flow.screen,true);
  assert.equal(app.flow.busy,false);assert.match(app.flow.markup,/role="alert"[^>]*>불러오기 실패/);
  assert.match(app.flow.markup,/data-act="account-select"/);assert.deepEqual(store.calls,[['load']]);
});

test('signing in from the login screen also resumes without another selection',async()=>{
  const app=harness({alice:cloud([older])},{signedIn:false});await app.flow.initialize();
  assert.match(app.flow.markup,/Google 계정으로 로그인/);
  app.signIn('alice');await tick();assert.equal(app.state,older);assert.equal(app.flow.screen,false);
});

test('an old account load cannot replace the next account or a signed-out screen',async()=>{
  for(const next of ['bob',null]) {
    const pending=deferred(),first=cloud([older],{load:()=>pending.promise}),second=cloud([newer]);
    const app=harness({alice:first,bob:second}),initializing=app.flow.initialize();await tick();
    app.signIn(next);await tick();pending.resolve(older);await initializing;
    assert.equal(first.closed,true);assert.equal(app.state,next ? newer : null);
    assert.equal(app.flow.screen,!next);assert.ok(!app.opened.includes(older));
  }
});

test('settings refresh failures are reported without abandoning the current scene',async()=>{
  const store=cloud([older]),app=harness({alice:store});await app.flow.initialize();
  store.refresh=async()=>{throw Error('연결 실패');};
  await app.flow.action({dataset:{act:'account-refresh'}});
  assert.equal(app.state,older);assert.equal(app.flow.screen,false);
  assert.equal(app.errors[0].message,'연결 실패');assert.equal(app.flow.busy,false);
});

test('retention changes on the login screen and in settings preserve the current scene',async()=>{
  const app=harness({alice:cloud([older])},{signedIn:false});await app.flow.initialize();
  assert.equal(app.flow.rememberLogin,true);await app.flow.setRememberLogin(false);
  assert.equal(app.flow.rememberLogin,false);assert.doesNotMatch(app.flow.markup,/data-account-remember[^>]* checked/);
  app.signIn('alice');await tick();const opened=app.opened.length;
  await app.flow.setRememberLogin(true);assert.equal(app.flow.rememberLogin,true);
  assert.equal(app.state,older);assert.equal(app.flow.screen,false);assert.equal(app.opened.length,opened);
});


const previewFor=state=>({head:{id:state.id,player:{name:state.player.name},place:state.place,turn:state.turn},revision:state.revision,source:'cloud',log:[
  {role:'gm',turn:11,text:'이전 장면'},
  {role:'player',turn:12,text:'잠시 주위를 살핀다.'},
  {role:'gm',turn:12,text:'안전한 최근 장면\n\n이어지는 문단 <script>원문</script>'},
]});

test('a partial recent scene is readable before initialization ends but never reaches setGame',async()=>{
  const pending=deferred(),store=cloud([older],{load:()=>pending.promise}),app=harness({alice:store});
  const initializing=app.flow.initialize();await tick();
  store.callbacks.onPreview(previewFor(older));
  store.callbacks.onLoadProgress({completed:1,total:4,phase:'history'});
  assert.equal(app.state,null);assert.deepEqual(app.opened,[]);assert.equal(app.flow.busy,true);
  const markup=app.flow.markup;
  assert.match(markup,/안전한 최근 장면/);assert.match(markup,/지난 기록을 연결하고 있어요/);
  assert.match(markup,/max="1" value="0.25"/);assert.match(markup,/&lt;script&gt;원문&lt;\/script&gt;/);
  assert.doesNotMatch(markup,/이전 장면|<script>|<button|data-act=|<textarea|is-editable/);
  pending.resolve(older);await initializing;
  assert.deepEqual(app.opened,[older]);assert.equal(app.flow.screen,false);assert.equal(app.flow.busy,false);
  assert.doesNotMatch(app.flow.markup,/account-resume-prose/);
});

test('progress updates preserve the mounted scene without repainting its prose',async()=>{
  const pending=deferred(),store=cloud([older],{load:()=>pending.promise}),app=harness({alice:store});
  const initializing=app.flow.initialize();await tick();store.callbacks.onPreview(previewFor(older));
  const before=app.frames.length,previous=globalThis.document;
  const meter={value:null,removeAttribute(name){if(name==='value')this.value=null;}};
  globalThis.document={querySelector:selector=>selector==='[data-account-load-progress]' ? meter : null};
  try {
    store.callbacks.onLoadProgress({completed:2,total:4,phase:'history'});
    assert.equal(meter.value,.5);assert.equal(app.frames.length,before);
    store.callbacks.onLoadProgress({completed:7,total:4});assert.equal(meter.value,1);
    store.callbacks.onLoadProgress({completed:0,total:0});assert.equal(meter.value,null);
    pending.resolve(older);await initializing;
  } finally {if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});

test('switching accounts removes a preview and ignores old preview/progress callbacks',async()=>{
  for(const next of ['bob',null]) {
    const pending=deferred(),first=cloud([older],{load:()=>pending.promise}),second=cloud([newer]);
    const app=harness({alice:first,bob:second}),initializing=app.flow.initialize();await tick();
    first.callbacks.onPreview(previewFor(older));assert.match(app.flow.markup,/안전한 최근 장면/);
    app.signIn(next);await tick();
    const frames=app.frames.length;
    first.callbacks.onPreview(previewFor(older));first.callbacks.onLoadProgress({completed:3,total:4});
    assert.equal(app.frames.length,frames);assert.doesNotMatch(app.flow.markup,/안전한 최근 장면|account-resume-prose/);
    pending.resolve(older);await initializing;assert.equal(app.state,next ? newer : null);
    assert.ok(!app.opened.includes(older));
  }
});

test('failed history completion clears preview text and leaves retry available',async()=>{
  const pending=deferred(),store=cloud([older],{load:()=>pending.promise}),app=harness({alice:store});
  const initializing=app.flow.initialize();await tick();store.callbacks.onPreview(previewFor(older));
  pending.reject(Error('기록을 연결하지 못했어요.'));await initializing;
  assert.equal(app.state,null);assert.deepEqual(app.opened,[]);assert.equal(app.flow.busy,false);
  assert.match(app.flow.markup,/기록을 연결하지 못했어요/);assert.match(app.flow.markup,/data-act="account-select"/);
  assert.doesNotMatch(app.flow.markup,/안전한 최근 장면|account-resume-prose/);
  const frames=app.frames.length;store.callbacks.onPreview(previewFor(older));assert.equal(app.frames.length,frames);
});

test('resuming a cloud character does not open or wait for local storage',async()=>{
  const localPending=deferred();let opens=0,refreshes=0;
  const store=cloud([older]),app=harness({alice:store},{localStoreFactory:()=>{opens++;return localPending.promise;}});
  let finished=false;const initializing=app.flow.initialize().then(()=>{finished=true;});await tick();
  assert.equal(finished,true);assert.equal(opens,0);assert.equal(app.state,older);assert.equal(app.flow.screen,false);
  await initializing;
  const opening=app.flow.action({dataset:{act:'account-open'}});await tick();
  assert.equal(opens,1);assert.equal(app.flow.busy,true);
  localPending.resolve({list:()=>[],refresh:async()=>{refreshes++;}});await opening;
  assert.equal(refreshes,0,'the first local open is already refreshed');
  assert.deepEqual(store.calls,[['load'],['refresh']]);
  await app.flow.action({dataset:{act:'account-open'}});assert.equal(opens,1);assert.equal(refreshes,1);
});

test('empty accounts still read local import candidates once',async()=>{
  let opens=0,refreshes=0;
  const app=harness({alice:cloud([])},{localStoreFactory:async()=>{opens++;return {refresh:async()=>{refreshes++;},list:()=>[{id:'local',name:'이 기기의 등반자',turn:1}]};}});
  await app.flow.initialize();assert.equal(opens,1);assert.equal(refreshes,0);
  assert.match(app.flow.markup,/이 기기의 등반자/);assert.match(app.flow.markup,/data-act="account-migrate"/);
});

test('manual character selection also previews safely and a late selection cannot cross accounts',async()=>{
  const first=cloud([older]),second=cloud([newer]),app=harness({alice:first,bob:second});await app.flow.initialize();
  await app.flow.action({dataset:{act:'account-open'}});
  const pending=deferred();first.select=()=>pending.promise;
  const selecting=app.flow.action({dataset:{act:'account-select',id:older.id}});await tick();
  first.callbacks.onPreview(previewFor(older));assert.match(app.flow.markup,/account-resume-prose/);
  const opened=app.opened.length;app.signIn('bob');await tick();pending.resolve(older);await selecting;
  assert.equal(app.state,newer);assert.deepEqual(app.opened.slice(opened),[newer]);
});

test('read-only scene markup omits deleted narration and escapes identity fields',()=>{
  const preview=previewFor(older);preview.head.player.name='<img src=x>';preview.head.place='<svg onload=x>';
  preview.log.push({role:'gm',turn:12,text:'삭제된 서술',answerDeleted:true});
  const markup=accountView({user:{id:'alice'},busy:true,resuming:true,resumePreview:preview});
  assert.doesNotMatch(markup,/삭제된 서술|<img|<svg|<button|data-act=/);
  assert.match(markup,/&lt;img src=x&gt;/);assert.match(markup,/&lt;svg onload=x&gt;/);
});

test('load metrics distinguish source, time, request count and uncompressed bytes',()=>{
  for(const [source,label] of [['cache','최신인지 확인'],['delta','새 내용을 이어 붙였어요'],['cloud','전체 기록을 불러왔어요']]) {
    const markup=gameSettingsView({state:null,activeTab:'records',loadMetrics:{source,cacheRead:2,preview:24,rpc:100,restore:3,snapshot:4,total:109,syncRequests:3,downloadBytes:12345}});
    assert.match(markup,new RegExp(label));assert.match(markup,/<dt>최근 장면 표시<\/dt><dd>24 ms/);
    assert.match(markup,/<dt>기록 연결 요청<\/dt><dd>3회/);assert.match(markup,/<dt>받은 기록 크기 \(압축 전\)<\/dt><dd>12,345 바이트/);
    assert.doesNotMatch(markup,/>3회 ms|12,345 ms|<dt>source<|NaN/);
  }
});
