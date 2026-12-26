// 능력치 전투 문턱. 능력치가 15 · 30 · 50 · 80을 넘을 때마다 라운드 전투 효과가 한 단계씩 커진다.
// 주 능력치가 아닌 능력치에도 전투에서 쓸모를 주어, 한 능력치에만 몰아 찍는 것과 넓게 찍는 것이 갈리게 한다.
// 수치는 이 표 한 곳에서 정한다. 기획: 프로젝트 문서 claude/STAT-PERK-PLAN.md
import {statTier,STAT_TIER_STEPS} from './stat-growth.js';

export const STAT_PERK_VERSION=1;

// step: 구간 하나마다 오르는 값(%). 구간 넷이면 step×4가 최대다.
export const STAT_PERKS=Object.freeze({
  STR:Object.freeze({name:'밀어붙이기',step:6,text:n=>'기본 공격 피해 +'+n+'%'}),
  DEX:Object.freeze({name:'기민',step:8,text:n=>'적의 선제 행동이 등반자에게 주는 피해 −'+n+'%'}),
  INT:Object.freeze({name:'간파',step:5,text:n=>'노출된 적에게 등반자가 주는 피해 +'+n+'%'}),
  VIT:Object.freeze({name:'맷집',step:3,text:n=>'등반자가 받는 피해 −'+n+'%'}),
  WIS:Object.freeze({name:'호흡',step:2,text:n=>'방어 태세를 취한 라운드 끝에 최대 체력의 '+n+'% 회복'}),
  LUK:Object.freeze({name:'요행',step:10,text:n=>'3라운드마다(3 · 6 · 9…) 등반자 피해 +'+n+'%'}),
});
export const STAT_PERK_ROUND=3;

const clamp=tier=>Math.max(0,Math.min(STAT_TIER_STEPS.length,tier));
const ZERO=Object.freeze(Object.fromEntries(Object.keys(STAT_PERKS).map(key=>[key,0])));

// 구간(0~4)에서의 값. 화면 설명과 전투가 같은 함수를 쓴다.
export const statPerkValue=(key,tier)=>(STAT_PERKS[key]?.step || 0)*clamp(tier);

// 지금 능력치로 받는 전투 효과(%). 업데이트 전에 대기 중이던 교환을 다시 맞춰 볼 때(legacyStatPerks)는 모두 0이다.
export function statPerks(state) {
  if (state?.legacyStatPerks===true) return ZERO;
  return Object.fromEntries(Object.keys(STAT_PERKS).map(key=>[key,statPerkValue(key,statTier(state,key))]));
}

// 구간별 설명 한 줄. 구간 0 이하는 빈 문자열.
export function statPerkText(key,tier) {
  const value=statPerkValue(key,tier);
  return value ? STAT_PERKS[key].name+' · '+STAT_PERKS[key].text(value) : '';
}
