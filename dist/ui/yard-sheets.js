// 뒤뜰 통합 시트(16x32, 192×720)가 있는 NPC. 평상 찻자리 손님 그림에 쓴다(없는 사람은 모브 시트).
// characters.json의 characters(기본 몸 제외)와 같은 목록이어야 한다 — tests/yard-people.mjs가 맞춰 본다.
// head = 대기 정면 1번 프레임에서 발끝부터 정수리까지 높이(픽셀). 말풍선 높이에 쓴다.
export const YARD_SHEET_DIR = './assets/yard/character/';
export const YARD_SHEETS = Object.freeze({
  '차무연':{file:'npc-01.png',head:30},
  '사현서':{file:'npc-02.png',head:30},
  '사현우':{file:'npc-03.png',head:30},
  '원새벽':{file:'npc-04.png',head:30},
  '사공묵':{file:'npc-05.png',head:28},
  '백해든':{file:'npc-06.png',head:28},
  '위재이':{file:'npc-07.png',head:27},
  '편도아':{file:'npc-08.png',head:27},
  '단우주':{file:'npc-09.png',head:28},
  '하늘':{file:'npc-10.png',head:30},
  '남라온':{file:'npc-11.png',head:31},
  '채이레':{file:'npc-12.png',head:26},
  '도의현':{file:'npc-13.png',head:30},
  '위새봄':{file:'npc-14.png',head:27},
  '해원결':{file:'npc-15.png',head:30},
  '천태율':{file:'npc-16.png',head:28},
  '권파도':{file:'npc-17.png',head:31},
  '연혜성':{file:'npc-18.png',head:27},
  '주연호':{file:'npc-19.png',head:28},
  '태사랑':{file:'npc-20.png',head:27},
  '명이한':{file:'npc-21.png',head:28},
  '탁나비':{file:'npc-22.png',head:27},
  '남궁헌':{file:'npc-23.png',head:30},
  '강서하':{file:'npc-24.png',head:27},
  '모세':{file:'npc-25.png',head:27},
  '미리암':{file:'npc-26.png',head:27},
  '카인':{file:'npc-27.png',head:29},
  '마고':{file:'npc-r01.png',head:28},
  '도톰':{file:'npc-r04.png',head:27},
});
export function yardSheetOf(name) {
  return Object.hasOwn(YARD_SHEETS, name) ? YARD_SHEETS[name] : null;
}
