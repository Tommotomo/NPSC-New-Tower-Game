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

function streamEntry(entry,caret) {
  const body = streamParagraphs(entry.text,caret);
  if (!body) return '';
  if (entry.role === 'companion' && entry.speaker) {
    return `<div class="stage-companion-entry is-streaming-entry"><blockquote><span>${h(entry.speaker)}</span>${body}</blockquote></div>`;
  }
  return `<div class="stage-gm-entry is-streaming-entry"><div class="stage-gm-block">${body}</div></div>`;
}

export function renderStreamPreview(snapshot, {streaming = true} = {}) {
  const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : [];
  if (!entries.length) return '';
  const activeCaret = Boolean(streaming && !snapshot?.sceneClosed);
  const items = entries.map((entry,idx)=>streamEntry(entry,activeCaret && idx===entries.length-1)).join('');
  if (!items) return '';
  return `<div id="stage-stream-preview" class="stage-stream-preview" data-stream-preview aria-live="polite" aria-busy="${streaming ? 'true' : 'false'}">${items}</div>`;
}

const sameRow=(a,b)=>a && b && a.role===b.role && a.speaker===b.speaker && a.text===b.text;

// A stream grows at the end. Retain completed paragraphs, including the
// reader's selection, and never rebuild the preview for bookkeeping deltas.
export function updateStreamPreview(reader,node,previous,snapshot) {
  const rows=snapshot.entries, before=previous?.entries;
  if (!rows.length) { node?.remove(); return null; }
  const caret=!snapshot.sceneClosed && !snapshot.finished;
  const reuse=node && before?.length && node.childElementCount===before.length && rows.length>=before.length &&
    before.every((row,i)=>i===before.length-1 || sameRow(row,rows[i]));
  if (reuse && rows.length===before.length && sameRow(rows.at(-1),before.at(-1)) &&
      previous.sceneClosed===snapshot.sceneClosed && previous.finished===snapshot.finished) return previous;
  const follow=!node || reader.scrollHeight-reader.scrollTop-reader.clientHeight<96;
  if (reuse) {
    const tail=rows.slice(before.length-1);
    node.lastElementChild.outerHTML=tail.map((row,i)=>streamEntry(row,caret && i===tail.length-1)).join('');
    if (previous.finished!==snapshot.finished) node.setAttribute('aria-busy',String(!snapshot.finished));
  } else {
    const html=renderStreamPreview(snapshot,{streaming:!snapshot.finished});
    if (node) node.outerHTML=html;
    else reader.insertAdjacentHTML('beforeend',html);
  }
  if (follow) reader.scrollTop=reader.scrollHeight;
  return snapshot;
}
