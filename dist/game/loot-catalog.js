// 탑 물품 사양(tower-db.js의 towerItemSpec)을 순환 참조 없이 빌려 쓰는 창구.
// tower-db.js는 원정·주민·뒤뜰 모듈과 서로 물려 있어, 길드처럼 일찍 불리는 모듈이 직접 가져오면 불러오는 순서가 꼬인다.
// tower-db.js가 다 읽힌 뒤 여기에 조회 함수를 올려 두고, 다른 모듈은 실행할 때 이 창구로 묻는다.
let lookup = null;

export function registerLootSpec(fn) {
  lookup = typeof fn === 'function' ? fn : null;
}

export const lootSpecByName = name => lookup ? lookup(name) : null;
