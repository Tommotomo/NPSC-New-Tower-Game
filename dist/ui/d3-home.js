// 리뉴얼 메인 화면: 마을에서는 행동 선택지를 입력 칸 안 한 줄로 접어 둔다(탑 안에서는 늘 펼친다).
// 펼침 여부는 <html data-d3-choices="open">로 들고, 다시 그려도 남도록 따로 저장한다.
// 좌측 갈피 메뉴(등반자 수첩 · 보급 · 길드 · 안채 · 뒤뜰)는 단독 펼침 아코디언으로 동작하며 <html data-d3-menu-open>에 유지한다.
const KEY = 'npsc:tower:d3-choices:v1';
const root = document.documentElement;
try {
  if (localStorage.getItem(KEY) === 'open') root.dataset.d3Choices = 'open';
} catch { /* 저장소를 못 써도 이번 화면에서는 접고 펼 수 있다. */ }

function syncMenuScroll(nav) {
  if (!nav || !nav.isConnected) return;
  const max = nav.scrollHeight - nav.clientHeight;
  const canScroll = max > 2;
  const atTop = nav.scrollTop <= 2;
  const atBottom = nav.scrollTop >= max - 2;
  nav.style.setProperty('--d3-menu-fade-top', canScroll && !atTop ? '18px' : '0px');
  nav.style.setProperty('--d3-menu-fade-bot', canScroll && !atBottom ? '24px' : '0px');
  const more = nav.closest('.d3-menu-wrap')?.querySelector('[data-d3-menu-more]');
  if (more) more.hidden = !(canScroll && !atBottom);
}

let syncQueued = false;
function scheduleMenuSync() {
  if (syncQueued) return;
  syncQueued = true;
  requestAnimationFrame(() => {
    syncQueued = false;
    for (const nav of document.querySelectorAll('.d3-menu')) syncMenuScroll(nav);
  });
}

document.addEventListener('scroll', event => {
  if (event.target instanceof Element && event.target.classList.contains('d3-menu')) syncMenuScroll(event.target);
}, true);
window.addEventListener('resize', scheduleMenuSync, {passive: true});
if (typeof MutationObserver === 'function') {
  const startObserver = () => {
    const target = document.getElementById('game') || document.body;
    if (!target) return;
    new MutationObserver(scheduleMenuSync).observe(target, {childList: true, subtree: true});
    scheduleMenuSync();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startObserver, {once: true});
  else startObserver();
}

document.addEventListener('click', event => {
  const menuMore = event.target.closest?.('[data-d3-menu-more]');
  if (menuMore) {
    const nav = menuMore.closest('.d3-menu-wrap')?.querySelector('.d3-menu');
    if (nav) nav.scrollBy({top: Math.max(120, Math.round(nav.clientHeight * 0.65)), behavior: 'smooth'});
    return;
  }
  const menuToggle = event.target.closest?.('[data-d3-menu-toggle]');
  if (menuToggle) {
    const key = menuToggle.dataset.d3MenuToggle;
    const current = root.dataset.d3MenuOpen || 'book';
    const next = current === key ? 'none' : key;
    root.dataset.d3MenuOpen = next;
    const nav = menuToggle.closest('.d3-menu');
    if (nav) {
      let openedGroup = null;
      for (const group of nav.querySelectorAll('.d3-menu-group')) {
        const isOpen = group.dataset.menuGroup === next;
        group.classList.toggle('is-open', isOpen);
        const toggle = group.querySelector('[data-d3-menu-toggle]');
        if (toggle) toggle.setAttribute('aria-expanded', String(isOpen));
        const panel = group.querySelector('.d3-menu-acc');
        if (panel) panel.inert = !isOpen;
        if (isOpen) openedGroup = group;
      }
      const finish = () => {
        if (!nav.isConnected) return;
        if (openedGroup && nav.scrollHeight > nav.clientHeight) {
          const navRect = nav.getBoundingClientRect();
          const grpRect = openedGroup.getBoundingClientRect();
          if (grpRect.top < navRect.top) nav.scrollBy({top: grpRect.top - navRect.top, behavior: 'smooth'});
          else if (grpRect.bottom > navRect.bottom) nav.scrollBy({top: Math.min(grpRect.bottom - navRect.bottom, grpRect.top - navRect.top), behavior: 'smooth'});
        }
        syncMenuScroll(nav);
      };
      const panel = (openedGroup || menuToggle.closest('.d3-menu-group'))?.querySelector('.d3-menu-acc');
      if (panel) panel.addEventListener('transitionend', event => { if (event.propertyName === 'grid-template-rows') finish(); }, {once: true});
      scheduleMenuSync();
      setTimeout(finish, 260);
    }
    return;
  }
  const button = event.target.closest?.('[data-d3-choices-toggle]');
  if (!button) return;
  const open = root.dataset.d3Choices !== 'open';
  if (open) root.dataset.d3Choices = 'open';
  else delete root.dataset.d3Choices;
  for (const each of document.querySelectorAll('[data-d3-choices-toggle]')) each.setAttribute('aria-expanded', String(open));
  try { localStorage.setItem(KEY, open ? 'open' : 'closed'); } catch { /* 위와 같다. */ }
});
