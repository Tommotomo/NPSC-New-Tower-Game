import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {validStagedFloorRoutes} from '../dist/game/floor-routes.js';
import {validStagedSchedule} from '../dist/game/event-schedules.js';
import {validStagedRecovery} from '../dist/game/recovery.js';
import {cloneStagedBase} from '../dist/game/staged-projection.js';

test('validation isolates mutable fields and appends to a private log without cloning the history',()=>{
  const line=Object.freeze({role:'system',turn:1});
  const state={log:Object.freeze([line]),field:{coins:7},tower:{clearedFloors:[]},
    turnCheckpoints:[{get undo(){throw Error('checkpoint copied');}}],
    pendingReply:{get scene(){throw Error('pending scene copied');}}};
  const next=cloneStagedBase(state);
  assert.ok(!Object.hasOwn(next,'pendingReply')&&!Object.hasOwn(next,'turnCheckpoints'));
  assert.equal(next.log[0],line);
  next.log.push({role:'system',turn:2});
  next.field.coins--;
  next.tower.clearedFloors.push(1);
  assert.equal(state.log.length,1);
  assert.equal(state.field.coins,7);
  assert.deepEqual(state.tower.clearedFloors,[]);
});

function checkReplay(state,discovery,validate) {
  advanceScene(state,{kind:'discover',discovery,expectedTurn:state.turn},true);
  const before=structuredClone(state);
  const input={...state,turnCheckpoints:[{get undo(){throw Error('checkpoint copied');}}]};
  assert.ok(validate(input,state.pendingReply.scene,stageCityEncounter),discovery);
  assert.deepEqual(state,before);
}

test('route, schedule and recovery validators replay real receipts without copying checkpoints or changing the save',()=>{
  const route=createGame({name:'갈림길',sheet:{resources:{hp:100,maxHp:100,mp:30,maxMp:30}}});
  moveTo(route,'tower0');stageCityEncounter(route,'tower0-register');
  moveTo(route,'tower1');stageCityEncounter(route,'tower1-trace');
  checkReplay(route,'tower1-route-bypass',validStagedFloorRoutes);
  const schedule=createGame({name:'교대',sheet:{resources:{hp:10,maxHp:30,mp:10,maxMp:30}}});
  schedule.clock.elapsedMinutes=600;
  checkReplay(schedule,'bellgate-night-hearth',validStagedSchedule);
  const aid=createGame({name:'처치',sheet:{resources:{hp:0,maxHp:20,mp:0,maxMp:10}}});
  moveTo(aid,'tower0');
  checkReplay(aid,'tower0-public-aid',validStagedRecovery);
});

test('ordinary floor checks verify outcomes and isolate newly recorded clears',()=>{
  const state=createGame({name:'일반 경로'});
  const before=structuredClone(state);
  const scene={log:[],tower:structuredClone(state.tower)};
  assert.ok(validStagedFloorRoutes(state,scene));
  scene.tower.routeBook.outcomes[1]={routeId:'combat',turn:state.turn+1,bonus:true};
  assert.equal(validStagedFloorRoutes(state,scene),false);
  scene.tower.clearedFloors.push(1);
  scene.log.push({role:'system',place:'tower1',cityEvent:'tower1-response',combatHit:{hp:0}});
  assert.ok(validStagedFloorRoutes(state,scene));
  scene.tower.routeBook.outcomes[1].bonus=false;
  assert.equal(validStagedFloorRoutes(state,scene),false);
  assert.deepEqual(state,before);
});
