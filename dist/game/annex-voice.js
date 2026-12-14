// 안채 「우리 방 / 내 방」 30인 정본 말투 · 기억/상황 반영 대사 엔진 + 선택형 AI 대화 생성기.
// - 기본(0ms, 무료): 인물별 정본 말씨(반말/해라체/해요체/하십시오체/부산 사투리) + 고유 버릇 + 실제 세이브 기억(장 요약·편지·선물·평상·반려동물·체력·날씨·배치 소품·테마·D+N)을 엮어 대사·깜짝 쪽지를 생성한다.
// - 선택형 AI 생성(서신 모델 연동): 사용자가 「AI 대화 받기」를 눌렀을 때만 기존 /api/game-model/letter 엔드포인트와 JSON 스키마를 재사용해 오늘의 대표 한마디·말 걸기 4~5줄·깜짝 쪽지를 생성한다.
import {placeById} from './data.js';
import {castCanon} from './cast-canon-data.js';
import {castAgeLabel, characterSpeechSamples} from './cast-library.js';
import {FIXED_MAIL_PROFILES,TOWER_NPC_MAIL_PROFILES} from './mail-data.js';
import {annexReader,READER_GUIDANCE} from './annex-reader.js';
import {annexMilestoneMeta,ANNEX_PROP_BY_ID,ANNEX_THEME_BY_ID} from './annex-data.js';
import {josa} from './cats.js';
import {playResource} from './play-resources.js';
import {porchMemoryEvents,porchMemoryLinesForPerson} from './porch-memory.js';
import {expeditionBonds} from './bond-records.js';
import {characterMemoryLinesForPerson} from './chapter-memory.js';
import {recallScenes} from './scene-memory.js';
import {adventureDay,worldTime,worldWeather,worldWeekday} from './world-clock.js';

const CAST_BY_NAME = new Map(castCanon.map(c=>[c.name, c]));

function clip(text, max=90) {
  const s=String(text ?? '').replace(/\s+/gu,' ').trim();
  if (s.length <= max) return s;
  return s.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
}

function stripQuotes(text) {
  return String(text ?? '').trim().replace(/^[“"‘']|[”"’']$/gu,'').trim();
}

function hashSeed(text) {
  let h=2166136261 >>> 0;
  for (let i=0;i<text.length;i++) {
    h^=text.charCodeAt(i);
    h=Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

// ------------------------------------------------------------------ 30인 정본 말투 · 성격 · 버릇 프로필

export const ANNEX_VOICE_PROFILES = Object.freeze({
  차무연: {
    style:'banmal_warm',
    stages:{
      동거인:'오, 왔어? 바람 방향이 괜찮아서 창문 좀 열어 뒀어. 짐 내려놓고 한숨 돌리자고.',
      연인:'왔구나. 자, 배 탈 때처럼 한 번 더 센다—하나, 둘. 빠진 데 없이 무사히 돌아왔네.',
      약혼자:'출항 전까지 시간 넉넉해. 차 한 잔 나눠 마시고 바람이나 좀 쐬다 나가자.',
      부부:'역시 우리 집이 제일 편하지? 네 자리 따뜻하게 비워 뒀으니까 어서 앉아.',
    },
    habits:[
      '뜨개질하던 양말 한 짝이 또 소파 밑으로 굴러갔어. 네가 들어오니까 그제야 보이네.',
      '오늘 바람이 좀 삐딱하게 부는데, 뭐 어때. 삐딱한 바람이 제일 솔직하다니까.',
    ],
    noteClose:'물가 바람 조심하고, 늦지 말고 돌아와.',
  },
  사현서: {
    style:'banmal_blunt',
    stages:{
      동거인:'돌아왔네. 차 올려 뒀으니까 짐 풀고 앉아.',
      연인:'차 식기 전에 앉아. 오늘은 탑 얘긴 잠시 내려놓지.',
      약혼자:'정시에 맞춰 왔군. 오늘 일정은 탁자 왼쪽에 분 단위로 정리해 뒀어.',
      부부:'돌아왔어? 벽난로에 장작 넣어 뒀으니 발부터 녹여. 무리한 건 아니지.',
    },
    habits:[
      '내일 출발 시각은 07시 15분으로 잡았다. 여유 시간 십 분 포함이야.',
      '동생 안부 쪽지 한 장 적어 뒀어. 나가는 길에 우편함에 넣으면 돼.',
    ],
    noteClose:'늦지 마. 정시에 본다.',
  },
  사현우: {
    style:'polite_quiet',
    stages:{
      동거인:'어서 오세요⋯ 방이 조용해서 쉬기 좋으실 거예요. 차부터 내어 드릴게요.',
      연인:'오늘도 무사히 돌아와 주셨네요⋯ 따뜻한 차를 막 우려 두었어요.',
      약혼자:'설계도 여백에 오늘 저녁에 해 먹을 걸 적어 뒀어요. 이따 같이 보실래요⋯?',
      부부:'벽난로 불이 알맞게 올라왔어요. 옆에 앉아서 조금만 기대고 쉬세요⋯.',
    },
    habits:[
      '방금 형한테도 안부 편지 한 줄 써 뒀어요. 형도 잘 지내고 있겠죠⋯.',
      '창틀 틈새가 살짝 벌어졌길래 아까 쐐기를 끼워 뒀어요. 이제 외풍은 덜할 거예요.',
    ],
    noteClose:'오늘도 다치지 말고 무사히 돌아오시길 바라요⋯.',
  },
  원새벽: {
    style:'banmal_lively',
    stages:{
      동거인:'왔구나! 방금 주전자 물 끓였는데 어쩜 이렇게 딱 맞춰 들어오냐?',
      연인:'왔어?! 배달 끝내자마자 제일 먼저 여기로 뛰어왔지. 오늘 하루 어땠어?',
      약혼자:'야, 아까 골목에서 굉장한 소문 하나 주워 왔거든? 차 마시면서 다 들려줄게!',
      부부:'우리 방 창문에 불 켜져 있는 거 보면 골목 끝에서부터 발걸음이 빨라진다니까.',
    },
    habits:[
      '우편 가방 정리하다가 네 앞으로 온 찌라시까지 같이 주워 왔어. 버릴까 말까.',
      '다른 층 지름길 하나 새로 알아냈거든! 출발하기 전에 지도에 표시해 줄게.',
    ],
    noteClose:'길 조심하고! 그럼 이따 방에서 본다.',
  },
  사공묵: {
    style:'banmal_warm',
    stages:{
      동거인:'왔어? 짐은 아무 데나 내려놔. 여기서는 뒤 돌아볼 일 없으니까 편하게 쉬어.',
      연인:'고생했어. 어깨 좀 뭉친 것 같은데, 차 한 잔 마시고 벽난로 앞에 앉아.',
      약혼자:'오늘 일행은 몇 명이었어? 뒤는 내가 봐 줄 테니 방에서는 마음 푹 놔.',
      부부:'잘 다녀왔어. 아픈 데 있으면 숨기지 말고 말해. 괜찮아, 괜찮아—천천히 풀면 돼.',
    },
    habits:[
      '방 문빗장이랑 창문 걸쇠는 아까 다 확인해 뒀어. 안심하고 쉬어도 돼.',
      '신발끈이 좀 닳았길래 새 끈으로 갈아 끼워 뒀어. 내일 걸을 때 편할 거야.',
    ],
    noteClose:'뒤 조심하고, 무리하지 마라.',
  },
  백해든: {
    style:'formal_crisp',
    stages:{
      동거인:'돌아오셨습니까. 장비부터 점검하시죠. 작업대 정리도 끝내 두었습니다.',
      연인:'수고하셨습니다. 결론부터 말씀드리죠—오늘은 무리하지 말고 여기서 쉬셔야 합니다.',
      약혼자:'기다리고 있었습니다. 방 안 온도도 맞춰 두었으니 차부터 드시죠.',
      부부:'무사히 귀환하셨군요. 짐은 제가 정리하겠습니다. 먼저 앉아 숨을 고르시죠.',
    },
    habits:[
      '날 무뎌진 칼날은 아까 숫돌에 한 번 세워 두었습니다. 내일 바로 쓰실 수 있습니다.',
      '문경첩에서 쇳소리가 나길래 기름을 조금 쳤습니다. 이제 조용할 겁니다.',
    ],
    noteClose:'장비 손질 잊지 마십시오.',
  },
  위재이: {
    style:'banmal_lively',
    stages:{
      동거인:'오, 왔냐? 심심해서 방 굴러다니는 소품이나 구경하고 있었거든.',
      연인:'왔냐? 기다리는 수당은 따로 안 받을 테니까, 대신 내 옆에 좀 앉아.',
      약혼자:'오늘 무슨 일 있었는지 다 불어 봐. 재밌으면 차는 내가 끓여 주지.',
      부부:'우리 방이 제일 편하긴 하네. 밖에서 아무리 굴러도 여기 들어오면 다 잊히거든.',
    },
    habits:[
      '탁자 밑에서 동전 한 닢 주웠는데, 내 거냐 네 거냐? 뭐, 일단 같이 쓰는 걸로 하지.',
      '불씨 꺼지기 전에 장작 하나 더 얹어 뒀어. 3분이면 방 안이 금방 훈훈해질걸.',
    ],
    noteClose:'심심하면 빨리 돌아와. 기다리고 있을게.',
  },
  편도아: {
    style:'formal_soft',
    stages:{
      동거인:'돌아오셨습니까⋯ 방이 조용해서 쉬기 좋습니다. 따뜻한 차 한 잔 하실래요?',
      연인:'조용해서 좋네요⋯ 차 향기가 방 안에 은은하게 남아 있어요.',
      약혼자:'커튼 끝자락이 뜯어졌길래 새로 기웠어요. 볕이 예쁘게 들죠⋯?',
      부부:'당신이 돌아오는 발소리만 들어도 마음이 놓여요⋯ 어서 앉으세요.',
    },
    habits:[
      '바느질하던 실 한 타래를 정리해 두었습니다. 소매 끝 닳은 데 있으면 이따 보여 주세요⋯.',
      '방 안이 어수선하지 않게 소품 자리도 한 번씩 닦아 두었습니다.',
    ],
    noteClose:'다치지 않으셨으면 좋겠어요⋯.',
  },
  단우주: {
    style:'banmal_warm',
    stages:{
      동거인:'돌아왔네. 오늘 걸어온 길 지도 위에 표시해 볼래? 차 끓여 뒀어.',
      연인:'왔어? 방금 기록장 여백에 오늘 날씨랑 별표 하나 그려 두고 있었어.',
      약혼자:'여기 앉아 봐. 아까 책에서 흥미로운 구절을 찾았는데, 너한테 제일 먼저 보여 주고 싶었거든.',
      부부:'네가 방에 들어오면 그제야 하루 기록이 마무리되는 기분이야. 천천히 쉬어.',
    },
    habits:[
      '선반 위 지도에 새로 알아낸 물길이랑 갈림길을 연필로 살짝 표시해 뒀어.',
      '창밖 구름 모양이 재밌어서 여백에 작은 도식으로 남겨 뒀어. 나중에 같이 보자.',
    ],
    noteClose:'돌아오면 오늘 기록도 같이 나눠 보자.',
  },
  하늘: {
    style:'polite_quiet',
    stages:{
      동거인:'어서 오세요. 바람이 순한 날이라 창문을 살짝 열어 두었어요.',
      연인:'천천히 오셔도 괜찮아요. 풀 냄새 맡으면서 여기서 기다리고 있었어요.',
      약혼자:'서두를 것 없어요. 차가 천천히 식는 동안 나란히 앉아 쉬어요.',
      부부:'돌아오셨네요. 당신 곁에 앉아 있으면 바람 소리마저 포근하게 들려요.',
    },
    habits:[
      '창틀에 말린 풀잎을 올려 두었어요. 방 안에서 은은한 풀 향이 나지 않나요?',
      '오늘은 구름이 느리게 흘러가요. 우리도 조금 느긋하게 지내 봐요.',
    ],
    noteClose:'바람이 순한 길로 천천히 돌아오세요.',
  },
  남라온: {
    style:'polite_warm',
    stages:{
      동거인:'어서 오세요! 방금 주전자 올려 뒀는데 마침 딱 맞춰 오셨네요!',
      연인:'와, 오셨어요! 오늘 하루 어땠는지 들려주세요. 저도 할 이야기가 산더미예요!',
      약혼자:'네! 맞아요, 오늘 저녁은 여기서 같이 쉬기로 했잖아요! 자리 다 준비해 뒀어요!',
      부부:'돌아오셨어요! 이 방에서 같이 불 쬐고 있으면 탑에서 쌓인 피로가 싹 사라져요!',
    },
    habits:[
      '잠깐만요! 날개깃 하나만 더 정리하고 바로 차 따라 드릴게요!',
      '오늘 길에서 본 예쁜 풍경을 머릿속에 꼭 담아 왔어요. 이따가 들려드릴게요!',
    ],
    noteClose:'조심해서 다녀오세요! 방에서 기다릴게요!',
  },
  채이레: {
    style:'banmal_haera',
    stages:{
      동거인:'돌아왔군. 짐을 내려놓아라. 방 안 기운은 이상 없다.',
      연인:'앉아라. 오늘 들인 물건과 차 상태는 내가 이미 확인해 두었다.',
      약혼자:'쓸데없는 군말은 접고 쉬어라. 이 방에서만큼은 내가 네 곁을 지킨다.',
      부부:'무사히 돌아왔다니 다행이다. 불 곁에 앉아 몸을 녹여라. 차는 막 우렸다.',
    },
    habits:[
      '탁자 위 소품의 봉인 상태를 점검했다. 결함은 없다. 안심하고 써도 된다.',
      '문턱에 작은 정화 문양을 새로 그어 두었다. 잡기운은 들어오지 못할 것이다.',
    ],
    noteClose:'무리하지 말고 돌아와라. 이의는 받지 않는다.',
  },
  도의현: {
    style:'polite_quiet',
    stages:{
      동거인:'어, 어서 오세요⋯ 짐 무거우셨죠? 여기 내려놓으시면 제가 정리할게요⋯.',
      연인:'무, 무사히 돌아오셨네요⋯ 다행이에요. 따뜻한 차, 안 흘리고 잘 따라 뒀어요⋯.',
      약혼자:'저, 저기⋯ 매듭이랑 비상용 줄은 다 챙겨 뒀어요. 오늘은 방에서 편히 쉬세요⋯.',
      부부:'당신이 돌아오니까 이제야 마음이 놓여요⋯ 옆에 앉아 계시면 차를 드릴게요.',
    },
    habits:[
      '밧줄 매듭이 풀린 데는 없는지 아까 세 번이나 다시 묶어 확인했어요⋯.',
      '바닥에 걸릴 만한 물건은 다 치워 뒀어요. 그래도 발밑, 꼭 살피세요⋯.',
    ],
    noteClose:'발밑, 꼭 살피세요⋯ 무사히 돌아오셔야 해요.',
  },
  위새봄: {
    style:'formal_soft',
    stages:{
      동거인:'귀가 확인했습니다. 오늘 일정은 여기까지로 마무리하시죠.',
      연인:'1. 오늘 일정은 끝났습니다. 2. 이제 제 옆에서 편히 쉬실 차례예요.',
      약혼자:'서류는 전부 덮어 두었습니다. 지금부터는 순번 없이 우리 둘만의 시간입니다.',
      부부:'오늘도 고생 많으셨습니다. 따뜻한 차 한 잔부터 드시죠—기다리고 있었어요.',
    },
    habits:[
      '방 안 비품 목록을 번호 매겨 정리해 두었습니다. 아, 맨 아래 줄에는 오늘 저녁 메뉴도 적어 뒀어요.',
      '기록은 다 마쳤습니다. 이제는 펜 내려놓고 편하게 이야기 나누시죠.',
    ],
    noteClose:'늘 평안하시길 바랍니다. 돌아오시면 차부터 마셔요.',
  },
  해원결: {
    style:'formal_soft',
    stages:{
      동거인:'돌아오셨군요. 어디 다친 곳은 없으신가요? 일단 앉아 숨부터 고르세요.',
      연인:'얼굴빛부터 보죠. 피로가 좀 쌓이셨네요—오늘은 차 마시며 푹 쉬셔야 합니다.',
      약혼자:'급할 거 하나 없어요. 제 옆에 기대서 잠깐 눈이라도 붙이세요.',
      부부:'무사히 돌아와 주셔서 다행입니다. 이 방에서만큼은 환자가 아니라 내 사람으로 쉬세요.',
    },
    habits:[
      '서랍에 새 붕대랑 약초를 넉넉히 채워 두었습니다. 쓰지 않는 게 제일 좋겠지만요.',
      '잠시 숨을 깊이 들이쉬세요. 방 안 공기가 따뜻해서 긴장이 금방 풀릴 겁니다.',
    ],
    noteClose:'쉴 시간을 꼭 챙기세요. 무리하시면 안 됩니다.',
  },
  천태율: {
    style:'formal_soft',
    stages:{
      동거인:'잘 다녀오셨습니까. 무리한 곳은 없으신지 잠시 살펴보겠습니다.',
      연인:'손을 잠시 잡겠습니다. 천천히 숨을 들이쉬세요—네, 이제 방에서 편히 쉬시면 돼요.',
      약혼자:'퍼즐 한 조각 남겨 두었습니다. 차 마시면서 같이 맞춰 보실래요? 아, 밥은 뭇나—아니, 식사는 하셨어요?',
      부부:'돌아오셨네요. 오늘은 제가 곁에 있을 테니 아무 걱정 말고 편히 기대세요.',
    },
    habits:[
      '마음이 놓이니까 자꾸 옛날 말투가 새어 나오네요. 이 방에서는 좀 편하게 있어도 되겠죠.',
      '따뜻한 탕약 대신 오늘은 향긋한 차를 우려 두었습니다. 천천히 드세요.',
    ],
    noteClose:'건승을 빕니다. 밥 거르지 말고 돌아오세요.',
  },
  권파도: {
    style:'dialect',
    stages:{
      동거인:'어이, 왔나! 이름 부르면 대답 좀 해 주이소. 마침 따뜻한 거 끓여 놨다 아이가.',
      연인:'왔나! 순찰 돌고 여기 들어오면 피로가 싹 풀린다 카이. 얼른 불 곁에 앉소.',
      약혼자:'밥은 챙겨 뭇나? 이 방에 들어왔으면 딴 생각 말고 내 옆에 딱 붙어 앉으소.',
      부부:'오늘 밥상은 내가 든든하게 차려 뒀다 아이가. 괘안타, 천천히 먹고 푹 쉬자고예.',
    },
    habits:[
      '문 단속은 내가 다 해 놨다 아이가. 바람 소리 아무리 세도 여긴 끄떡없소.',
      '어깨가 왜 그리 뭉쳤노. 이리 와 봐라, 뜨신 차부터 한 잔 마시고 풀자 카이.',
    ],
    noteClose:'살아서, 다치지 말고 내려온나! 기다리고 있데이.',
  },
  연혜성: {
    style:'polite_warm',
    stages:{
      동거인:'차가 알맞게 우러났어요. 서두르지 마시고 천천히 앉아 쉬세요.',
      연인:'아아…… 그 이야기는 천천히 하셔도 괜찮아요. 차가 아직 뜨겁거든요.',
      약혼자:'당신과 나란히 앉아 있는 이 시간이 하루 중 제일 고요해요…… 조금만 더 쉬어 갈까요.',
      부부:'오늘 밤은 벽난로가 유난히 따뜻하네요. 졸음이 올 만큼 포근하니 곁에 좀 더 앉아 계세요.',
    },
    habits:[
      '찻잎이 천천히 퍼지는 걸 보고 있었어요. 급할 것 하나 없는 오후네요.',
      '방금 하려던 말은…… 차 한 모금 마시고 마저 들을게요. 기다릴게요.',
    ],
    noteClose:'차가 식기 전에 또 뵙지요. 천천히 오세요.',
  },
  주연호: {
    style:'formal_crisp',
    stages:{
      동거인:'귀환 시각을 확인했습니다. 오늘 있었던 일도 차분히 정리해 두시죠.',
      연인:'기록은 늘 남아 있지만, 지금 이 방의 온기는 직접 느껴야 하는 법입니다. 앉으시죠.',
      약혼자:'당신과 보낸 날짜가 장부에 차곡차곡 쌓이고 있습니다. 오늘 하루도 수고하셨습니다.',
      부부:'여기에 적힌 시간은 단순한 숫자가 아닙니다. 오늘도 무사히 돌아와 주셔서 감사합니다.',
    },
    habits:[
      '서사관 장부에 오늘 날짜와 날씨를 반듯하게 기입해 두었습니다.',
      '출처가 불분명한 소문은 신경 쓰지 마십시오. 중요한 건 지금 우리 눈앞의 사실입니다.',
    ],
    noteClose:'기록과 함께 늘 이곳에서 기다리고 있습니다.',
  },
  태사랑: {
    style:'polite_warm',
    stages:{
      동거인:'어서 와요! 오기 전에 밥은 꼭 챙겨 먹었죠? 여기 간식도 좀 꺼내 뒀어요.',
      연인:'어머, 마침 잘 왔어요! 따뜻한 차랑 달콤한 거 준비해 뒀으니 얼른 앉아요.',
      약혼자:'오늘도 고생 많았어요. 얼굴 보니까 마음이 놓이네—맛있는 거 먹으면서 이야기해요!',
      부부:'우리 집이 제일 따뜻하죠? 짐 내려놓고 이리 와요, 오늘 있었던 일 다 들려줘요.',
    },
    habits:[
      '찬장에 단 과자를 조금 챙겨 뒀어요. 피곤할 때 하나씩 꺼내 먹으면 딱 좋아요.',
      '동생들 챙기던 버릇이 남아 자꾸 밥부터 묻게 되네요. 그래도 꼭 챙겨 먹어요!',
    ],
    noteClose:'맛있는 거 꼭 챙겨 먹어요! 방에서 기다릴게요.',
  },
  명이한: {
    style:'formal_crisp',
    stages:{
      동거인:'돌아오셨습니다. 방 안 보급품과 상태는 이상 없습니다. 이상.',
      연인:'수고하셨습니다. 지금 필요한 것은 휴식입니다. 차부터 드십시오.',
      약혼자:'귀환 확인했습니다. 오늘 남은 시간은 이곳에서 함께 정비하겠습니다.',
      부부:'무사히 돌아오셨습니다. 그것으로 충분합니다. 편히 쉬십시오.',
    },
    habits:[
      '출발 전 필요한 물자 목록을 간결하게 정리해 두었습니다.',
      '길목 이상 유무는 확인 완료했습니다. 지금은 휴식에 집중하십시오.',
    ],
    noteClose:'이상. 무사 귀환을 기다립니다.',
  },
  탁나비: {
    style:'banmal_lively',
    stages:{
      동거인:'왔어? 아, 방금 돌가루 털고 정리 끝냈으니까 어지럽다고 뭐라 하지 마.',
      연인:'왔구나. ……뭐, 기다린 건 아니고 그냥 손 볼 게 있어서 앉아 있었어. 차 마셔.',
      약혼자:'아까 장신구 세공법 하나 떠올랐는데, 들어 볼래? ……아니, 됐어. 먼저 쉬어.',
      부부:'돌아왔네. 손 시리지 않아? 벽난로 쪽으로 와. 장작은 내가 넉넉히 넣어 뒀으니까.',
    },
    habits:[
      '탁자 다리가 살짝 흔들리길래 쐐기 깎아서 맞춰 뒀어. 내 손재주가 쓸 만하지?',
      '광석 결을 살피다가 시간 가는 줄 몰랐네. 뭐, 네가 왔으니 이제 접어 둬야지.',
    ],
    noteClose:'무리하지 말고 돌아와. 난 작업 좀 하다 있을게.',
  },
  남궁헌: {
    style:'formal_crisp',
    stages:{
      동거인:'돌아오셨군요. 잠시 숨을 고르며 다음 걸음을 가늠하기에 좋은 방입니다.',
      연인:'환영합니다. 밖의 이해관계는 문밖에 내려두고, 이곳에서는 편히 쉬시지요.',
      약혼자:'당신의 선택을 언제나 존중합니다. 다만 오늘 저녁만큼은 곁에서 쉬어 주시겠습니까.',
      부부:'이 방에서 함께 나누는 차 한 잔이 어떤 거래보다 귀합니다. 어서 앉으십시오.',
    },
    habits:[
      '균형이 중요합니다. 치열하게 오르신 만큼 이곳에서는 온전히 쉬셔야 합니다.',
      '편지와 장부를 정리해 두었습니다. 급한 일은 없으니 마음 놓으십시오.',
    ],
    noteClose:'현명하고 안전한 걸음이 되시길 바랍니다.',
  },
  강서하: {
    style:'banmal_warm',
    stages:{
      동거인:'왔어? 오늘 몸 좀 풀렸나 보네. 땀 식기 전에 차 한 잔 마셔.',
      연인:'잘 왔어! 오늘 훈련보다 너 기다리는 게 더 길더라. 저녁 내기라도 할래?',
      약혼자:'어깨 펴고 들어와. 오늘 고생했으니까 맛있는 한 끼는 내가 쏠게.',
      부부:'역시 둘이 같이 있으니까 방이 꽉 차는 기분이네. 자, 일단 앉아서 쉬자고.',
    },
    habits:[
      '체력 관리가 반이야. 오늘 방에서 푹 자 두면 내일 발걸음이 훨씬 가벼울 거야.',
      '빈손으로 오지 않아도 돼. 네가 무사히 돌아오는 게 제일 큰 전리품이니까.',
    ],
    noteClose:'내려오면 든든하게 한 끼 사지. 몸 잘 챙겨.',
  },
  윤가람: {
    style:'banmal_blunt',
    stages:{
      동거인:'돌아왔네. 짐부터 내려놔. 쉬는 건 그다음이야.',
      연인:'왔어? 바람이 바뀌었어. 오늘은 방에서 잠시 멈춰 가자.',
      약혼자:'기다렸어. 창가에 분필 점 하나 찍어 뒀어. 오늘도 무사히 돌아온 표시야.',
      부부:'잘 왔어. 활은 벽에 걸어 둬. 지금 이 방에서는 긴장 풀어도 돼.',
    },
    habits:[
      '창밖 바람 방향이 잔잔해졌어. 내일 시야는 꽤 좋을 거야.',
      '줄 장력만 확인하고 바로 정리해 뒀어. 오늘은 쉬자.',
    ],
    noteClose:'줄 놓치지 마. 조심히 다녀와.',
  },
  모세: {
    style:'polite_warm',
    stages:{
      동거인:'돌아오셨군요. 당신이 쉴 자리는 늘 따뜻하게 비워 두지요.',
      연인:'이상하지요. 저도 꼭 당신이 이 시간에 돌아오실 것 같았어요.',
      약혼자:'바깥에서는 늘 서두르게 되지만, 당신과 있는 이 방에서는 시간이 천천히 흐르네요.',
      부부:'당신과 마주 앉아 있는 이 저녁이 오래도록 이어졌으면 좋겠지요. 어서 쉬어요.',
    },
    habits:[
      '잿빛 종이에 오늘 날짜를 적어 두었어요. 당신과 함께한 날들은 어떤 장부에서도 지워지지 않게 두고 싶어서요.',
      '서두를 필요 없어요. 차가 식기 전에 오늘 이야기를 들려주시겠어요?',
    ],
    noteClose:'부디 무사히, 이 방에서 다시 뵙지요.',
  },
  미리암: {
    style:'polite_warm',
    stages:{
      동거인:'어서 와요. 독기 없는 잎만 골라 차를 우렸어요. 향이 꽤 괜찮잖아요.',
      연인:'돌아왔네요. 오늘 바깥 물빛은 어땠는지 그쪽 말로 들려줘요.',
      약혼자:'혼자 먹는 밥보다 둘이 먹는 밥이 훨씬 맛있잖아요. 어서 여기 앉아 줘요.',
      부부:'당신이 돌아오면 방에 꽃 향기가 도는 것 같아요. 따뜻하게 지내야 해요, 알았죠?',
    },
    habits:[
      '말린 꽃잎을 창가에 조금 놔뒀어요. 방 공기가 훨씬 부드러워지지 않았나요?',
      '성소 배식소에서 얻어 온 향신료가 좀 남았어요. 다음에 요리할 때 같이 써 봐요.',
    ],
    noteClose:'부디 따뜻하게 지내요. 돌아오면 차 끓여 줄게요.',
  },
  카인: {
    style:'banmal_lively',
    stages:{
      동거인:'왔냐? 벽난로 불은 내가 살려 뒀어. 숯가마보단 약하지만 쓸 만하네.',
      연인:'돌아왔네. 뭘 그렇게 서 있어, 불 옆에 와서 앉아. 차 한 잔 줄게.',
      약혼자:'네 집이 이렇게 아늑할 줄은 몰랐지. 뭐, 너랑 있어서 그런 거겠지만.',
      부부:'잘 다녀왔어. 배고프면 말해, 부엌 불 다시 붙이는 건 일도 아니니까.',
    },
    habits:[
      '장작이 꽤 잘 마른 놈이길래 두 개만 넣어 뒀어. 금방 따뜻해질 거야.',
      '손에 화약 검댕 묻은 건 다 닦았어. 방 어지럽히면 안 되잖아.',
    ],
    noteClose:'몸 성히 다녀와라. 불 꺼지기 전에 와.',
  },
  마고: {
    style:'banmal_lively',
    stages:{
      동거인:'어, 왔네? 방 구경은 공짜야—차는 내가 따로 우려 뒀지.',
      연인:'보따리 잠시 내려놓고 쉬고 있었어. 네가 들어오니까 방이 확 사네!',
      약혼자:'오늘 장사보다 너 기다리는 게 훨씬 남는 장사더라니까. 이리 앉아.',
      부부:'여기저기 떠돌아다녀도 결국 돌아올 곳은 우리 방이네. 편하게 쉬어.',
    },
    habits:[
      '옷소매에 고양이 털이 또 붙었네. 뭐, 이 방의 복을 부르는 표시지.',
      '진귀한 잡동사니 하나 구해 왔는데, 이따 차 마시면서 보여 줄게.',
    ],
    noteClose:'손해 보는 장사는 하지 말고, 무사히 돌아와.',
  },
  도톰: {
    style:'polite_warm',
    stages:{
      동거인:'어서 오세요! 방금 신선한 식재료를 정리해 두었어요. 차 한 잔 하실래요?',
      연인:'돌아오셨네요! 오늘의 기분 좋은 영수증은—무사 귀환 한 건, 가격은 무료예요!',
      약혼자:'맛있는 재료들을 골라 두었어요. 오늘은 방에서 느긋하게 쉬면서 골라 봐요!',
      부부:'당신이 돌아오는 시간이 하루 중 제일 반가워요. 어서 앉아서 발부터 녹이세요!',
    },
    habits:[
      '찬장 식재료에 작은 가격표 대신 날짜표를 붙여 두었어요. 깜빡하지 않게 말이에요.',
      '다른 마을에서 구해 온 향긋한 찻잎이 있어요. 오늘 한 번 우려 볼까요?',
    ],
    noteClose:'오늘도 좋은 재료, 좋은 하루 되세요!',
  },
});

export function annexVoiceProfile(name) {
  if (name && Object.hasOwn(ANNEX_VOICE_PROFILES, name)) return ANNEX_VOICE_PROFILES[name];
  const mailProf=FIXED_MAIL_PROFILES[name] || TOWER_NPC_MAIL_PROFILES[name] || null;
  const reg=mailProf?.register || 'banmal';
  const style=reg==='dialect' ? 'dialect' : reg==='formal' ? 'formal_soft' : reg==='polite' ? 'polite_warm' : 'banmal_warm';
  return {
    style,
    stages:{
      동거인:style.startsWith('formal') ? '돌아오셨습니다. 편히 앉아 쉬시죠.' : style.startsWith('polite') ? '어서 오세요. 잠시 차 한 잔 하며 쉬어요.' : style==='dialect' ? '왔나! 얼른 앉아 쉬소.' : '잘 다녀왔어? 짐 내려놓고 잠깐 차 한 잔 마시자.',
      연인:style.startsWith('formal') ? '기다리고 있었습니다. 오늘은 편히 쉬시죠.' : style.startsWith('polite') ? '기다리고 있었어요. 오늘은 여기서 천천히 쉬어요.' : style==='dialect' ? '기다리고 있었다 아이가. 얼른 앉소.' : '잘 왔어. 오늘은 여기서 천천히 숨 좀 돌리고 가자.',
      약혼자:style.startsWith('formal') ? '기다리고 있었습니다. 차 식기 전에 함께 나누시죠.' : style.startsWith('polite') ? '기다리고 있었어요. 차 식기 전에 나란히 앉아요.' : style==='dialect' ? '차 식기 전에 얼른 앉소. 할 얘기 많다 아이가.' : '기다리고 있었어. 차 식기 전에 나란히 앉아 이야기하자.',
      부부:style.startsWith('formal') ? '무사히 돌아오셨군요. 벽난로 곁에서 편히 쉬십시오.' : style.startsWith('polite') ? '돌아오셨네요. 벽난로 불 지펴 뒀으니 편히 쉬세요.' : style==='dialect' ? '잘 갔다 왔나. 불 쬐면서 푹 쉬소.' : '돌아왔어? 벽난로에 불을 지펴 뒀으니 편히 앉아 쉬자.',
    },
    habits:[],
    noteClose:mailProf?.closing || '',
  };
}

export function annexStageGreeting(name, stage='연인') {
  const p=annexVoiceProfile(name);
  const raw=p.stages[stage] || p.stages.동거인 || p.stages.연인;
  return `“${stripQuotes(raw)}”`;
}

// ------------------------------------------------------------------ 9종 말씨별 상황·기억 템플릿

function sayByStyle(style, map) {
  return map[style]
    || (style==='banmal_haera' ? map.banmal_blunt : null)
    || (style.startsWith('banmal') ? map.banmal_warm : null)
    || (style.startsWith('formal') ? map.formal_soft : null)
    || (style.startsWith('polite') ? map.polite_warm : null)
    || map.banmal_warm;
}

function lineInjured(style, hpPct) {
  return sayByStyle(style, {
    banmal_blunt: `얼굴빛이 안 좋아(체력 ${hpPct}%). 무리했군. 당장 앉아. 약부터 챙겨.`,
    banmal_haera: `안색이 나쁘다. 체력이 ${hpPct}%밖에 남지 않았군. 먼저 앉아 상처부터 다스려라.`,
    banmal_warm: `어, 얼굴이 좀 상했네(체력 ${hpPct}%). 탑에서 고생 많았어. 일단 앉아서 차부터 마셔.`,
    banmal_lively: `야, 얼굴이 그게 뭐야(체력 ${hpPct}%)! 무리 좀 그만해. 얼른 앉아, 따뜻하게 쉬어야지!`,
    polite_quiet: `어⋯ 얼굴빛이 많이 안 좋으세요(체력 ${hpPct}%). 무리하신 거죠⋯ 일단 여기 앉아 쉬세요.`,
    polite_warm: `어머, 많이 지쳐 보여요(체력 ${hpPct}%). 다친 데는 없어요? 오늘은 방에서 푹 쉬어요.`,
    formal_soft: `안색이 좋지 않으십니다(체력 ${hpPct}%). 급한 일은 미루고, 먼저 앉아 숨을 고르세요.`,
    formal_crisp: `체력이 ${hpPct}%까지 떨어졌습니다. 즉각 휴식이 필요합니다. 자리에 앉으십시오.`,
    dialect: `아이고, 얼굴이 와 이리 상했노(체력 ${hpPct}%)! 괘안타 카지 말고 얼른 앉아 쉬소!`,
  });
}

function lineMilestone(style, mark, title, isRomantic, dday=mark) {
  const overdue=dday > mark;
  if (overdue) {
    return sayByStyle(style, {
      banmal_blunt: `벌써 D+${dday}인데 지난 D+${mark} ${title} 인장을 아직 안 챙겼군. 늦었지만 지금 받아 둬.`,
      banmal_haera: `이미 D+${dday}일째다. 지나간 D+${mark} ${title} 인장도 마저 챙겨 두어라.`,
      banmal_warm: `어느새 D+${dday}이네! 지난 D+${mark} ${title} 인장 아직 안 챙겼더라, 늦었지만 지금 축하하자.`,
      banmal_lively: `야, 우리 벌써 D+${dday}인데 지난 D+${mark} ${title} 인장 까먹었냐? 지금이라도 얼른 챙기자고!`,
      polite_quiet: `어느새 D+${dday}이에요⋯ 지난 D+${mark} ${title} 기념 인장이 아직 남아 있어요. 지금 챙겨 두실래요?`,
      polite_warm: `벌써 D+${dday}이네요! 지나간 D+${mark} ${title} 인장도 아직 남아 있으니 함께 챙겨요.`,
      formal_soft: `어느새 D+${dday}입니다. 지난 D+${mark} ${title} 인장을 아직 받지 않으셨네요—지금이라도 축하하시죠.`,
      formal_crisp: `현재 D+${dday}입니다. 미수령된 D+${mark} ${title} 기념 인장이 남아 있습니다. 수령해 두십시오.`,
      dialect: `우리 벌써 D+${dday} 아이가! 지난 D+${mark} ${title} 인장 아직 안 챙겼네—늦었지만 지금 챙기소!`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `오늘로 딱 D+${mark}, ${title}이다. 탑 얘긴 잠깐 접고 축하부터 하지.`,
    banmal_haera: `오늘이 D+${mark}, ${title}이로군. 기념 인장을 받아 두어라. 의미 있는 날이다.`,
    banmal_warm: `오늘로 벌써 D+${mark}, ${title}이네! 이 방에서 같이 축하부터 하자.`,
    banmal_lively: `오, 오늘 딱 D+${mark} ${title}이냐! 이럴 땐 빠질 수 없지, 기념 인장부터 챙기자고!`,
    polite_quiet: `오늘이 딱 D+${mark}, ${title}이에요⋯ 오늘을 위해 작은 기념을 준비해 두었어요.`,
    polite_warm: `어느새 오늘이 D+${mark}, ${title}이네요! 함께 여기까지 온 걸 축하해요.`,
    formal_soft: `오늘로 딱 D+${mark}, ${title}입니다. ${isRomantic ? '함께 쌓아 온 시간이 참 고맙네요⋯.' : '기념 인장을 받아 두시죠.'}`,
    formal_crisp: `오늘이 D+${mark}, ${title}입니다. 기념 인장을 수령하시고 잠시 축하의 시간을 가지시죠.`,
    dialect: `오늘 딱 D+${mark} ${title} 아이가! 탑 얘긴 놔두고 오늘만큼은 우리끼리 축하부터 하자 카이!`,
  });
}

function lineTableDish(style, dishName, isRomantic) {
  const obj=josa(dishName,'을','를');
  return sayByStyle(style, {
    banmal_blunt: `탁자에 ${obj} 올려 뒀네. 식기 전에 앉아. 같이 먹지.`,
    banmal_haera: `탁자 위의 ${dishName}, 향이 나쁘지 않군. 식기 전에 함께 들도록 해라.`,
    banmal_warm: `어, 탁자에 ${obj} 올려 뒀네! 냄새 정말 좋다. 식기 전에 나란히 앉아 나눠 먹자.`,
    banmal_lively: `오! ${dishName}이잖아? 냄새 끝내주는데, 식기 전에 바로 한 입 같이 먹자고!`,
    polite_quiet: `탁자에 ${obj} 올려 두셨네요⋯ 향이 참 따뜻해요. 같이 나눠 먹을까요?`,
    polite_warm: `와, 탁자에 ${obj} 준비해 두셨네요! 식기 전에 나란히 앉아 맛있게 나눠 먹어요.`,
    formal_soft: `탁자에 ${obj} 올려 두셨군요. ${isRomantic ? '같이 마주 앉아 먹으면 더 맛있을 거예요.' : '식기 전에 함께 드시죠.'}`,
    formal_crisp: `탁자에 ${obj} 준비하셨군요. 식기 전에 함께 식사하시죠.`,
    dialect: `오, 탁자에 ${dishName} 올려 놨네! 냄새 기가 막힌다 아이가. 식기 전에 같이 묵자고예!`,
  });
}

function lineUnreadNote(style) {
  return sayByStyle(style, {
    banmal_blunt: '탁자에 짧은 메모 남겨 뒀어. 잊기 전에 확인해.',
    banmal_haera: '탁자 위에 쪽지와 작은 물건을 두었다. 확인해 두어라.',
    banmal_warm: '탁자 위에 작은 쪽지랑 선물 하나 올려 뒀어. 잊기 전에 열어 봐.',
    banmal_lively: '야, 탁자 위에 내가 남긴 쪽지 못 봤냐? 작은 거 하나 챙겨 뒀으니 열어 봐!',
    polite_quiet: '저기⋯ 탁자 위에 작은 쪽지를 남겨 두었어요. 시간 되실 때 읽어 봐 주세요⋯.',
    polite_warm: '탁자 위에 작은 쪽지를 남겨 뒀어요! 깜짝 선물도 살짝 챙겼으니 확인해 봐요.',
    formal_soft: '탁자 위에 짧은 쪽지와 작은 선물을 두었습니다. 잊지 말고 확인해 주세요.',
    formal_crisp: '탁자 위에 메모와 소품을 남겨 두었습니다. 확인하십시오.',
    dialect: '탁자 위에 쪽지랑 작은 거 하나 놔뒀다 아이가. 까먹기 전에 얼른 열어 보소!',
  });
}

function lineWeatherTod(style, {tod, weather, season, homeCity}) {
  const city=homeCity?.name || homeCity?.cityName || '마을';
  if (tod.id==='night-rain' || weather?.id==='rain') {
    return sayByStyle(style, {
      banmal_blunt: '밖에 비가 오네. 이런 밤엔 무리해서 나가지 마. 불 쬐고 쉬어.',
      banmal_haera: '비 내리는 밤이로군. 벽난로 불이 안정적이니 오늘은 이 방에 머물러라.',
      banmal_warm: `창밖 빗소리가 잔잔해서 방이 더 아늑하네. ${city}의 비 오는 밤은 늘 포근해.`,
      banmal_lively: '밖에 비 제법 쏟아지는데? 이런 날엔 방에 틀어박혀서 쉬는 게 최고지!',
      polite_quiet: '창밖으로 빗소리가 들려요⋯ 벽난로 불 곁에 앉아 있으면 마음이 차분해지네요.',
      polite_warm: `비 오는 밤이라 ${city} 방이 더 포근하게 느껴져요. 따뜻하게 쉬어 가요.`,
      formal_soft: '비 내리는 밤이네요. 밖이 꽤 쌀쌀하니 벽난로 곁에서 몸을 녹이세요.',
      formal_crisp: '우천으로 시야가 좋지 않습니다. 오늘은 방 안에서 정비하며 휴식하시죠.',
      dialect: '밖에 비 억수로 오네. 이런 날엔 괜히 나돌아다니지 말고 불 곁에서 푹 쉬소!',
    });
  }
  if (weather?.id==='snow' || season==='겨울') {
    return sayByStyle(style, {
      banmal_blunt: '날이 차다. 장작은 넉넉히 넣어 뒀으니 몸부터 녹여.',
      banmal_haera: '겨울 찬 기운이 짙군. 방 안 온기가 식지 않게 불을 지펴 두었다.',
      banmal_warm: `바깥 바람이 제법 차갑네. ${city} 겨울은 벽난로 앞이 제일이지.`,
      banmal_lively: '으으, 밖은 완전 겨울이네! 그래도 우리 방은 훈훈해서 살 것 같다!',
      polite_quiet: '날이 많이 추워졌어요⋯ 손이 시리지 않게 따뜻한 차부터 드세요.',
      polite_warm: '겨울 바람이 차가운데 우리 방은 참 따뜻해요. 잠깐 손부터 녹여요.',
      formal_soft: '바깥 공기가 꽤 차갑습니다. 벽난로 불을 올려 두었으니 편히 몸을 녹이세요.',
      formal_crisp: '기온이 많이 낮아졌습니다. 방 안에서 체온을 충분히 회복하십시오.',
      dialect: '바깥 바람이 매섭다 아이가. 얼른 들어와서 벽난로 불부터 쬐소!',
    });
  }
  if (tod.id==='sunset') {
    return sayByStyle(style, {
      banmal_blunt: '해가 기울었네. 오늘 일은 이쯤에서 접고 저녁 준비나 하지.',
      banmal_haera: '노을이 방 바닥까지 길게 들었군. 하루를 정리하기에 적당한 시각이다.',
      banmal_warm: '창문으로 들어오는 노을빛이 방 바닥까지 길게 뻗었네. 하루가 참 금방 간다.',
      banmal_lively: '우와, 창밖 노을 색깔 좀 봐! 이런 저녁에 같이 쉬니까 기분 좋은데?',
      polite_quiet: '창문 너머로 노을빛이 곱게 스며들어요⋯ 오늘 하루도 무사히 저물어 가네요.',
      polite_warm: '노을이 방 안까지 따뜻하게 번졌어요. 오늘 하루도 정말 수고 많으셨어요.',
      formal_soft: '노을빛이 방 안에 잔잔히 내려앉았네요. 오늘 일과는 이쯤에서 마무리하시죠.',
      formal_crisp: '일몰 시각입니다. 오늘 일정을 정리하고 저녁 휴식을 취하시죠.',
      dialect: '해가 벌써 뉘엿뉘엿 넘어가네. 오늘 고생 많았데이, 이제 저녁 먹으면서 쉬자고.',
    });
  }
  return sayByStyle(style, {
    banmal_blunt: '아침 볕이 들어왔네. 출발 전 준비부터 차근히 점검하자.',
    banmal_haera: '아침 햇살이 밝군. 정비만 마치면 언제든 나설 수 있는 상태다.',
    banmal_warm: `아침 볕이 잘 들어서 ${city} 방이 금방 따뜻해졌어. 기분 좋은 하루가 될 것 같네.`,
    banmal_lively: '아침 햇살이 딱 좋네! 오늘도 기운차게 출발해 볼까?',
    polite_quiet: '아침 햇살이 창틀에 부드럽게 내려앉았어요⋯ 오늘도 좋은 하루가 되면 좋겠어요.',
    polite_warm: `상쾌한 아침이에요! ${city} 바람도 부드럽고, 출발하기 딱 좋은 날이네요.`,
    formal_soft: '아침 볕이 고르게 들어오네요. 차 한 잔으로 여유 있게 하루를 시작하시죠.',
    formal_crisp: '쾌청한 아침입니다. 출발 전 준비를 마치고 움직이시죠.',
    dialect: '아침 햇살이 직이네! 기분 좋게 차 한 잔 마시고 하루 시작하자 아이가.',
  });
}

function lineMemoryChapter(style, chTitle, noteSnippet) {
  const ref=`「${clip(chTitle, 24)}」`;
  return sayByStyle(style, {
    banmal_blunt: `지난번 ${ref} 때 일이 문득 떠올랐어. ${clip(noteSnippet, 48)}`,
    banmal_haera: `${ref} 때의 일은 아직도 또렷하다. 네가 버텨 낸 덕분이지.`,
    banmal_warm: `아까 문득 ${ref} 때 생각이 나더라. 그때 함께 버텨 낸 게 아직도 든든해.`,
    banmal_lively: `야, 우리 ${ref} 때 기억나냐? 지금 생각해도 진짜 대단했다니까!`,
    polite_quiet: `가끔 ${ref} 때 일이 떠올라요⋯ 그때 곁에 있어 주셔서 정말 다행이었어요.`,
    polite_warm: `문득 ${ref} 때가 떠올랐어요! 그때 함께했던 기억이 아직도 생생해요.`,
    formal_soft: `문득 ${ref} 때 일이 떠오르네요. 함께 지나온 시간 덕분에 지금이 더 소중합니다.`,
    formal_crisp: `${ref} 때의 기록을 다시 떠올렸습니다. 그때의 판단은 옳았습니다.`,
    dialect: `아까 문득 ${ref} 때 생각나더라 아이가. 그 고비를 같이 넘겼으니 앞으로도 끄떡없소!`,
  });
}

function lineMemoryGift(style, itemName, placeName) {
  const obj=josa(itemName,'을','를');
  const where=placeName ? `${placeName}에서 ` : '';
  return sayByStyle(style, {
    banmal_blunt: `${where}네가 준 ${itemName}, 잘 간직하고 있어. 마음에 들었다.`,
    banmal_haera: `${where}건네받은 ${itemName}은(는) 잘 보관해 두었다. 고맙게 쓰고 있다.`,
    banmal_warm: `${where}네가 건네준 ${itemName} 아직도 잘 두고 있어. 볼 때마다 네 생각나더라.`,
    banmal_lively: `${where}네가 준 ${itemName} 말이야, 내 보물 1호로 챙겨 뒀거든! 센스 진짜 좋다니까.`,
    polite_quiet: `${where}주신 ${itemName}⋯ 지금도 소중히 간직하고 있어요. 볼 때마다 마음이 따뜻해져요.`,
    polite_warm: `${where}선물해 주신 ${itemName} 정말 마음에 들어요! 방에 둘 때마다 기분이 좋아져요.`,
    formal_soft: `${where}건네주신 ${obj} 소중히 두고 있습니다. 마음 써 주셔서 늘 감사해요.`,
    formal_crisp: `${where}전해 주신 ${obj} 잘 보관하고 있습니다. 세심한 배려에 감사드립니다.`,
    dialect: `${where}니가 준 ${itemName} 아직도 애지중지 모셔 뒀다 아이가! 볼 때마다 웃음이 난데이.`,
  });
}

function lineMemoryMail(style, {gist, apptPlace, apptStatus}) {
  if (apptPlace) {
    return sayByStyle(style, {
      banmal_blunt: `${apptPlace} 약속 기억하고 있어. 시간 맞춰 갈 테니 걱정 마.`,
      banmal_haera: `${apptPlace}에서의 약속, 잊지 않았다. 때가 되면 거기서 보지.`,
      banmal_warm: `${apptPlace}에서 ${apptStatus==='done' ? '만났던 날 참 좋았지' : '만나기로 한 약속, 기대하고 있어'}.`,
      banmal_lively: `${apptPlace}에서 ${apptStatus==='done' ? '같이 놀았던 거 또 생각나네!' : '보기로 한 거 잊지 않았지? 딱 기다리고 있을게!'}`,
      polite_quiet: `${apptPlace}에서 ${apptStatus==='done' ? '만났던 기억이 아직도 포근해요⋯.' : '뵙기로 한 약속, 마음속으로 계속 기다리고 있어요⋯.'}`,
      polite_warm: `${apptPlace}에서 ${apptStatus==='done' ? '함께 보낸 시간이 정말 즐거웠어요!' : '만나기로 한 약속, 벌써부터 기대돼요!'}`,
      formal_soft: `${apptPlace}에서의 ${apptStatus==='done' ? '만남이 참 좋은 기억으로 남았습니다.' : '약속, 잊지 않고 준비해 두었습니다.'}`,
      formal_crisp: `${apptPlace} 일정은 정확히 기억하고 있습니다. 차질 없을 겁니다.`,
      dialect: `${apptPlace}에서 ${apptStatus==='done' ? '만났던 날 억수로 좋았지 않나!' : '보기로 한 약속 안 까먹었다 아이가!'}`,
    });
  }
  const short=clip(gist, 44);
  return sayByStyle(style, {
    banmal_blunt: `지난번에 주고받은 편지 아직 서랍에 둬. 「${short}」—기억하고 있어.`,
    banmal_haera: `전에 나눈 서신은 보관해 두었다. 말로 직접 듣는 쪽이 더 낫군.`,
    banmal_warm: `지난번에 주고받은 편지 다시 읽어 봤어. 떨어져 있어도 편지 한 통이면 든든하더라.`,
    banmal_lively: `야, 저번에 보낸 편지 잘 챙겨 뒀거든! 근데 역시 이렇게 얼굴 보고 떠드는 게 백 배 낫지.`,
    polite_quiet: `전에 주고받은 편지, 서랍에 고이 넣어 두었어요⋯ 가끔 꺼내 읽으면 힘이 나요.`,
    polite_warm: `지난번 편지 정말 반가웠어요! 그래도 역시 이렇게 같은 방에서 이야기하는 게 제일 좋아요.`,
    formal_soft: `주고받은 서신들은 모두 소중히 보관해 두었습니다. 직접 얼굴을 뵈니 더 안심이 되네요.`,
    formal_crisp: `지난 서신의 내용은 숙지하고 있습니다. 직접 대면해 이야기하니 한결 명확하군요.`,
    dialect: `저번에 주고받은 편지 안 버리고 다 모아 뒀다 아이가! 그래도 역시 얼굴 보고 얘기하는 기 최고지예.`,
  });
}

function lineMemoryPorch(style, item) {
  return sayByStyle(style, {
    banmal_blunt: `지난번 평상에서 먹은 ${item || '다과'}, 꽤 괜찮았어. 다음에도 또 내 줘.`,
    banmal_haera: `얼마 전 평상에서 나눈 ${item || '다과'}는 수준급이었다. 기억해 두겠다.`,
    banmal_warm: `얼마 전 평상 처마 아래서 같이 먹은 ${item || '다과'} 맛있었지. 여기 방에서도 또 먹자.`,
    banmal_lively: `저번에 평상에서 먹었던 ${item || '다과'} 아직도 생각나! 다음에 또 차려 줄 거지?`,
    polite_quiet: `얼마 전 평상에서 함께 나눈 ${item || '다과'}가 참 따뜻했어요⋯ 또 같이 앉고 싶어요.`,
    polite_warm: `지난번 평상에서 나눠 먹은 ${item || '다과'} 정말 맛있었어요! 이 방에서 먹어도 좋겠네요.`,
    formal_soft: `얼마 전 평상에서 대접해 주신 ${item || '다과'}가 기억에 남습니다. 참 평온한 시간이었어요.`,
    formal_crisp: `지난번 평상에서 나눈 ${item || '다과'}는 훌륭했습니다. 좋은 휴식이었습니다.`,
    dialect: `저번에 평상에서 같이 묵은 ${item || '다과'} 진짜 맛나더라 아이가! 담에 또 한 상 차려 주이소!`,
  });
}

function lineRoomPropOrTheme(style, {propName, themeName, cozyLv}) {
  if (propName) {
    return sayByStyle(style, {
      banmal_blunt: `방에 놓아둔 ${propName}, 자리 잘 잡았네. 방 분위기가 한결 나아졌어.`,
      banmal_haera: `배치한 ${propName}이(가) 공간과 잘 어울리는군. 안목이 나쁘지 않다.`,
      banmal_warm: `방에 둔 ${propName} 볼 때마다 이 공간이 점점 우리 색깔로 채워지는 기분이야.`,
      banmal_lively: `오, ${propName} 여기다 두니까 방이 확 살아나는데? 아늑함 Lv.${cozyLv}답다!`,
      polite_quiet: `놓아두신 ${propName}이(가) 방 분위기랑 참 잘 어울려요⋯ 볼 때마다 포근해요.`,
      polite_warm: `${propName} 덕분에 방이 훨씬 아늑해졌어요! ${themeName} 분위기랑도 딱이네요.`,
      formal_soft: `두신 ${propName}이(가) 참 곱네요. ${themeName} 분위기와도 자연스럽게 어우러집니다.`,
      formal_crisp: `${propName}의 배치가 적절합니다. 방의 아늑함(Lv.${cozyLv})이 한층 올라갔군요.`,
      dialect: `${propName} 요기 딱 놔두니까 방이 억수로 근사해졌다 아이가! ${themeName} 느낌도 쥑이네!`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `${themeName} 분위기 괜찮네. 눈이 편안해서 쉬기 좋아.`,
    banmal_haera: `${themeName} 분위기로 정돈했군. 안정감이 있어 나쁘지 않다.`,
    banmal_warm: `${themeName} 분위기로 꾸며 놓으니까 방 들어올 때마다 기분이 참 편안해.`,
    banmal_lively: `${themeName} 느낌 완전 취향인데? 방 꾸미는 솜씨가 제법이야!`,
    polite_quiet: `${themeName} 분위기가 참 아늑해요⋯ 오래 머물고 싶어지는 방이에요.`,
    polite_warm: `${themeName} 분위기 정말 예뻐요! 이 방에 있으면 저절로 웃음이 나요.`,
    formal_soft: `${themeName} 분위기가 참 차분하고 좋네요. 편히 쉬기에 알맞습니다.`,
    formal_crisp: `${themeName} 구성이 정돈되어 있어 쾌적합니다.`,
    dialect: `${themeName} 분위기로 싹 바꾸니까 방이 완전 내 집 같다 아이가!`,
  });
}

function linePet(style, {sleepingPet, adoptedPet}) {
  if (adoptedPet) {
    return sayByStyle(style, {
      banmal_blunt: `네가 맡겨 준 ${adoptedPet}, 요즘 밥도 잘 먹고 건강해. 걱정 마.`,
      banmal_haera: `${adoptedPet}은(는) 잘 자라고 있다. 제 몫은 톡톡히 해내는 녀석이지.`,
      banmal_warm: `네가 보내 준 ${adoptedPet} 요즘 얼마나 씩씩하게 크는지 몰라. 다음에 꼭 같이 보자.`,
      banmal_lively: `야, 네가 분양해 준 ${adoptedPet} 말이야—요즘 애교가 아주 늘어서 큰일이야!`,
      polite_quiet: `맡겨 주신 ${adoptedPet}이(가) 요즘 아주 잘 지내고 있어요⋯ 볼 때마다 당신 생각이 나요.`,
      polite_warm: `분양해 주신 ${adoptedPet}이(가) 정말 건강하게 잘 자라고 있어요! 고마워요.`,
      formal_soft: `맡겨 주신 ${adoptedPet}이(가) 무척 씩씩하게 지내고 있습니다. 잘 돌보고 있어요.`,
      formal_crisp: `입양한 ${adoptedPet}의 상태는 매우 양호합니다. 안심하셔도 됩니다.`,
      dialect: `니가 보내 준 ${adoptedPet} 요즘 밥을 어찌나 잘 묵는지 모른다 아이가! 아주 튼실하데이.`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `방석 위 ${sleepingPet} 좀 봐. 아주 자리 잡았네. 깨우지 말고 두자.`,
    banmal_haera: `${sleepingPet}이(가) 방석 위에서 깊이 잠들었군. 소란 피우지 말아라.`,
    banmal_warm: `방석 위에서 자는 ${sleepingPet} 보고 있으면 나까지 나른해지네. 참 평화롭다.`,
    banmal_lively: `으하, ${sleepingPet} 방석 차지하고 세상 편하게 자는 거 좀 봐! 만져 보고 싶네.`,
    polite_quiet: `${sleepingPet}이(가) 방석 위에서 곤히 자고 있어요⋯ 숨소리가 참 귀엽네요.`,
    polite_warm: `${sleepingPet}이(가) 우리 방 방석을 제일 좋아하는 것 같아요! 정말 사랑스럽죠?`,
    formal_soft: `${sleepingPet}이(가) 방석 위에서 편안히 쉬고 있네요. 방이 더 따뜻해 보입니다.`,
    formal_crisp: `${sleepingPet}이(가) 방석에서 휴식 중입니다. 이 방에 완전히 적응했군요.`,
    dialect: `저기 방석 위 ${sleepingPet} 자는 거 좀 보소! 팔자가 우리보다 상팔자 아이가!`,
  });
}

function lineDdayAndRoutine(style, {dday, isRomantic, topFloor, routineDone, routineId, manualMemo}) {
  if (manualMemo) {
    const short=clip(manualMemo, 38);
    return sayByStyle(style, {
      banmal_blunt: `앨범에 적어 둔 「${short}」 봤어. 나도 같은 마음이야.`,
      banmal_haera: `추억 앨범에 남긴 「${short}」 기록을 보았다. 잘 적어 두었군.`,
      banmal_warm: `추억 앨범에 네가 써 둔 「${short}」 읽고 혼자 한참 웃었어.`,
      banmal_lively: `야, 앨범에 「${short}」 적어 둔 거 나도 봤거든! 이런 건 계속 남겨 둬!`,
      polite_quiet: `앨범에 적어 두신 「${short}」⋯ 조용히 읽어 보았어요. 소중히 간직할게요.`,
      polite_warm: `추억 앨범에 남겨 주신 「${short}」 봤어요! 읽으니까 마음이 몽글몽글해지네요.`,
      formal_soft: `앨범에 적어 두신 「${short}」을(를) 보았습니다. 참 따뜻한 기록이네요.`,
      formal_crisp: `앨범에 기입하신 「${short}」을(를) 확인했습니다. 의미 있는 기록입니다.`,
      dialect: `앨범에 적어 놓은 「${short}」 봤다 아이가! 내도 그날 생각하면 기분 좋데이.`,
    });
  }
  if (routineDone) {
    const act=routineId==='gear' ? '장비 정비' : routineId==='meal' ? '함께한 식사' : '따뜻한 차';
    return sayByStyle(style, {
      banmal_blunt: `오늘 ${act}까지 마쳤으니 준비 끝이야. 컨디션 좋군.`,
      banmal_haera: `${act}를 마쳤다. 이제 어느 층으로 올라가든 흔들릴 일은 없겠지.`,
      banmal_warm: `방금 ${act} 덕분에 한결 가벼워졌네. 이 방에서 보내는 시간이 제일 든든해.`,
      banmal_lively: `${act} 끝내고 나니까 기운이 펄펄 나는데? 다음 원정도 문제없겠어!`,
      polite_quiet: `${act}를 함께하니까 마음이 참 편안해졌어요⋯ 고마워요.`,
      polite_warm: `오늘 ${act} 정말 좋았어요! 덕분에 기운이 꽉 찬 기분이에요.`,
      formal_soft: `${act}를 마쳤으니 한결 든든합니다. 잠시 더 쉬다 움직이시죠.`,
      formal_crisp: `${act}가 완료되었습니다. 다음 여정에도 차질 없을 것입니다.`,
      dialect: `${act}까지 딱 끝냈으니 이제 든든하다 아이가! 언제든 나갈 준비 됐소.`,
    });
  }
  const floorPart=topFloor >= 10 ? `탑 ${topFloor}층까지 뚫어 낸 뒤 ` : '';
  return sayByStyle(style, {
    banmal_blunt: `${isRomantic ? `벌써 D+${dday}이야. ` : ''}${floorPart}이 방에 같이 앉아 있으니 시간 참 빠르군.`,
    banmal_haera: `${isRomantic ? `함께한 지 D+${dday}일째다. ` : ''}${floorPart}돌아올 자리가 있다는 건 나쁘지 않은 일이지.`,
    banmal_warm: `${isRomantic ? `어느새 D+${dday}이네. ` : ''}${floorPart}돌아와 같이 쉬니까 이 방에 우리 흔적이 하나씩 늘어간다.`,
    banmal_lively: `${isRomantic ? `야, 우리 벌써 D+${dday}이냐! ` : ''}${floorPart}이렇게 같이 뒹굴거리니까 세상 부러울 게 없네!`,
    polite_quiet: `${isRomantic ? `어느새 D+${dday}이에요⋯ ` : ''}${floorPart}돌아와 함께 숨을 고를 수 있어 정말 다행이에요.`,
    polite_warm: `${isRomantic ? `어느새 D+${dday}이네요! ` : ''}${floorPart}돌아와서 같이 쉴 수 있는 이 방이 저는 제일 좋아요.`,
    formal_soft: `${isRomantic ? `어느새 D+${dday}입니다. ` : ''}${floorPart}함께 돌아올 공간이 있어 늘 마음이 놓여요.`,
    formal_crisp: `${isRomantic ? `함께한 지 D+${dday}일째입니다. ` : ''}${floorPart}안정적인 거점이 확보되어 큰 힘이 됩니다.`,
    dialect: `${isRomantic ? `우리 벌써 D+${dday} 아이가! ` : ''}${floorPart}돌아와서 같이 쉬는 이 맛이 최고라 카이!`,
  });
}

// ------------------------------------------------------------------ 세이브 기억·상황 수집기

export function gatherAnnexVoiceContext(state, {companion, tod, tableDishName, claimable, noteAvailable, homeCity, pet, slots, theme, cozyTier, routineDoneToday, lastRoutineId}) {
  const hp=playResource(state, 'hp');
  const mp=playResource(state, 'mp');
  const hpPct=hp.maximum ? Math.round((hp.current / hp.maximum) * 100) : 100;
  const mpPct=mp.maximum ? Math.round((mp.current / mp.maximum) * 100) : 100;
  const wt=state?.clock ? worldTime(state) : {season:'봄', period:'낮'};
  const weather=state?.clock ? worldWeather(state) : null;
  const weekday=state?.clock ? worldWeekday(state) : '';
  const cleared=state?.tower?.clearedFloors || [];
  const topFloor=cleared.length ? Math.max(...cleared) : 0;

  const placedProps=(slots || [])
    .filter(s=>!s.locked && s.itemId && s.prop)
    .map(s=>s.prop.name);

  const name=companion?.name || null;
  let latestChapter=null;
  let latestMemoryLine='';
  let latestMailIn=null;
  let upcomingAppt=null;
  let latestGift=null;
  let latestPorch=null;
  let adoptedPet='';
  let bondNote='';
  let manualMemo='';

  if (name) {
    // 1) 장 요약 & 인물 기억 쪽지
    const chronicle=state?.field?.chronicle;
    const chapters=Array.isArray(chronicle?.chapters) ? chronicle.chapters : [];
    for (let i=chapters.length - 1;i>=0;i--) {
      const ch=chapters[i];
      if (Array.isArray(ch?.characterNotes?.[name]) && ch.characterNotes[name].length) {
        latestChapter={title:ch.title, note:ch.characterNotes[name][0]};
        break;
      }
    }
    const cNotes=characterMemoryLinesForPerson(state, name, {limit:2});
    if (cNotes.length) latestMemoryLine=cNotes[0];

    // 2) 최근 편지 & 약속
    const mail=state?.field?.mail;
    if (mail && typeof mail==='object') {
      const bodies=mail.bodies || {};
      const opened=(Array.isArray(mail.inbox) ? mail.inbox : [])
        .filter(m=>m?.from===name && m.openedAt !== null && m.openedAt !== undefined);
      const lastIn=opened[opened.length - 1];
      if (lastIn) {
        const gist=bodies[lastIn.id]?.gist || lastIn.formal?.subject || lastIn.must?.[0] || '';
        if (gist) latestMailIn={gist};
      }
      const appts=(Array.isArray(mail.appointments) ? mail.appointments : [])
        .filter(a=>a?.with===name && ['confirmed','done'].includes(a.status));
      const lastAp=appts[appts.length - 1];
      if (lastAp) {
        upcomingAppt={placeName:placeById[lastAp.place]?.name || lastAp.place, status:lastAp.status};
      }
    }

    // 3) 최근 최애/호감 선물 또는 증표
    const log=Array.isArray(state?.log) ? state.log : [];
    for (let i=log.length - 1;i>=0;i--) {
      const line=log[i];
      const ga=line?.role==='system' ? line.giftAction : null;
      if (!ga || ga.person!==name) continue;
      if (ga.token || ga.reaction==='love' || ga.reaction==='like') {
        const itemName=ga.itemName || ga.token?.itemName || '';
        if (itemName) {
          latestGift={
            itemName,
            placeName:ga.token?.place || (line.place && placeById[line.place]?.name) || '',
            tokenLabel:ga.token?.label || '',
          };
          break;
        }
      }
    }

    // 4) 최근 평상 기억
    const porch=porchMemoryEvents(state, {person:name})
      .filter(ev=>ev.kind==='tea-share' || ev.kind==='tea-conversation' || ev.kind==='special-visit');
    if (porch.length) latestPorch=porch[porch.length - 1];

    // 5) 상대에게 분양한 멍냥이
    const homes=Array.isArray(state?.tower?.cats?.homes) ? state.tower.cats.homes : [];
    const adopted=homes.findLast(rec=>rec?.recipient?.name===name);
    if (adopted) adoptedPet=adopted.nickname || adopted.stray?.name || '';

    // 6) 인연 스토리
    const bond=expeditionBonds(state).find(b=>Array.isArray(b.people) && b.people.includes(name));
    if (bond) bondNote=bond.note;
  }

  // 7) 사용자가 직접 남긴 최근 추억 메모
  const savedMems=state?.tower?.yard?.annex?.memories || [];
  const lastMemo=savedMems.find(m=>m?.kind==='memo' && (!name || !m.partner || m.partner===name));
  if (lastMemo?.text) manualMemo=lastMemo.text;

  return {
    hpPct, mpPct,
    injured:hpPct < 68,
    tired:mpPct < 40,
    season:wt.season || '봄',
    weather,
    weekday,
    topFloor,
    tod,
    tableDishName:tableDishName || '',
    claimable:claimable || [],
    noteAvailable:Boolean(noteAvailable),
    homeCity,
    sleepingPet:pet?.species==='dog' ? '' : pet?.name || '',
    adoptedPet,
    placedProps,
    themeName:theme?.name || '따뜻한 원목',
    cozyLv:cozyTier?.lv || 1,
    routineDoneToday:Boolean(routineDoneToday),
    lastRoutineId:lastRoutineId || null,
    latestChapter,
    latestMemoryLine,
    latestMailIn,
    upcomingAppt,
    latestGift,
    latestPorch,
    bondNote,
    manualMemo,
  };
}

// ------------------------------------------------------------------ 로컬 30인 정본 말투 + 기억·상황 대사 조립

export function buildLocalAnnexQuote(state, companion, ctx) {
  if (!companion) {
    if (ctx.injured) return `“상처가 꽤 남았다(체력 ${ctx.hpPct}%). ${ctx.homeCity?.dwelling || '내 방'}에서 따뜻한 차를 마시며 숨부터 고르자.”`;
    if (ctx.tod.id==='night-rain' || ctx.weather?.id==='rain') {
      return `“창밖으로 빗소리가 잔잔하게 들린다. 벽난로 불을 쬐며 ${ctx.topFloor >= 10 ? `탑 ${ctx.topFloor}층` : '오늘의'} 여정을 정리해 볼까.”`;
    }
    if (ctx.tableDishName) return `“탁자에 올려 둔 ${ctx.tableDishName} 향이 방에 은은하게 퍼진다. 천천히 식사하며 쉬어 가자.”`;
    if (ctx.sleepingPet) return `“방석 위에서 ${ctx.sleepingPet}이(가) 곤히 자고 있다. ${ctx.homeCity?.name || '거처'}의 내 방이 유난히 고요하다.”`;
    return `“${ctx.homeCity?.name || '거처'}의 조용한 내 방이다. 차 한 잔 우려 마시며 숨을 고르기 좋다.”`;
  }

  const profile=annexVoiceProfile(companion.name);
  const style=profile.style;
  const dday=companion.daysTogether || 1;
  const exactMilestone=ctx.claimable.includes(dday) ? dday : null;
  let line='';

  if (ctx.injured) {
    line=lineInjured(style, ctx.hpPct);
  } else if (exactMilestone) {
    line=lineMilestone(style, exactMilestone, annexMilestoneMeta(exactMilestone)?.title || '기념일', companion.isRomantic, dday);
  } else if (ctx.tableDishName) {
    line=lineTableDish(style, ctx.tableDishName, companion.isRomantic);
  } else if (ctx.noteAvailable) {
    line=lineUnreadNote(style);
  } else if (ctx.tod.id==='night-rain' || ctx.weather?.id==='rain') {
    line=lineWeatherTod(style, ctx);
  } else {
    // 평상시에는 날짜별로 인물 고유 대사 / 최근 기억 / 날씨를 자연스럽게 순환
    const today=state?.clock ? adventureDay(state.clock) : 1;
    const pool=[stripQuotes(annexStageGreeting(companion.name, companion.stage))];
    if (ctx.latestChapter) pool.push(lineMemoryChapter(style, ctx.latestChapter.title, ctx.latestChapter.note));
    if (ctx.latestGift) pool.push(lineMemoryGift(style, ctx.latestGift.itemName, ctx.latestGift.placeName));
    if (ctx.latestMailIn || ctx.upcomingAppt) pool.push(lineMemoryMail(style, {gist:ctx.latestMailIn?.gist || '', apptPlace:ctx.upcomingAppt?.placeName || '', apptStatus:ctx.upcomingAppt?.status || ''}));
    if (ctx.sleepingPet || ctx.adoptedPet) pool.push(linePet(style, {sleepingPet:ctx.sleepingPet, adoptedPet:ctx.adoptedPet}));
    const idx=hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:hero`) % pool.length;
    line=pool[idx];
  }
  return `“${stripQuotes(line)}”`;
}

export function buildLocalAnnexTalkLines(state, companion, ctx) {
  if (!companion) {
    const solo=[
      `${ctx.homeCity?.dwelling || '내 방'}의 벽난로가 조용히 타오른다.`,
      ctx.tod.id==='night-rain' ? '창문에 떨어지는 빗소리를 들으며 잠시 숨을 고른다.' : '창틀 너머 바람 소리를 들으며 차 향기를 맡는다.',
    ];
    if (ctx.tableDishName) solo.unshift(`탁자 위의 ${ctx.tableDishName}에서 따뜻한 김이 오른다.`);
    if (ctx.sleepingPet) solo.push(`방석 위에서 자는 ${ctx.sleepingPet}의 등을 살짝 쓰다듬었다.`);
    if (ctx.topFloor >= 10) solo.push(`탑 ${ctx.topFloor}층까지 걸어온 기록이 책상 위에 차곡차곡 쌓여 있다.`);
    return solo;
  }

  const profile=annexVoiceProfile(companion.name);
  const style=profile.style;
  const lines=[];
  const add=line=>{
    const clean=stripQuotes(line);
    if (clean && !lines.includes(clean)) lines.push(clean);
  };

  // 1) 지금 당장 반응해야 할 상황 대사 최우선
  const dday=companion.daysTogether || 1;
  const exactMilestone=ctx.claimable.includes(dday) ? dday : null;
  if (ctx.injured) add(lineInjured(style, ctx.hpPct));
  if (ctx.tableDishName) add(lineTableDish(style, ctx.tableDishName, companion.isRomantic));
  if (exactMilestone) {
    add(lineMilestone(style, exactMilestone, annexMilestoneMeta(exactMilestone)?.title || '기념일', companion.isRomantic, dday));
  }
  if (ctx.noteAvailable) add(lineUnreadNote(style));

  // 2) 캐릭터 고유 단계 인사 + 개인 버릇
  add(annexStageGreeting(companion.name, companion.stage));
  const today=state?.clock ? adventureDay(state.clock) : 1;
  if (profile.habits.length) {
    const hIdx=hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:habit`) % profile.habits.length;
    add(profile.habits[hIdx]);
  }

  // 3) 실제 세이브 기억 반영 대사 (장 요약 · 선물 · 편지/약속 · 평상 · 직접 쓴 메모)
  if (ctx.latestChapter) add(lineMemoryChapter(style, ctx.latestChapter.title, ctx.latestChapter.note));
  if (ctx.latestGift) add(lineMemoryGift(style, ctx.latestGift.itemName, ctx.latestGift.placeName));
  if (ctx.latestMailIn || ctx.upcomingAppt) {
    add(lineMemoryMail(style, {
      gist:ctx.latestMailIn?.gist || '',
      apptPlace:ctx.upcomingAppt?.placeName || '',
      apptStatus:ctx.upcomingAppt?.status || '',
    }));
  }
  if (ctx.latestPorch) add(lineMemoryPorch(style, ctx.latestPorch.item));
  if (ctx.manualMemo) add(lineDdayAndRoutine(style, {dday:companion.daysTogether, isRomantic:companion.isRomantic, topFloor:ctx.topFloor, routineDone:false, routineId:null, manualMemo:ctx.manualMemo}));

  // 4) 방 안 환경 (날씨/시간대 · 배치 소품/테마 · 반려동물 · 오늘 일상/D-Day)
  add(lineWeatherTod(style, ctx));
  const pickedProp=ctx.placedProps.length
    ? ctx.placedProps[hashSeed(`${today}:${companion.name}:prop`) % ctx.placedProps.length]
    : '';
  add(lineRoomPropOrTheme(style, {propName:pickedProp, themeName:ctx.themeName, cozyLv:ctx.cozyLv}));
  if (ctx.adoptedPet || ctx.sleepingPet) {
    add(linePet(style, {sleepingPet:ctx.sleepingPet, adoptedPet:ctx.adoptedPet}));
  }
  add(lineDdayAndRoutine(style, {
    dday:companion.daysTogether,
    isRomantic:companion.isRomantic,
    topFloor:ctx.topFloor,
    routineDone:ctx.routineDoneToday,
    routineId:ctx.lastRoutineId,
    manualMemo:'',
  }));
  if (!exactMilestone && ctx.claimable.length) {
    const m=ctx.claimable[ctx.claimable.length - 1];
    add(lineMilestone(style, m, annexMilestoneMeta(m)?.title || '기념일', companion.isRomantic, dday));
  }

  if (profile.habits.length > 1) {
    const otherIdx=(hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:habit`) + 1) % profile.habits.length;
    add(profile.habits[otherIdx]);
  }

  return lines;
}

// ------------------------------------------------------------------ 30인 정본 말투 기반 오늘의 깜짝 쪽지

export function buildLocalAnnexNoteText(state, companion, {cityName='', giftLabel='', period='아침', season='봄', latestGift=null}={}) {
  const profile=annexVoiceProfile(companion.name);
  const reader=annexReader(state,companion.name);
  const style=reader?.register==='polite' && !/^(polite|formal)_/u.test(profile.style) ? 'polite_warm' :
    reader?.register==='banmal' && !profile.style.startsWith('banmal_') ? 'banmal_warm' : profile.style;
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const city=cityName || '마을';
  const close=style===profile.style && profile.noteClose ? ' '+profile.noteClose : '';
  const where=city ? `${city} 장터에 들른 김에 ` : '나가는 길에 ';
  const giftName=giftLabel || '작은 물건';
  const gift=josa(giftName.split(' · ').at(-1).replace(/\s*\([^)]*\)$/u,''),'을','를');
  if (period==='밤') {
    return sayByStyle(style,{
      banmal_blunt:`이제 잔다. 탁자에 ${gift} 뒀으니까 아침에 챙겨. 너도 너무 늦게까지 깨어 있지 말고.`,
      banmal_haera:`밤이 깊었다. ${gift} 남겨 두었으니 내일 챙겨 가라. 편히 쉬어라.`,
      banmal_warm:`오늘 하루는 어땠어? 불 끄기 전에 ${gift} 챙겨 뒀어. 잘 자, 내일 또 얘기하자.`,
      banmal_lively:`내일 아침에 탁자부터 봐! ${gift} 숨겨 놨어. 아, 벌써 말해 버렸네. 잘 자!`,
      polite_quiet:`등불을 끄려다가 한 줄 더 남겨요. ${gift} 챙겨 두었어요⋯ 오늘 밤은 푹 쉬세요.`,
      polite_warm:`하루를 마무리하다 문득 생각이 나서 ${gift} 챙겨 뒀어요. 좋은 꿈 꾸세요.`,
      formal_soft:`등불 아래서 오늘을 돌아보다가 몇 자 적습니다. ${gift} 놓아두었어요. 편안한 밤 보내세요.`,
      formal_crisp:`오늘 기록을 마쳤습니다. 내일을 위해 ${gift} 준비해 두었습니다. 편히 쉬십시오.`,
      dialect:`밤도 깊었네. ${gift} 놔 뒀으니 낼 챙기고, 오늘은 푹 자래이!`,
    });
  }
  if (reader?.register==='polite' && style!==profile.style) {
    const notes=[
      '나가기 전에 탁자 위에 '+gift+' 두었어요. 돌아오시면 오늘 이야기도 들려주세요.',
      where+'생각이 나서 '+gift+' 골랐어요. 마음에 드셨으면 좋겠어요.',
      '차를 우리면서 '+gift+' 챙겨 두었어요. 오늘도 무리하지 마세요.',
    ];
    return notes[hashSeed(state.id+':'+today+':'+companion.name+':note-text')%notes.length];
  }

  const variantsByStyle={
    banmal_blunt:[
      `먼저 나간다. 탁자에 ${giftName} 올려 뒀으니 챙겨 가.${close}`,
      `${where}${giftName} 구해 뒀다. 필요할 때 써.${close}`,
      `차만 끓여 두고 나온다. ${giftName} 잊지 말고 챙겨.${close}`,
    ],
    banmal_haera:[
      `탁자에 ${giftName}을(를) 남겨 둔다. 상태는 확인했으니 챙겨 가라.${close}`,
      `${where}${giftName}을(를) 마련해 두었다. 쓰임이 있을 것이다.${close}`,
      `출발 전에 확인해 두어라. ${giftName}은(는) 네 몫으로 둔 것이다.${close}`,
    ],
    banmal_warm:[
      `먼저 나가면서 탁자에 ${giftName} 챙겨 뒀어. 오늘도 무리하지 말고 다녀와.${close}`,
      `${where}네 생각이 나서 ${giftName} 사 왔어. 가방에 꼭 챙겨 넣어.${close}`,
      `${season} 바람이 꽤 부네. ${giftName} 챙겨 뒀으니 든든하게 다니자.${close}`,
    ],
    banmal_lively:[
      `먼저 나간다! 탁자에 ${giftName} 올려 뒀으니까 빼먹지 말고 챙겨 가!${close}`,
      `${where}딱 네 거다 싶은 ${giftName} 주워 왔지. 고맙다는 말은 이따 들을게!${close}`,
      `잠깐 짬이 나서 ${giftName} 챙겨 두고 간다! 돌아와서 오늘 일 다 들려줘!${close}`,
    ],
    polite_quiet:[
      `먼저 나가면서 탁자에 ${giftName}을(를) 조용히 올려 두었어요⋯ 잊지 말고 챙겨 가세요.${close}`,
      `${where}당신 생각이 나서 ${giftName}을(를) 챙겨 두었어요⋯ 도움이 되면 좋겠어요.${close}`,
      `오늘도 길 조심하세요⋯ ${giftName}도 챙겨 두었어요.${close}`,
    ],
    polite_warm:[
      `먼저 나가면서 탁자에 ${giftName}을(를) 챙겨 두었어요! 오늘도 기운차게 다녀오세요.${close}`,
      `${where}문득 생각나서 ${giftName}을(를) 사 왔어요. 가방에 쏙 넣어 두세요!${close}`,
      `${season} 날씨가 참 좋네요. ${giftName} 챙겨 뒀으니 오늘도 무사히 다녀오세요!${close}`,
    ],
    formal_soft:[
      `먼저 자리를 비우게 되어 탁자에 ${giftName}을(를) 두었습니다. 잊지 말고 챙기세요.${close}`,
      `${where}${giftName}을(를) 마련해 두었습니다. 오늘 여정에 보탬이 되길 바랍니다.${close}`,
      `차가 식기 전에 다녀오려다 ${giftName}을(를) 남겨 둡니다. 무리하지 마세요.${close}`,
    ],
    formal_crisp:[
      `출발 전 챙기실 수 있도록 탁자에 ${giftName}을(를) 배치해 두었습니다.${close}`,
      `${where}${giftName}을(를) 확보해 두었습니다. 유용하게 사용하십시오.${close}`,
      `오늘 여정에 대비해 ${giftName}을(를) 남겨 둡니다. 무사 귀환을 바랍니다.${close}`,
    ],
    dialect:[
      `내 먼저 나간다! 탁자에 ${giftName} 올려 놨으니 까먹지 말고 꼭 챙겨 가소!${close}`,
      `${where}니 생각나서 ${giftName} 하나 챙겨 왔다 아이가. 유용하게 쓰레이!${close}`,
      `${season} 바람 찬데 몸 잘 챙기소! ${giftName}도 챙겨 뒀으니 든든히 댕겨온나!${close}`,
    ],
  };

  const pool=variantsByStyle[style] || variantsByStyle.banmal_warm;
  if (latestGift?.itemName && companion.isRomantic) {
    const extra=sayByStyle(style, {
      banmal_blunt:`네가 준 ${latestGift.itemName} 보고 기분 좋아져서 ${giftName} 하나 두고 간다.${close}`,
      banmal_haera:`지난번 ${latestGift.itemName}의 답례로 ${giftName}을(를) 남겨 둔다.${close}`,
      banmal_warm:`네가 준 ${latestGift.itemName} 보다가 생각나서 ${giftName} 챙겨 두고 가.${close}`,
      banmal_lively:`저번에 준 ${latestGift.itemName} 고마워서 오늘은 내가 ${giftName} 두고 간다!${close}`,
      polite_quiet:`주신 ${latestGift.itemName}을(를) 보다가⋯ 답례로 ${giftName}을(를) 올려 두었어요.${close}`,
      polite_warm:`선물해 주신 ${latestGift.itemName} 생각에 웃음이 나서 ${giftName} 챙겨 뒀어요!${close}`,
      formal_soft:`지난번 주신 ${latestGift.itemName}에 대한 작은 답례로 ${giftName}을(를) 두었습니다.${close}`,
      formal_crisp:`지난번 ${latestGift.itemName}에 대한 답례로 ${giftName}을(를) 준비했습니다.${close}`,
      dialect:`저번에 니가 준 ${latestGift.itemName} 생각나서 내도 ${giftName} 하나 챙겨 뒀다 아이가!${close}`,
    });
    const full=[...pool, extra];
    return full[hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:note-text`) % full.length];
  }
  return pool[hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:note-text`) % pool.length];
}

// ------------------------------------------------------------------ 선택형 AI 「오늘의 대화 받기」 (기존 /api/game-model/letter 스키마 100% 재사용)

export const ANNEX_VOICE_SYSTEM_PROMPT = [
  '너는 탑 등반 세계의 한 인물이 되어, 등반자와 함께 지내는 안채 방(우리 방)에서 건네는 오늘의 대사 묶음과 탁자 위 깜짝 쪽지를 쓴다.',
  '- speaker의 정본 말씨(반말/해라체/해요체/하십시오체/부산 사투리)와 성격, 버릇을 첫 글자부터 끝 글자까지 엄격히 지킨다. 서술자 지문이나 해설은 절대 넣지 않는다.',
  '- speaker.toReader에 이 상대를 위한 별도 말투가 있으면 그 설정과 speaker.speechRule을 따른다. 그 외에는 원래의 반말·존댓말을 바꾸지 않는다. 부산 사투리 인물(권파도)은 자연스러운 부산 사투리를 유지한다.',
  '- speakerPastLines는 이 인물이 실제 장면에서 한 말이다. 그 어투·호칭·감정의 결에 맞춘다.',
  '- memories(장 요약·인물 기억 쪽지·평상 기억·편지 요지·선물·입양 반려동물·수동 메모)와 room(현재 시간대·날씨·계절·방 테마·배치 소품·탁자 요리·방석 위 반려동물·플레이어 체력 상태·D+N)에 실제로 있는 사실만 자연스럽게 녹여 낸다. 목록에 없는 사건을 지어내지 않는다.',
  '- 반드시 제공된 JSON 스키마(version:1, greeting, paragraphs, closing, signature, postscript, gist) 하나만 출력하며 각 필드의 역할은 아래와 같다:',
  '  * greeting: 방에 들어온 등반자에게 건네는 오늘의 대표 한마디 (1~2문장, 따옴표 없이).',
  '  * paragraphs: 방 안에서 「말 걸기」를 눌렀을 때 차례대로 들려줄 독립 대사 4~5개 배열. 각 원소는 1~2문장(따옴표 없이)으로, ① 현재 방 상황/체력/탁자 요리/날씨 반응, ② 최근 함께한 사건·장 요약·편지·평상·선물 기억 구체적 회상, ③ 방 소품·테마·반려동물·캐릭터 고유 버릇, ④ D+N과 관계(동거인/연인/약혼자/부부)에 대한 진심을 골고루 담는다.',
  '  * closing: 출발 전 배웅 또는 저녁 인사 한마디 (1~2문장, 따옴표 없이).',
  '  * postscript: 탁자 위에 올려 둔 오늘의 깜짝 쪽지 본문 (1~2문장, 동봉 물품 언급 가능, 따옴표 없이).',
  '  * signature: speaker의 이름 그대로.',
  '  * gist: 오늘 방 분위기 한 줄 요약 (50자 이내).',
  '- 전체 분량은 220~900자 안팎으로 간결하고 생생하게 한국어로 쓴다.',
].join('\n');

const POLITE_END_RE = /(?:습니다|습니까|십시오|세요|어요|아요|해요|예요|이에요|군요|네요|죠|지요|ㅂ니다)(?=[.!?？⋯…,\s]|$)/u;

function recentSpeakerLines(state, name, limit=6) {
  const out=[];
  const log=Array.isArray(state?.log) ? state.log : [];
  for (let i=log.length - 1;i>=0 && out.length<limit;i--) {
    const line=log[i];
    if (line?.role==='companion' && line.speaker===name && typeof line.text==='string' && line.text.trim()) {
      out.push(clip(line.text, 120));
    }
  }
  return out.reverse();
}

export function buildAnnexVoiceRequest(state, {companion, ctx, noteGiftLabel=''}={}) {
  if (!companion?.name) throw new Error('함께 지내는 동반자나 연인이 있어야 오늘의 대화를 받을 수 있어.');
  const name=companion.name;
  const canon=CAST_BY_NAME.get(name) || null;
  const mailProf=FIXED_MAIL_PROFILES[name] || TOWER_NPC_MAIL_PROFILES[name] || null;
  const voiceProf=annexVoiceProfile(name);
  const reader=annexReader(state,name);
  // 오늘 남긴 답장에 연결되는 과거 일기만 찾는다. 현재 글 자체는 회상 대상에서 뺀다.
  const today=adventureDay(state.clock);
  const reply=state.tower?.yard?.annex?.diary?.findLast(e=>e.partner===name && e.day===today)?.reply;

  let samples=characterSpeechSamples(canon);
  if (mailProf?.register==='banmal') {
    const plain=samples.filter(s=>!POLITE_END_RE.test(s));
    if (plain.length) samples=plain;
  }

  const sharedScenes=recallScenes(state, name, {limit:10, snippetLength:160, includeRecent:true})
    .filter(sc=>sc.people?.includes(name) || sc.entries.some(e=>e.speaker===name))
    .slice(-3)
    .map(sc=>`[${sc.turn}턴·${sc.placeName}] ${clip(sc.entries.filter(e=>e.audience!=='player').map(e=>`${e.speaker}:${e.text}`).join(' / '), 160)}`);

  const payload={
    player:{
      name:state?.player?.name || '등반자',
      hpPct:ctx.hpPct,
      mpPct:ctx.mpPct,
      condition:ctx.injured ? '부상·피로 상태' : ctx.tired ? '마나 소모 상태' : '양호',
      highestClearedFloor:ctx.topFloor,
    },
    speaker:{
      name,
      ...(canon?.gender ? {gender:canon.gender} : {}),
      ...(canon && castAgeLabel(canon, state) ? {age:castAgeLabel(canon, state)} : {}),
      title:canon?.profile?.title || '',
      behavior:clip(canon?.profile?.behavior || '', 160),
      register:reader?.register || mailProf?.register || voiceProf.style,
      speechRule:reader?.speech || mailProf?.speech || '',
      ...(reader ? {toReader:reader.notes} : {}),
      habit:mailProf?.habit || voiceProf.habits[0] || '',
      closingExample:reader?.speech ? '' : mailProf?.closing || voiceProf.noteClose || '',
      speechSamples:reader?.speech ? [] : samples.slice(0, 4),
      speakerPastLines:reader?.speech ? [] : recentSpeakerLines(state, name, 5),
      relationshipStage:companion.stage,
      daysTogether:companion.daysTogether,
    },
    room:{
      homeCity:ctx.homeCity?.name || ctx.homeCity?.cityName || '',
      dwelling:ctx.homeCity?.dwelling || '',
      timeOfDay:ctx.tod?.title || '',
      season:ctx.season,
      weather:ctx.weather?.label || ctx.weather?.name || ctx.weather?.id || '맑음',
      weekday:ctx.weekday,
      theme:ctx.themeName,
      cozyLevel:ctx.cozyLv,
      placedProps:ctx.placedProps,
      tableDish:ctx.tableDishName || null,
      sleepingPet:ctx.sleepingPet || null,
      todayRoutineDone:ctx.routineDoneToday ? (ctx.lastRoutineId || true) : false,
      claimableMilestones:ctx.claimable,
      todayNoteGift:noteGiftLabel || null,
    },
    memories:{
      characterNotes:characterMemoryLinesForPerson(state, name, {query:reply, throughDay:today-1}),
      latestChapter:ctx.latestChapter,
      porchMemories:porchMemoryLinesForPerson(state, name, {limit:3, max:160}),
      latestMailGist:ctx.latestMailIn?.gist || null,
      appointment:ctx.upcomingAppt,
      latestGift:ctx.latestGift,
      adoptedPet:ctx.adoptedPet || null,
      bondNote:ctx.bondNote || null,
      playerAlbumMemo:ctx.manualMemo || null,
      recentSharedScenes:sharedScenes,
    },
  };

  return {
    system:ANNEX_VOICE_SYSTEM_PROMPT+(reader ? '\n'+READER_GUIDANCE : '')+
      (reader?.speech ? '\n이 상대에게는 대사와 쪽지(postscript) 모두 speaker.speechRule을 최우선으로 적용한다. '+reader.speech : ''),
    prompt:JSON.stringify(payload),
    useGuide:false,
    partnerName:name,
    day:today,
  };
}

export function parseAnnexVoiceResponse(rawText, {partnerName=''}={}) {
  const fail=reason=>({ok:false, reason, voice:null});
  let obj=rawText;
  if (typeof rawText==='string') {
    let trimmed=rawText.trim();
    const fence=/^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
    if (fence) trimmed=fence[1].trim();
    try { obj=JSON.parse(trimmed); } catch { return fail('AI 응답을 JSON으로 읽지 못했어.'); }
  }
  if (!obj || typeof obj!=='object' || Array.isArray(obj)) return fail('응답 형식이 올바르지 않아.');
  const quote=stripQuotes(obj.greeting || '');
  const rawParas=Array.isArray(obj.paragraphs) ? obj.paragraphs.map(p=>stripQuotes(p)).filter(Boolean) : [];
  const closing=stripQuotes(obj.closing || '');
  const noteText=stripQuotes(obj.postscript || '');
  const gist=clip(stripQuotes(obj.gist || ''), 80);

  if (!quote) return fail('대표 한마디가 비어 있어.');
  const lines=[];
  const add=l=>{ if (l && !lines.includes(l) && lines.length < 7) lines.push(clip(l, 280)); };
  for (const p of rawParas) add(p);
  if (closing) add(closing);
  if (!lines.length) add(quote);

  return {
    ok:true,
    reason:'',
    voice:{
      partner:partnerName,
      quote:clip(quote, 280),
      lines,
      noteText:noteText ? clip(noteText, 280) : null,
      gist:gist || null,
    },
  };
}
