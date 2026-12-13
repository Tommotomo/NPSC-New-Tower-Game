// 프로필은 저장된 원문에서만 찾는다. 일지·NPC 기억에 복사하지 않는다.
import {recallWords} from './scene-memory.js';
import {PROFILE_FIELDS, SHEET_FIELDS} from './player-profile.js';
import {HOME_DETAIL_MODEL_LIMIT} from './home-city.js';
import {profileExcerpt, SCENE_LIMIT} from './model-limits.js';

const fields=[
  ...PROFILE_FIELDS.filter(f=>f.multiline),
  ...SHEET_FIELDS.filter(f=>f.multiline),
  {key:'homeDetail',modelLimit:HOME_DETAIL_MODEL_LIMIT},
];
const ordinary=new Set((
  '오늘 내일 어제 방금 이제 아까 지금 요즘 그날 지난 지난번 우리 함께 같이 그냥 아직 먼저 조금 다시 정말 '+
  '내가 네가 나는 너는 나도 너도 나한테 너한테 나에게 너에게 자신 등반자 플레이어 안녕 안녕하세요 고마워 '+
  '뭐야 하고 했어 했던 하면 하자 있어 없어 있다 없다 싶은 싶어 어떤 어떻게 무슨 대해 이야기 얘기 말해 말한 '+
  '들려줘 떠올린다 생각한다 물어본다 말한다 대답한다 바라본다 고개 끄덕인다 미소 짓는다 눈앞 보인다 천천히 '+
  '처음 마지막 시작 끝까지 내용 인물 소개 설정 프로필 시트'
).split(' '));
const fold=text=>text.normalize('NFKC').toLowerCase();
const compact=text=>fold(text).replace(/\s+/gu,'').replace(/처음만(?:났|난|나던)/gu,'첫만남');

function keywords(text,ignored) {
  const query=fold(text).replace(/첫\s*만남|처음\s*만(?:났|난|나던)/gu,' 첫만남 ');
  return [...new Set(recallWords(query))].filter(word=>!ignored.has(word) && !ordinary.has(word) &&
    word.length<=32 && !/^\d+$/u.test(word));
}

// 빈 줄 또는 새 소제목에서 끊는다. 제목만 한 줄 있고 한 줄을 비운 경우에도 본문을 같이 읽는다.
const heading=/^(?:#{1,6}\s|【[^】]+】|\[[^\]]+\]|\*\*[^*]+\*\*|\d+[.)]\s+|[^:\n]{1,32}[:：]|첫\s*만남[.]?$)/u;
const titleOnly=/^(?:#{1,6}\s+.{1,80}|【[^】]+】|\[[^\]]+\]|\*\*[^*]+\*\*|.{1,32}[:：]|첫\s*만남[.]?)$/u;
function* paragraphs(text) {
  const plainLines=!/\n[ \t]*\r?\n/u.test(text);
  let lines=[],blank=false,titled=false;
  for (const line of text.split(/\r?\n/u)) {
    const trimmed=line.trim();
    if (!trimmed) { blank=true; continue; }
    const newHeading=heading.test(trimmed);
    if (lines.length && (newHeading || blank || (plainLines && !titled))) {
      if (!newHeading && lines.length===1 && titleOnly.test(lines[0].trim())) lines.push('');
      else { yield lines.join('\n').trim(); lines=[]; }
    }
    if (!lines.length) titled=newHeading;
    lines.push(line);
    blank=false;
  }
  if (lines.length) yield lines.join('\n').trim();
}

// 현재 선언을 우선하고, 직전 공개 대화는 보조 단서로만 쓴다. 한 키워드의 반복은 가산하지 않는다.
export function recallProfile(actor,{query='',recent='',addressed='',present=[],includeHome=true}={}) {
  const long=fields.filter(({key,modelLimit})=>(includeHome || key!=='homeDetail') &&
    (actor[key] ?? actor.sheet?.[key])?.length>modelLimit);
  if (!long.length) return null;
  // 이름만 부르거나 직전 지문에 인물 이름이 나온 것은 주제가 아니다.
  const ignored=new Set([fold(actor.name || '')]);
  const ignoreName=name=>{
    if (!name) return;
    ignored.add(fold(name));
    if (name.length===3) ignored.add(fold(name.slice(1)));
  };
  ignoreName(addressed);
  const direct=keywords(query,ignored).slice(0,20);
  present.forEach(ignoreName);
  const prior=keywords(recent,ignored).filter(word=>!direct.includes(word)).slice(-24);
  if (!direct.length && !prior.length) return null;
  let best=null;
  for (const {key} of long) {
    for (const text of paragraphs(actor[key] ?? actor.sheet[key])) {
      const body=compact(text);
      if (!direct.some(w=>body.includes(w)) && !prior.some(w=>body.includes(w))) continue;
      const title=compact(text.split('\n',1)[0].split(/[:：]/u,1)[0]);
      const label=title.length<=40 ? title : '';
      const hits=direct.filter(w=>body.includes(w));
      const hints=prior.filter(w=>body.includes(w) && (w.length>=3 || label.includes(w)));
      if (!hits.length && !hints.length) continue;
      const weight=w=>Math.min(8,w.length)+(label.includes(w)?8:0);
      const score=hits.reduce((sum,w)=>sum+weight(w),0)
        + Math.min(8,hints.reduce((sum,w)=>sum+weight(w),0)/2)
        + (addressed && body.includes(compact(addressed)) ? 4 : 0);
      const current=hits.length>0;
      if (best && best.current && !current) continue;
      if (best && best.current===current && (score<best.score || (score===best.score && text.length>=best.text.length))) continue;
      const term=(hits.length?hits:hints).sort((a,b)=>weight(b)-weight(a))[0];
      best={key,text,score,term,current};
    }
  }
  return best;
}

// 한 문단이 요청 전체보다 길 때에만 검색어 주변으로 좁힌다.
export function focusedExcerpt({text,term},limit) {
  if (text.length<=limit) return text;
  const words=term==='첫만남' ? /첫\s*만남|처음\s*만(?:났|난|나던)/u : new RegExp([...term].join('\\s*'),'iu');
  const index=Math.max(0,text.search(words));
  const start=Math.max(0,Math.min(index-Math.floor(limit/3),text.length-limit));
  return (start?'…':'')+text.slice(start,start+limit).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/gu,'')+
    (start+limit<text.length?'…':'');
}

// 한 항목에는 한 번만 넣는다. 나머지 긴 항목은 양 끝의 기본 정보만 남긴다.
export function profileForTurn(match) {
  const passage=match && (match.text.length>SCENE_LIMIT || JSON.stringify(match.text).length>SCENE_LIMIT
    ? focusedExcerpt(match,800) : match.text);
  return (text,limit,key)=>{
    if (match?.key===key) return passage;
    return text.length>limit ? profileExcerpt(text,Math.min(160,limit)) : text;
  };
}
