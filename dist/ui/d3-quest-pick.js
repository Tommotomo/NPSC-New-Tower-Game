// 리뉴얼(D-3) 의뢰 창: 왼쪽 목록에서 고른 의뢰 하나를 오른쪽 양피지에 펼친다.
// 표시만 바꾸는 층이라 저장이나 게임 상태는 건드리지 않는다. 다른 화면 결에서는 표식이 붙어도 모양이 같다.
let picked = '';

const keyOf = card => card.querySelector('.kit-quest-name')?.textContent?.trim() || '';

function sync(root) {
  for (const list of root.querySelectorAll('.kit-quest-list')) {
    const cards = [...list.querySelectorAll('.kit-quest')].filter(card => !card.closest('details:not([open])'));
    if (!cards.length) continue;
    const current = cards.find(card => keyOf(card) === picked) || cards[0];
    for (const card of list.querySelectorAll('.kit-quest')) {
      const on = card === current;
      if (card.classList.contains('is-picked') !== on) card.classList.toggle('is-picked', on);
      // 양피지 맨 위에 큰 제목을 한 번만 끼운다(다시 그려지면 묶음째 새로 오므로 중복되지 않는다).
      const detail = card.querySelector(':scope > .kit-quest-detail');
      if (detail && !detail.querySelector(':scope > .d3-quest-title')) {
        const title = document.createElement('strong');
        title.className = 'd3-quest-title';
        title.setAttribute('aria-hidden', 'true');
        title.textContent = detail.dataset.title || '';
        detail.prepend(title);
      }
      const head = card.querySelector('.kit-card-head');
      if (head && head.tabIndex !== 0) { head.tabIndex = 0; head.setAttribute('role', 'button'); }
      if (head) head.setAttribute('aria-pressed', String(on));
    }
  }
}

export function bindQuestPick(root, {onPick} = {}) {
  if (!root) return;
  const pick = (event, viaKey = false) => {
    const head = event.target.closest?.('.kit-quest > .kit-card-head');
    if (!head || (!viaKey && event.target.closest('button, a'))) return;
    picked = keyOf(head.parentElement);
    sync(root);
    onPick?.();
    if (viaKey) event.preventDefault();
  };
  root.addEventListener('click', event => pick(event));
  root.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches?.('.kit-quest > .kit-card-head')) pick(event, true);
  });
  root.addEventListener('toggle', () => sync(root), true);
  new MutationObserver(() => sync(root)).observe(root, {childList: true, subtree: true});
  sync(root);
}
