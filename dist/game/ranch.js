// 목장 엔진. 0층 뒤뜰의 작은 우리·큰 축사·마구간, 12성향 당번 배치, 심부름 파견대를 계산한다.
// 상태는 tower.yard.ranch에 두어 되돌리기·백업·장면 재생성에 함께 들어간다.
import {
  BABY_GROW_MIN,DAY_MIN,EXPEDITION_TARGETS,expeditionTargetById,FEED_BOOST_MIN,INCUBATE_MIN,
  MAX_TRAVEL_REDUCTION,RANCH_ALL_BREEDS,RANCH_FACILITIES,RANCH_HAY,RANCH_OPEN_FLOOR,
  RANCH_PRODUCE_ITEMS,RANCH_RECIPES,ranchBreed,ranchRecipeById,RANCH_SPECIES,RANCH_SPECIES_LIST,sheepWoolColor,WATCH_FEED_BONUS_MIN,
} from './ranch-data.js';
import {RANCH_SHEETS} from './ranch-sheets.js';
import {pickRanchName} from './ranch-names.js';
import {animalEntry,catDuties,catDisplayName,catRoster} from './cats.js';
import {elapsedWorldDays} from './world-clock.js';
import {combatEngaged} from './combat-rules.js';
import {yardItems} from './yard-data.js';

const MAX_ANIMALS = 30;
const MAX_EXPEDITIONS = 3;
const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const nowMinutes = state=>state?.clock?.elapsedMinutes ?? 0;
const today = state=>elapsedWorldDays(nowMinutes(state));
const expeditionItemNames=new Map([...RANCH_PRODUCE_ITEMS,...yardItems].map(item=>[item.id,item.name]));
const EXPEDITION_RECEIPT_PREFIX='파견 꾸러미 · ';

function hashSeed(text) {
  let h=2166136261;
  for (const ch of String(text)) h=Math.imul(h^ch.charCodeAt(0),16777619);
  return h>>>0;
}

const ranch = state=>state?.tower?.yard?.ranch || null;
const yard = state=>state?.tower?.yard || null;
const livestockNameSeed = (state,a)=>String(state?.id || '')+'/ranch-name/'+a.uid+'/'+a.species+'/'+a.breed;
const validLivestockName = name=>typeof name==='string' && name.length>=1 && name.length<=20 && !/[\p{C}<>]/u.test(name);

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
  if (!Object.hasOwn(r,'incubator')) r.incubator=null;
  if (!plain(r.duties)) r.duties={coop:[],barn:[],stable:[]};
  for (const k of ['coop','barn','stable']) if (!Array.isArray(r.duties[k])) r.duties[k]=[];
  if (!Array.isArray(r.expeditions)) r.expeditions=[];
  if (!Array.isArray(r.codex)) r.codex=[];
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
  if (!Array.isArray(r.animals) || r.animals.length>MAX_ANIMALS || !r.animals.every(validAnimal)) return false;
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
  return f.capacities[r.builds[facilityId] || 0] || 0;
}

export function facilityAnimals(state,facilityId) {
  const r=ranch(state);
  if (!r) return [];
  return r.animals.filter(a=>RANCH_SPECIES[a.species]?.facility===facilityId);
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

export function animalStatus(state,a) {
  const sp=RANCH_SPECIES[a.species];
  const breedInfo=ranchBreed(a.species,a.breed);
  const now=nowMinutes(state);
  const hasBaby=Boolean(breedInfo?.baby);
  const growElapsed=(now-a.bornAt)+a.boost;
  const isBaby=hasBaby && growElapsed<BABY_GROW_MIN;
  const growLeft=isBaby ? Math.max(0,BABY_GROW_MIN-growElapsed) : 0;

  let produceReady=false, produceLeft=0, sheared=false;
  if (!isBaby && sp.produceMin>0) {
    const z=zoneDutyStats(state,sp.facility);
    let cycle=sp.produceMin;
    if (sp.facility==='barn') {
      if (z.hasHerder) cycle-=4*60;
      cycle-=Math.min(6*60,Math.round(z.score*2*60));
    }
    cycle=Math.max(6*60,cycle);
    const elapsed=(now-a.lastProduceAt)+a.boost;
    produceReady=elapsed>=cycle;
    produceLeft=Math.max(0,cycle-elapsed);
    if (sp.shearable && a.shearedAt!==undefined) {
      const regrow=z.hasHerder ? Math.max(DAY_MIN,cycle-6*60) : cycle;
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
  for (const e of r.expeditions) if (now>=e.readyAt) ready++;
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
  return Math.min(MAX_TRAVEL_REDUCTION,Math.round(rate*100)/100);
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
export function ranchPromptContext(state) {
  if (!ranchOpen(state) || isTowerFloorId(state?.place)) return null;
  const r=ranch(state);
  if (!r) return null;
  const parts=[];
  const horses=facilityAnimals(state,'stable');
  if (horses.length) {
    const mount=horses[0];
    const tack=(mount.tack?.bridle || mount.tack?.saddle) ? '·마구 장착' : '';
    parts.push('마구간 말 '+livestockDisplayName(state,mount)+'('+mount.breed+tack+')');
  }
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
  const nextLv=(r.builds[facilityId] || 0)+1;
  if (nextLv>=f.capacities.length) return {ok:false,reason:'이미 최대 단계까지 증축했어.'};
  const cost=f.costs[nextLv];
  if ((state.field?.coins || 0)<cost) return {ok:false,reason:'동화 '+cost+'닢이 필요해.'};
  state.field.coins-=cost;
  r.builds[facilityId]=nextLv;
  const msg=nextLv===1 ? f.label+'를 새로 지었다('+f.capacities[nextLv]+'칸).' : f.label+'를 '+f.capacities[nextLv]+'칸으로 넓혔다.';
  pushLog(state,msg);
  return {ok:true,level:nextLv,message:msg};
}

export function buyHay(state,count=5) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const qty=Math.max(1,Math.min(20,Math.floor(count)));
  const cost=qty*RANCH_HAY.price;
  if ((state.field?.coins || 0)<cost) return {ok:false,reason:'동화 '+cost+'닢이 필요해.'};
  state.field.coins-=cost;
  addItem(state,RANCH_HAY.id,qty);
  return {ok:true,count:qty};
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
  const uid='r'+hashSeed(species+'/'+breed+'/'+now+'/'+r.animals.length).toString(36).slice(0,7);
  const label=custom || newLivestockName(state,{uid,species,breed});
  const rec={uid,species,breed,name:label,...(custom ? {nameCustom:true} : {}),bornAt:now,lastProduceAt:now,boost:0,fedDay:-1};
  if (species==='horse') rec.tack={bridle:false,saddle:false};
  r.animals.push(rec);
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

function produceFor(state,a) {
  const roll=hashSeed(String(state?.id || '')+'/prod/'+a.uid+'/'+nowMinutes(state));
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
  const items=produceFor(state,a);
  for (const it of items) addItem(state,it.id,it.count);
  const now=nowMinutes(state);
  a.lastProduceAt=now;
  a.boost=0;
  if (RANCH_SPECIES[a.species].shearable) a.shearedAt=now;
  return {ok:true,items};
}

export function harvestAllLivestock(state) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const r=ranch(state);
  let count=0;
  for (const a of (r?.animals || [])) {
    if (animalStatus(state,a).produceReady && harvestLivestock(state,a.uid).ok) count++;
  }
  if (!count) return {ok:false,reason:'지금 거둘 생산품이 없어.'};
  pushLog(state,'목장에서 가축 '+count+'마리의 생산품을 거뒀다.');
  return {ok:true,count};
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
  const duration=Math.max(DAY_MIN,INCUBATE_MIN-(z.hasBrooder ? 6*60 : 0)-Math.round(z.score*3*60));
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
  r.animals.push(rec);
  const key='dino/'+breed;
  if (!r.codex.includes(key)) r.codex.push(key);
  r.incubator=null;
  pushLog(state,'부화기에서 '+rec.name+'(공룡·용)이 깨어났다!');
  return {ok:true,animal:rec};
}

export function processRanchRecipe(state,recipeId) {
  const blocked=ranchBlock(state);
  if (blocked) return {ok:false,reason:blocked};
  const recipe=ranchRecipeById.get(recipeId);
  if (!recipe) return {ok:false,reason:'알 수 없는 가공법이야.'};
  for (const inp of recipe.inputs) {
    if ((state.items?.[inp.id] || 0)<inp.count) return {ok:false,reason:'재료가 부족해.'};
  }
  for (const inp of recipe.inputs) useItem(state,inp.id,inp.count);
  const hasArtisan=Boolean(catDuties(state).artisan);
  const bonus=hasArtisan && (hashSeed(String(state?.id || '')+'/art/'+recipeId+'/'+nowMinutes(state))%4===0) ? 1 : 0;
  const total=recipe.output.count+bonus;
  addItem(state,recipe.output.id,total);
  pushLog(state,'목장 가공: '+recipe.label+' '+total+'개를 만들었다.'+(bonus ? ' (솜씨꾼 보너스 +1)' : ''));
  return {ok:true,count:total,bonus};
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
    animals:r.animals.map(a=>animalStatus(state,a)),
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
    codexCount:r.codex.length,
    codexTotal:RANCH_ALL_BREEDS.length,
    codex:r.codex,
  };
}
