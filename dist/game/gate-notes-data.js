// 뒤뜰 7번째 갈피 「평상」 — 28명 정본 부탁 원고 · 갈래 판정 · 상태 검증.
// yard.js · mail.js · stroll.js와 순환 참조를 피하기 위해 정적 데이터와 순수 조회 함수만 둔다.
import {GARDEN_CROPS} from './yard-data.js';
import {RANCH_PRODUCE_ITEMS} from './ranch-data.js';
import {KITCHEN_DISHES,kitchenDishByItem,kitchenQualityOf} from './kitchen-data.js';
import {LAB_PROJECTS} from './lab-data.js';
import {TOWN_SPECIALTY_GIFT_BY_PLACE,fixedMailProfile} from './mail-data.js';
import {PORCH_TRAY_UPGRADED_MAX} from './yard-upgrades-data.js';

export const GATE_BOARD_LIMIT = 3;
export const GATE_EXPIRE_DAYS = 7;
export const GATE_VISIT_WAIT_DAYS = 7;
export const GATE_AGAIN_COOLDOWN_DAYS = 7;
export const GATE_MORNING_HOUR = 6;
export const GATE_LOG_LIMIT = 20;

export const GATE_PAPERS = Object.freeze({
  notebook: Object.freeze({id:'notebook', file:'paper-notebook.png', label:'찢은 공책'}),
  patrol: Object.freeze({id:'patrol', file:'paper-patrol.png', label:'순찰표 뒷면'}),
  minutes: Object.freeze({id:'minutes', file:'paper-minutes.png', label:'회의록 서식'}),
  timetable: Object.freeze({id:'timetable', file:'paper-timetable.png', label:'시각표 · 장부'}),
  kraft: Object.freeze({id:'kraft', file:'paper-kraft.png', label:'크라프트 메모'}),
  cloth: Object.freeze({id:'cloth', file:'paper-cloth.png', label:'천 꼬리표'}),
});

// 정원 배경 원본 276×106 → 표시 552×212(2배). 아래 좌표는 표시 좌표다.
// 장식 여덟 종류를 네 자리에 배치한다. 선택 목록과 장면은 같은 그림·크기를 사용한다.
// w×h = 표시 크기, ax·ay = 그림 안 기준점(매다는 끈 끝 / 바닥 가운데).
// 저장된 슬롯 ID는 유지하고, 통합 전 장식 ID는 복구할 때 같은 자리의 새 장식으로 옮긴다.
// tag = 손님 취향 태그(gift-system 11태그), glow = 밤 불빛 [x, y, 지름].
export const PORCH_DECO_SLOTS = Object.freeze([
  {id:'light', label:'불빛', note:'밤 손님은 불빛이 있어야 와'},
  {id:'eaves', label:'울타리 걸이', note:'격자 걸이 · 벽선반에 거는 볼거리'},
  {id:'deckL', label:'왼쪽 진열대', note:'선반 맨 위에 얹는 책바구니 · 보석 접시 · 탁상시계'},
  {id:'deckR', label:'오른쪽 울타리', note:'울타리 바로 앞에 두는 꽃 화분 · 털실 바구니'},
]);
export const PORCH_PROPS = Object.freeze([
  {id:'porch-lantern', name:'야외 랜턴', file:'porch-light-shared.png', slot:'light', mount:'hang', w:24, h:40, ax:12, ay:0, x:450, y:16, tag:'practical', glow:[450,42,150], fx:'끌림 +2 · 밤 손님', note:'오른쪽 기둥에 거는 따뜻한 불빛의 랜턴. 밤에도 손님을 맞이할 수 있다.'},
  {id:'porch-spice', name:'허브 선반', file:'porch-hanging-shared.png', slot:'eaves', mount:'hang', w:44, h:40, ax:22, ay:0, x:322, y:20, tag:'spice_drink', fx:'끌림 +2 · 향신·술 취향', note:'향신 술병과 말린 허브를 놓은 작은 선반. 가운데 울타리 격자에 건다.'},
  {id:'porch-tools', name:'공구 걸이', file:'porch-tools-shared.png', slot:'eaves', mount:'hang', w:36, h:36, ax:18, ay:6, x:322, y:20, tag:'craft', fx:'끌림 +2 · 공예 취향', note:'손에 익은 작은 공구를 정리한 걸이. 가운데 울타리 격자에서 허브 선반과 바꿔 건다.'},
  {id:'porch-books', name:'책바구니', file:'porch-display-shared.png', slot:'deckL', mount:'floor', w:40, h:40, ax:20, ay:40, x:148, y:34, tag:'book', fx:'끌림 +2 · 책 취향', note:'여러 권의 책을 꽂은 등나무 바구니. 왼쪽 선반 맨 위에 얹어 둔다.'},
  {id:'porch-ore', name:'보석 접시', file:'porch-gems-shared.png', slot:'deckL', mount:'floor', w:36, h:36, ax:18, ay:30, x:148, y:34, tag:'mineral', fx:'끌림 +2 · 광석 취향', note:'여러 빛깔의 보석을 담은 작은 접시. 왼쪽 선반 맨 위에 얹어 둔다.'},
  {id:'porch-clock', name:'탁상시계', file:'porch-clock-shared.png', slot:'deckL', mount:'floor', w:36, h:36, ax:18, ay:34, x:148, y:34, tag:'luxury', fx:'끌림 +2 · 품격 취향', note:'나무 틀과 금빛 장식이 있는 앤티크 탁상시계. 왼쪽 선반 맨 위에 얹어 둔다.'},
  {id:'porch-flower', name:'꽃 화분', file:'porch-planter-shared.png', slot:'deckR', mount:'floor', w:40, h:40, ax:20, ay:40, x:510, y:68, tag:'flora', fx:'끌림 +2 · 꽃 취향', note:'흰 꽃과 노란 꽃이 핀 작은 화분. 오른쪽 울타리 바로 앞에 놓는다.'},
  {id:'porch-yarn', name:'털실 바구니', file:'porch-yarn-shared.png', slot:'deckR', mount:'floor', w:36, h:36, ax:18, ay:34, x:510, y:68, tag:'textile', fx:'끌림 +2 · 털실·천 취향', note:'알록달록한 털실을 담은 바구니. 오른쪽 울타리 앞에서 꽃 화분과 바꿔 놓는다.'},
]);
// 다과 세 자리(바닥 가운데 기준). 한 자리에 같은 다과 5개까지, 올리면 가방에서 빠진다.
export const PORCH_TRAY_SLOTS = Object.freeze([
  {id:0, label:'테이블 1 · 왼쪽', x:200, y:144},
  {id:1, label:'테이블 2 · 가운데', x:322, y:122},
  {id:2, label:'테이블 3 · 오른쪽', x:446, y:144},
]);
export const PORCH_TRAY_MAX = 5;
export const PORCH_DECO_DEFAULT = Object.freeze({light:null, eaves:'porch-spice', deckL:null, deckR:null});
export const PORCH_PROP_BY_ID = new Map(PORCH_PROPS.map(p=>[p.id,p]));
const LEGACY_PORCH_PROPS = Object.freeze({
  'porch-candle':'porch-lantern',
  'porch-windbell':'porch-spice',
  'porch-brazier':'porch-books',
  'porch-umbrella':'porch-flower',
});
function porchPropId(id) {
  if (typeof id!=='string') return null;
  return PORCH_PROP_BY_ID.has(id) ? id : Object.hasOwn(LEGACY_PORCH_PROPS,id) ? LEGACY_PORCH_PROPS[id] : null;
}

export const PORCH_SLOTS = Object.freeze(['아침','낮','저녁','밤']);
export const PORCH_SLOT_HOURS = Object.freeze([5,9,17,21]);
export const PORCH_DAILY_GUEST_CAP = 4;
export const PORCH_GUEST_REST_DAYS = 3;
// 친한 손님(호감 30 이상) 단골: 들른 뒤 2일 쉼. 평상 탭을 안 연 사이 지나간 시간대는 2개까지 흔적으로 보충.
export const PORCH_CLOSE_REST_DAYS = 1;
// 시간대 첫 판정에 손님이 없었을 때만 1시간마다 다시 시도한다. 모든 방문 경로를 합쳐 시간대당 한 명.
export const PORCH_DROPIN_PER_SLOT = 1;
export const PORCH_FREQUENCIES = Object.freeze({
  '끔': Object.freeze({chance:0, dailyCap:0, dropIns:0}),
  '적게': Object.freeze({chance:0.5, dailyCap:2, dropIns:1}),
  '보통': Object.freeze({chance:1, dailyCap:PORCH_DAILY_GUEST_CAP, dropIns:PORCH_DROPIN_PER_SLOT}),
  '많이': Object.freeze({chance:1.5, dailyCap:4, dropIns:1}),
  '아주 많이': Object.freeze({chance:2, dailyCap:4, dropIns:1}),
});
export const PORCH_DROPIN_STAY_MIN = 120;
export const PORCH_CATCHUP_SLOTS = 1;
export const PORCH_RARE_GUEST = Object.freeze({
  name:'마고',
  tag:'귀한 손님',
  ex:'구경은 공짜야. 다과 냄새가 좋아서 보따리 좀 펴고 간다?',
  needTray:2,
  needDeco:2,
  rate:0.12,
});
export const PORCH_SPECIAL_GUESTS = Object.freeze([
  PORCH_RARE_GUEST,
  Object.freeze({name:'도톰',tag:'귀한 손님',needTray:2,needDeco:2,rate:0.12,
    ex:'다른 마을에서 식재료를 열두 가지 골라 왔어요. 가격표는 하나씩, 영수증은 크게 써 드릴게요.'}),
  Object.freeze({name:'보리 영감',npcId:'NPC03',tag:'귀한 손님',needTray:0,needDeco:0,rate:0.12,
    requiresMeeting:true,activity:'간보기와 도시락',
    arrival:'보리 영감이 평상에 작은 냄비와 두 번째 숟가락을 가져왔다',
    ex:'딱 한 술만 먹어 봐. 네 입맛대로 간을 맞춰 주려고 작은 냄비를 들고 왔지.'}),
  Object.freeze({name:'소해',npcId:'NPC06',tag:'귀한 손님',needTray:0,needDeco:0,rate:0.10,rainRate:0.24,
    requiresMeeting:true,activity:'유실물의 빗소리',
    arrival:'소해가 작은 우산과 유실물 장부를 들고 평상에 찾아왔다',
    ex:'잠깐 처마를 빌려도 될까요? 오늘은 물건에 남은 빗소리를 들려드리고 싶어서요.'}),
]);
export function hasMetPorchSpecial(state,npcId) {
  return [state?.tower?.npcPlacements,state?.tower?.regionalNpcStops]
    .some(stops=>stops?.some(stop=>stop.met && stop.npcId===npcId));
}
export const PORCH_REACT = Object.freeze({
  love: Object.freeze({key:'love', label:'정말 좋아함', points:4, mood:'heart'}),
  like: Object.freeze({key:'like', label:'좋아함', points:3, mood:'note'}),
  ok:   Object.freeze({key:'ok',   label:'무난', points:1, mood:'dots'}),
  dis:  Object.freeze({key:'dis',  label:'입에 안 맞음', points:0, mood:'drop'}),
});
export const PORCH_TONE_LINES = Object.freeze({
  quiet:   Object.freeze({love:'…이거, 정말 좋아해요.', like:'따뜻하네요…', ok:'…고마워요.', dis:'아, 저는… 괜찮아요.'}),
  casual:  Object.freeze({love:'와, 이거 완전 내 거다!', like:'오, 괜찮은데?', ok:'고마워, 잘 먹을게.', dis:'음… 이건 좀 내 취향이 아니네.'}),
  formal:  Object.freeze({love:'훌륭하다. 기록해 두겠다.', like:'좋은 선택이다.', ok:'감사히 받겠다.', dis:'…다음엔 다른 것으로.'}),
  blunt:   Object.freeze({love:'좋습니다. 하나 더 있습니까.', like:'괜찮습니다.', ok:'받겠습니다.', dis:'저는 됐습니다.'}),
  dialect: Object.freeze({love:'아이고, 이기 딱 내 입맛이다!', like:'맛있네, 괘안타.', ok:'고맙심더.', dis:'이건 쫌… 다음에 묵을게예.'}),
  warm:    Object.freeze({love:'어머, 제가 이걸 얼마나 좋아하는지 어떻게 알았어요?', like:'맛있어요. 끼니는 챙겼고요?', ok:'고마워요, 잘 먹을게요.', dis:'마음만 받을게요. 고마워요.'}),
  lively:  Object.freeze({love:'우와아, 딱 내가 제일 좋아하는 거잖아요!', like:'오, 정말 맛있어요!', ok:'고마워요, 잘 먹을게요!', dis:'아앗, 이건 저한텐 조금 어렵네요…'}),
});

export const TASTE_SHORT_LABELS = Object.freeze({
  tea:'차',
  sweet:'단 것',
  hearty:'든든한 것',
  spice_drink:'향신 · 술',
  book:'책',
  craft:'공예',
  mineral:'광석',
  flora:'꽃',
  textile:'털실 · 천',
  luxury:'품격',
  practical:'실용',
});

export const TASTE_LABELS = Object.freeze({
  tea:'차와 따뜻한 음료',
  sweet:'달콤한 간식',
  hearty:'든든한 식사',
  spice_drink:'향신 음료와 술',
  book:'책과 기록물',
  craft:'공예품과 도구',
  mineral:'광석과 보석',
  flora:'꽃과 향긋한 식물',
  textile:'털실과 직물',
  luxury:'품격 있는 소품',
  practical:'실용적인 생활품',
});

// 갈래별 시설 해금 조건과 라벨.
export const GATE_CATEGORIES = Object.freeze({
  fiber:      {id:'fiber',      label:'털 · 옷감',    facility:'ranch'},
  feather:    {id:'feather',    label:'깃털',         facility:'ranch'},
  cord:       {id:'cord',       label:'말총 끈 · 밧줄', facility:'ranch'},
  manure:     {id:'manure',     label:'거름 · 꽃 작물', facility:'ranch'},
  ranch_food: {id:'ranch_food', label:'목장 먹거리',  facility:'ranch'},
  crop:       {id:'crop',       label:'밭 작물',      facility:'yard'},
  flora:      {id:'flora',      label:'꽃 · 향 나는 것', facility:'yard'},
  tea:        {id:'tea',        label:'차',           facility:'yard'},
  bread:      {id:'bread',      label:'빵 · 도시락감', facility:'yard'},
  sweet:      {id:'sweet',      label:'단 것',        facility:'yard'},
  soup:       {id:'soup',       label:'국 · 죽',      facility:'yard'},
  hearty:     {id:'hearty',     label:'든든한 요리',  facility:'yard'},
  brew:       {id:'brew',       label:'술',           facility:'yard'},
  tool:       {id:'tool',       label:'원정 도구',    facility:'lab'},
  pet:        {id:'pet',        label:'멍냥이 하루 맡기기', facility:'pet'},
});

const CROP_IDS = new Set(GARDEN_CROPS.flatMap(c=>[c.cropId,c.ripeId].filter(Boolean)));
const FLORA_CROP_IDS = new Set([
  'item.yard.crop.z01','item.yard.ripe.z01',
  'item.yard.crop.z02','item.yard.ripe.z02',
  'item.room.crop.z07','item.room.ripe.z07',
  'item.room.crop.z12','item.room.ripe.z12',
  'item.room.crop.z17','item.room.ripe.z17',
  'item.room.crop.z19','item.room.ripe.z19',
]);
const FIBER_IDS = new Set([
  'item.ranch.rabbit-fur','item.ranch.rabbit-felt','item.ranch.rabbit-yarn','item.ranch.rabbit-shawl',
  'item.ranch.wool.white','item.ranch.wool.lightbrown','item.ranch.wool.brown','item.ranch.wool.grey','item.ranch.wool.black',
  'item.ranch.wool-yarn','item.ranch.wool-blanket',
  'item.ranch.cloth.white','item.ranch.cloth.lightbrown','item.ranch.cloth.brown','item.ranch.cloth.grey','item.ranch.cloth.black',
  'item.ranch.unicorn-thread','item.ranch.zebra-tapestry','item.ranch.shadow-silk','item.ranch.unicorn-brocade',
]);
const FEATHER_IDS = new Set(['item.ranch.duck-feather','item.ranch.duck-down','item.ranch.duck-quilt']);
const CORD_IDS = new Set(['item.ranch.horsehair-cord','item.ranch.horsehair','item.ranch.zebra-hair','item.ranch.shadow-mane','item.ranch.unicorn-mane','item.ranch.bridle']);
const MANURE_IDS = new Set(['item.ranch.manure','item.ranch.rich-compost',...FLORA_CROP_IDS]);
const RANCH_FOOD_IDS = new Set([
  'item.ranch.egg','item.ranch.gold-egg','item.ranch.duck-egg','item.ranch.ostrich-egg',
  'item.ranch.milk','item.ranch.goat-milk','item.ranch.truffle','item.ranch.clover',
  'item.ranch.chicken-mayo','item.ranch.gold-mayo','item.ranch.duck-mayo','item.ranch.ostrich-mayo','item.ranch.dino-mayo',
  'item.ranch.cheese','item.ranch.goat-cheese','item.ranch.truffle-oil','item.ranch.truffle-cheese','item.ranch.herb-goat-cheese',
  'item.ranch.dried-lamp-mushroom','item.ranch.truffle-mushroom-paste','item.ranch.smoked-dino-egg',
]);
const LAB_TOOL_IDS = new Set(LAB_PROJECTS.filter(p=>p.kind==='tool' || p.kind==='supply').map(p=>p.result.id));
const RANCH_BY_ID = new Map(RANCH_PRODUCE_ITEMS.map(item=>[item.id,item]));
const CROP_NAME_BY_ID = new Map(GARDEN_CROPS.flatMap(c=>[[c.cropId,c.name],...(c.ripeId ? [[c.ripeId,c.ripeName]] : [])]));
const LAB_NAME_BY_ID = new Map(LAB_PROJECTS.map(p=>[p.result.id,p.result.name]));

const GIFT_FALLBACK_NAMES = Object.freeze({
  'item.gift.wildflower':'계절 들꽃 다발',
  'item.gift.black-tea':'수제 홍차 틴케이스',
  'item.gift.caramel-box':'수제 캐러멜 과자 상자',
  'item.gift.honey-cake':'황금 벌꿀 케이크 상자',
  'item.gift.meat-pie':'따뜻한 화덕 고기파이',
  'item.town.barley-ration':'종문성 보리 건빵',
});

export function gateItemName(id) {
  if (!id) return '';
  const dish=kitchenDishByItem.get(id);
  if (dish) {
    const q=kitchenQualityOf(id);
    return dish.name+(q>1 ? ' '+'★'.repeat(q) : '');
  }
  if (RANCH_BY_ID.has(id)) return RANCH_BY_ID.get(id).name;
  if (CROP_NAME_BY_ID.has(id)) return CROP_NAME_BY_ID.get(id);
  if (LAB_NAME_BY_ID.has(id)) return LAB_NAME_BY_ID.get(id);
  if (GIFT_FALLBACK_NAMES[id]) return GIFT_FALLBACK_NAMES[id];
  return id;
}

export function itemMatchesCategory(id, category) {
  if (!id || !category) return false;
  const dish=kitchenDishByItem.get(id);
  switch (category) {
    case 'fiber': return FIBER_IDS.has(id);
    case 'feather': return FEATHER_IDS.has(id);
    case 'cord': return CORD_IDS.has(id) || id==='item.lab.bronze-oil';
    case 'manure': return MANURE_IDS.has(id);
    case 'ranch_food': return RANCH_FOOD_IDS.has(id);
    case 'crop': return CROP_IDS.has(id);
    case 'flora': return FLORA_CROP_IDS.has(id) || id==='item.gift.wildflower' || id==='item.lab.horn-sachet' || dish?.id==='kitchen.chamomile' || dish?.id==='kitchen.cress-tea';
    case 'tea': return dish?.kind==='tea' || dish?.kind==='drink' || id==='item.gift.black-tea' || id==='item.lab.cress-tea';
    case 'bread': return dish?.kind==='bread' || dish?.kind==='snack' || dish?.kind==='pie';
    case 'sweet': return dish?.kind==='dessert' || dish?.id==='kitchen.mirror-slice' || id==='item.gift.caramel-box' || id==='item.gift.honey-cake';
    case 'soup': return dish?.kind==='soup';
    case 'hearty': return dish?.kind==='grill' || dish?.kind==='soup' || dish?.kind==='pie' || dish?.kind==='feast' || id==='item.gift.meat-pie';
    case 'brew': return dish?.kind==='brew' || dish?.kind==='feast';
    case 'tool': return LAB_TOOL_IDS.has(id);
    case 'pet': return typeof id==='string' && id.startsWith('pet:');
    default: return false;
  }
}

export function itemMatchesWish(id, wish) {
  if (!wish || !id) return false;
  const dish=kitchenDishByItem.get(id);
  if (wish.minQuality && dish) {
    if (kitchenQualityOf(id)>=wish.minQuality && (!wish.dishKinds || wish.dishKinds.includes(dish.kind))) return true;
  }
  if (Array.isArray(wish.dishIds) && dish && wish.dishIds.includes(dish.id)) return true;
  if (Array.isArray(wish.itemIds) && wish.itemIds.includes(id)) return true;
  return false;
}

const CHEESE_TRAY_IDS = new Set([
  'item.ranch.cheese','item.ranch.goat-cheese','item.ranch.truffle-cheese','item.ranch.herb-goat-cheese',
]);

export function isTeaTrayItem(id) {
  if (!id) return false;
  const dish=kitchenDishByItem.get(id);
  if (dish) return true;
  if (CHEESE_TRAY_IDS.has(id)) return true;
  return ['item.gift.black-tea','item.gift.caramel-box','item.gift.honey-cake','item.gift.meat-pie','item.lab.cress-tea'].includes(id);
}

export function teaItemTasteTag(id) {
  if (!id) return 'tea';
  if (CHEESE_TRAY_IDS.has(id)) return 'luxury';
  if (id==='item.gift.black-tea' || id==='item.lab.cress-tea') return 'tea';
  if (id==='item.gift.caramel-box' || id==='item.gift.honey-cake') return 'sweet';
  if (id==='item.gift.meat-pie') return 'hearty';
  const dish=kitchenDishByItem.get(id);
  if (!dish) return 'tea';
  if (dish.kind==='tea' || dish.kind==='drink') return /생강|향신|술|에일|맥주|와인|증류/u.test(dish.name) ? 'spice_drink' : 'tea';
  if (dish.kind==='brew') return 'spice_drink';
  if (dish.kind==='dessert' || dish.kind==='snack') return 'sweet';
  if (dish.kind==='bread' || dish.kind==='pie' || dish.kind==='soup' || dish.kind==='grill' || dish.kind==='feast') return 'hearty';
  return 'tea';
}

export function isWarmTeaItem(id) {
  if (!id) return false;
  if (id==='item.gift.black-tea' || id==='item.lab.cress-tea' || id==='item.gift.meat-pie') return true;
  const dish=kitchenDishByItem.get(id);
  if (!dish) return false;
  if (['tea','soup','grill','feast','pie'].includes(dish.kind)) return !/아이스|냉|차갑/u.test(dish.name);
  return /따뜻|구운|화덕|스튜|국|수프/u.test(dish.name);
}

export function teaItemQuality(id) {
  if (!id) return 1;
  const dish=kitchenDishByItem.get(id);
  if (dish) return kitchenQualityOf(id);
  if (id==='item.gift.honey-cake' || id==='item.ranch.truffle-cheese') return 2;
  return 1;
}

// 28명 정본 인물 첫 부탁 원고 · 2번째 이후(또 부탁) 갈래·말투 템플릿.
// relTarget: castCanon[person].relationships 중 비비밀 인연 대상 (가나안 비밀 보호).
const RAW_28 = [
  {
    person:'차무연', paper:'kraft', category:'fiber', qty:1,
    wish:{itemIds:['item.ranch.rabbit-fur','item.ranch.rabbit-yarn','item.ranch.rabbit-felt','item.ranch.wool-yarn'], label:'토끼털 · 털실'},
    body:'승강로 찬바람에 아이 승객들 손이 영 시리네. 대기하면서 장갑 좀 뜨게 털이나 실 하나만 구할 수 있나? 보드라운 토끼털이면 꼬마들이 제일 좋아할 텐데. 추신: 한 뭉치면 충분해. 무리해서 챙기진 마.',
    coldBody:'저번 일은 내가 먼저 미안하다 하지. 빈말 대신 부탁 하나만 얹을게 — 애들 손 시리지 않게 장갑 뜰 털이나 옷감 하나만 나눠 줄 수 있나. 추신: 진짜 한 뭉치면 돼.',
    reply:'덕분에 뜬 장갑을 꼬마들 손에 다 끼워 줬어. 고맙다. 다음에 돛나루 들르면 난간 쪽 바람 덜 드는 자리 하나 비워 둘게. 추신: 다음에도 꼭 두 번 확인하고 타라.',
    againCats:['fiber','tea','bread','hearty'],
    againTemplates:[
      '돛나루 바람이 꽤 찼어. 혹시 남는 {cat} {qty}개쯤 있으면 쪽지함에 넣어 줄 수 있나? 추신: 바쁘면 지나쳐도 돼.',
      '승강기 대기 시간이 길어졌네. 남는 {cat} {qty}개 있으면 좀 부탁할게. 추신: 다음 배편 때 자리 하나 챙겨 두지.',
    ],
    taste:'textile', relTarget:'사현서',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 승강기 난간에 숨겨 둔 뜨개질 바구니와 아이 승객들 이야기로 말문을 연다.',
  },
  {
    person:'사현서', paper:'timetable', category:'bread', qty:2,
    wish:{dishIds:['kitchen.lunchbox'], label:'동료 도시락'},
    body:'[06:40 출항 · 승선 마감 06:32] 호위 일정이 길어졌습니다. 현우 몫까지 둘. 들고 먹기 좋은 동료 도시락이면 이동 시간을 4분 줄일 수 있습니다.',
    coldBody:'[이전 건 · 유감] 지난번 응대는 제 쪽이 경솔했습니다. 사과 대신 용건만 남깁니다. 내일 06:40 출항 전, 현우 몫까지 빵이나 도시락 둘만 구할 수 있겠습니까.',
    reply:'[06:35 수령 확인] 현우가 남기지 않고 다 먹었습니다. 예정 시각보다 2분 일찍 승선했습니다. 빚을 졌습니다.',
    againCats:['bread','tea','hearty','tool'],
    againTemplates:[
      '[일정 갱신 · 06:30 마감] 출항 전 보급이 부족합니다. 남는 {cat} {qty}개 구할 수 있겠습니까.',
      '[보급 요청] 호위 구간이 길어졌습니다. {cat} {qty}개, 가능하시다면 아침 6시 전까지 부탁드립니다.',
    ],
    taste:'practical', relTarget:'사현우',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 각 잡힌 태도 너머로 동생 현우의 다리 공사 이야기를 짧게 꺼낸다.',
  },
  {
    person:'사현우', paper:'notebook', category:'bread', qty:2,
    wish:{dishIds:['kitchen.hearth-bread','kitchen.cat-biscuit'], label:'화덕 보리빵 · 수제 간식'},
    body:'새벽에 다리 시험하러 나가면⋯ 갱도 고양이랑 길개들이 자꾸 따라와요. 뜯어 줄 빵이 조금 모자라서요. 화덕 보리빵이나 수제 간식이면 애들이 잘 먹을 것 같아요⋯.',
    coldBody:'저번에 제가 말씀을 제대로 못 드렸어요⋯ 죄송해요. 괜찮으시다면, 공사장 앞 길짐승들 줄 빵이나 간식 둘만 나눠 주실 수 있을까요⋯.',
    reply:'고마워요. 덕분에 새벽 공사장이 조용했어요⋯. 형한테는 길짐승 줬단 말은 안 하고, 남는 조각만 살짝 건넸어요.',
    againCats:['bread','sweet','tea','fiber'],
    againTemplates:[
      '저, 지난번에 정말 고마웠어요⋯. 혹시 남는 {cat} {qty}개 있으면⋯ 부탁드려도 될까요. 무리하시면 안 돼요.',
      '새벽 다리 점검이 조금 길어져서요⋯. {cat} {qty}개쯤 나눠 주실 수 있을까요. 형은 모르게 살짝요⋯.',
    ],
    taste:'sweet', relTarget:'사현서',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 분필 자국 묻은 손으로 새벽 얼음다리와 갱도 고양이 이야기를 조용히 들려준다.',
  },
  {
    person:'원새벽', paper:'kraft', category:'sweet', qty:2,
    wish:{dishIds:['kitchen.mirror-slice','kitchen.honey-cake','kitchen.milk-pudding'], itemIds:['item.gift.caramel-box'], label:'달콤한 간식'},
    body:'야, 오늘 종문성 골목에서 문손잡이 열두 개째 돌다가 당이 뚝 떨어졌어! 배달길 주머니가 텅 비었거든. 단 거 아무거나 두 개만! 한입에 쏙 들어가는 거울 사과 꿀 조각이나 꿀 케이크면 최고고. — 직접 들고 감.',
    coldBody:'저번엔 내가 성질 급하게 굴어서 미안해, 진짜! 화해 겸 부탁 하나만 — 배달길에 씹어 먹을 단 거 두 개만 챙겨 줄 수 있어? — 셋 안에 답 줘.',
    reply:'살았다! 덕분에 문 세 개를 연달아 열고도 멀쩡했어. 선장님한텐 비밀로 해 줘, 또 잔소리하거든. 다음엔 지름길 알려 줄게.',
    againCats:['sweet','bread','tea','tool'],
    againTemplates:[
      '야야, 나 또 배달길에 발 묶였어! 혹시 남는 {cat} {qty}개 있으면 쪽지함에 좀 넣어 둬! — 직접 들고 감.',
      '지난번 거 진짜 요긴했어. 이번엔 {cat} {qty}개만 부탁해도 될까? 바쁘면 말고! — 문 열리기 전에 씀.',
    ],
    taste:'practical', relTarget:'차무연',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 새로 외운 층간 문손잡이와 골목 지름길 이야기를 신나게 풀어놓는다.',
  },
  {
    person:'사공묵', paper:'patrol', category:'hearty', qty:2,
    wish:{dishIds:['kitchen.turnip-stew','kitchen.guild-stew','kitchen.cream-soup'], label:'붉은 순무 스튜 · 순한 뚝배기'},
    body:'행렬 후미에 애가 셋 붙었어. 따뜻한 걸로 두 그릇만 구할 수 있을까. 맵지 않고 김이 나는 붉은 순무 스튜면 애들도 나도 편하게 먹겠어. 요즘 일행은 몇 명이야?',
    coldBody:'저번에 내 말이 좀 퉁명스러웠지. 미안해. 염치없지만 행렬 끝 애들 먹일 따뜻한 요리 두 그릇만 부탁할게.',
    reply:'애들이 그릇 바닥까지 싹 긁어 먹었어. 난 매운 건 영 못 먹는데 순해서 좋더라. 다음에 등 뒤가 비면 내가 서 줄게.',
    againCats:['hearty','soup','tea','bread'],
    againTemplates:[
      '행렬 뒤에서 밤을 새웠더니 출출하네. 남는 {cat} {qty}개 있으면 부탁할게. 요즘 일행 뒤는 누가 봐?',
      '지난번엔 고마웠어. 혹시 {cat} {qty}개 여유가 되면 쪽지함에 넣어 줘. 무리는 하지 말고.',
    ],
    taste:'hearty', relTarget:'편도아',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 피난 행렬 후미에서 아이들과 화분까지 챙겨 올라온 이야기를 담담히 건넨다.',
  },
  {
    person:'백해든', paper:'kraft', category:'cord', qty:1,
    wish:{itemIds:['item.ranch.horsehair-cord','item.lab.bronze-oil'], label:'말총 끈 · 청동축 방수 기름'},
    body:'권양기 보조 축에서 마찰음이 잦아졌습니다. 점검 일정이 당겨져 질긴 끈이나 방수 기름이 하나 필요합니다. 말총 끈이나 청동축 방수 기름이면 정비가 수월하겠습니다.',
    coldBody:'지난번 자리에서 언성이 높아진 점은 사과드립니다. 용건만 말씀드리죠 — 권양기 축을 묶을 질긴 끈이나 기름 하나만 구해 주실 수 있겠습니까.',
    reply:'축의 마찰음이 멎었습니다. 마감 상태가 쓸 만하더군요. 하층 작업장 앞을 지나실 일이 있으면 들르십시오. 장비 점검 정도는 봐 드리겠습니다.',
    againCats:['cord','tool','tea','hearty'],
    againTemplates:[
      '작업대 정기 점검을 앞두고 있습니다. 혹시 남는 {cat} {qty}개 구할 수 있겠습니까. 상태만 멀쩡하면 됩니다.',
      '지난번 물품은 요긴했습니다. 이번엔 {cat} {qty}개 부탁드립니다. 장비에 이상 있으면 언제든 말씀하시죠.',
    ],
    taste:'mineral', relTarget:'남라온',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 건조하지만 단정한 어조로 권양기 쇳소리와 공방 정비 이야기를 꺼낸다.',
  },
  {
    person:'위재이', paper:'timetable', category:'brew', qty:1,
    wish:{dishIds:['kitchen.toast-ale','kitchen.d-4-01-04','kitchen.d-4-06-08','kitchen.d-4-01-01'], label:'원정 축배 에일 · 노을쇠 흑맥주'},
    body:'야, 오늘 장터 내기판 경품이 비었어. 술 한 병만 구해 줘, 값은 안 떼먹고 쳐 줄게. 노을쇠 흑맥주나 축배 에일이면 판돈이 두 배로 뛸 텐데. 수첩에 네 이름 적어 뒀다.',
    coldBody:'저번 건은 깔끔하게 털고 가자고. 기억도 오래 못 가는 놈이 뒤끝 있으면 손해잖아. 내기판 술 한 병만 구해 줘, 빚은 확실히 갚아 줄게.',
    reply:'내기판 분위기 제대로 살았어! 덕분에 오늘 술값은 남의 주머니에서 나왔지. 약속한 몫 챙겨 보낸다. 다음엔 같이 한 판 붙자고.',
    againCats:['brew','hearty','ranch_food','bread'],
    againTemplates:[
      '야, 장터에서 한판 벌어졌는데 {cat} {qty}개만 급히 구해 줄 수 있냐? 수첩에 오늘 날짜랑 네 이름 적어 뒀다.',
      '지난번 건 제대로 건졌지. 이번에도 남는 {cat} {qty}개 있으면 쪽지함에 찔러 줘. 다음 술값은 내가 낼게.',
    ],
    taste:'book', relTarget:'채이레',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 수첩 귀퉁이를 넘기며 장터 내기판과 유물 호위 수당 이야기를 능청스럽게 꺼낸다.',
  },
  {
    person:'편도아', paper:'cloth', category:'fiber', qty:2,
    wish:{itemIds:['item.ranch.wool.white','item.ranch.wool.lightbrown','item.ranch.wool.brown','item.ranch.wool.grey','item.ranch.wool.black','item.ranch.wool-yarn'], label:'양털 · 양모 털실'},
    body:'실패에 실이 다 떨어져서요⋯ 아, 아뇨, 옷 소매를 풀면 되긴 하는데⋯. 혹시 남는 양털이나 털실이 두 뭉치 있으면, 장터 천막 귀퉁이를 기우려 합니다.',
    coldBody:'저번에 제가 말이 너무 짧았지요⋯ 죄송합니다. 염치없지만 남는 털이나 옷감이 둘쯤 있으면 나눠 주실 수 있을까요⋯.',
    reply:'⋯정말 고맙습니다. 천막 귀퉁이를 말끔히 기웠어요. 사공묵 씨도 들어올 자리가 넉넉해졌고요. 작은 답례를 남겨 둡니다.',
    againCats:['fiber','flora','tea','sweet'],
    againTemplates:[
      '저, 지난번에 정말 감사했습니다⋯. 혹시 남는 {cat} {qty}개 있으면⋯ 부탁드려도 될까요. 바쁘시면 괜찮습니다.',
      '천막 바느질하다 잠시 적습니다⋯. {cat} {qty}개쯤 여유가 있으시면 쪽지함에 부탁드립니다.',
    ],
    taste:'textile', relTarget:'사공묵',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 실패를 만지작거리며 장터 천막과 바느질 이야기를 조심스럽게 꺼낸다.',
  },
  {
    person:'단우주', paper:'notebook', category:'tea', qty:1,
    wish:{dishIds:['kitchen.barley-tea','kitchen.d-4-03-05'], label:'보급대 보리차 · 숯불 볶은 보리차'},
    body:'어제 말로 알려 준 골목 길값 대신 차 한 잔이면 돼. 잉크가 빨리 마르는 밤이라 손이 좀 굳거든. 구수하게 볶은 보리차면 도면 축척까지 깔끔하게 그려질 것 같아.',
    coldBody:'전에 내가 지도 얘기하다 너무 퉁명스럽게 굴었지. 미안. 길값 셈 치고 따뜻한 차 한 잔만 쪽지함에 넣어 줄래?',
    reply:'향 좋다. 덕분에 안개 골목 물 빠지는 시각까지 다 맞춰 적었어. 답례 옆에 지름길 약도 하나 작게 그려 뒀어.',
    againCats:['tea','bread','crop','tool'],
    againTemplates:[
      '새 골목 도면 그리다 손이 식었어. 혹시 남는 {cat} {qty}개 있으면 길값 셈 치고 부탁할게.',
      '어제 지나간 길이 오늘 또 바뀌었더라. 조사 나가기 전에 {cat} {qty}개만 쪽지함에 넣어 줄 수 있어?',
    ],
    taste:'book', relTarget:'원새벽',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 새로 잰 골목 축척과 사라진 계단 이야기를 차분히 들려준다.',
  },
  {
    person:'하늘', paper:'notebook', category:'tea', qty:1,
    wish:{dishIds:['kitchen.chamomile','kitchen.cress-tea'], label:'캐모마일 차 · 물냉이 꿀차'},
    body:'오늘 밤은 들판 바람에 마른 풀 냄새가 짙어요. 별을 보며 손 녹일 차 한 잔만 부탁해도 될까요. 은은한 캐모마일 차면 징조가 더 또렷이 보일 거예요. 서두르진 마세요.',
    coldBody:'지난번엔 서로 걸음이 조금 엇갈렸네요. 천천히 풀어가면 되겠지요. 오늘 밤 별 보며 마실 차 한 잔만 나눠 주실 수 있을까요.',
    reply:'덕분에 밤새 손끝이 따뜻했어요. 어젯밤 별자리가 유난히 맑더군요. 고맙습니다. 길 위에서도 서두르지 마시기를.',
    againCats:['tea','flora','crop','sweet'],
    againTemplates:[
      '바람결이 부드러운 날이에요. 혹시 남는 {cat} {qty}개 있으시면 쪽지함에 부탁해도 될까요. 천천히 괜찮아요.',
      '별 보러 나서기 전에 문득 생각나 적어요. {cat} {qty}개쯤 나눠 주실 수 있으면 고맙겠습니다.',
    ],
    taste:'flora', relTarget:'남라온',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 밤바람 냄새와 최근 본 짧은 별 징조 이야기를 느긋하게 나눈다.',
  },
  {
    person:'남라온', paper:'notebook', category:'sweet', qty:2,
    wish:{dishIds:['kitchen.milk-pudding','kitchen.berry-roll','kitchen.berry-tart'], label:'우유 푸딩 · 딸기 디저트'},
    body:'태엽새 새 날개깃 시험 비행 성공 기념이에요! 아, 사실 밤새 깎느라 배가 고파서요. 달콤한 간식 두 개만 부탁드려도 될까요? 말랑한 우유 푸딩이면 정말 기쁠 거예요!',
    coldBody:'저번엔 제가 혼자 뾰로통해서 죄송했어요! 먼저 화해 신청할게요 — 작업하면서 먹을 달콤한 간식 두 개만 나눠 주실 수 있나요?',
    reply:'와아, 진짜 맛있었어요! 덕분에 태엽새 수정판도 반짝반짝하게 닦았어요. (다음엔 제가 먼저 길 찾아드릴게요!) 꼭 또 봬요!',
    againCats:['sweet','bread','tool','tea'],
    againTemplates:[
      '태엽새 깎다가 문득 생각나서 적어요! 혹시 남는 {cat} {qty}개 있으면 부탁드려도 될까요? 늘 감사해요!',
      '오늘 새가 아주 높이 날았어요! 작업 간식 겸 {cat} {qty}개만 쪽지함에 나눠 주실 수 있나요?',
    ],
    taste:'craft', relTarget:'백해든',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 새로 깎은 태엽새 날개와 수정판 이야기를 신나게 들려준다.',
  },
  {
    person:'채이레', paper:'minutes', category:'tool', qty:1,
    wish:{itemIds:['item.lab.bronze-oil','item.lab.mist-salve','item.lab.horn-sachet','item.lab.margin-restorer'], label:'청동축 방수 기름 · 향낭 · 연고'},
    body:'[의뢰 품목: 원정 도구 1점] 감정대 보조 장비가 마모됐다. 쓸 만한 연구실 도구가 하나 필요하다. 청동축 방수 기름이나 종뿔 가루 향낭이라면 작업 효율이 맞는다. ◈',
    coldBody:'[정정] 지난번 응대가 거칠었다면 유감이다. 감정과 의뢰는 별개다. 감정대에 쓸 원정 도구 1점만 구할 수 있겠나. ◈',
    reply:'[검수 완료 · 합격] 마감이 단정하다. 봉인 낙인 작업이 한결 수월해졌다. 정당한 사례를 함께 남긴다. ◈',
    againCats:['tool','tea','ranch_food','crop'],
    againTemplates:[
      '[추가 의뢰] 감정 작업에 {cat} {qty}점이 필요하다. 여유분이 있다면 쪽지함에 넣어 두라. ◈',
      '[품목 요청] 지난번 검수 결과는 양호했다. 이번엔 {cat} {qty}점을 부탁한다. 군말은 생략한다. ◈',
    ],
    taste:'mineral', relTarget:'위재이',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 군더더기 없는 어조로 가짜 유물과 봉인 낙인 이야기를 정갈하게 건넨다.',
  },
  {
    person:'도의현', paper:'cloth', category:'tea', qty:1,
    wish:{dishIds:['kitchen.cress-tea','kitchen.barley-tea','kitchen.d-4-07-04'], label:'물냉이 꿀차 · 항구 생강차'},
    body:'저, 저기⋯ 새벽마다 난간에 밧줄 매러 나가는데 안개가 너무 차서요. 따뜻한 차 한 잔만 부탁드려도 될까요⋯? 물냉이 꿀차 같은 거면 손 떨림이 좀 덜할 것 같아서요. 무리하시면 안 돼요.',
    coldBody:'저번에 제가 당황해서 말을 너무 짧게 했어요⋯ 죄송합니다. 괜찮으시다면 새벽 인양 나가기 전에 마실 차 한 잔만 부탁드려도 될까요⋯.',
    reply:'새벽 절벽 바람 속에서 오래 따뜻했어요⋯. 매듭도 한 번에 잘 묶였습니다. 정말 고맙습니다. 난간 근처는 늘 조심하세요.',
    againCats:['tea','fiber','bread','soup'],
    againTemplates:[
      '저, 저기⋯ 지난번에 정말 고마웠습니다. 혹시 남는 {cat} {qty}개 있으시면⋯ 부탁드려도 될까요. 매듭 단단히 챙겨 다니세요.',
      '새벽 인양 작업이 길어져서요⋯. {cat} {qty}개쯤 여유가 되시면 쪽지함에 넣어 주실 수 있을까요⋯.',
    ],
    taste:'tea', relTarget:'위새봄',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 조심스러운 어조로 새벽 절벽 인양과 날짜별로 정리해 둔 유실물 이야기를 나눈다.',
  },
  {
    person:'위새봄', paper:'minutes', category:'bread', qty:4,
    wish:{dishIds:['kitchen.hearth-bread','kitchen.d-5-06-09','kitchen.d-5-05-11'], label:'화덕 보리빵 · 종루 빵'},
    body:'1. 주민회 안건이 길어지고 있습니다. 2. 언성이 높아지기 전에 돌릴 빵이 넷 필요합니다. 3. 화덕 보리빵이면 회의장 분위기가 한결 누그러집니다. (여백) 뒤뜰 평상이 조용하다고 들었어요.',
    coldBody:'1. 지난번 응대가 지나치게 사무적이었다면 사과드립니다. 2. 오늘 회의가 길어져 나눌 빵이나 과자 넷을 부탁드립니다. (여백) 불편하시면 거절하셔도 됩니다.',
    reply:'1. 정시 수령했습니다. 2. 다행히 언성 없이 회의가 마감되었습니다. 3. 감사드립니다. (여백) 다음엔 서판 없이 들러도 될까요.',
    againCats:['bread','tea','flora','sweet'],
    againTemplates:[
      '1. 금일 회의가 지연되고 있습니다. 2. {cat} {qty}개 지원이 가능하신지 문의드립니다. (여백) 늘 신세 지네요.',
      '1. 지난번 도움에 감사드립니다. 2. 혹시 남는 {cat} {qty}개가 있다면 쪽지함에 부탁드립니다. (여백) 평상 차가 참 좋았어요.',
    ],
    taste:'book', relTarget:'도의현',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 서판을 잠시 내려놓고 주민회 안팎의 소소한 사담을 조용히 나눈다.',
  },
  {
    person:'해원결', paper:'notebook', category:'flora', qty:1,
    wish:{itemIds:['item.room.crop.z19','item.room.ripe.z19','item.yard.crop.z01','item.yard.ripe.z01','item.gift.wildflower'], dishIds:['kitchen.chamomile'], label:'이름꽃 · 캐모마일 · 안개 약초'},
    body:'좋은 소식은 아니지만, 창가 병실 환자분 차도가 아직 더딥니다. 그래도 창턱에 둘 꽃이 보고 싶으시다고 해서요. 이름꽃이나 캐모마일처럼 향이 은은한 것 하나만 나눠 주실 수 있을까요. 요새 다친 데는 없으신가요?',
    coldBody:'지난번엔 병동 일이 겹쳐 여유가 없었습니다, 죄송해요. 창가 환자분 곁에 놓을 꽃이나 향긋한 잎 하나만 부탁드려도 될까요. 요즘 쉴 시간은 있으신지요.',
    reply:'환자분께서 창턱의 꽃을 보며 오랜만에 웃으셨어요. 바쁘실 텐데 챙겨 주셔서 진심으로 고맙습니다. 등반 길에 무리하지 마세요.',
    againCats:['flora','tea','soup','sweet'],
    againTemplates:[
      '별다른 나쁜 소식은 아닙니다. 병동에 {cat} {qty}개쯤 있으면 환자분들이 반기실 것 같아서요. 다친 데는 없으시죠?',
      '지난번엔 덕분에 병실 분위기가 밝아졌습니다. 혹시 남는 {cat} {qty}개 부탁드려도 될까요. 쉴 시간도 꼭 챙기세요.',
    ],
    taste:'flora', relTarget:'천태율',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 창 많은 요양소 병실과 환자들 이야기를 차분하고 따뜻하게 나눈다.',
  },
  {
    person:'천태율', paper:'minutes', category:'soup', qty:1,
    wish:{dishIds:['kitchen.forest-soup','kitchen.cloud-soup','kitchen.cream-soup'], label:'안개 순무 수프 · 구름풀 맑은 국'},
    body:'계단참에서 숨을 고르는 노인 환자분께 드릴 따뜻한 국이 한 그릇 필요합니다. 속이 편한 안개 순무 수프나 맑은 국이면 더 좋겠습니다. 요즘 숨이 차거나 결리는 곳은 없으신지요.',
    coldBody:'지난번엔 제 쪽이 너무 무심하게 굴었습니다. 송구합니다. 계단참 환자분께 드릴 국 한 그릇만 부탁드려도 되겠습니까.',
    reply:'덕분에 환자분 안색이 한결 돌아왔습니다. 약보다 따뜻한 국 한 숟갈이 나을 때가 있지요. 고맙습니다. 밤공기가 차니 목을 감싸고 다니세요.',
    againCats:['soup','hearty','tea','flora'],
    againTemplates:[
      '계단참에 잠시 쉬어 가는 환자가 늘었습니다. 남는 {cat} {qty}개 부탁드려도 되겠습니까. 요즘 컨디션은 괜찮으신지요.',
      '지난번 도움 잘 받았습니다. 여유가 되실 때 {cat} {qty}개만 쪽지함에 넣어 주시면 요긴히 쓰겠습니다. 무리하지 마세요.',
    ],
    taste:'hearty', relTarget:'연혜성',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 계단참 진료 이야기와 틈틈이 맞춰 두는 퍼즐 이야기를 잔잔히 꺼낸다.',
  },
  {
    person:'권파도', paper:'patrol', category:'hearty', qty:2,
    wish:{dishIds:['kitchen.ranch-plate','kitchen.guild-stew','kitchen.turnip-stew'], label:'목장 아침 한 접시 · 든든한 뚝배기'},
    body:'안쪽 복도 양반들이 밥을 자꾸 남긴다 아이가. 그릇 바닥까지 싹 비우게 할 든든한 요리 두 그릇만 보내 주이소. 목장 아침 한 접시 같은 거면 딱 좋을 끼다. 니도 끼니 거르지 마라.',
    coldBody:'아까는 내 목소리가 좀 컸제? 미안하이. 야간 순찰 돌고 배식할 든든한 요리 두 그릇만 넣어 주이소. 겉옷 단추는 좀 잠그고 다니고.',
    reply:'그릇 바닥까지 싹 비운 거 보고 문 닫았다 아이가. 그릇은 깨끗이 씻어 돌려보낸데이. 고맙다! 밤길 조심해서 다니라.',
    againCats:['hearty','soup','bread','tea'],
    againTemplates:[
      '야간 순찰 돌고 나니 복도가 영 썰렁하네. 남는 {cat} {qty}개 있음 쪽지함에 좀 넣어 주이소. 니도 밥 챙겨 묵고!',
      '저번 거 덕분에 그릇 싹 비웠다 아이가. 이번에도 {cat} {qty}개쯤 여유 되나? 바쁘면 괘안타!',
    ],
    taste:'hearty', relTarget:'해원결',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 구수한 사투리로 격리 복도 야간 순찰과 비운 국그릇 이야기를 꺼낸다.',
  },
  {
    person:'연혜성', paper:'minutes', category:'tea', qty:1,
    wish:{minQuality:2, dishKinds:['tea','drink'], label:'★★ 이상의 차'},
    body:'아아…… 오늘 바람이 제법 선선하네요. 밤에 혼자 퍼즐을 맞추려니 찻주전자가 비어 있더군요. 향이 깊게 우러난 ★★ 이상의 차 한 잔만 부탁해도 될까요. 급할 건 없으니 천천히요.',
    coldBody:'저번 자리에서 말이 조금 엇나갔더군요. 먼저 사과드릴게요. 밤에 마실 따뜻한 차 한 잔만 나눠 주시면 기꺼이 잔을 맞추지요.',
    reply:'향이 참 깊더군요. 덕분에 어젯밤 끝내 남았던 퍼즐 귀퉁이 한 조각이 맞았습니다. 감사드려요. 조만간 찻자리 한 번 마련하지요.',
    againCats:['tea','sweet','flora'],
    againTemplates:[
      '아아…… 오늘은 하늘빛이 제법 차분하네요. 혹시 남는 {cat} {qty}개 있으시면 쪽지함에 부탁해도 될까요. 천천히요.',
      '중재 자리가 길어져 찻상이 비었습니다. {cat} {qty}개쯤 나눠 주시면 다음엔 제가 먼저 차를 따르지요.',
    ],
    taste:'tea', relTarget:'천태율',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 나긋한 목소리로 차 향기와 앞뒤가 한결같은 퍼즐 조각 이야기를 나눈다.',
  },
  {
    person:'주연호', paper:'timetable', category:'ranch_food', qty:1,
    wish:{itemIds:['item.ranch.cheese','item.ranch.goat-cheese','item.ranch.truffle-cheese','item.ranch.herb-goat-cheese'], label:'숙성 치즈 · 허브 치즈'},
    body:'사고 보고서 사본을 전하러 유가족 댁에 방문할 예정입니다. 관례상 빈손으로 갈 수 없어 정갈한 목장 먹거리 하나를 구합니다. 보관이 깔끔한 숙성 치즈라면 적합하겠습니다.',
    coldBody:'지난번 기록 확인 과정에서 제 어조가 무례했다면 정정하겠습니다. 방문 관례품으로 쓸 목장 먹거리 하나만 구할 수 있겠습니까.',
    reply:'정시에 전달을 마쳤습니다. 수령인 측의 반응도 안정적이더군요. 도움 주신 사실은 비고란에 정확히 남겨 두겠습니다.',
    againCats:['ranch_food','tea','bread'],
    againTemplates:[
      '방문 일정이 추가되어 관례품을 구합니다. 남는 {cat} {qty}개가 있다면 쪽지함에 부탁드립니다. 출처는 정확히 남기겠습니다.',
      '야간 장부 정리 중 용건만 적습니다. {cat} {qty}개, 가능하시다면 아침 정산 전까지 부탁드립니다.',
    ],
    taste:'book', relTarget:'태사랑',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 장부를 덮고, 문장으로 다 적지 못한 현장 기록과 낡은 소리판 이야기를 건조하게 꺼낸다.',
  },
  {
    person:'태사랑', paper:'notebook', category:'sweet', qty:3,
    wish:{dishIds:['kitchen.milk-pudding','kitchen.berry-tart'], itemIds:['item.gift.caramel-box'], label:'우유 푸딩 · 딸기 타르트 · 캐러멜'},
    body:'요즘 끼니는 잘 챙겨 드시고 계세요? 내일 들를 집들에 아이가 여럿인데 사탕 봉지가 딱 비었지 뭐예요. 달콤한 간식 셋만 나눠 주실 수 있을까요? 부드러운 우유 푸딩이나 타르트면 아이들도 저도 기분이 확 풀릴 거예요.',
    coldBody:'저번엔 서로 생각이 조금 엇갈렸나 봐요. 밥부터 챙겨 드시고 천천히 푸시죠 — 아이들 줄 달콤한 것 셋만 부탁드려도 될까요?',
    reply:'아이들이 어찌나 좋아하던지요! 제 몫으로 하나 남겨 뒀다 저녁에 맛봤는데, 솜씨가 정말 좋으시네요. 다음엔 동생들 얘기도 들려드릴게요.',
    againCats:['sweet','hearty','bread','ranch_food'],
    againTemplates:[
      '밥은 제때 챙겨 드시고 계시죠? 내일 들를 집이 있어서 그러는데, 남는 {cat} {qty}개만 부탁드려도 될까요?',
      '지난번 솜씨가 자꾸 생각나서 적어요. 혹시 {cat} {qty}개 여유 있으시면 쪽지함에 나눠 주실래요?',
    ],
    taste:'sweet', relTarget:'주연호',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 부드러운 미소로 집집마다 들른 이야기와 아래층 맛있는 음식 품평을 건넨다.',
  },
  {
    person:'명이한', paper:'patrol', category:'bread', qty:2,
    wish:{dishIds:['kitchen.lunchbox','kitchen.hearth-bread'], label:'동료 도시락 · 화덕 보리빵'},
    body:'교대 없는 밤입니다. 문 앞에서 한 손으로 먹을 것 둘이 필요합니다. 빵이나 도시락이면 무엇이든 상관없습니다. 아래 복도 바닥이 미끄러우니 지나실 때 발밑을 보십시오.',
    coldBody:'전날 일은 제가 먼저 접겠습니다. 교대 없이 자리를 지켜야 해서 문 앞에서 먹을 것 둘만 부탁드립니다.',
    reply:'잘 받았습니다. 새벽까지 자리에서 버텼습니다. 깊은 문 앞은 소리가 울리니 볼일이 없으면 지나치지 마십시오.',
    againCats:['bread','tea','ranch_food','tool'],
    againTemplates:[
      '야간 근무가 이어집니다. 남는 {cat} {qty}개 부탁드립니다. 맛은 상관없습니다.',
      '지난번 물건 잘 받았습니다. 여유가 되시면 {cat} {qty}개만 쪽지함에 넣어 주십시오. 복도 난간은 낡았으니 기대지 마십시오.',
    ],
    taste:'practical', relTarget:'권파도',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 짧고 건조한 어조로 야간 복도 근무와 권파도의 국그릇 이야기를 담백하게 꺼낸다.',
  },
  {
    person:'탁나비', paper:'kraft', category:'crop', qty:3,
    wish:{itemIds:['item.yard.crop.z03','item.yard.ripe.z03','item.room.crop.z08','item.room.ripe.z08'], label:'붉은 순무 · 서리감자'},
    body:'채석장 쉼참이 똑 떨어졌어. 밭 작물 셋만 빨리 보내 줘. 아삭한 붉은 순무면 돌 깨다 먼지 먹은 목이 싹 내려가거든. 아, 결 좋은 받침돌 캐느라 바빠서 길게 못 써. 그럼!',
    coldBody:'저번엔 내가 성질이 좀 급했어. 됐지? 미안해. 채석장 쉼참으로 밭 작물 셋만 좀 보태 줄래?',
    reply:'딱 제때 왔어! 돌 나르는 애들 기운이 확 살더라. 다음엔 얼음다리 끝에도 놓을 만큼 단단한 받침돌 하나 골라 줄게. 아, 별 뜻은 없고 그냥 답례야!',
    againCats:['crop','hearty','tool','bread'],
    againTemplates:[
      '야, 채석장 쉼참이 또 모자라! 남는 {cat} {qty}개만 좀 보내 줄래? 아, 바쁘면 됐고!',
      '지난번 거 덕에 일꾼들 기운 확 살았어. 혹시 {cat} {qty}개 있으면 또 부탁해. 그럼 나 돌 보러 간다!',
    ],
    taste:'mineral', relTarget:'강서하',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 채석장 돌결 이야기를 신나게 꺼내다 슬쩍 쑥스러워하며 말끝을 흐린다.',
  },
  {
    person:'남궁헌', paper:'minutes', category:'tea', qty:2,
    wish:{dishIds:['kitchen.cress-tea','kitchen.chamomile','kitchen.barley-tea','kitchen.d-4-02-06'], label:'향긋한 잎차 · 물버들 말차'},
    body:'층간 옛 계약의 증언을 들으러 갈 자리가 잡혔습니다. 양측 앞에 놓을 차 두 잔 분량이 필요합니다. 향이 맑은 잎차라면 서로 입을 열기 한결 편하겠지요. 형편이 닿으실 때 부탁드립니다.',
    coldBody:'지난번 자리에서 제 언사가 지나치게 완고했습니다. 송구합니다. 증언 자리에 내놓을 차 두 잔만 부탁드려도 되겠습니까.',
    reply:'덕분에 오래 닫혀 있던 당사자들의 증언을 고르게 들을 수 있었습니다. 균형을 지키는 데 큰 보탬이 되었습니다. 신세를 졌습니다.',
    againCats:['tea','ranch_food','bread','flora'],
    againTemplates:[
      '다시 증언을 청할 자리가 생겼습니다. 여력이 되신다면 {cat} {qty}개 부탁드려도 되겠습니까. 선택은 편히 하십시오.',
      '지난번 배려에 감사드립니다. 혹시 남는 {cat} {qty}개가 있다면 쪽지함에 나누어 주시면 고맙겠습니다.',
    ],
    taste:'book', relTarget:'위새봄',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 차분한 어조로 옛 계약서와 오늘을 살아가는 주민들 이야기를 들려준다.',
  },
  {
    person:'강서하', paper:'kraft', category:'hearty', qty:3,
    wish:{dishIds:['kitchen.guild-roast','kitchen.ranch-plate','kitchen.guild-stew','kitchen.meat-pie'], label:'길드 축하 통구이 · 원정대 고기 파이'},
    body:'오늘 하층 견인줄이 유독 무겁군. 예인조 장정들 배 채울 든든한 요리 셋만 내어 줘라. 큼직한 통구이나 고기 파이면 팔힘이 두 배로 붙지. 너도 체력 좀 챙기고 다녀!',
    coldBody:'저번에 부딪혔던 건 내 쪽에서 먼저 풀지. 뒤끝 남길 시간 없어. 예인조 장정들 먹일 든든한 요리 셋만 부탁한다.',
    reply:'장정들이 배 두드리며 환호하더라! 덕분에 큰 짐 하나 깔끔하게 끌어올렸다. 다음에 네 짐 무거워지면 언제든 불러. 한 끼 내기라도 하자고.',
    againCats:['hearty','brew','soup','bread'],
    againTemplates:[
      '하층 견인 끝내고 나니 배가 고프군! 남는 {cat} {qty}개 있으면 쪽지함에 넣어 줘라. 체력 훈련은 안 빼먹고 있지?',
      '지난번 요리 끝내주더라. 혹시 {cat} {qty}개 여유 있으면 예인조 몫으로 좀 보태 줘. 다음엔 내가 한잔 산다!',
    ],
    taste:'hearty', relTarget:'탁나비',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 호탕한 웃음과 함께 하층 예인조와 체력 단련 이야기를 시원하게 꺼낸다.',
  },
  {
    person:'모세', paper:'cloth', category:'pet', qty:1,
    wish:{label:'애교냥 · 둥지 멍냥이'},
    body:'재해로 부모를 잃고 성소 계단 구석에 웅크린 어린아이가 바깥 기척만 나도 몸을 떨더군요. 뒤뜰의 고양이나 강아지를 하루만 보여 주실 수 있겠어요? 아이 눈높이에 맞춰 앉아 온기를 만지게 해 주면, 내일 아침엔 조금은 숨을 놓을 테지요.',
    coldBody:'지난번 일은 제가 앞서 나간 탓입니다. 급히 서두르다 마음을 놓쳤네요. 겁먹은 아이를 위해 뒤뜰의 멍냥이를 하루만 빌려 주실 수 있겠어요?',
    reply:'아이가 하루 종일 멍냥이 곁을 떠나지 않고 처음으로 웃었습니다. 아이도 멍냥이도 무사히 잘 돌아왔지요. 귀한 온기를 나누어 주셔서 깊이 감사드립니다.',
    againCats:['tea','bread','fiber','flora'],
    againTemplates:[
      '밀려난 이들이 몸을 녹일 자리를 살피고 있습니다. 혹시 남는 {cat} {qty}개를 나누어 주실 수 있겠어요? 급히 챙기진 않으셔도 됩니다.',
      '지난번 따뜻한 배려를 오래 기억하고 있습니다. 여력이 되실 때 {cat} {qty}개만 쪽지함에 부탁드려도 될지요.',
    ],
    taste:'book', relTarget:'남궁헌',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 무릎에 천을 덧댄 흰 겉옷 차림으로, 폐허에서 거둔 아이와 지워진 이름들 이야기를 차분히 건넨다.',
  },
  {
    person:'미리암', paper:'cloth', category:'manure', qty:2,
    wish:{itemIds:['item.room.crop.z19','item.room.ripe.z19','item.room.crop.z12','item.room.ripe.z12','item.ranch.rich-compost','item.ranch.manure'], label:'고급 발효 퇴비 · 이름꽃 · 골수꽃 알뿌리'},
    body:'침식 먹은 잎도 귀한 수확이긴 하지만, 해독약을 달일 모종을 키우려면 독초원 흙에 힘이 좀 더 필요해요. 잘 삭은 거름이나 꽃 작물이 둘쯤 있으면 나눠 주실 수 있을까요? 밭일하실 때 독기 조심하세요.',
    coldBody:'저번에 제가 너무 조심스럽게만 굴었나 봐요. 괜찮으시다면 독초원 흙에 보탤 거름이나 꽃 작물 둘만 나눠 주실 수 있을까요?',
    reply:'덕분에 독초원 흙 냄새가 한결 깊어졌어요. 창턱에 올려 둔 금 간 찻잔 화분에도 푸른 새싹이 뾰족 올라왔답니다. 고마워요.',
    againCats:['manure','flora','crop','tea'],
    againTemplates:[
      '독초원 이랑을 돌보다 안부 겸 적어요. 혹시 남는 {cat} {qty}개 있으시면 나눠 주실 수 있을까요? 손목 무리하지 마세요.',
      '지난번 덕분에 새싹이 튼튼하게 올라왔어요. 여유 되실 때 {cat} {qty}개만 쪽지함에 부탁드려도 될까요.',
    ],
    taste:'flora', relTarget:'카인',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 금 간 찻잔 화분과 흰 찻잔으로 물빛을 재던 이야기를 다정하게 들려준다.',
  },
  {
    person:'카인', paper:'kraft', category:'crop', qty:3,
    wish:{itemIds:['item.room.crop.z05','item.room.ripe.z05','item.room.crop.z15','item.room.ripe.z15'], label:'숯불 고구마 · 잿흙 감자'},
    body:'종루 순찰대가 봉쇄선 위를 도느라 밤까지 파쇄갱 어귀에서 대기해야 하는데 입이 심심하잖아! 화로 불씨에 던져 구워 먹을 밭 작물 셋만 줘 봐. 숯불 고구마면 딱인데.',
    coldBody:'아, 전날 일은 깔끔하게 잊고 넘어가자고. 야간 발파 기다리면서 불씨에 구워 먹을 밭 작물 셋만 부탁해. 다음엔 단면 재밌는 돌 보여 줄게.',
    reply:'불씨에 구워 먹으니 끝내주더라! 위층 판잣집 애한테도 하나 몰래 떼어 줬어. 폭파 단면에서 주운 돌멩이 소매에 닦아서 답례랑 같이 넣어 뒀다.',
    againCats:['crop','hearty','brew','tool'],
    againTemplates:[
      '야, 야영 화로 불이 딱 좋게 올라왔어! 남는 {cat} {qty}개 있으면 쪽지함에 좀 던져 줘 봐.',
      '순찰 비는 시간 기다리려니 심심해 죽겠네. {cat} {qty}개만 좀 챙겨 줄 수 있냐? 다음엔 재밌는 돌 하나 줄게.',
    ],
    taste:'mineral', relTarget:'미리암',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 한쪽이 처진 외투 주머니에서 돌멩이를 꺼내 보이며 뚫어 놓은 지하 통로와 위층 판잣집 부엌 이야기를 툭툭 풀어놓는다.',
  },
  {
    person:'윤가람', paper:'patrol', category:'feather', qty:2,
    wish:{itemIds:['item.ranch.duck-feather','item.ranch.duck-down'], label:'고운 오리 깃털 · 오리털 솜'},
    body:'강풍 구간 지나고 나니 줄 거는 화살 깃이 닳았어. 깃털 둘만 구해 줘. 고운 오리 깃털이면 바람을 덜 타서 조준점이 안 흔들려. ·',
    coldBody:'저번엔 내가 말이 너무 짧았지. 미안. 화살 깃 갈아 끼울 깃털 둘만 구할 수 있어? ·',
    reply:'바람 가르는 소리가 깔끔해졌어. 망루에서 내려다볼 때 네 걸음도 세 번째로 챙겨 볼게. 발부터 잘 디디고 다녀. ·',
    againCats:['feather','cord','tea','bread'],
    againTemplates:[
      '망루 바람이 거세졌어. 남는 {cat} {qty}개 있으면 쪽지함에 넣어 줘. 발밑 조심해. ·',
      '지난번 깃털 덕에 바람이 덜 탔어. 이번엔 {cat} {qty}개만 부탁할게. ·',
    ],
    taste:'practical', relTarget:'차무연',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 망루 기둥의 분필 조준점과 숨비곶 돛줄 이야기를 담담하고 또렷하게 들려준다.',
  },
];

export const GATE_NOTES_28 = Object.freeze(RAW_28.map(entry=>{
  const prof=fixedMailProfile(entry.person);
  const homePlace=prof?.receivePlace || 'bellgate';
  const rewardItem=TOWN_SPECIALTY_GIFT_BY_PLACE[homePlace] || 'item.gift.wildflower';
  return Object.freeze({
    ...entry,
    homePlace,
    rewardItem,
    tasteLabel:TASTE_LABELS[entry.taste] || entry.taste,
  });
}));

export const GATE_NOTE_BY_PERSON = new Map(GATE_NOTES_28.map(e=>[e.person,e]));
export const GATE_PEOPLE_SET = new Set(GATE_NOTES_28.map(e=>e.person));

// 28명 찻자리 손님 프로필 (좋아하는 시간대 0아침/1낮/2저녁/3밤, 핑계 대사 3종 [평소, 비, 다과], 짧은 부탁).
export const PORCH_GUEST_PROFILES = Object.freeze({
  편도아: {slot:1, ex:['실타래를 말리다가… 차 향이 나서요. 잠깐만 앉아도 될까요?','비를 피하려다… 아, 실례가 아니라면 처마만 잠깐…','{item} 냄새에 그만 발이 멈춰서요…'],
    favor:{q:'실타래 색을 못 고르겠어요… 하나만 골라 주실래요?', pick:['쪽빛','치자빛','잇꽃빛'], gift:'편도아의 자투리 실 꼬리표'}},
  원새벽: {slot:0, ex:['소포를 한 집 잘못 들고 왔지 뭐야. 근데 이 냄새는 뭐야?','비 오는 날 배달은 반칙이야, 처마 좀 빌린다!','{item}? 그거 하나만 먹고 가도 돼?'],
    favor:{q:'우편 가방 끈이 풀렸어. 질긴 털이나 실 하나 있어?', needCat:'fiber', needLabel:'털 · 옷감', gift:'소문 조각 · 「물버들뜰 편지 나무에 오래된 편지가 걸렸대」'}},
  채이레: {slot:1, ex:['감정대에서 여기까지 무언가 반짝였다. 확인하러 왔다.','비가 그칠 때까지만. 감정서는 젖으면 안 된다.','{item}. 등급을 매겨 볼 만하다.'],
    favor:{q:'이 돌의 결을 봐 달라. 왼쪽과 오른쪽, 어느 쪽이 먼저 갈라졌나.', pick:['왼쪽','오른쪽'], gift:'감정 끝난 작은 원석'}},
  차무연: {slot:2, ex:['승강로에서 길을 한 번 잘못 들었네. 잠깐만 처마 좀 빌리자.','막배가 비 때문에 늦어. 여기서 한숨 돌리자.','{item} 냄새가 승강로까지 올라오던데?'],
    favor:{q:'아이 승객 하나가 장갑을 잃었어. 털 한 뭉치만?', needCat:'fiber', needLabel:'털 · 옷감', gift:'돛나루 밧줄 매듭 장식'}},
  사현우: {slot:0, ex:['새벽 하중 시험 끝나고… 길개가 이쪽으로 와서요.','…비가 와서요. 형한테는 말하지 말아 주세요.','{item}… 길개 몫도 조금 남겨도 될까요.'],
    favor:{q:'…교량 도면 한 장만 같이 봐 주실래요. 어느 쪽 아치가 나아요?', pick:['둥근 아치','뾰족 아치'], gift:'소문 조각 · 「얼음 교량 새 구간이 다음 달 열린대」'}},
  하늘: {slot:3, ex:['별이 잘 보이는 처마네. 서두르지 않고 앉아 있을게.','빗소리가 좋아서 걸음이 느려졌어.','{item}… 바람에 실려 왔어.'],
    favor:{q:'오늘 밤 가장 먼저 뜬 별, 어느 쪽에서 봤어?', pick:['처마 왼쪽','담장 너머'], gift:'말린 들꽃 한 줌'}},
  명이한: {slot:3, ex:['교대가 없는 밤입니다. 잠깐 앉겠습니다.','비가 그칠 때까지만 있겠습니다.','{item}. 상관없습니다, 마시겠습니다.'],
    favor:{q:'복도 등불 심지가 짧습니다. 남는 게 있습니까.', pick:['건넨다'], gift:'소문 조각 · 「깊은 문 앞 복도가 다음 주 막힌답니다」'}},
  권파도: {slot:2, ex:['배식 끝나고 지나가다 냄새가 나가 들어와 봤심더.','비 오는데 처마 좀 빌리입시더.','{item} 아이가? 한 그릇만 주이소.'],
    favor:{q:'단추가 또 떨어졌는데, 실 좀 있능교?', needCat:'fiber', needLabel:'털 · 옷감', gift:'숨비 말린 해초'}},
  위새봄: {slot:1, ex:['1. 회의가 휴정입니다. 2. 차 향이 납니다. 3. 잠깐 앉겠습니다.','1. 비가 옵니다. 2. 회의록이 젖으면 안 됩니다.','1. {item}가 보입니다. 2. 기록해 두겠습니다.'],
    favor:{q:'1. 회의 안건 순서를 정해야 합니다. 2. 어느 쪽이 먼저일까요.', pick:['우물 보수','장터 날짜'], gift:'소문 조각 · 「주민회가 0층 장터를 하루 늘린대요」'}},
  해원결: {slot:1, ex:['좋은 소식은 아니지만, 요양소 창가 꽃이 졌어요. 그래서 걷다가…','비 오는 날엔 환자들이 잠을 못 자요. 잠깐 숨 돌리러 왔어요.','{item}… 향이 좋아서요. 다친 데는 없어요?'],
    favor:{q:'환자에게 줄 향긋한 꽃이나 잎 한 줌만 나눌 수 있을까요?', needCat:'flora', needLabel:'꽃 · 향 나는 것', gift:'요양소 약초 향낭'}},
  태사랑: {slot:1, ex:['끼니는 챙겼어요? 저는 아이들 데려다주고 오는 길이에요.','비가 와서 아이들이 다 집에 갔어요. 저도 잠깐만요.','{item}, 맛은 제가 꼼꼼히 봐 드릴게요.'],
    favor:{q:'아이들 사탕 봉지에 넣을 것 좀 골라 줄래요?', pick:['꿀 사탕','박하 사탕'], gift:'소문 조각 · 「종문성 축일에 과자 노점이 선대요」'}},
  연혜성: {slot:3, ex:['아아…… 밤바람이 퍼즐 조각처럼 맞지 않네요. 차 향을 따라왔어요.','아아…… 비 오는 밤은 마음이 잘 들려요.','{item}… 고운 것을 두셨네요.'],
    favor:{q:'이 퍼즐 조각, 하늘 쪽일까요 바다 쪽일까요?', pick:['하늘 쪽','바다 쪽'], gift:'퍼즐 조각 하나'}},
  사현서: {slot:0, ex:['[순찰 경유] 예정 시각보다 4분 일찍 도착했습니다. 잠시만 쉬겠습니다.','빗물이 갑판에 고였습니다. 비가 잦아들 때까지 처마를 빌리겠습니다.','{item}. 보급 상태가 양호하군요.'],
    favor:{q:'호위 동선을 둘로 줄였습니다. 어느 쪽이 안전하겠습니까.', pick:['성벽 안쪽 길','수로 다리 쪽'], gift:'소문 조각 · 「돛나루 야간 출항 시각이 바뀐답니다」'}},
  사공묵: {slot:2, ex:['행렬 끝을 둘러보다가 불빛이 보이길래 들렀어.','비 오면 애들 짐이 무거워지거든. 잠깐만 앉았다 갈게.','{item} 냄새가 구수하네. 한 점만 얻어먹을까.'],
    favor:{q:'길 잃은 아이 신발 끈을 다시 묶어야 하는데, 어느 매듭이 덜 풀릴까.', pick:['겹매듭','고리매듭'], gift:'튼튼한 가죽 신발끈'}},
  백해든: {slot:2, ex:['작업장 환기 시간입니다. 마침 이쪽이 조용하더군요.','빗물에 쇳가루가 씻겨 내려갑니다. 잠시만 피하겠습니다.','{item}. 정갈하게 차려 두셨군요.'],
    favor:{q:'권양기 보조 톱니 간격을 봐 주시겠습니까. 조금 좁히는 편이 나을지요.', pick:['조금 좁힌다','지금 그대로 둔다'], gift:'기름 먹인 작은 나사'}},
  위재이: {slot:2, ex:['장터 판이 잠깐 쉬어 가길래 슬쩍 넘어왔지. 자리 비었냐?','비 오는 날은 내기판도 눅눅해지거든. 처마 좀 쓰자.','오, {item}! 공짜면 더 맛있지.'],
    favor:{q:'다음 내기판 경품으로 뭐가 더 잘 팔릴 것 같냐?', pick:['오래된 동전','특제 술병'], gift:'소문 조각 · 「하층 암시장에 특이한 지도가 돌고 있대」'}},
  단우주: {slot:3, ex:['새 골목 축척 재다가 잉크가 식었어. 잠깐만 앉아도 되지?','비가 오면 물 빠지는 길이 새로 보이거든. 여기서 좀 적어 둘게.','{item} 향 좋다. 지도 그릴 때 딱인데.'],
    favor:{q:'이 골목 끝 표시, 어느 기호가 더 눈에 잘 들어와?', pick:['세모 표식','이중 점선'], gift:'접어 둔 골목 약도 조각'}},
  남라온: {slot:0, ex:['태엽새가 여기 평상 냄새를 맡고 내려앉았지 뭐예요!','비 맞으면 태엽에 녹이 슬어요! 잠깐만 피할게요!','우와, {item}다! 한 입만 먹어 봐도 돼요?'],
    favor:{q:'태엽새 새 깃털 색을 고르는 중이에요! 어느 쪽이 멋질까요?', pick:['구리빛','하늘빛'], gift:'반짝이는 작은 톱니바퀴'}},
  도의현: {slot:0, ex:['저, 저기… 새벽 안개가 걷힐 때까지만 잠깐 앉아 있어도 될까요…','비가 와서 밧줄이 미끄러워요… 잠시만 처마 밑에 있을게요.','{item}… 따뜻한 향이 나네요…'],
    favor:{q:'유실물 장부 표지에 붙일 꼬리표 색을 못 정하겠어요…', pick:['연한 베이지','짙은 남색'], gift:'날짜 적힌 유실물 꼬리표'}},
  천태율: {slot:1, ex:['계단참 회진을 마치고 잠시 숨을 고르러 들렀습니다.','비가 내리면 관절이 쑤시는 분들이 늘지요. 잠시 쉬어 가겠습니다.','{item}이군요. 속이 편안해 보이는 차림입니다.'],
    favor:{q:'약초 달이는 불 세기를 두고 고민 중입니다. 어느 편이 나을지요.', pick:['약불에 오래','중불에 짧게'], gift:'잘 말린 약초 봉투'}},
  주연호: {slot:3, ex:['야간 장부 대조를 마쳤습니다. 잠시 조용한 자리가 필요하군요.','기록지가 젖지 않도록 비가 그칠 때까지만 머물겠습니다.','{item}. 출처가 분명한 차림이군요.'],
    favor:{q:'보관함 색인을 정리 중입니다. 날짜순과 인물순 중 어느 쪽이 편할까요.', pick:['날짜순','인물순'], gift:'반듯한 색인 종이 묶음'}},
  탁나비: {slot:1, ex:['채석장 교대 시간 남아서 잠깐 들렀어. 자리 넓네!','비 오면 돌가루가 진흙이 돼서 일 못 해. 처마 좀 빌릴게.','어, {item}! 돌 깨고 나면 이런 게 당기지!'],
    favor:{q:'받침돌 모서리를 다듬어야 하는데, 둥글게 칠까 각지게 칠까?', pick:['둥글게','각지게'], gift:'결 고운 작은 받침돌'}},
  남궁헌: {slot:1, ex:['옛 계약서를 읽다 눈이 피로해 잠시 걸음을 옮겼습니다.','빗소리가 들리는 처마는 마음을 가라앉히기에 좋군요.','{item}의 향이 단정합니다. 한 잔 청해도 될지요.'],
    favor:{q:'증언 기록에 남길 첫 문장, 담백하게 적을까요 자세히 적을까요.', pick:['담백하게','자세히'], gift:'소문 조각 · 「옛 층간 계약 사본이 도서관에 남아 있답니다」'}},
  강서하: {slot:2, ex:['하층 견인 끝내고 내려오는 길이다! 여기 바람 잘 통하네.','비 맞으면서 줄 당겼더니 젖었군. 처마 좀 빌리자!','오, {item}! 딱 기운 날 차림이잖아!'],
    favor:{q:'예인조 아침 훈련 순서를 바꾸려는데, 뭐부터 시킬까?', pick:['달리기 먼저','밧줄 당기기 먼저'], gift:'두툼한 송진 가루 주머니'}},
  모세: {slot:0, ex:['설교를 마치고 잠시 숨을 고를 조용한 처마를 찾았습니다.','비가 그치면 기다리는 이들에게 다시 내려가 봐야지요. 잠시 앉겠습니다.','{item}을 차려 두셨군요. 따뜻한 배려가 느껴집니다.'],
    favor:{q:'성소 촛대 옆에 둘 천을 고르는 중입니다. 어느 빛깔이 마음을 가라앉힐까요.', pick:['해질녘 잿빛','차분한 풀빛'], gift:'정갈히 접은 흰 손수건'}},
  미리암: {slot:0, ex:['독초원 약솥 불을 줄여 두고 걷다가 향기에 이끌렸어요.','비가 오면 깨진 색유리 창에 빗방울 듣는 소리가 참 좋아요. 잠깐만 쉬어 갈게요.','{item}… 참 다정한 냄새가 나네요.'],
    favor:{q:'독기 없는 화분에 따로 옮겨 심을 허브를 고르고 있어요. 어느 쪽이 먼저일까요?', pick:['캐모마일','박하'], gift:'작은 허브 씨앗 봉투'}},
  카인: {slot:2, ex:['봉쇄선 순찰대 눈 피해서 나왔는데 쉬어 갈 데가 여기뿐이네. 앉아도 되지?','비 오면 화약 자루가 눅눅해져서 별로야. 잠깐만 피할게.','오, {item}! 숯불 없어도 맛있겠는데?'],
    favor:{q:'폭파 단면에서 주운 돌멩이가 둘 남았는데, 어느 쪽이 더 반짝이냐?', pick:['푸른빛 도는 돌','검붉은 돌'], gift:'소매로 닦은 반짝이는 돌멩이'}},
  윤가람: {slot:3, ex:['망루 교대 끝났어. 바람 덜 부는 처마라 잠깐 앉을게.','비 오는 날엔 시야가 짧아져서 망루에서 내려왔어.','{item}. 잘 먹을게.'],
    favor:{q:'화살깃 길이를 조금 손보려는데, 바람 강한 날엔 어느 쪽이 나을까.', pick:['짧고 단단하게','길고 얇게'], gift:'분필 자국 남은 화살깃 하나'}},
});

export function porchGuestProfile(person) {
  return PORCH_GUEST_PROFILES[person] || {
    slot:1,
    ex:['처마 밑이 조용해서 잠시 들렀어.','비를 피하려다 잠깐 처마를 빌릴게.','{item} 냄새가 좋아서 발이 멈췄어.'],
    favor:{q:'오늘 차림 가운데 어느 쪽이 가장 마음에 들어?', pick:['따뜻한 차','달콤한 간식'], gift:'작은 기념품'},
  };
}

// ------------------------------------------------------------------ 저장 상태 · 검증 (순수 함수)

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;
const validArrivalSlots = slots=>plain(slots) && Object.keys(slots).length<=12
  && Object.entries(slots).every(([key,value])=>/^\d+:[0-3]$/u.test(key) && whole(Number(key.split(':')[0])) && value===true);

export function gateNoteBody(note) {
  const entry=GATE_NOTE_BY_PERSON.get(note?.from);
  if (note?.kind==='reply') return note.replyText || entry?.reply || '';
  if (note?.kind==='again') return note.body || '';
  return note?.cold ? (entry?.coldBody || entry?.body || '') : (entry?.body || '');
}

export function porchFrequency(state) {
  const frequency=state?.tower?.yard?.gate?.settings?.frequency;
  return typeof frequency==='string' && Object.hasOwn(PORCH_FREQUENCIES, frequency) ? frequency : '보통';
}

export function initialGate() {
  return {
    v:1,
    settings:{frequency:'보통'},
    board:[],
    box:[],
    steps:{},
    again:{},
    tea:{itemId:null, prop:'porch-spice', props:['porch-spice'], deco:{...PORCH_DECO_DEFAULT}, tray:[null,null,null], setAt:0},
    lastMorning:-1,
    lastSlotKey:'',
    arrivalSlots:{},
    todayDay:-1,
    todayCount:0,
    guests:[],
    traces:[],
    rest:{},
    book:{},
    rareSeenDay:-999,
    teaLetter:{},
    log:[],
  };
}

// 걸린 장식 id 목록(칸 순서).
export function porchDecoIds(deco) {
  if (!plain(deco)) return [];
  return PORCH_DECO_SLOTS.map(s=>{
    const id=porchPropId(deco[s.id]);
    return PORCH_PROP_BY_ID.get(id)?.slot===s.id ? id : null;
  }).filter(Boolean);
}

export function restoreGate(yard) {
  if (!plain(yard)) return;
  if (!Object.hasOwn(yard,'gate') || !plain(yard.gate)) yard.gate=initialGate();
  const g=yard.gate;
  if (!plain(g.settings)) g.settings={};
  if (typeof g.settings.frequency!=='string' || !Object.hasOwn(PORCH_FREQUENCIES, g.settings.frequency)) g.settings.frequency='보통';
  if (!Array.isArray(g.board)) g.board=[];
  if (!Array.isArray(g.box)) g.box=[];
  if (!plain(g.steps)) g.steps={};
  if (!plain(g.again)) g.again={};
  if (!plain(g.tea)) g.tea={itemId:null, prop:'porch-spice', props:['porch-spice'], setAt:0};
  // 단일 prop·복수 props·슬롯별 deco 모두 4종으로 통합한다. 명시적으로 빈 칸은 그대로 둔다.
  if (!plain(g.tea.deco)) {
    const old=Array.isArray(g.tea.props) ? g.tea.props : (g.tea.prop ? [g.tea.prop] : []);
    g.tea.deco={light:null, eaves:null, deckL:null, deckR:null};
    for (const id of old) { const p=PORCH_PROP_BY_ID.get(porchPropId(id)); if (p && !g.tea.deco[p.slot]) g.tea.deco[p.slot]=p.id; }
  }
  for (const slot of PORCH_DECO_SLOTS) {
    const id=porchPropId(g.tea.deco[slot.id]);
    g.tea.deco[slot.id]=PORCH_PROP_BY_ID.get(id)?.slot===slot.id ? id : null;
  }
  for (const k of Object.keys(g.tea.deco)) if (!PORCH_DECO_SLOTS.some(s=>s.id===k)) delete g.tea.deco[k];
  g.tea.props=porchDecoIds(g.tea.deco);
  g.tea.prop=g.tea.props[0] || null;
  if (!Array.isArray(g.tea.tray)) g.tea.tray=[null,null,null];
  const trayCap=yard.upgrades?.owned?.includes('porch-cupboard') ? PORCH_TRAY_UPGRADED_MAX : PORCH_TRAY_MAX;
  g.tea.tray=[0,1,2].map(i=>{
    const t=g.tea.tray[i];
    return plain(t) && typeof t.itemId==='string' && t.itemId && Number.isSafeInteger(t.qty) && t.qty>=1
      ? {itemId:t.itemId, qty:Math.min(trayCap,t.qty), at:whole(t.at) ? t.at : 0, ...(t.fresh ? {fresh:true} : {})} : null;
  });
  if (!Number.isSafeInteger(g.lastMorning)) g.lastMorning=-1;
  if (typeof g.lastSlotKey!=='string') g.lastSlotKey='';
  // 예전 기록은 정산 시 현재 손님·들른 이력으로 한도 사용 여부를 복구한다.
  if (g.arrivalSlots!==undefined && !validArrivalSlots(g.arrivalSlots)) g.arrivalSlots={};
  if (!Number.isSafeInteger(g.todayDay)) g.todayDay=-1;
  if (!whole(g.todayCount)) g.todayCount=0;
  if (!Array.isArray(g.guests)) g.guests=[];
  if (!Array.isArray(g.traces)) g.traces=[];
  if (!plain(g.rest)) g.rest={};
  if (!plain(g.restClose)) g.restClose={};
  if (g.slotRoll!==undefined && !(plain(g.slotRoll) && typeof g.slotRoll.key==='string' && Number.isFinite(g.slotRoll.p))) delete g.slotRoll;
  if (g.beatKey!==undefined && typeof g.beatKey!=='string') delete g.beatKey;
  if (g.dropSlot!==undefined && !(plain(g.dropSlot) && typeof g.dropSlot.key==='string' && Number.isSafeInteger(g.dropSlot.n))) delete g.dropSlot;
  if (!plain(g.book)) g.book={};
  if (!Number.isSafeInteger(g.rareSeenDay)) g.rareSeenDay=-999;
  if (!plain(g.teaLetter)) g.teaLetter={};
  if (!Array.isArray(g.log)) g.log=[];
}

function validBoardNote(n) {
  if (!plain(n)) return false;
  if (typeof n.id!=='string' || !n.id || n.id.length>80) return false;
  if (!GATE_PEOPLE_SET.has(n.from)) return false;
  if (!['first','again','reply','expired'].includes(n.kind)) return false;
  if (!Object.hasOwn(GATE_CATEGORIES,n.cat)) return false;
  if (!Number.isSafeInteger(n.qty) || n.qty<1 || n.qty>20) return false;
  if (!Number.isSafeInteger(n.postedAt) || n.postedAt<0) return false;
  if (!Object.hasOwn(GATE_PAPERS,n.paper)) return false;
  if (n.src!==undefined && n.src!=='morning' && n.src!=='tea') return false;
  if (n.postedSlot!==undefined && (!Number.isSafeInteger(n.postedSlot) || n.postedSlot<0 || n.postedSlot>3)) return false;
  return true;
}

function validBoxItem(b) {
  if (!plain(b)) return false;
  return typeof b.noteId==='string' && b.noteId.length>0 && b.noteId.length<=80 &&
    GATE_PEOPLE_SET.has(b.from) &&
    typeof b.itemId==='string' && b.itemId.length>0 && b.itemId.length<=120 &&
    Number.isSafeInteger(b.qty) && b.qty>=1 && b.qty<=20 &&
    whole(b.placedAt) && whole(b.settleAt) && typeof b.isWish==='boolean';
}

function validTeaGuest(gst) {
  if (!plain(gst)) return false;
  if (typeof gst.person!=='string' || !gst.person || gst.person.length>40) return false;
  if (!['L','R','G','F'].includes(gst.seat)) return false;
  if (!['heart','note','dots','drop','bang','star'].includes(gst.mood)) return false;
  if (gst.rare!==undefined && typeof gst.rare!=='boolean') return false;
  if (gst.first!==undefined && typeof gst.first!=='boolean') return false;
  if (gst.close!==undefined && typeof gst.close!=='boolean') return false;
  if (gst.dropIn!==undefined && typeof gst.dropIn!=='boolean') return false;
  if (gst.leaveAt!==undefined && !Number.isSafeInteger(gst.leaveAt)) return false;
  if (gst.done!==undefined && !plain(gst.done)) return false;
  return true;
}

function validTrace(tr) {
  if (!plain(tr)) return false;
  return typeof tr.person==='string' && tr.person.length>0 && tr.person.length<=40 &&
    (tr.ate===null || tr.ate===undefined || typeof tr.ate==='string');
}

export function validGate(g) {
  if (g===undefined) return true;
  if (!plain(g) || g.v!==1) return false;
  if (g.settings!==undefined && (!plain(g.settings) || typeof g.settings.frequency!=='string' || !Object.hasOwn(PORCH_FREQUENCIES, g.settings.frequency))) return false;
  if (!Array.isArray(g.board) || g.board.length>12 || !g.board.every(validBoardNote)) return false;
  if (!Array.isArray(g.box) || g.box.length>6 || !g.box.every(validBoxItem)) return false;
  if (!plain(g.steps)) return false;
  for (const [k,v] of Object.entries(g.steps)) {
    if (!GATE_PEOPLE_SET.has(k) || !plain(v) || !Number.isSafeInteger(v.step) || v.step<0 || v.step>4) return false;
  }
  if (!plain(g.again)) return false;
  for (const [k,v] of Object.entries(g.again)) {
    if (!GATE_PEOPLE_SET.has(k) || !Number.isSafeInteger(v) || v<-1) return false;
  }
  if (g.tea!==undefined) {
    if (!plain(g.tea)) return false;
    if (g.tea.itemId!==null && (typeof g.tea.itemId!=='string' || g.tea.itemId.length>120)) return false;
    if (g.tea.prop!==null && !porchPropId(g.tea.prop)) return false;
    if (g.tea.props!==undefined) {
      // 과거 최대 11종 목록은 읽기를 허용하고, restoreGate에서 슬롯별 한 종류로 합친다.
      if (!Array.isArray(g.tea.props) || g.tea.props.length>PORCH_PROPS.length+Object.keys(LEGACY_PORCH_PROPS).length) return false;
      if (!g.tea.props.every(id=>porchPropId(id)) || new Set(g.tea.props).size!==g.tea.props.length) return false;
    }
    if (!whole(g.tea.setAt ?? 0)) return false;
    if (g.tea.deco!==undefined) {
      if (!plain(g.tea.deco)) return false;
      for (const [k,v] of Object.entries(g.tea.deco)) {
        if (!PORCH_DECO_SLOTS.some(s=>s.id===k)) return false;
        if (v!==null && PORCH_PROP_BY_ID.get(porchPropId(v))?.slot!==k) return false;
      }
    }
    if (g.tea.tray!==undefined) {
      if (!Array.isArray(g.tea.tray) || g.tea.tray.length!==PORCH_TRAY_SLOTS.length) return false;
      for (const t of g.tea.tray) {
        if (t===null) continue;
        if (!plain(t) || typeof t.itemId!=='string' || !t.itemId || t.itemId.length>120) return false;
        if (!Number.isSafeInteger(t.qty) || t.qty<1 || t.qty>PORCH_TRAY_UPGRADED_MAX) return false;
        if (t.at!==undefined && !whole(t.at)) return false;
        if (t.fresh!==undefined && typeof t.fresh!=='boolean') return false;
      }
    }
  }
  if (!Number.isSafeInteger(g.lastMorning) || g.lastMorning<-1) return false;
  if (g.lastSlotKey!==undefined && (typeof g.lastSlotKey!=='string' || g.lastSlotKey.length>40)) return false;
  if (g.arrivalSlots!==undefined && !validArrivalSlots(g.arrivalSlots)) return false;
  if (g.todayDay!==undefined && !Number.isSafeInteger(g.todayDay)) return false;
  if (g.todayCount!==undefined && (!whole(g.todayCount) || g.todayCount>20)) return false;
  if (g.guests!==undefined && (!Array.isArray(g.guests) || g.guests.length>6 || !g.guests.every(validTeaGuest))) return false;
  if (g.traces!==undefined && (!Array.isArray(g.traces) || g.traces.length>12 || !g.traces.every(validTrace))) return false;
  if (g.rest!==undefined) {
    if (!plain(g.rest)) return false;
    for (const [k,v] of Object.entries(g.rest)) {
      if (!GATE_PEOPLE_SET.has(k) || !Number.isSafeInteger(v)) return false;
    }
  }
  if (g.book!==undefined) {
    if (!plain(g.book)) return false;
    for (const [k,v] of Object.entries(g.book)) {
      if (!GATE_PEOPLE_SET.has(k) || !plain(v) || !whole(v.visits ?? 0)) return false;
    }
  }
  if (g.rareSeenDay!==undefined && !Number.isSafeInteger(g.rareSeenDay)) return false;
  if (g.restClose!==undefined) {
    if (!plain(g.restClose) || Object.keys(g.restClose).length>80) return false;
    for (const [k,v] of Object.entries(g.restClose)) {
      if (!k || k.length>40 || !Number.isSafeInteger(v)) return false;
    }
  }
  if (g.beatKey!==undefined && (typeof g.beatKey!=='string' || g.beatKey.length>40)) return false;
  if (g.dropSlot!==undefined && (!plain(g.dropSlot) || typeof g.dropSlot.key!=='string' || g.dropSlot.key.length>40 || !Number.isSafeInteger(g.dropSlot.n) || g.dropSlot.n<0 || g.dropSlot.n>9)) return false;
  if (g.slotRoll!==undefined) {
    if (!plain(g.slotRoll) || typeof g.slotRoll.key!=='string' || g.slotRoll.key.length>40) return false;
    if (!Number.isFinite(g.slotRoll.p) || g.slotRoll.p<0 || g.slotRoll.p>1) return false;
  }
  if (g.teaLetter!==undefined) {
    if (!plain(g.teaLetter)) return false;
    for (const [k,v] of Object.entries(g.teaLetter)) {
      if (!GATE_PEOPLE_SET.has(k) || typeof v!=='boolean') return false;
    }
  }
  if (!Array.isArray(g.log) || g.log.length>GATE_LOG_LIMIT || !g.log.every(l=>typeof l==='string' && l.length<=240)) return false;
  return true;
}

// mail.js · stroll.js용 경량 순수 조회 (순환 참조 없음).
export function isGateOpenBond(state, person) {
  return (state?.tower?.yard?.gate?.steps?.[person]?.step ?? 0) >= 4;
}

export function hasPorchTeaLetter(state, person) {
  return Boolean(state?.tower?.yard?.gate?.teaLetter?.[person]);
}

export function gateOpenBondAtPlace(state, placeId) {
  if (!placeId) return false;
  const steps=state?.tower?.yard?.gate?.steps;
  if (!plain(steps)) return false;
  for (const [person,rec] of Object.entries(steps)) {
    if ((rec?.step ?? 0)>=4 && GATE_NOTE_BY_PERSON.get(person)?.homePlace===placeId) return true;
  }
  return false;
}
