// 뒤뜰 편의 증축 행동 (설비 구매 · 양봉장 수확 · 도시 식재료 정기 장보기)
import {
  APIARY_HONEY_ID,
  APIARY_WAX_ID,
  KITCHEN_STOVES_TIER1,
  KITCHEN_STOVES_UPGRADED_MAX,
  PANTRY_SUB_COOLDOWN_DAYS,
  PANTRY_SUB_DELIVERY_COST,
  PANTRY_SUB_MAX_TOWNS,
  PANTRY_SUB_QTY_PER_ITEM,
  PANTRY_SUB_TOWNS,
  YARD_UPGRADES,
  hasYardUpgrade,
  pantrySubTownByRegion,
  yardUpgradeById,
} from './yard-upgrades-data.js';
import {formatMoney} from './currency.js';
import {gardenCropBySeed} from './yard-data.js';
import {yardBlock} from './yard.js';
import {autoFeedRanch,ranchBlock,ranchOpen} from './ranch.js';
import {initialKitchen} from './kitchen-meal.js';
import {backyardDay} from './world-clock.js';

const LOG_LIMIT = 20;
const today = state=>backyardDay(state?.clock);

function ensureUpgrades(state) {
  const y = state?.tower?.yard;
  if (!y || typeof y!=='object') throw new Error('뒤뜰이 아직 열리지 않았어.');
  if (!y.upgrades || typeof y.upgrades!=='object') y.upgrades = {owned:[]};
  if (!Array.isArray(y.upgrades.owned)) y.upgrades.owned = [];
  return y.upgrades;
}

function logYard(state,text) {
  const y = state?.tower?.yard;
  if (y && Array.isArray(y.log)) {
    y.log.unshift(String(text).slice(0,240));
    y.log.length = Math.min(y.log.length,LOG_LIMIT);
  }
  return text;
}

function addItem(state,id,qty) {
  const next = (state.items?.[id] || 0) + qty;
  if (!Number.isSafeInteger(next)) throw new Error('가방이 가득 찼어.');
  state.items ??= {};
  state.items[id] = next;
}

export function yardUpgradeList(state,group=null) {
  const coins = state?.field?.coins ?? 0;
  const gBlock = yardBlock(state);
  const rBlock = ranchBlock(state);
  return YARD_UPGRADES
    .filter(u=>!group || u.group===group)
    .map(u=>{
      const owned = hasYardUpgrade(state,u.id);
      const reqItem = u.req ? yardUpgradeById.get(u.req) : null;
      const reqMet = !u.req || hasYardUpgrade(state,u.req);
      const areaBlock = u.group==='ranch' ? (rBlock || gBlock) : gBlock;
      let blockReason = '';
      if (owned) blockReason = '이미 완공된 설비야.';
      else if (areaBlock) blockReason = areaBlock;
      else if (!reqMet) blockReason = `먼저 「${reqItem?.name || u.req}」을(를) 지어야 해.`;
      else if (coins < u.cost) blockReason = `${formatMoney(u.cost)}이 필요해.`;
      return {
        ...u,
        owned,
        reqMet,
        reqName:reqItem?.name || '',
        canBuy:!blockReason,
        blockReason,
      };
    });
}

export function buyYardUpgrade(state,id) {
  const u = yardUpgradeById.get(id);
  if (!u) throw new Error('알 수 없는 뒤뜰 증축 설비야.');
  const gBlock = yardBlock(state);
  if (gBlock) throw new Error(gBlock);
  if (u.group==='ranch') {
    const rBlock = ranchBlock(state);
    if (rBlock) throw new Error(rBlock);
  }
  const bucket = ensureUpgrades(state);
  if (bucket.owned.includes(id)) throw new Error('이미 완공된 설비야.');
  if (u.req && !bucket.owned.includes(u.req)) {
    const reqName = yardUpgradeById.get(u.req)?.name || u.req;
    throw new Error(`먼저 「${reqName}」을(를) 지어야 해.`);
  }
  const coins = state.field?.coins ?? 0;
  if (coins < u.cost) throw new Error(`${formatMoney(u.cost)}이 필요해.`);

  state.field.coins -= u.cost;
  bucket.owned.push(id);

  let noteExtra = '';
  if (id==='kitchen-hearth-1' || id==='kitchen-hearth-2') {
    const y = state.tower.yard;
    if (!y.kitchen || typeof y.kitchen!=='object') y.kitchen = initialKitchen();
    const target = id==='kitchen-hearth-2' ? KITCHEN_STOVES_UPGRADED_MAX : KITCHEN_STOVES_TIER1;
    while (y.kitchen.stoves.length < target) y.kitchen.stoves.push(null);
    noteExtra = ` · 화덕 ${y.kitchen.stoves.length}칸 · 최대 ${target}인분 개방`;
  } else if (id==='ranch-autofeed' && ranchOpen(state)) {
    const fed = autoFeedRanch(state);
    if (fed > 0) noteExtra = ` · 즉시 ${fed}마리 자동 급이 완료`;
  } else if (id==='kitchen-pantry-sub') {
    const available = availablePantrySubTowns(state);
    if (!bucket.pantryTowns?.length && available.length) {
      bucket.pantryTowns = available.slice(0,PANTRY_SUB_MAX_TOWNS).map(t=>t.region);
    }
  }

  return logYard(state,`뒤뜰 증축 완공 · 「${u.name}」 (${formatMoney(u.cost)})${noteExtra}`);
}

// ------------------------------------------------------------------ 양봉장 (garden-apiary)

export function hasFlowerCropPlanted(state) {
  const plots = state?.tower?.yard?.plots || [];
  return plots.some(p=>p?.seed && gardenCropBySeed.get(p.seed)?.shape==='flower');
}

export function apiaryStatus(state) {
  const owned = hasYardUpgrade(state,'garden-apiary');
  if (!owned) return {owned:false,canHarvest:false,doneToday:false,flowerBonus:false,honeyQty:1,waxQty:1,blockReason:'뒤뜰 양봉장을 먼저 지어야 해.'};
  const d = today(state);
  const doneToday = state?.tower?.yard?.upgrades?.apiaryDay === d;
  const flowerBonus = hasFlowerCropPlanted(state);
  const honeyQty = flowerBonus ? 2 : 1;
  const gBlock = yardBlock(state);
  const blockReason = gBlock || (doneToday ? '오늘은 이미 양봉장에서 꿀과 밀랍을 거뒀어.' : '');
  return {owned:true,canHarvest:!blockReason,doneToday,flowerBonus,honeyQty,waxQty:1,blockReason};
}

export function harvestApiary(state) {
  const st = apiaryStatus(state);
  if (!st.owned) throw new Error(st.blockReason);
  if (st.blockReason) throw new Error(st.blockReason);
  const bucket = ensureUpgrades(state);
  addItem(state,APIARY_HONEY_ID,st.honeyQty);
  addItem(state,APIARY_WAX_ID,st.waxQty);
  bucket.apiaryDay = today(state);
  const bonus = st.flowerBonus ? ' (꽃 작물 보너스!)' : '';
  return logYard(state,`뒤뜰 양봉장 수확 · 꿀 절임 건과 ×${st.honeyQty} · 밀랍 덩어리 ×${st.waxQty}${bonus}`);
}

// ------------------------------------------------------------------ 도시 식재료 정기 장보기 (kitchen-pantry-sub)

export function availablePantrySubTowns(state) {
  const visited = new Set(state?.visited || []);
  if (state?.place) visited.add(state.place);
  return PANTRY_SUB_TOWNS.filter(t=>visited.has(t.region));
}

export function pantrySubView(state) {
  const owned = hasYardUpgrade(state,'kitchen-pantry-sub');
  const available = availablePantrySubTowns(state);
  const availSet = new Set(available.map(t=>t.region));
  const selected = (state?.tower?.yard?.upgrades?.pantryTowns || []).filter(r=>availSet.has(r));
  const lastDay = state?.tower?.yard?.upgrades?.pantrySubDay ?? -1;
  const d = today(state);
  const daysLeft = lastDay < 0 ? 0 : Math.max(0,PANTRY_SUB_COOLDOWN_DAYS - (d - lastDay));
  const coins = state?.field?.coins ?? 0;
  const gBlock = yardBlock(state);
  let blockReason = '';
  if (!owned) blockReason = '도시 식재료 정기 장보기를 먼저 개설해 줘.';
  else if (gBlock) blockReason = gBlock;
  else if (!selected.length) blockReason = '배달받을 방문 도시를 1~3곳 골라 줘.';
  else if (daysLeft > 0) blockReason = `다음 정기 배달까지 ${daysLeft}일 남았어.`;
  else if (coins < PANTRY_SUB_DELIVERY_COST) blockReason = `동화 ${PANTRY_SUB_DELIVERY_COST}닢이 필요해.`;
  return {
    owned,
    available,
    selected,
    maxTowns:PANTRY_SUB_MAX_TOWNS,
    cost:PANTRY_SUB_DELIVERY_COST,
    cooldownDays:PANTRY_SUB_COOLDOWN_DAYS,
    daysLeft,
    canDeliver:!blockReason,
    blockReason,
  };
}

export function togglePantrySubTown(state,region) {
  const gBlock = yardBlock(state);
  if (gBlock) throw new Error(gBlock);
  if (!hasYardUpgrade(state,'kitchen-pantry-sub')) throw new Error('도시 식재료 정기 장보기를 먼저 개설해 줘.');
  const town = pantrySubTownByRegion.get(region);
  if (!town) throw new Error('정기 장보기 대상 도시가 아니야.');
  const available = new Set(availablePantrySubTowns(state).map(t=>t.region));
  if (!available.has(region)) throw new Error(`${town.name}에 한 번 이상 방문해야 선택할 수 있어.`);
  const bucket = ensureUpgrades(state);
  const cur = (bucket.pantryTowns || []).filter(r=>available.has(r));
  const idx = cur.indexOf(region);
  if (idx >= 0) {
    cur.splice(idx,1);
    bucket.pantryTowns = cur;
    return `정기 장보기에서 ${town.name}을(를) 뺐다 (${cur.length}/${PANTRY_SUB_MAX_TOWNS}).`;
  }
  if (cur.length >= PANTRY_SUB_MAX_TOWNS) throw new Error(`정기 장보기는 최대 ${PANTRY_SUB_MAX_TOWNS}개 도시까지 고를 수 있어.`);
  bucket.pantryTowns = [...cur,region];
  return `정기 장보기에 ${town.name}을(를) 추가했다 (${bucket.pantryTowns.length}/${PANTRY_SUB_MAX_TOWNS}).`;
}

export function deliverPantrySub(state) {
  const view = pantrySubView(state);
  if (view.blockReason) throw new Error(view.blockReason);
  const bucket = ensureUpgrades(state);
  state.field.coins -= PANTRY_SUB_DELIVERY_COST;
  const gained = [];
  for (const region of view.selected) {
    const town = pantrySubTownByRegion.get(region);
    if (!town) continue;
    for (const item of town.items) {
      addItem(state,item.id,PANTRY_SUB_QTY_PER_ITEM);
      gained.push(`${item.name} ×${PANTRY_SUB_QTY_PER_ITEM}`);
    }
  }
  bucket.pantrySubDay = today(state);
  return logYard(state,`정기 식재료 배달 도착 (${formatMoney(PANTRY_SUB_DELIVERY_COST)}) · ${gained.join(' · ')}`);
}
