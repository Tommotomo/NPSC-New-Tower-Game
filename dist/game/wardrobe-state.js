// 의상실 저장 값의 모양(초기값 · 검증 · 정리). game/yard.js의 validYard가 쓴다(yard.js를 부르지 않아 순환이 없다).
import {WARDROBE_DEFAULT,WARDROBE_MANNEQUIN_MAX,WARDROBE_MANNEQUIN_NAME_MAX,WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';

const plain = value=>Boolean(value) && typeof value==='object' && !Array.isArray(value);
const HEX = /^#[0-9a-f]{6}$/u;
const SHEET_MAX = 700000;   // 올린 머리 시트(data URL) 길이 상한
export const validWardrobeSheet = value=>value==='' || (typeof value==='string' && value.length<=SHEET_MAX &&
  (/^data:image\/png;base64,[A-Za-z0-9+/=]+$/u.test(value) || /^https:\/\/[^\s"'<>]+$/u.test(value)));

export function initialWardrobe() {
  return {v:1,on:false,hat:null,top:WARDROBE_DEFAULT.top,bottom:WARDROBE_DEFAULT.bottom,dye:{hat:null,top:null,bottom:null},hatOff:false,head:'',backhair:''};
}

export const validPart = (part,id)=>id===null ? part!=='top' && part!=='bottom'
  : typeof id==='string' && wardrobeOutfitById.has(id) && (part!=='hat' || wardrobeOutfitById.get(id).hasHat);

export function validWardrobe(w) {
  if (!plain(w) || w.v!==1 || typeof w.on!=='boolean' || typeof w.hatOff!=='boolean') return false;
  if (!WARDROBE_PARTS.every(part=>validPart(part,w[part]))) return false;
  if (!plain(w.dye) || Object.keys(w.dye).length!==3 || !WARDROBE_PARTS.every(part=>w.dye[part]===null || (typeof w.dye[part]==='string' && HEX.test(w.dye[part])))) return false;
  if (!validWardrobeSheet(w.head) || !validWardrobeSheet(w.backhair)) return false;
  const keys=Object.keys(w).length;
  if (w.mannequins===undefined) return keys===9;
  return keys===10 && Array.isArray(w.mannequins) && w.mannequins.length<=WARDROBE_MANNEQUIN_MAX && w.mannequins.every(validMannequin);
}

// 마네킹 한 기: {name, slots:{weapon?,accessory?,armor?,stone1?,stone2?}, look}. 빈 마네킹은 null.
// slots의 값은 아이템 id(문자열) 또는 null(그 칸을 비운 채로 기록). 기록하지 않은 칸은 키가 없다.
export const MANNEQUIN_SLOTS = Object.freeze(['weapon','accessory','armor','stone1','stone2']);
const validDye = dye=>plain(dye) && Object.keys(dye).length===3 && WARDROBE_PARTS.every(part=>dye[part]===null || (typeof dye[part]==='string' && HEX.test(dye[part])));
export const validMannequinLook = look=>look===null || (plain(look) && Object.keys(look).length===5 && typeof look.hatOff==='boolean'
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
  return out;
}

