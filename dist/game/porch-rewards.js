// 평상은 상점의 기본 매입가만 쓴다. 접수한 물건은 내일의 시세나 동행 변화에 영향받지 않는다.
import {townShopItems} from './city-markets.js';
import {createItemSellPrice} from './item-sale-price.js';
import {TOWER_LOOT} from './tower-db-data.js';
import {specialRoomItems} from './special-room-data.js';
import {yardItems} from './yard-data.js';
import {ranchItems,RANCH_OPEN_FLOOR} from './ranch-data.js';
import {labItems} from './lab-data.js';
import {kitchenItems} from './kitchen-data.js';
import {GATE_NOTE_BY_PERSON} from './gate-notes-data.js';

// 가방 전체나 장면을 계산하지 않고 조리·제작의 원가에 필요한 도감만 읽는다.
const items=new Map([...TOWER_LOOT,...townShopItems,...specialRoomItems,...yardItems,...ranchItems,...labItems,...kitchenItems]
  .map(item=>[item.id,item]));
const price=createItemSellPrice(items);
export const porchValue=id=>items.has(id) ? price(items.get(id)) : 0;

const camp='item.supply.camp-kit', heal='item.supply.party-elixir';
const flare='item.town.flare', repair='item.town.repair-kit';
const pie='item.kitchen.dish.meat-pie', tea='item.kitchen.dish.barley-tea';
const pudding=['item.ranch.milk','item.ranch.egg','item.kitchen.sugar'];
const staples=[heal,camp,pie,tea,'item.town.warm-stew',flare,repair,'item.town.mana'];
const allowed=new Set([...staples,...pudding]);

function entry(id,qty=1,flag) {
  return {id,name:items.get(id).name,qty,...(flag ? {[flag]:true} : {})};
}

// 인물마다 자주 쓰는 물건을 먼저 고른다. 약속한 몫과 원래 선물도 총액에 포함한다.
function favorites(person,canRanch) {
  if (person==='원새벽') return [[camp],[pie],[tea]];
  if (person==='남라온') return [[camp,flare],[flare],[camp]];
  if (person==='편도아' && canRanch) return [pudding,[tea]];
  const taste=GATE_NOTE_BY_PERSON.get(person)?.taste;
  if (['craft','mineral','practical'].includes(taste)) return [[repair],[camp]];
  if (['flora','tea','sweet'].includes(taste)) return [[tea],[heal]];
  return [[flare],[pie]];
}

export function porchRewards(state,person,itemId,qty=1,kind='tea-share') {
  const first=kind==='first';
  const original=first && GATE_NOTE_BY_PERSON.get(person)?.rewardItem;
  const give=[];
  const total=porchValue(itemId)*qty;
  if (total && first && person==='원새벽' && qty===2) give.push(entry(itemId,1,'returned'));
  const fixed=(original ? porchValue(original) : 0)+(give.length ? porchValue(itemId) : 0);
  const target=Math.round(total*0.75)-fixed;
  if (target>0) {
    // 약 75%에 맞는 작은 한 묶음이면 그대로, 소액과 큰 부탁은 수량을 조절한다.
    const low=Math.ceil(total*0.7)-fixed, high=Math.round(total*0.8)-fixed;
    const options=favorites(person,state?.tower?.clearedFloors?.includes(RANCH_OPEN_FLOOR));
    const favorite=options.find(ids=>{
      const value=ids.reduce((sum,id)=>sum+porchValue(id),0);
      return value>=low && value<=high && !ids.includes(itemId);
    });
    if (favorite) {
      give.push(...favorite.map(id=>entry(id)));
    } else {
      let left=target;
      // 가장 큰 단위부터 묶는다. 한 닢이 남으면 소액 물약으로 채운다.
      for (const id of staples) {
        if (id===itemId) continue;
        const unit=porchValue(id);
        if (!unit) continue;
        const count=Math.floor(left/unit);
        if (count) give.push(entry(id,count));
        left-=count*unit;
        if (left===0) break;
      }
    }
  }
  if (original) give.push(entry(original,1,'original'));
  return give;
}

export const porchRewardText=rewards=>rewards.map(r=>r.name+' ×'+r.qty).join(' · ');

// 쪽지함에는 접수 당시의 품목과 수량을 저장한다. 임의의 품목을 가방에 쓰지 않는다.
export function validRewardList(rewards,person,itemId,kind,qty) {
  const original=GATE_NOTE_BY_PERSON.get(person)?.rewardItem;
  if (!Array.isArray(rewards) || !rewards.length || rewards.length>10) return false;
  if (rewards.some(r=>r?.original)!==(kind==='first' && Boolean(original))) return false;
  if (rewards.some(r=>r?.returned)!==(person==='원새벽' && kind==='first' && qty===2)) return false;
  if (new Set(rewards.map(r=>r?.id)).size!==rewards.length) return false;
  return rewards.every(r=>r &&
    Number.isSafeInteger(r.qty) && r.qty>0 && r.qty<=9999 &&
    (r.returned ? person==='원새벽' && r.id===itemId && r.qty===1 :
      r.original ? r.id===original && r.qty===1 : allowed.has(r.id)) &&
    items.has(r.id) && r.name===items.get(r.id).name);
}

export function depositPorchRewards(state,rewards) {
  for (const {id,qty} of rewards) {
    const count=(state.items[id] || 0)+qty;
    if (!Number.isSafeInteger(count)) throw new Error('가방의 보유 수량이 한도에 도달했어.');
  }
  for (const {id,qty} of rewards) state.items[id]=(state.items[id] || 0)+qty;
  return porchRewardText(rewards);
}
