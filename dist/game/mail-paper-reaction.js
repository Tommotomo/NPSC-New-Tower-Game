import {hash32} from './mail-delivery.js';
import {asksForConfidence} from './personal-stories.js';

// 답장을 예약할 때 기록한 관계의 거리와 편지 ID를 쓴다. 다시 읽을 때마다 추첨하지 않는다.
const chanceByTone = {격식:8, 편함:16, 친밀:25, 친근:14};
const reserved = new Set(['사공묵', '편도아', '단우주', '사현서', '명이한']);
const expressive = new Set(['남라온', '원새벽', '차무연', '위재이', '연혜성', '소해']);
const paperWords = /편지지|편지\s*(?:밑|아래|하단|끝|귀퉁이|그림)|(?:편지|종이)에.{0,20}(?:그[린려림]|풍경|무늬)|(?:이|그|종이의)\s*그림|어느\s*마을.*그림/u;
const question = /어느|어디|어딘|무슨|무엇|뭐|뭔지|어때|어떻|어떤|알아[보볼봤]|알겠|맞[혀춰]|마음에\s*(?:드|들)|보이니|보여|궁금|설명해/u;
const serious = /사과할|사과드|미안|죄송|부고|조문|장례|세상을\s*떠|숨졌|잃었|죽었|사망|다쳤|위독|긴급|급한|구해\s*줘|살려\s*줘|이별|헤어지|절교/u;

function mentionedLastTime(mail, entry) {
  const last = mail.inbox.find(m => m.from === entry.from && m.kind === 'reply' && m.sentAt < entry.sentAt);
  if (last?.openedAt == null || last.openedAt > entry.sentAt) return false;
  const body = mail.bodies[last.id];
  return body && [body.greeting, ...body.paragraphs, body.postscript].some(line => paperWords.test(line));
}

export function paperReaction(mail, entry, sent, paper) {
  const text = sent.text;
  const mentionsPaper = paperWords.test(text);
  if (entry.apologyReply || sent.extras?.apology || entry.tone === '차갑고 짧게' ||
      serious.test(text) || (entry.fromKind === 'fixed' && asksForConfidence(text, entry.from))) return 'quiet';
  // 다른 문장의 안부 질문을 편지지에 대한 질문으로 오인하지 않는다.
  if (mentionsPaper) {
    const lines = text.split(/[.!?。！？\n]/u).filter(line => paperWords.test(line));
    if (lines.some(line => /(?:언급|얘기|이야기|신경|말)(?:은|는|을|를)?\s*(?:하지|쓰지|말아|말고|안 해도)/u.test(line))) return 'quiet';
    if (lines.some(line => question.test(line))) return 'asked';
  }
  if (mentionedLastTime(mail, entry)) return 'quiet';

  let chance = chanceByTone[entry.tone] ?? 8;
  if (expressive.has(entry.from)) chance += 6;
  if (paper.hometown) chance += 14;
  if (mentionsPaper || (paper.town && text.includes(paper.town))) chance += 12;
  else if (/생각나|떠올|고맙|고마워|보고\s*싶|그리워|축하/u.test(text)) chance += 6;
  if (reserved.has(entry.from)) chance *= 0.5;
  return hash32(entry.id + '|paper-reaction') % 100 < Math.min(chance, 45) ? 'optional' : 'quiet';
}

// 모델 없이 읽을 때도 본문이나 동봉품 추신을 교체하지 않고 한마디만 보탠다.
export function fallbackPaperRemark(paper, entry, register) {
  if (!paper || paper.reaction === 'quiet') return '';
  const say = (banmal, dialect, polite, formal) => ({banmal, dialect, polite, formal})[register];
  const {town, detail} = paper;
  if (paper.reaction === 'asked') {
    const subject = town ? town + ' 편지지' : '녹금빛 유리창 편지지';
    return say(
      `${subject} 맞지? ${detail}까지 그려 놨네.`,
      `${subject} 아이가? ${detail}까지 다 보인다.`,
      `${subject}네요! ${detail}까지 보여요.`,
      `${subject}군요. ${detail}까지 보입니다.`);
  }
  if (paper.hometown) {
    return say(
      `편지 아래에 그려진 ${town} 보니까 잠깐 집에 온 것 같았어.`,
      `편지 밑에 ${town} 보이께 고향 생각 좀 나더라.`,
      `편지 밑에 그려진 ${town} 덕에 잠깐 고향에 다녀온 기분이에요.`,
      `편지 아래에 그려진 ${town} 덕에 잠시 고향에 다녀온 기분입니다.`);
  }
  if (entry.from === '원새벽') return '야, 이 편지지 그림 접히기 싫어서 펼친 채로 들고 다녔잖아.';
  if (entry.from === '차무연') return '글은 두 번 읽었는데 편지지 그림은 세 번 봤다니까?';
  if (entry.from === '소해') return '편지지 그림에 귀를 대면 그곳 소리도 조금은 들릴 것 같아요.';
  if (reserved.has(entry.from)) return say('편지지 그림은 한참 봤어.', '편지지 그림은 좀 오래 봤다.',
    '편지지 그림은⋯ 한참 봤어요.', '편지지 그림이 유독 눈에 남습니다.');
  if (entry.tone === '친밀') {
    return say(`편지 아래 그려진 ${detail} 말이야, 보고 있자니 네가 이걸 고르는 모습이 떠올라.`,
      `편지 밑에 그려진 ${detail} 말이다, 니가 이거 고르는 모습이 눈에 선하다.`,
      `편지 아래 그려진 ${detail} 말이에요, 이걸 고르실 때 무슨 생각을 하셨을까 궁금해졌어요.`,
      `편지 아래 그려진 ${detail} 앞에서 잠시 펜을 놓고 이걸 고르셨을 때를 상상해 봤습니다.`);
  }
  return say(`편지 아래 ${detail}, 그게 눈에 밟혀서 한 번 더 펼쳤어.`,
    `편지 밑에 그려 놓은 ${detail}, 그거 좀 보느라 답이 늦었다.`,
    `편지 아래 ${detail}, 거기에 눈이 가서 접었다가 다시 펼쳤어요.`,
    `편지 아래 ${detail}, 그 부분을 다시 보려고 편지를 한 번 더 펼쳤습니다.`);
}
