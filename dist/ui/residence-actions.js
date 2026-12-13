// 갈피를 넘기거나 소품을 바꿔도 작성 중인 글은 상대와 날짜별로 유지한다.
// 저장을 확정하기 전까지 임시 입력은 이 캐릭터 세션 안에서만 관리한다.
import {diaryDraftKey} from './residence-diary.js';
import {ANNEX_REPLY_MAX_LEN} from '../game/annex.js';

export const freshResidence=()=>({
  slot:'table',decorMode:false,modal:'',albumFilter:'all',talkText:null,talkIdx:0,
  drafts:new Map(),memos:new Map(),aiBusy:false,entryDay:null,entryPartner:'',limit:20,
});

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
