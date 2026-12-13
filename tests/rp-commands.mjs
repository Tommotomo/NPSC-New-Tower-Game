import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene,travelFromDeclaration} from '../dist/game/reply-turn.js';
import {describeRpCommands,readRpCommand,readRpCommands,RP_COMMANDS,rpCommandSpans} from '../dist/game/rp-commands.js';
import {fieldView} from '../dist/game/field-kit.js';
import {rpCommandBadgesHTML,rpCommandHint,rpCommandTool,sceneWriter} from '../dist/ui/views.js';
import {formatWorldClock} from '../dist/game/world-clock.js';

const start=()=>createGame({name:'백영원'},{firstMeeting:'사현서',travelTogether:true});
const send=(state,text,useAI=false)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},useAI);

test('the move command is read anywhere in the narration and removed from the scene text',()=>{
  const state=start();
  assert.equal(readRpCommand(state,'두 사람은 돛나루로 이동했다.'),null);
  const inside=readRpCommand(state,'*두 사람은 짐을 챙겨 길을 나섰다. /이동 돛나루*');
  assert.equal(inside.place,'sailport');
  assert.equal(inside.text,'*두 사람은 짐을 챙겨 길을 나섰다.*');
  assert.equal(readRpCommand(state,'/이동 돛나루로 가자').text,'');
  assert.equal(readRpCommand(state,'바다 냄새를 따라 걷는다 /이동 3층').place,'tower3');
  assert.equal(readRpCommand(state,'/이동 문턱도시').place,'tower0');
  assert.equal(readRpCommand(state,'/이동 허수아비 둑 *둑길을 걷는다*').district,'orchardfold.scarecrows');
  assert.match(readRpCommand(state,'/이동').error,/갈 곳을 적어/);
  assert.match(readRpCommand(state,'/이동 없는곳').error,/찾지 못했어/);
  assert.match(readRpCommand(state,'/이동 돛나루 /이동 노을쇠').error,/하나만/);
  assert.equal(readRpCommand(state,'주소는 a/이동b'),null);
  assert.equal(travelFromDeclaration(state,'아무 말 /이동 돛나루'),'sailport');
});

test('the command always moves, even through unvisited towns, while stay mode is on, and with prose that would not count as travel',()=>{
  const state=start();
  state.ui.stay=true;
  send(state,'*두 사람은 잠시 숨을 고른다. /이동 돛나루*');
  assert.equal(state.place,'sailport');
  const player=state.log.findLast(line=>line.role==='player');
  assert.equal(player.text,'*두 사람은 잠시 숨을 고른다.*');
  assert.equal(player.sceneAction,'move');
  assert.match(state.log.find(line=>line.role==='system' && /→ 돛나루/u.test(line.text)).text,/노을쇠/);
  validateRecord(state);
  send(state,'/이동 사과울');
  assert.equal(state.place,'orchardfold');
  send(state,'/이동 허수아비 둑 *둑길로 내려선다*');
  assert.equal(state.tower.district,'orchardfold.scarecrows');
  send(state,'/이동 어귀');
  assert.equal(state.tower.district ?? null,null);
  assert.throws(()=>send(state,'/이동 사과울'),/이미 사과울에 있어/);
  assert.throws(()=>send(state,'/이동 50층'),/49층 조우/);
  validateRecord(state);
});

test('the command works with the model on and the hint above the composer previews it',()=>{
  const state=start();
  send(state,'/이동 노을쇠 *짐을 고쳐 멘다*',true);
  assert.ok(state.pendingReply);
  assert.equal(state.pendingReply.scene.place,'redforge');
  state.ui.draft='/이동 돛나루';
  assert.match(rpCommandHint(state),/돛나루로 옮긴다/);
  state.ui.draft='/';
  assert.match(rpCommandHint(state),/명령<\/b> 단추/);
  state.ui.draft='/이동 없는곳';
  assert.match(rpCommandHint(state),/찾지 못했어/);
});

test('the command menu includes scene actions and an out-of-character question',()=>{
  const state=start();
  assert.deepEqual(RP_COMMANDS.map(row=>row.name),['이동','대기','휴식','숙박','조사','동행','작별','호감도','상태','지시','퀘스트','ooc-']);
  assert.equal(readRpCommands(state,'*차를 마신다* /대기 1시간 30분').wait,90);
  assert.equal(readRpCommands(state,'/대기 두 시간').wait,120);
  assert.match(readRpCommands(state,'/대기 30시간').error,/24시간/);
  assert.equal(readRpCommands(state,'/휴식 6시').rest,6);
  assert.equal(readRpCommands(state,'/휴식').rest,8);
  assert.equal(readRpCommands(state,'/숙박').inn,true);
  assert.equal(readRpCommands(state,'/조사 *벽을 더듬는다*').text,'*벽을 더듬는다*');
  assert.deepEqual(readRpCommands(state,'/작별 사현서와 *손을 흔든다*').party,[{action:'leave',name:'사현서'}]);
  assert.equal(readRpCommands(state,'/호감도 사현서').affinity,'사현서');
  const direction=readRpCommands(state,'/지시 분위기를 차분하게 *걷는다*');
  assert.equal(direction.direction,'분위기를 차분하게');
  assert.equal(direction.text,'*걷는다*');
  const bareQuest=readRpCommands(state,'*고개를 끄덕인다.* /퀘스트');
  assert.deepEqual(bareQuest.quest,{note:''});
  assert.equal(bareQuest.text,'*고개를 끄덕인다.*');
  const notedQuest=readRpCommands(state,'/퀘스트 잃어버린 밀가루 자루 찾기 *장을 살펴본다*');
  assert.deepEqual(notedQuest.quest,{note:'잃어버린 밀가루 자루 찾기'});
  assert.equal(notedQuest.text,'*장을 살펴본다*');
  assert.match(describeRpCommands(bareQuest),/지금 대화 맥락을 퀘스트로 등록한다/);
  assert.match(readRpCommands(state,'/이동 돛나루 /대기 1시간').error,/하나만/);
  assert.match(readRpCommands(state,'/휴식 /동행 사현서').error,/함께 쓸 수 없어/);
  assert.match(readRpCommands(state,'/휴식 /퀘스트').error,/함께 쓸 수 없어/);
});

test('wait, inspect, sheet, affinity, party and direction commands drive the turn and keep a valid record',()=>{
  const state=start();
  const before=state.clock.elapsedMinutes;
  send(state,'*창밖을 본다* /대기 2시간');
  assert.equal(state.clock.elapsedMinutes-before,120);
  assert.match(state.log.at(-1).text,/^시간 경과 · /u);
  send(state,'/조사');
  assert.equal(state.log.findLast(line=>line.role==='player').sceneAction,'inspect');
  send(state,'/상태');
  assert.match(state.log.at(-1).text,/인물 시트/);
  send(state,'/호감도 사현서');
  assert.match(state.log.at(-1).text,/관계 단계/);
  send(state,'/작별 사현서 *손을 흔든다*');
  assert.deepEqual(state.partyMembers,[]);
  assert.throws(()=>send(state,'/작별 사현서'),/일행이 아니야/);
  send(state,'/동행 사현서');
  assert.deepEqual(state.partyMembers,['사현서']);
  send(state,'/휴식');
  assert.match(formatWorldClock(state),/08:00/);
  validateRecord(state);
  send(state,'*길을 걷는다* /지시 묘사를 짧게',true);
  const player=state.pendingReply.scene.log.find(line=>line.role==='player');
  assert.equal(player.text,'*길을 걷는다*');
  assert.equal(player.direction,'묘사를 짧게');
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.thisTurn.direction,'묘사를 짧게');
  assert.match(buildSceneRequest(state,state.pendingReply.id).system,/thisTurn\.direction은 플레이어가 진행자에게만 남긴 지시다/);
  const inn=createGame({name:'숙박 검수'});
  send(inn,'/숙박');
  assert.match(inn.log.at(-1).text,/숙박/);
  validateRecord(inn);
});

test('the composer offers a command button and draws badges behind command words',()=>{
  const state=start();
  const tool=rpCommandTool(state);
  assert.match(tool,/data-act="rp-command-menu"/);
  assert.equal((tool.match(/data-act="rp-command-insert"/gu)||[]).length,RP_COMMANDS.length);
  assert.match(tool,/data-command="ooc- "[^>]*><span class="rp-badge is-menu">ooc-<\/span>/);
  assert.match(sceneWriter(state),/class="composer-tools"[\s\S]*data-act="rp-command-menu"[\s\S]*data-act="rp-ooc-open"[\s\S]*data-composer-badges/);
  assert.match(tool,/<button type="button"[^>]*data-act="rp-ooc-open"[^>]*aria-haspopup="dialog"/);
  assert.match(rpCommandTool({...state,pendingReply:{}}),/data-act="rp-ooc-open"[^>]* disabled>/);
  const text='*길을 나선다. /이동 돛나루* /대기';
  assert.deepEqual(rpCommandSpans(state,text).map(span=>[text.slice(span.start,span.end),span.bad]),[['/이동 돛나루',false],['/대기',true]]);
  const badges=rpCommandBadgesHTML(state,text);
  assert.match(badges,/<mark class="rp-badge" data-command="이동">\/이동 돛나루<\/mark>/);
  assert.match(badges,/<mark class="rp-badge is-bad" data-command="대기">\/대기<\/mark>/);
  assert.equal(badges.replace(/<[^>]+>/gu,'').replace('\u200b',''),text.replace(/&/gu,'&amp;'));
});

test('/퀘스트 registers the current conversation context as an active quest in both local and AI modes',()=>{
  // 1. 오프라인(로컬) 모드: 직전 대화 맥락에서 동적 퀘스트 자동 생성 및 수락
  const local=start();
  local.log.push({
    id:'dlg-1',role:'gm',place:local.place,turn:local.turn,speaker:'사현서',
    text:'사현서: "종문성 북쪽 창고에 두고 온 회계 장부를 오늘 안에 찾아다 줘."',
  });
  send(local,'/퀘스트');
  validateRecord(local);
  const localQuests=fieldView(local).quests.filter(q=>q.dynamic && q.status==='active');
  assert.equal(localQuests.length,1);
  assert.match(localQuests[0].objective,/회계 장부/);
  assert.equal(localQuests[0].issuer,'사현서');
  assert.match(local.log.findLast(l=>l.role==='system' && l.questEvent)?.text,/^새 의뢰 수락 · /);

  // 2. AI 모드: thisTurn.questCommand와 시스템 규칙을 전달하고, 모델의 questUpdates로 실제 퀘스트 등록
  const ai=start();
  ai.log.push({
    id:'dlg-2',role:'gm',place:ai.place,turn:ai.turn,speaker:'사현서',
    text:'사현서: "밀 다리 아래 부서진 수문을 함께 점검해 보자."',
  });
  send(ai,'*알겠다고 답한다.* /퀘스트 수문 점검',true);
  const req=buildSceneRequest(ai,ai.pendingReply.id);
  const prompt=JSON.parse(req.prompt);
  assert.deepEqual(prompt.thisTurn.questCommand,{requested:true,note:'수문 점검'});
  assert.match(req.system,/thisTurn\.questCommand는 플레이어가 \/퀘스트 명령으로/);
  const aiPayload=JSON.stringify({
    gm:'두 사람은 밀 다리 아래 수문을 살피기로 뜻을 모았다.',
    questUpdates:[{
      action:'accept',questId:null,name:'밀 다리 수문 점검',
      objective:'밀 다리 아래 부서진 수문을 찾아 상태를 점검한다.',
      issuer:'사현서',description:'사현서와 함께 밀 다리 아래 수문을 점검하는 의뢰.',
      steps:['밀 다리 아래 수문 확인','점검 결과 정리'],step:null,completed:false,
      coins:15,returnTo:'bellgate',rewardItem:null,
      evidence:'두 사람은 밀 다리 아래 수문을 살피기로 뜻을 모았다.',
    }],
  });
  finishScene(ai,ai.pendingReply.id,{text:aiPayload});
  validateRecord(ai);
  const aiQuest=fieldView(ai).quests.find(q=>q.dynamic && q.name==='밀 다리 수문 점검');
  assert.ok(aiQuest && aiQuest.status==='active');
  assert.equal(aiQuest.rewardAmount,15);

  // 3. AI가 questUpdates를 누락해도 /퀘스트 폴백으로 반드시 실제 퀘스트 등록 (companion 대사 로그 포함)
  const fallback=start();
  fallback.log.push({
    id:'dlg-3',role:'companion',place:fallback.place,turn:fallback.turn,speaker:'사현서',
    text:'지하 저장고에서 이상한 소리가 들린다던데 확인해 볼까?',
  });
  send(fallback,'/퀘스트',true);
  const emptyPayload=JSON.stringify({
    gm:'사현서는 고개를 끄덕이며 등불을 챙겼다.',
    questUpdates:[],
  });
  finishScene(fallback,fallback.pendingReply.id,{text:emptyPayload});
  validateRecord(fallback);
  const fbQuests=fieldView(fallback).quests.filter(q=>q.dynamic && q.status==='active');
  assert.equal(fbQuests.length,1);
  assert.match(fbQuests[0].objective,/지하 저장고/);
  assert.equal(fbQuests[0].issuer,'사현서');
});
