import {stepItemPage,setItemPage,resetItemPages} from './ui/item-pages.js';
import {renderClimberBook,renderClimberBookPatch,bookTab} from './ui/climber-book.js';
import {changeResidenceView,createDiaryWriter,diaryTarget,freshResidence,rememberResidenceInput,syncResidence} from './ui/residence-actions.js';
import {diaryDraftKey} from './ui/residence-diary.js';
import {bindHistoryPages,historyPageVersion} from './ui/history-pages.js';
import {bindScenePopovers} from './ui/scene-popovers.js';
import {initPlannerNote, plannerStripHTML} from './ui/planner-note.js';
import {bindNoticeCenter, collectNewSystemLogNotices, setNoticeStoreContext} from './ui/notice-center.js';
import {confirmSceneTravel} from './ui/scene-travel.js';
import {findVoyageRoute} from './game/voyage-routes.js';
import {cityActions} from './game/city-exploration.js';
import {inSpecialRoom,mapSideRooms,roomTripTarget} from './game/special-rooms.js';
import {inNpcRoom,mapNpcRooms,npcRoomTripTarget} from './game/tower-npc.js';
import {districtById,districtGoId,districtTripTarget,inDistrict,mapDistricts} from './game/districts.js';
import {chooseOuterDungeonEntry, inOuterDungeon, outerDungeonMapPanel} from './ui/outer-dungeon.js';
import {homeLeaveNotice} from './game/home-city.js';
import {adventureDay,worldWeekday, correctWorldClock,formatWorldClock,worldWeather} from './game/world-clock.js';
// Define <wa-select> before the first render. A deferred import let every saved
// model's <wa-option> paint as plain stacked text until the chunk arrived.
import './ui/scene/vendor/components/select.js';
import {derivedView, withDerivedCache} from './game/derived-cache.js';
import {createAccountAnswerCache} from './game/account-answer-cache.js';
import {regenerationGuidanceReserve,withRegenerationGuidance} from './game/regeneration-guidance.js';
import {promptRegeneration,dismissRegenerationDialog} from './ui/regeneration-dialog.js';
import {deleteTurnAnswer} from './game/turn-answer.js';
import {applyRewindUndoSnapshot, captureRewindUndoSnapshot, turnDomainChanges, mergeTurnCheckpoint, rewindToBeforeTurn} from './game/turn-rewind.js';
import {createCharacterStart} from './game/character-start.js';
import {openGameStore} from './game/game-store.js';
import {accountConfig} from './game/account-config.js';
import {createAccountFlow} from './ui/account-flow.js';
import {createAccountModelClient} from './game/account-model-client.js';
import {readOoc,readRpCommands} from './game/rp-commands.js';
import {answerOoc} from './game/ooc.js';
import {openOocDialog} from './ui/ooc-dialog.js';
import {createAccountHistory} from './game/account-history.js';
import {MAX_BACKUP_BYTES} from './game/save-backup.js';
import {mountModelSettings, unmountModelSettings} from './ui/model-settings.js';
import {advanceScene, buildSceneRequest, discardPendingScene, finishScene, needsSceneModel, campaignEntry, travelFromDeclaration, needsOpeningChoice, forkOpeningChoice, completedSceneTarget, buildCompletedSceneRequest, replaceCompletedScene} from './game/reply-turn.js';
import {createReplyTiming} from './game/reply-timing.js';
import {openingRegenerationToken,buildRegenerateOpeningRequest,applyRegeneratedOpening} from './game/profile-opening.js';
import {getComposerChoices} from './game/choices.js';
import {fieldView, fieldQuestView, performFieldAction} from './game/field-kit.js';
import {activeEncounterDetails, floorSceneContext} from './game/floor-world.js';
import {getJobView} from './game/job-system.js';
import {matchingJobQuestSkillStep} from './game/job-quests.js';
import {combatEngaged,combatLoadout,setCombatLoadout,setCombatDirectiveDraft,usesLegacyCombatRules} from './game/combat-rules.js';
import {combatRecoveryActionId} from './game/expedition-combat.js';
import {setCombatComboDraft,setCombatPlanDraft,setCombatTacticDraft} from './game/combat-round.js';
import {canEnterFloor} from './game/tower-db.js';
import {seasonalFloorForZone} from './game/expedition.js';
import {travelExits,visitedTravelRoute} from './game/travel-exits.js';
import {PLACES, createGame, deleteLogEntry, editLogEntry, isEditableLogEntry, isRpFocusMode, updatePlayerProfile} from './game/engine.js';
import {changeParty, partyRoster, removeMetPerson, scenePerson} from './game/party.js';
import {storyQuestionFor} from './game/personal-stories.js';
import {startPatronageScene} from './game/companion-patronage.js';
import {playerEdits} from './game/player-profile.js';
import {applyStartPartyPick, campaignStartView, focusPartyMember, readPartyStart, readPartyAction, selectedCompanionName, syncPartyPicker} from './ui/party-controls.js';
import {exitLabel, objective, sceneView, setActionsOpen, createView, characterView, journalView, companionView, chapterArt, chapterInfo, chapterWeather, newDayInfo, d3SheetKicker, topPurse, d3PartyPanel, insertRpItemTemplate, rpCommandBadgesHTML, mailDraftSuggestion, composerSendContent} from './ui/views.js';
import {bindPresencePopover, focusPresenceCard, objectiveTargetRoom, openPresencePopover, renderPresenceIntelPanel, selectPresencePickerPerson, setPresenceConfirmation, showToast} from './ui/tactical-intel.js';
import {bindPlayerEditor, readPlayerForm, onPlayerResourceInput, validatePlayerForm} from './ui/player-editor.js';
import {selectStatusTab} from './ui/status-notebook.js';
import {statusData} from './ui/status-data.js';
import {focusAfterEquipmentAction} from './ui/equipment.js';
import {applyNotebookJobAction,applyTraitAction,applyVowAction} from './ui/job-notebook.js';
import {applyStatInvestment,applyStatReset,focusInvestedStat} from './ui/stat-allocation.js';
import {bindJournalSearch,confirmTurnAnswerDeletionModal,refreshOpenJournal,resolveTurnRewindTarget} from './ui/scene-archive.js';
import {confirmDialog} from './ui/confirm-dialog.js';
import {logParagraphRange, resolveLogEntryDeletion} from './ui/log-edit.js';
import {bindMapPanning, chartedPlace, findMapMatch, mapTravelPlan, routeButtonLabel, mapPlaces, mapZoomLevels, readMapPosition, renderMap, restoredRouteNote, restoreMapPosition, revealMapSelection} from './ui/map.js';
import {bindModelPicker, formatTelemetryElapsed, modelPicker, replyControls, replyTelemetry, telemetryPhase} from './ui/reply-controls.js';
import {combatSfxForJob, combatSfxForTurn, looksLikeDiceDeclaration, sfx, sfxHeaderButton} from './ui/sfx.js';
import {createPorchArrivalTracker} from './ui/porch-sfx.js';
import {performPorchSpecial,startPorchSpecialTalk} from './game/porch-special.js';
import {getMusicMode, initMusicPlayer, musicBoxHTML, nextMusicTrack, setMusicMode, syncMusicLoading, syncMusicPlace} from './ui/music-player.js';
import {displayPrefs, layoutWidthInfo, streamPrefs, streamUnitInfo} from './ui/display-prefs.js';
import {replyHandwritingPrefs} from './ui/reply-handwriting.js';
import {createSceneStreamParser} from './game/scene-stream-parser.js';
import {updateStreamPreview} from './ui/stream-preview.js';
import {accentThemeInfo, accentThemePrefs, ACCENT_THEME_EVENT} from './ui/visual-theme.js';
import {applyCustomAccent, customAccentPalette, savedCustomAccent} from './ui/accent-custom.js';
import {bindQuestPick} from './ui/d3-quest-pick.js';
import {chapterDue, chapterModeInfo, chapterModePrefs, closeChapter, newDayDue, showChapter} from './ui/d3-chapter.js';
import {bindBankControls,confirmBankLoan} from './ui/bank.js';
import {bindItemIconFallback,fieldCommand,fieldKitPanel,syncShopBuyControls} from './ui/field-kit.js';
import {freshInventoryOptions,inventoryControl,bindInventoryScroll,restoreInventoryScroll} from './ui/inventory.js';
import {recordInventoryAcquisitions} from './game/inventory-acquisitions.js';
import {STONE_FUSE_COUNT, stoneFuseView} from './game/mana-stone-fuse.js';
import {updateCargoSelection} from './ui/dungeon-supply-controls.js';
const GAME_SETTINGS_ICON = 'settings';
import {bindPlayMotion} from './ui/play-motion.js';
import {patchNode} from './ui/hud-patch.js';
import {BRAND_MARK_SVG} from './ui/brand-mark.js';
import {actionButton as btn, drawerCloseButton, dsBindSearch, dsBindSteppers, icon, escapeHTML as h, renderTabs, setActiveTab, tabsKeydown, themeLabel, renewalCopy} from './ui/shared.js';
import {focusControl} from './ui/select-field.js';
import {captureWindowView, createPlayWindows, restoreWindowView} from './ui/play-windows.js';
import './ui/d3-modal.js';
import './ui/d3-motion.js';
import './ui/d3-home.js';
import {
  applyMailLengthMood,
  flashShortcutTarget,
  flashSlotSheen,
  flushMailUnfold,
  flushPlayerEntrySettle,
  markMailUnfolded,
  markPlayerEntrySettle,
  playMailUnsealBeat,
  pulseMailKeepStar,
  pulseSendButton,
} from './ui/ux-polish.js';
import {createDaylight, daylightHour, daylightPrefs, sunOrbitPrefs, topClockMarkHTML} from './ui/daylight.js';
import {openingSkeletonMarkup} from './ui/skeleton.js';
import {extractArtUrl, rememberLastSceneArt, scheduleIdleMapWarmup} from './ui/asset-cache.js';
import {catNavBadge, catNavVisible, houseNavBadge, yardNavBadge} from './ui/animal-sprite.js';
import {addFullSheet, fullSheets, removeFullSheet, renameFullSheet, takeOffLook, wearFullSheet, wearLook} from './game/wardrobe.js';
import {normalizeLook} from './game/wardrobe-state.js';
import {dressNpc, undressNpc} from './game/wardrobe-npc.js';
import {WARDROBE_LOOKBOOK_MAX, applyUniformLookbook, clearLookbook, clearNpcZone, clearPartyUniform, clearZone, dressNpcZone, recordLookbook, renameLookbook, wearZoneFull, wearZoneLook} from './game/wardrobe-zones.js';
import {buyPattern, cancelSewing, claimSewing, startSewing, wearWardrobeTitle} from './game/wardrobe-sew.js';
import {applyMannequin, clearMannequin, clearMannequinLook, equipCompanionSlot, reclaimIdleCompanionGear, recordMannequin, renameMannequin} from './game/wardrobe-gear.js';
import {annexVisitPets, resetAnnexPetPreview} from './ui/yard-annex.js';
import {worldEventsView} from './game/world-events.js';
import {worldEventRpDeclaration} from './game/world-event-rp.js';
import {setExpeditionActionsOpen, setRescueActionsOpen} from './ui/guild-scene.js';
import {renderMoney} from './ui/money.js';
import {activeGuildPropIds,effectiveGuildContext,guildLoungeCast,guildMeritView,recordPairBanterSeen} from './game/guild-hall.js';
import {addStove, buyCookbook, buyMissingPantry, buyPantry, cancelCook, cookDish, kitchenMaxServings, takeOutAll, takeOutDish} from './game/kitchen.js';
import {cancelResearch, claimFetch, compostPlot, harvestAll, harvestPlot, plantSeed, setHousemate, setSoloWalk, startResearch, waterAll, waterPlot, yardCast, yardOpen} from './game/yard.js';
import {buyYardUpgrade, deliverPantrySub, harvestApiary, togglePantrySubTown} from './game/yard-upgrades.js';
import {
  adoptLivestock, assignDutyPet, buyHay, claimAllRanchAging, claimExpedition, claimIncubation, claimRanchAging, equipHorseTack,
  feedAllLivestock, feedLivestock, harvestAllLivestock, harvestLivestock, processRanchRecipe,
  removeDutyPet, renameLivestock, selectRanchMount, startExpedition, startIncubation, startRanchAging, upgradeFacility,sellLivestock,startBreeding,claimBreeding,moveLivestock,shipRanchItem,shipAllRanchItems,unshipRanchItem} from './game/ranch.js';
import {settleRanchShipping,shippingView} from './game/ranch-shipping.js';
import {clearPorchTraces,dismissGateReply,doPorchFavor,gateSettlementDue,putGateItem,replyPorchGreeting,setPorchProp,setPorchTea,settleGateNotes,sharePorchTea,startPorchTeaTalk,startPorchVisit,takeGateItem,updatePorchSettings} from './game/gate-notes.js';
import {porchNotificationsEnabled} from './game/gate-notes-data.js';
import {addAnnexMemo,saveAnnexDiaryReply,annexRoomLabel,annexViewData,celebrateAnnexFeast,claimAnnexMilestone,claimAnnexNote,doAnnexRoutine,parseAnnexVoiceResponse,placeAnnexProp,prepareAnnexAiVoiceRequest,saveAnnexAiVoice,setAnnexTheme,setAnnexTimeOverride,startAnnexScene} from './game/annex.js';
import {RANCH_SPECIES} from './game/ranch-data.js';
import {catSceneMood, feedAllNestCats, feedNestCat, nestPlay, isInstantCatAction, performInstantCatAction, performPetCare, petCareActionState} from './game/cats.js';
import {setPetRoomTheme, togglePetRoomProp} from './game/pet-room.js';
import {animalEntry, catDisplayName, josa, releaseCat, renameCat, sendAnimalHome, takeCompanion,
  rehomeAnimal, reclaimAnimal, startAnimalBreeding, cancelAnimalBreeding, claimAnimalBirth} from './game/cats.js';
import {
  buildFallbackLetter,
  cachedMailBody,
  composeMail,
  deleteDraftMail,
  dispatchDraftMail,
  eligibleAppointmentDays,
  eligibleAppointmentPlaces,
  eligibleMailRecipients,
  isGiftableMailItem,
  mailState,
  openMailEntry,
  postalContext,
  respondToAppointment,
  sentCountToday,
  syncMailState,
  updateMailSettings,
  visibleInbox,
} from './game/mail.js';
import {MAIL_LIMITS} from './game/mail-data.js';
import {characterCount} from './game/model-limits.js';
import {toggleMailKept} from './game/mail.js';
import {openAllRandomMail, reactToRandomMail, updateRandomMailSettings} from './game/random-mail.js';
import {bookPageFour, renderMailDispatch} from './ui/climber-book-mail.js';
import {stationeryPrint} from './ui/mail-stationery.js';
import {validateLetterResponse} from './game/letter-schema.js';
import {buildChapterSummaryRequest, chronicleState, commitChapterSummary, pendingChapterSpan, updateChronicleSettings} from './game/chapter-memory.js';
import {validateSummaryResponse} from './game/summary-schema.js';

const $ = id => document.getElementById(id);
// DS 수량 결합(.ds-qty-action) 안의 단추면 토글 숫자를 읽는다(주방 장보기 등).
function qtyActionValue(button) {
  const stepper = button?.closest?.('[data-ds-qty-action]')?.querySelector('[data-ds-stepper]');
  const input = stepper?.querySelector('.ds-stepper__input');
  if (!input) return 0;
  const min = Number(stepper.dataset.min) || 1;
  const max = Math.max(min, Number(stepper.dataset.max) || min);
  const n = Number.parseInt(String(input.value), 10);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : min;
}
bindItemIconFallback(document);
bindBankControls(document);
bindInventoryScroll(document);
dsBindSteppers(document);
dsBindSearch(document);
document.addEventListener('ds:stepper-change', event => {
  const stepper = event.target?.closest?.('[data-ds-stepper]');
  if (!stepper) return;
  const guildBuyHost = stepper.closest('[data-guild-buy-host]');
  if (guildBuyHost) {
    const qty = event.detail?.value ?? 1;
    guildQuantity = qty;
    const unitPrice = Number(guildBuyHost.dataset.unitPrice) || 0;
    const sumEl = guildBuyHost.querySelector('[data-guild-buy-sum]');
    if (sumEl) sumEl.innerHTML = renderMoney(unitPrice * qty);
    const btnEl = guildBuyHost.querySelector('[data-command="guild-purchase"]');
    if (btnEl) btnEl.dataset.choice = String(qty);
    if (event.detail?.source === 'step' || event.detail?.source === 'key') sfx.play('click');
    return;
  }
  if (!stepper.closest('[data-shop-buy-host]')) return;
  const qty = event.detail?.value ?? 1;
  fieldShopQty = qty;
  syncShopBuyControls(stepper, qty);
  if (event.detail?.source === 'step' || event.detail?.source === 'key') sfx.play('click');
});
const content = $('content');
const scenePopovers = bindScenePopovers(content);
// 윗줄 일정 띠와 오늘 쪽지(내 일정 · 할 일). 게임 명령이 아니라 턴 · 세이브를 건드리지 않는다.
// 메인 화면 시간대 빛 연출(해의 궤도). 책상에 .d3-sky를 붙이고 게임 시각에 맞춰 빛을 바꾼다.
const daylight = createDaylight();
const plannerNote = initPlannerNote({
  getState: () => (playing() ? state : null),
  isCovered: () => notebookOpen,
  rerender: () => show(),
  closeSchedule: () => scenePopovers.close(),
  openSchedule: () => {
    const trigger = content.querySelector('[data-scene-popup="hub"]');
    if (!trigger) return;
    // 통합 팝업은 누른 단추의 data-scene-popup으로 갈피를 고른다. 일정표 갈피로 곧장 연다.
    trigger.dataset.scenePopup = 'schedule';
    try { trigger.click(); } finally { trigger.dataset.scenePopup = 'hub'; }
  },
});
const noticeCenter = bindNoticeCenter(content, {
  getState: () => state,
  onJump({panel, tab, popup, questId}) {
    if (!playing()) return;
    if (popup) {
      const proxy = document.createElement('button');
      proxy.type = 'button';
      proxy.dataset.scenePopup = popup;
      proxy.hidden = true;
      content.append(proxy);
      proxy.click();
      proxy.remove();
      return;
    }
    if ((panel === 'house' || panel === 'cat' || panel === 'book') && tab === 'annex') {
      openResidence();
      return;
    }
    if (panel === 'book') {
      if (renewalWindows()) {
        statusTab = tab || 'status';
        notebookOpen = true;
        show();
      } else {
        openPanel('character');
      }
      return;
    }
    if (panel === 'house' || (panel === 'cat' && ['kitchen','lab','wardrobe'].includes(tab))) {
      if (tab) houseTab = tab;
      openPanel('house');
      return;
    }
    if (panel === 'cat') {
      if (tab) yardTab = tab;
      openPanel('cat');
      return;
    }
    if (panel === 'field') {
      if (tab) fieldTab = tab;
      if (questId && renewalWindows()) {
        statusTab = 'quest';
        notebookOpen = true;
        show();
        return;
      }
      openPanel('field');
      return;
    }
    if (panel === 'guild') {
      const allowed = ['lounge','board','training','press','ledger','gazette','gazette-write'];
      guildTab = allowed.includes(tab) ? tab : 'board';
      if (['ledger','gazette','gazette-write'].includes(guildTab)) guildUi = {...guildUi, pressSub:guildTab};
      openPanel('guild');
      return;
    }
    if (panel === 'companion') {
      if (renewalWindows()) {
        statusTab = 'quest';
        notebookOpen = true;
        show();
      } else {
        openPanel('companion');
      }
    }
  },
});
let logNoticeScheduled = false;
function scheduleSystemLogNotices() {
  if (logNoticeScheduled || !playing()) return;
  logNoticeScheduled = true;
  queueMicrotask(() => {
    logNoticeScheduled = false;
    if (!playing()) return;
    const fresh = collectNewSystemLogNotices(state);
    for (const item of fresh) {
      showToast(item.badge, item.text, {category: item.category, logId: item.logId});
    }
    noticeCenter.refreshBadge();
  });
}
const dialog = $('map-dialog');
const peek = $('peek');
// Older cached game pages have a dock in place of the window layer.
const windowLayer = $('play-windows') || $('game').appendChild(document.createElement('div'));
windowLayer.id = 'play-windows';
const tabStorage = () => window.sessionStorage;
// 직접 고른 포인트 컬러 규칙이 최신 파생 공식과 맞도록 항상 갱신한다.
if (accentThemePrefs.get() === 'custom' || !document.getElementById('accent-custom-style')) {
  applyCustomAccent(savedCustomAccent(), {persist: accentThemePrefs.get() === 'custom'});
}
const compact = matchMedia('(max-width: 960px)');
const places = Object.fromEntries(PLACES.map(place => [place.id,place]));
const infoPanels = {
  journal:['일지','book','지나온 장면 · 단서 · 도감'],
  // 리뉴얼: 상단 메뉴 이름과 창 제목을 맞추고(동반자), 「등반자 수첩」은 아래 문양 단추로 여는 수첩만 쓴다.
  get companion() { return [renewalWindows() ? '동반자' : '동행','users','만남과 동행']; },
  get character() { return renewalWindows() ? ['프로필 편집','room','등반자'] : ['등반자','room','등반자 수첩']; },
  get field() { return renewalWindows() ? ['보급','stack','가방 · 상점 · 은행 · 광맥·보급'] : ['의뢰·보급','stack','게시판 · 상점 · 은행']; },
  atlas:['자료·발견 도감','book','발견 기록'],
  get house() { return ['안채','home', yardOpen(state) ? '주방과 연구실' : '연구실 · 제작 · 강화']; },
  cat:['뒤뜰','star','고양이와 텃밭'],
  guild:['길드','stack','휴게실 · 게시판 · 훈련장 · 회보실'],
};
// 스타일 가이드의 창 규격: L 1060×720, XL 1180×760.
const RENEWAL_WINDOW_SIZES = Object.freeze({field:[1060,720], journal:[1060,720], character:[1060,720], companion:[1060,720], atlas:[1060,720], house:[1180,760], cat:[1180,760], guild:[1180,760]});
bindQuestPick(windowLayer,{onPick:() => sfx.play('click')});
// 리뉴얼: 탑의 층이나 마을에 들어서면 설정(끄기 · 처음 가는 곳만 · 모두 켜기)에 따라 일러스트 표제를 잠깐 띄운다.
// 날이 바뀐 뒤 처음 맞는 낮 장면에는 같은 틀의 「새 날」 일력 표제를 띄운다(장소 표제가 뜨는 차례면 그쪽이 먼저).
function announceChapter(previousPlace) {
  if (!renewalWindows() || !state) return;
  const day = newDayInfo(state);
  const dayDue = Boolean(day) && newDayDue(state.id, day.dayCount, day.hour, {sync: previousPlace === null});
  if (previousPlace === null) return;
  if (previousPlace !== state.place) {
    const info = chapterInfo(state);
    if (info && chapterDue(state.id, state.place)) {
      showChapter($('game'), {...info, art: chapterArt(state), weather: chapterWeather(state)});
      return;
    }
  }
  if (dayDue) showChapter($('game'), {...day, art: chapterArt(state), weather: chapterWeather(state)});
}
function renewalWindows() { return document.documentElement.dataset.visualTheme === 'd3'; }
// 새 수첩의 「만난 사람」은 지금 곁에 있는 사람부터 보여 준다. (예전 수첩은 전체)
function defaultRelationFilter() { return renewalWindows() ? 'current' : 'all'; }
const panels = {...infoPanels,map:['지도','git-branch','탑 안팎 경로도'],settings:['설정',GAME_SETTINGS_ICON,'게임 설정']};
const playWindows = createPlayWindows(windowLayer,{
  panels:infoPanels, render:renderInfoWindow, onSound:effect => sfx.play(effect),
  onClose(id) {
    if (id === 'character' && editSurface === 'character') {
      editDraft = null; editStart = null; editSurface = null;
    }
  },
  storageKey:() => 'npsc:tower:window-positions:d3g',
  sizes:() => RENEWAL_WINDOW_SIZES,
});
const creationKey = 'npsc:tower:character-creation';
const preview = {mapPick:'bellgate', mapView:'map', peekZoom:1};
let state, fault = '', creating = false;
let accounts=null;
let startupLoading=true;
let creationDraft = {};
let editDraft = null, editStart = null, editSurface = null, savingProfile = false;
let changingParty = false, campaignPrompt = null;
let toolBeforeSettings = 'map', modelOpen = false, settingsTab = 'general';
let statusTab = 'status', notebookOpen = false, bagCategory = 'all', bagItem = null, relationFilter = defaultRelationFilter(), relationSort = 'score';
let bookPerson = null; // 수첩 Ⅲ에서 인물 기록을 펼쳐 둔 사람
let bookPersonLoreTab = 'profile'; // 수첩 Ⅲ 인물 기록 L3 세그먼트 활성 탭
let bookGearWearer = null; // 수첩 Ⅰ에서 장비 착용자로 고른 동료(null이면 등반자)
function freshMailUI() {
  return {
    box: 'inbox',
    filter: 'all',
    search: '',
    mode: 'read',
    selectedId: null,
    busyMailId: null,
    busyStage: null,
    busyStartedAt: 0,
    busyTokens: 0,
    busyCanCancel: false,
    mailError: null,
    justUnsealedId: null,
    unsealedRibbonId: null,
    compose: {
      group: 'fixed',
      to: '',
      replyTo: null,
      text: '',
      useItem: false,
      item: '',
      useAppt: false,
      apptPlace: '',
      apptDay: 0,
      apptSlot: '저녁',
      useApology: false,
      express: false,
    },
  };
}
let mailUI = freshMailUI();
let mailAbortController = null;
let mailWaitTimer = null;
let mailBodyComposing = null;
let mailPanelRefreshPending = false;
let activePanel = 'map', returnFocus = null, editingBeforePanel = null;
let peekScroll = null;
// 지도에서 층 칸 대신 곁가지 칸(곁방·주민 자리)을 누른 층. 저장하지 않는 화면 상태다.
let mapRoomPick = null;
let mapNpcRoomPick = null;
let mapDistrictPick = null;
let closing = false, afterClose = null;
let activeReplyKind = null, activeReplyStage = null, activeReplyTelemetry = null, changingModel = false, replyError = '';
let activeStreamParser = null, activeStreamSlot = null, streamRenderFrame = 0, lastStreamSnapshot = null;
let summaryBusySlot = null;
const summaryBackoff = new Map();
let regenerationDraft = null, regenerationSubmitPending = false;
let waitStartedAt = 0, waitTimer = null;
let shownSlot = null, draftTimer = null, draftDirty = false;
const answerCache = createAccountAnswerCache(()=>accountConfig.url ? accounts?.scopeId || 'signed-out' : null);
const characterStart = createCharacterStart(tabStorage);
const fieldTabs = new Set(['quests','shop','bank','bag','craft']);
// 거울 배경은 이 브라우저에 기억해 둔다(게임 저장과는 무관한 보기 설정).
const WARDROBE_BG_KEY = 'npsc.wardrobe.backdrop';
const savedWardrobeBg = (() => { try { return localStorage.getItem(WARDROBE_BG_KEY) || ''; } catch { return ''; } })();
let wardrobeUi = {dir:0, anim:'idle', zoom:4, spin:false, bg:savedWardrobeBg, look:null, sub:'mirror', scope:'set', mannequin:0, crewPick:'', sewPick:'', sewFilter:'all'};
let catSelected = null, catTab = 'owned', yardTab = 'cats', houseTab = 'kitchen', yardPlot = 0, yardZone = null, catMore = null;
// 길드 회관 창의 갈피(휴게실·게시판·훈련장·회보실), 세부 탭, 사진관 임시 배치.
let guildTab = 'lounge', guildPick = null, guildQuantity = null;
let guildUi = {loungeSub:'party', boardSub:'all', trainingSub:'sim', pressSub:'ledger', radarFilter:'all', radarPage:0, radarQuery:'', codexPage:0, codexRole:'all', photoActorIdx:0, selectedWho:'__player__', photo:null};
const guildWindowOptions = () => ({tab:guildTab, pick:guildPick, quantity:guildQuantity, ...guildUi});
function ensureGuildPhotoState() {
  if (guildUi.photo && Array.isArray(guildUi.photo.actors) && guildUi.photo.actors.length) return guildUi.photo;
  const cast = state ? guildLoungeCast(state) : {npcs:[]};
  const picks = ['', ...cast.npcs.slice(0, 3).map(n => n.name)];
  const xs = [228, 276, 324, 372];
  const photo = {
    backdrop:'guild-lounge',
    title:'출정 전날의 휴게실',
    slot:0,
    actors:picks.map((who, i) => ({who, x:xs[i] || 276, y:232 + (i % 2) * 14, dir:0, anim:'idle', frame:0})),
  };
  guildUi = {...guildUi, photo};
  return photo;
}
let kitchenUi = {sub:'cook',kind:'all',filter:'known',pick:null,qty:1,tablePick:null,continent:'전체'};
let gateUi = {sub:'now',pick:null};
let annexUi = freshResidence();
let roomScenePending = false;
let catSub = 'family', gardenSub = 'seeds', laboratoryUi = {}, ranchSub = 'crew', ranchCodex = 'chicken', ranchPicked = [], ranchFacility = 'coop', ranchSelected = null, ranchMore = null;
// 글꼴은 쓰이는 굵기만 그때그때 받는다. 그런데 창을 열어 둔 채 새 판이 배포되면 그 뒤에 처음 쓰이는 굵기(굵은 글씨 등)는
// 옛 파일이 사라져 받지 못하고, 그 글자만 기기 기본 고딕으로 보인다. 시작할 때 모든 굵기를 미리 받아 둔다.
function preloadTypefaces() {
  if (!document.fonts?.load) return;
  const faces = [400,500,600,700,800,900].map(weight => [weight + ' 16px "Paperlogy"','가']);
  faces.push(['900 16px "Paperlogy Scene Black"','가'],['400 16px "Montserrat"','A1'],['400 16px "Eulyoo1945"','가'],['600 16px "Eulyoo1945"','가']);
  for (const [font,sample] of faces) document.fonts.load(font,sample).catch(() => {});
}
if (document.readyState === 'complete') preloadTypefaces(); else addEventListener('load',preloadTypefaces,{once:true});
// 비초기 모달·창 번들 지연 로더: 첫 열기 전까지 코드 다운로드·파싱 및 백그라운드 관찰자 시작을 미룬다.
let wardrobeBakeSeq = 0, wardrobeBakeRaf = 0, wardrobeBakeBound = false;
function bindWardrobeBakeOnce(onWardrobeBaked) {
  if (wardrobeBakeBound) return;
  wardrobeBakeBound = true;
  onWardrobeBaked(()=>{
    wardrobeBakeSeq++;
    if (wardrobeBakeRaf) return;
    wardrobeBakeRaf = requestAnimationFrame(() => {
      wardrobeBakeRaf = 0;
      if (houseTab === 'wardrobe') { const host = playWindows.get('house'); if (host) renderInfoWindow('house',host); }
      const gHost = playWindows.get('guild');
      if (gHost) renderInfoWindow('guild', gHost);
    });
  });
}
let yardUi = null, yardUiPromise = null;
function ensureYardUi() {
  if (yardUi) return Promise.resolve(yardUi);
  if (!yardUiPromise) {
    yardUiPromise = import('./ui/yard-bundle.js').then(mod => {
      yardUi = mod;
      mod.startCatNest();
      mod.startRanchPasture();
      mod.startYardPeople(document, place => mod.withWardrobeSheet(state, yardCast(state), place));
      bindWardrobeBakeOnce(mod.onWardrobeBaked);
      mod.startPorchPeople(document);
      mod.startGardenHelpers();
      return mod;
    }).catch(err => { yardUiPromise = null; throw err; });
  }
  return yardUiPromise;
}
function syncPageCatLazy(st) {
  if (!st || !catSceneMood(st)) {
    if (yardUi) yardUi.syncPageCat(null);
    return;
  }
  if (yardUi) { yardUi.syncPageCat(st); return; }
  void ensureYardUi().then(mod => { mod.syncPageCat(playing() ? state : null); });
}
let guildUiMod = null, guildUiPromise = null;
function ensureGuildUi() {
  if (guildUiMod) return Promise.resolve(guildUiMod);
  if (!guildUiPromise) {
    guildUiPromise = import('./ui/guild-bundle.js').then(mod => {
      guildUiMod = mod;
      bindWardrobeBakeOnce(mod.onWardrobeBaked);
      mod.startGuildPeople(document, () => ({
        state,
        bakeVersion: wardrobeBakeSeq,
        resolveBoardItem: () => state ? mod.resolveSelectedBoardItem(state, guildWindowOptions()) : null,
        onPairBanter: pairId => {
          if (state && recordPairBanterSeen(state, pairId)) {
            void update(next => { recordPairBanterSeen(next, pairId); });
          }
        },
      }));
      return mod;
    }).catch(err => { guildUiPromise = null; throw err; });
  }
  return guildUiPromise;
}
let atlasUi = null, atlasUiPromise = null;
function ensureAtlasUi() {
  if (atlasUi) return Promise.resolve(atlasUi);
  if (!atlasUiPromise) {
    atlasUiPromise = import('./ui/discovery-atlas.js').then(mod => {
      atlasUi = mod;
      mod.bindAtlas(() => playing() ? state : null);
      return mod;
    }).catch(err => { atlasUiPromise = null; throw err; });
  }
  return atlasUiPromise;
}
let settingsUi = null, settingsUiPromise = null;
function ensureSettingsUi() {
  if (settingsUi) return Promise.resolve(settingsUi);
  if (!settingsUiPromise) {
    settingsUiPromise = import('./ui/settings-bundle.js').then(mod => {
      settingsUi = mod;
      return mod;
    }).catch(err => { settingsUiPromise = null; throw err; });
  }
  return settingsUiPromise;
}
let journalTab = 'log';
let fieldTab = 'quests', fieldFeedback = '', fieldCategories = {quests:'all', shop:'all', bag:'all', craft:'all'}, fieldBagItem = null, fieldShopItem = null;
// 마력석 합성대에 담아 둔 돌(식별자 셋까지). 화면 상태라 저장하지 않는다.
let fuseTray = [];
let dismantlePick = null;
let fieldSmithMode = 'repair';
let fieldInventory = freshInventoryOptions();
let fieldSearch = {shop:'', bag:''}, fieldUsableOnly = false, fieldSort = {shop:'default', bag:'default'}, mapSearch = '', mapSearchOpen = false;
let fieldShopId = 'general', fieldTradeMode = 'buy', fieldShopQty = 1;
let editingLog = null, savingLogEdit = false;
let confirmingRewind = null, pendingRewindUndo = null;
const REWIND_UNDO_MS = 15000;
let store, saving=Promise.resolve(true), draftVersion=0, switching=false, sending=false;
let recoveryBackup = null;
const draftKey=id=>(accounts?.scopeId ? 'npsc:account:'+accounts.scopeId+':' : '')+'npsc:tower:draft:'+id;
const scopedCreationKey=()=>accounts?.scopeId ? creationKey+':'+accounts.scopeId : creationKey;
function draftStamp(s) {
  return [s.revision,s.turn,s.log.at(-1)?.id,s.pendingReply?.id || ''].join('/');
}
function cacheDraft() {
  try {
    tabStorage()?.setItem(draftKey(state.id),JSON.stringify({stamp:draftStamp(state),text:state.ui.draft}));
  } catch { /* The ordinary save also persists drafts. */ }
}


const playing = () => Boolean(state && !accounts?.screen && !creating && !campaignPrompt && !fault);
const motion = bindPlayMotion(document, () => playing() ? state.id : null);
const sceneSections = ['.d3-left','.play-rail','.vx-scene-art','.scene-popovers','.stage-reading','[data-d3-actions]','[data-composer-choices]','.composer-tools','.scene-dock'];
const sourceMarkup = new WeakMap();
const toolRender = new WeakMap();
const mapViewports = new WeakMap();
bindMapPanning(document);
let shownPlace = null;
const sidebarMode = () => playing() && !compact.matches;
const mapUI = () => playing() ? state.ui : preview;
// 일지 창 갈피. 「자료·도감 ↗」「세계지도 ↗」처럼 다른 곳에서 특정 갈피로 열 때는 창이 열리기 전에 갈피를 먼저 정한다.
document.addEventListener('click',event=>{
  const docOpener=event.target.closest?.('[data-atlas-open-doc]');
  if (docOpener && playing()) {
    const docTab = docOpener.dataset.atlasOpenDoc;
    if (atlasUi) {
      atlasUi.setAtlasDocTab(state, docTab);
      const atlasHost=playWindows.get('atlas');
      if (atlasHost) renderInfoWindow('atlas',atlasHost);
    } else {
      void ensureAtlasUi().then(mod => {
        if (!playing()) return;
        mod.setAtlasDocTab(state, docTab);
        const atlasHost=playWindows.get('atlas');
        if (atlasHost) renderInfoWindow('atlas',atlasHost);
      });
    }
  }
  const opener=event.target.closest?.('[data-journal-open]');
  if (opener) { journalTab=opener.dataset.journalOpen; const host=playWindows.get('journal'); if (host) renderInfoWindow('journal',host); }
},true);
document.addEventListener('click',event=>{
  const tab=event.target.closest?.('[data-journal-tab]');
  if (!tab || journalTab===tab.dataset.journalTab) return;
  journalTab=tab.dataset.journalTab;
  const host=playWindows.get('journal');
  if (host) { renderInfoWindow('journal',host); host.querySelector(`[data-journal-tab="${journalTab}"]`)?.focus({preventScroll:true}); }
});
const placeName = id => chartedPlace(state,places[id]).name;
let fieldTransactionPending = false;
const canEditPlayer = () => Boolean(state && !fault && !switching && !changingParty && !savingProfile && !savingLogEdit && !sending && !fieldTransactionPending && !changingModel && !state.pendingReply && !activeReplyKind);
const canAct = () => playing() && canEditPlayer();
bindHistoryPages(document);
const journalSearch = bindJournalSearch(
  document,
  () => playing() ? state : null,
  () => editingLog?.surface === 'journal' ? editingLog.id : null,
  () => confirmingRewind?.surface === 'journal' ? confirmingRewind : null,
);
const canMove = id => canAct() && id !== state.place && Object.hasOwn(places,id)
  && (isRpFocusMode(state) || travelExits(state).includes(id) || visitedTravelRoute(state,id).length>2)
  && (!Number.isInteger(places[id].towerFloor) || canEnterFloor(state,places[id].towerFloor).ok);
const panelHost = () => dialog.open ? peek : $('play-tool');
const requestHistory = createAccountHistory({owner:()=>accountConfig.url ? accounts?.scopeId || 'signed-out' : null,storage:tabStorage, onChange() {
  if (dialog.open && activePanel === 'settings' && !(editDraft && editSurface === 'settings') && !modelOpen) renderPanel(peek);
}});
const modelClient = createAccountModelClient({owner:()=>accountConfig.url ? accounts?.scopeId || 'signed-out' : null,onChange:paintReplyControls,history:requestHistory});

function refreshModelSettings() {
  return modelClient.getSettings().catch(() => null);
}

// Blocked actions and failed requests share the HUD toast: it overlays the page,
// closes itself, and only a save failure with a recovery backup stays until handled.
function notice(message, {recovery = false, detail = ''} = {}) {
  sfx.play('fail');
  if (recovery && recoveryBackup) {
    showToast('저장 실패', message, {id:'save-failure', tone:'error', detail, sticky:true, actionLabel:'JSON 백업',
      onAction:() => { if (recoveryBackup) downloadBackup(recoveryBackup,'저장실패_복구'); }});
    return;
  }
  showToast('안내', message, {id:'notice', tone:'notice', detail, duration:4500});
}

function saveFailure(error, onError=notice) {
  const detail = typeof error?.detail === 'string' ? error.detail : '';
  if (detail) console.warn('저장 실패:', error.message, detail);
  if (!error.recoveryBackup) {
    if (onError !== notice) onError(error.message);
    sfx.play('fail');
    showToast('저장 실패',error.message,{id:'save-failure',tone:'error',detail,duration:9000});
    return;
  }
  recoveryBackup = error.recoveryBackup;
  if (onError !== notice) onError(error.message);
  notice(error.message,{recovery:true, detail});
}

function downloadBackup(json, name='모험') {
  const url = URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `NPSC-${name.replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,40)}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
}

function syncSfxUI() {
  const audio = sfx.getSettings();
  const on = Boolean(audio.enabled && audio.volume > 0);
  const pct = Math.round(audio.volume * 100);
  const topBtn = $('sfx-toggle');
  if (topBtn) {
    const tmp = document.createElement('div');
    tmp.innerHTML = sfxHeaderButton(audio);
    if (tmp.firstElementChild) topBtn.replaceWith(tmp.firstElementChild);
  }
  const section = peek.querySelector('.sfx-settings-section');
  if (!section) return;
  const power = section.querySelector('.sfx-power-btn');
  if (power) {
    power.textContent = on ? '효과음 켜짐' : '효과음 꺼짐';
    power.setAttribute('aria-pressed', String(on));
    power.classList.toggle('secondary', !on);
    power.classList.toggle('ds-btn--primary', on);
    power.classList.toggle('ds-btn--secondary', !on);
  }
  const slider = section.querySelector('[data-sfx-volume]');
  if (slider && document.activeElement !== slider) slider.value = String(pct);
  const output = section.querySelector('[data-sfx-value]');
  if (output) output.textContent = on ? pct + '%' : 'OFF';
  for (const previewBtn of section.querySelectorAll('.sfx-preview-btn')) {
    previewBtn.disabled = !on;
  }
}

function toggleSfx(trigger) {
  const before = sfx.getSettings();
  const nextOn = !(before.enabled && before.volume > 0);
  if (nextOn) {
    if (before.volume <= 0) sfx.setVolume(0.7);
    sfx.setEnabled(true);
  } else {
    sfx.setEnabled(false);
  }
  const after = sfx.getSettings();
  const on = Boolean(after.enabled && after.volume > 0);
  const pct = Math.round(after.volume * 100);
  syncSfxUI();
  if (on) sfx.play('click');
  showToast(on ? 'SFX ON' : 'SFX OFF', on ? `효과음 켜짐 (${pct}%)` : '효과음을 껐습니다.');
  if (trigger?.id === 'sfx-toggle') $('sfx-toggle')?.focus({preventScroll:true});
}

// 컬러피커로 포인트 컬러를 직접 고른다. 끄는 동안(input)은 화면만 바꾸고, 놓았을 때(change) 알린다.
function pickCustomAccent(input, done) {
  const {hex} = applyCustomAccent(input.value, {persist: true});
  if (accentThemePrefs.get() !== 'custom') accentThemePrefs.set('custom');
  const pal = customAccentPalette(hex);
  for (const node of document.querySelectorAll('[data-act="set-accent-theme"][data-id="custom"]')) {
    node.style.setProperty('--accent-swatch', pal.em);
    node.style.setProperty('--accent-ink-swatch', pal.emInk);
    node.style.setProperty('--accent-bg-swatch', pal.dark.g0);
  }
  for (const code of document.querySelectorAll('[data-accent-custom-code]')) code.textContent = hex;
  syncDisplayPrefsUI();
  if (done) announce(`포인트 컬러: 직접 고른 색 ${hex}`);
}

function syncDisplayPrefsUI() {
  const {layoutWidth, sceneFontSize} = displayPrefs.get();
  const {enabled: sceneStreaming, unit: streamUnit} = streamPrefs.get();
  const accentTheme = accentThemePrefs.get();
  const chapterMode = chapterModePrefs.get();
  for (const btnNode of document.querySelectorAll('[data-act="set-chapter-mode"]')) {
    btnNode.setAttribute('aria-pressed', String(btnNode.dataset.id === chapterMode));
  }
  for (const btnNode of document.querySelectorAll('[data-act="set-accent-theme"]')) {
    const selected = btnNode.dataset.id === accentTheme;
    btnNode.setAttribute('aria-pressed', String(selected));
    btnNode.classList.toggle('secondary', !selected);
  }
  for (const btnNode of document.querySelectorAll('[data-act="set-layout-width"]')) {
    btnNode.setAttribute('aria-pressed', String(btnNode.dataset.id === layoutWidth));
  }
  for (const btnNode of document.querySelectorAll('[data-act="set-scene-streaming"]')) {
    btnNode.setAttribute('aria-pressed', String((btnNode.dataset.id === 'on') === Boolean(sceneStreaming)));
  }
  for (const btnNode of document.querySelectorAll('[data-act="set-stream-unit"]')) {
    btnNode.setAttribute('aria-pressed', String(btnNode.dataset.id === streamUnit));
    btnNode.disabled = !sceneStreaming;
  }
  for (const selectNode of document.querySelectorAll('[data-scene-font-size]')) {
    if (String(selectNode.value) !== String(sceneFontSize)) selectNode.value = String(sceneFontSize);
  }
}

function announce(message) { $('announcement').textContent = message; }

// Keep the on-screen state and its durable revision together, including pending scenes.
function update(change, onError=notice, {uiOnly=false,timing=null,computeStage='apply',saveStage='saveAfter',claimReply=false}={}) {
  const slot = state?.id, sourceStore=store;
  const queuedAt=timing?.now();
  saving = saving.then(async () => {
    if (!slot || state?.id !== slot || store!==sourceStore) return false;
    if (timing) timing.add('queue',timing.now()-queuedAt);
    const version = draftVersion;
    const computeStarted=timing?.now();
    let computed=false;
    try {
      // Commands that change past entries replace their objects and report the
      // first changed index so the store can rewrite the affected pages.
      const {log,turnCheckpoints,...rest} = state;
      const next = uiOnly ? {...state,ui:structuredClone(state.ui)} : {...structuredClone(rest),log:log.slice()};
      if (!uiOnly && turnCheckpoints) next.turnCheckpoints = turnCheckpoints.slice();
      const beforeTurn = next.turn;
      const beforeLogLen = next.log.length;
      const beforeDomain = !uiOnly && !next.pendingReply && (beforeTurn > 0 || pendingRewindUndo) ? state : null;
      const outcome = change(next);
      if (outcome?.skipSave) return false;
      if (!uiOnly) recordInventoryAcquisitions(state,next,{historyChanged:Number.isInteger(outcome?.changedLogIndex) || Boolean(outcome?.skipCheckpointMerge || outcome?.preserveRewindUndo)});
      const domainDelta = beforeDomain ? turnDomainChanges(beforeDomain,next) : [];
      const domainChanged = domainDelta.length > 0;
      if (beforeDomain && beforeTurn > 0 && !next.pendingReply && next.turn === beforeTurn && !outcome?.skipCheckpointMerge && domainChanged) {
        mergeTurnCheckpoint(next, beforeDomain, domainDelta);
      }
      if (timing) timing.add(computeStage,timing.now()-computeStarted);
      computed=true;
      const saveOptions={claimReply,...(Number.isInteger(outcome?.changedLogIndex) ? {changedLogIndex:outcome.changedLogIndex} : {}),
        ...(timing ? {onMetrics:({bytes})=>timing.transfer(saveStage,bytes)} : {})};
      const persist=()=>uiOnly ? store.saveUI(next,next.ui,saveOptions) : store.save(next,saveOptions);
      if (timing) await timing.measure(saveStage,persist); else await persist();
      if (state?.id !== slot || store!==sourceStore) return false;
      if (draftVersion !== version) next.ui.draft = state.ui.draft;
      const previous=state;
      state = next;
      if (pendingRewindUndo && !outcome?.preserveRewindUndo &&
          (next.turn !== beforeTurn || next.log.length !== beforeLogLen || Number.isInteger(outcome?.changedLogIndex) || domainChanged)) {
        clearPendingRewindUndo();
      }
      if (draftVersion === version) {
        draftDirty = false;
        try { tabStorage()?.removeItem(draftKey(slot)); } catch {}
      } else cacheDraft();
      // 확정된 변화만 예약한다. 서신 응답은 장면 저장과 화면 표시를 기다리게 하지 않는다.
      if (!uiOnly && !outcome?.skipCheckpointMerge && !next.pendingReply &&
          (previous.pendingReply || previous.turn!==next.turn ||
           previous.clock.elapsedMinutes!==next.clock.elapsedMinutes ||
           previous.clock.calendarOffsetMinutes!==next.clock.calendarOffsetMinutes ||
           previous.tower?.yard?.home?.mate!==next.tower?.yard?.home?.mate ||
           previous.tower?.yard?.annex?.partner!==next.tower?.yard?.annex?.partner)) {
        scheduleResidenceDiary(previous);
      }
      return true;
    } catch (error) {
      if (timing && !computed) timing.add(computeStage,timing.now()-computeStarted);
      if (store===sourceStore && state?.id===slot) saveFailure(error,onError);
      return false;
    }
  });
  return saving;
}

const updateUI = change => update(next => change(next.ui,next),notice,{uiOnly:true});

function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = null;
  return state && draftDirty ? updateUI(()=>{}) : saving;
}

// 입력줄은 쓴 글 길이에 맞춰 여섯 줄까지 늘어난다(그 뒤로는 안쪽 스크롤). 한 줄 · 여섯 줄 높이는 글 칸의 실제 줄 높이와 위아래 여백으로 잰다.
function growDraft(field) {
  if (!field) return;
  const style = getComputedStyle(field);
  const line = parseFloat(style.lineHeight) || 22;
  const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
  const min = Math.round(pad + line), max = Math.round(pad + line * 6);
  field.style.setProperty('--composer-h',min+'px');
  const need = field.value ? field.scrollHeight : min;
  field.style.setProperty('--composer-h',Math.max(min,Math.min(need,max))+'px');
}

function rememberDraft(field) {
  if (!field || !playing() || field.value === state.ui.draft) return;
  state.ui.draft = field.value;
  draftVersion++;
  cacheDraft();
  draftDirty = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft,1200);
}

function stopWaitingTimer() {
  if (waitTimer) {
    clearInterval(waitTimer);
    waitTimer = null;
  }
  waitStartedAt = 0;
}

function updateSendButton() {
  const send = $('scene-send');
  if (!send) return;
  const waiting = Boolean(activeReplyKind || changingModel || sending);
  send.disabled = !canAct() || !$('draft')?.value.trim();
  send.classList.toggle('is-waiting', waiting);
  const nextHtml = composerSendContent(waiting);
  if (send.dataset.waitState !== String(waiting)) {
    send.innerHTML = nextHtml;
    send.dataset.waitState = String(waiting);
    send.setAttribute('aria-label', waiting ? '장면 응답을 기다리는 중' : '장면에 보내기');
  }
  $('action-form')?.classList.toggle('is-waiting', waiting);
}

// 장면 서술 칸을 맨 위로 올린다. 다시 그린 직후와 다음 화면 갱신 뒤에 한 번 더 맞춘다(뒤늦은 배치 변화 대비).
// 좁은 화면처럼 페이지 자체가 스크롤되면 서술 칸의 머리가 보이게 끌어올린다.
function scrollReaderToTop() {
  const apply = () => {
    const reader = content.querySelector('[data-logscroll]');
    if (!reader) return;
    if (reader.scrollTop) reader.scrollTop = 0;
    if (reader.getBoundingClientRect().top < 0) reader.scrollIntoView({block:'start'});
  };
  apply();
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(apply));
}

function syncWaitingTelemetry(link = modelClient.status) {
  const cachedAnswer = activeReplyKind === 'save';
  const waiting = Boolean(state && (activeReplyKind || changingModel));
  const telemetry = $('reply-telemetry');
  const badge = $('stage-receiving-badge');
  if (!waiting) {
    stopWaitingTimer();
    if (badge) badge.hidden = true;
    if (telemetry) {
      telemetry.hidden = true;
      telemetry.innerHTML = '';
      telemetry.dataset.mode = '';
    }
    return;
  }
  if (!waitStartedAt) waitStartedAt = Date.now();
  const elapsedMs = Date.now() - waitStartedAt;
  if (badge) {
    badge.hidden = false;
    const label = badge.querySelector('[data-receiving-label]');
    if (label) label.textContent = changingModel ? '이야기꾼 바꾸는 중' : cachedAnswer ? '저장하는 중' : '받는 중';
  }
  if (telemetry) {
    const rpFocus = isRpFocusMode(state);
    const phase = telemetryPhase({changingModel, cachedAnswer, stage: activeReplyStage});
    const tok = activeReplyTelemetry?.outputTokens || '';
    const mode = `${phase}:${rpFocus ? 'rp' : 'std'}:${link?.model || ''}:${tok}`;
    if (telemetry.hidden || telemetry.dataset.mode !== mode) {
      telemetry.hidden = false;
      telemetry.dataset.mode = mode;
      telemetry.innerHTML = replyTelemetry({
        busy: Boolean(activeReplyKind), changingModel, cachedAnswer, link, elapsedMs, rpFocus,
        stage: activeReplyStage, telemetry: activeReplyTelemetry, canCancel: true,
      });
    } else {
      const timerNode = telemetry.querySelector('[data-rt-timer]');
      if (timerNode) timerNode.textContent = formatTelemetryElapsed(elapsedMs);
    }
  }
  if (!waitTimer) {
    waitTimer = setInterval(() => {
      if (!state || (!activeReplyKind && !changingModel)) {
        stopWaitingTimer();
        return;
      }
      syncWaitingTelemetry();
    }, 100);
  }
}

function clearStreamPreview() {
  if (streamRenderFrame) {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(streamRenderFrame);
    else clearTimeout(streamRenderFrame);
    streamRenderFrame = 0;
  }
  lastStreamSnapshot = null;
  $('stage-stream-preview')?.remove();
  $('scene-reading-scroll')?.classList.remove('is-regenerating');
}

function syncStreamPreview() {
  streamRenderFrame = 0;
  const reader = $('scene-reading-scroll');
  if (!reader) return;
  const active = Boolean(activeStreamParser && activeReplyKind && activeStreamSlot === state?.id);
  const {enabled: sceneStreaming, unit: streamUnit} = streamPrefs.get();
  reader.classList.toggle('is-regenerating', Boolean(active && activeReplyKind === 'regenerate' && sceneStreaming));
  if (!active || !sceneStreaming) {
    lastStreamSnapshot = null;
    $('stage-stream-preview')?.remove();
    return;
  }
  const finished = activeReplyStage === 'save';
  const snapshot=activeStreamParser.snapshot({unit:streamUnit,finished});
  lastStreamSnapshot=updateStreamPreview(reader,$('stage-stream-preview'),lastStreamSnapshot,{...snapshot,finished});
}

function scheduleStreamPreview() {
  if (streamRenderFrame) return;
  if (typeof requestAnimationFrame === 'function') {
    streamRenderFrame = requestAnimationFrame(syncStreamPreview);
  } else {
    streamRenderFrame = setTimeout(syncStreamPreview, 16);
  }
}

function currentRegenerationTarget(game) {
  if (game.turn!==0) return completedSceneTarget(game);
  const token=openingRegenerationToken(game);
  return token ? {mode:'opening',turn:0,token} : null;
}
const regenerationKey=target=>'regenerate:'+target.token;

function mailItemResolver(s) {
  const bag = fieldView(s).bag || [];
  const byId = new Map(bag.map(item => [item.id, item]));
  return id => byId.get(id) || null;
}

function resolveLetterModelSelection(s) {
  if (!s) return {ready: false, fallbackOnly: true, targetProvider: '', targetModel: '', effort: ''};
  const mailSettings = mailState(s).settings || {};
  const pref = mailSettings.letterModel || 'scene';
  if (pref === 'fallback') return {ready: false, fallbackOnly: true, targetProvider: '', targetModel: '', effort: ''};
  const rawEffort = mailSettings.letterEffort || 'model';
  const resolvedRoleEffort = rawEffort === 'scene' ? (s.ui?.sceneEffort || 'model') : rawEffort;
  const effort = resolvedRoleEffort && resolvedRoleEffort !== 'model' ? resolvedRoleEffort : '';
  const status = modelClient.status || {};
  const configured = new Set(status.configuredProviders || []);
  const registered = Array.isArray(status.registeredModels) ? status.registeredModels : [];
  if (pref && pref !== 'scene' && pref.includes(':')) {
    const idx = pref.indexOf(':');
    const targetProvider = pref.slice(0, idx);
    const targetModel = pref.slice(idx + 1);
    const matchesCurrent = status.phase === 'ready' && status.provider === targetProvider && status.model === targetModel;
    const isRegistered = registered.some(item => item.provider === targetProvider && item.model === targetModel);
    const providerReady = !configured.size || configured.has(targetProvider);
    if (matchesCurrent || (isRegistered && providerReady && (status.phase === 'ready' || configured.has(targetProvider)))) {
      return {ready: true, fallbackOnly: false, targetProvider, targetModel, effort};
    }
    return {ready: false, fallbackOnly: false, targetProvider, targetModel, effort, missingSelected: true};
  }
  return {ready: status.phase === 'ready', fallbackOnly: false, targetProvider: '', targetModel: '', effort};
}

function resolveSummaryModelSelection(s) {
  if (!s) return {ready: false, targetProvider: '', targetModel: '', effort: ''};
  const settings = chronicleState(s).settings || {};
  const pref = settings.summaryModel || 'scene';
  const rawEffort = settings.summaryEffort || 'model';
  const resolvedRoleEffort = rawEffort === 'scene' ? (s.ui?.sceneEffort || 'model') : rawEffort;
  const effort = resolvedRoleEffort && resolvedRoleEffort !== 'model' ? resolvedRoleEffort : '';
  const status = modelClient.status || {};
  const configured = new Set(status.configuredProviders || []);
  const registered = Array.isArray(status.registeredModels) ? status.registeredModels : [];
  if (pref && pref !== 'scene' && pref.includes(':')) {
    const idx = pref.indexOf(':');
    const targetProvider = pref.slice(0, idx);
    const targetModel = pref.slice(idx + 1);
    const matchesCurrent = status.phase === 'ready' && status.provider === targetProvider && status.model === targetModel;
    const isRegistered = registered.some(item => item.provider === targetProvider && item.model === targetModel);
    const providerReady = !configured.size || configured.has(targetProvider);
    if (matchesCurrent || (isRegistered && providerReady && (status.phase === 'ready' || configured.has(targetProvider)))) {
      return {ready: true, targetProvider, targetModel, effort};
    }
    return {ready: false, targetProvider, targetModel, effort, missingSelected: true};
  }
  return {ready: status.phase === 'ready', targetProvider: '', targetModel: '', effort};
}

function mailModelReady(s) {
  const sel = resolveLetterModelSelection(s);
  return Boolean(sel.ready && !sel.fallbackOnly);
}

// UI-only mail changes do not alter the scene, map or the other notebook pages.
// Keep those mounted and share the existing derived-data cache for this page.
function showMailPanel({resetListScroll = false} = {}) {
  const page = $('play-status-rail')?.querySelector('[data-sb-page="mail"]');
  if (!page || !playing()) return showPlay();
  if (mailBodyComposing?.isConnected && page.contains(mailBodyComposing)) {
    mailPanelRefreshPending = true;
    return;
  }
  mailPanelRefreshPending = false;
  const focused = page.contains(document.activeElement) ? document.activeElement : null;
  const fieldName = focused?.getAttribute('data-mail-field');
  const wasSearch = focused?.matches('[data-mail-search]');
  const selection = focused && 'selectionStart' in focused ? [focused.selectionStart, focused.selectionEnd] : null;
  const scrollTop = page.scrollTop;
  const scrollRegions = ['.cb-sheet-in', '.cb-mail-list', '.cb-mail-right', '.cb-mail-rows'];
  const scrollPositions = scrollRegions.map(selector => [selector, page.querySelector(selector)?.scrollTop ?? 0]);
  const nextHtml = withDerivedCache(() => renewalCopy(bookPageFour(state, {mailUI, modelReady: mailModelReady(state)})));
  // AI 서신 통신 단계(requesting → streaming → receiving → save) 갱신 시 봉투 DOM을
  // 통째로 갈아 끼우지 않고 patchNode로 제자리 갱신해 밀랍 맥동·우표가 초기화되지 않게 한다.
  if (mailUI.busyMailId && page.querySelector('.cb-env-stage.is-busy')) {
    const tpl = document.createElement('template');
    tpl.innerHTML = `<div role="tabpanel" class="${h(page.className)}" id="${h(page.id)}" aria-labelledby="${h(page.getAttribute('aria-labelledby') || '')}" data-sb-page="mail">${nextHtml}</div>`;
    patchNode(page, tpl.content.firstElementChild);
  } else {
    page.innerHTML = nextHtml;
  }
  page.scrollTop = scrollTop;
  for (const [selector, position] of scrollPositions) {
    const region = page.querySelector(selector);
    if (!region) continue;
    region.scrollTop = resetListScroll && (selector === '.cb-mail-rows' || selector === '.cb-mail-list') ? 0 : position;
  }
  const nextField = fieldName ? page.querySelector(`[data-mail-field="${CSS.escape(fieldName)}"]`)
    : wasSearch ? page.querySelector('[data-mail-search]') : null;
  if (nextField) {
    nextField.focus({preventScroll: true});
    if (selection && selection[0] !== null) {
      try { nextField.setSelectionRange(...selection); } catch {}
    }
  }
  motion.sync();
}

function syncMailTelemetryNodes() {
  if (!mailUI.busyMailId) return;
  const page = $('play-status-rail')?.querySelector('[data-sb-page="mail"]');
  if (!page) return;
  const elapsedMs = mailUI.busyStartedAt ? Math.max(0, Date.now() - mailUI.busyStartedAt) : 0;
  for (const node of page.querySelectorAll('[data-mail-timer]')) {
    node.textContent = formatTelemetryElapsed(elapsedMs);
  }
  for (const node of page.querySelectorAll('[data-mail-tok]')) {
    if (mailUI.busyTokens > 0) {
      node.hidden = false;
      node.textContent = `${mailUI.busyTokens} tok`;
    } else {
      node.hidden = true;
      node.textContent = '';
    }
  }
}

function stopMailWaitTimer() {
  if (mailWaitTimer) { clearInterval(mailWaitTimer); mailWaitTimer = null; }
}

function startMailWaitTimer() {
  stopMailWaitTimer();
  mailWaitTimer = setInterval(() => {
    if (!mailUI.busyMailId || !playing()) { stopMailWaitTimer(); return; }
    syncMailTelemetryNodes();
  }, 100);
}

function resetMailRequestState() {
  stopMailWaitTimer();
  mailAbortController = null;
  mailUI = {...mailUI, busyMailId: null, busyStage: null, busyStartedAt: 0, busyTokens: 0, busyCanCancel: false};
}

// 입력칸 뒤 뱃지 층: 명령 자리에만 뱃지 바탕을 그린다. 글자는 입력칸이 그대로 그리고, 층은 입력칸과 같은 자리 · 글꼴 · 스크롤을 따른다.
const BADGE_STYLE = ['fontFamily','fontSize','fontWeight','fontStyle','letterSpacing','lineHeight','wordSpacing','textIndent','textTransform',
  'paddingTop','paddingRight','paddingBottom','paddingLeft','borderTopWidth','borderRightWidth','borderBottomWidth','borderLeftWidth','boxSizing','tabSize'];
function syncComposerBadges() {
  const field = $('draft');
  const layer = content.querySelector('[data-composer-badges]');
  if (!field || !layer) return;
  const value = field.value;
  if (!playing() || (!value.includes('/') && !readOoc(value))) {
    if (!layer.hidden) { layer.hidden = true; layer.textContent = ''; }
    delete layer.dataset.html;
    field.classList.remove('has-rp-badges');
    return;
  }
  const html = rpCommandBadgesHTML(state, value);
  const marked = html.includes('<mark');
  field.classList.toggle('has-rp-badges', marked);
  layer.hidden = !marked;
  if (!marked) return;
  if (layer.dataset.html !== html) { layer.innerHTML = html; layer.dataset.html = html; }
  const style = getComputedStyle(field);
  for (const key of BADGE_STYLE) layer.style[key] = style[key];
  layer.style.left = field.offsetLeft+'px';
  layer.style.top = field.offsetTop+'px';
  layer.style.width = field.offsetWidth+'px';
  layer.style.height = field.offsetHeight+'px';
  layer.scrollTop = field.scrollTop;
}

function setRpCommandMenu(open) {
  const toggle = content.querySelector('[data-act="rp-command-menu"]');
  const menu = content.querySelector('#rp-command-menu');
  if (!toggle || !menu) return;
  menu.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) menu.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
}

// 고른 명령을 쓰던 문장의 커서 자리에 넣는다. 앞뒤 낱말과 붙지 않게 띄어 쓴다.
function insertRpCommand(sample) {
  const field = $('draft');
  if (!field || !canAct()) return;
  const value = field.value;
  if (sample === 'ooc- ') {
    if (!readOoc(value)) {
      if (value.length + sample.length > field.maxLength) return notice('ooc-를 넣을 수 있게 글을 조금 줄여 줘.');
      field.value = sample+value;
      field.dispatchEvent(new Event('input', {bubbles:true}));
    }
    field.focus({preventScroll:true});
    field.setSelectionRange(field.value.length, field.value.length);
    return;
  }
  const start = field.selectionStart ?? value.length;
  const end = field.selectionEnd ?? start;
  const before = value.slice(0, start), after = value.slice(end);
  const lead = before && !/\s$/u.test(before) ? ' ' : '';
  const body = sample.endsWith(' ') ? sample : sample+' ';
  const trail = after && !/^\s/u.test(after) && !body.endsWith(' ') ? ' ' : '';
  field.value = before+lead+body+trail+after;
  const caret = (before+lead+body).length;
  field.focus({preventScroll:true});
  field.setSelectionRange(caret, caret);
  field.dispatchEvent(new Event('input', {bubbles:true}));
}

function syncMailDraftIntentUI() {
  const host = content.querySelector('[data-mail-intent-host]');
  if (!host) return;
  const html = playing() ? mailDraftSuggestion(state) : '';
  if (host.innerHTML !== html) host.innerHTML = html;
}

function syncMailCharCountUI(textarea) {
  const rail = $('play-status-rail');
  if (!rail || !state) return;
  const len = characterCount(textarea.value.trim());
  const tooShort = len < MAIL_LIMITS.minBody;
  const tooLong = len > MAIL_LIMITS.maxBody;
  const counter = rail.querySelector('[data-mail-char-count]');
  if (counter) {
    counter.textContent = `${len} / ${MAIL_LIMITS.maxBody}자 (최소 ${MAIL_LIMITS.minBody}자)`;
    applyMailLengthMood(counter, len, MAIL_LIMITS);
  }
  const submit = rail.querySelector('[data-act="mail-compose-submit"]');
  if (submit) {
    // 길이가 경계를 넘나들 때만 버튼 상태 동기화
    // Tooltip enhancement moves title into data-tooltip. Either form must
    // still identify the length-only block when the player finishes typing.
    const prevWasLenOnly = submit.disabled && /본문/.test(submit.title || submit.dataset.tooltip || '');
    if (!tooShort && !tooLong && prevWasLenOnly) {
      showMailPanel();
      const nextArea = $('play-status-rail')?.querySelector('[data-mail-field="text"]');
      if (nextArea && document.activeElement !== nextArea) {
        const pos = textarea.selectionStart ?? textarea.value.length;
        nextArea.focus({preventScroll: true});
        try { nextArea.setSelectionRange(pos, pos); } catch {}
      }
    } else if ((tooShort || tooLong) && !submit.disabled) {
      // Recheck every send condition and update the visible hint and tooltip
      // together, including when a valid draft becomes too short or too long.
      showMailPanel();
    }
  }
}

// 목장 탭을 열 때 수거 시각이 지난 납품 상자를 정산한다(장면이 끝날 때도 정산된다).
async function settleShippingIfDue() {
  if (!playing() || state.pendingReply) return;
  if (!shippingView(state).due) return;
  let shipped = null;
  const ok = await update(next => { shipped = settleRanchShipping(next); });
  if (!ok || !shipped) return;
  show();
  showToast('납품 상자', '수거꾼이 '+shipped.count+'개를 가져갔다 · 동화 '+shipped.coins+'닢');
}

async function settleGateIfDue() {
  if (!playing() || state.pendingReply) return;
  if (!gateSettlementDue(state)) return;
  let settled = null;
  const ok = await update(next => { settled = settleGateNotes(next); });
  if (!ok || !settled) return;
  show();
}

async function syncMailIfNeeded() {
  if (!playing() || state.pendingReply) return;
  const last = state.field?.mail?.meta?.syncedAt;
  if (last === state.clock?.elapsedMinutes) return;
  const ok = await update(next => { syncMailState(next, mailItemResolver(next)); });
  if (ok) show();
}

function prepareMailCompose({to = null, replyTo = null} = {}) {
  return withDerivedCache(() => prepareMailComposeNow({to, replyTo}));
}

function prepareMailComposeNow({to = null, replyTo = null} = {}) {
  const recips = eligibleMailRecipients(state, {includeHand:true});
  const matched = to ? recips.find(r => r.id === to) : null;
  const chosen = matched || recips[0] || null;
  const giftables = (fieldView(state).bag || []).filter(isGiftableMailItem);
  const apptPlaces = chosen?.toKind === 'fixed' ? eligibleAppointmentPlaces(state, chosen.id) : [];
  const apptDays = eligibleAppointmentDays(state);
  mailUI = {
    ...mailUI,
    mode: 'compose',
    compose: {
      group: chosen?.toKind || 'fixed',
      to: chosen?.id || '',
      replyTo: replyTo || null,
      hand: Boolean(chosen?.handOnly),
      noReply: false,
      text: '',
      useItem: false,
      item: giftables[0]?.id || '',
      useAppt: false,
      apptPlace: apptPlaces[0]?.id || '',
      apptDay: apptDays[0]?.day || 0,
      apptSlot: '저녁',
      useApology: false,
      express: false,
    },
  };
}

let unsealingMailId = null;

function revealOpenedMail(id) {
  markMailUnfolded(id);
  mailUI = {...mailUI, selectedId: id, justUnsealedId: id, unsealedRibbonId: id};
  show();
  flushMailUnfold($('play-status-rail'));
  // 1회 개봉 애니메이션 마크업은 첫 렌더에만 소비하고, 이후 재렌더(간직하기·필터·탭 복귀 등)에서는
  // 정적인 분리 밀랍 리본만 남겨 펼침 모션이 반복되지 않게 한다.
  if (mailUI.justUnsealedId === id) {
    mailUI = {...mailUI, justUnsealedId: null, unsealedRibbonId: id};
  }
}

async function handleMailUnseal(id, mode) {
  if (!playing() || !id || mailUI.busyMailId || unsealingMailId || state.pendingReply) return;
  const slot = state.id;
  const entry = mailState(state).inbox.find(m => m.id === id);
  if (!entry || entry.openedAt != null) return;

  // 13.1절: 턴 되감기 등으로 이미 저장해 둔 원고가 있으면 모델을 다시 부르지 않는다.
  const cached = cachedMailBody(state, id);
  if (cached) {
    unsealingMailId = id;
    try {
      const ok = await update(next => { openMailEntry(next, id, cached); });
      if (ok && playing() && state.id === slot) {
        sfx.play('letterOpen');
        await playMailUnsealBeat($('play-status-rail'));
        if (!playing() || state.id !== slot) return;
        revealOpenedMail(id);
        announce(`${entry.from}의 편지를 뜯어 읽었어.`);
      }
    } finally {
      if (unsealingMailId === id) unsealingMailId = null;
    }
    return;
  }

  const sel = resolveLetterModelSelection(state);
  const wantFallback = mode === 'fallback' || entry.kind === 'notice' || entry.kind === 'random' || sel.fallbackOnly;
  if (wantFallback) {
    unsealingMailId = id;
    try {
      let opened = null;
      const ok = await update(next => {
        const target = mailState(next).inbox.find(m => m.id === id);
        if (!target) throw new Error('편지를 찾을 수 없어.');
        opened = openMailEntry(next, id, buildFallbackLetter(next, target));
      });
      if (ok && opened && playing() && state.id === slot) {
        if (mailUI.mailError?.id === id) mailUI = {...mailUI, mailError: null};
        sfx.play('letterOpen');
        await playMailUnsealBeat($('play-status-rail'));
        if (!playing() || state.id !== slot) return;
        revealOpenedMail(id);
        if (entry.enclosed) showToast('동봉품 수령', `${entry.from}의 편지에서 동봉품을 꺼내 가방에 넣었습니다.`);
        else if (entry.appointment?.status === 'confirmed') showToast('약속 확정', `${entry.from}과(와)의 약속이 「알아둔 일정」에 올랐습니다.`);
        announce(`${entry.from}의 편지를 뜯어 읽었어.`);
      }
    } finally {
      if (unsealingMailId === id) unsealingMailId = null;
    }
    return;
  }

  if (modelClient.status.phase === 'connecting') await refreshModelSettings();
  const resolved = resolveLetterModelSelection(state);
  if (!resolved.ready) {
    const msg = resolved.missingSelected
      ? '설정한 서신 모델의 연결 상태를 확인해 줘. 게임 설정에서 다른 모델을 고르거나 「기본 서술로 읽기」를 이용할 수 있어.'
      : '서신 받을 모델이 연결되어 있지 않아. 게임 설정에서 모델·API 키를 확인하거나 「기본 서술로 읽기」를 눌러 줘.';
    mailUI = {...mailUI, mailError: {id, message: msg}};
    showMailPanel();
    notice(msg);
    return;
  }

  const controller = new AbortController();
  mailAbortController = controller;
  mailUI = {
    ...mailUI,
    busyMailId: id,
    busyStage: 'requesting',
    busyStartedAt: Date.now(),
    busyTokens: 0,
    busyCanCancel: true,
    mailError: null,
  };
  showMailPanel();
  startMailWaitTimer();
  const refreshIfVisible = () => {
    if (playing() && state.id === slot && notebookOpen && statusTab === 'mail') showMailPanel();
  };
  let openedUnsealId = null;
  try {
    if (diaryWriter.pending) await diaryWriter.pending;
    if (controller.signal.aborted || state?.id!==slot) return;
    const {buildMailRequest} = await import('./game/mail-request.js');
    if (controller.signal.aborted || state?.id!==slot) return;
    const req = buildMailRequest(state, id);
    const result = await modelClient.letter({
      system: req.system,
      prompt: req.prompt,
      useGuide: req.useGuide,
      ...(req.extendedMemory ? {extendedMemory: true} : {}),
      ...(resolved.effort ? {effort: resolved.effort} : {}),
      ...(resolved.targetProvider ? {targetProvider: resolved.targetProvider, targetModel: resolved.targetModel} : {}),
    }, {
      context: {turn: state.turn, playerName: state.player.name},
      signal: controller.signal,
      onStage(stage) {
        if (mailUI.busyMailId !== id || mailUI.busyStage === stage) return;
        mailUI = {...mailUI, busyStage: stage};
        refreshIfVisible();
      },
      onTelemetry(frame) {
        if (mailUI.busyMailId !== id || !frame) return;
        let stageChanged = false;
        if (frame.phase === 'usage') {
          const nextStage = frame.usageFinal ? 'receiving' : 'streaming';
          if (mailUI.busyStage !== nextStage) {
            mailUI = {...mailUI, busyStage: nextStage};
            stageChanged = true;
          }
        }
        const outTok = frame.usage?.output ?? frame.outputTokens;
        if (Number.isFinite(outTok) && outTok > 0 && outTok !== mailUI.busyTokens) {
          mailUI = {...mailUI, busyTokens: outTok};
        }
        if (stageChanged) refreshIfVisible();
        else syncMailTelemetryNodes();
      },
    });
    if (!playing() || state.id !== slot) return;
    const check = validateLetterResponse(result.text, {senderName: entry.from, senderTitle: entry.formal?.sender, repairSignature: true});
    if (!check.ok) {
      throw new Error(`편지 형식을 확인하지 못했어(${check.reason}). 봉투는 뜯지 않은 채 두었으니 다시 시도하거나 기본 서술로 읽어 줘.`);
    }
    if (mailUI.busyMailId === id) {
      mailUI = {...mailUI, busyStage: 'save', busyCanCancel: false};
      refreshIfVisible();
    }
    const ok = await update(next => {
      openMailEntry(next, id, {
        ...check.letter,
        source: 'model',
        provider: result.provider || '',
        model: result.model || '',
      });
    });
    if (ok) {
      openedUnsealId = id;
      sfx.play('letterOpen');
      if (entry.enclosed) showToast('동봉품 수령', `${entry.from}의 편지에서 동봉품을 꺼내 가방에 넣었습니다.`);
      else if (entry.appointment?.status === 'confirmed') showToast('약속 확정', `${entry.from}과(와)의 약속이 「알아둔 일정」에 올랐습니다.`);
      announce(`${entry.from}의 편지를 뜯어 읽었어.`);
    }
  } catch (error) {
    if (error?.code === 'cancelled' || controller.signal.aborted) {
      showToast('편지함', '편지 요청을 중단했습니다. 봉투는 봉인된 채 남았습니다.');
      announce('편지 요청을 중단했어.');
    } else {
      const msg = error.message || '편지를 받아오지 못했어. 봉투는 그대로 두었으니 다시 시도하거나 기본 서술로 읽어 줘.';
      mailUI = {...mailUI, mailError: {id, message: msg}};
      notice(msg);
    }
  } finally {
    if (mailAbortController === controller) {
      resetMailRequestState();
      if (playing() && state.id === slot) {
        if (openedUnsealId) revealOpenedMail(openedUnsealId);
        else show();
      }
    }
  }
}

async function handleMailRewrite(id, trigger) {
  if (!playing() || !id || mailUI.busyMailId || state.pendingReply) return;
  const slot = state.id;
  const entry = mailState(state).inbox.find(m => m.id === id);
  if (!entry || entry.kind === 'notice' || entry.openedAt === null) return;
  if (modelClient.status.phase === 'connecting') await refreshModelSettings();
  const resolved = resolveLetterModelSelection(state);
  if (resolved.fallbackOnly || !resolved.ready) {
    notice('다시 쓰기를 하려면 게임 설정의 「서신 받을 모델」에서 연결된 모델을 선택해 줘.');
    return;
  }
  const extraGuidance = await promptRegeneration({
    turn: state.turn,
    turnText: `${entry.from}의 편지`,
    title: '편지 다시 쓰기',
    description: '원하는 어조나 강조하고 싶은 내용을 적어 줘.<br>새로 쓴 본문을 보관하고 보낸 사람도 그 내용으로 기억해. 동봉품·약속·신뢰는 그대로야.',
    placeholder: '조금 더 다정한 어조로 써 줘.\n안부 인사 뒤에 최근 날씨 이야기를 덧붙여 줘.',
    submitLabel: '다시 쓰기',
    trigger,
  });
  if (extraGuidance === null) return;
  if (!playing() || state.id !== slot) return;

  const controller = new AbortController();
  mailAbortController = controller;
  mailUI = {
    ...mailUI,
    busyMailId: id,
    busyStage: 'requesting',
    busyStartedAt: Date.now(),
    busyTokens: 0,
    busyCanCancel: true,
    mailError: null,
  };
  showMailPanel();
  startMailWaitTimer();
  const refreshIfVisible = () => {
    if (playing() && state.id === slot && notebookOpen && statusTab === 'mail') showMailPanel();
  };
  try {
    if (diaryWriter.pending) await diaryWriter.pending;
    if (controller.signal.aborted || state?.id!==slot) return;
    const {buildMailRequest} = await import('./game/mail-request.js');
    if (controller.signal.aborted || state?.id!==slot) return;
    const req = buildMailRequest(state, id, {extraGuidance});
    const result = await modelClient.letter({
      system: req.system,
      prompt: req.prompt,
      useGuide: req.useGuide,
      ...(req.extendedMemory ? {extendedMemory: true} : {}),
      ...(resolved.effort ? {effort: resolved.effort} : {}),
      ...(resolved.targetProvider ? {targetProvider: resolved.targetProvider, targetModel: resolved.targetModel} : {}),
    }, {
      context: {turn: state.turn, playerName: state.player.name},
      signal: controller.signal,
      onStage(stage) {
        if (mailUI.busyMailId !== id || mailUI.busyStage === stage) return;
        mailUI = {...mailUI, busyStage: stage};
        refreshIfVisible();
      },
      onTelemetry(frame) {
        if (mailUI.busyMailId !== id || !frame) return;
        let stageChanged = false;
        if (frame.phase === 'usage') {
          const nextStage = frame.usageFinal ? 'receiving' : 'streaming';
          if (mailUI.busyStage !== nextStage) {
            mailUI = {...mailUI, busyStage: nextStage};
            stageChanged = true;
          }
        }
        const outTok = frame.usage?.output ?? frame.outputTokens;
        if (Number.isFinite(outTok) && outTok > 0 && outTok !== mailUI.busyTokens) {
          mailUI = {...mailUI, busyTokens: outTok};
        }
        if (stageChanged) refreshIfVisible();
        else syncMailTelemetryNodes();
      },
    });
    if (controller.signal.aborted || !playing() || state.id !== slot) return;
    const check = validateLetterResponse(result.text, {senderName: entry.from, senderTitle: entry.formal?.sender, repairSignature: true});
    if (!check.ok) {
      throw new Error(`다시 쓴 편지 형식을 확인하지 못했어(${check.reason}). 이전 편지는 그대로 보관되어 있어.`);
    }
    if (mailUI.busyMailId === id) {
      mailUI = {...mailUI, busyStage: 'save', busyCanCancel: false};
      refreshIfVisible();
    }
    const ok = await update(next => {
      openMailEntry(next, id, {
        ...check.letter,
        source: 'model',
        provider: result.provider || '',
        model: result.model || '',
      }, {isRewrite: true});
    });
    if (ok) {
      sfx.play('paper');
      showToast('편지 다시 쓰기', `${entry.from}의 편지와 기억에 새 내용을 반영했습니다.`);
      announce(`${entry.from}의 편지를 다시 썼어.`);
    }
  } catch (error) {
    if (error?.code === 'cancelled' || controller.signal.aborted) {
      showToast('편지함', '편지 다시 쓰기 요청을 중단했습니다.');
      announce('편지 다시 쓰기 요청을 중단했어.');
    } else {
      notice(error.message || '편지를 다시 받지 못했어. 이전 편지는 그대로 보관되어 있어.');
    }
  } finally {
    if (mailAbortController === controller) {
      resetMailRequestState();
      if (playing() && state.id === slot) show();
    }
  }
}

async function handleMailComposeSubmit() {
  if (!playing() || state.pendingReply) return;
  const c = mailUI.compose;
  const recips = eligibleMailRecipients(state, {includeHand:true});
  const recip = recips.find(r => r.toKind === c.group && r.id === c.to);
  if (!recip || (c.hand && !recip.canHand)) return notice('지금은 전할 수 없어. 받는 이와 전달 방법을 다시 확인해 줘.');
  const isFixed = recip.toKind === 'fixed';
  const giftables = (fieldView(state).bag || []).filter(isGiftableMailItem);
  const apptPlaces = isFixed ? eligibleAppointmentPlaces(state, recip.id) : [];
  const apptDays = isFixed ? eligibleAppointmentDays(state) : [];
  const extras = {};
  if (isFixed && c.useItem) {
    const itemId = giftables.some(g => g.id === c.item) ? c.item : giftables[0]?.id;
    if (itemId) extras.item = itemId;
  }
  if (isFixed && c.useAppt) {
    const place = apptPlaces.some(p => p.id === c.apptPlace) ? c.apptPlace : apptPlaces[0]?.id;
    const day = apptDays.some(d => d.day === Number(c.apptDay)) ? Number(c.apptDay) : apptDays[0]?.day;
    if (place && Number.isSafeInteger(day)) {
      extras.appointment = {place, day, slot: c.apptSlot || '저녁'};
    }
  }
  if (isFixed && c.useApology) extras.apology = true;

  let outcome = null;
  const ok = await update(next => {
    outcome = composeMail(next, {
      to: recip.id,
      toKind: recip.toKind,
      text: c.text,
      stationery: c.stationery,
      extras,
      hand: Boolean(c.hand || recip.handOnly),
      noReply: Boolean(c.noReply),
      express: Boolean(c.express),
    }, mailItemResolver(next));
  });
  if (!ok || !outcome) return;
  mailUI = {
    ...freshMailUI(),
    box: 'outbox',
    mode: 'read',
    selectedId: outcome.entry.id,
  };
  sfx.play(outcome.sent ? 'send' : 'paper');
  show();
  if (outcome.entry.handDelivered) {
    const message = outcome.entry.status === 'returned' ? `${recip.name}에게 건넨 편지가 반송됐습니다.` : `${recip.name}에게 편지를 손으로 전했습니다.`;
    showToast('편지 전달', message);
    announce(message);
    return;
  }
  showToast(
    outcome.sent ? '편지 부침' : '부칠 편지 보관',
    outcome.sent ? `${recip.name}에게 편지를 부쳤습니다.` : `${recip.name}에게 쓸 편지를 편지 가방에 넣어 두었습니다.`
  );
  announce(outcome.sent ? `${recip.name}에게 편지를 부쳤어.` : `${recip.name}에게 쓸 편지를 보관했어.`);
}

function paintReplyControls() {
  if (dialog.open && activePanel === 'settings') renderPanel(peek);
  if (playing() && notebookOpen && statusTab === 'mail') showMailPanel();
  const charHost = playWindows.get('character');
  if (charHost) renderInfoWindow('character', charHost);
  const status = $('reply-controls');
  const picker = content.querySelector('[data-composer-model]');
  if (!state || !status || !picker) {
    const onboardingNotice = content.querySelector('[data-creation-ai-notice]');
    if (onboardingNotice) onboardingNotice.hidden = modelClient.status?.phase === 'ready';
    syncWaitingTelemetry();
    return;
  }
  const practice = state.ui.replyMode !== 'ai';
  const pending = state.pendingReply;
  const target = pending ? null : currentRegenerationTarget(state);
  const cacheKey = pending?.id ?? (target && regenerationKey(target));
  const cachedAnswer = Boolean(cacheKey && answerCache.read(state.id,cacheKey));
  const waiting = Boolean(activeReplyKind || changingModel);
  const locked = waiting || cachedAnswer || switching || sending;
  const link = modelClient.status;
  syncWaitingTelemetry(link);
  const footerMarkup = waiting
    ? ''
    : replyControls({practice,pending,busy:Boolean(activeReplyKind),changingModel,link,failure:replyError,cachedAnswer});
  for (const [host, markup] of [
    [picker, modelPicker(link,{practice,pending,locked})],
    [status, footerMarkup],
  ]) {
    if (sourceMarkup.get(host) === markup) continue;
    host.innerHTML = markup;
    sourceMarkup.set(host,markup);
  }
  status.hidden = !footerMarkup;
  const regenerate=$('regenerate-scene');
  if (regenerate) {
    const reason = waiting ? '장면 응답을 기다리는 중' :
      sending || switching || savingProfile || changingParty ? '현재 작업을 마친 뒤 다시 받을 수 있어.' :
      !pending && !target ? '이 장면은 게임에서 확정한 기록이야.' :
      !cachedAnswer && target?.mode!=='missing' && ((practice && !pending) || link.phase!=='ready') ? '다시 받을 롤플레잉 모델을 선택해 줘.' : '';
    regenerate.disabled=Boolean(reason);
    regenerate.title=reason || (cachedAnswer ? '받은 장면 저장 다시 시도' : target?.mode==='missing' ? '같은 입력으로 답변 다시 받기' : '추가 지침을 입력하고 장면 다시 받기');
    regenerate.setAttribute('aria-busy',String(activeReplyKind === 'regenerate'));
  }
  for (const button of status.querySelectorAll('button')) button.disabled = sending || switching;
  for (const button of document.querySelectorAll('[data-act="delete-turn-answer"],[data-act="request-turn-rewind"],[data-act="confirm-turn-rewind"]')) {
    button.disabled = !canAct() || Boolean(editingLog);
  }
  for (const button of content.querySelectorAll('[data-act="toggle-rp-focus"],[data-act="toggle-stay"],[data-act="rp-command-menu"],[data-act="rp-command-insert"],[data-act="rp-item-template"],[data-act="rp-ooc-open"]')) {
    button.disabled = !canAct();
  }
  updateSendButton();
  for (const button of document.querySelectorAll('[data-act="inspect"],[data-act="move"],[data-act="choose"],[data-act="discover-city"],[data-act="campfire-open"],[data-act="inn-open"],[data-act="outer-dungeon-open"]')) {
    button.disabled = button.dataset.act === 'move' ? !canMove(button.dataset.id) : !canAct() || button.hasAttribute('data-expedition-locked') || button.hasAttribute('data-activity-locked');
  }
  for (const button of content.querySelectorAll('[data-job-stage]')) {
    button.disabled = button.hasAttribute('data-job-locked') || !canAct();
  }
  for (const button of content.querySelectorAll('.presence-person [data-act="presence-confirm"], .presence-person [data-act="party-change"]')) {
    button.disabled = button.hasAttribute('data-presence-locked') || !canAct();
  }
  for (const button of document.querySelectorAll('[data-act="remove-met-person"]')) {
    button.disabled = !canAct();
  }
}

function openModelSettings(trigger) {
  modelOpen = true;
  openPanel('settings',trigger);
  peek.querySelector('[data-model-settings] form')?.focus({preventScroll:true});
}

async function modelSaved(settings,{activate=false} = {}) {
  // Choosing a model prepares the next explicit player action. Pending turns wait for retry.
  if (activate && settings?.model && state && state.ui.replyMode !== 'ai') {
    if (!await update(next => {next.ui.replyMode = 'ai';})) return false;
  }
  replyError = '';
  paintReplyControls();
  return true;
}

function notifyTurnFieldChanges(beforeIds, turnId) {
  if (!state) return false;
  let sounded = false;
  const ready = fieldQuestView(state).filter(q => q.status === 'ready' && !beforeIds.has(q.id));
  for (const quest of ready) {
    showToast('QUEST READY', `「${quest.name}」 의뢰를 완료 처리할 수 있습니다.`);
  }
  if (ready.length) {
    sfx.play('questReady');
    sounded = true;
  }
  const turnEntries = turnId ? state.log.filter(entry => entry.rpQuestOf === turnId || entry.rpItemOf === turnId) : [];
  for (const entry of turnEntries) {
    if (entry.questEvent) {
      const {action, name} = entry.questEvent;
      if (action === 'offer' || action === 'accept') {
        showToast(action === 'accept' ? 'QUEST ACCEPTED' : 'NEW QUEST', `「${name}」 의뢰가 ${action === 'accept' ? '수락' : '등록'}되었습니다.`);
        if (!sounded) { sfx.play('questAccept'); sounded = true; }
      } else if (action === 'cancel' || action === 'remove') {
        showToast('QUEST REMOVED', `「${name}」 의뢰가 ${action === 'remove' ? '철회' : '중단'}되었습니다.`);
        if (!sounded) { sfx.play('questCancel'); sounded = true; }
      }
    }
    if (entry.itemChange) {
      const {action, name, quantity, categoryLabel} = entry.itemChange;
      const prefix = categoryLabel ? `[${categoryLabel}] ` : '';
      showToast(action === 'add' ? 'ITEM GET' : 'ITEM USED', `${prefix}${name} ×${quantity} ${action === 'add' ? '획득' : '소비/반납'}`);
      if (!sounded) { sfx.play(action === 'add' ? 'buy' : 'use'); sounded = true; }
    }
  }
  return sounded;
}

async function requestRegeneration(trigger,{regenerate=true} = {}) {
  if (!playing() || regenerationSubmitPending || $('regeneration-dialog')?.open || activeReplyKind || sending || changingModel || switching || savingProfile || changingParty) return;
  const pending=state.pendingReply;
  const target=pending ? null : currentRegenerationTarget(state);
  if (!pending && !target) return;
  const slot=state.id;
  const key=pending?.id ?? regenerationKey(target);
  const cached=answerCache.read(slot,key);
  const localOnly=pending ? !needsSceneModel(state,pending.id) :
    target?.mode==='missing' && (target.localOnly || state.ui.replyMode!=='ai' || modelClient.status.phase==='needs-settings');
  if (cached || localOnly) {
    sfx.play('send');
    return fetchSceneReply({regenerate});
  }
  const sameTarget=()=>playing() && state.id===slot && (pending ? state.pendingReply?.id===pending.id :
    !state.pendingReply && currentRegenerationTarget(state)?.token===target.token);
  if (regenerationDraft?.slot!==slot || regenerationDraft.key!==key) regenerationDraft={slot,key,text:''};
  const instructions=await promptRegeneration({turn:pending?.turn ?? target.turn,initialInstructions:regenerationDraft.text,trigger,
    onSubmit:()=>{regenerationSubmitPending=true;},
    onDraft:text=>{if (sameTarget()) regenerationDraft={slot,key,text};}});
  regenerationSubmitPending=false;
  if (instructions===null) return;
  if (!sameTarget()) return notice('다시 받을 장면이 바뀌었어. 현재 장면에서 다시 시도해 줘.');
  sfx.play('send');
  return fetchSceneReply({regenerate,instructions});
}

// 「요청 중단」을 누른 요청. 보내려던 행동이면 중단과 함께 기록에서 지운다(새로 적을 수 있게).
let userCancelledReply = null;

// 보내려다 그만둔 행동을 지운다. 대기 장면을 버리면 보내기 직전으로 돌아가고 입력줄이 다시 열린다.
async function discardPendingTurn({cancelled=false} = {}) {
  if (!playing() || !state.pendingReply || activeReplyKind || sending || switching || changingModel) return false;
  const slot = state.id;
  const id = state.pendingReply.id;
  let dropped = null;
  if (!await update(next => { dropped = discardPendingScene(next,id); })) return false;
  answerCache.clear(slot);
  if (regenerationDraft?.slot===slot && regenerationDraft.key===id) regenerationDraft=null;
  replyError = '';
  const turn = Number.isInteger(dropped?.turn) ? dropped.turn+'턴 ' : '';
  showToast(cancelled ? '요청 중단' : '행동 지움', turn+'행동을 지웠어. 새 행동을 적어 보내면 돼.');
  announce(turn+'행동을 지웠어. 새 행동을 적을 수 있어.');
  show();
  $('draft')?.focus({preventScroll:true});
  return true;
}

function refreshChronicleViews() {
  const jHost = playWindows.get('journal');
  if (jHost && playing()) renderInfoWindow('journal', jHost);
  if (dialog.open && activePanel === 'settings' && !modelOpen && !(editDraft && editSurface === 'settings')) {
    renderPanel(peek);
  }
}

async function runChapterSummary({beforePlace = null, afterPlace = null, force = false} = {}) {
  if (!playing() || !state) return false;
  if (summaryBusySlot) {
    if (force) notice('이전 장 요약을 작성하고 있어. 잠시만 기다려 줘.');
    return false;
  }
  if (!force && state.ui.replyMode !== 'ai') return false;
  if (modelClient.status.phase === 'connecting') await refreshModelSettings();
  const resolvedSummary = resolveSummaryModelSelection(state);
  if (!resolvedSummary.ready) {
    if (force) {
      notice(resolvedSummary.missingSelected
        ? '게임 설정의 「장 요약 모델」에서 선택한 모델이나 API 키를 다시 확인해 줘.'
        : '장 요약을 만들려면 게임 설정에서 모델과 API 키를 먼저 연결해 줘.');
    }
    return false;
  }
  const slot = state.id;
  const span = pendingChapterSpan(state, {beforePlace, afterPlace, force});
  if (!span) {
    if (force) notice('아직 요약할 새 구간이 충분하지 않아. 2턴 이상 진행한 뒤 다시 시도해 줘.');
    return false;
  }
  const lastToTurn = state.field?.chronicle?.chapters?.at(-1)?.toTurn ?? 0;
  const spanKey = `${lastToTurn}:${span.trigger}`;
  const backedOff = summaryBackoff.get(slot);
  if (!force && backedOff && backedOff.key === spanKey && state.turn < backedOff.untilTurn) return false;

  let req;
  try {
    req = buildChapterSummaryRequest(state, span);
  } catch (error) {
    if (force) notice(error.message || '장 요약 요청을 준비하지 못했어.');
    return false;
  }

  summaryBusySlot = slot;
  refreshChronicleViews();
  try {
    const result = await modelClient.summary(
      {
        system: req.system,
        prompt: req.prompt,
        ...(req.extendedMemory ? {extendedMemory: true} : {}),
        ...(resolvedSummary.effort ? {effort: resolvedSummary.effort} : {}),
        ...(resolvedSummary.targetProvider ? {targetProvider: resolvedSummary.targetProvider, targetModel: resolvedSummary.targetModel} : {}),
      },
      {context: {turn: span.toTurn, playerName: state.player.name}},
    );
    if (!playing() || state.id !== slot) return false;
    const check = validateSummaryResponse(result.text, {
      allowedPeople: req.eligibleCharacters,
      romanticPeople: req.romanticCharacters,
    });
    if (!check.ok) {
      throw new Error(`장 요약 형식을 확인하지 못했어(${check.reason}).`);
    }
    let chapter = null;
    const ok = await update(next => {
      chapter = commitChapterSummary(next, span, check.summary, {
        provider: result.provider || '',
        model: result.model || '',
        places: req.places,
        mailIds: req.mailIds,
        mailRevision: req.mailRevision,
        gateLogIds: req.gateLogIds,
        source: 'model',
      });
      if (next.pendingReply?.scene?.field && next.field?.chronicle) {
        next.pendingReply.scene.field.chronicle = structuredClone(next.field.chronicle);
      }
      return {skipCheckpointMerge: true, preserveRewindUndo: true};
    }, force ? notice : () => {});
    if (ok && chapter) {
      summaryBackoff.delete(slot);
      const noteCount = Object.keys(chapter.characterNotes || {}).length;
      showToast('장 요약 저장', `제${chapter.index}장 「${chapter.title}」 (${chapter.fromTurn}~${chapter.toTurn}턴${noteCount ? ` · 인물 기억 ${noteCount}명` : ''})`);
      announce(`제${chapter.index}장 요약이 저장됐어.`);
      return true;
    }
    return false;
  } catch (error) {
    if (!force && state?.id === slot) {
      summaryBackoff.set(slot, {key: spanKey, untilTurn: state.turn + 5});
    }
    if (force) notice(error.message || '장 요약을 만들지 못했어. 잠시 후 다시 시도해 줘.');
    return false;
  } finally {
    if (summaryBusySlot === slot) summaryBusySlot = null;
    refreshChronicleViews();
  }
}

async function fetchSceneReply({basic=false,regenerate=false,instructions='',timing=null,onDispatch=null} = {}) {
  if (!playing() || activeReplyKind || sending || changingModel || switching || savingProfile || changingParty) return;
  const pending=state.pendingReply;
  const target=regenerate && !pending ? currentRegenerationTarget(state) : null;
  if (!pending && !target) return;
  timing ??= createReplyTiming();
  let claimStarted=null,claimed=false,displayed=false;
  const refocusRegenerate=regenerate && document.activeElement===$('regenerate-scene');
  const slot = state.id;
  const id=pending?.id ?? regenerationKey(target);
  const replyStore = store;
  const turn=pending?.turn ?? target.turn;
  const sameTarget=()=>state?.id===slot && (pending ? state.pendingReply?.id===id :
    !state.pendingReply && currentRegenerationTarget(state)?.token===target.token);
  let discardAfter = false;
  const beforePlace = state.place;
  const beforeLogLen = state.log.length;
  const {beforeEncounters, beforeLevel, readyBefore} = withDerivedCache(() => ({
    beforeEncounters: activeEncounterDetails(state),
    beforeLevel: getJobView(state).level,
    readyBefore: new Set(fieldQuestView(state).filter(q => q.status === 'ready').map(q => q.id)),
  }));
  const cached = !basic && answerCache.read(slot,id);
  if (basic) sending = true;
  else {
    activeReplyKind = cached ? 'save' : regenerate ? 'regenerate' : 'generate';
    activeReplyStage = cached ? 'save' : 'requesting';
    activeReplyTelemetry = null;
  }
  editingLog = null;
  replyError = '';
  paintReplyControls();
  try {
    const missing=target?.mode==='missing';
    let localReplacement=!cached && missing && (target.localOnly || state.ui.replyMode!=='ai' || modelClient.status.phase==='needs-settings');
    const requestModel = !basic && !localReplacement && !cached && (Boolean(target) || needsSceneModel(state,id));
    if (requestModel && modelClient.status.phase !== 'ready') {
      await modelClient.getSettings();
      if (missing && modelClient.status.phase==='needs-settings') localReplacement=true;
      else if (modelClient.status.phase !== 'ready') {
        replyError = '게임 설정에서 모델과 API 키를 저장한 뒤 이 장면을 다시 받아 줘.';
        sfx.play('fail');
        return;
      }
    }
    if ((localReplacement || !requestModel) && instructions.trim()) {
      throw Error('추가 지침을 적용하려면 롤플레잉 모델을 선택한 뒤 다시 받아 줘.');
    }
    if (target) {
      if (draftDirty && !await saveDraft()) return;
      await saving;
    }
    if (!sameTarget()) return;
    claimStarted=timing.now();
    await store.reply(slot,id,async()=>{
      claimed=true;timing.add('lock',timing.now()-claimStarted);
      // Let the request start before rendering the staged scene and other panels.
      if (onDispatch) setTimeout(() => { if (sameTarget()) onDispatch(); },0);
      let reply = cached;
      const opening=target?.mode==='opening' ? timing.measure('prompt',()=>buildRegenerateOpeningRequest(state)) : null;
      if (requestModel && !localReplacement) {
        const reserve = regenerationGuidanceReserve(instructions);
        const requestOptions = reserve.total ? {reserveTotal: reserve.total, reserveSystem: reserve.system} : undefined;
        const request=opening || timing.measure('prompt',()=>withDerivedCache(()=>target ? buildCompletedSceneRequest(state,target,requestOptions) : buildSceneRequest(state,id,requestOptions)));
        const streamEnabled = streamPrefs.get().enabled;
        let previewState=state;
        if (streamEnabled) {
          activeStreamParser = createSceneStreamParser();
          activeStreamSlot = slot;
          syncStreamPreview();
        }
        const sceneInput = withRegenerationGuidance(request,instructions);
        const sceneEffort = state.ui?.sceneEffort;
        if (sceneEffort && sceneEffort !== 'model') sceneInput.effort = sceneEffort;
        reply=await timing.measure('model',()=>modelClient.generate(sceneInput,{
          timing,
          context:{...(opening ? {kind:'opening'} : {}),turn,playerName:state.player.name},
          onStage(stage) {
            if (!activeReplyKind) return;
            activeReplyStage = stage;
            syncWaitingTelemetry();
          },
          ...(streamEnabled ? {
            onDelta(delta) {
              if (!activeReplyKind || !activeStreamParser || activeStreamParser.sceneClosed) return;
              // update() replaces the saved state. Avoid hashing the whole game on
              // every token of a reroll. The final commit always rechecks sameTarget.
              if (state!==previewState) {
                if (!sameTarget()) return;
                previewState=state;
              }
              activeStreamParser.push(delta);
              scheduleStreamPreview();
            },
          } : {}),
          onTelemetry(frame) {
            if (!activeReplyKind || !frame) return;
            const outTok = frame.usage?.output ?? frame.outputTokens;
            if (frame.phase === 'usage') activeReplyStage = frame.usageFinal ? 'receiving' : 'streaming';
            if (Number.isFinite(outTok) && outTok > 0) {
              activeReplyTelemetry = {...activeReplyTelemetry, outputTokens: outTok};
            }
            syncWaitingTelemetry();
          },
        }));
        if (opening) reply={...reply,openingRequest:opening};
      }
      if (!sameTarget()) return;
      if (activeReplyKind) { activeReplyStage = 'save'; syncWaitingTelemetry(); syncStreamPreview(); }
      const commit=(next,replyId,result)=>{
        if (opening) applyRegeneratedOpening(next,result,result.openingRequest ?? opening);
        else if (target) replaceCompletedScene(next,target,result);
        else finishScene(next,replyId,result);
      };
      const saved = await update(next => {
        if (localReplacement) return replaceCompletedScene(next,target);
        if (reply) return answerCache.apply(next,id,reply,commit);
        return finishScene(next,id);
      }, message => {
        // Valid prose survives a storage failure. Rejected prose leaves the paid retry to the player.
        if (localReplacement || answerCache.read(slot,id)) notice(message);
        else { replyError = message; sfx.play('fail'); }
      },{timing,computeStage:'apply',saveStage:'saveAfter'});
      if (saved) timing.measure('render',()=>withDerivedCache(() => {
        answerCache.clear(slot);
        if (regenerationDraft?.slot===slot && regenerationDraft.key===id) regenerationDraft=null;
        announce(state.turn + (target ? '턴 장면을 다시 받았어.' : basic ? '턴 장면을 기본 서술로 마쳤어.' : '턴 장면이 도착했어.'));
        // 저장이 끝났으니 대기 표시를 먼저 끈다. 켜 둔 채 다시 그리면 새 장면 끝에 「받는 중」 뼈대가 붙으며 맨 아래로 내려간다.
        const streamed = Boolean(lastStreamSnapshot);
        if (!basic) {activeReplyKind = null; activeReplyStage = null; activeReplyTelemetry = null;}
        activeStreamParser = null; activeStreamSlot = null; clearStreamPreview();
        show();
        // 스트리밍으로 이미 따라 읽고 있었다면 끝부분을 유지하고, 한 번에 받은 경우엔 첫 줄부터 읽게 한다.
        if (streamed) {
          const reader = content.querySelector('[data-logscroll]');
          if (reader) reader.scrollTop = reader.scrollHeight;
        } else {
          scrollReaderToTop();
        }
        if (target) {
          sfx.play('arrive');
          return;
        }
        if (basic) content.focus({preventScroll:true});
        const changePinged = notifyTurnFieldChanges(readyBefore, pending.id);
        const turnAdded = state.log.slice(beforeLogLen);
        const combatSteps = combatSfxForTurn(turnAdded, {
          beforeEncounters,
          afterEncounters: activeEncounterDetails(state),
          beforeLevel,
          afterLevel: getJobView(state).level,
          phase: 'resolve',
        });
        if (combatSteps.length) {
          sfx.playSequence(combatSteps);
        } else if (!changePinged) {
          const turnRoll = state.log.findLast(entry => entry.turn === state.turn && entry.role === 'roll');
          if (turnRoll) sfx.play(turnRoll.success ? 'success' : 'fail');
          else if (state.place !== beforePlace && pending.scene?.place === beforePlace) sfx.play('footstep');
          else sfx.play('arrive');
        }
      }));
      if (saved) {displayed=true;timing.finish('shown');}
      if (saved && !target && !basic) {
        void runChapterSummary({beforePlace, afterPlace: state.place});
      }
    },target ? state.revision : undefined);
  } catch (error) {
    replyError = error.message || '장면을 받지 못했어. 같은 턴으로 다시 시도할 수 있어.';
    if (error?.code === 'cancelled') {
      sfx.play('click');
      // 보내려던 행동의 요청을 직접 멈췄으면 그 행동을 지운다. 끝난 장면을 다시 받던 중이면 원래 장면이 그대로 남는다.
      if (pending && userCancelledReply===id && state?.id===slot && state.pendingReply?.id===id) discardAfter = true;
      else showToast('요청 중단', replyError);
    } else sfx.play('fail');
  } finally {
    if (claimStarted!==null && !claimed) timing.add('lock',timing.now()-claimStarted);
    await replyStore.releasePreparedReply?.(slot);
    if (!displayed) timing.finish(userCancelledReply===id ? 'interrupted' : 'failed');
    if (userCancelledReply===id) userCancelledReply = null;
    if (basic) sending = false;
    else {
      activeReplyKind = null;
      activeReplyStage = null;
      activeReplyTelemetry = null;
    }
    activeStreamParser = null;
    activeStreamSlot = null;
    clearStreamPreview();
    paintReplyControls();
    if (refocusRegenerate && state?.id===slot && document.activeElement===document.body) {
      $('regenerate-scene')?.focus({preventScroll:true});
    }
  }
  if (discardAfter) await discardPendingTurn({cancelled:true});
}

function header() {
  const inPlay = playing();
  let targetBar = '';
  let navButtons = '';

  if (inPlay) {
    const here = chartedPlace(state,places[state.place]);
    const supBadgeCount = renewalWindows() ? 0 : fieldQuestView(state).filter(q => q.status === 'offered' || q.status === 'ready').length;
    const supBadge = supBadgeCount > 0
      ? `<span class="top-sup-badge dossier-mono" data-game-number="sup:count" data-game-value="${supBadgeCount}" data-game-pad="2" data-d3-track="sup" data-d3-kind="roll" data-d3-value="${supBadgeCount}"><span data-number-visual>${String(supBadgeCount).padStart(2, '0')}</span></span>`
      : '';

    const activeObjective = isRpFocusMode(state) ? `롤플레잉 집중 · ${here.name}` : objective(state);
    const weather = worldWeather(state).label;
    targetBar = `
      <span class="top-d3-clock" aria-label="지금 시각과 날씨">${topClockMarkHTML(daylightHour(state))}${h(formatWorldClock(state).replace(' · ',' ('+worldWeekday(state)+') · '))} · ${h(weather)}</span>
      <button type="button" class="top-objective-bar" data-act="focus-objective" title="지도에서 목표 지점 포커스">
        <span class="diamond top-obj-diamond" aria-hidden="true"></span>
        <span class="dossier-mono top-obj-k">${themeLabel('TARGET','목적지')}</span>
        <span class="top-obj-v" id="top-objective" data-type-text="hud:objective" data-type-value="${h(activeObjective)}">${h(activeObjective)}</span>
        <span class="dossier-mono top-obj-link">지도 ↗</span>
      </button>${plannerStripHTML(state)}`;

    // 리뉴얼: 등반자·동반자·의뢰는 등반자 수첩 한 곳에 있다. 상단에는 남은 창만 둔다.
    const book = renewalWindows();
    navButtons = `
      <nav class="globalnav dossier-top-nav" aria-label="플레이 도구">
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="field" aria-haspopup="dialog" aria-controls="window-field">
          <span class="dossier-mono top-btn-code">SUP</span><span>${book ? '보급' : '의뢰·보급'}</span>${book ? '' : supBadge}
        </button>
        <button type="button" class="topbutton top-drawer-btn top-cat-btn top-house-btn" data-act="open-panel" data-id="house" aria-haspopup="dialog" aria-controls="window-house">
          <span class="dossier-mono top-btn-code">HOME</span><span>안채</span>${houseNavBadge(state)}
        </button>${catNavVisible(state) ? `
        <button type="button" class="topbutton top-drawer-btn top-cat-btn" data-act="open-panel" data-id="cat" aria-haspopup="dialog" aria-controls="window-cat">
          <span class="dossier-mono top-btn-code">YARD</span><span>뒤뜰</span>${yardNavBadge(state) || catNavBadge(state)}
        </button>` : ''}
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="journal" aria-haspopup="dialog" aria-controls="window-journal">
          <span class="dossier-mono top-btn-code">LOG</span><span>일지</span>
        </button>
${book ? '' : `<button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="character" aria-haspopup="dialog" aria-controls="window-character">
          <span class="dossier-mono top-btn-code">ID</span><span>등반자</span>
        </button>`}
        <button type="button" class="topbutton top-drawer-btn mobile-only-nav" data-act="open-panel" data-id="map" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">MAP</span><span>지도</span>
        </button>
${book ? '' : `<button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="companion" aria-haspopup="dialog" aria-controls="window-companion">
          <span class="dossier-mono top-btn-code">NPC</span><span>동반자</span>
        </button>`}
      </nav>`;
  } else {
    navButtons = `
      <nav class="globalnav dossier-top-nav" aria-label="탐색 도구">
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="map" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">MAP</span><span>탐색 지도</span>
        </button>
      </nav>`;
  }

  const notebookToggle = inPlay ? btn(notebookOpen ? '장면으로' : '상태창','toggle-notebook','notebook','topbutton notebook-toggle',
    `aria-controls="play-status-rail" aria-expanded="${notebookOpen}"`) : '';
  const settings = !fault && !accounts?.screen ? btn('','open-panel',GAME_SETTINGS_ICON,'topbutton settings-toggle',
    'id="game-settings-button" data-id="settings" aria-label="게임 설정" title="게임 설정" aria-haspopup="dialog" aria-controls="map-dialog"') : '';

  const barMarkup = `<div class="topinner dossier-topinner" data-in-play="${inPlay ? '1' : '0'}">
    <div class="top-left">
      <div class="mastmark">
        <img class="dossier-emblem d3-hide" src="./assets/icon.png" width="28" height="28" alt="">${BRAND_MARK_SVG}
        <div class="dossier-brand-copy">
          <div class="dossier-brand-row">
            <span class="wordmark dossier-mono">NPSC</span>
            <span class="brand-title"><span class="brand-slash">// </span>탑 등반</span>
          </div>
          <div class="dossier-brand-sub dossier-mono">${themeLabel('TACTICAL DOSSIER HUD','탑을 오르는 이들의 기록')}</div>
        </div>
      </div>
    </div>
    ${targetBar}
    <div class="top-actions">
      ${inPlay && renewalWindows() ? topPurse(state) : ''}
      ${navButtons}
      ${notebookToggle}
      <div class="top-divider top-divider-sm" aria-hidden="true"></div>
      ${!fault ? musicBoxHTML() : ''}
      <div class="top-util-group">
        ${settings}
        ${sfxHeaderButton()}
      </div>
    </div>
  </div>`;
  const topbar = $('topbar');
  const existingBar = topbar.firstElementChild;
  if (inPlay && existingBar?.dataset?.inPlay === '1') {
    const tpl = document.createElement('template');
    tpl.innerHTML = barMarkup;
    patchNode(existingBar, tpl.content.firstElementChild);
    motion.sync();
  } else {
    topbar.innerHTML = barMarkup;
  }
  syncDisplayPrefsUI();
}

// 머리띠 높이는 ResizeObserver가 배치를 마친 뒤 알려 준다. 렌더 중에 offsetHeight를 읽으면
// 방금 고친 화면 전체의 스타일·배치를 그 자리에서 다시 계산하게 된다.
let headerHeight = '';
function syncHeaderHeight() {
  const height = $('topbar').offsetHeight + 'px';
  if (height === headerHeight) return;
  headerHeight = height;
  document.documentElement.style.setProperty('--game-header-height',height);
}

function campaignEntryButton() {
  const entry = campaignEntry(state);
  if (entry) return btn(entry === 'hall' ? '중앙 홀 경유 · 종문성 방면' : '종문성에서 본편 시작',
    'campaign-entry','room','tower-btn',`data-turn="${state.turn}"${canAct() ? '' : ' disabled'}`);
  return needsOpeningChoice(state) ? btn('첫 만남 다시 고르기','reselect-opening','users','tower-btn secondary') : '';
}

// 배치 값(scrollTop)은 화면을 고치기 전에 한꺼번에 읽는다. 머리띠나 장면을 고친 뒤에 읽으면
// 그때마다 문서 전체 스타일을 다시 계산해서, 수첩 한 번 여는 데 전체 재계산이 네댓 번 돌았다.
function readSceneScroll() {
  const scroll = content.querySelector('[data-logscroll]');
  const historyBodyBefore = content.querySelector('.stage-history-body');
  const sheetsBefore = content.querySelector('.play-desk .sb-sheets');
  const bagGridBefore = content.querySelector('.play-desk .sb-bag-grid-scroll');
  return {
    scroll, scrollTop:scroll?.scrollTop ?? 0,
    historyOpen:Boolean(content.querySelector('.stage-history')?.open),
    historyBodyBefore, historyScroll:historyBodyBefore?.scrollTop ?? 0,
    cityOpen:Boolean(content.querySelector('.city-discoveries')?.open),
    sheetsBefore, railScroll:sheetsBefore?.scrollTop ?? 0,
    bagGridBefore, bagGridScroll:bagGridBefore?.scrollTop ?? 0,
  };
}

let idleDerivedWarmTimer = 0;
function scheduleIdleDerivedWarmup(targetState) {
  if (!targetState || typeof window === 'undefined') return;
  if (idleDerivedWarmTimer) {
    if (typeof cancelIdleCallback === 'function') cancelIdleCallback(idleDerivedWarmTimer);
    else clearTimeout(idleDerivedWarmTimer);
    idleDerivedWarmTimer = 0;
  }
  const run = () => {
    idleDerivedWarmTimer = 0;
    if (!playing() || state !== targetState || state.pendingReply) return;
    try { withDerivedCache(() => { statusData(targetState); }); } catch { /* Best-effort idle warmup. */ }
  };
  if (typeof requestIdleCallback === 'function') idleDerivedWarmTimer = requestIdleCallback(run, {timeout: 1800});
  else idleDerivedWarmTimer = setTimeout(run, 450);
}

function showPlay(snapshot = null) {
  setNoticeStoreContext(state);
  const editingLogId = editingLog?.surface === 'scene' ? editingLog.id : null;
  const sceneRewind = confirmingRewind?.surface === 'scene' ? confirmingRewind : null;
  const html = renewalCopy(sceneView({state,companion:scenePerson(state),yard:catNavVisible(state),statusTab,notebookOpen,bagCategory,bagItem,relationFilter,relationSort,bookPerson,bookPersonLoreTab,bookGearWearer,annex:annexUi,mailUI,modelReady:mailModelReady(state),editingLogId,confirmingRewind:sceneRewind}));
  const form = $('action-form');
  motion.sync();
  if (!form || shownSlot !== state.id) {
    scenePopovers.close();
    noticeCenter.close();
    content.innerHTML = html;
    shownSlot = state.id;
    shownPlace = state.place;
    // 비교 기준은 그린 쪽(템플릿)의 마크업이어야 한다. 화면에 붙은 뒤의 outerHTML은
    // 스크롤 막대 id·도움말 풍선·사용자 정의 요소가 덧붙인 속성 때문에 늘 달라서,
    // 새로 고친 뒤 처음 수첩을 열 때 장면 글 전체를 쓸데없이 갈아 끼웠다(약 80ms).
    const source = document.createElement('template');
    source.innerHTML = html;
    for (const selector of sceneSections) {
      const section = content.querySelector(selector);
      const drawn = source.content.querySelector(selector);
      if (section) sourceMarkup.set(section,drawn ? drawn.outerHTML : section.outerHTML);
    }
    const mountedRail = $('play-status-rail');
    if (mountedRail && notebookOpen && mountedRail.classList.contains('climber-book')) bookHeroSig.set(mountedRail, currentHeroSignature());
    scenePopovers.sync();
    noticeCenter.sync();
    syncComposerBadges();
    daylight.sync(state);
    const bootArt = extractArtUrl(content.querySelector('.play-desk')?.style.getPropertyValue('--scene-art') || '');
    if (bootArt) rememberLastSceneArt(bootArt);
    scheduleIdleMapWarmup([bootArt, './assets/cutaway.webp']);
    scheduleIdleDerivedWarmup(state);
    return;
  }
  // Keep the focused textarea mounted, including while a Korean IME is composing.
  const template = document.createElement('template');
  template.innerHTML = html;
  const next = template.content;
  const previousTurn = Number(form.dataset.turn);
  const {scroll,scrollTop,historyOpen,historyBodyBefore,historyScroll,cityOpen,sheetsBefore,railScroll,bagGridBefore,bagGridScroll} = snapshot || readSceneScroll();
  const desk = content.querySelector('.play-desk');
  desk.classList.toggle('notebook-open',notebookOpen);
  // 책상은 부분만 다시 그리므로 던전 안팎의 바탕 빛도 따로 옮겨 준다.
  desk.classList.toggle('is-outer-dungeon',Boolean(next.querySelector('.play-desk')?.classList.contains('is-outer-dungeon')));
  // 장소가 바뀌면 바탕 풍경(--scene-art)도 바꾼다. 책상은 부분만 다시 그리므로 따로 옮겨 준다.
  const nextArt = next.querySelector('.play-desk')?.style.getPropertyValue('--scene-art') || '';
  if (desk.style.getPropertyValue('--scene-art') !== nextArt) {
    if (nextArt) desk.style.setProperty('--scene-art', nextArt);
    else desk.style.removeProperty('--scene-art');
  }
  const nextArtUrl = extractArtUrl(nextArt);
  if (nextArtUrl) rememberLastSceneArt(nextArtUrl);
  const rail = $('play-status-rail');
  const openDetails = new Set([...rail.querySelectorAll('details[open][data-notebook-detail]')].map(node => node.dataset.notebookDetail));
  const focusedRailTab = document.activeElement?.closest('#play-status-rail [role="tab"]');
  const livePatchSections = new Set(['.play-rail', '.vx-scene-art']);
  for (const selector of sceneSections) {
    const current = content.querySelector(selector);
    const replacement = next.querySelector(selector);
    if (!current || !replacement) continue;
    // Compare the renderer's markup. An interpolated number or open disclosure
    // belongs to the live view and must not invalidate otherwise identical content.
    const markup = replacement.outerHTML;
    if (sourceMarkup.get(current) === markup) continue;
    if (livePatchSections.has(selector)) {
      preserveBookMotion(current,replacement);
      const patched = patchNode(current, replacement);
      sourceMarkup.set(patched, markup);
      if (selector === '.play-rail') {
        if (notebookOpen && patched.classList.contains('climber-book')) bookHeroSig.set(patched, currentHeroSignature());
        else bookHeroSig.delete(patched);
      }
      if (selector === '.vx-scene-art' && shownPlace !== state.place) motion.reveal(patched);
      continue;
    }
    sourceMarkup.set(replacement,markup);
    current.replaceWith(replacement);
    if (selector === '.stage-reading' && previousTurn !== state.turn) motion.reveal(replacement.querySelector('.stage-prose'));
  }
  announceChapter(shownPlace);
  shownPlace = state.place;
  if (!state.pendingReply && previousTurn !== state.turn) scheduleIdleDerivedWarmup(state);
  if (!rail.isConnected && openDetails.size) {
    for (const detail of desk.querySelectorAll('[data-notebook-detail]')) {
      detail.open = openDetails.has(detail.dataset.notebookDetail);
    }
  }
  // 새로 붙은 요소에만 스크롤 위치를 되돌린다. 그대로 남은 요소는 이미 그 자리에 있고,
  // 새 요소는 0에서 시작하므로 0이면 쓸 필요가 없다. 쓸 때마다 배치를 강제로 다시 계산한다.
  const sheets = desk.querySelector('.sb-sheets');
  if (sheets && sheets !== sheetsBefore && railScroll) sheets.scrollTop = railScroll;
  const nextBagGrid = desk.querySelector('.sb-bag-grid-scroll');
  if (nextBagGrid && nextBagGrid !== bagGridBefore && bagGridScroll) nextBagGrid.scrollTop = bagGridScroll;
  if (focusedRailTab && !focusedRailTab.isConnected) document.getElementById(focusedRailTab.id)?.focus({preventScroll:true});
  form.dataset.turn = String(state.turn);
  const field = $('draft');
  // 입력창은 계속 붙어 있으므로 글이 바뀔 때만 높이를 다시 잰다(scrollHeight는 배치를 강제한다).
  if (field.value !== state.ui.draft) {
    field.value = state.ui.draft;
    growDraft(field);
  }
  syncMailDraftIntentUI();
  syncComposerBadges();
  const historyList = content.querySelector('.stage-history');
  if (historyList && previousTurn === state.turn) {
    if (historyList.open !== historyOpen) historyList.open = historyOpen;
    const historyBody = historyList.querySelector('.stage-history-body');
    if (historyBody && historyBody !== historyBodyBefore && historyScroll) historyBody.scrollTop = historyScroll;
  }
  const cityMenu = content.querySelector('.city-discoveries');
  if (cityMenu && previousTurn === state.turn && cityMenu.open !== cityOpen) cityMenu.open = cityOpen;
  const reader = content.querySelector('[data-logscroll]');
  const readerTop = previousTurn === state.turn ? scrollTop : 0;
  if (reader && readerTop !== (reader === scroll ? scrollTop : 0)) reader.scrollTop = readerTop;
  syncStreamPreview();
  scenePopovers.sync();
  noticeCenter.sync();
  scheduleSystemLogNotices();
  daylight.sync(state);
}

function show() {
  const loading = startupLoading || Boolean(fault) || Boolean(accounts?.screen && accounts.busy);
  if (loading) syncMusicLoading(true);
  const result = withDerivedCache(renderGame);
  plannerNote.sync();
  daylight.sync(playing() ? state : null);
  if (notebookOpen && statusTab==='annex') syncResidence($('play-status-rail'));
  if (notebookOpen) revealBookTab();
  if (!loading) syncMusicLoading(false);
  if (!loading) checkLoadedDiary();
  return result;
}

function renderGame() {
  const sceneScroll = playing() && $('action-form') && shownSlot === state.id ? readSceneScroll() : null;
  if (!playing()) { scenePopovers.close(); noticeCenter.close(); closeChapter(); }
  windowLayer.hidden = !playing();
  header();
  if (!playing()) motion.sync();
  if (accounts?.screen) {
    const markup=accounts.markup;
    if (!(content.firstElementChild?.matches('.d3-chapter.account-loading') && markup.startsWith('<section class="d3-chapter is-town account-loading"'))) {
      content.innerHTML=markup;
    }
    syncPageCatLazy(null);syncMusicPlace(null);
    return;
  }
  if (fault) {
    content.innerHTML = '<section class="fatal"><h1>등반 기록 확인</h1><p>' + h(fault) + '</p>' + btn('다시 열기','retry','','tower-btn') + '</section>';
    return;
  }
  if (!playing()) {
    syncPageCatLazy(null);
    syncMusicPlace(null);
    if (campaignPrompt && !creating) content.innerHTML = campaignStartView(state,{legacy:campaignPrompt.legacy});
    else content.innerHTML = createView({form:creationDraft,modelStatus:modelClient.status}) +
      (state ? '<div class="slots">' + btn('진행 중인 등반으로','cancel-new','arrow-left','link-btn') + '</div>' : '');
    if (dialog.open && activePanel === 'settings') renderPanel(peek);
    return;
  }
  showPlay(sceneScroll);
  syncMusicPlace(state.place);
  noticeMailArrivals();
  noticePorchArrivals();
  syncPageCatLazy(state);
  if (sidebarMode()) renderRightHud();
  else $('play-tool')?.replaceChildren();
  if (dialog.open) renderPanel(peek);
  playWindows.refresh();
  paintReplyControls();
}

// 새 봉투가 편지함에 들어온 것을 화면을 그릴 때 알아채 도착음을 한 번 낸다.
// 저장을 처음 열었을 때(이미 와 있던 편지)는 소리 없이 기억만 한다. 장면 도착음과 겹치지 않게 조금 늦게 울린다.
let mailSeen = {slot: null, ids: new Set()};
function noticeMailArrivals() {
  if (!playing()) return;
  let ids;
  try {
    ids = visibleInbox(state).filter(m => m.openedAt == null).map(m => m.id);
  } catch {
    return;
  }
  if (mailSeen.slot !== state.id) {
    mailSeen = {slot: state.id, ids: new Set(ids)};
    return;
  }
  const fresh = ids.some(id => !mailSeen.ids.has(id));
  mailSeen.ids = new Set(ids);
  if (fresh) sfx.playSequence([{id: 'letterArrive', delay: 420}]);
}

const porchArrived = createPorchArrivalTracker();
function noticePorchArrivals() {
  if (!playing()) return;
  // 장면 마침 소리보다 조금 늦게, 한 번에 여러 손님이 와도 노크는 한 차례만.
  if (porchArrived(state) && porchNotificationsEnabled(state)) {
    sfx.playSequence([{id: 'porchKnock', delay: 180}]);
    showToast('평상', '새 손님이 평상에 들렀어요.');
  }
}

function mapHost() {
  return dialog.open && activePanel === 'map' ? peek : $('play-tool');
}

// Keep the map's last view per save in browser storage. The IndexedDB save on
// pagehide is asynchronous and usually does not finish before a reload.
const mapPanKey = id => 'npsc:tower:map-pan:' + id;
let panSaveTimer = 0;

function storedPan(id) {
  if (!id) return null;
  try {
    const pan = JSON.parse(localStorage.getItem(mapPanKey(id)));
    return pan && Number.isFinite(pan.x) && Number.isFinite(pan.y) ? pan : null;
  } catch { return null; }
}

function rememberPan() {
  clearTimeout(panSaveTimer);
  panSaveTimer = 0;
  if (!state?.id || !peekScroll) return;
  try { localStorage.setItem(mapPanKey(state.id),JSON.stringify(peekScroll)); } catch { /* The save file still keeps the last picked view. */ }
}

function readPan() {
  const position = readMapPosition(mapHost()?.querySelector('.floor-map__viewport'));
  if (!position) return;
  peekScroll = position;
  panSaveTimer ||= setTimeout(rememberPan,200);
}

function restoreMapViewport(host, {reveal = true} = {}) {
  const viewport = host.querySelector('.floor-map__viewport');
  // 이미 맞춰 둔 지도면 크기를 읽지 않는다(clientWidth는 방금 고친 화면의 배치를 강제한다).
  if (!viewport || mapViewports.get(host) === viewport || !viewport.clientWidth) return;
  restoreMapPosition(viewport,peekScroll,{reveal});
  mapViewports.set(host,viewport);
  if (host === mapHost()) readPan();
}

// 리뉴얼의 큰 지도 창은 작은 지도와 확대 배율을 따로 기억한다(작은 지도를 200%로 봐도 큰 지도는 전체가 보이게 열린다).
function wideMap() { return renewalWindows() && sidebarMode(); }

// 지도 검색: 글자를 넣으면 잠시 뒤 맞는 지점으로 옮겨 가고, 없으면 입력 칸에 표시한다(Enter를 누르지 않아도 된다).
let mapSearchTimer = 0, mapSearchComposing = false;
function scheduleMapSearch(field) {
  clearTimeout(mapSearchTimer);
  const query = field.value.trim();
  const known = mapPlaces(playing() ? state : null,(playing() && state.place) || 'bellgate');
  const match = query ? findMapMatch(known,query) : null;
  field.toggleAttribute('data-nomatch',Boolean(query) && !match);
  if (!match) return;
  mapSearchTimer = setTimeout(async () => {
    if (mapSearchComposing || match.id === mapUI().mapPick || mapSearch.trim() !== query) return;
    await jumpMapToPlace(match.id,{center:true});
    const next = mapHost()?.querySelector('[data-map-search]');
    if (next && document.activeElement !== next && !document.activeElement?.matches?.('input,textarea')) {
      next.focus({preventScroll:true});
      try { next.setSelectionRange(next.value.length,next.value.length); } catch { /* 검색 칸이 선택 범위를 지원하지 않는 브라우저 */ }
    }
  },350);
}
document.addEventListener('compositionstart',event => {
  if (event.target.matches?.('[data-map-search]')) mapSearchComposing = true;
  if (event.target.matches?.('[data-mail-field="text"]')) mailBodyComposing = event.target;
});
document.addEventListener('compositionend',event => {
  if (event.target.matches?.('[data-mail-field="text"]')) {
    mailBodyComposing = null;
    mailUI = {...mailUI, compose: {...mailUI.compose, text: event.target.value}};
    syncMailCharCountUI(event.target);
    if (mailPanelRefreshPending) showMailPanel();
    return;
  }
  if (event.target.matches?.('[data-mail-search]')) {
    const val = event.target.value;
    mailUI = {...mailUI, search: val};
    showMailPanel({resetListScroll: true});
    const nextInput = $('play-status-rail')?.querySelector('[data-mail-search]');
    if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(val.length, val.length); } catch {} }
    return;
  }
  if (event.target.matches?.('[data-guild-radar-search]')) {
    const val = event.target.value;
    guildUi = {...guildUi, radarQuery: val, radarPage: 0};
    const host = playWindows.get('guild');
    if (host) {
      renderInfoWindow('guild', host);
      const nextInput = host.querySelector('[data-guild-radar-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(val.length, val.length); } catch {} }
    }
    return;
  }
  if (!event.target.matches?.('[data-map-search]')) return;
  mapSearchComposing = false;
  mapSearch = event.target.value;
  scheduleMapSearch(event.target);
});

function mapContent(wide = false) {
  const ui = mapUI();
  const current = playing() ? state.place : 'bellgate';
  const visited = playing() ? state.visited : [];
  const record = playing() ? state : null;
  const knownPlaces = mapPlaces(record,current);
  const byId = new Map(knownPlaces.map(p=>[p.id,p]));
  const place = byId.get(ui.mapPick) || byId.get(current);
  const target = playing() ? objectiveTargetRoom(state) : 'redforge';
  const map = renderMap({places:knownPlaces,current,visited,selected:place.id,target,
    view:(renewalWindows() && wideMap()) ? 'map' : ui.mapView,readonly:!playing(),zoom:(wide ? ui.wideZoom : ui.peekZoom)||(!wide && wideMap() ? 1.5 : 1),minZoom:!wide && wideMap() ? 0.5 : 0,state:record,search:mapSearch,searchOpen:mapSearchOpen,roomPick:mapRoomPick === place.id,
    npcRoomPick:mapNpcRoomPick === place.id,districtPick:mapDistrictPick});
  const here = place.id === current;
  const plan = mapTravelPlan(record,knownPlaces,place.id);
  const adjacent = Boolean(plan.adjacent);
  const floorLabel = Number.isInteger(place.towerFloor) ? place.region.split(' · ').at(-1) : (place.region || '연습층').split('·')[0].trim();
  const route = !adjacent ? plan.path : [];
  const lockReason = !here && playing() && Number.isInteger(place.towerFloor) ? canEnterFloor(state,place.towerFloor).reason : '';
  const marked = playing() && Number.isInteger(place.towerFloor) && state.log.some(line=>line.role === 'system' && line.mapMarker === place.towerFloor);
  const rainSite = playing() && state.tower.firstRainZone && place.zoneId === state.tower.firstRainZone ? seasonalFloorForZone(place.zoneId) : null;
  const restored = restoredRouteNote(record,place);
  const nextStep = plan.next;
  const nextLabel = adjacent ? exitLabel(current,place.id,record) : nextStep ? routeButtonLabel(record,plan) : '';
  const atlasBtn = playing()
    ? '<div class="dest-atlas-group">' +
      btn('','open-panel','stack','dest-atlas-btn is-icon',
        renewalWindows() ? 'data-id="journal" data-journal-open="atlas" data-atlas-open-doc="elevation" aria-haspopup="dialog" aria-controls="window-journal" aria-label="탑 단면도 열기" title="탑 단면도"'
          : 'data-id="atlas" data-atlas-open-doc="elevation" aria-haspopup="dialog" aria-controls="window-atlas" aria-label="탑 단면도 열기" title="탑 단면도"') +
      btn('','open-panel','world','dest-atlas-btn is-icon',
        renewalWindows() ? 'data-id="journal" data-journal-open="atlas" data-atlas-open-doc="worldmap" aria-haspopup="dialog" aria-controls="window-journal" aria-label="세계지도 열기" title="세계지도"'
          : 'data-id="atlas" data-atlas-open-doc="worldmap" aria-haspopup="dialog" aria-controls="window-atlas" aria-label="세계지도 열기" title="세계지도"') +
      btn('','open-panel','book','dest-atlas-btn is-icon',
        renewalWindows() ? 'data-id="journal" data-journal-open="atlas" data-atlas-open-doc="atlas" aria-haspopup="dialog" aria-controls="window-journal" aria-label="자료·도감 열기" title="자료·도감"'
          : 'data-id="atlas" data-atlas-open-doc="atlas" aria-haspopup="dialog" aria-controls="window-atlas" aria-label="자료·도감 열기" title="자료·도감"') +
      '</div>'
    : '';
  // 한 번 들어가 본 곁방과 주민 자리는 층과 마찬가지로 한 번에 찾아간다. 곁가지 칸을 눌렀으면 그 버튼이 앞에 선다.
  const floorRoom = playing() && Number.isInteger(place.towerFloor) ? mapSideRooms(state).get(place.towerFloor) : null;
  const trip = floorRoom?.known ? roomTripTarget(state,place.towerFloor) : null;
  const roomFocus = Boolean(trip && mapRoomPick === place.id);
  const insideHere = Boolean(here && trip && inSpecialRoom(state)?.floor === trip.floor);
  let roomMove = '';
  if (trip && here && !insideHere) {
    const enter = cityActions(state).find(row => row.id === place.id+'-room-enter');
    if (enter) roomMove = btn('곁방 · '+trip.short+' 들어가기','discover-city','','tower-btn dest-move-btn dossier-mono'+(roomFocus ? '' : ' secondary'),
      `data-id="${h(enter.id)}" data-turn="${state.turn}"${enter.blocked ? ` disabled title="${h(enter.blocked)}"` : ''}`);
  } else if (trip && !here && plan.next === place.id) {
    const roomLabel = '곁방 · '+trip.short+' 바로 이동'+(plan.fast ? ' · '+(plan.path.length-1)+'칸 · 1턴' : '');
    roomMove = btn(roomLabel,'move','','tower-btn dest-move-btn dossier-mono'+(roomFocus ? '' : ' secondary'),
      `data-id="${h(place.id)}" data-room="1" data-turn="${state.turn}" aria-label="${h(roomLabel)}"${canMove(place.id) ? '' : ' disabled'}`);
  }
  const floorNpcRoom = playing() && Number.isInteger(place.towerFloor) ? mapNpcRooms(state).get(place.towerFloor) : null;
  const npcTrip = floorNpcRoom?.known ? npcRoomTripTarget(state,place.towerFloor) : null;
  const npcRoomFocus = Boolean(npcTrip && mapNpcRoomPick === place.id);
  const insideNpcHere = Boolean(here && npcTrip && inNpcRoom(state)?.floor === npcTrip.floor);
  let npcRoomMove = '';
  if (npcTrip && here && !insideNpcHere) {
    const enter = cityActions(state).find(row => row.id === place.id+'-npc-enter');
    if (enter) npcRoomMove = btn(npcTrip.title+' 들어가기','discover-city','','tower-btn dest-move-btn dossier-mono'+(npcRoomFocus ? '' : ' secondary'),
      `data-id="${h(enter.id)}" data-turn="${state.turn}"${enter.blocked ? ` disabled title="${h(enter.blocked)}"` : ''}`);
  } else if (npcTrip && !here && plan.next === place.id) {
    const npcLabel = npcTrip.short+' 자리 바로 이동'+(plan.fast ? ' · '+(plan.path.length-1)+'칸 · 1턴' : '');
    npcRoomMove = btn(npcLabel,'move','','tower-btn dest-move-btn dossier-mono'+(npcRoomFocus ? '' : ' secondary'),
      `data-id="${h(place.id)}" data-npc-room="1" data-turn="${state.turn}" aria-label="${h(npcLabel)}"${canMove(place.id) ? '' : ' disabled'}`);
  }
  const floorMove = playing() && !here && nextStep
    ? btn(adjacent ? '여기로 이동 ↗' : nextLabel,'move','','tower-btn dest-move-btn dossier-mono'+(roomFocus || npcRoomFocus ? ' secondary' : ''),
      `data-id="${h(nextStep)}" data-turn="${state.turn}" aria-label="${h(nextLabel)}"${canMove(nextStep) ? '' : ' disabled'}`)
    : '';
  // 바깥 마을의 구역. 지금 마을이면 구역 이동 행동을, 다른 마을이면 그 구역까지 곧장 가는 이동을 붙인다.
  const districtRows = playing() ? mapDistricts(state,place.id) : [];
  const pickedDistrict = districtRows.find(row => row.id === mapDistrictPick) || null;
  const nowDistrict = here ? inDistrict(state) : null;
  let districtMove = '';
  if (pickedDistrict && here && !pickedDistrict.here) {
    const go = cityActions(state).find(row => row.id === districtGoId(pickedDistrict.id));
    if (go) districtMove = btn('구역 · '+pickedDistrict.name+' 가기','discover-city','','tower-btn dest-move-btn dossier-mono',
      `data-id="${h(go.id)}" data-turn="${state.turn}"${go.blocked ? ` disabled title="${h(go.blocked)}"` : ''}`);
  } else if (pickedDistrict && !here && plan.next === place.id && districtTripTarget(state,pickedDistrict.id)) {
    const label = '구역 · '+pickedDistrict.name+' 바로 이동'+(plan.fast ? ' · '+(plan.path.length-1)+'칸 · 1턴' : '');
    districtMove = btn(label,'move','','tower-btn dest-move-btn dossier-mono',
      `data-id="${h(place.id)}" data-district="${h(pickedDistrict.id)}" data-turn="${state.turn}" aria-label="${h(label)}"${canMove(place.id) ? '' : ' disabled'}${pickedDistrict.blocked ? ` title="${h(pickedDistrict.blocked)}"` : ''}`);
  }
  const currentPill = here ? `<span class="dest-current-pill dossier-mono">${themeLabel('CURRENT',insideHere ? '곁방 안' : insideNpcHere ? npcTrip.title : nowDistrict ? nowDistrict.name : '현재 위치')}</span>` : '';
  const moveButtons = districtMove+(npcRoomFocus ? npcRoomMove+floorMove+roomMove : roomFocus ? roomMove+floorMove+npcRoomMove : floorMove+roomMove+npcRoomMove);
  const move = playing()
    ? currentPill + (moveButtons ? '<div class="dest-actions">'+moveButtons+'</div>' : '')
    : '';
  const roomNote = floorRoom
    ? '<p class="transition-note">'+(trip ? '곁방 · '+h(trip.name)+' ('+h(trip.kind)+')'+(insideHere ? ' · 지금 이 안에 있다' : '') : '곁문 · 아직 열어 보지 않았다')+'</p>'
    : '';
  const npcRoomNote = floorNpcRoom
    ? '<p class="transition-note">'+(npcTrip ? '주민 자리 · '+h(npcTrip.title)+' ('+h(npcTrip.role)+')'+(insideNpcHere ? ' · 지금 이 안에 있다' : '') : h(floorNpcRoom.title))+'</p>'
    : '';
  const districtNote = districtRows.length
    ? '<p class="transition-note">구역 · '+districtRows.map(row => h(row.name)+(row.here ? '(지금 여기)' : row.visited ? '' : '(처음)')).join(' · ')
      +(pickedDistrict ? '</p><p class="transition-note">'+h(pickedDistrict.name)+' · '+h(districtById(pickedDistrict.id)?.description || '')+(pickedDistrict.blocked ? ' · '+h(pickedDistrict.blocked) : '') : '')+'</p>'
    : '';
  return `<section class="explore-board">${map}<div class="explore-dest" data-place="${h(place.id)}">
    <div class="loc-detail">
      <div class="loc-detail-head"><h3>${h(place.name)}</h3><span class="dossier-mono loc-floor-tag">${h(floorLabel)}</span></div>
      <p>${h(place.description)}</p>
      ${roomNote}
      ${npcRoomNote}
      ${districtNote}
      ${marked ? '<p class="transition-note">직접 남긴 귀환 표식</p>' : ''}
      ${rainSite ? '<p class="transition-note">첫비의 계절 채집지 · '+h(rainSite)+'층</p>' : ''}
      ${restored ? '<p class="transition-note">'+h(restored)+'</p>' : ''}
      ${lockReason ? '<p class="transition-note">'+h(lockReason)+'</p>' : ''}
      ${route.length && !(place.id === 'forestEntrance' && ['prep','hall','gate','bellgate','tower0'].includes(current)) ? '<p class="transition-note">이동 경로 · '+route.map(id => h(byId.get(id).name)).join(' → ')+'</p>' : ''}
    </div><div class="dest-side-actions">${move}${atlasBtn}</div></div></section>`;
}

function mapHeaderSignature(panelEl) {
  if (!panelEl) return '';
  return [
    panelEl.querySelector('.floor-map__head')?.outerHTML || '',
    panelEl.querySelector('.floor-map__nav')?.outerHTML || '',
    panelEl.querySelector('.floor-map__directions')?.outerHTML || '',
    panelEl.querySelector('.floor-map__panel[id$="-panel-map"]')?.hidden ? '1' : '0',
    panelEl.querySelector('.floor-map__panel[id$="-panel-list"]')?.hidden ? '1' : '0',
  ].join('\0');
}
function patchPathwayMapPanel(curPanel, nextPanel, {reveal = true} = {}) {
  const curVp = curPanel?.querySelector('.floor-map__viewport');
  const nextVp = nextPanel?.querySelector('.floor-map__viewport');
  const curWorld = curVp?.querySelector('.floor-map__world');
  const nextWorld = nextVp?.querySelector('.floor-map__world');
  const curBottom = curPanel?.querySelector('.floor-map__bottom');
  const nextBottom = nextPanel?.querySelector('.floor-map__bottom');
  const curDest = curPanel?.querySelector('.explore-dest');
  const nextDest = nextPanel?.querySelector('.explore-dest');
  if (!curVp || !nextVp || !curWorld || !nextWorld || !curBottom || !nextBottom || !curDest || !nextDest) return false;
  const prevPos = readMapPosition(curVp);
  const sameScale = curWorld.style.getPropertyValue('--map-zoom') === nextWorld.style.getPropertyValue('--map-zoom') &&
    curWorld.style.getPropertyValue('--map-y-zoom') === nextWorld.style.getPropertyValue('--map-y-zoom');
  if (sameScale) {
    const curArt = curWorld.querySelector('.floor-map__art');
    const nextArt = nextWorld.querySelector('.floor-map__art');
    if (!curArt || !nextArt) return false;
    curArt.replaceWith(nextArt);
  } else {
    curWorld.replaceWith(nextWorld);
  }
  curBottom.replaceWith(nextBottom);
  curDest.replaceWith(nextDest);
  if (sameScale && prevPos) {
    curVp.scrollLeft = prevPos.left;
    curVp.scrollTop = prevPos.top;
    const nextPick = curVp.querySelector('.floor-map__pin[aria-pressed="true"]')?.dataset.id;
    if (reveal && nextPick !== prevPos.pick) revealMapSelection(curVp);
  } else if (prevPos) {
    restoreMapPosition(curVp, prevPos, {reveal});
  }
  return true;
}
function renderRightHud(options) { return withDerivedCache(() => renderRightHudNow(options)); }
function renderRightHudNow({reveal = true} = {}) {
  const host = $('play-tool');
  if (!host || !playing()) return;
  motion.sync();
  const prevPickedEl = host.querySelector('.presence-body > .presence-card.is-picked .presence-person');
  const prevPickedName = prevPickedEl?.dataset?.presencePerson || null;
  const prevPickedOpen = Boolean(prevPickedEl?.open);
  // 바깥 마을 던전 안에서는 지도 대신 방 지도를 건다. 물속에는 마을 사람이 없으니 「이곳의 인물」도 접는다.
  const dungeon = inOuterDungeon(state);
  const mapMarkup = dungeon ? outerDungeonMapPanel(state) : `<section class="dossier-panel pathway-panel" aria-label="탐색 경로도">${mapContent()}</section>`;
  const presenceMarkup = dungeon ? '' : renderPresenceIntelPanel(state, {pickedName: prevPickedName});
  const nextMap = renewalCopy(mapMarkup);
  const nextRest = renewalCopy(presenceMarkup + (renewalWindows() ? d3PartyPanel(state) : ''));
  const markup = nextMap + nextRest;
  const previous = host.firstElementChild && toolRender.get(host);
  if (previous?.markup !== markup) {
    const prevHostScroll = host.scrollTop;
    if (previous && host === mapHost()) readPan();
    if (!dungeon && previous?.restMarkup === nextRest && host.firstElementChild?.matches('.pathway-panel')) {
      const tpl = document.createElement('template');
      tpl.innerHTML = nextMap;
      const nextPanel = tpl.content.firstElementChild;
      const nextHeaderSig = mapHeaderSignature(nextPanel);
      if (previous.mapHeaderSig && previous.mapHeaderSig === nextHeaderSig && patchPathwayMapPanel(host.firstElementChild, nextPanel, {reveal})) {
        host.scrollTop = prevHostScroll;
        toolRender.set(host, {view:'right-hud', markup, mapMarkup:nextMap, restMarkup:nextRest, mapHeaderSig:nextHeaderSig});
        if (host === mapHost()) readPan();
        return;
      }
      if (nextPanel) {
        host.firstElementChild.replaceWith(nextPanel);
        host.scrollTop = prevHostScroll;
        toolRender.set(host, {view:'right-hud', markup, mapMarkup:nextMap, restMarkup:nextRest, mapHeaderSig:nextHeaderSig});
        restoreMapViewport(host, {reveal});
        return;
      }
    }
    const prevPresenceScroll = host.querySelector('.presence-body')?.scrollTop ?? 0;
    // 이곳의 인물 팝업은 오른쪽 칸 안에 있으니, 다시 그려도 열려 있던 팝업과 스크롤을 이어 준다.
    const presencePop = openPresencePopover(host);
    const presencePopScroll = presencePop?.scrollTop ?? 0;
    host.innerHTML = markup;
    host.scrollTop = prevHostScroll;
    const nextHeaderSig = dungeon ? '' : mapHeaderSignature(host.firstElementChild);
    toolRender.set(host, {view:'right-hud', markup, mapMarkup:nextMap, restMarkup:nextRest, mapHeaderSig:nextHeaderSig});
    const nextPresence = host.querySelector('.presence-body');
    if (nextPresence) nextPresence.scrollTop = prevPresenceScroll;
    if (prevPickedName && prevPickedOpen) {
      const nextPicked = host.querySelector('.presence-body > .presence-card.is-picked .presence-person');
      if (nextPicked?.dataset?.presencePerson === prevPickedName) nextPicked.open = true;
    }
    const nextPop = presencePop && host.querySelector('.presence-local-pop');
    if (nextPop?.showPopover) {
      nextPop.showPopover();
      nextPop.scrollTop = presencePopScroll;
    }
  }
  restoreMapViewport(host, {reveal});
}

// 창을 그릴 때도 파생 값 캐시 범위를 연다. 범위가 없으면 호감도 재생(일지 전체를 훑는 계산)이
// 선물 대상·물품마다 다시 돌아 기록이 긴 저장에서는 창 하나 여는 데 2초 넘게 걸렸다.
// 길드 창구 창의 제목줄: 지점에 있으면 지점 이름과 도장 칸(시안 GW-B). 창 틀은 play-windows가 한 번 만들므로 여기서 고친다.
function syncGuildTitle(host) {
  if (!guildUiMod) return;
  const bar = host?.querySelector('.window-titlebar');
  const title = bar?.querySelector('h2');
  if (!title) return;
  const next = guildUiMod.guildWindowTitle(state);
  const markup = `<span class="window-code dossier-mono" aria-hidden="true">${h(next.kicker)}</span>${h(next.title)}`;
  if (title.innerHTML !== markup) title.innerHTML = markup;
  bar.classList.toggle('is-guild-branch', Boolean(next.extra));
  const old = bar.querySelector('.guild-title-extra');
  if (!next.extra) { old?.remove(); return; }
  if (old?.outerHTML === next.extra) return;
  old?.remove();
  bar.querySelector('.window-actions')?.insertAdjacentHTML('beforebegin', next.extra);
}

function renderInfoWindow(id,host,selectedCompanion) {
  return withDerivedCache(() => renderInfoWindowNow(id,host,selectedCompanion));
}

function renderInfoWindowNow(id,host,selectedCompanion) {
  motion.sync();
  const ctx = {
    state,
    places:PLACES,
    companion:scenePerson(state),
    search:{
      ...journalSearch.options(),
      editingLogId: editingLog?.surface === 'journal' ? editingLog.id : null,
      confirmingRewind: confirmingRewind?.surface === 'journal' ? confirmingRewind : null,
    },
  };
  let body;
  switch (id) {
    case 'field': body = fieldKitPanel(state,fieldTab,{feedback:fieldFeedback,id:'modal-field-kit',category:fieldCategories[fieldTab] || 'all',
      bankMode:fieldTab === 'bank' ? host.querySelector('.bank-submit')?.dataset.id : null,
      selectedItem:fieldTab === 'bag' ? fieldBagItem : null,selectedShopItem:fieldTab === 'shop' ? fieldShopItem : null,shopId:fieldShopId,tradeMode:fieldTradeMode,shopQty:fieldShopQty,fuseTray,dismantlePick,smithMode:fieldSmithMode,
      search:fieldSearch[fieldTab] || '',usableOnly:fieldUsableOnly,sort:fieldSort[fieldTab] || 'default',inventory:fieldInventory}); break;
    case 'journal': {
      // 리뉴얼: 일지 창에 갈피를 두어 지난 장면 · 자료·도감을 한 창에서 본다.
      const tabbed = renewalWindows();
      if (journalTab !== 'log' && journalTab !== 'atlas') journalTab = 'log';
      const tabBar = tabbed ? `<div class="ds-tabs ds-tabs--panel scene-tabs journal-tabs" data-layout="fixed" role="tablist" aria-label="일지 분류">${[['log','지난 장면'],['atlas','자료·도감']].map(([key,label]) =>
        `<button type="button" class="ds-tab" role="tab" data-journal-tab="${key}" aria-selected="${journalTab === key}" tabindex="${journalTab === key ? 0 : -1}"><span class="ds-tab__label">${label}</span></button>`).join('')}</div>` : '';
      if (tabbed && journalTab === 'atlas') {
        if (!atlasUi) {
          void ensureAtlasUi().then(() => { const h = playWindows.get('journal'); if (h && journalTab === 'atlas') renderInfoWindow('journal', h); });
          body = tabBar + '<div class="journal-atlas"><p class="ds-hint" role="status">자료·도감을 불러오는 중…</p></div>';
          break;
        }
        body = tabBar + `<div class="journal-atlas">${atlasUi.atlasWindowView(state)}</div>`;
        break;
      }
      // The journal lists the whole chronicle. Reuse it while the record and search are unchanged.
      const summaryBusy = Boolean(summaryBusySlot && summaryBusySlot === state?.id);
      const modelReady = modelClient.status?.phase === 'ready';
      body = tabBar + derivedView(state,'journal:'+JSON.stringify({...ctx.search,summaryBusy,modelReady,historyPage:historyPageVersion()}),()=>journalView({...ctx,summaryBusy,modelReady}));
      if (refreshOpenJournal(host,body)) return;
      break;
    }
    case 'companion':
      body = companionView({...ctx, selectedCompanion:selectedCompanion ?? selectedCompanionName(host)});
      break;
    case 'character': {
      const editingHere = Boolean(editDraft && editSurface === 'character');
      const live = host.querySelector('#edit-player-form');
      if (editingHere && live) {
        const submit = live.querySelector('[type="submit"]');
        if (submit) submit.disabled = !canEditPlayer();
        return;
      }
      body = characterView({
        ...ctx,
        editDraft: editingHere ? editDraft : null,
        editOrigin: editingHere ? editStart : null,
        busy: !canEditPlayer(),
      }) + (editingHere ? '' : campaignEntryButton());
      break;
    }
    case 'atlas':
      if (!atlasUi) {
        void ensureAtlasUi().then(() => { const h = playWindows.get('atlas'); if (h) renderInfoWindow('atlas', h); });
        body = '<p class="ds-hint" role="status">자료·도감을 불러오는 중…</p>';
        break;
      }
      body = atlasUi.atlasWindowView(state); break;
    case 'house':
      if (!yardUi) {
        void ensureYardUi().then(() => { const h = playWindows.get('house'); if (h) renderInfoWindow('house', h); });
        body = '<p class="ds-hint" role="status">안채를 불러오는 중…</p>';
        break;
      }
      body = yardUi.houseWindowView(state,{tab:houseTab,laboratory:laboratoryUi,kitchen:kitchenUi,wardrobe:wardrobeUi}); break;
    case 'cat':
      if (!yardUi) {
        void ensureYardUi().then(() => { const h = playWindows.get('cat'); if (h) renderInfoWindow('cat', h); });
        body = '<p class="ds-hint" role="status">뒤뜰을 불러오는 중…</p>';
        break;
      }
      body = yardUi.backyardWindowView(state,{tab:yardTab,selected:catSelected,list:catTab,plot:yardPlot,zone:yardZone,more:catMore,ranchMore,catSub,gardenSub,ranchSub,ranchCodex,ranchPicked,ranchFacility,ranchSelected,gate:gateUi}); break;
    case 'guild':
      if (!guildUiMod) {
        void ensureGuildUi().then(() => { const h = playWindows.get('guild'); if (h) renderInfoWindow('guild', h); });
        body = '<p class="ds-hint" role="status">길드 창구를 불러오는 중…</p>';
        break;
      }
      body = guildUiMod.guildWindowView(state, guildWindowOptions()); syncGuildTitle(host); break;
    default: return;
  }
  body = renewalCopy(body);
  const previous = toolRender.get(host);
  if (previous?.markup === body) return;
  const page = id === 'field' ? fieldTab : id === 'journal' ? 'journal/'+journalTab : id === 'character' && editDraft && editSurface === 'character' ? 'character/edit' : id;
  const saved = id !== 'field' && previous?.page === page ? captureWindowView(host) : null;
  const surface = host.querySelector('.tool-body');
  const porchWasOpen = id === 'cat' && Boolean(surface.querySelector('.yard-gate'));
  const refocusProfile = id === 'companion' && host.contains(document.activeElement) &&
    document.activeElement.matches('[data-act="select-companion"]');
  const patchPetRoomSurface = (s, b) => Boolean(yardUi?.patchPetRoomSurface(s, b));
  const patchYardSurface = (s, b) => Boolean(yardUi?.patchYardSurface(s, b));
  const patchGuildSurface = (s, b) => Boolean(guildUiMod?.patchGuildSurface(s, b));
  let patched = (id === 'cat' && (patchPetRoomSurface(surface, body) || patchYardSurface(surface, body)))
    || (id === 'house' && patchYardSurface(surface, body))
    || (id === 'guild' && patchGuildSurface(surface, body));
  if (id === 'field' && previous?.page === page && surface.firstElementChild) {
    const template = document.createElement('template');
    template.innerHTML = body;
    patchNode(surface.firstElementChild,template.content.firstElementChild);
    patched = true;
  }
  if (!patched) surface.innerHTML = body;
  if (id === 'cat') {
    const porch = surface.querySelector('.yard-gate');
    if (porch && porchReturn.has(host)) porch.dataset.gateReturn = '';
    if (!porch) porchReturn.delete(host);
  }
  if (id === 'cat' && !porchWasOpen) {
    if (surface.querySelector('.yard-gate')) requestAnimationFrame(() => {
      const tray = surface.querySelector('details[data-gate-collapse="tray"]');
      if (!tray?.isConnected) return;
      const layout = surface.querySelector('.gate-layout');
      tray.open = getComputedStyle(layout).gridTemplateColumns.includes(' ');
    });
  }
  if (id==='field') restoreInventoryScroll(host);
  toolRender.set(host,{page,markup:body});
  if (saved && !patched) restoreWindowView(host,saved);
  // 새 쪽은 맨 위에서 보여 준다. 다음 프레임 직전에 맞추면 그 프레임의 배치 계산을 같이 쓴다.
  else if (!patched && typeof requestAnimationFrame === 'function') requestAnimationFrame(() => { if (surface.isConnected && toolRender.get(host)?.markup === body) surface.scrollTop = 0; });
  else if (!patched) surface.scrollTop = 0;
  if (refocusProfile) surface.querySelector('[data-act="select-companion"][aria-pressed="true"]')?.focus({preventScroll:true});
}

const porchReturn = new WeakMap();

function showPorchDetail(host, {focus=false}={}) {
  const surface = host?.querySelector('.tool-body');
  const detail = surface?.querySelector('.gate-details');
  if (!detail) return;
  const viewport = surface.getBoundingClientRect();
  const bounds = detail.getBoundingClientRect();
  const outOfView = bounds.top < viewport.top || bounds.top + 42 > viewport.bottom;
  if (focus || outOfView) detail.focus({preventScroll:true});
  if (outOfView) surface.scrollTop += bounds.top - viewport.top - 8;
  return outOfView;
}

function renderPanel(host = dialog.open ? peek : $('play-tool'), options = {}) {
  if (!host) return;
  if (host !== peek) return renderRightHud(options);
  motion.sync();
  let body;
  switch (activePanel) {
    case 'map': body = mapContent(wideMap()); break;
    case 'settings': {
      // Preserve text composition, selection and scroll while the notebook refreshes.
      if (modelOpen && host.querySelector('[data-model-settings]')) return;
      const editingHere = Boolean(editDraft && editSurface === 'settings');
      const live = host.querySelector('#edit-player-form');
      if (editingHere && live && !modelOpen) {
        const submit=live.querySelector('[type="submit"]');
        if (submit) submit.disabled = !canEditPlayer();
        return;
      }
      if (!settingsUi) {
        void ensureSettingsUi().then(() => { if (dialog.open && activePanel === 'settings') renderPanel(peek); });
        body = '<p class="ds-hint" role="status">설정을 불러오는 중…</p>';
        break;
      }
      body = settingsUi.gameSettingsView({state,loadMetrics:store?.loadMetrics,records:store?.list() || [],account:accounts?.user ? {user:accounts.user,status:store?.status,rememberLogin:accounts.rememberLogin} : null,requestHistory:requestHistory.list(),modelOpen,editDraft:editingHere ? editDraft : null,activeTab:settingsTab,busy:Boolean(switching || activeReplyKind || sending || savingProfile || changingParty || accounts?.busy),summaryBusy:Boolean(summaryBusySlot && summaryBusySlot === state?.id),modelStatus:modelClient.status});
      break;
    }
    default: return;
  }
  const [label, , code = 'DOSSIER'] = panels[activePanel];
  const heading = `<header class="drawer-top popup-head hatch-strip"><h2 id="panel-title"><span class="window-code dossier-mono" aria-hidden="true">${h(code)}<span class="brand-slash"> // </span></span>${h(label)}</h2>${drawerCloseButton(label)}</header>`;
  const page = activePanel === 'settings' && modelOpen ? 'model' : activePanel === 'settings' && editDraft && editSurface === 'settings' ? 'edit' : '';
  const view = activePanel + '/' + page;
  const previous = host.firstElementChild && toolRender.get(host);
  const markup = renewalCopy(heading + '<div class="tool-body">' + body + '</div>');
  if (previous?.markup !== markup) {
    const oldModel = host.querySelector('[data-model-settings]');
    if (oldModel) unmountModelSettings(oldModel);
    const oldClock = host.querySelector('#world-clock-form');
    const focused = document.activeElement;
    const openSettingsDetails = new Set([...host.querySelectorAll('details[open][data-settings-detail]')].map(node => node.dataset.settingsDetail));
    const restoreHistory = settingsUi ? settingsUi.rememberRequestHistory(host) : () => {};
    host.innerHTML = markup;
    restoreHistory();
    if (openSettingsDetails.size) {
      for (const detail of host.querySelectorAll('details[data-settings-detail]')) {
        if (openSettingsDetails.has(detail.dataset.settingsDetail)) detail.open = true;
      }
    }
    const newClock = host.querySelector('#world-clock-form');
    // Keep the draft while other settings refresh.
    if (oldClock && newClock && oldClock.dataset.slot === newClock.dataset.slot &&
        oldClock.dataset.clockTime === newClock.dataset.clockTime &&
        oldClock.elements.worldDate.disabled === newClock.elements.worldDate.disabled &&
        oldClock.elements.worldDate.defaultValue === newClock.elements.worldDate.defaultValue) {
      newClock.replaceWith(oldClock);
      if (oldClock.contains(focused)) focused.focus({preventScroll:true});
    }
    const formHost = host.querySelector('[data-model-settings]');
    if (formHost) mountModelSettings(formHost,modelClient,{onSaved:modelSaved});
    toolRender.set(host,{view,markup});
    if (previous && previous.view !== view) motion.reveal(host.querySelector('.kit-page') || host.querySelector('.tool-body'));
  }
  dialog.dataset.panel = activePanel;
  restoreMapViewport(host, options);
}

function changeFieldTab(tab,host) {
  if (!fieldTabs.has(tab)) return;
  sfx.play('click');
  fieldTab = tab;
  fieldFeedback = '';
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="field-tab"][data-id="${tab}"]`)?.focus({preventScroll:true});
}

function changeFieldCategory(category,host) {
  if (!['quests','shop','bag','craft'].includes(fieldTab)) return;
  const next = category || 'all';
  if ((fieldCategories[fieldTab] || 'all') === next) return;
  sfx.play('click');
  fieldCategories = {...fieldCategories, [fieldTab]: next};
  if (fieldTab === 'bag') { fieldBagItem = null; fieldInventory = {...fieldInventory,subcategory:'all'}; }
  if (fieldTab === 'shop') fieldShopItem = null;
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="kit-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
}

function changeShopControl(action,id,host) {
  if (action === 'kit-shop') fieldShopId = id;
  else fieldTradeMode = id;
  fieldCategories.shop = 'all';
  fieldShopItem = null;
  fieldShopQty = 1;
  fieldFeedback = '';
  sfx.play('click');
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="${action}"][aria-pressed="true"]`)?.focus({preventScroll:true});
}

function selectFieldBagItem(id,host) {
  if (fieldTab !== 'bag') return;
  const next = id && fieldBagItem !== id ? id : null;
  if (fieldBagItem === next) return;
  sfx.play('click');
  fieldBagItem = next;
  renderInfoWindow('field',host);
  if (id) host.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

function selectFieldShopItem(id,host) {
  if (fieldTab !== 'shop' || !id || fieldShopItem === id) return;
  sfx.play('click');
  fieldShopItem = id;
  fieldShopQty = 1;
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="kit-shop-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

async function transactField(button) {
  if (!canAct()) return;
  fieldTransactionPending = true;
  const renderedRevision = button.dataset.revision;
  button.disabled = true;
  button.setAttribute('aria-busy','true');
  try { return await transactFieldNow(button); }
  finally {
    fieldTransactionPending = false;
    button.removeAttribute('aria-busy');
    if (button.isConnected && button.dataset.revision === renderedRevision) button.disabled = false;
    paintReplyControls();
  }
}

async function transactFieldNow(button) {
  const command = fieldCommand(button.dataset,button);
  const {type,id} = command;
  if (type === 'bank' && id === 'borrow') {
    const slot = state.id;
    if (!await confirmBankLoan(state,command.quantity,button) || !playing() || state.id !== slot || state.pendingReply) return;
  }
  // 거처 정하기·이사·정리, 원정·구조에서 빠지기, 동료 후원 초기화는 잘못 누르면 곤란하니 페이지 내 모달로 한 번 묻는다(단추의 data-confirm).
  if (['home-settle','home-leave','aff-join','guild-expedition-drop','guild-rescue-drop','patron-reset'].includes(type) && button.dataset.confirm) {
    const confirmLabel = type === 'home-leave' ? '거처 정리' : type === 'home-settle' ? '정착 · 이사' : type === 'aff-join' ? '소속 합류' : type === 'guild-expedition-drop' ? '빠지기' : type === 'patron-reset' ? '초기화 · 환불' : '내려놓기';
    const ok = await confirmDialog({
      message: button.dataset.confirm,
      code: type.startsWith('home-') ? 'HOME' : type === 'aff-join' ? 'AFFILIATION' : type === 'patron-reset' ? 'RESET' : 'GUILD',
      confirmLabel,
      danger: type !== 'home-settle' && type !== 'aff-join',
      trigger: button,
    });
    if (!ok || !playing() || state.pendingReply) return;
  }
  if (type === 'use' && combatEngaged(state) && !usesLegacyCombatRules(state)) {
    fieldTransactionPending = false;
    return chooseScene('discover',combatRecoveryActionId(state,id),state.turn);
  }
  const magoTrade = type.startsWith('mago-');
  const dotomTrade = type === 'dotom-buy';
  const townTrade = type === 'town-buy' || type === 'town-sell' || type === 'dungeon-buy';
  const resaleTrade = type === 'sell' || type === 'town-sell';
  const host = button.closest('.play-window');
  const beforeLevel = withDerivedCache(() => getJobView(state).level);
  await new Promise(resolve => setTimeout(resolve,0));
  let receipt;
  if (!await update(next => { receipt = performFieldAction(next,command); })) {
    if ((magoTrade || dotomTrade || townTrade || resaleTrade || type === 'repair-gear' || type === 'repair-all-gear') && host?.isConnected) renderInfoWindow(host.dataset.panel,host);
    return;
  }
  if (type === 'use' || type === 'town-sell' || type === 'sell' || type === 'gift' || type === 'heal-companion') {
    const stillOwned = withDerivedCache(() => fieldView(state).bag.some(item => item.id === id));
    if (!stillOwned) {
      if (bagItem === id) bagItem = null;
      if (fieldBagItem === id) fieldBagItem = null;
      if (fieldShopItem === id) fieldShopItem = null;
    }
  }
  if (type === 'stone-fuse') {
    fuseTray = [];
    if (laboratoryUi.views?.['other:fuse']?.tray?.length) {
      laboratoryUi = {...laboratoryUi, views: {...laboratoryUi.views, 'other:fuse': {...laboratoryUi.views['other:fuse'], tray: []}}};
    }
    sfx.play('questClaim');
  }
  else if (type === 'floor-dismantle') sfx.play('questClaim');
  else if (type === 'accept' || type === 'wev-accept' || type === 'guild-rescue-accept') sfx.play('questAccept');
  else if (type === 'guild-rescue-step' || type === 'guild-expedition-act' || type === 'guild-article-submit') sfx.play(receipt && /원정 \+\d+ XP/.test(receipt) ? 'questClaim' : 'click');
  else if (type === 'guild-expedition-join') sfx.play('questAccept');
  else if (type === 'guild-purchase') { guildQuantity = null; sfx.play('questClaim'); }
  else if (type.startsWith('guild-')) sfx.play(type === 'guild-greet' || type === 'guild-register' ? 'questClaim' : 'click');
  else if (type === 'cancel' || type === 'wev-abandon' || type === 'patron-reset') sfx.play('questCancel');
  else if (type.startsWith('wev-') || type.startsWith('stroll-')) sfx.play('click');
  else if (type === 'job-step') sfx.play(receipt && /원정 \+\d+ XP/.test(receipt) ? 'questClaim' : 'click');
  else if (type === 'claim' || type === 'deliver-quest' || type === 'work-quest' || type === 'bond-task' || type === 'enhance' || type === 'set-item-stats' || type === 'repair-gear' || type === 'repair-all-gear' || type.startsWith('patron-')) sfx.play('questClaim');
  else if (type === 'buy' || magoTrade || dotomTrade || townTrade || type === 'sell' || type === 'craft' || type === 'mine-ore' || type === 'claim-supply') sfx.play('buy');
  else if (type === 'heal-companion') sfx.play('combatHeal');
  else if (type === 'use' || type === 'gift') sfx.play('use', {itemId: id});
  else if (type === 'equip' || type === 'unequip') sfx.play('combatGuard', {swap: true});
  const afterLevel = withDerivedCache(() => getJobView(state).level);
  if (afterLevel > beforeLevel) {
    const milestone = Math.floor(afterLevel / 5) > Math.floor(beforeLevel / 5);
    sfx.playSequence([{id: 'levelUp', delay: 260, options: {milestone}}]);
  }
  const retainFocus = host ? host.contains(document.activeElement) : !windowLayer.contains(document.activeElement);
  fieldFeedback = '';
  const simpleTrade = ['buy','sell','town-buy','town-sell','dungeon-buy','mago-buy','dotom-buy'].includes(type);
  if (['buy','town-buy','dungeon-buy','dotom-buy'].includes(type)) fieldShopQty = 1;
  if (simpleTrade && renewalWindows() && afterLevel === beforeLevel) withDerivedCache(() => {
    const purse = $('topbar').querySelector('.top-purse');
    if (purse) {
      const template = document.createElement('template');
      template.innerHTML = topPurse(state);
      patchNode(purse,template.content.firstElementChild);
    }
    showPlay();
    playWindows.refresh();
    if (dialog.open) renderPanel(peek);
    motion.sync();
  });
  else show();
  // 장비 장착·해제·강화·수리·아이템 사용·제작 시 해당 슬롯/카드에 1회성 광택 스윕.
  if (['equip','unequip','use','enhance','craft','repair-gear','repair-all-gear','stone-fuse','set-item-stats'].includes(type)) {
    const scope = host && host.isConnected ? host : $('play-status-rail') || document;
    const escId = id && globalThis.CSS?.escape ? CSS.escape(String(id)) : String(id || '');
    const slotKey = command.slot || button?.dataset?.slot || '';
    const escSlot = slotKey && globalThis.CSS?.escape ? CSS.escape(String(slotKey)) : String(slotKey);
    const sheenTargets = [];
    if (escSlot) sheenTargets.push(...scope.querySelectorAll(`.equip-slot-card[data-equipment-slot="${escSlot}"]`));
    if (escId) {
      sheenTargets.push(
        ...scope.querySelectorAll(`[data-act="kit-item"][data-id="${escId}"], [data-act="kit-shop-item"][data-id="${escId}"]`),
      );
    }
    if (type === 'repair-all-gear') sheenTargets.push(...scope.querySelectorAll('.equip-slot-card.is-equipped'));
    if (!sheenTargets.length && (type === 'enhance' || type === 'craft' || type === 'stone-fuse')) {
      const card = scope.querySelector('.smith-target, .lab-detail-card, .kit-fuse-result');
      if (card) sheenTargets.push(card);
    }
    flashSlotSheen(sheenTargets);
  }
  const actionLabel = type === 'bank' ? '종루은행' : (type === 'equip' || type === 'unequip') && command.person
    ? `${command.person} · 장비 ${type === 'equip' ? '장착' : '해제'}`
    : {equip:'장비 장착',unequip:'장비 해제','repair-gear':'장비 수리','repair-all-gear':'장비 일괄 수리','home-settle':'주거 도시 정착 · 이사','home-leave':'거처 정리','aff-join':'소속 합류','patron-keepsake':'동료 생활 애장품','patron-project':'동료 숙원 후원','patron-engrave':'맞춤 각인 증표','patron-album':'여정 화첩 제본','patron-reset':'동료 후원 초기화','rain-zone':'첫비의 물뿌리개','town-buy':'물품 구매','town-sell':'물품 되팔기',sell:'물품 되팔기',craft:'연구실 제작',enhance:'장비 강화','mine-ore':'광맥 채굴','claim-supply':'길드 일일 보급',gift:'선물','heal-companion':'동료 치료','deliver-quest':'의뢰 납품 · 완료','work-quest':'의뢰 수행 · 완료','bond-task':'인연 의뢰 · 완료','job-step':'직업 이야기','wev-accept':'종루 소식 · 사건 수락','wev-abandon':'종루 소식 · 손 떼기','wev-watch':'종루 소식','wev-hide':'종루 소식','wev-unhide':'종루 소식','wev-setting':'소식 설정','wev-step':'종루 소식','wev-late':'종루 소식 · 늦은 결말','wev-heard':'종루 소식','guild-register':'길드 · 등반패 도장','guild-enroll':'길드 · 구조 명부','guild-route':'길드 · 행선지 적기','guild-route-close':'길드 · 귀환 장부','guild-rescue-accept':'길드 · 붉은 핀','guild-rescue-step':'길드 · 구조 의뢰','guild-rescue-drop':'길드 · 구조 의뢰','guild-pin-seen':'길드 · 붉은 핀','guild-greet':'길드 · 구한 사람','guild-expedition-join':'길드 · 원정 합류','guild-expedition-act':'길드 · 합동 원정','guild-expedition-drop':'길드 · 합동 원정','guild-interview':'길드 회보 · 취재','guild-article-submit':'길드 회보 · 원고','guild-article-drop':'길드 회보','stroll-sweep':'둘러보기 · 한 바퀴','stroll-deep':'둘러보기 · 더 깊이'}[type];
  showToast(actionLabel || (type === 'dungeon-buy' ? '던전 물품 구매' : magoTrade ? '마고 거래' : dotomTrade ? '도톰 식재료 구매' : type === 'use' ? 'ITEM USE' : type === 'buy' ? 'PURCHASED' : type === 'claim' ? 'REWARD' : type === 'cancel' ? 'QUEST CANCEL' : 'QUEST'), receipt);
  // 동료 후원: 해당 동료가 지금 같은 장면에 있고 전투 중이 아니면 수첩을 닫고 AI 반응 장면으로 바로 이어간다.
  if (type.startsWith('patron-') && type !== 'patron-reset' && playing() && !state.pendingReply && !combatEngaged(state)) {
    const pAct = state.log.at(-1)?.patronageAction;
    if (pAct?.declaration && partyRoster(state).present.includes(pAct.person)) {
      fieldTransactionPending = false;
      const runPatron = () => { void chooseScene('act', pAct.declaration, state.turn); };
      if (notebookOpen && !bookLeaving) closeBook(runPatron);
      else if (playWindows.size) closePanel(runPatron);
      else runPatron();
      return;
    }
  }
  // 둘러보기 팝업은 다시 그려진 뒤에도 열려 있다. 펼쳐진 기척으로 초점을 옮긴다.
  if (type.startsWith('stroll-')) {
    content.querySelector('.scene-popover.is-open details.stroll-cue[open] > summary, .scene-popover.is-open .stroll-walk-btn:not(:disabled)')?.focus({preventScroll:true});
    return;
  }
  if (!retainFocus) return;
  if (host) {
    if (!host.isConnected || host.dataset.folded === 'true' || dialog.open) return;
    if (type === 'bank') {
      (host.querySelector('[data-bank-amount]:enabled') || host.querySelector('[data-bank-mode][aria-pressed="true"]'))?.focus({preventScroll:true});
      return;
    }
    if (focusAfterEquipmentAction(host,button)) return;
    const next = [...host.querySelectorAll('[data-act="field-action"]:not(:disabled)')].find(node => node.dataset.id === id && !node.closest('details:not([open])') && (!(magoTrade || dotomTrade) || node.dataset.command === type));
    const questCard = host.querySelector(`.kit-quest[data-quest-id="${CSS.escape(id)}"]`);
    const questFocus = questCard && !questCard.closest('details:not([open])') && (questCard.querySelector('[data-act="field-action"]:not(:disabled), [data-journal-query]') || (questCard.tabIndex >= 0 ? questCard : null));
    (next || questFocus ||
      host.querySelector(`[data-act="kit-shop-item"][data-id="${CSS.escape(id)}"]`) ||
      ((townTrade || resaleTrade) && host.querySelector('[data-act="kit-trade-mode"][aria-pressed="true"]')) ||
      ((type === 'repair-gear' || type === 'repair-all-gear') && host.querySelector('[data-act="kit-shop"][data-id="blacksmith"]')) ||
      host.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`) || host.querySelector('[data-act="field-tab"][aria-selected="true"]'))?.focus({preventScroll:true});
  } else focusAfterEquipmentAction($('play-status-rail'),button);
}

function panelFromHistory(entry) {
  const id = entry?.trainingPanel ?? (entry?.trainingMap ? 'map' : null);
  return Object.hasOwn(panels,id) && (id === 'map' || id === 'settings' || playing()) ? id : null;
}

// 리뉴얼: 프로필·동반자·의뢰 창은 등반자 수첩으로 합쳐졌다. 그 창을 열던 단추와 글쇠는 수첩의 해당 쪽을 연다.
function bookPageForPanel(id,trigger) {
  if (!renewalWindows() || !playing()) return null;
  if (id === 'character') return editDraft && editSurface === 'character' ? null : 'status';
  if (id === 'companion') return 'quest';
  if (id === 'field' && (trigger?.dataset?.questId || (trigger ? trigger.dataset.fieldTab === 'quests' : fieldTab === 'quests'))) return 'quest';
  return null;
}
// 마우스로 창이나 수첩을 닫으면 코드가 초점을 원래 단추로 돌려준다. 이때 브라우저가 그 단추에 초점 표시(테두리·강조)를
// 붙이는데, 마우스 사용자에게는 「눌린 채 남은 단추」로 보인다. 마지막 조작이 마우스였다면 메인 화면 단추의 그 초점은 놓는다.
// 글쇠로 조작하던 중에는 그대로 둔다.
let pointerModality = false;
addEventListener('pointerdown', () => { pointerModality = true; }, true);
addEventListener('keydown', event => { if (!event.metaKey && !event.ctrlKey && !event.altKey) pointerModality = false; }, true);
document.addEventListener('focusin', event => {
  const el = event.target;
  if (!pointerModality || !renewalWindows() || !(el instanceof HTMLElement) || !el.closest('#game')) return;
  if (el.matches('input,textarea,select,[contenteditable],wa-select,wa-option') || el.closest('dialog,.play-window,#play-status-rail')) return;
  requestAnimationFrame(() => { if (pointerModality && document.activeElement === el && el.matches(':focus-visible')) el.blur(); });
});

// Content updates must not interrupt the book's current entrance or exit.
function preserveBookMotion(current,replacement) {
  if (!notebookOpen || !current.classList.contains('climber-book') || !replacement.classList.contains('climber-book')) return;
  for (const name of ['cb-entering','cb-leaving']) if (current.classList.contains(name)) replacement.classList.add(name);
}

// Refresh only the notebook; opening a page does not rebuild the scene or map.
function beginResidence() {
  resetAnnexPetPreview();
  const {drafts,memos,writing,writingStage}=annexUi;
  annexUi={...freshResidence(),drafts,memos,writing,writingStage};
}

function openResidence(button=null) {
  playWindows.close('house');
  if (button?.closest('.play-window')?.dataset.panel==='cat') playWindows.close('cat');
  openBook('annex',button);
}

let checkDiaryOnLoad=true;
const diaryWriter=createDiaryWriter({
  read:()=>state, getStore:()=>store, update, client:modelClient, petsFor:annexVisitPets,
  selectModel(s) {
    if (mailUI.busyMailId || annexUi.aiBusy) return {ready:false,busy:true};
    const selected=resolveLetterModelSelection(s);
    return {...selected,connecting:!selected.fallbackOnly && modelClient.status.phase==='connecting'};
  },
  onWriting(key,stage='') {
    annexUi.writing=key;
    annexUi.writingStage=stage;
    if (notebookOpen && statusTab==='annex') showBook();
  },
  onFallback() {
    if (notebookOpen && statusTab==='annex') showToast('교환일기','새 글을 받지 못해 기본 글을 펼쳤어.');
  },
});

function scheduleResidenceDiary(previous=null) {
  if (!playing() || state.pendingReply || pendingRewindUndo) return;
  void diaryWriter.tick(previous).catch(error=>console.warn('교환일기 작성 오류',error));
}

function checkLoadedDiary() {
  if (!checkDiaryOnLoad || !playing()) return;
  checkDiaryOnLoad=false;
  scheduleResidenceDiary();
}

function archiveResidenceVisit() {
  if ($('play-status-rail')?.querySelector('.residence-diary[data-diary-visit]')) scheduleResidenceDiary();
}

async function rerollResidenceDiary(button) {
  if (!playing() || state.pendingReply || annexUi.writing || annexUi.aiBusy) return;
  const session=annexUi,slot=state.id,target=diaryTarget(button);
  const current=()=>session===annexUi && state?.id===slot && notebookOpen && statusTab==='annex';
  if (modelClient.status.phase==='connecting') await refreshModelSettings();
  if (!current() || !button.isConnected) return;
  if (mailUI.busyMailId) return showToast('교환일기','편지 쓰기가 끝나면 다시 시도해 줘.');
  if (!mailModelReady(state)) return showToast('교환일기','게임 설정의 「서신 받을 모델」에서 연결된 모델을 선택해 줘.');
  const instructions=await promptRegeneration({
    trigger:button,diary:true,title:'오늘 일기 다시 받기',turnText:target.partner+'의 교환일기',
    description:'최근 장면과 지난 답장을 바탕으로 서신 모델에 한 번 요청해.<br>새 글이 도착하면 제목과 본문만 바뀌고, 선물과 내 답장은 그대로 남아.',
    placeholder:'오늘 아침에 있었던 일을 조금 더 자세히 적어 줘.',
  });
  if (instructions===null || !current() || !button.isConnected || session.writing || session.aiBusy) return;
  await saving;
  if (!current() || state.pendingReply || session.writing || session.aiBusy) return;
  const ok=await diaryWriter.reroll({...target,roomPets:annexVisitPets(state)},instructions);
  if (!current() || ok==null) return;
  if (ok) {
    sfx.play('paper');
    $('play-status-rail')?.querySelector('.paper .letter-body')?.scrollTo(0,0);
  }
  showToast('교환일기',ok ? '오늘 일기를 새로 받았어.' : '새 글을 받지 못해 기존 일기를 그대로 뒀어.');
}

document.addEventListener('input',e=>{
  if (e.target.closest?.('.residence-diary')) rememberResidenceInput(annexUi,e.target);
});
document.addEventListener('keydown',e=>{
  const modal=e.target.closest?.('.diary-dialog');
  if (!modal || e.isComposing) return;
  if (e.key==='Escape') {
    e.preventDefault();e.stopPropagation();
    modal.querySelector('[data-act="annex-dismiss"]')?.click();
  } else if (e.key==='Enter' && e.target.name==='annex-memo') {
    e.preventDefault();modal.querySelector('[data-act="annex-memo"]')?.click();
  } else e.stopPropagation();
},true);
document.addEventListener('click',e=>{
  if (!e.target.matches?.('.diary-dialog')) return;
  const r=e.target.getBoundingClientRect();
  if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)
    e.target.querySelector('[data-act="annex-dismiss"]')?.click();
});
document.addEventListener('cancel',e=>{
  if (!e.target.matches?.('.diary-dialog')) return;
  e.preventDefault();
  e.target.querySelector('[data-act="annex-dismiss"]')?.click();
},true);


// 좁은 화면에서는 선택한 쪽만 탭 표시줄 안으로 옮긴다. 본문 스크롤은 유지한다.
function revealBookTab() {
  if (!notebookOpen || !matchMedia('(max-width: 1024px)').matches) return;
  const tabs=$('play-status-rail')?.querySelector('.cb-tabs');
  if (!tabs || tabs.scrollWidth<=tabs.clientWidth) return;
  const selected=tabs.querySelector('[aria-selected="true"]');
  if (!selected) return;
  const edge=tabs.getBoundingClientRect(), tab=selected.getBoundingClientRect();
  if (tab.left<edge.left) tabs.scrollLeft+=tab.left-edge.left;
  else if (tab.right>edge.right) tabs.scrollLeft+=tab.right-edge.right;
}

const bookHeroSig = new WeakMap();
function currentHeroSignature() {
  return {
    avatar: state?.player?.avatar ?? null,
    bodyAvatar: state?.player?.bodyAvatar ?? null,
  };
}
function sameHeroSignature(a, b) {
  return Boolean(a && b && a.avatar === b.avatar && a.bodyAvatar === b.bodyAvatar);
}

function showBook() {
  if (!renewalWindows()) { show(); return; }
  withDerivedCache(() => {
    const rail = $('play-status-rail');
    if (!rail) { show(); return; }
    const selected = bookTab(statusTab);
    const pagesWrap = notebookOpen && rail.classList.contains('climber-book') ? rail.querySelector('.cb-pages') : null;
    const tabsNav = pagesWrap ? rail.querySelector('.cb-tabs') : null;
    const heroEl = pagesWrap ? rail.querySelector('.cb-hero') : null;
    const activePanel = pagesWrap?.querySelector(`.cb-page[data-sb-page="${selected}"]`) || null;
    const fastPath = Boolean(
      notebookOpen && pagesWrap && tabsNav && heroEl && activePanel &&
      sameHeroSignature(bookHeroSig.get(rail), currentHeroSignature()),
    );
    if (fastPath) {
      const {model, due, purseHtml, pageHtml, heroWearer, heroArtHtml} = renderClimberBookPatch(state, selected, {
        relationFilter, relationSort, person: bookPerson, personLoreTab: bookPersonLoreTab,
        gearWearer: bookGearWearer, annex: annexUi, mailUI, modelReady: mailModelReady(state),
      });
      if (rail.dataset.activeTab !== selected) rail.dataset.activeTab = selected;
      const nextWearer = heroWearer || '';
      const artBox = heroEl.querySelector('.cb-art');
      if (artBox && (artBox.dataset.heroWearer || '') !== nextWearer) {
        artBox.dataset.heroWearer = nextWearer;
        if (heroArtHtml !== undefined) artBox.innerHTML = heroArtHtml;
      }
      for (const tabBtn of tabsNav.querySelectorAll('[role="tab"]')) {
        const key = tabBtn.dataset.id;
        const isOn = key === selected;
        if (tabBtn.getAttribute('aria-selected') !== String(isOn)) tabBtn.setAttribute('aria-selected', String(isOn));
        if (tabBtn.tabIndex !== (isOn ? 0 : -1)) tabBtn.tabIndex = isOn ? 0 : -1;
        const dot = tabBtn.querySelector('.cb-dot');
        if (due[key] && !dot) {
          const span = document.createElement('span');
          span.className = 'ds-badge ds-badge--dot cb-dot';
          span.setAttribute('role', 'img');
          span.setAttribute('aria-label', '할 일 있음');
          tabBtn.appendChild(span);
        } else if (!due[key] && dot) {
          dot.remove();
        }
      }
      const purseEl = rail.querySelector('.cb-purse');
      if (purseEl && purseEl.dataset.amount !== String(model.currency.amount)) {
        purseEl.innerHTML = purseHtml;
        purseEl.dataset.amount = String(model.currency.amount);
      }
      for (const panel of pagesWrap.children) {
        if (panel === activePanel) continue;
        if (!panel.hidden) panel.hidden = true;
        if (panel.firstChild) panel.textContent = '';
      }
      const tpl = document.createElement('template');
      tpl.innerHTML = `<div role="tabpanel" class="${h(activePanel.className)}" id="${h(activePanel.id)}" aria-labelledby="${h(activePanel.getAttribute('aria-labelledby') || '')}" data-sb-page="${h(selected)}">${renewalCopy(pageHtml)}</div>`;
      const nextPanel = tpl.content.firstElementChild;
      if (!activePanel.firstChild) {
        activePanel.hidden = false;
        activePanel.replaceChildren(...nextPanel.childNodes);
      } else {
        patchNode(activePanel, nextPanel);
      }
      sourceMarkup.delete(rail);
    } else {
      const template = document.createElement('template');
      template.innerHTML = renewalCopy(renderClimberBook(state,statusTab,{open:notebookOpen,relationFilter,relationSort,person:bookPerson,personLoreTab:bookPersonLoreTab,gearWearer:bookGearWearer,annex:annexUi,mailUI,modelReady:mailModelReady(state)}));
      const markup = template.content.firstElementChild.outerHTML;
      preserveBookMotion(rail,template.content.firstElementChild);
      patchNode(rail,template.content.firstElementChild);
      sourceMarkup.set(rail,markup);
      if (notebookOpen) bookHeroSig.set(rail, currentHeroSignature());
      else bookHeroSig.delete(rail);
    }
    if (notebookOpen && selected==='annex') syncResidence(rail);
    revealBookTab();
    content.querySelector('.play-desk')?.classList.toggle('notebook-open',notebookOpen);
    for (const button of content.querySelectorAll('[data-act="d3-sheet"]')) button.setAttribute('aria-pressed',String(notebookOpen && button.dataset.id === selected));
    const toggle = $('topbar').querySelector('[data-act="toggle-notebook"]');
    if (toggle) { toggle.setAttribute('aria-expanded',String(notebookOpen)); toggle.textContent=notebookOpen ? '장면으로' : '상태창'; }
    if (!fastPath) motion.sync();
  });
  // 수첩이 화면을 덮는 동안 오늘 쪽지는 숨고, 닫으면 돌아온다.
  plannerNote.sync();
}

// 닫힌 수첩을 펼칠 때만 부드럽게 나타난다. 쪽을 넘길 때는 움직이지 않는다.
let bookLeaving = null, bookEntranceCleanup = null;
const bookMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
function slideBookIn() {
  bookEntranceCleanup?.();
  const book = $('play-status-rail');
  if (!book?.classList.contains('climber-book') || !bookMotion()) return;
  // 움직임 class가 이미 붙어 있을 때만 배치를 한 번 강제해 처음부터 다시 돌린다.
  // 막 붙은 책에 class를 더하는 것만으로도 움직임은 시작되고, 강제 배치는 화면 전체를 다시 계산한다.
  const restart = book.classList.contains('cb-entering') || book.classList.contains('cb-leaving');
  book.classList.remove('cb-entering', 'cb-leaving');
  if (restart) void book.offsetWidth;
  book.classList.add('cb-entering');
  const done = event => {
    if (event.target === book && event.animationName === 'cb-in') { book.classList.remove('cb-entering'); bookEntranceCleanup?.(); }
  };
  bookEntranceCleanup = () => { book.removeEventListener('animationend', done); bookEntranceCleanup = null; };
  book.addEventListener('animationend', done);
}
// 닫는 페이드가 끝난 뒤에만 실제 내용을 접는다.
function closeBook(after = null, immediate = false) {
  if (bookLeaving) return;
  bookEntranceCleanup?.();
  const book = $('play-status-rail');
  const finish = () => {
    bookLeaving = null;
    notebookOpen = false;
    annexUi.modal='';
    showBook();
    after?.();
  };
  if (immediate || !notebookOpen || !book?.classList.contains('climber-book') || !bookMotion()) { finish(); return; }
  book.classList.remove('cb-entering');
  book.classList.add('cb-leaving');
  // 책의 퇴장 움직임이 끝나면 닫는다. 움직임 이벤트가 오지 않는 경우를 대비해 시간으로도 한 번 더 닫는다.
  let closed = false;
  const once = () => { if (closed) return; closed = true; clearTimeout(bookLeaving); book.removeEventListener('animationend', onEnd); finish(); };
  const onEnd = event => { if (event.target === book && event.animationName === 'cb-out') once(); };
  book.addEventListener('animationend', onEnd);
  bookLeaving = setTimeout(once, 450);
}

function openBook(page,trigger=null) {
  if (bookLeaving) return false;
  page=bookTab(page);
  const questId = trigger?.dataset?.questId;
  if (trigger?.dataset?.person) {
    if (bookPerson !== trigger.dataset.person) bookPersonLoreTab = 'profile';
    bookPerson = trigger.dataset.person;
  }
  if (fieldTab === 'quests') fieldTab = 'shop';
  const wasOpen = notebookOpen && statusTab === page, wasShown = notebookOpen;
  if (page==='annex' && !wasOpen) beginResidence();
  statusTab = page;
  notebookOpen = true;
  if (!wasOpen) sfx.play('click');
  if (page === 'mail') void syncMailIfNeeded();
  showBook();
  if (page==='annex') archiveResidenceVisit();
  if (!wasShown) slideBookIn();
  const rail = $('play-status-rail');
  const card = questId ? rail?.querySelector(`[data-quest-id="${CSS.escape(questId)}"]`) : null;
  const record = trigger?.dataset?.person ? rail?.querySelector('.cb-person') : null;
  if (card) {
    const fold = card.querySelector('details');
    if (fold) fold.open = true;
    card.scrollIntoView({block:'center'});
    (card.querySelector('button:enabled') || card).focus({preventScroll:true});
  } else {
    record?.scrollIntoView({block:'nearest'});
    rail?.querySelector('.cb-tabs [aria-selected="true"]')?.focus({preventScroll:true});
  }
  return true;
}

function openPanel(id,trigger=null,fromHistory=false) {
  if (closing || !Object.hasOwn(panels,id) || (id !== 'map' && id !== 'settings' && !playing())) return;
  const bookPage = fromHistory ? null : bookPageForPanel(id,trigger);
  if (bookPage) return dialog.open ? closePanel(() => openBook(bookPage,trigger)) : openBook(bookPage,trigger);
  if (id === 'field' && renewalWindows() && fieldTab === 'quests') fieldTab = 'bag';
  if (Object.hasOwn(infoPanels,id)) {
    const opener = editingBeforePanel?.isConnected ? editingBeforePanel : trigger;
    editingBeforePanel = null;
    const openWindow = () => {
      if (id === 'journal' && trigger?.dataset.journalQuery) journalSearch.search(trigger.dataset.journalQuery);
      const questId = id === 'field' && trigger?.dataset.questId;
      if (questId) {
        fieldTab = 'quests';
        fieldCategories.quests = 'all';
      }
      if (id === 'house') {
        if (!yardOpen(state)) houseTab='lab';
        else if (!['kitchen','lab','wardrobe'].includes(houseTab)) houseTab='kitchen';
      }
      if (id === 'cat' && !playWindows.get(id)) {
        yardUi?.resetPetRoomPreview();
        yardUi?.resetRanchDutyPreview();
        yardUi?.resetGardenDutyPreview();
        ranchFacility = 'coop';
        ranchSelected = null;
        ranchMore = null;
      }
      const host = playWindows.open(id,opener);
      if (questId) {
        const card = host.querySelector(`.kit-quest[data-quest-id="${CSS.escape(questId)}"]`);
        if (card) {
          const group = card.closest('details');
          if (group) group.open = true;
          card.focus();
        }
      }
    };
    if (dialog.open) return closePanel(openWindow);
    return openWindow();
  }
  if (activePanel === 'map') readPan();
  if (id === 'settings' && activePanel !== 'settings') toolBeforeSettings = activePanel;
  // On desktop in-play mode, the blueprint map is permanently docked on the right column.
  // 리뉴얼 오른쪽 지도의 「넓게」 단추는 큰 지도 창을 연다.
  if (id === 'map' && sidebarMode() && !dialog.open && !trigger?.dataset?.mapWide) {
    sfx.play('ping');
    renderRightHud();
    $('play-tool')?.querySelector('.floor-map__pin[aria-pressed="true"], .floor-map__viewport')?.focus({preventScroll:true});
    return;
  }
  activePanel = id;
  const wasOpen = dialog.open;
  if (!wasOpen) {
    returnFocus = editingBeforePanel?.isConnected ? editingBeforePanel : trigger || document.activeElement;
  }
  editingBeforePanel = null;
  sfx.play(wasOpen ? 'paper' : 'panelOpen');
  renderPanel(peek);
  if (!wasOpen) {
    dialog.showModal();
    if (id === 'map') restoreMapViewport(peek);
    // 큰 지도는 지금 있는 곳을 가운데에 두고 연다.
    if (id === 'map' && wideMap()) { revealMapSelection(peek.querySelector('.floor-map__viewport'),true,playing() ? state.place : ''); readPan(); }
    motion.reveal(peek.querySelector('.tool-body'));
    dialog.scrollTop = 0;
    peek.scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
  }
  peek.querySelector('[data-act="close-panel"]').focus({preventScroll:true});
  if (!fromHistory) {
    const entry = {...history.state,trainingPanel:id};
    try {
      if (!wasOpen) history.pushState(entry,'');
      else if (history.state?.trainingPanel !== id) history.replaceState(entry,'');
    } catch { /* The native modal still supports Escape. */ }
  }
}

function finishClose() {
  if (!dialog.open) return;
  const wasMap = activePanel === 'map';
  if (activePanel === 'map') readPan();
  if (activePanel === 'settings' && editSurface === 'settings') {editDraft=null; editStart=null; editSurface=null;}
  const restore = returnFocus;
  const then = afterClose;
  const previousModel = peek.querySelector('[data-model-settings]');
  if (previousModel) unmountModelSettings(previousModel);
  modelOpen = false;
  dialog.close();
  if (activePanel === 'settings') activePanel = toolBeforeSettings;
  peek.replaceChildren();
  closing = false; afterClose = null; returnFocus = null;
  document.documentElement.style.overflow = '';
  if (then) {then(); return;}
  if (wasMap && sidebarMode()) renderRightHud();
  if (restore?.isConnected && restore !== document.body) restore.focus({preventScroll:true});
  else $('topbar').querySelector(`[data-id="${activePanel}"]`)?.focus({preventScroll:true});
}

function closePanel(then=null) {
  if (!dialog.open) {then?.(); return;}
  if (closing) return;
  if (!then) sfx.play('panelClose');
  afterClose = then;
  if (history.state?.trainingPanel || history.state?.trainingMap) {closing = true; history.back();}
  else finishClose();
}

async function jumpMapToPlace(targetId, {center = true} = {}) {
  if (!Object.hasOwn(places, targetId) || closing) return;
  const inModal = dialog.open && activePanel === 'map';
  if (!inModal && !sidebarMode()) return;
  readPan();
  const edit = ui => { ui.mapPick = targetId; ui.peekPan = peekScroll; };
  if (playing()) { if (!await updateUI(edit)) return; }
  else edit(preview);
  sfx.play('ping');
  if (inModal) renderPanel(peek);
  else renderRightHud();
  const host = inModal ? peek : $('play-tool');
  if (center) revealMapSelection(host?.querySelector('.floor-map__viewport'), true);
}

async function adjustMap(trigger) {
  const {act:action,id} = trigger.dataset;
  if (closing) return;
  const inModal = dialog.open && activePanel === 'map';
  if (!inModal && !sidebarMode()) return;
  readPan();
  const oldPick = mapUI().mapPick, oldView = mapUI().mapView;
  const directMapPick = action === 'pick' && Boolean(trigger.closest('.floor-map__viewport'));
  const edit = ui => {
    if (action === 'pick' && Object.hasOwn(places,id)) ui.mapPick = id;
    if (action === 'map-view') ui.mapView = id === 'list' ? 'list' : 'map';
    if (action === 'zoom' && mapZoomLevels.includes(Number(id))) ui[inModal && wideMap() ? 'wideZoom' : 'peekZoom'] = Number(id);
    ui.peekPan = peekScroll;
  };
  if (playing()) {if (!await updateUI(edit)) return;}
  else edit(preview);
  sfx.play(action === 'pick' ? 'ping' : 'click');
  if (inModal) renderPanel(peek, {reveal: !directMapPick});
  else renderRightHud({reveal: !directMapPick});
  const host = inModal ? peek : $('play-tool');
  if (oldPick !== mapUI().mapPick && (inModal || !sidebarMode())) motion.reveal(host.querySelector('.explore-dest'));
  if (oldView !== mapUI().mapView) motion.reveal(host.querySelector('.floor-map__panel:not([hidden])'));
  const control = [...host.querySelectorAll('[data-act]:enabled')].find(button => button.dataset.act === action &&
    (action === 'zoom' ? button.getAttribute('aria-label') === trigger.getAttribute('aria-label') : button.dataset.id === id));
  (control || host.querySelector(`[data-act="${action}"]:not(:disabled)`))?.focus({preventScroll:true});
}

async function askOutsideScene(question = '', original) {
  if (!canAct() || document.querySelector('.ooc-dialog[open]')) return;
  const trigger = $('draft');
  const slot = state.id;
  const client = state.ui.replyMode === 'ai' && modelClient.status.phase === 'ready' ? modelClient : null;
  await openOocDialog({
    trigger, question, model:client?.status.model,
    async ask(text,history,signal) {
      sending = true;
      try {
        paintReplyControls();
        return await answerOoc(state,text,{client,history,signal});
      } finally {
        sending = false;
        paintReplyControls();
      }
    },
    onAnswered() {
      if (!original || state?.id !== slot || !trigger.isConnected || trigger.value.trim() !== original.trim()) return;
      trigger.value = '';
      trigger.dispatchEvent(new Event('input',{bubbles:true}));
    },
  });
}

async function chooseScene(kind, destination, renderedTurn, extra = {}) {
  if (!canAct() || renderedTurn !== state.turn || (kind === 'move' && !canMove(destination))) return;
  const oocCommand = kind === 'act' && readOoc(destination);
  if (oocCommand?.error) return notice(oocCommand.error);
  if (oocCommand) return askOutsideScene(oocCommand.ooc,destination);
  const rp = kind === 'act' ? readRpCommands(state,destination) : null;
  if (rp?.error) return notice(rp.error);
  const itemCommand = rp?.itemRecovery || rp?.itemGrant;
  const route = kind === 'act' && !itemCommand && (!state.ui.stay || isRpFocusMode(state)) ? travelFromDeclaration(state,destination) : kind === 'move' ? destination : null;
  const enteringCampaign = kind === 'start-campaign' || (route === 'bellgate' && state.place === 'hall' && campaignEntry(state) === 'bellgate');
  if (enteringCampaign) {
    sfx.play('click');
    rememberDraft($('draft'));
    openCampaignChoice(false,kind === 'act' ? destination : undefined);
    return;
  }
  const camping = kind === 'camp-wait' || kind === 'rest-until-morning';
  const innStay = kind === 'inn-rest';
  const napRest = kind === 'nap';
  const useAI = !itemCommand && !camping && !innStay && !napRest && state.ui.replyMode === 'ai';
  const timing=useAI ? createReplyTiming() : null;
  const command = (camping || innStay || napRest) ? {...destination,expectedTurn:renderedTurn} : {kind,expectedTurn:renderedTurn};
  if (kind === 'move') {
    command.place = destination;
    if (extra.room === true) command.room = true;
    if (extra.npcRoom === true) command.npcRoom = true;
    if (typeof extra.district === 'string') command.district = extra.district;
  }
  if (kind === 'discover') command.discovery = destination;
  if (kind === 'act') {
    if (typeof destination !== 'string' || !destination.trim()) return;
    command.text = destination;
  }
  rememberDraft($('draft'));
  editingLog = null;
  confirmingRewind = null;
  clearPendingRewindUndo();
  // Paint the acknowledgement before synchronous preparation or durable saves.
  // The pending flag also rejects a second submit during this frame.
  sending = true;
  clearTimeout(draftTimer);
  draftTimer = null;
  paintReplyControls();
  announce('입력을 처리하고 있어.');
  await new Promise(resolve => setTimeout(resolve,0));
  const prevPlace = state.place;
  const prevLogLen = state.log.length;
  // The last render already derived these views for the current record.
  const {beforeEncounters, beforeLevel, readyBefore} = withDerivedCache(() => ({
    beforeEncounters: activeEncounterDetails(state),
    beforeLevel: getJobView(state).level,
    readyBefore: new Set(fieldQuestView(state).filter(q => q.status === 'ready').map(q => q.id)),
  }));
  sending = true;
  let committed, itemReceipt;
  try {
    committed = await update(next => {
      try {
        const result=advanceScene(next,command,useAI);
        itemReceipt=(result?.itemRecovery || result?.itemGrant)?.receipt;
      } catch (error) {
        if (!itemCommand) throw error;
        notice(error.message);
        announce(error.message);
        return {skipSave:true};
      }
      const pending = next.pendingReply;
      if (pending && !needsSceneModel(next,pending.id)) finishScene(next,pending.id);
    },notice,{timing,computeStage:'prepare',saveStage:'saveBefore',claimReply:useAI});
  }
  finally { sending = false; }
  if (!committed) {timing?.finish('failed');paintReplyControls();return;}
  const resolvedHere = !state.pendingReply;
  const added = state.pendingReply?.scene?.log || state.log.slice(prevLogLen);
  const roll = added.find(entry => entry.role === 'roll');
  const nextPlace = state.pendingReply?.scene?.place || state.place;
  const moved = kind === 'move' || nextPlace !== prevPlace;
  const combatSteps = withDerivedCache(() => combatSfxForTurn(added, {
    beforeEncounters,
    afterEncounters: resolvedHere ? activeEncounterDetails(state) : beforeEncounters,
    beforeLevel,
    afterLevel: resolvedHere ? getJobView(state).level : beforeLevel,
    phase: resolvedHere ? 'local' : 'dispatch',
  }));
  const campedWithRecovery = (camping || napRest) && added.some(entry => entry.role === 'system' && /(?:HP|MP|마나) \+|동료 회복/u.test(entry.text || ''));
  if (innStay || campedWithRecovery) {
    sfx.play('combatHeal');
  } else if (combatSteps.length) {
    sfx.playSequence(combatSteps);
  } else if (roll) {
    sfx.play('dice');
    if (!useAI) setTimeout(() => sfx.play(roll.success ? 'success' : 'fail'), 460);
  } else if (moved) {
    sfx.play('footstep');
  } else if (kind === 'inspect') {
    sfx.play(prevPlace === 'prep' ? 'paper' : 'dice');
  } else if (kind === 'act' && looksLikeDiceDeclaration(destination)) {
    sfx.play('dice');
  } else {
    sfx.play('send');
  }
  notebookOpen = false;
  fieldFeedback = '';
  replyError = '';
  // One derived scope covers the render and the quest notice that follows it.
  const refresh = () => withDerivedCache(() => {
    show();
    flushPlayerEntrySettle();
    if (innStay || napRest) content.querySelector('[data-act="inn-open"]')?.focus({preventScroll:true});
    else if (camping) content.querySelector('[data-act="campfire-open"]')?.focus({preventScroll:true});
    else if (kind !== 'act' && !document.querySelector('.d3-chapter:not(.is-leaving)')) content.focus({preventScroll:true});
    if (itemReceipt) {
      announce(itemReceipt.text);
      return;
    }
    if (resolvedHere) {
      announce(state.turn + '턴 · ' + placeName(state.place) + ((camping || innStay || napRest) ? ' · '+formatWorldClock(state) : ''));
      if (innStay) showToast('INN REST', state.log.at(-1)?.text || '여관 숙박으로 완전히 회복했습니다.');
      else if (napRest) showToast('NAP REST', state.log.at(-1)?.text || '낮잠으로 피로를 덜었습니다.');
      else if (camping) showToast('CAMP REST', state.log.at(-1)?.text || '모닥불 곁에서 휴식했습니다.');
      else if (kind === 'move') showToast(`MOVE // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 구역으로 이동했습니다.`);
      else if (kind === 'inspect') showToast(`INSPECT // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 현장 조사를 진행했습니다.`);
      const latestPlayer = state.log.findLast(entry => entry.role === 'player' && entry.turn === state.turn);
      notifyTurnFieldChanges(readyBefore, latestPlayer?.id);
      if (state.ui.replyMode === 'ai' && !camping && !innStay) {
        void runChapterSummary({beforePlace: prevPlace, afterPlace: state.place});
      }
    }
  });
  const paint = () => { if (dialog.open) closePanel(refresh); else refresh(); };
  if (useAI && state.pendingReply) {
    paintReplyControls();
    void fetchSceneReply({timing,onDispatch:paint}).finally(() => {
      if (state.pendingReply && !activeReplyKind) paint();
    });
  } else paint();
}

function openCampaignChoice(legacy,declaration) {
  const prompt = {id:state.id,turn:state.turn,legacy,declaration};
  closePanel(() => {
    campaignPrompt = prompt;
    show();
    content.querySelector('#campaign-start-title')?.focus({preventScroll:true});
  });
}

async function confirmCampaignChoice(form) {
  const prompt = campaignPrompt;
  if (!prompt || switching || sending || state.id !== prompt.id || state.turn !== prompt.turn) return;
  const choice = readPartyStart(form);
  switching = true;
  form.inert = true;
  try {
    if (draftDirty && !await saveDraft()) return;
    await saving;
    if (prompt.legacy) {
      const next = forkOpeningChoice(state,choice);
      await store.save(next);
      setGame(next);
    } else {
      const useAI = state.ui.replyMode === 'ai';
      const command = prompt.declaration
        ? {kind:'act',text:prompt.declaration,expectedTurn:prompt.turn,partyStart:choice}
        : {kind:'start-campaign',expectedTurn:prompt.turn,partyStart:choice};
      if (!await update(next => advanceScene(next,command,useAI))) return;
      campaignPrompt = null;
    }
    switching = false;
    sfx.play('footstep');
    show();
    window.scrollTo(0,0);
    content.focus({preventScroll:true});
    announce('종문성에서 본편을 시작했어.');
    if (state.pendingReply) void fetchSceneReply();
  } catch (error) { saveFailure(error); }
  finally { switching = false; form.inert = false; paintReplyControls(); }
}

function rememberCreation() {
  try {
    tabStorage()?.setItem(scopedCreationKey(),JSON.stringify({
      version:3,from:state?.id ?? null,draft:creationDraft,
    }));
  } catch { /* Keep the open draft usable if tab storage is full. */ }
}

function startCreation(resume) {
  creationDraft = {};
  if (!resume) return;
  try {
    const saved=JSON.parse(tabStorage()?.getItem(scopedCreationKey()));
    if (!saved || saved.from !== (state?.id ?? null)) return;
    let draft;
    if (saved.version === 3) draft=saved.draft;
    if (saved.version === 2 && Array.isArray(saved.drafts)) {
      // Resume the sheet the player had open, including edits already accepted.
      // Answers, suggestions and other templates are not part of the sheet.
      draft=new Map(saved.drafts).get(saved.selected || 'custom')?.draft;
    }
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return;
    creationDraft=draft;
    creating=true;
  } catch { /* An unavailable tab draft must never block entering the game. */ }
}

function clearCreation() {
  characterStart.clear();
  try { tabStorage()?.removeItem(scopedCreationKey()); } catch {}
}

// 리뉴얼: 편집 창은 편집할 때만 떠 있다. 닫으면 수첩의 「프로필 편집」 단추로 돌아간다.
function closeProfileEditor() {
  playWindows.close('character');
  $('play-status-rail')?.querySelector('[data-act="book-edit-profile"]')?.focus({preventScroll:true});
}

function focusProfileControl(selector, surface = editSurface) {
  const scope = surface === 'character' ? playWindows.get('character') : panelHost();
  scope?.querySelector(selector)?.focus({preventScroll:true});
}

async function saveProfile(form) {
  if (!editDraft || !canEditPlayer() || !validatePlayerForm(form)) return;
  const slot = state.id;
  const surface = editSurface;
  let edited;
  try { edited = readPlayerForm(form); } catch (error) { notice(error.message); return; }
  const patch = playerEdits(editStart,edited);
  savingProfile = true;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  form.inert = true;
  try {
    const committed = await update(next => updatePlayerProfile(next,patch));
    if (!committed || state?.id !== slot) return;
    savingProfile = false;
    editDraft = null;
    editStart = null;
    editSurface = null;
    if (playing()) show(); else renderPanel(peek);
    if (surface === 'character' && renewalWindows()) closeProfileEditor();
    else focusProfileControl('[data-act="edit-player"]', surface);
    sfx.play('success');
    announce('캐릭터 설정을 저장했어.');
    showToast('PROFILE', '등반자 정보를 저장했습니다.');
  } finally {
    savingProfile = false;
    if (form.isConnected) {form.inert = false; submit.disabled = !canEditPlayer();}
    paintReplyControls();
  }
}

async function saveWorldClock(form) {
  const slot = form.dataset.slot;
  if (!canEditPlayer() || slot !== state.id || form.inert || !form.reportValidity()) return;
  const {worldDate,worldHour,worldMinute} = form.elements;
  const date = worldDate.value, time = worldHour.value + ':' + worldMinute.value;
  const unchanged = date === worldDate.defaultValue && time === form.dataset.clockTime;
  if (unchanged) {
    form.querySelector('[data-clock-feedback]').textContent = '이미 저장된 날짜와 시간이야.';
    return;
  }
  form.inert = true;
  try {
    const saved = await update(next => correctWorldClock(next,{date,time}));
    if (!saved || state?.id !== slot) return;
    answerCache.clear(slot);
    show();
    const current = peek.querySelector('#world-clock-form');
    const message = date + ' ' + time + '으로 저장했어.';
    if (current && dialog.open && !current.closest('[hidden]')) {
      current.querySelector('[data-clock-feedback]').textContent = message;
      current.querySelector('[type="submit"]').focus({preventScroll:true});
    } else announce(message);
    sfx.play('success');
  } finally {
    form.inert = false;
  }
}

function clearPendingRewindUndo({dismissToast = true} = {}) {
  if (!pendingRewindUndo) return;
  const handle = pendingRewindUndo.toastHandle;
  pendingRewindUndo = null;
  if (dismissToast) handle?.dismiss({silent: true});
}

function requestTurnRewind(button) {
  if (!canAct() || editingLog) return;
  const target = resolveTurnRewindTarget(state, button.dataset);
  if (!target) return;
  const surface = button.dataset.surface === 'journal' ? 'journal' : 'scene';
  confirmingRewind = {turn: target.turn, id: target.id, surface};
  sfx.play('click');
  show();
  logEditRoot(surface).querySelector(`[data-act="confirm-turn-rewind"][data-turn="${target.turn}"]`)?.focus({preventScroll: true});
}

function cancelTurnRewind({refocus = true} = {}) {
  if (!confirmingRewind) return;
  const prev = confirmingRewind;
  confirmingRewind = null;
  sfx.play('click');
  show();
  if (refocus) {
    logEditRoot(prev.surface).querySelector(`[data-act="request-turn-rewind"][data-turn="${prev.turn}"]`)?.focus({preventScroll: true});
  }
}

async function confirmTurnRewind(button) {
  if (!canAct() || editingLog) return;
  const target = resolveTurnRewindTarget(state, button.dataset);
  if (!target) {
    confirmingRewind = null;
    show();
    return;
  }
  const slot = state.id;
  const playerName = state.player?.name || '';
  const fromJournal = button.dataset.surface === 'journal';
  const undoSnapshot = captureRewindUndoSnapshot(state, target.firstIndex);
  const reqHistorySnapshot = requestHistory.snapshot();
  clearPendingRewindUndo();
  confirmingRewind = null;
  sending = true;
  let saved = false;
  let outcome = null;
  try {
    paintReplyControls();
    saved = await update(next => {
      outcome = rewindToBeforeTurn(next, target);
      return {...outcome, skipCheckpointMerge: true, preserveRewindUndo: true};
    });
  } finally {
    sending = false;
    paintReplyControls();
  }
  if (!saved || state?.id !== slot || !outcome) return;
  answerCache.clear(slot);
  requestHistory.pruneFromTurn(outcome.targetTurn, playerName);
  replyError = '';
  fieldFeedback = '';
  show();
  sfx.play('click');
  const range = outcome.removedTurns === 1 ? `${outcome.targetTurn}턴` : `${outcome.targetTurn}~${outcome.fromTurn}턴`;
  const toastMessage = `${range} 로그와 메모리를 정리해 ${outcome.toTurn}턴으로 되돌렸습니다.`;
  const token = {
    slot,
    snapshot: undoSnapshot,
    reqHistorySnapshot,
    range,
    fromTurn: outcome.fromTurn,
    toastHandle: null,
  };
  pendingRewindUndo = token;
  token.toastHandle = showToast('로그 정리', toastMessage, {
    id: 'turn-rewind-undo',
    duration: REWIND_UNDO_MS,
    actionLabel: '돌아가기',
    countdown: true,
    onAction: () => { void undoTurnRewind(); },
    onExpire: () => {
      if (pendingRewindUndo === token) pendingRewindUndo = null;
    },
  });
  announce(toastMessage + ' 15초 안에 돌아가기를 눌러 복구할 수 있어.');
  if (fromJournal) {
    const journal = $('window-journal');
    journal?.querySelector('[data-journal-search]')?.focus({preventScroll: true});
  } else {
    $('draft')?.focus({preventScroll: true});
  }
}

async function undoTurnRewind() {
  const pending = pendingRewindUndo;
  if (!pending || !canAct() || state?.id !== pending.slot) return;
  clearPendingRewindUndo();
  confirmingRewind = null;
  editingLog = null;
  sending = true;
  let saved = false;
  try {
    paintReplyControls();
    saved = await update(next => ({
      ...applyRewindUndoSnapshot(next, pending.snapshot),
      skipCheckpointMerge: true,
      preserveRewindUndo: true,
    }));
  } finally {
    sending = false;
    paintReplyControls();
  }
  if (!saved || state?.id !== pending.slot) return;
  requestHistory.restore(pending.reqHistorySnapshot);
  answerCache.clear(pending.slot);
  replyError = '';
  fieldFeedback = '';
  show();
  sfx.play('success');
  showToast('복구 완료', `${pending.range} 로그와 메모리를 ${pending.fromTurn}턴 상태로 되돌렸습니다.`);
  announce(`${pending.fromTurn}턴 상태로 복구했어.`);
}

async function removeTurnAnswer(button) {
  if (!canAct() || editingLog) return;
  const slot=state.id;
  const target=await confirmTurnAnswerDeletionModal(state,button.dataset,button);
  if (!target || !canAct() || editingLog || state?.id!==slot) return;
  const fromJournal=Boolean(button.closest('.scene-archive'));
  sending=true;
  let saved;
  try {
    paintReplyControls();
    saved=await update(next=>deleteTurnAnswer(next,target));
  } finally {
    sending=false;
    paintReplyControls();
  }
  if (!saved || state?.id!==slot) return;
  answerCache.clear(slot);
  replyError='';
  show();
  announce(target.turn+'턴의 답변을 삭제했어.');
  if (fromJournal) {
    const journal=$('window-journal');
    (journal?.querySelector(`[data-exchange="${target.turn}"] summary`) || journal?.querySelector('[data-journal-search]'))?.focus({preventScroll:true});
  } else {
    const reroll=$('regenerate-scene');
    (reroll && !reroll.disabled ? reroll : $('scene-reading-scroll'))?.focus({preventScroll:true});
  }
}

function logEditRoot(surface) {
  return surface === 'journal' ? $('window-journal') || document : content;
}

function focusLogEditor({id, surface, paragraphIndex}) {
  const input = logEditRoot(surface).querySelector(`.log-edit-form[data-edit-log-id="${CSS.escape(id)}"] .log-edit-input`);
  if (!input) return;
  input.focus({preventScroll: false});
  const range = logParagraphRange(input.value, paragraphIndex);
  const start = range?.start ?? input.value.length;
  input.setSelectionRange(start, range?.end ?? start);
}

function focusLogEditTrigger({id, surface, paragraphIndex}) {
  const root = logEditRoot(surface);
  const triggers = [...root.querySelectorAll(`[data-act="edit-log"][data-id="${CSS.escape(id)}"]`)];
  const sameParagraph = triggers.find(button => Number(button.dataset.paragraphIndex) === paragraphIndex);
  // If an edit removed the last paragraphs, return to the nearest surviving pencil.
  const trigger = sameParagraph || (Number.isInteger(paragraphIndex) ? triggers.at(-1) : triggers[0]);
  (trigger || root.querySelector('[data-journal-search]'))?.focus({preventScroll: true});
}

function startLogEdit(id, surface, paragraphIndex) {
  if (!playing() || !canEditPlayer()) return;
  const entry = state.log.find(line => line.id === id);
  if (!isEditableLogEntry(entry)) return;
  editingLog = {id, surface: surface === 'journal' ? 'journal' : 'scene', paragraphIndex};
  sfx.play('click');
  show();
  focusLogEditor(editingLog);
}

function cancelLogEdit({refocus = true} = {}) {
  if (!editingLog || savingLogEdit) return;
  const prev = editingLog;
  editingLog = null;
  sfx.play('click');
  show();
  if (refocus) focusLogEditTrigger(prev);
}

async function saveLogEdit(form) {
  if (!playing() || !canEditPlayer() || savingLogEdit) return;
  const id = form.dataset.editLogId;
  const edit = editingLog;
  const textarea = form.querySelector('.log-edit-input');
  if (!edit || edit.id !== id || edit.surface !== form.dataset.surface || !textarea) return;
  const nextText = textarea.value;
  if (!nextText.trim() && resolveLogEntryDeletion(state, id)) {
    return removeLogEntry(textarea, {form, emptySubmission: true});
  }
  savingLogEdit = true;
  form.inert = true;
  let outcome = null;
  const ok = await update(next => {
    outcome = editLogEntry(next, id, nextText);
    return outcome;
  }, message => {
    notice(message);
    sfx.play('fail');
  });
  savingLogEdit = false;
  if (!ok) {
    if (form.isConnected) {
      form.inert = false;
      textarea.focus({preventScroll: true});
    }
    paintReplyControls();
    return;
  }
  editingLog = null;
  show();
  if (outcome?.changed) {
    sfx.play('success');
    showToast('로그 수정', '말투·대사를 수정해 이후 AI 문맥에 반영했습니다.');
    announce('기록을 수정했어. 이후 AI 문맥에 바로 반영돼.');
  } else {
    sfx.play('click');
  }
  focusLogEditTrigger(edit);
}

async function removeLogEntry(trigger, {form = null, emptySubmission = false} = {}) {
  if (!playing() || !canEditPlayer() || savingLogEdit) return;
  const activeForm = form || trigger?.closest?.('.log-edit-form');
  const id = trigger?.dataset?.id || activeForm?.dataset?.editLogId;
  const surface = trigger?.dataset?.surface || activeForm?.dataset?.surface;
  const edit = editingLog;
  if (!edit || edit.id !== id || edit.surface !== surface) return;
  const resolved = resolveLogEntryDeletion(state, id, {emptySubmission});
  if (!resolved) return;
  const slot = state.id;
  const turn = resolved.entry.turn;
  const okConfirm = await confirmDialog({
    title: resolved.title,
    message: resolved.body,
    code: 'DELETE',
    confirmLabel: '삭제',
    danger: true,
    trigger: trigger || activeForm?.querySelector('.log-edit-input') || null,
  });
  if (!okConfirm || !playing() || !canEditPlayer() || savingLogEdit || state?.id !== slot) return;
  if (!editingLog || editingLog.id !== id || editingLog.surface !== surface) return;
  savingLogEdit = true;
  if (activeForm?.isConnected) activeForm.inert = true;
  let outcome = null;
  const ok = await update(next => {
    outcome = deleteLogEntry(next, id);
    return outcome;
  }, message => {
    notice(message);
    sfx.play('fail');
  });
  savingLogEdit = false;
  if (!ok) {
    if (activeForm?.isConnected) {
      activeForm.inert = false;
      activeForm.querySelector('.log-edit-input')?.focus({preventScroll: true});
    }
    paintReplyControls();
    return;
  }
  editingLog = null;
  answerCache.clear(slot);
  replyError = '';
  show();
  sfx.play('success');
  const who = resolved.speaker ? `${resolved.speaker}의 대사를` : '대사를';
  showToast('대사 삭제', `${who} 삭제해 이후 AI 문맥에 반영했습니다.`);
  announce(`${who} 삭제했어. 이후 AI 문맥에 바로 반영돼.`);
  if (surface === 'journal') {
    const journal = $('window-journal');
    (journal?.querySelector(`[data-exchange="${turn}"] summary`) || journal?.querySelector('[data-journal-search]'))?.focus({preventScroll: true});
  } else if (outcome?.answerDeleted) {
    const reroll = $('regenerate-scene');
    (reroll && !reroll.disabled ? reroll : $('scene-reading-scroll'))?.focus({preventScroll: true});
  } else {
    $('scene-reading-scroll')?.focus({preventScroll: true});
  }
}

function setGame(next) {
  document.querySelector('.ooc-dialog[open]')?.close();
  rememberPan();
  dismissRegenerationDialog();
  regenerationDraft=null;
  editDraft = null; editStart = null; editSurface = null;
  editingLog = null; savingLogEdit = false;
  confirmingRewind = null; clearPendingRewindUndo();
  clearTimeout(draftTimer); draftTimer=null; draftDirty=false;
  stopWaitingTimer();
  stopMailWaitTimer();
  mailAbortController?.abort('cancel-letter');
  mailAbortController = null;
  fieldTab = 'quests'; fieldFeedback = ''; fieldCategories = {quests:'all', shop:'all', bag:'all', craft:'all'}; fieldBagItem = null; fieldShopItem = null; fuseTray = []; dismantlePick = null; fieldSmithMode = 'repair';
  laboratoryUi = {};
  diaryWriter.reset();
  checkDiaryOnLoad=true;
  annexUi = freshResidence();
  gateUi = {sub:'now',pick:null};
  roomScenePending = false;
  fieldInventory = freshInventoryOptions();
  fieldSearch = {shop:'', bag:''}; fieldUsableOnly = false; fieldSort = {shop:'default', bag:'default'}; mapSearch = ''; mapSearchOpen = false;
  fieldShopId = 'general'; fieldTradeMode = 'buy'; fieldShopQty = 1;
  statusTab = 'status'; notebookOpen = false; bagCategory = 'all'; bagItem = null; relationFilter = defaultRelationFilter(); relationSort = 'score'; bookPerson = null; bookPersonLoreTab = 'profile'; bookGearWearer = null;
  mailUI = freshMailUI();
  journalSearch.reset();
  resetItemPages();
  playWindows.clear();
  state = next; creating = false; activePanel = 'map'; replyError = '';
  campaignPrompt = state && !state.ui.keptOpening && needsOpeningChoice(state)
    ? {id:state.id,turn:state.turn,legacy:true} : null;
  toolBeforeSettings = 'map';
  if (state) {
    state.ui.screen = 'scene';
    if (state.ui.stay) state.ui.stay = false;
    try {
      const draft=JSON.parse(tabStorage()?.getItem(draftKey(state.id)));
      if (draft?.stamp===draftStamp(state) && typeof draft.text==='string' && draft.text!==state.ui.draft) {
        state.ui.draft=draft.text; draftDirty=true; draftVersion++;
        draftTimer=setTimeout(saveDraft,300);
      }
    } catch { /* The durable save already contains the last committed draft. */ }
  }
  peekScroll = storedPan(state?.id) || state?.ui.peekPan || null;
}

async function start() {
  try {store ??= await openGameStore({immutableCheckpoints:true}); setGame(await store.load()); startCreation(true); fault = '';} catch (error) {state = null; fault = error.message;}
  show();
}

bindModelPicker(content,modelClient,async (pair,field)=>{
  if (!state || changingModel || sending || activeReplyKind || switching || (!pair && state.pendingReply)) return;
  const focused = field.matches(':focus-within');
  changingModel = true;
  paintReplyControls();
  try {
    if (pair) {
      const current = modelClient.status;
      const selected = current.phase==='ready' && current.provider===pair.provider && current.model===pair.model
        ? current : await modelClient.selectModel(pair.provider,pair.model);
      if (await modelSaved(selected,{activate:true})) announce(pair.model+' 모델을 선택했어.');
    } else if (await update(next => {next.ui.replyMode = 'practice';})) {
      replyError = '';
      announce('기본 서술을 선택했어.');
    }
  } catch (error) {
    notice(error.message);
    await refreshModelSettings();
  } finally {
    changingModel=false;
    paintReplyControls();
    if (focused && document.activeElement===document.body) focusControl(content.querySelector('[name="playModel"]'),{preventScroll:true});
  }
});
document.addEventListener('error',event => {
  const img=event.target;
  if (img?.matches?.('img[data-diary-art]')) {
    if (img.closest('.post') && !img.src.endsWith('/tower0.png')) img.src='./assets/diary/stamps/tower0.png';
    else img.hidden=true;
    return;
  }
  if (!img?.matches?.('img[data-portrait-img]')) return;
  if (img.dataset.portraitOriginal) {
    img.src=img.dataset.portraitOriginal;
    delete img.dataset.portraitOriginal;
  } else img.hidden=true;
},true);
document.addEventListener('keydown',tabsKeydown);
bindPresencePopover(document);
document.addEventListener('toggle',event => {
  const card = event.target;
  if (card.matches?.('.presence-person') && !card.open) setPresenceConfirmation(card,null);
},true);
document.addEventListener('input',syncPartyPicker);
document.addEventListener('input',updateCargoSelection);
document.addEventListener('change',event=>{
  if (event.target.matches?.('[data-account-remember]')) {void accounts?.setRememberLogin(event.target.checked);}
  if (event.target.matches?.('[data-account-import]')) {const file=event.target.files?.[0];if(file) void accounts?.importFile(file);}
});
document.addEventListener('change',syncPartyPicker);
document.addEventListener('input',onPlayerResourceInput);
bindPlayerEditor(document,{
  changed(form,draft) {
    if (form.id==='create-form') {
      creationDraft=draft;
      rememberCreation();
    } else {
      editDraft=draft;
    }
  },
  imported(draft,summary) {
    creationDraft=draft;
    rememberCreation();
    show();
    const form=content.querySelector('#create-form');
    if (form) {
      const extras=[];
      if (summary.affiliationLabel) extras.push(summary.affiliationLabel);
      if (summary.bondCount) extras.push(`사전 인연 ${summary.bondCount}건`);
      if (summary.hasAvatar || summary.hasBodyAvatar) extras.push('프로필 이미지');
      if (summary.hasWardrobeHead || summary.hasWardrobeBody || summary.hasYardSprite) extras.push('스프라이트·의상');
      const tail=extras.length ? ` (${extras.join(' · ')})` : '';
      const label=summary.name ? `‘${summary.name}’` : '등반자';
      const feedback=form.querySelector('.builder-feedback');
      if (feedback) {
        feedback.textContent=`${label} 등록 파일을 일괄 불러왔어${tail}. 이름 등 필요한 항목만 확인하고 바로 시작할 수 있어.`;
        feedback.hidden=false;
      }
      const nameInput=form.elements.namedItem('name');
      if (nameInput && !nameInput.value.trim()) nameInput.focus({preventScroll:true});
    }
    showToast('등반자 등록',`${summary.name || '등반자'} 등록 파일을 일괄 불러왔어.`);
  },
});
document.addEventListener('pointerdown',event => {
  sfx.unlock();
  const focused = document.activeElement;
  editingBeforePanel = event.target.closest('[data-act="open-panel"]') && focused?.matches('#create-form input, #create-form textarea, #draft') ? focused : null;
},true);
// 곁에 있는 동물을 방으로 돌려보낸다. 턴과 게임 시간을 쓰지 않는다.
async function sendCompanionHome() {
  if (!playing()) return;
  const dog = animalEntry(state,state?.tower?.cats?.active?.id)?.species === 'dog';
  let note = '';
  const ok = await update(next => {
    const result = sendAnimalHome(next);
    if (!result.ok) throw new Error(result.reason);
    note = result.note;
  });
  if (ok) {
    show();
    showToast(dog ? '강아지 방' : '고양이 방', note);
  }
  sfx.play(ok ? (dog ? 'bark' : 'meow') : 'click');
}
document.addEventListener('page-cat-home',()=>{ sendCompanionHome(); });
// 멍냥이 방 · 목장 [관리 ∨] 팝오버: 바깥을 누르거나 Esc를 누르면 닫는다.
// 뒤뜰 창 안의 다른 단추를 눌렀다면 그 단추의 처리가 창을 다시 그리므로 여기서는 상태만 내린다.
function closeCatMenu(redraw) {
  if (catMore !== 'menu' && ranchMore !== 'menu') return false;
  if (catMore === 'menu') catMore = null;
  if (ranchMore === 'menu') ranchMore = null;
  const host = redraw ? playWindows.get('cat') : null;
  if (host) renderInfoWindow('cat',host);
  return true;
}
document.addEventListener('click',event => {
  if ((catMore !== 'menu' && ranchMore !== 'menu') || event.target.closest?.('.yard-pet-managewrap')) return;
  const inYard = event.target.closest?.('[data-act]')?.closest('.play-window[data-panel="cat"]');
  closeCatMenu(!inYard);
},true);
document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || !closeCatMenu(true)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  document.querySelector('.play-window[data-panel="cat"] .yard-pet-manage')?.focus({preventScroll:true});
},true);

document.addEventListener('click',async event => {
  if (document.documentElement.classList.contains('d3-scenery') && !event.target.closest('[data-act="d3-scenery"]')) {
    document.documentElement.classList.remove('d3-scenery');
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  const summary = event.target.closest('summary');
  if (summary && !event.target.closest('button')) {
    sfx.play('paper');
  }
  if (!event.target.closest?.('.rp-command-tool') && content.querySelector('#rp-command-menu:not([hidden])')) setRpCommandMenu(false);
  const button = event.target.closest('button[data-act]');
  if (!button) {
    const photoCanvas = event.target.closest?.('[data-guild-photo-canvas]');
    if (photoCanvas && !event.target.closest('button')) {
      const rect = photoCanvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const rawX = Math.round(((event.clientX - rect.left) / rect.width) * 552);
        const rawY = Math.round(((event.clientY - rect.top) / rect.height) * 336);
        const x = Math.max(40, Math.min(512, Math.round(rawX / 2) * 2));
        const y = Math.max(132, Math.min(308, Math.round(rawY / 2) * 2));
        const photo = structuredClone(ensureGuildPhotoState());
        const idx = Math.max(0, Math.min(photo.actors.length - 1, Number(photoCanvas.dataset.activeActor) || 0));
        if (photo.actors[idx]) {
          photo.actors[idx].x = x;
          photo.actors[idx].y = y;
          guildUi = {...guildUi, photo, photoActorIdx:idx};
          const actorNode = photoCanvas.querySelector(`[data-photo-actor-node="${idx}"]`);
          if (actorNode) {
            actorNode.style.left = `${x - 48}px`;
            actorNode.style.top = `${y - 80}px`;
            actorNode.style.zIndex = String(y);
          }
          const studio = photoCanvas.closest('[data-guild-photo-studio]');
          const xInput = studio?.querySelector(`input[data-guild-photo-actor="${idx}"][data-prop="x"]`);
          const yInput = studio?.querySelector(`input[data-guild-photo-actor="${idx}"][data-prop="y"]`);
          if (xInput) xInput.value = String(x);
          if (yInput) yInput.value = String(y);
          sfx.play('click');
        }
      }
      return;
    }
    const plainBtn = event.target.closest('button');
    if (plainBtn && !plainBtn.disabled && plainBtn.id !== 'scene-send') sfx.play('click');
    return;
  }
  if (button.disabled) return;
  const {act:action,id} = button.dataset;
  if (action?.startsWith('account-')) {event.preventDefault();await accounts?.action(button);return;}
  if (action === 'item-page') {
    event.preventDefault();
    const key=button.dataset.itemPage;
    const hasIndex=button.dataset.itemPageIndex!=null;
    const targetIndex=hasIndex ? Number(button.dataset.itemPageIndex) : null;
    const step=hasIndex ? null : Number(button.dataset.itemPageStep);
    if (!(hasIndex ? setItemPage(key,targetIndex) : stepItemPage(key,step))) return;
    const host=button.closest('.play-window');
    if (key==='notebook-bag') {
      bagItem=null;
      withDerivedCache(()=>{if (host) renderInfoWindow(host.dataset.panel,host);else showPlay();});
    } else {
      if (key==='field-bag') fieldBagItem=null;
      else if (key!=='field-fuse') fieldShopItem=null;
      if (host) renderInfoWindow('field',host);
      else if (dialog.open) renderPanel(peek);
    }
    const scope=host?.isConnected ? host : document;
    const controls=[...scope.querySelectorAll('[data-item-page]')].filter(node=>node.dataset.itemPage===key && !node.disabled);
    const focusTarget=hasIndex
      ? controls.find(node=>node.dataset.itemPageIndex!=null && Number(node.dataset.itemPageIndex)===targetIndex)
      : controls.find(node=>node.dataset.itemPageStep!=null && Number(node.dataset.itemPageStep)===step);
    (focusTarget || controls[0])?.focus({preventScroll:true});
    sfx.play('paper');
    return;
  }
  if (action === 'rp-ooc-open') {
    sfx.play('click');
    return void askOutsideScene();
  }
  if (action === 'rp-command-menu') {
    sfx.play('click');
    setRpCommandMenu(content.querySelector('#rp-command-menu')?.hidden ?? false);
    return;
  }
  if (action === 'rp-command-insert') {
    sfx.play('click');
    setRpCommandMenu(false);
    insertRpCommand(button.dataset.command || '');
    return;
  }
  if (action === 'rp-item-template') {
    if (canAct() && insertRpItemTemplate($('draft'))) sfx.play('click');
    return;
  }
  if (action === 'ask-story-keyword') {
    event.preventDefault();
    const {name,keyword}=button.dataset;
    if (!canAct() || closing || bookLeaving || !/^[01]$/u.test(keyword)) return;
    const slot=state.id;
    const prepareQuestion=()=>{
      if (!canAct() || state.id!==slot) return;
      const question=storyQuestionFor(state,name,Number(keyword));
      if (!question) return notice('지금은 이 이야기를 물어볼 수 없어. 상대와 단둘일 때 다시 확인해 줘.');
      const field=$('draft');
      if (!field || field.disabled || field.readOnly) return;
      // 선택한 글도 지우지 않고 원래 초안 뒤에 질문을 덧붙인다.
      const draft=field.value;
      if (!draft.trimEnd().endsWith(question)) {
        const next=draft+(draft && !draft.endsWith('\n') ? '\n' : '')+question;
        if (next.length>field.maxLength) return notice('질문을 덧붙일 수 있게 입력한 글을 조금 줄여 줘.');
        field.value=next;
        field.dispatchEvent(new Event('input',{bubbles:true}));
      }
      sfx.play('click');
      playWindows.close('companion',false);
      // 모바일 키보드가 열리도록 클릭을 처리하는 동안 수첩을 닫고 입력칸으로 이동한다.
      if (notebookOpen) closeBook(null,true);
      const input=$('draft');
      if (!input) return;
      growDraft(input);
      input.focus({preventScroll:true});
      input.setSelectionRange(input.value.length,input.value.length);
      input.scrollIntoView({block:'nearest'});
      announce('입력칸에 질문을 준비했어. 내용을 확인하고 직접 보내 줘.');
    };
    if (dialog.open) closePanel(prepareQuestion);
    else prepareQuestion();
    return;
  }
  if (action === 'pick') {
    mapRoomPick = event.target.closest('.floor-map__side-room.is-known') ? id : null;
    mapNpcRoomPick = event.target.closest('.floor-map__npc-room.is-known') ? id : null;
    mapDistrictPick = event.target.closest('.floor-map__district')?.dataset.district || null;
  }
  if (action === 'save-recovery') {
    if (recoveryBackup) downloadBackup(recoveryBackup,'저장실패_복구');
    return;
  }
  if (['save-export','save-original','save-import','save-delete'].includes(action)) {
    if (!store || switching || sending || activeReplyKind || savingProfile || changingParty) return;
    if (action === 'save-import') {
      peek.querySelector('[data-save-import]')?.click();
      return;
    }
    switching = true;
    try {
      await saving;
      if (action === 'save-original') {
        const json=await store.exportMigrationBackup(id);
        if (json) {
          downloadBackup(json,'게임성_업데이트_전_원본');
          announce('업데이트 전 원본 백업을 내려받았어. 가져오면 별도 슬롯으로 이어갈 수 있어.');
        } else announce('이 기록에는 보관된 업데이트 전 원본이 없어. 현재 기록은 JSON 백업으로 보관할 수 있어.');
      } else if (action === 'save-export') {
        // Include the current draft even when the device can no longer save.
        const record = store.list().find(record => record.id === id);
        const json = await store.exportSlot(id,id === state?.id ? {state} : undefined);
        downloadBackup(json,record?.name || '모험');
        announce('JSON 백업 파일을 내려받았어.');
      } else {
        const record = store.list().find(record => record.id === id);
        if (!record) return;
        const ok = await confirmDialog({
          title: `${record.name} · ${record.turn}턴 기록을 삭제할까요?`,
          message: '복구하려면 먼저 JSON 백업을 내려받아 주세요.\n이 기기의 슬롯과 기록이 삭제됩니다.',
          code: 'DELETE',
          confirmLabel: '삭제',
          danger: true,
          trigger: button,
        });
        if (!ok) return;
        await store.deleteSlot(id,{expectedRevision:id === state?.id ? state.revision : undefined});
        try { tabStorage()?.removeItem(draftKey(id)); } catch {}
        if (id === state?.id) {
          setGame(await store.load());
          if (!state) startCreation(true);
          activePanel = 'settings';
          settingsTab = 'saves';
        }
        announce('슬롯을 삭제했어.');
      }
    } catch (error) { saveFailure(error); }
    finally { switching=false; show(); }
    return;
  }
  if (action === 'toggle-sfx') {toggleSfx(button); return;}
  if (action === 'set-music-mode') {
    const mode = setMusicMode(id);
    sfx.play('click');
    for (const btnEl of peek.querySelectorAll('[data-act="set-music-mode"]')) {
      const on = btnEl.dataset.id === mode;
      btnEl.classList.toggle('secondary', !on);
      btnEl.classList.toggle('ds-btn--primary', on);
      btnEl.classList.toggle('ds-btn--secondary', !on);
      btnEl.setAttribute('aria-pressed', String(on));
    }
    const label = mode === 'town' ? '마을에 따라 틀기' : '플레이리스트 틀기';
    showToast('BGM', `배경 음악: ${label}`);
    announce(`배경 음악: ${label}`);
    return;
  }
  if (action === 'test-sfx') {
    sfx.play(id, {
      itemId: button.dataset.itemId,
      boss: button.dataset.boss === 'true',
      milestone: button.dataset.milestone === 'true',
      stage: button.dataset.stage ? Number(button.dataset.stage) : undefined,
    });
    return;
  }
  if (action === 'settings-tab') {
    if (id && id !== settingsTab) {
      settingsTab = id;
      sfx.play('click');
      setActiveTab(peek.querySelector('.settings-tabs'), id);
      for (const panel of peek.querySelectorAll('[data-settings-panel]')) {
        panel.hidden = panel.dataset.settingsPanel !== id;
      }
      const bodyEl = peek.querySelector('.tool-body');
      if (bodyEl) bodyEl.scrollTop = 0;
    }
    return;
  }
  if (action === 'set-layout-width') {
    const prefs = displayPrefs.setLayoutWidth(id);
    const info = layoutWidthInfo(prefs.layoutWidth);
    syncDisplayPrefsUI();
    sfx.play('click');
    showToast('LAYOUT', `화면 너비: ${info.label} (${info.caption})`);
    return;
  }
  if (action === 'set-chapter-mode') {
    const selected = chapterModePrefs.set(id);
    const info = chapterModeInfo(selected);
    syncDisplayPrefsUI();
    sfx.play('click');
    announce(`지역 이동 화면: ${info.label}`);
    showToast('CHAPTER', `지역 이동 화면: ${info.label}`);
    return;
  }
  if (action === 'set-scene-streaming') {
    const prefs = streamPrefs.setEnabled(id === 'on');
    syncDisplayPrefsUI();
    syncStreamPreview();
    sfx.play('click');
    showToast('STREAM', `실시간 스트리밍 출력: ${prefs.enabled ? '켜짐' : '꺼짐'}`);
    return;
  }
  if (action === 'set-stream-unit') {
    const prefs = streamPrefs.setUnit(id);
    const info = streamUnitInfo(prefs.unit);
    syncDisplayPrefsUI();
    syncStreamPreview();
    sfx.play('click');
    showToast('STREAM', `스트리밍 출력 단위: ${info.label} (${info.caption})`);
    return;
  }
  if (action === 'set-accent-theme') {
    if (id === 'custom') applyCustomAccent(savedCustomAccent(), {persist: true});
    const selected = accentThemePrefs.set(id);
    const info = accentThemeInfo(selected);
    syncDisplayPrefsUI();
    sfx.play('click');
    announce(`포인트 컬러: ${info.label}`);
    showToast('THEME', `포인트 컬러: ${info.label}`);
    return;
  }
  if (action === 'porch-setting-freq') {
    if (!state || state.pendingReply) return;
    let nextSettings=null;
    const ok=await update(next=>{
      nextSettings=updatePorchSettings(next, {frequency:id});
    });
    if (ok && nextSettings) {
      sfx.play('click');
      show();
      const msg=`평상 손님 방문 빈도를 「${nextSettings.frequency}」으로 바꿨습니다.`;
      showToast('평상 설정', msg);
      announce(msg);
    }
    return;
  }
  if (action === 'mail-setting-random' || action === 'mail-setting-random-cat' || action === 'mail-setting-random-all') {
    if (!state || state.pendingReply) return;
    let nextSettings = null;
    const ok = await update(next => {
      nextSettings = action === 'mail-setting-random'
        ? updateRandomMailSettings(next, {frequency: id})
        : action === 'mail-setting-random-all'
          ? updateRandomMailSettings(next, {allCats: id === 'off' ? 'off' : 'on'})
          : updateRandomMailSettings(next, {toggleCat: id});
    });
    if (ok && nextSettings) {
      sfx.play('click');
      show();
      const msg = action === 'mail-setting-random'
        ? `잡우편 빈도를 「${nextSettings.random}」으로 바꿨습니다.`
        : action === 'mail-setting-random-all'
          ? (id === 'off' ? '잡우편 갈래를 모두 껐습니다.' : '잡우편 갈래를 모두 켰습니다.')
          : `잡우편 갈래 설정을 바꿨습니다. 끈 갈래 ${nextSettings.randomOff.length}개.`;
      showToast('편지 설정', msg);
      announce(msg);
    }
    return;
  }
  if (action === 'mail-setting-freq' || action === 'mail-setting-toggle') {
    if (!state || state.pendingReply) return;
    let nextSettings = null;
    const ok = await update(next => {
      if (action === 'mail-setting-freq') {
        nextSettings = updateMailSettings(next, {frequency: id});
      } else {
        const cur = mailState(next).settings;
        if (id === 'institutions') nextSettings = updateMailSettings(next, {institutions: !cur.institutions});
        else if (id === 'useGuide') nextSettings = updateMailSettings(next, {useGuide: !cur.useGuide});
      }
    });
    if (ok && nextSettings) {
      sfx.play('click');
      show();
      const msg = action === 'mail-setting-freq'
        ? `편지 빈도를 「${nextSettings.frequency}」으로 바꿨습니다.`
        : id === 'institutions'
          ? `기관 우편 받기: ${nextSettings.institutions ? '켜짐' : '꺼짐'}`
          : `편지 개인 지침(RP 지침) 적용: ${nextSettings.useGuide ? '켜짐' : '꺼짐'}`;
      showToast('편지 설정', msg);
      announce(msg);
    }
    return;
  }
  if (action === 'chronicle-setting-toggle') {
    if (!state || state.pendingReply) return;
    let nextSettings = null;
    const ok = await update(next => {
      const cur = chronicleState(next).settings;
      if (id === 'enabled') nextSettings = updateChronicleSettings(next, {enabled: cur.enabled === false});
      return {skipCheckpointMerge: true, preserveRewindUndo: true};
    });
    if (ok && nextSettings) {
      sfx.play('click');
      show();
      const msg = `자동 장 요약: ${nextSettings.enabled ? '켜짐' : '꺼짐'}`;
      showToast('장기 기억 설정', msg);
      announce(msg);
    }
    return;
  }
  if (action === 'summarize-chapter') {
    sfx.play('click');
    void runChapterSummary({force: true});
    return;
  }
  if (action === 'open-panel') {
    if (switching && !playing()) return;
    if (id === 'settings' && store) {
      try { await store.refresh(); } catch (error) { notice(error.message); }
    }
    if (id === 'field') {
      if (!playWindows.get(id) || button.dataset.fieldTab) fieldFeedback = '';
      if (fieldTabs.has(button.dataset.fieldTab)) fieldTab = button.dataset.fieldTab;
      if (button.dataset.shopId) {
        fieldShopId = button.dataset.shopId; fieldTradeMode = 'buy'; fieldShopItem = null; fieldShopQty = 1; fieldCategories.shop = 'all'; fieldSearch.shop = '';
      }
      if (button.dataset.fieldTab === 'bag' && bagItem) fieldBagItem = bagItem;
    }
    if ((id==='house' || id==='cat') && (button.dataset.houseTab==='annex' || button.dataset.yardTab==='annex')) {
      openResidence(button);
      return;
    }
    if (id === 'house') {
      if (!yardOpen(state)) houseTab='lab';
      else if (button.dataset.houseTab) houseTab=['lab','wardrobe'].includes(button.dataset.houseTab)?button.dataset.houseTab:'kitchen';
    }
    if (id === 'cat' && button.dataset.yardTab) {
      const allowed = ['cats','dogs','garden','ranch','gate'];
      const nextTab = allowed.includes(button.dataset.yardTab) ? button.dataset.yardTab : 'cats';
      if ((nextTab === 'cats' || nextTab === 'dogs') && nextTab !== yardTab) yardUi?.resetPetRoomPreview(nextTab === 'dogs' ? 'dog' : 'cat');
      if (nextTab === 'ranch' && yardTab !== 'ranch') {
        ranchFacility = 'coop';
        ranchSelected = null;
        ranchMore = null;
        void settleShippingIfDue();
      }
      if (nextTab === 'gate') void settleGateIfDue();
      yardTab = nextTab;
    } else if (id === 'cat' && yardTab === 'gate') {
      void settleGateIfDue();
    }
    if (id === 'guild' && button.dataset.guildTab) {
      const allowed = ['lounge','board','training','press','ledger','gazette','gazette-write'];
      guildTab = allowed.includes(button.dataset.guildTab) ? button.dataset.guildTab : 'lounge';
      if (['ledger','gazette','gazette-write'].includes(guildTab)) guildUi = {...guildUi, pressSub:guildTab};
    }
    const opened = openPanel(id,button);
    // 뒤뜰 창을 고양이 방으로 열면 고양이가 반긴다.
    if (id === 'cat' && (yardTab === 'cats' || yardTab === 'dogs')) setTimeout(()=>sfx.play(yardTab === 'dogs' ? 'bark' : 'meow'),120);
    return opened;
  }
  if (action === 'model-settings') {sfx.play('click'); return openModelSettings(button);}
  if (action === 'open-model-onboarding') {
    sfx.play('click');
    settingsTab = 'ai';
    return openModelSettings(button);
  }
  if (action === 'pick-start-party') {
    sfx.play('click');
    applyStartPartyPick(button);
    return;
  }
  if (action === 'close-model-settings') {
    sfx.play('click');
    modelOpen = false;
    renderPanel(peek);
    peek.querySelector('[data-act="model-settings"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'close-panel') return closePanel();
  if (action === 'retry') {sfx.play('click'); return start();}
  if (fault || closing) return;
  if (['pick','map-view','zoom'].includes(action)) return adjustMap(button);
  if (action === 'map-focus-here') return jumpMapToPlace(id || state?.place || 'bellgate', {center:true});
  if (action === 'map-search-toggle' || action === 'map-search-close') {
    const inModal = dialog.open && activePanel === 'map';
    const nextOpen = action === 'map-search-toggle' ? !(mapSearchOpen || Boolean(mapSearch.trim())) : false;
    mapSearchOpen = nextOpen;
    if (!nextOpen) mapSearch = '';
    sfx.play('click');
    if (inModal) renderPanel(peek);
    else renderRightHud();
    const host = inModal ? peek : $('play-tool');
    if (nextOpen) {
      const nextInput = host?.querySelector('[data-map-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); nextInput.select?.(); }
    } else {
      host?.querySelector('[data-act="map-search-toggle"]')?.focus({preventScroll:true});
    }
    return;
  }
  if (action === 'cancel-campaign-start' && campaignPrompt && !switching) {
    sfx.play('click');
    switching = true;
    try {
      if (campaignPrompt.legacy && !state.ui.keptOpening && !await update(next => {next.ui.keptOpening = true;})) return;
      campaignPrompt = null;
      switching = false;
      show(); content.focus({preventScroll:true});
    } finally { switching = false; }
    return;
  }
  if (action === 'cancel-new') {
    if (switching) return;
    sfx.play('click');
    clearCreation();
    creating = false;
    show();
    openPanel('settings',$('game-settings-button'));
    panelHost()?.querySelector('[data-act="new"]')?.focus({preventScroll:true});
    return;
  }
  if (activePanel === 'settings' && ['new','restart-profile','slot'].includes(action)) {
    if (switching || sending || changingParty || savingProfile) return;
    if (activeReplyKind) {notice('현재 장면을 받은 뒤 등반자를 바꿀 수 있어.'); return;}
    sfx.play('click');
    if (action === 'new' || action === 'restart-profile') return closePanel(() => {
      if (action === 'restart-profile' || !content.querySelector('#create-form')) {
        startCreation(false);
        if (action === 'restart-profile') creationDraft = structuredClone(state.player);
        creating = true;
        rememberCreation();
        show();
      }
      window.scrollTo(0,0);
      content.querySelector('#create-form [name="name"]').focus({preventScroll:true});
    });
    switching = true;
    try {
      if (draftDirty && !await saveDraft()) return;
      await saving;
      const next = await store.select(id);
      closePanel(() => {setGame(next); show(); window.scrollTo(0,0); content.focus({preventScroll:true});});
    } catch (error) {notice(error.message);} finally { switching=false; paintReplyControls(); }
  }
  if (action === 'player-edit-tab') { sfx.play('click'); return; }
  if (action === 'edit-player') {
    const charHost = button.closest('#window-character');
    const surface = charHost ? 'character' : (activePanel === 'settings' && peek.contains(button) ? 'settings' : null);
    if (!surface || !canEditPlayer()) return;
    sfx.play('click');
    const prevSurface = editSurface;
    editSurface = surface;
    editStart = state.player;
    editDraft = structuredClone(editStart);
    if (prevSurface && prevSurface !== surface) {
      if (prevSurface === 'character' && playWindows.get('character')) renderInfoWindow('character', playWindows.get('character'));
      else if (prevSurface === 'settings' && dialog.open && activePanel === 'settings') renderPanel(peek);
    }
    if (surface === 'character') renderInfoWindow('character', charHost);
    else renderPanel(peek);
    focusProfileControl('#edit-player-form [name="name"]', surface);
    return;
  }
  if (action === 'cancel-player-edit') {
    const charHost = button.closest('#window-character');
    const surface = charHost ? 'character' : (activePanel === 'settings' && peek.contains(button) ? 'settings' : null);
    if (!surface || savingProfile) return;
    sfx.play('click');
    editDraft = null;
    editStart = null;
    editSurface = null;
    if (surface === 'character' && renewalWindows()) { closeProfileEditor(); return; }
    if (surface === 'character') renderInfoWindow('character', charHost);
    else renderPanel(peek);
    focusProfileControl('[data-act="edit-player"]', surface);
    return;
  }
  if (!playing()) return;
  if (action === 'campfire-open') {
    if (!canAct()) return;
    const turn=Number(button.dataset.turn), slot=state.id;
    const {chooseCampfireTime} = await import('./ui/campfire.js');
    const command=await chooseCampfireTime(button,state);
    if (command && state?.id===slot) return chooseScene(command.kind,command,turn);
    return;
  }
  if (action === 'outer-dungeon-open') {
    if (!canAct()) return;
    const turn=Number(button.dataset.turn), slot=state.id;
    const choice=await chooseOuterDungeonEntry(button,state);
    if (!choice || state?.id!==slot) return;
    // 「가방 확인」은 의뢰 · 보급 창의 가방 갈피를 연다.
    if (choice.kind === 'bag') return void document.querySelector('.scene-dock-btn[data-id="field"][data-field-tab="bag"]')?.click();
    if (choice.kind === 'enter') return chooseScene('discover',choice.id,turn);
    return;
  }
  if (action === 'inn-open') {
    if (!canAct()) return;
    const turn=Number(button.dataset.turn), slot=state.id;
    const {chooseInnStay} = await import('./ui/campfire.js');
    const command=await chooseInnStay(button,state);
    if (command?.kind === 'edit-home' && state?.id===slot && canEditPlayer()) {
      sfx.play('click');
      editSurface = 'character';
      editStart = state.player;
      editDraft = structuredClone(editStart);
      const host = playWindows.get('character');
      if (host) renderInfoWindow('character', host);
      openPanel('character', button);
      focusProfileControl('#edit-player-form [name="homeDwelling"]', 'character');
      return;
    }
    if (command?.kind === 'leave-home' && state?.id===slot && canAct()) {
      const ok = await confirmDialog({
        title: `${command.cityName || '현재'} 거처를 정리할까요?`,
        message: homeLeaveNotice(),
        code: 'HOME',
        confirmLabel: '거처 정리',
        danger: true,
        trigger: button,
      });
      if (!ok || !playing() || state?.id !== slot || !canAct()) return;
      let receipt;
      const committed = await update(next => {
        receipt = performFieldAction(next, {
          type: 'home-leave',
          id: command.id || next.place,
          expectedRevision: Number(command.revision ?? next.field?.revision ?? 0),
        });
      });
      if (committed) {
        sfx.play('click');
        show();
        const msg = receipt?.text || `${command.cityName || '현재'} 거처를 정리했습니다.`;
        showToast('거처 정리', msg);
        announce(msg);
      }
      return;
    }
    if (command && state?.id===slot) return chooseScene(command.kind,command,turn);
    return;
  }
  if (action === 'combat-plan' || action === 'combat-tactic' || action === 'combat-combo') {
    if (!canAct()) return;
    const data=button.dataset;
    const committed=await update(next=>{
      const result=action==='combat-plan'?setCombatPlanDraft(next,data.name,{slot:data.slot,...(data.target?{target:data.target}:{})}):
        action==='combat-tactic'?setCombatTacticDraft(next,data.tactic):setCombatComboDraft(next,data.combo||null);
      if (!result.ok) throw Error(result.reason);
      Object.assign(next,result.state);
    },notice,{uiOnly:true});
    if(committed) {show();announce(action==='combat-plan'?'이번 라운드 동료 행동을 바꿨어.':action==='combat-tactic'?'파티 작전을 바꿨어.':'협동 기술 선택을 바꿨어.');}
    return;
  }
  if (action === 'combat-loadout' || action === 'combat-directive') {
    if (!canAct()) return;
    const committed=await update(next=>{
      const current=combatLoadout(next);
      const result=action==='combat-loadout'
        ? setCombatLoadout(next,current.includes(id)?current.filter(skill=>skill!==id):[...current,id],Number(button.dataset.revision ?? next.field.revision))
        : setCombatDirectiveDraft(next,button.dataset.kind==='clear'?null:{kind:button.dataset.kind,name:button.dataset.name,...(button.dataset.target?{target:button.dataset.target}:{})});
      if (!result.ok) throw Error(result.reason);
      Object.assign(next,result.state);
    },notice,{uiOnly:action==='combat-directive'});
    if(committed) {show();announce(action==='combat-loadout'?'전투 준비 기술을 변경했어.':'다음 공방의 동료 지시를 골랐어.');}
    return;
  }
  if (action === 'trait-choose') {
    if (!canAct()) return;
    const ok = await confirmDialog({
      title: `「${button.dataset.name || ''}」 특성을 고를까요?`,
      message: '전문직 기술과 각성기의 계산식이 바로 바뀝니다.\n고른 뒤에는 모험 시간 30일이 지나야 다른 특성으로 바꿀 수 있습니다.',
      code: 'TRAIT',
      confirmLabel: '고르기',
      trigger: button,
    });
    if (!ok || !canAct()) return;
    rememberDraft($('draft'));
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = applyTraitAction(next, button.dataset);
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      announce(receipt);
      showToast('갈래 특성', receipt);
    }
    return;
  }
  if (action === 'vow-take' || action === 'vow-break') {
    if (!canAct()) return;
    const taking = action === 'vow-take';
    const ok = await confirmDialog({
      title: taking ? `${button.dataset.name || '이 서약'}을 맺을까요?` : '맺은 서약을 내려놓을까요?',
      message: taking
        ? '맺는 즉시 제약과 보상이 함께 붙습니다.\n한 번에 하나만 맺을 수 있고, 내려놓으면 모험 시간 30일 뒤에야 새 서약을 맺습니다.'
        : '제약과 보상이 함께 사라집니다.\n모험 시간 30일이 지나야 새 서약을 맺을 수 있습니다.',
      code: 'VOW',
      confirmLabel: taking ? '맺기' : '내려놓기',
      danger: !taking,
      trigger: button,
    });
    if (!ok || !canAct()) return;
    rememberDraft($('draft'));
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = applyVowAction(next, {act: action, ...button.dataset});
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      announce(receipt);
      showToast('등반 서약', receipt);
    }
    return;
  }
  if (action === 'stat-reset') {
    if (!canAct()) return;
    const ok = await confirmDialog({
      title: '투자한 능력치 포인트를 모두 돌려받을까요?',
      message: '체력·지혜 투자로 늘었던 최대 HP·MP도 함께 줄어듭니다.\n무료 초기화는 한 번뿐입니다.',
      code: 'RESET',
      confirmLabel: '초기화',
      danger: true,
      trigger: button,
    });
    if (!ok || !canAct()) return;
    rememberDraft($('draft'));
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = applyStatReset(next, button.dataset);
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      announce(receipt);
      showToast('능력치 초기화', receipt);
      $('play-status-rail')?.querySelector('[data-growth-heading]')?.focus({preventScroll:true});
    }
    return;
  }
  if (['job-advance','job-use','job-equip','job-rest','job-learn','job-switch','stat-invest'].includes(action)) {
    if (!canAct()) return;
    if (action==='job-use' && (combatEngaged(state) || matchingJobQuestSkillStep(state, id))) {
      try {
        const result=applyNotebookJobAction(state,button.dataset);
        const cmd = result.combatCommand || result.sceneCommand;
        if (cmd) {
          if (result.sceneCommand && notebookOpen && !bookLeaving) closeBook();
          return chooseScene('discover',cmd.discovery,state.turn);
        }
      } catch(error) {notice(error.message);return;}
    }
    rememberDraft($('draft'));
    const beforeJob = getJobView(state);
    const usedSkill = action === 'job-use' ? beforeJob.skills.find(s => s.id === id) : null;
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = action==='stat-invest' ? applyStatInvestment(next,button.dataset) : applyNotebookJobAction(next, button.dataset);
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      const label = {'job-use':'직업 기술 사용', 'job-equip':'직업 무기 교체', 'job-advance':'원정 직업 갱신','job-rest':'호흡 정비','job-learn':'새 직업','job-switch':'직업 전환','stat-invest':'능력치 투자'}[action];
      announce(receipt || label);
      showToast(label, receipt || label);
      const afterJob = getJobView(state);
      const resolvedEvent = state.log.at(-1)?.cityEvent || '';
      sfx.playSequence(combatSfxForJob(action, {
        skill: usedSkill,
        mode: button.dataset.mode,
        resolvedEvent,
        stage: afterJob.stage,
        beforeLevel: beforeJob.level,
        afterLevel: afterJob.level,
      }));
      const rail = $('play-status-rail');
      if (action==='stat-invest') {focusInvestedStat(rail,id);return;}
      const same = [...rail.querySelectorAll('[data-act="job-use"]:enabled')].find(node =>
        action === 'job-use' && node.dataset.id === id && node.dataset.mode === button.dataset.mode);
      (same || rail.querySelector('[data-job-heading]'))?.focus({preventScroll:true});
    }
    return;
  }
  if (action === 'presence-pick') {
    sfx.play('click');
    const panel = button.closest('.presence-panel');
    if (panel) selectPresencePickerPerson(panel, button.dataset.person);
    return;
  }
  if (action === 'presence-confirm' || action === 'presence-cancel') {
    if (action === 'presence-confirm' && !canAct()) return;
    sfx.play('click');
    setPresenceConfirmation(button.closest('.presence-person'),action === 'presence-confirm' ? button.dataset.command : null,state);
    return;
  }
  if (action === 'select-companion') {
    const host = playWindows.get('companion');
    if (host?.contains(button)) {
      sfx.play('click');
      renderInfoWindow('companion',host,id);
      if (button.closest('.party-actions')) host.querySelector('.companion-profile .vx-person-name')?.focus();
    }
    return;
  }
  if (action === 'party-change') {
    if (!canAct()) return;
    const card = button.closest('.presence-person');
    const cardIndex = card ? [...(card.closest('.presence-body, .presence-local-pop')?.querySelectorAll('.presence-person') || [])].indexOf(card) : -1;
    changingParty = true;
    paintReplyControls();
    try {
      const {action:operation,name} = readPartyAction(button);
      let membersBefore;
      const committed = await update(next => {
        membersBefore = next.partyMembers;
        const changed = changeParty(next,operation,name);
        if (card && !changed) throw Error('파티 구성이 바뀌었습니다. 인물 카드를 다시 열어 주세요.');
      });
      if (committed) {
        sfx.play('click');
        show();
        const joined = ['join','join-only','join-pair'].includes(operation);
        const joinMessage = joined ? '파티 합류 · ' + state.partyMembers.filter(member=>!membersBefore.includes(member)).join(' · ') : '';
        if (card) {
          const message = operation === 'disband' ? '파티를 해산했습니다.'
            : joined ? joinMessage
            : operation === 'dismiss' || operation === 'leave-only' ? '동행 끝내기 · ' + name
            : '파티원 추방 · ' + name;
          showToast('파티',message);
          announce(message);
          focusPresenceCard($('play-tool'),name,cardIndex);
          return;
        }
        announce(operation === 'join-pair' ? joinMessage : state.log.at(-1)?.text || '만남과 동행을 갱신했어.');
        const host = playWindows.get('companion');
        if (host && host.dataset.folded !== 'true' && !dialog.open) focusPartyMember(host,name);
      }
    } catch (error) {
      notice(error.message);
    } finally {
      changingParty = false;
      paintReplyControls();
    }
    return;
  }
  if (action === 'remove-met-person') {
    if (!canAct()) return;
    const name = button.dataset.name;
    if (!name) return;
    const slot = state.id;
    const travelling = Array.isArray(state.partyMembers) && state.partyMembers.includes(name);
    const ok = await confirmDialog({
      title: `「${name}」 항목을 만난 사람 목록에서 삭제할까요?`,
      message: travelling
        ? '엑스트라나 오류로 추가된 항목을 목록과 현재 동행에서 정리합니다. 기존 일지 기록은 그대로 남습니다.'
        : '엑스트라나 오류로 추가된 항목을 만난 사람 목록에서 숨깁니다. 기존 일지 기록은 그대로 남습니다.',
      code: 'BONDS',
      confirmLabel: '삭제',
      danger: true,
      trigger: button,
    });
    if (!ok || !playing() || state.id !== slot || !canAct()) return;
    changingParty = true;
    paintReplyControls();
    try {
      const committed = await update(next => {
        removeMetPerson(next, name);
      });
      if (committed) {
        sfx.play('click');
        if (bookPerson === name) bookPerson = null;
        show();
        showToast('만난 사람', `「${name}」 항목을 목록에서 삭제했습니다.`);
        announce(`${name} 항목을 만난 사람 목록에서 삭제했어.`);
        const rail = $('play-status-rail');
        (rail?.querySelector('[data-act="remove-met-person"]') || rail?.querySelector('[data-act="relation-filter"]'))?.focus({preventScroll:true});
      }
    } catch (error) {
      notice(error.message);
    } finally {
      changingParty = false;
      paintReplyControls();
    }
    return;
  }
  if (action === 'reselect-opening' && canAct() && needsOpeningChoice(state)) {sfx.play('click'); return openCampaignChoice(true);}
  if (action === 'campaign-entry') {
    const entry = campaignEntry(state);
    if (entry === 'hall') return chooseScene('move','hall',Number(button.dataset.turn));
    if (entry === 'bellgate') return chooseScene('start-campaign',null,Number(button.dataset.turn));
    return;
  }
  if (action === 'toggle-notebook') {
    if (renewalWindows()) {
      if (bookLeaving) return;
      if (notebookOpen) { sfx.play('click'); closeBook(); }
      else openBook(statusTab,button);
      return;
    }
    sfx.play('click');
    notebookOpen = !notebookOpen;
    show();
    motion.reveal(notebookOpen ? $('play-status-rail') : content.querySelector('.stage-reading'));
    $('topbar').querySelector('[data-act="toggle-notebook"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'toggle-rp-focus' || action === 'toggle-stay') {
    // 리뉴얼 입력줄의 행동/대화 갈피: 이미 그 방식이면 아무것도 하지 않는다.
    if (button.dataset.want && (button.dataset.want === 'on') === (state.ui.rpFocus === true)) return;
    if (!canAct()) return;
    rememberDraft($('draft'));
    if (await updateUI((ui,next) => {
      if (next.pendingReply || sending || activeReplyKind) throw Error('진행 중인 장면을 마친 뒤 RP 집중 모드를 바꿔 줘.');
      ui.rpFocus = ui.rpFocus !== true;
      if (ui.stay) ui.stay = false;
    })) {
      sfx.play('click');
      show();
      (renewalWindows() && content.querySelector('.d3-mode-tabs [aria-pressed="true"]') || content.querySelector('[data-act="toggle-rp-focus"]'))?.focus({preventScroll:true});
      const active = isRpFocusMode(state);
      const msg = active
        ? '롤플레잉 집중 모드: 빠른 이동·시간 경과·캐릭터 등장과 행동을 나레이션대로 허용하며 행동 선택지를 숨깁니다.'
        : '롤플레잉 집중 모드를 해제하고 기본 탐사 규칙으로 돌아갑니다.';
      announce(msg);
      showToast(active ? 'RP FOCUS ON' : 'RP FOCUS OFF', msg);
    }
    return;
  }
  // 리뉴얼: 오른쪽 아래 문양 단추가 등반자 수첩을 창처럼 띄우고 닫는다.
  if (action === 'd3-sheet') {
    sfx.play('click');
    if (bookLeaving) return;
    const wasOpen = notebookOpen;
    if (notebookOpen && statusTab === id) { closeBook(); return; }
    if (id==='annex') beginResidence();
    statusTab = id || 'status'; notebookOpen = true;
    if (statusTab === 'mail') void syncMailIfNeeded();
    showBook();
    if (statusTab==='annex') archiveResidenceVisit();
    if (!wasOpen) slideBookIn();
    if (notebookOpen) { const rail = $('play-status-rail'); (rail?.querySelector('.cb-tabs [aria-selected="true"]') || rail?.querySelector('.d3-sheet-close'))?.focus({preventScroll:true}); }
    return;
  }
  // 수첩 Ⅲ의 「프로필 편집」: 편집 창만 따로 띄운다. (리뉴얼에서는 「프로필과 이력」 창이 없다)
  if (action === 'book-edit-profile') {
    if (!canEditPlayer()) return;
    sfx.play('click');
    editSurface = 'character';
    editStart = state.player;
    editDraft = structuredClone(editStart);
    const host = playWindows.get('character');
    if (host) renderInfoWindow('character', host);
    openPanel('character', button);
    const focusName = button.dataset.focus || 'name';
    focusProfileControl(`#edit-player-form [name="${CSS.escape(focusName)}"]`, 'character');
    return;
  }
  if (action === 'book-gear-wearer') {
    sfx.play('click');
    bookGearWearer = id || null;
    showBook();
    $('play-status-rail')?.querySelector(`.cb-gear-chip[data-id="${CSS.escape(id || '')}"]`)?.focus({preventScroll:true});
    return;
  }
  // 수첩 Ⅲ: 일행의 얼굴을 누르면 그 사람의 인물 기록을 펼치거나 접는다.
  if (action === 'book-person') {
    sfx.play('click');
    const nextPerson = !id || bookPerson === id ? null : id;
    if (nextPerson !== bookPerson) bookPersonLoreTab = 'profile';
    bookPerson = nextPerson;
    showBook();
    const rail = $('play-status-rail');
    const esc = id ? CSS.escape(id) : '';
    (rail?.querySelector('.cb-person') || (esc && rail?.querySelector(`.cb-mate[data-party-member="${esc}"]`)))?.scrollIntoView({block:'nearest'});
    ((esc && rail?.querySelector(`.cb-party-pill[data-id="${esc}"]`))
      || rail?.querySelector('.cb-dir-back')
      || (esc && rail?.querySelector(`.cb-mate-face[data-id="${esc}"]`))
      || (esc && rail?.querySelector(`.cb-mate-row-name[data-id="${esc}"]`)))?.focus({preventScroll:true});
    return;
  }
  if (action === 'book-person-lore') {
    sfx.play('click');
    bookPersonLoreTab = id || 'profile';
    showBook();
    $('play-status-rail')?.querySelector(`[data-act="book-person-lore"][data-id="${CSS.escape(bookPersonLoreTab)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'focus-job-rp') {
    sfx.play('click');
    const focusDraft = () => $('draft')?.focus({preventScroll:true});
    if (notebookOpen && !bookLeaving) closeBook(focusDraft);
    else if (playWindows.size) closePanel(focusDraft);
    else focusDraft();
    return;
  }
  if (action === 'open-job-tab') {
    if (bookLeaving) return;
    sfx.play('click');
    if (playWindows.size) closePanel();
    statusTab = 'job';
    if (document.documentElement.dataset.visualTheme === 'd3') {
      const wasOpen = notebookOpen;
      notebookOpen = true;
      showBook();
      if (!wasOpen) slideBookIn();
    } else {
      selectStatusTab($('play-status-rail'), 'job');
      showBook();
    }
    return;
  }
  if (action === 'd3-sheet-close') {
    if (bookLeaving) return;
    sfx.play('click');
    closeBook(() => (content.querySelector(`.d3-menu-page[data-id="${CSS.escape(statusTab)}"]`) || content.querySelector(`.scene-dock-btn[data-id="${CSS.escape(statusTab)}"]`))?.focus({preventScroll:true}));
    return;
  }
  if (action === 'd3-scenery') {
    sfx.play('click');
    const on = !document.documentElement.classList.contains('d3-scenery');
    document.documentElement.classList.toggle('d3-scenery', on);
    if (on) announce('풍경을 넓게 본다. 아무 곳이나 누르거나 Esc로 돌아온다.');
    return;
  }
  if (action === 'status-tab') {
    const rail = $('play-status-rail');
    if (renewalWindows() && rail?.classList.contains('climber-book')) {
      const nextTab = bookTab(id);
      if (nextTab !== bookTab(statusTab)) {
        sfx.play('click');
        if (nextTab === 'annex') beginResidence();
        statusTab = nextTab;
        showBook();
        if (nextTab === 'annex') archiveResidenceVisit();
        if (statusTab === 'mail') void syncMailIfNeeded();
        const activePage = rail.querySelector(`.cb-page[data-sb-page="${nextTab}"]`);
        if (activePage) motion.reveal(activePage);
      }
      return;
    }
    if (id !== statusTab && selectStatusTab(rail,id)) {
      sfx.play('click');
      if (id==='annex') beginResidence();
      statusTab = id;
      showBook();
      if (id==='annex') archiveResidenceVisit();
      if (statusTab === 'mail') void syncMailIfNeeded();
      const kicker = rail.querySelector('.d3-sheet-kicker');
      if (kicker) kicker.textContent = d3SheetKicker(id);
      motion.reveal(rail.querySelector(':is(.sb-page,.cb-page):not([hidden])'));
      motion.sync();
    }
    return;
  }
  if (action === 'mail-open-intent') {
    sfx.play('click');
    if (button.dataset.to) prepareMailCompose({to: button.dataset.to});
    else mailUI = {...mailUI, mode: 'read'};
    openBook('mail', button);
    return;
  }
  if (action === 'mail-box') {
    const nextBox = id === 'outbox' ? 'outbox' : 'inbox';
    sfx.play('click');
    mailUI = {...mailUI, box: nextBox, search: '', mode: 'read', selectedId: null, justUnsealedId: null, unsealedRibbonId: null};
    showMailPanel({resetListScroll: true});
    return;
  }
  if (action === 'mail-filter') {
    sfx.play('click');
    mailUI = {...mailUI, filter: id || 'all', mode: 'read', selectedId: null, justUnsealedId: null, unsealedRibbonId: null};
    showMailPanel({resetListScroll: true});
    return;
  }
  if (action === 'mail-search-clear') {
    sfx.play('click');
    mailUI = {...mailUI, search: ''};
    showMailPanel({resetListScroll: true});
    $('play-status-rail')?.querySelector('[data-mail-search]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'mail-select') {
    sfx.play('click');
    const clearFilter = button.dataset.clearFilter === '1';
    mailUI = {
      ...mailUI,
      box: button.dataset.box === 'outbox' ? 'outbox' : 'inbox',
      ...(clearFilter ? {filter: 'all', search: ''} : {}),
      mode: 'read',
      selectedId: id || null,
      mailError: null,
      justUnsealedId: null,
      unsealedRibbonId: null,
    };
    showMailPanel({resetListScroll: clearFilter});
    return;
  }
  if (action === 'mail-compose-open') {
    sfx.play('click');
    prepareMailCompose({to: button.dataset.to || null, replyTo: button.dataset.replyTo || null});
    showMailPanel();
    $('play-status-rail')?.querySelector('[data-mail-field="text"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'mail-compose-close') {
    sfx.play('click');
    mailUI = {...mailUI, mode: 'read'};
    showMailPanel();
    return;
  }
  if (action === 'mail-compose-group') {
    const group = id === 'special' ? 'special' : 'fixed';
    const recips = eligibleMailRecipients(state, {includeHand:true}).filter(r => r.toKind === group);
    const first = recips[0] || null;
    const apptPlaces = first?.toKind === 'fixed' ? eligibleAppointmentPlaces(state, first.id) : [];
    sfx.play('click');
    mailUI = {
      ...mailUI,
      compose: {
        ...mailUI.compose,
        group,
        to: first?.id || '',
        replyTo: null,
        hand: Boolean(first?.handOnly),
        express: false,
        useItem: group === 'fixed' ? mailUI.compose.useItem : false,
        useAppt: group === 'fixed' ? mailUI.compose.useAppt : false,
        useApology: group === 'fixed' ? mailUI.compose.useApology : false,
        apptPlace: apptPlaces[0]?.id || '',
      },
    };
    showMailPanel();
    return;
  }
  if (action === 'mail-paper-step') {
    const picker = button.closest('.cb-paper-picker').querySelector('select');
    const count = picker.options.length;
    picker.selectedIndex = (picker.selectedIndex + (id === 'left' ? -1 : 1) + count) % count;
    picker.dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  if (action === 'mail-compose-extra') {
    if (!['useItem', 'useAppt', 'useApology', 'noReply'].includes(id)) return;
    sfx.play('click');
    const nextVal = !mailUI.compose[id];
    const patch = {[id]: nextVal};
    if (id === 'useItem' && nextVal && !mailUI.compose.item) {
      const giftables = (fieldView(state).bag || []).filter(isGiftableMailItem);
      patch.item = giftables[0]?.id || '';
    }
    if (id === 'useAppt' && nextVal) {
      const placesList = eligibleAppointmentPlaces(state, mailUI.compose.to);
      const daysList = eligibleAppointmentDays(state);
      if (!placesList.some(p => p.id === mailUI.compose.apptPlace)) patch.apptPlace = placesList[0]?.id || '';
      if (!daysList.some(d => d.day === Number(mailUI.compose.apptDay))) patch.apptDay = daysList[0]?.day || 0;
    }
    mailUI = {...mailUI, compose: {...mailUI.compose, ...patch}};
    showMailPanel();
    return;
  }
  if (action === 'mail-compose-mode') {
    sfx.play('click');
    mailUI = {...mailUI, compose: {...mailUI.compose, express: id === 'express', hand: id === 'hand'}};
    showMailPanel();
    return;
  }
  if (action === 'mail-compose-submit') {
    await handleMailComposeSubmit();
    return;
  }
  if (action === 'mail-send-draft' || action === 'mail-hand-draft') {
    if (!id) return;
    const hand = action === 'mail-hand-draft';
    let sent = null;
    const ok = await update(next => { sent = dispatchDraftMail(next, id, mailItemResolver(next), {hand}); });
    if (ok && sent) {
      sfx.play('send');
      show();
      const message = sent.status === 'returned' ? `${sent.to}에게 건넨 편지가 반송됐습니다.`
        : `${sent.to}에게 보관해 둔 편지를 ${hand ? '손으로 전했습니다' : '부쳤습니다'}.`;
      showToast(hand ? '편지 전달' : '편지 부침', message);
      announce(message);
    }
    return;
  }
  if (action === 'mail-delete-draft') {
    if (!id) return;
    const ok = await update(next => { deleteDraftMail(next, id); });
    if (ok) {
      if (mailUI.selectedId === id) mailUI = {...mailUI, selectedId: null};
      sfx.play('click');
      show();
      showToast('보관 삭제', '부칠 편지 보관을 지웠습니다.');
    }
    return;
  }
  if (action === 'mail-unseal') {
    await handleMailUnseal(id, button.dataset.mode || 'model');
    return;
  }
  if (action === 'mail-cancel') {
    if (mailAbortController && !mailAbortController.signal.aborted) {
      sfx.play('click');
      mailAbortController.abort('cancel-letter');
    }
    return;
  }
  if (action === 'mail-keep') {
    if (!id || !playing() || state.pendingReply) return;
    let result = null;
    const ok = await update(next => { result = toggleMailKept(next, id); });
    if (ok && result) {
      sfx.play('click');
      show();
      pulseMailKeepStar($('play-status-rail'), id);
      const msg = result.kept ? `${result.from}의 편지를 간직함에 넣었습니다.` : `${result.from}의 편지를 간직함에서 뺐습니다.`;
      showToast('편지함', msg);
      announce(msg);
    }
    return;
  }
  if (action === 'mail-random-react') {
    const reaction = button.dataset.reaction;
    if (!id || !reaction || !playing() || state.pendingReply) return;
    let result = null;
    const ok = await update(next => { result = reactToRandomMail(next, id, reaction); });
    if (ok && result) {
      if (reaction === 'discard' && mailUI.selectedId === id) mailUI = {...mailUI, selectedId: null};
      sfx.play(reaction === 'discard' ? 'paper' : reaction === 'coupon' ? 'buy' : ['schedule', 'mapMark'].includes(reaction) ? 'ping' : ['return', 'reply', 'chainOn'].includes(reaction) ? 'send' : 'click');
      show();
      showToast('잡우편', result.message);
      announce(result.message);
    }
    return;
  }
  if (action === 'mail-random-read-all') {
    if (!playing() || state.pendingReply) return;
    const visibleIds = new Set(visibleInbox(state).map(m => m.id));
    let count = 0;
    const ok = await update(next => { count = openAllRandomMail(next, m => visibleIds.has(m.id)); });
    if (ok && count) {
      sfx.play('letterOpen');
      mailUI = {...mailUI, mode: 'read', selectedId: null, justUnsealedId: null, unsealedRibbonId: null};
      show();
      showToast('잡우편', `잡우편 ${count}통을 한꺼번에 읽었습니다.`);
      announce(`잡우편 ${count}통을 읽었어.`);
    }
    return;
  }
  if (action === 'mail-rewrite') {
    await handleMailRewrite(id, button);
    return;
  }
  if (action === 'mail-appt-reply') {
    if (!id) return;
    const accept = button.dataset.decision === 'confirmed';
    let appt = null;
    const ok = await update(next => { appt = respondToAppointment(next, id, accept); });
    if (ok && appt) {
      sfx.play('click');
      show();
      showToast(
        accept ? '약속 확정' : '약속 사양',
        accept ? `${appt.with}과(와)의 약속이 「알아둔 일정」에 올랐습니다.` : `${appt.with}의 약속 제안을 정중히 사양했습니다.`
      );
      announce(accept ? `${appt.with}과(와)의 약속을 수락했어.` : `${appt.with}의 약속을 사양했어.`);
    }
    return;
  }
  if (action === 'job-cand-pick') {
    const box = button.closest('.advance-box');
    if (box && id) {
      sfx.play('click');
      for (const chip of box.querySelectorAll('[data-act="job-cand-pick"]')) {
        chip.setAttribute('aria-pressed', String(chip.dataset.id === id));
      }
      for (const panel of box.querySelectorAll('[data-cand-panel]')) {
        panel.hidden = panel.dataset.candPanel !== id;
      }
    }
    return;
  }
  if (action === 'focus-objective') {
    const target = objectiveTargetRoom(state);
    if (Object.hasOwn(places, target) && await updateUI(ui => { ui.mapPick = target; ui.mapView = 'map'; })) {
      sfx.play('ping');
      if (sidebarMode()) renderRightHud();
      else openPanel('map', button);
      revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
      showToast('TARGET', `지도에서 [${placeName(target)}] 지점을 포커스했습니다.`);
    }
    return;
  }
  if (action === 'relation-filter') {
    const next = ['all', 'current', 'past'].includes(id) ? id : 'all';
    if (relationFilter === next) return;
    sfx.play('click');
    relationFilter = next;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector(`[data-act="relation-filter"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'relation-sort') {
    const next = id === 'recent' ? 'recent' : 'score';
    if (relationSort === next) return;
    sfx.play('click');
    relationSort = next;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector('[data-act="relation-sort"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'bag-category') {
    const next = id || 'all';
    if (bagCategory === next) return;
    sfx.play('click');
    bagCategory = next;
    bagItem = null;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector(`[data-act="bag-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'bag-item' || action === 'bag-item-close') {
    const next = action === 'bag-item' && id && bagItem !== id ? id : null;
    if (bagItem === next) return;
    sfx.play('click');
    bagItem = next;
    showPlay();
    motion.sync();
    if (action === 'bag-item' && id) {
      $('play-status-rail')?.querySelector(`[data-act="bag-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    return;
  }
  const fieldHost = button.closest('#window-field');
  if (fieldHost && action === 'field-tab') return changeFieldTab(id,fieldHost);
  if (fieldHost && (action === 'kit-shop' || action === 'kit-trade-mode')) return changeShopControl(action,id,fieldHost);
  if (fieldHost && action === 'kit-category') return changeFieldCategory(id,fieldHost);
  if (fieldHost && fieldTab==='bag' && ['kit-purpose-remove','kit-purpose-toggle','kit-inventory-sub','kit-inventory-direction','kit-inventory-filter-toggle','kit-inventory-layout','kit-inventory-reset'].includes(action)) {
    sfx.play('click');
    if (action==='kit-inventory-reset') {
      fieldInventory = {...freshInventoryOptions(),layout:fieldInventory.layout,direction:fieldInventory.direction,filterOpen:fieldInventory.filterOpen};
      fieldCategories.bag='all';fieldSearch.bag='';fieldUsableOnly=false;
    } else if (action==='kit-purpose-remove') {
      fieldInventory=inventoryControl(fieldInventory,'remove-purpose',id);
    } else if (action==='kit-purpose-toggle') {
      fieldInventory=inventoryControl(fieldInventory,'toggle-purpose',id);
    } else if (action==='kit-inventory-sub') {
      fieldInventory=inventoryControl(fieldInventory,'subcategory',id);
    } else if (action==='kit-inventory-direction') {
      fieldInventory=inventoryControl(fieldInventory,'direction',id);
    } else if (action==='kit-inventory-filter-toggle') {
      fieldInventory=inventoryControl(fieldInventory,'toggle-filter');
    } else {
      fieldInventory=inventoryControl(fieldInventory,'layout',id);
    }
    if (!['kit-inventory-filter-toggle','kit-inventory-layout','kit-inventory-direction'].includes(action)) fieldBagItem=null;
    renderInfoWindow('field',fieldHost);
    if (action==='kit-inventory-reset') { const input=fieldHost.querySelector('[data-kit-search]'); if(input) input.value=''; }
    const focusSel = action==='kit-inventory-layout' ? '[data-act="kit-inventory-layout"][aria-pressed="true"]'
      : action==='kit-inventory-filter-toggle' ? '[data-act="kit-inventory-filter-toggle"]'
      : action==='kit-inventory-direction' ? '[data-act="kit-inventory-direction"]'
      : action==='kit-purpose-toggle' ? `[data-act="kit-purpose-toggle"][data-id="${CSS.escape(id)}"]`
      : action==='kit-inventory-sub' ? `[data-act="kit-inventory-sub"][data-id="${CSS.escape(id)}"]`
      : '[data-kit-search]';
    fieldHost.querySelector(focusSel)?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-smith-mode') {
    fieldSmithMode = id === 'dismantle' ? 'dismantle' : 'repair';
    sfx.play('click');
    renderInfoWindow('field',fieldHost);
    fieldHost.querySelector(`[data-act="kit-smith-mode"][data-id="${fieldSmithMode}"]`)?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-jump-blacksmith') {
    fieldTab = 'shop'; fieldShopId = 'blacksmith'; fieldTradeMode = 'buy'; fieldSmithMode = 'repair';
    sfx.play('click');
    renderInfoWindow('field',fieldHost);
    fieldHost.querySelector('[data-act="kit-shop"][data-id="blacksmith"]')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-usable-only') {
    sfx.play('click');
    fieldUsableOnly = !fieldUsableOnly;
    fieldBagItem = null;
    renderInfoWindow('field', fieldHost);
    fieldHost.querySelector('[data-act="kit-usable-only"]')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-sort') {
    sfx.play('click');
    const order = fieldTab === 'shop' ? ['default','name','price'] : ['default','name','qty','price'];
    const cur = fieldSort[fieldTab] || 'default';
    fieldSort = {...fieldSort, [fieldTab]: order[(order.indexOf(cur) + 1) % order.length]};
    renderInfoWindow('field', fieldHost);
    fieldHost.querySelector('[data-act="kit-sort"]')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && (action === 'kit-item' || action === 'kit-item-close')) {
    return selectFieldBagItem(action === 'kit-item' ? id : null,fieldHost);
  }
  if (fieldHost && action === 'kit-shop-item') return selectFieldShopItem(id,fieldHost);
  if (fieldHost && (action === 'kit-fuse-add' || action === 'kit-fuse-remove' || action === 'kit-fuse-clear')) {
    // 합성대: 돌을 담고 빼는 것은 화면 상태만 바꾼다. 담을 수 없는 돌은 규칙이 걸러 낸다.
    const next = action === 'kit-fuse-clear' ? [] : action === 'kit-fuse-remove' ? fuseTray.filter((_,index) => index !== Number(id)) : [...fuseTray,id];
    fuseTray = stoneFuseView(state,next).trayIds;
    sfx.play('click');
    renderInfoWindow('field',fieldHost);
    fieldHost.querySelector(action === 'kit-fuse-add' ? `[data-act="kit-fuse-add"][data-id="${CSS.escape(id)}"]` : '.kit-fuse-go')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-dismantle-pick') {
    fieldSmithMode = 'dismantle';
    dismantlePick = id;
    sfx.play('click');
    renderInfoWindow('field',fieldHost);
    fieldHost.querySelector(`[data-act="kit-dismantle-pick"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action.startsWith('lab-')) {
    if (!playing()) return;
    if (action==='lab-kitchen') {
      kitchenUi={...kitchenUi,sub:'cook',pick:id,kind:'all',filter:'known',continent:'전체',qty:1};
      houseTab='kitchen';openPanel('house',button);sfx.play('click');return;
    }
    const y = yardUi || await ensureYardUi();
    if (!playing()) return;
    let patch={};
    if (action==='lab-bench') patch={bench:id};
    else if (action==='lab-mode') patch={mode:id};
    else if (action==='lab-filter') patch={filter:id,pick:null,page:0};
    else if (action==='lab-pick') patch={pick:id,qty:1,tier:null};
    else if (action==='lab-quantity') patch={qty:Number(id)};
    else if (action==='lab-tier') patch={tier:id};
    else if (action==='lab-page') patch={page:Math.max(0,Number(id)||0),pick:null};
    else if (action==='lab-recipe' || action==='lab-enhance' || action==='lab-fuse') {
      patch=y.laboratoryTarget(state,action==='lab-enhance' ? 'enhance' : action==='lab-fuse' ? 'fuse' : 'craft',id);
    } else if (action==='lab-fuse-add' || action==='lab-fuse-fill' || action==='lab-fuse-remove' || action==='lab-fuse-clear') {
      const cur=y.laboratorySelection({...laboratoryUi,bench:'other',mode:'fuse'}).tray || [];
      const next=action==='lab-fuse-clear' ? []
        : action==='lab-fuse-remove' ? cur.filter((_,index)=>index!==Number(id))
        : action==='lab-fuse-fill' ? [...cur,...Array(Math.max(0,STONE_FUSE_COUNT-cur.length)).fill(id)]
        : [...cur,id];
      patch={bench:'other',mode:'fuse',tray:stoneFuseView(state,next,{source:'lab'}).trayIds};
    }
    laboratoryUi=y.changeLaboratorySelection(laboratoryUi,patch);
    houseTab='lab';
    const host=playWindows.get('house');
    if (host && !['lab-open','lab-enhance','lab-fuse'].includes(action)) renderInfoWindow('house',host);
    else openPanel('house',button);
    sfx.play('click');
    return;
  }
  if (action === 'custom-stats-toggle') {
    const host = button.closest('[data-custom-stats-host]');
    const body = host?.querySelector('.bag-custom-stats__body');
    if (!host || !body) return;
    const nextOpen = body.hidden;
    body.hidden = !nextOpen;
    host.classList.toggle('is-open', nextOpen);
    button.setAttribute('aria-expanded', String(nextOpen));
    button.setAttribute('aria-pressed', String(nextOpen));
    const label = nextOpen ? '닫기' : (button.dataset.closedLabel || '능력치 설정');
    const labelEl = button.querySelector('.ds-btn__label');
    if (labelEl) labelEl.textContent = label;
    else button.textContent = label;
    sfx.play('click');
    return;
  }
  if (action === 'field-action') return transactField(button);
  if (action === 'patron-scene') {
    if (!canAct()) return;
    let sceneInfo = null;
    const ok = await update(next => {
      sceneInfo = startPatronageScene(next, button.dataset.person || id, button.dataset.kind || null);
    });
    if (!ok || !sceneInfo) return;
    sfx.play('click');
    show();
    const runPatron = () => { void chooseScene('act', sceneInfo.declaration, state.turn); };
    if (notebookOpen && !bookLeaving) closeBook(runPatron);
    else if (playWindows.size) closePanel(runPatron);
    else runPatron();
    return;
  }
  if (['guild-tab','guild-pick','guild-qty','guild-lounge-sub','guild-sub','guild-board-filter','guild-training-sub','guild-training-spot','guild-press-sub','guild-radar-filter','guild-radar-page','guild-codex-role','guild-codex-page','guild-person-pick','guild-person-jump','guild-photo-select'].includes(action)) {
    let runDummyNow = false;
    if (action === 'guild-tab') {
      const allowed = ['lounge','board','training','press','ledger','gazette','gazette-write'];
      guildTab = allowed.includes(id) ? id : 'lounge';
      if (['ledger','gazette','gazette-write'].includes(guildTab)) guildUi = {...guildUi, pressSub:guildTab};
    } else if (action === 'guild-pick') {
      guildPick = id; guildQuantity = null;
    } else if (action === 'guild-qty') {
      guildQuantity = Number.isSafeInteger(Number(id)) && Number(id) >= 1 ? Number(id) : null;
    } else if (action === 'guild-lounge-sub' || action === 'guild-sub') {
      if (button.dataset.tab === 'lounge') guildTab = 'lounge';
      guildUi = {...guildUi, loungeSub:['party','radar','studio'].includes(id) ? id : 'party'};
    } else if (action === 'guild-board-filter') {
      guildTab = 'board';
      guildUi = {...guildUi, boardSub:['all','expedition','daily','purchase'].includes(id) ? id : 'all'};
      guildPick = null; guildQuantity = null;
    } else if (action === 'guild-training-sub') {
      guildTab = 'training';
      guildUi = {...guildUi, trainingSub:['sim','growth','codex'].includes(id) ? id : 'sim'};
    } else if (action === 'guild-training-spot') {
      runDummyNow = guildTab === 'training' && guildUi.trainingSub === 'sim';
      guildTab = 'training';
      guildUi = {...guildUi, trainingSub:'sim'};
    } else if (action === 'guild-press-sub') {
      guildTab = 'press';
      guildUi = {...guildUi, pressSub:['ledger','gazette','gazette-write','chronicle'].includes(id) ? id : 'ledger'};
    } else if (action === 'guild-radar-filter') {
      guildUi = {...guildUi, radarFilter:['all','here','train','invite'].includes(id) ? id : 'all', radarPage:0};
    } else if (action === 'guild-radar-page') {
      const nextPage = button.dataset.radarPageIndex != null
        ? Number(button.dataset.radarPageIndex)
        : (guildUi.radarPage || 0) + Number(button.dataset.radarPageStep || 0);
      guildUi = {...guildUi, radarPage:Math.max(0, nextPage | 0)};
    } else if (action === 'guild-codex-role') {
      guildUi = {...guildUi, codexRole:id || 'all', codexPage:0};
    } else if (action === 'guild-codex-page') {
      const nextPage = button.dataset.codexPageIndex != null
        ? Number(button.dataset.codexPageIndex)
        : (guildUi.codexPage || 0) + Number(button.dataset.codexPageStep || 0);
      guildUi = {...guildUi, codexPage:Math.max(0, nextPage | 0)};
    } else if (action === 'guild-person-pick') {
      guildUi = {...guildUi, selectedWho:id || '__player__'};
    } else if (action === 'guild-person-jump') {
      guildTab = 'lounge';
      guildUi = {...guildUi, loungeSub:'party', selectedWho:id || '__player__'};
    } else if (action === 'guild-photo-select') {
      guildUi = {...guildUi, photoActorIdx:Math.max(0, Number(id) | 0)};
    }
    sfx.play('click');
    const host = playWindows.get('guild');
    if (host) {
      renderInfoWindow('guild',host);
      if (runDummyNow && state) {
        const g = guildUiMod || await ensureGuildUi();
        const sim = g.simulateGuildDummyRound(state);
        g.triggerGuildDummyDemo(document, sim);
        showToast('훈련장 모의전', `1라운드 예상 합산 화력 ${sim.totalDamage}${sim.activeCombos.length ? ` · 합동 「${sim.activeCombos[0].name}」 발동` : ''}`);
      }
      const qtyLabel = action === 'guild-qty' ? button.getAttribute('aria-label') : '';
      if (action === 'guild-tab' || action === 'guild-pick' || action === 'guild-qty') {
        host.querySelector(action === 'guild-tab' ? `[data-act="guild-tab"][data-id="${CSS.escape(id)}"]`
          : action === 'guild-pick' ? `[data-act="guild-pick"][data-id="${CSS.escape(id)}"]`
            : `[data-act="guild-qty"][aria-label="${CSS.escape(qtyLabel)}"]:not(:disabled), [data-act="guild-qty"]:not(:disabled)`)?.focus({preventScroll:true});
      }
    }
    return;
  }
  if (action === 'guild-open-wardrobe') {
    sfx.play('click');
    houseTab = 'wardrobe';
    wardrobeUi = {...wardrobeUi, sub:'mirror', zone:'guild', who:id && id !== '__player__' ? id : '', look:null, npcLook:undefined};
    openPanel('house', button);
    const hHost = playWindows.get('house');
    if (hHost) renderInfoWindow('house', hHost);
    return;
  }
  if (action === 'guild-open-mail') {
    sfx.play('click');
    const base = freshMailUI();
    mailUI = {...base, mode:'compose', compose:{...base.compose, group:'fixed', to:id || ''}};
    statusTab = 'mail';
    notebookOpen = true;
    show();
    return;
  }
  if (['guild-lookbook-save','guild-lookbook-apply','guild-lookbook-clear','guild-uniform-reset'].includes(action)) {
    const idx = Number(id) || 0;
    const host = playWindows.get('guild');
    const rawName = host?.querySelector(`[data-guild-input="lookbook-name-${idx}"]`)?.value || '';
    const maxSlots = activeGuildPropIds(state).has('mannequin-rack') ? WARDROBE_LOOKBOOK_MAX : guildMeritView(state).rank.lookbooks;
    let line = '';
    const ok = await update(next => {
      if (action === 'guild-lookbook-save') line = recordLookbook(next, idx, {name:rawName, maxSlots});
      else if (action === 'guild-lookbook-apply') line = applyUniformLookbook(next, idx, {maxSlots});
      else if (action === 'guild-lookbook-clear') line = clearLookbook(next, idx, maxSlots);
      else line = clearPartyUniform(next);
    });
    show();
    if (ok && line) showToast('길드 휴게실', line);
    sfx.play('click');
    return;
  }
  if (action === 'guild-dummy-demo') {
    const g = guildUiMod || await ensureGuildUi();
    const sim = g.simulateGuildDummyRound(state);
    g.triggerGuildDummyDemo(document, sim);
    sfx.play('click');
    showToast('훈련장 모의전', `1라운드 예상 합산 화력 ${sim.totalDamage}${sim.activeCombos.length ? ` · 합동 「${sim.activeCombos[0].name}」 발동` : ''}`);
    return;
  }
  if (['guild-photo-add','guild-photo-remove','guild-photo-export','guild-frame-commit'].includes(action)) {
    const photo = structuredClone(ensureGuildPhotoState());
    const host = playWindows.get('guild');
    const titleField = host?.querySelector('input[data-guild-photo-field="title"]');
    if (titleField) photo.title = String(titleField.value || '');
    if (action === 'guild-photo-add') {
      if (photo.actors.length < 5) photo.actors.push({who:'', x:276, y:244, dir:0, anim:'idle', frame:0});
      guildUi = {...guildUi, photo, photoActorIdx:Math.max(0, photo.actors.length - 1)};
      sfx.play('click');
      if (host) renderInfoWindow('guild', host);
      return;
    }
    if (action === 'guild-photo-remove') {
      const idx = Number(id) | 0;
      if (photo.actors.length > 1 && idx >= 0 && idx < photo.actors.length) photo.actors.splice(idx, 1);
      const nextIdx = Math.max(0, Math.min(photo.actors.length - 1, guildUi.photoActorIdx || 0));
      guildUi = {...guildUi, photo, photoActorIdx:nextIdx};
      sfx.play('click');
      if (host) renderInfoWindow('guild', host);
      return;
    }
    guildUi = {...guildUi, photo};
    if (action === 'guild-photo-export') {
      sfx.play('click');
      try {
        const g = guildUiMod || await ensureGuildUi();
        await g.exportGuildSnapshotPng(document, state, photo);
        showToast('길드 사진관', '552×336 도트 스냅샷 이미지를 저장했습니다.');
      } catch (err) {
        notice(err?.message || '스냅샷 저장에 실패했습니다.');
      }
      return;
    }
    if (action === 'guild-frame-commit') {
      let line = '';
      const slot = Number(photo.slot || 0);
      const ok = await update(next => {
        line = performFieldAction(next, {type:'guild-frame-save', id:String(slot), expectedRevision:next.field.revision, form:photo});
      });
      show();
      if (ok && line) showToast('길드 사진관', line);
      sfx.play('click');
      return;
    }
  }
  if (action === 'cat-more' || action === 'ranch-more' || action === 'yard-zone') {
    if (action === 'cat-more') catMore = catMore === id ? null : id;
    else if (action === 'ranch-more') ranchMore = ranchMore === id ? null : id;
    else yardZone = id;
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'wd-upload') {
    // 머리 · 뒷머리 시트 올리기: 감춰 둔 파일 칸을 연다(기본 파일 인풋은 화면에 내보이지 않는다).
    // 감춰 둔 파일 칸을 연다(머리 · 뒷머리 · 내 옷 · 통짜 그림). 카드에서 눌러도 같은 칸을 쓴다.
    const key = ['head','backhair','body','full'].includes(id) ? id : 'head';
    button.closest('.wd-root')?.querySelector(`input[data-wd-sheet="${key}"]`)?.click();
    return;
  }
  if (action === 'wd-zoom' || action === 'wd-spin' || action === 'wd-reset' || action === 'wd-full-pick' || action === 'wd-npc-own') {
    // 거울 보기(배율 · 자동 회전 · 처음으로) · 보관함 칸 고르기 · 거울 앞에 설 사람 고르기. 게임 상태는 바꾸지 않는다.
    if (action === 'wd-zoom') wardrobeUi = {...wardrobeUi, zoom:wardrobeUi.zoom === 2 ? 3 : wardrobeUi.zoom === 3 ? 4 : 2};
    else if (action === 'wd-spin') wardrobeUi = {...wardrobeUi, spin:!wardrobeUi.spin};
    else if (action === 'wd-reset') wardrobeUi = {...wardrobeUi, dir:0, anim:'idle', zoom:4, spin:false};
    else if (action === 'wd-npc-own') wardrobeUi = {...wardrobeUi, npcLook:null, scope:'set'};
    else wardrobeUi = {...wardrobeUi, profile:true, fullPick:Math.max(0, Number(id) || 0)};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'wd-zone') {
    // 차림을 정할 곳(그 외 · 안채 · 뒤뜰 · 길드) 바꾸기. 거울은 그곳에서 지금 입는 차림부터 비춘다.
    wardrobeUi = {...wardrobeUi, zone:id === 'house' || id === 'yard' || id === 'guild' ? id : 'other', look:null, npcLook:undefined, profile:undefined, fullPick:undefined};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'wd-zone-clear') {
    // 그곳에 따로 정한 차림을 지우고 「그 외」를 따른다.
    const y = yardUi || await ensureYardUi();
    const who = y.wardrobeWho(state,wardrobeUi), zone = y.wardrobeZone(state,wardrobeUi);
    let line = '';
    const ok = await update(next => { line = who ? clearNpcZone(next,who,zone) : clearZone(next,zone); });
    if (ok) wardrobeUi = {...wardrobeUi, look:null, npcLook:undefined, profile:undefined, fullPick:undefined};
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play('click');
    return;
  }
  if (action === 'wd-full-wear' || action === 'wd-full-remove') {
    // 통짜 그림 보관함: 그 그림으로 다니기 · 칸 비우기.
    const index = Number(id) || 0;
    let line = '';
    const y = yardUi || await ensureYardUi();
    const zone = y.wardrobeZone(state,wardrobeUi);
    const ok = await update(next => { line = action === 'wd-full-remove' ? removeFullSheet(next,index) : zone !== 'other' ? wearZoneFull(next,zone,index) : wearFullSheet(next,index); });
    if (ok && action === 'wd-full-remove') wardrobeUi = {...wardrobeUi, fullPick:undefined, profile:fullSheets(state).length ? wardrobeUi.profile : false};
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play('click');
    return;
  }
  if (['wd-dir','wd-anim','wd-set','wd-piece','wd-piece-set','wd-scope','wd-swatch','wd-hatoff','wd-dye-reset','wd-sheet-clear','wd-own','wd-copy','wd-profile'].includes(action)) {
    // 의상실 거울 · 옷장. 거울의 차림은 화면 상태라 게임 상태를 바꾸지 않는다.
    // 고정 인물을 거울 앞에 세웠으면 고른 차림은 내 것(look)이 아니라 그 인물 것(npcLook)으로 간다.
    const y = yardUi || await ensureYardUi();
    const who = y.wardrobeWho(state,wardrobeUi), mine = wardrobeUi.look;
    const look = y.wardrobeLookFrom(state,wardrobeUi);
    const whole = outfit => normalizeLook({...look, own:false, copy:'', top:outfit, bottom:outfit, hat:outfit, dye:{hat:null,top:null,bottom:null}});
    // 방향 · 동작 말고 무엇이든 고르면 거울은 프로필 그림에서 고른 차림으로 넘어간다.
    if (action === 'wd-profile') wardrobeUi = {...wardrobeUi, profile:true, scope:'set'};
    else if (action !== 'wd-dir' && action !== 'wd-anim') wardrobeUi = {...wardrobeUi, profile:false};
    if (action === 'wd-profile') { /* 위에서 처리 */ }
    else if (action === 'wd-own') wardrobeUi = {...wardrobeUi, scope:'set', look:normalizeLook({...look, own:true, copy:''})};
    else if (action === 'wd-copy') { if (!who) wardrobeUi = {...wardrobeUi, scope:'set', look:normalizeLook({...look, own:false, copy:String(id || '')})}; }   // 본뜬 옷은 내가 입는 옷이다
    else if (action === 'wd-dir') wardrobeUi = {...wardrobeUi, spin:false, dir:((Number(id) || 0) % 8 + 8) % 8};
    else if (action === 'wd-anim') wardrobeUi = {...wardrobeUi, anim:['idle','walk','act'].includes(id) ? id : 'idle'};
    else if (action === 'wd-scope') wardrobeUi = {...wardrobeUi, scope:['set','hat','top','bottom'].includes(id) ? id : 'set'};
    else if (action === 'wd-set') wardrobeUi = {...wardrobeUi, look:whole(id)};
    else if (action === 'wd-piece-set') wardrobeUi = {...wardrobeUi, sub:'mirror', scope:'set', look:whole(id)};
    else if (action === 'wd-piece') {
      // 카드 한 장: 「한 벌」이면 전부, 부위를 골랐으면 그 부위만 바꾼다. 바뀐 부위의 물들인 색은 원래 색으로 돌린다.
      const scope = ['hat','top','bottom'].includes(wardrobeUi.scope) ? wardrobeUi.scope : 'set';
      // 내 옷을 입은 채 상의 · 하의를 고르면 내 옷을 벗고 도감 옷으로 넘어간다. 모자는 내 옷 위에도 쓴다.
      wardrobeUi = {...wardrobeUi, look:scope === 'set' ? whole(id) : normalizeLook({...look, own:scope === 'hat' ? look.own : false, copy:scope === 'hat' ? look.copy : '', [scope]:id || null, dye:{...look.dye, [scope]:null}})};
    }
    else if (action === 'wd-swatch') {
      const [part,color] = String(id || '').split('|');
      if (['hat','top','bottom'].includes(part) && /^#[0-9a-f]{6}$/u.test(color || '')) wardrobeUi = {...wardrobeUi, look:normalizeLook({...look, dye:{...look.dye, [part]:color}})};
    }
    else if (action === 'wd-hatoff') wardrobeUi = {...wardrobeUi, look:normalizeLook({...look, hatOff:!look.hatOff})};
    else if (action === 'wd-dye-reset') wardrobeUi = {...wardrobeUi, look:normalizeLook({...look, dye:{...look.dye, [id]:null}})};
    else if (id === 'body') wardrobeUi = {...wardrobeUi, look:normalizeLook({...look, body:'', own:false})};
    else wardrobeUi = {...wardrobeUi, look:normalizeLook({...look, [id === 'backhair' ? 'backhair' : 'head']:''})};
    if (who && wardrobeUi.look !== mine) wardrobeUi = {...wardrobeUi, npcLook:wardrobeUi.look, look:mine};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'wd-bg') {
    // 거울 배경 바꾸기. 보기 설정일 뿐 게임 상태는 바꾸지 않는다.
    wardrobeUi = {...wardrobeUi, bg:String(id || '')};
    try { localStorage.setItem(WARDROBE_BG_KEY,wardrobeUi.bg); } catch { /* 기억 못 해도 이번 화면에서는 바뀐다. */ }
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (['wd-sub','wd-mannequin','wd-crew-pick','wd-sew-pick','wd-sew-filter'].includes(action)) {
    // 의상실 갈피 · 마네킹 · 동료 · 도감 고르기. 게임 상태는 바꾸지 않는다.
    if (action === 'wd-sub') wardrobeUi = {...wardrobeUi, sub:['mirror','mannequin','crew','sew'].includes(id) ? id : 'mirror'};
    else if (action === 'wd-mannequin') wardrobeUi = {...wardrobeUi, sub:'mannequin', mannequin:Math.max(0, Math.min(4, Number(id) || 0))};
    else if (action === 'wd-crew-pick') wardrobeUi = {...wardrobeUi, sub:'crew', crewPick:String(id || '')};
    else if (action === 'wd-sew-pick') wardrobeUi = {...wardrobeUi, sub:'sew', sewPick:String(id || ''), sewFilter:'all'};
    else wardrobeUi = {...wardrobeUi, sewFilter:['all','owned','todo'].includes(id) ? id : 'all'};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'wd-title' || action === 'wd-pattern') {
    let line = '';
    const ok = await update(next => { line = action === 'wd-pattern' ? buyPattern(next,id) : wearWardrobeTitle(next); });
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play(ok ? 'questAccept' : 'click');
    return;
  }
  if (action === 'wd-sew-start' || action === 'wd-sew-claim' || action === 'wd-sew-cancel') {
    // 재봉 작업대. 턴은 쓰지 않고 뒤뜰 시계로 시간이 흐른다.
    let line = '';
    const ok = await update(next => { line = action === 'wd-sew-start' ? startSewing(next,id) : action === 'wd-sew-claim' ? claimSewing(next) : cancelSewing(next); });
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play(ok && action !== 'wd-sew-cancel' ? 'buy' : 'click');
    return;
  }
  if (action === 'wd-mq-record' || action === 'wd-mq-record-look' || action === 'wd-mq-apply' || action === 'wd-mq-apply-reclaim' || action === 'wd-mq-clear' || action === 'wd-mq-unlook' || action === 'wd-crew-reclaim') {
    // 마네킹 · 동료 장비. 턴과 게임 시간을 쓰지 않는다. 장비는 id만 오가므로 수량은 그대로다.
    const index = Number(id) || 0;
    let line = '';
    const ok = await update(next => {
      if (action === 'wd-mq-record') line = recordMannequin(next,index);
      else if (action === 'wd-mq-record-look') line = recordMannequin(next,index,{withLook:true});
      else if (action === 'wd-mq-apply') line = applyMannequin(next,index);
      else if (action === 'wd-mq-apply-reclaim') line = applyMannequin(next,index,{reclaim:true});
      else if (action === 'wd-mq-clear') line = clearMannequin(next,index);
      else if (action === 'wd-mq-unlook') line = clearMannequinLook(next,index);
      else line = reclaimIdleCompanionGear(next);
    });
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play(ok && (action === 'wd-mq-apply' || action === 'wd-mq-apply-reclaim') ? 'buy' : 'click');
    return;
  }
  if (action === 'wd-wear' || action === 'wd-off' || action === 'wd-npc-off') {
    // 거울의 차림을 입거나 벗는다(고정 인물을 세웠으면 그 인물에게 입히거나 원래 옷으로 돌린다). 턴과 게임 시간을 쓰지 않는다.
    const y = yardUi || await ensureYardUi();
    const look = y.wardrobeLookFrom(state,wardrobeUi);
    const who = y.wardrobeWho(state,wardrobeUi);
    const zone = y.wardrobeZone(state,wardrobeUi);      // 안채 · 뒤뜰이면 그곳의 차림만 바꾼다(나와 동거인)
    const own = who && (action === 'wd-npc-off' || y.npcOwnView(state,wardrobeUi,who));
    let line = '';
    const ok = await update(next => {
      if (zone !== 'other') line = who ? dressNpcZone(next,who,zone,own ? null : look) : wearZoneLook(next,zone,look);
      else line = who ? (own ? undressNpc(next,who) : dressNpc(next,who,look))
        : action === 'wd-wear' ? wearLook(next,look) : takeOffLook(next);
    });
    if (ok && who) wardrobeUi = {...wardrobeUi, npcLook:undefined};
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play('click');
    return;
  }
  if (action === 'kitchen-sub' || action === 'kitchen-map' || action === 'kitchen-kind' || action === 'kitchen-filter' || action === 'kitchen-pick' || action === 'kitchen-qty' || action === 'kitchen-table' || action === 'kitchen-cont') {
    // 주방 화면에서 고르는 것들. 게임 상태는 바꾸지 않는다.
    if (action === 'kitchen-sub') kitchenUi = {...kitchenUi, sub:['cook','table','pantry'].includes(id) ? id : 'cook'};
    else if (action === 'kitchen-map') kitchenUi = {...kitchenUi, sub:id === 'counter' ? 'pantry' : id === 'table' ? 'table' : 'cook'};
    else if (action === 'kitchen-kind') kitchenUi = {...kitchenUi, kind:id || 'all', pick:null};
    else if (action === 'kitchen-filter') kitchenUi = {...kitchenUi, filter:['ready','known','learn'].includes(id) ? id : 'known', pick:null};
    else if (action === 'kitchen-cont') kitchenUi = {...kitchenUi, continent:id || '전체', kind:'all', pick:null};
    else if (action === 'kitchen-pick') kitchenUi = {...kitchenUi, pick:id, qty:kitchenUi.pick === id ? kitchenUi.qty : 1};
    else if (action === 'kitchen-qty') kitchenUi = {...kitchenUi, qty:Math.max(1, Math.min(kitchenMaxServings(state), (kitchenUi.qty || 1) + (Number(id) || 0)))};
    else kitchenUi = {...kitchenUi, tablePick:id};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'yard-sub') {
    gardenSub = ['helpers','upgrades'].includes(id) ? id : 'seeds';
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'cat-sub') {
    catSub = ['decor','duties','codex'].includes(id) ? id : 'family';
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'ranch-pet' || action === 'ranch-select' || action === 'ranch-facility') {
    // 가축은 쓰다듬거나 고르고, 시설 탭은 지도와 그곳의 가축을 함께 바꾼다.
    if (action === 'ranch-pet') yardUi?.reactRanchActor(button);
    if (action === 'ranch-facility') {
      ranchFacility = ['coop','coop2','barn','barn2','stable'].includes(id) ? id : 'coop';
      ranchSelected = null;
      ranchMore = null;
    }
    else {
      if (ranchSelected !== (id || null)) ranchMore = null;
      ranchSelected = id || null;
    }
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'ranch-sub' || action === 'ranch-codex-sp' || action === 'ranch-pet-toggle') {
    if (action === 'ranch-sub') ranchSub = ['process','ship','codex'].includes(id) ? id : 'crew';
    else if (action === 'ranch-codex-sp') ranchCodex = id || 'chicken';
    else if (action === 'ranch-pet-toggle') {
      ranchPicked = ranchPicked.includes(id) ? ranchPicked.filter(x=>x!==id) : [...ranchPicked, id].slice(-4);
    }
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'gate-sub' || ['gate-pick-guest','gate-pick-tea','gate-pick-trace','gate-pick-note','gate-pick-reply','gate-pick-greeting'].includes(action)) {
    if (action === 'gate-sub') gateUi = {...gateUi, sub:['now','tea','people'].includes(id) ? id : 'now'};
    else if (action === 'gate-pick-guest') gateUi = {...gateUi, sub:'now', pick:{kind:'guest', id}};
    else if (action === 'gate-pick-tea') gateUi = {...gateUi, sub:'now', pick:{kind:'tea', id}};
    else if (action === 'gate-pick-trace') gateUi = {...gateUi, sub:'now', pick:{kind:'trace', id:'traces'}};
    else gateUi = {...gateUi, sub:'now', pick:{kind:action.slice('gate-pick-'.length), id}};
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) {
      const body = host.querySelector('.tool-body');
      const scroll = body.scrollTop;
      renderInfoWindow('cat',host);
      if (action !== 'gate-sub' && showPorchDetail(host)) {
        const context = button.closest('.gate-quick-guests') ? '.gate-quick-guests' : null;
        porchReturn.set(host,{action,id,scroll,context});
        host.querySelector('.yard-gate')?.setAttribute('data-gate-return','');
      }
    }
    return;
  }
  if (action === 'gate-back-to-selection') {
    const host = playWindows.get('cat');
    const origin = porchReturn.get(host);
    if (!origin) return;
    porchReturn.delete(host);
    const body = host.querySelector('.tool-body');
    const controls = body.querySelectorAll('[data-act]:not(:disabled)');
    const matches = [...controls].filter(el=>
      el.dataset.act===origin.action && (el.dataset.id || '')===origin.id && el.getClientRects().length);
    const opener = origin.context ? matches.find(el=>el.closest(origin.context)) || matches[0] : matches[0];
    body.scrollTop = origin.scroll;
    (opener || host.querySelector('[data-act="yard-tab"][data-id="gate"]'))?.focus({preventScroll:true});
    body.querySelector('.yard-gate')?.removeAttribute('data-gate-return');
    return;
  }
  if (action === 'gate-focus-cork') {
    sfx.play('click');
    const host = playWindows.get('cat');
    host?.querySelector('#gate-cork')?.scrollIntoView?.({behavior:'smooth', block:'center'});
    return;
  }
  if (['gate-visit','gate-talk','gate-special-talk','gate-reply-greeting'].includes(action)) {
    if (!canAct()) return;
    const selected = gateUi.pick;
    const {choice='',visit:visitKey,revision} = button.dataset;
    const commands = {
      'gate-visit':next=>startPorchVisit(next,id,choice,visitKey),
      'gate-talk':next=>startPorchTeaTalk(next,id,choice,visitKey),
      'gate-special-talk':next=>startPorchSpecialTalk(next,{person:id,choice,visitKey,expectedRevision:Number(revision)}),
      'gate-reply-greeting':next=>replyPorchGreeting(next,id,choice,visitKey),
    };
    button.disabled = true;
    const ok = await update(next => { commands[action](next); });
    button.disabled = false;
    if (!ok) return;
    sfx.play('click');
    show();
    if (selected === gateUi.pick && action !== 'gate-reply-greeting') showPorchDetail(playWindows.get('cat'), {focus:true});
    return;
  }
  if (action==='annex-diary-reroll') return rerollResidenceDiary(button);
  if (action==='annex-diary-local') { diaryWriter.cancel(); return; }
  if (action?.startsWith('annex-') && changeResidenceView(annexUi,button)) {
    sfx.play('click');
    showBook();
    if (action==='annex-edit') $('room-reply')?.focus();
    if (action==='annex-entry') {
      const page=$('play-status-rail').querySelector('.paper');
      page?.querySelector('.letter-body')?.scrollTo(0,0);
      if (matchMedia('(max-width:670px)').matches) page?.scrollIntoView({block:'start'});
    }
    if (action==='annex-album-filter') $('play-status-rail').querySelector('.scroll-list')?.scrollTo(0,0);
    return;
  }
  if (action==='annex-reply') {
    const input=$('room-reply'), text=input?.value;
    if (!text?.trim()) {input?.setCustomValidity('답장을 한 줄 남겨 줘.');input?.reportValidity();return;}
    const target=diaryTarget(button), session=annexUi, key=diaryDraftKey(target.partner,target.day);
    button.disabled=true;
    const ok=await update(next=>withDerivedCache(()=>saveAnnexDiaryReply(next,text,target)));
    if (ok && session.drafts.get(key)===text) session.drafts.delete(key);
    if (session!==annexUi) return;
    button.disabled=false;
    if (ok) {
      sfx.play('paper');
      if (notebookOpen && statusTab==='annex') showBook();
    }
    return;
  }


  if (action === 'annex-ai-voice') {
    if (annexUi.aiBusy || annexUi.writing || !state) return;
    const session=annexUi, wanted=button.closest('.residence-diary')?.dataset.person;
    if (modelClient.status.phase === 'connecting') await refreshModelSettings();
    if (session!==annexUi || session.aiBusy || !button.isConnected) return;
    const resolved = resolveLetterModelSelection(state);
    if (!resolved.ready || resolved.fallbackOnly) {
      const msg = resolved.fallbackOnly
        ? '게임 설정의 「서신 받을 모델」이 기본 서술로 되어 있어. 연결된 모델을 고르면 AI 대화를 받을 수 있어.'
        : '서신 모델이 연결되어 있지 않아. 게임 설정에서 모델·API 키를 확인해 줘.';
      showToast(annexRoomLabel(state), msg);
      return;
    }
    let req = null;
    try { req = withDerivedCache(()=>prepareAnnexAiVoiceRequest(state,annexVisitPets(state))); } catch (err) {
      showToast(annexRoomLabel(state), err?.message || '오늘의 대화를 준비하지 못했어.');
      return;
    }
    if (req.partnerName!==wanted) return;
    session.aiBusy=true;
    showBook();
    sfx.play('click');
    const slotBefore = state.id;
    try {
      const result = await modelClient.letter({
        system: req.system,
        prompt: req.prompt,
        useGuide: false,
        ...(req.extendedMemory ? {extendedMemory: true} : {}),
        ...(resolved.effort ? {effort: resolved.effort} : {}),
        ...(resolved.targetProvider ? {targetProvider: resolved.targetProvider, targetModel: resolved.targetModel} : {}),
      }, {context: {turn: state.turn, playerName: state.player?.name || ''}});
      if (state?.id !== slotBefore || session!==annexUi || req.day!==adventureDay(state.clock) || withDerivedCache(()=>annexViewData(state).companion?.name)!==wanted) return;
      const parsed = parseAnnexVoiceResponse(result.text, {partnerName: req.partnerName});
      if (!parsed.ok) throw new Error(parsed.reason || 'AI 대화 형식을 해석하지 못했어.');
      const modelLabel = [result.provider, result.model].filter(Boolean).join('/');
      const ok = await update(next => withDerivedCache(()=>saveAnnexAiVoice(next,parsed.voice,{model:modelLabel,partner:wanted,day:req.day})));
      if (ok && session===annexUi) {
        session.talkText=null;session.talkIdx=0;
        sfx.play('questAccept');
        showToast(annexRoomLabel(state),wanted+'의 오늘 대화를 받아 두었어.');
      }
    } catch (err) {
      if (session===annexUi && err?.code!=='cancelled') showToast(annexRoomLabel(state),err?.message || 'AI 대화를 불러오지 못했어.');
    } finally {
      session.aiBusy=false;
      if (session===annexUi && notebookOpen && statusTab==='annex') showBook();
    }
    return;
  }
  if (['annex-talk','annex-pet','annex-bgm'].includes(action)) {
    annexUi.speaker=button.closest('.residence-diary')?.dataset.person||'';
    if (action === 'annex-talk') {
      const view = withDerivedCache(()=>annexViewData(state,annexVisitPets(state)));
      const lines = view.talkLines || [];
      const idx = lines.length ? (annexUi.talkIdx % lines.length) : 0;
      const line = lines[idx] || view.quote;
      annexUi.talkText=line;annexUi.talkIdx=idx+1;
      sfx.play('click');
    } else if (action === 'annex-pet') {
      const petId = button.dataset.petId || '';
      const pet = animalEntry(state, petId);
      const isDog = pet?.species === 'dog';
      const petName = pet ? catDisplayName(state,petId) : '반려동물';
      annexUi.talkText=josa(petName,'이','가')+(isDog ? ' 꼬리를 살랑이며 손을 핥았다.' : ' 방석 위에서 기분 좋게 골골거렸다.');
      sfx.play(isDog ? 'bark' : 'meow');
    } else if (action === 'annex-bgm') {
      const title = nextMusicTrack();
      const msg = title ? `♪ 축음기 태엽을 감았다 — ${title}` : '♪ 축음기 태엽을 감아 새 선율을 틀었다.';
      annexUi.talkText=msg;annexUi.modal='';
      sfx.play('click');
      showToast(annexRoomLabel(state), msg);
    }
    const host=$('play-status-rail');
    if (host) {
      showBook();
      if (action === 'annex-pet') {
        const petEl = [...host.querySelectorAll('.annex-pet')].find(el=>el.dataset.petId===button.dataset.petId);
        if (petEl) {
          petEl.querySelector('.cat-nest-heart')?.remove();
          const heart = document.createElement('span');
          heart.className = 'cat-nest-heart';
          heart.setAttribute('aria-hidden', 'true');
          heart.textContent = '♥';
          petEl.appendChild(heart);
          setTimeout(() => heart.remove(), 950);
        }
      }
    }
    return;
  }
  if (action === 'annex-scene') {
    if (!canAct() || roomScenePending || bookLeaving) return;
    roomScenePending=true;
    const slot=state.id,turn=state.turn;
    let visit=null;
    const ok=await update(next=>{visit=withDerivedCache(()=>startAnnexScene(next));});
    if (!ok || !visit) {roomScenePending=false;return;}
    sfx.play('click');
    closeBook(async ()=>{
      try {
        if (state?.id===slot && state.turn===turn) await chooseScene('act',visit.declaration,turn);
      } finally {roomScenePending=false;}
    });
    return;
  }
  if (action === 'annex-memo') {
    const input = button.closest('[data-annex-memo-form]')?.querySelector('[name="annex-memo"]');
    const text = input?.value ?? '';
    let msg = '';
    if (!text.trim()) { input?.focus();return; }
    const owner=button.closest('.residence-diary').dataset.person;
    const ok = await update(next => { msg = withDerivedCache(()=>addAnnexMemo(next,text)).message; });
    if (ok) {
      annexUi.memos.delete(owner);
      annexUi.albumFilter='내 메모';
      if (input) input.value = '';
      show();
      if (msg) showToast(annexRoomLabel(state), msg);
    }
    sfx.play('click');
    return;
  }
  if ((action==='house-tab'||action==='yard-tab') && id==='annex') {
    openResidence(button);
    return;
  }
  if (action === 'house-tab') {
    houseTab = !yardOpen(state) || id==='lab' ? 'lab' : id==='wardrobe' ? 'wardrobe' : 'kitchen';
    if (houseTab === 'wardrobe') wardrobeUi = {...wardrobeUi, look:null, profile:undefined, fullPick:undefined, npcLook:undefined};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (action === 'cat-select' || action === 'cat-tab' || action === 'yard-tab' || action === 'yard-plot') {
    const mapRetap = action === 'cat-select' && button.hasAttribute('data-nest-cat') && catSelected === id;
    if (mapRetap) {
      const dog = animalEntry(state,id)?.species === 'dog';
      const check = petCareActionState(state,id,'pet');
      if (check.ok && playing()) {
        let note = '';
        const ok = await update(next => {
          const r = performPetCare(next,id,'pet');
          if (!r.ok) throw new Error(r.reason);
          note = r.note;
        });
        if (ok) {
          show();
          if (note) showToast(dog ? '강아지 방' : '고양이 방', note);
        }
      }
      sfx.play(dog ? 'bark' : 'meow');
      yardUi?.flashNestPetHeart(playWindows.get('cat'), id);
      return;
    }
    catMore = null;
    ranchMore = null;
    if (action === 'cat-select') catSelected = id;
    else if (action === 'cat-tab') catTab = ['all','collection'].includes(id) ? id : 'owned';
    else if (action === 'yard-tab') {
      const allowed = ['cats','dogs','garden','ranch','gate'];
      const nextTab = allowed.includes(id) ? id : 'cats';
      if ((nextTab === 'cats' || nextTab === 'dogs') && nextTab !== yardTab) yardUi?.resetPetRoomPreview(nextTab === 'dogs' ? 'dog' : 'cat');
      if (nextTab === 'ranch' && yardTab !== 'ranch') {
        ranchFacility = 'coop';
        ranchSelected = null;
        ranchMore = null;
        void settleShippingIfDue();
      }
      if (nextTab === 'gate') void settleGateIfDue();
      yardTab = nextTab;
    }
    else {
      yardPlot = Number(id) || 0;
      // 빈 칸을 고르면 바로 심을 수 있게 씨앗 주머니를 앞에 둔다.
      if (button.dataset.tone === 'empty' || /빈 칸/u.test(button.getAttribute('aria-label') || '')) gardenSub = 'seeds';
    }
    const knownAnimal = action === 'cat-select' && !button.classList.contains('is-unknown');
    const voice = knownAnimal ? (animalEntry(state,id)?.species === 'dog' ? 'bark' : 'meow')
      : action === 'yard-tab' && id === 'cats' ? 'meow' : action === 'yard-tab' && id === 'dogs' ? 'bark' : 'click';
    sfx.play(voice);
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'ranch-rename') {
    const name = button.closest('form')?.querySelector('[name="ranch-name"]')?.value ?? '';
    let message = '';
    const ok = await update(next => {
      const result = renameLivestock(next,id,name);
      if (!result.ok) throw new Error(result.reason);
      message = result.message;
    });
    if (ok) {
      ranchSelected = id;
      ranchMore = null;
      show();
      showToast('목장',message || '가축의 이름을 바꿨어.');
    }
    sfx.play('click');
    return;
  }
  const yardChange = {
    'yard-plant':next=>{const msg=plantSeed(next,Number(id),button.dataset.seed);const nextEmpty=next.tower?.yard?.plots?.findIndex(p=>!p.seed);if (nextEmpty>=0) yardPlot=nextEmpty;return msg;},
    'yard-water':next=>waterPlot(next,Number(id)),
    'yard-compost':next=>compostPlot(next,Number(id),button.dataset.kind || 'auto'),
    'yard-apiary':next=>harvestApiary(next),
    'yard-upgrade-buy':next=>buyYardUpgrade(next,id),
    'kitchen-pantry-town':next=>togglePantrySubTown(next,id),
    'kitchen-pantry-deliver':next=>deliverPantrySub(next),
    'yard-harvest':next=>harvestPlot(next,Number(id)),
    'yard-water-all':next=>waterAll(next),
    'yard-harvest-all':next=>harvestAll(next),
    'yard-fetch':next=>claimFetch(next),
    'yard-research':next=>startResearch(next,id),
    'kitchen-cook':next=>cookDish(next,id,Number(button.dataset.count) || 1),
    'kitchen-take':next=>takeOutDish(next,Number(id)),
    'kitchen-take-all':next=>takeOutAll(next),
    'kitchen-cancel':next=>cancelCook(next,Number(id)),
    'kitchen-buy':next=>buyPantry(next,id,qtyActionValue(button) || Number(button.dataset.count) || 1),
    'kitchen-buy-missing':next=>buyMissingPantry(next,id,Number(button.dataset.count) || 1),
    'kitchen-stove':next=>addStove(next),
    'kitchen-book':next=>buyCookbook(next,id),
    'yard-research-cancel':next=>cancelResearch(next,id,button.dataset.project),
    'cat-feed-nest':next=>{const result=feedNestCat(next,id);if (!result.ok) throw new Error(result.reason);return result.note;},
    'cat-feed-all':next=>{const result=feedAllNestCats(next,id);if (!result.ok) throw new Error(result.reason);return result.note;},
    'cat-nest-play':next=>{const result=nestPlay(next);if (!result.ok) throw new Error(result.reason);return result.note;},
    'cat-care':next=>{const result=performPetCare(next,id,button.dataset.kind || 'pet');if (!result.ok) throw new Error(result.reason);return result.note;},
    'pet-room-prop':next=>{const result=togglePetRoomProp(next,id);if (!result.ok) throw new Error(result.reason);return result.note;},
    'pet-room-theme':next=>{const sp=button.dataset.species || (yardTab === 'dogs' ? 'dog' : 'cat');const part=button.dataset.part === 'accent' ? 'accent' : 'wallpaper';const result=setPetRoomTheme(next,sp,{[part]:id});if (!result.ok) throw new Error(result.reason);return result.note;},
    'ranch-upgrade':next=>{const r=upgradeFacility(next,id);if (!r.ok) throw new Error(r.reason);return r.message;},
    'ranch-buy-hay':next=>{const qty=qtyActionValue(button) || Number(button.dataset.count) || 5;const r=buyHay(next,qty);if (!r.ok) throw new Error(r.reason);return '목장 건초·모이 '+r.count+'개를 샀다.';},
    'ranch-adopt':next=>{const r=adoptLivestock(next,button.dataset.species,id);if (!r.ok) throw new Error(r.reason);ranchSelected=r.animal.uid;ranchMore=null;ranchFacility=(RANCH_SPECIES[r.animal.species]?.facility || 'coop')+(r.animal.house===2 ? '2' : '');return '목장에 들임 · '+r.animal.name;},
    'ranch-feed':next=>{const r=feedLivestock(next,id);if (!r.ok) throw new Error(r.reason);return '먹이를 나눠 줬다.';},
    'ranch-feed-all':next=>{const r=feedAllLivestock(next);if (!r.ok) throw new Error(r.reason);return '가축 '+r.fed+'마리에게 먹이를 줬다.';},
    'ranch-harvest':next=>{const r=harvestLivestock(next,id);if (!r.ok) throw new Error(r.reason);return r.batches>1 ? '쌓인 생산품 '+r.batches+'번분을 거뒀다.' : '생산품을 거뒀다.';},
    'ranch-harvest-all':next=>{const r=harvestAllLivestock(next);if (!r.ok) throw new Error(r.reason);return '가축 '+r.count+'마리의 생산품을 거뒀다.';},
    'ranch-tack':next=>{const r=equipHorseTack(next,id,button.dataset.kind);if (!r.ok) throw new Error(r.reason);return '마구를 장착했다.';},
    'ranch-select-mount':next=>{
      const mountUid=button.hasAttribute('data-ranch-mount-clear') ? null : id;
      const r=selectRanchMount(next,mountUid,button.dataset.rider);
      if (!r.ok) throw new Error(r.reason);
      ranchSelected=id;
      return r.message;
    },
    'ranch-incubate':next=>{const r=startIncubation(next);if (!r.ok) throw new Error(r.reason);return '부화기에 공룡·용 알을 넣었다.';},
    'ranch-incubate-claim':next=>{const r=claimIncubation(next);if (!r.ok) throw new Error(r.reason);ranchSelected=r.animal.uid;ranchFacility=r.animal.house===2 ? 'coop2' : 'coop';return '부화한 새 식구를 맞이했다 · '+r.animal.name;},
    'ranch-process':next=>{const cnt=button.dataset.count==='all' ? 'all' : (button.dataset.count ? Number(button.dataset.count) : 1);const r=processRanchRecipe(next,id,cnt);if (!r.ok) throw new Error(r.reason);return '목장 가공품 '+r.count+'개를 만들었다.';},
    'ranch-age-start':next=>{const r=startRanchAging(next,id);if (!r.ok) throw new Error(r.reason);return r.message;},
    'ranch-age-claim':next=>{const r=claimRanchAging(next,id);if (!r.ok) throw new Error(r.reason);return r.message;},
    'ranch-age-claim-all':next=>{const r=claimAllRanchAging(next);if (!r.ok) throw new Error(r.reason);return r.message;},
    'ranch-duty-add':next=>{const r=assignDutyPet(next,id,button.dataset.pet);if (!r.ok) throw new Error(r.reason);return '목장 당번을 배치했다.';},
    'ranch-duty-remove':next=>{const r=removeDutyPet(next,id);if (!r.ok) throw new Error(r.reason);return '목장 당번을 해제했다.';},
    'ranch-exp-start':next=>{const r=startExpedition(next,id,(button.dataset.pets || '').split(',').filter(Boolean));if (!r.ok) throw new Error(r.reason);return '파견대가 출발했다.';},
    'ranch-exp-claim':next=>{const r=claimExpedition(next,id);if (!r.ok) throw new Error(r.reason);return r.message;},
    'ranch-move':next=>{const r=moveLivestock(next,id);if (!r.ok) throw new Error(r.reason);ranchSelected=id;ranchMore=null;ranchFacility=ranchFacility.replace(/2$/u,'')+(r.house===2 ? '2' : '');return r.message;},
    'ranch-sell':next=>{const r=sellLivestock(next,id);if (!r.ok) throw new Error(r.reason);ranchSelected=null;ranchMore=null;return r.message;},
    'ranch-breed':next=>{const r=startBreeding(next,id,button.dataset.mate);if (!r.ok) throw new Error(r.reason);ranchMore=null;return r.message;},
    'ranch-ship':next=>{const r=shipRanchItem(next,id,button.dataset.count ? Number(button.dataset.count) : null);if (!r.ok) throw new Error(r.reason);return '납품 상자에 '+r.count+'개를 넣었다 · 수거 때 동화 '+r.coins+'닢';},
    'ranch-ship-all':next=>{const r=shipAllRanchItems(next);if (!r.ok) throw new Error(r.reason);return '납품 상자에 목장 물건 '+r.count+'개를 넣었다 · 수거 때 동화 '+r.coins+'닢';},
    'ranch-unship':next=>{const r=unshipRanchItem(next,id);if (!r.ok) throw new Error(r.reason);return '납품 상자에서 '+r.count+'개를 도로 꺼냈다.';},
    'ranch-breed-claim':next=>{const r=claimBreeding(next,id);if (!r.ok) throw new Error(r.reason);ranchSelected=r.animal.uid;ranchFacility=id+(r.animal.house===2 ? '2' : '');return r.message;},
    'gate-special':next=>performPorchSpecial(next,{person:id,kind:button.dataset.kind,choice:button.dataset.choice || '',visitKey:button.dataset.visit,expectedRevision:Number(button.dataset.revision)}).message,
    'gate-put':next=>putGateItem(next,id,button.dataset.item).message,
    'gate-take':next=>takeGateItem(next,id).message,
    'gate-dismiss':next=>{const r=dismissGateReply(next,id);gateUi={...gateUi,pick:null};return r.message || '';},
    'gate-tea':next=>{
      const field=button.closest('[data-gate-qty-row]')?.querySelector('.ds-stepper__input, select[data-gate-qty]');
      const slot=button.dataset.slot===undefined ? null : Number(button.dataset.slot);
      return setPorchTea(next,id || null,slot,field ? Number(field.value) : 1).message;
    },
    'gate-prop':next=>setPorchProp(next,id || null).message,
    'gate-share':next=>sharePorchTea(next,id,Number(button.dataset.slot)).message,
    'gate-favor':next=>doPorchFavor(next,id,button.dataset.choice || '').message,
    'gate-clear-traces':next=>{const r=clearPorchTraces(next);gateUi={...gateUi,pick:null};return r.message || '';},
    'annex-time':next=>setAnnexTimeOverride(next,id).message,
    'annex-theme':next=>setAnnexTheme(next,id).message,
    'annex-place':next=>placeAnnexProp(next,id,button.dataset.prop || null).message,
    'annex-routine':next=>doAnnexRoutine(next,id,button.closest('.residence-diary')?.querySelector('.annex-pet')?.dataset.petId).message,
    'annex-note':next=>claimAnnexNote(next,diaryTarget(button)).message,
    'annex-milestone':next=>claimAnnexMilestone(next,id).message,
    'annex-feast':next=>celebrateAnnexFeast(next).message,
  }[action];
  if (yardChange) {
    let line = '';
    let shipped = null;
    const ok = await update(next => {
      // 목장 · 뒤뜰 일을 하는 김에, 시각이 지난 납품 상자와 평상 쪽지함을 먼저 정산한다.
      if (action.startsWith('ranch-') && action !== 'ranch-unship') shipped = settleRanchShipping(next);
      if (action !== 'gate-take' && !action.startsWith('annex-')) settleGateNotes(next);
      line = (action.startsWith('annex-') ? withDerivedCache(()=>yardChange(next)) : yardChange(next)) || '';
    });
    // 저장만으로는 창이 다시 그려지지 않는다. 바뀐 뒤뜰을 바로 보인다.
    if (ok && ['annex-routine','annex-feast','annex-time','annex-note'].includes(action)) {
      annexUi.modal='';annexUi.talkText=null;annexUi.talkIdx=0;
    }
    if (ok) show();
    if (ok && action === 'ranch-select-mount') {
      playWindows.get('cat')?.querySelector(`[data-act="ranch-select"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      announce(line);
    }
    const dogAct = action === 'cat-feed-nest' || action === 'cat-care' ? animalEntry(state,id)?.species === 'dog'
      : action === 'cat-feed-all' ? id === 'dog'
      : action === 'pet-room-prop' ? String(id).startsWith('dog-')
      : action === 'pet-room-theme' ? (button.dataset.species === 'dog' || yardTab === 'dogs')
      : action === 'cat-nest-play' && animalEntry(state,state?.tower?.cats?.active?.id)?.species === 'dog';
    if (ok && action === 'cat-care') yardUi?.flashNestPetHeart(playWindows.get('cat'), id);
    if (ok && line) {
      if (action.startsWith('gate-')) announce(line);
      else showToast(action.startsWith('cat-') || action.startsWith('pet-room-') ? (dogAct ? '강아지 방' : '고양이 방') : action.startsWith('annex-') ? annexRoomLabel(state) : action.startsWith('kitchen-') ? '주방' : action.startsWith('yard-research') ? '연구실' : '뒤뜰', line);
    }
    if (ok && shipped) showToast('납품 상자', '수거꾼이 '+shipped.count+'개를 가져갔다 · 동화 '+shipped.coins+'닢');
    sfx.play(action.startsWith('cat-') ? (dogAct ? 'bark' : 'meow') : (ok && action === 'ranch-buy-hay') || action === 'pet-room-prop' || action === 'yard-craft' || action === 'yard-upgrade-buy' || action === 'kitchen-pantry-deliver' || action === 'annex-note' ? 'buy' : action === 'yard-research' || action === 'annex-milestone' || action === 'annex-feast' ? 'questAccept' : 'click');
    return;
  }
  if (action === 'cat-home') {
    await sendCompanionHome();
    return;
  }
  if (action === 'cat-take') {
    if (!playing()) return;
    const dog = animalEntry(state,id)?.species === 'dog';
    let note = '';
    const ok = await update(next => {
      const result = takeCompanion(next,id);
      if (!result.ok) throw new Error(result.reason);
      note = result.note;
    });
    if (ok) { show(); showToast(dog ? '강아지 방' : '고양이 방', note); }
    sfx.play(ok ? (dog ? 'bark' : 'meow') : 'click');
    return;
  }
  if (['cat-rehome','cat-reclaim','cat-breed-start','cat-breed-cancel','cat-birth-keep','cat-birth-rehome'].includes(action)) {
    const form = button.closest('form');
    const value = name => form?.querySelector(`[name="${name}"]`)?.value ?? '';
    const recipient = {kind:value('recipient-kind'),name:value('recipient-name')};
    const parents = [value('parent-a'),value('parent-b')];
    let result;
    const ok = await update(next => {
      result = action === 'cat-rehome' ? rehomeAnimal(next,id,recipient)
        : action === 'cat-reclaim' ? reclaimAnimal(next,id)
        : action === 'cat-breed-start' ? startAnimalBreeding(next,...parents)
        : action === 'cat-breed-cancel' ? cancelAnimalBreeding(next)
        : claimAnimalBirth(next,action === 'cat-birth-rehome' ? recipient : null);
      if (!result?.ok) throw new Error(result?.reason || '동물 가족 기록을 다시 확인해 줘.');
    });
    if (ok) {
      catMore = null;
    ranchMore = null;
      if (['cat-rehome','cat-birth-rehome'].includes(action)) catTab = 'collection';
      else if (['cat-reclaim','cat-birth-keep'].includes(action)) catTab = 'owned';
      if (['cat-rehome','cat-reclaim','cat-birth-keep','cat-birth-rehome'].includes(action)) catSelected = result.id || id;
      const animal = catSelected && animalEntry(state,catSelected);
      if (animal) yardTab = animal.species === 'dog' ? 'dogs' : 'cats';
      show();
      showToast('동물 가족',result.note || '가족 기록을 갱신했어.');
    }
    sfx.play('click');
    return;
  }
  if (action === 'cat-release') {
    const name = catDisplayName(state,id);
    const ok = await update(next => {
      if (!releaseCat(next,id)) throw new Error('데려온 고양이만 놓아줄 수 있어.');
    });
    if (ok) {
      catMore = null;
    ranchMore = null;
      show();
      showToast('고양이 방','놓아줌 · '+name+' · 원래 살던 곳으로 돌아갔다');
    }
    sfx.play('click');
    return;
  }
  if (action === 'cat-rename') {
    const input = button.closest('form')?.querySelector('input[name="cat-name"]');
    const name = input?.value ?? '';
    const ok = await update(next => {
      const result = renameCat(next,id,name);
      if (!result.ok) throw new Error(result.reason);
    });
    if (ok) {
      catMore = null;
    ranchMore = null;
      show();
      showToast('고양이 방','새 이름 · '+name.trim());
    }
    sfx.play(ok ? (animalEntry(state,id)?.species === 'dog' ? 'bark' : 'meow') : 'click');
    return;
  }
  if (action === 'news-rp') {
    const turn = Number(button.dataset.turn);
    if (!playing() || state.turn !== turn || state.pendingReply) return;
    const view = worldEventsView(state);
    const card = [...view.accepted, ...view.foreseen, ...view.open].find(row => row.id === id);
    const words = worldEventRpDeclaration(state, card, button.dataset.mode || 'enter');
    if (words) {
      sfx.play('click');
      return chooseScene('act', words, turn);
    }
    return;
  }
  if (action === 'discover-city') {
    // 간식 사기와 같이 놀기 · 쉬기 · 달래기는 턴을 넘기지 않고 그 자리에서 끝낸다(모델도 부르지 않는다).
    if (isInstantCatAction(id)) {
      if (!playing() || state.turn !== Number(button.dataset.turn)) return;
      const dog = /-cat-buy-jerky$/u.test(id) || animalEntry(state,state?.tower?.cats?.active?.id)?.species === 'dog' && !/-cat-buy$/u.test(id);
      const count = qtyActionValue(button) || (button.dataset.count ? Number(button.dataset.count) : null);
      let line = '';
      const ok = await update(next => { line = performInstantCatAction(next,id,count); });
      if (ok) { show(); showToast(dog ? '강아지 방' : '고양이 방', line); }
      sfx.play(ok ? (/-cat-buy/u.test(id) ? 'buy' : dog ? 'bark' : 'meow') : 'click');
      return;
    }
    // 고양이를 데려가거나 둥지에 맡기거나 처음 데려올 때 운다.
    const animalAct = /-cat-(?:take-|adopt-|treat-|watch-|ally-)(.+)$/u.exec(id || '')?.[1];
    const voiceOf = animalId => animalEntry(state,animalId)?.species === 'dog' ? 'bark' : 'meow';
    if (animalAct) sfx.play(voiceOf(animalAct));
    else if (/-cat-(?:leave|feed)$/u.test(id || '')) sfx.play(voiceOf(state?.tower?.cats?.active?.id));
    if (typeof id === 'string' && id.startsWith('voyage:')) {
      const turn = Number(button.dataset.turn), slot = state?.id, from = state?.place;
      if (!playing() || state.turn !== turn) return;
      const parts = id.split(':');
      const quote = findVoyageRoute(state, parts[2] || parts[1]);
      if (quote && !quote.blocked) {
        const confirmed = await confirmSceneTravel(button, quote.toName, {state, voyage: quote});
        if (!confirmed || state?.id !== slot || state.place !== from || state.turn !== turn) return;
      }
    }
    return chooseScene('discover',id,Number(button.dataset.turn));
  }
  if (action === 'move') {
    const turn=Number(button.dataset.turn), slot=state?.id, from=state?.place;
    if (!canMove(id) || state.turn!==turn) return;
    const room=button.dataset.room==='1' ? roomTripTarget(state,places[id]?.towerFloor) : null;
    const npcRoom=button.dataset.npcRoom==='1' ? npcRoomTripTarget(state,places[id]?.towerFloor) : null;
    const district=button.dataset.district ? districtTripTarget(state,button.dataset.district) : null;
    const voyage=(!room && !npcRoom && !district) ? findVoyageRoute(state,id) : null;
    const confirmed=await confirmSceneTravel(
      button,
      room ? placeName(id)+' 곁방 · '+room.name : npcRoom ? placeName(id)+' · '+npcRoom.title : district ? placeName(id)+' · '+district.name : placeName(id),
      voyage ? {state, voyage} : undefined,
    );
    if (confirmed && state?.id===slot && state.place===from) {
      mapRoomPick=null;
      mapNpcRoomPick=null;
      mapDistrictPick=null;
      return chooseScene('move',id,turn,{room:Boolean(room),npcRoom:Boolean(npcRoom),...(district ? {district:district.id} : {})});
    }
    return;
  }
  if (action === 'inspect') return chooseScene(action,id,Number(button.dataset.turn));
  if (action === 'choose' && (id === '0' || id === '1')) {
    const words = getComposerChoices(state)[Number(id)];
    if (words) chooseScene('act',words,Number(button.dataset.turn));
    return;
  }
  if (action === 'show-place' && Object.hasOwn(places,id)) {
    if (await updateUI(ui => {ui.mapPick = id; ui.mapView = 'map';})) {
      sfx.play('ping');
      if (sidebarMode()) {
        const focusMap = () => {
          renderRightHud();
          revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
          showToast('MAP', `지도에서 [${placeName(id)}] 구역을 선택했습니다.`);
        };
        if (dialog.open) closePanel(focusMap);
        else focusMap();
      } else {
        openPanel('map',button);
        revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
      }
    }
    return;
  }
  if (action === 'edit-log') return startLogEdit(id, button.dataset.surface, Number(button.dataset.paragraphIndex));
  if (action === 'delete-log') return removeLogEntry(button);
  if (action === 'delete-turn-answer') return removeTurnAnswer(button);
  if (action === 'request-turn-rewind') return requestTurnRewind(button);
  if (action === 'confirm-turn-rewind') return confirmTurnRewind(button);
  if (action === 'cancel-turn-rewind') return cancelTurnRewind();
  if (action === 'cancel-log-edit') return cancelLogEdit();
  if (action === 'cancel-ai') {
    if (activeReplyKind) {
      sfx.play('click');
      // 보내려던 행동의 요청이면 멈춘 뒤 그 행동을 지운다.
      if (state.pendingReply && activeReplyKind !== 'save') userCancelledReply = state.pendingReply.id;
      modelClient.cancelGeneration('user-cancel');
      announce('진행 중인 장면 생성 요청을 중단했어.');
    }
    return;
  }
  if (action === 'discard-pending') {
    sfx.play('click');
    return void discardPendingTurn();
  }
  if (action === 'connect-ai') {sfx.play('click'); return refreshModelSettings();}
  if (action === 'regenerate-scene' || action === 'retry-ai') {
    return void requestRegeneration(button,{regenerate:action==='regenerate-scene' || !state.pendingReply});
  }
  if (action === 'finish-practice' && !switching) return void fetchSceneReply({basic:true});
});
document.addEventListener('keydown',event => {
  const editForm = event.target?.closest?.('.log-edit-form');
  if (!editForm || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    cancelLogEdit();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) editForm.requestSubmit();
  }
},true);
document.addEventListener(ACCENT_THEME_EVENT, syncDisplayPrefsUI);
document.addEventListener('change',event => {
  const sortControl=event.target.closest?.('[data-kit-sort]');
  if (sortControl) {
    const fieldHost=sortControl.closest('#window-field');
    if (fieldHost) {
      fieldSort={...fieldSort,[fieldTab]:sortControl.value || 'default'};
      renderInfoWindow('field',fieldHost);
      fieldHost.querySelector('[data-kit-sort]')?.focus({preventScroll:true});
    }
    return;
  }
  const control=event.target.closest?.('[data-inventory-control]');
  const fieldHost=control?.closest('#window-field');
  if (!fieldHost || fieldTab!=='bag') return;
  const key=control.dataset.inventoryControl,value=control.value;
  if (key==='sort') fieldSort={...fieldSort,bag:value};
  fieldInventory=inventoryControl(fieldInventory,key,value);
  fieldBagItem=null;
  renderInfoWindow('field',fieldHost);
  fieldHost.querySelector(`[data-inventory-control="${key}"]`)?.focus({preventScroll:true});
});
document.addEventListener('input',event => {
  if (event.target.matches?.('[data-accent-custom]')) pickCustomAccent(event.target, false);
  if (event.target.id === 'draft') { rememberDraft(event.target); updateSendButton(); growDraft(event.target); syncMailDraftIntentUI(); syncComposerBadges(); }
  if (event.target.matches?.('[data-mail-search]') && !event.isComposing) {
    const val = event.target.value;
    const pos = event.target.selectionStart ?? val.length;
    mailUI = {...mailUI, search: val};
    showMailPanel({resetListScroll: true});
    const nextInput = $('play-status-rail')?.querySelector('[data-mail-search]');
    if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
  }
  if (event.target.matches?.('[data-mail-field="text"]')) {
    mailUI = {...mailUI, compose: {...mailUI.compose, text: event.target.value}};
    // Replacing a textarea before compositionend cancels an in-progress
    // Korean syllable, especially when its length crosses the send boundary.
    if (!event.isComposing && mailBodyComposing !== event.target) syncMailCharCountUI(event.target);
  }
  if (event.target.matches?.('[data-lab-search]') && !event.isComposing) {
    if (!yardUi) return;
    const val=event.target.value,pos=event.target.selectionStart ?? val.length;
    laboratoryUi=yardUi.changeLaboratorySelection(laboratoryUi,{search:val,pick:null,page:0});
    const host=playWindows.get('house');
    if (host) {
      renderInfoWindow('house',host);
      const input=host.querySelector('[data-lab-search]');
      if (input) {input.focus({preventScroll:true});try {input.setSelectionRange(pos,pos);} catch {}}
    }
  }
  if (event.target.matches?.('[data-kit-search]') && !event.isComposing) {
    const fieldHost = event.target.closest('#window-field');
    if (fieldHost && (fieldTab === 'bag' || fieldTab === 'shop')) {
      const val = event.target.value;
      const pos = event.target.selectionStart ?? val.length;
      fieldSearch = {...fieldSearch, [fieldTab]: val};
      if (fieldTab==='bag') fieldBagItem=null;
      renderInfoWindow('field', fieldHost);
      const nextInput = fieldHost.querySelector('[data-kit-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
    }
  }
  if (event.target.matches?.('[data-map-search]') && !event.isComposing) {
    const val = event.target.value;
    const pos = event.target.selectionStart ?? val.length;
    mapSearch = val;
    const inModal = dialog.open && activePanel === 'map';
    if ((renewalWindows() && wideMap()) || mapUI().mapView !== 'list') scheduleMapSearch(event.target);
    if (!(renewalWindows() && wideMap()) && mapUI().mapView === 'list') {
      if (inModal) renderPanel(peek);
      else renderRightHud();
      const host = inModal ? peek : $('play-tool');
      const nextInput = host?.querySelector('[data-map-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
    }
  }
  if (event.target.matches?.('[data-guild-radar-search]') && !event.isComposing) {
    const val = event.target.value;
    const pos = event.target.selectionStart ?? val.length;
    guildUi = {...guildUi, radarQuery: val, radarPage: 0};
    const host = playWindows.get('guild');
    if (host) {
      renderInfoWindow('guild', host);
      const nextInput = host.querySelector('[data-guild-radar-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
    }
  }
  if (event.target.matches?.('input[data-guild-photo-field="title"]')) {
    const photo = structuredClone(ensureGuildPhotoState());
    photo.title = String(event.target.value || '');
    guildUi = {...guildUi, photo};
  }
  if (event.target.matches?.('input[data-guild-photo-actor][data-prop="x"], input[data-guild-photo-actor][data-prop="y"]')) {
    const field = event.target;
    const idx = Number(field.dataset.guildPhotoActor) | 0;
    const prop = field.dataset.prop;
    const photo = structuredClone(ensureGuildPhotoState());
    if (photo.actors[idx] && (prop === 'x' || prop === 'y')) {
      const num = Number(field.value);
      if (Number.isFinite(num)) {
        const clamped = prop === 'x' ? Math.max(40, Math.min(512, Math.round(num))) : Math.max(132, Math.min(308, Math.round(num)));
        photo.actors[idx][prop] = clamped;
        guildUi = {...guildUi, photo};
        const studio = field.closest('[data-guild-photo-studio]');
        const actorNode = studio?.querySelector(`[data-photo-actor-node="${idx}"]`);
        if (actorNode) {
          actorNode.style.left = `${(photo.actors[idx].x || 276) - 48}px`;
          actorNode.style.top = `${(photo.actors[idx].y || 224) - 80}px`;
          actorNode.style.zIndex = String(photo.actors[idx].y || 224);
        }
      }
    }
  }
  if (event.target.matches?.('[data-sfx-volume]')) {
    sfx.setVolume(Number(event.target.value) / 100);
    syncSfxUI();
  }
});
// 접힘 상태는 다시 그려도 유지한다(toggle은 거품이 없어 capture로 받는다).
document.addEventListener('toggle', event => {
  if (event.target?.matches?.('[data-d3-act-fold]') && state) setActionsOpen(event.target.open, state.turn);
  if (event.target?.matches?.('[data-guild-rescue-fold]') && state) setRescueActionsOpen(event.target.open, state);
  if (event.target?.matches?.('[data-guild-expedition-fold]') && state) setExpeditionActionsOpen(event.target.open, state);
}, true);
document.addEventListener('change',async event => {
  if (event.target.matches?.('[data-lookbook-rename]')) {
    const field = event.target;
    if (!state || effectiveGuildContext(state).readOnly) return;
    const idx = Number(field.dataset.lookbookRename);
    if (!Number.isInteger(idx) || idx < 0) return;
    const maxSlots = activeGuildPropIds(state).has('mannequin-rack') ? WARDROBE_LOOKBOOK_MAX : guildMeritView(state).rank.lookbooks;
    let line = '';
    const ok = await update(next => {
      line = renameLookbook(next, idx, field.value, maxSlots);
    });
    if (ok && line) showToast('길드 휴게실', line);
    return;
  }
  if (event.target.matches?.('[data-guild-photo-field],[data-guild-photo-actor]')) {
    const field = event.target;
    const photo = structuredClone(ensureGuildPhotoState());
    if (field.matches('[data-guild-photo-field]')) {
      const key = field.dataset.guildPhotoField;
      if (key === 'slot') photo.slot = Number(field.value) | 0;
      else photo[key] = String(field.value || '');
    } else {
      const idx = Number(field.dataset.guildPhotoActor) | 0;
      const prop = field.dataset.prop;
      if (photo.actors[idx] && prop) {
        if (prop === 'x') photo.actors[idx].x = Math.max(40, Math.min(512, Number(field.value) | 0));
        else if (prop === 'y') photo.actors[idx].y = Math.max(132, Math.min(308, Number(field.value) | 0));
        else if (prop === 'dir') photo.actors[idx].dir = Number(field.value) | 0;
        else photo.actors[idx][prop] = String(field.value || '');
      }
    }
    guildUi = {...guildUi, photo};
    // 텍스트·좌표 input은 실시간 input 이벤트로 이미 반영되었으므로 blur(change) 시 전체 재렌더로 버튼 클릭을 삼키지 않는다.
    if (field.tagName !== 'INPUT') {
      const host = playWindows.get('guild');
      if (host) renderInfoWindow('guild', host);
    }
    return;
  }
  if (event.target.matches?.('[data-wd-who]')) {
    // 의상실: 거울 앞에 설 사람(나 · 신뢰가 닿은 고정 인물) 고르기. 게임 상태는 바꾸지 않는다.
    wardrobeUi = {...wardrobeUi, who:String(event.target.value || ''), npcLook:undefined, scope:'set'};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (event.target.matches?.('[data-wd-mq-name],[data-wd-crew],[data-wd-full-name]')) {
    // 마네킹 이름 · 동료 장비 칸 · 통짜 그림 칸 이름 바꾸기.
    const field = event.target;
    let line = '';
    const ok = await update(next => {
      if (field.matches('[data-wd-mq-name]')) line = renameMannequin(next, Number(field.dataset.wdMqName) || 0, field.value);
      else if (field.matches('[data-wd-full-name]')) line = renameFullSheet(next, Number(field.dataset.wdFullName) || 0, field.value);
      else line = equipCompanionSlot(next, field.dataset.wdCrew, field.dataset.slot, field.value || null);
    });
    show();
    if (ok && line) showToast('의상실', line);
    sfx.play('click');
    return;
  }
  if (event.target.matches?.('[data-wd-dye],[data-wd-hex],[data-wd-sheet]')) {
    // 의상실 옷장: 원하는 색(색 고르기 창 · 색 코드) · 머리 시트. 거울의 차림만 바꾼다.
    const y = yardUi || await ensureYardUi();
    const field = event.target;
    const look = y.wardrobeLookFrom(state,wardrobeUi);
    const rerender = next => { wardrobeUi = y.wardrobeWho(state,wardrobeUi) ? {...wardrobeUi, npcLook:normalizeLook(next)} : {...wardrobeUi, profile:false, look:normalizeLook(next)}; const host = playWindows.get('house'); if (host) renderInfoWindow('house',host); };
    if (field.matches('[data-wd-dye],[data-wd-hex]')) {
      const part = field.dataset.wdDye || field.dataset.wdHex;
      let value = String(field.value || '').trim().toLowerCase();
      if (/^[0-9a-f]{6}$/u.test(value)) value = '#'+value;
      if (!/^#[0-9a-f]{6}$/u.test(value)) { showToast('의상실','색 코드는 #RRGGBB 꼴로 넣어 줘.'); rerender(look); return; }
      rerender({...look, dye:{...look.dye, [part]:value}});
    } else {
      const key = ['backhair','body','full'].includes(field.dataset.wdSheet) ? field.dataset.wdSheet : 'head';
      const file = field.files?.[0];
      field.value = '';
      if (!file) return;
      const url = await new Promise(resolve => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result || '')); reader.onerror = () => resolve(''); reader.readAsDataURL(file); });
      if (key === 'full') {
        // 통짜 그림: 보관함 새 칸에 넣는다. 거울의 차림이 아니라 등록 값이라 올리자마자 저장한다(예전 384×448 규격도 받는다).
        let line = '';
        const ok = await update(next => { line = addFullSheet(next,url,String(file.name || '').replace(/\.png$/iu,'')); });
        if (ok) wardrobeUi = {...wardrobeUi, profile:true, fullPick:fullSheets(state).length - 1};
        show();
        if (ok && line) showToast('의상실', line);
        return;
      }
      const size = await new Promise(resolve => { const img = new Image(); img.onload = () => resolve([img.naturalWidth,img.naturalHeight]); img.onerror = () => resolve([0,0]); img.src = url; });
      if (size[0] !== 192 || size[1] !== 720) { showToast('의상실','192×720 통합 시트(PNG)만 받는다. 맨몸 틀과 같은 칸에 그린 그림이어야 해.'); return; }
      if (url.length > 700000) { showToast('의상실','그림이 너무 크다. PNG를 줄여서 다시 올려 줘.'); return; }
      // 내 옷은 올리자마자 거울에 입혀 보여 준다.
      rerender(key === 'body' ? {...look, body:url, own:true, copy:''} : {...look, [key]:url});
    }
    sfx.play('click');
    return;
  }
  if (event.target.matches?.('[data-daylight]')) {
    const on = daylightPrefs.set(event.target.checked);
    for (const orbit of document.querySelectorAll('[data-sun-orbit]')) orbit.disabled = !on;
    daylight.setEnabled(on, playing() ? state : null);
    if (playing()) header();
    sfx.play('click');
    showToast('SKY', `시간대에 따라 바탕 바꾸기: ${on ? '켜짐' : '꺼짐'}`);
    return;
  }
  if (event.target.matches?.('[data-sun-orbit]')) {
    const on = sunOrbitPrefs.set(event.target.checked);
    daylight.setOrbit(on);
    sfx.play('click');
    showToast('SKY', `해의 궤도 표시: ${on ? '켜짐' : '꺼짐'}`);
    return;
  }
  if (event.target.matches?.('[data-porch-notifications]')) {
    const control = event.target;
    if (!state || state.pendingReply) return;
    const notifications = control.checked;
    const ok = await update(next => updatePorchSettings(next,{notifications})
      ? {skipCheckpointMerge:true,preserveRewindUndo:true}
      : {skipSave:true});
    if (!ok) control.checked = porchNotificationsEnabled(state);
    else sfx.play('click');
    return;
  }
  if (event.target.matches?.('[data-lab-control]')) {
    if (!yardUi) return;
    const key=event.target.dataset.labControl;
    const value=key==='qty' ? Math.max(1,Math.min(20,Math.floor(Number(event.target.value)||1))) : event.target.value;
    laboratoryUi=yardUi.changeLaboratorySelection(laboratoryUi,{[key]:value,...(key==='qty' ? {} : {pick:null,page:0})});
    const host=playWindows.get('house');
    if (host) {
      renderInfoWindow('house',host);
      host.querySelector(`[data-lab-control="${key}"]`)?.focus({preventScroll:true});
    }
    return;
  }
  if (event.target.matches?.('[data-accent-custom]')) { pickCustomAccent(event.target, true); return; }
  if (event.target.matches?.('[data-kitchen-cont],[data-kitchen-kind]')) {
    if (event.target.matches('[data-kitchen-cont]')) kitchenUi = {...kitchenUi, continent:event.target.value || '전체', kind:'all', pick:null};
    else kitchenUi = {...kitchenUi, kind:event.target.value || 'all', pick:null};
    sfx.play('click');
    const host = playWindows.get('house');
    if (host) renderInfoWindow('house',host);
    return;
  }
  if (event.target.matches?.('[data-yard-mate],[data-yard-solo]')) {
    // 안채·뒤뜰 창의 「함께 사는 사람」: 동거인과 혼자 돌아다니기. 턴과 게임 시간을 쓰지 않는다.
    const field = event.target, pickMate = field.matches('[data-yard-mate]');
    const badge = field.closest('.play-window')?.dataset.panel === 'house' ? '안채' : '뒤뜰';
    let line = '';
    const ok = await update(next => { line = pickMate ? setHousemate(next,field.value) : setSoloWalk(next,field.checked); });
    // 동거인이 바뀌면 안채 「우리 방」 상대도 바뀐다.
    if (ok && pickMate) beginResidence();
    show();
    if (ok && pickMate && notebookOpen && statusTab==='annex') archiveResidenceVisit();
    if (ok && line) showToast(badge, line);
    sfx.play('click');
    return;
  }
  if (event.target.matches?.('[data-map-zone-jump]')) {
    const targetId = event.target.value;
    event.target.value = '';
    if (targetId) await jumpMapToPlace(targetId, {center:true});
    return;
  }
  if (event.target.matches?.('[data-save-import]')) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !store || switching || sending || activeReplyKind || savingProfile || changingParty) return;
    switching = true;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw Error('백업 파일은 64MB 이하의 JSON 파일이어야 해.');
      if (draftDirty && !await saveDraft()) return;
      await saving;
      const next = await store.importSlot(await file.text());
      setGame(next);
      activePanel = 'settings';
      settingsTab = 'saves';
      announce('백업을 새 슬롯으로 가져왔어.');
      showToast('기록 관리','백업을 새 슬롯으로 가져왔어.',{id:'import-result',tone:'notice',duration:5000});
    } catch (error) {
      // 실패 이유는 화면에 오래 남긴다(짧은 안내는 놓치기 쉽다).
      saveFailure(error, message => { sfx.play('fail'); showToast('가져오기 실패',message,{id:'import-result',tone:'error',duration:12000}); });
    }
    finally { switching=false; show(); }
    return;
  }
  if (event.target.matches?.('[data-sfx-volume]')) {
    sfx.play('click');
  }
  if (event.target.matches?.('[data-mail-field]')) {
    const key = event.target.dataset.mailField;
    if (key && key !== 'text') {
      const val = key === 'apptDay' ? Number(event.target.value) : event.target.value;
      const patch = {[key]: val};
      if (key === 'to' && state) {
        patch.express = false;
        patch.hand = Boolean(eligibleMailRecipients(state, {includeHand:true}).find(r => r.id === val)?.handOnly);
        patch.replyTo = null;
        const placesList = eligibleAppointmentPlaces(state, String(val));
        if (!placesList.some(p => p.id === mailUI.compose.apptPlace)) patch.apptPlace = placesList[0]?.id || '';
      }
      mailUI = {...mailUI, compose: {...mailUI.compose, ...patch}};
      if (key === 'stationery') {
        const sheet = event.target.closest('.cb-sheet-in');
        const print = sheet?.querySelector('.cb-paper-print');
        const dispatch = sheet?.querySelector('.cb-dispatch');
        if (print && dispatch && state) {
          print.outerHTML = stationeryPrint(val);
          dispatch.outerHTML = withDerivedCache(() => renewalCopy(renderMailDispatch(state, mailUI.compose)));
          announce(`편지지 선택 · ${event.target.selectedOptions[0].textContent}`);
          return;
        }
      }
      showMailPanel();
    }
    return;
  }
  if (event.target.matches?.('[data-mail-setting="letterModel"]')) {
    if (!state || state.pendingReply) return;
    const chosen = event.target.value;
    const label = event.target.selectedOptions?.[0]?.textContent || chosen;
    const ok = await update(next => { updateMailSettings(next, {letterModel: chosen}); });
    if (ok) {
      sfx.play('click');
      show();
      showToast('서신 받을 모델', `서신 모델: ${label}`);
      announce(`서신 받을 모델을 ${label}(으)로 설정했어.`);
    }
    return;
  }
  if (event.target.matches?.('[data-mail-setting="letterEffort"]')) {
    if (!state || state.pendingReply) return;
    const chosen = event.target.value;
    const label = event.target.selectedOptions?.[0]?.textContent || chosen;
    const ok = await update(next => { updateMailSettings(next, {letterEffort: chosen}); });
    if (ok) {
      sfx.play('click');
      show();
      showToast('서신 답변 수준', `서신 답변 수준: ${label}`);
      announce(`서신 답변 수준을 ${label}(으)로 설정했어.`);
    }
    return;
  }
  if (event.target.matches?.('[data-chronicle-setting="summaryModel"]')) {
    if (!state || state.pendingReply) return;
    const chosen = event.target.value;
    const label = event.target.selectedOptions?.[0]?.textContent || chosen;
    const ok = await update(next => {
      updateChronicleSettings(next, {summaryModel: chosen});
      return {skipCheckpointMerge: true, preserveRewindUndo: true};
    });
    if (ok) {
      sfx.play('click');
      show();
      showToast('장 요약 모델', `장 요약 모델: ${label}`);
      announce(`장 요약 모델을 ${label}(으)로 설정했어.`);
    }
    return;
  }
  if (event.target.matches?.('[data-chronicle-setting="summaryEffort"]')) {
    if (!state || state.pendingReply) return;
    const chosen = event.target.value;
    const label = event.target.selectedOptions?.[0]?.textContent || chosen;
    const ok = await update(next => {
      updateChronicleSettings(next, {summaryEffort: chosen});
      return {skipCheckpointMerge: true, preserveRewindUndo: true};
    });
    if (ok) {
      sfx.play('click');
      show();
      showToast('장 요약 답변 수준', `장 요약 답변 수준: ${label}`);
      announce(`장 요약 답변 수준을 ${label}(으)로 설정했어.`);
    }
    return;
  }
  if (event.target.matches?.('[data-ui-setting="sceneEffort"], [data-ui-setting="oocEffort"]')) {
    if (!state || state.pendingReply) return;
    const key = event.target.dataset.uiSetting;
    const chosen = event.target.value;
    const label = event.target.selectedOptions?.[0]?.textContent || chosen;
    const defaultVal = key === 'oocEffort' ? 'scene' : 'model';
    const title = key === 'oocEffort' ? 'OOC 답변 수준' : '장면 답변 수준';
    const ok = await updateUI(ui => {
      if (!chosen || chosen === defaultVal) delete ui[key];
      else ui[key] = chosen;
    });
    if (ok) {
      sfx.play('click');
      show();
      showToast(title, `${title}: ${label}`);
      announce(`${title}을 ${label}(으)로 설정했어.`);
    }
    return;
  }
  if (event.target.matches?.('select[data-mail-setting="loverGreetingDays"]')) {
    if (!state || state.pendingReply) return;
    const {value, selectedOptions} = event.target;
    const loverGreetingDays = value === 'auto' ? null : Number(value);
    const label = selectedOptions[0].textContent;
    const ok = await update(next => { updateMailSettings(next, {loverGreetingDays}); });
    if (ok) {
      sfx.play('click');
      show();
      showToast('연인 안부 주기', label);
      announce(`연인 안부 주기 · ${label}`);
    }
    return;
  }
  if (event.target.matches?.('select[data-reply-handwriting]')) {
    replyHandwritingPrefs.set(event.target.value);
    sfx.play('click');
    return;
  }
  if (event.target.matches?.('[data-scene-font-size]')) {
    const {sceneFontSize} = displayPrefs.setSceneFontSize(event.target.value);
    syncDisplayPrefsUI();
    sfx.play('click');
    showToast('FONT SIZE', `현재 장면 글자 크기: ${sceneFontSize}px`);
  }
});
document.addEventListener('keydown',event => {
  if (event.target.closest?.('.campfire-dialog, .inn-dialog, .regeneration-dialog, .scene-travel-dialog')) return;
  if (confirmingRewind && event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    cancelTurnRewind();
    return;
  }
  const card = event.target.closest?.('.presence-person[open]');
  if (card && event.key === 'Escape') {
    event.preventDefault();
    if (card.querySelector('[data-presence-confirmation]:not([hidden])')) setPresenceConfirmation(card,null);
    else {
      card.open = false;
      card.querySelector('summary').focus();
    }
    return;
  }
  const presencePop = event.key === 'Escape' && !event.isComposing ? openPresencePopover() : null;
  if (presencePop) {
    // 이곳의 인물 팝업이 떠 있으면 Esc는 팝업만 닫는다(뒤의 창까지 닫지 않는다).
    event.preventDefault();
    presencePop.hidePopover();
    document.querySelector('.presence-local-more')?.focus({preventScroll:true});
    return;
  }
  if (event.repeat && (event.key==='Enter' || event.key===' ') && event.target.closest?.('[data-act="campfire-open"], [data-act="move"]')) {
    event.preventDefault();
    return;
  }
  if (event.target.matches?.('[data-map-search]')) {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      const inModal = dialog.open && activePanel === 'map';
      mapSearchOpen = false;
      mapSearch = '';
      if (inModal) renderPanel(peek);
      else renderRightHud();
      const host = inModal ? peek : $('play-tool');
      host?.querySelector('[data-act="map-search-toggle"]')?.focus({preventScroll:true});
      return;
    }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const record = playing() ? state : null;
      const current = record?.place || 'bellgate';
      const known = mapPlaces(record, current);
      const match = findMapMatch(known, event.target.value);
      if (match) void jumpMapToPlace(match.id, {center: true});
    }
    return;
  }
  if (event.target.id === 'draft') {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && canAct() && event.target.value.trim()) event.target.form.requestSubmit();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const active = document.activeElement;
  if (event.key === 'Escape' && document.documentElement.classList.contains('d3-scenery')) {
    event.preventDefault();
    document.documentElement.classList.remove('d3-scenery');
    return;
  }
  if (event.key === 'Escape' && playing() && !dialog.open) {
    const topWin = [...windowLayer.querySelectorAll('.play-window')].at(-1);
    if (!topWin && notebookOpen && renewalWindows()) {
      event.preventDefault();
      if (!bookLeaving) closeBook();
      return;
    }
    if (topWin?.dataset.panel) {
      event.preventDefault();
      playWindows.close(topWin.dataset.panel);
      return;
    }
  }
  if (active?.closest('.play-window')) return;
  if (active?.matches('input, textarea, select, wa-select, [contenteditable="true"]')) return;
  if (event.key === '?' && !dialog.open) {
    // 단축키 안내는 게임 설정 「단축키」 탭에 있다.
    event.preventDefault();
    flashShortcutTarget($('game-settings-button'));
    settingsTab = 'keys';
    openPanel('settings', $('game-settings-button'));
    return;
  }
  if (!playing() || dialog.open) return;
  if (event.key === '/') {
    const draft = $('draft');
    if (draft) {
      event.preventDefault();
      draft.focus({preventScroll:true});
      flashShortcutTarget(draft.closest('.composer-box, .scene-writer') || draft);
    }
    return;
  }
  if (canAct() && (event.key === '1' || event.key === '2')) {
    const idx = Number(event.key) - 1;
    const button = $('action-form')?.querySelector(`[data-act="choose"][data-id="${idx}"]:enabled`);
    if (button) {
      event.preventDefault();
      flashShortcutTarget(button);
      button.click();
    }
    return;
  }
  const lower = event.key.toLowerCase();
  const hitShortcut = sel => flashShortcutTarget(document.querySelector(sel));
  if (lower === 'q') {
    event.preventDefault();
    hitShortcut('[data-act="d3-sheet"][data-id="quest"], [data-act="open-panel"][data-panel="field"][data-field-tab="quests"]');
    fieldTab = 'quests';
    openPanel('field');
  } else if (lower === 'b') {
    event.preventDefault();
    hitShortcut('[data-act="open-panel"][data-panel="field"][data-field-tab="bag"], .top-purse');
    fieldTab = 'bag';
    openPanel('field');
  } else if (lower === 'm') {
    event.preventDefault();
    hitShortcut('[data-act="open-panel"][data-panel="map"]');
    openPanel('map');
  } else if (lower === 'j') {
    event.preventDefault();
    hitShortcut('[data-act="open-panel"][data-panel="journal"]');
    openPanel('journal');
  } else if (lower === 'c') {
    event.preventDefault();
    hitShortcut('[data-act="d3-sheet"][data-id="status"], [data-act="open-panel"][data-panel="character"]');
    openPanel('character');
  } else if (lower === 'p') {
    event.preventDefault();
    hitShortcut('[data-act="d3-sheet"][data-id="quest"], [data-act="open-panel"][data-panel="companion"]');
    openPanel('companion');
  } else if (lower === 'h') {
    event.preventDefault();
    hitShortcut('[data-act="open-panel"][data-panel="house"]');
    openPanel('house');
  } else if (lower === 'y') {
    event.preventDefault();
    hitShortcut('[data-act="open-panel"][data-panel="cat"]');
    openPanel('cat');
  } else if (lower === 'n') {
    event.preventDefault();
    const trigger = document.querySelector('[data-act="d3-sheet"][data-id="status"], [data-act="toggle-notebook"]');
    flashShortcutTarget(trigger);
    trigger?.click();
  }
});
document.addEventListener('submit',async event => {
  if (event.target.matches?.('[data-ranch-rename]')) {
    event.preventDefault();
    event.target.querySelector('[data-act="ranch-rename"]')?.click();
    return;
  }
  const animalFormAction = event.target.matches?.('[data-cat-rehome]') ? 'cat-rehome'
    : event.target.matches?.('[data-cat-birth-rehome]') ? 'cat-birth-rehome'
    : event.target.matches?.('[data-cat-breed-start]') ? 'cat-breed-start' : null;
  if (animalFormAction) {
    event.preventDefault();
    event.target.querySelector(`[data-act="${animalFormAction}"]`)?.click();
    return;
  }
  if (event.target.matches?.('[data-cat-rename]')) {
    event.preventDefault();
    event.target.querySelector('[data-act="cat-rename"]')?.click();
    return;
  }
  if (event.target.id === 'world-clock-form') {
    event.preventDefault();
    await saveWorldClock(event.target);
    return;
  }
  if (event.target.id === 'campaign-start-form') {
    event.preventDefault();
    await confirmCampaignChoice(event.target);
    return;
  }
  if (event.target.id === 'action-form') {
    event.preventDefault();
    if (!playing() || dialog.open) return;
    const field = $('draft');
    if (canAct() && insertRpItemTemplate(field)) return;
    const submitted = field.value.trim();
    if (!submitted) return;
    pulseSendButton(event.target);
    markPlayerEntrySettle();
    chooseScene('act', submitted, Number(event.target.dataset.turn));
    field.focus({preventScroll:true});
    return;
  }
  if (event.target.matches?.('.log-edit-form')) {
    event.preventDefault();
    await saveLogEdit(event.target);
    return;
  }
  if (event.target.id === 'edit-player-form') {
    event.preventDefault();
    await saveProfile(event.target);
    return;
  }
  if (event.target.id !== 'create-form') return;
  event.preventDefault();
  if (switching || !store || !event.target.reportValidity()) return;
  let profile;
  try {profile=readPlayerForm(event.target);} catch (error) {notice(error.message); return;}
  switching = true;
  try {
    const submit = event.target.querySelector('[type="submit"]');
    event.target.inert = true;
    event.target.setAttribute('aria-busy','true');
    if (submit) {
      submit.dataset.readyLabel = submit.textContent;
      submit.textContent = '첫 장면을 준비하는 중…';
    }
    if (!event.target.querySelector('[data-opening-skeleton]')) {
      event.target.insertAdjacentHTML('beforeend', openingSkeletonMarkup());
    }
    announce('등반자 설정으로 첫 장면을 준비하고 있어.');
    if (draftDirty && !await saveDraft()) return;
    await saving;
    if (modelClient.status.phase === 'connecting') await refreshModelSettings();
    const useModel = modelClient.status.phase === 'ready';
    const next = await characterStart.save({profile,from:state?.id || null,model:useModel ? modelClient : null,store});
    clearCreation();
    setGame(next);
    show(); window.scrollTo(0,0); content.focus({preventScroll:true});
    announce(placeName(state.place) + '에 도착했어.');
  } catch (error) {
    saveFailure(error);
  } finally {
    switching=false;
    if (event.target.isConnected) {
      event.target.inert = false;
      event.target.removeAttribute('aria-busy');
      event.target.querySelector('[data-opening-skeleton]')?.remove();
      const submit = event.target.querySelector('[type="submit"]');
      if (submit?.dataset.readyLabel) {
        submit.textContent = submit.dataset.readyLabel;
        delete submit.dataset.readyLabel;
      }
    }
    paintReplyControls();
  }
});
dialog.addEventListener('cancel',event => {event.preventDefault(); closePanel();});
dialog.addEventListener('click',event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePanel();
});
window.addEventListener('popstate',event => {
  const id = panelFromHistory(event.state);
  if (dialog.open && (closing || activePanel !== id)) finishClose();
  if (id && !dialog.open) openPanel(id,null,true);
});
compact.addEventListener('change',() => {
  if (!playing()) return;
  if (dialog.open && !compact.matches && activePanel === 'map') closePanel(show);
  else show();
});
document.addEventListener('visibilitychange',() => {
  if (document.visibilityState === 'hidden') saveDraft();
});
window.addEventListener('pageshow',event => {
  if (event.persisted) void refreshModelSettings();
});
window.addEventListener('pagehide',() => {
  document.querySelector('.ooc-dialog[open]')?.close();
  dismissRegenerationDialog();
  stopWaitingTimer();
  stopMailWaitTimer();
  diaryWriter.reset();
  mailAbortController?.abort('cancel-letter');
  mailAbortController = null;
  modelClient.cancelGeneration('pagehide');
  saveDraft();
  // The sidebar map lives outside the dialog, so record it before the panel check below.
  if (playing() && mapHost()?.querySelector('.floor-map__viewport')) readPan();
  rememberPan();
  if (!playing() || activePanel !== 'map' || !panelHost()?.querySelector('.floor-map__viewport')) return;
  readPan();
  const last = state.ui.peekPan;
  if (peekScroll && (last?.left !== peekScroll.left || last?.top !== peekScroll.top)) updateUI(ui => {ui.peekPan = peekScroll;});
});
document.addEventListener('scroll',event => {
  if (event.target.matches?.('.floor-map__viewport') && mapHost()?.contains(event.target)) readPan();
},true);
const headerObserver = new ResizeObserver(syncHeaderHeight);
headerObserver.observe($('topbar'));
// 계정·캐릭터를 불러오는 동안 음악은 보류한다. 준비된 화면이 그려진 뒤 재생한다.
initMusicPlayer({autoplay: true, suspended: true});
accounts=createAccountFlow({config:accountConfig,getState:()=>state,getStore:()=>store,
  setStore:next=>{store=next;},setGame,show,
  closePanels:()=>{if(dialog.open) dialog.close();playWindows.clear();},
  blocked:()=>Boolean(switching || sending || activeReplyKind || savingProfile || changingParty || changingModel),
  beforeSwitch:async(readOnly=false)=>{
    if(draftDirty && !await saveDraft()) {
      if(readOnly)return true;
      if(!recoveryBackup || !await confirmDialog({title:'저장되지 않은 기록',message:'현재 내용을 JSON 백업으로 내려받고 이동할까요? 계정에는 마지막으로 저장에 성공한 기록이 남아 있어요.',confirmLabel:'백업 후 이동',cancelLabel:'계속 머물기'}))return false;
      downloadBackup(recoveryBackup,'저장실패_복구');draftDirty=false;
    }
    await saving;return true;
  },
  onIdentity:()=>{modelClient.cancelGeneration('pagehide');recoveryBackup=null;fault='';void refreshModelSettings();},onError:saveFailure});
if (!await accounts.initialize()) {void refreshModelSettings();await start();}

startupLoading=false;
checkLoadedDiary();
syncMusicLoading(Boolean(fault) || Boolean(accounts?.screen && accounts.busy));

const historyPanel = panelFromHistory(history.state);
if (historyPanel && !accounts?.screen) openPanel(historyPanel,null,true);

// 명령 목록: Esc로 닫고 단추로 돌아간다. 입력칸이 스크롤되거나 창 크기가 바뀌면 뱃지 층을 따라 맞춘다.
document.addEventListener('keydown',event => {
  if (event.key !== 'Escape' || !content.querySelector('#rp-command-menu:not([hidden])')) return;
  event.preventDefault();
  setRpCommandMenu(false);
  content.querySelector('[data-act="rp-command-menu"]')?.focus({preventScroll:true});
});
document.addEventListener('scroll',event => { if (event.target?.id === 'draft') syncComposerBadges(); },true);
addEventListener('resize',() => syncComposerBadges());
addEventListener('resize',revealBookTab);
document.addEventListener('animationend',event => {
  const mob = event.target;
  if (!mob?.classList?.contains('gate-mob') || !mob.classList.contains('is-walk')) return;
  mob.classList.remove('is-walk');
  const spr = mob.querySelector('i');
  if (spr) {
    spr.style.backgroundPosition = mob.dataset.end || '';
    spr.style.transform = '';
  }
});
