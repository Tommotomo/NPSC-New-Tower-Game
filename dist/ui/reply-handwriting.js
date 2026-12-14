// 답장 필체는 이 브라우저의 화면 설정이다. 일기 원문과 저장 슬롯에는 넣지 않는다.
export const REPLY_HANDWRITING_KEY = 'npsc:tower:reply-handwriting:v1';
export const REPLY_HANDWRITINGS = [
  {id:'memo', label:'온글잎 메모앤옥자체'},
  {id:'busan', label:'부산단디손글씨'},
  {id:'tture', label:'그리운X국한박 뚜레'},
];
const byId = new Map(REPLY_HANDWRITINGS.map(font => [font.id, font]));
const normalize = id => byId.has(id) ? id : 'memo';

function defaultStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}

export function createReplyHandwritingPrefs({storage = defaultStorage(), root = globalThis.document?.documentElement} = {}) {
  let current = 'memo';
  try { current = normalize(storage?.getItem(REPLY_HANDWRITING_KEY)); } catch {}
  if (root) root.dataset.replyHand = current;

  function set(id) {
    current = normalize(id);
    if (root) root.dataset.replyHand = current;
    try { storage?.setItem(REPLY_HANDWRITING_KEY, current); } catch { /* 저장이 막혀도 열린 화면에는 적용한다. */ }
    return current;
  }
  return {get:() => current, set};
}

export const replyHandwritingPrefs = createReplyHandwritingPrefs();
