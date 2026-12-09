import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {KITCHEN_DISHES,KITCHEN_ICON_BY_ITEM,PANTRY,kitchenItems} from '../dist/game/kitchen-data.js';
import {
  addStove,buyPantry,cancelCook,cookDish,eatKitchenDish,kitchenDishUse,kitchenReadyCount,kitchenRecipes,kitchenStoves,takeOutAll,takeOutDish,
} from '../dist/game/kitchen.js';
import {activeMeal,mealPassageRelief} from '../dist/game/kitchen-meal.js';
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
  assert.equal(KITCHEN_DISHES.length,26);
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
  assert.match(cookDish(state,'kitchen.turnip-stew',1),/화덕 1에 붉은 순무 스튜를 1인분 올렸다/u);
  assert.equal(state.items['item.yard.crop.z03'],0,'plain crops go first');
  assert.equal(state.items['item.yard.ripe.z03'],1);
  state=roundTrip(state);
  assert.equal(kitchenStoves(state)[0].done,false);
  assert.throws(()=>takeOutDish(state,0),/아직 익는 중/u);
  assert.match(cancelCook(state,0),/내리고 재료를 돌려받았다/u);
  assert.equal(state.items['item.yard.crop.z03'],2);
  assert.equal(state.items['item.kitchen.meat'],2);
  cookDish(state,'kitchen.turnip-stew',1);
  later(state,60);
  assert.equal(kitchenReadyCount(state),1);
  assert.match(takeOutAll(state),/1가지를 꺼냈다/u);
  assert.equal(state.items['item.kitchen.dish.turnip-stew'],1);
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
  assert.match(eatKitchenDish(state,tea).text,/MP \+\d+ · 집중\(\+1\) 준비/u);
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
  assert.equal(recipes.length,26);
});

test('kitchen tab renders the map with floor labels, table, pantry, stoves and the recipe book with exact pixel sizes',async()=>{
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  state.items['item.kitchen.dish.berry-tart']=1;
  const view=backyardWindowView(state,{tab:'kitchen'});
  assert.match(view,/data-act="yard-tab" data-id="kitchen" aria-selected="true">주방/u);
  assert.match(view,/background-image:url\('\.\/assets\/yard\/kitchen\.png'\)/u);
  assert.equal((view.match(/class="kx-floor"/gu) || []).length,4,'two stoves, the counter and the table');
  assert.match(view,/data-act="kitchen-buy" data-id="item\.kitchen\.flour" data-count="5"/u);
  assert.match(view,/data-act="kitchen-cook" data-id="kitchen\.forest-soup"/u);
  for (const m of view.matchAll(/<img class="kx-px x(\d)[^"]*" src="[^"]+" width="(\d+)" height="(\d+)"/gu)) {
    assert.equal(Number(m[2]),m[1]==='2' ? 72 : 36);
    assert.equal(m[2],m[3]);
  }
  assert.ok(fs.existsSync(new URL('../dist/assets/yard/kitchen.png',import.meta.url)));
});
