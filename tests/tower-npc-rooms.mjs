import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {travelMinutes} from '../dist/game/world-clock.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {fieldView} from '../dist/game/field-kit.js';
import {inNpcRoom,floorNpc,npcRoomSign} from '../dist/game/tower-npc.js';
import {inSpecialRoom} from '../dist/game/special-rooms.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {sceneStoryBody} from '../dist/ui/views.js';
import {mapPlaces,renderMap} from '../dist/ui/map.js';

function atFloor(floor,{hp=120}={}) {
  const state = createGame({name:'곁공간 검수',sheet:{level:'1',stats:{STR:12,DEX:12,INT:12,VIT:12,WIS:12,LUK:12},
    resources:{hp,maxHp:hp,mp:40,maxMp:40}}});
  const floors = Array.from({length:floor+1},(_,n)=>n);
  state.place = 'tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered = [...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  state.field.coins = 100;
  validateRecord(state);
  return state;
}

function act(state,id) {
  const choice = cityActions(state).find(row => row.id === id);
  assert.ok(choice,'available '+id+' in '+cityActions(state).map(row=>row.id).join(', '));
  assert.ok(!choice.blocked,choice.blocked);
  const minutes = state.clock.elapsedMinutes;
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  validateRecord(state);
  const loaded = restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  const receipt = loaded.log.findLast(line => line.role === 'system');
  return {state:loaded,receipt,minutes:loaded.clock.elapsedMinutes-minutes};
}

const ids = state => cityActions(state).map(row => row.id);

test('entering a tower NPC space isolates the scene from the main path, leaving and re-entering take 10 minutes with no repeat XP',()=>{
  let state = atFloor(25);
  const targetFloor = 25;
  state.tower.regionalNpcStops = state.tower.regionalNpcStops.filter(row => row.floor !== targetFloor);
  state.tower.regionalNpcStops.push({floor:targetFloor,npcId:'NPC02',met:false});
  state.tower.regionalNpcStops.sort((a,b)=>a.floor-b.floor);
  state.tower.clearedFloors = state.tower.clearedFloors.filter(f => f !== targetFloor);
  validateRecord(state);

  // 본길에서는 아직 울바가 곁 공간 안에 있으므로 본길 행동과 찾아가기 배너가 함께 보인다.
  assert.equal(inNpcRoom(state),null);
  assert.ok(!state.scenePeople.includes('울바'));
  assert.ok(ids(state).includes('tower'+targetFloor+'-meet-npc02'));
  assert.ok(ids(state).includes('tower'+targetFloor+'-response'));
  assert.equal(npcRoomSign(state)?.inside,false);
  assert.equal(npcRoomSign(state)?.title,'붉은 장갑이 걸린 천막');

  // 처음 찾아가면 곁 공간 안으로 들어가고, 본길 조우는 숨겨지며 울바의 서비스만 남는다.
  const firstMeet = act(state,'tower'+targetFloor+'-meet-npc02');
  state = firstMeet.state;
  assert.equal(inNpcRoom(state)?.id,'NPC02');
  assert.ok(state.scenePeople.includes('울바'));
  assert.ok(!ids(state).includes('tower'+targetFloor+'-response'),'본길 행동은 곁 공간 안에서 숨겨진다');
  assert.ok(ids(state).includes('tower'+targetFloor+'-npc-leave'));
  assert.ok(ids(state).some(id => id.includes('-NPC02-rest')));
  assert.equal(floorSceneContext(state).boss,null);
  assert.equal(floorSceneContext(state).npcRoom?.name,'울바의 대피소');

  // 본길로 돌아가면 10분이 흐르고 울바가 현장 인물에서 빠지며 본길 조우가 되돌아온다.
  const xpBeforeLeave = earnedXp(state);
  const left = act(state,'tower'+targetFloor+'-npc-leave');
  state = left.state;
  assert.equal(left.minutes,10);
  assert.equal(inNpcRoom(state),null);
  assert.ok(!state.scenePeople.includes('울바'));
  assert.ok(ids(state).includes('tower'+targetFloor+'-response'));
  assert.ok(ids(state).includes('tower'+targetFloor+'-npc-enter'));
  assert.equal(earnedXp(state),xpBeforeLeave);

  // 다시 들어가면 10분이 흐르고 반복 XP는 없으며 턴 되돌리기도 공간을 복원한다.
  const entered = act(state,'tower'+targetFloor+'-npc-enter');
  state = entered.state;
  assert.equal(entered.minutes,10);
  assert.equal(inNpcRoom(state)?.id,'NPC02');
  assert.ok(state.scenePeople.includes('울바'));
  assert.equal(earnedXp(state),xpBeforeLeave);

  rewindToBeforeTurn(state,turnRewindTarget(state,state.turn));
  validateRecord(state);
  assert.equal(inNpcRoom(state),null);

  // 다른 층으로 이동하면 곁 공간에서 자동으로 나온다.
  state = act(state,'tower'+targetFloor+'-npc-enter').state;
  assert.equal(inNpcRoom(state)?.id,'NPC02');
  moveTo(state,'tower'+(targetFloor-1));
  assert.equal(state.tower.inNpcRoom,undefined);
  validateRecord(state);
});

test('a floor with both a special room and a tower NPC keeps both spaces cleanly separated in UI, actions, and map',()=>{
  let state = atFloor(55);
  state.tower.specialRooms = [{floor:55,type:'spring',zoneId:'Z06',found:true}];
  state.tower.regionalNpcStops = state.tower.regionalNpcStops.filter(row => row.floor !== 55);
  state.tower.regionalNpcStops.push({floor:55,npcId:'NPC01',met:false});
  state.tower.regionalNpcStops.sort((a,b)=>a.floor-b.floor);
  validateRecord(state);

  const htmlMain = sceneStoryBody(state,null);
  assert.match(htmlMain,/npc-room-stop/u);
  assert.match(htmlMain,/55층 곁문/u);
  assert.equal(htmlMain.match(/data-id="tower55-meet-mago"/gu).length,1,'enter button is not duplicated in action pad');
  assert.equal(htmlMain.match(/data-id="tower55-room-enter"/gu).length,1,'side door button is not duplicated in action pad');
  assert.equal(fieldView(state).mago,null,'Mago shop stays closed on the main path');

  // 마고의 짐수레에 들어가면 거래 버튼과 돌아가기 버튼이 뜨고 곁문 표지는 숨는다.
  state = act(state,'tower55-meet-mago').state;
  assert.equal(inNpcRoom(state)?.id,'NPC01');
  assert.ok(fieldView(state).mago,'Mago shop opens inside the cart');
  const htmlInsideNpc = sceneStoryBody(state,null);
  assert.match(htmlInsideNpc,/55층 곁 공간 안 · 방랑 상인/u);
  assert.match(htmlInsideNpc,/data-mago-shop/u);
  assert.match(htmlInsideNpc,/data-id="tower55-npc-leave"/u);
  assert.doesNotMatch(htmlInsideNpc,/55층 곁문/u);

  // 나와서 곁방에 들어가면 주민 자리 표지는 숨고 곁방 안 표지만 뜬다.
  state = act(state,'tower55-npc-leave').state;
  assert.equal(fieldView(state).mago,null,'leaving Mago cart closes the shop');
  state = act(state,'tower55-room-enter').state;
  assert.equal(inSpecialRoom(state)?.floor,55);
  const htmlInsideRoom = sceneStoryBody(state,null);
  assert.match(htmlInsideRoom,/55층 곁방 안/u);
  assert.doesNotMatch(htmlInsideRoom,/npc-room-stop/u);

  // 지도에는 곁방과 주민 자리 곁가지 칸이 나란히 표시된다.
  const mapHtml = renderMap({places:mapPlaces(state,state.place),current:state.place,visited:state.visited,selected:'tower55',view:'map',zoom:1,state,npcRoomPick:true});
  assert.match(mapHtml,/floor-map__side-room is-right is-known/u);
  assert.match(mapHtml,/floor-map__npc-room is-right is-known is-picked is-stacked/u);
  assert.match(mapHtml,/floor-map__key-npc/u);
  const listHtml = renderMap({places:mapPlaces(state,state.place),current:state.place,visited:state.visited,selected:'tower55',view:'list',zoom:1,state});
  assert.match(listHtml,/곁방 샘 · 자리 마고/u);
});

test('active combat blocks entering an NPC space, and direct map travel enters visited NPC spaces (+10m) while handling 99F closure',()=>{
  let state = atFloor(99);
  const magoFloor = state.tower.npcPlacements.find(row => row.npcId === 'NPC01').floor;

  // 아직 들르지 않은 주민 자리는 지도에서 바로 이동할 수 없다.
  assert.throws(()=>advanceScene(structuredClone(state),{kind:'move',place:'tower'+magoFloor,npcRoom:true,expectedTurn:state.turn},true),/한 번 들러 본 주민 자리/u);

  // 1층~magoFloor에 가서 먼저 마고를 만난다.
  moveTo(state,'tower'+magoFloor);
  state = act(state,'tower'+magoFloor+'-meet-mago').state;
  moveTo(state,'tower'+(magoFloor+2));

  // 다른 층에서 지도 바로 이동으로 마고의 짐수레에 곧장 들어간다 (+10분, 시계 재계산 일치).
  const beforeMinutes = state.clock.elapsedMinutes;
  const from = state.place;
  advanceScene(state,{kind:'move',place:'tower'+magoFloor,npcRoom:true,expectedTurn:state.turn},true);
  validateRecord(state);
  const loaded = restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  const rebuilt = restoreRecord(structuredClone(loaded));
  assert.equal(rebuilt.clock.elapsedMinutes,loaded.clock.elapsedMinutes);
  const route = loaded.log.findLast(line => line.travelRoute)?.travelRoute;
  assert.equal(loaded.clock.elapsedMinutes - beforeMinutes,travelMinutes(from,'tower'+magoFloor,route)+10);
  assert.equal(inNpcRoom(loaded)?.id,'NPC01');
  assert.ok(loaded.scenePeople.includes('마고'));
  assert.ok(fieldView(loaded).mago);

  // 교전 중에는 곁 공간에 들어갈 수 없고, 롤플레잉 창에 곁방·곁 자리 안내 영역도 뜨지 않는다.
  let fighting = atFloor(55);
  fighting.tower.clearedFloors = fighting.tower.clearedFloors.filter(f => f !== 55);
  fighting.tower.specialRooms = [{floor:55,type:'spring',found:false,usedDay:null}];
  fighting.tower.regionalNpcStops = fighting.tower.regionalNpcStops.filter(row => row.floor !== 55);
  fighting.tower.regionalNpcStops.push({floor:55,npcId:'NPC05',met:true});
  fighting.tower.enemyHp[55] = 10;
  const blockedEnter = cityActions(fighting).find(row => row.id === 'tower55-npc-enter');
  assert.match(blockedEnter?.blocked || '',/교전 중/u);
  const fightingHtml = sceneStoryBody(fighting,null);
  assert.doesNotMatch(fightingHtml,/side-door-stop|npc-room-stop|55층 곁문|핀의 작업대/u);
  assert.doesNotMatch(fightingHtml,/data-id="tower55-(?:room-enter|npc-enter)"/u);
  fighting.ui.rpFocus = true;
  assert.doesNotMatch(sceneStoryBody(fighting,null),/side-door-stop|npc-room-stop/u);
  fighting.ui.rpFocus = false;
  fighting.tower.clearedFloors.push(55);
  const afterFightHtml = sceneStoryBody(fighting,null);
  assert.match(afterFightHtml,/55층 곁문/u);
  assert.match(afterFightHtml,/npc-room-stop/u);

  // 99층 식당 ‘두 수저’는 짝수 방문 때 솥을 걸지 않아 지도 바로 이동 시 본길에 머문다.
  let kitchen = atFloor(98);
  kitchen.tower.clearedFloors.push(98);
  advanceScene(kitchen,{kind:'move',place:'tower99',expectedTurn:kitchen.turn},false);
  kitchen = act(kitchen,'tower99-meet-npc03').state;
  advanceScene(kitchen,{kind:'move',place:'tower98',expectedTurn:kitchen.turn},false);
  const before99 = kitchen.clock.elapsedMinutes;
  advanceScene(kitchen,{kind:'move',place:'tower99',npcRoom:true,expectedTurn:kitchen.turn},false);
  validateRecord(kitchen);
  assert.equal(inNpcRoom(kitchen),null,'짝수 방문에는 문이 닫혀 본길에 선다');
  assert.equal(kitchen.clock.elapsedMinutes - before99,travelMinutes('tower98','tower99',[]),'닫혀 있으면 10분을 더하지 않는다');
  assert.match(kitchen.log.at(-1).text,/문이 닫혀 있다/u);
});
