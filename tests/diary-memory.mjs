import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {characterMemoriesForPrompt,characterMemoryLinesForPerson} from '../dist/game/chapter-memory.js';
import {archiveAnnexDiary,prepareAnnexAiVoiceRequest,saveAnnexDiaryReply} from '../dist/game/annex.js';
import {initialAnnex,ANNEX_NOTE_GIFTS} from '../dist/game/annex-data.js';
import {adventureDay} from '../dist/game/world-clock.js';
import {composeMail,syncMailState,visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {interpret} from '../dist/game/narrative.js';
import {recallDiary} from '../dist/game/diary-memory.js';

const name='사현서', other='편도아';
function game() {
  const s=createGame({name:'별빛',homeCity:'bellgate'},{firstMeeting:name,travelTogether:true});
  s.clock.elapsedMinutes=40*1440+90;
  s.tower.yard.annex=initialAnnex();
  return s;
}
function page(day, text, reply='', partner=name) {
  return {day,partner,dday:day,time:'노을',title:'저녁의 작은 부탁',text,reply,
    giftLabel:ANNEX_NOTE_GIFTS[0].label,claimed:false,fromAi:false};
}
const diary=s=>s.tower.yard.annex.diary;
const recall=(s,query)=>recallDiary(s,[name],{query})?.line;
function request(s,text) {
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
  return buildSceneRequest(s,s.pendingReply.id);
}

test('키워드가 없으면 일기 없는 세이브와 같은 기억을 보낸다. 상대·날짜·답장 구분을 유지한다',()=>{
  const s=game();
  const blank=characterMemoriesForPrompt(s,[name]);
  diary(s).push(page(2,'오늘 아침에는 청금석을 줄게.','내일 물망초를 챙길게!'),
    page(18,'다른 사람의 청금석','보이면 안 되는 답장',other), page(39,'최근 글'),page(70,'미래의 청금석'));
  const before=structuredClone(s);
  for (const query of ['','사현서야, 오늘 아침은 어때?','기억나?','교환일기에 없던 비취관','새로운 마을에 가자']) {
    assert.deepEqual(characterMemoriesForPrompt(s,[name],{query}),blank);
  }
  const recalled=characterMemoriesForPrompt(s,[name,other],{query:'그때 물망초가 기억나?',addressed:name});
  assert.equal(recalled.length,1);
  assert.equal(recalled[0].person,name);
  assert.match(recalled[0].notes[0],/교환일기 D\+2.*사현서의 글.*청금석.*등반자 답장.*물망초/);
  assert.doesNotMatch(JSON.stringify(recalled),/안 되는|최근 글|미래/);
  assert.equal(recallDiary(s,[name],{query:'청금석',addressed:other}),null);
  assert.equal(recallDiary(s,[name,other],{query:'청금석',addressed:other}).person,other);
  assert.deepEqual(s,before);
});

test('여러 편 중 가장 관련 있는 한 편만 고르고 긴 글은 키워드 부근으로 제한한다',()=>{
  const s=game();
  diary(s).push(page(4,'앞부분 비밀 '+'눈'.repeat(232)+' 자수정이 박힌 은단추로 하자.','미안해.'),
    page(11,'은단추 이야기를 나눴다.'),page(30,'은단추를 찾았다.'));
  const hit=recall(s,'자수정과 은단추를 기억해?');
  assert.match(hit,/D\+4.*자수정.*은단추/);
  assert.doesNotMatch(hit,/앞부분 비밀|찾았다/);
  assert.ok(hit.length<=120);
  assert.match(recall(s,'은단추'),/D\+30/);
  assert.match(recall(s,'D+11 교환일기 보여줘'),/D\+11/);
  assert.equal(recall(s,'어제 교환일기'),undefined);
  assert.equal(recall(s,'교환일기에 고래뼈 얘기 있었어?'),undefined);
  assert.match(recall(s,'교환일기 선물'),/동봉.*미수령/);
  assert.equal(recallDiary(s,[name],{query:'은단추',throughDay:3}),null);
});

test('교환일기라고 직접 물으면 해당 날짜를 찾되, 자동 입장과 날씨만으로는 기억을 보내지 않는다',()=>{
  const s=game();
  const today=adventureDay(s.clock);
  diary(s).push(page(today-1,'노을이 지는 언덕을 보러 가자.','들꽃도 챙길게.'),page(today,'아침 햇살에 유리 구슬이 빛난다.'));
  assert.match(recall(s,'어제 교환일기에 내가 뭐라고 썼지?'),/들꽃/);
  assert.match(recall(s,'오늘 교환일기 기억나?'),/햇살/);
  assert.match(recall(s,'유리구슬이 기억나?'),/유리 구슬/);
  assert.equal(recall(s,'오늘 교환일기 답장'),undefined);
  assert.equal(recall(s,'오늘 일기예보 알려줘'),undefined);
  assert.equal(recall(s,'안채 우리 방(노을 지는 방)로 들어가 사현서와 나란히 앉아 조용한 시간을 이어간다.'),undefined);
});

test('장기 저장본에서 오래된 고유어를 찾아도 전송 분량은 한 줄로 고정된다',()=>{
  const s=game();
  s.clock.elapsedMinutes=1440*1500;
  diary(s).push(page(1,'쇠별을 돌려 열어 봐.','하늘색 상자에 감춰 둘게.'));
  const query='쇠별을 기억해?';
  const first=characterMemoriesForPrompt(s,[name],{query});
  for (let n=2;n<=1500;n++) diary(s).push(page(n,'날마다 쓰는 짧은 글.','날마다 남기는 답장.'));
  assert.deepEqual(characterMemoriesForPrompt(s,[name],{query}),first);
  assert.equal(first[0].notes.length,1);
  assert.ok(first[0].notes[0].length<=120);
  assert.deepEqual(characterMemoriesForPrompt(s,[name],{query:'다른 질문'}),[]);
});

test('실제 RP 요청과 연습 모드는 당사자의 관련 기록만 회상한다. 무관한 입력의 프롬프트 비용은 변하지 않는다',()=>{
  const s=game();
  const plain=structuredClone(s);
  diary(s).push(page(1,'바닷가에서 찾은 조개다.','보랏빛 산호초 옆에 두자.'),page(2,'산호초는 남의 비밀', '',other));
  const query='현서야, 산호초가 기억나?';
  const scene=JSON.parse(request(structuredClone(s),query).prompt);
  assert.deepEqual(scene.characterMemories.map(m=>m.person),[name]);
  assert.match(scene.characterMemories[0].notes[0],/보랏빛 산호초/);
  assert.doesNotMatch(JSON.stringify(scene),/남의 비밀/);
  assert.match(interpret(s,query,s.place).text,/보랏빛 산호초/);
  const normal='햇빛을 따라 걷자.';
  const a=request(plain,normal),b=request(structuredClone(s),normal);
  assert.equal(a.system,b.system);
  assert.deepEqual(JSON.parse(b.prompt).characterMemories,JSON.parse(a.prompt).characterMemories);
  assert.equal(b.prompt.length,a.prompt.length);
  assert.doesNotMatch(b.prompt,/보랏빛 산호초|교환일기/);
  const away=game();
  away.encounter=away.companion=null;
  away.partyMembers=[];away.scenePeople=[];
  diary(away).push(...diary(s));
  assert.doesNotMatch(request(away,query).prompt,/보랏빛 산호초|남의 비밀/);
});

test('기존 일기·수정한 답장만 읽으며 오늘의 답장에 반응하는 방 대화는 옛 글만 찾는다',()=>{
  const s=game(),floors=Array.from({length:24},(_,n)=>n);
  s.place=s.ui.target='tower0';
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
  s.tower.yard.home={mate:name,solo:false};
  diary(s).push(page(1,'흰동백 머리핀은 잘 간직할게.'));
  const voice=()=>JSON.parse(prepareAnnexAiVoiceRequest(s).prompt).memories.characterNotes;
  assert.doesNotMatch(JSON.stringify(voice()),/흰동백/);
  const entry=archiveAnnexDiary(s).entry;
  saveAnnexDiaryReply(s,'푸른해바라기 얘기야.',entry);
  assert.match(recall(s,'푸른해바라기'),/푸른해바라기/);
  saveAnnexDiaryReply(s,'흰동백을 볼 때마다 떠올라.',entry);
  assert.match(voice().join(' '),/D\+1.*흰동백 머리핀/);
  assert.equal(recall(s,'푸른해바라기'),undefined);
  const reloaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  validateRecord(reloaded);
  assert.match(characterMemoryLinesForPerson(reloaded,name,{query:'흰동백'}).join(' '),/볼 때마다/);
  assert.equal(diary(reloaded).length,2);
});

test('받는 사람의 질문에 답하는 편지에만 해당 시점의 일기를 떠올린다',()=>{
  const s=game();
  s.companion=s.encounter=null;
  s.scenePeople=[];s.partyMembers=[];
  s.place=s.ui.target='tower0';
  s.field.coins=10000;
  s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'companion',speaker:name,text:'반가워.'});
  const sent=composeMail(s,{to:name,toKind:'fixed',text:'저번에 우리가 교환일기에 적은 은방울꽃 기억나?'}).entry;
  s.clock.elapsedMinutes=sent.arriveAt+72*60;
  syncMailState(s);
  const reply=visibleInbox(s).find(entry=>entry.replyToOutboxId===sent.id);
  assert.ok(reply);
  diary(s).push(page(3,'은방울꽃을 눌러뒀어.'),page(5,'비공개 은방울꽃','',other),
    page(adventureDay(s.clock,reply.sentAt)+1,'미래의 은방울꽃'));
  const mail=()=>buildMailRequest(s,reply.id).context.shared.join(' ');
  assert.match(mail(),/교환일기.*눌러뒀어/);
  assert.doesNotMatch(mail(),/비공개|미래/);
  diary(s).push(page(adventureDay(s.clock,sent.sentAt)-1,'편지를 보내기 전날 남긴 글'));
  sent.text='어제 교환일기에 뭐라고 썼지?';
  assert.match(mail(),/전날 남긴 글/);
  sent.text='저번 마을의 날씨를 묻고 싶어.';
  assert.doesNotMatch(mail(),/교환일기/);
  reply.replyToOutboxId=null;
  assert.doesNotMatch(mail(),/교환일기/);
});
