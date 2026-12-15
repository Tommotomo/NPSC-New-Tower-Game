import {characterAffinities} from './affinity.js';
import {perkSpecForRecord} from './affinity-perks.js';
import {validPartyName} from './party.js';

export const RELATIONSHIP_TRUST_VERSION=1;
const whole=value=>Number.isSafeInteger(value) && value>=0;

// The baseline belongs to the current historical position. It is kept inside
// career so turn checkpoints restore it together with the facts it was based on.
export function migrateRelationshipTrust(state) {
  if (!state || state.pendingReply || state.career?.relationshipTrust!==undefined) return false;
  // 옛 호감도를 옮길 때 새로 입력한 관계명을 이미 얻은 신뢰로 환산하지 않는다.
  const history=state.player?.priorBonds?.length ? {...state,player:{...state.player,priorBonds:[]}} : state;
  const baselines=[...characterAffinities(history).values()].map(record=>{
    const spec=perkSpecForRecord(record);
    return {name:record.name,trust:spec.isNegative ? Math.max(0,record.score) : Math.max(0,Math.min(100,spec.effectiveScore))};
  });
  state.career={...state.career,relationshipTrust:{version:RELATIONSHIP_TRUST_VERSION,
    throughTurn:state.turn,anchorId:state.log?.at(-1)?.id ?? null,
    baselineIds:(state.log || []).filter(line=>line.turn===state.turn && line.role==='system').map(line=>line.id),baselines}};
  return true;
}

export function validRelationshipTrust(state) {
  const value=state?.career?.relationshipTrust;
  if (value===undefined) return true;
  if (!value || value.version!==RELATIONSHIP_TRUST_VERSION || !whole(value.throughTurn) || value.throughTurn>state.turn ||
      !(value.anchorId===null || typeof value.anchorId==='string' && value.anchorId.length>0 && value.anchorId.length<=96) ||
      !Array.isArray(value.baselines)) return false;
  if (value.baselineIds!==undefined && (!Array.isArray(value.baselineIds) ||
      new Set(value.baselineIds).size!==value.baselineIds.length ||
      value.baselineIds.some(id=>typeof id!=='string' || !id.length || id.length>96))) return false;
  const names=new Set();
  for (const row of value.baselines) {
    if (!row || !validPartyName(row.name) || names.has(row.name) ||
        !whole(row.trust) || row.trust>100) return false;
    names.add(row.name);
  }
  // A missing anchor can be an intentionally deleted old answer. Receipt IDs
  // distinguish gifts made afterward in the same turn from the migrated facts.
  const anchor=state.log?.find(line=>line.id===value.anchorId);
  return !anchor || anchor.turn===value.throughTurn;
}

// 프로필의 값은 입력 당시 한 번만 적용한다. 사연을 고치거나 저장본을 다시 열어도
// 그 뒤 쌓은 신뢰나 /신뢰 명령을 초기값으로 되돌리지 않는다.
export function seedPriorTrust(state,before=[]) {
  for (const {person,trust} of state.player.priorBonds || []) {
    if (trust==null || before.find(row=>row.person===person)?.trust===trust) continue;
    state.log.push({id:crypto.randomUUID(),turn:state.turn,place:state.place,role:'system',source:'menu',audience:'player',
      text:'사전 인연 · '+person+' · 신뢰 '+trust,trustChange:{person,value:trust,prior:true}});
  }
}

export function resolveTrust(state,{person,amount}) {
  const previous=characterAffinities(state).get(person)?.trust ?? 0;
  const value=amount==null ? previous : /^[+-]/u.test(amount)
    ? Math.max(0,Math.min(100,previous+Number(amount))) : Number(amount);
  return {person,previous,value,lookup:amount==null};
}

export function trustRecord({person,previous,value,lookup}) {
  return {role:'gm',topic:'trust.record',audience:'player',
    text:'등반자 수첩 · '+person+'\n신뢰 '+(lookup ? '' : previous+' → ')+value+' / 100'};
}
