import {createClient} from '@supabase/supabase-js';
import {checkAccountConfig} from './account-config-check.js';
import {createAccountSessionStorage} from './account-session-storage.js';

export function accountError(error) {
  const code=error?.details?.error==='access_denied' ? 'access_denied' : error?.code || error?.details?.code || '';
  const messages={
    access_denied:'Google 로그인을 취소했어요. 다시 로그인할 수 있어요.',
    provider_disabled:'Google 로그인 연결을 아직 준비 중이에요. 잠시 뒤 다시 시도해 주세요.',
    flow_state_expired:'Google 로그인 인증이 만료됐어요. 로그인 버튼을 다시 눌러 주세요.',
    flow_state_not_found:'로그인을 시작한 브라우저에서 다시 로그인해 주세요.',
    bad_code_verifier:'로그인 확인 정보를 찾지 못했어요. 로그인 버튼을 다시 눌러 주세요.',
    validation_failed:'Google 로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.',
    provider_email_needs_verification:'이메일이 확인된 Google 계정을 선택해 주세요.',
    signup_disabled:'지금은 새 계정 로그인을 받지 않고 있어요.',
    over_request_rate_limit:'요청이 많아 잠시 쉬고 있어요. 조금 뒤 다시 시도해 주세요.',
    session_not_found:'로그인이 만료됐어요. 다시 로그인해 주세요.',
    refresh_token_not_found:'로그인이 만료됐어요. 다시 로그인해 주세요.',
    auth_storage_unavailable:'로그인 상태를 저장하지 못했어요. 브라우저의 사이트 데이터 허용 설정을 확인해 주세요.',
  };
  return Object.assign(Error(messages[code] || (error?.status===429 ? messages.over_request_rate_limit : 'Google 계정으로 로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.')),{code});
}

export function createAccountClient(config,{factory=createClient,onChange=()=>{},location=globalThis.location,history=globalThis.history,fetch:fetcher=globalThis.fetch,storageOptions}={}) {
  const settings=checkAccountConfig(config);
  if (!settings) return null;
  const storageKey='npsc:account:'+new URL(settings.url).hostname;
  const sessionStorage=createAccountSessionStorage(storageKey,storageOptions);
  const initialUrl=new URL((location?.origin || 'https://localhost')+(location?.pathname || '/')+(location?.search || '')+(location?.hash || ''));
  const fragment=new URLSearchParams(initialUrl.hash.slice(1));
  const callbackValue=key=>initialUrl.searchParams.get(key) || fragment.get(key);
  const callbackError=callbackValue('error') || callbackValue('error_code') || callbackValue('error_description')
    ? {code:callbackValue('error')==='access_denied' ? 'access_denied' : callbackValue('error_code') || callbackValue('error') || 'callback_error'} : null;
  const fetchAccount=(input,init={})=>{
    const url=new URL(typeof input==='string' ? input : input.url || input.href);
    const fullRecord=url.origin===settings.url && ['/rest/v1/rpc/npsc_save_character','/rest/v1/rpc/npsc_patch_character','/rest/v1/rpc/npsc_patch_character_v2','/rest/v1/rpc/npsc_load_character','/rest/v1/rpc/npsc_character_manifest','/rest/v1/rpc/npsc_character_parts'].includes(url.pathname);
    // Allow upload/download time in addition to the database's 60-second budget.
    const deadline=AbortSignal.timeout(fullRecord ? 120000 : 30000);
    const callerSignal=init.signal || input.signal;
    return fetcher(input,{...init,signal:callerSignal ? AbortSignal.any([callerSignal,deadline]) : deadline});
  };
  const client=factory(settings.url,settings.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce',storageKey,storage:sessionStorage},
    global:{fetch:fetchAccount},
  });
  let user=null,closed=false;
  const publicUser=session=>session?.user ? {id:session.user.id,email:session.user.email || ''} : null;
  function clearFailedCallback() {
    const url=new URL(initialUrl);
    for(const key of ['error','error_code','error_description','code','sb_flow_id'])url.searchParams.delete(key);
    if (fragment.has('error') || fragment.has('error_code') || fragment.has('error_description') || fragment.has('access_token'))url.hash='';
    try {history?.replaceState(history.state,'',url.pathname+url.search+url.hash);} catch {}
  }
  const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
    // A session-only tab must not adopt a login broadcast by another tab.
    if(session && !sessionStorage.rememberLogin && !sessionStorage.hasSession(session.user?.id))return;
    if(event==='SIGNED_OUT' && !sessionStorage.rememberLogin && sessionStorage.hasSession(user?.id))return;
    user=publicUser(session);
    // Notify outside the SDK lock and expose no provider/access tokens to UI.
    const change={event,user};
    setTimeout(()=>{if (!closed) onChange(change);},0);
  });
  async function checked(result) {
    const value=await result;
    if (value.error) throw accountError(value.error);
    return value.data;
  }
  return {
    client,projectUrl:settings.url,get user(){return user;},get rememberLogin(){return sessionStorage.rememberLogin;},
    async setRememberLogin(value) {await client.auth.initialize();sessionStorage.setRememberLogin(value);},
    async initialize() {
      const initialized=await client.auth.initialize();
      if (callbackError || initialized.error) {clearFailedCallback();throw accountError(callbackError || initialized.error);}
      const data=await checked(client.auth.getSession());
      user=publicUser(data.session);
      if (initialUrl.searchParams.has('code') && !user) {clearFailedCallback();throw accountError({code:'flow_state_not_found'});}
      return user;
    },
    async signIn() {
      try {
        const response=await fetchAccount(settings.url+'/auth/v1/settings',{headers:{apikey:settings.publishableKey}});
        if (!response.ok) throw {status:response.status};
        if (!(await response.json()).external?.google) throw {code:'provider_disabled'};
      } catch (error) {throw accountError(error);}
      const data=await checked(client.auth.signInWithOAuth({provider:'google',options:{
        redirectTo:new URL(location.pathname,location.origin).href,
        queryParams:{prompt:'select_account'},skipBrowserRedirect:true,
      }}));
      const destination=new URL(data.url);
      if (destination.origin!==settings.url || destination.pathname!=='/auth/v1/authorize' || destination.searchParams.get('provider')!=='google') throw accountError();
      location.assign(destination.href);
    },
    async signOut() {await checked(client.auth.signOut({scope:'local'}));sessionStorage.clear();user=null;},
    close(){closed=true;subscription.unsubscribe();},
  };
}
