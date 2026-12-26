// 갈래 특성을 고르는 행동과 화면용 보기. 특성 표와 수치는 skill-roles.js(BRANCH_TRAITS · applyTrait)에 있다.
// 전직한 갈래마다 역할군의 두 특성 가운데 하나를 고른다. 처음 고르는 것은 언제든 되고,
// 바꾸는 것은 고른 뒤 모험 시간 30일이 지나야 한다. 교전 중·장면 대기 중에는 고르지 못한다.
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {branchRole,branchTraitId,careerJobs,jobsById} from './career-jobs.js';
import {branchTraitById,branchTraitsFor,ROLE_LABEL} from './skill-roles.js';

export const TRAIT_REST_MINUTES=30*24*60;

const now=state=>Math.max(0,Math.floor(state.clock?.elapsedMinutes ?? 0));
const reject=(state,reason)=>({ok:false,state,reason});

function branchOf(state,branchId) {
  const row=careerJobs(state.career || {}).find(entry=>entry.branchId===branchId && entry.stage>=2);
  const branch=row && jobsById.get(row.jobId)?.branches.find(entry=>entry.id===branchId);
  return branch ? {row,branch,role:branchRole(branchId)} : null;
}

// 고른 특성을 바꾸기까지 남은 기다림(분). 시계를 앞으로 되돌린 기록은 30일을 넘겨 세지 않는다.
export function traitRestRemaining(state,branchId) {
  const record=state.career?.traits?.[branchId];
  if (!record) return 0;
  return Math.max(0,Math.min(TRAIT_REST_MINUTES,record.since+TRAIT_REST_MINUTES-now(state)));
}

export function traitBlocked(state,branchId,traitId) {
  const found=branchOf(state,branchId);
  if (!found) return '전직한 갈래에서만 특성을 고를 수 있습니다.';
  if (!branchTraitById(found.role,traitId)) return '이 갈래에서 고를 수 없는 특성입니다.';
  if (branchTraitId(state.career,branchId)===traitId) return '이미 고른 특성입니다.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 주세요.';
  if (combatEngaged(state) && !usesLegacyCombatRules(state)) return '교전 중에는 특성을 바꿀 수 없습니다. 먼저 철수하거나 조우를 마쳐 주세요.';
  const rest=traitRestRemaining(state,branchId);
  if (rest>0) return '특성을 고른 지 얼마 되지 않았습니다. 모험 시간으로 '+Math.ceil(rest/1440)+'일 뒤에 바꿀 수 있습니다.';
  return '';
}

// 지금 직업의 갈래 특성 보기. 전직 전이면 null.
export function branchTraitView(state,branchId=state.career?.branchId) {
  const found=branchOf(state,branchId);
  if (!found) return null;
  const chosen=branchTraitId(state.career,branchId);
  return {branchId,branchName:found.branch.name,role:found.role,roleLabel:ROLE_LABEL[found.role] || '',chosen,
    restDays:Math.ceil(traitRestRemaining(state,branchId)/1440),
    rows:branchTraitsFor(found.role).map(row=>{
      const blocked=traitBlocked(state,branchId,row.id);
      return {...row,active:row.id===chosen,canTake:!blocked,blocked};
    })};
}

export function chooseBranchTrait(state,branchId,traitId,expectedRevision=state.field?.revision) {
  if (expectedRevision!==state.field?.revision || !Number.isSafeInteger(expectedRevision)) return reject(state,'기록이 바뀌었습니다. 특성을 다시 확인해 주세요.');
  if (expectedRevision===Number.MAX_SAFE_INTEGER) return reject(state,'현장 기록이 저장 한도에 도달했습니다.');
  const blocked=traitBlocked(state,branchId,traitId);
  if (blocked) return reject(state,blocked);
  const {branch,role}=branchOf(state,branchId);
  const spec=branchTraitById(role,traitId);
  const next=structuredClone(state);
  next.career.traits={...(next.career.traits || {}),[branchId]:{id:traitId,since:now(next)}};
  next.field.revision++;
  const text='갈래 특성 · '+branch.name+' · 「'+spec.name+'」 · '+spec.text;
  next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text,branchTrait:{branch:branchId,id:traitId}});
  return {ok:true,state:next,text};
}
