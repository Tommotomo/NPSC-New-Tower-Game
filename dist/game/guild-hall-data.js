// 등반자 길드 대메뉴 회관 자료 및 저장 스키마 검증 (GUILD-HALL-PLAN.md v1.1).
// 다른 큰 모듈을 불러오지 않아 순환 참조가 없다.
import {WARDROBE_NPC_HEADS} from './wardrobe-data.js';
import {validMannequinLook} from './wardrobe-state.js';

export const GUILD_ART = './assets/guild/';

export const GUILD_HALL_TABS = Object.freeze([
  Object.freeze(['lounge', '휴게실']),
  Object.freeze(['board', '게시판']),
  Object.freeze(['training', '훈련장']),
  Object.freeze(['press', '회보실']),
]);

export const GUILD_LEGACY_TAB_MAP = Object.freeze({
  ledger: Object.freeze({tab:'press', pressSub:'ledger'}),
  gazette: Object.freeze({tab:'press', pressSub:'gazette'}),
  'gazette-write': Object.freeze({tab:'press', pressSub:'gazette-write'}),
});

// 등반패 4단계 승급 (공적 점수: 도장×15 + 구조×20 + 합동원정×20 + 회보게재×10 + 수당수령10층×10). 전투 수치 보너스 0%.
export const GUILD_PASS_RANKS = Object.freeze([
  Object.freeze({id:'bronze', name:'동패', minScore:0, maxLounge:5, lookbooks:4, frames:1, invites:1, plate:'적동 목판 패', perk:'휴게실 5인 체류 · 코디 도안 4칸 · 벽 액자 1점'}),
  Object.freeze({id:'silver', name:'은패', minScore:60, maxLounge:6, lookbooks:6, frames:2, invites:1, plate:'은테 각인 패', perk:'휴게실 6인 · 도안 6칸 · 액자 2점 · 전서구 횃대 건축 해금'}),
  Object.freeze({id:'gold', name:'금패', minScore:160, maxLounge:7, lookbooks:8, frames:3, invites:2, plate:'금박 문장 패', perk:'휴게실 7인 · 도안 8칸 · 액자 3점 · 다과 초대 하루 2명'}),
  Object.freeze({id:'bell', name:'종루패', minScore:300, maxLounge:7, lookbooks:8, frames:3, invites:2, plate:'흑단 · 금사 종루 패', perk:'밤 등불 조명 해금 · 칭호 「종루의 등불지기」 해금', title:'종루의 등불지기'}),
]);

export const GUILD_BELL_TITLE = '종루의 등불지기';
export const GUILD_CLUB_TITLE = '길드 휴게실 터줏대감';
export const GUILD_CLUB_TITLE_AT = 4;
export const GUILD_FRAME_TITLE_MAX = 18;
export const GUILD_FRAME_ACTORS_MAX = 6;

// 휴게실 설비 · 기념 가구 5종 (비전투 편의 · 연출 전용).
export const GUILD_HALL_PROPS = Object.freeze([
  Object.freeze({
    id:'pigeon-perch', name:'연락용 전서구 횃대', cost:350, reqRank:'silver', reqKind:'rank',
    tag:'원격 창구', desc:'길드 지점이 없는 바깥 마을에서도 공략 수당 수령과 행선지 적기를 원격으로 처리한다.',
  }),
  Object.freeze({
    id:'tea-samovar', name:'황동 대형 차주전자', cost:250, reqKind:'coins',
    tag:'다과 초대', desc:'휴게실 바 카운터의 다과 연출을 풍성하게 하고 타 지부 신뢰 동료(60+)를 다과 손님으로 부른다.',
  }),
  Object.freeze({
    id:'world-globe', name:'7대륙 항해 지구본', cost:0, reqKind:'overseas', reqCount:2,
    tag:'기념 소품', desc:'해외 합동 원정 2편을 마치면 해금된다. 휴게실 소파 옆 지구본에서 항해·지도 대사가 추가된다.',
  }),
  Object.freeze({
    id:'rescue-lantern', name:'귀환자의 등불 걸이', cost:0, reqKind:'rescue', reqCount:5,
    tag:'기념 소품', desc:'구조 의뢰 5건을 마치면 해금된다. 휴게실과 작전실에 따뜻한 귀환 등불 표식이 걸린다.',
  }),
  Object.freeze({
    id:'mannequin-rack', name:'길드 제복 진열대', cost:300, reqKind:'wardrobe', reqCount:7,
    tag:'제복 전시', desc:'의상실 도감 7벌 달성 후 지을 수 있다. 사물함 옆에 현재 지정한 첫째 제복 도안을 내건다.',
  }),
]);
export const guildPropById = new Map(GUILD_HALL_PROPS.map(p => [p.id, p]));

// 6대 길드 소모임(분과) 드레스코드 만담 도감.
// members 중 2명 이상이 현재 휴게실에 함께 있고, 모두 tops 목록의 상의를(길드·원정 또는 기본 차림으로) 입고 있으면 달성!
export const GUILD_CLUB_DRESSCODES = Object.freeze([
  Object.freeze({
    id:'archive-club', name:'종루 기록·고증반',
    members:Object.freeze(['주연호','채이레','단우주','위새봄']),
    tops:Object.freeze(['royal-academy','royal-academy-shorts','scalemere-dopo','belgora-lamplighter']),
    dressHint:'왕립학당 교복 · 비늘못 송연 도포 · 벨고라 등불지기 외투',
    reward:'회보 「휴게실 동정」 특집 수록 · 서고 고증 만담 해금',
    lines:Object.freeze([
      '주연호가 단정한 옷깃을 여미며 장부 여백을 짚는다. "복장까지 맞추니 영락없는 본부 편찬실이군요."',
      '채이레와 단우주가 고개를 끄덕이며 봉인 사본과 옛 골목 지도를 한 장씩 맞춰 본다.',
    ]),
    gazetteLine:'휴게실 한켠에서 기록·고증반이 복식을 맞춰 입고 옛 층계 사본과 귀환 장부의 지명을 대조했다.',
  }),
  Object.freeze({
    id:'workshop-club', name:'노을쇠 기공·공방반',
    members:Object.freeze(['백해든','남라온','탁나비','강서하']),
    tops:Object.freeze(['yardwork','felt-vest','sulfur-suit']),
    dressHint:'뒤뜰 일옷 · 펠트 채집 조끼 · 유황 차단 작업복',
    reward:'회보 「휴게실 동정」 수록 · 태엽·권양기 점검 만담 해금',
    lines:Object.freeze([
      '남라온이 주머니 달린 작업복을 툭툭 치며 웃는다. "나사못이랑 태엽 감개를 다 넣어도 남겠어!"',
      '백해든이 옆에서 소매를 걷어붙인다. "기름 묻어도 티 안 나는 옷이 최고지. 오늘 손볼 장비부터 꺼내 봐."',
    ]),
    gazetteLine:'기공·공방반 단원들이 작업 조끼를 맞춰 입고 휴게실 탁자에서 태엽새 날개축과 권양기 갈고리를 손봤다.',
  }),
  Object.freeze({
    id:'tea-club', name:'다도·분쟁중재반',
    members:Object.freeze(['연혜성','태사랑','남궁헌']),
    tops:Object.freeze(['promenade-hakama','promenade-hakama-small','lotus-lantern','shadow-silk']),
    dressHint:'개화기 산책복 · 연등 나들이복 · 그림자 비단 예복',
    reward:'회보 「휴게실 동정」 수록 · 다과 카운터 명품 다회 만담 해금',
    lines:Object.freeze([
      '태사랑이 사모바르 꼭지를 열며 눈을 반짝인다. "옷차림이 이리 고우니 오늘 찻잎은 아껴 둔 첫물 차로 우려야겠어요."',
      '연혜성이 찻잔을 받쳐 들며 미소 짓는다. "이 찻상 앞에서는 어떤 다툼도 세 모금 안에 풀리겠군요."',
    ]),
    gazetteLine:'휴게실 다과 바에서 다도·중재반이 예복을 갖춰 입고 첫물 차를 나누며 지부 간 묵은 약조를 매끄럽게 정리했다.',
  }),
  Object.freeze({
    id:'medic-club', name:'야전구호·약초반',
    members:Object.freeze(['천태율','미리암','사현우','해원결']),
    tops:Object.freeze(['herb-coat','dawn-priest','dawn-cassock','alchemy-smock']),
    dressHint:'약초 방역 외투 · 새벽 성당 사제복/신부복 · 청록 연금 덧옷',
    reward:'회보 「휴게실 동정」 수록 · 구호 약낭 점검 만담 해금',
    lines:Object.freeze([
      '미리암이 소매 끝 약초 주머니 냄새를 맡아 본다. "습기 차단이 잘되는 천이네. 고층 포자 구역에서도 약재가 안 상하겠어."',
      '천태율이 붕대 꾸러미를 챙기며 투덜거린다. "옷 깨끗하다고 다치지 말란 법은 없으니까 구급낭은 두 개씩 챙겨."',
    ]),
    gazetteLine:'야전구호·약초반이 방역·연금 복식을 맞추고 중층 요양소로 보낼 건조 약초와 붕대 목록을 재점검했다.',
  }),
  Object.freeze({
    id:'vanguard-club', name:'선봉 검술·호위반',
    members:Object.freeze(['차무연','사현서','위재이','사공묵']),
    tops:Object.freeze(['royal-guard','grimont-tabard','bamboo-training','bamboo-training-left']),
    dressHint:'왕실 근위기사 갑옷 · 그리몽 문장 덧옷 · 대숲 수련복',
    reward:'회보 「휴게실 동정」 수록 · 선봉 진형 만담 해금',
    lines:Object.freeze([
      '차무연이 동료들의 어깨선을 한 번 훑어보고 짧게 고개를 끄덕인다. "제복이 같으니 난전에서도 아군 위치가 단번에 보이겠군."',
      '사현서가 검자루를 고쳐 잡는다. "등 뒤는 걱정 마십시오. 맞춘 옷자락에 흙 한 점 안 묻히고 뚫어 보이겠습니다."',
    ]),
    gazetteLine:'선봉 호위반이 제식 무장과 문장 덧옷을 통일해 입고 연무장과 휴게실을 오가며 합동 호위 진형을 가다듬었다.',
  }),
  Object.freeze({
    id:'skysea-club', name:'창공·항해 정찰반',
    members:Object.freeze(['원새벽','도의현','편도아','권파도']),
    tops:Object.freeze(['harbor-sailor','harbor-sailor-shorts','windmane-rider','alley-courier']),
    dressHint:'항구 세일러복 · 바람말 갈기 기마복 · 골목 심부름복',
    reward:'회보 「휴게실 동정」 수록 · 4분과 달성 시 칭호 「길드 휴게실 터줏대감」 해금',
    lines:Object.freeze([
      '원새벽이 가벼운 옷자락을 팔랑이며 지구본을 돌린다. "바람 타기 딱 좋은 옷이네요! 오늘 배달은 반나절도 안 걸리겠어요."',
      '편도아가 매듭 끈을 조이며 덧붙인다. "돛나루 강바람이든 바깥 초원 바람이든, 이 차림이면 거뜬하겠어."',
    ]),
    gazetteLine:'항해·정찰반이 바람막이 활동복을 맞춰 입고 7대륙 지구본 앞에서 다음 분기 항로와 우편 파발 길을 짚어 보았다.',
  }),
]);

// 휴게실 2인 마주보기(startCouple) 페어 티키타카 만담 (2줄 순차 말풍선).
export const LOUNGE_PAIR_BANTERS = Object.freeze([
  Object.freeze({id:'chamuyeon-sahyeonseo', a:'차무연', b:'사현서', lineA:'승강항 배편 인원은 두 번 세어 두었나?', lineB:'세 번 세었습니다. 빠진 사람 없습니다.'}),
  Object.freeze({id:'sahyeonseo-sahyeonwoo', a:'사현서', b:'사현우', lineA:'수문 쪽 바람이 차던데 외투는 챙겼어?', lineB:'형이나 무리해서 앞장서지 마. 얼음판은 내가 먼저 깔 테니까.'}),
  Object.freeze({id:'wonsaebyeok-sahyeonwoo', a:'원새벽', b:'사현우', lineA:'물버들뜰 가는 우편 꾸러미, 젖지 않게 잘 묶었죠?', lineB:'응, 결로 안 맺히게 바깥쪽부터 차갑게 식혀 뒀어.'}),
  Object.freeze({id:'baekhaedeun-namraon', a:'백해든', b:'남라온', lineA:'태엽새 왼쪽 날개 축에서 또 쇳소리 나더라.', lineB:'에이, 기름 한 방울이면 돼! 이따 공방 탁자에서 같이 봐 줘.'}),
  Object.freeze({id:'kangseoha-taknabi', a:'강서하', b:'탁나비', lineA:'오늘 채석장 예인 줄은 세 겹으로 걸어 뒀어.', lineB:'좋아, 침식 결만 내가 먼저 짚으면 한 번에 들어 올릴 수 있겠네.'}),
  Object.freeze({id:'juyeonho-yeonhyeseong', a:'주연호', b:'연혜성', lineA:'귀환 장부 세 줄이 아직 비어 있습니다.', lineB:'차부터 한 모금 드세요. 급한 이름일수록 차분히 대조해야지요.'}),
  Object.freeze({id:'yeonhyeseong-taesarang', a:'연혜성', b:'태사랑', lineA:'사모바르 물 끓는 소리가 오늘따라 유난히 반갑네요.', lineB:'다들 무사히 내려와서 떠드는 소리랑 섞여서 그럴 거예요.'}),
  Object.freeze({id:'wijaei-chaeiire', a:'위재이', b:'채이레', lineA:'이번 유물은 맨손으로 잡기 전에 먼저 보여 줄게.', lineB:'약속했어. 봉인 문양 세 줄만 읽을 동안 절대 손대지 마.'}),
  Object.freeze({id:'danuju-haneul', a:'단우주', b:'하늘', lineA:'어제 고쳐 그린 갈림길 지도에 또 빠진 골목이 있을까?', lineB:'젖은 돌계단 하나… 내일 아침엔 오른쪽 길이 열릴 거야.'}),
  Object.freeze({id:'sagongmuk-wisaebom', a:'사공묵', b:'위새봄', lineA:'후미 발자국 수는 열둘, 이상 없다.', lineB:'회합 일지 맨 끝줄에도 무사 귀환으로 적어 둘게요.'}),
  Object.freeze({id:'cheontaeyul-miriam', a:'천태율', b:'미리암', lineA:'온실 해독초 말린 거 남았으면 한 줌만 넘겨.', lineB:'대신 지난번처럼 네 몸으로 상처 다 떠안고 오기 없기야.'}),
  Object.freeze({id:'haewongyeol-gwonpado', a:'해원결', b:'권파도', lineA:'38층 병동 당번 교대 전까지는 여기서 눈 좀 붙여.', lineB:'커피 한 잔만 마시고. 밤길 호위는 내가 설 테니까.'}),
  Object.freeze({id:'mose-miriam', a:'모세', b:'미리암', lineA:'회관 안 공기가 바깥보다 한결 고요하군.', lineB:'사람들 온기가 모인 자리잖아. 잠깐은 긴장 풀어도 괜찮아.'}),
  Object.freeze({id:'namgungheon-juyeonho', a:'남궁헌', b:'주연호', lineA:'상층 수로 통행 약조문을 본부 장부에도 옮겨 두었습니다.', lineB:'글씨체가 반듯해서 대조하기가 한결 수월하군요.'}),
  Object.freeze({id:'doihyeon-pyeondoa', a:'도의현', b:'편도아', lineA:'높은 층 난간 짐은 줄 매듭부터 두 번씩 당겨 봤어.', lineB:'잘했어. 바람막이 천막 말뚝은 내가 단단히 박아 둘게.'}),
  Object.freeze({id:'myeongihan-kain', a:'명이한', b:'카인', lineA:'발파 지점 위쪽 낙석은 중력으로 눌러 둘 수 있어.', lineB:'그거 든든하네. 심지 길이만 딱 세 박자로 맞추자고.'}),
]);

// 단체 스냅샷 사진관 배경 목록.
export const SNAPSHOT_BACKDROPS = Object.freeze([
  Object.freeze({id:'guild-lounge', label:'길드 휴게실', src:`${GUILD_ART}hall-lounge.png`}),
  Object.freeze({id:'guild-board', label:'길드 작전실', src:`${GUILD_ART}hall-board.png`}),
  Object.freeze({id:'guild-training', label:'길드 연무장', src:`${GUILD_ART}hall-training.png`}),
  Object.freeze({id:'guild-press', label:'길드 회보실', src:`${GUILD_ART}hall-press.png`}),
  Object.freeze({id:'wardrobe', label:'안채 의상실', src:'./assets/yard/wardrobe/map.png'}),
  Object.freeze({id:'annex-night', label:'별채 밤비', src:'./assets/yard/annex-night-rain.png'}),
]);

// 각 탭 가구 앞 상호작용 대사 (혼자 가구를 살필 때 머리 위 말풍선).
export const GUILD_SPOT_LINES = Object.freeze({
  bar:Object.freeze(['차 향기가 회관 안까지 퍼지네.','사모바르 물이 딱 좋게 끓었어.','출정 전에 따뜻한 차 한 잔 어때?']),
  sofa:Object.freeze(['돌바닥 위라도 이 양탄자는 폭신하네.','잠깐 숨 돌리고 다음 층 지도를 보자.','소파 자리가 제일 명당이야.']),
  globe:Object.freeze(['바다 건너 대륙 항로까지 다 그려져 있군.','다음 해외 원정은 어느 항구로 갈까?']),
  lockers:Object.freeze(['사물함에 여분 망토를 걸어 뒀어.','맞춰 입은 제복이 생각보다 잘 어울리네.']),
  banner:Object.freeze(['종루 휘장을 보면 돌아왔다는 실감이 나.','액자 속 표정이 다들 든든해 보이네.']),
  pinboard:Object.freeze(['붉은 핀이 꽂힌 층부터 먼저 살펴보자.','귀환 예정 시각을 놓친 사람은 없나…']),
  dailyboard:Object.freeze(['오늘 동네 공고는 꽤 쏠쏠한걸.','가는 길에 처리할 수 있는 의뢰가 있네.']),
  maptable:Object.freeze(['이 지름길로 돌아가면 시간을 아낄 수 있어.','보급 지점과 퇴로부터 짚어 두자.']),
  scales:Object.freeze(['이번 주 길드 수매가가 상점의 세 배야.','저울 눈금이 정확하게 맞군.']),
  dummies:Object.freeze(['호흡을 가다듬고, 한 합에 끝낸다!','무게중심이 흔들리지 않게 다시!','새로 손본 무기 밸런스가 아주 좋아.']),
  arena:Object.freeze(['실전처럼 간다, 빈틈 보이지 마!','발밑 모래 디딤부터 단단히 잡아야지.']),
  chalkboard:Object.freeze(['전열과 후열 교대 타이밍을 맞춰 보자.','이 연계라면 보스 층에서도 통하겠어.']),
  counter:Object.freeze(['공략 수당과 귀환 도장을 빠짐없이 맞춰 둔다.','행선지를 적어 두면 위기 때 큰 도움이 되지.']),
  pressdesk:Object.freeze(['이번 호 잉크가 아주 선명하게 찍혔어.','마감 전에 원고 제목을 한 번 더 다듬자.']),
  newsstand:Object.freeze(['새로 나온 길드 회보에 아는 이름이 실렸네!','내기판 배당률이 또 바뀌었잖아?']),
});

// ---------------------------------------------------------------- 저장 검증 (field.guild.hall)
const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const HALL_KEYS = Object.freeze(['props','activeProps','invitedToday','seenBanters','theme','frames']);
const BANTER_ID_SET = new Set([
  ...GUILD_CLUB_DRESSCODES.map(c => c.id),
  ...LOUNGE_PAIR_BANTERS.map(p => p.id),
]);
const BACKDROP_ID_SET = new Set(SNAPSHOT_BACKDROPS.map(b => b.id));
const ANIM_IDS = new Set(['idle','walk','act']);

function validFrameActor(actor) {
  if (!plain(actor)) return false;
  if (typeof actor.who !== 'string' || (actor.who !== '' && !Object.hasOwn(WARDROBE_NPC_HEADS, actor.who))) return false;
  if (!Number.isFinite(actor.x) || actor.x < 0 || actor.x > 552) return false;
  if (!Number.isFinite(actor.y) || actor.y < 0 || actor.y > 336) return false;
  if (!Number.isInteger(actor.dir) || actor.dir < 0 || actor.dir > 7) return false;
  if (!ANIM_IDS.has(actor.anim)) return false;
  if (!Number.isInteger(actor.frame) || actor.frame < 0 || actor.frame > 3) return false;
  if (actor.look !== undefined && actor.look !== null && !validMannequinLook(actor.look)) return false;
  return true;
}

function validFrame(frame) {
  if (frame === null) return true;
  if (!plain(frame)) return false;
  if (typeof frame.title !== 'string' || !frame.title.trim() || [...frame.title].length > GUILD_FRAME_TITLE_MAX) return false;
  if (!BACKDROP_ID_SET.has(frame.backdrop)) return false;
  if (!Array.isArray(frame.actors) || frame.actors.length < 1 || frame.actors.length > GUILD_FRAME_ACTORS_MAX) return false;
  return frame.actors.every(validFrameActor);
}

export function validGuildHall(hall) {
  if (hall === undefined) return true;
  if (!plain(hall) || !Object.keys(hall).every(k => HALL_KEYS.includes(k))) return false;
  if (hall.props !== undefined) {
    if (!Array.isArray(hall.props) || new Set(hall.props).size !== hall.props.length || !hall.props.every(id => guildPropById.has(id))) return false;
  }
  if (hall.activeProps !== undefined) {
    if (!Array.isArray(hall.activeProps) || new Set(hall.activeProps).size !== hall.activeProps.length || !hall.activeProps.every(id => guildPropById.has(id))) return false;
  }
  if (hall.invitedToday !== undefined && hall.invitedToday !== null) {
    const inv = hall.invitedToday;
    if (!plain(inv) || !Number.isSafeInteger(inv.day) || inv.day < 0 || !Array.isArray(inv.names) || inv.names.length > 4) return false;
    if (new Set(inv.names).size !== inv.names.length || !inv.names.every(n => Object.hasOwn(WARDROBE_NPC_HEADS, n))) return false;
  }
  if (hall.seenBanters !== undefined) {
    if (!Array.isArray(hall.seenBanters) || new Set(hall.seenBanters).size !== hall.seenBanters.length || !hall.seenBanters.every(id => BANTER_ID_SET.has(id))) return false;
  }
  if (hall.theme !== undefined && hall.theme !== 'day' && hall.theme !== 'lantern-night') return false;
  if (hall.frames !== undefined) {
    if (!Array.isArray(hall.frames) || hall.frames.length > 3 || !hall.frames.every(validFrame)) return false;
  }
  return true;
}

export function hasGuildPigeonPerch(state) {
  const hall = state?.field?.guild?.hall;
  return Boolean(plain(hall) && Array.isArray(hall.activeProps) && hall.activeProps.includes('pigeon-perch')
    && Array.isArray(hall.props) && hall.props.includes('pigeon-perch'));
}
