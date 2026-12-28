import {placeById} from '../game/data.js';
import {getJobView} from '../game/job-system.js';
import {worldTime} from '../game/world-clock.js';
import {actionButton, actionLink, dsEmpty, dsSwitch, escapeHTML as h, renderTabs} from './shared.js';
import {playerEditor} from './player-editor.js';
import {modelSettingsPanel, PROVIDER_NAMES} from './model-settings.js';
import {mailState} from '../game/mail.js';
import {MAIL_FREQUENCIES, MAIL_LIMITS} from '../game/mail-data.js';
import {PORCH_FREQUENCIES, porchFrequency, porchNotificationsEnabled} from '../game/gate-notes-data.js';
import {RANDOM_MAIL_CATEGORIES, RANDOM_MAIL_FREQUENCIES} from '../game/random-mail-data.js';
import {chronicleState, pendingChapterSpan, CHAPTER_TURN_INTERVAL} from '../game/chapter-memory.js';
import {activeRomanticPartners} from '../game/romantic-memory.js';
import {linkedSiblingFootprints, sharedGuildBoardEntries} from '../game/account-world.js';
import {characterCount, ROMANTIC_SCENE_LIMIT} from '../game/model-limits.js';
import {
  buildRoleEffortOptions,
  clampEffortToModel,
  EFFORT_LABELS,
  findRegisteredModelEffort,
  formatEffortLabel,
  modelEffortCapabilities,
  resolveEffectiveEffort,
} from '../game/model-effort.js';
import {requestHistorySection} from './request-history.js';
import {sfx} from './sfx.js';
import {getMusicMode, MUSIC_MODES} from './music-player.js';
import {shortcutSettingsCards} from './shortcuts.js';
import {displayPrefs, LAYOUT_WIDTHS, sceneFontSelectHTML, STREAM_UNITS, streamPrefs} from './display-prefs.js';
import {REPLY_HANDWRITINGS, replyHandwritingPrefs} from './reply-handwriting.js';
import {accentThemePrefs, ACCENT_THEMES} from './visual-theme.js';
import {customAccentPalette, savedCustomAccent} from './accent-custom.js';
import {accountSettingsView} from './account.js';
import {daylightPrefs, sunOrbitPrefs} from './daylight.js';
import {CHAPTER_MODES, chapterModePrefs} from './d3-chapter.js';

export const GAME_SETTINGS_ICON = 'settings';
export const SETTINGS_TABS = Object.freeze([
  ['general', '화면 · 소리'],
  ['world', '세계 · 생활'],
  ['ai', 'AI · 모델'],
  ['saves', '계정 · 기록'],
  ['keys', '단축키'],
]);

const savedAt = new Intl.DateTimeFormat('ko-KR', {dateStyle: 'short', timeStyle: 'short'});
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

function appearanceSettingsSection(display, accentTheme) {
  const activeWidth = display?.layoutWidth || 'full';
  const widthButtons = LAYOUT_WIDTHS.map(option => {
    const selected = option.id === activeWidth;
    return `<button type="button" class="ds-segmented__item" data-act="set-layout-width" data-id="${h(option.id)}" aria-pressed="${selected}" title="${h(option.caption)}">${h(option.label)}</button>`;
  }).join('');
  const activeChapterMode = chapterModePrefs.get();
  const chapterButtons = CHAPTER_MODES.map(option => {
    const selected = option.id === activeChapterMode;
    return `<button type="button" class="ds-segmented__item" data-act="set-chapter-mode" data-id="${h(option.id)}" aria-pressed="${selected}" title="${h(option.caption)}">${h(option.label)}</button>`;
  }).join('');
  const customHex = savedCustomAccent();
  const customPal = customAccentPalette(customHex);
  const accentButtons = ACCENT_THEMES.map(base => {
    const option = base.custom ? {...base, swatch: customPal.em, inkSwatch: customPal.emInk, bgSwatch: customPal.dark.g0} : base;
    const selected = option.id === accentTheme;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} ds-btn ds-btn--secondary ds-btn--md accent-theme-btn" data-act="set-accent-theme" data-id="${h(option.id)}" aria-pressed="${selected}" style="--accent-swatch:${h(option.swatch)};--accent-ink-swatch:${h(option.inkSwatch)};--accent-bg-swatch:${h(option.bgSwatch)}"><i class="accent-theme-swatch" aria-hidden="true"></i><span>${h(option.label)}</span></button>`;
  }).join('');
  return `<section class="settings-card settings-section display-settings-section"><h3>외관 · 테마</h3>
    <div class="settings-block display-accent-group">
      <div class="settings-block-head">
        <span class="ds-setting-row__label">포인트 컬러</span>
        <label class="accent-custom-row"><span>직접 고를 색</span><input type="color" data-accent-custom value="${h(customHex.toLowerCase())}" aria-label="포인트 컬러 직접 고르기"><code class="dossier-mono" data-accent-custom-code>${h(customHex)}</code></label>
      </div>
      <div class="accent-theme-grid" role="group" aria-label="포인트 컬러">${accentButtons}</div>
    </div>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy"><span class="ds-setting-row__label">레이아웃 너비</span></div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="레이아웃 가로 너비">${widthButtons}</div>
    </div>
    <div class="ds-setting-row daylight-row">
      ${dsSwitch({label:'시간대에 따라 바탕 바꾸기',description:'게임 시각에 맞춰 메인 화면 바탕의 빛이 새벽 · 아침 · 낮 · 저녁 · 밤으로 바뀌어. 끄면 늘 같은 바탕이야.',checked:daylightPrefs.get(),attrs:'data-daylight'})}
    </div>
    <div class="ds-setting-row sun-orbit-row">
      ${dsSwitch({label:'해의 궤도 표시',description:'바탕에 해 · 달과 그 길을 그려. 꺼도 빛은 게임 시각을 따라 바뀌어.',checked:sunOrbitPrefs.get(),disabled:!daylightPrefs.get(),attrs:'data-sun-orbit'})}
    </div>
    <div class="ds-setting-row chapter-splash-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">지역 이동 화면</span>
        <small class="ds-hint">마을이나 층을 옮길 때 그곳 일러스트와 소개 표제를 띄워.</small>
      </div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="지역 이동 화면">${chapterButtons}</div>
    </div>
  </section>`;
}

function replyHandwritingSection() {
  const selected = replyHandwritingPrefs.get();
  const options = REPLY_HANDWRITINGS.map(({id,label}) =>
    `<option value="${id}"${selected === id ? ' selected' : ''}>${h(label)}</option>`
  ).join('');
  return `<section class="settings-card settings-section reply-handwriting-settings">
    <h3>교환일기</h3>
    <label class="ds-setting-row">
      <span class="ds-setting-row__label">내 손글씨체</span>
      <select class="ds-select ds-select--sm settings-font-select" data-reply-handwriting aria-label="내 손글씨체">${options}</select>
    </label>
    <div class="reply-handwriting-sample" aria-label="손글씨 미리보기">내일은 같이 산책할래?</div>
    <small class="ds-hint">이 브라우저에서 작성 중인 글과 지난 답장에 적용돼.</small>
    <small class="reply-handwriting-credit">부산단디손글씨 · 부산광역시</small>
  </section>`;
}

function readingSettingsSection(display, stream) {
  const streamingOn = stream?.enabled !== false;
  return `<section class="settings-card settings-section reading-settings-section"><h3>장면 읽기</h3>
    <label class="ds-setting-row display-font-row">
      <span class="ds-setting-row__label">현재 장면 글자 크기</span>
      ${sceneFontSelectHTML(display?.sceneFontSize)}
    </label>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">실시간 스트리밍 출력</span>
        <small class="ds-hint">응답이 생성되는 대로 바로 표시해. 끄면 완성된 뒤 한 번에 나타나.</small>
      </div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="실시간 스트리밍 출력">
        <button type="button" class="ds-segmented__item" data-act="set-scene-streaming" data-id="on" aria-pressed="${streamingOn}">켜짐</button>
        <button type="button" class="ds-segmented__item" data-act="set-scene-streaming" data-id="off" aria-pressed="${!streamingOn}">꺼짐</button>
      </div>
    </div>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy"><span class="ds-setting-row__label">스트리밍 출력 단위</span></div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="스트리밍 출력 단위">${STREAM_UNITS.map(option => {
        const selected = option.id === (stream?.unit || 'token');
        return `<button type="button" class="ds-segmented__item" data-act="set-stream-unit" data-id="${h(option.id)}" aria-pressed="${selected}" title="${h(option.caption)}"${!streamingOn ? ' disabled' : ''}>${h(option.label)}</button>`;
      }).join('')}</div>
    </div>
  </section>`;
}

function audioSettingsSection(musicMode, audio) {
  const mode = musicMode === 'playlist' ? 'playlist' : 'town';
  const bgmButtons = MUSIC_MODES.map(option => {
    const selected = option.id === mode;
    return `<button type="button" class="ds-segmented__item" data-act="set-music-mode" data-id="${h(option.id)}" aria-pressed="${selected}">${h(option.label)}</button>`;
  }).join('');

  const enabled = Boolean(audio?.enabled);
  const pct = Math.round(Math.max(0, Math.min(1, Number(audio?.volume ?? 0.7))) * 100);
  const on = enabled && pct > 0;
  const previews = sfxPreviews.map(([id, label]) =>
    `<button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${id === 'use' ? ' data-item-id="item.potion.01"' : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  const combatPreviews = combatSfxPreviews.map(([id, label, extra]) =>
    `<button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${extra ? ' ' + extra : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  const totalPreviews = sfxPreviews.length + combatSfxPreviews.length;

  return `<section class="settings-card settings-section audio-settings-section bgm-settings-section sfx-settings-section"><h3>소리 · 효과음</h3>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">배경 음악</span>
        <small class="ds-hint">순서대로 들을지, 이동하는 마을과 탑 던전에 맞출지 골라.</small>
      </div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="배경 음악 재생 방식">${bgmButtons}</div>
    </div>
    <div class="ds-setting-row sfx-settings-controls">
      <div class="ds-setting-row__copy"><span class="ds-setting-row__label">효과음</span></div>
      <div class="sfx-inline-controls">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sfx-power-btn" data-act="toggle-sfx" aria-pressed="${on}">${on ? '효과음 켜짐' : '효과음 꺼짐'}</button>
        <label class="sfx-volume-row">
          <span class="sfx-volume-label sr-only">볼륨</span>
          <input type="range" class="ds-range sfx-volume-slider" name="sfxVolume" min="0" max="100" step="5" value="${pct}" data-sfx-volume aria-label="효과음 볼륨">
          <output class="sfx-volume-value dossier-mono" data-sfx-value>${on ? pct + '%' : 'OFF'}</output>
        </label>
      </div>
    </div>
    <details class="ds-disclosure settings-disclosure sfx-preview-disclosure" data-settings-detail="sfx-previews">
      <summary class="ds-disclosure__summary settings-disclosure-summary"><span>효과음 미리듣기</span><span class="ds-badge ds-badge--count">${totalPreviews}종</span></summary>
      <div class="ds-disclosure__body settings-disclosure-body">
        <div class="sfx-preview-row" role="group" aria-label="효과음 미리듣기">
          <small>기본 미리듣기</small>
          <div class="settings-actions ds-btn-group" data-layout="hug">${previews}</div>
        </div>
        <div class="sfx-preview-row" role="group" aria-label="전투 효과음 미리듣기">
          <small>전투 미리듣기</small>
          <div class="settings-actions ds-btn-group" data-layout="hug">${combatPreviews}</div>
        </div>
      </div>
    </details>
  </section>`;
}

function worldClockSettings(state, {busy, preview}) {
  if (!state?.clock) return '';
  const {year, month, dayOfMonth, hour, minute, time} = worldTime(state);
  const date = [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(dayOfMonth).padStart(2, '0')].join('-');
  const twoDigits = value => String(value).padStart(2, '0');
  const options = (values, current, unit) => values.map(value =>
    '<option value="' + twoDigits(value) + '"' + (value === current ? ' selected' : '') + '>' + twoDigits(value) + unit + '</option>').join('');
  const hours = options(Array.from({length:24}, (_, index) => index), hour, '시');
  const currentMinute = minute % 10 ? '<option value="' + twoDigits(minute) + '" selected disabled>' + twoDigits(minute) + '분 (현재)</option>' : '';
  const minutes = currentMinute + options([0,10,20,30,40,50], minute, '분');
  const reason = preview ? '미리보기에서는 날짜와 시간을 확인할 수 있어.' :
    state.pendingReply ? '진행 중인 장면을 마친 뒤 변경할 수 있어.' : busy ? '현재 작업을 마친 뒤 변경할 수 있어.' : '';
  const disabled = reason ? ' disabled' : '';
  return `<section class="settings-card settings-section"><h3 id="world-clock-heading">월드 날짜와 시간</h3>
    <form id="world-clock-form" class="settings-world-clock" data-slot="${h(state.id)}" data-clock-time="${h(time)}" aria-labelledby="world-clock-heading">
      <label><span class="ds-setting-row__label">날짜</span>
        <input type="date" class="ds-input" name="worldDate" value="${h(date)}" min="0001-01-01" max="9999-12-31" required${disabled}></label>
      <div class="settings-clock-time" role="group" aria-label="시간"><span class="ds-setting-row__label" aria-hidden="true">시간</span>
        <div class="settings-clock-time-parts">
          <select class="ds-select ds-select--sm" name="worldHour" aria-label="시" required${disabled}>${hours}</select>
          <select class="ds-select ds-select--sm" name="worldMinute" aria-label="분" required${disabled}>${minutes}</select>
        </div>
      </div>
      <button type="submit" class="tower-btn secondary ds-btn ds-btn--primary ds-btn--md" aria-label="월드 날짜와 시간 저장"${disabled}>저장</button>
      <output data-clock-feedback aria-live="polite"></output>
    </form>
    <p class="settings-note">앞으로 넘긴 시간만큼 뒤뜰의 성장과 연구도 진행돼. 날짜를 뒤로 바꿔도 이미 자란 만큼은 유지돼.</p>
    ${reason ? '<p class="settings-note">' + h(reason) + '</p>' : ''}
  </section>`;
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
  return `<section class="settings-card settings-section"><h3>계정 공유 세계선</h3>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">공유 세계선 연동</span>
        <small class="ds-hint">절대 세계 달력을 기준으로 같은 계정 등반자의 행적이 소문·길드·인연에 반영돼.</small>
      </div>
      <div class="settings-actions ds-btn-group" data-layout="hug">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-act="field-action" data-command="toggle-world-link" data-id="world-link" data-revision="${h(rev)}" aria-pressed="${!isolated}" aria-label="공유 세계선 연동 · ${isolated ? '꺼짐 (독립 세계선)' : '켜짐'}"${disabled}>${isolated ? '꺼짐 · 독립' : '켜짐 · 연동'}</button>
      </div>
    </div>
    <div class="settings-status-box"><p>${h(summaryLine)}</p></div>
  </section>`;
}

function porchSettingsSection(state, {busy, preview}) {
  if (!state) return '';
  const frequency = porchFrequency(state);
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const buttons = Object.entries(PORCH_FREQUENCIES).map(([key, spec]) => {
    const on = frequency === key;
    const limit = spec.dailyCap ? `하루 최대 ${spec.dailyCap}명` : '새 방문 없음';
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--md ds-btn--multiline" data-act="porch-setting-freq" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}<small>${h(limit)}</small></button>`;
  }).join('');
  return `<section class="settings-card settings-section porch-settings-section"><h3>평상 손님</h3>
    <div class="settings-block porch-frequency-setting">
      <div class="settings-block-head">
        <span class="ds-setting-row__label">손님 방문 빈도 <small>(게임 속 하루 기준)</small></span>
      </div>
      <div class="porch-frequency-grid" role="group" aria-label="평상 손님 방문 빈도">${buttons}</div>
      <p class="settings-note">빈도가 높을수록 방문 확률이 올라가지만, 약속 손님과 특별 상인을 합쳐 같은 시간대에는 새 손님이 한 명만 와. 끔이어도 이미 온 손님과 약속된 방문은 이어져.</p>
    </div>
    <div class="settings-block">
      ${dsSwitch({label:'본편에서 평상 알림 받기',description:'새 손님이 오면 노크가 울리고 쪽지 소식도 알려 줘.',checked:porchNotificationsEnabled(state),disabled:Boolean(disabled),attrs:'data-porch-notifications'})}
    </div>
  </section>`;
}

function mailLifeSettingsSection(state, {busy, preview}) {
  if (!state) return '';
  const settings = mailState(state).settings;
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const freqButtons = Object.keys(MAIL_FREQUENCIES).map(key => {
    const on = settings.frequency === key;
    return `<button type="button" class="ds-segmented__item" data-act="mail-setting-freq" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}</button>`;
  }).join('');
  const loverDays = settings.loverGreetingDays ?? null;
  const loverOptions = [
    [null, '전체 설정 따름'], [0, '받지 않음'],
    ...Array.from({length: MAIL_LIMITS.maxLoverGreetingDays}, (_, i) => [i + 1, i === 0 ? '매일' : `${i + 1}일마다`]),
  ].map(([days, label]) => `<option value="${days ?? 'auto'}"${days === loverDays ? ' selected' : ''}>${label}</option>`).join('');
  const loverHelp = loverDays === 0 ? '연인이 먼저 보내는 안부만 꺼져. 답장은 계속 와.'
    : loverDays !== null ? '편지 빈도가 꺼져 있어도 게임 날짜에 맞춰 보내. 동행 중에도 받을 수 있어.'
    : settings.frequency === '많이' ? '연인은 동행 중에도 매일 안부를 보내.'
    : settings.frequency === '끔' ? '지금은 안부가 오지 않아. 주기를 고르면 연인 안부만 받을 수 있어.'
    : '동행 중에도 위의 편지 빈도에 맞춰 안부를 보내.';
  const randomFreq = settings.random || '보통';
  const randomOff = new Set(settings.randomOff || []);
  const randomButtons = Object.keys(RANDOM_MAIL_FREQUENCIES).map(key => {
    const on = randomFreq === key;
    return `<button type="button" class="ds-segmented__item" data-act="mail-setting-random" data-id="${h(key)}" aria-pressed="${on}"${disabled}>${h(key)}</button>`;
  }).join('');
  const catList = Object.values(RANDOM_MAIL_CATEGORIES);
  const enabledCount = catList.filter(cat => !randomOff.has(cat.id)).length;
  const randomCats = catList.map(cat => {
    const on = !randomOff.has(cat.id);
    return `<button type="button" class="tower-btn ${on ? '' : 'secondary'} ds-chip" data-act="mail-setting-random-cat" data-id="${h(cat.id)}" aria-pressed="${on}"${disabled}>${h(cat.label)}</button>`;
  }).join('');
  return `<section class="settings-card settings-section mail-life-settings-section"><h3>편지 · 우편함</h3>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">편지 빈도</span>
        <small class="ds-hint">안 읽은 안부가 ${MAIL_LIMITS.maxUnopenedGreetings}통이면 잠시 멈춰. 답장·계기 편지는 계속 와.</small>
      </div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="편지 빈도">${freqButtons}</div>
    </div>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">연인 안부 주기</span>
        <small class="ds-hint">${loverHelp}</small>
      </div>
      <select class="ds-select ds-select--sm settings-font-select" data-mail-setting="loverGreetingDays" aria-label="연인 안부 주기"${disabled}>${loverOptions}</select>
    </label>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy"><span class="ds-setting-row__label">기관 우편 받기</span></div>
      <div class="settings-actions ds-btn-group" data-layout="hug">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-act="mail-setting-toggle" data-id="institutions" aria-pressed="${settings.institutions}" aria-label="기관 우편 받기 · ${settings.institutions ? '켜짐' : '꺼짐'}"${disabled}>${settings.institutions ? '켜짐' : '꺼짐'}</button>
      </div>
    </div>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">잡우편 빈도</span>
        <small class="ds-hint">전단·회람·장난편지 같은 모델 없는 편지야.</small>
      </div>
      <div class="ds-segmented ds-segmented--sm settings-seg" role="group" aria-label="잡우편 빈도">${randomButtons}</div>
    </div>
    <details class="ds-disclosure settings-disclosure mail-cats-disclosure" data-settings-detail="random-mail-cats">
      <summary class="ds-disclosure__summary settings-disclosure-summary"><span>받을 잡우편 갈래</span><span class="ds-badge ds-badge--count">${enabledCount}/${catList.length} 켜짐</span></summary>
      <div class="ds-disclosure__body settings-disclosure-body">
        <div class="settings-disclosure-toolbar">
          <small>누르면 갈래별로 켜고 끌 수 있어.</small>
          <div class="settings-actions ds-btn-group" data-layout="hug">
            <button type="button" class="tower-btn secondary ds-btn ds-btn--ghost ds-btn--xs" data-act="mail-setting-random-all" data-id="on"${disabled || enabledCount === catList.length ? ' disabled' : ''}>전체 켜기</button>
            <button type="button" class="tower-btn secondary ds-btn ds-btn--ghost ds-btn--xs" data-act="mail-setting-random-all" data-id="off"${disabled || enabledCount === 0 ? ' disabled' : ''}>전체 끄기</button>
          </div>
        </div>
        <div class="settings-actions ds-chip-group" role="group" aria-label="잡우편 갈래">${randomCats}</div>
      </div>
    </details>
  </section>`;
}

function resolveTargetPair(pref, modelStatus) {
  if (!pref || pref === 'fallback') return {provider: '', model: ''};
  if (pref !== 'scene' && pref.includes(':')) {
    const idx = pref.indexOf(':');
    return {provider: pref.slice(0, idx), model: pref.slice(idx + 1)};
  }
  return {provider: modelStatus?.provider || '', model: modelStatus?.model || ''};
}

function targetPairReady(pref, modelStatus) {
  if (!pref || pref === 'fallback') return false;
  const configured = new Set(modelStatus?.configuredProviders || []);
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  if (pref !== 'scene' && pref.includes(':')) {
    const {provider, model} = resolveTargetPair(pref, modelStatus);
    const matchesCurrent = modelStatus?.phase === 'ready' && modelStatus?.provider === provider && modelStatus?.model === model;
    const isRegistered = registered.some(item => item.provider === provider && item.model === model);
    const providerReady = !configured.size || configured.has(provider);
    return Boolean(matchesCurrent || (isRegistered && providerReady && (modelStatus?.phase === 'ready' || configured.has(provider))));
  }
  return modelStatus?.phase === 'ready';
}

function renderRoleEffortControl({
  provider,
  model,
  registeredModels,
  currentValue,
  allowScene = false,
  sceneEffortLabel = '',
  attrName,
  attrValue,
  ariaLabel,
  disabled = '',
  emptyText = '모델 미선택',
}) {
  if (!provider || !model) {
    return `<span class="ds-badge ds-badge--status" data-tone="neutral">${h(emptyText)}</span>`;
  }
  const caps = modelEffortCapabilities(provider, model);
  if (!caps.supported) {
    return '<span class="ds-badge ds-badge--status" data-tone="neutral" title="선택한 모델은 단일 답변 수준으로 동작해">답변 수준 고정</span>';
  }
  const items = buildRoleEffortOptions({
    provider,
    model,
    registeredModels,
    allowScene,
    sceneEffortLabel,
  });
  const hasCurrent = items.some(item => item.value === currentValue);
  const extraOption = !hasCurrent && currentValue
    ? (() => {
        const clamped = clampEffortToModel(provider, model, currentValue);
        const mappedText = clamped ? `${EFFORT_LABELS[currentValue] || currentValue} → ${formatEffortLabel(clamped, {short: true})}` : (EFFORT_LABELS[currentValue] || currentValue);
        return `<option value="${h(currentValue)}" selected>${h(mappedText)}</option>`;
      })()
    : '';
  const optionsHtml = extraOption + items.map(item =>
    `<option value="${h(item.value)}"${hasCurrent && item.value === currentValue ? ' selected' : ''}>${h(item.label)}</option>`
  ).join('');
  return `<select class="scene-font-select ds-select ds-select--sm settings-font-select" ${attrName}="${h(attrValue)}" aria-label="${h(ariaLabel)}"${disabled}>${optionsHtml}</select>`;
}

function aiConnectionSummarySection(modelStatus) {
  const configured = Array.isArray(modelStatus?.configuredProviders) ? modelStatus.configuredProviders : [];
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const activeProvider = modelStatus?.provider || '';
  const activeModel = modelStatus?.model || '';
  const activeSavedEffort = findRegisteredModelEffort(registered, activeProvider, activeModel);
  const activeEffortSuffix = activeProvider && activeModel && modelEffortCapabilities(activeProvider, activeModel).supported
    ? ` (${formatEffortLabel(activeSavedEffort || 'default', {short: true})})`
    : '';
  const activeLabel = activeProvider && activeModel
    ? `${PROVIDER_NAMES[activeProvider] || activeProvider} · ${activeModel}${activeEffortSuffix}`
    : modelStatus?.phase === 'connecting'
      ? '연결 상태 확인 중'
      : '기본 서술 (선택된 모델 없음)';
  const providerBadges = configured.length
    ? configured.map(id => `<span class="ds-badge ds-badge--status" data-tone="success">${h(PROVIDER_NAMES[id] || id)}</span>`).join('')
    : '<span class="ds-badge ds-badge--status" data-tone="neutral">미등록</span>';
  const hasGuideProp = typeof modelStatus?.roleplayInstructions === 'string';
  const guideCount = hasGuideProp ? characterCount(modelStatus.roleplayInstructions) : 0;
  const guideRow = hasGuideProp
    ? `<div class="settings-kv-row"><dt>롤플레이 지침</dt><dd>${guideCount > 0 ? `${guideCount.toLocaleString('ko-KR')}자 설정됨` : '미설정'}</dd></div>`
    : '';

  return `<section class="settings-card settings-section"><h3>모델 연결과 롤플레이 지침</h3>
    <div class="settings-entity-card">
      <p class="settings-note">제공자 API 키와 플레이 모델별 기본 답변 수준, 모든 등반 기록에 공통 적용될 롤플레이 지침을 관리할 수 있어.</p>
      <dl class="settings-kv-list">
        <div class="settings-kv-row"><dt>현재 장면 모델</dt><dd>${h(activeLabel)}</dd></div>
        <div class="settings-kv-row"><dt>저장된 API 키</dt><dd class="settings-badge-list">${providerBadges}</dd></div>
        <div class="settings-kv-row"><dt>등록된 모델</dt><dd>${registered.length ? `${registered.length}개 등록됨` : '없음'}</dd></div>
        ${guideRow}
      </dl>
      <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:1">
        ${actionButton('모델 · API 키 · RP 지침 설정', 'model-settings', 'adjustments', 'tower-btn ds-btn ds-btn--primary ds-btn--md')}
      </div>
    </div>
  </section>`;
}

function activeSceneEffortShortLabel(state, modelStatus) {
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const provider = modelStatus?.provider || '';
  const model = modelStatus?.model || '';
  const scenePref = state?.ui?.sceneEffort || 'model';
  const resolved = resolveEffectiveEffort({provider, model, registeredModels: registered, requestedEffort: scenePref});
  return formatEffortLabel(resolved || 'default', {short: true});
}

function sceneAiSettingsSection(state, {busy, preview, modelStatus}) {
  if (!state) {
    return `<section class="settings-card settings-section scene-ai-settings-section"><h3>장면 · OOC 답변 수준</h3>
      <p class="ds-hint">진행 중인 등반 기록이 있을 때 장면 진행과 장면 밖 질문(/ooc)의 답변 수준을 각각 고를 수 있어. 등록 모델별 기본 답변 수준은 위 연결 설정에서 지정해.</p>
    </section>`;
  }
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const activeProvider = modelStatus?.provider || '';
  const activeModel = modelStatus?.model || '';
  const sceneEffort = state.ui?.sceneEffort || 'model';
  const oocEffort = state.ui?.oocEffort || 'scene';
  const sceneShort = activeSceneEffortShortLabel(state, modelStatus);
  const sceneControl = renderRoleEffortControl({
    provider: activeProvider,
    model: activeModel,
    registeredModels: registered,
    currentValue: sceneEffort,
    allowScene: false,
    attrName: 'data-ui-setting',
    attrValue: 'sceneEffort',
    ariaLabel: '장면 답변 수준',
    disabled,
  });
  const oocControl = renderRoleEffortControl({
    provider: activeProvider,
    model: activeModel,
    registeredModels: registered,
    currentValue: oocEffort,
    allowScene: true,
    sceneEffortLabel: sceneShort,
    attrName: 'data-ui-setting',
    attrValue: 'oocEffort',
    ariaLabel: 'OOC 답변 수준',
    disabled,
  });
  return `<section class="settings-card settings-section scene-ai-settings-section"><h3>장면 · OOC 답변 수준</h3>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">장면 · 롤플레이 답변 수준</span>
        <small class="ds-hint">현재 장면 모델이 추론·사고 수준 조절을 지원할 때 턴 장면 생성에 적용돼.</small>
      </div>
      ${sceneControl}
    </label>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">장면 밖 질문 (/ooc) 답변 수준</span>
        <small class="ds-hint">턴을 소모하지 않는 /ooc 대화에 적용돼. 가벼운 확인은 낮음으로 따로 둘 수 있어.</small>
      </div>
      ${oocControl}
    </label>
  </section>`;
}

function mailAiSettingsSection(state, {busy, preview, modelStatus}) {
  if (!state) {
    return `<section class="settings-card settings-section mail-settings-section"><h3>편지 · 교환일기 모델</h3>
      <p class="settings-note">진행 중인 등반 기록이 있을 때 서신 전용 모델과 답변 수준, 개인 RP 지침 적용 여부를 고를 수 있어.</p>
    </section>`;
  }
  const settings = mailState(state).settings;
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const configured = new Set(modelStatus?.configuredProviders || []);
  const selectable = registered.filter(item => !configured.size || configured.has(item.provider));
  const hasSavedCustom = settings.letterModel && settings.letterModel !== 'scene' && settings.letterModel !== 'fallback' &&
    !selectable.some(item => `${item.provider}:${item.model}` === settings.letterModel);
  const modelOptions = [
    `<option value="scene"${settings.letterModel === 'scene' ? ' selected' : ''}>장면 모델과 같게</option>`,
    ...(hasSavedCustom ? [`<option value="${h(settings.letterModel)}" selected>${h(settings.letterModel)} (미연결)</option>`] : []),
    ...selectable.map(item => {
      const val = `${item.provider}:${item.model}`;
      const label = `${PROVIDER_NAMES[item.provider] || item.provider} · ${item.model}`;
      return `<option value="${h(val)}"${settings.letterModel === val ? ' selected' : ''}>${h(label)}</option>`;
    }),
    `<option value="fallback"${settings.letterModel === 'fallback' ? ' selected' : ''}>기본 서술 (모델 사용 안 함)</option>`,
  ].join('');
  const letterPair = resolveTargetPair(settings.letterModel || 'scene', modelStatus);
  const letterEffortControl = settings.letterModel === 'fallback'
    ? '<span class="ds-badge ds-badge--status" data-tone="neutral">모델 사용 안 함</span>'
    : renderRoleEffortControl({
        provider: letterPair.provider,
        model: letterPair.model,
        registeredModels: registered,
        currentValue: settings.letterEffort || 'model',
        allowScene: (settings.letterModel || 'scene') === 'scene',
        sceneEffortLabel: activeSceneEffortShortLabel(state, modelStatus),
        attrName: 'data-mail-setting',
        attrValue: 'letterEffort',
        ariaLabel: '서신 답변 수준',
        disabled,
      });
  return `<section class="settings-card settings-section mail-settings-section"><h3>편지 · 교환일기 모델</h3>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">서신 받을 모델</span>
        <small class="ds-hint">교환일기는 게임 시간으로 매일 오전 9시에 작성돼. 답장은 다음 날 오전 9시 전까지 쓰거나 고칠 수 있어. 모델을 쓰면 일기를 열지 않아도 API 비용이 들 수 있어.</small>
      </div>
      <select class="scene-font-select ds-select ds-select--sm settings-font-select" data-mail-setting="letterModel" aria-label="서신 받을 모델"${disabled}>${modelOptions}</select>
    </label>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">서신 답변 수준</span>
        <small class="ds-hint">편지 봉투 뜯기 · 다시 쓰기, 교환일기, 별채 오늘의 대화 호출에 적용돼.</small>
      </div>
      ${letterEffortControl}
    </label>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">개인 지침(RP 지침) 적용</span>
        <small class="ds-hint">켜면 편지 모델 요청 앞에 개인 지침이 붙고, 길이만큼 요청이 커져.</small>
      </div>
      <div class="settings-actions ds-btn-group" data-layout="hug">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-act="mail-setting-toggle" data-id="useGuide" aria-pressed="${settings.useGuide}" aria-label="개인 지침(RP 지침) 적용 · ${settings.useGuide ? '켜짐' : '꺼짐'}"${disabled}>${settings.useGuide ? '켜짐' : '꺼짐'}</button>
      </div>
    </div>
  </section>`;
}

function chronicleSettingsSection(state, {busy, preview, modelStatus, summaryBusy = false}) {
  if (!state) {
    return `<section class="settings-card settings-section chronicle-settings-section"><h3>장기 기억 · 프롬프트 캐시</h3>
      <p class="settings-note">진행 중인 등반 기록이 있을 때 자동 장 요약 모델과 답변 수준, 인물 기억 쪽지를 관리할 수 있어.</p>
    </section>`;
  }
  const chronicle = chronicleState(state);
  const enabled = chronicle.settings?.enabled !== false;
  const summaryModel = chronicle.settings?.summaryModel || 'scene';
  const summaryEffort = chronicle.settings?.summaryEffort || 'model';
  const disabled = state.pendingReply || busy || preview ? ' disabled' : '';
  const registered = Array.isArray(modelStatus?.registeredModels) ? modelStatus.registeredModels : [];
  const configured = new Set(modelStatus?.configuredProviders || []);
  const selectable = registered.filter(item => !configured.size || configured.has(item.provider));
  const hasSavedCustom = summaryModel !== 'scene' &&
    !selectable.some(item => `${item.provider}:${item.model}` === summaryModel);
  const summaryModelOptions = [
    `<option value="scene"${summaryModel === 'scene' ? ' selected' : ''}>장면 모델과 같게</option>`,
    ...(hasSavedCustom ? [`<option value="${h(summaryModel)}" selected>${h(summaryModel)} (미연결)</option>`] : []),
    ...selectable.map(item => {
      const val = `${item.provider}:${item.model}`;
      const label = `${PROVIDER_NAMES[item.provider] || item.provider} · ${item.model}`;
      return `<option value="${h(val)}"${summaryModel === val ? ' selected' : ''}>${h(label)}</option>`;
    }),
  ].join('');
  const summaryPair = resolveTargetPair(summaryModel, modelStatus);
  const summaryEffortControl = renderRoleEffortControl({
    provider: summaryPair.provider,
    model: summaryPair.model,
    registeredModels: registered,
    currentValue: summaryEffort,
    allowScene: summaryModel === 'scene',
    sceneEffortLabel: activeSceneEffortShortLabel(state, modelStatus),
    attrName: 'data-chronicle-setting',
    attrValue: 'summaryEffort',
    ariaLabel: '장 요약 답변 수준',
    disabled,
  });
  const chapterCount = chronicle.chapters?.length || 0;
  const noteCount = Object.keys(chronicle.characterNotes || {}).length;
  const romanticCount = activeRomanticPartners(state).size;
  const romanticStatusText = romanticCount > 0
    ? ` · 연인 강화 기억 ${romanticCount}명 활성(최대 ${ROMANTIC_SCENE_LIMIT.toLocaleString('ko-KR')}자 · 반지·선물·여행지 영구 보존)`
    : '';
  const manualSpan = pendingChapterSpan(state, {force: true});
  const summaryReady = targetPairReady(summaryModel, modelStatus);
  const canManual = Boolean(manualSpan && summaryReady && !summaryBusy && !state.pendingReply && !busy && !preview);
  const manualLabel = summaryBusy ? '장 요약 작성 중…' : manualSpan ? `지금 요약하기 (${manualSpan.fromTurn}~${manualSpan.toTurn}턴)` : '요약할 새 구간 없음';
  return `<section class="settings-card settings-section chronicle-settings-section"><h3>장기 기억 · 프롬프트 캐시</h3>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">자동 장 요약</span>
        <small class="ds-hint">약 ${CHAPTER_TURN_INTERVAL}턴마다 또는 층 이동 시 장 요약(5~8줄)과 인물 기억 쪽지(연인·약혼자·부부는 최대 6줄)를 저장해.</small>
      </div>
      <div class="settings-actions ds-btn-group" data-layout="hug">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-act="chronicle-setting-toggle" data-id="enabled" aria-pressed="${enabled}" aria-label="자동 장 요약 · ${enabled ? '켜짐' : '꺼짐'}"${disabled}>자동 장 요약 · ${enabled ? '켜짐' : '꺼짐'}</button>
      </div>
    </div>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">장 요약 모델</span>
        <small class="ds-hint">장면 모델과 별도로 빠르고 가벼운 등록 모델을 지정할 수 있어.</small>
      </div>
      <select class="scene-font-select ds-select ds-select--sm settings-font-select" data-chronicle-setting="summaryModel" aria-label="장 요약 모델"${disabled}>${summaryModelOptions}</select>
    </label>
    <label class="ds-setting-row display-font-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">장 요약 답변 수준</span>
        <small class="ds-hint">자동·수동 장 요약과 인물 기억 쪽지 정리에 적용돼.</small>
      </div>
      ${summaryEffortControl}
    </label>
    <div class="ds-setting-row">
      <div class="ds-setting-row__copy">
        <span class="ds-setting-row__label">기억 보관 현황</span>
        <small class="ds-hint">장 요약 ${chapterCount}장 · 인물 쪽지 ${noteCount}명${romanticStatusText} · 프롬프트 캐시 자동 전송</small>
      </div>
      <div class="settings-actions ds-btn-group" data-layout="hug">
        <button type="button" class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm" data-act="summarize-chapter"${canManual ? '' : ' disabled'}>${h(manualLabel)}</button>
      </div>
    </div>
  </section>`;
}

function slotLocation(record) {
  return [placeById[record.place]?.name, record.turn + '턴'].filter(Boolean).join(' · ');
}

function slotToolsActions(record, busy) {
  const attrs = `data-id="${h(record.id)}"${busy ? ' disabled' : ''}`;
  return actionButton('JSON 백업', 'save-export', 'download', 'tower-btn secondary ds-btn ds-btn--ghost ds-btn--xs', attrs) +
    actionButton('업데이트 전 원본', 'save-original', 'download', 'tower-btn secondary ds-btn ds-btn--ghost ds-btn--xs', attrs) +
    actionButton('슬롯 삭제', 'save-delete', 'trash', 'tower-btn secondary ds-btn ds-btn--danger ds-btn--xs settings-delete-slot', attrs);
}

function currentRecordSection(state, {busy, preview}) {
  if (!state) return '';
  const editDisabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
  const saveBusy = busy || preview;
  const attrs = `data-id="${h(state.id)}"${saveBusy ? ' disabled' : ''}`;
  return `<section class="settings-card settings-section"><h3>현재 등반 기록</h3>
    <div class="settings-entity-card settings-current-card">
      <div class="settings-current">
        <strong>${h(state.player.name)}</strong>
        <span>${h(slotLocation(state))}</span>
      </div>
      <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
        ${actionButton('프로필 편집', 'edit-player', 'adjustments', 'tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm', editDisabled)}
        ${actionButton('JSON 백업', 'save-export', 'download', 'tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm', attrs)}
      </div>
      <div class="settings-subactions">
        ${actionButton('업데이트 전 원본', 'save-original', 'download', 'tower-btn secondary ds-btn ds-btn--ghost ds-btn--xs', attrs)}
        ${actionButton('슬롯 삭제', 'save-delete', 'trash', 'tower-btn secondary ds-btn ds-btn--danger ds-btn--xs settings-delete-slot', attrs)}
      </div>
    </div>
  </section>`;
}

function recordList(records, busy) {
  if (!records.length) return '<p class="vx-empty settings-note">이어 할 다른 기록이 없어.</p>';
  return '<ul class="settings-records">' + records.map(record => {
    const timestamp = Date.parse(record.updatedAt);
    const location = slotLocation(record);
    const updated = Number.isFinite(timestamp) ? ' · ' + savedAt.format(timestamp) + ' 저장' : '';
    return `<li class="settings-entity-card settings-slot-card">
      <div class="settings-slot-main">
        <div class="settings-slot-info">
          <strong class="settings-slot-name">${h(record.name)}</strong>
          <small>${h(location + updated)}</small>
        </div>
        ${actionButton('이어 하기', 'slot', 'book', 'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary settings-slot-open',
          `data-id="${h(record.id)}" aria-label="${h(record.name + ' · ' + location + updated + ' 이어 하기')}"${busy ? ' disabled' : ''}`)}
      </div>
      <div class="settings-subactions">${slotToolsActions(record, busy)}</div>
    </li>`;
  }).join('') + '</ul>';
}

function loadTimingDetails(metrics) {
  if (!metrics || !Number.isFinite(metrics.total)) return '';
  const labels = {cacheRead: '보관된 기록 읽기', preview: '최근 장면 표시', rpc: '서버 응답·다운로드·해석', read: '기기 기록 읽기', assemble: '기록 조립', restore: '기록 복원·검증', snapshot: '저장 준비', total: '전체'};
  const rows = Object.entries(labels).filter(([key]) => Number.isFinite(metrics[key]) && metrics[key] >= 0)
    .map(([key, label]) => `<div><dt>${label}</dt><dd>${Math.round(metrics[key]).toLocaleString('ko-KR')} ms</dd></div>`).join('');
  const source = {cloud: '계정에서 전체 기록을 불러왔어요.', delta: '이 기기의 기록에 계정의 새 내용을 이어 붙였어요.', cache: '이 기기의 기록이 최신인지 확인한 뒤 열었어요.', local: '이 기기에서 기록을 불러왔어요.'}[metrics.source] || '마지막으로 기록을 불러온 시간이에요.';
  const count = Number.isFinite(metrics.syncRequests) && metrics.syncRequests >= 0 ? `<div><dt>기록 연결 요청</dt><dd>${Math.round(metrics.syncRequests).toLocaleString('ko-KR')}회</dd></div>` : '';
  const bytes = Number.isFinite(metrics.downloadBytes) && metrics.downloadBytes >= 0 ? `<div><dt>받은 기록 크기 (압축 전)</dt><dd>${Math.round(metrics.downloadBytes).toLocaleString('ko-KR')} 바이트</dd></div>` : '';
  return `<details class="settings-card settings-disclosure settings-load-timing" data-settings-detail="load-timing">
    <summary class="ds-disclosure__summary settings-disclosure-summary"><span>최근 불러오기 시간</span><span class="ds-badge ds-badge--count">${Math.round(metrics.total).toLocaleString('ko-KR')} ms</span></summary>
    <div class="ds-disclosure__body settings-disclosure-body"><p>${source}</p><dl class="settings-timing-dl">${rows}${count}${bytes}</dl></div>
  </details>`;
}

export function gameSettingsView({state, loadMetrics = null, records = [], account = null, requestHistory = [], editDraft = null, preview = false, busy = false, summaryBusy = false, modelOpen = false, activeTab = 'general', sfxSettings = sfx.getSettings(), musicMode = getMusicMode(), displaySettings = displayPrefs.get(), streamSettings = streamPrefs.get(), accentTheme = accentThemePrefs.get(), modelStatus = null}) {
  if (modelOpen) return modelSettingsPanel(preview);
  const guideLink = preview ? actionLink('디자인 가이드', './design-system.html', {className: 'tower-btn secondary game-guide-link', glyph: 'arrow-up-right', newTab: true}) : '';
  if (editDraft && state) {
    return `<section class="vx-sheet vx-character">
      ${playerEditor({player: editDraft, origin: state.player, mode: 'edit', currentLevel: getJobView(state).level, state})}${guideLink}</section>`;
  }
  const normalizedTab = activeTab === 'records' ? 'saves' : activeTab;
  const selected = SETTINGS_TABS.some(([id]) => id === normalizedTab) ? normalizedTab : 'general';
  const tabsHtml = renderTabs({id: 'settings-drawer', label: '게임 설정 분류', items: SETTINGS_TABS, value: selected, action: 'settings-tab', className: 'settings-tabs', tier: 'panel', layout: 'scrollable'});
  const otherRecords = records.filter(record => record.id !== state?.id);
  const timingHtml = loadTimingDetails(loadMetrics);
  const worldPanelBody = state
    ? `<div class="settings-columns">
        <div class="settings-col">
          ${worldClockSettings(state, {busy, preview})}
          ${sharedWorldSettingsSection(state, {busy, preview})}
        </div>
        <div class="settings-col">
          ${porchSettingsSection(state, {busy, preview})}
          ${mailLifeSettingsSection(state, {busy, preview})}
        </div>
      </div>`
    : dsEmpty({icon: 'clock', title: '진행 중인 등반 기록이 없어', description: '등반 기록을 시작하거나 불러오면 세계 시간과 평상 손님·우편 빈도를 조절할 수 있어.'});

  return `<div class="vx-sheet game-settings">
    ${tabsHtml}
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-general" aria-labelledby="settings-drawer-tab-general" data-settings-panel="general"${selected === 'general' ? '' : ' hidden'}>
      <div class="settings-columns">
        <div class="settings-col">
          ${appearanceSettingsSection(displaySettings, accentTheme)}
          ${replyHandwritingSection()}
        </div>
        <div class="settings-col">
          ${readingSettingsSection(displaySettings, streamSettings)}
          ${audioSettingsSection(musicMode, sfxSettings)}
        </div>
      </div>
      ${guideLink ? `<div class="settings-band-full">${guideLink}</div>` : ''}
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-world" aria-labelledby="settings-drawer-tab-world" data-settings-panel="world"${selected === 'world' ? '' : ' hidden'}>
      ${worldPanelBody}
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-ai" aria-labelledby="settings-drawer-tab-ai" data-settings-panel="ai"${selected === 'ai' ? '' : ' hidden'}>
      <div class="settings-columns">
        <div class="settings-col">
          ${aiConnectionSummarySection(modelStatus)}
          ${sceneAiSettingsSection(state, {busy, preview, modelStatus})}
        </div>
        <div class="settings-col">
          ${mailAiSettingsSection(state, {busy, preview, modelStatus})}
          ${chronicleSettingsSection(state, {busy, preview, modelStatus, summaryBusy})}
        </div>
      </div>
      <div class="settings-band-full settings-card settings-disclosure-host">${requestHistorySection(requestHistory)}</div>
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-saves" aria-labelledby="settings-drawer-tab-saves" data-settings-panel="saves"${selected === 'saves' ? '' : ' hidden'}>
      <div class="settings-columns">
        <div class="settings-col">
          ${currentRecordSection(state, {busy, preview})}
          ${account ? accountSettingsView({...account, busy}) : ''}
          <section class="settings-card settings-section"><h3>새 등반 기록</h3>
            ${state ? '<p class="settings-note">새 기록은 별도 슬롯에 저장돼. 지금 기록은 언제든 이어 할 수 있어.</p>' : ''}
            <div class="settings-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:${state ? 2 : 1}">
              ${state ? actionButton('현재 등반자로 새로 시작', 'restart-profile', 'book', 'tower-btn secondary ds-btn ds-btn--secondary ds-btn--md', busy ? ' disabled' : '') : ''}
              ${actionButton('새 캐릭터 생성', 'new', 'plus', 'tower-btn ds-btn ds-btn--primary ds-btn--md', busy ? ' disabled' : '')}
            </div>
          </section>
        </div>
        <div class="settings-col">
          <section class="settings-card settings-section">
            <div class="settings-section-head"><h3>캐릭터 전환</h3>${otherRecords.length ? `<span class="ds-badge ds-badge--count">${otherRecords.length}</span>` : ''}</div>
            ${recordList(otherRecords, busy || preview)}
          </section>
          <section class="settings-card settings-section"><h3>백업과 기기 이전</h3>
            <p class="settings-note">JSON 백업에는 전체 모험과 기록이 담겨. API 키는 포함되지 않아. 가져온 백업은 별도 슬롯으로 복원돼.</p>
            <div class="settings-actions ds-btn-group" data-layout="hug">${actionButton('JSON 백업 가져오기', 'save-import', 'upload', 'tower-btn secondary ds-btn ds-btn--secondary ds-btn--md', busy || preview ? ' disabled' : '')}</div>
            <input type="file" accept=".json,application/json" data-save-import hidden aria-label="모험 JSON 백업 선택">
            <output data-save-feedback aria-live="polite"></output>
          </section>
        </div>
      </div>
      ${timingHtml ? `<div class="settings-band-full">${timingHtml}</div>` : ''}
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-keys" aria-labelledby="settings-drawer-tab-keys" data-settings-panel="keys"${selected === 'keys' ? '' : ' hidden'}>
      <div class="settings-columns settings-shortcuts-columns">${shortcutSettingsCards()}</div>
    </div>
  </div>`;
}
