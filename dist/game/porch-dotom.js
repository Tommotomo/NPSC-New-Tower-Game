import {canReceivePorchVisitHere,porchSlotKey} from './gate-notes.js';
import {KITCHEN_DISHES,KITCHEN_REGIONS,REGION_PANTRY,kitchenIconPath} from './kitchen-data.js';
import {formatMoney} from './currency.js';
import {worldTime} from './world-clock.js';

const recipesByIngredient=new Map();
for (const dish of KITCHEN_DISHES) for (const id of new Set(dish.ingredients.flatMap(ingredient=>ingredient.ids))) {
  if (!recipesByIngredient.has(id)) recipesByIngredient.set(id,[]);
  recipesByIngredient.get(id).push(dish.name);
}
// 지역 전용 장보기 재료 가운데 실제 뒤뜰 요리에 쓰는 것만 가져온다.
const ingredients=REGION_PANTRY.filter(item=>recipesByIngredient.has(item.id));
export const DOTOM_OFFER_COUNT=12;
export const DOTOM_ITEM_STOCK=10;

function hash(text) {
  let value=2166136261;
  for (let i=0;i<text.length;i++) value=Math.imul(value^text.charCodeAt(i),16777619);
  // 비슷한 식재료 ID끼리 한꺼번에 뽑히지 않도록 마지막 비트까지 섞는다.
  value=Math.imul(value^(value>>>16),0x85ebca6b);
  value=Math.imul(value^(value>>>13),0xc2b2ae35);
  return (value^(value>>>16))>>>0;
}

export function porchDotomCatalog(state) {
  if (!canReceivePorchVisitHere(state)) return null;
  const gate=state.tower?.yard?.gate, key=porchSlotKey(state);
  const guest=gate?.guests?.find(guest=>guest.rare && guest.person==='도톰');
  if (!key || gate?.lastSlotKey!==key || !guest) return null;
  const visit='porch-dotom:'+key, seed=state.id+'|'+visit;
  // 방문 때의 장소를 기준으로 골라, 같은 방문 중 거처/0층 이동으로 상품이 바뀌지 않는다.
  const hostPlace=guest.marketPlace || state.home?.city || 'tower0';
  const goods=ingredients.filter(item=>item.region!==hostPlace)
    .map(item=>({item,order:hash(seed+'|'+item.id)}))
    .sort((a,b)=>a.order-b.order || a.item.id.localeCompare(b.item.id))
    .slice(0,DOTOM_OFFER_COUNT).map(({item})=>{
      const sourcePlaceName=KITCHEN_REGIONS[item.region][0];
      const recipeNames=recipesByIngredient.get(item.id).slice(0,3);
      return {...item,initialStock:DOTOM_ITEM_STOCK,icon:kitchenIconPath(item.icon),sourcePlaceName,recipeNames,
        description:`${sourcePlaceName}에서 가져온 요리 재료. 뒤뜰 주방에서 ${recipeNames.join(' · ')} 등에 쓴다.`};
    });
  return {visit,goods};
}

export function dotomMarket(state) {
  const catalog=porchDotomCatalog(state);
  const history=(state.log || []).filter(line=>line.role==='system' && line.dotomTrade?.merchantId==='NPC04' && line.dotomTrade.slotId===state.id)
    .map(line=>({...line.dotomTrade,id:line.id})).reverse();
  if (!catalog) return {dotom:null,dotomHistory:history};
  const sold=new Map();
  for (const trade of history) if (trade.day===catalog.visit) sold.set(trade.itemId,(sold.get(trade.itemId) || 0)+trade.quantity);
  const offers=catalog.goods.map(({initialStock,...item})=>{
    const stock=Math.max(0,initialStock-(sold.get(item.id) || 0)), owned=state.items[item.id] || 0;
    const maxBuyable=Math.max(0,Math.min(stock,Math.floor(state.field.coins/item.price),Number.MAX_SAFE_INTEGER-owned));
    const blocked=state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
      : !stock ? '이번 방문에 가져온 식재료가 품절됐어.'
      : !Number.isSafeInteger(owned+1) ? '가방 보유 수량이 한도에 도달했어.'
      : state.field.coins<item.price ? '보유금이 부족해.' : '';
    return {...item,stock,owned,maxBuyable,action:'dotom-buy',blocked};
  });
  return {dotom:{id:'NPC04',name:'도톰',porch:true,day:catalog.visit,offers},dotomHistory:history};
}

export function performDotomTrade(state,{id,tradeDay,expectedRevision,quantity=1}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (state.field.revision!==expectedRevision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  const {dotom}=dotomMarket(state);
  if (!dotom) throw Error('평상에 도톰이 머무는 동안만 식재료를 살 수 있어.');
  if (tradeDay!==dotom.day) throw Error('도톰의 방문이 바뀌었어. 새 식재료 목록을 확인해 줘.');
  const item=dotom.offers.find(offer=>offer.id===id);
  if (!item) throw Error('도톰의 판매 목록에 없는 식재료야.');
  if (!Number.isSafeInteger(quantity) || quantity<1 || quantity>20) throw Error('한 번에 1~20개까지 살 수 있어.');
  if (item.blocked) throw Error(item.blocked);
  if (quantity>item.stock) throw Error('도톰이 가져온 식재료 재고가 부족해.');
  const cost=item.price*quantity;
  if (state.field.coins<cost) throw Error('보유금이 부족해.');
  if (!Number.isSafeInteger(item.owned+quantity)) throw Error('가방 보유 수량이 한도에 도달했어.');
  const t=worldTime(state), dayLabel=`${t.year}-${String(t.month).padStart(2,'0')}-${String(t.dayOfMonth).padStart(2,'0')}`;
  const trade={merchantId:'NPC04',slotId:state.id,day:dotom.day,dayLabel,turn:state.turn,market:'porch',mode:'buy',
    itemId:id,itemName:item.name,quantity,coinsPaid:cost,sourcePlace:item.region};
  const text=`도톰 구매 · ${formatMoney(cost)} 지급 · ${item.name} ${quantity}개 획득.`;
  const receipt={id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text,fieldAction:'dotom-buy',fieldId:id,dotomTrade:trade};
  state.field.coins-=cost;
  state.items[id]=item.owned+quantity;
  state.field.revision++;
  state.log.push(receipt);
  return text;
}
