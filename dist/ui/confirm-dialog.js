import {escapeHTML as h, popupHead} from './shared.js';

function splitConfirmCopy(title, message) {
  const lines = String(message ?? '').split(/\r?\n/u).map(s => s.trim()).filter(Boolean);
  if (title) return {heading: String(title).trim(), paragraphs: lines};
  if (lines.length > 1) return {heading: lines[0], paragraphs: lines.slice(1)};
  if (lines.length === 1) {
    const line = lines[0];
    const q = line.indexOf('? ');
    if (q > 0 && q < line.length - 2) {
      return {heading: line.slice(0, q + 1), paragraphs: [line.slice(q + 2).trim()]};
    }
    return {heading: line, paragraphs: []};
  }
  return {heading: '확인할까요?', paragraphs: []};
}

function openChoiceDialog({
  message = '',
  title = '',
  code = 'CHECK',
  confirmLabel = '확인',
  cancelLabel = '취소',
  showCancel = true,
  danger = false,
  trigger = null,
} = {}) {
  const doc = trigger?.ownerDocument || globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') return Promise.resolve(false);
  if (doc.querySelector('.app-confirm-dialog[open]')) return Promise.resolve(false);

  const {heading, paragraphs} = splitConfirmCopy(title, message);
  const titleId = 'app-confirm-title';
  const descId = 'app-confirm-desc';
  const modal = doc.createElement('dialog');
  modal.className = `scene-travel-dialog app-confirm-dialog${danger ? ' is-danger' : ''}`;
  modal.setAttribute('aria-labelledby', titleId);
  if (paragraphs.length) modal.setAttribute('aria-describedby', descId);

  const bodyHTML = paragraphs.length
    ? `<div class="app-confirm-body" id="${descId}">${paragraphs.map(p => `<p>${h(p)}</p>`).join('')}</div>`
    : '';
  const cancelBtn = showCancel
    ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-confirm-cancel autofocus>${h(cancelLabel)}</button>`
    : '';
  const confirmVariant = danger ? 'danger' : 'primary';
  const confirmBtn = `<button type="submit" class="ds-btn ds-btn--${confirmVariant} ds-btn--md" data-travel-confirm data-confirm-ok${showCancel ? '' : ' autofocus'}>${h(confirmLabel)}</button>`;

  modal.innerHTML = `<form method="dialog">
    ${popupHead({titleId, code, titleHTML: h(heading), closeLabel: showCancel ? `${cancelLabel}` : '닫기', closeAttrs: 'data-dialog-close'})}
    ${bodyHTML}
    <div class="scene-travel-actions app-confirm-actions ds-btn-group" data-layout="equal" style="--ds-btn-cols:${showCancel ? 2 : 1}">
      ${cancelBtn}
      ${confirmBtn}
    </div>
  </form>`;

  return new Promise(resolve => {
    let confirmed = false;
    let settled = false;
    let outsideStart = false;
    const okBtn = modal.querySelector('[data-confirm-ok]');
    const cancelEl = modal.querySelector('[data-confirm-cancel]');
    const closeBtn = modal.querySelector('[data-dialog-close]');

    const finish = () => {
      if (settled) return;
      settled = true;
      modal.remove();
      if (trigger?.isConnected && !trigger.disabled) trigger.focus({preventScroll: true});
      resolve(confirmed);
    };

    cancelEl?.addEventListener('click', () => { if (modal.open) modal.close(); else finish(); });
    closeBtn?.addEventListener('click', () => { if (modal.open) modal.close(); else finish(); });
    modal.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      event.stopPropagation();
      if (!modal.open || okBtn.disabled) return;
      confirmed = true;
      okBtn.disabled = true;
      modal.close();
    });
    modal.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    const outside = event => {
      const box = modal.getBoundingClientRect();
      return event.target === modal && (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom);
    };
    modal.addEventListener('pointerdown', event => { outsideStart = outside(event); });
    modal.addEventListener('click', event => {
      if (outsideStart && outside(event) && modal.open) modal.close();
      outsideStart = false;
    });
    modal.addEventListener('close', finish, {once: true});

    doc.body.append(modal);
    if (typeof modal.showModal === 'function') modal.showModal();
    else {
      modal.setAttribute('open', '');
    }
  });
}

export function confirmDialog(options = {}) {
  return openChoiceDialog({...options, showCancel: true});
}

export function alertDialog(options = {}) {
  return openChoiceDialog({
    code: 'NOTICE',
    title: '안내',
    confirmLabel: '확인',
    ...options,
    showCancel: false,
  });
}
