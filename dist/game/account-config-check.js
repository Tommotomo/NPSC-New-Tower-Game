export function checkAccountConfig(value) {
  const url=String(value?.url || '').trim(),publishableKey=String(value?.publishableKey || '').trim();
  if (!url && !publishableKey) return null;
  let parsed;
  try {parsed=new URL(url);} catch {throw Error('계정 서버 주소를 확인해 줘.');}
  if (parsed.protocol!=='https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname) || parsed.username || parsed.password || parsed.port || parsed.search || parsed.hash || parsed.pathname!=='/') {
    throw Error('계정 서버는 HTTPS Supabase 프로젝트 주소여야 해.');
  }
  let anon=false;
  if (publishableKey.startsWith('eyJ')) {
    try {anon=JSON.parse(atob(publishableKey.split('.')[1].replaceAll('-','+').replaceAll('_','/'))).role==='anon';} catch {}
  }
  if (!/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(publishableKey) && !anon) throw Error('브라우저에는 Publishable key 또는 anon 키만 사용할 수 있어.');
  return Object.freeze({url:parsed.origin,publishableKey});
}
