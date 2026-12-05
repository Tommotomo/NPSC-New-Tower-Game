// 리뉴얼 메인 화면: 마을에서는 행동 선택지를 입력 칸 안 한 줄로 접어 둔다(탑 안에서는 늘 펼친다).
// 펼침 여부는 <html data-d3-choices="open">로 들고, 다시 그려도 남도록 따로 저장한다.
const KEY = 'npsc:tower:d3-choices:v1';
const root = document.documentElement;
try {
  if (localStorage.getItem(KEY) === 'open') root.dataset.d3Choices = 'open';
} catch { /* 저장소를 못 써도 이번 화면에서는 접고 펼 수 있다. */ }

document.addEventListener('click', event => {
  const button = event.target.closest?.('[data-d3-choices-toggle]');
  if (!button) return;
  const open = root.dataset.d3Choices !== 'open';
  if (open) root.dataset.d3Choices = 'open';
  else delete root.dataset.d3Choices;
  for (const each of document.querySelectorAll('[data-d3-choices-toggle]')) each.setAttribute('aria-expanded', String(open));
  try { localStorage.setItem(KEY, open ? 'open' : 'closed'); } catch { /* 위와 같다. */ }
});
