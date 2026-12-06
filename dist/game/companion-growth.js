import {castCanon} from './cast-canon-data.js';
import {COMPANION_KITS,COMPANION_ROLES} from './companion-kits.js';
import {JOB_CATALOG} from './job-catalog.js';
import {NPC_GROWTH_PROFILES} from './npc-growth-data.js';

// 동료 능력치 자동 투자 (전투 키트 역할 기준).
// 레벨이 오를 때마다 받는 1점은 [역할 능력치, 둘째, 역할, 셋째, 역할, 둘째] 순서로 돈다.
// 오른 능력치(출발값보다 늘어난 만큼, 최대 GROWTH_CAP점)는 아래처럼 전투 성능이 된다.
//   공격 능력치 → 동료 피해 +2%/점 · WIS → 동료 회복 +2%/점 · VIT → 최대 HP +3/점
//   역할 능력치 → 비율 효과(방어·보호막·속박·간파·응원) +0.5%p/점, 지휘 배율 +0.01/점, 연계 게이지 +2%/점
// 기존 세이브도 같은 규칙으로 다시 계산한다(점수 총량은 레벨이 정하므로 그대로).
export const COMPANION_GROWTH_VERSION=1;
export const GROWTH_CAP=40;

const ATTACK={STR:'STR',VIT:'STR',DEX:'DEX',LUK:'DEX',INT:'INT',WIS:'INT'};
const SUB={STR:'VIT',DEX:'LUK',INT:'WIS'};
const ROLE_STAT={tank:['VIT'],healer:['WIS'],control:['DEX','INT','WIS'],info:['WIS','INT','LUK'],support:['WIS','DEX','INT']};
export const STAT_LABEL={STR:'STR',DEX:'DEX',INT:'INT',VIT:'VIT',WIS:'WIS',LUK:'LUK'};
const canon=new Map(castCanon.map(person=>[person.name,person]));
const plans=new Map();

const highest=(stats,keys)=>keys.reduce((best,key)=>(stats[key]??0)>(stats[best]??0) ? key : best,keys[0]);

function attackStat(name,stats) {
  const jobId=canon.get(name)?.progression?.jobId;
  const stat=JOB_CATALOG.find(job=>job.id===jobId)?.training?.stat;
  return ATTACK[stat] || highest(stats,['STR','DEX','INT']);
}

// 동료 한 명의 투자 계획. 저작된 동료(성장 기록이 있는 사람)만 있다.
export function companionGrowthPlan(name) {
  if (typeof name!=='string') return null;
  if (plans.has(name)) return plans.get(name);
  const profile=Object.hasOwn(NPC_GROWTH_PROFILES,name) ? NPC_GROWTH_PROFILES[name] : null;
  if (!profile) return null;
  const role=(Object.hasOwn(COMPANION_KITS,name) && COMPANION_KITS[name].role) || 'support';
  const attack=attackStat(name,profile.stats);
  const roleStat=role==='dealer' ? attack : highest(profile.stats,ROLE_STAT[role] || ROLE_STAT.support);
  const second=attack!==roleStat ? attack : SUB[attack];
  const third=['VIT','DEX','LUK','STR'].find(key=>key!==roleStat && key!==second);
  const plan=Object.freeze({role,roleLabel:COMPANION_ROLES[role]?.label || '협력',attack,roleStat,second,third,
    order:Object.freeze([roleStat,second,roleStat,third,roleStat,second])});
  plans.set(name,plan);
  return plan;
}

const NEUTRAL=Object.freeze({damagePct:100,healPct:100,pct:0,rally:0,gaugePct:100,hp:0,
  growth:Object.freeze({attack:0,WIS:0,VIT:0,role:0})});

// 늘어난 능력치를 전투 성능으로 바꾼다. 값은 모두 정수(백분율·점)로 둔다.
export function companionGrowthBonus(name,stats,baseStats) {
  const plan=companionGrowthPlan(name);
  if (!plan || !stats || !baseStats) return NEUTRAL;
  const gain=key=>Math.min(GROWTH_CAP,Math.max(0,(stats[key]??0)-(baseStats[key]??0)));
  const growth={attack:gain(plan.attack),WIS:gain('WIS'),VIT:gain('VIT'),role:gain(plan.roleStat)};
  return {damagePct:100+2*growth.attack,healPct:100+2*growth.WIS,pct:Math.floor(growth.role/2),
    rally:growth.role/100,gaugePct:100+2*growth.role,hp:3*growth.VIT,growth};
}

export const scalePct=(value,pct)=>pct===100 ? value : value*pct/100;

// 동료 기술 칸 설명 뒤에 붙는 성장 몫 한 줄.
export function growthNote(effect,bonus,slot) {
  if (!bonus) return '';
  const dmg=bonus.damagePct-100,heal=bonus.healPct-100;
  if (slot==='attack' || ['damage','bomb','dot'].includes(effect?.type)) return dmg ? '성장 · 피해 +'+dmg+'%' : '';
  if (['heal','react','regen'].includes(effect?.type)) return heal ? '성장 · 회복 +'+heal+'%' : '';
  if (['guard','shield','buff'].includes(effect?.type) || effect?.type==='status' && effect.pct) return bonus.pct ? '성장 · 효과 +'+bonus.pct+'%p' : '';
  if (effect?.type==='rally') return bonus.rally ? '성장 · 배율 +'+bonus.rally.toFixed(2) : '';
  if (effect?.type==='gauge') return bonus.gaugePct>100 ? '성장 · 게이지 +'+(bonus.gaugePct-100)+'%' : '';
  return '';
}
