// 등반자 길드 자료 (GUILD-PLAN.md 2·3절). 지점, 단골, 구조 의뢰의 조난 종류와 원고.
// 다른 게임 모듈을 불러오지 않는다.

export const GUILD_VERSION = 1;
export const RESCUE_PREFIX = 'grs.';
export const RESCUE_ENROLL_FLOOR = 10;
export const RESCUE_CADENCE_DAYS = 3;
export const RESCUE_STEP_NAMES = Object.freeze(['장부', '찾기', '데려오기', '인계']);
export const RESCUE_LEDGER_MINUTES = 15;
export const RESCUE_HANDOFF_MINUTES = 15;
export const RESCUE_BASE_CARRY_MINUTES = 30;
export const RESCUE_XP = 100;
export const rescueCoins = floor => 10 + Math.ceil(floor / 4);
// 공략 수당: 층을 처음 공략하면 길드 귀환 장부에 쌓인다. 층 하나에 5 + 층÷2 동화, 구역 보스 층(10층마다)은 그 다섯 배.
// 1~10층 115, 71~80층 605, 191~200층 1,445동화. 한 층에 한 번만 준다.
export const clearStipend = (floor, zoneBoss = false) => (5 + Math.floor(floor / 2)) * (zoneBoss ? 5 : 1);

// 지점. 본부는 0층 문턱도시 전체, 지부는 네 도시의 길드 구역, 출장소는 네갈래의 기존 구역이다.
export const GUILD_BRANCHES = Object.freeze([
  {id:'hq', grade:'본부', name:'문턱도시 본부', place:'tower0', district:null, infirmary:true,
    note:'마른 우물 광장의 돌집. 등반패와 귀환 장부 원본, 구조비 회계, 승강 바구니 등록을 맡는다.',
    regulars:[['주연호','사고 기록과 귀환 장부를 맞춘다'],['연혜성','분쟁 찻상에 앉아 사후 합의를 돕는다']]},
  {id:'bellgate', grade:'지부', name:'종문성 지부', place:'bellgate', district:'bellgate.guild',
    note:'탑에 드는 사람의 출발 등록. 바깥 마을 의뢰를 모은다.',
    regulars:[['위새봄','회합 기록을 맡기러 들른다'],['사공묵','피난 행렬 길을 미리 적어 둔다'],['편도아','피난 장터 일로 드나든다'],['원새벽','우편 꾸러미를 받아 간다']]},
  {id:'redforge', grade:'지부', name:'노을쇠 지부', place:'redforge', district:'redforge.guild',
    note:'하층 광산과 갱도 일.',
    regulars:[['강서하','예인조 교대를 적는다'],['백해든','권양기 줄 시험표를 고친다'],['탁나비','채석장 일감을 받아 간다'],['남라온','태엽새를 날려 갱도를 살핀다']]},
  {id:'sailport', grade:'지부', name:'돛나루 지부', place:'sailport', district:'sailport.guild', infirmary:true,
    note:'중층 승강로 일. 지부 가운데 가장 붐빈다.',
    regulars:[['차무연','배에서 내린 사람을 두 번 센다'],['사현서','승강항 일을 거든다'],['윤가람','끊긴 줄을 다시 걸러 나간다'],['도의현','떨어진 짐을 끌어올린다'],['채이레','봉인 문양을 읽어 준다'],['위재이','유물 호위를 맡는다'],['천태율','계단참에서 내려와 다친 사람을 본다'],['태사랑','다툼이 생기면 찻상을 편다']]},
  {id:'floodgarden', grade:'지부', name:'물버들뜰 지부', place:'floodgarden', district:'floodgarden.guild',
    note:'상층 수로 일.',
    regulars:[['남궁헌','두 층의 약속을 장부에 옮긴다'],['사현우','수문 교량을 살핀다'],['미리암','온실 약초를 맡긴다']]},
  {id:'fourways', grade:'출장소', name:'네갈래 출장소', place:'fourways', district:'fourways.guildpost',
    note:'탑 바깥 길. 바깥 마을의 의뢰를 모아 그 마을 여관에 붙인다.',
    regulars:[['단우주','바깥 길 지도를 고친다'],['하늘','짧은 징조를 적어 두고 간다']]},
]);
export const guildBranchById = new Map(GUILD_BRANCHES.map(branch => [branch.id, branch]));

// 귀환 예정. 행선지 적기의 고를 거리.
export const ROUTE_DUE_OPTIONS = Object.freeze([
  {id:'tonight', label:'오늘 저녁', days:0, hour:18},
  {id:'morning', label:'내일 아침', days:1, hour:8},
  {id:'tomorrow', label:'내일 저녁', days:1, hour:18},
  {id:'three', label:'사흘 뒤 저녁', days:3, hour:18},
]);

// 그 층을 푼 방식이 구조 경로를 바꾼다(3.4).
export const ROUTE_EFFECTS = Object.freeze({
  second:{label:'둘째 길', minutes:-30, line:'그때 남긴 길이 지름길이 되었다. 들것이 지난다.'},
  fought:{label:'관찰하고 싸움', minutes:15, line:'마물이 다시 자리를 잡았다. 짝의 방식으로 비켜 간다.'},
  rushed:{label:'급행 돌파', minutes:30, line:'부순 장애물이 길을 막아 들것이 지나지 못한다. 길 표시를 한 단계 더 붙인다.'},
  helped:{label:'동료 도움', minutes:-15, line:'"그때 그 자리"다. 짝이 먼저 알아보고 앞장선다.'},
});

// 1~10층을 둘째 길로 풀었다면.
export const LOW_FLOOR_LINES = Object.freeze({
  1:'외뿔 길막이가 종열매 먹이터에 자리를 잡아 오솔길이 비었다.',
  2:'배수 홈으로 보낸 빈 굴을 오소리가 넓혀 두었다. 양봉장 뒤로 빠지는 굴길로 들것이 지난다.',
  3:'엮어 둔 갈대 가림막이 남아 둑길이 그늘이다. 긴부리가 들것을 보지 못한다.',
  5:'검댕가면 휘파람꾼이 바깥 굴에 산다. 굴 앞에서 휘파람 박자를 맞추면 지나간다.',
  7:'일곱볼 창고지기가 등반자의 냄새를 기억한다. 저장칸 문을 먼저 열어 준다.',
  9:'빈 망토의 파수꾼이 아직 그 근무 자리에 있다. 교대 표식을 다시 걸면 길을 비킨다.',
  10:'종뿔왕의 무리가 퇴로 쪽에 산다. 낮은 가지를 울리면 고개를 돌린다.',
});

// 조난 종류(3.3). terrain은 층 이름·환경 문구에서 찾는 말이다. 없으면 모든 층.
// search(②)와 carry(③)는 고를 거리. minutes는 ②는 걸린 시간, ③은 기본 30분 위에 더하는 시간이다.
export const RESCUE_KINDS = Object.freeze([
  {id:'fall', name:'공백 낙상', cause:'난간 아래 바위턱에 걸렸다', partners:['도의현'],
    terrain:/공백|절벽|낭떠러지|난간|벼랑|허공|구름|뜬섬/u,
    method:'염동력으로 끌어올린다. 높이가 무서워 줄을 몇 번이고 다시 살핀다.',
    search:[
      {key:'rope', label:'난간에 줄을 매고 아래를 살핀다', minutes:15,
        result:'난간 기둥에 줄을 두 번 감는다. 의현은 매듭을 세 번 다시 당겨 본 뒤에야 아래를 내려다본다. 바위턱에 웅크린 사람이 손을 든다.'},
      {key:'call', label:'이름을 부르며 난간을 따라 걷는다', minutes:30,
        result:'장부의 이름을 부르며 난간을 따라간다. 세 번째 굽이에서 아래쪽 대답이 돌아오고, 의현이 그 자리에 줄을 맨다.'},
    ],
    carry:[
      {key:'chat', label:'의현 곁에 앉아 시시한 이야기를 건다', minutes:-15, talk:true,
        result:'줄을 쥔 의현 곁에 앉아 오늘 먹은 것 이야기를 한다. 의현의 어깨가 조금 내려가고, 바위턱의 사람이 생각보다 빨리 올라온다.'},
      {key:'check', label:'매듭과 줄 각도만 확인한다', minutes:0,
        result:'매듭과 줄의 각도만 짧게 짚어 준다. 의현은 고개만 끄덕이고, 사람은 흔들림 없이 천천히 올라온다.'},
      {key:'quiet', label:'말없이 곁을 지킨다', minutes:0,
        result:'아무 말 없이 줄 곁을 지킨다. 바람 소리만 오가는 사이 바위턱의 사람이 난간 위로 올라선다.'},
    ]},
  {id:'leg', name:'다리 부상', cause:'다리를 다쳐 걷지 못한다', partners:['천태율'], minFloor:11, maxFloor:60,
    method:'상처를 제 몸에 옮겨 받는다. 그러면 태율이 걷지 못한다.',
    search:[
      {key:'trail', label:'끌린 자국을 따라간다', minutes:30,
        result:'바닥에 남은 끌린 자국을 따라간다. 자국이 끊긴 바위 그늘에 다리를 감싼 사람이 앉아 있다.'},
      {key:'ask', label:'태율에게 어디부터 볼지 묻는다', minutes:15, talk:true,
        result:'태율이 쉬어 갈 만한 자리부터 손가락으로 짚는다. 두 번째 자리에서 다리를 감싼 사람을 찾는다.'},
    ],
    carry:[
      {key:'victim', label:'들것에 조난자를 태우고 태율을 부축한다', minutes:30,
        result:'태율이 상처를 제 몸으로 옮겨 받는다. 들것에는 조난자를 태우고, 절뚝이는 태율의 팔을 어깨에 건다. 태율은 끝까지 괜찮다고 한다.'},
      {key:'taeyul', label:'들것에 태율을 태운다', minutes:0,
        result:'상처를 옮겨 받은 태율을 들것에 태운다. 조난자는 성한 다리를 끌며 들것 손잡이를 잡고 걷는다. 태율은 내내 순서가 바뀌었다고 투덜댄다.'},
    ]},
  {id:'vanished', name:'길이 사라짐', cause:'층이 주저앉아 길이 사라졌다', partners:['단우주'],
    method:'무너지기 전 골목을 기억한다.',
    search:[
      {key:'memory', label:'우주의 기억대로 옛 골목을 따라간다', minutes:30, talk:true,
        result:'우주가 무너지기 전 골목 이름을 하나씩 짚는다. 지금은 벽이 된 자리 앞에서 한 번 멈추고, 옆으로 돌아간다.'},
      {key:'chalk', label:'분필로 지금 길을 표시하며 나아간다', minutes:30,
        result:'갈림마다 분필로 화살표를 긋는다. 우주는 표시가 하나 늘 때마다 제 기억의 길과 겹쳐 본다.'},
    ],
    carry:[
      {key:'trust-uju', label:'어긋난 자리에서 우주의 기억을 믿는다', minutes:0,
        result:'기억과 지금 길이 어긋나는 자리에서 우주 쪽으로 꺾는다. 무너진 벽 뒤에 옛 골목의 계단이 그대로 남아 있다.'},
      {key:'trust-now', label:'어긋난 자리에서 지금 길을 믿는다', minutes:15,
        result:'분필 화살표를 따라 지금 길로 간다. 조금 돌지만 발밑은 단단하다. 우주는 제 기억의 골목을 한 번 돌아본다.'},
    ]},
  {id:'crevice', name:'좁은 틈에 갇힘', cause:'좁은 바위틈에 몸이 끼었다', partners:['남라온'],
    terrain:/굴|동굴|폐허|갱|틈|땅속|지하|광맥/u,
    method:'태엽새를 먼저 들여보낸다.',
    search:[
      {key:'bird', label:'태엽새를 먼저 들여보낸다', minutes:15,
        result:'라온이 태엽을 감아 틈 안으로 새를 날린다. 수정판에 웅크린 어깨와 좁아지는 바위가 찍혀 나온다.'},
      {key:'knock', label:'틈마다 두드리고 대답을 기다린다', minutes:30,
        result:'틈 하나하나에 귀를 대고 바위를 두드린다. 가장 좁은 틈에서 손톱으로 긁는 소리가 돌아온다.'},
    ],
    carry:[
      {key:'prop-high', label:'수정판을 함께 보고 위쪽에 받침목을 넣는다', minutes:0, talk:true,
        result:'라온과 수정판을 들여다보며 받침목 자리를 정한다. 위쪽 바위를 괴자 틈이 손바닥 하나만큼 넓어진다.'},
      {key:'prop-low', label:'아래쪽 바위부터 차례로 괸다', minutes:15,
        result:'아래쪽부터 차례로 바위를 괸다. 시간이 들지만 틈은 끝까지 흔들리지 않는다.'},
    ]},
  {id:'bridge', name:'끊긴 다리 건너편 고립', cause:'다리가 끊겨 건너편에 갇혔다', partners:['사현우'],
    terrain:/협곡|수로|다리|강|물길|계곡|폭포|운하|해협/u,
    method:'얼음다리를 놓고 먼저 오른다.',
    search:[
      {key:'shout', label:'끊긴 다리 끝에서 건너편을 부른다', minutes:15,
        result:'끊긴 다리 끝에서 건너편을 부른다. 바위 뒤에서 젖은 소매가 흔들린다.'},
      {key:'scout', label:'협곡을 따라 건널 자리를 찾는다', minutes:30,
        result:'협곡을 따라 걸으며 폭이 가장 좁은 자리를 찾는다. 현우가 그 자리 물기를 손바닥으로 확인한다.'},
    ],
    carry:[
      {key:'first', label:'현우의 얼음다리를 내가 먼저 밟아 본다', minutes:0, talk:true,
        result:'현우가 얼음다리를 놓고 먼저 오른 뒤, 두 번째로 내가 밟는다. 하중을 정해 한 사람씩 건너온다.'},
      {key:'light', label:'짐부터 넘기고 조난자를 맨 나중에 건넌다', minutes:15,
        result:'가벼운 짐부터 넘겨 얼음의 버팀을 본다. 조난자는 맨 나중에, 현우의 손을 잡고 건너온다.'},
    ]},
  {id:'den', name:'마물 굴 곁에 숨음', cause:'마물 굴 곁 바위틈에 숨어 나오지 못한다', partners:['사공묵'],
    method:'맨 뒤에서 거꾸로 걸으며 후미를 맡는다.',
    search:[
      {key:'quiet', label:'발소리를 죽이고 굴 곁을 돈다', minutes:30,
        result:'발소리를 죽이고 굴 둘레를 돈다. 묵이 거꾸로 걸으며 뒤를 본다. 바위틈에서 숨죽인 눈 하나가 이쪽을 본다.'},
      {key:'lead', label:'묵에게 후미를 맡기고 앞장선다', minutes:15, talk:true,
        result:'묵에게 후미를 맡기고 앞장선다. 묵은 대답 대신 발걸음을 거꾸로 돌린다. 곧 숨은 사람의 자리를 찾는다.'},
    ],
    carry:[
      {key:'second', label:'그 층의 둘째 길을 다시 연다', minutes:0,
        result:'앞장서서 그 층의 둘째 길을 다시 연다. 다 건넌 뒤 인원을 묵에게 보고하자, 묵이 거꾸로 걷던 발을 멈추고 따라 센다.'},
      {key:'wait', label:'마물이 잠들 때까지 기다린다', minutes:30,
        result:'굴 안의 숨소리가 느려질 때까지 기다린다. 묵이 손짓하자 한 사람씩 굴 앞을 지난다.'},
    ]},
  {id:'signal', name:'신호 끊김', cause:'신호가 끊겨 어디 있는지 모른다', partners:['하늘'],
    method:'짧은 징조 하나를 받는다.',
    search:[
      {key:'omen', label:'하늘이 받은 징조를 듣는다', minutes:15, talk:true,
        result:'하늘이 눈을 감았다 뜨며 짧게 말한다. "젖은 계단, 하나 남은 등." 그 말을 수첩에 받아 적는다.'},
      {key:'clue', label:'그 층의 관찰 단서와 맞춰 본다', minutes:30,
        result:'이 층에서 적어 둔 관찰 단서를 펼쳐 하늘의 말과 겹쳐 본다. 겹치는 자리는 하나뿐이다.'},
    ],
    carry:[
      {key:'lamp', label:'징조의 자리로 곧장 간다', minutes:0,
        result:'징조가 가리킨 자리로 곧장 간다. 꺼져 가는 등 곁에 조난자가 앉아 있다.'},
      {key:'both', label:'징조와 단서가 겹치는 자리만 밟는다', minutes:15,
        result:'징조와 단서가 겹치는 자리만 골라 밟는다. 돌아 나오는 길도 같은 표시를 따른다.'},
    ]},
  {id:'relic', name:'유물에 묶임', cause:'주운 유물이 날뛰어 손을 놓지 못한다', partners:['위재이'],
    terrain:/유물|유적|신전|성채|왕궁|서가|제단|성소|묘|보물/u,
    method:'맨손으로 붙잡아 힘을 흡수한다. 대가로 기억 하나를 잃을 수 있다.',
    search:[
      {key:'glow', label:'날뛰는 빛을 따라간다', minutes:15,
        result:'벽에 비치는 빛의 떨림을 따라간다. 유물을 쥔 채 움직이지 못하는 사람이 보인다.'},
      {key:'ask', label:'재이에게 유물의 생김을 묻는다', minutes:30, talk:true,
        result:'재이가 장부의 그림을 보고 손바닥을 한 번 쥐었다 편다. 비슷한 것을 만져 본 적이 있다고만 한다.'},
    ],
    carry:[
      {key:'jaei', label:'재이에게 맡긴다', minutes:0,
        result:'재이가 맨손으로 유물을 붙잡는다. 빛이 손바닥으로 스며들고, 재이는 잠깐 먼 곳을 본다. 돌아오는 길 내내 재이는 이 일을 묻지 않는다.'},
      {key:'ire', label:'채이레를 불러 봉인을 읽을 때까지 기다린다', minutes:60,
        result:'채이레가 와서 봉인 문양을 한 줄씩 읽는다. 한 시간 남짓 지나 유물이 조용해진다. 재이는 그동안 조난자의 손을 붙잡아 준다.'},
    ]},
  {id:'debris', name:'무거운 잔해에 깔림', cause:'무너진 잔해에 다리가 깔렸다', partners:['강서하'],
    terrain:/광맥|폐광|광산|갱|채석|광차|용광|대장|제련|석재/u,
    method:'몸을 강화해 잔해를 들어 올린다. 버티는 것은 숨 한 번.',
    search:[
      {key:'knock', label:'잔해를 두드려 대답을 찾는다', minutes:15,
        result:'무너진 더미를 돌아가며 두드린다. 세 번째 더미 밑에서 대답이 돌아온다.'},
      {key:'count', label:'서하와 함께 무너진 칸을 하나씩 센다', minutes:30, talk:true,
        result:'서하와 함께 무너진 칸을 하나씩 센다. 서하는 장부에 없는 칸까지 센다. 그 칸에서 사람이 나온다.'},
    ],
    carry:[
      {key:'pull', label:'서하가 버티는 숨 동안 끌어낸다', minutes:0, check:true,
        result:'서하가 숨을 들이켜고 잔해를 들어 올린다. 그 숨이 다하기 전에 조난자를 끌어낸다.',
        failResult:'숨 한 번에 다 끌어내지 못했다. 받침목을 대고 다시 들어 올려 끝내 꺼낸다. 시간만 더 들었다.'},
      {key:'prop', label:'받침목을 대고 천천히 꺼낸다', minutes:30,
        result:'잔해 밑에 받침목을 차례로 댄다. 서하가 마지막 한 번만 들어 올리고, 조난자가 천천히 빠져나온다.'},
    ]},
  {id:'shaft', name:'승강로 줄에 매달림', cause:'승강로 줄에 매달린 채 내려오지 못한다', partners:['차무연','윤가람'], minFloor:31, maxFloor:60,
    method:'무연이 배를 붙이고 가람이 화살로 끊긴 줄을 다시 건다.',
    search:[
      {key:'boat', label:'무연의 배를 승강로 벽에 붙인다', minutes:15,
        result:'무연이 배를 승강로 벽에 바싹 붙인다. 위쪽 줄 끝에 매달린 사람이 보인다.'},
      {key:'arrow', label:'가람과 줄을 다시 걸 자리를 찾는다', minutes:30,
        result:'가람이 화살 끝에 가는 줄을 묶고 건너편 고리를 겨눈다. 두 번째 화살이 고리에 걸린다.'},
    ],
    carry:[
      {key:'count', label:'무연과 함께 사람 수를 센다', minutes:0, talk:true,
        result:'무연이 사람을 두 번 센다. 장부의 일행 수와 맞춰 함께 센다. 한 번은 딱 맞고, 한 번은 하나가 많다. 무연이 웃지 않고 다시 센다.'},
      {key:'haul', label:'다시 건 줄로 한 사람씩 올린다', minutes:15,
        result:'가람이 다시 건 줄로 한 사람씩 끌어올린다. 마지막 사람까지 배에 오르자 무연이 노를 젓는다.'},
    ]},
  {id:'door', name:'잠긴 문 너머', cause:'문이 잠겨 안쪽에 갇혔다', partners:['원새벽'],
    terrain:/문|회랑|성채|궁|창고|감옥|금고|저장|수도원/u,
    method:'한 번 본 문이면 소환문을 연다.',
    search:[
      {key:'look', label:'먼저 그 문까지 가서 보고 온다', minutes:30,
        result:'잠긴 문까지 가서 문고리와 경첩을 오래 본다. 돌아와 새벽에게 문고리를 그려 준다.'},
      {key:'recall', label:'새벽과 본 적 있는 문인지 떠올린다', minutes:15, talk:true,
        result:'새벽이 그림을 보며 비슷한 문을 하나씩 떠올린다. 세 번째로 떠올린 문이 이 층의 문과 같다.'},
    ],
    carry:[
      {key:'summon', label:'그린 문고리로 소환문을 연다', minutes:0,
        result:'새벽이 그림 속 문고리를 잡듯 손을 뻗는다. 소환문이 열리고, 안쪽의 사람이 문틈으로 걸어 나온다.'},
      {key:'pry', label:'문틀을 괴어 손으로 연다', minutes:30,
        result:'문틀 아래 쐐기를 박아 조금씩 벌린다. 시간이 들지만 문은 결국 사람 하나 지나갈 만큼 열린다.'},
    ]},
]);
export const rescueKindById = new Map(RESCUE_KINDS.map(kind => [kind.id, kind]));

// 고정 인물이 의뢰인이거나 조난자인 구조(3.6). 한 번씩만 나온다.
export const NAMED_RESCUES = Object.freeze([
  {id:'seoha', kind:'debris', client:'강서하', branch:'redforge', partner:'강서하',
    person:{name:'예인조 막내', origin:'redforge', job:'노을쇠 예인조 막내', habit:'배고프다는 말을 끝까지 참는다'},
    intro:'예인조 막내가 돌아오지 않았다. 서하가 직접 붉은 핀을 꽂았다.',
    outro:'서하가 막내 손목 붕대를 다시 감아 주며 말한다. "배고프다는 말은 내가 먼저 해야 했는데."'},
  {id:'muyeon', kind:'shaft', client:'차무연', branch:'sailport', partner:'차무연',
    person:{name:'다음 배를 놓친 승객', origin:'sailport', job:'돛나루 승강항 승객', habit:'표를 손에 꼭 쥐고 다닌다'},
    intro:'배에서 내린 승객 하나가 다음 배에 오르지 않았다. 무연은 그 승객을 두 번 셌다.',
    outro:'무연이 승객의 이름을 장부에서 지우지 않고, 옆에 작은 점 하나를 찍는다.'},
  {id:'haneul', kind:'vanished', client:'단우주', victim:'하늘', branch:'fourways', partner:'단우주', minFloor:30,
    clientAffinity:30, keepsake:{name:'물에 잠긴 골목 지도', description:'단우주가 기억으로 다시 그린 옛 골목 지도. 구석에 하늘의 짧은 징조가 적혀 있다.'},
    intro:'하늘이 징조를 따라가다 없어진 골목에 갇혔다. 단우주가 의뢰했다.',
    outro:'우주가 지도를 접어 내민다. 하늘은 징조 하나를 말하려다 그만두고, 고맙다고만 한다.'},
  {id:'jaei', kind:'relic', client:'위새봄', victim:'위재이', branch:'bellgate', partner:'위새봄', minFloor:11,
    clientAffinity:30, keepsake:{name:'국밥집 영수증', description:'위새봄이 셋이 먹은 국밥값을 치르고 받은 영수증. 뒷면에 위재이가 자기 이름을 두 번 적었다.'},
    intro:'유물 호위 뒤 재이의 기억이 비어 층 이름을 잊었다. 사촌 위새봄이 휴가계도 잊고 지점에 와 의뢰했다.',
    outro:'재이는 처음 보는 사람처럼 인사한다. 돌아와서 새봄이 국밥을 산다.'},
]);
export const namedRescueById = new Map(NAMED_RESCUES.map(named => [named.id, named]));

// 장부에 적힌 조난자. 슬롯 씨앗으로 고른다.
export const RESCUE_NAMES = Object.freeze(['고은결','마도윤','석하람','표지안','육단비','금시우','봉채윤','길소담','함보늬','변이든','옥다온','류새길',
  '진바름','하윤솔','방누리','설가온','어진솔','탁여울','국한별','송아름','제해람','곽미르','명다슬','염초롱']);
export const RESCUE_JOBS = Object.freeze(['약초 채집꾼','짐꾼','지도 베끼는 견습생','광석 감정사','승강항 뱃사람','순례 길잡이','양봉가','수로 측량사',
  '떠돌이 대장장이','우편 배달꾼','유물 탁본꾼','등잔 기름 장수']);
export const RESCUE_HABITS = Object.freeze(['말끝마다 날씨 이야기를 붙인다','손톱으로 숫자를 센다','모자를 벗었다 썼다 한다','고맙다는 말을 두 번 한다',
  '휘파람을 반 박자 늦게 분다','주머니 속 조약돌을 만지작거린다','남의 신발 끈부터 본다','웃을 때 코를 찡그린다','길을 물으면 지도부터 그린다',
  '이름을 불리면 한 박자 늦게 돌아본다','먹을 것을 늘 반씩 남긴다','수첩에 오늘 날짜를 두 번 적는다']);
// 출신 마을과 인사 때 건네는 특산품.
export const RESCUE_ORIGINS = Object.freeze([
  ['bellgate','item.town.trade-malt'],['redforge','item.town.trade-rivet'],['sailport','item.town.trade-salt'],
  ['floodgarden','item.town.trade-lotus'],['orchardfold','item.town.trade-cider'],['fourways','item.town.trade-spice'],
  ['sunveil','item.town.trade-dates'],['charwood','item.town.trade-mossmushroom'],['sumbi','item.town.trade-driedkelp'],
  ['cloudanchor','item.town.trade-cloudwater'],
]);
export const originGift = new Map(RESCUE_ORIGINS);

// 이름 있는 조난의 기념품. 팔거나 건넬 수 없다.
export const GUILD_KEEPSAKE_ITEMS = Object.freeze(NAMED_RESCUES.filter(named => named.keepsake).map(named => Object.freeze({
  id:'item.guild.'+named.id, name:named.keepsake.name, category:'기념품', subcategory:'선물·기념품',
  description:named.keepsake.description+' (길드 구조 기념품 · 팔거나 건넬 수 없다)', bound:true, guildRescue:named.id,
})));
export const guildKeepsakeFor = id => GUILD_KEEPSAKE_ITEMS.find(item => item.guildRescue === id) || null;
