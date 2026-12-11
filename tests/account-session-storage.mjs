import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountSessionStorage} from '../dist/game/account-session-storage.js';
import {createAccountClient} from '../dist/game/account-client.js';
import {accountView,accountSettingsView} from '../dist/ui/account.js';

const key='npsc:account:session-test.supabase.co',preference=key+':remember-login';
function memory(values={}) {
  const data=new Map(Object.entries(values));
  return {get length(){return data.size;},key:index=>[...data.keys()][index] ?? null,
    getItem:name=>data.get(name) ?? null,setItem:(name,value)=>data.set(name,String(value)),removeItem:name=>data.delete(name),
    dump:()=>Object.fromEntries(data)};
}
const credentials={
  [key]:JSON.stringify({user:{id:'alice'},access_token:'test-access',refresh_token:'test-refresh'}),
  [key+'-user']:JSON.stringify({id:'alice'}),
  [key+'-code-verifier']:'test-verifier',
  [key+'-flow-test-code-verifier']:'test-flow-verifier',
  [key+'-flows-code-verifier']:'["test"]',
};

test('remembering defaults on and existing logins survive reload and a new tab',()=>{
  const persistent=memory({...credentials,'npsc:tower:record':'game-data'});
  for(let i=0;i<2;i++) {
    const storage=createAccountSessionStorage(key,{persistent,session:memory()});
    assert.equal(storage.rememberLogin,true);assert.equal(storage.getItem(key),credentials[key]);
  }
  assert.equal(persistent.getItem('npsc:tower:record'),'game-data');
});

test('turning remembering off moves the live session and PKCE flow into this tab only',()=>{
  const persistent=memory({...credentials,'npsc:account:alice:api-key':'unrelated'}),session=memory({'npsc:tower:draft':'draft'});
  const storage=createAccountSessionStorage(key,{persistent,session});storage.setRememberLogin(false);
  assert.equal(storage.rememberLogin,false);assert.equal(storage.hasSession('alice'),true);
  for(const [name,value] of Object.entries(credentials)) {assert.equal(persistent.getItem(name),null);assert.equal(session.getItem(name),value);}
  assert.equal(createAccountSessionStorage(key,{persistent,session}).getItem(key),credentials[key]);
  assert.equal(createAccountSessionStorage(key,{persistent,session:memory()}).getItem(key),null);
  assert.equal(persistent.getItem('npsc:account:alice:api-key'),'unrelated');assert.equal(session.getItem('npsc:tower:draft'),'draft');
  storage.setItem(key,'refreshed');assert.equal(session.getItem(key),'refreshed');assert.equal(persistent.getItem(key),null);
});

test('turning remembering on keeps the current login and makes it available after reopening',()=>{
  const persistent=memory({[preference]:'false','unrelated':'keep'}),session=memory(credentials);
  const storage=createAccountSessionStorage(key,{persistent,session});storage.setRememberLogin(true);
  assert.equal(storage.rememberLogin,true);
  for(const [name,value] of Object.entries(credentials)) {assert.equal(persistent.getItem(name),value);assert.equal(session.getItem(name),null);}
  assert.equal(createAccountSessionStorage(key,{persistent,session:memory()}).getItem(key),credentials[key]);
  storage.clear();assert.deepEqual(persistent.dump(),{[preference]:'true',unrelated:'keep'});assert.deepEqual(session.dump(),{});
});

test('quota and preference-write failures preserve the original login and setting',()=>{
  for(const failure of ['copy','preference']) {
    const persistent=memory(credentials),session=memory(),storage=createAccountSessionStorage(key,{persistent,session});
    const target=failure==='copy' ? session : persistent,write=target.setItem;
    target.setItem=(name,value)=>{if(failure==='copy' || name===preference)throw Error('private storage details');return write(name,value);};
    assert.throws(()=>storage.setRememberLogin(false),error=>error.code==='auth_storage_unavailable'&&!error.message.includes('private'));
    assert.equal(storage.rememberLogin,true);assert.deepEqual(persistent.dump(),credentials);assert.deepEqual(session.dump(),{});
  }
});

test('other open clients respect an updated preference instead of restoring durable credentials',()=>{
  const persistent=memory(credentials),tab1=memory(),tab2=memory();
  const first=createAccountSessionStorage(key,{persistent,session:tab1}),second=createAccountSessionStorage(key,{persistent,session:tab2});
  first.setRememberLogin(false);assert.equal(second.rememberLogin,false);
  second.setItem(key,'late-refresh');assert.equal(persistent.getItem(key),null);assert.equal(tab2.getItem(key),'late-refresh');
  first.removeItem(key);assert.equal(tab1.getItem(key),null);assert.equal(persistent.getItem(key),null);
});

test('login and settings expose the same checked, unchecked and busy controls',()=>{
  for(const rememberLogin of [true,false]) {
    for(const render of [options=>accountView(options),options=>accountSettingsView({...options,user:{email:'player@example.test'}})]) {
      const html=render({rememberLogin});
      assert.match(html,/type="checkbox"[^>]*data-account-remember/);assert.match(html,/로그인 상태 유지/);
      assert.equal(/data-account-remember[^>]* checked/.test(html),rememberLogin);
      assert.match(render({rememberLogin,busy:true}),/data-account-remember[^>]* disabled/);
    }
  }
});

test('the real SDK preserves session-only Google PKCE, token refresh, retention changes and logout',async t=>{
  const config={url:'https://session-test.supabase.co',publishableKey:'sb_publishable_1234567890'};
  const persistent=memory(),session=memory(),accounts=[],requests=[];
  const fixture={access_token:'fixture-access',refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,
    expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'11111111-1111-4111-8111-111111111111',aud:'authenticated',email:'player@example.test'}};
  const fetch=async(input,init={})=>{
    const url=new URL(input);requests.push({url,body:init.body ? JSON.parse(init.body) : null});
    if(url.pathname==='/auth/v1/settings')return Response.json({external:{google:true}});
    if(url.pathname==='/auth/v1/token')return Response.json(fixture);
    if(url.pathname==='/auth/v1/logout')return new Response(null,{status:204});
    throw Error('Unexpected test request: '+url.pathname);
  };
  const location={origin:'https://tommotomo.github.io',pathname:'/NPSC-New-Tower-Game/',search:'',hash:'',assign:()=>{}};
  const make=tab=>{const account=createAccountClient(config,{fetch,location,storageOptions:{persistent,session:tab}});accounts.push(account);return account;};
  t.after(async()=>{for(const account of accounts){account.close();await account.client.auth.stopAutoRefresh();}});
  const first=make(session);await first.initialize();await first.setRememberLogin(false);await first.signIn();
  assert.ok(Object.keys(session.dump()).some(name=>name.endsWith('-code-verifier')));
  assert.deepEqual(persistent.dump(),{[preference]:'false'});
  const returned=make(session);await returned.initialize();
  const exchange=await returned.client.auth.exchangeCodeForSession('fixture-code');assert.equal(exchange.error,null);
  assert.equal((await returned.initialize()).id,fixture.user.id);
  const pkce=requests.find(request=>request.url.searchParams.get('grant_type')==='pkce');
  assert.equal(pkce.body.auth_code,'fixture-code');assert.ok(pkce.body.code_verifier.length>20);
  assert.equal(persistent.getItem(key),null);assert.ok(session.getItem(key));
  assert.equal((await returned.client.auth.refreshSession()).error,null);assert.equal(persistent.getItem(key),null);
  const separate=make(memory());assert.equal(await separate.initialize(),null);
  await returned.setRememberLogin(true);assert.equal(returned.user.id,fixture.user.id);assert.equal(session.getItem(key),null);
  const reopened=make(memory());assert.equal((await reopened.initialize()).id,fixture.user.id);
  await reopened.signOut();assert.equal(reopened.user,null);assert.equal(persistent.getItem(key),null);
});
