import {createClient} from '@supabase/supabase-js';
import {checkAccountConfig} from './account-config-check.js';

export function accountError(error) {
  const code=error?.code || '';
  const messages={
    invalid_credentials:'이메일이나 비밀번호를 확인해 줘.',
    email_not_confirmed:'가입 확인 메일의 링크를 먼저 눌러 줘.',
    user_already_exists:'이미 가입한 이메일이야. 로그인하거나 비밀번호를 재설정해 줘.',
    weak_password:'비밀번호를 더 길고 추측하기 어렵게 정해 줘.',
    same_password:'현재 비밀번호와 다른 비밀번호를 정해 줘.',
    otp_expired:'메일 링크가 만료됐어. 새 링크를 요청해 줘.',
    over_email_send_rate_limit:'메일 요청이 많아 잠시 쉬고 있어. 조금 뒤 다시 시도해 줘.',
    over_request_rate_limit:'요청이 많아 잠시 쉬고 있어. 조금 뒤 다시 시도해 줘.',
    email_address_not_authorized:'가입 메일 발송 설정이 아직 준비되지 않았어. 운영자에게 알려 줘.',
    signup_disabled:'지금은 새 계정 가입을 받지 않고 있어.',
    session_not_found:'로그인이 만료됐어. 다시 로그인해 줘.',
    refresh_token_not_found:'로그인이 만료됐어. 다시 로그인해 줘.',
  };
  return Object.assign(Error(messages[code] || (error?.status===429 ? messages.over_request_rate_limit : '계정 서버에 연결하지 못했어. 잠시 뒤 다시 시도해 줘.')),{code});
}
export function checkPassword(password,confirmation) {
  if (typeof password!=='string' || password.length<12 || password.length>128) throw Error('비밀번호는 12~128자로 정해 줘.');
  if (password!==confirmation) throw Error('두 비밀번호가 일치하지 않아.');
}

export function createAccountClient(config,{factory=createClient,onChange=()=>{},location=globalThis.location}={}) {
  const settings=checkAccountConfig(config);
  if (!settings) return null;
  const client=factory(settings.url,settings.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:'npsc:account:'+new URL(settings.url).hostname},
    global:{fetch:(input,init={})=>fetch(input,{...init,signal:init.signal ? AbortSignal.any([init.signal,AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000)})},
  });
  let user=null,recovery=false,closed=false;
  const publicUser=session=>session?.user ? {id:session.user.id,email:session.user.email || ''} : null;
  const redirect=()=>new URL(location.pathname,location.origin).href;
  const announce=(event,session)=>{
    user=publicUser(session);
    if (event==='PASSWORD_RECOVERY') recovery=true;
    if (!user) recovery=false;
    // Do not call another auth method while the SDK's auth lock is held.
    setTimeout(()=>{if (!closed) onChange({event,user,recovery});},0);
  };
  const {data:{subscription}}=client.auth.onAuthStateChange(announce);
  async function checked(result) {
    const value=await result;
    if (value.error) throw accountError(value.error);
    return value.data;
  }
  return {
    client,get user(){return user;},get recovery(){return recovery;},
    async initialize() {
      const data=await checked(client.auth.getSession());
      user=publicUser(data.session);
      return user;
    },
    async signIn(email,password) {return checked(client.auth.signInWithPassword({email:email.trim(),password}));},
    async signUp(email,password,confirmation) {
      checkPassword(password,confirmation);
      return checked(client.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:redirect()}}));
    },
    async reset(email) {return checked(client.auth.resetPasswordForEmail(email.trim(),{redirectTo:redirect()}));},
    async resend(email) {return checked(client.auth.resend({type:'signup',email:email.trim(),options:{emailRedirectTo:redirect()}}));},
    async password(password,confirmation) {
      checkPassword(password,confirmation);
      await checked(client.auth.updateUser({password}));
      recovery=false;
    },
    async signOut() {await checked(client.auth.signOut({scope:'local'}));user=null;recovery=false;},
    close(){closed=true;subscription.unsubscribe();},
  };
}
