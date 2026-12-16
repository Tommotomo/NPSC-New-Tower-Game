import {journalScenePage} from '../game/scene-memory.js';
import {derivedView,withDerivedCache} from '../game/derived-cache.js';
import {searchMailForJournal} from '../game/mail.js';
import {turnAnswerTarget} from '../game/turn-answer.js';
import {exactRewindStart, turnRewindTarget} from '../game/turn-rewind.js';
import {escapeHTML as h, actionButton, renderDisclosure} from './shared.js';
import {confirmDialog} from './confirm-dialog.js';
import {editableLogParagraphs, isDeletableLogEntry, isEditableLogEntry, logEditForm} from './log-edit.js';

const pageSize = 10;
export const deletedAnswerNote = '<small class="log-edited-badge dossier-mono">답변 삭제됨</small>';
export function sourceSceneLink(label,turn,place='') {
  if (!Number.isSafeInteger(turn) && !place) return '';
  const query = Number.isSafeInteger(turn) ? turn+'턴' : place;
  const origin = [place,Number.isSafeInteger(turn) && turn+'턴'].filter(Boolean).join(' · ');
  return actionButton(label+' · '+origin,'open-panel','','ds-btn ds-btn--secondary ds-btn--xs source-scene-link','data-id="journal" data-journal-query="'+h(query)+'"');
}
const clean = text => text.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'');

export function turnAnswerDeleteButton(state,turn) {
  const target=turnAnswerTarget(state,turn);
  if (!target) return '';
  const label = h(turn)+'턴 답변 서술만 삭제 (게임 상태 유지)';
  return actionButton('','delete-turn-answer','trash','turn-answer-delete',
    `data-slot="${h(state.id)}" data-turn="${h(turn)}" data-id="${h(target.id)}" data-answer-token="${h(target.token)}" aria-label="${label}" title="${label}"`);
}

const TURN_ANSWER_DELETE_BODY = '장면 서술과 인물 대사가 일지와 이후 대화의 기억에서 지워집니다. 내가 입력한 내용과 확정된 게임 결과는 유지됩니다. 삭제 후에는 복구할 수 없습니다.';

export function resolveTurnAnswerDeletion(state, dataset) {
  const target = turnAnswerTarget(state, Number(dataset?.turn));
  if (dataset?.slot !== state?.id || !target || target.id !== dataset?.id || target.token !== dataset?.answerToken) return null;
  return {
    target,
    title: `${target.turn}턴의 답변을 삭제할까요?`,
    body: TURN_ANSWER_DELETE_BODY,
    message: `${target.turn}턴의 답변을 삭제할까요?\n${TURN_ANSWER_DELETE_BODY}`,
  };
}

export function confirmTurnAnswerDeletion(state, dataset, confirm = () => false) {
  const resolved = resolveTurnAnswerDeletion(state, dataset);
  if (!resolved) return null;
  return confirm(resolved.message) ? resolved.target : null;
}

export async function confirmTurnAnswerDeletionModal(state, dataset, trigger = null) {
  const resolved = resolveTurnAnswerDeletion(state, dataset);
  if (!resolved) return null;
  const ok = await confirmDialog({
    title: resolved.title,
    message: resolved.body,
    code: 'DELETE',
    confirmLabel: '삭제',
    danger: true,
    trigger,
  });
  return ok ? resolved.target : null;
}

export function resolveTurnRewindTarget(state, dataset) {
  const target = turnRewindTarget(state, Number(dataset?.turn));
  if (!target || dataset?.slot !== state?.id || target.id !== dataset?.id || target.token !== dataset?.rewindToken) return null;
  return target;
}

export function turnRewindControl(state, turn, {confirmingRewind = null, surface = 'scene', busy = false} = {}) {
  const target = turnRewindTarget(state, turn);
  if (!target) return turn > 0 && turn < exactRewindStart(state)
    ? '<small class="dossier-mono" title="이전 저장에는 정확한 상태 복원 기록이 없습니다. JSON 백업을 가져와 복원할 수 있습니다.">복원 기록 없음</small>' : '';
  const confirming = Boolean(
    confirmingRewind
    && confirmingRewind.turn === target.turn
    && confirmingRewind.id === target.id
    && confirmingRewind.surface === surface,
  );
  const attrs = `data-slot="${h(state.id)}" data-turn="${h(target.turn)}" data-id="${h(target.id)}" data-rewind-token="${h(target.token)}" data-surface="${h(surface)}"`;
  if (confirming) {
    const scope = target.removedTurns === 1
      ? `${target.turn}턴 롤백 (상태 복원)`
      : `${target.turn}~${target.fromTurn}턴 롤백 (상태 복원)`;
    const confirmTip = target.removedTurns === 1
      ? `${target.turn}턴 입력·결과와 동화·아이템·위치를 모두 ${target.toTurn}턴 상태로 되돌립니다 (15초간 되돌리기 가능)`
      : `${target.turn}턴부터 ${target.fromTurn}턴까지(${target.removedTurns}턴) 로그와 모든 게임 상태를 ${target.toTurn}턴으로 되돌립니다 (15초간 되돌리기 가능)`;
    return `<span class="turn-rewind-confirm dossier-mono" role="group" aria-label="${h(target.turn)}턴 이전으로 상태 되돌리기 확인">`
      + `<span class="turn-rewind-scope">${h(scope)}</span>`
      + `<button type="button" class="turn-rewind-ok" data-act="confirm-turn-rewind" ${attrs} title="${h(confirmTip)}"${busy ? ' disabled' : ''}>상태 복원</button>`
      + `<button type="button" class="turn-rewind-cancel" data-act="cancel-turn-rewind" data-turn="${h(target.turn)}" data-id="${h(target.id)}" data-surface="${h(surface)}">취소</button>`
      + `</span>`;
  }
  const tip = target.removedTurns === 1
    ? `${target.turn}턴을 취소하고 게임 전체 상태를 ${target.toTurn}턴으로 되돌리기`
    : `${target.turn}턴부터 최신 ${target.fromTurn}턴까지(${target.removedTurns}턴)를 취소하고 게임 상태를 ${target.toTurn}턴으로 되돌리기`;
  return `<button type="button" class="turn-rewind-trigger dossier-mono" data-act="request-turn-rewind" ${attrs} aria-label="${h(target.turn)}턴 이전으로 상태 되돌리기" title="${h(tip)}"${busy ? ' disabled' : ''}>턴 되돌리기</button>`;
}

function exchangeBody(state, scene, {byId = null, editingLogId = null, confirmingRewind = null, busy = false} = {}) {
  const people = scene.people?.length ? '<p class="journal-cast" data-side-type="helper">등장인물 · '+scene.people.map(name => h(name)).join(', ')+'</p>' : '';
  const rewindControl = scene.turn >= 1 ? turnRewindControl(state, scene.turn, {confirmingRewind, surface:'journal', busy}) : '';
  let placedRewind = false;
  const transcript = scene.entries.map(entry => {
    const raw = byId?.get(entry.id) || entry;
    const heading = h(entry.speaker) + (raw.role === 'player' && raw.answerDeleted ? ' '+deletedAnswerNote : '');
    const lineRewind = !placedRewind && rewindControl && raw.role === 'player' ? (placedRewind = true, rewindControl) : '';
    const headHTML = lineRewind ? `<div class="journal-line-head"><strong>${heading}</strong>${lineRewind}</div>` : `<strong>${heading}</strong>`;
    const editable = isEditableLogEntry(raw);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return '<div class="journal-line is-editable is-editing" data-log-id="'+h(entry.id)+'">'+headHTML+
        logEditForm(raw,{label:entry.speaker,surface:'journal',busy,deletable:isDeletableLogEntry(raw,state)})+'</div>';
    }
    const body = editable ? editableLogParagraphs(raw,{busy,label:entry.speaker,surface:'journal'}) : '<p>'+h(entry.text)+'</p>';
    return '<div class="journal-line'+(editable ? ' is-editable' : '')+'" data-log-id="'+h(entry.id)+'">'+headHTML+body+'</div>';
  }).join('');
  const fallbackRewind = rewindControl && !placedRewind ? `<div class="journal-turn-rewind-bar">${rewindControl}</div>` : '';
  return '<div class="archive-prose">'+fallbackRewind+people+transcript+turnAnswerDeleteButton(state,scene.turn)+'</div>';
}

function exchange(state,scene,query,options={}) {
  const term = clean(query);
  const line = (term && scene.entries.find(entry => clean(entry.text).includes(term))) ||
    scene.entries.find(entry => entry.role === 'player') || scene.entries[0];
  const excerpt = (line?.text || '').replace(/\s+/g,' ').trim();
  const title = scene.turn ? scene.turn + '턴' : '프롤로그';
  const active = scene.entries.some(entry=>entry.id === options.editingLogId) ||
    options.confirmingRewind?.surface === 'journal' && options.confirmingRewind.turn === scene.turn;
  const deferred = options.lazy && !active;
  return renderDisclosure({className:'journal-exchange',attrs:`data-exchange="${h(scene.turn)}"${deferred ? ' data-journal-lazy' : ''}`,open:Boolean(active),
    summaryHTML:'<strong>'+h(title)+' · '+h(scene.placeName)+'</strong>'+
      (excerpt ? '<span>'+h(excerpt.length > 75 ? excerpt.slice(0,75)+'…' : excerpt)+'</span>' : ''),
    bodyHTML:deferred ? '<div data-journal-body></div>' : exchangeBody(state,scene,options)});
}

// Called on disclosure open and after a live refresh restores open rows. Never
// keep a closure over an old save: actions and their tokens use the current state.
export function hydrateJournalExchange(node,state,{editingLogId=null,confirmingRewind=null}={}) {
  if (!node?.open || (!node.hasAttribute('data-journal-lazy') && !node.hasAttribute('data-journal-mail-lazy'))) return false;
  const archive = node.closest('.scene-archive');
  if (!state || archive?.dataset.journalSlot !== state.id) return false;
  if (node.hasAttribute('data-journal-mail-lazy')) {
    const letter = mailMatches(state,node.dataset.journalMailQuery).find(item=>item.id === node.dataset.mailJournal);
    const body = node.querySelector('[data-journal-body]');
    if (!letter || !body) return false;
    body.outerHTML = mailBody(letter);
    node.removeAttribute('data-journal-mail-lazy');
    return true;
  }
  const page = journalScenePage(state,Number(node.dataset.exchange)+'턴',{limit:1});
  const scene = page.scenes[0],body = node.querySelector('[data-journal-body]');
  if (!scene || !body) return false;
  body.outerHTML = exchangeBody(state,scene,{byId:page.byId,editingLogId,confirmingRewind,busy:Boolean(state.pendingReply)});
  node.removeAttribute('data-journal-lazy');
  return true;
}

const mailMatches = (state,query) => withDerivedCache(()=>derivedView(state,'journal-mail:'+clean(query),()=>searchMailForJournal(state,query)));
const mailBody = letter => '<div class="archive-prose"><p class="journal-cast">' + h(letter.placeName) + '</p><p>' + h(letter.fullText).replace(/\n/g, '<br>') + '</p></div>';
function mailMatchesHTML(state,query,{visible=pageSize,from=0,lazy=false}={}) {
  const letters = mailMatches(state,query);
  if (!letters.length) return '';
  const rows = letters.slice(from,visible).map(letter => renderDisclosure({
    className: 'journal-exchange',
    attrs: `data-mail-journal="${h(letter.id)}"${lazy ? ' data-journal-mail-lazy data-journal-mail-query="'+h(query)+'"' : ''}`,
    summaryHTML: '<strong>' + h(letter.direction) + ' · ' + h(letter.person) + ' (' + h(letter.dateLabel) + ')</strong>' +
      '<span>' + h(letter.gist.length > 75 ? letter.gist.slice(0, 75) + '…' : letter.gist) + '</span>',
    bodyHTML: lazy ? '<div data-journal-body></div>' : mailBody(letter),
  })).join('') + (visible < letters.length ? actionButton('편지 10통 더 보기','journal-mail-more','','ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary') : '');
  return from ? rows : '<section class="journal-mail-results" aria-label="편지함 기록">' +
    '<p class="journal-count" data-side-type="helper">편지함 기록 ' + letters.length + '통</p>' +rows+'</section>';
}

function results(state, query, visible, {editingLogId = null, confirmingRewind = null, from = 0, lazy = false, mailVisible = pageSize} = {}) {
  const {scenes,total:count,byId} = journalScenePage(state,query,{offset:from,limit:Math.max(0,visible-from)});
  const mailBlock = !from && query.trim() ? mailMatchesHTML(state,query,{visible:mailVisible,lazy}) : '';
  const busy = Boolean(state?.pendingReply);
  const label = query.trim() ? '검색 결과 ' : '전체 ';
  return (from ? '' : '<p class="journal-count" role="status" data-side-type="helper">'+label+count+'장면</p>')+
    (count ? scenes.map(scene => exchange(state,scene,query,{byId,editingLogId,confirmingRewind,busy,lazy})).join('') :
      (mailBlock ? '' : '<p class="vx-empty">다른 단어나 장소 이름으로 찾아봐.</p>'))+
    (visible < count ? actionButton('장면 더 보기','journal-more','','ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary') : '')+mailBlock;
}

export function journalArchive(state,{query='',visible=pageSize,editingLogId=null,confirmingRewind=null,lazy=false,mailVisible=pageSize}={}) {
  return '<section class="scene-archive" aria-label="지난 장면" data-journal-slot="'+h(state?.id)+'"'+(lazy ? ' data-journal-deferred' : '')+'>'+
    '<label class="journal-search"><strong>지난 장면 검색</strong><input type="search" class="ds-input ds-input--sm" data-journal-search placeholder="대사, 이름, 장소" value="'+h(query)+'"'+(editingLogId ? ' disabled title="기록 수정을 저장하거나 취소한 뒤 검색할 수 있어요."' : '')+'></label>'+
    '<div data-journal-results>'+results(state,query,visible,{editingLogId,confirmingRewind,lazy,mailVisible})+'</div></section>';
}

// Update only the results while typing so Korean IME composition and focus stay intact.
export function bindJournalSearch(root,getState,getEditingId = () => null,getConfirmingRewind = () => null) {
  let query = '', visible = pageSize, mailVisible = pageSize, timer = null;
  const cancel = () => { clearTimeout(timer); timer = null; };
  const options = () => ({editingLogId:getEditingId(),confirmingRewind:getConfirmingRewind()});
  const hydrate = node => hydrateJournalExchange(node,getState(),options());
  const paint = archive => {
    const host = archive?.querySelector('[data-journal-results]');
    const state = getState();
    if (!state || !host || archive.dataset.journalSlot !== state.id || getEditingId()) return;
    host.innerHTML = results(state,query,visible,{...options(),mailVisible,lazy:archive.hasAttribute('data-journal-deferred')});
  };
  const type = event => {
    const field = event.target;
    if (!field.matches?.('[data-journal-search]')) return;
    cancel();
    if (getEditingId()) { field.value = query; return; }
    if (event.isComposing || query === field.value) return;
    const archive = field.closest('.scene-archive');
    timer = setTimeout(()=>{
      timer = null;
      if (!field.isConnected || getState()?.id !== archive?.dataset.journalSlot) return;
      if (getEditingId()) { field.value = query; return; }
      query = field.value;
      visible = mailVisible = pageSize;
      paint(archive);
    },140);
  };
  root.addEventListener('input',type);
  root.addEventListener('compositionend',type);
  root.addEventListener('toggle',event=>hydrate(event.target),true);
  root.addEventListener('journal-refresh',event=>{
    if (getEditingId()) {
      cancel();
      const field = event.target.querySelector('[data-journal-search]');
      if (field) field.value = query;
    }
    for (const node of event.target.querySelectorAll('[data-journal-lazy][open],[data-journal-mail-lazy][open]')) hydrate(node);
  });
  root.addEventListener('click',event => {
    const button = event.target.closest?.('[data-act="journal-more"],[data-act="journal-mail-more"]');
    if (!button) return;
    const archive = button.closest('.scene-archive');
    if (getState()?.id !== archive?.dataset.journalSlot) return;
    cancel();
    const field = archive.querySelector('[data-journal-search]');
    if (getEditingId()) field.value = query;
    const value = field.value;
    if (value !== query) { query = value; visible = mailVisible = pageSize; paint(archive); return; }
    if (button.dataset.act === 'journal-mail-more') {
      const previous = mailVisible;
      mailVisible += pageSize;
      button.insertAdjacentHTML('beforebegin',mailMatchesHTML(getState(),query,{from:previous,visible:mailVisible,lazy:archive.hasAttribute('data-journal-deferred')}));
      if (!button.dataset.historyAuto) archive.querySelectorAll('[data-mail-journal]')[previous]?.querySelector('summary')?.focus({preventScroll:true});
      queueMicrotask(()=>button.remove());
      return;
    }
    const previous = visible;
    visible += pageSize;
    button.insertAdjacentHTML('beforebegin', results(getState(),query,visible,{from:previous,...options(),lazy:archive.hasAttribute('data-journal-deferred')}));
    const automatic = button.dataset.historyAuto;
    queueMicrotask(() => button.remove());
    if (!automatic) archive.querySelectorAll('[data-exchange]')[previous]?.querySelector('summary')?.focus({preventScroll:true});
  });
  return {
    options:() => ({query,visible,mailVisible,lazy:true}),
    search(value) { cancel(); if (getEditingId()) return; query = value; visible = mailVisible = pageSize; },
    reset() { cancel(); query = ''; visible = mailVisible = pageSize; },
  };
}

// A model reply can finish while the reader is searching the journal.
export function refreshOpenJournal(host,html) {
  const journal = host.querySelector('.vx-journal');
  if (!journal) return false;
  const template = document.createElement('template');
  template.innerHTML = html;
  const field = journal.querySelector('[data-journal-search]');
  const nextField = template.content.querySelector('[data-journal-search]');
  if (field && nextField) {
    field.disabled = nextField.disabled;
    field.title = nextField.title;
    if (field !== document.activeElement) field.value = nextField.value;
  }
  const exchangeKey = node => node.dataset.exchange || node.dataset.chronicleChapter || node.dataset.chronicleExpedition || node.dataset.chroniclePerson || node.dataset.mailJournal || '';
  const open = new Set([...journal.querySelectorAll('.journal-exchange[open]')].map(exchangeKey).filter(Boolean));
  const focused = document.activeElement?.closest('.journal-exchange');
  for (const selector of ['[data-journal-results]','[data-journal-chronicle]','[data-journal-facts]']) {
    const current = journal.querySelector(selector);
    const next = template.content.querySelector(selector);
    if (current && next) {
      if (selector === '[data-journal-results]') {
        const activeForm = current.querySelector('.log-edit-form');
        const nextForm = next.querySelector('.log-edit-form');
        if (activeForm && nextForm && activeForm.dataset.editLogId === nextForm.dataset.editLogId) continue;
      }
      for (const node of next.querySelectorAll('.journal-exchange')) {
        const k = exchangeKey(node);
        if (k && open.has(k)) node.open = true;
      }
      if (current.innerHTML !== next.innerHTML) current.replaceChildren(...next.childNodes);
    }
  }
  journal.dispatchEvent(new Event('journal-refresh',{bubbles:true}));
  if (focused && !focused.isConnected) {
    const key = exchangeKey(focused);
    const match = key && [...journal.querySelectorAll('.journal-exchange')].find(node => exchangeKey(node) === key);
    match?.querySelector('summary')?.focus({preventScroll:true});
  }
  return true;
}
