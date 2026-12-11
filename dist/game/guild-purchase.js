// 길드 전리품 수매 (DUNGEON-LOOT-PLAN.md 4단계). 이레마다 길드가 지나온 구역의 전리품 세 가지를 상점 값의 세 배로 사들인다.
// 품목은 저장하지 않고 슬롯 id와 이레 차례, 가장 높이 공략한 구역으로 다시 뽑는다(턴을 되돌려도 같은 품목이 붙는다).
// 저장(field.guild.purchase)에는 이번 이레에 품목마다 납품한 수만 둔다.
// tower-db.js를 직접 가져오지 않는다(순환 참조). 구역 · 층 · 전리품 표는 자료 모듈에서, 물품 사양은 loot-catalog.js 창구에서 읽는다.
import {TOWER_FLOORS, TOWER_LOOT, TOWER_ZONES} from './tower-db-data.js';
import {lootSpecByName} from './loot-catalog.js';
import {adventureDay} from './world-clock.js';
import {totalEquippedCount} from './equipment.js';
import {lootSellPrice} from './loot-price.js';

export const PURCHASE_DAYS = 7;
export const PURCHASE_LIMIT = 5;
export const PURCHASE_RATE = 3;
export const PURCHASE_ACTION = 'guild-purchase';
const PICK_PREFIX = 'gp.';

const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const zones = TOWER_ZONES.filter(zone => zone.ordinal >= 1).sort((a, b) => a.ordinal - b.ordinal);
const DAY_WORDS = ['', '내일', '이틀 뒤', '사흘 뒤', '나흘 뒤', '닷새 뒤', '엿새 뒤', '이레 뒤'];

function hash(text) {
  let n = 2166136261;
  for (const ch of String(text)) { n ^= ch.codePointAt(0); n = Math.imul(n, 16777619) >>> 0; }
  return n;
}

const zoneForFloor = floor => zones.find(zone => floor >= zone.startFloor && floor <= zone.endFloor) || null;
const floorRangeLabel = zone => zone.startFloor + '~' + zone.endFloor + '층';

// 구역마다 길드가 받아 주는 것: 지역 재료 두 가지와, 재료로 쓰이는 층 완료 보상.
const zonePools = new Map();
function poolOf(zone) {
  if (zonePools.has(zone.id)) return zonePools.get(zone.id);
  const materials = TOWER_LOOT.filter(entry => entry.zoneId === zone.id && entry.acquisitionType === '지역 재료').map(entry => lootSpecByName(entry.name));
  const rewards = TOWER_FLOORS.filter(floor => floor.zoneId === zone.id && !floor.isZoneBoss && !floor.isNonCombat).map(floor => lootSpecByName(floor.reward));
  // 물품 사양 창구가 아직 열리지 않았으면(탑 자료를 읽기 전) 빈 목록을 돌려주고, 기억해 두지 않는다.
  if ([...materials, ...rewards].some(item => !item)) return {materials:[], rewards:[]};
  const pool = {materials, rewards:rewards.filter(item => item.kind === '층 완료 보상' && item.category === '재료')};
  zonePools.set(zone.id, pool);
  return pool;
}

export const purchasePickId = id => PICK_PREFIX + id;
export const purchaseItemOfPick = pick => typeof pick === 'string' && pick.startsWith(PICK_PREFIX) ? pick.slice(PICK_PREFIX.length) : null;

export function purchaseWeek(state) {
  const day = adventureDay(state.clock);
  return {week:Math.floor(day / PURCHASE_DAYS), daysLeft:PURCHASE_DAYS - (day % PURCHASE_DAYS)};
}

function topZone(state) {
  const cleared = (state.tower?.clearedFloors || []).filter(n => Number.isInteger(n) && n >= 1);
  if (!cleared.length) return null;
  const zone = zoneForFloor(Math.max(...cleared));
  return zone && zone.ordinal >= 1 ? zone : null;
}

// 이번 이레의 세 품목. 가장 높이 공략한 구역의 지역 재료 하나, 그 아래 구역의 층 완료 보상 하나와 지역 재료 하나.
// 아래 구역이 모자라면 같은 구역에서 겹치지 않게 채운다.
export function purchaseItems(state) {
  const top = topZone(state);
  if (!top) return [];
  const {week} = purchaseWeek(state);
  const seed = String(state?.id || '') + '/purchase/' + week + '/' + top.id;
  const below = zones.filter(zone => zone.ordinal < top.ordinal);
  const lowerA = below.length ? below[hash(seed + '/za') % below.length] : top;
  const rest = below.filter(zone => zone.id !== lowerA.id);
  const lowerB = rest.length ? rest[hash(seed + '/zb') % rest.length] : lowerA;
  const picked = [];
  const take = (list, key) => {
    const free = list.filter(item => !picked.some(done => done.id === item.id));
    if (!free.length) return false;
    picked.push(free[hash(seed + '/' + key) % free.length]);
    return true;
  };
  take(poolOf(top).materials, 'top');
  if (!take(poolOf(lowerA).rewards, 'reward')) take(poolOf(lowerA).materials, 'reward');
  if (!take(poolOf(lowerB).materials, 'material')) take(poolOf(lowerB).rewards, 'material') || take(poolOf(top).rewards, 'material');
  return picked;
}

const soldThisWeek = (state, week) => {
  const saved = state.field?.guild?.purchase;
  return record(saved) && saved.week === week && record(saved.sold) ? saved.sold : {};
};

function describe(item) {
  return item.kind === '지역 재료' ? item.source + '에서 얻는 지역 재료. 쓰임 — ' + item.usage + '.' : item.floor + '층 완료 보상. 쓰임 — ' + item.usage + '.';
}

export function guildPurchaseView(state) {
  const {week, daysLeft} = purchaseWeek(state);
  const sold = soldThisWeek(state, week);
  const offers = purchaseItems(state).map(item => {
    const zone = zones.find(entry => entry.id === item.zoneId);
    const shopPrice = lootSellPrice(item);
    const owned = Math.max(0, Number(state.items?.[item.id]) || 0);
    // 등반자·동료가 장착한 수량은 남긴다.
    const spare = Math.max(0, owned - totalEquippedCount(state, item.id));
    const done = Math.min(PURCHASE_LIMIT, Math.max(0, Number(sold[item.id]) || 0));
    const left = PURCHASE_LIMIT - done;
    return {
      id:item.id, pick:purchasePickId(item.id), name:item.name, note:describe(item), kind:item.kind, floor:item.floor ?? null,
      zoneId:item.zoneId, zoneLabel:zone.ordinal + '구역 ' + zone.name, zoneRange:floorRangeLabel(zone),
      shopPrice, price:shopPrice * PURCHASE_RATE, owned, spare, sold:done, left, max:Math.min(left, spare),
    };
  });
  return {week, daysLeft, changes:DAY_WORDS[daysLeft] || daysLeft + '일 뒤', limit:PURCHASE_LIMIT, rate:PURCHASE_RATE, offers};
}

export function validGuildPurchase(p) {
  if (p === undefined) return true;
  if (!record(p) || !Number.isSafeInteger(p.week) || p.week < 0 || !record(p.sold)) return false;
  const entries = Object.entries(p.sold);
  return entries.length <= 12 && entries.every(([id, n]) => /^(?:loot\.Z\d{2}\.\d|floor-reward\.\d{1,3})$/u.test(id) && Number.isSafeInteger(n) && n >= 1 && n <= PURCHASE_LIMIT);
}

// 납품. 품목 id와 수량을 받아 가방에서 덜고 보유금을 더한다. 호출하는 쪽(길드 행동)이 지점 창구에 있는지 먼저 확인한다.
export function sellToGuild(state, guild, id, quantityText) {
  const view = guildPurchaseView(state);
  const offer = view.offers.find(entry => entry.id === id);
  if (!offer) throw Error('이번 이레에 길드가 사들이는 품목이 아니야. 게시판의 수매 품목을 다시 확인해 줘.');
  const quantity = Number(quantityText);
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw Error('납품할 수를 다시 정해 줘.');
  if (offer.left <= 0) throw Error('「' + offer.name + '」은 이번 이레 수매 한도(' + PURCHASE_LIMIT + '개)를 채웠어. ' + view.changes + ' 품목이 바뀌어.');
  if (offer.spare <= 0) throw Error(offer.owned > 0 ? '장착한 「' + offer.name + '」은 납품할 수 없어.' : '가방에 「' + offer.name + '」이 없어.');
  if (quantity > offer.max) throw Error('지금 납품할 수 있는 수는 ' + offer.max + '개까지야.');
  const coins = offer.price * quantity;
  if (!Number.isSafeInteger(state.field.coins + coins)) throw Error('보유금이 저장 한도에 도달했어.');
  const remain = offer.owned - quantity;
  if (remain > 0) state.items[id] = remain; else delete state.items[id];
  state.field.coins += coins;
  const sold = guild.purchase?.week === view.week ? {...guild.purchase.sold} : {};
  sold[id] = (sold[id] || 0) + quantity;
  guild.purchase = {week:view.week, sold};
  return {offer, quantity, coins};
}
