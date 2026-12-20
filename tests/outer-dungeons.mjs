import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {combatEngaged} from '../dist/game/combat-rules.js';
import {combatRoundView} from '../dist/game/combat-round.js';
import {activeCombatTarget,combatRecoveryActionId,combatVictoryBonus,environmentalCombatModifiers,outerOpponent} from '../dist/game/expedition-combat.js';
import {floorClearCoins,floorClearXp} from '../dist/game/expedition.js';
import {enhanceEquipment,enhanceOptionsForItem} from '../dist/game/equipment-enhance.js';
import {townStanding} from '../dist/game/town-standing.js';
import {changePlayResource} from '../dist/game/play-resources.js';
import {cityActions,strollSources} from '../dist/game/city-exploration.js';
import {townShops} from '../dist/game/city-markets.js';
import {dungeonEntryStatus,leafSide,predatorRoute} from '../dist/game/outer-dungeon-rules.js';
import {placeById} from '../dist/game/data.js';
import {earnedXp,getCharacterLevel} from '../dist/game/character-progression.js';
import {adventureDay,recordedTurnMinutes,worldTime} from '../dist/game/world-clock.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {districtGoId,districtLeaveId,inDistrict} from '../dist/game/districts.js';
import {fieldQuestView,fieldView,findFixedItem,performFieldAction} from '../dist/game/field-kit.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {monsterManaStoneDrop} from '../dist/game/mana-stone-loot.js';
import {OD1_ITEMS,OUTER_DUNGEONS,outerDungeonById} from '../dist/game/outer-dungeon-data.js';
import {OUTER_DUNGEON_LOOK_XP,bossHpRatio,bossSettled,dungeonRecord,endReached,lookedRooms,outerDungeonChronicle,outerDungeonWelcome,reachedRooms,validOuterDungeons} from '../dist/game/outer-dungeon-state.js';
import {
  insideOuterDungeon,isOuterDungeonActionId,outerDungeonAtGate,outerDungeonBaseFloor,outerDungeonGateView,outerDungeonTide,outerDungeonView,
} from '../dist/game/outer-dungeons.js';

import {readFileSync} from 'node:fs';
import {getComposerChoices} from '../dist/game/choices.js';
import {journalView,sceneView} from '../dist/ui/views.js';
import {outerDungeonDock,outerDungeonGateButton,outerDungeonMapPanel,outerDungeonPoster,outerDungeonStrip} from '../dist/ui/outer-dungeon.js';
import {sceneIcons} from '../dist/ui/scene/icons.mjs';

const D1=outerDungeonById.get('d1');
const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const act=(s,id)=>step(s,{kind:'discover',discovery:id});
const ids=s=>cityActions(s).map(action=>action.id);
const action=(s,id)=>cityActions(s).find(row=>row.id===id);
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const receipt=s=>s.log.findLast(line=>line.role==='system' && line.odRoom);

function route(from,to) {
  const previous=new Map([[from,null]]);
  const queue=[from];
  for (const here of queue) {
    if (here===to) break;
    for (const next of placeById[here].exits) {
      if (previous.has(next) || Number.isInteger(placeById[next].towerFloor) && placeById[next].towerFloor>0) continue;
      previous.set(next,here); queue.push(next);
    }
  }
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  return path.slice(1);
}
const travel=(s,to)=>{ for (const place of route(s.place,to)) step(s,{kind:'move',place}); };
// 시각을 그날의 원하는 분으로 맞춘다(썰물 · 밀물을 고르기 위해).
function setMinute(s,minute) {
  const day=24*60;
  for (let i=0;i<day;i++) {
    const tide=outerDungeonTide(s,D1);
    const now=(s.clock.elapsedMinutes+8*60)%day;
    if (now===minute) return tide;
    s.clock.elapsedMinutes++;
  }
  throw Error('minute not reached');
}
const FLOOD=14*60, EBB=10*60;

// 숨방 회랑까지 걸어가 「빈 공기주머니」를 마친다.
function atGate(name='잠녀손') {
  const s=createGame({name});
  travel(s,'sumbi');
  act(s,districtGoId('sumbi.airhalls'));
  return s;
}
function ready(name) {
  const s=atGate(name);
  act(s,'empty-bags');
  return s;
}
function inside(name,minute=FLOOD) {
  const s=ready(name);
  setMinute(s,minute);
  act(s,'od-d1-enter');
  return s;
}

const runOf=(s,d)=>dungeonRecord(s,d.id);
const dungeonAct=(s,d,verb)=>act(s,'od-'+d.id+'-'+verb);
const dungeonAction=(s,d,verb)=>action(s,'od-'+d.id+'-'+verb);
const gateHour={d2:10*60,d3:10*60,d4:10*60,d5:20*60};

function mainlandGate(id) {
  const d=outerDungeonById.get(id);
  const s=createGame({name:d.code+' 검증'});
  travel(s,d.town);
  setMinute(s,gateHour[id]);
  if (id==='d3') {
    act(s,districtGoId('cloudanchor.village'));
    act(s,'waist-knot');
  }
  if (id==='d4') {
    act(s,districtGoId('charwood.ribbonwood'));
    act(s,d.needs.event);
  }
  act(s,districtGoId(d.gate));
  while (dungeonEntryStatus(s,d).blocked) s.clock.elapsedMinutes+=1440;
  if (id!=='d4') {
    assert.equal(outerDungeonGateView(s).need.done,false);
    assert.ok(dungeonAction(s,d,'enter').blocked);
    act(s,d.needs.event);
  }
  return {s,d};
}

function dispatchStaged(s,d,verb) {
  step(s,{kind:'discover',discovery:'od-'+d.id+'-'+verb},true);
  const pending=restore(s);
  finishScene(pending,pending.pendingReply.id);
  return pending;
}

function verifyDungeonEnd(s,d) {
  assert.equal(insideOuterDungeon(s).room.kind,'end');
  assert.equal(endReached(s,d.id),true);
  assert.equal(outerDungeonChronicle(s).filter(row=>row.id===d.id).length,1);
  assert.ok(s.items[d.boss.loot.id]>0);
  assert.match(outerDungeonStrip(s),/연대기에 한 줄/);
  assert.deepEqual(outerDungeonView(s).end.deeds,[d.deeds.boss,d.deeds.end]);
  const outside=dispatchStaged(s,d,'leave');
  assert.equal(insideOuterDungeon(outside),null);
  assert.equal(outside.items[d.end.keepsake.id],1);
  assert.equal(findFixedItem(d.end.keepsake.id).bound,true);
  validateRecord(outside);
  return outside;
}

test('D2 heat, dry fork, boss response, rewards and the seven-day water price',()=>{
  const {s,d}=mainlandGate('d2');
  const waterPrice=state=>townShops(state).flatMap(shop=>shop.items).find(item=>item.id==='item.town.pure-water').price;
  assert.equal(waterPrice(s),3);
  for (const verb of ['enter','go-1','go-2','go-3-dry','look','gather']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,2);
  assert.equal(s.items['item.od2.dry-clay'],2);
  assert.equal(dungeonAction(s,d,'observe-lizard'),undefined);
  for (const verb of ['go-4','cool','look','take-loot','go-5','observe-mole','answer-mole','go-6']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,3);
  const outside=verifyDungeonEnd(s,d);
  assert.equal(outside.items['item.od2.rope-ring'],1);
  assert.equal(waterPrice(outside),2);
  assert.match(outerDungeonWelcome(outside,'sunveil.shademarket'),/값을 낮춰/);
  outside.clock.elapsedMinutes+=6*1440;
  assert.equal(waterPrice(outside),2);
  outside.clock.elapsedMinutes+=1440;
  assert.equal(waterPrice(outside),3);
  assert.equal(outerDungeonWelcome(outside,'sunveil.shademarket'),'');
  setMinute(outside,21*60);
  for (const verb of ['enter','go-1','go-2','go-3-water']) dungeonAct(outside,d,verb);
  assert.equal(runOf(outside,d).rule,0);
  assert.ok(dungeonAction(outside,d,'observe-lizard'));
  assert.equal(dungeonAction(outside,d,'gather'),undefined);
  setMinute(outside,10*60);
  runOf(outside,d).rule=5;
  const before=outside.clock.elapsedMinutes;
  dungeonAct(outside,d,'go-2');
  assert.equal(runOf(outside,d).room,0);
  assert.equal(runOf(outside,d).rule,0);
  assert.equal(outside.clock.elapsedMinutes-before,40);
});

test('D3 chains push back a hit without a knot, withdraw at the bell, and resolve the delay',()=>{
  const {s,d}=mainlandGate('d3');
  assert.match(outerDungeonGateView(s).status,/18:15/);
  dungeonAct(s,d,'enter');
  const start=s.clock.elapsedMinutes;
  dungeonAct(s,d,'go-1-loose');
  assert.equal(s.clock.elapsedMinutes-start,5);
  assert.equal(runOf(s,d).rule,6);
  dungeonAct(s,d,'observe-crow');
  dungeonAct(s,d,'fight-crow');
  const incoming=cityActions(s).find(row=>!row.blocked && row.combatRound?.strikes.some(strike=>strike.damage>0));
  assert.ok(incoming,'combat has a round that deals damage to an unsecured climber');
  act(s,incoming.id);
  assert.equal(runOf(s,d).room,0);
  assert.equal(runOf(s,d).combat,undefined);
  assert.equal(receipt(s).odRoom.act,'pushback');
  runOf(s,d).rule=0;
  assert.match(dungeonAction(s,d,'go-1-loose').blocked,/허리끈을 새로/);
  setMinute(s,18*60+10);
  step(s,{kind:'act',text:'/대기 10분'},true);
  assert.ok(s.pendingReply);
  const afterBell=restore(s);
  finishScene(afterBell,afterBell.pendingReply.id);
  assert.equal(insideOuterDungeon(afterBell),null);
  assert.equal(afterBell.log.findLast(row=>row.odTimeExit)?.odTimeExit.reason,'bell');
  assert.match(outerDungeonGateView(afterBell).blocked,/줄 회합/);

  setMinute(afterBell,10*60);
  for (const verb of ['enter','go-1-tie','go-2-tie','wind-rope','look','take-loot','go-3-loose','go-4-above-tie','observe-wind','answer-wind','go-5-loose','observe-hawk','answer-hawk','go-6-tie']) {
    dungeonAct(afterBell,d,verb);
  }
  assert.equal(runOf(afterBell,d).rule,2);
  const outside=verifyDungeonEnd(afterBell,d);
  assert.equal(outside.items['item.od3.gear-tooth'],1);
  assert.match(outerDungeonGateView(outside).status,/18:00/);
  setMinute(outside,18*60+5);
  assert.match(outerDungeonGateView(outside).blocked,/줄 회합/);
});

test('D4 closes one day in five, hides unobserved directions, and withdraws on the third wrong turn',()=>{
  const {s,d}=mainlandGate('d4');
  let closed=0;
  const clock=s.clock.elapsedMinutes;
  for (let day=0;day<5;day++) {
    s.clock.elapsedMinutes=clock+day*1440;
    if (dungeonEntryStatus(s,d).blocked) {
      closed++;
      assert.match(outerDungeonGateView(s).status,/오늘은 금줄 날/);
      assert.match(dungeonAction(s,d,'enter').blocked,/오늘은 금줄 날/);
    }
  }
  assert.equal(closed,1);
  s.clock.elapsedMinutes=clock;
  dungeonAct(s,d,'enter');
  for (let from=0;from<3;from++) {
    const target=from+1;
    const right=leafSide(s,from);
    const wrong=right==='left'?'right':'left';
    const choices=outerDungeonView(s).actions.filter(row=>row.move?.to===target).map(row=>row.move.summary);
    assert.equal(choices.length,2);
    assert.equal(choices[0],choices[1]);
    const before=s.clock.elapsedMinutes;
    dungeonAct(s,d,'go-'+target+'-'+wrong);
    assert.equal(s.clock.elapsedMinutes-before,from===2?70:40);
  }
  assert.equal(runOf(s,d).room,0);
  assert.equal(runOf(s,d).rule,0);
  for (let from=0;from<6;from++) {
    dungeonAct(s,d,'look');
    assert.match(outerDungeonStrip(s),/누운 잎 · (왼쪽|오른쪽)/);
    if (from===4) dungeonAct(s,d,'take-loot');
    if (from===5) {
      dungeonAct(s,d,'observe-old-boar');
      dungeonAct(s,d,'answer-old-boar');
    }
    dungeonAct(s,d,'go-'+(from+1)+'-'+leafSide(s,from));
  }
  assert.equal(runOf(s,d).rule,0);
  const home=verifyDungeonEnd(s,d);
  assert.equal(home.items['item.od4.old-charcoal'],1);
  assert.match(outerDungeonWelcome(home,d.gate),/숯장이.*누운 잎/);
  assert.ok(home.log.some(line=>line.role==='gm' && line.text.includes('금줄 매듭을 다시 고쳐 맨다')));
  act(home,districtLeaveId(d.town));
  act(home,districtGoId(d.gate));
  assert.ok(floorSceneContext(home).beat.includes(d.hospitality.welcome));
});

test('D5 observes the medicinal root and keeps it through lantern retreat and dawn',()=>{
  const {s,d}=mainlandGate('d5');
  setMinute(s,11*60);
  assert.match(dungeonAction(s,d,'enter').blocked,/밤/);
  setMinute(s,20*60);
  for (const verb of ['enter','go-1','go-2','look']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,4);
  assert.match(dungeonAction(s,d,'gather').blocked,/덩굴을 관찰/);
  for (const verb of ['observe-vine','gather','fight-vine']) dungeonAct(s,d,verb);
  assert.match(outerDungeonDock(s),/data-id="od-d5-light-lantern"/);
  dungeonAct(s,d,'light-lantern');
  assert.equal(runOf(s,d).combat,undefined);
  assert.equal(runOf(s,d).room,0);
  assert.equal(s.items['item.od5.one-root'],1);
  for (const verb of ['wait-dark','wait-dark','wait-dark','go-1','go-2','go-3','go-4','go-5','wait-dark','observe-softshell']) dungeonAct(s,d,verb);
  assert.match(dungeonAction(s,d,'answer-softshell').blocked,/길빛 4/);
  dungeonAct(s,d,'wait-dark');
  dungeonAct(s,d,'answer-softshell');
  setMinute(s,4*60+55);
  const dawn=dispatchStaged(s,d,'go-6');
  assert.equal(insideOuterDungeon(dawn),null);
  assert.equal(dawn.log.findLast(row=>row.odTimeExit)?.odTimeExit.reason,'dawn');
  assert.equal(endReached(dawn,d.id),false);
  assert.equal(outerDungeonWelcome(dawn,d.gate),'');
  assert.equal(dawn.items['item.od5.one-root'],1);
  assert.equal(dawn.items[d.boss.loot.id],1);
  setMinute(dawn,20*60);
  for (const verb of ['enter','go-1','go-2','go-3','go-4','go-5','wait-dark','go-6']) dungeonAct(dawn,d,verb);
  assert.ok(outerDungeonView(dawn).end.loot.some(item=>item.name==='한 뿌리 약초'));
  const beforeDawn=restore(dawn);
  setMinute(beforeDawn,4*60+55);
  const morning=dispatchStaged(beforeDawn,d,'look');
  assert.equal(insideOuterDungeon(morning),null);
  assert.equal(morning.items[d.end.keepsake.id],1);
  assert.match(outerDungeonWelcome(morning,d.gate),/사공.*등불 덮개/);
  const home=verifyDungeonEnd(dawn,d);
  assert.ok(home.log.some(line=>line.role==='gm' && line.text.includes('반딧불 이야기를 아이에게')));
  act(home,districtLeaveId(d.town));
  act(home,districtGoId(d.gate));
  assert.ok(floorSceneContext(home).beat.includes(d.hospitality.welcome));
});

function overseasGate(id) {
  const d=outerDungeonById.get(id);
  const s=createGame({name:d.code+' 검증'});
  s.field.coins=100;
  const [port,voyage]=id.startsWith('m') ? ['sunveil','voyage:v.sunveil-tarkan:tarkan']
    : id.startsWith('a') ? ['glimmercove','voyage:v.glimmer-vetria:vetria']
    : ['sumbi','voyage:v.sumbi-blancfort:blancfort'];
  travel(s,port);
  act(s,voyage);
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  assert.equal(outerDungeonGateView(s).need.done,false);
  assert.ok(dungeonAction(s,d,'enter').blocked);
  act(s,d.needs.event);
  return {s,d};
}

test('V1 entry changes combat and adds one response, and three archive decisions persist independently',()=>{
  const {s,d}=overseasGate('v1');
  assert.deepEqual(outerDungeonGateView(s).entryChoices.map(row=>row.id),['od-v1-enter','od-v1-enter-sharp']);
  for (const verb of ['enter-sharp','go-1','observe-rat']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,0);
  assert.equal(dungeonAction(s,d,'answer-rat-hung'),undefined);
  dungeonAct(s,d,'fight-rat');
  assert.equal(environmentalCombatModifiers(s).damageScale,1);
  dungeonAct(s,d,'rat-combat-retreat');
  dungeonAct(s,d,'leave');
  assert.match(outerDungeonWelcome(s,d.gate),/찻잔은 꺼내지 않는다/);
  for (const verb of ['enter','go-1','fight-rat']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,1);
  assert.equal(environmentalCombatModifiers(s).damageScale,0.8);
  assert.match(outerDungeonStrip(s),/참나무에 무기를 맡김/);
  dungeonAct(s,d,'rat-combat-retreat');
  for (const verb of ['go-1','answer-rat-hung','go-2','go-3-supply','look','gather','go-4',
    'go-5','observe-keyward','answer-keyward-hung','go-6']) dungeonAct(s,d,verb);
  assert.match(dungeonAction(s,d,'leave').blocked,/상자 앞에서/);
  assert.match(outerDungeonDock(s),/기록 상자에서 할 일/);
  for (const choice of d.end.choices) {
    const branch=dispatchStaged(restore(s),d,'choose-'+choice.id);
    assert.equal(branch.log.findLast(row=>row.odDecision)?.odDecision.id,choice.id);
    assert.ok(outerDungeonChronicle(branch).find(row=>row.id===d.id).text.includes(choice.chronicle));
    assert.ok(d.end.choices.every(other=>!dungeonAction(branch,d,'choose-'+other.id)));
    const outside=verifyDungeonEnd(branch,d);
    assert.match(outerDungeonWelcome(outside,d.gate),/따뜻한 차/);
    assert.ok(outside.log.some(row=>row.role==='gm' && row.text.includes(choice.returnText)));
  }
});

test('V2 opens with the noon bell, saves boss HP and equipment through timed withdrawal, and issues one report',()=>{
  const {s,d}=overseasGate('v2');
  setMinute(s,11*60+59);
  assert.match(dungeonAction(s,d,'enter').blocked,/18시 저녁 종/);
  setMinute(s,12*60);
  assert.ok(!dungeonAction(s,d,'enter').blocked);
  for (const verb of ['enter','go-1','go-2','go-3-gauge','look','take-loot','go-4','go-5','observe-eel','fight-eel']) dungeonAct(s,d,verb);
  assert.match(outerDungeonStrip(s),/저녁 종 18:00/);
  setMinute(s,17*60+55);
  const outside=dispatchStaged(s,d,'boss-attack-melee');
  assert.equal(insideOuterDungeon(outside),null);
  assert.equal(outside.items['item.ov2.chalk'],1);
  assert.equal(outside.log.findLast(row=>row.odTimeExit)?.odTimeExit.reason,'waterclock');
  assert.ok(bossHpRatio(outside,d.id)>0 && bossHpRatio(outside,d.id)<1);
  assert.match(dungeonAction(outside,d,'enter').blocked,/정오 종/);
  setMinute(outside,12*60);
  for (const verb of ['enter','go-1','go-2','go-3-stone','go-4','go-5','answer-eel','go-6']) dungeonAct(outside,d,verb);
  const returned=verifyDungeonEnd(outside,d);
  assert.equal(returned.items['item.ov2.pier-report'],1);
  assert.match(outerDungeonWelcome(returned,d.gate),/다음 회의/);
});

test('A1 steam hides room evidence until a line is rigged, and the vent yields a temperature record',()=>{
  let {s,d}=overseasGate('a1');
  for (const verb of ['enter','go-1','look','take-loot','go-2']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,1);
  assert.match(outerDungeonStrip(s),/김에 가림/);
  const xp=earnedXp(s);
  s=dispatchStaged(s,d,'look-obscured');
  assert.equal(earnedXp(s),xp);
  assert.equal(lookedRooms(s,d.id).has(2),false);
  assert.equal(receipt(s).odRoom.act,'look-obscured');
  assert.ok(!dungeonAction(s,d,'look'));
  s=dispatchStaged(s,d,'rig-line');
  assert.equal(runOf(s,d).rule,0);
  assert.equal(runOf(s,d).anchors[2],true);
  assert.match(outerDungeonStrip(s),/안내줄 설치/);
  dungeonAct(s,d,'look');
  assert.equal(earnedXp(s)-xp,OUTER_DUNGEON_LOOK_XP);
  for (const verb of ['go-3-waterline','rig-line','look','gather','go-4','go-3']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,1,'the rigged return path no longer adds steam');
  assert.equal(s.items['item.oa1.vent-pumice'],1);
  for (const verb of ['go-4','go-5','observe-salamander']) dungeonAct(s,d,verb);
  assert.match(dungeonAction(s,d,'answer-salamander').blocked,/줄부터/);
  const combat=restore(s);
  dungeonAct(combat,d,'fight-salamander');
  assert.equal(activeCombatTarget(combat).site,'a1.boss');
  assert.equal(runOf(dispatchStaged(combat,d,'boss-combat-retreat'),d).room,0);
  for (const verb of ['rig-line','answer-salamander','go-6']) dungeonAct(s,d,verb);
  const finished=verifyDungeonEnd(s,d);
  assert.equal(finished.items['item.oa1.linen-hook'],1);
  assert.match(outerDungeonWelcome(finished,d.gate),/수온표/);
  for (const verb of ['enter','go-1']) dungeonAct(finished,d,verb);
  assert.equal(runOf(finished,d).anchors,undefined);
  for (let i=0;i<5;i++) {
    dungeonAct(finished,d,'go-2');
    dungeonAct(finished,d,'go-1');
  }
  const before=finished.clock.elapsedMinutes;
  dungeonAct(finished,d,'go-2');
  assert.equal(finished.clock.elapsedMinutes-before,40);
  assert.equal(runOf(finished,d).room,0);
  assert.equal(runOf(finished,d).rule,0);
  assert.equal(finished.items['item.oa1.vent-reading'],1);
});

test('A2 red flag blocks entry, a purchased mask reduces smoke, and no glaze recipe is recovered',()=>{
  const {s,d}=overseasGate('a2');
  setMinute(s,13*60);
  assert.match(dungeonAction(s,d,'enter').blocked,/붉은 깃발/);
  assert.match(outerDungeonGateView(s).status,/붉은 깃발/);
  setMinute(s,17*60);
  assert.ok(!dungeonAction(s,d,'enter').blocked);
  setMinute(s,12*60+45);
  const protectedSave=restore(s);
  const stock=fieldView(protectedSave);
  const mask='item.town.sulfur-mask';
  assert.ok(townShops(protectedSave).some(shop=>shop.items.some(item=>item.id===mask)));
  performFieldAction(protectedSave,{type:'town-buy',id:mask,shopId:'general',shopPlace:d.town,
    tradeDay:stock.tradeDay,expectedRevision:protectedSave.field.revision});
  for (const state of [s,protectedSave]) for (const verb of ['enter','go-1']) dungeonAct(state,d,verb);
  assert.match(outerDungeonStrip(protectedSave),/유황 마스크 지님/);
  assert.equal(runOf(s,d).rule,2,'the move ends during the inward wind');
  assert.equal(runOf(protectedSave,d).rule,1);
  for (const verb of ['go-2','go-3-flue','look','gather','go-4']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,5);
  const before=s.clock.elapsedMinutes;
  dungeonAct(s,d,'go-5');
  assert.equal(s.clock.elapsedMinutes-before,40);
  assert.equal(runOf(s,d).room,0);
  assert.equal(s.items['item.oa2.glaze-clay'],1);
  assert.match(dungeonAction(s,d,'go-1').blocked,/붉은 깃발/);
  for (const verb of ['go-2','breathe-on-ledge','go-3-flue','look','gather','go-4','breathe-on-ledge',
    'go-5','observe-ashback','answer-ashback','go-6']) dungeonAct(protectedSave,d,verb);
  const finished=verifyDungeonEnd(protectedSave,d);
  assert.equal(finished.items[mask],1);
  assert.equal(finished.items['item.oa2.glaze-clay'],1);
  assert.match(outerDungeonChronicle(finished).find(row=>row.id===d.id).text,/배합표가 사라진/);
});

test('M1 depletes the flask on each move, refills from the cistern, and uses the market goggles against glare',()=>{
  const {s,d}=overseasGate('m1');
  setMinute(s,10*60);
  const protectedSave=restore(s);
  const stock=fieldView(protectedSave);
  const goggles='item.town.salt-goggles';
  performFieldAction(protectedSave,{type:'town-buy',id:goggles,shopId:'general',shopPlace:d.town,
    tradeDay:stock.tradeDay,expectedRevision:protectedSave.field.revision});
  for (const state of [s,protectedSave]) for (const verb of ['enter','go-1']) dungeonAct(state,d,verb);
  assert.equal(runOf(s,d).rule,5);
  const bareClock=s.clock.elapsedMinutes,protectedClock=protectedSave.clock.elapsedMinutes;
  const bare=dispatchStaged(s,d,'look');
  dungeonAct(protectedSave,d,'look');
  assert.equal(bare.clock.elapsedMinutes-bareClock,30);
  assert.equal(protectedSave.clock.elapsedMinutes-protectedClock,10);
  assert.match(outerDungeonStrip(protectedSave),/색안경 지님/);
  for (const verb of ['go-2','look','take-loot','go-3-breakwater','look','gather','go-4']) dungeonAct(bare,d,verb);
  assert.equal(runOf(bare,d).rule,2);
  const empty=restore(bare);
  for (const verb of ['go-5','observe-saltcrab','answer-saltcrab']) dungeonAct(empty,d,verb);
  assert.equal(runOf(empty,d).rule,1);
  const before=empty.clock.elapsedMinutes;
  dungeonAct(empty,d,'go-6');
  assert.equal(empty.clock.elapsedMinutes-before,40);
  assert.equal(runOf(empty,d).room,0);
  assert.equal(endReached(empty,d.id),false);
  assert.equal(empty.items['item.om1.saltwood'],1);
  assert.match(dungeonAction(empty,d,'go-1').blocked,/물통을 다시/);
  const refilled=dispatchStaged(bare,d,'fill-flask');
  assert.equal(runOf(refilled,d).rule,6);
  for (const verb of ['go-5','observe-saltcrab','answer-saltcrab','go-6']) dungeonAct(refilled,d,verb);
  const finished=verifyDungeonEnd(refilled,d);
  assert.equal(finished.items['item.om1.shell-lime'],1);
  assert.match(outerDungeonChronicle(finished).find(row=>row.id===d.id).text,/수위 표시/);
});

test('M2 blocks only sunlit passages at noon and the cave teahouse waits until the shadow bell',()=>{
  const {s,d}=overseasGate('m2');
  for (const verb of ['enter','go-1','go-2']) dungeonAct(s,d,verb);
  setMinute(s,11*60+55);
  assert.match(dungeonAction(s,d,'go-3-bridge').blocked,/그늘 종/);
  dungeonAct(s,d,'go-3-alcove');
  assert.equal(worldTime(s).hour,12);
  assert.match(dungeonAction(s,d,'go-4').blocked,/그늘 종/);
  dungeonAct(s,d,'go-2');
  const beforeWait=s.clock.elapsedMinutes;
  const waited=dispatchStaged(s,d,'wait-shade');
  assert.equal(waited.clock.elapsedMinutes-beforeWait,105);
  assert.deepEqual([worldTime(waited).hour,worldTime(waited).minute],[14,0]);
  assert.ok(!dungeonAction(waited,d,'wait-shade'));
  assert.ok(!dungeonAction(waited,d,'go-3-bridge').blocked);
  for (const verb of ['go-3-alcove','look','gather','go-4','go-5','observe-scaleward','answer-scaleward','go-6']) dungeonAct(waited,d,verb);
  const finished=verifyDungeonEnd(waited,d);
  assert.equal(finished.items['item.om2.mint-leaf'],1);
  assert.equal(finished.items['item.om2.trade-slip'],1);
});

test('M3 stores the notary position, requires both keys at doors, and sends the recovered key to review',()=>{
  const {s,d}=overseasGate('m3');
  for (const verb of ['enter','go-1','look','take-loot','go-2']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).notaryRoom,2);
  const wide=restore(s);
  const before=wide.clock.elapsedMinutes;
  dungeonAct(wide,d,'go-3-hall');
  assert.equal(wide.clock.elapsedMinutes-before,15);
  assert.equal(runOf(wide,d).notaryRoom,3);
  const separated=dispatchStaged(s,d,'go-3-shelf');
  assert.equal(runOf(separated,d).room,3);
  assert.equal(runOf(separated,d).notaryRoom,2);
  assert.equal(outerDungeonView(separated).rule.now,1);
  assert.match(outerDungeonStrip(separated),/공증인과 떨어짐/);
  for (const verb of ['go-2','go-4']) assert.match(dungeonAction(separated,d,verb).blocked,/공증인의 열쇠/);
  const reunited=dispatchStaged(separated,d,'call-notary');
  assert.equal(runOf(reunited,d).notaryRoom,3);
  assert.equal(outerDungeonView(reunited).rule.now,2);
  assert.ok(!dungeonAction(reunited,d,'call-notary'));
  for (const verb of ['look','gather','go-4','go-5','observe-sealward']) dungeonAct(reunited,d,verb);
  const combat=restore(reunited);
  dungeonAct(combat,d,'fight-sealward');
  const retreated=dispatchStaged(combat,d,'boss-combat-retreat');
  assert.equal(runOf(retreated,d).room,0);
  assert.equal(runOf(retreated,d).notaryRoom,0);
  for (const verb of ['answer-sealward','go-6']) dungeonAct(reunited,d,verb);
  const finished=verifyDungeonEnd(reunited,d);
  assert.equal(runOf(finished,d).notaryRoom,undefined);
  assert.equal(finished.items['item.om3.seal-grain'],1);
  assert.match(outerDungeonChronicle(finished).find(row=>row.id===d.id).text,/지도를?.*공증 심사/);
});

const SARAWA_RING=[
  ['blancfort','v.blancfort-vetria','vetria'],
  ['vetria','v.vetria-tarkan','tarkan'],
  ['kasbar','v.kasbar-bandar','bandar-kaya'],
];

function sailSarawaRing(s,returning=false) {
  for (const [from,id,to] of returning ? SARAWA_RING.toReversed() : SARAWA_RING) {
    travel(s,returning ? to : from);
    act(s,'voyage:'+id+':'+(returning ? from : to));
  }
}

test('R1 takes a Montpetra commission, blocks cut roots and the seasonal room, then reports in Montpetra',()=>{
  const d=outerDungeonById.get('r1');
  const s=createGame({name:'뿌리 신전 검증'},{worldStartMode:'custom',worldStartDate:'2026-10-01'});
  const quest='root-temple-survey';
  const questView=state=>fieldQuestView(state).find(row=>row.id===quest);
  s.field.coins=500;
  travel(s,'sumbi');
  act(s,'voyage:v.sumbi-blancfort:blancfort');
  travel(s,'montpetra');
  assert.ok(!action(s,'root-temple-report'));
  act(s,'root-temple-commission');
  assert.equal(questView(s).status,'active');
  sailSarawaRing(s);
  travel(s,'rumanga');
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  assert.match(dungeonAction(s,d,'enter').blocked,/수호자/);
  act(s,d.needs.event);
  for (const verb of ['enter','go-1','look','take-loot']) dungeonAct(s,d,verb);
  assert.match(dungeonAction(s,d,'go-2').label,/15분/);
  const before=s.clock.elapsedMinutes;
  const cut=dispatchStaged(s,d,'go-2-cut');
  assert.equal(cut.clock.elapsedMinutes-before,5);
  assert.deepEqual(runOf(cut,d).rootCuts,['1:2']);
  assert.equal(runOf(cut,d).rule,1);
  assert.match(dungeonAction(cut,d,'go-1').blocked,/회랑이 기울어/);
  const withdrawn=dispatchStaged(restore(cut),d,'waterfall-retreat');
  assert.equal(withdrawn.clock.elapsedMinutes-cut.clock.elapsedMinutes,30);
  assert.equal(runOf(withdrawn,d).room,0);
  assert.deepEqual(runOf(withdrawn,d).rootCuts,['1:2']);
  assert.equal(withdrawn.items['item.or1.stone-peg'],1);
  dungeonAct(cut,d,'go-3');
  assert.match(dungeonAction(cut,d,'go-5-relief').blocked,/5월 26~31일/);
  const dry=restore(cut);
  while (worldTime(dry).month!==5 || worldTime(dry).dayOfMonth!==26) dry.clock.elapsedMinutes+=1440;
  for (const verb of ['go-5-relief','look','gather']) dungeonAct(dry,d,verb);
  assert.equal(dry.items['item.or1.rinsed-grit'],1);
  dry.clock.elapsedMinutes+=6*1440;
  assert.ok(!dungeonAction(dry,d,'go-3').blocked);
  dungeonAct(cut,d,'go-4-upper');
  dungeonAct(cut,d,'go-6');
  assert.match(dungeonAction(cut,d,'go-5').blocked,/5월 26~31일/);
  for (const verb of ['observe-root-monitor','answer-root-monitor','go-7']) dungeonAct(cut,d,verb);
  const returned=verifyDungeonEnd(cut,d);
  assert.equal(runOf(returned,d).rootCuts,undefined);
  assert.equal(questView(returned).status,'active');
  assert.ok(!action(returned,'root-temple-report'));
  travel(returned,'rumanga');
  travel(returned,'bandar-kaya');
  sailSarawaRing(returned,true);
  travel(returned,'montpetra');
  act(returned,'root-temple-report');
  assert.equal(questView(returned).status,'ready');
  performFieldAction(returned,{type:'claim',id:quest,expectedRevision:returned.field.revision});
  assert.equal(questView(returned).status,'claimed');
  assert.ok(!action(returned,'root-temple-report'));
  assert.equal(returned.items[d.end.keepsake.id],1);
  validateRecord(returned);
});

test('R2 reveals the daily predator trail, closes at dusk during combat and carries rewards home',()=>{
  const d=outerDungeonById.get('r2');
  let s=createGame({name:'루망가 바닥 검증'});
  s.field.coins=100;
  travel(s,'scalemere');
  act(s,'voyage:v.scale-bandar:bandar-kaya');
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  setMinute(s,10*60);
  assert.ok(dungeonAction(s,d,'enter').blocked);
  act(s,d.needs.event);
  setMinute(s,19*60);
  assert.match(dungeonAction(s,d,'enter').blocked,/사다리/);
  setMinute(s,5*60);
  assert.ok(!dungeonAction(s,d,'enter').blocked);
  for (const verb of ['enter','go-1','look','take-loot','go-2']) dungeonAct(s,d,verb);
  const moveNote=(state,key)=>outerDungeonView(state).actions.find(row=>row.verb==='go-3-'+key).move.note;
  assert.equal(outerDungeonView(s).birdWarning,undefined);
  assert.equal(moveNote(s,'stream'),moveNote(s,'wall'));
  const before=s.clock.elapsedMinutes;
  s=dispatchStaged(s,d,'listen-birds');
  assert.equal(s.clock.elapsedMinutes-before,5);
  const route=predatorRoute(s,d);
  const quiet=route.key==='stream' ? 'wall' : 'stream';
  assert.equal(outerDungeonView(s).birdWarning,route.label);
  assert.match(moveNote(s,route.key),/맹수/);
  const risk=restore(s);
  dungeonAct(risk,d,'go-3-'+route.key);
  assert.ok(dungeonAction(risk,d,'observe-shadowcat'));
  dungeonAct(s,d,'go-3-'+quiet);
  assert.ok(!dungeonAction(s,d,'observe-shadowcat'));
  for (const verb of ['go-4','look','gather','go-5','observe-well-boar']) dungeonAct(s,d,verb);
  const fighting=restore(s);
  dungeonAct(fighting,d,'fight-well-boar');
  setMinute(fighting,18*60+55);
  assert.match(outerDungeonView(fighting).rule.valueLabel,/5분 남음/);
  const closed=dispatchStaged(fighting,d,'boss-attack-melee');
  assert.equal(insideOuterDungeon(closed),null);
  assert.equal(closed.log.findLast(row=>row.odTimeExit)?.odTimeExit.reason,'dusk');
  assert.ok(bossHpRatio(closed,d.id)>0 && bossHpRatio(closed,d.id)<1);
  assert.equal(closed.items['item.or2.stone-latch'],1);
  assert.equal(closed.items['item.or2.fallen-palm'],1);
  assert.equal(endReached(closed,d.id),false);
  dungeonAct(s,d,'answer-well-boar');
  const late=restore(s);
  setMinute(late,18*60+55);
  const turnedBack=dispatchStaged(late,d,'go-6');
  assert.equal(insideOuterDungeon(turnedBack),null);
  assert.equal(endReached(turnedBack,d.id),false);
  assert.equal(turnedBack.items[d.boss.loot.id],1);
  dungeonAct(s,d,'go-6');
  const finished=verifyDungeonEnd(s,d);
  assert.match(outerDungeonWelcome(finished,d.gate),/다리 회합/);
});

function nevraGate(id) {
  const d=outerDungeonById.get(id);
  const s=createGame({name:d.code+' 검증'});
  s.field.coins=100;
  travel(s,'scalemere');
  act(s,'voyage:v.scale-kaliska:kaliska');
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  assert.match(dungeonAction(s,d,'enter').blocked,/먼저/);
  act(s,d.needs.event);
  return {s,d};
}

test('N1 keeps bell-thread paths past midnight, treats mana sickness with gear or felt, and withdraws at six',()=>{
  const {s,d}=nevraGate('n1');
  const coat=d.rule.coat;
  const tradeDay=fieldView(s).tradeDay;
  performFieldAction(s,{type:'town-buy',id:coat,shopId:'general',shopPlace:d.town,tradeDay,expectedRevision:s.field.revision});
  assert.equal(outerDungeonGateView(s).coat,true);
  setMinute(s,22*60+30);
  for (const verb of ['enter','go-1','tie-bell-thread','go-2','go-3','look','gather']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,3);

  const exhausted=restore(s);
  dungeonAct(exhausted,d,'go-4');
  const before=exhausted.clock.elapsedMinutes;
  const withdrawn=dispatchStaged(exhausted,d,'go-5');
  assert.equal(runOf(withdrawn,d).room,0);
  assert.equal(runOf(withdrawn,d).rule,0);
  assert.equal(withdrawn.clock.elapsedMinutes-before,40);
  assert.equal(withdrawn.items['item.on1.dry-crystal'],1);

  setMinute(s,23*60+55);
  const rested=dispatchStaged(s,d,'rest-on-felt');
  assert.equal(runOf(rested,d).rule,0);
  assert.equal(worldTime(rested).time,'00:10');
  const rooms=outerDungeonView(rested).rooms;
  assert.ok(rooms[1].thread && !rooms[1].erased);
  assert.ok(rooms[2].erased && rooms[3].erased);
  assert.match(dungeonAction(rested,d,'go-2').label,/25분/);
  const retraced=dispatchStaged(restore(rested),d,'go-2');
  assert.equal(outerDungeonView(retraced).rooms[2].erased,false);
  assert.match(dungeonAction(retraced,d,'go-1').label,/10분/);
  for (const verb of ['go-4','close-lead-coat']) dungeonAct(rested,d,verb);
  assert.equal(runOf(rested,d).rule,0);
  for (const verb of ['go-5','observe-glasscat','answer-glasscat','go-6']) dungeonAct(rested,d,verb);
  const finished=verifyDungeonEnd(rested,d);
  assert.equal(runOf(finished,d).anchors[1],true);
  assert.match(outerDungeonChronicle(finished).find(row=>row.id===d.id).text,/마른 흙/);
});

test('N2 switches sluice and combat actions at midnight without blocking hand winding, and preserves the letter',()=>{
  const {s,d}=nevraGate('n2');
  s.partyMembers=['명의한'];
  s.companion='명의한';
  setMinute(s,10*60);
  for (const verb of ['enter','go-1','look','take-loot','go-2']) dungeonAct(s,d,verb);
  assert.match(dungeonAction(s,d,'go-3').blocked,/태엽/);
  const daylight=dispatchStaged(restore(s),d,'light-clockwork');
  assert.ok(!dungeonAction(daylight,d,'go-3').blocked);
  setMinute(s,0);
  assert.match(dungeonAction(s,d,'light-clockwork').blocked,/보랏빛 통금/);
  assert.throws(()=>dungeonAct(s,d,'light-clockwork'),/보랏빛 통금/);
  const wound=dispatchStaged(s,d,'wind-clockwork');
  assert.equal(wound.clock.elapsedMinutes-s.clock.elapsedMinutes,15);
  assert.ok(!dungeonAction(wound,d,'go-3').blocked);
  for (const verb of ['go-3','look','gather','go-4','wind-clockwork','go-5','observe-return-sorter']) dungeonAct(wound,d,verb);
  const fighting=restore(wound);
  setMinute(fighting,23*60+55);
  dungeonAct(fighting,d,'fight-return-sorter');
  assert.equal(worldTime(fighting).time,'00:00');
  assert.match(dungeonAction(fighting,d,'boss-attack-arcane').blocked,/보랏빛 통금/);
  assert.ok(cityActions(fighting).filter(row=>row.combatSkill).every(row=>/보랏빛 통금/.test(row.blocked)));
  assert.ok(!dungeonAction(fighting,d,'boss-attack-melee').blocked);
  const fought=dispatchStaged(fighting,d,'boss-attack-melee');
  assert.ok(fought.log.findLast(row=>row.combatRound).combatRound.plan.every(row=>['attack','defend'].includes(row.slot)));
  setMinute(fought,5*60);
  assert.ok(!dungeonAction(fought,d,'boss-attack-arcane').blocked);
  for (const verb of ['answer-return-sorter','go-6']) dungeonAct(wound,d,verb);
  const finished=verifyDungeonEnd(wound,d);
  assert.equal(runOf(finished,d).anchors,undefined);
  assert.match(outerDungeonChronicle(finished).find(row=>row.id===d.id).text,/편지는 열지 않았다/);
});

test('S1 reads ice for five minutes, withdraws on thin ice, and closes the commission in Kaliska',()=>{
  const d=outerDungeonById.get('s1');
  const s=createGame({name:'투르나 빙로 검증'});
  const quest='ice-post-survey';
  const questView=state=>fieldQuestView(state).find(row=>row.id===quest);
  s.field.coins=200;
  travel(s,'scalemere');
  act(s,'voyage:v.scale-kaliska:kaliska');
  assert.ok(!action(s,'ice-post-report'));
  act(s,'ice-post-commission');
  assert.equal(questView(s).status,'active');
  act(s,'voyage:v.kaliska-havvik:havvik');
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  assert.match(dungeonAction(s,d,'enter').blocked,/썰매 우편대/);
  act(s,d.needs.event);
  dungeonAct(s,d,'enter');
  for (const verb of ['tap-ice-1','go-1','look','take-loot']) dungeonAct(s,d,verb);
  const before=s.clock.elapsedMinutes;
  const fallen=dispatchStaged(restore(s),d,'go-2');
  assert.equal(fallen.clock.elapsedMinutes-before,40);
  assert.equal(runOf(fallen,d).room,0);
  assert.ok(!reachedRooms(fallen,d.id).has(2));
  assert.equal(fallen.items['item.os1.sled-pin'],1);
  const sounded=dispatchStaged(s,d,'tap-ice-2');
  assert.equal(sounded.clock.elapsedMinutes-before,5);
  assert.match(dungeonAction(sounded,d,'go-2').blocked,/얇은 얼음/);
  const detour=sounded.clock.elapsedMinutes;
  dungeonAct(sounded,d,'go-2-rope');
  assert.equal(sounded.clock.elapsedMinutes-detour,20);
  for (const verb of ['look','gather','go-3','tap-ice-4','go-4-rope','go-5','observe-relay-seal','answer-relay-seal','go-6']) dungeonAct(sounded,d,verb);
  const finished=verifyDungeonEnd(sounded,d);
  assert.equal(questView(finished).status,'active');
  assert.ok(!action(finished,'ice-post-report'));
  travel(finished,'havvik');
  act(finished,'voyage:v.kaliska-havvik:kaliska');
  act(finished,'ice-post-report');
  assert.equal(questView(finished).status,'ready');
  performFieldAction(finished,{type:'claim',id:quest,expectedRevision:finished.field.revision});
  assert.equal(questView(finished).status,'claimed');
  assert.equal(finished.items[d.end.keepsake.id],1);
  validateRecord(finished);
});

test('S2 tide and noise affect the stacks, and either book decision must be reported in Montpetra',()=>{
  const d=outerDungeonById.get('s2');
  const s=createGame({name:'보크홀름 서고 검증'});
  const quest='tide-archive-loan';
  const book=d.end.choices.find(choice=>choice.id==='loan').cargo.id;
  const questView=state=>fieldQuestView(state).find(row=>row.id===quest);
  s.field.coins=300;
  travel(s,'sumbi');
  act(s,'voyage:v.sumbi-blancfort:blancfort');
  travel(s,'montpetra');
  assert.ok(!action(s,'tide-archive-loan-report'));
  act(s,'tide-archive-commission');
  travel(s,'blancfort');
  act(s,'voyage:v.havvik-blancfort:havvik');
  travel(s,d.town);
  act(s,districtGoId(d.gate));
  assert.match(dungeonAction(s,d,'enter').blocked,/보크홀름 사서/);
  act(s,d.needs.event);
  const tradeDay=fieldView(s).tradeDay;
  performFieldAction(s,{type:'town-buy',id:d.rule.cedar,shopId:'general',shopPlace:d.town,tradeDay,expectedRevision:s.field.revision});
  assert.equal(outerDungeonGateView(s).cedar,true);
  setMinute(s,12*60);
  dungeonAct(s,d,'enter');
  const loud=dispatchStaged(restore(s),d,'go-1-loud');
  assert.ok(dungeonAction(loud,d,'observe-stack-mouse'));
  assert.equal(loud.clock.elapsedMinutes-s.clock.elapsedMinutes,5);
  for (const verb of ['go-1','look','take-loot','go-2','go-3']) dungeonAct(s,d,verb);
  assert.ok(!dungeonAction(s,d,'observe-cedar-moth'));
  assert.equal(runOf(s,d).rule,5);
  const flooded=dispatchStaged(restore(s),d,'go-4');
  assert.equal(runOf(flooded,d).room,0);
  assert.equal(runOf(flooded,d).archiveWet,true);
  assert.equal(flooded.items['item.os2.shelf-hook'],1);
  assert.match(dungeonAction(flooded,d,'go-1').blocked,/먼저 말려/);
  const dried=dispatchStaged(flooded,d,'dry-records');
  assert.ok(!runOf(dried,d).archiveWet);
  assert.ok(!dungeonAction(dried,d,'go-1').blocked);
  dungeonAct(s,d,'hang-cedar');
  assert.equal(runOf(s,d).rule,3);
  setMinute(s,8*60);
  for (const verb of ['look','gather','go-4','go-5','observe-shelf-keeper','answer-shelf-keeper','go-6']) dungeonAct(s,d,verb);
  assert.equal(runOf(s,d).rule,3);
  assert.match(dungeonAction(s,d,'leave').blocked,/항해기 답/);
  for (const choice of d.end.choices) {
    const decided=dispatchStaged(restore(s),d,'choose-'+choice.id);
    const finished=verifyDungeonEnd(decided,d);
    const borrowed=choice.id==='loan';
    assert.equal(Boolean(finished.items[book]),borrowed);
    if (borrowed) assert.equal(fieldView(finished).sellOffers.find(item=>item.id===book)?.sellableQuantity ?? 0,0);
    assert.equal(questView(finished).status,'active');
    assert.ok(!action(finished,'tide-archive-'+choice.id+'-report'));
    travel(finished,'havvik');
    act(finished,'voyage:v.havvik-blancfort:blancfort');
    travel(finished,'montpetra');
    const other=borrowed ? 'keep' : 'loan';
    assert.ok(!action(finished,'tide-archive-'+other+'-report'));
    act(finished,'tide-archive-'+choice.id+'-report');
    assert.ok(!finished.items[book]);
    assert.equal(questView(finished).status,'ready');
    performFieldAction(finished,{type:'claim',id:quest,expectedRevision:finished.field.revision});
    assert.equal(questView(finished).status,'claimed');
    assert.equal(finished.items[d.end.keepsake.id],1);
    validateRecord(finished);
  }
});

test('dungeon data: rooms are chained to the end, gathered materials are real items, and the save shape is checked', () => {
  for (const dungeon of OUTER_DUNGEONS) {
    assert.ok(placeById[dungeon.town],dungeon.id);
    assert.equal(dungeon.gate.split('.')[0],dungeon.town);
    assert.ok(dungeon.rooms.length>=6 && dungeon.rooms.length<=9,dungeon.id+' has about seven rooms');
    dungeon.rooms.forEach((room,index)=>{
      assert.equal(room.index,index);
      for (const key of ['name','short','arrive','look']) assert.ok(room[key]?.trim(),dungeon.id+' room '+index+' '+key);
      if (room.gather) assert.equal(findFixedItem(room.gather.id)?.name,room.gather.name);
    });
    assert.equal(dungeon.rooms[0].kind,'gate');
    assert.equal(dungeon.rooms.at(-1).kind,'end');
    assert.equal(dungeon.rooms[dungeon.boss.room].kind,'boss');
    // 어귀에서 끝자리까지 길이 이어진다.
    const reach=new Set([0]);
    for (let i=0;i<dungeon.rooms.length;i++) for (const link of dungeon.links) if (reach.has(link.from)) reach.add(link.to);
    assert.equal(reach.size,dungeon.rooms.length);
    assert.equal(dungeon.foes.length,3);
  }
  assert.ok(validOuterDungeons(undefined));
  assert.ok(validOuterDungeons({version:1}));
  const run={inside:false,room:0,rule:0,max:0,base:0,borrowed:{},debt:{},credit:0,entered:0,gathered:{}};
  assert.ok(validOuterDungeons({version:1,d1:run}));
  assert.ok(!validOuterDungeons({version:2,d1:run}));
  assert.ok(!validOuterDungeons({version:1,zz:run}));
  assert.ok(!validOuterDungeons({version:1,d1:{...run,room:99}}));
  assert.ok(!validOuterDungeons({version:1,d1:{...run,rule:7,max:6}}));
  assert.ok(!validOuterDungeons({version:1,d1:{...run,borrowed:{1:1}}}),'room 1 has no bags');
  assert.ok(!validOuterDungeons({version:1,d1:{...run,borrowed:{2:2},debt:{2:1}}}),'more bags than the room holds');
  assert.ok(!validOuterDungeons({version:1,d1:{...run,gathered:{2:1}}}),'room 2 has nothing to gather');
  assert.ok(!validOuterDungeons({version:1,d1:{...run,inside:true}}),'inside needs a fixed depth');
});

test('the ruin opens from 숨방 회랑 only after the empty bags are filled, and the depth follows the climber level', () => {
  const s=atGate();
  assert.equal(outerDungeonAtGate(s).id,'d1');
  assert.match(action(s,'od-d1-enter').blocked,/빈 주머니부터 채워/);
  assert.throws(()=>act(s,'od-d1-enter'),/빈 주머니부터 채워/);
  let card=outerDungeonGateView(s);
  assert.equal(card.need.done,false);
  assert.equal(card.blocked,D1.needs.reason);
  // 입구 구역 밖에서는 입구 카드도, 내려가는 행동도 없다.
  act(s,districtGoId('sumbi.bulteok'));
  assert.equal(outerDungeonGateView(s),null);
  assert.ok(!ids(s).includes('od-d1-enter'));
  act(s,districtGoId('sumbi.airhalls'));
  // 던전에 드나드는 행동은 둘러보기 묶음에 섞이지 않는다.
  const sources=strollSources(s);
  for (const list of Object.values(sources)) assert.ok(!list.some(row=>isOuterDungeonActionId(row.id)));

  act(s,'empty-bags');
  card=outerDungeonGateView(s);
  assert.equal(card.blocked,'');
  assert.equal(card.need.done,true);
  assert.equal(card.base,Math.max(1,getCharacterLevel(s)-5));
  assert.equal(card.roomCount,7);
  assert.deepEqual(card.perks.map(p=>p.done),[false,false]);
  assert.equal(card.rule.start,6);

  const before=s.clock.elapsedMinutes;
  act(s,'od-d1-enter');
  assert.equal(s.clock.elapsedMinutes-before,D1.moveMinutes);
  const here=insideOuterDungeon(s);
  assert.equal(here.room.index,0);
  assert.deepEqual({rule:here.run.rule,max:here.run.max,entered:here.run.entered},{rule:6,max:6,entered:1});
  assert.equal(here.run.base,outerDungeonBaseFloor(s));
  assert.deepEqual(receipt(s).odRoom,{d:'d1',room:0,act:'enter',base:here.run.base});
  assert.equal(inDistrict(s).id,'sumbi.airhalls');
  assert.equal(outerDungeonGateView(s),null);
  validateRecord(s);
  // 안에서는 그 방의 행동만 보인다. 마을 구역 이동도 둘러보기도 없다.
  assert.ok(ids(s).every(isOuterDungeonActionId),ids(s).join(' '));
  assert.deepEqual(Object.values(strollSources(s)).flat(),[]);
});

test('breath: flooded rooms cost one, air rooms are free only at ebb, and bags give two', () => {
  const s=inside('숨',FLOOD);
  assert.equal(outerDungeonTide(s,D1).ebb,false);
  act(s,'od-d1-go-1');
  assert.equal(dungeonRecord(s,'d1').rule,5);
  // 밀물에는 공기 고인 방으로 옮길 때도 숨이 든다.
  assert.equal(action(s,'od-d1-go-2').label.includes('숨 −1'),true);
  act(s,'od-d1-go-2');
  assert.equal(dungeonRecord(s,'d1').rule,4);
  let view=outerDungeonView(s);
  assert.equal(view.room.bagsLeft,2);
  act(s,'od-d1-borrow');
  assert.equal(dungeonRecord(s,'d1').rule,6);
  assert.deepEqual(dungeonRecord(s,'d1').borrowed,{2:1});
  assert.match(action(s,'od-d1-borrow').blocked,/가득 찼어/);
  view=outerDungeonView(s);
  assert.equal(view.room.bagsLeft,1);
  assert.deepEqual(view.borrowed,{count:1,minutes:15});
  validateRecord(s);

  // 썰물에는 공기 고인 방으로 옮길 때 숨이 들지 않는다.
  const t=inside('썰물',EBB);
  assert.equal(outerDungeonTide(t,D1).ebb,true);
  act(t,'od-d1-go-1');
  assert.match(action(t,'od-d1-go-2').label,/숨 그대로/);
  act(t,'od-d1-go-2');
  assert.equal(dungeonRecord(t,'d1').rule,5);
  // 갈림: 위쪽 틈은 숨이 하나 더 든다.
  act(t,'od-d1-go-3');
  const fork=outerDungeonView(t).actions.filter(row=>row.move?.forward);
  assert.deepEqual(fork.map(row=>[row.id,row.move.cost]),[['od-d1-go-4-stairs',1],['od-d1-go-4-crack',2]]);
});

test('looking gives 25 XP once per room, gathering needs a look and refills each day', () => {
  const s=inside('살핌');
  act(s,'od-d1-go-1');
  assert.ok(!ids(s).includes('od-d1-gather'),'gathering spot is found by looking');
  const xp=earnedXp(s), before=s.clock.elapsedMinutes;
  act(s,'od-d1-look');
  assert.equal(earnedXp(s)-xp,OUTER_DUNGEON_LOOK_XP);
  assert.equal(s.clock.elapsedMinutes-before,D1.lookMinutes);
  assert.match(receipt(s).text,/처음 살폈다 · 원정 \+25 XP/);
  assert.ok(!ids(s).includes('od-d1-look'));
  assert.deepEqual([...lookedRooms(s,'d1')],[1]);

  const item=D1.rooms[1].gather.id, had=s.items[item] || 0;
  act(s,'od-d1-gather');
  assert.equal(s.items[item],had+1);
  assert.match(action(s,'od-d1-gather').blocked,/오늘은 이미/);
  assert.throws(()=>act(s,'od-d1-gather'),/오늘은 이미/);
  // 하루가 지나면 다시 찬다.
  s.clock.elapsedMinutes+=24*60;
  assert.equal(action(s,'od-d1-gather').blocked,undefined);
  act(s,'od-d1-gather');
  assert.equal(s.items[item],had+2);
  // 다시 살펴도 XP는 한 번뿐이고, 기록을 다시 읽어도 같다.
  assert.equal(earnedXp(s)-xp,OUTER_DUNGEON_LOOK_XP);
  assert.equal(earnedXp(restore(s)),earnedXp(s));
  validateRecord(s);
});

test('when breath runs out the climber surfaces to the first room, loses thirty minutes and keeps everything', () => {
  const s=inside('떠오름');
  act(s,'od-d1-go-1'); act(s,'od-d1-look'); act(s,'od-d1-gather');
  act(s,'od-d1-go-2'); act(s,'od-d1-go-3'); passStairs(s); act(s,'od-d1-go-5');
  assert.equal(dungeonRecord(s,'d1').rule,1);
  const item=D1.rooms[1].gather.id, had=s.items[item];
  const go=outerDungeonView(s).actions.find(row=>row.id==='od-d1-go-6');
  assert.equal(go.move.empties,true);
  const before=s.clock.elapsedMinutes;
  act(s,'od-d1-go-6');
  const run=dungeonRecord(s,'d1');
  assert.deepEqual({inside:run.inside,room:run.room,rule:run.rule},{inside:true,room:0,rule:0});
  assert.equal(s.clock.elapsedMinutes-before,D1.moveMinutes+D1.rule.surfaceMinutes);
  assert.deepEqual(receipt(s).odRoom,{d:'d1',room:0,act:'surface',from:6});
  assert.match(receipt(s).text,/어귀로 떠올랐다/);
  assert.equal(s.items[item],had);
  assert.ok(reachedRooms(s,'d1').has(6));
  // 시계를 기록에서 다시 계산해도 같은 시간이 든다.
  const line=receipt(s);
  assert.equal(recordedTurnMinutes(line.place,s.log.filter(l=>l.turn===line.turn)),D1.moveMinutes+D1.rule.surfaceMinutes);
  // 숨이 없으면 내려가지 못한다. 어귀에서 숨을 고르면 다시 가득 찬다.
  assert.match(action(s,'od-d1-go-1').blocked,/모자라/);
  act(s,'od-d1-refill');
  assert.equal(dungeonRecord(s,'d1').rule,6);
  assert.ok(!ids(s).includes('od-d1-refill'));
  validateRecord(s);
});

test('borrowed bags are a debt: filling them gives +1 next time, leaving them empties that room', () => {
  const s=inside('빚');
  assert.deepEqual(ids(s).filter(id=>id.startsWith('od-d1-leave')),['od-d1-leave']);
  act(s,'od-d1-go-1'); act(s,'od-d1-go-2'); act(s,'od-d1-borrow');
  act(s,'od-d1-go-1'); act(s,'od-d1-go-0');
  const view=outerDungeonView(s);
  assert.deepEqual(view.owed.rooms,[{name:'둘째 숨방',count:1}]);
  assert.deepEqual(ids(s).filter(id=>id.startsWith('od-d1-leave')),['od-d1-leave-repay','od-d1-leave']);
  const before=s.clock.elapsedMinutes;
  act(s,'od-d1-leave-repay');
  assert.equal(s.clock.elapsedMinutes-before,D1.moveMinutes+D1.rule.bagFillMinutes);
  assert.equal(insideOuterDungeon(s),null);
  assert.equal(inDistrict(s).id,'sumbi.airhalls');
  assert.deepEqual({credit:dungeonRecord(s,'d1').credit,debt:dungeonRecord(s,'d1').debt},{credit:1,debt:{}});
  assert.match(receipt(s).text,/빚 없음/);
  assert.equal(outerDungeonGateView(s).rule.start,7);
  validateRecord(s);

  // 다 갚고 나온 다음 입장은 숨 7로 시작한다. 덤은 한 번 쓰면 사라진다.
  act(s,'od-d1-enter');
  assert.deepEqual({rule:dungeonRecord(s,'d1').rule,max:dungeonRecord(s,'d1').max,credit:dungeonRecord(s,'d1').credit},{rule:7,max:7,credit:0});
  act(s,'od-d1-go-1'); act(s,'od-d1-go-2'); act(s,'od-d1-borrow'); act(s,'od-d1-go-1'); act(s,'od-d1-go-0');
  act(s,'od-d1-leave');
  assert.deepEqual({credit:dungeonRecord(s,'d1').credit,debt:dungeonRecord(s,'d1').debt},{credit:0,debt:{2:1}});
  assert.match(receipt(s).text,/채우지 않았다/);
  assert.deepEqual(outerDungeonGateView(s).debt,[{name:'둘째 숨방',count:1}]);

  // 다음에는 그 방 주머니가 하나 비어 있다. 나올 때 함께 채워 걸면 빚이 사라진다.
  act(s,'od-d1-enter');
  assert.equal(dungeonRecord(s,'d1').max,6);
  act(s,'od-d1-go-1'); act(s,'od-d1-go-2');
  assert.equal(outerDungeonView(s).room.bagsLeft,1);
  act(s,'od-d1-go-1'); act(s,'od-d1-go-0');
  assert.equal(outerDungeonView(s).owed.total,1);
  act(s,'od-d1-leave-repay');
  assert.deepEqual(dungeonRecord(s,'d1').debt,{});
  validateRecord(s);
});

test('a companion needs a bag of their own, so two travellers borrow two at once', () => {
  const s=inside('일행');
  s.partyMembers=[...(s.partyMembers || []),'남라온'];
  act(s,'od-d1-go-1'); act(s,'od-d1-go-2');
  const borrow=outerDungeonView(s).actions.find(row=>row.id==='od-d1-borrow');
  assert.deepEqual(borrow.bag,{need:2,left:2,gain:2});
  act(s,'od-d1-borrow');
  assert.deepEqual(dungeonRecord(s,'d1').borrowed,{2:2});
  // 셋째 숨방의 주머니 하나로는 둘이 숨을 돌리지 못한다.
  act(s,'od-d1-go-3'); passStairs(s); act(s,'od-d1-go-5');
  assert.match(action(s,'od-d1-borrow').blocked,/주머니 2개가 필요해/);
});

test('the keeper blocks the well room before settlement, and the scene context names the room and the rule', () => {
  const s=inside('문턱',EBB);
  reachKeeper(s);
  assert.equal(insideOuterDungeon(s).room.kind,'boss');
  assert.equal(bossSettled(s,'d1'),false);
  assert.equal(action(s,'od-d1-go-7').blocked,D1.boss.blockText);
  assert.throws(()=>act(s,'od-d1-go-7'),/문턱을 막고/);
  const scene=floorSceneContext(s);
  assert.equal(scene.outerDungeon.room,'벽화방 문턱');
  assert.match(scene.outerDungeon.rule,/^숨 \d\/6 · 썰물$/);
  assert.match(scene.situation,/잠긴 유적 · 벽화방 문턱/);
  const view=outerDungeonView(s);
  assert.equal(view.step,6);
  assert.equal(view.steps,7);
  assert.equal(view.rooms.filter(room=>room.reached).length,7);
  assert.equal(view.rooms[6].boss,D1.boss.name);
  // 어귀도 끝자리도 아닌 방에서는 올라가는 행동이 없다.
  assert.ok(!ids(s).some(id=>id.startsWith('od-d1-leave')));
});

test('inside the ruin the map and rest are closed; saving and rewinding keep the room and the breath', () => {
  const s=inside('되감기');
  assert.throws(()=>step(s,{kind:'move',place:'fourways'}),/다른 곳으로 갈 수 없어/);
  assert.throws(()=>step(s,{kind:'rest-until-morning',hour:8}),/쉴 수 없어/);
  act(s,'od-d1-go-1');
  const turn=s.turn;
  act(s,'od-d1-look');
  act(s,'od-d1-go-2');
  act(s,'od-d1-borrow');
  validateRecord(s);
  const copy=restore(s);
  assert.deepEqual(dungeonRecord(copy,'d1'),dungeonRecord(s,'d1'));
  assert.equal(insideOuterDungeon(copy).room.index,2);

  rewindToBeforeTurn(s,turnRewindTarget(s,turn+1));
  const run=dungeonRecord(s,'d1');
  assert.deepEqual({room:run.room,rule:run.rule,borrowed:run.borrowed},{room:1,rule:5,borrowed:{}});
  assert.equal(lookedRooms(s,'d1').size,0);
  assert.ok(ids(s).includes('od-d1-look'));
  validateRecord(s);

  // 들어가기 전으로 되감으면 던전 기록도 사라진다.
  const enterTurn=s.log.find(line=>line.odRoom?.act==='enter').turn;
  rewindToBeforeTurn(s,turnRewindTarget(s,enterTurn));
  assert.equal(insideOuterDungeon(s),null);
  assert.equal(outerDungeonAtGate(s).id,'d1');
  validateRecord(s);
});

test('screens: a gate button in the paper menu, then the rule strip, room cut, dungeon dock and room map inside', () => {
  const s=ready('화면');
  assert.match(outerDungeonGateButton(s),/data-act="outer-dungeon-open"[^>]*aria-haspopup="dialog"[\s\S]*잠긴 유적/);
  let html=sceneView({state:s,companion:null});
  assert.match(html,/od-gate-open/);
  assert.doesNotMatch(html,/od-strip|od-dock|is-outer-dungeon/);
  assert.equal(outerDungeonStrip(s),'');
  assert.equal(outerDungeonPoster(s),'');

  setMinute(s,FLOOD);
  act(s,'od-d1-enter'); act(s,'od-d1-go-1'); act(s,'od-d1-go-2'); act(s,'od-d1-borrow');
  html=sceneView({state:s,companion:null});
  assert.match(html,/class="play-desk is-reading-layout is-outer-dungeon"/);
  // 유적·던전의 규칙 띠와 방 단면 약도(.od-strip)는 본문 스크롤 영역(#scene-reading-scroll.stage-prose) 안에 놓여 롤플레잉 글과 함께 스크롤된다.
  assert.match(html,/<div id="scene-reading-scroll" class="stage-prose"[^>]*><section class="od-strip"/);
  assert.doesNotMatch(readFileSync(new URL('../dist/ui/outer-dungeon.css',import.meta.url),'utf8'),/\.od-strip\s*\{[^}]*grid-row\s*:/);
  // 던전 안에는 여관 · 상점 · 모닥불 · 이어진 길 · 입구 단추가 없고, 마을 거리의 권유도 뜨지 않는다.
  assert.doesNotMatch(html,/od-gate-open|data-act="inn-open"|data-act="campfire-open"|data-town-shops|vx-scene-exits/);
  assert.deepEqual(getComposerChoices(s),[]);
  // 포스터: 몇 번째 방인지 큰 숫자로.
  assert.match(outerDungeonPoster(s),/scene-poster-floor">2<[\s\S]*\/ 7번째 방[\s\S]*둘째 숨방/);
  // 규칙 띠: 숨 게이지는 색만이 아니라 숫자와 대체 글로도 읽힌다.
  const strip=outerDungeonStrip(s);
  assert.match(strip,/data-surface="parchment"/);
  assert.match(strip,/role="img" aria-label="숨 6 \/ 6"/);
  assert.equal((strip.match(/class="is-on"/g) || []).length,6);
  assert.match(strip,/빌린 주머니<\/dt><dd>[\s\S]*<b>1<\/b><small>갚는 데 15분/);
  assert.match(strip,/밀물/);
  assert.match(strip,/od-cut is-air" role="img" aria-label="둘째 숨방\. 공기 고인 방\. 공기주머니 1개 남음/);
  assert.equal((strip.match(/class="is-full"/g) || []).length,1);
  assert.equal((strip.match(/class="is-empty"/g) || []).length,1);
  // 행동 띠: 모든 단추가 기록 턴 행동으로 이어지고, 막힌 행동은 잠금 표시와 까닭을 함께 단다.
  const dock=outerDungeonDock(s);
  for (const row of outerDungeonView(s).actions) assert.ok(dock.includes('data-id="'+row.id+'"'),row.id);
  assert.equal((dock.match(/data-act="discover-city"/g) || []).length,outerDungeonView(s).actions.length);
  assert.match(dock,/data-id="od-d1-borrow"[^>]*disabled data-activity-locked[\s\S]*가득 찼어/);
  assert.match(dock,/od-move is-forward"[^>]*data-id="od-d1-go-3"[\s\S]*잠긴 방 · 숨 −1 · 10분/);
  assert.ok(html.includes(dock));
  // 방 지도: 지금 방 · 지나온 방 · 주인 · 끝자리.
  const map=outerDungeonMapPanel(s);
  assert.equal((map.match(/od-chain-room /g) || []).length,D1.rooms.length);
  assert.equal((map.match(/ is-here/g) || []).length,1);
  assert.equal((map.match(/ is-reached/g) || []).length,3);
  assert.match(map,/is-boss[^>]*aria-label="벽화방 문턱 · 아직 가 보지 않은 방, 잠긴 방, 주인"/);

  // 어귀로 돌아오면 「숨방의 빚」 띠가 두 길을 나란히 보인다.
  act(s,'od-d1-go-1'); act(s,'od-d1-go-0');
  const debt=outerDungeonDock(s);
  assert.match(debt,/숨방의 빚[\s\S]*둘째 숨방 1[\s\S]*data-id="od-d1-leave"[\s\S]*data-id="od-d1-leave-repay"/);
});


function passStairs(s) {
  if (action(s,'od-d1-observe-crab')) act(s,'od-d1-observe-crab');
  if (action(s,'od-d1-answer-crab')) act(s,'od-d1-answer-crab');
  act(s,'od-d1-go-4-stairs');
}

function reachKeeper(s,{pouch=false}={}) {
  act(s,'od-d1-go-1'); act(s,'od-d1-go-2'); act(s,'od-d1-borrow');
  act(s,'od-d1-go-3'); passStairs(s); act(s,'od-d1-go-5');
  if (pouch) { act(s,'od-d1-look'); act(s,'od-d1-take-pouch'); }
  act(s,'od-d1-borrow'); act(s,'od-d1-go-6');
}

const encounterReceipt = (s, key) => s.log.findLast(row=>row.role==='system' && row[key])?.[key];
const towerCombat = s => structuredClone({
  activeFloor:s.tower.activeFloor,enemyHp:s.tower.enemyHp,clearedFloors:s.tower.clearedFloors,
  observedFloors:s.tower.observedFloors,combatRules:s.tower.combatRules,
});

test('ordinary enemies offer combat and an observed response, remember a day, and guard only the lower stairs', () => {
  const s=inside('물길',EBB);
  act(s,'od-d1-go-1');
  assert.ok(!action(s,'od-d1-answer-jelly'));
  assert.ok(!action(s,'od-d1-fight-jelly'));
  act(s,'od-d1-observe-jelly');
  const before={rule:dungeonRecord(s,'d1').rule,minute:s.clock.elapsedMinutes,xp:s.career.bonusXp};
  act(s,'od-d1-answer-jelly');
  assert.equal(dungeonRecord(s,'d1').rule,before.rule);
  assert.equal(s.clock.elapsedMinutes-before.minute,15);
  assert.equal(s.career.bonusXp-before.xp,60);
  assert.equal(encounterReceipt(s,'odFoe').how,'answer');
  assert.ok(!action(s,'od-d1-observe-jelly'));
  s.clock.elapsedMinutes+=24*60;
  assert.ok(action(s,'od-d1-observe-jelly'));
  act(s,'od-d1-go-2'); act(s,'od-d1-borrow'); act(s,'od-d1-go-3');
  assert.match(action(s,'od-d1-go-4-stairs').blocked,/문틀 집게/);
  assert.ok(!action(s,'od-d1-go-4-crack').blocked);
  passStairs(s);
  act(s,'od-d1-observe-eel');
  assert.ok(action(s,'od-d1-fight-eel'));
  act(s,'od-d1-answer-eel');
  assert.equal(encounterReceipt(s,'odFoe').site,'d1.eel');
  validateRecord(s);
});

test('ordinary reward parity follows entry depth and pays once per foe and day on response or victory', () => {
  function observedJelly(level) {
    const s=ready('일반종 보수');
    s.player.sheet.level='Lv '+level;
    setMinute(s,EBB);
    for (const verb of ['enter','go-1','observe-jelly']) dungeonAct(s,D1,verb);
    const floor=level-5;
    assert.equal(runOf(s,D1).base,floor);
    const day=adventureDay(s.clock);
    const key='outer:d1.jelly/'+day;
    let stone;
    // Choose a reproducible slot whose first daily settlement includes a stone.
    for (let i=0;i<512 && !stone;i++) {
      s.id='00000000-0000-4000-8000-'+String(i).padStart(12,'0');
      stone=monsterManaStoneDrop(s,floor,key);
    }
    assert.ok(stone);
    return {s,stone,day};
  }

  const {s,stone,day}=observedJelly(9);
  const start=structuredClone(s);
  const material='loot.Z01.2';
  assert.ok(!s.items[material] && !s.items[stone.id]);

  step(s,{kind:'discover',discovery:'od-d1-answer-jelly'},true);
  const tampered=structuredClone(s);
  tampered.pendingReply.scene.log.find(row=>row.odFoe?.reward).odFoe.reward.floor++;
  assert.throws(()=>validateRecord(tampered),/저장 형식/);
  const answered=restore(s);
  finishScene(answered,answered.pendingReply.id);
  const response=encounterReceipt(answered,'odFoe');
  assert.equal(response.day,day);
  assert.deepEqual(response.reward,{floor:4,items:[
    {id:material,quantity:answered.items[material]}, {id:stone.id,quantity:1},
  ]});
  assert.ok([1,2].includes(answered.items[material]));
  assert.equal(answered.items[stone.id],1);
  assert.equal(answered.career.bonusXp-start.career.bonusXp,60);
  assert.equal(answered.field.coins,start.field.coins);
  const screen=sceneView({state:answered});
  assert.match(screen,/scene-reward-receipt/);
  const bag=fieldView(answered).bag;
  const materialRow=bag.find(item=>item.id===material);
  assert.equal(materialRow?.quantity,answered.items[material]);
  assert.equal(bag.find(item=>item.id===stone.id)?.quantity,1);
  assert.ok(screen.includes(materialRow.name) && screen.includes(stone.name));
  assert.ok(!action(answered,'od-d1-answer-jelly'));
  rewindToBeforeTurn(answered,turnRewindTarget(answered,answered.turn));
  assert.ok(!answered.items[material] && !answered.items[stone.id]);
  act(answered,'od-d1-answer-jelly');
  assert.deepEqual(encounterReceipt(answered,'odFoe').reward,response.reward);

  const fighter=restore(start);
  fighter.player.sheet.stats.STR=20;
  act(fighter,'od-d1-fight-jelly');
  const victorious=dispatchStaged(fighter,D1,'jelly-attack-melee');
  const victory=encounterReceipt(victorious,'odFoe');
  assert.equal(victory.how,'defeat');
  assert.deepEqual(victory.reward,response.reward);
  assert.equal(victorious.items[stone.id],1);
  assert.equal(victorious.career.bonusXp-start.career.bonusXp,60);

  const legacy=restore(start);
  legacy.legacyOuterDungeonFoeReward=true;
  step(legacy,{kind:'discover',discovery:'od-d1-answer-jelly'},true);
  delete legacy.legacyOuterDungeonFoeReward;
  const resumed=restore(legacy);
  finishScene(resumed,resumed.pendingReply.id);
  assert.equal(encounterReceipt(resumed,'odFoe').reward,undefined);
  assert.ok(!resumed.items[material] && !resumed.items[stone.id]);
  resumed.clock.elapsedMinutes+=1440;
  act(resumed,'od-d1-observe-jelly');
  act(resumed,'od-d1-answer-jelly');
  assert.equal(encounterReceipt(resumed,'odFoe').day,day+1);
  assert.ok(resumed.items[material]>0);

  const deep=observedJelly(106);
  const settled=dispatchStaged(deep.s,D1,'answer-jelly');
  assert.ok(deep.stone.stoneRank>=3);
  assert.ok(fieldView(settled).bag.some(item=>item.id===deep.stone.id && item.quantity===1));
  assert.deepEqual(encounterReceipt(settled,'odFoe').reward,{floor:101,items:[{id:deep.stone.id,quantity:1}]});
  assert.ok(!settled.items[material]);
});

test('D1 rounds use a separate site with companions, skills and consumables and save pending receipts', () => {
  let s=inside('샛길 교전',EBB);
  s.partyMembers=['남라온'];
  s.companion='남라온';
  const tower=towerCombat(s);
  act(s,'od-d1-go-1');
  act(s,'od-d1-observe-jelly');
  act(s,'od-d1-fight-jelly');
  assert.ok(combatEngaged(s));
  assert.equal(activeCombatTarget(s).site,'d1.jelly');
  assert.equal(activeCombatTarget(s).floor,1);
  assert.equal(combatRoundView(s).members[0].name,'남라온');
  assert.ok(cityActions(s).some(row=>row.combatSkill));
  assert.ok(!action(s,'od-d1-go-2'));
  assert.throws(()=>act(s,'od-d1-go-2'),/선택할 수 없는/);
  assert.throws(()=>step(s,{kind:'move',place:'sunveil'}),/다른 곳으로 갈 수 없어/);
  const dock=outerDungeonDock(s);
  assert.match(dock,/od-d1-jelly-combat-defend/);
  assert.match(dock,/data-attack="melee"/);
  const potion='item.town.health';
  s.items[potion]=1;
  changePlayResource(s,'hp',-1);
  act(s,combatRecoveryActionId(s,potion));
  assert.equal(s.items[potion],0);
  assert.equal(combatRoundView(s).round,2);
  const attack=cityActions(s).find(row=>row.id.includes('-attack-') && row.defeatsTarget) ?? cityActions(s).find(row=>row.id.includes('-attack-'));
  step(s,{kind:'discover',discovery:attack.id},true);
  validateRecord(s);
  const tampered=structuredClone(s);
  tampered.pendingReply.scene.log.find(row=>row.combatRound).combatRound.site='d1.boss';
  assert.throws(()=>validateRecord(tampered),/저장 형식/);
  s=restore(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(encounterReceipt(s,'combatRound').site,'d1.jelly');
  assert.deepEqual(towerCombat(s),tower);
  for (let i=0;i<4 && combatEngaged(s);i++) act(s,'od-d1-jelly-attack-melee');
  assert.equal(encounterReceipt(s,'odFoe').how,'defeat');
  assert.ok(!action(s,'od-d1-fight-jelly'));
  validateRecord(s);
});

test('the keeper opens the well threshold once through either fight or breath whistle', () => {
  for (const perk of [false,true]) {
    const s=inside(perk?'배운 소리':'숨비소리',EBB);
    if (perk) s.log.push({id:crypto.randomUUID(),role:'system',place:s.place,turn:s.turn,text:'숨비소리 연습을 도왔다.',cityEvent:'breath-whistle'});
    reachKeeper(s);
    assert.ok(action(s,'od-d1-go-7').blocked);
    assert.ok(!action(s,'od-d1-answer-keeper'));
    act(s,'od-d1-observe-keeper');
    const breath=dungeonRecord(s,'d1').rule;
    act(s,'od-d1-answer-keeper');
    assert.equal(dungeonRecord(s,'d1').rule,breath-(perk?1:2));
    assert.deepEqual(encounterReceipt(s,'odBoss'),{d:'d1',how:'answer'});
    assert.ok(bossSettled(restore(s),'d1'));
    assert.ok(!action(s,'od-d1-fight-keeper'));
    act(s,'od-d1-go-7');
    assert.equal(dungeonRecord(s,'d1').room,7);
  }

  const s=inside('돌문 교전',EBB);
  s.player.sheet.stats.STR=20;
  reachKeeper(s);
  const tower=towerCombat(s);
  act(s,'od-d1-observe-keeper');
  act(s,'od-d1-fight-keeper');
  for (let i=0;i<3 && combatEngaged(s);i++) act(s,'od-d1-boss-attack-melee');
  assert.deepEqual(encounterReceipt(s,'odBoss'),{d:'d1',how:'defeat'});
  const base=dungeonRecord(s,'d1').base;
  const {isZoneBoss}=outerOpponent(D1.boss,base,true);
  const bonus=combatVictoryBonus(base,{isZoneBoss});
  assert.equal(encounterReceipt(s,'odReward').xp,floorClearXp(base)+bonus.xp);
  assert.equal(encounterReceipt(s,'odReward').coins,floorClearCoins(base)+bonus.coins);
  assert.deepEqual(towerCombat(s),tower);
  act(s,'od-d1-go-7');
  validateRecord(s);
});

test('every third round costs one breath, and an empty gauge retreats at the entrance without a new clear', () => {
  const s=ready('마지막 숨');
  s.career.bonusXp+=15000;
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  reachKeeper(s);
  act(s,'od-d1-observe-keeper');
  act(s,'od-d1-fight-keeper');
  const base=dungeonRecord(s,'d1').base;
  const coins=s.field.coins;
  const run=()=>dungeonRecord(s,'d1');
  run().rule=1;
  const defend='od-d1-boss-combat-defend';
  for (let i=1;i<=2;i++) {
    act(s,defend);
    assert.equal(run().rule,1);
    assert.equal(combatRoundView(s).round,i+1);
  }
  const last=cityActions(s).find(row=>row.id===defend);
  assert.ok(last && !last.defeatsTarget);
  const start=s.clock.elapsedMinutes;
  act(s,defend);
  const retreat=encounterReceipt(s,'odBoss');
  assert.equal(retreat.how,'retreat');
  assert.equal(retreat.hp,encounterReceipt(s,'combatRound').enemyHp.after);
  assert.equal(s.clock.elapsedMinutes-start,40);
  assert.equal(run().room,0);
  assert.equal(run().rule,0);
  assert.equal(run().base,base);
  assert.equal(s.field.coins,coins);
  assert.ok(!combatEngaged(s));
  assert.ok(!bossSettled(s,'d1'));
  assert.equal(receipt(s).odRoom.act,'surface');
  assert.equal(recordedTurnMinutes(s.place,s.log.filter(row=>row.turn===s.turn)),40);
  validateRecord(s);
});

test('manual retreat restores a fraction of the keeper HP, scales the remainder on a new entry, and rewinds', () => {
  const s=ready('다시 잠수');
  s.career.bonusXp+=8000;
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  reachKeeper(s);
  act(s,'od-d1-observe-keeper');
  act(s,'od-d1-fight-keeper');
  const target=activeCombatTarget(s);
  dungeonRecord(s,'d1').combat.hp=Math.ceil(target.maxHp/3);
  const damaged=activeCombatTarget(s);
  act(s,'od-d1-boss-combat-retreat');
  const {hp,maxHp}=encounterReceipt(s,'odBoss');
  assert.equal(hp,damaged.hp+Math.ceil(maxHp*0.3));
  assert.equal(dungeonRecord(s,'d1').room,0);
  assert.equal(activeCombatTarget(s),null);
  const rewound=structuredClone(s);
  rewindToBeforeTurn(rewound,turnRewindTarget(rewound,rewound.turn));
  assert.equal(activeCombatTarget(rewound)?.hp,damaged.hp);

  act(s,'od-d1-leave-repay');
  s.career.bonusXp+=18000;
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  reachKeeper(s);
  assert.ok(!action(s,'od-d1-observe-keeper'));
  act(s,'od-d1-fight-keeper');
  const next=activeCombatTarget(s);
  assert.ok(next.maxHp>maxHp);
  assert.equal(next.hp,Math.round(next.maxHp*hp/maxHp));
  validateRecord(s);
});


test('D1 clear rewards use the entry floor; the well, keepsake and Bulteok reopen from receipts', () => {
  const s=inside('우물방 귀환',EBB);
  const base=dungeonRecord(s,'d1').base;
  reachKeeper(s);
  s.career.bonusXp+=12000;
  act(s,'od-d1-observe-keeper');
  const before={xp:earnedXp(s),coins:s.field.coins};
  step(s,{kind:'discover',discovery:'od-d1-answer-keeper'},true);
  validateRecord(s);
  const edited=structuredClone(s);
  edited.pendingReply.scene.log.find(row=>row.odReward).odReward.xp++;
  assert.throws(()=>validateRecord(edited),/저장 형식/);
  finishScene(s,s.pendingReply.id);
  const pay=encounterReceipt(s,'odReward');
  assert.deepEqual(pay,{d:'d1',base,xp:floorClearXp(base),coins:floorClearCoins(base),item:OD1_ITEMS.shard.id});
  assert.equal(earnedXp(s)-before.xp,pay.xp);
  assert.equal(s.field.coins-before.coins,pay.coins);
  assert.equal(s.items[OD1_ITEMS.shard.id],1);

  const endTurn=s.turn+1;
  step(s,{kind:'discover',discovery:'od-d1-go-7'},true);
  validateRecord(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(dungeonRecord(s,'d1').room,D1.end.room);
  assert.ok(!ids(s).some(id=>id.startsWith('od-d1-go-8')));
  assert.equal(outerDungeonChronicle(s)[0].text,D1.end.chronicle);
  assert.equal(outerDungeonChronicle(restore(s))[0].turn,endTurn);
  assert.match(journalView({state:s,places:Object.values(placeById)}),/원정 연대기/);
  assert.match(outerDungeonStrip(s),/od-end-figure/);
  assert.match(outerDungeonStrip(s),/빈 소라 피리/);
  assert.match(outerDungeonStrip(s),/단골 표식/);
  assert.match(outerDungeonMapPanel(s),/끝자리 도달/);
  assert.ok(!(s.items[OD1_ITEMS.flute.id]>0));
  assert.deepEqual(townStanding(s,'sumbi').deeds.filter(row=>row.kind==='dungeon').map(row=>row.label),[D1.deeds.boss,D1.deeds.end]);

  const leaving=s.turn+1;
  step(s,{kind:'discover',discovery:'od-d1-leave-repay'},true);
  validateRecord(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(s.items[OD1_ITEMS.flute.id],1);
  const flute=fieldView(s).sellOffers.find(row=>row.id===OD1_ITEMS.flute.id);
  assert.equal(flute.sellableQuantity,0);
  assert.match(flute.blocked,/팔 수 없어/);
  assert.equal(dungeonRecord(s,'d1').credit,1);
  assert.ok(townStanding(s,'sumbi').deeds.some(row=>row.label===D1.deeds.repay));

  const copy=structuredClone(s);
  rewindToBeforeTurn(copy,turnRewindTarget(copy,leaving));
  assert.ok(!(copy.items[OD1_ITEMS.flute.id]>0));
  assert.ok(!townStanding(copy,'sumbi').deeds.some(row=>row.label===D1.deeds.repay));
  rewindToBeforeTurn(copy,turnRewindTarget(copy,endTurn));
  assert.equal(outerDungeonChronicle(copy).length,0);

  act(s,districtGoId('sumbi.bulteok'));
  assert.match(floorSceneContext(s).beat,/불턱 안쪽에 마른 자리/);
  act(s,districtGoId('sumbi.airhalls'));
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  assert.equal(dungeonRecord(s,'d1').rule,7);
  reachKeeper(s);
  act(s,'od-d1-go-7');
  act(s,'od-d1-leave');
  assert.equal(s.items[OD1_ITEMS.flute.id],1);
  assert.equal(s.items[OD1_ITEMS.shard.id],1);
  assert.equal(s.log.filter(row=>row.odEnd?.d==='d1').length,1);
  assert.equal(s.log.filter(row=>row.odReward?.d==='d1').length,1);
  validateRecord(s);
});

test('a saved stage-three response can settle and collect the previous floor reward once', () => {
  let s=inside('옛 공략 기록',EBB);
  const oldBase=dungeonRecord(s,'d1').base;
  reachKeeper(s);
  act(s,'od-d1-observe-keeper');
  s.legacyOuterDungeonReward=true;
  step(s,{kind:'discover',discovery:'od-d1-answer-keeper'},true);
  delete s.legacyOuterDungeonReward;
  validateRecord(s);
  s=restore(s);
  finishScene(s,s.pendingReply.id);
  assert.ok(bossSettled(s,'d1'));
  assert.ok(!encounterReceipt(s,'odReward'));
  s.career.bonusXp+=24000;
  act(s,'od-d1-go-7');
  assert.equal(encounterReceipt(s,'odReward').base,oldBase);
  assert.equal(s.items[OD1_ITEMS.shard.id],1);
  assert.ok(endReached(s,'d1'));
  validateRecord(s);
});

test('the leather pouch is recovered once and spends one round to restore breath before the third-round cost', () => {
  const s=ready('가죽 주머니');
  s.career.bonusXp+=15000;
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  reachKeeper(s,{pouch:true});
  const pouch=OD1_ITEMS.pouch;
  assert.equal(s.items[pouch.id],1);
  assert.ok(findFixedItem(pouch.id));
  act(s,'od-d1-observe-keeper');
  act(s,'od-d1-fight-keeper');
  dungeonRecord(s,'d1').rule=1;
  act(s,'od-d1-boss-combat-defend');
  act(s,'od-d1-boss-combat-defend');
  const use=combatRecoveryActionId(s,pouch.id);
  assert.match(action(s,use).label,/숨 \+2/);
  step(s,{kind:'discover',discovery:use},true);
  validateRecord(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(s.items[pouch.id],0);
  assert.equal(dungeonRecord(s,'d1').rule,2);
  assert.equal(combatRoundView(s).round,4);
  assert.equal(encounterReceipt(s,'combatTactic').item.resource,'breath');
  act(s,'od-d1-boss-combat-retreat');
  act(s,'od-d1-leave-repay');
  setMinute(s,EBB);
  act(s,'od-d1-enter');
  reachKeeper(s);
  act(s,'od-d1-go-5');
  assert.ok(!action(s,'od-d1-take-pouch'));
  validateRecord(s);
});

test('the shard can pay for a selected iron-tier enhancement and the pouch heals on tower floors', () => {
  const s=inside('전리품 쓰기',EBB);
  const shard=OD1_ITEMS.shard;
  const item={id:'item.test.od-tool',name:'장비',wearSlot:'weapon'};
  s.items[item.id]=1;
  s.items[shard.id]=1;
  s.field.coins+=30;
  assert.ok(enhanceOptionsForItem(s,item).some(row=>row.tierId==='od1-blue-roof' && !row.blocked));
  const result=enhanceEquipment(s,item,'od1-blue-roof');
  assert.equal(result.enhancement.level,1);
  assert.equal(s.items[shard.id],0);

  const tower=createGame({name:'탑에서 쓴 주머니'});
  step(tower,{kind:'move',place:'tower0'});
  act(tower,'tower0-register');
  step(tower,{kind:'move',place:'tower1'});
  const pouch=OD1_ITEMS.pouch;
  tower.items[pouch.id]=1;
  changePlayResource(tower,'hp',-4);
  performFieldAction(tower,{type:'use',id:pouch.id,expectedRevision:tower.field.revision});
  assert.equal(tower.items[pouch.id],0);
  assert.equal(tower.player.sheet.resources.hp,10);
});

test('dungeon screens follow the design system: registered icons, token colours only, no inline artwork', () => {
  for (const name of ['wave','bubble','pouch','shell','stairs-down']) assert.ok(Object.hasOwn(sceneIcons,name),name);
  const ui=readFileSync(new URL('../dist/ui/outer-dungeon.js',import.meta.url),'utf8');
  assert.doesNotMatch(ui,/<svg\b/);
  const css=readFileSync(new URL('../dist/ui/outer-dungeon.css',import.meta.url),'utf8').replace(/\/\*[\s\S]*?\*\//g,'');
  assert.deepEqual(css.match(/#[0-9a-fA-F]{3,8}\b/g) || [],[]);
  assert.equal((css.match(/\{/g) || []).length,(css.match(/\}/g) || []).length);
  assert.doesNotMatch(css,/Pretendard|Malgun|Apple SD|system-ui|Arial|Helvetica/);
  assert.match(readFileSync(new URL('../dist/index.html',import.meta.url),'utf8'),/ui\/outer-dungeon\.css/);
});
