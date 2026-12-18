// 평상 경험의 읽기 전용 기억. 호감 변화와 무관하게, 본인이 겪은 확정 기록만 꺼낸다.
import {gateNoteBody} from './gate-notes-data.js';
import {mentionsPorchDialogue} from './porch-dialogue.js';

const clip=(value,max)=>{
  const text=String(value ?? '').replace(/\s+/gu,' ').trim();
  if (text.length<=max) return text;
  const head=Math.floor(max*0.6);
  return text.slice(0,head)+' … '+text.slice(-(max-head-3));
};
const privateEntry=entry=>entry.audience==='player' || entry.expeditionBackground || entry.affinityLookup
  || ['player.sheet','atlas.record','cast.testimony'].includes(entry.topic);
const startKind=kind=>kind==='visit' || kind==='tea-talk';

// 버튼 선언으로 시작하고, 같은 자리에 남은 상대와 이어 가는 대화만 연결한다.
export function porchConversationForDeclaration(state, text) {
  const start=(state?.log || []).findLast(entry=>entry.role==='system' && startKind(entry.gateAction?.kind));
  if (start?.turn===state.turn && start.place===state.place && start.gateAction.declaration===text) {
    return {person:start.gateAction.person, kind:start.gateAction.kind};
  }
  const previous=(state?.log || []).findLast(entry=>entry.role==='player');
  const active=previous?.porchConversation;
  if (active && previous.turn===state.turn && previous.place===state.place && state.scenePeople?.includes(active.person)) return {...active};
  return null;
}

function legacyConversation(entry, previous) {
  if (!previous || previous.turn!==entry.turn-1 || previous.place!==entry.place) return null;
  const ga=previous.gateAction;
  if (ga.declaration) return ga.declaration===entry.text ? {person:ga.person,kind:ga.kind} : null;
  // 구형 저장의 버튼 선언도 읽되, 단순히 이름이 언급된 다른 장면은 연결하지 않는다.
  const prefix=ga.kind==='tea-talk' ? '평상 처마 아래' : '뒤뜰 대문 앞으로 나가 기다리고 있던';
  return entry.text?.startsWith(prefix) && entry.text.includes(ga.person)
    ? {person:ga.person,kind:ga.kind} : null;
}

export function porchMemoryEvents(state, {person=null, beforeTurn=Infinity}={}) {
  const end=Math.min(beforeTurn, state?.pendingReply?.turn ?? Infinity, (state?.turn ?? 0)+1);
  const privateTurns=new Set((state?.log || []).filter(entry=>['player.sheet','atlas.record','cast.testimony'].includes(entry.topic) || entry.affinityLookup).map(entry=>entry.turn));
  const log=(state?.log || []).filter(entry=>entry.turn<end && !privateEntry(entry));
  const turns=new Map();
  for (const entry of log) {
    if (!['gm','companion'].includes(entry.role)) continue;
    if (!turns.has(entry.turn)) turns.set(entry.turn,[]);
    turns.get(entry.turn).push(entry);
  }
  const events=[];
  let previousStart=null;
  for (const entry of log) {
    const ga=entry.role==='system' ? entry.gateAction : null;
    if (ga?.person) {
      if (startKind(ga.kind)) previousStart=entry;
      if (ga.kind==='tea-talk' || person && ga.person!==person) continue;
      if (ga.kind==='porch-dialogue') {
        events.push({id:entry.id,turn:entry.turn,person:ga.person,kind:ga.kind,
          absent:Boolean(ga.absent),greeting:clip(ga.greeting,160),choice:clip(ga.choice,120),reply:clip(ga.reply,160)});
        continue;
      }
      if (!['note','first','again','visit','tea-share','tea-trace','tea-favor','special-visit'].includes(ga.kind)) continue;
      const event={id:entry.id, turn:entry.turn, person:ga.person, kind:ga.kind};
      for (const [key,max] of Object.entries({item:80,reaction:40,line:160,noteText:240,givenItem:100,rewardItem:100,reply:240,replySummary:100,request:200,choice:100,gift:180})) {
        if (ga[key]) event[key]=clip(ga[key],max);
      }
      if (ga.noteId) event.noteId=ga.noteId;
      if (ga.absent) event.absent=true;
      if (ga.wish) event.wish=true;
      if (ga.apology) event.apology=true;
      event.summary=clip(entry.text,200);
      events.push(event);
    } else if (entry.role==='player' && !entry.answerDeleted && !privateTurns.has(entry.turn)) {
      const conversation=entry.porchConversation || legacyConversation(entry, previousStart);
      if (!conversation?.person || person && conversation.person!==person) continue;
      const replies=(turns.get(entry.turn) || []).filter(line=>line.place===entry.place);
      if (!replies.length) continue;
      const transcript=[`등반자: ${entry.text}`, ...replies.map(line=>`${line.speaker || '장면'}: ${line.text}`)].join(' / ');
      events.push({id:entry.id,turn:entry.turn,person:conversation.person,kind:'tea-conversation',
        conversation:clip(transcript,700),
        ...(replies.findLast(line=>line.speaker===conversation.person) ? {said:clip(replies.findLast(line=>line.speaker===conversation.person).text,160)} : {})});
    }
  }
  // 아직 판에 있는 구형 쪽지는 원문을 복원할 수 있다. 접수만 된 물건은 기억에 넣지 않는다.
  if (state?.turn<end) for (const note of state?.tower?.yard?.gate?.board || []) {
    if (person && note.from!==person || !['first','again'].includes(note.kind)) continue;
    if (events.some(event=>event.noteId===note.id)) continue;
    const noteText=gateNoteBody(note);
    if (noteText) events.push({id:`porch-note:${note.id}`,turn:state.turn,person:note.from,kind:'note',noteId:note.id,noteText:clip(noteText,240)});
  }
  return events;
}

export function porchMemoryText(event) {
  const detail=[];
  if (event.kind==='porch-dialogue') {
    const mode=event.absent ? '방명록에 남긴 인사와 답장 (대면하지 않음)' : '평상에서 따로 나눈 인사';
    return `${mode} · ${event.person} 「${event.greeting}」`
      + (event.choice ? ` · 등반자 「${event.choice}」 · ${event.person} 「${event.reply}」` : '');
  }
  if (event.kind==='tea-conversation') return `평상에서 나눈 대화: ${event.conversation}`;
  if (event.noteText) detail.push(`본인이 남긴 부탁 쪽지 「${event.noteText}」`);
  if (event.item) detail.push(`먹은 다과: ${event.item}${event.reaction ? ` (${event.reaction})` : ''}`);
  if (event.absent) detail.push('등반자가 자리를 비운 사이 혼자 들름');
  if (event.line) detail.push(`다과에 한 말: 「${event.line}」`);
  if (event.request) detail.push(`짧은 부탁: 「${event.request}」`);
  if (event.givenItem) detail.push(`등반자에게 받은 물건: ${event.givenItem}`);
  if (event.choice) detail.push(`등반자가 골라 준 것: ${event.choice}`);
  if (event.rewardItem || event.gift) detail.push(`본인이 남긴 답례: ${event.rewardItem || event.gift}`);
  if (event.reply) detail.push(`${event.kind==='special-visit' ? '손님이 들려준 이야기' : '답례 쪽지'}: 「${event.reply}」`);
  if (event.replySummary) detail.push(`답례 내용: ${event.replySummary}`);
  if (!detail.length) detail.push(event.summary || '평상에서 만남');
  return detail.join(' · ');
}

const category=event=>['tea-conversation','porch-dialogue'].includes(event.kind) ? 'talk' : ['tea-favor','special-visit'].includes(event.kind) ? 'favor'
  : ['note','first','again'].includes(event.kind) ? 'note' : 'food';

export function porchMemoryLinesForPerson(state, person, {limit=4,max=260,beforeTurn=Infinity,query='',matchDialogue=false}={}) {
  if (!person || limit<=0) return [];
  // 본편에선 플레이어가 평상이나 그 대화 소재를 직접 언급한 경우에만 꺼낸다.
  const events=porchMemoryEvents(state,{person,beforeTurn}).reverse().filter(event=>
    !matchDialogue || event.kind!=='porch-dialogue' || mentionsPorchDialogue(query,event));
  const selected=[], categories=new Set();
  const terms=String(query).match(/[가-힣a-zA-Z0-9]{2,}/gu) || [];
  const related=terms.length ? events.find(event=>terms.some(term=>porchMemoryText(event).includes(term))) : null;
  const add=event=>{if (event && !selected.includes(event) && selected.length<limit) {selected.push(event);categories.add(category(event));}};
  add(related);
  for (const event of events) if (!categories.has(category(event))) add(event);
  for (const event of events) add(event);
  return selected.map(event=>clip(`[평상 · ${event.turn}턴] ${porchMemoryText(event)}`,max));
}

// 모델 없는 편지도 같은 확정 사실을 쓰되 인물의 말씨를 유지한다.
export function porchFallbackMemory(state, person, register='formal') {
  const event=porchMemoryEvents(state,{person}).findLast(row=>row.item || row.givenItem || row.choice || row.noteText || row.kind==='tea-conversation');
  if (!event) return '';
  const fact=event.givenItem ? `${event.givenItem}을 건네받았던 일${event.rewardItem || event.gift ? `과 ${event.rewardItem || event.gift}으로 답례했던 일` : ''}`
    : event.item ? `${event.item}을 대접받았던 일${event.reaction ? `(${event.reaction})` : ''}`
    : event.kind==='porch-dialogue' ? `「${clip(event.reply,100)}」${event.absent ? '이라고 답장을 남긴 일' : ' 하고 이야기한 일'}`
    : event.choice ? `부탁에 ${event.choice}을 골라 주었던 일`
    : event.noteText ? `「${clip(event.noteText,100)}」이라고 쪽지를 남겼던 일`
    : event.said ? `「${clip(event.said,100)}」 하고 이야기했던 일` : '마주 앉아 이야기를 나눴던 일';
  const ending={banmal:'도 기억하고 있어.',dialect:'도 기억하고 있데이.',polite:'도 기억하고 있어요.',formal:'도 기억하고 있습니다.'};
  return `평상에서 ${fact}${ending[register] || ending.formal}`;
}
