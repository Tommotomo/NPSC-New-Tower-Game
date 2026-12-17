// 네브라. 새어나오는 지맥과 첫 운하를 기록하고 판단은 마을에 돌려준다.
import {dungeonMaterial as material,dungeonKeepsake as keepsake,dungeonRoom as room,dungeonLinks as links,
  dungeonCommon as common,dungeonFoe as foe} from './outer-dungeon-content.js';

const glass=material('item.on1.glass-timber','유리 갱목의 부스러기','이미 부러진 옛 갱목 끝에 굳은 짙은 수정 부스러기.',8);
const pin=material('item.on1.cart-pin','유리 수레 차축못','갱도 수레에서 미끄러져 나온 오래된 금속 차축못.');
const dust=material('item.on1.dry-crystal','마른 수정 가루','지맥에서 떨어진 마른 돌턱에 자연스럽게 모인 수정 알갱이.');
const survey=keepsake('item.on1.first-seam-chart','첫 지맥 관찰도','지맥이 지표로 솟은 곳과 마른 흙을 두른 범위를 기록한 관찰도.');

const brass=material('item.on2.worn-cam','닳은 태엽 캠','첫 세대 우편 인형의 보조 태엽에서 떨어진 낡은 황동 캠.',8);
const latch=material('item.on2.sluice-rivet','첫 수문의 구리 리벳','첫 운하의 오래된 수문이 수리될 때 떨어져 나온 작은 구리 리벳.');
const gear=material('item.on2.trimmed-gear','태엽 톱니 줄밥','수리대 가장자리에 모인, 톱니를 다듬다가 떨어진 놋쇠 조각.');
const circuit=keepsake('item.on2.courier-route','첫 우편 인형의 순회도','가장 오래된 인형이 봉한 편지를 든 채 돌아오는 길만 그린 기록.');

export const NEVRA_DUNGEON_ITEMS=[glass,pin,dust,survey,brass,latch,gear,circuit];

const mine={
  ...common,id:'n1',code:'N1',town:'yarna',gate:'yarna.glassmine',name:'유리로 굳은 갱도',
  fullName:'야르나 유리로 굳은 갱도',gateName:'포자막이 갱구',tone:'mana',
  summary:'변이가 농지로 번지는 까닭을 찾으러 첫 수정 갱도에 들어간다. 마력 멀미를 다스리고 방울 실을 묶어 포자가 덮는 길을 남긴다.',
  needs:{event:'glassmine-field-hearing',label:'채굴단과 농부에게 갱도 조사 이야기를 들었다',
    reason:'포자막이 갱구에서 약초꾼, 농부, 채굴단에게 먼저 조사 이야기를 들어 줘.'},
  rule:{id:'mana',name:'마력 멀미',icon:'spark',max:6,limit:6,start:0,creditGain:0,surfaceMinutes:30,coat:'item.town.lead-coat',
    law:'깊은 방으로 들어갈수록 마력 멀미가 오른다. 6에 닿으면 갱구로 철수한다. 자정에 포자가 자취를 덮되 방울 실을 묶은 길은 남는다.',
    surfaceReceipt:'마력 멀미가 심해져 방진 줄을 따라 갱구로 철수했다',
    surfaceText:'푸른 결이 두 겹으로 겹쳐 보인다. 약초꾼이 갱도 위로 놓아 둔 방진 줄을 한 마디씩 더듬어 포자막이 갱구로 돌아간다.',
    lines:[['minus','마력 멀미 0 → 6 · 깊은 방일수록 더 많이 오른다 · 6에 갱구로 철수'],
      ['plus','납실 안감 외투를 여미거나 쉼터의 방진 펠트에 쉬어 멀미를 낮춘다'],
      ['minus','자정에 포자가 지나간 길을 덮는다 · 다시 길을 찾는 데 15분 추가'],
      ['plus','방울 실을 묶어 둔 방은 포자가 내려도 길이 남는다']]},
  rooms:[
    room(0,'포자막이 갱구','포자막이 갱구','gate','숲 어귀 갱구','펠트 막 위에 내려앉은 가루가 가는 방울 소리에 한 번 떨린다.','약초꾼이 마른 흙 주머니와 방울 실을 갱문 안쪽 고리에 걸어 둔다.'),
    room(1,'유리 갱목 마룻대','갱목 마룻대','hall','굳은 갱목','무너지지 않고 기운 갱목은 끝이 얇은 유리처럼 비친다.','아래쪽 침목 옆에 수레의 짧은 차축못이 밀려 나와 있다.',
      {sporePath:true,manaLoad:1,loot:{item:pin,text:'침목에 박힌 부분을 건드리지 않고, 옆에 드러나 있던 차축못만 줍는다.'}}),
    room(2,'옛 수레의 오르막','수레 오르막','hall','유리 바퀴 경사','옆으로 누운 수레 바퀴가 벽 쪽 수정에 붙었다. 발을 옮길 때마다 마른 가루가 또각거린다.','단단한 돌과 나중에 굳은 유리 줄기가 눈금처럼 나란히 보인다.',{sporePath:true,manaLoad:1}),
    room(3,'펠트를 친 잔돌 쉼터','방진 펠트 쉼터','hall','방진 쉼터','옛 채굴 초소 안쪽에서 방진 펠트가 차가운 기운을 막는다.','벽의 수정결이 여기서 한 번 끊기고, 펠트 밖 돌턱에 마른 결정 가루가 모였다.',
      {sporePath:true,manaLoad:1,sporeShelter:true,gather:{...dust,spot:'펠트 밖 마른 돌턱',text:'지맥과 닿지 않는 마른 돌턱의 수정 가루만 종이에 받아 담는다.'}}),
    room(4,'유리 사다리 아래턱','유리 사다리','hall','깊은 수정층','옛 사다리의 마디마다 보랏빛 수정이 굳어 있다. 가장 깊은 마디는 낮게 울린다.','사다리 옆 돌 선반으로 돌아가면 굳은 발판을 건드리지 않아도 된다.',{sporePath:true,manaLoad:2}),
    room(5,'지맥 앞 굽은 갱목','굽은 갱목','boss','지맥 굽이','길 가운데 큰 유리등살쾡이가 굽은 갱목 틈에 몸을 누인다.','낮은 갱목 옆 평평한 돌로 내려가면 새끼가 숨은 쪽을 비켜 갈 수 있다.',{sporePath:true,manaLoad:2}),
    room(6,'첫 지맥이 솟은 자리','첫 지맥','end','첫 지맥 노두','비좁은 갱 끝에서 지맥이 위쪽 숲 흙으로 올라간 첫 흔적과 가느다란 빛이 만난다.','석맥은 열려 있다. 이미 바스라진 흙을 둘레에만 덮을 만큼의 낮은 턱이 있다.'),
  ],links:links(),
  foes:[
    foe('glass-mite','갱목 수정진드기',1,'굳은 나무에 붙어 진동이 올 때마다 발을 떤다','떨어져 눕힌 갱목 쪽으로 발을 옮기는 습성이 있다','발을 멈추고 떨어진 갱목 쪽을 비워 준다',{trait:'armor'}),
    foe('spore-wing','수레포자 날개박쥐',2,'기운 바퀴 아래 마른 균사에 날개를 걸고 있다','바람이 잠잠한 수레 바닥을 찾아 내려간다','수레 바닥의 마른 자리를 비워 둔다',{trait:'airborne'}),
    foe('ladder-lizard','사다리돌 유리도마뱀',4,'굳은 가로대를 끼고 옆턱을 오간다','마른 돌에 턱을 얹고 한동안 움직이지 않는다','옆 선반을 내주고 가로대 바깥으로 비켜 선다',{trait:'elusive'}),
  ],
  boss:{id:'glasscat',name:'큰 유리등살쾡이',room:5,trait:'elusive',habit:'새끼가 숨은 갱목과 열린 지맥 앞을 번갈아 본다',
    clue:'평평한 돌 쪽에 조용히 공간을 내 주면 갱목 안에 있던 새끼에게 먼저 돌아간다',answer:'평평한 돌 쪽을 비우고 갱목에서 물러선다',
    resolution:'유리등살쾡이는 평평한 돌을 밟아 새끼가 숨은 터로 돌아간다. 마른 흙이 조금 쌓인 낮은 턱까지 갈 수 있다.',
    blockText:'유리등살쾡이가 낮은 갱목과 지맥 사이를 가린다. 옆길을 내 주거나 전투로 지나야 한다.',loot:glass},
  end:{room:6,image:'./assets/outer-dungeon/n1-first-seam.webp',imageAlt:'유리로 굳은 오래된 갱도와 마른 흙을 두른 열린 지맥.',
    scene:'맨 처음 지맥이 지표로 솟은 자리를 살핀다. 갈라진 곳은 열린 채로 두고 노출된 테두리에만 마른 흙을 얇게 덮는다.',
    chronicle:'야르나의 옛 수정 갱도에서 지맥이 처음 솟은 자리를 보았다. 둘레에 마른 흙을 얹고 지맥은 열린 채로 두었다.',
    keepsake:survey,keepsakeText:'약초꾼이 농부와 채굴단 모두에게 보여 줄 관찰도를 베껴 한 장 건넨다. 흙을 다시 살펴본 뒤 출입 범위를 마을에서 정하기로 한다.'},
  deeds:{boss:'유리등살쾡이가 있던 낮은 갱목을 지나갔다',end:'첫 지맥 노두를 찾아 가장자리에 마른 흙을 덮었다'},
  hospitality:{district:'yarna.glassmine',earned:'end',welcome:'약초꾼은 마른 흙을 얹은 범위를 새로 표시한다. 채굴단과 농부는 그 자리와 농지 쪽에서 잰 자국을 함께 보고 출입 범위를 논의한다.'},
  enterText:'약초꾼이 방울 실을 건네고 펠트 막을 젖힌다. 멀미가 어지럽기 전에 외투를 여미거나 안쪽 방진 쉼터에서 쉬라고 한다.',
  leaveText:'펠트 막을 들어 갱구 바깥으로 돌아와 숲의 맑은 공기를 들이마신다.',
};

const depot={
  ...common,id:'n2',code:'N2',town:'belgora',gate:'belgora.oldsluice',name:'첫 운하 아래 인형 창고',
  fullName:'벨고라 첫 운하 아래 인형 창고',gateName:'첫 수문 점검 계단',tone:'canal',
  summary:'구세대 우편 인형의 처분을 두고 다투는 벨고라. 첫 운하관 아래로 내려가 아직 편지를 나르는 인형을 찾는다.',
  needs:{event:'old-courier-hearing',label:'수문지기와 우편 수리공에게 인형 이야기를 들었다',
    reason:'첫 수문 점검 계단에서 수문지기와 우편 수리공의 이야기를 먼저 들어 줘.'},
  rule:{id:'canal',name:'운하 불빛',icon:'moon',max:1,start:1,creditGain:0,surfaceMinutes:30,
    law:'00:00~05:00에 운하가 보랏빛으로 바뀐다. 마력 공격과 마나를 쓰는 전투 스킬, 수문 마법은 잠기고 태엽을 감으면 길을 열 수 있다.',
    lines:[['minus','자정~05:00 보랏빛 통금 · 마력 공격과 마법 스킬 제한'],
      ['plus','보랏빛에는 손으로 태엽을 감아 수문을 연다 · 15분'],
      ['plus','평상시에는 운하 불빛을 빌려 수문을 열 수도 있다 · 5분']]},
  rooms:[
    room(0,'첫 수문 점검 계단','수문 점검 계단','gate','낡은 운하 어귀','새 운하 아래로 잠긴 첫 수문의 좁은 점검 계단이 드러난다.','계단 밑 수면에는 지금 흐르는 운하 불빛이 희미하게 비친다.'),
    room(1,'물 빠진 첫 운하관','첫 운하관','hall','물때 묻은 관','운하가 옮겨 간 뒤 낮게 남은 물이 오래된 구리 관을 따라 흐른다.','첫 수문 틀 밑에 물에 씻겨 매끈해진 리벳 하나가 놓여 있다.',
      {loot:{item:latch,text:'수문에 박힌 부분은 건드리지 않고 바닥에 빠져 있던 리벳 하나를 줍는다.'}}),
    room(2,'느린 첫 수문','첫 수문','hall','수문 태엽','수문 한쪽에 구리 태엽과 물빛을 받는 얕은 작동판이 함께 붙어 있다.','손잡이를 여러 번 돌리면 불빛 없이도 수문 작동판이 움직인다.',{clockwork:true}),
    room(3,'우편 인형의 낡은 수리대','인형 수리대','hall','옛 정비 창고','낮은 수리대와 빈 인형 거치대가 첫 운하 벽을 따라 이어진다.','아직 지난달에 다듬은 듯 밝은 놋쇠 줄밥이 수리대 끝에 남았다.',
      {gather:{...gear,spot:'수리대 가장자리',text:'다시 쓸 수 있게 칸에 담아 둔 톱니와 떨어진 줄밥을 구분해 놋쇠 조각을 챙긴다.'}}),
    room(4,'배달길 분류 격자','분류 격자','hall','두 번째 태엽','편지 선반 아래 오래된 격자문이 인형의 순회 길을 가른다.','문 뒤에 있는 오래된 손 태엽은 물빛 작동판과 떨어져 있다.',{clockwork:true}),
    room(5,'반품 꾸러미 마루','꾸러미 마루','boss','반품 검수 마루','오래된 반품 검수 인형이 빈 나무 통을 안고 문턱 앞을 오간다.','되돌아온 빈 우편 통을 내려놓을 낮은 받침대가 바퀴 자국 바깥에 있다.'),
    room(6,'첫 우편 인형이 도는 자리','첫 인형 순회로','end','낡은 순회로','닳아 반들반들해진 둥근 마루를 첫 우편 인형이 느리게 돈다. 닫힌 편지 한 통이 양손에 놓여 있다.','한 바퀴마다 인형은 같은 창구 앞에서 멈춘다. 종이 봉인에는 손을 대지 않는다.'),
  ],links:links(),
  foes:[
    foe('canal-scraper','운하 긁개 인형',1,'물때를 긁으며 옛 운하관 한쪽을 지킨다','돌무더기를 만나면 벽면 청소부터 다시 시작한다','벽면의 돌무더기 앞을 비워 준다',{trait:'armor'}),
    foe('sluice-fly','수문 황동날개',2,'수문 눈금 가까이 구리 날개를 떨고 있다','회전 바퀴가 놓인 높이 위로 돌아간다','바퀴 위쪽을 비우고 낮은 돌턱으로 물러선다',{trait:'airborne'}),
    foe('stamp-sorter','소인 분류 인형',4,'빈 소인대를 밀며 격자 앞을 빙빙 돈다','나무 칸이 비면 소인대를 그쪽에 돌려놓는다','나무 칸 안의 빈 발판을 내 준다',{trait:'elusive'}),
  ],
  boss:{id:'return-sorter',name:'첫 운하 반품 검수 인형',room:5,trait:'armor',
    habit:'오래된 반품 통을 놓을 곳을 찾으며 순회 문턱을 되풀이해 돌아본다',
    clue:'빈 통을 둘 낮은 받침대를 비우면 오래된 반품 절차대로 자리를 옮긴다',answer:'빈 우편 통 받침대를 비워 주고 순회길에서 비킨다',
    resolution:'검수 인형이 통을 받침대에 내려놓고 뚜껑 손잡이를 정리한다. 순회 창구로 가는 길이 열린다.',
    blockText:'반품 검수 인형이 순회 창구 앞에 있다. 일할 자리를 마련하거나 전투로 지나야 한다.',loot:brass},
  end:{room:6,image:'./assets/outer-dungeon/n2-sealed-letter.webp',imageAlt:'첫 운하 아래, 낡은 황동 우편 인형이 봉한 편지 한 통을 들고 선 모습.',
    scene:'가장 오래된 우편 인형은 봉한 편지 한 통을 든 채 창구와 마루를 돈다. 편지 봉인은 그대로 두고 순회한 길만 옮겨 적는다.',
    chronicle:'벨고라 첫 운하 아래에서 가장 오래된 우편 인형이 봉한 편지를 들고 도는 길을 기록했다. 편지는 열지 않았다.',
    keepsake:circuit,keepsakeText:'수리공이 순회도를 베껴 건넨다. 인형을 보존할지 폐기할지 논의하는 사람들에게는 순회도와 봉인을 지킨 사실을 전한다.'},
  deeds:{boss:'반품 검수 인형의 순회 문턱을 지나갔다',end:'가장 오래된 우편 인형의 순회와 봉한 편지를 확인했다'},
  hospitality:{district:'belgora.oldsluice',earned:'end',welcome:'수문지기와 우편 수리공이 첫 순회도를 의회에 보낸다. 편지는 인형에게 봉인된 채 남았고 보존 여부는 회합에서 정한다.'},
  enterText:'수문지기가 운하 불빛을 보는 창과 손 태엽을 알려 준다. 보랏빛이 돌면 마력 사용을 멈추고 그때부터 태엽을 손으로 감는다.',
  leaveText:'반쯤 잠긴 계단을 올라 첫 수문의 구리 난간 밖에서 수리공을 만난다.',
};

export const NEVRA_DUNGEONS=[mine,depot];