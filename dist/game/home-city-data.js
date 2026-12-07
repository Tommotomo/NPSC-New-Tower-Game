// 플레이어 캐릭터의 주거 도시(거처) 정본 데이터.
// 기획: HOME-CITY-PLAN.md (H1~H4).
// 0층 문턱도시는 원정 거점·뒤뜰과 역할을 나누므로 제외하고, 플레이 가능한 17개 도시·마을을 둔다.

export const HOME_MOVE_COST = 20;
export const HOME_MOVE_COOLDOWN_DAYS = 14;
export const HOME_MOVE_COOLDOWN_MINUTES = HOME_MOVE_COOLDOWN_DAYS * 24 * 60;
export const HOMECOMING_AWAY_MINUTES = 72 * 60; // 타지·탑 3일(72시간) 이상 부재 후 귀가 이벤트
export const HOME_STANDING_BONUS = 3; // 주거 도시는 기본 '얼굴을 앎'(Lv.1) 우대
export const HOME_SHOP_DISCOUNT_RATE = 0.05; // 주거 도시 단골 5% 할인
export const HOME_SHOP_DISCOUNT_CAP = 0.25; // 호감도 할인과 합산 시 상한 (차익 방지 유지)
export const HOME_ENHANCE_DISCOUNT_RATE = 0.05;
export const HOME_ENHANCE_DISCOUNT_CAP = 0.35;
export const HOME_NEIGHBOR_DINNER_COOLDOWN_DAYS = 3;

const city = (id, cityName, group, dwelling, {
  flavor,
  prose,
  perkTitle,
  perkSummary,
  perkKind,
  homecomingLines,
  housewarmingLine,
  requiresCanaan = false,
}) => Object.freeze({
  id,
  cityName,
  group,
  dwelling,
  flavor,
  prose,
  perkTitle,
  perkSummary,
  perkKind,
  homecomingLines: Object.freeze(homecomingLines),
  housewarmingLine,
  requiresCanaan,
});

export const HOME_CITIES = Object.freeze({
  bellgate: city('bellgate', '종문성', 'core', '맷돌골 화덕 옆 방', {
    flavor: '화덕 온기가 벽을 타고 은은히 스미는 내 작은 방. 창틀에 찻잔과 열쇠가 제자리에 놓여 있다.',
    prose: '맷돌골 내 거처로 돌아와 문을 잠그고 익숙한 침구에 몸을 뉘었다. 화덕의 온기와 빵 굽는 냄새 속에서 깊이 잠든 뒤, 다음 날 {wake}에 든든한 아침과 함께 일어났다.',
    perkTitle: '아침 보리빵',
    perkSummary: '거처에서 쉴 때 따뜻한 반달표 빵 1개를 챙긴다(미보유 시).',
    perkKind: 'morning-bread',
    homecomingLines: [
      '문 앞에 화덕 당번이 남겨 둔 보리빵 꾸러미가 천에 싸여 놓여 있다.',
      '현관 틈으로 들어온 맷돌골 이웃의 쪽지에 “오래 비웠더라, 창문은 내가 닫아 뒀어”라고 적혀 있다.',
      '창문을 열어 환기하자 황동장 아치 쪽에서 익숙한 종소리와 밀가루 냄새가 불어 들어온다.',
    ],
    housewarmingLine: '맷돌골 골목의 화덕 냄새와 창틀에 놓인 찻잔을 보여 주며 종문성에서 지내는 일상을 나눴다.',
  }),
  redforge: city('redforge', '노을쇠', 'core', '대장간 골목 돌집', {
    flavor: '철종 소리가 잔잔히 울리는 돌집 거처. 작업대 위 기름병과 숫돌이 늘 손 닿는 곳에 놓여 있다.',
    prose: '노을쇠 돌집 거처로 돌아와 장비 먼지를 털어 내고 침상에 누웠다. 밤새 식어 가는 화로의 온기 속에서 푹 잔 뒤, 다음 날 {wake}에 새벽 철종 소리에 눈을 떴다.',
    perkTitle: '단골 공방 정비',
    perkSummary: '노을쇠 대장간 장비 마모 수리 무료 · 강화 공임 추가 5% 할인.',
    perkKind: 'free-repair',
    homecomingLines: [
      '옆집 공방 장인이 문고리에 새 경첩 기름병을 매달아 두고 갔다.',
      '현관 돌턱에 쇳가루가 곱게 쓸려 있다. 이웃이 대신 마당을 치워 준 모양이다.',
      '오래 비웠던 작업대 위 숫돌을 만지자 손에 익은 무게감이 돌아온다.',
    ],
    housewarmingLine: '대장간 골목의 돌집과 공방 숫돌을 구경시켜 주며 노을쇠 이웃들과 인사를 나눴다.',
  }),
  sailport: city('sailport', '돛나루', 'core', '푸른 돛 잔교 다락', {
    flavor: '잔교 물결 소리가 자장가처럼 들리는 내 다락방. 창문 너머로 승강항 돛 그림자가 흔들린다.',
    prose: '돛나루 다락 거처에 돌아와 젖은 외투를 걸어 두고 편히 몸을 눕혔다. 잔교 아래 물소리를 베고 깊이 잠든 뒤, 다음 날 {wake}에 상쾌한 바닷바람과 함께 일어났다.',
    perkTitle: '단골 뱃길',
    perkSummary: '돛나루를 오가는 이동 소요 시간이 20% 줄어든다.',
    perkKind: 'travel-speed',
    homecomingLines: [
      '잔교 당번이 문 앞에 이번 주 배편 시간표와 말린 국거리 한 줌을 두고 갔다.',
      '다락 창문 틈으로 바닷바람이 들이치며 매달아 둔 색끈이 찰랑거린다.',
      '아래층 식당 주인이 돌아온 발소리를 알아듣고 따뜻한 국 한 그릇을 올려 보냈다.',
    ],
    housewarmingLine: '푸른 돛이 내려다보이는 다락 창가에서 따뜻한 국을 나누며 돛나루의 바닷바람을 함께 쐬었다.',
  }),
  floodgarden: city('floodgarden', '물버들뜰', 'core', '물버들 수상 방', {
    flavor: '버드나무 밧줄에 매인 고요한 내 수상 방. 차 주전자와 맑은 물안개가 피로를 씻어 준다.',
    prose: '물버들뜰 수상 거처로 돌아와 차를 한 잔 달여 마시고 잠자리에 들었다. 잔잔한 물결 위에서 깊은 잠을 잔 뒤, 다음 날 {wake}에 맑은 정신으로 눈을 떴다.',
    perkTitle: '수상 정화 차',
    perkSummary: '거처 휴식 시 환경 피로를 말끔히 씻고 기상 집중(+1)을 얻는다.',
    perkKind: 'cleanse-mp',
    homecomingLines: [
      '사공이 배를 대고 지나가며 말뚝에 새 연꽃 잎 묶음을 걸어 두고 갔다.',
      '수면 위로 흔들리는 빛이 천장에 어른거리며 오래 비운 방을 반긴다.',
      '문 앞에 놓인 찻통에 이웃이 말린 찻잎을 조금 더 채워 두었다.',
    ],
    housewarmingLine: '물 위에 떠 있는 조용한 방에서 연꽃 차를 우려 내며 물버들뜰의 느린 오후를 함께 보냈다.',
  }),
  orchardfold: city('orchardfold', '사과울', 'outer', '돌담 과수원 헛간방', {
    flavor: '사과나무 돌담 너머 단정한 내 다락방. 사철 은은한 과일 향과 짚 내음이 배어 있다.',
    prose: '사과울 내 거처에 돌아와 사과 향이 밴 이불을 덮고 누웠다. 바람에 잎사귀 스치는 소리를 들으며 푹 잔 뒤, 다음 날 {wake}에 상쾌하게 일어났다.',
    perkTitle: '과수원 꾸러미',
    perkSummary: '거처에서 쉴 때 마른 과일 1개를 챙긴다(미보유 시).',
    perkKind: 'morning-fruit',
    homecomingLines: [
      '돌담 위에 이웃 과수원집에서 올려 둔 잘 익은 사과와 마른 과일 꾸러미가 놓여 있다.',
      '허수아비 수선공이 마당을 지나며 “돌아왔구려, 올해 사과가 유독 달아” 하고 인사를 건넨다.',
      '다락 창을 열자 햇볕을 머금은 사과나무 가지가 손 닿을 듯 흔들린다.',
    ],
    housewarmingLine: '돌담 너머 과수원이 보이는 헛간방 창가에서 사과를 나눠 먹으며 사과울의 정취를 보여 주었다.',
  }),
  fourways: city('fourways', '네갈래', 'outer', '느릅나무 갈림목 다락', {
    flavor: '네 갈래 대상로가 내려다보이는 내 다락방. 창밖 느릅나무 가지에 편지 꾸러미가 바람에 돈다.',
    prose: '네갈래 거처에 돌아와 짐을 풀고 익숙한 침상에 누웠다. 밤새 오가는 수레 소리를 멀리 들으며 푹 잔 뒤, 다음 날 {wake}에 가벼운 몸으로 일어났다.',
    perkTitle: '갈림목 단골길',
    perkSummary: '네갈래에서 출발하는 이동 시간이 15% 줄어든다.',
    perkKind: 'crossroads-speed',
    homecomingLines: [
      '역참지기가 문틈에 밀어 넣어 둔 쪽지에 사방 길목의 최신 사정이 빼곡히 적혀 있다.',
      '느릅나무 아래서 지나가던 대상이 “이 집 불 켜진 걸 보니 돌아왔구나” 하며 손을 흔든다.',
      '마당의 팻말 걸이에 내 행선지 팻말이 먼지 없이 걸려 있다.',
    ],
    housewarmingLine: '네 갈래 길이 한눈에 내려다보이는 다락 창가에서 길손들의 이야기를 들려주며 네갈래를 소개했다.',
  }),
  sunveil: city('sunveil', '해가림', 'outer', '물길굴 서늘방 한 칸', {
    flavor: '땅 밑 물길 곁에 마련한 서늘한 돌방 거처. 사막의 열기도 문지방을 넘지 못한다.',
    prose: '해가림 서늘방 거처로 돌아와 벽 너머 물소리를 들으며 열기를 식혔다. 고요하고 서늘한 공기 속에서 깊이 잠든 뒤, 다음 날 {wake}에 개운하게 일어났다.',
    perkTitle: '서늘방 체력 비축',
    perkSummary: '거처 휴식 후 당일 탑 환경 피로를 1회 더 막아 준다.',
    perkKind: 'resist-fatigue',
    homecomingLines: [
      '물길굴 굴꾼이 문 앞 물독에 시원한 지하수를 가득 채워 두고 갔다.',
      '그늘셈꾼이 지나가며 “오래 비웠길래 네 천막 자리는 그림자 끝으로 잘 챙겨 뒀네” 하고 웃는다.',
      '서늘한 돌벽에 등을 기대자 길 위의 뜨거운 모래 피로가 단번에 가라앉는다.',
    ],
    housewarmingLine: '한낮에도 서늘한 물길굴 옆 돌방에서 시원한 물을 대접하며 해가림의 그늘 생활을 보여 주었다.',
  }),
  charwood: city('charwood', '숯메', 'outer', '숯가마 곁 행랑방', {
    flavor: '숯가마 온기가 벽을 타고 들어오는 따뜻한 행랑방. 옷장에 숯 냄새와 숲 바람이 함께 밴다.',
    prose: '숯메 행랑방 거처에 돌아와 따뜻한 벽에 기대어 누웠다. 가마 불빛과 숯 향 속에서 푹 잠든 뒤, 다음 날 {wake}에 훈훈한 아침을 맞았다.',
    perkTitle: '가마 불씨 보급',
    perkSummary: '거처 휴식 후 당일 야영 식사 회복량이 +2 오른다.',
    perkKind: 'camp-ember',
    homecomingLines: [
      '가마지기가 아궁이 곁에 잘 마른 야영용 숯 한 묶음을 남겨 두었다.',
      '문 앞 끈나무에 묶어 둔 내 집 색끈이 바람에 잔잔히 흔들린다.',
      '방 안의 따뜻한 공기가 숲길에서 젖은 신발을 금세 말려 준다.',
    ],
    housewarmingLine: '가마 온기가 스미는 행랑방에서 따뜻한 차를 데우며 숯메 사람들의 숲 약조를 들려주었다.',
  }),
  sumbi: city('sumbi', '숨비곶', 'outer', '기둥집 해초 다락방', {
    flavor: '바다 위 기둥집의 아늑한 내 다락방. 마룻바닥 틈으로 푸른 물빛이 잔잔히 어른거린다.',
    prose: '숨비곶 다락 거처에 돌아와 마른 해초 향 속에서 편히 쉬었다. 기둥에 부딪는 물소리를 들으며 깊이 잠든 뒤, 다음 날 {wake}에 첫 숨비소리에 눈을 떴다.',
    perkTitle: '바닷바람 방습 손질',
    perkSummary: '거처 휴식 후 당일 탑 젖음 누적을 1회 막아 준다.',
    perkKind: 'resist-wet',
    homecomingLines: [
      '불턱 이웃 잠녀가 마당 난간에 방습 기름을 먹인 천과 말린 해초를 걸어 두었다.',
      '마룻바닥 틈으로 맑은 물밑 지붕 그림자가 비치며 집의 냄새가 반갑게 다가온다.',
      '창문을 열자 소금기 섞인 바람과 함께 멀리 휘파람 소리가 들려온다.',
    ],
    housewarmingLine: '바다 위로 뻗은 기둥집 다락에서 물빛을 내려다보며 숨비곶의 바다 이야기를 나눴다.',
  }),
  cloudanchor: city('cloudanchor', '구름닻', 'outer', '닻줄 묶인 돌담 둥지', {
    flavor: '돌담에 기대 지은 둥근 내 거처. 구름 바다 위로 흐르는 바람을 막아 주는 든든한 집이다.',
    prose: '구름닻 돌담 둥지로 돌아와 침상에 몸을 눕혔다. 바람에 아주 조금씩 흔들리는 방 안에서 깊은 잠을 잔 뒤, 다음 날 {wake}에 구름 그림자를 보며 일어났다.',
    perkTitle: '바람막이 단속',
    perkSummary: '거처 휴식 후 당일 탑 바람 피로 누적을 1회 막아 준다.',
    perkKind: 'resist-wind',
    homecomingLines: [
      '이웃 닻지기가 방 외벽의 바람막이 끈을 새로 단단히 조여 두고 갔다.',
      '창밖으로 뭉게구름이 발밑을 스쳐 지나가며 오래 비운 방을 환히 비춘다.',
      '문 앞 고리에 걸린 작은 풍경이 맑은 쇠소리를 내며 귀가를 알린다.',
    ],
    housewarmingLine: '구름 바다가 발밑으로 흐르는 돌담 둥지에서 바람막이 매듭을 보여 주며 구름닻의 일상을 나눴다.',
  }),
  scalemere: city('scalemere', '비늘못', 'outer', '차밭 아래 기와 별채', {
    flavor: '안개 낀 차밭 아래 단정한 기와 별채. 처마의 푸른 비늘이 빗소리를 고요히 받아 낸다.',
    prose: '비늘못 기와 별채에 돌아와 창호지 너머 빗소리를 들으며 잠들었다. 맑은 차 향기 속에서 푹 쉰 뒤, 다음 날 {wake}에 개운한 정신으로 일어났다.',
    perkTitle: '향긋한 약차 한 잔',
    perkSummary: '거처 휴식 시 다음 판정 집중(+1)을 얻는다.',
    perkKind: 'tea-focus',
    homecomingLines: [
      '차밭 이웃이 문 앞에 갓 덖은 어린 찻잎 봉지와 오늘 비 예보 쪽지를 놓아두었다.',
      '처마 끝 푸른 비늘이 안개 바람에 낮게 울며 주인의 귀가를 반긴다.',
      '다탁 위 찻잔을 헹궈 내자 은은한 차밭 향기가 방 안을 채운다.',
    ],
    housewarmingLine: '안개 낀 차밭이 보이는 기와 별채에서 갓 덖은 차를 대접하며 비늘못의 고요한 시간을 나눴다.',
  }),
  glimmercove: city('glimmercove', '윤슬개', 'outer', '잔잔만 바닷가 민박방', {
    flavor: '파도 소리가 바로 들리는 아담한 바닷가 거처. 간판 없는 마을 이웃들이 늘 반갑게 맞아 준다.',
    prose: '윤슬개 바닷가 거처로 돌아와 창가에 등을 켜고 쉬었다. 잔잔한 파도 소리를 들으며 깊이 잠든 뒤, 다음 날 {wake}에 갈매기 소리와 함께 일어났다.',
    perkTitle: '이웃 반찬 한 상',
    perkSummary: '거처 휴식 시 이웃이 반찬을 나눠 줘 동행 동료 전원 호감도 +1(3일마다).',
    perkKind: 'neighbor-dinner',
    homecomingLines: [
      '옆집 할머니가 따뜻한 생선조림 한 그릇을 툇마루에 올려 두고 가셨다.',
      '바구니지기가 “오랜만에 불 켜졌네요, 밀린 안부부터 전할게요” 하며 반갑게 웃는다.',
      '창밖 잔잔만에 부서지는 햇빛을 보며 길 위의 긴장을 천천히 내려놓는다.',
    ],
    housewarmingLine: '바다가 바로 보이는 툇마루에서 이웃이 나눠 준 반찬으로 함께 밥상을 차리며 윤슬개를 소개했다.',
  }),
  snowcrest: city('snowcrest', '눈마루', 'outer', '설산 회랑 작은 방', {
    flavor: '흰 대성당 아래 눈 덮인 산마루의 정갈한 내 방. 촛불과 따뜻한 난로가 한기를 막아 준다.',
    prose: '눈마루 작은 방에 돌아와 난로에 불을 지피고 고요히 잠들었다. 성당 종소리 사이의 정적 속에서 푹 쉰 뒤, 다음 날 {wake}에 눈 치우는 삽 소리에 일어났다.',
    perkTitle: '설산 한기 대비',
    perkSummary: '거처 휴식 후 당일 탑 환경 피로를 1회 더 막아 준다.',
    perkKind: 'resist-cold',
    homecomingLines: [
      '회랑 이웃이 문 앞에 쌓인 눈을 말끔히 치우고 장작 한 단을 기대어 두었다.',
      '창틀에 놓인 작은 촛대에 새 밀랍초가 꽂혀 있다.',
      '멀리 울리는 백종 소리를 들으며 차가웠던 손끝을 난로 불에 녹인다.',
    ],
    housewarmingLine: '눈 덮인 산마루가 내려다보이는 따뜻한 방에서 난로 불을 쬐며 눈마루의 고요한 일상을 나눴다.',
  }),
  glowmarsh: city('glowmarsh', '반딧늪', 'outer', '갈대 다락 약초방', {
    flavor: '갈대를 엮어 지은 물안개 속 내 다락방. 밤이면 창밖으로 반딧불이 천천히 지나간다.',
    prose: '반딧늪 갈대 다락 거처에 돌아와 약초 향 속에서 몸을 눕혔다. 창밖 반딧불을 세다 깊이 잠든 뒤, 다음 날 {wake}에 물안개 속에서 눈을 떴다.',
    perkTitle: '약초방 손길',
    perkSummary: '반딧늪에서 소모품·식료품 현장 제작 시 하루 1회 1개 더 만든다.',
    perkKind: 'herb-craft',
    homecomingLines: [
      '약초꾼 이웃이 처마 아래 잘 말린 약초 묶음을 하나 더 걸어 두고 갔다.',
      '물안개 사이로 흔들리는 다리를 건너 집에 들어서자 익숙한 풀 냄새가 반긴다.',
      '다락 선반의 약병들이 먼지 하나 없이 가지런히 놓여 있다.',
    ],
    housewarmingLine: '창밖으로 반딧불이 스쳐 가는 갈대 다락에서 말린 약초 차를 나누며 반딧늪의 밤을 함께 보냈다.',
  }),
  feverbloom: city('feverbloom', '열꽃성', 'special', '회복자 마을 빈집 한 칸', {
    flavor: '성문 밖 회복자 마을에 마련한 단정한 내 집 한 칸. 문에 붙은 안부 목록에 내 이름도 올라 있다.',
    prose: '회복자 마을 내 거처로 돌아와 등잔을 끄고 조용히 잠들었다. 성벽 너머의 고요 속에서 푹 쉰 뒤, 다음 날 {wake}에 밭 고랑 파는 호미 소리에 일어났다.',
    perkTitle: '회복자 마을 요양',
    perkSummary: '거처 휴식 시 환경·끈끈함·피로를 모두 정화하고 당일 1회 저항한다.',
    perkKind: 'cleanse-ward',
    homecomingLines: [
      '회복자 마을 이웃이 문 목록 옆에 “무사히 돌아오길” 하고 작은 표시를 남겨 두었다.',
      '마당 한쪽에 말려 둔 소독 약초 주머니에서 은은하고 깨끗한 향이 난다.',
      '성문 앞 흰 천막 너머로 익숙한 이웃들이 손을 들어 귀가를 반긴다.',
    ],
    housewarmingLine: '성문 밖 회복자 마을의 조용한 집에서 차를 나누며 서로를 챙기는 마을 사람들의 이야기를 들려주었다.',
  }),
  promisehold: city('promisehold', '약속굴', 'special', '옛 은광 얼음창 침소', {
    flavor: '얼음창으로 푸른 빛이 내려오는 옛 은광 안쪽의 내 침소. 이삿짐 상자 옆에 내 짐이 놓여 있다.',
    prose: '약속굴 내 침소로 돌아와 짚 요에 몸을 눕혔다. 얼음창의 푸른 빛 아래 고요히 잠든 뒤, 다음 날 {wake}에 공동 부엌의 따뜻한 국 냄새에 눈을 떴다.',
    perkTitle: '은광 등불 탐색',
    perkSummary: '거처 휴식 시 다음 판정 집중(+1)을 얻는다.',
    perkKind: 'underground-focus',
    homecomingLines: [
      '갱도 문지기가 “무사히 돌아왔군, 공동 부엌에 국 남겨 뒀어” 하며 어깨를 두드린다.',
      '얼음창 아래 내 침소 자리에는 새 짚 요와 깨끗한 담요가 개어져 있다.',
      '상자 사이를 뛰어다니던 아이들이 돌아온 얼굴을 알아보고 반갑게 달려온다.',
    ],
    housewarmingLine: '얼음창으로 푸른 빛이 드는 옛 은광 침소를 보여 주며 약속굴 사람들의 조용한 온기를 나눴다.',
    requiresCanaan: true,
  }),
  windmane: city('windmane', '바람말', 'special', '갈기 초원 내 천막', {
    flavor: '양털 깔개를 두껍게 깐 내 둥근 천막. 열흘마다 목초지를 옮길 때도 마을 사람들과 함께 자리를 잡는다.',
    prose: '바람말 내 천막으로 돌아와 두꺼운 양털 깔개에 누웠다. 천막 너머 말들이 풀 뜯는 소리를 듣다 깊이 잠든 뒤, 다음 날 {wake}에 초원 바람과 함께 일어났다.',
    perkTitle: '초원 목초지 길',
    perkSummary: '바람말과 연결된 목초지 인접 마을(사과울·해가림) 이동 시간이 30% 줄어든다.',
    perkKind: 'nomad-speed',
    homecomingLines: [
      '이웃 목동이 목초지를 옮길 때 내 천막 말뚝까지 튼튼하게 박아 두었다며 웃는다.',
      '천막 입구에 묶어 둔 깃발이 초원 바람을 타고 경쾌하게 펄럭인다.',
      '저녁 경주로에서 돌아온 아이들이 따뜻한 젖차 한 잔을 건네고 달려간다.',
    ],
    housewarmingLine: '양털 깔개가 깔린 내 천막에 둘러앉아 초원 바람과 말달리는 소리를 함께 들었다.',
  }),
});

export const HOME_CITY_IDS = Object.freeze(Object.keys(HOME_CITIES));
export const HOME_CITY_SET = new Set(HOME_CITY_IDS);
export const HOME_CITY_LIST = Object.freeze(HOME_CITY_IDS.map(id => HOME_CITIES[id]));
