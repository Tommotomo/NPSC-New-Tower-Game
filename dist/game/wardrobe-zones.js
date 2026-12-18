// 안채 「의상실」: 곳마다 다른 차림. 안채 · 뒤뜰 · 그 외 세 곳의 차림을 따로 정한다(나와 내 동거인만).
//   그 외 = 기본 차림(지금까지의 차림 그대로: 나는 wardrobe의 기본 값 · 통짜 그림, 인물은 npcLooks).
//   안채 · 뒤뜰 = 따로 정하지 않으면 「그 외」를 따른다. 정하면 그곳에서만 그 차림으로 나온다.
// 저장(고른 칸만 생긴다):
//   wardrobe.zones    = {house|yard: {on:true, hat, top, bottom, dye, hatOff[, own]} | {on:false[, full:보관함 칸]}}
//   wardrobe.npcZones = {이름: {house|yard: {hat, top, bottom, dye, hatOff} | {own:true}}}   (own = 그곳에서는 본인 옷)
// 옷 효과(기후 방호 · 피로 완화 등)는 「그 외」 차림 기준 그대로다. 턴 · 게임 시간 · 모델 호출 0.
import {WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';
import {normalizeLook} from './wardrobe-state.js';
import {checkCopy,fullSheets,keepFullSheets,wardrobeOpen,wardrobeState,wardrobeUnlocked} from './wardrobe.js';
import {checkNpcDress,npcLook} from './wardrobe-npc.js';
import {yardBlock,yardHome} from './yard.js';
import {josa} from './cats.js';

export const WARDROBE_ZONES = Object.freeze([
  Object.freeze({id:'other',label:'그 외'}),Object.freeze({id:'house',label:'안채'}),Object.freeze({id:'yard',label:'뒤뜰'}),
]);
export const zoneLabel = id=>WARDROBE_ZONES.find(zone=>zone.id===id)?.label || '그 외';
const own = zone=>zone==='house' || zone==='yard';        // 따로 정할 수 있는 곳
const HOUSE_PLACES = new Set(['kitchen','lab','wardrobe']);
const YARD_PLACES = new Set(['cat','dog','ranch']);
// 맵(사람이 돌아다니는 곳) → 차림 구역. 별채 등 나머지는 「그 외」.
export const zoneOfPlace = place=>HOUSE_PLACES.has(place) ? 'house' : YARD_PLACES.has(place) ? 'yard' : 'other';

function guard(state,zone) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  if (!own(zone)) throw new Error('따로 정할 수 있는 곳은 안채와 뒤뜰이야.');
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

// ---------------------------------------------------------------- 동거인
export const zoneMate = state=>yardHome(state).mate || '';
export const npcZoneEntry = (state,name,zone)=>{
  const zones=own(zone) ? wardrobeState(state).npcZones?.[name] : null;
  return zones && Object.hasOwn(zones,zone) ? zones[zone] : null;
};
// 그곳에서 그 인물이 입는 차림(null = 본인 옷). 곳마다 다른 차림은 지금 동거인일 때만 쓰인다.
export function npcZoneLook(state,name,zone) {
  const entry=name && name===zoneMate(state) ? npcZoneEntry(state,name,zone) : null;
  if (!entry) return npcLook(state,name);
  return entry.own ? null : entry;
}
function saveNpcZones(state,name,zones) {
  const {npcZones:old,...rest}=wardrobeState(state);
  const {[name]:gone,...others}=old || {};
  const all=Object.keys(zones).length ? {...others,[name]:zones} : others;
  state.tower.yard.wardrobe=Object.keys(all).length ? {...rest,npcZones:all} : rest;
}
function mateGuard(state,name,zone) {
  guard(state,zone);
  if (!name || name!==zoneMate(state)) throw new Error('곳마다 다른 차림은 나와 동거인만 정할 수 있어.');
}
// look = null이면 그곳에서는 본인 옷.
export function dressNpcZone(state,name,zone,look) {
  mateGuard(state,name,zone);
  const entry=look ? checkNpcDress(state,name,look) : (checkNpcDress(state,name,{}),{own:true});
  saveNpcZones(state,name,{...(wardrobeState(state).npcZones?.[name] || {}),[zone]:entry});
  return look ? `${name}에게 ${zoneLabel(zone)}에서 입을 차림을 입혔다.` : `${josa(name,'은','는')} ${zoneLabel(zone)}에서 본인 옷을 입는다.`;
}
export function clearNpcZone(state,name,zone) {
  mateGuard(state,name,zone);
  const {[zone]:gone,...rest}=wardrobeState(state).npcZones?.[name] || {};
  if (!gone) throw new Error(`${josa(zoneLabel(zone),'은','는')} 이미 「그 외」 차림을 따르고 있어.`);
  saveNpcZones(state,name,rest);
  return `${name}도 ${zoneLabel(zone)}에서 「그 외」 차림으로 다닌다.`;
}
