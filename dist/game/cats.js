// 고양이와 강아지. 등반자 곁을 따라다니는 작은 동행이다. 파티 정원을 차지하지 않고 전투 수치를 바꾸지 않는다.
// 상태는 tower.cats에 두어 되돌리기·백업·장면 재생성에 함께 들어간다(이름은 예전 그대로 cats).
//   owned   데려온 동물 [{id,points,fedDay,firsts,minutes,nickname?,stray?}] — stray는 떠돌이의 생김새·재주
//           {species,sheet,name,skill,temper,food}. 이름 있는 동물은 cat-data의 명부를 따른다.
//           sheet  이름 있는 동물만. 명부 그림 대신 쓰는 개체별 생김새(같은 종의 시트)
//           look   첫 바구니 동물만. 이 슬롯에서 정해진 {name,temper}. 데려올 때 sheet와 함께 적는다
//   active  동행 중인 고양이 {id,since} — since는 동행을 시작한 누적 게임 분
//   uses    오늘 쓴 재주 횟수 {day,counts:{고양이 id:횟수}}
//   watched 아직 데려오지 않은 고양이를 지켜본 횟수 {고양이 id:{count,allyDay}}
//   signs   구역 고양이의 흔적이 있는 층 {고양이 id:층}
//   playDay 둥지 애교냥과 마지막으로 논 게임 날짜(없으면 아직 안 놀았다)
//   adoptAt 종마다 마지막으로 새 식구를 데려온 누적 게임 분 {cat?,dog?}(없으면 제한 없음)
//   homes   분양한 동물의 전체 기록 + recipient, at. 다시 데려올 때도 같은 개체다.
//   breeding 부모 두 마리와 미리 정한 새끼 한 마리. 기다린 뒤 직접 맞이한다.
import {ANIMALS,CATS,catById,STARTER_CATS,STARTER_DOGS,CAT_FAMILIES,DRIED_ANCHOVY,DRIED_JERKY,BOND_STAGES,BOND_MAX,BREED_MIN_BOND,
  BOND_PACES,temperBondPace,SPECIES,SKILL_TEXT,STRAY_FOODS,STRAY_NAMES,STRAY_TEMPERS,STRAY_SKILL_POOL,ranchSkillById,coatLabel,knownSheet,migrateAnimalSheet,sheetTraits,validNamedSheet,validStarterLook,starterLooks} from './cat-data.js';
import {TOWER_FLOORS,TOWER_LOOT} from './tower-db-data.js';
import {CHEST_OUTCOME_LABEL,CHEST_SIGNS,ROOM_TYPE_LABEL} from './special-room-data.js';
import {backyardDateAt,backyardDay,backyardMinutes,worldTime} from './world-clock.js';
import {travellingParty} from './party.js';
import {castPerson} from './cast-library.js';
import {combatEngaged} from './combat-rules.js';
import {HOME_CITY_SET} from './home-city-data.js';
import {changePlayResource,playResource} from './play-resources.js';
import {characterAffinities} from './affinity.js';
import {CAT_TREAT_ID} from './lab-data.js';
import {PET_HAPPY_MINUTES,petRoomCozy} from './pet-room-data.js';

export {ANIMALS,CATS,DOGS,catById,CAT_FAMILIES,DRIED_ANCHOVY,DRIED_JERKY,BOND_STAGES,BOND_MAX,BREED_MIN_BOND,BOND_PACES,temperBondPace,SPECIES,coatLabel} from './cat-data.js';

export const NEST_FLOOR = 10;
export const WATCH_GOAL = 3;
const DAY = 24*60;
const NAME_LIMIT = 12;
// 새 고양이·강아지는 각각 게임 시간으로 하루에 한 마리만 뒤뜰에 데려온다.
export const ADOPT_GAP = DAY;
export const ANIMAL_BIRTH_WAIT = 3*DAY;
export const ANIMAL_GROWTH_WAIT = 3*DAY;
export const ANIMAL_BREED_GAP = 7*DAY;
const floorInfo = new Map(TOWER_FLOORS.map(f=>[f.floor,f]));
const zoneFloors = new Map();
for (const f of TOWER_FLOORS) {
  if (!zoneFloors.has(f.zoneId)) zoneFloors.set(f.zoneId,[]);
  zoneFloors.get(f.zoneId).push(f);
}
const zoneBossFloor = zone=>zoneFloors.get(zone)?.find(f=>f.isZoneBoss)?.floor ?? null;
const zoneMaterials = new Map();
for (const item of TOWER_LOOT) {
  if (item.acquisitionType!=='지역 재료') continue;
  if (!zoneMaterials.has(item.zoneId)) zoneMaterials.set(item.zoneId,[]);
  zoneMaterials.get(item.zoneId).push(item);
}

// ------------------------------------------------------------------ 한국어 조사

function hasFinal(word) {
  const code=String(word).charCodeAt(String(word).length-1)-0xAC00;
  return code>=0 && code<=11171 && code%28!==0;
}
export const josa = (word,withFinal,withoutFinal)=>word+(hasFinal(word) ? withFinal : withoutFinal);

// ------------------------------------------------------------------ 저장 상태

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

// 구역 고양이의 흔적 층은 슬롯마다 한 번 정한다. 보스층과 98~100층은 비운다.
export function catSignFloors(slotId) {
  const signs={};
  for (const entry of ANIMALS) {
    if (entry.home.kind!=='zone') continue;
    const floors=zoneFloors.get(entry.home.zone).filter(f=>!f.isZoneBoss && !f.isNonCombat && ![98,99,100].includes(f.floor));
    signs[entry.id]=floors[hashSeed(String(slotId)+'/cat/'+entry.id)%floors.length].floor;
  }
  return signs;
}

export function initialCats(slotId) {
  return {v:1,owned:[],active:null,uses:{day:-1,counts:{}},watched:{},signs:catSignFloors(slotId)};
}

const JJAJANG_SHEET = 'dog/Spaniel_04_chocolate';
const isJjajangName = name=>name==='짜장이' || name==='짜장';

export function restoreCats(tower,slotId) {
  if (tower && typeof tower==='object' && !Object.hasOwn(tower,'cats')) tower.cats=initialCats(slotId);
  // 강아지가 들어오기 전 기록에는 강아지 흔적 층이 없다. 빠진 것만 채운다.
  const c=tower?.cats;
  if (c && typeof c.signs==='object' && c.signs) {
    const fresh=catSignFloors(slotId);
    for (const [id,floor] of Object.entries(fresh)) if (!Object.hasOwn(c.signs,id)) c.signs[id]=floor;
  }
  if (c && Number.isSafeInteger(c.adoptAt)) c.adoptAt={cat:c.adoptAt};
  // 구 강아지 시트를 가진 떠돌이·분양·새끼 강아지는 새 24견종 시트로 옮긴다.
  const migrateRecord = rec=>{
    if (rec?.stray?.species==='dog' && (isJjajangName(rec.nickname) || isJjajangName(rec.stray.name))) {
      rec.stray.sheet=JJAJANG_SHEET;
    } else if (rec?.stray?.species==='dog' && typeof rec.stray.sheet==='string' && !knownSheet(rec.stray.sheet)) {
      rec.stray.sheet=migrateAnimalSheet(rec.stray.sheet);
    }
  };
  if (c && Array.isArray(c.owned)) for (const rec of c.owned) migrateRecord(rec);
  if (c && Array.isArray(c.homes)) for (const rec of c.homes) migrateRecord(rec);
  if (c?.breeding?.child) migrateRecord(c.breeding.child);
}

const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);
const MONTH_DAYS = Object.freeze([31,28,31,30,31,30,31,31,30,31,30,31]);
function validIsoDate(value) {
  if (typeof value!=='string' || !/^\d{4}-\d{2}-\d{2}$/u.test(value) || value.startsWith('0000')) return false;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===value;
}
function validMonthDay(value) {
  return typeof value==='string' && /^\d{2}-\d{2}$/u.test(value) && validIsoDate('2024-'+value);
}
export function petDefaultBirthday(id) {
  let rem=hashSeed('pet-birthday:'+String(id))%365;
  for (let m=0;m<MONTH_DAYS.length;m++) {
    if (rem<MONTH_DAYS[m]) return String(m+1).padStart(2,'0')+'-'+String(rem+1).padStart(2,'0');
    rem-=MONTH_DAYS[m];
  }
  return '01-01';
}
function parseDateParts(value) {
  if (validIsoDate(value)) {
    const [y,m,d]=value.split('-').map(Number);
    return {year:y,month:m,day:d,iso:value,monthDay:value.slice(5)};
  }
  if (validMonthDay(value)) {
    const [m,d]=value.split('-').map(Number);
    return {year:null,month:m,day:d,iso:null,monthDay:value};
  }
  return null;
}
export function formatPetDate(value) {
  const p=parseDateParts(value);
  if (!p) return '';
  return p.year ? `${p.year}년 ${p.month}월 ${p.day}일` : `${p.month}월 ${p.day}일`;
}
export function formatPetMonthDay(value) {
  const p=parseDateParts(value);
  return p ? `${p.month}월 ${p.day}일` : '';
}
export function isFixedNpcRecipient(recipient) {
  return Boolean(recipient?.name && castPerson(recipient.name));
}
export function petBirthInfo(state,recOrId) {
  const rec=typeof recOrId==='string' ? collected(state,recOrId) : recOrId;
  const id=typeof recOrId==='string' ? recOrId : rec?.id;
  let parts=null, exact=false;
  if (rec?.bornDate && validIsoDate(rec.bornDate)) {
    parts=parseDateParts(rec.bornDate);
    exact=true;
  } else if (rec?.bornAt!==undefined && state?.clock) {
    const d=backyardDateAt(state.clock,rec.bornAt);
    parts={year:d.year,month:d.month,day:d.dayOfMonth,iso:d.iso,monthDay:d.iso.slice(5)};
    exact=true;
  } else if (rec?.birthday && validMonthDay(rec.birthday)) {
    parts=parseDateParts(rec.birthday);
  } else if (id) {
    parts=parseDateParts(petDefaultBirthday(id));
  }
  if (!parts) return null;
  const wt=state?.clock ? worldTime(state) : null;
  const todayMatch=Boolean(wt && wt.month===parts.month && wt.dayOfMonth===parts.day);
  return {
    ...parts,
    exact,
    today:todayMatch,
    label:parts.year ? `${parts.year}년 ${parts.month}월 ${parts.day}일` : `${parts.month}월 ${parts.day}일`,
    shortLabel:`${parts.month}월 ${parts.day}일`,
  };
}
export function petAdoptedInfo(state,homeRec) {
  if (!homeRec || !homeRec.recipient) return null;
  let parts=null;
  if (homeRec.adoptedDate && validIsoDate(homeRec.adoptedDate)) {
    parts=parseDateParts(homeRec.adoptedDate);
  } else if (Number.isFinite(homeRec.at) && state?.clock) {
    const d=backyardDateAt(state.clock,homeRec.at);
    parts={year:d.year,month:d.month,day:d.dayOfMonth,iso:d.iso,monthDay:d.iso.slice(5)};
  }
  if (!parts) return null;
  return {
    ...parts,
    label:`${parts.year}년 ${parts.month}월 ${parts.day}일`,
    shortLabel:`${parts.month}월 ${parts.day}일`,
  };
}
export function adoptedPetMemoryLinesForPerson(state,personName,{limit=4}={}) {
  if (!personName || !castPerson(personName)) return [];
  const homes=state?.tower?.cats?.homes;
  if (!Array.isArray(homes) || !homes.length) return [];
  return homes
    .filter(rec=>rec?.recipient?.name===personName)
    .slice()
    .sort((a,b)=>(b.at ?? 0)-(a.at ?? 0))
    .slice(0,limit)
    .map(rec=>{
      const entry=animalEntry(state,rec.id);
      const name=rec.nickname || entry?.name || '아이';
      const species=speciesWord(entry);
      const birth=petBirthInfo(state,rec);
      const adopted=petAdoptedInfo(state,rec);
      const origin=rec.bornAt!==undefined ? '둥지에서 태어난 ' : '';
      const datePart=adopted ? `${adopted.label}에 ` : '';
      const birthPart=birth ? ` (생일 ${birth.label}${birth.today ? ' · 오늘 생일' : ''})` : '';
      return `등반자에게서 ${datePart}${origin}${species} 「${name}」${josa(name,'을','를').slice(name.length)} 입양해 키우고 있다${birthPart}.`;
    });
}
export const validCatName = name=>typeof name==='string' && name===name.trim() && name.length>=1 && name.length<=NAME_LIMIT && !/[\p{C}<>]/u.test(name);

export const STRAY_ID = /^s[0-9a-z]{4,8}$/u;
const MAX_OWNED = 200;
const MAX_HOMES = 2000;
const MAX_LINEAGE = 4000;
const animalFoods = new Map([...STRAY_FOODS,...ANIMALS.map(entry=>entry.food)].map(food=>[food.id,food]));
const animalId = id=>typeof id==='string' && (catById.has(id) || STRAY_ID.test(id));
const recipientName = name=>typeof name==='string' && name===name.normalize('NFC').trim() && name.length>=1 && name.length<=40 && !/[\p{C}<>]/u.test(name);
function validRecipient(recipient) {
  return plain(recipient) && ['character','extra'].includes(recipient.kind) && recipientName(recipient.name) &&
    (recipient.place===undefined || typeof recipient.place==='string' && /^[a-z0-9._-]{1,96}$/iu.test(recipient.place));
}
function validStray(rec) {
  const d=rec.stray;
  if (!STRAY_ID.test(rec.id)) return d===undefined;
  return plain(d) && Object.hasOwn(SPECIES,d.species) && knownSheet(d.sheet) && d.sheet.startsWith(d.species+'/') &&
    STRAY_NAMES[d.species].includes(d.name) && Object.hasOwn(SKILL_TEXT,d.skill) && STRAY_TEMPERS.includes(d.temper) &&
    (rec.parents ? animalFoods.has(d.food) : STRAY_FOODS.some(f=>f.id===d.food));
}
function validAnimalRecord(rec) {
  if (!plain(rec) || !animalId(rec.id) || !validStray(rec)) return false;
  if (!whole(rec.points) || rec.points>1000 || !whole(rec.minutes)) return false;
  if (!(rec.fedDay===null || whole(rec.fedDay))) return false;
  if (!Array.isArray(rec.firsts) || rec.firsts.length>400 || new Set(rec.firsts).size!==rec.firsts.length ||
      !rec.firsts.every(key=>typeof key==='string' && /^(?:room|boss):\d{1,3}$/u.test(key))) return false;
  if (rec.nickname!==undefined && !validCatName(rec.nickname)) return false;
  if (rec.sheet!==undefined && (rec.stray || !validNamedSheet(rec.id,rec.sheet))) return false;
  if (rec.look!==undefined && (rec.stray || !validStarterLook(rec.id,rec.look))) return false;
  if (rec.bredAt!==undefined && !whole(rec.bredAt)) return false;
  if (rec.petDay!==undefined && !whole(rec.petDay)) return false;
  if (rec.groomDay!==undefined && !whole(rec.groomDay)) return false;
  if (rec.playDay!==undefined && !whole(rec.playDay)) return false;
  if (rec.happyUntil!==undefined && !whole(rec.happyUntil)) return false;
  if (rec.bornDate!==undefined && !validIsoDate(rec.bornDate)) return false;
  if (rec.birthday!==undefined && !validMonthDay(rec.birthday)) return false;
  if (rec.bornAt!==undefined || rec.parents!==undefined || rec.lineage!==undefined) {
    if (!rec.stray || !whole(rec.bornAt) || !Array.isArray(rec.parents) || rec.parents.length!==2 ||
        new Set(rec.parents).size!==2 || !rec.parents.every(id=>animalId(id) && id!==rec.id)) return false;
    if (!Array.isArray(rec.lineage) || rec.lineage.length>MAX_LINEAGE || new Set(rec.lineage).size!==rec.lineage.length ||
        !rec.lineage.every(id=>animalId(id) && id!==rec.id) || !rec.parents.every(id=>rec.lineage.includes(id))) return false;
    if (rec.bredAt!==undefined && rec.bredAt<rec.bornAt+ANIMAL_GROWTH_WAIT) return false;
  }
  return true;
}
export function validCats(c) {
  if (c===undefined) return true;
  if (!plain(c) || c.v!==1 || !Array.isArray(c.owned) || c.owned.length>MAX_OWNED) return false;
  if (c.homes!==undefined && (!Array.isArray(c.homes) || c.homes.length>MAX_HOMES)) return false;
  const ids=new Set(), collectedIds=new Set(), records=[...c.owned,...(c.homes || [])];
  for (const rec of c.owned) {
    if (!validAnimalRecord(rec) || ids.has(rec.id) || rec.recipient!==undefined || rec.at!==undefined || rec.adoptedDate!==undefined) return false;
    ids.add(rec.id);
  }
  for (const rec of c.homes || []) if (!validAnimalRecord(rec) || !validRecipient(rec.recipient) || !whole(rec.at) ||
      rec.adoptedDate!==undefined && !validIsoDate(rec.adoptedDate) ||
      rec.bornAt!==undefined && rec.at<rec.bornAt) return false;
  for (const rec of records) {
    if (collectedIds.has(rec.id)) return false;
    collectedIds.add(rec.id);
  }
  const recordById=new Map(records.map(rec=>[rec.id,rec]));
  for (const rec of records) for (const id of rec.parents || []) {
    const parent=recordById.get(id);
    if (parent && (recordSpecies(parent)!==recordSpecies(rec) || parent.lineage?.includes(rec.id) ||
        parent.bornAt!==undefined && parent.bornAt+ANIMAL_GROWTH_WAIT>rec.bornAt)) return false;
  }
  if (c.breeding!==undefined && c.breeding!==null) {
    const b=c.breeding;
    if (!plain(b) || !Array.isArray(b.parents) || b.parents.length!==2 || new Set(b.parents).size!==2 ||
        !b.parents.every(id=>ids.has(id)) || !whole(b.start) || b.due!==b.start+ANIMAL_BIRTH_WAIT ||
        !validAnimalRecord(b.child) || collectedIds.has(b.child.id) || c.owned.length>=MAX_OWNED ||
        b.child.bornAt!==b.due || !b.child.parents?.every((id,index)=>id===b.parents[index]) ||
        b.child.points!==0 || b.child.minutes!==0 || b.child.fedDay!==null || b.child.firsts.length!==0 ||
        b.child.nickname!==undefined || b.child.bredAt!==undefined || b.child.recipient!==undefined || b.child.at!==undefined || b.child.adoptedDate!==undefined) return false;
    const [left,right]=b.parents.map(id=>recordById.get(id));
    if (recordSpecies(left)!==recordSpecies(right) || recordSpecies(left)!==recordSpecies(b.child) ||
        left.bredAt!==b.start || right.bredAt!==b.start ||
        [left,right].some(rec=>rec.bornAt!==undefined && rec.bornAt+ANIMAL_GROWTH_WAIT>b.start) || relatedAnimals(left,right)) return false;
  }
  if (c.active!==null && !(plain(c.active) && ids.has(c.active.id) && whole(c.active.since))) return false;
  if (!plain(c.uses) || !(Number.isSafeInteger(c.uses.day) && c.uses.day>=-1) || !plain(c.uses.counts) ||
      !Object.entries(c.uses.counts).every(([id,n])=>collectedIds.has(id) && whole(n) && n<=10)) return false;
  if (!plain(c.watched) || !Object.entries(c.watched).every(([id,w])=>animalId(id) && !collectedIds.has(id) && plain(w) &&
      whole(w.count) && w.count<WATCH_GOAL && (w.allyDay===undefined || whole(w.allyDay)))) return false;
  if (c.playDay!==undefined && !whole(c.playDay)) return false;
  if (c.adoptAt!==undefined && !(plain(c.adoptAt) && Object.entries(c.adoptAt).every(([k,n])=>Object.hasOwn(SPECIES,k) && whole(n)))) return false;
  if (!plain(c.signs)) return false;
  for (const entry of ANIMALS.filter(e=>e.home.kind==='zone')) {
    const floor=c.signs[entry.id];
    if (floorInfo.get(floor)?.zoneId!==entry.home.zone) return false;
  }
  return Object.keys(c.signs).every(id=>catById.get(id)?.home.kind==='zone');
}

// ------------------------------------------------------------------ 조회

const cats = state=>state?.tower?.cats || null;
const nowMinutes = state=>backyardMinutes(state?.clock);
const today = state=>backyardDay(state?.clock);
const own = (state,id)=>cats(state)?.owned.find(rec=>rec.id===id) || null;
const homed = (state,id)=>cats(state)?.homes?.find(rec=>rec.id===id) || null;
const collected = (state,id)=>own(state,id) || homed(state,id);
const collection = state=>[...(cats(state)?.owned || []),...(cats(state)?.homes || [])];
const recordSpecies = rec=>rec?.stray?.species || catById.get(rec?.id)?.species;
const ancestors = rec=>new Set([rec.id,...(rec.parents || []),...(rec.lineage || [])]);
function relatedAnimals(left,right) {
  const known=ancestors(left);
  return [...ancestors(right)].some(id=>known.has(id));
}
const owns = (state,id)=>(state.items?.[id] || 0)>0;

// 떠돌이 생김새를 명부 항목과 같은 모양으로 펼친다.
function strayEntry(id,d,label='떠돌이') {
  const base=catById.get(d.skill) || ranchSkillById.get(d.skill);
  return {id,species:d.species,skill:d.skill,name:d.name,coat:coatLabel(d.sheet),sheet:d.sheet,family:base.family,temper:d.temper,
    talent:SKILL_TEXT[d.skill],limit:base.limit,food:animalFoods.get(d.food),home:{kind:'stray',label},stray:true};
}
// 이름 있는 동물·데려온 떠돌이·지금 여기 와 있는 떠돌이를 같은 모양으로 돌려준다.
export function animalEntry(state,id) {
  const named=catById.get(id);
  if (named) {
    const rec=collected(state,id);
    // 아직 데려오지 않은 바구니 동물은 이 슬롯의 생김새로 보인다.
    if (!rec && named.home.kind==='starter' && state?.id!==undefined) {
      const look=starterLooks(state.id,named.species)[id];
      return {...named,name:look.name,temper:look.temper,sheet:look.sheet,coat:coatLabel(look.sheet)};
    }
    const look=rec && validStarterLook(id,rec.look) ? rec.look : null;
    const sheet=rec?.sheet!==undefined && validNamedSheet(id,rec.sheet) && rec.sheet!==named.sheet ? rec.sheet : null;
    if (look || sheet) {
      return {...named,...(look ? {name:look.name,temper:look.temper} : {}),...(sheet ? {sheet,coat:coatLabel(sheet)} : {})};
    }
    if (named.species==='dog' && isJjajangName(rec?.nickname)) {
      return {...named,sheet:JJAJANG_SHEET,coat:coatLabel(JJAJANG_SHEET)};
    }
    return named;
  }
  const rec=collected(state,id);
  if (rec?.stray) return strayEntry(id,rec.stray,rec.bornAt!==undefined ? '둥지에서 태어난 식구' : '떠돌이');
  const here=strayHere(state);
  return here?.id===id ? here : null;
}
const speciesWord = entry=>SPECIES[entry?.species]?.label || '고양이';
const snackOf = entry=>SPECIES[entry?.species]?.snack || DRIED_ANCHOVY;
// 수제 간식(연구실 조리)은 고양이·강아지 모두 먹고 가장 많이 오른다. 좋아하는 먹이·일반 간식 순으로 우선한다.
const TREAT = {id:CAT_TREAT_ID,name:'등불버섯 수제 간식'};
function pickFood(state,entry) {
  const snack=snackOf(entry);
  return owns(state,TREAT.id) ? TREAT : owns(state,entry.food.id) ? entry.food : owns(state,snack.id) ? snack : null;
}
export function foodBondGain(entry,food) {
  const pace=temperBondPace(entry?.temper);
  if (food?.id===TREAT.id) return pace.treat;
  if (food?.id && food.id===entry?.food?.id) return pace.favorite;
  return pace.snack;
}
export function playBondGain(entry) {
  return temperBondPace(entry?.temper).play;
}
function addBond(state,id,food) {
  const rec=own(state,id), entry=animalEntry(state,id), gain=foodBondGain(entry,food);
  const before=catBond(state,id);
  if (before>=BOND_MAX) return '정은 이미 단짝이다';
  const added=Math.min(gain,BOND_MAX-before);
  rec.points+=added;
  return '정 +'+added+' ('+catBond(state,id)+'/'+BOND_MAX+')';
}

// 그 종의 다음 식구를 데려오기까지 남은 게임 분. 0이면 지금 데려올 수 있다. 고양이와 강아지는 따로 센다.
export function adoptWait(state,species='cat') {
  const at=cats(state)?.adoptAt?.[species];
  if (!whole(at)) return 0;
  return Math.max(0,at+ADOPT_GAP-nowMinutes(state));
}
export function adoptWaitText(minutes) {
  const hours=Math.ceil(minutes/60), days=Math.floor(hours/24), rest=hours%24;
  return ((days ? days+'일 ' : '')+(rest || !days ? rest+'시간' : '')).trim();
}
const adoptBlock = (state,species)=>{
  if ((cats(state)?.owned.length || 0)+(cats(state)?.breeding ? 1 : 0)>=MAX_OWNED) return '둥지가 가득 찼어. 먼저 다른 가족에게 분양해 줘.';
  const wait=adoptWait(state,species);
  return wait ? '둥지에 새 식구가 적응 중이야. 다음 '+SPECIES[species].label+'는 '+adoptWaitText(wait)+' 뒤에 데려올 수 있어.' : '';
};

export const catDisplayName = (state,id)=>collected(state,id)?.nickname || animalEntry(state,id)?.name || '';
export const nestOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(NEST_FLOOR));

export function catBond(state,id) {
  const rec=collected(state,id), c=cats(state);
  if (!rec) return 0;
  const entry=animalEntry(state,id), pace=temperBondPace(entry?.temper);
  const running=c.active?.id===id ? Math.max(0,nowMinutes(state)-c.active.since) : 0;
  return Math.min(BOND_MAX,rec.points+Math.floor((rec.minutes+running)/pace.travelMinutes));
}
export function bondStage(points) {
  return [...BOND_STAGES].reverse().find(stage=>points>=stage.min);
}

export function activeCat(state) {
  const c=cats(state);
  if (!c?.active) return null;
  const entry=animalEntry(state,c.active.id);
  const bond=catBond(state,entry.id);
  return {...entry,name:catDisplayName(state,entry.id),baseName:entry.name,bond,stage:bondStage(bond)};
}

export function talentLimit(state,id) {
  const entry=animalEntry(state,id);
  if (!entry || entry.limit===null) return null;
  return entry.limit+(catBond(state,id)>=BOND_MAX ? 1 : 0);
}
function usedToday(state,id) {
  const c=cats(state);
  return c && c.uses.day===today(state) ? c.uses.counts[id] || 0 : 0;
}
export function talentLeft(state,id=cats(state)?.active?.id) {
  const limit=talentLimit(state,id);
  return limit===null ? null : Math.max(0,limit-usedToday(state,id));
}
// 동행 중인 동물의 재주 효과 열쇠가 skill이고 남은 횟수가 있으면 그 동물의 id를 돌려준다.
function ready(state,skill) {
  const c=cats(state);
  const id=c?.active?.id;
  if (!id || animalEntry(state,id)?.skill!==skill) return null;
  const left=talentLeft(state,id);
  return left===null || left>0 ? id : null;
}
function spend(s,id) {
  const c=cats(s);
  if (!c || animalEntry(s,id)?.limit===null) return;
  const day=today(s);
  if (c.uses.day!==day) c.uses={day,counts:{}};
  c.uses.counts[id]=(c.uses.counts[id] || 0)+1;
}
export function catTalentStatus(state,id=cats(state)?.active?.id) {
  const entry=animalEntry(state,id);
  if (!entry) return '';
  const limit=talentLimit(state,id);
  return limit===null ? '하루 한도 없음' : '오늘 남은 횟수 '+talentLeft(state,id)+'/'+limit;
}

// ------------------------------------------------------------------ 상태 변경

function bank(s) {
  const c=cats(s);
  if (!c?.active) return;
  const rec=own(s,c.active.id);
  rec.minutes+=Math.max(0,nowMinutes(s)-c.active.since);
  c.active=null;
}
function setActive(s,id) {
  bank(s);
  cats(s).active={id,since:nowMinutes(s)};
}
function adopt(s,entry) {
  const c=cats(s), id=entry.id;
  if (collected(s,id) || c.owned.length+(c.breeding ? 1 : 0)>=MAX_OWNED) return;
  const named=catById.get(id);
  c.owned.push({id,points:0,fedDay:null,firsts:[],minutes:0,birthday:petDefaultBirthday(id),
    ...(entry.stray ? {stray:{species:entry.species,sheet:entry.sheet,name:entry.name,skill:entry.skill,temper:entry.temper,food:entry.food.id}} : {}),
    // 바구니 동물은 이 슬롯에서 보인 이름·성격·생김새를 그대로 기록에 남긴다.
    ...(named?.home.kind==='starter' ? (({name,temper,sheet})=>({look:{name,temper},sheet}))(starterLooks(s.id,named.species)[id]) : {})});
  c.adoptAt={...(plain(c.adoptAt) ? c.adoptAt : {}),[entry.species]:nowMinutes(s)};
  // 떠난 떠돌이를 지켜본 기록은 남겨 두지 않는다.
  for (const key of Object.keys(c.watched)) if (STRAY_ID.test(key)) delete c.watched[key];
  delete c.watched[id];
  if (!c.active) setActive(s,id);
}
function addFirst(s,key) {
  const c=cats(s), rec=c?.active && own(s,c.active.id);
  if (!rec || rec.firsts.includes(key)) return false;
  rec.firsts.push(key);
  const entry=animalEntry(s,c.active.id);
  rec.points+=temperBondPace(entry?.temper).first;
  return true;
}

// 창에서 바로 동행을 정하고 돌려보낸다. 턴과 게임 시간을 쓰지 않는다. 교전 중이거나 장면이 진행 중이면 안 된다.
// 동행하기는 탑 밖(0층 · 도시)이나 연 임시 거점에서만, 돌려보내기는 어디서든 된다.
function windowBlock(state) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전 중에는 안 돼. 먼저 전투를 마치거나 철수해 줘.';
  return '';
}
// 목장 당번 · 파견대를 맡은 동물은 함께 다닐 수 없다(목장 모듈을 가져오면 순환 참조라 저장 상태를 직접 본다).
function ranchJob(state,id) {
  const r=state?.tower?.yard?.ranch;
  if (!plain(r)) return '';
  if (plain(r.duties) && Object.values(r.duties).some(list=>Array.isArray(list) && list.includes(id))) return '목장 당번을 맡고 있어. 당번을 풀면 함께 다닐 수 있어.';
  if (Array.isArray(r.expeditions) && r.expeditions.some(e=>e?.petIds?.includes(id))) return '파견대로 나가 있어. 돌아오면 함께 다닐 수 있어.';
  return '';
}
export function companionState(state,id) {
  const c=cats(state);
  if (!own(state,id)) return {ok:false,reason:'데려온 동물만 함께 다닐 수 있어.'};
  if (c.active?.id===id) return {ok:false,reason:'이미 함께 다니고 있어.'};
  const block=windowBlock(state) || ranchJob(state,id);
  if (block) return {ok:false,reason:block};
  const floor=placeFloor(state);
  if (floor!==null && floor>0 && !atNest(state)) return {ok:false,reason:'탑 안에서는 바꿀 수 없어. 0층 · 도시나 연 임시 거점에서 해 줘.'};
  return {ok:true};
}
export function takeCompanion(state,id) {
  const check=companionState(state,id);
  if (!check.ok) return check;
  const before=cats(state).active?.id;
  setActive(state,id);
  const name=catDisplayName(state,id);
  return {ok:true,note:josa(name,'과','와')+' 함께 다니기로 했다'+(before ? ' · '+josa(catDisplayName(state,before),'은','는')+' 방에서 쉰다' : '')};
}
export function sendHomeState(state) {
  const c=cats(state);
  if (!c?.active) return {ok:false,reason:'곁에 있는 동물이 없어.'};
  const block=windowBlock(state);
  return block ? {ok:false,reason:block} : {ok:true};
}
export function sendAnimalHome(state) {
  const check=sendHomeState(state);
  if (!check.ok) return check;
  const id=cats(state).active.id, entry=animalEntry(state,id);
  bank(state);
  return {ok:true,note:josa(catDisplayName(state,id),'이','가')+' '+SPECIES[entry?.species || 'cat'].room+'으로 돌아갔다'};
}

// 놓아준 동물은 명부에서 빠지고 원래 살던 곳으로 돌아간다(떠돌이는 다시 떠난다). 정과 첫 기록은 사라진다.
export function releaseCat(state,id) {
  const c=cats(state);
  if (!own(state,id) || c.breeding?.parents.includes(id)) return false;
  if (c.active?.id===id) c.active=null;
  c.owned=c.owned.filter(rec=>rec.id!==id);
  delete c.uses.counts[id];
  return true;
}

// 이름 바꾸기는 턴을 쓰지 않는다. 원래 이름과 같으면 별명을 지운다.
export function renameCat(state,id,name) {
  const rec=own(state,id);
  if (!rec) return {ok:false,reason:'데려온 동물만 이름을 바꿀 수 있어.'};
  const next=typeof name==='string' ? name.normalize('NFC').trim() : '';
  if (!validCatName(next)) return {ok:false,reason:'이름은 1~'+NAME_LIMIT+'자로 적어 줘.'};
  if (next===animalEntry(state,id).name) delete rec.nickname;
  else rec.nickname=next;
  return {ok:true};
}

// ------------------------------------------------------------------ 분양과 새 식구

function familyBlock(state) {
  const block=windowBlock(state);
  if (block) return block;
  if (!cats(state) || !nestOpen(state)) return '먼저 0층 동물 둥지를 열어 줘.';
  if (!safeSpot(state) || (placeFloor(state) ?? 0)>0) return '동물 가족은 0층이나 마을의 안전한 곳에서 돌봐 줘.';
  return '';
}
const animalAdult = (state,rec)=>rec.bornAt===undefined || nowMinutes(state)>=rec.bornAt+ANIMAL_GROWTH_WAIT;
const breedWait = (state,rec)=>rec.bredAt===undefined ? 0 : Math.max(0,rec.bredAt+ANIMAL_BREED_GAP-nowMinutes(state));
function breedingCandidate(state,rec) {
  const block=familyBlock(state);
  if (block) return block;
  if (!animalAdult(state,rec)) return '새끼는 태어난 뒤 게임 시간 3일 동안 자라야 해.';
  if (catBond(state,rec.id)<BREED_MIN_BOND) return '부모가 될 동물은 정이 '+BREED_MIN_BOND+' 이상(익숙함)이어야 해.';
  const wait=breedWait(state,rec);
  if (wait) return '부모가 충분히 쉬려면 '+adoptWaitText(wait)+' 더 필요해.';
  return '';
}
function rehomeState(state,id) {
  const block=familyBlock(state);
  if (block) return {ok:false,reason:block};
  if (!own(state,id)) return {ok:false,reason:'내가 돌보고 있는 동물만 분양할 수 있어.'};
  if (cats(state).breeding?.parents.includes(id)) return {ok:false,reason:'새끼를 기다리는 부모야. 먼저 계획을 취소하거나 새끼를 맞이해 줘.'};
  if ((cats(state).homes?.length || 0)>=MAX_HOMES) return {ok:false,reason:'분양 기록이 가득 찼어. 먼저 맡긴 동물을 다시 데려와 줘.'};
  return {ok:true};
}
function reclaimState(state,id) {
  const block=familyBlock(state);
  if (block) return {ok:false,reason:block};
  if (!homed(state,id)) return {ok:false,reason:'분양 기록에 없는 동물이야.'};
  const c=cats(state);
  if (c.owned.length+(c.breeding ? 1 : 0)>=MAX_OWNED) return {ok:false,reason:'둥지가 가득 찼어. 먼저 다른 가족에게 분양해 줘.'};
  return {ok:true};
}
function readRecipient(state,input) {
  if (!plain(input)) return null;
  const recipient={kind:input.kind,name:typeof input.name==='string' ? input.name.normalize('NFC').trim() : ''};
  if (input.place!==undefined) recipient.place=input.place;
  else if (typeof state.place==='string') recipient.place=state.place;
  if (!validRecipient(recipient) || recipient.name===state.player?.name?.normalize('NFC').trim()) return null;
  return recipient;
}
function familyReceipt(state,action,id,note,extra={}) {
  state.log.push({id:globalThis.crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:note,
    animalFamily:{action,id,...extra}});
  if (state.field) state.field.revision++;
  return {ok:true,id,note,...(extra.name ? {name:extra.name,petName:extra.name} : {}),
    ...(extra.recipient ? {recipient:extra.recipient,recipientName:extra.recipient.name} : {})};
}
export function rehomeAnimal(state,id,recipient) {
  const check=rehomeState(state,id);
  if (!check.ok) return check;
  const target=readRecipient(state,recipient);
  if (!target) return {ok:false,reason:'분양받을 다른 인물의 이름을 1~40자로 적어 줘.'};
  const c=cats(state), name=catDisplayName(state,id);
  if (c.active?.id===id) bank(state);
  const rec=own(state,id);
  const adoptedDate=state.clock ? backyardDateAt(state.clock).iso : undefined;
  const birth=petBirthInfo(state,rec);
  c.owned=c.owned.filter(row=>row.id!==id);
  c.homes=[...(c.homes || []),{...rec,recipient:target,at:nowMinutes(state),...(adoptedDate ? {adoptedDate} : {})}];
  delete c.watched[id];
  const dateBits=[adoptedDate ? `입양일 ${formatPetDate(adoptedDate)}` : '',birth ? `생일 ${birth.label}` : ''].filter(Boolean).join(' · ');
  return familyReceipt(state,'rehome',id,josa(name,'을','를')+' '+target.name+'에게 분양했다'+(dateBits ? `(${dateBits})` : '')+'. 원하면 다시 데려올 수 있다.',
    {name,recipient:target,...(adoptedDate ? {adoptedDate} : {}),...(birth ? {birthday:birth.label} : {})});
}
export function reclaimAnimal(state,id) {
  const check=reclaimState(state,id);
  if (!check.ok) return check;
  const c=cats(state), name=catDisplayName(state,id), {recipient,at,adoptedDate,...rec}=homed(state,id);
  c.homes=c.homes.filter(row=>row.id!==id);
  c.owned.push(rec);
  return familyReceipt(state,'reclaim',id,recipient.name+'에게 맡겼던 '+josa(name,'을','를')+' 다시 데려왔다. 이름과 정은 그대로 이어진다.',{name,recipient});
}
function startBreedingState(state) {
  const block=familyBlock(state);
  if (block) return {ok:false,reason:block};
  const c=cats(state);
  if (c.breeding) return {ok:false,reason:'이미 새끼 한 마리를 기다리고 있어.'};
  if (c.owned.length>=MAX_OWNED) return {ok:false,reason:'새 식구가 지낼 자리가 없어. 먼저 다른 가족에게 분양해 줘.'};
  return {ok:true};
}
function nextChild(state,left,right,start) {
  const parents=[left.id,right.id], lineage=[...new Set([...ancestors(left),...ancestors(right)])];
  if (lineage.length>MAX_LINEAGE) return null;
  const key=String(state.id)+'/birth/'+parents.join('/')+'/'+start;
  const occupied=new Set([...collection(state).map(rec=>rec.id),...lineage]);
  let id;
  for (let attempt=0;attempt<=MAX_OWNED+MAX_HOMES+MAX_LINEAGE;attempt++) {
    id='s'+hashSeed(key+'/id/'+attempt).toString(36).padStart(6,'0');
    if (!occupied.has(id)) break;
    id=null;
  }
  if (!id) return null;
  const entries=parents.map(parent=>animalEntry(state,parent)), species=entries[0].species;
  const pick=(part,values)=>values[strayIndex(key,part,values.length)];
  const parentSheets=new Set(entries.map(e=>e.sheet));
  const otherSheets=SPECIES[species].sheets.map(name=>species+'/'+name).filter(s=>!parentSheets.has(s));
  const inheritSheet=strayIndex(key,'sheet-inherit',2)===0 || !otherSheets.length;
  let sheet;
  if (inheritSheet) {
    sheet=pick('sheet',entries).sheet;
  } else {
    const parentTraits=entries.map(e=>sheetTraits(e.sheet));
    const parentBreeds=new Set(parentTraits.map(t=>t.breed).filter(Boolean));
    const parentColors=new Set(parentTraits.flatMap(t=>t.colors));
    const sameBreed=otherSheets.filter(s=>{const b=sheetTraits(s).breed;return b && parentBreeds.has(b);});
    const sameColor=otherSheets.filter(s=>sheetTraits(s).colors.some(c=>parentColors.has(c)));
    const pool=sameBreed.length && sameColor.length
      ? (strayIndex(key,'sheet-resemble',2)===0 ? sameBreed : sameColor)
      : (sameBreed.length ? sameBreed : sameColor.length ? sameColor : otherSheets);
    sheet=pick('sheet-random',pool);
  }
  return {id,points:0,fedDay:null,firsts:[],minutes:0,bornAt:start+ANIMAL_BIRTH_WAIT,parents,lineage,
    stray:{species,sheet,skill:pick('skill',entries).skill,food:pick('food',entries).food.id,
      name:pick('name',STRAY_NAMES[species]),temper:pick('temper',STRAY_TEMPERS)}};
}
export function startAnimalBreeding(state,leftId,rightId) {
  const check=startBreedingState(state);
  if (!check.ok) return check;
  const left=own(state,leftId), right=own(state,rightId);
  if (!left || !right || leftId===rightId) return {ok:false,reason:'함께 돌보는 서로 다른 부모 두 마리를 골라 줘.'};
  if (recordSpecies(left)!==recordSpecies(right)) return {ok:false,reason:'같은 종의 부모 두 마리를 골라 줘.'};
  for (const rec of [left,right]) {
    const reason=breedingCandidate(state,rec);
    if (reason) return {ok:false,reason};
  }
  if (relatedAnimals(left,right)) return {ok:false,reason:'혈연관계가 없는 부모 두 마리를 골라 줘.'};
  const start=nowMinutes(state), child=nextChild(state,left,right,start);
  if (!child) return {ok:false,reason:'이 부모 조합의 가족 기록을 더 늘릴 수 없어.'};
  left.bredAt=start;right.bredAt=start;
  cats(state).breeding={parents:[leftId,rightId],start,due:start+ANIMAL_BIRTH_WAIT,child};
  const names=[catDisplayName(state,leftId),catDisplayName(state,rightId)];
  return familyReceipt(state,'breeding',child.id,names.join(' · ')+'의 새끼 한 마리를 기다리기로 했다. 게임 시간 3일 뒤 직접 맞이할 수 있다.',
    {parents:[leftId,rightId],parentNames:names,due:start+ANIMAL_BIRTH_WAIT});
}
export function cancelAnimalBreeding(state) {
  const block=familyBlock(state);
  if (block) return {ok:false,reason:block};
  const c=cats(state), breeding=c.breeding;
  if (!breeding) return {ok:false,reason:'기다리고 있는 새끼가 없어.'};
  c.breeding=null;
  return familyReceipt(state,'cancel-breeding',breeding.child.id,'새끼를 기다리던 계획을 취소했다. 부모는 예정대로 충분히 쉰다.',{parents:[...breeding.parents]});
}
function claimBirthState(state) {
  const block=familyBlock(state);
  if (block) return {ok:false,reason:block};
  const b=cats(state).breeding;
  if (!b) return {ok:false,reason:'기다리고 있는 새끼가 없어.'};
  const wait=Math.max(0,b.due-nowMinutes(state));
  return wait ? {ok:false,reason:'새 식구를 맞이하려면 '+adoptWaitText(wait)+' 더 기다려 줘.'} : {ok:true};
}
export function claimAnimalBirth(state,recipient=null) {
  const check=claimBirthState(state);
  if (!check.ok) return check;
  const target=recipient===null ? null : readRecipient(state,recipient);
  if (recipient!==null && !target) return {ok:false,reason:'분양받을 다른 인물의 이름을 1~40자로 적어 줘.'};
  const c=cats(state), b=c.breeding;
  if (target && (c.homes?.length || 0)>=MAX_HOMES) return {ok:false,reason:'분양 기록이 가득 찼어. 먼저 맡긴 동물을 다시 데려와 줘.'};
  if (!target && c.owned.length>=MAX_OWNED) return {ok:false,reason:'새 식구가 지낼 자리가 없어. 먼저 다른 가족에게 분양해 줘.'};
  const child=structuredClone(b.child), name=child.stray.name;
  if (collected(state,child.id)) return {ok:false,reason:'이미 맞이한 동물이야.'};
  const bornDate=state.clock ? backyardDateAt(state.clock,child.bornAt).iso : undefined;
  const adoptedDate=target && state.clock ? backyardDateAt(state.clock).iso : undefined;
  if (bornDate) child.bornDate=bornDate;
  if (target) c.homes=[...(c.homes || []),{...child,recipient:target,at:nowMinutes(state),...(adoptedDate ? {adoptedDate} : {})}];
  else c.owned.push(child);
  c.breeding=null;
  const parents=[...child.parents], parentNames=parents.map(id=>catDisplayName(state,id));
  const birthNote=bornDate ? ` (생일 ${formatPetDate(bornDate)})` : '';
  const adoptNote=target && adoptedDate ? ` (입양일 ${formatPetDate(adoptedDate)})` : '';
  return familyReceipt(state,'birth',child.id,parentNames.join(' · ')+'의 새끼 '+josa(name,'을','를')+' 맞이했다'+birthNote+'.'+
    (target ? ' '+target.name+'에게 분양했으며'+adoptNote+', 원하면 다시 데려올 수 있다.' : ' 새 식구는 둥지에서 지낸다.'),
    {name,parents,parentNames,bornAt:child.bornAt,...(bornDate ? {bornDate} : {}),...(adoptedDate ? {adoptedDate} : {}),...(target ? {recipient:target} : {})});
}
export function animalFamilyView(state,{species}={}) {
  const c=cats(state), roster=catRoster(state).filter(row=>!species || row.species===species);
  const candidates=roster.filter(row=>row.owned).map(row=>{
    const rec=own(state,row.id), reason=breedingCandidate(state,rec);
    return {...row,adult:animalAdult(state,rec),eligible:!reason,reason,cooldownMinutes:breedWait(state,rec)};
  });
  const homes=roster.filter(row=>row.recipient).map(row=>({...row,reclaim:reclaimState(state,row.id)}));
  const b=c?.breeding;
  let breeding=null;
  if (b && (!species || recordSpecies(b.child)===species)) {
    const child=animalRosterRow(state,strayEntry(b.child.id,b.child.stray,'새 식구를 기다리는 중'),b.child);
    breeding={id:b.child.id,species:recordSpecies(b.child),parents:b.parents.map(id=>({id,name:catDisplayName(state,id)})),
      start:b.start,due:b.due,remainingMinutes:Math.max(0,b.due-nowMinutes(state)),child,
      canClaim:claimBirthState(state),canCancel:familyBlock(state) ? {ok:false,reason:familyBlock(state)} : {ok:true}};
  }
  return {homes,breeding,candidates,collectedCount:collection(state).filter(rec=>!species || recordSpecies(rec)===species).length,
    ownedCount:candidates.length,canStart:startBreedingState(state),ownedLimit:MAX_OWNED,homeLimit:MAX_HOMES};
}

// ------------------------------------------------------------------ 장소

function placeFloor(state) {
  const match=/^tower(\d+)$/u.exec(state.place || '');
  return match ? Number(match[1]) : null;
}
function insideRoom(state) {
  const floor=state.tower?.inRoom;
  if (!Number.isInteger(floor) || floor!==state.tower.activeFloor || state.place!=='tower'+floor) return null;
  return state.tower.specialRooms?.find(r=>r.floor===floor) || null;
}
function atHomeCity(state) {
  const id=state?.home?.city ?? state?.player?.homeCity ?? null;
  return Boolean(typeof id==='string' && HOME_CITY_SET.has(id) && id===state?.place);
}
export function atBackyard(state) {
  return state?.place==='tower0' || atHomeCity(state);
}
// 둥지는 0층, 내 집(거처) 뒤뜰, 그리고 연 임시 거점에 있다.
function atNest(state) {
  if (atBackyard(state)) return true;
  const room=insideRoom(state);
  return room?.type==='outpost' && Boolean(room.opened);
}
// 바깥 도시·0층·조우를 마친 층·곁방은 안전한 곳이다.
function safeSpot(state) {
  const floor=placeFloor(state);
  if (floor===null || floor===0) return true;
  if (insideRoom(state)) return true;
  return Boolean(state.tower?.clearedFloors?.includes(floor));
}

// 데려오지 않은 고양이는 늘 제자리에 있지 않다. 게임 하루를 6시간씩 네 때로 나누고,
// 고양이마다 때마다 정해진 확률로만 모습을 보인다(슬롯·고양이·때로 정해지므로 되돌려도 같다).
export const VISIT_SLOT = 6*60;
export const VISIT_CHANCE = Object.freeze({starter:30,town:20,zone:35});
export function catVisiting(state,id,minutes=nowMinutes(state)) {
  const entry=catById.get(id);
  if (!entry) return false;
  const slot=Math.floor(minutes/VISIT_SLOT);
  return hashSeed(String(state?.id ?? '')+'/visit/'+id+'/'+slot)%100<VISIT_CHANCE[entry.home.kind];
}

// 떠돌이. 안전한 곳에 때(6시간)마다 정해진 확률로 한 마리가 나타난다. 이름·생김새·재주는 그때 정해지고,
// 데려오지 않으면 때가 바뀔 때 떠난다. 종은 반반, 외형은 그림자 털까지 전체 목록에서 균등하게 뽑는다.
export const STRAY_CHANCE = Object.freeze({town:30,floor:10});
function strayKind(state) {
  if (insideRoom(state)) return null;
  const floor=placeFloor(state);
  if (floor===null || floor===0) return 'town';
  const info=floorInfo.get(floor);
  return state.tower?.clearedFloors?.includes(floor) && !info?.isZoneBoss ? 'floor' : null;
}
function strayLabel(state) {
  const floor=placeFloor(state);
  return floor ? floor+'층에 잠시 들른 떠돌이' : '지나가던 떠돌이';
}

// 같은 만남은 다시 그려도 유지하되, 속성마다 비트를 섞어 독립적으로 뽑는다.
// FNV의 하위 비트를 그대로 나머지 연산하면 종과 외형·이름 등의 홀짝이 묶인다.
function strayIndex(key, part, count) {
  const ceiling=0x100000000-(0x100000000%count);
  for (let attempt=0;;attempt++) {
    let value=hashSeed(key+'/traits-v2/'+part+'/'+attempt);
    value=Math.imul(value^(value>>>16),0x85ebca6b);
    value=Math.imul(value^(value>>>13),0xc2b2ae35);
    value=(value^(value>>>16))>>>0;
    // 나누어떨어지지 않는 끝 구간은 다시 뽑아 목록 앞쪽의 확률이 높아지는 것도 막는다.
    if (value<ceiling) return value%count;
  }
}

export function strayHere(state,minutes=nowMinutes(state)) {
  const c=cats(state);
  if (!c || !c.owned.length && !c.homes?.length || !nestOpen(state)) return null;
  const kind=strayKind(state);
  if (!kind) return null;
  const key=String(state.id ?? '')+'/stray/'+state.place+'/'+Math.floor(minutes/VISIT_SLOT);
  const roll=part=>hashSeed(key+'/'+part);
  if (roll('here')%100>=STRAY_CHANCE[kind]) return null;
  const id='s'+roll('id').toString(36).padStart(6,'0');
  if (collected(state,id)) return null;
  const pick=(part,values)=>values[strayIndex(key,part,values.length)];
  const species=pick('species',['cat','dog']);
  const sheets=SPECIES[species].sheets;
  const names=STRAY_NAMES[species];
  return strayEntry(id,{species,sheet:species+'/'+pick('sheet',sheets),name:pick('name',names),
    skill:pick('skill',STRAY_SKILL_POOL),temper:pick('temper',STRAY_TEMPERS),
    food:pick('food',STRAY_FOODS).id},strayLabel(state));
}

const ownsSpecies = (state,species)=>collection(state).some(rec=>recordSpecies(rec)===species);

// 지금 이 장소에서 만날 수 있는, 아직 데려오지 않은 동물. 이름 있는 동물 다음에 떠돌이.
export function catsHere(state) {
  const c=cats(state);
  if (!c || !c.owned.length && !c.homes?.length || !nestOpen(state) || insideRoom(state)) return [];
  const floor=placeFloor(state);
  const named=ANIMALS.filter(entry=>{
    if (collected(state,entry.id) || !catVisiting(state,entry.id)) return false;
    // 첫 강아지(첫 고양이)를 고르기 전에는 0층 개집(바구니)의 세 마리를 따로 보여 준다.
    if (entry.home.kind==='starter') return state.place==='tower0' && ownsSpecies(state,entry.species);
    if (entry.home.kind==='town') return state.place===entry.home.place;
    const boss=zoneBossFloor(entry.home.zone);
    return floor===c.signs[entry.id] && state.tower.clearedFloors.includes(boss);
  });
  const stray=strayHere(state);
  return stray ? [...named,stray] : named;
}

// 이 슬롯에서 데려올 수 있게 된 곳. 명부와 둥지 화면이 쓴다.
export function catWhereabouts(state,id) {
  const entry=animalEntry(state,id), c=cats(state);
  if (!entry) return '';
  const home=homed(state,id);
  if (home) return home.recipient.name+'의 집에서 지내는 중 · 다시 데려오기 가능';
  if (entry.home.kind==='stray') return entry.home.label;
  if (entry.home.kind!=='zone') return entry.home.label+' · 이따금 들른다';
  const boss=zoneBossFloor(entry.home.zone);
  if (!c || !state.tower.clearedFloors.includes(boss)) return entry.home.label+' · 구역 보스를 격퇴하면 흔적이 생긴다';
  return entry.home.label+' · '+c.signs[id]+'층에 이따금 흔적이 남는다';
}

// ------------------------------------------------------------------ 행동

const signLine = entry=>{
  const who=entry.coat+' '+speciesWord(entry);
  if (entry.species==='dog') return {
    starter:'개집 앞에서 '+who+'가 꼬리를 흔들며 이쪽을 본다.',
    town:entry.home.label+' 한쪽에서 '+who+' 한 마리가 혀를 내밀고 이쪽을 본다.',
    zone:'바닥에 큼직한 발자국이 이어지고, 어디선가 '+who+'의 짖는 소리가 들린다.',
    stray:'어디선가 '+who+' 한 마리가 나타나 코를 킁킁거린다. 목줄은 없다.',
  }[entry.home.kind];
  return {
    starter:'둥지 바구니 가장자리에서 '+who+'가 고개만 내밀고 있다.',
    town:entry.home.label+' 한쪽에서 '+who+' 한 마리가 꼬리를 말고 이쪽을 본다.',
    zone:'바닥에 작은 발자국이 이어지고, 바위 틈에 '+entry.coat+' 털이 몇 가닥 걸려 있다.',
    stray:'담장 위에 '+who+' 한 마리가 앉아 이쪽을 내려다본다. 처음 보는 얼굴이다.',
  }[entry.home.kind];
};

function act(state,verb,spec) {
  const {minutes=5,apply,adoptEvent,...rest}=spec;
  const entry={
    id:state.place+'-cat-'+verb,people:[],
    invitation:spec.invitation || spec.prose || spec.receipt,
    prose:spec.prose || spec.receipt,
    scheduleWaitMinutes:minutes,
    ...(adoptEvent ? {resultEvent:adoptEvent} : {fieldUtility:true}),
    catAction:verb,
    ...rest,
  };
  if (combatEngaged(state)) entry.blocked='교전 중에는 동물을 돌볼 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  if (apply) entry.applyField=s=>{
    const note=apply(s);
    if (typeof note==='string' && note) {
      if (entry.prose===entry.receipt) entry.prose+=' '+note+'.';
      entry.receipt+=' · '+note;
    }
  };
  return entry;
}

// 바구니 세 마리가 처음 보이는 모습. 자리마다 몸짓은 정해져 있고 이름은 슬롯마다 다르다.
const STARTER_POSES = Object.freeze({
  dog:['는 공을 물고 있고','는 배를 깔고 누웠고','는 문 쪽을 지키고 앉았다'],
  cat:['는 볼에 뭔가를 넣고 있고','는 귀를 세웠고','는 벌써 졸고 있다'],
});
function starterInvitation(state,species) {
  const ids=species==='dog' ? STARTER_DOGS : STARTER_CATS;
  const poses=STARTER_POSES[species].map((pose,index)=>{
    return josa(animalEntry(state,ids[index]).name,'은','는')+pose.slice(1);
  }).join(', ');
  return species==='dog'
    ? '길드 마구간 옆 개집에 떠돌던 강아지 셋이 모여 있다. '+poses+'.'
    : '길드 옆 둥지 바구니에 녹종의 숲에서 따라온 고양이 셋이 웅크리고 있다. '+poses+'.';
}
function starterActions(state,species) {
  const dog=species==='dog';
  const invitation=starterInvitation(state,species);
  return (dog ? STARTER_DOGS : STARTER_CATS).filter(id=>!collected(state,id)).map(id=>{
    const entry=animalEntry(state,id), family=CAT_FAMILIES[entry.family].label, kind=entry.coat+' '+speciesWord(entry);
    return act(state,'adopt-'+id,{minutes:15,adoptEvent:'cat-adopt-'+id,
      label:(dog ? '개집에서 꼬리치는 ' : '숲에서 따라온 ')+josa(entry.name,'을','를')+' 데려간다 (15분 · '+kind+' · '+family+')',
      aliases:[josa(entry.name,'을','를')+' 데려간다'],
      invitation,
      prose:dog ? '개집 앞에 쪼그려 앉자 '+josa(entry.name,'이','가')+' 먼저 달려와 손바닥을 핥는다. 남은 두 마리는 개집 앞에서 꼬리만 흔든다.'
        : '바구니 앞에 쪼그려 앉자 '+josa(entry.name,'이','가')+' 먼저 다가와 발등에 이마를 문지른다. 남은 두 마리는 바구니에 남아 꼬리만 흔든다.',
      receipt:(dog ? '강아지 개집 · ' : '고양이 둥지 · ')+entry.name+'('+kind+' · '+family+')를 데려가기로 했다. 재주 · '+entry.talent,
      ...(adoptBlock(state,species) ? {blocked:adoptBlock(state,species)} : {}),
      apply:s=>{adopt(s,entry);}});
  });
}

function recruitActions(state) {
  const out=[];
  const companions=travellingParty(state);
  for (const entry of catsHere(state)) {
    const watched=cats(state).watched[entry.id] || {count:0};
    const word=speciesWord(entry), dog=entry.species==='dog';
    const adoptText='둥지 명부에 '+entry.name+'('+entry.coat+' '+word+' · '+CAT_FAMILIES[entry.family].label+')이 올랐다. 재주 · '+entry.talent;
    const join=s=>{adopt(s,entry);return cats(s).active?.id===entry.id ? '지금부터 함께 다닌다' : '0층 둥지에서 지낸다';};
    const step=(s,label)=>{
      const c=cats(s), w=c.watched[entry.id] || {count:0};
      if (w.count+1>=WATCH_GOAL) return join(s);
      // 다른 떠돌이를 지켜본 기록은 그 떠돌이가 떠나면 쓸모없다.
      for (const key of Object.keys(c.watched)) if (STRAY_ID.test(key) && key!==entry.id) delete c.watched[key];
      c.watched[entry.id]={...w,count:w.count+1,...(label ? {allyDay:today(s)} : {})};
      return '지켜보기 '+(w.count+1)+'/'+WATCH_GOAL;
    };
    const last=watched.count+1>=WATCH_GOAL;
    const settling=adoptBlock(state,entry.species);
    out.push(act(state,'treat-'+entry.id,{minutes:15,adoptEvent:'cat-adopt-'+entry.id,
      label:entry.name+'에게 '+josa(entry.food.name,'을','를')+' 내민다 (15분 · 좋아하는 먹이)',
      invitation:signLine(entry)+' 좋아하는 먹이는 '+entry.food.name+'인 것 같다.',
      prose:dog ? entry.food.name+' 냄새에 '+josa(entry.name,'이','가')+' 꼬리를 마구 흔든다. 한 입에 받아 먹더니 등반자의 발치에 털썩 앉아 올려다본다.'
        : entry.food.name+' 냄새에 '+josa(entry.name,'이','가')+' 수염을 앞으로 세운다. 한 입 받아 먹더니 손등에 코를 대고는 등반자의 발치로 와서 앉는다.',
      receipt:adoptText,
      ...(settling ? {blocked:settling} : owns(state,entry.food.id) ? {} : {blocked:'좋아하는 먹이('+entry.food.name+')가 가방에 없어.'}),
      apply:s=>{s.items[entry.food.id]--;return join(s);}}));
    out.push(act(state,'watch-'+entry.id,{minutes:15,...(last ? {adoptEvent:'cat-adopt-'+entry.id} : {}),
      label:josa(entry.name,'을','를')+' 멀찍이 지켜본다 (15분 · '+watched.count+'/'+WATCH_GOAL+')',
      invitation:signLine(entry),
      prose:last ? '멀찍이 앉아 기다린 지 한참, '+josa(entry.name,'이','가')+(dog ? ' 스스로 다가와 무릎에 턱을 올린다.' : ' 스스로 다가와 다리에 몸을 비빈다.')
        : '거리를 두고 앉아 눈을 마주치지 않는다. '+josa(entry.name,'이','가')+' 귀를 이쪽으로 돌리고 조금 더 가까운 자리로 옮겨 앉는다.',
      receipt:last ? adoptText : entry.name+'를 멀찍이 지켜봤다.',
      ...(last && settling ? {blocked:settling} : {}),
      apply:s=>step(s)}));
    if (companions.length) {
      const helper=companions[0];
      out.push(act(state,'ally-'+entry.id,{minutes:15,...(last ? {adoptEvent:'cat-adopt-'+entry.id} : {}),people:[helper],
        label:helper+'에게 '+entry.name+' 달래기를 맡긴다 (15분 · 지켜보기 +1)',
        invitation:signLine(entry),
        prose:josa(helper,'이','가')+' 쪼그려 앉아 손등을 내민다. '+josa(entry.name,'은','는')+' 냄새를 한참 맡고서야 꼬리를 세운다.',
        receipt:last ? adoptText : helper+'가 '+entry.name+'를 달랬다.',
        ...(last && settling ? {blocked:settling} : watched.allyDay===today(state) ? {blocked:'오늘은 이미 동료가 달래 봤어. 내일 다시 맡길 수 있어.'} : {}),
        apply:s=>step(s,'ally')}));
    }
  }
  return out;
}

function nestActions(state) {
  const c=cats(state);
  if (!c?.owned.length || !atNest(state)) return [];
  const out=[];
  for (const rec of c.owned) {
    if (c.active?.id===rec.id) continue;
    const name=catDisplayName(state,rec.id);
    out.push(act(state,'take-'+rec.id,{
      label:josa(name,'을','를')+' 데려간다 (5분)',
      receipt:'둥지 · '+josa(name,'과','와')+' 함께 다니기로 했다.'+(c.active ? ' '+josa(catDisplayName(state,c.active.id),'은','는')+' 둥지에서 쉰다.' : ''),
      prose:josa(name,'이','가')+' 둥지에서 기지개를 켜고 나와 발치에 붙는다.',
      apply:s=>{setActive(s,rec.id);}}));
  }
  if (c.active) {
    const name=catDisplayName(state,c.active.id);
    out.push(act(state,'leave',{
      label:josa(name,'을','를')+' 둥지에 맡긴다 (5분)',
      receipt:'둥지 · '+josa(name,'이','가')+' 둥지에서 쉰다. 데려간 동물이 없는 동안은 재주와 정이 쌓이지 않는다.',
      prose:animalEntry(state,c.active.id)?.species==='dog' ? josa(name,'이','가')+' 개집으로 들어가 앞발에 턱을 괸다.' : josa(name,'이','가')+' 둥지 바구니로 들어가 몸을 둥글게 만다.',
      apply:s=>{bank(s);}}));
  }
  if (atBackyard(state)) {
    // 간식은 다섯 개씩 산다. 턴과 게임 시간을 쓰지 않고 장면도 만들지 않는다(performInstantCatAction).
    for (const [verb,snack] of [['buy',DRIED_ANCHOVY],['buy-jerky',DRIED_JERKY]]) {
      const cost=snack.price*SNACK_BUNDLE;
      out.push(act(state,verb,{minutes:0,
        label:'둥지 관리인에게 '+snack.name+' '+SNACK_BUNDLE+'개를 산다 (동화 '+cost+'닢 · 턴 없음)',
        receipt:'둥지 · '+snack.name+' '+SNACK_BUNDLE+'개를 샀다.',
        ...((state.field?.coins ?? 0)<cost ? {blocked:'동화 '+cost+'닢이 필요해.'}
          : !Number.isSafeInteger((state.items?.[snack.id] || 0)+SNACK_BUNDLE) ? {blocked:'가방 보유 수량이 한도에 도달했어.'} : {}),
        apply:s=>{s.field.coins-=cost;s.items[snack.id]=(s.items[snack.id] || 0)+SNACK_BUNDLE;}}));
    }
  }
  return out;
}

function playAction(state,cat,verb,label,minutes,pick,receiptOf) {
  const people=pick(state);
  const ok=safeSpot(state);
  const left=talentLeft(state,cat.id);
  return act(state,verb,{minutes,people,
    // 같은 날 같은 고양이의 놀이는 한 번의 현장 사건이다.
    resultEvent:'cat-'+verb+'-'+cat.id+'-'+today(state),
    // 같이 놀기 · 쉬기 · 달래기는 턴과 게임 시간을 쓰지 않는다(performInstantCatAction).
    label:label+' ('+catTalentStatus(state,cat.id)+' · 턴 없음)',
    receipt:receiptOf(people),
    prose:receiptOf(people),
    ...(!ok ? {blocked:'안전한 곳에서만 할 수 있어. 조우를 마친 층이나 도시, 곁방에서 해 줘.'}
      : left===0 ? {blocked:'오늘은 재주를 다 썼어. 내일 다시 할 수 있어.'}
        : !people.length ? {blocked:verb==='soothe' ? '사이가 틀어진 동행 동료가 없어.' : '함께 놀 동행 동료가 없어.'} : {}),
    apply:s=>{spend(s,cat.id);}});
}

function talentActions(state,cat) {
  const out=[];
  const left=talentLeft(state,cat.id);
  const spent=left===0 ? {blocked:'오늘은 재주를 다 썼어. 내일 다시 할 수 있어.'} : {};
  const name=cat.name;
  const companions=()=>travellingParty(state);
  if (cat.skill==='coal') out.push(playAction(state,cat,'play',josa(name,'과','와')+' 같이 논다',15,
    ()=>companions().slice(0,1),people=>josa(name,'이','가')+' '+people[0]+'의 신발 끈을 물고 늘어진다. 한참 끈 당기기를 하다 둘이 같이 웃음을 터뜨렸다.'));
  if (cat.skill==='cream') out.push(playAction(state,cat,'rest',josa(name,'과','와')+' 다 같이 쉰다',30,
    ()=>companions(),people=>josa(name,'이','가')+' '+people.join('·')+'의 무릎을 차례로 옮겨 다니며 골골거린다. 다 같이 한숨 돌렸다.'));
  if (cat.skill==='cotton') out.push(playAction(state,cat,'soothe',name+'에게 달래기를 맡긴다',15,
    s=>{const scores=characterAffinities(s);return companions().filter(n=>(scores.get(n)?.score ?? 0)<0).slice(0,1);},
    people=>josa(name,'이','가')+' '+people[0]+'의 무릎에 올라앉아 떠나지 않는다. 굳어 있던 어깨가 조금 풀렸다.'));
  const floor=placeFloor(state);
  if (cat.skill==='ink' && floor>0 && floor<200 && !insideRoom(state)) {
    const next=floorInfo.get(floor+1);
    const hidden=next.floor>100 && !state.tower.gate100Opened;
    out.push(act(state,'scout',{
      label:josa(name,'이','가')+' 다음 층 냄새를 맡는다 (5분 · '+catTalentStatus(state,cat.id)+')',
      receipt:hidden ? josa(name,'이','가')+' 계단 위를 한참 올려다보다 돌아왔다. 100층 성문 너머의 냄새는 맡지 못했다.'
        : josa(name,'이','가')+' 계단 위 냄새를 맡고 왔다 · '+next.floor+'층 '+next.environment,
      ...spent,apply:s=>{spend(s,cat.id);}}));
  }
  if (cat.skill==='sumi') {
    const top=Math.max(0,...state.tower.clearedFloors);
    const material=zoneMaterials.get(floorInfo.get(top)?.zoneId)?.[0];
    out.push(act(state,'fetch',{
      label:josa(name,'이','가')+' 물어 온 것을 본다 (5분 · '+catTalentStatus(state,cat.id)+')',
      receipt:material ? josa(name,'이','가')+' 지나온 길에서 '+josa(material.name,'을','를')+' 물어 왔다.' : name+'가 빈 입으로 돌아왔다.',
      ...(material ? {rewards:[{id:material.id,name:material.name}]} : {}),
      ...(!safeSpot(state) ? {blocked:'안전한 곳에서 쉴 때만 물어 와.'} : !material ? {blocked:'아직 지나온 구역의 재료가 없어.'} : spent),
      apply:s=>{spend(s,cat.id);}}));
  }
  const room=insideRoom(state);
  const chest=room?.type==='chest' && room.chest.status==='closed' ? room.chest : null;
  if (cat.skill==='pumpkin' && chest && chest.seen<2) {
    const sign=CHEST_SIGNS.find(entry=>entry.id===chest.signs[2+chest.seen])?.text || '';
    out.push(act(state,'look',{minutes:1,
      label:josa(name,'이','가')+' 상자 둘레를 돈다 (1분 · '+catTalentStatus(state,cat.id)+')',
      receipt:josa(name,'이','가')+' 상자 둘레를 한 바퀴 돌고 앞발로 한 곳을 긁는다. '+sign,
      ...spent,apply:s=>{spend(s,cat.id);insideRoom(s).chest.seen++;}}));
  }
  if (cat.skill==='oldstar' && chest && !chest.known) {
    out.push(act(state,'study',{minutes:15,
      label:josa(name,'과','와')+' 상자를 정밀 조사한다 (15분 · '+catTalentStatus(state,cat.id)+')',
      receipt:josa(name,'이','가')+' 상자 옆에 앉아 꼬리로 경첩을 두드린다. 정밀 조사 · 이 상자는 '+CHEST_OUTCOME_LABEL[chest.outcome]+'다.',
      ...spent,apply:s=>{spend(s,cat.id);insideRoom(s).chest.known=true;}}));
  }
  return out;
}

// 턴을 쓰지 않는 동물 행동: 간식 사기와 같이 놀기 · 쉬기 · 달래기. 장면을 넘기지 않고 기록 한 줄만 남긴다.
// 동료 호감은 일지의 사건 줄(cityEvent · people)로 세므로 그 줄은 그대로 남긴다.
export const SNACK_BUNDLE = 5;
export const SNACK_BUNDLES = Object.freeze([5,10,30]);
// v2.5: 간식은 5개 단위로 30개까지 수량 결합(단계 버튼)으로 산다. SNACK_BUNDLES는 자주 쓰는 값(프리셋)이다.
export const SNACK_BUY_STEP = 5;
export const SNACK_BUY_MAX = 30;
export const isSnackBuyCount = qty=>Number.isInteger(qty) && qty>=SNACK_BUY_STEP && qty<=SNACK_BUY_MAX && qty%SNACK_BUY_STEP===0;
const INSTANT_CAT_VERBS = new Set(['buy','buy-jerky','play','rest','soothe']);
export const isInstantCatAction = id=>INSTANT_CAT_VERBS.has(/-cat-([a-z-]+)$/u.exec(String(id || ''))?.[1]);
export function performInstantCatAction(state,id,count=null) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  const entry=catActions(state).find(row=>row.id===id && INSTANT_CAT_VERBS.has(row.catAction));
  if (!entry) throw Error('지금은 할 수 없는 일이야.');
  const participants=[...travellingParty(state)];
  if (entry.catAction==='buy' || entry.catAction==='buy-jerky') {
    if (combatEngaged(state)) throw Error(entry.blocked || '교전 중에는 동물을 돌볼 수 없어. 먼저 전투를 마치거나 철수해 줘.');
    const qty=count===null || count===undefined ? SNACK_BUNDLE : Number(count);
    if (!isSnackBuyCount(qty)) throw Error('간식은 '+SNACK_BUY_STEP+'개 단위로 '+SNACK_BUY_MAX+'개까지 살 수 있어.');
    const snack=entry.catAction==='buy-jerky' ? DRIED_JERKY : DRIED_ANCHOVY;
    const cost=snack.price*qty;
    if ((state.field?.coins ?? 0)<cost) throw Error('동화 '+cost+'닢이 필요해.');
    if (!Number.isSafeInteger((state.items?.[snack.id] || 0)+qty)) throw Error('가방 보유 수량이 한도에 도달했어.');
    state.field.coins-=cost;
    if (!state.items) state.items={};
    state.items[snack.id]=(state.items[snack.id] || 0)+qty;
    const receipt='둥지 · '+snack.name+' '+qty+'개를 샀다.';
    state.field.revision++;
    state.log.push({place:state.place,turn:state.turn,id:crypto.randomUUID(),role:'system',text:receipt,
      cityEvent:entry.resultEvent || entry.id,people:entry.people || [],npcParticipants:participants,fieldUtility:true});
    return receipt;
  }
  if (entry.blocked) throw Error(entry.blocked);
  entry.applyField?.(state);
  state.field.revision++;
  state.log.push({place:state.place,turn:state.turn,id:crypto.randomUUID(),role:'system',text:entry.receipt,
    cityEvent:entry.resultEvent || entry.id,people:entry.people || [],npcParticipants:participants,fieldUtility:true});
  return entry.receipt;
}

// 원정 행동과 동네 활동에 함께 뜨는 고양이 행동.
export function catActions(state) {
  const c=cats(state);
  if (!c || !nestOpen(state) || state.pendingReply) return [];
  const out=[];
  if (atBackyard(state)) for (const species of Object.keys(SPECIES)) if (!ownsSpecies(state,species)) out.push(...starterActions(state,species));
  out.push(...recruitActions(state),...nestActions(state));
  const cat=activeCat(state);
  if (cat) out.push(...talentActions(state,cat));
  return out;
}

// ------------------------------------------------------------------ 뒤뜰 일과 둥지 돌보기
// 함께 나가지 않은 동물(고양이·강아지·떠돌이 모두)은 계열마다 정이 가장 높은 한 마리가 뒤뜰 일을 맡는다.
export const DUTY_TEXT = Object.freeze({
  fetch:'하루 한 번, 텃밭에 심어 본 씨앗 하나를 물어 온다',
  hunter:'해충을 쫓는다 · 거둘 때 칸마다 1/4 확률로 작물 1개 더',
  lap:'작물 곁에서 볕을 쬔다 · 제철 기간 6시간 늘어남',
  lead:'밭을 순찰한다 · 물을 줄 때 성장이 3시간 더 앞당겨짐',
  curious:'연구실 책상에 올라앉는다 · 연구실이 열리면 연구가 6시간 빨라진다',
  charm:'0층·내 집 뒤뜰에서 하루 한 번 동행 동물과 놀아 준다 · 동행 동물 정 +1',
  herder:'큰 축사 양몰이 · 소·양·염소 생산 4시간 단축, 양털 복구 빨라짐',
  brooder:'작은 우리 보모 · 닭·오리·토끼 추가 수확 +15%, 공룡/용 알 부화 6시간 단축',
  forager:'방목장 탐색 · 돼지 트러플·희귀 버섯·변이 씨앗 발견률 +20%',
  artisan:'가공 설비 조수 · 마요네즈·옷감·치즈 가공 시 1/4 확률로 1개 더',
  outrider:'마구간 관리 · 말 컨디션 유지로 바깥 도시 이동 시간 5% 추가 단축',
  watch:'목장 울타리 경비 · 목장 전체 먹이 가속 +2시간, 깃털·토끼풀 발견 보조',
});

export function catDuties(state) {
  const c=cats(state);
  const out={};
  for (const family of Object.keys(CAT_FAMILIES)) out[family]=null;
  if (!c) return out;
  for (const rec of c.owned) {
    const entry=animalEntry(state,rec.id);
    if (!entry || c.active?.id===entry.id) continue;
    const bond=catBond(state,entry.id), best=out[entry.family];
    if (!best || bond>best.bond) out[entry.family]={id:entry.id,name:catDisplayName(state,entry.id),sheet:entry.sheet,species:entry.species,bond,family:entry.family};
  }
  return out;
}

// 데려온 동물에게 먹이를 준다. 동행 동물은 어디서나, 둥지 동물은 0층이나 내 집(거처) 뒤뜰에서 창 버튼으로 주며 턴을 쓰지 않는다.
export function nestFeedState(state,id) {
  const rec=own(state,id), entry=animalEntry(state,id);
  if (!rec) return {ok:false,reason:'데려온 동물에게만 먹이를 줄 수 있어.'};
  if (state.pendingReply) return {ok:false,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  const isActive=cats(state)?.active?.id===id;
  if (!isActive && !atBackyard(state)) return {ok:false,reason:'둥지 동물은 0층이나 내 집(거처)에 있을 때 먹이를 줄 수 있어.'};
  if (rec.fedDay===today(state)) return {ok:false,reason:'오늘은 이미 먹었어. 내일 다시 줄 수 있어.'};
  const food=pickFood(state,entry);
  if (!food) return {ok:false,reason:snackOf(entry).name+'이나 좋아하는 먹이('+entry.food.name+')가 필요해. 0층·내 집 둥지에서 '+josa(snackOf(entry).name,'을','를')+' 판다.'};
  return {ok:true,food,gain:foodBondGain(entry,food)};
}
export function feedNestCat(state,id) {
  const check=nestFeedState(state,id);
  if (!check.ok) return check;
  state.items[check.food.id]--;
  const rec=own(state,id), entry=animalEntry(state,id);
  rec.fedDay=today(state);
  const special=check.food.id===TREAT.id || check.food.id===entry?.food?.id;
  if (special) rec.happyUntil=Math.max(rec.happyUntil || 0,nowMinutes(state)+PET_HAPPY_MINUTES);
  const name=catDisplayName(state,id);
  return {ok:true,happy:special,note:josa(name,'이','가')+' '+josa(check.food.name,'을','를')+' 먹었다 · '+addBond(state,id,check.food)+(special ? ' · 기분 최고(24시간)' : '')};
}

// 직접 돌보기(쓰다듬기 · 빗질 · 종별 장난감 놀이). 하루 1회 · 턴과 게임 시간을 쓰지 않는다.
// 동행 동물은 안전한 곳 어디서나, 둥지 동물은 0층이나 내 집 뒤뜰에서 돌본다.
const CARE_FIELD = Object.freeze({pet:'petDay',groom:'groomDay',play:'playDay'});
export function petHappyMinutes(state,id) {
  const rec=collected(state,id);
  if (!rec || !whole(rec.happyUntil)) return 0;
  return Math.max(0,rec.happyUntil-nowMinutes(state));
}
export const petHappy = (state,id)=>petHappyMinutes(state,id)>0;

export function petCareActionState(state,id,kind) {
  if (!Object.hasOwn(CARE_FIELD,kind)) return {ok:false,reason:'알 수 없는 돌보기 행동이야.'};
  const rec=own(state,id), entry=animalEntry(state,id);
  if (!rec || !entry) return {ok:false,reason:'데려온 동물만 돌볼 수 있어.'};
  if (state.pendingReply) return {ok:false,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  if (combatEngaged(state)) return {ok:false,reason:'교전 중에는 돌볼 수 없어. 먼저 전투를 마치거나 철수해 줘.'};
  const isActive=cats(state)?.active?.id===id;
  if (!isActive && !atBackyard(state)) return {ok:false,reason:'둥지 동물은 0층이나 내 집(거처)에 있을 때 돌볼 수 있어.'};
  const day=today(state);
  if (rec[CARE_FIELD[kind]]===day) {
    const done={pet:'오늘은 이미 쓰다듬어 줬어.',groom:'오늘은 이미 빗질을 마쳤어.',play:'오늘은 이미 실컷 놀아 줬어.'};
    return {ok:false,done:true,reason:done[kind]};
  }
  const pace=temperBondPace(entry.temper);
  const cozy=petRoomCozy(state,entry.species);
  const gain=kind==='pet' ? pace.play : kind==='play' ? 1+(cozy.playBonus || 0) : 1;
  return {ok:true,done:false,gain,grantsHappy:kind==='groom' || kind==='play'};
}

export function performPetCare(state,id,kind) {
  const check=petCareActionState(state,id,kind);
  if (!check.ok) return check;
  const rec=own(state,id), entry=animalEntry(state,id), name=catDisplayName(state,id), dog=entry.species==='dog';
  rec[CARE_FIELD[kind]]=today(state);
  const before=catBond(state,id);
  let bondNote='정은 이미 단짝이다';
  if (before<BOND_MAX) {
    const added=Math.min(check.gain,BOND_MAX-before);
    rec.points+=added;
    bondNote='정 +'+added+' ('+catBond(state,id)+'/'+BOND_MAX+')';
  }
  if (check.grantsHappy) rec.happyUntil=Math.max(rec.happyUntil || 0,nowMinutes(state)+PET_HAPPY_MINUTES);
  const verb=kind==='pet'
    ? (dog ? josa(name,'을','를')+' 부드럽게 쓰다듬었다. 꼬리가 신나게 흔들린다' : josa(name,'을','를')+' 살살 쓰다듬었다. 낮은 골골 소리가 울린다')
    : kind==='groom'
      ? (dog ? name+'의 털을 빗기고 발을 깨끗이 닦아 줬다' : name+'의 털을 곱게 빗어 줬다')
      : (dog ? josa(name,'과','와')+' 공 던지기 · 노즈워크 놀이를 했다' : josa(name,'과','와')+' 낚싯대를 흔들며 신나게 놀았다');
  return {ok:true,kind,gain:check.gain,happy:check.grantsHappy,note:verb+' · '+bondNote+(check.grantsHappy ? ' · 기분 최고(24시간)' : '')};
}

// 전체 털색/품종 수집 현황과 부모-자식 가계도 요약(명부 · 도감 확장).
export function petCodexSummary(state,species='cat') {
  const sp=species==='dog' ? 'dog' : 'cat';
  const totalSheets=SPECIES[sp].sheets.length;
  const collectedRows=collection(state).filter(rec=>recordSpecies(rec)===sp);
  const seenSheets=new Set();
  const families=[];
  for (const rec of collectedRows) {
    const entry=animalEntry(state,rec.id);
    if (entry?.sheet) seenSheets.add(entry.sheet);
    if (rec.parents?.length===2) {
      const birth=petBirthInfo(state,rec);
      const home=homed(state,rec.id);
      const adopted=home ? petAdoptedInfo(state,home) : null;
      families.push({
        id:rec.id,
        name:catDisplayName(state,rec.id),
        sheet:entry?.sheet || '',
        coat:entry?.coat || '',
        parents:rec.parents.map(pid=>catDisplayName(state,pid) || animalEntry(state,pid)?.name || '이름 미상'),
        rehomed:Boolean(home),
        bornDate:birth?.iso ?? null,
        birthdayLabel:birth?.label ?? '',
        adoptedDate:adopted?.iso ?? null,
        adoptedDateLabel:adopted?.label ?? '',
      });
    }
  }
  const ownedRows=(cats(state)?.owned || []).filter(rec=>recordSpecies(rec)===sp);
  const happyCount=ownedRows.filter(rec=>petHappy(state,rec.id)).length;
  return {species:sp,seenSheets:seenSheets.size,totalSheets,collectedCount:collectedRows.length,ownedCount:ownedRows.length,happyCount,families,lineage:families};
}
export function nestFeedAllState(state,species='cat') {
  const word=SPECIES[species]?.label || '고양이';
  const list=(cats(state)?.owned || []).filter(rec=>recordSpecies(rec)===species);
  if (!list.length) return {ok:false,count:0,reason:'아직 데려온 '+word+'가 없어.'};
  if (state.pendingReply) return {ok:false,count:0,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  const hungry=list.filter(rec=>rec.fedDay!==today(state));
  if (!hungry.length) return {ok:false,count:0,reason:'오늘은 모두 먹이를 먹었어. 내일 다시 줄 수 있어.'};
  const sim=structuredClone(state.items || {});
  let count=0, firstReason='';
  for (const rec of hungry) {
    const check=nestFeedState({...state,items:sim},rec.id);
    if (check.ok) { sim[check.food.id]--; count++; }
    else if (!firstReason) firstReason=check.reason;
  }
  if (!count) return {ok:false,count:0,reason:firstReason || (SPECIES[species].snack.name+'이나 간식이 부족해.')};
  return {ok:true,count,remaining:hungry.length-count};
}
export function feedAllNestCats(state,species='cat') {
  const check=nestFeedAllState(state,species);
  if (!check.ok) return check;
  const word=SPECIES[species]?.label || '고양이';
  const list=(cats(state)?.owned || []).filter(rec=>recordSpecies(rec)===species);
  let fed=0;
  for (const rec of list) {
    if (feedNestCat(state,rec.id).ok) fed++;
  }
  const left=list.filter(rec=>rec.fedDay!==today(state)).length;
  return {ok:true,fed,remaining:left,note:word+' '+fed+'마리에게 먹이를 줬다.'+(left ? ' (간식 부족으로 '+left+'마리 남음)' : '')};
}

export function nestPlayState(state) {
  const c=cats(state), duty=catDuties(state).charm;
  if (!duty) return {ok:false,hidden:true,reason:'둥지에 애교꾼 계열 동물이 있으면 동행 동물과 놀아 준다.'};
  if (!c?.active) return {ok:false,duty,reason:'함께 다니는 동물이 있어야 해.'};
  const gain=playBondGain(animalEntry(state,c.active.id));
  if (state.pendingReply) return {ok:false,duty,gain,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  if (!atBackyard(state)) return {ok:false,duty,gain,reason:'0층 둥지나 내 집 뒤뜰에 있을 때만 놀 수 있어.'};
  if (c.playDay===today(state)) return {ok:false,duty,gain,reason:'오늘은 이미 실컷 놀았어.'};
  return {ok:true,duty,gain};
}
export function nestPlay(state) {
  const check=nestPlayState(state);
  if (!check.ok) return check;
  const c=cats(state), rec=own(state,c.active.id), name=catDisplayName(state,c.active.id);
  c.playDay=today(state);
  const lead=josa(check.duty.name,'이','가')+' '+josa(name,'과','와')+' 둥지를 뛰어다니며 놀았다';
  const before=catBond(state,c.active.id);
  if (before>=BOND_MAX) return {ok:true,note:lead+' · 정은 이미 단짝이다'};
  const added=Math.min(check.gain,BOND_MAX-before);
  rec.points+=added;
  return {ok:true,note:lead+' · '+name+' 정 +'+added+' ('+catBond(state,c.active.id)+'/'+BOND_MAX+')'};
}

// ------------------------------------------------------------------ 다른 시스템의 재주 고리

// 치즈·땅파기: 채집할 때 재료를 하나 더 찾는다. 치즈는 1/6 확률, 땅파기는 하루 한 번 확정.
export function catHarvest(state,encounter) {
  if (!encounter?.rewards?.length) return encounter;
  const extra=encounter.rewards[0];
  if (!Number.isSafeInteger((state.items[extra.id] || 0)+encounter.rewards.length+1)) return encounter;
  const forager=ready(state,'forager');
  if (forager) {
    spend(state,forager);
    const note=catDisplayName(state,forager)+' · 흙을 파헤쳐 '+extra.name+' 1개를 더 찾아냈다';
    return {...encounter,rewards:[...encounter.rewards,extra],receipt:encounter.receipt+' · '+note,prose:encounter.prose+' '+note+'.'};
  }
  const who=ready(state,'cheese');
  if (!who || hashSeed(String(state.id)+'/cat/'+encounter.id)%6!==0) return encounter;
  const note=catDisplayName(state,who)+' · '+extra.name+' 1개를 더 찾아왔다';
  return {...encounter,rewards:[...encounter.rewards,extra],receipt:encounter.receipt+' · '+note,prose:encounter.prose+' '+note+'.'};
}

// 삼색이·솜씨꾼: 원정 야영식 회복량에 더한다.
export function catMealBonus(state) {
  return (ready(state,'calico') || ready(state,'artisan')) ? 2 : 0;
}

// 방울·보모: 곁방의 쉼터·샘에서 쉴 때 MP 10% 추가.
export function catRestBonus(s) {
  const who=ready(s,'bell') || ready(s,'brooder');
  if (!who) return '';
  const {maximum}=playResource(s,'mp');
  if (!Number.isInteger(maximum)) return '';
  if (animalEntry(s,who)?.skill==='brooder') spend(s,who);
  const gain=changePlayResource(s,'mp',Math.max(1,Math.ceil(maximum*0.1)));
  return gain ? josa(catDisplayName(s,who),'이','가')+' 곁에 붙어 쉰다 · MP +'+gain : '';
}

// 따끈이·보모: 다음 날까지 잠들면 환경 피로 −1.
export function catSleepRelief(s) {
  const t=s.tower?.npcTrail;
  const who=ready(s,'ember') || ready(s,'brooder');
  if (!who || !(t?.fatigue>0)) return '';
  if (animalEntry(s,who)?.skill==='brooder') spend(s,who);
  t.fatigue--;
  return josa(catDisplayName(s,who),'을','를')+' 끌어안고 잤다 · 환경 피로 −1';
}

// 고등어·파수꾼: 선제공격이 있는 관찰에서 미리 알린다. 하루 한 번.
export function catOpeningWarning(state,trace,struck) {
  const who=ready(state,'mackerel') || ready(state,'watch');
  if (!struck?.enemyStrike || struck===trace || !who) return struck;
  const name=catDisplayName(state,who), dog=animalEntry(state,who)?.species==='dog';
  const previous=trace.applyField;
  return {...trace,catWarning:true,
    label:trace.label+' ('+name+' 경계 · 선제공격 없음)',
    prose:trace.prose+' '+josa(name,'이','가')+(dog ? ' 먼저 낮게 으르렁거린다.' : ' 먼저 털을 세우고 웅크린다.')+' 덕분에 한 발 물러서서 기습을 피했다.',
    receipt:trace.receipt+' · '+josa(name,'이','가')+' 기습을 먼저 알렸다 · 선제공격 없음',
    applyField:s=>{previous?.(s);spend(s,who);}};
}

// 녹·버들·누룽지·목양꾼·마부지기: 층을 공략할 때 쌓일 환경 피로·젖음·바람 피로를 하나 줄인다.
const PASSAGE = {
  rust:['fatigue','환경 피로'],willow:['wet','젖음'],nurungji:['wind','바람 피로'],
  herder:['fatigue','환경 피로'],outrider:['wind','바람 피로'],
};
export function catPassageRelief(s,exposure) {
  const id=cats(s)?.active?.id;
  const kind=PASSAGE[animalEntry(s,id)?.skill];
  if (!kind || !ready(s,animalEntry(s,id).skill) || !(exposure[kind[0]]>0)) return '';
  exposure[kind[0]]--;
  spend(s,id);
  return josa(catDisplayName(s,id),'이','가')+' 앞장섰다 · '+kind[1]+' −1';
}

// 갈매(재료)와 구역 보스 첫 통과(정 +1). 층을 처음 공략한 순간 한 번 부른다.
export function catFloorClear(s,floor) {
  const notes=[];
  const f=floorInfo.get(floor);
  if (f?.isZoneBoss && cats(s)?.active && addFirst(s,'boss:'+floor)) notes.push(josa(catDisplayName(s,cats(s).active.id),'과','와')+' 처음 함께 넘은 구역 · 정 +1');
  const material=zoneMaterials.get(f?.zoneId)?.[0];
  const who=ready(s,'gull');
  if (material && who && Number.isSafeInteger((s.items[material.id] || 0)+1)) {
    s.items[material.id]=(s.items[material.id] || 0)+1;
    spend(s,who);
    notes.push(josa(catDisplayName(s,who),'이','가')+' '+josa(material.name,'을','를')+' 물어 왔다');
  }
  return notes.join(' · ');
}

// 곁방에 처음 함께 들어가면 정 +1.
export function noteCatEncounter(s,encounter) {
  const room=encounter?.specialRoom;
  if (room?.action==='enter' && cats(s)?.active && addFirst(s,'room:'+room.floor)) {
    encounter.receipt+=' · '+josa(catDisplayName(s,cats(s).active.id),'과','와')+' 처음 들어간 곁방 · 정 +1';
  }
}

// 서리넋: 아직 들어가 보지 않은 곁문의 종류를 알려 준다.
export function catDoorHint(state,room) {
  const who=ready(state,'frost');
  if (!room || room.found || !who) return '';
  return josa(catDisplayName(state,who),'이','가')+' 곁문 앞에서 멈춘다 · '+ROOM_TYPE_LABEL[room.type];
}

// 귤: 미믹이 깨어날 때 선제 물기를 막는다.
export function catStopsMimicBite(state) {
  return Boolean(ready(state,'tangerine'));
}

// ------------------------------------------------------------------ 서술

// 모델에 보내는 한 줄. 반응 표 전체는 보내지 않는다.
export function catPromptContext(state) {
  const cat=activeCat(state);
  if (!cat) return null;
  const word=speciesWord(cat);
  if (combatEngaged(state)) {
    const fam=CAT_FAMILIES[cat.family]?.label || '';
    return cat.name+'('+cat.coat+' '+word+'·'+fam+'·전투 참전) — 등반자 곁에서 함께 싸운다.';
  }
  return cat.name+'('+cat.coat+' '+word+'·'+cat.temper+'·'+cat.stage.label+') — 등반자를 따라다니는 '+word+'. 몸짓만 묘사한다.';
}

const MOODS = {
  idle:['멀찍이 떨어진 자리에서 이쪽을 살핀다.','발치 가까이 와서 꼬리를 말고 앉는다.','당연하다는 듯 바로 옆에 붙어 앉는다.'],
  travel:'앞장서서 계단을 오른다.',
  arrive:'낯선 바닥 냄새를 킁킁 맡는다.',
  door:'곁문 쪽을 향해 웅크린다.',
  rest:'몸을 둥글게 말고 잠들었다.',
  feed:'먹이를 받아 물고 신이 났다.',
  battle:'전투 태세를 갖추고 곁에서 함께 싸운다.',
  victory:'쓰러진 적 앞에서 폴짝 뛰어오른다.',
  talent:'어딘가에서 돌아와 자랑스럽게 앉는다.',
  room:'곁방 구석구석을 냄새 맡고 다닌다.',
};

// 장면 띠가 그릴 동작과 반응 한 줄. 마지막 기록에서 고른다.
export function catSceneMood(state) {
  const cat=activeCat(state);
  if (!cat) return null;
  const stageIndex=BOND_STAGES.findIndex(stage=>stage.key===cat.stage.key);
  const last=[...(state.log || [])].reverse().find(line=>line.role==='player' || line.role==='system');
  const lastSystem=[...(state.log || [])].reverse().find(line=>line.role==='system');
  let mood='idle';
  if (combatEngaged(state)) mood='battle';
  else if (last?.sceneAction==='rest-until-morning' || last?.sceneAction==='camp-wait' || last?.sceneAction==='nap' || last?.sceneAction==='inn-rest') mood='rest';
  else if (/-cat-feed$/u.test(lastSystem?.cityEvent || '')) mood='feed';
  else if (/-cat-(?:scout|fetch|look|study|play|rest|soothe)$/u.test(lastSystem?.cityEvent || '') || /^cat-(?:play|rest|soothe)-/u.test(lastSystem?.cityEvent || '')) mood='talent';
  else if (lastSystem?.combatHit?.hp===0 || lastSystem?.combatRound?.victory) mood='victory';
  else if (insideRoom(state)) mood='room';
  else if (last?.role==='player' && last.sceneAction==='move') mood='arrive';
  else if (state.tower?.specialRooms?.some(r=>r.floor===state.tower.activeFloor) && state.place==='tower'+state.tower.activeFloor) mood='door';
  const line=mood==='idle' ? MOODS.idle[stageIndex] : MOODS[mood];
  return {id:cat.id,name:cat.name,sheet:cat.sheet,species:cat.species,stage:cat.stage.key,stageIndex,mood,line:josa(cat.name,'이','가')+' '+line};
}

// 수집 명부는 분양한 동물도 기억하지만 둥지·재주에 참여하는 owned와 구분한다.
function animalRosterRow(state,entry,record=collected(state,entry.id)) {
  const c=cats(state), rec=record, home=homed(state,entry.id), owned=Boolean(own(state,entry.id));
  const bond=collected(state,entry.id) ? catBond(state,entry.id) : 0;
  const birth=rec ? petBirthInfo(state,rec) : null;
  const adopted=home ? petAdoptedInfo(state,home) : null;
  return {
    id:entry.id,species:entry.species,speciesLabel:speciesWord(entry),stray:Boolean(entry.stray),
    name:rec?.nickname || entry.name,baseName:entry.name,sheet:entry.sheet,coat:entry.coat,
    temper:entry.temper,bondPace:temperBondPace(entry.temper),family:entry.family,familyLabel:CAT_FAMILIES[entry.family].label,talent:entry.talent,food:entry.food,
    owned,collected:Boolean(collected(state,entry.id)),recipient:home?.recipient || null,at:home?.at ?? null,
    adoptedDate:adopted?.iso ?? null,adoptedDateLabel:adopted?.label ?? '',adoptedDateShort:adopted?.shortLabel ?? '',
    active:c?.active?.id===entry.id,bond,stage:bondStage(bond),
    fedToday:rec?.fedDay===today(state),status:owned ? catTalentStatus(state,entry.id) : '',
    petToday:rec?.petDay===today(state),groomToday:rec?.groomDay===today(state),playToday:rec?.playDay===today(state),
    happy:petHappy(state,entry.id),happyMinutes:petHappyMinutes(state,entry.id),
    where:catWhereabouts(state,entry.id),watched:c?.watched[entry.id]?.count || 0,
    bornAt:rec?.bornAt ?? null,bornDate:birth?.iso ?? null,birthday:birth?.monthDay ?? null,
    birthdayLabel:birth?.label ?? '',birthdayShort:birth?.shortLabel ?? '',birthdayToday:Boolean(birth?.today),
    parents:[...(rec?.parents || [])],adult:rec ? animalAdult(state,rec) : true,
    rehome:owned ? rehomeState(state,entry.id) : {ok:false,reason:'내가 돌보고 있는 동물만 분양할 수 있어.'},
  };
}
// 이름 있는 동물 전부, 그다음 내 둥지와 다른 집의 떠돌이. 지금 와 있는 떠돌이는 extra로 붙인다.
export function catRoster(state,{extra=[]}={}) {
  const strays=collection(state).filter(rec=>rec.stray).map(rec=>animalEntry(state,rec.id));
  const named=ANIMALS.map(entry=>animalEntry(state,entry.id) || entry);
  const entries=new Map([...named,...strays,...extra.filter(entry=>entry && !collected(state,entry.id))].map(entry=>[entry.id,entry]));
  return [...entries.values()].map(entry=>animalRosterRow(state,entry));
}

export function catNestState(state) {
  const c=cats(state);
  return {open:nestOpen(state),atNest:atNest(state),owned:c?.owned.length || 0,activeId:c?.active?.id || null,
    anchovies:state.items?.[DRIED_ANCHOVY.id] || 0,jerky:state.items?.[DRIED_JERKY.id] || 0};
}
