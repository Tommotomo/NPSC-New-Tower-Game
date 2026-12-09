// 뒤뜰 7번째 갈피 「평상」 — 28명 정본 부탁 원고 · 갈래 판정 · 상태 검증.
// yard.js · mail.js · stroll.js와 순환 참조를 피하기 위해 정적 데이터와 순수 조회 함수만 둔다.
import {GARDEN_CROPS} from './yard-data.js';
import {RANCH_PRODUCE_ITEMS} from './ranch-data.js';
import {KITCHEN_DISHES,kitchenDishByItem,kitchenQualityOf} from './kitchen-data.js';
import {LAB_PROJECTS} from './lab-data.js';
import {TOWN_SPECIALTY_GIFT_BY_PLACE,fixedMailProfile} from './mail-data.js';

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

// 평상 처마 · 바닥 장식 (원본 1× 픽셀, 크기는 그림마다 다르다).
// w×h = 그림 크기, ax·ay = 그림 안의 기준점(매다는 끈 끝 / 바닥에 닿는 점), x·y = 평상 그림(552×212)에서 그 기준점이 놓이는 자리.
// 바닥 그림자는 그림에 반투명으로 들어 있다. 한 번에 하나만 건다(12월 10일 B안).
export const PORCH_PROPS = Object.freeze([
  {id:'porch-windbell', name:'푸른 유리 풍경', file:'porch-windbell.png', slot:'eaves', mount:'hang', w:16, h:40, ax:8, ay:0, x:422, y:16, note:'처마 끝에 매달아 두는 유리 풍경. 바람이 스칠 때마다 맑은 소리가 난다.'},
  {id:'porch-lantern', name:'종이 등불', file:'porch-lantern.png', slot:'eavesRight', mount:'hang', w:24, h:40, ax:12, ay:0, x:462, y:16, note:'해 질 녘 평상을 은은히 비추는 종이 등불.'},
  {id:'porch-brazier', name:'무쇠 숯화로', file:'porch-brazier.png', slot:'deckLeft', mount:'floor', w:32, h:34, ax:16, ay:29, x:222, y:150, note:'찻주전자를 데우거나 손을 녹이기 좋은 작은 무쇠 화로.'},
  {id:'porch-umbrella', name:'대나무 우산꽂이', file:'porch-umbrella.png', slot:'post', mount:'floor', w:24, h:50, ax:12, ay:47, x:362, y:99, note:'비 오는 날 찾아온 손님이 우산을 세워 둘 수 있는 우산꽂이.'},
]);
export const PORCH_PROP_BY_ID = new Map(PORCH_PROPS.map(p=>[p.id,p]));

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
  'item.yard.crop.z07','item.yard.ripe.z07',
  'item.yard.crop.z12','item.yard.ripe.z12',
  'item.yard.crop.z17','item.yard.ripe.z17',
  'item.yard.crop.z19','item.yard.ripe.z19',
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

export function isTeaTrayItem(id) {
  if (!id) return false;
  const dish=kitchenDishByItem.get(id);
  if (dish && ['tea','drink','dessert','bread','snack'].includes(dish.kind)) return true;
  return ['item.gift.black-tea','item.gift.caramel-box','item.gift.honey-cake','item.lab.cress-tea'].includes(id);
}

// 28명 정본 인물 첫 부탁 원고.
// revealRelIdx: castCanon[person].relationships 중 비비밀 인연 인덱스 (가나안 비밀 보호).
const RAW_28 = [
  {
    person:'차무연', paper:'kraft', category:'fiber', qty:1,
    wish:{itemIds:['item.ranch.rabbit-fur','item.ranch.rabbit-yarn','item.ranch.rabbit-felt'], label:'토끼털'},
    body:'아이 승객들 손이 시려. 장갑 뜰 털 좀 있나? 보드라운 토끼털이면 꼬마들이 제일 좋아하더군.',
    coldBody:'저번 일은 미안하게 됐소. 빈말 대신 부탁 하나만 하지 — 아이 승객들 장갑 뜰 털 좀 남으면 나눠 줄 수 있나.',
    reply:'고맙소. 아이들 손이 제법 따뜻해졌어. 다음에 돛나루 들르면 배편 자리 하나 비워 두지.',
    taste:'textile', relTarget:'사현서',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 아이 승객 장갑 이야기로 말문을 연다.',
  },
  {
    person:'사현서', paper:'timetable', category:'bread', qty:2,
    wish:{dishIds:['kitchen.lunchbox'], label:'동료 도시락'},
    body:'내일 06:40 출항. 현우 몫까지 둘. 들고 먹기 좋은 도시락이면 더 좋겠습니다.',
    coldBody:'지난번 일은 제가 경솔했습니다. 사과 대신 부탁을 남깁니다. 내일 06:40 출항 전, 현우 몫까지 둘만 구할 수 있겠습니까.',
    reply:'06:35 수령 확인. 현우가 남기지 않고 다 먹었습니다. 빚을 졌습니다.',
    taste:'practical', relTarget:'사현우',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 단정한 태도 너머로 동생 현우 이야기를 조금 꺼낸다.',
  },
  {
    person:'사현우', paper:'notebook', category:'bread', qty:3,
    wish:{dishIds:['kitchen.honey-cake','kitchen.hearth-bread'], label:'꿀 케이크'},
    body:'다리 공사장에 길짐승이 늘었어요. 빵이… 조금. 달콤한 꿀 케이크면 더 반가울 것 같아요.',
    coldBody:'저번에 제대로 말씀을 못 드렸어요… 괜찮으시다면, 다리 공사장 앞 길짐승들 줄 빵을 조금만 나눠 주실 수 있을까요.',
    reply:'고마워요. 덕분에 공사장 근처가 조용해졌어요. 형한테도 조금 나눠 줬어요.',
    taste:'sweet', relTarget:'사현서',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 조용히 다리 공사장 풍경 이야기를 들려준다.',
  },
  {
    person:'원새벽', paper:'kraft', category:'sweet', qty:2,
    wish:{dishIds:['kitchen.mirror-slice','kitchen.honey-cake','kitchen.milk-pudding'], itemIds:['item.gift.caramel-box'], label:'달콤한 간식'},
    body:'배달길 주머니가 텅 비었어! 단 거 아무거나! 한입에 쏙 들어가는 꿀 과자면 최고고! — 직접 들고 감',
    coldBody:'저번엔 내가 너무 성급했어, 미안! 화해 겸 부탁 하나만 — 배달길에 먹을 단 거 두 개만 챙겨 줄 수 있어?',
    reply:'살았다! 덕분에 종문성 골목 세 바퀴를 거뜬히 돌았어. 다음엔 지름길 하나 알려 줄게!',
    taste:'practical', relTarget:'차무연',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 배달길 골목 이야기를 신나게 풀어놓는다.',
  },
  {
    person:'사공묵', paper:'patrol', category:'hearty', qty:2,
    wish:{dishIds:['kitchen.turnip-stew','kitchen.guild-stew'], label:'붉은 순무 스튜'},
    body:'행렬 후미에 아이가 셋이오. 따뜻한 걸로 두 그릇. 김이 모락모락 나는 순무 스튜면 더할 나위 없겠소.',
    coldBody:'지난번 내 말이 거칠었소. 염치없지만 행렬 후미 아이들 몫으로 따뜻한 요리 두 그릇만 부탁하오.',
    reply:'아이들이 그릇 바닥까지 비웠소. 갚을 자리가 생기면 잊지 않겠소.',
    taste:'hearty', relTarget:'편도아',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 묵직한 말투로 길 위 아이들 이야기를 건넨다.',
  },
  {
    person:'백해든', paper:'kraft', category:'cord', qty:1,
    wish:{itemIds:['item.ranch.horsehair-cord','item.lab.bronze-oil'], label:'말총 끈'},
    body:'권양기 축이 운다. 끽끽거려 귀가 따갑군. 질긴 끈이 하나 필요하다. 튼튼한 말총 끈이면 딱이지.',
    coldBody:'전에 언성이 높아졌던 건 내가 굽히지. 대신 권양기 축 묶을 질긴 끈 하나만 구해 줄 수 있나.',
    reply:'축 소리가 멎었다. 손재주가 제법이군. 다음에 공방 앞을 지나면 차라도 한 잔 들지.',
    taste:'mineral', relTarget:'남라온',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 공방 연장 손질 이야기로 차분히 대화를 잇는다.',
  },
  {
    person:'위재이', paper:'timetable', category:'brew', qty:1,
    wish:{dishIds:['kitchen.toast-ale','kitchen.d-4-06-08','kitchen.d-4-01-01'], label:'원정 축배 에일 · 흑맥주'},
    body:'장터 내기판 경품. 한 병이면 된다. 값은 쳐 줄게. 진한 흑맥주나 축배 에일이면 판이 살지.',
    coldBody:'저번 건 깔끔하게 털고 가자고. 내기판 경품으로 술 한 병만 구해 줘. 빚은 빚대로 갚아 줄게.',
    reply:'내기판 분위기 제대로 살았어. 약속한 몫 챙겨 보낸다. 다음엔 같이 한 판 붙자고.',
    taste:'book', relTarget:'채이레',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 장터 뒤편 소식과 호위 수당 이야기를 가볍게 꺼낸다.',
  },
  {
    person:'편도아', paper:'cloth', category:'fiber', qty:2,
    wish:{itemIds:['item.ranch.wool.white','item.ranch.wool.lightbrown','item.ranch.wool.brown','item.ranch.wool.grey','item.ranch.wool.black','item.ranch.wool-yarn'], label:'양털'},
    body:'실이 다 떨어져서요… 아, 아니에요. 괜찮아요. 그래도 혹시 남는 양털이 있으면, 장터 천막 귀퉁이가 조금 휑해서요.',
    coldBody:'저번에 괜히 어색하게 만들어서 죄송해요… 혹시 남는 털이나 옷감이 두 개쯤 있으면 나눠 주실 수 있을까요.',
    reply:'정말 고마워요. 천막 귀퉁이를 말끔히 기웠어요. 작은 답례를 같이 남겨 둡니다.',
    taste:'textile', relTarget:'사공묵',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 조심스럽게 천막 바느질 이야기를 꺼낸다.',
  },
  {
    person:'단우주', paper:'notebook', category:'tea', qty:1,
    wish:{dishIds:['kitchen.barley-tea'], label:'보급대 보리차'},
    body:'그려 준 길값 대신 차 한 잔이면 돼. 구수하게 볶은 보리차면 지도 그릴 때 손이 덜 굳거든.',
    coldBody:'전에 내가 퉁명스럽게 굴었지. 미안. 길값 셈 치고 따뜻한 차 한 잔만 쪽지함에 넣어 줘.',
    reply:'향 좋네. 덕분에 안개 골목 축척까지 마저 그렸어. 여백에 작은 지름길 하나 그려 뒀다.',
    taste:'book', relTarget:'원새벽',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 새로 그려 둔 골목 지도 이야기를 슬쩍 들려준다.',
  },
  {
    person:'하늘', paper:'notebook', category:'tea', qty:1,
    wish:{dishIds:['kitchen.chamomile'], label:'캐모마일 차'},
    body:'별 보는 밤, 손 녹일 것을. 은은한 캐모마일 향이 나면 밤하늘이 더 또렷해져요.',
    coldBody:'지난번엔 마음이 조금 엇갈렸네요. 오늘 밤 별을 보며 손 녹일 차 한 잔만 부탁해도 될까요.',
    reply:'따뜻했어요. 어젯밤 별자리가 유난히 맑더군요. 고맙습니다.',
    taste:'flora', relTarget:'남라온',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 밤하늘 징조와 조용한 들판 이야기를 나눈다.',
  },
  {
    person:'남라온', paper:'notebook', category:'sweet', qty:2,
    wish:{dishIds:['kitchen.milk-pudding'], label:'우유 푸딩'},
    body:'태엽새 첫 비행 축하… 아니 그냥 간식! 말랑말랑한 우유 푸딩이면 두 배로 신날 텐데!',
    coldBody:'저번엔 내가 괜히 뾰로통했어, 미안해! 화해 기념으로 달콤한 간식 두 개만 부탁해도 돼?',
    reply:'와아, 진짜 맛있어! 태엽새도 덕분에 한 바퀴 더 높이 날았어! 고마워!',
    taste:'craft', relTarget:'백해든',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 태엽새 새 날개 이야기를 신나게 들려준다.',
  },
  {
    person:'채이레', paper:'minutes', category:'tool', qty:1,
    wish:{itemIds:['item.lab.bronze-oil','item.lab.mist-salve','item.lab.horn-sachet'], label:'연구실 도구'},
    body:'감정대 도구가 낡았어요. 쓸 만한 원정 도구 하나만 구할 수 있을까요. 손에 잘 익는 것이라면 더 좋겠네요.',
    coldBody:'지난번 일은 유감이었어요. 감정은 접어 두고 부탁 하나만 드릴게요. 감정대에서 쓸 도구 하나만 부탁합니다.',
    reply:'마감이 아주 깔끔하더군요. 봉인 감정 작업이 한결 수월해졌습니다. 사례를 남깁니다.',
    taste:'mineral', relTarget:'위재이',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 유물 감정과 봉인 낙인 이야기를 정갈하게 건넨다.',
  },
  {
    person:'도의현', paper:'cloth', category:'tea', qty:1,
    wish:{dishIds:['kitchen.cress-tea','kitchen.barley-tea'], label:'물냉이 꿀차'},
    body:'새벽에 밧줄 매러 나가요. 따뜻한 게 있으면… 목이 덜 잠길 텐데. 물냉이 꿀차 같은 거요.',
    coldBody:'저번에 제가 말을 너무 짧게 했어요… 미안합니다. 새벽 출근길에 마실 따뜻한 차 한 잔만 부탁드려도 될까요.',
    reply:'새벽 안개 속에서 오래 따뜻했어요. 정말 고맙습니다. 조심해서 다녀오세요.',
    taste:'tea', relTarget:'위새봄',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 새벽 밧줄 작업과 조용한 등잔불 이야기를 나눈다.',
  },
  {
    person:'위새봄', paper:'minutes', category:'bread', qty:4,
    wish:{dishIds:['kitchen.hearth-bread'], label:'화덕 보리빵'},
    body:'1. 주민회 회의가 길어집니다. 2. 나눌 것이 없습니다. 3. 화덕 보리빵이면 더할 나위 없습니다. (여백) 뒤뜰이 예쁘다고 들었어요.',
    coldBody:'1. 지난번 응대가 딱딱했다면 사과드립니다. 2. 회의가 길어져 나눌 빵이나 과자 넷이 필요합니다.',
    reply:'1. 정시 수령했습니다. 2. 회의가 원만히 끝났습니다. 3. 다음엔 차분히 인사드리겠습니다.',
    taste:'book', relTarget:'도의현',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 문서 서식을 잠시 내려놓고 소소한 사담을 나눈다.',
  },
  {
    person:'해원결', paper:'notebook', category:'flora', qty:1,
    wish:{dishIds:['kitchen.chamomile'], itemIds:['item.yard.crop.z19','item.yard.ripe.z19','item.gift.wildflower'], label:'캐모마일 · 이름꽃'},
    body:'좋은 소식은 아니지만, 창가 환자가 꽃을 보고 싶대요. 향이 은은한 꽃이나 찻잎 하나만 나눠 주실 수 있을까요.',
    coldBody:'지난번엔 제가 여유가 없었어요, 죄송해요. 창가 환자분 곁에 놓을 꽃이나 향긋한 잎 하나만 부탁드려도 될까요.',
    reply:'환자분 표정이 한결 밝아졌어요. 바쁘실 텐데 챙겨 주셔서 진심으로 고맙습니다.',
    taste:'flora', relTarget:'천태율',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 병실 창가 햇볕과 환자들 이야기를 따뜻하게 나눈다.',
  },
  {
    person:'천태율', paper:'minutes', category:'soup', qty:1,
    wish:{dishIds:['kitchen.forest-soup'], label:'안개 순무 수프'},
    body:'계단참 환자들 숨 돌릴 국 한 그릇만 부탁할게. 속이 편안한 안개 순무 수프면 딱 좋겠어.',
    coldBody:'저번 일은 내 쪽이 무심했네. 미안해. 계단참 환자들 먹일 따뜻한 국 한 그릇만 부탁해도 될까.',
    reply:'덕분에 다들 한숨 돌렸어. 진맥보다 따뜻한 국 한 숟갈이 나을 때가 있지. 고마워.',
    taste:'hearty', relTarget:'연혜성',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 진료실 틈새에 맞추던 퍼즐 이야기를 웃으며 꺼낸다.',
  },
  {
    person:'권파도', paper:'patrol', category:'hearty', qty:2,
    wish:{dishIds:['kitchen.ranch-plate'], label:'목장 아침 한 접시'},
    body:'그릇 다 비우게 할 반찬 있음 좀 보내소. 목장 아침 한 접시 같은 든든한 거 두 그릇이면 딱이겠소.',
    coldBody:'아까 내가 목소리가 컸소. 미안하이. 야간 순찰 돌고 먹을 든든한 요리 두 그릇만 넣어 주소.',
    reply:'그릇 바닥까지 싹 비웠소. 그릇은 깨끗이 씻어 돌려보내네. 고맙소!',
    taste:'hearty', relTarget:'해원결',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 구수한 사투리로 야간 순찰 끝 국그릇 이야기를 꺼낸다.',
  },
  {
    person:'연혜성', paper:'minutes', category:'tea', qty:1,
    wish:{minQuality:2, dishKinds:['tea','drink'], label:'★★ 이상의 차'},
    body:'퍼즐이 안 맞는 밤엔 차가 필요해요. 향이 깊게 우러난 ★★ 이상의 차라면 마지막 조각이 보일지도 모르겠네요.',
    coldBody:'저번 자리에서 말이 엇나갔던 건 제가 먼저 사과드릴게요. 밤에 마실 따뜻한 차 한 잔만 부탁해도 될까요.',
    reply:'향이 참 좋았습니다. 덕분에 밤새 붙잡던 퍼즐 귀퉁이가 맞았어요. 감사드립니다.',
    taste:'tea', relTarget:'천태율',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 조용한 목소리로 차와 퍼즐 조각 이야기를 나눈다.',
  },
  {
    person:'주연호', paper:'timetable', category:'ranch_food', qty:1,
    wish:{itemIds:['item.ranch.cheese','item.ranch.goat-cheese','item.ranch.truffle-cheese','item.ranch.herb-goat-cheese'], label:'숙성 치즈'},
    body:'유가족 댁에 들고 갈 것을 찾습니다. 정갈한 목장 먹거리 하나 — 잘 익은 숙성 치즈라면 더없이 좋겠습니다.',
    coldBody:'지난번 기록 문제로 무례했다면 사과드립니다. 유가족 댁에 전할 목장 먹거리 하나만 구할 수 있겠습니까.',
    reply:'정중히 전달했습니다. 유가족분도 마음을 놓으셨더군요. 감사함을 기록해 두겠습니다.',
    taste:'book', relTarget:'태사랑',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 수첩을 덮고 현장에서 들은 사람 이야기를 조용히 전한다.',
  },
  {
    person:'태사랑', paper:'notebook', category:'sweet', qty:3,
    wish:{dishIds:['kitchen.milk-pudding','kitchen.berry-tart'], label:'우유 푸딩'},
    body:'아이들 사탕 봉지가 비었어요. 달콤한 간식 셋만 나눠 주실 수 있나요? 부드러운 우유 푸딩이면 아이들이 펄쩍 뛸 거예요.',
    coldBody:'저번엔 서로 오해가 있었나 봐요. 먼저 손 내밀게요 — 아이들 줄 달콤한 것 셋만 부탁드려도 될까요?',
    reply:'아이들이 어찌나 좋아하던지요! 제 몫까지 하나 남았다가 결국 막내한테 뺏겼어요. 고맙습니다.',
    taste:'sweet', relTarget:'주연호',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 동네 아이들과 집집마다 오가며 들은 소식을 다정하게 들려준다.',
  },
  {
    person:'명이한', paper:'patrol', category:'bread', qty:2,
    wish:{dishIds:['kitchen.lunchbox','kitchen.hearth-bread'], label:'동료 도시락 · 보리빵'},
    body:'교대 없는 밤. 문 앞에서 먹을 것 둘. 손에 들고 먹기 편한 빵이나 도시락이면 충분하다.',
    coldBody:'전날 일은 내가 먼저 접지. 교대 없는 밤이라 문 앞에서 먹을 것 둘만 부탁한다.',
    reply:'잘 먹었다. 새벽 교대까지 버텼어. 문 앞 지날 일 있으면 눈인사나 하지.',
    taste:'practical', relTarget:'권파도',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 무뚝뚝하지만 문지기 야간 근무 이야기를 담백하게 꺼낸다.',
  },
  {
    person:'탁나비', paper:'kraft', category:'crop', qty:3,
    wish:{itemIds:['item.yard.crop.z03','item.yard.ripe.z03'], label:'붉은 순무'},
    body:'채석장 새참이 모자라. 밭 작물 셋만 보내 줘. 아삭한 붉은 순무면 씹는 맛이 있어서 제일 좋아.',
    coldBody:'저번엔 내가 성질이 급했어. 미안. 채석장 새참으로 밭 작물 셋만 좀 보태 줄래?',
    reply:'딱 제때 왔어. 돌 나르는 애들 기운이 확 살더라. 다음엔 좋은 받침돌 하나 골라 줄게.',
    taste:'mineral', relTarget:'강서하',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 채석장 돌 이야기와 새참 습관을 툭툭 털어놓는다.',
  },
  {
    person:'남궁헌', paper:'minutes', category:'tea', qty:2,
    wish:{dishIds:['kitchen.cress-tea','kitchen.chamomile','kitchen.barley-tea'], label:'향긋한 차'},
    body:'증언 들으러 갈 때 차려 갈 것이 필요합니다. 차 두 잔 분량 — 향이 맑은 잎차면 상대도 마음을 열겠지요.',
    coldBody:'지난번엔 제 태도가 과했습니다. 송구합니다. 증언 자리에 내놓을 차 두 잔만 부탁드려도 되겠습니까.',
    reply:'덕분에 오래 닫혀 있던 입이 열렸습니다. 신세를 졌습니다.',
    taste:'book', relTarget:'위새봄',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 옛 약속 기록과 사람들 이야기를 차분하게 들려준다.',
  },
  {
    person:'강서하', paper:'kraft', category:'hearty', qty:3,
    wish:{dishIds:['kitchen.guild-roast','kitchen.ranch-plate','kitchen.guild-stew'], label:'길드 축하 통구이 · 든든한 요리'},
    body:'예인조 장정들 몫이다. 넉넉히 셋. 큼직한 통구이나 든든한 요리면 밧줄 당길 힘이 나지.',
    coldBody:'저번 일은 내 쪽에서 먼저 풀지. 예인조 장정들 먹일 든든한 요리 셋만 부탁한다.',
    reply:'장정들이 배 두드리며 웃더라. 하층 짐 들어올 때 손 모자라면 언제든 불러.',
    taste:'hearty', relTarget:'탁나비',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 호탕하게 예인조와 쉼참 이야기를 꺼낸다.',
  },
  {
    person:'모세', paper:'cloth', category:'pet', qty:1,
    wish:{label:'애교냥 · 둥지 멍냥이'},
    body:'행렬 맨 끝 아이가 고양이를 보고 싶어 합니다. 혹시 뒤뜰의 멍냥이를 하루만 보여 줄 수 있겠습니까.',
    coldBody:'지난번 일은 제가 깊이 살피지 못했습니다. 행렬 끝 아이를 위해 멍냥이를 하루만 맡겨 주실 수 있겠습니까.',
    reply:'아이가 하루 종일 웃었습니다. 아이도 멍냥이도 무사히 잘 돌아갔습니다. 감사합니다.',
    taste:'book', relTarget:'겨울방',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 절제된 말투로 겨울방과 행렬 아이 이야기를 나눈다.',
  },
  {
    person:'미리암', paper:'cloth', category:'manure', qty:2,
    wish:{itemIds:['item.yard.crop.z19','item.yard.ripe.z19','item.yard.crop.z12','item.yard.ripe.z12','item.ranch.rich-compost'], label:'꽃 작물 · 고급 발효 퇴비'},
    body:'벌레 먹은 잎도 수확이지만, 온실 흙에 거름이 필요해요. 꽃 작물이나 퇴비가 둘쯤 있으면 참 고마울 거예요.',
    coldBody:'저번에 제가 너무 조심스러웠나 봐요… 괜찮다면 온실에 쓸 거름이나 꽃 작물 둘만 나눠 주실 수 있을까요.',
    reply:'온실 흙 냄새가 한결 부드러워졌어요. 이 빠진 찻잔 화분에도 싹이 올라왔답니다.',
    taste:'flora', relTarget:'카인',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 온실 문 앞 작은 찻잔 화분 이야기를 조용히 들려준다.',
  },
  {
    person:'카인', paper:'kraft', category:'crop', qty:3,
    wish:{itemIds:['item.room.crop.z05','item.room.ripe.z05'], label:'숯불 고구마'},
    body:'허가 기다리는 동안 구워 먹을 거. 밭 작물 셋만. 숯불 고구마면 모닥불에 던져 두기 딱인데.',
    coldBody:'전날 일은 서로 잊고 넘어가자고. 허가 기다리면서 구워 먹을 밭 작물 셋만 부탁해.',
    reply:'불씨에 구워 먹으니 끝내주더라. 폐갱 앞 돌멩이 하나 기념으로 넣어 뒀어.',
    taste:'mineral', relTarget:'미리암',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 폐갱과 쪼개 본 돌 이야기를 여유롭게 풀어놓는다.',
  },
  {
    person:'윤가람', paper:'patrol', category:'feather', qty:2,
    wish:{itemIds:['item.ranch.duck-feather','item.ranch.duck-down'], label:'고운 오리 깃털'},
    body:'화살 깃이 모자라. 깃털 둘만. 고운 오리 깃털이면 바람을 덜 타서 좋지.',
    coldBody:'저번엔 내가 말이 짧았어. 미안. 화살 깃 갈아 끼울 깃털 둘만 구할 수 있나.',
    reply:'바람 가르는 소리가 깔끔해졌어. 망루에서 길 내려다볼 때 네 걸음도 챙겨 보지.',
    taste:'practical', relTarget:'차무연',
    visitLine:'쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다. 망루에서 내려다본 항구와 배편 이야기를 담담히 들려준다.',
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

// ------------------------------------------------------------------ 저장 상태 · 검증 (순수 함수)

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);
const whole = n=>Number.isSafeInteger(n) && n>=0;

export function initialGate() {
  return {
    v:1,
    board:[],
    box:[],
    steps:{},
    again:{},
    tea:{itemId:null, prop:'porch-windbell', props:['porch-windbell'], setAt:0},
    lastMorning:-1,
    log:[],
  };
}

export function restoreGate(yard) {
  if (!plain(yard)) return;
  if (!Object.hasOwn(yard,'gate') || !plain(yard.gate)) yard.gate=initialGate();
  const g=yard.gate;
  if (!Array.isArray(g.board)) g.board=[];
  if (!Array.isArray(g.box)) g.box=[];
  if (!plain(g.steps)) g.steps={};
  if (!plain(g.again)) g.again={};
  if (!plain(g.tea)) g.tea={itemId:null, prop:'porch-windbell', props:['porch-windbell'], setAt:0};
  // 장식은 하나만 건다. props는 [id] 또는 [] (예전 슬롯의 prop 하나 · 잠깐 있던 여러 개 걸기 저장도 첫 장식 하나로 줄인다).
  if (!Array.isArray(g.tea.props)) g.tea.props=PORCH_PROP_BY_ID.has(g.tea.prop) ? [g.tea.prop] : [];
  g.tea.props=PORCH_PROPS.map(p=>p.id).filter(id=>g.tea.props.includes(id)).slice(0,1);
  g.tea.prop=g.tea.props[0] || null;
  if (!Number.isSafeInteger(g.lastMorning)) g.lastMorning=-1;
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

export function validGate(g) {
  if (g===undefined) return true;
  if (!plain(g) || g.v!==1) return false;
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
    if (g.tea.prop!==null && !PORCH_PROP_BY_ID.has(g.tea.prop)) return false;
    if (g.tea.props!==undefined) {
      if (!Array.isArray(g.tea.props) || g.tea.props.length>PORCH_PROPS.length) return false;
      if (!g.tea.props.every(id=>PORCH_PROP_BY_ID.has(id)) || new Set(g.tea.props).size!==g.tea.props.length) return false;
    }
    if (!whole(g.tea.setAt ?? 0)) return false;
  }
  if (!Number.isSafeInteger(g.lastMorning) || g.lastMorning<-1) return false;
  if (!Array.isArray(g.log) || g.log.length>GATE_LOG_LIMIT || !g.log.every(l=>typeof l==='string' && l.length<=240)) return false;
  return true;
}

// mail.js · stroll.js용 경량 순수 조회 (순환 참조 없음).
export function isGateOpenBond(state, person) {
  return (state?.tower?.yard?.gate?.steps?.[person]?.step ?? 0) >= 4;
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
