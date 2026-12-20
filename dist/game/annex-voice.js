import {memoriesFor,MEMORY_RULE} from './prior-bonds.js';
// 안채 「우리 방 / 내 방」 30인 정본 말투 · 기억/상황 반영 대사 엔진 + 선택형 AI 대화 생성기.
// - 기본(0ms, 무료): 인물별 정본 말씨(반말/해라체/해요체/하십시오체/부산 사투리) + 고유 버릇 + 실제 세이브 기억(장 요약·편지·선물·평상·반려동물·체력·날씨·배치 소품·테마·D+N)을 엮어 대사·깜짝 쪽지를 생성한다.
// - 선택형 AI 생성(서신 모델 연동): 사용자가 「AI 대화 받기」를 눌렀을 때만 기존 /api/game-model/letter 엔드포인트와 JSON 스키마를 재사용해 오늘의 대표 한마디·말 걸기 4~5줄·깜짝 쪽지를 생성한다.
import {placeById} from './data.js';
import {castCanon} from './cast-canon-data.js';
import {castAgeLabel, characterSpeechSamples} from './cast-library.js';
import {asksForConfidence,keywordAnswer,privateConversation} from './personal-stories.js';
import {characterAffinities} from './affinity.js';
import {privateSpeechSamples,FIXED_MAIL_PROFILES,TOWER_NPC_MAIL_PROFILES} from './mail-data.js';
import {annexReader,READER_GUIDANCE} from './annex-reader.js';
import {ANNEX_PRIVATE_GREETINGS,annexMilestoneMeta,ANNEX_PROP_BY_ID,ANNEX_THEME_BY_ID} from './annex-data.js';
import {josa} from './cats.js';
import {playResource} from './play-resources.js';
import {porchMemoryEvents,porchMemoryLinesForPerson} from './porch-memory.js';
import {expeditionBonds} from './bond-records.js';
import {characterMemoryLinesForPerson} from './chapter-memory.js';
import {buildRomanticMemoryDossier, isRomanticPartner} from './romantic-memory.js';
import {letterGist, letterText} from './mail-memory.js';
import {recallScenes} from './scene-memory.js';
import {adventureDay,isRainyWeather,isSnowyWeather,worldTime,worldWeather,worldWeekday} from './world-clock.js';
import {annexDiarySchedule,isAnnexReplyDay} from './annex-time.js';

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
    stages:ANNEX_PRIVATE_GREETINGS.차무연,
    habits:[
      '잠이 왜 이렇게 일찍 깼냐고? 나이 들어서 그래. 아침을 두 번씩 보잖아.',
      '저 털실은 어디 쓰는 거냐고? 글쎄, 양말 한 짝이 아까부터 혼자 돌아다니던데.',
    ],
    noteClose:'올 땐 한 손 비워 둬. 짐은 나눠 들어야지.',
    injured:'거기 멈춰. 짐은 내가 받을게. 어디 다쳤어?',
  },
  사현서: {
    style:'banmal_blunt',
    stages:ANNEX_PRIVATE_GREETINGS.사현서,
    habits:[
      '시계가 이 분 늦어. 지금 맞춰 놨으니까 내일 그만큼 늦게 나오지 마.',
      '찻잔은 왼쪽에 둬. 거기 놓으면 네 소매에 걸리잖아.',
    ],
    noteClose:'늦으면 미리 알려.',
    injured:'그 몸으로 어딜 가. 일단 앉아.',
  },
  사현우: {
    style:'polite_quiet',
    stages:ANNEX_PRIVATE_GREETINGS.사현우,
    habits:[
      '창틀이 흔들려서 쐐기를 끼웠어요. 이제 안 밀려요.',
      '손은 괜찮아요⋯. 주머니에 좀 넣고 있으면 돼요.',
    ],
    noteClose:'돌아오실 때⋯ 발밑 조심하세요.',
    injured:'의자 잡으세요. 거기서 더 움직이면 넘어져요. 제가 부축해도 돼요?',
  },
  원새벽: {
    style:'banmal_lively',
    stages:ANNEX_PRIVATE_GREETINGS.원새벽,
    habits:[
      '현우가 그려 준 쩌미 좀 봐. 야, 저 앞발 접은 것 좀 봐 봐.',
      '누가 골목을 뛰어오길래 나보다 급한 배달인가 했더니 내 가방 끈 소리더라.',
    ],
    noteClose:'이따 봐. 사탕은 네 주머니에 있어.',
    injured:'야, 잠깐. 농담은 이따 하고. 여기 앉아 봐, 어디가 아파?',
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
    style:'banmal_plain',
    stages:ANNEX_PRIVATE_GREETINGS.단우주,
    habits:[
      '그건 내 거야. 안 줘. 네 건 선반에 있어.',
      '아까부터 같은 줄을 세 번 읽었어. 이 줄까지만 하고 한 시간 잘게.',
    ],
    noteClose:'지도 오른쪽은 비워 놔.',
    injured:'아까부터 한쪽 발만 디뎌. 앉을 거면 의자 여기 있어.',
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
    stages:ANNEX_PRIVATE_GREETINGS.채이레,
    habits:[
      '내일 첫 의뢰는 내가 직접 받겠어. 새봄이 오늘 늦게까지 남았더군.',
      '장갑 한 짝은 여기 두고 가. 새 장갑에 손가락 길이를 맞춰야 해.',
    ],
    noteClose:'서두르지 마. 시간은 비워 뒀어.',
    injured:'앉아. 오늘 남은 일정은 내가 조정하겠어.',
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
    stages:ANNEX_PRIVATE_GREETINGS.해원결,
    habits:[
      '앉을 사람이 없다면서 태율 씨가 오늘도 의자를 두 개나 고쳐 놓으셨네요.',
      '하나만 더 여쭐게요. 아까 하시려던 말씀, 지금 들어도 될까요?',
    ],
    noteClose:'오늘은 쉬실 시간도 조금 남겨 두시겠어요?',
    injured:'자, 숨을 천천히요. 다친 곳을 살피려면 손을 대야 해요. 지금 괜찮을까요?',
  },
  천태율: {
    style:'banmal_breezy',
    stages:ANNEX_PRIVATE_GREETINGS.천태율,
    habits:[
      '아니, 와 이러노. 다 큰 사람한테 잘 잤냐고 묻고. 근데 너는 잤어?',
      '저 의자, 내가 앉을 때만 삐걱댄다? 의원 하나 더 둔 셈이지 뭐.',
    ],
    noteClose:'됐고, 너는 밥 먹었나?',
    injured:'아이고, 내 걱정할 힘은 남았네. 됐고, 어디 아파? 손 잡아도 돼?',
  },
  권파도: {
    style:'dialect',
    stages:ANNEX_PRIVATE_GREETINGS.권파도,
    habits:[
      '저 덧신 뒤축 또 닳았네. 이리 내라. 받칠 천 좀 대구로.',
      '단추 떨어진 거 안 보이나. 실 어디 뒀노?',
    ],
    noteClose:'밥 거르지 말고 댕겨온나.',
    injured:'뭐 하노. 내한테 기대. 말은 이따 하고.',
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
    stages:ANNEX_PRIVATE_GREETINGS.주연호,
    habits:[
      '소매받이 한 짝이 남았습니다. 한 짝만 세탁을 맡겨서 그렇습니다.',
      '감은 아직 떫습니다. 처마 밑에 조금 더 두겠습니다.',
    ],
    noteClose:'편하실 때 말씀해 주십시오.',
    injured:'의자를 당겨 두었습니다. 말씀은 숨을 고르신 뒤에 듣겠습니다.',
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
    style:'banmal_soft',
    stages:ANNEX_PRIVATE_GREETINGS.모세,
    habits:[
      '사탕이 하나도 없네. 내가 또 손끝을 만지고 있었어?',
      '아침에는 대답이 좀 늦어. 방금 한 말, 한 번만 더 들려줄래.',
    ],
    noteClose:'조금 더 듣고 싶어. 네가 해 주는 이야기.',
    injured:'여기 앉을래. 지금은 누구한테도 설명하지 않아도 돼. 나만 곁에 있어도 될까.',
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

// 상대가 직접 지정한 말씨와 충돌할 때만 안채의 기본 인사와 상황 대사를 바꾼다.
function roomVoice(state, name) {
  const profile=annexVoiceProfile(name);
  if (!state?.player || !Object.hasOwn(ANNEX_PRIVATE_GREETINGS,name)) return profile;
  const register=annexReader(state,name)?.register;
  const polite=/^(polite|formal)_/u.test(profile.style);
  if (register==='polite' && !polite) {
    return {style:'polite_quiet', stages:{동거인:'오셨어요? 짐은 여기 두시면 돼요.'}, habits:[]};
  }
  if (register==='banmal' && polite) {
    return {style:'banmal_warm', stages:{동거인:'왔어? 짐은 여기 둬.'}, habits:[]};
  }
  return profile;
}

export function annexStageGreeting(name, stage='연인', state=null) {
  const p=roomVoice(state,name);
  const raw=p.stages[stage] || p.stages.동거인 || p.stages.연인;
  return `“${stripQuotes(raw)}”`;
}

// ------------------------------------------------------------------ 말씨별 상황·기억 템플릿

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
    banmal_haera: `앉아. 다친 데부터 확인하겠어.`,
    banmal_plain: `한쪽 발만 딛고 있어. 의자 여기 있어.`,
    banmal_breezy: `와, 이걸 멀쩡하다 칠 셈이가? 잠깐 앉아 봐.`,
    banmal_soft: `잠깐 앉을래. 네 곁에 있어도 될까.`,
    banmal_warm: `어, 얼굴이 좀 상했네(체력 ${hpPct}%). 탑에서 고생 많았어. 일단 앉아서 차부터 마셔.`,
    banmal_lively: `야, 얼굴이 그게 뭐야(체력 ${hpPct}%)! 무리 좀 그만해. 얼른 앉아, 따뜻하게 쉬어야지!`,
    polite_quiet: `어⋯ 얼굴빛이 많이 안 좋으세요(체력 ${hpPct}%). 무리하신 거죠⋯ 일단 여기 앉아 쉬세요.`,
    polite_warm: `어머, 많이 지쳐 보여요(체력 ${hpPct}%). 다친 데는 없어요? 오늘은 방에서 푹 쉬어요.`,
    formal_soft: `안색이 좋지 않으십니다(체력 ${hpPct}%). 급한 일은 미루고, 먼저 앉아 숨을 고르세요.`,
    formal_crisp: `체력이 ${hpPct}%까지 떨어졌습니다. 즉각 휴식이 필요합니다. 자리에 앉으십시오.`,
    dialect: `뭐 하노. 여기 앉아라.`,
  });
}

function lineMilestone(style, mark, title, isRomantic, dday=mark) {
  const overdue=dday > mark;
  if (overdue) {
    return sayByStyle(style, {
      banmal_blunt: `벌써 D+${dday}인데 지난 D+${mark} ${title} 인장을 아직 안 챙겼군. 늦었지만 지금 받아 둬.`,
      banmal_haera: `오늘이 D+${dday}야. 지난 D+${mark} ${title} 인장도 마저 받도록.`,
      banmal_plain: `오늘은 D+${dday}. D+${mark} ${title} 인장은 아직 안 받았어.`,
      banmal_breezy: `아이고, 벌써 D+${dday}가? D+${mark} ${title} 인장 아직 남았네.`,
      banmal_soft: `벌써 D+${dday}네. 지난 D+${mark} ${title} 인장도 같이 받아 둘까.`,
      banmal_warm: `어느새 D+${dday}이네! 지난 D+${mark} ${title} 인장 아직 안 챙겼더라, 늦었지만 지금 축하하자.`,
      banmal_lively: `야, 우리 벌써 D+${dday}인데 지난 D+${mark} ${title} 인장 까먹었냐? 지금이라도 얼른 챙기자고!`,
      polite_quiet: `어느새 D+${dday}이에요⋯ 지난 D+${mark} ${title} 기념 인장이 아직 남아 있어요. 지금 챙겨 두실래요?`,
      polite_warm: `벌써 D+${dday}이네요! 지나간 D+${mark} ${title} 인장도 아직 남아 있으니 함께 챙겨요.`,
      formal_soft: `어느새 D+${dday}입니다. 지난 D+${mark} ${title} 인장을 아직 받지 않으셨네요—지금이라도 축하하시죠.`,
      formal_crisp: `현재 D+${dday}입니다. 미수령된 D+${mark} ${title} 기념 인장이 남아 있습니다. 수령해 두십시오.`,
      dialect: `벌써 D+${dday}다. 지난 D+${mark} ${title} 인장 안 챙기나?`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `오늘로 딱 D+${mark}, ${title}이다. 탑 얘긴 잠깐 접고 축하부터 하지.`,
    banmal_haera: `오늘이 D+${mark}, ${title}이지. 인장부터 받아 둬.`,
    banmal_plain: `D+${mark}, ${title}. 오늘 받는 인장 맞아.`,
    banmal_breezy: `어라, D+${mark} ${title}네? 이런 건 내가 먼저 알아야 폼이 나는데.`,
    banmal_soft: `오늘 D+${mark}, ${title}네. 잠깐만 내 옆에서 기념해 줄래.`,
    banmal_warm: `오늘로 벌써 D+${mark}, ${title}이네! 이 방에서 같이 축하부터 하자.`,
    banmal_lively: `오, 오늘 딱 D+${mark} ${title}이냐! 이럴 땐 빠질 수 없지, 기념 인장부터 챙기자고!`,
    polite_quiet: `오늘이 딱 D+${mark}, ${title}이에요⋯ 오늘을 위해 작은 기념을 준비해 두었어요.`,
    polite_warm: `어느새 오늘이 D+${mark}, ${title}이네요! 함께 여기까지 온 걸 축하해요.`,
    formal_soft: `오늘로 딱 D+${mark}, ${title}입니다. ${isRomantic ? '함께 쌓아 온 시간이 참 고맙네요⋯.' : '기념 인장을 받아 두시죠.'}`,
    formal_crisp: `오늘이 D+${mark}, ${title}입니다. 기념 인장을 수령하시고 잠시 축하의 시간을 가지시죠.`,
    dialect: `오늘 D+${mark} ${title} 아이가. 인장 챙기라.`,
  });
}

function lineTableDish(style, dishName, isRomantic) {
  const obj=josa(dishName,'을','를');
  return sayByStyle(style, {
    banmal_blunt: `탁자에 ${obj} 올려 뒀네. 식기 전에 앉아. 같이 먹지.`,
    banmal_haera: `탁자에 ${dishName} 올려 뒀어. 식기 전에 먹도록.`,
    banmal_plain: `${dishName}, 내 몫은 조금만 덜어 줘.`,
    banmal_breezy: `${dishName} 냄새 봐라. 나 말고 너, 오늘 첫 끼는 아니제?`,
    banmal_soft: `${dishName} 향이 여기까지 나네. 나도 같이 앉아도 될까.`,
    banmal_warm: `어, 탁자에 ${obj} 올려 뒀네! 냄새 정말 좋다. 식기 전에 나란히 앉아 나눠 먹자.`,
    banmal_lively: `오! ${dishName}이잖아? 냄새 끝내주는데, 식기 전에 바로 한 입 같이 먹자고!`,
    polite_quiet: `탁자에 ${obj} 올려 두셨네요⋯ 향이 참 따뜻해요. 같이 나눠 먹을까요?`,
    polite_warm: `와, 탁자에 ${obj} 준비해 두셨네요! 식기 전에 나란히 앉아 맛있게 나눠 먹어요.`,
    formal_soft: `탁자에 ${obj} 올려 두셨군요. ${isRomantic ? '같이 마주 앉아 먹으면 더 맛있을 거예요.' : '식기 전에 함께 드시죠.'}`,
    formal_crisp: `탁자에 ${obj} 준비하셨군요. 식기 전에 함께 식사하시죠.`,
    dialect: `${dishName} 식는다. 퍼뜩 와서 묵어라.`,
  });
}

function lineUnreadNote(style) {
  return sayByStyle(style, {
    banmal_blunt: '탁자에 짧은 메모 남겨 뒀어. 잊기 전에 확인해.',
    banmal_haera: `탁자에 쪽지를 남겼어. 나가기 전에 확인하도록.`,
    banmal_plain: `탁자에 쪽지 있어. 네 거야.`,
    banmal_breezy: `탁자 위에 쪽지 봤나? 글씨가 영 못나도 의원 글씨치곤 낫지?`,
    banmal_soft: `탁자에 쪽지를 뒀어. 나중에 혼자 읽어 줄래.`,
    banmal_warm: '탁자 위에 작은 쪽지랑 선물 하나 올려 뒀어. 잊기 전에 열어 봐.',
    banmal_lively: '야, 탁자 위에 내가 남긴 쪽지 못 봤냐? 작은 거 하나 챙겨 뒀으니 열어 봐!',
    polite_quiet: '저기⋯ 탁자 위에 작은 쪽지를 남겨 두었어요. 시간 되실 때 읽어 봐 주세요⋯.',
    polite_warm: '탁자 위에 작은 쪽지를 남겨 뒀어요! 깜짝 선물도 살짝 챙겼으니 확인해 봐요.',
    formal_soft: '탁자 위에 짧은 쪽지와 작은 선물을 두었습니다. 잊지 말고 확인해 주세요.',
    formal_crisp: '탁자 위에 메모와 소품을 남겨 두었습니다. 확인하십시오.',
    dialect: `탁자에 쪽지 있다. 안 읽나?`,
  });
}

function lineWeatherTod(style, {tod, weather, season, homeCity}) {
  const city=homeCity?.name || homeCity?.cityName || '마을';
  if (tod.id==='night-rain' || isRainyWeather(weather?.id)) {
    return sayByStyle(style, {
      banmal_blunt: '밖에 비가 오네. 이런 밤엔 무리해서 나가지 마. 불 쬐고 쉬어.',
      banmal_haera: `지금 나갈 셈인가. 비 그칠 때까지 일정은 미뤄 뒀어.`,
      banmal_plain: `지금은 비가 와. 소리 때문에 계산이 늦어.`,
      banmal_breezy: `아이고, 비 오네. 이 밤에 어딜 가려고, 우산은 챙겼나?`,
      banmal_soft: `빗소리가 크네. 오늘은 조금 더 가까이 앉아도 될까.`,
      banmal_warm: `창밖 빗소리가 잔잔해서 방이 더 아늑하네. ${city}의 비 오는 밤은 늘 포근해.`,
      banmal_lively: '밖에 비 제법 쏟아지는데? 이런 날엔 방에 틀어박혀서 쉬는 게 최고지!',
      polite_quiet: '창밖으로 빗소리가 들려요⋯ 벽난로 불 곁에 앉아 있으면 마음이 차분해지네요.',
      polite_warm: `비 오는 밤이라 ${city} 방이 더 포근하게 느껴져요. 따뜻하게 쉬어 가요.`,
      formal_soft: '비 내리는 밤이네요. 밖이 꽤 쌀쌀하니 벽난로 곁에서 몸을 녹이세요.',
      formal_crisp: '우천으로 시야가 좋지 않습니다. 오늘은 방 안에서 정비하며 휴식하시죠.',
      dialect: `비 억수로 온다. 옷 젖었나?`,
    });
  }
  if (isSnowyWeather(weather?.id) || season==='겨울') {
    return sayByStyle(style, {
      banmal_blunt: '날이 차다. 장작은 넉넉히 넣어 뒀으니 몸부터 녹여.',
      banmal_haera: `찬 바람이 들어오는군. 자리는 안쪽으로 옮기도록.`,
      banmal_plain: `창가가 더 추워. 난 이쪽에 있을게.`,
      banmal_breezy: `오늘 춥네. 난 뭐, 얼리면 오래가겠지. 너는 손 안 시리나?`,
      banmal_soft: `내 쪽이 따뜻해. 여기로 옮겨 앉을래.`,
      banmal_warm: `바깥 바람이 제법 차갑네. ${city} 겨울은 벽난로 앞이 제일이지.`,
      banmal_lively: '으으, 밖은 완전 겨울이네! 그래도 우리 방은 훈훈해서 살 것 같다!',
      polite_quiet: '날이 많이 추워졌어요⋯ 손이 시리지 않게 따뜻한 차부터 드세요.',
      polite_warm: '겨울 바람이 차가운데 우리 방은 참 따뜻해요. 잠깐 손부터 녹여요.',
      formal_soft: '바깥 공기가 꽤 차갑습니다. 벽난로 불을 올려 두었으니 편히 몸을 녹이세요.',
      formal_crisp: '기온이 많이 낮아졌습니다. 방 안에서 체온을 충분히 회복하십시오.',
      dialect: `손 와 이래 차노. 불 좀 쬐라.`,
    });
  }
  if (tod.id==='sunset') {
    return sayByStyle(style, {
      banmal_blunt: '해가 기울었네. 오늘 일은 이쯤에서 접고 저녁 준비나 하지.',
      banmal_haera: `해가 기울었어. 남은 의뢰는 내일 받겠어.`,
      banmal_plain: `해 질 때는 이 선이 잘 안 보여. 등 좀 켤게.`,
      banmal_breezy: `벌써 저녁이가? 해가 먼저 퇴근하네. 넌 뭐 먹었어?`,
      banmal_soft: `해가 지네. 저녁은 누구랑 먹을지 정했어?`,
      banmal_warm: '창문으로 들어오는 노을빛이 방 바닥까지 길게 뻗었네. 하루가 참 금방 간다.',
      banmal_lively: '우와, 창밖 노을 색깔 좀 봐! 이런 저녁에 같이 쉬니까 기분 좋은데?',
      polite_quiet: '창문 너머로 노을빛이 곱게 스며들어요⋯ 오늘 하루도 무사히 저물어 가네요.',
      polite_warm: '노을이 방 안까지 따뜻하게 번졌어요. 오늘 하루도 정말 수고 많으셨어요.',
      formal_soft: '노을빛이 방 안에 잔잔히 내려앉았네요. 오늘 일과는 이쯤에서 마무리하시죠.',
      formal_crisp: '일몰 시각입니다. 오늘 일정을 정리하고 저녁 휴식을 취하시죠.',
      dialect: `해 다 졌네. 저녁은 뭇나?`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: '아침 볕이 들어왔네. 출발 전 준비부터 차근히 점검하자.',
    banmal_haera: `빛이 잘 드는군. 감정대는 창가에 두도록.`,
    banmal_plain: `빛이 너무 세. 두건 좀 당길게.`,
    banmal_breezy: `눈 뜨니까 아침이네? 넌 몇 시간 잤어?`,
    banmal_soft: `아침엔 말이 좀 늦게 나와. 잠깐만 기다려 줄래.`,
    banmal_warm: `아침 볕이 잘 들어서 ${city} 방이 금방 따뜻해졌어. 기분 좋은 하루가 될 것 같네.`,
    banmal_lively: '아침 햇살이 딱 좋네! 오늘도 기운차게 출발해 볼까?',
    polite_quiet: '아침 햇살이 창틀에 부드럽게 내려앉았어요⋯ 오늘도 좋은 하루가 되면 좋겠어요.',
    polite_warm: `상쾌한 아침이에요! ${city} 바람도 부드럽고, 출발하기 딱 좋은 날이네요.`,
    formal_soft: '아침 볕이 고르게 들어오네요. 차 한 잔으로 여유 있게 하루를 시작하시죠.',
    formal_crisp: '쾌청한 아침입니다. 출발 전 준비를 마치고 움직이시죠.',
    dialect: `해 떴다. 눈은 좀 붙였나?`,
  });
}

function lineMemoryChapter(style, chTitle, noteSnippet) {
  const ref=`「${clip(chTitle, 24)}」`;
  return sayByStyle(style, {
    banmal_blunt: `지난번 ${ref} 때 일이 문득 떠올랐어. ${clip(noteSnippet, 48)}`,
    banmal_haera: `${ref}, 그때 네가 본 것도 듣고 싶어.`,
    banmal_plain: `${ref} 때 기록 다시 봤어. 확인할 게 생겨서.`,
    banmal_breezy: `${ref} 때 말이야. 그때는 참 별일이 다 있었제?`,
    banmal_soft: `${ref} 때 넌 무슨 생각을 했을까. 네 입으로 듣고 싶어.`,
    banmal_warm: `아까 문득 ${ref} 때 생각이 나더라. 그때 함께 버텨 낸 게 아직도 든든해.`,
    banmal_lively: `야, 우리 ${ref} 때 기억나냐? 지금 생각해도 진짜 대단했다니까!`,
    polite_quiet: `가끔 ${ref} 때 일이 떠올라요⋯ 그때 곁에 있어 주셔서 정말 다행이었어요.`,
    polite_warm: `문득 ${ref} 때가 떠올랐어요! 그때 함께했던 기억이 아직도 생생해요.`,
    formal_soft: `문득 ${ref} 때 일이 떠오르네요. 함께 지나온 시간 덕분에 지금이 더 소중합니다.`,
    formal_crisp: `${ref} 때의 기록을 다시 떠올렸습니다. 그때의 판단은 옳았습니다.`,
    dialect: `${ref} 때 생각나나? 내는 아직도 기억난다.`,
  });
}

function lineMemoryGift(style, itemName, placeName) {
  const obj=josa(itemName,'을','를');
  const where=placeName ? `${placeName}에서 ` : '';
  return sayByStyle(style, {
    banmal_blunt: `${where}네가 준 ${itemName}, 잘 간직하고 있어. 마음에 들었다.`,
    banmal_haera: `${where}네가 건넨 ${itemName}, 잘 보관해 뒀어.`,
    banmal_plain: `${where}받은 ${itemName} 말이야. 자리는 내가 정했어.`,
    banmal_breezy: `${where}네가 준 ${itemName} 기억나나? 아직도 잘 챙겨 뒀지.`,
    banmal_soft: `${where}네가 준 ${itemName}, 손 닿는 데 뒀어. 자주 보고 싶어서.`,
    banmal_warm: `${where}네가 건네준 ${itemName} 아직도 잘 두고 있어. 볼 때마다 네 생각나더라.`,
    banmal_lively: `${where}네가 준 ${itemName} 말이야, 내 보물 1호로 챙겨 뒀거든! 센스 진짜 좋다니까.`,
    polite_quiet: `${where}주신 ${itemName}⋯ 지금도 소중히 간직하고 있어요. 볼 때마다 마음이 따뜻해져요.`,
    polite_warm: `${where}선물해 주신 ${itemName} 정말 마음에 들어요! 방에 둘 때마다 기분이 좋아져요.`,
    formal_soft: `${where}건네주신 ${obj} 소중히 두고 있습니다. 마음 써 주셔서 늘 감사해요.`,
    formal_crisp: `${where}전해 주신 ${obj} 잘 보관하고 있습니다. 세심한 배려에 감사드립니다.`,
    dialect: `${where}니가 준 ${itemName} 말이가. 잘 놔뒀다.`,
  });
}

function lineMemoryMail(style, {gist, apptPlace, apptStatus}) {
  if (apptPlace) {
    return sayByStyle(style, {
      banmal_blunt: `${apptPlace} 약속 기억하고 있어. 시간 맞춰 갈 테니 걱정 마.`,
      banmal_haera: `${apptPlace}에서 ${apptStatus==='done'?'만났던 일은 기억해.':'보기로 한 시간은 비워 뒀어.'}`,
      banmal_plain: `${apptPlace}에서 ${apptStatus==='done'?'만난 날은 기록에 있어.':'보기로 했어. 시간은 그대로야.'}`,
      banmal_breezy: `${apptPlace}에서 ${apptStatus==='done'?'봤을 때 말이야. 그날은 잘 들어갔나?':'보기로 했제? 설마 나만 기억하나?'}`,
      banmal_soft: `${apptPlace}에서 ${apptStatus==='done'?'만났던 날이 생각났어. 너도 가끔 떠올려?':'보기로 했지. 기다릴게.'}`,
      banmal_warm: `${apptPlace}에서 ${apptStatus==='done' ? '만났던 날 참 좋았지' : '만나기로 한 약속, 기대하고 있어'}.`,
      banmal_lively: `${apptPlace}에서 ${apptStatus==='done' ? '같이 놀았던 거 또 생각나네!' : '보기로 한 거 잊지 않았지? 딱 기다리고 있을게!'}`,
      polite_quiet: `${apptPlace}에서 ${apptStatus==='done' ? '만났던 기억이 아직도 포근해요⋯.' : '뵙기로 한 약속, 마음속으로 계속 기다리고 있어요⋯.'}`,
      polite_warm: `${apptPlace}에서 ${apptStatus==='done' ? '함께 보낸 시간이 정말 즐거웠어요!' : '만나기로 한 약속, 벌써부터 기대돼요!'}`,
      formal_soft: `${apptPlace}에서의 ${apptStatus==='done' ? '만남이 참 좋은 기억으로 남았습니다.' : '약속, 잊지 않고 준비해 두었습니다.'}`,
      formal_crisp: `${apptPlace} 일정은 정확히 기억하고 있습니다. 차질 없을 겁니다.`,
      dialect: `${apptPlace}에서 ${apptStatus==='done'?'봤던 날 기억나나?':'보기로 했다 아이가. 잊지 마라.'}`,
    });
  }
  const short=clip(gist, 44);
  return sayByStyle(style, {
    banmal_blunt: `지난번에 주고받은 편지 아직 서랍에 둬. 「${short}」—기억하고 있어.`,
    banmal_haera: `지난 편지는 따로 뒀어. 대답은 천천히 해도 되겠지.`,
    banmal_plain: `지난 편지는 안 버렸어. 서랍 안에 있어.`,
    banmal_breezy: `저번 편지 두 번 읽었는데, 안부는 왜 한 줄밖에 없노?`,
    banmal_soft: `지난 편지 다시 읽었어. 그다음은 네 목소리로 들려줄래.`,
    banmal_warm: `지난번에 주고받은 편지 다시 읽어 봤어. 떨어져 있어도 편지 한 통이면 든든하더라.`,
    banmal_lively: `야, 저번에 보낸 편지 잘 챙겨 뒀거든! 근데 역시 이렇게 얼굴 보고 떠드는 게 백 배 낫지.`,
    polite_quiet: `전에 주고받은 편지, 서랍에 고이 넣어 두었어요⋯ 가끔 꺼내 읽으면 힘이 나요.`,
    polite_warm: `지난번 편지 정말 반가웠어요! 그래도 역시 이렇게 같은 방에서 이야기하는 게 제일 좋아요.`,
    formal_soft: `주고받은 서신들은 모두 소중히 보관해 두었습니다. 직접 얼굴을 뵈니 더 안심이 되네요.`,
    formal_crisp: `지난 서신의 내용은 숙지하고 있습니다. 직접 대면해 이야기하니 한결 명확하군요.`,
    dialect: `지난번 편지 말이가. 서랍에 있다.`,
  });
}

function lineMemoryPorch(style, item) {
  return sayByStyle(style, {
    banmal_blunt: `지난번 평상에서 먹은 ${item || '다과'}, 꽤 괜찮았어. 다음에도 또 내 줘.`,
    banmal_haera: `평상에서 내준 ${item || '다과'}, 그때 어디서 구했지?`,
    banmal_plain: `평상에서 먹은 ${item || '다과'} 말이야. 이름 적어 놨어.`,
    banmal_breezy: `평상에서 같이 먹은 ${item || '다과'} 생각나네. 너도 좀 먹긴 했나?`,
    banmal_soft: `평상에서 함께 먹은 ${item || '다과'} 생각이 나. 다음엔 내가 준비해도 될까.`,
    banmal_warm: `얼마 전 평상 처마 아래서 같이 먹은 ${item || '다과'} 맛있었지. 여기 방에서도 또 먹자.`,
    banmal_lively: `저번에 평상에서 먹었던 ${item || '다과'} 아직도 생각나! 다음에 또 차려 줄 거지?`,
    polite_quiet: `얼마 전 평상에서 함께 나눈 ${item || '다과'}가 참 따뜻했어요⋯ 또 같이 앉고 싶어요.`,
    polite_warm: `지난번 평상에서 나눠 먹은 ${item || '다과'} 정말 맛있었어요! 이 방에서 먹어도 좋겠네요.`,
    formal_soft: `얼마 전 평상에서 대접해 주신 ${item || '다과'}가 기억에 남습니다. 참 평온한 시간이었어요.`,
    formal_crisp: `지난번 평상에서 나눈 ${item || '다과'}는 훌륭했습니다. 좋은 휴식이었습니다.`,
    dialect: `그때 평상에서 묵은 ${item || '다과'}, 맛있더라.`,
  });
}

function lineRoomPropOrTheme(style, {propName, themeName, cozyLv}) {
  if (propName) {
    return sayByStyle(style, {
      banmal_blunt: `방에 놓아둔 ${propName}, 자리 잘 잡았네. 방 분위기가 한결 나아졌어.`,
      banmal_haera: `${propName}, 그 자리가 적당하겠어.`,
      banmal_plain: `${propName}, 다음에도 거기 놔.`,
      banmal_breezy: `${propName} 하나 들이고 방이 확 달라졌네. 원래 이렇게 넓었나?`,
      banmal_soft: `${propName}, 네가 고른 자리에 그대로 둬도 될까.`,
      banmal_warm: `방에 둔 ${propName} 볼 때마다 이 공간이 점점 우리 색깔로 채워지는 기분이야.`,
      banmal_lively: `오, ${propName} 여기다 두니까 방이 확 살아나는데? 아늑함 Lv.${cozyLv}답다!`,
      polite_quiet: `놓아두신 ${propName}이(가) 방 분위기랑 참 잘 어울려요⋯ 볼 때마다 포근해요.`,
      polite_warm: `${propName} 덕분에 방이 훨씬 아늑해졌어요! ${themeName} 분위기랑도 딱이네요.`,
      formal_soft: `두신 ${propName}이(가) 참 곱네요. ${themeName} 분위기와도 자연스럽게 어우러집니다.`,
      formal_crisp: `${propName}의 배치가 적절합니다. 방의 아늑함(Lv.${cozyLv})이 한층 올라갔군요.`,
      dialect: `${propName} 거 놔뒀나. 자리 맞네.`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `${themeName} 분위기 괜찮네. 눈이 편안해서 쉬기 좋아.`,
    banmal_haera: `${themeName}, 이 정도면 정돈도 끝났겠지.`,
    banmal_plain: `${themeName}, 더 옮길 건 없어.`,
    banmal_breezy: `${themeName} 분위기라. 내가 들어와도 되는 방 맞나?`,
    banmal_soft: `${themeName} 분위기가 마음에 들어? 네가 오래 머물면 좋겠어.`,
    banmal_warm: `${themeName} 분위기로 꾸며 놓으니까 방 들어올 때마다 기분이 참 편안해.`,
    banmal_lively: `${themeName} 느낌 완전 취향인데? 방 꾸미는 솜씨가 제법이야!`,
    polite_quiet: `${themeName} 분위기가 참 아늑해요⋯ 오래 머물고 싶어지는 방이에요.`,
    polite_warm: `${themeName} 분위기 정말 예뻐요! 이 방에 있으면 저절로 웃음이 나요.`,
    formal_soft: `${themeName} 분위기가 참 차분하고 좋네요. 편히 쉬기에 알맞습니다.`,
    formal_crisp: `${themeName} 구성이 정돈되어 있어 쾌적합니다.`,
    dialect: `${themeName} 분위기 괜찮네. 손 많이 갔제?`,
  });
}

function linePet(style, {sleepingPet, adoptedPet}) {
  if (adoptedPet) {
    return sayByStyle(style, {
      banmal_blunt: `네가 맡겨 준 ${adoptedPet}, 요즘 밥도 잘 먹고 건강해. 걱정 마.`,
      banmal_haera: `${adoptedPet}, 오늘 먹을 몫은 따로 챙겨 뒀어.`,
      banmal_plain: `${adoptedPet}, 오늘도 밥은 먹었어.`,
      banmal_breezy: `${adoptedPet} 말이야. 나보다 밥을 더 잘 챙겨 먹더라?`,
      banmal_soft: `${adoptedPet} 얘기 좀 해 줄까. 네가 궁금해할 것 같아서.`,
      banmal_warm: `네가 보내 준 ${adoptedPet} 요즘 얼마나 씩씩하게 크는지 몰라. 다음에 꼭 같이 보자.`,
      banmal_lively: `야, 네가 분양해 준 ${adoptedPet} 말이야—요즘 애교가 아주 늘어서 큰일이야!`,
      polite_quiet: `맡겨 주신 ${adoptedPet}이(가) 요즘 아주 잘 지내고 있어요⋯ 볼 때마다 당신 생각이 나요.`,
      polite_warm: `분양해 주신 ${adoptedPet}이(가) 정말 건강하게 잘 자라고 있어요! 고마워요.`,
      formal_soft: `맡겨 주신 ${adoptedPet}이(가) 무척 씩씩하게 지내고 있습니다. 잘 돌보고 있어요.`,
      formal_crisp: `입양한 ${adoptedPet}의 상태는 매우 양호합니다. 안심하셔도 됩니다.`,
      dialect: `${adoptedPet} 밥 잘 묵는다. 걱정 마라.`,
    });
  }
  return sayByStyle(style, {
    banmal_blunt: `방석 위 ${sleepingPet} 좀 봐. 아주 자리 잡았네. 깨우지 말고 두자.`,
    banmal_haera: `${sleepingPet}, 이제 막 잠들었어. 소리는 좀 낮추도록.`,
    banmal_plain: `${sleepingPet} 자고 있어. 불은 안 켤게.`,
    banmal_breezy: `${sleepingPet} 저거 봐라. 의원이 권하는 낮잠은 혼자 다 자네.`,
    banmal_soft: `${sleepingPet} 자는 동안 우리도 잠깐 쉬어 갈까.`,
    banmal_warm: `방석 위에서 자는 ${sleepingPet} 보고 있으면 나까지 나른해지네. 참 평화롭다.`,
    banmal_lively: `으하, ${sleepingPet} 방석 차지하고 세상 편하게 자는 거 좀 봐! 만져 보고 싶네.`,
    polite_quiet: `${sleepingPet}이(가) 방석 위에서 곤히 자고 있어요⋯ 숨소리가 참 귀엽네요.`,
    polite_warm: `${sleepingPet}이(가) 우리 방 방석을 제일 좋아하는 것 같아요! 정말 사랑스럽죠?`,
    formal_soft: `${sleepingPet}이(가) 방석 위에서 편안히 쉬고 있네요. 방이 더 따뜻해 보입니다.`,
    formal_crisp: `${sleepingPet}이(가) 방석에서 휴식 중입니다. 이 방에 완전히 적응했군요.`,
    dialect: `${sleepingPet} 잔다. 살살 댕기라.`,
  });
}

function lineDdayAndRoutine(style, {dday, isRomantic, topFloor, routineDone, routineId, manualMemo}) {
  if (manualMemo) {
    const short=clip(manualMemo, 38);
    return sayByStyle(style, {
      banmal_blunt: `앨범에 적어 둔 「${short}」 봤어. 나도 같은 마음이야.`,
      banmal_haera: `앨범의 「${short}」 말이야. 네가 직접 적은 건가.`,
      banmal_plain: `「${short}」 읽었어. 앨범에 있던 거.`,
      banmal_breezy: `「${short}」 봤어. 내 글씨보다 백 배 낫네. 그치?`,
      banmal_soft: `「${short}」 말이야. 그 문장, 한 번 더 읽어 줄래.`,
      banmal_warm: `추억 앨범에 네가 써 둔 「${short}」 읽고 혼자 한참 웃었어.`,
      banmal_lively: `야, 앨범에 「${short}」 적어 둔 거 나도 봤거든! 이런 건 계속 남겨 둬!`,
      polite_quiet: `앨범에 적어 두신 「${short}」⋯ 조용히 읽어 보았어요. 소중히 간직할게요.`,
      polite_warm: `추억 앨범에 남겨 주신 「${short}」 봤어요! 읽으니까 마음이 몽글몽글해지네요.`,
      formal_soft: `앨범에 적어 두신 「${short}」을(를) 보았습니다. 참 따뜻한 기록이네요.`,
      formal_crisp: `앨범에 기입하신 「${short}」을(를) 확인했습니다. 의미 있는 기록입니다.`,
      dialect: `「${short}」 봤다. 니 글씨 맞제?`,
    });
  }
  if (routineDone) {
    const act=routineId==='gear' ? '장비 정비' : routineId==='meal' ? '함께한 식사' : '따뜻한 차';
    return sayByStyle(style, {
      banmal_blunt: `오늘 ${act}까지 마쳤으니 준비 끝이야. 컨디션 좋군.`,
      banmal_haera: `${act}까지 마쳤어. 남은 일정은 내일로 넘겨.`,
      banmal_plain: `${act} 끝났어. 난 하던 거 마저 할게.`,
      banmal_breezy: `${act}까지 마쳤네. 이쯤 되면 너도 좀 쉬어야 안 되나?`,
      banmal_soft: `${act}까지 마쳤네. 조금만 더 같이 있을까.`,
      banmal_warm: `방금 ${act} 덕분에 한결 가벼워졌네. 이 방에서 보내는 시간이 제일 든든해.`,
      banmal_lively: `${act} 끝내고 나니까 기운이 펄펄 나는데? 다음 원정도 문제없겠어!`,
      polite_quiet: `${act}를 함께하니까 마음이 참 편안해졌어요⋯ 고마워요.`,
      polite_warm: `오늘 ${act} 정말 좋았어요! 덕분에 기운이 꽉 찬 기분이에요.`,
      formal_soft: `${act}를 마쳤으니 한결 든든합니다. 잠시 더 쉬다 움직이시죠.`,
      formal_crisp: `${act}가 완료되었습니다. 다음 여정에도 차질 없을 것입니다.`,
      dialect: `${act} 끝났다. 좀 쉬어라.`,
    });
  }
  const floorPart=topFloor >= 10 ? `탑 ${topFloor}층까지 뚫어 낸 뒤 ` : '';
  return sayByStyle(style, {
    banmal_blunt: `${isRomantic ? `벌써 D+${dday}이야. ` : ''}${floorPart}이 방에 같이 앉아 있으니 시간 참 빠르군.`,
    banmal_haera: `${floorPart}남은 일정은 없겠지. 오늘은 이만 쉬도록.`,
    banmal_plain: `여기서 지낸 날도 세 봤어. 오늘이 D+${dday}야.`,
    banmal_breezy: `${floorPart}여기서 쉬니 살겠네. 너는 좀 어떻노?`,
    banmal_soft: `${floorPart}돌아올 곳으로 여길 떠올려 주면 좋겠어.`,
    banmal_warm: `${isRomantic ? `어느새 D+${dday}이네. ` : ''}${floorPart}돌아와 같이 쉬니까 이 방에 우리 흔적이 하나씩 늘어간다.`,
    banmal_lively: `${isRomantic ? `야, 우리 벌써 D+${dday}이냐! ` : ''}${floorPart}이렇게 같이 뒹굴거리니까 세상 부러울 게 없네!`,
    polite_quiet: `${isRomantic ? `어느새 D+${dday}이에요⋯ ` : ''}${floorPart}돌아와 함께 숨을 고를 수 있어 정말 다행이에요.`,
    polite_warm: `${isRomantic ? `어느새 D+${dday}이네요! ` : ''}${floorPart}돌아와서 같이 쉴 수 있는 이 방이 저는 제일 좋아요.`,
    formal_soft: `${isRomantic ? `어느새 D+${dday}입니다. ` : ''}${floorPart}함께 돌아올 공간이 있어 늘 마음이 놓여요.`,
    formal_crisp: `${isRomantic ? `함께한 지 D+${dday}일째입니다. ` : ''}${floorPart}안정적인 거점이 확보되어 큰 힘이 됩니다.`,
    dialect: `돌아왔으면 좀 쉬라.`,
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
      const lastIn=(Array.isArray(mail.inbox) ? mail.inbox : [])
        .find(m=>m?.from===name && m.openedAt != null);
      if (lastIn) {
        const body=bodies[lastIn.id];
        const gist=letterGist(body) || lastIn.formal?.subject || lastIn.must?.[0] || '';
        if (gist) latestMailIn={gist, text:letterText(body)};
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
    if (ctx.tod.id==='night-rain' || isRainyWeather(ctx.weather?.id)) {
      return `“창밖으로 빗소리가 잔잔하게 들린다. 벽난로 불을 쬐며 ${ctx.topFloor >= 10 ? `탑 ${ctx.topFloor}층` : '오늘의'} 여정을 정리해 볼까.”`;
    }
    if (ctx.tableDishName) return `“탁자에 올려 둔 ${ctx.tableDishName} 향이 방에 은은하게 퍼진다. 천천히 식사하며 쉬어 가자.”`;
    if (ctx.sleepingPet) return `“방석 위에서 ${ctx.sleepingPet}이(가) 곤히 자고 있다. ${ctx.homeCity?.name || '거처'}의 내 방이 유난히 고요하다.”`;
    return `“${ctx.homeCity?.name || '거처'}의 조용한 내 방이다. 차 한 잔 우려 마시며 숨을 고르기 좋다.”`;
  }

  const profile=roomVoice(state,companion.name);
  const style=profile.style;
  const dday=companion.daysTogether || 1;
  const exactMilestone=ctx.claimable.includes(dday) ? dday : null;
  let line='';

  if (ctx.injured) {
    line=profile.injured || lineInjured(style, ctx.hpPct);
  } else if (exactMilestone) {
    line=lineMilestone(style, exactMilestone, annexMilestoneMeta(exactMilestone)?.title || '기념일', companion.isRomantic, dday);
  } else if (ctx.tableDishName) {
    line=lineTableDish(style, ctx.tableDishName, companion.isRomantic);
  } else if (ctx.noteAvailable) {
    line=lineUnreadNote(style);
  } else if (ctx.tod.id==='night-rain' || isRainyWeather(ctx.weather?.id)) {
    line=lineWeatherTod(style, ctx);
  } else {
    // 평상시에는 날짜별로 인물 고유 대사 / 최근 기억 / 날씨를 자연스럽게 순환
    const today=state?.clock ? adventureDay(state.clock) : 1;
    const pool=[stripQuotes(annexStageGreeting(companion.name, companion.stage,state))];
    if (ctx.latestChapter) pool.push(lineMemoryChapter(style, ctx.latestChapter.title, ctx.latestChapter.note));
    if (ctx.latestGift) pool.push(lineMemoryGift(style, ctx.latestGift.itemName, ctx.latestGift.placeName));
    if (ctx.latestMailIn || ctx.upcomingAppt) pool.push(lineMemoryMail(style, {gist:ctx.latestMailIn?.gist || '', apptPlace:ctx.upcomingAppt?.placeName || '', apptStatus:ctx.upcomingAppt?.status || ''}));
    if (ctx.sleepingPet || ctx.adoptedPet) pool.push(linePet(style, {sleepingPet:ctx.sleepingPet, adoptedPet:ctx.adoptedPet}));
    const idx=hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:hero`) % pool.length;
    line=pool[idx];
  }
  return `“${stripQuotes(line)}”`;
}

function currentExchange(state,name) {
  const diary=state?.tower?.yard?.annex?.diary;
  if (!diary?.length || !state.clock) return;
  const schedule=annexDiarySchedule(state,name);
  return diary.findLast(e=>e.partner===name && e.reply && isAnnexReplyDay(schedule,e.day));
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

  const profile=roomVoice(state,companion.name);
  const style=profile.style;
  const lines=[];
  const add=line=>{
    const clean=stripQuotes(line);
    if (clean && !lines.includes(clean)) lines.push(clean);
  };

  // 1) 지금 당장 반응해야 할 상황 대사 최우선
  const dday=companion.daysTogether || 1;
  const exactMilestone=ctx.claimable.includes(dday) ? dday : null;
  if (ctx.injured) add(profile.injured || lineInjured(style, ctx.hpPct));
  const answer=keywordAnswer(state,companion.name,currentExchange(state,companion.name)?.reply);
  if (answer) add(answer);
  if (ctx.tableDishName) add(lineTableDish(style, ctx.tableDishName, companion.isRomantic));
  if (exactMilestone) {
    add(lineMilestone(style, exactMilestone, annexMilestoneMeta(exactMilestone)?.title || '기념일', companion.isRomantic, dday));
  }
  if (ctx.noteAvailable) add(lineUnreadNote(style));

  // 2) 캐릭터 고유 단계 인사 + 개인 버릇
  add(annexStageGreeting(companion.name, companion.stage,state));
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
    reader?.register==='banmal' && profile.style!=='dialect' && !profile.style.startsWith('banmal_') ? 'banmal_warm' : profile.style;
  const today=state?.clock ? adventureDay(state.clock) : 1;
  const city=cityName || '마을';
  const close=style===profile.style && profile.noteClose ? ' '+profile.noteClose : '';
  const where=city ? `${city} 장터에 들른 김에 ` : '나가는 길에 ';
  const giftName=giftLabel || '작은 물건';
  const gift=josa(giftName.split(' · ').at(-1).replace(/\s*\([^)]*\)$/u,''),'을','를');
  if (period==='밤') {
    return sayByStyle(style,{
      banmal_blunt:`이제 잔다. 탁자에 ${gift} 뒀으니까 아침에 챙겨. 너도 너무 늦게까지 깨어 있지 말고.`,
      banmal_haera: `${gift} 탁자에 뒀어. 내일 아침에 챙기도록.`,
      banmal_plain: `${gift} 탁자에 놨어. 아침에 가져가.`,
      banmal_breezy: `${gift} 챙겨 놨어. 너 이거 읽는다고 아직도 안 자나?`,
      banmal_soft: `${gift} 놓고 갈게. 자고 있으면 깨우지 않으려고.`,
      banmal_warm:`오늘 하루는 어땠어? 불 끄기 전에 ${gift} 챙겨 뒀어. 잘 자, 내일 또 얘기하자.`,
      banmal_lively:`내일 아침에 탁자부터 봐! ${gift} 숨겨 놨어. 아, 벌써 말해 버렸네. 잘 자!`,
      polite_quiet:`등불을 끄려다가 한 줄 더 남겨요. ${gift} 챙겨 두었어요⋯ 오늘 밤은 푹 쉬세요.`,
      polite_warm:`하루를 마무리하다 문득 생각이 나서 ${gift} 챙겨 뒀어요. 좋은 꿈 꾸세요.`,
      formal_soft:`등불 아래서 오늘을 돌아보다가 몇 자 적습니다. ${gift} 놓아두었어요. 편안한 밤 보내세요.`,
      formal_crisp:`오늘 기록을 마쳤습니다. 내일을 위해 ${gift} 준비해 두었습니다. 편히 쉬십시오.`,
      dialect: `${gift} 놔뒀다. 낼 챙기라. 퍼뜩 자고.`,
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

  // 같은 어미를 쓰더라도 쪽지에서 챙기는 일은 각자 다르다.
  if (style===profile.style) {
    const notes={
      차무연:[`${gift} 챙겼어. 출발 전에 한 번 더 세어 보자고.`, `${gift} 두고 가. 늦게 오는 사람 몫은 일찍 챙겨야지. 그치?`],
      사현서:[`${gift} 탁자에 놨어. 빠뜨리고 다시 오지 마.`, `${gift} 챙겨. 두고 갈 거면 미리 말해.`],
      사현우:[`${gift} 여기 두었어요⋯. 손 닿는 쪽에요.`, `${gift} 두고 가요. 저기⋯ 필요하시면 가져가세요.`],
      원새벽:[`야, ${gift} 두고 간다! 주머니에 넣으면 네가 또 못 찾잖아.`, `${gift} 놔두고 간다! 값은 나중에 국밥으로 받아도 되지?`],
      해원결:[`${gift} 두고 갑니다. 필요하실 때 가져가시면 돼요.`, `${gift} 챙겨 두었어요. 오늘은 잠깐 앉았다 가시겠어요?`],
      주연호:[`${gift} 탁자 왼편에 두었습니다. 손을 뻗기 편한 쪽입니다.`, `${gift} 남겨 둡니다. 필요하시면 더 준비하겠습니다.`],
    }[companion.name];
    if (notes) {
      if (latestGift?.itemName && companion.isRomantic) {
        const item=latestGift.itemName;
        notes.push({
          차무연:`지난번에 받은 ${item}, 잊은 줄 알았지? 이번엔 내가 ${gift} 챙겼어.`,
          사현서:`저번에 준 ${item}, 잘 받았어. 이번엔 네 몫으로 ${gift} 뒀어.`,
          사현우:`주신 ${item} 생각이 나서요⋯. 저도 ${gift} 골라 봤어요.`,
          원새벽:`저번에 준 ${item} 말이야. 그거 받은 날부터 벼르다 오늘에야 ${gift} 구했어!`,
          해원결:`지난번에 주신 ${item} 잘 받았어요. 이번엔 제가 ${gift} 챙겨 봤습니다.`,
          주연호:`지난번 ${item} 답례로 ${gift} 두었습니다.`,
        }[companion.name]);
      }
      return notes[hashSeed(`${state?.id || 'slot'}:${today}:${companion.name}:note-text`)%notes.length];
    }
  }
  const variantsByStyle={
    banmal_blunt:[
      `먼저 나간다. 탁자에 ${giftName} 올려 뒀으니 챙겨 가.${close}`,
      `${where}${giftName} 구해 뒀다. 필요할 때 써.${close}`,
      `차만 끓여 두고 나온다. ${giftName} 잊지 말고 챙겨.${close}`,
    ],
    banmal_haera: [
      `${gift} 탁자에 뒀어. 확인하고 나가도록.${close}`,
      `${where}${gift} 구했어. 상태는 확인해 뒀지.${close}`,
      `${gift} 남겨 뒀어. 네 몫이니 챙기도록.${close}`,
    ],
    banmal_plain: [
      `${gift} 놨어. 탁자 왼쪽이야.${close}`,
      `${where}${gift} 샀어. 네 거야.${close}`,
      `${gift} 두고 가. 내 건 따로 있어.${close}`,
    ],
    banmal_breezy: [
      `${gift} 챙겨 뒀어. 의원이 시키면 말 좀 들을 거지?${close}`,
      `${where}${gift} 하나 사 왔어. 이야, 나도 참 부지런하지?${close}`,
      `탁자에 ${gift} 놨어. 내 아침? 아이고, 별 걱정을 다 하네.${close}`,
    ],
    banmal_soft: [
      `${gift} 두고 갈게. 네가 먼저 봤으면 좋겠어.${close}`,
      `${where}${gift} 골랐어. 마음에 드는지 나중에 말해 줄래.${close}`,
      `${gift} 탁자에 놓고 가. 지금은 이만 쓸게.${close}`,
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
    dialect: [
      `${gift} 탁자에 놔뒀다. 두고 가지 마라.${close}`,
      `${where}${gift} 사 왔다. 니 거다.${close}`,
      `${gift} 챙겼나. 가방에 넣어라.${close}`,
    ],
  };

  const pool=variantsByStyle[style] || variantsByStyle.banmal_warm;
  if (latestGift?.itemName && companion.isRomantic) {
    const extra=sayByStyle(style, {
      banmal_blunt:`네가 준 ${latestGift.itemName} 보고 기분 좋아져서 ${giftName} 하나 두고 간다.${close}`,
      banmal_haera: `지난번 ${latestGift.itemName} 답례야. ${gift} 챙기도록.${close}`,
      banmal_plain: `지난번 ${latestGift.itemName} 받았어. 이번엔 내가 ${gift} 두고 가.${close}`,
      banmal_breezy: `네가 준 ${latestGift.itemName} 보니까 생각나더라. ${gift} 챙겨 가.${close}`,
      banmal_soft: `지난번 ${latestGift.itemName} 생각이 나서 ${gift} 골랐어.${close}`,
      banmal_warm:`네가 준 ${latestGift.itemName} 보다가 생각나서 ${giftName} 챙겨 두고 가.${close}`,
      banmal_lively:`저번에 준 ${latestGift.itemName} 고마워서 오늘은 내가 ${giftName} 두고 간다!${close}`,
      polite_quiet:`주신 ${latestGift.itemName}을(를) 보다가⋯ 답례로 ${giftName}을(를) 올려 두었어요.${close}`,
      polite_warm:`선물해 주신 ${latestGift.itemName} 생각에 웃음이 나서 ${giftName} 챙겨 뒀어요!${close}`,
      formal_soft:`지난번 주신 ${latestGift.itemName}에 대한 작은 답례로 ${giftName}을(를) 두었습니다.${close}`,
      formal_crisp:`지난번 ${latestGift.itemName}에 대한 답례로 ${giftName}을(를) 준비했습니다.${close}`,
      dialect: `니가 준 ${latestGift.itemName} 보고 내도 ${gift} 챙겨 놨다.${close}`,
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
  '- 같은 편지의 기억이 서로 다르면 memories.latestMailText에 보관된 본문을 기준으로 삼는다.',
  '- 반드시 제공된 JSON 스키마(version:1, greeting, paragraphs, closing, signature, postscript, gist) 하나만 출력하며 각 필드의 역할은 아래와 같다:',
  '  * greeting: 방에 들어온 등반자에게 건네는 오늘의 대표 한마디 (1~2문장, 따옴표 없이).',
  '  * paragraphs: 방 안에서 「말 걸기」를 눌렀을 때 차례대로 들려줄 독립 대사 4~5개 배열. 각 원소는 1~2문장(따옴표 없이)으로, ① 현재 방 상황/체력/탁자 요리/날씨 반응, ② 최근 함께한 사건·장 요약·편지·평상·선물 기억 구체적 회상, ③ 방 소품·테마·반려동물·캐릭터 고유 버릇, ④ D+N과 관계(동거인/연인/약혼자/부부)에 대한 진심을 골고루 담는다.',
  '  * closing: 출발 전 배웅 또는 저녁 인사 한마디 (1~2문장, 따옴표 없이).',
  '  * postscript: 탁자 위에 올려 둔 오늘의 깜짝 쪽지 본문 (1~2문장, 동봉 물품 언급 가능, 따옴표 없이).',
  '  * signature: speaker의 이름 그대로.',
  '  * gist: 오늘 방 분위기 한 줄 요약 (50자 이내).',
  '- 전체 분량은 220~900자 안팎으로 간결하고 생생하게 한국어로 쓴다.',
].join('\n');

const POLITE_END_RE = /(?:니다|습니까|십시오|세요|어요|아요|해요|예요|이에요|군요|네요|죠|지요|주이소|입니까|합니까)(?=[.!?？⋯…,\s]|$)/u;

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
  // 자정 이후에도 답장할 수 있다. 답장을 남긴 일기 자체는 회상 대상에서 뺀다.
  const today=adventureDay(state.clock);
  const exchange=currentExchange(state,name);
  const reply=exchange?.reply;
  const personalQuestion=asksForConfidence(reply,name);

  let samples=privateSpeechSamples(name, characterSpeechSamples(canon));
  if (mailProf?.register==='banmal' || mailProf?.register==='dialect') {
    const plain=samples.filter(s=>!POLITE_END_RE.test(s));
    if (plain.length) samples=plain;
  }

  const isRomantic = isRomanticPartner(state, name);
  const romanticDossier = isRomantic ? buildRomanticMemoryDossier(state, name, {query: reply || '', maxArchiveLines: 8}) : null;
  const sharedScenes=recallScenes(state, name, {limit:isRomantic ? 16 : 10, snippetLength:isRomantic ? 240 : 160, includeRecent:true})
    .filter(sc=>sc.people?.includes(name) || sc.entries.some(e=>e.speaker===name))
    .slice(isRomantic ? -6 : -3)
    .map(sc=>`[${sc.turn}턴·${sc.placeName}] ${clip(sc.entries.filter(e=>e.audience!=='player').map(e=>`${e.speaker}:${e.text}`).join(' / '), isRomantic ? 240 : 160)}`);

  const priorBonds=memoriesFor(state.player,[name]);
  const payload={
    ...(priorBonds.length ? {priorBonds} : {}),
    ...(personalQuestion ? {privateTalk:privateConversation(name,characterAffinities(state).get(name),state.player,reply)} : {}),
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
      characterNotes:characterMemoryLinesForPerson(state, name, {query:reply, throughDay:(exchange?.day ?? today)-1}),
      ...(romanticDossier ? {romanticMemories: romanticDossier} : {}),
      latestChapter:ctx.latestChapter,
      porchMemories:porchMemoryLinesForPerson(state, name, {limit:3, max:160}),
      latestMailGist:ctx.latestMailIn?.gist || null,
      ...(ctx.latestMailIn?.text ? {latestMailText:ctx.latestMailIn.text} : {}),
      appointment:ctx.upcomingAppt,
      latestGift:ctx.latestGift,
      adoptedPet:ctx.adoptedPet || null,
      bondNote:ctx.bondNote || null,
      playerAlbumMemo:ctx.manualMemo || null,
      recentSharedScenes:sharedScenes,
    },
  };

  return {
    system:ANNEX_VOICE_SYSTEM_PROMPT+(priorBonds.length ? '\n'+MEMORY_RULE : '')+(reader ? '\n'+READER_GUIDANCE : '')+
      (personalQuestion ? '\n개인사는 privateTalk에서 열린 범위만 대화에 녹인다. 열리지 않았으면 지어내지 않는다. 공개 쪽지에는 개인사를 남기지 않는다.' : '')+
      (reader?.speech ? '\n이 상대에게는 대사와 쪽지(postscript) 모두 speaker.speechRule을 최우선으로 적용한다. '+reader.speech : ''),
    prompt:JSON.stringify(payload),
    useGuide:false,
    partnerName:name,
    day:today,
    ...(isRomantic ? {extendedMemory: true} : {}),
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
