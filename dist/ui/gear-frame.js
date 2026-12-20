// 가방 · 상점 타일의 등급 표식: 등급을 이름 앞 글자만이 아니라 타일 모서리 재질로도 읽히게 한다.
// 등급 이름이 계통마다 달라서(무기 재고 · 특산 장비 · 연구 장비 · 마력석) 한 표로 묶는다.
// 0 표식 없음 · 1 무광 철 · 2 황동 · 3 금박. 색과 모양은 field-kit.css의 [data-gear-frame].
import {escapeHTML as h} from './shared.js';
import {MAX_ENHANCE_LEVEL} from '../game/equipment-enhance.js';

const FRAME_BY_TIER = new Map([
  ['기본', 0], ['일반', 0], ['하급', 0],
  ['정제', 1], ['고급', 1], ['중급', 1], ['장인', 1], ['연구', 1],
  ['희귀', 2], ['상급', 2], ['명품', 2], ['보스 연구', 2],
  ['영웅', 3], ['전설', 3], ['최상급', 3], ['특주', 3], ['아티팩트', 3],
]);
export const GEAR_FRAME_NAMES = Object.freeze(['', '무광 철', '황동', '금박']);

export function gearFrame(tier) {
  return FRAME_BY_TIER.get(String(tier ?? '').trim()) || 0;
}

/** 타일 여는 태그에 붙이는 속성. 표식이 없는 등급은 빈 글자. */
export function gearFrameAttr(tier) {
  const frame = gearFrame(tier);
  return frame ? ` data-gear-frame="${frame}"` : '';
}

/** 강화 수치를 아이콘 옆 눈금으로(+3은 세 칸). 숫자 「+N」은 이름 옆에 그대로 남는다. */
export function enhancePips(level) {
  const count = Math.max(0, Math.min(MAX_ENHANCE_LEVEL, Math.floor(Number(level) || 0)));
  return count ? `<span class="kit-enh-pips" data-pips="${h(count)}" aria-hidden="true">${'<i></i>'.repeat(count)}</span>` : '';
}
