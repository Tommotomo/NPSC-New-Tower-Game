import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, PLACES, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {companionView} from '../dist/ui/views.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {personalStories, privateConversation, asksForConfidence} from '../dist/game/personal-stories.js';
import {interpret} from '../dist/game/narrative.js';
import {castPerson,speechRegister} from '../dist/game/cast-library.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {composeMail,syncMailState,visibleInbox} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';

const names='단우주 천태율 모세 주연호 채이레 원새벽 차무연 사현우 해원결 권파도 사현서'.split(' ');
function meeting(name,trust,player='수현') {
  const s=createGame({name:player},{firstMeeting:name,travelTogether:true});
  s.career.relationshipTrust.baselines=[{name,trust}];
  return s;
}
function packet(s,text='속이야기 들려줘.') {
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
  return JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
}
for (const name of names) test(name+' · public profile, trust thresholds, legacy, save and private scene',()=>{
  const c=castPerson(name);
  assert.ok(c.profile.voice && c.profile.appearance.length && c.profile.behavior.length);
  assert.equal(speechRegister(c),name==='주연호'?'formal':['해원결','사현우'].includes(name)?'polite':'banmal');
  const all=personalStories(name,{trust:90});
  assert.equal(all.length,2);
  for (const item of all) {
    assert.ok(item.open && item.line && item.scene);
    assert.ok(!JSON.stringify(castCanon).includes(item.line));
  }
  for (const [trust,amount] of [[0,0],[59,0],[60,1],[89,1],[90,2],[100,2]]) {
    const rows=personalStories(name,{trust,score:100,stage:'절친'});
    assert.equal(rows.filter(row=>row.open).length,amount);
    assert.ok(rows.slice(amount).every(row=>!row.title && !row.line && !row.scene && !row.margin));
    assert.equal(privateConversation(name,{score:trust}).length,amount);
  }
  for (const trust of [59,60,90]) {
    const s=meeting(name,trust);
    if (name==='채이레' && trust>60) changeParty(s,'leave','위새봄');
    validateRecord(s);
    const saved=restoreRecord(structuredClone(s));
    const html=companionView({state:saved,places:PLACES,selectedCompanion:name});
    const book=renderStatusNotebook(saved,'status');
    const count=trust<60 ? 0 : trust<90 ? 1 : 2;
    for(const output of [html,book]){
      assert.ok(output.includes('비밀 키워드'),name);
      assert.equal(output.includes('둘만의 이야기 · '+count+'/2'),count>0,name);
      assert.equal((output.match(/data-act="ask-story-keyword"/g)||[]).length,count);
      for(const [i,row] of all.entries()) {
        assert.equal(output.includes('<strong>'+row.title+'</strong>'),i<count,row.title);
        assert.equal(output.includes(row.scene),i<count,row.title);
      }
    }
    const result=interpret(saved,'속이야기 들려줘.');
    const prompt=packet(saved);
    if (name==='채이레' && trust<=60) {
      assert.equal(prompt.privateTalk,undefined);
      continue;
    }
    assert.equal(prompt.privateTalk?.stories.length??0,count);
    if(count) {
      assert.equal(result.text,all[count-1].line);
      assert.equal(prompt.privateTalk.speaker,name);
      assert.equal(prompt.casting?.candidates?.length ?? 0,0);
    }
    for (const row of all.slice(count)) assert.ok(!JSON.stringify(prompt).includes(row.line));
  }
});
test('private details stay out of small talk, other listeners, and requests to stop',()=>{
  for(const text of ['안녕','비밀 말해 주지 마','속이야기 하지 마','속이야기는 아직 듣고 싶지 않아','비밀 통로를 찾아보자']) {
    assert.equal(asksForConfidence(text),false);
    assert.equal(packet(meeting('모세',100),text).privateTalk,undefined);
  }
  const s=meeting('천태율',100);
  changeParty(s,'join','사현우');
  assert.equal(packet(s,'천태율에게 속이야기를 들려달라고 한다.').privateTalk,undefined);
  assert.equal(privateConversation('모세',{score:-1,trust:100}).length,0);
  assert.doesNotMatch(JSON.stringify(castCanon),/지연성 오메가|홍여울|아이를 잃었어|두 시간 사십 분/);
});
test('Saebyeok’s margin is readable only by the player and is never speaker knowledge',()=>{
  const s=meeting('원새벽',90);
  assert.match(companionView({state:s,places:PLACES}),/플레이어만 읽는 여백.*지연성 오메가/s);
  assert.doesNotMatch(JSON.stringify(packet(s)),/지연성 오메가/);
  assert.doesNotMatch(JSON.stringify(packet(meeting('해원결',100))),/지연성 오메가/);
  assert.match(interpret(meeting('천태율',90,'해원결'),'속이야기 들려줘').text,/습니다/);
});
test('one-to-one letters can address an unlocked confidence but cannot reveal the next one',()=>{
  for(const trust of [0,60,90]){
    const s=meeting('천태율',trust);
    changeParty(s,'leave','천태율');
    s.affinityCheckpoint={throughTurn:s.turn,scores:{천태율:30}};
    const out=composeMail(s,{to:'천태율',toKind:'fixed',text:'태율아, 오늘은 네 속이야기 들려줘. 천천히 기다릴게.'}).entry;
    s.clock.elapsedMinutes=out.arriveAt+72*60;
    syncMailState(s);
    const letter=visibleInbox(s).find(m=>m.replyToOutboxId===out.id);
    const p=JSON.parse(buildMailRequest(s,letter.id).prompt);
    assert.equal(p.privateTalk.length,trust===90?2:trust===60?1:0);
  }
});
