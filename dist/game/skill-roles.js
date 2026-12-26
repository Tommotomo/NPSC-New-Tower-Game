// 직업 기술의 전투 역할(탱커·딜러·힐러·보조) 표.
// 기술 데이터(job-catalog.js)는 역할과 세부형만 갖고, 계수·회복률·비용은 이 표 한 곳에서 정한다.
// 기획: claude/SKILL-ROLE-PLAN.md · 기술별 목록: claude/SKILL-ROLE-LIST.md

export const SKILL_ROLE_VERSION=1;
export const HEALER_GUARD_ID='healer-guard';

export const ROLE_LABEL=Object.freeze({tank:'탱커',dealer:'딜러',healer:'힐러',support:'보조'});
export const STYLE_LABEL=Object.freeze({
  charge:'돌격',snipe:'저격',arcane:'술법',assassin:'암살',
  grapple:'제압',drone:'지속',pierce:'파쇄',breaker:'차단',
  protect:'대신 맞기',shield:'보호막',taunt:'도발',evade:'회피',
  heal:'회복',haste:'시간 회복',regen:'재생',delay:'지연 회복',
  expose:'약화',rally:'강화',bind:'약화',slow:'약화',buff:'강화',seal:'약화',interrupt:'약화',gauge:'강화',poison:'약화',supply:'강화',
});
export const ATTACK_KIND=Object.freeze({melee:'근접',precision:'정밀',arcane:'마력'});
export const ATTACK_STATS=Object.freeze({melee:['STR','VIT'],precision:['DEX','LUK'],arcane:['INT','WIS']});
// 수련 주 능력치가 공격 보조 스탯인 딜러 갈래(스펠 브레이커=WIS, 소환사=LUK)는
// 해당 공격 계통의 두 능력치 중 높은 값을 주(×1.5), 낮은 값을 보조(÷3)로 계산한다.
export const FLEX_STAT_BRANCHES=Object.freeze({spellbreaker:'arcane',summoner:'precision'});
export const TIER_LABEL=Object.freeze({1:'기본직',2:'전문직',3:'각성 1차',4:'각성 2차',5:'각성 3차'});

export function flexAttackFor(branchId,skillId=null) {
  if (branchId && Object.hasOwn(FLEX_STAT_BRANCHES,branchId)) return FLEX_STAT_BRANCHES[branchId];
  if (typeof skillId==='string') {
    const prefix=skillId.split('-')[0];
    if (Object.hasOwn(FLEX_STAT_BRANCHES,prefix)) return FLEX_STAT_BRANCHES[prefix];
  }
  return null;
}

// 단계(1 기본직 · 2 전문직 · 3~5 각성 1~3차)마다의 값
const DEALER=[1.6,1.9,2.2,2.5,2.8];
const DEALER_HYBRID=[1.5,1.75,2.0,2.25,2.5];    // 제압(그래플러): 1R 속박(적 피해 −15%)
const DEALER_DOT=[1.3,1.5,1.7,1.9,2.1];         // 지속(인형사): 직격 + 태엽새 지속 피해
const DEALER_TACTICAL=[1.55,1.85,2.15,2.4,2.65]; // 파쇄(대장장이)·차단(스펠 브레이커)
const LOW=[1.0,1.1,1.2,1.3,1.4];          // 탱커의 피해 (직접 공격 B×1.0보다 낮지 않게)
const SUPPORT=[1.2,1.35,1.5,1.65,1.8];   // 보조의 피해 (혼자서도 싸울 수 있게, 딜러보다는 낮게)
const HEAL=[20,25,30,35,40];               // 힐러 회복률(최대 HP %)
const GUARD=[1.4,1.5,1.6,1.7,1.8];         // 힐러 호신기
const RALLY=[1.5,1.6,1.75,1.9,2.0];
const GAUGE=[20,25,30,35,40];
const TURNS=[1,1,2,2,2];
export const PARTY_HEAL_SCALE=0.6;
export const HEALER_GUARD_DRAIN=0.25;
export const DOT_SCALE=0.4;
export const DEALER_DOT_SCALE=0.35;

// 갈래 특성. 전직한 갈래마다 역할군에 딸린 두 특성 가운데 하나를 고른다(기획: claude/BRANCH-TRAIT-PLAN.md).
// 한쪽은 직접 피해 쪽으로, 다른 쪽은 갈래의 부가 효과 쪽으로 기운다. 수치는 applyTrait 한 곳에서 정한다.
export const BRANCH_TRAIT_VERSION=1;
const trait=(id,name,text)=>Object.freeze({id,name,text});
export const BRANCH_TRAITS=Object.freeze({
  dealer:Object.freeze([
    trait('burst','한 점 돌파','기술 계수 +0.25 · 기술을 쓴 라운드에 적 반격이 줄지 않는다'),
    trait('flow','흐름 타기','기술 계수 −0.2 · 갈래 효과 강화 (조건부 배율 +0.2 이상 · 속박 2라운드 · 지속 피해 강화 · 반격 경감 +25%p)'),
  ]),
  tank:Object.freeze([
    trait('wall','버팀목','자신이 받는 피해 경감 50% → 60% · 기술 계수 −0.2'),
    trait('thorn','되받아치기','기술 계수 +0.4 · 자신이 받는 피해 경감 50% → 35%'),
  ]),
  healer:Object.freeze([
    trait('mercy','돌봄','회복률 +8%p · 호신기 계수 −0.3'),
    trait('smite','징벌','호신기 계수 +0.4 · 호신기 흡수 25% → 40% · 회복률 −5%p'),
  ]),
  support:Object.freeze([
    trait('lead','뒤에서 밀기','기술 계수 −0.3 · 갈래 효과 강화 (약화 +1라운드 · 동료 배율 +0.25 · 게이지 +10 · 지속 피해 강화)'),
    trait('strike','같이 치기','기술 계수 +0.4 · 갈래 효과 약화 (약화 −1라운드 · 동료 배율 −0.25 · 게이지 −10 · 지속 피해 약화)'),
  ]),
});
export const branchTraitsFor=role=>BRANCH_TRAITS[role] || [];
export const branchTraitById=(role,id)=>branchTraitsFor(role).find(row=>row.id===id) || null;

const r2=x=>Math.round(x*100)/100;
// 특성이 역할 값에 얹는 변화. 특성이 없거나 그 역할의 특성이 아니면 그대로 돌려준다.
function applyTrait(spec,id) {
  if (!id || !branchTraitById(spec.role,id)) return spec;
  spec.trait=id;
  const e=spec.effect;
  if (id==='burst') {spec.mult=r2(spec.mult+0.25);spec.staggers=false;}
  else if (id==='flow') {
    spec.mult=r2(spec.mult-0.2);
    if (['snipe','assassin','breaker'].includes(spec.style)) e.mult=r2(e.mult+(spec.style==='snipe' ? 0.2 : 0.25));
    else if (spec.style==='grapple') {e.pct=25;e.turns=2;}
    else if (spec.style==='drone') e.scale=0.5;
    else spec.staggerCut=Math.min(0.75,spec.staggerCut+0.25);
  } else if (id==='wall') {spec.mult=r2(spec.mult-0.2);spec.guardCut=0.6;}
  else if (id==='thorn') {spec.mult=r2(spec.mult+0.4);spec.guardCut=0.35;}
  else if (id==='mercy') spec.healPct+=8;
  else if (id==='smite') spec.healPct-=5;
  else if (id==='lead' || id==='strike') {
    const up=id==='lead';
    spec.mult=r2(spec.mult+(up ? -0.3 : 0.4));
    if (e?.type==='status') {e.turns=Math.max(1,e.turns+(up ? 1 : -1));spec.turns=e.turns;}
    else if (e?.type==='dot') e.scale=up ? 0.55 : 0.3;
    else if (e?.type==='rally') e.mult=spec.style==='buff' ? r2(Math.max(1.05,e.mult+(up ? 0.1 : -0.05))) : r2(Math.max(1.1,e.mult+(up ? 0.25 : -0.25)));
    else if (e?.type==='gauge') e.amount=Math.max(5,e.amount+(up ? 10 : -10));
    else if (e?.type==='supply') {e.amount=Math.max(5,e.amount+(up ? 5 : -5));e.mult=r2(Math.max(1.05,e.mult+(up ? 0.15 : -0.1)));}
  }
  return spec;
}

const idx=tier=>Math.min(5,Math.max(1,Number(tier)||1))-1;
const fmt=x=>{const t=x.toFixed(2).replace(/0+$/,'');return t.endsWith('.')?t+'0':t;};

// combat: {role,style} · tier: 1~5 · bonus: 개척기·이능 응용으로 더해지는 계수 · trait: 갈래 특성 id
export function roleSpec(combat,tier,{bonus=0,trait=null}={}) {
  const i=idx(tier),role=combat?.role,style=combat?.style;
  const turns=TURNS[i];
  const spec={role,style,tier:i+1,mult:0,healPct:0,party:false,mpCost:3,cooldown:1,turns,
    staggers:role!=='tank',staggerCut:style==='charge'?0.5:0.25,interrupts:false,ignoresEnv:false,guard:false,effect:null};
  if (role==='dealer') {
    const table=style==='grapple'?DEALER_HYBRID:style==='drone'?DEALER_DOT:(style==='pierce'||style==='breaker')?DEALER_TACTICAL:DEALER;
    spec.mult=table[i]+bonus;
    spec.cooldown=i===4?2:1;
    if (style==='charge') spec.interrupts=true;
    if (style==='arcane') spec.ignoresEnv=true;
    if (style==='snipe') spec.effect={type:'exposed',mult:1.25};
    if (style==='assassin') spec.effect={type:'execute',mult:1.5,otherwise:0.85};
    if (style==='grapple') spec.effect={type:'status',tag:'bind',pct:15,turns:1};
    if (style==='drone') spec.effect={type:'dot',tag:'drone',turns:turns+1,scale:DEALER_DOT_SCALE};
    if (style==='pierce') {spec.interrupts=true;spec.effect={type:'pierce'};}
    if (style==='breaker') {spec.interrupts=true;spec.effect={type:'special',mult:1.2};}
  } else if (role==='tank') {
    spec.mult=LOW[i]+bonus;spec.mpCost=2;spec.guard=true;spec.guardCut=0.5;
    spec.effect={type:style==='shield'?'shield':style,pct:style==='shield'?15:undefined,turns:1};
    if (i>=3) spec.partyShield={pct:i===3?20:30,turns:2};
  } else if (role==='healer') {
    spec.healPct=HEAL[i]+Math.round(bonus*20);spec.mpCost=4;
    spec.party=i>=3;spec.cooldown=spec.party?2:1;
    spec.effect={type:style,...(style==='regen'?{pct:30}:style==='delay'?{pct:50}:{})};
  } else if (role==='support') {
    spec.mult=SUPPORT[i]+bonus;
    const e={
      expose:{type:'status',tag:'expose',turns},
      bind:{type:'status',tag:'bind',pct:25,turns},
      slow:{type:'status',tag:'slow',turns},
      seal:{type:'status',tag:'seal',turns},
      interrupt:{type:'status',tag:'seal',turns,interrupt:true},
      drone:{type:'dot',tag:'drone',turns:turns+1},
      poison:{type:'dot',tag:'poison',turns:turns+1},
      rally:{type:'rally',mult:RALLY[i]},
      buff:{type:'rally',mult:1+(10+5*(i+1))/100},
      gauge:{type:'gauge',amount:GAUGE[i]},
      supply:{type:'supply',amount:Math.floor(GAUGE[i]/2),mult:1.25},
    }[style];
    spec.effect=e||null;
    if (style==='interrupt') spec.interrupts=true;
  }
  return applyTrait(spec,trait);
}

export function healerGuardSpec(tier,{bonus=0,trait=null}={}) {
  const i=idx(tier);
  const tilt=trait==='mercy' ? -0.3 : trait==='smite' ? 0.4 : 0;
  return {role:'healer-guard',style:'guard',tier:i+1,mult:r2(GUARD[i]+bonus+tilt),healPct:0,party:false,mpCost:2,cooldown:1,turns:1,
    staggers:true,staggerCut:0.25,interrupts:false,ignoresEnv:false,guard:false,...(tilt?{trait}:{}),
    effect:{type:'drain',pct:trait==='smite' ? 40 : HEALER_GUARD_DRAIN*100}};
}

export const HEALER_GUARD_NAMES=Object.freeze({priest:'정화의 일격',alchemist:'쓴 약병 던지기',merchant:'프라이팬 후려치기'});

export function baseFormula(attack,{flexStat=false}={}) {
  const [main,sub]=ATTACK_STATS[attack]||ATTACK_STATS.melee;
  if (flexStat) return 'B = 4 + max('+main+','+sub+')×1.5 + min('+main+','+sub+')÷3';
  return 'B = 4 + '+main+'×1.5 + '+sub+'÷3';
}

export function baseValue(attack,stats,{flexStat=false}={}) {
  const [main,sub]=ATTACK_STATS[attack]||ATTACK_STATS.melee;
  const a=stats?.[main]??0,b=stats?.[sub]??0;
  const hi=flexStat?Math.max(a,b):a,lo=flexStat?Math.min(a,b):b;
  return 4+Math.floor(hi*1.5)+Math.floor(lo/3);
}

export function roleHeading(spec) {
  if (spec.role==='healer-guard') return '힐러 호신기';
  const role=ROLE_LABEL[spec.role]||'';
  const style=STYLE_LABEL[spec.style];
  return spec.role==='tank'||spec.role==='healer' ? role : role+(style?'('+style+')':'');
}

// 효과 한 줄. B는 지속 피해 계산에 쓴다(없으면 계산식만).
export function effectText(spec,B=null) {
  const main=effectMain(spec,B);
  if (!spec.staggers) return main;
  return [main,'이번 라운드 적 반격 −'+Math.round(spec.staggerCut*100)+'%'].filter(Boolean).join(' · ');
}

function effectMain(spec,B) {
  const e=spec.effect,t=spec.turns;
  if (spec.role==='dealer') {
    if (spec.style==='drone' && e?.type==='dot') {
      const scale=e.scale ?? DEALER_DOT_SCALE;
      return '태엽새 '+e.turns+'라운드 (라운드마다 B × '+scale+(B!=null?' = '+dotAmount(B,scale):'')+' 지속 피해)';
    }
    return ({charge:'강공 차단',snipe:'노출된 적에게 ×'+fmt(e?.mult ?? 1.25),arcane:'환경 보정 무시',
      assassin:'노출·기절한 적에게 ×'+fmt(e?.mult ?? 1.5)+', 아니면 ×0.85',
      grapple:'적 속박 '+(e?.turns ?? 1)+'라운드 (적 피해 −'+(e?.pct ?? 15)+'%)',
      pierce:'강공 차단 · 적 방어 태세 경감 무시',
      breaker:'강공 차단 · 특수 행동 중인 적에게 ×'+fmt(e?.mult ?? 1.2)})[spec.style]||'';
  }
  if (spec.role==='healer-guard') return '준 피해의 '+(e?.pct ?? 25)+'% 자기 HP 회복';
  if (spec.role==='tank') {
    const own='자신 받는 피해 −'+Math.round((spec.guardCut ?? 0.5)*100)+'%';
    const main=({protect:'적이 노린 동료 대신 맞기',taunt:'적 공격을 자신에게 끌어옴',evade:'적이 노린 아군 공격 1회 회피',
      shield:spec.partyShield?'':'파티 보호막 15% (1라운드)'})[spec.style];
    return [own,main,spec.partyShield?'파티 보호막 '+spec.partyShield.pct+'% ('+spec.partyShield.turns+'라운드)':''].filter(Boolean).join(' · ');
  }
  if (spec.role==='healer') return ['피해 없음',({haste:'동료 기술 대기 −1',regen:'다음 라운드 끝 같은 양의 30% 추가 회복',
    delay:'다음 라운드 끝 같은 양의 50% 추가 회복'})[spec.style]].filter(Boolean).join(' · ');
  if (!e) return '';
  if (e.type==='status') return ({expose:'적 노출 '+t+'라운드 (받는 피해 ×1.25)',bind:'적 속박 '+t+'라운드 (적 피해 −25%)',
    slow:'적 둔화 '+t+'라운드 (선제 행동을 아군 뒤로)',seal:e.interrupt?'적 강공 차단 · 봉인 '+t+'라운드':'적 봉인 '+t+'라운드 (특수 행동 → 일반 공격)'})[e.tag];
  if (e.type==='dot') {
    const scale=e.scale ?? DOT_SCALE;
    return (e.tag==='poison'?'독 ':'태엽새 ')+e.turns+'라운드 (라운드마다 B × '+scale+(B!=null?' = '+dotAmount(B,scale):'')+' 지속 피해)';
  }
  if (e.type==='rally') return spec.style==='buff' ? '이번 라운드 동료 공격 +'+Math.round((e.mult-1)*100)+'%' : '이번 라운드 동료 피해 ×'+fmt(e.mult);
  if (e.type==='gauge') return '연계 게이지 +'+e.amount;
  if (e.type==='supply') return '연계 게이지 +'+e.amount+' · 이번 라운드 동료 피해 ×'+fmt(e.mult);
  return '';
}

export function dotAmount(B,scale=DOT_SCALE) {return Math.max(1,Math.floor(B*scale));}

export function formulaText(spec) {
  if (spec.role==='healer') return '회복 = '+(spec.party?'파티 전원':'대상')+' 최대 HP × ('+spec.healPct+'% + WIS÷5 %p)'+(spec.party?' × '+PARTY_HEAL_SCALE:'');
  return '피해 = B × '+fmt(spec.mult);
}

export function healAmountFor(spec,maximum,wis) {
  if (!(maximum>0)) return 0;
  const pct=spec.healPct+Math.floor((wis??0)/5);
  return Math.max(1,Math.round(maximum*pct/100*(spec.party?PARTY_HEAL_SCALE:1)));
}

export function costText(spec,{mpCost=spec.mpCost,cooldown=spec.cooldown}={}) {
  return 'MP '+mpCost+' · 대기 '+cooldown+'라운드';
}

// 화면 설명. attack: melee·precision·arcane · stats/maxHp가 있으면 「지금」 값을 붙인다.
export function describeRoleSkill(spec,{attack='melee',stats=null,maxHp=null,mpCost,cooldown,flexStat=false}={}) {
  const B=stats?baseValue(attack,stats,{flexStat}):null;
  const heal=spec.role==='healer';
  const now=heal ? (maxHp>0?healAmountFor(spec,maxHp,stats?.WIS):null) : (B!=null?Math.max(1,Math.round(B*spec.mult)):null);
  return {
    heading:roleHeading(spec),
    kind:heal?'회복':ATTACK_KIND[attack]+' 공격',
    formula:formulaText(spec),
    base:heal?null:baseFormula(attack,{flexStat}),
    baseNow:B,
    now,
    effect:effectText(spec,B),
    cost:costText(spec,{mpCost,cooldown}),
  };
}

// 전투 밖(현장)에서 썼을 때의 효과. job-system.js 현장 사용 규칙과 같은 숫자.
export function fieldText(effect,power=1) {
  const p=power;
  return ({insight:'관찰 단서가 있는 층을 바로 해결(경험치 +'+5*p+'), 아니면 다음 문지방 판정 +'+p,
    focus:'마무리할 층을 바로 해결(경험치 +'+5*p+'), 아니면 다음 문지방 판정 +'+p,
    recover:'HP +'+6*p,
    guard:'다음 문지방 판정 +'+p+' · 적용 시 HP 최대 +'+2*p,
    rally:'다음 문지방 판정 +'+p+' · 적용 시 MP 최대 +'+2*p})[effect]||'';
}

// 직업 데이터의 기술 한 줄을 화면 설명으로. tier가 없으면 기술 종류로 정한다.
export function catalogSkillSpec(skill,tier) {
  return roleSpec(skill?.combat,tier);
}
