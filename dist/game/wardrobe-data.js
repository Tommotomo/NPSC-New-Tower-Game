// 안채 「의상실」 옷 도감 20벌 (기획: WARDROBE-PLAN.md · WARDROBE-ASSETS-1218.md).
// 옷은 모자 · 상의 · 하의 부위 시트(192×720, dir5)로 나뉘어 있고, 물드는 천은 부위마다 색 부호로 칠해져 있다.
//   모자 = 청록, 상의 = 파랑, 하의 = 초록. 밝기 네 단계(밝음 · 기본 · 그늘 · 깊은 그늘)만 쓰고, 색조 · 채도는 고른 색으로 덮어쓴다.
// color: 부위마다의 기본색(「원래 색으로」가 이 값으로 되돌린다). 고른 색은 「기본」 단계에 그대로 칠해진다.
// hidesBackhair: 이 옷의 모자를 쓰면 뒷머리를 그리지 않는다(뒤통수와 목을 덮는 모자).
// unlock: 'basic'은 처음부터 입을 수 있다. 나머지는 재봉이나 연구로 얻기 전까지 거울에서 미리보기만 한다.

export const WARDROBE_ART = './assets/yard/wardrobe/';
export const WARDROBE_PARTS = Object.freeze(['hat','top','bottom']);
export const WARDROBE_PART_LABEL = Object.freeze({hat:'모자',top:'상의',bottom:'하의'});

const outfit = (id,name,unlock,color,extra={})=>Object.freeze({id,name,unlock,color:Object.freeze(color),hasHat:Boolean(color.hat),hidesBackhair:false,...extra});

export const WARDROBE_OUTFITS = Object.freeze([
  outfit('climber','문턱도시 등반복','basic',{top:'#f2bd6d',bottom:'#9e7857'},{note:'길드 초입 등반자에게 지급되는 튼튼한 표준 활동복.'}),
  outfit('house','안채 마실복','basic',{top:'#f7e9cb',bottom:'#b8a38f'},{note:'안채와 뒤뜰을 거닐 때 가장 편한 넉넉한 차림.'}),
  outfit('yardwork','뒤뜰 일옷','basic',{top:'#e6d2ac',bottom:'#344973'},{note:'소매를 걷은 셔츠에 멜빵, 작업 바지와 장화.'}),
  outfit('rain-cape','물길 방수 덧옷','sewing',{top:'#459299',bottom:'#66594d'},{note:'물길에서 젖음을 덜어 주는 두건 달린 덧옷.',climate:'수변 젖음 피로 첫 1회 완화'}),
  outfit('felt-vest','펠트 채집 조끼','sewing',{top:'#cca83d',bottom:'#735f4b'},{note:'허리 주머니가 달린 펠트 조끼.',climate:'탑에 들어서면 다음 판정 집중 +1 (하루 1회)'}),
  outfit('alchemy-smock','청록 연금 덧옷','lab',{top:'#2e7373',bottom:'#595047'},{note:'옆으로 여미는 방염 덧옷과 긴 장갑.'}),
  outfit('fur-parka','흰등성이 털외투','sewing',{hat:'#8c674d',top:'#e6e1d8',bottom:'#736456'},{note:'털 깃을 단 두툼한 외투와 귀덮개 털모자.',climate:'눈마루 · 스발렌 한기 방호',hidesBackhair:true}),
  outfit('shade-robe','소금벌 차양 유목복','sewing',{hat:'#d9c398',top:'#ccb68f',bottom:'#998a7a'},{note:'눈부심을 가리는 두건과 긴 유목복.',climate:'타르칸 · 나지르 소금 눈부심 방호',hidesBackhair:true}),
  outfit('wax-robe','우기 밀랍 장삼','sewing',{hat:'#b29e74',top:'#386647',bottom:'#594e43'},{note:'밀랍을 먹인 장삼과 넓은 삿갓.',climate:'루망가 · 프라삿 물라 정글 방호'}),
  outfit('herb-coat','약초 방역 외투','sewing',{hat:'#acbf99',top:'#7b8c62',bottom:'#66594d'},{note:'높은 깃의 외투와 약초 여과 마스크.',climate:'열꽃성 열기 방호'}),
  outfit('sulfur-suit','유황 차단 작업복','sewing',{top:'#8c4f3f',bottom:'#59473e'},{note:'두꺼운 작업복과 앞자락, 장갑.',climate:'솔파라 유황 연기 방호'}),
  outfit('lead-coat','납실 누빔 차폐 코트','sewing',{top:'#45464c',bottom:'#393c40'},{note:'사선으로 누빈 차폐 코트.',climate:'네브라 마력 과포화 방호'}),
  outfit('shadow-silk','그림자 비단 예복','sewing',{top:'#5d3f73',bottom:'#373340'},{note:'그림자 비단으로 지은 예복.'}),
  // 2차 7벌(12/18): 마을 · 유적 · 문화에서 온 옷. 도안은 그 마을 단골 표식 「얼굴을 앎」부터 그 마을에서 산다.
  outfit('sumbi-diver','숨비곶 감물 물옷','town',{hat:'#d9d2c0',top:'#b5683a',bottom:'#8a5a3a'},{town:'sumbi',hidesBackhair:true,note:'잠녀들이 입는 몸에 붙는 감물 물옷과 질끈 묶은 머리 수건.',climate:'잠긴 유적에서 숨 최대 +1',perk:{dungeon:'d1',kind:'breath'}}),
  outfit('scalemere-dopo','비늘못 송연 도포','town',{hat:'#2b2a2e',top:'#9db3ad',bottom:'#6b6f70'},{town:'scalemere',note:'소매가 넓게 늘어진 청린국 문사의 도포와 말총 흑립.'}),
  outfit('windmane-rider','바람말 갈기 기마복','town',{hat:'#c9a27a',top:'#a8323a',bottom:'#5a4636'},{town:'windmane',note:'옆으로 여미는 초원 기마 장포와 술 달린 펠트 모자.',climate:'하루 한 번 탑 바람 피로 −1'}),
  outfit('grimont-tabard','그리몽 문장 덧옷','town',{hat:'#2f4a7a',top:'#2f4a7a',bottom:'#5b4a3a'},{town:'grimont',note:'누빔 받침옷 위에 두른 고성 문장 덧옷. 갑옷이 아니라 천옷이다.',climate:'고성 지하 기록실에서 무기를 맡겨도 공격이 무뎌지지 않음',perk:{dungeon:'v1',kind:'blade'}}),
  outfit('roccava-bath','로카바 욕장 가운','town',{hat:'#efe6d6',top:'#b4404a',bottom:'#e3d6c2'},{town:'roccava',hidesBackhair:true,note:'허리띠로 여민 분화구 욕장 거리의 가운과 굽 높은 나막신.',climate:'가라앉은 옛 욕장 거리의 첫 김 구멍에 김이 차지 않음',perk:{dungeon:'a1',kind:'steam'}}),
  outfit('batik-sarong','반다르카야 쪽빛 사롱','town',{hat:'#c98a3a',top:'#e8dcc2',bottom:'#2f4f86'},{town:'bandar-kaya',note:'헐렁한 윗옷과 허리에 감아 두른 쪽빛 바틱 사롱.',climate:'사라와 우기에 정글 습기 방호'}),
  outfit('belgora-lamplighter','벨고라 운하 등불지기 외투','town',{hat:'#56677a',top:'#56677a',bottom:'#3a3f48'},{town:'belgora',note:'짧은 어깨 망토와 황동 단추 두 줄의 운하 등불지기 외투.',climate:'벨고라 · 야르나 둘러보기 판정 +1'}),
]);
// 그림(부위 시트)이 있어 거울에서 입어 볼 수 있는 옷.
export const wardrobeHasArt = item=>Boolean(item) && item.art!==false;

// 처음부터 입을 수 있는 기본 차림. 도감 20벌의 수집 보상과 재봉 진척에는 포함하지 않는다.
// 같은 부위를 쓰는 두 차림은 shared로 원본 시트를 참조한다. flip은 왼쪽을 볼 때 모양이 다른 부위다.
export const WARDROBE_BASIC_LOOKS = Object.freeze([
  outfit('wildflower-apron','들꽃 앞치마 원피스','basic',{hat:'#f5d484',top:'#f3c96b',bottom:'#7d9548'}),
  outfit('royal-academy','왕립학당 교복','basic',{hat:'#334b79',top:'#334b79',bottom:'#ab3856'}),
  outfit('royal-academy-shorts','왕립학당 반바지','basic',{hat:'#334b79',top:'#334b79',bottom:'#ab3856'},{shared:{hat:'royal-academy',top:'royal-academy'}}),
  outfit('tavern-minstrel','여관의 악사복','basic',{hat:'#9e5332',top:'#81442f',bottom:'#a84c2d'}),
  outfit('promenade-hakama','개화기 산책복','basic',{hat:'#b32d53',top:'#fff8eb',bottom:'#843760'}),
  outfit('promenade-hakama-small','산책복 작은 리본','basic',{hat:'#b32d53',top:'#fff8eb',bottom:'#843760'},{shared:{top:'promenade-hakama',bottom:'promenade-hakama'}}),
  outfit('alley-courier','골목 심부름복','basic',{hat:'#767749',top:'#e5a232',bottom:'#767749'}),
  outfit('bamboo-training','대숲 수련복','basic',{hat:'#4a9268',top:'#76af7c',bottom:'#494757'}),
  outfit('bamboo-training-left','수련복 왼쪽 매듭','basic',{hat:'#4a9268',top:'#76af7c',bottom:'#494757'},{shared:{top:'bamboo-training',bottom:'bamboo-training'},flip:['hat']}),
  outfit('lotus-lantern','연등 나들이복','basic',{hat:'#ed4e3c',top:'#ee5935',bottom:'#175d61'},{flip:['hat','top']}),
  outfit('harbor-sailor','항구 세일러복','basic',{hat:'#2d4776',top:'#2d4776',bottom:'#2d4776'}),
  outfit('harbor-sailor-shorts','항구 세일러 반바지','basic',{hat:'#2d4776',top:'#2d4776',bottom:'#2d4776'},{shared:{hat:'harbor-sailor',top:'harbor-sailor'}}),
  outfit('maple-knit','단풍길 니트 차림','basic',{hat:'#70232d',top:'#70232d',bottom:'#38353a'},{flip:['hat']}),
  outfit('maple-knit-pants','단풍길 니트 긴바지','basic',{hat:'#70232d',top:'#70232d',bottom:'#38353a'},{shared:{hat:'maple-knit',top:'maple-knit'}}),
  outfit('first-snow-duffle','첫눈 더플코트','basic',{hat:'#2b2a3c',top:'#a9c9e6',bottom:'#383741'},{flip:['hat']}),
  outfit('first-snow-duffle-denim','첫눈 더플코트 흑청','basic',{top:'#a9c9e6',bottom:'#383741'}),
  outfit('monochrome-doll','흑백 인형 원피스','basic',{hat:'#fcfaf8',top:'#302e3a',bottom:'#302e3a'}),
  outfit('monochrome-doll-shorts','흑백 인형 재킷','basic',{top:'#302e3a',bottom:'#302e3a'}),
  // 망토와 화살통은 하의와 함께 입고 물들인다. 머리를 감싸는 모자는 얼굴이 보이는 영역만 남긴다.
  outfit('royal-guard','왕실 근위기사 갑옷','basic',{hat:'#b1c5dd',top:'#b1c5dd',bottom:'#2654a5'},{backLayer:'cape'}),
  outfit('forest-archer','숲길 궁수복','basic',{hat:'#608944',top:'#608944',bottom:'#965531'},{backLayer:'quiver',flip:['hat','top','bottom','quiver'],hidesBackhair:true,headMask:true}),
  outfit('dawn-priest','새벽 성당 사제복','basic',{hat:'#ffffff',top:'#ffffff',bottom:'#ffffff'},{hidesBackhair:true,headMask:true}),
  outfit('dawn-cassock','새벽 성당 신부복 (수단)','basic',{top:'#383838',bottom:'#383838'},{flip:['bottom']}),
]);

// 단품은 해당 부위의 옷장에만 표시하며 재봉 도감과 한 벌 목록에는 넣지 않는다.
const piece = (code,part,id,name,color,extra={})=>outfit(id,name,'basic',{[part]:color},{code,part,...extra});
export const WARDROBE_BASIC_PIECES = Object.freeze([
  piece('H11','hat','classic-beret','클래식 베레모','#fffeff'),
  piece('H12','hat','satin-back-bow','백 리본','#a02e4f'),
  piece('T1','top','classic-shirt','기본 흰 셔츠','#ffffff'),
  piece('T3','top','slim-mockneck','슬림 반목 니트','#2c2d36'),
  piece('T8','top','classic-waistcoat','클래식 정장 조끼','#30313b',{flip:['top']}),
  piece('T10','top','corset-blouse','코르셋 블라우스','#87513a'),
  piece('T11','top','cravat-shirt','크라바트 셔츠','#f6f5fb'),
  piece('T12','top','cropped-double-jacket','크롭 더블 재킷','#242530'),
  piece('T14','top','lace-up-shirt','레이스업 셔츠','#faf7ed'),
  piece('B1','bottom','classic-slacks','클래식 슬랙스','#383840'),
  piece('B5','bottom','mini-pleats','미니 플리츠 스커트','#383840'),
  piece('B10','bottom','shorts-longboots','숏팬츠와 롱부츠','#33333c'),
  piece('B11','bottom','wide-slacks','와이드 슬랙스','#4c4b5b'),
  piece('B12','bottom','long-flare','롱 플레어스커트','#4c4b5b'),
  piece('B14','bottom','frill-mini','프릴 미니스커트','#4c4b5b'),
]);

// 부위별 탭은 단품부터 보여 준다. 한 벌 탭의 순서는 그대로 유지한다.
export const wardrobeOutfitById = new Map([...WARDROBE_BASIC_PIECES,...WARDROBE_OUTFITS,...WARDROBE_BASIC_LOOKS].map(item=>[item.id,item]));
export const wardrobeHasPart = (item,part)=>Boolean(item && Object.hasOwn(item.color,part));
export const WARDROBE_DEFAULT = Object.freeze({hat:null,top:'house',bottom:'house'});

export function wardrobeLayerId(outfitId,part) {
  return wardrobeOutfitById.get(outfitId)?.shared?.[part] ?? outfitId;
}

export function wardrobeLayerUrl(outfitId,part,flipped=false) {
  const item=wardrobeOutfitById.get(wardrobeLayerId(outfitId,part));
  if (!item || (WARDROBE_PARTS.includes(part) && !wardrobeHasPart(item,part))) return null;
  if (part==='mask' && !item.headMask) return null;
  if ((part==='cape' || part==='quiver') && item.backLayer!==part) return null;
  const side=flipped && item.flip?.includes(part) ? '.flip' : '';
  return `${WARDROBE_ART}outfits/${item.id}.${part}${side}.png`;
}

// 마네킹(장비 묶음 보관): 기본 세 기, 안채 증축으로 다섯 기까지. 장비는 복제하지 않고 아이템 id만 기억한다.
export const WARDROBE_MANNEQUIN_BASE = 3;
export const WARDROBE_MANNEQUIN_MAX = 5;
export const WARDROBE_MANNEQUIN_UPGRADES = Object.freeze(['wardrobe-mannequin-1','wardrobe-mannequin-2']);
export const WARDROBE_MANNEQUIN_NAME_MAX = 12;
export const WARDROBE_MANNEQUIN_NAMES = Object.freeze(['탑 등반 주력','바깥 던전 · 항해','보스 결전','넷째 마네킹','다섯째 마네킹']);
// 맵(552×336) 위 마네킹 다섯 기의 가운데 x와 빈 자리 조각을 얹는 왼쪽 위.
export const WARDROBE_MANNEQUIN_X = Object.freeze([269,305,341,377,413]);
export const WARDROBE_EMPTY_PIECES = Object.freeze([{slot:3,file:'slot4-empty.png',x:360,y:21,w:36,h:81},{slot:4,file:'slot5-empty.png',x:396,y:21,w:32,h:81}]);
// 도감 마일스톤(4 · 7 · 10 · 13 · 20벌). 4벌이면 마네킹의 「연결 차림 함께 입기」가 열린다.
export const WARDROBE_LINK_LOOK_AT = 4;

// 재봉 도안 (15층 목장이 열리면 재봉 작업대가 열린다). 도안이 열리는 때는 재료가 나는 곳으로 나뉜다.
// mats: ids 가운데 아무것이나 합쳐 qty개. minutes: 뒤뜰 시계 분. coins: 동화.
const CLOTH_ANY = Object.freeze(['item.ranch.cloth.white','item.ranch.cloth.lightbrown','item.ranch.cloth.brown','item.ranch.cloth.grey','item.ranch.cloth.black']);
const mat = (ids,label,qty)=>Object.freeze({ids:Object.freeze([].concat(ids)),label,qty});
export const WARDROBE_SEW_RECIPES = Object.freeze({
  'rain-cape':Object.freeze({mats:Object.freeze([mat(CLOTH_ANY,'양모 옷감(아무 색)',2),mat('loot.Z02.1','물먹은 삼실',2)]),minutes:12*60,coins:120,source:'11~20층 물레방앗골'}),
  'felt-vest':Object.freeze({mats:Object.freeze([mat('item.ranch.rabbit-felt','토끼털 펠트',2),mat('item.ranch.horsehair-cord','말총 끈',2)]),minutes:12*60,coins:150,source:'목장 토끼 · 말'}),
  'fur-parka':Object.freeze({mats:Object.freeze([mat('item.ranch.wool-blanket','무늬 양모 담요',1),mat('item.ranch.duck-down','오리털 솜',2)]),minutes:36*60,coins:280,source:'목장 양 · 오리'}),
  'shade-robe':Object.freeze({mats:Object.freeze([mat('item.ranch.rabbit-shawl','토끼털 숄',1),mat('item.ranch.horsehair-cord','말총 끈',2)]),minutes:24*60,coins:240,source:'목장 토끼 · 말'}),
  'wax-robe':Object.freeze({mats:Object.freeze([mat(CLOTH_ANY,'양모 옷감(아무 색)',2),mat('item.town.beeswax','밀랍 덩어리',3)]),minutes:24*60,coins:260,source:'목장 양 · 양봉'}),
  'herb-coat':Object.freeze({mats:Object.freeze([mat('item.ranch.cloth.white','하얀 양모 옷감',2),mat(['item.yard.crop.z01','item.yard.ripe.z01'],'안개 약초',3)]),minutes:24*60,coins:180,source:'목장 양 · 텃밭'}),
  'sulfur-suit':Object.freeze({mats:Object.freeze([mat('item.ranch.duck-down','오리털 솜',2),mat('loot.Z04.2','균사 가죽',2)]),minutes:24*60,coins:220,source:'31~40층 등불버섯 굴'}),
  'lead-coat':Object.freeze({mats:Object.freeze([mat('item.ranch.cloth.black','검은 양모 옷감',2),mat('loot.Z05.1','재먹은 철편',2)]),minutes:48*60,coins:300,source:'41~50층 잿눈 대장간'}),
  'shadow-silk':Object.freeze({mats:Object.freeze([mat('item.ranch.shadow-silk','그림자 비단 망토감',1),mat('item.ranch.cloth.black','검은 양모 옷감',1)]),minutes:48*60,coins:400,source:'140층 그림자 말'}),
  'sumbi-diver':Object.freeze({mats:Object.freeze([mat('item.ranch.cloth.white','하얀 양모 옷감',2),mat('item.town.trade-driedkelp','숨비 말린 해초',3)]),minutes:18*60,coins:200,source:'숨비곶',pattern:120}),
  'scalemere-dopo':Object.freeze({mats:Object.freeze([mat('item.town.trade-pineink','비늘못 송연먹',2),mat('item.ranch.horsehair-cord','말총 끈',2),mat(CLOTH_ANY,'양모 옷감(아무 색)',2)]),minutes:36*60,coins:320,source:'비늘못',pattern:160}),
  'windmane-rider':Object.freeze({mats:Object.freeze([mat('item.town.trade-manecord','갈기 매듭 끈',2),mat('item.ranch.rabbit-felt','토끼털 펠트',2),mat(CLOTH_ANY,'양모 옷감(아무 색)',1)]),minutes:24*60,coins:240,source:'바람말',pattern:140}),
  'grimont-tabard':Object.freeze({mats:Object.freeze([mat('item.town.trade-cresttapestry','고성 문장 태피스트리 조각',1),mat(CLOTH_ANY,'양모 옷감(아무 색)',2),mat('item.ranch.duck-down','오리털 솜',1)]),minutes:36*60,coins:300,source:'그리몽',pattern:180}),
  'roccava-bath':Object.freeze({mats:Object.freeze([mat('item.town.trade-pumiceset','화산 부석 목욕 세트',1),mat('item.ranch.cloth.white','하얀 양모 옷감',2)]),minutes:18*60,coins:220,source:'로카바',pattern:140}),
  'batik-sarong':Object.freeze({mats:Object.freeze([mat('item.town.trade-batikcloth','쪽빛 바틱 납염 손수건',2),mat('item.town.trade-rawrubber','천연 탄성 고무 덩이',1)]),minutes:18*60,coins:200,source:'반다르카야',pattern:120}),
  'belgora-lamplighter':Object.freeze({mats:Object.freeze([mat('item.town.trade-glowink','자체 발광 마도 잉크병',1),mat('item.ranch.cloth.grey','회색 양모 옷감',2),mat('item.town.trade-rivet','노을쇠 단조 리벳 묶음',1)]),minutes:36*60,coins:320,source:'벨고라',pattern:180}),
});
export const WARDROBE_PATTERN_STANDING = 1;   // 그 마을 단골 표식 「얼굴을 앎」부터 도안을 판다
export const WARDROBE_LAB_OUTFIT_DONE = 5;   // 청록 연금 덧옷: 연구 과제 5건
export const WARDROBE_STEAM_PRESS = 'wardrobe-steam-press';

// 입고 있으면(상의 기준) 그 지역의 기후를 막는 옷. 10벌을 모으면 입지 않아도 모은 옷이 모두 막는다.
export const WARDROBE_CLIMATE_PLACES = Object.freeze({
  'fur-parka':Object.freeze(['snowcrest','havvik','bokholm','lysdal','turna']),
  'shade-robe':Object.freeze(['tarkan','nazir']),
  'wax-robe':Object.freeze(['rumanga','prasat-mula']),
  'herb-coat':Object.freeze(['feverbloom']),
  'sulfur-suit':Object.freeze(['solfara']),
  'lead-coat':Object.freeze(['kaliska','belgora','yarna']),
});

// 도감 마일스톤.
export const WARDROBE_MILESTONES = Object.freeze([
  Object.freeze({at:4,label:'마네킹 연결 차림',text:'마네킹으로 갈아입을 때 연결해 둔 차림도 함께 입는다.'}),
  Object.freeze({at:7,label:'원정 옷매무새',text:'하루 한 번, 탑에서 처음 쌓이는 환경 피로를 1 덜어 준다(다른 경감과 합쳐 층당 2까지).'}),
  Object.freeze({at:10,label:'모든 기후 방호',text:'입은 옷과 상관없이 모은 기후복의 방호가 늘 적용된다.'}),
  Object.freeze({at:13,label:'만 갈래 옷자락',text:'칭호 「만 갈래 옷자락」을 달 수 있다.'}),
  Object.freeze({at:20,label:'금빛 전신 거울',text:'도감 완성. 의상실 거울이 금빛 전신 거울로 바뀐다.'}),
]);
export const WARDROBE_TITLE_AT = 13;

// ---------------------------------------------------------------- 고정 인물 옷 갈아입히기
// 신뢰가 80 이상이면 관계(동행 · 동거 · 연인 여부)와 상관없이 고정 인물에게 도감 옷을 입힐 수 있다.
// 인물 시트를 머리 · 뒷머리 · 몸으로 나눈 분리본(assets/yard/wardrobe/heads/)의 머리와 뒷머리를 쓴다. backhair = 뒷머리 시트가 있는 인물.
// 옷의 효과(기후 방호 등)는 등반자에게만 붙는다. 인물에게 입힌 옷은 겉모습만 바꾼다.
export const WARDROBE_NPC_TRUST = 80;
// 본뜬 옷: 신뢰가 이만큼이면 그 사람의 옷을 본떠 한 벌 더 지어 내가 입을 수 있다(분리본의 몸 시트 assets/yard/wardrobe/bodies/).
export const WARDROBE_COPY_TRUST = 60;
export const WARDROBE_NPC_HEADS = Object.freeze({
  '차무연':Object.freeze({id:'npc-01',backhair:false}),
  '사현서':Object.freeze({id:'npc-02',backhair:false}),
  '사현우':Object.freeze({id:'npc-03',backhair:false}),
  '원새벽':Object.freeze({id:'npc-04',backhair:false}),
  '사공묵':Object.freeze({id:'npc-05',backhair:false}),
  '백해든':Object.freeze({id:'npc-06',backhair:false}),
  '위재이':Object.freeze({id:'npc-07',backhair:true}),
  '편도아':Object.freeze({id:'npc-08',backhair:true}),
  '단우주':Object.freeze({id:'npc-09',backhair:true}),
  '하늘':Object.freeze({id:'npc-10',backhair:true}),
  '남라온':Object.freeze({id:'npc-11',backhair:true}),
  '채이레':Object.freeze({id:'npc-12',backhair:true}),
  '도의현':Object.freeze({id:'npc-13',backhair:true}),
  '위새봄':Object.freeze({id:'npc-14',backhair:true}),
  '해원결':Object.freeze({id:'npc-15',backhair:true}),
  '천태율':Object.freeze({id:'npc-16',backhair:true}),
  '권파도':Object.freeze({id:'npc-17',backhair:true}),
  '연혜성':Object.freeze({id:'npc-18',backhair:false}),
  '주연호':Object.freeze({id:'npc-19',backhair:false}),
  '태사랑':Object.freeze({id:'npc-20',backhair:true}),
  '명이한':Object.freeze({id:'npc-21',backhair:false}),
  '탁나비':Object.freeze({id:'npc-22',backhair:true}),
  '남궁헌':Object.freeze({id:'npc-23',backhair:false}),
  '강서하':Object.freeze({id:'npc-24',backhair:true}),
  '모세':Object.freeze({id:'npc-25',backhair:true}),
  '미리암':Object.freeze({id:'npc-26',backhair:true}),
  '카인':Object.freeze({id:'npc-27',backhair:false}),
});
export const wardrobeNpcLayerUrl = (name,kind)=>{
  const entry=Object.hasOwn(WARDROBE_NPC_HEADS,name) ? WARDROBE_NPC_HEADS[name] : null;
  if (!entry) return '';
  if (kind==='body') return `${WARDROBE_ART}bodies/${entry.id}.body.png`;   // 그 사람의 옷(머리 없는 몸 · 옷 한 장)
  if ((kind!=='head' && kind!=='backhair') || (kind==='backhair' && !entry.backhair)) return '';
  return `${WARDROBE_ART}heads/${entry.id}.${kind}.png`;
};
