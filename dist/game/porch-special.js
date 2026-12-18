import {canReceivePorchVisitHere,porchSlotKey,porchUnavailablePeople,pushGateLog,recordPorchDialogue} from './gate-notes.js';
import {porchDialogue} from './porch-dialogue.js';
import {PORCH_SPECIAL_GUESTS,gateItemName,hasMetPorchSpecial} from './gate-notes-data.js';
import {KITCHEN_DISHES,kitchenItems} from './kitchen-data.js';
import {TOWER_LOOT} from './tower-db-data.js';
import {riverFish} from './floor-reward-plans.js';
import {npcServices,npcServiceItems} from './tower-npc-services.js';
import {towerNpcs} from './tower-npc-data.js';
import {yardBlock} from './yard.js';
import {worldTime} from './world-clock.js';

const lunch=npcServiceItems.find(item=>item.id==='item.npc.lunch');
const foodLoot=TOWER_LOOT.filter(item=>item.tags?.includes('food'));
const foodIds=new Set([...KITCHEN_DISHES.flatMap(dish=>dish.ingredients.flatMap(spec=>spec.ids)),...foodLoot.map(item=>item.id),riverFish.id]);
const itemNames=new Map([...kitchenItems,...foodLoot,riverFish].map(item=>[item.id,item.name]));
const recipeLabels=new Map(KITCHEN_DISHES.flatMap(dish=>dish.ingredients.flatMap(spec=>spec.ids.map(id=>[id,spec.label]))));
const TASTES=Object.freeze([{id:'salty',label:'조금 짜요',flavor:'싱거운'},{id:'right',label:'딱 좋아요'},{id:'mild',label:'조금 싱거워요',flavor:'짭짤한'}]);
const SOHA_STORIES=Object.freeze([
  '나루에서 주운 외투 단추에는 양철 지붕과 빈 양동이의 빗소리가 함께 남아 있었어요. 사공에게 그 소리를 물어보고 나서야 단추가 떨어진 집을 찾았지요.',
  '유리와 헝겊과 양철은 같은 비를 맞아도 다르게 울어요. 우산을 거꾸로 받치는 건, 귀 기울이는 동안 물건에 새 빗방울이 닿지 않게 하려는 거예요.',
  '물건이 들려주는 데까지는 여기 적고, 그 뒤는 빈 줄로 남겨 둬요. 문이 열렸는지, 새 단추를 달았는지는 다녀온 사람이 들려줄 이야기니까요.',
]);

function currentGuest(state,person) {
  const spec=PORCH_SPECIAL_GUESTS.find(guest=>guest.name===person && guest.activity);
  if (!spec || !hasMetPorchSpecial(state,spec.npcId) || !canReceivePorchVisitHere(state) || porchUnavailablePeople(state).has(person)) return null;
  const gate=state.tower?.yard?.gate,key=porchSlotKey(state);
  const guest=gate?.guests?.find(guest=>guest.rare && guest.person===person && guest.arrivedSlot===key);
  return gate?.lastSlotKey===key && guest ? {spec,guest,key} : null;
}

function preference(state) {
  return state.log.findLast(line=>line.role==='system' && line.npcService?.npcId==='NPC03' && line.npcService.kind==='salt')?.npcService.flavor || '';
}
function boriFoods(state) {
  return [...foodIds].filter(id=>state.items[id]>0).map(id=>{
    const gateName=gateItemName(id);
    return {id,name:itemNames.get(id) || (gateName!==id ? gateName : recipeLabels.get(id) || id),owned:state.items[id]};
  }).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
}
function sohaOffers(state) {
  const stops=state.tower.regionalNpcStops.filter(stop=>stop.met && stop.npcId==='NPC06');
  if (!stops.length) return [];
  const npc={...towerNpcs.find(npc=>npc.id==='NPC06'),floor:Math.max(...stops.map(stop=>stop.floor))};
  // 탑에서 시작한 감정과 평상에서 시작한 감정이 같은 장부를 사용한다.
  return npcServices(state,npc).filter(offer=>['appraise','appraise-end'].includes(offer.npcService.kind));
}
function storyFor(key) {
  let seed=0;for (const char of key) seed=(seed*31+char.charCodeAt(0))>>>0;
  return SOHA_STORIES[seed%SOHA_STORIES.length];
}

export function porchSpecialView(state,person) {
  const current=currentGuest(state,person);
  if (!current) return null;
  const {spec,guest,key}=current,done=guest.done || {};
  const dialogue=done.specialTalk && !done.talkChoice ? null : porchDialogue(person,key,done.talkChoice);
  const base={person,visitKey:key,revision:state.field.revision,title:spec.activity,done,greeting:guest.ex || spec.ex,dialogue};
  if (spec.npcId==='NPC03') {
    const flavor=preference(state);
    return {...base,kind:'bori',flavor,tastes:TASTES,foods:boriFoods(state),
      lunchBlocked:!Number.isSafeInteger((state.items[lunch.id] || 0)+1) ? '가방에 도시락을 더 넣을 수 없어.' : '',
      greeting:flavor ? `지난번에 말한 ${flavor} 간, 기억하고 있지. 오늘은 네 작은 냄비를 따로 들고 왔어.` : base.greeting};
  }
  return {...base,kind:'soha',story:storyFor(key),
    appraisals:sohaOffers(state).map(offer=>({id:offer.id,label:offer.label,kind:offer.npcService.kind}))};
}

function guard(state,{person,visitKey,expectedRevision}) {
  const reason=yardBlock(state);
  if (reason) throw Error(reason);
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (state.field.revision!==expectedRevision) throw Error('평상 상황이 바뀌었어. 다시 확인해 줘.');
  const current=currentGuest(state,person);
  if (!current || current.key!==visitKey) throw Error('지금 평상에 머무는 이번 방문의 손님이 아니야.');
  return current;
}
function remember(state,current,text,details={},npcService=null) {
  const {spec,key}=current;
  state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,day:worldTime(state).day,text,
    gateAction:{person:spec.name,kind:'special-visit',visitKey:key,...details},...(npcService ? {npcService} : {})});
  pushGateLog(state,text);
  state.field.revision++;
  return {ok:true,message:text};
}

export function performPorchSpecial(state,command) {
  const current=guard(state,command),{guest,spec}=current;
  const done=guest.done || {},{kind,choice=''}=command;
  if (spec.npcId==='NPC03' && kind==='taste') {
    if (done.taste) throw Error('이번 방문에는 이미 간을 봐 주었어.');
    const taste=TASTES.find(taste=>taste.id===choice);
    if (!taste) throw Error('간보기 응답을 골라 줘.');
    const flavor=taste.flavor || preference(state) || '담백한';
    const message=`보리 영감에게 “${taste.label}”라고 말했다. 영감이 다음에도 ${flavor} 간을 기억해 두겠다고 했다.`;
    guest.done={...done,taste:message};
    return remember(state,current,message,{request:'냄비의 간을 봐 달라는 부탁',choice:`${taste.label} · ${flavor} 간`,reply:`다음에는 ${flavor} 간으로 준비하마.`},
      {npcId:'NPC03',kind:'salt',flavor,porch:true});
  }
  if (spec.npcId==='NPC03' && kind==='lunch') {
    if (done.lunch) throw Error('이번 방문의 도시락은 이미 받았어.');
    const food=boriFoods(state).find(item=>item.id===choice);
    if (!food) throw Error('가방에서 보탤 식재료 한 가지를 골라 줘.');
    if (!Number.isSafeInteger((state.items[lunch.id] || 0)+1)) throw Error('가방에 도시락을 더 넣을 수 없어.');
    const flavor=preference(state) || '담백한';
    const message=`보리 영감에게 ${food.name} 1개를 보태고 ${flavor} 간으로 만든 두 수저 도시락 1개를 받았다.`;
    state.items[food.id]--;state.items[lunch.id]=(state.items[lunch.id] || 0)+1;
    guest.done={...done,lunch:message};
    return remember(state,current,message,{request:'함께 도시락 한 끼 싸기',givenItem:`${food.name} ×1`,rewardItem:'두 수저 도시락 ×1',choice:`${flavor} 간`},
      {npcId:'NPC03',kind:'lunch',itemId:food.id,porch:true,items:[{id:food.id,name:food.name,delta:-1},{id:lunch.id,name:lunch.name,delta:1}]});
  }
  if (spec.npcId==='NPC06' && kind==='story') {
    if (done.story) throw Error('이번 방문의 빗소리 이야기는 이미 들었어.');
    const story=storyFor(current.key);
    guest.done={...done,story};
    return remember(state,current,'소해와 처마 아래서 유실물의 빗소리 이야기를 나눴다.',{choice:'유실물의 빗소리 이야기 듣기',reply:story});
  }
  if (spec.npcId==='NPC06' && kind==='appraise') {
    if (done.appraisal) throw Error('이번 방문에는 이미 유실물 장부를 함께 살폈어.');
    const offer=sohaOffers(state).find(offer=>offer.id===choice);
    if (!offer) throw Error('지금 감정하거나 후일담을 전할 수 없는 물건이야.');
    guest.done={...done,appraisal:offer.prose};
    return remember(state,current,offer.prose,{choice:offer.label,reply:offer.prose},{...offer.npcService,porch:true});
  }
  throw Error('이 손님에게 할 수 없는 평상 행동이야.');
}

export function startPorchSpecialTalk(state,command) {
  const {guest,spec,key}=guard(state,command);
  if (guest.done?.specialTalk) throw Error('이번 인사에는 이미 답했어.');
  if (!command.choice) throw Error('답을 골라 줘.');
  const dialogue=porchDialogue(spec.name,key,command.choice);
  guest.done={...guest.done,specialTalk:true,talkChoice:command.choice};
  state.field.revision++;
  return recordPorchDialogue(state,spec.name,dialogue);
}
