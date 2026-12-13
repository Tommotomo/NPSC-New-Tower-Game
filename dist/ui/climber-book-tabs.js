import {annexBadgeCount} from '../game/annex.js';
import {derivedView} from '../game/derived-cache.js';

// 수첩 갈피와 장면의 바로가기에서 같은 순서와 이름을 쓴다.
export const BOOK_TABS = [
  ['status', 'I', '능력 · 장비'],
  ['job', 'II', '전직 · 강화'],
  ['quest', 'III', '인연 · 기록'],
  ['annex', 'IV', '거처 · 일기'],
  ['mail', 'V', '편지함'],
];

const TAB_ALIASES = {
  gear:'status', equip:'status', bag:'status', inventory:'status', currency:'status',
  career:'job', relations:'quest', log:'quest', home:'annex', letter:'mail', postbox:'mail',
};

/** 옛 갈피 이름(장비·가방 등)으로 불러도 새 쪽으로 보낸다. */
export function bookTab(key) {
  const mapped = TAB_ALIASES[key] || key;
  return BOOK_TABS.some(([id]) => id === mapped) ? mapped : 'status';
}

// 함께한 날을 셀 때 장기 플레이 기록을 훑으므로 같은 화면의 세 갈피가 결과를 공유한다.
export function residenceDue(state) {
  return derivedView(state, 'annex-badge', annexBadgeCount) > 0;
}
