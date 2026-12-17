// 사라와. 프라사트 물라의 대륙 횡단 의뢰와 루망가의 현수교 수지 문제에서 이어진다.
import {dungeonMaterial as material,dungeonKeepsake as keepsake,dungeonRoom as room,dungeonLinks as links,
  dungeonCommon as common,dungeonFoe as foe} from './outer-dungeon-content.js';

export const ROOT_TEMPLE_QUEST='root-temple-survey';
export const ROOT_TEMPLE_COMMISSION='root-temple-commission';
export const ROOT_TEMPLE_WARDEN='root-temple-warden';
export const ROOT_TEMPLE_REPORT='root-temple-report';

const stone=material('item.or1.pilgrim-inlay','순례자 발판 상감돌','회랑 문턱의 옛 발판에서 떨어진 검푸른 상감돌.',8);
const joint=material('item.or1.stone-peg','회랑의 돌쐐기','자란 뿌리가 밀어 내어 돌턱 아래 떨어뜨린 짧은 옛 쐐기.');
const grit=material('item.or1.rinsed-grit','낮은 부조방의 씻긴 모래','물이 가장 낮아지는 철에 아래 부조방 바닥에서 주운 돌모래.');
const note=keepsake('item.or1.waterway-note','스무 갈래 문양 관찰 수첩','둥근 우물과 그로부터 뻗어 나가는 스무 갈래를 본 자리와 날짜만 적은 수첩.');

const resin=material('item.or2.well-resin','우물 돌턱의 굳은 수지','거목에 칼을 대지 않고, 이미 돌턱에 흘러 굳은 자리에서 찾은 수지.',8);
const hook=material('item.or2.stone-latch','묻힌 돌집 빗장','쓰러진 돌집 아래에 묻혀 있던 작은 빗장 걸이.');
const reed={...material('item.or2.fallen-palm','바닥에 떨어진 야자 섬유','정글 바닥에 떨어진 잎줄기에서 고른 질긴 섬유.'),subcategory:'섬유·부자재'};
const plan=keepsake('item.or2.well-plan','옛 우물가 관찰도','돌우물과 거목의 위치, 이미 수지가 고여 있던 곳만 그린 관찰도.');

export const SARAWA_DUNGEON_ITEMS=[stone,joint,grit,note,resin,hook,reed,plan];

const temple={
  ...common,id:'r1',code:'R1',town:'prasat-mula',gate:'prasat-mula.templestair',name:'뿌리 신전',
  fullName:'프라사트 물라 뿌리 신전',gateName:'폭포 앞 신전 계단',tone:'roots',
  summary:'몬트페트라의 의뢰를 받아 폭포 뒤 순례자 회랑을 찾는다. 뿌리를 비켜 돌아가거나, 짧은 길을 쓰고 되돌아오는 길이 기우는 것을 감수한다.',
  needs:{event:ROOT_TEMPLE_WARDEN,quest:ROOT_TEMPLE_QUEST,label:'몬트페트라 의뢰를 맡고 수호자의 허락을 받았다',
    reason:'몬트페트라에서 신전 조사 의뢰를 맡은 뒤, 폭포 앞 신전 수호자와 먼저 이야기해 줘.'},
  rule:{id:'roots',name:'뿌리',meterName:'기운 길',icon:'leaf',max:4,start:0,creditGain:0,surfaceMinutes:30,
    reliefMonth:5,reliefFirstDay:26,
    law:'뿌리를 베어 지나간 회랑의 되돌아오는 길이 막힌다. 낮은 부조방은 건기 끝 5월 26~31일에만 열린다.',
    surfaceReceipt:'폭포 바깥줄을 따라 신전 어귀로 철수했다',
    surfaceText:'기운 돌계단은 건드리지 않고 폭포 가장자리에서 기다리던 수호자의 바깥줄을 잡는다. 수호자가 물보라 밖 신전 어귀로 안내한다.',
    lines:[['plus','뿌리를 피하는 길은 15분 · 돌아오는 통로가 남는다'],['minus','뿌리를 베면 5분 · 기운 길 +1 · 그 통로를 거슬러 돌아올 수 없다'],
      ['plus','건기 끝 5월 26~31일에 아래 부조 방이 열린다'],['plus','기운 길에서 돌아갈 때는 수호자의 바깥줄을 쓸 수 있다']]},
  rooms:[
    room(0,'폭포 앞 신전 계단','신전 계단','gate','폭포 어귀','거목이 감싼 석조 신전의 낮은 계단에 물보라가 내려앉는다.','수호자가 자란 뿌리 위의 미끄러운 부분을 피해 딛는 돌을 가리킨다.'),
    room(1,'순례자 젖은 돌턱','젖은 돌턱','hall','순례자 돌턱','오래된 물받이 홈에 폭포 물이 옅게 고인다. 돌벽 옆 뿌리는 한 겹 더 감겨 있다.','밀려난 돌쐐기 하나가 발판 옆 턱에 이미 빠져 나와 있다.',{loot:{item:joint,text:'발판에 닿지 않는 턱에서 이미 빠진 돌쐐기를 챙긴다.'}}),
    room(2,'뿌리 기둥 회랑','뿌리 회랑','hall','뿌리 회랑','굵은 뿌리들이 기둥 둘을 감싸고 낮은 발판에 그늘을 만든다.','한 기둥의 돌은 뿌리가 돌 틈을 잡고 있어 빗물에 밀려나지 않았다.'),
    room(3,'폭포 옆 갈림','폭포 갈림','fork','갈림','물보라 뒤쪽으로 뻗은 높은 난간과 물높이가 닿는 낮은 입구가 둘로 갈라진다.','낮은 문에는 건기가 끝나기 직전의 물높이를 표시한 옛 눈금이 있다.'),
    room(4,'높은 지지 회랑','높은 회랑','hall','윗 난간','폭포 물보라 위에 있는 높은 난간이 나무뿌리를 따라 뒤 회랑으로 돌아간다.','난간의 바깥 돌에는 오래 발이 디뎌져 뿌리 옆으로 마른 자리가 생겼다.'),
    room(5,'아래 부조 방','아래 부조방','hall','계절 부조방','물이 빠져 드러난 얕은 아래 방이다. 물가에 있던 순례자들의 희미한 부조가 돌에 남았다.','부조 바닥은 젖어 있고, 물이 내려갈 때 남긴 씻긴 모래가 돌홈에 모였다.',
      {seasonalRelief:true,gather:{...grit,spot:'물높이 눈금 밑',text:'굳어 있는 무늬를 건드리지 않고 돌홈에 떨어진 모래만 조금 담는다.'}}),
    room(6,'뒤 회랑 좁은 문턱','뒤 회랑 문턱','boss','폭포 뒤 문턱','폭포 물안개 옆 문턱 아래로 큰 뿌리등왕도마뱀이 돌아누워 길을 가리고 있다.','문턱 반대쪽 젖은 바위가 동물과 사람이 각각 다른 데로 비켜 설 수 있는 너비다.'),
    room(7,'폭포 뒤 회랑 문양','스무 갈래 문양','end','옛 부조 앞','흐려진 폭포 뒤 벽의 문양 앞에서 멈춘다. 둥근 우물에서 스무 갈래 물길이 뻗어 나간다.','얇은 물안개 너머로 우물과 스무 갈래를 눈으로 확인한다. 더 깊은 속은 건드리지 않는다.'),
  ],
  links:[
    {from:0,to:1},{from:1,to:2,rooted:true},{from:2,to:3,rooted:true},
    {from:3,to:4,key:'upper',label:'윗 난간을 따라',note:'해마다 걸을 수 있는 높은 길'},
    {from:3,to:5,key:'relief',label:'낮은 문으로 내려',note:'건기 끝 5월 26~31일에만 열리는 방'},
    {from:4,to:6,rooted:true},{from:5,to:6,rooted:true},{from:6,to:7,needsBoss:true},
  ],
  foes:[
    foe('pilgrim-crab','돌홈 물게',1,'물받이 홈에 집게를 걸고 순례자 돌턱을 가로지른다','돌에 배인 물줄기가 굵어지면 홈 안쪽으로 움직인다','옆 물받이 홈을 비워 물게가 돌아가게 한다',{trait:'armor'}),
    foe('root-gecko','나무그늘 도마뱀',2,'기둥을 감아 오른 뿌리 밑에서 몸을 납작하게 누인다','움직이지 않는 마른 발판이 따뜻해질 때까지 그늘을 떠나지 않는다','뿌리를 딛지 않고 반대쪽 마른 발판으로 몸을 돌린다',{trait:'elusive'}),
    foe('waterfall-moth','물보라 날개나방',4,'난간에 얹힌 넓은 젖은 잎 아래에서 날개를 편다','바람을 느끼면 폭포 그늘의 가장 낮은 틈으로 모인다','잎 옆 폭포 바람을 가리지 않고 돌턱 뒤로 비킨다',{trait:'airborne'}),
  ],
  boss:{id:'root-monitor',name:'큰 뿌리등왕도마뱀',room:6,trait:'armor',
    habit:'큰 뿌리를 등으로 받친 모양으로 문턱을 길게 가리고 있다',clue:'젖은 바위 옆에 빈 틈이 생기면 폭포 모서리부터 살피고 이동한다',
    answer:'젖은 바위 쪽 빈 틈을 내 주고 뿌리에서 물러선다',
    resolution:'왕도마뱀이 폭포 바깥에서 물방울을 한 번 턴 뒤 뿌리 아래로 느리게 물러난다. 뒤 회랑 벽까지 걸어갈 수 있다.',
    blockText:'큰 뿌리등왕도마뱀이 폭포 뒤의 문턱을 가리고 있다. 옆길을 내 주거나 전투로 비켜야 한다.',loot:stone},
  end:{room:7,image:'./assets/outer-dungeon/r1-waterway-relief.webp',imageAlt:'폭포 물안개 뒤 회랑에 남은 둥근 우물과 그 둘레의 물길 부조.',
    scene:'둥근 우물에서 스무 갈래가 뻗는 문양을 눈으로 살핀다. 보이는 선과 관찰한 자리만 수첩에 옮긴다.',
    chronicle:'프라사트 물라 뿌리 신전의 폭포 뒤 회랑에서 둥근 우물과 스무 갈래 물길 문양을 눈으로 확인했다.',
    keepsake:note,keepsakeText:'수호자가 들고 나올 관찰 수첩을 마른 천에 감싼다. 몬트페트라 고고학자에게는 보인 문양과 회랑의 상태를 함께 전해 달라고 한다.'},
  deeds:{boss:'뿌리등왕도마뱀이 있던 뒤 회랑 문턱을 지나갔다',end:'폭포 뒤 회랑의 스무 갈래 문양을 관찰했다'},
  hospitality:{district:'prasat-mula.templestair',earned:'end',welcome:'수호자는 알아볼 수 있었던 물길 수를 다시 묻고, 젖은 계단에 새 표시를 둔다. 남은 회랑의 상태도 몬트페트라에 함께 알려 달라고 한다.'},
  enterText:'수호자가 뿌리의 결을 따라 안전한 발판을 짚어 준다. 뿌리를 베면 바로 지나갈 수 있어도 방금 밟은 돌길이 뒤에서 기운다고 한다.',
  leaveText:'폭포 바깥으로 거슬러 나와 신전 계단의 마른 끝에 선다. 수호자가 젖은 수첩을 펼칠 자리를 내어 준다.',
};

const village={
  ...common,id:'r2',code:'R2',town:'rumanga',gate:'rumanga.floorladder',name:'거목 밑 옛 돌마을',
  fullName:'루망가 거목 밑 옛 돌마을',gateName:'거목 바닥 사다리',tone:'dusk',
  summary:'현수교 수지가 부족한 루망가 아래, 뿌리 사이에 묻힌 옛 돌집과 우물. 마지막 저녁 사다리가 걷히기 전에 이미 수지가 고인 나무를 찾는다.',
  needs:{event:'resin-bridge-hearing',label:'현수교 수지 문제와 파수꾼의 경보를 들었다',reason:'다리 수리꾼과 파수꾼에게 수지 채취 문제와 사다리 경보를 먼저 들어 줘.'},
  rule:{id:'dusk',name:'해 질 녘',icon:'sun',max:1,start:1,creditGain:0,surfaceMinutes:30,
    window:{open:5*60,close:19*60,reason:'dusk',status:'저녁 사다리 19:00',closedStatus:'낮 05:00~19:00에 사다리 개방',
      blocked:'해가 지면 바닥 사다리를 걷어. 05시부터 19시 전까지만 내려갈 수 있어.',
      prose:'저녁 새 울음이 나자 파수꾼이 마지막 사다리로 일행을 부른다. 모두 올라온 뒤 바닥으로 닿던 사다리를 걷어 올린다.',
      receipt:'해가 져 파수꾼과 함께 바닥 사다리 위로 돌아왔다'},
    law:'해 질 녘 19시에 사다리가 걷혀 마을로 돌아간다. 갈림에서 새 울음을 들으면 맹수가 있는 쪽을 알 수 있다.',
    lines:[['minus','19:00에 바닥 사다리를 걷는다 · 획득품과 전투 기록을 지닌 채 귀환'],
      ['plus','낮 05:00~19:00에는 내려갈 수 있고 남은 시간이 규칙 띠에 보인다'],
      ['plus','갈림에서 5분 동안 새 울음을 들으면 맹수 쪽을 미리 알 수 있다']]},
  rooms:[
    room(0,'바닥 사다리 끝','사다리 끝','gate','정글 바닥 어귀','거목 사이로 매인 밧줄 사다리 끝에 발을 딛는다. 위쪽에서 파수꾼의 새 울음이 짧게 들린다.','사다리의 끝줄은 해가 지기 전에 위로 감아 올린다.'),
    room(1,'반쯤 묻힌 첫 돌집','첫 돌집','hall','돌집 터','거목 뿌리 아래 발만 들일 수 있는 돌집이 반쯤 드러나 있다.','무너진 문설주 밑에 빗장 걸이가 젖은 흙과 함께 굳어 있다.',{loot:{item:hook,text:'무너진 돌집에서 문설주와 이미 떨어져 있던 빗장 걸이를 집어 든다.'}}),
    room(2,'새 울음 갈림','새 울음 갈림','fork','갈림','얕은 물길과 낮은 돌담 사이로 길이 갈라진다. 그 위에 같은 새가 울다가 문득 끊긴다.','바닥이 보이는 가지에서 파수꾼이 각각 다른 쪽으로 새 울음을 보내고 있다.',
      {birdPost:true,birdRoutes:[{key:'stream',label:'물길 쪽'},{key:'wall',label:'돌담 쪽'}]}),
    room(3,'낮은 마을 뜰','마을 뜰','hall','묻힌 뜰','낡은 돌집과 절반 잠긴 물길이 한때 넓었던 마을 뜰을 둘러싼다.','낮은 돌에 난 긁힌 자국과 오래전에 부서진 돌턱이 보인다.'),
    room(4,'우물길 돌담','우물길 돌담','hall','우물길','뿌리 끝이 넘어온 낮은 돌담의 뒤쪽으로 오래된 우물길이 남아 있다.','비에 떨어진 야자의 잎줄기가 물이 고인 돌을 덮어 산뜻한 섬유가 남았다.',
      {gather:{...reed,spot:'우물길 아래 떨어진 잎줄기',text:'바닥에 이미 떨어져 있던 잎줄기에서 섬유를 골라 담는다.'}}),
    room(5,'우물 앞 뿌리 마당','뿌리 마당','boss','우물 앞 마당','큰 우물돌멧돼지가 옛 우물 앞으로 모여든 벌레를 쫓으며 낮은 길을 지킨다.','새끼 발자국이 난 젖은 턱과 쉽게 돌아 나올 수 있는 마른 바위가 서로 반대쪽에 있다.'),
    room(6,'수지가 고인 옛 우물가','옛 우물가','end','우물가 나무','오래된 우물 돌을 거목의 뿌리가 감싸고 있다. 이미 흘러나온 수지가 볕이 비치는 돌턱에 고였다.','수지가 고인 돌턱과 사람 손이 닿는 곳을 나누어 그려 둔다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'stream',label:'물길 쪽을 따라',route:'stream'},
    {...link,key:'wall',label:'낮은 돌담을 따라',route:'wall'},
  ]:[link]),
  foes:[
    foe('civet','돌집 얼룩사향고양이',1,'문설주 틈에 몸을 반쯤 숨기고 물기 밴 흙을 훑는다','돌집 맞은편에 빈 구멍이 나면 그곳으로 달아난다','돌집의 빈 뒷문 쪽으로 걸음을 비킨다',{trait:'elusive'}),
    foe('shadowcat','그늘무늬 정글삵',3,'새 울음이 끊긴 쪽 낮은 풀 아래 가만히 엎드려 있다','돌담 끝과 물길 사이 넓은 턱을 내면 먼저 그늘로 눈을 돌린다','옆 턱을 내주고 정글삵과 시선을 비켜 마주친다',{predatorTrail:true,trait:'elusive'}),
    foe('palmbeetle','야자잎 밑 왕딱정벌레',4,'떨어진 잎줄기 밑에서 등딱지를 들고 젖은 자리를 더듬는다','바닥의 빈 나뭇잎 아래로 한 번씩 피한다','옆에 떨어진 넓은 잎 아래 그늘을 내 준다',{trait:'armor'}),
  ],
  boss:{id:'well-boar',name:'늙은 우물돌멧돼지',room:5,trait:'charge',habit:'젖은 뿌리 마당을 빙빙 돌며 새끼의 발자국 위에 코를 댄다',
    clue:'새끼 쪽을 건드리지 않고 마른 바위 쪽을 비켜 주면 먼저 그쪽으로 돌아간다',answer:'젖은 발자국을 건드리지 않고 마른 바위 쪽 길을 내 준다',
    resolution:'멧돼지가 머리를 홱 돌리더니 비워 둔 바위 사이로 내려간다. 옛 우물가가 드러난다.',
    blockText:'우물돌멧돼지가 옛 우물 앞으로 나가는 턱을 지킨다.',loot:resin},
  end:{room:6,image:'./assets/outer-dungeon/r2-resin-well.webp',imageAlt:'반쯤 묻힌 돌집 사이 거목 뿌리가 감싼 옛 우물과 뿌리 위에 이미 고인 수지.',
    scene:'옛 우물가의 뿌리와 이미 수지가 고인 돌을 관찰도에 표시한다. 나무에 흠집을 낼지는 마을 회합에 맡긴다.',
    chronicle:'루망가 거목 밑 옛 돌마을의 우물에 닿아 저절로 고인 수지와 거목의 자리를 표시했다.',
    keepsake:plan,keepsakeText:'다리 수리꾼은 이미 고인 수지와 나무의 위치를 담은 관찰도를 함께 보고 사본을 건넨다. 서로 다르게 생각하던 이들도 같은 그림을 들고 회합에 간다.'},
  deeds:{boss:'우물 앞 뿌리 마당의 늙은 멧돼지를 지나갔다',end:'옛 우물의 수지와 거목 자리를 기록했다'},
  hospitality:{district:'rumanga.floorladder',earned:'end',welcome:'다리 수리꾼과 파수꾼이 옛 우물가 관찰도를 펴 놓고 수지가 이미 고인 자리부터 가리킨다. 나무에 흠집을 낼지는 다리 회합에서 이야기한다.'},
  enterText:'파수꾼이 내려오는 사다리와 저녁 경보를 일러 준다. 갈림에서 새 울음이 끊긴 쪽이 맹수가 숨는 길이라고 한다.',
  leaveText:'파수꾼의 새 울음에 맞춰 바닥 사다리를 오른다. 다리 수리꾼에게 우물가에서 본 것을 전한다.',
};

export const SARAWA_DUNGEONS=[temple,village];
