// 수첩에 저장한 원문을 직접 검색한다. 일기나 답장을 별도의 요약·로그로 복제하지 않는다.
import {recallWords} from './scene-memory.js';
import {adventureDay} from './world-clock.js';

const ordinary = new Set((
  '오늘 어제 그제 그저께 내일 방금 지난 지난번 최근 마지막 요즘 이제 아직 그냥 같이 함께 '+
  '시간 하루 아침 점심 저녁 안채 침실 등반자 안녕 안녕하세요 잘자 고마워 '+
  '내가 네가 나는 너는 나도 너도 나한테 너한테 나에게 너에게 뭐가 뭐야 '+
  '하면 하고 싶은 싶어 있어 없어 있다 없다 그날 그때 이번 저번 처음 했던 했어 말해 말한 '+
  '하자 뭐라고 남긴 남겼던 남겼지 적은 적었던 적었지 썼던 썼지 쓴거 보여줘 들려줘 '+
  '교환 일기 교환일기 답장 내용 제목 선물 동봉'
).split(' '));
const clean = text => String(text || '').normalize('NFKC').replace(/\s+/gu,' ').trim();

// 조사를 떼고, 이름과 일상적인 인사만으로는 사적인 일기가 따라오지 않게 한다.
function keywords(query, names) {
  const ignored = new Set(names);
  for (const name of names) if (name?.length===3) ignored.add(name.slice(1));
  const words = recallWords(query.replace(/교환\s*일기/gu,'교환일기').replace(/d\s*\+\s*\d+/gu,' '));
  return [...new Set(words.filter(w=>!ordinary.has(w) && !ignored.has(w) && !/^\d+$/u.test(w)))].slice(0,16);
}

function excerpt(text, index, limit) {
  if (text.length<=limit) return text;
  const start = Math.max(0,Math.min(index-Math.floor(limit/3),text.length-limit));
  return (start?'…':'')+text.slice(start,start+limit)+(start+limit<text.length?'…':'');
}

// '유리구슬'과 '유리 구슬'처럼 띄어쓰기가 다른 경우도 원문의 위치를 돌려준다.
function offsetOf(text, term) {
  const i=text.indexOf(term);
  if (i>=0 || term.length<3 || !text.includes(term[0]) || !text.includes(' ')) return i;
  const compact=text.replaceAll(' ','').indexOf(term);
  if (compact<0) return -1;
  let offset=0;
  for (let n=0;n<compact;offset++) if (text[offset]!==' ') n++;
  return offset;
}

// 한 요청에서 관련도가 가장 높은 일기 한 편만 사용한다. 동점이면 더 최근 글을 고른다.
export function recallDiary(state, names, {query='', addressed=null, throughDay=Infinity, queryDay}={}) {
  const entries=state?.tower?.yard?.annex?.diary;
  if (!query || !entries?.length || !names?.length || (addressed && !names.includes(addressed))) return null;
  const people=new Set(addressed ? [addressed] : names);
  const words=clean(query).toLowerCase();
  // 방에 들어갈 때 자동으로 생기는 선언의 조명·동반자 이름은 검색어가 아니다.
  if (/^안채 (우리 방|내 방)\(.*?\)로 들어가/u.test(words)) return null;
  const explicit=/(?:교환\s*일기|(?:^|\s)일기)(?!\s*예보)/u.test(words);
  const terms=keywords(words,[...names,state.player?.name]);
  if (!terms.length && !explicit) return null;
  const currentDay=adventureDay(state.clock);
  const cutoff=Math.min(currentDay,throughDay);
  const today=queryDay ?? currentDay;
  const dday=explicit && /d\s*\+\s*(\d+)/u.exec(words);
  const day=!explicit ? null : /그저께|그제/u.test(words) ? today-2 : /어제/u.test(words) ? today-1 : /오늘/u.test(words) ? today : null;
  const askReply=explicit && words.includes('답장');
  const askGift=explicit && /선물|동봉/u.test(words);
  let best=null;
  for (const entry of entries) {
    if (!people.has(entry.partner) || entry.day>cutoff || (day!==null && entry.day!==day) ||
        (dday && entry.dday!==Number(dday[1])) || (askReply && !entry.reply)) continue;
    const fields=[entry.text,entry.reply,entry.title,entry.giftLabel].map(s=>clean(s).toLowerCase());
    const offsets=[-1,-1,-1,-1];
    let score=0;
    for (const term of terms) {
      let hit=false;
      for (let i=0;i<fields.length;i++) {
        const offset=offsetOf(fields[i],term);
        if (offset<0) continue;
        if (offsets[i]<0) offsets[i]=offset;
        hit=true;
      }
      if (hit) score+=Math.min(term.length,8);
    }
    if (!score && terms.length) continue;
    if (!best || score>best.score || (score===best.score && entry.day>best.entry.day)) {
      best={entry,score,offsets};
    }
  }
  if (!best) return null;
  const {entry,offsets}=best;
  const note=clean(entry.text), reply=clean(entry.reply);
  const gift=askGift || offsets[3]>=0;
  const parts=[`[교환일기 D+${entry.dday}]`];
  if (explicit && words.includes('제목')) parts.push(`「${entry.title}」`);
  if (gift) parts.push(`동봉 ${entry.giftLabel}${entry.claimed?'(받음)':'(미수령)'}`);
  if (!gift || offsets[0]>=0) parts.push(`${entry.partner}의 글 “${excerpt(note,offsets[0],gift?20:reply?37:65)}”`);
  if (reply && (!gift || offsets[1]>=0 || askReply)) parts.push(`등반자 답장 “${excerpt(reply,offsets[1],gift?22:40)}”`);
  return {person:entry.partner, line:parts.join(' ').slice(0,120)};
}
