// 갈피를 넘기거나 소품을 바꿔도 작성 중인 글은 상대와 날짜별로 유지한다.
// 저장을 확정하기 전까지 임시 입력은 이 캐릭터 세션 안에서만 관리한다.
import {diaryDraftKey} from './residence-diary.js';
import {ANNEX_REPLY_MAX_LEN,archiveAnnexDiary} from '../game/annex.js';
import {parseAnnexDiary,prepareAnnexDiaryRequest,saveAnnexDiaryText} from '../game/annex-diary.js';
import {annexReader,conflictsWithReader} from '../game/annex-reader.js';
import {withDerivedCache} from '../game/derived-cache.js';

export const freshResidence=()=>({
  slot:'table',decorMode:false,modal:'',albumFilter:'all',talkText:null,talkIdx:0,
  drafts:new Map(),memos:new Map(),aiBusy:false,writing:null,writingStage:'',entryDay:null,entryPartner:'',limit:20,
});

// 첫 열람과 명시적인 리롤은 같은 요청을 공유한다. 탭 전환으로 중복 호출하지 않는다.
export function createDiaryWriter({read,update,client,selectModel,onWriting,onFallback}) {
  const tried=new Map();
  let active=null;
  let pending=null;

  function cancel() {
    if (!active) return;
    active.controller.abort('cancel-letter');
    active=null;
    onWriting(null);
  }

  async function write({partner,day,roomPets},manual=false,instructions='') {
    const state=read();
    if (!state) return false;
    const target={slot:state.id,partner,day,roomPets};
    const key=diaryDraftKey(partner,day);
    if (active && (manual || active.key===key)) return false;
    if (active) cancel();
    const entry=state.tower.yard.annex?.diary?.find(e=>e.partner===partner && e.day===day);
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
      const current=read();
      const selected=selectModel(current);
      if (!selected.ready || selected.fallbackOnly) return false;
      const request=withDerivedCache(()=>prepareAnnexDiaryRequest(current,target));
      if (!request) return false;
      tried.set(partner,day);
      if (selected.targetProvider) Object.assign(request,{targetProvider:selected.targetProvider,targetModel:selected.targetModel});
      const response=client.letter(request,{signal,context:{turn:current.turn,playerName:current.player.name}});
      // 편지함과 일기는 같은 서신 요청 통로를 하나씩 쓴다.
      pending=response.then(()=>{},()=>{}).finally(()=>{pending=null;});
      const result=await response;
      if (signal.aborted || read()?.id!==target.slot) return;
      const writing=parseAnnexDiary(result.text,partner);
      if (!writing || conflictsWithReader(writing.text,annexReader(read(),partner))) return manual ? false : onFallback();
      if (manual) onWriting(key,'saving');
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
  return {visit:target=>write(target),reroll:(target,instructions)=>write(target,true,instructions),
    cancel,get pending(){return pending;},reset(){cancel();tried.clear();}};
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
