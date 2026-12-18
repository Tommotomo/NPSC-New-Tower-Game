import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {manaStoneId} from '../dist/game/mana-stones.js';
import {addFullSheet,fullSheets,removeFullSheet,renameFullSheet,takeOffLook,wearFullSheet,wearLook,wardrobeState} from '../dist/game/wardrobe.js';
import {normalizeLook,validWardrobe} from '../dist/game/wardrobe-state.js';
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

test('의상실 화면의 네 갈피가 그려진다', ()=>{
  const state=setup();
  recordMannequin(state,0);
  for (const sub of ['mirror','mannequin','crew','sew']) {
    const html=wardrobeView(state,{sub,mannequin:0});
    assert.match(html,/wd-root/u);
    assert.match(html,new RegExp(`data-wd-sub="${sub}"[^>]*aria-selected="true"`,'u'));
  }
  assert.match(wardrobeView(state,{sub:'mannequin',mannequin:0}),/갈아입기/u);
  assert.match(wardrobeView(state,{sub:'crew'}),/사현서/u);
  // 기본 파일 인풋 · 기본 체크박스 · 「(미리보기)」 글자를 화면에 내보이지 않는다.
  const mirror=wardrobeView(state,{sub:'mirror',scope:'hat'});
  assert.doesNotMatch(mirror,/\(미리보기\)/u);
  assert.doesNotMatch(mirror,/type="checkbox"/u);
  for (const input of mirror.match(/<input[^>]*type="file"[^>]*>/gu) || []) assert.match(input,/ hidden>/u);
  assert.match(mirror,/data-act="wd-upload"/u);
  // 거울 배경: 고를 수 있는 배경이 여럿이고, 고른 배경이 화면 틀에 실린다
  assert.ok((mirror.match(/data-act="wd-bg"/gu) || []).length >= 5);
  assert.match(mirror,/data-wd-bg="wall"/u);
  assert.match(wardrobeView(state,{sub:'mirror',bg:'night'}),/data-wd-bg="night"/u);
  assert.match(mirror,/data-act="wd-piece" data-id=""/u,'모자 쓰지 않음 카드');
  assert.match(wardrobeView(state,{sub:'sew',sewPick:'fur-parka'}),/aria-label="흰등성이 털외투"/u);
});

import {WARDROBE_ART,WARDROBE_BASIC_LOOKS,WARDROBE_BASIC_PIECES,WARDROBE_PARTS,wardrobeLayerId,wardrobeLayerUrl} from '../dist/game/wardrobe-data.js';
import {buyPattern,cancelSewing,claimSewing,sewMinutes,sewingJob,startSewing,wardrobeCodex,wardrobeReadyCount} from '../dist/game/wardrobe-sew.js';
import {wardrobePassageRelief} from '../dist/game/wardrobe-relief.js';
import {coldExposure} from '../dist/game/town-climate.js';
import {wardrobeCollectedCount,wardrobeHasOutfit} from '../dist/game/wardrobe-state.js';

const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};

test('재봉: 15층 전에는 막히고, 재료와 동화를 내고 시간이 지나면 받아서 옷장에 건다', ()=>{
  const early=setup({cleared:12});
  assert.throws(()=>startSewing(early,'felt-vest'),/15층/u);
  const state=setup({cleared:16});
  assert.throws(()=>startSewing(state,'felt-vest'),/토끼털 펠트/u);
  state.items['item.ranch.rabbit-felt']=3;
  state.items['item.ranch.horsehair-cord']=2;
  const coins=state.field.coins;
  startSewing(state,'felt-vest');
  assert.equal(state.items['item.ranch.rabbit-felt'],1);
  assert.equal(state.items['item.ranch.horsehair-cord'],0);
  assert.equal(state.field.coins,coins-150);
  assert.throws(()=>startSewing(state,'rain-cape'),/다른 옷/u);
  assert.throws(()=>claimSewing(state),/아직/u);
  assert.equal(wardrobeReadyCount(state),0);
  validateRecord(state);
  later(state,sewMinutes(state,'felt-vest'));
  assert.equal(sewingJob(state).done,true);
  assert.equal(wardrobeReadyCount(state),1);
  assert.match(claimSewing(state),/펠트 채집 조끼/u);
  assert.equal(wardrobeHasOutfit(state,'felt-vest'),true);
  assert.equal(wardrobeCollectedCount(state),4);
  assert.match(wearLook(state,{top:'felt-vest',bottom:'felt-vest'}),/갈아입었다/u);
  validateRecord(state);
  assert.equal(reload(state).tower.yard.wardrobe.sewn[0],'felt-vest');
  assert.throws(()=>startSewing(state,'felt-vest'),/이미/u);
});

test('재봉을 내리면 재료와 동화를 돌려받는다 · 증기 다림질은 시간을 25% 줄인다', ()=>{
  const state=setup({cleared:16});
  state.items['item.ranch.wool-blanket']=1;
  state.items['item.ranch.duck-down']=2;
  assert.equal(sewMinutes(state,'fur-parka'),36*60);
  buyYardUpgrade(state,'wardrobe-steam-press');
  assert.equal(sewMinutes(state,'fur-parka'),27*60);
  const coins=state.field.coins;
  startSewing(state,'fur-parka');
  assert.equal(sewingJob(state).ready-sewingJob(state).at,27*60);
  cancelSewing(state);
  assert.equal(state.items['item.ranch.wool-blanket'],1);
  assert.equal(state.items['item.ranch.duck-down'],2);
  assert.equal(state.field.coins,coins);
  assert.equal(wardrobeState(state).sewing,undefined);
  validateRecord(state);
});

test('기후복을 입으면 그 지역 기후를 막고, 10벌을 모으면 입지 않아도 막는다', ()=>{
  const state=setup({cleared:16});
  state.place='snowcrest';
  assert.equal(coldExposure(state).warm,false);
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:['fur-parka']};
  assert.equal(coldExposure(state).warm,false,'옷장에만 있고 입지 않았다');
  state.tower.yard.wardrobe={...wardrobeState(state),on:true,top:'fur-parka',bottom:'fur-parka'};
  assert.equal(coldExposure(state).warm,true);
  assert.equal(coldExposure(state).outfit,'흰등성이 털외투');
  state.tower.yard.wardrobe={...wardrobeState(state),on:true,top:'house',bottom:'house',sewn:['fur-parka','rain-cape','felt-vest','shade-robe','wax-robe','herb-coat']};
  state.tower.yard.lab.done=[];
  assert.equal(wardrobeCollectedCount(state),9);
  assert.equal(coldExposure(state).warm,false);
  state.tower.yard.wardrobe.sewn.push('sulfur-suit');
  assert.equal(wardrobeCollectedCount(state),10);
  assert.equal(coldExposure(state).warm,true);
  assert.ok(wardrobeCodex(state).milestones.find(m=>m.at===10).reached);
});

test('도감 7벌이면 하루 한 번 탑 환경 피로를 덜고, 다른 경감이 둘이면 쓰지 않는다', ()=>{
  const state=setup({cleared:16});
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:['rain-cape','felt-vest','fur-parka','shade-robe']};
  const exposure={fatigue:2,wet:0,wind:0};
  assert.equal(wardrobePassageRelief(state,exposure,2),'');
  assert.match(wardrobePassageRelief(state,exposure,0),/환경 피로 −1/u);
  assert.equal(exposure.fatigue,1);
  assert.equal(wardrobePassageRelief(state,exposure,0),'','하루 한 번');
  validateRecord(state);
  later(state,24*60);
  const wet={fatigue:1,wet:2,wind:0};
  state.tower.yard.wardrobe={...wardrobeState(state),on:true,top:'rain-cape',bottom:'rain-cape'};
  assert.match(wardrobePassageRelief(state,wet,0),/젖음 −1/u);
  assert.deepEqual(wet,{fatigue:1,wet:1,wind:0});
});

test('연구 과제 5건이면 청록 연금 덧옷이 옷장에 들어온다', ()=>{
  const state=setup({cleared:16});
  assert.equal(wardrobeHasOutfit(state,'alchemy-smock'),false);
  state.tower.yard.lab.done=['a','b','c','d','e'];
  assert.equal(wardrobeHasOutfit(state,'alchemy-smock'),true);
  assert.match(wardrobeView(state,{sub:'sew'}),/의상 도감/u);
});

test('의상실 맵 산책: 서는 자리는 모두 바닥 위이고, 자리 사이 길은 가구를 가로지르지 않는다', async ()=>{
  const {stageGeo}=await import('../dist/ui/yard-people.js');
  const stage={classList:{contains:()=>false},closest:sel=>sel==='.wd-scene' ? {} : null,dataset:{}};
  const geo=stageGeo(stage);
  assert.equal(geo.place,'wardrobe');
  const blocks=[[8,140,44,280],[8,282,82,326],[88,168,262,282],[322,170,464,282],[510,64,546,286],[462,284,546,326]];
  const hit=(a,b)=>blocks.some(([x0,y0,x1,y1])=>{
    for (let t=0;t<=1;t+=0.02) { const x=a.x+(b.x-a.x)*t, y=a.y+(b.y-a.y)*t; if (x>x0 && x<x1 && y>y0 && y<y1) return true; }
    return false;
  });
  for (const a of geo.anchors) assert.ok(geo.inside(a),`자리 ${a.x},${a.y}가 바닥 밖`);
  const {WARDROBE_SPOTS,WARDROBE_LINES}=await import('../dist/ui/yard-people.js');
  for (const spot of WARDROBE_SPOTS) {
    assert.ok(geo.inside(spot.stand),`손질 자리 ${spot.kind}가 바닥 밖`);
    assert.ok(WARDROBE_LINES[spot.kind].length>=2);
    for (const a of geo.anchors) geo.path(a,spot.stand).forEach((p,i,pts)=>assert.ok(!hit(i ? pts[i-1] : a,p),`${spot.kind}로 가는 길이 가구를 지난다`));
  }
  for (const a of geo.anchors) for (const b of geo.anchors) {
    if (a===b) continue;
    const pts=geo.path(a,b);
    assert.deepEqual(pts.at(-1),b);
    pts.forEach((p,i)=>assert.ok(!hit(i ? pts[i-1] : a,p),`${a.x},${a.y} → ${b.x},${b.y} 길이 가구를 지난다`));
  }
});

test('펠트 채집 조끼를 입고 탑 층에 들어서면 하루 한 번 집중 +1을 준비한다', async ()=>{
  const {wardrobeFocusBoost}=await import('../dist/game/wardrobe-relief.js');
  const state=setup({cleared:16});
  state.field.focused=false;
  assert.equal(wardrobeFocusBoost(state),'');
  state.tower.yard.wardrobe={...wardrobeState(state),on:true,top:'felt-vest',bottom:'felt-vest',sewn:['felt-vest']};
  assert.match(wardrobeFocusBoost(state),/집중 \+1/u);
  assert.equal(state.field.focused,true);
  state.field.focused=false;
  assert.equal(wardrobeFocusBoost(state),'','하루 한 번');
  validateRecord(state);
  later(state,24*60);
  assert.match(wardrobeFocusBoost(state),/집중/u);
});

test('도감 13벌이면 칭호, 20벌이면 금빛 거울', async ()=>{
  const {wearWardrobeTitle}=await import('../dist/game/wardrobe-sew.js');
  const state=setup({cleared:16});
  assert.throws(()=>wearWardrobeTitle(state),/13벌/u);
  const first=['rain-cape','felt-vest','fur-parka','shade-robe','wax-robe','herb-coat','sulfur-suit','lead-coat','shadow-silk'];
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:first};
  state.tower.yard.lab.done=['a','b','c','d','e'];
  assert.equal(wardrobeCollectedCount(state),13);
  assert.match(wardrobeView(state,{sub:'sew'}),/칭호 달기/u);
  assert.doesNotMatch(wardrobeView(state,{sub:'sew'}),/wd-gold-mirror/u);
  assert.match(wearWardrobeTitle(state),/만 갈래 옷자락/u);
  assert.equal(state.player.sheet.title,'만 갈래 옷자락');
  assert.throws(()=>wearWardrobeTitle(state),/이미/u);
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:[...first,'sumbi-diver','scalemere-dopo','windmane-rider','grimont-tabard','roccava-bath','batik-sarong','belgora-lamplighter']};
  assert.equal(wardrobeCollectedCount(state),20);
  assert.ok(validWardrobe(wardrobeState(state)));
  assert.match(wardrobeView(state,{sub:'sew'}),/wd-gold-mirror/u);
});

test('기본 차림 15종과 선택형은 나와 고정 인물이 바로 입을 수 있고 수집 보상을 앞당기지 않는다', async ()=>{
  const {dressNpc,npcLook}=await import('../dist/game/wardrobe-npc.js');
  const state=setup();
  const mirror=wardrobeView(state,{sub:'mirror'});
  const npc=wardrobeView(state,{sub:'mirror',who:'편도아'});
  const ids=new Set(WARDROBE_BASIC_LOOKS.map(item=>item.id));
  assert.equal(ids.size,22);
  for (const item of WARDROBE_BASIC_LOOKS) {
    const {id,hasHat}=item;
    const card=`data-act="wd-piece" data-id="${id}"`;
    assert.ok(mirror.includes(card) && npc.includes(card),id);
    assert.ok(wardrobeHasOutfit(state,id));
    wearLook(state,{hat:id,top:id,bottom:id,dye:{bottom:'#123abc'}});
    const worn=wardrobeState(state);
    assert.equal(worn.hat,hasHat ? id : null);
    assert.equal(worn.bottom,id);
    assert.equal(worn.top,id);
    assert.equal(worn.dye.bottom,'#123abc');
    assert.equal(wardrobeCollectedCount(state),3);
    assert.equal(wardrobeCodex(state).total,20);
  }
  const mix={hat:'bamboo-training-left',top:'lotus-lantern',bottom:'maple-knit-pants',dye:{hat:'#6e148c'}};
  dressNpc(state,'편도아',mix);
  const restored=reload(state);
  assert.equal(wardrobeState(restored).top,'dawn-cassock');
  assert.equal(wardrobeState(restored).hat,null);
  assert.deepEqual(npcLook(restored,'편도아'),{...mix,dye:{hat:'#6e148c',top:null,bottom:null},hatOff:false});
});

test('기본 차림의 섞어 입기 목록은 공유 시트를 한 번만 보여 주고, 좌우가 다른 장식은 별도 시트를 쓴다', ()=>{
  const state=setup();
  const look=normalizeLook({hat:'maple-knit-pants',top:'maple-knit-pants',bottom:'maple-knit-pants'});
  for (const scope of WARDROBE_PARTS) {
    const html=wardrobeView(state,{sub:'mirror',scope,look});
    for (const {id,hasHat} of WARDROBE_BASIC_LOOKS) {
      const shown=scope==='hat' ? hasHat : true;
      const count=html.split(`data-act="wd-piece" data-id="${id}"`).length-1;
      assert.equal(count,Number(shown && wardrobeLayerId(id,scope)===id),id+' '+scope);
    }
  }
  assert.match(wardrobeView(state,{scope:'hat',look}),/data-act="wd-piece" data-id="maple-knit" aria-pressed="true"/u);
  assert.equal(wardrobeLayerUrl('maple-knit-pants','hat',true),wardrobeLayerUrl('maple-knit','hat',true));
  assert.equal(wardrobeLayerUrl('promenade-hakama-small','top'),wardrobeLayerUrl('promenade-hakama','top'));
  for (const [id,part] of [['bamboo-training-left','hat'],['lotus-lantern','top'],['lotus-lantern','hat'],['maple-knit','hat'],['first-snow-duffle','hat']]) {
    assert.notEqual(wardrobeLayerUrl(id,part,true),wardrobeLayerUrl(id,part));
  }
  for (const {id,hasHat} of WARDROBE_BASIC_LOOKS) {
    for (const part of [...WARDROBE_PARTS,'thumb']) {
      if (part==='hat' && !hasHat) { assert.equal(wardrobeLayerUrl(id,part),null); continue; }
      const paths=new Set([wardrobeLayerUrl(id,part),wardrobeLayerUrl(id,part,true)]);
      for (const src of paths) {
        const png=readFileSync(new URL('../dist/'+src,import.meta.url));
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],part==='thumb' ? [48,56] : [192,720],src);
      }
    }
  }
});

test('기본 단품은 나와 고정 인물의 해당 부위에서만 하나씩 고르며 도감과 한 벌에는 들어가지 않는다', ()=>{
  const state=setup();
  const codes=['H11','H12','T1','T3','T8','T10','T11','T12','T14','B1','B5','B10','B11','B12','B14'];
  assert.deepEqual(WARDROBE_BASIC_PIECES.map(item=>item.code),codes);
  assert.equal(new Set(WARDROBE_BASIC_PIECES.map(item=>item.id)).size,codes.length);
  for (const who of ['','편도아']) for (const scope of ['set',...WARDROBE_PARTS]) {
    const html=wardrobeView(state,{sub:'mirror',scope,who});
    for (const item of WARDROBE_BASIC_PIECES) {
      const card='data-act="wd-piece" data-id="'+item.id+'"';
      assert.equal(html.split(card).length-1,Number(item.part===scope),item.id+' '+who+' '+scope);
    }
  }
  for (const {id,part,color} of WARDROBE_BASIC_PIECES) {
    assert.ok(wardrobeHasOutfit(state,id));
    assert.deepEqual(Object.keys(color),[part]);
    for (const slot of WARDROBE_PARTS) {
      const candidate={...wardrobeState(state),[slot]:id};
      assert.equal(validWardrobe(candidate),slot===part);
      assert.equal(normalizeLook(candidate)[slot]===id,slot===part);
      assert.equal(Boolean(wardrobeLayerUrl(id,slot)),slot===part);
    }
    for (const key of ['thumb',part]) for (const left of [false,true]) {
      const path=wardrobeLayerUrl(id,key,left);
      const data=readFileSync(new URL('../dist/'+path,import.meta.url));
      assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],key==='thumb'?[48,56]:[192,720]);
    }
  }
  assert.equal(wardrobeCollectedCount(state),3);
  assert.equal(wardrobeCodex(state).total,20);
});

test('기본 단품의 교차 착용과 부위별 염색이 복원되며 기존 세트와도 섞인다', async ()=>{
  const {dressNpc,npcLook}=await import('../dist/game/wardrobe-npc.js');
  const state=setup();
  const dye={hat:'#489abb',top:'#885532',bottom:'#454545'};
  const byPart=part=>WARDROBE_BASIC_PIECES.filter(p=>p.part===part);
  for (const top of byPart('top')) for (const bottom of byPart('bottom')) {
    const combo={hat:'classic-beret',top:top.id,bottom:bottom.id,dye};
    wearLook(state,combo);
    assert.deepEqual(normalizeLook(wardrobeState(state)),normalizeLook(combo));
  }
  const mine={hat:'satin-back-bow',top:'classic-waistcoat',bottom:'shorts-longboots',dye};
  wearLook(state,mine);
  const friend={hat:'classic-beret',top:'lace-up-shirt',bottom:'royal-guard',hatOff:true,dye};
  dressNpc(state,'편도아',friend);
  const restored=reload(state);
  assert.deepEqual(normalizeLook(wardrobeState(restored)),normalizeLook(mine));
  assert.deepEqual(npcLook(restored,'편도아'),friend);
  assert.notEqual(wardrobeLayerUrl(mine.top,'top'),wardrobeLayerUrl(mine.top,'top',true));
  assert.equal(wardrobeCollectedCount(restored),3);
});

test('기사 망토와 궁수 화살통은 하의를 따르고, 후드와 베일만 머리 마스크를 쓴다', ()=>{
  const state=setup();
  const expected=[
    ['royal-guard','cape',false,[]],
    ['forest-archer','quiver',true,['hat','top','bottom','quiver']],
    ['dawn-priest',null,true,[]],
    ['dawn-cassock',null,false,['bottom']],
  ];
  for (const [id,back,mask,flips] of expected) {
    const item=WARDROBE_BASIC_LOOKS.find(row=>row.id===id);
    assert.equal(item.hasHat,id!=='dawn-cassock');
    assert.equal(item.backLayer??null,back);
    assert.equal(item.hidesBackhair,mask);
    for (const part of ['hat','top','bottom','mask','cape','quiver']) {
      const src=wardrobeLayerUrl(id,part);
      const left=wardrobeLayerUrl(id,part,true);
      assert.equal(src!==left,flips.includes(part),id+' '+part);
      if (WARDROBE_PARTS.includes(part)) continue;
      assert.equal(Boolean(src),part==='mask' ? mask : part===back);
      for (const path of new Set([src,left].filter(Boolean))) {
        const png=readFileSync(new URL('../dist/'+path,import.meta.url));
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[192,720],path);
      }
    }
    const look=normalizeLook({hat:id,top:'house',bottom:id});
    const html=wardrobeView(state,{sub:'mirror',look});
    assert.equal(html.includes('하의·망토'),back==='cape');
    assert.equal(html.includes('하의·화살통'),back==='quiver');
  }
});

test('마을 옷 7벌은 소장 전에도 거울과 도감에 보이고 모자·상의·하의 시트가 있다', ()=>{
  const state=setup({cleared:16});
  const mirror=wardrobeView(state,{sub:'mirror'});
  const sew=wardrobeView(state,{sub:'sew'});
  const towns=wardrobeCodex(state).rows.filter(row=>row.item.unlock==='town');
  assert.equal(towns.length,7);
  assert.doesNotMatch(sew,/그림 준비 중/u);
  for (const {item,art} of towns) {
    assert.equal(art,true);
    const thumb=WARDROBE_ART+'outfits/'+item.id+'.thumb.png';
    assert.ok(mirror.includes(thumb) && sew.includes(thumb),item.name);
    for (const part of [...WARDROBE_PARTS,'thumb']) {
      const src=part==='thumb' ? thumb : wardrobeLayerUrl(item.id,part);
      assert.ok(src,item.id+'.'+part);
      const png=readFileSync(new URL('../dist/'+src,import.meta.url));
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],part==='thumb' ? [48,56] : [192,720],src);
    }
    if (['grimont-tabard','belgora-lamplighter'].includes(item.id)) assert.equal(item.color.hat,item.color.top);
  }
});

test('마을마다 단골 표식을 얻어 도안을 사고 재봉한 뒤 세 부위를 입을 수 있다', ()=>{
  const state=setup({cleared:16});
  const {rows,total}=wardrobeCodex(state);
  assert.equal(total,20);
  for (const {item,recipe} of rows.filter(row=>row.item.unlock==='town')) {
    const {id,town}=item;
    const look={hat:id,top:id,bottom:id};
    assert.throws(()=>wearLook(state,look),/거울/u);
    assert.throws(()=>startSewing(state,id),/도안/u);
    state.place=town;
    assert.throws(()=>buyPattern(state,id),/단골 표식/u);
    for (let i=0;i<3;i++) state.log.push({id:crypto.randomUUID(),role:'system',place:town,turn:state.turn,text:'동네 활동',cityEvent:town+'-'+i,stroll:{}});
    buyPattern(state,id);
    for (const mat of recipe.mats) state.items[mat.ids[0]]=mat.qty;
    startSewing(state,id);
    later(state,recipe.minutes);
    claimSewing(state);
    wearLook(state,look);
    assert.equal(wardrobeState(state).hat,id);
    assert.equal(wardrobeHasOutfit(state,id),true);
  }
  state.place='tower0';
  validateRecord(state);
  assert.deepEqual(wardrobeState(reload(state)).sewn,wardrobeState(state).sewn);
});

test('2차 효과: 던전 규칙 보조 · 기마복 바람 피로 · 사롱 우기 방호', async ()=>{
  const {wardrobeDungeonPerk}=await import('../dist/game/wardrobe-state.js');
  const {isSarawaMonsoon}=await import('../dist/game/sarawa-river.js');
  const state=setup({cleared:16});
  const wear=(id,extra=[])=>{state.tower.yard.wardrobe={...wardrobeState(state),on:true,top:id,bottom:id,sewn:[id,...extra]};};
  wear('sumbi-diver');
  assert.deepEqual({...wardrobeDungeonPerk(state,'d1'),name:undefined},{dungeon:'d1',kind:'breath',name:undefined});
  assert.equal(wardrobeDungeonPerk(state,'a1'),null);
  wear('roccava-bath');
  assert.equal(wardrobeDungeonPerk(state,'a1').kind,'steam');
  wear('grimont-tabard');
  assert.equal(wardrobeDungeonPerk(state,'v1').kind,'blade');
  validateRecord(state);
  wear('windmane-rider');
  const exposure={fatigue:1,wet:0,wind:2};
  assert.match(wardrobePassageRelief(state,exposure,0),/바람 피로 −1/u);
  assert.equal(exposure.wind,1);
  wear('batik-sarong');
  state.place='rumanga';
  let guard=0;
  while (isSarawaMonsoon(state) && guard++<400) later(state,24*60);
  assert.equal(coldExposure(state).warm,false,'건기에는 막지 않는다');
  guard=0;
  while (!isSarawaMonsoon(state) && guard++<400) later(state,24*60);
  assert.equal(coldExposure(state).warm,true,'우기에는 정글 습기를 막는다');
});

test('내 옷: 직접 올린 옷 시트를 옷장에 넣고 입는다 · 옷 효과는 붙지 않고 다른 옷으로 갈아입어도 남는다', async ()=>{
  const {wardrobeCovers}=await import('../dist/game/wardrobe-state.js');
  const SHEET='data:image/png;base64,AAAA';
  const state=setup({cleared:16});
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:['fur-parka']};
  // 시트가 없으면 내 옷을 입은 것으로 치지 않는다
  assert.equal(normalizeLook({own:true}).own,undefined);
  assert.equal(validWardrobe({...wardrobeState(state),own:true}),false);
  // 기후복 위에 내 옷을 입으면 상의 · 하의가 기본 옷으로 돌아가 효과가 사라진다. 모자는 그대로 쓴다
  wearLook(state,{top:'fur-parka',bottom:'fur-parka',hat:'fur-parka',body:SHEET,own:true,dye:{hat:'#112233',top:'#445566',bottom:null}});
  let w=wardrobeState(state);
  assert.equal(w.own,true); assert.equal(w.body,SHEET); assert.equal(w.top,'house'); assert.equal(w.hat,'fur-parka');
  assert.equal(w.dye.top,null); assert.equal(w.dye.hat,'#112233');
  valid(state);
  assert.equal(wardrobeState(reload(state)).own,true);
  // 도감 옷으로 갈아입어도 올린 시트는 옷장에 남는다
  wearLook(state,{...w,own:false,top:'fur-parka',bottom:'fur-parka'});
  w=wardrobeState(state);
  assert.equal(w.own,undefined); assert.equal(w.body,SHEET); assert.equal(w.top,'fur-parka');
  // 마네킹은 내 옷 차림도 기억했다가 되살린다
  wearLook(state,{...w,own:true});
  recordMannequin(state,0,{name:'내 옷 차림',withLook:true});
  assert.equal(mannequins(state)[0].look.own,true);
  wearLook(state,{...wardrobeState(state),own:false,top:'climber',bottom:'climber'});
  assert.equal(wardrobeState(state).own,undefined);
  applyMannequin(state,0);
  assert.equal(wardrobeState(state).own,true);
  valid(state);
  // 벗어도 시트는 남는다
  takeOffLook(state);
  assert.equal(wardrobeState(state).body,SHEET);
  assert.equal(typeof wardrobeCovers,'function');
});

test('옷장에 내 옷 카드와 통짜 그림 보관함이 있다 · 통짜 그림을 비추면 물들이기 칸이 없다', ()=>{
  const SHEET='data:image/png;base64,AAAA';
  const state=setup({cleared:16});
  // 통짜 그림이 없으면 카드가 없고, 내 옷은 올리기 카드
  let html=wardrobeView(state,{sub:'mirror'});
  assert.doesNotMatch(html,/data-act="wd-full-pick"/u);
  assert.match(html,/data-act="wd-upload" data-id="body"/u);
  assert.match(html,/data-wd-sheet="body"/u);
  // 통짜 그림이 있고 의상실 차림을 안 입었으면 거울은 통짜 그림부터 비춘다
  addFullSheet(state,'https://example.com/me.png','여름 원정복');
  html=wardrobeView(state,{sub:'mirror'});
  assert.match(html,/data-act="wd-full-pick" data-id="0" aria-pressed="true"/u);
  assert.match(html,/여름 원정복/u);
  assert.match(html,/이 그림으로 다니는 중/u);
  assert.doesNotMatch(html,/data-wd-dye=/u);
  // 옷을 고르면(profile:false) 도감 옷의 물들이기가 돌아온다
  html=wardrobeView(state,{sub:'mirror',profile:false});
  assert.match(html,/data-act="wd-full-pick" data-id="0" aria-pressed="false"/u);
  assert.match(html,/data-wd-dye="top"/u);
  // 내 옷을 거울에 입히면 내 옷 카드가 골라지고 상의 · 하의 물들이기는 없다
  html=wardrobeView(state,{sub:'mirror',profile:false,look:{body:SHEET,own:true,hat:null}});
  assert.match(html,/data-act="wd-own" aria-pressed="true"/u);
  assert.doesNotMatch(html,/data-wd-dye="top"/u);
  assert.doesNotMatch(html,/data-act="wd-piece" data-id="house" aria-pressed="true"/u);
});

test('통짜 그림 보관함: 6칸까지 이름과 함께 보관하고, 골라서 다니고, 이름을 바꾸고, 비운다 · 프로필 편집에는 등록 칸이 없다', async ()=>{
  const URL_OF=n=>`https://example.com/sheet-${n}.png`;
  const state=setup({cleared:16});
  // 추가 단추와 감춘 파일 칸, 빈 보관함 안내
  let html=wardrobeView(state,{sub:'mirror'});
  assert.match(html,/data-act="wd-upload" data-id="full"/u);
  assert.match(html,/<input[^>]*data-wd-sheet="full"[^>]* hidden>/u);
  assert.match(html,/통짜 그림 보관함 <span[^>]*>0\/6<\/span>/u);
  // 규격이 아닌 그림은 받지 않는다
  assert.throws(()=>addFullSheet(state,'data:image/png;base64,AAAA'),/192×720/u);
  assert.deepEqual(fullSheets(state),[]);
  // 첫 그림은 넣자마자 다니는 그림이 된다. 둘째부터는 보관만 한다
  addFullSheet(state,URL_OF(1),'여름 원정복');
  addFullSheet(state,URL_OF(2),'');
  assert.equal(state.player.yardSprite,URL_OF(1));
  assert.deepEqual(fullSheets(state).map(slot=>[slot.name,slot.active]),[['여름 원정복',true],['통짜 그림 2',false]]);
  assert.throws(()=>addFullSheet(state,URL_OF(2)),/이미 보관함/u);
  valid(state);
  assert.equal(fullSheets(reload(state)).length,2);
  // 둘째 그림으로 갈아입으면 의상실 차림은 벗는다. 첫 그림은 지워지지 않는다
  wearLook(state,{top:'climber',bottom:'climber'});
  wearFullSheet(state,1);
  assert.equal(state.player.yardSprite,URL_OF(2));
  assert.equal(wardrobeState(state).on,false);
  assert.equal(fullSheets(state).length,2);
  // 도감 옷을 입어도 보관함은 그대로
  wearLook(state,{top:'house',bottom:'house'});
  assert.equal(fullSheets(state).length,2);
  // 이름 바꾸기(18자까지) · 여섯 칸 한도
  renameFullSheet(state,0,'  아주아주아주아주아주아주아주아주아주 긴 이름  ');
  assert.equal([...fullSheets(state)[0].name].length<=18,true);
  for (const n of [3,4,5,6]) addFullSheet(state,URL_OF(n));
  assert.throws(()=>addFullSheet(state,URL_OF(7)),/6칸까지/u);
  html=wardrobeView(state,{sub:'mirror',profile:true,fullPick:2});
  assert.match(html,/통짜 그림 보관함 <span[^>]*>6\/6<\/span>/u);
  assert.match(html,/data-act="wd-upload" data-id="full" disabled/u);
  assert.match(html,/data-wd-full-name="2"/u);
  assert.match(html,/data-act="wd-full-wear" data-id="2"/u);
  assert.match(html,/data-act="wd-full-remove" data-id="2"/u);
  valid(state);
  // 다니던 그림을 비우면 통짜 그림 없이 남는다
  removeFullSheet(state,1);
  assert.ok(!Object.hasOwn(state.player,'yardSprite'));
  assert.equal(fullSheets(state).length,5);
  for (let n=0;n<5;n++) removeFullSheet(state,0);
  assert.ok(!Object.hasOwn(wardrobeState(state),'fulls'));
  valid(state);
  // 예전 저장: 프로필에만 있던 그림은 보관함 첫 칸으로 보이고, 보관함을 고치면 옮겨 적힌다
  state.player.yardSprite=URL_OF(9);
  assert.deepEqual(fullSheets(state).map(slot=>[slot.name,slot.active]),[['통짜 그림',true]]);
  renameFullSheet(state,0,'옛 그림');
  assert.deepEqual(wardrobeState(state).fulls,[{name:'옛 그림',src:URL_OF(9)}]);
  // 탑 안에서는 갈아입을 수 없지만 올리기는 된다. 열리기 전에는 올릴 수 없다
  const inTower=setup({place:'tower12',cleared:16});
  addFullSheet(inTower,URL_OF(1));
  assert.throws(()=>wearFullSheet(inTower,0));
  assert.throws(()=>addFullSheet(setup({cleared:3}),URL_OF(1)),/의상실이 열린다/u);
  // 프로필 편집 화면 코드에 등록 칸이 남아 있지 않다
  const editor=readFileSync(new URL('../dist/ui/player-editor.js',import.meta.url),'utf8');
  assert.doesNotMatch(editor,/data-yard-sprite-file|yardSpriteUrl|clear-yard-sprite/u);
  assert.match(editor,/의상실/u);
});

test('거울 보기: 배율 · 자동 회전 · 처음으로 단추와 프레임 번호', ()=>{
  const state=setup({cleared:16});
  let html=wardrobeView(state,{sub:'mirror'});
  assert.match(html,/--wd-cell:192px/u);
  assert.match(html,/data-act="wd-zoom"[^>]*>4×</u);
  assert.match(html,/data-act="wd-spin" aria-pressed="false"/u);
  assert.match(html,/data-act="wd-reset" disabled/u);        // 처음 상태에서는 돌아갈 곳이 없다
  assert.match(html,/60F · /u);
  html=wardrobeView(state,{sub:'mirror',zoom:2,spin:true,dir:3,anim:'walk'});
  assert.match(html,/wd-glass is-spin/u);
  assert.match(html,/--wd-cell:96px/u);
  assert.match(html,/data-act="wd-zoom"[^>]*>2×</u);
  assert.match(html,/data-act="wd-reset" aria-label/u);
  assert.match(html,/자동 회전<\/button>/u);
});

test('머리 · 얼굴 + 맨몸 시트: 목 아래 피부는 몸 층(옷 아래), 머리와 몸 위로 내려온 머리카락은 머리 층(옷 위)으로 갈린다', async ()=>{
  const {splitHeadSheet}=await import('../dist/ui/wardrobe-split.js');
  const W=48,H=48, OUT=[47,37,34], BASE=[250,243,232], SKIN=[200,150,120], HAIR=[200,30,30];
  const sheet=()=>new Uint8Array(W*H*4);
  const put=(px,x,y,c)=>{ const i=(y*W+x)*4; px[i]=c[0]; px[i+1]=c[1]; px[i+2]=c[2]; px[i+3]=255; };
  const at=(px,x,y)=>{ const i=(y*W+x)*4; return px[i+3] ? [px[i],px[i+1],px[i+2]] : null; };
  // 틀: 머리 11줄(y10~20) · 목(y21) · 몸(y22~40). 테두리는 외곽선, 안은 살.
  const draw=(px,fill)=>{
    const box=(x0,x1,y0,y1)=>{ for (let y=y0;y<=y1;y++) for (let x=x0;x<=x1;x++) put(px,x,y,x===x0 || x===x1 || y===y0 || y===y1 ? OUT : fill); };
    box(18,29,10,20); for (let x=21;x<=26;x++) put(px,x,21,fill); box(18,29,22,40);
  };
  const preset=sheet(); draw(preset,BASE);
  // 올린 그림: 같은 꼴에 피부색, 머리 위에 머리카락, 가슴 위로 내려온 한 가닥(x20~21 · 양옆 외곽선)
  const user=sheet(); draw(user,SKIN);
  for (let y=8;y<=15;y++) for (let x=17;x<=30;x++) put(user,x,y,HAIR);
  for (let y=16;y<=30;y++) { put(user,19,y,OUT); put(user,20,y,HAIR); put(user,21,y,HAIR); put(user,22,y,OUT); }
  const parts=splitHeadSheet(user,preset,W,H);
  assert.equal(parts.hasBody,true);
  assert.deepEqual(at(parts.body,25,30),SKIN);    // 몸통 살 → 몸 층
  assert.equal(at(parts.head,25,30),null);
  assert.deepEqual(at(parts.body,18,30),OUT);     // 틀의 외곽선 자리 → 몸 층
  assert.deepEqual(at(parts.body,23,21),SKIN);    // 목 → 몸 층
  assert.deepEqual(at(parts.head,20,25),HAIR);    // 가슴 위 머리카락 → 머리 층
  assert.deepEqual(at(parts.head,19,25),OUT);     // 그 머리카락의 외곽선 → 머리 층
  assert.equal(at(parts.body,20,25),null);
  assert.deepEqual(at(parts.head,25,18),SKIN);    // 얼굴 살은 목 위라 머리 층
  assert.deepEqual(at(parts.head,25,9),HAIR);
  // 머리만 올린 시트는 가르지 않는다
  const headOnly=sheet();
  for (let y=8;y<=20;y++) for (let x=17;x<=30;x++) put(headOnly,x,y,y<=15 ? HAIR : SKIN);
  assert.equal(splitHeadSheet(headOnly,preset,W,H).hasBody,false);
});

test('신뢰 80 이상인 고정 인물은 관계와 상관없이 옷을 갈아입힐 수 있다 · 원래 옷으로 돌릴 수 있다', async ()=>{
  const {dressNpc,npcDressRoster,npcLook,undressNpc}=await import('../dist/game/wardrobe-npc.js');
  const {castEntries}=await import('../dist/ui/yard-people-core.js');
  const state=setup({cleared:16});          // 편도아 80 · 사현서 70 · 해원결 65 (편도아는 동행도 동거도 아니다)
  const roster=npcDressRoster(state);
  assert.equal(roster.find(row=>row.name==='편도아').ok,true);
  assert.equal(roster.find(row=>row.name==='사현서').ok,false);
  // 신뢰가 모자라면 못 입힌다. 옷장에 없는 옷도 못 입힌다
  assert.throws(()=>dressNpc(state,'사현서',{top:'climber',bottom:'climber'}),/신뢰가 80 이상/u);
  assert.throws(()=>dressNpc(state,'편도아',{top:'fur-parka',bottom:'fur-parka'}),/옷장에 없는/u);
  assert.throws(()=>dressNpc(state,'없는 사람',{top:'climber',bottom:'climber'}),/고정 인물/u);
  // 입히면 다섯 값만 저장되고(머리 · 내 옷 같은 내 그림은 섞이지 않는다) 저장 검증을 지난다
  dressNpc(state,'편도아',{top:'yardwork',bottom:'climber',hat:null,dye:{hat:null,top:'#344973',bottom:null},head:'data:image/png;base64,AAAA',own:true});
  assert.deepEqual(npcLook(state,'편도아'),{hat:null,top:'yardwork',bottom:'climber',dye:{hat:null,top:'#344973',bottom:null},hatOff:false});
  valid(state);
  assert.deepEqual(npcLook(reload(state),'편도아').top,'yardwork');
  // 내 차림을 입고 벗어도 인물의 차림은 그대로
  wearLook(state,{top:'house',bottom:'house'}); takeOffLook(state);
  assert.equal(npcLook(state,'편도아').top,'yardwork');
  // 화면: 거울 앞 사람 고르기에 편도아가 있고, 세우면 입히기 · 원래 옷으로 단추가 나온다
  let html=wardrobeView(state,{sub:'mirror'});
  assert.match(html,/<select[^>]*data-wd-who[^>]*>/u);                 // 사람이 많아도 되게 드롭다운
  assert.match(html,/<option value="" selected>나<\/option>/u);
  assert.match(html,/<option value="편도아">편도아 · 신뢰 80 · 입힌 차림 있음<\/option>/u);
  assert.doesNotMatch(html,/<option value="사현서"/u);
  html=wardrobeView(state,{sub:'mirror',who:'편도아'});
  assert.match(html,/전신 거울 · 편도아/u);
  assert.match(html,/<option value="편도아" selected>편도아 · 신뢰 80 · 입힌 차림 있음<\/option>/u);
  assert.match(html,/data-act="wd-npc-off"/u);
  assert.match(html,/data-act="wd-npc-own"/u);
  assert.doesNotMatch(html,/통짜 그림 보관함/u);            // 내 그림 · 보관함은 나를 세웠을 때만
  html=wardrobeView(state,{sub:'mirror',who:'사현서'});      // 신뢰가 모자란 사람을 넘기면 나로 돌아간다
  assert.match(html,/통짜 그림 보관함/u);
  // 뒤뜰: 옷을 입힌 인물은 구운 시트 주소로 나온다
  const entries=[{id:'npc-08',name:'편도아',file:'npc-08.png',layout:'dir5'}];
  assert.deepEqual(castEntries({mate:'편도아'},entries).map(e=>[e.src,Boolean(e.dressed)]),[['npc-08.png',false]]);
  assert.deepEqual(castEntries({mate:'편도아',npcSheets:{'편도아':'data:image/png;base64,BBBB'}},entries).map(e=>[e.src,Boolean(e.dressed)]),[['data:image/png;base64,BBBB',true]]);
  // 원래 옷으로
  undressNpc(state,'편도아');
  assert.equal(npcLook(state,'편도아'),null);
  assert.ok(!Object.hasOwn(wardrobeState(state),'npcLooks'));
  assert.throws(()=>undressNpc(state,'편도아'),/원래 옷/u);
  valid(state);
  // 탑 안에서는 갈아입힐 수 없다
  assert.throws(()=>dressNpc(setup({place:'tower12',cleared:16}),'편도아',{top:'climber',bottom:'climber'}));
});

test('머리만 있는 시트: 얼굴의 피부색으로 맨몸 틀을 다시 칠한다', async ()=>{
  const {tintPreset}=await import('../dist/ui/wardrobe-split.js');
  const W=48,H=48, OUT=[47,37,34], BASE=[250,243,232], SHADE=[185,179,161], SKIN=[200,150,120], HAIR=[200,30,30];
  const sheet=()=>new Uint8Array(W*H*4);
  const put=(px,x,y,c)=>{ const i=(y*W+x)*4; px[i]=c[0]; px[i+1]=c[1]; px[i+2]=c[2]; px[i+3]=255; };
  const at=(px,x,y)=>{ const i=(y*W+x)*4; return px[i+3] ? [px[i],px[i+1],px[i+2]] : null; };
  const preset=sheet();
  for (let y=10;y<=40;y++) for (let x=18;x<=29;x++) put(preset,x,y,x===18 || x===29 ? OUT : y>=30 ? SHADE : BASE);
  const head=sheet();
  for (let y=8;y<=20;y++) for (let x=17;x<=30;x++) put(head,x,y,y<=14 ? HAIR : SKIN);   // 위는 머리카락, 아래는 얼굴
  const body=tintPreset(head,preset,W,H);
  assert.deepEqual(at(body,24,25),SKIN);                       // 틀의 살색 → 얼굴 피부색
  assert.deepEqual(at(body,18,25),OUT);                        // 외곽선은 그대로
  assert.deepEqual(at(body,24,35),SHADE.map((v,k)=>Math.round(SKIN[k]*v/BASE[k])));   // 그늘은 같은 비율로 어둡게
  // 얼굴 자리가 비어 있으면 칠하지 않는다
  assert.equal(tintPreset(sheet(),preset,W,H),null);
});

test('곳마다 다른 차림: 안채 · 뒤뜰 · 그 외를 따로 정한다(나와 동거인만) · 정하지 않은 곳은 「그 외」를 따른다', async ()=>{
  const zones=await import('../dist/game/wardrobe-zones.js');
  const {dressNpc,npcLook}=await import('../dist/game/wardrobe-npc.js');
  const {setHousemate}=await import('../dist/game/yard.js');
  const {zoneOfPlace,playerZoneLook,wearZoneLook,wearZoneFull,clearZone,npcZoneLook,dressNpcZone,clearNpcZone}=zones;
  // 맵 → 구역
  assert.deepEqual(['kitchen','lab','wardrobe','cat','dog','ranch','annex',''].map(zoneOfPlace),['house','house','house','yard','yard','yard','other','other']);
  const state=setup({cleared:16});
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:['rain-cape']};
  // 그 외 = 기본 차림. 안채 · 뒤뜰은 정하기 전에는 그대로 따른다
  wearLook(state,{top:'climber',bottom:'climber'});
  for (const zone of ['other','house','yard']) assert.equal(playerZoneLook(state,zone).top,'climber');
  assert.equal(playerZoneLook(state,'house').follows,true);
  assert.equal(playerZoneLook(state,'other').follows,false);
  // 안채에서만 마실복, 뒤뜰에서만 일옷 + 물들인 색
  wearZoneLook(state,'house',{top:'house',bottom:'house'});
  wearZoneLook(state,'yard',{top:'yardwork',bottom:'yardwork',dye:{hat:null,top:'#344973',bottom:null}});
  assert.deepEqual(['other','house','yard'].map(zone=>playerZoneLook(state,zone).top),['climber','house','yardwork']);
  assert.equal(playerZoneLook(state,'yard').dye.top,'#344973');
  assert.equal(playerZoneLook(state,'house').follows,false);
  valid(state);
  assert.equal(playerZoneLook(reload(state),'house').top,'house');
  // 「그 외」를 갈아입어도 따로 정한 곳은 그대로, 옷장에 없는 옷은 못 정한다
  wearLook(state,{top:'rain-cape',bottom:'rain-cape'});
  assert.deepEqual(['other','house','yard'].map(zone=>playerZoneLook(state,zone).top),['rain-cape','house','yardwork']);
  assert.throws(()=>wearZoneLook(state,'house',{top:'fur-parka',bottom:'fur-parka'}),/거울로만/u);
  assert.throws(()=>wearZoneLook(state,'other',{top:'house',bottom:'house'}),/안채와 뒤뜰/u);
  // 곳마다 통짜 그림도 따로: 뒤뜰에서는 보관함 둘째 그림
  addFullSheet(state,'https://example.com/a.png','가'); addFullSheet(state,'https://example.com/b.png','나'); addFullSheet(state,'https://example.com/c.png','다');
  wearZoneFull(state,'yard',2);
  assert.equal(playerZoneLook(state,'yard').on,false);
  assert.equal(playerZoneLook(state,'yard').fullSrc,'https://example.com/c.png');
  assert.equal(playerZoneLook(state,'other').on,true);                    // 그 외는 여전히 의상실 차림
  valid(state);
  // 앞 칸을 비우면 번호가 당겨지고, 가리키던 칸을 비우면 그곳은 「그 외」를 따른다
  removeFullSheet(state,1);
  assert.equal(playerZoneLook(state,'yard').fullSrc,'https://example.com/c.png');
  assert.equal(wardrobeState(state).zones.yard.full,1);
  removeFullSheet(state,1);
  assert.equal(playerZoneLook(state,'yard').follows,true);
  valid(state);
  // 「그 외」와 같게
  clearZone(state,'house');
  assert.equal(playerZoneLook(state,'house').top,'rain-cape');
  assert.ok(!Object.hasOwn(wardrobeState(state),'zones'));
  assert.throws(()=>clearZone(state,'house'),/이미/u);
  // 동거인: 편도아(신뢰 80). 동거인이 아니면 곳을 나눌 수 없다
  assert.throws(()=>dressNpcZone(state,'편도아','house',{top:'house',bottom:'house'}),/나와 동거인만/u);
  setHousemate(state,'편도아');
  dressNpc(state,'편도아',{top:'climber',bottom:'climber'});             // 그 외
  dressNpcZone(state,'편도아','house',{top:'house',bottom:'house'});     // 안채에서는 마실복
  dressNpcZone(state,'편도아','yard',null);                              // 뒤뜰에서는 본인 옷
  assert.equal(npcZoneLook(state,'편도아','other').top,'climber');
  assert.equal(npcZoneLook(state,'편도아','house').top,'house');
  assert.equal(npcZoneLook(state,'편도아','yard'),null);
  valid(state);
  assert.equal(npcZoneLook(reload(state),'편도아','house').top,'house');
  clearNpcZone(state,'편도아','yard');
  assert.equal(npcZoneLook(state,'편도아','yard').top,'climber');
  // 동거인이 바뀌면 곳마다 정한 차림은 쓰이지 않고 기본 차림만 남는다
  setHousemate(state,'');
  assert.equal(npcZoneLook(state,'편도아','house').top,'climber');
  assert.equal(npcLook(state,'편도아').top,'climber');
  valid(state);
});

test('곳마다 다른 차림 화면: 「입을 곳」 고르기 · 그곳에서 입기 · 「그 외」와 같게', async ()=>{
  const {wearZoneLook}=await import('../dist/game/wardrobe-zones.js');
  const {setHousemate}=await import('../dist/game/yard.js');
  const state=setup({cleared:16});
  wearLook(state,{top:'climber',bottom:'climber'});
  let html=wardrobeView(state,{sub:'mirror'});
  assert.match(html,/data-act="wd-zone" data-id="other" aria-pressed="true"/u);
  assert.match(html,/data-act="wd-zone" data-id="house" aria-pressed="false"/u);
  assert.match(html,/전신 거울 · 그 외/u);
  // 안채를 고르면 아직 정하지 않았으니 「그 외」 차림을 비추고, 그곳에서 입기 단추가 나온다
  html=wardrobeView(state,{sub:'mirror',zone:'house'});
  assert.match(html,/전신 거울 · 안채/u);
  assert.match(html,/그 외와 같음/u);
  assert.match(html,/안채에서 이 차림으로 입기/u);
  assert.match(html,/data-act="wd-zone-clear" disabled/u);
  wearZoneLook(state,'house',{top:'house',bottom:'house'});
  html=wardrobeView(state,{sub:'mirror',zone:'house'});
  assert.match(html,/wd-zone-chip is-pinned" data-act="wd-zone" data-id="house"/u);
  assert.match(html,/data-act="wd-piece" data-id="house" aria-pressed="true"/u);
  assert.doesNotMatch(html,/data-act="wd-zone-clear" disabled/u);
  // 동거인이 아닌 인물을 세우면 곳을 고를 수 없다
  html=wardrobeView(state,{sub:'mirror',who:'편도아',zone:'house'});
  assert.match(html,/전신 거울 · 편도아 · 그 외/u);
  assert.match(html,/data-act="wd-zone" data-id="house" aria-pressed="false" disabled/u);
  setHousemate(state,'편도아');
  html=wardrobeView(state,{sub:'mirror',who:'편도아',zone:'house'});
  assert.match(html,/전신 거울 · 편도아 · 안채/u);
  assert.match(html,/안채에서 /u);
});

test('본뜬 옷: 신뢰 60 이상인 고정 인물의 옷을 본떠 내가 입는다 · 곳마다 · 마네킹에도 기억된다', async ()=>{
  const {copyableOutfits,canCopyOutfit}=await import('../dist/game/wardrobe-trust.js');
  const {wearZoneLook,playerZoneLook}=await import('../dist/game/wardrobe-zones.js');
  const {wardrobeNpcLayerUrl}=await import('../dist/game/wardrobe-data.js');
  const {lookKey}=await import('../dist/ui/wardrobe-render.js');
  const state=setup({cleared:16});          // 편도아 80 · 사현서 70 · 해원결 65
  assert.deepEqual(copyableOutfits(state).map(row=>row.name),['편도아','사현서','해원결']);
  assert.equal(canCopyOutfit(state,'채이레'),false);
  assert.match(wardrobeNpcLayerUrl('사현서','body'),/bodies\/npc-02\.body\.png$/u);
  // 신뢰가 모자란 사람의 옷은 못 입는다
  assert.throws(()=>wearLook(state,{copy:'채이레'}),/신뢰가 60 이상/u);
  // 입으면 상의 · 하의는 기본 옷으로 돌아가(효과 없음) 저장된다. 모자는 그 위에 쓴다
  state.tower.yard.wardrobe={...wardrobeState(state),sewn:['fur-parka']};
  wearLook(state,{copy:'사현서',top:'fur-parka',bottom:'fur-parka',hat:'fur-parka',dye:{hat:null,top:'#445566',bottom:null}});
  let w=wardrobeState(state);
  assert.equal(w.copy,'사현서'); assert.equal(w.top,'house'); assert.equal(w.dye.top,null); assert.equal(w.hat,'fur-parka');
  valid(state);
  assert.equal(wardrobeState(reload(state)).copy,'사현서');
  // 내 옷과 함께 쓰지 않는다(내 옷이 앞선다). 없는 이름은 버린다. 구운 그림 열쇠가 사람마다 다르다
  assert.equal(normalizeLook({copy:'사현서',own:true,body:'data:image/png;base64,AAAA'}).copy,undefined);
  assert.equal(normalizeLook({copy:'없는 사람'}).copy,undefined);
  assert.notEqual(lookKey(normalizeLook({copy:'사현서'})),lookKey(normalizeLook({copy:'편도아'})));
  assert.equal(validWardrobe({...w,copy:'없는 사람'}),false);
  // 도감 옷으로 갈아입으면 본뜬 옷은 벗는다
  wearLook(state,{top:'climber',bottom:'climber'});
  assert.equal(wardrobeState(state).copy,undefined);
  // 곳마다: 안채에서만 편도아의 옷
  wearZoneLook(state,'house',{copy:'편도아'});
  assert.equal(playerZoneLook(state,'house').copy,'편도아');
  assert.equal(playerZoneLook(state,'other').copy,undefined);
  assert.equal(playerZoneLook(state,'yard').copy,undefined);
  valid(state);
  // 마네킹 연결 차림도 본뜬 옷을 기억했다가 되살린다
  wearLook(state,{copy:'해원결'});
  recordMannequin(state,0,{name:'본뜬 차림',withLook:true});
  assert.equal(mannequins(state)[0].look.copy,'해원결');
  wearLook(state,{top:'climber',bottom:'climber'});
  applyMannequin(state,0);
  assert.equal(wardrobeState(state).copy,'해원결');
  valid(state);
  // 화면: 본뜬 옷 블록에 세 벌이 걸리고, 고르면 물들이기 칸이 없다
  let html=wardrobeView(state,{sub:'mirror',profile:false,look:{copy:'사현서'}});
  assert.match(html,/본뜬 옷 <span[^>]*>3<\/span>/u);
  assert.match(html,/data-act="wd-copy" data-id="사현서" aria-pressed="true"/u);
  assert.match(html,/data-act="wd-copy" data-id="해원결" aria-pressed="false"/u);
  assert.doesNotMatch(html,/data-act="wd-copy" data-id="채이레"/u);
  assert.match(html,/사현서의 옷을 본떠/u);
  assert.doesNotMatch(html,/data-wd-dye="top"/u);
  // 고정 인물을 거울 앞에 세웠을 때는 본뜬 옷 블록이 없다(내가 입는 옷이다)
  html=wardrobeView(state,{sub:'mirror',who:'편도아'});
  assert.doesNotMatch(html,/data-act="wd-copy"/u);
});
