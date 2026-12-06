import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,travelFromDeclaration} from '../dist/game/reply-turn.js';
import {readRpCommand,readRpCommands,RP_COMMANDS,rpCommandSpans} from '../dist/game/rp-commands.js';
import {buildSceneRequest} from '../dist/game/reply-turn.js';
import {rpCommandBadgesHTML,rpCommandTool,sceneWriter} from '../dist/ui/views.js';
import {formatWorldClock} from '../dist/game/world-clock.js';
import {rpCommandHint} from '../dist/ui/views.js';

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

test('ten commands are offered and each one reads its argument',()=>{
  const state=start();
  assert.deepEqual(RP_COMMANDS.map(row=>row.name),['이동','대기','휴식','숙박','조사','동행','작별','호감도','상태','지시']);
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
  assert.match(readRpCommands(state,'/이동 돛나루 /대기 1시간').error,/하나만/);
  assert.match(readRpCommands(state,'/휴식 /동행 사현서').error,/함께 쓸 수 없어/);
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
  assert.equal((tool.match(/data-act="rp-command-insert"/gu)||[]).length,10);
  assert.match(sceneWriter(state),/class="composer-tools"[\s\S]*data-act="rp-command-menu"[\s\S]*data-composer-badges/);
  const text='*길을 나선다. /이동 돛나루* /대기';
  assert.deepEqual(rpCommandSpans(state,text).map(span=>[text.slice(span.start,span.end),span.bad]),[['/이동 돛나루',false],['/대기',true]]);
  const badges=rpCommandBadgesHTML(state,text);
  assert.match(badges,/<mark class="rp-badge" data-command="이동">\/이동 돛나루<\/mark>/);
  assert.match(badges,/<mark class="rp-badge is-bad" data-command="대기">\/대기<\/mark>/);
  assert.equal(badges.replace(/<[^>]+>/gu,'').replace('\u200b',''),text.replace(/&/gu,'&amp;'));
});
