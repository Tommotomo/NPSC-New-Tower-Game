// 전직·각성 롤플레이 시험 진행. 원고는 job-quest-data.js에 있다. 기획: JOB-QUEST-RP-PLAN.md
// 진행 상황은 따로 저장하지 않고 일지 영수증에서 다시 읽는다.
//   수락·취소·(구 세이브)정산  fieldAction 'accept' / 'cancel' / 'claim'
//   비-기술 단계              장면 롤플레이(AI questUpdates 또는 비AI 장면 선언) → line.jobQuest:{id, step, choice?, settled?, promoted?}
//   기술 시연 단계            직업 수첩 useJobSkill → 장면 턴(job-skill-trial) → line.jobSkill + place (또는 line.jobQuest)
import {placeById} from './data.js';
import {formatMoney} from './currency.js';
import {JOB_CATALOG} from './job-catalog.js';
import {JOB_STAGE_LEVELS, progression} from './character-progression.js';
import {careerJobs, jobMastery, jobSlotsFor, MASTERY_STEPS} from './career-jobs.js';
import {activeVow, vowJobSlotCap} from './vow-data.js';
import {metMagoHere} from './tower-npc.js';
import {
  JOB_MENTORS, JOB_QUESTS, JOB_QUEST_MINUTES, JOB_QUEST_REWARDS, jobKeepsakeFor, jobQuestById,
} from './job-quest-data.js';

export {JOB_QUESTS, JOB_QUEST_MINUTES, jobQuestById};

const jobs = new Map(JOB_CATALOG.map(job=>[job.id,job]));
const branchOf = (jobId,branchId) => jobs.get(jobId)?.branches.find(branch=>branch.id===branchId) || null;
export const jobPlaceName = id => id==='mago' ? '마고의 수레(탑 갈림길 또는 0층 문턱도시)' : placeById[id]?.name || id;
const PART_LEVEL = Object.freeze({1:15, 2:25, 3:45, 4:70, 5:95});
const PART_PURPOSE = Object.freeze({
  1:'기본직 입문 시험',
  2:'전문직 전직 시험',
  3:'1차 각성 시험',
  4:'2차 각성 시련',
  5:'최종 각성 시련',
});

export const isJobQuestId = id => typeof id==='string' && jobQuestById.has(id);
export const jobQuestPurpose = part => PART_PURPOSE[part] || '전직 시험';
export const isJobQuestClaimed = (state, id) => state?.field?.quests?.[id] === 'claimed';

function careerLevel(state) {
  if (!state?.career) return 1;
  try { return progression(state,state.career).level; } catch { return 1; }
}

export function jobQuestSkill(quest, step) {
  if (!step?.skill) return null;
  const job = jobs.get(quest.job);
  const branch = quest.branch ? branchOf(quest.job,quest.branch) : null;
  let skill = null;
  if (step.skill==='base') skill = job?.skill || null;
  else if (step.skill==='branch') skill = branch?.skill || null;
  else if (step.skill==='awaken1') skill = branch?.awakenings?.[0] || null;
  else if (step.skill==='awaken2') skill = branch?.awakenings?.[1] || null;
  return skill ? {id:skill.id, name:skill.name, kind:step.skill, raw:skill} : null;
}

// 38층에 아직 가 보지 않았으면 fallback 장소에서 진행한다.
export function jobStepPlace(state, step) {
  if (step?.fallback && !((state.tower?.highestFloor || 0) >= 38)) return step.fallback;
  return step?.place;
}
export function atJobStepPlace(state, step) {
  const place = jobStepPlace(state,step);
  if (!place) return false;
  if (place==='mago') return metMagoHere(state) || state.place==='tower0';
  return state.place===place;
}
function receiptAtStepPlace(line, step) {
  if (step.place==='mago') return /^tower\d+$/.test(line.place || '');
  return line.place===step.place || Boolean(step.fallback && line.place===step.fallback);
}

export function jobQuestMentor(quest) {
  return JOB_MENTORS[quest.job] || null;
}
function affinityTarget(quest) {
  const mentor = jobQuestMentor(quest);
  return mentor?.affinity ? mentor.name : null;
}

// 배운 직업의 칸. 지금 쓰지 않는 직업도 그 직업의 단계·갈래로 판단한다.
export function learnedJob(state, jobId) {
  return state?.career ? careerJobs(state.career).find(row=>row.jobId===jobId && row.stage>=1) || null : null;
}

// 아직 배우지 않은 기본직의 1편 입문 시험 중 현재 진행 중인 것(동시 최대 1건).
export function activeApprenticeQuest(state) {
  const quests = state?.field?.quests || {};
  for (const quest of JOB_QUESTS) {
    if (quest.part===1 && quests[quest.id]==='active' && !learnedJob(state, quest.job)) return quest;
  }
  return null;
}

// 일지를 따라가며 이번 수락 이후 몇 단계를 마쳤는지, 무엇을 골랐는지 센다.
export function jobQuestProgress(state, quest) {
  const log = Array.isArray(state?.log) ? state.log : [];
  let start = -1;
  for (let i=log.length-1; i>=0; i--) {
    const line = log[i];
    if (line?.role==='system' && ((line.fieldId===quest.id && line.fieldAction==='accept') ||
        (line.questEvent?.questId===quest.id && line.questEvent.action==='accept'))) {
      start = i; break;
    }
  }
  const choices = [];
  const stepNotes = [];
  let done = 0;
  if (start<0) return {done, choices, stepNotes};
  for (let i=start+1; i<log.length && done<quest.steps.length; i++) {
    const line = log[i];
    if (line?.role!=='system') continue;
    if ((line.fieldId===quest.id && line.fieldAction==='cancel') ||
        (line.questEvent?.questId===quest.id && line.questEvent.action==='cancel')) {
      return {done:0, choices:[], stepNotes:[]};
    }
    const step = quest.steps[done];
    const skill = jobQuestSkill(quest,step);
    const matchedJobStep = line.jobQuest?.id===quest.id && line.jobQuest.step===done;
    if (skill) {
      if (matchedJobStep || (line.jobSkill===skill.id && receiptAtStepPlace(line,step))) {
        stepNotes.push('「'+skill.name+'」 시연 완료');
        done++;
      }
    } else if (matchedJobStep) {
      if (line.jobQuest.choice) choices.push(line.jobQuest.choice);
      const picked = step.choose ? step.options?.find(o=>o.branch===line.jobQuest.choice)
        : step.choices ? step.choices.find(c=>c.key===line.jobQuest.choice) : null;
      stepNotes.push(picked?.result || step.result || step.action || '');
      done++;
    }
  }
  return {done, choices, stepNotes};
}

// 전직/각성 단계에 필요한 필수 시험 조회(1~5단계).
export function requiredJobQuestFor(state, {jobId, branchId = null, targetStage}) {
  if (!jobId || !Number.isInteger(targetStage) || targetStage<1 || targetStage>5) return null;
  const questId = targetStage<=2 ? 'jq.'+jobId+'.'+targetStage
    : branchId ? 'jq.'+branchId+'.'+targetStage : null;
  const quest = questId ? jobQuestById.get(questId) : null;
  if (!quest) return null;
  const status = state?.field?.quests?.[quest.id] || null;
  const unlock = jobQuestUnlock(state, quest);
  const step0Place = jobStepPlace(state, quest.steps[0]);
  return {
    quest,
    id:quest.id,
    title:quest.title,
    part:quest.part,
    purpose:jobQuestPurpose(quest.part),
    issuer:quest.issuer,
    mentor:jobQuestMentor(quest)?.name || quest.issuer,
    place:step0Place,
    placeName:jobPlaceName(step0Place),
    claimed:status==='claimed',
    active:status==='active',
    open:unlock.open,
    reason:unlock.reason,
  };
}

// 1편: 빈 직업 칸이 열리면(Lv.15/50/100/150) 미습득 기본직 입문 시험으로 열린다(동시 1건).
//      구 세이브에서 이미 배운 직업의 1편은 기념품·이야기 체험용으로 계속 열려 있다.
// 2편: 해당 직업 습득(stage>=1) + Lv.25+ (구 세이브는 1편 미완료여도 구제).
// 3편: 해당 갈래 전직(stage>=2) + Lv.45+ (구 세이브는 2편 미완료여도 구제).
// 4편: 해당 갈래 1차 각성(stage>=3) + Lv.70+ (구 세이브는 3편 미완료여도 구제).
// 5편: 해당 갈래 2차 각성(stage>=4) + Lv.95+ + 100층 저울문 개방.
export function jobQuestUnlock(state, quest) {
  const career = learnedJob(state, quest.job);
  const level = careerLevel(state);
  const rows = state?.career ? careerJobs(state.career) : [];
  if (quest.part===1) {
    if (career) return {open:true, reason:'', legacyReplay:true};
    const slots = jobSlotsFor(state?.career,level);
    if (rows.length >= slots) {
      if (vowJobSlotCap(state?.career)!=null && rows.length>=vowJobSlotCap(state.career)) return {open:false, reason:activeVow(state.career).name+'을 맺어 직업을 더 배울 수 없다.'};
      const nextAt = [15,50,100,150].find(at=>at>level);
      return {open:false, reason:nextAt ? 'Lv.'+nextAt+'에 직업 칸이 열리면 입문 시험을 받을 수 있다.' : '직업은 최대 4개까지 배울 수 있다.'};
    }
    const ongoing = activeApprenticeQuest(state);
    if (ongoing && ongoing.id!==quest.id) {
      return {open:false, reason:'진행 중인 입문 시험 「'+ongoing.title+'」을(를) 마치거나 중단한 뒤 지원할 수 있다.'};
    }
    return {open:true, reason:''};
  }
  if (!career) return {open:false, reason:jobs.get(quest.job)?.name+'(으)로 전직하면 열린다.'};
  if (quest.part===2) {
    if (level < PART_LEVEL[2]) return {open:false, reason:'Lv.'+PART_LEVEL[2]+'에 열린다.'};
    return {open:true, reason:''};
  }
  if (quest.part===3) {
    if (career.branchId!==quest.branch || !(career.stage>=2)) {
      return {open:false, reason:(branchOf(quest.job,quest.branch)?.name || '그 갈래')+'(으)로 전직하면 열린다.'};
    }
    if (level < PART_LEVEL[3]) return {open:false, reason:'Lv.'+PART_LEVEL[3]+'에 열린다.'};
    return {open:true, reason:''};
  }
  if (quest.part===4) {
    if (career.branchId!==quest.branch || !(career.stage>=3)) {
      return {open:false, reason:(branchOf(quest.job,quest.branch)?.name || '그 갈래')+' 1차 각성 뒤에 열린다.'};
    }
    if (level < PART_LEVEL[4]) return {open:false, reason:'Lv.'+PART_LEVEL[4]+'에 열린다.'};
    return {open:true, reason:''};
  }
  if (quest.part===5) {
    if (career.branchId!==quest.branch || !(career.stage>=4)) {
      return {open:false, reason:(branchOf(quest.job,quest.branch)?.name || '그 갈래')+' 2차 각성 뒤에 열린다.'};
    }
    if (!state?.tower?.gate100Opened) return {open:false, reason:'100층 귀환의 저울문을 열어 귀환자의 인장을 얻으면 열린다.'};
    if (level < PART_LEVEL[5]) return {open:false, reason:'Lv.'+PART_LEVEL[5]+'에 열린다.'};
    return {open:true, reason:''};
  }
  return {open:false, reason:'지금은 열 수 없는 직업 시험이다.'};
}

// 1편 입문 시험 진행 중 현재 단계가 'base' 기술 시연일 때 임시로 열리는 수습 기술.
export function activeTrialSkill(state) {
  const quest = activeApprenticeQuest(state);
  if (!quest) return null;
  const {done} = jobQuestProgress(state, quest);
  const step = quest.steps[done];
  if (!step || step.skill!=='base') return null;
  const skill = jobQuestSkill(quest, step);
  if (!skill) return null;
  const job = jobs.get(quest.job);
  const place = jobStepPlace(state, step);
  return {
    quest,
    questId:quest.id,
    questTitle:quest.title,
    stepIndex:done,
    step,
    jobId:quest.job,
    jobName:job?.name || '',
    mentor:quest.issuer,
    skill:skill.raw,
    skillId:skill.id,
    skillName:skill.name,
    place,
    placeName:jobPlaceName(place),
    atPlace:atJobStepPlace(state, step),
    isLastStep:done===quest.steps.length-1,
  };
}

// 현재 장소에서 활성 직업 시험(1~5편)의 대기 중인 기술 시연 단계와 skillId가 일치하는지 찾는다.
export function matchingJobQuestSkillStep(state, skillId) {
  if (!skillId || !state?.field?.quests) return null;
  for (const quest of JOB_QUESTS) {
    if (state.field.quests[quest.id]!=='active') continue;
    const {done} = jobQuestProgress(state, quest);
    const step = quest.steps[done];
    const skill = step && jobQuestSkill(quest, step);
    if (!skill || skill.id!==skillId) continue;
    if (!atJobStepPlace(state, step)) continue;
    return {
      quest,
      stepIndex:done,
      step,
      skill,
      isTrial:quest.part===1 && !learnedJob(state, quest.job),
      isLastStep:done===quest.steps.length-1,
      place:jobStepPlace(state, step),
      placeName:jobPlaceName(jobStepPlace(state, step)),
    };
  }
  return null;
}

export function jobQuestRewardLabel(quest) {
  const reward = JOB_QUEST_REWARDS[quest.part];
  const target = affinityTarget(quest);
  const keepsake = jobKeepsakeFor(quest.id);
  const unlockTag = quest.part===1 ? (jobs.get(quest.job)?.name || '')+' 전직'
    : quest.part===2 ? '전문직 자격'
    : quest.part===3 ? '1차 각성'
    : quest.part===4 ? '2차 각성'
    : quest.part===5 ? '최종 각성' : '';
  return [unlockTag, formatMoney(reward.coins), keepsake && keepsake.name+' ×1', target && target+' 신뢰 +'+reward.affinity, reward.xp+' XP']
    .filter(Boolean).join(' · ');
}

function stepLabel(state, quest, step) {
  const skill = jobQuestSkill(quest,step);
  const where = jobPlaceName(jobStepPlace(state,step));
  if (skill) return '「'+skill.name+'」 시연 · '+where;
  if (step.choose) return '방식 고르기(롤플레이) · '+where;
  if (step.choices) return '각오·결말 고르기(롤플레이) · '+where;
  return step.action+' · '+where;
}

// 퀘스트 목록에 넣을 보기. 열리지 않은 이야기는 null.
// boardOnly=true이면 임무 창(게시판)에 미수락 1편 14개가 한꺼번에 쏟아지지 않게
// 미습득 1편은 해당 스승의 시작 장소에서만 보여 준다(직업 수첩에서는 언제든 지원 가능).
export function jobQuestView(state, quest, {boardOnly = false} = {}) {
  const current = state.field?.quests?.[quest.id];
  const unlock = jobQuestUnlock(state,quest);
  if (!current && !unlock.open) return null;
  if (boardOnly && !current && quest.part===1 && !learnedJob(state, quest.job) && !atJobStepPlace(state, quest.steps[0])) {
    return null;
  }
  const {done, choices} = current==='active' ? jobQuestProgress(state,quest) : {done:current==='claimed' ? quest.steps.length : 0, choices:[]};
  const total = quest.steps.length;
  const status = current==='claimed' ? 'claimed' : !current ? 'offered' : done>=total ? 'ready' : 'active';
  const step = status==='active' ? quest.steps[done] : null;
  const skill = step && jobQuestSkill(quest,step);
  // 수락 후 내용 진행은 무조건 롤플레이(장면) + 기술 시연(직업 수첩)으로만 한다. 의뢰 창 job-step 버튼은 두지 않는다.
  const action = status==='offered' ? 'accept' : status==='ready' ? 'claim' : null;
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const stepPlace = step ? jobStepPlace(state,step) : jobStepPlace(state, quest.steps[0]);
  const here = step ? atJobStepPlace(state,step) : atJobStepPlace(state, quest.steps[0]);
  const walkingJob = learnedJob(state, quest.job);
  const walking = walkingJob?.stage>=2 ? walkingJob.branchId : null;
  const options = step?.choose ? step.options.map(option=>({role:option.branch, label:option.label,
      branch:(branchOf(quest.job,option.branch)?.name || '')+(option.branch===walking ? ' · 이미 걷는 길' : '')}))
      .sort((a,b)=>Number(b.role===walking)-Number(a.role===walking))
    : step?.choices ? step.choices.map(choice=>({role:choice.key, label:choice.label})) : null;
  const reward = JOB_QUEST_REWARDS[quest.part];
  const job = jobs.get(quest.job);
  const branch = quest.branch ? branchOf(quest.job,quest.branch) : null;
  const steps = quest.steps.map((entry,index)=>({label:stepLabel(state,quest,entry), done:index<done}));
  const nextStep = step ? stepLabel(state,quest,step) : status==='ready' ? '보상 받기' : '목표 달성';
  const mentor = jobQuestMentor(quest);
  const isTrialSkill = Boolean(skill && quest.part===1 && !walkingJob);
  const rpHint = status!=='active' ? ''
    : skill ? (isTrialSkill
      ? '직업 수첩의 「입문 시연 · '+skill.name+'」 기술을 '+jobPlaceName(stepPlace)+'에서 시연하면 장면으로 이어진다.'
      : '직업 수첩에서 「'+skill.name+'」 기술을 '+jobPlaceName(stepPlace)+'에서 시연하면 장면으로 이어진다.')
    : here ? '지금 이곳 장면에서 '+quest.issuer+'과(와) 직접 롤플레이로 진행해 줘.'
    : jobPlaceName(stepPlace)+'(으)로 이동해 '+quest.issuer+'과(와) 롤플레이로 진행해 줘.';
  return {
    id:quest.id, name:quest.title, description:quest.offer, objective:quest.objective, status, action, steps,
    canCancel:current==='active', icon:null, dynamic:false, issuer:quest.issuer,
    job:true, jobId:quest.job, jobName:job?.name || '', branchId:quest.branch || null, branchName:branch?.name || '',
    part:quest.part, purpose:jobQuestPurpose(quest.part), mentor:mentor?.name || quest.issuer, chosen:choices,
    rpGuided:status==='active', atStepPlace:here, isTrialSkill,
    ...(action==='claim' ? {settlesQuest:true} : {}),
    ...(options ? {options} : {}),
    ...(skill ? {skillHint:rpHint, currentStepSkill:skill} : {}),
    ...(rpHint ? {rpHint} : {}),
    cancelBlocked:current==='active' && pending ? pending : '',
    rewardAmount:reward.coins, rewardItem:jobKeepsakeFor(quest.id)?.name, rewardXp:reward.xp,
    affinityTarget:affinityTarget(quest), affinityPoints:reward.affinity,
    rewardLabel:jobQuestRewardLabel(quest),
    origin:jobStepPlace(state, quest.steps[0]), returnTo:stepPlace, location:quest.issuer+' · '+jobPlaceName(stepPlace),
    completedSteps:done, totalSteps:total, nextStep,
    progress:status==='claimed' ? '완료' : done+' / '+total+' · '+nextStep,
    completeText:quest.complete,
    blocked:pending,
  };
}

export function jobQuestViews(state, options = {}) {
  return JOB_QUESTS.map(quest=>jobQuestView(state,quest,options)).filter(Boolean);
}

// 직업 수첩에 보일 스승의 시험 로드맵: 지금 직업(또는 입문 진행 중 직업)의 1~5편.
export function jobStoryShelf(state) {
  const career = state.career?.jobId ? learnedJob(state, state.career.jobId) : null;
  const apprentice = !career ? activeApprenticeQuest(state) : null;
  const jobId = career?.jobId || apprentice?.job;
  if (!jobId) return null;
  const mentor = JOB_MENTORS[jobId];
  // 갈래를 고르기 전에는 갈래마다 3편까지만 보여 주고, 고른 뒤에는 그 갈래의 3·4·5편을 잇는다.
  const own = JOB_QUESTS.filter(quest=>quest.job===jobId && (quest.part<3 || (career?.branchId ? quest.branch===career.branchId : quest.part===3)));
  const rows = own.map(quest=>{
    const view = jobQuestView(state,quest);
    const unlock = jobQuestUnlock(state,quest);
    const branch = quest.branch ? branchOf(quest.job,quest.branch) : null;
    return {
      id:quest.id, part:quest.part, purpose:jobQuestPurpose(quest.part), title:quest.title,
      branchName:branch?.name || '', issuer:quest.issuer,
      status:view?.status || 'locked', progress:view?.progress || unlock.reason,
      place:jobPlaceName(jobStepPlace(state, quest.steps[0])),
      canAccept:view?.status==='offered' && !state.pendingReply,
      rpHint:view?.rpHint || '',
    };
  });
  return {jobId, mentor:mentor?.name || '', note:mentor?.note || '', rows};
}

// 2편에서 고른 방식. 전직 화면과 스승 후속 대사에 "스승이 본 길"로 남는다(선택을 강제하지 않는다).
export function mentorSuggestedBranch(state, jobId = state.career?.jobId) {
  if (!jobId) return null;
  const quest = jobQuestById.get('jq.'+jobId+'.2');
  if (!quest || state.field?.quests?.[quest.id]!=='claimed') return null;
  const log = Array.isArray(state.log) ? state.log : [];
  const line = log.findLast(entry=>entry?.role==='system' && entry.jobQuest?.id===quest.id && entry.jobQuest.choice);
  const option = quest.steps.at(-1).options?.find(entry=>entry.branch===line?.jobQuest.choice);
  if (!option) return null;
  return {
    branchId:option.branch,
    branchName:branchOf(jobId, option.branch)?.name || '',
    label:option.label,
    mentor:JOB_MENTORS[jobId]?.name || quest.issuer,
  };
}

// 정산. field-kit 또는 장면 턴 영수증에 얹을 필드를 돌려준다.
export function settleJobQuest(state, quest, leadText = '') {
  const reward = JOB_QUEST_REWARDS[quest.part];
  const keepsake = jobKeepsakeFor(quest.id);
  if (!Number.isSafeInteger(state.field.coins+reward.coins)) throw Error('보유금이 저장 한도에 도달했어.');
  state.field.coins += reward.coins;
  if (keepsake) state.items[keepsake.id] = (state.items[keepsake.id] || 0)+1;
  state.field.quests[quest.id] = 'claimed';
  const target = affinityTarget(quest);
  const goods = [formatMoney(reward.coins), keepsake && keepsake.name+' ×1', target && target+' 신뢰 +'+reward.affinity].filter(Boolean);
  const text = [leadText, quest.complete, goods.join(' · ')+' 획득 · 원정 +'+reward.xp+' XP.'].filter(Boolean).join(' ');
  return {
    text,
    reward,
    keepsake,
    target,
    extra:{questSettled:true, ...(target ? {questAffinity:{person:target, points:reward.affinity}} : {})},
  };
}

// 의뢰 창에서는 수락(accept)과 구 세이브 호환 정산(claim)만 허용한다.
// 수락 이후 내용 진행은 무조건 장면 롤플레이(및 직업 수첩 기술 시연 장면)로만 한다.
export function performJobQuestAction(state, {type, id}) {
  if (type==='job-step') {
    throw Error('전직 시험은 의뢰 창 버튼이 아니라 해당 장소의 롤플레이 장면에서 직접 진행해 줘.');
  }
  const quest = jobQuestById.get(id);
  const view = quest && jobQuestView(state,quest);
  if (!view || view.action!==type) throw Error('지금 진행할 수 없는 전직 시험이야.');
  if (view.blocked) throw Error(view.blocked);
  if (type==='accept') {
    state.field.quests[id] = 'active';
    const startPlace = jobPlaceName(jobStepPlace(state, quest.steps[0]));
    return {
      text:jobQuestPurpose(quest.part)+' 「'+quest.title+'」 수락 · '+quest.offer+' ('+startPlace+'에서 '+quest.issuer+'과(와) 롤플레이로 진행)',
      extra:{},
      settled:false,
    };
  }
  if (type==='claim') {
    const {text, extra} = settleJobQuest(state,quest,'「'+quest.title+'」 완료.');
    return {text, extra, settled:true};
  }
  throw Error('지금 진행할 수 없는 전직 시험이야.');
}

// 2편 방식 고르기 / 3·4·5편 결말 고르기에서 모델이나 플레이어가 보낸 문구를 정확히 매칭한다.
export function matchJobQuestChoice(quest, step, rawInput) {
  const text = String(rawInput ?? '').trim();
  if (!text) return null;
  const compact = text.replace(/\s+/gu,'').toLowerCase();
  if (step.choose && Array.isArray(step.options)) {
    const entries = step.options.map(option=>({
      key:option.branch,
      label:option.label,
      result:option.result,
      branchName:branchOf(quest.job, option.branch)?.name || '',
    }));
    const exact = entries.find(e=>e.key.toLowerCase()===compact || (e.branchName && e.branchName.replace(/\s+/gu,'').toLowerCase()===compact));
    if (exact) return exact;
    const direct = entries.find(e=>{
      const norm = e.label.replace(/\s+/gu,'').toLowerCase();
      return norm===compact || norm.includes(compact) || compact.includes(norm) || (e.branchName && text.includes(e.branchName));
    });
    if (direct) return direct;
    return matchByKeywords(entries, text);
  }
  if (Array.isArray(step.choices)) {
    const entries = step.choices.map(c=>({key:c.key, label:c.label, result:c.result, branchName:''}));
    const exact = entries.find(e=>e.key.toLowerCase()===compact);
    if (exact) return exact;
    const direct = entries.find(e=>{
      const norm = e.label.replace(/\s+/gu,'').toLowerCase();
      return norm===compact || norm.includes(compact) || compact.includes(norm);
    });
    if (direct) return direct;
    return matchByKeywords(entries, text);
  }
  return null;
}

function matchByKeywords(entries, text) {
  const stop = new Set(['한다','둔다','준다','답한다','고른다','선택','방식','사람','하나','것을','에서','으로','까지','함께','먼저','다시']);
  const tokensOf = s => [...new Set((s.match(/[가-힣A-Za-z0-9]{2,}/gu) || []).filter(w=>!stop.has(w)))];
  const scored = entries.map(entry=>{
    const words = tokensOf(entry.label);
    const hits = words.filter(w=>text.includes(w)).length;
    return {entry, hits};
  }).sort((a,b)=>b.hits - a.hits);
  if (scored.length && scored[0].hits>=2 && (scored.length===1 || scored[0].hits > scored[1].hits)) {
    return scored[0].entry;
  }
  return null;
}

// 현재 장소에서 활성 직업 시험으로 출석해야 할 스승/의뢰인 목록(viaNote 제외).
export function activeJobQuestActorsHere(state) {
  const result = [];
  const seen = new Set();
  const quests = state?.field?.quests || {};
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id]!=='active' || quest.viaNote) continue;
    const {done} = jobQuestProgress(state, quest);
    const step = quest.steps[done];
    if (!step || !atJobStepPlace(state, step)) continue;
    if (quest.issuer==='마고' && step.place!=='mago') continue;
    if (seen.has(quest.issuer)) continue;
    seen.add(quest.issuer);
    const mentor = jobQuestMentor(quest)?.name || quest.issuer;
    const skill = jobQuestSkill(quest, step);
    const cue = skill
      ? jobQuestPurpose(quest.part)+' 「'+quest.title+'」 · 등반자가 「'+skill.name+'」 기술을 시연할 차례를 기다리고 있다.'
      : jobQuestPurpose(quest.part)+' 「'+quest.title+'」 · '+(step.action || quest.objective)+'를 함께 진행하려 기다리고 있다.';
    result.push({name:quest.issuer, mentor, questId:quest.id, title:quest.title, cue, active:true});
  }
  return result;
}

// 현재 장소에서 수락 가능한 미수락 직업 시험의 스승/의뢰인 목록.
export function offeredJobQuestActorsHere(state, {includeApprentice = false, words = ''} = {}) {
  const result = [];
  const seen = new Set();
  const quests = state?.field?.quests || {};
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id] || quest.viaNote) continue;
    if (quest.issuer==='마고' && quest.steps[0]?.place!=='mago') continue;
    if (!atJobStepPlace(state, quest.steps[0])) continue;
    const unlock = jobQuestUnlock(state, quest);
    if (!unlock.open) continue;
    const isUnlearnedPart1 = quest.part===1 && !learnedJob(state, quest.job);
    const jobName = jobs.get(quest.job)?.name || '';
    const mentioned = Boolean(words) && (words.includes(quest.issuer) || (jobName && words.includes(jobName)) || /입문|전직|시험|스승|각성/u.test(words));
    if (isUnlearnedPart1 && !includeApprentice && !mentioned) continue;
    if (seen.has(quest.issuer)) continue;
    seen.add(quest.issuer);
    result.push({
      name:quest.issuer,
      mentor:jobQuestMentor(quest)?.name || quest.issuer,
      questId:quest.id,
      title:quest.title,
      part:quest.part,
      jobName,
      cue:jobQuestPurpose(quest.part)+' 「'+quest.title+'」을(를) 맡길 수 있는 스승이다.',
      active:false,
    });
  }
  return result;
}

// 최근 직전 턴(또는 이번 턴)에 확정한 전직·각성 영수증을 1회성으로 장면 모델에 알린다.
function recentCareerEvent(state) {
  const log = Array.isArray(state?.log) ? state.log : [];
  const lastTurn = state.turn || 0;
  for (let i=log.length-1; i>=0; i--) {
    const line = log[i];
    if (!line || (line.turn ?? 0) < Math.max(0, lastTurn - 1)) break;
    if (line.role!=='system' || !Number.isInteger(line.jobStage)) continue;
    const stage = line.jobStage;
    const job = jobs.get(state.career?.jobId);
    const branch = job?.branches.find(b=>b.id===state.career?.branchId) || null;
    const mentor = job ? (JOB_MENTORS[job.id]?.name || '') : '';
    const title = stage>=3 && branch ? branch.titles[Math.min(2, stage-3)] : (branch || job)?.name || '';
    const kind = stage===1 ? 'base' : stage===2 ? 'branch' : stage<=5 ? 'awakening' : 'pioneer';
    const suggestion = stage===2 && job ? mentorSuggestedBranch(state, job.id) : null;
    return {
      kind,
      stage,
      job:job?.name || '',
      title,
      mentor,
      ...(suggestion ? {
        mentorSuggested:suggestion.label+' ('+suggestion.branchName+')',
        matchedSuggestion:suggestion.branchId===branch?.id,
      } : {}),
    };
  }
  return null;
}

// 현재 현장에 있는 스승·의뢰인과 함께 끝낸 지난 직업 시험 기록(최대 2줄).
function mentorHistoryFor(state, present = []) {
  if (!present.length) return [];
  const presentSet = new Set(present);
  const quests = state?.field?.quests || {};
  const log = Array.isArray(state?.log) ? state.log : [];
  const history = [];
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id]!=='claimed') continue;
    const mentorName = jobQuestMentor(quest)?.name || quest.issuer;
    if (!presentSet.has(quest.issuer) && !presentSet.has(mentorName)) continue;
    const choiceLine = log.findLast(e=>e?.role==='system' && e.jobQuest?.id===quest.id && e.jobQuest.choice);
    const lastStep = quest.steps.at(-1);
    const picked = choiceLine?.jobQuest.choice
      ? (lastStep?.options?.find(o=>o.branch===choiceLine.jobQuest.choice) || lastStep?.choices?.find(c=>c.key===choiceLine.jobQuest.choice))
      : null;
    const keepsake = jobKeepsakeFor(quest.id);
    const parts = [
      quest.issuer+' · 「'+quest.title+'」('+jobQuestPurpose(quest.part)+') 완료',
      picked ? '선택: '+picked.label : '',
      keepsake ? '기념품: '+keepsake.name : '',
    ].filter(Boolean);
    history.push({part:quest.part, text:parts.join(' · ')});
  }
  return history.sort((a,b)=>b.part - a.part).slice(0,2).map(row=>row.text);
}

// 장면 모델(narration.js)에 보낼 전직·각성 시험 문맥.
export function jobQuestsPrompt(state, {present = [], travellers = [], words = ''} = {}) {
  const result = {};
  const quests = state?.field?.quests || {};
  const presentSet = new Set(present);
  const travellerSet = new Set(travellers);
  const active = [];
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id]!=='active') continue;
    const {done, stepNotes} = jobQuestProgress(state, quest);
    const step = quest.steps[done];
    if (!step) continue;
    const here = atJobStepPlace(state, step);
    const job = jobs.get(quest.job);
    const branch = quest.branch ? branchOf(quest.job, quest.branch) : null;
    const placeName = jobPlaceName(jobStepPlace(state, step));
    if (!here) {
      active.push({
        id:quest.id, title:quest.title, job:branch?.name || job?.name || '', part:quest.part,
        purpose:jobQuestPurpose(quest.part), here:false, place:placeName, stage:done+'/'+quest.steps.length,
      });
      continue;
    }
    const skill = jobQuestSkill(quest, step);
    const mentorName = jobQuestMentor(quest)?.name || quest.issuer;
    let currentStep;
    if (skill) {
      currentStep = {
        kind:'skill',
        skillName:skill.name,
        trialSkill:quest.part===1 && !learnedJob(state, quest.job),
        goal:'등반자가 직업 수첩에서 「'+skill.name+'」 기술을 직접 발동해 시연한다 (장면 모델이 대신 완료할 수 없다)',
      };
    } else if (step.choose) {
      currentStep = {
        kind:'choose',
        goal:quest.objective,
        options:step.options.map(o=>({key:o.branch, branch:branchOf(quest.job,o.branch)?.name || '', label:o.label})),
      };
    } else if (step.choices) {
      currentStep = {
        kind:'choices',
        goal:quest.objective,
        options:step.choices.map(c=>({key:c.key, label:c.label})),
      };
    } else {
      currentStep = {
        kind:'action',
        goal:step.action,
        hint:step.result,
      };
    }
    active.push({
      id:quest.id,
      title:quest.title,
      job:branch?.name || job?.name || '',
      part:quest.part,
      purpose:jobQuestPurpose(quest.part),
      mentor:mentorName,
      issuer:quest.issuer,
      ...(quest.issuer!==mentorName ? {introducedBy:mentorName} : {}),
      ...(quest.viaNote ? {viaNote:true} : {}),
      ...(quest.issuer==='마고' && !quest.viaNote ? {npcType:'tower-npc'} : {}),
      issuerPresent:presentSet.has(quest.issuer),
      issuerTravelling:travellerSet.has(quest.issuer),
      here:true,
      stage:done+'/'+quest.steps.length,
      premise:quest.offer,
      ...(stepNotes.length ? {doneNotes:stepNotes} : {}),
      currentStep,
      ...(done===quest.steps.length-1 ? {isLastStep:true} : {}),
    });
  }
  if (active.length) result.jobQuests = active;

  // 미수락이지만 현재 장소에서 스승에게 말을 걸어 RP로 수락할 수 있는 시험(최대 2건).
  const offers = [];
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id]) continue;
    if (!atJobStepPlace(state, quest.steps[0])) continue;
    const unlock = jobQuestUnlock(state, quest);
    if (!unlock.open) continue;
    const job = jobs.get(quest.job);
    const branch = quest.branch ? branchOf(quest.job, quest.branch) : null;
    const mentioned = Boolean(words) && (words.includes(quest.issuer) || (job && words.includes(job.name)) ||
      (branch && words.includes(branch.name)) || /입문|전직|시험|스승|각성/u.test(words));
    if (!mentioned && !presentSet.has(quest.issuer)) continue;
    offers.push({
      id:quest.id,
      title:quest.title,
      job:branch?.name || job?.name || '',
      part:quest.part,
      purpose:jobQuestPurpose(quest.part),
      issuer:quest.issuer,
      offer:quest.offer,
    });
    if (offers.length>=2) break;
  }
  if (offers.length) result.jobQuestOffers = offers;

  const recent = recentCareerEvent(state);
  if (recent) result.recentCareerEvent = recent;

  const history = mentorHistoryFor(state, present);
  if (history.length) result.mentorHistory = history;

  return result;
}

// 비AI 기본 서술용: 현재 장소에서 활성 직업 시험의 비-기술 단계 선택지 문장 목록.
export function jobQuestLocalChoices(state) {
  const quests = state?.field?.quests || {};
  const rows = [];
  for (const quest of JOB_QUESTS) {
    if (quests[quest.id]!=='active') continue;
    const {done} = jobQuestProgress(state, quest);
    const step = quest.steps[done];
    if (!step || step.skill || !atJobStepPlace(state, step)) continue;
    if (step.choose) {
      for (const option of step.options) {
        rows.push({
          id:'job-quest:'+quest.id+':'+done+':'+option.branch,
          questId:quest.id,
          stepIndex:done,
          role:option.branch,
          label:option.label,
        });
      }
    } else if (step.choices) {
      for (const choice of step.choices) {
        rows.push({
          id:'job-quest:'+quest.id+':'+done+':'+choice.key,
          questId:quest.id,
          stepIndex:done,
          role:choice.key,
          label:choice.label,
        });
      }
    } else {
      rows.push({
        id:'job-quest:'+quest.id+':'+done,
        questId:quest.id,
        stepIndex:done,
        role:null,
        label:step.action,
      });
    }
  }
  return rows;
}

// 등반자 정보의 직업 기록 진열장. 지금 직업·갈래에서 받을 수 있는 기념품 칸을 모두 두고, 받은 것만 채운다.
// 5편 최종 각성 기념품은 2차 각성(stage>=4) 이상 또는 100층 개방 뒤(또는 이미 보유 시) 진열한다.
export function jobRecordShelf(state) {
  const career = state.career;
  const items = state.items || {};
  const owned = keepsake => (items[keepsake.id] || 0) > 0;
  const learned = career ? careerJobs(career) : [];
  const slots = [];
  for (const quest of JOB_QUESTS) {
    const keepsake = jobKeepsakeFor(quest.id);
    if (!keepsake) continue;
    const row = learned.find(entry=>entry.jobId===quest.job);
    const mine = Boolean(row) && (quest.part===1 || !row.branchId || quest.branch===row.branchId);
    if (!mine && !owned(keepsake)) continue;
    if (quest.part>=3 && !row?.branchId && !owned(keepsake)) continue;
    if (quest.part>=5 && !(row?.stage>=4 || state.tower?.gate100Opened) && !owned(keepsake)) continue;
    slots.push({id:keepsake.id, name:keepsake.name, description:keepsake.description.replace(/ \(직업 이야기.*\)$/u,''),
      quest:quest.title, part:quest.part, mentor:JOB_MENTORS[quest.job]?.name || quest.issuer,
      branchName:quest.branch ? branchOf(quest.job,quest.branch)?.name || '' : '', owned:owned(keepsake),
      jobId:quest.job, jobName:jobs.get(quest.job)?.name || '',
      category:'기념품', subcategory:'선물·기념품'});
  }
  const done = JOB_QUESTS.filter(quest=>state.field?.quests?.[quest.id]==='claimed');
  const mentors = learned.map(row=>JOB_MENTORS[row.jobId]?.name).filter(Boolean);
  return {slots, done:done.length, mentor:mentors.join(' · ')};
}

// 지정된 직업 단계 승급 시 숙련치·레벨 충족 여부 판단(promoteAfterJobQuest와 공유).
export function canAutoPromoteJobStage(state, jobId, branchId, targetStage) {
  if (!state?.career) return false;
  const {level, xp} = progression(state, state.career);
  const rows = careerJobs(state.career);
  if (targetStage===1) {
    return !rows.some(row=>row.jobId===jobId) && rows.length < jobSlotsFor(state.career,level);
  }
  const row = rows.find(entry=>entry.jobId===jobId);
  if (!row || row.stage!==targetStage-1) return false;
  if (targetStage>=3 && row.branchId!==branchId) return false;
  const reqLevel = JOB_STAGE_LEVELS[targetStage];
  if (level < reqLevel) return false;
  if (jobMastery(state.career, jobId, xp) < MASTERY_STEPS[targetStage]) return false;
  if (targetStage===5 && !state.tower?.gate100Opened) return false;
  return true;
}
