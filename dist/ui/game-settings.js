import {placeById} from '../game/data.js';
import {getJobView} from '../game/job-system.js';
import {worldTime} from '../game/world-clock.js';
import {actionButton, actionLink, escapeHTML as h, renderTabs} from './shared.js';
import {playerEditor} from './player-editor.js';
import {modelSettingsPanel, PROVIDER_NAMES} from './model-settings.js';
import {mailState} from '../game/mail.js';
import {MAIL_FREQUENCIES} from '../game/mail-data.js';
import {PORCH_FREQUENCIES, porchFrequency} from '../game/gate-notes-data.js';
import {RANDOM_MAIL_CATEGORIES, RANDOM_MAIL_FREQUENCIES} from '../game/random-mail-data.js';
import {chronicleState, pendingChapterSpan, CHAPTER_TURN_INTERVAL} from '../game/chapter-memory.js';
import {linkedSiblingFootprints, sharedGuildBoardEntries} from '../game/account-world.js';
import {requestHistorySection} from './request-history.js';
import {sfx} from './sfx.js';
import {getMusicMode, MUSIC_MODES} from './music-player.js';
import {shortcutSettingsCards} from './shortcuts.js';
import {displayPrefs, LAYOUT_WIDTHS, sceneFontSelectHTML, STREAM_UNITS, streamPrefs} from './display-prefs.js';
import {accentThemePrefs, ACCENT_THEMES, visualThemePrefs, VISUAL_THEMES} from './visual-theme.js';
import {customAccentPalette, savedCustomAccent} from './accent-custom.js';
import {accountSettingsView} from './account.js';

export const GAME_SETTINGS_ICON = 'settings';
const savedAt = new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short'});
const sfxPreviews = [
  ['click', '클릭'],
  ['footstep', '발걸음'],
  ['dice', '다이스'],
  ['questClaim', '보상'],
  ['use', '물약'],
  ['letterArrive', '편지 도착'],
  ['letterOpen', '편지 펼침'],
  ['porchKnock', '평상 손님 노크'],
  ['meow', '고양이'],
  ['bark', '강아지'],
];
const combatSfxPreviews = [
  ['combatEncounter', '보스 조우', 'data-boss="true"'],
  ['hitMelee', '근접 타격', ''],
  ['hitPrecision', '정밀 타격', ''],
  ['hitArcane', '마력 타격', ''],
  ['playerHit', '아군 피격', ''],
  ['enemyAmbush', '선제 기습', ''],
  ['enemyDefeat', '적 격퇴', ''],
  ['combatGuard', '방호', ''],
  ['combatHeal', '치유', ''],
  ['combatSkill', '기술 시전', ''],
  ['levelUp', '레벨업', 'data-milestone="true"'],
  ['jobAdvance', '전직 · 각성', 'data-stage="3"'],
];

function bgmSettingsSection(musicMode) {
  const mode = musicMode === 'playlist' ? 'playlist' : 'town';
  const buttons = MUSIC_MODES.map(option => {
    const selected = option.id === mode;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--${selected ? 'primary' : 'secondary'} ds-btn--sm bgm-mode-btn" data-act="set-music-mode" data-id="${h(option.id)}" aria-pressed="${selected}">${h(option.label)}</button>`;
  }).join('');
  return `<section class="bgm-settings-section"><h3>배경 음악</h3>
    <p>기본 플레이리스트를 순서대로 들을지, 이동하는 마을과 탑 던전에 맞춰 배경 음악을 페이드인으로 바꿀지 고를 수 있어.</p>
    <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:${MUSIC_MODES.length}" role="group" aria-label="배경 음악 재생 방식">${buttons}</div>
  </section>`;
}

function sfxSettingsSection(audio) {
  const enabled = Boolean(audio?.enabled);
  const pct = Math.round(Math.max(0, Math.min(1, Number(audio?.volume ?? 0.7))) * 100);
  const on = enabled && pct > 0;
  const previews = sfxPreviews.map(([id, label]) =>
    `<button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${id === 'use' ? ' data-item-id="item.potion.01"' : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  const combatPreviews = combatSfxPreviews.map(([id, label, extra]) =>
    `<button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${extra ? ' ' + extra : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  return `<section class="sfx-settings-section"><h3>효과음</h3>
    <p>클릭, 주사위 판정, 이동 발걸음, 편지 도착·펼침, 전투 타격·피격·조우 효과음을 켜거나 볼륨을 조절할 수 있어.</p>
    <div class="sfx-settings-controls">
      <button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-btn ds-btn--${on ? 'primary' : 'secondary'} ds-btn--md sfx-power-btn" data-act="toggle-sfx" aria-pressed="${on}">${on ? '효과음 켜짐' : '효과음 꺼짐'}</button>
      <label class="sfx-volume-row">
        <span class="sfx-volume-label">볼륨</span>
        <input type="range" class="sfx-volume-slider" name="sfxVolume" min="0" max="100" step="5" value="${pct}" data-sfx-volume aria-label="효과음 볼륨">
        <output class="sfx-volume-value dossier-mono" data-sfx-value>${on ? pct + '%' : 'OFF'}</output>
      </label>
    </div>
    <div class="sfx-preview-row" role="group" aria-label="효과음 미리듣기">
      <small>기본 미리듣기</small>
      <div class="settings-actions ds-btn-group" data-layout="hug">${previews}</div>
    </div>
    <div class="sfx-preview-row" role="group" aria-label="전투 효과음 미리듣기">
      <small>전투 미리듣기</small>
      <div class="settings-actions ds-btn-group" data-layout="hug">${combatPreviews}</div>
    </div>
  </section>`;
}

function slotLocation(record) {
  return [placeById[record.place]?.name, record.turn + '턴'].filter(Boolean).join(' · ');
}

function recordList(records, busy) {
  if (!records.length) return '<p class="vx-empty">이어 할 다른 기록이 없어.</p>';
  return '<ul class="settings-records">' + records.map(record => {
    const timestamp = Date.parse(record.updatedAt);
    const location = slotLocation(record);
    const updated = Number.isFinite(timestamp) ? ' · ' + savedAt.format(timestamp) + ' 저장' : '';
    return '<li>' + actionButton(record.name, 'slot', 'book', 'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary',
      `data-id="${h(record.id)}" aria-label="${h(record.name + ' · ' + location + updated + ' 이어 하기')}"${busy ? ' disabled' : ''}`) +
      `<small>${h(location + updated)}</small><div class="ds-btn-group settings-actions" data-layout="hug">${saveActions(record,busy)}</div></li>`;
  }).join('') + '</ul>';
}

function saveActions(record,busy) {
  const attrs=`data-id="${h(record.id)}"${busy ? ' disabled' : ''}`;
  return actionButton('JSON 백업','save-export','download','tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm',attrs)+
    actionButton('업데이트 전 원본','save-original','download','tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm',attrs)+
    actionButton('슬롯 삭제','save-delete','trash','tower-btn secondary ds-btn ds-btn--danger ds-btn--sm settings-delete-slot',attrs);
}

function worldClockSettings(state, {busy,preview}) {
  if (!state?.clock) return '';
  const {year,month,dayOfMonth,time}=worldTime(state);
  const date=[String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(dayOfMonth).padStart(2,'0')].join('-');
  const reason=preview ? '미리보기에서는 날짜와 시간을 확인할 수 있어.' :
    state.pendingReply ? '진행 중인 장면을 마친 뒤 변경할 수 있어.' : busy ? '현재 작업을 마친 뒤 변경할 수 있어.' : '';
  const disabled=reason ? ' disabled' : '';
  return `<section class="settings-card"><h3 id="world-clock-heading">월드 날짜와 시간</h3>
    <form id="world-clock-form" class="settings-world-clock" data-slot="${h(state.id)}" aria-labelledby="world-clock-heading">
      <label><span class="display-setting-label">날짜</span>
        <input type="date" class="ds-input" name="worldDate" value="${h(date)}" min="0001-01-01" max="9999-12-31" required${disabled}></label>
      <label><span class="display-setting-label">시간</span>
        <input type="time" class="ds-input" name="worldTime" value="${h(time)}" step="60" required${disabled}></label>
      <button type="submit" class="tower-btn secondary ds-btn ds-btn--primary ds-btn--md" aria-label="월드 날짜와 시간 저장"${disabled}>저장</button>
      <output data-clock-feedback aria-live="polite"></output>
    </form>
    <p>앞으로 넘긴 시간만큼 뒤뜰의 성장과 연구도 진행돼. 날짜를 뒤로 바꿔도 이미 자란 만큼은 유지돼.</p>
    ${reason ? '<p>'+h(reason)+'</p>' : ''}
  </section>`;
}

function displaySettingsSection(display, visualTheme, accentTheme, stream) {
  const activeWidth = display?.layoutWidth || 'full';
  const buttons = LAYOUT_WIDTHS.map(option => {
    const selected = option.id === activeWidth;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--${selected ? 'primary' : 'secondary'} ds-btn--md ds-btn--multiline layout-width-btn" data-act="set-layout-width" data-id="${h(option.id)}" aria-pressed="${selected}"><strong>${h(option.label)}</strong><small class="dossier-mono">${h(option.caption)}</small></button>`;
  }).join('');
  const themeButtons = VISUAL_THEMES.map(option => {
    const selected = option.id === visualTheme;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--${selected ? 'primary' : 'secondary'} ds-btn--md visual-theme-btn" data-act="set-visual-theme" data-id="${h(option.id)}" aria-pressed="${selected}">${h(option.label)}</button>`;
  }).join('');
  const customHex = savedCustomAccent();
  const customPal = customAccentPalette(customHex);
  const accentButtons = ACCENT_THEMES.map(base => {
    const option = base.custom ? {...base, swatch: customPal.em, inkSwatch: customPal.emInk, bgSwatch: customPal.dark.g0} : base;
    const selected = option.id === accentTheme;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--secondary ds-btn--md accent-theme-btn" data-act="set-accent-theme" data-id="${h(option.id)}" aria-pressed="${selected}" style="--accent-swatch:${h(option.swatch)};--accent-ink-swatch:${h(option.inkSwatch)};--accent-bg-swatch:${h(option.bgSwatch)}"><i class="accent-theme-swatch" aria-hidden="true"></i><span>${h(option.label)}</span></button>`;
  }).join('');
  return `<section class="display-settings-section"><h3>화면 · 읽기 설정</h3>
    <p>테마, 포인트 컬러, 화면 너비와 현재 장면 본문 글자 크기를 조절할 수 있어.</p>
    <div class="display-setting-group">
      <span class="display-setting-label">테마</span>
      <div class="visual-theme-grid" role="group" aria-label="화면 테마">${themeButtons}</div>
    </div>
    <div class="display-setting-group display-accent-group">
      <span class="display-setting-label">포인트 컬러</span>
      <div class="accent-theme-grid" role="group" aria-label="포인트 컬러">${accentButtons}</div>
      <label class="accent-custom-row"><span>직접 고를 색</span><input type="color" data-accent-custom value="${h(customHex.toLowerCase())}" aria-label="포인트 컬러 직접 고르기"><code class="dossier-mono" data-accent-custom-code>${h(customHex)}</code></label>
    </div>
    <div class="display-setting-group">
      <span class="display-setting-label">레이아웃 너비</span>
      <div class="layout-width-grid" role="group" aria-label="레이아웃 가로 너비">${buttons}</div>
    </div>
    <label class="display-font-row">
      <span class="display-setting-label">현재 장면 글자 크기</span>
      ${sceneFontSelectHTML(display?.sceneFontSize)}
    </label>
    <div class="display-setting-group">
      <span class="display-setting-label">실시간 스트리밍 출력</span>
      <div class="visual-theme-grid" role="group" aria-label="실시간 스트리밍 출력">
        <button type="button" class="tower-btn ${stream?.enabled !== false ? '' : 'secondary'} ds-btn ds-btn--${stream?.enabled !== false ? 'primary' : 'secondary'} ds-btn--md visual-theme-btn" data-act="set-scene-streaming" data-id="on" aria-pressed="${stream?.enabled !== false}">켜짐</button>
        <button type="button" class="tower-btn ${stream?.enabled === false ? '' : 'secondary'} ds-btn ds-btn--${stream?.enabled === false ? 'primary' : 'secondary'} ds-btn--md visual-theme-btn" data-act="set-scene-streaming" data-id="off" aria-pressed="${stream?.enabled === false}">꺼짐</button>
      </div>
      <small class="display-setting-help">장면 응답이 생성되는 대로 텍스트란에 바로 표시해. 끄면 전체 문장이 완성된 뒤 한 번에 나타나.</small>
    </div>
    <div class="display-setting-group">
      <span class="display-setting-label">스트리밍 출력 단위</span>
      <div class="stream-unit-grid" role="group" aria-label="스트리밍 출력 단위">${STREAM_UNITS.map(option => {
        const selected = option.id === (stream?.unit || 'token');
        const off = stream?.enabled === false;
        return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--${selected ? 'primary' : 'secondary'} ds-btn--md ds-btn--multiline layout-width-btn stream-unit-btn" data-act="set-stream-unit" data-id="${h(option.id)}" aria-pressed="${selected}"${off ? ' disabled' : ''}><strong>${h(option.label)}</strong><small>${h(option.caption)}</small></button>`;
      }).join('')}</div>
    </div>
  </section>`;
}

const settingsTabs = [
  ['general', '일반 · 화면'],
  ['ai', '모델 · AI'],
  ['saves', '기록 관리'],
  ['keys', '단축키'],
];

function porchSettingsSection(state, {busy, preview}) {
  if (!state) return '';
  const frequency=porchFrequency(state);
  const disabled=state.pendingReply || busy || preview ? ' disabled' : '';
  const buttons=Object.entries(PORCH_FREQUENCIES).map(([key, spec])=>{
    const on=frequency===key;
    const limit=spec.dailyCap ? `하루 최대 ${spec.dailyCap}명` : '새 방문 없음';
    return `<button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-btn ds-btn--${on ? 'primary' : 'secondary'} ds-btn--md ds-btn--multiline" data-act="porch-setting-freq" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}<small>${h(limit)}</small></button>`;
  }).join('');
  return `<section class="settings-card porch-settings-section"><h3>평상 손님</h3>
    <p>평상에 들르는 손님의 빈도를 정해. 빈도가 높을수록 방문 확률이 올라가지만, 약속 손님과 특별 상인을 합쳐 같은 시간대에는 새 손님이 한 명만 와.</p>
    <div class="porch-frequency-setting">
      <span class="display-setting-label">손님 방문 빈도 <small>(게임 속 하루 기준)</small></span>
      <div class="porch-frequency-grid" role="group" aria-label="평상 손님 방문 빈도">${buttons}</div>
    </div>
    <p><small>현재 등반 기록에 저장돼. 끔이어도 이미 온 손님과 쪽지 교환·답례 뒤 약속된 방문은 이어져.</small></p>
  </section>`;
}

function mailSettingsSection(state, {busy, preview, modelStatus}) {
  if (!state) return '';
  const settings = mailState(state).settings;
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const configured = new Set(modelStatus?.configuredProviders || []);
  const modelOptions = [
    `<option value="scene"${settings.letterModel === 'scene' ? ' selected' : ''}>장면 모델과 같게</option>`,
    ...registered
      .filter(item => !configured.size || configured.has(item.provider))
      .map(item => {
        const val = `${item.provider}:${item.model}`;
        const label = `${PROVIDER_NAMES[item.provider] || item.provider} · ${item.model}`;
        return `<option value="${h(val)}"${settings.letterModel === val ? ' selected' : ''}>${h(label)}</option>`;
      }),
    `<option value="fallback"${settings.letterModel === 'fallback' ? ' selected' : ''}>기본 서술 (모델 사용 안 함)</option>`,
  ].join('');
  const freqButtons = Object.keys(MAIL_FREQUENCIES).map(key => {
    const on = settings.frequency === key;
    return `<button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-btn ds-btn--${on ? 'primary' : 'secondary'} ds-btn--sm" data-act="mail-setting-freq" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}</button>`;
  }).join('');
  const randomFreq = settings.random || '보통';
  const randomOff = new Set(settings.randomOff || []);
  const randomButtons = Object.keys(RANDOM_MAIL_FREQUENCIES).map(key => {
    const on = randomFreq === key;
    return `<button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-btn ds-btn--${on ? 'primary' : 'secondary'} ds-btn--sm" data-act="mail-setting-random" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}</button>`;
  }).join('');
  const randomCats = Object.values(RANDOM_MAIL_CATEGORIES).map(cat => {
    const on = !randomOff.has(cat.id);
    return `<button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-chip" data-act="mail-setting-random-cat" data-id="${h(cat.id)}" aria-pressed="${on}"${disabled}>${h(cat.label)}</button>`;
  }).join('');
  return `<section class="settings-card mail-settings-section"><h3>편지 · 서신 설정</h3>
    <p>편지와 교환일기에 쓸 모델을 따로 고를 수 있어. 오늘의 일기를 처음 열면 상대마다 한 번씩 짧은 글을 요청해. 기본 서술을 고르면 모델을 쓰지 않아.</p>
    <label class="display-font-row">
      <span class="display-setting-label">서신 받을 모델</span>
      <select class="scene-font-select ds-select" data-mail-setting="letterModel" aria-label="서신 받을 모델"${disabled}>${modelOptions}</select>
    </label>
    <div class="display-setting-group">
      <span class="display-setting-label">편지 빈도 <small>(끔이어도 답장·계기 편지는 옴)</small></span>
      <div class="visual-theme-grid" role="group" aria-label="편지 빈도">${freqButtons}</div>
    </div>
    <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
      <button type="button" class="tower-btn ${settings.institutions ? '' : 'secondary'} ds-btn ds-btn--${settings.institutions ? 'primary' : 'secondary'} ds-btn--sm" data-act="mail-setting-toggle" data-id="institutions" aria-pressed="${settings.institutions}"${disabled}>기관 우편 받기 · ${settings.institutions ? '켜짐' : '꺼짐'}</button>
      <button type="button" class="tower-btn ${settings.useGuide ? '' : 'secondary'} ds-btn ds-btn--${settings.useGuide ? 'primary' : 'secondary'} ds-btn--sm" data-act="mail-setting-toggle" data-id="useGuide" aria-pressed="${settings.useGuide}"${disabled}>개인 지침(RP 지침) 적용 · ${settings.useGuide ? '켜짐' : '꺼짐'}</button>
    </div>
    <p><small>개인 지침 기본값은 끔이야. 켜면 편지 모델 요청 지침 앞에 붙고, 지침 길이만큼 요청이 커져.</small></p>
    <div class="display-setting-group">
      <span class="display-setting-label">잡우편 빈도 <small>(전단·회람·장난편지 같은 모델 없는 편지)</small></span>
      <div class="visual-theme-grid" role="group" aria-label="잡우편 빈도">${randomButtons}</div>
    </div>
    <div class="display-setting-group">
      <span class="display-setting-label">받을 잡우편 갈래 <small>(누르면 켜고 끔)</small></span>
      <div class="settings-actions ds-chip-group" role="group" aria-label="잡우편 갈래">${randomCats}</div>
    </div>
  </section>`;
}

function chronicleSettingsSection(state, {busy, preview, modelStatus, summaryBusy = false}) {
  if (!state) return '';
  const chronicle = chronicleState(state);
  const enabled = chronicle.settings?.enabled !== false;
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const chapterCount = chronicle.chapters?.length || 0;
  const noteCount = Object.keys(chronicle.characterNotes || {}).length;
  const manualSpan = pendingChapterSpan(state, {force: true});
  const canManual = Boolean(manualSpan && modelStatus?.phase === 'ready' && !summaryBusy && !state.pendingReply && !busy && !preview);
  const manualLabel = summaryBusy ? '장 요약 작성 중…' : manualSpan ? `지금 요약하기 (${manualSpan.fromTurn}~${manualSpan.toTurn}턴)` : '요약할 새 구간 없음';
  return `<section class="settings-card chronicle-settings-section"><h3>장기 기억 · 프롬프트 캐시</h3>
    <p>약 ${CHAPTER_TURN_INTERVAL}턴마다 또는 층을 넘을 때 장면 모델과 같은 모델로 장(章) 요약(5~8줄)과 인물별 기억 쪽지(2~3줄 · 편지 왕래 포함)를 정리해 저장해.</p>
    <p><small>저장된 장 요약 ${chapterCount}장 · 인물 기억 쪽지 ${noteCount}명 · 규칙 글과 개인 RP 지침은 제공사 방식에 맞춰 프롬프트 캐시 구간으로 자동 전송돼.</small></p>
    <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
      <button type="button" class="tower-btn ${enabled ? '' : 'secondary'} ds-btn ds-btn--${enabled ? 'primary' : 'secondary'} ds-btn--sm" data-act="chronicle-setting-toggle" data-id="enabled" aria-pressed="${enabled}"${disabled}>자동 장 요약 · ${enabled ? '켜짐' : '꺼짐'}</button>
      <button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm" data-act="summarize-chapter"${canManual ? '' : ' disabled'}>${h(manualLabel)}</button>
    </div>
  </section>`;
}

function loadTimingDetails(metrics) {
  if (!metrics || !Number.isFinite(metrics.total)) return '';
  const labels={cacheRead:'보관된 기록 읽기',preview:'최근 장면 표시',rpc:'서버 응답·다운로드·해석',read:'기기 기록 읽기',assemble:'기록 조립',restore:'기록 복원·검증',snapshot:'저장 준비',total:'전체'};
  const rows=Object.entries(labels).filter(([key])=>Number.isFinite(metrics[key]) && metrics[key]>=0)
    .map(([key,label])=>`<div><dt>${label}</dt><dd>${Math.round(metrics[key]).toLocaleString('ko-KR')} ms</dd></div>`).join('');
  const source={cloud:'계정에서 전체 기록을 불러왔어요.',delta:'이 기기의 기록에 계정의 새 내용을 이어 붙였어요.',cache:'이 기기의 기록이 최신인지 확인한 뒤 열었어요.',local:'이 기기에서 기록을 불러왔어요.'}[metrics.source] || '마지막으로 기록을 불러온 시간이에요.';
  const count=Number.isFinite(metrics.syncRequests) && metrics.syncRequests>=0 ? `<div><dt>기록 연결 요청</dt><dd>${Math.round(metrics.syncRequests).toLocaleString('ko-KR')}회</dd></div>` : '';
  const bytes=Number.isFinite(metrics.downloadBytes) && metrics.downloadBytes>=0 ? `<div><dt>받은 기록 크기 (압축 전)</dt><dd>${Math.round(metrics.downloadBytes).toLocaleString('ko-KR')} 바이트</dd></div>` : '';
  return `<details class="settings-card"><summary>최근 불러오기 시간</summary><p>${source}</p><dl>${rows}${count}${bytes}</dl></details>`;
}

function sharedWorldSettingsSection(state, {busy, preview}) {
  if (!state) return '';
  const isolated = state.field?.worldFootprint?.isolated === true;
  const siblings = isolated ? [] : linkedSiblingFootprints(state);
  const currentVisible = isolated ? [] : sharedGuildBoardEntries(state);
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const rev = state.field?.revision ?? 0;
  const summaryLine = isolated
    ? '현재 독립 세계선이야. 다른 내 캐릭터와 혼인·숙원·회보·소문이 섞이지 않아.'
    : siblings.length
      ? `연결된 다른 등반자 ${siblings.length}명 (현재 달력 시점 기준 길드·소문에 알려진 등반자 ${currentVisible.length}명: ${currentVisible.map(c => c.name).join(' · ') || '아직 탑 진입 전'})`
      : '같은 계정의 다른 등반자가 생기면 약혼·결혼·숙원 후원이 세계관에 정착되고, 길드 명부·회보·소문·NPC 인연으로 공유돼.';
  return `<section class="settings-card"><h3>계정 공유 세계선</h3>
    <p>한 계정 안의 캐릭터들이 절대 세계 달력을 기준으로 하나의 탑 세계관을 공유해. 내 현재 날짜 이전에 일어난 행적만 소문·길드·대화에 반영되며 평상시에는 추가 토큰을 쓰지 않아.</p>
    <p><small>${h(summaryLine)}</small></p>
    <div class="settings-actions ds-btn-group" data-layout="hug">
      <button type="button" class="tower-btn ${isolated ? 'secondary' : ''} ds-btn ds-btn--${isolated ? 'secondary' : 'primary'} ds-btn--sm" data-act="field-action" data-command="toggle-world-link" data-id="world-link" data-revision="${h(rev)}" aria-pressed="${!isolated}"${disabled}>공유 세계선 연동 · ${isolated ? '꺼짐 (독립 세계선)' : '켜짐'}</button>
    </div>
  </section>`;
}

export function gameSettingsView({state,loadMetrics=null,records=[],account=null,requestHistory=[],editDraft=null,preview=false,busy=false,summaryBusy=false,modelOpen=false,activeTab='general',sfxSettings=sfx.getSettings(),musicMode=getMusicMode(),displaySettings=displayPrefs.get(),streamSettings=streamPrefs.get(),visualTheme=visualThemePrefs.get(),accentTheme=accentThemePrefs.get(),modelStatus=null}) {
  if (modelOpen) return modelSettingsPanel(preview);
  const guideLink = preview ? actionLink('디자인 가이드','./design-system.html',{className:'tower-btn secondary game-guide-link',glyph:'arrow-up-right',newTab:true}) : '';
  if (editDraft && state) {
    return `<section class="vx-sheet vx-character">
      ${playerEditor({player:editDraft,origin:state.player,mode:'edit',currentLevel:getJobView(state).level})}${guideLink}</section>`;
  }
  const selected = settingsTabs.some(([id]) => id === activeTab) ? activeTab : 'general';
  const tabsHtml = renderTabs({id:'settings-drawer', label:'게임 설정 분류', items:settingsTabs, value:selected, action:'settings-tab', className:'settings-tabs', tier:'panel', layout:'fixed'});
  let current = '';
  if (state) {
    const disabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
    current = `<section class="settings-card"><h3>현재 등반 기록</h3>
      <p class="settings-current"><strong>${h(state.player.name)}</strong><span>${h(slotLocation(state))}</span></p>
      <div class="settings-actions ds-btn-group" data-layout="hug">${actionButton('프로필 편집','edit-player','adjustments','tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm',disabled)}${saveActions(state,busy || preview)}</div>
    </section>`;
  }
  return `<div class="vx-sheet game-settings">
    ${tabsHtml}
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-general" aria-labelledby="settings-drawer-tab-general" data-settings-panel="general"${selected === 'general' ? '' : ' hidden'}>
      ${worldClockSettings(state,{busy,preview})}
      <div class="settings-card">${displaySettingsSection(displaySettings,visualTheme,accentTheme,streamSettings)}</div>
      ${porchSettingsSection(state,{busy,preview})}
      <div class="settings-card">${bgmSettingsSection(musicMode)}</div>
      <div class="settings-card">${sfxSettingsSection(sfxSettings)}</div>
      ${guideLink}
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-ai" aria-labelledby="settings-drawer-tab-ai" data-settings-panel="ai"${selected === 'ai' ? '' : ' hidden'}>
      <section class="settings-card"><h3>모델 연결과 롤플레이 지침</h3>
        <p>제공자 API 키와 등록 모델, 롤플레이 지침을 관리할 수 있어.</p>
        <div class="settings-actions ds-btn-group" data-layout="hug">${actionButton('모델·API 키 설정','model-settings','adjustments','tower-btn secondary ds-btn ds-btn--secondary ds-btn--md')}</div>
      </section>
      ${mailSettingsSection(state,{busy,preview,modelStatus})}
      ${chronicleSettingsSection(state,{busy,preview,modelStatus,summaryBusy})}
      <div class="settings-card">${requestHistorySection(requestHistory)}</div>
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-saves" aria-labelledby="settings-drawer-tab-saves" data-settings-panel="saves"${selected === 'saves' ? '' : ' hidden'}>
      ${account ? accountSettingsView({...account,busy}) : ''}
      ${current}
      ${sharedWorldSettingsSection(state,{busy,preview})}
      ${loadTimingDetails(loadMetrics)}
      <section class="settings-card"><h3>캐릭터 전환</h3>${recordList(records.filter(record => record.id !== state?.id),busy || preview)}</section>
      <section class="settings-card"><h3>백업과 기기 이전</h3>
        <p>JSON 백업에는 전체 모험과 기록이 담겨. API 키는 포함되지 않아. 가져온 백업은 별도 슬롯으로 복원돼.</p>
        <div class="settings-actions ds-btn-group" data-layout="hug">${actionButton('JSON 백업 가져오기','save-import','upload','tower-btn secondary ds-btn ds-btn--secondary ds-btn--md',busy || preview ? ' disabled' : '')}</div>
        <input type="file" accept=".json,application/json" data-save-import hidden aria-label="모험 JSON 백업 선택">
        <output data-save-feedback aria-live="polite"></output>
      </section>
      <section class="settings-card"><h3>새 등반 기록</h3>
        ${state ? '<p>새 기록은 별도 슬롯에 저장돼. 지금 기록은 언제든 이어 할 수 있어.</p>' : ''}
        <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:${state ? 2 : 1}">
          ${actionButton('새 캐릭터 생성','new','plus','tower-btn ds-btn ds-btn--primary ds-btn--md',busy ? ' disabled' : '')}
          ${state ? actionButton('현재 등반자로 새로 시작','restart-profile','book','tower-btn secondary ds-btn ds-btn--secondary ds-btn--md',busy ? ' disabled' : '') : ''}
        </div>
      </section>
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-keys" aria-labelledby="settings-drawer-tab-keys" data-settings-panel="keys"${selected === 'keys' ? '' : ' hidden'}>
      ${shortcutSettingsCards()}
    </div>
  </div>`;
}
