// 등반 서약을 맺고 내려놓는 행동과 화면용 보기. 수치와 저장 모양은 vow-data.js에 있다.
// 서약은 한 번에 하나. 교전 중·장면 대기 중에는 맺거나 내려놓지 못한다.
// 내려놓으면 모험 시간 30일 뒤에야 새 서약을 맺는다(보스마다 갈아 끼우지 못하게).
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {careerJobs} from './career-jobs.js';
import {initialCareer} from './character-progression.js';
import {activeVow,VOW_REST_MINUTES,vowById,VOWS} from './vow-data.js';

export {activeVow,vowEffects,VOWS} from './vow-data.js';

const now=state=>Math.max(0,Math.floor(state.clock?.elapsedMinutes ?? 0));
const reject=(state,reason)=>({ok:false,state,reason});

// 내려놓은 뒤 남은 기다림(분). 시계를 앞으로 되돌린 기록은 30일을 넘겨 세지 않는다.
export function vowRestRemaining(state) {
  const record=state.career?.vow;
  if (!record || record.id!==null) return 0;
  return Math.max(0,Math.min(VOW_REST_MINUTES,record.brokenAt+VOW_REST_MINUTES-now(state)));
}

function busy(state) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 주세요.';
  if (combatEngaged(state) && !usesLegacyCombatRules(state)) return '교전 중에는 서약을 바꿀 수 없습니다. 먼저 철수하거나 조우를 마쳐 주세요.';
  return '';
}

// 이 서약을 지금 맺지 못하는 까닭. 빈 문자열이면 맺을 수 있다.
export function vowBlocked(state,id) {
  const spec=vowById(id);
  if (!spec) return '맺을 서약을 골라 주세요.';
  const career=state.career;
  const current=activeVow(career);
  if (current) return current.id===id ? '이미 맺은 서약입니다.' : current.name+'을 먼저 내려놓아야 합니다.';
  const blocked=busy(state);
  if (blocked) return blocked;
  const rest=vowRestRemaining(state);
  if (rest>0) return '서약을 내려놓은 지 얼마 되지 않았습니다. 모험 시간으로 '+Math.ceil(rest/1440)+'일 뒤에 다시 맺을 수 있습니다.';
  if (spec.fx.jobSlots!=null && careerJobs(career || {}).length>spec.fx.jobSlots) return '이미 직업을 둘 이상 배워 이 서약은 맺을 수 없습니다.';
  return '';
}

export function vowView(state) {
  const current=activeVow(state.career);
  const rest=vowRestRemaining(state);
  const hold=busy(state);
  return {current,restDays:Math.ceil(rest/1440),last:vowById(state.career?.vow?.last),
    canBreak:Boolean(current) && !hold,breakReason:current ? hold : '',
    rows:VOWS.map(row=>{
      const blocked=vowBlocked(state,row.id);
      return {...row,active:current?.id===row.id,canTake:!blocked,blocked};
    })};
}

export function takeVow(state,id,expectedRevision=state.field?.revision) {
  if (expectedRevision!==state.field?.revision || !Number.isSafeInteger(expectedRevision)) return reject(state,'기록이 바뀌었습니다. 서약을 다시 확인해 주세요.');
  if (expectedRevision===Number.MAX_SAFE_INTEGER) return reject(state,'현장 기록이 저장 한도에 도달했습니다.');
  const blocked=vowBlocked(state,id);
  if (blocked) return reject(state,blocked);
  const spec=vowById(id);
  const next=structuredClone(state);
  const career=next.career ??= initialCareer(next);
  career.vow={id,since:now(next)};
  next.field.revision++;
  const text='서약 · '+spec.name+'을 맺었다 · 제약: '+spec.limit+' · 보상: '+spec.reward;
  next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text,vow:{action:'take',id}});
  return {ok:true,state:next,text};
}

export function breakVow(state,expectedRevision=state.field?.revision) {
  if (expectedRevision!==state.field?.revision || !Number.isSafeInteger(expectedRevision)) return reject(state,'기록이 바뀌었습니다. 서약을 다시 확인해 주세요.');
  if (expectedRevision===Number.MAX_SAFE_INTEGER) return reject(state,'현장 기록이 저장 한도에 도달했습니다.');
  const current=activeVow(state.career);
  if (!current) return reject(state,'맺은 서약이 없습니다.');
  const blocked=busy(state);
  if (blocked) return reject(state,blocked);
  const next=structuredClone(state);
  next.career.vow={id:null,last:current.id,brokenAt:now(next)};
  next.field.revision++;
  const text='서약 · '+current.name+'을 내려놓았다 · 모험 시간 30일 뒤에 새 서약을 맺을 수 있다';
  next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text,vow:{action:'break',id:current.id}});
  return {ok:true,state:next,text};
}
