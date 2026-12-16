// 본대륙 던전 원고. 마을마다 다른 규칙은 outer-dungeon-rules.js에서 처리한다.
const material = (id,name,description,price=4) => ({id,name,description,price,category:'재료',subcategory:'광물·금속'});
const keepsake = (id,name,description) => ({id,name,description,price:0,category:'기념품',subcategory:'선물·기념품',bound:true});

const qanatRing = material('item.od2.rope-ring','굴꾼 밧줄 고리','물가 쉼턱 돌고리에 남은 밧줄 장식. 오래 젖은 구리 표면에 굴꾼의 손자국이 선명하다.');
const sunstone = material('item.od2.sunstone','볕돌 조각','볕구멍 아래 막힌 모래에서 드러난 돌. 햇볕을 오래 받은 한쪽 면만 희다.',8);
const dryClay = material('item.od2.dry-clay','볕 마른 굴흙','옛 물길 위쪽에서 바싹 마른 고운 흙.');
const waterJar = keepsake('item.od2.water-jar','물소리 담은 작은 질항아리','막혔던 물길이 돌아온 날 굴꾼이 빚은 항아리. 입구에 귀를 대면 빈 굴을 타고 오던 소리가 떠오른다.');

const gearTooth = material('item.od3.gear-tooth','돌톱니 이 조각','선반에 오래 놓여 있던 마모된 돌 이빨. 아래쪽 톱니와 같은 돌로 만들었다.');
const hawkFeather = material('item.od3.hawk-feather','구름매 깃','옆 사슬로 옮겨 간 큰 구름매가 흘린 깃. 깃축 안쪽은 가볍고 단단하다.',8);
const stoneDust = material('item.od3.floating-grit','뜬돌 부스러기','바람 위 선반으로 날려 온 가벼운 돌 부스러기.');
const knot = keepsake('item.od3.worn-knot','닳은 허리끈 매듭','톱니지기가 낡은 손님 허리끈에서 잘라 준 매듭. 몇 번을 풀어도 감긴 모양이 남는다.');

const charcoal = material('item.od4.old-charcoal','묵은 숯 덩이','등걸 밑에서 주워 든 묵은 숯. 마른 속살에 불 자국이 둥글게 남았다.');
const tusk = material('item.od4.boar-tusk','우두머리 엄니','마른 이끼 언덕에서 찾은 오래된 엄니 끝. 자라면서 먼저 닳아 떨어진 자리다.',8);
const moss = {...material('item.od4.bark-moss','등걸 이끼','오래된 등걸의 아랫면에 얇게 난 부드러운 이끼.'),subcategory:'식물·약재'};
const leaf = keepsake('item.od4.laid-leaf','누운 잎 한 장','이끼못 숯장이가 건넨 잎. 이슬이 올라오는 쪽으로 눕고 마르지 않는다.');

const herb = {id:'item.od5.one-root',name:'한 뿌리 약초',price:4,category:'소모품',subcategory:'물약·비약',
  description:'독 오른 덩굴을 살펴 갈무리한 약초. 잔뿌리의 진을 씻어 먹으면 체력이 조금 돌아온다.',effect:{resource:'hp',amount:4}};
const shell = material('item.od5.softshell-shard','늪 자라 등껍질 조각','늪 자라의 웅덩이 퇴적물에서 건진 등껍질 조각. 겉은 매끈하고 안쪽에 물자국이 겹겹이 남았다.',8);
const reed = {...material('item.od5.night-reed','밤 갈대 섬유','물살 쪽으로만 눕는 갈대의 질긴 속섬유.'),subcategory:'식물·약재'};
const bottle = keepsake('item.od5.firefly-bottle','반딧불 담은 빈 병','사공이 물길 끝을 본 등반자에게 건넨 빈 병. 밤이면 아주 작은 빛이 어리지만 낮에는 빛나지 않는다.');

const room = (index,name,short,kind,terrain,arrive,look,extra={}) => ({
  index,name,short,kind,terrain,water:kind==='end'?'sill':'air',arrive,look,...extra,
});
const links = () => Array.from({length:6},(_,from)=>({from,to:from+1,...(from===5?{needsBoss:true}:{})}));
const common = {moveMinutes:10,lookMinutes:10,gatherMinutes:15,perks:[]};
const rule = (id,name,icon,max,start,limit,lines,surfaceReceipt,surfaceText) => ({
  id,name,icon,max,start,limit,lines,surfaceReceipt,surfaceText,creditGain:0,surfaceMinutes:30,
});
const foe = (id,name,room,habit,clue,answer,extra={}) => ({id,name,room,habit,clue,answer,...extra});

const D2 = {
  ...common,id:'d2',code:'D2',town:'sunveil',gate:'sunveil.qanat',name:'물길굴',fullName:'해가림 물길굴',gateName:'물길굴 입구',tone:'heat',
  summary:'사막 밑으로 이어진 옛 물길. 볕구멍과 그늘진 물가를 오가며 넷째 구멍의 막힘을 찾는다.',
  needs:{event:'qanat-listen',label:'물길굴에서 끊긴 물소리를 들었다',reason:'굴꾼과 넷째 구멍 아래의 막힘을 먼저 확인해 줘.'},
  rule:rule('heat','열기','flame',6,0,6,[['minus','낮에 볕구멍으로 들어가거나 볕 아래 전투 3라운드마다 +1'],
    ['plus','물가 쉼턱에서 −2 · 15분'],['zero','6이 되면 밧줄을 타고 어귀로 · 30분']], '열기가 차 굴꾼의 밧줄로 어귀에 돌아왔다',
    '숨이 뜨거워지고 눈앞이 흔들린다. 굴꾼이 밧줄을 감아 어귀의 그늘까지 끌어 올린다.'),
  rooms:[
    room(0,'입구 구멍','입구 구멍','gate','그늘','굴꾼이 내린 밧줄이 입구 안쪽 벽을 긁는다. 깊은 곳에서 물방울이 제자리에서만 맺힌다.','줄 매듭 바로 아래 그늘은 서늘하다.'),
    room(1,'첫 수평굴','첫 수평굴','hall','마른 굴','모래에 반쯤 묻힌 물때가 허리 높이로 이어진다.','흐르던 물이 낮아질 때 붙은 모래가 층층이 갈린다.'),
    room(2,'셋째 볕구멍 아래','셋째 볕구멍','hall','볕구멍','휘어진 굴 천장에서 둥글게 볕이 든다. 밤이면 돌이 식으며 가볍게 딱 소리를 낸다.','볕이 드는 자리의 금은 물이 흐르는 쪽으로 벌어졌다.',{sun:true}),
    room(3,'두 물길 갈림','두 물길 갈림','fork','갈림','높은 마른 옛굴과 물이 밴 낮은 길이 나란히 쉼턱 쪽을 향한다.','마른 길에는 고운 굴흙이 쌓였고 낮은 길은 그늘과 물기가 오래 남는다.',{gather:{...dryClay,route:'dry',qty:2,spot:'옛굴 턱',text:'볕에 마른 굴흙 두 몫을 고운 체에 거둔다.'}}),
    room(4,'물가 쉼턱','물가 쉼턱','air','서늘한 물가','낮은 돌턱에 흐린 물이 손가락 깊이로 고였다.','쉬어 가던 굴꾼들이 돌턱 아래 마른 고리 하나를 걸어 두었다.',{rest:true,loot:{item:qanatRing,text:'돌턱 아래 걸린 낡은 밧줄 고리를 꺼내 물로 헹군다.'}}),
    room(5,'넷째 구멍 아래','넷째 구멍','boss','볕구멍','머리 위의 넷째 구멍 아래로 모래가 불룩 솟았다. 그 뒤에서 큰 앞발이 흙을 긁는다.','모래를 긁던 앞발이 볕에 닿으면 몸이 한 걸음 물러난다.',{sun:true}),
    room(6,'넷째 구멍 물소리','끝자리 물소리','end','뚫린 물길','쌓인 모래 사이 틈을 걷자 고인 물이 한 번 넘쳐 흐른다. 넷째 구멍 아래에서 물소리가 이어진다.','발아래로 돌아온 물이 낮은 물때를 다시 적신다.'),
  ],
  links:links().flatMap(link=>link.from===2 ? [
    {...link,key:'dry',label:'마른 옛굴로',route:'dry',note:'굴흙 두 몫 · 낮에는 볕이 든다'},
    {...link,key:'water',label:'낮은 물길로',route:'water',note:'그늘 · 조우 가능'},
  ]:[link]),
  foes:[
    foe('leech','모래 거머리',1,'물기가 남은 모래 아래에서 몸을 길게 늘인다','마른 모래가 닿으면 몸을 오므린다','마른 모래로 거머리 앞을 덮는다',{trait:'elusive'}),
    foe('bats','굴 박쥐 떼',2,'홰에서 내려와 날개로 좁은 길을 메운다','머리 위 볕구멍으로 통하는 빈 나선','볕구멍 쪽으로 박쥐 떼를 몰아낸다',{trait:'airborne'}),
    foe('lizard','물 마시는 돌도마뱀',3,'바위턱을 막고 물방울을 혀로 걷어 먹는다','물이 떨어지는 곳마다 먼저 코를 디민다','그늘 쪽에 물 한 바가지를 떠 둔다',{route:'water',trait:'armor'}),
  ],
  boss:{id:'mole',name:'늙은 모래두더지',room:5,trait:'charge',habit:'흙을 퍼서 구멍 아래 막힌 길에 쌓는다',
    clue:'앞발이 볕에 닿을 때마다 턱을 들고 아래쪽으로 물러난다',answer:'볕구멍 아래로 끌어내 길을 비우게 한다',delta:2,
    resolution:'볕 아래를 피해 물러서는 두더지 뒤로 삽이 닿을 자리가 드러난다. 넷째 구멍 아래에 길을 낼 수 있겠다.',
    blockText:'늙은 모래두더지가 막힌 곳을 들락거린다. 비키게 하거나 격파해야 물길이 열린다.',loot:sunstone},
  end:{room:6,image:'./assets/outer-dungeon/d2-qanat.webp',imageAlt:'볕구멍 아래 모래가 걷힌 수로에서 물이 흐른다.',
    scene:'넷째 구멍 아래로 물이 돌아오자 조용하던 굴 끝이 울린다.',chronicle:'해가림 물길굴 넷째 구멍 아래의 막힘을 걷었다. 물길에 다시 물소리가 났다.',
    keepsake:waterJar,keepsakeText:'밧줄을 감아 준 굴꾼이 작은 질항아리를 내민다. 오늘 넷째 구멍에서 돌아온 소리를 잊지 말라고 한다.'},
  deeds:{boss:'늙은 모래두더지가 막은 곳을 열었다',end:'넷째 구멍의 물소리를 되돌렸다'},
  hospitality:{district:'sunveil.shademarket',earned:'end',days:7,
    welcome:'그늘시장의 물장수가 넷째 구멍의 물소리를 들었다며 물 한 잔 값을 낮춰 받는다.'},
  enterText:'굴꾼과 밧줄을 한 번 당겨 맞춘 뒤 첫 구멍 아래로 내려간다. 아래에서 데워진 돌 냄새가 난다.',
  leaveText:'밧줄을 두 번 당기자 굴꾼이 위에서 받아 준다. 물길굴 입구의 그늘로 돌아왔다.',
};

const D3 = {
  ...common,id:'d3',code:'D3',town:'cloudanchor',gate:'cloudanchor.gears',name:'톱니 밑 사슬길',fullName:'구름닻 톱니 밑 사슬길',gateName:'돌톱니 유적',tone:'knot',
  summary:'돌톱니 아래를 도는 사슬길. 마디마다 손님 허리끈을 걸 자리가 있다.',
  needs:{event:'gear-beat',label:'늦게 울리는 톱니의 박자를 확인했다',reason:'톱니지기와 늦은 박자를 먼저 세어 줘.'},
  rule:rule('knot','매듭','link',6,6,0,[['minus','걸고 내려가면 −1 · 15분, 그냥 내려가면 5분'],
    ['plus','쉼 선반에서 허리끈을 감으면 +2'],['zero','매듭 없이 맞으면 한 마디 위로 · 0이면 어귀로']], '허리끈이 다해 줄을 타고 어귀로 올라왔다',
    '마지막 여분의 매듭이 풀렸다. 일행은 남아 있는 줄을 붙들고 첫 선반으로 올라온다.'),
  rooms:[
    room(0,'돌톱니 유적','돌톱니 유적','gate','어귀','마을 돌톱니 가장자리에 붙은 굵은 사슬이 구름 아래로 내려간다.','사슬 앞 고리에는 오래 바랜 손님 매듭 자국이 있다.'),
    room(1,'첫 사슬 마디','첫 사슬','hall','사슬 마디','첫 마디가 발을 얹기 전에 먼저 가늘게 떤다.','찢어진 날개천이 바람을 따라 한쪽 고리에만 모인다.'),
    room(2,'톱니 그늘 선반','그늘 선반','air','쉼 선반','톱니 그림자 속 넓은 선반에서 줄을 풀어 고를 수 있다.','선반 턱에 빠진 돌 이빨 하나가 마른 먼지 속에 묻혔다.',{rest:true,loot:{item:gearTooth,text:'선반 턱에 누운 돌톱니 이 조각을 털어 챙긴다.'}}),
    room(3,'뜬돌 굴','뜬돌 굴','hall','뜬돌 굴','가벼운 뜬돌 껍질이 굴 입구를 오르내린다.','갉은 돌가루가 굴 바깥 바람과 반대로 날린다.'),
    room(4,'바람 갈림목','바람 갈림','fork','바람 갈림','위쪽 사슬은 바람을 정면으로 받고 아래쪽은 톱니 그늘을 돈다.','바람 위쪽 그물에 뜬돌 부스러기가 걸려 있다.',{gather:{...stoneDust,route:'above',spot:'바람 위 그물',text:'그물 매듭 사이에서 떨리는 뜬돌 조각을 집어 넣는다.'}}),
    room(5,'둥지 마디','둥지 마디','boss','사슬 마디','깃으로 엮은 둥지가 두 사슬 사이에 걸려 있다. 큰 구름매가 바람을 등지고 둥지를 가린다.','두 겹 걸 수 있는 고리 뒤에, 둥지를 옮겨 둘 평평한 사슬이 보인다.'),
    room(6,'가장 아래 톱니','아래 톱니','end','톱니 문턱','가장 아래 톱니에 손바닥을 대니 먼 마디에서 오던 박자가 뒤늦게 손목까지 전해진다.','톱니가 스스로 맞물리는 동안 손을 떼고 박자를 센다.'),
  ],
  links:links().flatMap(link=>link.from===3 ? [
    {...link,key:'above',label:'바람 위로',route:'above',note:'열린 사슬 · 뜬돌 그물'},
    {...link,key:'below',label:'바람 아래로',route:'below',note:'톱니 그늘 사슬'},
  ]:[link]),
  foes:[
    foe('crow','날개천 도둑 까마귀',1,'바람받이의 천끝을 잡아 자기 고리로 끌고 간다','느슨한 천이 나부낄 때에만 달려든다','풀린 날개천을 먼 고리에 묶어 둔다',{trait:'airborne'}),
    foe('grub','뜬돌 갉는 구름벌레',3,'바람길로 나온 돌의 속살을 갉아 먹는다','작은 돌이 떨리면 그 아래로 모인다','뜬돌 조각을 굴 안쪽에 걸어 유인한다',{trait:'armor'}),
    foe('wind','사슬바람',4,'바람 위 사슬을 타고 내려와 빈 고리를 세게 친다','묶인 고리 뒤의 바람만 가늘어진다','걸어 둔 매듭에 몸을 낮춰 바람을 흘린다',{route:'above',requiresAnchor:true,trait:'environment'}),
  ],
  boss:{id:'hawk',name:'큰 구름매',room:5,trait:'airborne',habit:'흔들리는 둥지와 톱니 사이에 날개를 펴서 버틴다',
    clue:'둥지를 아래가 아닌 옆 사슬에 놓으면 날개가 떨리지 않는다',answer:'매듭을 두 겹 걸고 둥지를 옆 사슬로 옮긴다',delta:-2,
    resolution:'두 겹 지은 매듭에 몸을 기대 둥지를 옆 사슬로 조금씩 민다. 구름매가 새 자리로 내려앉고 아래 마디가 드러난다.',
    blockText:'큰 구름매와 둥지가 아래 톱니로 내리는 사슬을 가리고 있다.',loot:hawkFeather},
  end:{room:6,image:'./assets/outer-dungeon/d3-lowest-gear.webp',imageAlt:'구름 아래 넓은 돌톱니와 옆을 지나는 낡은 사슬.',
    scene:'돌톱니에 손바닥을 대니 사슬 끝까지 박자가 한 번에 이어진다.',chronicle:'구름닻 톱니 밑 사슬길의 가장 아래 톱니에 손을 댔다. 맞물리는 돌의 박자가 손목까지 전해졌다.',
    keepsake:knot,keepsakeText:'올려 준 톱니지기가 새 박자를 맞춰 종을 친다. 고생한 손에 닳은 허리끈 매듭 하나를 쥐여 준다.'},
  deeds:{boss:'큰 구름매의 둥지 아래 사슬을 열었다',end:'가장 아래 톱니의 박자를 짚고 돌아왔다'},
  hospitality:{district:'cloudanchor.gears',earned:'end',welcome:'줄 회합 종이 더는 늦지 않는다. 톱니지기가 제때 들린 세 번의 종을 손가락으로 함께 센다.'},
  enterText:'손님 허리끈을 조이고 톱니지기에게 줄 회합 종 시각을 다시 듣는다. 사슬이 구름 아래에서 한 번 떤다.',
  leaveText:'사슬 기둥을 짚고 돌톱니 유적 선반으로 올라온다. 밟고 선 돌에서 낮은 박자가 느껴진다.',
};

const D4 = {
  ...common,id:'d4',code:'D4',town:'charwood',gate:'charwood.mosspond',name:'산군숲 깊은 길',fullName:'숯메 산군숲 깊은 길',gateName:'이끼못',tone:'lost',
  summary:'이끼못 너머 누워 있는 잎을 읽어 걷는 숲길. 꽃 핀 발자국이 있는 날에는 금줄을 지킨다.',
  needs:{event:'ribbon-tree',label:'끈나무에 맨 금줄의 뜻을 배웠다',reason:'끈나무에서 금줄의 뜻을 먼저 배워 줘.'},
  rule:rule('lost','헤맴','leaf',3,0,3,[['plus','방을 살피면 누운 잎 방향을 알 수 있다'],
    ['minus','잎과 다른 쪽 · +1, 30분 더 걸림'],['zero','3칸에 이르면 이끼못으로 · 30분']], '헤매다 이끼못으로 되돌아왔다',
    '잎이 멎은 자리를 돌아 나오니, 조금 전 밟았던 이끼못의 젖은 돌이 다시 발에 닿는다.'),
  rooms:[
    room(0,'이끼못','이끼못','gate','못가','못에는 산군숲의 높은 가지가 거꾸로 비친다. 잎 하나가 물가를 스친다.','못에 붙은 잎과 숲길에 누운 잎은 서로 방향이 다르다.'),
    room(1,'끈나무 끝','끈나무 끝','hall','숲길','낡은 끈 하나가 그루터기에 닿을 만큼 늘어졌다. 그 아래에서 검은 깃이 흔들린다.','끈 위가 아니라 떨어진 끝에서 새 부리 자국이 보인다.'),
    room(2,'잎 눕는 숲','잎 눕는 숲','hall','낮은 숲','낮은 가지 아래 눕는 잎 사이로 짐승 발목만 한 길이 이어진다.','바람이 끊겨도 젖은 잎 하나가 같은 쪽으로 기운다.'),
    room(3,'딸깍이 나무','딸깍이 나무','hall','나무 그늘','나무 위에서 마른 딱지 두 개가 맞부딪치는 소리가 난다.','딸깍 소리 사이마다 작은 짐승이 낟알 하나를 옮긴다.'),
    room(4,'묵은 등걸 터','묵은 등걸','hall','등걸 터','옛 숯막이 있던 자리에 굵은 등걸 몇 개가 비스듬히 누웠다.','밑동 그늘의 이끼를 걷자 마른 숯 조각이 보인다.',{loot:{item:charcoal,text:'등걸에 붙은 묵은 숯 덩이를 손으로 받친 채 떼어 낸다.'},
      gather:{...moss,spot:'젖은 등걸',text:'등걸을 드러내지 않을 만큼 이끼를 얇게 뜯는다.'}}),
    room(5,'마른 이끼 언덕','마른 이끼','boss','이끼 언덕','늙은 멧돼지가 마른 이끼 위에서 고개를 낮춘다. 앞발이 잎 사이의 낮은 길을 가리고 있다.','잎이 누운 낮은 자리를 보면 멧돼지의 앞발도 그 쪽으로 겹친다.'),
    room(6,'종열매 나무 보이는 자리','종열매 나무','end','숲 문턱','먼 나뭇가지에 종열매가 보인다. 이 언덕에서 발걸음을 멈춘다.','떨어진 잎 사이로 먼 가지가 한 번 흔들리고 고요해진다.'),
  ],
  links:links(),
  foes:[
    foe('blackbird','끈 끊는 검은 새',1,'헐거운 끈 끝을 부리로 물고 잡아당긴다','풀린 끈이 낮게 흔들릴 때만 내려앉는다','떨어진 끈 끝을 먼 가지에 걸어 둔다',{trait:'airborne'}),
    foe('clicker','딸깍이',3,'가지 위에서 마른 열매 껍질을 맞부딪친다','떨어진 낟알이 굴러갈 때 소리를 멈춘다','떨어진 낟알을 먼 가지 밑으로 굴린다',{trait:'elusive'}),
    foe('boar','묵은 등걸 멧돼지',4,'묵은 등걸의 뿌리를 코로 들춰 길을 막는다','더 깊게 썩은 등걸 쪽 냄새를 오래 맡는다','썩은 껍질을 등걸 반대편에 내려놓는다',{trait:'charge'}),
  ],
  boss:{id:'old-boar',name:'늙은 멧돼지 우두머리',room:5,trait:'charge',habit:'마른 이끼 아래 낮은 자리에서 오래 길을 지킨다',
    clue:'잎이 눕는 쪽에 발을 놓으면 앞발을 물리고 그 낮은 길을 먼저 살핀다',
    answer:'누운 잎 쪽으로 길을 내 준다',requiresValue:0,
    resolution:'누운 잎 방향으로 비켜 선다. 늙은 멧돼지가 남겨 둔 낮은 길을 따라 숲 안쪽으로 물러난다.',
    blockText:'우두머리가 마른 이끼 언덕에 서 있다. 길을 내 주거나 격파해야 먼 나무가 보인다.',loot:tusk},
  end:{room:6,image:'./assets/outer-dungeon/d4-distant-tree.webp',imageAlt:'낮은 숲 가장자리에서 안개 저편의 종열매 나무가 멀리 보인다.',
    scene:'숲 저편 가지 끝에 종열매가 보인다. 이 자리에서 발걸음을 멈춘다.',
    chronicle:'숯메 산군숲 깊은 길을 지나 종열매 나무가 보이는 자리까지 갔다. 나무에는 다가가지 않았다.',
    keepsake:leaf,keepsakeText:'이끼못 가장자리에서 기다리던 숯장이가 한 장의 누운 잎을 내민다. 손바닥 위에서 잎맥이 눕는다.'},
  deeds:{boss:'마른 이끼 언덕의 멧돼지를 지나갔다',end:'종열매 나무가 보이는 자리에서 멈췄다'},
  enterText:'이끼못 가장자리에서 오늘 꽃 핀 발자국이 없는 것을 확인하고, 금줄이 가리킨 숲길로 들어선다.',
  leaveText:'젖은 돌을 하나씩 밟아 이끼못의 바깥길로 돌아온다. 금줄이 물가 위에서 흔들린다.',
};

const D5 = {
  ...common,id:'d5',code:'D5',town:'glowmarsh',gate:'glowmarsh.fireflypath',name:'반딧불 물길',fullName:'반딧늪 반딧불 물길',gateName:'반딧불 길',tone:'light',
  summary:'밤에 반딧불이 그려 주는 좁은 늪길. 등불을 끄고 물살 사이의 빛을 따라간다.',
  needs:{event:'firefly-walk',label:'밤의 반딧불 길을 걸어 보았다',reason:'아이와 함께 반딧불 길을 먼저 걸어 봐야 사공이 물길을 알려 줘.'},
  rule:rule('light','길빛','spark',6,6,0,[['minus','방 이동과 전투 3라운드마다 −1'],
    ['plus','불을 끄고 기다리면 +2 · 15분'],['zero','등불을 켜면 길빛 0 · 사공이 어귀로 데려간다']], '길빛이 사라져 사공과 어귀로 돌아왔다',
    '마지막 빛이 물살에 흩어진다. 늪배 사공이 노를 물에 넣고 줄을 잡아 어귀로 이끈다.'),
  rooms:[
    room(0,'반딧불 길','반딧불 길','gate','늪배 어귀','사공의 작은 배가 말뚝 줄에 묶였다. 그 아래에서 반딧불이 물길 첫 모퉁이를 비춘다.','나무 말뚝의 안쪽 면에 밤낮을 가르는 눈금이 파였다.'),
    room(1,'갈대 물길','갈대 물길','hall','갈대 물길','물살 가까이 기운 갈대가 낮은 길을 감싼다.','밤에 눕는 질긴 갈대를 조금 떼어도 물길은 흐트러지지 않는다.',{gather:{...reed,spot:'갈대 안쪽',text:'물살을 따라 누운 갈대에서 마른 겉잎만 떼어 거둔다.'}}),
    room(2,'덩굴 고랑','덩굴 고랑','hall','물가 고랑','두꺼운 덩굴 한 줄이 물과 땅 사이의 고랑을 건넌다.','위쪽 진과 아래쪽 잔뿌리는 빛깔이 다르다. 덩굴을 가까이 살피면 어디를 거둘지 보인다.',
      {gather:{...herb,foe:'vine',spot:'흰 잔뿌리',text:'독이 든 진에 닿지 않게 흰 잔뿌리를 가려 캐고 물에 씻는다.'}}),
    room(3,'거북 둑','거북 둑','hall','낮은 둑','낮은 흙둑 위에 둥근 등 하나가 물 쪽으로 몸을 돌린다.','등판 앞쪽보다 뒤쪽 물살이 넓다. 큰 거북은 그쪽으로 미끄러져 들어간다.'),
    room(4,'나방 안개','나방 안개','hall','물안개','작은 날갯짓이 물안개가 얇은 곳으로 몰린다.','나방이 따라가는 밝은 물자국의 끝만 희다.'),
    room(5,'늪 자라 웅덩이','자라 웅덩이','boss','웅덩이','큰 자라가 고개를 내민 채 검푸른 물 위의 빛을 따라 눈을 움직인다.','반딧불이 길을 다시 그릴 때마다 자라가 가만히 물 아래로 머리를 넣는다.'),
    room(6,'안개 걷히는 한가운데','늪 한가운데','end','늪 한가운데','안개가 걷히니 반딧불 물길의 가운데가 드러난다. 잔물결 위로 작은 빛이 멀어져 간다.','노를 놓아도 물이 거의 흐르지 않는다. 더 깊이 드는 길은 보이지 않는다.'),
  ],
  links:links(),
  foes:[
    foe('vine','독 오른 덩굴',2,'굵은 줄기에서 끈끈한 진을 내며 고랑을 가린다','독이 오른 줄기 밑 흰 잔뿌리는 약으로 쓸 수 있다','젖은 갈대로 독 오른 줄기를 눕혀 지나간다',{trait:'environment'}),
    foe('turtle','늪 거북',3,'물이 얕아지면 둑의 가장 넓은 자리를 차지한다','넓은 물살에 단단한 등을 먼저 돌린다','넓은 물 쪽에 발을 비켜 거북이 먼저 지나게 한다',{trait:'armor'}),
    foe('moth','물안개 나방',4,'잔물결에 비친 빛을 따라 안개 속을 가른다','직접 켠 불보다 높은 물자국을 오래 맴돈다','밝은 물자국 반대편으로 소리 없이 돌아간다',{trait:'airborne'}),
  ],
  boss:{id:'softshell',name:'가장 늙은 늪 자라',room:5,trait:'armor',habit:'반딧불이 지나기 전에는 웅덩이 가장자리를 넓게 막아선다',
    clue:'불을 끄고 반딧불의 줄이 이어질 때까지 기다리면 물 아래로 가라앉는다',answer:'불을 끈 채 길이 그려질 때까지 기다린다',
    minimumValue:4,answerMinutes:15,resolution:'불이 없는 물 위로 반딧불 띠가 다시 그려진다. 늙은 자라가 천천히 가라앉는 사이에 길이 트인다.',
    blockText:'늙은 자라가 반딧불 물길 가운데에 떠 있다. 길을 다시 그리게 하거나 격파해야 한다.',loot:shell},
  end:{room:6,image:'./assets/outer-dungeon/d5-mist-clearing.webp',imageAlt:'물안개가 걷힌 늪 한가운데로 반딧불 몇 점이 이어진다.',
    scene:'물안개가 한 번 낮게 흩어지고 늪 한가운데에 작은 빛만 떠 있다.',chronicle:'반딧늪 반딧불 물길 끝에서 물안개가 걷히는 늪 한가운데를 보았다.',
    keepsake:bottle,keepsakeText:'사공이 배를 묶고 빈 병 하나를 건넨다. 낮에는 빛나지 않으니 저녁 물가에서 열어 보라고 한다.'},
  deeds:{boss:'가장 늙은 늪 자라가 가린 물길을 열었다',end:'물안개가 걷히는 늪 한가운데를 보았다'},
  enterText:'사공이 기름등을 덮어 두라고 일러 준다. 앞선 반딧불이 갈대 사이 어두운 길을 한 뼘씩 밝힌다.',
  leaveText:'사공이 좁은 쪽 물살을 타고 배를 돌린다. 반딧불 길 첫 말뚝에 줄을 건다.',
};

export const MAINLAND_DUNGEONS = [D2,D3,D4,D5];
export const MAINLAND_DUNGEON_ITEMS = [qanatRing,sunstone,dryClay,waterJar,gearTooth,hawkFeather,stoneDust,knot,charcoal,tusk,moss,leaf,herb,shell,reed,bottle];
