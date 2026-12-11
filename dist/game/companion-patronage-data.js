// 동료 심화 후원 (1순위 · v2 충돌 0% 순수 생활 RP · 수집 · 기념품)
// - 전투 스펙(companion-equipment.js / party-health.js), 독립 성장(npc-progression.js),
//   호감·신뢰 상승 및 의식 선물(affinity.js / gift-system.js)과 전혀 겹치지 않도록
//   가격 상수와 28명 고정 인물 고유 생활 애장품·숙원 프로젝트 데이터를 한곳에 모은다.
// - 가격 기준선: 실제 플레이 페이스(1,700턴 ≈ 금화 1닢 = 100은화) 기준 2.5은화 ~ 11은화.

export const PATRONAGE_PRICES = Object.freeze({
  keepsakeTiers: Object.freeze([300, 600, 1100]), // 1단계 3은화 · 2단계 6은화 · 3단계 11은화
  engraving: 250,                                  // 맞춤 각인 증표 2은화 50동화
  album: 500,                                      // 「우리의 여정」 양장 화첩 5은화
});

// 신뢰/호감도 역방향 해금 조건: 돈으로 호감도를 사는 대신 친해진 동료에게 보답한다.
export const KEEPSAKE_MIN_SCORES = Object.freeze([30, 60, 90]);
export const KEEPSAKE_STAGE_LABELS = Object.freeze(['동료 30+', '친구 60+', '절친 90+ / 연인+']);
export const PROJECT_MIN_SCORE = 30;
export const ALBUM_MIN_SCORE = 10;
export const MAX_ENGRAVING_LENGTH = 60;

export const COMPANION_PATRONAGE_DATA = Object.freeze({
  '차무연': {
    keepsake: {
      name: '선장의 항해일지 가죽함과 뜨개 바구니',
      decorName: '무연의 황동 갑판 등불',
      tiers: ['방수 기름종이 항해일지 덮개', '선실용 묵직한 털실 뜨개 바구니', '명장 황동 갑판 보온 등불 완성'],
      quotes: [
        '“비바람 쳐도 일지가 젖을 일은 없겠네. 눈썰미가 제법이야, 고맙다.”',
        '“아, 이 바구니 깊이가 딱이네. 다음 정박 때 애들 양말 한 켤레 더 떠 놔야겠다.”',
        '“이 등불 하나면 밤안개 낀 돛대 아래도 제 집 같아. 네가 챙겨 준 거니 갑판 제일 잘 보이는 데 걸어 두지.”',
      ],
      prompt: '등반자가 마련해 준 방수 항해일지 덮개와 선실 뜨개 바구니, 황동 등불을 애지중지 쓴다',
    },
    project: {
      id: 'proj.chamuyeon',
      title: '돛승강기 하층 대기소 난로 · 여벌 담요 보급',
      cost: 800,
      summary: '바람 센 돛승강기 승강장 대기소에 난로와 두툼한 여벌 담요를 비치한다.',
      rewardName: '선장의 황동 호각',
      quote: '“승객들 발 시린 게 제일 걸렸는데 네 덕분에 속이 다 시원하다. 바다 냄새 그리우면 이 호각 한 번 불어.”',
      prompt: '등반자의 후원으로 돛승강기 대기소에 난로와 담요가 갖춰진 일을 호탕하게 기억한다',
    },
  },
  '사현서': {
    keepsake: {
      name: '호위 검사의 교대 회중시계와 방염 손수건',
      decorName: '현서의 황동 교대 일지함',
      tiers: ['열막이 손수건과 가죽 보관함', '야간 교대용 야광 회중시계', '명장 황동 교대 일지함 완성'],
      quotes: [
        '“손수건 천이 질기고 열도 잘 막아 주네. 교대 마치고 땀 닦기 딱 좋다. 고맙다.”',
        '“어두운 층계에서도 초침이 또렷하군. 이제 시각 확인할 때마다 네 생각이 나겠어.”',
        '“내 이름까지 단정히 새겨 줬군. 네가 챙겨 준 물건이니 끝까지 곁에 두지.”',
      ],
      prompt: '등반자가 맞춰 준 야광 교대 회중시계와 방염 손수건, 황동 일지함을 늘 품에 지니고 다닌다',
    },
    project: {
      id: 'proj.sahyeonseo',
      title: '승강로 호위대 신호등 · 방염 천막 보급',
      cost: 800,
      summary: '야간 교대 호위대와 승객 대기소에 방염 천막과 비상 신호등을 비치한다.',
      rewardName: '황동 호위 호루라기',
      quote: '“내 몫만 챙기지 말고 승객들 자리부터 튼튼해졌으니 됐다. 위험하면 이 호루라기부터 불어.”',
      prompt: '등반자의 후원으로 승강로 호위대 천막과 비상 신호등이 갖춰진 일을 든든히 기억한다',
    },
  },
  '사현우': {
    keepsake: {
      name: '교량공의 제도판 가방과 보온 손난로',
      decorName: '현우의 흑단 목재 제도함',
      tiers: ['방습 캔버스 도면 말통', '손 시릴 때 쥐는 황동 보온 손난로', '명장 흑단 목재 제도함 완성'],
      quotes: [
        '“도면 모서리가 구겨지지 않아서 좋아요⋯. 형한테도 보여 주고 싶네요. 고맙습니다.”',
        '“작업 끝나고 손 녹일 때 딱 따뜻해요. 이런 세심한 건 처음 받아 봐요.”',
        '“칸마다 제 자와 연필이 딱 맞게 들어가네요. 오래오래 아껴서 쓰겠습니다.”',
      ],
      prompt: '등반자가 챙겨 준 방습 도면 말통과 황동 손난로, 흑단 제도함을 소중히 들고 다닌다',
    },
    project: {
      id: 'proj.sahyeonwoo',
      title: '임시 얼음 다리 보행자 미끄럼 방지 짚단 · 표지등 설치',
      cost: 700,
      summary: '건너는 주민이 미끄러지지 않도록 다리 초입마다 짚단과 표지등을 놓는다.',
      rewardName: '눈결정 모양 황동 문진',
      quote: '“이제 어린아이나 짐 진 분도 안심하고 건너시더라고요. 책상 종이 날리지 않게 이 문진 올려 두세요.”',
      prompt: '등반자의 후원으로 임시 다리마다 미끄럼 방지와 표지등이 놓인 일을 조용히 기뻐한다',
    },
  },
  '원새벽': {
    keepsake: {
      name: '길잡이의 우편 파우치와 계절 사탕통',
      decorName: '새벽의 가죽 배달 수첩함',
      tiers: ['비 안 새는 왁스 코팅 우편 주머니', '층마다 나눠 먹을 주석 사탕통', '명장 각인 가죽 배달 수첩함 완성'],
      quotes: [
        '“우와, 편지 봉투가 비에 번질 일 없겠는데요! 달릴 때도 어깨에 착 감겨요!”',
        '“오, 사탕통 딸각거리는 소리 좋다! 다음 배달 길에 반은 등반자님 몫으로 남겨 둘게요!”',
        '“수첩함까지 이렇게 멋지게 맞춰 주시다니⋯ 이거 들고 다니면 어떤 골목도 안 헤맬 것 같아요!”',
      ],
      prompt: '등반자가 맞춰 준 왁스 우편 주머니와 주석 사탕통을 메고 경쾌하게 길을 누빈다',
    },
    project: {
      id: 'proj.wonsaebyeok',
      title: '하층 골목 그림 주소판 · 비 가림 우체통 정비',
      cost: 600,
      summary: '글을 모르는 주민도 집을 찾기 쉽도록 그림 주소판과 비 가림 우체통을 세운다.',
      rewardName: '붉은 밀랍 우편 인장',
      quote: '“우편 못 받던 할머니가 그림 문패 보고 활짝 웃으셨어요! 이 인장은 등반자님 전용으로 챙겨 왔어요.”',
      prompt: '등반자의 후원으로 골목마다 그림 주소판과 우체통이 세워진 일을 자랑스럽게 여긴다',
    },
  },
  '사공묵': {
    keepsake: {
      name: '기사의 작은 화분 받침과 여행 주전자',
      decorName: '묵의 철제 야영 다관',
      tiers: ['창가 화분용 배수 도자기 받침', '야영 불씨에 올리는 무쇠 주전자', '명장 수제 화분 선반과 보온 찻잔 완성'],
      quotes: [
        '“허허, 내 작은 화분이 번듯한 자리를 얻었구먼. 잎사귀도 더 푸르러질 테지.”',
        '“먼 길 끝나고 끓여 마시는 차 맛이 배는 깊어졌네. 고맙네, 벗이여.”',
        '“긴 세월 떠돌며 이런 호사를 누릴 줄이야. 자네와 나누는 차 한 잔이 제일 값지다네.”',
      ],
      prompt: '등반자가 선물한 도자기 화분 받침과 무쇠 야영 주전자로 느긋하게 차를 끓인다',
    },
    project: {
      id: 'proj.sagongmuk',
      title: '피난 행렬 쉼터 식수통 · 천막 의자 마련',
      cost: 800,
      summary: '길 위 피난민과 노약자가 잠시 숨을 돌릴 수 있는 식수통과 접이식 의자를 마련한다.',
      rewardName: '마른 잎이 담긴 유리 책갈피',
      quote: '“지친 이들이 잠시라도 다리를 뻗고 물 한 모금 마시더군. 이 책갈피는 내가 아끼던 화분 첫 잎일세.”',
      prompt: '등반자의 후원으로 피난 행렬 쉼터에 식수와 자리가 마련된 일을 깊이 감사한다',
    },
  },
  '백해든': {
    keepsake: {
      name: '대장장이의 분필 눈금통과 작업 앞치마',
      decorName: '해든의 황동 정밀 캘리퍼스 함',
      tiers: ['분필·줄자 정리 황동 허리통', '불똥 막는 두툼한 가죽 공방 앞치마', '명장 황동 정밀 계측기 보관함 완성'],
      quotes: [
        '“도구가 손에 바로 잡히니 작업 속도가 다릅니다. 실용적인 선물, 감사드립니다.”',
        '“가죽 결이 단단하고 어깨끈이 편하군요. 하루 종일 서 있어도 덜 피곤하겠습니다.”',
        '“정밀 계측기까지 제자리를 찾았습니다. 귀한 마음을 공방에 오래 남겨 두겠습니다.”',
      ],
      prompt: '등반자가 맞춰 준 황동 분필통과 가죽 앞치마를 걸치고 묵묵히 공방을 가꾼다',
    },
    project: {
      id: 'proj.baekhaedeun',
      title: '노을쇠 견습공 공구 대여함 · 환기 창문 보수',
      cost: 900,
      summary: '어린 견습공들이 안전하게 일할 수 있도록 기본 공구 세트와 대장간 환기창을 정비한다.',
      rewardName: '단조 철제 열쇠고리',
      quote: '“연기가 빠지니 견습들 기침이 멎었습니다. 제가 직접 두드려 마감한 열쇠고리입니다. 받아 주십시오.”',
      prompt: '등반자의 후원으로 공방 환기창과 견습공 공구함이 정비된 일을 든든하게 여긴다',
    },
  },
  '위재이': {
    keepsake: {
      name: '호위의 방수 기록첩과 야간 보온 플라스크',
      decorName: '재이의 은장 술잔과 회중 주병',
      tiers: ['속기용 튼튼한 방수 포켓 수첩', '추운 밤 몸 녹이는 은장 보온 주병', '명장 가죽 케이스 고급 필기·휴식 세트 완성'],
      quotes: [
        '“오, 종이가 빳빳해서 서서 적기 딱이네! 센스 있는걸?”',
        '“하, 밤샘 호위할 때 이거 한 모금이면 살지. 아껴 두고 마실게.”',
        '“이 정도면 귀족 납품품 부럽지 않은데? 네 안목 하나는 인정해 줘야겠어.”',
      ],
      prompt: '등반자가 맞춰 준 방수 수첩과 은장 보온 주병을 품에 챙기고 다닌다',
    },
    project: {
      id: 'proj.wijaei',
      title: '유물 운송로 야간 횃불대 · 비상 수리함 배치',
      cost: 750,
      summary: '운송 마차가 지나가는 어두운 길목에 횃불대와 바퀴 비상 수리함을 세운다.',
      rewardName: '황동 나침반 참',
      quote: '“길목이 환해지니 운송 사고가 반으로 줄었어. 보답으로 챙긴 나침반이야, 길 잃지 말고 잘 갖고 다녀.”',
      prompt: '등반자의 후원으로 유물 운송로에 횃불대와 비상 수리함이 놓인 일을 흐뭇해한다',
    },
  },
  '편도아': {
    keepsake: {
      name: '직공의 실타래 상자와 보드라운 손목 쿠션',
      decorName: '도아의 자수 실타래 장식함',
      tiers: ['엉킴 방지 호두나무 실타래 상자', '손목 피로를 덜어 주는 양모 바느질 쿠션', '명장 자개 장식 직조 도구함 완성'],
      quotes: [
        '“실이 엉키지 않고 가지런히 풀립니다. ⋯마음 써 주셔서 감사합니다.”',
        '“손목이 한결 편합니다. 밤늦게 천막을 기울 때도 덜 아플 것 같습니다.”',
        '“이런 고운 도구함은 처음입니다. 소중히 닦아 가며 오래 쓰겠습니다.”',
      ],
      prompt: '등반자가 마련해 준 호두나무 실타래 상자와 자개 도구함을 조심스레 다룬다',
    },
    project: {
      id: 'proj.pyeondoa',
      title: '장터 노점 방풍 천막 · 어두운 골목 방한 커튼 지원',
      cost: 700,
      summary: '추위에 떨던 장터 상인들과 골목 입구에 든든한 방풍 천막과 커튼을 둘러 준다.',
      rewardName: '매듭 자수 손수건',
      quote: '“바람이 잦아들어 다들 따뜻해하셨습니다. 보답으로 한 땀씩 매듭을 넣어 두었습니다. 받아 주십시오.”',
      prompt: '등반자의 후원으로 장터 방풍 천막이 마련된 일을 조용히 감사하게 기억한다',
    },
  },
  '단우주': {
    keepsake: {
      name: '지도공의 접이식 제도판과 다색 잉크병 세트',
      decorName: '우주의 유리 제도 잉크병 진열대',
      tiers: ['주머니에 쏙 들어가는 접이식 나침 자', '번짐 없는 4색 방수 지도 잉크 세트', '명장 가죽 지도첩과 황동 제도 컴퍼스 완성'],
      quotes: [
        '“야, 이 자 눈금 엄청 정확하네. 어디서 구했어? 고맙게 잘 쓸게.”',
        '“색깔별로 길목 표시하니까 한눈에 딱 들어와. 이제 국숫집 위치도 안 헷갈리겠네.”',
        '“이 지도첩 다 채울 때까지 같이 걸어야 한다? 약속한 거다.”',
      ],
      prompt: '등반자가 선물한 4색 방수 잉크와 가죽 지도첩에 새 길목을 꼼꼼히 기록한다',
    },
    project: {
      id: 'proj.danuju',
      title: '초행 등반자용 무료 하층 우회로 안내도 인쇄',
      cost: 650,
      summary: '처음 탑을 오르는 이들이 길을 잃지 않도록 우회로와 대피처 지도를 찍어 나눠 준다.',
      rewardName: '축소판 손그림 층간 지도',
      quote: '“접수대에 꽂아 둔 지도가 하루 만에 동났대. 초판 첫 장에 네 이름도 귀퉁이에 적어 뒀어. 가져.”',
      prompt: '등반자의 후원으로 초행자용 우회로 안내도가 인쇄·배포된 일을 뿌듯하게 기억한다',
    },
  },
  '하늘': {
    keepsake: {
      name: '순례자의 압화 기록첩과 은은한 향초함',
      decorName: '하늘의 유리 별빛 향초등',
      tiers: ['꽃잎을 눌러 말리는 한지 압화 수첩', '잠들기 전 마음을 가라앉히는 밀랍 향초함', '명장 스테인드글라스 별빛 향초등 완성'],
      quotes: [
        '“⋯길에서 주운 잎사귀를 여기에 끼워 둘게요. 고마워요.”',
        '“향이 참 잔잔하네요. 오늘은 꿈자리가 덜 어지러울 것 같아요.”',
        '“유리 너머로 번지는 빛이⋯ 당신이랑 같이 걸었던 길 같아요. 소중히 간직할게요.”',
      ],
      prompt: '등반자가 맞춰 준 한지 압화 수첩과 별빛 향초등을 고요히 아낀다',
    },
    project: {
      id: 'proj.haneul',
      title: '순례자 쉼터 유리 풍경 · 따뜻한 찻물 자리 마련',
      cost: 600,
      summary: '지친 순례자들이 발걸음을 멈추고 차를 마시며 쉬어 갈 작은 찻자리를 꾸민다.',
      rewardName: '압화 들꽃 유리 펜던트',
      quote: '“바람 불 때마다 풍경 소리가 들려서, 길 잃은 분들도 금방 찾아오세요. 이 꽃잎은 당신께 드릴게요.”',
      prompt: '등반자의 후원으로 순례자 쉼터에 풍경과 찻자리가 마련된 일을 따뜻하게 기억한다',
    },
  },
  '남라온': {
    keepsake: {
      name: '공방의 태엽새 관찰 공구함',
      decorName: '라온의 자동 귀환 모형 태엽새',
      tiers: ['경량 합금 모형 날개 정리함', '야간 스케치용 광학 수정 확대경', '자동 귀환 미니어처 태엽새 완성'],
      quotes: [
        '“우와, 부품 칸이 딱 맞게 나뉘어 있네요! 이제 작은 나사 잃어버릴 일 없겠어요!”',
        '“수정 확대경 초점이 기가 막혀요! 어두운 곳에서도 도면이 선명하게 보여요!”',
        '“이 작은 태엽새는 바람이 불어도 제 손으로 돌아온대요! 최고예요!”',
      ],
      prompt: '등반자가 마련해 준 수정 확대경과 미니어처 태엽새 공구함을 애지중지 다룬다',
    },
    project: {
      id: 'proj.namraon',
      title: '신형 정찰 태엽새 시제품 공방 지원',
      cost: 800,
      summary: '신형 태엽새 시제품 제작에 필요한 정밀 기어와 예비 수정판을 지원한다.',
      rewardName: '미니어처 황동 태엽새',
      quote: '“드디어 시제품 첫 비행 성공했어요! 작은 동생 새 하나 따로 만들었으니까 책상에 올려 두세요!”',
      prompt: '등반자의 후원으로 신형 태엽새 시제품 비행에 성공한 일을 기쁘게 기억한다',
    },
  },
  '채이레': {
    keepsake: {
      name: '감정인의 루페 보관함과 밀랍 포장지 세트',
      decorName: '이레의 흑단 감정 확대경 세트',
      tiers: ['융 천으로 감싼 황동 확대경 보관함', '달콤한 간식까지 싸 두는 고급 밀랍 포장지 함', '명장 흑단 목재 보석·유물 감정함 완성'],
      quotes: [
        '“렌즈에 흠집이 나지 않도록 융을 댔군. 제법 신경 썼다.”',
        '“⋯밀랍 종이까지 챙겨 왔느냐. 좋다, 다음번엔 네 몫 과자도 여기에 싸 주마.”',
        '“이 정도 세공이면 감정할 물건보다 상자가 더 값지겠구나. 잘 간직하겠다.”',
      ],
      prompt: '등반자가 맞춰 준 융 보관함과 흑단 감정함을 품격 있게 사용한다',
    },
    project: {
      id: 'proj.chaeire',
      title: '유물 감정 무료 상담일 · 위조품 주의 안내서 발간',
      cost: 900,
      summary: '초보 등반자들이 가짜 유물에 속지 않도록 무료 감정일과 안내 소책자를 연다.',
      rewardName: '자수정 결 감정석',
      quote: '“속아서 울상 짓던 애송이들이 한결 똑똑해졌더군. 맑은 원석 하나 골라 두었다, 받거라.”',
      prompt: '등반자의 후원으로 무료 감정 상담일과 안내서가 마련된 일을 은근히 자랑스러워한다',
    },
  },
  '도의현': {
    keepsake: {
      name: '인양사의 매듭 끈 정리함과 손등잔',
      decorName: '의현의 바람막이 황동 손등잔',
      tiers: ['젖은 로프 관리용 기름 먹인 천 가방', '안개 뚫는 바람막이 황동 손등잔', '명장 수제 보온 목도리와 인양 기록함 완성'],
      quotes: [
        '“밧줄이 금세 마르네요⋯. 손도 덜 거칠어지겠어요. 고맙습니다.”',
        '“바람이 세도 불꽃이 안 꺼지네요. 어두운 절벽 아래가 덜 무서울 것 같아요.”',
        '“저 같은 사람한테 이렇게 따뜻한 걸 주시다니⋯. 잊지 않고 잘 간직할게요.”',
      ],
      prompt: '등반자가 챙겨 준 바람막이 손등잔과 보온 목도리를 조용히 소중히 여긴다',
    },
    project: {
      id: 'proj.doeuibyeon',
      title: '절벽 난간 안전 표지줄 · 분실물 보관함 설치',
      cost: 700,
      summary: '절벽 길목에 눈에 띄는 안전 표지줄을 치고, 건져 올린 분실물을 찾아갈 보관함을 둔다.',
      rewardName: '단단한 매듭 팔찌',
      quote: '“건져 올린 회중시계를 주인이 찾아가며 울더라고요⋯. 풀리지 않는 매듭으로 묶어 봤어요, 받아 주세요.”',
      prompt: '등반자의 후원으로 절벽 안전 표지줄과 분실물 보관함이 생긴 일을 깊이 고마워한다',
    },
  },
  '위새봄': {
    keepsake: {
      name: '서기의 만년필 함과 색인 책갈피 세트',
      decorName: '새봄의 호두나무 서기 문구함',
      tiers: ['잉크 얼룩 막는 가죽 필기 받침', '장부 분류용 황동 색인 클립 세트', '명장 호두나무 서기 문구함과 인주함 완성'],
      quotes: [
        '“글씨가 훨씬 정갈하게 써집니다. 세심한 배려에 감사드립니다.”',
        '“색인을 꽂아 두니 주민분들 민원을 한 번에 찾을 수 있겠습니다. 참 요긴합니다.”',
        '“책상 위가 단정해지니 마음까지 차분해집니다. 오래도록 아껴 쓰겠습니다.”',
      ],
      prompt: '등반자가 맞춰 준 가죽 필기 받침과 호두나무 문구함으로 주민회 장부를 정갈히 적는다',
    },
    project: {
      id: 'proj.wisaebom',
      title: '종문성 주민회 야간 접수등 · 무료 대필 책상 마련',
      cost: 650,
      summary: '글을 쓰기 어려운 주민들을 위해 접수대 옆에 밝은 등불과 무료 대필 책상을 둔다.',
      rewardName: '황동 서기 책갈피',
      quote: '“밤늦게 돌아온 분들도 편히 서류를 맡기십니다. 제 장부에 쓰던 것과 짝을 이룬 책갈피입니다.”',
      prompt: '등반자의 후원으로 주민회 야간 접수등과 대필 책상이 마련된 일을 흐뭇하게 기억한다',
    },
  },
  '해원결': {
    keepsake: {
      name: '의원의 약초 차통과 손수건 함',
      decorName: '원결의 휴대 약초 향로',
      tiers: ['허브 향기 손수건과 칸막이 정리함', '은은한 약초 찻잎 주석통', '명장 휴대 약초 향로 완성'],
      quotes: [
        '“어머, 손수건에서 은은한 풀향이 나네요. 왕진길에 환자분들 긴장도 조금 풀리겠어요.”',
        '“찻잎 향이 온전히 담기네요. 쉬는 시간마다 따뜻한 약초차를 나눠 마실 수 있겠어요.”',
        '“이런 귀한 향로까지 마련해 주시다니요. 아픈 분들을 위해 아낌없이 쓰겠습니다.”',
      ],
      prompt: '등반자가 마련해 준 허브 손수건 함과 약초 차통, 휴대 향로를 정갈하게 챙겨 다닌다',
    },
    project: {
      id: 'proj.haewongyeol',
      title: '38층 요양소 약재고 · 따뜻한 침구 보충',
      cost: 1000,
      summary: '38층 요양소에 부족한 약초 원료와 포근한 새 이불·침상을 보충한다.',
      rewardName: '말린 라벤더 향주머니',
      quote: '“환자분들이 새 이불 덮고 오랜만에 푹 주무셨어요. 베개 밑에 이 향주머니 꼭 두세요.”',
      prompt: '등반자가 38층 요양소에 약재와 새 침구를 보태 준 일을 깊이 감사한다',
    },
  },
  '천태율': {
    keepsake: {
      name: '떠돌이 의원의 탕약 보온통과 약초 채집첩',
      decorName: '태율의 도자기 휴대 약탕기',
      tiers: ['말린 약초를 정리하는 린넨 채집첩', '식은 차도 따뜻하게 지키는 보온 탕약통', '명장 휴대 도자기 약탕기와 찻잔 완성'],
      quotes: [
        '“채집한 약초가 부서지지 않아서 좋군요. 감사히 쓰겠습니다.”',
        '“아이고, 계단참 바람에도 물이 안 식네요! 아, 흠— 참으로 요긴합니다.”',
        '“과분한 물건입니다. 당신께서 힘들어하실 때 가장 먼저 따뜻한 약차를 우려 드리겠습니다.”',
      ],
      prompt: '등반자가 맞춰 준 린넨 약초 채집첩과 보온 탕약통을 들고 계단참을 돌본다',
    },
    project: {
      id: 'proj.cheontaeyul',
      title: '계단참 무료 구급함 · 온수 주전자 상시 비치',
      cost: 800,
      summary: '지나가는 등반자가 급할 때 쓸 붕대 구급함과 따뜻한 물 주전자를 계단참마다 놓는다.',
      rewardName: '약초 그림 손수건',
      quote: '“다친 분들이 급한 대로 지혈을 하고 오시니 한결 안심이 됩니다. 감사의 표시로 챙겨 두었습니다.”',
      prompt: '등반자의 후원으로 계단참마다 구급함이 비치된 일을 든든히 여긴다',
    },
  },
  '권파도': {
    keepsake: {
      name: '간수의 보온 도시락통과 튼튼한 면 손수건',
      decorName: '파도의 묵직한 무쇠 보온 주전자',
      tiers: ['땀 닦기 좋은 두툼한 광목 손수건 묶음', '교대 근무용 3단 보온 도시락통', '명장 무쇠 보온 주전자와 찻사발 완성'],
      quotes: [
        '“아이고, 천이 짱짱해서 좋네예! 이런 걸 다 챙겨 주고 고맙습니더.”',
        '“밥이 밤까지 뜨끈하네예! 교대 서다가 한 숟갈 뜨면 힘이 펄펄 납니더.”',
        '“와, 이 주전자 묵직한 게 딱 내 스타일입니더! 놀러 오시면 국밥에 차 한 사발 대접할게예.”',
      ],
      prompt: '등반자가 챙겨 준 보온 도시락통과 무쇠 주전자를 흐뭇하게 쓰고 있다',
    },
    project: {
      id: 'proj.gwonpado',
      title: '격리 병동 따뜻한 국밥 배식대 · 햇볕 의자 마련',
      cost: 850,
      summary: '격리 병동 환자와 근무자들이 따뜻한 국물을 먹고 햇볕을 쬘 수 있는 공간을 꾸민다.',
      rewardName: '소금 결정 유리병',
      quote: '“환자분들이 따뜻한 국물 마시고 안색이 확 피었습니더! 이거 바닷바람 닮은 소금병인데 받아 주소.”',
      prompt: '등반자의 후원으로 격리 병동 배식대와 햇볕 의자가 마련된 일을 고마워한다',
    },
  },
  '연혜성': {
    keepsake: {
      name: '중재인의 다기 세트와 필기함',
      decorName: '혜성의 호두나무 다도 함',
      tiers: ['향긋한 찻잎 보관 주석통', '은은한 백자 1인 다관', '명장 호두나무 다도 함 완성'],
      quotes: [
        '“찻잎 향이 온전히 지켜지겠군요. 귀한 마음 감사히 받겠습니다.”',
        '“손에 감기는 온기가 참 고요합니다. 다음엔 이 다관으로 차를 대접해 드리지요.”',
        '“과분한 다도 함입니다. 당신과 마주 앉아 차를 우리는 시간이 더욱 기다려지네요.”',
      ],
      prompt: '등반자가 마련해 준 주석 차통과 백자 다관, 호두나무 다도 함으로 조용히 차를 우린다',
    },
    project: {
      id: 'proj.yeonhyeseong',
      title: '조용한 합의 찻방 방석 · 차탁 정비',
      cost: 600,
      summary: '마음이 상한 당사자들이 차분히 대화를 나눌 수 있도록 중재 찻방을 정돈한다.',
      rewardName: '은빛 찻숟가락',
      quote: '“자리가 편안해지니 삼키고 있던 속마음을 꺼내는 분들이 늘었습니다. 고맙습니다.”',
      prompt: '등반자의 후원으로 중재 찻방이 편안히 단장된 일을 온화하게 기억한다',
    },
  },
  '주연호': {
    keepsake: {
      name: '서사관의 양장 기록첩과 황동 책등 압착기',
      decorName: '연호의 금박 장정 만년필함',
      tiers: ['중성지 고급 양장 사건 기록첩', '자료 묶는 황동 문진과 제본 끈 세트', '명장 금박 장정 만년필·인장함 완성'],
      quotes: [
        '“종이 질이 훌륭합니다. 백 년 뒤에도 잉크가 바래지 않겠군요. 감사합니다.”',
        '“흩어지던 증언록이 반듯하게 묶였습니다. 기록하는 자에겐 더없이 귀한 선물입니다.”',
        '“이 펜으로 가장 먼저 당신과의 여정을 한 줄 적어 두겠습니다.”',
      ],
      prompt: '등반자가 맞춰 준 중성지 양장 기록첩과 금박 만년필함을 정중히 아낀다',
    },
    project: {
      id: 'proj.juyeonho',
      title: '층간 구술사 작은 열람실 · 등불 책상 개방',
      cost: 900,
      summary: '잊혀 가는 탑 주민들의 이야기를 누구나 읽을 수 있는 작은 열람실과 등불을 마련한다.',
      rewardName: '밀랍 봉인 서표',
      quote: '“이름 없이 사라질 뻔한 이야기들이 서가에 올랐습니다. 감사의 뜻으로 첫 서표를 드리겠습니다.”',
      prompt: '등반자의 후원으로 작은 구술사 열람실이 열린 일을 깊이 기린다',
    },
  },
  '태사랑': {
    keepsake: {
      name: '거간꾼의 고급 명함 지갑과 달콤한 다과함',
      decorName: '사랑의 자개 명함·다과 쟁반',
      tiers: ['비단 안감 수제 가죽 명함 지갑', '손님 접대용 2단 은제 다과함', '명장 자개 상감 접대 쟁반 세트 완성'],
      quotes: [
        '“어머, 감각 있으시네요! 명함 꺼낼 때마다 분위기가 확 살겠어요.”',
        '“달콤한 과자를 담아 내니 까다로운 분들도 금방 미소를 짓더라고요. 고마워요!”',
        '“이 자개 쟁반은 귀한 손님—그러니까 당신이 오실 때만 꺼내 놓을게요.”',
      ],
      prompt: '등반자가 선물한 가죽 명함 지갑과 은제 다과함, 자개 쟁반을 애용한다',
    },
    project: {
      id: 'proj.taesarang',
      title: '무연고 유품 정리 보관소 · 추모 화병 마련',
      cost: 750,
      summary: '주인을 기다리는 유품이 함부로 버려지지 않도록 정갈한 보관소와 꽃병을 둔다.',
      rewardName: '자개 장식 작은 거울',
      quote: '“마지막 인사를 제대로 못 나눈 가족들이 찾아와 울고 갔어요. 참 잘한 일이죠? 이거, 제 마음이에요.”',
      prompt: '등반자의 후원으로 유품 보관소가 단정히 마련된 일을 따뜻하게 기억한다',
    },
  },
  '명이한': {
    keepsake: {
      name: '문지기의 열쇠 보관 파우치와 보온 차잔',
      decorName: '이한의 청동 문지기 모래시계',
      tiers: ['소리 안 나는 가죽 열쇠 파우치', '야간 경계용 뚜껑 달린 도기 차잔', '명장 청동 교대 모래시계 완성'],
      quotes: [
        '“⋯짤랑거리지 않아서 좋다. 받겠다.”',
        '“밤 공기가 찬데, 차가 덜 식는군. 고맙다.”',
        '“시간 재는 데 딱 맞다. 네가 준 물건이니 문지르는 일은 없도록 하지.”',
      ],
      prompt: '등반자가 챙겨 준 가죽 열쇠 파우치와 청동 모래시계를 묵묵히 지니고 다닌다',
    },
    project: {
      id: 'proj.myeongihan',
      title: '깊은 문 초소 방풍 문틀 · 야간 화로 정비',
      cost: 800,
      summary: '칼바람이 들이치는 깊은 문 초소의 문틀을 보수하고 밤새 꺼지지 않는 화로를 둔다.',
      rewardName: '청동 문지기 표식',
      quote: '“⋯초소가 조용하고 따뜻해졌다. 이 표식 들고 오면 어느 밤이든 문 열어 주지.”',
      prompt: '등반자의 후원으로 깊은 문 초소에 방풍 문틀과 화로가 갖춰진 일을 묵직이 기억한다',
    },
  },
  '탁나비': {
    keepsake: {
      name: '채석장 조합원의 돌망치 손잡이 띠와 광석 표본함',
      decorName: '나비의 원석 표본 진열 상자',
      tiers: ['손 물집 막는 미끄럼 방지 가죽 띠', '예쁜 돌멩이 모아 두는 칸막이 표본함', '명장 유리 뚜껑 원석 표본 진열 상자 완성'],
      quotes: [
        '“오, 손에 착 감기네. 이걸로 일하면 손바닥 덜 까지겠다. 고마워.”',
        '“내가 주워 모은 반짝이는 돌들 넣으니까 제법 그럴싸한데?”',
        '“유리 너머로 보니까 채석장 돌도 보석 같네. 제일 예쁜 놈 하나는 네 몫으로 떼어 놨어.”',
      ],
      prompt: '등반자가 마련해 준 원석 표본 진열 상자에 예쁜 광석을 모아 두고 뿌듯해한다',
    },
    project: {
      id: 'proj.taknabi',
      title: '채석장 조합 쉼터 세면대 · 먼지 털이 공간 마련',
      cost: 750,
      summary: '돌가루를 뒤집어쓰고 퇴근하는 조합원들이 씻고 갈 수 있는 세면대와 쉼터를 만든다.',
      rewardName: '결이 고운 호박빛 원석 조각',
      quote: '“다들 돌가루 털고 개운하게 집에 가니까 표정이 달라졌어. 이건 내가 직접 쪼개 다듬은 돌이야.”',
      prompt: '등반자의 후원으로 채석장 쉼터 세면대가 생긴 일을 속 시원히 기억한다',
    },
  },
  '남궁헌': {
    keepsake: {
      name: '중재인의 서류 가방과 흑단 인장함',
      decorName: '헌의 청동 저울 문진',
      tiers: ['문서가 구겨지지 않는 송아지 가죽 서류철', '밀랍·인주 정리용 흑단 인장함', '명장 청동 균형 저울 문진 완성'],
      quotes: [
        '“계약서가 단정히 정돈되는군요. 품격 있는 선물, 감사드립니다.”',
        '“인주를 찍을 때마다 손끝이 깔끔합니다. 안목이 참 단정하십니다.”',
        '“저울이 기울지 않듯 제 중재도 그러하겠습니다. 귀한 뜻 잊지 않겠습니다.”',
      ],
      prompt: '등반자가 맞춰 준 가죽 서류철과 흑단 인장함, 청동 저울 문진을 책상에 둔다',
    },
    project: {
      id: 'proj.namgungheon',
      title: '층간 표준 계약서 무료 배포 · 분쟁 상담 창구 지원',
      cost: 950,
      summary: '불공정 계약으로 손해 보는 상인과 등반자를 막기 위해 표준 계약서와 상담 창구를 연다.',
      rewardName: '은세공 밀랍 인장',
      quote: '“억울한 분쟁이 눈에 띄게 줄었습니다. 당신과의 신뢰를 기려 이 인장을 드립니다.”',
      prompt: '등반자의 후원으로 표준 계약서와 무료 상담 창구가 열린 일을 높이 평가한다',
    },
  },
  '강서하': {
    keepsake: {
      name: '노장의 담배 주머니 대체 박하통과 보온 수통',
      decorName: '서하의 놋쇠 야영 화로잔',
      tiers: ['입가심용 놋쇠 박하사탕·허브통', '허리춤에 차는 가죽 감싼 보온 수통', '명장 놋쇠 야영 화로잔 세트 완성'],
      quotes: [
        '“흥, 늙은이 건강까지 챙기나. ⋯맛은 개운하군. 잘 쓰마.”',
        '“찬바람 맞고 한 모금 들이키니 속이 풀린다. 제법이군.”',
        '“오래 살다 보니 이런 정성도 받아 보는군. 다음엔 내가 먼저 한 잔 따르지.”',
      ],
      prompt: '등반자가 챙겨 준 놋쇠 박하통과 가죽 보온 수통을 늘 허리에 차고 다닌다',
    },
    project: {
      id: 'proj.gangseoha',
      title: '하층 예인조 노후 도르래 교체 · 안전 장갑 보급',
      cost: 850,
      summary: '낡아서 삐걱대던 예인조 도르래를 교체하고 조원 전원에게 튼튼한 가죽 장갑을 지급한다.',
      rewardName: '예인조 황동 매듭 배지',
      quote: '“줄 당길 때 삐걱 소리 사라지니 젊은 놈들 어깨가 펴졌어. 이 배지는 우리 조 명예 패다, 챙겨 둬.”',
      prompt: '등반자의 후원으로 하층 예인조 도르래와 장갑이 새것으로 바뀐 일을 든든히 여긴다',
    },
  },
  '모세': {
    keepsake: {
      name: '설교자의 낡은 성전 덮개와 필사 잉크병',
      decorName: '모세의 올리브나무 독서대',
      tiers: ['헤진 책등을 감싸는 부드러운 양가죽 북커버', '밤에도 번지지 않는 묵직한 필사 잉크병', '명장 올리브나무 접이식 독서대 완성'],
      quotes: [
        '“오래된 책이 새 숨을 얻었습니다. 당신의 온정이 책장마다 스며들겠군요.”',
        '“한 자 한 자 옮겨 적을 때마다 마음이 고요해집니다. 깊이 감사드립니다.”',
        '“이 독서대 앞에서 이주 행렬의 평안과 당신의 무사를 함께 빌겠습니다.”',
      ],
      prompt: '등반자가 마련해 준 양가죽 북커버와 올리브나무 독서대를 경건히 사용한다',
    },
    project: {
      id: 'proj.mose',
      title: '이주 행렬 야간 강당 등불 · 아이들 글공부 칠판 지원',
      cost: 800,
      summary: '이주민 아이들이 저녁에 글을 배우고 어른들이 모일 수 있는 등불과 칠판을 마련한다.',
      rewardName: '올리브나무 조각 책갈피',
      quote: '“아이들 글 읽는 소리가 밤골목에 울려 퍼집니다. 이 작은 나무 책갈피에 축복을 담아 드립니다.”',
      prompt: '등반자의 후원으로 이주 행렬에 등불과 글공부 칠판이 생긴 일을 깊이 축복한다',
    },
  },
  '미리암': {
    keepsake: {
      name: '온실주의 꽃가위 주머니와 유리 물뿌리개',
      decorName: '미리암의 색유리 테라리움 병',
      tiers: ['가죽 꽃가위·씨앗 봉투 허리 주머니', '이슬처럼 곱게 뿌려지는 유리 안개 분무기', '명장 색유리 소형 온실 테라리움 완성'],
      quotes: [
        '“어머, 씨앗 봉투가 젖지 않고 딱 정리가 되네요. 손에 착 맞아요.”',
        '“물방울이 비단처럼 내려앉네요. 까다로운 잎사귀들도 반길 거예요.”',
        '“이 작은 유리 정원엔 독 없는 예쁜 풀만 심어 두었어요. 볼 때마다 당신 생각이 나겠네요.”',
      ],
      prompt: '등반자가 선물한 유리 안개 분무기와 색유리 테라리움을 온실 제일 좋은 자리에 둔다',
    },
    project: {
      id: 'proj.miriam',
      title: '독초 온실 해독초 분리 화단 · 안내 표지판 정비',
      cost: 750,
      summary: '독초와 해독초를 안전하게 구분하고 방문객이 헷갈리지 않도록 안내 표지판을 세운다.',
      rewardName: '말린 은방울꽃 유리병',
      quote: '“이제 누구나 안심하고 해독초를 구해 가요. 무해한 향기만 담아 말린 꽃병이에요, 방에 두세요.”',
      prompt: '등반자의 후원으로 온실 해독초 화단과 표지판이 정비된 일을 환하게 기억한다',
    },
  },
  '카인': {
    keepsake: {
      name: '개척자의 갱도 방진 스카프와 부싯돌 함',
      decorName: '카인의 황동 갱도 안전등',
      tiers: ['돌먼지 막아 주는 부드러운 방진 목스카프', '습기 찬 갱도에서도 바로 켜지는 황동 부싯돌 함', '명장 개척자용 황동 안전등 완성'],
      quotes: [
        '“오, 숨쉬기 훨씬 편하네! 폐갱 먼지 덜 마시겠다, 고마워.”',
        '“불꽃이 한 번에 탁 튀네. 이래야 개척자 물건이지!”',
        '“이 안전등 불빛 든든한걸. 어두운 길 뚫을 때마다 제일 먼저 챙길게.”',
      ],
      prompt: '등반자가 챙겨 준 방진 스카프와 황동 갱도 안전등을 애용하며 길목을 개척한다',
    },
    project: {
      id: 'proj.kain',
      title: '폐갱 위험 구역 나무 버팀목 · 대피 표지 설치',
      cost: 850,
      summary: '무너지기 쉬운 폐갱 입구에 튼튼한 나무 버팀목과 반사 대피 표지를 설치한다.',
      rewardName: '갱도 반사석 열쇠패',
      quote: '“이제 누가 들어가도 길 잃고 무너질 걱정은 없어. 어두운 데서 빛나는 돌이야, 주머니에 넣어 둬.”',
      prompt: '등반자의 후원으로 폐갱 안전 버팀목과 대피 표지가 세워진 일을 통쾌하게 기억한다',
    },
  },
  '윤가람': {
    keepsake: {
      name: '망루지기의 가죽 망원경 집과 방풍 귀마개',
      decorName: '가람의 황동 풍향계 모형',
      tiers: ['렌즈 김서림 닦이 천과 가죽 망원경 집', '칼바람 막는 양털 안감 방풍 귀마개', '명장 정밀 황동 탁상 풍향계 완성'],
      quotes: [
        '“렌즈 닦기 편하군. 바람 부는 날 요긴하겠다. 고맙다.”',
        '“⋯귀가 덜 시리네. 높은 데서 오래 버틸 수 있겠다.”',
        '“바람 방향이 한눈에 읽힌다. 망루에 올려 두고 잘 쓰지.”',
      ],
      prompt: '등반자가 맞춰 준 가죽 망원경 집과 방풍 귀마개, 황동 풍향계를 망루에 두고 아낀다',
    },
    project: {
      id: 'proj.yungaram',
      title: '돛승강기 망루 방풍 유리창 · 야간 신호 깃발 보충',
      cost: 750,
      summary: '사방이 뚫려 춥던 망루에 방풍 유리창을 달고 새 야간 신호 깃발을 보충한다.',
      rewardName: '망루 신호 깃발 브로치',
      quote: '“바람이 막히니 시야가 훨씬 오래 버텨. 야간 신호도 또렷해졌어. ⋯고맙다, 이거 받아 둬.”',
      prompt: '등반자의 후원으로 돛승강기 망루에 방풍창과 신호 깃발이 갖춰진 일을 묵묵히 감사한다',
    },
  },
});

export const PATRONAGE_NAMES = Object.freeze(Object.keys(COMPANION_PATRONAGE_DATA));
const PATRONAGE_NAME_SET = new Set(PATRONAGE_NAMES);
export const PATRONAGE_PROJECT_BY_ID = new Map(
  Object.entries(COMPANION_PATRONAGE_DATA).map(([person, spec]) => [spec.project.id, {...spec.project, person}])
);

const withAnd = word => {
  const s = String(word || '').trim();
  if (!s) return '동료와';
  const code = s.charCodeAt(s.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return s + ((code - 0xac00) % 28 === 0 ? '와' : '과');
  return s + '과(와)';
};

export function patronSlugFor(person) {
  const spec = COMPANION_PATRONAGE_DATA[person];
  return spec ? spec.project.id.replace(/^proj\./u, '') : '';
}

export function patronProjectItemId(projectId) {
  return 'item.patron.project.' + String(projectId || '').replace(/^proj\./u, '');
}

export function patronDecorItemId(person) {
  const slug = patronSlugFor(person);
  return slug ? 'item.patron.decor.' + slug : '';
}

export function patronAlbumItemId(person) {
  const slug = patronSlugFor(person);
  return slug ? 'item.patron.album.' + slug : '';
}

// 가방(기념품)에 실제로 보관되는 동료 후원 수집품·기념품 카탈로그 (28인 × 3종 = 84종 · 귀속)
export const PATRONAGE_KEEPSAKE_ITEMS = Object.freeze(
  Object.entries(COMPANION_PATRONAGE_DATA).flatMap(([person, spec]) => {
    const slug = spec.project.id.replace(/^proj\./u, '');
    return [
      Object.freeze({
        id: 'item.patron.project.' + slug,
        name: spec.project.rewardName,
        category: '기념품',
        subcategory: '선물·기념품',
        description: `${person}의 숙원 「${spec.project.title}」을(를) 후원하고 받은 기념품. ${spec.project.summary} (동료 후원 기념품 · 팔거나 건넬 수 없다)`,
        bound: true,
        patronageKind: 'project',
        patronagePerson: person,
        patronageProjectId: spec.project.id,
      }),
      Object.freeze({
        id: 'item.patron.decor.' + slug,
        name: spec.keepsake.decorName,
        category: '기념품',
        subcategory: '선물·기념품',
        description: `${person}의 생활 애장품 「${spec.keepsake.name}」을(를) 최종 명품(${spec.keepsake.tiers[2]})까지 완성하고 간직한 수집품. (동료 후원 수집품 · 팔거나 건넬 수 없다)`,
        bound: true,
        patronageKind: 'decor',
        patronagePerson: person,
      }),
      Object.freeze({
        id: 'item.patron.album.' + slug,
        name: `${withAnd(person)}의 여정 화첩`,
        category: '기념품',
        subcategory: '선물·기념품',
        description: `${withAnd(person)} 함께 오른 층과 들른 도시의 기록을 묶은 양장 화첩. 한 권은 ${person}에게 건네고 한 권을 등반자가 간직했다. (동료 후원 수집품 · 팔거나 건넬 수 없다)`,
        bound: true,
        patronageKind: 'album',
        patronagePerson: person,
      }),
    ];
  })
);

const plain = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const whole = value => Number.isSafeInteger(value) && value >= 0;
const cleanText = (value, max) =>
  typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/u.test(value);

const ALLOWED_KEYS = new Set(['keepsakes', 'projects', 'engraved', 'albums']);

export function validPatronage(patronage) {
  if (patronage === undefined) return true;
  if (!plain(patronage)) return false;
  if (Object.keys(patronage).some(key => !ALLOWED_KEYS.has(key))) return false;

  if (patronage.keepsakes !== undefined) {
    if (!plain(patronage.keepsakes)) return false;
    for (const [person, tier] of Object.entries(patronage.keepsakes)) {
      if (!PATRONAGE_NAME_SET.has(person)) return false;
      if (!Number.isInteger(tier) || tier < 1 || tier > 3) return false;
    }
  }

  if (patronage.projects !== undefined) {
    if (!Array.isArray(patronage.projects)) return false;
    const seen = new Set();
    for (const id of patronage.projects) {
      if (typeof id !== 'string' || !PATRONAGE_PROJECT_BY_ID.has(id) || seen.has(id)) return false;
      seen.add(id);
    }
  }

  if (patronage.engraved !== undefined) {
    if (!plain(patronage.engraved)) return false;
    for (const [person, entry] of Object.entries(patronage.engraved)) {
      if (!PATRONAGE_NAME_SET.has(person) || !plain(entry)) return false;
      const keys = Object.keys(entry);
      if (keys.some(k => k !== 'text' && k !== 'day')) return false;
      if (!cleanText(entry.text, MAX_ENGRAVING_LENGTH) || !whole(entry.day)) return false;
    }
  }

  if (patronage.albums !== undefined) {
    if (!Array.isArray(patronage.albums)) return false;
    const seen = new Set();
    for (const album of patronage.albums) {
      if (!plain(album)) return false;
      const keys = Object.keys(album);
      if (keys.some(k => !['person', 'title', 'day', 'summary'].includes(k))) return false;
      if (!PATRONAGE_NAME_SET.has(album.person) || seen.has(album.person)) return false;
      if (!cleanText(album.title, 80) || !whole(album.day)) return false;
      if (album.summary !== undefined && !cleanText(album.summary, 120)) return false;
      seen.add(album.person);
    }
  }

  return true;
}
