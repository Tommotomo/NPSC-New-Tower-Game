import {isDeletableLogEntry, isEditableLogEntry, isSoleTurnAnswerEntry, LOG_EDIT_MAX_LENGTH} from '../game/engine.js';
import {sceneSpeaker} from '../game/scene-memory.js';
import {escapeHTML as h, icon} from './shared.js';

export {isDeletableLogEntry, isEditableLogEntry};

export function resolveLogEntryDeletion(state, id, {emptySubmission = false} = {}) {
  const entry = Array.isArray(state?.log) ? state.log.find(line => line.id === id) : null;
  if (!isDeletableLogEntry(entry, state)) return null;
  const speaker = sceneSpeaker(entry, state);
  const soleReply = isSoleTurnAnswerEntry(state, entry);
  const title = speaker ? `${speaker}의 이 대사를 삭제할까요?` : '이 대사를 삭제할까요?';
  const body = soleReply
    ? '이 턴의 마지막 대사 문단이 장면과 이후 AI 대화 문맥에서 지워집니다. 내가 입력한 내용과 확정된 게임 결과는 유지됩니다. 삭제 후에는 복구할 수 없습니다.'
    : '이 대사 문단이 장면과 이후 AI 대화 문맥에서 지워집니다. 다른 서술과 확정된 게임 상태는 그대로 유지됩니다. 삭제 후에는 복구할 수 없습니다.';
  const message = emptySubmission ? `내용을 비워 저장하려고 합니다.\n${body}` : body;
  return {entry, speaker, soleReply, title, body: message};
}

function logEditTrigger(entry, {busy = false, label = '', surface = 'scene'}, index) {
  const targetLabel = `${label || '기록'} ${index + 1}번째 문단 수정`;
  return `<button type="button" class="log-edit-trigger" data-act="edit-log" data-id="${h(entry.id)}" data-surface="${h(surface)}" data-paragraph-index="${index}" aria-label="${h(targetLabel)}" title="${h(targetLabel)}"${busy ? ' disabled' : ''}>${icon('edit')}</button>`;
}

function logParagraphs(text) {
  return Array.from(text.matchAll(/\S[\s\S]*?(?=\r?\n\s*\n|$)/gu), match => {
    const body = match[0].trimEnd();
    return {body, start:match.index, end:match.index + body.length};
  });
}

export function logParagraphRange(text,index) {
  const paragraph = logParagraphs(text)[index];
  return paragraph ? {start:paragraph.start, end:paragraph.end} : null;
}

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ko', {granularity:'grapheme'}) : null;

// Keep the final character, its closing punctuation, and its pencil on one line.
export function editableLogParagraphs(entry, options, {decorate = html => html, transform = body => body, renderParagraph} = {}) {
  return logParagraphs(entry.text).map(({body: originalBody},index) => {
    const body = String(transform(originalBody,index) ?? originalBody);
    const editHTML = isEditableLogEntry(entry) ? logEditTrigger(entry,options,index) : '';
    const rendered = renderParagraph?.({body,index,entry,editHTML});
    if (rendered != null) return rendered;
    if (!body) return editHTML ? '<p class="log-editable-paragraph">'+editHTML+'</p>' : '';
    if (!isEditableLogEntry(entry)) return '<p>'+decorate(h(body))+'</p>';
    const punctuation = body.match(/\p{P}+$/u);
    const last = punctuation?.index || body.length;
    const finalCharacter = graphemes?.segment(body).containing(last - 1);
    const cut = finalCharacter?.index ?? (last - Array.from(body.slice(0,last)).at(-1).length);
    const text = h(body.slice(0,cut))+'<span class="log-edit-tail">'+h(body.slice(cut));
    return '<p class="log-editable-paragraph">'+decorate(text)+editHTML+'</span></p>';
  }).join('');
}

export function logEditForm(entry, {label = '', surface = 'scene', busy = false, deletable = isDeletableLogEntry(entry)} = {}) {
  const text = String(entry.text || '');
  const lineBreaks = (text.match(/\n/g) || []).length;
  const rows = Math.min(12, Math.max(3, Math.ceil(text.length / 44) + lineBreaks));
  const heading = label ? `${label} · 말투·대사 수정` : '서술·말투 수정';
  const kicker = !label || label === '장면 서술' ? '서술 수정 중' : '수정 중';
  const note = deletable
    ? '저장하거나 대사를 삭제하면 이후 AI 응답 문맥에 바로 반영돼.'
    : '저장하면 이후 AI 응답 문맥에 수정된 말투가 바로 반영돼.';
  const deleteLabel = label ? `${label}의 이 대사 삭제` : '이 대사 삭제';
  const deleteButton = deletable
    ? `<button type="button" class="ds-btn ds-btn--danger ds-btn--sm tower-btn secondary log-edit-delete" data-act="delete-log" data-id="${h(entry.id)}" data-surface="${h(surface)}" aria-label="${h(deleteLabel)}" title="이 대사 문단을 장면과 이후 AI 문맥에서 삭제합니다"${busy ? ' disabled' : ''}>${icon('trash')}<span>이 대사 삭제</span></button>`
    : '';
  return `<form class="log-edit-form" data-edit-log-id="${h(entry.id)}" data-surface="${h(surface)}" aria-label="${h(heading)}">
    <div class="log-edit-head dossier-mono">
      <span class="log-edit-kicker">${h(kicker)}</span>
      <span class="log-edit-hint">Ctrl+Enter 저장 · Esc 취소</span>
    </div>
    <textarea class="ds-textarea log-edit-input" name="text" rows="${rows}" maxlength="${LOG_EDIT_MAX_LENGTH}"${deletable ? '' : ' required'} aria-label="수정할 내용"${busy ? ' disabled' : ''}>${h(text)}</textarea>
    <div class="log-edit-foot">
      <span class="log-edit-note">${h(note)}</span>
      <div class="ds-btn-group log-edit-actions" data-layout="hug"${surface === 'scene' && globalThis.document?.documentElement?.dataset?.visualTheme === 'd3' ? ' data-surface="parchment"' : ''}>
        ${deleteButton}
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm tower-btn secondary log-edit-cancel" data-act="cancel-log-edit" data-id="${h(entry.id)}" data-surface="${h(surface)}">취소</button>
        <button type="submit" class="ds-btn ds-btn--primary ds-btn--sm tower-btn log-edit-save"${busy ? ' disabled' : ''}>저장</button>
      </div>
    </div>
  </form>`;
}
