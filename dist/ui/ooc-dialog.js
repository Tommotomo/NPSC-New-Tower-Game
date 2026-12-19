import {popupHead} from './shared.js';

// Keep this conversation local to the open dialog. Nothing here is a story turn.
export function openOocDialog({question, model, ask, onAnswered, trigger}) {
  const doc = trigger.ownerDocument;
  const modal = doc.createElement('dialog');
  modal.className = 'scene-travel-dialog ooc-dialog';
  modal.setAttribute('aria-labelledby','ooc-title');
  modal.innerHTML = popupHead({titleId:'ooc-title', code:'OOC', titleHTML:'<span><span class="d3-only">OOC · </span>장면 밖 대화</span>', closeLabel:'대화 닫기', closeAttrs:'data-ooc-close'})+
    '<div class="ooc-context"><strong></strong><span>턴과 시간은 그대로예요.</span></div>'+
    '<div class="ooc-log" role="log" tabindex="0" aria-label="장면 밖 대화 기록" aria-live="polite"></div>'+
    '<form class="ooc-form"><textarea class="ds-textarea" rows="2" maxlength="2000" aria-label="장면 밖 질문" placeholder="현재 기록에 대해 물어보세요. 예) 진행 중인 의뢰는 뭐야?"></textarea>'+
      '<div class="ooc-actions"><button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-ooc-close>장면으로 돌아가기</button>'+
      '<button type="submit" class="ds-btn ds-btn--primary ds-btn--md">묻기</button></div></form>';
  const log = modal.querySelector('.ooc-log');
  const field = modal.querySelector('textarea');
  const send = modal.querySelector('[type="submit"]');
  const back = modal.querySelector('.ooc-actions [data-ooc-close]');
  modal.querySelector('.ooc-context strong').textContent = model || '기본 답변 · 기록 조회';
  const history = [];
  const controller = new AbortController();
  const {signal} = controller;
  function sync() {
    send.disabled = field.disabled || !field.value.trim();
    back.textContent = field.disabled ? '중단하고 돌아가기' : '장면으로 돌아가기';
  }
  async function submit(text) {
    if (!text || field.disabled || signal.aborted) return;
    field.disabled = true;
    field.value = '';
    sync();
    const request = doc.createElement('p');
    const response = doc.createElement('p');
    request.className = 'ooc-question';
    request.textContent = text;
    response.className = 'ooc-answer is-waiting';
    response.textContent = '현재 기록을 확인하고 있어요…';
    log.append(request,response);
    log.scrollTop = log.scrollHeight;
    try {
      const answer = await ask(text,history,signal);
      if (!modal.open || signal.aborted) return;
      response.textContent = answer;
      response.classList.remove('is-waiting');
      if (!history.length) onAnswered();
      history.push({question:text,answer});
      field.placeholder = '이어 묻기 · ooc- 없이 입력하세요';
      field.setAttribute('aria-label','이어 묻기');
    } catch (error) {
      if (!modal.open || signal.aborted) return;
      response.className = 'ooc-answer is-error';
      const detail = /캐릭터 가이드/u.test(error.message) ? '같은 질문으로 다시 시도해 주세요.' : error.message;
      response.textContent = '답변을 받지 못했어요. '+(detail || '잠시 후 다시 시도해 주세요.');
      field.value = text;
    } finally {
      if (modal.open && !signal.aborted) {
        field.disabled = false;
        sync();
        request.scrollIntoView({block:'start'});
        if (!matchMedia('(pointer: coarse)').matches) field.focus({preventScroll:true});
      }
    }
  }
  modal.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.target !== field || event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat) field.form.requestSubmit();
  });
  field.addEventListener('input',sync);
  field.form.addEventListener('submit',event => {
    event.preventDefault();
    event.stopPropagation();
    void submit(field.value.trim());
  });
  for (const button of modal.querySelectorAll('[data-ooc-close]')) button.addEventListener('click',() => modal.close());
  return new Promise(resolve => {
    modal.addEventListener('close',() => {
      controller.abort();
      modal.remove();
      if (trigger.isConnected) trigger.focus({preventScroll:true});
      resolve();
    },{once:true});
    doc.body.append(modal);
    sync();
    modal.showModal();
    if (question) void submit(question);
    else field.focus({preventScroll:true});
  });
}
