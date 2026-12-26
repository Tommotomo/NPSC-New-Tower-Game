import {JOB_CATALOG} from './job-catalog.js';
import {companionEquippedCount} from './equipment.js';
import {basicWeaponItems,weaponStockById} from './weapon-stock-catalog.js';
export {spendJobPreparation} from './job-preparation.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {usesManaSlots,manaSlots,skillManaPrice,manaSlotMpGain} from './mana-slots.js';
import {advanceWorldClock,WORLD_MINUTES} from './world-clock.js';
import {expeditionEncounter, nearestScoutTrace, recordExpeditionEncounter} from './expedition.js';
import {matchSkillProfile,traitProfile} from './job-aptitude.js';
import {effectiveStat,initialStatGrowth,trainingMpDiscount,MAX_GROWTH_POINTS,unpaidVitalMilestones,validStatGrowth,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {BASE_LEVEL_XP,flatCurve,growingCurve,MAX_LEVEL,xpToNextLevel} from './level-xp.js';
import {curveFor,earnedXp,initialCareer,JOB_STAGE_LEVELS as levels,progression,sheetLevel,supportedLevel} from './character-progression.js';
import {clampCompanionHealth} from './party-health.js';
import {validNpcGrowth} from './npc-progression.js';
import {settleNpcActivities,validNpcActivities} from './npc-activities.js';
import {shareNpcExperience} from './npc-rewards.js';
import {travellingParty} from './party.js';
import {combatEngaged,combatSkillRemaining,encounterRules,usesLegacyCombatRules,usesRoundCombat} from './combat-rules.js';
import {activeVow,vowJobSlotCap} from './vow-data.js';
import {allLearnedSkills,careerJobs,careerRank,jobEntry,jobSkillsAt,jobSlotsFor,jobStageOf,MASTERY_STEPS,MAX_JOB_STAGE,MAX_JOBS,
  jobMastery,pioneerStage,stashActiveJob,validCareerJobs} from './career-jobs.js';
import {weaponStockItems} from './weapon-stock-catalog.js';
import {combatActionPrefix,combatSkillProfile} from './expedition-combat.js';
import {activeTrialSkill,canAutoPromoteJobStage,matchingJobQuestSkillStep,requiredJobQuestFor} from './job-quests.js';
export {getCharacterLevel,initialCareer} from './character-progression.js';

const byId = new Map(JOB_CATALOG.map(job=>[job.id,job]));
const arms = new Map(basicWeaponItems.map(item=>[item.name,item]));
export const JOB_WEAPONS = basicWeaponItems;
const masteryStep = 1000;

function currentWeapon(state, defaultWeapon) {
  const worn = state.field?.equipped;
  if (!worn || !Object.hasOwn(worn,'weapon')) return (state.items?.[defaultWeapon.id] || 0) > companionEquippedCount(state, defaultWeapon.id) ? defaultWeapon : null;
  const id = worn.weapon;
  if (!id) return null;
  return (state.items?.[id] > 0 && weaponStockById.get(id))
    || state.field.dynamicItems?.find(item=>item.id === id && item.quantity > 0) || null;
}

// Rebase only the cost of levels already reached. Unspent XP (including
// post-cap mastery XP), permanent receipts and allocated points stay intact.
export function upgradeLevelCurve(state) {
  if (state.career.xpCurve===growingCurve.version) return;
  const {level,offset}=progression(state,state.career);
  state.career={...state.career,xpCurve:growingCurve.version,xpOffset:offset+(growingCurve.xpAt(level)-flatCurve.xpAt(level))};
}

function historicalGrowth(state,{receipts,offset,level,curve}) {
  if (offset!==state.career.xpOffset) return 0;
  const changes=(state.log || []).filter(line=>line.role==='system' && line.rpUpdateOf && line.rpChange?.field==='level')
    .map(({rpChange})=>({before:supportedLevel(sheetLevel({level:rpChange.previous})),after:supportedLevel(sheetLevel({level:rpChange.value}))}))
    .filter(change=>change.after!==null);
  const xpLimit=Math.min(MAX_GROWTH_POINTS,Math.floor(receipts/BASE_LEVEL_XP));
  if (!changes.length) return Math.min(xpLimit,Math.max(0,level-curve.levelAt(offset)));
  // A recorded RP change fixes a new starting level. XP spent at the old cap
  // cannot become points when that change lowers the sheet level.
  const last=changes.at(-1);
  const xpAtLastEdit=curve.xpAt(last.after)-offset;
  if (xpAtLastEdit<0 || xpAtLastEdit>receipts) return 0;
  let confirmed=Math.max(0,level-last.after);
  for (let i=1;i<changes.length;i++) {
    confirmed+=Math.max(0,(changes[i].before ?? 0)-changes[i-1].after);
  }
  const first=changes[0];
  if (changes.length===1 && first.before!==null && first.before<MAX_LEVEL) {
    // Find the earliest starting level from which those receipts could pay for the climb.
    const minStartXp=curve.xpAt(first.before)-xpAtLastEdit;
    const earliestStart=minStartXp>0 ? curve.levelAt(minStartXp-1)+1 : 1;
    confirmed+=first.before-earliestStart;
  }
  return Math.min(xpLimit,confirmed);
}

function recordGrowth(state,progress,{announce=true,grantVitals=true}) {
  const {career}=state;
  const {receipts,offset,curve}=progress;
  if (!career.statGrowth) {
    // Historical XP and its offset distinguish a paid climb from a chosen starting level.
    // A newly reconciled manual level has no confirmed intervening climbs.
    career.statGrowth=initialStatGrowth(receipts,historicalGrowth(state,progress));
    return;
  }
  const growth=career.statGrowth;
  if (receipts<=growth.receiptXp) return;
  // Use the baseline in force while these receipts were earned. A sheet edit
  // rebases only future rewards. Old sheets first reconcile their recorded level.
  const previousOffset=career.syncedSheetLevel===undefined ? offset : career.xpOffset;
  const from=curve.levelAt(growth.receiptXp+previousOffset), to=curve.levelAt(receipts+previousOffset);
  const gain=Math.min(to-from,MAX_GROWTH_POINTS-growth.earned);
  growth.receiptXp=receipts;
  growth.earned+=gain;
  const milestones=grantVitals ? unpaidVitalMilestones(from,to,growth.vitalMilestones) : [];
  let vitals={};
  if (milestones.length) {
    growth.vitalMilestones=[...(growth.vitalMilestones ?? []),...milestones].sort((a,b)=>a-b);
    const defeatedInCombat=playResource(state,'hp').current===0 && state.log.some(row=>row.turn===state.turn && row.role==='system' &&
      (row.combatHit?.exchangeVersion>=4||row.combatTactic?.exchangeVersion>=4));
    vitals=growPlayResources(state,VITAL_GAIN_PER_MILESTONE*milestones.length);
    if(defeatedInCombat) changePlayResource(state,'hp',-playResource(state,'hp').current);
  }
  if (announce) appendGrowthReceipt(state,from,to,gain,vitals);
}

function appendGrowthReceipt(state,from,to,gain,vitals) {
  const increases=Object.entries(vitals);
  if (!gain && !increases.length) return;
  const index=state.log.findLastIndex(line=>line.turn===state.turn && line.role==='system');
  const entry=index>=0 ? {...state.log[index]} : {id:crypto.randomUUID(),place:state.place,turn:state.turn,role:'system'};
  const notice=['Lv.'+from+' → Lv.'+to];
  if (gain) {
    notice.push('능력치 포인트 +'+gain+'P');
    entry.statPointsGained=(entry.statPointsGained ?? 0)+gain;
  }
  if (increases.length) entry.vitalGrowth={...entry.vitalGrowth};
  for (const [key,amount] of increases) {
    entry.vitalGrowth[key]=(entry.vitalGrowth[key] ?? 0)+amount;
    const values=key==='hp'&&playResource(state,key).current===0 ? '최대만 · 전투 불능 유지' : playResource(state,key).maximum===null ? '현재' : '현재·최대';
    notice.push(key.toUpperCase()+' +'+amount+' ('+values+')');
  }
  entry.text=[entry.text,...notice].filter(Boolean).join(' · ');
  if (index>=0) state.log[index]=entry;
  else state.log.push(entry);
}

export function syncCharacterLevel(state,options={}) {
  if (!state.career) return;
  if (state.career.npcGrowth && options.settleActivities!==false) settleNpcActivities(state);
  const progress=progression(state,state.career);
  const {offset,level,entered}=progress;
  recordGrowth(state,progress,options);
  creditJobMastery(state.career,progress.receipts);
  state.career.xpOffset = offset;
  state.career.syncedSheetLevel = entered === null ? null : level;
  if (entered !== null && entered !== level) {
    state.player = {...state.player,sheet:{...state.player.sheet,level:String(level)}};
  }
  clampCompanionHealth(state);
}

// 받은 XP만큼 지금 직업의 숙련치가 오른다. 다른 배운 직업은 받지 않는다.
// 기준점은 영수증 XP(로그 + 보너스)라서 시트 레벨을 고쳐도 숙련치는 늘지 않는다.
function creditJobMastery(career,receipts) {
  if (!Array.isArray(career.jobs)) return;
  if (!Number.isSafeInteger(career.masteryBase) || receipts<career.masteryBase) {career.masteryBase=receipts;return;}
  const gain=receipts-career.masteryBase;
  if (!gain) return;
  career.masteryBase=receipts;
  const row=career.jobs.find(entry=>entry.jobId===career.jobId);
  if (row) row.mastery=Math.min(Number.MAX_SAFE_INTEGER,row.mastery+gain);
}

export function validStagedGrowth(state,scene) {
  if (!validStagedMastery(state.career,scene.career,scene.log)) return false;
  const curve=curveFor(state.career);
  if (scene.career && curve!==curveFor(scene.career)) return false;
  const before=state.career?.statGrowth, after=scene.career?.statGrowth;
  if (!before || !after) return true; // Older snapshots inherit the committed ledger on restore.
  if (after.receiptXp<before.receiptXp || after.earned<before.earned ||
      Object.keys(before.allocated).some(key=>before.allocated[key]!==after.allocated[key])) return false;
  const paid=before.vitalMilestones ?? [];
  const stagedPaid=after.vitalMilestones ?? [];
  if (!paid.every(level=>stagedPaid.includes(level))) return false;
  if (after.receiptXp===before.receiptXp) return after.earned===before.earned && stagedPaid.length===paid.length;
  const staged={...state,...scene,log:state.log.concat(scene.log)};
  const progress=progression(staged,scene.career);
  const offset=state.career.syncedSheetLevel===undefined ? progression(state,state.career).offset : state.career.xpOffset;
  const from=curve.levelAt(before.receiptXp+offset), to=curve.levelAt(after.receiptXp+offset);
  // Both ledgers can predate resource growth in a saved pending scene.
  if (before.vitalMilestones || after.vitalMilestones) {
    const added=unpaidVitalMilestones(from,to,paid);
    if (stagedPaid.length!==paid.length+added.length || !added.every(level=>stagedPaid.includes(level))) return false;
  }
  const gainedLevels=to-from;
  return after.receiptXp===progress.receipts && after.earned===Math.min(MAX_GROWTH_POINTS,before.earned+gainedLevels);
}

// 대기 중인 장면은 기본적으로 직업 목록을 바꾸지 못하지만, 전직·각성 시험 완결 영수증(jobQuest.promoted)이 있으면 단조 승급을 허용한다.
function validStagedMastery(before,after,sceneLog=[]) {
  if (!Array.isArray(before?.jobs) || !Array.isArray(after?.jobs)) return true;
  if (pioneerStage(before)!==pioneerStage(after)) return false;
  if ((after.masteryBase ?? 0)<(before.masteryBase ?? 0)) return false;
  const promoted = Array.isArray(sceneLog) && sceneLog.some(line=>line?.role==='system' && line.jobQuest?.promoted);
  if (!promoted) {
    if (before.jobId!==after.jobId || before.jobs.length!==after.jobs.length) return false;
    return before.jobs.every((row,i)=>{
      const next=after.jobs[i];
      return next?.jobId===row.jobId && next.mastery>=row.mastery && (row.jobId===before.jobId || next.stage===row.stage && next.branchId===row.branchId);
    });
  }
  if (after.jobs.length<before.jobs.length || after.jobs.length>before.jobs.length+1) return false;
  return before.jobs.every((row,i)=>{
    const next=after.jobs[i];
    return next?.jobId===row.jobId && next.mastery>=row.mastery && next.stage>=row.stage && next.stage<=row.stage+1;
  });
}

function acquired(job,branch,stage) {
  return job ? jobSkillsAt(job.id,branch?.id ?? null,stage) : [];
}

export function validCareer(state) {
  const c = state.career;
  if (c && ((Object.hasOwn(c,'npcGrowth') && !validNpcGrowth(c.npcGrowth)) || !validNpcActivities(state))) return false;
  if (!c || !Number.isInteger(c.stage) || c.stage<0 || c.stage>=levels.length ||
      (c.xpCurve!==undefined && c.xpCurve!==flatCurve.version && c.xpCurve!==growingCurve.version) ||
      (c.reserveMp !== undefined && (!Number.isSafeInteger(c.reserveMp) || c.reserveMp<0 || c.reserveMp>9999)) ||
      !Number.isSafeInteger(c.xpOffset) || !Number.isSafeInteger(c.bonusXp) || c.bonusXp<0 ||
      (Object.hasOwn(c,'statGrowth') && (!validStatGrowth(c.statGrowth) || !Array.isArray(state.log) ||
        c.statGrowth.receiptXp>earnedXp(state)+c.bonusXp)) ||
      (c.syncedSheetLevel != null && (!Number.isInteger(c.syncedSheetLevel) || c.syncedSheetLevel<1 || c.syncedSheetLevel>MAX_LEVEL)) ||
      !['main','side'].includes(c.weaponSlot) || !c.readyAt || typeof c.readyAt !== 'object' || Array.isArray(c.readyAt)) return false;
  const job = byId.get(c.jobId);
  const branch = job?.branches.find(b=>b.id===c.branchId);
  const stage = jobStageOf(c), pioneer = pioneerStage(c);
  if ((stage===0 ? c.jobId!==null : !job) || (stage<2 ? c.branchId!==null : !branch)) return false;
  // 셋째 각성은 저울문 뒤, 개척기 창안은 101층, 전승은 200층 정상 뒤.
  if (careerJobs(c).some(row=>row.stage>=MAX_JOB_STAGE) && !state.tower?.gate100Opened) return false;
  if ((pioneer>=1 && (!(state.tower?.highestFloor>=101) || !careerJobs(c).some(row=>row.stage>=MAX_JOB_STAGE))) ||
      (pioneer===2 && !state.tower.clearedFloors.includes(200))) return false;
  const known = new Map(allLearnedSkills(c).map(s=>[s.id,s]));
  if (!validCareerJobs(c,new Set(known.keys()))) return false;
  if (!Object.entries(c.readyAt).every(([id,t])=>known.has(id) && Number.isSafeInteger(t) && t>=0)) return false;
  if (c.prepared !== null && (!known.has(c.prepared?.id) || c.prepared.name!==known.get(c.prepared.id).name ||
      c.prepared.effect!==known.get(c.prepared.id).effect || !Number.isInteger(c.prepared.power) || c.prepared.power<1 || c.prepared.power>8)) return false;
  if (c.lastUse !== null && (!known.has(c.lastUse?.id) || !['standard','ability','trait'].includes(c.lastUse.mode) ||
      c.lastUse.name!==known.get(c.lastUse.id).name || !Number.isSafeInteger(c.lastUse.turn) || c.lastUse.turn<0 || c.lastUse.turn>state.turn)) return false;
  return pioneer>=1 ? known.has(c.masteredId) : c.masteredId===null;
}

function recordedTrait(value) {
  return typeof value==='string' && value.trim() && !/^(?:미정|미기록|비공개|미상|없음|불명|모름)$/.test(value.trim());
}
function affinities(player) {
  return {ability:Boolean(recordedTrait(player.ability) && !/비각성|미각성|각성.{0,7}(?:미정|불명|미확인)|이능\s*없/.test(player.ability)),
    trait:Boolean(recordedTrait(player.bio))};
}
// 지금 직업의 다음 단계(또는 개척기)를 막는 이유. 빈 문자열이면 고를 수 있다.
function unavailable(state,level,target,c,xp) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 주세요.';
  if (!target) return '전승을 마쳤습니다.';
  const stage=jobStageOf(c), pioneer=pioneerStage(c);
  if (stage===0) {
    if (level<target) return 'Lv.'+target+'에 열립니다.';
    const readyAny = JOB_CATALOG.some(job=>requiredJobQuestFor(state,{jobId:job.id,targetStage:1})?.claimed);
    return readyAny ? '' : '아래에서 기본직을 골라 스승의 입문 시험을 수락하고 롤플레이로 마쳐 주세요.';
  }
  if (level<target) return 'Lv.'+target+'에 열립니다.';
  if (stage<MAX_JOB_STAGE) {
    const need=MASTERY_STEPS[stage+1], have=jobMastery(c,c.jobId,xp);
    if (have<need) return '숙련치 '+have.toLocaleString('ko-KR')+' / '+need.toLocaleString('ko-KR')+' · 이 직업으로 XP를 더 모으면 열립니다.';
    if (stage===4 && !state.tower?.gate100Opened) return '100층 귀환의 저울문을 열어 귀환자의 인장을 획득하세요.';
    const req=requiredJobQuestFor(state,{jobId:c.jobId,branchId:c.branchId,targetStage:stage+1});
    if (req && !req.claimed) {
      return req.purpose+' 필요 · '+req.issuer+'의 「'+req.title+'」 ('+req.placeName+')';
    }
    return '';
  }
  if (pioneer===0 && !(state.tower?.highestFloor>=101)) return '성문 너머의 미답지를 한 층 이상 탐사하세요.';
  if (pioneer===1 && !state.tower?.clearedFloors.includes(200)) return '200층 정상 조우를 완료하고 개척기를 전승하세요.';
  return '';
}

// 직업 무기 판정만 가볍게 계산한다(전투 수치 계산에서 자주 부른다).
function jobArms(c) {
  const job=byId.get(c?.jobId);
  const branch=job?.branches.find(b=>b.id===c.branchId);
  const active=branch || job;
  return {weapon:active?.weapon || '단검',sidearm:active?.sidearm || '곤봉'};
}

export function jobWeaponSlot(state) {
  const c=state.career;
  if (!c) return null;
  const {weapon,sidearm}=jobArms(c);
  const primary=arms.get(weapon), secondary=arms.get(sidearm);
  const equipped=currentWeapon(state,c.weaponSlot==='main' ? primary : secondary);
  return equipped?.id===primary.id || equipped?.weaponType===primary.name ? 'main'
    : equipped?.id===secondary.id || equipped?.weaponType===secondary.name ? 'side' : null;
}

// 전투 중 무기를 바꾼 라운드에는 무기 효과(주무기 피해·보조 무기 할인)가 없다. 다음 라운드부터 붙는다.
export function weaponEffectSlot(state) {
  const slot=jobWeaponSlot(state);
  if (!slot || !combatEngaged(state) || !usesRoundCombat(state)) return slot;
  const record=encounterRules(state);
  return record && record.weaponSwapAt===record.round ? null : slot;
}

// 가방에 있는 그 무기 종류 가운데 여분이 있는 가장 좋은 것. 기본형보다 강화형·특수형을 먼저 든다.
function bestOwnedWeapon(state,typeName) {
  const current=state.field?.equipped?.weapon;
  const owned=[...weaponStockItems,...(state.field?.dynamicItems || [])]
    .filter(item=>{
      if (item.weaponType!==typeName) return false;
      const qty=state.field?.dynamicItems?.includes(item) ? item.quantity : (state.items?.[item.id] || 0);
      if (!(qty>0)) return false;
      return current===item.id || qty>companionEquippedCount(state,item.id);
    });
  return owned.sort((a,b)=>(b.price || 0)-(a.price || 0))[0] || null;
}

export function getJobView(state) {
  const c = state.career || initialCareer(state);
  const {xp:rawXp,level,curve} = progression(state,c);
  const withinLevel=rawXp-curve.xpAt(level);
  const job = byId.get(c.jobId) || null;
  const branch = job?.branches.find(b=>b.id===c.branchId) || null;
  const active = branch || job;
  const jobStage = jobStageOf(c), pioneer = pioneerStage(c);
  const title = jobStage>=3 ? branch.titles[Math.min(2,jobStage-3)] : active?.name || '견습';
  const weapon = active?.weapon || '단검', sidearm = active?.sidearm || '곤봉';
  const primary = arms.get(weapon), secondary = arms.get(sidearm);
  const equipped = currentWeapon(state,c.weaponSlot==='main' ? primary : secondary);
  const activeWeaponSlot = equipped?.id === primary.id || equipped?.weaponType === primary.name ? 'main'
    : equipped?.id === secondary.id || equipped?.weaponType === secondary.name ? 'side' : null;
  const effectSlot = activeWeaponSlot && weaponEffectSlot(state);
  const available = affinities(state.player);
  const traits = state.player.traits || traitProfile(state.player.bio);
  const mana = {...playResource(state,'mp'),...(usesManaSlots(state)?{slots:manaSlots(state)}:{})};
  const discipline=job?.training;
  const trained=trainingMpDiscount(state,discipline?.stat);
  const surplusXp=level===MAX_LEVEL ? withinLevel : 0;
  const masteryBonus=c.masteredId ? Math.min(2,Math.floor(surplusXp/masteryStep)) : 0;
  const skills = acquired(job,branch,jobStage).map(skill=>{
    const remaining = Math.max(0,(c.readyAt[skill.id] || 0)-state.turn);
    const combatRemaining=combatSkillRemaining(state,skill.id);
    const trialDemo = matchingJobQuestSkillStep(state,skill.id);
    let reason = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : combatRemaining ? combatRemaining+'공방의 전투 대기가 남았습니다.' : remaining ? remaining+'턴 뒤에 다시 쓸 수 있습니다.' : '';
    if (!reason && !equipped) reason='캐릭터 인포에서 무기를 장착해 주세요.';
    if (!reason && skill.effect==='recover' && !trialDemo) {
      const hp=playResource(state,'hp');
      if (hp.maximum===null) reason='최대 HP를 시트에 기록한 뒤 회복할 수 있습니다.';
      else if (hp.current>=hp.maximum) reason='이미 HP가 가득 찼습니다.';
    }
    const mastered=skill.id===c.masteredId;
    const baseCost=skill.mpCost || 0;
    const discount=trained+Number(effectSlot==='side');
    const slotPrice=skillManaPrice(state,{tier:skill.tier,discount});
    const abilityPrice=skillManaPrice(state,{tier:skill.tier,mode:'ability',discount});
    const cost=slotPrice?.mpCost ?? (baseCost ? Math.max(1,baseCost-discount) : 0);
    const abilityCost=abilityPrice?.mpCost ?? Math.max(1,baseCost+skill.power+1-discount);
    const baseCooldown=skill.kind==='각성기' ? levels.indexOf(skill.level) : 1;
    const cooldown=Math.max(0,baseCooldown-Number(effectSlot==='side' && skill.kind==='각성기'));
    return {...skill,canUse:!reason && mana.current>=cost,reason:reason || (mana.current<cost ? '마나가 부족합니다. 호흡 정비로 회복하세요.' : ''),
      mastered,cost,abilityCost,...(slotPrice?{manaSlots:slotPrice.manaSlots,abilityManaSlots:abilityPrice.manaSlots}:{}),cooldown,remaining,combatRemaining,effectivePower:skill.power+(mastered ? pioneer+masteryBonus : 0),
      ...(trialDemo ? {trialDemo:{questId:trialDemo.quest.id,questTitle:trialDemo.quest.title,stepIndex:trialDemo.stepIndex}} : {}),
      ...matchSkillProfile(skill,state.player,available,traits)};
  });
  const rawTrial = activeTrialSkill(state);
  const trialSkill = rawTrial ? (() => {
    const skill = rawTrial.skill;
    const trialJob = byId.get(rawTrial.jobId);
    const trialTrained = trainingMpDiscount(state,trialJob?.training?.stat);
    const baseCost = skill.mpCost || 0;
    const slotPrice=skillManaPrice(state,{tier:1,discount:trialTrained});
    const abilityPrice=skillManaPrice(state,{tier:1,mode:'ability',discount:trialTrained});
    const cost = slotPrice?.mpCost ?? (baseCost ? Math.max(1,baseCost-trialTrained) : 0);
    const abilityCost = abilityPrice?.mpCost ?? Math.max(1,baseCost+skill.power+1-trialTrained);
    let trialReason = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.'
      : !rawTrial.atPlace ? rawTrial.placeName+'에서 시연할 수 있습니다.' : '';
    if (!trialReason && mana.current<cost) trialReason = '마나가 부족합니다. 호흡 정비로 회복하세요.';
    return {
      ...rawTrial,
      ...skill,
      id:skill.id,
      kind:'입문 시연',
      level:15,
      trial:true,
      canUse:!trialReason,
      reason:trialReason,
      cost,
      abilityCost,
      ...(slotPrice?{manaSlots:slotPrice.manaSlots,abilityManaSlots:abilityPrice.manaSlots}:{}),
      cooldown:1,
      remaining:0,
      combatRemaining:0,
      effectivePower:skill.power,
      ...matchSkillProfile(skill,state.player,available,traits),
    };
  })() : null;
  // 지금 직업의 다음 단계. 셋째 각성까지 마친 직업이면 개척기(배운 모든 직업의 기술 중 하나)를 고른다.
  let options = [];
  const learned = allLearnedSkills(c);
  if (jobStage===0) options = JOB_CATALOG.map(o=>({...o,text:o.intro,exam:requiredJobQuestFor(state,{jobId:o.id,targetStage:1})}));
  else if (jobStage===1) options = job.branches.map(o=>({...o,text:o.action}));
  else if (jobStage<MAX_JOB_STAGE) {
    const i = jobStage-2;
    options = [{id:branch.awakenings[i].id,name:branch.titles[i],text:branch.awakenings[i].name+' · '+branch.awakenings[i].text,weapon:active.weapon,sidearm:active.sidearm}];
  } else if (pioneer===0) options = learned.map(s=>({id:s.id,name:s.name,text:'개척기로 창안 · 위력 +1'+(s.jobId!==c.jobId ? ' · '+byId.get(s.jobId).name+' 기술' : ''),weapon:active.weapon,sidearm:active.sidearm}));
  else if (pioneer===1) options = [{id:c.masteredId,name:learned.find(s=>s.id===c.masteredId)?.name || '',text:'개척기 전승 · 위력 추가 +1',weapon:active.weapon,sidearm:active.sidearm}];
  const rank = careerRank(c);
  const nextLevel = jobStage<MAX_JOB_STAGE ? levels[jobStage+1] : levels[MAX_JOB_STAGE+1+pioneer] || null;
  const reason = unavailable(state,level,nextLevel,c,rawXp);
  const masteryNow = jobMastery(c,c.jobId,rawXp);
  const masteryNext = jobStage>=1 && jobStage<MAX_JOB_STAGE ? MASTERY_STEPS[jobStage+1] : null;
  const requiredExam = jobStage>=1 && jobStage<MAX_JOB_STAGE
    ? requiredJobQuestFor(state,{jobId:c.jobId,branchId:c.branchId,targetStage:jobStage+1}) : null;
  return {level,xp:level===MAX_LEVEL ? 0 : withinLevel,nextXp:xpToNextLevel(level),totalXp:growingCurve.xpAt(level)+withinLevel,surplusXp,masteryBonus,masteryStep,
    mana,traits,training:discipline,stage:rank,jobStage,pioneer,job,branch,title,weapon,sidearm,
    equippedWeapon:equipped?.name || null,activeWeaponSlot,weaponEffectSlot:effectSlot,weaponSlot:c.weaponSlot,
    ownedWeaponSlots:{main:state.items?.[primary.id]>0 || Boolean(bestOwnedWeapon(state,primary.name)),side:state.items?.[secondary.id]>0 || Boolean(bestOwnedWeapon(state,secondary.name))},
    canClaimWeapons:jobStage===0 && !Object.hasOwn(state.items || {},primary.id) && !Object.hasOwn(state.items || {},secondary.id),
    skills,trialSkill,options,nextLevel,canAdvance:!reason,reason,masteryNow,masteryNext,requiredExam,
    roster:jobRoster(state,c,level,rawXp),
    affinities:available,lastUse:c.lastUse,prepared:c.prepared};
}

// 직업 수첩의 배운 직업 줄. 칸 4개를 모두 돌려주고 잠긴 칸에는 열리는 레벨을 적는다.
function jobRoster(state,c,level,xp) {
  const rows=careerJobs(c);
  const slots=jobSlotsFor(c,level);
  const vowCap=vowJobSlotCap(c);
  const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : combatEngaged(state) && !usesLegacyCombatRules(state) ? '교전 중에는 직업을 바꿀 수 없습니다.' : '';
  const learned=rows.map((row,index)=>{
    const job=byId.get(row.jobId), branch=job.branches.find(b=>b.id===row.branchId) || null;
    const mastery=jobMastery(c,row.jobId,xp);
    const next=row.stage<MAX_JOB_STAGE ? MASTERY_STEPS[row.stage+1] : null;
    const exam=row.stage<MAX_JOB_STAGE ? requiredJobQuestFor(state,{jobId:row.jobId,branchId:row.branchId,targetStage:row.stage+1}) : null;
    const gateOk=row.stage!==4 || Boolean(state.tower?.gate100Opened);
    const readyLevel=row.stage<MAX_JOB_STAGE && level>=levels[row.stage+1] && mastery>=next && gateOk && (!exam || exam.claimed);
    return {jobId:row.jobId,branchId:row.branchId,name:job.name,branchName:branch?.name || '',stage:row.stage,
      title:row.stage>=3 ? branch.titles[Math.min(2,row.stage-3)] : (branch || job).name,
      mastery,next,ready:readyLevel,exam,active:row.jobId===c.jobId,primary:index===0,
      canSwitch:row.jobId!==c.jobId && !blocked,reason:row.jobId===c.jobId ? '' : blocked};
  });
  const learnable=JOB_CATALOG.filter(job=>!rows.some(row=>row.jobId===job.id)).map(job=>({id:job.id,name:job.name,text:job.intro,
    weapon:job.weapon,sidearm:job.sidearm,training:job.training,skill:job.skill,branches:job.branches,
    exam:requiredJobQuestFor(state,{jobId:job.id,targetStage:1})}));
  const openSlots=Math.max(0,slots-rows.length);
  return {learned,slots,maxSlots:MAX_JOBS,openSlots,learnable,...(vowCap!=null ? {vowCap,vowName:activeVow(c).name} : {}),
    canLearn:openSlots>0 && rows.length>0 && !blocked,learnReason:blocked,
    nextSlotLevel:[15,50,100,150].find(at=>at>level) ?? null};
}

function receipt(state,text,extra={}) {
  state.log.push({id:crypto.randomUUID(),place:state.place,turn:state.turn,role:'system',text,...extra});
  syncCharacterLevel(state);
  return {ok:true,state,text:state.log.at(-1).text};
}
const rejected = (state,reason) => ({ok:false,state,reason});

export function restJobMana(state) {
  if(combatEngaged(state)&&!usesLegacyCombatRules(state)) return rejected(state,'교전 중에는 방어 태세로 MP를 회복하거나 먼저 철수해 주세요.');
  const pool=playResource(state,'mp');
  if (state.pendingReply || pool.maximum===null || pool.current>=pool.maximum) return rejected(state,'최대 MP를 기록하고 마나가 부족할 때 호흡을 정비할 수 있습니다.');
  const next=structuredClone(state),slots=usesManaSlots(state),gain=changePlayResource(next,'mp',slots?manaSlotMpGain(state):4);
  next.turn++;
  advanceWorldClock(next,WORLD_MINUTES.rest);
  next.field.revision++;
  return receipt(next,'호흡 정비 · '+(slots?'마나 1칸 회복':(pool.sheet ? 'MP' : '원정 마나')+' +'+gain),{jobRest:true});
}

function grantJobWeapons(next,option) {
  for (const name of [option.weapon,option.sidearm]) {
    const key = arms.get(name).id;
    next.items[key] = Math.max(1 + companionEquippedCount(next, key), next.items[key] || 0);
  }
}

// 그 직업이 마지막으로 든 무기(주무기·보조 무기)를 가방에서 꺼내 든다. 없으면 지금 무기를 그대로 둔다.
function equipForJob(next) {
  const c=next.career, {weapon,sidearm}=jobArms(c);
  const typeName=c.weaponSlot==='side' ? sidearm : weapon;
  const item=bestOwnedWeapon(next,typeName);
  if (item) (next.field.equipped ??= {}).weapon=item.id;
}

function blockedJobChange(state) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 주세요.';
  // 예전 규칙(v3)으로 시작한 교전은 예전처럼 막지 않는다.
  if (combatEngaged(state) && !usesLegacyCombatRules(state)) return '교전 중에는 직업을 바꿀 수 없습니다. 먼저 철수하거나 조우를 마쳐 주세요.';
  return '';
}

// 새 직업을 배운다. 첫 직업은 Lv.15, 둘째·셋째·넷째는 Lv.50·100·150에 칸이 열린다.
// 기본직 1편 입문 시험을 완료해야 배울 수 있다.
export function learnJob(state,id,{fromQuest=false}={}) {
  const blocked=fromQuest ? '' : blockedJobChange(state);
  if (blocked) return rejected(state,blocked);
  const job=byId.get(id);
  if (!job) return rejected(state,'배울 직업을 확인해 주세요.');
  const c0=state.career || initialCareer(state);
  const {level,xp}=progression(state,c0);
  const rows=careerJobs(c0);
  if (rows.some(row=>row.jobId===id)) return rejected(state,'이미 배운 직업입니다.');
  if (rows.length>=jobSlotsFor(c0,level)) {
    const at=[15,50,100,150][rows.length];
    if (vowJobSlotCap(c0)!=null && rows.length>=vowJobSlotCap(c0)) return rejected(state,activeVow(c0).name+'을 맺어 직업을 더 배울 수 없습니다.');
    return rejected(state,at ? 'Lv.'+at+'에 다음 직업 칸이 열립니다.' : '직업은 넷까지 배울 수 있습니다.');
  }
  const req=requiredJobQuestFor(state,{jobId:id,targetStage:1});
  if (!fromQuest && req && !req.claimed) {
    return rejected(state,req.purpose+' 필요 · '+req.issuer+'의 「'+req.title+'」을(를) '+req.placeName+'에서 마쳐 주세요.');
  }
  const next=structuredClone(state);
  const c=next.career ??= initialCareer(next);
  if (!Array.isArray(c.jobs)) c.jobs=[];
  stashActiveJob(c);
  const first=!c.jobs.length;
  const loadout=Array.isArray(c.combatLoadout) ? [job.skill.id] : null;
  c.jobs.push({jobId:id,branchId:null,stage:1,mastery:first ? Math.max(0,xp-growingCurve.xpAt(15)) : 0,weaponSlot:'main',loadout});
  c.jobId=id;c.branchId=null;c.stage=1;c.weaponSlot='main';
  if (loadout) c.combatLoadout=[...loadout];
  if (!Number.isSafeInteger(c.masteryBase)) c.masteryBase=progression(next,c).receipts;
  grantJobWeapons(next,job);
  (next.field.equipped ??= {}).weapon=arms.get(job.weapon).id;
  next.field.revision++;
  const result=getJobView(next);
  const note=first ? '전직 · '+result.title+' · 주무기 '+result.weapon+' / 교체 무기 '+result.sidearm+' · 습득 '+result.skills.at(-1).name
    : '새 직업 · '+job.name+' · 주무기 '+result.weapon+' / 교체 무기 '+result.sidearm+' · 습득 '+result.skills.at(-1).name+' · 직업 '+c.jobs.length+'/'+MAX_JOBS;
  return receipt(next,note,{jobStage:1,...(first ? {} : {jobLearn:id})});
}

// 전직·각성 시험 완결 직후 호출(장면 턴 안에서 state를 직접 갱신한다).
// 1편 완료 → 즉시 기본직 전직 확정, 2편 완료 → 전문직 자격 해금(갈래 자유 선택),
// 3·4·5편 완료 → 레벨·숙련치·(5편 100층) 충족 시 즉시 각성 확정, 미달 시 자격 해금 안내.
export function promoteAfterJobQuest(state,quest) {
  if (!quest || !state?.career) return {promoted:false};
  const c=state.career;
  const job=byId.get(quest.job);
  if (!job) return {promoted:false};
  if (quest.part===1) {
    if (!canAutoPromoteJobStage(state,quest.job,null,1)) return {promoted:false};
    const {xp}=progression(state,c);
    if (!Array.isArray(c.jobs)) c.jobs=[];
    stashActiveJob(c);
    const first=!c.jobs.length;
    const loadout=Array.isArray(c.combatLoadout) ? [job.skill.id] : null;
    c.jobs.push({jobId:quest.job,branchId:null,stage:1,mastery:first ? Math.max(0,xp-growingCurve.xpAt(15)) : 0,weaponSlot:'main',loadout});
    c.jobId=quest.job;c.branchId=null;c.stage=1;c.weaponSlot='main';
    if (loadout) c.combatLoadout=[...loadout];
    if (!Number.isSafeInteger(c.masteryBase)) c.masteryBase=progression(state,c).receipts;
    grantJobWeapons(state,job);
    (state.field.equipped ??= {}).weapon=arms.get(job.weapon).id;
    const text=(first ? '전직 확정 · ' : '새 직업 확정 · ')+job.name+' · 주무기 '+job.weapon+' / 교체 무기 '+job.sidearm+' · 습득 '+job.skill.name;
    return {promoted:true,kind:'base',jobId:quest.job,stage:1,title:job.name,text,first};
  }
  if (quest.part===2) {
    return {promoted:false,unlocked:'branch',text:'전문직 전직 자격 해금 · 직업 수첩에서 원하는 전문직 갈래를 선택할 수 있다.'};
  }
  if (quest.part>=3 && quest.part<=5) {
    const targetStage=quest.part;
    const branch=job.branches.find(b=>b.id===quest.branch);
    if (!branch) return {promoted:false};
    if (!canAutoPromoteJobStage(state,quest.job,quest.branch,targetStage)) {
      const label=targetStage===5 ? '최종 각성' : (targetStage-2)+'차 각성';
      return {promoted:false,unlocked:'awakening',text:label+' 시험 통과 · Lv.'+levels[targetStage]+' 및 숙련치 도달 시 직업 수첩에서 각성할 수 있다.'};
    }
    if (!Array.isArray(c.jobs)) stashActiveJob(c);
    const row=c.jobs.find(entry=>entry.jobId===quest.job);
    if (row) row.stage=targetStage;
    if (c.jobId===quest.job) c.stage=targetStage;
    stashActiveJob(c);
    const title=branch.titles[targetStage-3];
    const skill=branch.awakenings[targetStage-3];
    const text='각성 확정 · '+title+' · 각성기 「'+skill.name+'」 습득';
    return {promoted:true,kind:'awakening',jobId:quest.job,branchId:quest.branch,stage:targetStage,title,skillName:skill.name,text};
  }
  return {promoted:false};
}

// 배운 직업으로 바꾼다. 턴과 게임 시간은 쓰지 않는다. 기술 대기 시간·MP·장비 능력치는 그대로다.
export function switchJob(state,id) {
  const blocked=blockedJobChange(state);
  if (blocked) return rejected(state,blocked);
  const c0=state.career;
  if (!c0 || c0.jobId===id) return rejected(state,'바꿀 직업을 골라 주세요.');
  const target=careerJobs(c0).find(row=>row.jobId===id);
  if (!target) return rejected(state,'아직 배우지 않은 직업입니다.');
  const next=structuredClone(state);
  const c=next.career;
  const from=getJobView(state).title;
  stashActiveJob(c);
  c.jobId=target.jobId;c.branchId=target.branchId;c.stage=target.stage;c.weaponSlot=target.weaponSlot;
  if (Array.isArray(c.combatLoadout)) {
    const known=new Set(learnedCombatSkillIds(c));
    c.combatLoadout=(target.loadout || [byId.get(id).skill.id]).filter(skill=>known.has(skill));
  }
  equipForJob(next);
  next.field.revision++;
  const to=getJobView(next);
  return receipt(next,'직업 전환 · '+from+' → '+to.title+(to.equippedWeapon ? ' · '+to.equippedWeapon : ''),{jobSwitch:{from:state.career.jobId,to:id}});
}

function learnedCombatSkillIds(c) {
  return allLearnedSkills(c).map(skill=>skill.id);
}

export function advanceJob(state,id) {
  if(combatEngaged(state)&&!usesLegacyCombatRules(state)) return rejected(state,'교전을 마친 뒤 전직해 주세요.');
  if (!(jobStageOf(state.career || {})>=1)) return learnJob(state,id);
  const view = getJobView(state);
  if (!view.canAdvance) return rejected(state,view.reason);
  const option = view.options.find(o=>o.id===id);
  if (!option) return rejected(state,'현재 계보에서 선택할 전직 또는 기술을 확인해 주세요.');
  const next = structuredClone(state);
  const c = next.career;
  const jobStep = jobStageOf(c)<MAX_JOB_STAGE;
  if (jobStep) {
    c.stage++;
    if (c.stage===2) {
      c.branchId=id;
      c.weaponSlot='main';
      (next.field.equipped ??= {}).weapon = arms.get(option.weapon).id;
      grantJobWeapons(next,option);
    }
  } else {
    c.pioneer=pioneerStage(c)+1;
    if (c.pioneer===1) c.masteredId=id;
  }
  if (Array.isArray(c.jobs)) stashActiveJob(c);
  next.field.revision++;
  const result = getJobView(next);
  const rank = careerRank(c);
  const note = rank<=2 ? '전직 · '+result.title+' · 주무기 '+result.weapon+' / 교체 무기 '+result.sidearm+' · 습득 '+result.skills.at(-1).name
    : rank<=5 ? '각성 · '+result.title+' · 각성기 「'+result.skills.at(-1).name+'」 습득'
      : (rank===6 ? '개척기 창안' : '개척기 전승')+' · '+option.name;
  return receipt(next,note,{jobStage:rank});
}

export function equipJobWeapon(state,slot) {
  if(combatEngaged(state)&&!usesLegacyCombatRules(state)) return swapCombatWeapon(state);
  const view=getJobView(state);
  if (state.pendingReply || !['main','side'].includes(slot) || view.activeWeaponSlot === slot) return rejected(state,'지금 교체할 수 있는 무기를 선택해 주세요.');
  const next = structuredClone(state);
  const typeName = slot === 'main' ? view.weapon : view.sidearm;
  if (view.canClaimWeapons) {
    for (const name of [view.weapon,view.sidearm]) {
      const key = arms.get(name).id;
      next.items[key] = Math.max(1 + companionEquippedCount(next, key), next.items[key] || 0);
    }
  }
  const item = bestOwnedWeapon(next,typeName);
  if (!item) return rejected(state,'가방에 해당 무기가 없습니다.');
  next.career.weaponSlot=slot;
  (next.field.equipped ??= {}).weapon = item.id;
  next.field.revision++;
  return receipt(next,'직업 무기 장착 · '+getJobView(next).equippedWeapon,{jobEquipment:true});
}

// 라운드 전투에서 이번 라운드에 이미 무기를 바꿨는가(같은 라운드 재교체 금지).
export function weaponSwapUsed(state) {
  if (!combatEngaged(state) || !usesRoundCombat(state)) return false;
  const record=encounterRules(state);
  return Boolean(record) && record.weaponSwapAt===record.round;
}

// 라운드 전투 중 지금 직업의 주무기↔보조 무기 교체. 라운드당 한 번, 행동 칸을 쓰지 않는다.
// 바꾼 라운드에는 무기 효과가 없고 다음 라운드부터 붙는다(weaponEffectSlot).
export function swapCombatWeapon(state) {
  if (state.pendingReply) return rejected(state,'진행 중인 장면을 먼저 마쳐 주세요.');
  if (!combatEngaged(state) || !usesRoundCombat(state)) return rejected(state,'전투 중 무기 교체는 라운드 전투에서만 할 수 있습니다.');
  if (weaponSwapUsed(state)) return rejected(state,'이번 라운드에는 이미 무기를 바꿨습니다.');
  const view=getJobView(state);
  const slot=view.activeWeaponSlot==='main' ? 'side' : 'main';
  const typeName=slot==='main' ? view.weapon : view.sidearm;
  const item=bestOwnedWeapon(state,typeName);
  if (!item) return rejected(state,'가방에 '+typeName+'이(가) 없습니다.');
  const next=structuredClone(state);
  next.career.weaponSlot=slot;
  (next.field.equipped ??= {}).weapon=item.id;
  const rules=encounterRules(next);
  rules.weaponSwapAt=rules.round;
  next.field.revision++;
  return receipt(next,'무기 교체 · '+item.name+' ('+(slot==='main' ? '주무기' : '보조 무기')+') · 다음 라운드부터 무기 효과',{jobEquipment:true,weaponSwap:{floor:state.tower.activeFloor,round:rules.round+1,slot}});
}

export function useJobSkill(state,id,mode='standard',{executeTrial=false}={}) {
  if(combatEngaged(state)&&!usesLegacyCombatRules(state)) {
    const skill=combatSkillProfile(state,id,mode);
    if(!skill.canUse) return rejected(state,skill.blocked);
    return {ok:true,state,combatCommand:{kind:'discover',discovery:combatActionPrefix(state)+'-combat-skill-'+id+'-'+mode,expectedTurn:state.turn}};
  }
  const view = getJobView(state);
  const trialMatch = matchingJobQuestSkillStep(state,id);
  const skill = view.skills.find(s=>s.id===id) || (view.trialSkill?.skillId===id ? view.trialSkill : null);
  if (!skill || !skill.canUse) return rejected(state,skill?.reason || '먼저 이 기술을 배워야 합니다.');
  if (!['standard','ability','trait'].includes(mode) || mode==='ability' && !skill.canAbility || mode==='trait' && !skill.canTrait) {
    return rejected(state,'시트에 기록한 이능 또는 형질과 맞는 운용을 선택해 주세요.');
  }
  const cost=mode==='ability' ? skill.abilityCost : skill.cost;
  if (view.mana.current<cost) return rejected(state,(skill.manaSlots!=null?'마나 '+(mode==='ability'?skill.abilityManaSlots:skill.manaSlots)+'칸':'MP '+cost)+'이 필요합니다. 호흡 정비로 회복하세요.');
  // 활성 전직·각성 시험의 기술 시연 단계는 장면 턴(discover)으로 이어져 스승 앞 시연 롤플레이를 펼친다.
  if (trialMatch && !executeTrial) {
    return {
      ok:true,
      state,
      sceneCommand:{
        kind:'discover',
        discovery:'job-skill-trial:'+trialMatch.quest.id+':'+trialMatch.stepIndex+':'+id+':'+mode,
        expectedTurn:state.turn,
      },
    };
  }
  const next = structuredClone(state);
  if (cost) changePlayResource(next,'mp',-cost);
  const power = skill.effectivePower + Number(mode==='ability');
  const encounter = expeditionEncounter(next);
  let effect = '', event = {};
  if (trialMatch) {
    effect = trialMatch.isTrial ? '입문 시험 수습 시연' : '전직 시험 기술 시연';
  } else if ((skill.effect==='insight' && encounter?.observeFloor!=null) ||
      (skill.effect==='focus' && encounter?.completeFloor>0)) {
    const prepared = recordExpeditionEncounter(next,encounter);
    const weaponPractice=view.activeWeaponSlot==='main' ? 5 : 0;
    const practice = 5*power+weaponPractice;
    next.career.bonusXp+=practice;
    shareNpcExperience(next,{id:'skill-expedition:'+encounter.id,xp:practice,kind:'bonus',reason:skill.name+' 공동 조우 해결 추가 경험'});
    effect = [encounter.receipt,'직업 기술로 해결 · 경험치 +'+practice+(weaponPractice ? ' (주무기 숙련 +5 포함)' : ''),prepared].filter(Boolean).join(' · ');
    event = {cityEvent:encounter.id,people:[],npcParticipants:[...travellingParty(next)],...(encounter.rewards ? {towerRewards:encounter.rewards.map(i=>({id:i.id,name:i.name,quantity:1}))} : {})};
    if (skill.effect==='insight' && next.career.jobId==='scout') {
      const trace=nearestScoutTrace(next);
      if (trace) {
        event.mapMarker=trace.floor;
        effect+=' · 정찰 표식 · '+trace.floor+'층 '+trace.dungeonName+' 곁에 미해결 샛길 흔적이 있다.';
      }
    }
    if (skill.effect==='insight' && next.career.jobId==='mechanic') {
      const wear=next.tower.npcTrail?.wear || {};
      const gear=Object.values(next.field.equipped || {}).filter(id=>id && wear[id]>0).sort((a,b)=>wear[b]-wear[a])[0];
      if (gear) {
        wear[gear]--;
        event.repairedGear=gear;
        effect+=' · 현장 정비 · 장착 장비 마모 1단계 수리';
      }
    }
  } else if (skill.effect==='recover') {
    const gain = changePlayResource(next,'hp',power*6);
    if (gain) effect='HP +'+gain;
  }
  if (!effect) {
    next.career.prepared={id,name:skill.name,power,effect:skill.effect};
    effect='다음 문지방 판정 +'+power+' 또는 다음 현장 발견에 경험치 +'+(5*power);
    if (skill.effect==='guard') effect+=' · 적용 시 HP 최대 '+(2*power)+' 회복';
    if (skill.effect==='rally') effect+=' · 적용 시 MP 최대 '+(2*power)+' 회복';
  }
  next.turn++;
  next.field.revision++;
  // 1편 수습 시연은 아직 영구 습득 전 기술이므로 readyAt·lastUse에 쓰지 않아 validCareer와 정합을 유지한다.
  if (!trialMatch?.isTrial) {
    next.career.readyAt[id]=next.turn+Math.max(0,skill.cooldown-Number(mode==='trait'));
    next.career.lastUse={id,name:skill.name,turn:next.turn,mode};
  }
  advanceWorldClock(next,WORLD_MINUTES.skill);
  const variant = mode==='ability' ? '이능 응용 · '+skill.ability : mode==='trait' ? '형질 응용 · '+skill.trait : '기본 운용';
  const gearName = trialMatch?.isTrial ? '스승의 수습 장비' : view.equippedWeapon;
  return receipt(next,'「'+skill.name+'」 · '+gearName+' · '+variant+(cost ? skill.manaSlots!=null?' · 마나 '+(mode==='ability'?skill.abilityManaSlots:skill.manaSlots)+'칸 소모':' · '+(view.mana.sheet?'MP':'원정 마나')+' −'+cost : '')+'\n'+skill.text+'\n'+effect,
    {jobSkill:id,jobMode:mode,...event});
}

// city-exploration.js의 job-skill-trial 장면 턴 안에서 기술 시연 비용·쿨다운·효과를 state에 직접 적용한다.
export function applyJobSkillTrial(state,{skillId,mode='standard',isTrial=false}) {
  const view = getJobView(state);
  const skill = view.skills.find(s=>s.id===skillId) || (view.trialSkill?.skillId===skillId ? view.trialSkill : null);
  if (!skill || !skill.canUse) throw Error(skill?.reason || '지금 이 기술을 시연할 수 없어.');
  if (!['standard','ability','trait'].includes(mode) || mode==='ability' && !skill.canAbility || mode==='trait' && !skill.canTrait) {
    throw Error('시트에 기록한 이능 또는 형질과 맞는 운용을 선택해 줘.');
  }
  const cost = mode==='ability' ? skill.abilityCost : skill.cost;
  if (view.mana.current<cost) throw Error((skill.manaSlots!=null?'마나 '+(mode==='ability'?skill.abilityManaSlots:skill.manaSlots)+'칸':'MP '+cost)+'이 필요해. 호흡 정비로 회복해 줘.');
  if (cost) changePlayResource(state,'mp',-cost);
  const nextTurn = state.turn + 1;
  if (!isTrial) {
    state.career.readyAt[skillId]=nextTurn+Math.max(0,skill.cooldown-Number(mode==='trait'));
    state.career.lastUse={id:skillId,name:skill.name,turn:nextTurn,mode};
  }
  const variant = mode==='ability' ? '이능 응용 · '+skill.ability : mode==='trait' ? '형질 응용 · '+skill.trait : '기본 운용';
  const gearName = isTrial ? '스승의 수습 장비' : (view.equippedWeapon || view.weapon);
  return {
    skill,
    cost,
    variant,
    gearName,
    summary:'「'+skill.name+'」 시연 · '+gearName+' · '+variant+(cost ? skill.manaSlots!=null?' · 마나 '+(mode==='ability'?skill.abilityManaSlots:skill.manaSlots)+'칸 소모':' · '+(view.mana.sheet?'MP':'원정 마나')+' −'+cost : ''),
  };
}
