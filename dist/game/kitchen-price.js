// 수제 요리는 일반 물건의 반값 매입 대신 재료·조리·효과·품질로 값을 매긴다.
// 재료는 상점 기준가(채집물은 기존 아이템 기준가), 대체 재료는 가장 싼 조합을 쓴다.
// 같은 요리·품질은 한 묶음으로 보관되므로 실제 투입한 재료별 가격을 저장하지 않는다.
import {kitchenDishByItem,kitchenQualityOf,MEAL_BUFFS} from './kitchen-data.js';
import {createLabSellPrice} from './lab-price.js';

const QUALITY_PRICE_PERCENT = [0,100,135,175];
const EFFECT_VALUE = {passage:4,instant:4,gift:4,guard:6,ember:6,mana:8};
// 연구실에서 옮긴 요리는 비율 회복 대신 원래의 고정 회복·피로 해소·먹이 효과를 쓴다.
const LEGACY_EFFECT_VALUE = {'forest-soup':6,'cress-tea':8,'season-pickle':10,'cat-biscuit':4,lunchbox:4,
  'field-meal':8,'expedition-tea':8,'awakening-cress-tea':8,'turnip-pickle':8,'ember-yam':6,'salt-tonic':4,'crescent-incense':8,'guest-feast-box':10};

export function createKitchenSellPrice(ingredientPrice) {
  // 정적인 도감 계산은 요리마다 최초 한 번만 한다. 가방·상점을 그릴 때 재료를 다시 훑지 않는다.
  const basePrices = new Map();
  const previousLabPrice=createLabSellPrice(ingredientPrice);
  return itemId => {
    const dish = kitchenDishByItem.get(itemId);
    if (!dish) return null;
    if (!basePrices.has(dish.id)) {
      const materials = dish.ingredients.reduce((sum, ingredient) =>
        sum + ingredient.qty * Math.min(...ingredient.ids.map(ingredientPrice)), 0);
      const cooking = 3 + Math.ceil(dish.minutes / 30);
      const recovery = Math.ceil((dish.hp + dish.mp + dish.party * 2) / 10);
      const effect = dish.legacyId ? LEGACY_EFFECT_VALUE[dish.key] || 0 : EFFECT_VALUE[MEAL_BUFFS[dish.buff]?.kind] || 0;
      const region = Math.max(0, dish.tier - 1) * 2;
      basePrices.set(dish.id, Math.max(materials + cooking + recovery + effect + region,dish.legacyId ? previousLabPrice(itemId) || 0 : 0));
    }
    const quality = dish.legacyId ? 1 : kitchenQualityOf(itemId);
    return Math.ceil(basePrices.get(dish.id) * QUALITY_PRICE_PERCENT[quality] / 100);
  };
}
