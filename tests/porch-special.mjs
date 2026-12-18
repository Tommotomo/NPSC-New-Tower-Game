import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord,setLocation} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {advanceWorldClock,worldWeather} from '../dist/game/world-clock.js';
import {settleGateNotes,porchSlotKey,setPorchTea,setPorchProp,updatePorchSettings,gateNotesView,gateSceneSummary} from '../dist/game/gate-notes.js';
import {PORCH_SPECIAL_GUESTS} from '../dist/game/gate-notes-data.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {porchSpecialView,performPorchSpecial,startPorchSpecialTalk} from '../dist/game/porch-special.js';
import {porchMemoryEvents,porchMemoryLinesForPerson} from '../dist/game/porch-memory.js';
import {fieldView} from '../dist/game/field-kit.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {createPorchArrivalTracker} from '../dist/ui/porch-sfx.js';
import {composeMail,syncMailState,visibleInbox,buildFallbackLetter} from '../dist/game/mail.js';
import {buildMailRequest} from '../dist/game/mail-request.js';
import {advanceScene} from '../dist/game/reply-turn.js';

const people=['보리 영감','소해'];
const ids={'보리 영감':'NPC03','소해':'NPC06'};
function prepared(id='porch-special-test',{met=true,date='2026-06-11'}={}) {
  const s=createGame({name:'평상 특별 손님 검수'}),floors=Array.from({length:100},(_,i)=>i);
  s.id=id;s.place=s.ui.target='tower0';s.clock={startDate:date,elapsedMinutes:0};
  s.partyMembers=[];s.scenePeople=[];s.companion=s.encounter=null;
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(i=>'tower'+i)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:99,exploredFloors:floors,clearedFloors:floors.slice(0,99),observedFloors:floors.slice(1,99),hornObserved:true});
  s.tower.cats.signs=catSignFloors(s.id);
  if(met) for(const npcId of Object.values(ids)) s.tower.regionalNpcStops.find(stop=>stop.npcId===npcId).met=true;
  settleGateNotes(s);
  const tea=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  s.items[tea]=5;s.items['item.gift.honey-cake']=5;
  setPorchTea(s,tea);setPorchTea(s,'item.gift.honey-cake');
  setPorchProp(s,'porch-books');setPorchProp(s,'porch-lantern');
  updatePorchSettings(s,{frequency:'아주 많이'});
  validateRecord(s);
  return s;
}
function arrive(s,person) {
  const g=s.tower.yard.gate,key=porchSlotKey(s);
  g.lastSlotKey=key;g.arrivalSlots[key]=true;
  g.guests=[{person,rare:true,seat:'G',mood:'star',done:{},arrivedSlot:key,marketPlace:s.place}];
}
const command=(s,person,kind,choice='')=>({person,kind,choice,visitKey:porchSlotKey(s),expectedRevision:s.field.revision});
const act=(s,person,kind,choice='')=>performPorchSpecial(s,command(s,person,kind,choice));
function rejectsUnchanged(s,c,pattern) {
  const before=structuredClone(s);assert.throws(()=>performPorchSpecial(s,c),pattern);assert.deepEqual(s,before);
}

test('특별 손님은 네 명이며 보리 영감·소해는 탑에서 만나기 전에는 방문하지 않는다',()=>{
  assert.deepEqual(PORCH_SPECIAL_GUESTS.map(x=>x.name),['마고','도톰',...people]);
  for(let i=0;i<80;i++) {
    const s=prepared('unmet-special-'+i,{met:false});
    advanceWorldClock(s,60);const result=settleGateNotes(s);
    assert.ok(!(result?.teaArrivals || []).some(name=>people.includes(name)));
    assert.ok((result?.teaArrivals.length || 0)+(result?.arrivals.length || 0)<=1);
  }
});

test('두 손님 모두 실제 방문 판정·노크를 거치고 모든 경로를 합쳐 시간대당 한 명만 온다',()=>{
  const found=new Set();
  for(let i=0;i<200&&found.size<2;i++) {
    const s=prepared('new-special-'+i),knock=createPorchArrivalTracker();knock(s);
    advanceWorldClock(s,60);const result=settleGateNotes(s);
    const person=result?.teaArrivals.find(name=>people.includes(name));
    if(!person) continue;
    found.add(person);assert.equal(result.teaArrivals.length+result.arrivals.length,1);
    assert.equal(knock(s),true);assert.equal(knock(s),false);
    assert.ok(porchSpecialView(s,person));assert.match(gateNotesView(s).guide,new RegExp(person));
    s.tower.yard.gate.steps['편도아']={step:2,at:0,replyDay:0};
    s.tower.yard.gate.guests=[];
    for(let hour=10;hour<17;hour++) {
      advanceWorldClock(s,60);const more=settleGateNotes(s);
      assert.equal((more?.teaArrivals.length || 0)+(more?.arrivals.length || 0),0);
    }
    const saved=restoreRecord(structuredClone(s));assert.equal(settleGateNotes(saved),null);validateRecord(saved);
  }
  assert.deepEqual([...found].sort(),[...people].sort());
});

test('방문 끔과 약속 손님의 우선 방문도 보리 영감·소해에게 동일하게 적용된다',()=>{
  for(const frequency of ['끔','아주 많이']) {
    const s=prepared();updatePorchSettings(s,{frequency});
    s.tower.yard.gate.steps['편도아']={step:2,at:0,replyDay:0};
    advanceWorldClock(s,60);const result=settleGateNotes(s);
    assert.deepEqual(result.arrivals,['편도아']);assert.deepEqual(result.teaArrivals,[]);
    advanceWorldClock(s,60);assert.equal((settleGateNotes(s)?.teaArrivals.length || 0),0);
  }
  const off=prepared();updatePorchSettings(off,{frequency:'끔'});
  advanceWorldClock(off,60);assert.equal((settleGateNotes(off)?.teaArrivals.length || 0),0);
});

test('소해는 맑은 날에도 만날 수 있고 비 오는 날 더 자주 방문한다',()=>{
  const dates={};
  for(let day=1;day<=30;day++) {
    const date=`2026-06-${String(day).padStart(2,'0')}`;
    const weather=worldWeather({clock:{startDate:date,elapsedMinutes:60},place:'tower0'}).id;
    if(weather==='rain' || weather==='clear') dates[weather] ||= date;
  }
  assert.ok(dates.rain&&dates.clear);
  const counts={rain:0,clear:0};
  for(const [weather,date] of Object.entries(dates)) for(let i=0;i<160;i++) {
    const s=prepared('weather-special-'+i,{date});advanceWorldClock(s,60);
    counts[weather]+=Number(settleGateNotes(s)?.teaArrivals.includes('소해'));
  }
  assert.ok(counts.clear>0);assert.ok(counts.rain>counts.clear,JSON.stringify(counts));
});

test('보리 영감은 간 취향을 저장하고 재료 한 개로 실제 도시락을 한 번만 만들어 준다',()=>{
  let s=prepared();arrive(s,'보리 영감');s.items['item.kitchen.carrot']=2;
  const clock=structuredClone(s.clock),turn=s.turn;
  act(s,'보리 영감','taste','salty');
  assert.equal(porchSpecialView(s,'보리 영감').flavor,'싱거운');
  assert.equal(s.log.findLast(line=>line.npcService?.kind==='salt').npcService.flavor,'싱거운');
  act(s,'보리 영감','lunch','item.kitchen.carrot');
  assert.equal(s.items['item.kitchen.carrot'],1);assert.equal(s.items['item.npc.lunch'],1);
  assert.equal(fieldView(s).bag.find(item=>item.id==='item.npc.lunch').name,'두 수저 도시락');
  assert.deepEqual(s.clock,clock);assert.equal(s.turn,turn);
  s=restoreRecord(structuredClone(s));
  rejectsUnchanged(s,command(s,'보리 영감','taste','mild'),/이미/);
  rejectsUnchanged(s,command(s,'보리 영감','lunch','item.kitchen.carrot'),/이미/);
  advanceWorldClock(s,3*1440);arrive(s,'보리 영감');
  assert.match(porchSpecialView(s,'보리 영감').greeting,/지난번.*싱거운/);
  act(s,'보리 영감','lunch','item.kitchen.carrot');assert.equal(s.items['item.npc.lunch'],2);
  validateRecord(s);
});

test('없는 재료·가방 한도·중복 클릭·다른 손님·이전 방문·진행 중 장면을 원자적으로 거절한다',()=>{
  const s=prepared();arrive(s,'보리 영감');s.items['item.kitchen.carrot']=1;
  rejectsUnchanged(s,command(s,'보리 영감','lunch','item.kitchen.unknown'),/식재료/);
  s.items['item.npc.lunch']=Number.MAX_SAFE_INTEGER;
  rejectsUnchanged(s,command(s,'보리 영감','lunch','item.kitchen.carrot'),/가방/);s.items['item.npc.lunch']=0;
  rejectsUnchanged(s,command(s,'보리 영감','taste','unknown'),/응답/);
  rejectsUnchanged(s,command(s,'소해','story'),/손님/);
  const stale=command(s,'보리 영감','taste','right');performPorchSpecial(s,stale);
  rejectsUnchanged(s,stale,/상황/);
  const old=command(s,'보리 영감','lunch','item.kitchen.carrot');
  advanceWorldClock(s,60);rejectsUnchanged(s,old,/손님/);arrive(s,'보리 영감');
  rejectsUnchanged(s,old,/손님/);
  s.pendingReply={id:'pending'};rejectsUnchanged(s,command(s,'보리 영감','lunch','item.kitchen.carrot'),/장면|진행/);delete s.pendingReply;
  validateRecord(s);
});

test('소해의 유실물 이야기는 물건이 없어도 들을 수 있고 감정은 탑의 기존 장부와 이어진다',()=>{
  let s=prepared();arrive(s,'소해');
  act(s,'소해','story');assert.ok(porchSpecialView(s,'소해').done.story);
  rejectsUnchanged(s,command(s,'소해','story'),/이미/);
  s.items['item.npc.tin-button']=1;
  const offer=porchSpecialView(s,'소해').appraisals.find(offer=>offer.kind==='appraise');assert.ok(offer);
  act(s,'소해','appraise',offer.id);
  assert.equal(s.items['item.npc.tin-button'],1);
  assert.equal(s.log.findLast(line=>line.npcService?.kind==='appraise').npcService.destination,12);
  s=restoreRecord(structuredClone(s));
  advanceWorldClock(s,3*1440);arrive(s,'소해');
  assert.equal(porchSpecialView(s,'소해').appraisals.length,0,'장소에 다녀오기 전에는 후일담을 만들지 않는다');
  setLocation(s,'tower11');advanceScene(s,{kind:'move',place:'tower12',expectedTurn:s.turn});
  setLocation(s,'tower0');advanceWorldClock(s,3*1440);arrive(s,'소해');
  const follow=porchSpecialView(s,'소해').appraisals.find(offer=>offer.kind==='appraise-end');assert.ok(follow);
  act(s,'소해','appraise',follow.id);assert.match(porchSpecialView(s,'소해').done.appraisal,/12층.*후|12층.*이야기/);
  assert.equal(s.items['item.npc.tin-button'],1);validateRecord(s);
});

test('간보기·도시락·유실물 경험은 해당 손님 기억과 기본·모델 편지에만 담긴다',()=>{
  for(const person of people) {
    const s=prepared('memory-'+ids[person]);arrive(s,person);
    if(person==='보리 영감') {s.items['item.kitchen.carrot']=1;act(s,person,'taste','mild');act(s,person,'lunch','item.kitchen.carrot');}
    else act(s,person,'story');
    const expected=person==='보리 영감' ? /당근.*두 수저 도시락/ : /유실물|빗소리/;
    assert.match(porchMemoryLinesForPerson(s,person).join(' '),expected);
    assert.equal(porchMemoryEvents(s,{person:person==='소해' ? '보리 영감' : '소해'}).length,0);
    const sent=composeMail(s,{to:person,toKind:'special',text:'평상에서 함께 했던 일이 생각나서 편지 보냈어.'}).entry;
    s.clock.elapsedMinutes=sent.arriveAt+72*60;syncMailState(s);
    const letter=visibleInbox(s).find(entry=>entry.replyToOutboxId===sent.id);assert.ok(letter);
    assert.match(buildMailRequest(s,letter.id).context.shared.join(' '),expected);
    assert.match(buildFallbackLetter(s,letter).paragraphs.join(' '),expected);
    validateRecord(restoreRecord(structuredClone(s)));
  }
});

test('특별 손님과의 인사는 장면이나 상점을 열지 않고 평상에서 한 번만 답한다',()=>{
  for(const person of people) {
    const s=prepared();arrive(s,person);s.items['item.kitchen.carrot']=1;s.items['item.npc.tin-button']=1;
    const html=gateView(s,{pick:{kind:'tea',id:person}});
    assert.match(html,/data-act="gate-special"/);assert.match(html,/data-act="gate-special-talk"/);
    assert.doesNotMatch(html,/data-shop-id="mago"|떠돌이 상인/);
    const snapshot=()=>structuredClone([s.turn,s.clock,s.place,s.scenePeople,s.ui,s.items,s.pendingReply]);
    const before=snapshot();
    const first=porchSpecialView(s,person).dialogue;
    assert.deepEqual(first.choices.map(c=>c.id),['a','b']);
    const talk=startPorchSpecialTalk(s,{...command(s,person),choice:'a'});
    assert.equal(talk.declaration,undefined);
    assert.equal(talk.dialogue.choiceLabel,first.choices[0].label);
    assert.ok(talk.dialogue.reply);
    assert.deepEqual(snapshot(),before);
    assert.throws(()=>startPorchSpecialTalk(s,{...command(s,person),choice:'b'}),/이미/);
    assert.deepEqual(porchSpecialView(restoreRecord(structuredClone(s)),person).dialogue,talk.dialogue);
    validateRecord(s);
  }
});
