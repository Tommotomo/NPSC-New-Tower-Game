import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {RANCH_HAY,DAY_MIN,BABY_GROW_MIN} from '../dist/game/ranch-data.js';
import {
  adoptLivestock,animalStatus,breedingCheck,buyHay,claimBreeding,equipHorseTack,facilityCapacity,harvestLivestock,
  livestockValue,moveLivestock,houseCapacity,nextFacilityUpgrade,ranchReadyCount,ranchViewData,sellLivestock,startBreeding,upgradeFacility,validRanch,
} from '../dist/game/ranch.js';
import fs from 'node:fs';
import {backyardWindowView} from '../dist/ui/yard.js';
import {ranchSceneOf} from '../dist/ui/ranch.js';

function at(cleared=16,coins=5000) {
  const state=createGame({name:'축산 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  state.place='tower0';
  state.visited=[...new Set([...state.visited,'bellgate','orchardfold',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:0,highestFloor:cleared+1,exploredFloors:floors,clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=coins;
  state.id='husbandry-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  validateRecord(state);
  return state;
}
const later=(state,min)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+min};return state;};
const ranch=state=>state.tower.yard.ranch;
const breedOf=(state,species)=>ranchViewData(state).market.find(row=>row.species===species)?.breed;
function adopt(state,species) {
  const result=adoptLivestock(state,species,breedOf(state,species));
  assert.ok(result.ok,result.reason);
  later(state,1);
  return result.animal;
}

test('작은 우리와 큰 축사는 최대 규모가 되면 둘째 채를 짓는다 (시설마다 최대 2채)', () => {
  const state=at();
  assert.equal(facilityCapacity(state,'coop'),4);
  for (let i=0;i<2;i++) assert.ok(upgradeFacility(state,'coop').ok);
  assert.equal(facilityCapacity(state,'coop'),8);
  assert.deepEqual(nextFacilityUpgrade(state,'coop'),{key:'coop2',level:1,cost:120,adds:4,second:true,first:true});
  const coins=state.field.coins;
  const built=upgradeFacility(state,'coop');
  assert.equal(built.message,'작은 우리 둘째 채를 지었다(모두 12칸).');
  assert.equal(state.field.coins,coins-120);
  for (let i=0;i<2;i++) assert.ok(upgradeFacility(state,'coop').ok);
  assert.equal(facilityCapacity(state,'coop'),16);
  assert.equal(nextFacilityUpgrade(state,'coop'),null);
  assert.match(upgradeFacility(state,'coop').reason,/두 채 모두 최대 규모/u);
  for (let i=0;i<6;i++) assert.ok(upgradeFacility(state,'barn').ok);
  assert.equal(facilityCapacity(state,'barn'),16);
  validateRecord(state);
  assert.ok(restoreRecord(JSON.parse(JSON.stringify(state))));
  assert.equal(validRanch({...ranch(state),builds:{coop:2,barn:0,stable:0,coop2:1}}),false,'첫 채가 최대가 아니면 둘째 채는 없다');
  const html=backyardWindowView(state,{tab:'ranch',ranchFacility:'coop'});
  assert.match(html,/>작은 우리 1 0\/8<\/button>.*>작은 우리 2 0\/8<\/button>.*>큰 축사 1 0\/8<\/button>.*>큰 축사 2 0\/8<\/button>/su);
  const fresh=at();
  for (let i=0;i<2;i++) upgradeFacility(fresh,'coop');
  assert.match(backyardWindowView(fresh,{tab:'ranch',ranchFacility:'coop'}),/data-act="ranch-upgrade" data-id="coop"><span>둘째 채 짓기 → 12칸 \(은 1 · 동 20\)<\/span>/u);
});

test('기존 3칸 마구간을 4칸으로 증축해 네 번째 말을 들일 수 있다', () => {
  const old=at();
  for (let i=0;i<3;i++) assert.ok(upgradeFacility(old,'stable').ok);
  for (let i=0;i<3;i++) adopt(old,'horse');
  const state=restoreRecord(structuredClone(old));
  const breed=breedOf(state,'horse');
  assert.equal(facilityCapacity(state,'stable'),3);
  assert.match(adoptLivestock(state,'horse',breed).reason,/자리가 가득 찼어/u);
  const before=backyardWindowView(state,{tab:'ranch',ranchFacility:'stable'});
  assert.match(before,/data-act="ranch-upgrade" data-id="stable"><span>증축 → 4칸 \(은 5 · 동 40\)<\/span>/u);
  const coins=state.field.coins;
  assert.ok(upgradeFacility(state,'stable').ok);
  assert.equal(state.field.coins,coins-540);
  assert.ok(adoptLivestock(state,'horse',breed).ok);
  assert.match(adoptLivestock(state,'horse',breed).reason,/자리가 가득 찼어/u);
  assert.equal(upgradeFacility(state,'stable').ok,false,'마구간은 한 채뿐이다');
  validateRecord(state);
  const saved=restoreRecord(structuredClone(state));
  assert.equal(facilityCapacity(saved,'stable'),4);
  const after=backyardWindowView(saved,{tab:'ranch',ranchFacility:'stable'});
  assert.match(after,/>마구간 4\/4<\/button>/u);
  assert.doesNotMatch(after,/data-act="ranch-upgrade" data-id="stable"/u);
});

test('출하: 새끼는 분양가의 절반, 어른은 8할에서 거둘 때마다 1할씩 2배까지', () => {
  const state=at();
  const hen=adopt(state,'chicken');
  assert.deepEqual(livestockValue(state,hen),{price:9,base:18,steps:0,baby:true});
  later(state,BABY_GROW_MIN);
  assert.equal(livestockValue(state,hen).price,14);
  // 어른이 된 순간 하나, 그 뒤 하루에 하나가 더 쌓여 첫 수확은 2번분이다. 거둔 번분마다 1할씩 오른다.
  let harvested=0;
  for (let i=1;i<=12;i++) {
    later(state,DAY_MIN);
    const r=harvestLivestock(state,hen.uid);
    assert.ok(r.ok);
    assert.equal(r.batches,i===1 ? 2 : 1);
    harvested+=r.batches;
    assert.equal(livestockValue(state,hen).price,Math.floor(18*(8+Math.min(12,harvested))/10));
  }
  assert.equal(livestockValue(state,hen).price,36);
  const coins=state.field.coins;
  const sold=sellLivestock(state,hen.uid);
  assert.match(sold.message,/^.+[을를] 가축 시장에 출하했다 · 동화 36닢$/u);
  assert.equal(state.field.coins,coins+36);
  assert.equal(ranch(state).animals.length,0);
  assert.equal(sellLivestock(state,hen.uid).ok,false);
  validateRecord(state);
  // 사자마자 되팔면 손해다.
  const before=state.field.coins;
  const again=adopt(state,'chicken');
  sellLivestock(state,again.uid);
  assert.ok(state.field.coins<before);
  // 말은 기른 날수로 오르고, 채운 마구는 돌려받는다.
  upgradeFacility(state,'stable');
  const horse=adopt(state,'horse');
  later(state,BABY_GROW_MIN+3*DAY_MIN);
  state.items['item.ranch.bridle']=1;
  assert.ok(equipHorseTack(state,horse.uid,'bridle').ok);
  const value=livestockValue(state,horse);
  assert.equal(value.price,Math.floor(value.base*(8+value.steps)/10));
  assert.ok(value.steps>=3);
  assert.match(sellLivestock(state,horse.uid).message,/가죽 굴레 회수$/u);
  assert.equal(state.items['item.ranch.bridle'],1);
  validateRecord(state);
});

test('축산: 같은 종 어른 두 마리를 짝지으면 새끼가 태어나고, 닷새를 쉰다', () => {
  const state=at();
  upgradeFacility(state,'barn');
  const a=adopt(state,'cow'), b=adopt(state,'cow'), hen=adopt(state,'chicken');
  assert.match(breedingCheck(state,a.uid,b.uid).reason,/아직 새끼야/u);
  later(state,BABY_GROW_MIN);
  assert.match(breedingCheck(state,a.uid,hen.uid).reason,/같은 종끼리만/u);
  assert.match(breedingCheck(state,a.uid,b.uid).reason,/건초·모이 2개/u);
  buyHay(state,5);
  const check=breedingCheck(state,a.uid,b.uid);
  assert.deepEqual([check.ok,check.minutes,check.hay],[true,3*DAY_MIN,2]);
  const started=startBreeding(state,a.uid,b.uid);
  assert.ok(started.ok,started.reason);
  assert.equal(state.items[RANCH_HAY.id],3);
  validateRecord(state);
  assert.match(sellLivestock(state,a.uid).reason,/새끼를 기다리는 어미는 출하할 수 없어/u);
  assert.match(startBreeding(state,a.uid,b.uid).reason,/이미 새끼를 기다리고 있어/u);
  assert.match(claimBreeding(state,'barn').reason,/아직 새끼가 태어날 때가 아니야/u);
  const ready=ranchReadyCount(state);
  later(state,3*DAY_MIN);
  assert.equal(ranchReadyCount(state),ready+1,'태어난 새끼도 거둘 것에 센다');
  const born=claimBreeding(state,'barn');
  assert.ok(born.ok,born.reason);
  assert.match(born.message,/^큰 축사에서 소 .+[이가] 태어났다!$/u);
  assert.equal(born.animal.bornHere,true);
  assert.ok([a.breed,b.breed].includes(born.animal.breed),'새끼는 어미 아비 가운데 하나를 닮는다');
  assert.equal(animalStatus(state,born.animal).isBaby,true);
  assert.equal(ranch(state).animals.length,4);
  assert.match(breedingCheck(state,a.uid,b.uid).reason,/5일 더 쉬어야 해/u);
  later(state,5*DAY_MIN);
  state.items[RANCH_HAY.id]=2;
  assert.equal(breedingCheck(state,a.uid,b.uid).ok,true);
  validateRecord(state);
  assert.ok(restoreRecord(JSON.parse(JSON.stringify(state))));
  // 자리가 없으면 새끼를 맞이하지 못한다.
  startBreeding(state,a.uid,b.uid);
  adopt(state,'cow');
  later(state,3*DAY_MIN);
  assert.match(claimBreeding(state,'barn').reason,/빈 자리가 없어/u);
  // 화면: 가축 카드의 출하가 사실표 · [관리 ∨] 팝오버 · 새끼 맞이 줄.
  const html=backyardWindowView(state,{tab:'ranch',ranchFacility:'barn',ranchSelected:born.animal.uid});
  assert.match(html,/<b>새끼 맞이<\/b>/u);
  assert.match(html,/data-act="ranch-breed-claim" data-id="barn" disabled/u);
  assert.match(html,/<dt>출하가<\/dt><dd><span class="ds-currency tower-money">.*<\/span>/u);
  assert.match(html,/data-act="ranch-more" data-id="menu" aria-haspopup="menu" aria-expanded="false"/u);
  const sellHtml=backyardWindowView(state,{tab:'ranch',ranchFacility:'barn',ranchSelected:born.animal.uid,ranchMore:'sell'});
  assert.match(sellHtml,/data-act="ranch-sell" data-id="[^"]+"><span>가축 시장에 출하 · (?:금 |은 |동 )\d+/u);
});

test('채 옮기기: 둘째 채가 있으면 가축을 다른 채로 옮기고, 새 식구는 빈 채에 든다', () => {
  const state=at();
  const first=adopt(state,'chicken');
  assert.match(moveLivestock(state,first.uid).reason,/둘째 채를 지어야 옮길 수 있어/u);
  for (let i=0;i<3;i++) assert.ok(upgradeFacility(state,'coop').ok);
  assert.deepEqual([houseCapacity(state,'coop',1),houseCapacity(state,'coop',2)],[8,4]);
  const moved=moveLivestock(state,first.uid);
  assert.match(moved.message,/[을를] 작은 우리 둘째 채로 옮겼다\.$/u);
  assert.equal(ranch(state).animals[0].house,2);
  for (let i=0;i<3;i++) { const a=adopt(state,'chicken'); assert.equal(a.house,undefined,'새 식구는 첫째 채부터'); moveLivestock(state,a.uid); }
  const fifth=adopt(state,'chicken');
  assert.match(moveLivestock(state,fifth.uid).reason,/둘째 채에 빈 자리가 없어/u);
  assert.ok(moveLivestock(state,first.uid).ok);
  assert.equal(ranch(state).animals[0].house,undefined,'첫째 채로 돌아오면 표시를 지운다');
  for (let i=0;i<6;i++) adopt(state,'chicken');
  assert.equal(adopt(state,'chicken').house,2,'첫째 채가 차면 둘째 채에 든다');
  assert.match(adoptLivestock(state,'chicken',breedOf(state,'chicken')).reason,/자리가 가득 찼어/u);
  validateRecord(state);
  assert.ok(restoreRecord(JSON.parse(JSON.stringify(state))));
  const html=backyardWindowView(state,{tab:'ranch',ranchFacility:'coop',ranchSelected:first.uid,ranchMore:'move'});
  assert.match(html,/data-act="ranch-move" data-id="[^"]+" disabled title="둘째 채에 빈 자리가 없어\."><span>둘째 채로 옮기기<\/span>/u);
  // 둘째 채는 갈피와 맵이 따로 있다.
  assert.match(html,/data-act="ranch-facility" data-id="coop" aria-pressed="true"[^>]*>작은 우리 1 8\/8<\/button><button type="button" data-act="ranch-facility" data-id="coop2" aria-pressed="false"[^>]*>작은 우리 2 4\/4<\/button>/u);
  assert.match(html,/data-ranch-facility="coop"[^>]*background-image:url\('\.\/assets\/yard\/ranch\.png'\)/u);
  assert.equal((html.match(/data-ranch-actor=/gu) || []).length,8,'첫째 채 맵에는 첫째 채 식구만');
  const second=backyardWindowView(state,{tab:'ranch',ranchFacility:'coop2'});
  assert.match(second,/data-ranch-facility="coop2"[^>]*aria-label="작은 우리 둘째 채 지도"[^>]*background-image:url\('\.\/assets\/yard\/ranch-2\.png'\)/u);
  assert.equal((second.match(/data-ranch-actor=/gu) || []).length,4);
  assert.ok(!second.includes('<b>부화기</b>'),'부화기는 첫째 채에만 있다');
  assert.ok(fs.existsSync(new URL('../dist/assets/yard/ranch-2.png',import.meta.url)) && fs.existsSync(new URL('../dist/assets/yard/ranch-barn-2.png',import.meta.url)));
  // 둘째 채 맵의 자리는 첫째 채를 좌우로 뒤집은 것이다.
  assert.deepEqual(ranchSceneOf('coop2').landSpots[0],[552-ranchSceneOf('coop').landSpots[0][0],ranchSceneOf('coop').landSpots[0][1]]);
  // 짓지 않은 둘째 채 갈피는 첫째 채로 돌아간다.
  assert.match(backyardWindowView(at(),{tab:'ranch',ranchFacility:'coop2'}),/data-ranch-facility="coop"/u);
});

test('말: 이틀마다 빗질해 갈기를 거두고, 짐말은 거름도 남기며, 여러 마리면 이동 단축이 는다', async () => {
  const {ranchTravelReduction, processRanchRecipe} = await import('../dist/game/ranch.js');
  const state=at();
  for (let i=0;i<3;i++) assert.ok(upgradeFacility(state,'stable').ok);
  const adoptHorse=breed=>{
    const r=adoptLivestock(state,'horse',breed);
    assert.ok(r.ok,r.reason);
    later(state,1);
    return r.animal;
  };
  const bay=adoptHorse('Bay');
  assert.equal(ranchTravelReduction(state),0.12);
  const donkey=adoptHorse('Donkey');
  assert.equal(ranchTravelReduction(state),0.14,'두 마리면 +2%');
  adoptHorse('Mustang');
  assert.equal(ranchTravelReduction(state),0.16,'세 마리면 +4%');
  later(state,BABY_GROW_MIN);
  assert.equal(animalStatus(state,ranch(state).animals[0]).produceReady,true,'다 자란 말은 이틀마다 갈기가 찬다');
  assert.ok(harvestLivestock(state,bay.uid).ok);
  assert.equal(state.items['item.ranch.horsehair'],1);
  assert.equal(state.items['item.ranch.manure'],undefined,'승용마는 거름을 남기지 않는다');
  assert.ok(harvestLivestock(state,donkey.uid).ok);
  assert.ok(state.items['item.ranch.manure']>=1,'짐말은 거름도 남긴다');
  assert.equal(harvestLivestock(state,bay.uid).ok,false);
  later(state,2*DAY_MIN);
  assert.ok(harvestLivestock(state,bay.uid).ok);
  assert.equal(state.items['item.ranch.horsehair'],3);
  assert.ok(processRanchRecipe(state,'horsehair-cord').ok);
  assert.ok((state.items['item.ranch.horsehair-cord'] || 0)>=1);
  state.items['item.ranch.cloth.brown']=1;
  assert.ok(processRanchRecipe(state,'bridle-cord').ok,'말총 끈으로도 굴레를 만든다');
  validateRecord(state);
  // 출하가는 기른 날수와 빗질한 횟수 가운데 큰 쪽으로 오른다(예전 말의 값이 내려가지 않게).
  assert.ok(livestockValue(state,ranch(state).animals[2]).steps>=4);
  const html=backyardWindowView(state,{tab:'ranch',ranchFacility:'stable',ranchSelected:bay.uid});
  assert.match(html,/data-act="ranch-harvest" data-id="[^"]+" disabled title="아직 갈기가 덜 자랐어\."><span>빗질하기<\/span>/u);
  assert.match(html,/<dt>생산품<\/dt><dd><b>말갈기 · 짐말은 거름 · 도시 이동 단축 −16%<\/b>/u);
});
