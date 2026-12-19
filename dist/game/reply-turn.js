import {CAMPAIGN_OPENING, returningOpening, needsOpeningChoice, FIRST_ASCENT_TEXT, openingParty, readOpeningChoice} from './campaign-opening.js';
import { includeScenePeople, partyRoster } from './party.js';
import {recoverSavedTravel} from './recover-travel.js';
import { act, createGame, moveTo, setLocation } from './engine.js';
import { cityActions, matchCityAction, matchLocalJobQuestAction, stageCityEncounter } from './city-exploration.js';
import {declaredDestination, possibleArrival} from './scene-travel.js';
import { placeById } from './data.js';
import { applyTurnReply, buildTurnRequest, commitLocalTurnUpdates, hasRecordedTurnAnswer } from './narration.js';
import {settleBondEvent} from './bond-events.js';
import {advanceWorldClock,formatWorldClock,WORLD_MINUTES} from './world-clock.js';
import {applyCampfireRest} from './campfire.js';
import {formatMoney} from './currency.js';
import {applyInnStay,townInn} from './town-inns.js';
import {homeDwellingInn,isAtHomeCity} from './home-city.js';
import {captureStagedScene,rememberCompletedScene} from './completed-scene.js';
import {recoverGuildRescueProgress} from './guild-rescue-progress.js';
import {captureTurnDomain,recordTurnCheckpoint} from './turn-rewind.js';
import {catSleepRelief} from './cats.js';
import {syncCharacterLevel,upgradeLevelCurve} from './job-system.js';
import {migrateNpcGrowth} from './npc-growth-migration.js';
import {combatEngaged,initializeCombatRules,usesLegacyCombatRules} from './combat-rules.js';
import {migrateRelationshipTrust,resolveTrust,trustRecord} from './relationship-trust.js';
import {restoreSchedules} from './event-schedules.js';
import {restoreFloorRoutes} from './floor-routes.js';
import {ROOM_TRIP_MINUTES,enterRoomOnArrival,roomTripTarget} from './special-rooms.js';
import {NPC_ROOM_TRIP_MINUTES,enterNpcRoomOnArrival,npcRoomTripTarget} from './tower-npc.js';
import {DISTRICT_TRIP_MINUTES,districtMoveFromWords,districtTripTarget,enterDistrictOnArrival,inDistrict} from './districts.js';
import {insideOuterDungeon} from './outer-dungeon-state.js';
import {closeOuterDungeonDuring} from './outer-dungeons.js';
import {syncMailState} from './mail.js';
import {settleRanchShipping} from './ranch-shipping.js';
import {settleGateNotes} from './gate-notes.js';
import {mergeChronicleForward} from './chapter-memory.js';
import {syncWorldFootprint, worldScopeOf} from './account-world.js';
import {describeRpCommands,durationLabel,readOoc,readRpCommand,readRpCommands,rpCommandMove} from './rp-commands.js';
import {recoverPurchasedItem} from './rp-item-command.js';
import {grantCatalogItem} from './field-kit.js';
import {relationshipRecord,stageRelationshipCommand} from './rp-updates.js';
import {changeParty} from './party.js';
import {withDerivedCache} from './derived-cache.js';

export { needsOpeningChoice };
export {completedSceneTarget,buildCompletedSceneRequest,replaceCompletedScene} from './completed-scene.js';

// Version 1 records from the original free-action game may already have a
// resolved roll or reward. Their pending model reply only replaces the prose.
export function beginReplyTurn(state, words, useAI) {
  if (state.pendingReply) throw new Error('이전 행동의 답변을 먼저 마쳐 줘.');
  const beforeDomain = captureTurnDomain(state);
  act(state, words, state.ui.target);
  state.ui.cursorStart = 0;
  state.ui.cursorEnd = 0;
  state.ui.scrollTop = 0;
  const entry = state.log.findLast(line => line.role === 'player');
  if (useAI) state.pendingReply = {id:entry.id, turn:state.turn};
  else {
    commitLocalTurnUpdates(state,entry.id);
    syncMailState(state);
    settleRanchShipping(state);
    settleGateNotes(state);
    if (worldScopeOf(state) || state.field?.worldFootprint !== undefined) syncWorldFootprint(state);
    recordTurnCheckpoint(state, beforeDomain, state.turn);
  }
}

export function finishAIReply(state, id, result) {
  if (state.pendingReply?.id !== id || !applyTurnReply(state,id,result.text)) {
    throw new Error('등반 기록이 바뀌었어. 최신 기록을 다시 열어 줘.');
  }
  for (const line of state.log.filter(line => line.replyTo === id && line.source === 'ai')) {
    line.provider = result.provider;
    line.model = result.model;
  }
  delete state.pendingReply;
}

function campaignStarted(state) {
  return state.log.some(line => line.topic === CAMPAIGN_OPENING.topic || line.campaignStart === true);
}

// A returning training slot follows its existing exits. At the city the player
// can also start in place, without resetting the character or repeating a meeting.
export function campaignEntry(state) {
  if (campaignStarted(state)) return null;
  if (state.place === 'prep' || state.place === 'gate') return 'hall';
  if (state.place === 'hall' || state.place === 'bellgate') return 'bellgate';
  return null;
}

function alreadyMet(state,name) {
  return !!name && partyRoster(state).known.includes(name);
}

function writeCampaignEntry(next,choice,{seenCity,known,movement,arrivalRecords=[],declaration,actionId=crypto.randomUUID()}) {
  const {firstMeeting:name,travelWith}=choice;
  const previous = next.partyMembers;
  const {met,travellers}=openingParty(choice,next);
  next.encounter = name;
  next.partyMembers = travellers;
  next.companion = travellers[0] ?? null;
  next.scenePeople = met.filter(person=>!travellers.includes(person));
  next.collaborators = [];
  const opening = returningOpening(seenCity,name,known,next.player,next);
  const line = (role,text,extra={}) => ({id:crypto.randomUUID(),place:'bellgate',turn:next.turn,role,text,...extra});
  next.log.push(line('player',declaration || '종문성에서 본편을 시작한다.',{id:actionId,sceneAction:'start-campaign',target:'bellgate',partyStart:choice}));
  if (movement) next.log.push(movement);
  next.log.push(...arrivalRecords);
  next.log.push(line('gm',opening.gm,opening.openingTitle ? {openingTitle:opening.openingTitle,choices:opening.choices} : {}));
  if (opening.companion) next.log.push(line('companion',opening.companion,{speaker:name,campaignOpeningDialogue:true}));
  for (const person of previous) {
    if (!next.partyMembers.includes(person)) next.log.push(line('system','동행 종료 · '+person,{partyAction:'leave',person}));
  }
  if (name) next.log.push(line('system',(known ? '다시 만남 · ' : '첫 만남 · ')+name,{partyAction:'meet',person:name}));
  for (const person of met.slice(1)) next.log.push(line('system','함께 만남 · '+person,{partyAction:'meet',person}));
  for (const person of next.partyMembers) {
    if (!previous.includes(person)) next.log.push(line('system','동행 시작 · '+person,{partyAction:'join',person}));
  }
  next.log.push(line('system',(opening.openingTitle || CAMPAIGN_OPENING.title)+' · 종문성에서 본편을 시작했다.',{
    campaignStart:true,openingChoice:true,...(travelWith && travellers.length===1 ? {separateJourney:true} : {}),
  }));
}

function stageReturningOpening(next,choice,declaration) {
  if (campaignEntry(next) !== 'bellgate') throw Error('종문성에서 본편을 시작할 수 있어.');
  const seenCity = next.visited.includes('bellgate');
  const known = alreadyMet(next,choice.firstMeeting);
  let movement, arrivalRecords=[];
  if (next.place === 'hall') {
    const start = next.log.length;
    moveTo(next,'bellgate');
    [movement,...arrivalRecords] = next.log.splice(start).filter(line=>line.role==='system');
  } else {
    next.turn++;
    next.field.revision++;
    advanceWorldClock(next,WORLD_MINUTES.action);
  }
  writeCampaignEntry(next,choice,{seenCity,known,movement,arrivalRecords,declaration});
}

// Keep the original slot untouched. Only its last, automatic opening is replaced in the fork.
export function forkOpeningChoice(state,partyStart) {
  if (!needsOpeningChoice(state)) throw Error('고정된 첫 만남이 남아 있는 본편 시작 장면에서 선택할 수 있어.');
  const choice = readOpeningChoice(partyStart,state.player.name);
  const next = structuredClone(state);
  next.id = crypto.randomUUID();
  delete next.completedScene;
  delete next.turnCheckpoints;
  next.player.id = crypto.randomUUID();
  next.createdAt = next.updatedAt = new Date().toISOString();
  next.revision = 0;
  if (next.turn === 0) {
    const opening = createGame(next.player,choice);
    const retained = next.log.filter(line => !(line.turn === 0 && line.place === 'bellgate' &&
      line.topic === CAMPAIGN_OPENING.topic && ['gm','companion'].includes(line.role)));
    next.log = opening.log.concat(retained);
    next.encounter = opening.encounter;
    next.companion = opening.companion;
    next.partyMembers = opening.partyMembers;
    next.scenePeople = opening.scenePeople;
    next.collaborators = opening.collaborators;
  } else {
    const start = next.log.findIndex(line => line.turn === next.turn && line.sceneAction === 'start-campaign');
    const end = next.log.findIndex((line,i) => i > start && line.turn === next.turn && line.campaignStart);
    const actionId = next.log[start].id;
    const block = next.log.slice(start+1,end);
    const after = next.log.slice(end+1);
    next.log = next.log.slice(0,start);
    const seenCity = next.log.some(line => line.place === 'bellgate');
    const known = alreadyMet(next,choice.firstMeeting);
    const movement = block.find(line => line.role === 'system' && line.text.endsWith(' → 종문성'));
    writeCampaignEntry(next,choice,{seenCity,known,movement,actionId});
    next.log.push(...block.filter(line => line !== movement && line.role !== 'gm' && line.role !== 'companion'),...after);
  }
  return next;
}

export function sceneAction(state) {
  if (state.pendingReply || placeById[state.place]?.region) return null;
  if (state.place === 'gate') {
    if (state.completed) return null;
    return {id:'inspect', label:state.practice.attempts ? '문지방 다시 조사' : '문지방 조사'};
  }
  if (state.place === 'prep') return state.practice.prepared ? null : {id:'inspect', label:'작업대 도면 확인'};
  const inspected = state.log.some(entry => entry.place === 'hall' && entry.sceneAction === 'inspect');
  return inspected ? null : {id:'inspect', label:'바닥의 선 조사'};
}

export function sceneOutcome(state) {
  const pending = state.pendingReply;
  const turn = pending && !pending.scene ? pending.turn - 1 : state.turn;
  return state.log.filter(entry => entry.turn === turn && entry.role !== 'player');
}

export function travelFromDeclaration(state, words) {
  if (typeof words !== 'string' || !words.trim() || words.trim().length > 2000 || readOoc(words)) return null;
  const rp = readRpCommand(state,words);
  if (rp) return rp.error ? null : rp.place ?? (rp.town !== state.place ? rp.town : null);
  return declaredDestination(state,words) || possibleArrival(state,words);
}

// Only an entire first-person action can skip time. A question, quotation,
// negative, or someone else's plan remains a normal conversation turn.
function restFromDeclaration(text, place) {
  if (!text || text.length>2000) return null;
  const words=text.normalize('NFKC').replace(/^\*([^*]+)\*$/u,'$1').replace(/\s+/gu,'')
    .replace(/[.!。！]+$/u,'').replace(/^(?:나는|저는|내가|제가)/u,'').replace(/^(?:여기서|이곳에서)/u,'');
  const numbers={한:1,두:2,네:4,여섯:6,여덟:8};
  if (townInn(place)) {
    const inn=words.match(/^(?:여관|숙소|객잔|합숙소|민박)에서(?:(?:다음날|내일|이튿날)(?:아침|(?:새벽|아침|오전)?(0?[468]|네|여섯|여덟)(?:시|:00))까지)?(?:묵는다|숙박한다|잔다|잠을잔다|잠든다|쉰다)$/u);
    if (inn) return {kind:'inn-rest',hour:inn[1] ? numbers[inn[1]] ?? Number(inn[1]) : 8};
  }
  const camp=words.match(/^모닥불(?:(?:가|곁|옆|앞)?에서|을?피우고)(한|두|네|1|2|4)시간(?:동안|을)?(?:기다린다|쉰다|보낸다|시간을보낸다)$/u);
  if (camp) return {kind:'camp-wait',hours:numbers[camp[1]] ?? Number(camp[1])};
  const sleep=words.match(/^(?:다음날|내일|이튿날)(?:아침|(?:새벽|아침|오전)?(0?[468]|네|여섯|여덟)(?:시|:00))까지(?:쉰다|쉬기|휴식한다|잔다|잠을잔다|잠든다)$/u);
  if (!sleep) return null;
  return {kind:'rest-until-morning',hour:sleep[1] ? numbers[sleep[1]] ?? Number(sleep[1]) : 8};
}

function finishInnRest(state, command, declaration) {
  const beforeDomain = captureTurnDomain(state);
  const beforeClock = formatWorldClock(state);
  const outcome = applyInnStay(state, {hour: command.hour ?? 8});
  const {inn, isHome, wakeDay, dinnerPeople, price, basePrice, discount, discountBy, focusGranted, wake, plan, hpGain, mpGain, clearedExposure, healedCompanions, summary} = outcome;
  const turn = state.turn + 1, place = state.place;
  const text = declaration || (isHome ? `내 거처(${inn.name})에서 다음 날 ${wake}까지 쉰다.` : `${inn.name}에서 다음 날 ${wake}까지 숙박한다.`);
  const gmText = inn.prose.replace('{wake}', wake);
  const discNote = discount > 0 && discountBy ? ` (${discountBy.name} 할인 −${discount}닢)` : '';
  const costNote = isHome ? '무료' : `${formatMoney(price)} 사용${discNote}`;
  const receipt = `${inn.name} ${isHome ? '거처 휴식' : '숙박'} · ${costNote} · ${beforeClock} → ${plan.label} · ${summary}`;
  const log = state.log.concat(
    {id:crypto.randomUUID(),role:'player',place,turn,text,sceneAction:'inn-rest',restMinutes:plan.minutes},
    {id:crypto.randomUUID(),role:'gm',place,turn,topic:'rest',text:gmText},
    {id:crypto.randomUUID(),role:'system',place,turn,fieldAction:'inn-rest',fieldId:inn.id,text:receipt,
      ...(dinnerPeople?.length ? {people:dinnerPeople,cityEvent:'home-neighbor-dinner-'+wakeDay} : {}),
      innRest:{innId:inn.id,innName:inn.name,isHome:Boolean(isHome),price,basePrice,discount,focusGranted,hpGain,mpGain,clearedExposure,healedCompanions}},
  );
  advanceWorldClock(state, plan.minutes);
  state.turn = turn;
  state.log = log;
  syncCharacterLevel(state);
  delete state.completedScene;
  state.field.revision++;
  recordTurnCheckpoint(state, beforeDomain, turn);
  state.ui.scrollTop = 0;
  if (declaration && state.ui.draft.trim() === declaration) {
    state.ui.draft = '';
    state.ui.cursorStart = state.ui.cursorEnd = 0;
  }
}

function finishRest(state,command,declaration) {
  const beforeDomain = captureTurnDomain(state);
  const camp=command.kind==='camp-wait';
  const nap=command.kind==='nap';
  if (!camp && !nap) state.tower=structuredClone(state.tower);
  const outcome=applyCampfireRest(state,command);
  const {minutes,label}=outcome.plan;
  const turn=state.turn+1, place=state.place, here=placeById[place].name;
  const wake=String(command.hour ?? 8).padStart(2,'0')+':00';
  const homeInn=nap && isAtHomeCity(state) ? homeDwellingInn(state) : null;
  const catNote=camp || nap ? '' : catSleepRelief(state);
  const extraNotes=[outcome.summary, catNote].filter(Boolean).join(' · ');
  const text=declaration || (nap
    ? (homeInn ? `내 거처(${homeInn.name})에서 ${command.hours}시간 동안 낮잠을 잔다.` : `${here}에서 ${command.hours}시간 동안 낮잠을 잔다.`)
    : camp ? '모닥불 곁에서 '+command.hours+'시간을 보낸다.' : '다음 날 '+wake+'까지 잠든다.');
  const gmText=nap
    ? (homeInn ? `내 거처(${homeInn.name})에 잠시 몸을 뉘어 ${command.hours}시간 동안 눈을 붙였다.` : `${here}의 조용한 자리에 기대어 ${command.hours}시간 동안 낮잠을 잤다.`)
    : camp
      ? here+'에 모닥불을 피웠다. 불씨를 돌보며 '+command.hours+'시간을 보낸 뒤 재를 덮었다.'
      : here+'에서 잠을 청했다. 다음 날 '+wake+'에 눈을 떴다.';
  const receiptTitle=nap ? '낮잠 휴식' : camp ? '모닥불 휴식' : '기상';
  const log=state.log.concat(
    {id:crypto.randomUUID(),role:'player',place,turn,text,sceneAction:command.kind,restMinutes:minutes},
    {id:crypto.randomUUID(),role:'gm',place,turn,topic:'rest',text:gmText},
    {id:crypto.randomUUID(),role:'system',place,turn,text:receiptTitle+' · '+formatWorldClock(state)+' → '+label+(extraNotes ? ' · '+extraNotes : '')},
  );
  advanceWorldClock(state,minutes);
  state.turn=turn;
  state.log=log;
  syncCharacterLevel(state);
  delete state.completedScene;
  state.field.revision++;
  recordTurnCheckpoint(state, beforeDomain, turn);
  state.ui.scrollTop=0;
  if (declaration && state.ui.draft.trim()===declaration) {
    state.ui.draft='';
    state.ui.cursorStart=state.ui.cursorEnd=0;
  }
}

// Stage the destination, authored text and roll once. A waiting scene carries
// only its new log entries, so a long save is never duplicated in storage.
// 자유 입력으로 마을 안 구역에 걸어가겠다고 하면 구역 이동 행동을 고른 것과 같게 처리한다.
function districtMoveOffer(state, declaration) {
  if (state.pendingReply || (state.ui.stay && !state.ui.rpFocus)) return null;
  const id = districtMoveFromWords(state, declaration);
  const action = id && cityActions(state).find(row => row.id === id);
  return action ? {id:action.id,label:action.label,...(action.blocked ? {blocked:action.blocked} : {})} : null;
}

export function advanceScene(state, command, useAI) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (command?.expectedTurn !== state.turn) throw new Error('장면이 바뀌었어. 현재 장면에서 다시 선택해 줘.');

  // 입력 속 명령(「/이동 장소」 「/대기 2시간」 「/휴식」 …)은 서술을 어떻게 썼든 그대로 처리한다. 명령 글자는 장면 글에서 뺀다.
  const typed = command.kind === 'act' && typeof command.text === 'string' ? command.text.trim() : undefined;
  const rp = typed ? readRpCommands(state, typed) : null;
  if (rp?.error) throw Error(rp.error);
  if (rp?.ooc) return {ooc:rp.ooc};
  if (rp?.itemRecovery || rp?.itemGrant) {
    const result=rp.itemGrant ? {itemGrant:grantCatalogItem(state,rp.itemGrant)} :
      {itemRecovery:recoverPurchasedItem(state,rp.itemRecovery)};
    if (state.ui.draft.trim() === typed) {
      state.ui.draft = '';
      state.ui.cursorStart = state.ui.cursorEnd = 0;
    }
    return result;
  }
  const trust = rp?.trust ? resolveTrust(state,rp.trust) : null;
  const rpMove = rp?.move ? rpCommandMove(state, rp.move) : null;
  // 이 턴의 성격을 명령이 정했으면 서술에서 이동 · 마을 행동을 따로 짐작하지 않는다.
  const steered = Boolean(rp && (rp.move || rp.wait || rp.inspect || rp.sheet || rp.affinity || rp.relationship || trust));
  let declaration = rp ? rp.text : typed;
  if (rp?.sheet) declaration = '등반자 시트 보여 줘';
  if (rp?.affinity) declaration = rp.affinity+'의 호감도 알려 줘';
  let rest = ['camp-wait','nap','rest-until-morning','inn-rest'].includes(command.kind) ? command : rp ? null : restFromDeclaration(declaration, state.place);
  if (rp?.rest) rest = {kind:'rest-until-morning',hour:rp.rest};
  if (rp?.inn) {
    if (!townInn(state.place)) throw Error('이곳에는 묵을 여관이 없어. 「/휴식」으로 잠들 수 있어.');
    rest = {kind:'inn-rest',hour:8};
  }
  if (rest) {
    if (combatEngaged(state) && !usesLegacyCombatRules(state)) throw Error('교전 중에는 쉴 수 없어. 전투를 마치거나 안전한 곳으로 철수해 줘.');
    if (insideOuterDungeon(state)) throw Error(insideOuterDungeon(state).dungeon.name+' 안에서는 쉴 수 없어. 먼저 마을로 돌아와 줘.');
    const result = rest.kind === 'inn-rest' ? finishInnRest(state,rest,declaration || undefined) : finishRest(state,rest,declaration || undefined);
    if (rp && state.ui.draft.trim() === typed) {
      state.ui.draft = '';
      state.ui.cursorStart = state.ui.cursorEnd = 0;
    }
    return result;
  }
  // 동행 · 작별 명령. 일행이 바뀌지 않으면(이미 일행이거나 일행이 아니면) 보내기 전에 알린다.
  const applyParty = target => {
    for (const {action,name} of rp?.party || []) {
      if (!changeParty(target,action,name)) throw Error(action === 'join' ? name+'은(는) 이미 일행이야.' : name+'은(는) 지금 일행이 아니야.');
    }
  };

  const next = {
    ...state, log:state.log.slice(), ui:{...state.ui}, visited:[...state.visited], discovered:[...state.discovered],
    career:structuredClone(state.career),
    items:{...state.items}, practice:{...state.practice}, field:structuredClone(state.field), tower:structuredClone(state.tower),
  };
  const start = next.log.length;
  const requested = command.kind !== 'act' ? null : rpMove ? (rpMove.kind === 'place' ? rpMove.place : null) : steered ? null : travelFromDeclaration(state,declaration);
  if (!rpMove && requested && requested !== state.place && state.ui.stay && !state.ui.rpFocus) {
    throw Error('머무르기를 해제한 뒤 이동해 줘. 지도에서 이동할 수도 있어. 서술 속에 「/이동 장소」를 적으면 머무르기 중에도 옮긴다.');
  }
  const destination = command.kind === 'move' ? command.place : requested;
  const typedMove = Boolean(requested && requested !== state.place);
  const commandedDistrict = rpMove?.kind === 'district' ? cityActions(state).find(row => row.id === rpMove.id) : null;
  if (rpMove?.kind === 'district' && !commandedDistrict) throw Error('지금 있는 곳에서는 그 구역으로 옮길 수 없어.');
  const offeredCandidate = commandedDistrict ?? (declaration && !typedMove && !steered ? matchCityAction(state,declaration,{includeBlocked:true}) ?? districtMoveOffer(state,declaration) ?? (!useAI ? matchLocalJobQuestAction(state,declaration) : null) : null);
  const offered = offeredCandidate && (commandedDistrict || !state.ui.stay || state.ui.rpFocus || offeredCandidate.outerDungeon || offeredCandidate.combatHit || offeredCandidate.combatTactic) ? offeredCandidate : null;
  if (offered?.blocked) throw Error(offered.blocked);
  const entersFromHall = destination === 'bellgate' && state.place === 'hall' && campaignEntry(state) === 'bellgate';
  if (command.kind === 'start-campaign' || entersFromHall) {
    stageReturningOpening(next,readOpeningChoice(command.partyStart,state.player.name),declaration);
  } else if (command.kind === 'move' || typedMove) {
    // 던전 안에서는 지도로 떠나지 않는다. 어귀나 끝자리에서 올라오는 행동으로 나온다.
    if (insideOuterDungeon(state)) throw Error(insideOuterDungeon(state).dungeon.name+' 안에서는 다른 곳으로 갈 수 없어. 먼저 마을로 돌아와 줘.');
    const firstAscent = state.place === 'bellgate' && destination === 'redforge'
      && !state.visited.includes('redforge') && !state.tower.exploredFloors.some(floor => floor > 0)
      && campaignStarted(state);
    const roomFloor = command.kind === 'move' && command.room === true ? placeById[destination]?.towerFloor : null;
    if (command.kind === 'move' && command.room === true && command.npcRoom === true) throw Error('곁방과 주민 자리 가운데 한 곳만 골라 줘.');
    if (command.kind === 'move' && command.room === true && !roomTripTarget(state,roomFloor)) throw Error('한 번 들어가 본 곁방만 지도에서 바로 찾아갈 수 있어.');
    const npcRoomFloor = command.kind === 'move' && command.npcRoom === true ? placeById[destination]?.towerFloor : null;
    if (command.kind === 'move' && command.npcRoom === true && !npcRoomTripTarget(state,npcRoomFloor)) throw Error('한 번 들러 본 주민 자리만 지도에서 바로 찾아갈 수 있어.');
    const districtTrip = command.kind === 'move' && command.district !== undefined ? districtTripTarget(state,command.district)
      : rpMove?.district ? districtTripTarget(state,rpMove.district) : null;
    if (command.kind === 'move' && command.district !== undefined && districtTrip?.town !== destination) throw Error('가 본 마을의 구역만 지도에서 바로 찾아갈 수 있어.');
    applyParty(next);
    moveTo(next,destination,{commanded:Boolean(rpMove)});
    if (districtTrip) {
      // 지도에서 다른 마을의 구역을 골랐으면 도착하자마자 그 구역으로 들어간다. 막혀 있으면 어귀에 선 채 사정을 남긴다.
      const trip = enterDistrictOnArrival(next,districtTrip.id);
      if (trip) {
        next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text:trip.text,
          ...(trip.entered ? {district:trip.district} : {})});
        if (trip.entered) advanceWorldClock(next,DISTRICT_TRIP_MINUTES);
      }
    }
    if (Number.isInteger(roomFloor)) {
      // 지도에서 고른 곁방이면 도착하자마자 곁문을 연다. 들어가지 못하면 본길에 선 채로 사정을 남긴다.
      const trip = enterRoomOnArrival(next,roomFloor);
      if (trip) {
        next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text:trip.text,
          ...(trip.entered ? {specialRoom:trip.specialRoom} : {})});
        if (trip.entered) advanceWorldClock(next,ROOM_TRIP_MINUTES);
      }
    }
    if (Number.isInteger(npcRoomFloor)) {
      // 지도에서 고른 주민 자리면 도착하자마자 그 공간에 들어간다. 닫혀 있거나 교전 중이면 본길에 선 채 사정을 남긴다.
      const trip = enterNpcRoomOnArrival(next,npcRoomFloor);
      if (trip) {
        if (trip.entered && trip.npcName) includeScenePeople(next,[trip.npcName]);
        next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text:trip.text,
          ...(trip.entered ? {npcRoom:trip.npcRoom,people:[trip.npcName]} : {})});
        if (trip.entered) advanceWorldClock(next,NPC_ROOM_TRIP_MINUTES);
      }
    }
    if (firstAscent) {
      next.log.findLast(line => line.role === 'gm').text = FIRST_ASCENT_TEXT;
      next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,
        text:'첫 입탑 · 종문성의 탑문을 지나 하층 도시 노을쇠에 도착했다.',firstAscent:true});
    }
    const place = placeById[next.place];
    next.log.splice(start,0,{
      id:crypto.randomUUID(), role:'player', sceneAction:'move', travelChecked:true, text:declaration || place.name+' 이동',
      turn:next.turn, place:place.id, target:place.id,
    });
  } else if (command.kind === 'discover' || offered) {
    stageCityEncounter(next,offered?.id ?? command.discovery);
    if (offered) next.log[start].text = declaration || offered.label;
    applyParty(next);
  } else if ((rp?.relationship || trust) && !declaration && !rp.direction && !rp.quest) {
    // 수첩만 고칠 때는 대화나 시간 경과를 만들지 않는다. 한 턴으로 남겨 되감기는 가능하다.
    next.turn++;
    next.field.revision++;
    const base={turn:next.turn,place:next.place};
    const answer=trust ? trustRecord(trust) : relationshipRecord(next.player.name,rp.relationship);
    next.log.push(
      {...base,id:crypto.randomUUID(),role:'player',text:describeRpCommands(rp)+'.',
        sceneAction:'act',target:next.place,travelChecked:true,rpClockMinutes:0,audience:'player',topic:answer.topic},
      {...base,id:crypto.randomUUID(),...answer},
    );
    applyParty(next);
  } else if (command.kind === 'act' || (command.kind === 'inspect' && sceneAction(state))) {
    const place = placeById[state.place];
    const inspect = command.kind === 'inspect' || Boolean(rp?.inspect);
    const fallback = rp?.wait ? durationLabel(rp.wait)+' 동안 시간을 보낸다.'
      : rp?.quest ? (rp.quest.note ? '「'+rp.quest.note+'」 일을 의뢰로 맡기로 한다.' : '지금 나누고 있는 일을 의뢰로 맡기로 한다.')
      : rp?.party?.length ? rp.party.map(row => row.name+(row.action === 'join' ? '와 함께 가기로 한다.' : '와 여기서 헤어진다.')).join(' ')
      : '장면을 이어 간다.';
    const words = command.kind !== 'act' ? inDistrict(state)?.suggestion ?? place.suggestion
      : rp ? declaration || (inspect ? inDistrict(state)?.suggestion || place.suggestion || '주변을 꼼꼼히 살핀다.' : fallback) : command.text;
    act(next,words,place.id,{inspect});
    next.log[start].sceneAction = inspect ? 'inspect' : command.kind;
    if (command.kind === 'act') next.log[start].travelChecked = true;
    applyParty(next);
    if (rp?.wait) {
      // 「/대기」: 이 턴 전체가 적은 시간만큼 걸린다. 서술의 시간 표현으로 다시 고치지 않는다(rpWait).
      const before = formatWorldClock(state);
      advanceWorldClock(next, state.clock.elapsedMinutes + rp.wait - next.clock.elapsedMinutes);
      next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,
        text:'시간 경과 · '+before+' → '+formatWorldClock(next),rpClockMinutes:rp.wait,rpWait:true});
    }
  } else {
    throw new Error('이곳에서 진행할 수 있는 장면을 선택해 줘.');
  }
  const closure=closeOuterDungeonDuring(next,state.clock);
  if (closure) {
    const base={place:next.place,turn:next.turn};
    next.log.push(
      {...base,id:crypto.randomUUID(),role:'gm',source:'local',text:closure.prose},
      {...base,id:crypto.randomUUID(),role:'system',source:'local',text:closure.receipt,...closure.receiptMeta},
    );
  }
  const entry = next.log[start];
  if (trust) {
    entry.trustCommand=trust;
    if (!trust.lookup) next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,
      source:'local',audience:'player',trustChange:trust,text:trust.person+' · 신뢰 '+trust.previous+' → '+trust.value});
  }
  if (rp?.relationship) stageRelationshipCommand(next,entry.id,rp.relationship);
  // 「/지시」: 진행자에게만 전하는 말. 장면 글(text)에는 남기지 않고 따로 적어 둔다.
  if (rp?.direction) entry.direction = rp.direction;
  // 「/퀘스트」: 현재 대화 맥락을 실제 퀘스트(의뢰)로 등록하는 요청.
  if (rp?.quest) entry.questCommand = rp.quest.note || '';
  state.pendingReply = {
    id:entry.id, turn:next.turn,
    scene:{
      place:next.place, encounter:next.encounter, companion:next.companion, visited:next.visited, discovered:next.discovered, completed:next.completed,
      partyMembers:next.partyMembers, scenePeople:next.scenePeople, collaborators:next.collaborators,
      practice:next.practice, items:next.items, field:next.field, tower:next.tower, career:next.career, clock:next.clock,
      ...(next.player !== state.player ? {player:next.player} : {}), log:next.log.slice(start),
    },
  };
  if (command.kind === 'act' && (state.ui.draft.trim() === entry.text || (rp && state.ui.draft.trim() === typed))) {
    state.ui.draft = '';
    state.ui.cursorStart = state.ui.cursorEnd = 0;
  }
  if (!useAI) finishScene(state,entry.id);
}

function pendingState(state, id) {
  const pending = state.pendingReply;
  if (!pending || pending.id !== id) throw new Error('장면이 이미 끝났거나 다른 장면으로 넘어갔어.');
  if (!pending.scene) {
    const action = state.log.findLast(entry => entry.role === 'player');
    if (pending.turn !== state.turn || action?.id !== id || action.turn !== state.turn) {
      throw new Error('이전 장면 기록을 확인해 줘.');
    }
    return state;
  }
  if (pending.turn !== state.turn + 1) throw new Error('저장된 장면 순서를 확인해 줘.');
  return {...state, ...pending.scene, turn:pending.turn, log:state.log.concat(pending.scene.log)};
}

// 보내려다 그만둔 행동을 기록에서 완전히 지운다. 대기 장면(pendingReply.scene)은 아직 상태에 반영되지 않았으므로
// 그대로 버리면 보내기 직전으로 돌아간다. 그만둔 행동은 일지·장면·턴 수 어디에도 남지 않고, 곧바로 새 행동을 적을 수 있다.
// 예전 방식(대기 장면 없이 일지에 바로 적던 저장)은 상태가 이미 바뀌었으므로 지우지 않는다.
export function discardPendingScene(state, id) {
  const pending = state.pendingReply;
  if (!pending || pending.id !== id) throw new Error('지울 행동이 없어. 장면이 이미 끝났거나 다른 장면으로 넘어갔어.');
  if (!pending.scene) throw new Error('예전 방식으로 저장된 행동이라 지울 수 없어. 기본 서술로 마쳐 줘.');
  const entry = pending.scene.log.find(line => line.id === id);
  delete state.pendingReply;
  return {turn:pending.turn, text:entry?.text || ''};
}

export function buildSceneRequest(state, id, options) {
  return withDerivedCache(()=>buildTurnRequest(pendingState(state,id),id,options));
}

export function needsSceneModel(state,id) {
  return !hasRecordedTurnAnswer(pendingState(state,id),id);
}

export function finishScene(state, id, result) {
  const next = pendingState(state,id);
  const beforeDomain = next !== state ? captureTurnDomain(state) : null;
  upgradeLevelCurve(next);
  const stage=captureStagedScene(next,id);
  if (result !== undefined) finishAIReply(next,id,result);
  else commitLocalTurnUpdates(next,id);
  if (next !== state) {
    state.turn = next.turn;
    state.clock = next.clock;
    state.player = next.player;
    state.place = next.place;
    state.encounter = next.encounter;
    state.companion = next.companion;
    state.partyMembers = next.partyMembers;
    state.scenePeople = next.scenePeople;
    state.collaborators = next.collaborators;
    state.visited = next.visited;
    state.discovered = next.discovered;
    state.items = next.items;
    state.completed = next.completed;
    state.practice = next.practice;
    mergeChronicleForward(next.field, state.field);
    if (state.field?.worldFootprint !== undefined && next.field.worldFootprint === undefined) {
      next.field.worldFootprint = state.field.worldFootprint;
    }
    state.field = next.field;
    state.tower = next.tower;
    state.career = next.career;
    state.log = next.log;
    state.ui.target = state.ui.explorePick = state.ui.mapPick = next.place;
    state.ui.scrollTop = 0;
  }
  delete state.pendingReply;
  // A v21 reply might have been waiting on the network when the game updated.
  if (result && !next.log.findLast(line=>line.role==='player')?.travelChecked) {
    recoverSavedTravel(state,setLocation);
  }
  settleBondEvent(state,id);
  // 응답 대기 중 불러온 이전 세이브는 이때 처음 신뢰를 계산한다. 도착한 편지부터 같은 값을 쓴다.
  const migratedTrust = migrateRelationshipTrust(state);
  syncMailState(state);
  settleRanchShipping(state);
  settleGateNotes(state);
  // Finish legacy pending rewards first, then migrate both sides of a possible
  // prose replay so rewriting an old answer cannot restore the old level rule.
  if (!state.career.npcGrowth) {
    migrateNpcGrowth(state);
    if (stage) migrateNpcGrowth(stage.before);
  }
  if (!state.tower.routeBook || !state.field.scheduleBook || !state.tower.combatRules || migratedTrust) {
    initializeCombatRules(state,{preserveLegacy:true});
    restoreSchedules(state);
    restoreFloorRoutes(state);
    if (stage) {
      const previous={...state,...stage.before,log:state.log.slice(0,stage.index).concat(stage.log)};
      initializeCombatRules(previous,{preserveLegacy:true});
      migrateRelationshipTrust(previous);
      restoreSchedules(previous);
      restoreFloorRoutes(previous);
      stage.before.tower=previous.tower;
      stage.before.career=previous.career;
      stage.before.field=previous.field;
    }
  }
  delete state.ui.combatDirective;
  delete state.ui.combatPlan;
  delete state.ui.combatCombo;
  if (worldScopeOf(state) || state.field?.worldFootprint !== undefined) syncWorldFootprint(state);
  if (beforeDomain) recordTurnCheckpoint(state, beforeDomain, state.turn);
  // A v21 arrival recovered from the first answer has no staged destination to replay.
  rememberCompletedScene(state,stage?.log[0].place===state.place ? stage : null);
  // Catch up legacy saves that loaded while a reply was still pending. Recovery
  // runs after replay capture so its receipts cannot be erased by prose replay.
  recoverGuildRescueProgress(state);
}
