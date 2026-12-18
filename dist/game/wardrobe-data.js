// 안채 「의상실」 옷 도감 13벌 (기획: WARDROBE-PLAN.md · WARDROBE-ASSETS-1218.md).
// 옷은 모자 · 상의 · 하의 부위 시트(192×720, dir5)로 나뉘어 있고, 물드는 천은 부위마다 색 부호로 칠해져 있다.
//   모자 = 청록, 상의 = 파랑, 하의 = 초록. 밝기 네 단계(밝음 · 기본 · 그늘 · 깊은 그늘)만 쓰고, 색조 · 채도는 고른 색으로 덮어쓴다.
// color: 부위마다의 기본색(「원래 색으로」가 이 값으로 되돌린다). 고른 색은 「기본」 단계에 그대로 칠해진다.
// hidesBackhair: 이 옷의 모자를 쓰면 뒷머리를 그리지 않는다(뒤통수와 목을 덮는 모자).
// unlock: 'basic'은 처음부터 입을 수 있다. 나머지는 재봉 · 연구 단계가 들어올 때까지 거울에서 미리보기만 한다.

export const WARDROBE_ART = './assets/yard/wardrobe/';
export const WARDROBE_PARTS = Object.freeze(['hat','top','bottom']);
export const WARDROBE_PART_LABEL = Object.freeze({hat:'모자',top:'상의',bottom:'하의'});

const outfit = (id,name,unlock,color,extra={})=>Object.freeze({id,name,unlock,color:Object.freeze(color),hasHat:Boolean(color.hat),hidesBackhair:false,...extra});

export const WARDROBE_OUTFITS = Object.freeze([
  outfit('climber','문턱도시 등반복','basic',{top:'#f2bd6d',bottom:'#9e7857'},{note:'길드 초입 등반자에게 지급되는 튼튼한 표준 활동복.'}),
  outfit('house','안채 마실복','basic',{top:'#f7e9cb',bottom:'#b8a38f'},{note:'안채와 뒤뜰을 거닐 때 가장 편한 넉넉한 차림.'}),
  outfit('yardwork','뒤뜰 일옷','basic',{top:'#e6d2ac',bottom:'#344973'},{note:'소매를 걷은 셔츠에 멜빵, 작업 바지와 장화.'}),
  outfit('rain-cape','물길 방수 덧옷','sewing',{top:'#459299',bottom:'#66594d'},{note:'물길에서 젖음을 덜어 주는 두건 달린 덧옷.',climate:'수변 젖음 피로 첫 1회 완화'}),
  outfit('felt-vest','펠트 채집 조끼','sewing',{top:'#cca83d',bottom:'#735f4b'},{note:'허리 주머니가 달린 펠트 조끼.',climate:'채집 · 탐색 판정 +1 (하루 1회)'}),
  outfit('alchemy-smock','청록 연금 덧옷','lab',{top:'#2e7373',bottom:'#595047'},{note:'옆으로 여미는 방염 덧옷과 긴 장갑.'}),
  outfit('fur-parka','흰등성이 털외투','sewing',{hat:'#8c674d',top:'#e6e1d8',bottom:'#736456'},{note:'털 깃을 단 두툼한 외투와 귀덮개 털모자.',climate:'눈마루 · 스발렌 한기 방호',hidesBackhair:true}),
  outfit('shade-robe','소금벌 차양 유목복','sewing',{hat:'#d9c398',top:'#ccb68f',bottom:'#998a7a'},{note:'눈부심을 가리는 두건과 긴 유목복.',climate:'타르칸 · 나지르 소금 눈부심 방호',hidesBackhair:true}),
  outfit('wax-robe','우기 밀랍 장삼','sewing',{hat:'#b29e74',top:'#386647',bottom:'#594e43'},{note:'밀랍을 먹인 장삼과 넓은 삿갓.',climate:'루망가 · 프라삿 물라 정글 방호'}),
  outfit('herb-coat','약초 방역 외투','sewing',{hat:'#acbf99',top:'#7b8c62',bottom:'#66594d'},{note:'높은 깃의 외투와 약초 여과 마스크.',climate:'열꽃성 열기 방호'}),
  outfit('sulfur-suit','유황 차단 작업복','sewing',{top:'#8c4f3f',bottom:'#59473e'},{note:'두꺼운 작업복과 앞자락, 장갑.',climate:'솔파라 유황 연기 방호'}),
  outfit('lead-coat','납실 누빔 차폐 코트','sewing',{top:'#45464c',bottom:'#393c40'},{note:'사선으로 누빈 차폐 코트.',climate:'네브라 마력 과포화 방호'}),
  outfit('shadow-silk','그림자 비단 예복','sewing',{top:'#5d3f73',bottom:'#373340'},{note:'그림자 비단으로 지은 예복.'}),
]);

export const wardrobeOutfitById = new Map(WARDROBE_OUTFITS.map(item=>[item.id,item]));
export const WARDROBE_DEFAULT = Object.freeze({hat:null,top:'house',bottom:'house'});

export function wardrobeLayerUrl(outfitId,part) {
  const item=wardrobeOutfitById.get(outfitId);
  if (!item || (part==='hat' && !item.hasHat)) return null;
  return `${WARDROBE_ART}outfits/${item.id}.${part}.png`;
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
// 도감 마일스톤(4 · 7 · 10 · 13벌). 4벌이면 마네킹의 「연결 차림 함께 입기」가 열린다.
export const WARDROBE_LINK_LOOK_AT = 4;
