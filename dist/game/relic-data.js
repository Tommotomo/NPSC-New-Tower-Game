// 아티팩트 전투 고유 효과. 구역 보스 보상으로 만드는 아티팩트 20종(연구실 · 액세서리 칸)이 저마다 하나씩 가진다.
// 액세서리 칸은 하나라서 등반자는 한 번에 한 가지 효과만 고른다. 능력치는 그대로 붙는다.
// 효과는 라운드 전투에만 쓰이고, 수치는 이 표 한 곳에서 정한다.
// 이 파일은 다른 게임 모듈을 불러오지 않는다. 기획: 프로젝트 문서 claude/RELIC-EFFECT-PLAN.md

export const RELIC_EFFECT_VERSION=1;

const relic=(key,type,value,label,text)=>Object.freeze({id:'item.lab.'+key,type,value,label,text});

// type: 라운드 전투가 읽는 효과 갈래 · value: 그 갈래의 수치(%) · label: 라운드 기록에 뜨는 이름 · text: 설명 문장
export const RELIC_EFFECTS=Object.freeze([
  relic('horn-bell','preempt',30,'종소리 경고','적의 선제 행동이 파티에 주는 피해 −30%'),
  relic('wheel-charm','gauge',8,'물레 돌리기','등반자가 기술을 쓴 라운드마다 연계 게이지 +8'),
  relic('fork-pendant','brace',25,'지반 읽기','적의 강공과 지형 공격이 파티에 주는 피해 −25%'),
  relic('wick-lantern','exposed',15,'비추는 심지','노출된 적에게 등반자가 주는 피해 +15%'),
  relic('anvil-seal','burn',30,'달군 쇠','기본 공격이 화상을 남긴다 (이번 라운드와 다음 라운드 끝에 기본 피해의 30%)'),
  relic('tide-lamp-charm','tide',20,'밀물 장막','교전 첫 라운드에 파티 보호막 20% (2라운드)'),
  relic('stormfeather-brooch','opening',40,'첫 낙뢰','교전 첫 라운드에 등반자 피해 +40%'),
  relic('last-molar-pendant','bulwark',10,'박힌 쐐기','방어 태세와 방호 기술의 받는 피해 경감 +10%p (최대 60%)'),
  relic('noon-eye-monocle','execute',30,'정오의 조준','적 체력이 30% 이하이면 등반자 피해 +30%'),
  relic('returner-signet','lastStand',35,'귀환의 맹세','등반자 체력이 40% 이하이면 등반자가 받는 피해 −35%'),
  relic('inverted-compass-charm','reversal',35,'뒤집힌 바늘','등반자 체력이 50% 이하이면 등반자 피해 +35%'),
  relic('keel-whistle-pendant','breath',8,'숨 고르기','방어 태세를 취한 라운드 끝에 최대 체력의 8% 회복'),
  relic('crescent-spool-ring','leech',10,'실 감기','등반자가 준 피해의 10%만큼 체력 회복 (한 번에 최대 체력의 10%까지)'),
  relic('margin-bookmark','plain',30,'여백의 한 줄','기본 공격 피해 +30%'),
  relic('firststep-flint-charm','kindle',25,'옮겨 붙는 불씨','동료 피해 +25%'),
  relic('twoseason-seed-locket','twoSeason',20,'두 철','홀수 라운드에 등반자 피해 +20% · 짝수 라운드에 등반자가 받는 피해 −20%'),
  relic('guest-spoon-pin','ward',25,'덜어 주는 몫','동료가 받는 피해 −25%'),
  relic('star-anchor-earring','anchor',35,'내린 닻','적의 광역 공격이 파티에 주는 피해 −35%'),
  relic('blank-seal-pendant','pristine',25,'흠 없는 인장','등반자 체력이 90% 이상이면 등반자 피해 +25%'),
  relic('firstrain-dewdrop','rain',4,'첫비','라운드 끝마다 파티 전원이 최대 체력의 4% 회복'),
]);

const byId=new Map(RELIC_EFFECTS.map(row=>[row.id,row]));

export const relicEffectById=id=>byId.get(id) || null;

// 등반자가 액세서리 칸에 낀 아티팩트의 효과. 업데이트 전에 대기 중이던 교환을 다시 맞춰 볼 때(legacyRelics)는 없는 것으로 본다.
export function relicEffect(state) {
  if (state?.legacyRelics===true) return null;
  return relicEffectById(state?.field?.equipped?.accessory);
}

// 아이템 설명에 붙이는 한 줄.
export function relicEffectText(id) {
  const row=relicEffectById(id);
  return row ? '전투 고유 효과 「'+row.label+'」: '+row.text+'.' : '';
}
