import {formatMoney} from './currency.js';
import {changePlayResource,playResource} from './play-resources.js';
import {manaSlots,usesManaSlots} from './mana-slots.js';
import {healAllCompanions,injuredCompanions} from './party-health.js';
import {adventureDay,restPlan,WAKE_HOURS} from './world-clock.js';
import {applyInnDiscount,partyAffinityPerks} from './affinity-perks.js';
import {applyHomeRestBonuses,homeCitySpec,homeDwellingInn,isAtHomeCity} from './home-city.js';
import {affiliationInnModifier,canaanCoreCityDetourMinutes} from './affiliations.js';
import {activeCat,BOND_MAX,catBond} from './cats.js';
import {restoreVoyageState} from './voyage-routes.js';

export const TOWN_INNS = Object.freeze({
  bellgate: Object.freeze({
    id: 'inn.bellgate',
    place: 'bellgate',
    name: '맷돌골 화덕 여관',
    price: 4,
    flavor: '빵 굽는 화덕의 온기가 벽 너머까지 스미는 소박한 객실. 아침이면 갓 구운 보리빵 냄새가 복도를 채운다.',
    prose: '맷돌골 화덕 여관에 숙박비를 치르고 방을 얻었다. 화덕 온기가 남아 있는 침구에서 깊은 잠을 잔 뒤, 다음 날 {wake}에 개운하게 눈을 떴다.',
  }),
  redforge: Object.freeze({
    id: 'inn.redforge',
    place: 'redforge',
    name: '철종 소리 숙소',
    price: 5,
    flavor: '대장간 골목 끝의 단정한 돌집 여관. 숯불 화로와 따뜻한 탕약이 지친 등반자의 뼈마디를 풀어 준다.',
    prose: '철종 소리 숙소에 동화를 내고 여장을 풀었다. 따뜻한 물로 쇳가루를 씻어 내고 푹 쉰 뒤, 다음 날 {wake}에 새벽 종소리와 함께 일어났다.',
  }),
  sailport: Object.freeze({
    id: 'inn.sailport',
    place: 'sailport',
    name: '푸른 돛 선원 여관',
    price: 6,
    flavor: '잔교 위 물소리가 잔잔하게 들리는 항구 숙소. 말린 돛천 커튼과 따뜻한 국 한 그릇이 딸려 나온다.',
    prose: '푸른 돛 선원 여관에 묵으며 바닷바람에 젖은 옷을 말렸다. 잔교의 물결 소리를 베고 잠든 뒤, 다음 날 {wake}에 상쾌하게 기상했다.',
  }),
  floodgarden: Object.freeze({
    id: 'inn.floodgarden',
    place: 'floodgarden',
    name: '물버들 수상 객잔',
    price: 7,
    flavor: '버드나무 줄에 매인 조용한 수상 객실. 은은한 연꽃 차 향기와 맑은 물안개가 피로를 씻어 낸다.',
    prose: '물버들 수상 객잔에서 숙박을 청했다. 잔잔히 흔들리는 물 위의 침상에서 깊게 쉰 뒤, 다음 날 {wake}에 맑은 정신으로 눈을 떴다.',
  }),
  orchardfold: Object.freeze({
    id: 'inn.orchardfold',
    place: 'orchardfold',
    name: '압착기 헛간 다락방',
    price: 3,
    flavor: '사과 상자를 쌓아 올린 헛간 위층. 밤새 단 냄새가 올라오고, 새벽에는 벌통을 옮기는 소리가 들린다.',
    prose: '압착기 헛간 다락방에 동화를 내고 짚 침상을 얻었다. 사과 냄새가 밴 이불을 덮고 푹 잔 뒤, 다음 날 {wake}에 벌통 옮기는 소리를 들으며 일어났다.',
  }),
  fourways: Object.freeze({
    id: 'inn.fourways',
    place: 'fourways',
    name: '느릅나무 역참',
    price: 4,
    flavor: '마구간 위에 붙은 긴 객실. 침상마다 머리맡에 행선지 팻말을 거는 못이 있고, 밤새 짐승들이 여물 씹는 소리가 올라온다.',
    prose: '느릅나무 역참에 동화를 내고 침상 머리맡에 행선지 팻말을 걸었다. 마구간의 낮은 숨소리를 들으며 잠든 뒤, 다음 날 {wake}에 첫 수레가 바퀴를 굴리는 소리에 일어났다.',
  }),
  sunveil: Object.freeze({
    id: 'inn.sunveil',
    place: 'sunveil',
    name: '물길굴 서늘방',
    price: 6,
    flavor: '땅 밑 물길 곁에 판 돌방. 한낮에도 서늘하고, 벽 너머로 물 흐르는 소리가 밤새 들린다.',
    prose: '물길굴 서늘방에 동화를 내고 돌방 하나를 얻었다. 벽 너머 물소리를 들으며 한낮의 열기를 식히고 깊이 잔 뒤, 다음 날 {wake}에 서늘한 공기 속에서 눈을 떴다.',
  }),
  charwood: Object.freeze({
    id: 'inn.charwood',
    place: 'charwood',
    name: '가마지기 행랑',
    price: 3,
    flavor: '숯가마 곁 행랑채. 가마 온기가 벽을 타고 들어와 겨울에도 이불 하나로 잔다. 옷에 숯 냄새가 밴다.',
    prose: '가마지기 행랑에 동화를 내고 가마 쪽 벽에 기대어 누웠다. 밤새 교대하는 발소리를 들으며 따뜻하게 잔 뒤, 다음 날 {wake}에 옷에 밴 숯 냄새와 함께 일어났다.',
  }),
  sumbi: Object.freeze({
    id: 'inn.sumbi',
    place: 'sumbi',
    name: '기둥집 해초 다락',
    price: 5,
    flavor: '해초 말리는 다락 한쪽을 비운 방. 마룻바닥 틈으로 물빛이 어른거리고, 밤에는 기둥에 부딪는 물소리가 들린다.',
    prose: '기둥집 해초 다락에 동화를 내고 마른 해초 냄새 속에 누웠다. 마룻바닥 틈으로 어른거리는 물빛과 기둥에 부딪는 물소리를 들으며 잠든 뒤, 다음 날 {wake}에 멀리서 들려오는 첫 숨비소리에 일어났다.',
  }),
  cloudanchor: Object.freeze({
    id: 'inn.cloudanchor',
    place: 'cloudanchor',
    name: '바람막이 둥지',
    price: 7,
    flavor: '돌담에 기대 지은 둥근 방. 침상에 허리끈 고리가 달려 있고, 바람 부는 밤에는 방 전체가 아주 조금씩 흔들린다.',
    prose: '바람막이 둥지에 동화를 내고 침상 고리에 허리끈을 건 채 누웠다. 방이 바람결에 아주 조금씩 흔들리는 것을 느끼며 잠든 뒤, 다음 날 {wake}에 판자 틈으로 지나가는 구름 그림자에 눈을 떴다.',
  }),
  scalemere: Object.freeze({
    id: 'inn.scalemere',
    place: 'scalemere',
    name: '객관 손님채',
    price: 8,
    flavor: '객관 안뜰의 손님채. 창호지에 빗소리가 먼저 닿고, 아침마다 차 한 주전자와 그날 비 예보를 적은 쪽지가 문 앞에 놓인다.',
    prose: '객관 손님채에 동화를 내고 신을 벗은 뒤 창호지 곁에 누웠다. 처마 끝 비늘이 낮게 우는 소리를 들으며 잠든 뒤, 다음 날 {wake}에 문 앞에 놓인 차 주전자와 비 예보 쪽지를 받아 들었다.',
  }),
  glimmercove: Object.freeze({
    id: 'inn.glimmercove',
    place: 'glimmercove',
    name: '윤슬개 민박',
    price: 2,
    slowStay: true,
    flavor: '여관이 없어 그날 손이 비는 집이 손님을 재운다. 숙박비 대신 저녁 일손 하나를 보태는 손님이 많다.',
    prose: '그날 손이 빈 집에 동화를 내고 저녁 일손을 보탠 뒤 창가에 등을 하나 켰다. 파도 소리를 들으며 잠든 뒤, 다음 날 {wake}에 부엌에서 나는 생선 굽는 냄새에 일어났다.',
    hosts: Object.freeze([
      Object.freeze({name: '할머니네 민박', flavor: '마을에서 손님을 가장 오래 재워 온 집. 이틀째 아침상에는 반찬이 하나 더 오른다.',
        prose: '할머니네 작은 방에 동화를 내고 그물 한 폭을 같이 기운 뒤 창가에 등을 켰다. 할머니가 기름을 한 번 더 채우는 소리를 들으며 잠든 뒤, 다음 날 {wake}에 따뜻한 생선죽 냄새에 일어났다.'}),
      Object.freeze({name: '목수네 다락', flavor: '배 고치는 목수의 집 다락. 대팻밥 냄새가 나고, 창 너머로 뭍에 올린 배가 보인다.',
        prose: '목수네 다락에 동화를 내고 대팻밥을 쓸어 낸 뒤 창가에 등을 켰다. 아래층에서 나무 다듬는 소리가 그치자 잠들었고, 다음 날 {wake}에 망치 소리 대신 갈매기 소리에 일어났다.'}),
      Object.freeze({name: '소금 굽는 집 별채', flavor: '해변 가마 옆 별채. 벽이 따뜻하고, 방 안까지 짭조름한 냄새가 난다.',
        prose: '소금 굽는 집 별채에 동화를 내고 가마 불 지키는 일을 잠깐 거든 뒤 창가에 등을 켰다. 따뜻한 벽에 기대 잠든 뒤, 다음 날 {wake}에 가마에 새 장작 넣는 소리에 일어났다.'}),
      Object.freeze({name: '바구니지기네 툇마루방', flavor: '잔교가 바로 보이는 방. 편지 바구니지기가 오늘 배가 오는지부터 알려 준다.',
        prose: '바구니지기네 툇마루방에 동화를 내고 편지 몇 장을 집집이 나르는 일을 거든 뒤 창가에 등을 켰다. 잔교에 부딪는 물소리를 들으며 잠든 뒤, 다음 날 {wake}에 "오늘은 배 와요" 하는 소리에 일어났다.'}),
    ]),
  }),
  snowcrest: Object.freeze({
    id: 'inn.snowcrest',
    place: 'snowcrest',
    name: '순례자 회랑',
    price: 3,
    flavor: '성당에 붙은 긴 숙소. 원장 수녀가 이름을 받고 발을 씻겨 준 뒤 방을 내준다. 헌금은 자율이지만 대개 동화 세 닢을 놓고 간다.',
    prose: '순례자 회랑에 헌금 세 닢을 놓고, 원장 수녀가 무엇을 두고 왔느냐고 묻는 말에 짧게 답했다. 발을 씻고 촛대에 초가 꽂힌 방에 누워 종소리 사이의 고요를 들으며 잠든 뒤, 다음 날 {wake}에 계단을 치우는 삽 소리에 일어났다.',
  }),
  glowmarsh: Object.freeze({
    id: 'inn.glowmarsh',
    place: 'glowmarsh',
    name: '갈대 다락',
    price: 4,
    flavor: '갈대를 엮은 집의 다락방. 바닥 틈으로 물빛이 비치고, 밤이면 창밖으로 반딧불이 지나간다.',
    prose: '갈대 다락에 동화를 내고 출렁이는 바닥에 몸을 눕혔다. 창밖으로 반딧불이 지나가는 것을 세다 잠든 뒤, 다음 날 {wake}에 물안개 속에서 갈대 베는 소리에 일어났다.',
  }),
  feverbloom: Object.freeze({
    id: 'inn.feverbloom',
    place: 'feverbloom',
    name: '회복자 마을 빈집',
    price: 1,
    flavor: '여관이 없다. 회복자 마을이 비어 있는 집 한 칸을 빌려준다. 값은 등잔 기름 한 닢이고, 대신 문 목록 하나를 확인해 달라는 부탁을 받는다.',
    prose: '회복자 마을의 빈집 한 칸에 등잔 기름값 한 닢을 놓고, 문에 붙은 목록을 한 번 소리 내어 읽은 뒤 누웠다. 성벽 너머의 고요를 들으며 잠든 뒤, 다음 날 {wake}에 밭 고랑을 파는 호미 소리에 일어났다.',
  }),
  windmane: Object.freeze({
    id: 'inn.windmane',
    place: 'windmane',
    name: '손님 천막',
    price: 5,
    flavor: '큰 천막 곁에 손님을 재우려고 따로 친 천막. 양털 깔개를 두껍게 깔았고, 잘 때 탑 쪽으로 발을 두지 않도록 베개 자리가 정해져 있다.',
    prose: '손님 천막에 동화 다섯 닢을 내고 양털 깔개에 누웠다. 베개는 탑 반대쪽에 놓여 있었다. 천막 너머 말들이 풀을 씹는 소리를 듣다 잠든 뒤, 다음 날 {wake}에 경주로 쪽 아이들 고함에 일어났다.',
  }),
  promisehold: Object.freeze({
    id: 'inn.promisehold',
    place: 'promisehold',
    name: '성소 지하 침소',
    price: 0,
    flavor: '허물다 만 예배당 지하 측면 회랑에 짚 요를 깔아 둔 침소. 가나안이 받아들인 이에게는 값을 받지 않는다. 부서진 기둥 뒤편에서 아이들이 먼저 잠든다.',
    prose: '성소 지하 침소 짚 요에 몸을 눕혔다. 값을 묻자 성소 문지기가 고개를 젓는다. 기둥 너머에서 밀려난 이들의 고른 숨소리가 들리고, 바깥 종루의 종소리가 깨진 색유리 틈을 타고 아득히 내려온다. 다음 날 {wake}, 배식소의 따뜻한 국 냄새에 눈을 떴다.',
  }),
  tower0: Object.freeze({
    id: 'inn.tower0',
    place: 'tower0',
    name: '마른 우물 등반자 합숙소',
    price: 5,
    flavor: '길드 맞은편의 원정대 전용 숙소. 상처 처치와 장비 건조대, 따뜻한 아침 죽이 기본으로 제공된다.',
    prose: '마른 우물 등반자 합숙소에 동화를 내고 침상을 배정받았다. 원정 피로를 씻고 깊이 잠든 뒤, 다음 날 {wake}에 완전히 회복된 몸으로 일어났다.',
  }),
  // --- 스발렌 (Svalen) ---
  havvik: Object.freeze({
    id: 'inn.havvik',
    place: 'havvik',
    name: '송진 조선소 합숙소',
    price: 5,
    flavor: '벽난로 옆에 젖은 털장화를 말리는 선반이 줄지어 선 조선항 숙소. 창밖으로 협만의 쇄빙선 돛대가 흔들린다.',
    prose: '송진 조선소 합숙소에 동화를 내고 장화를 말렸다. 참나무 장작 타는 냄새 속에서 깊이 잠든 뒤, 다음 날 {wake}에 조선소 망치 소리와 함께 일어났다.',
  }),
  bokholm: Object.freeze({
    id: 'inn.bokholm',
    place: 'bokholm',
    name: '제본공네 등불 민박',
    price: 4,
    bookStay: true,
    flavor: '방마다 촛불 받침과 두꺼운 담요, 독서용 나무 받침대가 놓인 조용한 책마을 민박. 새 기행 사본을 기증하면 숙박비 대신 따뜻한 스튜를 내어 준다.',
    prose: '제본공네 등불 민박의 고요한 방에 몸을 누였다. 눈밭 위로 번지는 대도서관의 호박빛 불빛을 바라보며 잠든 뒤, 다음 날 {wake}에 따뜻한 스튜 냄새와 함께 일어났다.',
  }),
  lysdal: Object.freeze({
    id: 'inn.lysdal',
    place: 'lysdal',
    name: '공동 화덕 곁 다락방',
    price: 4,
    flavor: '바닥 아래로 광장 화덕 연통이 지나가 한겨울에도 맨발로 걷는 따뜻한 협곡 숙소.',
    prose: '공동 화덕 곁 다락방에 동화를 내고 따뜻한 마룻바닥 위에 이불을 폈다. 밤새 이어지는 이야기 소리를 자장가 삼아 푹 잔 뒤, 다음 날 {wake}에 오로라 여운 속에서 눈을 떴다.',
  }),
  turna: Object.freeze({
    id: 'inn.turna',
    place: 'turna',
    name: '썰매지기 통나무 쉼터',
    price: 3,
    flavor: '썰매개들이 현관에 웅크리고 자는 최북단 통나무 숙소. 손님에게 따뜻한 순록 젖차를 내어 준다.',
    prose: '썰매지기 통나무 쉼터에 동화를 내고 순록 젖차로 언 손발을 녹였다. 두꺼운 모피 이불 속에서 푹 잔 뒤, 다음 날 {wake}에 썰매 방울 소리에 맞춰 일어났다.',
  }),
  // --- 발테라 (Valtera) ---
  blancfort: Object.freeze({
    id: 'inn.blancfort',
    place: 'blancfort',
    name: '하얀 등대 선창 여관',
    price: 6,
    flavor: '창문을 열면 하얀 석회암 절벽 아래 파도와 돛대 숲이 한눈에 들어오는 자유항 여관.',
    prose: '하얀 등대 선창 여관에 동화를 내고 바다 쪽 객실을 얻었다. 등대 불빛이 스쳐 가는 창가에서 푹 잔 뒤, 다음 날 {wake}에 신문 파는 아이들의 외침과 함께 일어났다.',
  }),
  corval: Object.freeze({
    id: 'inn.corval',
    place: 'corval',
    name: '수로교 아치 객관',
    price: 7,
    flavor: '고대 석조 수로교 아치 그늘 아래 작은 정원이 딸린 단정한 왕도 객관.',
    prose: '수로교 아치 객관에 여장을 풀고 정원의 맑은 물소리를 들으며 깊이 쉬었다. 다음 날 {wake}에 수로교 물시계 종소리와 함께 개운하게 눈을 떴다.',
  }),
  montpetra: Object.freeze({
    id: 'inn.montpetra',
    place: 'montpetra',
    name: '활자 골목 유학생 하숙집',
    price: 5,
    flavor: '책상이 침대보다 크고, 밤새 복도에서 학파 토론 소리와 주전자 끓는 소리가 들리는 학자 도시의 하숙집.',
    prose: '활자 골목 유학생 하숙집에 동화를 내고 책더미 옆 침상을 얻었다. 잉크 냄새와 종이 넘기는 소리 속에서 잠든 뒤, 다음 날 {wake}에 석림 다리 너머 학당 종소리에 일어났다.',
  }),
  oliveira: Object.freeze({
    id: 'inn.oliveira',
    place: 'oliveira',
    name: '풍차 언덕 양조장 여관',
    price: 4,
    flavor: '포도덩굴 아래 야외 식탁에서 갓 짜낸 올리브유와 빵을 내어 주는 온화한 구릉 여관.',
    prose: '풍차 언덕 양조장 여관에 묵으며 라벤더 향이 스민 이불을 덮었다. 풍차 날개 도는 소리를 들으며 푹 잔 뒤, 다음 날 {wake}에 따뜻한 햇살 속에서 일어났다.',
  }),
  grimont: Object.freeze({
    id: 'inn.grimont',
    place: 'grimont',
    name: '옛 보초탑 여관',
    price: 4,
    flavor: '두꺼운 석조 벽 덕분에 한여름에도 서늘하고, 벽난로 위에 옛 가문 방패들이 걸린 변경 여관.',
    prose: '옛 보초탑 여관의 조용한 돌방에 동화를 내고 몸을 누였다. 안개 낀 성벽 너머 바람 소리를 들으며 깊이 잔 뒤, 다음 날 {wake}에 맑은 아침 공기와 함께 일어났다.',
  }),
  // --- 아르데나 (Ardena) ---
  vetria: Object.freeze({
    id: 'inn.vetria',
    place: 'vetria',
    name: '색유리 창가 여관',
    price: 5,
    flavor: '아침 햇살이 스테인드글라스 창을 통과해 방바닥에 무지개 그림자를 그리는 유리항 여관.',
    prose: '색유리 창가 여관에 여장을 풀고 유리 가마의 은은한 온기를 느끼며 잠들었다. 다음 날 {wake}에 색유리 창 너머로 쏟아지는 바닷빛 아침 햇살에 일어났다.',
  }),
  roccava: Object.freeze({
    id: 'inn.roccava',
    place: 'roccava',
    name: '분화구 노천탕 여관',
    price: 6,
    hotspringFocus: true,
    flavor: '투숙객에게 붉은 화산석 찜질 돌과 분화구 노천 온천 이용패를 주는 수도 여관. 온천욕 뒤 개운한 집중이 붙는다.',
    prose: '분화구 노천탕 여관에 동화를 내고 김이 피어오르는 온천수에 피로를 풀었다. 화산석 온기가 남은 침상에서 푹 잔 뒤, 다음 날 {wake}에 맑은 정신으로 눈을 떴다.',
  }),
  vallenera: Object.freeze({
    id: 'inn.vallenera',
    place: 'vallenera',
    name: '유리 지붕 꽃밭 별채',
    price: 5,
    flavor: '지열 온실 한쪽을 비운 객실이라 밤새 허브 향기와 유리 지붕 위로 떨어지는 빗소리가 들린다.',
    prose: '유리 지붕 꽃밭 별채에 묵으며 사프란과 감귤꽃 향기 속에서 잠들었다. 다음 날 {wake}에 증기 파이프의 잔잔한 울림을 들으며 일어났다.',
  }),
  solfara: Object.freeze({
    id: 'inn.solfara',
    place: 'solfara',
    name: '진흙 가마 쉼터',
    price: 4,
    flavor: '고원의 피로를 푸는 화산 진흙 족욕통이 현관마다 놓인 도공들의 쉼터.',
    prose: '진흙 가마 쉼터에 동화를 내고 따뜻한 화산 진흙 족욕으로 발의 피로를 씻었다. 도기 가마의 여열 속에서 푹 잔 뒤, 다음 날 {wake}에 맑은 고원 바람과 함께 일어났다.',
  }),
  // --- 미르자르 (Mirzar) ---
  tarkan: Object.freeze({
    id: 'inn.tarkan',
    place: 'tarkan',
    name: '돛수레 역참 중정',
    price: 5,
    flavor: '바람을 막는 두꺼운 흙벽 안뜰에 돛천 차양이 드리워진 육상 항구 역참.',
    prose: '돛수레 역참 중정에 동화를 내고 소금기를 털어 냈다. 차양 너머 바람 소리를 들으며 푹 잔 뒤, 다음 날 {wake}에 첫 돛수레 출항 나팔 소리에 일어났다.',
  }),
  nazir: Object.freeze({
    id: 'inn.nazir',
    place: 'nazir',
    name: '별빛 둑 천막 숙소',
    price: 5,
    flavor: '천장에 작은 관측창이 뚫려 있어 누운 채로 밤하늘과 거울호수 반사를 볼 수 있는 측량사 숙소.',
    prose: '별빛 둑 천막 숙소에 묵으며 수면에 비친 별자리를 한참 바라보았다. 고요한 호숫가 공기 속에서 깊이 잔 뒤, 다음 날 {wake}에 맑은 수평선 빛과 함께 눈을 떴다.',
  }),
  kasbar: Object.freeze({
    id: 'inn.kasbar',
    place: 'kasbar',
    name: '붉은 절벽 동굴 여관',
    price: 6,
    flavor: '붉은 사암 절벽을 파낸 서늘한 객실 발코니에서 협곡 아래 도르래 바구니가 오가는 풍경이 보인다.',
    prose: '붉은 절벽 동굴 여관에 여장을 풀고 시원한 민트차로 목을 축였다. 서늘한 바위 방에서 푹 잔 뒤, 다음 날 {wake}에 협곡 도르래 구르는 소리에 일어났다.',
  }),
  durman: Object.freeze({
    id: 'inn.durman',
    place: 'durman',
    name: '소금 기둥 공증원 객사',
    price: 5,
    flavor: '벽면 전체가 은은한 분홍빛 암염이라 공기가 맑고 호흡이 편안한 금고 도시 객사.',
    prose: '소금 기둥 공증원 객사의 분홍빛 암염 방에서 고요히 숨을 고르며 잠들었다. 다음 날 {wake}에 건조하고 맑은 지하 공기 속에서 개운하게 일어났다.',
  }),
  // --- 사라와 (Sarawa) ---
  'bandar-kaya': Object.freeze({
    id: 'inn.bandar-kaya',
    place: 'bandar-kaya',
    name: '맹그로브 수상 객잔',
    price: 5,
    flavor: '모기장이 드리워진 바람 잘 통하는 대나무 수상 객실. 밤이면 개구리와 강물 소리가 들린다.',
    prose: '맹그로브 수상 객잔에 여장을 풀고 모기장을 내렸다. 강물결과 정글 풀벌레 소리를 베고 잠든 뒤, 다음 날 {wake}에 진한 열대 과일 향기와 함께 일어났다.',
  }),
  tamarang: Object.freeze({
    id: 'inn.tamarang',
    place: 'tamarang',
    name: '흔들리는 대나무 뗏목 숙소',
    price: 4,
    flavor: '강물결에 부드럽게 흔들리는 해먹과 대나무 마루가 깔린 수상 장터 숙소.',
    prose: '흔들리는 대나무 뗏목 숙소에 동화를 내고 해먹에 몸을 실었다. 이웃 뗏목과 부딪는 잔잔한 물결 소리에 잠든 뒤, 다음 날 {wake}에 국수 삶는 김과 함께 눈을 떴다.',
  }),
  rumanga: Object.freeze({
    id: 'inn.rumanga',
    place: 'rumanga',
    name: '거목 가지 위 공중 오두막',
    price: 4,
    flavor: '수십 미터 높이 거목 가지에 매달린 오두막. 아침이면 안개 낀 정글 수관 위로 새들이 날아다닌다.',
    prose: '거목 가지 위 공중 오두막에 올라 야간 사다리가 걷히는 소리를 들으며 잠들었다. 다음 날 {wake}에 정글 새 울음소리와 수관 안개 속에서 일어났다.',
  }),
  'prasat-mula': Object.freeze({
    id: 'inn.prasat-mula',
    place: 'prasat-mula',
    name: '폭포 앞 돌회랑 야영지',
    price: 3,
    flavor: '지붕 있는 옛 순례자 회랑에 모기장과 숯불 화로를 피워 묵는 밀림 유적 쉼터.',
    prose: '폭포 앞 돌회랑 야영지에 자리를 펴고 시원한 물안개를 맞으며 쉬었다. 폭포 떨어지는 우렁찬 소리를 들으며 깊이 잔 뒤, 다음 날 {wake}에 맑은 밀림 아침을 맞았다.',
  }),
  // --- 네브라 (Nevra) ---
  kaliska: Object.freeze({
    id: 'inn.kaliska',
    place: 'kaliska',
    name: '수정 등대 부유 여관',
    price: 6,
    flavor: '마력 차단 벽돌로 지은 조용한 방이 따로 있어 외지인이 마력 멀미 없이 푹 잘 수 있는 부유항 여관.',
    prose: '수정 등대 부유 여관의 마력 차단 객실에 몸을 누였다. 창밖 수정 풍경이 맑게 우는 소리를 멀리 들으며 깊이 잔 뒤, 다음 날 {wake}에 개운하게 눈을 떴다.',
  }),
  belgora: Object.freeze({
    id: 'inn.belgora',
    place: 'belgora',
    name: '구리 돔 태엽 객관',
    price: 7,
    flavor: '손님이 방에 들면 작은 마도 주전자가 스스로 차를 데워 내오는 벨고라 운하 곁 객관.',
    prose: '구리 돔 태엽 객관에 여장을 풀고 따뜻한 차를 마셨다. 자정 통금으로 운하 불빛이 가라앉은 고요 속에서 푹 잔 뒤, 다음 날 {wake}에 태엽 인형들의 아침 발소리에 일어났다.',
  }),
  yarna: Object.freeze({
    id: 'inn.yarna',
    place: 'yarna',
    name: '숲 어귀 방진 오두막',
    price: 5,
    flavor: '유리나무 공명음을 막기 위해 두꺼운 펠트 천을 벽에 두른 숲 가장자리 아늑한 숙소.',
    prose: '숲 어귀 방진 오두막에 동화를 내고 공명음이 잦아든 포근한 침상에 누웠다. 유리잎 부딪는 먼 화음 속에서 잠든 뒤, 다음 날 {wake}에 아침 포자 빛과 함께 일어났다.',
  }),
  sorvin: Object.freeze({
    id: 'inn.sorvin',
    place: 'sorvin',
    name: '무마력 고원 요양 여관',
    price: 5,
    hotspringFocus: true,
    flavor: '어떤 마법 도구도 작동하지 않는 순수 나무와 돌의 집. 푹 자고 나면 마력 피로가 말끔히 가시고 집중이 맑아진다.',
    prose: '무마력 고원 요양 여관에서 장작불 온기만 느끼며 깊은 잠에 들었다. 마력 멀미와 피로가 깨끗이 가신 몸으로 다음 날 {wake}에 상쾌하게 눈을 떴다.',
  }),
});

const NON_BOOK_PLACES = new Set(['bokholm', 'prep', 'hall', 'gate']);
export function nextDonatableTravelogue(state) {
  const inn = townInn(state?.place);
  if (!inn?.bookStay) return null;
  const donated = new Set(state?.voyage?.donatedBooks || []);
  for (const placeId of state?.visited || []) {
    if (!NON_BOOK_PLACES.has(placeId) && !donated.has(placeId)) return placeId;
  }
  return null;
}

export function townInn(placeId) {
  return Object.hasOwn(TOWN_INNS, placeId) ? TOWN_INNS[placeId] : null;
}

// 여관이 없는 마을은 날마다 다른 집이 손님을 재운다(민박). 이름·소개·서술이 그날의 집으로 바뀐다.
// 주거 도시에 머물 때는 자기 거처가 여관을 대신해 무료 휴식과 생활 혜택을 제공한다.
export function innForToday(state) {
  if (isAtHomeCity(state)) {
    const home = homeDwellingInn(state);
    if (home) return home;
  }
  const inn = townInn(state?.place);
  if (!inn?.hosts?.length) return inn;
  const host = inn.hosts[adventureDay(state.clock) % inn.hosts.length];
  return {...inn, ...host};
}

// 느린 하루: 이 마을을 떠나지 않은 채 두 번째 밤을 묵으면 다음 판정에 집중이 붙는다.
// 기록에서 다시 계산하므로 되돌리기·재생성에도 같은 결과가 나온다.
export function slowStayNight(state) {
  const inn = townInn(state?.place);
  if (!inn?.slowStay) return false;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const line = state.log[i];
    if (line.place && line.place !== state.place) return false;
    if (line.role === 'system' && line.fieldAction === 'inn-rest' && line.place === state.place) return true;
  }
  return false;
}

export function hasTownInn(placeId) {
  return Object.hasOwn(TOWN_INNS, placeId);
}

export function innStayPreview(state, hour = 8) {
  const inn = innForToday(state);
  if (!inn) return null;
  const wakeHour = WAKE_HOURS.includes(hour) ? hour : 8;
  const wake = String(wakeHour).padStart(2, '0') + ':00';
  const plan = restPlan(state, {kind: 'rest-until-morning', hour: wakeHour});
  const hp = playResource(state, 'hp');
  const mp = playResource(state, 'mp');
  const slots=usesManaSlots(state) ? manaSlots(state) : null;
  const mana=slots ? {current:slots.current,maximum:slots.maximum,gain:slots.maximum-slots.current,after:slots.maximum} : null;
  const hpGain = hp.maximum !== null && hp.current < hp.maximum ? hp.maximum - hp.current : 0;
  const mpGain = mp.maximum !== null && mp.current < mp.maximum ? mp.maximum - mp.current : 0;
  const trail = state.tower?.npcTrail;
  const fatigue = trail?.fatigue || 0;
  const wet = trail?.wet || 0;
  const wind = trail?.wind || 0;
  const companions = injuredCompanions(state);
  const perks = partyAffinityPerks(state);
  const isHome = Boolean(inn.isHome);
  const bookGrant = !isHome ? nextDonatableTravelogue(state) : null;
  const hasVipPass = Boolean(state.field?.facilities?.includes('vip-inn'));
  const homeSpec = isHome ? homeCitySpec(state) : null;
  const homeFocus = Boolean(homeSpec && ['cleanse-mp', 'tea-focus', 'underground-focus', 'scholar-focus'].includes(homeSpec.perkKind));
  let homeMorningBuffDesc = '';
  let homeResidentBenefit = '';
  let homePetBonus = null;
  if (homeSpec) {
    const buffParts = [];
    if (['resist-fatigue', 'resist-cold', 'cleanse-ward'].includes(homeSpec.perkKind)) buffParts.push('환경 피로 2회 경감');
    else buffParts.push('환경 피로 1회 경감');
    if (homeSpec.perkKind === 'resist-wet') buffParts.push('젖음 1회 방어');
    if (homeSpec.perkKind === 'resist-wind') buffParts.push('바람 피로 1회 방어');
    if (homeSpec.perkKind === 'camp-ember') buffParts.push('야영 식사 +2');
    homeMorningBuffDesc = buffParts.join(' · ');
    homeResidentBenefit = homeSpec.perkKind === 'free-repair'
      ? '마을 상점 5% · 장비 강화 총 10% 할인'
      : '마을 상점 · 장비 강화 5% 할인';
    const wakeDay = adventureDay(state.clock, (state.clock?.elapsedMinutes ?? 0) + plan.minutes);
    const cat = activeCat(state);
    if (cat && state.home?.lastPetRestWeek !== Math.floor(wakeDay / 7) && catBond(state, cat.id) < BOND_MAX) {
      homePetBonus = {name: cat.name};
    }
  }
  const affInn = !isHome ? affiliationInnModifier(state, state.place) : {free: false, surcharge: 0, label: ''};
  const innPerks = isHome
    ? {...perks, innFree: true, innBy: {name: '내 거처', stage: '주거 도시'}}
    : affInn.free
      ? {...perks, innFree: true, innBy: {name: affInn.label, stage: '소속'}}
      : bookGrant
        ? {...perks, innFree: true, innBy: {name: '책 한 권, 하룻밤', stage: '기행 사본 기증'}}
        : hasVipPass ? {...perks, innFree: true, innMorningFocus: true, innBy: perks.innBy || {name: '길드 VIP 패스', stage: '시설'}} : perks;
  const rawPricing = isHome
    ? {price: 0, basePrice: 0, discount: 0, free: true, by: {name: '내 거처', stage: '주거 도시'}}
    : affInn.free
      ? {price: 0, basePrice: inn.price, discount: inn.price, free: true, by: {name: affInn.label, stage: '소속'}}
      : bookGrant
        ? {price: 0, basePrice: inn.price, discount: inn.price, free: true, by: {name: '책 한 권, 하룻밤', stage: '기행 사본 기증'}}
        : applyInnDiscount(inn.price, innPerks);
  const pricing = !rawPricing.free && affInn.surcharge > 0
    ? {...rawPricing, price: rawPricing.price + affInn.surcharge, surcharge: affInn.surcharge, surchargeLabel: affInn.label}
    : rawPricing;
  const slowDay = slowStayNight(state);
  const hotspringFocus = Boolean(inn.hotspringFocus);
  const focusBonus = Boolean(innPerks.innMorningFocus) || slowDay || homeFocus || hotspringFocus;
  const coins = state.field?.coins ?? 0;
  const affordable = coins >= pricing.price;
  const blocked = state.pendingReply
    ? '진행 중인 장면을 먼저 마쳐 줘.'
    : !affordable
      ? `숙박비 ${formatMoney(pricing.price)}이 부족해 (보유 ${formatMoney(coins)}).`
      : '';
  const needsRecovery = isHome || hpGain > 0 || mpGain > 0 || fatigue > 0 || wet > 0 || wind > 0 || companions.length > 0 || (focusBonus && !state.field?.focused);
  return {
    inn,
    isHome,
    homeCityId: homeSpec?.id || '',
    homeCityName: homeSpec?.cityName || '',
    homePerkKind: homeSpec?.perkKind || '',
    homePerkTitle: inn.perkTitle || '',
    homePerkSummary: inn.perkSummary || '',
    homeMorningBuffDesc,
    homeResidentBenefit,
    homePetBonus,
    price: pricing.price,
    basePrice: pricing.basePrice,
    free: Boolean(pricing.free),
    discount: pricing.discount,
    discountBy: pricing.by,
    focusBonus,
    slowDay,
    focusBy: innPerks.innMorningFocus ? innPerks.innBy : homeFocus ? {name: homeSpec.perkTitle, stage: '주거 도시'} : slowDay ? {name: '느린 하루', stage: '마을'} : null,
    hour: wakeHour,
    wake,
    plan,
    coins,
    affordable,
    blocked,
    needsRecovery,
    hp: {current: hp.current, maximum: hp.maximum, gain: hpGain},
    mp: {current: mp.current, maximum: mp.maximum, gain: mpGain},
    mana,
    exposure: {fatigue, wet, wind},
    companions,
  };
}

export function applyInnStay(state, {hour = 8} = {}) {
  const inn = innForToday(state);
  if (!inn) throw Error('마을 여관이 있는 곳에서만 숙박할 수 있어.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (!WAKE_HOURS.includes(hour)) throw Error('다음 날 일어날 시각은 04:00, 06:00, 08:00 중에서 선택해 줘.');
  const perks = partyAffinityPerks(state);
  const isHome = Boolean(inn.isHome);
  const bookGrant = !isHome ? nextDonatableTravelogue(state) : null;
  const hasVipPass = Boolean(state.field?.facilities?.includes('vip-inn'));
  const affInn = !isHome ? affiliationInnModifier(state, state.place) : {free: false, surcharge: 0, label: ''};
  const innPerks = isHome
    ? {...perks, innFree: true, innBy: {name: '내 거처', stage: '주거 도시'}}
    : affInn.free
      ? {...perks, innFree: true, innBy: {name: affInn.label, stage: '소속'}}
      : bookGrant
        ? {...perks, innFree: true, innBy: {name: '책 한 권, 하룻밤', stage: '기행 사본 기증'}}
        : hasVipPass ? {...perks, innFree: true, innMorningFocus: true, innBy: perks.innBy || {name: '길드 VIP 패스', stage: '시설'}} : perks;
  const rawPricing = isHome
    ? {price: 0, basePrice: 0, discount: 0, free: true, by: {name: '내 거처', stage: '주거 도시'}}
    : affInn.free
      ? {price: 0, basePrice: inn.price, discount: inn.price, free: true, by: {name: affInn.label, stage: '소속'}}
      : bookGrant
        ? {price: 0, basePrice: inn.price, discount: inn.price, free: true, by: {name: '책 한 권, 하룻밤', stage: '기행 사본 기증'}}
        : applyInnDiscount(inn.price, innPerks);
  const pricing = !rawPricing.free && affInn.surcharge > 0
    ? {...rawPricing, price: rawPricing.price + affInn.surcharge, surcharge: affInn.surcharge, surchargeLabel: affInn.label}
    : rawPricing;
  const coins = state.field?.coins ?? 0;
  if (coins < pricing.price) throw Error(`숙박비 ${formatMoney(pricing.price)}이 부족해.`);
  const detour = !isHome ? canaanCoreCityDetourMinutes(state, state.place) : 0;
  const plan = restPlan(state, {kind: 'rest-until-morning', hour});
  if (detour > 0) plan.minutes += detour;
  const wake = String(hour).padStart(2, '0') + ':00';

  state.field.coins -= pricing.price;
  if (bookGrant) {
    const v = restoreVoyageState(state);
    if (!v.donatedBooks.includes(bookGrant)) v.donatedBooks.push(bookGrant);
  }
  const hp = playResource(state, 'hp');
  const mp = playResource(state, 'mp');
  const slots=usesManaSlots(state) ? manaSlots(state) : null;
  const mana=slots ? {current:slots.current,maximum:slots.maximum,gain:slots.maximum-slots.current,after:slots.maximum} : null;
  const hpGain = hp.maximum !== null && hp.current < hp.maximum
    ? changePlayResource(state, 'hp', hp.maximum - hp.current)
    : 0;
  const mpGain = mp.maximum !== null && mp.current < mp.maximum
    ? changePlayResource(state, 'mp', mp.maximum - mp.current)
    : 0;

  const clearedExposure = [];
  const trail = state.tower?.npcTrail;
  if (trail) {
    if (trail.fatigue > 0) { trail.fatigue = 0; clearedExposure.push('환경 피로'); }
    if (trail.wet > 0) { trail.wet = 0; clearedExposure.push('젖음'); }
    if (trail.wind > 0) { trail.wind = 0; clearedExposure.push('바람 피로'); }
  }

  const slowDay = slowStayNight(state);
  const hotspringFocus = Boolean(inn.hotspringFocus);
  const healedCompanions = healAllCompanions(state);
  let focusGranted = false;
  if ((innPerks.innMorningFocus || slowDay || hotspringFocus) && state.field) {
    focusGranted = !state.field.focused;
    state.field.focused = true;
  }
  const wakeDay = adventureDay(state.clock, (state.clock?.elapsedMinutes ?? 0) + plan.minutes);
  const homeBonus = isHome ? applyHomeRestBonuses(state, {wakeDay}) : {notes: [], focusGranted: false, dinnerPeople: []};
  if (homeBonus.focusGranted) focusGranted = true;
  const notes = [];
  if (hpGain > 0) notes.push(`HP +${hpGain} 완전 회복`);
  if (mpGain > 0) notes.push(mana ? `마나 +${mana.gain}칸 완전 회복` : `MP +${mpGain} 완전 회복`);
  if (clearedExposure.length) notes.push(clearedExposure.join('·') + ' 해소');
  if (healedCompanions.length) {
    notes.push(`동료 완전 회복 (${healedCompanions.map(c => `${c.name} +${c.amount}`).join(', ')})`);
  }
  if (innPerks.innMorningFocus) {
    const byName = innPerks.innBy?.name ? `${innPerks.innBy.name} ${innPerks.innBy.stage || '동료'}` : '동행';
    notes.push(focusGranted ? `${byName} 기상 보너스 · 다음 판정 집중(+1)` : `${byName} 기상 · 집중 유지`);
  }
  if (slowDay && !innPerks.innMorningFocus) notes.push(focusGranted ? '느린 하루 · 떠나지 않고 맞은 두 번째 아침 · 다음 판정 집중(+1)' : '느린 하루 · 집중 유지');
  if (hotspringFocus && !innPerks.innMorningFocus) notes.push(focusGranted ? '분화구 온천욕 · 다음 판정 집중(+1)' : '분화구 온천욕 · 집중 유지');
  for (const line of homeBonus.notes) notes.push(line);
  if (bookGrant) notes.push('책 한 권, 하룻밤 · 기행 사본 기증으로 무료 숙박');
  if (!notes.length) notes.push('컨디션 양호 · 완전 휴식');

  return {
    inn,
    isHome,
    wakeDay,
    dinnerPeople: homeBonus.dinnerPeople,
    price: pricing.price,
    basePrice: pricing.basePrice,
    discount: pricing.discount,
    discountBy: pricing.by,
    focusGranted,
    focusBonus: Boolean(innPerks.innMorningFocus) || slowDay || homeBonus.focusGranted,
    slowDay,
    hour,
    wake,
    plan,
    hpGain,
    mpGain,
    mana,
    clearedExposure,
    healedCompanions,
    notes,
    summary: notes.join(' · '),
  };
}
