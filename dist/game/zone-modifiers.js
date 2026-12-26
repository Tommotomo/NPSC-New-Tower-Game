// 구역 변조. 탑의 2~20구역(11~200층)에는 저장 칸마다 다른 변조가 하나씩 걸린다.
// 변조는 그 구역의 라운드 전투 규칙을 한쪽은 불리하게, 다른 쪽은 유리하게 비튼다.
// 배치는 저장하지 않는다. 저장 칸 id와 구역 번호로 언제나 같은 변조를 다시 뽑는다(곁방 배치와 같은 방식).
// 저장하는 것은 tower.zoneModifierStart 하나다: 이 번호의 구역부터 변조가 걸린다.
//   새 등반자는 2(11층부터). 변조가 생기기 전의 슬롯은 「지금까지 오른 구역 + 1」이라, 오르던 구역의 규칙은 바뀌지 않는다.
// 탑 변이 재도전(tower-anomalies.js)과는 다른 것이다: 변이는 날마다 열리는 재도전이고, 변조는 구역에 붙은 전투 규칙이다.
// 기획: 프로젝트 문서 claude/ZONE-MODIFIER-PLAN.md
import {TOWER_FLOORS} from './tower-db-data.js';

export const ZONE_MODIFIER_VERSION=1;
export const ZONE_MODIFIER_FIRST=2;
export const ZONE_MODIFIER_NONE=21;

const mod=(id,name,text,fx)=>Object.freeze({id,name,text,fx:Object.freeze(fx)});

// fx 값은 모두 %. 라운드 전투(combat-round.js)가 읽는다.
export const ZONE_MODIFIERS=Object.freeze([
  mod('thin-air','옅은 숨','라운드 안의 회복 −50% (물품 회복은 그대로) · 파티가 받는 피해 −10%',{healPct:-50,partyTakenPct:-10}),
  mod('dull-edge','무딘 날','근접 공격 피해 −20% · 정밀 · 마력 공격 피해 +10%',{attack:{melee:-20,precision:10,arcane:10}}),
  mod('cross-wind','엇바람','정밀 공격 피해 −20% · 근접 · 마력 공격 피해 +10%',{attack:{precision:-20,melee:10,arcane:10}}),
  mod('still-vein','잠든 지맥','마력 공격 피해 −20% · 근접 · 정밀 공격 피해 +10%',{attack:{arcane:-20,melee:10,precision:10}}),
  mod('rising-fury','차오르는 기세','적 피해가 1~4라운드 −10%, 5라운드부터 라운드마다 +10%씩 (최대 +50%)',{enemyEarlyPct:-10,enemyRampPct:10,enemyRampFrom:5,enemyRampMax:50}),
  mod('thick-hide','두꺼운 거죽','적이 받는 피해가 1~2라운드 −30%, 3라운드부터 +10%',{enemyTakenEarlyPct:-30,enemyTakenLatePct:10,enemyTakenUntil:2}),
  mod('pack-hunt','무리 사냥','동료가 받는 피해 +25% · 등반자가 받는 피해 −15%',{companionTakenPct:25,playerTakenPct:-15}),
  mod('frayed-link','풀린 매듭','연계 게이지 획득 −50% · 등반자 피해 +10%',{gaugePct:-50,playerDamagePct:10}),
]);

const byId=new Map(ZONE_MODIFIERS.map(row=>[row.id,row]));
export const zoneModifierById=id=>byId.get(id) || null;

const zoneOfFloor=new Map(TOWER_FLOORS.map(row=>[row.floor,row.zoneId]));
const zoneNumber=zoneId=>Number(String(zoneId || '').replace(/^Z0?/u,'')) || 0;

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}
function generator(seed) {
  let a=seed>>>0;
  return ()=>{
    a=(a+0x6D2B79F5)>>>0;
    let t=a;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

// 저장 칸 하나의 구역 → 변조 배치. 여덟 가지를 섞은 주머니에서 차례로 꺼내고, 이웃한 두 구역이 같은 변조가 되지 않게 한다.
// 첫 구역(1~10층)은 변조가 없다.
const layouts=new Map();
export function zoneModifierLayout(slotId) {
  const key=String(slotId ?? '');
  if (layouts.has(key)) return layouts.get(key);
  const random=generator(hashSeed(key+'/zone-modifiers'));
  const layout={};
  let bag=[],previous=null;
  for (let zone=2;zone<=20;zone++) {
    if (!bag.length) {
      bag=ZONE_MODIFIERS.map(row=>row.id);
      for (let i=bag.length-1;i>0;i--) {const j=Math.floor(random()*(i+1));[bag[i],bag[j]]=[bag[j],bag[i]];}
      // 주머니를 새로 채웠을 때 맨 위가 바로 앞 구역과 같으면 맨 아래로 돌린다.
      if (bag[bag.length-1]===previous) bag.unshift(bag.pop());
    }
    previous=bag.pop();
    layout['Z'+String(zone).padStart(2,'0')]=previous;
  }
  Object.freeze(layout);
  if (layouts.size>64) layouts.clear();
  layouts.set(key,layout);
  return layout;
}

export const validZoneModifierStart=n=>Number.isInteger(n) && n>=ZONE_MODIFIER_FIRST && n<=ZONE_MODIFIER_NONE;

// 예전 슬롯의 시작 구역: 가장 높이 오른 층이 속한 구역의 다음 구역.
export function zoneModifierStartAfter(highestFloor) {
  const reached=zoneNumber(zoneOfFloor.get(highestFloor));
  return Math.min(ZONE_MODIFIER_NONE,Math.max(ZONE_MODIFIER_FIRST,reached+1));
}

// 구역 id로 묻는다(지도·구역 목록용). 시작 구역보다 아래이거나 시작 구역이 적히지 않은 기록은 null.
export function zoneModifierForZone(state,zoneId) {
  const start=state?.tower?.zoneModifierStart,zone=zoneNumber(zoneId);
  if (!validZoneModifierStart(start) || zone<start) return null;
  return zoneModifierById(zoneModifierLayout(state.id)[zoneId]);
}

// 이 기록의 그 층에 걸린 변조. 바깥 던전(site)과 0층은 null.
export function zoneModifier(state,floor=state?.tower?.activeFloor,site=null) {
  if (site || !(floor>=1)) return null;
  return zoneModifierForZone(state,zoneOfFloor.get(floor));
}
