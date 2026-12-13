// 등반자 길드 G3 회보 「돌아온 이름」 자료 (GUILD-PLAN.md 5절). 취재 과제, 인물의 말, 고정 칸 원고 틀.
// 다른 게임 모듈을 불러오지 않는다.

export const GAZETTE_NAME = '돌아온 이름';
export const GAZETTE_DAYS = 10;
export const ARTICLES_PER_ISSUE = 3;
export const ARTICLE_XP = 25;
export const ARTICLE_COINS = 5;
export const INTERVIEW_MINUTES = 15;
export const REVIEW_MINUTES = 15;
export const TITLE_MAX = 30;
const MAX_ARTICLES = 60;
const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
export const ANGLES = Object.freeze([
  {id:'fact', label:'사실만', lead:'기록에 남은 것만 적는다.'},
  {id:'people', label:'사람 이야기', lead:'말한 사람의 얼굴이 보이게 적는다.'},
  {id:'smile', label:'웃음', lead:'읽는 사람이 한 번 웃게 적는다.'},
]);
export const angleById = new Map(ANGLES.map(angle => [angle.id, angle]));

// 취재 주제. people은 인물 후보와 그 사람이 하는 한 마디, more는 동료 이상일 때 덧붙이는 말이다.
// need는 주제가 과제로 나오는 조건(게임 상태)이다. 모세·카인·명이한·가나안은 넣지 않는다.
export const GAZETTE_TOPICS = Object.freeze([
  {id:'wind', name:'승강로 바람', people:{
    '차무연':{say:'바람이 위로 부는 철엔 사람을 세 번 셉니다. 두 번으로는 모자라요.', more:'내린 사람 이름은 다 기억해요. 안 내린 사람 이름도요.'},
    '윤가람':{say:'상승풍 철엔 화살이 한 뼘 더 날아요. 줄 거는 날은 그래서 좋아요.', more:'망루에서 보면 배가 바람을 타는 게 아니라 바람이 배를 업고 가요.'}}},
  {id:'iron', name:'하층 짐과 쇠', people:{
    '강서하':{say:'예인조는 쉬는 시간을 먼저 정해야 줄을 오래 당겨요.', more:'막내들 붕대는 제가 감아요. 그건 회보에 써도 돼요.'},
    '백해든':{say:'고리 하나가 휘면 줄 전체가 운다. 소리로 안다.', more:'작업장 문은 늘 열어 둔다. 들어오는 건 각자 몫이다.'},
    '탁나비':{say:'돌에도 침식 자국이 있어요. 서두르면 그 자국대로 깨져요.', more:'감자는 늘 넉넉히 쪄요. 누가 올지 모르니까.'}}},
  {id:'appraisal', name:'감정대에 온 물건', people:{
    '채이레':{say:'유물이라 믿고 오는 물건의 절반은 물건이 아니라 이야기예요.', more:'봉인 끈은 매듭보다 푸는 순서가 중요해요.'},
    '위재이':{say:'붙잡아 보면 알아요. 대신 붙잡은 건 잘 기억이 안 나요.', more:'수첩은 왼쪽 안주머니에 있어요. 잊어도 거기 있어요.'}}},
  {id:'sanatorium', name:'요양소 소식', need:'explored38', people:{
    '해원결':{say:'요양소 침상은 늘 하나를 비워 둡니다. 누가 올지 모르니까요.', more:'회복은 빠른 사람보다 꾸준한 사람이 먼저 끝냅니다.'},
    '권파도':{say:'밤에 오는 사람은 격리 병동 쪽 문으로 받아요. 먼저 열어 두죠.', more:'아픈 사람 앞에서 큰 소리 내는 건 의원 몫이 아니에요.'},
    '천태율':{say:'계단참마다 쉬어 가면 돼요. 다친 건 제가 좀 받으면 되고요.', more:'들것에는 늘 다친 사람이 먼저 타요. 그건 안 바꿔요.'}}},
  {id:'market', name:'피난 장터와 행렬', people:{
    '편도아':{say:'장터는 물건보다 자리를 먼저 나눠요. 그래야 싸움이 안 나요.', more:'결계는 장갑 걸 줄 하나만 있으면 반은 된 거예요.'},
    '사공묵':{say:'행렬은 맨 뒤에서 센다. 앞에서 세면 빠진 사람을 못 본다.', more:'후미가 조용하면 행렬이 잘 가고 있는 거다.'}}},
  {id:'council', name:'회합과 약속', people:{
    '위새봄':{say:'회합 기록은 결론보다 누가 무슨 말을 했는지가 더 오래 남아요.', more:'휴가계는 늘 쓰는데, 늘 내는 걸 잊어요.'},
    '남궁헌':{say:'약속은 장부에 적는 순간 두 사람 것이 아니라 모두의 것이 된다.', more:'미결로 남은 약속은 갚을 사람을 기다리는 거다.'},
    '연혜성':{say:'찻상에서는 말보다 망설임이 먼저 들려요.', more:'회보에 실린 말도 누군가는 속으로 삼킨 거예요.'}}},
  {id:'outer', name:'바깥 마을', people:{
    '단우주':{say:'바깥 길은 사흘이면 달라져요. 지도는 늘 어제 것이에요.', more:'주저앉은 골목도 이름은 남아 있어요.'},
    '하늘':{say:'바깥 길에서 본 징조는 안쪽보다 짧아요. 그래서 더 잘 맞아요.', more:'징조가 안 보이는 날이 제일 좋은 날이에요.'}}},
  {id:'newbie', name:'새 등반자', people:{
    '남라온':{say:'처음 오는 사람은 태엽새보다 발밑을 먼저 봐요. 그게 맞아요.', more:'연습층에서 넘어진 횟수는 아무도 안 세요. 저도 안 세요.'}}},
  {id:'greenhouse', name:'독초와 약초', people:{
    '미리암':{say:'벌레와 침식이 먹은 잎도 버리지 않고 세어요. 어디에 쓰느냐에 따라 약도 되고 독도 되거든요.', more:'값은 제가 깎아요. 그건 써도 돼요.'}}},
  {id:'returned', name:'돌아온 이름', need:'rescue', review:true, people:{}},
  {id:'afterword', name:'원정 뒷이야기', need:'expedition', people:{}},
]);
export const gazetteTopicById = new Map(GAZETTE_TOPICS.map(topic => [topic.id, topic]));

// 사고·구조 기사 검토(5.4). 주연호가 고르게 하는 두 문장.
export const REVIEW_WORDINGS = Object.freeze([
  {id:'late', label:'"귀환 예정을 넘겼다"', note:'조난자 쪽으로 읽힌다'},
  {id:'passed', label:'"귀환 예정이 지났다"', note:'누구 탓으로도 읽히지 않는다'},
]);

// 고정 칸 원고 틀(5.5). 모델 없이 게임 상태로 채운다.
export const OMENS = Object.freeze([
  '젖은 계단 끝에 등 하나가 남는다.', '바람이 두 번 방향을 바꾸는 날, 배가 한 척 늦는다.', '오래 닫힌 문 앞에 발자국이 둘 생긴다.',
  '종소리가 한 번 덜 울린다. 아무도 세지 않는다.', '빈 바구니가 무겁게 돌아온다.', '물잔의 고리가 한 번 더 겹친다.',
  '먼 데서 빵 굽는 냄새가 먼저 온다.', '이름 하나가 두 번 불린다.',
]);
export const LOST_NOTICES = Object.freeze([
  '굽이 닳은 왼쪽 장화 한 짝. 끈에 매듭이 셋.', '귀퉁이가 탄 지도 한 장. 뒷면에 아이 글씨로 "집".', '놋쇠 숟가락. 손잡이에 이빨 자국.',
  '털실 장갑 한 켤레 가운데 오른쪽만.', '봉인이 뜯기지 않은 편지 한 통. 받는 사람 칸이 번졌다.', '작은 종 하나. 추가 없다.',
]);
export const MAIL_NOTES = Object.freeze([
  '돛나루 승강로 바람이 거세 하늘길 편지가 반나절씩 늦습니다. — 원새벽',
  '종문성 우체국 앞 막배 바구니가 새것으로 바뀌었습니다. — 원새벽',
  '100층 위 우편함은 비 오는 날 하루씩 묵혀 갑니다. — 모로',
  '바깥 길 여관 연락 장부로 맡긴 편지도 다 받습니다. — 원새벽',
]);
export const BET_PARTIES = Object.freeze(['소금길 삼형제', '붉은 끈 예인조', '구름닻 줄손님', '느린 망토 등반대', '종루 견습 셋']);

// 회보 원고 저장 검사. guild.js의 저장 검사가 부른다.
export function validGazette(gz) {
  if (gz === undefined) return true;
  if (!record(gz) || !Array.isArray(gz.articles) || gz.articles.length > MAX_ARTICLES) return false;
  const keys = new Set();
  for (const a of gz.articles) {
    if (!record(a) || !Number.isSafeInteger(a.issue) || a.issue < 1 || !gazetteTopicById.has(a.topic)) return false;
    if (typeof a.person !== 'string' || !a.person || a.person.length > 30 || !['anon', 'name', 'more'].includes(a.tier)) return false;
    if (!['interviewed', 'submitted'].includes(a.status) || !Number.isSafeInteger(a.day) || a.day < 1) return false;
    if (a.angle !== undefined && !angleById.has(a.angle)) return false;
    if (a.title !== undefined && (typeof a.title !== 'string' || a.title.length > TITLE_MAX)) return false;
    if (a.wording !== undefined && !REVIEW_WORDINGS.some(row => row.id === a.wording)) return false;
    if (a.anon !== undefined && typeof a.anon !== 'boolean') return false;
    if (typeof a.say !== 'string' || a.say.length > 200 || (a.more !== undefined && (typeof a.more !== 'string' || a.more.length > 200))) return false;
    const key = a.issue + ':' + a.topic;
    if (keys.has(key)) return false;
    keys.add(key);
  }
  return true;
}
