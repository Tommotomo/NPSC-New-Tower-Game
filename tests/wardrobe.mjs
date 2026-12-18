import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {manaStoneId} from '../dist/game/mana-stones.js';
import {wearLook,wardrobeState} from '../dist/game/wardrobe.js';
import {validWardrobe} from '../dist/game/wardrobe-state.js';
import {buyYardUpgrade} from '../dist/game/yard-upgrades.js';
import {
  applyMannequin,clearMannequin,companionGearTable,equipCompanionSlot,mannequinCount,mannequinPreview,mannequins,
  reclaimIdleCompanionGear,recordMannequin,renameMannequin,
} from '../dist/game/wardrobe-gear.js';
import {wardrobeView} from '../dist/ui/wardrobe.js';

const reload = state=>restoreRecord(JSON.parse(JSON.stringify(state)));

function setTrust(state,scores) {
  state.affinityCheckpoint={throughTurn:state.turn,scores:{...scores}};
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1)?.id ?? null,
    baselines:Object.entries(scores).map(([name,score])=>({name,trust:Math.max(0,Math.min(100,score))}))};
}

function setup({place='tower0',cleared=10}={}) {
  const state=createGame({name:'의상실 검수',stats:{STR:16,DEX:14,INT:14,VIT:16,WIS:14,LUK:12},hp:120,maxHp:120,mp:40,maxMp:40},{firstMeeting:'사현서',travelTogether:true});
  changeParty(state,'join','해원결');
  setTrust(state,{'사현서':70,'해원결':65,'편도아':80});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  const floor=/^tower(\d+)$/u.exec(place);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor ? Number(floor[1]) : null,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.items['item.gear.crimson-blade']=1;
  state.items['item.gear.lotus-staff']=1;
  state.items['item.gear.forge-aegis']=1;
  state.items['item.gear.brass-cuirass']=1;
  state.items['item.gear.bell-seal']=1;
  state.items[manaStoneId('STR','radiant')]=2;
  state.items[manaStoneId('VIT','clear')]=1;
  state.field.coins=5000;
  validateRecord(state);
  return state;
}

const equipped = state=>({...state.field.equipped});
const itemsSnapshot = state=>JSON.stringify(state.items);
const valid = state=>assert.doesNotThrow(()=>validateRecord(state),'장착 상태가 가방 수량과 맞아야 한다');

test('마네킹에 지금 장비를 걸고 다른 장비를 낀 뒤 되돌려 입는다 · 아이템 수는 그대로', ()=>{
  const state=setup();
  state.field.equipped={weapon:'item.gear.crimson-blade',armor:'item.gear.forge-aegis',accessory:null,stone1:manaStoneId('STR','radiant'),stone2:manaStoneId('VIT','clear')};
  valid(state);
  const before=itemsSnapshot(state);
  assert.match(recordMannequin(state,0,{name:'탑 주력'}),/탑 주력/u);
  state.field.equipped={weapon:'item.gear.lotus-staff',armor:'item.gear.brass-cuirass',accessory:'item.gear.bell-seal',stone1:null,stone2:null};
  valid(state);
  const preview=mannequinPreview(state,0);
  assert.equal(preview.empty,false);
  assert.ok(preview.stats.some(row=>row.delta!==0),'능력치 변화가 보여야 한다');
  applyMannequin(state,0);
  assert.deepEqual(equipped(state),{weapon:'item.gear.crimson-blade',armor:'item.gear.forge-aegis',accessory:null,stone1:manaStoneId('STR','radiant'),stone2:manaStoneId('VIT','clear')});
  assert.equal(itemsSnapshot(state),before,'가방 수량이 바뀌면 안 된다');
  valid(state);
  const back=reload(state);
  assert.equal(mannequins(back)[0].name,'탑 주력');
});

test('동료가 끼고 있는 장비는 그대로 두거나, 고르면 회수해서 입는다', ()=>{
  const state=setup();
  state.field.equipped={weapon:null,armor:'item.gear.forge-aegis',accessory:null,stone1:null,stone2:null};
  recordMannequin(state,1);
  state.field.equipped={weapon:null,armor:null,accessory:null,stone1:null,stone2:null};
  equipCompanionSlot(state,'사현서','armor','item.gear.forge-aegis');
  assert.equal(state.field.companionEquipped['사현서'].armor,'item.gear.forge-aegis');
  const preview=mannequinPreview(state,1);
  assert.equal(preview.busy,true);
  assert.equal(preview.slots.find(slot=>slot.slot==='armor').holder,'사현서');
  assert.match(applyMannequin(state,1),/사현서 착용 중/u);
  assert.equal(state.field.equipped.armor,null);
  assert.equal(state.field.companionEquipped['사현서'].armor,'item.gear.forge-aegis');
  assert.match(applyMannequin(state,1,{reclaim:true}),/회수/u);
  assert.equal(state.field.equipped.armor,'item.gear.forge-aegis');
  assert.equal(state.field.companionEquipped,undefined);
  valid(state);
});

test('가방에서 사라진 장비 칸은 기존 장비를 유지한다', ()=>{
  const state=setup();
  state.field.equipped={weapon:'item.gear.crimson-blade',armor:null,accessory:null,stone1:null,stone2:null};
  recordMannequin(state,0);
  state.field.equipped={weapon:'item.gear.lotus-staff',armor:null,accessory:null,stone1:null,stone2:null};
  delete state.items['item.gear.crimson-blade'];
  assert.match(applyMannequin(state,0),/가방에 없어/u);
  assert.equal(state.field.equipped.weapon,'item.gear.lotus-staff');
  valid(state);
});

test('탑 안에서는 마네킹 · 동료 장비를 바꿀 수 없고 미리보기만 된다', ()=>{
  const state=setup();
  recordMannequin(state,0);
  state.place='tower3';
  state.tower.activeFloor=3;
  assert.throws(()=>applyMannequin(state,0),/탑 안/u);
  assert.throws(()=>recordMannequin(state,1),/탑 안/u);
  assert.throws(()=>reclaimIdleCompanionGear(state),/탑 안/u);
  assert.doesNotThrow(()=>mannequinPreview(state,0));
  assert.match(wardrobeView(state,{sub:'mannequin'}),/탑 안/u);
});

test('증축으로 마네킹이 넷 · 다섯 기로 늘고, 이름 바꾸기와 비우기가 된다', ()=>{
  const state=setup();
  assert.equal(mannequinCount(state),3);
  assert.throws(()=>recordMannequin(state,3),/없는 마네킹/u);
  buyYardUpgrade(state,'wardrobe-mannequin-1');
  assert.equal(mannequinCount(state),4);
  buyYardUpgrade(state,'wardrobe-mannequin-2');
  assert.equal(mannequinCount(state),5);
  recordMannequin(state,4,{name:'아주 긴 이름을 붙인 다섯째 마네킹'});
  assert.equal([...mannequins(state)[4].name].length,12);
  renameMannequin(state,4,'숨비곶');
  assert.equal(mannequins(state)[4].name,'숨비곶');
  assert.ok(validWardrobe(wardrobeState(state)));
  validateRecord(state);
  clearMannequin(state,4);
  assert.equal(mannequins(state)[4],null);
  assert.equal(wardrobeState(state).mannequins,undefined);
});

test('차림을 입어도 마네킹이 지워지지 않는다', ()=>{
  const state=setup();
  recordMannequin(state,0,{name:'남김'});
  wearLook(state,{top:'climber',bottom:'climber'});
  assert.equal(mannequins(state)[0].name,'남김');
  assert.equal(reload(state).tower.yard.wardrobe.mannequins[0].name,'남김');
});

test('동료 장비 표: 동행 동료가 위, 동료끼리 맞바꾸기, 비동행 동료 일괄 회수', ()=>{
  const state=setup();
  equipCompanionSlot(state,'사현서','weapon','item.gear.crimson-blade');
  const table=companionGearTable(state);
  assert.deepEqual(table.rows.slice(0,2).map(row=>row.name).sort(),['사현서','해원결'].sort());
  const option=table.rows.find(row=>row.name==='해원결').slots.find(slot=>slot.id==='weapon').options.find(o=>o.id==='item.gear.crimson-blade');
  assert.equal(option.holder,'사현서');
  assert.match(equipCompanionSlot(state,'해원결','weapon','item.gear.crimson-blade'),/사현서에게서 빼 옴/u);
  assert.equal(state.field.companionEquipped['해원결'].weapon,'item.gear.crimson-blade');
  assert.equal(state.field.companionEquipped['사현서'],undefined);
  valid(state);
  changeParty(state,'leave','해원결');
  const idle=companionGearTable(state);
  assert.equal(idle.idleCount,1);
  assert.match(reclaimIdleCompanionGear(state),/1명.*1점/u);
  assert.equal(state.field.companionEquipped,undefined);
  assert.equal(equipCompanionSlot.length,4);
  valid(state);
});

test('의상실 화면의 세 갈피가 그려진다', ()=>{
  const state=setup();
  recordMannequin(state,0);
  for (const sub of ['mirror','mannequin','crew']) {
    const html=wardrobeView(state,{sub,mannequin:0});
    assert.match(html,/wd-root/u);
    assert.match(html,new RegExp(`data-wd-sub="${sub}"[^>]*aria-pressed="true"`,'u'));
  }
  assert.match(wardrobeView(state,{sub:'mannequin',mannequin:0}),/갈아입기/u);
  assert.match(wardrobeView(state,{sub:'crew'}),/사현서/u);
});
