// 안채 「의상실」 1단계: 입은 차림(부위별 옷 · 색 · 머리 시트)을 tower.yard.wardrobe에 둔다.
// 되돌리기 · 백업 · 장면 재생성에 함께 들어간다. 창 행동은 턴 · 게임 시간 · 모델 호출 0.
import {WARDROBE_COPY_TRUST,WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';
import {WARDROBE_FULL_MAX,WARDROBE_FULL_NAME_MAX,initialWardrobe,normalizeLook,validWardrobe,wardrobeHasOutfit} from './wardrobe-state.js';
export {WARDROBE_FULL_MAX,WARDROBE_FULL_NAME_MAX};
export {initialWardrobe,normalizeLook,validWardrobe};
import {yardBlock,yardOpen} from './yard.js';
import {canCopyOutfit} from './wardrobe-trust.js';
import {readYardSprite} from './player-profile.js';

export function wardrobeState(state) {
  const w=state?.tower?.yard?.wardrobe;
  return validWardrobe(w) ? w : initialWardrobe();
}

export const wardrobeOpen = state=>yardOpen(state);
export const wardrobeUnlocked = (state,outfitId)=>wardrobeHasOutfit(state,outfitId);

// 본뜬 옷을 입으려면 그 사람과의 신뢰가 닿아 있어야 한다. 이미 지어 입고 있는 옷(그 외 · 안채 · 뒤뜰 어디든)은 신뢰가 내려가도 계속 입을 수 있다.
export function checkCopy(state,look) {
  if (!look.copy) return;
  const w=wardrobeState(state);
  const worn=w.copy===look.copy || Object.values(w.zones || {}).some(entry=>entry.copy===look.copy);
  if (!worn && !canCopyOutfit(state,look.copy)) throw new Error(`${look.copy}의 옷을 본뜨려면 신뢰가 ${WARDROBE_COPY_TRUST} 이상이어야 해.`);
}

// 거울의 차림을 입는다. 아직 열리지 않은 옷이 섞여 있으면 입을 수 없다.
export function wearLook(state,look) {
  const yard=state?.tower?.yard;
  if (!yard || typeof yard!=='object' || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const next=normalizeLook(look);
  const locked=WARDROBE_PARTS.map(part=>next[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」은 아직 지을 수 없는 옷이라 거울로만 볼 수 있어.`);
  checkCopy(state,next);
  const {v,on,hat,top,bottom,dye,hatOff,head,backhair,body,own,copy,...keep}=wardrobeState(state);
  yard.wardrobe={v:1,on:true,...next,...keep};
  return '거울 앞 차림으로 갈아입었다. 뒤뜰에서도 이 차림으로 다닌다.';
}

// 의상실 차림을 벗고 통짜 그림(player.yardSprite)으로 돌아간다.
export function takeOffLook(state) {
  const yard=state?.tower?.yard;
  if (!yard || typeof yard!=='object' || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  yard.wardrobe={...wardrobeState(state),on:false};
  return state?.player?.yardSprite ? '의상실 차림을 벗었다. 뒤뜰에서는 통짜 그림으로 다닌다.' : '의상실 차림을 벗었다. 통짜 그림이 없어 뒤뜰에 내 캐릭터가 나오지 않는다.';
}

// ---------------------------------------------------------------- 통짜 그림 보관함
// 통짜 그림 = 머리와 옷이 한 장인 전신 시트. 이름과 함께 최대 6벌을 보관하고, 그중 한 장을 골라 다닌다.
// 지금 쓰는 한 장은 player.yardSprite(예전 프로필 편집의 「뒤뜰 스프라이트」 자리)이고, 보관함은 wardrobe.fulls다.
// 예전 저장에서 player.yardSprite만 있는 그림은 보관함 첫 칸으로 보이고, 보관함을 한 번 고치면 그대로 옮겨 적힌다.
const FULL_DEFAULT_NAME = '통짜 그림';
const fullName = (name,fallback)=>{
  const text=[...String(name ?? '').replace(/[\u0000-\u001f\u007f]/gu,' ').trim()].slice(0,WARDROBE_FULL_NAME_MAX).join('').trim();
  return text || fallback;
};
const activeFull = state=>typeof state?.player?.yardSprite==='string' ? state.player.yardSprite : '';
export function fullSheets(state) {
  const active=activeFull(state);
  const saved=wardrobeState(state).fulls;
  const list=Array.isArray(saved) ? saved.map(slot=>({name:slot.name,src:slot.src})) : [];
  if (active && !list.some(slot=>slot.src===active)) list.unshift({name:FULL_DEFAULT_NAME,src:active});
  return list.slice(0,WARDROBE_FULL_MAX).map(slot=>({...slot,active:slot.src===active}));
}
function fullGuard(state) {
  if (!state?.player || !state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
}
function saveFulls(state,list) {
  const {fulls,...rest}=wardrobeState(state);
  state.tower.yard.wardrobe=list.length ? {...rest,fulls:list.map(slot=>({name:slot.name,src:slot.src}))} : rest;
}
// 보관함을 지금 보이는 그대로 저장에 옮겨 적는다(예전 저장의 그림이 첫 칸으로 굳는다). 칸 번호를 기억해야 할 때 먼저 부른다.
export function keepFullSheets(state) { saveFulls(state,fullSheets(state)); }
function fullAt(state,index) {
  const list=fullSheets(state);
  if (!Number.isInteger(index) || index<0 || index>=list.length) throw new Error('보관함에 없는 칸이야.');
  return list;
}
// 새 칸에 올린다. 등록하는 일이라 탑 안에서도 되고, 올리자마자 저장된다. 다니는 그림이 없었으면 이 그림으로 다닌다.
export function addFullSheet(state,value,name='') {
  fullGuard(state);
  let src='';
  try { src=readYardSprite(value); } catch { src=''; }
  if (!src) throw new Error('통짜 그림은 192×720 통합 시트(PNG)만 받는다. 300KB 아래로 줄여서 올려 줘.');
  const list=fullSheets(state);
  if (list.some(slot=>slot.src===src)) throw new Error('이미 보관함에 있는 그림이야.');
  if (list.length>=WARDROBE_FULL_MAX) throw new Error(`통짜 그림 보관함은 ${WARDROBE_FULL_MAX}칸까지야. 안 쓰는 칸을 비우고 올려 줘.`);
  const label=fullName(name,`${FULL_DEFAULT_NAME} ${list.length+1}`);
  list.push({name:label,src});
  saveFulls(state,list);
  if (!activeFull(state)) { state.player.yardSprite=src; return `「${label}」을 보관함에 넣었다. 뒤뜰에서 이 그림으로 다닌다.`; }
  return `「${label}」을 보관함에 넣었다.`;
}
export function renameFullSheet(state,index,name) {
  fullGuard(state);
  const list=fullAt(state,index);
  list[index].name=fullName(name,list[index].name);
  saveFulls(state,list);
  return `칸 이름을 「${list[index].name}」으로 바꿨다.`;
}
// 칸을 비운다. 다니던 그림을 비우면 통짜 그림 없이 남는다(의상실 차림을 입기 전에는 뒤뜰에 나오지 않는다).
export function removeFullSheet(state,index) {
  fullGuard(state);
  const list=fullAt(state,index);
  const [gone]=list.splice(index,1);
  saveFulls(state,list);
  // 곳마다 정한 차림이 이 칸을 가리키고 있었으면 그곳은 「그 외」를 따르게 하고, 뒤 칸 번호는 하나씩 당긴다.
  const w=wardrobeState(state);
  if (w.zones) {
    const zones={};
    for (const [zone,entry] of Object.entries(w.zones)) {
      if (entry.on || !Number.isInteger(entry.full)) zones[zone]=entry;
      else if (entry.full!==index) zones[zone]={...entry,full:entry.full>index ? entry.full-1 : entry.full};
    }
    const {zones:old,...rest}=w;
    state.tower.yard.wardrobe=Object.keys(zones).length ? {...rest,zones} : rest;
  }
  if (!gone.active) return `「${gone.name}」 칸을 비웠다.`;
  delete state.player.yardSprite;
  return wardrobeState(state).on ? `「${gone.name}」 칸을 비웠다.` : `「${gone.name}」 칸을 비웠다. 다른 그림을 고르거나 의상실 차림을 입기 전에는 뒤뜰에 내 캐릭터가 나오지 않는다.`;
}
// 보관한 그림으로 다닌다(의상실 차림은 벗는다). 옷을 갈아입는 일이라 탑 안 · 장면 중에는 막힌다.
export function wearFullSheet(state,index) {
  fullGuard(state);
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const list=fullAt(state,index);
  saveFulls(state,list);
  state.player.yardSprite=list[index].src;
  state.tower.yard.wardrobe={...wardrobeState(state),on:false};
  return `「${list[index].name}」으로 갈아입었다. 뒤뜰에서도 이 그림으로 다닌다.`;
}
