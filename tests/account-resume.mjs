import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountFlow} from '../dist/ui/account-flow.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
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
function harness(stores,{signedIn=true}={}) {
  let user=signedIn ? {id:'alice',email:'alice@example.test'} : null,notify,store=null,state=null,flow,rememberLogin=true;
  const opened=[],errors=[],frames=[];
  flow=createAccountFlow({config:{},getState:()=>state,getStore:()=>store,setStore:next=>{store=next;},setGame:next=>{state=next;if(next)opened.push(next);},
    show:()=>frames.push(flow.markup),closePanels:()=>{},beforeSwitch:async()=>true,blocked:()=>false,onError:error=>errors.push(error),
    accountFactory:(_config,{onChange})=>{notify=onChange;return {get user(){return user;},initialize:async()=>user,get rememberLogin(){return rememberLogin;},setRememberLogin:async value=>{rememberLogin=value;}};},
    cloudStoreFactory:async account=>stores[account.user.id],localStoreFactory:async()=>({refresh:async()=>{},list:()=>[]}),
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
