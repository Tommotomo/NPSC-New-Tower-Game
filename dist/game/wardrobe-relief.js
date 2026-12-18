// 의상실 옷이 탑 통로와 바깥 마을에서 주는 효과. 탑 · 기후 모듈이 부르므로 yard.js 같은 큰 모듈을 부르지 않는다.
import {expeditionWornTop,wardrobeCollectedCount,wardrobeHasOutfit} from './wardrobe-state.js';
import {backyardDay} from './world-clock.js';

// 도감 7벌: 하루 한 번 탑 층을 지날 때 환경 피로 1을 덜어 준다. 다른 경감과 합쳐 층당 2까지.
// 물길 방수 덧옷을 입고 있으면 같은 하루 한 번으로 젖음을, 바람말 갈기 기마복이면 바람 피로를 먼저 덜어 준다.
export function wardrobePassageRelief(state,exposure,usedSoFar=0) {
  if (!exposure || usedSoFar>=2) return '';
  const w=state?.tower?.yard?.wardrobe;
  if (!w || typeof w!=='object') return '';
  const today=backyardDay(state.clock);
  if (w.reliefDay===today) return '';
  const worn=expeditionWornTop(state);
  const cape=worn==='rain-cape' && wardrobeHasOutfit(state,'rain-cape');
  const rider=worn==='windmane-rider' && wardrobeHasOutfit(state,'windmane-rider');
  let text='';
  if (cape && exposure.wet>0) {
    exposure.wet-=1;
    text='물길 방수 덧옷 · 젖음 −1';
  } else if (rider && exposure.wind>0) {
    exposure.wind-=1;
    text='바람말 갈기 기마복 · 바람 피로 −1';
  } else if (wardrobeCollectedCount(state)>=7 && exposure.fatigue>0) {
    exposure.fatigue-=1;
    text='원정 옷매무새 · 환경 피로 −1';
  }
  if (text) w.reliefDay=today;
  return text;
}

// 펠트 채집 조끼: 입고 탑 층에 들어서면 하루 한 번 다음 채집 · 탐색 판정에 쓸 집중(+1)을 준비해 준다.
export function wardrobeFocusBoost(state) {
  const w=state?.tower?.yard?.wardrobe;
  if (!w || typeof w!=='object' || expeditionWornTop(state)!=='felt-vest' || !wardrobeHasOutfit(state,'felt-vest')) return '';
  if (!state.field || state.field.focused) return '';
  const today=backyardDay(state.clock);
  if (w.focusDay===today) return '';
  state.field.focused=true;
  w.focusDay=today;
  return '펠트 채집 조끼 · 다음 판정 집중 +1';
}
