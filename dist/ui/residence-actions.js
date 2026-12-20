// 갈피를 넘기거나 소품을 바꿔도 작성 중인 글은 상대와 날짜별로 유지한다.
// 저장을 확정하기 전까지 임시 입력은 이 캐릭터 세션 안에서만 관리한다.
import {diaryDraftKey} from './residence-diary.js';
import {ANNEX_REPLY_MAX_LEN,archiveAnnexDiary} from '../game/annex.js';
import {dueAnnexDiaries,stageAnnexDiaries,parseAnnexDiary,prepareAnnexDiaryRequest,saveAnnexDiaryText} from '../game/annex-diary.js';
import {diaryReader} from '../game/annex-reader.js';
import {previousAnnexDiaryText,repeatsAnnexDiarySentence} from '../game/annex-diary-repetition.js';
import {withDerivedCache} from '../game/derived-cache.js';

export const freshResidence=()=>({
  slot:'table',decorMode:false,modal:'',albumFilter:'all',talkText:null,talkIdx:0,
  drafts:new Map(),memos:new Map(),aiBusy:false,writing:null,writingStage:'',entryDay:null,entryPartner:'',limit:20,
});

// 정시 작성과 수동 다시 받기는 같은 서신 통로를 한 번에 하나씩 쓴다.
export function createDiaryWriter({read,getStore,update:commit,client,selectModel,onWriting,onFallback,petsFor}) {
  const tried=new Map();
  let active=null;
  let pending=null;
  let queue=Promise.resolve(),session=0;
  const pause=()=>new Promise(resolve=>setTimeout(resolve,350));

  // 장면 확정에도 같은 저장 대기열이 필요하다. 잠금 해제를 먼저 기다린 다음
  // 기본 글과 AI 본문 각각을 최신 상태에 적용한다.
  function update(change) {
    const store=getStore?.(),slot=read()?.id,generation=session;
    if (!store?.afterReply) return commit(change);
    return store.afterReply(slot,()=>{
      if (generation!==session || getStore()!==store || read()?.id!==slot) return false;
      return commit(change);
    });
  }

  async function tick(previous=null) {
    const state=read(),generation=session;
    if (!withDerivedCache(()=>dueAnnexDiaries(state,previous).length)) return false;
    let jobs=[];
    const saved=await update(next=>{
      if (session!==generation || next.id!==state.id) return {skipSave:true};
      const count=next.tower.yard.annex?.diary?.length ?? 0;
      jobs=withDerivedCache(()=>stageAnnexDiaries(next,previous,petsFor));
      if ((next.tower.yard.annex?.diary?.length ?? 0)===count) return {skipSave:true};
    });
    if (!saved || session!==generation) return false;
    for (const job of jobs) {
      queue=queue.catch(()=>false).then(async()=>{
        while (session===generation && read()?.id===job.slot) {
          if (!active && !read().pendingReply && !selectModel(read()).busy) return write(job);
          await pause();
        }
      });
    }
    return queue;
  }

  function cancel() {
    if (!active) return;
    active.controller.abort('cancel-letter');
    active=null;
    onWriting(null);
  }

  async function write({partner,day,roomPets,autoId,request:prepared},manual=false,instructions='') {
    const state=read();
    if (!state) return false;
    const target={slot:state.id,partner,day,roomPets};
    const entry=state.tower.yard.annex?.diary?.find(e=>e.partner===partner && e.day===day);
    if (!manual && entry?.autoId && !prepared) return false;
    if (prepared) {
      if (!autoId || entry?.autoId!==autoId) return false;
      Object.assign(target,{autoId,request:prepared});
    }
    const key=diaryDraftKey(partner,day);
    if (active && (manual || active.key===key)) return false;
    if (active) cancel();
    if (manual) {
      if (!entry) return false;
      target.reroll={turn:state.turn,original:{...entry},instructions};
    } else if (entry?.fromAi || entry?.claimed || entry?.reply) return;
    const saveLocal=entry ? true : update(next=>withDerivedCache(()=>archiveAnnexDiary(next,target)));
    if (!manual && tried.get(partner)===day) return saveLocal;
    const selection=selectModel(state);
    if (selection.fallbackOnly || (!selection.ready && !selection.connecting)) return manual ? false : saveLocal;

    const controller=new AbortController();
    const {signal}=controller;
    active={key,controller};
    onWriting(key,manual?'reroll':'initial');
    try {
      if (!(await saveLocal) || signal.aborted) return;
      if (selection.connecting) await client.getSettings();
      if (pending) await pending;
      if (signal.aborted) return;
      while (prepared && !signal.aborted && (read()?.pendingReply || selectModel(read()).busy)) await pause();
      const current=read();
      if (signal.aborted || current?.id!==target.slot) return false;
      const selected=selectModel(current);
      if (!selected.ready || selected.fallbackOnly) return false;
      const request=withDerivedCache(()=>prepareAnnexDiaryRequest(current,target));
      if (!request) return false;
      tried.set(partner,day);
      if (selected.targetProvider) Object.assign(request,{targetProvider:selected.targetProvider,targetModel:selected.targetModel});
      if (selected.effort) request.effort=selected.effort;
      async function receive(input) {
        const response=client.letter(input,{signal,context:{turn:current.turn,playerName:current.player.name}});
        // 편지함과 일기는 같은 서신 요청 통로를 하나씩 쓴다.
        pending=response.then(()=>{},()=>{}).finally(()=>{pending=null;});
        const result=await response;
        if (signal.aborted || read()?.id!==target.slot) return null;
        return parseAnnexDiary(result.text,partner,diaryReader(read(),partner));
      }
      const repeatsYesterday=writing=>writing && repeatsAnnexDiarySentence(writing.text,previousAnnexDiaryText(read(),partner,day));
      let writing=await receive(request);
      if (repeatsYesterday(writing)) {
        writing=await receive({
          ...request,
          system:request.system+'\n앞선 초안에 어제와 같은 문장이 들어가 저장되지 않았다. yesterdayDiary의 문장을 하나도 되풀이하지 않고 새로 써라.',
        });
        if (repeatsYesterday(writing)) writing=null;
      }
      if (signal.aborted || read()?.id!==target.slot) return;
      if (!writing) return manual ? false : onFallback();
      if (manual) onWriting(key,'saving');
      // 진행 중인 장면의 복제본에 저장하면 장면 확정 때 글이 유실된다.
      while (prepared && !signal.aborted && read()?.pendingReply) await pause();
      if (signal.aborted || read()?.id!==target.slot) return false;
      let applied=false;
      const saved=await update(next=>{
        applied=!signal.aborted && saveAnnexDiaryText(next,target,writing);
        if (!applied) return {skipSave:true};
      });
      return saved && applied;
    } catch {
      if (!signal.aborted) {
        if (manual) return false;
        onFallback();
      }
    } finally {
      if (active?.controller===controller) {
        active=null;
        onWriting(null);
      }
    }
  }
  return {tick,visit:target=>write(target),reroll:(target,instructions)=>write(target,true,instructions),
    cancel,get pending(){return pending;},reset(){session++;queue=Promise.resolve();cancel();tried.clear();}};
}

export function diaryTarget(el) {
  const p=el.closest('[data-partner][data-day]');
  return {partner:p?.dataset.partner,day:Number(p?.dataset.day)};
}

export function rememberResidenceInput(ui,el) {
  if (el.matches('[data-diary-draft]')) {
    const {partner,day}=diaryTarget(el);
    ui.drafts.set(diaryDraftKey(partner,day),el.value);
    el.closest('.paper').querySelector('[data-reply-count]').textContent=el.value.length+' / '+ANNEX_REPLY_MAX_LEN;
    el.setCustomValidity('');
  } else if (el.name==='annex-memo') {
    ui.memos.set(el.closest('.residence-diary').dataset.person,el.value);
    el.setCustomValidity('');
  }
}

export function changeResidenceView(ui,button) {
  const {act,id}=button.dataset;
  const room=button.closest('.residence-diary');
  if (!room) return false;
  const person=room.dataset.person;
  switch(act) {
    case 'annex-edit': {
      const {partner,day}=diaryTarget(button);
      ui.drafts.set(diaryDraftKey(partner,day),room.querySelector('.mine').textContent);
      break;
    }
    case 'annex-dismiss': ui.modal='';break;
    case 'annex-slot':ui.slot=id;ui.modal='decor';break;
    case 'annex-decor-toggle':ui.decorMode=!ui.decorMode;break;
    case 'annex-history':
    case 'annex-album-filter':ui.modal='history';ui.albumFilter=id;ui.limit=20;break;
    case 'annex-entry':ui.modal='';ui.entryDay=Number(id);ui.entryPartner=person;break;
    case 'annex-more':ui.limit=Number(id);break;
    case 'annex-milestones':ui.modal='milestones';ui.mark=Number(id);break;
    case 'annex-dining':ui.modal='dining';break;
    case 'annex-sound':ui.modal='sound';break;
    case 'annex-confirm':ui.modal='confirm';ui.routine=id;break;
    default:return false;
  }
  return true;
}

// 수첩 갱신 때마다 같은 dialog 노드가 남아도 열린 상태를 복원한다.
export function syncResidence(rail) {
  const root=rail?.querySelector('.residence-diary');
  if (!root) return;
  const panel=root.querySelector('.diary-dialog');
  if (panel && !panel.open) panel.showModal();
}
