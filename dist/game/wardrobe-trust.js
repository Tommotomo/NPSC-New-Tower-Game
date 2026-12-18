// 의상실에서 쓰는 고정 인물 신뢰 표. 분리본(머리 · 몸)이 있는 27명만 다룬다.
//   신뢰 60 이상: 그 사람의 옷을 본떠 한 벌 더 지어 내가 입을 수 있다(본뜬 옷).
//   신뢰 80 이상: 그 사람에게 도감 옷을 입힐 수 있다(game/wardrobe-npc.js).
// 관계가 틀어진 상태(negative)에서는 둘 다 안 된다.
import {WARDROBE_COPY_TRUST,WARDROBE_NPC_HEADS} from './wardrobe-data.js';
import {characterAffinities} from './affinity.js';
import {companionPerkProfile} from './affinity-perks.js';

export function wardrobeTrustRows(state) {
  if (!state?.player) return [];
  const affinities=characterAffinities(state);
  return Object.keys(WARDROBE_NPC_HEADS).filter(name=>name!==state.player.name).map(name=>{
    const perk=companionPerkProfile(state,name,affinities);
    return {name,score:Number.isFinite(perk?.effectiveScore) ? perk.effectiveScore : 0,negative:Boolean(perk?.isNegative)};
  }).sort((a,b)=>b.score-a.score);
}
// 옷을 본뜰 수 있는 사람들(신뢰 높은 순).
export const copyableOutfits = state=>wardrobeTrustRows(state).filter(row=>!row.negative && row.score>=WARDROBE_COPY_TRUST);
export const canCopyOutfit = (state,name)=>copyableOutfits(state).some(row=>row.name===name);
