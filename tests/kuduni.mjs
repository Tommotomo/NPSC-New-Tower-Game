import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, PLACES} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene, needsSceneModel} from '../dist/game/reply-turn.js';
import {exportGameBackup, importGameBackup} from '../dist/game/save-backup.js';
import {cityActions, matchCityAction, strollSources} from '../dist/game/city-exploration.js';
import {deleteTurnAnswer, turnAnswerTarget} from '../dist/game/turn-answer.js';
import {localDeletedAnswer, localDeletedAnswerIsRecord} from '../dist/game/deleted-answer-local.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {CANAAN_EXECUTIVES, canaanSecretStage} from '../dist/game/canaan.js';
import {cityNpc, metCityNpc} from '../dist/game/city-npcs.js';
import {castInquiry} from '../dist/game/cast-inquiry.js';
import {canRemoveMetPerson, changeParty, partyPerson, partyRoster} from '../dist/game/party.js';
import {companionView} from '../dist/ui/views.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {fullNpcPortrait} from '../dist/game/portraits.js';

const name = '쿠두니';
const courier = cityNpc(name);
const step = (state,command,wait=false) => advanceScene(state,{...command,expectedTurn:state.turn},wait);
const discover = (state,discovery) => step(state,{kind:'discover',discovery});
const action = (state,id) => cityActions(state).find(row=>row.id === id);
const restore = state => importGameBackup(exportGameBackup(state));
function sanctuary(player='다래') {
  const state = createGame({name:player,affiliation:'canaan:procession'});
  step(state,{kind:'move',place:'promisehold'});
  return state;
}

test('쿠두니는 성구실에서 작은 종을 울려 만나는 가나안의 비공식 인수다',()=>{
  assert.equal(courier.canon,false);
  assert.equal(courier.group,'가나안');
  assert.equal(courier.gender,'남성');
  assert.match(courier.origin,/1m.*쥐 인수/u);
  assert.ok(!CANAAN_EXECUTIVES.includes(name));
  const stranger = createGame({name:'별이'},{firstMeeting:name});
  assert.equal(action(stranger,'kuduni-bell'),undefined);
  assert.equal(partyPerson(name,stranger).craft,'');
  assert.doesNotMatch(castInquiry('쿠두니의 과거를 알려 줘.',stranger.player.name,null,stranger).text,/약속의 땅|오데트|성구실/u);
  const s = sanctuary();
  assert.match(action(s,'kuduni-bell').blocked,/성구실/u);
  assert.ok(!canAppearHere(s,name));
  discover(s,'district:'+courier.encounter.district);
  assert.ok(canAppearHere(s,name));
  assert.ok(strollSources(s).fixed.some(row=>row.id==='kuduni-bell' && !row.entry.blocked));
  assert.equal(matchCityAction(s,'작은 종을 울린다.')?.id,'kuduni-bell');
  discover(s,'kuduni-bell');
  assert.equal(s.encounter,name);
  assert.match(s.log.findLast(line=>line.role==='gm').text,/1m.*봉투 뒤로 코끝을 감춘다/su);
  assert.ok(partyRoster(s).known.includes(name));
  assert.equal(canRemoveMetPerson(name),false);
  assert.equal(canaanSecretStage(s),1);
  const person = partyPerson(name,s);
  assert.equal(person.canon,false);
  assert.equal(person.group,courier.group);
  assert.match(person.craft,/오데트.*작은 종/su);
  assert.match(person.craft,/겨울보리 건빵.*스크롤/su);
  assert.match(person.manner,/표식/u);
  assert.match(person.appearance,/1m.*아이만/u);
  assert.match(person.voice,/조심/u);
  assert.match(castInquiry('쿠두니는 누구야?',s.player.name,null,s).text,/가나안.*1m.*쥐 인수/su);
  const html = companionView({state:s,places:PLACES});
  for (const text of courier.profile.background) assert.ok(html.includes(text));
  assert.match(renderPresenceIntelPanel(s),/npc-r11.webp/u);
  assert.ok(fullNpcPortrait(name).endsWith('npc-r11.webp'));
  changeParty(s,'dismiss',name);
  const next = restore(s);
  assert.equal(action(next,'kuduni-bell'),undefined);
  assert.match(castInquiry('쿠두니와 미리암의 인연을 들려줘.',next.player.name,null,next).text,/잉크 접시/u);
  discover(next,'kuduni-return');
  assert.equal(next.encounter,name);
  assert.match(next.log.at(-1).text,/표식/u);
  const xp = next.career.bonusXp;
  discover(next,'kuduni-return');
  assert.equal(next.career.bonusXp,xp);
});

test('이전 성소 만남을 이어받고 대화와 모델 장면에서 몸짓으로 답한다',()=>{
  const s = sanctuary();
  changeParty(s,'meet',name);
  const next = restore(s);
  assert.equal(metCityNpc(next,name),courier);
  assert.equal(action(next,'kuduni-bell'),undefined);
  assert.ok(action(next,'kuduni-return'));
  step(next,{kind:'act',text:'쿠두니에게 인사를 건넨다.'});
  assert.equal(next.log.at(-1).role,'gm');
  assert.match(next.log.at(-1).text,/톡톡/u);
  step(next,{kind:'act',text:'쿠두니에게 편지를 건넨다.'},true);
  const id = next.pendingReply.id;
  const {prompt,system} = buildSceneRequest(next,id);
  const scene = JSON.parse(prompt);
  assert.ok(scene.voiceGuide.find(entry=>entry.name===name)?.nonverbal);
  assert.match(system,/몸짓으로만/u);
  assert.equal(scene.companion.group,'가나안');
  finishScene(next,id,{provider:'test',model:'test',text:JSON.stringify({gm:'쿠두니가 편지를 조심히 받는다.',dialogue:[{speaker:name,text:'제가 배달할게요.'}]})});
  assert.match(next.log.at(-1).text,/편지를 조심히 받는다/u);
  assert.ok(!next.log.some(line=>line.role==='companion' && line.speaker===name));
  step(next,{kind:'act',text:'쿠두니의 배경을 알려 줘.'},true);
  const request = buildSceneRequest(next,next.pendingReply.id);
  assert.ok(JSON.parse(request.prompt).thisTurn.background.includes(courier.profile.background.at(-1)));
});

const recognizes = /작은 종.*이름을 지어 준 오데트를 한눈에 알아본다/u;
const badReply = {provider:'test',model:'test',text:JSON.stringify({
  gm:'쿠두니는 오데트를 처음 본다.',dialogue:[{speaker:name,text:'누구세요?'}],
})};
function fixedRecognition(state,command) {
  step(state,command,true);
  const id=state.pendingReply.id;
  assert.equal(needsSceneModel(state,id),false);
  finishScene(state,id,badReply);
  const lines=state.log.filter(line=>line.turn===state.turn && ['gm','companion'].includes(line.role));
  assert.equal(lines.length,1);
  assert.equal(lines[0].role,'gm');
  assert.match(lines[0].text,recognizes);
  return lines[0].text;
}

test('오데트는 성구실의 첫 종소리와 저장 후 재회 때 모두 이름을 지어 준 사람으로 통한다',()=>{
  const s=sanctuary('오데트');
  discover(s,'district:'+courier.encounter.district);
  assert.match(fixedRecognition(s,{kind:'discover',discovery:'kuduni-bell'}),/입을 세 번 달싹/u);
  changeParty(s,'dismiss',name);
  const next=restore(s);
  next.ui.rpFocus=true;
  const xp=next.career.bonusXp;
  assert.match(fixedRecognition(next,{kind:'act',text:'작은 종을 울린다.'}),/표식.*안부/su);
  assert.equal(next.career.bonusXp,xp);
  assert.equal(next.encounter,name);
  const replay=restore(next);
  deleteTurnAnswer(replay,turnAnswerTarget(replay,replay.turn));
  const last=replay.log.findLast(row=>row.role==='player');
  assert.ok(localDeletedAnswerIsRecord(replay,last));
  assert.match(localDeletedAnswer(replay,last)[0].text,recognizes);
  assert.match(fixedRecognition(next,{kind:'act',text:'내가 누군지 알아?'}),/오데트를 가리킨다/u);
});

test('말한 적 없는 쿠두니도 예전 성소 만남과 오데트의 작명을 기억한다',()=>{
  const s=sanctuary('오데트');
  changeParty(s,'meet',name);
  assert.match(s.log.at(-1).text,recognizes);
  s.log.at(-1).text='만남 · 쿠두니';
  changeParty(s,'meet','모세');
  s.encounter=null;
  s.ui.rpFocus=true;
  const next=restore(s);
  assert.equal(next.encounter,null);
  for (const text of ['쿠두니, 내가 네 이름을 지어 줬던 거 기억나?', '쿠두니야, 나 기억해?', '쿠두니야, 내가 널 쿠두니라고 불러 줬던 거 기억해?', '쿠두니는 오데트를 알아보니?', '쿠두니에게 이름을 누가 지어 줬는지 묻는다.']) {
    assert.match(fixedRecognition(next,{kind:'act',text}),/소리 없이 입을 세 번 달싹/u);
  }
  step(next,{kind:'act',text:'쿠두니에게 인사를 건넨다.'});
  assert.match(next.log.at(-1).text,recognizes);
  step(next,{kind:'act',text:'쿠두니에게 편지를 내민다.'},true);
  const id=next.pendingReply.id;
  assert.ok(needsSceneModel(next,id));
  const guide=JSON.parse(buildSceneRequest(next,id).prompt).voiceGuide.find(row=>row.name===name);
  assert.ok(guide.nonverbal);
  assert.match(guide.direction,recognizes);
  finishScene(next,id);
  assert.ok(!next.log.some(row=>row.role==='companion' && row.speaker===name));
  changeParty(next,'meet',name);
  assert.equal(next.log.at(-1).partyAction,'focus');
  assert.match(next.log.at(-1).text,recognizes);
  step(next,{kind:'act',text:'쿠두니, 어제 배달한 편지 내용 기억나?'});
  assert.doesNotMatch(next.log.at(-1).text,recognizes);
  step(next,{kind:'act',text:'쿠두니, 새 친구 이름을 지어 줄래?'});
  assert.doesNotMatch(next.log.at(-1).text,recognizes);
  step(next,{kind:'act',text:'모세, 쿠두니에게 이름을 지어 준 날을 기억하세요?'});
  assert.doesNotMatch(next.log.at(-1).text,recognizes);
  changeParty(next,'dismiss',name);
  step(next,{kind:'act',text:'쿠두니, 나 기억나?'});
  assert.doesNotMatch(next.log.at(-1).text,recognizes);
});

test('다른 등반자가 오데트라 주장하거나 다른 곳에서 동명이인을 등록해도 인연이 생기지 않는다',()=>{
  const other=sanctuary();
  const elsewhere=createGame({name:'오데트'});
  for (const state of [other,elsewhere]) {
    changeParty(state,'meet',name);
    assert.doesNotMatch(state.log.at(-1).text,recognizes);
    step(state,{kind:'act',text:'쿠두니야, 나 오데트야. 내가 네 이름을 지어 준 거 기억나?'},true);
    const id=state.pendingReply.id;
    assert.ok(needsSceneModel(state,id));
    const guide=JSON.parse(buildSceneRequest(state,id).prompt).voiceGuide?.find(row=>row.name===name);
    assert.doesNotMatch(guide?.direction || '',recognizes);
    finishScene(state,id);
    assert.doesNotMatch(state.log.at(-1).text,recognizes);
  }
});

test('자유 역할극에서는 실제로 등장한 순간에만 재회를 반영하며 다른 서술은 유지한다',()=>{
  const s=sanctuary('오데트');
  s.ui.rpFocus=true;
  discover(s,'district:'+courier.encounter.district);
  const narrate=gm=>{
    step(s,{kind:'act',text:'성상 곁에서 쿠두니를 찾는다.'},true);
    const id=s.pendingReply.id;
    const guide=JSON.parse(buildSceneRequest(s,id).prompt).voiceGuide.find(row=>row.name===name);
    assert.ok(guide.nonverbal);
    assert.match(guide.direction,recognizes);
    finishScene(s,id,{provider:'test',model:'test',text:JSON.stringify({gm,dialogue:[]})});
    return s.log.findLast(row=>row.role==='gm').text;
  };
  assert.doesNotMatch(narrate('성상 뒤에 쿠두니의 모습은 보이지 않는다.'),recognizes);
  assert.equal(metCityNpc(s,name),null);
  const first=narrate('쿠두니가 성상 뒤에서 조심스레 걸어 나온다. 돌 위에 봉투를 내려놓는다.');
  assert.match(first,recognizes);
  assert.match(first,/돌 위에 봉투/u);
  assert.equal(metCityNpc(s,name),courier);
  changeParty(s,'dismiss',name);
  const again=narrate('쿠두니가 성상 뒤에서 조심스레 걸어 나온다. 쿠두니는 오데트를 처음 보는 듯 고개를 갸웃한다.');
  assert.match(again,recognizes);
  assert.doesNotMatch(again,/처음 보/u);
  assert.equal(restore(s).scenePeople.includes(name),true);
});
