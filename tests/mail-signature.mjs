import test from 'node:test';
import {seedTrust} from './support/mail-trust.mjs';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {adventureDay} from '../dist/game/world-clock.js';
import {composeMail,syncMailState,visibleInbox,openMailEntry,cachedMailBody} from '../dist/game/mail.js';
import {buildMailRequest,LETTER_SYSTEM_PROMPT} from '../dist/game/mail-request.js';
import {validateLetterResponse} from '../dist/game/letter-schema.js';

const modelLetter=(signature='남라온',changes={})=>({
  version:1,greeting:'서연에게,',
  paragraphs:[
    '공방 창틀에 기대어 있던 작은 새가 오늘은 작업대까지 날아왔어. 어제 닦아 둔 황동 조각에 제 모습이 비치자 고개를 이쪽저쪽 기울이는 게 퍽 우스웠지.',
    '네가 보내 준 이야기를 읽다가 차가 식는 줄도 몰랐어. 다음에 들르면 창가에 놓을 작은 새집을 같이 만들어 볼까? 돌아오는 길에는 서두르지 말고, 비가 오면 신발부터 잘 말려 줘.',
  ],closing:'다시 만날 날을 기다릴게.',signature,postscript:'차는 넉넉히 남겨 두었어.',gist:'공방에 찾아온 새와 새집 이야기를 전함',...changes,
});
const exactLength=(total,signature)=>({version:1,greeting:'안부',paragraphs:['가'.repeat(total-3-signature.length)],closing:'끝',signature,postscript:'',gist:'분량 확인'});
function openedReply() {
  const state=createGame({name:'서연'},{firstMeeting:'남라온',travelTogether:false});
  state.partyMembers=[];state.companion=null;state.field.coins=500;
  if(!state.scenePeople.includes('남라온'))state.scenePeople.push('남라온');
  seedTrust(state,'남라온',60);
  state.turn=1;
  const sent=composeMail(state,{to:'남라온',toKind:'fixed',text:'종문성에서 만나 차 한 잔 마시며 공방 이야기를 들려줄래?',
    extras:{appointment:{place:'bellgate',day:adventureDay(state.clock)+5,slot:'저녁'}}}).entry;
  state.clock.elapsedMinutes=sent.arriveAt+48*60;syncMailState(state);
  const entry=visibleInbox(state).find(letter=>letter.replyToOutboxId===sent.id);
  assert.ok(entry);assert.equal(entry.appointment?.status,'confirmed');
  entry.enclosed={id:'item.gift.wildflower',reason:'동봉품 정산 확인',received:false};
  const beforeItems=state.items[entry.enclosed.id]||0;
  const beforeAffinity=characterAffinities(state).get('남라온').score;
  const parsed=validateLetterResponse(modelLetter(entry.from),{senderName:entry.from});assert.equal(parsed.ok,true);
  openMailEntry(state,entry.id,{...parsed.letter,source:'model',provider:'fixture',model:'offline'});
  assert.equal(state.items[entry.enclosed.id],beforeItems+1);
  assert.ok(characterAffinities(state).get('남라온').score>beforeAffinity);
  assert.equal(state.field.mail.appointments.filter(row=>row.id===entry.appointment.id).length,1);
  return {state,entry};
}
// Exercise the model-result boundary with an offline response; only a validated
// draft reaches the same domain command used by the rewrite UI.
async function applyMockRewrite(state,entry,raw) {
  const response=await Promise.resolve({text:typeof raw==='string'?raw:JSON.stringify(raw),provider:'fixture',model:'offline'});
  const check=validateLetterResponse(response.text,{senderName:entry.from,senderTitle:entry.formal?.sender,repairSignature:true});
  if(!check.ok)throw Error(check.reason);
  return openMailEntry(state,entry.id,{...check.letter,source:'model',provider:response.provider,model:response.model},{isRewrite:true});
}

test('signature repair is opt-in, changes only a wrong or empty string and never mutates the model payload',()=>{
  for(const signature of ['다른사람','라온','네 오랜 친구','','   ','\u200b\u2060']) {
    const raw=modelLetter(signature),before=structuredClone(raw);
    assert.equal(validateLetterResponse(raw,{senderName:'남라온'}).ok,false,'strict validation still rejects '+JSON.stringify(signature));
    const fixed=validateLetterResponse(raw,{senderName:'남라온',repairSignature:true});
    assert.equal(fixed.ok,true);assert.deepEqual(fixed.letter,{...before,signature:'남라온'});
    assert.deepEqual(raw,before);
    const fromJson=validateLetterResponse(JSON.stringify(raw),{senderName:'남라온',repairSignature:true});
    assert.deepEqual(fromJson,fixed);
  }
  const normal=modelLetter('남라온 올림');
  assert.deepEqual(validateLetterResponse(normal,{senderName:'남라온',repairSignature:true}).letter,normal);
  assert.equal(validateLetterResponse(modelLetter(''),{senderTitle:'등반자 길드 서기',repairSignature:true}).letter.signature,'등반자 길드 서기');
  assert.equal(validateLetterResponse(modelLetter(''),{senderName:'\u200b',senderTitle:'등반자 길드 서기',repairSignature:true}).letter.signature,'등반자 길드 서기');
  assert.equal(validateLetterResponse(modelLetter(''),{repairSignature:true}).ok,false);
});

test('canonical Hangul, spacing and invisible format characters match without replacing a valid signature',()=>{
  for(const signature of ['남라온'.normalize('NFD')+' 드림','남\u200b라\u2060온 올림','남라온'.normalize('NFD').split('').join('\u200b'),'남 라 온 드림']) {
    const raw=modelLetter(signature);
    for(const repairSignature of [false,true]) {
      const result=validateLetterResponse(raw,{senderName:'남라온',repairSignature});
      assert.equal(result.ok,true);assert.equal(result.letter.signature,signature);
    }
  }
  const normalizedSender='남라온'.normalize('NFD').split('').join('\u2060');
  assert.equal(validateLetterResponse(modelLetter('남라온 올림'),{senderName:normalizedSender}).ok,true);
});

test('repair cannot accept malformed JSON, missing keys, wrong types, empty paragraphs or other invalid fields',()=>{
  const missingSignature=modelLetter('');delete missingSignature.signature;
  const bad=[null,[],{},'{"version":1,','설명 '+JSON.stringify(modelLetter()),missingSignature,
    ...[null,42,[],{}].map(signature=>modelLetter(signature)),
    modelLetter('',{version:2}),modelLetter('',{extraKey:true}),modelLetter('',{greeting:''}),modelLetter('',{closing:''}),
    modelLetter('',{paragraphs:[]}),modelLetter('',{paragraphs:[' ']}),modelLetter('',{paragraphs:[null]}),
    modelLetter('',{paragraphs:Array(7).fill('가'.repeat(30))}),modelLetter('',{postscript:null}),modelLetter('',{gist:''})];
  for(const raw of bad) {
    const before=structuredClone(raw),result=validateLetterResponse(raw,{senderName:'남라온',repairSignature:true});
    assert.equal(result.ok,false);assert.equal(result.letter,null);assert.deepEqual(raw,before);
  }
});

test('total length is validated after signature repair at both boundaries',()=>{
  const options={senderName:'남라온',repairSignature:true};
  const over=validateLetterResponse(exactLength(1499,'X'),options);
  assert.equal(over.ok,false);assert.match(over.reason,/분량/);
  const under=validateLetterResponse(exactLength(150,'이름없는발신인'.repeat(3)),options);
  assert.equal(under.ok,false);assert.match(under.reason,/분량/);
  const minimum=validateLetterResponse(exactLength(147,''),options);assert.equal(minimum.ok,true);
  const maximum=validateLetterResponse(exactLength(1497,''),options);assert.equal(maximum.ok,true);
  assert.equal(validateLetterResponse(exactLength(1501,'남라온'),options).ok,false);
  assert.equal(validateLetterResponse(exactLength(149,'남라온'),options).ok,false);
});

test('mail requests identify the envelope sender as the required signature independently of rewrite instructions',()=>{
  const {state,entry}=openedReply();
  for(const extraGuidance of ['', '조금 더 편안한 말투로 써 줘.']) {
    const request=buildMailRequest(state,entry.id,{extraGuidance});
    assert.equal(request.context.letter.signatureName,entry.from);
    assert.equal(JSON.parse(request.prompt).letter.signatureName,entry.from);
    assert.match(request.system,/signature[^\n]*letter\.signatureName[^\n]*반드시/);
    assert.ok(request.system.startsWith(LETTER_SYSTEM_PROMPT));
  }
});

test('a repaired rewrite replaces the prose once without regranting items, affinity or appointments',async()=>{
  const {state,entry}=openedReply(),before=structuredClone(state),oldBody=structuredClone(cachedMailBody(state,entry.id));
  const score=characterAffinities(state).get(entry.from).score;
  const raw=modelLetter('라온',{paragraphs:modelLetter().paragraphs.map(text=>text+' 새로 쓴 소식이야.')});
  const response=await applyMockRewrite(state,entry,raw);
  assert.equal(response.firstOpen,false);
  const body=cachedMailBody(state,entry.id);
  assert.equal(body.signature,entry.from);assert.deepEqual(body.paragraphs,raw.paragraphs);
  assert.notDeepEqual(body.paragraphs,oldBody.paragraphs);
  const after=structuredClone(state);delete before.field.mail.bodies[entry.id];delete after.field.mail.bodies[entry.id];
  assert.deepEqual(after,before,'all settled game effects and other letters stay identical');
  assert.equal(characterAffinities(state).get(entry.from).score,score);
  await applyMockRewrite(state,entry,modelLetter(''));
  const twice=structuredClone(state);delete twice.field.mail.bodies[entry.id];assert.deepEqual(twice,before);
});

test('malformed rewrite replies preserve the previously opened letter and all settled state',async()=>{
  const {state,entry}=openedReply();
  for(const raw of ['{"version":1,',modelLetter('',{paragraphs:['']}),modelLetter(12),exactLength(1599,'X')]) {
    const before=structuredClone(state);
    await assert.rejects(applyMockRewrite(state,entry,raw));
    assert.deepEqual(state,before);
    assert.equal(cachedMailBody(state,entry.id).signature,entry.from);
  }
});
