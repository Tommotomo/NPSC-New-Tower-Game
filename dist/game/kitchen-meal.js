// 주방 식사 효과. 한 번에 하나만 남는다. tower.yard.kitchen.meal = {buff,until,charges}
// 층을 지날 때(recordNpcFloorPassage) 집밥의 여운 다음에 쓴다. 다른 게임 모듈을 거의 불러오지 않아 어디서나 불러도 된다.
import {KITCHEN_MAX_SERVINGS,KITCHEN_MEAL_CHARGES,KITCHEN_STOVES,KITCHEN_STOVES_MAX,MEAL_BUFFS,kitchenDishById} from './kitchen-data.js';
import {backyardMinutes} from './world-clock.js';

export function activeMeal(state) {
  const meal=state?.tower?.yard?.kitchen?.meal;
  if (!meal || !MEAL_BUFFS[meal.buff]?.key) return null;
  if (!(meal.charges>0) || backyardMinutes(state.clock)>=meal.until) return null;
  return meal;
}

export function mealSummary(state) {
  const meal=activeMeal(state);
  if (!meal) return null;
  return {buff:meal.buff,label:MEAL_BUFFS[meal.buff].label,charges:meal.charges,left:Math.max(0,meal.until-backyardMinutes(state.clock))};
}

const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;

export function initialKitchen() {
  return {v:1,stoves:Array.from({length:KITCHEN_STOVES},()=>null),meal:null};
}
// used 덜어 쓴 재료 [[아이템 id, 수]] — 내릴 때 그대로 돌려준다.
function validStove(stove) {
  if (stove===null) return true;
  return plain(stove) && Object.keys(stove).length===5 && kitchenDishById.has(stove.dish) &&
    Number.isSafeInteger(stove.qty) && stove.qty>=1 && stove.qty<=KITCHEN_MAX_SERVINGS && whole(stove.at) && whole(stove.ready) && stove.ready>stove.at &&
    Array.isArray(stove.used) && stove.used.length<=40 &&
    stove.used.every(row=>Array.isArray(row) && row.length===2 && typeof row[0]==='string' && row[0].length<=80 && Number.isSafeInteger(row[1]) && row[1]>0);
}
function validMeal(meal) {
  if (meal===null) return true;
  return plain(meal) && Object.keys(meal).length===3 && Boolean(MEAL_BUFFS[meal.buff]?.key) && whole(meal.until) &&
    Number.isSafeInteger(meal.charges) && meal.charges>=0 && meal.charges<=KITCHEN_MEAL_CHARGES;
}
export function validKitchen(k) {
  return plain(k) && k.v===1 && Object.keys(k).length===3 && Array.isArray(k.stoves) &&
    k.stoves.length>=KITCHEN_STOVES && k.stoves.length<=KITCHEN_STOVES_MAX && k.stoves.every(validStove) && validMeal(k.meal);
}

const RELIEF_NOTE = {fatigue:'든든함 · 환경 피로 경감',wet:'따뜻함 · 젖음 경감',wind:'상쾌함 · 바람 피로 경감'};

export function mealPassageRelief(state,exposure) {
  const meal=activeMeal(state);
  if (!meal || !exposure) return null;
  const key=MEAL_BUFFS[meal.buff].key;
  if (!(exposure[key]>0)) return null;
  exposure[key]=Math.max(0,exposure[key]-1);
  const kitchen=state.tower.yard.kitchen;
  kitchen.meal={...meal,charges:meal.charges-1};
  return RELIEF_NOTE[key];
}
