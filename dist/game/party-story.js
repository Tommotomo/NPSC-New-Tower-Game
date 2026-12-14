import {placeById} from './data.js';
import {visibleExits} from './place-access.js';
import {speechRegister} from './cast-library.js';
import {listPartyNames,localShopkeepers,partyRoster,scenePerson,speakerAliases} from './party.js';

// Details belong to the place and remain available when the player travels alone.
const streets = {
  forestEntrance: {
    sound:'문틀에 매단 나무 팻말이 돌기둥에 부딪친다. 문 너머에서는 종열매가 가늘게 울린다.',
    light:'광장에서 들어오는 햇살이 문틀을 지나 계단에 걸친다.',
    scent:'돌계단 위쪽에서 젖은 흙과 종열매 냄새가 내려온다.',
    touch:'나무 문틀의 아랫부분에 로프가 스쳐 간 홈이 얕게 패였다.',
    observe:'길드의 분필 표시는 마른 우물 광장을, 문틀 너머의 팻말은 1층 종열매 오솔길을 가리킨다.',
    choices:['문틀에 매달린 팻말을 읽는다.', '문 너머 종열매 소리를 듣는다.'],
  },
  tower0: {
    sound:'취사장 국자가 솥전을 친다. 마른 우물 저편에서는 보급 상자를 내리는 소리가 난다.',
    light:'우물 돌테 위에 내리쬔 볕이 길드 책상 다리까지 길게 번진다.',
    scent:'시장 쪽에서 끓는 콩 냄새가 난다. 길드 책상 가까이에서는 새 로프의 삼 냄새가 더 짙다.',
    touch:'우물 돌테는 손이 닿는 쪽만 반질반질하다. 틈에 낀 흰 분필가루가 손가락에 묻어난다.',
    observe:'우물 맞은편 길드 책상에 명부가 놓였다. 가장자리에 둥근 돌을 얹어 바람에 장이 넘어가지 않게 했다.',
    choices:['마른 우물의 돌테를 살펴본다.', '광장 안쪽에서 나는 소리를 듣는다.'],
  },
  tower1: {
    sound:'참나무 가지가 흔들릴 때마다 종열매끼리 부딪친다. 바람이 멎자 물방울 떨어지는 소리만 남는다.',
    light:'잎 사이 빛이 비탈을 타고 내려온다. 풀에 맺힌 이슬 한 줄이 길 가장자리에서 끊겨 있다.',
    scent:'축축한 나무껍질 사이로 익은 종열매 냄새가 옅게 배어 나온다.',
    touch:'길섶의 썩은 나무껍질은 가볍게 누르기만 해도 잘게 부서진다.',
    observe:'이슬이 비껴 간 풀잎 아래로 검은 흙이 보인다. 참나무 가지에서는 작은 종열매가 서로 스친다.',
    choices:['종열매가 흔들리는 소리를 듣는다.', '오솔길 가장자리의 풀잎을 살펴본다.'],
  },
  tower2: {
    sound:'기울어진 벌통 뚜껑이 바람에 들렸다 내려앉는다.',
    light:'널빤지가 벌어진 틈으로 빛이 가늘게 들어와 밀랍 부스러기에 걸린다.',
    scent:'비탈 아래쪽으로 갈수록 발효된 꿀 냄새가 짙다.',
    touch:'벌통 옆의 밀랍은 겉이 굳었지만 손가락으로 누른 자리에는 자국이 남는다.',
    observe:'넘어진 벌통들 사이로 꿀이 가늘게 흘러 흙 알갱이를 한데 굳혔다.',
    choices:['비탈에 엎어진 벌통 뚜껑을 본다.', '판자 틈으로 들어오는 빛을 살핀다.'],
  },
  tower3: {
    sound:'돌다리 밑을 지나는 물소리가 돌마다 조금씩 다르게 울린다.',
    light:'물결이 잔잔해질 때마다 안개 사이로 돌다리의 윤곽이 비친다.',
    scent:'여울 가장자리에는 물에 젖은 이끼 냄새가 난다.',
    touch:'디딤돌의 마른 윗면과 이끼 낀 옆면 사이에 물기가 얇게 맺혔다.',
    observe:'다리 위에서는 두 기슭이 보이고, 한 걸음만 내려서면 물안개에 가려진다.',
    choices:['여울 가장자리에서 물소리를 듣는다.', '안개 사이의 디딤돌을 살펴본다.'],
  },
  tower4: {
    sound:'굳은 송진 조각이 줄기에서 떨어져 마른 낙엽을 친다.',
    light:'나무껍질 홈을 따라 호박빛 송진이 얇게 굳었다. 빛에 비친 속에는 작은 잎 하나가 들어 있다.',
    scent:'송진을 받던 홈 가까이에 가면 소나무 냄새가 한결 짙다.',
    touch:'줄기의 굳은 수지는 매끈하고, 그 아래 덜 마른 자국은 끈끈하다.',
    observe:'나무에 걸어 둔 수지 그릇이 한쪽으로 기울었다. 아래로 흘러넘친 자국이 겹겹이 굳었다.',
    choices:['수지 그릇이 매달린 줄기를 살핀다.', '낙엽 위로 떨어지는 소리를 듣는다.'],
  },
  tower5: {
    sound:'굴뚝에 바람이 들 때마다 낮은 울림이 숯막 벽을 따라 옮아간다.',
    light:'천장 틈의 빛줄기를 검댕 몇 점이 가로지른다.',
    scent:'가마 안에 남은 식은 숯에서는 젖은 재 냄새가 난다.',
    touch:'가마 외벽은 식어 있다. 벽돌 사이에 낀 검댕이 손끝에 옮는다.',
    observe:'여러 굴뚝의 구멍에는 서로 다른 높이로 검댕 자국이 남았다.',
    choices:['숯막에 부는 바람 소리를 듣는다.', '축대 위 굴뚝의 그을음을 살펴본다.'],
  },
  tower6: {
    sound:'쓰러진 참나무의 빈 속을 따라 바람이 웅웅 울린다.',
    light:'옆가지가 부러져 나간 자리에 햇빛이 동그랗게 든다.',
    scent:'거목 속에는 젖은 톱밥과 오래 묵은 나뭇잎 냄새가 배어 있다.',
    touch:'물러진 나무껍질 밑으로 단단한 속나무의 결이 만져진다.',
    observe:'뿌리가 뽑히며 들린 흙덩이가 굴 어귀에 붙어 있다. 그 아래로 가는 뿌리들이 늘어진다.',
    choices:['참나무 굴의 입구를 살핀다.', '속 빈 가지를 타고 오는 울림을 듣는다.'],
  },
  tower7: {
    sound:'뿌리 틈으로 도토리 하나가 굴러 떨어져 빈 깍정이를 두드린다.',
    light:'뿌리 덮개가 갈라진 틈으로 말린 도토리가 반들반들하게 빛난다.',
    scent:'저장 구덩이에는 바싹 말린 열매 껍질의 떫은 냄새가 돈다.',
    touch:'구덩이 가장자리를 받친 뿌리에는 자루가 스친 자국이 반질반질하다.',
    observe:'나무뿌리가 구덩이를 여러 칸으로 나눈다. 바닥에는 빈 깍정이들이 따로 모였다.',
    choices:['저장고 가장자리의 뿌리를 살핀다.', '도토리가 굴러가는 소리를 듣는다.'],
  },
  tower8: {
    sound:'절벽 아래에서 솟는 바람이 마른 둥지풀을 비빈다.',
    light:'구름 그림자가 갈라진 암벽을 건너가자 절벽 중턱의 둥지가 잠깐 환해진다.',
    scent:'비탈을 훑고 온 바람에 햇볕에 마른 풀 냄새가 실렸다.',
    touch:'돌 틈에 낀 잔풀은 바람이 솟을 때마다 손등 쪽으로 눕는다.',
    observe:'바위턱에 걸린 잔가지가 골바람을 받을 때마다 제자리에서 떨린다.',
    choices:['절벽 가장자리의 바람을 느껴 본다.', '바위턱에 엮인 마른 풀을 살핀다.'],
  },
  tower9: {
    sound:'다리의 밧줄이 바람에 팽팽해졌다가 나무 기둥을 스친다.',
    light:'종이 빠진 장대의 빈 고리 너머로 숲 사이의 빛이 보인다.',
    scent:'초소 난간에는 비에 젖었던 삼밧줄 냄새가 남아 있다.',
    touch:'널판 사이로 튀어나온 매듭은 여러 번 닿은 쪽만 보풀이 일었다.',
    observe:'초소에서 내려다보면 두 장대 사이로 다리의 널판들이 한 줄로 놓여 있다.',
    choices:['밧줄다리의 나무 이음새를 살펴본다.', '초소의 빈 종 고리를 바라본다.'],
  },
  tower10: {
    sound:'큰종나무 가지 끝의 열매 둘이 서로 닿아 짧은 소리가 난다.',
    light:'공터 한가운데로 빛이 들고, 나뭇가지 그림자는 둘레의 풀 위에서 흔들린다.',
    scent:'풀잎이 들린 자리에는 젖은 흙과 익은 종열매 냄새가 섞여 있다.',
    touch:'공터 가장자리에는 굽에 눌려 단단해진 흙길이 둥글게 이어진다.',
    observe:'고개를 들면 가까운 가지마다 종처럼 생긴 열매가 매달렸다. 바닥에는 둥근 굽 자국이 겹쳐 있다.',
    choices:['큰종나무의 낮은 가지를 살펴본다.', '공터 가장자리의 굽 자국을 본다.'],
  },
  bellgate: {
    sound:'화덕 앞에서 빵칼이 나무판을 두 번 두드린다. 다리 쪽에서 수레바퀴가 굄목에 닿는 묵직한 소리가 난다.',
    light:'돌턱 위에 얹힌 빵 천이 들리자 반달 표가 햇빛에 드러난다.',
    scent:'화덕에서 막 꺼낸 빵의 구운 밀 냄새가 젖은 자루 냄새 사이로 올라온다.',
    touch:'널빤지는 겉부터 마르고 있다. 손끝으로 가장자리를 누르면 짙은 나뭇결에 물기가 비친다.',
    observe:'돌턱의 빵마다 다른 표가 찍혀 있다. 제분공이 기다란 빵 하나를 천 아래로 밀어 둔다.',
    choices:['화덕 곁에 서서 빵 표를 살펴본다.', '밀 다리 쪽에서 들려오는 소리에 귀를 기울인다.'],
  },
  redforge: {
    sound:'철종 소리가 끊기자 벽 너머에서 광차 바퀴가 이음매를 건너는 소리가 난다.',
    light:'공방 안에서 불꽃이 튈 때마다 선반 위의 경첩들이 길고 짧은 그림자를 던진다.',
    scent:'달군 쇠 냄새가 골목 안쪽에서 밀려온다. 문을 하나 지날 때마다 옅어졌다가 다시 짙어진다.',
    touch:'선반 아래쪽은 매끈하다. 사람들이 기대 선 높이만큼 나무의 결이 닳아 있다.',
    observe:'수리 선반의 경첩마다 쪽지가 하나씩 매달렸다. 손바닥만 한 빈자리에 먼지가 덜 쌓였다.',
    choices:['공방 선반에 놓인 경첩을 들여다본다.', '철종이 그친 뒤 골목에서 들리는 소리를 듣는다.'],
  },
  sailport: {
    sound:'잔교 아래에서 밧줄이 말뚝을 감고 풀린다. 그보다 멀리서 국자를 솥 가장자리에 터는 소리가 난다.',
    light:'푸른 돛의 그늘이 널빤지 위를 지난다. 매듭 사이로 새어 든 빛만 점처럼 희다.',
    scent:'뚜껑을 연 병에서 더운 김이 솟는다. 잔교 식당 문이 닫힌 뒤에도 국 냄새가 남는다.',
    touch:'잔교 난간은 물기가 말라 서늘하다. 밧줄이 지나간 곳에는 손가락 하나 너비의 홈이 팼다.',
    observe:'식당 선반에는 국병들이 줄지어 섰다. 같은 크기의 병도 목에 감은 끈 빛깔이 다르다.',
    choices:['잔교 식당 선반의 국병을 살펴본다.', '푸른 돛 그늘에서 밧줄 소리를 듣는다.'],
  },
  floodgarden: {
    sound:'지붕을 묶은 밧줄이 팽팽해질 때마다 작은 배 밑에서 물이 철썩인다.',
    light:'버드나무 그늘 사이로 햇빛이 들어 마른 뜰과 잠긴 돌담의 경계를 환하게 가른다.',
    scent:'물 가장자리에서는 젖은 흙 냄새가 난다. 마른 뜰에 올라서자 돌을 덥힌 햇살 냄새가 난다.',
    touch:'마른 뜰의 돌에는 가는 모래가 묻어난다. 물이 지나간 가장자리에만 결이 곱다.',
    observe:'담장 끝에서 물이 마른 뜰과 만난다. 물결이 잦아들 때마다 잠긴 돌의 색이 잠깐 드러난다.',
    choices:['돌담 끝에 서서 물결을 살펴본다.', '버드나무 아래 배를 묶은 밧줄 소리를 듣는다.'],
  },
  orchardfold: {
    sound:'헛간 쪽에서 압착기 나사가 한 바퀴씩 끼익 돈다. 그 사이사이 벌통 언덕에서 낮은 날갯소리가 내려온다.',
    light:'둑을 따라 선 외투들 가운데 오래된 것일수록 볕을 받아 희게 빛난다. 소매 그림자만 탑 쪽으로 길게 눕는다.',
    scent:'바람이 헛간 쪽에서 불면 단 사과 냄새가, 언덕 쪽에서 불면 녹인 밀랍과 연기 냄새가 난다.',
    touch:'돌담 위 이끼는 볕 쪽만 말라 바삭하다. 허수아비 기둥은 사람 허리 높이에서 매끈하게 닳았다.',
    observe:'허수아비마다 다른 외투를 입었다. 소매가 탑 쪽으로 묶인 외투 몇 벌은 다른 것보다 빛이 바랬다.',
    choices:['허수아비 둑에서 탑 쪽으로 묶인 외투를 살펴본다.', '압착기 헛간에서 나사 도는 소리를 듣는다.'],
  },
  fourways: {
    sound:'역참 마당에서 바퀴 테를 두드리는 소리가 나고, 느릅나무 가지에서는 편지 꾸러미끼리 부딪는 소리가 난다.',
    light:'가지마다 매단 천 조각이 볕을 받아 모래색, 이끼색, 쪽빛, 붉은빛으로 따로 빛난다.',
    scent:'마구간 건초 냄새 위로 대상 야영지의 향신료와 숯 연기 냄새가 번갈아 넘어온다.',
    touch:'갈림목 돌길은 네 방향마다 닳은 결이 다르다. 남쪽 길 돌에는 고운 모래가 끼어 있다.',
    observe:'느릅나무 가지마다 색 천과 편지 꾸러미가 매달렸다. 붉은 실 가지 하나만 땅 가까이 휘었다.',
    choices:['느릅나무 가지에 매달린 편지 꾸러미를 살펴본다.', '역참 마당의 바퀴 소리에 귀를 기울인다.'],
  },
  sunveil: {
    sound:'그늘셈꾼이 다음 자리 주인 이름을 부르고, 발밑 물길굴에서는 물 흐르는 소리가 가늘게 올라온다.',
    light:'앉은탑 그림자 안쪽은 서늘한 잿빛이고, 그 경계 바깥 모래는 눈이 시릴 만큼 하얗다.',
    scent:'달아오른 모래 냄새 사이로 유리 가마의 탄내와 말린 대추야자의 단내가 섞인다.',
    touch:'그늘 안 돌바닥은 손을 댈 만큼 식었지만, 그림자 끝 한 뼘 바깥은 맨손으로 짚을 수 없다.',
    observe:'천막들이 앉은탑 그림자 안에만 줄지어 섰다. 그림자 끝에는 아이들이 놓은 돌이 한 줄로 이어진다.',
    choices:['그림자 끝에 놓인 돌줄을 따라 걸어 본다.', '물길굴 구멍에 귀를 대고 물소리를 듣는다.'],
  },
  charwood: {
    sound:'흙가마 속에서 나무가 터지는 소리가 낮게 울리고, 숲 쪽에서는 딸깍 소리가 가지를 옮겨 다닌다.',
    light:'가마 연기 사이로 들어온 볕이 끈나무 숲길의 색 끈을 하나씩 비춘다.',
    scent:'숯 냄새가 옷에 배고, 숲 쪽에서 바람이 불면 젖은 이끼 냄새가 그 위를 덮는다.',
    touch:'숲길 어귀 이끼는 발을 디딜 때마다 물기를 내뱉는다. 길목 돌판에는 재 한 점 묻어 있지 않다.',
    observe:'비탈에 흙가마가 엎드려 연기를 뿜는다. 마을 뒤 나무마다 색 끈이 매여 있다.',
    choices:['끈나무 숲길의 색 끈을 살펴본다.', '가마 연기 빛깔을 지켜본다.'],
  },
  sumbi: {
    sound:'물 위로 떠오르는 사람마다 높이가 다른 휘파람을 내쉬고, 기둥 아래로 물결이 철썩인다.',
    light:'판자 틈으로 올라온 물빛이 처마 밑에서 어른거리고, 물 아래 돌지붕이 푸르게 비친다.',
    scent:'마르는 해초 냄새와 불턱 모닥불의 연기가 바닷바람에 섞인다.',
    touch:'줄다리 판자는 늘 축축하고, 난간 그물은 소금이 말라 버석거린다.',
    observe:'기둥 위 판잣집들이 줄다리로 이어져 있다. 썰물이면 물 위로 뾰족한 돌지붕 끝들이 솟는다.',
    choices:['판자 틈으로 물 아래 지붕을 내려다본다.', '불턱 바깥쪽에 앉아 잠녀들의 이야기를 듣는다.'],
  },
  cloudanchor: {
    sound:'길가 줄에 걸린 고리들이 바람에 딸랑이고, 섬 밑에서 돌 톱니 도는 소리가 낮게 울린다.',
    light:'구름 사이로 들어온 볕이 그물에 맺힌 물방울마다 맺혔다가 구름 그림자에 한꺼번에 꺼진다.',
    scent:'차가운 바람에서 비 냄새가 나는데, 비는 섬 아래로만 지나간다.',
    touch:'허리 높이 줄은 손때가 묻어 매끈하고, 판자는 바람결에 아주 조금씩 흔들린다.',
    observe:'돌담에 기댄 둥근 집들 사이로 허리 높이 줄이 둘렸다. 섬 가장자리에 굵은 사슬이 아래로 늘어졌다.',
    choices:['문간에 걸린 매듭 모양을 살펴본다.', '잔교 끝에서 바람의 방향을 가늠해 본다.'],
  },
  scalemere: {
    sound:'처마마다 매달린 비늘이 바람에 맑게 울고, 운하 다리 아래로 노 젓는 소리가 지나간다.',
    light:'안개에 걸러진 볕이 기와지붕을 은빛으로 덮고, 처마 끝 비늘마다 푸른빛이 맺힌다.',
    scent:'덖는 찻잎 냄새와 먹 가는 냄새가 축축한 안개에 섞인다.',
    touch:'툇마루 나무는 늘 서늘하고 매끈하다. 손님에게 따르는 찻잔은 손바닥을 데울 만큼 따뜻하다.',
    observe:'안개 낀 차밭 계단 위로 기와지붕이 층층이 앉았다. 처마마다 푸른 비늘이 한 장씩 매달렸다.',
    choices:['처마 끝 비늘이 내는 소리를 들어 본다.', '운하 다리 위에서 가게들을 내려다본다.'],
  },
  glimmercove: {
    sound:'파도가 조개껍데기를 굴리는 잘그락 소리와 갈매기 소리 말고는 조용하다.',
    light:'물결마다 볕이 잘게 부서져 눈이 부시고, 저녁이면 만 전체가 금빛이 된다.',
    scent:'소금 굽는 가마 연기와 마르는 그물 냄새가 바닷바람에 섞인다.',
    touch:'모래는 볕에 데워져 따뜻하고, 잔교 판자는 소금기에 까슬까슬하다.',
    observe:'집 열한 채가 모래 비탈에 흩어져 있다. 간판 단 집은 하나도 없고, 창마다 작은 등잔 받침이 달렸다.',
    choices:['잔교 끝에 앉아 바다를 본다.', '해변에서 조개껍데기를 주워 본다.'],
  },
  snowcrest: {
    sound:'시각마다 종이 울리고, 그 사이에는 삽이 눈을 긁는 소리와 발밑 눈 밟는 소리뿐이다.',
    light:'눈 위로 푸른 그림자가 길게 눕고, 성당 창마다 촛불이 노랗게 흔들린다.',
    scent:'차가운 공기에 밀랍 녹는 냄새와 천막촌 국 냄새가 섞여 온다.',
    touch:'계단 난간은 손이 달라붙을 만큼 차고, 숨을 쉴 때마다 코끝이 시리다.',
    observe:'흰 대성당과 종탑 아래로 눈 치운 계단이 고을을 가로지른다. 양쪽에 치운 눈이 사람 키만큼 쌓였다.',
    choices:['성당 앞마당 눈에 쓰인 이름들을 읽어 본다.', '종탑을 올려다보며 다음 종을 기다린다.'],
  },
  glowmarsh: {
    sound:'갈대가 서로 스치는 소리와 다리 아래 물소리가 끊이지 않는다. 밤이면 개구리 소리가 겹친다.',
    light:'낮에는 모든 것이 물안개에 흐리고, 밤이면 반딧불이 물 위에 길을 그린다.',
    scent:'풀 달이는 쓴 냄새와 젖은 갈대 냄새, 진흙 냄새가 섞인다.',
    touch:'갈대 다리는 발밑에서 출렁이고, 안개가 옷에 스며 축축하다.',
    observe:'갈대로 엮은 집과 다리가 물 위에 얽혀 있다. 처마마다 풀다발이 거꾸로 매달려 마른다.',
    choices:['해독사의 병에 붙은 이름표를 읽어 본다.', '밤이 되기를 기다려 반딧불이 뜨는 쪽을 본다.'],
  },
  feverbloom: {
    sound:'덩굴 잎 스치는 소리와 문에 붙은 목록 종이가 팔락이는 소리뿐이다.',
    light:'붉은 덩굴꽃 사이로 햇빛이 비스듬히 들고, 빈집 창마다 먼지가 빛을 받아 떠다닌다.',
    scent:'덩굴꽃의 달큰한 냄새와 관문의 소독 연기 냄새가 엇갈린다.',
    touch:'성벽 돌은 덩굴에 덮여 서늘하고, 문 목록 종이는 손끝에 바스락거린다.',
    observe:'옛 시장 거리의 간판과 좌판이 붉은 덩굴에 묻혔다. 빈집 문마다 목록 종이가 붙어 있다.',
    choices:['빈집 문에 붙은 목록을 읽어 본다.', '회복자 마을 문간의 흰 꽃 표식을 살핀다.'],
  },
  windmane: {
    sound:'바람이 풀을 빗어 넘기는 소리 사이로 말 콧김과 편자 천막의 망치 소리가 섞인다.',
    light:'하늘이 넓어 그늘이 드물다. 해가 기울면 둥근 천막들이 풀밭 위로 긴 그림자를 늘인다.',
    scent:'말젖 굳히는 시큼한 냄새와 마른 풀 냄새, 화덕의 쇠 냄새가 바람에 실려 온다.',
    touch:'바람이 그치지 않아 옷자락이 늘 한쪽으로 쏠리고, 풀이 허리께를 스친다.',
    observe:'둥근 천막 수십 채가 둥글게 섰고, 한가운데 가장 큰 천막 기둥마다 말갈기 끈이 매여 있다.',
    choices:['말 시장 울타리에 기대 말을 고르는 노인을 지켜본다.', '경주로 쪽에서 나는 아이들 고함을 따라가 본다.'],
  },
  promisehold: {
    sound:'지상 종루의 종소리가 무너진 예배당 천장 틈으로 아득히 스며들고, 그 아래로 성소 배식소 화로 소리와 낮은 대화 소리가 흐른다.',
    light:'깨진 색유리 채광창으로 잿빛과 푸른빛이 내려오고, 부서진 제단과 기둥마다 켜 둔 촛불이 잔잔히 흔들린다.',
    scent:'배식소 국 솥 냄새와 독초원의 알싸한 약초 향, 오래된 예배당 석재와 촛농 냄새가 섞여 있다.',
    touch:'예배당 지하 돌벽은 서늘하지만 배식소와 제단 촛불 가까이로 갈수록 공기가 훈훈해진다.',
    observe:'허물다 만 예배당 지하 회랑에 부서진 제단 강단과 짚 요 침소, 배식소와 색유리 독초원이 들어앉았다. 제단 발치에는 종루가 폐기한 구역 문패들이 놓여 있다.',
    choices:['부서진 제단 발치에 놓인 문패와 출정표를 살핀다.', '성소 배식소 화로 곁에서 손을 녹인다.'],
  },
};

const trainingChoices = {
  hall:['바닥의 가는 선을 살펴본다.', '아치 아래에서 돌아오는 발소리를 듣는다.'],
  prep:['작업대의 접힌 도면을 펼쳐 본다.', '작업대 가장자리의 쇳가루를 살펴본다.'],
  gate:['문지방의 반달 표식을 살펴본다.', '문 안쪽 소리에 귀를 기울인다.'],
};

export function streetDetail(place,mode) {
  return streets[place]?.[mode];
}

export function partyChoices(state) {
  const person = scenePerson(state);
  const local = [...(streets[state.place]?.choices || trainingChoices[state.place] || ['주변의 지형을 살펴본다.', '잠시 멈춰 일행의 상태를 확인한다.'])];
  if (state.place === 'prep' && state.practice.prepared) local[0]='펼쳐 둔 도면의 두 선을 비교한다.';
  if (state.place === 'gate' && state.completed) local[0]='열린 함의 가장자리를 살펴본다.';
  if (state.ui.stay) local[0]='잠시 걸음을 멈추고 조용히 쉰다.';
  if (!person) return local;
  const social = [
    person.name+'에게 인사를 건넨다.',
    person.name+'에게 여기서 무엇이 눈에 띄는지 묻는다.',
    person.name+'에게 자기소개를 부탁한다.',
  ];
  return [local[state.turn % 2], social[state.turn % social.length]];
}

const greetings = {
  '백해든':'예, 들립니다. 하실 말씀이 있습니까?',
  '차무연':'어, 반갑다. 잠깐만. 얼굴부터 익혀 둬야지. 그래야 배에서 내릴 때 하나라도 빠지면 알 거 아냐.',
  '사현서':'들었다. 무슨 일이지?',
  '카인':'어, 반갑다. 할 얘기 있으면 해 봐.',
};

const introductions = new Map(Object.entries({
  차무연:'돛승강기 선장 차무연. 위로든 아래로든 데려다줄게. 아, 배 내리고 나서 길은 나한테 묻지 말고.',
  사현서:'사현서. 호위 맡길 거면 출발 시각부터 말해.',
  사현우:'사현우예요⋯. 얼음으로 다리를 놓아요. 첫발은 제가 디뎌요.',
  원새벽:'나? 우편 길잡이 원새벽! 편지 부칠 데 있어? 잘 걸렸다. 나 마침 배달 가는 길이거든.',
  사공묵:'사공묵이야. 사람들이 피난길에 오르면 난 맨 뒤에서 걸어.',
  백해든:'백해든입니다. 승강기를 고칩니다. 권양기 소리가 이상하면 제게 말씀하십시오.',
  위재이:'위재이. 유물이 있으면 그 힘을 잠깐 끌어다 쓰지. 호위 일 받아.',
  편도아:'편도아입니다. 피난길에 천막을 치고 그 둘레에 결계를 세웁니다.',
  단우주:'단우주. 지도를 그려. 여기 지나온 거면 몇 시에 지나왔는지 알려 줘.',
  하늘:'하늘이라고 해요. 순례하면서 예지로 본 조각들이 무엇을 뜻하는지 살펴요.',
  채이레:'독립 감정인 채이레. 물건은 내려놓고 손부터 보여 줘.',
  도의현:'도의현이에요. 절벽에서 떨어진 짐이 있으면 제가 끌어올려요. 손이 안 닿아도요.',
  위새봄:'위새봄입니다. 주민회 서기를 맡고 있습니다.',
  해원결:'해원결이라고 해요. 38층 요양소를 맡고 있어요. 오늘은 제가 뭘 도와드리면 좋을까요?',
  천태율:'나? 천태율. 이 계단에서 제일 한가한 의원이지. 뭐 어때, 한 칸만 같이 앉았다 가자.',
  권파도:'내다. 권파도. 요양소 안쪽 병동 지킨다. 누구 찾노?',
  연혜성:'연혜성이에요…… 두 분이 할 말이 많을 때 절 부르곤 하지요. 앉으시겠어요? 차는 넉넉해요.',
  주연호:'서사관 주연호입니다. 하실 말씀이 있으면 듣겠습니다.',
  태사랑:'태사랑이야. 마무리가 곤란한 일이 있으면 얘기해 봐.',
  명이한:'명이한입니다. 가장 깊은 곳의 문을 지킵니다.',
  탁나비:'탁나비예요. 채석장 조합에서 일해요. 돌이 침식되면 제가 가서 봐요.',
  남궁헌:'남궁헌입니다. 층 사이에 분쟁이 나면 지난 일을 들여다보고 중재합니다.',
  강서하:'강서하다. 하층 예인조를 이끌고 있지.',
  윤가람:'윤가람이야. 차무연 선장님 배 망루를 맡고 있어. 위에서 사람 수도 세고, 활도 쏴.',
  모세:'나는 모세야. 너는, 뭐라고 부르면 좋을까.',
  미리암:'미리암이에요. 성소 독초원에서 약과 독이 될 잎들을 돌봐요.',
  카인:'카인이다. 종루가 막아 놓은 벽과 옛 갱도를 터서 길을 내는 게 내 일이야.',
}));

export function addressedPartyName(state,words,{vocativeOnly=false}={}) {
  if (!words || /(?:에게서|한테서)|(?:라고|다는)\s*(?:들었|전해|말했)/u.test(words)) return null;
  const roster=partyRoster(state);
  const localPresent=[...new Set([...roster.present,...localShopkeepers(state.place)])];
  const names=[...new Set([...localPresent,...roster.known,...listPartyNames(state.player.name)])];
  const aliases=new Map();
  for (const name of names) {
    if (name.length !== 3 || !/^[가-힣]+$/u.test(name) || /^(?:남궁|사공)/u.test(name)) continue;
    const short=name.slice(1);
    aliases.set(short,aliases.has(short) ? null : name);
  }
  for (const name of localPresent) {
    for (const short of speakerAliases(name)) {
      if (short.length < 2 || names.includes(short)) continue;
      if (!aliases.has(short)) aliases.set(short, name);
      else if (aliases.get(short) !== name) aliases.set(short, null);
    }
  }
  const addressed=new Set();
  for (const [label,name] of [...names.map(name=>[name,name]),...aliases]) {
    if (!name || (label!==name && names.includes(label))) continue;
    const index=words.indexOf(label);
    if (index < 0 || (index && !/[\s“‘(,，]/u.test(words[index-1]))) continue;
    const tail=words.slice(index+label.length);
    if ((!vocativeOnly && /^(?:\s*(?:씨|님))?(?:에게|한테)(?!서)/u.test(tail)) ||
        /^(?:아|야|\s*(?:씨|님))\s*[,，.!?？\s]/u.test(tail) || /^\s*[,，]/u.test(tail)) addressed.add(name);
  }
  return addressed.size===1 ? [...addressed][0] : null;
}

function namedLine(word,particle,pair) {
  const last = word.codePointAt(word.length-1) - 0xac00;
  return word + (last >= 0 && last < 11172 && last % 28 ? particle : pair);
}

const personalReplies = {
  단우주:{
    greeting:'응. 길 물으러 왔어? 목적지하고 출발 시각부터 말해.',
    remember:name=>name+', 기억해.',
    promise:'알았어. 언제까지 가능한데?',
  },
  천태율:{
    greeting:'아이고, 반갑다. 앉을래? 내가 일어나면 두 자리도 나온다.',
    remember:name=>name+', 맞제? 내 기억력이 그렇게 못 미덥나?',
    promise:'내야 좋지. 근데 너, 그날 쉴 시간은 있나?',
  },
  권파도:{
    greeting:'왔나. 뭐 하노, 앉아라.',
    remember:name=>name+'. 내가 와 잊겠노?',
    promise:'그래. 니 몫만 해라. 다 떠안지 말고.',
  },
  사현서:{
    remember:name=>name+'. 두 번 물을 필요 없어.',
    promise:'시간부터 정해. 그래야 일정에 넣지.',
  },
  사현우:{
    greeting:'아⋯ 안녕하세요. 잠깐만요. 여기, 분필이 좀 묻어서요⋯.',
    remember:name=>name+' 씨⋯. 네, 기억해요.',
    promise:'저 때문에 무리하시면 안 되는데⋯. 고맙습니다.',
  },
  원새벽:{
    greeting:'야, 잠깐만. 나 양손에 편지 들었거든? 인사는 웃는 걸로 치자, 응?',
    remember:name=>name+'! 야, 내가 이름 까먹으면 편지는 어떻게 배달하냐?',
    promise:'진짜지? 그날 국밥은 내가 산다. 두 그릇 먹어도 돼.',
  },
  채이레:{
    greeting:'왔군. 용건부터 말해. 다음 감정까지 십 분 남았어.',
    remember:name=>name+'. 맞겠지.',
    promise:'그럼 그 시간은 비워 두겠어. 변경이 생기면 미리 알리도록.',
  },
  해원결:{
    greeting:'어서 오세요. 자, 이쪽에 잠깐 앉으시겠어요?',
    remember:name=>name+' 씨. 이렇게 불러 드려도 괜찮을까요?',
    promise:'고마워요. 그날 무리가 되면 제게 먼저 말씀해 주시겠어요?',
  },
  주연호:{
    greeting:'오셨습니까. 듣고 있습니다. 천천히 말씀하십시오.',
    remember:name=>name+' 님. 처음 말씀하신 대로 적어 두었습니다.',
    promise:'예. 언제로 적어 두면 되겠습니까?',
  },
  모세:{
    greeting:'잠깐 곁에 있어도 될까. 오래 있지는 않을게.',
    remember:name=>name+'. 한 번 더 불러 줄까.',
    promise:'고마워. 그날은 조금 일찍 와 줄래. 둘이 얘기할 시간이 있으면 좋겠어.',
  },
  연혜성:{
    greeting:'아아…… 오셨군요. 마침 물이 끓었어요. 천천히 와 앉으세요.',
    remember:name=>name+'…… 그렇게 불러 드렸지요. 기억하고 있어요.',
    promise:'그 말씀…… 잘 간직해 둘게요. 차가 한 잔 더 남았는데, 조금 더 계시겠어요?',
  },
};

const taeyulFamiliar = {
  greeting:'왔나? 아이고, 오늘은 니가 내 걱정할 차례가? 됐고, 밥은 먹었나?',
  remember:name=>name+', 맞제? 내가 니 이름을 와 잊겠노.',
  promise:'그래, 그 말 기억해 둘게. 내도 약속 단디 지킬게.',
  introduce:'천태율. 계단참 의원. 아는 사이에 이거 다시 하려니까 영 쑥스럽네.',
};

// A title or a mention in conversation doesn't establish who commands this job.
export function reportsToPlayer(person, sheet = {}) {
  const named = new RegExp('^'+person+'(?:의)?\\s*(?:직속\\s*)?(?:상관|상급자|지휘관)$','u');
  const duties = [sheet.job, sheet.rank, sheet.title].map(v=>String(v || '').trim());
  return duties.some(role=>named.test(role) || /^(?:직속\s*)?(?:상관|상급자)$/u.test(role))
    || String(sheet.relationships || '').split(/[,;\n.]/u).some(line=>named.test(line.trim()));
}

const woojuReport = {
  greeting:'어제와 물이 빠진 시각이 다릅니다. 다시 재서 보고드리겠습니다.',
  remember:name=>name+' 님. 기억합니다.',
  promise:'알겠습니다. 가능한 시각을 알려 주십시오.',
  introduce:'지도공 단우주입니다. 정찰대의 귀환 시각을 대조하고 있습니다.',
};
const taeyulToDoctor = {
  greeting:'오셨습니까, 선생님. 제 의자요? ⋯네, 앉겠습니다.',
  remember:()=> '해원결 선생님. 제가 어떻게 잊겠습니까.',
  promise:'감사합니다. 그럼 그때까지 제가 여기 있겠습니다.',
  introduce:'천태율입니다. 오늘은 제가 계단참을 맡았습니다.',
};
const taeyulToSuperior = {
  greeting:'오셨어요? 아이고, 잠깐만요. 한 사람만 더 보고 갈게.',
  remember:name=>name+' 님이잖아요. 제가 그걸 잊을까 봐요?',
  promise:'그럼 부탁할게요. 나머지는 제가 볼게.',
  introduce:'천태율이에요. 계단참은 제게 맡겨요. 다녀올게.',
};
const padoReport = {
  greeting:'오셨습니까. 안쪽 방 좀 봐 주이소. 아까하고 숨소리가 다릅니다.',
  remember:name=>name+' 님, 제가 와 잊겠습니까?',
  promise:'예. 그라모 제가 먼저 가 있겠습니다.',
  introduce:'격리 병동 권파도입니다. 이쪽으로 오이소.',
};

export function socialReply(state,person,words,mode,affinity) {
  const say = (topic,text) => ({role:'companion',speaker:person.name,topic,text});
  const gm = (topic,text) => ({role:'gm',topic,text});
  const location = placeById[state.place];
  if (person.name === '쿠두니' && person.expedition) {
    if (/이름|누구|자기소개/u.test(words)) return gm('party.talk','쿠두니가 제 가슴을 짚고 가방 안쪽에 수놓은 작은 종을 보여 준다. 그 아래 ‘쿠두니’ 세 글자를 앞발 끝으로 하나씩 짚는다.');
    if (/목(?:덜미|걸이|줄|에)|매듭|끈/u.test(words)) return gm('party.talk','쿠두니가 목덜미를 감싸고 한 발 물러선다. 잠시 뒤 허리의 매듭을 제 앞발로 풀었다 묶어 보인다.');
    if (/편지|배달|심부름|스크롤/u.test(words)) return gm('party.talk','쿠두니가 두 앞발을 나란히 펴 조심스레 내민다. 봉투 귀퉁이가 접히지 않도록 가방 속 건빵 주머니부터 옆으로 꼭꼭 밀어 둔다.');
    if (/종소리|작은 종|오데트|건빵/u.test(words)) return gm('party.talk','쿠두니가 입을 세 번 달싹인다. 쿠, 두, 니. 건빵 몇 조각을 받아 들기라도 한 듯 두 앞발을 오므린 채 한참을 내려다본다.');
    if (/톡톡|두드|안부/u.test(words)) return gm('party.talk','쿠두니가 한쪽 귀를 가까이 기울인다. 두 번 두드리고, 손끝을 그대로 댄 채 기다렸다가 조금 늦게 한 번 더. 상대가 박자를 알아챘나 싶어 수염 끝이 들썩인다.');
    return gm('party.greeting','쿠두니가 가방 뒤로 코끝을 살짝 숨긴다. 이내 동그란 귀를 쫑긋 세우고 앞발로 바닥을 톡톡 두드린다. 꾸벅 인사를 하다 흘러내린 가방끈을 얼른 추슬러 멘다.');
  }
  const register = speechRegister(person);
  let voice = personalReplies[person.name];
  const listener = state.player.name;
  const sheet = state.player.sheet;
  if (person.name==='단우주' && reportsToPlayer(person.name, sheet)) voice = woojuReport;
  if (person.name==='권파도') {
    if (listener==='해원결') voice = {...padoReport,
      greeting:'선생님, 안쪽 방 좀 봐 주이소. 아까하고 숨소리가 다릅니다.',
      remember:()=> '해원결 선생님. 제가 와 잊겠습니까?'};
    else if (reportsToPlayer(person.name, sheet)) voice = padoReport;
  }
  if (person.name==='천태율') {
    const doctor = listener==='해원결';
    const superior = reportsToPlayer(person.name, sheet);
    const reportedNow = !/다면|라면|때에는|때는|그때|지난번|만약|연습|소문|가정/u.test(words);
    if (reportedNow && /피가\s*(?:안\s*멎|멎지\s*않)|사람(?:이|은)\s*쓰러졌|숨을\s*못\s*쉬/u.test(words)) {
      return say('party.urgent',doctor ? '어느 쪽입니까? 바로 가겠습니다.' : superior ? '어디예요? 제가 갈게.' : '어디고? 비켜 봐. 내가 갈게.');
    }
    if (reportedNow && /환자(?:가|분이)\s*(?:드디어\s*)?(?:눈을\s*떴|깨어났)/u.test(words)) {
      return say('party.relief',doctor ? '눈을 떴습니까? 숨은 좀 어떻습니까?' : superior ? '눈 떴다고요? 아이고, 내가 가 볼게.' : '눈 떴다꼬? 아이고, 잘됐다. 숨은 좀 어떻노?');
    }
    const friendly = ['친구','절친'].includes(affinity?.stage) || (affinity?.score ?? 0) >= 0 && (
      listener==='권파도' || affinity?.score >= 60 || affinity?.stage === '연인');
    if (doctor) voice = taeyulToDoctor;
    else if (superior) voice = taeyulToSuperior;
    else if (friendly) voice = taeyulFamiliar;
  }
  if (person.name==='연혜성' && /독심|마음.{0,4}읽|생각.{0,5}읽/u.test(words)) {
    return say('party.mind','네…… 입 밖에 내지 않은 생각도 들려요. 지금은 들려주고 싶은 말씀만 천천히 해 주세요.');
  }
  if (/내\s*이름.{0,7}기억/u.test(words)) {
    if (voice?.remember) return say('party.player',voice.remember(state.player.name));
    const line = register === 'banmal'
      ? state.player.name + ', 맞지? 기억하고 있어.'
      : register === 'formal'
        ? state.player.name + ' 님이시죠. 기억하고 있습니다.'
        : state.player.name + '이라고 하셨죠? 기억하고 있어요.';
    return say('party.player', line);
  }
  if (/누구|자기소개|이름.{0,6}(?:뭐|묻|물어|알려)|무슨\s*일을\s*(?:하|해)|직업/u.test(words)) {
    return say('party.introduce',voice?.introduce || introductions.get(person.name) || '제 이름은 '+person.name+'입니다. 어떻게 부르면 될까요?');
  }
  if (/눈에\s*띄|뭐가\s*(?:보|먼저)|무엇이\s*보|둘러보자|같이\s*(?:보|봐)/u.test(words)) {
    const detail=streetDetail(state.place,'observe') || location.description;
    return gm('party.notice',person.name+'의 시선이 멎은 곳을 따라 본다. '+detail);
  }
  if (/안녕|반가|인사/u.test(words)) {
    if (voice?.greeting) return say('party.greeting',voice.greeting);
    if (Object.hasOwn(greetings,person.name)) return say('party.greeting',greetings[person.name]);
    if (!state.log.some(line=>line.role==='companion' && line.speaker===person.name && ['party.greeting','party.introduce'].includes(line.topic))) return say('party.greeting',introductions.get(person.name) || '반가워요. 제 이름은 '+person.name+'입니다.');
    return gm('party.greeting',namedLine(person.name,'이','가')+' 당신 쪽으로 몸을 돌려 인사를 받는다. '+location.name+'의 소음 사이로 두 사람의 목소리가 가까워진다.');
  }
  if (/어느\s*길|어디로|어디부터|어느\s*쪽/u.test(words)) {
    const paths = visibleExits(state,location.id).map(id=>placeById[id].name).join(' · ');
    return gm('party.route',namedLine(person.name,'이','가')+' 길이 갈라지는 곳을 가리킨다. '+location.name+'에서 이어지는 길을 지도 위에 짚어 본다. '+paths+'.');
  }
  if (/약속(?:할|하자|해|한다)|해\s*줄게|잊지\s*않을게/u.test(words)) {
    if (voice?.promise) return say('party.promise',voice.promise);
    const line = register === 'banmal'
      ? '들었어. 그 얘기, 잊지 않을게.'
      : register === 'formal'
        ? '알겠습니다. 그 약속은 기억해 두겠습니다.'
        : '들었어요. 그 얘기, 기억해 둘게요.';
    return say('party.promise', line);
  }
  if (/고마|고맙|감사/u.test(words)) return gm('party.thanks',namedLine(person.name,'이','가')+' 인사를 받아 가볍게 고개를 끄덕인다.');
  if (mode || /[?？]|물어|묻는|이야기|얘기|말(?:을|해|한다)|건네|건넨|반갑|약속|기억/u.test(words)) {
    return gm('party.talk',namedLine(person.name,'은','는')+' 하던 일을 잠시 멈추고 끝까지 귀를 기울인다. 잠깐 말이 끊긴 사이, '+location.name+'의 소리가 두 사람 사이로 들어온다.');
  }
  return null;
}
