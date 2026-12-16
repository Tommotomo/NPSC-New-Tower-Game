// 편지 시스템 정본 자료: 고정 인물 28명 · 탑 안 특별 인물 10명 · 우편 거점 · 바깥 마을 13곳 주민 · 기관 우편 · 신뢰별 안부 간격 표.
// 모든 편지 버릇·봉투 묘사·답장 기준 시간·받는 곳은 이 파일에서 관리한다.

import {isRomanticStage, relationshipValue} from './relationship-value.js';

export const MAIL_FREQUENCIES = Object.freeze({
  끔: {id: '끔', label: '끔', intervalMult: Infinity, dailyCap: 0, capDays: 1},
  적게: {id: '적게', label: '적게', intervalMult: 2, dailyCap: 1, capDays: 2},
  보통: {id: '보통', label: '보통', intervalMult: 1, dailyCap: 1, capDays: 1},
  많이: {id: '많이', label: '많이', intervalMult: 0.75, dailyCap: 2, capDays: 1},
});

export const MAIL_SLOTS = Object.freeze([
  {id: '아침', label: '아침', hours: '05:00~11:59', startHour: 5, endHour: 12},
  {id: '낮', label: '낮', hours: '12:00~16:59', startHour: 12, endHour: 17},
  {id: '저녁', label: '저녁', hours: '17:00~20:59', startHour: 17, endHour: 21},
]);

export const MAIL_LIMITS = Object.freeze({
  minBody: 20,
  maxBody: 3000,
  maxDailySend: 3,
  maxDailyExpress: 1,
  maxUnopenedGreetings: 3,
  maxLoverGreetingDays: 30,
  expressMinutes: 120,
  expressFeeBase: 12,
  expressFeeDiscount: 5,
  expressDiscountScore: 30,
  minDeliveryMinutes: 120,
  upperFloorMinutes: 24 * 60,
  topFloorMinutes: 48 * 60,
  replyAffinityPoints: 2,
  replyAffinityCooldownDays: 7,
  appointmentMinDays: 2,
  appointmentMaxDays: 14,
});

// 5.2절 신뢰별 안부 간격 · 답장 배율
export function mailTierRules(affinity) {
  const trust = relationshipValue(affinity);
  const isLover = isRomanticStage(affinity?.confirmed);
  if (trust <= -60) return {band: 'hostile', sendsGreeting: false, silentDays: Infinity, gapDays: Infinity, replyMult: 1, tone: '반송'};
  if (trust <= -30) return {band: 'wary', sendsGreeting: false, silentDays: Infinity, gapDays: Infinity, replyMult: 1.5, tone: '차갑고 짧게'};
  if (trust < 0) return {band: 'cold', sendsGreeting: false, silentDays: Infinity, gapDays: Infinity, replyMult: 1.5, tone: '격식'};
  if (isLover) return {band: 'lover', sendsGreeting: true, silentDays: 1, gapDays: 2, replyMult: 0.5, tone: '친밀'};
  if (trust >= 90) return {band: 'best', sendsGreeting: true, silentDays: 2, gapDays: 4, replyMult: 0.5, tone: '친밀'};
  if (trust >= 60) return {band: 'friend', sendsGreeting: true, silentDays: 4, gapDays: 7, replyMult: 0.75, tone: '편함'};
  if (trust >= 30) return {band: 'ally', sendsGreeting: true, silentDays: 7, gapDays: 12, replyMult: 1, tone: '편함'};
  return {band: 'acquaintance', sendsGreeting: false, silentDays: Infinity, gapDays: Infinity, replyMult: 1.5, tone: '격식'};
}

// 3.2절 우편 거점
export const POST_OUTPOSTS = Object.freeze({
  tower0: {name: '길드 우편함', note: '탑을 오가는 우편이 모이는 곳'},
  bellgate: {name: '전언대', note: '종문성 광장 한쪽에 서 있는 나무 전언대'},
  redforge: {name: '대장간 골목 우편함', note: '노을쇠 숙소 앞 쇳빛 우편함'},
  sailport: {name: '우편 계단', nightName: '매표소 옆 바구니', note: '돛나루 잔교 우편 계단. 막배 뒤에는 매표소 옆 바구니를 쓴다'},
  floodgarden: {name: '물버들뜰 나루터 보관함', note: '수문 옆 마른 처마 아래 우편함'},
  forestEntrance: {name: '길드 전초 우편함', note: '0층 길드 우편함으로 이어지는 간이 함'},
  fourways: {name: '편지 나무', note: '가지의 천 색이 방향이다. 동쪽(붉은 실) 편지는 고갯길 탓에 하루 더 걸린다'},
  sumbi: {name: '기둥집 우편 선반', note: '잠녀들이 물에서 올라와 편지를 얹어 두는 선반'},
  glimmercove: {name: '편지 바구니', note: '배가 이틀에 한 번이라 수거를 기다린다'},
  orchardfold: {name: '다락방 여관 우편 바구니', note: '사과울 여관 주인이 오가는 짐꾼에게 맡긴다'},
  sunveil: {name: '물길굴 서늘방 우편대', note: '그늘을 따라 옮겨 다니는 대상로 우편함'},
  charwood: {name: '가마지기 행랑 우편함', note: '숯가마 행랑 처마 밑의 그을린 나무 상자'},
  cloudanchor: {name: '닻섬 줄다리 우편 주머니', note: '상승풍 밧줄에 매달아 돛나루로 보내는 가죽 주머니'},
  scalemere: {name: '객청 우편 장부대', note: '비늘못 객청 서기가 도장을 찍어 보내는 자리'},
  snowcrest: {name: '수도원 어귀 우편함', note: '눈마루 성당 종루 아래 눈을 털어 얹어 두는 함'},
  glowmarsh: {name: '반딧늪 마루 우편함', note: '약초꾼들이 물안개 길목에 걸어 둔 대나무 통'},
  feverbloom: {name: '관문 밖 우편 걸이', note: '열꽃성 검역 관문 바깥에 걸어 둔 철제 걸이'},
  windmane: {name: '바람말 역참 안장 주머니', note: '움직이는 천막 마을과 바깥을 잇는 전령 주머니'},
});

export function outpostForPlace(placeId, hour = 12) {
  const entry = POST_OUTPOSTS[placeId];
  if (!entry) return {name: '여관 · 숙소 주인', note: '오가는 길손에게 편지를 맡긴다'};
  if (placeId === 'sailport' && (hour >= 20 || hour < 6)) {
    return {name: entry.nightName, note: entry.note};
  }
  return entry;
}

// 38층 붉은 갓 장터 고정 3인 · 가나안 간부 3인
export const FLOOR38_CAST = Object.freeze(['해원결', '권파도', '명이한']);
export const CANAAN_CAST = Object.freeze(['모세', '미리암', '카인']);

// 12.1절 고정 인물 28명의 편지 버릇 · 봉투 묘사 · 기준 답장 시간(시간) · 받는 곳
export const FIXED_MAIL_PROFILES = Object.freeze({
  차무연: {
    habit: '배에 오른 사람을 두 번 세듯 추신에 당부를 한 번 더 적는다. 털실 쓸 곳은 슬쩍 얼버무린다.',
    envelope: '겉봉에 털실 한 올이 붙어 있다.',
    replyHours: 6, receivePlace: 'sailport', closing: '물가에서는 한 손 비워 둬. 그치?',
    register: 'banmal', speech: '능청스러운 반말. 농담을 던지고 맞장구를 기다린다. 위급할 때는 목소리를 낮추고 지시만 짧게 한다.',
    local: {received: '편지 잘 받았어. 두 번 읽었어. 사람 세는 버릇이 여기서도 나네?', news: '에서 쓴다. 이 바람이면 편지가 나보다 먼저 가겠는데?', enclosed: '하나 넣었어. 두 번 세 봐도 하나야.'},
  },
  사현서: {
    habit: '맨 위에 날짜와 시각을 분 단위로 적는다. 걱정되면 짜증 섞인 지시와 변경한 일정이 먼저 나온다.',
    envelope: '오른쪽 위에 날짜와 시각이 반듯하게 적혀 있다.',
    replyHours: 4, receivePlace: 'sailport', closing: '늦으면 출발 전에 알려.',
    register: 'banmal', speech: '등반자에게는 절대 존댓말을 쓰지 않는다. 차갑고 직설적인 반말. 화가 나도 목소리를 높이지 않는다. 일행 중 선장 차무연에게만 존대한다.',
    local: {received: '편지 확인했어. 다음엔 보낸 시각도 적어.', news: '에서 쓴다. 다음 일정 확인해.', enclosed: '동봉한 것부터 확인해.'},
  },
  사현우: {
    habit: '자기 사정은 한 줄을 쓰다 만다. 얼음의 두께와 건너도 될 지점은 분명히 적는다. 가끔 여백에 고양이를 그린다.',
    envelope: '모서리가 반듯하게 접힌 얇은 미색 봉투다.',
    replyHours: 8, receivePlace: 'bellgate', closing: '돌아오실 때 발밑 조심하세요⋯.',
    register: 'polite', speech: '짧고 낮은 해요체 존댓말. 몸 상태나 바람을 말할 때만 끝이 흐려진다. 현장 판단은 바로 말한다.',
    local: {received: '편지 잘 받았어요. 답장을⋯ 조금 늦게 쓰네요.', news: '에서 써요. 여긴 조용해요⋯.', enclosed: '작은 걸 하나 넣었어요⋯.'},
  },
  원새벽: {
    habit: '길 얘기와 농담을 잇다가 마지막 줄에 짧게 안부를 묻는다. 위험한 골목은 발소리로 알아챈다.',
    envelope: '봉투 귀퉁이에 「직접 들고 감」이라고 휘갈겨 적혀 있다.',
    replyHours: 2, receivePlace: 'bellgate', closing: '야, 답장 쓰면 나부터 불러.',
    register: 'banmal', speech: '넉살 좋은 반말. 너스레에 가끔 애교나 거친 말이 섞인다. 싸움이 날 때는 양쪽에 물러설 핑계를 준다.',
    local: {received: '야, 내 앞으로 편지 왔다! 배달만 하다가 받으니까 이거 좋네.', news: '에서 보낸다. 내가 들고 뛰면 어느 쪽이 더 빠를까?', enclosed: '봉투 안에 하나 더 있다? 이번엔 네 주머니가 멀어서.'},
  },
  사공묵: {
    habit: '서너 줄로 아주 짧다. 안부 대신 지금 일행이 몇 명인지, 뒤는 누가 보는지 묻는다.',
    envelope: '거친 마분지 봉투. 꺾인 모서리에 흙먼지가 조금 묻었다.',
    replyHours: 14, receivePlace: 'snowcrest', closing: '뒤 조심해라.',
    register: 'banmal', speech: '느슨하고 다정한 반말(해체). 아픈 일도 "괜찮아, 괜찮아" 하고 넘긴다.',
  },
  백해든: {
    habit: '단정한 존대. 쇳소리나 장비 상태를 먼저 묻고, 작업대 점검 일정을 곁들인다.',
    envelope: '봉투 끝이 기름종이로 꼼꼼히 감싸져 있다.',
    replyHours: 6, receivePlace: 'redforge', closing: '장비 손질 잊지 마세요.',
    register: 'formal', speech: '결론부터 말하는 딱 떨어지는 존대(-습니다, -죠). 군말이 없다.',
  },
  위재이: {
    habit: '능청스러운 반말과 농담을 섞어 쓰다가 정작 필요한 정보 한 줄을 슬쩍 끼워 넣는다.',
    envelope: '비뚤게 붙인 밀랍 인장 아래로 붉은 잉크 점이 찍혀 있다.',
    replyHours: 5, receivePlace: 'bellgate', closing: '심심하면 또 보내.',
    register: 'banmal', speech: '능청스러운 반말(해체, "~냐", "~거든").',
  },
  편도아: {
    habit: '짧고 조심스럽다. 칭찬이나 감사 앞에서는 말줄임표가 늘고, 바느질하던 실 이야기가 나온다.',
    envelope: '편지지 귀에 가는 실 한 가닥이 끼워져 있다.',
    replyHours: 10, receivePlace: 'tower0', closing: '다치지 않으셨으면 좋겠어요.',
    register: 'formal', speech: '짧고 조심스러운 하십시오체 존대(-습니다). 감사·칭찬 앞에서는 말줄임표가 늘고 말끝이 해요체로 풀린다.',
  },
  단우주: {
    habit: '결론과 기한부터 쓴다. 관찰과 추측을 가르고, 셈이나 절차가 필요할 때만 길게 적는다.',
    envelope: '먹으로 작은 별표 하나가 그려진 회색 봉투다.',
    replyHours: 8, receivePlace: 'bellgate', closing: '여기까지야.',
    register: 'banmal', speech: '낮고 단조로운 반말. 실제 지휘를 받는 상급자에게만 절차상 존대한다. 나이나 직함만으로 높이지 않는다. 거절이나 사실 전달에 숨은 호의를 덧붙이지 않는다.',
    local: {received: '편지 읽었어. 지금은 계산 중이야.', news: '에서 써. 이번엔 짧아.', enclosed: '같이 넣은 건 네 거야.'},
  },
  하늘: {
    habit: '바람과 풀 냄새를 먼저 적는다. 문장이 느리고 부드러우며, 서두르지 말라는 말을 남긴다.',
    envelope: '마른 풀잎 하나가 봉투 틈에 납작하게 눌려 있다.',
    replyHours: 12, receivePlace: 'windmane', closing: '바람이 순한 날에 봬요.',
    register: 'polite', speech: '느리고 부드러운 해요체 존댓말.',
  },
  남라온: {
    habit: '활기차고 다정하다. 칭찬을 썼다가 스스로 민망해 줄을 그어 지운 자국이 남는다.',
    envelope: '글씨가 큼직하고 봉투 뒤편에 작은 웃음표가 그려져 있다.',
    replyHours: 3, receivePlace: 'bellgate', closing: '조심해서 다녀오세요!',
    register: 'polite', speech: '누구에게나 밝고 활기찬 해요체 존댓말. 반가우면 "네! 맞아요!" 하고, 걱정할 때도 상대를 높인다.',
  },
  채이레: {
    habit: '의뢰인의 사정을 드러내지 않고 감정 순서와 일정을 조정한다. 끝에 작은 봉인 문양을 그린다.',
    envelope: '흰 봉투 접힌 자리에 작은 봉인 문양이 눌려 있다.',
    replyHours: 8, receivePlace: 'glowmarsh', closing: '시간을 바꿔야 한다면 미리 알려.',
    register: 'banmal', speech: '차갑고 격식 있는 하대. ~해, ~하도록, ~겠지, ~인가로 분명히 끝낸다. 불쾌하면 한 문장, 격노하면 한마디만 남는다.',
    local: {received: '편지는 확인했어. 다음 의뢰까지 시간을 비워 뒀지.', news: '에서 보내. 감정 일정은 내가 조정하겠어.', enclosed: '동봉한 물건은 받는 즉시 확인하도록.'},
  },
  도의현: {
    habit: '조심스럽게 썼다 지운 자국이 많다. 매듭과 짐 무게, 안전을 확인하는 말이 빠지지 않는다.',
    envelope: '노끈으로 한 번 더 묶었다가 푼 자국이 남은 두꺼운 봉투다.',
    replyHours: 7, receivePlace: 'sailport', closing: '발밑, 꼭 살피세요⋯.',
    register: 'polite', speech: '겁 많고 더듬는 해요체 존댓말. 쉼표와 말줄임표, 사과가 잦다.',
  },
  위새봄: {
    habit: '번호를 매겨 또박또박 쓰다가, 맨 아래 여백에 작은 글씨로 사담 한 줄을 붙인다.',
    envelope: '봉투 왼쪽 위에 연필로 작게 순번이 매겨져 있다.',
    replyHours: 5, receivePlace: 'bellgate', closing: '늘 평안하시길 바랍니다.',
    register: 'formal', speech: '기록하듯 또박또박한 하십시오체 존대.',
  },
  해원결: {
    habit: '상대가 먼저 꺼낸 말을 기억했다가 상태를 다시 묻는다. 손을 대기 전에는 매번 목적을 설명하고 동의를 구한다.',
    envelope: '깨끗한 붕대 천 조각으로 봉인을 감싼 봉투다.',
    replyHours: 10, receivePlace: 'tower38', closing: '오늘은 잠깐이라도 쉬어 가시겠어요?',
    register: 'formal', speech: '부드럽고 느린 존댓말. 제안하고 대답을 기다린다. 숨기는 기색이 보이면 같은 질문을 다시 한다. 환자의 뜻을 거스르는 인계에는 짧고 단호하다.',
    local: {received: '편지 잘 받았어요. 답을 쓰기 전에 한 가지만 여쭤봐도 될까요? 오늘은 좀 쉬셨나요?', news: '에서 안부를 여쭙니다. 요즘은 좀 어떠세요?', enclosed: '조그만 걸 하나 넣었습니다. 필요하시면 써 보시겠어요?'},
  },
  천태율: {
    habit: '제 상태는 농담으로 넘기고 남의 상태는 대답을 들을 때까지 다시 묻는다. 애 취급을 받으면 발끈한다.',
    envelope: '붉은 선이 가늘게 둘러진 단정한 봉투다.',
    replyHours: 12, receivePlace: 'feverbloom', closing: '참, 너는 밥 먹었나?',
    register: 'banmal', speech: '가벼운 경상도 억양이 밴 능청스러운 반말. 심각할수록 농담으로 되묻고, 급하면 짧게 끊는다. 상급자에겐 반존대, 해원결에겐 또박또박 존대한다.',
    local: {received: '아이고, 나한테도 편지가 다 오네. 잘 받았다. 근데 너, 요즘 잠은 좀 자나?', news: '에서 쓰는 중이야. 이 계단에 앉으면 다들 어디가 아프냐고 묻더라?', enclosed: '하나 넣었다. 뭐 어때, 받아 둬.'},
  },
  권파도: {
    habit: '걱정을 짧은 핀잔으로 적는다. 다급하면 긴 설명보다 먼저 상대를 부축한다.',
    envelope: '굵은 펜촉으로 이름만 큼직하게 눌러 쓴 봉투다.',
    replyHours: 14, receivePlace: 'tower38', closing: '살아서 내려온나.',
    register: 'dialect', speech: '무뚝뚝한 경상도 사투리 반말. 말끝을 짧게 끊는다. 상급자에게만 사투리를 유지한 채 존대를 붙인다. 해원결은 선생님이라고 부른다.',
    local: {received: '편지 받았데이. 니 밥은 묵었나?', news: '에서 쓴다. 밥은 챙겨 묵나?', enclosed: '하나 넣었다. 흘리지 마라.'},
  },
  연혜성: {
    habit: '우아하고 느긋한 호흡. 차 한 잔과 날씨 묘사로 시작해 은근한 안부를 묻는다.',
    envelope: '옅은 금분 무늬가 비치는 얇은 상등지 봉투다.',
    replyHours: 10, receivePlace: 'floodgarden', closing: '차가 식기 전에 또 뵙지요.',
    register: 'polite', speech: '낮고 나긋한 해요체 존댓말. 졸음이 묻은 듯 느긋하고 상대를 재촉하지 않는다.',
  },
  주연호: {
    habit: '어느 문장을 직접 보고 들었는지 짚는다. 익숙한 위로는 자연스럽고 자기 감정을 적을 때만 펜이 잠시 멈춘다.',
    envelope: '서사관 도장이 옅게 찍힌 미색 장부지 봉투다.',
    replyHours: 8, receivePlace: 'bellgate', closing: '답은 편하실 때 주십시오.',
    register: 'formal', speech: '낮고 건조한 하십시오체. 손끝과 호흡을 보며 쉬어 갈 때를 정한다. 불편한 대목은 질문의 각도를 바꾼다.',
    local: {received: '편지는 제가 받았습니다. 한 번 더 읽고 답을 씁니다.', news: '에서 소식 전합니다. 조용할 때 읽어 주십시오.', enclosed: '동봉한 물건이 하나 있습니다.'},
  },
  태사랑: {
    habit: '따뜻하고 다정한 말투. 밥은 챙겨 먹었는지부터 묻고, 사소한 일상 이야기를 즐겁게 적는다.',
    envelope: '분홍빛 실로 끝을 여민 따뜻한 종이 봉투다.',
    replyHours: 4, receivePlace: 'orchardfold', closing: '맛있는 거 꼭 챙겨 먹어요!',
    register: 'polite', speech: '다정한 해요체 존댓말. 아이나 아랫사람에게는 반말이 섞인다.',
  },
  명이한: {
    habit: '간결하고 건조한 문장. 감정을 길게 쓰지 않지만 꼭 필요한 물자나 길목 주의사항을 짚어 준다.',
    envelope: '군더더기 없이 주소만 정자로 적힌 회색 봉투다.',
    replyHours: 12, receivePlace: 'tower38', closing: '이상.',
    register: 'formal', speech: '간결하고 건조한 하십시오체(-습니다).',
  },
  탁나비: {
    habit: '퉁명스럽고 빠른 호흡. 광석이나 손재주 이야기가 나오면 말이 길어지고 금세 쑥스러워 끊는다.',
    envelope: '모서리에 숯가루 지문이 살짝 묻은 튼튼한 봉투다.',
    replyHours: 9, receivePlace: 'redforge', closing: '그럼 난 일하러 간다.',
    register: 'banmal', speech: '퉁명스럽고 빠른 반말(해체).',
  },
  남궁헌: {
    habit: '격식을 갖춘 차분한 문체. 이해관계와 균형을 짚되 등반자의 선택을 존중하는 어조를 지킨다.',
    envelope: '짙은 갈색 왁스 인장이 반듯하게 찍힌 봉투다.',
    replyHours: 16, receivePlace: 'scalemere', closing: '현명한 걸음이 되시길.',
    register: 'formal', speech: '격식 있는 하십시오체.',
  },
  강서하: {
    habit: '시원하고 직설적이다. 훈련과 체력 안부를 묻고, 술 한 잔이나 식사 내기를 건다.',
    envelope: '성급하게 접어 구김이 진 튼튼한 봉투다.',
    replyHours: 7, receivePlace: 'fourways', closing: '내려오면 한 끼 사지.',
    register: 'banmal', speech: '시원시원한 반말(해체). 말을 꾸미지 않는다.',
  },
  윤가람: {
    habit: '짧고 또렷한 문장. 망루에서 본 바람과 바다 이야기를 적고, 추신에 분필 점 하나를 찍는다.',
    envelope: '바닷바람 냄새가 배어 있고 구석에 하얀 분필 점이 찍혀 있다.',
    replyHours: 8, receivePlace: 'sumbi', closing: '줄 놓치지 마.',
    register: 'banmal', speech: '짧고 또렷한 반말(해체). 지시하듯 끊어 말한다.',
  },
  모세: {
    habit: '상대가 가장 듣고 싶을 진심을 한 가지 고른다. 다정하게 선택을 청하면서 곁에 남아 주길 바라는 마음이 배어 있다.',
    envelope: '정갈하게 접은 두꺼운 잿빛 종이다. 가나안 비밀 연락함 표식이 찍혔다.',
    replyHours: 20, receivePlace: 'canaan_board', closing: '다음 이야기도 내가 들어도 될까.',
    register: 'banmal', speech: '개인 편지와 사적인 대화는 부드러운 반말. 이름을 부르고 한 번 쉬었다 허락을 묻는다. 설교와 공식 교섭의 격식은 여기서 쓰지 않는다. 속마음을 안다고 단정하지 않는다.',
    local: {received: '네 편지, 잘 받았어. 오늘은 조금 더 천천히 읽고 싶더라.', news: '에서 네게 적어. 이 이야기, 잠깐 들어 줄래.', enclosed: '하나 같이 넣었어. 마음에 들면 네 곁에 두어 줄래.'},
  },
  미리암: {
    habit: '부드럽고 다정한 어조. 성소 배식소나 색유리 독초원 이야기를 들려주며 상대를 세심히 염려한다.',
    envelope: '말린 약초 향이 나는 부드러운 종이 봉투다. 가나안 비밀 연락함을 거쳐 왔다.',
    replyHours: 14, receivePlace: 'canaan_board', closing: '부디 독기와 추위 조심하시길.',
    register: 'polite', speech: '부드러운 해요체에 반말이 살짝 섞인다("~잖아요", "~해 줘요").',
  },
  카인: {
    habit: '거침없는 반말과 짧은 문장. 폭파한 격벽과 판잣집 부엌 이야기를 툭 던지며 은근히 등을 떠민다.',
    envelope: '화약과 돌먼지 냄새가 살짝 배어 있고 거칠게 봉해진 봉투다. 가나안 비밀 연락함을 거쳐 왔다.',
    replyHours: 10, receivePlace: 'canaan_board', closing: '몸 성히 다녀와라.',
    register: 'banmal', speech: '거침없는 반말(해체).',
  },
});

// 12.2절 탑 안 특별 인물 10명
export const TOWER_NPC_MAIL_PROFILES = Object.freeze({
  마고: {
    npcId: 'NPC01',
    habit: '반말 쪽지. 끝에 지금 따로 싸 둔 물건 한 줄을 적는다.',
    envelope: '거친 포장지를 접어 만들었고 종이 귀에 고양이 털이 묻어 있다.',
    replyHours: 8, closing: '구경은 공짜야.',
    reunionGreeting: '어, 내 쪽지 읽고 왔네? 종이 귀에 묻은 털은 안 뗐지?',
    nextFloorHint: '다음엔 물레방앗골이나 지나온 구역 큰 갈림길에 수레를 세워 둘 참이다.',
    register: 'banmal', speech: '장사꾼의 가벼운 반말(해체).',
  },
  울바: {
    npcId: 'NPC02',
    habit: '날씨와 바닥 이야기부터 쓴다. 손이 젖지 않았는지 꼭 묻는다.',
    envelope: '모닥불 연기 냄새가 배어 있는 두꺼운 갈색 종이다.',
    replyHours: 10, closing: '불은 언제든 피워 두마.',
    reunionGreeting: '편지 잘 받았나 보군. 손부터 녹여, 차가 막 끓었어.',
    nextFloorHint: '강풍이나 한파가 몰아치는 바위 안쪽에 붉은 벙어리장갑을 걸어 두겠다.',
    register: 'banmal', speech: '무뚝뚝하고 따뜻한 반말(해라체·하게체).',
  },
  '보리 영감': {
    npcId: 'NPC03',
    habit: '끓이고 있는 국 이야기부터 쓴다. 지난번 간이 어땠는지 되묻는다.',
    envelope: '소금기와 국물 얼룩이 살짝 남은 낡은 식단표 뒷면이다.',
    replyHours: 12, closing: '배 곯지 말고 올라와라.',
    reunionGreeting: '편지 보고 온 게냐? 네 입맛대로 작은 냄비 하나 따로 올려 뒀다.',
    nextFloorHint: '99층 마지막 취사장 「두 수저」에서 솥을 걸고 기다리마.',
    register: 'banmal', speech: '노인의 구수한 반말(해라체, "~게냐", "~마").',
  },
  도톰: {
    npcId: 'NPC04',
    habit: '큰 영수증 뒷면에 또박또박 쓴다. 맨 밑에 받은 사람이 동그라미 그릴 자리를 남긴다.',
    envelope: '접어도 큼직한 영수증 봉투. 단추 하나가 실에 매달려 있다.',
    replyHours: 8, closing: '밑에 동그라미 잊지 마세요!',
    reunionGreeting: '영수증 편지 보셨군요! 동그라미는 잘 그리셨나요?',
    nextFloorHint: '12층 갈대 나루나 17층 떠다니는 곡창 보급대에 좌판을 펴 두겠습니다.',
    register: 'polite', speech: '싹싹한 해요체 존댓말.',
  },
  핀: {
    npcId: 'NPC05',
    habit: '두 문장 쓰고 한 줄을 띈다. 고친 장비가 어느 동작에서 우는지 묻는다.',
    envelope: '기름 묻은 작업 일지 종이를 반으로 접어 쇠핀으로 눌렀다.',
    replyHours: 9, closing: '소리 나면 바로 들고 와요.',
    reunionGreeting: '편지 읽고 왔네요. 자, 지난번 손본 자리부터 다시 짚어 봅시다.',
    nextFloorHint: '11~98층 사이 버려진 작업대 곁에서 망치 소리가 두 번 나면 나요.',
    register: 'polite', speech: '시원한 해요체 존댓말.',
  },
  소해: {
    npcId: 'NPC06',
    habit: '편지지가 들려준 소리부터 쓴다. 유실물 장부의 빈 줄 이야기를 조용히 덧붙인다.',
    envelope: '빗방울 자국이 동그랗게 마른 차분한 회색 종이다.',
    replyHours: 12, closing: '비가 그친 뒤 다시 뵙겠습니다.',
    reunionGreeting: '편지지에 닿은 소리가 아직 남아 있네요. 그 뒤 이야기도 들려주실래요?',
    nextFloorHint: '비바람 피할 처마 아래, 작은 우산을 거꾸로 받쳐 두고 있겠습니다.',
    register: 'polite', speech: '조용한 해요체·하십시오체 존댓말.',
  },
  모로: {
    npcId: 'NPC07',
    habit: '공손하고 반듯하다. 상층 우편로의 안부와 상추 이야기를 한 줄 적는다.',
    envelope: '「급함」 도장과 그곳 풍경을 그린 소인이 반듯하게 찍혀 있다.',
    replyHours: 6, closing: '언제든 우편함에 맡겨 주세요.',
    reunionGreeting: '답장이 무사히 닿았군요! 다음 우편에도 풍경 소인을 찍어 드리겠습니다.',
    nextFloorHint: '101~199층 상층 우편로의 그늘진 휴게 벽을 돌고 있습니다.',
    register: 'polite', speech: '공손하고 반듯한 해요체·하십시오체 존댓말.',
  },
  오디: {
    npcId: 'NPC08',
    habit: '아주 작은 글씨. 어느 어깨로 바람을 받는지, 소매 끝은 해지지 않았는지 묻는다.',
    envelope: '손바닥만 한 얇은 비단 종이. 달빛 실밥이 하나 붙어 있다.',
    replyHours: 12, closing: '어깨가 시리지 않으시길.',
    reunionGreeting: '작은 편지를 끝까지 읽어 주셨군요! 자, 이번엔 어느 어깨를 볼까요?',
    nextFloorHint: '121~139층과 151~169층 사이에 작은 탈의막을 쳐 두겠습니다.',
    register: 'polite', speech: '작고 다정한 해요체 존댓말.',
  },
  도레: {
    npcId: 'NPC09',
    habit: '여백에 작은 길 그림을 남기고, 집에 가는 길을 물어 온다.',
    envelope: '부리 먹 얼룩이 가장자리에 번진 지도 초본 봉투다.',
    replyHours: 14, closing: '여백은 아직 비워 두었습니다.',
    reunionGreeting: '편지 여백에 그린 길은 알아보셨나요? 새로 밟은 길도 들려주세요.',
    nextFloorHint: '131~149층과 181~189층 물대야 곁에서 지도를 말리고 있겠습니다.',
    register: 'polite', speech: '차분한 해요체·하십시오체 존댓말.',
  },
  '티스푼 경': {
    npcId: 'NPC10',
    habit: '격식 차린 군례 문체. 마차와 각설탕 수를 점호하듯 보고한다.',
    envelope: '손수건 조각으로 묶고 작은 숟가락 문장을 찍은 엄숙한 소형 봉투다.',
    replyHours: 12, closing: '식탁 기사단의 명예를 걸고.',
    reunionGreeting: '오, 거인 양반! 군례 서신을 받고 행차하셨군! 개선문을 세워라!',
    nextFloorHint: '161~169층 긴 식탁의 영지 샛길에서 호위 대열을 꾸리고 있겠소.',
    register: 'formal', speech: '격식 차린 하오체 군례 말투(-소, -오). 등반자를 "거인 양반"이라 부른다.',
  },
});

// 5.4절 바깥 마을 13곳 주민의 편지 (고유 사건 완료 시 마을당 1통, 받기 전용)
export const RESIDENT_MAIL_PROFILES = Object.freeze({
  orchardfold: {
    place: 'orchardfold', placeName: '사과울',
    sender: '사과울 압착기 당번',
    envelope: '투박한 먹글씨로 이름만 적힌 얇은 봉투. 사과 즙 얼룩이 작게 남았다.',
    custom: '탑에 오른 가족의 외투를 허수아비에 입혀 두고, 첫 잔의 자리를 비워 두는 풍습',
    triggerEvents: ['first-cup', 'coat-sleeve'],
  },
  fourways: {
    place: 'fourways', placeName: '네갈래',
    sender: '네갈래 수레목수',
    envelope: '붉은 천 조각 하나가 틈에 끼워진 투박한 종이 봉투다.',
    custom: '늙은 느릅나무에 방향마다 다른 색 천과 먼 곳으로 갈 편지를 매다는 풍습',
    triggerEvents: ['sea-merchant', 'wheel-song'],
  },
  sunveil: {
    place: 'sunveil', placeName: '해가림',
    sender: '해가림 그늘셈꾼',
    envelope: '고운 모래 알갱이가 접힌 틈에 조금 묻어 있는 빳빳한 종이다.',
    custom: '앉은탑의 그늘을 따라 장터 좌판을 옮기고 땅 밑 물길굴로 물을 나누는 풍습',
    triggerEvents: ['seated-tower', 'qanat-listen'],
  },
  charwood: {
    place: 'charwood', placeName: '숯메',
    sender: '숯메 가마지기',
    envelope: '연기 냄새가 은은히 배어 있고 숯으로 끝을 눌러 봉한 종이다.',
    custom: '나무를 벨 때 빌린다고 말하고 묘목과 집 끈으로 갚는 풍습',
    triggerEvents: ['footprint-rope', 'kiln-smoke'],
  },
  sumbi: {
    place: 'sumbi', placeName: '숨비곶',
    sender: '숨비곶 물질 아이의 어머니',
    envelope: '소금기가 살짝 말라붙은 질긴 해초지 봉투다.',
    custom: '물에서 올라올 때 저마다 다른 숨비소리를 내고 빌린 공기주머니를 채워 갚는 풍습',
    triggerEvents: ['finger-script', 'breath-whistle'],
  },
  cloudanchor: {
    place: 'cloudanchor', placeName: '구름닻',
    sender: '구름닻 그물 깁는 어부',
    envelope: '굵은 삼실로 귀퉁이를 꿰맨 가벼운 바람종이 봉투다.',
    custom: '상승풍 철에 허리 매듭을 확인하고 닻섬 줄다리에 그물을 말리는 풍습',
    triggerEvents: ['gear-beat', 'dry-nets'],
  },
  scalemere: {
    place: 'scalemere', placeName: '비늘못',
    sender: '비늘못 저울골목 장사꾼',
    envelope: '반듯하게 먹선을 그어 접은 단정한 종이 봉투다.',
    custom: '말없는 저울로 무게를 재고 객청 장부에 길손의 발걸음을 남기는 풍습',
    triggerEvents: ['petition-brush', 'silent-scale'],
  },
  glimmercove: {
    place: 'glimmercove', placeName: '윤슬개',
    sender: '윤슬개 소금 굽는 집 딸',
    envelope: '조개껍데기 가루가 반짝이는 얇은 흰 봉투다.',
    custom: '창가 등불을 밝혀 이틀마다 닿는 배와 돌아오는 뱃사람을 맞는 풍습',
    triggerEvents: ['glimmer-watch', 'boat-launch'],
  },
  snowcrest: {
    place: 'snowcrest', placeName: '눈마루',
    sender: '눈마루 종루지기',
    envelope: '차가운 종이 끝이 살짝 젖었다 마른 두꺼운 봉투다.',
    custom: '눈 위에 떠난 이의 이름을 적고 얼어붙은 종줄을 녹여 새벽 종을 울리는 풍습',
    triggerEvents: ['saint-record', 'frozen-rope'],
  },
  glowmarsh: {
    place: 'glowmarsh', placeName: '반딧늪',
    sender: '반딧늪 약초꾼',
    envelope: '말린 이끼 향이 나는 누런 종이 봉투다.',
    custom: '반딧불 길을 따라 늪을 건너고 떠내려온 유품을 장터에 모아 두는 풍습',
    triggerEvents: ['fever-trial', 'drifted-keepsake'],
  },
  feverbloom: {
    place: 'feverbloom', placeName: '열꽃성',
    sender: '열꽃성 회복자 촌장',
    envelope: '소독 약초 냄새가 희미하게 남고 깔끔히 봉인된 봉투다.',
    custom: '검역 관문을 지켜 성 안과 밖을 잇고 문 목록의 유품을 제 주인에게 돌리는 풍습',
    triggerEvents: ['survivor-welcome', 'inner-well'],
  },
  windmane: {
    place: 'windmane', placeName: '바람말',
    sender: '바람말 천막 어른',
    envelope: '말갈기 털 한 올이 틈에 끼워진 가죽빛 종이 봉투다.',
    custom: '초원을 따라 천막을 옮기며 떠나온 자리에 돌무지를 쌓는 풍습',
    triggerEvents: ['stone-cairn', 'race-ride'],
  },
  bellgate: {
    place: 'bellgate', placeName: '종문성',
    sender: '종문성 공동 화덕 제분공',
    envelope: '밀가루가 살짝 묻어 있는 소박한 갈색 종이 봉투다.',
    custom: '해 질 녘 공동 화덕에 모여 야간 짐꾼과 따뜻한 빵을 나누는 풍습',
    triggerEvents: ['bellgate-night-hearth'],
  },
});

// 6절 기관 우편 정의 (서한 = 모델 작성, 통지 = 원고 서식 바로 열람)
export const INSTITUTION_MAIL_PROFILES = Object.freeze({
  guild_clerk: {
    id: 'guild_clerk', org: '0층 길드', sender: '0층 길드 · 서기', fromPlace: '0층 문턱도시 길드',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '탑 입구 0층 문턱도시의 등반자 길드. 출정·귀환 장부를 관리하고 구역 완주를 공식 등재한다.',
    envelope: '길드 문장이 찍힌 두꺼운 미색 공식 봉투다.',
  },
  guild_acct: {
    id: 'guild_acct', org: '0층 길드', sender: '0층 길드 회계', fromPlace: '0층 문턱도시 길드',
    kind: 'notice', modelWritten: false,
    orgDesc: '0층 길드 회계과. 위기 철수 구조비 정산 내역을 통지한다.',
    envelope: '길드 회계 인장이 찍힌 정산 통지서다.',
  },
  rescue: {
    id: 'rescue', org: '종루와 구난소', sender: '종루와 구난소 당번', fromPlace: '0층 문턱도시 구난소',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '위기 철수한 등반자를 끌어올리고 응급 처치를 맡는 종루와 구난소.',
    envelope: '붉은 십자 도장이 찍힌 구난소 공식 서한 봉투다.',
  },
  council: {
    id: 'council', org: '주민회', sender: '주민회 · 위새봄', castName: '위새봄', fromPlace: '종문성 주민회',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '종문성 주민회. 종루 소식 게시판과 마을 현안 결말을 공문으로 정리한다.',
    envelope: '공문 봉투 귀퉁이에 연필로 작게 번호가 매겨져 있다.',
  },
  caravan: {
    id: 'caravan', org: '상단과 운송 조합', sender: '상단과 운송 조합 서기', fromPlace: '네갈래 운송 조합',
    kind: 'notice', modelWritten: false,
    orgDesc: '대상로와 탑 안팎 물자 운송을 관장하는 상단과 운송 조합.',
    envelope: '바퀴 문양이 찍힌 조합 감사 통지서다.',
  },
  archive: {
    id: 'archive', org: '서사관', sender: '서사관 · 주연호', castName: '주연호', fromPlace: '종문성 서사관',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '탑과 도시의 연대기를 편찬하고 등반자의 행적을 검증하는 서사관.',
    envelope: '서사관 인장이 찍힌 미색 장부지 봉투다.',
  },
  mediator: {
    id: 'mediator', org: '층간 중재인', sender: '층간 중재인 · 남궁헌', castName: '남궁헌', fromPlace: '비늘못 중재소',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '층과 도시 사이의 분쟁과 딜레마를 조율하는 층간 중재인.',
    envelope: '짙은 갈색 왁스 인장이 반듯하게 찍힌 공식 봉투다.',
  },
  abbey: {
    id: 'abbey', org: '백종 수도회', sender: '백종 수도회 원장 수녀', fromPlace: '눈마루 대성당',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '눈마루 설산 대성당을 지키는 백종 수도회. 고요하고 자애로우나 절제된 어조.',
    envelope: '은빛 종 문양이 눌려 찍힌 흰 봉투다.',
  },
  canaan: {
    id: 'canaan', org: '가나안', sender: '가나안 명부지기', fromPlace: '가나안 비밀 연락함',
    kind: 'institution_letter', modelWritten: true,
    orgDesc: '재개발 폐구역 예배당 지하 성소 「약속의 땅」을 거점으로 체제 전복과 구원을 도모하는 반체제 교단 가나안. 열린 비밀 단계까지만 적는다.',
    envelope: '발신인 표시 없이 갈라진 종 문양만 눌려 찍힌 회람 봉투다.',
  },
  bank: {
    id: 'bank', org: '종루은행', sender: '종루은행', fromPlace: '종루은행 예금 창구',
    kind: 'notice', modelWritten: false, deliveryMinutes: 0,
    orgDesc: '등반자의 예금 이자 입금과 정산 직후 잔액을 알린다.',
    envelope: '작은 종을 새긴 종루은행의 금빛 인장이 찍혀 있다.',
  },
  yard_keeper: {
    id: 'yard_keeper', org: '뒤뜰 관리인', sender: '뒤뜰 관리인', fromPlace: '0층 길드 뒤뜰',
    kind: 'notice', modelWritten: false,
    orgDesc: '0층 길드 뒤편의 고양이 방과 텃밭을 돌보는 관리인.',
    envelope: '흙 묻은 손자국이 살짝 남은 짧은 관리 쪽지다.',
  },
  tower_service: {
    id: 'tower_service', org: '탑 현장 알림', sender: '수리공 핀 · 상인 마고', fromPlace: '0층 길드 우편함',
    kind: 'notice', modelWritten: false,
    orgDesc: '탑 안 수리공 핀과 방랑 상인 마고가 남긴 예약·보관 알림 쪽지.',
    envelope: '길드 우편함 게시판에 꽂혀 있던 짧은 연락 쪽지다.',
  },
});

// 지역별 안부 동봉 특산품(신뢰 60+ 첫 안부 1회)
export const TOWN_SPECIALTY_GIFT_BY_PLACE = Object.freeze({
  bellgate: 'item.town.barley-ration',
  redforge: 'item.gift.meat-pie',
  sailport: 'item.gift.black-tea',
  floodgarden: 'item.gift.wildflower',
  orchardfold: 'item.gift.caramel-box',
  fourways: 'item.gift.meat-pie',
  sunveil: 'item.gift.black-tea',
  charwood: 'item.gift.wildflower',
  sumbi: 'item.town.barley-ration',
  cloudanchor: 'item.gift.black-tea',
  scalemere: 'item.gift.black-tea',
  glimmercove: 'item.town.barley-ration',
  snowcrest: 'item.gift.black-tea',
  glowmarsh: 'item.gift.wildflower',
  feverbloom: 'item.gift.wildflower',
  windmane: 'item.gift.meat-pie',
  tower38: 'item.gift.black-tea',
  canaan_board: 'item.gift.wildflower',
});

// 다른 동료를 부르거나 지휘관에게 보고하는 대사는 등반자와 주고받는 사신의 예문에서 뺀다.
export function privateSpeechSamples(name, samples) {
  if (!FIXED_MAIL_PROFILES[name]?.local) return samples;
  return samples.filter(line=>!/(?:^|[.!?]\s*)(?:선장님|선생님|대장|카인|새봄|새벽아|형)[.,!?。]/u.test(line));
}

export function fixedMailProfile(name) {
  return Object.hasOwn(FIXED_MAIL_PROFILES, name) ? FIXED_MAIL_PROFILES[name] : null;
}

export function towerNpcMailProfile(name) {
  return Object.hasOwn(TOWER_NPC_MAIL_PROFILES, name) ? TOWER_NPC_MAIL_PROFILES[name] : null;
}

export const ALL_FIXED_MAIL_NAMES = Object.freeze(Object.keys(FIXED_MAIL_PROFILES));
export const ALL_TOWER_NPC_MAIL_NAMES = Object.freeze(Object.keys(TOWER_NPC_MAIL_PROFILES));
