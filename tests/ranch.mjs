import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {changePlayResource} from '../dist/game/play-resources.js';
import {setHousemate} from '../dist/game/yard.js';
import {CAT_FAMILIES} from '../dist/game/cat-data.js';
import {catHarvest,catMealBonus,catOpeningWarning,catPassageRelief,catRestBonus,catSignFloors,DUTY_TEXT} from '../dist/game/cats.js';
import {RANCH_ALL_BREEDS,RANCH_HAY,RANCH_OPEN_FLOOR,DAY_MIN,BABY_GROW_MIN,INCUBATE_MIN,sheepWoolColor} from '../dist/game/ranch-data.js';
import {
  adoptLivestock,animalStatus,assignDutyPet,buyHay,claimAllRanchAging,claimExpedition,claimIncubation,claimRanchAging,equipHorseTack,
  feedLivestock,harvestLivestock,processRanchRecipe,ranchBossDropOnClear,ranchHorseSavedMinutes,
  ranchMount,ranchMounts,ranchOpen,ranchPromptContext,ranchReadyCount,ranchTravelReduction,
  removeDutyPet,renameLivestock,selectRanchMount,sellLivestock,startExpedition,startIncubation,startRanchAging,upgradeFacility,validRanch,
} from '../dist/game/ranch.js';
import {backyardWindowView} from '../dist/ui/yard.js';

function at(cleared,{place='tower0',coins=500}={}) {
  const state=createGame({name:'목장 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  const floor=/^tower(\d+)$/u.exec(place);
  state.place=place;
  state.visited=[...new Set([...state.visited,'bellgate','orchardfold',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor ? Number(floor[1]) : null,
    highestFloor:cleared+1,exploredFloors:floors,clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=coins;
  state.id='ranch-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  validateRecord(state);
  return state;
}

const later=(state,min)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+min};return state;};

test('12 animal traits use species-neutral labels and each has a distinct backyard/ranch duty',()=>{
  const keys=Object.keys(CAT_FAMILIES);
  assert.equal(keys.length,12);
  for (const k of keys) {
    assert.ok(!CAT_FAMILIES[k].label.endsWith('냥'),`neutral label expected for ${k}: ${CAT_FAMILIES[k].label}`);
    assert.ok(typeof DUTY_TEXT[k]==='string' && DUTY_TEXT[k].length>5,`duty text missing for ${k}`);
  }
});

test('all 122 ranch breeds and horse tack overlays map to real PNG files',()=>{
  const root=path.resolve('dist/assets/ranch');
  assert.equal(RANCH_ALL_BREEDS.length,122);
  for (const b of RANCH_ALL_BREEDS) {
    assert.ok(fs.existsSync(path.join(root,b.sheet+'.png')),'missing sheet '+b.sheet);
    if (b.baby) assert.ok(fs.existsSync(path.join(root,b.baby+'.png')),'missing baby '+b.baby);
    if (b.sheared) assert.ok(fs.existsSync(path.join(root,b.sheared+'.png')),'missing sheared '+b.sheared);
    if (b.egg) assert.ok(fs.existsSync(path.join(root,b.egg+'.png')),'missing egg '+b.egg);
  }
  assert.ok(fs.existsSync(path.join(root,'horse/Tack/Bridle.png')));
  assert.ok(fs.existsSync(path.join(root,'horse/Tack/Saddle.png')));
});

test('ranch opens at floor 15, grows babies, shears sheep, crafts mayo/cloth, and equips horse tack',()=>{
  const locked=at(10);
  assert.equal(ranchOpen(locked),false);
  const state=at(RANCH_OPEN_FLOOR,{coins:1000});
  assert.equal(ranchOpen(state),true);

  assert.equal(upgradeFacility(state,'barn').ok,true);
  assert.equal(upgradeFacility(state,'stable').ok,true);
  assert.equal(buyHay(state,10).ok,true);

  const c=adoptLivestock(state,'chicken','Orpington');
  const s=adoptLivestock(state,'sheep','Balwen');
  const h=adoptLivestock(state,'horse','DappleGrey');
  assert.ok(c.ok && s.ok && h.ok);
  assert.equal(animalStatus(state,c.animal).isBaby,true);
  assert.equal(feedLivestock(state,c.animal.uid).ok,true);

  // 성장 후 수확
  later(state,BABY_GROW_MIN+2*DAY_MIN);
  assert.equal(animalStatus(state,c.animal).produceReady,true);
  assert.equal(animalStatus(state,s.animal).produceReady,true);
  assert.ok(ranchReadyCount(state)>=2);

  assert.equal(harvestLivestock(state,c.animal.uid).ok,true);
  assert.equal(harvestLivestock(state,s.animal.uid).ok,true);
  assert.equal(animalStatus(state,s.animal).sheared,true);
  assert.ok((state.items['item.ranch.egg'] || 0)>=1);
  assert.ok((state.items['item.ranch.wool.black'] || 0)>=1);

  // 가공: 치킨 마요네즈
  assert.equal(processRanchRecipe(state,'chicken-mayo').ok,true);
  assert.ok((state.items['item.ranch.chicken-mayo'] || 0)>=1);

  // 마구간 이동 단축 & 마구 장착
  const baseRed=ranchTravelReduction(state);
  assert.ok(baseRed>=0.12);
  state.items['item.ranch.bridle']=1;
  state.items['item.ranch.saddle']=1;
  assert.equal(equipHorseTack(state,h.animal.uid,'bridle').ok,true);
  assert.equal(equipHorseTack(state,h.animal.uid,'saddle').ok,true);
  assert.ok(ranchTravelReduction(state)>baseRed);

  validateRecord(state);
  const restored=restoreRecord(structuredClone(state));
  validateRecord(restored);
});

test('dino egg incubates into a dino, and idle pets can be assigned to ranch duties or expeditions',()=>{
  const state=at(20,{coins:500});
  state.items['item.ranch.dino-egg']=1;
  assert.equal(startIncubation(state,'Dragon').ok,true);
  later(state,INCUBATE_MIN);
  const hatched=claimIncubation(state);
  assert.equal(hatched.ok,true);
  assert.equal(hatched.animal.species,'dino');
  assert.equal(hatched.animal.breed,'Dragon');

  // 강아지·고양이 4마리 보유 (1마리 동행, 1마리 당번, 2마리 파견)
  state.tower.cats.owned=[
    {id:'cheese',points:5,fedDay:null,firsts:[],minutes:0},
    {id:'bori',points:5,fedDay:null,firsts:[],minutes:0},
    {id:'coal',points:5,fedDay:null,firsts:[],minutes:0},
    {id:'rust',points:5,fedDay:null,firsts:[],minutes:0},
  ];
  state.tower.cats.active={id:'cheese',since:0};

  // 동행 중인 동물은 당번 배치 불가
  assert.equal(assignDutyPet(state,'coop','cheese').ok,false);
  assert.equal(assignDutyPet(state,'coop','bori').ok,true);
  // 당번 중인 동물은 파견 불가
  assert.equal(startExpedition(state,'bellgate',['bori','coal']).ok,false);

  const exp=startExpedition(state,'bellgate',['coal','rust']);
  assert.equal(exp.ok,true);
  later(state,12*60);
  const claimed=claimExpedition(state,exp.expedition.id);
  assert.equal(claimed.ok,true);
  assert.ok((state.items[RANCH_HAY.id] || 0)>=3);

  assert.equal(removeDutyPet(state,'bori').ok,true);
  assert.equal(validRanch({v:99}),false);

  const html=backyardWindowView(state,{tab:'ranch'});
  assert.ok(html.includes('목장 방목장'));
  assert.ok(html.includes('Dragon'));
});

test('stable horse shortens outside town travel, boss clears drop dino eggs, and prompt context summarises ranch',()=>{
  const base=at(20,{place:'bellgate',coins:500});
  const baseBefore=base.clock.elapsedMinutes;
  moveTo(base,'orchardfold');
  const walkMinutes=base.clock.elapsedMinutes-baseBefore;

  const mounted=at(20,{place:'bellgate',coins:500});
  assert.equal(upgradeFacility(mounted,'stable').ok,true);
  assert.equal(adoptLivestock(mounted,'horse','DappleGrey','번개').ok,true);
  assert.equal(ranchHorseSavedMinutes(mounted,'tower1','tower2',60),0);
  const before=mounted.clock.elapsedMinutes;
  moveTo(mounted,'orchardfold');
  const rideMinutes=mounted.clock.elapsedMinutes-before;
  assert.ok(rideMinutes<walkMinutes,`expected mounted travel (${rideMinutes}) < walk (${walkMinutes})`);
  validateRecord(mounted);

  // 보스층 70 공략 시 공룡·용 알 드롭, 일반층은 미드롭
  assert.equal(ranchBossDropOnClear(mounted,25),'');
  const note=ranchBossDropOnClear(mounted,70);
  assert.ok(note.includes('공룡·용 알'));
  assert.equal(mounted.items['item.ranch.dino-egg'],1);

  // AI 프롬프트 1줄 요약: 바깥에서는 노출, 탑 내부에서는 숨김
  const ctx=ranchPromptContext(mounted);
  assert.ok(ctx && ctx.includes('번개'));
  mounted.place='tower5';
  assert.equal(ranchPromptContext(mounted),null);
});

test('the chosen mount supplies its own name and tack to roleplay and survives reload',()=>{
  const state=at(20,{place:'bellgate',coins:1500});
  assert.ok(upgradeFacility(state,'stable').ok);
  assert.ok(upgradeFacility(state,'stable').ok);
  const first=adoptLivestock(state,'horse','DappleGrey','번개').animal;
  const second=adoptLivestock(state,'horse','Shire','안개').animal;
  const chicken=adoptLivestock(state,'chicken','Orpington').animal;
  assert.equal(ranchMount(restoreRecord(structuredClone(state))).uid,first.uid);

  const invalid=structuredClone(state);
  invalid.tower.yard.ranch.mountUid=chicken.uid;
  assert.equal(validRanch(invalid.tower.yard.ranch),false);
  assert.equal(ranchMount(restoreRecord(invalid)).uid,first.uid);
  assert.equal(selectRanchMount(state,chicken.uid).ok,false);
  state.items['item.ranch.saddle']=1;
  assert.ok(equipHorseTack(state,second.uid,'saddle').ok);
  const reduction=ranchTravelReduction(state);
  const turn=state.turn, clock=structuredClone(state.clock);
  assert.ok(selectRanchMount(state,second.uid).ok);
  assert.equal(state.turn,turn);
  assert.deepEqual(state.clock,clock);
  assert.equal(ranchTravelReduction(state),reduction);

  const restored=restoreRecord(structuredClone(state));
  assert.equal(ranchMount(restored).uid,second.uid);
  assert.ok(renameLivestock(restored,second.uid,'은빛').ok);
  advanceScene(restored,{kind:'move',place:'orchardfold',expectedTurn:restored.turn},true);
  const staged=restoreRecord(structuredClone(restored));
  const id=staged.pendingReply.id;
  const {ranch}=JSON.parse(buildSceneRequest(staged,id).prompt);
  assert.match(ranch,/이동할 때 타는 말 은빛\(Shire·마구 장착\)/u);
  assert.doesNotMatch(ranch,/번개/u);
  assert.equal(selectRanchMount(staged,first.uid).ok,false);
  finishScene(staged,id);
  assert.equal(ranchMount(staged).uid,second.uid);
  assert.ok(sellLivestock(staged,second.uid).ok);
  assert.equal(ranchMount(staged).uid,first.uid);
  assert.equal(staged.tower.yard.ranch.mountUid,undefined);
  assert.ok(sellLivestock(staged,first.uid).ok);
  assert.equal(ranchMount(staged),null);
  validateRecord(staged);
});

test('RP preserves each rider’s chosen horse and includes the housemate’s mount only when present',()=>{
  let state=at(20,{place:'bellgate',coins:1500});
  assert.ok(upgradeFacility(state,'stable').ok && upgradeFacility(state,'stable').ok);
  const first=adoptLivestock(state,'horse','DappleGrey','번개').animal;
  const second=adoptLivestock(state,'horse','Shire','안개').animal;
  assert.equal(selectRanchMount(state,first.uid,'housemate').ok,false);
  setHousemate(state,'꽃소리');
  assert.equal(selectRanchMount(state,first.uid,'housemate').ok,false,'the default player mount is already in use');
  assert.ok(selectRanchMount(state,second.uid).ok);
  assert.ok(selectRanchMount(state,first.uid,'housemate').ok);
  assert.equal(selectRanchMount(state,first.uid).ok,false);
  assert.equal(selectRanchMount(state,second.uid,'housemate').ok,false);
  state.items['item.ranch.bridle']=1;
  assert.ok(equipHorseTack(state,first.uid,'bridle').ok);

  state=restoreRecord(structuredClone(state));
  assert.equal(ranchMounts(state).player.uid,second.uid);
  assert.equal(ranchMounts(state).housemate.uid,first.uid);
  const scene=action=>{
    advanceScene(state,{...action,expectedTurn:state.turn},true);
    state=restoreRecord(structuredClone(state));
    const id=state.pendingReply.id;
    const prompt=JSON.parse(buildSceneRequest(state,id).prompt);
    finishScene(state,id);
    return prompt;
  };
  assert.doesNotMatch(scene({kind:'act',text:'가방을 정리한다.'}).ranch,/꽃소리|번개/u);
  assert.ok(changeParty(state,'meet','꽃소리'));
  const together=scene({kind:'act',text:'말을 살펴본다.'});
  assert.match(together.ranch,/목장 검수의 탈것 안개\(Shire\)/u);
  assert.match(together.ranch,/꽃소리의 탈것 번개\(DappleGrey·마구 장착\)/u);
  const leaving=scene({kind:'move',place:'orchardfold'});
  assert.ok(!leaving.roster.present.includes('꽃소리'));
  assert.doesNotMatch(leaving.ranch,/꽃소리|번개/u);
  assert.ok(changeParty(state,'join','꽃소리'));
  const riding=scene({kind:'move',place:'bellgate'});
  assert.deepEqual(riding.roster.travellers,['꽃소리']);
  assert.match(riding.ranch,/꽃소리의 탈것 번개/u);
});

test('clearing a rider, changing housemates, and selling a mount release its assignment',()=>{
  const state=at(20,{coins:1500});
  assert.ok(upgradeFacility(state,'stable').ok && upgradeFacility(state,'stable').ok);
  const player=adoptLivestock(state,'horse','DappleGrey','번개').animal;
  const mate=adoptLivestock(state,'horse','Shire','안개').animal;
  setHousemate(state,'꽃소리');
  assert.ok(selectRanchMount(state,mate.uid,'housemate').ok);
  assert.ok(selectRanchMount(state,null,'housemate').ok);
  assert.equal(ranchMounts(state).housemate,null);
  assert.ok(selectRanchMount(state,mate.uid,'housemate').ok);

  const stale=structuredClone(state);
  stale.tower.yard.home.mate='누리';
  assert.equal(restoreRecord(stale).tower.yard.ranch.housemateMount,undefined);
  setHousemate(state,'누리');
  assert.equal(ranchMounts(state).housemate,null);
  assert.ok(selectRanchMount(state,mate.uid,'housemate').ok);
  assert.ok(sellLivestock(state,player.uid).ok);
  assert.equal(ranchMounts(state).player,null,'the fallback must leave the housemate’s horse with its rider');
  assert.ok(sellLivestock(state,mate.uid).ok);
  assert.equal(state.tower.yard.ranch.housemateMount,undefined);
  validateRecord(state);
});

test('same-breed horses adopted at the same minute stay individually selectable after a sale',()=>{
  const state=at(20,{coins:1500});
  assert.ok(upgradeFacility(state,'stable').ok);
  assert.ok(upgradeFacility(state,'stable').ok);
  const first=adoptLivestock(state,'horse','DappleGrey','번개').animal;
  const second=adoptLivestock(state,'horse','DappleGrey','안개').animal;
  assert.ok(sellLivestock(state,first.uid).ok);
  const third=adoptLivestock(state,'horse','DappleGrey','구름').animal;
  assert.notEqual(third.uid,second.uid);
  assert.ok(selectRanchMount(state,third.uid).ok);
  assert.equal(ranchMount(state).name,'구름');

  const legacy=structuredClone(state);
  delete legacy.tower.yard.ranch.mountUid;
  legacy.tower.yard.ranch.animals[1].uid=second.uid;
  const restored=restoreRecord(legacy);
  const [restoredSecond,restoredThird]=restored.tower.yard.ranch.animals;
  assert.equal(restoredSecond.uid,second.uid);
  assert.notEqual(restoredThird.uid,restoredSecond.uid);
  assert.ok(selectRanchMount(restored,restoredThird.uid).ok);
  assert.equal(ranchMount(restored).name,'구름');
});

test('6 new ranch traits trigger their active expedition talents when accompanying the climber',()=>{
  const makeStray=(id,skill)=>({
    id,points:3,fedDay:null,firsts:[],minutes:0,
    stray:{species:'dog',sheet:'dog/Collie_01_black_white',name:'뭉치',skill,temper:'씩씩하다',food:'item.town.smoked-jerky'},
  });
  const state=at(20,{place:'tower1',coins:100});
  const sForager=makeStray('s00001','forager');
  const sArtisan=makeStray('s00002','artisan');
  const sBrooder=makeStray('s00003','brooder');
  const sHerder=makeStray('s00004','herder');
  const sWatch=makeStray('s00005','watch');
  state.tower.cats.owned=[sForager,sArtisan,sBrooder,sHerder,sWatch];

  // forager: 채집 시 추가 보상 1개
  state.tower.cats.active={id:sForager.id,since:0};
  const harvested=catHarvest(state,{id:'g1',rewards:[{id:'item.ranch.egg',name:'목장 달걀'}],receipt:'채집',prose:'채집했다.'});
  assert.equal(harvested.rewards.length,2);

  // artisan: 야영식 회복 +2
  state.tower.cats.active={id:sArtisan.id,since:0};
  assert.equal(catMealBonus(state),2);

  // brooder: 쉼터 MP 회복 보너스
  state.tower.cats.active={id:sBrooder.id,since:0};
  changePlayResource(state,'mp',-10);
  assert.ok(catRestBonus(state).includes('MP +'));

  // herder: 층 이동 환경 피로 −1
  state.tower.cats.active={id:sHerder.id,since:0};
  const exp={fatigue:2,wet:0,wind:0};
  assert.ok(catPassageRelief(state,exp).includes('환경 피로 −1'));
  assert.equal(exp.fatigue,1);

  // watch: 기습 경고로 선제공격 방지
  state.tower.cats.active={id:sWatch.id,since:0};
  const trace={label:'관찰',prose:'살핀다.',receipt:'관찰'};
  const warned=catOpeningWarning(state,trace,{...trace,enemyStrike:true});
  assert.equal(warned.catWarning,true);
});

test('ranch UI renders all 4 sub-tabs: live pasture, crew picker with synergy, process, and 122-breed codex',()=>{
  const state=at(20,{place:'tower0',coins:500});
  assert.equal(adoptLivestock(state,'chicken','Orpington','꼬꼬').ok,true);
  state.tower.cats.owned=[
    {id:'cheese',points:3,fedDay:null,firsts:[],minutes:0},
    {id:'bori',points:3,fedDay:null,firsts:[],minutes:0},
    {id:'rust',points:3,fedDay:null,firsts:[],minutes:0},
  ];
  const pastureHtml=backyardWindowView(state,{tab:'ranch',ranchSub:'pasture'});
  assert.ok(pastureHtml.includes('ranch-pasture-stage') && pastureHtml.includes('data-ranch-actor'));

  const crewHtml=backyardWindowView(state,{tab:'ranch',ranchSub:'crew',ranchPicked:['cheese','bori','rust']});
  assert.ok(crewHtml.includes('강아지+고양이 건초 +2') && crewHtml.includes('길잡이 시간 -20%'));

  const processHtml=backyardWindowView(state,{tab:'ranch',ranchSub:'process'});
  assert.ok(processHtml.includes('치킨 마요네즈') && processHtml.includes('건초 5개 사기'));
  assert.match(processHtml, /<b>치킨 마요네즈<\/b><span class="ranch-recipe-price">개당 <span class="ds-currency tower-money">/);
  assert.equal(sheepWoolColor('Gute'), 'grey');
  assert.equal(sheepWoolColor('Dutch'), 'brown');

  const codexHtml=backyardWindowView(state,{tab:'ranch',ranchSub:'codex',ranchCodex:'chicken'});
  assert.ok(codexHtml.includes('1 / 122 품종') && codexHtml.includes('Orpington') && codexHtml.includes('???'));

  // 목장 A안: 왼쪽(방목장 그림 · 시설 걸러 보기 · 가축 타일 · 부화기) / 오른쪽(가축 카드 · 서브 탭 3개)
  const left=pastureHtml.indexOf('class="yard-pet-left"'), right=pastureHtml.indexOf('class="yard-pet-right"');
  assert.ok(pastureHtml.includes('class="yard-pane is-pet-layout is-ranch-layout"') && left>0 && right>left);
  for (const part of ['ranch-pasture-stage','class="yard-block ranch-herd"','class="ranch-tiles"','class="ranch-incubator"']) {
    const at=pastureHtml.indexOf(part);
    assert.ok(at>left && at<right,part+' belongs to the left column');
  }
  for (const part of ['class="ds-card yard-entity-card yard-hero yard-plot ranch-hero"','class="yard-pet-subtabs is-four"','data-act="ranch-sub" data-id="crew" aria-selected="true"']) {
    assert.ok(pastureHtml.indexOf(part)>right,part+' belongs to the right column');
  }
  assert.ok(pastureHtml.includes("background-image:url('./assets/yard/ranch.png')"),'the pasture uses the pixel-art map');
  assert.ok(fs.existsSync(path.resolve('dist/assets/yard/ranch.png')));
  // 방목장의 가축은 눌러서 고르고, 타일과 카드가 같은 가축을 가리킨다.
  const hen=state.tower.yard.ranch.animals[0];
  assert.ok(pastureHtml.includes(`class="ranch-actor is-selected" data-act="ranch-pet" data-id="${hen.uid}" data-ranch-actor="${hen.uid}"`));
  assert.ok(pastureHtml.includes(`class="ranch-tile is-selected" data-act="ranch-select" data-id="${hen.uid}"`));
  assert.ok(pastureHtml.includes('<strong>꼬꼬</strong><span class="yard-entity-tag">닭</span>') && pastureHtml.includes('Orpington 품종'));
  assert.ok(pastureHtml.includes(`data-act="ranch-harvest" data-id="${hen.uid}" disabled title="아직 새끼야."`));
  assert.ok(/data-act="ranch-feed" data-id="[^"]+" disabled title="목장 건초·모이가 부족해\."/u.test(pastureHtml));
  // 처음 서는 자리는 풀밭 안(연못 · 축사 · 울타리 밖)이다.
  const spot=/data-ranch-actor="[^"]+"[^>]*data-size="(\d+)" data-x="(-?\d+)" data-y="(-?\d+)"/u.exec(pastureHtml);
  const footX=Number(spot[2])+Number(spot[1])/2, footY=Number(spot[3])+Number(spot[1])-4;
  assert.ok(footX>=226 && footX<=522 && footY>=108 && footY<=312,`spawn foot ${footX},${footY}`);
  // 시설별 지도: 기본은 작은 우리, 고른 시설의 지도와 가축만 표시한다.
  assert.ok(pastureHtml.includes('data-act="ranch-facility" data-id="coop" aria-pressed="true"'));
  assert.ok(!pastureHtml.includes('data-act="ranch-facility" data-id="all"'));
  assert.ok(pastureHtml.includes('>작은 우리 1/4<') && pastureHtml.includes('>큰 축사 미건설<'));
  assert.ok(pastureHtml.includes('data-act="ranch-upgrade" data-id="coop"'));
  const barnHtml=backyardWindowView(state,{tab:'ranch',ranchFacility:'barn'});
  assert.ok(barnHtml.includes('data-act="ranch-upgrade" data-id="barn"><span>짓기 (은 1)</span>'));
  assert.ok(!barnHtml.includes('class="ranch-tile') && barnHtml.includes('아직 짓지 않았다'));
  assert.ok(barnHtml.includes('<strong>가축이 없다</strong>'),'no barn animal to show, so the card is empty');
  assert.ok(!barnHtml.includes('data-ranch-actor='),'an empty barn map never shows animals from other facilities');
  // 서브 탭은 고른 것 하나만 그린다.
  assert.ok(crewHtml.includes('목장 구역 당번') && !crewHtml.includes('오늘의 가축 분양'));
  assert.ok(processHtml.includes('오늘의 가축 분양') && processHtml.includes('data-act="ranch-process" data-id="chicken-mayo"') && !processHtml.includes('목장 구역 당번'));
  assert.ok(codexHtml.includes('class="ranch-breed is-unknown"') && codexHtml.includes('data-act="ranch-codex-sp" data-id="chicken" aria-selected="true"'));
  const app=fs.readFileSync(new URL('../dist/game-app.js',import.meta.url),'utf8');
  assert.ok(/action === 'ranch-pet' \|\| action === 'ranch-select' \|\| action === 'ranch-facility'/u.test(app));
  assert.ok(app.includes("ranchSub = ['process','ship','codex'].includes(id) ? id : 'crew'"));
  assert.ok(app.includes('ranchPicked,ranchFacility,ranchSelected,gate:gateUi})'));
  const yardJs=fs.readFileSync(new URL('../dist/ui/yard.js',import.meta.url),'utf8');
  assert.ok(yardJs.includes("if (room==='.yard-ranch') syncRanchStage(cur.stage,next.stage);"),'the pasture keeps walking through re-renders');

  // 멍냥이 방 A안 레이아웃 · 목장 당번 배지 · 뒤뜰/목장 12성향 2그룹 검증
  assert.equal(assignDutyPet(state,'coop','bori').ok,true);
  const dogHtml=backyardWindowView(state,{tab:'dogs',catSub:'duties'});
  assert.ok(dogHtml.includes('is-pet-layout') && dogHtml.includes('yard-pet-left') && dogHtml.includes('yard-pet-right'));
  assert.ok(dogHtml.includes('data-kind="duty">당번<') && dogHtml.includes('뒤뜰 6성향') && dogHtml.includes('목장 6성향'));
});

test('ranch processing supports 1, 5, and all batch buttons',async()=>{
  const state=at(15);
  state.items['item.ranch.egg']=8;
  const html=backyardWindowView(state,{tab:'ranch',ranchSub:'process'});
  assert.match(html,/data-act="ranch-process" data-id="chicken-mayo" data-count="1"[^>]*><span>1개<\/span>/u);
  assert.match(html,/data-act="ranch-process" data-id="chicken-mayo" data-count="5"[^>]*><span>5개<\/span>/u);
  assert.match(html,/data-act="ranch-process" data-id="chicken-mayo" data-count="all"[^>]*><span>전부 \(8\)<\/span>/u);
  const five=processRanchRecipe(state,'chicken-mayo',5);
  assert.equal(five.ok,true);
  assert.equal(five.batches,5);
  assert.equal(state.items['item.ranch.egg'],3);
  assert.equal(state.items['item.ranch.chicken-mayo'],5);
  const rest=processRanchRecipe(state,'chicken-mayo','all');
  assert.equal(rest.ok,true);
  assert.equal(rest.batches,3);
  assert.equal(state.items['item.ranch.egg'] || 0,0);
  assert.equal(state.items['item.ranch.chicken-mayo'],8);
  assert.equal(processRanchRecipe(state,'chicken-mayo',1).ok,false);
});

test('timed aging/pressing processes truffles, mushrooms (including ripe), and dino eggs for higher payout',()=>{
  const state=at(20);
  state.items['item.ranch.truffle']=2;
  state.items['item.yard.ripe.z04']=2;
  state.items['item.ranch.dino-egg']=1;
  state.items['item.ranch.ostrich-egg']=1;

  // 신규 즉시 가공: 타조 마요네즈
  assert.equal(processRanchRecipe(state,'ostrich-mayo',1).ok,true);
  assert.equal(state.items['item.ranch.ostrich-mayo'],1);

  // 숙성·압착 시작: 트러플 오일(12h), 건조 등불버섯(6h, 제철 작물 허용), 훈제 공룡알 절임(18h)
  const oil=startRanchAging(state,'truffle-oil');
  assert.equal(oil.ok,true);
  const mush=startRanchAging(state,'dried-lamp-mushroom');
  assert.equal(mush.ok,true);
  const dino=startRanchAging(state,'smoked-dino-egg');
  assert.equal(dino.ok,true);
  assert.equal(state.items['item.ranch.truffle'],1);
  assert.equal(state.items['item.yard.ripe.z04'] || 0,0);
  assert.equal(validRanch(state.tower.yard.ranch),true);
  assert.equal(ranchReadyCount(state),0);

  // 6시간 경과: 건조 등불버섯만 완성
  state.clock.elapsedMinutes+=6*60;
  assert.equal(ranchReadyCount(state),1);
  assert.equal(claimRanchAging(state,oil.job.id).ok,false,'not ready yet');
  assert.equal(claimRanchAging(state,mush.job.id).ok,true);
  assert.equal(state.items['item.ranch.dried-lamp-mushroom'],1);

  // 추가 12시간 경과(총 18시간): 트러플 오일 + 훈제 공룡알 모두 완성 → 일괄 수령
  state.clock.elapsedMinutes+=12*60;
  assert.equal(ranchReadyCount(state),2);
  const ui=backyardWindowView(state,{tab:'ranch',ranchSub:'process'});
  assert.ok(ui.includes('숙성 · 압착 · 직조대') && ui.includes('트러플 오일') && ui.includes('고운 양모 털실') && ui.includes('무늬 양모 담요') && ui.includes('모두 꺼내기'));
  const claimed=claimAllRanchAging(state);
  assert.equal(claimed.ok,true);
  assert.equal(state.items['item.ranch.truffle-oil'],1);
  assert.equal(state.items['item.ranch.smoked-dino-egg'],1);
  assert.equal(state.tower.yard.ranch.aging,undefined);

  // 방적(아무 색 양털 → 고운 양모 털실) → 직조(무늬 양모 담요)
  state.items['item.ranch.wool.brown']=2;
  state.items['item.ranch.cloth.grey']=1;
  assert.equal(startRanchAging(state,'wool-yarn').ok,true);
  assert.equal(startRanchAging(state,'wool-yarn').ok,true);
  state.clock.elapsedMinutes+=6*60;
  assert.equal(claimAllRanchAging(state).ok,true);
  assert.equal(state.items['item.ranch.wool-yarn'],2);
  assert.equal(startRanchAging(state,'wool-blanket').ok,true);
  state.clock.elapsedMinutes+=18*60;
  assert.equal(claimAllRanchAging(state).ok,true);
  assert.equal(state.items['item.ranch.wool-blanket'],1);
  assert.equal(validRanch(state.tower.yard.ranch),true);
});

test('ranch hay can be purchased directly in 5, 10, and 30 unit bundles with per-bundle UI states',()=>{
  const state=at(RANCH_OPEN_FLOOR,{coins:100});
  for (const qty of [5,10,30]) {
    const coinsBefore=state.field.coins;
    const hayBefore=state.items[RANCH_HAY.id] || 0;
    const res=buyHay(state,qty);
    assert.equal(res.ok,true);
    assert.equal(res.count,qty);
    assert.equal(state.items[RANCH_HAY.id],hayBefore+qty);
    assert.equal(state.field.coins,coinsBefore-qty*RANCH_HAY.price);
  }
  assert.equal(state.items[RANCH_HAY.id],45);
  assert.equal(state.field.coins,55);

  state.field.coins=12;
  const html=backyardWindowView(state,{tab:'ranch'});
  assert.match(html,/data-act="ranch-buy-hay" data-count="5" aria-label="건초 5개 사기 · 동 5"(?![^>]*disabled)[^>]*><span>5개 · 동 5<\/span>/u);
  assert.match(html,/data-act="ranch-buy-hay" data-count="10" aria-label="건초 10개 사기 · 동 10"(?![^>]*disabled)[^>]*><span>10개 · 동 10<\/span>/u);
  assert.match(html,/data-act="ranch-buy-hay" data-count="30" aria-label="건초 30개 사기 · 동 30" disabled title="동화 30닢이 필요해\."[^>]*><span>30개 · 동 30<\/span>/u);
  assert.equal(buyHay(state,30).ok,false);
  assert.match(buyHay(state,30).reason,/동화 30닢이 필요해/u);

  const app=fs.readFileSync(new URL('../dist/game-app.js',import.meta.url),'utf8');
  assert.match(app,/'ranch-buy-hay':next=>\{const qty=Number\(button\.dataset\.count\) \|\| 5;/u);
  assert.match(app,/performInstantCatAction\(next,id,count\)/u);
});
