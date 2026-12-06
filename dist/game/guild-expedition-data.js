// 등반자 길드 G2 합동 원정 자료 (GUILD-PLAN.md 4절). 이야기 공고 12편과 정기 공고 틀.
// 세 막: 출발 점검(대장의 지점) → 길 위의 갈림(목적지 층) → 목적과 야영(목적지 층 또는 정해진 쉼터).
// 갈림의 key는 leader(대장 편) · companion(동행 편) · both(절충). 말 전하기 공고는 same · soft · hold.
// 다른 게임 모듈을 불러오지 않는다.

export const EXPEDITION_PREFIX = 'gx';
export const EXPEDITION_ACT_NAMES = Object.freeze(['출발 점검', '길 위의 갈림', '목적과 야영']);
export const EXPEDITION_CHECK_MINUTES = 15;
export const EXPEDITION_FORK_MINUTES = 30;
export const EXPEDITION_CAMP_MINUTES = 240;
export const EXPEDITION_XP = 100;
export const STORY_REWARD = Object.freeze({coins:20, leader:5, companion:3});
export const REGULAR_CADENCE_DAYS = 3;
const ga = word => { const c = word.charCodeAt(word.length - 1) - 0xac00; return word + (c < 0 || c > 11171 ? '이(가)' : c % 28 ? '이' : '가'); };
export const RELAY_OPTIONS = Object.freeze([
  {key:'same', label:'그대로 옮긴다'},
  {key:'soft', label:'부드럽게 바꿔 옮긴다'},
  {key:'hold', label:'옮기지 않는다'},
]);

export const STORY_EXPEDITIONS = Object.freeze([
  {id:'gx01', no:1, title:'다른 사람 편에 보낸 고리', leader:'백해든', companion:'도의현', branch:'redforge', floors:[21, 30],
    purpose:'권양기 고리가 붉은소금 협곡 공백으로 떨어졌다. 건질 수 있는 사람은 도의현뿐이라 길드가 두 사람을 한 조로 묶었다.',
    check:'해든이 권양기 줄 시험표를 펼쳐 놓고 줄 길이를 두 번 잰다. 의현은 지부 문 밖에 서서 들어오지 않는다. 두 사람은 서로 눈을 마주치지 않는다.',
    fork:{relay:true, text:'해든은 망치로 바위를 두드려 고리가 걸린 곳부터 찾자 하고, 의현은 줄부터 매자 한다. 둘은 서로에게 직접 말하지 않는다. 해든의 말이 등반자에게 온다. "줄은 나중이라고 전해."',
      options:[
        {key:'same', result:'"줄은 나중이래요." 의현의 손이 잠깐 멈춘다. 그래도 줄을 먼저 맨다. 해든은 혼자 바위를 두드리기 시작한다.'},
        {key:'soft', result:'"고리 자리를 먼저 찾아 두면 줄을 덜 늘어뜨려도 된대요." 의현이 고개를 끄덕이고, 해든의 망치 소리를 따라 줄 길이를 고친다.'},
        {key:'hold', minutes:30, result:'아무 말도 옮기지 않는다. 해든은 바위를 두드리고 의현은 줄을 맨다. 각자의 소리가 협곡에 따로 울리다가, 한참 뒤에야 같은 자리에서 만난다.'},
      ]},
    camp:{lead:{same:'해든은 모닥불 반대편에 앉는다.', soft:'해든이 모닥불 곁에 자리를 하나 비워 둔다. 의현은 앉지 않지만 그 자리를 본다.', hold:'두 사람은 등반자를 사이에 두고 앉는다.'},
      text:'각자 따로, 예전엔 인양을 마치면 고리를 들고 곧장 작업장에 들어갔다는 이야기를 한다. 왜 틀어졌는지는 둘 다 말하지 않는다. 건져 올린 휜 고리가 모닥불 곁에 놓여 있다.',
      options:[
        {key:'direct', label:'의현이 직접 작업장에 들고 가게 둔다', result:'이튿날 아침, 의현이 고리를 들고 노을쇠 작업장 문턱을 넘는다. 해든은 아무 말 없이 고리를 받아 모루에 올린다.',
          note:'협곡 원정 뒤로 문턱을 한 번 넘었다'},
        {key:'carry', label:'내가 대신 전한다', result:'고리를 해든에게 건넨다. 해든은 고리 안쪽에 남은 의현의 손자국을 한참 본다.',
          note:'협곡의 고리는 남의 손을 거쳐 돌아왔다'},
      ]},
    keepsake:{name:'휜 고리 하나', description:'붉은소금 협곡 공백에서 건져 올린 권양기 고리. 한쪽이 휘었다.'}},
  {id:'gx02', no:2, title:'여백의 한 줄', leader:'사현우', companion:'사현서', extras:['탁나비'], branch:'floodgarden', floors:[11, 20],
    purpose:'물레방앗골 끊긴 보 위에 주민이 건널 얼음다리를 놓는다. 탁나비가 고른 받침돌이 납품된다.',
    check:'현서가 시각표에 출발 시각을 적고, 현우는 받침돌 무게를 손으로 가늠한다. 나비가 고른 돌 세 개가 수레에 실려 있다.',
    fork:{text:'현서는 설계도에 붉은 줄을 긋고, 현우는 "내가 다시 쟀어" 한다.',
      options:[
        {key:'leader', label:'현우가 다시 잰 치수를 따른다', result:'현우의 치수대로 받침돌을 놓는다. 현서는 붉은 줄을 지우지 않고 옆에 작게 "확인"이라고 적는다.'},
        {key:'companion', label:'현서의 붉은 줄을 따른다', result:'현서가 그은 자리로 받침돌을 옮긴다. 현우는 어깨를 으쓱하지만 얼음을 한 겹 더 두껍게 얼린다.'},
        {key:'both', label:'설계도 여백에 내 한 줄을 적는다', check:'WIS', result:'여백에 두 치수를 나란히 적고 가운데 값에 동그라미를 친다. 형제가 동시에 그 동그라미를 내려다본다.'},
      ]},
    camp:{lead:{leader:'현서가 "형 치수가 맞았네" 하고 짧게 말한다.', companion:'현우가 "붉은 줄은 다음에도 그어" 하고 웃는다.', both:'형제가 여백의 동그라미를 번갈아 손가락으로 짚는다.'},
      text:'얼음다리가 밤새 굳는다. 아침이 오면 누가 먼저 다리를 밟을지 정해야 한다. 나비는 자기가 고른 돌에 첫발이 닿는 것까지 보겠다며 수레에 앉아 기다린다.',
      options:[
        {key:'seo', label:'현서가 먼저', result:'현서가 다리를 밟고 뒤를 돌아본다. 현우가 그 발자국을 그대로 따라 밟는다. 나비는 돌에 첫발이 닿는 것을 보고 수레를 끌고 돌아간다.', note:'물레방앗골 얼음다리는 동생이 먼저 밟았다'},
        {key:'woo', label:'현우가 먼저', result:'현우가 먼저 밟고 다리 한가운데서 뛰어 본다. 현서가 시각표에 "첫 통행"을 적는다. 나비는 고개를 끄덕이고 돌아간다.', note:'물레방앗골 얼음다리는 형이 먼저 밟았다'},
        {key:'me', label:'내가 먼저', result:'등반자가 먼저 밟는다. 형제가 양쪽 끝에서 동시에 숨을 내쉰다. 나비는 돌에 첫발이 닿는 것을 보고 수레를 끌고 돌아간다.', note:'물레방앗골 얼음다리 첫발은 함께 간 등반자에게 양보했다'},
      ]},
    keepsake:{name:'설계도 귀퉁이', description:'붉은 줄과 동그라미가 겹친 얼음다리 설계도 귀퉁이.'}},
  {id:'gx03', no:3, title:'지붕 아래 이야기', leader:'단우주', companion:'남라온', branch:'fourways', floors:[11, 40],
    purpose:'층 하나가 주저앉아 길드 지도가 틀렸다. 우주와 라온이 지도를 고치러 간다.',
    check:'우주가 어제 지도와 오늘 기억을 맞춘다. 라온은 태엽새 태엽을 감으며 수정판 몇 장을 챙긴다.',
    fork:{text:'태엽새가 오늘 본 지붕과 우주가 어제 걸은 골목이 다르다. 어느 쪽을 믿고 들어갈지 정해야 한다.',
      options:[
        {key:'leader', label:'우주의 골목으로 들어간다', result:'우주가 앞장선다. 골목은 반쯤 무너졌지만 발밑 돌은 기억과 같다. 라온이 "새는 거짓말 안 하는데" 하고 중얼거린다.'},
        {key:'companion', label:'태엽새의 지붕을 따라간다', result:'수정판의 지붕을 따라 지붕 위로 오른다. 우주는 아래 골목을 내려다보며 이름 하나를 속으로 부른다.'},
        {key:'both', label:'수정판과 기억을 겹쳐 본다', minutes:30, result:'수정판을 펼쳐 우주의 골목 이름을 지붕 위에 하나씩 적는다. 위와 아래가 한 장에 겹친다.'},
      ]},
    camp:{lead:{leader:'라온이 수정판 한 장을 우주 쪽으로 밀어 준다.', companion:'우주가 지붕 그림 위에 골목 이름 하나를 적어 넣는다.', both:'둘은 한 장의 수정판을 양쪽에서 붙잡고 있다.'},
      text:'수정판을 사이에 두고 지붕 위와 지붕 아래를 맞춘다. 우주는 지붕 아래 살던 사람들의 이야기를, 라온은 지붕 위에서 본 새 길을 말한다. 길드 지도가 고쳐진다.',
      options:[
        {key:'hang', label:'고친 지도를 출장소에 걸자고 한다', result:'고친 지도가 네갈래 출장소 벽에 걸린다. 서기가 옛 지도를 걷어 서랍에 넣는다.', note:'지붕 위와 지붕 아래를 한 장에 맞췄다'},
        {key:'names', label:'옛 골목 이름을 여백에 남기자고 한다', result:'지도 여백에 옛 골목 이름이 작게 적힌다. 우주가 그 글씨를 한 번 손가락으로 쓸어 본다.', note:'고친 지도 여백에 옛 골목 이름을 남겼다'},
      ]},
    keepsake:{name:'지붕을 찍은 수정판', description:'태엽새가 찍은 지붕 위에 골목 이름이 연필로 적힌 수정판.'}},
  {id:'gx04', no:4, title:'물잔에 뜬 고리', leader:'하늘', companion:'채이레', branch:'sailport', floors:[71, 80],
    purpose:'하늘의 짧은 징조에 고리가 보였다. 하늘은 유물이라 믿고, 이레는 봉인 문양을 읽으러 따라간다.',
    check:'하늘이 물잔에 뜬 고리 그림을 보여 준다. 이레는 그림을 뒤집어 보더니 아무 말 없이 장갑을 챙긴다.',
    fork:{text:'징조가 가리킨 얼음 속에 무언가 빛난다. 하늘은 캐자 하고, 이레는 "유물이 아니다" 한다.',
      options:[
        {key:'leader', label:'하늘 말대로 얼음을 깬다', result:'얼음을 깨자 빛이 흩어진다. 안에는 아무것도 없다. 하늘은 손바닥에 남은 물방울을 오래 본다. 이레가 "그래도 봤잖아요" 한다.'},
        {key:'companion', label:'이레 말대로 깨지 않고 지켜본다', result:'깨지 않고 기다리자 빛이 천천히 움직인다. 하늘은 서운한 얼굴로 입술을 깨물지만 눈은 빛을 따라간다.'},
        {key:'both', label:'빛이 어디서 오는지 함께 올려다본다', minutes:30, result:'셋이 함께 천장을 올려다본다. 얼음 천장의 물방울 하나가 빛을 만들고 있다.'},
      ]},
    camp:{lead:{leader:'하늘이 젖은 손바닥을 모닥불에 말린다.', companion:'하늘은 한동안 이레 쪽을 보지 않는다.', both:'하늘과 이레가 같은 천장 쪽을 번갈아 올려다본다.'},
      text:'고리는 얼음 천장의 물방울이 만든 빛이었고, 그 빛이 돌아갈 길을 가리킨다. 모닥불 곁에서 이레가 등반자에게 묻는다. "오늘 본 것 가운데 짚이는 게 있었어요?"',
      options:[
        {key:'path', label:'물방울 빛이 길을 가리킨 것', result:'이레가 고개를 끄덕인다. 하늘은 징조 그림에 물결 하나를 더 그린다.', note:'장례빙하의 고리는 돌아갈 길이었다'},
        {key:'faith', label:'하늘이 끝까지 믿은 것', result:'하늘이 놀란 얼굴로 등반자를 본다. 이레는 "그것도 짚이는 거죠" 하고 웃는다.', note:'장례빙하에서 믿음 하나를 함께 지켜봤다'},
        {key:'unsure', label:'잘 모르겠다고 한다', result:'이레가 "그럼 다음에 또 물을게요" 한다. 하늘은 그림을 접어 품에 넣는다.', note:'장례빙하의 고리는 아직 풀리지 않았다'},
      ]},
    keepsake:{name:'물결을 하나 더 그린 징조 그림', description:'물잔에 뜬 고리 그림. 가장자리에 물결 하나가 더 그려져 있다.'}},
  {id:'gx05', no:5, title:'수첩의 귀항 시각', leader:'위재이', companion:'사현서', branch:'sailport', floors:[31, 40], campPlace:'tower38', needsExplored:38,
    purpose:'유물 운송 호위. 재이가 유물을 잠재운 뒤 38층 요양소로 내려간다.',
    check:'현서가 귀항 시각표를 펼친다. 재이는 왼쪽 안주머니의 수첩을 두 번 만져 본다.',
    fork:{text:'상자 속 유물이 날뛴다. 재이는 맨손으로 붙잡겠다 하고, 현서는 칼로 상자를 막는 동안 다른 길로 돌자 한다.',
      options:[
        {key:'leader', label:'재이에게 맡긴다', result:'재이가 맨손으로 유물을 붙잡는다. 유물이 잠잠해지고, 재이는 잠깐 먼 곳을 본다. 현서가 말없이 재이의 어깨를 짚는다.'},
        {key:'companion', label:'현서가 막는 동안 다른 길로 돈다', minutes:30, result:'현서가 칼집으로 상자 뚜껑을 누른다. 먼 길을 돌아 유물이 저절로 잠든다. 재이는 "괜찮은데" 하며 웃는다.'},
        {key:'both', label:'상자를 함께 붙잡고 천천히 걷는다', check:'WIS', result:'셋이 상자를 나눠 붙잡고 걸음을 맞춘다. 유물은 흔들림 속에 잠든다.'},
      ]},
    camp:{lead:{leader:'재이는 요양소 문 앞에서 잠깐 걸음을 멈춘다.', companion:'재이가 현서에게 "다음엔 내가 막을게" 한다.', both:'세 사람의 손에 상자 끈 자국이 똑같이 남았다.'},
      text:'38층 요양소에 닿는다. 재이가 "오늘 처음 뵙나요?" 하고 묻는다. 재이의 수첩이 펼쳐져 있다. 무엇을 적어 줄까.',
      options:[
        {key:'name', label:'이름을 적어 준다', result:'수첩에 이름 한 줄을 적어 준다. 해원결이 "오늘도 왼쪽 안주머니지요?" 하며 수첩을 넣어 준다. 현서는 귀항 시각을 적는다.', note:'요양소 수첩에 등반자 이름이 한 줄 올랐다'},
        {key:'today', label:'오늘 한 일을 적어 준다', result:'오늘의 호위를 짧게 적어 준다. 해원결이 "오늘도 왼쪽 안주머니지요?" 하며 수첩을 넣어 준다. 현서는 귀항 시각을 적는다.', note:'재이의 수첩에 오늘의 호위가 적혔다'},
        {key:'gukbap', label:'국밥값을 적어 준다', result:'"국밥 한 그릇 빚짐"이라고 적어 준다. 재이가 소리 내어 웃는다. 해원결이 수첩을 왼쪽 안주머니에 넣어 준다. 현서는 귀항 시각을 적는다.', note:'재이의 수첩에 국밥값 한 줄이 남았다'},
      ]},
    keepsake:{name:'재이 수첩의 찢어진 한 장', description:'위재이 수첩에서 찢어 건넨 한 장. 귀항 시각이 적혀 있다.'}},
  {id:'gx06', no:6, title:'불 붙이지 않은 궐련', leader:'사공묵', companion:'천태율', branch:'bellgate', floors:[41, 50],
    purpose:'잿눈 대장간 화실 층 주민이 아래로 피난한다. 묵은 후미를 맡고, 태율은 계단참마다 다친 사람을 본다.',
    check:'묵이 피난 행렬 명단을 거꾸로 읽으며 맨 뒤 사람부터 센다. 태율은 붕대를 넉넉히 챙긴다.',
    fork:{text:'계단참마다 다친 사람이 있다. 태율은 상처를 다 받겠다 하고, 묵은 쉬게 하려 한다.',
      options:[
        {key:'leader', label:'묵의 말대로 태율을 쉬게 한다', result:'태율이 마지못해 계단에 앉는다. 다친 사람들은 붕대로 버틴다. 태율은 "다음 참에서는 내가 할게요" 하고 일어난다.'},
        {key:'companion', label:'태율의 말대로 상처를 받게 둔다', result:'태율이 상처를 하나씩 옮겨 받는다. 묵은 행렬 맨 뒤에서 태율의 걸음이 느려지는 것을 본다.'},
        {key:'both', label:'"담배 한 대 빌리자" 하며 둘을 계단에 앉힌다', minutes:30, result:'묵에게 궐련을 빌리며 계단에 앉는다. 태율도, 묵도 따라 앉는다.'},
      ]},
    camp:{lead:{leader:'태율이 붕대를 감다 말고 묵을 흘끗 본다.', companion:'묵이 태율의 걸음에 맞춰 후미를 늦춘다.', both:'셋이 계단에 앉은 그대로 피난 행렬이 지나간다.'},
      text:'계단참에 나란히 앉는다. 묵은 불을 붙이지 않은 궐련을 태율의 등이 벽에서 떨어질 때까지 들고 있다.',
      options:[
        {key:'sit', label:'말없이 곁에 앉아 있는다', result:'아무도 말하지 않는다. 행렬 마지막 사람이 계단을 내려가자 묵이 궐련을 주머니에 넣는다.', note:'잿눈 계단참에 나란히 앉았다'},
        {key:'water', label:'태율에게 물 한 모금을 건넨다', result:'태율이 물을 마시고 묵에게 병을 넘긴다. 묵은 한 모금 마시고 궐련을 등반자에게 건넨다.', note:'잿눈 계단참에서 물 한 모금을 나눴다'},
      ]},
    keepsake:{name:'불 붙이지 않은 궐련', description:'사공묵이 끝내 불을 붙이지 않은 궐련 한 개비.'}},
  {id:'gx07', no:7, title:'장부 첫 장의 미결', leader:'남궁헌', companion:'연혜성', branch:'floodgarden', floors:[1, 10],
    purpose:'길드 귀환 장부 맨 앞장에 옛 원정대가 숲 주민에게 "돌려주겠다"고 적은 약속이 미결로 남았다. 헌이 그 자리의 과거를 열람한다.',
    check:'헌이 장부 맨 앞장을 펼친다. 혜성은 찻주전자를 챙기며 "약속은 사람이 갚는 거예요" 한다.',
    fork:{text:'헌은 옛 약속대로 하자 하고, 혜성은 지금 그 약속을 감당할 사람의 말을 먼저 듣자 한다.',
      options:[
        {key:'leader', label:'옛 약속대로 한다', result:'헌이 장부의 문구 그대로 돌려줄 것을 챙긴다. 혜성은 "그래도 먼저 물어봐요" 하고 덧붙인다.'},
        {key:'companion', label:'지금 사람의 말을 먼저 듣는다', result:'혜성이 약속을 받은 집의 지금 사람을 찾아 마주 앉는다. 헌은 장부를 덮고 듣는다.'},
        {key:'both', label:'옛 문구와 지금 말을 나란히 놓는다', check:'WIS', result:'옛 문구와 지금 사람의 말을 나란히 놓는다. 혜성이 등반자가 속으로 삼킨 말까지 읽고 웃는다.'},
      ]},
    camp:{lead:{leader:'혜성이 찻잔을 하나 더 꺼낸다.', companion:'헌이 장부 여백에 지금 사람의 이름을 적는다.', both:'헌과 혜성이 장부를 사이에 두고 마주 앉는다.'},
      text:'약속을 받은 집의 지금 사람과 찻상에 앉는다. 헌은 다 읽은 뒤 찻주전자를 혜성 쪽으로 민다.',
      options:[
        {key:'seal', label:'헌과 혜성이 장부에 도장을 찍게 한다', result:'두 사람이 나란히 도장을 찍는다. 미결이라는 글자가 지워진다.', note:'장부 첫 장의 미결에 함께 도장을 찍었다'},
        {key:'resident', label:'숲 주민이 직접 도장을 찍게 한다', result:'숲 주민이 제 손으로 도장을 찍는다. 헌이 그 도장을 오래 들여다본다.', note:'숲 주민이 장부 첫 장에 제 손으로 도장을 찍었다'},
      ]},
    keepsake:{name:'미결 도장이 지워진 장부 한 장', description:'귀환 장부 첫 장의 사본. 미결이라는 글자 위에 도장이 찍혀 있다.'}},
  {id:'gx08', no:8, title:'양말 주인', leader:'차무연', companion:'도의현', extras:['윤가람'], branch:'sailport', floors:[31, 40],
    purpose:'배에서 떨어진 곡물 자루가 아래층 바위턱에 걸렸다. 가람이 망루에서 겨누고, 의현이 건진다.',
    check:'무연이 사람을 두 번 센다. 한 번은 맞고, 한 번은 가람이 망루에 올라가 있어 하나가 모자란다.',
    fork:{text:'의현이 줄을 몇 번이나 다시 살핀다. 무연은 배를 지켜야 한다. 의현 곁에서 무슨 이야기를 건넬까.',
      options:[
        {key:'leader', label:'배 위의 무연 이야기를 한다', result:'"무연 씨는 사람을 꼭 두 번 세더라고요." 의현이 웃음을 참으며 줄을 당긴다. 배 위에서 무연이 "들렸어요" 한다.'},
        {key:'companion', label:'오늘 먹은 것 이야기를 한다', result:'의현은 대꾸하지 않지만 매듭 살피는 횟수를 세 번에서 두 번으로 줄인다.'},
        {key:'both', label:'내 이야기를 한 줄 꺼낸다', result:'자기 이야기를 한 줄 꺼낸다. 의현이 처음으로 고개를 돌려 이쪽을 본다. 망루의 가람이 화살을 거둔다.'},
      ]},
    camp:{lead:{leader:'무연이 사람을 다시 센다. 이번에는 한 번에 맞는다.', companion:'의현이 줄을 감으며 콧노래를 반 소절 흥얼거린다.', both:'의현이 이쪽 이야기의 뒷부분을 묻는다.'},
      text:'자루를 건져 배에 싣는다. 자루 사이에 너무 크게 뜬 양말 한 짝이 끼어 있다. 의현이 묻는다. "그 양말 주인은 구했어요?"',
      options:[
        {key:'mine', label:'내가 양말 주인이 된다', result:'양말을 받아 든다. 의현이 "그럼 됐네요" 하고, 무연은 승객 명단 끝에 이름 하나를 더 적는다.', note:'너무 큰 양말 한 짝은 등반자가 맡았다'},
        {key:'muyeon', label:'무연에게 돌려준다', result:'양말을 무연에게 건넨다. 무연은 그것을 배 난간에 널어 말린다.', note:'양말 한 짝이 무연의 배로 돌아갔다'},
      ]},
    keepsake:{name:'너무 크게 뜬 양말 한 짝', description:'곡물 자루 사이에 끼어 있던 양말. 누구 발에도 맞지 않게 크다.'}},
  {id:'gx09', no:9, title:'식지 않은 감자', leader:'강서하', companion:'탁나비', extras:['백해든'], branch:'redforge', floors:[41, 50],
    purpose:'대모루 화실 수리용 석재를 끌어 올린다. 백해든이 하층 입구에서 받는다.',
    check:'서하가 예인조 줄을 세운다. 나비는 석재 표면의 침식 자국을 손톱으로 긁어 본다.',
    fork:{text:'서하는 지금 당기자 하고, 나비는 침식 자국을 보고 돌을 도로 내리자 한다.',
      options:[
        {key:'leader', label:'지금 당긴다', result:'서하의 구령에 줄이 팽팽해진다. 돌은 올라오지만 모서리가 한 번 깨진다. 나비가 "거봐요" 한다.'},
        {key:'companion', label:'돌을 도로 내린다', minutes:30, result:'돌을 내려 침식 자국을 피해 다시 묶는다. 서하는 예인조를 쉬게 하며 투덜댄다.'},
        {key:'both', label:'쉼참부터 한다', minutes:30, result:'모두 쉼참에 앉는다. 나비가 그사이 돌을 돌려 묶고, 서하는 숨을 고른 예인조와 단번에 끌어올린다.'},
      ]},
    camp:{lead:{leader:'서하가 깨진 모서리를 손바닥으로 쓸어 본다.', companion:'서하가 "다음엔 네 말부터 들을게" 한다.', both:'예인조가 쉼참 자리를 그대로 모닥불 자리로 쓴다.'},
      text:'나비가 찐 감자를 예인조 몫까지 나눈다. 하층 입구에서 해든이 돌을 받고, 서하 옆자리를 비운다.',
      options:[
        {key:'seoha', label:'서하에게 감자를 하나 더 건넨다', result:'서하가 "배고프다는 말은 안 했는데" 하며 받는다. 나비가 보자기를 다시 묶는다.', note:'잿눈에서 식지 않은 감자를 나눴다'},
        {key:'haedeun', label:'해든 옆에도 감자를 둔다', result:'해든은 감자를 받아 들고 서하 옆에 앉는다. 나비가 보자기를 비운다.', note:'감자 보자기가 해든에게까지 닿았다'},
      ]},
    keepsake:{name:'그을린 감자 보자기', description:'탁나비가 감자를 싸 온 보자기. 화실 열기에 한쪽이 그을렸다.'}},
  {id:'gx10', no:10, title:'번진 주소', leader:'원새벽', companion:'위새봄', branch:'bellgate', floors:[1, 30],
    purpose:'비에 주소가 번진 편지 한 묶음. 새봄이 문고리 그림으로 주소를 알아본다.',
    check:'새벽이 편지 묶음을 펼치고, 새봄은 문고리 그림을 하나씩 대조한다.',
    fork:{text:'편지 받을 집이 옮겨 갔다. 옛 주소로 갈지, 이웃 말을 믿고 새 집으로 갈지.',
      options:[
        {key:'leader', label:'옛 주소로 간다', result:'옛 집 문고리에 편지를 건다. 새벽은 "편지는 집을 기억해요" 한다. 새봄은 장부에 물음표를 남긴다.'},
        {key:'companion', label:'이웃 말을 믿고 새 집으로 간다', result:'이웃이 가리킨 새 집을 찾아간다. 새봄이 새 문고리를 그려 두며 장부를 고친다.'},
        {key:'both', label:'두 곳에 다 들른다', minutes:30, result:'옛 집에 쪽지를 남기고 새 집에 편지를 건넨다. 새벽과 새봄이 각자 한 군데씩 문을 두드린다.'},
      ]},
    camp:{lead:{leader:'새봄이 장부의 물음표를 지우지 않는다.', companion:'새벽이 새 문고리 그림을 오래 본다.', both:'두 사람의 문고리 그림이 한 장에 나란히 있다.'},
      text:'편지를 다 돌리고 나니 마지막 한 통은 주인이 없다.',
      options:[
        {key:'boat', label:'새벽의 막배 바구니에 둔다', result:'새벽이 편지를 막배 바구니 맨 위에 올린다. "언젠가 누가 물으러 와요."', note:'주인 없는 편지는 막배 바구니에 실렸다'},
        {key:'lost', label:'길드 유실 우편함에 맡긴다', result:'새봄이 편지를 길드 유실 우편함에 넣고 장부에 날짜를 적는다.', note:'주인 없는 편지를 길드 유실 우편함에 맡겼다'},
      ]},
    keepsake:{name:'문고리 그림 쪽지', description:'위새봄이 그린 문고리 그림. 옛 집과 새 집의 문고리가 나란히 있다.'}},
  {id:'gx11', no:11, title:'기름 먹는 등', leader:'미리암', companion:'채이레', branch:'floodgarden', floors:[31, 40],
    purpose:'온실 겨울 등불로 쓸 등불버섯을 고른다.',
    check:'미리암이 온실 등잔 크기를 손뼘으로 잰다. 이레는 봉인 끈을 넉넉히 챙긴다.',
    fork:{text:'미리암은 가장 밝은 것을 고르고, 이레는 곁에 선 사람의 기운을 끄는 종류라며 봉한다.',
      options:[
        {key:'leader', label:'가장 밝은 것을 고른다', result:'미리암이 가장 밝은 버섯을 딴다. 이레가 말없이 봉인 끈을 한 번 감아 둔다.'},
        {key:'companion', label:'이레 말대로 봉한다', result:'이레가 버섯을 봉한다. 미리암은 아쉬운 듯 한 번 더 돌아본다.'},
        {key:'both', label:'잎 뒷면을 비춰 본다', check:'WIS', result:'셋이 잎 뒷면을 비춰 보며 기운을 덜 먹는 버섯을 찾는다.'},
      ]},
    camp:{lead:{leader:'이레가 봉인 끈 매듭을 한 번 더 확인한다.', companion:'미리암이 봉한 버섯을 바구니 맨 아래에 둔다.', both:'잎 뒷면을 비춘 등잔이 아직 따뜻하다.'},
      text:'둘이 잎 뒷면을 비춰 보며 덜 밝은 버섯을 고른다. 값을 깎는 쪽은 미리암이다.',
      options:[
        {key:'price', label:'미리암 편에서 값을 거든다', result:'버섯값이 반으로 깎인다. 이레가 어이없다는 듯 웃는다.', note:'덜 밝은 등불버섯을 함께 골랐다'},
        {key:'seal', label:'이레의 봉인을 돕는다', result:'봉인 끈을 함께 묶는다. 미리암은 봉한 버섯 하나를 온실 구석에 두겠다고 한다.', note:'봉인한 등불버섯 하나를 온실 구석에 두기로 했다'},
      ]},
    keepsake:{name:'굵은 심지 한 토막', description:'온실 겨울 등잔에 쓰고 남은 굵은 심지.'}},
  {id:'gx12', no:12, title:'각설탕 점호', leader:'티스푼 경', companion:'도레', extras:['오디'], branch:'hq', floors:[161, 170],
    purpose:'길드 본부에 처음으로 100층 위에서 공고가 왔다. 모로의 우편로로 도착한 설탕 마차 호위.',
    check:'티스푼 경이 각설탕 상자를 하나씩 세며 점호한다. 도레는 깃털 펜 끝을 다듬는다.',
    fork:{text:'깃발을 높이 들 사람부터 정해야 첫발을 뗄 수 있다.',
      options:[
        {key:'leader', label:'티스푼 경이 든다', result:'티스푼 경이 손수건 깃발을 높이 든다. 도레는 먹비에 지워진 길을 깃털로 다시 그린다.'},
        {key:'companion', label:'도레가 든다', result:'도레가 깃발을 들고, 다른 손의 깃털로 지워진 길을 다시 그린다. 티스푼 경은 점호를 두 번 한다.'},
        {key:'both', label:'내가 든다', result:'깃발을 높이 든다. 티스푼 경이 그 아래에서 점호하고, 도레가 지워진 길을 다시 그린다.'},
      ]},
    camp:{lead:{leader:'티스푼 경이 깃발을 식탁 다리에 기대 세운다.', companion:'도레의 깃털 끝에 먹물이 말라 있다.', both:'깃발을 든 팔이 아직 뻐근하다.'},
      text:'마차가 끈끈한 자국에 걸리자 각설탕을 센다. 하나가 모자란다. 오디가 등반자 망토 어깨에 한 겹을 대 준다.',
      options:[
        {key:'road', label:'모자란 하나는 길에 준 것으로 한다', result:'티스푼 경이 고개를 끄덕인다. 길드 장부에 처음으로 100층 위 이름이 오른다.', note:'긴 식탁 길에 각설탕 하나를 남겼다'},
        {key:'recount', label:'끝까지 다시 센다', result:'자루 밑에서 각설탕 하나가 나온다. 티스푼 경이 가장 큰 소리로 점호를 마친다. 길드 장부에 처음으로 100층 위 이름이 오른다.', note:'각설탕 점호를 끝까지 다시 셌다'},
      ]},
    keepsake:{name:'식탁 기사단 손수건 깃발', description:'티스푼 경의 호위 대열이 들던 손수건 깃발의 작은 사본.'}},
]);
export const storyExpeditionById = new Map(STORY_EXPEDITIONS.map(story => [story.id, story]));

// 정기 공고: 지점 단골이 자기 직업 일로 내는 짧은 원정. 대장 한 명과 등반자.
export const REGULAR_KINDS = Object.freeze([
  {id:'escort', name:'채집 호위', material:'item.town.herb-bundle',
    purpose:leader => ga(leader) + ' 필요한 약초와 재료를 거두는 동안 곁을 지킨다.',
    options:[
      {key:'leader', label:'대장이 고른 자리에서 망을 본다', minutes:30, result:'대장이 고른 자리에서 망을 본다. 채집은 무탈하게 끝난다.'},
      {key:'mine', label:'내가 아는 다른 자리를 권한다', minutes:45, result:'다른 자리를 권한다. 조금 돌았지만 바구니가 더 찬다.'},
    ]},
  {id:'survey', name:'측량', material:'item.town.copper-wire',
    purpose:leader => ga(leader) + ' 그 층의 길과 높이를 다시 잰다. 줄 끝을 잡아 줄 사람이 필요하다.',
    options:[
      {key:'leader', label:'대장이 정한 순서대로 줄을 잡는다', minutes:30, result:'대장이 정한 순서대로 줄을 옮겨 잡는다. 수치가 깔끔하게 맞는다.'},
      {key:'mine', label:'눈에 띈 지름길도 재 보자고 한다', minutes:45, result:'지름길까지 재 본다. 장부에 한 줄이 더 붙는다.'},
    ]},
  {id:'haul', name:'운반', material:'item.town.hemp-cord',
    purpose:leader => ga(leader) + ' 그 층에 둔 짐을 지부로 옮긴다. 한쪽 끝을 들어 줄 사람이 필요하다.',
    options:[
      {key:'leader', label:'대장이 정한 길로 짐을 든다', minutes:30, result:'정해진 길로 짐을 든다. 쉬는 자리마다 대장이 끈을 고쳐 묶는다.'},
      {key:'mine', label:'짐을 나눠 두 번에 옮기자고 한다', minutes:45, result:'짐을 나눠 두 번에 옮긴다. 느리지만 아무것도 떨어뜨리지 않는다.'},
    ]},
  {id:'appraise', name:'감정 동행', material:'item.town.beeswax',
    purpose:leader => ga(leader) + ' 그 층에서 나온 물건을 감정하러 간다. 물건을 들어 비춰 줄 사람이 필요하다.',
    options:[
      {key:'leader', label:'대장이 시키는 대로 비춰 든다', minutes:30, result:'대장이 시키는 각도로 물건을 비춰 든다. 감정이 금방 끝난다.'},
      {key:'mine', label:'눈에 띈 흠을 먼저 말한다', minutes:30, result:'눈에 띈 흠을 먼저 말한다. 대장이 잠깐 놀라더니 장부에 그 흠을 적는다.'},
    ]},
]);
export const regularKindById = new Map(REGULAR_KINDS.map(kind => [kind.id, kind]));
export const regularCoins = floor => Math.min(16, 8 + Math.floor(floor / 10));

export const EXPEDITION_KEEPSAKE_ITEMS = Object.freeze(STORY_EXPEDITIONS.map(story => Object.freeze({
  id:'item.guild.' + story.id, name:story.keepsake.name, category:'기념품', subcategory:'선물·기념품',
  description:story.keepsake.description + ' (길드 합동 원정 「' + story.title + '」 기념품 · 팔거나 건넬 수 없다)', bound:true, guildExpedition:story.id,
})));
export const expeditionKeepsakeFor = id => EXPEDITION_KEEPSAKE_ITEMS.find(item => item.guildExpedition === id) || null;
