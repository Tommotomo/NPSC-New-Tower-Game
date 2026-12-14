import {perkSpecForRecord} from './affinity-perks.js';
import {reportsToPlayer} from './party-story.js';
import {characterAffinities} from './affinity.js';
import {partyRoster} from './party.js';

// Private game scenes, kept out of the Atlas, ordinary records and voice samples.
// A margin is for the reader alone. Never include it in speaker context.
// The cue and its editable question must make sense before the answer is known.
const episode=(keyword,question,title,scene,line,margin='')=>({keyword,question,title,scene,line,margin});
const stories={
  단우주:[
    episode('덮어 둔 그릇','덮어 둔 그릇이 그대로네요. 요즘은 언제 밥 먹고 언제 자요?',
      '덮어 둔 그릇','우주가 그릇을 덮은 종이를 들었다. 아침에 써 둔 수위표였다. 반대편에는 그다음 날 아침 수위까지 적혀 있었다.',
      '요즘 하루에 열아홉 시간쯤 계산해. 자는 건 평균 두 시간 사십 분. 잠이 안 올 때도 있고, 내가 안 잘 때도 있어. 오늘은 내가 안 잤어.'),
    episode('북쪽 골목','옛 지도에 그려진 북쪽 골목은 어떤 곳이었어요?',
      '북쪽으로 난 골목','옛 지도 위로 금빛 눈이 한참 머물렀다. 우주의 발끝이 작업대 밑 맨바닥에서 길 하나를 끝까지 따라갔다.',
      '주민회 지도를 맡고 두 번째 해였어. 북쪽 거주 구역을 막아야 한다고 계산한 게 나야. 다시 해도 답은 같아. ⋯그 뒤로는 명단을 읽는 게 얼굴 보는 것보다 빨라. 얼굴을 보면 자꾸 같은 줄을 읽어.')
  ],
  천태율:[
    episode('떨리는 손','치료가 끝나면 떨리는 손을 감추던데, 그때 많이 아파요?',
      '불이 세 번 꺼진 날','계단참이 다 비고 나서야 태율이 벽을 타고 주저앉았다. 떨리는 손에서 불씨가 세 번 꺼졌다. 이번에는 일어나는 시늉도 하지 않았다.',
      '아이고, 이놈의 손. ⋯가끔은 옮겨 받는 그 순간에, 이 사람이 이제 죽는구나 하는 것까지 같이 와. 그거 지나가면 괜찮아. 진짜로.'),
    episode('스물한 살 겨울','스물한 살 겨울에 무슨 일이 있었는지 물어봐도 돼요?',
      '스물한 살 겨울','수레가 멀어지고도 태율은 한동안 손바닥을 펴고 있었다. 안대 끈에 닿았던 손이 천천히 내려왔다.',
      '그 겨울에 같이 수레에 치였어. 난 왼눈을 다쳤고, 내가 좋아하던 사람은 그날 밤에 죽었어. 살릴 수는 없었어. 근데 아픈 건 좀 나눠 가질 수 있었거든. ⋯내가 겁나서 손을 못 잡았다. 혼자 다 아프게 뒀어. 그래서 아직도 내가 낼 몫이 남은 거 같아. 내가 누구한테 받겠노.')
  ],
  모세:[
    episode('접힌 사탕 종이','접힌 사탕 종이를 가만히 보고 있던데, 무슨 생각 했어요?',
      '사탕이 다 녹도록','사탕이 다 녹았는데도 모세는 빈 종이를 접고 또 접었다. 몇 번을 접으니 작은 창문 하나가 남았다.',
      '떠나고 싶다는 생각이 들렸어. 난 그 사람이 여길 싫어하는 줄 알았지. 집에 두고 온 개가 걱정된 거였는데. 이상하지. 사람 속을 이렇게 많이 듣고도, 이젠 누구 말도 선뜻 못 믿겠어.'),
    episode('옛 이름','모세라고 불리기 전의 옛 이름을 들려줄 수 있어요?',
      '처음 불리던 이름','모세가 종이 끝에 세 글자를 적었다. 글자를 가리던 손끝이 한 글자씩 물러났다.',
      '홍여울. 처음엔 그렇게 불렸어. 가나안을 세우면서 옛 이름을 두고 왔지. ⋯네가 한 번만 불러 줄래. 그 이름으로 돌아가고 싶어질까 봐, 아직은 네 앞에서만 듣고 싶어.')
  ],
  주연호:[
    episode('처마 밑 곶감','어릴 때 처마 밑 곶감은 누구랑 만들었어요?',
      '처마 아래 곶감','연호가 감 하나를 얇게 깎았다. 껍질이 끊기지 않고 빈 그릇 안에 한 바퀴씩 감겼다.',
      '제가 태어나기 전에 아버지가 떠났습니다. 어머니는 제가 세 살이 되기 전에요. 할머니는 이걸 말리면서 쓴 것도 말리면 달아진다고 하셨습니다. 무슨 뜻이었는지 여쭤볼 걸 그랬습니다.'),
    episode('등을 토닥이는 법','누가 울 때 등을 토닥이는 법은 어떻게 배웠어요?',
      '배운 대로','연호는 낡은 집에서 들었던 심장 소리의 간격을 손가락으로 짚었다. 두 번, 잠깐의 틈, 다시 두 번.',
      '동네 개가 죽은 날 저는 왜 움직이지 않는지가 궁금했습니다. 할머니가 절 오래 안아 주셨습니다. 누가 울면 등을 토닥이라고, 이유는 몰라도 된다고요. 저는 그렇게 배웠습니다. ⋯당신이 안 계신 날에도 자꾸 문을 보게 됩니다. 그럴 땐 어떻게 하라는 말씀은 없으셨습니다.')
  ],
  채이레:[
    episode('돌아온 판정표','돌아온 판정표를 아직 갖고 계신 이유가 있나요?',
      '돌아온 판정표','이레가 오래된 판정표를 펼쳤다. 보호가 필요하다는 한 줄 옆에 일자리를 거절한 작업장들의 낙인이 줄지어 있었다.',
      '내가 쉬게 한 건 사흘이었어. 이 사람은 석 달을 일하지 못했지. 그렇다고 그날 그대로 돌려보냈다면 어땠을 것 같나. 난 아직도 두 쪽 다 계산해.'),
    episode('반지 자국','왼손 약지에 남은 반지 자국에 대해 물어봐도 될까요?',
      '약지에 남은 자리','왼손 약지의 옅은 자국을 따라 엄지가 한 번 돌았다. 이레가 장부를 덮었다.',
      '아이를 잃었어. 그 뒤에 이혼했고. 내가 알파인 게 그렇게 원망스러울 수가 없더군. 원인이 밝혀졌느냐고? 아니. ⋯이 얘긴 오늘 여기까지 해.')
  ],
  원새벽:[
    episode('주머니 속 사탕','주머니 속 사탕을 볼 때마다 궁금했어요. 언제부터 이렇게 넣어 준 거예요?',
      '거꾸로 배운 손버릇','새벽이 빈손을 펴 보였다. 어느새 외투 주머니에 사탕 하나가 들어 있었다.',
      '나 옛날엔 이거 반대로 했거든. 남의 주머니에서 꺼내는 쪽. 대장이 배에 재워 주고 나중에 길드 배달로 벌 대신하던 기간도 다 끝났는데, 내가 그냥 남았어. 누가 나 오는 걸 그렇게 기다려 주더라니까.'),
    episode('비 오기 전날','비 오기 전날이면 목덜미를 만지던데, 그땐 무슨 생각을 해요?',
      '비 오기 전날','첫 빗방울이 떨어지기 전 새벽이 목덜미를 문질렀다. 탄산 병을 따 놓고도 한참 마시지 않았다.',
      '우리 누나, 그때 배 속에 애도 있었어. 페로몬 사고로 누나 잃고 형부는 아직 못 찾았어. ⋯아, 목은 비 오기 전에 이래. 당 떨어져서 그래. 진짜야.',
      '새벽은 지연성 오메가다. 본인도 아직 모르고 진단을 받은 적도 없다. 요양소와 해원결도 이 사실을 모른다. 비 오기 전의 감각만으로 누구도 형질을 판정할 수 없다.')
  ],
  차무연:[
    episode('난간 밑 바구니','선장님, 난간 밑 바구니에는 뭐가 들었어요?',
      '난간 밑의 바구니','무연이 뜨다 만 양말을 등 뒤로 돌렸다. 대바늘 두 개가 어깨 너머로 삐죽 솟았다.',
      '자, 이건 아주 중요한 항해 기밀이야. 왼쪽을 두 짝 떴거든. ⋯그치? 애가 둘이면 이제 오른쪽도 두 짝 뜨면 된다니까.'),
    episode('빈 커피 잔','첫배가 뜨기도 전에 빈 커피 잔을 하나 더 꺼내는 이유가 있어요?',
      '새벽에 끓이는 커피','아직 첫배의 등도 켜지지 않았다. 무연은 커피를 따른 뒤 손이 가던 빈 잔 하나를 엎어 두었다.',
      '맨날 나이 들어서 그렇다고 했잖아. 실은 잠이 잘 안 와. 십몇 년 전에 같이 바람 보던 친구가 말도 없이 사라졌거든. 어디 갔는지도, 내가 뭘 놓쳤는지도 몰라. 웃기지. 그때부터 새벽마다 누가 배에 오르는 소리가 나면 꼭 한 번씩 나와 봐.')
  ],
  사현우:[
    episode('주머니 속 로켓','주머니 속 로켓에는 누구의 초상이 들어 있어요?',
      '로켓의 모서리','손을 빼려던 현우가 주머니에서 작은 로켓을 꺼내 열었다. 눈동자가 똑같은 두 아이 뒤로 어른 두 명이 서 있었다.',
      '저희 네 식구예요⋯. 스물두 해 전에 부모님을 잃었어요. 앉은탑에서 연쇄 폭주가 났을 때요. 형은 그때부터 제 몫까지 다 챙겨요. 전⋯ 형이 그렇게 된 게 저 때문인 것 같아요.'),
    episode('미뤄 둔 진료','미뤄 둔 진료가 마음에 걸려요. 치료받으러 가기 어려운 이유가 있어요?',
      '식어 버린 물','잔을 쥔 손끝이 파랗게 질려 있었다. 현우는 차의 맛이 어땠는지 대답하려고 다시 한 모금을 삼켰다.',
      '형한테 짐이 되기 싫어서 계속 억제했어요. 극우성에서 우성으로 다시 판정받았는데, 이능은 그대로 S급이에요. 맛도 잘 모르겠고⋯ 러트가 오면 찬물에 들어가서 혼자 버텨요. 나을 자격이 저한테 있나 싶어서⋯ 자꾸 진료도 미뤘어요.')
  ],
  해원결:[
    episode('닳은 안내문','그렇게 닳은 안내문을 매번 다시 읽어 주시는 이유가 있나요?',
      '고지를 읽는 시간','원결은 닳아서 글자가 사라진 곳도 한 번 멈췄다가 정확히 읽었다.',
      '이걸 읽은 지 한 십팔 년 됐어요. 제가 지금처럼 몸의 시간을 돌릴 수 있기 전부터요. 어제 괜찮다고 하신 분도 오늘은 싫으실 수 있잖아요. 저도 자꾸 잊으니까, 읽는 겁니다.'),
    episode('몸의 나이','선생님도 직접 몸의 나이를 조절하시나요?',
      '은테 안경을 벗고','안경을 접어 내려놓자 눈가에 깊게 팬 자국이 보였다. 원결이 제 손목을 짚었다.',
      '제 몸은 스물두 살쯤에 맞춰 두었어요. 분비 조직의 활동도 조절해요. 알파 강도는 아홉에 가깝지만 억제해서 일곱으로 등록했지요. 평가를 맡은 분들 외엔 말씀드린 적이 없어요. ⋯오늘은 저도 잠깐 앉아 있어도 될까요?')
  ],
  권파도:[
    episode('덧댄 천','보조구에 덧댄 천은 누구를 위한 거예요?',
      '천 한 겹','파도가 밤새 다듬은 보조구를 풀어 안쪽에 천 한 겹을 더 댔다. 어제보다 매듭이 손가락 하나만큼 옆으로 갔다.',
      '저 양반 괜찮다 카는 거 믿지 마라. 어제 국그릇 들 때 이짝만 쓸리더라. 내 순찰화 뒤축까지 알아맞힌 사람이 지 아픈 건 입을 꾹 닫는다.'),
    episode('수돗가의 불빛','어젯밤 늦게까지 수돗가의 불빛이 보이던데, 무슨 일 있었어요?',
      '불을 끄지 않은 수돗가','야간 인계가 끝난 뒤에도 수돗가에 불이 켜져 있었다. 파도가 왼손목의 채혈기를 풀자 겹친 바늘 자국이 드러났다.',
      '내 팔은 됐다. ⋯아까 안에 있던 사람, 내 때문에 다쳤거든. 복도는 막아야 됐고. 아는데 자꾸 그 자리만 보인다. 오늘은 여기 좀 같이 있어도.')
  ],
  사현서:[
    episode('복용 기록','복용 기록을 분 단위로 적는 이유가 있어요?',
      '기록하지 않은 반 알','복용 시각은 분까지 반듯하게 적혀 있었다. 현서는 잠시 망설이다가 양을 적는 칸을 손끝으로 가렸다.',
      '시간은 맞아. 양이 달라. 억제제를 정해진 것보다 반 알 더 먹어. 러트 때는 혼자 쓸 방을 미리 잡고. 각인으로 누구한테 묶일 생각은 없어.'),
    episode('열 분 먼저','열 분 먼저 태어난 형이라는 게 어떤 의미예요?',
      '열 분 먼저','현서는 도면의 모서리를 맞추다 말고 두 장 사이에 손을 넣었다. 조금 뒤 종이 한 장을 다시 현우 몫으로 돌려놓았다.',
      '다섯 살 때였어. 앉은탑에서 부모님을 잃고 폐허에 둘만 남았어. 그때 극우성 형질이 먼저 발현해서 현우를 지켰지. ⋯그 뒤론 내가 하나라도 놓치면 걔가 죽을 것 같아. 걔한테 물어볼 생각도 못 하고 내가 다 정해 버려.')
  ]
};

// Alternate register for the actual addressee. Do not infer seniority from age.
const reports={
  단우주:[
    '하루 열아홉 시간 정도 계산합니다. 수면은 평균 두 시간 사십 분입니다. 오늘은 제가 안 잤습니다.',
    '북쪽 거주 구역을 막는 게 맞다고 계산한 건 접니다. 지금 다시 해도 같습니다. ⋯그 뒤로 얼굴을 보면 같은 줄을 자꾸 다시 읽습니다.'
  ],
  천태율:[
    '제 손은 곧 괜찮아집니다. 가끔 상처를 옮길 때 그 사람이 죽어 간다는 느낌까지 같이 옵니다. 잠시만 앉아 있겠습니다.',
    '스물한 살 겨울에 같이 수레에 치였습니다. 전 왼눈을 다쳤고, 좋아하던 사람은 그날 밤에 죽었습니다. 살릴 순 없어도 아픈 건 나눌 수 있었는데⋯ 제가 무서워서 손을 못 잡았습니다. 아직도 그게 제 몫 같습니다.'
  ],
  권파도:[
    '저 양반 괜찮다 카셔도 한 번만 더 봐 주이소. 어제 국그릇 들 때 이짝만 쓸리더라예.',
    '제 팔은 괜찮습니다. 복도는 막아야 됐는데⋯ 아까 제가 다치게 한 사람이 자꾸 생각납니더. 잠깐만 같이 있어 주이소.'
  ],
  사현서:[
    '선장님, 복용 시각은 맞습니다. 제가 반 알을 더 먹습니다. 러트 때 쓸 방도 따로 예약해 뒀습니다.',
    '선장님, 다섯 살 때 앉은탑에서 부모님을 잃었습니다. 그때 극우성 형질이 먼저 발현해서 현우를 지켰습니다. 지금도 제가 뭘 놓치면 그 애가 죽을 것 같아서, 묻지도 않고 먼저 정합니다.'
  ]
};
export const hasPersonalStories=name=>Object.hasOwn(stories,name);
export function personalStories(name,record,player){
  if(!hasPersonalStories(name)) return [];
  const {effectiveScore,isNegative,trust}=perkSpecForRecord(record);
  const report=player && (name==='사현서' ? player.name==='차무연' :
    (['천태율','권파도'].includes(name) && player.name==='해원결') ||
    (Object.hasOwn(reports,name) && reportsToPlayer(name,player.sheet)));
  return stories[name].map((story,i)=>{
    const threshold=i===0?60:90;
    const condition=trust!==undefined?'신뢰 '+threshold:(i===0?'친구':'절친')+' · '+threshold;
    const open=!isNegative && effectiveScore>=threshold;
    return open ? {open,condition,...story,line:report ? reports[name][i] : story.line} : {open,condition};
  });
}

// The open notebook can outlive the conversation or the original trust score.
export function storyQuestionFor(state,name,index) {
  if (!state || state.pendingReply || !hasPersonalStories(name) || ![0,1].includes(index)) return '';
  if ((state.encounter || state.companion)!==name) return '';
  const present=partyRoster(state).present;
  if (present.length!==1 || present[0]!==name) return '';
  const row=personalStories(name,characterAffinities(state).get(name),state.player)[index];
  return row?.open ? row.question : '';
}

const compact=value=>value.normalize('NFC').replace(/[\s“”‘’"'「」·]/gu,'');
const declined=/(?:하지마|주지마|말하지|묻지|듣지|꺼내지|지말고|말고|않아도|않고|고싶지|고싶진|싫어|내비밀|비밀로|나중에|다음에|안들|안할|안묻|필요없|안해|비밀장부|비밀통로|비밀길)/u;
const generic=/(?:속이야기|속얘기|둘만의이야기|네비밀|너만의비밀|개인적인(?:얘기|이야기)|숨겨둔이야기|비밀(?:을)?(?:좀)?(?:말해|알려|들려)|^비밀[?？]?$)/u;
const question=/[?？]|물어|묻는|묻고|물었|알려|궁금|듣고싶|들려|얘기해|말해|이야기해|사연이있|어떤의미|뭐야|뭔데/u;

// Resolve the intended episode before checking trust. A locked second topic
// must never turn into a request for the first one.
function requestTopic(name,words) {
  if (typeof words!=='string') return null;
  const text=compact(words);
  if (!text || declined.test(text)) return null;
  const explicit=generic.test(text);
  if (hasPersonalStories(name)) {
    const matches=stories[name].map(({keyword,title})=>[keyword,title].some(key=>{
      const token=compact(key);
      return text===token || ((explicit || question.test(text)) && text.includes(token));
    }));
    if (matches.every(Boolean)) return 'ambiguous';
    if (matches.includes(true)) return matches.indexOf(true);
  }
  if (!explicit) return null;
  if (/두번째|둘째|2번째/u.test(text)) return 1;
  if (/첫번째|첫째|첫속이야기|1번째|처음/u.test(text)) return 0;
  return 'any';
}

export function asksForConfidence(words,name) {
  return requestTopic(name,words)!==null;
}

// The player-only margin and the questions themselves never enter NPC context.
export function privateConversation(name,record,player,words) {
  const topic=words===undefined ? 'any' : requestTopic(name,words);
  return personalStories(name,record,player)
    .filter((row,i)=>row.open && (topic==='any' || topic===i))
    .map(({title,line})=>({title,line}));
}

// In the local reading mode a targeted letter or diary reply has no narrator
// to choose the requested story. Only add an answer for a specific topic.
export function keywordAnswer(state,name,words) {
  const index=requestTopic(name,words);
  if (!Number.isInteger(index)) return '';
  const row=personalStories(name,characterAffinities(state).get(name),state.player)[index];
  return row?.open ? row.line : '';
}
