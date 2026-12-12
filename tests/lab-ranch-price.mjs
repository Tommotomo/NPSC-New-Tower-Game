import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldTradeView,performFieldAction} from '../dist/game/field-kit.js';
import {performCraft} from '../dist/game/field-crafting.js';
import {LAB_PROJECTS,labItems} from '../dist/game/lab-data.js';
import {createLabSellPrice} from '../dist/game/lab-price.js';
import {RANCH_RECIPES,RANCH_AGING_RECIPES,RANCH_PRODUCE_ITEMS,ranchItems} from '../dist/game/ranch-data.js';
import {ranchSellPrice} from '../dist/game/ranch-price.js';
import {processRanchRecipe,startRanchAging,claimRanchAging,shipRanchItem} from '../dist/game/ranch.js';
import {shipPrice,shippingView,settleRanchShipping} from '../dist/game/ranch-shipping.js';
import {townShopItems,townShopPrice} from '../dist/game/city-markets.js';
import {expeditionItems} from '../dist/game/expedition.js';
import {yardItems} from '../dist/game/yard-data.js';
import {specialRoomItems} from '../dist/game/special-room-data.js';
import {lootBasePrice} from '../dist/game/loot-price.js';

const projects=LAB_PROJECTS.filter(project=>project.kind!=='dish' && project.kind!=='stone');
const ranchRecipes=[...RANCH_RECIPES,...RANCH_AGING_RECIPES];
const items=new Map([...townShopItems,...expeditionItems,...ranchItems,...yardItems,...specialRoomItems,...labItems].map(item=>[item.id,item]));
const reference=id=>{
  assert.ok(items.has(id),'known ingredient: '+id);
  return townShopPrice(id) ?? items.get(id).price ?? lootBasePrice(items.get(id)) ?? 2;
};
const previousPrice=item=>item.sellPrice ?? Math.max(1,Math.floor(item.price/2));
function at() {
  const state=createGame({name:'제작품 가격 검수'},{firstMeeting:'남라온',travelTogether:false});
  const floors=Array.from({length:22},(_,n)=>n);
  state.place='tower0';
  state.visited=[...new Set([...state.visited,'bellgate','orchardfold',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:0,highestFloor:21,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=20),observedFloors:floors.slice(1).filter(n=>n<=20),hornObserved:true});
  state.field.coins=5000;
  validateRecord(state);
  return state;
}
const offers=state=>new Map(fieldTradeView(state,{type:'town-sell'}).sellOffers.map(row=>[row.id,row]));
function sell(state,id,quantity=1) {
  const view=fieldTradeView(state,{type:'town-sell',id});
  const row=view.sellOffers.find(row=>row.id===id),coins=state.field.coins;
  performFieldAction(state,{type:'town-sell',id,quantity,shopId:view.townShops[0].id,
    shopPlace:state.place,tradeDay:view.tradeDay,expectedRevision:state.field.revision});
  assert.equal(state.field.coins-coins,row.price*quantity);
}

test('all 85 lab products cover consumed materials and recurring craft fees without lowering existing prices',()=>{
  const state=at();
  for(const project of projects) {
    state.items[project.result.id]=1;
    for(const input of project.recipe.ingredients)for(const id of input.ids)state.items[id]=input.qty;
  }
  const quotes=offers(state);
  assert.equal(projects.length,85);
  for(const project of projects) {
    const cost=project.recipe.coins+project.recipe.ingredients.reduce((sum,input)=>
      sum+Math.min(...input.ids.map(reference))*input.qty,0);
    const resale=project.recipe.coins+project.recipe.ingredients.reduce((sum,input)=>
      sum+Math.max(...input.ids.map(id=>quotes.get(id).baseSellPrice))*input.qty,0);
    const price=quotes.get(project.result.id).baseSellPrice;
    assert.ok(Number.isSafeInteger(price) && price>cost,project.id+' covers reference cost');
    assert.ok(price>resale,project.id+' beats selling raw ingredients');
    assert.ok(price>=previousPrice(project.result),project.id+' keeps an adequate old price');
    assert.equal(townShopPrice(project.result.id),undefined,'no buy/resell loop');
  }
});

test('all 35 ranch processing paths cover intermediate goods and alternative ingredients, with shipping parity',()=>{
  const state=at();
  for(const recipe of ranchRecipes) {
    state.items[recipe.output.id]=recipe.output.count;
    for(const input of recipe.inputs)for(const id of [input.id,...(input.altIds || [])])state.items[id]=input.count;
  }
  const quotes=offers(state);
  assert.equal(ranchRecipes.length,35);
  for(const recipe of ranchRecipes) {
    let cost=0,resale=0;
    for(const input of recipe.inputs) {
      const ids=[input.id,...(input.altIds || [])];
      cost+=Math.min(...ids.map(id=>Math.max(reference(id),quotes.get(id).baseSellPrice)))*input.count;
      resale+=Math.max(...ids.map(id=>quotes.get(id).baseSellPrice))*input.count;
    }
    const price=quotes.get(recipe.output.id).baseSellPrice;
    assert.ok(Number.isSafeInteger(price) && price*recipe.output.count>cost,recipe.id+' covers reference cost');
    assert.ok(price*recipe.output.count>resale,recipe.id+' beats every alternative raw sale');
    assert.ok(price>=previousPrice(items.get(recipe.output.id)),recipe.id+' does not fall');
    assert.equal(shipPrice(recipe.output.id),price,recipe.id+' shop and shipping');
    assert.equal(townShopPrice(recipe.output.id),undefined,'no buy/resell loop');
  }
});

test('representative lab and ranch quotes preserve ordinary goods and the previous kitchen balance',()=>{
  const state=at();
  const expected={
    'item.lab.mist-salve':16,'item.lab.orban-spear':105,'item.lab.hive-guard':70,'item.lab.firstrain-vial':336,
    'item.ranch.chicken-mayo':11,'item.ranch.cheese':31,'item.ranch.truffle-cheese':116,
    'item.ranch.wool-blanket':190,'item.ranch.unicorn-brocade':554,
    'item.kitchen.dish.turnip-stew.q3':35,'item.lab.dish.forest-soup':18,
    'item.ranch.egg':3,'item.ranch.milk':6,'item.kitchen.meat':1,'loot.Z01.1':9,
  };
  for(const id of Object.keys(expected))state.items[id]=1;
  const quotes=offers(state);
  for(const [id,price] of Object.entries(expected))assert.equal(quotes.get(id).baseSellPrice,price,id);
  const processed=new Set(ranchRecipes.map(recipe=>recipe.output.id));
  for(const item of RANCH_PRODUCE_ITEMS.filter(item=>!processed.has(item.id))) {
    assert.equal(ranchSellPrice(item.id),null,item.id);
    if(item.id!=='item.ranch.hay')assert.equal(shipPrice(item.id),previousPrice(item),item.id);
  }
  assert.equal(shipPrice('item.ranch.hay'),0);
  assert.equal(shipPrice('item.lab.mist-salve'),0);
  const labPrice=createLabSellPrice(()=>{throw Error('not a lab product');});
  for(const id of ['unknown','item.ranch.milk','item.lab.dish.forest-soup'])assert.equal(labPrice(id),null);
});

test('crafting and selling a researched artifact consumes the original fee and materials while retaining the research sample',()=>{
  const state=at(),project=projects.find(project=>project.id==='lab.horn-bell');
  state.tower.yard.lab.done.push(project.id);
  state.items['loot.Z01.3']=1;
  for(const input of project.recipe.ingredients)state.items[input.ids[0]]=input.qty;
  const coins=state.field.coins;
  const result=performCraft(state,'craft.'+project.id,1);
  assert.equal(result.crafted.quantity,1);
  assert.equal(state.field.coins,coins-project.recipe.coins,'no repeated research fee');
  for(const input of project.recipe.ingredients)assert.equal(state.items[input.ids[0]] || 0,0);
  assert.equal(state.items['loot.Z01.3'],1);
  assert.equal(state.items[project.result.id],1);
  sell(state,project.result.id);
  assert.equal(state.items[project.result.id],0);
  assert.equal(state.items['loot.Z01.3'],1);
  validateRecord(state);
});

test('milk processing and timed cheese aging retain the recipe, wait and effect through save restore',()=>{
  let state=at();
  state.items['item.ranch.milk']=2;
  state.items['item.ranch.truffle']=1;
  assert.equal(processRanchRecipe(state,'cheese').count,1);
  assert.equal(state.items['item.ranch.milk'] || 0,0);
  assert.equal(offers(state).get('item.ranch.cheese').price,31);
  const recipe=RANCH_AGING_RECIPES.find(recipe=>recipe.id==='truffle-cheese');
  const result=startRanchAging(state,recipe.id);
  assert.ok(result.ok,result.reason);
  assert.equal(result.job.readyAt-result.job.startedAt,recipe.minutes);
  assert.equal(state.items['item.ranch.cheese'] || 0,0);
  assert.equal(state.items['item.ranch.truffle'] || 0,0);
  const savedJob=structuredClone(state.tower.yard.ranch.aging);
  validateRecord(state);state=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(state.tower.yard.ranch.aging,savedJob);
  assert.equal(claimRanchAging(state,result.job.id).ok,false,'cannot claim early');
  state.clock.elapsedMinutes+=recipe.minutes;
  assert.equal(claimRanchAging(state,result.job.id).count,1);
  assert.equal(state.items[recipe.output.id],1);
  assert.equal(offers(state).get(recipe.output.id).price,116);
  assert.equal(claimRanchAging(state,result.job.id).ok,false,'cannot claim twice');
  const effect=structuredClone(items.get(recipe.output.id).effect);
  sell(state,recipe.output.id);
  assert.deepEqual(items.get(recipe.output.id).effect,effect);
  validateRecord(state);
});

test('existing pending shipping boxes retain quantities and timing, pay new prices once and preserve previous receipts',()=>{
  let state=at();
  state.items['item.ranch.chicken-mayo']=3;
  state.items['item.ranch.cheese']=2;
  state.tower.yard.ranch.shipped={at:0,coins:18,count:3};
  assert.ok(shipRanchItem(state,'item.ranch.chicken-mayo',3).ok);
  assert.ok(shipRanchItem(state,'item.ranch.cheese',2).ok);
  const box=structuredClone(state.tower.yard.ranch.shipping);
  const receipt=structuredClone(state.tower.yard.ranch.shipped);
  const inventory=structuredClone(state.items),coins=state.field.coins;
  validateRecord(state);state=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(state.items,inventory);
  assert.deepEqual(state.tower.yard.ranch.shipping,box);
  assert.deepEqual(state.tower.yard.ranch.shipped,receipt,'already paid receipts are not repriced');
  assert.equal(shippingView(state).coins,95);
  assert.equal(settleRanchShipping(state),null);
  state.clock.elapsedMinutes+=shippingView(state).pickupLeft;
  assert.deepEqual(settleRanchShipping(state),{coins:95,count:5});
  assert.equal(state.field.coins,coins+95);
  assert.equal(settleRanchShipping(state),null);
  assert.equal(state.field.coins,coins+95);
  validateRecord(state);
});
