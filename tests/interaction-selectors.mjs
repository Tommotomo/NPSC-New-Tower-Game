import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame} from '../dist/game/engine.js';
import {fieldView,fieldQuestView,fieldBagCount,fieldTradeView,performFieldAction} from '../dist/game/field-kit.js';
import {hudStatusData,statusData,presenceStatusData} from '../dist/ui/status-data.js';
import {withDerivedCache} from '../dist/game/derived-cache.js';

const quote=row=>Object.fromEntries(['id','name','owned','price','sellableQuantity','blocked','dynamic','sellBonus','sellBonusRate','sellBonusBy'].map(k=>[k,row[k]]));
test('small HUD selectors agree with notebook, quests and bag after state changes',()=>{
  for(const state of [createGame({name:'확인'}),createTrainingGame({name:'확인'})]) {
    for(const place of ['hall','prep','bellgate','redforge','sailport','floodgarden']) {
      state.place=place;state.field.coins+=1000;
      withDerivedCache(()=>{
        const full=fieldView(state),model=statusData(state),hud=hudStatusData(state);
        assert.deepEqual(fieldQuestView(state),full.quests);
        assert.equal(fieldBagCount(state),full.bag.reduce((n,item)=>n+item.quantity,0));
        assert.deepEqual(hud.career,model.career);assert.deepEqual(hud.effects,model.effects);
        assert.deepEqual(hud.affinityPerks,model.affinityPerks);assert.equal(hud.currency.amount,model.currency.amount);
        assert.equal(hud.place.environment,model.place.environment);
        const presence=presenceStatusData(state);
        for(const key of ['nearby','party','helpers'])assert.deepEqual(presence[key],model[key]);
      });
    }
  }
});
test('light trade quotes preserve stock, pricing, limits and blocked sales',()=>{
  const state=createGame({name:'확인'});state.field.coins=100000;
  state.field.dynamicItems=[{id:'item.rp.test',name:'기념돌',description:'기념품',category:'기념품',subcategory:'기념품',quantity:3,usable:false}];
  for(const place of ['prep','bellgate','redforge','sailport','floodgarden']) {
    state.place=place;
    const stock=fieldView(state).townShops.flatMap(shop=>shop.offers || []);
    for(const item of stock) state.items[item.id]=3;
    for(const coins of [0,100000]) {
      state.field.coins=coins;
      const full=fieldView(state),buy=fieldTradeView(state,{type:'town-buy'});
      assert.deepEqual(buy.townShops,full.townShops.filter(shop=>!shop.service));
      assert.equal(buy.tradeDay,full.tradeDay);
      for(const item of full.sellOffers) {
        const sell=fieldTradeView(state,{type:'town-sell',id:item.id});
        assert.equal(sell.sellOffers.length,1);assert.deepEqual(quote(sell.sellOffers[0]),quote(item));
      }
    }
  }
});


test('light preparation-room sales preserve the merchant in the settled receipt',()=>{
  const state=createTrainingGame({name:'판매 검증'});state.place='prep';state.field.coins=100;
  state.items['item.field.scroll']=2;
  const full=fieldView(state),offer=full.sellOffers.find(item=>item.id==='item.field.scroll');
  assert.ok(offer && !offer.blocked);
  assert.equal(fieldTradeView(state,{type:'sell',id:offer.id}).merchant,full.merchant);
  const coins=state.field.coins;
  performFieldAction(state,{type:'sell',id:offer.id,expectedRevision:state.field.revision});
  const receipt=state.log.findLast(line=>line.sale);
  assert.equal(receipt.sale.merchant,full.merchant);
  assert.ok(receipt.text.includes(full.merchant));
  assert.equal(state.field.coins,coins+offer.price);
});

test('dynamic-item sale quotes use the same canonical fields and equipped reservation as the visible menu',()=>{
  const state=createGame({name:'판매 검증'});state.place='prep';state.field.coins=1000;
  for (const extra of [{},{price:1000},{sellPrice:700},{bound:true},{floor:40},{kind:'재료',usage:'제작 보강재'}]) {
    for (const quantity of [1,3]) {
      const item={id:'item.rp.quote',name:'장면 장비',category:'장비',subcategory:'무기',description:'장면에서 얻은 장비',quantity,...extra};
      state.field.dynamicItems=[item];state.field.equipped={weapon:item.id};
      const full=fieldView(state).sellOffers.find(row=>row.id===item.id);
      const slim=fieldTradeView(state,{type:'sell',id:item.id}).sellOffers[0];
      assert.deepEqual(quote(slim),quote(full));
      assert.equal(slim.allPrice,full.allPrice);assert.equal(slim.allBlocked,full.allBlocked);
      assert.equal(slim.sellableQuantity,Math.max(0,quantity-1));
    }
  }
});
