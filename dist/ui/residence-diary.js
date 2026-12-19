// 수첩 Ⅳ. 상태는 읽기만 하고, 기록과 보상은 게임의 명령 처리기에서만 변경한다.
import {dsIcon,escapeHTML as h,icon as sceneIcon} from './shared.js';
import {handwritingAttr} from './handwriting-map.js';
import {annexOpen,annexViewData,ANNEX_MEMO_MAX_LEN,ANNEX_REPLY_MAX_LEN} from '../game/annex.js';
import {isAnnexReplyDay} from '../game/annex-time.js';
import {extraNpcPortrait,localNpcPortrait,npcPortraitUrl} from '../game/portraits.js';
import {placeById} from '../game/data.js';
import {yardOpen} from '../game/yard.js';
import {annexStage,annexVisitPets} from './yard-annex.js';
import {icon,chevron,mark,diaryOrnamentUrl} from './residence-art.js';

const label=(name,en,detail='')=>`<div class="section"><h3>${name}</h3><i>${en}</i>${detail?`<small>${detail}</small>`:''}</div>`;
const btn=(act,text,id='',cls='',attrs='')=>`<button type="button" class="${cls}" data-act="annex-${act}" data-id="${h(id)}"${attrs}>${text}</button>`;
const off=reason=>reason?` disabled title="${h(reason)}"`:'';
const pressed=on=>` aria-pressed="${Boolean(on)}"`;
const itemArt=item=>`<img src="${h(item.iconSrc || './assets/yard/annex-decor/'+item.file)}" alt="" draggable="false">`;
const portrait=who=>{
  const original=npcPortraitUrl(who);
  const src=localNpcPortrait(original,{size:'l',cutout:!['사현서','남라온'].includes(who)}) || extraNpcPortrait('l');
  return `<img src="${h(src)}" data-portrait-img${original && original!==src ? ` data-portrait-original="${h(original)}"`:''} alt="${h(who)}" draggable="false">`;
};
const chosen=(current,other)=>current===other?'chosen':'';
const shortNames={'porcelain-pair':'백자 찻잔','bell-horn-mini':'청동 축음기','pocket-watch':'회중시계','wildflower-vase':'들꽃 화병','sailport-frame':'노을 액자','yarn-basket':'털실 바구니','pressed-flower-frame':'압화 액자','glow-vase':'야광 꽃병','keepsake-box':'증표함','journal-stack':'일지 묶음','vow-frame':'추억 액자','candle-stand':'황동 촛대'};
const filters=[['all','전체'],['교환일기','교환일기'],['기념일','기념일','입주'],['편지·선물','편지·선물','편지','선물','쪽지'],['모험','이야기·모험','이야기'],['일상','일상·평상','식탁','평상','식구'],['내 메모','내 메모']];
// 지나간 인장은 목록에서 찾아 받고, D+에는 오늘 축하할 날이나 다음 기념일을 표시한다.
const milestoneOf=v=>v.milestones.find(m=>m.day===v.dday && m.claimable) || v.milestones.find(m=>m.day===v.nextMilestone);
const timeTo=(v,m)=>v.dday===m.day?'오늘':m.claimable?'인장 받기':`${m.day-v.dday}일 후`;
const historyCount=v=>v.album.length+v.diary.length;
const gifts=gift=>gift.includes('꽃차')?'tea':'gift';

function identity(v,ui) {
  const p=v.companion;
  const m=milestoneOf(v);
  const start=m.year===1 ? 0 : v.milestones.findLast(prev=>prev.day<m.day).day;
  const progress=100*(v.dday-start)/(m.day-start);
  const ai=ui.aiBusy?'대화 준비 중':v.aiVoice.active?'AI 대화 다시 받기':'AI 대화';
  const talk=ui.talkText && ui.speaker===(p?.name||'') ? ui.talkText : v.quote;
  return `<aside class="companion">
    <div class="portrait-stage">${p ? `<div class="bust">${portrait(p.name)}</div>` : `<div class="solo-home">${icon('home',68)}</div>`}</div>
    <div class="person"><i>${p?'Companion':'Residence'}</i>
      <div class="name-line"><h1>${h(p?.name||v.roomLabel)} <span>${p?.isRomantic?icon('heart',13):''} ${h(p?.stage||v.homeCity.name)}</span></h1></div>
      <p class="speech" aria-live="polite">${h(talk || (p?'잠시 눈이 마주쳤다.':'혼자 머무는 조용한 방이다.'))}</p>
      ${p?`<div class="talk-row">${btn('talk',icon('talk',21),'','outline',' aria-label="말 걸기"')}${btn('ai-voice',icon('star',18),'','outline',` aria-label="${ai}" aria-busy="${!!ui.aiBusy}"${off(v.block || (ui.writing?'오늘의 일기를 쓰고 있어.':'') || (ui.aiBusy?'오늘의 대화를 준비하고 있어.':''))}`)}</div>`:''}
    </div>
    ${btn('milestones',`<span class="count"><i>D+</i>${v.dday}</span><span class="next"><span>${h(m.title)}<small>${timeTo(v,m)}</small></span><span class="progress"><b style="width:${progress}%"></b></span></span>`,m.day,'together',` aria-label="${v.ddayLabel} ${v.dday}일 · ${h(m.title)} ${timeTo(v,m)} · 기념일 보기"`)}
    ${btn('history',`<span>쌓인 기억</span><i>Memory Log</i><em>${historyCount(v)}</em>${icon('arrow',18)}`,'all','history')}
  </aside>`;
}

function diary(v,ui) {
  const selected=v.diary.findIndex(e=>e.partner===ui.entryPartner && e.day===ui.entryDay);
  const latest=v.diary[0];
  const index=selected>=0 ? selected : latest && isAnnexReplyDay(v.diarySchedule,latest.day) ? 0 : -1;
  const entry=v.diary[index];
  const current=Boolean(entry && entry.day===v.note?.day);
  const unavailable=v.block || (ui.writing || ui.aiBusy ? '지금 글을 쓰고 있어.' : '');
  const reroll=current ? btn('diary-reroll',sceneIcon('refresh')+'다시 받기','','diary-reroll',
    ' aria-label="오늘 일기 다시 받기" aria-haspopup="dialog"'+(off(unavailable) || ' title="오늘 일기 다시 받기"')) : '';
  const tools=v.diary.length ? `<span class="diary-tools">${reroll}${btn('history',icon('book',17)+'<span>일기 목록</span>','교환일기','diary-list',' aria-label="일기 목록" title="일기 목록"')}</span>` : '';
  const header=`<div class="section"><h3>교환일기</h3><i>Our Diary</i>${tools}</div>`;
  if (!entry && v.diarySchedule) {
    const {period,time}=v.diarySchedule;
    return `<article class="paper" aria-label="교환일기">${header}<div class="solo-page">${icon('quill',36)}
      <h2>${h(v.companion.name)}의 일기</h2><p>매일 ${period} ${time}에 오늘의 글을 남겨요.</p>
      ${v.diary.length ? btn('entry','지난 일기 읽기',v.diary[0].day,'ink') : ''}</div></article>`;
  }
  if (!entry) return `<article class="paper">${header}<div class="solo-page">${icon('quill',36)}<h2>내 방의 한 페이지</h2><p>동거인을 정하거나 연인이 생기면 이곳에서 일기와 답장을 주고받을 수 있어.</p>${btn('history','추억 한 줄 남기기','내 메모','ink')}</div></article>`;
  const {partner,day,dday,time,title,text,giftLabel,claimed,reply}=entry;
  const key=diaryDraftKey(partner,day);
  const canReply=isAnnexReplyDay(v.diarySchedule,day);
  const edit=canReply && (!reply || ui.drafts?.has(key));
  const draft=ui.drafts?.get(key)??'';
  const writing=canReply && ui.writing===key;
  const saving=ui.writingStage==='saving', rerolling=ui.writingStage==='reroll' || saving;
  const blocked=v.block || (writing?'일기를 쓰고 있어.':'');
  const progress=saving?'일기 저장 중…':rerolling?'일기 다시 쓰는 중…':'일기 쓰는 중…';
  const body=writing
    ? `<div class="diary-writing"><span role="status">${h(partner)} · ${progress}</span>${saving?'':btn('diary-local',rerolling?'취소하고 기존 글 읽기':'기본 글 읽기')}</div>`
    : `<p class="hand letter-body" tabindex="0"${handwritingAttr(partner)}><span class="hand-prose">${h(text)}</span></p>`;
  const attrs=` data-partner="${h(partner)}" data-day="${day}"`;
  const decoration=diaryOrnamentUrl(partner);
  const stamp=mark(entry.placeId,placeById[entry.placeId]?.name);
  const address=partner.length===3?partner.slice(1):partner;
  const giftStatus=claimed ? '<small>받음'+dsIcon('check',{size:'xs'})+'</small>' : !current ? '<small>미수령</small>' : btn('note','받기','','take',attrs+off(blocked));
  return `<article class="paper" aria-label="교환일기"${attrs}>${header}
    <div class="entry-heading"><span class="kicker"><b>D+${dday}</b> · ${h(time)}${entry.writtenAt?' '+h(entry.writtenAt):''}</span><h2>${writing && !rerolling?(current?'오늘의 일기':'어제의 일기'):h(title)}</h2>${stamp}</div>
    <div class="letter-lines">${body}<span class="diary-art" aria-hidden="true">${decoration?`<img data-diary-art src="${h(decoration)}" alt="">`:''}</span></div>
    <div class="enclosed"><img src="./assets/d3/diary-${gifts(giftLabel)}.png" alt=""><span>동봉한 선물 <b>${h(giftLabel)}</b></span>${giftStatus}</div>
    <div class="reply"><label${edit?' for="room-reply"':''}>${icon('quill',19)} 나의 답장${canReply?`<small>${current?'내일':'오늘'} ${v.diarySchedule.time} 전까지</small>`:''}</label>
      ${edit?`<textarea id="room-reply" class="ds-textarea diary-reply" maxlength="${ANNEX_REPLY_MAX_LEN}" rows="3" data-diary-draft${attrs} placeholder="${h(address)}에게 답장을 남겨 보세요." spellcheck="false"${off(blocked)}>${h(draft)}</textarea>`:`<p class="hand mine" tabindex="0">${h(reply || '남긴 답장이 없어.')}</p>`}</div>
    <div class="entry-bottom"><div class="paging">${btn('entry',chevron(-1),v.diary[index+1]?.day??'','',' aria-label="이전 일기"'+off(!v.diary[index+1]?'첫 일기':''))}<span>${v.diary.length-index} / ${v.diary.length}</span>${btn('entry',chevron(1),v.diary[index-1]?.day??'','',' aria-label="다음 일기"'+off(index===0?'마지막 일기':''))}</div>
    ${!canReply ? btn('entry',v.note?'오늘로 돌아가기':'첫 화면으로',v.diarySchedule.day,'ink') : edit ? `<small data-reply-count>${draft.length} / ${ANNEX_REPLY_MAX_LEN}</small>${btn('reply','답장 남기기 '+icon('arrow',17),'','ink',attrs+off(blocked))}` : btn('edit','다시 쓰기','','ink',attrs+off(blocked))}</div>
  </article>`;
}
export const diaryDraftKey=(partner,day)=>JSON.stringify([partner,day]);

const order=['table','audio','shelf','window','wall','rug'];
function room(state,v,ui) {
  const times=v.timeModes.map((t,i)=>btn('time',icon(['sun','dusk','moon'][i],16)+(i===2?'밤비':t.label),t.id,'',pressed(t.id===v.tod.id)+off(v.block))).join('');
  const slots=order.map(id=>{
    const s=v.slots.find(row=>row.id===id);
    const art=s.items.find(item=>item.id===s.itemId);
    const title=s.short+' · '+(s.locked?s.hint:s.itemName||'소품 놓기');
    return btn('slot',`<span>${art?itemArt(art):s.locked?icon('lock',18):icon('add',19)}</span><b>${h(s.locked?s.short+' 잠김':shortNames[s.itemId]||s.itemName||s.short)}</b>`,id,'',` title="${h(title)}" aria-label="${h(title)}"`);
  }).join('');
  const sit=v.situationalRoutine,done=v.routineDoneToday;
  const choices=[[sit.id,({meal:'cloche',hearth:'fire',sunset:'dusk',petplay:'cat',heal:'heart',toast:'star'})[sit.id]||'cup',sit.label,sit.sub,sit.doneSub],
    ['gear','compass',v.companion?'탑·여행 출발 준비':'출발 전 장비·짐 정비',v.companion?.isRomantic?'집중 +1　신뢰 +2':'집중 +1','집중 +1 적용됨']];
  const actions=choices.map(([id,glyph,name,sub,finished])=>{
    const picked=done && v.lastRoutineId===id;
    return btn('confirm',`${icon(glyph,23)}<span>${h(name)}<small>${h(picked?finished:sub)}</small></span>`,id,'choice'+(picked?' done':''),off(v.block || (done?'오늘 일상을 마쳤어.':'')));
  }).join('');
  const reason=v.block || (!v.atAnnexPlace?'0층이나 거처 도시에서 이야기를 이어갈 수 있어.':'');
  return `<aside class="living">
    <div class="section"><h3>${h(v.roomLabel)}</h3><i>${v.companion?'Our Room':'My Room'}</i><div class="time" aria-label="방 시간대" role="group">${times}</div></div>
    ${annexStage(state,v,ui)}
    <div class="under"><span>${icon('pin',15)}${h(v.homeCity.name)} · ${h(v.homeCity.dwelling)}</span>
    ${btn('dining',icon('cloche',16)+'식탁','','quiet')}${btn('sound',icon('music',15)+'축음기','','quiet')}${btn('decor-toggle',icon('focus',16)+'꾸미기 핀','','quiet',pressed(ui.decorMode))}</div>
    <div class="shelf">${label('놓아 둔 소품','Keepsakes',`아늑함 <b>${v.cozy} / ${v.cozyMax}</b>`)}<div class="keepsakes">${slots}</div></div>
    <div class="routine">${label('오늘의 일상','Daily',done?'오늘 완료':'하루 한 번')}<div class="choices">${actions}</div>
    ${btn('scene',icon('quill',19)+h(v.roomLabel)+'에서 이야기 이어가기 <i>RP</i>'+icon('arrow',21),'','story',off(reason))}
    ${reason?`<small class="room-reason">${h(reason)}</small>`:''}</div>
  </aside>`;
}

function memories(v,ui) {
  const tag=filters.find(row=>row[0]===ui.albumFilter) || filters[0];
  const records=v.album.map(m=>({...m,title:m.tag}));
  const rows=[...v.diary.map(e=>({tag:'교환일기',day:e.dday,dayLabel:'D+'+e.dday,title:e.title,text:e.text,entry:e.day})),...records]
    .filter(r=>tag[0]==='all'||tag.includes(r.tag)).sort((a,b)=>b.day-a.day);
  const count=Math.max(20,ui.limit || 20);
  const tags=filters.map(([id,name])=>btn('album-filter',name,id,chosen(tag[0],id),pressed(tag[0]===id))).join('');
  const list=rows.slice(0,count).map(r=>{
    const meta=`<i>${h(r.dayLabel)}</i><span><b>${h(r.title)}</b><small>${h(r.text)}</small></span>`;
    return r.entry!=null ? btn('entry',meta+'<em>교환일기</em>'+chevron(1),r.entry,'record') : `<div class="record memory">${meta}</div>`;
  }).join('');
  return `<div class="places filter">${tags}</div><div class="scroll-list">${list||'<p class="prose">이 갈래에 쌓인 기억이 아직 없어.</p>'}${rows.length>count?btn('more','더 보기',count+20):''}</div>
    <div class="diary-memo" data-annex-memo-form><input name="annex-memo" maxlength="${ANNEX_MEMO_MAX_LEN}" value="${h(ui.memos?.get(v.companion?.name||'')||'')}" aria-label="추억 한 줄" placeholder="오늘의 추억 한 줄 남기기…" autocomplete="off"${off(v.block)}>${btn('memo','기록하기','','primary',off(v.block))}</div>`;
}

function decor(state,v,ui) {
  const s=v.slots.find(s=>s.id===ui.slot)||v.slots[0];
  const places=v.slots.map(r=>btn('slot',r.short,r.id,chosen(s.id,r.id),pressed(s.id===r.id))).join('');
  const items=s.items.filter(item=>!item.isKitchen);
  const pieces=items.map(item=>btn('place',itemArt(item)+h(item.name)+(item.unlocked?'':`<small>${h(item.unlockLabel || '잠김')}</small>`),s.id,chosen(s.itemId,item.id),` data-prop="${h(item.id)}"`+pressed(item.id===s.itemId)+off(v.block || (!item.unlocked?item.unlockLabel||'아직 잠겨 있어.':'')))).join('');
  const themes=v.themes.map(t=>btn('theme',`<i class="swatch" style="background:linear-gradient(90deg,${t.swatch1} 50%,${t.swatch2} 50%)"></i>${h(t.name)}`,t.id,chosen(v.theme.id,t.id),pressed(v.theme.id===t.id)+off(v.block))).join('');
  return `${annexStage(state,v,ui,true)}<div class="places">${places}</div>
    ${s.locked?`<p class="prose">${h(s.hint)}</p>`:`<div class="pieces">${pieces}${btn('place','비우기',s.id,s.itemId?'':'chosen',off(v.block || (!s.itemId?'이미 빈 자리야.':'')))}${s.id==='table'?btn('dining','요리 놓기'):''}</div>`}
    <div class="dialog-sub">${label('방 테마','Interior',h(v.cozyTier.label)+' · '+v.cozy+' / '+v.cozyMax)}<div class="pieces">${themes}</div></div>
    <footer>${btn('time','현재 시각에 맞추기','auto','',off(v.block))}${btn('dismiss','완료','','primary')}</footer>`;
}

function dining(v) {
  const dishes=v.bagDishes.map(d=>btn('place',itemArt(d)+h(d.name)+`<small>${h(d.sub)}</small>`,'table',chosen(v.tableDish?.id,d.id),` data-prop="${h(d.id)}"`+pressed(v.tableDish?.id===d.id)+off(v.block))).join('');
  const dish=v.tableDish;
  const meal=dish?`<p class="prose">식탁 위에 ${h(dish.name)}이 놓여 있어.</p><div class="pieces">${btn('place','식탁에서 내리기','table','',off(v.block))}${btn('confirm','함께 먹기','meal','',off(v.block || (v.routineDoneToday?'오늘 일상은 이미 마쳤어.':'')))}</div>`:'<p class="prose">가방에 있는 주방 요리를 놓고 오늘의 일상으로 함께 식사할 수 있어.</p>';
  return `${meal}<div class="pieces dish-list">${dishes||'<small>안채의 주방에서 요리를 만들어 봐.</small>'}</div>
    <div class="dialog-sub">${label('기념 만찬','Feast',v.checklist.filter(c=>c.ok).length+' / '+v.checklist.length)}
    <p class="checks">${v.checklist.map(c=>`<span data-ok="${c.ok}">${c.ok?dsIcon('check',{size:'xs',label:'됨'}):'<span class="ds-badge ds-badge--dot" data-tone="neutral" role="img" aria-label="아직"></span>'} ${h(c.label)}</span>`).join('')}</p></div>
    <footer>${btn('dismiss','닫기')}${btn('feast',v.feastDoneToday?'오늘 기념 만찬 완료':'기념 만찬 열기','','primary',off(v.block||(!v.feastReady?'준비물과 오늘의 만찬 여부를 확인해 줘.':'')))}</footer>`;
}

function milestoneStamps(v,selected) {
  const year=selected.year;
  const marks=v.milestones.filter(m=>m.year===year);
  const prev=v.milestones.findLast(m=>m.year<year);
  const next=v.milestones.find(m=>m.year>year);
  const pending=v.claimableMilestones;
  const unclaimed=pending.findLast(day=>day<selected.day) ?? pending.at(-1);
  const nav=prev || next ? `<div class="stamp-years">
    ${btn('milestones',chevron(-1),prev?.day,'',' aria-label="이전 해 기념일"'+(prev?'':' disabled'))}
    <span>${year}년 차</span>
    ${btn('milestones',chevron(1),next?.day,'',' aria-label="다음 해 기념일"'+(next?'':' disabled'))}
    ${pending.length?btn('milestones','미수령 인장 '+pending.length+'개',unclaimed,'unclaimed',unclaimed===selected.day?' disabled':' aria-label="미수령 인장 '+pending.length+'개 · D+'+unclaimed+' 보기"'):''}
  </div>` : '';
  return `${nav}<div class="stamps" style="--stamp-count:${marks.length}">${marks.map(m=>
    btn('milestones',`<i>D+${m.day}</i><b data-claimable="${m.claimable}">${dsIcon(m.claimable?'star':'star-filled',{size:'xs'})}</b><span>${h(m.seal)}</span>`,m.day,
      (m.reached?'reached ':'')+(m===selected?'selected':''),pressed(m===selected)+` aria-label="D+${m.day} ${h(m.title)} · ${m.claimed?'받음':m.claimable?'인장 받기':timeTo(v,m)}"`)
  ).join('')}</div>`;
}

function modal(state,v,ui) {
  let title,body;
  switch(ui.modal){
    case 'milestones': {
      const selected=v.milestones.find(m=>m.day===ui.mark) || milestoneOf(v);
      title=v.ddayLabel+' '+v.dday+'일';
      body=`${milestoneStamps(v,selected)}
        ${label(h(selected.rewardName),'D+'+selected.day,selected.claimed?'받음':timeTo(v,selected))}
        <p class="prose">${h(selected.bonus)}</p><footer>${btn('history','쌓인 기억 보기','기념일')}${selected.claimable?btn('milestone','인장 받기',selected.day,'primary',off(v.block)):btn('dismiss','확인','','primary')}</footer>`;
      break;
    }
    case 'history': title=ui.albumFilter==='교환일기'?'일기 목록':'쌓인 기억';body=memories(v,ui);break;
    case 'decor': title='방 꾸미기';body=decor(state,v,ui);break;
    case 'dining': title='오늘의 식탁';body=dining(v);break;
    case 'sound': {
      const placed=v.slots.find(s=>s.id==='audio')?.itemId==='bell-horn-mini';
      title='축음기';
      body=`<p class="prose">${placed?'태엽을 감으면 다음 곡으로 넘어가.':'축음기 자리에 청동 종뿔 축음기를 놓으면 곡을 바꿔 들을 수 있어.'}</p><footer>${btn('dismiss','닫기')}${placed?btn('bgm',icon('music',16)+'다음 곡','','primary'):btn('slot','축음기 자리 보기','audio','primary')}</footer>`;
      break;
    }
    case 'confirm': {
      const isMeal=ui.routine==='meal',gear=ui.routine==='gear';
      title=isMeal?'식사하기':gear?'탑·여행 출발 준비':v.situationalRoutine.label;
      body=`<p class="prose">${h(isMeal?(v.tableDish?.name||'요리')+' 한 그릇을 식탁에서 나눠 먹을까?':gear?'떠나기 전에 배낭을 정리할까?':v.situationalRoutine.sub)}</p><small>오늘의 일상은 하루에 한 번만 선택할 수 있어.</small><footer>${btn('dismiss','돌아가기')}${btn('routine',v.companion?'함께하기':'시작하기',ui.routine,'primary',off(v.block || (v.routineDoneToday?'오늘 일상을 마쳤어.':'')))}</footer>`;
      break;
    }
    default:return '';
  }
  return `<dialog class="diary-dialog" aria-labelledby="diary-modal-title" data-dialog="${h(ui.modal)}"><header><h2 id="diary-modal-title">${h(title)}</h2>${btn('dismiss',dsIcon('x',{size:'sm'}),'','ds-btn ds-btn--icon ds-btn--sm diary-close',' aria-label="닫기" title="닫기"')}</header>${body}</dialog>`;
}

export function residenceDiaryView(state,ui={}) {
  const v=annexViewData(state,annexOpen(state) ? annexVisitPets(state) : null);
  if (!v.open) return `<section class="residence-diary room-locked">${icon('home',44)}<h2>거처 · 일기</h2><p>${yardOpen(state)?'마을에 거처를 정하면 내 방이 열려.':'탑 10층을 공략하고 마을에 거처를 정하면 내 방이 열려.'}</p></section>`;
  const today=v.note ? v.diary[0] : null;
  return `<div class="residence-diary" data-person="${h(v.companion?.name||'')}" data-today="${today?.day??''}"${today && !v.block?' data-diary-visit':''}>
    <div class="layout">${identity(v,ui)}${diary(v,ui)}${room(state,v,ui)}</div>${modal(state,v,ui)}
  </div>`;
}
