import {dsIcon, escapeHTML as h} from './shared.js';
import {placeById} from '../game/data.js';
import {buildInfo} from '../game/build-info.js';
import {chapterContent} from './d3-chapter.js';
import {BRAND_MARK_SVG} from './brand-mark.js';
import {diaryStampUrl} from './residence-art.js';
const placeName=id=>placeById[id]?.name || id;
const brandCrest = () => BRAND_MARK_SVG.replace(' d3-only', '');

export function buildVersionStamp(info=buildInfo) {
  const label=typeof info?.label==='string' ? info.label.trim() : '';
  if (!label) return '';
  const title=typeof info?.title==='string' && info.title.trim() ? ` title="${h(info.title.trim())}"` : '';
  return `<span class="build-version-stamp" data-build-version aria-hidden="true"${title}>${h(label)}</span>`;
}

const action=(label,act,id='',secondary=false,disabled=false)=>`<button type="button" class="tower-btn${secondary ? ' secondary' : ''} ds-btn ds-btn--${secondary ? 'secondary' : 'primary'} ds-btn--md" data-act="account-${act}"${id ? ` data-id="${h(id)}"` : ''}${disabled ? ' disabled' : ''}>${h(label)}</button>`;
const when=value=>{const time=new Date(value);return Number.isNaN(time.getTime()) ? '' : time.toLocaleString('ko-KR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});};
function rememberLoginOption(rememberLogin,busy,context) {
  const help='account-remember-help-'+context;
  return `<div class="account-remember"><label><input type="checkbox" class="ds-checkbox-native" data-account-remember aria-describedby="${help}"${rememberLogin ? ' checked' : ''}${busy ? ' disabled' : ''}><span>로그인 상태 유지</span></label>
    <p id="${help}">${rememberLogin ? '이 브라우저에 로그인을 기억해요. 로그아웃하거나 사이트 데이터를 지우면 해제돼요.' : '이 탭에서만 로그인을 유지해요.'}</p></div>`;
}
export function accountSettingsView({user,status,rememberLogin=true,busy=false}={}) {
  if (!user) return '';
  return `<section class="settings-card"><h3>계정</h3><p class="account-kicker">${h(user.email)}</p>
    <p role="status" data-account-status>${h(status?.message || '계정에 저장됨')}</p>
    ${rememberLoginOption(rememberLogin,busy,'settings')}
    <div class="settings-actions ds-btn-group" data-layout="hug">${action('최신 기록 확인','refresh','',true,busy)}${action('이 기기의 캐릭터 가져오기','open','',true,busy)}${action('로그아웃','logout','',true,busy)}</div>
  </section>`;
}
// Render the current scene without deriving gameplay from an incomplete save.
function resumeScene({head,log},progress) {
  const entries=log.filter(entry=>entry && !entry.answerDeleted && typeof entry.text==='string' && entry.text.trim() && ['gm','player','companion'].includes(entry.role));
  const latest=entries.findLastIndex(entry=>entry.role==='gm');
  let first=latest<0 ? Math.max(0,entries.length-1) : latest;
  if (first>0 && entries[first-1].role==='player' && entries[first-1].turn===entries[first].turn) first--;
  const scene=entries.slice(first);
  const paragraphs=text=>text.trim().split(/\n\s*\n/u).map(paragraph=>`<p>${h(paragraph)}</p>`).join('');
  const body=scene.map(entry=>{
    const prose=paragraphs(entry.text);
    if (entry.role==='player') return `<div class="stage-player-line"><div class="stage-player-head"><strong>${h(head.player?.name || '등반자')}</strong></div>${prose}</div>`;
    if (entry.role==='companion') return `<div class="stage-companion-entry"><blockquote>${typeof entry.speaker==='string' ? `<span>${h(entry.speaker)}</span>` : ''}${prose}</blockquote></div>`;
    return `<div class="stage-gm-entry"><div class="stage-gm-block">${prose}</div></div>`;
  }).join('');
  const value=Number.isFinite(progress?.completed) && Number.isFinite(progress?.total) && progress.total>0
    ? ` value="${Math.max(0,Math.min(1,progress.completed/progress.total))}"` : '';
  return `<section class="account-page account-resume scene-refined" aria-labelledby="account-title" aria-describedby="account-resume-status">
    <header class="account-resume-heading"><p class="account-kicker">${h(head.player?.name || '나의 등반자')}</p><h1 id="account-title">${h(placeName(head.place) || '마지막 장면')}</h1></header>
    <div class="stage-prose account-resume-prose" tabindex="0" aria-label="마지막 장면">${body || '<p>마지막으로 머물렀던 장면을 불러오고 있어요.</p>'}</div>
    <footer class="account-resume-footer"><p id="account-resume-status" role="status">지난 기록을 연결하고 있어요.</p><progress data-account-load-progress max="1"${value} aria-label="지난 기록 연결"></progress></footer>
    ${buildVersionStamp()}
  </section>`;
}
export function accountView({user=null,busy=false,resuming=false,resumePreview=null,loadProgress=null,rememberLogin=true,error='',message='',records=[],localRecords=[],canBack=false,status=null,connected=true}={}) {
  const feedback=`<div class="account-feedback" aria-live="polite">${error ? `<p role="alert" class="account-error">${h(error)}</p>` : ''}${message ? `<p>${h(message)}</p>` : ''}</div>`;
  if (!user) {
    return `<section class="account-page account-auth" aria-labelledby="account-title">
      <div class="account-orbit" aria-hidden="true"><i></i><i></i></div>
      <div class="account-auth-card">
        <div class="account-brand-head">
          <span class="account-brand-mark" aria-hidden="true">${brandCrest()}</span>
          <span class="account-brand-sub">NPSC · 종문성 등반자 기록원</span>
        </div>
        <div class="account-intro"><p class="account-kicker">나의 등반 기록</p><h1 id="account-title">등반 기록에 로그인</h1><p>한 계정에서 여러 등반자를 기르고,<br>다른 기기에서도 모험을 이어 가세요.</p></div>
        ${feedback}
        ${rememberLoginOption(rememberLogin,busy,'login')}
        <button type="button" class="account-google" data-act="account-google"${busy ? ' disabled aria-busy="true"' : ''}><span class="account-google-icon" aria-hidden="true"><img src="./assets/google-signin-icon.png" alt="" width="40" height="40"></span><span>${busy ? 'Google 로그인 연결 중…' : 'Google 계정으로 로그인'}</span></button>
        <p class="account-google-help">처음 로그인하면 계정이 자동으로 만들어져요.</p>
        <p class="account-footnote">이 기기에 있던 캐릭터는 로그인 후 가져올 수 있어요.</p>
      </div>
    </section>`;
  }
  if (resuming && resumePreview) return resumeScene(resumePreview,loadProgress);
  if (resuming) return `<section class="d3-chapter is-town account-loading" role="status" aria-labelledby="account-title" aria-describedby="account-title-description" aria-busy="true">
    ${chapterContent({zone:'모험의 기록',description:'마지막으로 머물렀던 장면과 기록을 불러오고 있어요.',titleId:'account-title'})}
    ${buildVersionStamp()}
  </section>`;
  const imported=new Set(records.map(record=>record.id));
  return `<section class="account-page account-roster-page" aria-labelledby="account-title">
    <header class="account-heading">
      <div class="account-heading-main">
        <span class="account-brand-mark is-sm" aria-hidden="true">${brandCrest()}</span>
        <div>
          <p class="account-kicker">${h(user.email)}</p>
          <h1 id="account-title">나의 등반자</h1>
          <p>이 계정의 캐릭터와 모험은 기기 간에 이어집니다.</p>
        </div>
      </div>
      <div class="account-actions ds-btn-group" data-layout="hug">${canBack ? action('진행 중인 모험으로','back','',true,busy) : ''}${action('로그아웃','logout','',true,busy)}</div>
    </header>
    ${feedback}
    <div class="account-toolbar"><p role="status" data-account-status>${h(status?.message || (connected ? '계정의 기록을 불러왔어요.' : '저장소 연결을 기다리고 있어요.'))}</p><div class="account-actions ds-btn-group" data-layout="hug">${action('최신 기록 확인','refresh','',true,busy)}${action('새 캐릭터 만들기','create','',false,busy || !connected)}</div></div>
    <div class="account-characters">${records.length ? records.map((record, idx) => {
      const stamp = diaryStampUrl(record.place);
      const initial = [...String(record.name || '등')][0] || '등';
      const passNo = String(idx + 1).padStart(2, '0');
      return `<article class="account-character account-pass-card">
        <div class="account-pass-emblem" aria-hidden="true"><span>${h(initial)}</span><small>#${passNo}</small></div>
        <div class="account-pass-body">
          <div class="account-pass-top">
            <h2>${h(record.name)}</h2>
            <span class="account-pass-badge">등반패 · 제${passNo}호</span>
          </div>
          <p class="account-pass-where">${dsIcon('map-pin', {size: 'xs'})}<span>${h(placeName(record.place) || record.place)}</span><span aria-hidden="true">·</span><b>${record.turn}턴</b></p>
          <p class="account-help">마지막 저장 ${h(when(record.updatedAt))}</p>
        </div>
        ${stamp ? `<img class="account-pass-stamp" src="${h(stamp)}" width="66" height="75" alt="" aria-hidden="true" loading="lazy" draggable="false">` : ''}
        ${action('이어서 플레이','select',record.id,false,busy)}
      </article>`;
    }).join('') : '<div class="account-empty"><h2>첫 등반자를 기다리고 있어요.</h2><p>새 캐릭터를 만들거나 아래에서 이 기기의 기록을 가져오세요.</p></div>'}</div>
    <details class="account-local"${!records.length && localRecords.length ? ' open' : ''}><summary>이 기기의 캐릭터 가져오기${localRecords.length ? ` · ${localRecords.length}명` : ''}</summary><p>캐릭터와 전체 일지를 계정에 복사해요. 이 기기의 원본은 그대로 남아요.</p>
      ${localRecords.length ? localRecords.map(record=>`<div class="account-local-record"><div><strong>${h(record.name)}</strong><span>${record.turn}턴 · ${h(when(record.updatedAt))}</span></div>${action(imported.has(record.id) ? '가져옴' : '계정으로 가져오기','migrate',record.id,true,busy || !connected || imported.has(record.id))}</div>`).join('') : '<p>이 브라우저에 저장된 캐릭터가 없어요.</p>'}
      <label class="account-import-label">JSON 백업 가져오기<input data-account-import type="file" accept=".json,application/json"${busy || !connected ? ' disabled' : ''}></label>
    </details>
    <p class="account-footnote">캐릭터·가방·뒤뜰·편지·일지가 함께 저장돼요. AI 제공사 API 키는 이 기기에서 계정별로 보관해요.</p>
  </section>`;
}
