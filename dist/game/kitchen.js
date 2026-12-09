// 뒤뜰 주방. 화덕에 요리를 올리고, 다 되면 꺼내 먹거나 선물한다 (KITCHEN-PLAN.md 1단계).
// 상태 tower.yard.kitchen = {v:1, stoves:[null | {dish,qty,at,ready}], meal:null | {buff,until,charges}}
//   stoves 화덕 칸. 처음 2칸, 「화덕 늘리기」로 3칸.  dish 요리 id · qty 인분 · at 올린 뒤뜰 분 · ready 다 되는 뒤뜰 분
//   meal   지금 식사 효과(kitchen-meal.js)
// 창 행동은 턴을 쓰지 않는다. 올리기 · 꺼내기 · 장보기는 탑 밖에서만 한다(텃밭과 같은 규칙).
import {
  KITCHEN_DISHES,KITCHEN_MAX_SERVINGS,KITCHEN_MEAL_CHARGES,KITCHEN_MEAL_MINUTES,KITCHEN_STOVE_COST,KITCHEN_STOVES,KITCHEN_STOVES_MAX,
  MEAL_BUFFS,PANTRY,kitchenDishById,kitchenDishByItem,kitchenKindById,pantryById,
} from './kitchen-data.js';
import {activeMeal,initialKitchen,validKitchen} from './kitchen-meal.js';
import {backyardMinutes} from './world-clock.js';
import {tendingRemotely,yardBlock,yardOpen} from './yard.js';
import {josa} from './cats.js';
import {changePlayResource,playResource} from './play-resources.js';
import {changeCompanionHp,injuredCompanions} from './party-health.js';
import {travellingParty} from './party.js';

const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const now = state=>backyardMinutes(state?.clock);
const LOG_LIMIT = 20;

const kitchenOf = state=>state?.tower?.yard?.kitchen || null;
function ensureKitchen(state) {
  const yard=state?.tower?.yard;
  if (!plain(yard)) throw new Error('뒤뜰이 아직 없어.');
  if (!plain(yard.kitchen)) yard.kitchen=initialKitchen();
  return yard.kitchen;
}

// ------------------------------------------------------------------ 조회

export const kitchenOpen = state=>yardOpen(state);
export function kitchenBlock(state) {
  return yardBlock(state);
}

const count = (state,id)=>Math.max(0,state.items?.[id] || 0);

// 재료를 순서대로 덜어 본다. 묶음끼리 같은 아이템을 나눠 쓰더라도 두 번 세지 않는다.
function planIngredients(state,dish,qty) {
  const left=new Map();
  const take=[];
  const rows=dish.ingredients.map(spec=>{
    const need=spec.qty*qty;
    let got=0;
    for (const id of spec.ids) {
      if (got>=need) break;
      const have=left.has(id) ? left.get(id) : count(state,id);
      const use=Math.min(have,need-got);
      if (use>0) { left.set(id,have-use); take.push([id,use]); got+=use; }
      else if (!left.has(id)) left.set(id,have);
    }
    const owned=spec.ids.reduce((sum,id)=>sum+count(state,id),0);
    return {label:spec.label,qty:need,owned,ok:got>=need};
  });
  return {rows,ok:rows.every(row=>row.ok),take};
}

export function kitchenStoves(state) {
  const k=kitchenOf(state), t=now(state);
  const stoves=k?.stoves || Array.from({length:KITCHEN_STOVES},()=>null);
  return stoves.map((stove,index)=>{
    if (!stove) return {index,empty:true};
    const dish=kitchenDishById.get(stove.dish);
    return {index,empty:false,dish,qty:stove.qty,done:t>=stove.ready,left:Math.max(0,stove.ready-t),
      progress:Math.max(0,Math.min(1,(t-stove.at)/(stove.ready-stove.at)))};
  });
}

export const kitchenReadyCount = state=>kitchenOpen(state) ? kitchenStoves(state).filter(stove=>!stove.empty && stove.done).length : 0;

// 수첩 한 줄: 요리 · 재료 충족 · 가방에 든 수
export function kitchenRecipes(state,qty=1) {
  return KITCHEN_DISHES.map(dish=>{
    const plan=planIngredients(state,dish,qty);
    return {dish,kind:kitchenKindById.get(dish.kind),needs:plan.rows,ok:plan.ok,owned:count(state,dish.itemId)};
  });
}

export function kitchenPantry(state) {
  return PANTRY.map(item=>({item,owned:count(state,item.id)}));
}

// 식탁: 가방에 있는 주방 요리.
export function kitchenTable(state) {
  return KITCHEN_DISHES.map(dish=>({dish,owned:count(state,dish.itemId)})).filter(row=>row.owned>0);
}

export function kitchenStoveUpgrade(state) {
  const k=kitchenOf(state);
  const n=k?.stoves.length ?? KITCHEN_STOVES;
  return n>=KITCHEN_STOVES_MAX ? null : {cost:KITCHEN_STOVE_COST,next:n+1};
}

// ------------------------------------------------------------------ 행동

function note(state,text) {
  const y=state.tower.yard;
  if (Array.isArray(y.log)) {
    y.log.unshift(text.slice(0,240));
    y.log.length=Math.min(y.log.length,LOG_LIMIT);
  }
  return text;
}
const where = state=>tendingRemotely(state) ? '관리인에게 맡겼다 · ' : '';
function guard(state) {
  if (!kitchenOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 주방이 열린다.');
  const reason=kitchenBlock(state);
  if (reason) throw new Error(reason);
}
function addItem(state,id,qty) {
  const next=count(state,id)+qty;
  if (!Number.isSafeInteger(next)) throw new Error('가방이 가득 찼어.');
  state.items[id]=next;
}

export function cookDish(state,dishId,qty=1,stoveIndex=null) {
  guard(state);
  const dish=kitchenDishById.get(dishId);
  if (!dish) throw new Error('수첩에 없는 요리야.');
  const servings=Number(qty);
  if (!Number.isSafeInteger(servings) || servings<1 || servings>KITCHEN_MAX_SERVINGS) throw new Error('한 번에 1~'+KITCHEN_MAX_SERVINGS+'인분까지 만들 수 있어.');
  const k=ensureKitchen(state);
  const index=stoveIndex===null || stoveIndex===undefined || stoveIndex==='' ? k.stoves.findIndex(stove=>stove===null) : Number(stoveIndex);
  if (index<0) throw new Error('빈 화덕이 없어. 다 된 요리를 먼저 꺼내 줘.');
  if (!Number.isSafeInteger(index) || index>=k.stoves.length) throw new Error('없는 화덕이야.');
  if (k.stoves[index]) throw new Error('그 화덕은 이미 쓰고 있어.');
  const plan=planIngredients(state,dish,servings);
  if (!plan.ok) throw new Error(plan.rows.find(row=>!row.ok).label+' '+josa('재료','이','가')+' 모자라.');
  for (const [id,use] of plan.take) state.items[id]=count(state,id)-use;
  const t=now(state);
  k.stoves[index]={dish:dish.id,qty:servings,at:t,ready:t+dish.minutes,used:plan.take.map(([id,n])=>[id,n])};
  return note(state,where(state)+'화덕 '+(index+1)+'에 '+josa(dish.name,'을','를')+' '+servings+'인분 올렸다');
}

export function takeOutDish(state,stoveIndex) {
  guard(state);
  const k=ensureKitchen(state), index=Number(stoveIndex);
  const stove=k.stoves[index];
  if (!stove) throw new Error('빈 화덕이야.');
  if (now(state)<stove.ready) throw new Error('아직 익는 중이야.');
  const dish=kitchenDishById.get(stove.dish);
  addItem(state,dish.itemId,stove.qty);
  k.stoves[index]=null;
  return note(state,'화덕 '+(index+1)+'에서 '+dish.name+' '+stove.qty+'인분을 꺼냈다');
}

export function takeOutAll(state) {
  guard(state);
  const ready=kitchenStoves(state).filter(stove=>!stove.empty && stove.done);
  if (!ready.length) throw new Error('다 된 요리가 없어.');
  ready.forEach(stove=>takeOutDish(state,stove.index));
  return '다 된 요리 '+ready.length+'가지를 꺼냈다';
}

// 다 되기 전에 내리면 덜어 쓴 재료를 그대로 돌려받는다.
export function cancelCook(state,stoveIndex) {
  guard(state);
  const k=ensureKitchen(state), index=Number(stoveIndex);
  const stove=k.stoves[index];
  if (!stove) throw new Error('빈 화덕이야.');
  if (now(state)>=stove.ready) throw new Error('이미 다 됐어. 꺼내기만 하면 돼.');
  const dish=kitchenDishById.get(stove.dish);
  for (const [id,n] of stove.used) addItem(state,id,n);
  k.stoves[index]=null;
  return note(state,'화덕 '+(index+1)+'의 '+josa(dish.name,'을','를')+' 내리고 재료를 돌려받았다');
}

export function buyPantry(state,id,qty=1) {
  guard(state);
  const item=pantryById.get(id);
  const n=Number(qty);
  if (!item) throw new Error('주방 장보기에 없는 재료야.');
  if (!Number.isSafeInteger(n) || n<1 || n>20) throw new Error('한 번에 1~20개까지 살 수 있어.');
  const cost=item.price*n;
  if ((state.field?.coins ?? 0)<cost) throw new Error('동화 '+cost+'닢이 필요해.');
  state.field.coins-=cost;
  addItem(state,item.id,n);
  return note(state,where(state)+item.name+' '+n+'개를 샀다 · '+cost+'닢');
}

export function addStove(state) {
  guard(state);
  const k=ensureKitchen(state);
  const up=kitchenStoveUpgrade(state);
  if (!up) throw new Error('화덕을 더 늘릴 수 없어.');
  if ((state.field?.coins ?? 0)<up.cost) throw new Error('동화 '+up.cost+'닢이 필요해.');
  state.field.coins-=up.cost;
  k.stoves.push(null);
  return note(state,'화덕을 하나 더 놓았다 · '+up.cost+'닢');
}

// ------------------------------------------------------------------ 먹기 (가방의 「사용」과 주방 식탁의 「먹기」가 같이 쓴다)

const percentOf = (maximum,pct)=>Math.max(1,Math.round(maximum*pct/100));

// 주방에서 새로 만든 요리만 맡는다. 연구실에서 옮겨 온 요리는 원래 효과(utility · effect)를 그대로 쓴다.
export function kitchenDishUse(state,item) {
  const dish=kitchenDishByItem.get(item?.id);
  if (!dish || dish.legacyId) return null;
  const hp=playResource(state,'hp'), mp=playResource(state,'mp');
  const hpRoom=(dish.hp || dish.party) && Number.isInteger(hp.current) && Number.isInteger(hp.maximum) && hp.current<hp.maximum;
  const mpRoom=dish.mp && Number.isInteger(mp.current) && Number.isInteger(mp.maximum) && mp.current<mp.maximum;
  const partyRoom=dish.party && injuredCompanions(state).length>0;
  const buff=Boolean(dish.buff);
  const parts=[dish.hp && 'HP '+dish.hp+'%',dish.mp && 'MP '+dish.mp+'%',dish.party && '일행 HP '+dish.party+'%',buff && MEAL_BUFFS[dish.buff].label].filter(Boolean);
  return {label:'먹기 · '+parts.join(' · '),blocked:hpRoom || mpRoom || partyRoom || buff ? '' : '배도 부르고 기운도 가득 찼어.'};
}

export function eatKitchenDish(state,item) {
  const check=kitchenDishUse(state,item);
  if (!check) throw new Error('주방 요리가 아니야.');
  if (check.blocked) throw new Error(check.blocked);
  if (!(count(state,item.id)>0)) throw new Error('가방에 없는 요리야.');
  const dish=kitchenDishByItem.get(item.id);
  state.items[item.id]--;
  const notes=[];
  const hpPct=dish.hp || dish.party;
  if (hpPct) {
    const {maximum}=playResource(state,'hp');
    const gain=Number.isInteger(maximum) ? changePlayResource(state,'hp',percentOf(maximum,hpPct)) : 0;
    if (gain>0) notes.push('HP +'+gain);
  }
  if (dish.mp) {
    const {maximum}=playResource(state,'mp');
    const gain=Number.isInteger(maximum) ? changePlayResource(state,'mp',percentOf(maximum,dish.mp)) : 0;
    if (gain>0) notes.push('MP +'+gain);
  }
  if (dish.party) {
    for (const row of injuredCompanions(state)) {
      const gain=changeCompanionHp(state,row.name,percentOf(row.maximum,dish.party));
      if (gain>0) notes.push(row.name+' HP +'+gain);
    }
  }
  if (dish.buff) {
    const buff=MEAL_BUFFS[dish.buff];
    if (buff.key) {
      const k=ensureKitchen(state);
      k.meal={buff:dish.buff,until:now(state)+KITCHEN_MEAL_MINUTES,charges:KITCHEN_MEAL_CHARGES};
      notes.push('효과 · '+buff.label);
    } else if (dish.buff==='clear') {
      if (!state.field.focused) { state.field.focused=true; notes.push('집중(+1) 준비'); }
    }
  }
  return {text:dish.name+' 1개를 먹었다 · '+(notes.join(' · ') || '잘 먹었다')+'.'};
}

export {activeMeal,initialKitchen,validKitchen};
export const kitchenParty = state=>travellingParty(state);
