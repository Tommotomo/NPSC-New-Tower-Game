// 연구실 — 전리품 공방. 탑의 전리품을 연구해 도구·장비·아티팩트 제작법을 연다.
//   도구     텃밭 작물로 만드는 소모품. 어디서나 쓰는 회복·피로 해소·집중 효과(기존 utility).
//   장비     층 완료 보상 둘을 본보기로 연구하고, 그 구역 지역 재료로 만드는 방어구.
//   아티팩트 구역 보스 보상을 연구하고, 그 구역 지역 재료 둘로 만드는 장신구 칸 장비. 보스 보상은 남는다.
//   조리     텃밭 작물로 만드는 특식·고양이 간식·동료 도시락.
// 연구는 본보기를 갖고만 있으면 되고 쓰지 않는다. 연구비와 시간만 든다.
// 도구는 녹종의 숲~잿눈 대장간(1~50층) 다섯 구역에만 있다. 장비와 아티팩트는 스무 구역(1~200층) 모두에 있다.
// 6구역부터의 연구비 · 제작비는 장비 15 + 구역×15, 아티팩트 20 + 구역×20(12월 7일 확장).
import {TOWER_FLOORS,TOWER_LOOT,TOWER_ZONES} from './tower-db-data.js';
import {YARD_ZONE_CROPS} from './yard-data.js';
import {cropByZone} from './special-room-data.js';
import {backyardMinutes} from './world-clock.js';

const HOUR = 60;
const zoneById = new Map(TOWER_ZONES.map(zone=>[zone.id,zone]));
const lootById = new Map(TOWER_LOOT.map(item=>[item.id,item]));
const floorReward = n=>{
  const floor=TOWER_FLOORS.find(f=>f.floor===n);
  return {id:'floor-reward.'+n,name:floor.reward};
};
const loot = id=>({id,name:lootById.get(id).name});
const cropOf = zoneId=>{
  const crop=YARD_ZONE_CROPS.find(c=>c.zoneId===zoneId) || cropByZone.get(zoneId);
  return {ids:[crop.crop.id,crop.ripeCrop.id],label:crop.name+' (제철 포함)',name:crop.name};
};
const statText = stats=>Object.entries(stats).map(([key,value])=>key+' +'+value).join(' · ');

// [구역, 도구, 장비, 아티팩트]
const ZONES = [
  ['Z01',
    {key:'mist-salve',name:'안개 약초 연고',utility:'fatigue',crop:2,extra:[{ids:['item.town.beeswax'],label:'밀랍 덩어리',qty:1}],
      text:'안개 약초를 밀랍에 개어 만든 연고. 환경 피로를 해소하고 HP 4 회복.'},
    {key:'hive-guard',name:'숲지기 벌집 경갑',stats:{VIT:1,DEX:1},refs:[2,6],material:'loot.Z01.2',coins:30,
      text:'벌집 어깨덮개와 나이테 등판을 본떠 송진으로 이어 붙인 가벼운 경갑.'},
    {key:'horn-bell',name:'종뿔 바람방울',stats:{WIS:2,LUK:1},boss:'loot.Z01.3',coins:40,
      text:'녹슨 종뿔을 깎아 만든 작은 방울. 안개 속에서 맑게 울려 마음을 가라앉힌다.'}],
  ['Z02',
    {key:'cress-tea',name:'물냉이 각성차',utility:'tea-set',crop:2,extra:[{ids:['item.town.pure-water'],label:'정제수',qty:1}],
      text:'물냉이를 정제수에 우린 차. MP 6 회복과 다음 판정 집중(+1).'},
    {key:'pearl-coat',name:'겹진주 방수 외투',stats:{VIT:2,DEX:1},refs:[16,18],material:'loot.Z02.1',coins:45,
      text:'겹진주 단추와 녹물 허물 칼집을 본떠 물먹은 삼실로 누빈 방수 외투.'},
    {key:'wheel-charm',name:'청동축 물레 부적',stats:{WIS:2,DEX:1},boss:'loot.Z02.3',coins:60,
      text:'물레의 청동축 조각을 축으로 삼은 부적. 손끝에서 물살의 방향이 느껴진다.'}],
  ['Z03',
    {key:'turnip-pickle',name:'붉은 순무 소금 절임',utility:'super-meal',crop:3,extra:[],
      text:'붉은 순무를 협곡 소금에 절인 원정 식량. HP 8 · MP 5 회복, 환경 피로 해소.'},
    {key:'salt-greaves',name:'암염 징 등반 경갑',stats:{STR:1,VIT:2},refs:[21,22],material:'loot.Z03.2',coins:60,
      text:'암염 발뒤축 징과 돌소 멍에끈을 본떠 절벽양 털로 안감을 댄 등반 경갑.'},
    {key:'fork-pendant',name:'소금왕의 굽쇠 펜던트',stats:{STR:2,VIT:1,WIS:1},boss:'loot.Z03.3',coins:80,
      text:'소금왕의 굽쇠를 본뜬 펜던트. 가볍게 퉁기면 발밑 지반의 울림이 돌아온다.'}],
  ['Z04',
    {key:'lamp-torch',name:'등불버섯 횃불',utility:'torch',crop:2,extra:[{ids:['item.town.hemp-cord'],label:'질긴 삼줄',qty:1}],
      text:'등불버섯 갓을 삼줄에 엮은 횃불. 젖음을 해소하고 다음 판정 집중(+1).'},
    {key:'curtain-cloak',name:'커튼실 탐굴 망토',stats:{DEX:2,WIS:2},refs:[34,37],material:'loot.Z04.2',coins:80,
      text:'물거울 눈막과 커튼실을 본떠 균사 가죽으로 테를 두른 탐굴 망토.'},
    {key:'wick-lantern',name:'어미등불 심지 등롱',stats:{INT:2,WIS:2},boss:'loot.Z04.3',coins:100,
      text:'어미등불의 심지를 옮겨 단 손바닥만 한 등롱. 꺼지지 않는 빛이 생각을 밝힌다.'}],
  ['Z05',
    {key:'ember-yam',name:'숯불 고구마 찜',utility:'meal',crop:3,extra:[],
      text:'숯불 고구마를 대장간 화덕에 찐 식사. HP 6 · MP 4 회복, 환경 피로 −1.'},
    {key:'temper-pauldron',name:'담금질 내열 견갑',stats:{STR:2,VIT:2},refs:[43,48],material:'loot.Z05.1',coins:100,
      text:'담금질 어깨판과 사각 못머리를 본떠 재먹은 철편으로 두드린 내열 견갑.'},
    {key:'anvil-seal',name:'식지 않는 모루 인장',stats:{STR:2,VIT:2,LUK:1},boss:'loot.Z05.3',coins:120,
      text:'식지 않는 모루못을 녹여 찍은 인장. 손에 쥐면 늘 은근히 따뜻하다.'}],
  // 6~20구역(51~200층): 도구 없이 장비와 아티팩트만. 본보기 층 보상은 다른 제작법의 부재(118 · 129 · 162 · 169층)와
  // 서사 물품(97~99 · 166 · 199층)을 피해 골랐다.
  ['Z06', null,
    {key:'fresco-habit',name:'프레스코 잠수 수도복',stats:{VIT:3,WIS:2},refs:[53,58],material:'loot.Z06.2',coins:105,
      text:'프레스코 가죽과 묘원의 부표추를 본떠 등잔밀랍을 먹인 잠수 수도복. 밀물에도 옷자락이 뜨지 않는다.'},
    {key:'tide-lamp-charm',name:'파도잡이 등잔 목걸이',stats:{WIS:3,INT:2},boss:'loot.Z06.3',coins:140,
      text:'파도잡이 등잔의 불빛을 유리알에 옮겨 담은 목걸이. 물 아래에서도 빛이 흐려지지 않는다.'}],
  ['Z07', null,
    {key:'storm-fleece',name:'번개양 절연 조끼',stats:{VIT:3,DEX:2},refs:[64,69],material:'loot.Z07.1',coins:120,
      text:'은빛 옆줄과 폭풍알 껍질을 본떠 번개양 털을 누빈 절연 조끼. 낙뢰가 스쳐도 털끝만 선다.'},
    {key:'stormfeather-brooch',name:'폭풍깃 브로치',stats:{DEX:3,LUK:2,WIS:1},boss:'loot.Z07.3',coins:160,
      text:'폭풍깃의 깃대를 구리 테에 고정한 브로치. 벼락이 치기 전에 깃이 먼저 선다.'}],
  ['Z08', null,
    {key:'winterfur-coat',name:'푸른 겨울털 방한복',stats:{VIT:4,STR:2},refs:[71,78],material:'loot.Z08.1',coins:135,
      text:'푸른 겨울털과 쌍갈기 털띠를 본떠 빙심 지방을 먹인 방한복. 빙벽에 등을 대도 온기가 남는다.'},
    {key:'last-molar-pendant',name:'마지막 어금니 목걸이',stats:{STR:3,VIT:3},boss:'loot.Z08.3',coins:180,
      text:'마지막 어금니를 본떠 상아 구슬과 꿴 목걸이. 쥐면 얼음 밑의 낮은 울림이 손에 전해진다.'}],
  ['Z09', null,
    {key:'shade-mantle',name:'그늘비단 사막 망토',stats:{DEX:3,VIT:3},refs:[83,86],material:'loot.Z09.2',coins:150,
      text:'검은 양산날개와 모래돛 가죽을 본떠 그늘비단으로 지은 사막 망토. 정오에도 그늘이 몸을 따라온다.'},
    {key:'noon-eye-monocle',name:'정오의 눈 외알 안경',stats:{INT:4,WIS:2,LUK:1},boss:'loot.Z09.3',coins:200,
      text:'정오의 눈을 본떠 일광유리를 갈아 끼운 외알 안경. 닳은 글자와 숨은 금이 또렷이 보인다.'}],
  ['Z10', null,
    {key:'whiteiron-scale',name:'백철 비늘 근무 갑옷',stats:{VIT:4,STR:3},refs:[91,93],material:'loot.Z10.1',coins:165,
      text:'백문 경첩과 빛살 칼코를 본떠 백철 비늘을 엮은 근무 갑옷. 백야의 빛을 받아도 눈이 부시지 않게 결을 죽였다.'},
    {key:'returner-signet',name:'귀환자의 인장 반지',stats:{WIS:3,LUK:2,VIT:2},boss:'loot.Z10.3',coins:220,
      text:'귀환자의 인장을 본떠 새긴 반지. 돌아올 길을 잊지 않게 한다.'}],
  ['Z11', null,
    {key:'bladder-suit',name:'부레막 상승 잠수복',stats:{DEX:4,VIT:3},refs:[102,109],material:'loot.Z11.1',coins:180,
      text:'방울 허파막과 갈퀴 물갈퀴를 본떠 부레막을 덧댄 잠수복. 거꾸로 흐르는 물에서도 몸이 뒤집히지 않는다.'},
    {key:'inverted-compass-charm',name:'뒤집힌 나침패 고리',stats:{DEX:3,WIS:3,LUK:2},boss:'loot.Z11.3',coins:240,
      text:'뒤집힌 나침패를 본떠 바늘을 작은 고리에 띄운 장신구. 바늘은 늘 물이 솟는 쪽을 가리킨다.'}],
  ['Z12', null,
    {key:'dragonscale-greaves',name:'용비늘 초원 각반',stats:{STR:3,VIT:4,DEX:1},refs:[114,116],material:'loot.Z12.2',coins:195,
      text:'용비늘 허물과 척추돌 굽편을 본떠 골수풀 수액으로 굳힌 각반. 뼈 능선을 밟아도 발목이 꺾이지 않는다.'},
    {key:'keel-whistle-pendant',name:'용골 숨피리 목걸이',stats:{VIT:3,WIS:3,STR:2},boss:'loot.Z12.3',coins:260,
      text:'용골의 숨피리를 본떠 속빈 골편으로 깎은 목걸이. 큰 숨이 다가오면 가슴께에서 먼저 운다.'}],
  ['Z13', null,
    {key:'moonsilk-doublet',name:'달그림자 비단 겹옷',stats:{DEX:4,WIS:3,LUK:1},refs:[122,126],material:'loot.Z13.2',coins:210,
      text:'요람솜과 은실 꼬리추를 본떠 인분 은가루를 뿌려 지은 겹옷. 달빛 아래에서 옷자락 소리가 나지 않는다.'},
    {key:'crescent-spool-ring',name:'초승 실패 가락지',stats:{DEX:4,LUK:3,WIS:2},boss:'loot.Z13.3',coins:280,
      text:'초승 실패를 본떠 월견사 한 가닥을 감은 가락지. 허공을 디딜 때 손끝에 실의 당김이 느껴진다.'}],
  ['Z14', null,
    {key:'scribe-raincoat',name:'필경사의 방수 장옷',stats:{INT:4,WIS:3,VIT:2},refs:[134,137],material:'loot.Z14.2',coins:225,
      text:'책등 기름과 딱지 책갑을 본떠 방수피지를 겹쳐 지은 장옷. 빗속에서도 품에 넣은 종이가 마른 채로 있다.'},
    {key:'margin-bookmark',name:'물길의 여백 갈피표',stats:{INT:4,WIS:4,LUK:1},boss:'loot.Z14.3',coins:300,
      text:'물길의 여백 한 귀퉁이를 본떠 접은 갈피표. 지워진 문장의 다음 줄이 손끝에 먼저 읽힌다.'}],
  ['Z15', null,
    {key:'basalt-plate',name:'현무 볏비늘 내열 갑옷',stats:{STR:4,VIT:4,DEX:1},refs:[147,149],material:'loot.Z15.2',coins:240,
      text:'화식조 볏비늘과 불여울 뱀허물을 본떠 화산게 집게로 마디를 이은 내열 갑옷. 분기공 옆에서도 쇠가 달아오르지 않는다.'},
    {key:'firststep-flint-charm',name:'첫걸음 부싯돌 부적',stats:{STR:4,VIT:3,LUK:3},boss:'loot.Z15.3',coins:320,
      text:'첫걸음의 부싯돌을 본떠 부석 알에 불씨 무늬를 새긴 부적. 섬이 걸음을 옮기기 전에 먼저 따뜻해진다.'}],
  ['Z16', null,
    {key:'mirrorfrost-guard',name:'거울서리 접목 경갑',stats:{VIT:4,DEX:3,WIS:3},refs:[151,154],material:'loot.Z16.2',coins:255,
      text:'흰발 털장갑과 거울 밀랍을 본떠 은빛 접수로 테를 두른 경갑. 서리가 내려도 겉이 얼어붙지 않는다.'},
    {key:'twoseason-seed-locket',name:'두 철의 씨앗 로켓',stats:{VIT:4,WIS:4,LUK:2},boss:'loot.Z16.3',coins:340,
      text:'두 철의 사과씨를 본떠 만든 작은 로켓. 한쪽은 차고 한쪽은 따뜻해 몸의 숨을 고르게 한다.'}],
  ['Z17', null,
    {key:'banquet-gauntlet',name:'은박 연회 손등 갑옷',stats:{DEX:4,STR:3,LUK:3},refs:[161,163],material:'loot.Z17.2',coins:270,
      text:'자수기사의 골무와 밀랍통 손잡이를 본떠 식탁 은박을 입힌 손등 갑옷. 예법에 어긋나지 않게 조용히 빛난다.'},
    {key:'guest-spoon-pin',name:'주빈의 은수저 핀',stats:{WIS:4,LUK:4,VIT:3},boss:'loot.Z17.3',coins:360,
      text:'주빈의 은수저를 본떠 만든 옷깃 핀. 긴 식탁 앞에서도 손이 떨리지 않는다.'}],
  ['Z18', null,
    {key:'orbit-glidesuit',name:'식그늘 궤도 활강복',stats:{DEX:5,INT:3,WIS:3},refs:[173,176],material:'loot.Z18.2',coins:285,
      text:'식그늘 날개막과 샘거인 추돌을 본떠 성광고래 수염으로 뼈대를 세운 활강복. 중력이 바뀌어도 자세가 무너지지 않는다.'},
    {key:'star-anchor-earring',name:'떠돌이별 닻고리 귀걸이',stats:{DEX:4,INT:4,LUK:3},boss:'loot.Z18.3',coins:380,
      text:'떠돌이별의 닻고리를 본떠 궤도석을 물린 귀걸이. 떨어지는 방향이 바뀌기 전에 귓가가 먼저 기운다.'}],
  ['Z19', null,
    {key:'tomb-warden-mail',name:'왕릉 은고름 갑주',stats:{VIT:5,WIS:4,STR:2},refs:[184,187],material:'loot.Z19.2',coins:300,
      text:'수의 은고름과 마지막 짐틀 고리를 본떠 검은 밀랍으로 솔기를 봉한 갑주. 오래된 문 앞에서도 숨이 흐트러지지 않는다.'},
    {key:'blank-seal-pendant',name:'왕의 빈 인장 목걸이',stats:{WIS:5,INT:4,LUK:3},boss:'loot.Z19.3',coins:400,
      text:'왕의 빈 인장을 본떠 이름 자리를 비워 둔 목걸이. 잊힌 이름 앞에서 마음이 흔들리지 않는다.'}],
  ['Z20', null,
    {key:'fourseason-garb',name:'사계 종피 정원사 갑옷',stats:{VIT:5,WIS:4,DEX:3},refs:[193,198],material:'loot.Z20.2',coins:315,
      text:'첫 종껍질과 오색 물받이를 본떠 사계 종피로 안감을 댄 정원사 갑옷. 어느 계절의 흙을 밟아도 몸이 먼저 익는다.'},
    {key:'firstrain-dewdrop',name:'첫비 이슬 목걸이',stats:{WIS:5,VIT:4,LUK:3},boss:'loot.Z20.3',coins:420,
      text:'첫비의 물뿌리개에서 떨어진 첫 방울을 본떠 만든 목걸이. 마른 길에서도 목이 타지 않는다.'}],
];

const tierOf = zoneId=>Number(zoneId.slice(1));

export const LAB_PROJECTS = [];
export const labItems = [];
for (const [zoneId,tool,gear,artifact] of ZONES) {
  const zone=zoneById.get(zoneId), tier=tierOf(zoneId), crop=tool && cropOf(zoneId);
  const toolItem=tool && {id:'item.lab.'+tool.key,name:tool.name,price:4+tier*2,category:'소모품',subcategory:'응급·치료',
    utility:tool.utility,description:tool.text+' 연구실에서 연 제작법으로 만든다.'};
  const gearItem={id:'item.lab.'+gear.key,name:gear.name,price:Math.round(gear.coins*1.5),category:'장비',subcategory:'방어구',
    baseStats:Object.freeze({...gear.stats}),gearTier:'연구',description:gear.text+' 착용 시 기본 '+statText(gear.stats)+'.'};
  const artifactItem={id:'item.lab.'+artifact.key,name:artifact.name,price:Math.round(artifact.coins*1.5),category:'장비',subcategory:'아티팩트',
    baseStats:Object.freeze({...artifact.stats}),gearTier:'아티팩트',description:artifact.text+' 착용 시 기본 '+statText(artifact.stats)+'.'};
  labItems.push(...(toolItem ? [toolItem] : []),gearItem,artifactItem);
  const materials=TOWER_LOOT.filter(item=>item.zoneId===zoneId && item.acquisitionType==='지역 재료');
  LAB_PROJECTS.push(
    ...(tool ? [{id:'lab.'+tool.key,kind:'tool',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:toolItem,
      needs:[{ids:crop.ids,name:crop.name}],coins:8+tier*2,minutes:12*HOUR,
      recipe:{ingredients:[{...crop,qty:tool.crop},...tool.extra],coins:0}}] : []),
    {id:'lab.'+gear.key,kind:'gear',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:gearItem,
      needs:gear.refs.map(n=>{const ref=floorReward(n);return {ids:[ref.id],name:ref.name};}),coins:gear.coins,minutes:24*HOUR,
      recipe:{ingredients:[{ids:[gear.material],label:loot(gear.material).name,qty:1}],coins:gear.coins}},
    {id:'lab.'+artifact.key,kind:'artifact',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:artifactItem,
      needs:[{ids:[artifact.boss],name:loot(artifact.boss).name}],coins:artifact.coins,minutes:48*HOUR,
      recipe:{ingredients:materials.map(item=>({ids:[item.id],label:item.name,qty:1})),coins:artifact.coins}},
  );
}

// ------------------------------------------------------------------ 조리
// 텃밭 작물로 만드는 특식·고양이 간식·동료 도시락. 연구는 주재료 작물을 본보기로 한다.
export const CAT_TREAT_ID = 'item.lab.dish.cat-biscuit';
const allCrops=[...YARD_ZONE_CROPS,...[...cropByZone.values()]];
const ripeIds=allCrops.map(crop=>crop.ripeCrop.id);
const anyCropIds=[...allCrops.map(crop=>crop.crop.id),...ripeIds];
const zoneStart=zoneId=>zoneById.get(zoneId).startFloor;
const DISHES = [
  {key:'forest-soup',name:'안개 순무 수프',start:zoneStart('Z03'),need:cropOf('Z03'),
    item:{category:'식료품',subcategory:'보존식·간식',utility:'broth',giftBonus:3,tasteTag:'hearty',
      description:'안개 약초와 붉은 순무를 정제수에 끓인 수프. HP 10 회복, 환경 피로와 젖음을 해소한다.'},
    ingredients:[{...cropOf('Z01'),qty:1},{...cropOf('Z03'),qty:1},{ids:['item.town.pure-water'],label:'정제수',qty:1}]},
  {key:'cress-tea',name:'물냉이 꿀차',start:zoneStart('Z02'),need:cropOf('Z02'),
    item:{category:'식료품',subcategory:'차·음료',utility:'honey-tea',giftBonus:4,tasteTag:'tea',
      description:'물냉이를 꿀 절임 건과와 우린 차. MP 8 회복, 다음 판정 집중(+1), 바람 피로를 해소한다.'},
    ingredients:[{...cropOf('Z02'),qty:2},{ids:['item.town.honey-fruit'],label:'꿀 절임 건과',qty:1}]},
  {key:'season-pickle',name:'제철 모둠 절임',start:1,need:{ids:ripeIds,name:'제철 작물'},
    item:{category:'식료품',subcategory:'보존식·간식',utility:'feast',giftBonus:4,tasteTag:'hearty',
      description:'제철에 거둔 작물만 모아 절인 원정 특식. HP 12 · MP 6 회복, 환경 피로·젖음·바람 피로를 모두 해소한다.'},
    ingredients:[{ids:ripeIds,label:'아무 제철 작물',qty:3}]},
  {key:'cat-biscuit',name:'등불버섯 수제 간식',start:zoneStart('Z04'),need:cropOf('Z04'),
    item:{category:'식료품',subcategory:'보존식·간식',
      description:'등불버섯과 안개 약초를 말려 구운 수제 간식. 고양이와 강아지 모두 좋아하고, 먹이로 주면 좋아하는 먹이보다 정이 더 많이 오른다(먹이는 하루 한 번).'},
    ingredients:[{...cropOf('Z04'),qty:1},{...cropOf('Z01'),qty:1}]},
  {key:'lunchbox',name:'동료 도시락',start:1,need:{ids:anyCropIds,name:'텃밭 작물'},
    item:{category:'식료품',subcategory:'빵·조리식',giftBonus:7,tasteTag:'hearty',effect:Object.freeze({resource:'hp',amount:8}),
      description:'텃밭 작물과 건빵을 정갈하게 담은 도시락. HP 8 회복. 동료에게 선물하면 든든한 끼니로 반긴다.'},
    ingredients:[{ids:anyCropIds,label:'아무 텃밭 작물',qty:3},{ids:['item.town.barley-ration'],label:'겨울보리 건빵',qty:1}]},
];
for (const dish of DISHES) {
  const item={id:'item.lab.dish.'+dish.key,name:dish.name,price:6,...dish.item};
  labItems.push(item);
  LAB_PROJECTS.push({id:'lab.dish.'+dish.key,kind:'dish',zoneId:'cook',zoneName:'조리',startFloor:dish.start,result:item,
    needs:[{ids:dish.need.ids,name:dish.need.name}],coins:10,minutes:12*HOUR,
    recipe:{ingredients:dish.ingredients.map(({ids,label,qty})=>({ids,label,qty})),coins:0}});
}
Object.freeze(LAB_PROJECTS);

export const labProjectById = new Map(LAB_PROJECTS.map(project=>[project.id,project]));
export const labItemById = new Map(labItems.map(item=>[item.id,item]));
export const labGearById = new Map(labItems.filter(item=>item.baseStats).map(item=>[item.id,item]));

// 현장 제작 화면이 읽는 제작법. research가 끝나야 목록에 나온다.
export const LAB_CRAFT_RECIPES = Object.freeze(LAB_PROJECTS.map(project=>Object.freeze({
  id:'craft.'+project.id,resultId:project.result.id,research:project.id,coins:project.recipe.coins,
  ingredients:project.recipe.ingredients.map(spec=>({ids:spec.ids,label:spec.label,qty:spec.qty})),
})));

export const LAB_KIND_LABEL = Object.freeze({tool:'도구',gear:'장비',artifact:'아티팩트',dish:'조리'});

// 연구가 끝났는지. 연구대 위에서 시간이 다 된 과제도 끝난 것으로 본다.
export function labResearched(state,id) {
  const lab=state?.tower?.yard?.lab;
  if (!lab) return false;
  return lab.done.includes(id) || (lab.task?.id===id && backyardMinutes(state.clock)>=lab.task.ready);
}
