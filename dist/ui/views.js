import {sewingJob} from '../game/wardrobe-sew.js';
import {manaSlotMeter} from './mana-slots.js';
import {historyList} from './history-pages.js';
import {statGrowthView} from '../game/stat-growth.js';
import {environmentalCombatModifiers, isGuardCharged, partyCombatSupport} from '../game/expedition-combat.js';
import {combatRoundView} from '../game/combat-round.js';
import {combatEngaged} from '../game/combat-rules.js';
import {HOME_CITIES, HOME_CITY_SET, HOME_MOVE_COST, homeCitySpec, homeDwellingName, isAtHomeCity, isFirstHomeSettlement, settleHomeState} from '../game/home-city.js';
import {townStanding} from '../game/town-standing.js';
import { icon, dsIcon, escapeHTML, actionButton, actionLink, renderButton, renderDisclosure, themeLabel, sigil } from './shared.js';
import { placeById, placeArtSize } from '../game/data.js';
import {describeRpCommands,isBareRpItemCommand,readRpCommands,RP_COMMANDS,RP_ITEM_NAME_PLACEHOLDER,RP_ITEM_TEMPLATE,rpCommandSpans} from '../game/rp-commands.js';
import {travelExits} from '../game/travel-exits.js';
import { sceneAction } from '../game/reply-turn.js';
import { getComposerChoices } from '../game/choices.js';
import { formatMoney, moneyParts } from '../game/currency.js';
import { formatWorldClock, seasonOfMonth, worldTime, worldWeather, worldWeekday } from '../game/world-clock.js';
import {formatCompactMoney, renderMoney} from './money.js';
import { fieldView, fieldQuestView, fieldBagCount } from '../game/field-kit.js';
import { gardenReadyCount, labBenches, labReadyCount } from '../game/yard.js';
import { ranchOpen, ranchReadyCount } from '../game/ranch.js';
import { kitchenReadyCount } from '../game/kitchen.js';
import { gateBadgeCount } from '../game/gate-notes.js';
import { guildNavSummary } from '../game/guild-hall.js';
import { getJobView } from '../game/job-system.js';
import { playResourceValues } from '../game/play-resources.js';
import { equipmentPanel } from './equipment.js';
import { chartedPlace } from './map.js';
import { renderStatusNotebook } from './status-notebook.js';
import { renderClimberBook, bookDue } from './climber-book.js';
import { BOOK_TABS, bookTab, residenceDue } from './climber-book-tabs.js';
import { detectWriteMailIntent, mailState, visibleInbox } from '../game/mail.js';
import { chronicleState, pendingChapterSpan } from '../game/chapter-memory.js';
import { activeRomanticPartners, buildRomanticMemoryDossier } from '../game/romantic-memory.js';
import {outerDungeonChronicle} from '../game/outer-dungeon-state.js';
import { hudStatusData } from './status-data.js';
import { cityActions, cityObjective } from '../game/city-exploration.js';
import { hasTownShops } from '../game/city-markets.js';
import {atDungeonShop} from '../game/dungeon-shop.js';
import { innStayPreview, townInn } from '../game/town-inns.js';
import { companionHealth } from '../game/party-health.js';
import { floorActions, floorSceneContext } from '../game/floor-world.js';
import { canEnterFloor, floorByNumber } from '../game/tower-db.js';
import { metCityNpc } from '../game/city-npcs.js';
import { metMagoHere, metTowerNpcs, npcRoomSign } from '../game/tower-npc.js';
import { fullNpcPortrait, towerNpcBannerFocus, towerNpcPortrait } from '../game/portraits.js';
import { deletedAnswerNote, journalArchive, turnAnswerDeleteButton, turnRewindControl } from './scene-archive.js';
import { playerEditor, playerAnswers } from './player-editor.js';
import { GAME_SETTINGS_ICON } from './game-settings.js';
import {scenePopupTriggers,scenePopovers} from './scene-popovers.js';
import {isSceneInlineSystemEntry,noticeCenterPopover,noticeCenterTrigger} from './notice-center.js';
import {newsBellBanner} from './world-events.js';
import {guildSceneBanners,guildSceneButton,guildUnifiedActions} from './guild.js';
import { companionProfilePicker, partyControls, partySizeText } from './party-controls.js';
import { castIdentityKnown, partyPerson, partyRoster, storyIntroduction } from '../game/party.js';
import { castCareerLabel, cleanSpeechSample } from '../game/cast-library.js';
import { sceneSpeaker } from '../game/scene-memory.js';
import { expeditionBonds } from '../game/bond-records.js';
import { characterAffinities } from '../game/affinity.js';
import { affinityPerkRoadmap, affinityReading, personalStoryReading } from './affinity.js';
import { campaignOpeningTitle, isCampaignOpening } from '../game/campaign-opening.js';
import { gameNumber } from './play-motion.js';
import { npcPortrait, objectiveTargetRoom, operatorPortrait } from './tactical-intel.js';
import { sceneFontSelectHTML } from './display-prefs.js';
import { npcProgress } from '../game/npc-progression.js';
import { innateTree } from '../game/companion-kits.js';
import { sceneEncounterBars } from './encounter-bar.js';
import {inOuterDungeon, outerDungeonDock, outerDungeonGateButton, outerDungeonPoster, outerDungeonStrip} from './outer-dungeon.js';
import { expeditionActionPad } from './expedition-action-pad.js';
import { jobRecordSection } from './job-record.js';
import { editableLogParagraphs, isDeletableLogEntry, isEditableLogEntry, logEditForm } from './log-edit.js';
import { npcGrowthPanel } from './npc-growth.js';
import {renderCombatActionParagraph, combatNarrationText, renderSystemReceipt} from './combat-log.js';
import {specialRoomSign} from '../game/special-rooms.js';
import {districtLeaveId,inDistrict,isDistrictMoveId,sceneArtFor} from '../game/districts.js';
// 장면판(1536×1024)과 옛 띠 그림(1376×459)은 원본 비율을 그대로 알려 주고, 칸에 맞추는 일은 CSS에 맡긴다.
const artDims = src => { const size = placeArtSize(src); return size ? ` width="${size.width}" height="${size.height}"` : ''; };

const h = value => escapeHTML(String(value ?? ''));
export { actionButton };
export {scenePopupTriggers,scenePopovers};

export function objective(state) {
  const floor = placeById[state.place]?.towerFloor;
  if (Number.isInteger(floor)) {
    if (state.tower?.clearedFloors?.includes(floor)) {
      if (floor === 0) return '출정 준비 완료 · 녹종의 숲 던전 입구로 이동';
      const record = floorByNumber(floor);
      return record.isZoneBoss ? record.zoneName+' 원정 완료' : record.boss+' 조우 완료 · '+(floor + 1)+'층 개방';
    }
    return floorActions(state)[0]?.label || floorSceneContext(state).situation;
  }
  if (state.place === 'forestEntrance') return canEnterFloor(state,1).ok
    ? '첫 계단을 올라 1층 종열매 오솔길로 진입' : '0층 문턱도시 길드에서 출정 등록';
  return isCampaignOpening(state) ? campaignOpeningTitle(state) : cityObjective(state) || (state.completed ? '문지방 조사 완료' : '통로 입구의 문지방 조사');
}

export function createView({form = {}, modelStatus = null} = {}) {
  const start = placeById.bellgate;
  const aiReady = modelStatus?.phase === 'ready';
  const aiNotice = aiReady ? '' : `<aside class="creation-ai-notice" data-creation-ai-notice role="note">
    <div class="creation-ai-notice-copy">
      <strong>현재 ‘기본 서술’ 모드로 시작돼</strong>
      <p>API 키나 모델을 등록하지 않아도 바로 탐사를 시작할 수 있어. AI 롤플레잉을 쓰려면 모델과 API 키를 연결해 줘.</p>
    </div>
    ${actionButton('모델·AI 설정 열기','open-model-onboarding','adjustments','ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary')}
  </aside>`;
  return `<div class="vx-create dossier-panel">
    <section class="vx-entry-art campaign-entry-art" aria-label="프롤로그 배경">
      <img src="${h(start.art)}"${artDims(start.art)} alt="붉은 지붕과 밀밭 너머, 탑문 아치에 커다란 종이 걸려 있다." fetchpriority="high">
      <div class="scene-reticle-frame" aria-hidden="true"></div>
      <div class="vx-entry-caption">
        <span class="d3-hide">탑 바깥</span><span class="d3-only vx-entry-prologue">Prologue</span>
        <h1>${h(start.name)}</h1>
        <p>200층 높이의 탑 아래, 종문성의 밀 다리에서 여정을 시작한다.<br>던전으로 떠나려면 0층 문턱도시의 길드를 찾아간다.</p>
      </div>
    </section>
    <section class="vx-entry-form">
      <div class="vx-form-heading">
        <span class="d3-only vx-form-kicker">등반자 등록</span>
        <h2><span class="d3-hide">등반자 등록</span><span class="d3-only">탑에 오를 사람</span></h2>
        <p>이름만 적어도 출발할 수 있어. 빠른 프리셋을 고르거나 생업·동기를 자유롭게 적어 줘.</p>
      </div>
      ${aiNotice}
      ${playerEditor({player:form})}
    </section>
  </div>`;
}

function bagSummary({coins, bag}) {
  const quantity = bag.reduce((sum,item) => sum + item.quantity,0);
  return renderButton({action:'open-panel',className:'field-bag-summary',
    attrs:`data-id="field" data-field-tab="bag" aria-label="가방 열기, 소지품 ${h(quantity)}개, 보유금 ${h(formatMoney(coins))}"`,
    contentHTML:`${renderMoney(coins,{balance:true})}<span>소지품 <b>${gameNumber('bag-count',quantity)}</b>개</span>`});
}

function paragraphs(text) {
  return String(text).trim().split(/\n\s*\n/).map(body => `<p>${h(body)}</p>`).join('');
}

function hasVisiblePlayerLine(group) {
  return Boolean(group?.entries?.some(entry =>
    entry.role === 'player' && (entry.answerDeleted || (entry.sceneAction !== 'move' && entry.sceneAction !== 'inspect'))));
}

function displayLine(entry, state, {editingLogId = null, confirmingRewind = null} = {}) {
  const busy = Boolean(state.pendingReply);
  if (entry.role === 'player') {
    if (!entry.answerDeleted && (entry.sceneAction === 'move' || entry.sceneAction === 'inspect')) return '';
    const turnTag = entry.turn ? 'T-' + String(entry.turn).padStart(2, '0') : 'PRL';
    const speaker = sceneSpeaker(entry, state);
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    const rewind = entry.turn >= 1 ? turnRewindControl(state, entry.turn, {confirmingRewind, surface: 'scene', busy}) : '';
    const body = editing ? logEditForm(entry, {label: speaker, surface: 'scene', busy}) : editableLogParagraphs(entry,{label:speaker,busy},{renderParagraph:renderCombatActionParagraph});
    return `<div class="stage-player-line${editable ? ' is-editable' : ''}${editing ? ' is-editing' : ''}" data-log-id="${h(entry.id)}"><div class="stage-player-head dossier-mono"><strong>${h(speaker)}</strong><span class="stage-player-meta"><span>${turnTag}</span>${entry.answerDeleted ? deletedAnswerNote : ''}${rewind}</span></div>${body}</div>`;
  }
  if (entry.role === 'gm') {
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return `<div class="stage-gm-entry is-editable is-editing" data-log-id="${h(entry.id)}"><div class="stage-gm-block">${logEditForm(entry, {label: '장면 서술', surface: 'scene', busy})}</div></div>`;
    }
    const body = editableLogParagraphs(entry,{busy,label:'장면 서술'},{transform:body=>combatNarrationText(body,entry,state.log)});
    return `<div class="stage-gm-entry${editable ? ' is-editable' : ''}" data-log-id="${h(entry.id)}"><div class="stage-gm-block">${body}</div></div>`;
  }
  if (entry.role === 'companion') {
    const speaker = sceneSpeaker(entry, state);
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return `<div class="stage-companion-entry is-editable is-editing" data-log-id="${h(entry.id)}"><blockquote><span>${h(speaker)}</span>${logEditForm(entry, {label: speaker, surface: 'scene', busy, deletable: isDeletableLogEntry(entry, state)})}</blockquote></div>`;
    }
    return `<div class="stage-companion-entry${editable ? ' is-editable' : ''}" data-log-id="${h(entry.id)}"><blockquote><span>${h(speaker)}</span>${editableLogParagraphs(entry,{label:speaker,busy})}</blockquote></div>`;
  }
  if (entry.bondOffer) {
    const openQuest = actionButton('의뢰 보기', 'open-panel', '', 'ds-btn ds-btn--ghost ds-btn--xs sb-map-link',
      `data-id="field" data-field-tab="quests" data-quest-id="${h(entry.bondOffer)}"`);
    return `<p class="scene-result"><span class="ds-badge ds-badge--status scene-result-badge dossier-mono" data-tone="info">인연 의뢰</span><span>${h(entry.text)}</span> ${openQuest}</p>`;
  }
  const badge = entry.role === 'roll' ? 'CHECK' : 'SYSTEM';
  if (entry.role === 'system') {
    const receipt = renderSystemReceipt(entry);
    if (receipt) return receipt;
  }
  return `<p class="scene-result"${entry.itemId ? ` data-item-id="${h(entry.itemId)}"` : ''}><span class="ds-badge ds-badge--status scene-result-badge dossier-mono" data-tone="${entry.role === 'roll' ? 'warning' : 'neutral'}">${badge}</span><span>${h(entry.text)}</span></p>`;
}

function sceneGroups(state) {
  const groups = [];
  const legacyPending = state.pendingReply && !state.pendingReply.scene ? state.pendingReply.turn : null;
  for (const entry of state.log) {
    if (entry.turn === legacyPending) continue;
    // 일반 시스템 기록(소식배 대기, 평상 부탁 쪽지, 상점·의뢰·선물·목장·휴식 등)은 롤플레이 본문 하단에 쌓지 않고
    // 단일 통합 알림과 우측 상단 「안내 모아보기」 팝업으로 일원화한다. 전투·보상 정산과 인연 의뢰 제안만 본문에 남긴다.
    if (entry.role === 'system' && !isSceneInlineSystemEntry(entry)) continue;
    let group = groups.at(-1);
    if (!group || group.turn !== entry.turn || group.place !== entry.place) {
      group = {turn:entry.turn, place:entry.place, entries:[]};
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

export function sceneReading(state, options = {}) {
  const busy = Boolean(state.pendingReply);
  const {confirmingRewind = null} = options;
  const groups = sceneGroups(state);
  const current = groups.pop();
  const recent = groups.slice(-3);
  const rangeLabel = recent.length
    ? `앞선 대화 (${recent[0].turn ? 'T-' + String(recent[0].turn).padStart(2, '0') : 'PRL'}~${recent.at(-1).turn ? 'T-' + String(recent.at(-1).turn).padStart(2, '0') : 'PRL'})`
    : '앞선 대화';
  const history = recent.length ? renderDisclosure({className:'stage-history',summary:rangeLabel,
    bodyHTML:'<div class="stage-history-body">'+recent.map(group => {
      const headRewind = group.turn >= 1 && !hasVisiblePlayerLine(group)
        ? turnRewindControl(state, group.turn, {confirmingRewind, surface:'scene', busy})
        : '';
      const heading = `<h3 class="dossier-mono">[ ${h(group.turn ? 'T-' + String(group.turn).padStart(2, '0') : 'PRL')} // ${h(placeById[group.place].name)} ]</h3>`;
      const headHTML = headRewind ? `<div class="stage-history-turn-head">${heading}${headRewind}</div>` : heading;
      return `<section>${headHTML}${group.entries.map(entry => displayLine(entry,state,options)).join('')}</section>`;
    }).join('')+'</div>'}) : '';
  const pending = state.pendingReply;
  const waiting = pending && (pending.scene?.log || state.log).find(entry => entry.id === pending.id && entry.role === 'player');
  const latestRewind = current && current.turn >= 1 && !hasVisiblePlayerLine(current)
    ? turnRewindControl(state, current.turn, {confirmingRewind, surface:'scene', busy})
    : '';
  const latestBar = latestRewind
    ? `<div class="stage-turn-bar dossier-mono"><span>T-${String(current.turn).padStart(2, '0')}</span>${latestRewind}</div>`
    : '';
  const latest = current ? (options.toolbarHTML ? '' : latestBar) + current.entries.map(entry => displayLine(entry,state,options)).join('') : `<div class="stage-gm-block">${paragraphs(placeById[state.place].description)}</div>`;
  const deleteButton=current ? turnAnswerDeleteButton(state,current.turn) : '';
  const toolbar = options.toolbarHTML ? `<div class="stage-reading-toolbar">${history}<div class="stage-reading-control-group">${latestBar}${options.toolbarHTML}</div></div>` : history;
  return toolbar + latest + deleteButton + (waiting ? `<div class="stage-pending" data-pending-declaration><div class="stage-player-head dossier-mono"><strong>${h(sceneSpeaker(waiting,state))}</strong><span>PENDING</span></div>${paragraphs(waiting.text)}</div>` : '');
}

const CHOICE_SIGILS = {이동:'move',조사:'search',대화:'talk',행동:'role'};

function choiceCategory(text) {
  const s = String(text || '');
  if (/이동|향해|건너|들어간|돌아간|나간다|올라간|내려간|방면|발걸음/.test(s)) return '이동';
  if (/살핀|조사|도면|문지방|표식|흔적|확인|들여다|읽는다/.test(s)) return '조사';
  if (/묻는다|말을|이야기|대화|대답|인사|건넨|부른다/.test(s)) return '대화';
  if (/상점|매대|물품|장비|보급/.test(s)) return '보급 · SUP';
  return '행동';
}

export const COMPOSER_STANCES = Object.freeze([
  Object.freeze({id:'free', label:'자유', placeholder:'지금 할 말이나 시도할 행동을 적어 줘.', title:'입력 방식: 자유 (클릭해 대화/관찰/행동 전환)'}),
  Object.freeze({id:'talk', label:'대화', placeholder:'상대에게 건넬 대사를 적어 줘 (자동 따옴표 적용).', title:'입력 방식: 대화 — 입력 문장을 대사(“…”)로 보냅니다.'}),
  Object.freeze({id:'observe', label:'관찰', placeholder:'살펴볼 대상이나 궁금한 흔적을 적어 줘.', title:'입력 방식: 관찰 — 주변을 자세히 관찰·조사하는 행동으로 보냅니다.'}),
  Object.freeze({id:'act', label:'행동', placeholder:'시도할 구체적인 행동을 적어 줘.', title:'입력 방식: 행동 — 직접 행동 선언으로 보냅니다.'}),
]);

export function formatStanceDeclaration(stanceIndexOrId, rawText) {
  const text = String(rawText ?? '').trim();
  if (!text) return '';
  const stance = typeof stanceIndexOrId === 'number'
    ? COMPOSER_STANCES[((stanceIndexOrId % COMPOSER_STANCES.length) + COMPOSER_STANCES.length) % COMPOSER_STANCES.length]
    : COMPOSER_STANCES.find(s => s.id === stanceIndexOrId) || COMPOSER_STANCES[0];
  if (stance.id === 'talk') {
    if (/^["“‘'「『]/u.test(text) || /(?:말한다|묻는다|대답한다|외친다|속삭인다|건넨다)[.!?…]?$/u.test(text)) return text;
    return `“${text}”라고 말한다.`;
  }
  if (stance.id === 'observe') {
    if (/(?:살핀다|살펴본다|조사한다|관찰한다|확인한다|들여다본다|본다)[.!?…]?$/u.test(text)) return text;
    return `${text} — 주변의 흔적을 자세히 관찰한다.`;
  }
  return text;
}

// 단축키 목록과 설정 창 「단축키」 탭은 ui/shortcuts.js에 있다(머리줄 단축키 단추와 팝업은 없앴다).
export {KEYBOARD_SHORTCUTS} from './shortcuts.js';

export function sceneWriter(state, pickerHTML='') {
  const pending = state.pendingReply ? ' disabled' : '';
  const stance = COMPOSER_STANCES[0];
  const options = getComposerChoices(state).map((text,index) => renderButton({
    action:'choose', className:'tower-btn secondary scene-choice choice-plate',
    attrs:`data-id="${index}" data-turn="${state.turn}"${pending}`,
    contentHTML:`<span class="choice-marker">${index === 0 ? 'A.' : 'B.'}</span><span class="choice-sigil">${sigil(CHOICE_SIGILS[choiceCategory(text)] || 'role')}</span><span class="choice-body"><span class="choice-meta dossier-mono"><span class="choice-cat">${themeLabel(choiceCategory(text), choiceCategory(text).split(' · ')[0])}</span><span class="choice-key"><kbd class="ds-kbd ds-kbd--outline">${index + 1}</kbd></span></span><span class="choice-text">${h(text)}</span></span>`,
  })).join('');
  // 입력줄(12월 19일 개편): 왼쪽 열은 위 띠(쓰기 방식 · 명령 · 모델 · 다시 받기)와 글 칸, 오른쪽 열은 상자 높이 전체를 쓰는 보내기.
  return `<form id="action-form" class="scene-writer" data-turn="${state.turn}" aria-label="장면 이어 쓰기">
    ${options ? `<div class="scene-choices" data-composer-choices role="group" aria-label="다음 행동 선택지">${options}</div>` : '<template data-composer-choices></template>'}
    <div class="vx-compose-box">
      <div class="composer-main">
        <div class="composer-tools">${d3ModeTabs(state)}${rpCommandTool(state)}</div>
        <div class="composer-actions">${options ? `<button type="button" class="d3-choices-toggle d3-only" data-d3-choices-toggle aria-controls="action-form" aria-expanded="${globalThis.document?.documentElement?.dataset?.d3Choices === 'open'}" title="행동 선택지 펼치기 · 접기 (1 · 2 글쇠는 접혀 있어도 듣는다)">${icon('chevron-right')}<span>선택지</span><b>${getComposerChoices(state).length}</b></button>` : ''}<div class="composer-model" data-composer-model>${pickerHTML}</div>
          ${renderButton({action:'regenerate-scene',glyph:'refresh',className:'scene-regenerate',
            attrs:'id="regenerate-scene" aria-label="장면 다시 받기" title="다시 받을 장면이 없습니다." disabled'})}
        </div>
        <div class="composer-badges" data-composer-badges aria-hidden="true">${rpCommandBadgesHTML(state)}</div>
        <label class="sr-only" for="draft">말이나 행동 직접 입력</label>
        <textarea class="ds-textarea composer-input" id="draft" name="draft" rows="2" maxlength="2000" placeholder="${h(stance.placeholder)}">${h(state.ui.draft)}</textarea>
      </div>
      ${renderButton({type:'submit',className:'vx-send',contentHTML:composerSendContent(false),
        attrs:'id="scene-send" aria-label="장면에 보내기" data-wait-state="false"'+(pending || (!state.ui.draft.trim() ? ' disabled' : ''))})}
    </div>
  </form>`;
}

// 보내기 칸 안쪽: 깎인 모서리 선 + 화살표 + 「보내기」 + Enter. 응답을 기다리는 동안은 돌림표 + 「받는 중」.
export function composerSendContent(waiting = false) {
  const cut = '<span class="composer-send-cut" aria-hidden="true"></span>';
  return waiting
    ? cut+'<span class="send-spinner" aria-hidden="true"></span><span class="composer-send-label">받는 중</span>'
    : cut+dsIcon('arrow-right',{size:'md'})+'<span class="composer-send-label">'+themeLabel('SEND', '보내기')+'</span><kbd class="composer-send-key" aria-hidden="true">Enter</kbd>';
}

// 리뉴얼 입력줄의 「행동 / 대화」 갈피. 대화는 롤플레잉 집중 모드를 켠다.
export function d3ModeTabs(state) {
  const talk = state.ui.rpFocus === true, off = state.pendingReply ? ' disabled' : '';
  // v2.5 C13: 쓰기 방식은 하나 고르기라 DS 세그먼트(슬라이딩)로 그린다. 명령 · ooc는 옆의 고스트 단추.
  return `<div class="ds-segmented ds-segmented--sm d3-mode-tabs d3-only" role="group" aria-label="쓰기 방식">
    <button type="button" class="ds-segmented__item" data-act="toggle-rp-focus" data-want="off" aria-pressed="${!talk}" title="행동 — 기본 탐사 규칙으로 진행"${off}>행동</button>
    <button type="button" class="ds-segmented__item" data-act="toggle-rp-focus" data-want="on" aria-pressed="${talk}" title="대화 — 롤플레잉 집중: 나레이션대로 흐르고 행동 선택지를 숨김"${off}>대화</button>
  </div>`;
}

export function rpFocusButton(state) {
  const active = state.ui.rpFocus === true;
  const label = active
    ? '롤플레잉 집중 모드 작동 중 — 빠른 이동·시간 경과·캐릭터 등장·행동을 나레이션대로 허용하고 행동 선택지를 숨김 (다시 눌러 해제)'
    : '롤플레잉 집중 모드 켜기 — 빠른 이동·시간 경과·캐릭터 등장·행동을 나레이션대로 허용하고 행동 선택지를 숨김';
  return renderButton({
    action:'toggle-rp-focus',
    className:'tower-btn secondary linked-action-btn stay-toggle rp-focus-toggle'+(active ? ' is-active' : ''),
    attrs:`aria-pressed="${active}" aria-label="${h(label)}" title="${h(label)}"${state.pendingReply ? ' disabled' : ''}`,
    contentHTML:`${icon('chat')}<span>${active ? 'RP 집중 중' : 'RP 집중 모드'}</span>`,
  });
}
export { rpFocusButton as stayButton };

function d3ShopButton(state) {
  return hasTownShops(state.place) ? renderButton({action:'open-panel',className:'tower-btn secondary linked-action-btn d3-only',
    attrs:'data-id="field" data-field-tab="shop" data-town-shops',contentHTML:`${icon('coins')}<span>상점</span>`}) : '';
}

export function townShopButton(state) {
  return hasTownShops(state.place)
    ? actionButton('마을 상점','open-panel','coins','tower-btn secondary linked-action-btn',
      'data-id="field" data-field-tab="shop" data-town-shops')
    : '';
}

export function dungeonShopButton(state) {
  return atDungeonShop(state)
    ? actionButton('던전 상시상점','open-panel','coins','tower-btn secondary linked-action-btn',
      'data-id="field" data-field-tab="shop" data-shop-id="dungeon"')
    : '';
}

export function townInnButton(state) {
  const info = innStayPreview(state);
  if (!info) return '';
  const {inn, isHome, homePerkTitle, homePerkSummary, price, free, discount, discountBy, focusBonus} = info;
  const disabled = state.pendingReply ? ' disabled' : '';
  const bonusParts = [
    isHome && homePerkTitle ? `${homePerkTitle} · ${homePerkSummary}` : '',
    !isHome && free && discountBy ? `${discountBy.name} 무료` : (!isHome && discount > 0 && discountBy ? `${discountBy.name} 할인 −${formatCompactMoney(discount)}` : ''),
    focusBonus ? '기상 집중(+1)' : '',
  ].filter(Boolean);
  const pricePhrase = isHome ? '내 거처 무료 휴식' : free ? '무료 숙박' : formatCompactMoney(price);
  const titleText = `${inn.name} · ${pricePhrase}으로 다음 날 아침까지 완전 회복${bonusParts.length ? ` (${bonusParts.join(' · ')})` : ''}`;
  return renderButton({
    action:'inn-open',
    className:'tower-btn secondary linked-action-btn inn-open' + (isHome ? ' is-home' : ''),
    attrs:`data-turn="${state.turn}" aria-haspopup="dialog" data-town-inn title="${h(titleText)}"${disabled}`,
    contentHTML:`${icon('moon')}<span>${isHome ? '내 거처 · 무료' : `여관 · ${free ? '무료' : h(formatCompactMoney(price))}`}</span>`,
  });
}

// 거처: 주거 도시 후보에 머무르면 여관 옆에 정착·이사 단추를 둔다. 현재 거처의 「거처 정리」는 내 거처 창 안에서 처리한다.
export function townHomeButton(state) {
  if (!HOME_CITY_SET.has(state.place) || combatEngaged(state) || isAtHomeCity(state)) return '';
  const pending = Boolean(state.pendingReply);
  const standing = townStanding(state, state.place);
  const check = settleHomeState(state, state.place, {standingLevel: standing.level});
  const hasHome = Boolean(homeCitySpec(state));
  // 이미 거처가 있는데 이 도시로 옮길 수 없으면(평판·비용) 단추를 세우지 않는다.
  if (!check.ok && hasHome) return '';
  const spec = check.spec || HOME_CITIES[state.place];
  const dwelling = homeDwellingName(state, spec);
  const label = isFirstHomeSettlement(state) ? '거처 정하기 · 무료' : `이사 · ${formatCompactMoney(HOME_MOVE_COST)}`;
  const title = check.ok
    ? (check.firstSettle ? `${spec.cityName} 「${dwelling}」을(를) 내 거처로 정한다 · 무료 · ${spec.perkTitle}` : `${spec.cityName} 「${dwelling}」로 이사한다 · ${formatCompactMoney(check.cost)} · ${spec.perkTitle}`)
    : check.reason;
  const confirm = check.ok
    ? (check.firstSettle ? `${spec.cityName}의 「${dwelling}」을(를) 내 거처로 정할까요?` : `${spec.cityName}의 「${dwelling}」로 이사할까요? (이사 비용 ${formatCompactMoney(check.cost)})`)
    : '';
  return renderButton({
    action:'field-action',
    className:'tower-btn secondary linked-action-btn home-settle',
    attrs:`data-command="home-settle" data-id="${h(state.place)}" data-revision="${h(state.field?.revision ?? 0)}"`
      +(confirm ? ` data-confirm="${h(confirm)}"` : '')+` title="${h(title)}"`+(check.ok && !pending ? '' : ' disabled'),
    contentHTML:`${icon('key')}<span>${h(label)}</span>`,
  });
}

// 곁문은 본길 행동 사이에 묻히지 않도록 장면 위에 따로 세운다. 곁방 안에서는 방 이름과 나가는 문을 보여 준다.
function sideDoorSign(state, discoveries, action) {
  const sign = specialRoomSign(state);
  if (!sign) return {id:'',html:''};
  const choice = discoveries.find(({id}) => id === sign.actionId);
  const locked = choice?.blocked || '';
  const control = choice ? actionButton(sign.inside ? '본길로 돌아가기 (10분)' : '곁문 열기 (10분)',action,'','ds-btn '+(sign.inside ? 'ds-btn--secondary' : 'ds-btn--primary')+' ds-btn--sm tower-btn'+(sign.inside ? ' secondary' : ''),
    'data-id="'+h(choice.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply || locked ? ' disabled' : '')+(locked ? ' title="'+h(locked)+'"' : '')) : '';
  const html = '<aside class="side-door-stop'+(sign.inside ? ' is-inside' : '')+'" aria-label="곁방">'
    +'<div><span class="side-door-kicker dossier-mono">'+(sign.inside ? sign.floor+'층 곁방 안' : sign.floor+'층 곁문')+' · '+h(sign.kind)+'</span>'
    +'<strong>'+h(sign.title)+'</strong><p>'+h(sign.text)+'</p>'+(locked ? '<p class="side-door-lock">'+h(locked)+'</p>' : '')+'</div>'
    +control+'</aside>';
  return {id:choice ? choice.id : '',html};
}

// 탑 전용 NPC의 곁 공간도 곁방처럼 장면 위에 표지판을 세운다.
// 본길에서는 찾아가기·들어가기를, 공간 안에서는 자리 이름·마고 거래·본길로 돌아가기를 보여 준다.
function npcRoomSignView(state, discoveries, action) {
  const sign = npcRoomSign(state);
  if (!sign) return {id:'',html:''};
  const choice = discoveries.find(({id}) => id === sign.actionId);
  const locked = choice?.blocked || '';
  const disabled = state.pendingReply ? ' disabled' : '';
  const trade = sign.inside && sign.npcId === 'NPC01' && metMagoHere(state)
    ? actionButton('마고와 거래','open-panel','stack','ds-btn ds-btn--primary ds-btn--sm tower-btn','data-id="field" data-field-tab="shop" data-shop-id="mago" data-mago-shop'+disabled)
    : '';
  const move = choice ? actionButton(sign.buttonLabel,action,'','ds-btn '+(sign.inside ? 'ds-btn--secondary' : 'ds-btn--primary')+' ds-btn--sm tower-btn'+(sign.inside ? ' secondary' : ''),
    'data-id="'+h(choice.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply || locked ? ' disabled' : '')+(locked ? ' title="'+h(locked)+'"' : '')) : '';
  const controls = trade && move ? '<div class="ds-btn-group side-door-actions" data-layout="hug">'+move+trade+'</div>' : trade+move;
  const kicker = (sign.inside ? sign.floor+'층 곁 공간 안' : sign.floor+'층 곁 자리')+' · '+h(sign.kind);
  const art = towerNpcPortrait(sign.npcId, {size: 'm'});
  const fullArt = sign.inside ? fullNpcPortrait(sign.npcId) : '';
  const focus = towerNpcBannerFocus(sign.npcId);
  const artStyle = art ? ' style="--npc-stop-art:url(\''+h(art)+'\');--npc-stop-pos:'+h(focus)+'"' : '';
  const classes = 'npc-room-stop side-door-stop'
    +(sign.inside ? ' is-inside' : '')
    +(sign.met ? ' is-met' : ' is-unmet')
    +(trade && move ? ' has-wide-actions' : '')
    +(art ? ' has-npc-art' : '');
  const fullVignette = fullArt
    ? '<span class="npc-room-full-vignette" aria-hidden="true"><img src="'+h(fullArt)+'" alt="" loading="lazy" decoding="async" draggable="false"></span>'
    : '';
  const html = '<aside class="'+classes+'"'+artStyle+(fullArt ? ' data-npc-full="1"' : '')+' aria-label="'+h(sign.title)+'">'
    +(art ? '<i class="npc-room-stop-art" aria-hidden="true"></i>' : '')
    +fullVignette
    +'<div><span class="side-door-kicker dossier-mono">'+kicker+'</span>'
    +'<strong>'+h(sign.title)+'</strong><p>'+h(sign.text)+'</p>'+(locked ? '<p class="side-door-lock">'+h(locked)+'</p>' : '')+'</div>'
    +controls+'</aside>';
  return {id:choice ? choice.id : '',html};
}

function sceneDiscoveries(state, action) {
  const discoveries = cityActions(state);
  const npcDoor = npcRoomSignView(state,discoveries,action);
  const door = sideDoorSign(state,discoveries,action);
  const nearby = discoveries.filter(({id}) => id !== npcDoor.id && id !== door.id);
  if (Number.isInteger(placeById[state.place].towerFloor)) {
    const tools=expeditionActionPad(state,nearby,action);
    const doorHtml=combatEngaged(state) ? '' : npcDoor.html+door.html;
    if (state.ui.rpFocus) return {before:'',after:doorHtml+tools,rest:doorHtml,tools};
    return {before:doorHtml, after:tools, rest:'', tools};
  }
  // 바깥 마을의 구역 안이면 곁방처럼 장면 위에 구역 표지를 세운다.
  const district = inDistrict(state);
  const leave = district && nearby.find(({id}) => id === districtLeaveId(state.place));
  const districtSign = district ? '<aside class="side-door-stop district-stop is-inside" aria-label="마을 구역">'
    +'<div><span class="side-door-kicker dossier-mono">'+h(placeById[state.place].name)+' 구역 · '+h(district.label)+'</span>'
    +'<strong>'+h(district.name)+'</strong><p>'+h(district.description)+'</p></div>'
    +(leave ? actionButton('어귀로 나오기 (10분)',action,'','ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary',
      'data-id="'+h(leave.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply ? ' disabled' : '')) : '')+'</aside>' : '';
  const choices = nearby.filter(({id}) => id !== leave?.id);
  if (!choices.length) return {before:districtSign,after:''};
  const button = ({id,label,blocked}) => actionButton((id.includes('-monster-') ? '선택 조우 · ' : '')+label,action,'','tower-btn secondary',
    `data-id="${h(id)}" data-turn="${state.turn}"${state.pendingReply || blocked ? ' disabled' : ''}${blocked ? ` title="${h(blocked)}"` : ''}`);
  const moves = choices.filter(({id}) => isDistrictMoveId(id));
  const others = choices.filter(({id}) => !isDistrictMoveId(id));
  const body = (moves.length ? '<div class="district-moves" aria-label="마을 안 구역 이동"><span class="district-moves__label dossier-mono">구역 이동</span>'+moves.map(button).join('')+'</div>' : '')
    +(others.length ? '<div>'+others.map(button).join('')+'</div>' : '');
  const city = renderDisclosure({className:'city-discoveries',summary:district ? district.name+' 둘러보기' : '동네 둘러보기',bodyHTML:body});
  return isCampaignOpening(state) ? {before:districtSign,after:city} : {before:districtSign+city,after:''};
}

export function cityDiscoveryControls(state, action = 'discover-city') {
  const {before,after} = sceneDiscoveries(state,action);
  return before+after;
}

// 리뉴얼 결에서는 원정 행동판을 이야기 종이 밖(아래 카드 줄)으로 꺼낸다.
const renewalLayout = () => globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';

export function sceneStoryBody(state,companion,discoveryAction='discover-city',options={}) {
  const {before,after,rest} = Number.isInteger(placeById[state.place]?.towerFloor)
    ? sceneDiscoveries(state,discoveryAction) : {before:'',after:''};
  return before+sceneReading(state,options)+(options.padOutside && rest !== undefined ? rest : after);
}

// 탑 안 행동판은 평소 접어 둔다. 장면 글을 가리지 않게 한 줄 머리만 보이고, 직접 펼친 턴에만 열린다.
// 다음 턴으로 넘어가면 새 장면을 읽을 수 있게 다시 접힌다. 전투 중에는 접지 않는다.
let actionsOpenTurn = null;
export function setActionsOpen(open, turn) { actionsOpenTurn = open ? turn : null; }

export function sceneActionCards(state, discoveryAction='discover-city') {
  const here = placeById[state.place];
  const tools = Number.isInteger(here?.towerFloor) ? (sceneDiscoveries(state,discoveryAction).tools || '') : '';
  const guild = guildUnifiedActions(state);
  const isCombat = Boolean(tools && /class="(?:expedition-attack|expedition-tactic|exp-round-panel|expedition-crisis-banner)\b/.test(tools));
  if (isCombat) {
    if (!guild.count) return tools;
    const guildFold = `<details class="d3-act-fold" data-d3-act-fold${actionsOpenTurn === state.turn ? ' open' : ''}>
      <summary><span class="d3-act-fold-title">원정 행동</span><span class="d3-act-fold-count">${guild.count}</span>${guild.headerTags.map(tag => `<span class="d3-act-fold-flag">${h(tag)}</span>`).join('')}<span class="d3-act-fold-kinds">${h(guild.previewParts.join(' · '))}</span><span class="d3-act-fold-toggle" aria-hidden="true"></span></summary>
      <div class="d3-act-body">${guild.html}</div>
    </details>`;
    return guildFold + tools;
  }
  const routeCount = tools ? (tools.match(/<button[^>]*class="expedition-route\b/g) || []).length : 0;
  const totalCount = guild.count + routeCount;
  if (!totalCount && !tools) return '';
  const kinds = tools ? [...new Set([...tools.matchAll(/expedition-route-kicker"><small class="dossier-mono">([^<]+)</g)].map(m => m[1].replace(/^선택 조우 · /u,'')))] : [];
  const allPreview = [...guild.previewParts, ...kinds];
  const preview = allPreview.slice(0,4).join(' · ')+(allPreview.length > 4 ? ' 외' : '');
  const flagsHTML = guild.headerTags.map(tag => `<span class="d3-act-fold-flag">${h(tag)}</span>`).join('');
  return `<details class="d3-act-fold" data-d3-act-fold${actionsOpenTurn === state.turn ? ' open' : ''}>
    <summary><span class="d3-act-fold-title">원정 행동</span><span class="d3-act-fold-count">${totalCount}</span>${flagsHTML}${preview ? `<span class="d3-act-fold-kinds">${h(preview)}</span>` : ''}<span class="d3-act-fold-toggle" aria-hidden="true"></span></summary>
    <div class="d3-act-body">${guild.html}${tools}</div>
  </details>`;
}

export function sceneReadingTitle(state) {
  return isCampaignOpening(state) ? '프롤로그 · '+campaignOpeningTitle(state) : '현재 장면';
}

export function exitLabel(from,to,state) {
  const name = chartedPlace(state,placeById[to]).name;
  if (from === 'bellgate' && to === 'redforge') return '도시 탐방 · '+name;
  if (from === 'bellgate' && to === 'hall') return '연습층 · '+name;
  if ((from === 'hall' && to === 'bellgate') || (from === 'bellgate' && to === 'tower0')) return '던전 입구 방면 · '+name;
  if (from === 'forestEntrance' && to === 'tower1') return '던전 진입 · '+name;
  if ((from === 'redforge' || from === 'tower0') && to === 'bellgate') return '탑 밖 · '+name;
  return name;
}

export function sceneExitButtons(state,action='move') {
  const here = placeById[state.place];
  const target = objectiveTargetRoom(state);
  return travelExits(state).map(to => {
    const destination = chartedPlace(state,placeById[to]);
    const label = to === 'tower0' && !here.exits.includes(to) ? '귀환 지름길 · 문턱도시' : exitLabel(here.id,to,state);
    const entry = to === 'forestEntrance' || (here.id === 'bellgate' && to === 'tower0') || (here.id === 'forestEntrance' && to === 'tower1');
    const isTarget = to === target && target !== here.id;
    const accessible = label === destination.name ? label+' 이동' : label;
    const floor = placeById[to].towerFloor;
    const locked = Number.isInteger(floor) ? canEnterFloor(state,floor).reason : '';
    return renderButton({
      action,
      className:'tower-btn secondary linked-chip'+(entry ? ' tower-entry' : '')+(isTarget ? ' is-target' : ''),
      attrs:`data-id="${h(to)}" data-turn="${state.turn}" aria-label="${h(locked ? label+' · '+locked : accessible)}"${locked ? ' title="'+h(locked)+'"' : ''}${state.pendingReply || locked ? ' disabled' : ''}`,
      contentHTML:`<span class="dossier-mono linked-arrow" aria-hidden="true">${dsIcon('arrow-up-right',{size:'xs',className:floor < here.towerFloor ? 'is-down' : ''})}</span><span>${h(label)}${locked ? ' · 잠김' : ''}</span>${isTarget ? `<span class="dossier-mono linked-target-tag">${themeLabel('[TARGET]', '[목적지]')}</span>` : ''}`,
    });
  }).join('');
}

function turnCaption(state) {
  return state.turn === 0 && !isCampaignOpening(state) ? '프롤로그' : gameNumber('turn',state.turn)+'턴';
}

function sceneRouteNav(state) {
  // 던전 안에서는 지도로 떠나지 않는다. 어귀나 끝자리에서 올라오는 행동으로 나온다.
  if (inOuterDungeon(state)) return '';
  return `<nav class="vx-scene-exits" aria-label="인접 장소로 이동"><span class="dossier-mono linked-k">${themeLabel('LINKED //', '이어진 길')}</span><div class="linked-list">${sceneExitButtons(state)}</div></nav>`;
}

function sceneLinkedActions(state) {
  // 던전 안에는 여관도 상점도 모닥불도 없다. 안내와 RP 집중만 남긴다.
  if (inOuterDungeon(state)) {
    return `<div class="linked-actions" role="group" aria-label="현재 구역 행동">${noticeCenterTrigger(state)}${rpFocusButton(state)}</div>`;
  }
  const disabled = state.pendingReply ? ' disabled' : '';
  const inspect = sceneAction(state);
  const inspectBtn = inspect
    ? renderButton({
      action:'inspect',
      className:'tower-btn linked-action-btn is-primary',
      attrs:`data-turn="${state.turn}"${disabled}`,
      contentHTML:`${icon('search')}<span>${h(inspect.label)}</span>`,
    })
    : '';
  const innBtn = townInnButton(state);
  // 도시(여관·내 거처가 있는 곳)에서는 모닥불 버튼을 숨기고, 거처·여관 창 안의 「낮잠자기」로 대체한다.
  const campfireBtn = innBtn ? '' : renderButton({
    action:'campfire-open',
    className:'tower-btn secondary linked-action-btn campfire-open',
    attrs:`data-turn="${state.turn}" aria-haspopup="dialog" title="모닥불에서 시간 보내기 · 다음 날까지 쉬기"${disabled}`,
    contentHTML:`${icon('flame')}<span>모닥불</span>`,
  });
  return `<div class="linked-actions" role="group" aria-label="현재 구역 행동">${renewalLayout()
    ? outerDungeonGateButton(state)+guildSceneButton(state)+inspectBtn+innBtn+townHomeButton(state)+campfireBtn+d3ShopButton(state)+scenePopupTriggers(state)+noticeCenterTrigger(state)
    : outerDungeonGateButton(state)+guildSceneButton(state)+inspectBtn+scenePopupTriggers(state)+innBtn+townHomeButton(state)+campfireBtn+noticeCenterTrigger(state)}${rpFocusButton(state)}</div>`;
}

export function sceneArtwork(state,{controls=true}={}) {
  const here = chartedPlace(state,placeById[state.place]);
  const heading = controls ? 'h1' : 'h2';
  const floorBadge = here.region || '연습층';
  const clockText = formatWorldClock(state);
  const weekday = worldWeekday(state);
  const weather = worldWeather(state);
  // 구역에 아직 그림이 없으면 마을 대표 그림을 쓴다.
  const sceneArt = sceneArtFor(state, here);
  return `<header class="vx-scene-art vx-scene-art-${h(here.id)} is-compact-banner scene-integrated-banner" data-scene-art="${h(here.id)}"${here.zoneId ? ' data-zone="'+h(here.zoneId)+'"' : ''}>
    ${sceneArt ? `<img src="${h(sceneArt)}"${artDims(sceneArt)} alt="${h(here.name)} 전경" fetchpriority="high">` : ''}
    <div class="scene-banner-scrim" aria-hidden="true"></div>
    <div class="scene-banner-inner">
      <div class="scene-banner-top">
        <div class="scene-banner-pills">
          <span class="scene-floor-pill dossier-mono" data-type-text="scene:region" data-type-value="${h(floorBadge)}">${h(floorBadge)}</span>
        </div>
        <div class="scene-banner-telemetry dossier-mono">
          <span class="vx-turn-count">${turnCaption(state)}</span>
          <span class="scene-tele-sep" aria-hidden="true">·</span>
          <span class="scene-world-clock"><span class="sr-only">게임 내 날짜와 시간 </span><span data-type-text="world:clock" data-type-value="${h(clockText)}">${h(clockText)}</span></span>
          <span class="scene-world-weekday" aria-label="${h(weekday)}요일" data-type-text="world:weekday" data-type-value="(${h(weekday)})">(${h(weekday)})</span>
          <span class="scene-tele-sep" aria-hidden="true">·</span>
          <span class="scene-world-weather" data-weather="${h(weather.id)}" title="현재 날씨 · ${h(weather.label)}">${icon(weather.icon)}<span data-type-text="world:weather" data-type-value="${h(weather.label)}">${h(weather.label)}</span></span>
        </div>
      </div>
      <div class="scene-banner-bottom">
        <div class="vx-scene-caption">
          <span class="dossier-mono sector-kicker">지금 머무는 곳</span>
          <${heading} data-type-text="scene:name" data-type-value="${h(here.name)}">${h(here.name)}</${heading}>
        </div>
        <p class="scene-banner-desc">${h(here.description)}</p>
      </div>
      ${controls ? `<div class="scene-banner-navigation">${sceneRouteNav(state)}${sceneLinkedActions(state)}</div>` : ''}
    </div>
  </header>`;
}

export function sceneReadingTools() {
  return `<div class="stage-reading-tools">
    <span id="stage-receiving-badge" class="stage-receiving-badge dossier-mono" hidden><i class="stage-receiving-dot" aria-hidden="true"></i><span data-receiving-label>받는 중</span></span>
    <div class="stage-font-picker" title="현재 장면 글자 크기"><span class="sr-only">현재 장면 글자 크기</span>${sceneFontSelectHTML(undefined, {compact: true})}</div>
  </div>`;
}

// 리뉴얼 왼쪽 위의 장소 포스터: 탑 안에서는 큰 층수, 탑 바깥에서는 큰 장소 이름.
export function scenePoster(state) {
  // 바깥 마을 던전 안에서는 몇 번째 방인지 큰 숫자로 보인다.
  const dungeon = outerDungeonPoster(state);
  if (dungeon) return dungeon;
  const here = chartedPlace(state,placeById[state.place]);
  const floor = Number.isInteger(here.towerFloor) ? here.towerFloor : null;
  const region = String(here.region || '');
  const zone = region.includes(' · ') ? region.split(' · ').at(-1) : region;
  const placeName = floor !== null ? String(here.name).replace(/^\d+층\s*/u,'') : here.name;
  const clock = formatWorldClock(state);
  const weather = worldWeather(state).label;
  if (floor !== null) {
    const ctx = floorSceneContext(state);
    const tag = ctx?.boss && !state.tower?.clearedFloors?.includes(floor) ? '<span class="scene-poster-tag">구역 보스</span>' : '';
    return `<section class="scene-poster is-floor" aria-label="지금 있는 곳">
      <div class="scene-poster-num"><span class="scene-poster-floor">${h(String(floor))}</span><span class="scene-poster-side"><span class="scene-poster-unit" role="img" aria-label="층">F</span>${tag}</span></div>
      <div class="scene-poster-rule" aria-hidden="true"></div>
      <h2 class="scene-poster-title">${h(zone || here.name)}${zone && placeName ? ` <span class="scene-poster-place">${h(placeName)}</span>` : ''}</h2>
      ${here.description ? `<p class="scene-poster-desc">${h(here.description)}</p>` : ''}
      <p class="scene-poster-meta">${h(clock.replace(' · ',' ('+worldWeekday(state)+') · '))} · ${h(weather)}</p>
    </section>`;
  }
  // 마을에서는 지금까지 오른 가장 높은 층을 보여 준다(예전의 「0 층 아래」는 뜻이 전해지지 않았다).
  const best = Math.max(0, Number(state.tower?.highestFloor) || 0, ...(state.tower?.clearedFloors || []));
  return `<section class="scene-poster is-place" aria-label="지금 있는 곳">
    <span class="scene-poster-kicker">${h(region || '탑 바깥')}</span>
    <h2 class="scene-poster-title">${h(here.name)}</h2>
    ${here.description ? `<p class="scene-poster-desc">${h(here.description)}</p>` : ''}
    <div class="scene-poster-rule" aria-hidden="true"></div>
    <div class="scene-poster-row"><p class="scene-poster-meta">${h(clock.replace(' · ',' ('+worldWeekday(state)+') · '))} · ${h(weather)}</p>${best > 0 ? `<span class="scene-poster-depth" title="지금까지 오른 가장 높은 층"><span class="scene-poster-depth-k">최고</span> <b>${h(String(best))}</b> 층</span>` : ''}</div>
  </section>`;
}

/** 리뉴얼 「들어서기」 표제에 쓸 정보. 탑의 층과 마을(거점 포함)에서 돌려주고, 연습층·던전 입구는 null. */
export function chapterInfo(state) {
  const here = chartedPlace(state,placeById[state.place]);
  if (!here) return null;
  const region = String(here.region || '');
  if (Number.isInteger(here.towerFloor) && here.towerFloor >= 1) {
    const ctx = floorSceneContext(state);
    return {kind:'floor', zone:(region.includes(' · ') ? region.split(' · ').at(-1) : region) || here.name, floor:here.towerFloor,
      boss:Boolean(ctx?.boss) && !state.tower?.clearedFloors?.includes(here.towerFloor), description:here.description || ''};
  }
  if (!region || here.id === 'forestEntrance') return null;
  const title = here.towerFloor === 0 ? String(here.name).replace(/^0층\s*/u,'') : here.name;
  return {kind:'town', zone:title, subtitle:region, description:here.description || ''};
}

/** 표제 화면의 날씨 한 줄: 계절 · 날씨 · 시간대. 탑 층(1층 이상)과 실내는 하늘이 없으니 날씨를 뺀다(메인 화면 햇빛과 같은 기준). */
export function chapterWeather(state) {
  if (!state?.clock) return null;
  let time, weather;
  try { time = worldTime(state); weather = worldWeather(state); } catch { return null; }
  const sky = !weather.indoor && !(Number(placeById[state.place]?.towerFloor) > 0);
  return {season: seasonOfMonth(time.month), period: time.period, label: sky ? weather.label : '', icon: sky ? weather.icon : ''};
}

/** 「새 날」 일력 표제에 쓸 오늘 날짜 · 등반 일차 · 지금 있는 곳. */
export function newDayInfo(state) {
  if (!state?.clock) return null;
  let time;
  try { time = worldTime(state); } catch { return null; }
  const here = chartedPlace(state, placeById[state.place]);
  const name = here ? (here.towerFloor === 0 ? String(here.name).replace(/^0층\s*/u,'') : here.name) : '';
  return {kind:'day', month:time.month, dayOfMonth:time.dayOfMonth, dayCount:time.day, hour:time.hour, zone:name || ''};
}

/** 지역 이동 표제 화면 배경에 쓸 현재 장소 일러스트 주소. */
export function chapterArt(state) {
  const here = chartedPlace(state, placeById[state?.place]);
  if (!here) return '';
  const sceneArt = sceneArtFor(state, here);
  if (!sceneArt) return '';
  const base = globalThis.document?.baseURI;
  return base ? new URL(String(sceneArt), base).href : String(sceneArt);
}

// 값이 바뀌면 숫자가 세어지고 막대가 따라 움직인다(play-motion의 숫자·범위 장치). data-d3-track은 증감 표시용.
function d3Meter(label, current, max, tone) {
  const cur = Number.isFinite(current) ? current : 0, top = Number.isFinite(max) && max > 0 ? max : 0;
  const pct = top ? Math.max(0, Math.min(100, Math.round(cur * 100 / top))) : 0;
  const key = 'd3:' + tone;
  return `<div class="d3-meter" data-tone="${tone}"${top ? ` data-number-range-for="${key}" data-number-range-max="${h(top)}"` : ''}><div class="d3-meter-row"><span>${h(label)}</span><span><b data-game-number="${key}" data-game-value="${h(cur)}" data-d3-track="${tone}" data-d3-value="${h(cur)}">${h(cur)}</b> / ${h(top)}</span></div>
    <div class="d3-meter-bar" aria-hidden="true"><i style="width:var(--play-number-level, ${pct}%)"></i><em style="left:var(--play-number-level, ${pct}%)"></em></div></div>`;
}

/** 리뉴얼 왼쪽 칸: 장소 포스터와 일행 카드. 다른 화면 결에서는 숨긴다. */
// 좌측 주인공 칸의 「현재 상태」: 걸려 있는 효과를 한곳에 모은다(수첩 · 능력의 '현재의 상태'와 같은 재료 + 전투 중 상태).
const DEBUFF = /피로|젖음|부상|중독|기절|속박|둔화|봉인|페널티|불능|감소|−\s*\d|-\s*\d/u;
function heroConditions(state, model) {
  const rows = [];
  const push = (kind, text, tone = 'info') => { if (text && !rows.some(row => row.text === text)) rows.push({kind, text, tone}); };
  for (const text of model.effects || []) push(DEBUFF.test(text) && !/안감|덮개|보호/u.test(text) ? '약화' : '강화', text, DEBUFF.test(text) && !/안감|덮개|보호/u.test(text) ? 'bad' : 'good');
  const inTower = Number.isInteger(placeById[state.place]?.towerFloor);
  if (inTower) {
    try {
      for (const note of environmentalCombatModifiers(state).notes || []) push('약화', note, 'bad');
      if (isGuardCharged(state)) push('강화', '반격 태세 · 다음 공격 +30%', 'good');
      const support = partyCombatSupport(state);
      if (support?.downed?.length) push('약화', '전투 불능 동료 · ' + support.downed.map(row => row.name).join(', '), 'bad');
      const view = combatRoundView(state);
      if (view?.shield) push('강화', '결계 · 받는 피해 −' + view.shield + '%', 'good');
    } catch { /* 전투 정보가 없는 층에서는 건너뛴다 */ }
  }
  for (const text of model.affinityPerks?.activeSummaryLines || []) push('인연', text, 'good');
  const count = rows.length;
  if (model.place?.environment) push('환경', model.place.environment);
  return {rows, count, bad: rows.filter(row => row.tone === 'bad').length};
}

/** 전직 · 각성 의식(d3-motion)이 지켜보는 값: 지금 직업 · 단계 · 배운 직업 수, 그리고 찍을 문장과 리본 글자. */
export function heroJobTrack(career) {
  if (!career) return '';
  const emblem = career.branch?.id || career.job?.id || '';
  const rite = Number(career.pioneer) > 0 ? '개척' : Number(career.jobStage) >= 3 ? '각성' : '전직';
  return ` data-d3-job="${h(career.job?.id || '')}" data-d3-job-stage="${Number(career.stage) || 0}" data-d3-job-count="${career.roster?.learned?.length || 0}" data-d3-job-emblem="${h(emblem)}" data-d3-job-title="${h(career.title || '')}" data-d3-job-rite="${rite}"`;
}

function heroBadges(state, model) {
  const {rows, count, bad} = heroConditions(state, model);
  const points = statGrowthView(state).available;
  const list = rows.map(row => `<li data-tone="${row.tone}"><span>${h(row.kind)}</span><p>${h(row.text)}</p></li>`).join('');
  return `<details class="d3-status${bad ? ' has-bad' : ''}" data-autoclose>
      <summary aria-label="현재 상태 ${count}개 보기"><b>${count}</b></summary>
      <div class="d3-status-pop" role="group" aria-label="현재 상태"><strong>현재 상태</strong>${list ? `<ul>${list}</ul>` : '<p class="d3-status-empty">걸려 있는 효과가 없다.</p>'}</div>
    </details>${points > 0 ? `<button type="button" class="d3-hero-points" data-act="d3-sheet" data-id="status" aria-label="투자할 수 있는 능력치 ${points}점 · 수첩 열기" data-tooltip="투자할 수 있는 능력치 ${points}점">능력치 +${h(points)}</button>` : ''}`;
}

// 리뉴얼 메인의 갈피 줄: 등반자 수첩 · 보급 · 안채 · 뒤뜰(단독 펼침 아코디언). 넓은 화면에서 윗줄 메뉴를 대신한다.
const MENU_PAGES = BOOK_TABS.map(([key,,label], i) => [key, 'ⅠⅡⅢⅣⅤ'[i], label]);
const SUPPLY_PAGES = [['bag','Ⅰ','가방'],['shop','Ⅱ','상점'],['bank','Ⅲ','은행'],['craft','Ⅳ','광맥 · 보급']];
const GUILD_PAGES = [['lounge','Ⅰ','휴게실'],['board','Ⅱ','게시판'],['training','Ⅲ','훈련장'],['press','Ⅳ','회보실']];
const HOUSE_PAGES = [['kitchen','Ⅰ','주방'],['wardrobe','Ⅱ','의상실'],['lab','Ⅲ','연구실']];
const YARD_PAGES = [['cats','Ⅰ','고양이 방'],['dogs','Ⅱ','강아지 방'],['garden','Ⅲ','텃밭'],['ranch','Ⅳ','목장'],['gate','Ⅴ','평상']];
function d3MenuOpenKey(yard) {
  const saved = globalThis.document?.documentElement?.dataset?.d3MenuOpen;
  if (saved === 'none') return 'none';
  if (saved === 'book' || saved === 'field' || saved === 'guild' || saved === 'house' || (saved === 'cat' && yard)) return saved;
  return 'book';
}
function d3Menu(state, model, {yard = false, activeBookTab = null} = {}) {
  const openKey = d3MenuOpenKey(yard);
  const due = bookDue(state, model);
  const points = statGrowthView(state).available;
  const settle = fieldQuestView(state).filter(quest => quest.status === 'ready').length;
  const unreadMail = visibleInbox(state).filter(m => m.openedAt === null).length;
  const pendingAppt = mailState(state).appointments.filter(a => a.status === 'proposed').length;
  const mailHint = unreadMail > 0 ? '새 편지 ' + unreadMail : pendingAppt > 0 ? '약속 제안 ' + pendingAppt : '';
  const hint = {
    job: points > 0 ? '남은 포인트 ' + points : due.job ? '전직할 수 있음' : '',
    quest: due.quest ? (settle > 0 ? '끝낼 임무 ' + settle : '할 일 있음') : '',
    annex: due.annex ? '오늘' : '',
    mail: mailHint,
  };
  const group = (key, label, en, sub, pagesHtml, hasDue = false) => {
    const open = openKey === key;
    return `<div class="d3-menu-group${open ? ' is-open' : ''}" data-menu-group="${key}">
      <button type="button" class="d3-menu-item" data-d3-menu-toggle="${key}" data-menu="${key}" aria-expanded="${open}" aria-controls="d3-menu-panel-${key}">
        <i class="d3-menu-mark" aria-hidden="true"></i>
        <span class="d3-menu-body"><span class="d3-menu-name"><b>${label}</b><em>${en}</em>${hasDue ? '<i class="d3-menu-dot d3-menu-head-dot" aria-hidden="true"></i>' : ''}</span><span class="d3-menu-sub">${sub}</span></span>
        <span class="d3-menu-chev" aria-hidden="true">${icon('chevron-down')}</span>
      </button>
      <div class="d3-menu-acc" id="d3-menu-panel-${key}"${open ? '' : ' inert'}><div class="d3-menu-acc-inner"><div class="d3-menu-pages">${pagesHtml}</div></div></div>
    </div>`;
  };
  const bookHasDue = Object.values(hint).some(Boolean);
  const bookPages = MENU_PAGES.map(([id,mark,label]) => `<button type="button" class="d3-menu-page" data-act="d3-sheet" data-id="${id}" aria-label="등반자 수첩 ${label}${hint[id] ? ' · ' + hint[id] : ''}" aria-pressed="${activeBookTab === id}"><i aria-hidden="true">${mark}</i><span>${label}</span>${hint[id] ? `<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"></i>${h(hint[id])}</span>` : ''}</button>`).join('');
  const supplyPages = SUPPLY_PAGES.map(([id,mark,label]) => `<button type="button" class="d3-menu-page" data-act="open-panel" data-id="field" data-field-tab="${id}" aria-haspopup="dialog" aria-label="보급 ${label}"><i aria-hidden="true">${mark}</i><span>${label}</span></button>`).join('');
  let guildGroup = '';
  {
    const gNav = guildNavSummary(state);
    const guildPages = GUILD_PAGES.map(([id,mark,label]) => {
      const count = gNav.byTab[id] || 0;
      const dueText = id === 'board' && count > 0 ? (gNav.hint === '붉은 핀' || gNav.hint === '의뢰 완료' || gNav.hint === '수매 납품' ? gNav.hint : `할 일 ${count}`)
        : id === 'training' && count > 0 ? '수련 가능'
        : id === 'press' && count > 0 ? (gNav.hint === '수당 정산' || gNav.hint === '원고 제출' ? gNav.hint : `정산 ${count}`)
        : '';
      const suffix = dueText ? ' · ' + dueText : '';
      const right = dueText ? `<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"></i>${h(dueText)}</span>` : '';
      return `<button type="button" class="d3-menu-page" data-act="open-panel" data-id="guild" data-guild-tab="${id}" aria-haspopup="dialog" aria-label="길드 ${label}${suffix}"><i aria-hidden="true">${mark}</i><span>${label}</span>${right}</button>`;
    }).join('');
    guildGroup = group('guild','길드','Guild','휴게실 · 게시판 · 훈련장 · 회보실', guildPages, gNav.total > 0);
  }
  let houseGroup = '';
  {
    const kReady = yard ? kitchenReadyCount(state) : 0;
    const labReady = labReadyCount(state);
    const labBusy = labBenches(state).filter(row => row.project && !row.done).length;
    const sewJob = yard ? sewingJob(state) : null;
    const wReady = sewJob?.done ? 1 : 0;
    const houseHasDue = kReady > 0 || labReady > 0 || wReady > 0;
    const activeHousePages = yard ? HOUSE_PAGES : [['lab','Ⅰ','연구실']];
    const housePages = activeHousePages.map(([id,mark,label]) => {
      const dueText = id === 'kitchen' && kReady > 0 ? '완료 ' + kReady
        : id === 'wardrobe' && wReady ? '재봉 완료'
        : id === 'lab' && labReady ? '완료 ' + labReady : '';
      const noteText = !dueText && id === 'lab' && labBusy ? '연구 ' + labBusy + '/3'
        : !dueText && id === 'wardrobe' && sewJob ? '재봉 중' : '';
      const suffix = dueText ? ' · ' + dueText : noteText ? ' · ' + noteText : '';
      const right = dueText ? `<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"></i>${h(dueText)}</span>`
        : noteText ? `<span class="d3-menu-note">${h(noteText)}</span>` : '';
      return `<button type="button" class="d3-menu-page" data-act="open-panel" data-id="house" data-house-tab="${id}" aria-haspopup="dialog" aria-label="안채 ${label}${suffix}"><i aria-hidden="true">${mark}</i><span>${label}</span>${right}</button>`;
    }).join('');
    houseGroup = group('house','안채','House',yard ? '주방 · 의상실 · 연구실' : '연구실 · 제작 · 강화', housePages, houseHasDue);
  }
  let yardGroup = '';
  if (yard) {
    const gReady = gardenReadyCount(state);
    const rOpen = ranchOpen(state);
    const rReady = rOpen ? ranchReadyCount(state) : 0;
    const gateDue = gateBadgeCount(state);
    const yardHasDue = gReady > 0 || rReady > 0 || gateDue > 0;
    const yardPages = YARD_PAGES.map(([id,mark,label]) => {
      const locked = id === 'ranch' && !rOpen;
      const dueText = id === 'garden' && gReady > 0 ? '수확 ' + gReady
        : id === 'ranch' && rReady > 0 ? '할 일 ' + rReady
        : id === 'gate' && gateDue > 0 ? '쪽지 ' + gateDue : '';
      const suffix = locked ? ' · 잠김' : dueText ? ' · ' + dueText : '';
      const right = locked ? '<span class="d3-menu-lock">잠김</span>'
        : dueText ? `<span class="d3-menu-due"><i class="d3-menu-dot" aria-hidden="true"></i>${h(dueText)}</span>` : '';
      return `<button type="button" class="d3-menu-page${locked ? ' is-locked' : ''}" data-act="open-panel" data-id="cat" data-yard-tab="${id}" aria-haspopup="dialog" aria-label="뒤뜰 ${label}${suffix}"><i aria-hidden="true">${mark}</i><span>${label}</span>${right}</button>`;
    }).join('');
    yardGroup = group('cat','뒤뜰','Yard','고양이 · 강아지 · 텃밭 · 목장 · 평상', yardPages, yardHasDue);
  }
  return `<div class="d3-menu-wrap"><nav class="d3-menu" aria-label="메뉴">
    ${group('book','등반자 수첩','Note','능력 · 장비 · 전직 · 인연 · 거처 · 편지함', bookPages, bookHasDue)}
    ${group('field','보급','Supply','가방 · 상점 · 은행 · 광맥 · 보급', supplyPages)}
    ${guildGroup}
    ${houseGroup}
    ${yardGroup}
  </nav><button type="button" class="d3-menu-more" data-d3-menu-more hidden aria-label="아래 메뉴 더 보기">${dsIcon('chevron-down',{size:'xs'})}<span>아래 메뉴 더 있음</span></button></div>`;
}

/** 리뉴얼 윗줄의 지갑: 가진 돈과 가방. 누르면 보급 창의 가방을 연다. */
export function topPurse(state) {
  const coins = moneyParts(state.field.coins, true).filter(unit => unit.id !== 'gem' || unit.amount > 0)
    .map(unit => `<span class="ds-currency__unit money-part" data-unit="${unit.id}"><span class="ds-currency__label money-name">${h(String(unit.label).replace(/화$/u,''))}</span><b>${h(unit.amount.toLocaleString('ko-KR'))}</b></span>`).join('');
  const quantity = fieldBagCount(state);
  return `<button type="button" class="top-purse d3-only" data-act="open-panel" data-id="field" data-field-tab="bag" aria-haspopup="dialog" aria-label="가방 열기, 소지품 ${h(quantity)}개" title="가방 (B)">${coins}<i class="top-purse-rule" aria-hidden="true"></i><span>가방<b>${h(quantity)}</b></span></button>`;
}

// 리뉴얼 메인 오른쪽 칸의 일행: 동행 넷까지. 누르면 그 사람의 기록이 열린다.
export function d3PartyPanel(state) {
  const names = partyRoster(state).travellers.filter(name => name !== state.player?.name).slice(0, 4);
  const mates = names.map(name => {
    const hp = companionHealth(state, name);
    const pct = hp?.maximum ? Math.max(0, Math.min(100, Math.round(hp.current * 100 / hp.maximum))) : 0;
    const grow = npcProgress(state, name);
    const xpPct = grow?.nextXp ? Math.max(0, Math.min(100, Math.round(grow.xp * 100 / grow.nextXp))) : 0;
    // 체력이 30% 아래면 「위험」, 0이면 「쓰러짐」을 이름 옆에 적는다(색만으로 알리지 않는다).
    const flag = !hp?.maximum ? '' : hp.current <= 0 ? 'down' : pct <= 30 ? 'low' : '';
    return `<button type="button" class="d3-mate" data-act="open-panel" data-id="companion" data-person="${h(name)}"${flag ? ` data-hp="${flag}"` : ''} aria-label="${h(name)} 인물 기록 열기${flag === 'down' ? ' · 쓰러짐' : flag === 'low' ? ' · 체력 위험' : ''}">
      <span class="d3-mate-face">${npcPortrait(name, state, {size: 's'})}</span>
      <span class="d3-mate-body"><span class="d3-mate-top"><strong>${h(name)}</strong>${flag ? `<em class="d3-mate-flag">${flag === 'down' ? '쓰러짐' : '위험'}</em>` : ''}${grow?.level ? `<span class="d3-mate-lv" aria-label="${h(grow.level)}레벨"><i aria-hidden="true">Lv</i><b>${h(grow.level)}</b></span>` : ''}</span>
      <span class="d3-mate-hp"${hp?.maximum ? ` data-number-range-for="d3:hp:${h(name)}" data-number-range-max="${h(hp.maximum)}"` : ''}><span>체력</span><span><b${Number.isFinite(hp?.current) ? ` data-game-number="d3:hp:${h(name)}" data-game-value="${h(hp.current)}" data-d3-track="hp:${h(name)}" data-d3-value="${h(hp.current)}"` : ''}>${h(hp?.current ?? '?')}</b> / ${h(hp?.maximum ?? '?')}</span></span>
      <span class="d3-meter-bar is-thin" aria-hidden="true"><i style="width:${pct}%"></i><em style="left:${pct}%"></em></span>
      <span class="d3-meter-bar is-xp" role="img" aria-label="경험치 ${xpPct}%"><i style="width:${xpPct}%"></i></span></span></button>`;
  }).join('');
  return `<section class="d3-party-panel d3-only" aria-label="일행">
    <header class="d3-party-head"><h3>일행</h3><i aria-hidden="true">Party</i><span aria-label="동행 ${names.length}명, 넷까지"><b>${names.length}</b> / 4</span></header>
    <div class="d3-mates">${mates || '<p class="d3-party-none">곁에 아무도 없다.</p>'}</div>
    <button type="button" class="d3-party-manage" data-act="open-panel" data-id="companion" aria-haspopup="dialog"><span>만남 · 동행 관리</span><span class="d3-party-to">수첩 Ⅲ${icon('chevron-right')}</span></button>
  </section>`;
}

export function d3Left(state, {yard = false, activeBookTab = null} = {}) {
  const model = hudStatusData(state);
  const res = playResourceValues(state);
  return `<aside class="d3-left" data-surface="stage" aria-label="지금 있는 곳과 등반자" data-slot="${h(state.id || '')}">
    ${scenePoster(state)}
    ${d3Menu(state, model, {yard, activeBookTab})}
    <section class="d3-party" aria-label="등반자">
      <div class="d3-hero-wrap">${heroBadges(state, model)}
      <button type="button" class="d3-hero" data-act="open-panel" data-id="character" aria-label="등반자 수첩 열기">
        <span class="d3-hero-face">${operatorPortrait(state.player)}</span>
        <span class="d3-hero-body">
          <span class="d3-hero-top"><strong class="d3-hero-name">${h(model.identity.name)}</strong><span class="d3-hero-lv" aria-label="${h(model.career.level)}레벨"><i aria-hidden="true">Lv</i><b data-d3-track="level" data-d3-kind="level" data-d3-value="${h(model.career.level)}">${h(model.career.level)}</b></span></span>
          <span class="d3-hero-job"${heroJobTrack(model.career)}>${h(model.career.title || '견습')}</span>
          ${d3Meter('체력', res.hp, res.maxHp, 'hp')}${manaSlotMeter(state,{className:'d3-meter'}) || d3Meter('마나', res.mp, res.maxMp, 'mp')}${model.progress?.max ? d3Meter('경험치', model.progress.current, model.progress.max, 'xp') : ''}
        </span>
      </button></div>
    </section>
  </aside>`;
}

const SHEET_TITLES = {status:'능력', quest:'임무', bag:'가방', job:'전직', gear:'장비', annex:'거처 · 일기', mail:'편지함'};
/** 리뉴얼에서 수첩을 창처럼 띄울 때 맨 위 머리줄. */
/** 수첩 머리말: 지금 펼친 갈피 이름을 붙인다. */
export function d3SheetKicker(statusTab = 'status') { return '등반자 수첩 · ' + (SHEET_TITLES[statusTab] || SHEET_TITLES[bookTab(statusTab)]); }

export function d3SheetHead(statusTab = 'status') {
  return `<header class="d3-sheet-head"><span class="d3-sheet-sigil" aria-hidden="true">${sigil('stat')}</span><div class="d3-sheet-title"><span class="d3-sheet-kicker">${h(d3SheetKicker(statusTab))}</span><h2>등반자</h2></div>
    <button type="button" class="ds-btn ds-btn--icon ds-btn--sm d3-sheet-close" data-act="d3-sheet-close" aria-label="수첩 닫기" title="닫기 (Esc)">${icon('x')}</button></header>`;
}

const DOCK = [...BOOK_TABS.map(([id,,label]) => [id, {status:'stat', annex:'home'}[id] || id, label]), ['bag','bag','가방']];
export function sceneDock(statusTab = 'status', notebookOpen = false, state = null) {
  const money = state ? renderMoney(state.field.coins, {all: true}) : '';
  const model = state && renewalLayout() ? hudStatusData(state) : null;
  const due = model ? bookDue(state, model) : {annex: state && residenceDue(state)};
  const selected = bookTab(statusTab);
  return `<nav class="scene-dock" aria-label="등반자 수첩 갈피">${money ? `<span class="scene-dock-money">${money}</span>` : ''}${DOCK.map(([id,mark,label]) =>
    // 가방은 수첩이 아니라 의뢰·보급 창의 가방 갈피를 연다.
    id === 'bag'
      ? `<button type="button" class="scene-dock-btn" data-act="open-panel" data-id="field" data-field-tab="bag" aria-haspopup="dialog" aria-label="가방" title="가방 (의뢰·보급)">${sigil(mark)}</button>`
      : `<button type="button" class="scene-dock-btn" data-act="d3-sheet" data-id="${id}" aria-label="${label}${due[id] ? ' · 할 일 있음' : ''}" title="${label}" aria-pressed="${notebookOpen && selected === id}">${sigil(mark)}${due[id] ? '<i class="scene-dock-dot" aria-hidden="true"></i>' : ''}</button>`).join('')}</nav>`;
}

// 입력줄에 명령을 적는 동안 보내면 무엇이 되는지 미리 알려 준다. 「/」만 적었으면 명령 단추를 가리킨다.
export function rpCommandHint(state) {
  const draft = String(state?.ui?.draft || '');
  if (isBareRpItemCommand(draft)) {
    const disabled=state.pendingReply ? ' disabled' : '';
    return '<div class="scene-mail-banner rp-command-hint" data-rp-command>'+
      '<span>물품 이름을 적고 필요한 항목만 채워 줘.<code class="rp-command-template">'+h(RP_ITEM_TEMPLATE)+'</code></span>'+
      '<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm scene-mail-banner-btn" data-act="rp-item-template" aria-controls="draft"'+disabled+'>양식 넣기</button></div>';
  }
  const read = readRpCommands(state, draft);
  if (read?.ooc) return '<div class="scene-mail-banner rp-command-hint" data-rp-command><span><b>OOC · 장면 밖 대화</b>　턴과 시간이 흐르지 않고, 인물의 기억이나 일지에 남지 않아.</span></div>';
  if (!read) return /(?:^|\s)\/[가-힣]{0,2}$/u.test(draft.trimEnd()) ? '<div class="scene-mail-banner rp-command-hint" data-rp-command><span>명령어 · 입력줄 아래 <b>명령</b> 단추에서 고르면 서술 속에 들어간다. 예: /이동 돛나루 · /대기 1시간 · /휴식 · /퀘스트</span></div>' : '';
  if (read.error) return '<div class="scene-mail-banner rp-command-hint is-error" data-rp-command><span>'+h(read.error)+'</span></div>';
  return '<div class="scene-mail-banner rp-command-hint" data-rp-command><span>보내면 <b>'+h(describeRpCommands(read))+'</b> · 명령 글자는 장면 글에서 빠진다.</span></div>';
}

export function insertRpItemTemplate(field) {
  if (!field || field.disabled || field.readOnly || !isBareRpItemCommand(field.value)) return false;
  field.value=RP_ITEM_TEMPLATE;
  const nameStart=RP_ITEM_TEMPLATE.indexOf(RP_ITEM_NAME_PLACEHOLDER);
  field.focus({preventScroll:true});
  field.setSelectionRange(nameStart,nameStart+RP_ITEM_NAME_PLACEHOLDER.length);
  field.dispatchEvent(new Event('input',{bubbles:true}));
  return true;
}

// 입력칸 뒤에 깔리는 뱃지 층. 글자는 비워 두고(투명) 명령 자리에만 뱃지 바탕을 그린다.
export function rpCommandBadgesHTML(state, text = state?.ui?.draft || '') {
  const value = String(text);
  const spans = rpCommandSpans(state, value);
  let out = '', at = 0;
  for (const span of spans) {
    out += h(value.slice(at, span.start))+'<mark class="rp-badge'+(span.bad ? ' is-bad' : '')+'" data-command="'+h(span.command)+'">'+h(value.slice(span.start, span.end))+'</mark>';
    at = span.end;
  }
  return out+h(value.slice(at))+'\u200b';
}

// 입력줄 위 띠의 「/명령」 단추와 고르는 목록. 고르면 쓰던 문장의 커서 자리에 명령이 들어간다.
// 위 띠는 자주 안 바꾸는 설정 칸이라 테두리 없는 DS 고스트 단추(30px)로 둔다. 펼침(aria-expanded)은 rp-commands.css가 그린다.
export function rpCommandTool(state) {
  const off = state.pendingReply ? ' disabled' : '';
  const items = RP_COMMANDS.map(row => '<li role="none"><button type="button" role="menuitem" tabindex="-1" data-act="rp-command-insert" data-command="'+h(row.sample)+'"'+off+'>'+
    '<span class="rp-badge is-menu">'+h(row.token)+'</span>'+(row.arg ? '<span class="rp-command-arg">'+h(row.arg)+'</span>' : '')+
    '<span class="rp-command-note">'+h(row.note)+'</span></button></li>').join('');
  return '<div class="rp-command-tool"><button type="button" class="ds-btn ds-btn--ghost ds-btn--sm rp-command-toggle" data-act="rp-command-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="rp-command-menu" title="명령어 넣기 — 서술 속에 넣으면 게임이 그대로 처리한다"'+off+'>'+
    '<span class="rp-command-slash" aria-hidden="true">/</span>명령</button>'+
    '<div class="rp-command-menu" id="rp-command-menu" hidden><p class="rp-command-menu-head" id="rp-command-menu-head">명령은 커서 자리에, ooc-는 맨 앞에 들어간다</p><ul role="menu" aria-label="명령어" aria-describedby="rp-command-menu-head">'+items+'</ul></div></div>'+
    '<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm rp-command-toggle" data-act="rp-ooc-open" aria-label="/ooc" aria-haspopup="dialog" title="장면 밖 대화 열기"'+off+'>'+
      '<span class="rp-command-slash" aria-hidden="true">/</span>ooc</button>';
}

export function mailDraftSuggestion(state) {
  const hint = rpCommandHint(state);
  if (hint) return hint;
  const intent = detectWriteMailIntent(state, state?.ui?.draft);
  if (!intent) return '';
  const extra = intent.recipient ? ` data-to="${h(intent.recipient)}"` : '';
  return `<div class="scene-mail-banner" data-mail-intent><span>✦ 편지함에서 바로 쓸 수 있다.</span><button type="button" class="ds-btn ds-btn--primary ds-btn--sm scene-mail-banner-btn" data-act="mail-open-intent"${extra}>${h(intent.label)}</button></div>`;
}

export function sceneView({state, companion, yard = false, statusTab = 'status', notebookOpen = false, bagCategory = 'all', bagItem = null, relationFilter = 'all', relationSort = 'score', bookPerson = null, bookPersonLoreTab = 'profile', bookGearWearer = null, annex = {}, mailUI = null, modelReady = false, editingLogId = null, confirmingRewind = null}) {
  const here = chartedPlace(state,placeById[state.place]);
  // 사용자 정의 속성 안의 url()은 그것을 쓰는 스타일 파일 기준으로 풀린다. 묶음 빌드에서도 맞도록 문서 기준 절대 주소로 바꾼다.
  const base = globalThis.document?.baseURI;
  const sceneArt = sceneArtFor(state, here);
  const artPath = sceneArt ? (base ? new URL(String(sceneArt), base).href : String(sceneArt)) : '';
  const art = artPath ? ` style="--scene-art:url('${h(artPath)}')"` : '';
  // .d3-grain: 바탕 그림 위의 노이즈 알갱이. 리뉴얼 결의 d3-theme.css만 켜고, 다른 결에서는 hidden으로 자리를 차지하지 않는다.
  const dungeon = inOuterDungeon(state);
  const hour = worldTime(state)?.hour ?? 12;
  const timeBand = hour < 5 || hour >= 21 ? 'night' : hour < 8 ? 'dawn' : hour >= 17 ? 'sunset' : 'day';
  const weatherId = worldWeather(state)?.id || 'clear';
  return `<div class="play-desk is-reading-layout${notebookOpen ? ' notebook-open' : ''}${dungeon ? ' is-outer-dungeon' : ''}" data-time-band="${h(timeBand)}" data-weather="${h(weatherId)}"${art}>
    <div class="d3-grain" hidden aria-hidden="true"></div>
    ${d3Left(state, {yard, activeBookTab:notebookOpen ? bookTab(statusTab) : null})}
    ${renewalLayout() ? renderClimberBook(state,statusTab,{open:notebookOpen,relationFilter,relationSort,person:bookPerson,personLoreTab:bookPersonLoreTab,gearWearer:bookGearWearer,annex,mailUI,modelReady}) : renderStatusNotebook(state,statusTab,{activeOnly:true,bagCategory,bagItem,relationFilter,relationSort,annex,mailUI,modelReady,posterHTML:d3SheetHead(statusTab)})}
    <section class="play-stage vx-scene dossier-panel scene-refined" aria-label="현재 탐사 장면">
      ${sceneArtwork(state)}
      ${scenePopovers(state)}
      ${noticeCenterPopover(state)}
      <article class="stage-reading" aria-labelledby="stage-reading-title">
        <h2 id="stage-reading-title" class="sr-only">${h(sceneReadingTitle(state))}</h2>
        ${guildSceneBanners(state,{actions:!renewalLayout()})}
        ${newsBellBanner(state)}
        ${sceneEncounterBars(state)}
        ${dungeon && !renewalLayout() ? outerDungeonDock(state) : ''}
        <div id="scene-reading-scroll" class="stage-prose" data-logscroll tabindex="0" aria-label="장면 서술과 대화">${dungeon ? outerDungeonStrip(state) : ''}${sceneStoryBody(state,companion,'discover-city',{editingLogId,confirmingRewind,toolbarHTML:sceneReadingTools(),padOutside:renewalLayout()})}</div>
        <button type="button" class="scene-jump-bottom" data-scene-jump-bottom hidden aria-label="최신 장면으로 이동"><span class="sjb-dot" aria-hidden="true"></span><span class="sjb-icon" aria-hidden="true">${dsIcon('chevron-down',{size:'xs'})}</span><span data-scene-jump-label>최신 장면으로</span></button>
      </article>
      <div class="d3-actions" data-d3-actions>${renewalLayout() ? (dungeon ? outerDungeonDock(state) : sceneActionCards(state)) : ''}</div>
      <div id="reply-telemetry" class="reply-telemetry" aria-live="polite" hidden></div>
      <div data-mail-intent-host>${mailDraftSuggestion(state)}</div>
      ${sceneWriter(state)}
      <div id="reply-controls" class="reply-controls" aria-label="장면 응답 상태"></div>
    </section>
    <aside id="play-tool" class="play-tool" aria-label="경로도 및 현장 대면"></aside>
    ${sceneDock(statusTab,notebookOpen,state)}
  </div>`;
}

function statRow(label, value) {
  return `<div><dt>${h(label)}</dt><dd>${h(value)}</dd></div>`;
}

function archiveDisclosure(label, body) {
  return renderDisclosure({summary:label,bodyHTML:'<div class="archive-prose">'+body+'</div>'});
}

function bondArchive(records) {
  if (!records.length) return '';
  const rows = records.map(({people,note}) => statRow(people.join(' · '),note)).join('');
  return archiveDisclosure('이번 원정에서 쌓은 인연', '<dl class="vx-facts">'+rows+'</dl>');
}

export function companionView({state, places, selectedCompanion=null}) {
  const roster=partyRoster(state);
  const focus=state.encounter || state.companion || roster.travellers[0];
  const profileNames=roster.present.filter(name=>name===focus || roster.travellers.includes(name));
  const showPicker=roster.travellers.length > 1;
  const hasSelection=profileNames.length > 1 && profileNames.includes(selectedCompanion);
  const person=partyPerson(hasSelection ? selectedCompanion : focus,state);
  const controls=partyControls(state,!showPicker && profileNames.length > 1 ? profileNames : []);
  const locals = roster.known.map(name=>metCityNpc(state,name)).filter(Boolean)
    .map(npc=>({...npc,background:npc.profile.background}));
  const previous=[...metTowerNpcs(state),...locals].filter(npc=>npc.name!==person?.name);
  const expeditionArchive = previous.length ? archiveDisclosure('원정에서 만난 인물',
    previous.map(npc=>archiveDisclosure([npc.name,npc.role,npc.gender].join(' · '),paragraphs(npc.background.join('\n\n')))).join('')) : '';
  if (!person) return '<section class="vx-sheet vx-partner">'+controls+expeditionArchive+'</section>';
  const here = places.find(place => place.id === state.place);
  const latest = state.log.findLast(entry => entry.role === 'companion' && sceneSpeaker(entry,state) === person.name &&
    (!state.pendingReply || entry.turn !== state.pendingReply.turn));
  const affinity=characterAffinities(state).get(person.name);
  const introduced=storyIntroduction(state,person.name);
  const travelling=roster.travellers.includes(person.name);
  const compHealth=travelling ? companionHealth(state,person.name) : null;
  const alive=!travelling || (compHealth?.current ?? 0) > 0;
  const field = person.canon ? fieldView(state) : null;
  const compEquip = field?.companionEquipment?.find(entry => entry.name === person.name) || null;
  const companionGearHTML = compEquip && (travelling || compEquip.equippedCount > 0)
    ? `<div class="companion-gear-wrap">${equipmentPanel(compEquip.slots, field.revision, state.pendingReply, {
        person: person.name,
        title: `${person.name} 착용 장비`,
        canEquip: compEquip.canEquip,
        lockReason: compEquip.reason,
        summary: compEquip.summary,
        detailPrefix: `ceq-${person.name}`,
      })}</div>`
    : '';
  const details = [];
  if (person.craft && (!introduced || person.expedition || castIdentityKnown(state,person.name))) {
    details.push(archiveDisclosure('인물 배경',paragraphs(person.craft)));
  }
  if (!introduced && person.appearance) details.push(archiveDisclosure('외견',paragraphs(person.appearance)));
  if (!introduced && person.manner) details.push(archiveDisclosure('행동 양식',paragraphs(person.manner)));
  const bonds = expeditionBonds(state).filter(record=>record.people.includes(person.name));
  if (bonds.length) details.unshift(bondArchive(bonds));
  if (person.progression) details.unshift(archiveDisclosure('도시록 · 원정에서 맡는 일', paragraphs(person.progression.note)));
  const tree=innateTree(person.name);
  if (tree) {
    const level=npcProgress(state,person.name).level;
    const labels={attack:'기본 공격',role:'역할기',ability:'이능기'};
    const skills=tree.paths.map(({slot,name,action,rule,upgrade})=>{
      const status=level>=upgrade.level ? '습득' : '미습득';
      return '<p><b>'+h(labels[slot]+' · '+name)+'</b><br>'+h(action+' '+rule)+
        '<br>↳ <b>'+h('Lv.'+upgrade.level+' '+upgrade.name+' · '+status)+'</b> '+h(upgrade.bonus)+'</p>';
    }).join('');
    details.unshift(archiveDisclosure('고유 스킬 트리 · '+tree.title+' · Lv.'+level,skills+paragraphs(tree.limit)));
  }
  if (!introduced && person.canon) {
    const stories=personalStoryReading(person.name,affinity,'partner',state);
    if(stories) details.unshift(stories);
  }
  if (!introduced && person.speech.length) details.push(archiveDisclosure('말투 샘플',
    (person.voice ? paragraphs(person.voice) : '')+person.speech.map(line => `<blockquote>${h(cleanSpeechSample(line))}</blockquote>`).join('')));
  for (const relation of introduced ? [] : person.relationships) {
    details.push(archiveDisclosure('등반 전 인연 · ' + relation.name, relation.paragraphs.map(paragraphs).join('')));
  }
  return `<section class="vx-sheet vx-partner">
    ${showPicker ? companionProfilePicker(profileNames,person.name) : ''}
    <header class="companion-profile" data-companion-profile="${h(person.name)}"${hasSelection ? ' data-profile-selected' : ''}><div class="vx-person-head"><div class="vx-person-avatar">${npcPortrait(person.name,state,{size:'m'})}</div>
      <div class="vx-person-title"><p class="companion-focus">${person.name===focus ? icon('chat')+'대화 상대' : icon('users')+'동반자'}</p>
        <h3 tabindex="-1" class="vx-person-name">${h(person.name)}</h3>
        <p class="vx-person-role">${[person.gender,person.age,introduced ? '장면에서 만난 인물' : person.role,person.progression && castCareerLabel(person.progression)].filter(Boolean).map(h).join(' · ')}</p>
        <p class="companion-where">${icon('location-filled')}${h(here.name)}</p>
      </div>
      <span class="ds-badge ds-badge--status companion-status" data-tone="${travelling ? 'success' : 'info'}">${travelling ? '동행 중' : '대화 중'}</span></div>
      ${affinity ? `<section class="vx-affinity" aria-label="등반자와의 관계">${affinityReading(affinity,{showNext:true,travelling,alive})}</section>` : ''}
    </header>
    ${controls}
    ${companionGearHTML}
    ${travelling ? npcGrowthPanel(state,person.name) : ''}
    ${latest ? `<section class="vx-last-words"><h4>${icon('blockquote')}최근 장면 속 대사</h4><blockquote>${h(latest.text)}</blockquote></section>` : ''}
    ${introduced?.evidence ? archiveDisclosure('첫 만남',paragraphs(introduced.evidence)) : ''}
    ${details.length ? '<section class="companion-record"><h4>'+icon('notebook')+'인물 기록</h4>'+details.join('')+'</section>' : ''}
    ${affinity ? archiveDisclosure('동행 단계별 패시브 혜택', affinityPerkRoadmap(affinity, {travelling, alive})) : ''}
    ${affinity ? archiveDisclosure('관계 변화 안내','<p>함께 현장 사건을 겪거나 협력을 시작하면 2점, 파티에서 연속으로 24시간 동행할 때마다 2점이 올라. 이런 자연 상승은 한 사람당 게임 하루 최대 6점이야.</p><p>상대가 답한 새로운 대화는 1점, 감사나 격려처럼 마음을 전한 대화는 2점이야. 자연 상승과 대화·롤플레잉·화해를 모두 합쳐 하루 최대 10점까지 올라. 한도는 게임 시각 00:00에 갱신돼.</p><p>모욕과 배신은 신뢰를 낮추고, 사과와 화해는 관계를 회복해. 90점부터는 절친이고 100점이 만점이야. 연인은 두 사람이 서로 사귀기로 한 장면에서 기록돼.</p>') : ''}
    ${expeditionArchive}
    ${person.canon ? actionLink('도시록에서 인물 기록 열기','https://tommotomo.github.io/NPSC-Tower-Atlas/#people/'+encodeURIComponent(person.name),{newTab:true,glyph:'arrow-up-right'}) : ''}
  </section>`;
}

export function characterView({state, editDraft = null, editOrigin = null, busy = false, editTab = 'basic'}) {
  const player = state.player;
  const career = getJobView(state);
  if (editDraft) {
    return `<section class="vx-sheet vx-character climber-sheet is-editing">
      ${playerEditor({player:editDraft,origin:editOrigin || player,mode:'edit',currentLevel:career.level,activeTab:editTab})}
    </section>`;
  }
  const field = fieldView(state);
  const here = chartedPlace(state,placeById[state.place]);
  const occupation = career.job || !player.sheet?.job ? career.title : '등반 전 생업 · '+player.sheet.job;
  const {hp,maxHp,mp,maxMp} = playResourceValues(state);
  const {travellers,helpers} = partyRoster(state);
  const editDisabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
  const resources = [
    {id:'hp',label:'체력',current:hp,max:maxHp},
    {id:'mp',label:'마나',current:mp,max:maxMp},
    {id:'xp',label:'원정 XP',current:career.xp,max:career.nextXp},
  ];
  const readings = resources.map(({id,label,current,max}) => id==='mp' && manaSlotMeter(state) ? `<div class="climber-reading" data-pool="mp">${manaSlotMeter(state)}</div>` : `<div class="climber-reading" data-pool="${id}">
    <dt>${label}</dt><dd>${id==='xp' && !max ? '최고 레벨' : `<b>${h(current)}</b>${max!=null ? ` <small>/ ${h(max)}</small>` : ''}`}</dd>
    ${max>0 ? `<progress aria-hidden="true" max="${h(max)}" value="${h(current)}"></progress>` : ''}
  </div>`).join('');
  return `<section class="vx-sheet vx-character climber-sheet">
    <header class="climber-id">
      ${here.art ? `<img class="climber-landscape" src="${h(here.art)}"${artDims(here.art)} alt="" decoding="async">` : ''}
      <div class="vx-person-avatar climber-avatar">${operatorPortrait(player)}</div>
      <div class="climber-identity">
        <p class="climber-career"><span aria-label="레벨 ${h(career.level)}">LV. ${h(career.level)}</span>${h(occupation)}</p>
        <h3 class="climber-name">${h(player.name)}</h3>
        ${player.sheet?.title ? `<p class="climber-epithet">${h(player.sheet.title)}</p>` : ''}
        <p class="climber-place">${icon('location-filled')}${h(here.name)}</p>
      </div>
      <div class="climber-head-actions">
        ${renderButton({action:'edit-player',glyph:'adjustments',className:'climber-edit-btn',
          attrs:'aria-label="등반자 프로필 편집"' + editDisabled,contentHTML:'<span>프로필 편집</span>'})}
        ${renderButton({action:'open-panel',glyph:GAME_SETTINGS_ICON,className:'climber-settings',
          attrs:'data-id="settings" aria-label="등반 기록 설정" title="등반 기록 설정"',contentHTML:'<span class="sr-only">등반 기록 설정</span>'})}
      </div>
    </header>
    <dl class="climber-readings" aria-label="현재 원정 상태">${readings}</dl>
    <div class="climber-supplies">
      <section class="climber-company">
        <div class="climber-company-icon" aria-hidden="true">${icon('users')}</div>
        <dl><div><dt>동행 중인 인물</dt><dd>${h(travellers.join(', ') || '혼자 이동')}</dd></div>${helpers.length ? statRow('현장 협력 중',helpers.join(', ')) : ''}</dl>
        <small>${h(partySizeText(travellers))}</small>
      </section>
      <section class="climber-bag"><h4>${icon('stack')}가방</h4>${bagSummary(field)}</section>
    </div>
    <section class="climber-profile" aria-label="등반자 프로필">
      <div class="climber-heading-row">
        <h4 class="climber-heading">${icon('notebook')}등반자 프로필</h4>
        ${actionButton('편집','edit-player','','climber-heading-edit','aria-label="등반자 프로필 편집"' + editDisabled)}
      </div>
      ${playerAnswers(player,career.level)}
    </section>
    ${jobRecordSection(state)}
    <div class="character-loadout">${equipmentPanel(field.equipment,field.revision,state.pendingReply)}</div>
  </section>`;
}

function romanticArchiveSection(state) {
  const partners = [...activeRomanticPartners(state).keys()];
  if (!partners.length) return '';
  const cards = partners.map(person => {
    const dossier = buildRomanticMemoryDossier(state, person, {maxArchiveLines: 8});
    if (!dossier) return '';
    const rows = [];
    rows.push(`<li><strong>약혼·결혼 반지:</strong> ${h(dossier.ringStatus)}</li>`);
    if (dossier.vowsAndMilestones?.length) {
      rows.push(`<li><strong>서약·이정표:</strong> ${h(dossier.vowsAndMilestones.join(' / '))}</li>`);
    }
    if (dossier.giftsExchanged?.length) {
      rows.push(`<li><strong>기억 중인 선물 (${dossier.giftsExchanged.length}종):</strong> ${h(dossier.giftsExchanged.join(' · '))}</li>`);
    }
    if (dossier.placesTraveledTogether) {
      const t = dossier.placesTraveledTogether;
      if (t.citiesAndVillages?.length) {
        rows.push(`<li><strong>함께 여행·방문한 곳 (${t.citiesAndVillages.length}곳):</strong> ${h(t.citiesAndVillages.join(' · '))}</li>`);
      }
      if (t.towerJourney) {
        rows.push(`<li><strong>함께 오른 탑:</strong> ${h(t.towerJourney)}</li>`);
      }
    }
    if (dossier.chronicleArchive?.length) {
      rows.push(`<li><strong>보존된 옛 장 기억 (${dossier.chronicleArchive.length}줄):</strong> ${h(dossier.chronicleArchive.join(' / '))}</li>`);
    }
    const giftCount = dossier.giftsExchanged?.length || 0;
    const placeCount = dossier.placesTraveledTogether?.citiesAndVillages?.length || 0;
    return renderDisclosure({
      className: 'journal-exchange chronicle-note romantic-memory-dossier',
      attrs: `data-romantic-memory-person="${h(person)}"`,
      summaryHTML: `<strong>${h(person)} · ${h(dossier.stage)}</strong><span>${h(`선물 ${giftCount}종 · 동반 여행지 ${placeCount}곳 · 확장 문맥 활성`)}</span>`,
      bodyHTML: `<div class="archive-prose"><ul class="chronicle-lines">${rows.join('')}</ul></div>`,
    });
  }).filter(Boolean).join('');
  if (!cards) return '';
  return archiveDisclosure(`연인 영구 기억 원장 (${partners.length}명)`, cards);
}

function chronicleArchive(state, {summaryBusy = false, modelReady = false} = {}) {
  const chronicle = chronicleState(state);
  const chapters = chronicle.chapters || [];
  const expeditions = outerDungeonChronicle(state);
  const notesEntries = Object.entries(chronicle.characterNotes || {})
    .filter(([, entry]) => Array.isArray(entry?.lines) && entry.lines.length)
    .sort((a, b) => (b[1].throughTurn || 0) - (a[1].throughTurn || 0) || a[0].localeCompare(b[0], 'ko'));
  const manualSpan = pendingChapterSpan(state, {force: true});
  const canManual = Boolean(manualSpan && modelReady && !summaryBusy && !state.pendingReply);
  const triggerLabels = {interval: '구간 요약', floor: '층 이동', manual: '수동 요약'};
  const romanticHtml = romanticArchiveSection(state);

  const chaptersHtml = chapters.length
    ? chapters.slice().reverse().map(ch => {
      const places = ch.places?.length ? ` · ${ch.places.join(' → ')}` : '';
      const kind = triggerLabels[ch.trigger] || '장 요약';
      const items = ch.lines.map(line => `<li>${h(line)}</li>`).join('');
      return renderDisclosure({
        className: 'journal-exchange chronicle-chapter',
        attrs: `data-chronicle-chapter="${h(ch.id)}"`,
        summaryHTML: `<strong>제${h(ch.index)}장 · ${h(ch.title)}</strong><span>${h(`${ch.fromTurn}~${ch.toTurn}턴 · ${kind}${places}`)}</span>`,
        bodyHTML: `<div class="archive-prose"><ul class="chronicle-lines">${items}</ul></div>`,
      });
    }).join('')
    : '<p class="vx-empty">아직 정리된 장 요약이 없어. AI 모드에서 25턴이 쌓이거나 층을 넘으면 자동으로 정리돼.</p>';

  const notesHtml = notesEntries.length
    ? notesEntries.map(([person, entry]) => renderDisclosure({
      className: 'journal-exchange chronicle-note',
      attrs: `data-chronicle-person="${h(person)}"`,
      summaryHTML: `<strong>${h(person)}</strong><span>${h(`${entry.throughTurn}턴 기준 · ${entry.lines.length}줄`)}</span>`,
      bodyHTML: `<div class="archive-prose"><ul class="chronicle-lines">${entry.lines.map(line => `<li>${h(line)}</li>`).join('')}</ul></div>`,
    })).join('')
    : '<p class="vx-empty">아직 인물이 따로 기억해 둔 쪽지가 없어. 장 요약이 쌓이면 함께 겪은 일과 주고받은 편지가 인물별로 정리돼.</p>';

  const actionBtn = manualSpan && modelReady
    ? `<div class="settings-actions">${actionButton(
      summaryBusy ? '장 요약 작성 중…' : `지금까지의 구간 요약하기 (${manualSpan.fromTurn}~${manualSpan.toTurn}턴)`,
      'summarize-chapter', 'book', 'ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary',
      canManual ? '' : ' disabled',
    )}</div>`
    : '';

  if (!chapters.length && !notesEntries.length && !romanticHtml && !actionBtn && !expeditions.length) return '<div data-journal-chronicle></div>';
  const expeditionHtml = expeditions.map(entry => renderDisclosure({
    className: 'journal-exchange chronicle-chapter',
    attrs: `data-chronicle-expedition="${h(entry.id)}"`,
    summaryHTML: `<strong>${h(entry.name)}</strong><span>${h(entry.turn)}턴 · 끝자리</span>`,
    bodyHTML: `<div class="archive-prose"><p>${h(entry.text)}</p></div>`,
  })).join('');

  return `<div data-journal-chronicle>
    ${romanticHtml}
    ${expeditionHtml ? archiveDisclosure('원정 연대기',expeditionHtml) : ''}
    ${archiveDisclosure(`장(章) 요약 (${chapters.length}장)`, `${actionBtn}${chaptersHtml}`)}
    ${archiveDisclosure(`인물별 기억 쪽지 (${notesEntries.length}명)`, notesHtml)}
  </div>`;
}

export function journalView({ state, places, search, summaryBusy = false, modelReady = false }) {
  const {travellers,helpers}=partyRoster(state);
  const visited = new Set(state.visited);
  const milestones = state.log.filter(entry => entry.role === 'roll' || entry.role === 'system').slice().reverse();
  const records = milestones.length ? historyList('journal-events',state.id,milestones,entry => {
    const at = places.find(place => place.id === entry.place);
    return `<li${entry.itemId ? ` data-item-id="${h(entry.itemId)}"` : ''}><div><small>${h(at?.name || '연습층')} · ${h(entry.turn ?? 0)}턴</small><b>${entry.role === 'roll' ? '주사위 판정' : '등반 기록'}</b></div><p>${h(entry.text)}</p></li>`;
  },{tag:'ol',className:'vx-records'}) : '';
  const route = places.filter(p => visited.has(p.id)).map(p => `<li>${h(chartedPlace(state,p).name)}${p.id === state.place ? '<small>현재 위치</small>' : ''}</li>`).join('');
  return `<section class="vx-sheet vx-journal">
    <div class="journal-log-rail">
      ${journalArchive(state,search)}
      ${chronicleArchive(state,{summaryBusy,modelReady})}
      ${bondArchive(expeditionBonds(state))}
    </div>
    <div data-journal-facts data-surface="parchment"><div class="vx-sheet-columns"><section><h3>조사 기록</h3><dl class="vx-facts">${statRow('목표', objective(state))}${statRow('동행',(travellers.join(', ') || '혼자 이동')+' · '+partySizeText(travellers))}${helpers.length ? statRow('현장 협력',helpers.join(', ')) : ''}${statRow('준비실 도면', state.practice?.prepared ? '확인함' : '미확인')}</dl><h3 class="vx-sub-heading">방문한 지점</h3><ul class="vx-visited">${route}</ul></section>
    <section><h3>판정과 사건</h3>${records ? records : '<p class="vx-empty">조사 결과와 획득한 보상이 여기에 기록돼.</p>'}</section></div>
    <nav class="field-journal-links" aria-label="일지 바로가기">
      ${actionButton('현재 의뢰','open-panel','book','ds-btn ds-btn--secondary ds-btn--sm link-btn','data-id="field" data-field-tab="quests"')}
      ${actionLink('탑의 도시록 열기','https://tommotomo.github.io/NPSC-Tower-Atlas/',{newTab:true,className:'ds-btn ds-btn--secondary ds-btn--sm link-btn'})}
    </nav>
    </div>
  </section>`;
}
