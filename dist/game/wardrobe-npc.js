// 안채 「의상실」: 고정 인물 옷 갈아입히기. 신뢰가 80 이상이면 관계와 상관없이 도감에 있는 옷을 입힐 수 있다.
// 저장: tower.yard.wardrobe.npcLooks = {이름: {hat, top, bottom, dye, hatOff}}. 원래 옷으로 돌리면 그 이름을 지운다.
// 겉모습만 바꾼다(옷 효과 · 장비 · 능력치와 무관). 턴 · 게임 시간 · 모델 호출 0.
import {WARDROBE_NPC_HEADS,WARDROBE_NPC_TRUST,WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';
import {normalizeLook} from './wardrobe-state.js';
import {wardrobeOpen,wardrobeState,wardrobeUnlocked} from './wardrobe.js';
import {yardBlock} from './yard.js';
import {characterAffinities} from './affinity.js';
import {companionPerkProfile} from './affinity-perks.js';
import {josa} from './cats.js';

export const npcLook = (state,name)=>{
  const looks=wardrobeState(state).npcLooks;
  return looks && Object.hasOwn(looks,name) ? looks[name] : null;
};

// 옷을 갈아입힐 수 있는 사람들. ok = 신뢰가 닿았고 관계가 틀어지지 않음. 신뢰 높은 순.
export function npcDressRoster(state) {
  if (!state?.player) return [];
  const affinities=characterAffinities(state);
  return Object.keys(WARDROBE_NPC_HEADS).filter(name=>name!==state.player.name).map(name=>{
    const perk=companionPerkProfile(state,name,affinities);
    const score=Number.isFinite(perk?.effectiveScore) ? perk.effectiveScore : 0;
    return {name,score,ok:!perk?.isNegative && score>=WARDROBE_NPC_TRUST,look:npcLook(state,name)};
  }).sort((a,b)=>b.score-a.score);
}
export const npcDressable = (state,name)=>npcDressRoster(state).some(row=>row.name===name && row.ok);

function guard(state,name) {
  if (!state?.tower?.yard || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  if (!Object.hasOwn(WARDROBE_NPC_HEADS,name)) throw new Error('옷을 갈아입힐 수 있는 건 고정 인물뿐이야.');
}
function saveLooks(state,looks) {
  const {npcLooks,...rest}=wardrobeState(state);
  state.tower.yard.wardrobe=Object.keys(looks).length ? {...rest,npcLooks:looks} : rest;
}

// 그 인물에게 그 차림을 입힐 수 있는지 살피고, 저장할 다섯 값을 돌려준다(안 되면 던진다).
export function checkNpcDress(state,name,look) {
  guard(state,name);
  const row=npcDressRoster(state).find(item=>item.name===name);
  if (!row?.ok) throw new Error(`${name}에게 옷을 입히려면 신뢰가 ${WARDROBE_NPC_TRUST} 이상이어야 해 (지금 ${row?.score ?? 0}).`);
  const next=normalizeLook(look);
  const locked=WARDROBE_PARTS.map(part=>next[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」은 아직 옷장에 없는 옷이라 거울로만 볼 수 있어.`);
  return {hat:next.hat,top:next.top,bottom:next.bottom,dye:next.dye,hatOff:next.hatOff};
}

export function dressNpc(state,name,look) {
  const entry=checkNpcDress(state,name,look);
  saveLooks(state,{...(wardrobeState(state).npcLooks || {}),[name]:entry});
  return `${name}에게 거울 앞 차림을 입혔다. 뒤뜰에서도 이 차림으로 다닌다.`;
}

export function undressNpc(state,name) {
  guard(state,name);
  const {[name]:gone,...rest}=wardrobeState(state).npcLooks || {};
  if (!gone) throw new Error(`${josa(name,'은','는')} 원래 옷을 입고 있어.`);
  saveLooks(state,rest);
  return `${josa(name,'이','가')} 원래 옷으로 갈아입었다.`;
}
