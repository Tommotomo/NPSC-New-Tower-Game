// 목장 납품 상자. 목장에서 나온 생산품 · 가공품만 넣는다.
// 넣은 물건은 다음 아침 6시(화면 시계)에 수거꾼이 가져가고, 그때 상점의 기본 판매가(가공품은 재료·가공 값을 반영)를 동화로 치른다.
// 상자는 탑 밖에서만 채우거나 비우지만, 정산은 어디에 있든 시각이 되면 이뤄진다.
// 이 모듈은 ranch.js를 가져오지 않는다(장면 처리 쪽에서도 정산을 부르므로 의존을 가볍게 둔다).
import {RANCH_HAY,RANCH_PRODUCE_ITEMS} from './ranch-data.js';
import {ranchSellPrice} from './ranch-price.js';
import {backyardMinutes,worldTime} from './world-clock.js';
import {BROKER_PREMIUM_RATE,hasYardUpgrade} from './yard-upgrades-data.js';
import {partyAffinityPerks} from './affinity-perks.js';

export const SHIP_HOUR = 6;
const DAY = 24*60;
const MAX_LINES = 60;
const MAX_COUNT = 9999;
const byId = new Map(RANCH_PRODUCE_ITEMS.map(item=>[item.id,item]));
// 「모두 넣기」가 건드리지 않는 것: 산 건초, 부화용 알, 말에게 채울 마구.
export const SHIP_ALL_SKIP = Object.freeze(new Set(['item.ranch.dino-egg','item.ranch.bridle','item.ranch.saddle']));

const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);

export const shippable = id=>byId.has(id) && id!==RANCH_HAY.id;
export const shipPrice = id=>shippable(id) ? ranchSellPrice(id) ?? Math.max(1,Math.floor(byId.get(id).price/2)) : 0;
export const shipItemName = id=>byId.get(id)?.name || id;

export function validShipping(box) {
  if (box===undefined) return true;
  if (!plain(box) || !whole(box.pickupAt) || !plain(box.items)) return false;
  const entries=Object.entries(box.items);
  if (!entries.length || entries.length>MAX_LINES) return false;
  return entries.every(([id,count])=>shippable(id) && Number.isSafeInteger(count) && count>=1 && count<=MAX_COUNT);
}

export function validShipped(last) {
  if (last===undefined) return true;
  return plain(last) && whole(last.at) && whole(last.coins) && whole(last.count) && last.count>=1;
}

const ranchOf = state=>state?.tower?.yard?.ranch || null;

// 지금 화면 시계로 다음 아침 6시까지 남은 분을 뒤뜰 시각에 더한다. 6시 정각에 넣으면 이튿날 6시다.
export function nextPickupAt(state) {
  const {hour,minute}=worldTime(state);
  let until=(SHIP_HOUR*60-(hour*60+minute)+DAY)%DAY;
  if (until===0) until=DAY;
  return backyardMinutes(state.clock)+until;
}

export function shippingTotal(box) {
  let coins=0, count=0;
  for (const [id,n] of Object.entries(box?.items || {})) { coins+=shipPrice(id)*n; count+=n; }
  return {coins,count};
}

export function shippingBrokerInfo(state) {
  if (!hasYardUpgrade(state,'ranch-ship-broker')) {
    return {active:false,premiumRate:0,perkRate:0,totalRate:0,perkBy:null};
  }
  const perks=partyAffinityPerks(state);
  const perkRate=perks?.shopSellBonusRate || 0;
  return {
    active:true,
    premiumRate:BROKER_PREMIUM_RATE,
    perkRate,
    totalRate:BROKER_PREMIUM_RATE+perkRate,
    perkBy:perkRate>0 ? (perks.shopSellBy || null) : null,
  };
}

export function applyShippingBroker(baseCoins,state) {
  const info=shippingBrokerInfo(state);
  if (!info.active || !(baseCoins>0)) return {coins:baseCoins,baseCoins,bonus:0,...info};
  const bonus=Math.max(1,Math.round(baseCoins*info.totalRate));
  return {coins:baseCoins+bonus,baseCoins,bonus,...info};
}

// 수거 시각이 지났으면 값을 치르고 상자를 비운다. 정산했으면 {coins,count,bonus}, 아니면 null.
export function settleRanchShipping(state) {
  const r=ranchOf(state), box=r?.shipping;
  if (!box || backyardMinutes(state.clock)<box.pickupAt) return null;
  const {coins:baseCoins,count}=shippingTotal(box);
  const payout=applyShippingBroker(baseCoins,state);
  const coins=payout.coins;
  if (!state.field) return null;
  const have=state.field.coins || 0;
  if (!Number.isSafeInteger(have+coins)) return null;
  state.field.coins=have+coins;
  r.shipped={at:box.pickupAt,coins,count};
  delete r.shipping;
  const y=state.tower.yard;
  const pct=Math.round(payout.totalRate*100);
  const brokerNote=payout.bonus>0 ? ` (전속 수거인 +${pct}%${payout.perkBy ? ' · '+payout.perkBy.name+' 흥정' : ''})` : '';
  if (Array.isArray(y.log)) y.log=[('납품 상자: 수거꾼이 '+count+'개를 가져갔다 · 동화 '+coins+'닢'+brokerNote).slice(0,240),...y.log].slice(0,20);
  return payout.bonus>0 ? {coins,baseCoins,bonus:payout.bonus,count} : {coins,count};
}

export function addToShipping(state,id,count) {
  const r=ranchOf(state);
  if (!r) return null;
  if (!r.shipping) r.shipping={items:{},pickupAt:nextPickupAt(state)};
  r.shipping.items[id]=Math.min(MAX_COUNT,(r.shipping.items[id] || 0)+count);
  return r.shipping;
}

export function shippingView(state) {
  const r=ranchOf(state), box=r?.shipping;
  const now=backyardMinutes(state?.clock);
  const lines=Object.entries(box?.items || {}).map(([id,count])=>({id,name:shipItemName(id),count,price:shipPrice(id),total:shipPrice(id)*count}));
  const bag=Object.entries(state?.items || {}).filter(([id,n])=>shippable(id) && n>0)
    .map(([id,count])=>({id,name:shipItemName(id),count,price:shipPrice(id),total:shipPrice(id)*count,skipAll:SHIP_ALL_SKIP.has(id)}));
  const total=shippingTotal(box);
  const boxPayout=applyShippingBroker(total.coins,state);
  const baseAllCoins=bag.filter(row=>!row.skipAll).reduce((sum,row)=>sum+row.total,0);
  const allPayout=applyShippingBroker(baseAllCoins,state);
  return {
    lines,bag,
    baseCoins:total.coins,
    coins:boxPayout.coins,
    bonus:boxPayout.bonus,
    broker:shippingBrokerInfo(state),
    count:total.count,
    pickupAt:box?.pickupAt ?? null,
    pickupLeft:box ? Math.max(0,box.pickupAt-now) : null,
    due:Boolean(box && now>=box.pickupAt),
    allCoins:allPayout.coins,
    allBaseCoins:baseAllCoins,
    last:r?.shipped || null,
  };
}
