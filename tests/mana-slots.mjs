import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {changePlayResource,playResource} from '../dist/game/play-resources.js';
import {manaSlots,usesManaSlots,manaSlotMpCost,manaSlotMpGain,skillManaPrice} from '../dist/game/mana-slots.js';
import {combatSkillProfiles,validStagedCombat} from '../dist/game/expedition-combat.js';
import {setCombatLoadout,learnedCombatSkills} from '../dist/game/combat-rules.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {getJobView,restJobMana,useJobSkill} from '../dist/game/job-system.js';
import {HEALER_GUARD_ID} from '../dist/game/skill-roles.js';
import {applyRpResources,rpAbilityCost} from '../dist/game/rp-resources.js';
import {buildScenario,readScenario} from '../dist/ui/combat-preview-scenario.js';
import {advanceJob} from './helpers/job-trials.mjs';
import {manaSlotMeter} from '../dist/ui/mana-slots.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';

function pool(maximum,current=maximum) {
  return {player:{sheet:{resources:{mp:current,maxMp:maximum}}},career:{}};
}
function fighter(path=['swordsman','duelist','duelist-50']) {
  let state=buildScenario(readScenario('?floor=40&level=200'));
  for(const id of path) {
    const result=advanceJob(state,id);assert.ok(result.ok,result.reason);state=result.state;
  }
  state=setCombatLoadout(state,learnedCombatSkills(state).map(skill=>skill.id)).state;
  for(const key of Object.keys(state.career.statGrowth.allocated))state.career.statGrowth.allocated[key]=0;
  Object.assign(state.player.sheet.resources,{hp:2000,maxHp:2000,mp:175,maxMp:175});
  validateRecord(state);
  return state;
}
function take(state,id) {
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  state=restoreRecord(structuredClone(state));
  finishScene(state,state.pendingReply.id);
  validateRecord(state);return state;
}

test('mana capacity follows the existing maximum without rewriting the saved pool',()=>{
  for(const [maximum,capacity] of [[0,0],[1,1],[10,3],[24,3],[25,4],[50,5],[175,10],[200,11]]) {
    const state=pool(maximum),before=JSON.stringify(state);
    assert.equal(manaSlots(state).maximum,capacity);
    assert.equal(manaSlots(state).current,capacity);
    assert.equal(JSON.stringify(state),before);
  }
  assert.equal(manaSlots(pool(null,9)),null);
  assert.equal(usesManaSlots(pool(null,9)),false);
});

test('slot payments and recovery are exact at every integer boundary, including partial charges',()=>{
  for(const maximum of [...Array.from({length:300},(_,i)=>i+1),999,9999]) {
    const state=pool(maximum);
    for(let current=0;current<=maximum;current++) {
      state.player.sheet.resources.mp=current;
      const slots=manaSlots(state);
      for(let count=1;count<=3;count++) {
        const cost=manaSlotMpCost(state,count);
        if(slots.current<count) {assert.ok(cost>current);continue;}
        assert.ok(cost>0 && cost<=current);
        state.player.sheet.resources.mp=current-cost;
        assert.equal(manaSlots(state).current,slots.current-count,`${maximum}/${current} minus ${count}`);
        state.player.sheet.resources.mp=current;
      }
      const gain=manaSlotMpGain(state);
      state.player.sheet.resources.mp=current+gain;
      assert.equal(manaSlots(state).current,Math.min(slots.maximum,slots.current+1));
      assert.ok(state.player.sheet.resources.mp<=maximum);
    }
  }
});

test('skill tiers use one to three slots and stacking discounts never removes more than one',()=>{
  const state=pool(175);
  assert.deepEqual([1,2,3,4,5].map(tier=>skillManaPrice(state,{tier}).manaSlots),[1,2,3,3,3]);
  assert.deepEqual([1,2,3,4,5].map(tier=>skillManaPrice(state,{tier,discount:99}).manaSlots),[1,1,2,2,2]);
  assert.equal(skillManaPrice(state,{tier:3,mode:'ability',discount:4}).manaSlots,3);
  assert.equal(skillManaPrice(state,{tier:3,cross:true,penalty:1}).manaSlots,3);
});

test('normal attacks are free, skills consume the displayed slots and pending rounds survive restore',()=>{
  let state=fighter();
  for(const id of ['melee','precision','arcane']) {
    const action=cityActions(state).find(row=>row.id===state.place+'-attack-'+id);
    assert.ok(action && !action.blocked);
    assert.equal(action.combatSkill,undefined);
    const played=take(structuredClone(state),action.id);
    assert.equal(playResource(played,'mp').current,175,id+' is free');
  }
  const skill=combatSkillProfiles(state).find(row=>row.skillId==='duelist-50'&&row.mode==='standard');
  const before=manaSlots(state).current;
  state=take(state,state.place+'-combat-skill-'+skill.skillId+'-standard');
  assert.equal(manaSlots(state).current,before-skill.manaSlots);
  assert.equal(state.tower.combatRules.encounters[40].manaSlots,1);
  const spent=playResource(state,'mp').current;
  assert.throws(()=>finishScene(state,'already-finished'));
  assert.equal(playResource(state,'mp').current,spent);
  const blocked=structuredClone(state);blocked.player.sheet.resources.mp=0;
  assert.ok(combatSkillProfiles(blocked).every(row=>!row.canUse));
  assert.ok(cityActions(blocked).filter(row=>row.id.includes('-attack-')).every(row=>!row.blocked));
});

test('defending restores one slot and field skills share slot prices with their notebook',()=>{
  let state=fighter();state.player.sheet.resources.mp=90;
  const before=manaSlots(state).current;
  state=take(state,state.place+'-combat-defend');
  assert.equal(manaSlots(state).current,before+1);
  state.place='tower0';state.tower.activeFloor=0;
  const view=getJobView(state),skill=view.skills.find(row=>row.id==='duelist-50');
  const start=manaSlots(state).current;
  const used=useJobSkill(state,skill.id);assert.ok(used.ok,used.reason);
  assert.equal(manaSlots(used.state).current,start-skill.manaSlots);
  assert.match(used.text,/마나 \d칸 소모/);
  const rested=restJobMana(used.state);assert.ok(rested.ok);
  assert.equal(manaSlots(rested.state).current,manaSlots(used.state).current+1);
  const html=renderJobNotebook(state,getJobView(state));
  assert.match(html,/마나 \d칸/);
  assert.match(html,/호흡 정비 \+1칸/);
});

test('an older first pending round and its ongoing encounter keep their original MP costs',()=>{
  let state=fighter();state.legacyManaSlots=true;
  const skill=combatSkillProfiles(state).find(row=>row.skillId==='duelist-50'&&row.mode==='standard');
  assert.equal(skill.manaSlots,undefined);
  const before=playResource(state,'mp').current;
  advanceScene(state,{kind:'discover',discovery:state.place+'-combat-skill-'+skill.skillId+'-standard',expectedTurn:state.turn},true);
  delete state.legacyManaSlots;
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);
  assert.equal(playResource(state,'mp').current,before-skill.mpCost);
  assert.equal(usesManaSlots(state),false);
  assert.equal(state.tower.combatRules.encounters[40].manaSlots,undefined);
  validateRecord(state);
});

test('tampered slot version or payment in a staged round is rejected',()=>{
  const state=fighter();
  advanceScene(state,{kind:'discover',discovery:state.place+'-combat-skill-duelist-50-standard',expectedTurn:state.turn},true);
  const changed=structuredClone(state.pendingReply.scene);
  changed.log.find(row=>row.combatHit).combatHit.exchange.manaSlots=2;
  assert.equal(validStagedCombat(state,changed),false);
  const overpaid=structuredClone(state.pendingReply.scene);
  overpaid.player.sheet.resources.mp--;
  assert.equal(validStagedCombat(state,overpaid),false);
});

test('roleplay ability defaults to one slot, explicit slot counts work and settled casts are not paid twice',()=>{
  const state=createGame({name:'해솔',ability:'염동력',sheet:{resources:{mp:175,maxMp:175}}});
  assert.equal(rpAbilityCost(state,'염동력을 쓴다.'),17);
  assert.equal(rpAbilityCost(state,'마나 3칸을 소모해 염동력을 사용한다.'),52);
  assert.equal(rpAbilityCost(state,'칼을 휘둘러 공격한다.'),null);
  const player={id:'slot-cast',turn:state.turn,sceneAction:'act',text:'염동력을 쓴다.'};
  applyRpResources(state,{player,gm:'해솔이 염동력을 써 돌을 띄웠다.'});
  assert.equal(manaSlots(state).current,9);
  assert.deepEqual(applyRpResources(state,{player}),[]);
  assert.equal(manaSlots(state).current,9);
  const unchanged=playResource(state,'mp').current;
  applyRpResources(state,{player:{...player,id:'failed-cast'},gm:'해솔의 염동력은 발동하지 않았다.'});
  assert.equal(playResource(state,'mp').current,unchanged);
});

test('slot meters and combat choices show full, partial and empty mana consistently',()=>{
  const state=fighter();state.player.sheet.resources.mp=90;
  const html=manaSlotMeter(state);
  assert.match(html,/마나 5\/10칸/);
  assert.match(html,/is-partial/);
  assert.equal((html.match(/class="mana-slot[ "]/g)||[]).length,10);
  const pad=expeditionActionPad(state,cityActions(state),'discover-city');
  assert.match(pad,/마나 [1-3]칸/);
  assert.match(pad,/마나 \+1칸/);
  const saved=JSON.stringify(state.player.sheet.resources);
  restoreRecord(structuredClone(state));
  assert.equal(JSON.stringify(state.player.sheet.resources),saved);
});

test('the healer guard card displays its actual one-slot cost',()=>{
  const state=fighter(['priest']);
  const guard=combatSkillProfiles(state).find(skill=>skill.skillId===HEALER_GUARD_ID);
  assert.equal(guard.manaSlots,1);
  const html=renderJobNotebook(state,getJobView(state));
  assert.match(html,/skill-guard-card[\s\S]*?마나 1칸/);
});

test('AI narration receives the exact slot budget and raw MP conversion for the current scene',()=>{
  const state=createGame({name:'해솔',ability:'염동력',sheet:{resources:{mp:175,maxMp:175}}});
  advanceScene(state,{kind:'act',text:'염동력을 써 돌을 띄운다.',expectedTurn:state.turn},true);
  const request=buildSceneRequest(state,state.pendingReply.id),scene=JSON.parse(request.prompt);
  assert.equal(scene.player.manaSlots.maximum,10);
  assert.deepEqual(scene.player.manaSlots.costs,{'1':17,'2':35,'3':52});
  assert.match(request.system,/기본|보통 1칸/);
  assert.match(request.system,/player\.manaSlots\.costs/);
  assert.doesNotMatch(request.system,/생략 시 MP 1/);
});
