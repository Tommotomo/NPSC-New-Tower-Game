import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {captureTurnDomain,recordTurnCheckpoint,rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {fieldView} from '../dist/game/field-kit.js';
import {kitchenItems} from '../dist/game/kitchen-data.js';
import {labItems} from '../dist/game/lab-data.js';
import {ranchItems} from '../dist/game/ranch-data.js';
import {townShopItems} from '../dist/game/city-markets.js';
import {yardItems} from '../dist/game/yard-data.js';
import {specialRoomItems} from '../dist/game/special-room-data.js';
import {GATE_CATEGORIES,GATE_NOTES_28,itemMatchesCategory,isTeaTrayItem,validGate} from '../dist/game/gate-notes-data.js';
import {doPorchFavor,dismissGateReply,gateBadgeCount,gateItemName,gateNotesView,nextGateMorningAt,porchSlotKey,
  putGateItem,setPorchTea,settleGateNotes,sharePorchTea,takeGateItem,updatePorchSettings} from '../dist/game/gate-notes.js';
import {porchValue,porchRewards,validRewardList} from '../dist/game/porch-rewards.js';

const pudding='item.kitchen.dish.milk-pudding', tea='item.kitchen.dish.barley-tea';
const gate=s=>s.tower.yard.gate;
const reload=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const received=list=>list.reduce((sum,it)=>sum+porchValue(it.id)*it.qty,0);
const names=list=>list.map(it=>it.name);

function prepared(person='원새벽') {
  const s=createGame({name:'평상 검수'});
  const floors=Array.from({length:24},(_,i)=>i);
  s.place='tower0';
  s.clock={startDate:'2026-12-11',elapsedMinutes:0};
  s.visited=[...new Set([...s.visited,...floors.map(i=>'tower'+i)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1,-1),hornObserved:true});
  s.log.push({id:'met',role:'companion',turn:0,place:'bellgate',speaker:person,text:'반가워.'});
  settleGateNotes(s);
  updatePorchSettings(s,{frequency:'끔'});
  validateRecord(s);
  return s;
}

function seat(s,person,close=false) {
  gate(s).guests=[{person,seat:'L',mood:'note',arrivedSlot:porchSlotKey(s),close,done:{}}];
}

test('다과·쪽지 전 품목 견적은 가방 기본 판매가를 사용하고 첫 선물·원래 몫을 이중 지급하지 않는다',()=>{
  const s=prepared();
  const all=[...kitchenItems,...labItems,...ranchItems,...townShopItems,...yardItems,...specialRoomItems];
  const ids=new Set(all.map(it=>it.id).filter(id=>isTeaTrayItem(id) ||
    Object.keys(GATE_CATEGORIES).some(cat=>itemMatchesCategory(id,cat))));
  for (const id of ids) s.items[id]=1;
  const offers=new Map(fieldView(s).sellOffers.map(row=>[row.id,row]));
  assert.ok(ids.size>700);
  for (const id of ids) {
    const unit=porchValue(id);
    assert.equal(unit,offers.get(id).baseSellPrice,id);
    assert.equal(gateItemName(id),offers.get(id).name,id);
    for (const {person,category,qty} of GATE_NOTES_28) {
      for (const kind of ['tea-share','first']) {
        if (kind==='first' && !itemMatchesCategory(id,category)) continue;
        const count=kind==='first' ? qty : 1;
        const rewards=porchRewards(s,person,id,count,kind);
        assert.ok(validRewardList(rewards,person,id,kind,count),id);
        const base=unit*count;
        const fixed=received(rewards.filter(it=>it.returned || it.original));
        const value=received(rewards);
        assert.ok(value>=Math.round(base*0.7) && value<=Math.max(fixed,Math.round(base*0.8)),person+' '+id+' '+value+'/'+base);
        assert.equal(rewards.filter(it=>it.original).length,kind==='first' ? 1 : 0);
      }
    }
  }
});

test('원새벽의 내 몫은 같은 품질로 돌아온다. 회수·재접수·재접속·아침 정산·답례 보관은 각각 한 번만 반영된다',()=>{
  for (const [suffix,gift,value] of [['','보급대 보리차',43],['.q2','원정대 고기 파이',61],['.q3','휴대용 안전 야영 키트',76]]) {
    let s=prepared();
    const id=pudding+suffix;
    const noteId=gate(s).board[0].id;
    assert.equal(gateBadgeCount(s),0);
    s.items[id]=2;
    const before={...s.items};
    const quote=gateNotesView(s).notes[0].bag.find(it=>it.id===id).rewards;
    assert.deepEqual(names(quote),[gateItemName(id),gift,'겨울보리 건빵']);
    assert.equal(received(quote),value);
    assert.equal(gateBadgeCount(s),1);
    putGateItem(s,noteId,id);
    assert.equal(gateBadgeCount(s),0);
    assert.throws(()=>putGateItem(s,noteId,id));
    takeGateItem(s,noteId);
    assert.deepEqual(s.items,before);
    putGateItem(s,noteId,id);
    s=reload(s);
    assert.deepEqual(gateNotesView(s).notes[0].boxed.rewards,quote);
    s.place='tower3';
    s.clock.elapsedMinutes=nextGateMorningAt(s)+1440*3;
    settleGateNotes(s);
    const expected={...before,[id]:0};
    for (const r of quote) expected[r.id]=(expected[r.id] || 0)+r.qty;
    assert.deepEqual(s.items,expected);
    const receipt=gateNotesView(s).notes.find(n=>n.id===noteId);
    assert.deepEqual(receipt.rewards,quote);
    assert.ok(receipt.revealTaste);
    s.place='tower0';
    assert.equal(dismissGateReply(s,noteId).ok,true);
    assert.equal(dismissGateReply(s,noteId).ok,false);
    s=reload(s);
    settleGateNotes(s);
    assert.deepEqual(s.items,expected);
    assert.deepEqual(gateNotesView(s).replies[0].rewards,quote);
  }
});

test('편도아 또 부탁은 목장 개방 후 푸딩 한 판 재료를 준다. 견적 고정과 옛 접수 모두 보존한다',()=>{
  const s=prepared('편도아');
  const note=gate(s).board[0];
  Object.assign(note,{kind:'again',cat:'tea',qty:1,body:'따끈한 차 한 잔 부탁해요.'});
  gate(s).steps['편도아'].step=4;
  s.items[tea]=1;
  const quote=putGateItem(s,note.id,tea).rewards;
  assert.deepEqual(names(quote),['신선한 우유','목장 달걀','황설탕']);
  assert.equal(received(quote),10);
  const legacy=reload(s);
  delete gate(legacy).box[0].rewards;
  s.tower.clearedFloors=s.tower.clearedFloors.filter(i=>i!==15);
  assert.ok(!porchRewards(s,'편도아',tea).some(r=>r.id.startsWith('item.ranch.')));
  for (const state of [s,legacy]) {
    state.clock.elapsedMinutes=nextGateMorningAt(state);
    settleGateNotes(state);
    const card=gateNotesView(state).notes.find(n=>n.id===note.id);
    assert.ok(card.repeated);
    assert.deepEqual(card.rewards,quote);
    for (const r of quote) assert.equal(state.items[r.id],1);
    assert.ok(validGate(gate(state)));
  }
});

test('남라온에게 직접 대접하거나 그냥 두거나 단골이어도 같은 다과·취향·답례가 한 번씩 정산된다',()=>{
  const item=pudding+'.q2', person='남라온';
  for (const direct of [true,false]) for (const close of [false,true]) {
    let s=prepared(person);
    seat(s,person,close);
    s.items[item]=4;
    assert.throws(()=>setPorchTea(s,item,0,1.5));
    assert.throws(()=>setPorchTea(s,item,0,5));
    setPorchTea(s,item,0,3);
    assert.equal(s.items[item],1);
    const quote=gateNotesView(s).teaGuests[0].shareOptions[0].rewards;
    assert.deepEqual(names(quote),['휴대용 안전 야영 키트','길잡이 신호탄']);
    assert.equal(received(quote),27);
    if (direct) {
      assert.deepEqual(sharePorchTea(s,person,0).rewards,quote);
      assert.throws(()=>sharePorchTea(s,person,0));
      for (const r of quote) assert.equal(s.items[r.id],1);
    }
    s=reload(s);
    s.clock.elapsedMinutes+=120;
    settleGateNotes(s);
    settleGateNotes(s);
    assert.equal(gate(s).tea.tray[0].qty,2);
    assert.equal(gate(s).book[person].met,direct);
    assert.equal(gate(s).book[person].reveals[0].tag,'sweet');
    assert.equal(gate(s).traces.length,direct ? 0 : 1);
    for (const r of quote) assert.equal(s.items[r.id],1);
    assert.equal(s.log.filter(l=>l.gateAction?.item===gateItemName(item)).length,1);
    setPorchTea(s,'clear:0');
    assert.equal(s.items[item],3);
    validateRecord(s);
  }
});

test('싫어하는 다과는 자동 소비하지 않고, 선택형 부탁은 물건을 주고받지 않는다',()=>{
  const s=prepared('편도아');
  seat(s,'편도아');
  const cheese='item.ranch.cheese';
  s.items[cheese]=1;
  setPorchTea(s,cheese);
  const before={...s.items};
  assert.deepEqual(doPorchFavor(s,'편도아','쪽빛').rewards,[]);
  s.clock.elapsedMinutes+=120;
  settleGateNotes(s);
  assert.deepEqual(s.items,before);
  assert.equal(gate(s).tea.tray[0].qty,1);
});

test('물품 부탁은 선택한 한 개만 소모한다. 물건과 답례가 저장과 턴 되돌리기에서 함께 복원된다',()=>{
  let s=prepared();
  seat(s,'원새벽');
  s.items['item.ranch.wool.white']=2;
  const before=captureTurnDomain(s);
  s.turn=1;
  s.log.push({id:crypto.randomUUID(),role:'player',text:'기다린다.',place:s.place,turn:1});
  const offer=gateNotesView(s).teaGuests[0].favor.bag[0];
  assert.throws(()=>doPorchFavor(s,'원새벽','item.ranch.shadow-silk'));
  assert.deepEqual(doPorchFavor(s,'원새벽',offer.id).rewards,offer.rewards);
  assert.throws(()=>doPorchFavor(s,'원새벽',offer.id));
  assert.equal(s.items[offer.id],1);
  for (const r of offer.rewards) assert.equal(s.items[r.id],r.qty);
  recordTurnCheckpoint(s,before);
  s=reload(s);
  rewindToBeforeTurn(s,turnRewindTarget(s,1));
  assert.deepEqual(s.items,before.items);
  assert.equal(gate(s).guests[0].done.favor,undefined);
  validateRecord(s);
});
