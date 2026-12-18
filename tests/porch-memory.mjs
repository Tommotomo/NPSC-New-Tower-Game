import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,discardPendingScene} from '../dist/game/reply-turn.js';
import {catSignFloors} from '../dist/game/cats.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {GATE_NOTES_28,gateItemName,gateNoteBody,porchGuestProfile} from '../dist/game/gate-notes-data.js';
import {settleGateNotes,porchSlotKey,setPorchTea,setPorchProp,sharePorchTea,doPorchFavor,startPorchTeaTalk,startPorchVisit,putGateItem,takeGateItem,nextGateMorningAt,updatePorchSettings,gateSceneSummary} from '../dist/game/gate-notes.js';
import {porchMemoryEvents,porchMemoryLinesForPerson} from '../dist/game/porch-memory.js';
import {gateNotesView,replyPorchGreeting,waitingPorchGuests,clearPorchTraces,hasPorchTeaLetter} from '../dist/game/gate-notes.js';
import {turnWitnessesByTurn} from '../dist/game/scene-memory.js';
import {porchDialogue} from '../dist/game/porch-dialogue.js';
import {buildChapterSummaryRequest,commitChapterSummary} from '../dist/game/chapter-memory.js';
import {composeMail,syncMailState,visibleInbox,buildFallbackLetter} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {turnRewindTarget,rewindToBeforeTurn} from '../dist/game/turn-rewind.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';

const TEA=kitchenDishById.get('kitchen.chamomile').itemIds[0];
const CAKE='item.gift.honey-cake';
const WOOL='item.ranch.wool.white';
function makeState(known=['편도아']) {
  const s=createGame({name:'평상 기억 검수'},{firstMeeting:null,travelTogether:false});
  s.id='porch-memory-test';
  s.place=s.ui.target='tower0';
  s.clock={startDate:'2026-12-11',elapsedMinutes:0};
  const floors=Array.from({length:24},(_,n)=>n);
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
  s.tower.cats.signs=catSignFloors(s.id);
  s.partyMembers=[];s.scenePeople=[];s.companion=s.encounter=null;
  s.field.coins=10000;
  for (const name of known) s.log.push({id:crypto.randomUUID(),turn:0,place:'tower0',role:'companion',speaker:name,text:'여기서 만나네요.'});
  updatePorchSettings(s,{frequency:'끔'});
  settleGateNotes(s);
  return s;
}
function seat(s,person) {
  s.tower.yard.gate.guests=[{person,rare:false,seat:'L',mood:'dots',done:{},arrivedSlot:porchSlotKey(s)}];
}
function serve(s,person,item=TEA) {
  seat(s,person);
  s.items[item]=(s.items[item] || 0)+1;
  setPorchTea(s,item,0);
  return sharePorchTea(s,person,0);
}
function reply(s,person) {
  const sent=composeMail(s,{to:person,toKind:'fixed',text:'평상에서 나눈 일들이 생각나서 편지 보냈어.'}).entry;
  s.clock.elapsedMinutes=sent.arriveAt+72*60;
  syncMailState(s);
  const received=visibleInbox(s).find(entry=>entry.replyToOutboxId===sent.id);
  assert.ok(received);
  return {entry:received,request:buildMailRequest(s,received.id)};
}
function completedTalk(s,person,{pending=false}={}) {
  seat(s,person);
  // 구형 저장에 이미 있던 본편 대화 시작 기록을 복원한다. 새 대화는 아래에서 별도 검증한다.
  const talk={person,kind:'tea-talk',declaration:`평상 처마 아래 들른 ${person}와 나란히 앉아 한가롭게 이야기를 나눈다.`};
  s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'system',text:'평상 찻자리 대화 시작',gateAction:talk});
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:talk.declaration},true);
  const stage=s.pendingReply.scene;
  const player=stage.log.find(line=>line.role==='player');
  assert.equal(player.porchConversation.person,person);
  assert.ok(player.npcParticipants.includes(person));
  stage.log=[player,
    {id:crypto.randomUUID(),role:'gm',place:s.place,turn:player.turn,text:'평상에서 다음 장터에 내놓을 쪽빛 목도리의 무늬를 의논했다.'},
    {id:crypto.randomUUID(),role:'companion',speaker:person,place:s.place,turn:player.turn,text:'다음 장터에는 목도리에 은빛 새 무늬를 수놓을게요.'},
    {id:crypto.randomUUID(),role:'gm',audience:'player',place:s.place,turn:player.turn,text:'비공개 시트 PRIVATE_PORCH_SECRET'},
  ];
  if (!pending) finishScene(s,s.pendingReply.id);
}

test('음식이 입에 맞지 않아 호감이 0이어도 기억과 모델·기본 편지에 남는다',()=>{
  const s=makeState(['명이한']);
  const before=characterAffinities(s).get('명이한')?.score || 0;
  assert.equal(serve(s,'명이한',CAKE).reaction.points,0);
  assert.equal(characterAffinities(s).get('명이한').score,before);
  const food=porchMemoryEvents(s,{person:'명이한'}).find(e=>e.kind==='tea-share');
  assert.equal(food.item,gateItemName(CAKE));
  assert.equal(food.reaction,'입에 안 맞음');
  assert.ok(food.line);
  s.tower.yard.gate.guests=[];
  s.tower.yard.gate.log=[];
  const saved=restoreRecord(JSON.parse(JSON.stringify(s)));
  const {entry,request}=reply(saved,'명이한');
  assert.match(request.context.shared.join(' '),/꿀 케이크.*입에 안 맞음/);
  assert.match(buildFallbackLetter(saved,entry).paragraphs.join(' '),/꿀 케이크.*입에 안 맞음/);
  validateRecord(saved);
});

test('짧은 부탁의 물건·선택·답례와 먹은 다과·실제 대화를 요약 전부터 본인 편지에 넣는다',()=>{
  const s=makeState();
  serve(s,'편도아');
  doPorchFavor(s,'편도아','쪽빛');
  const note=s.tower.yard.gate.board.find(n=>n.from==='편도아');
  s.items[WOOL]=2;
  putGateItem(s,note.id,WOOL);
  s.clock.elapsedMinutes=nextGateMorningAt(s);
  settleGateNotes(s);
  completedTalk(s,'편도아');
  const {request}=reply(s,'편도아');
  const shared=request.context.shared.join(' ');
  assert.match(shared,/캐모마일 차/);
  assert.match(shared,/쪽빛/);
  assert.match(shared,/자투리 실 꼬리표/);
  assert.match(shared,/하얀 양털 ×2/);
  assert.match(shared,/은빛 새 무늬/);
  assert.doesNotMatch(request.prompt,/PRIVATE_PORCH_SECRET/);
  assert.ok(request.prompt.length<5500,`편지 문맥 크기 ${request.prompt.length}`);
  const req=buildChapterSummaryRequest(s,{fromTurn:1,toTurn:s.turn,trigger:'manual'});
  const events=JSON.parse(req.prompt).gateNoteExchanges;
  assert.equal(events.find(e=>e.kind==='tea-favor').choice,'쪽빛');
  assert.equal(events.find(e=>e.kind==='tea-share').item,gateItemName(TEA));
  assert.match(events.find(e=>e.kind==='tea-conversation').conversation,/은빛 새 무늬/);
  const delivery=events.find(e=>e.kind==='first');
  assert.equal(delivery.noteText,gateNoteBody(note));
  assert.ok(delivery.rewardItem && delivery.reply);
  assert.ok(req.eligibleCharacters.includes('편도아'));
  assert.match(gateSceneSummary({...s,turn:s.turn+1},['편도아']),/캐모마일|하얀 양털|은빛 새/);

  const material=makeState(['원새벽']);
  seat(material,'원새벽');
  material.items[WOOL]=1;
  doPorchFavor(material,'원새벽',WOOL);
  const favor=porchMemoryEvents(material,{person:'원새벽'}).find(e=>e.kind==='tea-favor');
  assert.equal(favor.givenItem,'하얀 양털 ×1');
  assert.equal(favor.request,porchGuestProfile('원새벽').favor.q);
  assert.equal(favor.gift,porchGuestProfile('원새벽').favor.gift);
});

test('본인이 쓴 쪽지는 기억하되 미전달·회수한 물건과 같은 턴 타인의 쪽지·편지는 모른다',()=>{
  const s=makeState();
  const note=s.tower.yard.gate.board[0];
  s.items[WOOL]=2;
  putGateItem(s,note.id,WOOL);
  assert.ok(porchMemoryEvents(s,{person:'편도아'}).some(e=>e.noteText===gateNoteBody(note)));
  assert.ok(!porchMemoryEvents(s,{person:'편도아'}).some(e=>e.givenItem));
  takeGateItem(s,note.id);
  assert.ok(!porchMemoryEvents(s,{person:'편도아'}).some(e=>e.givenItem));
  completedTalk(s,'편도아');
  s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'system',text:'OTHER_NPC_NOTE_SECRET',gateAction:{person:'원새벽',kind:'first',givenItem:'OTHER_NPC_NOTE_SECRET',reply:'OTHER_NPC_REPLY_SECRET'}});
  s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'system',text:'OTHER_LETTER_SECRET',letter:{action:'open',from:'원새벽',id:'other-letter'}});
  const {request}=reply(s,'편도아');
  assert.doesNotMatch(request.prompt,/OTHER_NPC|OTHER_LETTER|PRIVATE_PORCH_SECRET/);
  assert.equal(porchMemoryLinesForPerson(s,'사현서').length,0);
});

test('대화는 완료 뒤에만 기억하며 취소·되돌리기와 구형 기록에서도 인물 경계를 지킨다',()=>{
  const s=makeState();
  completedTalk(s,'편도아',{pending:true});
  assert.ok(!porchMemoryEvents(s).some(e=>e.kind==='tea-conversation'));
  discardPendingScene(s,s.pendingReply.id);
  assert.ok(!porchMemoryEvents(s).some(e=>e.kind==='tea-conversation'));
  completedTalk(s,'편도아');
  assert.ok(porchMemoryEvents(s).some(e=>e.kind==='tea-conversation'));
  const legacy=restoreRecord(JSON.parse(JSON.stringify(s)));
  for (const line of legacy.log) {
    if (line.gateAction) delete line.gateAction.declaration;
    delete line.porchConversation;
  }
  assert.match(porchMemoryEvents(legacy).find(e=>e.kind==='tea-conversation').conversation,/은빛 새 무늬/);
  const summary=JSON.parse(buildChapterSummaryRequest(legacy,{fromTurn:1,toTurn:legacy.turn,trigger:'manual'}).prompt);
  assert.ok(summary.turns.find(t=>t.turn===legacy.turn).present.includes('편도아'));
  rewindToBeforeTurn(s,turnRewindTarget(s,s.turn));
  assert.ok(!porchMemoryEvents(s).some(e=>e.kind==='tea-conversation'));
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'혼자 다음 장터를 생각하며 주변을 살핀다.'},false);
  assert.ok(!porchMemoryEvents(s).some(e=>e.kind==='tea-conversation'),'취소한 평상 대화를 다음의 무관한 장면에 연결하지 않음');
});

test('장 요약의 경계 턴 뒤에 생긴 0턴 평상 경험은 다음 장에 한 번만 반영한다',()=>{
  const s=makeState();
  serve(s,'편도아');
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'혼자 처마의 빗소리를 듣는다.'},false);
  const firstSpan={fromTurn:1,toTurn:1,trigger:'manual'};
  const first=buildChapterSummaryRequest(s,firstSpan);
  assert.ok(JSON.parse(first.prompt).gateNoteExchanges.some(e=>e.turn===0 && e.kind==='tea-share'));
  commitChapterSummary(s,firstSpan,{title:'평상의 차',lines:['차를 대접했다.'],characterNotes:{편도아:['평상에서 차를 대접받았다.']}},{gateLogIds:first.gateLogIds});
  serve(s,'편도아',CAKE);
  const late=s.log.findLast(line=>line.gateAction?.kind==='tea-share');
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'다음 날 장터 준비를 한다.'},false);
  const saved=restoreRecord(JSON.parse(JSON.stringify(s)));
  const next=buildChapterSummaryRequest(saved,{fromTurn:2,toTurn:2,trigger:'manual'});
  assert.ok(next.gateLogIds.includes(late.id));
  assert.ok(next.gateLogIds.every(id=>!first.gateLogIds.includes(id)));
  validateRecord(saved);
});

test('이어지는 대화의 실제 내용도 기억하고, 떠난 뒤 장면과 개인 시트는 포함하지 않는다',()=>{
  const s=makeState();
  completedTalk(s,'편도아');
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'목도리 끝에는 어떤 무늬를 더 넣을까?'},true);
  const player=s.pendingReply.scene.log.find(line=>line.role==='player');
  assert.equal(player.porchConversation.person,'편도아');
  s.pendingReply.scene.log=[player,{id:crypto.randomUUID(),turn:player.turn,place:s.place,role:'gm',text:'편도아와 목도리 끝에 보라색 별무늬도 넣기로 정했다.'}];
  finishScene(s,s.pendingReply.id);
  const continued=s.turn;
  assert.match(porchMemoryEvents(s,{person:'편도아'}).find(e=>e.turn===continued && e.kind==='tea-conversation').conversation,/보라색 별무늬/);
  s.log.push({id:crypto.randomUUID(),turn:continued,place:s.place,role:'gm',topic:'player.sheet',text:'PRIVATE_SHEET_DETAILS'});
  assert.ok(!porchMemoryEvents(s).some(e=>e.turn===continued && e.kind==='tea-conversation'));
  s.scenePeople=[];
  s.encounter=null;
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'혼자 서랍 안의 비밀 편지를 정리한다.'},false);
  assert.equal(s.log.findLast(line=>line.role==='player').porchConversation,undefined);
});

test('맞이하기의 0턴 기록은 앞선 혼자 한 장면을 NPC의 목격 기억으로 만들지 않는다',()=>{
  const s=makeState();
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'혼자 먼 여행의 계획을 적는다.'},false);
  s.tower.yard.gate.steps['편도아']={step:3,at:0,visitUntil:99};
  startPorchVisit(s,'편도아');
  const request=buildChapterSummaryRequest(s,{fromTurn:1,toTurn:1,trigger:'manual'});
  const turn=JSON.parse(request.prompt).turns.find(row=>row.turn===1);
  assert.ok(!turn.present?.includes('편도아'));
});

test('평상 경험이 많은 장도 요청 크기를 지키고 인물별 요약 대상에 못 든 기록은 남겨 둔다',()=>{
  const s=makeState([]);
  s.turn=1;
  for (let i=0;i<100;i++) {
    const person=GATE_NOTES_28[i%GATE_NOTES_28.length].person;
    s.log.push({id:`dense-porch-${i}`,turn:1,place:s.place,role:'system',text:'기억할 평상 경험 '.repeat(60),gateAction:{person,kind:'first',
      noteText:'쪽지 원문 '.repeat(70),givenItem:'정산된 물건 '.repeat(20),rewardItem:'답례 물건 '.repeat(20),reply:'답례 쪽지 '.repeat(70)}});
  }
  const request=buildChapterSummaryRequest(s,{fromTurn:1,toTurn:1,trigger:'manual'});
  assert.ok(request.system.length+request.prompt.length<=31500);
  const payload=JSON.parse(request.prompt);
  const deferred=payload.gateNoteExchanges.filter(event=>!request.eligibleCharacters.includes(event.person));
  assert.ok(deferred.length);
  assert.ok(deferred.every(event=>!request.gateLogIds.includes(event.id)));
});

test('부재 중 단골은 싫어하는 음식에 손대지 않고 흔적과 인사만 남긴다',()=>{
  const s=makeState(['명이한']);
  s.log.push({id:crypto.randomUUID(),turn:0,place:s.place,role:'system',text:'단골 인연',affinityShift:{person:'명이한',points:35}});
  const g=s.tower.yard.gate;
  for (const row of GATE_NOTES_28) if (row.person!=='명이한') g.rest[row.person]=999;
  s.items[CAKE]=3;
  setPorchTea(s,CAKE);
  setPorchProp(s,'porch-books');
  setPorchProp(s,'porch-flower');
  updatePorchSettings(s,{frequency:'아주 많이'});
  s.place='tower3';
  for (let i=0;i<12 && !g.traces.some(e=>e.person==='명이한');i++) {
    s.clock.elapsedMinutes+=180;
    settleGateNotes(s);
  }
  const trace=g.traces.find(e=>e.person==='명이한');
  assert.equal(trace.ate,null);
  assert.deepEqual(trace.rewards,[]);
  assert.equal(g.tea.tray[0].qty,1);
  assert.ok(!porchMemoryEvents(s,{person:'명이한'}).some(e=>e.kind==='tea-trace'));
  assert.ok(gateNotesView(s).missedGreetings.some(row=>row.person==='명이한'));
});

test('인물별로 인사와 서로 다른 두 답이 있고, 정해진 응답만 고를 수 있다',()=>{
  const names=[...GATE_NOTES_28.map(row=>row.person),'보리 영감','소해'];
  const chats=names.map(person=>porchDialogue(person,'1:0'));
  assert.equal(new Set(chats.map(chat=>chat.greeting)).size,names.length);
  for (const name of names) {
    const chat=porchDialogue(name,'1:0');
    assert.deepEqual(chat.choices.map(c=>c.id),['a','b']);
    assert.notEqual(porchDialogue(name,'1:0','a').reply,porchDialogue(name,'1:0','b').reply);
  }
});

test('평상에서 주고받은 짧은 대화는 본편의 초안·커서·인물·시간·목격자·장 요약과 분리된다',()=>{
  const s=makeState([]);
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'지도에 다음 행선지를 적는다.'},false);
  seat(s,'남라온');
  s.ui.draft='작은 목소리로 묻는다.';
  s.ui.cursorStart=2;s.ui.cursorEnd=4;s.ui.scrollTop=31;
  const snapshot=()=>structuredClone([s.turn,s.clock,s.place,s.scenePeople,s.partyMembers,s.encounter,s.ui,s.items,s.pendingReply]);
  const before=snapshot();
  const {dialogue}=gateNotesView(s).teaGuests[0];
  assert.throws(()=>startPorchTeaTalk(s,'남라온','x',dialogue.visitKey));
  assert.throws(()=>startPorchTeaTalk(s,'남라온','a','stale'));
  assert.equal(hasPorchTeaLetter(s,'남라온'),false);
  const talk=startPorchTeaTalk(s,'남라온','a',dialogue.visitKey);
  assert.equal(talk.dialogue.choiceLabel,'어디까지 갔어?');
  assert.match(talk.dialogue.reply,/세 번째 굴뚝/);
  assert.equal(hasPorchTeaLetter(s,'남라온'),true);
  assert.deepEqual(snapshot(),before);
  assert.throws(()=>startPorchTeaTalk(s,'남라온','b',dialogue.visitKey),/이미/);
  const saved=restoreRecord(structuredClone(s));
  assert.deepEqual(gateNotesView(saved).teaGuests[0].dialogue,talk.dialogue);
  assert.equal(porchMemoryEvents(saved,{person:'남라온'}).filter(e=>e.kind==='porch-dialogue').length,1);
  assert.equal(porchMemoryEvents(saved,{person:'편도아'}).length,0);
  advanceScene(saved,{kind:'act',expectedTurn:saved.turn,text:saved.ui.draft},false);
  assert.ok(!turnWitnessesByTurn(saved).get(saved.turn).includes('남라온'));
  assert.equal(saved.log.findLast(line=>line.role==='player').porchConversation,undefined);
  const req=buildChapterSummaryRequest(saved,{fromTurn:1,toTurn:2,trigger:'manual'});
  assert.doesNotMatch(req.prompt,/세 번째 굴뚝/);
  assert.doesNotMatch(gateSceneSummary(saved,['남라온'],'오늘은 평상시처럼 길을 물어본다.') || '',/세 번째 굴뚝/);
  assert.match(gateSceneSummary(saved,['남라온'],'태엽새는 그 뒤로 어땠어?'),/세 번째 굴뚝/);
  assert.doesNotMatch(gateSceneSummary(saved,['편도아'],'평상 이야기를 한다.') || '',/세 번째 굴뚝/);
});

test('떠난 손님에게 쓴 답장은 흔적을 정리해도 남고 직접 만난 기록으로 바뀌지 않는다',()=>{
  const s=makeState([]);
  seat(s,'원새벽');
  const g=s.tower.yard.gate;
  g.book['원새벽']={visits:1,met:false};
  s.clock.elapsedMinutes+=8*60;
  settleGateNotes(s);
  clearPorchTraces(s);
  const saved=restoreRecord(structuredClone(s));
  const {dialogue}=gateNotesView(saved).missedGreetings.find(e=>e.person==='원새벽');
  const result=replyPorchGreeting(saved,'원새벽','b',dialogue.visitKey);
  assert.match(result.dialogue.reply,/내 글씨/);
  assert.throws(()=>replyPorchGreeting(saved,'원새벽','a',dialogue.visitKey));
  assert.equal(hasPorchTeaLetter(saved,'원새벽'),true);
  assert.equal(saved.tower.yard.gate.book['원새벽'].met,false);
  assert.equal(porchMemoryEvents(saved,{person:'원새벽'}).find(e=>e.kind==='porch-dialogue').absent,true);
  validateRecord(saved);
});

test('현장 인물은 방문을 미루고, 약속 손님이 떠난 뒤에도 방명록으로 +3과 트인 사이를 한 번 얻는다',()=>{
  const s=makeState([]);
  const g=s.tower.yard.gate;
  g.steps['편도아']={step:2,at:0,replyDay:0};
  s.scenePeople=['편도아'];
  s.clock.elapsedMinutes+=24*60;
  settleGateNotes(s);
  assert.equal(g.steps['편도아'].step,2);
  s.scenePeople=[];
  s.clock.elapsedMinutes+=3*60;
  settleGateNotes(s);
  assert.equal(waitingPorchGuests(s)[0].person,'편도아');
  s.clock.elapsedMinutes+=9*24*60;
  settleGateNotes(s);
  assert.equal(waitingPorchGuests(s).length,0);
  const saved=restoreRecord(structuredClone(s));
  const {dialogue}=gateNotesView(saved).missedGreetings.find(e=>e.kind==='visit');
  replyPorchGreeting(saved,'편도아','b',dialogue.visitKey);
  assert.equal(saved.tower.yard.gate.steps['편도아'].step,4);
  assert.equal(characterAffinities(saved).get('편도아').score,3);
  assert.ok(!saved.tower.yard.gate.book['편도아']?.met);
  assert.throws(()=>replyPorchGreeting(saved,'편도아','a',dialogue.visitKey));
  assert.throws(()=>startPorchVisit(saved,'편도아'));
  assert.equal(characterAffinities(saved).get('편도아').score,3);
  assert.match(porchMemoryLinesForPerson(saved,'편도아').join(' '),/대면하지 않음/);
  validateRecord(saved);
});
