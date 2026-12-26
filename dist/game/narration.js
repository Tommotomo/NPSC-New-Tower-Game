import {usesManaSlots,manaSlots,manaSlotMpCost} from './mana-slots.js';
import {closeOuterDungeonDuring} from './outer-dungeons.js';
import {guildSceneContext} from './guild-gazette.js';
import {activeTowerPromptContext, canEnterFloor} from './tower-db.js';
import {effectiveStat,statGrowthView} from './stat-growth.js';
import {equipmentTotalBonuses} from './equipment-enhance.js';
import {companionHealth} from './party-health.js';
import {narratedArrival, narratedFastArrival} from './scene-travel.js';
import {expeditionBonds} from './bond-records.js';
import {characterAffinities} from './affinity.js';
import {privateConversation,asksForConfidence} from './personal-stories.js';
import {partyAffinityPerks} from './affinity-perks.js';
import {relationshipTokensForPrompt} from './gift-system.js';
import {patronagePromptContext, recentPatronageContext} from './companion-patronage.js';
import { extendLocalScene } from './local-prose.js';
import { PLACES, PRACTICE, PRESETS, placeById } from './data.js';
import { isRpFocusMode, setLocation } from './engine.js';
import { includeScenePeople, localShopkeepers, MAX_PARTY_SIZE, partyPerson, partyRoster, resolveSpeakerAlias, rosterPersonCheck, scenePerson, storyIntroduction, validPartyName } from './party.js';
import { addressedPartyName } from './party-story.js';
import { canAppearHere, encounterCasting } from './encounter-casting.js';
import { applyPartyEvents, checkVisitorArrivals, hasTravellingPartner, isNonSceneLookup, plausiblePersonName, scanScenePresence } from './party-events.js';
import { fadeQuietVisitors, includeNarratedPeople } from './presence-fade.js';
import {departurePeople, localPeopleAtDeparture} from './travel-presence.js';
import {memoriesFor} from './prior-bonds.js';
import { applyConfirmedUpdates } from './rp-updates.js';
import {playResourceValues} from './play-resources.js';
import {applyRpResources} from './rp-resources.js';
import {FIRST_VISIT_XP, RP_DISCOVERY_XP, recordRpDiscovery} from './rp-exploration.js';
import {shareNpcExperience} from './npc-rewards.js';
import {npcActivityContext} from './npc-activities.js';
import {npcProgress} from './npc-progression.js';
import {innateTree} from './companion-kits.js';
import {recordAffinityAction} from './affinity-actions.js';
import { applyQuestProgress } from './quest-progress.js';
import {isRescueId} from './guild.js';
import {applyGuildRescueProgress} from './guild-rescue-progress.js';
import { applyRpCurrency } from './rp-currency.js';
import { applyItemUpdates } from './item-updates.js';
import {dossierSubjects,fieldPrompt,speakerDossier} from './scene-projection.js';
import { fieldView } from './field-kit.js';
import {floorSceneContext} from './floor-world.js';
import {inDistrict} from './districts.js';
import {environmentalCombatModifiers} from './expedition-combat.js';
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {learnedScheduleIntel} from './event-schedules.js';
import {worldEventsPrompt} from './world-events.js';
import {jobQuestsPrompt} from './job-quests.js';
import {mailSceneSummary} from './mail.js';
import {gatePromptContext,gateSceneSummary} from './gate-notes.js';
import {annexPromptContext} from './annex.js';
import {floorRouteContext} from './floor-routes.js';
import {travelExits} from './travel-exits.js';
import {permitsMagoPresence} from './tower-npc.js';
import {allowsSceneInitiative, sceneInvitation} from './scene-initiative.js';
import { readChoicePair } from './choices.js';
import { castPerson, characterSpeechSamples, mentionedPeople, offstageReferences } from './cast-library.js';
import {cityNpc,cityNpcHere,kuduniRecognition,metCityNpc} from './city-npcs.js';
import { castCanon } from './cast-canon-data.js';
import { isPlayerPrivateEntry, recallScenes, sceneSpeaker, turnWitnessesByTurn } from './scene-memory.js';
import {storyChaptersForPrompt, characterMemoriesForPrompt} from './chapter-memory.js';
import {activeRomanticPartners, isMemoryRecallQuery, recallRomanticArchiveForPrompt, romanticMemoriesForPrompt} from './romantic-memory.js';
import { profileModelLimit, PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS } from './player-profile.js';
import { cityLoreForScene, cityName } from './city-lore.js';
import { localSceneRule } from './town-climate.js';
import { affiliationSceneRule } from './affiliations.js';
import { personalArcSceneRule } from './personal-arcs.js';
import { flawTriggerSceneRule } from './flaw-triggers.js';
import { rivalSceneRule } from './rival-routes.js';
import { enterpriseSceneRule } from './home-enterprise.js';
import { towerAnomalySceneRule } from './tower-anomalies.js';
import {buildSceneInstructions} from './scene-instructions.js';
import {readSceneObject} from './scene-response.js';
import {validateStructuredScene} from './scene-schema.js';
import {confirmedEvidence} from './rp-evidence.js';
import {advanceWorldClock, alignNarratedSceneDate, calendarDayIndex, formatWorldClock, recordedTurnMinutes, resolveNarratedClockAdvance, travelMinutes, WORLD_MINUTES, worldTime, worldWeather} from './world-clock.js';
import {syncCharacterLevel,getJobView} from './job-system.js';
import {activeVow} from './vow-data.js';
import { CAMPAIGN_OPENING, campaignOpeningTitle } from './campaign-opening.js';
import {catPromptContext} from './cats.js';
import {ranchPromptContext} from './ranch.js';
import {animalFamilyPromptContext} from './animal-family-context.js';
import {homePromptContext} from './home-city.js';
import {sharedWorldPromptContext} from './account-world.js';
import {effectiveSceneLimit, profileExcerpt, SCENE_LIMIT, SYSTEM_LIMIT} from './model-limits.js';
import {recallProfile, profileForTurn, focusedExcerpt} from './profile-memory.js';


const narrativeRole = role => role === 'gm' || role === 'companion';
const clip = (value, limit) => String(value ?? '').slice(0, limit);

function campaignResponse(aftermath) {
  return aftermath.find(line=>narrativeRole(line.role) && line.topic?.startsWith('campaign.') && line.topic!==CAMPAIGN_OPENING.topic);
}

function activeTurn(state, id, proseOnly=false) {
  const index = state.log.findLastIndex(entry => entry.role === 'player' && entry.id === id);
  const player = state.log[index];
  if (!player || player.answerDeleted || player.turn !== state.turn || player.place !== state.place) return null;
  const aftermath = state.log.slice(index + 1);
  const isStale = aftermath.some(entry =>
    entry.turn !== player.turn || entry.role === 'player' ||
    entry.source === 'ai' && entry.replyTo === id && (!proseOnly || narrativeRole(entry.role))
  );
  return isStale ? null : { index, player, aftermath };
}

function recentHistory(state, end, witnessMap, presentRomanticSet = null) {
  const log = state.log;
  const turns = [];
  let group;
  let spokenCount, recordCount;
  let privateSheetTurn = false;
  let chosenOpening = false;
  for (let i = end - 1; i >= 0; i--) {
    const entry = log[i];
    // 예전 버전이 삽입한 인연 설정은 일지에 보존하되 실제 대화로 다시 전달하지 않는다.
    if (entry.topic==='recall.priorBond') continue;
    if (group?.turn !== entry.turn) {
      if (turns.length === 12) break;
      privateSheetTurn = false;
      chosenOpening = false;
      spokenCount = recordCount = 0;
      group = { turn: entry.turn, place: placeById[entry.place]?.name, witnesses: witnessMap.get(entry.turn) || [], entries: [] };
      turns.unshift(group);
    }
    if (entry.campaignStart && entry.openingChoice) chosenOpening = true;
    if (chosenOpening && entry.partyAction==='leave') continue;
    if (entry.role==='gm' && entry.topic==='player.sheet') privateSheetTurn = true;
    // A group encounter may end in several receipts. Reserve space for the
    // actual exchange, including individual speakers, before trimming history.
    if (entry.role === 'companion' && ++spokenCount > 6) continue;
    if (['roll','system'].includes(entry.role) && ++recordCount > 6) continue;
    // Keep the ending as well as the opening. A short follow-up often refers
    // to the last sentence, especially after a long scene.
    const limit = turns.length <= 2 ? 2000 : 240;
    const text = entry.text.length <= limit ? entry.text :
      entry.text.slice(0, limit / 2) + ' … ' + entry.text.slice(-limit / 2);
    const speaker = entry.role === 'player' || entry.role === 'companion' ? sceneSpeaker(entry,state) : entry.speaker;
    group.entries.unshift({ role: entry.role, ...(speaker ? {speaker} : {}), text,
      ...(text!==entry.text ? {excerpted:true} : {}),
      ...(isPlayerPrivateEntry(entry, privateSheetTurn) ? {audience:'player'} : {}) });
    // The selected campaign opening starts a new conversation. Older
    // training dialogue can still be recalled by a later player question.
    if (entry.role==='player' && entry.sceneAction==='start-campaign' && entry.partyStart) break;
  }
  const currentPlace=placeById[state.place]?.name;
  const recent=turns.slice(-2);
  const seen=new Set(recent.flatMap(t=>t.entries.map(e=>JSON.stringify([e.role,e.speaker,e.text,e.audience]))));
  // Keep the latest exchange across a move. Earlier unrelated locations are
  // available through attributed recall. Recurring automated prose needs only
  // its most recent occurrence, with the original speaker and audience.
  const earlier=[];
  let romanticCrossPlace = 0;
  for (const turn of turns.slice(0,-2).reverse()) {
    const crossPlace = turn.place !== currentPlace;
    const keepForRomantic = crossPlace && presentRomanticSet?.size > 0
      && romanticCrossPlace < 4
      && turn.witnesses.some(name => presentRomanticSet.has(name));
    if (crossPlace && !keepForRomantic) continue;
    if (keepForRomantic) romanticCrossPlace++;
    const entries=turn.entries.filter(entry=>{
      const key=JSON.stringify([entry.role,entry.speaker,entry.text,entry.audience]);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (entries.length) earlier.unshift({...turn,entries});
  }
  return [...earlier,...recent];
}

// Keep an earlier actual exchange available even after the rolling 12-turn
// window crosses it. Never forward storage IDs, private notes or proposed choices.
function recalledExchanges(state, words, previousTurns, thisTurn, witnessMap, presentRomanticNames = []) {
  const beforeTurn=previousTurns.at(-2)?.turn ?? previousTurns.at(-1)?.turn ?? thisTurn;
  const included=new Map(previousTurns.map(turn=>[turn.turn,turn.entries]));
  const hasRomantic = presentRomanticNames.length > 0;
  const deepRecall = hasRomantic && isMemoryRecallQuery(words);
  const recallCap = deepRecall ? 6 : 4;
  const snippetLength = deepRecall ? 320 : (hasRomantic ? 260 : 240);
  const maxEntries = 3;
  return recallScenes(state,words,{
    beforeTurn,
    limit:recallCap+included.size,
    snippetLength,
    maxEntries,
    includeRecent:false,
    ...(hasRomantic ? {preferredWitnesses: presentRomanticNames, witnessMap} : {}),
  })
    .map(record=>({...record,entries:record.entries.filter(line=>!included.get(record.turn)?.some(prior=>
      prior.role===line.role && (!prior.speaker || prior.speaker===line.speaker) && prior.text.includes(line.text)))}))
    .filter(record=>record.entries.length).slice(0,recallCap)
    .map(({turn,placeName,people,entries})=>({
      turn,place:placeName,witnesses:witnessMap.get(turn) ?? people ?? [],
      entries:entries.map(({role,speaker,text,excerpted,audience})=>({role,speaker,text,excerpted,...(audience ? {audience} : {})})),
    }));
}

function recentCityEncounters(state, turn, place, {campaignStart, recalledTurns, present, witnessMap}) {
  const expedition = placeById[place].towerFloor != null;
  if (!expedition && !cityName(place)) return [];
  const seen = new Set();
  const encounters = [];
  for (let i=state.log.length-1; i>=0 && encounters.length<10; i--) {
    const entry=state.log[i];
    // A promise can be made in one town and fulfilled in another. Only
    // receipts for actual events are eligible, in most-recent-first order.
    if (entry.turn < turn && entry.role==='system' && entry.cityEvent && !seen.has(entry.cityEvent)
        && (entry.place === place || !expedition && (campaignStart || recalledTurns.has(entry.turn) || entry.people?.some(name=>present.includes(name))))) {
      seen.add(entry.cityEvent);
      const people = [...new Set([...(Array.isArray(entry.people) ? entry.people : []), ...(witnessMap?.get(entry.turn) || [])])];
      encounters.push({turn:entry.turn,place:placeById[entry.place]?.name,atCurrentPlace:entry.place===place,people,text:clip(entry.text,320)});
    }
  }
  return encounters;
}

function confirmedRelationships(state, declaration, names) {
  const matches = [];
  const seen = new Set();
  for (let index=state.log.length-1; index>=0; index--) {
    const entry = state.log[index];
    if (entry.role!=='system') continue;
    const change = entry.rpChange;
    const giftRel = entry.giftAction?.relationSet && typeof entry.giftAction.person === 'string'
      ? {person: entry.giftAction.person, value: entry.giftAction.relationSet}
      : null;
    const person = change?.field==='relationship' && typeof change.person==='string' ? change.person : giftRel?.person;
    const value = change?.field==='relationship' ? change.value : giftRel?.value;
    if (!person || !value || seen.has(person)) continue;
    if (!names.has(person) && !declaration.includes(person)) continue;
    seen.add(person);
    matches.push({person,relationship:clip(value,160),turn:entry.turn});
    if (matches.length===8) break;
  }
  return matches;
}

const towerCities = new Set(['redforge','sailport','floodgarden', ...PLACES.filter(place=>place.towerFloor > 0).map(place=>place.id)]);

function journeyContext(state,current) {
  const opening = state.log[0];
  const moved = ['move','start-campaign'].includes(current.player.sceneAction);
  // In a pending move, visited already includes its staged destination. Earlier
  // travel must come from other visited cities or the log before that move.
  const earlierTowerVisit = state.visited.some(id=>towerCities.has(id) && (!moved || id!==current.player.place))
    || moved && state.log.some((line,i)=>i<current.index && towerCities.has(line.place));
  const journey = {earlierTowerVisit};
  if (opening?.turn===0 && placeById[opening.place]) {
    journey.opening = {turn:0,place:placeById[opening.place].name};
    if (current.player.turn===1 && opening.place==='bellgate' && opening.topic===CAMPAIGN_OPENING.topic) {
      journey.opening.title = campaignOpeningTitle(state,0);
    }
  }
  if (moved) {
    const from = state.log[current.index-1]?.place;
    if (placeById[from] && from!==current.player.place) journey.selectedMove = {from:placeById[from].name,to:placeById[current.player.place].name};
  }
  return journey;
}

export function playerContext(actor, level, excerptFor=profileExcerpt) {
  const sheet = {}, excerptedFields = [];
  const project = (field,value) => {
    const text=String(value ?? '');
    const excerpt=excerptFor(text,profileModelLimit(field),field.key);
    if (excerpt!==text) excerptedFields.push(field.key==='description' ? 'profile' : field.key);
    return excerpt;
  };
  for (const field of SHEET_FIELDS) {
    if (actor.sheet?.[field.key]) sheet[field.key] = project(field,actor.sheet[field.key]);
  }
  for (const [group, fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    const supplied = fields.filter(({key}) => Number.isInteger(actor.sheet?.[group]?.[key]));
    if (supplied.length) sheet[group] = Object.fromEntries(supplied.map(({key})=>[key,actor.sheet[group][key]]));
  }

  const basic = Object.fromEntries(PROFILE_FIELDS.map(field=>[field.key,project(field,actor[field.key])]));
  let profile = basic.description;
  const preset = PRESETS.find(person=>person.id===actor.presetId);
  if (profile && profile===preset?.description && preset.descriptionFields) {
    // A supplied replacement for one facet supersedes that sentence of the
    // preset. Keep the remaining original sentences, including their wording.
    profile = profile.split(/(?<=[.!?])\s+/u)
      .filter((sentence,index)=>!preset.descriptionFields[index]?.some(key=>sheet[key])).join(' ');
  }
  if (Object.values(sheet).includes(profile)) profile = '';
  return {name:basic.name,...(basic.gender ? {gender:basic.gender} : {}),level,profile,
    ability:basic.ability,bio:basic.bio,origin:basic.origin,...(Object.keys(sheet).length ? {sheet} : {}),
    ...(excerptedFields.length ? {excerptedFields} : {})};
}

function sceneRoster(state, current, roster, chosenOpening, dossier) {
  const words = current.player.text;
  // Prioritize people the declaration addresses in very large player-created parties.
  const relevant = (names, limit) => {
    if (names.length <= limit) return names;
    const mentioned = names.filter(name=>words.includes(name) || name===state.encounter || name===state.companion);
    return [...new Set([...mentioned,...names.slice(-limit)])].slice(0,limit);
  };
  const present = relevant(roster.present,28);
  const remaining = new Set(present);
  const priorTies = [];
  for (const name of present) {
    remaining.delete(name);
    for (const tie of castPerson(name)?.relationships || []) {
      if (remaining.has(tie.name)) priorTies.push({people:[name, tie.name], note:tie.note});
    }
  }
  const otherVoices = relevant(present,8).map(name=>partyPerson(name,state));
  if (priorTies.length) {
    const bonds = expeditionBonds(state);
    for (const tie of priorTies) {
      const record = bonds.find(bond=>tie.people.every(name=>bond.people.includes(name)));
      if (record) tie.expedition = record.note;
    }
  }
  const voices = otherVoices.flatMap(person=>{
    if (person.expedition && person.group) {
      if (person.name === state.encounter || person.name === state.companion) return [];
      return [{name:person.name,gender:person.gender,role:person.role,group:person.group,appearance:person.appearance,behavior:person.manner}];
    }
    if (!person.canon) {
      const introduction = storyIntroduction(state,person.name)?.evidence;
      if (!introduction && !person.expedition && !person.progression) return [];
      return [{name:person.name,...(person.expedition ? {gender:person.gender,role:person.role} : {}),
        ...(person.progression ? {progression:person.progression} : {}),
        ...(introduction ? {introduction:clip(introduction,240)} : {})}];
    }
    if (person.name===state.encounter || person.name===state.companion) return [];
    if (dossier.fullNames.has(person.name)) return [speakerDossier(person,dossier)];
    return [{name:person.name,gender:person.gender,...(person.age ? {age:person.age} : {}),role:person.role,progression:person.progression,behavior:clip(person.manner,140)}];
  });
  return {present,travellers:roster.travellers,helpers:relevant(roster.helpers,20),
    partyCapacity:{maximum:MAX_PARTY_SIZE,occupied:roster.travellers.length+1,open:MAX_PARTY_SIZE-1-roster.travellers.length},
    known:chosenOpening ? [] : relevant(roster.known,12),voices,priorTies};
}

// 이번 방문에서 도시 사건으로 만난 현장 사람(엑스트라 포함). 화자 이름 잇기에만 쓴다.
function localEventPeople(state) {
  const names = new Set();
  const log = state.log || [];
  for (let i = log.length - 1; i >= 0; i--) {
    const line = log[i];
    if (line.place !== state.place) break;
    if (line.role === 'system' && line.cityEvent && Array.isArray(line.people)) for (const name of line.people) names.add(name);
  }
  return [...names];
}

function activeVoiceGuide(state,{companion, fellowTraveller, roster, casting, addressed, extraNames = []}) {
  const names = [];
  const seen = new Set();
  const push = name => {
    if (typeof name !== 'string' || !name || seen.has(name)) return;
    seen.add(name);
    names.push(name);
  };
  // Keep speaker order stable across turns in the same scene for prompt prefix caching.
  // Only prioritize addressed when a large crowd would otherwise push them past the 8-entry cap.
  push(companion?.name);
  push(fellowTraveller?.name);
  for (const name of roster?.present || []) push(name);
  push(addressed);
  for (const candidate of casting?.candidates || []) push(candidate?.name);
  for (const name of extraNames) push(name);
  const entryFor = name => {
    const memory = kuduniRecognition(state,name);
    const person = castPerson(name) || metCityNpc(state,name) || (memory && cityNpcHere(state,name) && cityNpc(name));
    if (!person) return null;
    const speech = characterSpeechSamples(person);
    const {voice,nonverbal} = person.profile;
    if (!speech.length && !nonverbal) return null;
    const direction = memory ? voice+' '+memory+' 눈앞의 등반자가 바로 그 오데트다. 그날을 물으면 이름을 처음 들었을 때처럼 입을 소리 없이 세 번 달싹인다.' : voice;
    return {name,speech,...(direction ? {direction} : {}),...(nonverbal ? {nonverbal:true} : {})};
  };
  const guide = [];
  for (const name of names) {
    const entry = entryFor(name);
    if (entry) guide.push(entry);
    if (guide.length >= 8) break;
  }
  if (addressed && !guide.some(entry => entry.name === addressed)) {
    const entry = entryFor(addressed);
    if (entry) {
      if (guide.length >= 8) guide[guide.length - 1] = entry;
      else guide.push(entry);
    }
  }
  return guide;
}

// JSON escaping can turn a single valid input character into six wire
// characters. Under that exceptional pressure retain attributed excerpts of
// long text while keeping the current declaration, stats and dice intact.
function fitLongText(scene, systemLength, prompt, limit, protectedKey) {
  const candidates = (scene.previousTurns.at(-1)?.entries || []).map(entry=>({entry,key:'text'}));
  for (const quest of [...scene.fieldKit.quests,...scene.fieldKit.offers]) {
    candidates.push({entry:quest,key:'objective'});
    for (const key of (quest.remainingSteps || []).keys()) candidates.push({entry:quest.remainingSteps,key,owner:quest});
  }
  for (const {key} of SHEET_FIELDS) {
    if (key!==protectedKey && scene.player.sheet?.[key]) candidates.push({entry:scene.player.sheet,key});
  }
  for (const key of ['profile','bio','ability','origin']) {
    if (key!==protectedKey && scene.player[key]) candidates.push({entry:scene.player,key});
  }
  while (systemLength + prompt.length > limit) {
    const longest = candidates.filter(({entry,key})=>typeof entry[key]==='string' && entry[key].length > 48)
      .sort((a,b)=>JSON.stringify(b.entry[b.key]).length - JSON.stringify(a.entry[a.key]).length)[0];
    if (!longest) break;
    const {entry,key,owner} = longest;
    const value = entry[key];
    const over = systemLength + prompt.length - limit;
    const keep = Math.max(44,Math.min(value.length-8,
      Math.floor(value.length*(1-over/JSON.stringify(value).length))));
    const head = Math.ceil(keep/2);
    entry[key] = value.slice(0,head)+' … '+value.slice(-(keep-head));
    if (entry === scene.player.sheet || entry === scene.player) {
      scene.player.excerptedFields ??= [];
      if (!scene.player.excerptedFields.includes(key)) scene.player.excerptedFields.push(key);
    } else (owner || entry).excerpted = true;
    prompt = JSON.stringify(scene);
  }
  return prompt;
}

export function buildTurnRequest(staged, playerEntryId, {proseOnly=false, reserveTotal=0, reserveSystem=0}={}) {
  const current = activeTurn(staged, playerEntryId, proseOnly);
  if (!current) throw new Error('이 행동은 이미 처리됐거나 다음 턴으로 넘어갔어.');
  const expeditionRecord=current.aftermath.find(line=>line.expeditionBackground);
  if (expeditionRecord) return {system:'직접 확인한 원정 인물 기록을 그대로 전달한다.',
    prompt:JSON.stringify({thisTurn:{background:expeditionRecord.text}})};
  const atlasRecord = current.aftermath.find(line=>line.topic==='atlas.record');
  if (atlasRecord) return {system:'발견 도감에 확정된 답변만 전달한다.',prompt:JSON.stringify({thisTurn:{atlasRecord:atlasRecord.text}})};
  const turnBaseMinutes = proseOnly ? null : narratedTurnMinutes(staged,current);
  const declaration = turnBaseMinutes === null ? null : resolveNarratedClockAdvance(staged.clock,current.player.text,{turnBaseMinutes});
  const state = declaration?.calendarKind
    ? {...staged,clock:{...staged.clock,elapsedMinutes:declaration.targetElapsed}}
    : staged;
  const actor = state.player;
  const career = getJobView(state);
  const here = placeById[current.player.place];
  const target = placeById[current.player.target] || here;
  const chosenOpening = current.player.sceneAction==='start-campaign' && !!current.player.partyStart;
  const events = current.aftermath.filter(entry => entry.role === 'roll' || (entry.role === 'system' && !(chosenOpening && entry.partyAction==='leave')))
    .map(entry => entry.role === 'roll'
      ? { type: 'roll', die: entry.die, bonus: entry.bonus, total: entry.total, difficulty: entry.difficulty, success: entry.success, detail: clip(entry.text, 240) }
      : { type: 'event', detail: clip(entry.text, 240), itemId: entry.itemId, quantity: entry.quantity,
        ...(entry.combatHit ? {combatHit:entry.combatHit} : {}),
        ...(entry.enemyStrike ? {enemyStrike:entry.enemyStrike} : {}),
        ...(entry.combatTactic ? {combatTactic:entry.combatTactic} : {}),
        ...(entry.combatRound ? {combatRound:{round:entry.combatRound.round,enemy:entry.combatRound.enemy,intent:entry.combatRound.intent,
          order:entry.combatRound.events.filter(row=>!['gauge','idle','vow','relic','stat','zone'].includes(row.kind)).map(row=>({stage:row.stageLabel,actor:row.actor,action:row.label,
            ...(row.target?{target:row.target}:{}),...(row.damage?{damage:row.damage}:{}),...(row.heal?{heal:row.heal}:{}),...(row.cost?{cost:row.cost}:{}),
            ...(row.note?{note:row.note}:{}),...(row.kind==='skipped'?{skipped:true}:{})})),
          enemyHp:entry.combatRound.enemyHp,victory:entry.combatRound.victory,...(entry.combatRound.combo?{combo:entry.combatRound.combo}:{}),
          ...(entry.combatRound.nextIntent?{nextIntent:entry.combatRound.nextIntent}:{})}} : {}),
        ...(entry.recoveryAction ? {recoveryAction:entry.recoveryAction} : {}),
        ...(entry.scheduleEvent ? {scheduleEvent:entry.scheduleEvent} : {}),
        ...(entry.floorRoute ? {floorRoute:entry.floorRoute} : {}),
        ...(entry.routeEvidence ? {routeEvidence:entry.routeEvidence} : {}),
        ...(entry.routeSupport ? {routeSupport:entry.routeSupport} : {}),
        ...(entry.jobQuest ? {jobQuest:entry.jobQuest} : {}),
        ...(entry.jobSkill ? {jobSkill:entry.jobSkill} : {}),
        ...(entry.cityEvent ? {people:entry.people} : {}), ...(entry.campaignStart ? {campaignStart:true} : {}) });
  // A staged turn locks controls until save. Its ledger still describes the
  // shop and quest rules at the destination once the reply is committed.
  const unlocked = {...state,pendingReply:null};
  const field = fieldView(unlocked);
  const sheetInquiry = current.aftermath.some(line=>line.topic==='player.sheet');
  const roster = partyRoster(state);
  const relationshipCommand = current.aftermath.find(line=>line.relationshipCommand)?.rpChange;
  const presentForMemory = [...new Set([state.encounter, state.companion, ...roster.present].filter(Boolean))];
  const romanticPartnersMap = !sheetInquiry && !chosenOpening
    ? activeRomanticPartners(state, {sameTurnCommand: relationshipCommand})
    : new Map();
  const presentRomanticNames = presentForMemory.filter(name => romanticPartnersMap.has(name));
  const presentRomanticSet = new Set(presentRomanticNames);
  const extendedMemory = presentRomanticNames.length > 0;

  const witnessMap = turnWitnessesByTurn(state, current.index, {isTrackedVisitor: rosterPersonCheck(state)});
  const previousTurns = chosenOpening ? [] : recentHistory(state,current.index,witnessMap,presentRomanticSet);
  const publicContext = previousTurns.slice(-3).map(turn=>({
    ...turn,entries:turn.entries.filter(entry=>entry.audience!=='player'),
  }));
  const leftBehind = departurePeople(state);
  // Do not introduce a new bystander during a private exchange, even in free RP.
  const addressed = addressedPartyName(state,current.player.text);
  const privateQuestion=!sheetInquiry && asksForConfidence(current.player.text,addressed || state.encounter || state.companion);
  const cast = privateQuestion && roster.present.length===1
    ? {mode:'none',candidates:[],allowLocal:false} : encounterCasting(unlocked,current,leftBehind);
  const casting = {...cast,candidates:cast.candidates.map(({speech,...candidate})=>candidate)};
  const city = cityName(here.id);
  const arrival = ['move','start-campaign'].includes(current.player.sceneAction);
  const cityLore = sheetInquiry ? [] : cityLoreForScene(current.player.text,{
    cityId:here.id,previousWords:publicContext.at(-1)?.entries.map(x=>x.text).join(' ') ?? '',
  });
  const expedition = Boolean(here.zoneId);
  const words=current.player.text;
  const mapInquiry=/지도|행선지|방문한|지나온|다녀온|어디까지|갈\s*수\s*있|경로|어느\s*길/u.test(words);
  const survey=expedition && /도감|관찰\s*기록|생태|전리품|구역\s*기록/u.test(words);
  const dossier={fullNames:dossierSubjects(state,current,addressed),subjects:new Set(roster.present),words};
  const freeAction=!current.player.sceneAction || current.player.sceneAction==='act';
  const recalledScenes=freeAction ? recalledExchanges(state,words,previousTurns,current.player.turn,witnessMap,presentRomanticNames) : [];
  const {storyChapters, recalledChapters, earlierChapterIndex} = !sheetInquiry && !chosenOpening
    ? storyChaptersForPrompt(state, {
        beforeTurn: current.player.turn,
        query: freeAction ? words : '',
        romanticNames: presentRomanticNames,
        separateRecalled: true,
      })
    : {storyChapters: [], recalledChapters: [], earlierChapterIndex: []};
  const characterMemories = !sheetInquiry && !chosenOpening
    ? characterMemoriesForPrompt(state, presentForMemory, {
        beforeTurn: current.player.turn, addressed,
        sameTurnCommand: relationshipCommand,
        query: freeAction && !current.aftermath.some(line=>line.topic==='cast.record') ? words : '',
      })
    : [];
  // 캐시 가능한 초압축 불변 연인 앵커(query·턴 수에 무관하게 바이트 단위 고정)
  const romanticMemories = !sheetInquiry && !chosenOpening && presentRomanticNames.length
    ? romanticMemoriesForPrompt(state, presentRomanticNames, {
        beforeTurn: current.player.turn,
        sameTurnCommand: relationshipCommand,
        compact: true,
      })
    : [];
  // 대화 키워드나 회상 단서가 닿을 때만 뒷부분(volatile tail)에 실리는 온디맨드 옛 장 아카이브
  const recalledRomanticArchive = !sheetInquiry && !chosenOpening && freeAction && presentRomanticNames.length
    ? recallRomanticArchiveForPrompt(state, presentRomanticNames, {
        beforeTurn: current.player.turn,
        query: words,
        sameTurnCommand: relationshipCommand,
        maxLines: 4,
      })
    : [];
  const weather = state.clock ? worldWeather(state) : null;
  const combatEnv = expedition ? environmentalCombatModifiers(state) : null;
  const combatNow = combatEngaged(state) || events.some(e => e.combatHit || e.enemyStrike || e.combatTactic || e.combatRound);
  // 전직 정보만으로는 설명되지 않는 동료의 전투 수단. 실제 행동과 수치는 해당 라운드의 기록을 따른다.
  const innateCombat=[];
  if (expedition || combatNow || /스킬|전투|싸우|공격|기술|이능|독심|정신\s*감응/u.test(words)) {
    for (const name of presentForMemory) {
      const tree=innateTree(name);
      if (!tree) continue;
      const level=npcProgress(state,name).level;
      const skills=tree.paths.map(({name,action,upgrade})=>name+' — '+action+
        (level>=upgrade.level ? ' '+upgrade.name+' · '+upgrade.bonus : ''));
      innateCombat.push({name,skills,limit:tree.limit});
    }
  }
  const healthInquiry = /체력|HP|상처|부상|다쳤|치료|회복|휴식|피로/iu.test(words);
  const growthRelevant = combatNow || expedition || /성장|수련|훈련|레벨|경험치|능력치|스탯|숙련|전투|강해/u.test(words);
  const allPartyHealth = roster.travellers
    .map(name => {
      const h = companionHealth(state, name);
      return h ? {name, hp: h.current, maxHp: h.maximum} : null;
    })
    .filter(Boolean);
  const partyMembersHealth = (combatNow || expedition || healthInquiry)
    ? allPartyHealth
    : allPartyHealth.filter(entry => entry.hp < entry.maxHp);
  const activePerks = partyAffinityPerks(state);
  const animalFamily = !sheetInquiry && animalFamilyPromptContext(state,{present:roster.present,words});

  // Precompute sub-structures so scene keys can be ordered strictly from
  // static/session-stable prefix to per-turn volatile suffix for prompt caching.
  const sceneRosterObj = sceneRoster(state,current,roster,chosenOpening,dossier);
  if (leftBehind.length) sceneRosterObj.leftBehind=leftBehind.slice(0,28);
  const accounts = roster.present.flatMap(speaker=>{
    const testimony = castPerson(speaker)?.profile.testimony;
    return testimony?.length ? [{speaker,testimony}] : [];
  });
  if (accounts.length) sceneRosterObj.witnessAccounts = accounts;

  const companionObj = speakerDossier(scenePerson(state),dossier);
  const fellowTravellerObj = state.encounter && state.companion && state.encounter!==state.companion
    ? speakerDossier(partyPerson(state.companion,state),dossier) : null;

  const equippedGear = field.equipment.filter(slot => slot.item).map(slot => ({
    slot: slot.label,
    name: slot.item.name,
    ...(slot.item.baseStatsSummary ? {baseStats: slot.item.baseStatsSummary} : {}),
    ...(slot.item.enhancement ? {enhance: slot.item.enhancement.level, bonus: slot.item.enhancement.summary} : {}),
  }));
  const effectiveStats = Object.fromEntries(
    STAT_FIELDS.map(({key}) => [key, effectiveStat(state, key)]).filter(([, value]) => value !== null)
  );
  const equipBonuses = equipmentTotalBonuses(state);
  const growth = statGrowthView(state);
  // 사적인 시트 조회나 자동 이동 문구를 다음 장면의 대화로 검색하지 않는다.
  const profileTurn=freeAction && !chosenOpening && !current.aftermath.some(line=>line.topic==='cast.record');
  const last=publicContext.at(-1);
  const profileMatch=profileTurn ? recallProfile(actor,{
    query:words, addressed, present:presentForMemory, includeHome:!sheetInquiry,
    recent:!sheetInquiry && last?.place===here.name ? last.entries
      .filter(e=>narrativeRole(e.role)).map(e=>e.text).join(' ') : '',
  }) : null;
  const projectProfile=profileTurn ? profileForTurn(profileMatch) : profileExcerpt;
  const protectedKey=profileMatch?.key==='description' ? 'profile' : profileMatch?.key;
  const playerObj = {
    ...playerContext(actor,career.level,projectProfile),
    ...(state.career?.stage ? {career:{level:career.level,title:career.title,weapon:career.equippedWeapon,skills:career.skills.map(s=>s.name),lastUse:career.lastUse,
      // 직업을 둘 이상 배웠을 때만 한 줄로 알린다. 지금 쓰는 직업에 (지금)을 붙인다.
      ...(career.roster.learned.length>1 ? {learnedJobs:career.roster.learned.map(row=>row.title+(row.active ? '(지금)' : '')).join(' · ')} : {})}} : {}),
    // 등반 서약은 등반자가 스스로 건 제약이다. 연인·혼인의 서약과 다른 것이라 이름을 붙여 한 줄로만 알린다.
    ...(activeVow(state.career) ? {climbingVow:activeVow(state.career).name+'(등반 서약) · '+activeVow(state.career).limit} : {}),
    ...(equippedGear.length ? {equipped: equippedGear} : {}),
    ...(Object.keys(equipBonuses).length ? {equipmentBonuses: equipBonuses} : {}),
    ...(growth.earned>0
      ? {statGrowth:{available:growth.available,allocated:growth.allocated,
          effective:Object.fromEntries(STAT_FIELDS.map(({key})=>[key,effectiveStat(state,key)]))}}
      : (Object.keys(effectiveStats).length ? {effectiveStats} : {})),
    ...(!sheetInquiry && freeAction ? {vitals:playResourceValues(state),...(usesManaSlots(state)?{manaSlots:{...manaSlots(state),costs:Object.fromEntries([1,2,3].map(count=>[count,manaSlots(state).current>=count?manaSlotMpCost(state,count):null]))}}:{})} : {}),
  };

  const relTokens = relationshipTokensForPrompt(state, roster.present);
  const patronageNotes = patronagePromptContext(state, roster.present);
  const recentPatronage = !sheetInquiry ? recentPatronageContext(state, roster.present, current.index) : null;
  const worldEventsObj = !sheetInquiry ? worldEventsPrompt(state) : {};
  const jobQuestsObj = !sheetInquiry ? jobQuestsPrompt(state, {present: roster.present, travellers: roster.travellers, words}) : {};
  const guildObj = !sheetInquiry ? guildSceneContext(state) : {};
  const learnedRoutes = learnedScheduleIntel(state);
  const floorRouteObj = floorRouteContext(state);
  const localRuleText = !sheetInquiry ? localSceneRule(state) : null;
  const secretRuleText = !sheetInquiry
    ? [affiliationSceneRule(state), personalArcSceneRule(state), flawTriggerSceneRule(state), rivalSceneRule(state), enterpriseSceneRule(state), towerAnomalySceneRule(state)].filter(Boolean).join(' ') || null
    : null;
  const homeCityText = !sheetInquiry ? homePromptContext(state,projectProfile) : null;
  const catText = !sheetInquiry ? catPromptContext(state) : null;
  const ranchText = !sheetInquiry ? ranchPromptContext(state,{present:roster.present}) : null;
  const mailText = !sheetInquiry ? mailSceneSummary(state, {addressed, words}) : null;
  const gateNotesText = !sheetInquiry ? gateSceneSummary(state, presentForMemory, words) : null;
  const gateVisitObj = !sheetInquiry ? gatePromptContext(state) : null;
  const annexVisitObj = !sheetInquiry ? annexPromptContext(state) : null;
  const sharedWorldObj = !sheetInquiry ? sharedWorldPromptContext(state, {
    present: presentForMemory,
    words: current.player.text,
    previousWords: publicContext.at(-1)?.entries.map(x => x.text).join(' ') ?? '',
  }) : null;

  const activityScope = [...new Set([...roster.present, ...roster.travellers, ...roster.known.filter(name => words.includes(name))])];
  const npcActivities = activityScope
    .map(name=>({name,...npcActivityContext(state,name)}))
    .filter(entry=>entry.current || entry.recent)
    .slice(0, 8);

  const presentWithMerchants = [...new Set([...roster.present, ...localShopkeepers(state.place)])];
  const addressedTo = !sheetInquiry && presentWithMerchants.includes(addressed) ? addressed : null;
  const voiceGuide = !sheetInquiry ? activeVoiceGuide(state,{
    companion: companionObj,
    fellowTraveller: fellowTravellerObj,
    roster: sceneRosterObj,
    casting,
    addressed: addressedTo,
    extraNames: [
      ...(words.includes('쿠두니') && kuduniRecognition(state,'쿠두니') ? ['쿠두니'] : []),
      ...(jobQuestsObj.jobQuests || []).filter(q => q.here && !q.viaNote && (roster.present.includes(q.issuer) || words.includes(q.issuer))).map(q => q.issuer),
      ...(jobQuestsObj.jobQuestOffers || []).filter(q => roster.present.includes(q.issuer) || words.includes(q.issuer)).map(q => q.issuer),
      ...(isRpFocusMode(state) ? mentionedPeople(words, actor.name, {includeCompanion: true}).map(p => p.name) : []),
    ],
  }) : [];

  const offstageObj = sheetInquiry ? {people:[]} : offstageReferences(current.player.text,publicContext,actor.name,
    [...roster.present,...casting.candidates.map(person=>person.name)],state,{fullNames:dossier.fullNames,relationshipFocus:roster.present});
  const relatedNames = new Set([...roster.present,...offstageObj.people.map(person=>person.name)]);
  if (current.player.trustCommand) relatedNames.add(current.player.trustCommand.person);
  if (relationshipCommand) relatedNames.add(relationshipCommand.person);
  const priorBonds=sheetInquiry ? [] : memoriesFor(actor,[addressedTo,state.encounter,state.companion,
    ...roster.present,...casting.candidates.map(row=>row.name).filter(name=>words.includes(name))]);
  const confirmedRels = confirmedRelationships(state,current.player.text,relatedNames);
  const affinities = characterAffinities(state);
  const listener=addressed || companionObj?.name;
  const personalQuestion=freeAction && privateQuestion;
  const privateTalk=personalQuestion && listener && roster.present.length===1 &&
    roster.present[0]===listener && !mentionedPeople(words,actor.name,{includeCompanion:true}).some(p=>p.name!==listener);
  const confidences=privateTalk ? privateConversation(listener,affinities.get(listener),actor,words) : [];
  const affinityNames = [...new Set([state.encounter,state.companion,...relatedNames,addressed])].filter(name=>affinities.has(name));
  const playerAffinities = affinityNames.slice(0,8).map(name=>{
    const {stage,score,trust:earned} = affinities.get(name);
    // 대기 중인 턴은 신뢰 계산에서 제외된다. 이 장면에는 명령으로 확정한 수치를 전한다.
    const trust=current.player.trustCommand?.person===name ? current.player.trustCommand.value : earned;
    return {person:name,stage,score,...(trust===undefined ? {} : {trust})};
  });

  const thisTurn = { turn: current.player.turn, action:current.player.sceneAction || 'act', declaration: clip(current.player.text, 2000), target: target.name, physicallyAtTarget: target.id === here.id, confirmedEvents: events };
  if (relationshipCommand) {
    const {person,value}=relationshipCommand;
    thisTurn.relationshipCommand={person,value};
  }
  // 「/지시」로 플레이어가 진행자에게만 남긴 말.
  if (typeof current.player.direction === 'string' && current.player.direction.trim()) thisTurn.direction = clip(current.player.direction, 300);
  // 「/퀘스트」로 플레이어가 현재 대화 맥락의 실제 퀘스트 등록을 요청한 경우.
  if (typeof current.player.questCommand === 'string') {
    thisTurn.questCommand = current.player.questCommand.trim()
      ? {requested:true, note:clip(current.player.questCommand, 200)}
      : {requested:true};
  }
  const interaction = current.aftermath.find(line=>line.affinityAction)?.affinityAction;
  if (interaction) thisTurn.affinityAction = {person:interaction.person,action:interaction.label};
  if (sheetInquiry) {
    thisTurn.sheetInquiry = true;
    const sheetRecord=current.aftermath.find(line=>line.topic==='player.sheet');
    if (sheetRecord && sheetRecord.text.length<=700) thisTurn.sheetRecord=sheetRecord.text;
    const record = current.aftermath.find(line=>line.affinityLookup);
    if (record) thisTurn.affinityRecord = record.text;
  }
  if (addressedTo) thisTurn.addressedTo = addressedTo;
  if (!sheetInquiry && allowsSceneInitiative(state,current)) {
    thisTurn.floorInitiative = true;
    const invitation = !isRpFocusMode(state) && sceneInvitation(unlocked,current);
    if (invitation) thisTurn.invitation = {label:invitation.label, cue:invitation.invitation};
  }
  const arrangedScene = ['move','inspect','discover','start-campaign'].includes(current.player.sceneAction);
  const response = campaignResponse(current.aftermath);
  if (arrangedScene || response) {
    const notes = arrangedScene ? current.aftermath.filter(line => narrativeRole(line.role)) : [response];
    thisTurn.sceneNotes = notes
      .map(line => ({role:line.role,...(line.speaker ? {speaker:line.speaker} : {}),text:clip(line.text,current.player.sceneAction==='start-campaign' ? 2000 : 700)}));
  }

  const scene = {
    // ── Background & ledger prefix (cacheable across consecutive turns in the same scene) ──
    adventure: expedition ? '탑 원정 · '+here.name : here.id==='bellgate' ? '탑 바깥 · '+city : city ? '탑 등반 · '+city : '선택 연습 · 연습층',
    ...(isRpFocusMode(state) ? {rpFocus: true} : {}),
    stay: state.ui.stay === true,
    location: { name: here.name, region:here.region || '선택 연습 · 연습층', description: here.description, ...(inDistrict(state) ? {district: inDistrict(state).name} : {}), adjacent: travelExits(state).map(id => placeById[id].name) },
    ...(localRuleText ? {localRule:localRuleText} : {}),
    ...(secretRuleText ? {secretRule:secretRuleText} : {}),
    ...(homeCityText ? {homeCity:homeCityText} : {}),
    player: playerObj,
    progress: expedition ? {activeFloor:state.tower.activeFloor,observed:state.tower.observedFloors.includes(state.tower.activeFloor),
      cleared:state.tower.clearedFloors.includes(state.tower.activeFloor),...(mapInquiry ? {observedFloors:state.tower.observedFloors,clearedFloors:state.tower.clearedFloors} : {})}
      : city ? {trainingThresholdCompleted:state.completed} : { objective: PRACTICE.objective, documentRead: state.practice.prepared, previousOrCurrentAttempts: state.practice.attempts, completed: state.completed, potionCount: state.items[PRACTICE.rewardId] },
    journey: journeyContext(state,current),
    ...worldEventsObj,
    ...jobQuestsObj,
    ...guildObj,
    ...(learnedRoutes.length ? {learnedRouteReports:learnedRoutes} : {}),
    ...(floorRouteObj ? {floorRoute:floorRouteObj} : {}),
    fieldKit: fieldPrompt(field,current,publicContext.at(-1),sheetInquiry),
    ...(catText ? {cat:catText} : {}),
    ...(ranchText ? {ranch:ranchText} : {}),
    ...(animalFamily ? {animalFamily} : {}),
    ...(activePerks.narrationSummary ? {partyPerks: activePerks.narrationSummary} : {}),
    ...(patronageNotes.length ? {companionPatronage: patronageNotes} : {}),
    ...(relTokens.length ? {relationshipTokens: relTokens} : {}),
    ...(romanticMemories.length ? {romanticMemories} : {}),
    ...(earlierChapterIndex.length ? {earlierChapterIndex} : {}),
    ...(storyChapters.length ? {storyChapters} : {}),
    ...(characterMemories.length ? {characterMemories} : {}),
    ...(!sheetInquiry ? {floor:floorSceneContext(state)} : {}),
    ...(weather ? {weather: {id: weather.id, label: weather.label, indoor: weather.indoor}} : {}),
    // ── Present cast immediately ahead of the active turn so the model stays anchored to who is here ──
    party: {travellingWith:state.companion ?? null,meeting:state.encounter ?? null},
    roster: sceneRosterObj,
    companion: companionObj,
    ...(fellowTravellerObj ? {fellowTraveller: fellowTravellerObj} : {}),
    ...(voiceGuide.length ? {voiceGuide} : {}),
    ...(confidences.length ? {privateTalk:{speaker:listener,stories:confidences}} : {}),
    ...(personalQuestion ? {personalQuestion:true} : {}),
    playerAffinities,
    confirmedRelationships: confirmedRels,
    ...(priorBonds.length ? {priorBonds} : {}),
    ...(partyMembersHealth.length ? {partyHealth: partyMembersHealth} : {}),
    ...(innateCombat.length ? {innateCombat:{rule:'미전직이어도 고유 이능으로 직접 기여한다. 물리 공격을 지어내지 말고 전투에서는 combatRound.order에 기록된 행동과 결과만 묘사한다.',members:innateCombat}} : {}),
    ...(state.career.npcGrowth && growthRelevant ? {partyGrowth:roster.travellers.map(name=>{
      const progress=npcProgress(state,name);
      return {name,level:progress.level,xp:progress.xp,nextXp:progress.nextXp,stats:progress.stats,
        mastery:progress.mastery,training:progress.training.trainingLabel,practice:progress.training.count};
    })} : {}),
    ...(npcActivities.length ? {npcActivities} : {}),
    ...(mailText ? {mail:mailText} : {}),
    ...(gateNotesText ? {gateNotes:gateNotesText} : {}),
    ...(sharedWorldObj ? {sharedWorld:sharedWorldObj} : {}),
    // ── Per-turn active context & history ──
    worldTime: formatWorldClock(state),
    ...(Object.hasOwn(state.clock,'calendarOffsetMinutes') ? {worldYear:worldTime(state).year} : {}),
    ...(combatEngaged(state) && !usesLegacyCombatRules(state) ? {combatEngaged:true} : {}),
    ...(combatEnv?.notes?.length ? {combatEnvironment: combatEnv.notes} : {}),
    ...(!sheetInquiry && survey ? {discoveryAtlas:activeTowerPromptContext(state)} : {}),
    casting,
    cityLore: arrival ? cityLore.filter(section=>section.cityId===here.id) : cityLore,
    offstageReferences: offstageObj,
    localEncounters: recentCityEncounters(state,current.player.turn,here.id,{
      campaignStart:current.player.sceneAction==='start-campaign',recalledTurns:new Set(recalledScenes.map(record=>record.turn)),present:roster.present,witnessMap,
    }),
    recalledScenes,
    ...(recalledChapters.length ? {recalledChapters} : {}),
    ...(recalledRomanticArchive.length ? {recalledRomanticArchive} : {}),
    ...(gateVisitObj ? {gateVisit:gateVisitObj} : {}),
    ...(annexVisitObj ? {annexVisit:annexVisitObj} : {}),
    ...(recentPatronage ? {recentPatronage} : {}),
    ...(mapInquiry ? {knownPlaces:state.discovered.map(id=>({name:placeById[id].name,visited:state.visited.includes(id)}))} : {}),
    previousTurns,
    thisTurn,
  };
  const calendarRule=declaration?.calendarKind ? '\nworldTime에는 이번 선언에서 정한 날짜가 반영되어 있다. 그 날짜와 플레이어가 지정한 시각에 맞춰 장면을 이어 간다.' : '';
  const manualClockRule = scene.worldYear !== undefined && !proseOnly
    ? '\n플레이어가 설정에서 월드 시계를 맞췄다. 현재 장면은 worldYear와 worldTime을 기준으로 이어 가고, 이전 대화에 나온 날짜나 시각은 당시의 기록으로 취급한다.' : '';
  const growthRuleText='\nNPC 성장은 partyGrowth와 확정된 활동 기록을 따른다. 같은 전투의 참가자는 동일 XP를 받고, 플레이어 레벨·관계 선언만으로 NPC 레벨이나 새 능력을 올리지 않는다. 수련은 각 인물의 전문 분야와 기존 능력의 한계를 지킨다.';
  const proseOnlyRule = proseOnly
    ? '\n이미 확정된 일지의 지문과 대사를 다시 쓴다. 이 턴의 판정, 이동, 인물, 수치, 단서와 장부 결과는 모두 고정이다. confirmedEvents의 사실을 지키고 새로운 보상, 피해, 발견, 만남이나 장부 변경을 만들지 않는다.' : '';
  const makeSystem = () => buildSceneInstructions(scene,{chosenOpening}) + calendarRule + manualClockRule
    + (state.career.npcGrowth && scene.partyGrowth !== undefined ? growthRuleText : '') + proseOnlyRule;
  const activeSceneLimit = effectiveSceneLimit(extendedMemory);
  const maxTotal = Math.max(4000, activeSceneLimit - Math.max(0, reserveTotal));
  const maxSystem = Math.max(2000, SYSTEM_LIMIT - Math.max(0, reserveSystem));
  let system = makeSystem();
  let prompt = JSON.stringify(scene);
  const tooLong = () => system.length > maxSystem || system.length + prompt.length > maxTotal;
  const refresh = (rebuildSystem = false) => {
    if (rebuildSystem) system = makeSystem();
    prompt = JSON.stringify(scene);
  };
  // On late-game saves with >60 bag items (e.g. a trade/bag turn), trim excess
  // unmentioned bag items FIRST so recent conversation history (previousTurns)
  // and leftBehind boundaries stay intact instead of being shredded.
  if (tooLong() && scene.fieldKit.items.length > 60) {
    const recentText = words + ' ' + (scene.previousTurns.at(-1)?.entries || []).map(e => e.text).join(' ');
    const baseOmitted = scene.fieldKit.omittedItemCount || 0;
    const totalBag = scene.fieldKit.items.length + baseOmitted;
    const priorityItems = [];
    const otherItems = [];
    for (const item of scene.fieldKit.items) {
      if (recentText.includes(item.name)) priorityItems.push(item);
      else otherItems.push({name: item.name, quantity: item.quantity});
    }
    const minOthers = Math.max(0, 60 - priorityItems.length);
    while (otherItems.length > minOthers && tooLong()) {
      const over = system.length + prompt.length - maxTotal;
      otherItems.splice(-Math.max(1, Math.min(otherItems.length - minOthers, Math.ceil(over / 28))));
      scene.fieldKit.items = [...priorityItems, ...otherItems];
      scene.fieldKit.omittedItemCount = totalBag - scene.fieldKit.items.length;
      refresh();
    }
  }
  while (scene.previousTurns.length > 1 && tooLong()) {
    scene.previousTurns.shift();
    refresh();
  }
  // Prioritize the present companion, this action, and its immediately preceding
  // exchange. Drop whole secondary dossiers at the bridge limit, never excerpts.
  while (scene.offstageReferences.people.length && tooLong()) {
    const omitted = scene.offstageReferences.people.pop();
    (scene.offstageReferences.withoutDossier ??= []).unshift(omitted.name);
    refresh();
  }
  // Keep the latest exchange, active speaker voices, leftBehind guard, romantic/relationship
  // truths, and full current input. Trim supplementary background farthest from the subject first.
  for (const optional of [
    scene.roster.known,
    ...(scene.worldRumors ? [scene.worldRumors] : []),
    ...(scene.worldChronicle ? [scene.worldChronicle] : []),
    ...(scene.learnedRouteReports ? [scene.learnedRouteReports] : []),
    ...(scene.jobQuestOffers ? [scene.jobQuestOffers] : []),
    ...(scene.mentorHistory ? [scene.mentorHistory] : []),
    scene.cityLore,
    ...(scene.earlierChapterIndex ? [scene.earlierChapterIndex] : []),
    scene.localEncounters,
    ...(scene.npcActivities ? [scene.npcActivities] : []),
    ...(scene.roster.witnessAccounts ? [scene.roster.witnessAccounts] : []),
    scene.roster.priorTies,
  ]) {
    while (optional.length && tooLong()) {
      optional.pop();
      refresh();
    }
  }
  if (tooLong()) {
    const minRecalled = extendedMemory ? 2 : 0;
    while (scene.recalledScenes.length > minRecalled && tooLong()) {
      scene.recalledScenes.pop();
      refresh();
    }
  }
  if (tooLong()) {
    const popNonRomantic = (arr, getName) => {
      for (let i = arr.length - 1; i >= 0 && tooLong(); i--) {
        if (presentRomanticSet.has(getName(arr[i]))) continue;
        arr.splice(i, 1);
        refresh();
      }
    };
    popNonRomantic(scene.confirmedRelationships, r => r.person);
    popNonRomantic(scene.playerAffinities, r => r.person);
    if (scene.companionPatronage) popNonRomantic(scene.companionPatronage, r => r.person);
    if (scene.relationshipTokens) popNonRomantic(scene.relationshipTokens, r => r.person);
  }
  for (const key of ['relationshipTokens','earlierChapterIndex','mentorHistory','jobQuestOffers','worldRumors','worldChronicle','learnedRouteReports','companionPatronage']) {
    if (Array.isArray(scene[key]) && !scene[key].length) delete scene[key];
  }
  if (scene.roster.witnessAccounts && !scene.roster.witnessAccounts.length) delete scene.roster.witnessAccounts;
  if (tooLong()) refresh(true);
  while (scene.storyChapters?.length > (extendedMemory ? 2 : 0) && tooLong()) {
    scene.storyChapters.shift();
    if (!scene.storyChapters.length) delete scene.storyChapters;
    refresh(!scene.storyChapters);
  }
  // 혼잡한 장면에서는 직접 말을 건 상대의 사연부터 남긴다.
  while (scene.priorBonds?.length>1 && tooLong()) {
    const dropIdx = scene.priorBonds.findLastIndex(b => !presentRomanticSet.has(b.person));
    if (dropIdx >= 0) scene.priorBonds.splice(dropIdx, 1);
    else scene.priorBonds.pop();
    refresh(false);
  }
  if (scene.characterMemories?.length && tooLong()) {
    for (let i = scene.characterMemories.length - 1; i >= 0 && tooLong(); i--) {
      if (presentRomanticSet.has(scene.characterMemories[i].person)) continue;
      scene.characterMemories.splice(i, 1);
      refresh(!scene.characterMemories.length);
    }
    if (!scene.characterMemories.length) delete scene.characterMemories;
  }
  if (tooLong()) {
    // A full ledger can exceed the bridge limit even with the shortest
    // history. Keep every quest ID, goal, state and destination. Prefer
    // the current step for secondary quests and complete steps when named.
    for (const quest of scene.fieldKit.quests) {
      if (quest.remainingSteps?.length>1 && !words.includes(quest.name)) quest.remainingSteps=quest.remainingSteps.slice(0,1);
    }
    refresh();
  }
  if (tooLong()) {
    for (const profile of [scene.fellowTraveller,scene.companion,...(scene.roster.voices || [])]) {
      if (!profile?.canon) continue;
      delete profile.records;
      delete profile.relationships;
      if (profile.craft) profile.craft=profile.craft.split('\n\n')[0];
    }
    refresh();
  }
  while (scene.knownPlaces?.length>12 && tooLong()) {
    scene.knownPlaces.splice(0,Math.min(16,scene.knownPlaces.length-12));
    refresh();
  }
  if (tooLong()) {
    // Intent and stable IDs still identify quests when auxiliary steps would
    // crowd out the player's sheet, actual goods or the named quest itself.
    for (const quest of scene.fieldKit.quests) {
      if (!words.includes(quest.name)) delete quest.remainingSteps;
    }
    scene.fieldKit.items=scene.fieldKit.items.map(item=>words.includes(item.name) ? item : {name:item.name,quantity:item.quantity});
    refresh(true);
  }
  if (tooLong()) prompt = fitLongText(scene,system.length,prompt,maxTotal,protectedKey);
  // Late-game saves (hundreds of bag items, full town shops, accumulated side systems)
  // can still exceed SCENE_LIMIT after standard trimming. Shed non-essential context
  // in priority order while keeping the current declaration, active speaker and core facts.
  if (tooLong()) {
    if (scene.fieldKit.equipped && scene.player.equipped) {
      delete scene.fieldKit.equipped;
      refresh();
    }
    const droppableKeys = [
      'discoveryAtlas','knownPlaces','offstageReferences','partyPerks','partyGrowth',
      'partyHealth','combatEnvironment','floorRoute','ranch','cat','animalFamily',
      'homeCity','mail','gateNotes','gateVisit','annexVisit','recentPatronage','sharedWorld',
    ];
    for (const key of droppableKeys) {
      if (key==='homeCity' && protectedKey==='homeDetail') continue;
      if (!tooLong()) break;
      if (Object.hasOwn(scene, key)) {
        delete scene[key];
        refresh(true);
      }
    }
    if (tooLong() && scene.guild) {
      delete scene.guild.gazette;
      delete scene.guild.pairNotes;
      if (!Object.keys(scene.guild).length) delete scene.guild;
      refresh(true);
    }
    if (tooLong() && scene.worldEvents?.length) {
      scene.worldEvents = scene.worldEvents.filter(e => e.here);
      if (!scene.worldEvents.length) delete scene.worldEvents;
      refresh(true);
    }
    if (tooLong() && scene.jobQuests?.length) {
      scene.jobQuests = scene.jobQuests.filter(q => q.here);
      if (!scene.jobQuests.length) delete scene.jobQuests;
      refresh(true);
    }
    while (scene.casting?.candidates?.length && tooLong()) {
      scene.casting.candidates.pop();
      refresh();
    }
    if (tooLong() && scene.roster.helpers?.length) {
      scene.roster.helpers = [];
      refresh();
    }
    for (const key of ['worldEvents','jobQuests','guild']) {
      if (!tooLong()) break;
      if (Object.hasOwn(scene, key)) {
        delete scene[key];
        refresh(true);
      }
    }
  }
  if (tooLong() && scene.fieldKit.offers?.length) {
    const mentionedOffers = scene.fieldKit.offers.filter(q => words.includes(q.name));
    scene.fieldKit.offers = mentionedOffers;
    refresh(true);
    if (tooLong() && scene.fieldKit.offers.length) {
      scene.fieldKit.offers = [];
      refresh(true);
    }
  }
  if (tooLong() && scene.fieldKit.shop) {
    const shop = scene.fieldKit.shop;
    if (shop.services) {
      for (const svc of shop.services) {
        if (Array.isArray(svc.repairs)) svc.repairs = svc.repairs.filter(item => words.includes(item.name));
      }
      shop.services = shop.services.filter(svc => svc.repairs?.length);
      if (!shop.services.length) delete shop.services;
      refresh();
    }
    if (tooLong() && shop.services) {
      delete shop.services;
      refresh();
    }
    if (tooLong() && shop.stores) {
      shop.stores = shop.stores.filter(store => words.includes(store.name) || store.items?.some(it => words.includes(it.name)));
      if (!shop.stores.length) delete shop.stores;
      refresh(true);
    }
    if (tooLong() && shop.stores) {
      delete shop.stores;
      refresh(true);
    }
    if (tooLong() && Array.isArray(shop.items) && shop.items.length) {
      const totalShop = shop.items.length;
      const mentionedShop = shop.items.filter(it => words.includes(it.name));
      const otherShop = shop.items.filter(it => !words.includes(it.name));
      while (otherShop.length && tooLong()) {
        const over = system.length + prompt.length - maxTotal;
        otherShop.splice(-Math.max(1, Math.min(otherShop.length, Math.ceil(over / 40))));
        shop.items = [...mentionedShop, ...otherShop];
        shop.omittedItemCount = totalShop - shop.items.length;
        refresh();
      }
      if (tooLong()) {
        scene.fieldKit.shop = shop.merchant ? {merchant: shop.merchant} : null;
        refresh(true);
      }
    }
  }
  if (tooLong() && scene.fieldKit.items.length) {
    const recentText = words + ' ' + (scene.previousTurns.at(-1)?.entries || []).map(e => e.text).join(' ');
    const totalBag = scene.fieldKit.items.length;
    const priorityItems = [];
    const otherItems = [];
    for (const item of scene.fieldKit.items) {
      if (recentText.includes(item.name)) priorityItems.push(item);
      else otherItems.push({name: item.name, quantity: item.quantity});
    }
    while (otherItems.length && tooLong()) {
      const over = system.length + prompt.length - maxTotal;
      otherItems.splice(-Math.max(1, Math.min(otherItems.length, Math.ceil(over / 28))));
      scene.fieldKit.items = [...priorityItems, ...otherItems];
      scene.fieldKit.omittedItemCount = totalBag - scene.fieldKit.items.length;
      refresh();
    }
    while (priorityItems.length && tooLong()) {
      priorityItems.pop();
      scene.fieldKit.items = priorityItems;
      scene.fieldKit.omittedItemCount = totalBag - scene.fieldKit.items.length;
      refresh();
    }
  }
  if (tooLong()) {
    if (scene.roster.voices?.length) {
      scene.roster.voices = scene.roster.voices.map(v => ({name: v.name, ...(v.role ? {role: v.role} : {})}));
      refresh();
      while (scene.roster.voices.length && tooLong()) {
        scene.roster.voices.pop();
        refresh();
      }
    }
    if (tooLong() && scene.voiceGuide?.length) {
      scene.voiceGuide = scene.voiceGuide.map(g => g.nonverbal ? g : {name:g.name, speech:g.speech.slice(0, 1)});
      refresh();
      while (scene.voiceGuide.length > 1 && tooLong()) {
        scene.voiceGuide.pop();
        refresh();
      }
      if (tooLong()) {
        delete scene.voiceGuide;
        refresh(true);
      }
    }
    for (const key of ['fellowTraveller','companion']) {
      if (!tooLong() || !scene[key]) continue;
      const p = scene[key];
      delete p.appearance;
      delete p.manner;
      delete p.hometown;
      delete p.progression;
      delete p.records;
      delete p.relationships;
      if (p.craft) p.craft = clip(p.craft, 120);
      refresh();
    }
  }
  if (tooLong() && scene.fieldKit.quests.length) {
    const totalQuests = scene.fieldKit.quests.length;
    const priorityQuests = [];
    const otherQuests = [];
    for (const q of scene.fieldKit.quests) {
      if (words.includes(q.name)) priorityQuests.push(q);
      else otherQuests.push({id: q.id, name: q.name, status: q.status, progress: q.progress});
    }
    scene.fieldKit.quests = [...priorityQuests, ...otherQuests];
    refresh();
    while (otherQuests.length && tooLong()) {
      const over = system.length + prompt.length - maxTotal;
      otherQuests.splice(-Math.max(1, Math.min(otherQuests.length, Math.ceil(over / 60))));
      scene.fieldKit.quests = [...priorityQuests, ...otherQuests];
      scene.fieldKit.omittedQuestCount = totalQuests - scene.fieldKit.quests.length;
      refresh();
    }
    if (tooLong() && !scene.fieldKit.quests.length) refresh(true);
  }
  if (tooLong() && scene.recalledRomanticArchive?.length) {
    for (const entry of scene.recalledRomanticArchive) {
      while (entry.notes?.length > 2 && tooLong()) {
        entry.notes.pop();
        refresh();
      }
    }
    if (tooLong()) {
      delete scene.recalledRomanticArchive;
      refresh();
    }
  }
  if (tooLong() && scene.recalledChapters?.length) {
    while (scene.recalledChapters.length && tooLong()) {
      scene.recalledChapters.pop();
      refresh();
    }
    if (!scene.recalledChapters.length) delete scene.recalledChapters;
  }
  if (tooLong() && scene.romanticMemories?.length) {
    for (const mem of scene.romanticMemories) {
      if (mem.roomMemos?.length && tooLong()) {
        delete mem.roomMemos;
        refresh();
      }
    }
  }
  if (tooLong()) {
    if (scene.storyChapters?.length) {
      delete scene.storyChapters;
      refresh(true);
    }
    if (tooLong() && scene.recalledScenes?.length) {
      scene.recalledScenes = [];
      refresh();
    }
    if (tooLong() && scene.previousTurns.length) {
      scene.previousTurns = [];
      refresh();
    }
    if (tooLong() && scene.thisTurn.sceneNotes?.length) {
      scene.thisTurn.sceneNotes = scene.thisTurn.sceneNotes.map(n => ({...n, text: clip(n.text, 200)}));
      refresh();
    }
    if (tooLong() && scene.thisTurn.confirmedEvents?.length) {
      scene.thisTurn.confirmedEvents = scene.thisTurn.confirmedEvents.map(ev => ({
        ...ev, ...(ev.detail ? {detail: clip(ev.detail, 120)} : {}),
      }));
      refresh();
    }
    for (const key of ['equipmentBonuses','statGrowth','equipped','career']) {
      if (!tooLong()) break;
      if (Object.hasOwn(scene.player, key)) {
        delete scene.player[key];
        refresh(true);
      }
    }
    if (tooLong() && scene.player.sheet) {
      const sheet=scene.player.sheet;
      if (protectedKey && Object.hasOwn(sheet,protectedKey)) {
        scene.player.sheet={stats:sheet.stats,resources:sheet.resources,[protectedKey]:sheet[protectedKey]};
      } else delete scene.player.sheet;
      refresh(true);
    }
    if (tooLong()) prompt = fitLongText(scene,system.length,prompt,maxTotal,protectedKey);
  }
  // 다른 선택 문맥을 덜어낸 뒤에도 문단 전체가 들어가지 않을 때만 일치 지점으로 좁힌다.
  if (tooLong() && profileMatch) {
    const excerpt=focusedExcerpt(profileMatch,480);
    if (protectedKey==='homeDetail') {
      scene.homeCity=homePromptContext(state,()=>excerpt);
    } else {
      const owner=Object.hasOwn(scene.player,protectedKey) ? scene.player : scene.player.sheet;
      owner[protectedKey]=excerpt;
    }
    refresh(true);
  }
  if (tooLong()) throw Error('현재 장면이 게임 모델의 요청 길이 한도를 넘었어.');
  return { system, prompt, ...(extendedMemory ? {extendedMemory: true} : {}) };
}

export function parseReply(text) {
  const reply = readSceneObject(text);
  const structured=validateStructuredScene(reply);
  const invalid = reason => new Error('AI 장면 응답 형식 오류 · '+reason);
  if (Object.keys(reply).some(key => !['version','travel','scene','gm','companion','dialogue','choices','updates','partyEvents','questUpdates','itemUpdates','coinUpdates','discoveries'].includes(key))) {
    throw invalid('장면에 지원하지 않는 항목이 있어.');
  }
  function records(key,limit) {
    const value=reply[key];
    if (value==null) return [];
    if (Array.isArray(value) && value.length<=limit) return structured
      ? [...new Map(value.map(entry=>[JSON.stringify(entry),Object.fromEntries(Object.entries(entry).filter(([,item])=>item!==null))])).values()] : value;
    if (typeof value==='object' && !Array.isArray(value)) return [value];
    throw invalid(key+' 항목은 한 건 또는 최대 '+limit+'건의 목록이어야 해.');
  }
  const lines = [];
  function add(role, input, speaker) {
    if (typeof input !== 'string') throw invalid('서술과 대사는 텍스트여야 해.');
    const value = input.replace(/\r\n?/g, '\n').trim();
    if (!value) return;
    if (value.length > 3500) throw invalid('서술 또는 개별 대사가 3,500자를 넘었어.');
    const pause = role==='companion' && /^[…⋯.!?！？。\s]+$/u.test(value);
    if ((!pause && !/[\p{L}\p{N}]/u.test(value)) ||
        /[\u0000-\u0008\u000b-\u001f\u007f]|<\/?[a-zA-Z][\s\S]*?>|\[\[\/?SCENE_|^\s*\[(?:SYSTEM|OOC)\s*:/i.test(value)) throw invalid('서술 또는 대사에 표시할 수 없는 내용이 있어.');
    lines.push({role,text:value,...(speaker ? {speaker} : {})});
  }
  if (Object.hasOwn(reply,'scene')) {
    if (!Array.isArray(reply.scene) || reply.scene.length>32 || ['gm','companion','dialogue'].some(key=>Object.hasOwn(reply,key))) {
      throw invalid('scene에는 읽는 순서대로 장면 하나를 담아 줘.');
    }
    for (const entry of reply.scene) {
      if (!entry || typeof entry!=='object' || Array.isArray(entry)) throw invalid('scene의 지문이나 대사 형식을 확인해 줘.');
      const keys=Object.keys(entry);
      if (keys.length===1 && keys[0]==='gm') add('gm',entry.gm);
      else if (keys.length===2 && Object.hasOwn(entry,'text') && typeof entry.speaker==='string' && validPartyName(entry.speaker.trim())) {
        add('companion',entry.text,entry.speaker.trim());
      } else throw invalid('scene의 각 항목에는 gm 지문 또는 화자와 대사를 적어 줘.');
    }
  } else {
    // Older model replies had separate narration and dialogue, with no placement information.
    const gm = Array.isArray(reply.gm) && reply.gm.every(paragraph=>typeof paragraph==='string')
      ? reply.gm.join('\n\n') : reply.gm;
    add('gm',gm);
    for (const entry of records('dialogue',16)) {
      const speaker = typeof entry?.speaker === 'string' ? entry.speaker.trim() : '';
      if (speaker && validPartyName(speaker)) add('companion',entry.text,speaker);
    }
    if (reply.companion!=null && typeof reply.companion!=='string') throw invalid('companion 대사는 텍스트여야 해.');
    if (reply.companion && !lines.some(line=>line.role==='companion' && line.text===reply.companion.trim())) {
      add('companion',reply.companion);
    }
  }
  if (!lines.some(line=>/[\p{L}\p{N}]/u.test(line.text))) throw invalid('표시할 서술이나 대사가 비어 있어.');
  // Older replies already ignored excess or unrecognized party event proposals.
  const partyEvents = Array.isArray(reply.partyEvents) ? reply.partyEvents.slice(0,16)
    : reply.partyEvents && typeof reply.partyEvents==='object' ? [reply.partyEvents] : [];
  return {lines, choices:readChoicePair(reply.choices), updates:records('updates',32),
    ...(structured ? {structured:true,travel:reply.travel} : {}),
    partyEvents,questUpdates:records('questUpdates',16),itemUpdates:records('itemUpdates',16),coinUpdates:records('coinUpdates',8),discoveries:records('discoveries',8)};
}

// Evaluate only this turn's declaration and committed GM text. A copy keeps a
// malformed reply or a failed validation from touching the visible save.
function commitTurnUpdates(state, current, log, source, {updates,questUpdates,itemUpdates,coinUpdates,discoveries,structured=false} = {}) {
  if (current.aftermath.some(line=>line.recoveryAction || line.scheduleEvent || line.floorRoute || line.routeEvidence || line.routeSupport || line.jobQuest)) return;
  const player = current.player;
  const confirmed = {...state, log, career:structuredClone(state.career), field: structuredClone(state.field), items: {...state.items}};
  delete confirmed.pendingReply;
  const turnLines = log.slice(log.indexOf(player)+1).filter(line=>line.turn===player.turn);
  const gm = turnLines.filter(line=>line.role==='gm');
  const dialogue = turnLines.filter(line=>line.role==='companion').map(line=>line.text).join('\n');
  if (!gm.some(line=>line.topic==='player.sheet') && !current.aftermath.some(line=>line.combatHit || line.enemyStrike || line.combatTactic)) {
    const gmText = gm.map(line=>line.text).join('\n\n');
    const freeAction = (!player.sceneAction || player.sceneAction==='act') && !current.aftermath.some(line=>isCastRecordLookup(player,line));
    const lockedCombat=combatEngaged(confirmed) && !usesLegacyCombatRules(confirmed);
    recordAffinityAction(confirmed,player,current.aftermath.find(line=>line.affinityAction)?.affinityAction);
    applyConfirmedUpdates(confirmed,{
      declaration:player.text, gm:gmText, updates,structured,
      turn:player.turn, id:player.id, source,lockCombatNumbers:lockedCombat,
    });
    if (freeAction && !lockedCombat) {
      const outcome={player,aftermath:current.aftermath,gm:gmText,source,discoveries,structured};
      if (!structured) applyRpResources(confirmed,outcome);
      recordRpDiscovery(confirmed,outcome);
      for (const line of confirmed.log.filter(entry=>entry.rpDiscoveryOf===player.id && entry.rpDiscovery)) {
        shareNpcExperience(confirmed,{id:'rp:'+line.place+':'+line.rpDiscovery.key,xp:RP_DISCOVERY_XP,
          names:player.npcParticipants ?? partyRoster(state).travellers,
          reason:line.rpDiscovery.name+' 공동 발견',kind:'research'});
      }
    }
    const rescueProgress = lockedCombat ? [] : applyGuildRescueProgress(confirmed,{
      declaration:player.text, gm:gmText, dialogue, questUpdates, structured,
      turn:player.turn, id:player.id, source, aftermath:current.aftermath,
    });
    if (!lockedCombat) applyQuestProgress(confirmed,{
      declaration:player.text, gm:gmText, dialogue, questUpdates:questUpdates?.filter(update=>!isRescueId(update?.questId)),structured,
      turn:player.turn, id:player.id, source,
      questCommand:typeof player.questCommand === 'string' ? player.questCommand : null,
    });
    const rescueSettled = rescueProgress.some(entry=>entry.settled);
    const coinChanges = freeAction && !lockedCombat && !rescueSettled
      ? applyRpCurrency(confirmed,{
          declaration:player.text, gm:gmText, coinUpdates, aftermath:current.aftermath,structured,
          turn:player.turn, id:player.id, source,
        })
      : {spent:0, gained:0, changes:[]};
    if (!lockedCombat && !rescueSettled) applyItemUpdates(confirmed,{
      declaration:player.text, gm:gmText, itemUpdates, coinChanges, aftermath:current.aftermath, freeAction,structured,
      turn:player.turn, id:player.id, source,
    });
  }
  state.player = confirmed.player;
  state.career = confirmed.career;
  state.field = confirmed.field;
  state.items = confirmed.items;
  state.log = confirmed.log;
}

function projectParty(state,current,gm,events,source,absent=departurePeople(state),meetings=new Map()) {
  const next = {...state,log:state.log.slice()};
  delete next.pendingReply;
  const privateScene = current.aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record');
  if (gm && !privateScene && current.player.sceneAction!=='start-campaign') {
    const casting = encounterCasting(next,current,absent);
    applyPartyEvents(next,{player:current.player,aftermath:current.aftermath,gm,partyEvents:events,casting,source,absent,meetings});
  }
  return next;
}

function settlePartyLimits(text,receipts,settled=new Set()) {
  for (const line of receipts) if (line.partyFullFor && line.evidence) {
    for (const evidence of [line.evidence,...(line.relatedEvidence || [])]) if (text.includes(evidence)) {
      const message=settled.has(line.id) ? '' : line.partyFullFor.join('·')+' 동행은 자리가 날 때까지 보류됐다.';
      text=text.replace(evidence,()=>message);
      settled.add(line.id);
    }
  }
  return text.trim();
}

function applyNarratedFastTravel(state, current, destination) {
  const from = state.place;
  if (!destination || destination === from || !Object.hasOwn(placeById, destination)) return null;
  const floor = placeById[destination].towerFloor ?? null;
  if (floor !== null && !canEnterFloor(state, floor).ok) return null;
  const departurePeople = localPeopleAtDeparture(state);
  const firstVisit = !state.visited.includes(destination);
  const next = {
    ...state,
    visited: [...state.visited],
    discovered: [...state.discovered],
    partyMembers: [...(state.partyMembers || [])],
    scenePeople: [...(state.scenePeople || [])],
    collaborators: [...(state.collaborators || [])],
    tower: structuredClone(state.tower),
    field: structuredClone(state.field),
    career: structuredClone(state.career),
    ui: {...state.ui},
    log: state.log.slice(),
  };
  setLocation(next, destination, {arriving: true});
  const extraMinutes = Math.max(0, travelMinutes(from, destination, []) - WORLD_MINUTES.action);
  if (extraMinutes > 0) advanceWorldClock(next, extraMinutes);
  const travelReceipts = [{
    id: crypto.randomUUID(),
    role: 'system',
    place: destination,
    turn: current.player.turn,
    text: placeById[from].name + ' → ' + placeById[destination].name + ' · 빠른 이동',
    departurePeople,
    rpFastTravel: true,
    npcParticipants:[...partyRoster(next).travellers],
  }];
  if (firstVisit) {
    travelReceipts.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: destination,
      turn: current.player.turn,
      text: '첫 방문 · ' + placeById[destination].name + ' · 원정 +' + FIRST_VISIT_XP + ' XP',
      firstVisits: [destination],
      npcParticipants:[...partyRoster(next).travellers],
    });
    shareNpcExperience(next,{id:'visit:'+destination,xp:FIRST_VISIT_XP,reason:placeById[destination].name+' 첫 방문'});
  }
  return {next, travelReceipts, departurePeople};
}

function narratedTurnMinutes(state, current, travelFrom = null) {
  if (!isRpFocusMode(state) || !state.clock) return null;
  const action = current?.player;
  if (!action || ['start-campaign', 'camp-wait', 'nap', 'rest-until-morning', 'inn-rest'].includes(action.sceneAction)) return null;
  if (current.aftermath.some(line => line.topic === 'player.sheet' || line.topic === 'cast.record' || line.combatHit || line.enemyStrike || line.combatTactic || line.rpWait)) return null;
  const prevPlace = state.log[current.index - 1]?.place ?? action.place;
  return travelFrom && travelFrom !== state.place
    ? travelMinutes(travelFrom, state.place, [])
    : recordedTurnMinutes(prevPlace, [action, ...current.aftermath]);
}

function settledNarratedTime(clock, turnBaseMinutes, player, gm, gmText) {
  if (!player.calendarKind) {
    const preferPlayer = gm.kind === 'period' && player.kind === 'clock' && player.changed;
    return gm.changed && !preferPlayer ? gm.targetElapsed : player.targetElapsed;
  }
  if (player.calendarTime || !gmText) return player.targetElapsed;

  const day = calendarDayIndex(clock,player.targetElapsed);
  if (gm.calendarKind) {
    return gm.calendarTime && calendarDayIndex(clock,gm.targetElapsed) === day ? gm.targetElapsed : player.targetElapsed;
  }
  // A GM time without a date describes the day established by the player.
  const onDeclaredDate = resolveNarratedClockAdvance({...clock,elapsedMinutes:player.targetElapsed}, gmText);
  const dayDifference = calendarDayIndex(clock,onDeclaredDate.targetElapsed) - day;
  if (dayDifference === 0) return onDeclaredDate.targetElapsed;
  if (onDeclaredDate.kind === 'clock' || onDeclaredDate.kind === 'period') {
    const sameDateTime = onDeclaredDate.targetElapsed - dayDifference * 24 * 60;
    if (sameDateTime >= Math.max(0,clock.elapsedMinutes - turnBaseMinutes)) return sameDateTime;
  }
  return player.targetElapsed;
}

function applyNarratedClockAdvance(state, current, gmText, {travelFrom = null} = {}) {
  const turnBaseMinutes = narratedTurnMinutes(state, current, travelFrom);
  if (turnBaseMinutes === null) return {};
  const player = resolveNarratedClockAdvance(state.clock, current.player.text, {turnBaseMinutes});
  const gm = resolveNarratedClockAdvance(state.clock, gmText, {turnBaseMinutes});
  const alignDate = Boolean(player.calendarKind || gm.correctNarratedDate);
  const targetElapsed = settledNarratedTime(state.clock, turnBaseMinutes, player, gm, gmText);
  if (targetElapsed === state.clock.elapsedMinutes) return {alignDate};
  const beforeClock=state.clock;
  const baseElapsed = Math.max(0, state.clock.elapsedMinutes - turnBaseMinutes);
  const beforeLabel = formatWorldClock({clock: {...state.clock, elapsedMinutes: baseElapsed}});
  advanceWorldClock(state, targetElapsed - state.clock.elapsedMinutes);
  const afterLabel = formatWorldClock(state);
  const totalTurnMinutes = Math.max(0, state.clock.elapsedMinutes - baseElapsed);
  const receipt = {
    id: crypto.randomUUID(),
    role: 'system',
    place: state.place,
    turn: current.player.turn,
    text: '시간 경과 · ' + beforeLabel + ' → ' + afterLabel,
    rpClockMinutes: totalTurnMinutes,
  };
  const closure=closeOuterDungeonDuring(state,beforeClock);
  const base={place:state.place,turn:current.player.turn,source:'local'};
  const aftermath=closure ? [
    {...base,id:crypto.randomUUID(),role:'gm',text:closure.prose},
    {...base,id:crypto.randomUUID(),role:'system',text:closure.receipt,...closure.receiptMeta},
  ] : [];
  return {alignDate,clockLines:[receipt,...aftermath]};
}

function commitProjection(state,next) {
  const prevPlace = state.place;
  for (const key of ['player','career','log','field','items','partyMembers','scenePeople','collaborators','encounter','companion','place','visited','discovered','tower','clock']) {
    if (Object.hasOwn(next,key)) state[key]=next[key];
  }
  if (state.place !== prevPlace && state.ui) {
    state.ui.target = state.ui.explorePick = state.ui.mapPick = state.place;
  }
  syncCharacterLevel(state);
}

function fixedNarrative(line) {
  return line.expeditionBackground || line.topic==='atlas.record' || line.topic==='recall.kuduni' || line.topic==='relationship.record' || line.topic==='trust.record';
}

export function commitLocalTurnUpdates(state, id) {
  const current = activeTurn(state,id);
  if (!current) return;
  if (current.aftermath.some(line=>line.localDetail || fixedNarrative(line) || line.recoveryAction || line.scheduleEvent || line.floorRoute || line.routeEvidence || line.routeSupport)) return;
  const gm = current.aftermath.filter(line=>line.role==='gm').map(line=>line.text).join('\n\n');
  const next = projectParty(state,current,gm,[],'local');
  const limits=next.log.slice(state.log.length).filter(line=>line.partyFullFor);
  if (limits.length) {
    const revised=new Map();
    for (const line of current.aftermath) if (line.role==='gm') {
      const text=settlePartyLimits(line.text,limits);
      if (text!==line.text) revised.set(line.id,{...line,text});
    }
    current.aftermath=current.aftermath.map(line=>revised.get(line.id) || line);
    next.log=next.log.map(line=>revised.get(line.id) || line);
  }
  commitTurnUpdates(next,current,next.log,'local');
  extendLocalScene(next,current);
  const {clockLines} = applyNarratedClockAdvance(next,current,gm);
  if (clockLines) next.log=next.log.concat(clockLines);
  commitProjection(state,next);
}

function isCastRecordLookup(action,line) {
  return line.topic==='cast.testimony' ||
    line.topic==='cast.record' && /도시록|설정집|인물\s*기록|원래\s*세계|원작/u.test(action.text);
}

export function isRecordedAnswer(action,line) {
  return Boolean(fixedNarrative(line) || line.affinityLookup ||
    line.topic==='player.sheet' || isCastRecordLookup(action,line));
}

export function hasRecordedTurnAnswer(state,id) {
  const current = activeTurn(state,id);
  if (!current) throw new Error('이 행동은 이미 처리됐거나 다음 턴으로 넘어갔어.');
  return current.aftermath.some(line=>isRecordedAnswer(current.player,line));
}

// 자유 역할극에서도 실제로 곁에 온 턴에만 인연을 보여 준다. 소문이나 회상은 만남이 아니다.
function recognizeOdetteOnArrival(state,before,gmLines) {
  const memory = kuduniRecognition(state,'쿠두니');
  if (!memory || before.present.includes('쿠두니') || !partyRoster(state).present.includes('쿠두니') || !metCityNpc(state,'쿠두니')) return;
  const arrival = gmLines.find(line=>line.text.includes('쿠두니'));
  if (!arrival) return;
  const mistaken = /(^|[.!?…]\s+|\n)쿠두니[가는]\s*오데트(?:를|의\s*얼굴을)\s*(?:처음\s*(?:보는\s*(?:듯|것처럼|눈)|본다)|몰라[보본]|알아보지\s*못|기억하지\s*못|낯설어[하한])[^.!?…\n]*[.!?…]?/gu;
  for (const line of gmLines) line.text=line.text.replace(mistaken,'$1'+memory);
  if (!gmLines.some(line=>/이름을?\s*(?:지어|붙여)\s*준\s*오데트|오데트가[^.!?\n]{0,24}이름을?\s*지[어은었]/u.test(line.text))) {
    arrival.text+='\n\n'+memory+' 제 가슴을 앞발로 톡톡 짚고는 처음 그 이름을 들은 날처럼 소리 없이 입을 세 번 달싹인다.';
  }
}

function needsCanonicalCombatSummary(gmText, combatSys) {
  const hit = combatSys?.combatHit;
  const strike = combatSys?.enemyStrike;
  const tactic = combatSys?.combatTactic;
  if (hit) {
    if (hit.hp > 0) {
      if (!gmText.includes(hit.hp + '/' + hit.maxHp)) return true;
      if (/(?:이미\s*)?(?:격퇴|쓰러뜨렸|쓰러졌|물러났|처치했|끝장냈)/u.test(gmText)) return true;
    } else if (!/격퇴|쓰러|물러나|물러났|처치|무너/u.test(gmText)) {
      return true;
    }
  }
  if (strike && strike.damage > 0) {
    if (strike.hp > 0 && /(?:체력은\s*0|HP(?:가|는)?\s*0|쓰러졌다)/u.test(gmText)) return true;
    if (!gmText.includes(String(strike.hp))) return true;
  }
  if (tactic?.kind === 'defend' && !/방어|막아|버텨|MP/u.test(gmText)) return true;
  if (tactic?.kind === 'retreat' && !/물러|후퇴|퇴각|피신/u.test(gmText)) return true;
  return false;
}

export function applyTurnReply(state, playerEntryId, text, {proseOnly=false,fixedLocation=false}={}) {
  const current = activeTurn(state, playerEntryId, proseOnly);
  if (!current) return false;
  if (current.aftermath.some(line=>line.recoveryAction || line.scheduleEvent || line.floorRoute || line.routeEvidence || line.routeSupport)) {proseOnly=true;fixedLocation=true;}
  if (current.aftermath.some(fixedNarrative)) return true;
  const parsed = parseReply(text);
  if (current.aftermath.some(line=>isCastRecordLookup(current.player,line))) {
    commitLocalTurnUpdates(state,playerEntryId);
    return true;
  }
  const sheetInquiry = current.aftermath.some(line=>line.topic==='player.sheet');
  const rpFocus = isRpFocusMode(state);
  const initialBefore = partyRoster(state);
  let gmLines=parsed.lines.filter(line=>line.role==='gm');
  const recoveryReceipt=current.aftermath.find(line=>line.recoveryAction);
  if (recoveryReceipt && gmLines.length) gmLines.at(-1).text+='\n\n[재정비 정산] '+recoveryReceipt.text+' · 추가 보상 없음';
  const combatSys=current.aftermath.find(line=>line.role==='system' && (line.combatHit || line.enemyStrike || line.combatTactic));
  const combatGm=combatSys && current.aftermath.find(line=>line.role==='gm');
  if (gmLines.length && combatGm) {
    const combined=gmLines.map(line=>line.text).join('\n');
    if (needsCanonicalCombatSummary(combined, combatSys)) {
      gmLines.at(-1).text += '\n\n[전투 정산] ' + combatGm.text+'\n'+combatSys.text;
    }
  }
  if ((!initialBefore.present.length || sheetInquiry || current.player.sceneAction) && !gmLines.length) {
    throw new Error('AI가 장면 본문을 완성하지 못했어. 같은 장면을 다시 받을 수 있어.');
  }
  const connected = state.ui.replyMode === 'ai';
  // Old free-action saves can still reconcile a declared arrival after applying their reply.
  const fixedPlace = fixedLocation || current.player.travelChecked ||
    (connected && ['move','inspect','discover','start-campaign'].includes(current.player.sceneAction));
  let gmText=gmLines.map(line=>line.text).join('\n\n');
  let travel = null;
  if ((fixedPlace || rpFocus) && gmText && !sheetInquiry) {
    const arrival = parsed.structured
      ? (parsed.travel && confirmedEvidence(gmText,parsed.travel.evidence,'travel') && Object.hasOwn(placeById,parsed.travel.destination) ? parsed.travel.destination : null)
      : rpFocus ? narratedFastArrival(state,gmText) : narratedArrival(state,gmText);
    if (arrival && arrival !== state.place) {
      if (rpFocus && !proseOnly && !fixedLocation) {
        travel = applyNarratedFastTravel(state, current, arrival);
      } else if (fixedPlace) {
        if (connected) {
          throw new Error('모델이 서술한 도착지('+placeById[arrival].name+')가 이번 장면의 위치('+placeById[state.place].name+')와 달라. ‘장면 다시 받기’를 누르면 같은 턴을 다시 요청해.');
        }
        // Disconnected play can complete the staged local scene without another request.
        commitLocalTurnUpdates(state,playerEntryId);
        state.log.push({id:crypto.randomUUID(),turn:state.turn,role:'system',place:state.place,
          text:'도착지가 현재 위치와 달라 '+placeById[state.place].name+'의 기본 서술로 이어갔다.'});
        return true;
      }
    }
  }
  const working = travel ? travel.next : state;
  const before = partyRoster(working);
  const absent = travel ? travel.departurePeople : departurePeople(working);
  const {unexpected,mentioned = [],meetings} = checkVisitorArrivals(working,sheetInquiry ? '' : gmText,absent);
  const next = proseOnly || unexpected ? {...working,log:working.log.slice()} : projectParty(working,current,gmText,parsed.partyEvents,'ai',absent,meetings);
  const receipts = next.log.slice(working.log.length);
  const returned = new Set(receipts.filter(line=>line.arrivalMeeting).map(line=>line.person));
  // A visitor mentioned only in description stays offstage. Their dialogue still requires a return.
  const strayVoice = !rpFocus && mentioned.find(name=>parsed.lines.some(line=>line.role==='companion' && line.speaker &&
    resolveSpeakerAlias(line.speaker.trim(),[name])));
  const missing = unexpected || strayVoice || (!rpFocus && [...meetings.keys()].find(name=>!returned.has(name)));
  if (missing) {
    if (fixedLocation || proseOnly) throw Error('이전 장소에 남은 인물('+missing+')이 등장했어. 현재 장면을 다시 요청해 줘.');
    // Keep the staged action without committing a contradictory reply at the new site.
    commitLocalTurnUpdates(state,playerEntryId);
    return true;
  }
  if (rpFocus && !proseOnly && meetings.size) {
    const returningNames = [...meetings.keys()].filter(name => !partyRoster(next).present.includes(name));
    if (returningNames.length) includeNarratedPeople(next, returningNames, {player:current.player, gm:gmText});
    for (const name of meetings.keys()) returned.add(name);
  }
  const offstage = absent.filter(name=>!returned.has(name) && (!rpFocus || hasTravellingPartner(working,name)));
  if (receipts.some(line=>line.partyFullFor)) {
    const settled=new Set();
    for (const line of gmLines) line.text=settlePartyLimits(line.text,receipts,settled);
    gmText=gmLines.map(line=>line.text).join('\n\n');
  }
  const departedThisTurn = new Set(
    receipts.filter(line => line.partyAction === 'dismiss' || line.partyAction === 'leave').map(line => line.person),
  );
  const castRecord = current.aftermath.some(line => line.topic === 'cast.record');
  if (!proseOnly && gmText && !sheetInquiry && !castRecord && current.player.sceneAction !== 'start-campaign' && !isNonSceneLookup(current.player)) {
    const scanned = scanScenePresence(next, gmText);
    for (const name of scanned.departed) {
      if (!next.partyMembers.includes(name)) departedThisTurn.add(name);
    }
    const narratedPresent = scanned.present.filter(name => !offstage.includes(name) && !departedThisTurn.has(name) &&
      (rpFocus || (permitsMagoPresence(next,name) && (!castPerson(name) || before.present.includes(name) || canAppearHere(next,name)))));
    if (narratedPresent.length) includeNarratedPeople(next, narratedPresent, {player:current.player, gm:gmText});
    // Visitors nobody has mentioned for a few turns quietly leave the scene list.
    const heardSpeakers = parsed.lines.filter(line => line.role === 'companion' && line.speaker).map(line => line.speaker.trim());
    fadeQuietVisitors(next, {player:current.player, text:gmText, speakers:heardSpeakers});
  }
  if (!proseOnly && !sheetInquiry && !castRecord) recognizeOdetteOnArrival(next,before,gmLines);
  const cityPeople = current.aftermath
    .filter(line => line.role === 'system' && line.cityEvent && Array.isArray(line.people))
    .flatMap(line => line.people);
  const presentCandidates = [...new Set([
    ...before.present,
    ...partyRoster(next).present,
    // 명단에 오르지 않는 현장 엑스트라(주민·짐꾼)도 대사 화자 이름(짐꾼 → 야간 짐꾼)은 이어 준다.
    ...(working.scenePeople || []),
    ...localEventPeople(working),
    ...receipts.filter(line => line.partyAction === 'meet').map(line => line.person),
    ...cityPeople,
    ...localShopkeepers(working.place),
    ...(proseOnly ? current.aftermath.filter(line=>line.role==='companion').map(line=>line.speaker) : []),
  ])].filter(name=>!offstage.includes(name));
  const presentSet = new Set(presentCandidates);
  const addressed = addressedPartyName(working,current.player.text);
  const focused = presentSet.has(addressed) ? addressed : scenePerson(working)?.name || scenePerson(next)?.name;
  const canonNames = castCanon.map(person => person.name);
  const nonSpeakers = new Set(['진행자','GM','gm','SYSTEM','system','시스템','해설','등반자','플레이어','나','너','우리','당신']);
  const resolveSpeaker = rawSpeaker => {
    if (sheetInquiry) return null;
    if (!rawSpeaker) return focused && presentSet.has(focused) ? focused : null;
    const clean = rawSpeaker.trim();
    if (!clean || clean === state.player.name || nonSpeakers.has(clean)) return null;
    const matchedPresent = resolveSpeakerAlias(clean, presentCandidates);
    if (matchedPresent) return matchedPresent;
    if (resolveSpeakerAlias(clean,offstage)) return null;
    if (rpFocus) {
      if (proseOnly) return null;
      const matchedCanon = resolveSpeakerAlias(clean, canonNames);
      if (matchedCanon) return matchedCanon;
      return validPartyName(clean) ? clean : null;
    }
    if (proseOnly) return null;
    if (!permitsMagoPresence(state,clean)) return null;
    if (resolveSpeakerAlias(clean, canonNames)) return null;
    if (before.known.includes(clean)) {
      return (gmText.includes(clean) || current.player.text.includes(clean)) ? clean : null;
    }
    return gmText ? clean : null;
  };
  const lines = parsed.lines.flatMap(line=>{
    if (line.role==='gm') return line.text ? [line] : [];
    const speaker = resolveSpeaker(line.speaker);
    // 사람 말이 없는 인수의 반응은 지문으로만 남긴다.
    if (metCityNpc(next,speaker)?.profile.nonverbal) return [];
    return speaker ? [{...line,speaker}] : [];
  });
  if (!lines.length) throw new Error('모델이 현재 장면 인물의 답변을 완성하지 못했어.');
  if (rpFocus && !proseOnly && !sheetInquiry) {
    const rosterNow = partyRoster(next).present;
    const spokenNew = [...new Set(lines.filter(line => line.role === 'companion').map(line => line.speaker))]
      // A generic voice ("상인", "목소리", "둘") may speak a line without becoming a person in the roster.
      .filter(name => !rosterNow.includes(name) && !departedThisTurn.has(name) && plausiblePersonName(name));
    if (spokenNew.length) {
      // 명단에 들 수 있는 인물(고정·탑 특별·직접 들인 인물)만 실제로 더해지고, 대화 상대도 그 가운데서 고른다.
      const added = includeNarratedPeople(next, spokenNew, {player:current.player, gm:gmText, spoken:spokenNew});
      if (!next.encounter && added.length) next.encounter = added[0];
    }
  }
  const activePlace = working.place;
  const topic = sheetInquiry ? 'player.sheet' : campaignResponse(current.aftermath)?.topic;
  const openingDialogue = current.aftermath.some(line=>line.role==='companion' && line.campaignOpeningDialogue);
  const originalLines = current.aftermath.filter(line=>narrativeRole(line.role));
  const returningOpening = current.player.sceneAction==='start-campaign' && originalLines.find(line=>line.role==='gm' && line.openingTitle);
  // A journal lookup keeps the value the game calculated before contacting the narrator.
  const affinityRecord = current.aftermath.find(line=>line.affinityLookup);
  const generated = affinityRecord ? [{...affinityRecord,replyTo:playerEntryId}] : lines.map(line=>{
    const index = originalLines.findIndex(entry=>entry.role===line.role && (entry.role==='gm' || entry.speaker===line.speaker));
    const id = index>=0 ? originalLines.splice(index,1)[0].id : crypto.randomUUID();
    return {...line,id,...(returningOpening && line===gmLines[0] ? {openingTitle:returningOpening.openingTitle,profileOpening:'model',choices:parsed.choices || returningOpening.choices} : {}),...(openingDialogue && line.speaker && line.speaker===state.encounter ? {campaignOpeningDialogue:true} : {}),
      ...(topic ? {topic} : {}),place:activePlace,turn:current.player.turn,source:'ai',replyTo:playerEntryId};
  });
  if (!rpFocus && parsed.choices) {
    generated[0].choices = parsed.choices;
    const offered = !sheetInquiry && sceneInvitation({...working,pendingReply:null},current);
    if (offered && parsed.choices.includes(offered.label)) generated[0].localOffer = offered.id;
  }
  const firstProse = current.aftermath.findIndex(entry => narrativeRole(entry.role));
  const insertAt = firstProse < 0 ? current.aftermath.length : firstProse;
  const systemTail = current.aftermath.slice(insertAt).filter(entry => !narrativeRole(entry.role));
  const prefix = state.log.slice(0,current.index + 1 + insertAt);
  let effectiveCurrent = current;
  if (travel) {
    const movedPlayer = {...current.player, place:activePlace, target:activePlace};
    prefix[current.index] = movedPlayer;
    effectiveCurrent = {...current, player:movedPlayer};
  }
  const {clockLines=[],alignDate} = !proseOnly && !sheetInquiry
    ? applyNarratedClockAdvance(next, effectiveCurrent, gmText, {travelFrom: travel ? current.player.place : null})
    : {};
  const log = prefix.concat(
    travel ? travel.travelReceipts : [],
    generated,
    systemTail,
    receipts,
    clockLines,
  );
  if (proseOnly) {
    state.log=log;
    return true;
  }
  commitTurnUpdates(next,effectiveCurrent,log,'ai',parsed);
  // Validate model-supplied evidence against the original prose before
  // correcting the calendar label in the player's copy of the scene.
  if (alignDate) {
    for (const line of generated) {
      if (line.role === 'gm') line.text = alignNarratedSceneDate(line.text,next.clock);
    }
  }
  commitProjection(state,next);
  return true;
}
