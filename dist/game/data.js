import {TOWER_FLOORS} from './tower-db-data.js';

export const PRESETS = [
  {
    id: 'baek-youngwon', name: '백영원', ability: '각성 여부 미정', bio: '우성 오메가',
    description: '회갈색 울프컷과 연하늘색 눈. 상대의 말을 다 듣고 나서 다정한 존댓말로 답한다.',
    descriptionFields: [['appearance'], ['personality','speech']],
  },
  {
    id: 'yeon-woojin', name: '연우진', ability: '비각성', bio: '오메가 · 강도 9',
    description: '순백색 코트를 여미고 일정을 꼼꼼하게 관리한다. 지친 날에는 캐모마일 차를 찾는다.',
    descriptionFields: [['appearance','personality'], ['personality']],
  },
  {
    id: 'baek-eunjae', name: '백은재', ability: 'S급 생체간섭계 · 진정', bio: '알파',
    description: '백금색 생머리와 옅은 금빛 눈. 스스로를 돌보지 않는 사람에게 먼저 다가간다.',
    descriptionFields: [['appearance'], ['personality']],
  },
];

// All 43 tower/entrance/camp/zone/boss header keys under ./assets/headers/
// (plus the 7 root city/practice assets under ./assets/ = 50 wide 3:1 banners total).
export const READY_TOWER_HEADERS = new Set([
  'tower0',
  'forest-entrance',
  'tower99',
  'zone-z01', 'zone-z02', 'zone-z03', 'zone-z04', 'zone-z05',
  'zone-z06', 'zone-z07', 'zone-z08', 'zone-z09', 'zone-z10',
  'zone-z11', 'zone-z12', 'zone-z13', 'zone-z14', 'zone-z15',
  'zone-z16', 'zone-z17', 'zone-z18', 'zone-z19', 'zone-z20',
  'boss-z01', 'boss-z02', 'boss-z03', 'boss-z04', 'boss-z05',
  'boss-z06', 'boss-z07', 'boss-z08', 'boss-z09', 'boss-z10',
  'boss-z11', 'boss-z12', 'boss-z13', 'boss-z14', 'boss-z15',
  'boss-z16', 'boss-z17', 'boss-z18', 'boss-z19', 'boss-z20',
]);

// 장소 그림은 두 세대가 함께 쓰인다. 자르지 않고 원본 비율 그대로 두며, 화면은 object-fit으로 칸에 맞춘다.
// - 띠 그림 1376×459 (3:1): 던전·보스 헤더(headers/zone-*, boss-*, tower99)와 통로 입구(gate)
// - 장면 그림 1536×1024 (3:2): 마을·거점 고화질판(종문성·중앙 홀·준비실·노을쇠·돛나루·물버들뜰·문턱도시·숲 던전 입구, 바깥 마을 13곳)
export const SCENE_ART_SIZE = Object.freeze({width:1536, height:1024});
export const BANNER_ART_SIZE = Object.freeze({width:1376, height:459});
const SCENE_ART_FILES = new Set([
  'bellgate','hall','prep','redforge','sailport','floodgarden','headers/tower0','headers/forest-entrance',
  'orchardfold','fourways','sunveil','charwood','sumbi','cloudanchor','scalemere','glimmercove','snowcrest',
  'glowmarsh','feverbloom','promisehold','windmane',
]);

export function placeArtSize(src) {
  const key = String(src || '').replace(/^\.\/assets\//u, '').replace(/\.webp$/u, '');
  if (!key) return null;
  return SCENE_ART_FILES.has(key) ? SCENE_ART_SIZE : BANNER_ART_SIZE;
}

export function towerFloorArt(entry) {
  if (!entry) return undefined;
  const zoneSlug = String(entry.zoneId || '').toLowerCase();
  const key = entry.floor === 0
    ? 'tower0'
    : entry.floor === 99 && READY_TOWER_HEADERS.has('tower99')
      ? 'tower99'
      : entry.isZoneBoss
        ? 'boss-' + zoneSlug
        : 'zone-' + zoneSlug;
  return READY_TOWER_HEADERS.has(key) ? './assets/headers/' + key + '.webp' : undefined;
}

export const PLACES = [
  {
    id: 'prep', name: '준비실', exits: ['hall'],
    label: 'PREPARATION ROOM', art: './assets/prep.webp',
    description: '낮은 작업대에 접힌 도면이 놓여 있다. 도면 귀퉁이에 쇳가루 묻은 지문이 남았다.',
    suggestion: '준비실의 도면을 펼쳐 본다.',
  },
  {
    id: 'hall', name: '중앙 홀', exits: ['prep', 'gate', 'bellgate'],
    label: 'CENTRAL HALL', art: './assets/hall.webp',
    description: '높은 아치 사이로 빛이 든다. 바닥의 가느다란 선 하나가 통로 입구까지 이어진다.',
    suggestion: '바닥의 선을 따라가 본다.',
  },
  {
    id: 'gate', name: '통로 입구', exits: ['hall'],
    label: 'PASSAGE ENTRANCE', art: './assets/gate.webp',
    description: '돌문 아래에서 빛이 한 줄 새어 나온다. 먼지 덮인 문지방에 반달 모양의 흠집이 나 있다.',
    suggestion: '문지방을 살펴본다.',
  },
  {
    id:'bellgate', name:'종문성', region:'탑 바깥 · 맷돌골', exits:['redforge','hall','tower0','orchardfold','promisehold','floodgarden'],
    label:'BELLGATE', art:'./assets/bellgate.webp',
    description:'종문성은 탑 바깥의 도시다. 황동장 아치를 등지면 맷돌골이다. 화덕 돌턱에는 빵을 덮는 천이 놓여 있고, 국병을 오래 내려놓은 자리만 돌빛이 옅다.',
  },
  {
    id:'redforge', name:'노을쇠', region:'하층 · 대장간 골목', exits:['bellgate','sailport','promisehold'],
    label:'REDFORGE', art:'./assets/redforge.webp',
    description:'광차를 알리는 철종 소리가 골목을 따라 번진다. 열린 공방 문으로 쇠 냄새가 새고, 낮은 선반에는 수리를 기다리는 손잡이와 경첩이 놓였다.',
  },
  {
    id:'sailport', name:'돛나루', region:'중층 · 푸른 돛 잔교', exits:['redforge','floodgarden','cloudanchor'],
    label:'SAILPORT', art:'./assets/sailport.webp',
    description:'승강항 푸른 돛 아래로 따뜻한 국 냄새가 올라온다. 잔교 식당의 선반에는 목마다 다른 색 끈이 매인 병들이 모여 있다.',
  },
  {
    id:'floodgarden', name:'물버들뜰', region:'상층 · 수몰 정원', exits:['sailport','tower0','bellgate'],
    label:'FLOODGARDEN', art:'./assets/floodgarden.webp',
    description:'물 위의 집들이 버드나무 밧줄을 당기며 흔들린다. 배를 댈 말뚝 건너로 잠긴 돌담과 담장 끝의 마른 뜰이 보인다.',
  },
  {
    id:'forestEntrance', name:'녹종의 숲 던전 입구', aliases:['던전 입구','녹종의 숲 입구'],
    region:'문턱도시 · 녹종의 숲 경계', zoneId:'Z01', label:'FOREST DUNGEON ENTRANCE',
    art: READY_TOWER_HEADERS.has('forest-entrance') ? './assets/headers/forest-entrance.webp' : undefined,
    exits:['tower0','tower1'], ascentTo:'tower1',
    description:'마른 우물 광장 끝의 돌계단에 나무 문틀이 서 있다. 문틀에 매단 팻말에는 「녹종의 숲 · 1층 종열매 오솔길」이라 적혀 있다. 문 너머로 잎사귀 사이의 종열매가 흔들린다.',
  },
  ...TOWER_FLOORS.map((entry, index, route) => {
    const isHub = entry.floor === 0;
    const uncharted = entry.floor > 100;
    const name = isHub ? entry.zoneName : uncharted ? '미답 원정로' : entry.dungeonName;
    const exits = [isHub ? 'bellgate' : entry.floor === 1 ? 'forestEntrance' : 'tower'+route[index - 1].floor];
    const ascentTo = isHub ? 'forestEntrance' : route[index + 1] ? 'tower'+route[index + 1].floor : null;
    if (ascentTo) exits.push(ascentTo);
    if (isHub) exits.push('floodgarden');
    const art = towerFloorArt(entry);
    return {
      id:'tower'+entry.floor, towerFloor:entry.floor, zoneId:entry.zoneId, name:entry.floor+'층 '+name,
      aliases:[...(uncharted ? [] : [name]), entry.floor+'층', ...(isHub ? [entry.dungeonName] : [])],
      region:isHub ? '원정 거점 · '+entry.dungeonName : uncharted ? '탑 원정로 · 미답지' : '탑 원정로 · '+entry.zoneName,
      label:isHub ? 'EXPEDITION HUB' : entry.zoneId+' · '+entry.floor+'F', exits, ascentTo,
      ...(art ? {art} : {}),
      description:uncharted ? '탐사한 층의 지형과 조우는 원정 일지에 기록된다.' : entry.environment,
    };
  }),
  // 탑 바깥 먼 땅의 마을은 목록 끝에 둔다. 기존 장소와 탑 층의 순서를 바꾸지 않기 위해서다.
  {
    id:'orchardfold', name:'사과울', region:'종문성 들녘 · 과수원 마을', exits:['bellgate','fourways','windmane'],
    label:'ORCHARDFOLD',
    art:'./assets/orchardfold.webp',
    description:'낮은 돌담 너머로 사과나무가 줄지어 섰다. 밭 가장자리 허수아비들이 저마다 다른 외투를 입었고, 그중 몇 벌은 소매 끝이 탑 쪽으로 묶여 있다.',
  },
  {
    id:'fourways', name:'네갈래', region:'종문성 들녘 · 대상로 갈림목', exits:['orchardfold','sunveil','charwood','sumbi','feverbloom'],
    label:'FOURWAYS',
    art:'./assets/fourways.webp',
    description:'돌길 네 갈래가 만나는 자리에 늙은 느릅나무가 서 있다. 가지마다 색이 다른 천 조각과 끈에 묶인 편지 꾸러미가 매달려 바람에 돈다.',
  },
  {
    id:'sunveil', name:'해가림', region:'볕모래 사막 · 앉은탑 그늘', exits:['fourways','cloudanchor','glimmercove','windmane'],
    label:'SUNVEIL',
    art:'./assets/sunveil.webp',
    description:'모래 언덕 위로 계단 진 돌산이 앉아 있다. 그 그림자가 닿는 곳에만 천막이 줄지어 섰고, 해가 기울자 천막들이 한 칸씩 그림자를 따라 자리를 옮긴다.',
  },
  {
    id:'charwood', name:'숯메', region:'산군숲 · 숯가마 마을', exits:['fourways','scalemere','snowcrest'],
    label:'CHARWOOD',
    art:'./assets/charwood.webp',
    description:'숲 가장자리 비탈에 흙가마 여럿이 엎드려 연기를 뿜는다. 마을 뒤 나무마다 색 끈이 매여 있고, 그 너머 깊은 숲에서는 바람이 없는데도 잎이 한 방향으로 눕는다.',
  },
  {
    id:'sumbi', name:'숨비곶', region:'숨비 바다 · 잠긴 유적 위', exits:['fourways','scalemere','glimmercove'],
    label:'SUMBI CAPE',
    art:'./assets/sumbi.webp',
    description:'곶 끝에서 바다 쪽으로 기둥집이 줄지어 섰다. 물 아래로 푸른 돌지붕들이 비친다. 물 위로 떠오르는 사람마다 짧고 높은 휘파람을 길게 내쉰다.',
  },
  {
    id:'cloudanchor', name:'구름닻', region:'뜬섬 군도 · 닻섬', exits:['sailport','sunveil'],
    label:'CLOUD ANCHOR',
    art:'./assets/cloudanchor.webp',
    description:'발밑 판자 틈으로 아득한 구름 바다가 지나간다. 섬 가장자리마다 굵은 사슬이 아래로 늘어졌고, 지붕과 물통, 아이의 허리까지 모든 것이 가는 끈으로 무언가에 묶여 있다.',
  },
  {
    id:'scalemere', name:'비늘못', region:'청린국 · 용못 아래 고을', exits:['charwood','sumbi','glowmarsh'],
    label:'SCALEMERE',
    art:'./assets/scalemere.webp',
    description:'안개 낀 차밭 계단 위로 기와지붕들이 층층이 앉았다. 처마마다 푸른 비늘 한 장씩이 매달려 있고, 산마루 너머 큰 못에서 피어오른 구름이 고을 위에 낮게 머문다.',
  },
  {
    id:'glimmercove', name:'윤슬개', region:'잔잔만 · 작은 어촌', exits:['sumbi','sunveil'],
    label:'GLIMMER COVE',
    art:'./assets/glimmercove.webp',
    description:'모래 비탈 아래로 집 열한 채가 흩어져 있다. 선착장은 하나뿐이고 간판 단 집은 없다. 물결마다 볕이 잘게 부서져 눈이 부시다.',
  },
  {
    id:'snowcrest', name:'눈마루', region:'흰등성이 설산 · 대성당 고을', exits:['charwood','feverbloom'],
    label:'SNOWCREST',
    art:'./assets/snowcrest.webp',
    description:'눈 덮인 산마루에 흰 대성당과 종탑이 선다. 푸른 그림자 속 계단마다 새벽에 치운 눈이 양쪽으로 쌓였고, 어디선가 삽 소리만 들린다.',
  },
  {
    id:'glowmarsh', name:'반딧늪', region:'물안개 저지대 · 약초꾼 마을', exits:['scalemere','feverbloom'],
    label:'GLOWMARSH',
    art:'./assets/glowmarsh.webp',
    description:'갈대 위에 엮은 집들이 물안개 속에 떠 있다. 다리는 발밑에서 출렁이고, 어디선가 풀 달이는 쓴 냄새가 난다.',
  },
  {
    id:'feverbloom', name:'열꽃성', region:'닫힌 동쪽 대로 · 닫힌 교역 도시', exits:['fourways','snowcrest','glowmarsh'],
    label:'FEVERBLOOM',
    art:'./assets/feverbloom.webp',
    description:'붉은 꽃덩굴이 높은 성벽을 뒤덮었다. 굳게 닫힌 성문 앞에 수도회의 흰 천막과 소독 연기가 오르고, 성 안쪽에서는 아무 소리도 나지 않는다.',
  },
  {
    id:'promisehold', name:'약속의 땅', aliases:['가나안','약속굴','예배당 성소'],
    region:'기단 재개발 폐구역 · 예배당 지하 성소', exits:['bellgate','redforge'],
    label:'PROMISED SANCTUARY',
    art:'./assets/promisehold.webp',
    description:'재개발로 버려진 구역 한복판, 허물다 만 예배당 지하로 내려가면 넓은 성소가 열린다. 깨진 색유리 채광창으로 잿빛 빛줄기가 부서진 제단을 비추고, 모세의 설교 아래 밀려난 이들이 모여 있다.',
  },
  {
    // 열흘마다 봄 목초지(사과울 곁)와 가을 목초지(해가림 곁)를 오간다. 지금 이어진 길은 windmane.js가 날짜로 고른다.
    id:'windmane', name:'바람말', region:'갈기 초원 · 움직이는 천막 마을', exits:['orchardfold','sunveil'],
    label:'WINDMANE',
    art:'./assets/windmane.webp',
    description:'바람에 눕는 풀밭 위로 둥근 천막 수십 채가 둥글게 섰다. 천막 사이로 말들이 풀을 뜯고, 해가 기울면 경주로에서 아이들 고함이 난다.',
  },
  // --- 먼 대륙: 스발렌 (Svalen · 북서 극지 빙해) ---
  {
    id:'havvik', name:'하브비크', continent:'svalen', region:'스발렌 · 피오르드 쇄빙 조선항', exits:['bokholm','lysdal'],
    label:'HAVVIK', art:'./assets/svalen.webp',
    description:'가파른 빙벽 사이 협만으로 참나무 톱밥과 송진 냄새가 퍼진다. 얼음을 가를 두꺼운 뱃머리를 다듬는 망치 소리가 부두 끝까지 울린다.',
  },
  {
    id:'bokholm', name:'보크홀름', continent:'svalen', region:'스발렌 · 대도서관 마을', exits:['havvik'],
    label:'BOKHOLM', art:'./assets/svalen.webp',
    description:'바람이 잦아드는 피오르드 안쪽 작은 섬에 목조 집 수십 채가 모여 앉았다. 마을 한가운데 빙벽을 등진 거대한 대도서관 창마다 호박빛 등불이 눈밭 위로 번진다.',
  },
  {
    id:'lysdal', name:'뤼스달', continent:'svalen', region:'스발렌 · 극야 등불 협곡', exits:['havvik','turna'],
    label:'LYSDAL', art:'./assets/svalen.webp',
    description:'양쪽 얼음 절벽을 따라 계단식 나무집들이 매달려 있고, 골목마다 고래기름 등불이 줄지어 걸렸다. 밤하늘에 초록빛 오로라가 흔들리면 광장 화덕 주위로 사람들이 모여든다.',
  },
  {
    id:'turna', name:'투르나', continent:'svalen', region:'스발렌 · 최북단 빙로 썰매 기지', exits:['lysdal'],
    label:'TURNA', art:'./assets/svalen.webp',
    description:'이끼 덮인 툰드라 끝으로 얼어붙은 바다가 평원처럼 이어진다. 털북숭이 썰매개와 순록들이 방울을 울리며 우편 자루를 싣고 출발을 기다린다.',
  },
  // --- 먼 대륙: 발테라 (Valtera · 서쪽 구대륙 · 옛 왕실 · 학자의 도시) ---
  {
    id:'blancfort', name:'블랑포르', continent:'valtera', region:'발테라 · 석회암 절벽 자유항', exits:['corval','montpetra'],
    label:'BLANCFORT', art:'./assets/valtera.webp',
    description:'눈부신 하얀 석회암 절벽 위로 등대와 세관, 각국 상관이 층층이 들어섰다. 부두 계단마다 갓 찍어 낸 잉크 냄새 나는 신문을 외치는 아이들이 뛰어다닌다.',
  },
  {
    id:'corval', name:'코르발', continent:'valtera', region:'발테라 · 석조 수로교의 옛 왕도', exits:['blancfort','montpetra','oliveira','grimont'],
    label:'CORVAL', art:'./assets/valtera.webp',
    description:'거대한 고대 석조 수로교가 도시 한가운데를 가로지르며 아치마다 맑은 물소리를 흘린다. 붉은 지붕의 귀족 저택과 시청 광장 시계탑이 나란히 서 있다.',
  },
  {
    id:'montpetra', name:'몬트페트라', continent:'valtera', region:'발테라 · 학자의 도시 (석림 대학 자치령)', exits:['blancfort','corval'],
    label:'MONTPETRA', art:'./assets/valtera.webp',
    description:'뾰족하게 솟은 하얀 석회암 석림 봉우리마다 좁은 돌다리와 첨탑 학당이 얽혀 있다. 다리 난간에 기대어 노트를 펼친 유학생들과 활자판을 옮기는 인쇄공들이 골목을 채운다.',
  },
  {
    id:'oliveira', name:'올리베라', continent:'valtera', region:'발테라 · 풍차와 올리브·포도 구릉', exits:['corval'],
    label:'OLIVEIRA', art:'./assets/valtera.webp',
    description:'완만한 초록 언덕마다 하얀 풍차 날개가 느리게 돌고, 계단식 돌담 사이로 은빛 올리브 잎과 포도덩굴이 끝없이 펼쳐진다.',
  },
  {
    id:'grimont', name:'그리몽', continent:'valtera', region:'발테라 · 안개 낀 옛 국경 성채', exits:['corval'],
    label:'GRIMONT', art:'./assets/valtera.webp',
    description:'짙은 아침 안개 너머로 이끼 낀 회색 석조 고성이 언덕을 지킨다. 오래전 성벽을 지키던 막사는 이제 골동품 가게와 퇴역 기사들의 조용한 공방으로 쓰인다.',
  },
  // --- 먼 대륙: 아르데나 (Ardena · 남서 화산 · 지열 · 유리 공예) ---
  {
    id:'vetria', name:'베트리아', continent:'ardena', region:'아르데나 · 검은 모래 유리 공예항', exits:['roccava'],
    label:'VETRIA', art:'./assets/ardena.webp',
    description:'검은 현무암 자갈 해변 뒤로 유리 가마 굴뚝 수십 개가 붉은 빛을 토한다. 부두 가게 창마다 바닷빛을 머금은 맑은 렌즈와 색유리 공예품이 햇볕에 반짝인다.',
  },
  {
    id:'roccava', name:'로카바', continent:'ardena', region:'아르데나 · 분화구 온천 수도', exits:['vetria','vallenera','solfara'],
    label:'ROCCAVA', art:'./assets/ardena.webp',
    description:'거대한 사화산 분화구 호수에서 하얀 김이 피어오르고, 분화구 내벽을 따라 붉은 기와집들이 원형 극장처럼 층층이 둘러앉았다.',
  },
  {
    id:'vallenera', name:'발레네라', continent:'ardena', region:'아르데나 · 지열 유리 온실 협곡', exits:['roccava'],
    label:'VALLENERA', art:'./assets/ardena.webp',
    description:'검은 현무암 협곡 바닥을 따라 하얗게 반짝이는 거대한 유리 지붕 온실들이 줄지어 들어섰다. 땅속 증기 파이프가 온실마다 이어져 사계절 열대 꽃과 향초가 만발한다.',
  },
  {
    id:'solfara', name:'솔파라', continent:'ardena', region:'아르데나 · 유황 가마와 화산 진흙 고원', exits:['roccava'],
    label:'SOLFARA', art:'./assets/ardena.webp',
    description:'북서쪽 활화산 봉우리 아래로 노란 유황 결정과 하얀 김이 솟는다. 고원 곳곳에 둥근 도기 가마가 엎드려 있고, 장인들은 젖은 천을 두른 채 색유약을 갠다.',
  },
  // --- 먼 대륙: 미르자르 (Mirzar · 남쪽 소금 평원 · 붉은 대협곡) ---
  {
    id:'tarkan', name:'타르칸', continent:'mirzar', region:'미르자르 · 소금 돛수레 항구', exits:['nazir','kasbar'],
    label:'TARKAN', art:'./assets/mirzar.webp',
    description:'북쪽 얕은 소금 해협에서 내린 짐들이 삼각 돛을 단 육상 수레에 실린다. 출항 나팔이 울리면 돛수레들이 하얀 소금 평원 위로 모래바람을 가르고 미끄러져 나간다.',
  },
  {
    id:'nazir', name:'나지르', continent:'mirzar', region:'미르자르 · 거울호수 천문 측량지', exits:['tarkan','durman'],
    label:'NAZIR', art:'./assets/mirzar.webp',
    description:'하얀 소금 평원 한가운데 얕은 호수가 하늘과 구름을 한 치의 어긋남도 없이 비춘다. 호숫가 둑을 따라 황동 천문 원반을 든 측량사들이 발목까지 물에 잠긴 채 서 있다.',
  },
  {
    id:'kasbar', name:'카스바르', continent:'mirzar', region:'미르자르 · 붉은 협곡 절벽 시장', exits:['tarkan','durman'],
    label:'KASBAR', art:'./assets/mirzar.webp',
    description:'깎아지른 붉은 사암 대협곡 양쪽 절벽을 파고들어 층층이 가게를 세웠고, 공중에는 수십 개의 나무 현수교와 도르래 바구니가 오간다.',
  },
  {
    id:'durman', name:'두르만', continent:'mirzar', region:'미르자르 · 암염 금고·계약 공증 도시', exits:['nazir','kasbar'],
    label:'DURMAN', art:'./assets/mirzar.webp',
    description:'남쪽 건조 분지 지하로 거대한 암염 동굴이 뚫려 있다. 서늘하고 바싹 마른 분홍빛 소금 기둥 방마다 수십 년 된 상단 계약서와 말린 식량이 썩지 않은 채 보관되어 있다.',
  },
  // --- 먼 대륙: 사라와 (Sarawa · 동남 원시 정글 · 열대 대하) ---
  {
    id:'bandar-kaya', name:'반다르 카야', continent:'sarawa', region:'사라와 · 맹그로브 정글 하구항', exits:['tamarang','rumanga'],
    label:'BANDAR KAYA', art:'./assets/sarawa.webp',
    description:'거대한 강줄기가 수십 갈래로 갈라져 맹그로브 뿌리 숲 사이로 바다와 만난다. 물 위 기둥집 항구마다 열대 야자당과 쪽빛 염료, 젖은 정글 꽃내음이 뒤섞인다.',
  },
  {
    // 우기(6~9월)에는 상류(루망가·프라사트 물라), 건기(10~5월)에는 하류(반다르 카야·루망가)에 정박한다.
    id:'tamarang', name:'타마랑', continent:'sarawa', region:'사라와 · 계절 이동 뗏목 시장', exits:['bandar-kaya','rumanga','prasat-mula'],
    label:'TAMARANG', art:'./assets/sarawa.webp',
    description:'대나무와 통나무를 엮은 수백 척의 뗏목이 하나의 도시처럼 이어져 강 위에 떠 있다. 뗏목 사이로 작은 조각배들이 과일과 국수, 약초를 싣고 골목처럼 누빈다.',
  },
  {
    id:'rumanga', name:'루망가', continent:'sarawa', region:'사라와 · 심층 정글 거목 현수교 마을', exits:['bandar-kaya','tamarang','prasat-mula'],
    label:'RUMANGA', art:'./assets/sarawa.webp',
    description:'햇빛이 거의 닿지 않는 습윤한 정글 바닥 위로 수십 미터 높이의 거목들이 솟아 있다. 나무 허리와 가지마다 오두막이 매달려 있고, 덩굴과 대나무 현수교가 공중 마을을 잇는다.',
  },
  {
    id:'prasat-mula', name:'프라사트 물라', continent:'sarawa', region:'사라와 · 밀림 뿌리 신전 폭포 유적', exits:['tamarang','rumanga'],
    label:'PRASAT MULA', art:'./assets/sarawa.webp',
    description:'하얀 물보라를 뿜는 거대한 정글 폭포 옆에 아득한 옛 석조 피라미드 신전이 서 있다. 신전 꼭대기에서 자라난 거목의 뿌리가 계단과 회랑 전체를 혈관처럼 감싸 안고 있다.',
  },
  // --- 먼 대륙: 네브라 (Nevra · 동북 마법 · 지맥 운하 · 마도 공학) ---
  {
    id:'kaliska', name:'칼리스카', continent:'nevra', region:'네브라 · 수정 등대 부유 항구', exits:['belgora'],
    label:'KALISKA', art:'./assets/nevra.webp',
    description:'연보랏빛 안개 낀 바다 위로 거대한 수정 등대가 빛나고, 원형 마력 고리 위에는 바닷물에 닿지 않은 채 살짝 떠 있는 선박들이 정박해 있다.',
  },
  {
    id:'belgora', name:'벨고라', continent:'nevra', region:'네브라 · 구리 돔과 지맥 운하 수도', exits:['kaliska','yarna','sorvin'],
    label:'BELGORA', art:'./assets/nevra.webp',
    description:'푸른 녹이 은은하게 슨 구리 돔 지붕들 사이로 청록빛을 띠고 빛나는 액체 마력 운하가 사방으로 흐른다. 저녁이면 작은 태엽·마도 인형들이 가로등에 불을 켜고 편지를 배달한다.',
  },
  {
    id:'yarna', name:'야르나', continent:'nevra', region:'네브라 · 유리나무 변이 마력림', exits:['belgora'],
    label:'YARNA', art:'./assets/nevra.webp',
    description:'지맥이 지표에 고여 숲 전체가 반투명한 수정과 유리 질감으로 변했다. 나무 사이로 맑은 물방울이 공중에 둥둥 떠다니고, 밤이면 빛나는 포자가 흩어져 어제 걸었던 오솔길을 지워 버린다.',
  },
  {
    id:'sorvin', name:'소르빈', continent:'nevra', region:'네브라 · 마력 피뢰탑과 무마력 고원', exits:['belgora'],
    label:'SORVIN', art:'./assets/nevra.webp',
    description:'북동쪽 메마른 고원 위로 뾰족한 황금·황동 피뢰탑들이 숲처럼 솟아 하늘과 땅의 과잉 마력을 빨아들인다. 피뢰탑 그늘 아래 마을에는 마법이 전혀 통하지 않는 고요한 공기가 흐른다.',
  },
];

export { COMPANION } from './companion.js';

export const PRACTICE = {
  id: 'threshold',
  title: '문지방의 표식',
  objective: '통로 입구로 이동해 문지방의 표식을 조사한다.',
  rewardId: 'item.potion.01',
  rewardName: '물약 01',
  die: 6,
  difficulty: 4,
  preparationBonus: 1,
  retryBonus: 3,
};

export const placeById = Object.fromEntries(PLACES.map(place => [place.id, place]));
