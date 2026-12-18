// 안채 「의상실」 & 길드 회관: 곳마다 다른 차림 + 코디 룩북(파티 유니폼 일괄 착용).
//   그 외 = 기본 차림(나는 wardrobe의 기본 값 · 통짜 그림, 인물은 npcLooks).
//   안채 · 뒤뜰 = 나와 동거인만 따로 정한다. 정하지 않으면 「그 외」를 따른다.
//   길드 · 원정(guild) = 나와 신뢰 80+ 모든 고정 인물이 따로 정할 수 있다(EXPEDITION_ZONE_POLICY로 원정 겸용/분리 제어).
// 저장(고른 칸만 생긴다):
//   wardrobe.zones     = {house|yard|guild: {on:true, hat, top, bottom, dye, hatOff[, own|copy]} | {on:false[, full:보관함 칸]}}
//   wardrobe.npcZones  = {이름: {house|yard|guild: {hat, top, bottom, dye, hatOff} | {own:true}}}
//   wardrobe.lookbooks = [{name, look:{hat, top, bottom, dye, hatOff}} | null, ...] (최대 8칸)
import {WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';
import {
  EXPEDITION_ZONE_POLICY,WARDROBE_LOOKBOOK_MAX,WARDROBE_LOOKBOOK_NAME_MAX,
  getExpeditionZonePolicy,normalizeLook,setExpeditionZonePolicy,
} from './wardrobe-state.js';
import {checkCopy,fullSheets,keepFullSheets,wardrobeOpen,wardrobeState,wardrobeUnlocked} from './wardrobe.js';
import {checkNpcDress,npcDressable,npcLook} from './wardrobe-npc.js';
import {yardBlock,yardHome} from './yard.js';
import {travellingParty} from './party.js';
import {josa} from './cats.js';

export {EXPEDITION_ZONE_POLICY,WARDROBE_LOOKBOOK_MAX,WARDROBE_LOOKBOOK_NAME_MAX,getExpeditionZonePolicy,setExpeditionZonePolicy};

export const WARDROBE_ZONES = Object.freeze([
  Object.freeze({id:'other',label:'그 외'}),
  Object.freeze({id:'house',label:'안채'}),
  Object.freeze({id:'yard',label:'뒤뜰'}),
  Object.freeze({id:'guild',label:'길드 · 원정'}),
]);
export const zoneLabel = id=>WARDROBE_ZONES.find(zone=>zone.id===id)?.label || '그 외';
const own = zone=>zone==='house' || zone==='yard' || zone==='guild';
const HOUSE_PLACES = new Set(['kitchen','lab','wardrobe']);
const YARD_PLACES = new Set(['cat','dog','ranch']);
const GUILD_PLACES = new Set(['guild','guild:lounge','guild:board','guild:training','guild:press']);
const EXPEDITION_PLACES = new Set(['tower','outer-dungeon','campfire','party-hud']);

// 맵(사람이 돌아다니는 곳) → 차림 구역. 원정 구역은 정책 상수(기본 'guild' 겸용)를 따른다.
export const zoneOfPlace = place=>
  HOUSE_PLACES.has(place) ? 'house'
  : YARD_PLACES.has(place) ? 'yard'
  : GUILD_PLACES.has(place) ? 'guild'
  : EXPEDITION_PLACES.has(place) ? getExpeditionZonePolicy()
  : 'other';

function guard(state,zone) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  if (!own(zone)) throw new Error('따로 정할 수 있는 곳은 안채와 뒤뜰, 길드야.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
}

// ---------------------------------------------------------------- 나
export const playerZoneEntry = (state,zone)=>{
  const zones=own(zone) ? wardrobeState(state).zones : null;
  return zones && Object.hasOwn(zones,zone) ? zones[zone] : null;
};
// 그곳에서 실제로 입는 차림. on = 의상실 차림(부위 · 색), 아니면 통짜 그림(fullSrc · fullIndex). follows = 「그 외」를 따르는 중.
export function playerZoneLook(state,zone) {
  const w=wardrobeState(state);
  const active=typeof state?.player?.yardSprite==='string' ? state.player.yardSprite : '';
  const list=fullSheets(state);
  const activeIndex=list.findIndex(slot=>slot.active);
  const entry=playerZoneEntry(state,zone);
  if (!entry) return {...w,fullSrc:active,fullIndex:activeIndex,follows:own(zone)};
  const {own:baseOwn,copy:baseCopy,...base}=w;
  if (entry.on) return {...base,...entry,fullSrc:active,fullIndex:activeIndex,follows:false};
  const slot=Number.isInteger(entry.full) ? list[entry.full] : null;
  return {...w,on:false,fullSrc:slot ? slot.src : active,fullIndex:slot ? entry.full : activeIndex,follows:false};
}
function saveZones(state,zones) {
  const {zones:old,...rest}=wardrobeState(state);
  state.tower.yard.wardrobe=Object.keys(zones).length ? {...rest,zones} : rest;
}
// 그곳에서 거울의 차림을 입는다. 머리 · 뒷머리 · 내 옷 시트는 곳과 상관없이 한 벌이라 함께 저장한다.
export function wearZoneLook(state,zone,look) {
  guard(state,zone);
  const next=normalizeLook(look);
  const locked=WARDROBE_PARTS.map(part=>next[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」은 아직 지을 수 없는 옷이라 거울로만 볼 수 있어.`);
  checkCopy(state,next);
  const w=wardrobeState(state);
  state.tower.yard.wardrobe={...w,head:next.head,backhair:next.backhair,...(next.body ? {body:next.body} : {})};
  saveZones(state,{...(w.zones || {}),[zone]:{on:true,hat:next.hat,top:next.top,bottom:next.bottom,dye:next.dye,hatOff:next.hatOff,...(next.own ? {own:true} : next.copy ? {copy:next.copy} : {})}});
  return `${zoneLabel(zone)}에서는 거울 앞 차림으로 다닌다.`;
}
// 그곳에서는 보관함의 통짜 그림으로 다닌다.
export function wearZoneFull(state,zone,index) {
  guard(state,zone);
  const list=fullSheets(state);
  if (!Number.isInteger(index) || index<0 || index>=list.length) throw new Error('보관함에 없는 칸이야.');
  keepFullSheets(state);
  saveZones(state,{...(wardrobeState(state).zones || {}),[zone]:{on:false,full:index}});
  return `${zoneLabel(zone)}에서는 「${list[index].name}」으로 다닌다.`;
}
// 따로 정한 차림을 지우고 「그 외」를 따른다.
export function clearZone(state,zone) {
  guard(state,zone);
  const {[zone]:gone,...rest}=wardrobeState(state).zones || {};
  if (!gone) throw new Error(`${josa(zoneLabel(zone),'은','는')} 이미 「그 외」 차림을 따르고 있어.`);
  saveZones(state,rest);
  return `${zoneLabel(zone)}에서도 「그 외」 차림으로 다닌다.`;
}

// ---------------------------------------------------------------- 고정 인물 (동거인 + 길드·원정 전 동료)
export const zoneMate = state=>yardHome(state).mate || '';
export const npcZoneAllowed = (state,name,zone)=>Boolean(name) && (zone==='guild' || name===zoneMate(state));
export const npcZoneEntry = (state,name,zone)=>{
  const zones=own(zone) ? wardrobeState(state).npcZones?.[name] : null;
  return zones && Object.hasOwn(zones,zone) ? zones[zone] : null;
};
// 그곳에서 그 인물이 입는 차림(null = 본인 옷). 안채·뒤뜰은 지금 동거인일 때만, 길드·원정은 신뢰 80+ 모든 인물에게 쓰인다.
export function npcZoneLook(state,name,zone) {
  const entry=npcZoneAllowed(state,name,zone) ? npcZoneEntry(state,name,zone) : null;
  if (!entry) return npcLook(state,name);
  return entry.own ? null : entry;
}
function saveNpcZones(state,name,zones) {
  const {npcZones:old,...rest}=wardrobeState(state);
  const {[name]:gone,...others}=old || {};
  const all=Object.keys(zones).length ? {...others,[name]:zones} : others;
  state.tower.yard.wardrobe=Object.keys(all).length ? {...rest,npcZones:all} : rest;
}
function npcZoneGuard(state,name,zone) {
  guard(state,zone);
  if (!npcZoneAllowed(state,name,zone)) throw new Error('곳마다 다른 차림은 나와 동거인만 정할 수 있어.');
}
// look = null이면 그곳에서는 본인 옷.
export function dressNpcZone(state,name,zone,look) {
  npcZoneGuard(state,name,zone);
  const entry=look ? checkNpcDress(state,name,look) : (checkNpcDress(state,name,{}),{own:true});
  saveNpcZones(state,name,{...(wardrobeState(state).npcZones?.[name] || {}),[zone]:entry});
  return look ? `${name}에게 ${zoneLabel(zone)}에서 입을 차림을 입혔다.` : `${josa(name,'은','는')} ${zoneLabel(zone)}에서 본인 옷을 입는다.`;
}
export function clearNpcZone(state,name,zone) {
  npcZoneGuard(state,name,zone);
  const {[zone]:gone,...rest}=wardrobeState(state).npcZones?.[name] || {};
  if (!gone) throw new Error(`${josa(zoneLabel(zone),'은','는')} 이미 「그 외」 차림을 따르고 있어.`);
  saveNpcZones(state,name,rest);
  return `${name}도 ${zoneLabel(zone)}에서 「그 외」 차림으로 다닌다.`;
}

// ---------------------------------------------------------------- 코디 룩북 (파티 유니폼 일괄 착용)
const cleanBookName = (name,fallback)=>{
  const text=[...String(name ?? '').replace(/[\u0000-\u001f\u007f]/gu,' ').trim()].slice(0,WARDROBE_LOOKBOOK_NAME_MAX).join('').trim();
  return text || fallback;
};
function trimNullTail(list) {
  const copy=[...list];
  while (copy.length && copy.at(-1)===null) copy.pop();
  return copy;
}
function saveLookbooks(state,list) {
  const trimmed=trimNullTail(list);
  const {lookbooks:old,...rest}=wardrobeState(state);
  state.tower.yard.wardrobe=trimmed.length ? {...rest,lookbooks:trimmed} : rest;
}

export function lookbooks(state,maxSlots=WARDROBE_LOOKBOOK_MAX) {
  const cap=Math.max(1,Math.min(WARDROBE_LOOKBOOK_MAX,maxSlots|0 || WARDROBE_LOOKBOOK_MAX));
  const saved=wardrobeState(state).lookbooks || [];
  return Array.from({length:cap},(_,i)=>saved[i] ? {name:saved[i].name,look:saved[i].look} : null);
}

export function recordLookbook(state,index,{name='',look=null,maxSlots=WARDROBE_LOOKBOOK_MAX}={}) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const cap=Math.max(1,Math.min(WARDROBE_LOOKBOOK_MAX,maxSlots|0 || WARDROBE_LOOKBOOK_MAX));
  if (!Number.isInteger(index) || index<0 || index>=cap) throw new Error('없는 코디 도안 칸이야.');
  const source=look || playerZoneLook(state,'guild');
  const next=normalizeLook({...source,own:false,copy:''});
  const locked=WARDROBE_PARTS.map(part=>next[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」은 아직 옷장에 없는 옷이라 도안으로 저장할 수 없어.`);
  const saved=[...(wardrobeState(state).lookbooks || [])];
  while (saved.length<=index) saved.push(null);
  const label=cleanBookName(name,saved[index]?.name || `제복 도안 ${index+1}`);
  saved[index]={name:label,look:{hat:next.hat,top:next.top,bottom:next.bottom,dye:next.dye,hatOff:next.hatOff}};
  saveLookbooks(state,saved);
  return `코디 도안 ${index+1}번 「${label}」에 차림을 적어 두었다.`;
}

export function renameLookbook(state,index,name,maxSlots=WARDROBE_LOOKBOOK_MAX) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const saved=[...(wardrobeState(state).lookbooks || [])];
  const cap=Math.max(1,Math.min(WARDROBE_LOOKBOOK_MAX,maxSlots|0 || WARDROBE_LOOKBOOK_MAX));
  if (!Number.isInteger(index) || index<0 || index>=cap || !saved[index]) throw new Error('비어 있는 코디 도안 칸이야.');
  saved[index]={...saved[index],name:cleanBookName(name,saved[index].name)};
  saveLookbooks(state,saved);
  return `코디 도안 이름을 「${saved[index].name}」으로 바꿨다.`;
}

export function clearLookbook(state,index,maxSlots=WARDROBE_LOOKBOOK_MAX) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const saved=[...(wardrobeState(state).lookbooks || [])];
  const cap=Math.max(1,Math.min(WARDROBE_LOOKBOOK_MAX,maxSlots|0 || WARDROBE_LOOKBOOK_MAX));
  if (!Number.isInteger(index) || index<0 || index>=cap || !saved[index]) throw new Error('이미 비어 있는 코디 도안 칸이야.');
  const label=saved[index].name;
  saved[index]=null;
  saveLookbooks(state,saved);
  return `「${label}」 도안을 비웠다.`;
}

// 저장한 코디 도안을 나와 동행 파티원(신뢰 80+ 동료)에게 길드·원정 유니폼으로 일괄 입힌다.
export function applyUniformLookbook(state,index,{targets=null,includePlayer=true,zone='guild',maxSlots=WARDROBE_LOOKBOOK_MAX}={}) {
  guard(state,zone);
  const list=lookbooks(state,maxSlots);
  if (!Number.isInteger(index) || index<0 || index>=list.length || !list[index]) throw new Error('먼저 코디 도안 칸에 차림을 저장해 줘.');
  const slot=list[index];
  const locked=WARDROBE_PARTS.map(part=>slot.look[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」이 옷장에 없어 입힐 수 없어.`);
  const dressed=[];
  if (includePlayer) {
    const cur=wardrobeState(state);
    wearZoneLook(state,zone,{...slot.look,head:cur.head,backhair:cur.backhair,body:cur.body});
    dressed.push('나');
  }
  const names=Array.isArray(targets) ? targets : travellingParty(state).filter(n=>n!==state?.player?.name);
  const skipped=[];
  for (const name of names) {
    if (!npcZoneAllowed(state,name,zone) || !npcDressable(state,name)) { skipped.push(name); continue; }
    dressNpcZone(state,name,zone,slot.look);
    dressed.push(name);
  }
  if (!dressed.length) throw new Error(`유니폼을 입힐 신뢰 80 이상 동료가 곁에 없어${skipped.length ? ` (${skipped.join(' · ')} 신뢰 부족)` : ''}.`);
  const note=skipped.length ? ` (${skipped.join(' · ')}은 신뢰 80 미만이라 본인 옷 유지)` : '';
  return `「${slot.name}」 유니폼을 ${dressed.join(' · ')}에게 ${zoneLabel(zone)} 차림으로 입혔다.${note}`;
}

export function clearPartyUniform(state,{targets=null,includePlayer=true,zone='guild'}={}) {
  guard(state,zone);
  const cleared=[];
  if (includePlayer && playerZoneEntry(state,zone)) {
    clearZone(state,zone);
    cleared.push('나');
  }
  const names=Array.isArray(targets) ? targets : travellingParty(state).filter(n=>n!==state?.player?.name);
  for (const name of names) {
    if (npcZoneEntry(state,name,zone) && npcZoneAllowed(state,name,zone)) {
      clearNpcZone(state,name,zone);
      cleared.push(name);
    }
  }
  if (!cleared.length) throw new Error(`따로 입혀 둔 ${zoneLabel(zone)} 차림이 없어.`);
  return `${cleared.join(' · ')}의 ${zoneLabel(zone)} 차림을 기본(「그 외」)으로 되돌렸다.`;
}
