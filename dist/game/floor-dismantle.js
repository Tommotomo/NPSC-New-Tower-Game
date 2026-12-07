// 층 완료 보상 분해 (DUNGEON-LOOT-PLAN.md 5단계). 대장간이 있는 도시에서, 이웃 구역을 벗어나 현장에서 더 쓸 수 없게 된
// 층 완료 보상 하나를 그 구역의 지역 재료 하나로 돌린다. 나오는 재료는 층 보상마다 정해져 있고(홀수 층은 둘째, 짝수 층은 첫째 재료),
// 수수료는 없다. 연구실 과제의 본보기로 아직 쓰이는 것, 따로 쓰임이 정해진 것, 장착한 한 점은 분해하지 않는다.
// tower-db.js를 직접 가져오지 않는다(순환 참조). 표는 자료 모듈에서, 물품 사양은 loot-catalog.js 창구에서 읽는다.
import {TOWER_FLOORS, TOWER_LOOT, TOWER_ZONES} from './tower-db-data.js';
import {lootSpecByName} from './loot-catalog.js';
import {hasTownBlacksmith} from './town-blacksmith.js';
import {slotsHolding} from './equipment.js';
import {LAB_PROJECTS, labResearched} from './lab-data.js';
import {passiveRewardUses} from './floor-reward-actions.js';
import {guildPurchaseView} from './guild-purchase.js';
import {lootSellPrice} from './loot-price.js';

export const DISMANTLE_ACTION = 'floor-dismantle';
export const DISMANTLE_ZONE_GAP = 2;
const REWARD_ID = /^floor-reward\.(\d{1,3})$/u;
const zoneByOrdinal = new Map(TOWER_ZONES.map(zone => [zone.ordinal, zone]));
const floorRows = new Map(TOWER_FLOORS.map(row => [row.floor, row]));
const floorByNumber = floor => floorRows.get(floor) || null;
const zoneForFloor = floor => TOWER_ZONES.find(zone => zone.id === floorRows.get(floor)?.zoneId) || null;
const towerItemSpec = lootSpecByName;
const materialsByZone = new Map();
function zoneMaterials(zoneId) {
  if (materialsByZone.has(zoneId)) return materialsByZone.get(zoneId);
  const materials = TOWER_LOOT.filter(entry => entry.zoneId === zoneId && entry.acquisitionType === '지역 재료')
    .sort((a, b) => a.id < b.id ? -1 : 1).map(entry => towerItemSpec(entry.name));
  // 물품 사양 창구가 아직 열리지 않았으면 빈 목록을 돌려주고, 기억해 두지 않는다.
  if (materials.some(item => !item)) return [];
  materialsByZone.set(zoneId, materials);
  return materials;
}

// 층 보상 하나가 풀려 나오는 지역 재료. 층 보상이 아니거나 구역 재료가 없으면 null.
export function dismantleResult(id) {
  const floor = Number(REWARD_ID.exec(String(id))?.[1]);
  const row = Number.isInteger(floor) && floor >= 1 ? floorByNumber(floor) : null;
  if (!row || row.isZoneBoss || row.isNonCombat) return null;
  const item = towerItemSpec(row.reward);
  if (!item || item.id !== id || item.kind !== '층 완료 보상') return null;
  const materials = zoneMaterials(row.zoneId);
  return materials.length ? {item, floor, material:materials[floor % 2 === 1 ? materials.length - 1 : 0], materials} : null;
}

function topOrdinal(state) {
  const highest = Math.max(0, Number(state.tower?.highestFloor) || 0, ...(state.tower?.clearedFloors || []).filter(Number.isInteger));
  return highest >= 1 ? zoneForFloor(highest)?.ordinal || 0 : 0;
}

const specimenOf = (state, id) => LAB_PROJECTS.find(project => project.kind === 'gear' && project.needs.some(need => need.ids.includes(id)) && !labResearched(state, project.id)) || null;
const usesOf = material => LAB_PROJECTS.filter(project => project.recipe.ingredients.some(spec => spec.ids.includes(material.id)))
  .map(project => ({name:project.result.name, ingredients:project.recipe.ingredients.map(spec => spec.label + ' ' + spec.qty)}));

// 분해 화면 자료. open은 지금 대장간이 있는 도시인지. ready는 분해할 수 있는 것, locked는 가졌지만 아직 못 하는 것과 그 까닭.
export function dismantleView(state) {
  const open = hasTownBlacksmith(state.place);
  const top = topOrdinal(state);
  const buying = new Map(guildPurchaseView(state).offers.map(offer => [offer.id, offer.price]));
  const ready = [], locked = [];
  for (const [id, count] of Object.entries(state.items || {})) {
    if (!(count > 0)) continue;
    const found = dismantleResult(id);
    if (!found) continue;
    const {item, floor, material, materials} = found;
    const zone = TOWER_ZONES.find(entry => entry.id === item.zoneId);
    const spare = count - (slotsHolding(state, id).length ? 1 : 0);
    const specimen = specimenOf(state, id);
    const far = zoneByOrdinal.get(zone.ordinal + DISMANTLE_ZONE_GAP);
    const why = passiveRewardUses[id] ? {tag:'쓰임이 정해진 것', hint:'분해하지 않고 간직한다'}
      : item.category === '의뢰품' ? {tag:'맡은 물건', hint:'분해할 수 없다'}
      : top - zone.ordinal < DISMANTLE_ZONE_GAP ? {tag:top === zone.ordinal ? '지금 구역의 것' : '이웃 구역에서 아직 쓴다',
        hint:far ? far.startFloor + '층에 오르면 분해할 수 있다' : '탑의 끝 구역이라 분해하지 않는다'}
      : specimen ? {tag:'연구 본보기 · 「' + specimen.result.name + '」', hint:'연구를 마치면 분해할 수 있다'}
      : spare <= 0 ? {tag:'장착 중', hint:'장비를 풀면 분해할 수 있다'} : null;
    const entry = {
      id, name:item.name, floor, zoneId:item.zoneId, zoneName:zone.name, owned:count, spare:Math.max(0, spare),
      result:{id:material.id, name:material.name, owned:state.items?.[material.id] || 0},
      sellPrice:lootSellPrice(item), resultSellPrice:lootSellPrice(material),
      materials:materials.map(entry => ({id:entry.id, name:entry.name, owned:state.items?.[entry.id] || 0})),
      uses:usesOf(material), buying:buying.get(id) ?? null,
      ...(why ? {why} : {}),
    };
    (why ? locked : ready).push(entry);
  }
  const order = (a, b) => b.floor - a.floor;
  return {open, ready:ready.sort(order), locked:locked.sort(order)};
}

export function dismantleFloorReward(state, id) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  const view = dismantleView(state);
  if (!view.open) throw Error('층 보상 분해는 대장간이 있는 도시에서 할 수 있어.');
  const entry = view.ready.find(row => row.id === id);
  if (!entry) {
    const held = view.locked.find(row => row.id === id);
    throw Error(held ? '「' + held.name + '」은 아직 분해할 수 없어. ' + held.why.tag + ' · ' + held.why.hint + '.' : '분해할 층 보상을 다시 골라 줘.');
  }
  if (!Number.isSafeInteger(entry.result.owned + 1)) throw Error('가방 보유 수량이 한도에 도달했어.');
  if (entry.owned > 1) state.items[id] = entry.owned - 1; else delete state.items[id];
  state.items[entry.result.id] = entry.result.owned + 1;
  return {text:'대장간 모루에 「' + entry.name + '」을 올렸다. 대장장이가 이음매를 따라 풀어 쓸 만한 부분만 골라낸다. ' + entry.result.name + ' ×1 획득.',
    floorDismantle:{id, result:entry.result.id}};
}
