// 아르데나. 도시록의 분화구 수온과 유황 채취 갈등에서 이어진다.
import {dungeonMaterial as material,dungeonKeepsake as keepsake,dungeonRoom as room,dungeonLinks as links,
  dungeonCommon as common,dungeonFoe as foe} from './outer-dungeon-content.js';

const tile=material('item.oa1.bath-tile','옛 욕장의 물결 기와','공화국 이전 목욕탕의 물결무늬가 남은 기와 조각.',8);
const hook=material('item.oa1.linen-hook','탈의 회랑의 놋고리','옛 욕장 벽의 옷걸이에서 떨어진, 물에 오래 씻긴 놋고리.');
const pumice=material('item.oa1.vent-pumice','욕장 홈의 회백 부석','김이 닿는 홈에 떨어져 있던 회백색 부석 조각.');
const reading=keepsake('item.oa1.vent-reading','깊은 김 구멍 수온표 사본','가장 깊은 김 구멍에서 관측한 수온만을 기록한 표의 사본.');

const glaze=material('item.oa2.kiln-glaze','옛 가마의 청회 유약편','식은 가마 받침에서 떨어진 청회색 유약 조각. 배합을 읽을 단서는 남아 있지 않다.',8);
const rest=material('item.oa2.kiln-spacer','가마의 삼발 받침','도기가 맞붙지 않도록 옛 도공들이 괴어 두던 작은 흙받침.');
const clay=material('item.oa2.glaze-clay','식은 유약흙','옛 작업대 밑에서 건진 회갈색 유약 재료 표본.');
const tag=keepsake('item.oa2.kiln-tag','빛 바랜 가마표','옛 가마의 자리 번호만 남은 도편. 가문의 이름도 유약 배합도 읽히지 않는다.');

export const ARDENA_DUNGEON_ITEMS=[tile,hook,pumice,reading,glaze,rest,clay,tag];

const baths={
  ...common,id:'a1',code:'A1',town:'roccava',gate:'roccava.lowerbaths',name:'가라앉은 옛 욕장 거리',
  fullName:'로카바 가라앉은 옛 욕장 거리',gateName:'하부 욕장 배수문',tone:'steam',
  summary:'분화구 호수 아래로 가라앉은 공화국 이전 욕장 거리. 오래된 탈의 회랑을 지나, 가장 깊은 김 구멍의 수온을 보러 간다.',
  needs:{event:'caldera-two-degrees',label:'관측공과 욕장 주인에게 수온 이야기를 들었다',reason:'관측공과 욕장 주인에게 분화구 호수 수온이 오른 이야기를 먼저 들어 줘.'},
  rule:{id:'steam',name:'김',icon:'mist',max:6,start:0,limit:6,creditGain:0,surfaceMinutes:30,
    surfaceReceipt:'김이 차서 관측공의 안내를 따라 배수문 어귀로 돌아왔다',
    surfaceText:'물가와 바닥의 경계가 하얗게 사라진다. 관측공이 바깥에서 보낸 안내 신호에 맞춰 난간을 더듬어 배수문 어귀로 돌아온다.',
    lines:[['minus','줄이 없는 김 구멍 방에 들어서면 김 +1 · 물가 갈림은 +2'],
      ['plus','높이 줄을 매면 15분 · 김 −1, 살필 수 있고 다시 지날 때 김이 오르지 않는다'],
      ['minus','김 6이 되면 획득품을 지닌 채 어귀로 돌아간다 · 30분']]},
  rooms:[
    room(0,'하부 욕장 배수문','배수문','gate','호숫가 어귀','관측공이 물눈금 자를 접어 건네고 배수문 안의 돌턱을 가리킨다.','오래된 문 밑으로 호수 물이 낮게 오가고 높은 벽턱은 아직 마른 곳이 있다.'),
    room(1,'비스듬한 탈의 회랑','탈의 회랑','hall','옷걸이 회랑','벽의 옷걸이가 비스듬히 남고 발밑의 돌 타일에 물이 고여 있다.','떨어진 놋고리가 타일 틈에 있다. 벽에 남은 높은 못들은 줄을 매던 자리였다.',{loot:{item:hook,text:'타일 틈에서 이미 떨어져 있던 놋고리를 들어 올린다.'}}),
    room(2,'첫 김 구멍','첫 김 구멍','hall','김 오르는 난간','갈라진 바닥 사이로 하얀 김이 솟아 난간 두 칸이 자꾸 보였다 사라진다.','김이 빠지는 난간 끝에서 물결무늬 타일과 다음 욕장으로 꺾이는 바닥선을 본다.',{steam:true}),
    room(3,'두 탈의실 갈림','탈의실 갈림','fork','갈림','굽은 벽턱과 오래된 욕탕 가장자리를 따라 서로 다른 두 길이 이어진다.','욕탕 길의 높은 걸이 아래로 회백 부석이 모였다. 벽턱 쪽으로는 마른 돌을 골라 밟을 수 있다.',{steamRoute:'waterline',steamLoad:2,gather:{...pumice,route:'waterline',spot:'욕탕 돌홈',text:'물에 떠밀려 떨어진 회백 부석 한 알을 돌홈에서 건진다.'}}),
    room(4,'잠긴 큰탕의 돌턱','큰탕 돌턱','hall','큰탕 가장자리','옛 원형탕에 호수 물이 가득 차 있다. 물가 바로 위로 백 년 묵은 벽돌 난간이 이어진다.','사람들이 물길에 들어가기 전에 앉던 자리가 서로 같은 높이로 파였다.'),
    room(5,'수온 난간','수온 난간','boss','김이 빠지는 모서리','김 사이로 큰 온천도롱뇽이 난간을 막고 몸을 말았다. 높은 걸이 위로 물방울이 떨어진다.','돌홈 끝에서 도롱뇽이 드나드는 물길과, 반대쪽 김이 빠지는 좁은 선반이 갈라진다.',{steam:true}),
    room(6,'가장 깊은 김 구멍','깊은 김 구멍','end','측정 선반','수온 자를 내릴 수 있는 마른 선반에 멈춘다. 앞의 깊은 구멍은 호수 물 아래서 김을 밀어 올린다.','관측공이 표시해 준 깊이에 수온 자를 내리고 눈금이 멈춘 곳을 적는다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'wall-walk',label:'높은 벽턱을 따라',route:'wall-walk',note:'김이 덜 드는 마른 턱'},
    {...link,key:'waterline',label:'물가의 낮은 길을 따라',route:'waterline',note:'김에 가리는 옛 욕탕'},
  ]:[link]),
  foes:[
    foe('linen-crab','놋고리를 끄는 욕장 돌게',1,'물 고인 돌틈에서 빈 고리를 집게로 끌고 다닌다','그늘이 드는 홈을 지나갈 때만 집게를 내린다','벗겨진 타일 아래에 그늘을 만든다',{trait:'armor'}),
    foe('steam-midge','김물결 각다귀 떼',3,'욕탕 끝에서 김이 오를 때 떼지어 난다','어두운 건넘돌을 벗어나지 않고 낮은 물결만 따른다','물가 쪽 천을 적셔 각다귀를 반대편으로 유인한다',{route:'waterline',trait:'airborne'}),
    foe('pumice-snail','부석 등에 진 물달팽이',4,'등에 박힌 부석을 기울여 돌턱 한 줄을 가로지른다','흐르는 물이 끊기면 탕의 안쪽 깊은 자리로 돌아간다','바닥의 얕은 물홈을 비켜 말린 돌길로 돈다',{trait:'elusive'}),
  ],
  boss:{id:'salamander',name:'늙은 온천도롱뇽',room:5,trait:'armor',
    habit:'따뜻한 난간과 물 속 돌홈을 돌아가며 큰 몸을 말린다',clue:'높은 줄을 따라 옆 턱으로 돌아서면 물 속 돌홈 쪽에 빈 길이 난다',
    answer:'높은 줄을 따라 돌아 물 속 돌홈을 비워 준다',requiresAnchor:true,anchorBlocked:'김에 가린 수온 난간에 줄부터 매어 줘.',
    resolution:'기척이 난 방향과 반대쪽으로 도롱뇽이 몸을 돌린다. 비워 둔 돌홈으로 들어가자 측정 선반까지 얕은 길이 드러난다.',
    blockText:'늙은 온천도롱뇽이 측정 선반 앞을 막고 있다. 물 속 돌홈을 내 주거나 전투로 비켜야 한다.',loot:tile},
  end:{room:6,image:'./assets/outer-dungeon/a1-deep-vent.webp',imageAlt:'가라앉은 돌 욕장과 가장 깊은 틈에서 솟는 김이 보이는 호수 안쪽 선반.',
    scene:'김이 솟는 가장 깊은 구멍 앞에서 수온을 읽고, 눈금과 측정 시각만 적는다.',
    chronicle:'로카바 옛 하부 욕장 거리 가장 깊은 김 구멍 앞에서 수온을 쟀다. 측정 시각과 수온을 장부에 옮겼다.',
    keepsake:reading,keepsakeText:'관측공은 값을 지상 기록과 나란히 놓고 사본 한 장을 준다. 욕장 주인에게도 같은 수온을 전한다.'},
  deeds:{boss:'수온 난간의 늙은 도롱뇽을 지나갔다',end:'가장 깊은 김 구멍의 수온을 기록했다'},
  hospitality:{district:'roccava.lowerbaths',earned:'end',welcome:'배수문에 두 사람이 읽을 수 있도록 수온표가 걸렸다. 관측공은 다음 관측 날짜를 적고, 욕장 주인은 하부 계단에 징표를 붙이기로 한다.'},
  enterText:'관측공이 로카바 집들이 빨래줄을 매는 높이를 짚어 준다. 물 안개가 차면 같은 높이로 줄을 걸어 돌턱을 찾을 수 있다.',
  leaveText:'높은 돌홈을 따라 배수문으로 돌아온다. 관측공이 물에 젖은 장부를 받으려 두 손을 내민다.',
};

const kiln={
  ...common,id:'a2',code:'A2',town:'solfara',gate:'solfara.kilnflag',name:'식은 옛 가마굴',
  fullName:'솔파라 식은 옛 가마굴',gateName:'옛 가마 어귀 깃대',tone:'smoke',
  summary:'활화산 아래 오래전에 식은 가문 가마들. 깃발로 바람 방향을 읽고, 옛 작업터에 남은 유약 재료를 확인한다.',
  needs:{event:'sulfur-work-hearing',label:'의료 길드와 도공의 유황 채취 이야기를 들었다',reason:'의료 길드와 도공에게 유황 채취를 멈출지 두고 어떤 사정이 있는지 먼저 들어 줘.'},
  rule:{id:'smoke',name:'바람결',meterName:'숨참',icon:'wind',max:6,start:0,limit:6,creditGain:0,surfaceMinutes:30,
    redHours:[13,17],mask:'item.town.sulfur-mask',
    surfaceReceipt:'숨이 차서 가마굴 어귀의 깃대로 철수했다',
    surfaceText:'짙은 연기에 숨이 차자 가마지기가 불던 짧은 호각을 따라 어귀의 바람길로 돌아온다.',
    law:'붉은 깃발 때에는 입장하지 못한다. 연기 쪽 방을 지나면 숨참이 오르고 유황 차단 천 마스크를 지니면 한 칸 덜 오른다. 숨참 6이면 어귀로 돌아간다.',
    lines:[['minus','13:00~17:00 붉은 깃발 · 입장 불가'],['minus','연기가 드는 방에서 숨참 +1~2 · 붉은 깃발 동안 한 칸 추가'],
      ['plus','유황 차단 천 마스크를 지니면 이동마다 한 칸 덜 오르고 바람턱에서 숨을 고르면 두 칸 내려간다']]},
  rooms:[
    room(0,'가마 어귀 깃대','어귀 깃대','gate','깃대 아래','굴 어귀의 깃발과 빛바랜 이름패 아래로 내려가자 마른 가마 냄새가 난다.','깃대에서 뻗은 짧은 띠가 초입과 바깥의 바람 방향을 함께 보여 준다.'),
    room(1,'식은 연통방','식은 연통','hall','연기가 드는 방','식은 연통에 고원 쪽 연기가 가늘게 스며든다. 바닥에 엎어진 가마 받침들이 보인다.','깨지지 않은 삼발 받침이 재 아래 놓였다. 이 집에서는 도기를 포개지 않고 틈을 띄웠다.',{smokeLoad:1,loot:{item:rest,text:'재를 얇게 털어 낸 뒤 남아 있던 삼발 받침을 집어 든다.'}}),
    room(2,'가마 뒤 바람턱','바람턱','air','바람턱','굴 중간 돌턱에는 가는 바깥바람이 돈다. 위로 난 고리에는 가마 문패를 모아 달았다.','좁은 통풍 틈에서 연기가 바깥으로 빠져나가는 방향이 보인다.',{rest:true}),
    room(3,'두 가문의 통로','두 가마 갈림','fork','갈림','옛 작업대로 향하는 아래 홈과 통풍 틈 가까이 도는 키 높은 복도가 나란하다.','아래 작업대의 판자 밑에 마른 유약흙이 남았다. 위쪽 길은 연기를 피하기 쉽다.',{smokeRoute:'flue',smokeLoad:2,gather:{...clay,route:'flue',spot:'옛 작업대 아래',text:'바닥과 섞이지 않은 유약흙 한 몫을 재료 표본으로 담는다.'}}),
    room(4,'색 벽 사이 틈방','색 벽 틈방','air','색이 남은 바람턱','벽돌마다 다른 유약 자국이 묻어 있다. 가운데 벽틈에는 등불이 낮게 흔들리는 바람이 든다.','돌턱에는 다른 가문의 두 색을 섞지 않게 나눈 그릇 자리만 남았다.',{rest:true}),
    room(5,'재받이 굴','재받이 굴','boss','연기 드는 재받이','검은빛을 띤 큰 재등딱지가 마지막 가마 앞의 도기 받침을 가로막는다.','갈라진 재받이를 비켜 주면 딱지벌레가 숨어들 수 있는 빈 판 뒤 공간이 있다.',{smokeLoad:1}),
    room(6,'한 가문의 마지막 가마','마지막 가마','end','식은 가마','식은 가마에 손이 닿기 전 멈춘다. 입술께에만 오래된 청회색 유약이 굳어 있다.','청회색 가마의 배합표가 끼워져 있었을 돌홈은 비어 있다. 바닥에서 건진 재료의 위치만 적는다.'),
  ],
  links:links().flatMap(link=>link.from===2?[
    {...link,key:'upper',label:'위쪽 통풍 복도를 따라',route:'upper',note:'연기가 덜 드는 복도'},
    {...link,key:'flue',label:'작업대 아래 홈을 따라',route:'flue',note:'연기가 드는 유약흙 자리'},
  ]:[link]),
  foes:[
    foe('gecko','연통 그을음도마뱀',1,'벽에 몸을 붙이고 재가 흩어질 때 발을 옮긴다','기척이 멀어지면 원래 붙어 있던 서늘한 연통으로 간다','맨 돌턱을 돌아 연통 쪽을 비워 둔다',{trait:'elusive'}),
    foe('ash-moth','유약 가루를 묻힌 날개나방',3,'작업대 밑 재료 그릇의 가장자리를 따라 돈다','빛보다 재가 이는 쪽을 따라 날개를 편다','마른 재를 옆 돌홈으로 털어 날개 길을 비켜 준다',{route:'flue',trait:'airborne'}),
    foe('clay-mite','토기 밑 잿빛 응애 떼',4,'떨어진 색 도편의 요철을 타고 가장자리로 모인다','표면이 흔들리면 갈라진 받침 아래로 숨는다','빈 토기 받침을 틈에 놓고 자리를 내 준다',{trait:'armor'}),
  ],
  boss:{id:'ashback',name:'큰 재등딱지',room:5,trait:'armor',
    habit:'넓은 재받이 위에서 더듬이를 돌려 발소리를 쫓는다',clue:'빈 받침이 있는 곳에 판 끝을 내리면 다리부터 그 뒤에 숨긴다',
    answer:'빈 판 뒤의 틈을 열어 재등딱지에게 내 준다',
    resolution:'재받이 판을 살짝 치우자 긴 더듬이가 빈 틈을 찾아갔다. 재등딱지가 판 뒤로 들어가며 식은 가마의 턱이 열린다.',
    blockText:'큰 재등딱지가 식은 가마 앞을 막고 있다. 숨을 틈을 내 주거나 전투로 비켜야 한다.',loot:glaze},
  end:{room:6,image:'./assets/outer-dungeon/a2-last-kiln.webp',imageAlt:'어두운 굴 벽 아래 식은 벽돌 가마와 입구에 굳은 푸른빛 유약 흔적.',
    scene:'식은 가마 앞에서 유약흙이 남은 자리와 바람이 드는 쪽을 적는다. 벽의 청회빛은 그대로 둔다.',
    chronicle:'솔파라 식은 가마굴에서 유약흙이 남은 작업터와 배합표가 사라진 마지막 가마를 보았다.',
    keepsake:tag,keepsakeText:'도공은 빈 가마를 가리키던 작은 표를 닦아 건네고, 의료 길드는 적어 온 채집 자리와 바람길을 함께 읽는다.'},
  deeds:{boss:'옛 재받이 굴의 큰 딱지벌레를 지나갔다',end:'식은 마지막 가마와 유약 재료 자리를 기록했다'},
  hospitality:{district:'solfara.kilnflag',earned:'end',welcome:'도공과 의료 길드가 채집 자리와 바람길을 그린 기록을 함께 펼친다. 낮은 굴에서 표본을 거둔 날의 깃발부터 다음 회의에 전하기로 한다.'},
  enterText:'가마지기가 깃발의 나부끼는 쪽을 읽어 준다. 굴 안의 바람턱을 기억해 두고 유황 연기가 들 때 쉬라고 한다.',
  leaveText:'어귀의 깃대로 돌아와 유약흙이 남은 자리와 연기 방향을 가마지기에게 가리킨다.',
};

export const ARDENA_DUNGEONS=[baths,kiln];
