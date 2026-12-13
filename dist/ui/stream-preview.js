import {escapeHTML as h} from './shared.js';

function streamParagraphs(text, showCaret) {
  const parts = String(text ?? '').trim().split(/\n\s*\n/u).filter(Boolean);
  if (!parts.length) return '';
  return parts.map((body, idx) => {
    const caret = showCaret && idx === parts.length - 1
      ? '<span class="stage-stream-caret" aria-hidden="true"></span>'
      : '';
    return `<p>${h(body)}${caret}</p>`;
  }).join('');
}

export function renderStreamPreview(snapshot, {streaming = true} = {}) {
  const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : [];
  if (!entries.length) return '';
  const activeCaret = Boolean(streaming && !snapshot?.sceneClosed);
  const items = entries.map((entry, idx) => {
    const isLast = idx === entries.length - 1;
    const body = streamParagraphs(entry.text, activeCaret && isLast);
    if (!body) return '';
    if (entry.role === 'companion' && entry.speaker) {
      return `<div class="stage-companion-entry is-streaming-entry"><blockquote><span>${h(entry.speaker)}</span>${body}</blockquote></div>`;
    }
    return `<div class="stage-gm-entry is-streaming-entry"><div class="stage-gm-block">${body}</div></div>`;
  }).filter(Boolean).join('');
  if (!items) return '';
  return `<div id="stage-stream-preview" class="stage-stream-preview" data-stream-preview aria-live="polite" aria-busy="${streaming ? 'true' : 'false'}">${items}</div>`;
}
