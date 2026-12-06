// 장면 인물로 받아들일 이름 규칙. 다른 게임 모듈을 가져오지 않는 잎 모듈이다(party·party-events 순환 참조 방지).
import {castCanon} from './cast-canon-data.js';

const castNames = new Set(castCanon.map(person => person.name));
const validName = name => typeof name === 'string' && name.length > 0 && name.length <= 40 && name === name.trim() && !/[\u0000-\u001f\u007f]/u.test(name);

export const localRoles = '짐꾼|수레꾼|사공|뱃사공|도선사|항해사|행상|상인|장인|직공|수습공|제분공|종지기|돛지기|경비병?|문지기|안내인|배달부|전령|의무병|치유사|약사|서기|등반자|순례자|여행자|주민|길잡이|채집꾼|재봉사|도공|목수|대장장이|정비공|선원|수리공|탐험가|기록원|학생|점원';
export const nameless = /^(?:그|그녀|그들|그 사람|그 남자|그 여자|상대|상대방|누군가|누구|나|너|우리|당신|이름 모를 .+|주민|행인|사람|NPC)$/iu;
// "행상 하나가", "짐꾼 둘이", "주민 몇이" count people; they do not name anyone.
const countWords = /^(?:하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|열둘|스물|한둘|두셋|서넛|너덧|하나둘|몇|몇몇|여럿|여러|여럿이|일부|대부분|모두|전부|다들|몇사람|한명|두명|세명|네명|무리|일행|하나같이|누구|누군가|아무|아무도|다른|또다른|어떤|그중|그들|저들|이들)$/u;
const countWord = name => countWords.test(String(name).replace(/\s+/gu,''));
// Speakers and captures that only describe a kind of person or a sound.
const genericPeople = new RegExp('^(?:'+[
  '목소리','누군가','누구','사람들','사람','군중','인파','무리','일행','모두','다들','손님','주인','남자','여자','소년','소녀',
  '노인','노파','아이','아이들','꼬마','청년','아가씨','아저씨','아주머니','할머니','할아버지','낯선\\s*사람','낯선\\s*이',
  '그림자','형체','인영','기척','인기척','방송','안내\\s*방송','확성기','속삭임','외침','함성',
  '시선','눈길','눈빛','발소리','발걸음','손길','손','웃음','웃음소리','메아리','소리','소음','바람','침묵','정적','공기','분위기',
].join('|')+')$','u');
export function plausiblePersonName(name) {
  if (typeof name !== 'string' || !validName(name)) return false;
  const clean = name.trim();
  if (castNames.has(clean)) return true;
  // 이름에는 글자·숫자·띄어쓰기·가운뎃점·붙임표만 온다. 「시선<」처럼 기호가 섞이면 이름이 아니다.
  if (!/^[가-힣A-Za-z0-9][가-힣A-Za-z0-9 ·.'-]*$/u.test(clean)) return false;
  // 「차가운 시선」「누군가의 시선」「낯선 발소리」처럼 끝말이 감각·무리 낱말이면 사람 이름이 아니다.
  const lastWord = clean.split(/\s+/u).at(-1).replace(/^.*의$/u, '');
  if (clean.includes(' ') && lastWord && (genericPeople.test(lastWord) || countWord(lastWord))) return false;
  if (/(?:시선|눈길|눈빛|발소리|목소리|그림자|기척)(?:들)?$/u.test(clean.replace(/\s+/gu, '')) && !castNames.has(clean)) return false;
  return !nameless.test(clean) && !countWord(clean) && !genericPeople.test(clean) &&
    !new RegExp('^(?:'+localRoles+')$','u').test(clean);
}

