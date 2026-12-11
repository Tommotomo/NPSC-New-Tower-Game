// 목장 상점 판매·납품 상자가 함께 쓰는 가공품 가격. 생산 원물의 기존 가격은 유지한다.
import {RANCH_PRODUCE_ITEMS,RANCH_RECIPES,RANCH_AGING_RECIPES} from './ranch-data.js';
import {yardItems} from './yard-data.js';

const items = new Map([...yardItems,...RANCH_PRODUCE_ITEMS].map(item=>[item.id,item]));
const recipes = new Map();
for (const recipe of [...RANCH_RECIPES,...RANCH_AGING_RECIPES]) {
  const list = recipes.get(recipe.output.id) || [];
  list.push(recipe);
  recipes.set(recipe.output.id,list);
}
const prices = new Map(), pending = new Set();
const basePrice = id=>items.get(id)?.price ?? 2;
const oldSellPrice = id=>items.get(id)?.sellPrice ?? Math.max(1,Math.floor(basePrice(id)/2));

export function ranchSellPrice(itemId) {
  const variants = recipes.get(itemId);
  if (!variants) return null;
  if (prices.has(itemId)) return prices.get(itemId);
  if (pending.has(itemId)) throw Error('목장 가공 재료가 순환하고 있어: '+itemId);
  pending.add(itemId);
  try {
    const effect = Math.ceil((items.get(itemId)?.effect?.amount || 0)/5);
    const candidates = variants.map(recipe=>{
      let materials=0, resale=0;
      for (const input of recipe.inputs) {
        const ids=[input.id,...(input.altIds || [])];
        // 중간 가공품은 이미 오른 판매가보다 싸게 원가를 잡지 않는다.
        materials+=Math.min(...ids.map(id=>Math.max(basePrice(id),ranchSellPrice(id) || 0)))*input.count;
        resale+=Math.max(...ids.map(id=>ranchSellPrice(id) ?? oldSellPrice(id)))*input.count;
      }
      const aged=Boolean(recipe.minutes);
      const processing=(aged ? 4+Math.ceil(recipe.minutes/180) : 2)+effect;
      const value=materials*(aged ? 125 : 110)/100+processing;
      // 대체 재료·가공 경로를 써도 원재료를 그대로 파는 것보다 손해 보지 않는다.
      const floor=resale+Math.max(2,Math.ceil(resale*10/100));
      return Math.ceil(Math.max(value,floor)/recipe.output.count);
    });
    const price=Math.max(oldSellPrice(itemId),...candidates);
    prices.set(itemId,price);
    return price;
  } finally {
    pending.delete(itemId);
  }
}
