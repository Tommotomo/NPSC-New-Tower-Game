import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord,setLocation} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {campfireRestPreview,applyCampfireRest} from '../dist/game/campfire.js';
import {innStayPreview,applyInnStay,TOWN_INNS} from '../dist/game/town-inns.js';
import {manaSlots} from '../dist/game/mana-slots.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

function character(mp=0,maxMp=175,extra={}) {
  return createGame({name:'휴식 검수',...extra,sheet:{resources:{hp:40,maxHp:100,mp,maxMp}}});
}
function atInn(mp=90,maxMp=175,place='tower0',extra={}){
  const s=character(mp,maxMp,extra);setLocation(s,place);
  s.field.coins=1000;return s;
}
const rest=(s,command)=>advanceScene(s,{...command,expectedTurn:s.turn},false);

test('campfire restores complete slots across small, large and partially filled mana pools',()=>{
  for(const max of [0,1,2,3,10,25,50,174,175,176,300,9999]){
    for(const current of new Set([0,Math.min(1,max),Math.floor(max/2),Math.max(0,max-1),max])){
      for(const hours of [1,2,4]){
        const s=character(current,max),before=JSON.stringify(s),slots=manaSlots(s);
        const command={kind:'camp-wait',hours},preview=campfireRestPreview(s,command);
        assert.equal(JSON.stringify(s),before,'preview must not mutate the save');
        const gain=Math.min(hours,slots.maximum-slots.current);
        assert.deepEqual(preview.mana,{current:slots.current,maximum:slots.maximum,gain,after:slots.current+gain});
        const result=applyCampfireRest(s,command);
        assert.equal(result.mpGain,preview.mp.gain);
        assert.equal(manaSlots(s).current,slots.current+gain,`${current}/${max}, ${hours}h`);
        assert.equal(s.player.sheet.resources.mp,preview.mp.after);
        assert.ok(s.player.sheet.resources.mp<=max);
        assert.equal(result.summary.includes('마나 +'),gain>0);
      }
    }
  }
});

test('overnight recovery counts completed hours, caps at eight slots and preserves partial mana',()=>{
  const s=character(90);
  // The game starts at 08:00. At 23:17, tomorrow 06:00 is six full hours.
  s.clock.elapsedMinutes=15*60+17;
  const partial=campfireRestPreview(s,{kind:'rest-until-morning',hour:6});
  assert.equal(partial.minutes,403);
  assert.equal(partial.mana.gain,5,'six hours fill the five missing slots');
  s.player.sheet.resources.mp=0;
  assert.equal(campfireRestPreview(s,{kind:'rest-until-morning',hour:6}).mana.gain,6);
  s.clock.elapsedMinutes=0;
  assert.equal(campfireRestPreview(s,{kind:'rest-until-morning',hour:8}).mana.gain,8);
  s.player.sheet.resources.mp=90;
  applyCampfireRest(s,{kind:'camp-wait',hours:1});
  assert.equal(s.player.sheet.resources.mp,107,'existing partial charge is retained');
  assert.equal(manaSlots(s).current,6);
});

test('camp commands and declarations save one recovery, survive restore and rewind without changing inventory',()=>{
  for(const command of [{kind:'camp-wait',hours:2},{kind:'act',text:'모닥불 곁에서 두 시간을 보낸다.'}]){
    const s=character(90),items=structuredClone(s.items),log=structuredClone(s.log),beforeTurn=s.turn;
    rest(s,command);
    assert.equal(manaSlots(s).current,7);
    assert.match(s.log.at(-1).text,/마나 \+2칸/);
    assert.deepEqual(s.items,items);
    assert.deepEqual(s.log.slice(0,log.length),log);
    assert.throws(()=>advanceScene(s,{...command,expectedTurn:beforeTurn},false),/장면이 바뀌/);
    const restored=restoreRecord(structuredClone(s));validateRecord(restored);
    assert.equal(restored.player.sheet.resources.mp,125);
    rewindToBeforeTurn(restored,turnRewindTarget(restored,restored.turn));
    assert.equal(restored.player.sheet.resources.mp,90);
    assert.deepEqual(restored.items,items);
  }
});

test('every inn fills the existing mana pool and reports the exact missing slots',()=>{
  for(const place of Object.keys(TOWN_INNS)){
    const s=atInn(90,175,place),preview=innStayPreview(s,6);
    assert.ok(preview,place);
    assert.deepEqual(preview.mana,{current:5,maximum:10,gain:5,after:10});
    assert.equal(preview.mp.gain,85);
    const coins=s.field.coins,result=applyInnStay(s,{hour:6});
    assert.equal(s.player.sheet.resources.mp,175,place);
    assert.deepEqual(result.mana,preview.mana);
    assert.equal(result.mpGain,preview.mp.gain);
    assert.equal(s.field.coins,coins-preview.price);
    assert.match(result.summary,/마나 \+5칸 완전 회복/);
  }
});

test('inn and home commands keep full recovery, prices and raw receipts across reload and rewind',()=>{
  for(const home of [false,true]){
    const s=atInn(174,175,home?'bellgate':'tower0',home?{homeCity:'bellgate'}:{});
    const preview=innStayPreview(s),coins=s.field.coins;
    assert.equal(preview.mana.gain,1);
    assert.equal(preview.isHome,home);
    rest(s,{kind:'inn-rest',hour:8});
    assert.equal(manaSlots(s).current,10);
    const row=s.log.findLast(x=>x.innRest);
    assert.equal(row.innRest.mpGain,1,'existing receipt stores actual raw MP');
    assert.match(row.text,/마나 \+1칸 완전 회복/);
    assert.equal(s.field.coins,coins-preview.price);
    const restored=restoreRecord(structuredClone(s));validateRecord(restored);
    rewindToBeforeTurn(restored,turnRewindTarget(restored,restored.turn));
    assert.equal(restored.player.sheet.resources.mp,174);
    assert.equal(restored.field.coins,coins);
  }
});

test('full, zero, unknown and legacy mana pools never invent recovery or change old rules',()=>{
  for(const maximum of [0,1,175]){
    const s=atInn(maximum,maximum);
    assert.equal(campfireRestPreview(s,{kind:'camp-wait',hours:1}).mana.gain,0);
    assert.equal(innStayPreview(s).mana.gain,0);
    assert.doesNotMatch(applyInnStay(s).summary,/마나 \+/);
  }
  const unknown=atInn(5,null);
  assert.equal(campfireRestPreview(unknown,{kind:'camp-wait',hours:1}).mana,null);
  assert.equal(innStayPreview(unknown).mana,null);
  assert.equal(applyInnStay(unknown).mpGain,0);
  assert.equal(unknown.player.sheet.resources.mp,5);
  const legacy=atInn(0,50);legacy.legacyManaSlots=true;
  const camp=campfireRestPreview(legacy,{kind:'camp-wait',hours:1});
  assert.equal(camp.mana,null);assert.equal(camp.mp.gain,5);
  assert.match(applyCampfireRest(legacy,{kind:'camp-wait',hours:1}).summary,/MP \+5/);
  assert.equal(innStayPreview(legacy).mana,null);
  assert.match(applyInnStay(legacy).summary,/MP \+45 완전 회복/);
});
