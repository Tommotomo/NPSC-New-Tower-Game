// 연구 해금은 한 번만 치른다. 판매가는 매번 소모하는 재료·제작비와 완성품의 효용을 기준으로 한다.
import {LAB_PROJECTS} from './lab-data.js';

const projects = new Map(LAB_PROJECTS.filter(project=>project.kind!=='dish' && project.kind!=='stone').map(project=>[project.result.id,project]));
const KIND_VALUE = {tool:4,supply:6,weapon:8,gear:6,artifact:10};

export function createLabSellPrice(ingredientPrice) {
  const prices = new Map();
  return itemId => {
    const project = projects.get(itemId);
    if (!project) return null;
    if (!prices.has(itemId)) {
      const materials = project.recipe.ingredients.reduce((sum,ingredient)=>
        sum + ingredient.qty * Math.min(...ingredient.ids.map(ingredientPrice)),0);
      const cost = materials + project.recipe.coins;
      const stats = Object.values(project.result.baseStats || {}).reduce((sum,value)=>sum+Math.max(0,value),0);
      const tier = Number(project.zoneId.slice(1));
      const value = cost + Math.max(3,Math.ceil(cost*15/100)) + KIND_VALUE[project.kind] + stats*3 + tier*2;
      const oldPrice = project.result.sellPrice ?? Math.max(1,Math.floor(project.result.price/2));
      prices.set(itemId,Math.max(oldPrice,value));
    }
    return prices.get(itemId);
  };
}
