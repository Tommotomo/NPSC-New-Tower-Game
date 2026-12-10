import {escapeHTML as h} from './shared.js';
import {placeById} from '../game/data.js';
const placeName=id=>placeById[id]?.name || id;

const action=(label,act,id='',secondary=false,disabled=false)=>`<button type="button" class="tower-btn${secondary ? ' secondary' : ''}" data-act="account-${act}"${id ? ` data-id="${h(id)}"` : ''}${disabled ? ' disabled' : ''}>${h(label)}</button>`;
const when=value=>{const time=new Date(value);return Number.isNaN(time.getTime()) ? '' : time.toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});};
export function accountView({user=null,mode='signin',busy=false,error='',message='',email='',records=[],localRecords=[],canBack=false,status=null,recovery=false,connected=true}={}) {
  const feedback=`<div class="account-feedback" aria-live="polite">${error ? `<p role="alert" class="account-error">${h(error)}</p>` : ''}${message ? `<p>${h(message)}</p>` : ''}</div>`;
  if (!user || recovery) {
    if (recovery) mode='password';
    const title=({signin:'등반 기록에 로그인',signup:'나의 계정 만들기',reset:'비밀번호 다시 정하기',password:'새 비밀번호 설정'})[mode] || '등반 기록에 로그인';
    const hasPassword=['signin','signup','password'].includes(mode),confirm=['signup','password'].includes(mode);
    const submit=({signin:'로그인',signup:'가입 확인 메일 받기',reset:'재설정 메일 받기',password:'새 비밀번호 저장'})[mode];
    return `<section class="account-page account-auth" aria-labelledby="account-title">
      <div class="account-intro"><p class="account-kicker">나의 등반 기록</p><h1 id="account-title">${title}</h1><p>한 계정에서 여러 등반자를 기르고,<br>다른 기기에서도 모험을 이어 가세요.</p></div>
      <form id="account-form" data-mode="${h(mode)}" class="account-form"${busy ? ' aria-busy="true"' : ''}>
        <fieldset${busy ? ' disabled' : ''}><legend class="sr-only">${title}</legend>
          ${mode!=='password' ? `<label>이메일<input name="email" type="email" autocomplete="email" inputmode="email" required maxlength="254" value="${h(email)}"></label>` : `<p>${h(user.email)}</p>`}
          ${hasPassword ? `<label>${mode==='password' ? '새 비밀번호' : '비밀번호'}<input name="password" type="password" autocomplete="${mode==='signin' ? 'current-password' : 'new-password'}" required${confirm ? ' minlength="12" maxlength="128"' : ''}></label>` : ''}
          ${confirm ? '<p class="account-help">비밀번호는 12자 이상으로 정해 주세요.</p><label>비밀번호 확인<input name="confirmation" type="password" autocomplete="new-password" required minlength="12" maxlength="128"></label>' : ''}
          ${feedback}<button type="submit" class="tower-btn">${busy ? '처리 중…' : submit}</button>
        </fieldset>
      </form>
      <div class="account-links">${mode==='signin' ? action('회원가입','mode','signup',true,busy)+action('비밀번호를 잊었나요?','mode','reset',true,busy) : mode==='password' ? action('로그아웃','logout','',true,busy) : action('로그인으로 돌아가기','mode','signin',true,busy)}
        ${mode==='signup' && message ? action('확인 메일 다시 받기','resend','',true,busy) : ''}</div>
      <p class="account-footnote">이 기기에 있던 캐릭터는 로그인 후 가져올 수 있어요.</p>
    </section>`;
  }
  const imported=new Set(records.map(record=>record.id));
  return `<section class="account-page" aria-labelledby="account-title">
    <header class="account-heading"><div><p class="account-kicker">${h(user.email)}</p><h1 id="account-title">나의 등반자</h1><p>이 계정의 캐릭터와 모험은 기기 간에 이어집니다.</p></div>
      <div class="account-actions">${canBack ? action('진행 중인 모험으로','back','',true,busy) : ''}${action('로그아웃','logout','',true,busy)}</div></header>
    ${feedback}
    <div class="account-toolbar"><p role="status" data-account-status>${h(status?.message || (connected ? '계정의 기록을 불러왔어요.' : '저장소 연결을 기다리고 있어요.'))}</p><div class="account-actions">${action('최신 기록 확인','refresh','',true,busy)}${action('새 캐릭터 만들기','create','',false,busy || !connected)}</div></div>
    <div class="account-characters">${records.length ? records.map(record=>`<article class="account-character"><div><h2>${h(record.name)}</h2><p>${h(placeName(record.place) || record.place)} · ${record.turn}턴</p><p class="account-help">마지막 저장 ${h(when(record.updatedAt))}</p></div>${action('이어서 플레이','select',record.id,false,busy)}</article>`).join('') : '<div class="account-empty"><h2>첫 등반자를 기다리고 있어요.</h2><p>새 캐릭터를 만들거나 아래에서 이 기기의 기록을 가져오세요.</p></div>'}</div>
    <details class="account-local"${!records.length && localRecords.length ? ' open' : ''}><summary>이 기기의 캐릭터 가져오기${localRecords.length ? ` · ${localRecords.length}명` : ''}</summary><p>캐릭터와 전체 일지를 계정에 복사해요. 이 기기의 원본은 그대로 남아요.</p>
      ${localRecords.length ? localRecords.map(record=>`<div class="account-local-record"><div><strong>${h(record.name)}</strong><span>${record.turn}턴 · ${h(when(record.updatedAt))}</span></div>${action(imported.has(record.id) ? '가져옴' : '계정으로 가져오기','migrate',record.id,true,busy || !connected || imported.has(record.id))}</div>`).join('') : '<p>이 브라우저에 저장된 캐릭터가 없어요.</p>'}
      <label class="account-import-label">JSON 백업 가져오기<input data-account-import type="file" accept=".json,application/json"${busy || !connected ? ' disabled' : ''}></label>
    </details>
    <p class="account-footnote">캐릭터·가방·뒤뜰·편지·일지가 함께 저장돼요. AI 제공사 API 키는 이 기기에서 계정별로 보관해요.</p>
  </section>`;
}
