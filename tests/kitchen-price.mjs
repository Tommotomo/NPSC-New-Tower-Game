import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldView,fieldTradeView,performFieldAction} from '../dist/game/field-kit.js';
import {KITCHEN_DISHES,kitchenDishById,kitchenItems} from '../dist/game/kitchen-data.js';
import {createKitchenSellPrice} from '../dist/game/kitchen-price.js';
import {cookDish,takeOutDish} from '../dist/game/kitchen.js';
import {townShopItems,townShopPrice} from '../dist/game/city-markets.js';
import {ranchItems} from '../dist/game/ranch-data.js';
import {yardItems} from '../dist/game/yard-data.js';
import {specialRoomItems} from '../dist/game/special-room-data.js';
import {lootBasePrice} from '../dist/game/loot-price.js';
import {applyShopSellBonus} from '../dist/game/affinity-perks.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';

function stateAt(place='tower0') {
  const s=createGame({name:'요리 가격 검수'},{firstMeeting:'남라온',travelTogether:false});
  if(s.place!==place)advanceScene(s,{kind:'move',place,expectedTurn:s.turn},false);
  return s;
}
function prices(s) {return new Map(fieldTradeView(s,{type:'town-sell'}).sellOffers.map(row=>[row.id,row]));}
const ingredients=new Map([...townShopItems,...ranchItems,...yardItems,...specialRoomItems,...kitchenItems].map(item=>[item.id,item]));
const ingredientValue=id=>townShopPrice(id) ?? ingredients.get(id)?.price ?? lootBasePrice(ingredients.get(id)) ?? 2;

test('all 227 kitchen recipes sell above their reference ingredients, and every quality level is worth more',()=>{
  const s=stateAt();
  for(const dish of KITCHEN_DISHES)for(const id of dish.itemIds)s.items[id]=2;
  const before=structuredClone(s.items),offers=prices(s);
  assert.equal(KITCHEN_DISHES.length,227);
  for(const dish of KITCHEN_DISHES) {
    const cost=dish.ingredients.reduce((sum,spec)=>sum+Math.min(...spec.ids.map(ingredientValue))*spec.qty,0);
    const rows=dish.itemIds.map(id=>offers.get(id));
    assert.ok(rows.every(row=>row && Number.isSafeInteger(row.price) && row.price>cost),dish.name);
    assert.ok(rows[0].price>(dish.item?.price || 6)/2,dish.name+' old resale');
    for(let i=1;i<rows.length;i++)assert.ok(rows[i].price>rows[i-1].price,dish.name+' quality');
    for(const id of dish.itemIds)assert.equal(townShopPrice(id),undefined,'crafted dishes cannot be bought then instantly resold');
  }
  assert.deepEqual(s.items,before);
});

test('representative bread, buff stew, dairy, cake and legacy soup have deliberate new prices',()=>{
  const s=stateAt();
  const expected={
    'item.kitchen.dish.hearth-bread':12,
    'item.kitchen.dish.turnip-stew':20,
    'item.kitchen.dish.turnip-stew.q2':27,
    'item.kitchen.dish.turnip-stew.q3':35,
    'item.kitchen.dish.warm-milk':19,
    'item.kitchen.dish.berry-roll':24,
    'item.lab.dish.forest-soup':18,
  };
  for(const id of Object.keys(expected))s.items[id]=1;
  const offers=prices(s);
  for(const [id,price] of Object.entries(expected))assert.equal(offers.get(id).price,price,id);
  const html=fieldKitPanel(s,'shop',{shopId:'general',tradeMode:'sell'});
  assert.match(html,/붉은 순무 스튜/);
});

test('existing inventory receives the new quotes after restore without changing quantity, recipe or effects',()=>{
  const s=stateAt(),dish=kitchenDishById.get('kitchen.turnip-stew');
  for(const id of dish.itemIds)s.items[id]=3;
  s.items['item.lab.dish.forest-soup']=2;
  const items=structuredClone(s.items),recipe=JSON.stringify(dish),before=prices(s);
  validateRecord(s);const restored=restoreRecord(JSON.parse(JSON.stringify(s))),after=prices(restored);
  assert.deepEqual(restored.items,items);assert.equal(JSON.stringify(dish),recipe);
  for(const id of dish.itemIds)assert.equal(after.get(id).price,before.get(id).price);
  assert.equal(dish.hp,24);assert.equal(dish.buff,'hearty');
  assert.equal(after.get('item.lab.dish.forest-soup').price,18);
});

test('normal supplies, livestock goods, equipment, specialties and loot retain their existing resale rules',()=>{
  const s=stateAt('bellgate');
  for(const id of ['item.kitchen.meat','item.ranch.milk','item.town.gate-mail','item.town.trade-malt','floor-reward.75'])s.items[id]=2;
  const offers=prices(s);
  assert.equal(offers.get('item.kitchen.meat').price,1);
  assert.equal(offers.get('item.ranch.milk').price,6);
  assert.equal(offers.get('item.town.gate-mail').price,6);
  assert.equal(offers.get('floor-reward.75').price,61);
  assert.equal(offers.get('item.town.trade-malt').specialtyBonus,false);
  const remote=stateAt('tower0');remote.items['item.town.trade-malt']=1;
  assert.equal(prices(remote).get('item.town.trade-malt').specialtyBonus,true);
  const quote=createKitchenSellPrice(()=>{throw Error('ordinary goods must not enter recipe pricing');});
  for(const id of ['item.kitchen.meat','item.ranch.milk','unknown'])assert.equal(quote(id),null);
});

test('single and bulk sales pay the displayed dish price and retain quantity protections',()=>{
  for(const place of ['bellgate','tower0']) {
    const s=stateAt(place),id='item.kitchen.dish.turnip-stew.q3';s.items[id]=3;
    const trade=quantity=>{const view=fieldTradeView(s,{type:'town-sell',id});
      const row=view.sellOffers.find(row=>row.id===id),coins=s.field.coins;
      performFieldAction(s,{type:'town-sell',id,shopId:view.townShops[0].id,shopPlace:place,tradeDay:view.tradeDay,quantity:quantity==='all'?row.sellableQuantity:quantity,expectedRevision:s.field.revision});
      assert.equal(s.field.coins-coins,row.price*(quantity==='all'?row.sellableQuantity:quantity));
    };
    trade(1);assert.equal(s.items[id],2);trade('all');assert.equal(s.items[id],0);
    const coins=s.field.coins;assert.throws(()=>trade(1));assert.equal(s.field.coins,coins);
  }
});

test('a cooked three-star dish is quoted at the new price and remains compatible with bargaining',()=>{
  const s=stateAt();s.tower.clearedFloors=Array.from({length:10},(_,i)=>i+1);
  Object.assign(s.items,{'item.yard.ripe.z03':2,'item.kitchen.meat':1,'item.kitchen.salt':1});
  const ingredientsBefore={...s.items};cookDish(s,'kitchen.turnip-stew');
  s.clock.elapsedMinutes+=60;takeOutDish(s,0);
  const id='item.kitchen.dish.turnip-stew.q3',offer=prices(s).get(id);
  assert.equal(s.items[id],1);assert.equal(offer.price,35);
  assert.equal(s.items['item.yard.ripe.z03'],ingredientsBefore['item.yard.ripe.z03']-2);
  const bonus=applyShopSellBonus(offer.baseSellPrice,8,{shopSellBonusRate:0.15},{soldInShop:false});
  assert.equal(bonus.price,40);assert.equal(bonus.bonus,5);
  assert.equal(fieldView(s).sellOffers.find(row=>row.id===id).price,offer.price);
});

test('pricing caches the static recipe across qualities and rounds quality premiums without floating point drift',()=>{
  let reads=0;
  const quote=createKitchenSellPrice(id=>{reads++;return ingredientValue(id);});
  const dish=kitchenDishById.get('kitchen.turnip-stew');
  assert.equal(quote(dish.itemIds[0]),20);const once=reads;
  for(let i=0;i<10;i++)for(const id of dish.itemIds)quote(id);
  assert.equal(reads,once);
  const precise=createKitchenSellPrice(()=>42);
  assert.equal(precise(dish.itemIds[1]),243,'base 180 × 135% is exactly 243');
});
