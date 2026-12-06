import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {getJobView,swapCombatWeapon,switchJob,syncCharacterLevel,useJobSkill,weaponEffectSlot} from '../dist/game/job-system.js';
import {advanceJob,learnJob} from './helpers/job-trials.mjs';
import {growingCurve} from '../dist/game/level-xp.js';
import {careerJobs,jobSlotsAt,MASTERY_STEPS,migrateCareerJobs} from '../dist/game/career-jobs.js';
import {combatEngaged,learnedCombatSkills,setCombatLoadout,validCombatRules} from '../dist/game/combat-rules.js';
import {combatDamageProfile,combatSkillProfile} from '../dist/game/expedition-combat.js';
import {jobQuestUnlock as unlock,jobRecordShelf} from '../dist/game/job-quests.js';
import {JOB_QUESTS} from '../dist/game/job-quest-data.js';

// 레벨을 XP 영수증으로 올린다(시트 레벨을 직접 고치지 않는다).
function gainXp(state,xp) {
  state.career.bonusXp+=xp;
  syncCharacterLevel(state);
  return state;
}
function atLevel(level,extra={}) {
  const state=createGame({name:'여러 길',sheet:{level:'1',stats:{STR:12,DEX:12,INT:12,VIT:12,WIS:12,LUK:12},resources:{hp:60,maxHp:60,mp:30,maxMp:30}},...extra});
  return gainXp(state,growingCurve.xpAt(level)-getJobView(state).totalXp);
}
const ok=result=>{assert.ok(result.ok,result.reason);return result.state;};

test('직업 칸은 Lv.15·50·100·150에 하나씩 열리고 같은 직업은 두 번 배우지 않는다',()=>{
  assert.deepEqual([1,14,15,49,50,99,100,149,150,200].map(jobSlotsAt),[0,0,1,1,2,2,3,3,4,4]);
  let s=atLevel(49);
  s=ok(learnJob(s,'swordsman'));
  assert.equal(learnJob(s,'priest').reason,'Lv.50에 다음 직업 칸이 열립니다.');
  s=gainXp(s,growingCurve.xpAt(50)-getJobView(s).totalXp);
  assert.equal(learnJob(s,'swordsman').reason,'이미 배운 직업입니다.');
  s=ok(learnJob(s,'priest'));
  assert.equal(s.career.jobId,'priest');
  assert.deepEqual(careerJobs(s.career).map(row=>[row.jobId,row.stage]),[['swordsman',1],['priest',1]]);
  assert.match(s.log.at(-1).text,/새 직업 · 사제 · .* · 직업 2\/4/);
  assert.equal(getJobView(s).roster.openSlots,0);
  validateRecord(s);
  assert.deepEqual(restoreRecord(structuredClone(s)).career.jobs,s.career.jobs);
});

test('첫 직업은 레벨을 따라 전직하고, 나중 직업은 그 직업으로 받은 XP(숙련치)가 차야 열린다',()=>{
  let s=ok(learnJob(atLevel(50),'swordsman'));
  // 본직은 Lv.30 조건과 스승의 2편 시험만 마치면 바로 전직할 수 있다.
  s.field.quests['jq.swordsman.2']='claimed';
  assert.ok(getJobView(s).canAdvance,getJobView(s).reason);
  s=ok(advanceJob(s,'spellblade'));
  s=ok(learnJob(s,'priest'));
  // 1편 입문 시험에서 받은 몫은 새 직업의 첫 숙련치가 된다.
  const priestStart=careerJobs(s.career).find(row=>row.jobId==='priest').mastery;
  let view=getJobView(s);
  assert.equal(view.canAdvance,false);
  assert.match(view.reason,new RegExp('숙련치 '+priestStart.toLocaleString('ko-KR')+' / 4,650'));
  // 사제로 XP를 받으면 사제만 자란다.
  s=gainXp(s,3000);
  assert.equal(careerJobs(s.career).find(row=>row.jobId==='priest').mastery,priestStart+3000);
  const swordBefore=careerJobs(s.career).find(row=>row.jobId==='swordsman').mastery;
  s=ok(switchJob(s,'swordsman'));
  s=gainXp(s,2000);
  assert.equal(careerJobs(s.career).find(row=>row.jobId==='priest').mastery,priestStart+3000,'쉬는 직업은 숙련치를 받지 않는다');
  assert.equal(careerJobs(s.career).find(row=>row.jobId==='swordsman').mastery,swordBefore+2000);
  s=ok(switchJob(s,'priest'));
  s=gainXp(s,MASTERY_STEPS[2]-3000-priestStart);
  view=getJobView(s);
  assert.match(view.reason,/전문직 전직 시험 필요 · 해원결/);
  s.field.quests['jq.priest.2']='claimed';
  view=getJobView(s);
  assert.ok(view.canAdvance,view.reason);
  s=ok(advanceJob(s,'healer'));
  assert.deepEqual(careerJobs(s.career).map(row=>[row.jobId,row.branchId,row.stage]),[['swordsman','spellblade',2],['priest','healer',2]]);
  validateRecord(s);
});

test('직업 전환은 턴·시간·MP를 쓰지 않고 기술 대기와 직업별 전투 준비를 그대로 기억한다',()=>{
  let s=ok(learnJob(atLevel(50),'knight'));
  s=ok(learnJob(s,'priest'));
  s=ok(switchJob(s,'knight'));
  const used=ok(useJobSkill(s,'knight-15'));
  const before={turn:used.turn,minutes:used.clock.elapsedMinutes,mp:used.player.sheet.resources.mp,ready:used.career.readyAt['knight-15']};
  let t=ok(switchJob(used,'priest'));
  assert.deepEqual({turn:t.turn,minutes:t.clock.elapsedMinutes,mp:t.player.sheet.resources.mp,ready:t.career.readyAt['knight-15']},before);
  assert.deepEqual(t.career.combatLoadout,['priest-15']);
  assert.equal(getJobView(t).equippedWeapon,'지팡이');
  t=ok(setCombatLoadout(t,['priest-15','knight-15']));
  t=ok(switchJob(t,'knight'));
  assert.deepEqual(t.career.combatLoadout,['knight-15']);
  assert.equal(getJobView(t).equippedWeapon,'한손검');
  t=ok(switchJob(t,'priest'));
  assert.deepEqual(t.career.combatLoadout,['priest-15','knight-15'],'직업마다 준비를 기억한다');
  assert.equal(useJobSkill(t,'knight-15').ok,false,'다른 직업의 현장 기술은 그 직업일 때만 쓴다');
  assert.match(t.log.at(-1).text,/직업 전환 · 기사 → 사제/);
  validateRecord(t);
});

test('곁기술은 준비 3칸 중 1칸까지, MP는 1 더 든다',()=>{
  let s=ok(learnJob(atLevel(50),'swordsman'));
  s=ok(advanceJob(s,'spellblade'));
  s=ok(learnJob(s,'priest'));
  const cross=learnedCombatSkills(s).filter(row=>row.cross).map(row=>row.id);
  assert.deepEqual(cross.sort(),['spellblade-30','swordsman-15']);
  assert.equal(setCombatLoadout(s,['priest-15','swordsman-15','spellblade-30']).reason,'다른 직업의 기술(곁기술)은 1칸까지만 준비할 수 있습니다.');
  s=ok(setCombatLoadout(s,['priest-15','spellblade-30']));
  assert.ok(validCombatRules(s));
  const own=combatSkillProfile(s,'spellblade-30');
  const sword=ok(switchJob(s,'swordsman'));
  const native=combatSkillProfile(sword,'spellblade-30');
  assert.equal(own.baseMpCost,native.baseMpCost+1);
});

test('라운드 전투에서 주무기는 직접 공격 피해 +10%, 바꾼 라운드에는 무기 효과가 없다',async()=>{
  let s=ok(learnJob(atLevel(60),'swordsman'));
  const floors=Array.from({length:31},(_,n)=>n);
  s.place='tower30';
  s.visited.push(...floors.map(n=>'tower'+n));
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:30,highestFloor:30,exploredFloors:floors,clearedFloors:floors.slice(0,-1),observedFloors:floors.slice(1),hornObserved:true});
  validateRecord(s);
  const main=combatDamageProfile(s).find(row=>row.id==='melee');
  assert.ok(main.weaponBonus>=1);
  const side=ok(advanceJob(s,'spellblade')); // 전직하면 주무기를 다시 든다
  assert.equal(weaponEffectSlot(side),'main');
  // 첫 라운드를 치러 교전에 들어간다.
  advanceScene(s,{kind:'discover',discovery:'tower30-attack-melee',expectedTurn:s.turn},true);
  s=restoreRecord(structuredClone(s));finishScene(s,s.pendingReply.id);
  assert.ok(combatEngaged(s));
  assert.equal(switchJob(s,'swordsman').ok,false);
  const {expeditionActionPad}=await import('../dist/ui/expedition-action-pad.js');
  const {cityActions}=await import('../dist/game/city-exploration.js');
  assert.match(expeditionActionPad(s,cityActions(s),'discover-city'),/data-act="job-equip" data-id="side"[^>]*>단검\(으\)로 교체/);
  const swapped=ok(swapCombatWeapon(s));
  // 화면이 다시 그려져도(직업 버튼 일괄 갱신) 풀리지 않도록 잠금 표시를 단다.
  assert.match(expeditionActionPad(swapped,cityActions(swapped),'discover-city'),/무기 효과 다음 라운드부터[\s\S]*data-job-locked disabled/);
  assert.equal(getJobView(swapped).activeWeaponSlot,'side');
  assert.equal(weaponEffectSlot(swapped),null,'바꾼 라운드에는 무기 효과가 없다');
  assert.equal(combatDamageProfile(swapped).find(row=>row.id==='melee').weaponBonus,0);
  assert.equal(swapCombatWeapon(swapped).reason,'이번 라운드에는 이미 무기를 바꿨습니다.');
  assert.ok(validCombatRules(swapped));
  validateRecord(swapped);
  // 저장 후 다시 불러와도 같은 라운드 재교체는 막힌다.
  const reloaded=restoreRecord(structuredClone(swapped));
  assert.equal(swapCombatWeapon(reloaded).reason,'이번 라운드에는 이미 무기를 바꿨습니다.');
  const {renderJobNotebook}=await import('../dist/ui/job-notebook.js');
  assert.match(renderJobNotebook(reloaded,getJobView(reloaded)),/class="weapon-stance-btn[^"]*"[^>]*data-act="job-equip"[^>]*data-job-locked disabled/);
  // 다음 라운드가 되면 보조 무기 효과가 붙는다.
  const next=structuredClone(swapped);
  next.tower.combatRules.encounters[30].round++;
  assert.equal(weaponEffectSlot(next),'side');
});

test('예전 기록은 지금 직업을 첫 칸으로, 개척기 단계를 따로 옮긴다',()=>{
  const legacy={stage:7,jobId:'knight',branchId:'paladin',weaponSlot:'side',masteredId:'paladin-30',combatLoadout:['paladin-30']};
  migrateCareerJobs(legacy,{xp:growingCurve.xpAt(200)});
  assert.deepEqual([legacy.stage,legacy.pioneer],[5,2]);
  assert.deepEqual(legacy.jobs,[{jobId:'knight',branchId:'paladin',stage:5,mastery:growingCurve.xpAt(200)-growingCurve.xpAt(15),weaponSlot:'side',loadout:['paladin-30']}]);
  const fresh={stage:0,jobId:null,branchId:null,weaponSlot:'main',masteredId:null};
  migrateCareerJobs(fresh);
  assert.deepEqual([fresh.jobs,fresh.pioneer],[[],0]);
  // 저장 기록 전체: 직업 목록이 없는 기록을 불러와도 같은 직업으로 열린다.
  let s=ok(learnJob(atLevel(40),'scout'));
  s=ok(advanceJob(s,'tracker'));
  delete s.career.jobs;delete s.career.pioneer;delete s.career.masteryBase;
  const restored=restoreRecord(structuredClone(s));
  assert.deepEqual(careerJobs(restored.career).map(row=>[row.jobId,row.branchId,row.stage]),[['scout','tracker',2]]);
  assert.equal(getJobView(restored).title,'추적자');
});

test('직업 이야기는 배운 직업마다 열리고, 진열장과 장면 요청은 배운 직업을 모두 안다',()=>{
  let s=ok(learnJob(atLevel(50),'swordsman'));
  s=ok(learnJob(s,'archer'));
  const first=quest=>JOB_QUESTS.find(row=>row.job===quest && row.part===1);
  assert.ok(unlock(s,first('swordsman')).open,'쉬는 직업의 1편도 열린다');
  assert.ok(unlock(s,first('archer')).open);
  assert.equal(unlock(s,first('priest')).open,false);
  const shelf=jobRecordShelf(s);
  assert.ok(shelf.slots.some(slot=>slot.jobId==='swordsman') && shelf.slots.some(slot=>slot.jobId==='archer'));
  assert.match(shelf.mentor,/사현서 · 윤가람/);
  advanceScene(s,{kind:'act',text:'활을 점검한다.',expectedTurn:s.turn},true);
  const prompt=buildSceneRequest(s,s.pendingReply.id).prompt;
  assert.ok(prompt.includes('검사 · 궁수(지금)'),'배운 직업 한 줄');
});

test('직업 수첩은 배운 직업 줄·빈 칸·잠긴 칸, 새 직업 배우기, 곁기술을 보여 주고 버튼으로 바로 처리한다',async()=>{
  const {renderJobNotebook,applyNotebookJobAction}=await import('../dist/ui/job-notebook.js');
  let s=ok(learnJob(atLevel(50),'swordsman'));
  let view=getJobView(s);
  let html=renderJobNotebook(s,view);
  assert.match(html,/JOBS · 배운 직업<\/span><span>1 \/ 4/);
  assert.equal((html.match(/job-roster-cell is-open/g) || []).length,1);
  assert.equal((html.match(/job-roster-cell is-locked/g) || []).length,2);
  // 새 직업은 스승의 입문 시험(1편)부터 받는다. 시험을 마치면 그 자리가 「배우기」 버튼으로 바뀐다.
  assert.match(html,/data-command="accept" data-id="jq\.priest\.1"[^>]*>사제 입문 시험 수락/);
  assert.doesNotMatch(html,/data-act="job-learn" data-id="priest"/);
  s.field.quests['jq.priest.1']='claimed';
  html=renderJobNotebook(s,getJobView(s));
  assert.match(html,/data-act="job-learn" data-id="priest"/);
  s=applyNotebookJobAction(s,{act:'job-learn',id:'priest',turn:String(s.turn),jobStage:String(view.stage)}).state;
  view=getJobView(s);
  html=renderJobNotebook(s,view);
  assert.match(html,/data-act="job-switch" data-id="swordsman"/);
  assert.match(html,/곁기술 · 다른 직업의 기술/);
  assert.match(html,/숙련치 [\d,]+ \/ 4,650/);
  s=applyNotebookJobAction(s,{act:'job-switch',id:'swordsman',turn:String(s.turn),jobStage:String(view.stage)}).state;
  assert.equal(s.career.jobId,'swordsman');
});
