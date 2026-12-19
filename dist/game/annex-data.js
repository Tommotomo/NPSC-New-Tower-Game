// 안채 「내 방 / 우리 방(별채)」 — 데이터 · 4테마 · 6슬롯 · 소품 · 아늑함 등급 · 기념일 · 상태 검증.
import {kitchenDishByItem,kitchenQualityOf} from './kitchen-data.js';
import {validDiaryTime} from './annex-time.js';

export const ROMANTIC_STAGES = Object.freeze(['연인', '약혼자', '부부']);
export const ROMANTIC_STAGE_SET = new Set(ROMANTIC_STAGES);
export const ROMANTIC_STAGE_RANK = Object.freeze({연인:1, 약혼자:2, 부부:3});
export const ANNEX_MEMORY_LIMIT = 40;
export const ANNEX_MEMO_MAX_LEN = 120;
export const ANNEX_REPLY_MAX_LEN = 200;
export const ANNEX_STAMP_PLACES = Object.freeze([
  'tower0','bellgate','redforge','sailport','floodgarden','orchardfold','fourways','charwood','glimmercove',
  'sunveil','sumbi','scalemere','glowmarsh','windmane','cloudanchor','snowcrest','feverbloom','promisehold',
]);
// 지급 수치는 게임의 선물 목록에서만 가져온다. 일기에는 당시의 표시 문구만 저장한다.
export const ANNEX_NOTE_GIFTS = Object.freeze([
  {coins:4, label:'동화 4닢 · 아침 장보기 잔돈'},
  {coins:5, label:'동화 5닢 · 정비 꾸러미'},
  {hpPct:10, mpPct:10, label:'따뜻한 꽃차 (HP·MP +10%)'},
  {coins:6, label:'동화 6닢 · 비상금 주머니'},
  {hpPct:15, label:'수제 주먹밥 (HP +15%)'},
].map(Object.freeze));
export const ANNEX_TIME_MODES = Object.freeze(['morning', 'sunset', 'night-rain']);
export const ANNEX_MILESTONES = Object.freeze([7, 30, 50, 100, 200, 365]);
export const ANNEX_MILESTONE_SET = new Set(ANNEX_MILESTONES);

export const ANNEX_MILESTONE_META = Object.freeze({
  7:   {day:7,   title:'첫 일주일',    seal:'칠일',  rewardName:'들꽃 기념 다발',       bonus:'신뢰 +3 · HP/MP +20%'},
  30:  {day:30,  title:'첫 달 기념',   seal:'한달',  rewardName:'기념일 촛대 장식',     bonus:'신뢰 +3 · HP/MP +20%'},
  50:  {day:50,  title:'오십일 기념',  seal:'오십',  rewardName:'추억의 등불 장식',     bonus:'신뢰 +3 · HP/MP +25%'},
  100: {day:100, title:'백일 기념',    seal:'백일',  rewardName:'백일 쌍반지 증표함',   bonus:'신뢰 +4 · HP/MP +30%'},
  200: {day:200, title:'이백일 기념',  seal:'이백',  rewardName:'오래된 항해 앨범',     bonus:'신뢰 +4 · HP/MP +30%'},
  365: {day:365, title:'일주년 기념',  seal:'일년',  rewardName:'사계절의 방 인장',     bonus:'신뢰 +5 · HP/MP +40%'},
});

// 첫해의 기존 인장은 유지하고 이후에는 매 100일과 매 주년을 함께 센다.
const YEAR_DAYS=365;
const HUNDRED_DAYS=100;
export function isAnnexMilestone(day) {
  return ANNEX_MILESTONE_SET.has(day) || (Number.isSafeInteger(day) && day>YEAR_DAYS &&
    (day%HUNDRED_DAYS===0 || day%YEAR_DAYS===0));
}

// 현재 연도의 남은 일정까지. 주년과 100일 단위가 겹치면 주년 한 건만 표시한다.
export function* annexMilestoneDays(dday) {
  yield* ANNEX_MILESTONES;
  for (let start=YEAR_DAYS; start<=dday; start+=YEAR_DAYS) {
    const end=start+YEAR_DAYS;
    for (let day=start+HUNDRED_DAYS-start%HUNDRED_DAYS; day<end; day+=HUNDRED_DAYS) yield day;
    yield end;
  }
}

export function annexMilestoneMeta(day, romantic=true) {
  if (!isAnnexMilestone(day)) return null;
  const year=Math.ceil(day/YEAR_DAYS);
  if (ANNEX_MILESTONE_META[day]) return {...ANNEX_MILESTONE_META[day],year};
  const seal=day%YEAR_DAYS===0 ? year+'주년' : day+'일';
  return {day,year,seal,title:seal+' 기념',rewardName:seal+'의 기록',
    bonus:(romantic ? '신뢰 +3 · ' : '')+'HP/MP +25%'};
}

// 방 분위기 테마 4종 (고양이 방 벽지/포인트 방식)
export const ANNEX_THEMES = Object.freeze([
  {id:'wood',   name:'따뜻한 원목',  tag:'기본',   cozy:2, swatch1:'#5A4031', swatch2:'#9B4249', filter:'none',                                     note:'포근한 원목 마루와 벽난로 온기'},
  {id:'hanok',  name:'비늘못 기와',  tag:'동방풍', cozy:2, swatch1:'#4D5148', swatch2:'#3E5E63', filter:'sepia(0.14) hue-rotate(36deg) saturate(0.88)', note:'차분한 찻잎과 기와 처마의 고요함'},
  {id:'harbor', name:'돛나루 푸른 창', tag:'항구풍', cozy:2, swatch1:'#3F4F5E', swatch2:'#476E82', filter:'hue-rotate(175deg) saturate(0.72) brightness(1.02)', note:'바닷바람이 스며드는 서늘한 푸른 빛'},
  {id:'warm',   name:'노을빛 다락',  tag:'아늑함', cozy:2, swatch1:'#664348', swatch2:'#B56A4A', filter:'sepia(0.22) saturate(1.16) brightness(0.98)', note:'늦은 오후 호박빛이 감도는 다락방'},
]);
export const ANNEX_THEME_IDS = Object.freeze(ANNEX_THEMES.map(t=>t.id));
export const ANNEX_THEME_BY_ID = new Map(ANNEX_THEMES.map(t=>[t.id,t]));

// 아늑함 등급 (고양이 방 포근함 체계와 통일)
export const ANNEX_COZY_MAX = 12;
export const ANNEX_COZY_TIERS = Object.freeze([
  {lv:1, min:0,  key:'cozy',   label:'아늑한 방',      restPct:10, perk:'안채 휴식 회복 +10%'},
  {lv:2, min:6,  key:'warm',   label:'따뜻한 보금자리', restPct:15, perk:'안채 휴식 회복 +15% · 출발 준비 버프 강화'},
  {lv:3, min:10, key:'haven',  label:'온전한 보금자리', restPct:25, perk:'안채 휴식 회복 +25% · 식탁/출발 보너스 극대화'},
]);

export function annexCozyTier(score = 0) {
  const n=Number(score) || 0;
  return [...ANNEX_COZY_TIERS].reverse().find(t=>n >= t.min) || ANNEX_COZY_TIERS[0];
}

// 552×336 라이브 룸 위의 심플 6슬롯 (고양이 방 방식)
// minRank: 연인/약혼자/부부 단계 해금, minDay: 솔로/동거인도 D+N 도달 시 자동 해금!
export const ANNEX_SLOTS = Object.freeze([
  {id:'table',  label:'식탁 · 찻상', short:'탁자',   minRank:1, minDay:1,  x:137, y:206, shadow:false, hint:'탁자 소품 또는 주방 요리를 올려 함께 나눈다'},
  {id:'window', label:'창틀 화분',   short:'창틀',   minRank:1, minDay:1,  x:69,  y:72,  shadow:true,  hint:'창틀 위 자리'},
  {id:'shelf',  label:'추억 선반',   short:'선반',   minRank:1, minDay:1,  x:275, y:47,  shadow:true,  hint:'벽 선반 위 추억 소품 자리'},
  {id:'audio',  label:'축음기 · 등불', short:'축음기', minRank:1, minDay:1,  x:352, y:230, shadow:true,  hint:'축음기를 놓으면 클릭해 안채 BGM을 바꿀 수 있다'},
  {id:'wall',   label:'벽면 액자',   short:'벽면',   minRank:2, minDay:14, x:398, y:62,  shadow:false, hint:'약혼자 단계 또는 입주 D+14 해금'},
  {id:'rug',    label:'러그 · 방석', short:'러그',   minRank:3, minDay:30, x:421, y:284, shadow:true,  hint:'부부 단계 또는 입주 D+30 해금'},
]);
export const ANNEX_SLOT_IDS = Object.freeze(ANNEX_SLOTS.map(s=>s.id));
export const ANNEX_SLOT_SET = new Set(ANNEX_SLOT_IDS);
export const ANNEX_SLOT_BY_ID = new Map(ANNEX_SLOTS.map(s=>[s.id,s]));

// 12종 픽셀 소품(dist/assets/yard/annex-decor/, 24×24px) + cozy 점수
export const ANNEX_PROPS = Object.freeze([
  {id:'porcelain-pair',       name:'백자 찻잔 한 쌍',      file:'porcelain-pair.png',       slots:['table'],          cozy:2, unlock:'base',     unlockLabel:'기본 소품',         note:'나란히 앉아 차를 나누려고 맞춘 찻잔'},
  {id:'candle-stand',         name:'황동 2구 촛대',        file:'candle-stand.png',         slots:['table','audio'],  cozy:2, unlock:'base',     unlockLabel:'기본 소품',         note:'저녁이면 따스한 불빛을 드리우는 촛대'},
  {id:'glow-vase',            name:'수몰정원 야광 꽃병',   file:'glow-vase.png',            slots:['window'],         cozy:2, unlock:'base',     unlockLabel:'기본 소품',         note:'밤에도 은은하게 빛이 감도는 유리 꽃병'},
  {id:'wildflower-vase',      name:'계절 들꽃 물병',       file:'wildflower-vase.png',      slots:['window'],         cozy:1, unlock:'base',     unlockLabel:'기본 소품',         note:'텃밭 이슬을 머금은 소박한 들꽃 물병'},
  {id:'pocket-watch',         name:'황동 회중시계',        file:'pocket-watch.png',         slots:['shelf'],          cozy:1, unlock:'base',     unlockLabel:'기본 소품',         note:'만나기로 한 시각을 맞춰 두는 회중시계'},
  {id:'journal-stack',        name:'함께 쓴 일지 묶음',    file:'journal-stack.png',        slots:['shelf','rug'],    cozy:2, unlock:'base',     unlockLabel:'기본 소품',         note:'여정 중간중간 적어 둔 방의 기록'},
  {id:'keepsake-box',         name:'나무 증표함',          file:'keepsake-box.png',         slots:['shelf','rug'],    cozy:2, unlock:'token',    unlockLabel:'관계 증표 또는 D+30', note:'주고받은 반지와 편지를 간직하는 상자'},
  {id:'bell-horn-mini',       name:'청동 종뿔 축음기',     file:'bell-horn-mini.png',       slots:['audio','shelf'],  cozy:2, unlock:'base',     unlockLabel:'기본 소품',         note:'태엽을 감아 안채 BGM을 바꿔 듣는 축음기'},
  {id:'vow-frame',            name:'붉은 매듭 추억 액자',  file:'vow-frame.png',            slots:['wall'],           cozy:2, unlock:'base',     unlockLabel:'벽면 기본 소품',    note:'소중한 약속을 새겨 둔 리본 액자'},
  {id:'sailport-frame',       name:'돛나루 노을 액자',     file:'sailport-frame.png',       slots:['wall'],           cozy:2, unlock:'sailport', unlockLabel:'돛나루 방문 시 해금', note:'함께 바라본 바다 너머 노을빛 풍경'},
  {id:'pressed-flower-frame', name:'제철 압화 액자',       file:'pressed-flower-frame.png', slots:['wall','window'],  cozy:2, unlock:'garden',   unlockLabel:'텃밭 재배 시 해금', note:'뒤뜰에서 키운 꽃과 잎을 눌러 말린 액자'},
  {id:'yarn-basket',          name:'포근한 털실 바구니',   file:'yarn-basket.png',          slots:['rug'],            cozy:2, unlock:'base',     unlockLabel:'러그 기본 소품',    note:'벽난로 옆에서 뜨개질할 털실 바구니'},
]);
export const ANNEX_PROP_BY_ID = new Map(ANNEX_PROPS.map(p=>[p.id,p]));

// 오늘의 일상 루틴 (호환성 유지 + 솔로/동거인/연인 자연 문구)
export const ANNEX_ROUTINES = Object.freeze([
  {
    id:'tea',
    icon:'☕',
    label:'차 마시며 쉬기',
    eff:'체력·마나 회복 · 신뢰 +2',
    desc:'창가 탁자에서 따뜻한 차를 나누며 숨을 고른다.',
    memoryLine:(partner)=>partner
      ? `방 창가에서 ${partner}과(와) 따뜻한 차를 나누며 숨을 골랐다.`
      : '방 창가에서 따뜻한 차를 마시며 조용히 숨을 골랐다.',
  },
  {
    id:'gear',
    icon:'🕯️',
    label:'함께 출발 준비',
    eff:'오늘의 집중 +1 · 신뢰 +2',
    desc:'등불 아래 장비와 배낭을 점검하며 다음 여정을 준비한다.',
    memoryLine:(partner)=>partner
      ? `등불 아래 ${partner}과(와) 나란히 앉아 장비를 손질하며 출발을 준비했다.`
      : '등불 아래 조용히 장비와 배낭을 손질하며 다음 여정을 준비했다.',
  },
  {
    id:'meal',
    icon:'🍽️',
    label:'오늘의 식탁 나누기',
    eff:'주방 요리 공유 · 체력 회복 · 신뢰 +2',
    desc:'탁자에 올려 둔 요리나 따뜻한 저녁상을 나눠 먹는다.',
    memoryLine:(partner,dish)=>partner
      ? `탁자에서 ${partner}과(와) ${dish ? dish+'을(를)' : '따뜻한 저녁상을'} 마주 앉아 나눠 먹었다.`
      : `탁자에 ${dish ? dish+'을(를)' : '따뜻한 저녁상을'} 차려 놓고 느긋하게 식사했다.`,
  },
  {
    id:'heal',
    icon:'🩹',
    label:'상처 돌보며 휴식',
    eff:'체력·마나 집중 회복 · 신뢰 +2',
    desc:'지친 몸과 상처를 돌보며 방에서 깊게 숨을 고른다.',
    memoryLine:(partner)=>partner
      ? `${partner}의 손길 속에 상처를 돌보며 방에서 한숨 돌렸다.`
      : '방 벽난로 앞에서 상처를 손질하며 깊게 숨을 골랐다.',
  },
  {
    id:'toast',
    icon:'🥂',
    label:'기념일 축배 들기',
    eff:'기념 건배 · 회복 + 집중 · 신뢰 +2',
    desc:'함께 쌓은 시간을 기념하며 두 잔을 맞부딪친다.',
    memoryLine:(partner,extra)=>partner
      ? `${partner}과(와) ${extra ? extra+'을 ' : ''}기념하며 잔을 부딪쳤다.`
      : `${extra ? extra+'을 ' : '오늘을 '}기념하며 잔을 들었다.`,
  },
  {
    id:'hearth',
    icon:'🔥',
    label:'벽난로 불 쬐기',
    eff:'온기 회복 보너스 · 신뢰 +2',
    desc:'비바람과 추위를 피해 벽난로 앞에서 몸을 녹인다.',
    memoryLine:(partner)=>partner
      ? `${partner}과(와) 벽난로 불을 쬐며 창밖 날씨를 바라보았다.`
      : '타닥거리는 벽난로 불을 쬐며 조용히 몸을 녹였다.',
  },
  {
    id:'sunset',
    icon:'🌇',
    label:'창가 노을 감상',
    eff:'마나 회복 보너스 · 신뢰 +2',
    desc:'붉게 물드는 창가에 기대어 하루를 돌아본다.',
    memoryLine:(partner)=>partner
      ? `${partner}과(와) 창가에 기대어 붉게 물드는 노을을 바라보았다.`
      : '창가에 기대어 붉게 저무는 노을빛을 바라보았다.',
  },
  {
    id:'petplay',
    icon:'🐾',
    label:'멍냥이와 나른한 시간',
    eff:'체력·마나 회복 · 신뢰 +2',
    desc:'방에서 함께 지내는 반려동물을 쓰다듬는다.',
    memoryLine:(partner,petName)=>partner
      ? `${partner}과(와) ${petName || '반려동물'}을(를) 쓰다듬으며 한가로이 쉬었다.`
      : `${petName || '반려동물'}을(를) 쓰다듬으며 나른한 시간을 보냈다.`,
  },
]);
export const ANNEX_ROUTINE_BY_ID = new Map(ANNEX_ROUTINES.map(r=>[r.id,r]));

// 인물별 기본 한마디 대사 (정본 말투 기반)
export const ANNEX_PRIVATE_GREETINGS = Object.freeze({
  차무연:{
    동거인:'왔어? 문이 세 번 울리길래 셋 오는 줄 알았지. 짐이 둘이네?',
    연인:'오늘 마지막 배에 누가 제일 먼저 탔게? 나. 여기 빨리 오려고.',
    약혼자:'창가에 의자 두 개면 되겠지? 그치? 내 말이 맞다니까.',
    부부:'창문은 내가 열게. 넌 자리 좀 골라 봐. 오늘은 내가 네 옆에 앉게.',
  },
  사현서:{
    동거인:'문 닫아. 바람 들어와. 짐은 통로에서 치우고.',
    연인:'차 식어. 바쁘다고 한 모금도 못 마실 정도야? 앉아.',
    약혼자:'내일 출발은 일곱 시 십오 분. 네가 말한 십 분, 이미 넣어 뒀어.',
    부부:'또 손이 그 모양이야. 불 지펴 뒀으니까 이리 와.',
  },
  사현우:{
    동거인:'오셨어요⋯? 여기, 창가 쪽이 덜 더워요.',
    연인:'오늘은⋯ 저도 옆에 좀 있어도 돼요?',
    약혼자:'설계도 옆에 그린 건 쩌미예요⋯. 귀가 좀 컸죠.',
    부부:'밖에 비 와요. 오늘은⋯ 창문 조금만 열고 같이 들을까요?',
  },
  원새벽:{
    동거인:'야, 주머니 봐 봐. 뭐 없어? 아, 반대쪽이네.',
    연인:'오는 길에 국밥집에 딱 한 번 들렀거든? 두 그릇 먹긴 했지.',
    약혼자:'야, 우리 집 오는 골목은 좀 늘려 달라 그럴까? 너랑 걸으면 너무 짧아.',
    부부:'셋 센다. 하나, 둘. 야, 너도 들어와. 둘이 있어야 집이지.',
  },
  단우주:{
    동거인:'가방은 왼쪽에 놔. 오른쪽은 내가 써.',
    연인:'지금은 말 못 해. 이 줄 끝나면 십 분 비어.',
    약혼자:'네가 올 시간은 비워 뒀어. 오늘은 같이 먹으려고.',
    부부:'오늘은 나도 같이 잘게. 깨우는 건 내가 부탁할 때만 해.',
  },
  채이레:{
    동거인:'들어와. 젖은 외투는 문 옆에 걸도록.',
    연인:'손부터 보여 줘. 잉크인가, 피인가.',
    약혼자:'오전 의뢰는 뒤로 미뤘어. 아침 정도는 같이 먹을 수 있겠지.',
    부부:'장부는 덮었어. 이 시간에 또 의뢰를 받으러 갈 생각은 없으니 앉아.',
  },
  해원결:{
    동거인:'오셨어요. 잠깐 앉아서 숨부터 고르시겠어요?',
    연인:'오늘은 어느 쪽에 앉을까요? 창가를 원하시면 제가 이쪽으로 올게요.',
    약혼자:'기다리는 동안 의자를 두 개 가져왔어요. 같이 좀 쉬어 갈까요?',
    부부:'오늘은 제가 먼저 부탁드려도 될까요? 차 한 잔만 같이 마시고 싶어요.',
  },
  천태율:{
    동거인:'아이고, 내가 일어났더니 의자가 먼저 한숨을 쉬네. 너는 오늘 좀 쉬었나?',
    연인:'나? 뭐 어때, 멀쩡하지. 근데 너 아까부터 와 한쪽 어깨만 올리는데?',
    약혼자:'퍼즐 한 조각 남았다. 아, 내가 못 맞춘 게 아니고 같이 하려고 뒀지. 안 믿기나?',
    부부:'왔나? 오늘은 내 저녁 챙긴다고 둘러대지 말고 네 그릇도 하나 꺼내라.',
  },
  권파도:{
    동거인:'뭐 하노. 짐 내려놔라. 문부터 닫자.',
    연인:'밥 뭇나? 안 뭇으면 이리 온나.',
    약혼자:'숟가락 하나 더 내라. 니 혼자 묵을 끼가.',
    부부:'왔나. 오늘은 니 옆에서 내도 좀 쉬자.',
  },
  주연호:{
    동거인:'오셨습니까. 옷은 여기에 걸어 두시면 됩니다.',
    연인:'문이 열려서 보니 벌써 와 계셨습니다. 제가 복도 쪽만 보고 있었습니다.',
    약혼자:'차를 두 잔 내렸습니다. 한 잔은 제 앞에 놓아 주시겠습니까?',
    부부:'오늘은 늦으실 줄 알았습니다. 잔을 도로 넣으려던 참이었습니다.',
  },
  모세:{
    동거인:'잠깐 앉아 있어도 될까. 오래 있지는 않을게.',
    연인:'네가 오면 물어보려고 했어. 오늘 저녁은 나랑 먹어 줄래.',
    약혼자:'네 자리도 비워 뒀어. 지금은 내 옆이 편하면 좋겠는데, 어때.',
    부부:'오늘은 네가 날 좀 기다려 주면 좋겠어. 이 잔만 비우고 같이 가자.',
  },
});

export const ANNEX_QUOTES = Object.freeze({
  ...Object.fromEntries(Object.entries(ANNEX_PRIVATE_GREETINGS).map(([name,stages])=>[
    name, Object.fromEntries(Object.entries(stages).map(([stage,line])=>[stage, '“'+line+'”'])),
  ])),
  편도아:{
    연인:'“조용해서 좋네요… 차 향기가 방 안에 은은하게 남아 있어요.”',
    약혼자:'“커튼 끝자락을 새로 기웠어요. 볕이 예쁘게 들죠?”',
    부부:'“당신이 돌아오는 발소리만 들어도 마음이 놓여요. 어서 앉으세요.”',
    동거인:'“방이 고요해서 참 좋네요. 따뜻한 차 한 잔 같이 하실래요?”',
  },
  위새봄:{
    연인:'“1. 오늘 일정은 끝났습니다. 2. 이제 편히 쉬실 차례예요.”',
    약혼자:'“서류는 다 덮어 뒀어요. 지금부터는 우리 둘만의 시간입니다.”',
    부부:'“오늘도 고생 많으셨어요. 따뜻한 차 한 잔부터 드시죠.”',
    동거인:'“귀가 확인했습니다. 오늘은 무리하지 말고 방에서 쉬세요.”',
  },
  연혜성:{
    연인:'“향이 꽤 곱게 우러났어요. 식기 전에 한 모금 드셔 보시겠어요?”',
    약혼자:'“당신과 나란히 앉아 있는 이 시간이 하루 중 제일 고요합니다.”',
    부부:'“오늘 밤은 벽난로가 유난히 따뜻하네요. 곁에 좀 더 앉아 계세요.”',
    동거인:'“차가 알맞게 우러났습니다. 편히 앉아 쉬세요.”',
  },
});

export function annexQuoteFor(name, stage) {
  const custom=ANNEX_QUOTES[name];
  if (custom) return custom[stage] || custom.동거인 || custom.연인;
  if (stage==='부부') return '“돌아왔어? 벽난로에 불을 지펴 뒀으니 편히 앉아 쉬자.”';
  if (stage==='약혼자') return '“기다리고 있었어. 차 식기 전에 나란히 앉아 이야기하자.”';
  if (stage==='동거인') return '“잘 다녀왔어? 짐 내려놓고 잠깐 차 한 잔 마시자.”';
  return '“잘 왔어. 오늘은 여기서 천천히 숨 좀 돌리고 가자.”';
}

// 탁자에는 픽셀 소품 외에 주방 요리/다과 아이템도 올려둘 수 있다.
export function isAnnexTableItem(id) {
  if (!id || typeof id!=='string') return false;
  if (ANNEX_PROP_BY_ID.has(id)) return true;
  if (kitchenDishByItem.has(id)) return true;
  return ['item.gift.black-tea','item.gift.caramel-box','item.gift.honey-cake','item.gift.meat-pie','item.gift.gourmet-hamper'].includes(id);
}

export function annexTableItemName(id) {
  if (!id) return '';
  if (ANNEX_PROP_BY_ID.has(id)) return ANNEX_PROP_BY_ID.get(id).name;
  const dish=kitchenDishByItem.get(id);
  if (dish) {
    const q=kitchenQualityOf(id);
    return dish.name+(q>1 ? ' '+'★'.repeat(q) : '');
  }
  const map={
    'item.gift.black-tea':'수제 홍차 틴케이스',
    'item.gift.caramel-box':'수제 캐러멜 과자 상자',
    'item.gift.honey-cake':'황금 벌꿀 케이크 상자',
    'item.gift.meat-pie':'따뜻한 화덕 고기파이',
    'item.gift.gourmet-hamper':'항구 특선 미식 바구니',
  };
  return map[id] || id;
}

// ------------------------------------------------------------------ 저장 상태 · 검증 (순수 함수)

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;

export function initialAnnex() {
  return {
    v:1,
    timeOverride:null,
    theme:'wood',
    slots:{
      table:'porcelain-pair',
      window:'glow-vase',
      shelf:'pocket-watch',
      audio:'bell-horn-mini',
      wall:'vow-frame',
      rug:'yarn-basket',
    },
    lastRoutineDay:-1,
    lastRoutineId:null,
    lastNoteDay:-1,
    lastMealDay:-1,
    vowCelebratedDay:-1,
    claimedMilestones:[],
    focusBuffDay:-1,
    routineCount:0,
    memories:[],
    diary:[],
    aiVoice:null,
  };
}

export function restoreAnnex(yard) {
  if (!plain(yard)) return;
  if (!Object.hasOwn(yard,'annex') || !plain(yard.annex)) yard.annex=initialAnnex();
  const a=yard.annex;
  if (!plain(a.slots)) a.slots=initialAnnex().slots;
  if (Object.hasOwn(a.slots,'crate')) {
    if (!Object.hasOwn(a.slots,'window')) a.slots.window=a.slots.crate;
    delete a.slots.crate;
  }
  if (Object.hasOwn(a.slots,'bedside')) {
    if (!Object.hasOwn(a.slots,'rug')) a.slots.rug=a.slots.bedside;
    delete a.slots.bedside;
  }
  const defaults=initialAnnex().slots;
  for (const id of ANNEX_SLOT_IDS) {
    if (!Object.hasOwn(a.slots,id)) a.slots[id]=defaults[id];
  }
  if (a.timeOverride!==null && !ANNEX_TIME_MODES.includes(a.timeOverride)) a.timeOverride=null;
  if (!ANNEX_THEME_IDS.includes(a.theme)) a.theme='wood';
  if (!Number.isSafeInteger(a.lastRoutineDay)) a.lastRoutineDay=-1;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId) && a.lastRoutineId!=='scene' && a.lastRoutineId!=='hearth') a.lastRoutineId=null;
  if (!Number.isSafeInteger(a.lastNoteDay)) a.lastNoteDay=-1;
  if (!Number.isSafeInteger(a.lastMealDay)) a.lastMealDay=-1;
  if (!Number.isSafeInteger(a.vowCelebratedDay)) a.vowCelebratedDay=-1;
  if (!Array.isArray(a.claimedMilestones)) a.claimedMilestones=[];
  else a.claimedMilestones=[...new Set(a.claimedMilestones.filter(isAnnexMilestone))].sort((x,y)=>x-y);
  if (!Number.isSafeInteger(a.focusBuffDay)) a.focusBuffDay=-1;
  if (!whole(a.routineCount)) a.routineCount=0;
  if (!Array.isArray(a.memories)) a.memories=[];
  if (!Object.hasOwn(a,'diary')) a.diary=[];
  if (a.aiVoice!==null && !validAiVoice(a.aiVoice)) a.aiVoice=null;
}

function validAiVoice(v) {
  if (!plain(v)) return false;
  if (!whole(v.day)) return false;
  if (typeof v.partner!=='string' || !v.partner.trim() || v.partner.length>40) return false;
  if (typeof v.quote!=='string' || !v.quote.trim() || v.quote.length>320) return false;
  if (!Array.isArray(v.lines) || v.lines.length<1 || v.lines.length>8) return false;
  if (!v.lines.every(l=>typeof l==='string' && l.trim().length>0 && l.length<=320)) return false;
  if (v.noteText!==undefined && v.noteText!==null && (typeof v.noteText!=='string' || v.noteText.length>320)) return false;
  if (v.gist!==undefined && v.gist!==null && (typeof v.gist!=='string' || v.gist.length>120)) return false;
  if (v.model!==undefined && v.model!==null && (typeof v.model!=='string' || v.model.length>160)) return false;
  if (v.createdAt!==undefined && (typeof v.createdAt!=='string' || v.createdAt.length>64)) return false;
  return true;
}

function validDiary(entries) {
  if (!Array.isArray(entries)) return false;
  const keys=new Set();
  for (const e of entries) {
    if (!plain(e) || !whole(e.day) || !whole(e.dday) ||
        (e.placeId!==undefined && !ANNEX_STAMP_PLACES.includes(e.placeId)) ||
        typeof e.partner!=='string' || !e.partner.trim() || e.partner.length>40 ||
        (e.writtenAt===undefined ? !['아침','노을','밤비'].includes(e.time) : !validDiaryTime(e)) ||
        (e.autoId!==undefined && (!e.writtenAt || typeof e.autoId!=='string' || !/^[a-f0-9-]{36}$/iu.test(e.autoId))) ||
        typeof e.title!=='string' || !e.title.trim() || e.title.length>80 ||
        typeof e.text!=='string' || !e.text.trim() || e.text.length>320 ||
        !ANNEX_NOTE_GIFTS.some(g=>g.label===e.giftLabel) ||
        typeof e.claimed!=='boolean' || typeof e.fromAi!=='boolean' ||
        typeof e.reply!=='string' || e.reply.length>ANNEX_REPLY_MAX_LEN) return false;
    const key=e.day+':'+e.partner;
    if (keys.has(key)) return false;
    keys.add(key);
  }
  return true;
}

function validMemory(m) {
  if (!plain(m)) return false;
  return typeof m.id==='string' && m.id.length>0 && m.id.length<=80 &&
    Number.isSafeInteger(m.day) && m.day>=0 &&
    typeof m.partner==='string' && m.partner.length<=40 &&
    ['tea','gear','meal','heal','toast','hearth','sunset','petplay','scene','memo','anniv','note'].includes(m.kind) &&
    typeof m.text==='string' && m.text.length>0 && m.text.length<=240;
}

export function validAnnex(a) {
  if (a===undefined) return true;
  if (!plain(a) || a.v!==1) return false;
  // 옛 「거처 동반자」 칸. 불러올 때 뒤뜰 동거인으로 옮기고 지운다(migrateHousemate).
  if (a.partner!==undefined && a.partner!==null && (typeof a.partner!=='string' || !a.partner.trim() || a.partner.length>40)) return false;
  if (a.timeOverride!==undefined && a.timeOverride!==null && !ANNEX_TIME_MODES.includes(a.timeOverride)) return false;
  if (a.theme!==undefined && !ANNEX_THEME_IDS.includes(a.theme)) return false;
  if (!plain(a.slots)) return false;
  for (const [k,v] of Object.entries(a.slots)) {
    if (!ANNEX_SLOT_SET.has(k) && k!=='crate' && k!=='bedside') return false;
    if (v!==null && !ANNEX_PROP_BY_ID.has(v) && !isAnnexTableItem(v)) return false;
  }
  if (!Number.isSafeInteger(a.lastRoutineDay) || a.lastRoutineDay<-1) return false;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId) && a.lastRoutineId!=='hearth' && a.lastRoutineId!=='scene') return false;
  if (a.lastNoteDay!==undefined && (!Number.isSafeInteger(a.lastNoteDay) || a.lastNoteDay<-1)) return false;
  if (a.lastMealDay!==undefined && (!Number.isSafeInteger(a.lastMealDay) || a.lastMealDay<-1)) return false;
  if (a.vowCelebratedDay!==undefined && (!Number.isSafeInteger(a.vowCelebratedDay) || a.vowCelebratedDay<-1)) return false;
  if (a.claimedMilestones!==undefined && (!Array.isArray(a.claimedMilestones) || !a.claimedMilestones.every(isAnnexMilestone) ||
      new Set(a.claimedMilestones).size!==a.claimedMilestones.length)) return false;
  if (a.focusBuffDay!==undefined && (!Number.isSafeInteger(a.focusBuffDay) || a.focusBuffDay<-1)) return false;
  if (!whole(a.routineCount)) return false;
  if (!Array.isArray(a.memories) || a.memories.length>ANNEX_MEMORY_LIMIT || !a.memories.every(validMemory)) return false;
  if (a.diary!==undefined && !validDiary(a.diary)) return false;
  if (a.aiVoice!==undefined && a.aiVoice!==null && !validAiVoice(a.aiVoice)) return false;
  return true;
}
