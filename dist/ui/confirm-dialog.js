import {dsConfirm} from './shared.js';

// 확인 · 안내 대화상자. v2.5 C14부터 DS dsConfirm(ds-modal 해부 + dsOpenDialog) 한 곳에서 그린다.
// 제목이 없으면 메시지 첫 줄(또는 첫 물음표까지)을 제목으로, 나머지를 본문 문단으로 나눈다.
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
  confirmLabel = '확인',
  cancelLabel = '취소',
  showCancel = true,
  danger = false,
  trigger = null,
} = {}) {
  const {heading, paragraphs} = splitConfirmCopy(title, message);
  return dsConfirm({title: heading, body: paragraphs, danger, confirmLabel, cancelLabel, showCancel, opener: trigger});
}

export function confirmDialog(options = {}) {
  return openChoiceDialog({...options, showCancel: true});
}

export function alertDialog(options = {}) {
  return openChoiceDialog({
    title: '안내',
    confirmLabel: '확인',
    ...options,
    showCancel: false,
  });
}
