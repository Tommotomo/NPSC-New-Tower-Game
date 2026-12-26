// 배운 직업 목록. 등반자는 Lv.15·50·100·150에 직업 칸이 하나씩 열려 최대 넷을 배운다.
// 지금 쓰는 직업은 career.jobId·branchId·stage·weaponSlot·combatLoadout에 그대로 두고(예전 코드가 읽는 자리),
// 다른 직업은 career.jobs의 칸에 보관한다. 지금 직업의 칸은 바꿀 때 최신 값으로 채운다.
// 개척기 창안·전승은 직업이 아니라 등반자의 성취라서 career.pioneer(0·1·2)와 masteredId로 둔다.
import {JOB_CATALOG} from './job-catalog.js';
import {growingCurve} from './level-xp.js';
import {validVowRecord,vowJobSlotCap} from './vow-data.js';
import {branchTraitById} from './skill-roles.js';

export const jobsById = new Map(JOB_CATALOG.map(job=>[job.id,job]));
export const JOB_SLOT_LEVELS = Object.freeze([15,50,100,150]);
export const MAX_JOBS = JOB_SLOT_LEVELS.length;
export const MAX_JOB_STAGE = 5;
const STAGE_LEVELS = [0,15,30,50,75,100];
// 다음 단계에 필요한 숙련치. 첫 직업이 Lv.15부터 그 단계까지 쓰는 XP와 같다.
export const MASTERY_STEPS = Object.freeze(STAGE_LEVELS.map(level=>level<=15 ? 0 : growingCurve.xpAt(level)-growingCurve.xpAt(15)));

const whole = n=>Number.isSafeInteger(n) && n>=0;

export function jobSlotsAt(level) {
  return JOB_SLOT_LEVELS.filter(at=>level>=at).length;
}

// 서약까지 본 직업 칸. 외길의 서약을 맺으면 레벨이 올라도 한 칸이다.
export function jobSlotsFor(career,level) {
  const cap=vowJobSlotCap(career);
  return cap==null ? jobSlotsAt(level) : Math.min(cap,jobSlotsAt(level));
}

// 예전 기록(stage 0~7)을 읽을 때도 같은 답을 내도록 두 값을 함께 본다.
export function pioneerStage(career) {
  if (Number.isInteger(career?.pioneer)) return career.pioneer;
  return Math.max(0,(career?.stage || 0)-MAX_JOB_STAGE);
}
export function jobStageOf(career) {
  return Math.min(MAX_JOB_STAGE,career?.stage || 0);
}

// 화면의 7단계 진행 표시용. 지금 직업이 셋째 각성을 마쳤을 때만 개척기 단계를 더한다.
export function careerRank(career) {
  const stage=jobStageOf(career);
  return stage<MAX_JOB_STAGE ? stage : stage+pioneerStage(career);
}

function legacyEntry(career) {
  return career?.jobId ? [{jobId:career.jobId,branchId:career.branchId ?? null,stage:jobStageOf(career),
    mastery:MASTERY_STEPS[jobStageOf(career)] || 0,weaponSlot:career.weaponSlot || 'main',
    loadout:Array.isArray(career.combatLoadout) ? [...career.combatLoadout] : null}] : [];
}

// 지금 직업 칸에는 최신 값을 덮어 돌려준다. 저장된 배열은 건드리지 않는다.
export function careerJobs(career) {
  const rows = Array.isArray(career?.jobs) ? career.jobs : legacyEntry(career);
  return rows.map(row=>row.jobId===career.jobId ? {...row,branchId:career.branchId ?? null,stage:jobStageOf(career),
    weaponSlot:career.weaponSlot || row.weaponSlot || 'main',
    loadout:Array.isArray(career.combatLoadout) ? [...career.combatLoadout] : row.loadout ?? null} : {...row});
}

// 지금 직업의 최신 값을 칸에 적는다. 직업을 바꾸거나 배우기 직전에 부른다.
export function stashActiveJob(career) {
  career.jobs = careerJobs(career);
  return career;
}

// 첫 직업(본직)은 등반자가 Lv.15 이후 쌓은 XP만큼은 늘 숙련된 것으로 본다.
// 그래서 한 직업만 쓰는 등반자, 레벨을 직접 정한 등반자는 예전과 같은 레벨에 전직·각성한다.
// 둘째 직업부터는 그 직업으로 받은 XP(숙련치)만 센다.
export function jobMastery(career,jobId,xp=0) {
  const rows=careerJobs(career);
  const index=rows.findIndex(row=>row.jobId===jobId);
  if (index<0) return 0;
  return index===0 ? Math.max(rows[0].mastery,Math.max(0,xp-growingCurve.xpAt(15))) : rows[index].mastery;
}

export function jobEntry(career,jobId=career?.jobId) {
  return careerJobs(career).find(row=>row.jobId===jobId) || null;
}

// 직업과 갈래, 단계에서 배운 기술. 1단계 대표 기술, 2단계 갈래 기술, 3~5단계 각성기.
export function jobSkillsAt(jobId,branchId,stage) {
  const job=jobsById.get(jobId);
  if (!job || stage<1) return [];
  const branch=stage>=2 ? job.branches.find(row=>row.id===branchId) : null;
  const rows=[{...job.skill,level:15,tier:1,kind:'고유기'}];
  if (branch) {
    rows.push({...branch.skill,level:30,tier:2,kind:'고유기'});
    for (let i=0;i<Math.min(3,stage-2);i++) rows.push({...branch.awakenings[i],level:[50,75,100][i],tier:i+3,kind:'각성기'});
  }
  return rows;
}

// 배운 모든 직업의 기술. 기술 대기 시간·개척기는 직업을 오가도 이 목록 기준으로 남는다.
export function allLearnedSkills(career) {
  return careerJobs(career).flatMap(row=>jobSkillsAt(row.jobId,row.branchId,row.stage).map(skill=>({...skill,jobId:row.jobId})));
}

// 예전 기록을 새 구조로 옮긴다. 이미 옮긴 기록은 그대로 둔다.
// 첫 직업의 숙련치는 지금 단계의 기준치와 Lv.15 이후 쌓은 XP 가운데 큰 값으로 채워,
// 업데이트 전과 같은 레벨에 다음 전직·각성이 열리게 한다.
export function migrateCareerJobs(career,{xp=0}={}) {
  if (!career || typeof career!=='object' || Array.isArray(career.jobs)) return career;
  const rank=career.stage || 0;
  const stage=Math.min(MAX_JOB_STAGE,rank);
  career.pioneer=Math.max(0,rank-MAX_JOB_STAGE);
  career.stage=stage;
  career.jobs=career.jobId ? [{jobId:career.jobId,branchId:career.branchId ?? null,stage,
    mastery:Math.max(MASTERY_STEPS[stage] || 0,Math.max(0,xp-growingCurve.xpAt(15))),
    weaponSlot:career.weaponSlot || 'main',loadout:Array.isArray(career.combatLoadout) ? [...career.combatLoadout] : null}] : [];
  return career;
}

// 갈래의 전투 역할. 갈래 기술과 각성기는 모두 같은 역할을 쓴다.
export function branchRole(branchId) {
  for (const job of JOB_CATALOG) {
    const branch=job.branches.find(row=>row.id===branchId);
    if (branch) return branch.skill.combat?.role || null;
  }
  return null;
}

// 갈래 특성. career.traits = {[갈래 id]: {id:'burst', since:<모험 경과 분>}}. 고른 적 없는 갈래는 값이 없다.
export function branchTraitId(career,branchId) {
  return branchId ? career?.traits?.[branchId]?.id ?? null : null;
}

// 기술 한 줄에 붙는 특성. 갈래 기술(전문직·각성기)에만 붙고, 기본직 기술에는 붙지 않는다.
export function skillTraitId(career,skill) {
  if (!skill || !(skill.tier>=2)) return null;
  const row=careerJobs(career).find(entry=>entry.jobId===skill.jobId);
  return branchTraitId(career,row?.branchId);
}

export function validBranchTraits(career) {
  const traits=career.traits;
  if (traits===undefined) return true;
  if (!traits || typeof traits!=='object' || Array.isArray(traits)) return false;
  const learned=new Set((Array.isArray(career.jobs) ? career.jobs : legacyEntry(career)).filter(row=>row.stage>=2).map(row=>row.branchId));
  if (career.branchId && jobStageOf(career)>=2) learned.add(career.branchId);
  return Object.entries(traits).every(([branchId,record])=>learned.has(branchId) && record && typeof record==='object' && !Array.isArray(record) &&
    Object.keys(record).length===2 && Number.isSafeInteger(record.since) && record.since>=0 && Boolean(branchTraitById(branchRole(branchId),record.id)));
}

export function validCareerJobs(career,knownSkillIds) {
  if (!validBranchTraits(career)) return false;
  if (!validVowRecord(career.vow,Array.isArray(career.jobs) ? career.jobs.length : Number(Boolean(career.jobId)))) return false;
  if (!Array.isArray(career.jobs)) return true; // 예전 모양은 불러올 때 옮긴다.
  if (!Number.isInteger(career.pioneer) || career.pioneer<0 || career.pioneer>2) return false;
  if (career.masteryBase!==undefined && !whole(career.masteryBase)) return false;
  const rows=career.jobs;
  if (rows.length>MAX_JOBS || new Set(rows.map(row=>row?.jobId)).size!==rows.length) return false;
  if (career.jobId ? !rows.some(row=>row.jobId===career.jobId) : rows.length) return false;
  if (career.stage>MAX_JOB_STAGE) return false;
  return rows.every(row=>{
    const job=jobsById.get(row?.jobId);
    if (!job || !Number.isInteger(row.stage) || row.stage<1 || row.stage>MAX_JOB_STAGE || !whole(row.mastery)) return false;
    if (row.stage<2 ? row.branchId!==null : !job.branches.some(branch=>branch.id===row.branchId)) return false;
    if (!['main','side'].includes(row.weaponSlot)) return false;
    if (row.loadout!==null && (!Array.isArray(row.loadout) || row.loadout.length>3 || row.loadout.some(id=>!knownSkillIds.has(id)))) return false;
    return true;
  });
}
