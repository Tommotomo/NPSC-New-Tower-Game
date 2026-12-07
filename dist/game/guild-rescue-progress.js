// Narrative rescue progress uses the same receipts as the guild buttons. Only
// the next phase can advance; a model's reward or "complete" flag is not proof.
import {guildRescueBoard, performNarratedRescueStep} from './guild.js';
import {guildBranchById, RESCUE_STEP_NAMES, RESCUE_XP} from './guild-data.js';
import {uncertaintyFor, confirmedEvidence} from './rp-evidence.js';
import {travellingParty} from './party.js';
import {shareNpcExperience} from './npc-rewards.js';

const quotes = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const hearsay = /소문|풍문|전해\s*들|회상|꿈에서|어제|예전|지난번|(?:다고|다는|다며).{0,60}(?:말|들|주장|소식|기록|아니|착각|오해|거짓|생각|믿|추측|판단|보고|짐작)|(?:고|길)\s*싶|(?:했는지|됐는지|되었는지|았는지|었는지)|(?:다면|라면|으면)|(?:하려|하려고|하려던|할\s*예정|할\s*계획)|척(?:했|한다)/u;
const phaseActions = [null,
  /(?:장부|의뢰지|구조\s*명부).{0,100}(?:읽(?:었|는다|자|고)|확인(?:했|한다)|살펴(?:봤|보았|본다)|검토(?:했|한다)|넘겼|펼쳤|끈을\s*풀)|(?:읽(?:었|는다)|확인(?:했|한다)).{0,30}(?:장부|구조\s*명부)/u,
  /(?:찾았|찾아냈|발견했|발견했다|위치.{0,30}(?:확인됐|확인했|분명해졌)|(?:얼굴|어깨|모습|신체).{0,35}드러났|(?:목소리|대답|신호).{0,35}(?:들려왔|돌아왔|새어\s*나왔))/u,
  /(?:끌어냈|꺼냈|구출했|빼냈|구해냈|데리고\s*(?:나왔|나온다)|부축해\s*(?:나왔|나온다)|(?:안전한\s*(?:곳|자리|지대)|안전\s*지대|틈\s*밖|바깥).{0,35}(?:옮겼|이송했|데려왔|도착했))/u,
  /(?:인계(?:했|했다|한다|됐|되었)|넘겼|넘겨주었|넘겨줬|(?:당번|의료진|해원결|구난소).{0,45}(?:받았다|인수했다|맡았다)|(?:침상|병상).{0,35}(?:눕혔|옮겼))/u,
];
const carryIncomplete = /(?:아직|여전히).{0,35}(?:끼어|끼였|걸려|갇혀|남아)|(?:다리|허리|몸|하체).{0,35}(?:끼어|끼였|걸려|갇혀)|(?:구조|구출|이송|운반).{0,15}(?:끝나지|완료되지|못했)/u;

function sentences(gm) {
  return (String(gm || '').replace(quotes, ' ').match(/[^.!?。！？\n]+[.!?。！？]*/gu) || [])
    .map(text => text.trim()).filter(text => text && !uncertaintyFor('quest').test(text) && !hearsay.test(text));
}

function evidenceFor(gm, view, step, supplied) {
  // Names inside a ledger quotation can identify its owner, but quoted speech
  // itself never establishes an action. A generic, unrelated rescue is ignored.
  if (!view.person?.name || !gm.includes(view.person.name)) return null;
  const candidates = sentences(gm);
  for (const sentence of candidates) {
    if (supplied && (!confirmedEvidence(gm, supplied, 'quest') || !sentence.includes(supplied.replace(/[.!。！]+$/u, '')))) continue;
    if (!phaseActions[step]?.test(sentence)) continue;
    if (step >= 2 && !sentence.includes(view.person.name)) continue;
    const afterName = sentence.slice(sentence.indexOf(view.person.name) + view.person.name.length);
    if (step === 2 && !/^(?:을|를)\s/u.test(afterName)
      && !/^의\s*(?:.{0,12})?(?:얼굴|어깨|모습|신체|목소리|대답|신호|위치)/u.test(afterName)) continue;
    // Moving a named person's arm, gear or nearby rock is not moving the person.
    if (step >= 3 && !sentence.includes(view.person.name + '을') && !sentence.includes(view.person.name + '를')) continue;
    if (step >= 3 && (/^(?:을|를)\s*위(?:한|해)/u.test(afterName)
      || /\s[가-힣]+(?:을|를)\s/u.test(afterName.slice(1)))) continue;
    if (step === 3 && carryIncomplete.test(gm.replace(quotes, ' '))) continue;
    if (step === 4 && !/(?:인계|구난소|요양소|의료진|해원결|당번|침상|병상)/u.test(sentence)) continue;
    return sentence;
  }
  return null;
}

function candidate(gm, view, updates) {
  const step = view.nextStep;
  if (!step) return null;
  const matches = (Array.isArray(updates) ? updates : []).filter(update => update?.questId === view.id);
  for (const update of matches) {
    if (!['step', 'complete'].includes(update.action)) continue;
    // complete means handoff only, never "mark all remaining steps".
    if (update.action === 'complete' && step !== 4) continue;
    const option = view.choices.find(entry => entry.key === update.step);
    const stepMatches = option || update.step === step || update.step === String(step) || update.step === RESCUE_STEP_NAMES[step - 1];
    if (!stepMatches && !(step === 4 && update.action === 'complete' && update.step == null)) continue;
    const evidence = evidenceFor(gm, view, step, update.evidence);
    if (typeof update.evidence !== 'string' || !evidence) continue;
    return {choice:option?.key || (step === 1 ? 'ledger' : step === 4 ? 'handoff' : 'narrated'), evidence};
  }
  const evidence = evidenceFor(gm, view, step);
  return evidence ? {choice:step === 1 ? 'ledger' : step === 4 ? 'handoff' : 'narrated', evidence} : null;
}

function receiptFor(state, view, {choice, evidence}, {id, turn, source, recoveredFrom}, extra) {
  return {id:crypto.randomUUID(), role:'system', place:state.place, turn,
    text:'구조 진행 · ' + RESCUE_STEP_NAMES[view.nextStep - 1] + ' · ' + view.person.name,
    source, rpGuildRescueOf:id, rescueEvidence:evidence,
    ...(recoveredFrom ? {recoveredFrom} : {}),
    ...(extra || {guildRescue:{id:view.id, step:view.nextStep, choice, floor:view.floor, kind:view.kind, partner:view.partner, solo:view.solo}})};
}

export function applyGuildRescueProgress(state, {gm = '', questUpdates = [], turn = state.turn, id, source = 'local', aftermath = []} = {}) {
  if (!id || turn !== state.turn || typeof gm !== 'string' || state.log.some(line => line.rpGuildRescueOf === id)
    || aftermath.some(line => line.guildRescue || /^(?:player\.sheet|atlas\.record|cast\.record)$/u.test(line.topic))) return [];
  const view = guildRescueBoard(state).active;
  if (!view?.here || !view.nextStep) return [];
  const selected = candidate(gm, view, questUpdates);
  if (!selected) return [];
  const participants = [...travellingParty(state)];
  const result = performNarratedRescueStep(state, {id:view.id, choice:selected.choice});
  const receipt = receiptFor(state, view, selected, {id, turn, source}, result.extra);
  if (result.settled) receipt.text = result.text;
  if (state.career?.npcGrowth) receipt.npcParticipants = participants;
  state.log.push(receipt);
  state.field.revision++;
  if (result.settled) shareNpcExperience(state, {id:'quest:' + view.id, xp:RESCUE_XP, names:participants, reason:receipt.text, kind:'quest'});
  return [{questId:view.id, step:view.nextStep, settled:Boolean(result.settled), receipt}];
}

// Old saves are repaired without changing the sealed history or granting any
// reward. Re-run after rewind: removed evidence then cannot recreate progress.
export function recoverGuildRescueProgress(state) {
  if (state.pendingReply || !state.field?.guild?.rescue?.active || !Array.isArray(state.log)) return [];
  const view = guildRescueBoard(state).active;
  if (!view?.nextStep || view.nextStep >= 4) return [];
  const acceptedIndex = state.log.findLastIndex(line => line.guildRescue?.id === view.id && line.guildRescue.accepted);
  if (acceptedIndex < 0) return [];
  const groups = new Map();
  for (const line of state.log.slice(acceptedIndex + 1)) {
    if (line.turn > state.turn || !['player', 'gm'].includes(line.role)) continue;
    let group = groups.get(line.turn);
    if (!group) groups.set(line.turn, group = {turn:line.turn, lines:[], player:null});
    if (line.role === 'player') group.player = line;
    else group.lines.push(line);
  }
  const recorded = [];
  for (const group of groups.values()) {
    const current = guildRescueBoard(state).active;
    if (!current || current.nextStep >= 4) break;
    if (!group.lines.length || group.lines.some(line => /^(?:player\.sheet|atlas\.record|cast\.record)$/u.test(line.topic))) continue;
    const step = current.nextStep;
    const branch = guildBranchById.get(current.branch);
    const place = group.lines[0].place;
    if (group.lines.some(line => line.place !== place) || (step === 1 ? place !== branch?.place : place !== 'tower' + current.floor)) continue;
    // A prior canonical phase must already have happened by this scene.
    const prior = state.log.findLast(line => line.guildRescue?.id === current.id && line.guildRescue.step === step - 1);
    if (prior && (prior.recoveredFrom?.turn ?? prior.turn) >= group.turn) continue;
    const historical = {...current, here:true, choices:[]};
    const selected = candidate(group.lines.map(line => line.text).join('\n\n'), historical, []);
    if (!selected) continue;
    const receipt = receiptFor({...state, place}, current, selected, {
      id:group.player?.id || group.lines[0].replyTo || group.lines[0].id, turn:state.turn, source:'local',
      recoveredFrom:{turn:group.turn, ids:group.lines.map(line => line.id)},
    });
    state.log.push(receipt);
    recorded.push({questId:current.id, step, settled:false, receipt});
  }
  if (recorded.length) {
    state.field.revision++;
    // Old replay undo data predates these recovered mechanical receipts. Keep
    // future regeneration prose-only instead of replaying a stale domain stamp.
    delete state.completedScene;
  }
  return recorded;
}
