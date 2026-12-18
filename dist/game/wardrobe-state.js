// 의상실 저장 값의 모양(초기값 · 검증 · 정리). game/yard.js의 validYard가 쓴다(yard.js를 부르지 않아 순환이 없다).
import {WARDROBE_DEFAULT,WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';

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
  return Object.keys(w).length===9;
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

