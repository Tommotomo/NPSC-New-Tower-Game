import {bondDraft,bondFields,changeBondRows,refreshBonds} from './prior-bonds.js';
import {readPriorBonds} from '../game/prior-bonds.js';
import {selectField, selectValue, setSelectOptions} from './select-field.js';
import {HOME_DWELLING_MAX, PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS, readAvatar} from '../game/player-profile.js';
import {CLIMBER_IMPORT_MAX_BYTES, climberMediaSummary, parseClimberMedia, parseClimberRegistration, serializeClimberMedia} from '../game/climber-import.js';
import {AFFILIATION_GROUPS, AFFILIATION_GROUP_ORDER, affiliationMeta, startPlaceOptionsFor} from '../game/affiliation-data.js';
import {PERSONAL_ARCS, PERSONAL_ARC_ORDER, detectPersonalArcId} from '../game/personal-arc-data.js';
import {placeById} from '../game/data.js';
import {HOME_CITIES, HOME_CITY_LIST} from '../game/home-city-data.js';
import {homeDwellingDetail, homeDwellingName} from '../game/home-city.js';
import {accountWorldTimelinePreview} from '../game/account-world.js';
import {openingHook} from '../game/opening-hooks.js';
import {CAMPAIGN_OPENING} from '../game/campaign-opening.js';
import {startPartyControls, readPartyStart} from './party-controls.js';
import {THRESHOLD_WISDOM_HELP} from '../game/threshold.js';
import {npcPortrait, operatorPortrait} from './tactical-intel.js';
import {diaryOrnamentUrl, diaryStampUrl} from './residence-art.js';
import {actionButton, escapeHTML as h, icon, renderButton, renderDisclosure, renderTabs, setActiveTab, sigil} from './shared.js';

const groups = [
  {key:'basic', label:'기본 정보', fields:['name','gender','ability','bio','description','origin']},
  {key:'person', label:'인물상', fields:['appearance','personality','speech']},
  {key:'story', label:'배경·관계', fields:['background','relationships','notes']},
  {key:'aptitude', label:'이능·기술', fields:['job','level','rank','title','abilityDetail','limits','skills']},
  {key:'stats', label:'능력치', fields:[]},
];
const basicFields = new Map(PROFILE_FIELDS.map(field => [field.key,field]));
const sheetFields = new Map(SHEET_FIELDS.map(field => [field.key,field]));
const statKeys = new Set(STAT_FIELDS.map(field => field.key));
const resourceKeys = new Set(RESOURCE_FIELDS.map(field => field.key));
const diffGroups = [
  ['basic', ['avatar','bodyAvatar','name','gender','ability','bio','description','origin','homeDwelling','homeDetail','affiliation','arcId']],
  ['person', ['appearance','personality','speech']],
  ['story', ['background','relationships','notes','priorBonds']],
  ['aptitude', ['job','level','rank','title','abilityDetail','limits','skills']],
  ['stats', [...STAT_FIELDS.map(field => field.key), ...RESOURCE_FIELDS.map(field => field.key)]],
];
const judgmentLabels = {ability:'이능 판정',bio:'생체 형질 판정'};
const labelFor = field => judgmentLabels[field.key] || field.label;

function fieldValue(player,key) {
  return basicFields.has(key) ? player[key] : player.sheet?.[key];
}

function affiliationString(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'object' && value.group && value.post) return `${value.group}:${value.post}`;
  return '';
}

function diffValue(player,key) {
  if (key==='priorBonds') return JSON.stringify(player?.priorBonds || []);
  if (key === 'affiliation') return affiliationString(player?.affiliation);
  if (key === 'arcId') return typeof player?.arcId === 'string' ? player.arcId.trim() : '';
  if (key === 'avatar' || key === 'bodyAvatar' || key === 'homeDwelling' || key === 'homeDetail') {
    return typeof player?.[key] === 'string' ? player[key].trim() : '';
  }
  if (basicFields.has(key)) return String(player?.[key] ?? '').trim();
  if (sheetFields.has(key)) return String(player?.sheet?.[key] ?? '').trim();
  if (statKeys.has(key)) return player?.sheet?.stats?.[key] == null ? '' : String(player.sheet.stats[key]).trim();
  if (resourceKeys.has(key)) return player?.sheet?.resources?.[key] == null ? '' : String(player.sheet.resources[key]).trim();
  return '';
}

function diffSnapshot(player) {
  const out = {};
  for (const [, keys] of diffGroups) {
    for (const key of keys) out[key] = diffValue(player, key);
  }
  return out;
}

function computeEditDiff(originSnap, draft) {
  const dirtyTabs = new Set();
  let count = 0;
  for (const [tabKey, keys] of diffGroups) {
    for (const key of keys) {
      if ((originSnap?.[key] ?? '') !== diffValue(draft, key)) {
        dirtyTabs.add(tabKey);
        count++;
      }
    }
  }
  return {dirtyTabs, count};
}

const resourcePairs = {hp:'maxHp',mp:'maxMp'};
function currentLimit(currentKey,maxValue) {
  const limit = RESOURCE_FIELDS.find(field => field.key === currentKey).max;
  return Number.isInteger(maxValue) && maxValue >= 0 && maxValue <= limit ? maxValue : limit;
}

function numberField(field, values) {
  const label = STAT_FIELDS.includes(field) ? field.key+' · '+field.label : field.label;
  const max = Object.hasOwn(resourcePairs,field.key) ? currentLimit(field.key,values?.[resourcePairs[field.key]]) : field.max;
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">'+h(label)+'</span>'+
    '<input type="number" inputmode="numeric" step="1" min="'+field.min+'" max="'+max+'" name="'+h(field.key)+
    '" value="'+h(values?.[field.key] ?? '')+'" placeholder="미정"></label>';
}

function numbers(sheet) {
  return '<fieldset class="player-number-set"><legend data-side-type="emphasis">기본 능력치</legend><p data-side-type="helper">기본값은 0~20이야. 비워 두면 미정이야. 레벨업 포인트는 상태창에서 투자하고, 판정과 피해에는 합산한 값이 쓰여.</p>'+
    '<div class="player-numbers">'+STAT_FIELDS.map(field => numberField(field,sheet?.stats)).join('')+'</div>'+
    '<p data-side-type="helper">'+h(THRESHOLD_WISDOM_HELP)+'</p></fieldset>'+
    '<fieldset class="player-number-set"><legend data-side-type="emphasis">체력과 마나</legend><p data-side-type="helper">0~9999 사이의 정수를 쓸 수 있어.</p>'+
    '<div class="player-resources">'+RESOURCE_FIELDS.map(field => numberField(field,sheet?.resources)).join('')+'</div></fieldset>';
}

const ideas = {
  job: [
    ['수레 정비공', '수레 정비공'], ['수문 측량사', '수문 측량사'], ['야간 약사', '야간 약사'],
  ],
  origin: [
    ['끊긴 편지', '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.'],
    ['고향의 빚', '겨울밀을 외상으로 들인 고향의 빚을 첫 운송 대금으로 갚으려 한다.'],
    ['잠겨 가는 길', '수문이 열리기 전에 물에 잠길 길을 지도에 옮기려 한다.'],
    ['쉰 층의 의문', '쉰 층마다 탑이 소원을 들어준다는 소문이 거짓이라는 말을 들었다. 진실을 직접 확인하려 한다.'],
    ['지켜야 할 약속', '돌아오지 못한 사람과 나눈 마지막 약속을 지키기 위해 탑과 도시를 걷는다.'],
  ],
  skills: [
    ['소리 감별', '바퀴살을 하나씩 두드려 소리만으로 축이 휜 쪽을 골라낸다.'],
    ['필적 복원', '젖은 기록지를 옆빛에 비춰 펜촉이 눌린 자국을 읽는다.'],
    ['분쟁 중재', '분쟁을 중재할 때는 각자의 말을 따로 듣고 둘 다 보았다는 장면부터 다시 짚는다.'],
  ],
  limits: [
    ['소음에 약함', '종이 울린 뒤에는 작은 소리를 놓쳐 곁에서 신호를 보낼 사람이 필요하다.'],
    ['물에 번지는 감각', '손이 젖으면 손끝으로 읽던 흔적이 한꺼번에 겹쳐 느껴진다.'],
    ['혼자 갈 수 없는 길', '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.'],
    ['과로와 불면', '오래 깨어 있으면 밤에 잠들지 못하고 손끝이 떨린다.'],
    ['한기·열기 취약', '매서운 추위나 열기가 오래 닿으면 금세 기력이 빠진다.'],
  ],
};

export const CREATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'vanguard',
    label: '선봉 검사',
    caption: '앞열 돌파 · 높은 체력',
    summary: 'STR 14 · VIT 13 · HP 45',
    job: '수레 정비공',
    origin: '겨울밀을 외상으로 들인 고향의 빚을 첫 운송 대금으로 갚으려 한다.',
    skills: '바퀴살을 하나씩 두드려 소리만으로 축이 휜 쪽을 골라낸다. 무거운 공구와 검을 다루는 데 익숙하다.',
    limits: '종이 울린 뒤에는 작은 소리를 놓쳐 곁에서 신호를 보낼 사람이 필요하다.',
    stats: Object.freeze({STR: 14, DEX: 10, VIT: 13, INT: 8, WIS: 9, LUK: 10}),
    resources: Object.freeze({hp: 45, maxHp: 45, mp: 15, maxMp: 15}),
  }),
  Object.freeze({
    id: 'scout',
    label: '탐사 정찰가',
    caption: '길찾기 · 회피와 행운',
    summary: 'DEX 14 · LUK 13 · WIS 12',
    job: '수문 측량사',
    origin: '수문이 열리기 전에 물에 잠길 길을 지도에 옮기려 한다.',
    skills: '발자국과 수문 흔적을 빠르게 판독해 지름길과 함정을 먼저 짚어 낸다.',
    limits: '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.',
    stats: Object.freeze({STR: 9, DEX: 14, VIT: 10, INT: 10, WIS: 12, LUK: 13}),
    resources: Object.freeze({hp: 36, maxHp: 36, mp: 20, maxMp: 20}),
  }),
  Object.freeze({
    id: 'scholar',
    label: '탑문 학자',
    caption: '조사·해독 · 높은 마나',
    summary: 'INT 15 · WIS 14 · MP 30',
    job: '기록 복원사',
    origin: '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.',
    skills: '젖은 기록지를 옆빛에 비춰 펜촉이 눌린 자국과 옛 문양의 뜻을 읽어 낸다.',
    limits: '손이 젖으면 손끝으로 읽던 흔적이 한꺼번에 겹쳐 느껴진다.',
    stats: Object.freeze({STR: 7, DEX: 9, VIT: 9, INT: 15, WIS: 14, LUK: 10}),
    resources: Object.freeze({hp: 32, maxHp: 32, mp: 30, maxMp: 30}),
  }),
  Object.freeze({
    id: 'healer',
    label: '야전 치유사',
    caption: '회복·중재 · 파티 지원',
    summary: 'WIS 15 · INT 12 · VIT 12',
    job: '야간 약사',
    origin: '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.',
    skills: '응급 처치와 약초 배합에 능하며, 분쟁을 중재할 때는 각자의 말을 따로 듣고 정리한다.',
    limits: '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.',
    stats: Object.freeze({STR: 8, DEX: 10, VIT: 12, INT: 12, WIS: 15, LUK: 10}),
    resources: Object.freeze({hp: 38, maxHp: 38, mp: 28, maxMp: 28}),
  }),
]);

const STAT_WORDS = {STR:'근력', DEX:'민첩', INT:'지능', VIT:'체력', WIS:'지혜', LUK:'행운', HP:'체력', MP:'마나'};
const koreanStats = text => String(text).replace(/\b(STR|DEX|INT|VIT|WIS|LUK|HP|MP)\b/g, code => STAT_WORDS[code]);
const PRESET_SIGILS = {vanguard:'attack', scout:'move', scholar:'search', healer:'rest'};
function creationPresetStrip(player) {
  const buttons = CREATION_PRESETS.map(preset => {
    const active = player?.presetId === preset.id;
    return `<button type="button" class="tower-btn secondary creation-preset-btn" data-act="apply-creation-preset" data-preset="${h(preset.id)}" aria-pressed="${active}">` +
      `<span class="creation-preset-sigil d3-only" aria-hidden="true">${sigil(PRESET_SIGILS[preset.id] || 'role')}</span>` +
      `<strong>${h(preset.label)}</strong>` +
      `<span>${h(preset.caption)}</span>` +
      `<small class="dossier-mono"><span class="d3-hide">${h(preset.summary)}</span><span class="d3-only">${h(koreanStats(preset.summary))}</span></small>` +
    '</button>';
  }).join('');
  return '<section class="creation-presets" aria-label="빠른 시작 프리셋">' +
    '<div class="creation-presets-head"><strong data-side-type="emphasis">빠른 시작 프리셋</strong>' +
    '<span data-side-type="helper">한 번 눌러 생업·동기·능력치를 채우고, 필요한 부분만 고쳐 쓸 수 있어.</span></div>' +
    '<div class="creation-presets-grid" role="group" aria-label="등반자 프리셋 선택">' + buttons + '</div>' +
  '</section>';
}

export function applyCreationPreset(form, presetId) {
  const preset = CREATION_PRESETS.find(item => item.id === presetId);
  if (!form || !preset) return null;
  form.dataset.presetId = preset.id;
  const setVal = (key, value) => {
    const control = form.elements?.namedItem?.(key);
    if (!control) return;
    control.value = value == null ? '' : String(value);
    if (typeof control.setCustomValidity === 'function') control.setCustomValidity('');
  };
  setVal('job', preset.job);
  setVal('origin', preset.origin);
  setVal('skills', preset.skills);
  setVal('limits', preset.limits);
  for (const [key, value] of Object.entries(preset.stats)) setVal(key, value);
  setVal('maxHp', preset.resources.maxHp);
  setVal('hp', preset.resources.hp);
  setVal('maxMp', preset.resources.maxMp);
  setVal('mp', preset.resources.mp);
  for (const btn of form.querySelectorAll?.('[data-act="apply-creation-preset"]') || []) {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === preset.id));
  }
  return preset;
}

function directField(player, key, currentLevel) {
  const field = basicFields.get(key) || sheetFields.get(key);
  if (!field) return '';
  const value = fieldValue(player, key) ?? '';
  if (field.options) {
    const choices = field.options.map(option => '<label><input type="radio" name="'+h(key)+'" value="'+h(option)+'"'+
      (value === option ? ' checked' : '')+'>'+h(option)+'</label>').join('');
    return '<fieldset class="player-choice-set"><legend data-side-type="emphasis">'+h(field.label)+'</legend>'+choices+'</fieldset>';
  }
  const required = key === 'name' ? ' required' : '';
  const badge = key === 'name' ? '<small>필수</small>' : '';
  const placeholder = key === 'level' && currentLevel ? '현재 레벨 '+currentLevel : key === 'bio' || key === 'ability' ? '미정' : '';
  const control = field.multiline
    ? '<textarea class="ds-textarea" name="'+h(key)+'" rows="2" placeholder="'+h(placeholder)+'">'+h(value)+'</textarea>'
    : '<input type="text" class="ds-input" name="'+h(key)+'" maxlength="'+field.maxLength+'" value="'+h(value)+'" placeholder="'+h(placeholder)+'"'+required+'>';
  const hint=key==='level' ? '<small>레벨은 1~200입니다. '+(currentLevel ? '숫자로 바꾸면 해당 레벨의 0 XP부터 다시 쌓으며 습득한 직업 기술은 보존됩니다.' : '비우면 레벨 1에서 시작합니다.')+'</small>' : '';
  const label = key === 'job' ? '탑에 오르기 전 생업' : labelFor(field);
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">'+h(label)+badge+'</span>'+control+hint+'</label>';
}

const AVATAR_KINDS = {
  bodyAvatar: {title:'반신 이미지', sub:'수첩 · 능력 화면에 크게 나온다 · 세로 3:4 권장 · 배경 없는 PNG 좋음', empty:'반신 이미지를 올리면 수첩 능력 화면에 크게 나와. 없으면 두상 이미지를 쓴다.'},
  avatar: {title:'두상 이미지', sub:'메인 일행 칸 · 대화 · 저장 목록 썸네일 · 4:5 권장', empty:'두상 이미지를 올리면 일행 칸과 대화에 나와. 없으면 반신 이미지 윗부분을 잘라 쓴다.'},
};
function avatarField(player, kind = 'avatar') {
  const info = AVATAR_KINDS[kind];
  const current = typeof player[kind] === 'string' ? player[kind].trim() : '';
  const isData = current.startsWith('data:');
  const urlValue = isData ? '' : current;
  const note = isData ? '업로드한 이미지가 설정되어 있어. 새 파일을 올리거나 주소(URL)를 입력해 바꿀 수 있어.'
    : current ? '이미지 주소(URL)가 연결되어 있어.'
    : info.empty;
  const preview = {...player, avatar: kind === 'avatar' ? current : '', bodyAvatar: kind === 'bodyAvatar' ? current : ''};
  return '<section class="player-avatar-editor" data-avatar-kind="'+kind+'" aria-label="'+h(info.title)+'">'+
    '<div class="player-avatar-title"><strong>'+h(info.title)+'</strong><small>'+h(info.sub)+'</small></div>'+
    '<div class="player-avatar-row">'+
      '<div class="player-avatar-preview" data-avatar-preview="'+kind+'" data-preset-id="'+h(player.presetId || '')+'">'+operatorPortrait(preview,{body:kind === 'bodyAvatar'})+'</div>'+
      '<div class="player-avatar-controls">'+
        '<div class="player-avatar-buttons">'+
          '<label class="tower-btn secondary player-avatar-upload"><span>이미지 파일 선택</span>'+
            '<input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp,image/gif" data-avatar-file data-avatar-kind="'+kind+'"></label>'+
          actionButton('이미지 제거','clear-avatar','','tower-btn secondary','data-avatar-kind="'+kind+'"'+(current ? '' : ' hidden'))+
        '</div>'+
        '<label class="vx-entry-field player-question"><span data-side-type="emphasis">이미지 주소 (URL)</span>'+
          '<input type="url" name="'+kind+'Url" maxlength="2048" value="'+h(urlValue)+'" placeholder="https://... 이미지 주소 입력"></label>'+
        '<input type="hidden" name="'+kind+'" value="'+h(current)+'">'+
        '<p class="player-avatar-note" data-avatar-note="'+kind+'" data-side-type="helper">'+h(note)+'</p>'+
      '</div>'+
    '</div>'+
  '</section>';
}
// 뒤뜰 캐릭터 그림(통짜 그림)은 안채 의상실의 「내 그림」에서 올린다. 여기서는 받지 않는다(저장 값 player.yardSprite는 그대로 쓴다).
const YARD_SPRITE_MOVED = '뒤뜰을 돌아다니는 캐릭터 그림은 뒤뜰이 열린 뒤 안채 → 의상실 → 「내 그림」에서 올려.';
function avatarFields(player) {
  return '<div class="player-avatar-pair">'+avatarField(player,'bodyAvatar')+avatarField(player,'avatar')+'</div>'+'<p class="player-avatar-note player-sprite-moved" data-side-type="helper">'+h(YARD_SPRITE_MOVED)+'</p>';
}

function directGroupBody(player, key, currentLevel, {origin = player, state = null} = {}) {
  const f = fieldKey => directField(player, fieldKey, currentLevel);
  if (key === 'basic') {
    return '<div class="player-direct-fields">' +
      avatarFields(player) +
      '<div class="player-fields-row">' + f('name') + f('gender') + '</div>' +
      '<div class="player-fields-row">' + f('ability') + f('bio') + '</div>' +
      f('description') + f('origin') +
      homeEditField(player) +
      affiliationEditField(player, origin, state) +
      personalArcEditField(player, state) +
    '</div>';
  }
  if (key === 'aptitude') {
    return '<div class="player-direct-fields">' +
      '<div class="player-fields-row">' + f('job') + f('title') + '</div>' +
      '<div class="player-fields-row">' + f('level') + f('rank') + '</div>' +
      f('abilityDetail') + f('limits') + f('skills') +
    '</div>';
  }
  if (key === 'stats') return numbers(player.sheet);
  const group = groups.find(item => item.key === key);
  return '<div class="player-direct-fields">' + (key==='story' ? bondFields(player,true) : '') + group.fields.map(f).join('') + '</div>';
}

function directEditForm(player, currentLevel, {origin = player, activeTab = 'basic', state = null} = {}) {
  const current = groups.some(g => g.key === activeTab) ? activeTab : 'basic';
  const isLeft = Boolean(state?.field?.affiliation?.left);
  const effectiveOrigin = isLeft ? {...origin, affiliation: ''} : origin;
  const effectiveDraft = isLeft && player === origin ? {...player, affiliation: ''} : player;
  const originSnap = diffSnapshot(effectiveOrigin);
  const {dirtyTabs, count} = computeEditDiff(originSnap, effectiveDraft);
  const tabsBar = '<div class="player-edit-tabs" data-ds-tabs="panel" data-layout="scrollable" role="tablist" aria-label="등반자 편집 항목">' +
    groups.map(group => {
      const active = group.key === current;
      return `<button type="button" class="player-edit-tab" role="tab" id="player-edit-tab-${group.key}" aria-controls="player-edit-panel-${group.key}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-act="player-edit-tab" data-id="${group.key}" data-dirty="${dirtyTabs.has(group.key)}">${h(group.label)}</button>`;
    }).join('') + '</div>';
  const panels = groups.map(group =>
    '<div id="player-edit-panel-' + group.key + '" class="player-edit-panel" role="tabpanel" aria-labelledby="player-edit-tab-' +
    group.key + '" data-edit-panel="' + group.key + '"' + (group.key === current ? '' : ' hidden') + '>' +
    directGroupBody(effectiveDraft, group.key, currentLevel, {origin, state}) + '</div>'
  ).join('');
  return '<form id="edit-player-form" class="player-editor player-direct-editor" data-player-editor data-edit-mode="direct"' +
    (isLeft ? ' data-affiliation-left="1"' : '') +
    ' data-preset-id="' + h(player.presetId || '') + '" data-origin="' + h(JSON.stringify(originSnap)) + '" autocomplete="off">' +
    '<header class="player-edit-bar">' +
      '<div class="player-edit-bar-copy">' +
        '<strong class="player-edit-title">등반자 정보 편집</strong>' +
        '<span class="player-edit-status ds-badge ds-badge--status dossier-mono' + (count ? ' is-dirty' : '') + '" data-tone="' + (count ? 'accent' : 'neutral') + '" data-edit-status>' +
          (count ? count + '건 수정됨' : '턴 미소모') + '</span>' +
      '</div>' +
      '<div class="player-edit-bar-actions ds-btn-group" data-layout="hug">' +
        actionButton('취소', 'cancel-player-edit', '', 'tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm player-edit-cancel', 'aria-label="편집 취소"') +
        renderButton({type:'submit', className:'tower-btn ds-btn ds-btn--primary ds-btn--sm player-edit-submit', label:'변경 사항 저장'}) +
      '</div>' +
    '</header>' +
    tabsBar +
    '<div class="player-edit-panels">' + panels + '</div>' +
    '<p class="builder-feedback" role="status" aria-live="polite" hidden></p>' +
  '</form>';
}

function ideaField(player, key) {
  const label = key === 'job' ? '탑에 오르기 전 생업' : sheetFields.get(key)?.label || basicFields.get(key).label;
  const value = fieldValue(player,key) || '';
  const choices = ideas[key].map(([caption,text]) => actionButton(caption,'use-idea','','tower-btn secondary ds-chip ds-chip--sm',
    'data-field="'+key+'" data-value="'+h(text)+'" aria-pressed="'+(value === text)+'"')).join('');
  return '<div class="creation-idea">'+directField(player,key)+
    '<div class="creation-options ds-chip-group" role="group" aria-label="'+h(label)+' 소재">'+choices+'</div></div>';
}

function openingPreview(player) {
  const hook = openingHook(player);
  return '<aside class="creation-opening" aria-live="polite" aria-atomic="true"><span>첫 장면 미리보기 · 기본 서술</span>'+
    '<strong data-opening-preview>'+h(hook?.title || CAMPAIGN_OPENING.title)+'</strong>'+
    '<p data-opening-choice'+(hook ? '' : ' hidden')+'>'+h(hook?.choices[0])+'</p></aside>';
}

function affiliationHintHTML(value) {
  const meta = affiliationMeta(value);
  if (!meta) {
    return '소속 없이 종문성에서 자유 등반자로 시작할 수 있어. 5대 소속 가운데 하나를 고르면 시작 거점·초기 인연·고유 혜택과 함께 그 소속만의 제약이 생겨.';
  }
  const {group, post} = meta;
  return `<strong>${h(group.name)} · ${h(post.name)}</strong> (${h(post.superior)}) — ${h(post.hint)}<br>`
    + `<span>혜택: ${h(group.perkSummary)}</span><br>`
    + `<span>제약: ${h(group.tradeoffSummary)}</span>`;
}

function personalArcHintHTML(arcId) {
  const arc = arcId && PERSONAL_ARCS[arcId];
  if (!arc) {
    return '자동 감지(기본): 등반 동기에 적은 문장에서 알맞은 5단계 개인 아크가 자동으로 연결돼. 원하면 아래에서 직접 고를 수도 있어.';
  }
  return `<strong>${h(arc.name)} (5단계 개인 아크)</strong> — ${h(arc.summary)}<br>`
    + `<span>완결 보상: 기념품 「${h(arc.keepsakeName)}」 · 영구 효과 「${h(arc.passiveTitle)}」 (${h(arc.passiveSummary)})</span>`;
}

function personalArcField(player) {
  const value = typeof player.arcId === 'string' && Object.hasOwn(PERSONAL_ARCS, player.arcId) ? player.arcId : '';
  const options = [
    {value: '', label: '자동 감지 (등반 동기 문장 기준)'},
    ...PERSONAL_ARC_ORDER.map(id => {
      const arc = PERSONAL_ARCS[id];
      return {value: arc.id, label: `${arc.name} · ${arc.passiveTitle}`, short: arc.name};
    }),
  ];
  return '<fieldset class="party-picker affiliation-picker"><legend>개인 서사 아크 (5단계)</legend>'+
    '<div class="vx-entry-field player-question"><span>등반 동기 아크</span>'+selectField({name:'arcId',label:'개인 서사 아크',options,value})+'</div>'+
    '<p class="affiliation-hint" data-arc-hint>'+personalArcHintHTML(value)+'</p></fieldset>';
}

function startPlaceLabel(placeId) {
  return placeById[placeId]?.name || '종문성';
}

function affiliationOptionsList(emptyLabel = '소속 없음 (자유 등반자)') {
  return [
    {value:'', label: emptyLabel},
    ...AFFILIATION_GROUP_ORDER.map(groupId => {
      const group = AFFILIATION_GROUPS[groupId];
      return {
        label: group.name,
        options: Object.values(group.posts).map(post => ({
          value: `${group.id}:${post.id}`,
          label: `${post.name} · ${post.superior} (${post.defaultStartLabel})`,
          short: `${group.shortName} · ${post.name}`,
        })),
      };
    }),
  ];
}

// 기존 무소속(또는 소속 이탈 후 자유 신분) 캐릭터가 편집 창에서 5대 소속에 중도 합류한다.
function affiliationEditField(player, origin, state) {
  const isLeft = Boolean(state?.field?.affiliation?.left);
  const activeOrigin = !isLeft ? affiliationMeta(origin?.affiliation) : null;
  if (activeOrigin) {
    const {group, post} = activeOrigin;
    return '<fieldset class="party-picker affiliation-picker"><legend>현재 소속</legend>'+
      `<p class="affiliation-hint"><strong>${h(group.name)} · ${h(post.name)}</strong> (${h(post.superior)}) 소속으로 활동 중이야.<br>`+
      `<span>혜택: ${h(group.perkSummary)}</span><br>`+
      `<span>제약: ${h(group.tradeoffSummary)}</span><br>`+
      '<span>다른 소속으로 옮기려면 현재 소속 거점에서 소속 이탈 사건을 먼저 마쳐 줘.</span></p></fieldset>';
  }
  const value = affiliationString(player?.affiliation);
  const options = affiliationOptionsList(isLeft ? '자유 신분 유지 (재합류 안 함)' : '무소속 유지 (자유 등반자)');
  const hint = value
    ? affiliationHintHTML(value) + '<br><span>기존 보유 동화와 진행 기록은 유지되며, 전용 신표·거점 지도·혜택과 제약이 즉시 반영돼.</span>'
    : '무소속으로 플레이 중인 기존 캐릭터도 5대 소속·15개 직책 중 하나에 중도 합류할 수 있어. 보유 동화와 기존 인연은 그대로 유지돼.';
  return '<fieldset class="party-picker affiliation-picker"><legend>소속 합류 (중도 가입)</legend>'+
    '<div class="vx-entry-field player-question"><span>소속</span>'+selectField({name:'affiliation',label:'소속 합류',options,value})+'</div>'+
    '<p class="affiliation-hint" data-affiliation-hint>'+hint+'</p></fieldset>';
}

function personalArcEditField(player, state) {
  const saved = state?.field?.personalArc;
  const stage = saved?.stage || 0;
  if (stage > 0 && saved?.arcId && PERSONAL_ARCS[saved.arcId]) {
    const arc = PERSONAL_ARCS[saved.arcId];
    return '<fieldset class="party-picker affiliation-picker"><legend>개인 서사 아크 (5단계)</legend>'+
      `<p class="affiliation-hint"><strong>${h(arc.name)}</strong> (${h(stage)}/5단계 진행 중) — 이미 진행을 시작한 개인 아크는 기록 보호를 위해 유지돼.</p></fieldset>`;
  }
  const value = typeof player.arcId === 'string' && Object.hasOwn(PERSONAL_ARCS, player.arcId) ? player.arcId : '';
  const options = [
    {value: '', label: '자동 감지 (등반 동기 문장 기준)'},
    ...PERSONAL_ARC_ORDER.map(id => {
      const arc = PERSONAL_ARCS[id];
      return {value: arc.id, label: `${arc.name} · ${arc.passiveTitle}`, short: arc.name};
    }),
  ];
  return '<fieldset class="party-picker affiliation-picker"><legend>개인 서사 아크 (5단계)</legend>'+
    '<div class="vx-entry-field player-question"><span>등반 동기 아크</span>'+selectField({name:'arcId',label:'개인 서사 아크',options,value})+'</div>'+
    '<p class="affiliation-hint" data-arc-hint>'+personalArcHintHTML(value)+'</p></fieldset>';
}

// 시작 소속. 5대 소속과 직책을 고르고, 소속 거점 또는 자율형 '종문성' 출발을 선택한다.
function affiliationField(player) {
  const value = affiliationString(player.affiliation);
  const options = affiliationOptionsList('소속 없음 (자유 등반자)');
  const placeOptions = startPlaceOptionsFor(value);
  const currentPlace = placeOptions.some(o => o.value === player.startPlace) ? player.startPlace : placeOptions[0].value;
  return '<fieldset class="party-picker affiliation-picker"><legend>시작 소속</legend>'+
    '<div class="vx-entry-field player-question"><span>소속</span>'+selectField({name:'affiliation',label:'시작 소속',options,value})+'</div>'+
    '<div class="vx-entry-field player-question" data-start-place-wrap'+(placeOptions.length > 1 ? '' : ' hidden')+'><span>시작 위치</span>'+
      selectField({name:'startPlace',label:'시작 위치',options:placeOptions,value:currentPlace})+'</div>'+
    '<p class="affiliation-hint" data-affiliation-hint>'+affiliationHintHTML(value)+'</p></fieldset>';
}

function homeCityHintText(cityId) {
  const spec = cityId && HOME_CITIES[cityId];
  if (!spec) return '거처를 정하지 않고 떠돌아도 불이익은 없어. 플레이 중 원하는 도시에서 무료로 첫 거처를 정할 수도 있고, 아래에 롤플레이 거처 이름과 설정만 미리 적어 둘 수도 있어.';
  const note = spec.requiresCanaan ? ' (시작 시 가나안 간부 소속 필요)' : '';
  return `${spec.cityName} · 기본 거처 「${spec.dwelling}」${note} — 무료 휴식·집밥의 여운·단골 우대 + 고유 혜택(${spec.perkTitle}): ${spec.perkSummary} (거처 이름·설정을 직접 적으면 기본 거처 대신 롤플레이·휴식·우편에 반영돼.)`;
}

function homeDwellingPlaceholder(cityId) {
  const spec = cityId && HOME_CITIES[cityId];
  return spec
    ? `예: 2층짜리 연립주택 (비우면 ‘${spec.dwelling}’ 사용)`
    : '예: 2층짜리 연립주택, 강변 작은 벽돌집';
}

function homeDetailFields(player, cityId) {
  const dwelling = typeof player.homeDwelling === 'string' ? player.homeDwelling : '';
  const detail = typeof player.homeDetail === 'string' ? player.homeDetail : '';
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">거처 이름 · 형태</span>'+
    '<input type="text" class="ds-input" name="homeDwelling" maxlength="'+HOME_DWELLING_MAX+'" value="'+h(dwelling)+
    '" placeholder="'+h(homeDwellingPlaceholder(cityId))+'" data-home-dwelling-input></label>'+
    '<label class="vx-entry-field player-question"><span data-side-type="emphasis">거처 설정</span>'+
    '<textarea class="ds-textarea" name="homeDetail" rows="3" placeholder="구조·층수·분위기·주변 풍경·동거인 등 롤플레이에 반영할 거처 설정을 적어 줘.">'+h(detail)+'</textarea></label>';
}

function homeEditField(player) {
  const cityId = typeof player.homeCity === 'string' && HOME_CITIES[player.homeCity] ? player.homeCity : '';
  const spec = cityId ? HOME_CITIES[cityId] : null;
  const cityNote = spec
    ? `주거 도시: ${spec.cityName} (도시 기본 거처: ${spec.dwelling}) · 도시 변경은 해당 도시에서 ‘거처 정하기·이사’로 할 수 있어. 아래에 거처 이름이나 설정을 적으면 도시 기본 거처 대신 롤플레이·휴식·우편에 반영돼.`
    : '주거 도시: 정해 둔 도시 없음 · 플레이 중 원하는 도시에서 정착할 수 있어. 거처 이름과 설정만 적어 두어도 롤플레이에 그대로 반영돼.';
  return '<fieldset class="party-picker affiliation-picker player-home-editor"><legend>거처 설정</legend>'+
    '<p class="affiliation-hint">'+h(cityNote)+'</p>'+
    homeDetailFields(player, cityId)+'</fieldset>';
}

function homeCityField(player) {
  const value = typeof player.homeCity === 'string' && HOME_CITIES[player.homeCity] ? player.homeCity : '';
  const byGroup = group => HOME_CITY_LIST.filter(c => c.group === group).map(c => ({
    value: c.id,
    label: `${c.cityName} · ${c.dwelling}${c.requiresCanaan ? ' (가나안 전용)' : ''}`,
  }));
  const options = [
    {value:'', label:'정해 둔 거처 없음 (떠돌이)'},
    {label:'탑 인접 핵심 4도시', options:byGroup('core')},
    {label:'바깥 10마을', options:byGroup('outer')},
    {label:'특수 3마을', options:byGroup('special')},
    {label:'스발렌 · 북서 극지 (4곳)', options:byGroup('svalen')},
    {label:'발테라 · 서쪽 구대륙 (5곳)', options:byGroup('valtera')},
    {label:'아르데나 · 남서 화산 (4곳)', options:byGroup('ardena')},
    {label:'미르자르 · 남쪽 소금고원 (4곳)', options:byGroup('mirzar')},
    {label:'사라와 · 동남 정글 (4곳)', options:byGroup('sarawa')},
    {label:'네브라 · 동북 마법 (4곳)', options:byGroup('nevra')},
  ];
  return '<fieldset class="party-picker affiliation-picker"><legend>주거 도시 (거처)</legend>'+
    '<div class="vx-entry-field player-question"><span>주거 도시</span>'+selectField({name:'homeCity',label:'주거 도시',options,value})+'</div>'+
    homeDetailFields(player, value)+
    '<p class="affiliation-hint" data-home-city-hint>'+h(homeCityHintText(value))+'</p></fieldset>';
}

const WORLD_START_MODES = new Set(['continue', 'today', 'custom', 'isolated']);

function worldTimelineHintText(mode, preview) {
  if (mode === 'isolated') {
    return '이 캐릭터는 독립 세계선으로 진행된다. 내 계정의 다른 등반자가 맺은 약혼·결혼이나 숙원 후원·회보 기고가 이 캐릭터에 영향을 주지 않고, 이 캐릭터의 행적도 다른 캐릭터에 전해지지 않는다.';
  }
  if (mode === 'custom') {
    return '지정한 날짜 아침 08:00에 종문성에서 출발한다. 공유 세계선 안의 다른 캐릭터 행적은 그 일이 실제로 일어난 달력 날짜 이후부터만 소문·길드 명부·회보·NPC 대화에 반영된다.';
  }
  if (mode === 'today') {
    return '현실 오늘 날짜 아침 08:00에 출발한다. 다른 캐릭터가 미래 날짜에 남긴 사건은 내 달력이 그 날짜에 닿기 전까지 미리 드러나지 않으며, 혼인 예정 인물은 시간 모순 방지를 위해 중복 연애·청혼만 정중히 사양한다.';
  }
  if (preview?.hasSiblings) {
    const names = preview.climbers.map(c => c.name).join(' · ');
    return `기존 등반자(${names})의 가장 앞선 세계 날짜(${preview.latestDateLabel}) 다음 날인 ${preview.recommendedStartDate} 아침 08:00에 출발한다. 선행 등반자의 약혼·결혼과 숙원 후원이 이미 이루어진 정사로 이어져 시간선이 꼬이지 않는다.`;
  }
  return '계정 안의 다른 등반자와 하나의 세계관을 공유한다. 아직 앞선 등반 기록이 없어 오늘 아침 08:00부터 첫 발자취를 남긴다.';
}

function worldTimelineField(player) {
  const preview = accountWorldTimelinePreview({excludeName: player?.name});
  const mode = WORLD_START_MODES.has(player?.worldStartMode) ? player.worldStartMode : 'continue';
  const customDate = typeof player?.worldStartDate === 'string' && player.worldStartDate
    ? player.worldStartDate
    : (preview.recommendedStartDate || new Date().toISOString().slice(0, 10));
  const continueLabel = preview.hasSiblings
    ? `기존 세계선 이어받기 · ${preview.recommendedStartDate} 아침 시작 (추천)`
    : '공유 세계선 시작 · 기존 세계선 자동 이어받기 (추천)';
  const options = [
    {value: 'continue', label: continueLabel},
    {value: 'today', label: '공유 세계선 · 현실 오늘 날짜로 시작 (날짜 도달 시 선행 행적 반영)'},
    {value: 'custom', label: '공유 세계선 · 시작 날짜 직접 지정'},
    {value: 'isolated', label: '독립 세계선 · 다른 내 캐릭터와 연동하지 않음'},
  ];
  return '<fieldset class="party-picker affiliation-picker" data-world-timeline-picker><legend>세계선 · 시작 시점</legend>'+
    '<div class="vx-entry-field player-question"><span>세계선 방식</span>'+selectField({name:'worldStartMode',label:'세계선 시작 방식',options,value:mode})+'</div>'+
    '<label class="vx-entry-field player-question" data-world-custom-date'+(mode === 'custom' ? '' : ' hidden')+'>'+
      '<span data-side-type="emphasis">시작 날짜 (YYYY-MM-DD)</span>'+
      '<input type="date" name="worldStartDate" value="'+h(customDate)+'">'+
    '</label>'+
    '<p class="affiliation-hint" data-world-timeline-hint>'+h(worldTimelineHintText(mode, preview))+'</p></fieldset>';
}

function creationDossierInner(player = {}) {
  const name = String(player.name || '').trim() || '이름 미기재 등반자';
  const gender = String(player.gender || '').trim();
  const job = String(fieldValue(player, 'job') || '').trim() || '생업 미정';
  const title = String(fieldValue(player, 'title') || '').trim();
  const level = parseDirectNumber(fieldValue(player, 'level')) || 1;
  const origin = String(fieldValue(player, 'origin') || '').trim() || '종문성 성문을 건너 탑으로 향한다.';
  const ability = String(fieldValue(player, 'ability') || '').trim();
  const cityId = typeof player.homeCity === 'string' && HOME_CITIES[player.homeCity] ? player.homeCity : '';
  const citySpec = cityId ? HOME_CITIES[cityId] : null;
  const dwelling = String(player.homeDwelling || '').trim() || (citySpec ? citySpec.dwelling : '정해 둔 거처 없음');
  const affRaw = player.affiliation ? (typeof player.affiliation === 'string' ? player.affiliation : `${player.affiliation.group}:${player.affiliation.post}`) : '';
  const affMeta = affiliationMeta(affRaw);
  const startOptions = startPlaceOptionsFor(affRaw);
  const chosenStartId = startOptions.some(o => o.value === player.startPlace) ? player.startPlace : startOptions[0].value;
  const chosenStartName = startPlaceLabel(chosenStartId);
  const homeText = citySpec
    ? `${chosenStartName} 출발 · 거처 ${citySpec.cityName} (${dwelling})`
    : (player.homeDwelling ? `${chosenStartName} 출발 · ${dwelling}` : `떠돌이 여정 (${chosenStartName} 출발)`);
  const stampUrl = diaryStampUrl(cityId || chosenStartId || 'bellgate') || diaryStampUrl('tower0');
  const partnerRaw = String(player.firstMeeting || player.partyChoice || '').trim();
  const partner = partnerRaw && partnerRaw !== 'none' && partnerRaw !== 'custom' ? partnerRaw.replace(/^cast:/u, '') : (partnerRaw === 'custom' ? String(player.partyCustom || '').trim() : '');
  const partnerOrn = partner ? diaryOrnamentUrl(partner) : '';
  const statsHTML = STAT_FIELDS.map(f => {
    const val = parseDirectNumber(fieldValue(player, f.key));
    return `<div class="creation-dossier-stat"><span>${h(f.label)}</span><b>${val ?? 10}</b></div>`;
  }).join('');

  return `<header class="creation-dossier-head">
      <div>
        <span class="creation-dossier-kicker">종문성 등반자 등록원장</span>
        <strong>신상 등록서</strong>
      </div>
      ${stampUrl ? `<img class="creation-dossier-stamp" src="${h(stampUrl)}" width="62" height="70" alt="" aria-hidden="true" draggable="false">` : ''}
    </header>
    <div class="creation-dossier-hero">
      <div class="creation-dossier-face">${operatorPortrait(player)}</div>
      <div class="creation-dossier-id">
        <div class="creation-dossier-name-row">
          <strong class="creation-dossier-name">${h(name)}</strong>
          <span class="creation-dossier-lv">Lv.<b>${h(level)}</b></span>
        </div>
        <p class="creation-dossier-role">${h([gender, job, title].filter(Boolean).join(' · '))}</p>
        ${affMeta ? `<span class="ds-badge ds-badge--status" data-tone="${h(affMeta.group.badgeTone)}">${h(affMeta.group.shortName)} · ${h(affMeta.post.name)}</span>` : ability ? `<span class="ds-badge ds-badge--status" data-tone="info">${h(ability)}</span>` : ''}
      </div>
    </div>
    <blockquote class="creation-dossier-motive">
      <span>등반 동기</span>
      <p>“${h(origin)}”</p>
    </blockquote>
    <dl class="creation-dossier-facts">
      <div><dt>출발 · 거처</dt><dd>${h(homeText)}</dd></div>
      ${partner ? `<div class="is-partner"><dt>첫 인연 · 동행</dt><dd><span class="creation-dossier-pal"><span class="creation-dossier-pal-face">${npcPortrait(partner, null, {size: 's'})}</span><b>${h(partner)}</b>${player.travelTogether ? '<small>동행 출발</small>' : '<small>첫 만남</small>'}</span></dd></div>` : ''}
    </dl>
    <div class="creation-dossier-stats" aria-label="능력치 요약">${statsHTML}</div>
    ${partnerOrn ? `<span class="creation-dossier-orn" aria-hidden="true"><img src="${h(partnerOrn)}" alt="" draggable="false"></span>` : ''}`;
}

function creationImportBar(player) {
  const mediaRaw = serializeClimberMedia(player);
  const mediaParts = climberMediaSummary(player);
  const mediaBadge = mediaParts.length
    ? '<div class="creation-import-media" data-climber-media-badge>' +
        '<span class="ds-badge ds-badge--status" data-tone="success">스프라이트·의상 동봉</span>' +
        '<span class="creation-import-media-text">' + h(mediaParts.join(' · ')) + ' · 시작 시 자동 등록</span>' +
        actionButton('제외', 'clear-climber-media', '', 'ds-btn ds-btn--ghost ds-btn--xs tower-btn secondary', 'aria-label="동봉된 스프라이트·의상 제외"') +
      '</div>'
    : '';
  return '<section class="creation-import" aria-label="등록 파일 일괄 불러오기">' +
    '<div class="creation-import-row">' +
      '<div class="creation-import-copy">' +
        '<strong data-side-type="emphasis">등록 파일로 일괄 입력</strong>' +
        '<span data-side-type="helper">캐릭터 설정 JSON 파일 하나를 올리면 신상·능력치·소속·거처·사전 인연·이미지까지 한 번에 채워져.</span>' +
      '</div>' +
      '<label class="tower-btn secondary ds-btn ds-btn--secondary ds-btn--sm creation-import-upload">' +
        '<span>등록 파일 올리기 (.json)</span>' +
        '<input type="file" class="sr-only" accept=".json,application/json" data-climber-import>' +
      '</label>' +
    '</div>' +
    '<input type="hidden" name="climberMedia" value="' + h(mediaRaw) + '">' +
    mediaBadge +
  '</section>';
}

function createForm(player) {
  const fields = keys => keys.map(key=>directField(player,key)).join('');
  const section = (summary,content) => renderDisclosure({summary,className:'player-answer-group',
    bodyHTML:'<div class="player-direct-fields">'+content+'</div>'});
  const affRaw = player.affiliation ? (typeof player.affiliation === 'string' ? player.affiliation : `${player.affiliation.group}:${player.affiliation.post}`) : '';
  const startOpts = startPlaceOptionsFor(affRaw);
  const startId = startOpts.some(o => o.value === player.startPlace) ? player.startPlace : startOpts[0].value;
  return '<form id="create-form" class="player-editor player-creation" data-player-editor data-edit-mode="direct"'+
    ' data-preset-id="'+h(player.presetId || '')+'" autocomplete="off">'+
    '<div class="creation-desk"><div class="creation-form-col">'+
    creationImportBar(player)+
    fields(['name','gender'])+creationPresetStrip(player)+ideaField(player,'job')+ideaField(player,'origin')+openingPreview(player)+
    '<div class="creation-details">'+
      section('기술·숙련과 약점',ideaField(player,'skills')+ideaField(player,'limits'))+
      section('사전 인연',bondFields(player,false))+
      section('인물 소개와 인연',fields(['description','appearance','personality','speech','background','relationships','notes'])+avatarFields(player))+
      section('이능과 생체 형질',fields(['ability','abilityDetail','bio']))+
      section('레벨과 능력치',fields(['level','rank','title'])+numbers(player.sheet))+
    '</div>'+startPartyControls(player)+homeCityField(player)+affiliationField(player)+personalArcField(player)+worldTimelineField(player)+
    '<p class="builder-feedback" role="status" aria-live="polite" hidden></p>'+
    '<div class="player-editor-actions">'+'<span class="creation-go-cost d3-only" aria-hidden="true">프롤로그</span>'+renderButton({type:'submit',className:'tower-btn ds-btn ds-btn--primary ds-btn--lg',label:`${startPlaceLabel(startId)}에서 시작`})+'</div>'+
    '</div><aside class="creation-dossier-card" data-creation-dossier data-surface="parchment" aria-label="등반자 등록 신상서 미리보기">'+creationDossierInner(player)+'</aside></div></form>';
}

export function playerEditor({player={},mode='create',currentLevel,origin,activeTab='basic',state=null}={}) {
  return mode === 'create' ? createForm(player) : directEditForm(player,currentLevel,{origin:origin || player,activeTab,state});
}

export function selectPlayerEditTab(form, key, {focus = false} = {}) {
  if (!form || !groups.some(group => group.key === key)) return false;
  setActiveTab(form.querySelector('.player-edit-tabs'), key, {focus});
  for (const panel of form.querySelectorAll('[data-edit-panel]')) {
    panel.hidden = panel.dataset.editPanel !== key;
  }
  return true;
}

export function validatePlayerForm(form) {
  if (!form) return false;
  const invalid = form.querySelector?.(':invalid');
  const panel = invalid?.closest?.('[data-edit-panel]');
  if (panel?.hidden) selectPlayerEditTab(form, panel.dataset.editPanel);
  return form.reportValidity();
}

function parseDirectNumber(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

function playerDraft(form) {
  const next = {presetId:form.dataset.presetId || null, sheet:{stats:{},resources:{}}};
  const read = key => form.elements.namedItem(key)?.value ?? '';
  for (const {key} of PROFILE_FIELDS) next[key] = read(key);
  for (const {key} of SHEET_FIELDS) next.sheet[key] = read(key);
  for (const [group,fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    for (const {key} of fields) next.sheet[group][key] = parseDirectNumber(read(key));
  }
  if (form.querySelector?.('[data-prior-bonds]')) next.priorBonds=bondDraft(form);
  next.avatar = read('avatarUrl').trim() || read('avatar');
  if (form.elements.namedItem('bodyAvatar')) next.bodyAvatar = read('bodyAvatarUrl').trim() || read('bodyAvatar');
  if (form.elements.namedItem('homeDwelling')) next.homeDwelling = read('homeDwelling');
  if (form.elements.namedItem('homeDetail')) next.homeDetail = read('homeDetail');
  const affiliation = form.querySelector('[name="affiliation"]');
  if (affiliation) {
    next.affiliation = selectValue(affiliation) || null;
    if (form.dataset.affiliationLeft === '1' && next.affiliation) next.affiliationRejoin = true;
  }
  const arcSelect = form.querySelector('[name="arcId"]');
  if (arcSelect) next.arcId = selectValue(arcSelect) || null;
  if (form.id === 'create-form') {
    Object.assign(next,readPartyStart(form));
    next.partyChoice = selectValue(form.querySelector('[name="partyChoice"]'));
    next.partyCustom = read('partyCustom');
    if (!affiliation) next.affiliation = null;
    if (!arcSelect) next.arcId = null;
    const startPlace = form.querySelector('[name="startPlace"]');
    const allowedStarts = startPlaceOptionsFor(next.affiliation);
    const rawStart = startPlace ? selectValue(startPlace) : '';
    next.startPlace = allowedStarts.some(o => o.value === rawStart) ? rawStart : allowedStarts[0].value;
    const homeCity = form.querySelector('[name="homeCity"]');
    next.homeCity = homeCity ? selectValue(homeCity) || null : null;
    const worldStartMode = form.querySelector('[name="worldStartMode"]');
    const pickedMode = worldStartMode ? selectValue(worldStartMode) : 'continue';
    next.worldStartMode = WORLD_START_MODES.has(pickedMode) ? pickedMode : 'continue';
    next.worldStartDate = read('worldStartDate').trim();
    const mediaRaw = read('climberMedia');
    if (mediaRaw) Object.assign(next, parseClimberMedia(mediaRaw));
  }
  return next;
}

export function readPlayerForm(form) {
  const draft = playerDraft(form);
  for (const {key} of PROFILE_FIELDS) draft[key] = draft[key].trim();
  for (const {key} of SHEET_FIELDS) draft.sheet[key] = draft.sheet[key].trim();
  if (Object.hasOwn(draft,'homeDwelling')) draft.homeDwelling = draft.homeDwelling.trim();
  if (Object.hasOwn(draft,'homeDetail')) draft.homeDetail = draft.homeDetail.trim();
  if (draft.priorBonds) draft.priorBonds=readPriorBonds(draft.priorBonds,draft.name);
  draft.avatar = readAvatar(draft.avatar);
  if (Object.hasOwn(draft,'bodyAvatar')) draft.bodyAvatar = readAvatar(draft.bodyAvatar);
  return draft;
}

// 반신은 수첩에서 높이 약 570px(고밀도 화면 2배)로 그려지므로 긴 변 1280px,
// 두상은 128px 칸에 쓰이므로 512px까지 남긴다. 한 번에 크게 줄이면 계단 현상이 생겨서
// 절반씩 단계적으로 줄이고, 저장 상한을 넘으면 화질→크기 순으로 낮춘다.
const AVATAR_MAX_SIDE = {bodyAvatar: 1280, avatar: 512};
const AVATAR_BUDGET = {bodyAvatar: 640_000, avatar: 220_000};

function downscale(img, w, hPx) {
  let source = img, sw = img.naturalWidth || w, sh = img.naturalHeight || hPx;
  while (sw / 2 >= w && sh / 2 >= hPx) {
    const half = document.createElement('canvas');
    half.width = Math.round(sw / 2);
    half.height = Math.round(sh / 2);
    const hctx = half.getContext('2d');
    hctx.imageSmoothingEnabled = true;
    hctx.imageSmoothingQuality = 'high';
    hctx.drawImage(source, 0, 0, half.width, half.height);
    source = half; sw = half.width; sh = half.height;
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = hPx;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, hPx);
  return canvas;
}

function encodeCanvas(canvas, quality) {
  const webp = canvas.toDataURL('image/webp', quality);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', quality);
}

function encodeAvatarFile(file, kind = 'avatar') {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(?:png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      reject(new Error('PNG·JPG·WebP·GIF 이미지 파일만 선택할 수 있어.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했어.'));
    reader.onload = () => {
      const raw = String(reader.result || '');
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        try { resolve(readAvatar(raw)); } catch (err) { reject(err); }
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 형식을 불러올 수 없어.'));
      img.onload = () => {
        try {
          const budget = AVATAR_BUDGET[kind] ?? AVATAR_BUDGET.avatar;
          let maxSide = AVATAR_MAX_SIDE[kind] ?? AVATAR_MAX_SIDE.avatar;
          const natW = img.naturalWidth || maxSide, natH = img.naturalHeight || maxSide;
          let encoded = '';
          for (let tries = 0; tries < 6; tries++) {
            const scale = Math.min(1, maxSide / Math.max(natW, natH));
            const canvas = downscale(img, Math.max(1, Math.round(natW * scale)), Math.max(1, Math.round(natH * scale)));
            for (const quality of [0.92, 0.85, 0.78, 0.7]) {
              encoded = encodeCanvas(canvas, quality);
              if (encoded.length <= budget) break;
            }
            if (encoded.length <= budget) break;
            maxSide = Math.round(maxSide * 0.8);
          }
          resolve(readAvatar(encoded));
        } catch (err) {
          try { resolve(readAvatar(raw)); } catch { reject(err); }
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

function syncAvatarPreview(form, value, noteText, kind = 'avatar') {
  const hidden = form.elements.namedItem(kind);
  if (hidden) hidden.value = value;
  const preview = form.querySelector('[data-avatar-preview="'+kind+'"]');
  if (preview) {
    preview.innerHTML = operatorPortrait({
      presetId: preview.dataset.presetId || form.dataset.presetId || '',
      name: form.elements.namedItem('name')?.value || '등반자',
      avatar: kind === 'avatar' ? value : '',
      bodyAvatar: kind === 'bodyAvatar' ? value : '',
    }, {body: kind === 'bodyAvatar'});
  }
  const clearBtn = form.querySelector('[data-act="clear-avatar"][data-avatar-kind="'+kind+'"]');
  if (clearBtn) clearBtn.hidden = !value;
  const note = form.querySelector('[data-avatar-note="'+kind+'"]');
  if (note && noteText !== undefined) note.textContent = noteText;
}

function editorFeedback(form,message) {
  const status = form.querySelector('.builder-feedback');
  status.textContent = message;
  status.hidden = !message;
}

function reflectCreation(form,draft) {
  const hook = openingHook(draft);
  const title = form.querySelector('[data-opening-preview]');
  const choice = form.querySelector('[data-opening-choice]');
  const nextTitle = hook?.title || CAMPAIGN_OPENING.title;
  if (title.textContent !== nextTitle) {
    title.textContent = nextTitle;
    choice.textContent = hook?.choices[0] || '';
    choice.hidden = !hook;
  }
  for (const button of form.querySelectorAll('[data-act="use-idea"]')) {
    const selected = fieldValue(draft,button.dataset.field) === button.dataset.value;
    button.setAttribute('aria-pressed',String(selected));
  }
  const dossier = form.querySelector('[data-creation-dossier]');
  if (dossier) dossier.innerHTML = creationDossierInner(draft);
  const submitBtn = form.querySelector('.player-editor-actions [type="submit"]');
  if (submitBtn) {
    const startId = draft.startPlace || 'bellgate';
    const nextLabel = `${startPlaceLabel(startId)}에서 시작`;
    if (submitBtn.textContent !== nextLabel) submitBtn.textContent = nextLabel;
  }
}

function syncDirectEditStatus(form, draft) {
  if (!form.dataset.origin) return;
  let originSnap;
  try { originSnap = JSON.parse(form.dataset.origin); } catch { return; }
  const {dirtyTabs, count} = computeEditDiff(originSnap, draft);
  const status = form.querySelector('[data-edit-status]');
  if (status) {
    status.textContent = count ? count + '건 수정됨' : '턴 미소모';
    status.classList.toggle('is-dirty', count > 0);
  }
  for (const tab of form.querySelectorAll('.player-edit-tab[data-id]')) {
    tab.dataset.dirty = String(dirtyTabs.has(tab.dataset.id));
  }
}

function readTextFile(file) {
  if (typeof file?.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('등록 파일을 읽지 못했어.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsText(file, 'utf-8');
  });
}

export function bindPlayerEditor(root,{changed,imported}) {
  function update(form) {
    const draft = playerDraft(form);
    if (form.id === 'create-form') reflectCreation(form,draft);
    else syncDirectEditStatus(form,draft);
    changed(form,draft);
  }
  async function capture(event) {
    const target = event.target;
    const form = target.closest?.('form[data-player-editor]');
    if (!form) return;
    if (target.matches('[data-climber-import]')) {
      if (event.type !== 'change' || !target.files?.[0]) return;
      const file = target.files[0];
      const submit = form.querySelector('[type="submit"]');
      if (submit) submit.disabled = true;
      try {
        if (typeof file.size === 'number' && file.size > CLIMBER_IMPORT_MAX_BYTES) {
          throw new Error('등록 파일이 너무 커. 2.5MB 이하의 JSON 파일만 올릴 수 있어.');
        }
        const text = await readTextFile(file);
        if (!form.isConnected || target.files[0] !== file) return;
        const {draft, summary} = parseClimberRegistration(text);
        if (typeof imported === 'function') {
          imported(draft, summary, form);
        } else {
          editorFeedback(form, `${summary.name || '등반자'} 등록 파일을 불러왔어.`);
          changed(form, draft);
        }
      } catch (error) {
        editorFeedback(form, error.message || '등록 파일을 불러오지 못했어.');
      } finally {
        if (target.isConnected && target.files?.[0] === file) target.value = '';
        if (submit?.isConnected) submit.disabled = false;
      }
      return;
    }
    if (target.name==='name' || target.matches('[data-bond-person]')) refreshBonds(form);
    if (target.matches('[data-avatar-file]')) {
      if (event.type !== 'change' || !target.files?.[0]) return;
      const file = target.files[0];
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const kind = target.dataset.avatarKind || 'avatar';
        const dataUrl = await encodeAvatarFile(file, kind);
        if (!form.isConnected || target.files[0] !== file) return;
        const url = form.elements.namedItem(kind+'Url');
        url.value = '';
        url.setCustomValidity('');
        syncAvatarPreview(form,dataUrl,'선택한 이미지가 등록될 거야.',kind);
        editorFeedback(form,'');
        update(form);
      } catch (error) {
        editorFeedback(form,error.message);
      } finally {
        if (target.files[0] === file) {
          target.value = '';
          submit.disabled = false;
        }
      }
      return;
    }
    if (target.name === 'avatarUrl' || target.name === 'bodyAvatarUrl') {
      const kind = target.name === 'bodyAvatarUrl' ? 'bodyAvatar' : 'avatar';
      try {
        const url = readAvatar(target.value);
        syncAvatarPreview(form,url,url ? '이미지 주소가 연결됐어.' : '이미지를 추가할 수 있어.',kind);
        target.setCustomValidity('');
      } catch (error) {
        target.setCustomValidity(error.message);
      }
    }
    if (target.name === 'affiliation') {
      const affVal = selectValue(target);
      const hint = form.querySelector('[data-affiliation-hint]');
      if (hint) hint.innerHTML = affiliationHintHTML(affVal);
      const startWrap = form.querySelector('[data-start-place-wrap]');
      const startSelect = form.querySelector('[name="startPlace"]');
      const opts = startPlaceOptionsFor(affVal);
      if (startSelect) setSelectOptions(startSelect, opts, opts[0].value);
      if (startWrap) startWrap.hidden = opts.length <= 1;
    }
    if (target.name === 'arcId') {
      const arcVal = selectValue(target);
      const hint = form.querySelector('[data-arc-hint]');
      if (hint) hint.innerHTML = personalArcHintHTML(arcVal);
      const originInput = form.elements.namedItem('origin');
      if (arcVal && PERSONAL_ARCS[arcVal] && originInput && !originInput.value.trim()) {
        originInput.value = PERSONAL_ARCS[arcVal].originSample;
      }
    }
    if (target.name === 'homeCity') {
      const cityId = selectValue(target);
      const hint = form.querySelector('[data-home-city-hint]');
      if (hint) hint.textContent = homeCityHintText(cityId);
      const dwellingInput = form.querySelector('[data-home-dwelling-input]');
      if (dwellingInput) dwellingInput.placeholder = homeDwellingPlaceholder(cityId);
    }
    if (target.name === 'worldStartMode' || (form.id === 'create-form' && target.name === 'name')) {
      const modeField = form.querySelector('[name="worldStartMode"]');
      const modeVal = modeField ? (selectValue(modeField) || 'continue') : 'continue';
      const customWrap = form.querySelector('[data-world-custom-date]');
      if (customWrap) customWrap.hidden = modeVal !== 'custom';
      const hint = form.querySelector('[data-world-timeline-hint]');
      if (hint) {
        const preview = accountWorldTimelinePreview({excludeName: form.elements.namedItem('name')?.value || ''});
        hint.textContent = worldTimelineHintText(modeVal, preview);
      }
    }
    update(form);
  }
  root.addEventListener('invalid',event=>{
    const section=event.target.closest?.('[data-prior-bonds]');
    if (!section) return;
    const details=section.closest('details');
    if (details) details.open=true;
    if (section.closest('[data-edit-panel]')?.hidden) selectPlayerEditTab(event.target.form,'story');
  },true);
  root.addEventListener('input',capture);
  root.addEventListener('change',capture);
  root.addEventListener('click',event=>{
    const button = event.target.closest?.('button[data-act]');
    const form = button?.closest('form[data-player-editor]');
    if (!form || button.disabled) return;
    if (button.dataset.act==='add-prior-bond' || button.dataset.act==='remove-prior-bond') {
      changeBondRows(form,button);
      update(form);
    } else if (button.dataset.act === 'player-edit-tab') {
      selectPlayerEditTab(form, button.dataset.id);
    } else if (button.dataset.act === 'apply-creation-preset') {
      const preset = applyCreationPreset(form, button.dataset.preset);
      if (preset) {
        editorFeedback(form, `‘${preset.label}’ 프리셋을 채웠어. 능력치와 설정은 자유롭게 고쳐 쓸 수 있어.`);
        update(form);
      }
    } else if (button.dataset.act === 'use-idea') {
      const control = form.elements.namedItem(button.dataset.field);
      control.value = button.dataset.value;
      control.focus({preventScroll:true});
      control.dispatchEvent(new Event('input',{bubbles:true}));
    } else if (button.dataset.act === 'clear-avatar') {
      const kind = button.dataset.avatarKind || 'avatar';
      const url = form.elements.namedItem(kind+'Url');
      url.value = '';
      url.setCustomValidity('');
      syncAvatarPreview(form,'','이미지를 제거했어.',kind);
      editorFeedback(form,'');
      update(form);
    } else if (button.dataset.act === 'clear-climber-media') {
      const media = form.elements.namedItem('climberMedia');
      if (media) media.value = '';
      form.querySelector('[data-climber-media-badge]')?.remove();
      editorFeedback(form, '동봉된 스프라이트·의상 첨부를 제외했어.');
      update(form);
    }
  });
}
// Each resource can have a current value, a maximum, or both.
export function onPlayerResourceInput(event) {
  const target = event.target;
  const form = target.form;
  if (!form?.matches('[data-player-editor]')) return;
  for (const [key,maxKey] of Object.entries(resourcePairs)) {
    if (target.name !== key && target.name !== maxKey) continue;
    const current = form.elements.namedItem(key);
    const maximum = form.elements.namedItem(maxKey);
    current.max = String(currentLimit(key,maximum.valueAsNumber));
    current.setCustomValidity(maximum.validity.valid && current.valueAsNumber > maximum.valueAsNumber
      ? '현재 '+key.toUpperCase()+'가 최대값보다 커. 현재값이나 최대값을 확인해 줘.' : '');
  }
}

function facts(rows) {
  return '<dl class="vx-facts player-answers">'+rows.map(([label,value]) =>
    '<div'+(typeof value === 'number' ? ' data-numeric-answer' : '')+'><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>').join('')+'</dl>';
}

export function playerAnswers(player, level, formatProse = text => text) {
  const glyphs = {basic:'file-description',person:'chat',story:'git-branch',aptitude:'flame',stats:'adjustments'};
  return groups.map(group => {
    const rows = group.fields.filter(key => key !== 'name' && key !== 'level').map(key => {
      const field = basicFields.get(key) || sheetFields.get(key);
      const value = fieldValue(player,key);
      const answer = field.multiline && value ? formatProse(value) : value;
      return [labelFor(field),key === 'gender' && !answer ? '미설정' : answer];
    });
    if (group.key === 'basic') {
      rows.unshift(['레벨',level]);
      const aff = affiliationMeta(player.affiliation);
      if (aff) rows.push(['시작 소속', `${aff.group.name} · ${aff.post.name} (${aff.post.superior})`]);
      const arcId = detectPersonalArcId(player);
      if (arcId && PERSONAL_ARCS[arcId]) rows.push(['개인 아크', PERSONAL_ARCS[arcId].name]);
      if (player.homeCity && HOME_CITIES[player.homeCity]) {
        const home = HOME_CITIES[player.homeCity];
        const dwelling = homeDwellingName(player, home);
        rows.push(['주거 도시', `${home.cityName} · ${dwelling} (${home.perkTitle})`]);
      } else if (typeof player.homeDwelling === 'string' && player.homeDwelling.trim()) {
        rows.push(['거처', player.homeDwelling.trim()]);
      }
      const detail = homeDwellingDetail(player);
      if (detail) rows.push(['거처 설정', formatProse(detail)]);
    }
    if (group.key==='story') for (const bond of player.priorBonds || []) {
      rows.push(['사전 인연 · '+bond.person,[bond.relation,bond.story && formatProse(bond.story)].filter(Boolean).join('\n')]);
    }
    if (group.key === 'stats') {
      for (const item of STAT_FIELDS) rows.push([item.key+' · '+item.label+' 기본값',player.sheet?.stats?.[item.key]]);
      for (const item of RESOURCE_FIELDS) rows.push([item.label,player.sheet?.resources?.[item.key]]);
    }
    const filled = rows.filter(([,answer]) => answer != null && answer !== '');
    return renderDisclosure({className:'player-answer-group',open:group.key === 'basic',
      summaryHTML:icon(glyphs[group.key])+'<span>'+h(group.label)+'</span>'+icon('chevron-down'),
      bodyHTML:filled.length ? facts(filled) : '<p class="vx-empty">아직 작성한 내용이 없어.</p>'});

  }).join('');
}
