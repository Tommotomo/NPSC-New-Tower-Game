import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,PLACES,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {personalStories,storyQuestionFor,privateConversation} from '../dist/game/personal-stories.js';
import {interpret} from '../dist/game/narrative.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {companionView} from '../dist/ui/views.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {buildFallbackLetter,composeMail,syncMailState,visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {buildAnnexVoiceRequest,buildLocalAnnexTalkLines} from '../dist/game/annex-voice.js';
import {adventureDay} from '../dist/game/world-clock.js';

const names='단우주 천태율 모세 주연호 채이레 원새벽 차무연 사현우 해원결 권파도 사현서'.split(' ');
function make(name,trust){
  const state=createGame({name:'단비'},{firstMeeting:name,travelTogether:true});
  state.career.relationshipTrust.baselines=[{name,trust}];
  if(name==='채이레' && trust>60) changeParty(state,'leave','위새봄');
  return state;
}
function view(state,name){
  return companionView({state,places:PLACES,selectedCompanion:name});
}
function packet(state,text){
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
  return JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
}
for(const name of names) test(name+' · 60과 90에 단서만 추가되며 고른 주제에 답한다',()=>{
  const rows=personalStories(name,{trust:100});
  for(const trust of [59,60,89,90]){
    const saved=make(name,trust);
    validateRecord(saved);
    const state=restoreRecord(structuredClone(saved));
    const count=Number(trust>=60)+Number(trust>=90);
    for(const html of [view(state,name),renderStatusNotebook(state,'status')]){
      const match=html.match(/<section class="story-keywords".*?<\/section>/su);
      assert.ok(match);
      const visible=match[0];
      assert.equal((visible.match(/data-keyword=/g)||[]).length,count);
      rows.forEach(({keyword,line,scene,margin},index)=>{
        assert.equal(visible.includes(keyword),index<count,keyword);
        assert.ok(!visible.includes(line) && !visible.includes(scene));
        if (margin) assert.ok(!visible.includes(margin));
      });
    }
    const before=structuredClone(state);
    for(const [index,row] of rows.entries()){
      const active=index<count && !(name==='채이레' && trust<=60);
      assert.equal(storyQuestionFor(state,name,index),active?row.question:'');
    }
    assert.deepEqual(state,before);
  }
  for(const [index,row] of rows.entries()){
    const s=make(name,90);
    const text=storyQuestionFor(s,name,index);
    assert.ok(text.includes(row.keyword));
    assert.equal(interpret(s,text).text,row.line);
    assert.equal(interpret(s,row.keyword+'에 대해 얘기해 줄래?').text,row.line);
    const p=packet(s,text);
    assert.deepEqual(p.privateTalk,{speaker:name,stories:[{title:row.title,line:row.line}]});
    assert.ok(!JSON.stringify(p).includes(rows[1-index].line));
    assert.equal(storyQuestionFor(s,name,index),'');
  }
});

test('미공개 단서와 복수 요청은 엉뚱한 이야기로 대체하지 않는다',()=>{
  const name='채이레',s=make(name,61);
  const rows=personalStories(name,{trust:90});
  for(const text of ['반지 자국에 대해 물어봐도 될까요?','두 번째 속이야기 들려줘','돌아온 판정표와 반지 자국 얘기해 줘']){
    assert.deepEqual(privateConversation(name,{trust:61},s.player,text),[]);
    assert.equal(interpret(s,text).role,'gm');
    assert.equal(packet(structuredClone(s),text).privateTalk,undefined);
  }
  const close=make(name,90);
  for(const text of ['반지 자국은 묻지 않을게요.','반지 자국을 바라본다.','돌아온 판정표는 나중에 얘기해 줘.']){
    assert.equal(packet(structuredClone(close),text).privateTalk,undefined);
  }
  assert.equal(interpret(close,'첫 번째 속이야기 들려줘').text,rows[0].line);
  changeParty(close,'join','위새봄');
  assert.equal(storyQuestionFor(close,name,0),'');
  assert.equal(packet(close,rows[0].question).privateTalk,undefined);
});

test('옛 기록과 단독 대화 조건을 다시 확인한다',()=>{
  const name='원새벽',s=make(name,60);
  delete s.career.relationshipTrust;
  s.affinityCheckpoint={throughTurn:s.turn,scores:{[name]:90}};
  const old=restoreRecord(structuredClone(s));
  assert.ok(storyQuestionFor(old,name,1));
  assert.equal(storyQuestionFor(old,name,-1),'');
  assert.equal(storyQuestionFor(old,'천태율',0),'');
  changeParty(old,'leave',name);
  assert.equal(storyQuestionFor(old,name,0),'');
  assert.match(renderStatusNotebook(old,'status'),/data-act="ask-story-keyword"[^>]+disabled/);
});

test('편지와 별채의 지목한 질문은 지정한 한 편만 전달하고 플레이어 전용 메모는 전하지 않는다',()=>{
  const name='원새벽', rows=personalStories(name,{trust:90});
  for(const row of rows) {
    const s=make(name,90);
    changeParty(s,'leave',name);
    s.affinityCheckpoint={throughTurn:s.turn,scores:{[name]:30}};
    const out=composeMail(s,{to:name,toKind:'fixed',text:'오늘은 이 이야기를 물어보고 싶었어요. '+row.question}).entry;
    s.clock.elapsedMinutes=out.arriveAt+72*60;
    syncMailState(s);
    const letter=visibleInbox(s).find(m=>m.replyToOutboxId===out.id);
    const only=[{title:row.title,line:row.line}];
    assert.deepEqual(JSON.parse(buildMailRequest(s,letter.id).prompt).privateTalk,only);
    const body=buildFallbackLetter(s,letter);
    assert.ok(body.paragraphs.includes(row.line));
    assert.doesNotMatch(JSON.stringify(body),/지연성 오메가/);
    s.tower.yard.annex={diary:[{partner:name,day:adventureDay(s.clock),reply:row.question}]};
    const request=buildAnnexVoiceRequest(s,{companion:{name},ctx:{tod:{id:'day'}}});
    const lines=buildLocalAnnexTalkLines(s,{name,stage:'연인'},{tod:{id:'day'},claimable:[],placedProps:[]});
    assert.ok(lines.includes(row.line));
    assert.doesNotMatch(JSON.stringify(lines),/지연성 오메가/);
    assert.deepEqual(JSON.parse(request.prompt).privateTalk,only);
    assert.doesNotMatch(request.prompt,/지연성 오메가/);
  }
});
