// 등반자 길드 4탭 통합 회관 UI (GUILD-HALL-PLAN.md v1.1).
// 상단 4열 탭 바(휴게실 · 게시판 · 훈련장 · 회보실) + 출정 원스톱 상태 띠 + 좌측 552×336 라이브 디오라마 / 우측 서브탭 구조.
import {actionButton, dsBadge, dsEmpty, dsIcon, dsKv, dsPagination, dsProgress, escapeHTML as h, renderButton} from './shared.js';
import {formatCompactMoney} from './money.js';
import {GUILD_MAP_SPECS, resolveGuildActorSheet} from './guild-people.js';
import {extraNpcPortrait, localNpcPortrait, npcPortraitUrl} from '../game/portraits.js';
import {MAX_PARTY_SIZE, partyAdmission, travellingParty} from '../game/party.js';
import {npcActivityContext, npcGrowthActions, npcOnActivity, npcTrainingRequirements} from '../game/npc-activities.js';
import {npcEffectiveStats, npcProgress} from '../game/npc-progression.js';
import {COMBO_SKILLS, COMPANION_KITS, COMPANION_ROLES} from '../game/companion-kits.js';
import {activeMeal} from '../game/kitchen-meal.js';
import {MEAL_BUFFS} from '../game/kitchen-data.js';
import {WARDROBE_NPC_HEADS, wardrobeOutfitById} from '../game/wardrobe-data.js';
import {wardrobeOpen} from '../game/wardrobe.js';
import {companionGearTable, mannequins} from '../game/wardrobe-gear.js';
import {npcDressable} from '../game/wardrobe-npc.js';
import {
  WARDROBE_LOOKBOOK_MAX, getExpeditionZonePolicy, lookbooks, npcZoneLook, playerZoneLook,
} from '../game/wardrobe-zones.js';
import {activeExpeditionView, pairNotes} from '../game/guild-expedition.js';
import {gazetteDeskView} from '../game/guild-gazette.js';
import {visibleBoardQuests} from '../game/board-quests.js';
import {DUMMY_TIERS, currentDummyTier, simulateGuildDummyRound} from '../game/guild-dummy-sim.js';
import {
  GUILD_BELL_TITLE, GUILD_CLUB_TITLE, GUILD_CLUB_TITLE_AT, GUILD_FRAME_TITLE_MAX,
  GUILD_HALL_TABS, GUILD_LEGACY_TAB_MAP, GUILD_PASS_RANKS, SNAPSHOT_BACKDROPS,
} from '../game/guild-hall-data.js';
import {
  activeGuildPropIds, effectiveGuildContext, guildClubCodexView, guildHallPropsView, guildHallState,
  guildLoungeCast, guildMeritView, guildNavSummary, guildNpcFocusSummary, guildRosterRadar,
  invitedTodayNames,
} from '../game/guild-hall.js';
import {worldTime, worldWeather} from '../game/world-clock.js';

function dioramaGrade(state) {
  if (!state?.clock) return 'day';
  try {
    const t = worldTime(state), wx = String(worldWeather(state)?.id || '');
    if (t.period === '밤') return 'night';
    if (t.period === '저녁') return 'sunset';
    if (wx.includes('rain') || wx.includes('storm')) return 'rain';
    if (wx.includes('snow')) return 'snow';
    if (wx.includes('mist') || wx.includes('fog')) return 'mist';
    return t.period === '아침' ? 'dawn' : 'day';
  } catch {
    return 'day';
  }
}

const LOUNGE_SUBS = Object.freeze([
  ['party',  '출정 · 유니폼'],
  ['radar',  '27인 동향판'],
  ['studio', '소품 · 사진관'],
]);
const BOARD_SUBS = Object.freeze([
  ['all',        '전체 공고'],
  ['expedition', '구조 · 원정'],
  ['daily',      '일일 의뢰'],
  ['purchase',   '전리품 수매'],
]);
const TRAINING_SUBS = Object.freeze([
  ['sim',    '모의전 · 시너지'],
  ['growth', '수련 · 활동 관리'],
  ['codex',  '전술 비급 도감'],
]);
const RADAR_FILTERS = Object.freeze([
  ['all',    '전체'],
  ['here',   '동행 · 체류'],
  ['train',  '수련 가능'],
  ['invite', '초대 가능'],
]);
const RADAR_PAGE_SIZE = 9;
const CODEX_PAGE_SIZE = 9;
const DIR_LABELS = Object.freeze(['정면', '우측 앞', '우측', '우측 뒤', '뒷모습', '좌측 뒤', '좌측', '좌측 앞']);
const ANIM_LABELS = Object.freeze([['idle', '대기'], ['walk', '걷기'], ['act', '손질']]);
const ROLE_TAG_LABEL = Object.freeze({
  player:'나',
  party:'동행 중',
  invited:'다과 손님',
  regular:'지부 단골',
  visitor:'마실 방문',
  ready:'수련 준비',
});

export function guildFace(name, className = 'guild-face') {
  const src = npcPortraitUrl(name);
  const local = src ? localNpcPortrait(src, {size:'s'}) || src : extraNpcPortrait('s');
  return `<img class="${className}" src="${h(local)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
}
const face = guildFace;

function resolveOctantSprite(state, who = '', {dir = 0, anim = 'idle'} = {}) {
  const sheet = resolveGuildActorSheet(state, who);
  const OCT = [
    {row:0, flip:false}, {row:1, flip:false}, {row:2, flip:false}, {row:3, flip:false},
    {row:4, flip:false}, {row:3, flip:true},  {row:2, flip:true},  {row:1, flip:true},
  ];
  const d = OCT[Math.max(0, Math.min(7, dir | 0))];
  const animBase = anim === 'walk' ? 5 : anim === 'act' ? 10 : 0;
  const row = animBase + d.row;
  const url = d.flip && sheet.leftUrl ? sheet.leftUrl : sheet.url;
  const flipStyle = d.flip ? 'transform:scaleX(-1);' : '';
  return {url, row, flipStyle};
}

function spriteThumb(state, who = '', opts = {}) {
  const {url, row, flipStyle} = resolveOctantSprite(state, who, opts);
  return `<span class="guild-sprite-thumb" aria-hidden="true"><i style="background-image:url(&quot;${h(url)}&quot;);background-position:0px ${-row * 96}px;${flipStyle}"></i></span>`;
}

function photoSpriteFull(state, who = '', opts = {}) {
  const {url, row, flipStyle} = resolveOctantSprite(state, who, opts);
  return `<i class="guild-photo-sprite" aria-hidden="true" style="background-image:url(&quot;${h(url)}&quot;);background-position:0px ${-row * 96}px;${flipStyle}"></i>`;
}

function fieldBtn(command, id, revision, label, {className = 'guild-btn', size = 'sm', icon = '', disabled = false, choice = '', extra = '', title = ''} = {}) {
  const isPrimary = /\bis-primary\b/u.test(className);
  const dsCls = `ds-btn ${isPrimary ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--${size} ${className}`;
  const iconHTML = icon ? dsIcon(icon, {size:size === 'md' ? 'sm' : 'xs'}) : '';
  return renderButton({
    action:'field-action',
    className:dsCls,
    attrs:`data-command="${h(command)}" data-id="${h(id)}" data-revision="${h(revision)}"${choice ? ` data-choice="${h(choice)}"` : ''}${title ? ` title="${h(title)}"` : ''}${extra}${disabled ? ' disabled' : ''}`,
    contentHTML:`${iconHTML}<span class="ds-btn__label">${h(label)}</span>`,
  });
}

function uiBtn(actName, id, label, {className = 'guild-btn', size = 'sm', icon = '', primary = false, disabled = false, pressed = null, extra = '', title = ''} = {}) {
  const dsCls = `ds-btn ${primary ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--${size} ${className}`;
  const iconHTML = icon ? dsIcon(icon, {size:size === 'md' ? 'sm' : 'xs'}) : '';
  return renderButton({
    action:actName,
    className:dsCls,
    attrs:`data-id="${h(id)}"${pressed !== null ? ` aria-pressed="${Boolean(pressed)}"` : ''}${title ? ` title="${h(title)}"` : ''}${extra}${disabled ? ' disabled' : ''}`,
    contentHTML:`${iconHTML}<span class="ds-btn__label">${h(label)}</span>`,
  });
}

export function normalizeGuildUiOptions(options = {}) {
  const rawTab = options.tab || 'lounge';
  const mapped = GUILD_LEGACY_TAB_MAP[rawTab] || null;
  const topTab = mapped ? mapped.tab : (GUILD_HALL_TABS.some(([id]) => id === rawTab) ? rawTab : 'board');
  const pressSub = mapped?.pressSub
    || (['ledger', 'gazette', 'gazette-write', 'chronicle'].includes(options.pressSub) ? options.pressSub : 'ledger');
  const loungeSub = LOUNGE_SUBS.some(([id]) => id === options.loungeSub) ? options.loungeSub : 'party';
  const boardSub = BOARD_SUBS.some(([id]) => id === options.boardSub) ? options.boardSub : 'all';
  const trainingSub = TRAINING_SUBS.some(([id]) => id === options.trainingSub) ? options.trainingSub : 'sim';
  const radarFilter = RADAR_FILTERS.some(([id]) => id === options.radarFilter) ? options.radarFilter : 'all';
  return {
    topTab,
    rawTab,
    pressSub,
    loungeSub,
    boardSub,
    trainingSub,
    radarFilter,
    radarPage:Math.max(0, Number(options.radarPage) | 0),
    radarQuery:String(options.radarQuery || '').trim(),
    codexPage:Math.max(0, Number(options.codexPage) | 0),
    codexRole:String(options.codexRole || 'all'),
    photoActorIdx:Math.max(0, Number(options.photoActorIdx) | 0),
    pick:options.pick ?? null,
    quantity:options.quantity ?? null,
    selectedWho:options.selectedWho || '__player__',
    photo:options.photo || null,
  };
}

// ---------------------------------------------------------------- 공통 상단 출정 원스톱 바 & 좌측 스테이지
function renderOneStopBar(state, view, ctx, merit) {
  const party = travellingParty(state);
  const meal = activeMeal(state);
  const mealBuff = meal ? MEAL_BUFFS[meal.buff] : null;
  const route = view.route;
  const stipend = view.stipend;
  const policyLabel = getExpeditionZonePolicy() === 'guild' ? '길드 · 원정 겸용' : '길드 전용';
  const wdOpen = wardrobeOpen(state);

  const locationNotice = ctx.readOnly
    ? `<div class="guild-remote-banner is-readonly" role="status"><span>열람 · 모의전 모드 — 현장 길드 창구는 0층 문턱도시 본부와 길드 지부가 있는 마을(종문성·노을쇠·돛나루·물버들뜰·네갈래)에 열려 있다. (${h(ctx.block)})</span></div>`
    : ctx.remote
      ? `<div class="guild-remote-banner${ctx.pigeon ? ' is-pigeon' : ''}" role="status"><span>${ctx.pigeon
        ? `전서구 연락망 가동 (${h(ctx.branch.name)} 연결) — 수당 정산과 행선지 귀환 장부를 원격 처리할 수 있으며, 현장 수매·도장이 필요한 길드 창구는 지부 도시에 열려 있다.`
        : `원격 회관 열람 (${h(ctx.branch.name)} 기준) — 현장 접수가 필요한 길드 창구는 0층 문턱도시 본부와 지부 도시에 열려 있다. (전서구 횃대 해금 시 수당·귀환 장부 원격 정산)`}</span></div>`
      : '';

  const due = stipend.floors.length > 0;
  const dot = label => dsBadge({variant:'dot', ariaLabel:label});
  const chip = ({act, id, attrs = '', icon, label, value, mark = ''}) =>
    `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm guild-onestop-btn" data-act="${h(act)}" data-id="${h(id)}"${attrs}>${dsIcon(icon, {size:'xs'})}<span class="ds-btn__label"><small>${h(label)}</small> ${h(value)}</span>${mark}${dsIcon('chevron-right', {size:'xs'})}</button>`;

  // 회관 알림 줄: 모든 갈피 공통. 읽기 정보는 kv, 이동은 보조 버튼, 받을 것이 있으면 점 표시(DS 규칙).
  return `${locationNotice}<div class="guild-onestop" aria-label="출정 준비 현황">
    ${dsKv({layout:'inline', className:'guild-onestop-kv', items:[
      {label:ctx.branch?.name || '문턱도시 본부', value:`${merit.rank.name} · ${merit.score}점`, icon:'shield'},
      {label:'동행', value:`${party.length} / ${MAX_PARTY_SIZE}명`, icon:'users'},
    ]})}
    <span class="guild-onestop-sep" aria-hidden="true"></span>
    ${chip({act:'open-panel', id:'house', attrs:` data-house-tab="kitchen"${!wdOpen ? ' disabled title="10층 공략 후 안채 주방이 열린다"' : ' title="안채 주방 열기"'}`, icon:'cup', label:'도시락', value:mealBuff ? `${mealBuff.label} (${meal.charges}회)` : (wdOpen ? '미준비' : '10층+')})}
    ${chip({act:'guild-tab', id:'ledger', attrs:' title="공략 수당 확인"', icon:'coins', label:'공략 수당', value:due ? `${stipend.floors.length}층분` : '정산 완료', mark:due ? dot('받을 공략 수당이 있다') : ''})}
    ${chip({act:'guild-tab', id:'ledger', attrs:' title="귀환 장부 · 행선지 기재로 이동"', icon:'map-pin', label:'행선지', value:route ? route.toName : '미기재'})}
    <span class="guild-onestop-end" title="의상실 \'길드 · 원정\' 차림 적용 범위">${dsKv({layout:'inline', items:[{label:'유니폼', value:policyLabel}]})}</span>
  </div>`;
}

function renderMapSpot({act, id, active = false, label, status, tone = '', title = '', left, top, width, height}) {
  return `<button type="button" class="ds-hotspot guild-map-spot" data-act="${h(act)}" data-id="${h(id)}" aria-pressed="${Boolean(active)}" title="${h(title || `${label} · ${status}`)}" style="left:${left}px;top:${top}px;width:${width}px;height:${height}px" data-guild-overlay><span class="ds-hotspot__label"${tone ? ` data-tone="${tone}"` : ''}><b>${h(label)}</b><small>${h(status)}</small></span></button>`;
}

function renderStageHotspots(state, ui, view, merit, nav, hall, activeProps) {
  const {topTab} = ui;
  const note = '<span class="cat-nest-note" aria-hidden="true" data-guild-overlay>구역을 눌러 이동</span>';
  if (topTab === 'lounge') {
    const partyCount = travellingParty(state).length;
    const invitedCount = invitedTodayNames(state).length;
    const frameCount = (hall.frames || []).filter(Boolean).length;
    return [
      renderMapSpot({
        act:'guild-lounge-sub', id:'party', active:ui.loungeSub === 'party',
        label:'제복 사물함', status:`${partyCount}/${MAX_PARTY_SIZE}인 편성`,
        title:'제복 사물함 · 출정 4인 편성과 코디 룩북',
        left:356, top:52, width:82, height:76,
      }),
      renderMapSpot({
        act:'guild-lounge-sub', id:'radar', active:ui.loungeSub === 'radar',
        label:'다과 카운터', status:invitedCount ? `초대 ${invitedCount}명` : '27인 동향',
        tone:invitedCount ? 'on' : '',
        title:'다과 카운터 · 27인 동향판과 다과 초대',
        left:72, top:148, width:100, height:100,
      }),
      renderMapSpot({
        act:'guild-lounge-sub', id:'studio', active:ui.loungeSub === 'studio',
        label:'응접실 · 액자', status:frameCount ? `액자 ${frameCount}점` : `설비 ${activeProps.size}종`,
        tone:frameCount ? 'on' : '',
        title:'응접실 · 휴게실 설비와 소모임·사진관',
        left:366, top:180, width:124, height:90,
      }),
      note,
    ].join('');
  }
  if (topTab === 'board') {
    const activeExp = activeExpeditionView(state);
    const activeWork = Boolean(view.rescue.active || activeExp);
    const dailyQuests = visibleBoardQuests(state).filter(q => q.place === state.place);
    const dailyReady = dailyQuests.some(q => state.field?.quests?.[q.id] === 'ready');
    const deliverable = view.purchase.offers.filter(o => o.max > 0).length;
    return [
      renderMapSpot({
        act:'guild-board-filter', id:'all', active:ui.boardSub === 'all',
        label:'전체 공고판', status:view.rescue.pin ? '붉은 핀!' : '전체 보기',
        tone:view.rescue.pin ? 'done' : '',
        title:'전체 공고판 · 수매·구조·원정·일일 의뢰 모아보기',
        left:144, top:30, width:104, height:74,
      }),
      renderMapSpot({
        act:'guild-board-filter', id:'expedition', active:ui.boardSub === 'expedition',
        label:'작전 지도', status:activeWork ? '작전 진행 중' : view.rescue.pin ? '붉은 핀 대기' : '구조 · 원정',
        tone:view.rescue.pin ? 'done' : activeWork ? 'on' : '',
        title:'작전 지도 · 붉은 핀 구조와 합동 원정 공고',
        left:98, top:170, width:136, height:80,
      }),
      renderMapSpot({
        act:'guild-board-filter', id:'daily', active:ui.boardSub === 'daily',
        label:'일일 공고판', status:dailyReady ? '정산 대기!' : `공고 ${dailyQuests.length}건`,
        tone:dailyReady ? 'done' : '',
        title:'일일 공고판 · 현지 게시판 일일 의뢰',
        left:308, top:30, width:100, height:74,
      }),
      renderMapSpot({
        act:'guild-board-filter', id:'purchase', active:ui.boardSub === 'purchase',
        label:'수매 저울대', status:deliverable ? `납품 ${deliverable}종` : '전리품 수매',
        tone:deliverable ? 'on' : '',
        title:'수매 저울대 · 주간 세 배 전리품 수매',
        left:376, top:186, width:118, height:86,
      }),
      note,
    ].join('');
  }
  if (topTab === 'training') {
    const dummy = currentDummyTier(state);
    return [
      renderMapSpot({
        act:'guild-training-spot', id:'sim', active:ui.trainingSub === 'sim',
        label:'짚 목인', status:ui.trainingSub === 'sim' ? '1합 시연' : dummy.tier.name,
        title:'짚 목인 · 모의전 열람 및 1합 타격 시연',
        left:64, top:144, width:104, height:128,
      }),
      renderMapSpot({
        act:'guild-training-sub', id:'growth', active:ui.trainingSub === 'growth',
        label:'수련 대련장', status:nav.byTab.training ? '수련 가능!' : '수련 · 활동',
        tone:nav.byTab.training ? 'done' : '',
        title:'수련 대련장 · 동행 및 수련 준비 동료 관리',
        left:282, top:166, width:194, height:102,
      }),
      renderMapSpot({
        act:'guild-training-sub', id:'codex', active:ui.trainingSub === 'codex',
        label:'전술 칠판', status:`합동 ${COMBO_SKILLS.length}종`,
        title:'전술 칠판 · 목인 승급 및 27인 전술 비급 도감',
        left:316, top:28, width:98, height:76,
      }),
      note,
    ].join('');
  }
  const desk = gazetteDeskView(state);
  const stipendCount = view.stipend.floors.length;
  const gazetteDraft = desk.assignments.some(a => a.article?.status === 'interviewed');
  return [
    renderMapSpot({
      act:'guild-tab', id:'ledger', active:ui.pressSub === 'ledger',
      label:'귀환 장부대', status:stipendCount ? `수당 ${stipendCount}층!` : view.route ? view.route.toName : '정산 완료',
      tone:stipendCount ? 'done' : view.route ? 'on' : '',
      title:'귀환 장부대 · 공략 수당과 귀환 장부·등반패 도장',
      left:52, top:172, width:88, height:100,
    }),
    renderMapSpot({
      act:'guild-tab', id:'gazette', active:ui.pressSub === 'gazette' || ui.pressSub === 'gazette-write',
      label:'주철 인쇄기', status:gazetteDraft ? '원고 대기!' : `제${desk.issue}호 (${desk.submitted}/3)`,
      tone:gazetteDraft ? 'done' : desk.submitted ? 'on' : '',
      title:'주철 인쇄기 · 정기 길드 회보 열람 및 취재 기고',
      left:258, top:158, width:162, height:102,
    }),
    renderMapSpot({
      act:'guild-press-sub', id:'chronicle', active:ui.pressSub === 'chronicle',
      label:'인장 · 귀환록', status:`${merit.rank.name} ${merit.score}점`,
      title:'인장 벽 · 등반패 4단계 승급 및 귀환록 도감',
      left:324, top:30, width:88, height:74,
    }),
    note,
  ].join('');
}

function renderStageFooter(state, ui, view, merit) {
  const {topTab, selectedWho} = ui;
  if (topTab === 'lounge') {
    const cast = guildLoungeCast(state);
    const chips = [
      {id:'__player__', label:state?.player?.name || '나', roleTag:'player', dressed:Boolean(playerZoneLook(state, 'guild')?.on)},
      ...cast.npcs.map(n => ({id:n.name, label:n.name, roleTag:n.roleTag, dressed:Boolean(npcZoneLook(state, n.name, 'guild'))})),
    ];
    return `<div class="guild-stage-roster" aria-label="휴게실 체류 인원">
      <div class="guild-stage-roster-head"><b>휴게실 체류 ${h(chips.length)} / ${h(cast.maxPeople)}명</b><small>지도의 인물이나 이름을 눌러 고른다</small></div>
      <div class="ds-chip-group guild-cast-chips" role="group" aria-label="휴게실 체류 인물">${chips.map(c =>
        `<button type="button" class="ds-chip ds-chip--sm guild-cast-chip" data-act="guild-person-pick" data-id="${h(c.id)}" aria-pressed="${selectedWho === c.id}" title="${h(ROLE_TAG_LABEL[c.roleTag] || '체류 중')}${c.dressed ? ' · 환복' : ''}"><span>${h(c.id === '__player__' ? `${c.label} · 나` : c.label)}</span></button>`
      ).join('')}</div>
    </div>`;
  }
  if (topTab === 'board') {
    const activeR = view.rescue.active;
    const activeE = activeExpeditionView(state);
    return `<div class="guild-stage-roster">
      <div class="guild-stage-roster-head"><b>작전실 브리핑 현황</b><small>오른쪽 공고를 누르면 담당 대장과 짝이 지도 탁자로 모여 브리핑합니다</small></div>
      <div class="guild-mini-facts">
        <span><small>구조 의뢰</small><b>${activeR ? `${h(activeR.person.name)} (${h(activeR.floorName)})` : view.rescue.pin ? '붉은 핀 대기 중' : view.rescue.enrolled ? '대기 없음' : '명부 미등록'}</b></span>
        <span><small>합동 원정</small><b>${activeE ? `「${h(activeE.title)}」` : '참여 중인 원정 없음'}</b></span>
        <span><small>주간 수매</small><b>${view.purchase.offers.length ? `${h(view.purchase.changes)} 갱신` : '첫 층 공략 후 개시'}</b></span>
      </div>
    </div>`;
  }
  if (topTab === 'training') {
    const sim = simulateGuildDummyRound(state);
    return `<div class="guild-stage-roster">
      <div class="guild-stage-roster-head"><b>파티 역할</b><small>${(() => { const empty = sim.coverage.filter(r => !r.covered).length; return empty ? `비어 있는 역할 ${empty}` : '모든 역할 배치'; })()}</small></div>
      ${dsKv({layout:'grid-2', className:'guild-role-kv', items:sim.coverage.map(r => r.covered
        ? {label:r.label, value:r.holders.join(' · ')}
        : {label:r.label, valueHTML:dsBadge({tone:'warning', label:'공석'})})})}
    </div>`;
  }
  const desk = gazetteDeskView(state);
  return `<div class="guild-stage-roster">
    <div class="guild-stage-roster-head"><b>정기 회보</b><small>등반 ${h(desk.publishDay)}일차 아침 발행</small></div>
    ${dsKv({layout:'grid-2', items:[{label:'다음 호', value:`제${desk.issue}호`}, {label:'모인 원고', value:`${desk.submitted} / 3편`}]})}
  </div>`;
}

export function renderGuildLeftColumn(state, ui, view, ctx, merit, nav, briefingKey = '') {
  const spec = GUILD_MAP_SPECS[ui.topTab] || GUILD_MAP_SPECS.lounge;
  const hall = guildHallState(state);
  const activeProps = activeGuildPropIds(state);
  const night = hall.theme === 'lantern-night';
  const grade = night ? 'night' : dioramaGrade(state);
  return `<div class="guild-left-col">
    <section class="cat-nest guild-stage-wrap" data-diorama-grade="${grade}" data-guild-outdoor="${ui.topTab === 'training' ? '1' : '0'}" aria-label="${h(spec.label || '길드 회관')}">
      <div class="cat-nest-scroll">
        <div class="guild-stage${night ? ' is-lantern-night' : ''}" data-guild-stage="${h(ui.topTab)}" data-guild-save="${h(state?.id || 'slot')}" data-selected-who="${h(ui.selectedWho)}" data-briefing-key="${h(briefingKey)}" style="background-image:url(&quot;${h(spec.bg)}&quot;)">
          ${renderStageHotspots(state, ui, view, merit, nav, hall, activeProps)}
        </div>
      </div>
    </section>
    ${renderStageFooter(state, ui, view, merit)}
  </div>`;
}

// ---------------------------------------------------------------- TAB I: 휴게실 (lounge)
function renderLoungeFocusCard(state, ui, ctx, gearTable) {
  const wdOpen = wardrobeOpen(state);
  const who = ui.selectedWho && ui.selectedWho !== '__player__' && Object.hasOwn(WARDROBE_NPC_HEADS, ui.selectedWho)
    ? ui.selectedWho
    : '';
  if (!who) {
    const mine = playerZoneLook(state, 'guild');
    const outfitLabel = mine?.on
      ? [mine.hat && !mine.hatOff ? wardrobeOutfitById.get(mine.hat)?.name : '', mine.top ? wardrobeOutfitById.get(mine.top)?.name : '', mine.bottom ? wardrobeOutfitById.get(mine.bottom)?.name : ''].filter(Boolean).join(' · ') || '의상실 맞춤 차림'
      : '기본 프로필 차림';
    const mList = wdOpen ? mannequins(state) : [];
    const titleText = state?.player?.sheet?.title || '달고 있는 칭호 없음';
    return `<section class="guild-focus-card guild-parch" data-surface="parchment" aria-label="집중 인물 카드">
      <div class="guild-focus-in">
        <div class="guild-focus-top">
          ${spriteThumb(state, '')}
          <div class="guild-focus-meta">
            <span class="guild-ph">등반자 본인 · 길드 · 원정 차림</span>
            <h3 class="guild-ptitle">${h(state?.player?.name || '등반자')}</h3>
            <p class="guild-pnote">착용 차림: <b>${h(outfitLabel)}</b>${mine?.follows ? ' (「그 외」 차림 연동 중)' : ' (길드·원정 전용 지정)'} · 칭호: ${h(titleText)}</p>
          </div>
          <div class="ds-btn-group guild-focus-actions" data-layout="hug" data-align="end">
            ${uiBtn('guild-open-wardrobe', '__player__', '의상실 거울 열기', {primary:true, disabled:!wdOpen, title:wdOpen ? '안채 의상실 거울에서 길드·원정 차림 꾸미기' : '10층 공략 후 안채 의상실이 열린다'})}
          </div>
        </div>
        ${wdOpen && mList.some(Boolean) ? `<div class="guild-mannequin-strip">
          <small>마네킹 빠른 환장</small>
          <div class="ds-btn-group guild-mannequin-chips" data-layout="hug">${mList.map((m, idx) => m
            ? uiBtn('wd-mq-apply', String(idx), `${idx + 1}. ${m.name}`, {disabled:ctx.readOnly, title:ctx.readOnly ? ctx.block : `마네킹 ${idx + 1} 장비로 즉시 갈아입기`})
            : `<span class="guild-mannequin-empty">${idx + 1}번 비어 있음</span>`
          ).join('')}</div>
        </div>` : ''}
      </div>
    </section>`;
  }

  const summary = guildNpcFocusSummary(state, who);
  const dressOk = wdOpen && npcDressable(state, who);
  const party = travellingParty(state);
  const inParty = party.includes(who);
  const admission = !inParty ? partyAdmission(state.partyMembers || [], who, state.player?.name || '', state) : null;
  const joinBlocked = ctx.readOnly ? ctx.block
    : npcOnActivity(state, who) ? '독립 활동 중에는 합류할 수 없다'
    : (!inParty && admission?.blocked) ? admission.blocked
    : '';
  const gearRow = gearTable.rows.find(r => r.name === who);

  return `<section class="guild-focus-card guild-parch" data-surface="parchment" aria-label="${h(who)} 집중 카드">
    <div class="guild-focus-in">
      <div class="guild-focus-top">
        ${spriteThumb(state, who)}
        <div class="guild-focus-meta">
          <span class="guild-ph">${h(summary?.branchName || '자유 이동')} · ${h(summary?.stage || '동료')} (신뢰 ${h(summary?.score ?? 0)}) · Lv.${h(summary?.level ?? 1)}</span>
          <h3 class="guild-ptitle">${face(who, 'guild-mini')} ${h(who)}</h3>
          <p class="guild-pnote">${h(summary?.whereLabel || '')}${summary?.why ? ` — ${h(summary.why)}` : ''}${summary?.dressedOutfitName ? ` · 길드 차림: <b>${h(summary.dressedOutfitName)}</b>` : ''}</p>
        </div>
        <div class="ds-btn-group guild-focus-actions" data-layout="hug" data-align="end">
          ${uiBtn('guild-open-wardrobe', who, '의상실 거울로 부르기', {
            disabled:!dressOk,
            title:!wdOpen ? '10층 공략 후 안채 의상실이 열린다' : !dressOk ? '신뢰 80 이상인 동료에게 옷을 맞춰 줄 수 있다' : `${who}의 길드·원정 유니폼 꾸미기`,
          })}
          ${inParty
            ? renderButton({action:'party-change', className:'ds-btn ds-btn--secondary ds-btn--sm guild-btn', attrs:`data-command="leave" data-name="${h(who)}"${ctx.readOnly || state.pendingReply ? ' disabled' : ''}`, contentHTML:'<span class="ds-btn__label">동행 해제</span>'})
            : renderButton({action:'party-change', className:'ds-btn ds-btn--primary ds-btn--sm guild-btn is-primary', attrs:`data-command="join" data-name="${h(who)}"${joinBlocked || state.pendingReply ? ` disabled title="${h(joinBlocked)}"` : ''}`, contentHTML:'<span class="ds-btn__label">동행 합류</span>'})}
        </div>
      </div>
      ${gearRow ? `<div class="guild-comp-gear-row">
        ${gearRow.slots.map(slot => `<label class="guild-gear-cell">
          <span>${h(slot.label)}</span>
          <select class="ds-select ds-select--sm" data-wd-crew="${h(who)}" data-slot="${h(slot.id)}"${ctx.readOnly || !wdOpen ? ' disabled' : ''}>
            <option value="">— 비움 —</option>
            ${slot.options.map(opt => `<option value="${h(opt.id)}"${opt.worn ? ' selected' : ''}>${h(opt.name)}${opt.holder && !opt.worn ? ` (${h(opt.holder)} 착용)` : opt.spare > 0 && !opt.worn ? ` (여분 ${opt.spare})` : ''}</option>`).join('')}
          </select>
        </label>`).join('')}
      </div>` : ''}
    </div>
  </section>`;
}

function renderLoungePartySub(state, ui, ctx, merit, gearTable) {
  const wdOpen = wardrobeOpen(state);
  const party = travellingParty(state).filter(n => n !== state?.player?.name);
  const activeProps = activeGuildPropIds(state);
  const maxBooks = activeProps.has('mannequin-rack') ? WARDROBE_LOOKBOOK_MAX : merit.rank.lookbooks;
  const books = wdOpen ? lookbooks(state, maxBooks) : [];

  return `<div class="guild-sub-pane">
    <section class="guild-box">
      <header class="guild-box-head">
        <h4>출정 편성 ${h(party.length + 1)} / ${h(MAX_PARTY_SIZE)}명</h4>
        ${wdOpen && gearTable.idleCount > 0
          ? uiBtn('wd-crew-reclaim', 'all', `비동행 장비 회수 (${gearTable.idleCount}점)`, {disabled:ctx.readOnly})
          : `<small>${gearTable.idleCount > 0 ? `비동행 동료 장비 ${gearTable.idleCount}점` : '흩어진 비동행 장비 없음'}</small>`}
      </header>
      <div class="guild-party-slots">
        <div class="guild-party-slot is-leader">
          ${spriteThumb(state, '')}
          <div><b>${h(state?.player?.name || '등반자')}</b><small>파티 대장 · 본인</small></div>
        </div>
        ${[0, 1, 2, 3].slice(0, MAX_PARTY_SIZE - 1).map(idx => {
          const member = party[idx];
          if (!member) {
            return `<div class="guild-party-slot is-empty">${dsIcon('users-plus', {size:'md'})}<span>빈 자리 ${idx + 1}</span><small>동향판에서 부르기</small></div>`;
          }
          return `<div class="guild-party-slot${ui.selectedWho === member ? ' is-selected' : ''}">
            ${face(member, 'guild-face')}
            <div>
              <button type="button" class="guild-link-btn" data-act="guild-person-pick" data-id="${h(member)}"><b>${h(member)}</b></button>
              <small>${npcZoneLook(state, member, 'guild') ? '길드·원정 유니폼 착용' : '본인 기본 복장'}</small>
            </div>
            ${renderButton({action:'party-change', className:'ds-btn ds-btn--secondary ds-btn--sm guild-btn', attrs:`data-command="leave" data-name="${h(member)}"${ctx.readOnly || state.pendingReply ? ' disabled' : ''}`, contentHTML:'<span class="ds-btn__label">해제</span>'})}
          </div>`;
        }).join('')}
      </div>
    </section>

    <section class="guild-box">
      <header class="guild-box-head">
        <h4>코디 룩북 · 파티 유니폼 일괄 환복 <em>${wdOpen ? `${books.filter(Boolean).length} / ${maxBooks}칸` : '10층 공략 후 해금'}</em></h4>
        ${wdOpen ? uiBtn('guild-uniform-reset', 'party', '파티 기본 차림 복귀', {disabled:ctx.readOnly}) : ''}
      </header>
      ${!wdOpen
        ? dsEmpty({
          iconName:'lock',
          title:'10층 공략 후 코디 룩북이 열립니다',
          description:'안채 의상실이 열리면 내 차림을 코디 도안으로 저장하고 신뢰 80 이상 파티원 전원에게 길드·원정 유니폼을 한 번에 입힐 수 있습니다.',
          className:'guild-empty-box',
        })
        : `<p class="guild-help">내 현재 「길드 · 원정」 차림을 도안 칸에 저장한 뒤, 신뢰 80 이상인 동행 파티원에게 한 번의 클릭으로 같은 제복·염색을 맞춰 입힙니다. 도안 이름칸은 수정 시 즉시 반영됩니다.${maxBooks >= WARDROBE_LOOKBOOK_MAX ? '' : ' (승급 또는 「길드 제복 진열대」 설비로 최대 8칸까지 확장)'}</p>
        <div class="guild-lookbook-grid">${books.map((slot, idx) => {
          const topName = slot?.look?.top ? (wardrobeOutfitById.get(slot.look.top)?.name || '맞춤 상의') : '';
          const hatName = slot?.look?.hat && !slot?.look?.hatOff ? (wardrobeOutfitById.get(slot.look.hat)?.name || '') : '';
          const bottomName = slot?.look?.bottom && slot.look.bottom !== slot.look.top ? (wardrobeOutfitById.get(slot.look.bottom)?.name || '') : '';
          const summaryText = slot
            ? ([hatName, topName, bottomName].filter(Boolean).join(' · ') || '기본 단품 조합')
            : '저장된 차림 없음';
          return `<div class="guild-lookbook-card${slot ? ' is-filled' : ''}" data-lookbook-slot="${idx}">
            <div class="guild-lookbook-top">
              <span class="ds-badge ds-badge--status guild-kind${slot ? ' is-named' : ''}"${slot ? ' data-tone="accent"' : ''}>${idx + 1}번 도안</span>
              <input type="text" class="ds-input ds-input--sm guild-lookbook-name" maxlength="14" data-guild-input="lookbook-name-${idx}"${slot ? ` data-lookbook-rename="${idx}"` : ''} value="${h(slot?.name || '')}" placeholder="제복 도안 ${idx + 1}" aria-label="${idx + 1}번 도안 이름"${ctx.readOnly ? ' disabled' : ''}>
              <span class="guild-lookbook-desc">${h(summaryText)}</span>
            </div>
            <div class="ds-btn-group guild-lookbook-acts" data-layout="hug" data-align="end">
              ${slot ? uiBtn('guild-lookbook-clear', String(idx), '비우기', {className:'guild-btn guild-btn-split', disabled:ctx.readOnly}) : ''}
              ${uiBtn('guild-lookbook-save', String(idx), slot ? '덮어쓰기' : '내 차림 저장', {
                disabled:ctx.readOnly,
                title:slot ? '현재 내 길드·원정 차림으로 이 도안의 복장을 덮어씁니다' : '현재 내 길드·원정 차림을 이 칸에 저장합니다',
              })}
              ${slot ? uiBtn('guild-lookbook-apply', String(idx), '파티 유니폼 입히기', {primary:true, disabled:ctx.readOnly}) : ''}
            </div>
          </div>`;
        }).join('')}</div>`}
    </section>
  </div>`;
}

function renderLoungeRadarSub(state, ui, view, ctx, merit) {
  const rows = guildRosterRadar(state);
  const hasTea = activeGuildPropIds(state).has('tea-samovar') || merit.score >= 60;
  const counts = {
    all:rows.length,
    here:rows.filter(r => r.inParty || r.invited || r.atHere).length,
    train:rows.filter(r => r.trainingReady).length,
    invite:rows.filter(r => !r.inParty && !r.busy && !r.invited && r.score >= 60).length,
  };
  const q = ui.radarQuery.toLowerCase();
  const filtered = rows.filter(r => {
    if (ui.radarFilter === 'here' && !(r.inParty || r.invited || r.atHere)) return false;
    if (ui.radarFilter === 'train' && !r.trainingReady) return false;
    if (ui.radarFilter === 'invite' && !(!r.inParty && !r.busy && !r.invited && r.score >= 60)) return false;
    if (q) {
      const hay = `${r.name} ${r.whereLabel || ''} ${r.stage || ''} ${r.dressedOutfitName || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const totalPages = Math.max(1, Math.ceil(filtered.length / RADAR_PAGE_SIZE));
  const page = Math.min(ui.radarPage, totalPages - 1);
  const paged = filtered.slice(page * RADAR_PAGE_SIZE, (page + 1) * RADAR_PAGE_SIZE);

  return `<div class="guild-sub-pane">
    <div class="guild-filter-bar">
      <div class="ds-chip-group" role="group" aria-label="동료 동향 필터">
        ${RADAR_FILTERS.map(([id, label]) =>
          `<button type="button" class="ds-chip" data-act="guild-radar-filter" data-id="${id}" aria-pressed="${ui.radarFilter === id}"><span>${h(label)}</span><span class="ds-badge ds-badge--count" data-tone="neutral">${h(counts[id] ?? 0)}</span></button>`
        ).join('')}
      </div>
      <label class="guild-search-box">
        ${dsIcon('search', {size:'xs'})}
        <input type="search" class="ds-input ds-input--sm guild-radar-search" data-guild-input="radar-query" data-guild-radar-search value="${h(ui.radarQuery)}" placeholder="동료·거처 검색" aria-label="동료 동향 검색">
      </label>
    </div>
    <div class="guild-radar-meta">
      <span>이름을 누르면 지도 아래 카드에서 장비·환복·동행을 다룹니다</span>
      <span class="guild-filter-note">다과 초대 ${hasTea ? `가능 (하루 ${merit.rank.invites}명 · 신뢰 60+)` : '은패 또는 차주전자 설비 필요'}</span>
    </div>
    <div class="guild-radar-list">
      ${paged.length ? paged.map(r => {
        const isSel = ui.selectedWho === r.name;
        const canInvite = !ctx.readOnly && hasTea && !r.inParty && !r.busy && !r.invited && r.score >= 60;
        const inviteWhy = ctx.readOnly ? ctx.block
          : !hasTea ? '은패 승급 또는 황동 대형 차주전자 설비가 필요합니다'
          : r.score < 60 ? `신뢰 60 이상 필요 (현재 ${r.score})`
          : r.inParty ? '이미 동행 중입니다'
          : r.invited ? '오늘 이미 휴게실에 초대했습니다'
          : r.busy ? '독립 활동 중입니다' : '';
        return `<div class="guild-radar-card${isSel ? ' is-selected' : ''}${r.inParty ? ' is-party' : r.atHere || r.invited ? ' is-here' : ''}">
          <button type="button" class="guild-radar-who" data-act="guild-person-pick" data-id="${h(r.name)}" aria-pressed="${isSel}">
            ${face(r.name, 'guild-face')}
            <div>
              <b>${h(r.name)} <small>Lv.${h(r.level)} · 숙련 ${h(r.mastery)}</small></b>
              <span>${h(r.whereLabel)} · 신뢰 ${h(r.score)} (${h(r.stage)})</span>
            </div>
          </button>
          <div class="guild-radar-tags">
            ${r.trainingReady ? '<span class="ds-badge ds-badge--status guild-kind is-named" data-tone="accent">수련 가능</span>' : `<span class="ds-badge ds-badge--status guild-kind">사건 ${h(r.trainingCount)}/${h(r.trainingRequired)}</span>`}
            ${r.dressedOutfitName ? `<span class="ds-badge ds-badge--status guild-kind is-status" data-tone="success">${h(r.dressedOutfitName)}</span>` : ''}
          </div>
          <div class="ds-btn-group guild-radar-acts" data-layout="hug" data-align="end">
            ${uiBtn('guild-open-mail', r.name, '편지')}
            ${fieldBtn('guild-invite', r.name, view.revision, r.invited ? '초대됨' : '다과 초대', {className:r.invited ? 'guild-btn' : 'guild-btn is-primary', disabled:!canInvite, title:inviteWhy})}
          </div>
        </div>`;
      }).join('') : dsEmpty({
        iconName:'users',
        title:'조건에 맞는 동료가 없습니다',
        description:'다른 동향 필터를 선택하거나 검색어를 지워 보세요.',
        className:'guild-empty-box',
      })}
    </div>
    ${dsPagination({
      current:page,
      total:totalPages,
      label:'동료 동향판',
      action:'guild-radar-page',
      dataPrefix:'radar-page',
      className:'guild-pager',
    })}
  </div>`;
}

function defaultPhotoState(state, uiPhoto) {
  if (uiPhoto && Array.isArray(uiPhoto.actors) && uiPhoto.actors.length) return uiPhoto;
  const cast = guildLoungeCast(state);
  const picks = ['', ...cast.npcs.slice(0, 3).map(n => n.name)];
  const xs = [228, 276, 324, 372];
  return {
    backdrop:'guild-lounge',
    title:'출정 전날의 휴게실',
    slot:0,
    actors:picks.map((who, i) => ({who, x:xs[i] || 276, y:232 + (i % 2) * 14, dir:0, anim:'idle', frame:0})),
  };
}

function renderLoungeStudioSub(state, ui, view, ctx, merit) {
  const props = guildHallPropsView(state);
  const codex = guildClubCodexView(state);
  const hall = guildHallState(state);
  const currentTitle = state?.player?.sheet?.title || '';
  const photo = defaultPhotoState(state, ui.photo);
  const backdrop = SNAPSHOT_BACKDROPS.find(b => b.id === photo.backdrop) || SNAPSHOT_BACKDROPS[0];
  const castNames = Object.keys(WARDROBE_NPC_HEADS);
  const frames = hall.frames || [];
  const activeIdx = Math.max(0, Math.min(photo.actors.length - 1, ui.photoActorIdx | 0));
  const activeActor = photo.actors[activeIdx] || photo.actors[0];
  const playerName = state?.player?.name || '나';

  return `<div class="guild-sub-pane">
    <section class="guild-box">
      <header class="guild-box-head">
        <h4>휴게실 설비 · 기념품 (${props.filter(p => p.owned).length}/${props.length})</h4>
        <div class="ds-btn-group" data-layout="hug">
          ${merit.rank.id === 'bell'
            ? fieldBtn('guild-hall-theme', 'theme', view.revision, hall.theme === 'lantern-night' ? '낮 조명으로' : '밤 등불 켜기', {
              choice:hall.theme === 'lantern-night' ? 'day' : 'lantern-night',
              disabled:ctx.readOnly,
            }) : ''}
          ${merit.rank.id === 'bell'
            ? fieldBtn('guild-title-wear', 'bell', view.revision, currentTitle === GUILD_BELL_TITLE ? '종루 칭호 내리기' : `칭호 「${GUILD_BELL_TITLE}」`, {disabled:ctx.readOnly})
            : ''}
          ${codex.titleUnlocked
            ? fieldBtn('guild-title-wear', 'club', view.revision, currentTitle === GUILD_CLUB_TITLE ? '터줏대감 칭호 내리기' : `칭호 「${GUILD_CLUB_TITLE}」`, {disabled:ctx.readOnly})
            : ''}
        </div>
      </header>
      <div class="guild-props-grid">
        ${props.map(p => `<div class="guild-prop-card${p.active ? ' is-active' : ''}">
          <div class="guild-prop-top">
            <b>${h(p.name)}</b>
            <span class="ds-badge ds-badge--status guild-kind${p.owned ? ' is-status' : ''}"${p.owned ? ' data-tone="success"' : ''}>${p.owned ? (p.active ? '배치 중' : '보관 중') : p.cost ? formatCompactMoney(p.cost) : '업적 해금'}</span>
          </div>
          <p>${h(p.desc)}</p>
          <div class="guild-prop-foot">
            <small>${h(p.tag || '')}${p.reqLabel && !p.owned ? ` · ${h(p.reqLabel)}` : ''}</small>
            ${p.owned
              ? fieldBtn('guild-prop-toggle', p.id, view.revision, p.active ? '치우기' : '배치하기', {disabled:ctx.readOnly})
              : p.cost > 0
                ? fieldBtn('guild-prop-buy', p.id, view.revision, '들여놓기', {className:'guild-btn is-primary', disabled:!p.canBuy, title:p.blockReason})
                : `<span class="ds-badge ds-badge--status guild-kind">${h(p.reqLabel)}</span>`}
          </div>
        </div>`).join('')}
      </div>
    </section>

    <section class="guild-box">
      <header class="guild-box-head">
        <h4>6대 소모임 드레스코드 · 만담 도감</h4>
        <small>분과 달성 ${h(codex.unlockedCount)}/${h(codex.totalClubs)} (${GUILD_CLUB_TITLE_AT}곳 달성 시 칭호) · 2인 조우 ${h(codex.pairUnlockedCount)}/${h(codex.totalPairs)}</small>
      </header>
      <div class="guild-clubs-grid">
        ${codex.clubs.map(club => `<div class="guild-club-card${club.unlocked ? ' is-done' : club.readyNow ? ' is-ready' : ''}">
          <div class="guild-prop-top">
            <b>${h(club.name)}</b>
            <span class="ds-badge ds-badge--status guild-kind${club.unlocked ? ' is-status' : club.readyNow ? ' is-named' : ''}"${club.unlocked ? ' data-tone="success"' : club.readyNow ? ' data-tone="accent"' : ''}>${club.unlocked ? '수록 완료' : club.readyNow ? '회합 성사!' : '조건 대기'}</span>
          </div>
          <small class="guild-club-meta">단원: ${h(club.members.join(' · '))} | 복장: ${h(club.dressHint)}</small>
          ${club.unlocked
            ? `<div class="guild-club-lines">${club.lines.map(line => `<p>${Array.isArray(line) ? `<b>${h(line[0])}</b> "${h(line[1])}"` : h(line)}</p>`).join('')}</div>`
            : `<p class="guild-help">단원 2인 이상(또는 단원 1인+나)이 해당 복장으로 휴게실에 모이면 특별한 회합 만담이 열립니다.</p>`}
          ${!club.unlocked ? `<div class="guild-prop-foot">
            <small>${club.matchingMembers.length ? `현재 착용 체류: ${h(club.matchingMembers.join('·'))}` : '현재 복장 일치 단원 없음'}</small>
            ${fieldBtn('guild-club-claim', club.id, view.revision, '회합 만담 수록', {className:'guild-btn is-primary', disabled:!club.readyNow || ctx.readOnly})}
          </div>` : ''}
        </div>`).join('')}
      </div>
    </section>

    <section class="guild-box" data-guild-photo-studio>
      <header class="guild-box-head">
        <h4>길드 기념 스냅샷 사진관 · 벽 액자 (${frames.filter(Boolean).length}/${merit.rank.frames}점)</h4>
        <div class="ds-btn-group" data-layout="hug" data-align="end">
          ${uiBtn('guild-photo-add', 'actor', '인물 추가', {icon:'plus', disabled:photo.actors.length >= 5})}
          ${uiBtn('guild-photo-export', 'png', '도트 화폭 저장', {icon:'download', primary:true})}
        </div>
      </header>
      <div class="guild-photo-controls">
        <label><span>배경</span><select class="ds-select ds-select--sm" data-guild-photo-field="backdrop">${SNAPSHOT_BACKDROPS.map(b =>
          `<option value="${h(b.id)}"${b.id === backdrop.id ? ' selected' : ''}>${h(b.label)}</option>`
        ).join('')}</select></label>
        <label><span>화폭 제목</span><input type="text" class="ds-input ds-input--sm" maxlength="${GUILD_FRAME_TITLE_MAX}" data-guild-input="photo-title" data-guild-photo-field="title" value="${h(photo.title || '')}" placeholder="기념 스냅샷 제목"></label>
        <label><span>벽 액자 자리</span><select class="ds-select ds-select--sm" data-guild-photo-field="slot">${Array.from({length:merit.rank.frames}, (_, idx) =>
          `<option value="${idx}"${Number(photo.slot || 0) === idx ? ' selected' : ''}>${idx + 1}번 액자${frames[idx] ? ` (「${frames[idx].title}」)` : ' (비어 있음)'}</option>`
        ).join('')}</select></label>
      </div>
      <div class="guild-photo-preview-wrap">
        <div class="guild-photo-stage-scroll">
          <div class="guild-photo-preview" data-guild-photo-canvas data-active-actor="${activeIdx}" style="background-image:url(&quot;${h(backdrop.src)}&quot;)" title="바닥을 클릭하면 선택한 인물이 해당 위치로 이동합니다">
            ${photo.actors.map((a, idx) => {
              const ax = Math.round(a.x || 276);
              const ay = Math.round(a.y || 224);
              const actorLabel = a.who || playerName;
              const isSel = idx === activeIdx;
              return `<button type="button" class="guild-photo-actor${isSel ? ' is-selected' : ''}" data-act="guild-photo-select" data-id="${idx}" data-photo-actor-node="${idx}" aria-pressed="${isSel}" aria-label="${idx + 1}번 인물 ${h(actorLabel)}" style="left:${ax - 48}px;top:${ay - 80}px;z-index:${ay}">${photoSpriteFull(state, a.who, {dir:a.dir, anim:a.anim})}</button>`;
            }).join('')}
            <span class="cat-nest-note" aria-hidden="true">인물 선택 후 바닥 클릭 배치</span>
          </div>
        </div>
        <div class="guild-photo-bar">
          <div class="ds-chip-group" role="group" aria-label="출연 인물 선택">
            ${photo.actors.map((a, idx) => {
              const label = `${idx + 1}. ${a.who || playerName}`;
              return `<button type="button" class="ds-chip ds-chip--sm" data-act="guild-photo-select" data-id="${idx}" aria-pressed="${idx === activeIdx}"><span>${h(label)}</span></button>`;
            }).join('')}
          </div>
          <small class="guild-photo-hint">1:1 정배율(552×336) 미리보기</small>
        </div>
        ${activeActor ? `<div class="guild-photo-inspector" data-photo-idx="${activeIdx}">
          <div class="guild-photo-inspector-grid">
            <label><span>출연 인물</span>
              <select class="ds-select ds-select--sm" data-guild-photo-actor="${activeIdx}" data-prop="who">
                <option value=""${activeActor.who === '' ? ' selected' : ''}>${h(playerName)} (본인)</option>
                ${castNames.map(n => `<option value="${h(n)}"${activeActor.who === n ? ' selected' : ''}>${h(n)}</option>`).join('')}
              </select>
            </label>
            <label><span>바라보는 방향</span>
              <select class="ds-select ds-select--sm" data-guild-photo-actor="${activeIdx}" data-prop="dir">
                ${DIR_LABELS.map((lbl, d) => `<option value="${d}"${(activeActor.dir | 0) === d ? ' selected' : ''}>${lbl}</option>`).join('')}
              </select>
            </label>
            <label><span>동작 · 자세</span>
              <select class="ds-select ds-select--sm" data-guild-photo-actor="${activeIdx}" data-prop="anim">
                ${ANIM_LABELS.map(([id, lbl]) => `<option value="${id}"${activeActor.anim === id ? ' selected' : ''}>${lbl}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="guild-photo-inspector-xy">
            <label class="guild-photo-xy"><span>가로 X</span><input type="number" class="ds-input ds-input--sm" min="40" max="512" step="4" data-guild-input="photo-x-${activeIdx}" data-guild-photo-actor="${activeIdx}" data-prop="x" value="${h(activeActor.x || 276)}"></label>
            <label class="guild-photo-xy"><span>세로 Y</span><input type="number" class="ds-input ds-input--sm" min="132" max="308" step="4" data-guild-input="photo-y-${activeIdx}" data-guild-photo-actor="${activeIdx}" data-prop="y" value="${h(activeActor.y || 224)}"></label>
            ${photo.actors.length > 1 ? uiBtn('guild-photo-remove', String(activeIdx), '선택 인물 빼기', {icon:'trash', className:'guild-btn guild-photo-del'}) : ''}
          </div>
        </div>` : ''}
      </div>
      <div class="ds-btn-group guild-photo-foot" data-layout="equal" style="--ds-btn-cols:${frames[Number(photo.slot || 0)] ? 2 : 1}">
        ${frames[Number(photo.slot || 0)] ? fieldBtn('guild-frame-clear', String(photo.slot || 0), view.revision, '이 액자 내리기', {disabled:ctx.readOnly}) : ''}
        ${uiBtn('guild-frame-commit', String(photo.slot || 0), `${Number(photo.slot || 0) + 1}번 벽 액자에 걸기`, {primary:true, disabled:ctx.readOnly})}
      </div>
    </section>
  </div>`;
}

export function renderLoungeRightColumn(state, ui, view, ctx, merit) {
  const gearTable = companionGearTable(state);
  const subTabs = `<nav class="ds-tabs ds-tabs--panel guild-sub-tabs" data-layout="fixed" role="tablist" aria-label="휴게실 세부 갈피">${LOUNGE_SUBS.map(([id, label]) => {
    const sel = ui.loungeSub === id;
    return `<button type="button" id="guild-sub-tab-${id}" aria-controls="guild-sub-panel" class="ds-tab" role="tab" data-act="guild-lounge-sub" data-id="${id}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}"><span class="ds-tab__label">${h(label)}</span></button>`;
  }).join('')}</nav>`;
  const pane = ui.loungeSub === 'radar' ? renderLoungeRadarSub(state, ui, view, ctx, merit)
    : ui.loungeSub === 'studio' ? renderLoungeStudioSub(state, ui, view, ctx, merit)
    : renderLoungePartySub(state, ui, ctx, merit, gearTable);
  const loungeSel = ui.loungeSub === 'radar' || ui.loungeSub === 'studio' ? ui.loungeSub : 'party';
  return `<div class="guild-right-col">${renderLoungeFocusCard(state, ui, ctx, gearTable)}${subTabs}<div class="guild-right-scroll" role="tabpanel" id="guild-sub-panel" aria-labelledby="guild-sub-tab-${loungeSel}">${pane}</div></div>`;
}

// ---------------------------------------------------------------- TAB III: 훈련장 (training)
function renderTrainingFocusCard(sim) {
  const basePct = sim.totalDamage > 0 ? Math.round(sim.baseDamage / sim.totalDamage * 100) : 100;
  return `<section class="ds-card guild-focus-card guild-parch" data-surface="parchment" aria-label="목인 1합 모의전 결과">
    <header class="ds-card__header"><span class="ds-card__kicker">목인 모의전 · ${h(sim.dummy.tier.name)}</span><h3 class="ds-card__title">1라운드 예상 합산 화력</h3></header>
    <div class="ds-card__body guild-sim-hero">
      <p class="guild-sim-total"><b class="ds-num">${h(sim.totalDamage)}</b><span>기본 ${h(sim.baseDamage)}${sim.comboDamage ? ` + 시너지 ${h(sim.comboDamage)} (+${h(sim.synergyPct)}%)` : ''}</span></p>
      <div class="guild-sim-split" aria-hidden="true"><i style="width:${basePct}%"></i><i class="is-combo" style="width:${100 - basePct}%"></i></div>
      ${dsKv({layout:'grid-2', items:[{label:'예상 보호 · 회복', value:String(sim.totalSupport || 0)}, {label:'합동 성립', value:`${sim.activeCombos.length}종`}]})}
    </div>
    <footer class="ds-card__footer"><div class="ds-btn-group" data-layout="hug" data-align="end">${uiBtn('guild-dummy-demo', 'run', '목인 1합 시연', {icon:'target', primary:true, size:'md'})}</div></footer>
  </section>`;
}

// 회보실 인스펙터: 등반패 승급 (귀환록의 등급 카드와 같은 데이터를 요약해 한곳에서 본다)
function renderPressInspector(state, merit) {
  const desk = gazetteDeskView(state);
  const b = merit.breakdown;
  const next = merit.nextRank;
  return `<section class="ds-card guild-focus-card guild-parch" data-surface="parchment" aria-label="등반패 승급">
    <header class="ds-card__header"><span class="ds-card__kicker">등반패 승급 · 다음 회보 제${h(desk.issue)}호 (원고 ${h(desk.submitted)}/3편)</span><h3 class="ds-card__title">${h(merit.rank.name)} · ${h(merit.score)}점</h3></header>
    <div class="ds-card__body">
      <div class="guild-rank-head"><span>${next ? `${h(next.name)}까지` : '최고 등급'}</span><b class="ds-num">${h(merit.score)}${next ? ` / ${h(next.minScore)}점` : '점'}</b></div>
      ${dsProgress({percent:merit.progressPct, label:'등반패 승급 진행', size:'sm'})}
      ${dsKv({layout:'grid-2', items:[
        {label:'지부 도장', value:`${b.stamps}곳`}, {label:'구조 완수', value:`${b.rescues}건`},
        {label:'원정', value:`${b.expeditions}편`}, {label:'회보 기고', value:`${b.articles}편`},
      ]})}
      ${next ? `<p class="guild-pnote">${h(next.name)} 해금 · ${h(next.perk)}</p>` : ''}
    </div>
    <footer class="ds-card__footer"><div class="ds-btn-group" data-layout="hug">${renderButton({action:'guild-press-sub', className:'ds-btn ds-btn--secondary ds-btn--sm guild-btn', attrs:'data-id="chronicle"', contentHTML:`<span class="ds-btn__label">등급표 · 귀환록</span>${dsIcon('chevron-right', {size:'xs'})}`})}</div></footer>
  </section>`;
}

export function renderTrainingRightColumn(state, ui) {
  const sim = simulateGuildDummyRound(state);
  const subTabs = `<nav class="ds-tabs ds-tabs--panel guild-sub-tabs" data-layout="fixed" role="tablist" aria-label="훈련장 세부 갈피">${TRAINING_SUBS.map(([id, label]) => {
    const sel = ui.trainingSub === id;
    return `<button type="button" id="guild-sub-tab-${id}" aria-controls="guild-sub-panel" class="ds-tab" role="tab" data-act="guild-training-sub" data-id="${id}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}"><span class="ds-tab__label">${h(label)}</span></button>`;
  }).join('')}</nav>`;

  let pane = '';
  if (ui.trainingSub === 'sim') {
    pane = `<div class="guild-sub-pane">
      <section class="guild-box">
        <header class="guild-box-head"><h4>출정 파티 1합 타격</h4><small>편성 ${h(sim.lineup.length)}인 · ${h(sim.dummy.tier.name)} 기준</small></header>
        <div class="guild-sim-cards">
          ${(() => { const top = Math.max(1, ...sim.lineup.map(r => r.finalDamage)); return sim.lineup.map(row => `<div class="guild-sim-card">
            <span class="guild-sim-who">${row.isPlayer ? dsIcon('crown', {size:'xs'}) : face(row.name, 'guild-mini')} <b>${h(row.name)}</b> <small>Lv.${h(row.level)} · ${h(row.roleLabel)} · ${h(row.skillName)}</small></span>
            ${dsProgress({value:row.finalDamage, max:top, size:'sm', className:'guild-sim-bar'})}
            <b class="guild-sim-val ds-num">피해 ${h(row.finalDamage)}${row.support ? ` · 보조 +${h(row.support)}` : ''}</b>
          </div>`).join(''); })()}
        </div>
      </section>


      <section class="guild-box">
        <header class="guild-box-head"><h4>합동 기술(콤보) 발동 점검</h4><small>현재 파티 성립 ${h(sim.activeCombos.length)}종</small></header>
        <div class="guild-combo-list">
          ${sim.activeCombos.map(c => `<div class="guild-prop-card is-active">
            <div class="guild-prop-top"><b>✦ ${h(c.name)}</b><span class="ds-badge ds-badge--status guild-kind is-named" data-tone="accent">발동 가능 · ${h(c.pair.join(' + '))}</span></div>
            <p>${h(c.text)}</p>
          </div>`).join('')}
          ${sim.nearCombos.map(c => `<div class="guild-prop-card">
            <div class="guild-prop-top"><b>${h(c.name)}</b>${dsBadge({tone:'warning', icon:'alert-triangle', label:`${c.missing.join(' · ')} 동행 필요`})}</div>
            <p>${h(c.text)} (${h(c.pair.join(' + '))})</p>
          </div>`).join('')}
          ${!sim.activeCombos.length && !sim.nearCombos.length
            ? dsEmpty({
              iconName:'spark',
              title:'분석할 합동 기술 조합이 없습니다',
              description:'휴게실에서 동행 동료를 편성하면 발동 가능한 합동 기술과 후보 조합을 분석해 보여 줍니다.',
              className:'guild-empty-box',
            })
            : ''}
        </div>
      </section>
    </div>`;
  } else if (ui.trainingSub === 'growth') {
    const party = travellingParty(state).filter(n => n !== state?.player?.name && Object.hasOwn(WARDROBE_NPC_HEADS, n));
    const readyOthers = Object.keys(WARDROBE_NPC_HEADS).filter(n => !party.includes(n) && npcTrainingRequirements(state, n).ready.ready);
    const targets = [...party, ...readyOthers];
    const actions = npcGrowthActions(state).filter(a => a.npcActivity?.kind === 'training');

    pane = `<div class="guild-sub-pane">
      <section class="guild-box">
        <header class="guild-box-head"><h4>동행 및 수련 준비 동료 (${h(targets.length)}인)</h4><small>사건 요건 충족 시 현장에서 바로 수련을 시작할 수 있습니다</small></header>
        <div class="guild-radar-list">
          ${targets.length ? targets.map(name => {
            const prog = npcProgress(state, name);
            const {ready, profile, requirements} = npcTrainingRequirements(state, name);
            const eff = npcEffectiveStats(state, name);
            const act = npcActivityContext(state, name);
            const myActs = actions.filter(a => a.people.includes(name));
            const statKv = dsKv({
              layout:'grid-3',
              className:'guild-stat-kv',
              items:[
                {label:'근력', value:String(eff.stats.STR)},
                {label:'민첩', value:String(eff.stats.DEX)},
                {label:'지능', value:String(eff.stats.INT)},
                {label:'지혜', value:String(eff.stats.WIS)},
                {label:'체력', value:String(eff.stats.VIT)},
                {label:'상태', value:act.current ? `${act.current.goal} (${act.current.remainingMinutes}분)` : (party.includes(name) ? '동행 중' : '대기 중')},
              ],
            });
            return `<div class="guild-prop-card${ready.ready ? ' is-active' : ''}">
              <div class="guild-prop-top">
                <span>${face(name, 'guild-mini')} <b>${h(name)}</b> <small>Lv.${h(prog?.level || 1)} · 숙련 ${h(prog?.mastery || 0)}회</small></span>
                <span class="ds-badge ds-badge--status guild-kind${ready.ready ? ' is-named' : ''}"${ready.ready ? ' data-tone="accent"' : ''}>${ready.ready ? '수련 조건 충족' : `관련 사건 ${h(Math.min(ready.count, ready.required))}/${h(ready.required)}`}</span>
              </div>
              <p>${h(profile.trainingLabel)} · 성장 방향: ${h(profile.growthType)}</p>
              ${statKv}
              ${requirements.length ? `<small class="guild-help">${h(requirements.join(' · '))}</small>` : ''}
              ${myActs.length ? `<div class="ds-btn-group" data-layout="hug">${myActs.map(a =>
                actionButton(a.label, 'discover-city', '', 'ds-btn ds-btn--primary ds-btn--sm guild-btn is-primary', `data-id="${h(a.id)}" data-turn="${h(state.turn)}"${state.pendingReply ? ' disabled' : ''}`)
              ).join('')}</div>` : ''}
            </div>`;
          }).join('') : dsEmpty({
            iconName:'sword',
            title:'동행 중이거나 수련 조건을 채운 동료가 없습니다',
            description:'휴게실에서 동료를 파티에 합류시키거나 함께 사건을 겪어 수련 조건을 채워 보세요.',
            className:'guild-empty-box',
          })}
        </div>
      </section>
    </div>`;
  } else {
    const dummy = currentDummyTier(state);
    const castNames = Object.keys(WARDROBE_NPC_HEADS);
    const roleEntries = Object.entries(COMPANION_ROLES);
    const roleCounts = {all:castNames.length};
    for (const [roleId] of roleEntries) {
      roleCounts[roleId] = castNames.filter(n => COMPANION_KITS[n]?.role === roleId).length;
    }
    const activeRole = ui.codexRole !== 'all' && Object.hasOwn(COMPANION_ROLES, ui.codexRole) ? ui.codexRole : 'all';
    const filteredNames = activeRole === 'all' ? castNames : castNames.filter(n => COMPANION_KITS[n]?.role === activeRole);
    const totalPages = Math.max(1, Math.ceil(filteredNames.length / CODEX_PAGE_SIZE));
    const page = Math.min(ui.codexPage, totalPages - 1);
    const pagedNames = filteredNames.slice(page * CODEX_PAGE_SIZE, (page + 1) * CODEX_PAGE_SIZE);

    pane = `<div class="guild-sub-pane">
      <section class="guild-box">
        <header class="guild-box-head"><h4>연무장 목인 승급 단계</h4><small>27인 동료 누적 수련 숙련 합계: ${h(dummy.mastery)}회</small></header>
        <div class="guild-tier-grid">
          ${DUMMY_TIERS.map(t => `<div class="guild-prop-card${t.id === dummy.tier.id ? ' is-active' : ''}">
            <div class="guild-prop-top"><b>${h(t.name)}</b><span class="ds-badge ds-badge--status guild-kind${dummy.mastery >= t.minMastery ? ' is-status' : ''}"${dummy.mastery >= t.minMastery ? ' data-tone="success"' : ''}>${dummy.mastery >= t.minMastery ? '개방됨' : `숙련 ${t.minMastery}회`}</span></div>
            <p>${h(t.note)}</p>
          </div>`).join('')}
        </div>
      </section>
      <section class="guild-box">
        <header class="guild-box-head"><h4>27인 동료 전술 비급 · 고유 기술 도감</h4><small>합동 기술 총 ${COMBO_SKILLS.length}종 수록</small></header>
        <div class="ds-chip-group guild-filter-bar" role="group" aria-label="전술 역할 필터">
          <button type="button" class="ds-chip ds-chip--sm" data-act="guild-codex-role" data-id="all" aria-pressed="${activeRole === 'all'}"><span>전체</span><span class="ds-badge ds-badge--count" data-tone="neutral">${h(roleCounts.all)}</span></button>
          ${roleEntries.map(([roleId, spec]) =>
            `<button type="button" class="ds-chip ds-chip--sm" data-act="guild-codex-role" data-id="${h(roleId)}" aria-pressed="${activeRole === roleId}"><span>${h(spec.label)}</span><span class="ds-badge ds-badge--count" data-tone="neutral">${h(roleCounts[roleId] ?? 0)}</span></button>`
          ).join('')}
        </div>
        <div class="guild-radar-list">
          ${pagedNames.map(name => {
            const kit = COMPANION_KITS[name];
            const roleLabel = COMPANION_ROLES[kit?.role]?.label || '전술';
            const prog = npcProgress(state, name);
            const skills = [kit?.roleSkill?.name, kit?.ability?.name].filter(Boolean).join(' · ');
            return `<div class="guild-radar-card">
              <div class="guild-radar-who is-static">${face(name, 'guild-face')}<div><b>${h(name)} <small>Lv.${h(prog?.level || 1)} · 숙련 ${h(prog?.mastery || 0)}</small></b><span>${h(skills || '기본 전술')} — ${h(kit?.ability?.text || kit?.roleSkill?.text || '현장 지원')}</span></div></div>
              <span class="ds-badge ds-badge--status guild-kind">${h(roleLabel)}</span>
              ${uiBtn('guild-person-jump', name, '정비', {title:`휴게실에서 ${name}의 장비·동행 살펴보기`})}
            </div>`;
          }).join('')}
        </div>
        ${dsPagination({
          current:page,
          total:totalPages,
          label:'전술 비급 도감',
          action:'guild-codex-page',
          dataPrefix:'codex-page',
          className:'guild-pager',
        })}
      </section>
    </div>`;
  }

  const trainingSel = ui.trainingSub === 'sim' || ui.trainingSub === 'growth' ? ui.trainingSub : 'codex';
  return `<div class="guild-right-col">${renderTrainingFocusCard(sim)}${subTabs}<div class="guild-right-scroll" role="tabpanel" id="guild-sub-panel" aria-labelledby="guild-sub-tab-${trainingSel}">${pane}</div></div>`;
}

// ---------------------------------------------------------------- TAB IV: 회보실 > 귀환록 · 승급 (chronicle)
export function renderPressChroniclePane(state, view, merit) {
  const notes = pairNotes(state);
  const b = merit.breakdown;
  return `<div class="guild-sub-pane">
    <section class="guild-box">
      <header class="guild-box-head"><h4>등반패 4단계 승급 · 길드 공적 (${h(merit.score)}점)</h4><small>전투 능력치 인플레 없이 회관 정원·액자·다과 초대·조명 특전이 열립니다</small></header>
      <div class="guild-mini-facts">
        <span><small>지부 도장</small><b>${h(b.stamps)}곳 (${h(b.stamps * 15)}점)</b></span>
        <span><small>구조 완수</small><b>${h(b.rescues)}건 (${h(b.rescues * 20)}점)</b></span>
        <span><small>합동·해외 원정</small><b>${h(b.expeditions)}편 (${h(b.expeditions * 20)}점)</b></span>
        <span><small>회보 기고</small><b>${h(b.articles)}편 (${h(b.articles * 10)}점)</b></span>
      </div>
      <div class="guild-tier-grid">
        ${GUILD_PASS_RANKS.map(r => `<div class="guild-prop-card${r.id === merit.rank.id ? ' is-active' : ''}">
          <div class="guild-prop-top"><b>${h(r.name)}</b><span class="ds-badge ds-badge--status guild-kind${merit.score >= r.minScore ? ' is-status' : ''}"${merit.score >= r.minScore ? ' data-tone="success"' : ''}>${merit.score >= r.minScore ? (r.id === merit.rank.id ? '현재 등급' : '달성') : `공적 ${r.minScore}점`}</span></div>
          <p>${h(r.perk)} · 휴게실 최대 ${r.maxLounge}인 · 벽 액자 ${r.frames}점</p>
        </div>`).join('')}
      </div>
    </section>

    <section class="guild-box">
      <header class="guild-box-head"><h4>합동 원정 사이 기록 도감 (${h(notes.length)}편)</h4><small>함께 원정을 마친 두 동료의 인연 기록</small></header>
      ${notes.length
        ? `<ul class="guild-lines is-dark">${notes.map(n => `<li><span>${h(typeof n === 'string' ? n : n?.line || '')}</span></li>`).join('')}</ul>`
        : dsEmpty({
          iconName:'bookmarks',
          title:'아직 남긴 합동 원정 사이 기록이 없습니다',
          description:'게시판의 이야기 공고·해외 원정을 완수하면 두 동료의 인연이 이곳에 영구 수록됩니다.',
          className:'guild-empty-box',
        })}
    </section>

    <section class="guild-box">
      <header class="guild-box-head"><h4>구조 인연 기록 · 돌아온 사람들 (${h(view.saved.length)}명)</h4><small>구조 짝 ${h(view.pairs.length)}명</small></header>
      ${view.saved.length || view.pairs.length
        ? `${view.saved.length ? `<ul class="guild-lines is-dark">${view.saved.map(entry => `<li><span><b>${h(entry.name)}</b></span><small>${h(entry.floor)}층 · ${h(entry.kind)} · 짝: ${h(entry.partner)}${entry.named ? ' · 이름 있는 의뢰' : entry.greeted ? ' · 고향 인사 완료' : ` · ${h(entry.origin)}에서 인사 예정`}</small></li>`).join('')}</ul>` : ''}
           ${view.pairs.length ? `<div class="guild-pair-chips">${view.pairs.map(pair => `<span class="guild-pair-chip">${face(pair.name, 'guild-mini')}<span><b>${h(pair.name)}</b><small>처음 짝 · ${h(pair.floor)}층 ${h(pair.kindName)}</small></span></span>`).join('')}</div>` : ''}`
        : dsEmpty({
          iconName:'compass',
          title:'아직 구조 의뢰로 데려온 이름이 없습니다',
          description:'10층 이상 공략 후 장부에서 구조 명부에 이름을 올리면 붉은 핀 의뢰를 맡을 수 있습니다.',
          className:'guild-empty-box',
        })}
    </section>
  </div>`;
}

// ---------------------------------------------------------------- 전체 4탭 창 조립
export function renderGuildHallShell(state, rawOptions, helpers) {
  const ui = normalizeGuildUiOptions(rawOptions);
  const view = helpers.view;
  const ctx = effectiveGuildContext(state);
  const merit = guildMeritView(state);
  const nav = guildNavSummary(state);

  // L2 모달 최상단 탭 바 (.ds-tabs--panel): 디자인 시스템 §4-1에 따라 로마숫자는 금지한다(좌측 D-3 레일 메뉴에서만 사용).
  const topTabs = `<nav class="ds-tabs ds-tabs--panel scene-tabs guild-tabs" data-layout="fixed" role="tablist" aria-label="길드 회관 갈피">${GUILD_HALL_TABS.map(([id, label]) => {
    const selected = ui.topTab === id;
    const badgeHTML = id === 'board' && view.rescue.pin
      ? `<span class="guild-tab-pin">${helpers.PIN}</span>`
      : id === 'training' && nav.byTab.training
        ? '<span class="ds-badge ds-badge--dot guild-nav-due" role="img" aria-label="수련 가능 동료가 있다"></span>'
        : id === 'press' && nav.byTab.press
          ? '<span class="ds-badge ds-badge--dot guild-nav-due" role="img" aria-label="정산할 장부 또는 원고가 있다"></span>'
          : '';
    return `<button type="button" id="guild-tab-${id}" aria-controls="guild-hall-body" class="ds-tab" role="tab" data-act="guild-tab" data-id="${id}" aria-selected="${selected}" tabindex="${selected ? 0 : -1}"><span class="ds-tab__label">${label}</span>${badgeHTML}</button>`;
  }).join('')}</nav>`;

  // 등반패 등급·공적은 바로 아래 원스톱 준비 띠 첫 항목에 이미 표시되므로, 도장 미획득 현장 지부일 때만 등록 CTA를 노출한다.
  const registerBtn = ctx.atBranch && !view.stamped
    ? `<span class="guild-bar-end">${helpers.act('guild-register', view.branch.id, view.revision, '등반패 내밀기', {className:'guild-btn is-primary', size:'sm'})}</span>`
    : '';

  let rightHTML = '';
  let briefingKey = '';
  if (ui.topTab === 'lounge') {
    rightHTML = renderLoungeRightColumn(state, ui, view, ctx, merit);
  } else if (ui.topTab === 'board') {
    const boardRes = helpers.renderBoardPane(state, view, ui, ctx);
    briefingKey = boardRes.briefingKey;
    const filterChips = `<div class="ds-chip-group guild-filter-bar" role="group" aria-label="게시판 분류">${BOARD_SUBS.map(([id, label]) =>
      `<button type="button" class="ds-chip" data-act="guild-board-filter" data-id="${id}" aria-pressed="${ui.boardSub === id}"><span>${h(label)}</span><span class="ds-badge ds-badge--count" data-tone="neutral">${h(boardRes.counts?.[id] ?? 0)}</span></button>`
    ).join('')}</div>`;
    rightHTML = `<div class="guild-right-col">${boardRes.detailHTML || ''}${filterChips}<div class="guild-right-scroll">${boardRes.html}</div></div>`;
  } else if (ui.topTab === 'training') {
    rightHTML = renderTrainingRightColumn(state, ui);
  } else {
    const isGazette = ui.pressSub === 'gazette' || ui.pressSub === 'gazette-write';
    const isLedger = ui.pressSub === 'ledger';
    const isChronicle = ui.pressSub === 'chronicle';
    const pressTabs = `<nav class="ds-tabs ds-tabs--panel guild-sub-tabs" data-layout="fixed" role="tablist" aria-label="회보실 세부 갈피">`
      + `<button type="button" id="guild-sub-tab-ledger" aria-controls="guild-sub-panel" class="ds-tab" role="tab" data-act="guild-tab" data-id="ledger" aria-selected="${isLedger}" tabindex="${isLedger ? 0 : -1}"><span class="ds-tab__label">장부</span>${view.stipend.floors.length ? '<span class="ds-badge ds-badge--dot guild-tab-due" role="img" aria-label="받을 공략 수당이 있다"></span>' : ''}</button>`
      + `<button type="button" id="guild-sub-tab-gazette" aria-controls="guild-sub-panel" class="ds-tab" role="tab" data-act="guild-tab" data-id="gazette" aria-selected="${isGazette}" tabindex="${isGazette ? 0 : -1}"><span class="ds-tab__label">회보</span></button>`
      + `<button type="button" id="guild-sub-tab-chronicle" aria-controls="guild-sub-panel" class="ds-tab" role="tab" data-act="guild-press-sub" data-id="chronicle" aria-selected="${isChronicle}" tabindex="${isChronicle ? 0 : -1}"><span class="ds-tab__label">귀환록 · 승급</span></button>`
      + `</nav>`;
    const pressBody = isChronicle ? renderPressChroniclePane(state, view, merit)
      : ui.pressSub === 'gazette-write' ? helpers.gazetteWrite(state)
      : ui.pressSub === 'gazette' ? helpers.gazetteRead(state, ui.pick)
      : helpers.ledgerTab(state, view, ctx);
    const pressSel = isChronicle ? 'chronicle' : isGazette ? 'gazette' : 'ledger';
    rightHTML = `<div class="guild-right-col">${renderPressInspector(state, merit)}${pressTabs}<div class="guild-right-scroll" role="tabpanel" id="guild-sub-panel" aria-labelledby="guild-sub-tab-${pressSel}">${pressBody}</div></div>`;
  }

  const leftHTML = renderGuildLeftColumn(state, ui, view, ctx, merit, nav, briefingKey);
  return `<div class="guild-window is-hall">
    <div class="guild-bar">${topTabs}${registerBtn}</div>
    ${renderOneStopBar(state, view, ctx, merit)}
    <div class="guild-body guild-hall-grid" role="tabpanel" id="guild-hall-body" aria-labelledby="guild-tab-${h(ui.topTab)}" data-guild-tab="${h(ui.topTab)}">
      ${leftHTML}
      ${rightHTML}
    </div>
  </div>`;
}
