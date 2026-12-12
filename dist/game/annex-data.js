// 안채 「별채」 — 연인 · 약혼자 · 부부 전용 공간 데이터 · 5슬롯 · 소품 · 일상 3택 · 상태 검증.
// 확정된 B안 시안(backyard-new-tabs-layout-b.html)의 모든 구성을 실제 게임 데이터에 맞춰 정의한다.
import {kitchenDishByItem,kitchenQualityOf} from './kitchen-data.js';

export const ROMANTIC_STAGES = Object.freeze(['연인', '약혼자', '부부']);
export const ROMANTIC_STAGE_SET = new Set(ROMANTIC_STAGES);
export const ROMANTIC_STAGE_RANK = Object.freeze({연인:1, 약혼자:2, 부부:3});
export const ANNEX_MEMORY_LIMIT = 30;
export const ANNEX_MEMO_MAX_LEN = 120;
export const ANNEX_TIME_MODES = Object.freeze(['morning', 'sunset', 'night-rain']);

// 별채 맵(552×336, 1× 원본 픽셀) 위의 5개 꾸미기 슬롯 (단계별 공간 진화 연동).
// 소품은 맵 위에서 1×(24×24px)로 배치한다.
export const ANNEX_SLOTS = Object.freeze([
  {id:'window', label:'창틀 소품',   short:'창틀', minRank:1, x:98,  y:294, shadow:true,  hint:'창가 나무 상자 위 자리 (연인 해금)'},
  {id:'wall',   label:'벽면 액자',   short:'벽면', minRank:2, x:332, y:68,  shadow:false, hint:'선반 옆 벽면 자리 (약혼자 해금)'},
  {id:'shelf',  label:'추억 선반',   short:'추억', minRank:1, x:284, y:146, shadow:true,  hint:'벽 선반 아래 추억 자리 (연인 해금)'},
  {id:'table',  label:'둘만의 탁자', short:'탁자', minRank:1, x:148, y:194, shadow:false, hint:'창가 둘만의 탁자 (연인 해금 · 주방 요리도 배치 가능)'},
  {id:'rug',    label:'러그 · 방석', short:'러그', minRank:3, x:412, y:272, shadow:true,  hint:'거실 러그 귀퉁이 (부부 해금)'},
]);
export const ANNEX_SLOT_IDS = Object.freeze(ANNEX_SLOTS.map(s=>s.id));
export const ANNEX_SLOT_SET = new Set(ANNEX_SLOT_IDS);
export const ANNEX_SLOT_BY_ID = new Map(ANNEX_SLOTS.map(s=>[s.id,s]));

// 12종 픽셀 소품(props-24, 1× = 24×24px). 각 슬롯에 어울리는 소품을 연결한다.
export const ANNEX_PROPS = Object.freeze([
  {id:'glow-vase',            name:'수몰정원 야광 꽃병',   file:'glow-vase.png',            slots:['window'],        unlock:'base',     unlockLabel:'기본 소품',         note:'밤에도 은은하게 빛이 감도는 유리 꽃병'},
  {id:'wildflower-vase',      name:'계절 들꽃 물병',       file:'wildflower-vase.png',      slots:['window'],        unlock:'base',     unlockLabel:'기본 소품',         note:'텃밭 이슬을 머금은 소박한 들꽃 물병'},
  {id:'vow-frame',            name:'붉은 매듭 약혼 액자',  file:'vow-frame.png',            slots:['wall'],          unlock:'base',     unlockLabel:'약혼 단계 기본',    note:'약속을 새겨 둔 붉은 리본 액자'},
  {id:'sailport-frame',       name:'돛나루 노을 액자',     file:'sailport-frame.png',       slots:['wall'],          unlock:'sailport', unlockLabel:'돛나루 방문 시 해금', note:'함께 바라본 바다 너머 노을빛 풍경'},
  {id:'pressed-flower-frame', name:'제철 압화 액자',       file:'pressed-flower-frame.png', slots:['wall','window'], unlock:'garden',   unlockLabel:'텃밭 재배 시 해금', note:'뒤뜰에서 키운 꽃과 잎을 눌러 말린 액자'},
  {id:'pocket-watch',         name:'황동 회중시계',        file:'pocket-watch.png',         slots:['shelf'],         unlock:'base',     unlockLabel:'기본 소품',         note:'만나기로 한 시각을 맞춰 두는 회중시계'},
  {id:'bell-horn-mini',       name:'청동 종뿔 축음기',     file:'bell-horn-mini.png',       slots:['shelf'],         unlock:'lab',      unlockLabel:'20층 돌파 시 해금', note:'태엽을 감으면 잔잔한 선율이 흐르는 축음기'},
  {id:'keepsake-box',         name:'나무 증표함',          file:'keepsake-box.png',         slots:['shelf','rug'],   unlock:'token',    unlockLabel:'관계 증표 보유 시', note:'주고받은 반지와 편지를 간직하는 상자'},
  {id:'journal-stack',        name:'함께 쓴 일지 묶음',    file:'journal-stack.png',        slots:['shelf','rug'],   unlock:'base',     unlockLabel:'기본 소품',         note:'여정 중간중간 적어 둔 둘만의 기록'},
  {id:'porcelain-pair',       name:'백자 찻잔 한 쌍',      file:'porcelain-pair.png',       slots:['table'],         unlock:'base',     unlockLabel:'기본 소품',         note:'나란히 앉아 차를 나누려고 맞춘 찻잔'},
  {id:'candle-stand',         name:'황동 2구 촛대',        file:'candle-stand.png',         slots:['table'],         unlock:'base',     unlockLabel:'기본 소품',         note:'저녁이면 따스한 불빛을 드리우는 촛대'},
  {id:'yarn-basket',          name:'포근한 털실 바구니',   file:'yarn-basket.png',          slots:['rug'],           unlock:'base',     unlockLabel:'부부 단계 기본',    note:'벽난로 옆에서 뜨개질할 털실 바구니'},
]);
export const ANNEX_PROP_BY_ID = new Map(ANNEX_PROPS.map(p=>[p.id,p]));

// 오늘의 둘만의 시간 3택 1 (시안 B안 확정 구성).
export const ANNEX_ROUTINES = Object.freeze([
  {
    id:'tea',
    icon:'☕',
    label:'차 마시며 쉬기',
    eff:'체력·마나 회복 · 호감 +2 · 다정한 휴식 RP 1줄',
    desc:'창가 탁자에서 따뜻한 차를 나누며 숨을 고른다.',
    memoryLine:(partner)=>partner
      ? `별채 창가에서 ${partner}과(와) 따뜻한 차를 나누며 다정하게 숨을 골랐다.`
      : '별채 창가에서 따뜻한 차를 마시며 조용히 숨을 골랐다.',
  },
  {
    id:'gear',
    icon:'🕯️',
    label:'장비 함께 손질',
    eff:'오늘의 집중 +1 · 호감 +2 · 정비 RP 1줄',
    desc:'등불 아래 나란히 앉아 장비와 배낭을 점검한다.',
    memoryLine:(partner)=>partner
      ? `등불 아래 ${partner}과(와) 나란히 앉아 장비를 손질하며 다음 여정을 다짐했다.`
      : '등불 아래 조용히 장비와 배낭을 손질하며 다음 여정을 다짐했다.',
  },
  {
    id:'meal',
    icon:'🍽️',
    label:'저녁 식탁 차리기',
    eff:'주방 요리 공유 · 체력 회복 · 호감 +2 · 만찬 RP 1줄',
    desc:'탁자에 올려 둔 요리나 따뜻한 저녁상을 함께 나눠 먹는다.',
    memoryLine:(partner,dish)=>partner
      ? `별채 탁자에서 ${partner}과(와) ${dish ? dish+'을(를)' : '따뜻한 저녁상을'} 마주 앉아 나누어 먹었다.`
      : `별채 탁자에 ${dish ? dish+'을(를)' : '따뜻한 저녁상을'} 차려 놓고 느긋하게 식사했다.`,
  },
]);
export const ANNEX_ROUTINE_BY_ID = new Map(ANNEX_ROUTINES.map(r=>[r.id,r]));

// 인물별 별채 한마디 대사 (정본 말투 기반).
export const ANNEX_QUOTES = Object.freeze({
  사현서:{
    연인:'“차 식기 전에 앉아. 오늘은 탑 얘긴 잠시 내려놓지.”',
    약혼자:'“차 식기 전에 앉아. 오늘 일정은 테이블에 정리해 뒀어.”',
    부부:'“돌아왔어? 벽난로에 장작 넣어 뒀으니 발부터 녹여.”',
  },
  차무연:{
    연인:'“바람 방향 좋네! 오늘은 창문 조금 열어 두고 쉴까?”',
    약혼자:'“출항 전까지 시간 넉넉해. 차 한 잔 마시고 천천히 나가자.”',
    부부:'“역시 집이 제일 편하지? 네 자리 따뜻하게 비워 뒀어.”',
  },
  사현우:{
    연인:'“오늘도 무사히 돌아와 주셨네요. 따뜻한 차부터 내어 드릴게요.”',
    약혼자:'“설계도 여백에 오늘 저녁 메뉴도 같이 적어 뒀어요. 괜찮으실까요?”',
    부부:'“벽난로 불이 딱 좋게 올라왔어요. 옆에 앉아서 좀 쉬세요.”',
  },
  원새벽:{
    연인:'“왔어?! 방금 주전자 물 끓였는데 딱 맞춰 들어왔네!”',
    약혼자:'“배달 끝내고 제일 먼저 여기로 뛰어왔지. 오늘 하루 어땠어?”',
    부부:'“우리 집 불 켜져 있는 거 보면 골목 끝에서부터 기분이 좋아져.”',
  },
  편도아:{
    연인:'“조용해서 좋네요… 차 향기가 방 안에 은은하게 남아 있어요.”',
    약혼자:'“커튼 끝자락을 새로 기웠어요. 볕이 예쁘게 들죠?”',
    부부:'“당신이 돌아오는 발소리만 들어도 마음이 놓여요. 어서 앉으세요.”',
  },
  위새봄:{
    연인:'“1. 오늘 일정은 끝났습니다. 2. 이제 편히 쉬실 차례예요.”',
    약혼자:'“서류는 다 덮어 뒀어요. 지금부터는 우리 둘만의 시간입니다.”',
    부부:'“오늘도 고생 많으셨어요. 따뜻한 차 한 잔부터 드시죠.”',
  },
  권파도:{
    연인:'“어이, 왔는가! 마침 따뜻한 거 끓여 놨으니 어서 앉소.”',
    약혼자:'“순찰 끝내고 여기 들어오면 피로가 싹 풀린다니까.”',
    부부:'“오늘 밥상은 내가 든든하게 차려 뒀소. 천천히 먹고 쉬자고.”',
  },
  천태율:{
    연인:'“맥부터 짚어 봐도 될까? 아니, 오늘은 그냥 차부터 마시자.”',
    약혼자:'“퍼즐 한 조각 남겨 뒀어. 같이 맞추면서 이야기할까.”',
    부부:'“잘 다녀왔어. 오늘은 내가 곁에 있을 테니 아무 걱정 말고 쉬어.”',
  },
  연혜성:{
    연인:'“향이 꽤 곱게 우러났어요. 식기 전에 한 모금 드셔 보시겠어요?”',
    약혼자:'“당신과 나란히 앉아 있는 이 시간이 하루 중 제일 고요합니다.”',
    부부:'“오늘 밤은 벽난로가 유난히 따뜻하네요. 곁에 좀 더 앉아 계세요.”',
  },
});

export function annexQuoteFor(name, stage) {
  const custom=ANNEX_QUOTES[name];
  if (custom) return custom[stage] || custom.연인;
  if (stage==='부부') return '“돌아왔어? 벽난로에 불을 지펴 뒀으니 편히 앉아 쉬자.”';
  if (stage==='약혼자') return '“기다리고 있었어. 차 식기 전에 나란히 앉아 이야기하자.”';
  return '“잘 왔어. 오늘은 별채에서 천천히 숨 좀 돌리고 가자.”';
}

// 둘만의 탁자에는 픽셀 소품 외에 주방 요리/다과 아이템도 올려둘 수 있다.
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
    partner:null,
    timeOverride:null,
    slots:{
      window:'glow-vase',
      wall:'vow-frame',
      shelf:'pocket-watch',
      table:'porcelain-pair',
      rug:'yarn-basket',
    },
    lastRoutineDay:-1,
    lastRoutineId:null,
    focusBuffDay:-1,
    routineCount:0,
    memories:[],
  };
}

export function restoreAnnex(yard) {
  if (!plain(yard)) return;
  if (!Object.hasOwn(yard,'annex') || !plain(yard.annex)) yard.annex=initialAnnex();
  const a=yard.annex;
  if (!plain(a.slots)) a.slots=initialAnnex().slots;
  // 이전 초안 슬롯 키(crate/bedside)가 있으면 새 B안 슬롯으로 부드럽게 이관
  if (Object.hasOwn(a.slots,'crate')) {
    if (!a.slots.window && a.slots.crate) a.slots.window=a.slots.crate;
    delete a.slots.crate;
  }
  if (Object.hasOwn(a.slots,'bedside')) {
    if (!a.slots.rug && a.slots.bedside) a.slots.rug=a.slots.bedside;
    delete a.slots.bedside;
  }
  const defaults=initialAnnex().slots;
  for (const id of ANNEX_SLOT_IDS) {
    if (!Object.hasOwn(a.slots,id)) a.slots[id]=defaults[id];
  }
  if (a.timeOverride!==null && !ANNEX_TIME_MODES.includes(a.timeOverride)) a.timeOverride=null;
  if (!Number.isSafeInteger(a.lastRoutineDay)) a.lastRoutineDay=-1;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId)) a.lastRoutineId=null;
  if (!Number.isSafeInteger(a.focusBuffDay)) a.focusBuffDay=-1;
  if (!whole(a.routineCount)) a.routineCount=0;
  if (!Array.isArray(a.memories)) a.memories=[];
}

function validMemory(m) {
  if (!plain(m)) return false;
  return typeof m.id==='string' && m.id.length>0 && m.id.length<=80 &&
    Number.isSafeInteger(m.day) && m.day>=0 &&
    typeof m.partner==='string' && m.partner.length<=40 &&
    ['tea','gear','meal','hearth','scene','memo'].includes(m.kind) &&
    typeof m.text==='string' && m.text.length>0 && m.text.length<=240;
}

export function validAnnex(a) {
  if (a===undefined) return true;
  if (!plain(a) || a.v!==1) return false;
  if (a.partner!==null && (typeof a.partner!=='string' || !a.partner.trim() || a.partner.length>40)) return false;
  if (a.timeOverride!==undefined && a.timeOverride!==null && !ANNEX_TIME_MODES.includes(a.timeOverride)) return false;
  if (!plain(a.slots)) return false;
  for (const [k,v] of Object.entries(a.slots)) {
    if (!ANNEX_SLOT_SET.has(k) && k!=='crate' && k!=='bedside') return false;
    if (v!==null && !ANNEX_PROP_BY_ID.has(v) && !isAnnexTableItem(v)) return false;
  }
  if (!Number.isSafeInteger(a.lastRoutineDay) || a.lastRoutineDay<-1) return false;
  if (a.lastRoutineId!==null && !ANNEX_ROUTINE_BY_ID.has(a.lastRoutineId) && a.lastRoutineId!=='hearth' && a.lastRoutineId!=='scene') return false;
  if (a.focusBuffDay!==undefined && (!Number.isSafeInteger(a.focusBuffDay) || a.focusBuffDay<-1)) return false;
  if (!whole(a.routineCount)) return false;
  if (!Array.isArray(a.memories) || a.memories.length>ANNEX_MEMORY_LIMIT || !a.memories.every(validMemory)) return false;
  return true;
}
