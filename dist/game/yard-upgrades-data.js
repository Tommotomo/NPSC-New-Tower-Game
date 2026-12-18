// 뒤뜰 편의 증축 (2순위 · 13종 설비 데이터 · 가격 상수 · 검증)
// 순환 참조를 막기 위해 kitchen-data.js만 참조하고, yard · ranch · kitchen · gate-notes가 이 모듈을 가져다 쓴다.
// 가격 기준선: 실제 플레이 페이스(1,700턴 ≈ 금화 1닢 = 100은화) 기준 2은화 ~ 15은화 (합계 81은화).
import {KITCHEN_REGIONS,REGION_PANTRY} from './kitchen-data.js';

export const RANCH_AGING_SLOTS_BASE = 6;
export const RANCH_AGING_SLOTS_TIER1 = 9;
export const RANCH_AGING_SLOTS_MAX = 12;

export const KITCHEN_STOVES_BASE_MAX = 3;
export const KITCHEN_STOVES_TIER1 = 4;
export const KITCHEN_STOVES_UPGRADED_MAX = 5;
export const KITCHEN_SERVINGS_BASE_MAX = 3;
export const KITCHEN_SERVINGS_TIER1 = 4;
export const KITCHEN_SERVINGS_UPGRADED_MAX = 5;

export const PORCH_TRAY_BASE_MAX = 5;
export const PORCH_TRAY_UPGRADED_MAX = 10;

export const COMPOST_SPEC = Object.freeze({
  1: Object.freeze({tier:1, id:'item.ranch.manure', name:'잘 삭은 말 거름', boostMin:12*60, bonusQty:1}),
  2: Object.freeze({tier:2, id:'item.ranch.rich-compost', name:'고급 발효 퇴비', boostMin:18*60, bonusQty:1}),
});

export const APIARY_HONEY_ID = 'item.town.honey-fruit';
export const APIARY_WAX_ID = 'item.town.beeswax';

export const PANTRY_SUB_DELIVERY_COST = 50;
export const PANTRY_SUB_COOLDOWN_DAYS = 3;
export const PANTRY_SUB_MAX_TOWNS = 3;
export const PANTRY_SUB_QTY_PER_ITEM = 2;

export const BROKER_PREMIUM_RATE = 0.10;

export const YARD_UPGRADES = Object.freeze([
  // 안채 의상실 2종 (마네킹 단상 증설)
  Object.freeze({
    id:'wardrobe-mannequin-1', group:'wardrobe', name:'마네킹 단상 증설 1단계', cost:350, req:null, tag:'마네킹 4기',
    desc:'의상실 단상에 마네킹을 한 기 더 세운다. 장비 묶음을 네 벌까지 걸어 둘 수 있다.',
  }),
  Object.freeze({
    id:'wardrobe-mannequin-2', group:'wardrobe', name:'마네킹 단상 증설 2단계', cost:700, req:'wardrobe-mannequin-1', tag:'마네킹 5기',
    desc:'단상 끝까지 마네킹을 세운다. 장비 묶음을 다섯 벌까지 걸어 둘 수 있다.',
  }),
  Object.freeze({
    id:'wardrobe-steam-press', group:'wardrobe', name:'증기 다림질 · 재봉틀 개량', cost:500, req:null, tag:'재봉 −25%',
    desc:'재봉틀에 증기 다림판을 붙인다. 모든 의상 재봉 시간이 25% 줄어든다.',
  }),
  // 텃밭 4종
  Object.freeze({
    id:'garden-well', group:'garden', name:'돌우물 & 물길', cost:300, req:null, tag:'자동 물주기',
    desc:'매일 심은 모든 밭 칸에 자동으로 물이 닿아 성장이 6시간(앞장냥 9시간) 앞당겨진다.',
  }),
  Object.freeze({
    id:'garden-compost', group:'garden', name:'발효 퇴비 화단', cost:400, req:null, tag:'성장 단축 · +1수확',
    desc:'목장의 말 거름(−12시간)이나 고급 발효 퇴비(−18시간)를 자라는 밭에 뿌려 성장을 앞당기고 수확량을 1개 늘린다.',
  }),
  Object.freeze({
    id:'garden-apiary', group:'garden', name:'뒤뜰 양봉장', cost:600, req:null, tag:'일일 수확',
    desc:'하루 1회 뒤뜰 양봉장에서 꿀 절임 건과 ×1(꽃 작물 재배 중이면 ×2)과 밀랍 덩어리 ×1을 직접 수확한다.',
  }),
  Object.freeze({
    id:'garden-greenhouse', group:'garden', name:'발레네라식 유리 온실', cost:1200, req:'garden-well', tag:'제철 2배',
    desc:'모든 작물의 제철 수확 기간이 2배(12시간 → 24시간, 무릎냥 추가 시 30시간)로 늘어난다.',
  }),
  // 목장 5종
  Object.freeze({
    id:'ranch-autofeed', group:'ranch', name:'자동 여물통 설비', cost:500, req:null, tag:'자동 급이',
    desc:'가방에 건초·모이가 있으면 수확·일괄 관리 시 먹지 않은 가축에게 자동으로 건초를 나눠 준다.',
  }),
  Object.freeze({
    id:'ranch-incubator', group:'ranch', name:'부화기 보온등', cost:400, req:null, tag:'−25% 시간',
    desc:'공룡·용 알 부화 시간(72→54시간)과 새끼 가축 성장 시간(48→36시간)이 25% 줄어든다.',
  }),
  Object.freeze({
    id:'ranch-aging-1', group:'ranch', name:'숙성고 · 물레 증설 1단계', cost:500, req:null, tag:'6 → 9칸',
    desc:'숙성·압착·직조대 동시 작업 칸을 6칸에서 9칸으로 넓힌다.',
  }),
  Object.freeze({
    id:'ranch-aging-2', group:'ranch', name:'숙성고 · 물레 증설 2단계', cost:1000, req:'ranch-aging-1', tag:'9 → 12칸',
    desc:'숙성·압착·직조대 동시 작업 칸을 9칸에서 12칸으로 넓힌다.',
  }),
  Object.freeze({
    id:'ranch-ship-broker', group:'ranch', name:'전속 납품 수거인 계약', cost:1500, req:null, tag:'납품 수익 ↑',
    desc:'납품 상자 정산에 동행 동료의 흥정 매각 보너스(+10~20%)를 자동 반영하고 +10% 전속 프리미엄을 더한다.',
  }),
  // 주방 · 평상 4종
  Object.freeze({
    id:'kitchen-hearth-1', group:'kitchen', name:'대형 화덕 증설 1단계', cost:400, req:null, tag:'4화구 · 4인분',
    desc:'주방 4번째 화덕을 열고, 한 번에 최대 4인분까지 조리할 수 있게 된다.',
  }),
  Object.freeze({
    id:'kitchen-hearth-2', group:'kitchen', name:'대형 화덕 증설 2단계', cost:800, req:'kitchen-hearth-1', tag:'5화구 · 5인분',
    desc:'주방 5번째 화덕을 열고, 한 번에 최대 5인분까지 조리할 수 있게 된다.',
  }),
  Object.freeze({
    id:'kitchen-pantry-sub', group:'kitchen', name:'도시 식재료 정기 장보기', cost:200, req:null, tag:'배달 50닢/3일',
    desc:'방문한 도시를 최대 3곳 골라 두면, 3일마다 동화 50닢으로 각 도시의 지역 식재료를 2개씩 뒤뜰에서 수령한다.',
  }),
  Object.freeze({
    id:'porch-cupboard', group:'kitchen', name:'고급 다과 찬장', cost:300, req:null, tag:'평상 5→10개',
    desc:'평상 찻상 한 자리에 올려 둘 수 있는 다과 상한이 5개에서 10개로 늘어난다.',
  }),
]);

export const yardUpgradeById = new Map(YARD_UPGRADES.map(u=>[u.id,u]));

export const REGION_PANTRY_BY_TOWN = new Map();
for (const item of REGION_PANTRY) {
  if (!REGION_PANTRY_BY_TOWN.has(item.region)) REGION_PANTRY_BY_TOWN.set(item.region,[]);
  REGION_PANTRY_BY_TOWN.get(item.region).push(item);
}
export const PANTRY_SUB_TOWNS = Object.freeze(
  [...REGION_PANTRY_BY_TOWN.entries()].map(([region,items])=>Object.freeze({
    region,
    name:KITCHEN_REGIONS[region]?.[0] || region,
    continent:KITCHEN_REGIONS[region]?.[1] || '',
    items:Object.freeze(items),
  }))
);
export const pantrySubTownByRegion = new Map(PANTRY_SUB_TOWNS.map(row=>[row.region,row]));

export function hasYardUpgrade(state,id) {
  return Boolean(state?.tower?.yard?.upgrades?.owned?.includes(id));
}
export function ranchAgingSlotCap(state) {
  if (hasYardUpgrade(state,'ranch-aging-2')) return RANCH_AGING_SLOTS_MAX;
  if (hasYardUpgrade(state,'ranch-aging-1')) return RANCH_AGING_SLOTS_TIER1;
  return RANCH_AGING_SLOTS_BASE;
}
export function kitchenMaxStoves(state) {
  if (hasYardUpgrade(state,'kitchen-hearth-2')) return KITCHEN_STOVES_UPGRADED_MAX;
  if (hasYardUpgrade(state,'kitchen-hearth-1')) return KITCHEN_STOVES_TIER1;
  return KITCHEN_STOVES_BASE_MAX;
}
export function kitchenMaxServings(state) {
  if (hasYardUpgrade(state,'kitchen-hearth-2')) return KITCHEN_SERVINGS_UPGRADED_MAX;
  if (hasYardUpgrade(state,'kitchen-hearth-1')) return KITCHEN_SERVINGS_TIER1;
  return KITCHEN_SERVINGS_BASE_MAX;
}
export function porchTrayCap(state) {
  return hasYardUpgrade(state,'porch-cupboard') ? PORCH_TRAY_UPGRADED_MAX : PORCH_TRAY_BASE_MAX;
}

const plain = v=>Boolean(v && typeof v==='object' && !Array.isArray(v));
const ALLOWED_KEYS = new Set(['owned','apiaryDay','pantrySubDay','pantryTowns']);

export function validYardUpgrades(u) {
  if (u===undefined) return true;
  if (!plain(u)) return false;
  if (Object.keys(u).some(k=>!ALLOWED_KEYS.has(k))) return false;
  if (!Array.isArray(u.owned)) return false;
  const ownedSet = new Set();
  for (const id of u.owned) {
    if (typeof id!=='string' || !yardUpgradeById.has(id) || ownedSet.has(id)) return false;
    ownedSet.add(id);
  }
  for (const id of ownedSet) {
    const req = yardUpgradeById.get(id).req;
    if (req && !ownedSet.has(req)) return false;
  }
  if (u.apiaryDay!==undefined && !(Number.isSafeInteger(u.apiaryDay) && u.apiaryDay>=-1)) return false;
  if (u.pantrySubDay!==undefined && !(Number.isSafeInteger(u.pantrySubDay) && u.pantrySubDay>=-1)) return false;
  if (u.pantryTowns!==undefined) {
    if (!Array.isArray(u.pantryTowns) || u.pantryTowns.length>PANTRY_SUB_MAX_TOWNS) return false;
    const seen = new Set();
    for (const region of u.pantryTowns) {
      if (typeof region!=='string' || !pantrySubTownByRegion.has(region) || seen.has(region)) return false;
      seen.add(region);
    }
  }
  return true;
}
