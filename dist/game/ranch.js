// 목장 엔진. 0층 뒤뜰의 작은 우리·큰 축사·마구간, 12성향 당번 배치, 심부름 파견대를 계산한다.
// 상태는 tower.yard.ranch에 두어 되돌리기·백업·장면 재생성에 함께 들어간다.
import {
  BABY_GROW_MIN,DAY_MIN,EXPEDITION_TARGETS,expeditionTargetById,FEED_BOOST_MIN,INCUBATE_MIN,
  EXTRA_HORSE_TRAVEL,MAX_TRAVEL_REDUCTION,RANCH_AGING_RECIPES,RANCH_AGING_SLOTS,RANCH_ALL_BREEDS,RANCH_FACILITIES,RANCH_HAY,RANCH_HAY_BUNDLES,RANCH_OPEN_FLOOR,
  RANCH_PRODUCE_ITEMS,RANCH_RECIPES,RANCH_STOCK_MAX,ranchAgingRecipeById,ranchBreed,ranchRecipeById,RANCH_SPECIES,RANCH_SPECIES_LIST,sheepWoolColor,WATCH_FEED_BONUS_MIN,
} from './ranch-data.js';
import {RANCH_SHEETS} from './ranch-sheets.js';
import {pickRanchName} from './ranch-names.js';
import {animalEntry,catDuties,catDisplayName,catRoster,josa} from './cats.js';
import {backyardDay,backyardMinutes} from './world-clock.js';
import {combatEngaged} from './combat-rules.js';
import {yardHome} from './yard.js';
import {yardItems} from './yard-data.js';
import {addToShipping,SHIP_ALL_SKIP,settleRanchShipping,shippable,shippingView,shipPrice,validShipped,validShipping} from './ranch-shipping.js';
import {RANCH_AGING_SLOTS_MAX,hasYardUpgrade,ranchAgingSlotCap} from './yard-upgrades-data.js';

const MAX_ANIMALS = 40;
// 작은 우리와 큰 축사는 최대 규모가 되면 한 채를 더 짓는다(시설마다 최대 2채). 둘째 채의 단계는 builds.coop2 · builds.barn2에 둔다.
const SECOND_BUILD = Object.freeze({coop:'coop2',barn:'barn2'});
const SECOND_BUILD_COST = Object.freeze({coop:120,barn:200});
// 축산: 같은 종 어른 두 마리를 짝지으면 새끼가 태어난다. 시설마다 한 쌍씩.
const BREED_MIN = Object.freeze({coop:2*DAY_MIN,barn:3*DAY_MIN,stable:4*DAY_MIN});
const BREED_REST_MIN = 5*DAY_MIN;
const BREED_HAY = 2;
// 출하: 새끼는 분양가의 절반, 어른은 8할에서 시작해 거둔 횟수(말은 기른 날수)마다 1할씩, 2배까지 오른다.
const SELL_GROWTH_STEPS = 12;
const DINO_BASE_PRICE = 60;
const HEAVY_HORSES = new Set(['Donkey','Mule','BelgianDraft','Shire','Haflinger','Fjord']);
const MAX_EXPEDITIONS = 3;
const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const nowMinutes = state=>backyardMinutes(state?.clock);
const today = state=>backyardDay(state?.clock);
const expeditionItemNames=new Map([...RANCH_PRODUCE_ITEMS,...yardItems].map(item=>[item.id,item.name]));
const EXPEDITION_RECEIPT_PREFIX='파견 꾸러미 · ';

function hashSeed(text) {
  let h=2166136261;
  for (const ch of String(text)) h=Math.imul(h^ch.charCodeAt(0),16777619);
  return h>>>0;
}

const ranch = state=>state?.tower?.yard?.ranch || null;
const yard = state=>state?.tower?.yard || null;
const mountByUid = (r,uid)=>typeof uid==='string'
  ? r?.animals.find(a=>a?.uid===uid && RANCH_SPECIES[a.species]?.facility==='stable') : undefined;
const livestockNameSeed = (state,a)=>String(state?.id || '')+'/ranch-name/'+a.uid+'/'+a.species+'/'+a.breed;
const validLivestockName = name=>typeof name==='string' && name.length>=1 && name.length<=20 && !/[\p{C}<>]/u.test(name);

function validHousemateMount(r) {
  const pick=r.housemateMount;
  return plain(pick) && typeof pick.person==='string' && pick.person.length>0 && pick.person.length<=40 &&
    pick.uid!==r.mountUid && Boolean(mountByUid(r,pick.uid));
}

function availableLivestockUid(base,used) {
  let uid=base;
  for (let number=2; used.has(uid); number++) {
    const suffix='-'+number;
    uid=base.slice(0,24-suffix.length)+suffix;
  }
  return uid;
}

// 예전 자동 이름은 품종 id 자체였다. 저장·되돌리기 기록은 건드리지 않고 같은 개체에는 늘 같은 이름을 보인다.
// 직접 붙인 이름은 품종 id와 같더라도 nameCustom으로 구분한다.
export function livestockDisplayName(state,a) {
  if (!a) return '';
  if (a.nameCustom!==true && a.name===ranchBreed(a.species,a.breed)?.id) {
    return pickRanchName('legacy/ranch-name/'+a.uid+'/'+a.species+'/'+a.breed);
  }
  return a.name;
}
function newLivestockName(state,a) {
  return pickRanchName(livestockNameSeed(state,a),(ranch(state)?.animals || []).map(other=>livestockDisplayName(state,other)));
}

function pushLog(state,text) {
  const y=yard(state);
  if (!y || !Array.isArray(y.log)) return;
  y.log=[String(text).slice(0,240),...y.log].slice(0,20);
}
function addItem(state,id,count=1) {
  if (!state.items) state.items={};
  state.items[id]=(state.items[id] || 0)+count;
}
function useItem(state,id,count=1) {
  if ((state.items?.[id] || 0)<count) return false;
  state.items[id]-=count;
  if (state.items[id]<=0) delete state.items[id];
  return true;
}

// ------------------------------------------------------------------ 저장 상태 · 검증

export function initialRanch() {
  return {
    v:1,
    builds:{coop:1,barn:0,stable:0},
    animals:[],
    incubator:null,
    duties:{coop:[],barn:[],stable:[]},
    expeditions:[],
    codex:[],
    breeding:[],
  };
}

export function restoreRanch(y) {
  if (!plain(y)) return;
  if (!Object.hasOwn(y,'ranch') || !plain(y.ranch)) {
    y.ranch=initialRanch();
    return;
  }
  const r=y.ranch;
  if (!plain(r.builds)) r.builds={coop:1,barn:0,stable:0};
  if (!Array.isArray(r.animals)) r.animals=[];
  // Older adoptions could reuse an ID after a same-minute sale.
  const used=new Set(r.animals.map(animal=>animal?.uid));
  const seen=new Set();
  for (const animal of r.animals) {
    if (typeof animal?.uid!=='string') continue;
    if (seen.has(animal.uid) && RANCH_SPECIES[animal.species]?.facility==='stable') {
      animal.uid=availableLivestockUid(animal.uid,used);
      used.add(animal.uid);
    }
    seen.add(animal.uid);
  }
  if (Object.hasOwn(r,'mountUid') && !mountByUid(r,r.mountUid)) delete r.mountUid;
  if (Object.hasOwn(r,'housemateMount') &&
      (!validHousemateMount(r) || r.housemateMount.person!==y.home?.mate)) delete r.housemateMount;
  if (!Object.hasOwn(r,'incubator')) r.incubator=null;
  if (!plain(r.duties)) r.duties={coop:[],barn:[],stable:[]};
  for (const k of ['coop','barn','stable']) if (!Array.isArray(r.duties[k])) r.duties[k]=[];
  if (!Array.isArray(r.expeditions)) r.expeditions=[];
  if (!Array.isArray(r.codex)) r.codex=[];
  if (!Array.isArray(r.breeding)) r.breeding=[];
}

function validAnimal(a) {
  if (!plain(a) || typeof a.uid!=='string' || a.uid.length<2 || a.uid.length>24) return false;
  if (!ranchBreed(a.species,a.breed)) return false;
  if (typeof a.name!=='string' || a.name.length<1 || a.name.length>20) return false;
  if (a.nameCustom!==undefined && typeof a.nameCustom!=='boolean') return false;
  if (!whole(a.bornAt) || !whole(a.lastProduceAt) || !whole(a.boost)) return false;
  if (!(Number.isSafeInteger(a.fedDay) && a.fedDay>=-1)) return false;
  if (a.shearedAt!==undefined && !whole(a.shearedAt)) return false;
  if (a.tack!==undefined && !(plain(a.tack) && typeof a.tack.bridle==='boolean' && typeof a.tack.saddle==='boolean')) return false;
  if (a.harvests!==undefined && !whole(a.harvests)) return false;
  if (a.bredAt!==undefined && !whole(a.bredAt)) return false;
  if (a.bornHere!==undefined && a.bornHere!==true) return false;
  if (a.house!==undefined && a.house!==2) return false;
  return true;
}

export function validRanch(r) {
  if (r===undefined) return true;
  if (!plain(r) || r.v!==1) return false;
  if (!plain(r.builds)) return false;
  for (const k of ['coop','barn','stable']) {
    const lv=r.builds[k];
    if (!whole(lv) || lv>=RANCH_FACILITIES[k].capacities.length) return false;
  }
  for (const [k,key] of Object.entries(SECOND_BUILD)) {
    const lv=r.builds[key];
    if (lv===undefined) continue;
    const top=RANCH_FACILITIES[k].capacities.length-1;
    if (!whole(lv) || lv<1 || lv>top || r.builds[k]!==top) return false;
  }
  if (r.breeding!==undefined) {
    if (!Array.isArray(r.breeding) || r.breeding.length>3 || new Set(r.breeding.map(b=>b?.facility)).size!==r.breeding.length) return false;
    for (const b of r.breeding) {
      if (!plain(b) || !Object.hasOwn(RANCH_FACILITIES,b.facility) || RANCH_SPECIES[b.species]?.facility!==b.facility || !ranchBreed(b.species,b.breed)) return false;
      if (!Array.isArray(b.parents) || b.parents.length!==2 || b.parents[0]===b.parents[1] || !b.parents.every(id=>typeof id==='string')) return false;
      if (!whole(b.startedAt) || !whole(b.readyAt) || b.readyAt<=b.startedAt) return false;
    }
  }
  if (!Array.isArray(r.animals) || r.animals.length>MAX_ANIMALS || !r.animals.every(validAnimal)) return false;
  if (r.mountUid!==undefined && !mountByUid(r,r.mountUid)) return false;
  if (r.housemateMount!==undefined && !validHousemateMount(r)) return false;
  if (r.incubator!==null) {
    const inc=r.incubator;
    if (!plain(inc) || !ranchBreed('dino',inc.breed) || !whole(inc.startedAt) || !whole(inc.readyAt) || inc.readyAt<=inc.startedAt) return false;
  }
  if (!plain(r.duties)) return false;
  for (const k of ['coop','barn','stable']) {
    const arr=r.duties[k];
    if (!Array.isArray(arr) || arr.length>RANCH_FACILITIES[k].dutyMax || new Set(arr).size!==arr.length || !arr.every(id=>typeof id==='string')) return false;
  }
  if (!Array.isArray(r.expeditions) || r.expeditions.length>MAX_EXPEDITIONS) return false;
  for (const e of r.expeditions) {
    if (!plain(e) || typeof e.id!=='string' || !expeditionTargetById.has(e.target)) return false;
    if (!Array.isArray(e.petIds) || e.petIds.length<2 || e.petIds.length>4 || !e.petIds.every(id=>typeof id==='string')) return false;
    if (!whole(e.startedAt) || !whole(e.readyAt) || e.readyAt<=e.startedAt) return false;
  }
  if (!Array.isArray(r.codex) || new Set(r.codex).size!==r.codex.length || !r.codex.every(k=>typeof k==='string' && k.includes('/'))) return false;
  if (r.aging!==undefined) {
    if (!Array.isArray(r.aging) || r.aging.length>RANCH_AGING_SLOTS_MAX) return false;
    for (const job of r.aging) {
      if (!plain(job) || typeof job.id!=='string' || !ranchAgingRecipeById.has(job.recipeId)) return false;
      if (!whole(job.startedAt) || !whole(job.readyAt) || job.readyAt<=job.startedAt) return false;
    }
  }
  if (!validShipping(r.shipping) || !validShipped(r.shipped)) return false;
  return true;
}

// ------------------------------------------------------------------ 조회 · 상태 계산

export const ranchOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(RANCH_OPEN_FLOOR));

export function ranchBlock(state) {
  if (!ranchOpen(state)) return '목장은 '+RANCH_OPEN_FLOOR+'층을 공략하면 열려.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '전투 중에는 목장을 돌볼 수 없어.';
  if (state.tower?.activeRoom) return '곁방 안에서는 목장을 돌볼 수 없어.';
  const match=/^tower(\d+)$/u.exec(state.place || '');
  if (match && Number(match[1])>0) return '탑 밖(0층이나 도시)에 있을 때 목장을 돌볼 수 있어.';
  return null;
}

export function facilityCapacity(state,facilityId) {
  const r=ranch(state), f=RANCH_FACILITIES[facilityId];
  if (!r || !f) return 0;
  const second=SECOND_BUILD[facilityId];
  return (f.capacities[r.builds[facilityId] || 0] || 0)+(second ? f.capacities[r.builds[second] || 0] || 0 : 0);
}

// 채(동)별 자리. 가축은 첫째 채에 살고, house가 2면 둘째 채에 산다.
export function houseCapacity(state,facilityId,house) {
  const r=ranch(state), f=RANCH_FACILITIES[facilityId];
  if (!r || !f) return 0;
  const key=house===2 ? SECOND_BUILD[facilityId] : facilityId;
  return key ? f.capacities[r.builds[key] || 0] || 0 : 0;
}
export const houseOf = a=>a?.house===2 ? 2 : 1;
export const houseAnimals = (state,facilityId,house)=>facilityAnimals(state,facilityId).filter(a=>houseOf(a)===house);
// 새 식구가 들어갈 채. 첫째 채부터 채우고, 두 채 모두 차면 0.
function freeHouse(state,facilityId) {
  for (const house of [1,2]) if (houseAnimals(state,facilityId,house).length<houseCapacity(state,facilityId,house)) return house;
  return 0;
}
const settle = (state,rec,facilityId)=>{ if (freeHouse(state,facilityId)===2) rec.house=2; return rec; };

// 다른 채로 옮긴다(작은 우리 · 큰 축사에 둘째 채가 있을 때).
export function moveLivestock(state,uid) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const a=ranch(state)?.animals.find(x=>x.uid===uid);
  if (!a) return {ok:false,reason:'목장에 없는 동물이야.'};
  const facilityId=RANCH_SPECIES[a.species].facility, f=RANCH_FACILITIES[facilityId];
  const to=houseOf(a)===1 ? 2 : 1;
  if (!houseCapacity(state,facilityId,2)) return {ok:false,reason:f.label+' 둘째 채를 지어야 옮길 수 있어.'};
  if (houseAnimals(state,facilityId,to).length>=houseCapacity(state,facilityId,to)) return {ok:false,reason:f.label+' '+(to===2 ? '둘째' : '첫째')+' 채에 빈 자리가 없어.'};
  if (to===2) a.house=2; else delete a.house;
  const message=josa(livestockDisplayName(state,a),'을','를')+' '+f.label+' '+(to===2 ? '둘째' : '첫째')+' 채로 옮겼다.';
  pushLog(state,message);
  return {ok:true,house:to,message};
}

// 다음 증축 한 단계. 첫 채가 최대 규모면 둘째 채를 짓고 넓힌다. 더 넓힐 수 없으면 null.
export function nextFacilityUpgrade(state,facilityId) {
  const r=ranch(state), f=RANCH_FACILITIES[facilityId];
  if (!r || !f) return null;
  const top=f.capacities.length-1, lv=r.builds[facilityId] || 0, second=SECOND_BUILD[facilityId];
  if (lv<top) return {key:facilityId,level:lv+1,cost:f.costs[lv+1],adds:f.capacities[lv+1]-f.capacities[lv],second:false,first:lv===0};
  if (!second) return null;
  const lv2=r.builds[second] || 0;
  if (lv2>=top) return null;
  return {key:second,level:lv2+1,cost:lv2===0 ? SECOND_BUILD_COST[facilityId] : f.costs[lv2+1],adds:f.capacities[lv2+1]-f.capacities[lv2],second:true,first:lv2===0};
}

export function facilityAnimals(state,facilityId) {
  const r=ranch(state);
  if (!r) return [];
  return r.animals.filter(a=>RANCH_SPECIES[a.species]?.facility===facilityId);
}

export function ranchMounts(state) {
  const r=ranch(state);
  const {mate}=yardHome(state);
  const housemateName=mate===state?.player?.name ? null : mate;
  const pick=r?.housemateMount;
  const housemate=housemateName && pick?.person===housemateName && pick.uid!==r.mountUid ? mountByUid(r,pick.uid) ?? null : null;
  const player=mountByUid(r,r?.mountUid) ?? facilityAnimals(state,'stable').find(a=>a.uid!==housemate?.uid) ?? null;
  return {player,housemateName,housemate};
}

export function ranchMount(state) {
  return ranchMounts(state).player;
}

export function selectRanchMount(state,uid,rider='player') {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  if (rider!=='player' && rider!=='housemate') return {ok:false,reason:'탈것을 지정할 사람을 골라 줘.'};
  const {player,housemateName,housemate}=ranchMounts(state);
  if (rider==='housemate' && !housemateName) return {ok:false,reason:'함께 사는 사람을 먼저 정해 줘.'};
  const r=ranch(state), mount=mountByUid(r,uid);
  if (rider==='housemate' && uid===null) {
    if (!housemate) return {ok:false,reason:'동거인에게 지정한 탈것이 없어.'};
    delete r.housemateMount;
    const message=housemateName+'의 롤플레이 탈것 지정을 해제했어.';
    pushLog(state,message);
    return {ok:true,message};
  }
  if (!mount) return {ok:false,reason:'마구간에서 타고 다닐 말을 골라 줘.'};
  if ((rider==='housemate' ? player : housemate)?.uid===uid) return {ok:false,reason:'이 말은 이미 다른 사람의 탈것이야.'};
  if ((rider==='housemate' ? housemate?.uid : r.mountUid)===uid) return {ok:false,reason:'이미 롤플레이 탈것으로 지정한 말이야.'};
  if (rider==='housemate') r.housemateMount={person:housemateName,uid};
  else r.mountUid=uid;
  const belongsTo=rider==='housemate' ? housemateName+'의 ' : '';
  const message=josa(livestockDisplayName(state,mount),'을','를')+' '+belongsTo+'롤플레이 탈것으로 지정했어.';
  pushLog(state,message);
  return {ok:true,message};
}

// 당번 보너스 계산 (12성향 자동 전담 + 구역 직접 배치 합산)
function zoneDutyStats(state,facilityId) {
  const r=ranch(state), duties=catDuties(state);
  const f=RANCH_FACILITIES[facilityId];
  const ids=(r?.duties?.[facilityId] || []).filter(id=>Boolean(animalEntry(state,id)));
  let score=0;
  for (const id of ids) {
    const entry=animalEntry(state,id);
    const fav=f.favFamilies.includes(entry.family);
    score+=fav ? 1.5 : 1;
  }
  return {
    count:ids.length,
    score,
    hasHerder:Boolean(duties.herder),
    hasBrooder:Boolean(duties.brooder),
    hasForager:Boolean(duties.forager),
    hasArtisan:Boolean(duties.artisan),
    hasOutrider:Boolean(duties.outrider),
    hasWatch:Boolean(duties.watch),
  };
}

function produceCycle(state,sp) {
  const z=zoneDutyStats(state,sp.facility);
  let cycle=sp.produceMin;
  if (sp.facility==='barn') {
    if (z.hasHerder) cycle-=4*60;
    cycle-=Math.min(6*60,Math.round(z.score*2*60));
  }
  return Math.max(6*60,cycle);
}

export function babyGrowMinutes(state) {
  return hasYardUpgrade(state,'ranch-incubator') ? Math.round(BABY_GROW_MIN*0.75) : BABY_GROW_MIN;
}

export function animalStatus(state,a) {
  const sp=RANCH_SPECIES[a.species];
  const breedInfo=ranchBreed(a.species,a.breed);
  const now=nowMinutes(state);
  const hasBaby=Boolean(breedInfo?.baby);
  const growMin=babyGrowMinutes(state);
  const growElapsed=(now-a.bornAt)+a.boost;
  const isBaby=hasBaby && growElapsed<growMin;
  const growLeft=isBaby ? Math.max(0,growMin-growElapsed) : 0;

  let produceReady=false, produceLeft=0, sheared=false, stored=0, cycle=0, remainder=0;
  if (!isBaby && sp.produceMin>0) {
    cycle=produceCycle(state,sp);
    // 탑에 오르느라 비운 사이에도 생산품은 RANCH_STOCK_MAX번분까지 우리에 쌓인다. 가득 차면 더 생기지 않는다.
    let elapsed=(now-a.lastProduceAt)+a.boost;
    // 새끼 때는 생산하지 않는다. 어른이 된 순간 첫 생산품 하나가 준비되던 규칙은 그대로 두고, 그 뒤부터 쌓는다.
    if (hasBaby && a.lastProduceAt<=a.bornAt) elapsed=Math.min(elapsed,(growElapsed-growMin)+cycle);
    stored=Math.min(RANCH_STOCK_MAX,Math.floor(Math.max(0,elapsed)/cycle));
    remainder=stored>=RANCH_STOCK_MAX ? 0 : Math.max(0,elapsed-stored*cycle);
    produceReady=stored>0;
    produceLeft=stored>=RANCH_STOCK_MAX ? 0 : Math.max(0,cycle-remainder);
    if (sp.shearable && a.shearedAt!==undefined) {
      const regrow=zoneDutyStats(state,sp.facility).hasHerder ? Math.max(DAY_MIN,cycle-6*60) : cycle;
      sheared=(now-a.shearedAt)<regrow && !produceReady;
    }
  }
  const sheet=isBaby ? breedInfo.baby : (sheared && breedInfo.sheared ? breedInfo.sheared : breedInfo.sheet);
  return {
    ...a,
    name:livestockDisplayName(state,a),
    speciesLabel:sp.label,
    facility:sp.facility,
    spriteType:sp.sprite,
    sheet,
    isBaby,
    growLeft,
    sheared,
    produceReady,
    produceLeft,
    stored,
    storedFull:stored>=RANCH_STOCK_MAX,
    cycle,
    remainder,
    fedToday:a.fedDay===today(state),
  };
}

export function ranchReadyCount(state) {
  if (!ranchOpen(state)) return 0;
  const r=ranch(state);
  if (!r) return 0;
  const now=nowMinutes(state);
  let ready=0;
  for (const a of r.animals) if (animalStatus(state,a).produceReady) ready++;
  if (r.incubator && now>=r.incubator.readyAt) ready++;
  for (const b of (r.breeding || [])) if (now>=b.readyAt) ready++;
  for (const e of r.expeditions) if (now>=e.readyAt) ready++;
  for (const job of (r.aging || [])) if (now>=job.readyAt) ready++;
  return ready;
}

// 마구간 도시 이동 단축 비율 (0 ~ MAX_TRAVEL_REDUCTION)
export function ranchTravelReduction(state) {
  if (!ranchOpen(state)) return 0;
  const horses=facilityAnimals(state,'stable');
  if (!horses.length) return 0;
  let rate=0.12; // 말 기본 12%
  const hasRare=horses.some(h=>['Unicorn','Krobus','Zebra'].includes(h.breed));
  if (hasRare) rate+=0.03;
  const bestTack=horses.reduce((m,h)=>Math.max(m,(h.tack?.bridle ? 0.03 : 0)+(h.tack?.saddle ? 0.04 : 0)),0);
  rate+=bestTack;
  const z=zoneDutyStats(state,'stable');
  if (z.hasOutrider) rate+=0.05;
  rate+=Math.min(0.05,z.count*0.025);
  // 말이 여러 마리면 번갈아 탈 수 있어 더 멀리 덜 쉬고 간다: 한 마리 늘 때마다 +2%, 상한도 +2%.
  const extra=Math.max(0,horses.length-1)*EXTRA_HORSE_TRAVEL;
  rate+=extra;
  return Math.min(MAX_TRAVEL_REDUCTION+extra,Math.round(rate*100)/100);
}

const isTowerFloorId = id=>/^tower[1-9]\d*$/u.test(String(id || ''));

// 마구간 말로 바깥 도시·0층 사이 이동 시간을 줄여 주는 분 수 (탑 내부 층 이동은 제외).
export function ranchHorseSavedMinutes(state,fromId,toId,baseMinutes) {
  if (!ranchOpen(state) || !Number.isFinite(baseMinutes) || baseMinutes<=15) return 0;
  if (isTowerFloorId(fromId) || isTowerFloorId(toId)) return 0;
  const rate=ranchTravelReduction(state);
  if (rate<=0) return 0;
  return Math.max(0,Math.floor(baseMinutes*rate));
}

// 70·120·150·180층 구역 보스 첫 격퇴 시 공룡·용 알 1개를 발견한다.
const DINO_BOSS_FLOORS = new Set([70,120,150,180]);
export function ranchBossDropOnClear(state,floor) {
  if (!ranchOpen(state) || !DINO_BOSS_FLOORS.has(floor)) return '';
  addItem(state,'item.ranch.dino-egg',1);
  pushLog(state,floor+'층 보스 구역에서 신비한 공룡·용 알 1개를 발견했다.');
  return '목장 · 신비한 공룡·용 알 1개를 발견했다(작은 우리 부화기에서 부화 가능)';
}

// AI 장면 컨텍스트에 넘기는 목장·마구간 1줄 요약 (0층·바깥 도시에서만).
export function ranchPromptContext(state,{present=[]}={}) {
  if (!ranchOpen(state) || isTowerFloorId(state?.place)) return null;
  const r=ranch(state);
  if (!r) return null;
  const parts=[];
  const {player,housemateName,housemate}=ranchMounts(state);
  const housemateHere=housemate && present.includes(housemateName);
  const describeMount=mount=>{
    const tack=(mount.tack?.bridle || mount.tack?.saddle) ? '·마구 장착' : '';
    return livestockDisplayName(state,mount)+'('+mount.breed+tack+')';
  };
  if (player) parts.push((housemateHere ? state.player.name+'의 탈것 ' : '이동할 때 타는 말 ')+describeMount(player));
  if (housemateHere) parts.push(housemateName+'의 탈것 '+describeMount(housemate));
  if (r.animals.length) parts.push('목장 가축 '+r.animals.length+'마리');
  if (r.incubator) parts.push('부화기에서 공룡·용 알이 자라는 중');
  return parts.length ? parts.join(' · ') : null;
}

// ------------------------------------------------------------------ 시설 증축 · 분양 목록

export function upgradeFacility(state,facilityId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), f=RANCH_FACILITIES[facilityId];
  if (!r || !f) return {ok:false,reason:'알 수 없는 목장 시설이야.'};
  const step=nextFacilityUpgrade(state,facilityId);
  if (!step) return {ok:false,reason:SECOND_BUILD[facilityId] ? '두 채 모두 최대 규모야.' : '이미 최대 단계까지 증축했어.'};
  if ((state.field?.coins || 0)<step.cost) return {ok:false,reason:'동화 '+step.cost+'닢이 필요해.'};
  state.field.coins-=step.cost;
  r.builds[step.key]=step.level;
  const total=facilityCapacity(state,facilityId);
  const msg=step.second && step.first ? f.label+' 둘째 채를 지었다(모두 '+total+'칸).'
    : step.first ? f.label+'를 새로 지었다('+total+'칸).' : f.label+(step.second ? ' 둘째 채' : '')+'를 넓혔다(모두 '+total+'칸).';
  pushLog(state,msg);
  return {ok:true,level:step.level,message:msg};
}

export function buyHay(state,count=5) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const maxBuy=Math.max(...RANCH_HAY_BUNDLES);
  const raw=Number(count);
  const qty=Math.max(1,Math.min(maxBuy,Math.floor(Number.isFinite(raw) ? raw : 5)));
  const cost=qty*RANCH_HAY.price;
  if ((state.field?.coins || 0)<cost) return {ok:false,reason:'동화 '+cost+'닢이 필요해.'};
  if (!Number.isSafeInteger((state.items?.[RANCH_HAY.id] || 0)+qty)) return {ok:false,reason:'가방 보유 수량이 한도에 도달했어.'};
  state.field.coins-=cost;
  addItem(state,RANCH_HAY.id,qty);
  const autoFed=autoFeedRanch(state);
  return {ok:true,count:qty,cost,autoFed};
}

export function ranchMarket(state) {
  const cleared=new Set(state?.tower?.clearedFloors || []);
  const day=today(state);
  const place=state?.place || 'tower0';
  const offers=[];
  for (const sp of RANCH_SPECIES_LIST) {
    if (sp.eggOnly) continue;
    if (facilityCapacity(state,sp.facility)<=0) continue;
    const pool=RANCH_ALL_BREEDS.filter(b=>b.species===sp.id && (b.rareFloor===0 || cleared.has(b.rareFloor)));
    if (!pool.length) continue;
    // 오늘의 추천 2품종 (지역과 날짜에 따라 결정론적으로 순환)
    const idx1=hashSeed(String(state?.id || '')+'/mkt/'+place+'/'+sp.id+'/'+day)%pool.length;
    const idx2=hashSeed(String(state?.id || '')+'/mkt2/'+place+'/'+sp.id+'/'+day)%pool.length;
    const picks=idx1===idx2 ? [pool[idx1]] : [pool[idx1],pool[idx2]];
    for (const b of picks) {
      offers.push({
        species:sp.id,speciesLabel:sp.label,facility:sp.facility,breed:b.id,
        sheet:b.sheet,price:sp.price+(b.rareFloor ? 25 : 0),rare:b.rareFloor>0,
        ownedInCodex:Boolean(ranch(state)?.codex.includes(sp.id+'/'+b.id)),
      });
    }
  }
  return offers;
}

export function adoptLivestock(state,species,breed,name=null) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), sp=RANCH_SPECIES[species], b=ranchBreed(species,breed);
  if (!r || !sp || !b) return {ok:false,reason:'알 수 없는 가축 품종이야.'};
  if (sp.eggOnly) return {ok:false,reason:'공룡·용은 알을 부화기에 넣어 깨워야 해.'};
  if (b.rareFloor>0 && !state?.tower?.clearedFloors?.includes(b.rareFloor)) {
    return {ok:false,reason:b.rareFloor+'층 구역 보스를 격퇴해야 만날 수 있어.'};
  }
  const cap=facilityCapacity(state,sp.facility);
  if (cap<=0) return {ok:false,reason:RANCH_FACILITIES[sp.facility].label+'를 먼저 지어야 해.'};
  if (facilityAnimals(state,sp.facility).length>=cap) return {ok:false,reason:RANCH_FACILITIES[sp.facility].label+' 자리가 가득 찼어.'};
  const cost=sp.price+(b.rareFloor ? 25 : 0);
  if ((state.field?.coins || 0)<cost) return {ok:false,reason:'동화 '+cost+'닢이 필요해.'};
  const custom=typeof name==='string' ? name.normalize('NFC').trim() : '';
  if (custom && !validLivestockName(custom)) return {ok:false,reason:'이름은 1~20자로 적고, 제어문자와 < >는 빼 줘.'};
  state.field.coins-=cost;
  const now=nowMinutes(state);
  const baseUid='r'+hashSeed(species+'/'+breed+'/'+now+'/'+r.animals.length).toString(36).slice(0,7);
  const uid=availableLivestockUid(baseUid,new Set(r.animals.map(animal=>animal.uid)));
  const label=custom || newLivestockName(state,{uid,species,breed});
  const rec={uid,species,breed,name:label,...(custom ? {nameCustom:true} : {}),bornAt:now,lastProduceAt:now,boost:0,fedDay:-1};
  if (species==='horse') rec.tack={bridle:false,saddle:false};
  r.animals.push(settle(state,rec,sp.facility));
  const key=species+'/'+breed;
  if (!r.codex.includes(key)) r.codex.push(key);
  pushLog(state,RANCH_FACILITIES[sp.facility].label+'에 '+label+'('+sp.label+')을 들였다.');
  return {ok:true,animal:rec};
}

export function renameLivestock(state,uid,name) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const a=ranch(state)?.animals.find(animal=>animal.uid===uid);
  if (!a) return {ok:false,reason:'목장에 없는 동물이야.'};
  const next=typeof name==='string' ? name.normalize('NFC').trim() : '';
  if (!validLivestockName(next)) return {ok:false,reason:'이름은 1~20자로 적고, 제어문자와 < >는 빼 줘.'};
  const before=livestockDisplayName(state,a);
  a.name=next;
  a.nameCustom=true;
  const message=before+'의 이름을 '+next+'(으)로 바꿨다.';
  pushLog(state,message);
  return {ok:true,message,animal:a};
}

// ------------------------------------------------------------------ 먹이 · 수확 · 마구 · 부화 · 가공

export function feedLivestock(state,uid) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), a=r?.animals.find(x=>x.uid===uid);
  if (!a) return {ok:false,reason:'목장에 없는 동물이야.'};
  if (a.fedDay===today(state)) return {ok:false,reason:'오늘은 이미 먹이를 줬어.'};
  if (!useItem(state,RANCH_HAY.id,1)) return {ok:false,reason:'목장 건초·모이가 부족해.'};
  const hasWatch=Boolean(catDuties(state).watch);
  a.fedDay=today(state);
  a.boost+=FEED_BOOST_MIN+(hasWatch ? WATCH_FEED_BONUS_MIN : 0);
  return {ok:true};
}

export function autoFeedRanch(state) {
  if (!hasYardUpgrade(state,'ranch-autofeed')) return 0;
  const r=ranch(state);
  if (!r?.animals?.length) return 0;
  const d=today(state);
  const hasWatch=Boolean(catDuties(state).watch);
  let fed=0;
  for (const a of r.animals) {
    if (a.fedDay===d) continue;
    if (!useItem(state,RANCH_HAY.id,1)) break;
    a.fedDay=d;
    a.boost+=FEED_BOOST_MIN+(hasWatch ? WATCH_FEED_BONUS_MIN : 0);
    fed++;
  }
  if (fed>0) pushLog(state,`자동 여물통: 가축 ${fed}마리에게 건초·모이를 자동 급이했다.`);
  return fed;
}

export function feedAllLivestock(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  let fed=0;
  for (const a of (r?.animals || [])) {
    if (a.fedDay===today(state)) continue;
    if (!feedLivestock(state,a.uid).ok) break;
    fed++;
  }
  if (!fed) return {ok:false,reason:'먹이를 줄 가축이 없거나 건초가 부족해.'};
  pushLog(state,'목장 가축 '+fed+'마리에게 건초와 모이를 나눠 줬다.');
  return {ok:true,fed};
}

function produceFor(state,a,batch=0) {
  const roll=hashSeed(String(state?.id || '')+'/prod/'+a.uid+'/'+nowMinutes(state)+(batch ? '/'+batch : ''));
  const z=zoneDutyStats(state,RANCH_SPECIES[a.species].facility);
  const items=[];
  switch (a.species) {
    case 'chicken':
      items.push({id:a.breed==='Gold' ? 'item.ranch.gold-egg' : 'item.ranch.egg',count:1});
      if (z.hasBrooder && roll%100<15+Math.round(z.score*10)) items[0].count++;
      break;
    case 'duck':
      items.push({id:'item.ranch.duck-egg',count:1});
      if (roll%100<(z.hasWatch ? 55 : 35)+(z.hasBrooder ? 15 : 0)) items.push({id:'item.ranch.duck-feather',count:1});
      break;
    case 'rabbit':
      items.push({id:'item.ranch.rabbit-fur',count:1});
      if (roll%100<(z.hasWatch ? 35 : 20)) items.push({id:'item.ranch.clover',count:1});
      break;
    case 'dino':
      items.push({id:'item.ranch.dino-egg',count:1});
      break;
    case 'cow':
      items.push({id:'item.ranch.milk',count:1+(z.hasHerder && roll%4===0 ? 1 : 0)});
      break;
    case 'sheep':
      items.push({id:'item.ranch.wool.'+sheepWoolColor(a.breed),count:1+(z.hasHerder && roll%4===0 ? 1 : 0)});
      break;
    case 'goat':
      items.push({id:'item.ranch.goat-milk',count:1+(z.hasHerder && roll%4===0 ? 1 : 0)});
      break;
    case 'pig':
      items.push({id:'item.ranch.truffle',count:1});
      if (roll%100<(z.hasForager ? 45 : 20)+Math.round(z.score*10)) items.push({id:'item.yard.seed.z04',count:1});
      break;
    case 'ostrich':
      items.push({id:'item.ranch.ostrich-egg',count:1});
      break;
    case 'horse': {
      // 말은 갈기, 짐말(당나귀 · 노새 · 짐 끄는 말)은 거름도, 희귀 말은 제 갈기를 남긴다. 마구간 당번이 있으면 갈기를 더 모은다.
      const rare={Zebra:'item.ranch.zebra-hair',Krobus:'item.ranch.shadow-mane',Unicorn:'item.ranch.unicorn-mane'}[a.breed];
      items.push({id:rare || 'item.ranch.horsehair',count:1});
      if (!rare && z.count && roll%100<20+Math.round(z.score*10)) items[0].count++;
      if (HEAVY_HORSES.has(a.breed)) items.push({id:'item.ranch.manure',count:1+(roll%3===0 ? 1 : 0)});
      break;
    }
    default: break;
  }
  return items;
}

export function harvestLivestock(state,uid) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), a=r?.animals.find(x=>x.uid===uid);
  if (!a) return {ok:false,reason:'목장에 없는 동물이야.'};
  const st=animalStatus(state,a);
  if (!st.produceReady) return {ok:false,reason:'아직 거둘 생산품이 없어.'};
  // 쌓인 번수만큼 한꺼번에 거둔다. 덜 찬 다음 번의 진행은 남겨 둔다.
  const merged=new Map();
  for (let batch=0;batch<st.stored;batch++) {
    for (const it of produceFor(state,a,batch)) merged.set(it.id,(merged.get(it.id) || 0)+it.count);
  }
  const items=[...merged].map(([id,count])=>({id,count}));
  for (const it of items) addItem(state,it.id,it.count);
  const now=nowMinutes(state);
  a.lastProduceAt=Math.max(a.bornAt,now-st.remainder);
  a.boost=0;
  a.harvests=(a.harvests || 0)+st.stored;
  if (RANCH_SPECIES[a.species].shearable) a.shearedAt=now;
  autoFeedRanch(state);
  return {ok:true,items,batches:st.stored};
}

export function harvestAllLivestock(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  let count=0;
  for (const a of (r?.animals || [])) {
    if (animalStatus(state,a).produceReady && harvestLivestock(state,a.uid).ok) count++;
  }
  const autoFed=autoFeedRanch(state);
  if (!count) {
    if (autoFed>0) return {ok:true,count:0,autoFed};
    return {ok:false,reason:'지금 거둘 생산품이 없어.'};
  }
  pushLog(state,'목장에서 가축 '+count+'마리의 생산품을 거뒀다.');
  return {ok:true,count,autoFed};
}

// ------------------------------------------------------------------ 납품 상자

// 목장 물건을 상자에 넣는다. count를 빼면 가방에 있는 만큼 모두.
export function shipRanchItem(state,id,count=null) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  if (!shippable(id)) return {ok:false,reason:'납품 상자에는 목장 생산품과 가공품만 넣을 수 있어.'};
  const have=state.items?.[id] || 0;
  const n=count===null ? have : Math.min(have,count);
  if (!Number.isSafeInteger(n) || n<1) return {ok:false,reason:'가방에 넣을 물건이 없어.'};
  settleRanchShipping(state);
  if (!useItem(state,id,n)) return {ok:false,reason:'가방에 넣을 물건이 없어.'};
  const box=addToShipping(state,id,n);
  return {ok:true,count:n,coins:shipPrice(id)*n,pickupAt:box.pickupAt};
}

// 가방의 목장 물건을 한꺼번에 넣는다. 산 건초 · 부화용 알 · 마구는 남긴다.
export function shipAllRanchItems(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const ids=Object.keys(state.items || {}).filter(id=>shippable(id) && !SHIP_ALL_SKIP.has(id) && state.items[id]>0);
  if (!ids.length) return {ok:false,reason:'상자에 넣을 목장 물건이 없어.'};
  let count=0, coins=0;
  for (const id of ids) {
    const r=shipRanchItem(state,id);
    if (r.ok) { count+=r.count; coins+=r.coins; }
  }
  pushLog(state,'납품 상자에 목장 물건 '+count+'개를 넣었다 · 수거 때 동화 '+coins+'닢');
  return {ok:true,count,coins};
}

// 수거 전이면 상자에서 도로 꺼낸다.
export function unshipRanchItem(state,id) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  if (settleRanchShipping(state)) return {ok:false,reason:'방금 수거꾼이 상자를 가져갔어.'};
  const r=ranch(state), n=r?.shipping?.items?.[id] || 0;
  if (!n) return {ok:false,reason:'상자에 그 물건이 없어.'};
  delete r.shipping.items[id];
  if (!Object.keys(r.shipping.items).length) delete r.shipping;
  addItem(state,id,n);
  return {ok:true,count:n};
}

// ------------------------------------------------------------------ 출하(되팔기) · 축산(번식)

const breedingOf = (state,uid)=>(ranch(state)?.breeding || []).find(b=>b.parents.includes(uid)) || null;

// 가축 한 마리를 가축 시장에 넘길 때의 값.
export function livestockValue(state,a) {
  const sp=RANCH_SPECIES[a.species], b=ranchBreed(a.species,a.breed);
  if (!sp || !b) return {price:0,base:0,steps:0,baby:false};
  const base=(sp.price || DINO_BASE_PRICE)+(b.rareFloor ? 25 : 0);
  const st=animalStatus(state,a);
  if (st.isBaby) return {price:Math.max(1,Math.floor(base*0.5)),base,steps:0,baby:true};
  const days=Math.floor(Math.max(0,nowMinutes(state)-a.bornAt)/DAY_MIN);
  // 말은 생산품이 생기기 전부터 기른 날수로 값이 올랐다. 그 값이 내려가지 않게 둘 중 큰 쪽을 쓴다.
  const raised=a.species==='horse' ? Math.max(a.harvests || 0,days) : sp.produceMin>0 ? (a.harvests || 0) : days;
  const steps=Math.min(SELL_GROWTH_STEPS,raised);
  return {price:Math.max(1,Math.floor(base*(8+steps)/10)),base,steps,baby:false,max:steps>=SELL_GROWTH_STEPS};
}

export function sellLivestock(state,uid) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), index=r?.animals.findIndex(x=>x.uid===uid) ?? -1;
  if (index<0) return {ok:false,reason:'목장에 없는 동물이야.'};
  const a=r.animals[index];
  if (breedingOf(state,uid)) return {ok:false,reason:'새끼를 기다리는 어미는 출하할 수 없어. 새끼를 맞이한 뒤에 해 줘.'};
  const {price}=livestockValue(state,a);
  if (!Number.isSafeInteger((state.field?.coins || 0)+price)) return {ok:false,reason:'보유금이 저장 한도에 도달했어.'};
  const name=livestockDisplayName(state,a);
  // 채워 둔 마구는 벗겨서 가방에 돌려준다.
  const tack=[];
  if (a.tack?.bridle) { addItem(state,'item.ranch.bridle',1); tack.push('가죽 굴레'); }
  if (a.tack?.saddle) { addItem(state,'item.ranch.saddle',1); tack.push('여행용 안장'); }
  r.animals.splice(index,1);
  if (r.mountUid===uid) delete r.mountUid;
  if (r.housemateMount?.uid===uid) delete r.housemateMount;
  state.field.coins+=price;
  const message=josa(name,'을','를')+' 가축 시장에 출하했다 · 동화 '+price+'닢'+(tack.length ? ' · '+tack.join('·')+' 회수' : '');
  pushLog(state,message);
  return {ok:true,price,message};
}

// 짝지을 수 있는지와 걸리는 시간. 같은 종의 어른 두 마리, 시설마다 한 쌍, 낳은 뒤 닷새는 쉰다.
export function breedingCheck(state,uidA,uidB) {
  const r=ranch(state);
  const a=r?.animals.find(x=>x.uid===uidA), b=r?.animals.find(x=>x.uid===uidB);
  if (!a || !b || a===b) return {ok:false,reason:'짝지을 두 마리를 골라 줘.'};
  const sp=RANCH_SPECIES[a.species];
  if (a.species!==b.species) return {ok:false,reason:'같은 종끼리만 짝지을 수 있어.'};
  if (sp.eggOnly) return {ok:false,reason:'공룡·용은 알을 부화기에 넣어 깨워야 해.'};
  const now=nowMinutes(state);
  for (const x of [a,b]) {
    const name=livestockDisplayName(state,x);
    if (animalStatus(state,x).isBaby) return {ok:false,reason:josa(name,'은','는')+' 아직 새끼야.'};
    if (breedingOf(state,x.uid)) return {ok:false,reason:josa(name,'은','는')+' 이미 새끼를 기다리고 있어.'};
    if (x.bredAt!==undefined && now-x.bredAt<BREED_REST_MIN) return {ok:false,reason:josa(name,'은','는')+' '+Math.ceil((BREED_REST_MIN-(now-x.bredAt))/DAY_MIN)+'일 더 쉬어야 해.'};
  }
  if ((r.breeding || []).some(row=>row.facility===sp.facility)) return {ok:false,reason:RANCH_FACILITIES[sp.facility].label+'에는 이미 새끼를 기다리는 한 쌍이 있어.'};
  if ((state.items?.[RANCH_HAY.id] || 0)<BREED_HAY) return {ok:false,reason:'목장 건초·모이 '+BREED_HAY+'개가 필요해.'};
  const z=zoneDutyStats(state,sp.facility);
  const quick=(sp.facility==='coop' && z.hasBrooder) || (sp.facility==='barn' && z.hasHerder) || (sp.facility==='stable' && z.hasOutrider);
  return {ok:true,a,b,species:sp,minutes:Math.max(DAY_MIN,BREED_MIN[sp.facility]-(quick ? 6*60 : 0)),hay:BREED_HAY};
}

export function startBreeding(state,uidA,uidB) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const check=breedingCheck(state,uidA,uidB);
  if (!check.ok) return check;
  const r=ranch(state), now=nowMinutes(state), {a,b,species}=check;
  useItem(state,RANCH_HAY.id,BREED_HAY);
  // 새끼의 품종은 어미 아비 가운데 하나를 닮는다(슬롯과 두 개체, 시작 시각으로 정한다).
  const breed=[a.breed,b.breed][hashSeed(String(state?.id || '')+'/breed/'+a.uid+'/'+b.uid+'/'+now)%2];
  if (!Array.isArray(r.breeding)) r.breeding=[];
  r.breeding.push({facility:species.facility,species:species.id,breed,parents:[a.uid,b.uid],startedAt:now,readyAt:now+check.minutes});
  const message=josa(livestockDisplayName(state,a),'과','와')+' '+josa(livestockDisplayName(state,b),'을','를')+' 짝지었다 · 새끼는 '+Math.ceil(check.minutes/DAY_MIN)+'일쯤 뒤';
  pushLog(state,message);
  return {ok:true,message};
}

export function claimBreeding(state,facilityId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), index=(r?.breeding || []).findIndex(b=>b.facility===facilityId);
  if (index<0) return {ok:false,reason:'새끼를 기다리는 한 쌍이 없어.'};
  const row=r.breeding[index], now=nowMinutes(state);
  if (now<row.readyAt) return {ok:false,reason:'아직 새끼가 태어날 때가 아니야.'};
  if (facilityAnimals(state,facilityId).length>=facilityCapacity(state,facilityId)) return {ok:false,reason:RANCH_FACILITIES[facilityId].label+'에 빈 자리가 없어. 증축하거나 한 마리를 출하해 줘.'};
  const uid='b'+hashSeed(row.species+'/'+row.breed+'/'+now+'/'+r.animals.length+'/'+row.parents.join('+')).toString(36).slice(0,7);
  const rec={uid,species:row.species,breed:row.breed,name:newLivestockName(state,{uid,species:row.species,breed:row.breed}),bornAt:now,lastProduceAt:now,boost:0,fedDay:-1,bornHere:true};
  if (row.species==='horse') rec.tack={bridle:false,saddle:false};
  r.animals.push(settle(state,rec,facilityId));
  for (const parent of row.parents) { const p=r.animals.find(x=>x.uid===parent); if (p) p.bredAt=now; }
  const key=row.species+'/'+row.breed;
  if (!r.codex.includes(key)) r.codex.push(key);
  r.breeding.splice(index,1);
  const message=RANCH_FACILITIES[facilityId].label+'에서 '+RANCH_SPECIES[row.species].label+' '+josa(rec.name,'이','가')+' 태어났다!';
  pushLog(state,message);
  return {ok:true,animal:rec,message};
}

export function equipHorseTack(state,uid,kind) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  if (kind!=='bridle' && kind!=='saddle') return {ok:false,reason:'알 수 없는 마구야.'};
  const r=ranch(state), a=r?.animals.find(x=>x.uid===uid && x.species==='horse');
  if (!a) return {ok:false,reason:'마구간에 있는 말이 아니야.'};
  if (!a.tack) a.tack={bridle:false,saddle:false};
  if (a.tack[kind]) return {ok:false,reason:'이미 장착돼 있어.'};
  const itemId=kind==='bridle' ? 'item.ranch.bridle' : 'item.ranch.saddle';
  if (!useItem(state,itemId,1)) return {ok:false,reason:(kind==='bridle' ? '가죽 굴레' : '여행용 안장')+'가 필요해.'};
  a.tack[kind]=true;
  pushLog(state,livestockDisplayName(state,a)+'에게 '+(kind==='bridle' ? '가죽 굴레' : '여행용 안장')+'을 채웠다.');
  return {ok:true};
}

export function startIncubation(state,breed=null) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  if (r.incubator) return {ok:false,reason:'이미 부화기에 알이 들어 있어.'};
  if (facilityAnimals(state,'coop').length>=facilityCapacity(state,'coop')) return {ok:false,reason:'작은 우리 자리가 가득 찼어.'};
  if (!useItem(state,'item.ranch.dino-egg',1)) return {ok:false,reason:'공룡·용 알이 필요해.'};
  const pool=RANCH_SHEETS.dino.breeds.map(b=>b.id);
  const picked=breed && pool.includes(breed) ? breed : pool[hashSeed(String(state?.id || '')+'/inc/'+nowMinutes(state))%pool.length];
  const z=zoneDutyStats(state,'coop');
  const baseInc=hasYardUpgrade(state,'ranch-incubator') ? Math.round(INCUBATE_MIN*0.75) : INCUBATE_MIN;
  const duration=Math.max(DAY_MIN,baseInc-(z.hasBrooder ? 6*60 : 0)-Math.round(z.score*3*60));
  const now=nowMinutes(state);
  r.incubator={breed:picked,startedAt:now,readyAt:now+duration};
  pushLog(state,'작은 우리 부화기에 공룡·용 알을 넣었다.');
  return {ok:true,incubator:r.incubator};
}

export function claimIncubation(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  if (!r.incubator) return {ok:false,reason:'부화 중인 알이 없어.'};
  const now=nowMinutes(state);
  if (now<r.incubator.readyAt) return {ok:false,reason:'아직 알이 깨어날 때가 아니야.'};
  if (facilityAnimals(state,'coop').length>=facilityCapacity(state,'coop')) return {ok:false,reason:'작은 우리에 빈 자리가 없어.'};
  const breed=r.incubator.breed;
  const uid='d'+hashSeed('dino/'+breed+'/'+now+'/'+r.animals.length).toString(36).slice(0,7);
  const rec={uid,species:'dino',breed,name:newLivestockName(state,{uid,species:'dino',breed}),bornAt:now,lastProduceAt:now,boost:0,fedDay:-1};
  r.animals.push(settle(state,rec,'coop'));
  const key='dino/'+breed;
  if (!r.codex.includes(key)) r.codex.push(key);
  r.incubator=null;
  pushLog(state,'부화기에서 '+rec.name+'(공룡·용)이 깨어났다!');
  return {ok:true,animal:rec};
}

function inputHave(state,inp) {
  let sum=state.items?.[inp.id] || 0;
  for (const alt of (inp.altIds || [])) sum+=state.items?.[alt] || 0;
  return sum;
}
function consumeInput(state,inp,need) {
  let left=need;
  for (const id of [inp.id,...(inp.altIds || [])]) {
    const have=state.items?.[id] || 0;
    if (!have || left<=0) continue;
    const take=Math.min(have,left);
    useItem(state,id,take);
    left-=take;
  }
}

export function processRanchRecipe(state,recipeId,times=1) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const recipe=ranchRecipeById.get(recipeId);
  if (!recipe) return {ok:false,reason:'알 수 없는 가공법이야.'};
  const maxTimes=Math.min(...recipe.inputs.map(inp=>Math.floor(inputHave(state,inp)/inp.count)));
  if (maxTimes<1) return {ok:false,reason:'재료가 부족해.'};
  const batches=times==='all' || times===null
    ? maxTimes
    : Math.min(maxTimes,Math.max(1,Math.floor(Number(times) || 1)));
  for (const inp of recipe.inputs) consumeInput(state,inp,inp.count*batches);
  const hasArtisan=Boolean(catDuties(state).artisan);
  let bonus=0;
  if (hasArtisan) {
    const base=String(state?.id || '')+'/art/'+recipeId+'/'+nowMinutes(state);
    for (let i=0;i<batches;i++) {
      if (hashSeed(i===0 ? base : base+'/'+i)%4===0) bonus++;
    }
  }
  const total=recipe.output.count*batches+bonus;
  addItem(state,recipe.output.id,total);
  pushLog(state,'목장 가공: '+recipe.label+' '+total+'개를 만들었다.'+(bonus ? ' (솜씨꾼 보너스 +'+bonus+')' : ''));
  return {ok:true,count:total,batches,bonus};
}

export function agingDuration(state,recipe) {
  const hasArtisan=Boolean(catDuties(state).artisan);
  return hasArtisan ? Math.max(120,Math.round(recipe.minutes*0.75)) : recipe.minutes;
}

export function startRanchAging(state,recipeId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), recipe=ranchAgingRecipeById.get(recipeId);
  if (!r || !recipe) return {ok:false,reason:'알 수 없는 숙성·압착 가공법이야.'};
  if (!Array.isArray(r.aging)) r.aging=[];
  const slotCap=ranchAgingSlotCap(state);
  if (r.aging.length>=slotCap) return {ok:false,reason:'숙성·압착대('+slotCap+'칸)가 가득 찼어.'};
  for (const inp of recipe.inputs) {
    if (inputHave(state,inp)<inp.count) return {ok:false,reason:'재료가 부족해.'};
  }
  for (const inp of recipe.inputs) consumeInput(state,inp,inp.count);
  const now=nowMinutes(state);
  const dur=agingDuration(state,recipe);
  const id='ag'+hashSeed(String(state?.id || '')+'/age/'+recipeId+'/'+now+'/'+r.aging.length).toString(36).slice(0,7);
  const job={id,recipeId,startedAt:now,readyAt:now+dur};
  r.aging.push(job);
  const hr=Math.round(dur/60);
  const message=`숙성·압착대: ${recipe.label} ${recipe.method} 시작 (${hr}시간)`;
  pushLog(state,message);
  return {ok:true,job,message};
}

export function claimRanchAging(state,jobId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  const list=r?.aging || [];
  const idx=list.findIndex(j=>j.id===jobId);
  if (idx<0) return {ok:false,reason:'진행 중인 숙성·압착 작업을 찾지 못했어.'};
  const job=list[idx], now=nowMinutes(state);
  if (now<job.readyAt) return {ok:false,reason:'아직 숙성·압착이 끝나지 않았어.'};
  const recipe=ranchAgingRecipeById.get(job.recipeId);
  const hasArtisan=Boolean(catDuties(state).artisan);
  const bonus=hasArtisan && hashSeed(String(state?.id || '')+'/age-claim/'+job.id+'/'+job.readyAt)%4===0 ? 1 : 0;
  const count=(recipe?.output.count || 1)+bonus;
  if (recipe) addItem(state,recipe.output.id,count);
  list.splice(idx,1);
  if (!list.length) delete r.aging;
  const message=`숙성·압착 완료: ${recipe?.label || job.recipeId} ${count}개`+(bonus ? ` (솜씨꾼 보너스 +${bonus})` : '');
  pushLog(state,message);
  return {ok:true,count,bonus,message};
}

export function claimAllRanchAging(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), now=nowMinutes(state);
  const ready=(r?.aging || []).filter(j=>now>=j.readyAt).map(j=>j.id);
  if (!ready.length) return {ok:false,reason:'꺼낼 수 있는 완성품이 없어.'};
  let total=0;
  for (const id of ready) {
    const res=claimRanchAging(state,id);
    if (res.ok) total+=res.count;
  }
  return {ok:true,count:total,message:`숙성·압착 완성품 ${total}개를 모두 꺼냈다.`};
}

// ------------------------------------------------------------------ 당번 배치 & 심부름 파견대

export function busyPetIds(state) {
  const r=ranch(state), busy=new Set();
  const activeId=state?.tower?.cats?.active?.id;
  if (activeId) busy.add(activeId);
  if (r) {
    for (const k of ['coop','barn','stable']) for (const id of r.duties[k]) busy.add(id);
    for (const e of r.expeditions) for (const id of e.petIds) busy.add(id);
  }
  return busy;
}

// 멍냥이 방 UI에서 표시할 목장 당번·파견 상태 조회
export function petRanchStatus(state,petId) {
  const r=ranch(state);
  if (!r || !petId) return null;
  for (const k of ['coop','barn','stable']) {
    if (r.duties[k]?.includes(petId)) {
      return {kind:'duty',short:'당번',label:'목장 '+RANCH_FACILITIES[k].label+' 당번'};
    }
  }
  for (const e of (r.expeditions || [])) {
    if (e.petIds?.includes(petId)) {
      const target=expeditionTargetById.get(e.target)?.label || e.target;
      return {kind:'expedition',short:'파견',label:'파견 중 ('+target+')'};
    }
  }
  return null;
}

export function assignDutyPet(state,facilityId,petId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), f=RANCH_FACILITIES[facilityId];
  if (!r || !f) return {ok:false,reason:'알 수 없는 목장 구역이야.'};
  if (facilityCapacity(state,facilityId)<=0) return {ok:false,reason:f.label+'를 먼저 지어야 해.'};
  if (!state?.tower?.cats?.owned?.some(o=>o.id===petId)) return {ok:false,reason:'데려온 강아지·고양이만 배치할 수 있어.'};
  if (busyPetIds(state).has(petId)) return {ok:false,reason:'이미 동행 중이거나 다른 일(당번·파견)을 맡고 있어.'};
  if (r.duties[facilityId].length>=f.dutyMax) return {ok:false,reason:f.label+' 당번 자리가 가득 찼어.'};
  r.duties[facilityId].push(petId);
  pushLog(state,catDisplayName(state,petId)+'에게 '+f.label+' 당번을 맡겼다.');
  return {ok:true};
}

export function removeDutyPet(state,petId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  if (!r) return {ok:false,reason:'목장 기록이 없어.'};
  for (const k of ['coop','barn','stable']) {
    const idx=r.duties[k].indexOf(petId);
    if (idx>=0) {
      r.duties[k].splice(idx,1);
      return {ok:true};
    }
  }
  return {ok:false,reason:'목장 당번 중인 동물이 아니야.'};
}

export function maxExpeditionTeams(state) {
  const owned=state?.tower?.cats?.owned?.length || 0;
  return owned>=20 ? 3 : owned>=10 ? 2 : 1;
}

export function availableExpeditionTargets(state) {
  const visited=new Set(state?.visited || []);
  const cleared=new Set(state?.tower?.clearedFloors || []);
  return EXPEDITION_TARGETS.filter(t=>t.kind==='town' ? (t.id==='bellgate' || visited.has(t.id)) : cleared.has(t.bossFloor));
}

export function startExpedition(state,targetId,petIds) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state), target=expeditionTargetById.get(targetId);
  if (!r || !target) return {ok:false,reason:'알 수 없는 파견지야.'};
  if (!availableExpeditionTargets(state).some(t=>t.id===targetId)) return {ok:false,reason:'아직 열리지 않은 파견지야.'};
  if (r.expeditions.length>=maxExpeditionTeams(state)) return {ok:false,reason:'지금 보낼 수 있는 파견대 수가 가득 찼어.'};
  const unique=[...new Set(petIds || [])];
  if (unique.length<2 || unique.length>4) return {ok:false,reason:'파견대는 강아지·고양이 2~4마리로 꾸려야 해.'};
  const busy=busyPetIds(state);
  const ownedIds=new Set((state?.tower?.cats?.owned || []).map(o=>o.id));
  for (const id of unique) {
    if (!ownedIds.has(id)) return {ok:false,reason:'데려온 동물만 파견할 수 있어.'};
    if (busy.has(id)) return {ok:false,reason:'이미 동행·당번·파견 중인 동물이 섞여 있어.'};
  }
  const hasLead=unique.some(id=>animalEntry(state,id)?.family==='lead');
  const duration=hasLead ? Math.round(target.minutes*0.8) : target.minutes;
  const now=nowMinutes(state);
  const id='e'+hashSeed(targetId+'/'+now+'/'+unique.join(',')).toString(36).slice(0,7);
  const exp={id,target:targetId,petIds:unique,startedAt:now,readyAt:now+duration};
  r.expeditions.push(exp);
  pushLog(state,unique.map(pid=>catDisplayName(state,pid)).join('·')+' 파견대가 '+target.label+'으로 떠났다.');
  return {ok:true,expedition:exp};
}

export function claimExpedition(state,expId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  const idx=r?.expeditions.findIndex(e=>e.id===expId) ?? -1;
  if (idx<0) return {ok:false,reason:'해당 파견대를 찾을 수 없어.'};
  const exp=r.expeditions[idx];
  const now=nowMinutes(state);
  if (now<exp.readyAt) return {ok:false,reason:'파견대가 아직 돌아오는 중이야.'};
  const target=expeditionTargetById.get(exp.target);
  const entries=exp.petIds.map(id=>animalEntry(state,id)).filter(Boolean);
  const hasDog=entries.some(e=>e.species==='dog');
  const hasCat=entries.some(e=>e.species==='cat');
  const families=new Set(entries.map(e=>e.family));

  const rewards=[{id:target.rewardId,count:target.rewardCount}];
  if (hasDog && hasCat) rewards.push({id:RANCH_HAY.id,count:2});
  if (families.has('herder')) rewards.push({id:RANCH_HAY.id,count:2});
  if (families.has('forager')) rewards.push({id:'item.ranch.truffle',count:1});
  if (families.has('fetch')) rewards.push({id:'item.ranch.duck-feather',count:1});
  if (families.has('watch') && rewards.length<2) rewards.push({id:'item.ranch.clover',count:1});

  // 기본 보상·혼합 팀·성향 보너스에서 같은 물품을 줘도 실제 받은 합계를 한 번씩 안내한다.
  const totals=new Map();
  for (const rw of rewards) totals.set(rw.id,(totals.get(rw.id) || 0)+rw.count);
  const received=[...totals].map(([id,count])=>({id,count}));
  for (const rw of received) addItem(state,rw.id,rw.count);
  r.expeditions.splice(idx,1);
  const contents=received.map(rw=>(expeditionItemNames.get(rw.id) || rw.id)+' '+rw.count+'개').join(' · ');
  const message=EXPEDITION_RECEIPT_PREFIX+target.label+' — '+contents;
  pushLog(state,message);
  return {ok:true,rewards:received,message};
}

// ------------------------------------------------------------------ UI용 요약 뷰

export function ranchViewData(state) {
  const r=ranch(state) || initialRanch();
  const now=nowMinutes(state);
  const busy=busyPetIds(state);
  const idlePets=catRoster(state).filter(p=>p.owned && !busy.has(p.id));
  return {
    open:ranchOpen(state),
    blocked:ranchBlock(state),
    hay:state?.items?.[RANCH_HAY.id] || 0,
    dinoEggs:state?.items?.['item.ranch.dino-egg'] || 0,
    travelReduction:ranchTravelReduction(state),
    builds:r.builds,
    houses:Object.fromEntries(Object.keys(RANCH_FACILITIES).map(id=>[id,[1,2].map(house=>({house,capacity:houseCapacity(state,id,house),count:houseAnimals(state,id,house).length}))])),
    animals:r.animals.map(a=>({...animalStatus(state,a),house:houseOf(a),value:livestockValue(state,a),breeding:Boolean(breedingOf(state,a.uid)),
      restLeft:a.bredAt===undefined ? 0 : Math.max(0,BREED_REST_MIN-(now-a.bredAt))})),
    breeding:(r.breeding || []).map(b=>({...b,
      names:b.parents.map(id=>{const p=r.animals.find(x=>x.uid===id);return p ? livestockDisplayName(state,p) : '떠난 짝';}),
      left:Math.max(0,b.readyAt-now),ready:now>=b.readyAt,total:b.readyAt-b.startedAt})),
    upgrades:Object.fromEntries(Object.keys(RANCH_FACILITIES).map(id=>[id,nextFacilityUpgrade(state,id)])),
    breedHay:BREED_HAY,
    incubator:r.incubator ? {...r.incubator,left:Math.max(0,r.incubator.readyAt-now),ready:now>=r.incubator.readyAt} : null,
    duties:r.duties,
    expeditions:r.expeditions.map(e=>({
      ...e,
      targetLabel:expeditionTargetById.get(e.target)?.label || e.target,
      petNames:e.petIds.map(id=>catDisplayName(state,id)),
      left:Math.max(0,e.readyAt-now),
      ready:now>=e.readyAt,
    })),
    recentExpeditionRewards:(yard(state)?.log || []).filter(line=>line.startsWith(EXPEDITION_RECEIPT_PREFIX)).slice(0,3),
    maxTeams:maxExpeditionTeams(state),
    targets:availableExpeditionTargets(state),
    idlePets,
    market:ranchMarket(state),
    recipes:RANCH_RECIPES,
    agingSlots:ranchAgingSlotCap(state),
    hasAutofeed:hasYardUpgrade(state,'ranch-autofeed'),
    hasIncubatorLamp:hasYardUpgrade(state,'ranch-incubator'),
    agingRecipes:RANCH_AGING_RECIPES.map(rec=>({...rec,duration:agingDuration(state,rec)})),
    aging:(r.aging || []).map(job=>{
      const rec=ranchAgingRecipeById.get(job.recipeId);
      return {
        ...job,
        label:rec?.label || job.recipeId,
        method:rec?.method || '가공',
        outputId:rec?.output.id || '',
        left:Math.max(0,job.readyAt-now),
        total:job.readyAt-job.startedAt,
        ready:now>=job.readyAt,
      };
    }),
    hasArtisan:Boolean(catDuties(state).artisan),
    codexCount:r.codex.length,
    codexTotal:RANCH_ALL_BREEDS.length,
    codex:r.codex,
    shipping:shippingView(state),
  };
}
