import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,travelFromDeclaration} from '../dist/game/reply-turn.js';
import {readRpCommand} from '../dist/game/rp-commands.js';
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
  assert.match(readRpCommand(state,'/이동 돛나루 /이동 노을쇠').error,/한 곳만/);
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
  assert.match(rpCommandHint(state),/돛나루<\/b>로 옮긴다/);
  state.ui.draft='/';
  assert.match(rpCommandHint(state),/\/이동 장소/);
  state.ui.draft='/이동 없는곳';
  assert.match(rpCommandHint(state),/찾지 못했어/);
});
