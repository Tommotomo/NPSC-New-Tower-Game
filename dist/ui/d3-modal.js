// 리뉴얼(D-3) 모달 규칙.
// 창(맨 앞 창)·등반자 수첩·단축키 안내·브라우저 모달 대화창이 열려 있으면
// 딤 뒤의 버튼과 요소는 눌리지 않고, 딤을 누르면 그 창이 닫힌다. ×도 그대로 닫는다.
const root = document.documentElement;
const isRenewal = () => root.dataset.visualTheme === 'd3';

// 모달 밖에 그려지지만 모달의 일부로 보는 것들: 떠 있는 스크롤 막대, 알림, 말풍선 도움말.
const PASS_THROUGH = '.floating-scroll-layer, .dossier-toast-container, .npsc-tooltip, #toast-container';

function shown(el) {
  if (!el?.isConnected || el.hidden) return false;
  const css = getComputedStyle(el);
  return css.display !== 'none' && css.visibility !== 'hidden';
}

// 맨 위에 떠 있는 모달 하나와, 그것을 닫는 방법.
function activeModal() {
  const help = document.getElementById('shortcut-help-popover');
  if (shown(help)) {
    return {el: help, allow: '#shortcut-help-button', close: () => document.getElementById('shortcut-help-button')?.click()};
  }
  // 일정·둘러보기 같은 장면 팝오버도 다른 창과 같게: 뒤는 눌리지 않고, 바깥을 누르면 닫힌다.
  const popover = [...document.querySelectorAll('#game .scene-popover')].find(el => { try { return el.matches(':popover-open'); } catch { return false; } });
  if (popover) {
    return {el: popover, close: () => popover.querySelector('[data-scene-popup-close]')?.click()};
  }
  const notebook = document.querySelector('#game .play-desk.notebook-open>:is(.status-notebook,.climber-book)');
  const front = document.querySelector('#play-windows:not([hidden]) .play-window.is-front:not(.is-folded)');
  // 화면 전체를 쓰는 새 수첩 위로는 창(가방·프로필 편집 등)이 뜬다. 그때는 맨 앞 창이 모달이다.
  const bookUnderWindow = notebook?.classList.contains('climber-book') && shown(front);
  if (shown(notebook) && !bookUnderWindow) {
    return {el: notebook, close: () => notebook.querySelector('[data-act="d3-sheet-close"]')?.click()};
  }
  if (shown(front)) {
    return {el: front, close: () => front.querySelector('[data-window-action="close"]')?.click()};
  }
  return null;
}

function closeDialog(dialog) {
  // 머리줄의 × 단추를 먼저 찾는다(검색 닫기 같은 안쪽 단추를 누르지 않도록).
  const button = ['.popup-close', '[data-modal-close]', 'button[aria-label="취소"]']
    .map(selector => dialog.querySelector(selector)).find(Boolean);
  if (button) button.click();
  else if (typeof dialog.requestClose === 'function') dialog.requestClose();
  else dialog.close();
}

function outsideDialogBox(dialog, event) {
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

let swallowClick = false;

// 누르기 시작한 순간에 판정한다. 딤을 누르면 창을 닫고, 그 누름은 뒤로 전달하지 않는다.
document.addEventListener('pointerdown', event => {
  swallowClick = false;
  if (!isRenewal() || event.button !== 0) return;
  const path = event.composedPath();

  // 브라우저 모달 대화창: 딤(::backdrop)을 누르면 대화창 자신이 대상이 된다.
  const dialog = [...document.querySelectorAll('dialog[open]')].filter(d => d.matches(':modal')).at(-1);
  if (dialog) {
    if (event.target === dialog && outsideDialogBox(dialog, event)) {
      event.preventDefault();
      closeDialog(dialog);
      swallowClick = true;
    }
    return;
  }

  const modal = activeModal();
  if (!modal) return;
  if (path.some(node => node instanceof Element && (node === modal.el || node.matches?.(PASS_THROUGH)))) return;
  if (modal.allow && path.some(node => node instanceof Element && node.matches?.(modal.allow))) return;
  event.preventDefault();
  event.stopPropagation();
  // 닫기 단추를 대신 누른 뒤에야 이어지는 클릭을 삼킨다(먼저 켜면 닫기 클릭까지 삼킨다).
  modal.close();
  swallowClick = true;
}, true);

// 같은 누름에서 이어지는 click·mouseup은 뒤쪽 요소에 닿지 않게 삼킨다.
for (const type of ['click', 'mouseup', 'pointerup', 'dblclick', 'contextmenu']) {
  document.addEventListener(type, event => {
    if (!swallowClick) return;
    event.preventDefault();
    event.stopPropagation();
    if (type === 'click' || type === 'contextmenu') swallowClick = false;
  }, true);
}

// 마우스를 올려도 딤 뒤의 요소가 반응하지 않도록, 모달이 열린 동안 표식을 붙여 둔다.
let currentModal = null;
function sync() {
  const modal = isRenewal() ? activeModal() : null;
  currentModal = modal?.el || null;
  root.classList.toggle('d3-modal-open', Boolean(modal));
  root.classList.toggle('d3-modal-notebook', Boolean(modal?.el.classList.contains('status-notebook')));
  document.querySelectorAll('.d3-modal-active').forEach(el => { if (el !== modal?.el) el.classList.remove('d3-modal-active'); });
  // 이미 붙어 있으면 건드리지 않는다. 같은 값으로 다시 써도 변화 기록이 생겨서,
  // 떠 있는 스크롤 막대와 서로를 매 프레임 깨우는 고리가 생겼다(수첩이 열린 동안 CPU 35%).
  if (modal && !modal.el.classList.contains('d3-modal-active')) modal.el.classList.add('d3-modal-active');
}
let frame = 0;
new MutationObserver(records => {
  // 스크롤 막대·도움말 풍선처럼 모달 판정과 무관한 층의 변화, 값이 그대로인 변화는 무시한다.
  // 열린 모달 안쪽(창 본문·수첩 쪽)만 바뀐 경우도 어느 모달이 맨 위인지는 그대로다. 그때마다
  // 계산 스타일을 읽으면 탭을 바꿀 때마다 문서 전체 스타일을 한 번 더 계산했다.
  const inside = target => currentModal && target !== currentModal && currentModal.isConnected && currentModal.contains(target);
  const relevant = records.some(r => !r.target.closest?.(PASS_THROUGH) && !inside(r.target) &&
    (r.type !== 'attributes' || r.oldValue !== r.target.getAttribute(r.attributeName)));
  if (relevant && !frame) frame = requestAnimationFrame(() => { frame = 0; sync(); });
}).observe(document.body, {subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden', 'open']});
sync();

// 작은 펼침 목록(현재 상태 등)은 바깥을 누르면 닫는다.
document.addEventListener('click', event => {
  for (const pop of document.querySelectorAll('details[data-autoclose][open]')) if (!pop.contains(event.target)) pop.open = false;
});
