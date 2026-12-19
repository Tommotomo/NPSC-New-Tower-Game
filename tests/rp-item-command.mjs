import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,grantDynamicItem,performFieldAction,takeDynamicItem} from '../dist/game/field-kit.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {recoverPurchasedItem} from '../dist/game/rp-item-command.js';

const newGame=()=>createGame({name:'단비'});

test('/치트 grants registered expedition loot to the normal bag without a model, payment, or turn',()=>{
  const state=newGame(), id='loot.Z02.1', text='/치트 물먹은 삼실 2개';
  state.ui.draft=text;
  const before=structuredClone(state);
  const run=input=>advanceScene(state,{kind:'act',text:input,expectedTurn:state.turn},true);
  const {itemGrant:{receipt,itemChange}}=run(text);
  assert.equal(itemChange.id,id);
  assert.equal(itemChange.name,'물먹은 삼실');
  assert.equal(itemChange.category,'재료');
  assert.equal(itemChange.quantity,2);
  assert.equal(state.items[id],2);
  assert.equal(state.field.coins,before.field.coins);
  assert.equal(state.field.revision,before.field.revision+1);
  assert.equal(state.turn,before.turn);
  assert.equal(state.place,before.place);
  assert.deepEqual(state.clock,before.clock);
  assert.equal(state.pendingReply,undefined);
  assert.equal(state.ui.draft,'');
  assert.deepEqual(state.log.slice(before.log.length),[receipt]);
  assert.equal(receipt.fieldAction,'rp-item-cheat');
  assert.equal(receipt.audience,'player');
  assert.equal(receipt.rpItemRecoveryOf,undefined);
  assert.equal(run('/치트 '+id).itemGrant.itemChange.quantity,1);
  validateRecord(state);
  const saved=restoreRecord(structuredClone(state));
  assert.equal(fieldView(saved).bag.find(item=>item.id===id).quantity,3);
});

test('/치트 preserves an existing scene item and leaves state untouched if the item or quantity is invalid',()=>{
  const state=newGame();
  const registered=grantDynamicItem(state,{name:'푸른 손거울',description:'가장자리에 푸른 유리가 박혔다.',optionText:'빛에 반응'});
  const run=text=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
  const before=structuredClone(state);
  assert.throws(()=>run('/치트 존재하지 않는 물건 2개'),/찾지 못했어|등록/u);
  assert.throws(()=>run('/치트 푸른 손거울 -2개'),/수량/u);
  assert.deepEqual(state,before);
  assert.equal(run('/치트 푸른손거울 2개').itemGrant.itemChange.id,registered.id);
  assert.deepEqual(state.field.dynamicItems,[{...before.field.dynamicItems[0],quantity:3}]);
  validateRecord(state);
});

function recordScene(state,gm,{spent=2,items=[],declaration='가게에서 오늘 찾던 것을 산다.'}={}) {
  advanceScene(state,{kind:'act',text:declaration,expectedTurn:state.turn},true);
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
  const id=recordScene(state,gm,{spent:item.price});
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
  recordScene(state,'단비는 값으로 동화 2닢을 건넸다. 상인이 단비에게 푸른 유리잔 두 개를 건네주었다.');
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
  const first=recordScene(state,'단비는 동화 2닢을 지불하고 명주 손수건을 샀다.');
  const gm='단비는 동화 2닢을 지불하고 명주 손수건을 샀다.';
  const second=recordScene(state,gm,{items:[{action:'add',id:null,name:'명주 손수건',category:'기념품',subcategory:null,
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
    recordScene(state,gm,{items:alreadyRecorded ? [item] : []});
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
    recordScene(state,'단비는 동화 2닢을 지불했다. '+line);
    const snapshot=structuredClone(state);
    assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/장면을 찾지 못했어/,line);
    assert.deepEqual(state,snapshot,line);
  }
});

test('a narrated purchase without a debit and recovery during a pending reply are rejected',()=>{
  const state=newGame();
  recordScene(state,'단비는 비단 망토를 장만했다.',{spent:0});
  assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/장면을 찾지 못했어/);
  advanceScene(state,{kind:'act',text:'주변을 둘러본다.',expectedTurn:state.turn},true);
  assert.throws(()=>recoverPurchasedItem(state,{name:'비단 망토'}),/진행 중인 장면/);
});

test('/아이템 restores both rings to the shared bag for manual equipment after a completed exchange',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'사현서',travelTogether:true});
  advanceScene(state,{kind:'act',text:'/신뢰 사현서 80',expectedTurn:state.turn},false);
  const id=recordScene(state,'단비와 사현서는 경화백동 반지 한 쌍을 나누어 각자의 약지에 하나씩 꼈다.',{
    spent:0,declaration:'사현서와 약혼반지를 하나씩 나누어 낀다.',
  });
  const sourceTurn=state.turn;
  recordScene(state,'단비는 창가의 등불을 바라봤다.',{spent:0,declaration:'창가를 살핀다.'});
  const turn=state.turn,coins=state.field.coins,clock=structuredClone(state.clock);
  const command='/아이템 [경화백동 반지] | 턴='+sourceTurn;
  assert.throws(()=>recoverPurchasedItem(state,{name:'경화백동 반지',quantity:3}),/수량은 2개/);
  const {itemRecovery:{itemChange,receipt}}=advanceScene(state,{kind:'act',text:command,expectedTurn:turn},true);
  assert.equal(receipt.rpItemRecoveryOf,id);
  assert.equal(receipt.rpItemSourceTurn,sourceTurn);
  assert.equal(itemChange.name,'경화백동 반지');
  assert.equal(itemChange.quantity,2);
  const view=fieldView(state),ring=view.bag.find(item=>item.id===itemChange.id);
  assert.equal(ring.quantity,2);
  assert.equal(ring.subcategory,'장신구·부적');
  assert.equal(ring.giftKind,undefined);
  assert.equal(state.field.coins,coins);
  assert.equal(state.turn,turn);
  assert.deepEqual(state.clock,clock);
  assert.equal(state.pendingReply ?? null,null);
  assert.equal(view.equipment.find(slot=>slot.id==='accessory').item,null);
  assert.equal(view.companionEquipment.find(row=>row.name==='사현서').slots.find(slot=>slot.id==='accessory').item,null);
  for (const person of [undefined,'사현서']) {
    performFieldAction(state,{type:'equip',id:ring.id,slot:'accessory',person,expectedRevision:state.field.revision});
  }
  validateRecord(state);
  const restored=restoreRecord(structuredClone(state));
  const equipped=fieldView(restored);
  assert.equal(equipped.equipment.find(slot=>slot.id==='accessory').item.id,ring.id);
  assert.equal(equipped.companionEquipment.find(row=>row.name==='사현서').slots.find(slot=>slot.id==='accessory').item.id,ring.id);
  assert.equal(equipped.bag.find(item=>item.id===ring.id).spareQuantity,0);
  assert.throws(()=>recoverPurchasedItem(restored,{name:'반지'}),/이미 전부 기록/);
});

const originalRing='경화백동 반지', renamedRing='경화 백동 약혼 반지';
const ringDescription='백한결과 위재이의 약혼 반지. 안쪽에는 서로의 이름과 생일이 각인되어 있다.';
const engagement='백한결과 위재이는 경화백동 반지 한 쌍을 나누어 각자의 약지에 하나씩 꼈다.';

function recordEngagement(gm=engagement,items=[]) {
  const state=createGame({name:'백한결'},{firstMeeting:'위재이',travelTogether:true});
  state.turn=602;
  const id=recordScene(state,gm,{spent:0,items,declaration:'위재이와 약혼반지를 하나씩 나누어 낀다.'});
  assert.equal(state.turn,603);
  return {state,id};
}

test('a renamed ring is recovered at its specified turn with the requested description and an accessory slot',()=>{
  const {state,id}=recordEngagement();
  recordScene(state,'백한결은 창밖을 살폈다.',{spent:0,declaration:'창밖을 본다.'});
  const text='/아이템 ['+renamedRing+'] | 수량=2 | 분류= | 세부분류=악세사리 | 설명='+ringDescription+' | 옵션= | 턴=603';
  const before=structuredClone(state);
  assert.throws(()=>recoverPurchasedItem(state,{name:renamedRing}),/장면을 찾지 못했어/u);
  const {itemRecovery:{itemChange,receipt}}=advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
  assert.equal(itemChange.name,renamedRing);
  assert.equal(itemChange.quantity,2);
  assert.equal(receipt.rpItemRecoveryOf,id);
  assert.equal(receipt.rpItemSourceTurn,603);
  assert.equal(state.field.coins,before.field.coins);
  assert.deepEqual(state.clock,before.clock);
  assert.equal(state.turn,before.turn);
  assert.equal(state.pendingReply ?? null,null);

  const restored=restoreRecord(structuredClone(state));
  validateRecord(restored);
  const ring=fieldView(restored).bag.find(item=>item.id===itemChange.id);
  assert.equal(ring.category,'장비');
  assert.equal(ring.subcategory,'장신구·부적');
  assert.equal(ring.wearSlot,'accessory');
  assert.equal(ring.description,ringDescription);
  assert.equal(ring.optionText,undefined);
  for (const name of [originalRing,renamedRing,'반지']) {
    assert.throws(()=>recoverPurchasedItem(restored,{name,turn:603}),/이미 전부 기록/u);
  }
});

test('a renamed ring counts the original receipt and retains the existing bag entry',()=>{
  const {state,id}=recordEngagement(engagement,[{
    action:'add',id:null,name:originalRing,category:'장비',subcategory:'장신구·부적',
    description:null,effect:null,quantity:1,evidence:engagement,
  }]);
  const existing=fieldView(state).bag.find(item=>item.name===originalRing);
  assert.equal(existing.quantity,1);
  const {itemChange,receipt}=recoverPurchasedItem(state,{name:renamedRing,turn:603});
  assert.equal(receipt.rpItemRecoveryOf,id);
  assert.equal(itemChange.id,existing.id);
  assert.equal(itemChange.name,originalRing);
  assert.equal(itemChange.quantity,1);
  assert.equal(fieldView(state).bag.find(item=>item.id===existing.id).quantity,2);
  for (const name of [originalRing,renamedRing]) {
    assert.throws(()=>recoverPurchasedItem(state,{name,turn:603}),/이미 전부 기록/u);
  }
});

test('a new name cannot choose between two distinct rings acquired on the same turn',()=>{
  const {state}=recordEngagement('위재이가 경화백동 반지를 백한결의 왼손 약지에 끼워 주었다. '+
    '위재이가 은빛 서약 반지를 백한결의 오른손 약지에 끼워 주었다.');
  const before=structuredClone(state);
  assert.throws(()=>recoverPurchasedItem(state,{name:renamedRing,turn:603}),/반지.*(?:여러|둘|두 개|두 종류|하나로)|(?:여러|둘|두 개|두 종류|하나로).*반지/u);
  assert.deepEqual(state,before);
  assert.equal(recoverPurchasedItem(state,{name:originalRing,turn:603}).itemChange.quantity,1);
  assert.equal(recoverPurchasedItem(state,{name:'은빛 서약 반지',turn:603}).itemChange.quantity,1);
});

test('a ring put on the player or shared in a confirmed two-person scene can be recovered',()=>{
  for (const [gm,quantity] of [
    ['사현서가 경화백동 반지를 단비의 왼손 약지에 끼워 주었다.',1],
    ['사현서는 네 약지에 경화백동 반지를 끼워 주었다.',1],
    ['단비와 사현서는 [경화백동 반지]를 나누어 꼈다.',2],
    ['두 사람은 경화백동 반지를 나눠 꼈다.',2],
    ['단비는 사현서에게서 경화백동 반지를 받아 약지에 끼웠다.',1],
    ['상자에는 경화백동 반지 한 쌍이 놓여 있었다. 두 사람은 하나씩 나누어 꼈다.',2],
  ]) {
    const state=newGame();
    recordScene(state,gm,{spent:0,declaration:'사현서와 경화백동 반지를 서로 나누어 끼운다.'});
    assert.equal(recoverPurchasedItem(state,{name:'경화백동 반지'}).itemChange.quantity,quantity,gm);
  }
});

test('a ring already recorded by the original scene only leaves the other ring to restore',()=>{
  const state=newGame();
  const gm='단비와 사현서는 경화백동 반지 한 쌍을 나누어 각자의 약지에 하나씩 꼈다.';
  const name='경화백동 반지';
  const id=recordScene(state,gm,{spent:0,declaration:'사현서와 반지를 나누어 낀다.',items:[{
    action:'add',id:null,name,category:'장비',subcategory:'장신구·부적',description:null,effect:null,quantity:1,evidence:gm,
  }]});
  assert.ok(state.log.some(line=>line.rpItemOf===id && line.itemChange?.name===name));
  assert.equal(recoverPurchasedItem(state,{name:'['+name+']',quantity:2}).itemChange.quantity,1);
  assert.throws(()=>recoverPurchasedItem(state,{name:'['+name+']'}),/이미 전부 기록/);
  assert.equal(fieldView(state).bag.find(item=>item.name===name).quantity,2);
});

test('trying, already wearing, or putting a ring on somebody else does not establish a new receipt',()=>{
  const declaration='사현서와 경화백동 반지를 서로 나누어 끼운다.';
  for (const gm of [
    '채이레와 사현서는 경화백동 반지를 나누어 꼈다.',
    '두 사람은 경화백동 반지를 나누어 꼈다.',
    '사현서는 경화백동 반지를 자신의 약지에 끼웠다.',
    '단비는 경화백동 반지를 잠시 끼워 보았다.',
    '단비는 예전에 받은 경화백동 반지를 다시 꼈다.',
    '단비가 사현서의 약지에 경화백동 반지를 끼워 주었다.',
    '단비와 사현서는 경화백동 반지 한 개를 서로 번갈아 끼웠다.',
    '단비와 사현서는 경화백동 반지를 서로 끼우고 싶었다.',
    '상자에는 경화백동 반지 한 쌍이 놓여 있었다. 두 사람은 목걸이 하나씩 나누어 꼈다.',
    '사현서가 단비의 약지에 경화백동 반지를 끼워 주려 했다.',
    '“단비와 사현서는 경화백동 반지를 나누어 꼈다.”라고 적혀 있었다.',
  ]) {
    const state=newGame();
    recordScene(state,gm,{spent:0,declaration:gm.startsWith('두 사람은') ? '주변을 살핀다.' : declaration});
    assert.throws(()=>recoverPurchasedItem(state,{name:'경화백동 반지'}),/장면을 찾지 못했어/,gm);
  }
});

test('a colloquial ring placement is recorded on turn 603 under either the scene name or a new name',()=>{
  const gm='위재이가 백한결의 왼손 약지에 경화백동 반지를 껴주고 상자를 닫았다.';
  for (const name of [originalRing,renamedRing]) {
    const {state,id}=recordEngagement(gm);
    assert.throws(()=>recoverPurchasedItem(state,{name,turn:603,quantity:2}),/수량은 1개/u);
    const {itemChange,receipt,sourceTurn}=recoverPurchasedItem(state,{name,turn:603});
    assert.equal(itemChange.name,name);
    assert.equal(itemChange.quantity,1);
    assert.equal(sourceTurn,603);
    assert.equal(receipt.rpItemRecoveryOf,id);
    assert.equal(receipt.rpItemSourceTurn,603);
    assert.equal(fieldView(state).bag.find(item=>item.id===itemChange.id).wearSlot,'accessory');
  }
});

test('a gifted necklace within two turns uses the actual acquisition for aliases and replay',()=>{
  const original='경화백동 목걸이', renamed='두 사람의 서약 목걸이';
  for (const actualTurn of [601,605]) {
    const state=createGame({name:'백한결'});
    state.turn=actualTurn-1;
    const id=recordScene(state,'재이가 한결에게 경화백동 목걸이 한 개를 선물했다. 한결이 목걸이를 받아 들었다.',{
      spent:0,declaration:'위재이와 이야기를 나눈다.',
    });
    if (state.turn===601) {
      recordScene(state,'백한결은 받은 목걸이를 목에 걸었다.',{spent:0,declaration:'받은 선물을 살펴본다.'});
    }
    while (state.turn<603) recordScene(state,'백한결은 창밖을 살폈다.',{spent:0,declaration:'창밖을 본다.'});
    const before=structuredClone(state);
    const {itemChange,receipt,sourceTurn}=recoverPurchasedItem(state,{name:renamed,turn:603});
    assert.equal(itemChange.name,renamed);
    assert.equal(itemChange.quantity,1);
    assert.equal(sourceTurn,actualTurn);
    assert.equal(receipt.rpItemRecoveryOf,id);
    assert.equal(receipt.rpItemSourceTurn,actualTurn);
    assert.equal(state.field.coins,before.field.coins);
    assert.equal(state.turn,before.turn);
    const restored=restoreRecord(structuredClone(state));
    validateRecord(restored);
    assert.equal(fieldView(restored).bag.find(item=>item.id===itemChange.id).wearSlot,'accessory');
    assert.throws(()=>recoverPurchasedItem(restored,{name:original,turn:actualTurn}),/이미 전부 기록/u);
  }
});

test('two people each receiving a necklace leaves two unequipped accessories in the bag',()=>{
  const state=createGame({name:'백한결'});
  state.turn=602;
  recordScene(state,'백한결과 위재이는 경화백동 목걸이를 하나씩 나누어 서로의 목에 걸어 줬다.',{
    spent:0,declaration:'위재이와 목걸이를 하나씩 나누어 건다.',
  });
  const before=structuredClone(state);
  const {itemChange}=recoverPurchasedItem(state,{name:'경화백동 목걸이',turn:603});
  const necklace=fieldView(state).bag.find(item=>item.id===itemChange.id);
  assert.equal(necklace.quantity,2);
  assert.equal(necklace.wearSlot,'accessory');
  assert.deepEqual(necklace.equippedHolders,[]);
  assert.deepEqual(state.field.equipped,before.field.equipped);
  assert.deepEqual(state.field.companionEquipped,before.field.companionEquipped);
});

test('accessory aliases never substitute a ring for a necklace or choose between two nearby rings',()=>{
  const state=createGame({name:'백한결'});
  state.turn=601;
  const first=recordScene(state,'위재이가 백한결의 왼손 약지에 경화백동 반지를 끼워 주었다.',{spent:0});
  recordScene(state,'백한결이 창밖을 살폈다.',{spent:0});
  const second=recordScene(state,'위재이가 백한결의 오른손 약지에 은빛 서약 반지를 끼워 주었다.',{spent:0});
  const before=structuredClone(state);
  assert.throws(()=>recoverPurchasedItem(state,{name:'두 사람의 목걸이',turn:603}),/장면을 찾지 못했어/u);
  assert.throws(()=>recoverPurchasedItem(state,{name:renamedRing,turn:603}),/여러|둘|두 종류|구분/u);
  assert.deepEqual(state,before);
  const a=recoverPurchasedItem(state,{name:originalRing,turn:603});
  const b=recoverPurchasedItem(state,{name:'은빛 서약 반지',turn:603});
  assert.equal(a.receipt.rpItemRecoveryOf,first);
  assert.equal(b.receipt.rpItemRecoveryOf,second);
  assert.equal(a.itemChange.quantity,1);
  assert.equal(b.itemChange.quantity,1);
});

test('a nearby hint cannot pick gifts outside two turns or gifts given to somebody else',()=>{
  const state=createGame({name:'백한결'});
  state.turn=599;
  recordScene(state,'위재이가 백한결에게 경화백동 목걸이를 선물했다.',{spent:0});
  recordScene(state,'백한결이 창밖을 살폈다.',{spent:0});
  recordScene(state,'위재이가 채이레에게 경화백동 목걸이를 선물했다.',{spent:0});
  recordScene(state,'백한결은 두 사람을 바라봤다.',{spent:0});
  const before=structuredClone(state);
  assert.throws(()=>recoverPurchasedItem(state,{name:'경화백동 목걸이',turn:603}),/장면을 찾지 못했어/u);
  assert.deepEqual(state,before);
});

test('the turn 603 journal proves a single two-ring exchange across paragraphs and abbreviated names',()=>{
  const state=createGame({name:'백한결'},{firstMeeting:'위재이',travelTogether:true});
  state.turn=602;
  advanceScene(state,{
    kind:'act',text:'*한결이 재이의 손가락에 반지를 끼웠다.*',expectedTurn:602,
  },true);
  const id=state.pendingReply.id;
  const scene=[
    {gm:'한결이 회색 융 위에서 반지 한 짝을 집어 올렸다. 경화백동 표면에 빛이 흘렀다.'},
    {gm:'한결이 반지를 기울였다. 경화백동이 재이의 넷째 손가락 첫마디에 걸렸으나 반지가 미끄러지듯 제자리에 안착했다.'},
    {gm:'재이가 허리춤에서 반지 한 짝을 집어 올렸다. 한결의 것이었다.'},
    {gm:'재이가 한결의 넷째 손가락 끝에 반지를 가져다 댔다. 천천히 밀어 넣었다.'},
    {gm:'반지가 넷째 마디 뿌리에 안착했다.'},
    {gm:'나란히 반지를 낀 두 왼손이 화덕 불빛 아래 겹쳐 있었다.'},
  ];
  finishScene(state,id,{text:JSON.stringify({
    version:1,scene,choices:null,updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null,
  })});
  assert.equal(state.turn,603);

  state.turn=644;
  recordScene(state,'백한결은 창가에서 바람 소리를 들었다.',{spent:0,declaration:'창가를 본다.'});
  const text='/아이템 ['+renamedRing+'] | 수량=2 | 분류= | 세부분류=악세사리 | 설명='+ringDescription+' | 옵션= | 턴=603';
  const {itemRecovery:{itemChange,receipt,sourceTurn}}=advanceScene(state,{kind:'act',text,expectedTurn:645},true);
  assert.equal(itemChange.name,renamedRing);
  assert.equal(itemChange.quantity,2);
  assert.equal(sourceTurn,603);
  assert.equal(receipt.rpItemSourceTurn,603);
  assert.equal(receipt.rpItemRecoveryOf,id);

  const restored=restoreRecord(structuredClone(state));
  validateRecord(restored);
  const ring=fieldView(restored).bag.find(item=>item.id===itemChange.id);
  assert.equal(ring.quantity,2);
  assert.equal(ring.wearSlot,'accessory');
  assert.equal(ring.description,ringDescription);
  assert.deepEqual(ring.equippedHolders,[]);
  for (const name of [originalRing,renamedRing,'반지']) {
    assert.throws(()=>recoverPurchasedItem(restored,{name,turn:603}),/이미 전부 기록/u);
  }
});

const memoryNecklace='기억 보호 각인 목걸이';
const necklaceSeenInScene='은빛 사슬 목걸이';

function recordNecklaceScene(paragraphs,declaration='위재이와 목걸이를 살펴본다.') {
  const state=createGame({name:'백한결'},{firstMeeting:'위재이',travelTogether:true});
  state.turn=600;
  advanceScene(state,{kind:'act',text:declaration,expectedTurn:600},true);
  const id=state.pendingReply.id;
  finishScene(state,id,{text:JSON.stringify({
    version:1,scene:paragraphs.map(gm=>({gm})),choices:null,updates:[],partyEvents:[],questUpdates:[],
    itemUpdates:[],coinUpdates:[],discoveries:[],travel:null,
  })});
  assert.equal(state.turn,601);
  return {state,id};
}

test('a newly fitted necklace is recovered from a turn 601 clasp and collarbone result in separate paragraphs',()=>{
  for (const sceneName of [memoryNecklace,necklaceSeenInScene]) {
    const {state,id}=recordNecklaceScene([
      '재이가 상자에서 '+sceneName+'를 꺼냈다.',
      '재이의 두 손이 한결의 목덜미 뒤로 갔다. 작은 걸쇠가 맞물렸다.',
      '목걸이가 한결의 쇄골 위에 자리 잡았다.',
    ]);
    state.turn=644;
    recordScene(state,'백한결은 창밖을 바라보았다.',{spent:0,declaration:'창밖을 본다.'});
    const text='/아이템 ['+memoryNecklace+'] | 세부분류=악세사리 | 턴=601';
    const {itemRecovery:{itemChange,receipt,sourceTurn}}=advanceScene(state,{kind:'act',text,expectedTurn:645},true);
    assert.equal(itemChange.name,memoryNecklace);
    assert.equal(itemChange.quantity,1);
    assert.equal(sourceTurn,601);
    assert.equal(receipt.rpItemRecoveryOf,id);
    assert.equal(receipt.rpItemSourceTurn,601);
    assert.equal(state.turn,645);
    const restored=restoreRecord(structuredClone(state));
    validateRecord(restored);
    const necklace=fieldView(restored).bag.find(item=>item.id===itemChange.id);
    assert.equal(necklace.category,'장비');
    assert.equal(necklace.subcategory,'장신구·부적');
    assert.equal(necklace.wearSlot,'accessory');
    assert.equal(necklace.quantity,1);
    assert.deepEqual(necklace.equippedHolders,[]);
    for (const name of new Set([sceneName,memoryNecklace,'목걸이'])) {
      assert.throws(()=>recoverPurchasedItem(restored,{name,turn:601}),/이미 전부 기록/u);
    }
  }
});

test('necklace fitting recognizes common recipient particles, placing it on the neck, and closing its clasp',()=>{
  for (const gm of [
    '재이가 한결의 목에는 '+memoryNecklace+'를 걸어 주었다.',
    '재이가 한결의 목에다 '+memoryNecklace+'를 걸어 주었다.',
    '재이가 한결의 목에 '+memoryNecklace+'를 걸쳐 주었다.',
    '재이가 한결의 목에 '+memoryNecklace+'의 걸쇠를 잠갔다.',
  ]) {
    const {state}=recordNecklaceScene([gm]);
    assert.equal(recoverPurchasedItem(state,{name:memoryNecklace,turn:601}).itemChange.quantity,1,gm);
  }
});

test('an explicitly delivered necklace can be named after the handover verb',()=>{
  const {state}=recordNecklaceScene(['재이가 한결에게 건넨 것은 '+necklaceSeenInScene+'였다.']);
  const {itemChange}=recoverPurchasedItem(state,{name:memoryNecklace,turn:601});
  assert.equal(itemChange.name,memoryNecklace);
  assert.equal(itemChange.quantity,1);
  assert.throws(()=>recoverPurchasedItem(state,{name:necklaceSeenInScene,turn:601}),/이미 전부 기록/u);
});

test('one necklace prepared by the player and fitted on a companion enters the shared bag without automatic equip',()=>{
  const {state,id}=recordNecklaceScene([
    '한결이 자신이 준비한 '+memoryNecklace+'를 상자에서 꺼냈다.',
    '한결의 손이 재이의 목덜미 뒤로 갔다. 사슬의 작은 걸쇠가 맞물렸다.',
    '목걸이가 재이의 쇄골 위에 자리 잡았다.',
  ],'직접 준비한 목걸이를 재이의 목에 걸어 준다.');
  const before=structuredClone(state.field);
  const {itemChange,receipt}=recoverPurchasedItem(state,{name:memoryNecklace,turn:601});
  assert.equal(receipt.rpItemRecoveryOf,id);
  assert.equal(itemChange.quantity,1);
  assert.deepEqual(state.field.equipped,before.equipped);
  assert.deepEqual(state.field.companionEquipped,before.companionEquipped);
  assert.deepEqual(fieldView(state).bag.find(item=>item.id===itemChange.id).equippedHolders,[]);
  assert.throws(()=>recoverPurchasedItem(state,{name:'다른 이름의 목걸이',turn:601}),/이미 전부 기록/u);
});

test('an existing necklace, a private NPC fitting, or an unrelated clasp is not new necklace evidence',()=>{
  for (const scene of [
    ['한결의 목에는 예전부터 '+memoryNecklace+'가 걸려 있었다.', '장식이 쇄골 위에서 반짝였다.'],
    ['재이가 자기 상자에서 '+memoryNecklace+'를 꺼냈다.', '재이의 목덜미 뒤에서 걸쇠가 맞물렸다.', '목걸이가 재이의 쇄골 위에 자리 잡았다.'],
    ['한결이 상자 속 '+memoryNecklace+'를 바라봤다.', '한결은 목에 두른 망토의 걸쇠를 잠갔다.'],
  ]) {
    const {state}=recordNecklaceScene(scene);
    const before=structuredClone(state);
    assert.throws(()=>recoverPurchasedItem(state,{name:memoryNecklace,turn:601}),/장면을 찾지 못했어/u,scene.join(' '));
    assert.deepEqual(state,before);
  }
});
