// 의상실 저장 값의 모양(초기값 · 검증 · 정리). game/yard.js의 validYard가 쓴다(yard.js를 부르지 않아 순환이 없다).
import {isSarawaMonsoon as SARAWA_MONSOON} from './sarawa-river.js';
import {validYardSprite} from './player-profile.js';
import {WARDROBE_NPC_HEADS,WARDROBE_CLIMATE_PLACES,WARDROBE_DEFAULT,WARDROBE_LAB_OUTFIT_DONE,WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_NAME_MAX,WARDROBE_OUTFITS,WARDROBE_PARTS,WARDROBE_SEW_RECIPES,wardrobeHasPart,wardrobeOutfitById} from './wardrobe-data.js';

const plain = value=>Boolean(value) && typeof value==='object' && !Array.isArray(value);
const HEX = /^#[0-9a-f]{6}$/u;
const SHEET_MAX = 700000;   // 올린 머리 시트(data URL) 길이 상한
export const validWardrobeSheet = value=>value==='' || (typeof value==='string' && value.length<=SHEET_MAX &&
  (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/u.test(value) || /^https:\/\/[^\s"'<>]+$/u.test(value)));

export function initialWardrobe() {
  return {v:1,on:false,hat:null,top:WARDROBE_DEFAULT.top,bottom:WARDROBE_DEFAULT.bottom,dye:{hat:null,top:null,bottom:null},hatOff:false,head:'',backhair:''};
}

export const validPart = (part,id)=>id===null ? part==='hat'
  : wardrobeHasPart(wardrobeOutfitById.get(id),part);

export function validWardrobe(w) {
  if (!plain(w) || w.v!==1 || typeof w.on!=='boolean' || typeof w.hatOff!=='boolean') return false;
  if (!WARDROBE_PARTS.every(part=>validPart(part,w[part]))) return false;
  if (!plain(w.dye) || Object.keys(w.dye).length!==3 || !WARDROBE_PARTS.every(part=>w.dye[part]===null || (typeof w.dye[part]==='string' && HEX.test(w.dye[part])))) return false;
  if (!validWardrobeSheet(w.head) || !validWardrobeSheet(w.backhair)) return false;
  if (w.body!==undefined && !(typeof w.body==='string' && w.body && validWardrobeSheet(w.body))) return false;
  if (w.own!==undefined && !(w.own===true && w.body)) return false;
  if (w.copy!==undefined && !(validCopy(w.copy) && w.own===undefined)) return false;
  if (w.fulls!==undefined && !(Array.isArray(w.fulls) && w.fulls.length>0 && w.fulls.length<=WARDROBE_FULL_MAX && w.fulls.every(validFull) && new Set(w.fulls.map(slot=>slot.src)).size===w.fulls.length)) return false;
  if (!Object.keys(w).every(key=>BASE_KEYS.includes(key) || OPTIONAL_KEYS.includes(key))) return false;
  if (w.mannequins!==undefined && !(Array.isArray(w.mannequins) && w.mannequins.length<=WARDROBE_MANNEQUIN_MAX && w.mannequins.every(validMannequin))) return false;
  if (w.sewn!==undefined && !(Array.isArray(w.sewn) && new Set(w.sewn).size===w.sewn.length && w.sewn.every(id=>Object.hasOwn(WARDROBE_SEW_RECIPES,id)))) return false;
  if (w.sewing!==undefined && !validSewing(w.sewing)) return false;
  if (w.reliefDay!==undefined && !(Number.isSafeInteger(w.reliefDay) && w.reliefDay>=0)) return false;
  if (w.patterns!==undefined && !(Array.isArray(w.patterns) && new Set(w.patterns).size===w.patterns.length && w.patterns.every(id=>wardrobeOutfitById.get(id)?.unlock==='town'))) return false;
  if (w.focusDay!==undefined && !(Number.isSafeInteger(w.focusDay) && w.focusDay>=0)) return false;
  // npcLooks = 고정 인물에게 입힌 차림(이름 → 부위 · 색). 빈 묶음은 두지 않는다.
  if (w.npcLooks!==undefined && !(plain(w.npcLooks) && Object.keys(w.npcLooks).length>0 && Object.entries(w.npcLooks).every(([name,look])=>Object.hasOwn(WARDROBE_NPC_HEADS,name) && look!==null && Object.keys(look ?? {}).length===5 && validMannequinLook(look)))) return false;
  if (w.zones!==undefined && !zoneMap(w.zones,validZoneEntry)) return false;
  if (w.npcZones!==undefined && !(plain(w.npcZones) && Object.keys(w.npcZones).length>0 && Object.entries(w.npcZones).every(([name,zones])=>Object.hasOwn(WARDROBE_NPC_HEADS,name) && zoneMap(zones,validNpcZoneEntry)))) return false;
  if (w.lookbooks!==undefined && !(Array.isArray(w.lookbooks) && w.lookbooks.length<=WARDROBE_LOOKBOOK_MAX && w.lookbooks.every(validLookbook))) return false;
  return BASE_KEYS.every(key=>Object.hasOwn(w,key));
}

const BASE_KEYS = Object.freeze(['v','on','hat','top','bottom','dye','hatOff','head','backhair']);
// 고른 칸만 생기는 값: 마네킹 · 재봉으로 지은 옷 · 지금 재봉 중인 옷 · 원정 옷매무새를 쓴 날 · 펠트 조끼 집중을 쓴 날.
// body = 직접 올린 「내 옷」 시트(머리 없는 몸 · 옷 한 장), own = 그 옷을 입고 있음(이때 상의 · 하의는 기본 옷으로 두어 옷 효과가 붙지 않는다).
// fulls = 통짜 그림 보관함(머리와 옷이 한 장인 전신 시트, 이름과 함께 최대 6벌). 지금 쓰는 한 장은 player.yardSprite다.
// lookbooks = 코디 도안 보관함(모자·상의·하의·염색 묶음, 최대 8칸). 파티원 유니폼 일괄 착용에 쓴다.
const OPTIONAL_KEYS = Object.freeze(['mannequins','sewn','sewing','reliefDay','focusDay','patterns','body','own','fulls','npcLooks','zones','npcZones','copy','lookbooks']);
// copy = 본뜬 옷(이름): 그 고정 인물의 옷을 본떠 지은 한 벌을 입는 중. 내 옷(own)과 함께 쓰지 않고, 이때도 상의 · 하의는 기본 옷으로 둔다.
const validCopy = name=>typeof name==='string' && Object.hasOwn(WARDROBE_NPC_HEADS,name);
// 곳마다 다른 차림(game/wardrobe-zones.js): 안채 · 뒤뜰 · 길드(원정 겸용).
const ZONE_IDS = Object.freeze(['house','yard','guild']);
// 'guild' = 길드·원정 겸용(기본값) | 'other' = 길드 전용(원정은 기본 차림). 나중에 마음이 바뀌면 이 값만 바꾸면 된다.
export const EXPEDITION_ZONE_POLICY = 'guild';
let expeditionZonePolicyOverride = null;
export const getExpeditionZonePolicy = ()=>expeditionZonePolicyOverride || EXPEDITION_ZONE_POLICY;
export function setExpeditionZonePolicy(policy=null) {
  expeditionZonePolicyOverride = policy==='guild' || policy==='other' ? policy : null;
  return getExpeditionZonePolicy();
}
export const WARDROBE_LOOKBOOK_MAX = 8;
export const WARDROBE_LOOKBOOK_NAME_MAX = 14;
const zoneMap = (value,each)=>plain(value) && Object.keys(value).length>0 && Object.entries(value).every(([zone,entry])=>ZONE_IDS.includes(zone) && each(entry));
const validZoneEntry = entry=>{
  if (!plain(entry) || typeof entry.on!=='boolean') return false;
  if (entry.on) { const {on,...look}=entry; return validMannequinLook(look); }
  return Object.keys(entry).every(key=>key==='on' || key==='full') && (entry.full===undefined || (Number.isInteger(entry.full) && entry.full>=0 && entry.full<WARDROBE_FULL_MAX));
};
const validNpcZoneEntry = entry=>plain(entry) && (Object.keys(entry).length===1 ? entry.own===true : Object.keys(entry).length===5 && validMannequinLook(entry));
const validLookbook = slot=>slot===null || (plain(slot) && Object.keys(slot).length===2
  && typeof slot.name==='string' && slot.name.trim().length>0 && [...slot.name].length<=WARDROBE_LOOKBOOK_NAME_MAX
  && slot.look!==null && Object.keys(slot.look ?? {}).length===5 && validMannequinLook(slot.look));
export const WARDROBE_FULL_MAX = 6;
export const WARDROBE_FULL_NAME_MAX = 18;
const validFull = slot=>plain(slot) && Object.keys(slot).length===2 && typeof slot.name==='string' && slot.name.trim().length>0 && [...slot.name].length<=WARDROBE_FULL_NAME_MAX
  && typeof slot.src==='string' && slot.src.length>0 && validYardSprite(slot.src);
const whole = value=>Number.isSafeInteger(value) && value>=0;
const validSewing = job=>plain(job) && Object.keys(job).length===3 && Object.hasOwn(WARDROBE_SEW_RECIPES,job.id) && whole(job.at) && whole(job.ready) && job.ready>job.at;

// ---------------------------------------------------------------- 옷장에 들어온 옷 (yard.js를 부르지 않는다)
const savedWardrobe = state=>{ const w=state?.tower?.yard?.wardrobe; return plain(w) ? w : null; };
export function wardrobeHasOutfit(state,id) {
  const item=wardrobeOutfitById.get(id);
  if (!item) return false;
  if (item.unlock==='basic') return true;
  if (item.unlock==='lab') {
    const done=state?.tower?.yard?.lab?.done;
    return Array.isArray(done) && done.length>=WARDROBE_LAB_OUTFIT_DONE;
  }
  const sewn=savedWardrobe(state)?.sewn;
  return Array.isArray(sewn) && sewn.includes(id);
}
export function wardrobeHasPattern(state,id) {
  const item=wardrobeOutfitById.get(id);
  if (!item) return false;
  if (item.unlock!=='town') return item.unlock==='sewing';
  const list=savedWardrobe(state)?.patterns;
  return Array.isArray(list) && list.includes(id);
}
// 원정에서 실제로 입고 있는 상의(길드·원정 겸용 정책이면 guild 차림을 먼저 보고, 따로 안 정했으면 기본 차림을 본다).
export function expeditionWornTop(state) {
  const w=savedWardrobe(state);
  if (!w) return null;
  if (getExpeditionZonePolicy()==='guild' && plain(w.zones) && Object.hasOwn(w.zones,'guild')) {
    const g=w.zones.guild;
    return g?.on===true && !g.own && !g.copy && typeof g.top==='string' ? g.top : null;
  }
  return w.on===true && !w.own && !w.copy && typeof w.top==='string' ? w.top : null;
}
// 의상이 주는 던전 규칙 보조(입고 있는 상의 기준). 없으면 null.
export function wardrobeDungeonPerk(state,dungeonId) {
  const top=expeditionWornTop(state);
  if (!top) return null;
  const item=wardrobeOutfitById.get(top);
  return item?.perk?.dungeon===dungeonId && wardrobeHasOutfit(state,item.id) ? {...item.perk,name:item.name} : null;
}
// 지금 입고 있는(상의) 옷이 id이고 옷장에 있는가.
export const wardrobeWearing = (state,id)=>{ const top=expeditionWornTop(state); return top===id && wardrobeHasOutfit(state,id); };
export const wardrobeCollectedCount = state=>WARDROBE_OUTFITS.filter(item=>wardrobeHasOutfit(state,item.id)).length;

// 이 장소의 기후를 의상실 옷이 막는가: 입고 있는 상의가 막거나, 10벌을 모았으면 모은 기후복 가운데 하나가 막는다.
export function wardrobeCovers(state,place) {
  if (!place) return null;
  const worn=expeditionWornTop(state);
  if (worn && WARDROBE_CLIMATE_PLACES[worn]?.includes(place) && wardrobeHasOutfit(state,worn)) return wardrobeOutfitById.get(worn);
  // 쪽빛 사롱: 사라와 우기(6~9월)에만 정글 습기를 막는다. 달은 clock에서 읽는다(sarawa-river.js와 같은 셈).
  if (worn==='batik-sarong' && ['rumanga','prasat-mula'].includes(place) && wardrobeHasOutfit(state,worn) && SARAWA_MONSOON(state)) return wardrobeOutfitById.get(worn);
  if (wardrobeCollectedCount(state)<10) return null;
  const id=Object.keys(WARDROBE_CLIMATE_PLACES).find(key=>WARDROBE_CLIMATE_PLACES[key].includes(place) && wardrobeHasOutfit(state,key));
  return id ? wardrobeOutfitById.get(id) : null;
}

// 마네킹 한 기: {name, slots:{weapon?,accessory?,armor?,stone1?,stone2?}, look}. 빈 마네킹은 null.
// slots의 값은 아이템 id(문자열) 또는 null(그 칸을 비운 채로 기록). 기록하지 않은 칸은 키가 없다.
export const MANNEQUIN_SLOTS = Object.freeze(['weapon','accessory','armor','stone1','stone2']);
const validDye = dye=>plain(dye) && Object.keys(dye).length===3 && WARDROBE_PARTS.every(part=>dye[part]===null || (typeof dye[part]==='string' && HEX.test(dye[part])));
export const validMannequinLook = look=>look===null || (plain(look) && (Object.keys(look).length===5 || (Object.keys(look).length===6 && (look.own===true || validCopy(look.copy)))) && typeof look.hatOff==='boolean'
  && WARDROBE_PARTS.every(part=>validPart(part,look[part])) && validDye(look.dye));
export function validMannequin(m) {
  if (m===null) return true;
  if (!plain(m) || Object.keys(m).length!==3) return false;
  if (typeof m.name!=='string' || !m.name.trim() || [...m.name].length>WARDROBE_MANNEQUIN_NAME_MAX) return false;
  if (!plain(m.slots) || !Object.entries(m.slots).every(([slot,id])=>MANNEQUIN_SLOTS.includes(slot) && (id===null || (typeof id==='string' && id.length>0 && id.length<=160)))) return false;
  const stones=[m.slots.stone1,m.slots.stone2].filter(Boolean);
  if (stones.length===2 && stones[0]===stones[1]) return false;
  return validMannequinLook(m.look);
}

// 거울에 비춰 보는 차림을 정리한다(잘못된 값은 기본으로).
export function normalizeLook(look={}) {
  const base=initialWardrobe();
  const out={hat:null,top:base.top,bottom:base.bottom,dye:{hat:null,top:null,bottom:null},hatOff:Boolean(look.hatOff),head:'',backhair:''};
  for (const part of WARDROBE_PARTS) if (validPart(part,look[part] ?? null)) out[part]=look[part] ?? null;
  for (const part of WARDROBE_PARTS) {
    const value=look.dye?.[part];
    if (typeof value==='string' && HEX.test(value.toLowerCase())) out.dye[part]=value.toLowerCase();
  }
  if (validWardrobeSheet(look.head || '')) out.head=look.head || '';
  if (validWardrobeSheet(look.backhair || '')) out.backhair=look.backhair || '';
  // 내 옷: 올린 시트가 있을 때만 값이 생긴다. 입으면 상의 · 하의는 기본 옷으로 돌리고 물들인 색도 지운다.
  if (typeof look.body==='string' && look.body && validWardrobeSheet(look.body)) {
    out.body=look.body;
    if (look.own===true) { out.own=true; out.top=base.top; out.bottom=base.bottom; out.dye.top=null; out.dye.bottom=null; }
  }
  // 본뜬 옷: 내 옷을 입지 않았을 때만. 입으면 내 옷처럼 상의 · 하의를 기본 옷으로 돌린다.
  if (!out.own && validCopy(look.copy)) { out.copy=look.copy; out.top=base.top; out.bottom=base.bottom; out.dye.top=null; out.dye.bottom=null; }
  return out;
}

