// 뒤뜰 주방 데이터. 기본 식재 · 요리 · 아이콘 칸 (KITCHEN-PLAN.md 1단계: 탑 텃밭 · 목장 · 0층 요리).
// 아이콘은 assets/icon-db/kitchen/시트-줄-칸.png (원본 36×36, 크기 변환 없음). 화면에서는 36px · 72px로만 쓴다.
// 이 모듈은 다른 게임 모듈을 불러오지 않는다(아이템 목록 · 아이콘 표가 가져다 쓴다).

export const KITCHEN_ICON_ROOT = './assets/icon-db/kitchen';
export const kitchenIconPath = cell=>`${KITCHEN_ICON_ROOT}/${cell}.png`;

export const KITCHEN_STOVES = 2;
export const KITCHEN_STOVES_MAX = 3;
export const KITCHEN_STOVE_COST = 120;
export const KITCHEN_MAX_SERVINGS = 3;
export const KITCHEN_MEAL_MINUTES = 12*60;
export const KITCHEN_MEAL_CHARGES = 2;

// ------------------------------------------------------------------ 기본 식재
// 0층과 모든 도시에서 주방 장보기로 산다. 탑 안에서는 살 수 없다.
const PANTRY_ROWS = [
  ['flour','밀가루','1-04-08',1,'곱게 빻은 밀가루. 빵 · 파이 · 과자의 바탕이 된다.'],
  ['salt','소금','1-03-07',1,'굵은 소금. 국과 구이의 간을 맞춘다.'],
  ['sugar','황설탕','2-03-07',1,'사탕수수를 덜 걸러 낸 누런 설탕. 과자와 음료에 쓴다.'],
  ['oil','들기름','1-06-08',2,'볶고 튀기는 데 쓰는 고소한 기름.'],
  ['meat','정육','1-07-10',3,'정육점에서 손질한 고기. 국 · 구이 · 파이에 쓴다.'],
  ['poultry','가금 고기','1-05-13',3,'닭과 들꿩 고기. 통구이와 국에 쓴다.'],
  ['potato','감자','1-05-11',1,'흔한 감자. 국과 곁들이 요리에 넣는다.'],
  ['carrot','당근','4-05-06',1,'달큰한 당근. 국과 볶음에 넣는다.'],
  ['leek','대파','4-05-05',1,'향이 좋은 대파. 국물 맛을 낸다.'],
  ['garlic','마늘','1-06-01',1,'알이 굵은 마늘.'],
  ['beans','말린 콩','1-07-08',1,'불려서 쓰는 말린 콩.'],
];
export const PANTRY = Object.freeze(PANTRY_ROWS.map(([key,name,icon,price,text])=>Object.freeze({
  id:'item.kitchen.'+key,name,icon,price,category:'재료',subcategory:'식재료·곡물',
  description:text+' 뒤뜰 주방에서 요리 재료로 쓴다.',
})));
export const pantryById = new Map(PANTRY.map(item=>[item.id,item]));
const P = Object.fromEntries(PANTRY_ROWS.map(([key],index)=>[key,PANTRY[index].id]));

// ------------------------------------------------------------------ 재료 묶음
// ids 가운데 아무것이나 쓸 수 있다. 제철 작물은 일반 작물 칸에 함께 들어간다.
const crop = (z,name)=>{
  const yard=['z01','z02','z03','z04'].includes(z);
  return {ids:[`item.${yard ? 'yard' : 'room'}.crop.${z}`,`item.${yard ? 'yard' : 'room'}.ripe.${z}`],label:name};
};
const one = (id,label)=>({ids:[id],label});
const ALL_CROP_KEYS = ['z01','z02','z03','z04','z05','z06','z07','z08','z09','z10','z11','z12','z13','z14','z15','z16','z17','z18','z19','z20'];
const anyCrop = {ids:ALL_CROP_KEYS.flatMap(z=>crop(z,'').ids),label:'아무 텃밭 작물'};
const anyRipe = {ids:ALL_CROP_KEYS.map(z=>crop(z,'').ids[1]),label:'아무 제철 작물'};
const I = {
  mist:crop('z01','안개 약초'),cress:crop('z02','물냉이'),turnip:crop('z03','붉은 순무'),lamp:crop('z04','등불버섯'),
  yam:crop('z05','숯불 고구마'),cloud:crop('z07','구름풀'),frost:crop('z08','서리감자'),mirror:crop('z16','거울 사과'),
  moon:crop('z18','달조각 버섯'),berry:crop('z20','첫비 딸기'),
  water:one('item.town.pure-water','정제수'),honeyFruit:one('item.town.honey-fruit','꿀 절임 건과'),
  ration:one('item.town.barley-ration','겨울보리 건빵'),malt:one('item.town.trade-malt','맷돌골 발효 맥아'),
  chamomile:one('item.town.chamomile-tea','캐모마일 찻잎'),herbs:one('item.town.herb-bundle','약초 다발'),
  egg:{ids:['item.ranch.egg','item.ranch.duck-egg'],label:'목장 달걀'},milk:{ids:['item.ranch.milk','item.ranch.goat-milk'],label:'신선한 우유'},
  flour:one(P.flour,'밀가루'),salt:one(P.salt,'소금'),sugar:one(P.sugar,'황설탕'),oil:one(P.oil,'들기름'),meat:one(P.meat,'정육'),
  poultry:one(P.poultry,'가금 고기'),potato:one(P.potato,'감자'),carrot:one(P.carrot,'당근'),leek:one(P.leek,'대파'),
  anyCrop,anyRipe,
};

// ------------------------------------------------------------------ 갈래
// 회복은 최대치의 비율이다. 등급 t(1~5)는 지역 거리, 1단계 요리는 모두 1등급이다.
export const KITCHEN_KINDS = Object.freeze([
  {id:'soup',label:'국',sub:'빵·조리식',minutes:60,price:8,gift:4,hp:t=>20+4*t},
  {id:'grill',label:'구이',sub:'빵·조리식',minutes:30,price:10,gift:5,hp:t=>25+5*t},
  {id:'pie',label:'파이',sub:'빵·조리식',minutes:120,price:10,gift:5,hp:t=>18+4*t},
  {id:'bread',label:'빵',sub:'빵·조리식',minutes:60,price:4,gift:2,hp:t=>10+2*t},
  {id:'dessert',label:'과자',sub:'보존식·간식',minutes:120,price:12,gift:7,hp:t=>10+2*t},
  {id:'snack',label:'간식',sub:'보존식·간식',minutes:30,price:6,gift:4,hp:t=>8+2*t},
  {id:'tea',label:'차',sub:'차·음료',minutes:20,price:4,gift:4,mp:t=>15+5*t},
  {id:'drink',label:'음료',sub:'차·음료',minutes:20,price:4,gift:3,mp:t=>10+4*t},
  {id:'brew',label:'술',sub:'차·음료',minutes:120,price:6,gift:5,mp:t=>10+3*t},
  {id:'feast',label:'잔치',sub:'특산 요리',minutes:360,price:30,gift:8,party:t=>15+3*t},
]);
export const kitchenKindById = new Map(KITCHEN_KINDS.map(kind=>[kind.id,kind]));

// 식사 효과. 1단계에서 쓰는 것은 층을 지날 때 환경 피로를 막는 셋과 맑은 머리(집중 +1)다.
export const MEAL_BUFFS = Object.freeze({
  hearty:{label:'든든함',text:'층을 지날 때 쌓이는 환경 피로를 2회 막는다',key:'fatigue'},
  warm:{label:'따뜻함',text:'층을 지날 때 쌓이는 젖음을 2회 막는다',key:'wet'},
  fresh:{label:'상쾌함',text:'층을 지날 때 쌓이는 바람 피로를 2회 막는다',key:'wind'},
  clear:{label:'맑은 머리',text:'먹으면 바로 집중(+1)을 준비한다'},
});

// ------------------------------------------------------------------ 요리
// [키, 이름, 갈래, 아이콘, 재료[[묶음,수]], 식사 효과, 맛, 설명, 기존 아이템 id(연구실에서 옮겨 온 요리)]
const TASTE = {든든:'hearty',달콤:'sweet',차:'tea',향신:'spice_drink',고급:'luxury'};
const DISH_ROWS = [
  // 탑 텃밭 · 목장
  ['forest-soup','안개 순무 수프','soup','5-04-06',[[I.mist,1],[I.turnip,1],[I.water,1]],'','든든','','item.lab.dish.forest-soup'],
  ['cress-tea','물냉이 꿀차','tea','4-07-06',[[I.cress,2],[I.honeyFruit,1]],'','차','','item.lab.dish.cress-tea'],
  ['season-pickle','제철 모둠 절임','snack','1-08-09',[[I.anyRipe,3]],'','든든','','item.lab.dish.season-pickle'],
  ['cat-biscuit','등불버섯 수제 간식','snack','4-04-14',[[I.lamp,1],[I.mist,1]],'','','','item.lab.dish.cat-biscuit'],
  ['lunchbox','동료 도시락','snack','5-03-13',[[I.anyCrop,3],[I.ration,1]],'','든든','','item.lab.dish.lunchbox'],
  ['turnip-stew','붉은 순무 스튜','soup','5-03-04',[[I.turnip,2],[I.meat,1],[I.salt,1]],'hearty','든든','붉은 순무와 고기를 오래 끓인 스튜.'],
  ['cream-soup','크림 수프','soup','5-04-07',[[I.milk,1],[I.frost,1],[I.salt,1]],'warm','든든','우유에 서리감자를 으깨 넣은 크림 수프.'],
  ['cloud-soup','구름풀 맑은 국','soup','5-03-05',[[I.cloud,2],[I.leek,1],[I.water,1]],'fresh','든든','구름풀과 대파로 끓인 맑은 국.'],
  ['yam-soup','숯불 고구마 수프','soup','5-03-06',[[I.yam,2],[I.milk,1]],'','달콤','숯불 고구마를 우유에 곱게 간 수프.'],
  ['lamp-fry','등불버섯 볶음','grill','5-04-13',[[I.lamp,2],[I.oil,1],[I.salt,1]],'','든든','등불버섯을 들기름에 볶았다.'],
  ['garden-fry','텃밭 채소 볶음','grill','5-04-12',[[I.carrot,1],[I.leek,1],[I.anyCrop,1],[I.oil,1]],'','든든','텃밭 작물과 당근 · 대파를 볶은 한 접시.'],
  ['ranch-plate','목장 아침 한 접시','grill','5-06-04',[[I.egg,2],[I.meat,1],[I.potato,1]],'','든든','달걀 · 고기 · 감자를 함께 구운 아침상.'],
  ['berry-roll','첫비 딸기 롤케이크','dessert','5-03-14',[[I.flour,1],[I.egg,2],[I.berry,1]],'','달콤','첫비 딸기를 넣어 만 폭신한 롤케이크.'],
  ['berry-tart','첫비 딸기 타르트','dessert','5-07-08',[[I.flour,1],[I.berry,2],[I.sugar,1]],'','달콤','바삭한 반죽에 첫비 딸기를 올린 타르트.'],
  ['milk-pudding','우유 푸딩','dessert','5-07-09',[[I.milk,1],[I.egg,1],[I.sugar,1]],'','달콤','우유와 달걀로 찐 부드러운 푸딩.'],
  ['honey-cake','꿀 케이크','dessert','5-08-13',[[I.flour,2],[I.egg,2],[I.milk,1],[I.honeyFruit,1]],'','달콤','꿀 절임 건과를 켜켜이 넣은 케이크.'],
  ['moon-braise','달조각 버섯 조림','snack','2-03-06',[[I.moon,2],[I.oil,1]],'','든든','달조각 버섯을 들기름에 조렸다.'],
  ['mirror-slice','거울 사과 꿀 조각','snack','1-08-12',[[I.mirror,1],[I.honeyFruit,1]],'','달콤','거울 사과를 썰어 꿀 절임을 얹었다.'],
  ['warm-milk','따뜻한 우유','drink','4-02-01',[[I.milk,1],[I.sugar,1]],'','달콤','데운 우유에 황설탕을 녹였다.'],
  // 0층 문턱도시 · 원정 보급식
  ['hearth-bread','화덕 보리빵','bread','5-05-08',[[I.flour,2],[I.water,1]],'','든든','화덕에서 구운 투박한 빵. 도시락 감으로 좋다.'],
  ['meat-pie','원정대 고기 파이','pie','5-01-08',[[I.flour,2],[I.meat,1],[I.turnip,1]],'hearty','든든','고기와 붉은 순무를 채운 원정대 파이.'],
  ['guild-stew','길드 식당 뚝배기','soup','2-01-09',[[I.meat,1],[I.potato,1],[I.carrot,1],[I.leek,1]],'hearty','든든','길드 식당 식으로 끓인 뚝배기.'],
  ['guild-roast','길드 축하 통구이','feast','5-02-01',[[I.poultry,3],[I.herbs,1],[I.salt,1]],'','든든','약초를 채워 통째로 구운 축하 요리. 일행이 함께 먹는다.'],
  ['toast-ale','원정 축배 에일','brew','4-01-02',[[I.malt,1],[I.water,1]],'','향신','맷돌골 맥아로 빚은 가벼운 에일.'],
  ['barley-tea','보급대 보리차','tea','4-07-03',[[I.ration,1],[I.water,1]],'','차','건빵 보리를 볶아 우린 구수한 차.'],
  ['chamomile','캐모마일 차','tea','4-07-05',[[I.chamomile,1],[I.water,1]],'clear','차','캐모마일을 우린 차. 머리가 맑아진다.'],
];

const TIER = 1;
const pct = n=>Math.round(n);
export const KITCHEN_DISHES = Object.freeze(DISH_ROWS.map(([key,name,kindId,icon,ings,buff,taste,text,legacyId])=>{
  const kind=kitchenKindById.get(kindId);
  // 연구실에서 옮겨 온 요리는 원래 아이템의 효과(고정 회복 · 피로 해소)를 그대로 쓴다.
  const own=!legacyId;
  const hp=own && kind.hp ? pct(kind.hp(TIER)) : 0, mp=own && kind.mp ? pct(kind.mp(TIER)) : 0, party=own && kind.party ? pct(kind.party(TIER)) : 0;
  const effectText=[hp && 'HP를 최대치의 '+hp+'%만큼',mp && 'MP를 최대치의 '+mp+'%만큼',party && '나와 일행의 HP를 최대치의 '+party+'%만큼'].filter(Boolean).join(' · ');
  const buffText=buff ? ' 효과 · '+MEAL_BUFFS[buff].label+'('+MEAL_BUFFS[buff].text+').' : '';
  const tasteTag=TASTE[taste] || null;
  return Object.freeze({
    key,id:'kitchen.'+key,name,kind:kindId,icon,legacyId:legacyId || null,
    itemId:legacyId || 'item.kitchen.dish.'+key,
    minutes:kind.minutes,hp,mp,party,buff:buff || null,tasteTag,
    ingredients:Object.freeze(ings.map(([spec,qty])=>Object.freeze({ids:Object.freeze([...spec.ids]),label:spec.label,qty}))),
    item:legacyId ? null : Object.freeze({
      id:'item.kitchen.dish.'+key,name,price:kind.price,category:'식료품',subcategory:kind.sub,
      ...(tasteTag ? {tasteTag,giftBonus:kind.gift+(tasteTag==='luxury' ? 2 : 0)+1} : {}),
      kitchen:true,
      description:text+' '+effectText+' 채운다.'+buffText+' 뒤뜰 주방에서 손수 만든 요리.',
    }),
  });
}));
export const kitchenDishById = new Map(KITCHEN_DISHES.map(dish=>[dish.id,dish]));
export const kitchenDishByItem = new Map(KITCHEN_DISHES.map(dish=>[dish.itemId,dish]));
export const kitchenItems = Object.freeze([...PANTRY.map(({icon,...item})=>Object.freeze(item)),...KITCHEN_DISHES.filter(dish=>dish.item).map(dish=>dish.item)]);

// ------------------------------------------------------------------ 아이콘 표 (아이템 id → 원본 칸)
// 주방 아이템, 연구실에서 옮겨 온 요리, 연구실 제작품. 표에 없는 아이템은 기존 아이콘 규칙을 따른다.
const LAB_ICON_CELLS = {
  'mist-salve':'3-04-11','cress-tea':'1-01-07','turnip-pickle':'3-05-08','lamp-torch':'3-03-08','ember-yam':'3-05-05',
  'horn-sachet':'3-07-02','bronze-oil':'1-02-08','salt-tonic':'1-01-13','mother-wick':'3-03-10','anvil-repair-kit':'3-06-02',
  'tide-lamp-oil':'3-04-12','storm-ward':'2-02-09','ivory-decoction':'1-02-03','noon-probe':'3-06-06','returner-camp-kit':'3-06-10',
  'compass-lube':'1-02-05','keel-elixir':'2-02-03','crescent-incense':'3-03-07','margin-restorer':'1-01-01','firststep-camp-kit':'3-08-01',
  'twoseason-remedy':'2-02-04','guest-feast-box':'3-04-10','orbit-resonator':'3-07-14','tomb-maintenance':'3-06-01','firstrain-vial':'2-01-03',
  'aura-staff':'2-06-11','neria-crozier':'2-08-06','muku-brushstaff':'2-08-03','erin-staff':'2-08-02','orban-spear':'2-08-01',
  'seon-halberd':'2-08-04','nama-trident':'2-06-12','arka-lance':'2-08-07','velua-rapier':'2-07-10','kefra-sunblade':'2-08-05',
  'hive-guard':'3-02-11','salt-greaves':'3-02-14','curtain-cloak':'3-05-09','temper-pauldron':'3-02-13','storm-fleece':'3-05-04',
  'winterfur-coat':'3-05-11','whiteiron-scale':'3-01-13','basalt-plate':'3-01-11','mirrorfrost-guard':'3-01-04','banquet-gauntlet':'3-01-14',
  'tomb-warden-mail':'3-01-12','fourseason-garb':'3-02-12',
  'horn-bell':'3-01-06','wheel-charm':'3-08-07','fork-pendant':'2-07-13','wick-lantern':'3-08-14','anvil-seal':'2-06-05',
  'tide-lamp-charm':'3-08-11','stormfeather-brooch':'2-05-12','last-molar-pendant':'3-05-06','noon-eye-monocle':'2-07-08','returner-signet':'2-08-10',
  'inverted-compass-charm':'2-08-14','keel-whistle-pendant':'3-05-10','crescent-spool-ring':'2-08-11','margin-bookmark':'2-07-06','firststep-flint-charm':'3-08-04',
  'twoseason-seed-locket':'2-08-09','guest-spoon-pin':'2-06-13','star-anchor-earring':'2-08-13','blank-seal-pendant':'3-08-09','firstrain-dewdrop':'3-08-06',
};
export const KITCHEN_ICON_BY_ITEM = new Map([
  ...PANTRY.map(item=>[item.id,kitchenIconPath(item.icon)]),
  ...KITCHEN_DISHES.map(dish=>[dish.itemId,kitchenIconPath(dish.icon)]),
  ...Object.entries(LAB_ICON_CELLS).map(([key,cell])=>['item.lab.'+key,kitchenIconPath(cell)]),
  ['item.ranch.cheese',kitchenIconPath('4-03-12')],['item.ranch.goat-cheese',kitchenIconPath('4-04-11')],
]);
// 이 표의 그림은 원본 36px이다. 화면은 36 · 72로 쓴다.
export const isKitchenIcon = src=>typeof src==='string' && src.startsWith(KITCHEN_ICON_ROOT+'/');
