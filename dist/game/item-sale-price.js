// 지역 시세와 일행 보너스를 제외한 가방 기본 매입가. 평상도 같은 단가를 쓴다.
import {townShopPrice} from './city-markets.js';
import {lootBasePrice} from './loot-price.js';
import {createKitchenSellPrice} from './kitchen-price.js';
import {createLabSellPrice} from './lab-price.js';
import {ranchSellPrice} from './ranch-price.js';

export function itemResaleBasePrice(item, shopBasePrice) {
  if (shopBasePrice != null) return shopBasePrice;
  if (item.price != null) return item.price;
  const lootPrice = lootBasePrice(item);
  if (lootPrice !== null) return lootPrice;
  if (Number.isInteger(item.floor) && item.floor > 0) return 10 + Math.floor(item.floor * 1.5);
  return item.wearSlot ? 6 : 2;
}

export function createItemSellPrice(itemsById) {
  const ingredientPrice = id => Math.max(itemResaleBasePrice(itemsById.get(id) || {},townShopPrice(id)),ranchSellPrice(id) || 0);
  const kitchen = createKitchenSellPrice(ingredientPrice);
  const lab = createLabSellPrice(ingredientPrice);
  return (item,basePrice=itemResaleBasePrice(item,townShopPrice(item.id))) =>
    kitchen(item.id) ?? lab(item.id) ?? ranchSellPrice(item.id)
      ?? (Number.isInteger(item.sellPrice) ? item.sellPrice : Math.max(1,Math.floor(basePrice/2)));
}
