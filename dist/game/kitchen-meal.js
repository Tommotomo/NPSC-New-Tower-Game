// 주방 상태 검증과 식사 효과. 다른 게임 모듈을 거의 불러오지 않아 전투 · 층 이동 · 선물 쪽에서 불러도 된다.
// tower.yard.kitchen = {v:1, stoves, meal, books?}
//   stoves [null | {dish,qty,at,ready,used,q?}]  q 품질(1~3, 없으면 1)
//   meal   null | {buff,until,charges}  한 번에 하나. 12시간이 지나거나 횟수를 다 쓰면 끝난다
//   books  산 향토 요리책의 지역 코드
import {KITCHEN_MAX_SERVINGS,KITCHEN_MEAL_CHARGES_MAX,KITCHEN_STOVES,KITCHEN_STOVES_MAX,MEAL_BUFFS,kitchenBookByRegion,kitchenDishById} from './kitchen-data.js';
import {KITCHEN_SERVINGS_UPGRADED_MAX,KITCHEN_STOVES_UPGRADED_MAX} from './yard-upgrades-data.js';
import {backyardMinutes} from './world-clock.js';
import {usesManaRecoverySlots} from './mana-recovery.js';
import {manaSlotMpGain} from './mana-slots.js';

const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;

export function initialKitchen() {
  return {v:1,stoves:Array.from({length:KITCHEN_STOVES},()=>null),meal:null};
}
// used 덜어 쓴 재료 [[아이템 id, 수]] — 내릴 때 그대로 돌려준다.
function validStove(stove) {
  if (stove===null) return true;
  if (!plain(stove)) return false;
  const keys=Object.keys(stove).length;
  return (keys===5 || keys===6 && [1,2,3].includes(stove.q)) && kitchenDishById.has(stove.dish) &&
    Number.isSafeInteger(stove.qty) && stove.qty>=1 && stove.qty<=KITCHEN_SERVINGS_UPGRADED_MAX && whole(stove.at) && whole(stove.ready) && stove.ready>stove.at &&
    Array.isArray(stove.used) && stove.used.length<=40 &&
    stove.used.every(row=>Array.isArray(row) && row.length===2 && typeof row[0]==='string' && row[0].length<=80 && Number.isSafeInteger(row[1]) && row[1]>0);
}
function validMeal(meal) {
  if (meal===null) return true;
  return plain(meal) && Object.keys(meal).length===3 && Boolean(MEAL_BUFFS[meal.buff]) && MEAL_BUFFS[meal.buff].kind!=='instant' && whole(meal.until) &&
    Number.isSafeInteger(meal.charges) && meal.charges>=0 && meal.charges<=KITCHEN_MEAL_CHARGES_MAX;
}
const validBooks = books=>Array.isArray(books) && books.length<=kitchenBookByRegion.size && new Set(books).size===books.length && books.every(code=>kitchenBookByRegion.has(code));
export function validKitchen(k) {
  if (!plain(k) || k.v!==1 || !Array.isArray(k.stoves)) return false;
  const keys=Object.keys(k).length;
  if (!(keys===3 || keys===4 && validBooks(k.books))) return false;
  return k.stoves.length>=KITCHEN_STOVES && k.stoves.length<=KITCHEN_STOVES_UPGRADED_MAX && k.stoves.every(validStove) && validMeal(k.meal);
}

export function activeMeal(state) {
  const meal=state?.tower?.yard?.kitchen?.meal;
  if (!meal || !MEAL_BUFFS[meal.buff]) return null;
  if (!(meal.charges>0) || backyardMinutes(state.clock)>=meal.until) return null;
  return meal;
}
const activeOf = (state,kind)=>{
  const meal=activeMeal(state);
  return meal && MEAL_BUFFS[meal.buff].kind===kind ? meal : null;
};
function spend(state) {
  const kitchen=state.tower.yard.kitchen;
  kitchen.meal={...kitchen.meal,charges:kitchen.meal.charges-1};
}

export function mealSummary(state) {
  const meal=activeMeal(state);
  if (!meal) return null;
  const buff=MEAL_BUFFS[meal.buff];
  return {buff:meal.buff,label:buff.label,charges:buff.kind==='mana' ? null : meal.charges,left:Math.max(0,meal.until-backyardMinutes(state.clock))};
}

const RELIEF_NOTE = {fatigue:'든든함 · 환경 피로 경감',wet:'따뜻함 · 젖음 경감',wind:'상쾌함 · 바람 피로 경감'};

// 층을 지날 때(recordNpcFloorPassage) 집밥의 여운 다음에 쓴다.
export function mealPassageRelief(state,exposure) {
  const meal=activeOf(state,'passage');
  if (!meal || !exposure) return null;
  const key=MEAL_BUFFS[meal.buff].key;
  if (!(exposure[key]>0)) return null;
  exposure[key]=Math.max(0,exposure[key]-1);
  spend(state);
  return RELIEF_NOTE[key];
}

// 넉넉한 마음: 선물할 때 호감 +1. 실제로 선물할 때만 횟수를 쓴다.
export function mealGiftBonus(state,{spendCharge=false}={}) {
  const meal=activeOf(state,'gift');
  if (!meal) return 0;
  if (spendCharge) spend(state);
  return 1;
}

// 전투. 라운드를 짤 때는 읽기만 하고, 라운드를 적용할 때(applyCombatRoundEffects) 횟수를 쓴다.
export function mealCombatEffects(state,round) {
  const meal=activeMeal(state);
  if (!meal) return {guard:0,ember:0,mana:0};
  const kind=MEAL_BUFFS[meal.buff].kind;
  return {
    guard:kind==='guard' && round===1 ? 15 : 0,
    ember:kind==='ember' && round<=3 ? 10 : 0,
    mana:kind==='mana' ? usesManaRecoverySlots(state) ? (round%3===0 ? manaSlotMpGain(state,1) : 0) : 2 : 0,
  };
}
// 뱃심 · 불씨는 전투 한 번(첫 라운드)마다 한 번씩 쓴다. 마력 순환은 시간으로만 끝난다.
export function spendMealOnRound(state,round) {
  const meal=activeMeal(state);
  if (!meal || round!==1) return;
  const kind=MEAL_BUFFS[meal.buff].kind;
  if (kind==='guard' || kind==='ember') spend(state);
}
