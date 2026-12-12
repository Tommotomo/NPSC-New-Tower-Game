import {KITCHEN_DISHES,kitchenDishByItem} from './kitchen-data.js';
import {LAB_CRAFT_RECIPES} from './lab-data.js';
import {RANCH_RECIPES,RANCH_AGING_RECIPES} from './ranch-data.js';
import {GARDEN_CROPS} from './yard-data.js';
import {manaRecovery} from './mana-recovery.js';
import {weaponTypeLabel} from './equipment.js';

// These are browsing facets, never saved categories or consumption rules.
export const INVENTORY_CATEGORIES = Object.freeze([
  {id:'equipment',label:'장비',subs:['무기','방어구','장신구','마력석']},
  {id:'consumable',label:'소모품',subs:['물약·치료','탐사·귀환','정비·보호','기타 소모품']},
  {id:'food',label:'음식',subs:['요리','음료·차','간식·보존식']},
  {id:'material',label:'재료',subs:['식재료','광물·금속','식물·약재','섬유·가죽','기타 제작재료']},
  {id:'tool',label:'도구',subs:['낚시','탐사·이동','공예·수리','조리','보관·생활']},
  {id:'life',label:'생활·육성',subs:['씨앗','목장 사료','반려동물 용품','알·영물']},
  {id:'record',label:'기록·소장',subs:['문서·단서','의뢰 전용','선물·기념품','기념 장신구','장면 소지품']},
]);
export const INVENTORY_PURPOSES = Object.freeze([
  {id:'hp',label:'체력 회복'}, {id:'mp',label:'마나 회복'},
  {id:'cooking',label:'요리 재료'}, {id:'crafting',label:'제작 재료'},
  {id:'lab',label:'연구실 재료'}, {id:'ranch',label:'목장 가공'},
  {id:'planting',label:'파종'}, {id:'feeding',label:'사료·간식'},
  {id:'hatching',label:'부화·육성'}, {id:'gift',label:'선물'},
  {id:'equip',label:'장착 가능'}, {id:'equipped',label:'장착 중'},
  {id:'sellable',label:'판매 가능'},
]);
export const INVENTORY_SORTS = Object.freeze([
  ['default','분류순'],['name','이름순'],['qty','수량순'],['price','개당 판매가'],
  ['recent','최근 획득순'],['grade','장비 등급순'],['enhancement','강화순'],
]);
const categoryById=new Map(INVENTORY_CATEGORIES.map((c,index)=>[c.id,{...c,index}]));
const purposeById=new Map(INVENTORY_PURPOSES.map(p=>[p.id,p]));
const kitchenInputs=new Set(KITCHEN_DISHES.flatMap(d=>d.ingredients.flatMap(i=>i.ids)));
const labInputs=new Set(LAB_CRAFT_RECIPES.flatMap(d=>d.ingredients.flatMap(i=>i.ids)));
const ranchInputs=new Set([...RANCH_RECIPES,...RANCH_AGING_RECIPES].flatMap(r=>r.inputs.map(i=>i.id)));
const seeds=new Map(GARDEN_CROPS.map(c=>[c.seedId,c]));
const crops=new Set(GARDEN_CROPS.filter(c=>c.kind==='food').flatMap(c=>[c.cropId,c.ripeId]));
const petFood=new Set(['item.cat.dried-anchovy','item.cat.jerky-bit','item.lab.dish.cat-biscuit']);
const collator=new Intl.Collator('ko',{numeric:true});
const grades=new Map([['기본',1],['정제',2],['하급',1],['일반',1],['중급',2],['고급',2],['상급',3],['희귀',3],['최상급',4],['영웅',4],['전설',5]]);
const profileCache=new Map();

export function inventorySearchText(value) {
  return String(value ?? '').normalize('NFKC').toLocaleLowerCase('ko')
    .replace(/마력|\bmp\b/gu,'마나').replace(/\bhp\b/gu,'체력').replace(/\s+/gu,'');
}
export function matchesInventorySearch(item,query='') {
  const tokens=String(query).trim().split(/\s+/u).filter(Boolean).map(inventorySearchText);
  if (!tokens.length) return true;
  const hay=item.browse?.searchText || inventorySearchText([item.name,item.category,item.subcategory,weaponTypeLabel(item),item.description,item.actionLabel].join(' '));
  return tokens.every(token=>hay.includes(token));
}

function profile(item) {
  const weaponType=weaponTypeLabel(item);
  const key=JSON.stringify([item.id,item.name,item.category,item.subcategory,weaponType,item.description,item.wearSlot,item.actionLabel,item.effect,item.gearTier,item.quality]);
  if(profileCache.has(key)) return profileCache.get(key);
  const {id,name='',category,subcategory='',description='',wearSlot}=item;
  const text=name+' '+subcategory+' '+(item.actionLabel || '')+' '+(item.usage || '');
  const seed=seeds.get(id),dish=kitchenDishByItem.get(id);
  const purposes=[];
  if(item.companionHeal>0 || item.specialtyUtility==='party-heal' || ['feast','broth','super-meal','emergency','meal','snack','fatigue','wind-fatigue'].includes(item.utility) || item.effect?.resource==='hp' || dish?.hp || dish?.party || /HP\s*\d|체력\s*\d+\s*회복/u.test(item.actionLabel || '')) purposes.push('hp');
  if(item.effect?.resource==='mp' || dish?.mp || /마나\s*\d|MP\s*\d/u.test(item.actionLabel || '')) purposes.push('mp');
  if(kitchenInputs.has(id)) purposes.push('cooking');
  if(labInputs.has(id)) purposes.push('lab','crafting');
  if(ranchInputs.has(id)) purposes.push('ranch','crafting');
  if(seed) purposes.push('planting');
  if(petFood.has(id) || id==='item.ranch.hay') purposes.push('feeding');
  const hatching=id==='item.ranch.dino-egg' || category==='영물·알';
  if(hatching) purposes.push('hatching');
  if(wearSlot) purposes.push('equip');
  let cat='record',sub='장면 소지품',distinction='';
  if(wearSlot) {
    cat='equipment';sub=({weapon:'무기',armor:'방어구',accessory:'장신구',stone:'마력석'})[wearSlot] || '장신구';
  } else if(seed || petFood.has(id) || id==='item.ranch.hay' || hatching || /고양이 장난감/u.test(subcategory)) {
    cat='life';sub=seed ? '씨앗' : id==='item.ranch.hay' ? '목장 사료' : hatching ? '알·영물' : '반려동물 용품';
    if(seed) distinction=seed.kind==='food' ? seed.name+' 수확' : '지역 재료 증식';
    if(petFood.has(id)) distinction='동물 간식';
  } else if(category==='장비') {
    sub='기념 장신구';distinction='착용 기능 없음';
  } else if(category==='소모품') {
    cat='consumable';sub=/물약|비약|치료|응급/u.test(subcategory) || item.effect ? '물약·치료'
      : /정비|윤활|방풍|방수|야영/u.test(text) ? '정비·보호'
      : /탐지|조사|신호|귀환|부적|탐사/u.test(text) ? '탐사·귀환' : '기타 소모품';
  } else if(crops.has(id) || (kitchenInputs.has(id) && /찻잎/u.test(name))) {
    cat='material';sub='식재료';
  } else if(category==='식료품') {
    cat='food';sub=/차|음료|주류|찻잎/u.test(subcategory) ? '음료·차' : /빵|조리|요리/u.test(subcategory) ? '요리' : '간식·보존식';
  } else if(category==='재료') {
    cat='material';sub=kitchenInputs.has(id) ? '식재료' : /광물|금속/u.test(subcategory) ? '광물·금속'
      : /식물|약재/u.test(subcategory) ? '식물·약재' : /섬유|가죽/u.test(text) ? '섬유·가죽' : '기타 제작재료';
  } else if(category==='도구' || (item.action==='use' && /감정 도구/u.test(item.actionLabel || ''))) {
    cat='tool';sub=/낚|물고기/u.test(text) ? '낚시' : /조리|야영식/u.test(text) ? '조리'
      : /공예|수리|가공|감정 도구/u.test(text) ? '공예·수리' : /수납|보관|용기|그릇/u.test(text) ? '보관·생활' : '탐사·이동';
  } else if(category==='문서·단서') sub='문서·단서';
  else if(category==='의뢰품') sub='의뢰 전용';
  else if(subcategory!=='장면 소지품') sub='선물·기념품';
  if(item.dynamic && !distinction) distinction='장면에서 얻음';
  const def=categoryById.get(cat);
  const result={category:cat,categoryLabel:def.label,subcategory:sub,weaponType,categoryOrder:def.index,subOrder:def.subs.indexOf(sub),purposes,distinction,
    grade:wearSlot ? grades.get(item.gearTier) || 0 : -1};
  if(profileCache.size>=4000) profileCache.clear();
  profileCache.set(key,result);
  return result;
}

// Index structured gain receipts once; append only new receipts on subsequent opens.
// Historical saves remain byte-for-byte untouched. Unknown acquisition dates sort last.
const recentCache=new WeakMap();
const buyActions=new Set(['buy','town-buy','dungeon-buy','mago-buy','mago-barter','dotom-buy']);
export function inventoryAcquisitions(log=[]) {
  let cache=recentCache.get(log);
  if(!cache || cache.length>log.length || cache.first!==log[0] || (cache.length && cache.last!==log[cache.length-1])) {
    cache={length:0,first:log[0],last:null,items:new Map()};recentCache.set(log,cache);
  }
  for(let index=cache.length;index<log.length;index++) {
    const line=log[index];
    const add=id=>{if(typeof id==='string')cache.items.set(id,{sequence:index,turn:line.turn});};
    if(buyActions.has(line.fieldAction)) add(line.fieldId);
    if(line.itemChange?.action==='add') add(line.itemChange.id);
    for(const item of line.towerRewards || []) if(item.quantity>0) add(item.id);
    for(const item of line.mined?.items || []) if(item.quantity>0) add(item.id);
    if(line.crafted?.quantity>0) add(line.crafted.itemId);
    for(const item of line.inventoryGains || []) if(item.quantity>0) add(item.id);
  }
  cache.length=log.length;cache.first=log[0];cache.last=log.at(-1);
  return cache.items;
}

export function inventoryEntries(state,model) {
  const playerEquipped=new Set(model.equipment.map(s=>s.item?.id).filter(Boolean));
  const companionEquippedBy=new Map();
  for(const row of model.companionEquipment || []) {
    for(const slot of row.slots || []) {
      if(!slot.item?.id) continue;
      const list=companionEquippedBy.get(slot.item.id) || [];
      if(!list.includes(row.name)) list.push(row.name);
      companionEquippedBy.set(slot.item.id,list);
    }
  }
  const offers=new Map(model.sellOffers.map(i=>[i.id,i]));
  const craftInputs=new Set((model.recipes || []).flatMap(r=>(r.ingredients || []).flatMap(i=>i.ids || (i.id ? [i.id] : []))));
  const recent=inventoryAcquisitions(state.log);
  return model.bag.map(item=>{
    const base=profile(item),offer=offers.get(item.id),purposes=new Set(base.purposes);
    const companionWearers=companionEquippedBy.get(item.id) || [];
    const wornByPlayer=playerEquipped.has(item.id);
    const wornAny=wornByPlayer || companionWearers.length>0;
    if(item.giftBonus>0 && !item.bound) purposes.add('gift');
    if(craftInputs.has(item.id)) purposes.add('crafting');
    if(wornAny) purposes.add('equipped');
    const sellable=Boolean(offer?.sellableQuantity>0);
    if(sellable) purposes.add('sellable');
    const inspection=item.dynamic && !item.consumable && !item.effect;
    const available=!model.busy && Boolean((item.action==='use' && !item.blocked && !inspection)
      || (model.injuredCompanions?.length && item.companionHeal>0)
      || item.choices?.some(c=>!c.blocked));
    const effect=item.effect?.resource==='mp' ? manaRecovery(state,item.effect.amount).label+' 회복'
      : item.effect?.resource==='hp' ? '체력 '+item.effect.amount+' 회복' : '';
    const useSummary=effect || (item.actionLabel || '').replace(/^먹기 · /u,'').replace(/HP/gu,'체력');
    const subSummary=base.weaponType ? `${base.subcategory} · ${base.weaponType}` : base.subcategory;
    const summary=useSummary && !inspection ? useSummary : base.weaponType ? subSummary : base.distinction || base.subcategory;
    const browse={...base,purposes:[...purposes],available,equipped:wornAny,playerEquipped:wornByPlayer,companionWearers,sellable,
      price:offer?.price ?? 0,recent:Number.isSafeInteger(state.field.inventoryAcquired?.[item.id]) ? 1e12+state.field.inventoryAcquired[item.id] : recent.get(item.id)?.sequence ?? -1,summary,
      enhancement:item.wearSlot ? item.enhancement?.level || 0 : -1};
    browse.searchText=inventorySearchText([item.name,item.description,item.category,item.subcategory,base.categoryLabel,base.subcategory,base.weaponType,base.distinction,summary,
      ...companionWearers,...browse.purposes.map(p=>purposeById.get(p)?.label || '')].join(' '));
    return {...item,browse};
  });
}

export function defaultInventoryDirection(sort) { return ['qty','price','recent','grade','enhancement'].includes(sort) ? 'desc' : 'asc'; }
export function filterInventory(entries,{category='all',subcategory='all',purposes=[],search='',usableOnly=false,sort='default',direction=defaultInventoryDirection(sort)}={}) {
  let rows=entries.filter(i=>(category==='all' || i.browse.category===category)
    && (subcategory==='all' || i.browse.subcategory===subcategory)
    && (!purposes.length || purposes.some(p=>i.browse.purposes.includes(p)))
    && (!usableOnly || i.browse.available) && matchesInventorySearch(i,search));
  const sign=direction==='asc' ? 1 : -1;
  const byName=(a,b)=>collator.compare(a.name,b.name) || collator.compare(a.id,b.id);
  rows.sort((a,b)=>{
    const x=a.browse,y=b.browse;
    // Missing dates, unsellable objects and non-gear never outrank comparable items.
    if(sort==='recent' && (x.recent<0)!==(y.recent<0)) return x.recent<0 ? 1 : -1;
    if(sort==='price' && x.sellable!==y.sellable) return x.sellable ? -1 : 1;
    if(['grade','enhancement'].includes(sort) && Boolean(a.wearSlot)!==Boolean(b.wearSlot)) return a.wearSlot ? -1 : 1;
    const delta=sort==='name' ? byName(a,b) : sort==='qty' ? a.quantity-b.quantity
      : sort==='price' ? x.price-y.price : sort==='recent' ? x.recent-y.recent
      : sort==='grade' ? x.grade-y.grade : sort==='enhancement' ? x.enhancement-y.enhancement
      : x.categoryOrder-y.categoryOrder || x.subOrder-y.subOrder || byName(a,b);
    return sign*delta || byName(a,b);
  });
  return rows;
}
