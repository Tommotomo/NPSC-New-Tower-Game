import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountClient,accountError} from '../dist/game/account-client.js';
import {createAccountModelClient} from '../dist/game/account-model-client.js';
import {createAccountAnswerCache} from '../dist/game/account-answer-cache.js';
import {createAccountFlow} from '../dist/ui/account-flow.js';

const config={url:'https://account-test.supabase.co',publishableKey:'sb_publishable_1234567890'};
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
function mockSdk({initialError=null,session=null,google=true}={}) {
  let callback;
  const calls=[],redirects=[],replaced=[],emit=(event,value=session)=>{session=value;callback?.(event,session);};
  const location={origin:'https://tommotomo.github.io',pathname:'/NPSC-New-Tower-Game/',search:'',hash:'',assign:url=>redirects.push(url)};
  const history={state:{panel:'map'},replaceState:(state,title,url)=>replaced.push({state,url})};
  const auth={onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe(){callback=null;}}}};},
    initialize:async()=>({error:initialError}),getSession:async()=>({data:{session}}),
    signInWithOAuth:async data=>{calls.push(['oauth',data]);return {data:{provider:'google',url:config.url+'/auth/v1/authorize?provider=google&code_challenge=fixture&code_challenge_method=s256'}};},
    signOut:async data=>{calls.push(['signout',data]);emit('SIGNED_OUT',null);return {data:{}};},
  };
  let options;
  const deps={factory:(_url,_key,value)=>{options=value;return {auth};},location,history,
    fetch:async(url,init)=>{calls.push(['settings',url,init]);return {ok:true,status:200,json:async()=>({external:{google}})};}};
  return {deps,auth,calls,redirects,replaced,emit,get options(){return options;}};
}

test('Google sign-in uses PKCE, an explicit account chooser and the real GitHub return URL',async()=>{
  const mock=mockSdk(),events=[];
  const account=createAccountClient(config,{...mock.deps,onChange:event=>events.push(event)});
  assert.equal(await account.initialize(),null);await account.signIn();
  assert.equal(mock.options.auth.flowType,'pkce');assert.equal(mock.options.auth.detectSessionInUrl,true);
  assert.deepEqual(mock.calls.find(c=>c[0]==='oauth')[1],{provider:'google',options:{redirectTo:'https://tommotomo.github.io/NPSC-New-Tower-Game/',queryParams:{prompt:'select_account'},skipBrowserRedirect:true}});
  assert.equal(mock.redirects.length,1);assert.equal(new URL(mock.redirects[0]).searchParams.get('code_challenge_method'),'s256');
  mock.emit('SIGNED_IN',{user:{id:'alice',email:'player@example.test'},access_token:'private-token',provider_token:'private-google-token'});
  await pause();assert.deepEqual(account.user,{id:'alice',email:'player@example.test'});assert.ok(!JSON.stringify(events).includes('private-token'));assert.ok(!JSON.stringify(events).includes('private-google-token'));
  await account.signOut();assert.equal(account.user,null);assert.deepEqual(mock.calls.at(-1),['signout',{scope:'local'}]);account.close();
});

test('OAuth cancellation and expired callbacks show safe errors and clear failed callback URLs',async()=>{
  const cancelled=mockSdk({initialError:{details:{error:'access_denied',code:'unspecified_code'},message:'private upstream contents'}});
  cancelled.deps.location.hash='#error=access_denied&error_description=private-value';
  const account=createAccountClient(config,cancelled.deps);
  await assert.rejects(account.initialize(),e=>e.code==='access_denied'&&!e.message.includes('private-value'));
  assert.deepEqual(cancelled.replaced.at(-1),{state:{panel:'map'},url:'/NPSC-New-Tower-Game/'});
  await account.signIn();assert.equal(cancelled.redirects.length,1);account.close();
  const expired=mockSdk();expired.deps.location.search='?code=used-auth-code&sb_flow_id=old-flow';
  const missing=createAccountClient(config,expired.deps);await assert.rejects(missing.initialize(),e=>e.code==='flow_state_not_found');
  assert.equal(expired.replaced.at(-1).url,'/NPSC-New-Tower-Game/');missing.close();
});

test('a disabled Google provider and network failures stay in the game with a useful message',async()=>{
  const disabled=mockSdk({google:false}),account=createAccountClient(config,disabled.deps);
  await account.initialize();await assert.rejects(account.signIn(),e=>e.code==='provider_disabled');
  assert.equal(disabled.redirects.length,0);assert.ok(!disabled.calls.some(c=>c[0]==='oauth'));account.close();
  const broken=mockSdk();broken.deps.fetch=async()=>{throw Error('private upstream response');};
  const offline=createAccountClient(config,broken.deps);await assert.rejects(offline.signIn(),e=>!e.message.includes('private'));offline.close();
  assert.ok(!accountError({message:'private key: example'}).message.includes('private key'));assert.equal(createAccountClient({}),null);
});

test('large-record transfers can outlast 30 seconds while login, deadlines and cancellation still work',async t=>{
  const timers=[];
  let now=0,transferTime=45000;
  t.mock.method(AbortSignal,'timeout',ms=>{
    const controller=new AbortController();timers.push({at:now+ms,controller});return controller.signal;
  });
  const mock=mockSdk();
  mock.deps.fetch=async(_input,init)=>{
    now+=transferTime;
    for(const timer of timers)if(timer.at<=now)timer.controller.abort(new DOMException('Transfer timed out','TimeoutError'));
    init.signal.throwIfAborted();return {ok:true};
  };
  const account=createAccountClient(config,mock.deps),fetch=mock.options.global.fetch;
  try {
    for(const input of [config.url+'/rest/v1/rpc/npsc_save_character',new URL(config.url+'/rest/v1/rpc/npsc_load_character'),new Request(config.url+'/rest/v1/rpc/npsc_load_character')]) {
      assert.equal((await fetch(input)).ok,true);
    }
    transferTime=31000;
    for(const path of ['/auth/v1/token','/rest/v1/rpc/npsc_list_characters'])await assert.rejects(fetch(config.url+path),{name:'TimeoutError'});
    transferTime=120001;
    await assert.rejects(fetch(config.url+'/rest/v1/rpc/npsc_save_character'),{name:'TimeoutError'});
    transferTime=0;
    const cancelled=new AbortController();cancelled.abort(new DOMException('Account changed','AbortError'));
    await assert.rejects(fetch(config.url+'/rest/v1/rpc/npsc_load_character',{signal:cancelled.signal}),{name:'AbortError'});
    await assert.rejects(fetch(new Request(config.url+'/rest/v1/rpc/npsc_load_character',{signal:cancelled.signal})),{name:'AbortError'});
  } finally {account.close();}
});

test('the late signed-out SDK event cannot erase a failed OAuth callback message',async()=>{
  let notify;
  const flow=createAccountFlow({config,getState:()=>null,getStore:()=>null,setStore:()=>{},setGame:()=>{},show:()=>{},closePanels:()=>{},beforeSwitch:async()=>true,blocked:()=>false,
    accountFactory:(_config,{onChange})=>{notify=onChange;return {user:null,initialize:async()=>{throw accountError({code:'access_denied'});}};}});
  await flow.initialize();assert.ok(flow.markup.includes('Google 로그인을 취소했어요.'));
  notify({event:'INITIAL_SESSION',user:null});await pause();assert.ok(flow.markup.includes('Google 로그인을 취소했어요.'));
});

test('existing sessions keep the same account ID and cannot redirect to an unrelated host',async()=>{
  const mock=mockSdk({session:{user:{id:'existing-owner',email:'player@example.test'}}});
  const account=createAccountClient(config,mock.deps);assert.equal((await account.initialize()).id,'existing-owner');
  mock.auth.signInWithOAuth=async()=>({data:{url:'https://unrelated.example/auth/v1/authorize?provider=google'}});
  await assert.rejects(account.signIn());assert.equal(mock.redirects.length,0);account.close();
});

test('session-only tabs ignore sign-in and sign-out broadcasts for another tab',async()=>{
  const memory=()=>{const values=new Map();return {get length(){return values.size;},key:index=>[...values.keys()][index],getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
  const mock=mockSdk(),account=createAccountClient(config,{...mock.deps,storageOptions:{persistent:memory(),session:memory()}});
  await account.initialize();await account.setRememberLogin(false);
  mock.emit('SIGNED_IN',{user:{id:'another-tab'}});assert.equal(account.user,null);
  mock.options.auth.storage.setItem(mock.options.auth.storageKey,JSON.stringify({user:{id:'this-tab'}}));
  mock.emit('SIGNED_IN',{user:{id:'this-tab'}});assert.equal(account.user.id,'this-tab');
  mock.emit('SIGNED_IN',{user:{id:'another-tab'}});assert.equal(account.user.id,'this-tab');
  mock.emit('SIGNED_OUT',null);assert.equal(account.user.id,'this-tab');
  mock.options.auth.storage.removeItem(mock.options.auth.storageKey);mock.emit('SIGNED_OUT',null);assert.equal(account.user,null);
  account.close();
});

test('model clients cancel old generations and use separate key stores across accounts',()=>{
  let owner='alice';const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},cancelled=[];
  const client=createAccountModelClient({owner:()=>owner,onChange:()=>{},storage,factory:({storage})=>({
    setKey:value=>storage.setItem('key',value),getKey:()=>storage.getItem('key'),cancelGeneration:reason=>cancelled.push(reason),status:{phase:'ready'},
  })});
  client.setKey('alice-test-only');owner='bob';assert.equal(client.getKey(),null);client.setKey('bob-test-only');
  owner='alice';assert.equal(client.getKey(),'alice-test-only');assert.equal(cancelled.length,2);
});

test('failed model answers stay isolated even when accounts have the same imported slot ID',()=>{
  let owner='alice';const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  const cache=createAccountAnswerCache(()=>owner,()=>storage),state={id:'same-slot'};
  cache.apply(state,'same-reply',{text:'alice-only'},()=>{});owner='bob';assert.equal(cache.read(state.id,'same-reply'),null);
  owner='alice';assert.deepEqual(cache.read(state.id,'same-reply'),{text:'alice-only'});
});
