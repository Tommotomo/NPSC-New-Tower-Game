import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {BABY_GROW_MIN,DAY_MIN,RANCH_RECIPES,RANCH_SPECIES,RANCH_STOCK_MAX} from '../dist/game/ranch-data.js';
import {
  adoptLivestock,animalStatus,harvestLivestock,ranchViewData,shipAllRanchItems,shipRanchItem,unshipRanchItem,validRanch,
} from '../dist/game/ranch.js';
import {settleRanchShipping,shipPrice,shippingView} from '../dist/game/ranch-shipping.js';
import {worldTime} from '../dist/game/world-clock.js';
import {ranchView} from '../dist/ui/ranch.js';

function at(cleared=16,coins=5000) {
  const state=createGame({name:'납품 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  state.place='tower0';
  state.visited=[...new Set([...state.visited,'bellgate','orchardfold',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:0,highestFloor:cleared+1,exploredFloors:floors,clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=coins;
  state.id='shipping-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  validateRecord(state);
  return state;
}
const later=(state,min)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+min};return state;};
const ranch=state=>state.tower.yard.ranch;
function adult(state,species='chicken') {
  const breed=ranchViewData(state).market.find(row=>row.species===species)?.breed;
  const result=adoptLivestock(state,species,breed);
  assert.ok(result.ok,result.reason);
  later(state,BABY_GROW_MIN);
  return result.animal;
}
const sell=shipPrice;

test('생산품은 거두지 않아도 세 번분까지 쌓이고, 한 번에 모두 거둔다', () => {
  const state=at();
  const hen=adult(state);
  assert.equal(animalStatus(state,hen).stored,1,'어른이 된 순간 첫 생산품 하나');
  later(state,5*DAY_MIN);
  const full=animalStatus(state,hen);
  assert.equal(full.stored,RANCH_STOCK_MAX);
  assert.equal(full.storedFull,true);
  assert.equal(full.produceLeft,0);
  const eggs=state.items['item.ranch.egg'] || 0;
  const r=harvestLivestock(state,hen.uid);
  assert.equal(r.batches,RANCH_STOCK_MAX);
  assert.ok((state.items['item.ranch.egg'] || 0)-eggs>=RANCH_STOCK_MAX);
  assert.equal(animalStatus(state,hen).stored,0);
  assert.equal(animalStatus(state,hen).produceLeft,DAY_MIN,'가득 찬 뒤의 시간은 남지 않는다');

  // 덜 찬 다음 번의 진행은 거둔 뒤에도 남는다.
  later(state,DAY_MIN+DAY_MIN/2);
  assert.equal(animalStatus(state,hen).stored,1);
  harvestLivestock(state,hen.uid);
  assert.equal(animalStatus(state,hen).produceLeft,DAY_MIN/2);
  validateRecord(state);
});

test('밸런싱: 가공품은 원재료로 팔 때보다 비싸고, 가축값은 나흘 안에 되찾는다', () => {
  for (const recipe of RANCH_RECIPES) {
    const inputs=recipe.inputs.reduce((sum,inp)=>sum+sell(inp.id)*inp.count,0);
    assert.ok(sell(recipe.output.id)*recipe.output.count>inputs,recipe.label+': '+sell(recipe.output.id)+' > '+inputs);
  }
  assert.equal(sell('item.ranch.chicken-mayo'),11);
  // 하루 벌이(가공 · 먹이 없음)로 분양가를 되찾는 날수
  const daily={
    chicken:sell('item.ranch.chicken-mayo'),
    duck:sell('item.ranch.duck-mayo')/2,
    rabbit:sell('item.ranch.rabbit-fur')/2,
    cow:sell('item.ranch.cheese')/2,
    goat:sell('item.ranch.goat-cheese')/4,
    sheep:sell('item.ranch.cloth.white')/4,
    pig:sell('item.ranch.truffle')/2,
    ostrich:sell('item.ranch.ostrich-egg')/3,
  };
  for (const [species,perDay] of Object.entries(daily)) {
    const days=RANCH_SPECIES[species].price/perDay;
    assert.ok(days<=5,species+' '+days.toFixed(1)+'일');
  }
  assert.ok(daily.cow>daily.chicken,'큰 축사 가축이 작은 우리보다 하루에 더 번다');
});

test('납품 상자: 목장 물건만 받아 아침 6시에 상점 되팔이 값으로 정산한다', () => {
  const state=at();
  Object.assign(state.items,{
    'item.ranch.chicken-mayo':3,'item.ranch.egg':2,'item.ranch.hay':5,'item.ranch.dino-egg':1,'item.ranch.saddle':1,
  });
  const coins=state.field.coins;
  assert.equal(shipRanchItem(state,'item.ranch.hay').ok,false,'건초는 넣지 않는다');
  assert.equal(shipRanchItem(state,'potion').ok,false,'목장 물건이 아니면 넣지 않는다');

  const all=shipAllRanchItems(state);
  assert.ok(all.ok,all.reason);
  assert.equal(all.count,5);
  assert.equal(all.coins,3*sell('item.ranch.chicken-mayo')+2*sell('item.ranch.egg'));
  assert.equal(state.items['item.ranch.chicken-mayo'],undefined);
  assert.equal(state.items['item.ranch.hay'],5);
  assert.equal(state.items['item.ranch.dino-egg'],1,'부화용 알은 모두 넣기에서 빠진다');
  assert.equal(state.items['item.ranch.saddle'],1,'마구는 모두 넣기에서 빠진다');
  assert.equal(state.field.coins,coins,'넣는 순간에는 값을 받지 않는다');

  const box=ranch(state).shipping;
  assert.deepEqual(box.items,{'item.ranch.chicken-mayo':3,'item.ranch.egg':2});
  const wait=box.pickupAt-state.tower.yard.ranch.shipping.pickupAt+shippingView(state).pickupLeft;
  later(state,wait);
  assert.equal(worldTime(state).time,'06:00','수거는 다음 아침 6시');
  later(state,-1);

  // 수거 전에는 도로 꺼낼 수 있다.
  assert.ok(unshipRanchItem(state,'item.ranch.egg').ok);
  assert.equal(state.items['item.ranch.egg'],2);
  assert.equal(settleRanchShipping(state),null,'아직 6시 전');
  validateRecord(state);

  // 탑 안에 있어도 시각이 되면 값을 치른다.
  state.place='tower3';
  state.tower.activeFloor=3;
  later(state,1);
  const paid=settleRanchShipping(state);
  assert.deepEqual(paid,{coins:3*sell('item.ranch.chicken-mayo'),count:3});
  assert.equal(state.field.coins,coins+paid.coins);
  assert.equal(ranch(state).shipping,undefined);
  assert.deepEqual(ranch(state).shipped,{at:box.pickupAt,coins:paid.coins,count:3});
  assert.equal(settleRanchShipping(state),null,'두 번 치르지 않는다');
  assert.equal(shipRanchItem(state,'item.ranch.egg').ok,false,'탑 안에서는 상자를 채울 수 없다');
  assert.equal(validRanch(ranch(state)),true);
  assert.match(state.tower.yard.log[0],/^납품 상자: 수거꾼이 3개를 가져갔다 · 동화 33닢$/u);
});

test('납품 상자: 저장 검사와 목장 창 갈피', () => {
  const state=at();
  state.items['item.ranch.cheese']=2;
  assert.ok(shipRanchItem(state,'item.ranch.cheese',1).ok);
  validateRecord(state);
  assert.equal(validRanch({...ranch(state),shipping:{items:{'item.ranch.hay':1},pickupAt:10}}),false,'건초가 든 상자는 거절');
  assert.equal(validRanch({...ranch(state),shipping:{items:{},pickupAt:10}}),false,'빈 상자는 남기지 않는다');
  assert.equal(validRanch({...ranch(state),shipped:{at:1,coins:-1,count:1}}),false);

  const html=ranchView(state,{sub:'ship'});
  assert.match(html,/data-act="ranch-sub" data-id="ship" aria-selected="true"><span class="ds-tab__label">납품 상자<\/span><span class="ds-badge ds-badge--count"[^>]*>1<\/span>/u);
  assert.match(html,/<b>상자 안 1개<\/b><span>수거 때 <span class="ds-currency tower-money">.*동<\/span><b>31<\/b>.*<\/span>/u);
  assert.match(html,/data-act="ranch-unship" data-id="item\.ranch\.cheese"/u);
  assert.match(html,/data-act="ranch-ship" data-id="item\.ranch\.cheese" data-count="1"/u);
  assert.match(html,/data-act="ranch-ship-all"/u);
  assert.match(html,/납품 1개 · 동 31/u, '윗줄에 상자 요약');
  assert.equal(shipPrice('item.ranch.cheese'),31);
});
