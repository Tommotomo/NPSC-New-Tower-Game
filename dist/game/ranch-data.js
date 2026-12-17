// 목장 데이터. 가축 10종(122품종), 시설 3종, 부산물·가공품, 당번·파견대 규칙을 한곳에 둔다.
import {RANCH_SHEETS} from './ranch-sheets.js';

export const RANCH_OPEN_FLOOR = 15;
export const DAY_MIN = 24*60;
export const BABY_GROW_MIN = 2*DAY_MIN;
export const INCUBATE_MIN = 3*DAY_MIN;
export const FEED_BOOST_MIN = 6*60;
export const WATCH_FEED_BONUS_MIN = 2*60;
// 생산품은 거두지 않아도 세 번분까지 우리에 쌓인다(탑에 오른 동안 버려지지 않게).
export const RANCH_STOCK_MAX = 3;
export const MAX_TRAVEL_REDUCTION = 0.25; // 마구간 단독 최대 이동 단축(25%). 말이 한 마리 늘 때마다 상한 +2%(4마리 31%)
export const EXTRA_HORSE_TRAVEL = 0.02;

// 4가지 검증된 스프라이트 시트 규격(px). 방목장에서는 원본 프레임의 정확한 2배로 그린다.
export const RANCH_SPRITE_TYPES = Object.freeze({
  small:Object.freeze({frame:16,cols:4,rows:7,display:32}),   // 64×112: 닭·토끼
  duck:Object.freeze({frame:16,cols:4,rows:14,display:32}),   // 64×224: 오리·공룡(7~13줄 수영)
  barn:Object.freeze({frame:32,cols:4,rows:5,display:64}),    // 128×160: 소·양·염소·돼지·타조
  horse:Object.freeze({frame:32,cols:7,rows:4,display:64}),   // 224×128: 말·당나귀·유니콘 등
});

// 3개 목장 시설 (작은 우리 · 큰 축사 · 마구간)
export const RANCH_FACILITIES = Object.freeze({
  coop:Object.freeze({id:'coop',label:'작은 우리',hint:'닭·오리·토끼·공룡/용을 기른다',
    capacities:[0,4,6,8],costs:[0,0,80,180],dutyMax:3,favFamilies:['brooder','hunter','artisan']}),
  barn:Object.freeze({id:'barn',label:'큰 축사',hint:'소·양·염소·돼지·타조류를 기른다',
    capacities:[0,4,6,8],costs:[0,100,160,280],dutyMax:3,favFamilies:['herder','forager','watch']}),
  stable:Object.freeze({id:'stable',label:'마구간',hint:'말·당나귀·노새·유니콘을 돌보고 도시 이동을 돕는다',
    capacities:[0,1,2,3,4],costs:[0,120,220,360,540],dutyMax:2,favFamilies:['outrider','lead','watch']}),
});

// 5색 양털 & 5색 옷감
export const WOOL_COLORS = Object.freeze([
  {key:'white',label:'하얀',file:'White'},
  {key:'lightbrown',label:'연갈색',file:'LightBrown'},
  {key:'brown',label:'갈색',file:'Brown'},
  {key:'grey',label:'회색',file:'Grey'},
  {key:'black',label:'검은',file:'Black'},
]);

const SHEEP_WOOL_COLOR = Object.freeze({
  Balwen:'black',Coburg:'lightbrown',Corriedale:'lightbrown',Dutch:'brown',DutchBrown:'brown',
  Gute:'grey',HampshireWhite:'white',HampshireBlack:'black',Suffolk:'white',Welsh:'white',WelshBrown:'brown',Zwartbles:'black',
});
export const sheepWoolColor = breed=>SHEEP_WOOL_COLOR[breed] || 'white';

// 희귀·탑 해금 품종 (구역 보스 격퇴 층 기준)
export const RARE_BREED_FLOOR = Object.freeze({
  'chicken/Gold':100,'chicken/Void':140,'chicken/Blue':60,
  'dino/Ankylo':70,'dino/Bronto':70,'dino/Parasaur':70,'dino/Stego':120,
  'dino/Triceratops':120,'dino/Spino':150,'dino/Tyranno':150,'dino/Dragon':180,
  'ostrich/OstrichMale':90,'ostrich/OstrichFemale':90,'ostrich/Rhea':90,'ostrich/WhiteRhea':90,
  'ostrich/Emu':120,'ostrich/Moa':150,'ostrich/Cassowary':160,
  'horse/Zebra':80,'horse/Krobus':140,'horse/Unicorn':180,
});

// 10개 가축 종족 정의
export const RANCH_SPECIES = Object.freeze({
  chicken:Object.freeze({id:'chicken',label:'닭',facility:'coop',sprite:'small',produceMin:DAY_MIN,price:18,
    towns:['tower0','bellgate','orchardfold'],produceLabel:'달걀'}),
  duck:Object.freeze({id:'duck',label:'오리',facility:'coop',sprite:'duck',produceMin:2*DAY_MIN,price:24,
    towns:['tower0','floodgarden','glimmercove','sailport'],produceLabel:'오리알 · 깃털'}),
  rabbit:Object.freeze({id:'rabbit',label:'토끼',facility:'coop',sprite:'small',produceMin:2*DAY_MIN,price:26,
    towns:['tower0','snowcrest','charwood','bellgate'],produceLabel:'토끼털 · 클로버'}),
  dino:Object.freeze({id:'dino',label:'공룡·용',facility:'coop',sprite:'duck',produceMin:3*DAY_MIN,price:0,
    towns:[],produceLabel:'공룡·용 알',eggOnly:true}),
  cow:Object.freeze({id:'cow',label:'소',facility:'barn',sprite:'barn',produceMin:DAY_MIN,price:38,
    towns:['tower0','bellgate','fourways'],produceLabel:'우유'}),
  sheep:Object.freeze({id:'sheep',label:'양',facility:'barn',sprite:'barn',produceMin:2*DAY_MIN,price:40,
    towns:['tower0','orchardfold','snowcrest'],produceLabel:'5색 양털',shearable:true}),
  goat:Object.freeze({id:'goat',label:'염소',facility:'barn',sprite:'barn',produceMin:2*DAY_MIN,price:36,
    towns:['tower0','orchardfold','cloudanchor','redforge'],produceLabel:'산양유'}),
  pig:Object.freeze({id:'pig',label:'돼지',facility:'barn',sprite:'barn',produceMin:2*DAY_MIN,price:44,
    towns:['tower0','fourways','glowmarsh'],produceLabel:'트러플 · 희귀 버섯'}),
  ostrich:Object.freeze({id:'ostrich',label:'타조류',facility:'barn',sprite:'barn',produceMin:3*DAY_MIN,price:65,
    towns:['sunveil','windmane'],produceLabel:'대형 알'}),
  horse:Object.freeze({id:'horse',label:'말·탈것',facility:'stable',sprite:'horse',produceMin:2*DAY_MIN,price:70,
    towns:['tower0','windmane','fourways'],produceLabel:'말갈기 · 짐말은 거름 · 도시 이동 단축'}),
});

export const RANCH_SPECIES_LIST = Object.freeze(Object.values(RANCH_SPECIES));

// 가축 품종 조회
const breedIndex = new Map();
for (const sp of RANCH_SPECIES_LIST) {
  const sheetInfo=RANCH_SHEETS[sp.id];
  if (!sheetInfo) continue;
  for (const b of sheetInfo.breeds) {
    breedIndex.set(sp.id+'/'+b.id,Object.freeze({...b,species:sp.id,rareFloor:RARE_BREED_FLOOR[sp.id+'/'+b.id] || 0}));
  }
}
export const ranchBreed = (species,breed)=>breedIndex.get(species+'/'+breed) || null;
export const RANCH_ALL_BREEDS = Object.freeze([...breedIndex.values()]);

// ------------------------------------------------------------------ 아이템 정의 (가방·조리·가공 통합)
// 값(12월 9일 밸런싱): 판매가는 정가의 절반이다. 가축값은 가공품으로 3~4일이면 되찾고, 가공품은 원재료로 팔 때의 1.5~2배다.
// 하루 벌이(가공 · 먹이 없음): 닭 6 · 오리 7 · 토끼 6.5 · 소 10 · 염소 8 · 양 9 · 돼지 10 · 타조 14 · 공룡 14 · 말 4(이동 단축이 본업).
const item = (id,name,category,subcategory,price,description,extra={})=>Object.freeze({
  id,name,category,subcategory,price,description,...extra,
});

export const RANCH_HAY = item('item.ranch.hay','목장 건초·모이','재료','식재료·곡물',1,
  '0층 목장에서 파는 건초와 모이. 가축에게 주면 그날 성장·생산이 6시간 앞당겨진다.');
export const RANCH_HAY_BUNDLES = Object.freeze([5,10,30]);

const WOOL_ITEMS = WOOL_COLORS.map(c=>item('item.ranch.wool.'+c.key,c.label+' 양털','재료','천·가죽',18,
  '목장 양에게서 깎은 '+c.label+' 양털. 물레로 옷감을 짤 수 있다.',{iconPath:'./assets/ranch/wool/Wool'+c.file+'.png'}));
const CLOTH_ITEMS = WOOL_COLORS.map(c=>item('item.ranch.cloth.'+c.key,c.label+' 양모 옷감','재료','천·가죽',72,
  c.label+' 양털을 물레로 짠 부드러운 옷감. 방한 도구와 마구·가구 재료다.',{iconPath:'./assets/ranch/wool/Cloth'+c.file+'.png'}));

export const RANCH_PRODUCE_ITEMS = Object.freeze([
  RANCH_HAY,
  item('item.ranch.egg','목장 달걀','식품','식재료·곡물',6,'작은 우리 닭이 낳은 신선한 달걀. 먹으면 체력을 3 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:3}}),
  item('item.ranch.gold-egg','황금 달걀','식품','보존식·간식',20,'희귀 닭이 낳은 빛나는 달걀. 먹으면 체력을 8 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:8}}),
  item('item.ranch.duck-egg','오리알','식품','식재료·곡물',8,'연못 오리가 낳은 알. 먹으면 마력을 3 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:3}}),
  item('item.ranch.duck-feather','고운 오리 깃털','재료','특수 재료',8,'오리가 떨어뜨린 방수 깃털. 도구와 마구 손질에 쓰인다.',
    {iconPath:'./assets/ranch/duck/items/MallardMaleFeather.png'}),
  item('item.ranch.rabbit-fur','보드라운 토끼털','재료','천·가죽',24,'토끼에게서 빗어 모은 부드러운 털.'),
  item('item.ranch.clover','네잎클로버','소모품','부적·보조',10,'토끼가 물어 온 네잎클로버. 원정 중 행운의 기운을 준다.'),
  item('item.ranch.dino-egg','공룡·용 알','재료','특수 재료',40,'작은 우리 부화기에 넣으면 공룡·용이 깨어나는 신비한 알.',
    {iconPath:'./assets/ranch/dino/DragonEgg.png'}),
  item('item.ranch.milk','신선한 우유','식품','보존식·간식',12,'큰 축사 소에게서 짠 우유. 먹으면 체력을 5 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:5}}),
  item('item.ranch.goat-milk','산양유','식품','보존식·간식',16,'염소에게서 짠 고소한 산양유. 먹으면 마력을 5 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:5}}),
  item('item.ranch.truffle','향긋한 트러플','식품','식재료·곡물',40,'돼지가 흙을 파헤쳐 찾은 귀한 트러플. 먹으면 체력과 마력을 조금 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:7}}),
  item('item.ranch.ostrich-egg','타조 대형 알','식품','식재료·곡물',84,'타조류가 낳은 큼직한 알. 먹으면 체력을 9 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:9}}),
  ...WOOL_ITEMS,
  item('item.ranch.chicken-mayo','치킨 마요네즈','식품','보존식·간식',12,'달걀로 만든 고소한 마요네즈. 먹으면 체력을 7 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:7},iconPath:'./assets/ranch/chicken/ChickenMayo.png'}),
  item('item.ranch.gold-mayo','황금 마요네즈','식품','보존식·간식',36,'황금 달걀로 만든 진하고 고운 마요네즈. 먹으면 체력을 11 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:11},iconPath:'./assets/ranch/chicken/ChickenMayo.png'}),
  item('item.ranch.duck-mayo','오리 마요네즈','식품','보존식·간식',24,'오리알로 만든 진한 마요네즈. 먹으면 마력을 7 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:7},iconPath:'./assets/ranch/duck/items/DuckMayo.png'}),
  item('item.ranch.ostrich-mayo','타조 마요네즈','식품','보존식·간식',140,'타조 대형 알을 통째로 휘저어 만든 묵직한 마요네즈. 먹으면 체력을 15 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:15},iconPath:'./assets/ranch/chicken/ChickenMayo.png'}),
  item('item.ranch.dino-mayo','공룡 마요네즈','식품','보존식·간식',84,'공룡·용 알로 만든 진귀한 마요네즈. 먹으면 체력을 12 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:12},iconPath:'./assets/ranch/dino/DinoMayo.png'}),
  item('item.ranch.cheese','숙성 치즈','식품','보존식·간식',40,'우유를 치즈 틀에 굳혀 만든 보존식. 먹으면 체력을 10 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:10}}),
  item('item.ranch.goat-cheese','산양 치즈','식품','보존식·간식',64,'산양유로 만든 향긋한 치즈. 먹으면 마력을 10 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:10}}),
  item('item.ranch.rabbit-felt','토끼털 펠트','재료','천·가죽',76,'보드라운 토끼털을 꾹꾹 눌러 다진 고급 펠트 원단.'),
  item('item.ranch.duck-down','오리털 솜','재료','천·가죽',40,'고운 오리 깃털만 추려 만든 가볍고 따뜻한 충전 솜.'),
  item('item.ranch.truffle-oil','트러플 오일','식품','보존식·간식',76,'향긋한 트러플을 반나절 동안 천천히 압착해 낸 황금빛 기름. 먹으면 체력을 10 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:10}}),
  item('item.ranch.truffle-cheese','트러플 숙성 치즈','식품','보존식·간식',160,'숙성 치즈에 트러플을 박아 하루 동안 오크통에서 재운 최고급 치즈. 먹으면 체력을 16 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:16}}),
  item('item.ranch.dried-lamp-mushroom','건조 등불버섯','식품','보존식·간식',36,'등불버섯을 은은한 불에 말려 향을 농축한 보존식. 먹으면 마력을 9 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:9}}),
  item('item.ranch.truffle-mushroom-paste','트러플 버섯 페이스트','식품','보존식·간식',116,'트러플과 등불버섯을 반나절 동안 뭉근히 졸인 진한 소스. 먹으면 마력을 14 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:14}}),
  item('item.ranch.smoked-dino-egg','훈제 공룡알 절임','식품','보존식·간식',144,'공룡·용 알을 참나무 연기로 18시간 훈연해 절인 별미. 먹으면 체력을 16 회복한다.',
    {tags:['food'],effect:{resource:'hp',amount:16}}),
  item('item.ranch.dino-amber-craft','용알 호박 공예품','재료','특수 재료',180,'공룡·용 알 껍질과 오리 깃털을 하루 동안 연마해 빚은 희귀 공예품.'),
  item('item.ranch.unicorn-thread','유니콘 실타래','재료','특수 재료',360,'유니콘 갈기를 하루 동안 정성껏 뽑아낸 무지갯빛 비단 실타래.'),
  item('item.ranch.rich-compost','고급 발효 퇴비','재료','식재료·곡물',44,'잘 삭은 말 거름을 다시 발효시켜 농축한 기름진 거름 포대.'),
  item('item.ranch.wool-yarn','고운 양모 털실','재료','천·가죽',36,'양털을 물레로 천천히 자아낸 포근한 털실 타래.',{iconPath:'./assets/ranch/wool/WoolWhite.png'}),
  item('item.ranch.rabbit-yarn','토끼털 실타래','재료','천·가죽',48,'보드라운 토끼털을 가늘게 뽑아 꼬아 만든 고급 털실.'),
  item('item.ranch.wool-blanket','무늬 양모 담요','재료','천·가죽',260,'양모 털실과 옷감을 베틀로 촘촘히 짜낸 두툼한 무늬 담요.',{iconPath:'./assets/ranch/wool/ClothLightBrown.png'}),
  item('item.ranch.rabbit-shawl','토끼털 숄','재료','천·가죽',230,'토끼털 펠트와 실타래를 엮어 짠 가볍고 따뜻한 숄.',{iconPath:'./assets/ranch/wool/ClothWhite.png'}),
  item('item.ranch.duck-quilt','오리털 누비 이불','재료','천·가죽',270,'오리털 솜을 하얀 양모 옷감 사이에 고르게 넣어 누빈 고급 이불.',{iconPath:'./assets/ranch/wool/ClothWhite.png'}),
  item('item.ranch.zebra-tapestry','얼룩말 무늬 직물','재료','특수 재료',250,'얼룩말 꼬리털과 검은 옷감을 엮어 흑백 무늬를 살린 장식 직물.',{iconPath:'./assets/ranch/wool/ClothGrey.png'}),
  item('item.ranch.shadow-silk','그림자 비단 망토감','재료','특수 재료',340,'그림자 말갈기를 검은 옷감과 직조해 빛을 머금는 고급 망토 원단.',{iconPath:'./assets/ranch/wool/ClothBlack.png'}),
  item('item.ranch.unicorn-brocade','유니콘 무지개 직물','재료','특수 재료',760,'유니콘 실타래와 하얀 옷감을 장시간 직조한 최고급 비단 직물.',{iconPath:'./assets/ranch/wool/ClothWhite.png'}),
  item('item.ranch.herb-goat-cheese','산양 허브 치즈','식품','보존식·간식',140,'산양 치즈에 안개 약초를 발라 18시간 숙성한 향긋한 치즈. 먹으면 마력을 15 회복한다.',
    {tags:['food'],effect:{resource:'mp',amount:15}}),
  ...CLOTH_ITEMS,
// 말의 생산품. 빗질해 모은 갈기와, 짐말이 남기는 거름. 희귀 말은 제 갈기를 남긴다.
  item('item.ranch.horsehair','윤기 나는 말갈기','재료','천·가죽',16,'마구간 말을 빗질해 모은 질긴 갈기. 말총 끈을 꼬는 데 쓴다.'),
  item('item.ranch.manure','잘 삭은 말 거름','재료','식재료·곡물',8,'짐말이 남긴 거름을 마구간 뒤에서 삭힌 것. 뒤뜰 텃밭에 쓰면 좋다고들 한다.'),
  item('item.ranch.zebra-hair','얼룩말 꼬리털','재료','특수 재료',60,'얼룩말이 떨군 줄무늬 꼬리털. 무늬가 고와 장식 끈으로 비싸게 팔린다.'),
  item('item.ranch.shadow-mane','그림자 말갈기','재료','특수 재료',100,'그림자 말이 지나간 자리에 남은 검은 갈기. 해가 들어도 그늘처럼 서늘하다.'),
  item('item.ranch.unicorn-mane','유니콘 갈기','재료','특수 재료',200,'유니콘이 스스로 떨군 무지갯빛 갈기. 쥐면 손끝이 따뜻해진다.'),
  item('item.ranch.horsehair-cord','말총 끈','재료','장비 부속',40,'말갈기를 단단히 꼬아 만든 끈. 활시위와 마구 손질에 두루 쓴다.'),
  item('item.ranch.bridle','가죽 굴레','재료','장비 부속',120,'마구간 말에게 씌우는 튼튼한 굴레. 도시 이동 단축 +3%.'),
  item('item.ranch.saddle','여행용 안장','재료','장비 부속',160,'마구간 말에 얹는 편한 안장. 도시 이동 단축 +4%.'),
]);

export const ranchItems = RANCH_PRODUCE_ITEMS;

// 목장 즉시 가공 제작법 (솜씨꾼 당번/전담이 있으면 1/4 확률로 1개 더 완성)
export const RANCH_RECIPES = Object.freeze([
  {id:'chicken-mayo',label:'치킨 마요네즈',inputs:[{id:'item.ranch.egg',count:1}],output:{id:'item.ranch.chicken-mayo',count:1}},
  {id:'gold-mayo',label:'황금 마요네즈',inputs:[{id:'item.ranch.gold-egg',count:1}],output:{id:'item.ranch.gold-mayo',count:1}},
  {id:'duck-mayo',label:'오리 마요네즈',inputs:[{id:'item.ranch.duck-egg',count:1}],output:{id:'item.ranch.duck-mayo',count:1}},
  {id:'ostrich-mayo',label:'타조 마요네즈',inputs:[{id:'item.ranch.ostrich-egg',count:1}],output:{id:'item.ranch.ostrich-mayo',count:1}},
  {id:'dino-mayo',label:'공룡 마요네즈',inputs:[{id:'item.ranch.dino-egg',count:1}],output:{id:'item.ranch.dino-mayo',count:1}},
  {id:'cheese',label:'숙성 치즈',inputs:[{id:'item.ranch.milk',count:2}],output:{id:'item.ranch.cheese',count:1}},
  {id:'goat-cheese',label:'산양 치즈',inputs:[{id:'item.ranch.goat-milk',count:2}],output:{id:'item.ranch.goat-cheese',count:1}},
  {id:'rabbit-felt',label:'토끼털 펠트',inputs:[{id:'item.ranch.rabbit-fur',count:2}],output:{id:'item.ranch.rabbit-felt',count:1}},
  {id:'duck-down',label:'오리털 솜',inputs:[{id:'item.ranch.duck-feather',count:3}],output:{id:'item.ranch.duck-down',count:1}},
  ...WOOL_COLORS.map(c=>({
    id:'cloth-'+c.key,label:c.label+' 양모 옷감',
    inputs:[{id:'item.ranch.wool.'+c.key,count:2}],output:{id:'item.ranch.cloth.'+c.key,count:1},
  })),
  {id:'horsehair-cord',label:'말총 끈',inputs:[{id:'item.ranch.horsehair',count:2}],output:{id:'item.ranch.horsehair-cord',count:1}},
  {id:'bridle',label:'가죽 굴레',inputs:[{id:'item.ranch.cloth.brown',count:1},{id:'item.ranch.duck-feather',count:1}],output:{id:'item.ranch.bridle',count:1}},
  {id:'bridle-cord',label:'가죽 굴레 (말총 끈)',inputs:[{id:'item.ranch.cloth.brown',count:1},{id:'item.ranch.horsehair-cord',count:1}],output:{id:'item.ranch.bridle',count:1}},
  {id:'saddle',label:'여행용 안장',inputs:[{id:'item.ranch.cloth.white',count:1},{id:'item.ranch.rabbit-fur',count:2}],output:{id:'item.ranch.saddle',count:1}},
]);
export const ranchRecipeById = new Map(RANCH_RECIPES.map(r=>[r.id,r]));

// 숙성 · 압착 · 직조대 (시간이 걸리는 대신 값이 높은 장인 가공품 · 최대 6칸 동시 진행)
const ALL_WOOL_IDS = WOOL_COLORS.map(c=>'item.ranch.wool.'+c.key);
const ALL_CLOTH_IDS = WOOL_COLORS.map(c=>'item.ranch.cloth.'+c.key);
export const RANCH_AGING_SLOTS = 6;
export const RANCH_AGING_RECIPES = Object.freeze([
  {id:'truffle-oil',label:'트러플 오일',method:'압착',minutes:12*60,
    inputs:[{id:'item.ranch.truffle',count:1}],output:{id:'item.ranch.truffle-oil',count:1}},
  {id:'truffle-cheese',label:'트러플 숙성 치즈',method:'숙성',minutes:24*60,
    inputs:[{id:'item.ranch.cheese',count:1},{id:'item.ranch.truffle',count:1}],output:{id:'item.ranch.truffle-cheese',count:1}},
  {id:'herb-goat-cheese',label:'산양 허브 치즈',method:'숙성',minutes:18*60,
    inputs:[{id:'item.ranch.goat-cheese',count:1},{id:'item.yard.crop.z01',altIds:['item.yard.ripe.z01'],count:2}],output:{id:'item.ranch.herb-goat-cheese',count:1}},
  {id:'dried-lamp-mushroom',label:'건조 등불버섯',method:'건조',minutes:6*60,
    inputs:[{id:'item.yard.crop.z04',altIds:['item.yard.ripe.z04'],count:2}],output:{id:'item.ranch.dried-lamp-mushroom',count:1}},
  {id:'truffle-mushroom-paste',label:'트러플 버섯 페이스트',method:'졸임',minutes:12*60,
    inputs:[{id:'item.ranch.truffle',count:1},{id:'item.yard.crop.z04',altIds:['item.yard.ripe.z04'],count:2}],output:{id:'item.ranch.truffle-mushroom-paste',count:1}},
  {id:'smoked-dino-egg',label:'훈제 공룡알 절임',method:'훈연',minutes:18*60,
    inputs:[{id:'item.ranch.dino-egg',count:1}],output:{id:'item.ranch.smoked-dino-egg',count:1}},
  {id:'dino-amber-craft',label:'용알 호박 공예품',method:'연마',minutes:24*60,
    inputs:[{id:'item.ranch.dino-egg',count:1},{id:'item.ranch.duck-feather',count:2}],output:{id:'item.ranch.dino-amber-craft',count:1}},
  {id:'wool-yarn',label:'고운 양모 털실',method:'방적',minutes:6*60,
    inputs:[{id:ALL_WOOL_IDS[0],altIds:ALL_WOOL_IDS.slice(1),label:'양털(아무 색)',count:1}],output:{id:'item.ranch.wool-yarn',count:1}},
  {id:'rabbit-yarn',label:'토끼털 실타래',method:'방적',minutes:8*60,
    inputs:[{id:'item.ranch.rabbit-fur',count:1}],output:{id:'item.ranch.rabbit-yarn',count:1}},
  {id:'wool-blanket',label:'무늬 양모 담요',method:'직조',minutes:18*60,
    inputs:[{id:'item.ranch.wool-yarn',count:2},{id:ALL_CLOTH_IDS[0],altIds:ALL_CLOTH_IDS.slice(1),label:'양모 옷감(아무 색)',count:1}],output:{id:'item.ranch.wool-blanket',count:1}},
  {id:'rabbit-shawl',label:'토끼털 숄',method:'직조',minutes:18*60,
    inputs:[{id:'item.ranch.rabbit-felt',count:1},{id:'item.ranch.rabbit-yarn',count:1}],output:{id:'item.ranch.rabbit-shawl',count:1}},
  {id:'duck-quilt',label:'오리털 누비 이불',method:'누빔',minutes:18*60,
    inputs:[{id:'item.ranch.duck-down',count:2},{id:'item.ranch.cloth.white',count:1}],output:{id:'item.ranch.duck-quilt',count:1}},
  {id:'zebra-tapestry',label:'얼룩말 무늬 직물',method:'직조',minutes:20*60,
    inputs:[{id:'item.ranch.zebra-hair',count:1},{id:'item.ranch.cloth.black',count:1}],output:{id:'item.ranch.zebra-tapestry',count:1}},
  {id:'shadow-silk',label:'그림자 비단 망토감',method:'직조',minutes:24*60,
    inputs:[{id:'item.ranch.shadow-mane',count:1},{id:'item.ranch.cloth.black',count:1}],output:{id:'item.ranch.shadow-silk',count:1}},
  {id:'unicorn-thread',label:'유니콘 실타래',method:'정련',minutes:24*60,
    inputs:[{id:'item.ranch.unicorn-mane',count:1}],output:{id:'item.ranch.unicorn-thread',count:1}},
  {id:'unicorn-brocade',label:'유니콘 무지개 직물',method:'직조',minutes:30*60,
    inputs:[{id:'item.ranch.unicorn-thread',count:1},{id:'item.ranch.cloth.white',count:1}],output:{id:'item.ranch.unicorn-brocade',count:1}},
  {id:'rich-compost',label:'고급 발효 퇴비',method:'발효',minutes:6*60,
    inputs:[{id:'item.ranch.manure',count:3}],output:{id:'item.ranch.rich-compost',count:1}},
]);
export const ranchAgingRecipeById = new Map(RANCH_AGING_RECIPES.map(r=>[r.id,r]));

// 파견지 (방문한 도시 또는 보스 격퇴 구역)
export const EXPEDITION_TARGETS = Object.freeze([
  {id:'bellgate',label:'종문성 들녘',kind:'town',minutes:8*60,rewardId:'item.ranch.hay',rewardCount:3},
  {id:'orchardfold',label:'사과울 초원',kind:'town',minutes:10*60,rewardId:'item.ranch.wool.white',rewardCount:1},
  {id:'floodgarden',label:'물버들뜰 물가',kind:'town',minutes:10*60,rewardId:'item.ranch.duck-feather',rewardCount:1},
  {id:'fourways',label:'네갈래 역참길',kind:'town',minutes:12*60,rewardId:'item.ranch.truffle',rewardCount:1},
  {id:'windmane',label:'바람말 목초지',kind:'town',minutes:12*60,rewardId:'item.ranch.milk',rewardCount:2},
  {id:'Z01',label:'녹종의 숲 저층',kind:'zone',bossFloor:10,minutes:12*60,rewardId:'item.yard.seed.z01',rewardCount:1},
  {id:'Z02',label:'물레방앗골 저층',kind:'zone',bossFloor:20,minutes:14*60,rewardId:'item.yard.seed.z02',rewardCount:1},
  {id:'Z03',label:'붉은소금 협곡 저층',kind:'zone',bossFloor:30,minutes:16*60,rewardId:'item.yard.seed.z03',rewardCount:1},
  {id:'Z07',label:'천둥목장 초원',kind:'zone',bossFloor:70,minutes:20*60,rewardId:'item.ranch.dino-egg',rewardCount:1},
]);
export const expeditionTargetById = new Map(EXPEDITION_TARGETS.map(t=>[t.id,t]));
