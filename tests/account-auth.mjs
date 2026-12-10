import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountClient,checkPassword,accountError} from '../dist/game/account-client.js';
import {createAccountModelClient} from '../dist/game/account-model-client.js';
import {createAccountAnswerCache} from '../dist/game/account-answer-cache.js';

const config={url:'https://account-test.supabase.co',publishableKey:'sb_publishable_1234567890'};
const location={origin:'https://example.test',pathname:'/NPSC-New-Tower-Game/'};
const pause=()=>new Promise(resolve=>setTimeout(resolve,5));
function mockSdk() {
  let session=null,callback;
  const calls=[],emit=(event,value=session)=>{session=value;callback?.(event,session);};
  const auth={onAuthStateChange:fn=>{callback=fn;return {data:{subscription:{unsubscribe(){callback=null;}}}};},
    getSession:async()=>({data:{session}}),
    signInWithPassword:async data=>{calls.push(['signin',data]);emit('SIGNED_IN',{user:{id:'alice',email:data.email},access_token:'test-token'});return {data:{session}};},
    signUp:async data=>{calls.push(['signup',data]);return {data:{session:null,user:{id:'alice'}}};},
    resetPasswordForEmail:async(...args)=>{calls.push(['reset',...args]);return {data:{}};},
    resend:async data=>{calls.push(['resend',data]);return {data:{}};},
    updateUser:async data=>{calls.push(['password',data]);return {data:{user:session.user}};},
    signOut:async data=>{calls.push(['signout',data]);emit('SIGNED_OUT',null);return {data:{}};},
  };
  return {client:{auth},calls,emit};
}
test('email signup, confirmation, login, reset and logout use the managed auth SDK',async()=>{
  const mock=mockSdk(),events=[];
  const account=createAccountClient(config,{factory:()=>mock.client,location,onChange:event=>events.push(event)});
  assert.equal(await account.initialize(),null);
  assert.equal((await account.signUp(' player@example.test ','a-test-password-12','a-test-password-12')).session,null);
  assert.equal(mock.calls[0][1].options.emailRedirectTo,'https://example.test/NPSC-New-Tower-Game/');
  await account.resend('player@example.test');await account.reset('player@example.test');
  assert.equal(mock.calls.find(call=>call[0]==='reset')[2].redirectTo,'https://example.test/NPSC-New-Tower-Game/');
  await account.signIn('player@example.test','a-test-password-12');assert.equal(account.user.id,'alice');
  mock.emit('PASSWORD_RECOVERY',{user:{id:'alice',email:'player@example.test'}});assert.equal(account.recovery,true);
  await account.password('a-new-test-password','a-new-test-password');assert.equal(account.recovery,false);
  await account.signOut();assert.equal(account.user,null);assert.deepEqual(mock.calls.at(-1),['signout',{scope:'local'}]);
  await pause();assert.ok(events.length>0);account.close();
});
test('password validation and error messages do not expose raw provider responses',()=>{
  assert.throws(()=>checkPassword('short','short'));
  assert.throws(()=>checkPassword('a-test-password-12','different'));
  assert.equal(accountError({code:'invalid_credentials',message:'private upstream contents'}).message,'이메일이나 비밀번호를 확인해 줘.');
  assert.ok(!accountError({message:'private key: example'}).message.includes('private key'));
  assert.equal(createAccountClient({}),null);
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
