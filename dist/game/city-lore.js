import {settingRecords} from './city-lore-data.js';

const records = new Map(settingRecords.map(record => [record.id,record]));
const cities = settingRecords.filter(record => record.group === 'cities');

export function cityName(cityId) {
  const record = records.get(cityId);
  return record?.group === 'cities' ? record.name : '';
}

// Exact public source for authored local encounters. The conditional events in the
// Atlas are kept separate from these settings and never enter a player's memories.
export function citySection(cityId, sectionId) {
  return records.get(cityId)?.sections.find(section => section.id === sectionId) ?? null;
}

export const towerSetting = ['tower-frontier','fiftieth-floor-wish'].map(id => citySection('inhabited-tower',id).text).join('\n');

// Match the player's subject, including everyday objects named without a city.
const subjects = {
  'tower-frontier':['몇 층','몇층','층수','200층','공략 기록','어디까지 공략','100층','탑의 높이'],
  'fiftieth-floor-wish':['소원','50층','쉰 층','등반하는 이유','탑을 오르는 이유','탑에 오르는 이유'],
  'market-denominations':['화폐','재화','환전','동화','은화','금화','보석의 가치','거스름돈'],
  'shared-oven':['맷돌골','공동 화덕','화덕','빵 표','반죽','빵'],
  'late-shift-bread':['돌턱','교대','야간','저녁 빵'],
  'bridge-and-oven':['밀 다리','밀다리','젖은 밀','화덕 자리'],
  'alley-bells':['철종','골목 종','광차','도시락'],
  'repair-shelf':['수리 선반','수리','경첩','문짝','손잡이'],
  'soup-bottle-shelf':['국병','국물','병 목','빈 병','끈 색'],
  'shadow-puppets':['손그림자','그림자놀이','손 그림자','우편 계단'],
  'bottle-delay':['지연','들것','배가 늦','뚜껑'],
  'two-water-routes':['물높이','물때','말뚝','정박지','물길'],
  'supper-bowl':['빈 사발','밥사발','저녁 초대','사발'],
  'dry-courtyard':['마른 뜰','돌금','놀이판','돌바닥'],
  'submerged-mosaic':['모자이크','옛 정원','옛 층문'],
  'scarecrow-coats':['허수아비','외투','탑 쪽으로 묶','소매'],
  'first-cup':['압착기','첫 잔','순번판','순번'],
  'faded-coats':['바랜 외투','외투를 걷','세 번째 겨울'],
  'letter-elm':['편지 나무','느릅나무','꾸러미','색 천','편지'],
  'heavy-branch':['붉은 실','고갯길','바닷길','휘어진 가지'],
  'wheel-marks':['바퀴','수레목수','바퀴 소리'],
  'shadow-seats':['그늘','그림자 자리','장터 자리','그늘셈꾼'],
  'water-left':['물 한 모금','남겨서','잔을'],
  'no-shadow-day':['모래바람','그늘이 없는'],
  'seated-tower':['앉은탑','피라미드','돌산'],
  'borrowed-trees':['빌린 나무','끈나무','묘목','색 끈','빌린다'],
  'footprint-rope':['발자국','금줄','산군'],
  'resting-kilns':['가마를 쉬','닫힌 철','숯 주문'],
  'bellfruit-deep':['종열매','깊은 숲'],
  'breath-whistle':['숨비소리','휘파람','제 소리'],
  'air-debt':['숨방','공기주머니','숨의 빚','빚'],
  'finger-script':['손끝글','밀랍 본','깊은 방'],
  'twenty-streams':['스무 갈래','물길 벽화','큰 숨'],
  'waist-knot':['매듭','허리끈','묶는'],
  'cut-night':['줄을 끊','종을 세 번','갈라지'],
  'stone-gears':['돌톱니','톱니','뜬돌','멈추면 내려간다'],
  'scale-chimes':['비늘 풍경','비늘','처마','허물'],
  'rain-petitions':['청원','두루마리','비의 날','기우당'],
  'same-day-rain':['같은 날','혼가','차농','붓을'],
  'elder-brother':['형님','용골','고룡','하늘 끝'],
  'lamps':['창가 등','등불','등대'],
  'glimmer':['윤슬','해 질 녘','바다를 본'],
  'basket':['편지 바구니','바구니','편지'],
  'harbor':['선착장','항구','넓히'],
  'towersea':['탑에 바다','바다 있어'],
  'silentbell':['묵언','종이 울','종소리'],
  'snownames':['눈에 쓴 이름','이름을 쓴','받아들여'],
  'firstsnow':['성녀','첫눈','닫은 문','봉쇄'],
  'whatleft':['두고 왔','교만','탑을 오르는'],
  'gate':['회복자','천막촌','성문 밖'],
  'leftstones':['떠난 자리','돌무더기','돌을 쌓','옮겨 다니'],
  'horsename':['망아지','이름을 고','돌아보'],
  'storybet':['이야기 내기','경주','내기'],
  'nofeettower':['발을 두','탑 쪽으로 발','베개'],
  'springfield':['봄 목초지','목초지','밭으로'],
  'nolamp':['등불','반딧불 길','불 켜'],
  'twonames':['두 이름','이름표','약과 독','약으로','독으로'],
  'driftguest':['떠내려','손님','상자','낙인'],
  'ledger':['장부','해열초','열꽃병 치료'],
  'well':['우물물','안뜰','봉쇄'],
  'doorlists':['문 목록','목록','유품','빈집'],
  'whiteflower':['흰 꽃','흉터','회복자','손바닥'],
  'closingday':['문 닫은 날','이름을 부','성문을 닫'],
  'threecauses':['세 가지 설','원인','왜 돌','씨앗','우물'],
  'reopen':['다시 열','꽃이 지면','봉쇄를'],
  'closed-road':['닫힌 동쪽 대로','동쪽 대로','열꽃성','갈림목이 된'],
  'inn-beds':['여관','침상','창가','숙소','환기'],
  'deck-shifts':['항차','바깥 짐칸','배의 교대','향에 민감','향에 예민'],
  'four-city-lifeways':['네 도시','네도시','해빙수','도시 사이','탑의 생활권'],
  'ice-greeting':['빙하 깎기','쇄빙선','선원 촛불','하브비크'],
  'trapped-merchant':['유빙','협만에 갇힌','조선소 장인'],
  'book-for-night':['책 한 권','하룻밤','보크홀름','대도서관','책마을'],
  'snow-silence':['눈발 소리','색 리본','원형 분지','지하 서고'],
  'story-relay':['극야 이야기','이야기 경연','뤼스달','공동 화덕'],
  'aurora-omen':['오로라','고래기름','등불 기름'],
  'ice-knock':['얼음 두드리','빙로','썰매','투르나','뿔 조각'],
  'thin-ice-mail':['얇아진','북빙해','우편길'],
  'harbor-gazette':['조간 항해지','동해 통신','닻세','블랑포르'],
  'free-port-tariff':['자유항 관세','항구 폐쇄','신문 인쇄 길드'],
  'aqueduct-clock':['수로교','물시계','왕실의 심부름꾼','코르발'],
  'cracked-pier':['수로교 교각','우회 수로'],
  'bridge-debate':['학자의 도시','몬트페트라','공개 변론','석림 다리','잉크 손가락'],
  'tower-origin-paper':['탑 기원','고고학파','공동 논문'],
  'windmill-turns':['풍차','올리베라','방앗간 순번'],
  'vineyard-buyout':['포도밭 매입','마을 자급'],
  'blunted-swords':['무딘 검','그리몽','퇴역 기사'],
  'sealed-war-archive':['전장 기록실','고성 지하'],
  'broken-glass-return':['깨진 유리','등대 렌즈','베트리아'],
  'lens-monopoly':['렌즈 독점','판유리'],
  'bath-assembly':['온천 의회','수증기 빨래줄','로카바','분화구 호수'],
  'rising-caldera-temp':['수온','지질 관측공'],
  'steam-valve-watch':['증기 밸브','꽃가루 붓','발레네라','유리 온실'],
  'steam-pressure-split':['증기압','밸브 배분'],
  'sulfur-wind-flag':['바람결 깃발','유약 비밀','솔파라','유황'],
  'kiln-pause-dispute':['유황 채취','도공들'],
  'wind-flag-schedule':['바람 깃발','돛수레','타르칸','소금 껍질'],
  'sailcart-water-dispute':['식수 보급소','직통 노선'],
  'mirror-stars':['별 밟지','거울호수','나지르','그림자 자','측량사'],
  'saltpan-vs-survey':['염전 확장','항해 역법'],
  'pulley-bargain':['바구니 흥정','도르래 바구니','협곡 그늘 종','카스바르'],
  'upper-pulley-toll':['도르래 통행세','우회 절벽길'],
  'salt-seal-oath':['소금 인장','열쇠 둘','두르만','암염 금고'],
  'thirty-year-vault':['미수령 금고','대상주'],
  'river-greeting':['강물 인사','염료 깃발','반다르 카야','맹그로브'],
  'mangrove-logging':['붉은 목재','해일을 막'],
  'rope-neighbors':['밧줄 이웃','타마랑','뗏목 시장','우기 상행'],
  'early-monsoon-move':['이동 날짜','약초꾼들을 사흘'],
  'canopy-ladders':['밧줄 사다리','새 울음','루망가','현수교 마을'],
  'sacred-resin-tree':['거목 수지','오래된 나무'],
  'root-temple':['뿌리 신전','프라사트 물라','스무 갈래 부조'],
  'root-cutting-dispute':['나무뿌리','고고학자'],
  'mana-coat-welcome':['납실 안감','차단 우산','수정 풍경','칼리스카','마력 멀미'],
  'skyraft-dock-split':['부유력','비행 뗏목'],
  'clockwork-names':['태엽 인형','지맥 운하','벨고라','운하 통금'],
  'doll-retirement':['마력 전송관','우편 인형'],
  'bell-thread-woods':['유리나무','야르나','방울 실','마력림'],
  'crystal-overreach':['변이 범위','채굴단'],
  'mana-rest-plateau':['피뢰탑','소르빈','무마력','번개 종','서남쪽'],
  'discharge-dump':['방전 하치장','잉여 마력'],
};

// Two setting paragraphs also describe how a newcomer might later solve a
// puzzle or be recognized. Only send their directly observable public opening.
const publicOpening = {'submerged-mosaic':1,'shadow-puppets':3};
function excerpt(section) {
  const sentences = publicOpening[section.id];
  if (!sentences) return section.text;
  return section.text.split(/(?<=[.!?])\s+/u).slice(0,sentences).join(' ');
}

// In a training room, common objects (a hinge, a bed, a broken handle)
// stay in that room. A distinctive regional custom can identify its source.
const regionalTerms = new Set([
  '맷돌골','공동 화덕','빵 표','밀 다리','밀다리','철종','골목 종','광차','수리 선반',
  '국병','우편 계단','손그림자','빈 사발','밥사발','마른 뜰','모자이크',
  '허수아비','압착기','순번판',
  '느릅나무','편지 나무','역참',
  '앉은탑','그늘시장','물길굴',
  '산군','끈나무','딸깍이',
  '잠녀','불턱','숨방',
  '뜬섬','날개천','뜬돌',
  '청린국','비늘어른','이무기',
  '잔잔만','물때 장',
  '흰등성이','백종 수도회','순례자 회랑',
  '물안개 저지대','해독사','늪배',
  '닫힌 동쪽 대로','검역 관문','회복자 마을',
  '갈기 초원','바람말','경주로',
]);
const lookingAround = /여기|이곳|이 동네|이 거리|주변|주위|일상|둘러|풍경|풍습|살펴|구경/u;
const continues = /그곳|거기|그 도시|그 동네|그 (?:빵|병|이야기|얘기)|더 (?:말해|알려|들려)|그다음|그건|그거|그리고[?？]?$/u;

export function cityLoreForScene(words, {cityId, previousWords = ''} = {}) {
  const text = String(words || '');
  const subject = continues.test(text) ? text+' '+previousWords : text;
  const named = cities.filter(city => subject.includes(city.name)).map(city=>city.id);
  const nearby = cityName(cityId) ? cityId : null;
  const selected = [];
  for (const record of settingRecords) {
    const local = record.id === nearby;
    const explicit = named.includes(record.id);
    if (record.group === 'cities' && named.length && !explicit) continue;
    for (const [index, section] of record.sections.entries()) {
      const matches = (subjects[section.id] || []).filter(word=>subject.includes(word));
      const locallyRelevant = local && (matches.length || lookingAround.test(subject));
      // A broad term such as a bread or shift on the training floor doesn't
      // move the conversation to a city unless the topic is otherwise clear.
      const sharedTopic = record.group === 'cities'
        ? !nearby && !named.length && matches.some(word=>regionalTerms.has(word))
        : matches.length > 0;
      if (!(explicit || locallyRelevant || sharedTopic)) continue;
      if (!matches.length && (!(explicit || local) || index !== 0)) continue;
      const score = (explicit ? 4 : local ? 2 : 0) + matches.reduce((sum,word)=>sum+word.length*2,0);
      selected.push({score,record,section});
    }
  }
  return selected.sort((a,b)=>b.score-a.score).slice(0,3).map(({record,section})=>({
    cityId:record.id, name:record.name, id:section.id,title:section.title,text:excerpt(section),
  }));
}
