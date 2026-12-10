import {canReceivePorchVisitHere,porchSlotKey} from './gate-notes.js';
import {MANA_STONES} from './mana-stones.js';
import {masterworkGearItems,formatGearStats} from './specialty-catalog.js';
import {equipmentIcon} from './equipment-art.js';
import {resolveItemIcon} from './icon-db.js';

const rareGear = masterworkGearItems.filter(item => ['명품','특주'].includes(item.gearTier));
const rareStones = MANA_STONES.filter(item => item.stoneTier === 'radiant');

function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i),16777619);
  return value >>> 0;
}

function pick(pool, count, seed) {
  return pool.map(item => ({item, order:hash(seed + '|' + item.id)}))
    .sort((a,b) => a.order - b.order || a.item.id.localeCompare(b.item.id))
    .slice(0,count).map(({item}) => ({...item,initialStock:1,
      icon:equipmentIcon(item) || resolveItemIcon(item),baseStatsSummary:formatGearStats(item.baseStats)}));
}

// 같은 방문의 상품은 저장을 다시 열거나 자정을 지나도 바뀌지 않는다.
// 평상 정산 전이라도 시간대가 끝났으면 이전 상품을 구매할 수 없다.
export function porchMagoCatalog(state) {
  if (!canReceivePorchVisitHere(state)) return null;
  const gate = state.tower?.yard?.gate;
  const key = porchSlotKey(state);
  if (!key || gate?.lastSlotKey !== key || !gate.guests?.some(guest => guest.rare && guest.person === '마고')) return null;
  const visit = 'porch:' + key;
  const seed = state.id + '|' + visit;
  return {visit,goods:[...pick(rareGear,3,seed + '|gear'),...pick(rareStones,2,seed + '|stones')]};
}
