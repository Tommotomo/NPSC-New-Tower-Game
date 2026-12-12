// 마력석 합성: 같은 등급의 마력석 셋을 한 등급 위의 마력석 하나로 모은다.
// 떠돌이 마석상의 합성대(던전 입구·던전 안)와 뒤뜰 연구실의 기타 작업대(전투 외)에서 한다.
// - 능력치는 담은 셋 중 많은 쪽. 셋이 모두 다르면 그중 하나(슬롯과 합성 횟수로 굴린 고정 난수라 되돌려도 같다).
// - 수수료는 탁한 → 맑은 30동화, 맑은 → 영롱한 120동화, 영롱한 → 찬란한 240동화. 찬란한 등급은 합성하지 않는다.
// - 장착한 돌은 재료로 세지 않는다.
import {formatMoney} from './currency.js';
import {combatEngaged, usesLegacyCombatRules} from './combat-rules.js';
import {MANA_STONES, MANA_STONE_KINDS, MANA_STONE_TIERS, isManaStoneId, manaStoneById, manaStoneFor} from './mana-stones.js';
import {atDungeonShop, dungeonSupplyBlock} from './dungeon-shop.js';
import {totalEquippedCount} from './equipment.js';

export const STONE_FUSE_COUNT = 3;
export const STONE_FUSE_FEES = Object.freeze({dim:30, clear:120, luminous:240});
export const STONE_FUSE_ACTION = 'stone-fuse';
const statWord = new Map(MANA_STONE_KINDS.map(kind => [kind.stat, kind.word]));

function hashSeed(text) {
  let hash = 2166136261;
  for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

const equippedCount = (state, id) => totalEquippedCount(state, id);
const fusesDone = state => (state.log || []).filter(line => line?.role === 'system' && line.fieldAction === STONE_FUSE_ACTION).length;

// 합성대에 올릴 수 있는 돌: 가진 수에서 장착한 수를 뺀 것.
export function spareManaStones(state) {
  return MANA_STONES.map(stone => {
    const owned = state.items?.[stone.id] || 0;
    const spare = Math.max(0, owned - equippedCount(state, stone.id));
    return {stone, owned, spare};
  }).filter(row => row.owned > 0);
}

export function stoneFuseBlock(state, {source = 'shop'} = {}) {
  if (source === 'lab') {
    if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
    if (combatEngaged(state) && !usesLegacyCombatRules(state)) return '전투를 마치거나 철수한 뒤 이용할 수 있어.';
    return '';
  }
  if (!atDungeonShop(state)) return '떠돌이 마석상이 있는 던전 입구나 던전 안에서 합성할 수 있어.';
  return dungeonSupplyBlock(state);
}

// 담은 돌 목록(식별자 배열, 같은 돌은 여러 번)을 살펴 무엇이 나올지 알려 준다. 담을 수 없는 돌은 걸러 낸다.
export function stoneFusePreview(state, ids = [], options = {}) {
  const spare = new Map(spareManaStones(state).map(row => [row.stone.id, row.spare]));
  const tray = [];
  const used = new Map();
  let tier = null;
  for (const id of Array.isArray(ids) ? ids : []) {
    if (tray.length >= STONE_FUSE_COUNT || !isManaStoneId(id)) continue;
    const stone = manaStoneById(id);
    if (!STONE_FUSE_FEES[stone.stoneTier] || (tier && stone.stoneTier !== tier)) continue;
    if ((used.get(id) || 0) >= (spare.get(id) || 0)) continue;
    tier = stone.stoneTier;
    used.set(id, (used.get(id) || 0) + 1);
    tray.push(stone);
  }
  const full = tray.length === STONE_FUSE_COUNT;
  const fee = tier ? STONE_FUSE_FEES[tier] : null;
  let result = null, mixed = false;
  if (full) {
    const counts = new Map();
    for (const stone of tray) counts.set(stone.stoneStat, (counts.get(stone.stoneStat) || 0) + 1);
    const [topStat, topCount] = [...counts].sort((a, b) => b[1] - a[1])[0];
    mixed = topCount === 1;
    // 담은 순서가 결과를 바꾸지 않도록, 정렬한 순서에서 고른다.
    const ordered = [...tray].sort((x, y) => x.id < y.id ? -1 : x.id > y.id ? 1 : 0);
    const key = ordered.map(stone => stone.id).join('+');
    const stat = mixed ? ordered[hashSeed(String(state?.id || '') + '/stonefuse/' + fusesDone(state) + '/' + key) % STONE_FUSE_COUNT].stoneStat : topStat;
    const next = MANA_STONE_TIERS[MANA_STONE_TIERS.findIndex(entry => entry.id === tier) + 1];
    result = manaStoneFor(stat, next.id);
  }
  const coins = state.field?.coins ?? 0;
  const blocked = stoneFuseBlock(state, options)
    || (!full ? '같은 등급의 마력석 셋을 담아 줘.'
      : coins < fee ? '수수료 ' + formatMoney(fee) + '이 필요해.'
      : !Number.isSafeInteger((state.items?.[result.id] || 0) + 1) ? '가방 수량이 한도에 도달했어.' : '');
  return {tray, tier, fee, full, result, mixed, blocked, used};
}

// 합성대 화면 자료: 가진 돌마다 담을 수 있는지와 까닭.
export function stoneFuseView(state, ids = [], options = {}) {
  const preview = stoneFusePreview(state, ids, options);
  const stones = spareManaStones(state).map(({stone, owned, spare}) => {
    const inTray = preview.used.get(stone.id) || 0;
    const top = !STONE_FUSE_FEES[stone.stoneTier];
    const note = top ? '가장 높은 등급' : preview.tier && stone.stoneTier !== preview.tier ? '다른 등급'
      : spare === 0 ? '장착 중' : inTray >= spare ? '모두 담음' : preview.tray.length >= STONE_FUSE_COUNT ? '합성대가 찼다' : '';
    const enhancedLevel = state.field?.enhancements?.[stone.id]?.level || 0;
    return {id:stone.id, name:stone.name, icon:stone.icon, stat:stone.stoneStat, statWord:statWord.get(stone.stoneStat), bonus:stone.baseStats[stone.stoneStat],
      tier:stone.stoneTier, gearTier:stone.gearTier, rank:stone.stoneRank, owned, spare, inTray, enhancedLevel, note, canAdd:!note};
  // 지금 담을 수 있거나 이미 담은 돌을 앞에, 그다음은 낮은 등급부터.
  }).sort((a, b) => Number(Boolean(b.canAdd || b.inTray)) - Number(Boolean(a.canAdd || a.inTray)) || a.rank - b.rank || a.name.localeCompare(b.name, 'ko'));
  return {...preview, stones, trayIds:preview.tray.map(stone => stone.id), coins:state.field?.coins ?? 0, fees:STONE_FUSE_FEES, count:STONE_FUSE_COUNT};
}

// 합성 실행. id는 담은 돌 셋을 '|'로 이은 문자열이다.
export function fuseManaStones(state, id, options = {}) {
  const ids = typeof id === 'string' ? id.split('|') : [];
  if (ids.length !== STONE_FUSE_COUNT || !ids.every(isManaStoneId)) throw Error('합성대에 같은 등급의 마력석 셋을 담아 줘.');
  const preview = stoneFusePreview(state, ids, options);
  if (preview.tray.length !== STONE_FUSE_COUNT) throw Error('담은 마력석을 다시 확인해 줘. 같은 등급이어야 하고, 장착한 돌은 쓸 수 없어.');
  if (preview.blocked) throw Error(preview.blocked);
  for (const stone of preview.tray) {
    state.items[stone.id] -= 1;
    if (state.items[stone.id] <= 0) delete state.items[stone.id];
  }
  state.items[preview.result.id] = (state.items[preview.result.id] || 0) + 1;
  state.field.coins -= preview.fee;
  const names = preview.tray.map(stone => stone.name.replace(/의 마력석$/u, '')).join(' · ');
  const isLab = options.source === 'lab';
  return {
    text: isLab
      ? '뒤뜰 연구실 합성대에 ' + names + ' 세 점을 올려 합성했다. 빛이 하나로 응축된다. ' + preview.result.name + ' ×1 획득 · 합성비 ' + formatMoney(preview.fee) + '.'
      : '떠돌이 마석상의 합성대에 ' + names + ' 세 점을 올렸다. 마석상이 돌을 맞대어 문지르자 빛이 하나로 모인다. ' + preview.result.name + ' ×1 획득 · 수수료 ' + formatMoney(preview.fee) + '.',
    stoneFuse:{used:preview.tray.map(stone => stone.id), result:preview.result.id, fee:preview.fee, mixed:preview.mixed, ...(isLab ? {source:'lab'} : {})},
  };
}
