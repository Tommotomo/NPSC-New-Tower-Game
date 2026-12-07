// 익숙한 한국식 반려동물 이름과 서양식 이름의 한글 표기. 빈도 순위가 아닌 목장용 후보 명부다.
// 서양식 후보에는 Rover·AKC의 인기 이름(Luna, Charlie, Max 등)을 함께 반영했다.
// https://www.rover.com/blog/press-release/pet-names-2026/
// https://www.akc.org/expert-advice/news/most-popular-dog-names/
const korean = `
나비 까미 별이 달이 보리 두부 초코 코코 모카 쿠키
콩이 콩콩 콩알 땅콩 호두 아몬드 밤톨 밤비 도토리 감자
고구마 옥수수 수수 조랭이 찹쌀 찰떡 인절미 백설기 경단 송편
모찌 만두 호빵 찐빵 호떡 붕어빵 꽈배기 누룽지 양갱 약과
라떼 우유 두유 크림 버터 치즈 요거트 푸딩 젤리 마카롱
솜이 솜솜 솜털 솜사탕 구름 뭉게 눈꽃 눈송이 설이 설기
순이 순둥 순돌 순심 순덕 복실 복순 복돌 복덩 복이
뭉치 몽이 몽실 뭉실 꼬미 꼬물 꼬맹 꼬순 깜이 깜돌
까망 까무 까뭉 깜냥 까치 흰둥 하양 백구 백설 소금
설탕 후추 깨비 깨순 깨돌 단추 구슬 방울 초롱 반짝
봄이 여름 가을 겨울 새봄 봄봄 봄비 햇살 해님 햇님
하늘 바다 산들 바람 노을 새벽 은하 미리내 반달 보름
달래 민들레 달맞이 수국 장미 백합 매화 목련 모란 개나리
쑥이 냉이 미나리 깻잎 상추 배추 무순 순무 토란 당근
망고 유자 자두 앵두 살구 다래 오디 머루 포도 딸기
복숭아 사과 배리 귤이 감귤 한라봉 레몬 라임 체리 멜론
해피 럭키 사랑 행복 기쁨 소망 소원 다정 다솜 소담
누리 두리 세리 토리 마루 하루 아리 아롱 다롱 두울
보송 포근 토실 통통 동글 동동 쫑이 짱구 장군 대박
봉구 덕구 달콩 별콩 강산 바둑 점박 차돌 춘식 칠복
`.trim().split(/\s+/u);

const western = `
루나 벨라 찰리 맥스 루시 데이지 몰리 롤라 새디 매기
스텔라 루비 페니 로지 릴리 소피 클로이 미아 엘리 밀리
애비 애니 그레이시 조이 포피 윌로우 올리브 헤이즐 아이비 베일리
쿠퍼 버디 테디 마일로 올리버 레오 잭 토비 루이 오스카
핀 아치 브루노 벤틀리 머피 터커 윈스턴 듀크 렉스 코디
로키 록키 스카우트 체이스 헌터 거스 샘 새미 루퍼스 행크
벤지 베니 바니 보비 빌리 프랭키 프레디 조지 해리 헨리
토미 조니 지미 제이크 잭슨 재스퍼 펠릭스 사이먼 체스터 버스터
러스티 스파키 스누피 스모키 섀도 타이거 오레오 도미노 체커 프레클
클레오 날라 심바 무파사 키아라 코부 바기라 발루 지지 피가로
미니 미키 플루토 구피 데일 칩 밤밤 페블스 스쿠비 요기
가필드 실베스터 톰 제리 튀티 펌킨 피치 피넛 허니 메이플
진저 시나몬 클로버 세이지 바질 로즈 블라섬 블루벨 페튜니아 달리아
바이올렛 라벤더 자스민 튤립 프림로즈 매그놀리아 마리골드 버터컵 페른 주니퍼
애스펀 시더 오크 오클리 포레스트 리버 레인 스카이 서니 스타
엔젤 스노우 프로스티 미스티 클라우드 실버 골디 엠버 스칼렛 브라우니
비스킷 와플 팬케이크 머핀 컵케이크 푸지 토피 캐러멜 넛메그 트러플
파이퍼 피비 퍼디타 플로라 피오나 셸비 하퍼 조시 제시 딕시
루키 루카 오티스 오지 지기 로스코 레미 말리 모건 매버릭
아틀라스 아폴로 제우스 토르 오딘 아레스 타이탄 디젤 에이스 킹
`.trim().split(/\s+/u);

export const RANCH_PET_NAMES = Object.freeze([...korean,...western]);

function hash(text) {
  let value=2166136261;
  for (const char of text) value=Math.imul(value^char.charCodeAt(0),16777619);
  value=Math.imul(value^(value>>>16),0x85ebca6b);
  value=Math.imul(value^(value>>>13),0xc2b2ae35);
  return (value^(value>>>16))>>>0;
}

// 개체 UID에서 한 번 뽑아 저장한다. 읽기·새로고침·불러오기로 다시 추첨하지 않는다.
// 먼저 사용 중인 이름을 빼므로, 서로 다른 새 식구에게 같은 이름이 붙지 않는다.
export function pickRanchName(seed,usedNames=[]) {
  const used=new Set(usedNames);
  const available=RANCH_PET_NAMES.filter(name=>!used.has(name));
  const pool=available.length ? available : RANCH_PET_NAMES;
  const ceiling=0x100000000-(0x100000000%pool.length);
  for (let attempt=0;;attempt++) {
    const value=hash(String(seed)+'/ranch-name-v1/'+attempt);
    if (value<ceiling) return pool[value%pool.length];
  }
}
