// 바깥 마을 던전의 원고와 수치. 규칙과 행동은 outer-dungeons.js가 맡고, 이 파일은 글과 숫자만 담는다.
// 기획: OUTER-DUNGEONS-PLAN.md. 던전의 끝은 마을의 비밀 앞에서 멈춘다(들어가지 않는 문턱).
// 이 모듈과 본대륙 원고에는 데이터만 둔다. 저장 검증과 XP 계산이 이 표만 보고 판단한다.
import {MAINLAND_DUNGEONS,MAINLAND_DUNGEON_ITEMS} from './outer-dungeon-mainland-data.js';
import {VALTERA_DUNGEONS,VALTERA_DUNGEON_ITEMS} from './outer-dungeon-valtera-data.js';
import {ARDENA_DUNGEONS,ARDENA_DUNGEON_ITEMS} from './outer-dungeon-ardena-data.js';
import {MIRZAR_DUNGEONS,MIRZAR_DUNGEON_ITEMS} from './outer-dungeon-mirzar-data.js';
import {SARAWA_DUNGEONS,SARAWA_DUNGEON_ITEMS} from './outer-dungeon-sarawa-data.js';
import {NEVRA_DUNGEONS,NEVRA_DUNGEON_ITEMS} from './outer-dungeon-nevra-data.js';
import {SVALEN_DUNGEONS,SVALEN_DUNGEON_ITEMS} from './outer-dungeon-svalen-data.js';

// 방의 물 상태. 공기 고인 방(air)은 숨을 돌리는 자리, 잠긴 방(flooded)은 숨을 쓰는 자리, 문턱(sill)은 끝자리다.
export const ROOM_WATER_LABEL = Object.freeze({air:'공기 고인 방', flooded:'잠긴 방', sill:'문턱'});

export const OD1_ITEMS = Object.freeze({
  shard:{id:'item.od1.blue-roof-shard', name:'푸른 돌지붕 조각', price:8, category:'재료', subcategory:'광물·금속',
    description:'소라지기가 짊어졌던 돌문 가장자리에서 떨어진 푸른 돌. 청철 원석 대신 장비를 +3까지 강화할 수 있다.'},
  pouch:{id:'item.od1.air-pouch', name:'숨방 가죽 주머니', price:3, category:'소모품', subcategory:'물약·비약',
    description:'잠긴 유적 전투에서 한 번 터뜨려 숨 2칸을 채운다. 탑에서는 작은 체력 포션 한 병만큼 쓸 수 있다.',
    breath:2, effect:{resource:'hp',amount:4}},
  flute:{id:'item.od1.shell-flute', name:'빈 소라 피리', price:0, category:'기념품', subcategory:'지역 기념품', bound:true,
    description:'바닥 없는 우물방 문턱까지 다녀온 등반자에게 상군 잠녀가 건넨 소라 피리. 입술을 대면 첫 숨방의 물결처럼 가늘게 울린다.'},
});

const D1 = {
  id:'d1', code:'D1', town:'sumbi', gate:'sumbi.airhalls',
  name:'잠긴 유적', fullName:'숨비곶 잠긴 유적', gateName:'숨방 회랑',
  tone:'teal',
  deeds:{
    boss:'늙은 소라지기를 넘어 벽화방의 길을 열었다',
    end:'바닥 없는 우물방 문턱까지 다녀왔다',
    repay:'빌린 공기주머니를 채워 불턱의 신임을 얻었다',
  },
  hospitality:{district:'sumbi.bulteok',
    welcome:'불턱 안쪽에 마른 자리를 내준다. 상군 잠녀가 바닥에 돌 셋을 놓고, 둘째 숨방과 셋째 숨방 사이에서 숨을 고를 자리를 손끝으로 짚어 준다.'},
  summary:'숨비 바다 밑으로 내려가는 옛 돌 유적. 공기가 고인 숨방을 징검다리 삼아 한 방씩 내려간다.',
  // 들어가는 조건: 그 마을 고유 사건 하나(결정 5).
  needs:{event:'empty-bags', label:'빈 공기주머니를 채워 걸었다',
    reason:'회랑 첫 방의 공기주머니가 비어 있다. 가죽장이와 빈 주머니부터 채워 걸어야 누구든 내려갈 수 있다.'},
  // 마을에서 한 일이 던전 안에서 이점이 된다.
  perks:[
    {event:'breath-whistle', label:'아이의 숨비소리 연습을 도왔다', effect:'주인 앞에서 내는 숨비소리가 숨 1칸 덜 든다'},
    {event:'finger-script', label:'깊은 방 벽글을 떠 왔다', effect:'셋째 숨방에서 벽화방 문턱까지 숨을 쓰지 않는 틈을 안다'},
  ],
  // 고유 규칙: 숨. 0이 되면 어귀로 떠오른다(전리품 유지, 30분).
  rule:{
    id:'breath', name:'숨', unit:'칸', max:6, empty:0,
    moveFlooded:1,        // 잠긴 방으로 옮길 때
    moveAirFlood:1,       // 밀물에 공기 고인 방으로 옮길 때
    moveAirEbb:0,         // 썰물에 공기 고인 방으로 옮길 때
    bagGain:2,            // 공기주머니 하나(일행이 있으면 한 사람마다 하나 더)로 버는 칸
    bagFillMinutes:15,    // 주머니 하나를 채워 거는 시간
    refillMinutes:10,     // 어귀에서 숨을 고르는 시간
    roundsPerBreath:3,
    surfaceMinutes:30,    // 숨이 바닥나 어귀로 떠오르는 시간
    creditGain:1,         // 「빚 없음」으로 나온 다음 입장의 덤
    lines:[
      ['minus','잠긴 방으로 옮길 때마다 −1 · 전투 3라운드마다 −1'],
      ['plus','숨방에서 공기주머니를 빌리면 +2 · 나올 때 채워 건다'],
      ['zero','0이 되면 어귀로 떠오른다 · 30분 · 지닌 것은 그대로'],
    ],
    ebbNote:'그동안 공기 고인 방으로 옮길 때는 숨이 들지 않는다',
    floodNote:'밀물에는 공기 고인 방으로 옮길 때도 숨이 든다',
    surfaceText:'숨이 다했다. 숨비소리를 길게 내며 위로 떠오른다. 줄을 잡은 잠녀들이 어귀 숨방으로 끌어 올린다. 손에 쥔 것은 하나도 놓치지 않았다.',
  },
  // 썰물 시각표(게임 시각, 하루 두 번 네 시간씩). 분 단위 [시작, 끝).
  tide:{ebb:[[9*60,13*60],[21*60,25*60]]},
  moveMinutes:10,
  lookMinutes:10,
  gatherMinutes:15,
  rooms:[
    {index:0, name:'숨방 회랑 첫 방', short:'첫 숨방', water:'air', kind:'gate',
      arrive:'회랑 첫 방 천장에 공기가 넉넉히 고여 있다. 벽 고리마다 통통한 공기주머니가 걸렸고, 물 위로 올라가는 줄이 기둥집 바닥까지 이어진다.',
      look:'벽 고리 아래에 분필 자국이 줄지어 있다. 내려간 사람 수와 올라온 사람 수를 맞춰 지운 흔적이다. 오늘 줄은 아직 하나도 지워지지 않았다.'},
    {index:1, name:'따개비 창 복도', short:'따개비 창', water:'flooded', kind:'hall',
      arrive:'물에 잠긴 긴 복도다. 한쪽 벽에 난 돌창마다 따개비가 두껍게 앉아, 창살 사이로 드는 빛이 톱니 모양으로 부서진다.',
      look:'창틀의 따개비를 손끝으로 훑자 돌처럼 단단한 것과 쉽게 부서지는 것이 갈린다. 부서지는 쪽을 긁어모으면 고운 돌가루가 된다. 복도 끝 문틀 위에는 누군가 손바닥을 짚고 지나간 자리가 반들반들하다.',
      gather:{id:'item.town.od1-barnacle', name:'따개비 돌가루', spot:'돌창 창틀', text:'부서지는 따개비를 긁어 주머니에 받는다. 물속에서 가루가 뿌옇게 번졌다가 가라앉는다.'}},
    {index:2, name:'둘째 숨방', short:'둘째 숨방', water:'air', kind:'air', bags:2,
      arrive:'천장 아래에 공기가 고여 있다. 고개를 내밀자 오래된 돌 냄새가 난다. 벽 고리에 공기주머니가 걸려 있다.',
      look:'고리 아래에 누군가 분필로 적어 두었다. 「셋째 방은 기둥 숲을 지나서」. 글씨 옆에 화살표가 아래를 가리킨다. 천장 물방울이 빛을 받아 한꺼번에 흔들린다.'},
    {index:3, name:'무너진 계단방', short:'무너진 계단', water:'flooded', kind:'fork',
      arrive:'내려앉은 계단이 방을 둘로 가른다. 위쪽 벽에는 몸 하나 겨우 지날 틈이 벌어졌고, 아래로는 부서진 계단이 어둠 속으로 이어진다.',
      look:'위쪽 틈은 좁고 길다. 지나는 동안 숨을 한 번 더 쓰겠다. 아래 계단은 넓지만 무너진 문틀 하나가 계단참을 반쯤 막고 섰다. 문틀 밑에서 무언가 박자를 맞추듯 딱, 딱 소리를 낸다.'},
    {index:4, name:'기둥 숲', short:'기둥 숲', water:'flooded', kind:'hall',
      arrive:'지붕을 받치던 돌기둥 수십 개가 물속에 숲처럼 섰다. 기둥마다 푸른 이끼와 돌미역이 물살에 한 방향으로 눕는다.',
      look:'기둥 사이 바닥에 낡은 그물 조각이 여기저기 걸렸다. 돌미역은 볕이 드는 기둥 쪽에만 길게 자랐다. 가장 굵은 기둥 허리에 잠녀들이 묶어 둔 줄이 셋째 숨방 쪽으로 이어진다.',
      gather:{id:'item.town.od1-stonekelp', name:'기둥 숲 돌미역', spot:'볕 드는 기둥', text:'기둥을 감은 돌미역을 밑동만 남기고 뜯는다. 잠녀들이 하듯 뿌리는 두고 온다.'}},
    {index:5, name:'셋째 숨방', short:'셋째 숨방', water:'air', kind:'air', bags:1,
      loot:{item:OD1_ITEMS.pouch, text:'상군 잠녀의 표식 아래에 작은 가죽 주머니가 묶여 있다. 바다에서 한 번 펼쳐 쓸 수 있게 아가리를 단단히 매 두었다.'},
      arrive:'가장 깊은 숨방이다. 공기는 얕게 고였고 고리도 하나뿐이다. 고리 곁 벽에 조개껍데기를 박아 만든 표식이 있다.',
      look:'조개껍데기 표식은 상군 잠녀의 것이다. 껍데기 셋이 아래를, 하나가 위를 본다. 「셋 내려가면 하나는 남겨 올라온다」는 뜻이라고 불턱에서 들은 적이 있다. 벽 너머에서 돌이 돌에 끌리는 낮은 소리가 난다.'},
    {index:6, name:'벽화방 문턱', short:'벽화방 문턱', water:'flooded', kind:'boss',
      arrive:'벽화방으로 드는 돌문이 통째로 사라졌다. 문이 있던 자리에 문짝만 한 껍데기가 웅크렸다. 껍데기 밑에서 굵은 다리 하나가 바닥을 더듬는다.',
      look:'늙은 소라게가 벽화방 돌문을 껍데기 삼아 짊어지고 있다. 물살이 조금만 흔들려도 더듬이가 그쪽으로 돈다. 소리에 예민하다. 멀리서 잠녀의 숨비소리가 가늘게 내려오자 껍데기가 한 뼘 움츠러든다.'},
    {index:7, name:'바닥 없는 우물방 문턱', short:'우물방 문턱', water:'sill', kind:'end',
      arrive:'둥근 우물 구멍에서 찬 물살이 한 번 크게 밀려 나온다. 아래는 보이지 않는다. 여기서 더 내려가지 않는다.',
      look:'우물 둘레 돌에는 아무 글도 없다. 물살은 숨을 쉬듯 한참 만에 한 번씩 올라온다.'},
  ],
  // 방 사이 길. 「extra」는 좁은 틈처럼 숨이 더 드는 길, 「perk」는 마을에서 한 일로 숨이 덜 드는 길.
  links:[
    {from:0, to:1},
    {from:1, to:2},
    {from:2, to:3},
    {from:3, to:4, key:'stairs', label:'아래 계단으로', note:'넓지만 문틀이 계단참을 막고 섰다'},
    {from:3, to:4, key:'crack', label:'위쪽 틈으로', extra:1, note:'좁고 길다 · 숨 1 더'},
    {from:4, to:5},
    {from:5, to:6, perk:{event:'finger-script', free:true, note:'손끝글로 읽은 틈 · 숨이 들지 않는다'}},
    {from:6, to:7, needsBoss:true},
  ],
  // 일반종은 방마다 하루 한 번 만난다. 문틀 집게는 아래 계단을 지킨다.
  foes:[
    {id:'jelly', room:1, answerMinutes:15, trait:'elusive', name:'숨도둑 해파리', habit:'숨방 천장 공기 방울에 달라붙어 공기를 먹는다', clue:'공기 방울이 줄어드는 방향', answer:'주머니 하나를 반대쪽에 열어 떼를 옮긴다'},
    {id:'crab', room:3, link:'stairs', trait:'armor', name:'문틀 집게', habit:'무너진 창틀을 등딱지 삼아 문을 막는 큰 게', clue:'집게를 닫는 박자', answer:'따개비 돌을 던져 틀을 바꿔 들어가게 한다'},
    {id:'eel', room:4, trait:'charge', name:'그물 감는 곰치', habit:'잠녀가 놓친 그물을 감아 굴에 쌓는다', clue:'굴 앞 그물 냄새', answer:'낡은 그물 조각을 다른 틈에 걸어 준다'},
  ],
  boss:{id:'keeper', name:'벽화방의 늙은 소라지기', room:6, trait:'armor', loot:OD1_ITEMS.shard,
    habit:'벽화방 입구 돌문을 통째로 껍데기 삼아 짊어진 거대한 소라게. 소리에 예민하다',
    clue:'숨비소리가 들리면 껍데기 안으로 움츠린다',
    answer:'숨비소리를 내어 소라지기를 비켜 간다', answerCost:2, answerPerk:'breath-whistle',
    resolution:'숨비소리가 돌문에 닿자 늙은 소라지기가 다리를 접고 껍데기 안으로 움츠린다. 돌문 옆으로 사람이 지날 틈이 생겼다.',
    blockText:'늙은 소라지기가 문턱을 막고 있다. 소라지기를 살피고 대응하거나 격파해야 지나갈 수 있다.'},
  end:{room:7, image:'./assets/outer-dungeon/d1-well.webp',
    imageAlt:'물에 잠긴 돌 우물의 둥근 문턱을 찬 물살이 훑고 지나간다.',
    scene:'둥근 우물 구멍에서 찬 물살이 한 번 크게 밀려 나온다.',
    chronicle:'숨비곶 잠긴 유적 바닥 없는 우물방 문턱까지 내려갔다. 물살이 한 번 크게 밀려 나왔다.',
    keepsake:OD1_ITEMS.flute,
    keepsakeText:'물 위로 올라오자 상군 잠녀가 줄을 받아 감는다. 우물 문턱에서 물이 밀려 나왔다는 말을 듣고는 빈 소라 피리 하나를 건넨다.'},
  // 드나드는 글.
  enterText:'허리에 줄을 매고 회랑 첫 방으로 내려선다. 물 위의 소리가 멀어지고, 천장에 고인 공기에서 오래된 돌 냄새가 난다. 가죽장이가 채워 건 공기주머니들이 벽 고리에서 통통하게 흔들린다.',
  leaveText:'줄을 두 번 당기고 물 위로 올라온다. 기둥집 바닥 틈으로 볕이 쏟아진다.',
  repayText:'빌린 만큼 주머니를 천장 공기에 대고 채운다. 주둥이를 매듭짓고 고리에 다시 건다. 통통한 주머니가 벽에서 흔들린다.',
};

export const OUTER_DUNGEONS = Object.freeze([D1,...MAINLAND_DUNGEONS,...VALTERA_DUNGEONS,...ARDENA_DUNGEONS,...MIRZAR_DUNGEONS,...SARAWA_DUNGEONS,...NEVRA_DUNGEONS,...SVALEN_DUNGEONS]);
export const OUTER_DUNGEON_ITEMS = Object.freeze([...Object.values(OD1_ITEMS),...MAINLAND_DUNGEON_ITEMS,...VALTERA_DUNGEON_ITEMS,...ARDENA_DUNGEON_ITEMS,...MIRZAR_DUNGEON_ITEMS,...SARAWA_DUNGEON_ITEMS,...NEVRA_DUNGEON_ITEMS,...SVALEN_DUNGEON_ITEMS]);
export const outerDungeonById = new Map(OUTER_DUNGEONS.map(dungeon => [dungeon.id, dungeon]));
export const outerDungeonByGate = new Map(OUTER_DUNGEONS.map(dungeon => [dungeon.gate, dungeon]));
