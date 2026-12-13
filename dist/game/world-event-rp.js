// 종루 소식 롤플레이 연출 데이터 · 현장 대사 훅 · 갈등 구도 · 동료 한마디 · 장면 진입 선언.
// 기존 사건 원형(world-event-data.js)과 깊이 자료(world-event-depth.js)를 건드리지 않고 RP 몰입 층을 덧씌운다.
import {placeById} from './data.js';
import {travellingParty} from './party.js';
import {localNpcPortrait, NPC_PORTRAITS} from './portraits.js';
import {npcGrowthProfile} from './npc-growth-data.js';

export const WORLD_EVENT_RP = Object.freeze({
  'bridge-pact': {
    quote: '“짐을 반만 싣고 건너라니, 내일 아침 빵값이 반 토막 난단 말입니다!”',
    sceneLine: '다리 앞 공고판에서 짐꾼 대표와 부두 서기가 언성을 높이고 있다. 교량공은 젖은 줄자를 쥔 채 입을 다물었다.',
    sides: [
      {label: '조기 개통 (반 짐)', detail: '오늘 건너야 윗잔교 식당과 화덕이 산다'},
      {label: '새 철 대기 (안전)', detail: '젖은 교각 이음새가 버틸지 장담 못 한다'},
    ],
    enterLine: '다리 앞 공고판으로 다가가, 하중표를 두고 맞선 교량공과 짐꾼들 사이에 끼어든다.',
    climaxLine: '개통 합의가 열리는 다리 앞 공고판 한가운데에 서서, 모아 온 근거를 꺼내 보이며 내 입장을 밝힌다.',
  },
  'sluice-council': {
    quote: '“물을 빼면 우리 집 배가 진흙에 얹히고, 안 빼면 노을쇠 담금통이 식어요.”',
    sceneLine: '수문 앞에 정박 줄을 쥔 가족과 땀에 젖은 사공이 마주 서 있다. 수문지기의 손은 아직 개폐 바퀴에 얹혀 있다.',
    sides: [
      {label: '하루 연기', detail: '바닥이 드러날 집의 정박 자리부터 안전히 옮긴다'},
      {label: '오늘 방류', detail: '물을 기다리는 아래층 담금통을 살리고 밤 당번을 세운다'},
    ],
    enterLine: '수문 앞 회합 자리로 걸어가, 수문지기와 갓 이사 온 가족의 사정을 직접 묻는다.',
    climaxLine: '수문 회합장 앞에 서서, 물 깊이와 주민 사정을 바탕으로 방류 시점에 대한 의견을 전한다.',
  },
  'pulley-cost': {
    quote: '“도르래가 깨진 뒤에도 반나절을 맨손으로 올렸는데, 품삯부터 깎겠다는 게 말이 됩니까?”',
    sceneLine: '승강항 조합 사무소 앞 잔교에 짐꾼들이 주저앉아 있고, 상단 대리인은 젖은 운임 장부를 털어 내고 있다.',
    sides: [
      {label: '상단·조합 반분', detail: '지금 당장 양쪽이 절반씩 내고 공사를 마친다'},
      {label: '조합 선지급', detail: '조합이 먼저 고치고 다음 운임에서 천천히 정산한다'},
    ],
    enterLine: '승강항 조합 사무소 앞으로 다가가, 깨진 도르래와 수리비 장부를 두고 다투는 사람들 틈에 선다.',
    climaxLine: '조합 사무소 협상 탁자 앞에 서서, 확인한 장부와 짐꾼들의 말을 꺼내 수리비 분담을 제안한다.',
  },
  'spare-cart': {
    quote: '“철을 채우면 나그네들이 하루를 걸어 내려가야 해요. 빈 칸 하나만 남겨 두자고요.”',
    sceneLine: '노을쇠 선로 옆 빈 광차에 철괴를 쌓으려는 장인과 배낭을 멘 막일꾼이 서로 선로 레버를 잡고 버티고 있다.',
    sides: [
      {label: '사흘마다 번갈아', detail: '철과 사람 모두 숨통이 트이도록 배차를 나눈다'},
      {label: '철 우선 · 계단 보수', detail: '급한 철을 먼저 보내고 무너진 옛 계단을 손본다'},
    ],
    enterLine: '노을쇠 광차 선로로 다가가, 빈 칸 배차를 두고 맞선 선로 감독과 막일꾼에게 말을 건다.',
    climaxLine: '작업장 아침 회의에 나서서, 광차 무게와 배차 기록을 근거로 빈 칸 운영안을 꺼낸다.',
  },
  'soup-basket': {
    quote: '“사흘째 집에 못 내려갔는데, 오늘도 빈 병 바구니부터 태우라니요!”',
    sceneLine: '하행 칸 앞에서 빈 국병 바구니를 쌓는 식당 일꾼과 지친 짐꾼들이 서로의 눈치를 살피고 있다.',
    sides: [
      {label: '빈 병 먼저', detail: '아래 식당의 내일 국을 끓이려면 병부터 내려야 한다'},
      {label: '사람 먼저', detail: '교대가 밀린 짐꾼들이 오늘 안에 집에 돌아가야 한다'},
    ],
    enterLine: '잔교 식당 앞 하행 칸으로 다가가, 빈 병 바구니와 짐꾼들 사이의 실랑이에 끼어든다.',
    climaxLine: '잔교 식당 앞 선장 칸에 서서, 국병과 짐꾼을 두고 오늘 하행 칸을 어떻게 채울지 제안한다.',
  },
  mosaic: {
    quote: '“물 위에서 보면 분명 문인데, 내려와서 걸으면 똑같은 돌길뿐이라니까요.”',
    sceneLine: '수위가 낮아진 옛 정원 가장자리에서 사공은 노 끝으로 물밑을 짚고, 동네 아이는 공깃돌을 굴리며 손을 흔든다.',
    sides: [
      {label: '배 위 선 기준', detail: '맑은 아침 물속에 드러나는 반원의 선을 따라 기록한다'},
      {label: '마른 돌길 기준', detail: '아이가 찾아낸 담장 끝 끊긴 자리를 기준으로 삼는다'},
    ],
    enterLine: '물버들뜰 옛 정원으로 내려가, 물속 모자이크를 살피는 사공과 아이 곁에 다가간다.',
    climaxLine: '서사공의 책상 앞에 모여, 물속 선과 걸어 본 돌길 기록을 겹쳐 옛 층문의 자리를 확정한다.',
  },
  'survey-sheet': {
    quote: '“일곱이 떠났는데, 마지막 다리 앞에서 한 사람만 먼저 돌아왔다고요. 이름이 지워져 있어요.”',
    sceneLine: '길드 창고 탁자 위에 바랜 답사표가 펼쳐져 있다. 은퇴한 짐꾼이 빈칸을 손가락으로 쓸며 한숨을 쉰다.',
    sides: [
      {label: '출정 명부 옆 게시', detail: '누구든 기억하는 사람이 빈 이름을 채울 수 있게 걸어 둔다'},
      {label: '새 지도 이관', detail: '지도공에게 넘겨 원정대의 안전한 길부터 지도에 옮긴다'},
    ],
    enterLine: '길드 창고 탁자 쪽으로 다가가, 바랜 답사표를 들여다보는 지도공과 은퇴한 짐꾼에게 말을 건다.',
    climaxLine: '길드 창고 탁자 앞에 서서, 답사표와 명부 대조 결과를 두고 이 기록을 어떻게 남길지 정한다.',
  },
  'memorial-name': {
    quote: '“그날 다리 위에서 밀자루를 내려놓고 운 사람이 두 사람이었다는데, 판엔 한 이름도 안 남았어.”',
    sceneLine: '종문성 기념비 아래 닳아 버린 글자 줄 앞에 제분공과 수송 조합 노인이 나란히 쪼그려 앉아 있다.',
    sides: [
      {label: '두 이름 나란히', detail: '확인된 두 집안의 이름을 나란히 새겨 공을 기린다'},
      {label: '그날의 이야기로', detail: '누군가를 빼놓지 않도록 이름 대신 첫 개통의 사연을 새긴다'},
    ],
    enterLine: '종문성 개통 기념비 앞으로 다가가, 닳은 비문을 살피는 제분공과 조합 노인의 이야기를 듣는다.',
    climaxLine: '기념비 앞에 모인 주민들 앞에서, 탁본과 증언과 순서지를 바탕으로 새 판에 남길 내용을 제안한다.',
  },
  'urgent-bell': {
    quote: '“들것 하나가 계단참에서 멈추면, 뒤에 오는 사람까지 밤안개에 갇힙니다!”',
    sceneLine: '귀환 잔교 길목에 종소리가 다급히 울리고 있다. 구조대장이 횃불을 나눠 들며 교대 인원을 급히 세고 있다.',
    sides: [
      {label: '이중 교대', detail: '계단참에 교대를 두 번 세워 들것이 멈추지 않게 한다'},
      {label: '등불 신호', detail: '마지막 잔교에 등불을 높이 걸어 길을 잃지 않게 이끈다'},
    ],
    enterLine: '귀환 잔교 길목으로 달려가, 들것 교대를 짜는 구조대장과 늦은 일행의 동료 곁에 선다.',
    climaxLine: '귀환 잔교 길목에서 구조대장에게 확인한 계단참과 등불 자리를 전하며 구난 지휘에 힘을 보탠다.',
  },
  'sunken-floor': {
    quote: '“어젯밤 계단 한 칸이 꺼졌는데, 새벽 팀은 옛 지도를 들고 올라갔단 말이에요!”',
    sceneLine: '길드 안내판 앞에 지도공과 교량공이 급히 먹물을 갈고 있다. 출정 대기 줄이 술렁인다.',
    sides: [
      {label: '새 지도 제작', detail: '바뀐 층 지도를 새로 그려 길드 창구에서 배포한다'},
      {label: '현장 날짜 표식', detail: '길목마다 오늘 날짜 표식을 달아 발길부터 돌려 세운다'},
    ],
    enterLine: '길드 안내판 앞으로 다가가, 꺼진 계단 보고를 정리하는 지도공과 교량공에게 사정을 묻는다.',
    climaxLine: '길드 창구 앞에 모여, 현장 답사 결과로 새 지도와 길목 표식 가운데 어느 쪽을 우선할지 정한다.',
  },
  'bread-mark': {
    quote: '“새로 이사 온 아이네 빵 표랑 우리 집 표가 똑같아서, 어젯밤 빵이 서로 바뀌어 버렸대요.”',
    sceneLine: '맷돌골 공동 화덕 앞 돌턱에 반죽판 두 개가 나란히 놓여 있다. 이사 온 아이가 조심스레 밀가루를 만지작거린다.',
    sides: [
      {label: '끝에 점 하나', detail: '원래 모양을 살리되 작은 점 하나로 다정히 구분한다'},
      {label: '함께 새 표 고르기', detail: '두 집이 나란히 새 빵 표를 만들어 오늘을 기념한다'},
    ],
    enterLine: '맷돌골 공동 화덕 앞으로 다가가, 빵 표를 놓고 고민하는 제분공과 이사 온 아이에게 말을 건다.',
    climaxLine: '공동 화덕 앞에서 반죽판을 펼쳐 두고, 두 집이 웃으며 쓸 새 빵 표를 함께 정한다.',
  },
  'hand-shadow': {
    quote: '“배가 떠나기 전에 저쪽 잔교까지 닿는 큰 새 그림자를 띄워 주고 싶어요.”',
    sceneLine: '돛나루 잔교의 하얀 돛 천 앞에서 떠나는 아이가 손목을 포개어 보지만, 바람에 천이 자꾸 흔들린다.',
    sides: [
      {label: '손그림자 배웅', detail: '온 잔교가 함께 돛 천에 큰 새 그림자를 띄워 보낸다'},
      {label: '짐표 답장 먼저', detail: '도착하자마자 읽을 수 있게 짐표 답장부터 배에 싣는다'},
    ],
    enterLine: '푸른 돛 잔교 앞으로 다가가, 배웅 준비를 하는 아이와 우편 좌판 주인에게 손을 보탠다.',
    climaxLine: '출항 직전의 잔교 앞에 서서, 떠나는 아이를 어떤 인사로 배웅할지 함께 정한다.',
  },
  'wish-claim': {
    quote: '“쉰 층을 넘고 소원을 이뤘다고? 그래서 네가 내려온 뒤 달라진 게 뭔데?”',
    sceneLine: '문턱도시 광장 귀퉁이에 등반자들이 둘러서 있다. 한 사내가 소문을 쏟아 내고, 길드 안내원은 기록장을 든 채 굳어 있다.',
    sides: [
      {label: '들은 대로 기록', detail: '판단을 보류하고 사내의 말을 그대로 길드 기록에 남긴다'},
      {label: '미확인 부분 짚기', detail: '앞뒤가 안 맞는 대목을 공개적으로 짚어 헛된 기대를 막는다'},
    ],
    enterLine: '문턱도시 광장 인파 속으로 다가가, 소원을 이뤘다는 사내와 길드 안내원의 대화를 듣는다.',
    climaxLine: '광장 한가운데에서 확인한 출정 기록과 증언을 꺼내 보이며 이 풍문을 어떻게 남길지 말한다.',
  },
  'strange-relic': {
    quote: '“봉인 왁스가 아직 따뜻한데, 어느 층 화물 명부에도 이 상자가 없어요.”',
    sceneLine: '부두 창고 구석에 낯선 문양이 새겨진 작은 상자가 놓여 있다. 편지 봉인공이 손을 떼지 못한 채 땀을 닦는다.',
    sides: [
      {label: '봉인 보관', detail: '함부로 열지 말고 봉인한 채 창고 안쪽에 보관한다'},
      {label: '원래 층으로 반송', detail: '문양과 흙 자국을 쫓아 짐작 가는 층으로 되돌려 보낸다'},
    ],
    enterLine: '부두 창고로 다가가, 낯선 상자를 살피는 부두 화물 서기와 편지 봉인공 곁에 선다.',
    climaxLine: '창고 탁자 앞에 모여, 상자의 흔적과 기록을 근거로 보관할지 돌려보낼지 매듭짓는다.',
  },
  'ice-bridge': {
    quote: '“얼음 기둥이 해 뜰 때 한 번 울었어요. 무거운 수레부터 올리면 다 같이 미끄러집니다.”',
    sceneLine: '첫 얼음이 낀 다리 입구에서 교량공이 얼음 두께를 두드리고, 기다리는 짐꾼들이 입김을 뿜으며 발을 구른다.',
    sides: [
      {label: '짐 절반씩 통과', detail: '하중을 반으로 줄여 오늘 안에 사람과 짐을 함께 보낸다'},
      {label: '사람 먼저 통행', detail: '오늘은 사람만 안전히 건너고 무거운 짐은 내일로 미룬다'},
    ],
    enterLine: '얼음 다리 입구로 다가가, 검수 중인 교량공과 얼음을 세운 이능자에게 상태를 묻는다.',
    climaxLine: '얼음 교량 입구에 서서, 두께 측정과 현장 사정을 근거로 첫 통행 방식을 정한다.',
  },
  'canaan-winter': {
    quote: '“가나안 사이비 전단이 돌고 있습니다! 봉쇄선부터 잠글지, 빈집을 열어 사람들 발길을 붙잡을지 오늘 정해야 합니다.”',
    sceneLine: '물버들뜰 회합실에 종루 봉쇄 감독관과 상층 주민회 서기, 재해 피난 가족들이 갈라진 종 문양 전단을 사이에 두고 마주 앉아 있다.',
    sides: [
      {label: '거처 전면 개방', detail: '빈 거처를 즉시 모두 열어 재해 피해자들이 가나안으로 내몰리지 않게 품는다'},
      {label: '봉쇄 경비·단계 심사', detail: '봉쇄선 경비를 먼저 세우고 신원이 확인된 가구부터 차례로 수용한다'},
    ],
    enterLine: '긴급 회합실로 들어가, 가나안 전단을 둘러싼 봉쇄 감독관과 재해 피난 가족들의 이야기를 듣는다.',
    climaxLine: '회합 자리에서 확인한 거처 사정과 피해 가족들의 증언을 전하며 대응 방식을 제안한다.',
  },
  'thaw-release': {
    quote: '“해빙수 첫 물줄기가 수문 아래까지 닿았어요! 종을 칠까요, 장부부터 적을까요?”',
    sceneLine: '겨울 끝 첫 해빙수가 수로를 타고 내려오며 물안개를 피워 올린다. 제분공과 담금통 장인이 눈을 반짝인다.',
    sides: [
      {label: '도착 시각 기록', detail: '올해 해빙이 얼마나 빨랐는지 장부에 정확히 남긴다'},
      {label: '첫 물줄기 타종', detail: '온 마을이 봄의 시작을 함께 듣도록 도착에 맞춰 종을 친다'},
    ],
    enterLine: '해빙수가 내려오는 수로 가로 다가가, 수문지기와 제분공 곁에서 첫 물줄기를 살핀다.',
    climaxLine: '수로 앞 회합에서 올해 해빙수 도착을 기록과 종소리 중 어떻게 알릴지 함께 정한다.',
  },
  'seed-ascent': {
    quote: '“파란 실 종자는 습기를 먹으면 끝장인데, 소금 자루 옆에 그냥 실으라니요!”',
    sceneLine: '상행 배 앞에서 종자 상인이 푸른 포대를 끌어안고 있고, 평형지기가 배의 무게중심을 다시 재고 있다.',
    sides: [
      {label: '칸 분리 적재', detail: '무게를 다시 맞춰 습기 없는 칸에 종자를 따로 싣는다'},
      {label: '다음 배 대기', detail: '안전하게 건조한 다음 항차까지 종자를 보관한다'},
    ],
    enterLine: '상행 잔교로 다가가, 파란 실 종자 적재를 두고 다투는 종자 상인과 평형지기 사이에 선다.',
    climaxLine: '출항 전 잔교에서 종자 상인과 선장 앞에 서서 오늘 상행 적재 방식을 매듭짓는다.',
  },
  'wheat-bridge-load': {
    quote: '“사흘 내린 비에 교각 끈이 젖어 늘어났어요. 철수레가 지나가도 괜찮을지 아무도 장담 못 해요.”',
    sceneLine: '종문성 밀 다리 앞에 철수레가 멈춰 서 있고, 교량공과 제분공, 주민회 서기가 빗속에서 하중표를 펼쳤다.',
    sides: [
      {label: '반 짐 조기 개통', detail: '철수레 짐을 반으로 나눠 밀가루 공급부터 이어 간다'},
      {label: '새 철 대기 · 순번제', detail: '다리는 새 철까지 아끼고 화덕 자리를 순번제로 나눈다'},
    ],
    enterLine: '종문성 밀 다리 앞으로 다가가, 멈춰 선 철수레와 젖은 교각을 살피는 사람들 틈에 끼어든다.',
    climaxLine: '종루광장 저녁 회합에 나서서, 모아 온 하중 측정과 주민 사정을 바탕으로 개통 방안을 전한다.',
  },
  'side-shaft-wind': {
    quote: '“옆 갱도에서 역풍이 불어닥쳐서 돛이 뒤집혔어요. 계단으로라도 급한 약상자는 올려야 합니다!”',
    sceneLine: '승강항 난간에서 센 바람이 밧줄을 때린다. 선장과 평형지기가 깃발을 붙들고, 발 묶인 여행자들이 초조해한다.',
    sides: [
      {label: '바람 잦아들기 대기', detail: '무리하지 않고 역풍이 멎을 때까지 안전히 기다린다'},
      {label: '급한 짐 계단 운반', detail: '꼭 필요한 약과 식량만 사람 손으로 계단길을 오른다'},
    ],
    enterLine: '바람이 몰아치는 승강항 난간으로 다가가, 선장과 발이 묶인 여행자들의 사정을 묻는다.',
    climaxLine: '승강항 대기소 앞에서 바람 측정과 짐 목록을 바탕으로 출발과 계단 운반 중 길을 정한다.',
  },
  'harvest-ascent': {
    quote: '“갓 달군 햇쇠가 식기 전에 올려야 해요!” “아니, 말린 밀이 먼저 가야 위층 밥솥이 돌아가지!”',
    sceneLine: '가을 상행선 앞에 노을쇠 장인의 철 상자와 식당 주인의 밀자루가 산더미처럼 맞서 쌓여 있다.',
    sides: [
      {label: '햇쇠 먼저 선적', detail: '위층 공방과 장비 수리에 급한 햇쇠부터 먼저 올린다'},
      {label: '말린 밀 먼저 선적', detail: '겨울을 앞둔 위층 식량인 말린 밀부터 먼저 올린다'},
    ],
    enterLine: '가을 상행선 잔교로 다가가, 햇쇠와 말린 밀을 두고 실랑이하는 장인과 식당 주인 사이에 선다.',
    climaxLine: '상행선 선적 마감 앞에 서서, 양쪽 사정과 적재표를 근거로 첫 배에 실을 짐을 정한다.',
  },
  'dry-garden': {
    quote: '“일 년에 딱 며칠 마르는 뜰인데, 아이들 놀이판 위로 수레가 지나가면 금이 다 지워져요!”',
    sceneLine: '물이 빠진 정원 마당에 햇볕이 쨍하다. 아이들은 돌금을 지키고, 이주 가족은 젖은 이불을 널 자리를 찾는다.',
    sides: [
      {label: '널빤지 우회로', detail: '놀이판을 비켜 널빤지를 깔아 수레와 놀이 둘 다 지킨다'},
      {label: '수레 하루 연기', detail: '오늘은 이불과 아이들 놀이판에 볕을 온전히 내어 준다'},
    ],
    enterLine: '햇볕이 든 물버들뜰 마른 마당으로 들어가, 아이들과 경첩 수레꾼의 이야기를 듣는다.',
    climaxLine: '마른 뜰 한가운데에 모여, 널빤지 길과 하루 연기 가운데 온 동네가 웃을 방법을 제안한다.',
  },
});

const CATEGORY_COMPANION_LINES = {
  politics: {
    eye: '“표면 문구보다 두 쪽 장부 숫자가 어디서 어긋났는지부터 봐야 해. 같이 가 볼까?”',
    hand: '“말싸움만 길어지면 결국 현장에서 일하는 사람들만 고생이지. 가서 손이라도 보태자.”',
    talk: '“양쪽 다 나름의 사정이 있을 거야. 직접 가서 사람들 얘기부터 들어 보는 게 어때?”',
  },
  economy: {
    eye: '“운임이나 배차가 꼬일 땐 꼭 빠진 줄이 하나 있더라. 내가 곁에서 같이 살펴볼게.”',
    hand: '“짐이 밀리면 온 동네가 멈추지. 잠깐 들러서 현장 분위기라도 보고 올까?”',
    talk: '“서로 손해 볼까 봐 날이 서 있네. 중간에서 말만 잘 이어 줘도 풀릴 텐데.”',
  },
  history: {
    eye: '“오래된 기록엔 늘 지워진 이유가 남아 있어. 시간 되면 같이 들춰 보자.”',
    hand: '“직접 걸어 보고 만져 봐야 알 수 있는 흔적 같아. 꽤 흥미로운 일인데?”',
    talk: '“옛일을 기억하는 어르신들 얘기가 재밌을 거야. 가서 한 번 청해 볼래?”',
  },
  relief: {
    eye: '“시간이 빠듯한 일이네. 현장 동선부터 빠르게 훑어 두는 게 좋겠어.”',
    hand: '“사람이 급한 일이라면 망설일 거 없지. 지금 당장 가서 손 보태자.”',
    talk: '“다들 당황해 있을 때야. 우리가 가서 차분히 정리해 주면 큰 힘이 될 거야.”',
  },
  festival: {
    eye: '“마을 사람들 표정이 살아나는 날이네. 구경 삼아 잠깐 들러 봐도 좋겠어.”',
    hand: '“이런 날은 같이 몸 움직여야 제맛이지. 잠깐 거들어 주고 한숨 돌릴까?”',
    talk: '“따뜻한 일이네. 모처럼 전투 생각 접고 사람들 사이에 섞여 보는 건 어때?”',
  },
  omen: {
    eye: '“단순한 헛소문인지 진짜 위층 흔적인지, 내 눈으로 직접 확인해 보고 싶은데.”',
    hand: '“무슨 물건이든 함부로 두면 탈이 나지. 가까이 가서 살펴보는 편이 안전해.”',
    talk: '“사람들 입에 오르내리는 데엔 다 까닭이 있어. 슬쩍 가서 이야기나 들어 보자.”',
  },
};

const NAMED_COMPANION_VOICE = {
  '차무연': {
    politics: '“서류 두 장 숫자가 다르면 단순 실수가 아닐 텐데. 갈 거면 나도 곁에서 좀 보지.”',
    economy: '“운임 장부 빈칸 찾는 건 내 쪽이 빠를지도 몰라. 들러 볼 생각 있어?”',
    relief: '“지체하면 늦어. 동선부터 짚어 둘 테니 바로 움직이자.”',
    omen: '“위층 풍문은 반은 허풍이고 반은 경고야. 직접 보고 가려내자고.”',
  },
  '원새벽': {
    politics: '“야, 이거 꽤 시끄러워질 소식인데? 구경만 하기엔 아깝지 않아?”',
    economy: '“돈과 짐이 얽힌 판엔 꼭 숨은 얘기가 하나씩 있더라고. 같이 가 볼래?”',
    history: '“옛 기록에 지워진 이름이라… 이거 회보에 실어도 대박이겠는데?”',
    omen: '“오, 재밌는 풍문 떴다! 진짜인지 아닌지 가서 캐 보자!”',
  },
  '백해든': {
    economy: '“도르래든 광차든, 쇠랑 이음새가 걸린 일이면 내가 한 번 봐야 직성이 풀리지.”',
    relief: '“장비나 들것이 버틸지부터 봐야 해. 급한 일이면 바로 가자.”',
    politics: '“현장 사정도 모르고 책상머리에서 정하면 꼭 탈이 나더라. 가서 직접 보자.”',
  },
  '사현서': {
    politics: '“양쪽 입장이 첨예하군요. 섣불리 편들기 전에 근거부터 차분히 모아 두시죠.”',
    history: '“남겨진 기록과 실제 현장을 대조해 볼 가치가 충분합니다.”',
    omen: '“확인되지 않은 풍문일수록 사실과 추측을 분명히 갈라 두어야 합니다.”',
  },
  '도의현': {
    relief: '“다치는 사람이 나오기 전에 움직이는 게 낫겠어요. 제가 곁을 지키겠습니다.”',
    festival: '“모처럼 마을에 온기가 도는 일이네요. 잠시 들러 보셔도 좋겠습니다.”',
  },
};

const INTEREST_WAY = {STR: 'hand', DEX: 'hand', VIT: 'hand', WIS: 'talk', LUK: 'eye', INT: 'eye'};

export function worldEventRpHook(archetype) {
  const custom = archetype && WORLD_EVENT_RP[archetype.id];
  if (custom) return custom;
  const opts = archetype?.choice?.options || [];
  return {
    quote: archetype?.omen ? '“' + archetype.omen + '”' : '',
    sceneLine: archetype?.notice || '',
    sides: opts.slice(0, 2).map(o => ({label: o.label, detail: ''})),
    enterLine: '「' + (archetype?.title || '소식') + '」 현장에 다가가 사람들 이야기를 듣는다.',
    climaxLine: '「' + (archetype?.title || '소식') + '」 절정 자리에 서서 모아 온 근거로 입장을 밝힌다.',
  };
}

export function worldEventCompanionNote(state, card) {
  const party = travellingParty(state);
  if (!party.length) return null;
  // Pick deterministically per event so it doesn't jitter on every re-render.
  let sum = 0;
  for (let i = 0; i < (card?.id || '').length; i++) sum = (sum * 31 + card.id.charCodeAt(i)) >>> 0;
  const name = party[sum % party.length];
  const src = NPC_PORTRAITS[name];
  const portrait = src ? (localNpcPortrait(src, {size: 's'}) || src) : '';
  const named = NAMED_COMPANION_VOICE[name]?.[card.category];
  let line = named;
  if (!line) {
    const profile = npcGrowthProfile(name);
    const style = profile.evidenceKinds?.includes('research') ? 'eye' : (INTEREST_WAY[profile.statOrder?.[0]] || 'talk');
    line = CATEGORY_COMPANION_LINES[card.category]?.[style] || CATEGORY_COMPANION_LINES.politics.talk;
  }
  return {name, portrait, roleTag: '동행 중', line};
}

// 소식 카드의 「현장에 끼어들기 / 화제 꺼내기 / 절정 RP」 단추가 장면 턴(act)으로 넘길 자연스러운 플레이어 선언.
export function worldEventRpDeclaration(state, card, mode = 'enter') {
  if (!card) return '';
  const hook = worldEventRpHook({id: card.archetypeId, title: card.title, omen: card.omen, notice: card.notice});
  const party = travellingParty(state);
  const companion = party[0] || '';
  if (mode === 'climax') {
    const ev = card.evidence || {measure: 0, testimony: 0, record: 0};
    const evSummary = ['측정 ' + ev.measure, '증언 ' + ev.testimony, '기록 ' + ev.record].join(' · ');
    return '「' + card.title + '」 ' + hook.climaxLine + ' (모은 근거: ' + evSummary + ')';
  }
  if (mode === 'talk') {
    if (companion) {
      return companion + '에게 ' + card.placeName + '의 「' + card.title + '」 소식을 꺼내며 어떻게 보는지 묻는다. (' + card.notice + ')';
    }
    return '주변 사람들에게 ' + card.placeName + '의 「' + card.title + '」 소식을 꺼내며 무슨 사정인지 묻는다.';
  }
  // mode === 'enter'
  if (card.here) {
    return '「' + card.title + '」 ' + hook.enterLine;
  }
  if (companion) {
    return companion + '에게 ' + card.placeName + '에서 벌어진 「' + card.title + '」 일을 이야기하며 가 볼지 의논한다.';
  }
  return card.placeName + '의 「' + card.title + '」 소식을 떠올리며 출발 채비를 가늠한다.';
}

export function waxSealForTemper(temperId, isClimaxNow = false) {
  if (isClimaxNow || temperId === 'urgent') return './assets/mail/wax-express.webp';
  if (temperId === 'slow' || temperId === 'paused') return './assets/mail/wax-mail.webp';
  return './assets/mail/wax-official.webp';
}

export function placeThumbFor(placeId) {
  return placeById[placeId]?.art || './assets/bellgate.webp';
}
