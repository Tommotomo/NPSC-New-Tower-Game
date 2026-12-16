// 미르자르 소금 고원의 항구, 시장, 금고층. 들어가는 사건은 각 마을에서 마친다.
import {dungeonMaterial as material,dungeonKeepsake as keepsake,dungeonRoom as room,dungeonLinks as links,
  dungeonCommon as common,dungeonFoe as foe} from './outer-dungeon-content.js';

const mooring=material('item.om1.mooring','옛 부두의 청동 고리','소금이 굳은 대못에서 떨어진 옛 배의 계류 고리.',8);
const saltwood=material('item.om1.saltwood','소금 먹은 창고 나뭇결','소금 껍질에 눌려 남은 옛 창고 판자 조각.');
const shell=material('item.om1.shell-lime','내해 조개 석회','물결 때에 쌓인 조개 껍질이 속이 빈 돌처럼 굳은 조각.');
const mark=keepsake('item.om1.watermark','옛 등대 수위표 탁본','등대에 새겨 둔 물높이 줄을 얇은 종이에 문질러 옮겼다.');

const weight=material('item.om2.weight','옛 장터 황동 추','갈라진 옆면에 무게 눈금이 남은 황동 저울추.',8);
const loop=material('item.om2.basket-loop','바구니 고리쇠','현수교 곁 바구니 손잡이에서 떨어진 둥근 고리.');
const tea=material('item.om2.mint-leaf','절벽 민트 잎','서늘한 절벽 틈에서 나는 작은 향잎.');
const slip=keepsake('item.om2.trade-slip','마지막 거래 쪽지의 사본','저울 바위 옆 바구니에 남았던 마지막 거래 쪽지의 사본.');

const hinge=material('item.om3.hinge','금고 경첩의 구리테','옛 금고 받침의 닳은 경첩에서 떨어진 구리테.',8);
const clip=material('item.om3.ledger-clip','공증 장부의 놋쇠 집게','소금 인장을 손대지 않고 서류를 옮기던 낡은 집게.');
const grain=material('item.om3.seal-grain','인장에 쓰던 고운 암염','서명 선반 밑에 흩어져 굳은 분홍 소금 알갱이.');
const docket=keepsake('item.om3.key-docket','옛 금고 열쇠 인수증','공증인이 찾은 대상주의 열쇠를 맡았으며 그 안 지도의 권리는 심사할 일임을 적었다.');

export const MIRZAR_DUNGEON_ITEMS=[mooring,saltwood,shell,mark,weight,loop,tea,slip,hinge,clip,grain,docket];

const harbor={
  ...common,id:'m1',code:'M1',town:'tarkan',gate:'tarkan.saltshore',name:'소금에 묻힌 옛 항구',
  fullName:'타르칸 소금에 묻힌 옛 항구',gateName:'소금 평원 옛 해안',tone:'water-flask',
  summary:'마른 내해 밑에 남은 부두와 창고. 식수 보급소가 모자라다는 말에 돛수레를 타고 오래된 물 저장고를 찾으러 간다.',
  needs:{event:'saltshore-water-dispute',label:'식수 보급소 분쟁과 옛 저장고 소문을 들었다',reason:'돛수레 조합과 옛 대상에게 식수 보급소를 놓고 어떤 사정이 있는지 들어 줘.'},
  rule:{id:'water',name:'물통',icon:'cup',max:6,start:6,limit:0,creditGain:0,surfaceMinutes:30,
    goggles:'item.town.salt-goggles',
    surfaceReceipt:'물통이 비어 돛수레를 타고 옛 해안 어귀로 돌아왔다',
    surfaceText:'빈 물통을 높이 들자 지상에서 기다리던 돛수레가 정해 둔 어귀로 가까이 온다. 젖은 천을 받아 입술을 축이고 함께 옛 해안으로 돌아온다.',
    lines:[['minus','방을 옮길 때마다 물통 한 칸을 쓴다'],['plus','옛 물 저장고에서 15분 동안 물통을 새로 채울 수 있다'],
      ['minus','물통이 비면 돛수레로 어귀 복귀 · 30분'],['plus','낮에 소금이 드러난 방은 색안경 없이 살피면 20분 더 걸린다']]},
  rooms:[
    room(0,'돛대 끝 어귀','돛대 어귀','gate','소금 평원','하얀 평원 한가운데 봉긋한 소금 껍질 위로 삭은 돛대 끝이 나와 있다.','수레꾼들이 고른 돌계단 첫 칸은 돛대 옆 그늘 밑에 있다.'),
    room(1,'하얀 계류장','계류장','hall','햇빛 드는 소금 바닥','물이 말라도 옛 배를 매던 줄 자국이 돌을 두르고 있다.','소금광 아래로 배를 묶던 못들과 낮은 부두의 턱이 드러난다.',{glare:true}),
    room(2,'기울어진 창고','창고','hall','잠긴 창고','올라가야 할 쪽 벽과 바닥이 뒤집힌 것처럼 기울어 있다.','뒤집힌 선반에 소금 먹은 판자 한 장이 남았다.',{loot:{item:saltwood,text:'판자의 부러진 쪽을 들어 남은 나뭇결 조각만 챙긴다.'}}),
    room(3,'갈라진 방파제','방파제','fork','갈림','하얀 방파제 머리와 창고 벽에 난 낮은 통로가 옛 물길 쪽으로 이어진다.','드러난 방파제의 조개 껍질이 겹으로 굳었다. 창고 벽 쪽에는 새 소금이 거의 없다.',{glareRoute:'breakwater',
      gather:{...shell,route:'breakwater',spot:'방파제 돌틈',text:'돌틈에서 이미 떨어진 조개 석회 조각을 하나 줍는다.'}}),
    room(4,'옛 물 저장고','물 저장고','air','옛 저장고','넓은 뚜껑 돌 아래 물소리가 담긴 곳에 닿았다. 소금 막은 칸 위쪽에서 멈췄다.','가장자리 눈금과 물을 뜨던 오래된 디딤돌 자리가 다 보인다.',{waterSupply:true}),
    room(5,'등대 밑 계단','등대 밑','boss','등대 계단','큰 소금갑각게가 계단 입구에 계류 사슬을 끌어모아 몸을 숨겼다.','계류 고리의 꺾인 방향과 게가 부두 쪽으로 드나드는 빈 틈이 보인다.'),
    room(6,'옛 등대 꼭대기','등대 꼭대기','end','수위 표시 앞','평원이 내려다보이는 옛 등대 꼭대기에 선다. 내해 물높이 줄이 둥근 기둥을 감고 있다.','가장 높은 물결 표식 아래에 가느다란 줄이 여러 층 남았다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'breakwater',label:'방파제 머리를 따라',route:'breakwater',note:'소금이 눈부신 조개 석회 자리'},
    {...link,key:'warehouse',label:'창고 뒤 그늘을 따라',route:'warehouse',note:'소금빛이 들지 않는 길'},
  ]:[link]),
  foes:[
    foe('hopper','소금뿔 뜀벌레',1,'마른 밧줄 위에서 껍질을 흔들며 짧게 뛴다','발자국보다 먼저 굴러온 줄 끝을 따라간다','옛 밧줄 끝을 넓은 돌턱으로 옮겨 놓는다',{trait:'elusive'}),
    foe('barnacle','틈막이 따개비 떼',2,'바닥 쪽에 떨어진 선반 가장자리에 다닥다닥 붙어 있다','옆의 젖은 돌틈으로 움직일 때만 판자에서 떨어진다','좁은 돌홈에 밴 물을 옆으로 흘려 보낸다',{trait:'armor'}),
    foe('gull','소금돛 갈매기',3,'낡은 돛천이 걸린 쪽에서 부리를 쪼며 맴돈다','낮게 나부끼는 빈 천을 따라 방파제 끝까지 난다','느슨한 천끝을 방파제 밖 고리에 걸어 둔다',{route:'breakwater',trait:'airborne'}),
  ],
  boss:{id:'saltcrab',name:'큰 소금갑각게',room:5,trait:'armor',habit:'오래된 계류 사슬을 끌고 다니며 등딱지에 달린 소금을 턴다',
    clue:'사슬을 돌턱에 잠시 얹으면 부두 쪽에 몸을 숨길 틈이 난다',answer:'계류 사슬을 돌턱에 얹어 빈 부두 쪽을 내 준다',
    resolution:'큰 게가 가벼워진 사슬 끝을 따라 부두 쪽으로 돈다. 등대로 이어진 계단이 비었다.',
    blockText:'큰 소금갑각게가 계류 사슬로 등대 계단 입구를 막고 있다.',loot:mooring},
  end:{room:6,image:'./assets/outer-dungeon/m1-lighthouse.webp',imageAlt:'마른 소금 평원을 내려다보는 옛 등대 안 기둥에 새겨진 내해 수위 표시.',
    scene:'등대 기둥에 남은 옛 물높이 줄을 옮겨 적는다. 높이가 다른 표시들이 내해가 있었던 때를 가리킨다.',
    chronicle:'타르칸 소금 평원의 옛 등대 꼭대기에 올라 내해 시절의 수위 표시를 옮겨 적었다.',
    keepsake:mark,keepsakeText:'옛 대상이 등대에서 떠 온 수위표 탁본을 말아 준다. 돛수레 조합에 저장고까지 닿는 길도 함께 설명해 주겠다고 한다.'},
  deeds:{boss:'큰 소금갑각게를 지나 등대 계단을 확인했다',end:'옛 등대의 내해 수위 표시를 기록했다'},
  hospitality:{district:'tarkan.saltshore',earned:'end',welcome:'조합과 대상들이 등대에서 돌아온 길과 저장고 위치를 같은 지도에 표시한다. 식수 보급소 사용료는 다음 회합에서 다시 따지기로 한다.'},
  enterText:'돛수레꾼이 물통을 채워 건네고 옛 등대의 방향을 짚어 준다. 저장고를 찾기 전에는 돌아올 물을 남겨 달라고 한다.',
  leaveText:'소금 평원 어귀의 돛수레로 돌아와 물통과 표시해 온 길을 수레꾼에게 건넨다.',
};

const market={
  ...common,id:'m2',code:'M2',town:'kasbar',gate:'kasbar.oldcliffpath',name:'협곡 밑 옛 시장',
  fullName:'카스바르 협곡 밑 옛 시장',gateName:'낡은 우회 절벽길',tone:'shade',
  summary:'도르래가 생기기 전 협곡 바닥의 동굴 시장. 우회 절벽길을 따라 옛 시장의 저울 바위까지 간다.',
  needs:{event:'market-detour-hearing',label:'우회 절벽길과 도르래 통행세 이야기를 들었다',reason:'아래층 소상인들과 도르래 통행세, 우회 절벽길이 끝나는 곳을 먼저 확인해 줘.'},
  rule:{id:'shade',name:'그늘',icon:'sun',max:1,start:1,creditGain:0,surfaceMinutes:30,noon:[12,14],
    law:'12시부터 14시까지 볕 드는 방은 지날 수 없다. 동굴 찻집 자리에서 그늘 종을 기다릴 수 있다.',
    lines:[['minus','12:00~14:00에는 볕 드는 길을 지날 수 없다'],['plus','동굴 찻집에서 14시 그늘 종까지 기다릴 수 있다'],['plus','그늘진 통로는 정오에도 걸을 수 있다']]},
  rooms:[
    room(0,'절벽길 마지막 돌표','절벽길 어귀','gate','협곡 어귀','우회 절벽길 끝의 돌표에서 내려다보니 낮은 동굴 입들이 이어진다.','돌표의 얕은 글씨는 도르래 이름보다 먼저 쓰였던 장터 이름이다.'),
    room(1,'옛 가게굴','가게굴','hall','무너진 가게굴','좁은 문틀 안으로 모래와 깨진 바구니가 쌓였다.','돌턱 옆 깨진 바구니에서 하나의 고리만 골라낼 수 있다.',{loot:{item:loop,text:'바구니 손잡이에서 이미 빠져 나온 고리를 주워 손수건으로 감싼다.'}}),
    room(2,'동굴 찻집 자리','동굴 찻집','air','동굴 그늘','낮고 서늘한 동굴에 물병 자국과 차를 놓았던 돌탁자가 남았다.','돌탁자 위 바깥쪽이 밝을 때에는 협곡 아래 햇볕이 막바로 든다.',{teaStop:true}),
    room(3,'끊긴 현수교 갈림','현수교 갈림','fork','갈림','끊긴 현수교 쪽의 열린 턱과 절벽 속 그늘턱이 갈린다.','그늘 쪽 틈에 자란 민트에 동굴의 맑은 이슬이 앉았다.',{sunRoute:'bridge',
      gather:{...tea,route:'alcove',spot:'그늘턱 바위 틈',text:'뿌리를 남기고 향잎 한 몫만 떼어 간다.'}}),
    room(4,'볕 드는 물건길','볕 드는 길','hall','햇볕 드는 협곡 바닥','두 돌벽 사이 바닥에 새겨 둔 수레 길이 양 옆 가게굴을 가로지른다.','머리 위 협곡이 열려 정오 빛이 바닥의 수레 자국까지 똑바로 닿는다.',{sun:true}),
    room(5,'옛 거래 난간','거래 난간','boss','거래 난간','낡은 돌짐승이 양쪽 바구니를 한꺼번에 붙들고 저울 바위 앞을 지킨다.','한쪽 바구니를 비워 두면 다른 쪽의 무게를 잴 때 옛 돌짐승이 자리를 옮긴다.'),
    room(6,'옛 시장의 저울 바위','저울 바위','end','저울 바위 앞','옛 시장 바닥의 넓은 저울 바위 앞에 멈춘다. 마지막으로 곁에 놓인 바구니가 그대로 남았다.','바구니 바닥에 접힌 거래 쪽지에 물건 수와 주고받기로 한 몫이 나란히 적혀 있다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'bridge',label:'열린 현수교 턱을 따라',route:'bridge',note:'정오에는 볕이 드는 길'},
    {...link,key:'alcove',label:'그늘턱을 따라',route:'alcove',note:'민트가 자라는 절벽 틈'},
  ]:[link]),
  foes:[
    foe('market-mouse','바구니 뒤 사막쥐',1,'옛 가게 바닥에서 떨어진 끈을 끌어다 둥지를 모은다','살아 있는 그늘이 아닌 빈 선반 구석으로만 달아난다','끈을 옛 선반 아래 빈 곳에 풀어 둔다',{trait:'elusive'}),
    foe('bridge-crow','빨간 술 까마귀',3,'끊긴 현수교의 술을 제 둥지 쪽으로 끌고 간다','빨간 술 하나가 반대편에서 나부끼면 자리를 뜬다','떨어진 바구니 술을 옆 바위 고리에 건다',{route:'bridge',trait:'airborne'}),
    foe('cliff-lizard','바닥 돌도마뱀',4,'햇볕이 끊기는 돌줄을 따라 납작한 몸을 붙이고 있다','떨어진 돌 밑의 어두운 틈을 유난히 오래 바라본다','옆의 빈 돌틈 앞에 발을 비켜 준다',{trait:'armor'}),
  ],
  boss:{id:'scaleward',name:'저울 난간 돌짐승',room:5,trait:'armor',habit:'처음 재던 무게를 기억하듯 양쪽 바구니를 몇 번이고 제자리에 놓는다',
    clue:'비워 둔 쪽과 무게를 잴 쪽이 갈리면 다리를 접고 바위를 돌아간다',answer:'바구니 한쪽을 비우고 황동 추를 제 홈에 놓는다',
    resolution:'돌짐승이 한쪽 바구니를 내려놓고 다른 쪽의 무게를 재러 물러난다. 저울 바위까지 길이 열린다.',
    blockText:'저울 난간 돌짐승이 마지막 저울 바위로 가는 길을 막고 있다.',loot:weight},
  end:{room:6,image:'./assets/outer-dungeon/m2-market-scale.webp',imageAlt:'그늘진 붉은 협곡 동굴 시장의 낡은 저울 바위 위에 놓인 바구니.',
    scene:'바구니 바닥에 남은 마지막 거래 쪽지를 살핀다. 거래 물건과 약속한 몫을 옆 종이에 옮겨 둔다.',
    chronicle:'카스바르 협곡 밑 옛 시장의 저울 바위에 닿아 마지막 거래 쪽지를 옮겨 적었다.',
    keepsake:slip,keepsakeText:'아래층 소상인이 쪽지 사본을 건네며, 돌길이 시장까지 닿는다는 것부터 공동 장부에 올리겠다고 한다.'},
  deeds:{boss:'거래 난간의 돌짐승을 지나갔다',end:'저울 바위에서 마지막 거래를 기록했다'},
  hospitality:{district:'kasbar.oldcliffpath',earned:'end',welcome:'소상인들은 우회로의 그늘과 차를 마실 자리를 먼저 표시한다. 장터를 열자는 쪽과 돌길부터 봐야 한다는 쪽이 함께 장부를 읽는다.'},
  enterText:'소상인이 찻집 자리와 그늘 종을 가리킨다. 정오에는 협곡 바닥에 해가 닿으니 서늘한 동굴에서 기다리라고 한다.',
  leaveText:'절벽길 위의 바구니 난간으로 올라와 저울 바위에서 적어 둔 쪽지를 보여 준다.',
};

const vault={
  ...common,id:'m3',code:'M3',town:'durman',gate:'durman.notaryvault',name:'열쇠 잃은 금고층',
  fullName:'두르만 열쇠 잃은 금고층',gateName:'공증원 옛 금고 계단',tone:'keys',
  summary:'오래전에 돌아오지 못한 대상주의 금고가 잠든 깊은 복도. 공증인과 두 열쇠를 돌리며 대상주의 옛 열쇠를 찾는다.',
  needs:{event:'expired-vault-hearing',label:'대상주의 금고 만기와 공증 심사 이야기를 들었다',reason:'공증인에게 대상주의 금고 만기와 열쇠를 찾는 까닭을 먼저 들어 줘.'},
  rule:{id:'keys',name:'열쇠 둘',icon:'key',max:2,start:2,creditGain:0,surfaceMinutes:30,
    law:'방을 잇는 문은 맡은 열쇠와 동행 공증인 열쇠를 함께 돌려야 열린다. 떨어졌으면 합류한 뒤 문을 연다.',
    lines:[['plus','금고 복도 문마다 맡은 열쇠와 공증인 열쇠를 함께 돌린다'],
      ['minus','서명 선반 쪽 곁길에서 공증인과 떨어지면 앞뒤가 잠긴다'],['plus','공증인을 불러 합류하면 다시 두 열쇠로 문을 열 수 있다']]},
  rooms:[
    room(0,'오래된 금고 계단','금고 계단','gate','공증원 어귀','공증인이 두르만 인장이 찍힌 손님 열쇠를 내밀고, 자기 열쇠를 옆에 걸어 본다.','입장 장부에는 공개 심사 날과 오늘의 조사자가 따로 적혀 있다.'),
    room(1,'겹문 복도','겹문 복도','hall','두 자물쇠 복도','오래된 자물쇠마다 열쇠 구멍이 두 군데씩 남았다.','낡은 장부를 묶던 놋쇠 집게가 한쪽 받침 밑에 드러나 있다.',{loot:{item:clip,text:'받침 아래 비어 있던 놋쇠 집게 하나를 공증인에게 먼저 보여 주고 챙긴다.'}}),
    room(2,'옛 서명터','옛 서명터','hall','서명 갈림 앞','도장을 말리던 서명 자리가 두 갈래 통로 사이에 남았다.','빠른 곁길은 장부 적는 자리와 대화 구멍으로만 이어져 있다. 큰 복도로 돌면 공증인과 나란히 갈 수 있다.'),
    room(3,'공증표시 갈림','공증표시 갈림','fork','갈림','서명 선반 옆에는 목소리가 오가는 구멍이 있고 큰 복도는 너비가 넉넉하다.','장부 선반 아래 흘린 인장용 암염이 굳어 있다.',{gather:{...grain,route:'shelf',spot:'서명 선반',text:'인장에 쓰지 못해 흘러 떨어진 고운 암염만 골라 담는다.'}}),
    room(4,'묵은 주인표 복도','주인표 복도','hall','만기 표지','주인이 찾아오지 않은 금고 표지가 돌벽 한쪽에 차례로 걸렸다.','오래된 표지 뒤에 공증인들이 교대로 다녀간 날짜가 덧붙어 있다.'),
    room(5,'대상 금고 앞 겹문','대상 금고 겹문','boss','심층 겹문','두 잠금쇠 아래에 옛 인장지기가 웅크리고, 대상주의 표식이 있는 문 앞을 지킨다.','표식 아래 만기를 적는 작은 판이 비어 있다. 옛 인장지기는 그 판을 자꾸 건드린다.'),
    room(6,'떠난 대상주의 금고','대상주의 금고','end','닫힌 개인 금고','닫힌 금고 옆 돌선반 밑에 대상주의 오래된 열쇠가 걸려 있다. 공증인이 열쇠의 홈을 들여다본다.','공증인에게서 열쇠 인수증을 받을 수 있게 발견 장소와 만기 표지를 함께 옮겨 적는다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'shelf',label:'서명 선반 곁길로',route:'shelf',notaryStays:true,note:'문을 같이 연 뒤 공증인은 장부 자리에서 잠시 남는다'},
    {...link,key:'hall',label:'넓은 복도를 따라',route:'hall',minutes:15,note:'공증인과 함께 큰 복도로 돈다'},
  ]:[link]),
  foes:[
    foe('salt-rat','장부 갉는 암염쥐',1,'벽에서 굴러 떨어진 끈을 이빨로 끊는다','소금 알갱이보다 마른 종이가 구르는 소리에 먼저 반응한다','빈 종이말이를 먼 돌턱 쪽에 굴린다',{trait:'elusive'}),
    foe('seal-moth','봉랍 나방',3,'선반 아래 굳은 밀랍에 날개를 대고 있다','얇은 바람이 들 때만 대화 구멍 근처로 떠오른다','서명 선반 옆의 빈 등불 덮개로 바람을 멀리 돌린다',{route:'shelf',trait:'airborne'}),
    foe('salthide','인장 등에 진 암염게',4,'낡은 주인표 아래쪽 틈을 오가며 등을 돌린다','금이 간 오래된 표지 쪽만 오래 살핀다','금이 간 빈 표지 밑 통로를 비켜 내 준다',{trait:'armor'}),
  ],
  boss:{id:'sealward',name:'옛 인장지기',room:5,trait:'armor',habit:'만기가 지났다는 표식이 없는 겹문을 혼자 지키고 있다',
    clue:'만기 표지 위에 입회자가 함께 표식을 두면 제자리를 비운다',answer:'공증인과 함께 만기 표지를 판에 걸어 보인다',requiresNotary:true,
    resolution:'공증인과 방문자가 표지 양쪽을 눌러 두자 인장지기가 판을 들어 확인한다. 대상주의 금고까지 갈 수 있게 문 앞으로 몸을 비킨다.',
    blockText:'옛 인장지기가 대상주의 금고 앞 겹문을 지키고 있다.',loot:hinge},
  end:{room:6,image:'./assets/outer-dungeon/m3-sealed-vault.webp',imageAlt:'분홍빛 암염 아래 닫힌 금고와 옆 돌선반에 놓인 찾은 열쇠.',
    scene:'대상주의 옛 열쇠를 공증인과 입회 기록에 올린다. 옛 지도를 누구에게 줄지는 공증 심사에 남긴다.',
    chronicle:'두르만 열쇠 잃은 금고층에서 대상주의 옛 열쇠를 찾아 공증인에게 맡겼다. 옛 지도는 공증 심사에 올리기로 했다.',
    keepsake:docket,keepsakeText:'공증원 계단에서 공증인이 옛 열쇠를 소금 인장으로 봉인하고 인수증 사본을 건넨다. 유족과 채권 상단의 사정은 공개 심사에서 듣는다.'},
  deeds:{boss:'대상 금고 앞 겹문의 인장지기를 지나갔다',end:'대상주의 옛 열쇠를 찾아 공증인에게 맡겼다'},
  hospitality:{district:'durman.notaryvault',earned:'end',welcome:'대상주의 묵은 열쇠가 접수 장부에 올라 있다. 옛 지도에 권리를 주장하는 두 쪽 모두 공개 심사 날짜를 받는다.'},
  enterText:'공증인이 방문자에게 복도용 열쇠를 건네고, 공증원 열쇠와 한꺼번에 돌려야 하는 문을 앞장서 가리킨다.',
  leaveText:'공증인과 함께 계단을 올라온다. 복도용 열쇠를 장부 위에 돌려놓는다.',
};

export const MIRZAR_DUNGEONS=[harbor,market,vault];
