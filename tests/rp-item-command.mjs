import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,takeDynamicItem} from '../dist/game/field-kit.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {recoverPurchasedItem} from '../dist/game/rp-item-command.js';

const newGame=()=>createGame({name:'단비'});

function purchase(state,gm,{spent=2,items=[]}={}) {
  advanceScene(state,{kind:'act',text:'가게에서 오늘 찾던 것을 산다.',expectedTurn:state.turn},true);
  const id=state.pendingReply.id;
  const coinUpdates=spent ? [{action:'spend',amount:spent,reason:'물품 구매',evidence:gm.split(/(?<=\.)\s/u)[0]}] : [];
  finishScene(state,id,{text:JSON.stringify({version:1,scene:[{gm}],choices:null,updates:[],partyEvents:[],questUpdates:[],
    itemUpdates:items,coinUpdates,discoveries:[],travel:null})});
  return id;
}

test('a structured purchase missing its catalog item is recovered without a second payment',()=>{
  const state=newGame();
  const item=fieldView(state).townShops.find(shop=>shop.id==='general').offers[0];
  const gm='단비는 동화 '+item.price+'닢을 지불하고 '+item.name+' 한 병을 장만했다.';
  const id=purchase(state,gm,{spent:item.price});
  assert.equal(state.items[item.id] || 0,0);
  const paid=state.field.coins;
  const {itemChange,receipt,purchaseTurn}=recoverPurchasedItem(state,{name:item.name,category:'기념품',description:'다른 설명'});
  assert.equal(itemChange.id,item.id);
  assert.equal(itemChange.category,item.category);
  assert.equal(itemChange.quantity,1);
  assert.equal(purchaseTurn,1);
  assert.equal(receipt.rpItemRecoveryOf,id);
  assert.equal(state.items[item.id],1);
  assert.equal(state.field.coins,paid);
  validateRecord(state);
  takeDynamicItem(state,item.id,1);
  const saved=restoreRecord(structuredClone(state));
  assert.throws(()=>recoverPurchasedItem(saved,{name:item.name}),/이미 전부 기록/);
  assert.equal(saved.items[item.id],0);
});

test('separate payment and directed delivery verify an exact quantity and allow partial recovery',()=>{
  const state=newGame();
  purchase(state,'단비는 값으로 동화 2닢을 건넸다. 상인이 단비에게 푸른 유리잔 두 개를 건네주었다.');
  const coins=state.field.coins;
  assert.throws(()=>recoverPurchasedItem(state,{name:'푸른 유리잔',quantity:3}),/수량은 2개/);
  const {itemRecovery:first}=advanceScene(state,{
    kind:'act',expectedTurn:state.turn,
    text:'/아이템 푸른 유리잔 | 수량=1 | 분류=기념품 | 설명=빛을 비추면 푸르다. | 옵션=내열 유리',
  },false);
  const rest=recoverPurchasedItem(state,{name:'푸른유리잔',description:'기존 설명을 덮지 않는다.'});
  assert.equal(first.itemChange.id,rest.itemChange.id);
  assert.equal(rest.itemChange.quantity,1);
  const item=fieldView(state).bag.find(row=>row.id===first.itemChange.id);
  assert.equal(item.quantity,2);
  assert.equal(item.category,'기념품');
  assert.equal(item.description,'빛을 비추면 푸르다.');
  assert.equal(item.optionText,'내열 유리');
  assert.equal(state.field.coins,coins);
});

test('default recovery follows the newest matching purchase and never falls back past a recorded purchase',()=>{
  const state=newGame();
  const first=purchase(state,'단비는 동화 2닢을 지불하고 명주 손수건을 샀다.');
  const gm='단비는 동화 2닢을 지불하고 명주 손수건을 샀다.';
  const second=purchase(state,gm,{items:[{action:'add',id:null,name:'명주 손수건',category:'기념품',subcategory:null,
    description:null,effect:null,quantity:1,evidence:gm}]});
  assert.ok(state.log.some(line=>line.rpItemOf===second));
  assert.throws(()=>recoverPurchasedItem(state,{name:'명주 손수건'}),/2턴.*이미 전부 기록/);
  assert.equal(recoverPurchasedItem(state,{name:'명주 손수건',turn:1}).receipt.rpItemRecoveryOf,first);
  assert.equal(fieldView(state).bag.find(row=>row.name==='명주 손수건').quantity,2);
});

test('a shorter name does not recover the same purchased item twice',()=>{
  const gm='단비는 동화 2닢을 지불하고 비단 망토를 샀다.';
  for (const alreadyRecorded of [false,true]) {
    const state=newGame();
    const item={action:'add',id:null,name:'비단 망토',category:'장비',subcategory:'방어구',
      description:null,effect:null,quantity:1,evidence:gm};
    purchase(state,gm,{items:alreadyRecorded ? [item] : []});
    if (!alreadyRecorded) recoverPurchasedItem(state,{name:item.name});
    assert.throws(()=>recoverPurchasedItem(state,{name:'망토'}),/이미 전부 기록/);
    assert.equal(fieldView(state).bag.find(row=>row.name===item.name).quantity,1);
    assert.ok(!fieldView(state).bag.some(row=>row.name==='망토'));
  }
});

test('payment alone, quotes, plans, gifts, NPC purchases, and browsing another item prove no acquisition',()=>{
  for (const line of [
    '', '“단비는 비단 망토를 샀다.”라고 상인이 말했다.', '단비는 비단 망토를 사기로 했다.',
    '상인은 단비에게 비단 망토를 선물했다.', '사현서가 비단 망토를 샀다.',
    '사현서가 계산대 앞에 섰다. 비단 망토를 샀다.',
    '단비는 비단 망토를 구경한 뒤 양모 장갑을 샀다.',
    '단비는 비단 망토를 사지 않았다.', '단비는 비단 망토를 예약했지만 받지 못했다.',
  ]) {
    const state=newGame();
    purchase(state,'단비는 동화 2닢을 지불했다. '+line);
    const snapshot=structuredClone(state);
    assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/장면을 찾지 못했어/,line);
    assert.deepEqual(state,snapshot,line);
  }
});

test('a narrated purchase without a debit and recovery during a pending reply are rejected',()=>{
  const state=newGame();
  purchase(state,'단비는 비단 망토를 장만했다.',{spent:0});
  assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/장면을 찾지 못했어/);
  advanceScene(state,{kind:'act',text:'주변을 둘러본다.',expectedTurn:state.turn},true);
  assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/진행 중인 장면/);
});
