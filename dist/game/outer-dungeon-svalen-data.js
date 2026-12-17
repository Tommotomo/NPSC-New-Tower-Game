// 스발렌. 두 바깥 의뢰는 출발한 마을까지 돌아가야 정산한다.
import {dungeonMaterial as material,dungeonKeepsake as keepsake,dungeonRoom as room,dungeonLinks as links,
  dungeonCommon as common,dungeonFoe as foe} from './outer-dungeon-content.js';

export const ICE_POST={quest:'ice-post-survey',commission:'ice-post-commission',warden:'ice-post-warden',report:'ice-post-report'};
export const TIDE_ARCHIVE={quest:'tide-archive-loan',commission:'tide-archive-commission',warden:'tide-archive-warden',
  loanReport:'tide-archive-loan-report',keepReport:'tide-archive-keep-report'};

const buckle=material('item.os1.frost-buckle','역참 썰매의 얼음 버클','비어 있는 옛 썰매 가죽띠에서 떨어진 얼음 낀 버클.',8);
const nail=material('item.os1.sled-pin','역참 썰매 못','썰매 창고 바닥에 빠져 있던 짧고 넓은 못.');
const wax=material('item.os1.post-wax','얼음받이의 봉랍 조각','아무 자루에도 붙어 있지 않은 표식 없는 봉랍 조각.');
const sketch=keepsake('item.os1.relay-door-sketch','북빙해 역참 문 스케치','마지막 역참 문과 하늘빛, 살핀 얼음 자리를 적어 둔 방수 스케치.');

const band=material('item.os2.copper-bookband','옛 서가의 구리 책등띠','서가의 빈 받침판에서 오래전에 떨어진 구리 책등 장식.',8);
const hook=material('item.os2.shelf-hook','물받이 서가 고리','말라 있는 서가 받침 아래에서 주운 구리 고리.');
const flakes=material('item.os2.salt-cedar','삼나무 선반의 떨어진 결','물때가 지나간 돌받침에서 주운 얇고 마른 삼나무 조각.');
const mark=keepsake('item.os2.slot-mark','밀물 서고 열람 표식','깊은 선반의 해안 지도와 항해기 열람을 확인해 준 사서의 표식.');
export const VOYAGE_BOOK={...keepsake('item.os2.loaned-voyage-book','봉한 희귀 항해기 원본','보크홀름 사서가 몬트페트라에 보낼 수 있도록 방수갑에 봉한 원본.'),category:'의뢰품',subcategory:'맡은 물건'};

export const SVALEN_DUNGEON_ITEMS=[buckle,nail,wax,sketch,band,hook,flakes,mark,VOYAGE_BOOK];

const relay={
  ...common,id:'s1',code:'S1',town:'turna',gate:'turna.frozenrelay',name:'얼음 아래 옛 역참',
  fullName:'투르나 얼음 아래 옛 역참',gateName:'빙로 매듭 초소',tone:'ice',
  summary:'칼리스카 약재상의 주문을 받고 투르나 옛 우편길을 조사한다. 쇠막대로 얼음 두께를 확인해 북빙해 쪽 마지막 문까지 간다.',
  needs:{event:ICE_POST.warden,quest:ICE_POST.quest,label:'칼리스카 의뢰를 맡고 투르나 우편대의 안내를 들었다',
    reason:'네브라 칼리스카 약재상의 의뢰를 맡고 투르나의 썰매 우편대에게 옛 빙로를 물어 줘.'},
  rule:{id:'ice',name:'얼음 두께',icon:'target',max:1,start:1,creditGain:0,surfaceMinutes:30,
    law:'쇠막대로 세 번 두드리면 5분을 써 오늘의 두께를 읽는다. 얇은 얼음을 바로 건너면 어귀로 밀려나고, 가장자리 줄을 잡으면 돌아갈 수 있다.',
    surfaceReceipt:'얇은 얼음이 꺼져 구명줄을 잡고 역참 어귀로 밀려났다',
    surfaceText:'막 밟으려던 얼음 가장자리가 낮게 울며 내려앉는다. 초소에서 잡아 둔 구명줄을 따라 타고 역참 어귀까지 돌아온다.',
    lines:[['plus','쇠막대로 세 번 두드리기 · 5분 · 오늘의 얼음 두께 확인'],
      ['minus','확인 없이 바로 건너면 10분 · 얇은 얼음이면 30분을 더 써 어귀로 철수'],
      ['plus','얇은 것을 확인한 길은 가장자리 줄로 우회 · 20분']]},
  rooms:[
    room(0,'빙로 매듭 초소','빙로 초소','gate','구명줄 초소','나무 말뚝이 줄지어 서 있는 서늘한 어귀. 마지막 말뚝 앞에 쇠막대와 구명줄이 놓였다.','썰매꾼은 쇠막대 소리가 꺼지는 자리와 또렷한 자리를 가려 듣는다.'),
    room(1,'반쯤 얼어붙은 썰매 창고','썰매 창고','hall','얼음 속 창고','오래된 썰매 차체 쪽이 눈 밖으로 조금 드러나 있다.','쓰지 않은 옛 썰매 못 하나가 판자 아래 떨어져 있다.',
      {loot:{item:nail,text:'썰매 판자를 뜯지 않고 바닥에 이미 빠져 있던 못을 챙긴다.'}}),
    room(2,'우편 자루 선반','우편 자루 선반','hall','동결된 선반','빳빳하게 굳은 빈 우편 자루가 낮은 선반에 걸려 있다.','옛 자루 아래 떨어져 얼었던 봉랍 조각만 가장자리 돌턱 위로 녹아 나왔다.',
      {gather:{...wax,spot:'우편 선반 바깥 돌턱',text:'자루에 붙지 않은 봉랍 조각만 방수 종이 위에 받는다.'}}),
    room(3,'순록 뿔 가문 기둥','순록 뿔 기둥','hall','표식 기둥','기울어진 통나무 벽에서 옛 우편 가문의 순록 뿔이 고개를 내민다.','가문 표식 아래 다른 얼음층과 겹치는 오래된 줄 자국이 보인다.'),
    room(4,'바람 잠긴 중간 역참','중간 역참','hall','빙로 쉼칸','바람이 들지 않는 낮은 통나무 방 양끝으로 얼음이 굳어 있다.','새끼 발자국 바깥에서 구명줄이 마지막 우편 문을 향한다.'),
    room(5,'마지막 우편 마루','우편 마루','boss','북빙해 문턱','덩치 큰 빙로바다표범이 통나무 마루 앞으로 올라와 얼음 바람을 가린다.','바깥 얼음 미끄럼턱이 비면 물가로 돌아갈 수 있는 자리다.'),
    room(6,'북빙해 쪽 마지막 역참 문','마지막 역참 문','end','얼음 바다 문','통나무 문틀 너머 얼음 바다와 네브라 쪽에서 번지는 낮은 하늘빛이 보인다.','오래된 빙로가 향한 쪽과 올해 얼음이 꺼진 구간을 함께 눈으로 표시한다.'),
  ],
  links:links().map(link=>({...link,ice:link.from===1 || link.from===3 ? 'thin' : 'solid'})),
  foes:[
    foe('snow-marten','창고눈 담비',1,'빈 썰매 휘장 틈에서 눈가루를 털어 낸다','휘장이 열린 쪽으로 몸을 먼저 빼는 버릇이 있다','휘장 앞을 비우고 바깥쪽 판자에 올라선다',{trait:'elusive'}),
    foe('sack-mouse','서리털 우편쥐',2,'굳은 자루 뒤에 숨었다가 끈을 조금씩 당긴다','가장 아래 선반과 벽 사이의 볏짚에 기대 쉰다','볏짚 선반 쪽을 비워 자루를 지나간다',{trait:'elusive'}),
    foe('frost-owl','빙벽 회색올빼미',4,'문지방 바깥 높은 통나무에서 날개를 편다','물가 개방부 쪽 바람이 뚫리면 먼저 그쪽으로 난다','바람이 빠지는 쪽을 남기고 기둥 뒤로 들어간다',{trait:'airborne'}),
  ],
  boss:{id:'relay-seal',name:'큰 빙로바다표범',room:5,trait:'charge',habit:'마루 끝에서 물가로 내려갈 빈 길을 살핀다',
    clue:'새끼 쪽에서 비켜 얼음 미끄럼턱을 열어 주면 낮은 물가로 미끄러져 간다',answer:'가까운 얼음턱을 비워 물가로 돌아갈 길을 내 준다',
    resolution:'큰 표범이 빈 미끄럼턱으로 물러난다. 북빙해 쪽 마지막 우편 문까지 마루가 이어진다.',
    blockText:'큰 빙로바다표범이 북빙해 문턱을 지킨다. 물가 길을 열어 주거나 전투를 마쳐야 한다.',loot:buckle},
  end:{room:6,image:'./assets/outer-dungeon/s1-northern-relay.webp',imageAlt:'얼음에 잠긴 통나무 역참 문 너머로 번지는 북빙해의 하늘빛.',
    scene:'북빙해 쪽 마지막 역참 문에서 네브라 하늘빛을 본다. 옛 문이 이어지는 방향과 지금 우회해야 하는 얼음 자리를 함께 표시한다.',
    chronicle:'투르나의 얼음 아래 옛 역참을 지나 북빙해 쪽 문을 확인했다. 네브라 하늘빛과 얇아진 얼음 구간을 기록했다.',
    keepsake:sketch,keepsakeText:'썰매 우편대가 북빙해 문과 얼음 두께를 적은 스케치를 마른 가죽에 끼워 준다. 약재상에게는 짐 썰매를 바로 보내기 어려운 구간까지 전해 달라고 한다.'},
  deeds:{boss:'마지막 우편 마루를 지나 북빙해 문 쪽 길을 열었다',end:'북빙해 쪽 마지막 역참 문과 얇아진 구간을 기록했다'},
  hospitality:{district:'turna.frozenrelay',earned:'end',welcome:'썰매꾼들은 얇은 얼음에 줄 표식을 하나 더 친다. 급한 약재 자루를 옮기는 방법은 칼리스카에 길 상태를 먼저 보고한 뒤 정한다.'},
  enterText:'썰매 우편대가 쇠막대와 구명줄을 건네고 세 번 두드리는 간격을 짚어 준다.',
  leaveText:'어귀 구명줄의 굵은 매듭을 짚고 빙로 초소 위로 돌아온다.',
};

const archive={
  ...common,id:'s2',code:'S2',town:'bokholm',gate:'bokholm.tidestacks',name:'밀물 서고',
  fullName:'보크홀름 밀물 서고',gateName:'아래 서고 방수문',tone:'damp',
  summary:'몬트페트라가 빌려 달라고 한 항해기 원본을 찾으러 바닷물이 드나드는 아래 서고에 간다. 책과 기록이 젖지 않도록 습기와 소리를 관리한다.',
  needs:{event:TIDE_ARCHIVE.warden,quest:TIDE_ARCHIVE.quest,label:'몬트페트라 의뢰를 맡고 아래 서고 열람을 허락받았다',
    reason:'몬트페트라 학자 사절의 의뢰를 맡고 보크홀름 사서에게 아래 서고 열람을 허락받아 줘.'},
  tide:{ebb:[[6*60,10*60],[18*60,22*60]]},
  rule:{id:'damp',name:'습기',icon:'wave',max:6,limit:6,start:0,creditGain:0,surfaceMinutes:30,cedar:'item.town.trade-cedartag',
    law:'물에 잠긴 아래 칸을 지나면 습기가 오른다. 6이 되면 책과 기록이 젖어 어귀로 철수한다. 큰 소리를 내면 주변 일반종이 깬다.',
    ebbNote:'낮은 칸에서 물이 빠져 돌아다닐 수 있다.',floodNote:'아래 서고의 낮은 칸이 잠겨 지나면 습기가 오른다.',
    surfaceReceipt:'습기가 가득 차 책과 기록이 젖었다. 서고 어귀로 철수했다',
    surfaceText:'책등과 기록 종이에 물방울이 맺힌다. 사서의 안내줄을 잡고 방수문 밖 선반까지 돌아가 젖은 종이를 편다.',
    lines:[['minus','습기 0 → 6 · 밀물에 잠긴 아래 칸에서 상승 · 6이면 서고 어귀로 철수'],
      ['plus','서고 삼나무 제습 목패를 걸어 습기를 낮춘다'],
      ['plus','썰물 06:00~10:00 · 18:00~22:00'],
      ['minus','큰 소리로 급히 지나면 잠든 일반종이 깬다 · 조용히 지나면 15분']]},
  rooms:[
    room(0,'아래 서고 방수문','방수문','gate','방수 어귀','해안 동굴 쪽 서고 문에 두꺼운 물받이 천이 씌워져 있다.','젖은 기록을 펼쳐 말릴 수 있는 마른 천과 낮은 선반이 있다.'),
    room(1,'반쯤 잠긴 서가 입구','서가 입구','hall','물때 서가','해안 돌을 깎아 만든 첫 서가에 오래된 물때 선이 걸려 있다.','침수선 위 돌턱에 빈 서가 고리가 떨어져 있다.',
      {floodLoad:1,quietPassage:true,loot:{item:hook,text:'책을 올리는 선반은 건드리지 않고 돌턱에 떨어진 고리만 챙긴다.'}}),
    room(2,'낮은 파도 홈','파도 홈','hall','낮은 물칸','바다와 이어진 쪽의 틈으로 가늘게 드나든 파도가 낮은 돌 홈을 씻는다.','밀물에는 바깥 홈까지 물이 차고 썰물에는 가운데 받침돌이 마른다.',{floodLoad:2}),
    room(3,'삼나무 발판 옛 책칸','삼나무 책칸','hall','옛 제본 칸','삼나무 받침이 옛 해안 동굴의 낮은 서가를 받치고 있다.','돌받침 가장자리에는 서가에서 저절로 떨어진 마른 나뭇결이 모여 있다.',
      {floodLoad:2,quietPassage:true,gather:{...flakes,spot:'돌받침 가장자리',text:'책과 선반을 건드리지 않고 이미 떨어져 있던 나뭇결을 담는다.'}}),
    room(4,'서가를 잇는 목재 사잇문','목재 사잇문','hall','물받이 사잇문','오래된 목재 문짝이 짧게 꺾인 창고와 아래 열람 선반을 가른다.','빗장을 받치면서 움직이면 문짝이 돌기둥에 부딪치지 않는다.',{floodLoad:2,quietPassage:true}),
    room(5,'깊은 서가 앞 보존 마루','보존 마루','boss','깊은 서가 문턱','오래된 서가를 지키는 큰 흰돌잠수게가 튼튼한 선반과 젖은 턱 사이에 앉아 있다.','한쪽 물턱을 비우면 게가 물이 드나드는 홈 쪽으로 움직일 자리가 난다.',{floodLoad:1}),
    room(6,'옛 해안 지도의 깊은 선반','해안 지도 선반','end','가장 깊은 선반','탑이 세워지기 전 해안 지도가 물이 닿지 않는 높은 틀 위에 펴져 있고, 찾던 항해기는 곁 선반의 마른 갑에 남았다.','종문성 자리에 그려진 원형 분지와 해안선을 눈으로만 따라간다.'),
  ],links:links(),
  foes:[
    foe('stack-mouse','서고털 물쥐',1,'빈 서가 벽돌 뒤에 동그랗게 몸을 만다','서가 아래 빈 물턱을 따라 밖으로 나간다','서가 아래 빈 물턱을 열린 채로 두고 옆으로 선다',{trait:'elusive',sleeping:true}),
    foe('cedar-moth','삼나무 회색나방',3,'얇은 목패 그림자에 날개를 접고 멈춰 있다','길게 비워 둔 서가 틈 아래로 날개를 모은다','나무 발판을 밟지 않고 서가 틈을 비워 준다',{trait:'airborne',sleeping:true}),
    foe('door-crab','사잇문 조개게',4,'닫힌 문 아래 바닷물 홈에 입구를 향해 몸을 둔다','가느다란 돌 홈으로 물이 움직이면 그쪽으로 물러선다','조용히 문 아래 물홈을 열어 조개게가 물러나게 한다',{trait:'armor',sleeping:true}),
  ],
  boss:{id:'shelf-keeper',name:'큰 흰돌잠수게',room:5,trait:'armor',habit:'책을 지탱하는 높은 틀 곁에서 물이 드나드는 쪽을 본다',
    clue:'한쪽 물턱 사이가 조용히 열리면 높은 선반에서 내려가 물홈으로 간다',answer:'책에서 손을 떼고 조용히 낮은 물턱을 비워 준다',
    resolution:'흰돌잠수게가 빈 물턱으로 느리게 내려가 선반 앞으로 길이 난다. 항해기와 해안 지도가 그대로 드러난다.',
    blockText:'큰 흰돌잠수게가 해안 지도 선반으로 가는 길을 가린다. 물턱을 비우거나 전투로 통과해야 한다.',loot:band},
  end:{room:6,image:'./assets/outer-dungeon/s2-coast-chart.webp',imageAlt:'해안 동굴 깊은 서가, 물이 닿지 않는 옛 선반에 펼쳐진 해안 지도.',
    scene:'가장 깊은 선반에서 옛 해안 지도와 원형 분지의 선을 눈으로 확인한다. 곁의 희귀 항해기는 사서와 정한 조건으로 몬트페트라에 답한다.',
    chronicle:'보크홀름 밀물 서고의 가장 깊은 선반에서 탑이 세워지기 전 해안 지도와 원형 분지를 열람했다.',
    choiceHint:'몬트페트라에 전할 항해기 답을 정한다',
    choices:[
      {id:'loan',label:'반납 약속을 적고 항해기 원본을 빌려준다',text:'사서가 대여 장부에 빌릴 기간과 반납 조건을 적는다. 해안 지도는 깊은 선반에 두고 항해기 원본만 따로 방수갑에 넣는다.',
        chronicle:'항해기 원본을 기한을 정해 몬트페트라에 빌려주기로 했다.',
        returnText:'사서가 항해기 방수갑을 묶고 반납 약속을 함께 확인한다.',cargo:VOYAGE_BOOK},
      {id:'keep',label:'항해기 원본은 서고에 두고 열람 답신을 보낸다',text:'사서가 항해기 원본을 마른 갑에 닫아 두고 몬트페트라 사절에게 보낼 열람 안내를 적는다.',
        chronicle:'항해기 원본은 보크홀름에 두고 몬트페트라에 현지 열람 답신을 전하기로 했다.',
        returnText:'사서가 봉한 열람 답신을 건넨다. 돌아가서 현지 열람 절차를 전하면 된다.'},
    ],
    keepsake:mark,keepsakeText:'사서가 항해기와 해안 지도를 열람한 자리만 적은 목제 확인 표식을 건넨다.'},
  deeds:{boss:'흰돌잠수게가 지키던 깊은 서가 앞을 지나갔다',end:'탑이 세워지기 전 해안 지도를 열람했다'},
  hospitality:{district:'bokholm.tidestacks',earned:'end',welcome:'사서는 해안 지도 앞에 작은 색 리본을 걸어 조용히 열람할 자리를 표시한다. 몬트페트라로 보낼 답도 장부에 함께 정리한다.'},
  enterText:'사서가 삼나무 목패와 물높이 표시를 가리킨다. 서가를 지날 땐 사잇문을 받치고 눈 밟는 소리만 내 달라고 한다.',
  leaveText:'방수문을 닫고 서가에서 챙긴 기록을 마른 천 위에 놓는다.',
};

export const SVALEN_DUNGEONS=[relay,archive];