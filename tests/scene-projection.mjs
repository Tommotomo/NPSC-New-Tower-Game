import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {addDynamicQuest,grantDynamicItem} from '../dist/game/field-kit.js';
import {changeParty,partyPerson} from '../dist/game/party.js';
import {castPerson,characterSpeechSamples} from '../dist/game/cast-library.js';
import {profileModelLimit,SHEET_FIELDS} from '../dist/game/player-profile.js';
import {townShopItems} from '../dist/game/city-markets.js';
import {expeditionItems} from '../dist/game/expedition.js';
import {yardItems} from '../dist/game/yard-data.js';
import {ranchItems} from '../dist/game/ranch-data.js';
import {labItems} from '../dist/game/lab-data.js';
import {kitchenItems} from '../dist/game/kitchen-data.js';
import {MANA_STONES} from '../dist/game/mana-stones.js';
import {SCENE_LIMIT,SYSTEM_LIMIT} from '../dist/game/model-limits.js';
import {MAX_REGENERATION_INSTRUCTIONS,regenerationGuidanceReserve,withRegenerationGuidance} from '../dist/game/regeneration-guidance.js';

function stage(s,text) {
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
  const request=buildSceneRequest(s,s.pendingReply.id);
  return {scene:JSON.parse(request.prompt),...request};
}
function group() {
  const state=createGame({name:'흰별'},{firstMeeting:'남라온',travelTogether:true});
  for (const person of ['원새벽','백해든','미리암']) changeParty(state,'join',person);
  changeParty(state,'meet','모세');
  return state;
}

test('prices and full cast records in a party of five follow the individual subject of the declaration',()=>{
  const base=group(), price=stage(structuredClone(base),'모세야, 여기서 물약 가격은 얼마야?').scene;
  assert.ok(price.fieldKit.shop.items.length);
  assert.ok(price.companion.craft.length<partyPerson('모세').craft.length);
  assert.ok(price.fellowTraveller.craft.length<partyPerson('남라온').craft.length);
  assert.equal(price.roster.partyCapacity.occupied,5);
  for (const name of ['남라온','백해든','미리암','모세','원새벽']) {
    const guide=price.voiceGuide.find(row=>row.name===name);
    assert.deepEqual(guide.speech,characterSpeechSamples(castPerson(name)));
  }
  for (const name of ['남라온','백해든','미리암']) {
    const scene=stage(structuredClone(base),'모세에게 '+name+'의 과거를 들려 달라고 한다').scene;
    const subject=[scene.fellowTraveller,...scene.roster.voices].find(row=>row.name===name);
    assert.equal(subject.craft,partyPerson(name).craft);
    assert.deepEqual(subject.relationships,partyPerson(name).relationships);
    assert.ok(scene.companion.craft.length<partyPerson('모세').craft.length);
    assert.equal(subject.speech,undefined);
  }
});

test('free action keeps the current ledger, local shop inspection and short follow-ups expand accurate details',()=>{
  const s=createGame({name:'흰별'});
  grantDynamicItem(s,{name:'돌고래 피리',category:'도구',subcategory:'음악·연주'});
  const {quest}=addDynamicQuest(s,{name:'바람구슬 심부름',objective:'회랑에서 떨어진 구슬을 줍는다.'},{accept:true});
  const ordinary=stage(s,'한 발 뒤로 물러나 눈을 감는다.').scene;
  assert.equal(ordinary.fieldKit.shop.items,undefined);
  assert.ok(ordinary.fieldKit.shop.merchant);
  assert.deepEqual(ordinary.fieldKit.items.find(item=>item.name==='돌고래 피리'),{name:'돌고래 피리',quantity:1});
  assert.equal(ordinary.fieldKit.quests.find(row=>row.id===quest.id).objective,quest.objective);
  finishScene(s,s.pendingReply.id);
  const sale=stage(s,'이곳에서 파는 물건을 보여 줘.').scene;
  finishScene(s,s.pendingReply.id);
  assert.deepEqual(stage(s,'그럼 하나 줘.').scene.fieldKit.shop.items,sale.fieldKit.shop.items);
});

test('a full-sized saved ledger preserves all active quest IDs, owned goods and party voices within the bridge limit',()=>{
  const s=group();
  const ids=[];
  for (let n=0;n<40;n++) {
    ids.push(addDynamicQuest(s,{name:'성문 지킴이의 부탁 '+n,objective:'긴 목표 '.repeat(62),
      steps:Array.from({length:5},(_,i)=>i+'돌계단을 올라가는 긴 길'.repeat(12))},{accept:true}).quest.id);
  }
  for (let n=0;n<60;n++) grantDynamicItem(s,{name:'물건'+n+'돌계단'.repeat(9),category:'재료',quantity:1});
  const request=stage(s,'이 일을 어떻게 해야 할지 의견을 묻는다.');
  const reopened=restoreRecord(structuredClone(s));
  assert.deepEqual(buildSceneRequest(reopened,reopened.pendingReply.id).prompt,request.prompt);
  assert.ok(request.system.length+request.prompt.length<=32000);
  assert.deepEqual(new Set(request.scene.fieldKit.quests.map(q=>q.id)),new Set(ids));
  assert.equal(request.scene.fieldKit.items.length,60);
  assert.equal(request.scene.voiceGuide.length,5);
  assert.equal(request.scene.roster.travellers.length,4);
});

test('JSON escaping at the sheet and ledger limits preserves names, quest IDs and the declaration',()=>{
  const s=group();
  for (const field of SHEET_FIELDS) s.player.sheet[field.key]='"'.repeat(profileModelLimit(field));
  const ids=[],names=[];
  for (let i=0;i<40;i++) ids.push(addDynamicQuest(s,{name:'두루마리'+i+'\\'.repeat(52),objective:'"'.repeat(215),
    steps:Array.from({length:5},(_,n)=>n+'\\'.repeat(118))},{accept:true}).quest.id);
  for (let i=0;i<60;i++) {
    const name='물건'+i+'\\'.repeat(36);
    names.push(name);
    grantDynamicItem(s,{name,quantity:1,category:'재료'});
  }
  const words='현재 퀘스트와 가방을 확인한다.';
  const {system,prompt,scene}=stage(s,words);
  assert.ok(system.length+prompt.length<=32000);
  assert.equal(scene.thisTurn.declaration,words);
  assert.deepEqual(new Set(scene.fieldKit.quests.map(q=>q.id)),new Set(ids));
  assert.deepEqual(new Set(scene.fieldKit.items.map(item=>item.name)),new Set(names));
  assert.equal(scene.voiceGuide.length,5);
});

test('late-game saves with hundreds of bag items, town shops and full sheets stay under SCENE_LIMIT even on trade and guided reroll',()=>{
  const s=group();
  for (const field of SHEET_FIELDS) s.player.sheet[field.key]='세부 설정 '.repeat(Math.ceil(profileModelLimit(field)/6)).slice(0,profileModelLimit(field));
  for (const it of [...townShopItems,...expeditionItems,...yardItems,...ranchItems,...labItems,...kitchenItems,...MANA_STONES]) s.items[it.id]=2;
  for (let i=0;i<60;i++) grantDynamicItem(s,{name:'원정 수집품 '+i,category:'재료',quantity:1});
  for (let i=0;i<40;i++) addDynamicQuest(s,{name:'장기 의뢰 '+i,objective:'긴 목표 설명 '+i+' '.repeat(40),steps:['첫 번째 단계','두 번째 단계']},{accept:true});
  const namedItem='원정 수집품 42';
  const words='이곳 상점에서 '+namedItem+' 가격을 물어보고 모세와 이야기를 나눈다.';
  advanceScene(s,{kind:'act',text:words,expectedTurn:s.turn},true);

  const ordinary=buildSceneRequest(s,s.pendingReply.id);
  assert.ok(ordinary.system.length<=SYSTEM_LIMIT,'system stays within SYSTEM_LIMIT');
  assert.ok(ordinary.system.length+ordinary.prompt.length<=SCENE_LIMIT,'ordinary request stays within SCENE_LIMIT');
  const scene=JSON.parse(ordinary.prompt);
  assert.equal(scene.thisTurn.declaration,words);
  assert.ok(scene.fieldKit.items.some(item=>item.name===namedItem),'mentioned bag item is preserved');
  assert.ok(scene.fieldKit.omittedItemCount>0,'omitted bag items are counted explicitly');

  const maxGuidance='모세는 차분하게 대답한다. '.repeat(200).slice(0,MAX_REGENERATION_INSTRUCTIONS).trim();
  const reserve=regenerationGuidanceReserve(maxGuidance);
  const prepared=buildSceneRequest(s,s.pendingReply.id,{reserveTotal:reserve.total,reserveSystem:reserve.system});
  const guided=withRegenerationGuidance(prepared,maxGuidance);
  assert.ok(guided.system.length<=SYSTEM_LIMIT,'guided system stays within SYSTEM_LIMIT');
  assert.ok(guided.system.length+guided.prompt.length<=SCENE_LIMIT,'guided reroll stays within SCENE_LIMIT');
  assert.equal(JSON.parse(guided.prompt).regenerationInstructions,maxGuidance);
});

test('self-name bio filtering avoids dumping full canon backstory on ordinary greetings and ordinary turns cap large late-game bags',()=>{
  const s=group();
  const fullMoses=partyPerson('모세').craft;
  const firstParaMoses=fullMoses.split('\n\n')[0];

  const casual=stage(structuredClone(s),'모세와 가볍게 이야기를 나눈다.').scene;
  assert.equal(casual.companion.craft,firstParaMoses,'addressing 모세 by name does not match all backstory paragraphs');

  const topical=stage(structuredClone(s),'모세, 돛나루 국병에 얽힌 일을 말해 줄래?').scene;
  assert.ok(topical.companion.craft.includes('국병'),'explicit lore topic still restores the matching paragraph');
  assert.ok(topical.companion.craft.length>firstParaMoses.length);

  // Large late-game bag (> 60 items): ordinary dialogue caps to 60 + mentioned items, preserving dynamic items.
  for (const it of [...townShopItems.slice(0,120),...kitchenItems.slice(0,40)]) s.items[it.id]=2;
  grantDynamicItem(s,{name:'빛바랜 은열쇠',category:'문서·단서',quantity:1});
  const rareItem=kitchenItems[35];
  const ordinaryBig=stage(structuredClone(s),'모세에게 '+rareItem.name+' 맛이 어떤지 묻는다.').scene;
  assert.ok(ordinaryBig.fieldKit.omittedItemCount>0,'ordinary turn omits excess unmentioned bag items');
  assert.ok(ordinaryBig.fieldKit.items.length<=62);
  assert.ok(ordinaryBig.fieldKit.items.some(i=>i.name===rareItem.name),'mentioned item is still included');
  assert.ok(ordinaryBig.fieldKit.items.some(i=>i.name==='빛바랜 은열쇠'),'dynamic/clue item is prioritized');
});
