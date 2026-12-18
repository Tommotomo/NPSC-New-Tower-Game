// 안채 「의상실」 1단계: 입은 차림(부위별 옷 · 색 · 머리 시트)을 tower.yard.wardrobe에 둔다.
// 되돌리기 · 백업 · 장면 재생성에 함께 들어간다. 창 행동은 턴 · 게임 시간 · 모델 호출 0.
import {WARDROBE_PARTS,wardrobeOutfitById} from './wardrobe-data.js';
import {initialWardrobe,normalizeLook,validWardrobe,wardrobeHasOutfit} from './wardrobe-state.js';
export {initialWardrobe,normalizeLook,validWardrobe};
import {yardBlock,yardOpen} from './yard.js';

export function wardrobeState(state) {
  const w=state?.tower?.yard?.wardrobe;
  return validWardrobe(w) ? w : initialWardrobe();
}

export const wardrobeOpen = state=>yardOpen(state);
export const wardrobeUnlocked = (state,outfitId)=>wardrobeHasOutfit(state,outfitId);

// 거울의 차림을 입는다. 아직 열리지 않은 옷이 섞여 있으면 입을 수 없다.
export function wearLook(state,look) {
  const yard=state?.tower?.yard;
  if (!yard || typeof yard!=='object' || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  const next=normalizeLook(look);
  const locked=WARDROBE_PARTS.map(part=>next[part]).filter(id=>id && !wardrobeUnlocked(state,id));
  if (locked.length) throw new Error(`「${wardrobeOutfitById.get(locked[0]).name}」은 아직 지을 수 없는 옷이라 거울로만 볼 수 있어.`);
  const {v,on,hat,top,bottom,dye,hatOff,head,backhair,body,own,...keep}=wardrobeState(state);
  yard.wardrobe={v:1,on:true,...next,...keep};
  return '거울 앞 차림으로 갈아입었다. 뒤뜰에서도 이 차림으로 다닌다.';
}

// 의상실 차림을 벗고 프로필의 「뒤뜰 스프라이트」로 돌아간다.
export function takeOffLook(state) {
  const yard=state?.tower?.yard;
  if (!yard || typeof yard!=='object' || !wardrobeOpen(state)) throw new Error('녹종의 숲(1~10층)을 공략하면 의상실이 열린다.');
  const block=yardBlock(state);
  if (block) throw new Error(block);
  yard.wardrobe={...wardrobeState(state),on:false};
  return state?.player?.yardSprite ? '의상실 차림을 벗었다. 뒤뜰에서는 프로필 그림으로 다닌다.' : '의상실 차림을 벗었다. 프로필 그림이 없어 뒤뜰에 내 캐릭터가 나오지 않는다.';
}
