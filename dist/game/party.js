import {priorBond} from './prior-bonds.js';
import {cityNpc,kuduniRecognition,metCityNpc} from './city-npcs.js';
import {castCanon,cityNpcs} from './cast-canon-data.js';
import {castPerson,characterReference,npcLevel} from './cast-library.js';
import {characterAffinities} from './affinity.js';
import {metMagoHere,metTowerNpcs,permitsMagoPresence} from './tower-npc.js';
import {plausiblePersonName} from './person-names.js';
import {towerNpcs} from './tower-npc-data.js';
export {localRoles,nameless,plausiblePersonName} from './person-names.js';

const customRole = '직접 등록한 인물';
export const MAX_PARTY_SIZE=5;
const companionLimit=MAX_PARTY_SIZE-1;
const roleSuffixes = ['상인','사공','짐꾼','주인','장인','당번','주민','아이','종지기','돛지기','제분공','점원'];
const compactText = value => String(value ?? '').replace(/\s+/gu,'');
const stripHonorific = value => String(value ?? '').trim().replace(/\s*(?:씨|님)$/u,'').trim();

export function localShopkeepers(placeId) {
  return placeId === 'prep' ? ['준비실 보급 상인'] : [];
}

const irePair = name => name==='채이레' || name==='위새봄';

// Read committed trust, not relationship labels, the other traveller's score, or a draft turn.
// The affinity replay reads partyRoster (the actual people), never travelPartner.
export function canSeparateIre(state) {
  if (!state?.player || !Array.isArray(state.log)) return false;
  const record = characterAffinities(state).get('채이레');
  const trust = state.career?.relationshipTrust ? record?.trust : record?.score;
  return Number.isFinite(trust) && trust>60;
}

export function travelPartner(name, playerName, state) {
  if (name === playerName) return null;
  const partner = castPerson(name)?.travelPartner;
  if (partner && irePair(name) && canSeparateIre(state)) return null;
  return partner && partner !== playerName ? partner : null;
}

export function withTravelPartners(names,playerName,state) {
  const result = new Set(names);
  for (const name of names) {
    const partner = travelPartner(name,playerName,state);
    if (partner) result.add(partner);
  }
  return [...result];
}

export function partyAdmission(members,name,playerName,state,mode='linked') {
  const group=mode==='only' ? [name] : withTravelPartners([name],playerName,mode==='pair' ? undefined : state);
  const needed=group.filter(person=>!members.includes(person)).length;
  const free=Math.max(0,companionLimit-members.length);
  return {group,needed,free,blocked:needed>free ? '파티 정원은 등반자를 포함해 '+MAX_PARTY_SIZE+'명이야. '+group.join('·')+' 동행에는 '+needed+'자리가 필요하고 현재 빈자리는 '+free+'개야.' : ''};
}

export function speakerAliases(name) {
  if (typeof name !== 'string') return [];
  const trimmed = name.trim();
  if (!trimmed) return [];
  const out = new Set();
  const tokens = trimmed.split(/\s+/u).filter(Boolean);
  if (tokens.length > 1) {
    for (let i = 1; i < tokens.length; i++) {
      const suffix = tokens.slice(i).join(' ');
      if (suffix.length >= 2) out.add(suffix);
    }
  }
  const last = tokens.at(-1) || '';
  for (const role of roleSuffixes) {
    if (last.length > role.length && last.endsWith(role)) out.add(role);
  }
  if (!cityNpc(trimmed) && /^[가-힣]{3}$/u.test(trimmed) && !/^(?:남궁|사공)/u.test(trimmed)) {
    out.add(trimmed.slice(1));
  }
  out.delete(trimmed);
  return [...out];
}

export function resolveSpeakerAlias(rawName, candidates = []) {
  if (typeof rawName !== 'string') return null;
  const clean = rawName.trim();
  const stripped = stripHonorific(clean);
  if (!stripped) return null;
  const unique = [...new Set([...candidates].filter(name => typeof name === 'string' && name.trim()))];
  const exact = unique.find(name => name === clean || name === stripped);
  if (exact) return exact;
  const compactStripped = compactText(stripped);
  const compactMatch = unique.find(name => compactText(name) === compactStripped);
  if (compactMatch) return compactMatch;
  const matches = unique.filter(candidate => {
    const aliases = speakerAliases(candidate);
    if (aliases.some(alias => alias === clean || alias === stripped || compactText(alias) === compactStripped)) return true;
    // Handle prefixed role + name such as "짐꾼 수린" or "선장 차무연".
    if (stripped.endsWith(' ' + candidate)) return true;
    return false;
  });
  return matches.length === 1 ? matches[0] : null;
}

export function partyPerson(name,state) {
  if (!name) return null;
  const person = castPerson(name) || metCityNpc(state,name);
  if (!person) {
    const npc=metTowerNpcs(state).find(record=>record.name===name);
    return {name,role:npc?.role ?? customRole,...(npc ? {gender:npc.gender} : {}),canon:false,expedition:Boolean(npc),
      ...(state && travellingParty(state).includes(name) ? {progression:{level:npcLevel(state,name),job:null,branch:null}} : {}),
      craft:npc?.background.join('\n\n') ?? '',appearance:'',manner:'',speech:[],relationships:[]};
  }
  const ref = characterReference(person,state);
  const local = person.canon === false;
  return {name,gender:ref.gender,...(ref.age ? {age:ref.age} : {}),role:local ? person.role : ref.title,
    canon:!local,...(local ? {expedition:true,group:person.group} : {}),
    progression:ref.progression ?? (travellingParty(state || {}).includes(name) ? {level:npcLevel(state,name),job:null,branch:null} : null),
    craft:ref.background.join('\n\n'),appearance:ref.appearance.join('\n\n'),
    manner:ref.behavior.join('\n\n'),speech:ref.speech,...(ref.voice ? {voice:ref.voice} : {}),relationships:ref.relationships,
    ...(ref.hometown ? {hometown:ref.hometown} : {}),
    ...(ref.brief ? {brief:ref.brief} : {}),...(ref.summary ? {summary:ref.summary} : {}),
    ...(ref.records ? {records:ref.records} : {})};
}

export function scenePerson(state) {
  return partyPerson(state.encounter || state.companion,state);
}

export function listPartyNames(playerName) {
  return castCanon.map(person=>person.name).filter(name=>name!==playerName);
}

export function validPartyName(name) {
  return name === null || (typeof name === 'string' && name.length > 0 && name.length <= 40 &&
    name === name.trim() && !/[\u0000-\u001f\u007f]/u.test(name));
}

export function readPartyName(name, playerName) {
  const result = typeof name === 'string' ? name.trim() : '';
  if (!validPartyName(result)) throw Error('인물 이름을 1~40자로 적어 줘.');
  if (result === playerName) throw Error('현재 등반자와 다른 인물을 선택해 줘.');
  return result;
}

// New snapshots keep separate lists for the group on the road and people at this place.
// Older slots only have a traveller and a conversation partner.
// A later drop in trust must not make an agreed solo journey unsaveable
// or move somebody into a full party when that save is loaded.
function hadSeparateJourney(state) {
  const decision=state.log?.findLast(line=>line?.campaignStart && line.openingChoice ||
    irePair(line?.person) && (line.partyAction==='join' || line.partyAction==='leave'));
  return decision?.separateJourney===true;
}

export function restorePartyRoster(state, actor=state.player?.name, turn=state.turn, trustState=state) {
  if (!Object.hasOwn(state,'partyMembers')) state.partyMembers = state.companion ? [state.companion] : [];
  if (!Object.hasOwn(state,'scenePeople')) {
    const visitors = new Set();
    // Older saves already showed residents named by the current turn's city receipt.
    if (Array.isArray(state.log)) for (const line of state.log) {
      if (!line || line.turn !== turn || line.place !== state.place) continue;
      if (line.role === 'system' && line.cityEvent && Array.isArray(line.people)) {
        for (const name of line.people) {
          if (typeof name === 'string' && validPartyName(name) && name !== actor) visitors.add(name);
        }
      }
      if (line.partyAction === 'dismiss' || line.partyAction === 'leave') visitors.delete(line.person);
    }
    if (state.encounter) visitors.add(state.encounter);
    for (const name of Array.isArray(state.partyMembers) ? state.partyMembers : []) visitors.delete(name);
    state.scenePeople = [...visitors];
  }
  if (!Object.hasOwn(state,'collaborators')) state.collaborators = [];
  // In older saves one member could already be travelling while the other
  // was visiting or absent. Keep the original leader, focus and helpers.
  if (validRosterShape(state)) {
    const independent=hadSeparateJourney(state) || hadSeparateJourney(trustState);
    const restoreGroup=names=>independent ? [...new Set(names)] : withTravelPartners(names,actor,trustState);
    const original=restoreGroup(state.partyMembers);
    const keep=new Set();
    for (const name of original) {
      if (keep.has(name)) continue;
      const group=restoreGroup([name]);
      if (keep.size+group.length<=companionLimit) for (const member of group) keep.add(member);
    }
    state.partyMembers=original.filter(name=>keep.has(name));
    state.companion=state.partyMembers[0] || null;
    state.scenePeople=restoreGroup([...state.scenePeople,...original.filter(name=>!keep.has(name))]).filter(name=>!keep.has(name));
  }
  if (Array.isArray(state.removedPeople)) {
    const present = new Set([...(Array.isArray(state.partyMembers) ? state.partyMembers : []), ...(Array.isArray(state.scenePeople) ? state.scenePeople : []), ...(Array.isArray(state.collaborators) ? state.collaborators : [])]);
    if (state.encounter) present.add(state.encounter);
    const clean = [...new Set(state.removedPeople.filter(name => typeof name === 'string' && validPartyName(name) && !storyPerson(name) && name !== actor && !present.has(name)))];
    if (clean.length) state.removedPeople = clean;
    else delete state.removedPeople;
  }
}

function nameList(value) {
  return Array.isArray(value) && value.every(name => typeof name === 'string' && validPartyName(name)) &&
    new Set(value).size === value.length;
}

function validRosterShape(state) {
  const {partyMembers,scenePeople,collaborators} = state;
  if (!nameList(partyMembers) || !nameList(scenePeople) || !nameList(collaborators)) return false;
  const present = new Set([...partyMembers,...scenePeople]);
  return state.companion === (partyMembers[0] || null) && present.size === partyMembers.length + scenePeople.length &&
    (state.encounter === null || present.has(state.encounter)) && collaborators.every(name => present.has(name));
}

function validRemovedPeople(state) {
  const removed = state.removedPeople;
  if (removed === undefined) return true;
  if (!nameList(removed)) return false;
  const present = new Set([...state.partyMembers, ...state.scenePeople, ...state.collaborators]);
  if (state.encounter) present.add(state.encounter);
  return removed.every(name => !storyPerson(name) && name !== state.player?.name && !present.has(name));
}

export function validPartyRoster(state) {
  return validRosterShape(state) && validRemovedPeople(state) && state.partyMembers.length<=companionLimit &&
    state.partyMembers.every(name=>{
      const partner=travelPartner(name,state.player?.name,state);
      return !partner || state.partyMembers.includes(partner) || (irePair(name) && hadSeparateJourney(state));
    });
}

// 독립 활동 장부를 직접 읽는다(npc-activities.js가 이 파일을 불러오므로 거꾸로 불러오지 않는다).
export function npcActivityGoal(state,name) {
  const scheduled=state?.career?.npcActivities?.scheduled;
  return Array.isArray(scheduled) ? scheduled.find(goal=>Array.isArray(goal?.names) && goal.names.includes(name)) || null : null;
}

export function travellingParty(state) {
  return state.partyMembers ?? (state.companion ? [state.companion] : []);
}

// Portraits get their subjects from the scene or roster. Only travelling together reveals a level.
export function npcPortraitLevel(state,name) {
  if (!name || name === state.player?.name) return null;
  const level = castPerson(name)?.progression?.level;
  if (travellingParty(state).includes(name)) return npcLevel(state,name);
  return level == null ? null : '???';
}

// 장면과 「만난 사람」에 남는 인물은 고정 인물과 도시·탑의 특별 인물뿐이다. 그 밖의 엑스트라(짐꾼·행인 등)는
// 서술 속 목소리로만 나오고 명단에는 오르지 않는다. 지금 함께 다니는 일행은 예외로 그대로 둔다.
const STORY_PEOPLE = new Set([...castCanon.map(person => person.name), ...cityNpcs.map(person => person.name), ...towerNpcs.map(npc => npc.name)]);
export function storyPerson(name) {
  return typeof name === 'string' && STORY_PEOPLE.has(name);
}

// 고정 인물·도시와 탑의 특별 인물을 제외한 엑스트라·오류 항목만 「만난 사람」 목록에서 지울 수 있다.
export function canRemoveMetPerson(name) {
  return typeof name === 'string' && validPartyName(name) && !storyPerson(name);
}

export function removedPeopleSet(state) {
  return new Set(Array.isArray(state?.removedPeople) ? state.removedPeople : []);
}

function unremovePerson(state, name) {
  if (!Array.isArray(state?.removedPeople) || !state.removedPeople.includes(name)) return;
  const next = state.removedPeople.filter(entry => entry !== name);
  if (next.length) state.removedPeople = next;
  else delete state.removedPeople;
}

// 플레이어가 메뉴(인물 등록·첫 만남 고르기)로 직접 들인 인물은 엑스트라가 아니다.
function registeredPeople(state) {
  const names = new Set();
  for (const line of state?.log || []) {
    if (line?.partyAction && line.person && (line.source === 'menu' || line.openingChoice)) names.add(line.person);
  }
  return names;
}

// 장면·「만난 사람」 명단에 오를 수 있는지: 고정 인물·도시와 탑의 특별 인물·직접 들인 인물·지금 일행(목록에서 삭제한 항목 제외).
export function rosterPersonCheck(state) {
  const removed = removedPeopleSet(state);
  const registered = registeredPeople(state);
  const travellers = new Set(travellingParty(state));
  return name => {
    if (storyPerson(name)) return true;
    if (removed.has(name)) return false;
    return registered.has(name) || travellers.has(name);
  };
}

export function partyRoster(state) {
  const travellers = [...travellingParty(state)];
  const allowed = rosterPersonCheck(state);
  const present = [...new Set([...travellers,...(state.scenePeople ?? (state.encounter ? [state.encounter] : [])).filter(allowed)])];
  const known = new Set((state.player?.priorBonds || []).map(bond=>bond.person));
  for (const line of state.log || []) {
    if (line.partyAction && line.person) known.add(line.person);
    if (line.role === 'companion' && line.speaker) known.add(line.speaker);
    if (line.role === 'system' && line.cityEvent && Array.isArray(line.people)) {
      for (const name of line.people) known.add(name);
    }
  }
  for (const name of present) known.add(name);
  return {travellers,present,helpers:[...(state.collaborators ?? [])],
    known:[...known].filter(name => typeof name === 'string' && validPartyName(name) && name !== state.player?.name && allowed(name))};
}

// Only an introduction that actually happened in roleplay supplies an in-world identity.
export function storyIntroduction(state,name) {
  const first = state.log?.find(line => line.partyAction === 'meet' && line.person === name);
  return first && ['local','ai'].includes(first.source) && typeof first.evidence === 'string' && first.evidence.trim() ? first : null;
}

export function castIdentityKnown(state,name) {
  if (!castPerson(name)) return false;
  if (priorBond(state.player,name)) return true;
  const introduction = new RegExp('(?:^|[.!?…]\\s*|(?:나는|저는|난|전|제\\s*이름은|내\\s*이름은)\\s*)'+name+
    '(?:입니다|이에요|예요|이야|야|이?라고\\s*(?:해|합니다)|이오|이라\\s*(?:하|부르))','u');
  const namedSelf = new RegExp('(?:자신|자기|본인)(?:을|의\\s*이름을)\\s*'+name+'(?:이?라고|이라|라)\\s*(?:소개|밝)','u');
  return state.log.some(line=>
    line.role==='system' && line.cityEvent && line.people?.includes(name) ||
    line.person===name && line.partyAction==='meet' && (line.openingChoice || namedSelf.test(line.evidence || '')) ||
    line.role==='companion' && line.speaker===name && (line.topic==='party.introduce' || introduction.test(line.text)));
}

export function includeScenePeople(state,names) {
  const visitors = new Set(state.scenePeople);
  const allowed = rosterPersonCheck(state);
  const arriving=[...names].filter(name=>!visitors.has(name) && !state.partyMembers.includes(name));
  for (const name of withTravelPartners(arriving,state.player.name,state)) {
    if (allowed(name) && plausiblePersonName(name) && name !== state.player.name && !state.partyMembers.includes(name)) visitors.add(name);
  }
  state.scenePeople = [...visitors];
}

const receiptLabels = {meet:'만남',focus:'대화 상대',join:'동행 시작',leave:'동행 종료',
  cooperate:'현장 협력 시작','end-cooperation':'현장 협력 종료',dismiss:'대화 마침'};
const joinModes = new Map([['join','linked'],['join-only','only'],['join-pair','pair']]);

function note(state,action,person,meta) {
  const entry = {id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,
    partyAction:action,person,text:receiptLabels[action]+' · '+person,source:meta.source};
  if (meta.replyTo) entry.replyTo=meta.replyTo;
  if (meta.evidence) entry.evidence=meta.evidence;
  if (irePair(person) && (action==='leave' || action==='join') && (meta.separateJourney || canSeparateIre(state))) {
    entry.separateJourney=true;
  }
  state.log.push(entry);
  if (meta.source==='menu' && (action==='meet' || action==='focus')) {
    if (priorBond(state.player,person)) entry.text+=' · '+state.player.name+'의 얼굴을 알아본다.';
    const recognition=kuduniRecognition(state,person);
    if (recognition && metCityNpc(state,person)) entry.text+=' · '+recognition;
  }
}

function applyToPerson(state,action,person,meta) {
  const travelling=state.partyMembers.includes(person);
  const visiting=state.scenePeople.includes(person);
  const helping=state.collaborators.includes(person);
  switch (action) {
    case 'meet':
      if (travelling || visiting) {
        if (state.encounter===person || meta.source!=='menu') return false;
        state.encounter=person;
        note(state,'focus',person,meta);
        return true;
      }
      state.scenePeople=[...state.scenePeople,person];
      state.encounter=person;
      break;
    case 'join':
    case 'cooperate':
      if (action==='join' ? travelling : helping) return false;
      if (!(travelling || visiting)) {
        if (meta.source!=='menu') return false;
        applyAction(state,'meet',person,meta);
      }
      if (action==='join') {
        state.partyMembers=[...state.partyMembers,person];
        state.companion=state.partyMembers[0];
        state.scenePeople=state.scenePeople.filter(name=>name!==person);
      } else {
        state.collaborators=[...state.collaborators,person];
      }
      break;
    case 'end-cooperation':
      if (!helping) return false;
      state.collaborators=state.collaborators.filter(name=>name!==person);
      break;
    case 'leave':
    case 'dismiss':
      if (action==='leave' ? !travelling : (!visiting && state.encounter !== person && !helping)) return false;
      if (helping) applyAction(state,'end-cooperation',person,meta);
      if (action==='leave') {
        state.partyMembers=state.partyMembers.filter(name=>name!==person);
        state.companion=state.partyMembers[0] || null;
      } else {
        state.scenePeople=state.scenePeople.filter(name=>name!==person);
      }
      if (state.encounter===person) state.encounter=null;
      if (!state.encounter && person==='위새봄' && canSeparateIre(state) &&
          state.scenePeople.length===1 && state.scenePeople[0]==='채이레' && !state.partyMembers.length) {
        state.encounter='채이레';
      }
      break;
    default:
      throw Error('만남 또는 동행 방식을 선택해 줘.');
  }
  note(state,action,person,meta);
  return true;
}

function blocksBattlePartyChange(state,action,person,meta) {
  const battle=state.career?.npcGrowth?.battle;
  if (!battle || battle.floor!==state.tower?.activeFloor || state.place!=='tower'+battle.floor ||
      state.tower.clearedFloors.includes(battle.floor)) return false;
  const joinMode=joinModes.get(action);
  const changesRoster=joinMode ? partyAdmission(state.partyMembers,person,state.player.name,state,joinMode).needed>0
    : action==='leave' || action==='leave-only' ? state.partyMembers.includes(person)
    : action==='disband' && state.partyMembers.length>0;
  if (!changesRoster) return false;
  const message='전투 중에는 동행을 바꿀 수 없어. 전투를 마치거나 철수한 뒤 다시 선택해 줘.';
  if (meta.source==='menu') throw Error(message);
  if (!state.log.some(line=>line.replyTo===meta.replyTo && line.partyBattleBlockedFor===person && line.partyBattleAction===action)) {
    state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:message,
      source:meta.source,replyTo:meta.replyTo,partyBattleBlockedFor:person,partyBattleAction:action,
      ...(meta.evidence ? {evidence:meta.evidence} : {})});
  }
  return true;
}

function applyAction(state,action,person,meta) {
  const joinMode=joinModes.get(action);
  // 서술·모델이 만난 엑스트라는 만남·일행·협력으로 들이지 않는다. 메뉴로 직접 들이는 인물과 이미 일행인 사람은 그대로.
  if (meta.source !== 'menu' && (joinMode || action==='meet' || action==='cooperate') && !rosterPersonCheck(state)(person)) return false;
  if (blocksBattlePartyChange(state,action,person,meta)) return false;
  if (joinMode) {
    const {blocked,group,needed}=partyAdmission(state.partyMembers,person,state.player.name,state,joinMode);
    if (!needed || (meta.source!=='menu' && group.some(name=>!state.partyMembers.includes(name) && !state.scenePeople.includes(name)))) return false;
    if (blocked) {
      if (meta.source==='menu') throw Error(blocked);
      const prior=state.log.find(row=>row.replyTo===meta.replyTo && row.partyFullFor?.includes(person));
      if (!prior) {
        state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:blocked,
          source:meta.source,replyTo:meta.replyTo,partyFullFor:group,evidence:meta.evidence,
          ...(meta.relatedEvidence?.length ? {relatedEvidence:meta.relatedEvidence} : {})});
      } else {
        const additional=[meta.evidence,...(meta.relatedEvidence || [])].filter(evidence=>evidence && evidence!==prior.evidence);
        if (additional.length) prior.relatedEvidence=[...new Set([...(prior.relatedEvidence || []),...additional])];
      }
      return false;
    }
    for (const name of group) {
      const receipt = name===person ? {...meta,separateJourney:joinMode==='only'} :
        {source:meta.source,replyTo:meta.replyTo,evidence:meta.relatedEvidence?.[0]};
      applyToPerson(state,'join',name,receipt);
      if (meta.source==='menu') unremovePerson(state,name);
    }
    return true;
  }
  if (action==='leave-only') return applyToPerson(state,'leave',person,{...meta,separateJourney:true});
  const arriving = action==='meet' && !state.scenePeople.includes(person) && !state.partyMembers.includes(person);
  const changed = applyToPerson(state,action,person,meta);
  if (changed && meta.source==='menu' && ['meet','cooperate'].includes(action)) unremovePerson(state,person);
  const partner = travelPartner(person,state.player.name,state);
  if (!changed || !partner || (!arriving && action!=='leave' && action!=='dismiss')) return changed;
  // Talking to one person or asking them to help remains an individual choice.
  // Don't substitute the companion's name into the first person's RP evidence.
  const linked = {source:meta.source,replyTo:meta.replyTo};
  if (arriving) {
    if (!state.scenePeople.includes(partner) && !state.partyMembers.includes(partner)) {
      state.scenePeople = [...state.scenePeople,partner];
      note(state,'meet',partner,linked);
    }
  } else {
    applyToPerson(state,action,partner,linked);
  }
  return true;
}

export function changeParty(state,action,name) {
  if (state.pendingReply) throw Error('진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있어.');
  if (action==='disband') {
    const members=state.partyMembers;
    if (!members.length || (name!=null && !members.includes(name))) return false;
    blocksBattlePartyChange(state,action,name,{source:'menu'});
    for (const member of members) applyToPerson(state,'leave',member,{source:'menu'});
    return true;
  }
  const leaving = action==='leave' || action==='leave-only';
  const fallback = leaving ? state.companion : action==='dismiss' ? state.encounter : null;
  if (name == null && !fallback && (leaving || action==='dismiss')) return false;
  const person=readPartyName(name ?? fallback,state.player.name);
  if (action==='join' || action==='cooperate') {
    // 다른 곳에서 독립 활동(npc-activities.js) 중인 사람은 끝날 때까지 부를 수 없다.
    // 같은 자리에서 다시 부르면 활동이 중단된다(npc-activities.js의 interrupted 규칙).
    const goal=npcActivityGoal(state,person);
    if (goal && goal.place!==state.place && !state.partyMembers.includes(person)) {
      const left=Math.max(0,(goal.dueAt ?? 0)-(state.clock?.elapsedMinutes ?? 0));
      const last=person.charCodeAt(person.length-1)-0xac00;
      const topic=last>=0 && last<11172 ? (last%28 ? '은' : '는') : '은(는)';
      throw Error(person+topic+' 지금 다른 곳에서 독립 활동 중이야'+(left ? ' (약 '+Math.ceil(left/60)+'시간 남음)' : '')+'. 활동이 끝난 뒤 다시 불러 줘.');
    }
  }
  if (action==='dismiss' && person==='위새봄' && state.partyMembers.includes(person) &&
      partyRoster(state).present.includes('채이레') && canSeparateIre(state)) action='leave';
  return applyAction(state,action,person,{source:'menu'});
}

// 장면에서 엑스트라로 붙었거나 오류로 들어온 비고정 항목을 「만난 사람」 목록과 현재 자리에서 지운다.
export function removeMetPerson(state,name) {
  if (state.pendingReply) throw Error('진행 중인 장면이 끝나면 만난 사람 목록을 정리할 수 있어.');
  const person=readPartyName(name,state.player?.name);
  if (storyPerson(person)) throw Error('고정 인물과 도시·탑의 특별 인물은 만난 사람 목록에서 삭제할 수 없어.');
  const partyMembers=Array.isArray(state.partyMembers) ? state.partyMembers : [];
  const scenePeople=Array.isArray(state.scenePeople) ? state.scenePeople : [];
  const collaborators=Array.isArray(state.collaborators) ? state.collaborators : [];
  const travelling=partyMembers.includes(person);
  if (travelling) blocksBattlePartyChange(state,'leave',person,{source:'menu'});
  const removed=Array.isArray(state.removedPeople) ? state.removedPeople : [];
  const wasRemoved=removed.includes(person);
  const wasPresent=travelling || scenePeople.includes(person) || collaborators.includes(person) || state.encounter===person;
  if (wasRemoved && !wasPresent) return false;
  if (travelling) {
    state.partyMembers=partyMembers.filter(entry=>entry!==person);
    state.companion=state.partyMembers[0] || null;
  }
  if (scenePeople.includes(person)) {
    state.scenePeople=scenePeople.filter(entry=>entry!==person);
  }
  if (collaborators.includes(person)) {
    state.collaborators=collaborators.filter(entry=>entry!==person);
  }
  if (state.encounter===person) state.encounter=null;
  if (!wasRemoved) state.removedPeople=[...removed,person];
  return true;
}

// Model and local actions come from the resolver for the exact staged player turn.
export function applyScenePartyAction(state,action,name,meta) {
  if (!meta || !['local','ai'].includes(meta.source) || !meta.replyTo) return false;
  if (state.pendingReply && state.pendingReply.id !== meta.replyTo) return false;
  const player=state.log.findLast(line=>line.role==='player');
  if (player?.id!==meta.replyTo || player.turn!==state.turn || player.place!==state.place) return false;
  const person=readPartyName(name,state.player.name);
  const joining=joinModes.has(action);
  // 서술·모델이 넣는 만남·합류는 사람 이름만 받는다(「하나」「둘」「시선」 같은 낱말은 인물이 아니다).
  if ((joining || action==='meet' || action==='cooperate') && !plausiblePersonName(person)) return false;
  if (!permitsMagoPresence(state,person)) return false;
  if (person === '마고' && metMagoHere(state) && joining && player.sceneAction!=='act') return false;
  return applyAction(state,action,person,meta);
}
