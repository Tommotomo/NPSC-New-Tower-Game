import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {KITCHEN_DISHES,KITCHEN_ICON_BY_ITEM,PANTRY,kitchenItems} from '../dist/game/kitchen-data.js';
import {
  buyCookbook,buyMissingPantry,kitchenLocal,addStove,buyPantry,cancelCook,cookDish,eatKitchenDish,kitchenDishUse,kitchenReadyCount,kitchenRecipes,kitchenStoves,takeOutAll,takeOutDish,
} from '../dist/game/kitchen.js';
import {activeMeal,mealCombatEffects,mealGiftBonus,mealPassageRelief,spendMealOnRound} from '../dist/game/kitchen-meal.js';
import {KITCHEN_BOOKS,KITCHEN_REGIONS,REGION_PANTRY,kitchenDishById,kitchenDishByItem} from '../dist/game/kitchen-data.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {resolveItemIcon} from '../dist/game/icon-db.js';

function at(place='tower0',{cleared=10,hp=100,mp=40}={}) {
  const state=createGame({name:'주방 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp,maxHp:100,mp,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  const floor=/^tower(\d+)$/u.exec(place);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor ? Number(floor[1]) : null,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=200;
  validateRecord(state);
  return state;
}
const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};
const roundTrip=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};

test('kitchen data: every dish and pantry item has a unique id and a native 36px icon cell',()=>{
  const ids=[...kitchenItems.map(item=>item.id)];
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(new Set(KITCHEN_DISHES.map(dish=>dish.id)).size,KITCHEN_DISHES.length);
  assert.equal(KITCHEN_DISHES.length,227);
  assert.equal(KITCHEN_DISHES.filter(dish=>dish.starter).length,34);
  assert.equal(new Set(KITCHEN_DISHES.map(dish=>dish.icon)).size,KITCHEN_DISHES.length,'every dish has its own picture');
  for (const dish of KITCHEN_DISHES) for (const spec of dish.ingredients) assert.ok(spec.ids.length>0,dish.name+' '+spec.label);
  for (const book of KITCHEN_BOOKS) assert.ok(KITCHEN_REGIONS[book.region],book.name);
  for (const [id,src] of KITCHEN_ICON_BY_ITEM) {
    const file=new URL('../dist/'+src.replace('./',''),import.meta.url);
    assert.ok(fs.existsSync(file),id+' → '+src);
  }
  for (const item of PANTRY) assert.equal(resolveItemIcon(item),KITCHEN_ICON_BY_ITEM.get(item.id));
  assert.match(resolveItemIcon({id:'item.lab.aura-staff',name:'만등모의 심지 지팡이'}),/icon-db\/kitchen\/2-06-11\.png$/u);
});

test('buy pantry, cook on a stove, wait, take out; cancel refunds the exact ingredients',()=>{
  let state=at('tower0');
  state.items['item.yard.crop.z03']=2;
  state.items['item.yard.ripe.z03']=1;
  assert.match(buyPantry(state,'item.kitchen.meat',2),/정육 2개를 샀다 · 6닢/u);
  assert.match(buyPantry(state,'item.kitchen.salt',1),/소금 1개를 샀다/u);
  assert.equal(state.field.coins,193);
  assert.throws(()=>cookDish(state,'kitchen.turnip-stew',2),/모자라/u,'two servings need four turnips');
  assert.match(cookDish(state,'kitchen.turnip-stew',1),/화덕 1에 붉은 순무 스튜를 1인분 올렸다 · ★★/u);
  assert.equal(state.items['item.yard.ripe.z03'],0,'ripe crops go first to raise the quality');
  assert.equal(state.items['item.yard.crop.z03'],1);
  state=roundTrip(state);
  assert.equal(kitchenStoves(state)[0].done,false);
  assert.throws(()=>takeOutDish(state,0),/아직 익는 중/u);
  assert.match(cancelCook(state,0),/내리고 재료를 돌려받았다/u);
  assert.equal(state.items['item.yard.crop.z03'],2);
  assert.equal(state.items['item.yard.ripe.z03'],1);
  assert.equal(state.items['item.kitchen.meat'],2);
  cookDish(state,'kitchen.turnip-stew',1);
  later(state,60);
  assert.equal(kitchenReadyCount(state),1);
  assert.match(takeOutAll(state),/1가지를 꺼냈다/u);
  assert.equal(state.items['item.kitchen.dish.turnip-stew.q2'],1);
  roundTrip(state);
});

test('the kitchen is managed outside the tower and stoves grow to three for 120 coins',()=>{
  const inside=at('tower5');
  assert.throws(()=>buyPantry(inside,'item.kitchen.salt',1),/탑 안에서는/u);
  const state=at('tower0');
  assert.match(addStove(state),/화덕을 하나 더 놓았다 · 120닢/u);
  assert.equal(kitchenStoves(state).length,3);
  assert.throws(()=>addStove(state),/더 늘릴 수 없어/u);
  roundTrip(state);
});

test('eating restores a share of the maximum and sets one meal effect that blocks floor exposure twice',()=>{
  const state=at('tower0',{hp:40,mp:10});
  state.items['item.kitchen.dish.turnip-stew']=1;
  state.items['item.kitchen.dish.chamomile']=1;
  const stew=kitchenItems.find(item=>item.id==='item.kitchen.dish.turnip-stew');
  assert.match(kitchenDishUse(state,stew).label,/HP 24% · 든든함/u);
  const before=state.player.sheet.resources.hp;
  const out=performFieldAction(state,{type:'use',id:stew.id,expectedRevision:state.field.revision});
  assert.match(String(out),/HP \+24 · 효과 · 든든함/u);
  assert.ok(state.player.sheet.resources.hp>=before+24,'the receipt may also carry a level-up from cleared floors');
  assert.equal(activeMeal(state).charges,2);
  const exposure={fatigue:1,wet:1,wind:0};
  assert.equal(mealPassageRelief(state,exposure),'든든함 · 환경 피로 경감');
  assert.deepEqual(exposure,{fatigue:0,wet:1,wind:0});
  assert.equal(activeMeal(state).charges,1);
  const tea=kitchenItems.find(item=>item.id==='item.kitchen.dish.chamomile');
  assert.match(eatKitchenDish(state,tea).text,/마나 \+1칸 · 집중\(\+1\) 준비/u);
  assert.equal(state.field.focused,true);
  later(state,12*60);
  assert.equal(activeMeal(state),null,'the meal effect wears off after twelve hours');
  roundTrip(state);
});

test('kitchen dishes are giftable with their taste and a handmade bonus',async()=>{
  const {giftBonusForItem}=await import('../dist/game/field-crafting.js');
  const tart=kitchenItems.find(item=>item.id==='item.kitchen.dish.berry-tart');
  assert.equal(tart.tasteTag,'sweet');
  assert.equal(giftBonusForItem(tart),8);
  const recipes=kitchenRecipes(at('tower0'));
  assert.equal(recipes.length,227);
  assert.equal(recipes.filter(row=>row.known).length,34);
});

test('kitchen tab renders Proposal 1 unified layout with clickable map zones, stove strip, parchment hero, 3 sub-tabs, and exact pixel sizes',async()=>{
  const {houseWindowView}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  state.items['item.kitchen.dish.berry-tart']=1;
  state.items['item.yard.crop.z03']=2;
  const view=houseWindowView(state,{tab:'kitchen',kitchen:{sub:'cook',pick:'kitchen.turnip-stew'}});
  assert.match(view,/data-act="house-tab" data-id="kitchen" aria-selected="true">(?:<span class="ds-tab__label">)?주방/u);
  assert.match(view,/background-image:url\('\.\/assets\/yard\/kitchen\.png'\)/u);
  assert.equal((view.match(/data-act="kitchen-map"/gu) || []).length,3,'stove, counter, and table clickable map zones');
  assert.equal((view.match(/class="ds-hotspot__label"/gu) || []).length,3,'stove, counter, and table floor pills');
  assert.equal((view.match(/role="tab" data-act="kitchen-sub"/gu) || []).length,3,'cook, table, and pantry sub-tabs');
  // 장보기는 수량 토글 + 사기 단추 결합(DS 4-4-7) — 고정 묶음 「1개 | 5개」를 쓰지 않는다.
  assert.match(view,/class="ds-qty-action ds-qty-action--sm kx-pantry-qty" data-ds-qty-action>[\s\S]*?data-act="kitchen-buy" data-id="item\.kitchen\.flour" data-count="1"/u);
  assert.doesNotMatch(view,/<span>5개<\/span>/u);
  assert.match(view,/data-act="kitchen-buy-missing" data-id="kitchen\.turnip-stew"/u);
  assert.match(view,/data-act="kitchen-cook" data-id="kitchen\.turnip-stew"/u);
  const tableView=houseWindowView(state,{tab:'kitchen',kitchen:{sub:'table'}});
  assert.match(tableView,/data-act="field-action" data-command="use" data-id="item\.kitchen\.dish\.berry-tart"/u);
  for (const html of [view,tableView]) {
    for (const m of html.matchAll(/<img class="kx-px x(\d)[^"]*" src="[^"]+" width="(\d+)" height="(\d+)"/gu)) {
      assert.equal(Number(m[2]),m[1]==='2' ? 72 : 36);
      assert.equal(m[2],m[3]);
    }
  }
  assert.ok(fs.existsSync(new URL('../dist/assets/yard/kitchen.png',import.meta.url)));
});

test('buyMissingPantry buys all missing pantry ingredients for a dish in one action',()=>{
  const state=at('tower0');
  state.items['item.yard.crop.z03']=2;
  const before=state.field.coins;
  assert.match(buyMissingPantry(state,'kitchen.turnip-stew',1),/정육 1 · 소금 1.*4닢/u);
  assert.equal(state.items['item.kitchen.meat'],1);
  assert.equal(state.items['item.kitchen.salt'],1);
  assert.equal(state.field.coins,before-4);
  assert.throws(()=>buyMissingPantry(state,'kitchen.turnip-stew',1),/부족 재료가 없어/u);
});

test('a city cookbook writes its dishes into the book, and its local ingredients are sold only there',()=>{
  const away=at('tower0');
  const stew=kitchenDishById.get('kitchen.d-5-03-01');
  assert.equal(stew.region,'redforge');
  assert.throws(()=>cookDish(away,stew.id,1),/노을쇠 향토 요리책을 사야/u);
  assert.throws(()=>buyCookbook(away,'redforge'),/노을쇠에 가야/u);
  const chili=REGION_PANTRY.find(item=>item.region==='redforge');
  assert.throws(()=>buyPantry(away,chili.id,1),/노을쇠에서만 파는/u);
  const state=at('tower0');
  state.place='redforge';
  state.visited.push('redforge');
  const local=kitchenLocal(state);
  assert.equal(local.name,'노을쇠');
  assert.equal(local.bought,false);
  assert.match(buyCookbook(state,'redforge'),/노을쇠 향토 요리책을 샀다 · 요리 \d+가지가 수첩에 적혔다 · 45닢/u);
  assert.throws(()=>buyCookbook(state,'redforge'),/이미 산/u);
  assert.match(buyPantry(state,chili.id,1),/샀다/u);
  assert.ok(kitchenRecipes(state).find(row=>row.dish.id===stew.id).known);
  assert.equal(stew.tier,2);
  assert.equal(stew.hp,28,'a second-tier soup restores 28%');
  state.place='tower0';
  state.visited.pop();
  roundTrip(state);
});

test('ripe crops and ranch delicacies raise the quality; quality scales recovery, gifts and meal uses',async()=>{
  const {giftBonusForItem}=await import('../dist/game/field-crafting.js');
  const state=at('tower0',{hp:20});
  state.items['item.yard.ripe.z03']=2;
  state.items['item.kitchen.meat']=1;
  state.items['item.kitchen.salt']=1;
  assert.match(cookDish(state,'kitchen.turnip-stew',1),/· ★★★/u,'two ripe turnips in one serving');
  later(state,60);
  assert.match(takeOutDish(state,0),/붉은 순무 스튜 ★★★ 1인분/u);
  const id='item.kitchen.dish.turnip-stew.q3';
  assert.equal(state.items[id],1);
  const item=kitchenItems.find(row=>row.id===id);
  assert.equal(item.name,'붉은 순무 스튜 ★★★');
  assert.equal(kitchenDishByItem.get(id).key,'turnip-stew');
  assert.equal(giftBonusForItem(item),giftBonusForItem(kitchenItems.find(row=>row.id==='item.kitchen.dish.turnip-stew'))+2);
  assert.match(eatKitchenDish(state,item).text,/HP \+36 · 효과 · 든든함 3회/u,'24% × 1.5 = 36%, and one more use');
  assert.equal(activeMeal(state).charges,3);
  roundTrip(state);
});

test('the remaining meal effects: generous gifts, a guard, an ember and a mana flow in combat',()=>{
  const state=at('tower0');
  const kitchen=()=>state.tower.yard.kitchen;
  state.tower.yard.kitchen={v:1,stoves:[null,null],meal:null};
  const t=state.clock.elapsedMinutes+(state.clock.backyardOffsetMinutes || 0);
  kitchen().meal={buff:'generous',until:t+600,charges:2};
  assert.equal(mealGiftBonus(state),1);
  assert.equal(mealGiftBonus(state,{spendCharge:true}),1);
  assert.equal(kitchen().meal.charges,1);
  kitchen().meal={buff:'might',until:t+600,charges:2};
  assert.deepEqual(mealCombatEffects(state,1),{guard:15,ember:0,mana:0});
  assert.deepEqual(mealCombatEffects(state,2),{guard:0,ember:0,mana:0});
  spendMealOnRound(state,2);
  assert.equal(kitchen().meal.charges,2,'only the first round of a fight spends it');
  spendMealOnRound(state,1);
  assert.equal(kitchen().meal.charges,1);
  kitchen().meal={buff:'ember',until:t+600,charges:2};
  assert.equal(mealCombatEffects(state,3).ember,10);
  assert.equal(mealCombatEffects(state,4).ember,0);
  kitchen().meal={buff:'mana',until:t+600,charges:1};
  state.player.sheet.resources.mp=0;
  assert.equal(mealCombatEffects(state,7).mana,0);
  assert.equal(mealCombatEffects(state,9).mana,10);
  spendMealOnRound(state,1);
  assert.equal(kitchen().meal.charges,1,'mana flow lasts by time');
  roundTrip(state);
});
