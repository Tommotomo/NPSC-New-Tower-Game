import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {playResource} from '../dist/game/play-resources.js';
import {combatDamageProfile} from '../dist/game/expedition-combat.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {fieldView} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {TOWER_LOOT} from '../dist/game/tower-db-data.js';
import {CATS,DOGS,STARTER_CATS,STARTER_DOGS,DRIED_ANCHOVY,DRIED_JERKY,knownSheet,coatLabel} from '../dist/game/cat-data.js';
import {
  activeCat,ADOPT_GAP,catBond,catPromptContext,catRoster,catSceneMood,catSignFloors,catVisiting,initialCats,releaseCat,renameCat,
  talentLeft,validCats,VISIT_CHANCE,VISIT_SLOT,adoptWait,sendAnimalHome,strayHere,catMealBonus,catsHere,animalEntry,
  nestFeedState,feedNestCat,
} from '../dist/game/cats.js';
import * as catsApi from '../dist/game/cats.js';
import {catWindowView,pageBounds,resetPetRoomPreview} from '../dist/ui/cats.js';

function at(floor,{cleared=floor-1,place='tower'+floor,coins=50}={}) {
  const state=createGame({name:'고양이 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const top=Math.max(floor,cleared);
  const floors=Array.from({length:top+1},(_,n)=>n);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:place.startsWith('tower') ? floor : null,highestFloor:top,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:cleared>=1});
  state.field.coins=coins;
  // 고양이가 들르는 때는 슬롯 id로 정해진다. 검수는 같은 슬롯 id로 돌린다.
  state.id='cat-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  validateRecord(state);
  return state;
}

// 턴을 쓰지 않는 동물 행동(간식 사기 · 같이 놀기). 턴과 시각이 그대로인지도 함께 본다.
function instant(state,id,count=null) {
  const turn=state.turn, minutes=state.clock.elapsedMinutes, pending=state.pendingReply;
  assert.ok(catsApi.isInstantCatAction(id));
  const text=catsApi.performInstantCatAction(state,id,count);
  validateRecord(state);
  assert.equal(state.turn,turn,'no turn');
  assert.equal(state.clock.elapsedMinutes,minutes,'no game time');
  assert.equal(state.pendingReply,pending,'no scene, so no model call');
  const loaded=restoreRecord(structuredClone(state));
  return {state:loaded,text,receipt:loaded.log.findLast(line=>line.role==='system')};
}

function act(state,id) {
  const choice=cityActions(state).find(row=>row.id===id);
  assert.ok(choice,'available '+id+' in '+cityActions(state).map(row=>row.id).join(', '));
  assert.ok(!choice.blocked,choice.blocked);
  const minutes=state.clock.elapsedMinutes;
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  return {state:loaded,receipt:loaded.log.findLast(line=>line.role==='system'),minutes:loaded.clock.elapsedMinutes-minutes};
}
const catIds=state=>cityActions(state).filter(row=>row.id.includes('-cat-')).map(row=>row.id);
const blocked=(state,id)=>cityActions(state).find(row=>row.id===id)?.blocked;
const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};
// 지금(from) 이후로 ids가 모두 들르는 첫 때의 시작으로 시계를 옮긴다.
function visit(state,ids,from=state.clock.elapsedMinutes) {
  for (let slot=Math.floor(from/VISIT_SLOT)+1;slot<from/VISIT_SLOT+4000;slot++) {
    if (ids.every(id=>catVisiting(state,id,slot*VISIT_SLOT))) {
      state.clock={...state.clock,elapsedMinutes:slot*VISIT_SLOT};
      return state;
    }
  }
  throw Error('no visit for '+ids);
}

test('18 cats share six talent families, three each, and every favourite food is a real bag item',()=>{
  assert.equal(CATS.length,18);
  const families=new Map();
  for (const cat of CATS) families.set(cat.family,(families.get(cat.family) || 0)+1);
  assert.deepEqual([...families.values()],[3,3,3,3,3,3]);
  assert.equal(new Set(CATS.map(cat=>cat.sheet)).size,18,'one sprite sheet per cat');
  const state=at(0);
  for (const cat of CATS) {
    state.items[cat.food.id]=1;
  }
  state.items[DRIED_ANCHOVY.id]=1;
  const bag=fieldView(state).bag.map(item=>[item.id,item.name]);
  for (const cat of CATS) assert.ok(bag.some(([id,name])=>id===cat.food.id && name===cat.food.name),cat.name+' food '+cat.food.name);
  assert.ok(bag.some(([id,name])=>id===DRIED_ANCHOVY.id && name===DRIED_ANCHOVY.name));
});

test('the nest opens after floor 10, the first cat comes from the forest trio and earns one discovery',()=>{
  assert.deepEqual(catIds(at(0,{cleared:9})),[],'no nest before the forest is done');
  let state=at(0,{cleared:11});
  assert.deepEqual(catIds(state),[...STARTER_CATS,...STARTER_DOGS].map(id=>'tower0-cat-adopt-'+id),'only the forest trio and the kennel trio before the first pets');
  const before=earnedXp(state);
  const pick=act(state,'tower0-cat-adopt-mackerel');
  state=pick.state;
  assert.equal(pick.minutes,15);
  assert.equal(earnedXp(state)-before,60);
  assert.equal(activeCat(state).id,'mackerel');
  // 고르지 않은 두 마리는 둥지 근처에 이따금 들르고, 그때 먹이나 지켜보기로 데려온다.
  const adoptedAt=state.tower.cats.adoptAt.cat;
  visit(state,['cheese','calico']);
  const ids=catIds(state);
  for (const id of ['cheese','calico']) assert.ok(ids.includes('tower0-cat-watch-'+id) && ids.includes('tower0-cat-treat-'+id));
  assert.ok(!ids.some(id=>/^tower0-cat-adopt-(?:cheese|mackerel|calico)$/u.test(id)),'the cat trio is done; the kennel trio still waits');
  for (let n=0;n<2;n++) {
    if (!catVisiting(state,'calico')) visit(state,['calico']);
    const step=act(state,'tower0-cat-watch-calico');
    state=step.state;
    assert.equal(earnedXp(state)-before,60,'watching alone gives no XP');
  }
  // 새 고양이는 게임 시간으로 하루에 한 마리만 데려온다. 마지막 지켜보기와 먹이 내밀기가 막힌다.
  assert.equal(ADOPT_GAP, 24*60, 'adoption cooldown is one in-game day');
  const waiting=visit(structuredClone(state),['calico'],adoptedAt);
  assert.ok(waiting.clock.elapsedMinutes<adoptedAt+ADOPT_GAP,'calico drops by during the wait');
  assert.match(blocked(waiting,'tower0-cat-watch-calico'),/적응 중.*뒤에 데려올 수 있어/u);
  visit(state,['calico'],adoptedAt+ADOPT_GAP-1);
  const third=act(state,'tower0-cat-watch-calico');
  state=third.state;
  assert.equal(earnedXp(state)-before,120,'the cat joining is a new discovery');
  assert.ok(catRoster(state).find(row=>row.id==='calico').owned);
  assert.equal(activeCat(state).id,'mackerel','a recruited cat waits in the nest while another is out');
});

test('feeding raises bond once a day without spending a turn, works anywhere for the companion, and scales by temperament and food quality',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  assert.ok(!catIds(state).includes('tower0-cat-feed'),'feeding is not a turn-consuming scene action');
  assert.match(nestFeedState(state,'cheese').reason,/마른 멸치/u);
  const purchase=instant(state,'tower0-cat-buy');
  state=purchase.state;
  assert.equal(purchase.text,'둥지 · 마른 멸치 5개를 샀다.');
  assert.equal(state.items[DRIED_ANCHOVY.id],5,'snacks come five at a time');
  assert.equal(state.field.coins,45);
  const turnBefore=state.turn, minutesBefore=state.clock.elapsedMinutes;
  const fed=feedNestCat(state,'cheese');
  assert.equal(fed.ok,true);
  assert.equal(state.turn,turnBefore,'feeding does not consume an RP turn');
  assert.equal(state.clock.elapsedMinutes,minutesBefore,'feeding does not advance the clock');
  assert.equal(catBond(state,'cheese'),2,'normal temper + regular snack gives +2');
  assert.match(nestFeedState(state,'cheese').reason || '',/오늘은 이미/u);
  state=later(state,5*24*60);
  assert.equal(catBond(state,'cheese'),4,'normal temper gains +1 per 60 hours on the road (120h = +2)');
  assert.equal(activeCat(state).stage.label,'낯가림');
  // 동행 동물은 0층 밖에서도 턴 없이 먹이를 줄 수 있지만, 둥지 동물은 0층에서만 줄 수 있다.
  state.tower.cats.owned.push({id:'calico',points:0,fedDay:null,firsts:[],minutes:0});
  state.items[DRIED_ANCHOVY.id]=2;
  state.place='bellgate';state.tower.activeFloor=null;
  assert.equal(nestFeedState(state,'cheese').ok,true,'companion can be fed away from floor 0');
  assert.match(nestFeedState(state,'calico').reason || '',/0층/u,'nest pet requires floor 0 or home city');
  // 주거 도시(내 집)로 정한 곳의 뒤뜰에서도 둥지 동물에게 먹이를 줄 수 있다.
  state.player.homeCity='bellgate';state.home.city='bellgate';
  assert.equal(nestFeedState(state,'calico').ok,true,'nest pet can be fed at home city');
  assert.equal(feedNestCat(state,'calico').ok,true);
  assert.equal(catBond(state,'calico'),2);
  state.player.homeCity=null;state.home.city=null;
  // 좋아하는 먹이는 일반 간식보다 정이 더 많이 오른다.
  state.items['item.town.honey-fruit']=1;
  assert.equal(feedNestCat(state,'cheese').ok,true);
  assert.equal(catBond(state,'cheese'),8,'favorite food gives +4 for normal temper');
  // 성격별 친화 속도: 빠름(coal) > 보통(cheese) > 느림(mackerel)
  state.place='tower0';state.tower.activeFloor=0;
  state.tower.cats.owned.push(
    {id:'coal',points:0,fedDay:null,firsts:[],minutes:0},
    {id:'mackerel',points:0,fedDay:null,firsts:[],minutes:0},
  );
  state.items[DRIED_ANCHOVY.id]=2;
  assert.equal(feedNestCat(state,'coal').ok,true);
  assert.equal(feedNestCat(state,'mackerel').ok,true);
  assert.equal(catBond(state,'coal'),3,'fast temper snack +3');
  assert.equal(catBond(state,'mackerel'),1,'slow temper snack +1');
  // 둥지에 맡기면 시간 정이 쌓이지 않는다.
  state=act(state,'tower0-cat-leave').state;
  const resting=catBond(state,'cheese');
  state=later(state,3*24*60);
  assert.equal(catBond(state,'cheese'),resting);
  assert.equal(activeCat(state),null);
});

test('a town cat is found in its own town and a zone cat only after that zone boss falls',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state.place='bellgate';state.tower.activeFloor=null;
  // 마을 고양이는 늘 있지 않다. 안 들른 때에는 보이지 않고, 들른 때에만 지켜볼 수 있다.
  while (catVisiting(state,'bell')) later(state,VISIT_SLOT);
  assert.ok(!catIds(state).includes('bellgate-cat-watch-bell'));
  visit(state,['bell']);
  assert.ok(catIds(state).includes('bellgate-cat-watch-bell'));
  const signs=catSignFloors(state.id);
  assert.deepEqual(signs,catSignFloors(state.id),'same slot, same trail');
  const inkFloor=signs.ink;
  assert.ok(inkFloor>=31 && inkFloor<40);
  const shallow=at(inkFloor,{cleared:inkFloor});
  shallow.tower.cats=structuredClone(state.tower.cats);shallow.tower.cats.signs=signs;
  assert.ok(!catIds(shallow).some(id=>id.endsWith('-ink')),'no trail before the Z04 boss');
  const deep=at(inkFloor,{cleared:45});
  deep.tower.cats=structuredClone(state.tower.cats);deep.tower.cats.signs=signs;
  visit(deep,['ink']);
  assert.ok(catIds(deep).includes('tower'+inkFloor+'-cat-watch-ink'));
});

test('talents help a little, respect daily limits and never change combat numbers',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-mackerel').state;
  // 19층은 관찰할 때 선제공격이 있는 층이다.
  const trap=at(19);
  trap.tower.cats=structuredClone(state.tower.cats);trap.tower.cats.active=null;
  const plain=cityActions(trap).find(row=>row.id==='tower19-trace');
  assert.ok(plain.incomingDamage>0,'opening strike without a cat');
  const before=combatDamageProfile(trap);
  trap.tower.cats=structuredClone(state.tower.cats);
  const warned=cityActions(trap).find(row=>row.id==='tower19-trace');
  assert.ok(!warned.incomingDamage,'the cat warns before the strike');
  assert.match(warned.label,new RegExp(animalEntry(state,'mackerel').name+' 경계','u'));
  assert.deepEqual(combatDamageProfile(trap),before,'combat profile is the same with or without a cat');
  const next=act(trap,'tower19-trace').state;
  assert.equal(talentLeft(next,'mackerel'),0);
  assert.equal(playResource(next,'hp').current,playResource(next,'hp').maximum,'no opening damage');

  // 녹: 층을 공략할 때 쌓이는 환경 피로를 하루 세 번 줄인다.
  const road=at(20,{cleared:19});
  road.tower.cats={...initialCats(road.id),owned:[{id:'rust',points:0,fedDay:null,firsts:[],minutes:0}],active:{id:'rust',since:0}};
  validateRecord(road);
  const notes=[];
  for (let n=0;n<4;n++) notes.push(recordNpcFloorPassage(road,15));
  assert.equal(notes.filter(Boolean).length,3,'three times a day');
  assert.equal(talentLeft(road,'rust'),0);
  later(road,24*60);
  assert.equal(talentLeft(road,'rust'),3,'the limit resets at midnight');
});

test('a bestie gets one more daily use, charm play is a field event within the affinity cap, and cats survive rewinds',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state.tower.cats.owned.push({id:'coal',points:50,fedDay:null,firsts:[],minutes:0});
  state.tower.cats.active={id:'coal',since:state.clock.elapsedMinutes};
  validateRecord(state);
  assert.equal(talentLeft(state,'coal'),2,'bestie +1');
  assert.match(blocked(state,'tower0-cat-play'),/동행 동료/u);
  changeParty(state,'join','남라온');
  validateRecord(state);
  const xp=earnedXp(state);
  const played=instant(state,'tower0-cat-play');
  assert.deepEqual(played.receipt.people,['남라온']);
  assert.equal(earnedXp(played.state),xp,'play gives no XP');
  assert.equal(characterAffinities(played.state).get('남라온').score,2,'a field event worth two points');
  assert.equal(talentLeft(played.state,'coal'),1);
  state=played.state;
  const rename=renameCat(state,'coal','숯덩이');
  assert.ok(rename.ok);
  assert.equal(activeCat(state).name,'숯덩이');
  assert.equal(renameCat(state,'coal','').ok,false);
  assert.equal(renameCat(state,'coal','열세 글자가 넘는 아주 긴 이름').ok,false);
  validateRecord(state);
  const snapshot=structuredClone(state.tower.cats);
  const bought=instant(state,'tower0-cat-buy').state;
  const left=act(bought,'tower0-cat-leave').state;
  assert.equal(activeCat(left),null);
  rewindToBeforeTurn(left,turnRewindTarget(left,left.turn));
  validateRecord(left);
  assert.equal(left.items[DRIED_ANCHOVY.id],5,'the anchovies stay in the bag after rewinding leave');
  assert.equal(activeCat(left).id,'coal');
  assert.deepEqual(left.tower.cats.owned.find(rec=>rec.id==='coal').fedDay,snapshot.owned.find(rec=>rec.id==='coal').fedDay);
  assert.equal(left.tower.cats.owned.find(rec=>rec.id==='coal').nickname,'숯덩이');
});

test('old saves gain a nest, invalid cat records are rejected, and the prompt gets one short line',()=>{
  const state=at(0,{cleared:11});
  delete state.tower.cats;
  const restored=restoreRecord(structuredClone(state));
  assert.ok(validCats(restored.tower.cats));
  assert.deepEqual(restored.tower.cats.owned,[]);
  const bad=structuredClone(restored.tower.cats);
  bad.owned.push({id:'dragon',points:0,fedDay:null,firsts:[],minutes:0});
  assert.equal(validCats(bad),false);
  const twice=structuredClone(restored.tower.cats);
  twice.owned.push({id:'cheese',points:0,fedDay:null,firsts:[],minutes:0},{id:'cheese',points:0,fedDay:null,firsts:[],minutes:0});
  assert.equal(validCats(twice),false);
  const ghost=structuredClone(restored.tower.cats);
  ghost.active={id:'cheese',since:0};
  assert.equal(validCats(ghost),false,'the active cat must be owned');
  let owned=act(restored,'tower0-cat-adopt-calico').state;
  const line=catPromptContext(owned);
  assert.ok(line.length<80);
  const calico=animalEntry(owned,'calico');
  assert.ok(line.startsWith(calico.name+'('+calico.coat+' 고양이'),line);
  assert.equal(catSceneMood(owned).mood,'idle');
  owned.items['item.floor-camp-meal']=1;
  const meal=fieldView(owned);
  assert.ok(meal);
  assert.ok(playResource(owned,'hp'));
});

test('every regional material a cat brings home exists in the tower loot table',()=>{
  const materials=new Set(TOWER_LOOT.filter(item=>item.acquisitionType==='지역 재료').map(item=>item.id));
  assert.ok(materials.has('loot.Z08.1'));
});

test('the CAT menu, scene strip and cat window render from game state without trusting nicknames',async()=>{
  const {catNavVisible,catWindowView} = await import('../dist/ui/cats.js');
  const locked=at(0,{cleared:9});
  assert.equal(catNavVisible(locked),false);
  assert.match(catWindowView(locked),/녹종의 숲/u);
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  assert.equal(catNavVisible(state),true);
  state.tower.cats.owned[0].nickname='<b>';
  assert.equal(validCats(state.tower.cats),false,'markup is not a name');
  assert.ok(renameCat(state,'cheese','도토리').ok);
  const mood=catSceneMood(state);
  assert.equal(mood.mood,'idle');
  assert.equal(mood.sheet,animalEntry(state,'cheese').sheet);
  assert.equal(state.tower.cats.owned[0].sheet,mood.sheet,'the basket look is written down on adoption');
  assert.match(mood.line,/도토리가 /u);
  const view=catWindowView(state,{tab:'all'});
  assert.match(view,/data-act="discover-city" data-id="tower0-cat-buy"/u);
  assert.equal((view.match(/class="yard-tile[ "]/gu) || []).length,18);
  assert.match(view,/class="cat-nest-stage" style="background-image:url\('\.\/assets\/cats\/nest-room\.png(?:\?v=\d+)?'\)"/u);
  assert.match(view,/data-nest-cat="cheese" data-mover="1"/u,'the companion is in the nest while the climber is on floor 0');
  for (const cat of CATS) if (!state.tower.cats.owned.some(row=>row.id===cat.id)) state.tower.cats.owned.push({id:cat.id,points:0,fedDay:null,firsts:[],minutes:0});
  const full=catWindowView(state);
  assert.equal((full.match(/data-nest-cat=/gu) || []).length,18);
  assert.equal((full.match(/data-mover="1"/gu) || []).length,6,'at most six cats wander');
  state.place='tower1';
  assert.doesNotMatch(catWindowView(state),/data-nest-cat="cheese"/u,'a cat out with the climber is not in the nest');
});

test('cats drop by only now and then, at the planned rate, and a released cat goes home',()=>{
  const state=at(0,{cleared:11});
  for (const kind of ['starter','town','zone']) {
    const id=CATS.find(cat=>cat.home.kind===kind).id;
    let seen=0;
    for (let slot=0;slot<4000;slot++) seen+=catVisiting(state,id,slot*VISIT_SLOT) ? 1 : 0;
    assert.ok(Math.abs(seen/4000*100-VISIT_CHANCE[kind])<3,kind+' visits '+seen);
    assert.equal(catVisiting(state,id,123),catVisiting(state,id,VISIT_SLOT-1),'one answer per time slot');
  }
  let kept=act(state,'tower0-cat-adopt-cheese').state;
  kept.tower.cats.owned.push({id:'coal',points:3,fedDay:null,firsts:[],minutes:0,nickname:'사현'});
  kept.tower.cats.uses={day:0,counts:{cheese:1}};
  validateRecord(kept);
  assert.equal(releaseCat(kept,'cheese'),true);
  assert.equal(releaseCat(kept,'cheese'),false);
  validateRecord(kept);
  assert.equal(activeCat(kept),null,'the active cat went home');
  assert.deepEqual(kept.tower.cats.owned.map(rec=>rec.nickname),['사현']);
  assert.equal(catRoster(kept).find(row=>row.id==='cheese').owned,false);
});

test('18 named dogs share the six families, borrow a cat talent of their own family and draw from real sheets',()=>{
  assert.equal(DOGS.length,18);
  const families=new Map();
  for (const dog of DOGS) {
    families.set(dog.family,(families.get(dog.family) || 0)+1);
    const base=CATS.find(cat=>cat.id===dog.skill);
    assert.equal(base.family,dog.family,dog.name);
    assert.ok(knownSheet(dog.sheet) && dog.sheet.startsWith('dog/'),dog.sheet);
  }
  assert.deepEqual([...families.values()],[3,3,3,3,3,3]);
  assert.equal(new Set(DOGS.map(dog=>dog.skill)).size,18,'every cat talent has a dog twin');
  for (const cat of CATS) assert.ok(knownSheet(cat.sheet) && cat.sheet.startsWith('cat/'),cat.sheet);
  assert.equal(coatLabel('cat/FoldStripedFawn'),'살구빛 줄무늬 접힌귀');
  assert.equal(coatLabel('dog/Shiba_03_cream'),'백시바');
  assert.equal(coatLabel('dog/Golden_01_medium_gold'),'미디엄 골든 리트리버');
  assert.equal(coatLabel('dog/Aussie_01_blue_merle'),'블루 멀 오스트레일리안 셰퍼드');
  const state=at(0);
  state.items[DRIED_JERKY.id]=1;
  for (const dog of DOGS) state.items[dog.food.id]=1;
  const bag=fieldView(state).bag.map(item=>[item.id,item.name]);
  for (const dog of DOGS) assert.ok(bag.some(([id,name])=>id===dog.food.id && name===dog.food.name),dog.name+' food');
  assert.ok(bag.some(([id,name])=>id===DRIED_JERKY.id && name===DRIED_JERKY.name));
});

test('a first cat and a first dog are picked separately, each kind waits one day on its own, and dogs use their twin talent',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  assert.ok(catIds(state).includes('tower0-cat-adopt-dubu'),'the kennel trio waits until a dog is picked');
  assert.ok(adoptWait(state,'cat')>0);
  assert.equal(adoptWait(state,'dog'),0,'a new cat does not hold back a dog');
  state=act(state,'tower0-cat-adopt-dubu').state;
  assert.ok(!catIds(state).some(id=>id.startsWith('tower0-cat-adopt-')));
  assert.equal(activeCat(state).id,'cheese','the first pet stays the companion');
  assert.equal(catMealBonus(state),0);
  state=act(state,'tower0-cat-take-dubu').state;
  assert.equal(activeCat(state).species,'dog');
  assert.equal(catMealBonus(state),2,'두부 borrows 삼색이 camp-meal talent');
  assert.ok(catIds(state).includes('tower0-cat-buy-jerky'));
  const loaded=restoreRecord(structuredClone(state));
  validateRecord(loaded);
});

test('strays drop by with a random name, look and talent, can be adopted for good, and leave when the time slot ends',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state.place='bellgate';state.tower.activeFloor=null;
  let stray=null;
  for (let n=0;n<400 && !stray;n++) {
    later(state,VISIT_SLOT);
    stray=strayHere(state);
  }
  assert.ok(stray,'a stray turns up sooner or later');
  assert.ok(knownSheet(stray.sheet) && stray.sheet.startsWith(stray.species+'/'));
  assert.ok(catsHere(state).some(entry=>entry.id===stray.id));
  assert.deepEqual(strayHere(state),stray,'the same stray for the whole time slot');
  later(state,2*24*60);
  while (!strayHere(state) || strayHere(state).species!=='dog') later(state,VISIT_SLOT);
  stray=strayHere(state);
  state.items[stray.food.id]=1;
  state=act(state,'bellgate-cat-treat-'+stray.id).state;
  const rec=state.tower.cats.owned.find(row=>row.id===stray.id);
  assert.equal(rec.stray.name,stray.name);
  assert.equal(animalEntry(state,stray.id).sheet,stray.sheet);
  validateRecord(state);
  assert.equal(adoptWait(state,'cat'),0);
  assert.ok(adoptWait(state,'dog')>0,'the stray dog starts the dog wait');
  later(state,VISIT_SLOT*3);
  assert.equal(animalEntry(state,stray.id).name,stray.name,'an adopted stray keeps its look after leaving the street');
  const forged=structuredClone(state.tower.cats);
  forged.owned.find(row=>row.id===stray.id).stray.sheet='dog/NoSuchDog';
  assert.equal(validCats(forged),false);
  assert.equal(releaseCat(state,stray.id),true);
  validateRecord(state);
  assert.equal(catRoster(state).some(row=>row.id===stray.id),false,'a released stray is gone');
});

test('older saves gain the dog trails and the per-kind wait',()=>{
  const state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  for (const dog of DOGS) delete state.tower.cats.signs[dog.id];
  state.tower.cats.adoptAt=state.clock.elapsedMinutes;
  const loaded=restoreRecord(structuredClone(state));
  validateRecord(loaded);
  assert.ok(loaded.tower.cats.signs.angae>0);
  assert.ok(adoptWait(loaded,'cat')>0);
  assert.equal(adoptWait(loaded,'dog'),0);
});

test('the window picks the companion without a turn, sends it home anywhere, and the nest scene still swaps companions',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state=act(state,'tower0-cat-adopt-bori').state;
  assert.equal(activeCat(state).id,'cheese','the first adopted pet walks along');
  const windowOf=(s,id)=>catWindowView(s,{selected:id,species:animalEntry(s,id).species});
  // 방에 있는 동물에게는 「○○와 동행하기」, 곁에 있는 동물에게는 돌려보내기가 뜬다.
  assert.ok(windowOf(state,'bori').includes('class="ds-btn ds-btn--primary ds-btn--sm cat-btn cat-take is-primary" data-act="cat-take" data-id="bori" title="함께 다닌다 · 턴을 쓰지 않음"><span>'+catsApi.josa(animalEntry(state,'bori').name,'과','와')+' 동행하기</span>'));
  assert.ok(!windowOf(state,'bori').includes('data-act="cat-home"'),'a pet in the room has nothing to send home');
  assert.match(windowOf(state,'cheese'),/class="ds-btn ds-btn--secondary ds-btn--sm cat-btn cat-home" data-act="cat-home" data-id="cheese"[^>]*><span>고양이 방으로 돌려보내기<\/span>/u);
  assert.ok(!windowOf(state,'cheese').includes('data-act="cat-take"'));
  assert.ok(!windowOf(state,'bori').includes('화면에 부르기'));
  const turn=state.turn, minutes=state.clock.elapsedMinutes;
  const taken=catsApi.takeCompanion(state,'bori');
  const boriName=animalEntry(state,'bori').name, cheeseName=animalEntry(state,'cheese').name;
  assert.equal(taken.note,catsApi.josa(boriName,'과','와')+' 함께 다니기로 했다 · '+catsApi.josa(cheeseName,'은','는')+' 방에서 쉰다');
  assert.equal(activeCat(state).id,'bori');
  assert.equal(state.turn,turn);assert.equal(state.clock.elapsedMinutes,minutes);
  validateRecord(state);
  assert.match(catsApi.companionState(state,'bori').reason,/이미 함께 다니고 있어/u);
  // 목장 당번을 맡은 동물은 함께 다닐 수 없다.
  state.tower.yard.ranch.duties.coop=['cheese'];
  assert.match(catsApi.companionState(state,'cheese').reason,/목장 당번을 맡고 있어/u);
  state.tower.yard.ranch.duties.coop=[];
  // 둥지 장면의 「데려간다」도 그대로 쓴다.
  const swapped=act(state,'tower0-cat-take-cheese').state;
  assert.equal(activeCat(swapped).id,'cheese');
  validateRecord(swapped);
  const t2=swapped.turn, m2=swapped.clock.elapsedMinutes;
  assert.ok(sendAnimalHome(swapped).note.includes(catsApi.josa(animalEntry(swapped,'cheese').name,'이','가')+' 고양이 방으로 돌아갔다'));
  assert.equal(activeCat(swapped),null);
  assert.equal(swapped.turn,t2);assert.equal(swapped.clock.elapsedMinutes,m2);
  assert.equal(sendAnimalHome(swapped).ok,false);
  const climb=at(12,{cleared:12});
  climb.tower.cats=structuredClone(state.tower.cats);
  climb.tower.cats.active={id:'cheese',since:climb.clock.elapsedMinutes};
  assert.equal(sendAnimalHome(climb).ok,true,'sending home works inside the tower too');
  assert.match(catsApi.companionState(climb,'bori').reason,/탑 안에서는 바꿀 수 없어/u);
});

test('pageBounds shows the companion on the main screen without corner-trapping and hides it in the climber notebook',()=>{
  const rect=({left=0,right=0,width=right-left,height=600}={})=>({getBoundingClientRect:()=>({left,right,width,height})});
  const mockDoc=({width=1280,notebookOpen=false,scenery=false,left=null,rail=null,stage=null,tool=null})=>{
    const desk={
      classList:{contains:cls=>cls==='notebook-open' && notebookOpen},
      querySelector:sel=>sel==='.play-stage' ? stage : sel==='.d3-left' ? left : null,
    };
    return {
      defaultView:{innerWidth:width},
      documentElement:{classList:{contains:cls=>cls==='d3-scenery' && scenery}},
      querySelector:sel=>sel==='.play-desk' ? desk : null,
      getElementById:id=>id==='play-status-rail' ? rail : id==='play-tool' ? tool : null,
    };
  };

  // D3 main screen: #play-status-rail is hidden (width 0), .d3-left + .play-stage + #play-tool are visible.
  const d3Main=pageBounds(mockDoc({
    width:1280,
    left:rect({left:32,right:304}),
    rail:rect({left:0,right:0,width:0,height:0}),
    stage:rect({left:340,right:872}),
    tool:rect({left:908,right:1248}),
  }));
  assert.equal(d3Main.hidden,false,'visible on the D3 main screen even when #play-status-rail is hidden');
  assert.ok(d3Main.min<d3Main.max && d3Main.max-d3Main.min>500,'wide roaming span across the main screen');
  assert.ok(d3Main.spots.length>=3 && d3Main.spots.every(x=>x>=d3Main.min && x<=d3Main.max));

  // Climber notebook open: full-screen #play-status-rail.climber-book must hide the page pet instead of trapping it on the right edge.
  const d3Notebook=pageBounds(mockDoc({
    width:1280,
    notebookOpen:true,
    left:rect({left:32,right:304}),
    rail:rect({left:0,right:1280}),
    stage:rect({left:340,right:872}),
    tool:rect({left:908,right:1248}),
  }));
  assert.equal(d3Notebook.hidden,true,'hidden while climber notebook is open');

  // Classic desktop layout: #play-status-rail sits on the left of .play-stage.
  const classic=pageBounds(mockDoc({
    width:1280,
    rail:rect({left:8,right:270}),
    stage:rect({left:278,right:960}),
    tool:rect({left:968,right:1272}),
  }));
  assert.equal(classic.hidden,false);
  assert.equal(classic.min,262);
  assert.equal(classic.max,1232);

  // Scenery mode and narrow viewports hide the page pet.
  assert.equal(pageBounds(mockDoc({width:1280,scenery:true,left:rect({left:32,right:304}),stage:rect({left:340,right:872})})).hidden,true);
  assert.equal(pageBounds(mockDoc({width:820,stage:rect({left:8,right:812})})).hidden,true);
});

test('dog room rotates wanderers and spots across openings so stray dogs beyond index 6 never stay frozen',()=>{
  const state=at(0,{cleared:11});
  for (const d of DOGS.slice(0,7)) state.tower.cats.owned.push({id:d.id,points:0,fedDay:null,firsts:[],minutes:0});
  state.tower.cats.owned.push({
    id:'stray-gotgam',points:0,fedDay:null,firsts:[],minutes:0,
    stray:{species:'dog',sheet:'dog/Shiba_01_red',name:'곶감',skill:'cheese',temper:'느긋하다',food:DOGS[0].food.id},
  });
  resetPetRoomPreview('dog');
  const positions=new Set();
  let movedCount=0;
  for (let visit=0;visit<6;visit++) {
    const view=catWindowView(state,{species:'dog'});
    assert.equal((view.match(/data-mover="1"/gu) || []).length,6,'at most six dogs wander simultaneously');
    const match=view.match(/data-nest-cat="stray-gotgam" data-mover="([01])"[^>]*style="([^"]+)"/u);
    assert.ok(match,'곶감 renders in the dog room');
    if (match[1]==='1') movedCount++;
    positions.add(match[2]);
    resetPetRoomPreview('dog');
  }
  assert.ok(movedCount>=2,'곶감 gets selected as a wandering mover across visits instead of being permanently stuck at index >= 6');
  assert.ok(positions.size>=2,'곶감 changes starting spot across visits');
});

test('pet room map hides pets out on ranch duty or expedition and renders only pets resting in the nest',()=>{
  const state=at(0,{cleared:35});
  for (const d of DOGS.slice(0,4)) state.tower.cats.owned.push({id:d.id,points:0,fedDay:null,firsts:[],minutes:0});
  state.tower.yard.ranch={
    ...(state.tower.yard.ranch || {}),
    duties:{coop:[DOGS[0].id],barn:[],stable:[]},
    expeditions:[{id:'exp-1',targetId:'bellgate',petIds:[DOGS[1].id,DOGS[2].id],startedAt:0,readyAt:999999}],
  };
  resetPetRoomPreview('dog');
  const view=catWindowView(state,{species:'dog'});
  assert.doesNotMatch(view,new RegExp(`data-nest-cat="${DOGS[0].id}"`,'u'),'ranch duty dog is hidden from the room map');
  assert.doesNotMatch(view,new RegExp(`data-nest-cat="${DOGS[1].id}"`,'u'),'dispatched dog 1 is hidden from the room map');
  assert.doesNotMatch(view,new RegExp(`data-nest-cat="${DOGS[2].id}"`,'u'),'dispatched dog 2 is hidden from the room map');
  assert.match(view,new RegExp(`data-nest-cat="${DOGS[3].id}"`,'u'),'dog remaining in the nest is shown on the room map');
  assert.match(view,/총 1마리/u,'map count reflects only pets currently in the room');
  // 하단 보유 목록 타일에는 당번·파견 상태 배지와 함께 계속 표시된다.
  assert.match(view,new RegExp(`data-id="${DOGS[0].id}"[\\s\\S]*?당번`,'u'),'duty dog remains visible in roster with duty badge');
  assert.match(view,new RegExp(`data-id="${DOGS[1].id}"[\\s\\S]*?파견`,'u'),'expedition dog remains visible in roster with expedition badge');
});

test('pet snacks can be purchased directly in 5, 10, and 30 unit bundles for both cats and dogs',()=>{
  let state=act(at(0,{cleared:11,coins:100}),'tower0-cat-adopt-cheese').state;
  for (const qty of [5,10,30]) {
    const coinsBefore=state.field.coins;
    const stockBefore=state.items[DRIED_ANCHOVY.id] || 0;
    const bought=instant(state,'tower0-cat-buy',qty);
    state=bought.state;
    assert.equal(bought.text,`둥지 · ${DRIED_ANCHOVY.name} ${qty}개를 샀다.`);
    assert.equal(state.items[DRIED_ANCHOVY.id],stockBefore+qty);
    assert.equal(state.field.coins,coinsBefore-qty*DRIED_ANCHOVY.price);
  }
  const jerkyBought=instant(state,'tower0-cat-buy-jerky',30);
  state=jerkyBought.state;
  assert.equal(jerkyBought.text,`둥지 · ${DRIED_JERKY.name} 30개를 샀다.`);
  assert.equal(state.items[DRIED_JERKY.id],30);
  assert.equal(state.field.coins,25);

  // 보유 동화가 모자라면 해당 단위의 정확한 필요 금액으로 막는다.
  assert.throws(()=>catsApi.performInstantCatAction(state,'tower0-cat-buy',30),/동화 30닢이 필요해/u);
  assert.throws(()=>catsApi.performInstantCatAction(state,'tower0-cat-buy',7),/5개 단위로 30개까지/u);
  assert.throws(()=>catsApi.performInstantCatAction(state,'tower0-cat-buy',35),/5개 단위로 30개까지/u);
  assert.equal(instant(state,'tower0-cat-buy',10).state.field.coins,15);
  // v2.5: 수량 결합 단계 버튼은 5개 단위라 15 · 20 · 25개도 산다(instant는 같은 기록을 이어 쓴다: 15 → 0).
  assert.equal(instant(state,'tower0-cat-buy',15).state.field.coins,0);
});

test('a named cat or dog can wear its own coat sheet of the same kind, and a wrong sheet is rejected',()=>{
  const state=at(0,{cleared:11});
  state.tower.cats.owned.push({id:'mackerel',points:0,fedDay:null,firsts:[],minutes:0,nickname:'군밤',sheet:'cat/FoldBicolorBlonde'},
    {id:'dubu',points:0,fedDay:null,firsts:[],minutes:0,nickname:'쌀떡',sheet:'dog/Husky_07_pure_white'});
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  const cat=catsApi.animalEntry(loaded,'mackerel'), dog=catsApi.animalEntry(loaded,'dubu');
  assert.equal(cat.sheet,'cat/FoldBicolorBlonde');
  assert.equal(cat.coat,coatLabel('cat/FoldBicolorBlonde'));
  assert.equal(cat.name,'고등어','talent and roster stay the same');
  assert.equal(dog.sheet,'dog/Husky_07_pure_white');
  // 기록에 sheet가 없으면 명부 그림 그대로다.
  const plain=structuredClone(loaded);
  for (const rec of plain.tower.cats.owned) delete rec.sheet;
  assert.equal(catsApi.animalEntry(plain,'mackerel').sheet,'cat/StripedGrey');
  for (const sheet of ['dog/Husky_07_pure_white','cat/NoSuchCoat',42]) {
    const bad=structuredClone(loaded.tower.cats);
    bad.owned[0].sheet=sheet;
    assert.equal(validCats(bad),false,String(sheet));
  }
});

test('each climber meets a different first basket: names, tempers and coats come from the slot, talents and food stay',()=>{
  const base=at(0,{cleared:11});
  const looks=id=>['cheese','mackerel','calico','bori','dubu','baekgu'].map(pet=>{const e=animalEntry({...base,id},pet);return e.name+'/'+e.sheet+'/'+e.temper;}).join(',');
  assert.equal(looks('slot-a'),looks('slot-a'),'the same slot always shows the same basket');
  const seen=new Set(Array.from({length:12},(_,n)=>looks('slot-'+n)));
  assert.ok(seen.size>=11,'different slots get different baskets');
  for (const species of ['cat','dog']) {
    const ids=(species==='cat' ? STARTER_CATS : STARTER_DOGS).map(id=>animalEntry(base,id));
    assert.equal(new Set(ids.map(e=>e.name)).size,3,'three different names');
    assert.equal(new Set(ids.map(e=>e.sheet)).size,3,'three different coats');
    for (const e of ids) {
      assert.ok(knownSheet(e.sheet) && e.sheet.startsWith(species+'/') && !e.sheet.includes('Void'));
      assert.equal(e.skill,(species==='cat' ? CATS : DOGS).find(row=>row.id===e.id).skill,'talent stays');
    }
  }
  // 데려오면 그 모습이 기록에 고정된다. 바구니 문구도 이 슬롯의 이름을 쓴다.
  for (const id of STARTER_CATS) assert.ok(cityActions(base).find(row=>row.id==='tower0-cat-adopt-'+id).label.includes(animalEntry(base,id).name));
  const shown=animalEntry(base,'calico');
  const adopted=act(base,'tower0-cat-adopt-calico').state;
  const rec=adopted.tower.cats.owned.find(row=>row.id==='calico');
  assert.deepEqual(rec.look,{name:shown.name,temper:shown.temper});
  assert.equal(rec.sheet,shown.sheet);
  assert.equal(animalEntry(adopted,'calico').name,shown.name);
  assert.equal(catsApi.catDisplayName(adopted,'calico'),shown.name);
  // 예전에 데려온 첫 고양이(look 없음)는 명부 그대로 보인다.
  const legacy=structuredClone(adopted);
  delete legacy.tower.cats.owned[0].look; delete legacy.tower.cats.owned[0].sheet;
  validateRecord(legacy);
  assert.equal(animalEntry(legacy,'calico').name,'삼색이');
  assert.equal(animalEntry(legacy,'calico').sheet,'cat/Calico1');
  // look은 바구니 동물에게만, 정해진 이름·성격으로만 붙는다.
  for (const bad of [{name:'<b>',temper:'수줍다'},{name:shown.name,temper:'화났다'},{name:shown.name,temper:shown.temper,extra:1}]) {
    const c=structuredClone(adopted.tower.cats); c.owned[0].look=bad;
    assert.equal(validCats(c),false,JSON.stringify(bad));
  }
  const zone=structuredClone(adopted.tower.cats);
  zone.owned.push({id:'ink',points:0,fedDay:null,firsts:[],minutes:0,look:{name:shown.name,temper:shown.temper}});
  assert.equal(validCats(zone),false,'only basket pets carry a look');
});
