import {placeById} from './data.js';
import {playerNameAt} from './player-profile.js';
import {derivedView,withDerivedCache} from './derived-cache.js';

// These words only help find passages. Never turn a mention or a question into a
// fact about the player, and never index unchosen suggestions or pending scenes.
const families = [
  /약속|약조|맹세|기약|하기로|주기로|해\s*줄게|잊지\s*않/,
  /돈|화폐|재화|소지금|보유금|보석|동전|동화|금화|은화|값|대금|품삯|삯|잔액/,
  /의뢰|부탁|수락|접수|보상/,
  /소지품|가방|물건|도구|아이템|획득|구매/,
  /행선지|장소|방문|어디|이동|도착|여행|다녀온|갔던|머물렀|묵었/,
  /이름|호칭|별명|불러/,
  /선물|건네|받았|주었|증표|목걸이|팔찌|꽃다발|오르골|만년필|목도리/,
  /반지|가락지|약혼|청혼|결혼|혼인|고백|연인|부부|서약|예물|기념일/,
  /재료|광석|리벳|쇠핀/,
];
const stop = ['혹시','나랑','우리','예전','전에','그때','아까','다시','기억','어떤','대해','얘기','이야기','했지','말했','했던','알려','뭐였','무슨','그래','정말','그거','해줘','조금'];
const fold = value => String(value ?? '').normalize('NFKC').toLowerCase();
export function isPlayerPrivateEntry(entry, privateSheetTurn = false) {
  if (!entry) return false;
  return entry.audience === 'player'
    || entry.topic === 'player.sheet'
    || (privateSheetTurn && entry.role === 'player')
    || Boolean(entry.letter)
    || Boolean(entry.statInvestment)
    || Boolean(entry.statReset)
    || Boolean(entry.vow)
    || Boolean(entry.branchTrait)
    || Boolean(entry.gateAction && !['visit', 'tea-talk'].includes(entry.gateAction.kind));
}

// Reconstruct which NPCs were physically present during each historical turn up to `end`.
// Post-turn menu party changes (logged on the previous turn after its narrative already ended)
// update presence for the NEXT turn without retroactively tainting the finished turn's witnesses.
export function turnWitnessesByTurn(state, end = state?.log?.length ?? 0, {isTrackedVisitor = () => true} = {}) {
  const log = Array.isArray(state?.log) ? state.log : [];
  const limit = Math.min(log.length, Math.max(0, end));
  const playerName = state?.player?.name || '';
  const travellers = new Set();
  const visitors = new Set();
  const witnesses = new Map();
  let lastPlace = null;

  if (log[0]?.place === 'hall' && log.some(l => l.turn === 0 && l.role === 'companion' && l.speaker === '남라온')) {
    travellers.add('남라온');
  }

  const validName = name => typeof name === 'string' && name.trim().length > 0 && name !== playerName;
  const isPostTurnMenuParty = (entry, idx, lastNarrativeIdx) =>
    lastNarrativeIdx >= 0 && idx > lastNarrativeIdx
    && entry.role === 'system' && Boolean(entry.partyAction) && entry.source === 'menu' && !entry.openingChoice;

  let i = 0;
  while (i < limit) {
    const turn = log[i].turn;
    let j = i;
    while (j < limit && log[j].turn === turn) j++;
    const slice = log.slice(i, j);
    i = j;

    const place = slice[0]?.place;
    const isChosenOpening = slice.some(e => e.campaignStart && e.openingChoice)
      || slice.some(e => e.role === 'player' && e.sceneAction === 'start-campaign' && e.partyStart);

    if (place && lastPlace && place !== lastPlace) visitors.clear();
    if (place) lastPlace = place;

    if (isChosenOpening) {
      for (const e of slice) {
        if (e.partyAction === 'leave' && validName(e.person)) {
          travellers.delete(e.person);
          visitors.delete(e.person);
        }
      }
      visitors.clear();
    }

    let lastNarrativeIdx = -1;
    for (let k = 0; k < slice.length; k++) {
      const role = slice[k].role;
      if (role === 'gm' || role === 'companion' || role === 'player') lastNarrativeIdx = k;
    }

    const present = new Set([...travellers, ...visitors]);

    for (let k = 0; k < slice.length; k++) {
      const entry = slice[k];
      if (isPostTurnMenuParty(entry, k, lastNarrativeIdx)) {
        const p = entry.person;
        if (validName(p)) {
          if (entry.partyAction === 'join') {
            travellers.add(p);
            visitors.delete(p);
          } else if (entry.partyAction === 'meet' || entry.partyAction === 'focus' || entry.partyAction === 'cooperate') {
            if (!travellers.has(p)) visitors.add(p);
          } else if (entry.partyAction === 'leave') {
            travellers.delete(p);
          } else if (entry.partyAction === 'dismiss') {
            visitors.delete(p);
          }
        }
        continue;
      }

      if (entry.role === 'companion') {
        const sp = entry.speaker || sceneSpeaker(entry, state);
        if (validName(sp)) {
          present.add(sp);
          if (!travellers.has(sp) && isTrackedVisitor(sp)) visitors.add(sp);
        }
      }
      if (entry.partyAction && validName(entry.person)) {
        const p = entry.person;
        if (entry.partyAction === 'join') {
          travellers.add(p);
          visitors.delete(p);
          present.add(p);
        } else if (['meet', 'cooperate', 'focus', 'appear'].includes(entry.partyAction)) {
          if (!travellers.has(p) && isTrackedVisitor(p)) visitors.add(p);
          present.add(p);
        } else if (entry.partyAction === 'leave') {
          if (!isChosenOpening) present.add(p);
          travellers.delete(p);
        } else if (entry.partyAction === 'dismiss') {
          present.add(p);
          visitors.delete(p);
        }
      }
      if (entry.role === 'system' && (entry.cityEvent || entry.npcRoom) && Array.isArray(entry.people)) {
        for (const p of entry.people) {
          if (validName(p)) {
            present.add(p);
            if (!travellers.has(p) && isTrackedVisitor(p)) visitors.add(p);
          }
        }
      }
      if (entry.gateAction && ['visit', 'tea-talk'].includes(entry.gateAction.kind) && validName(entry.gateAction.person)) {
        // 0-turn porch greeting buttons run between turns (after the finished turn's narrative).
        // Add the visitor for the NEXT turn without retroactively marking them as a witness of this turn.
        const p = entry.gateAction.person;
        if (lastNarrativeIdx >= 0 && k > lastNarrativeIdx) {
          if (!travellers.has(p) && isTrackedVisitor(p)) visitors.add(p);
        } else {
          present.add(p);
          if (!travellers.has(p) && isTrackedVisitor(p)) visitors.add(p);
        }
      }
      if (entry.giftAction?.person && validName(entry.giftAction.person)) present.add(entry.giftAction.person);
      if (entry.affinityAction?.person && validName(entry.affinityAction.person)) present.add(entry.affinityAction.person);
      if (entry.questAffinity?.person && entry.jobQuest && validName(entry.questAffinity.person)) present.add(entry.questAffinity.person);
      if (!isChosenOpening && Array.isArray(entry.npcParticipants)) {
        for (const p of entry.npcParticipants) if (validName(p)) present.add(p);
      }
    }

    witnesses.set(turn, [...present]);
  }
  return witnesses;
}

export function sceneSpeaker(line,state) {
  if (line.role === 'player') return line.speaker || playerNameAt(state.player,line.turn);
  // Earlier saves predate speaker tags and only had Raon in this role.
  if (line.role === 'companion') return line.speaker || '남라온';
  return {gm:'장면',roll:'판정',system:'기록'}[line.role] || '';
}
export function recallWords(text) {
  return (text.match(/[가-힣a-z0-9]+/gu) || [])
    .map(word => word.replace(/^(.{2,}?)(?:에게서|이라고|이었지|에게|이랑|에는|에서|하고|으로|부터|까지|였지|였어|이야|이나|들은|을|를|이|가|은|는|와|과|의|도|에|야)$/u,'$1'))
    .filter(word => word.length >= 2 && !stop.some(value => word.startsWith(value)));
}
function excerpt(text, length, center) {
  if (!Number.isFinite(length) || text.length <= length) return text;
  const width = Math.max(16,Math.floor(length));
  const start = Math.max(0,Math.min(text.length-width, center-Math.floor(width/3)));
  return (start ? '…' : '') + text.slice(start,start+width) + (start+width < text.length ? '…' : '');
}

/** Search only committed, visible entries of this slot. beforeTurn is exclusive.
 * Infinite limit/snippetLength give the journal full matches and complete text.
 * A place filter takes a known place ID. Quoted text always keeps speaker/turn.
 */
export function recallScenes(state, query='', {
  beforeTurn=Infinity, limit=6, snippetLength=260, includeRecent=true, place, maxEntries=Infinity, match='related',
  preferredWitnesses=null, witnessMap=null,
}={}) {
  if (!Array.isArray(state?.log) || limit<=0) return [];
  const needle=fold(query).trim();
  const literal=match==='literal';
  const compact=needle.replace(/\s+/gu,'');
  const turnNumber=literal && /^(?:(\d+)턴|턴(\d+))$/.exec(compact);
  const terms=literal ? [] : [...new Set(recallWords(needle))];
  const topics=literal ? [] : families.filter(re=>re.test(needle));
  const end=Math.min(beforeTurn,state.pendingReply?.turn ?? Infinity,state.turn+1);
  const groups=new Map();
  const frequency=new Map();
  for (const line of state.log) {
    if (line.turn>=end || (place && line.place!==place)) continue;
    if (line.topic==='recall.priorBond' && !literal) continue;
    let group=groups.get(line.turn);
    if (!group) {
      group={turn:line.turn,place:line.place,placeName:placeById[line.place]?.name || line.place,lines:[],terms:new Set(),people:new Set()};
      groups.set(line.turn,group);
    }
    if (line.role==='gm' && line.topic==='player.sheet') group.privateSheet = true;
    const speaker=sceneSpeaker(line,state);
    const source=fold(line.text);
    const present=line.partyAction && typeof line.person==='string' ? [line.person] :
      line.role==='system' && line.cityEvent && Array.isArray(line.people)
      ? line.people.filter(name=>typeof name==='string' && name.trim()) : [];
    for (const name of present) group.people.add(name);
    if (line.role==='companion' && line.speaker) group.people.add(line.speaker);
    const label=fold([group.placeName,speaker,...present].join(' '));
    const hits=terms.filter(term=>source.includes(term) || label.includes(term));
    for (const term of hits) group.terms.add(term);
    const subject=topics.filter(re=>re.test(source)).length;
    const compactSource=literal && compact ? source.replace(/\s+/gu,'') : '';
    const literalOffset=compact ? compactSource.indexOf(compact) : -1;
    const exact=turnNumber ? line.turn===Number(turnNumber[1] || turnNumber[2])
      : literal ? !!compact && (literalOffset>=0 || label.replace(/\s+/gu,'').includes(compact))
      : needle.length>0 && (source.includes(needle) || label.includes(needle));
    let center=Math.max(0, source.indexOf(exact ? needle : hits.find(term=>source.includes(term)) || ''), ...(!hits.length && subject ? topics.map(re=>source.search(re)) : []));
    if (literalOffset>=0) {
      let seen=0;
      for (center=0;center<source.length && seen<literalOffset;center++) if (!/\s/u.test(source[center])) seen++;
    }
    group.lines.push({line,speaker,hits,subject,exact,center});
  }
  for (const group of groups.values()) {
    for (const term of group.terms) frequency.set(term,(frequency.get(term) || 0)+1);
  }
  const preferredSet = Array.isArray(preferredWitnesses) && preferredWitnesses.length
    ? new Set(preferredWitnesses)
    : null;
  const scored=[];
  for (const group of groups.values()) {
    for (const entry of group.lines) {
      entry.score=entry.hits.reduce((score,term)=>score+2+Math.log((groups.size+1)/(frequency.get(term)+1)),0)
        +entry.subject*2+(entry.exact ? 6 : 0);
    }
    let score=group.lines.reduce((highest,entry)=>Math.max(highest,entry.score),0)+group.terms.size*1.5;
    if (score > 0 && preferredSet) {
      const turnPeople = witnessMap?.get(group.turn) || [...group.people];
      if (turnPeople.some(name => preferredSet.has(name))) score += 2.5;
    }
    if (score || includeRecent) scored.push({group,score});
  }
  scored.sort((a,b)=>b.score-a.score || b.group.turn-a.group.turn);
  const selected=scored.slice(0,limit);
  // Reserve a little room for the immediately preceding context when producing
  // prompts. A journal query asking strictly for matches does not add filler.
  if (includeRecent && needle && selected.length>=3 && scored.length>selected.length) {
    const recent=scored.reduce((a,b)=>a.group.turn>b.group.turn?a:b);
    if (!selected.includes(recent)) selected[selected.length-1]=recent;
  }
  return selected.map(({group,score})=>{
    let lines=group.lines;
    if (lines.length>maxEntries) {
      const best=new Set([...lines].sort((a,b)=>b.score-a.score).slice(0,maxEntries));
      lines=lines.filter(line=>best.has(line));
    }
    return {turn:group.turn,place:group.place,placeName:group.placeName,people:[...group.people],matched:score>0,
      entries:lines.map(({line,speaker,center})=>{
        const text=excerpt(line.text,snippetLength,center);
        return {id:line.id,role:line.role,speaker,text,excerpted:text!==line.text,
          ...(isPlayerPrivateEntry(line, group.privateSheet) ? {audience:'player'} : {})};
      })};
  });
}


// The journal needs all matching turn numbers, but only materializes the rows
// the reader requested. AI recall above retains its ranking and prompt behavior.
const journalText = new WeakMap();
const compactText = text => fold(text).replace(/\s+/gu,'');
function journalIndex(state) {
  const groups = new Map();
  const end = Math.min(state.pendingReply?.turn ?? Infinity,state.turn + 1);
  for (const line of state.log || []) {
    if (line.turn >= end) continue;
    let group = groups.get(line.turn);
    if (!group) {
      group = {turn:line.turn,place:line.place,placeName:placeById[line.place]?.name || line.place,lines:[]};
      groups.set(line.turn,group);
    }
    group.lines.push(line);
  }
  return [...groups.values()].sort((a,b)=>b.turn-a.turn);
}
function presentPeople(line) {
  return line.partyAction && typeof line.person === 'string' ? [line.person] :
    line.role === 'system' && line.cityEvent && Array.isArray(line.people)
      ? line.people.filter(name=>typeof name === 'string' && name.trim()) : [];
}
function searchableJournalLines(group,state) {
  // This belongs to the derived index, which is invalidated on record/profile
  // changes. Text normalization can also survive a new state sharing old lines.
  return group.searchable ??= group.lines.map(line=>{
    let cached = journalText.get(line);
    if (!cached || cached.text !== line.text) {
      cached = {text:line.text,compact:compactText(line.text)};
      journalText.set(line,cached);
    }
    return [cached.compact,compactText([group.placeName,sceneSpeaker(line,state),...presentPeople(line)].join(' '))];
  });
}
function journalScene(group,state,matched) {
  const people = new Set();
  const privateSheet = group.lines.some(line=>line.role === 'gm' && line.topic === 'player.sheet');
  for (const line of group.lines) {
    for (const name of presentPeople(line)) people.add(name);
    if (line.role === 'companion' && line.speaker) people.add(line.speaker);
  }
  return {turn:group.turn,place:group.place,placeName:group.placeName,people:[...people],matched,
    entries:group.lines.map(line=>({id:line.id,role:line.role,speaker:sceneSpeaker(line,state),text:line.text,excerpted:false,
      ...(line.audience === 'player' || line.topic === 'player.sheet' || privateSheet && line.role === 'player' ? {audience:'player'} : {})}))};
}

export function journalScenePage(state,query='',{offset=0,limit=10}={}) {
  if (!Array.isArray(state?.log)) return {scenes:[],total:0,byId:new Map()};
  return withDerivedCache(()=>{
    const groups = derivedView(state,'journal-index',journalIndex);
    const needle = compactText(query);
    const turnNumber = /^(?:(\d+)턴|턴(\d+))$/.exec(needle);
    const matches = !needle ? groups : derivedView(state,'journal-search:'+needle,()=>groups.filter(group=>
      turnNumber ? group.turn === Number(turnNumber[1] || turnNumber[2]) :
        searchableJournalLines(group,state).some(parts=>parts.some(part=>part.includes(needle)))));
    const start = Math.max(0,Math.floor(offset));
    const selected = matches.slice(start,start+Math.max(0,limit));
    return {scenes:selected.map(group=>journalScene(group,state,Boolean(needle))),total:matches.length,
      byId:new Map(selected.flatMap(group=>group.lines.map(line=>[line.id,line])))};
  });
}
