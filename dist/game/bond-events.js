import {BOND_STORIES} from './bond-stories.js';
import {BOND_CHAPTERS} from './bond-chapters.js';
import {BOND_ASCENT_FLOORS, BOND_TRUST_FLOORS, bondProgress, bondQuestId} from './bond-progress.js';
import {partyRoster, speakerAliases} from './party.js';
import {isNonSceneLookup, scanScenePresence} from './party-events.js';
import {departurePeople} from './travel-presence.js';
import {floorSceneContext} from './floor-world.js';

const quietTurns = 3;

function samePerson(a, b) {
  return a === b || speakerAliases(a).includes(b) || speakerAliases(b).includes(a);
}

function removeMatching(set, target) {
  set.delete(target);
  for (const name of [...set]) if (samePerson(name, target)) set.delete(name);
}

function personInText(text, name) {
  return Boolean(text) && speakerAliases(name).some(alias => text.includes(alias));
}

function departedInCurrentStay(state) {
  const log = state?.log;
  if (!Array.isArray(log) || !log.length) return new Set();
  let stayStart = log.length;
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (!entry) continue;
    if (entry.place !== state.place) break;
    stayStart = i;
    if (entry.role === 'player' && (entry.localDeparture || ['move', 'start-campaign'].includes(entry.sceneAction))) break;
  }
  if (stayStart >= log.length) return new Set();
  const skippedTurns = new Set();
  for (let i = stayStart; i < log.length; i++) {
    const entry = log[i];
    if (!entry) continue;
    if (entry.topic === 'player.sheet' || entry.topic === 'cast.record' ||
        (entry.role === 'player' && isNonSceneLookup(entry))) {
      skippedTurns.add(entry.turn);
    }
  }
  const departed = new Set();
  for (let i = stayStart; i < log.length; i++) {
    const entry = log[i];
    if (!entry) continue;
    if (entry.role === 'system' && entry.person) {
      if (entry.partyAction === 'dismiss' || entry.partyAction === 'leave') departed.add(entry.person);
      else if (entry.partyAction === 'meet' || entry.partyAction === 'focus' || entry.partyAction === 'join') removeMatching(departed, entry.person);
      continue;
    }
    if (skippedTurns.has(entry.turn)) continue;
    if (entry.role === 'companion' && !entry.bondId && entry.speaker) {
      removeMatching(departed, entry.speaker);
    } else if (entry.role === 'gm' && entry.text) {
      const scanned = scanScenePresence(state, entry.text);
      for (const name of scanned.departed) departed.add(name);
      for (const name of scanned.present) removeMatching(departed, name);
    }
  }
  return departed;
}

function nextEvent(story, pair) {
  const {id, quest} = story, chapter = BOND_CHAPTERS[id];
  const seen = kind => pair.heard.has(kind) || pair.dismissed?.has(kind);
  if (!seen('dialogue')) return {kind:'dialogue', lines:story.lines};
  if (quest && !pair.offers.has(bondQuestId(id))) return {kind:'offer', quest, questId:bondQuestId(id)};
  if (!seen('ascent') && pair.floors.size >= BOND_ASCENT_FLOORS) {
    return {kind:'ascent', ...chapter.ascent};
  }
  const trust = quest ? pair.firstQuestDone : seen('ascent') && pair.floors.size >= BOND_TRUST_FLOORS;
  if (!seen('trust') && trust) return {kind:'trust', ...chapter.trust};
  if (chapter.quest && pair.firstQuestDone && seen('trust') && !pair.offers.has(bondQuestId(id,true))) {
    return {kind:'offer', quest:chapter.quest, questId:bondQuestId(id,true)};
  }
  if (chapter.epilogue && pair.completedQuests.has(bondQuestId(id,true)) && !seen('epilogue')) {
    return {kind:'epilogue', ...chapter.epilogue};
  }
  return null;
}

// Called after movement, departures, and any model-reported introductions have settled.
// Existing journal entries are also the persisted receipts for older and newer slots.
export function settleBondEvent(state, actionId) {
  if (state?.ui?.rpFocus === true) return;
  const action = state.log.findLast(line => line.id === actionId && line.role === 'player');
  if (!action || action.turn !== state.turn || !['move','discover','inspect','act'].includes(action.sceneAction)) return;
  if (state.log.some(line=>line.turn===action.turn && line.recoveryAction)) return;
  if (isNonSceneLookup(action) || /[?？]|말을?\s*걸|물어|묻는다/u.test(action.text)) return;
  const present = new Set(partyRoster(state).present);
  for (const name of departurePeople(state)) removeMatching(present, name);
  for (const name of departedInCurrentStay(state)) removeMatching(present, name);
  if (present.size < 2) return;
  const floor = floorSceneContext(state);
  if (floor?.boss?.stage === 'sighted' || floor?.sideEncounter?.stage === 'sighted') return;
  const speakers = new Set();
  let hasAiReply = false;
  const gmParts = [];
  for (let i = state.log.length - 1; i >= 0; i--) {
    const line = state.log[i];
    if (state.turn - line.turn >= quietTurns) break;
    if (line.turn === state.turn) {
      if (line.role === 'roll' || line.audience === 'player' || line.topic === 'cast.record' || line.topic === 'atlas.record' ||
          line.topic === 'player.sheet' || line.firstAscent) return;
      if (line.source === 'ai' && (line.role === 'gm' || line.role === 'companion')) hasAiReply = true;
      if (line.role === 'gm' && !line.bondId && line.text) gmParts.unshift(line.text);
      if (line.role === 'companion' && !line.bondId && line.speaker) speakers.add(line.speaker);
      if (speakers.size > 1) return;
    }
    if (line.bondId || line.dismissedBonds?.length) return;
  }
  // Never append unrelated canned bond lines onto an AI turn that already has live character dialogue.
  if (hasAiReply && speakers.size > 0) return;
  const turnGm = gmParts.join('\n');
  const sceneText = hasAiReply ? [action.text, turnGm].filter(Boolean).join('\n') : '';
  const mentionedInTurn = hasAiReply
    ? new Set([
        ...[...present].filter(name => personInText(sceneText, name)),
        ...(turnGm ? scanScenePresence(state, turnGm).present : []),
      ])
    : null;
  const progress = bondProgress(state);
  let selected;
  const focusPeople = new Set([state.companion,state.encounter].filter(Boolean));
  for (const story of BOND_STORIES) {
    if (!story.people.every(name => present.has(name) && name !== state.player.name)) continue;
    // If an AI narration turn focuses on specific character(s), do not inject an offstage bond partner.
    if (mentionedInTurn?.size && !story.people.every(name => mentionedInTurn.has(name))) continue;
    const pair = progress.get(story.id);
    const focus = story.people.filter(name=>focusPeople.has(name)).length;
    if (selected && (selected.lastTurn < pair.lastTurn ||
        selected.lastTurn === pair.lastTurn && selected.focus >= focus)) continue;
    const event = nextEvent(story, pair);
    if (event) selected = {story, event, lastTurn:pair.lastTurn, focus};
  }
  if (!selected) return;

  const {story,event} = selected;
  const common = {turn:state.turn, place:state.place, bondId:story.id, bondEvent:event.kind,
    ...(event.label ? {bondLabel:event.label} : {})};
  function say(speaker, text) {
    state.log.push({...common, id:crypto.randomUUID(), role:'companion', speaker, text});
  }
  if (event.quest) {
    say(story.people[1], event.quest.offer);
    state.log.push({...common, id:crypto.randomUUID(), role:'system', bondOffer:event.questId,
      text:'인연 의뢰 제안 · ' + event.quest.title + ' · ' + story.people.join(' · ')});
    state.field.revision++;
  } else {
    story.people.forEach((name, index) => say(name, event.lines[index]));
  }
}
