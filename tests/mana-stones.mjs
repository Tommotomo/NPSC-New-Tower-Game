import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {resolveItemIcon} from '../dist/game/icon-db.js';
import {wearSlot} from '../dist/game/equipment.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {
  MANA_STONES,MANA_STONE_KINDS,MANA_STONE_TIERS,manaStoneFor,manaStoneTierForFloor,
} from '../dist/game/mana-stones.js';
import {
  MANA_STONE_DROP_RATES,STONE_MERCHANT,chestManaStone,manaStoneDrop,stoneMerchantStones,
} from '../dist/game/mana-stone-loot.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {equipmentPanel} from '../dist/ui/equipment.js';

const command=(s,type,id,extra={})=>performFieldAction(s,{type,id,expectedRevision:s.field.revision,...extra});
const dist=fileURLToPath(new URL('../dist/',import.meta.url));

function climber(stats={}) {
  return createGame({name:'마석 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10,...stats}}});
}

test('twenty-four stones: six stats in four grades, each worn in the gem slots with its own icon',()=>{
  assert.equal(MANA_STONES.length,24);
  assert.equal(new Set(MANA_STONES.map(stone=>stone.id)).size,24);
  assert.equal(new Set(MANA_STONES.map(stone=>stone.icon)).size,24);
  assert.equal(manaStoneFor('STR','dim').name,'탁한 힘의 마력석');
  assert.equal(manaStoneFor('WIS','clear').name,'맑은 지혜의 마력석');
  assert.equal(manaStoneFor('INT','luminous').name,'영롱한 지능의 마력석');
  assert.equal(manaStoneFor('LUK','radiant').name,'찬란한 행운의 마력석');
  for (const stone of MANA_STONES) {
    assert.equal(wearSlot(stone),'stone');
    assert.equal(resolveItemIcon(stone),stone.icon,stone.name);
    assert.ok(existsSync(dist+stone.icon.slice(2)),stone.icon);
    const [[stat,bonus]]=Object.entries(stone.baseStats);
    assert.equal(stat,stone.stoneStat);
    assert.equal(bonus,MANA_STONE_TIERS.find(tier=>tier.id===stone.stoneTier).bonus);
  }
  assert.deepEqual([1,49,50,99,100,149,150,200].map(f=>manaStoneTierForFloor(f).id),['dim','dim','clear','clear','luminous','luminous','radiant','radiant']);
});

test('two different stones fill both gem slots, raise stats, survive a reload and never wear',()=>{
  const s=climber();
  const str=manaStoneFor('STR','clear'), wis=manaStoneFor('WIS','dim'), luk=manaStoneFor('LUK','radiant');
  for (const stone of [str,wis,luk]) s.items[stone.id]=1;
  command(s,'equip',str.id);
  command(s,'equip',wis.id);
  let slots=fieldView(s).equipment;
  assert.deepEqual(slots.slice(3).map(slot=>[slot.id,slot.item?.id]),[['stone1',str.id],['stone2',wis.id]]);
  assert.equal(effectiveStat(s,'STR'),12);
  assert.equal(effectiveStat(s,'WIS'),11);
  // 두 칸이 다 찼으면 지정한 칸을 바꿔 끼운다.
  command(s,'equip',luk.id,{slot:'stone2'});
  assert.equal(s.field.equipped.stone2,luk.id);
  assert.equal(effectiveStat(s,'WIS'),10);
  assert.equal(effectiveStat(s,'LUK'),14);
  // 같은 돌을 두 칸에 끼울 수 없다.
  s.items[str.id]=2;
  assert.throws(()=>command(s,'equip',str.id,{slot:'stone2'}),/한 칸에만/);
  // 층을 지나도 마력석은 닳지 않는다.
  s.tower.npcTrail={environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null};
  recordNpcFloorPassage(s,2);
  assert.equal(s.tower.npcTrail.wear[str.id],undefined);
  // 마력석도 뒤뜰 연구실 광석 강화 대상에 포함된다.
  assert.ok(fieldView(s).enhanceTargets.some(item=>item.id===str.id));
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(effectiveStat(loaded,'STR'),12);
  assert.equal(effectiveStat(loaded,'LUK'),14);
  command(loaded,'unequip',str.id);
  assert.equal(loaded.field.equipped.stone1,null);
  assert.equal(effectiveStat(loaded,'STR'),10);
  // 같은 돌이 두 칸에 기록된 저장은 거부한다.
  const forged=structuredClone(s);
  forged.field.equipped.stone2=str.id;
  assert.throws(()=>validateRecord(forged));
});

test('the gem slots render as their own cards with a slot-targeted equip button',()=>{
  const s=climber();
  const dex=manaStoneFor('DEX','dim'), vit=manaStoneFor('VIT','dim');
  s.items[dex.id]=1; s.items[vit.id]=1;
  command(s,'equip',dex.id);
  const view=fieldView(s);
  const html=equipmentPanel(view.equipment,view.revision,false);
  assert.match(html,/1 \/ 5 장착/);
  assert.match(html,/GEM · (?:<\/span>)?마력석 Ⅰ/);
  assert.match(html,/GEM · (?:<\/span>)?마력석 Ⅱ/);
  // 첫 칸에 끼운 돌은 둘째 칸 후보에 다시 나오지 않는다.
  const second=html.slice(html.indexOf('data-equipment-slot="stone2"'));
  assert.ok(second.includes(`data-id="${vit.id}" data-slot="stone2"`));
  assert.ok(!second.includes(`data-command="equip" data-id="${dex.id}"`));
});

test('drops are fixed per slot and floor, follow the advertised rates and respect luck',()=>{
  const trials=4000;
  const rate=(stats,encounter,event)=>{
    let hits=0;
    const base=climber(stats);
    for (let i=0;i<trials;i++) if (manaStoneDrop({...base,id:'slot-'+i},encounter,event)) hits++;
    return hits/trials;
  };
  const floorBoss=rate({},{completeFloor:3});
  assert.ok(Math.abs(floorBoss-MANA_STONE_DROP_RATES.floorBoss)<0.03,String(floorBoss));
  const zoneBoss=rate({},{completeFloor:10});
  assert.ok(Math.abs(zoneBoss-MANA_STONE_DROP_RATES.zoneBoss)<0.04,String(zoneBoss));
  const monster=rate({},{},'tower4-monster-response');
  assert.ok(Math.abs(monster-MANA_STONE_DROP_RATES.monster)<0.02,String(monster));
  assert.ok(rate({LUK:18},{completeFloor:3})>floorBoss+0.02,'high luck finds more stones');
  assert.ok(rate({LUK:2},{completeFloor:3})<floorBoss-0.02,'low luck finds fewer stones');
  assert.equal(manaStoneDrop(climber(),{},'tower4-trace'),null,'clues never drop stones');
  // 같은 슬롯의 같은 층은 몇 번을 다시 굴려도 같은 결과다.
  const s=climber(); s.id='fixed-slot';
  const first=manaStoneDrop(s,{completeFloor:60});
  for (let i=0;i<5;i++) assert.equal(manaStoneDrop(s,{completeFloor:60}),first);
  // 높은 층일수록 높은 등급이 나온다.
  const tiers=new Set();
  for (let i=0;i<300;i++) {const stone=manaStoneDrop({...s,id:'deep-'+i},{completeFloor:160}); if (stone) tiers.add(stone.stoneTier);}
  assert.deepEqual([...tiers],['radiant']);
  assert.ok(chestManaStone(s,55));
  assert.equal(chestManaStone(s,55),chestManaStone(s,55));
});

test('the wandering stone merchant sells two daily stones, one each, by floor grade',()=>{
  const s=climber();
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  moveTo(s,'forestEntrance');
  s.field.coins=500;
  const shop=fieldView(s).dungeonShop;
  assert.equal(shop.offers.length,7,'the regular seven goods stay as they were');
  assert.equal(shop.stoneOffers.length,2);
  assert.equal(new Set(shop.stoneOffers.map(stone=>stone.stoneStat)).size,2);
  assert.ok(shop.stoneOffers.every(stone=>['dim','clear'].includes(stone.stoneTier)));
  assert.deepEqual(stoneMerchantStones(s).map(stone=>stone.id),shop.stoneOffers.map(stone=>stone.id),'stable within a day');
  const html=fieldKitPanel(s,'shop',{shopId:'dungeon',selectedShopItem:shop.stoneOffers[0].id});
  assert.match(html,new RegExp(STONE_MERCHANT.name));
  const [first]=shop.stoneOffers;
  const coins=s.field.coins;
  performFieldAction(s,{type:'dungeon-buy',id:first.id,shopPlace:s.place,expectedRevision:s.field.revision});
  assert.equal(s.items[first.id],1);
  assert.equal(s.field.coins,coins-first.price);
  assert.equal(s.log.at(-1).dungeonTrade.shopId,STONE_MERCHANT.id);
  assert.match(s.log.at(-1).text,/떠돌이 마석상/);
  const again=fieldView(s).dungeonShop.stoneOffers.find(stone=>stone.id===first.id);
  assert.match(again.blocked,/이미 팔렸/);
  assert.throws(()=>performFieldAction(s,{type:'dungeon-buy',id:first.id,shopPlace:s.place,expectedRevision:s.field.revision}));
  assert.throws(()=>performFieldAction(s,{type:'dungeon-buy',id:shop.stoneOffers[1].id,quantity:2,shopPlace:s.place,expectedRevision:s.field.revision}),/수량/);
  // 날이 바뀌면 새 돌을 들여온다.
  s.clock.elapsedMinutes+=1440;
  const tomorrow=fieldView(s).dungeonShop.stoneOffers;
  assert.ok(tomorrow.every(stone=>!stone.blocked));
  assert.ok(MANA_STONE_KINDS.length>=2);
});

test('the narrator cannot hand out mana stones; they come only from the dungeon',()=>{
  const s=climber();
  const before=structuredClone(s.items);
  const stone=manaStoneFor('INT','radiant');
  assert.equal(grantDynamicItem(s,{name:stone.name,category:'장비',subcategory:'마력석'}),null);
  assert.equal(grantDynamicItem(s,{id:stone.id,name:'아무 돌'}),null);
  assert.deepEqual(s.items,before);
});

test('enhancing a mana stone raises only its own innate stat up to +5 and shows lab shortcuts in bag',()=>{
  const s=climber();
  s.field.coins=300;
  const luk=manaStoneFor('LUK','clear');
  const str=manaStoneFor('STR','dim');
  const top=manaStoneFor('WIS','radiant');
  s.items[luk.id]=1;
  s.items[str.id]=1;
  s.items[top.id]=1;
  s.items['item.ore.copper']=2;
  s.items['item.ore.iron']=2;
  s.items['item.ore.silver']=2;
  s.items['item.ore.mythril']=3;
  command(s,'equip',luk.id);
  assert.equal(effectiveStat(s,'LUK'),12);

  // 행운의 마력석: 모든 광석 단계가 LUK만 올린다.
  const target=fieldView(s).enhanceTargets.find(row=>row.id===luk.id);
  assert.ok(target);
  assert.deepEqual(target.options.map(o=>[o.tierId,o.bonus]),[
    ['copper',{LUK:1}],
    ['iron',{LUK:2}],
    ['silver',{LUK:2}],
    ['mythril',{LUK:3}],
  ]);
  command(s,'enhance',luk.id,{tierId:'copper'});  // +1: LUK +1
  command(s,'enhance',luk.id,{tierId:'iron'});    // +2: LUK +2
  command(s,'enhance',luk.id,{tierId:'silver'});  // +3: LUK +2
  command(s,'enhance',luk.id,{tierId:'mythril'}); // +4: LUK +3
  command(s,'enhance',luk.id,{tierId:'mythril'}); // +5: LUK +3 (총 +11)
  assert.deepEqual(s.field.enhancements[luk.id],{level:5,stats:{LUK:11}});
  assert.equal(effectiveStat(s,'LUK'),10+2+11);
  for (const other of ['STR','DEX','INT','VIT','WIS']) assert.equal(effectiveStat(s,other),10);

  // 힘의 마력석은 STR만 올린다.
  command(s,'equip',str.id,{slot:'stone2'});
  command(s,'enhance',str.id,{tierId:'iron'});
  assert.deepEqual(s.field.enhancements[str.id],{level:1,stats:{STR:2}});
  assert.equal(effectiveStat(s,'STR'),10+1+2);
  assert.equal(effectiveStat(s,'VIT'),10);

  // 가방 상세 도크: 하위 등급 마력석은 강화·합성 단추 모두 노출, 최상급(찬란한)은 강화만 노출.
  const bagLuk=fieldKitPanel(s,'bag',{selectedItem:luk.id});
  assert.match(bagLuk,/마력석 강화 · 뒤뜰 연구실/);
  assert.match(bagLuk,new RegExp(`data-act="lab-enhance"[^>]+data-id="${luk.id.replace(/\./g,'\\.')}"`));
  assert.match(bagLuk,/마력석 합성 · 뒤뜰 연구실/);
  assert.match(bagLuk,new RegExp(`data-act="lab-fuse"[^>]+data-id="${luk.id.replace(/\./g,'\\.')}"`));
  const bagTop=fieldKitPanel(s,'bag',{selectedItem:top.id});
  assert.match(bagTop,/data-act="lab-enhance"/);
  assert.doesNotMatch(bagTop,/data-act="lab-fuse"/);

  validateRecord(s);
  const reloaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(effectiveStat(reloaded,'LUK'),23);
  assert.equal(effectiveStat(reloaded,'STR'),13);
});
