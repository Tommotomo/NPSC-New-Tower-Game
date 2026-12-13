import {MAX_REGENERATION_INSTRUCTIONS} from '../game/regeneration-guidance.js';
import {popupHead} from './shared.js';

let activeDialog = null;

export function dismissRegenerationDialog() {
  activeDialog?.finish(null);
}

export async function promptRegeneration({turn, initialInstructions = '', onDraft, onSubmit, trigger, title = '장면 다시 받기', description = '원하는 방향이나 피할 전개를 적어 줘.<br>지침은 이번 리롤에만 적용돼.', placeholder = '인물 A는 인물 B를 공격하지 않는다.\n갑자기 화해하는 전개가 되지 않도록 나레이션한다.', submitLabel = '다시 받기', turnText = null, diary = false} = {}) {
  // A second click must not create a second request or replace an unfinished draft.
  if (activeDialog) return null;
  const doc = trigger?.ownerDocument || document;
  const modal = doc.createElement('dialog');
  modal.id = 'regeneration-dialog';
  modal.className = 'regeneration-dialog';
  modal.setAttribute('aria-labelledby', 'regeneration-title');
  modal.setAttribute('aria-describedby', 'regeneration-description');
  modal.innerHTML = `<form data-regeneration-form>
    ${popupHead({titleId:'regeneration-title',code:'REROLL · <span class="regeneration-turn"></span>',titleHTML:title,closeLabel:`${title} 닫기`,closeAttrs:'data-regeneration-cancel'})}
    <div class="regeneration-body">
    <p id="regeneration-description">${description}</p>
    <div class="regeneration-field ds-field">
      <label class="ds-field__label" for="regeneration-instructions">추가 지침 <span>(선택)</span></label>
      <textarea class="ds-textarea" id="regeneration-instructions" name="regenerationInstructions" rows="5" maxlength="${MAX_REGENERATION_INSTRUCTIONS}" aria-describedby="regeneration-counter"></textarea>
      <p id="regeneration-counter" class="regeneration-counter dossier-mono"></p>
    </div>
    <footer class="regeneration-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:2">
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-regeneration-cancel>취소</button>
      <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-regeneration-submit>${submitLabel}</button>
    </footer>
    </div>
  </form>`;
  const form = modal.querySelector('form');
  const input = form.elements.regenerationInstructions;
  input.placeholder = placeholder;
  const counter = modal.querySelector('#regeneration-counter');
  const turnLabel = modal.querySelector('.regeneration-turn');
  turnLabel.textContent = turnText ?? (Number.isSafeInteger(turn) && turn >= 0 ? turn+'턴' : '현재 장면');
  if (diary) {
    modal.classList.add('diary-regeneration');
    const caption = modal.querySelector('.window-code .d3-only');
    if (caption) caption.textContent = turnLabel.textContent;
  }
  input.value = String(initialInstructions ?? '');
  const updateCounter = () => {counter.textContent = input.value.length.toLocaleString('ko-KR')+' / '+MAX_REGENERATION_INSTRUCTIONS.toLocaleString('ko-KR')+'자';};
  updateCounter();
  input.addEventListener('input', event => {
    event.stopPropagation();
    input.setCustomValidity('');
    updateCounter();
    onDraft?.(input.value);
  });
  return new Promise((resolve, reject) => {
    let settled = false;
    const session = {finish};
    function finish(value) {
      if (settled) return;
      settled = true;
      if (activeDialog === session) activeDialog = null;
      if (modal.open) modal.close();
      modal.remove();
      if (trigger?.isConnected && !trigger.disabled) trigger.focus({preventScroll:true});
      resolve(value);
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!modal.open || settled) return;
      // Preserve the full wording: truncation could remove a final negation.
      if (input.value.trim().length > MAX_REGENERATION_INSTRUCTIONS) {
        input.setCustomValidity('추가 지침은 2,000자 이내로 적어 줘.');
        input.reportValidity();
        return;
      }
      onSubmit?.();
      finish(input.value.trim());
    });
    for (const cancel of modal.querySelectorAll('[data-regeneration-cancel]')) cancel.addEventListener('click', event => {
      event.stopPropagation();
      finish(null);
    });
    modal.addEventListener('cancel', event => {
      event.preventDefault();
      event.stopPropagation();
      finish(null);
    });
    modal.addEventListener('close', () => finish(null), {once:true});
    modal.addEventListener('keydown', event => {
      // Composer keyboard shortcuts must never consume text entered in this dialog.
      event.stopPropagation();
      if (event.target === input && event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.isComposing) {
        event.preventDefault();
        if (!event.repeat) form.requestSubmit();
      }
    });
    activeDialog = session;
    (doc.getElementById('game') || doc.body).append(modal);
    try {
      modal.showModal();
      input.focus({preventScroll:true});
      input.setSelectionRange(input.value.length, input.value.length);
    } catch (error) {
      if (activeDialog === session) activeDialog = null;
      modal.remove();
      reject(error);
    }
  });
}
