import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,performFieldAction,grantDynamicItem} from '../dist/game/field-kit.js';
import {townShopItems} from '../dist/game/city-markets.js';
import {craftedSupplyItems} from '../dist/game/field-crafting.js';
import {labItems} from '../dist/game/lab-data.js';
import {ranchItems} from '../dist/game/ranch-data.js';
import {KITCHEN_DISHES,kitchenItems} from '../dist/game/kitchen-data.js';
import {eatKitchenDish,kitchenDishUse} from '../dist/game/kitchen.js';
import {initialKitchen,mealCombatEffects} from '../dist/game/kitchen-meal.js';
import {backyardMinutes} from '../dist/game/world-clock.js';
import {manaSlots} from '../dist/game/mana-slots.js';
import {manaRecovery,manaRecoveryDescription} from '../dist/game/mana-recovery.js';
import {buildScenario,readScenario} from '../dist/ui/combat-preview-scenario.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {validStagedCombat} from '../dist/game/expedition-combat.js';
import {validCombatSupplyReceipt} from '../dist/game/combat-supplies.js';
import {kitchenView} from '../dist/ui/kitchen.js';

const at=(mp=0,maxMp=175)=>createGame({name:'회복 검수',sheet:{resources:{hp:100,maxHp:100,mp,maxMp}}});
const potion=townShopItems.find(x=>x.name==='작은 마력 포션');
const use=(s,id)=>performFieldAction(s,{type:'use',id,expectedRevision:s.field.revision});
const bag=(s,id)=>fieldView(s).bag.find(x=>x.id===id);
function fighter(){
  const state=buildScenario(readScenario('?floor=40&level=200'));
  for(const key of Object.keys(state.career.statGrowth.allocated))state.career.statGrowth.allocated[key]=0;
  Object.assign(state.player.sheet.resources,{hp:2000,maxHp:2000,mp:0,maxMp:175});
  return state;
}
function take(state,id){
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  assert.ok(validCombatSupplyReceipt(state,state.pendingReply.scene));
  state=restoreRecord(structuredClone(state));
  const pending=state.pendingReply.id;
  finishScene(state,pending);validateRecord(state);
  assert.throws(()=>finishScene(state,pending));
  return state;
}

test('one-, two- and three-slot recovery is exact at partial boundaries and caps at the maximum',()=>{
  for(const maxMp of [1,2,3,10,24,25,40,50,174,175,176,300,999]){
    const s=at(0,maxMp);
    for(let mp=0;mp<=maxMp;mp++)for(const [amount,slots] of [[4,1],[8,2],[12,3]]){
      s.player.sheet.resources.mp=mp;
      const before=manaSlots(s),result=manaRecovery(s,amount);
      assert.equal(result.slots,slots);
      s.player.sheet.resources.mp+=result.gain;
      assert.equal(manaSlots(s).current,Math.min(before.maximum,before.current+slots));
      assert.ok(s.player.sheet.resources.mp<=maxMp);
    }
  }
});

test('fixed potions and ranch foods show their slot strength, restore it and consume exactly one',()=>{
  const specs=[
    [potion,1],
    [townShopItems.find(x=>x.name==='잔불빛 포션'),2],
    [craftedSupplyItems.find(x=>x.effect?.resource==='mp'),3],
    [ranchItems.find(x=>x.id==='item.ranch.duck-egg'),1],
    [ranchItems.find(x=>x.id==='item.ranch.goat-cheese'),2],
    [ranchItems.find(x=>x.id==='item.ranch.herb-goat-cheese'),3],
  ];
  for(const [item,slots] of specs){
    assert.ok(item);
    const s=at(90);s.items[item.id]=2;
    const before=manaSlots(s).current,view=bag(s,item.id);
    assert.ok(view.actionLabel.includes('마나 '+slots+'칸'),item.name);
    assert.ok(view.description.includes('마나 '+slots+'칸'),item.name);
    assert.ok(use(s,item.id).includes('마나 '+slots+'칸'));
    assert.equal(manaSlots(s).current-before,slots);
    assert.equal(s.items[item.id],1);
    validateRecord(restoreRecord(structuredClone(s)));
  }
  const full=at(174);full.items[potion.id]=2;
  use(full,potion.id);assert.equal(full.player.sheet.resources.mp,175);
  assert.throws(()=>use(full,potion.id),/가득/);assert.equal(full.items[potion.id],1);
});

test('old dynamic item descriptions and effect metadata survive display and restore unchanged',()=>{
  const s=at();
  const {id}=grantDynamicItem(s,{name:'기억 속의 비약',category:'소모품',description:'MP 12를 회복한다.',quantity:2});
  const before=structuredClone(s.field.dynamicItems);
  assert.ok(bag(s,id).description.includes('마나 3칸'));
  assert.deepEqual(s.field.dynamicItems,before);
  const restored=restoreRecord(structuredClone(s));
  use(restored,id);
  assert.equal(manaSlots(restored).current,3);
  assert.deepEqual(restored.field.dynamicItems,[{...before[0],quantity:1}]);
});

test('all mana dishes recover whole slots and quality improves or preserves recovery without changing catalog values',()=>{
  const s=at(),snapshot=JSON.stringify(KITCHEN_DISHES);
  for(const dish of KITCHEN_DISHES.filter(x=>x.mp)){
    let previous=0;
    for(const item of dish.items){
      s.player.sheet.resources.mp=0;s.items[item.id]=1;
      const label=kitchenDishUse(s,item).label;
      assert.match(label,/마나 [1-3]칸/);
      eatKitchenDish(s,item);
      const recovered=manaSlots(s).current;
      assert.ok(recovered>=previous && recovered<=3,dish.name);
      assert.ok(label.includes('마나 '+recovered+'칸'));
      assert.equal(s.items[item.id],0);previous=recovered;
    }
  }
  assert.equal(JSON.stringify(KITCHEN_DISHES),snapshot);
  const tea=KITCHEN_DISHES.find(x=>x.key==='barley-tea');
  assert.deepEqual(tea.items.map(item=>{s.player.sheet.resources.mp=0;s.items[item.id]=1;eatKitchenDish(s,item);return manaSlots(s).current;}),[1,2,2]);
  const rare=KITCHEN_DISHES.find(x=>x.mp>=30);
  s.player.sheet.resources.mp=0;s.items[rare.itemIds[2]]=1;eatKitchenDish(s,rare.items[2]);
  assert.equal(manaSlots(s).current,3);
});

test('legacy laboratory meals retain their other effects while recovering slots',()=>{
  for(const [utility,slots] of [['honey-tea',2],['feast',1]]){
    const s=at();s.player.sheet.resources.hp=50;
    const item=labItems.find(x=>x.utility===utility);assert.ok(item);
    s.items[item.id]=2;
    assert.ok(bag(s,item.id).actionLabel.includes('마나 '+slots+'칸'));
    const text=use(s,item.id);
    assert.equal(manaSlots(s).current,slots);assert.equal(s.items[item.id],1);
    assert.ok(text.includes('마나 +'+slots+'칸'));
    if(utility==='honey-tea')assert.equal(s.field.focused,true);
    else assert.equal(s.player.sheet.resources.hp,62);
  }
});

test('combat potions use displayed slots, restore staged receipts, and reject forged recovery',()=>{
  for(const dynamic of [false,true]){
    let s=fighter();
    const id=dynamic?grantDynamicItem(s,{name:'전투 마력수',category:'소모품',description:'MP 8 회복.',quantity:2}).id:potion.id;
    if(!dynamic)s.items[id]=2;
    const action=cityActions(s).find(x=>x.combatTactic?.item?.id===id);
    const slots=dynamic?2:1;
    assert.equal(action.combatTactic.manaSlotGain,slots);
    assert.ok(action.label.includes('마나 +'+slots+'칸'));
    advanceScene(s,{kind:'discover',discovery:action.id,expectedTurn:s.turn},true);
    const forged=structuredClone(s.pendingReply.scene);
    forged.log.find(x=>x.combatTactic?.kind==='item').combatTactic.gain++;
    assert.equal(validStagedCombat(s,forged),false);
    const receipt=structuredClone(s.pendingReply.scene);
    assert.ok(validStagedCombat(s,receipt));assert.ok(validCombatSupplyReceipt(s,receipt));
    s=restoreRecord(structuredClone(s));const pending=s.pendingReply.id;
    finishScene(s,pending);assert.throws(()=>finishScene(s,pending));
    assert.equal(manaSlots(s).current,slots);
    assert.equal(dynamic?s.field.dynamicItems.find(x=>x.id===id).quantity:s.items[id],1);
    validateRecord(s);
  }
});

test('mana flow restores one slot on every third round and preserves old pending recovery',()=>{
  for(const legacy of [false,true]){
    let s=fighter();
    s.tower.yard.kitchen=initialKitchen();
    s.tower.yard.kitchen.meal={buff:'mana',until:backyardMinutes(s.clock)+720,charges:1};
    if(legacy)s.legacyManaRecovery=true;
    for(let round=1;round<=6;round++){
      s=take(s,'tower40-attack-melee');
      if(legacy){assert.equal(s.player.sheet.resources.mp,round*2);s.legacyManaRecovery=true;}
      else assert.equal(manaSlots(s).current,Math.floor(round/3));
    }
    assert.equal(s.tower.yard.kitchen.meal.charges,1);
    s.clock.elapsedMinutes+=721;
    assert.equal(mealCombatEffects(s,9).mana,0);
  }
});

test('kitchen, bag and shop descriptions agree and old MP descriptions stay available for old combat',()=>{
  const s=at();s.place='tower0';s.tower.clearedFloors=Array.from({length:11},(_,i)=>i);
  s.items[potion.id]=1;s.items['item.kitchen.dish.chamomile.q2']=1;
  const view=fieldView(s),offer=view.townShops.flatMap(x=>x.offers).find(x=>x.id===potion.id);
  assert.ok(offer.description.includes('마나 1칸'));
  assert.ok(bag(s,'item.kitchen.dish.chamomile.q2').description.includes('마나 2칸'));
  const html=kitchenView(s,{sub:'table',tablePick:'item.kitchen.dish.chamomile.q2'});
  assert.ok(html.includes('마나 2칸'));
  assert.equal(manaRecoveryDescription(s,'12시간 동안 전투 라운드가 끝날 때마다 MP +2'),'12시간 동안 전투 3라운드마다 마나 1칸 회복');
  s.legacyManaRecovery=true;
  assert.equal(bag(s,potion.id).description,potion.description);
  assert.equal(manaRecovery(s,4).gain,4);
});
