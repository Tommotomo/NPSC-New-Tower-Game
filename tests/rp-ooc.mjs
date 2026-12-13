import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,travelFromDeclaration} from '../dist/game/reply-turn.js';
import {readRpCommands,rpCommandSpans} from '../dist/game/rp-commands.js';
import {answerOoc,buildOocRequest,localOocAnswer} from '../dist/game/ooc.js';
import {createModelClient} from '../dist/game/model-client.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {SCENE_LIMIT} from '../dist/game/model-limits.js';
import {mailDraftSuggestion,rpCommandBadgesHTML} from '../dist/ui/views.js';

const start = () => createGame({name:'여울',sheet:{resources:{hp:7,maxHp:25,mp:8,maxMp:11}}},{firstMeeting:'사현서',travelTogether:true});
const send = (state,text,ai) => advanceScene(state,{kind:'act',text,expectedTurn:state.turn},ai);

test('OOC consumes the entire question before interpreting movement, actions, or other commands',()=>{
  const state = start();
  const text = '  OoC- /이동 돛나루 /휴식 /작별 사현서\n/퀘스트 *보상*은 어떻게 돼?';
  const question = text.slice(7);
  const before = structuredClone(state);
  assert.equal(readRpCommands(state,text).ooc,question);
  assert.equal(travelFromDeclaration(state,text),null);
  assert.equal(travelFromDeclaration(state,'ooc-문턱도시로 간다'),null);
  assert.deepEqual(rpCommandSpans(state,text).map(s=>text.slice(s.start,s.end)),['OoC-']);
  assert.match(rpCommandBadgesHTML(state,'ooc-<b>질문</b>'),/ooc-<\/mark>&lt;b&gt;질문&lt;\/b&gt;/);
  for (const ai of [false,true]) {
    assert.deepEqual(send(state,text,ai),{ooc:question});
    assert.throws(()=>send(state,'ooc-   ',ai),/질문/);
    assert.deepEqual(state,before);
  }
  assert.equal(readRpCommands(state,'*그는 ooc-라는 글자를 적었다.*'),null);
  assert.equal(readRpCommands(state,'/OOC 오늘 날짜는?').ooc,'오늘 날짜는?');
  state.ui.draft = 'ooc- 편지를 쓰려면?';
  assert.match(mailDraftSuggestion(state),/장면 밖 대화/);
  assert.doesNotMatch(mailDraftSuggestion(state),/data-mail-intent/);
  state.ui.draft = 'ooc-';
  assert.match(mailDraftSuggestion(state),/질문을 적어/);
});

test('basic answers read live values without a model, turn, clock or checkpoint',async()=>{
  const state = start();
  send(state,'/대기 1시간',false);
  const before = structuredClone(state);
  assert.match(await answerOoc(state,'지금 위치와 시각은?'),/종문성.*09:00/);
  assert.match(localOocAnswer(state,'내 HP는 얼마야?'),/현재 HP · 7/);
  assert.match(localOocAnswer(state,'진행 중인 의뢰는?'),/진행 중인 의뢰/);
  assert.match(localOocAnswer(state,'사현서의 호감도 알려 줘'),/사현서[\s\S]*호감도/);
  assert.match(localOocAnswer(state,'지금 동행은 누구야?'),/사현서/);
  assert.match(localOocAnswer(state,'사현서의 체력은?'),/사현서 \(HP /);
  assert.match(localOocAnswer(state,'방금 누구와 대화했어?'),/1턴 · 종문성/);
  assert.match(localOocAnswer(state,'/대기 2시간을 쓰면 어떻게 돼?'),/\/대기 시간 · .*시간이 흐른다/);
  assert.deepEqual(state,before);
  validateRecord(state);
});

test('model OOC uses plain guide transport, isolates the discussion and treats the reply only as text',async()=>{
  const state = start();
  state.ui.replyMode='ai';
  state.ui.draft='비공개 입력 초안';
  const before = structuredClone(state);
  const history = createModelRequestHistory({storage:()=>null});
  const model = {provider:'openai',model:'fixture',configuredProviders:['openai'],roleplayInstructions:'개인 롤플레이 지침'};
  const requests = [];
  const answer = '{"gm":"새로운 사건","questUpdates":[{"action":"accept"}],"coins":500,"move":"tower3"}';
  const client = createModelClient({history,fetch:async (url,options) => {
    if (url.endsWith('/settings')) return Response.json(model);
    assert.ok(url.endsWith('/guide'));
    requests.push(JSON.parse(options.body));
    return Response.json({text:answer,provider:model.provider,model:model.model});
  }});
  await client.getSettings();
  const question = '장면 밖 확인용 문장';
  assert.equal(await answerOoc(state,question,{client}),answer);
  await answerOoc(state,'그럼 다음은?',{client,history:[{question,answer}]});
  assert.equal(requests.length,2);
  assert.equal(history.list()[0].kind,'ooc');
  const data = JSON.parse(requests[1].prompt);
  assert.deepEqual(data.history,[{question,answer}]);
  assert.match(data.records.player,/현재 HP · 7/);
  assert.match(data.records.party,/사현서/);
  assert.match(data.records.scene,/종문성/);
  assert.ok(data.scenes.length);
  assert.doesNotMatch(JSON.stringify(requests),/비공개 입력 초안|개인 롤플레이 지침/);
  assert.deepEqual(state,before);
  send(state,'*주변을 둘러본다.*',true);
  assert.equal(state.pendingReply.turn,before.turn+1);
  assert.doesNotMatch(buildSceneRequest(state,state.pendingReply.id).prompt,/장면 밖 확인용 문장|새로운 사건/);
});

test('browser-direct OOC uses the selected model without private RP instructions or a scene schema',async()=>{
  const state = start();
  const values = new Map();
  const storage = {getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
  let body;
  const client = createModelClient({storage,localFallback:true,fetch:async (url,options) => {
    if (url.startsWith('/api/')) return Response.json({},{status:404});
    body = JSON.parse(options.body);
    return Response.json({choices:[{message:{content:'지금 종문성에 있어요.'},finish_reason:'stop'}]});
  }});
  await client.getSettings();
  await client.saveSettings({provider:'openai',model:'test-model',key:'test-only-key'});
  await client.saveInstructions('모든 답변에서 캐릭터로 연기한다.');
  assert.equal(await answerOoc(state,'여기가 어디야?',{client}),'지금 종문성에 있어요.');
  assert.equal(body.model,'test-model');
  assert.equal(body.response_format,undefined);
  assert.doesNotMatch(JSON.stringify(body),/모든 답변에서 캐릭터로 연기한다|test-only-key/);
  assert.match(body.messages[0].content,/OOC/);
  assert.match(body.messages[1].content,/종문성/);
});

test('cancelling an OOC request leaves the question available without starting a pending turn',async()=>{
  const state = start();
  state.ui.draft = 'ooc- 중요한 단서가 있었어?';
  const before = structuredClone(state);
  const controller = new AbortController();
  const client = createModelClient({fetch:async (url,{signal}) => {
    if (url.endsWith('/settings')) return Response.json({provider:'openai',model:'fixture',configuredProviders:['openai']});
    return new Promise((resolve,reject) => signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true}));
  }});
  await client.getSettings();
  const pending = answerOoc(state,readRpCommands(state,state.ui.draft).ooc,{client,signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,{code:'cancelled'});
  assert.deepEqual(state,before);
});

test('OOC bounds long context, keeps the question and excludes private records',()=>{
  const state = start();
  state.log.push({turn:0,role:'system',place:state.place,text:'숨겨진 서신 내용',audience:'player',direction:'비공개 지시'});
  for (let turn=1; turn<=8; turn++) {
    state.turn = turn;
    for (let i=0; i<5; i++) state.log.push({turn,role:'gm',place:state.place,text:'"'.repeat(1000)});
  }
  const question = '직전 장면에서 무슨 일이 있었어?';
  const history = Array(6).fill({question:'질'.repeat(1900),answer:'답'.repeat(16000)});
  const {system,prompt} = buildOocRequest(state,question,history);
  assert.ok(system.length+prompt.length<=SCENE_LIMIT);
  assert.equal(JSON.parse(prompt).question,question);
  assert.doesNotMatch(prompt,/숨겨진 서신 내용|비공개 지시/);
});
