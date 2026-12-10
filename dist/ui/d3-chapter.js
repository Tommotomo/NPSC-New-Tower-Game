// 리뉴얼(D-3) 「장소 들어서기」 표제 화면. 새 층이나 마을에 처음 들어설 때 잠깐 구역·마을 이름을 보여 준다.
// 화면 연출만 맡는다. 게임 상태는 읽기만 하고, 본 장소 목록과 자동 넘김 여부만 이 브라우저에 적어 둔다.
const SEEN_KEY = 'npsc:tower:d3-chapter-seen:';
const AUTO_KEY = 'npsc:tower:d3-chapter-auto';
const HOLD_MS = 2800;

const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));

// The same artwork frames map arrivals and account loading; only copy changes.
export function chapterContent({zone,sub='',description='',isFloor=false,titleId=''}) {
  return `<span class="d3-chapter-ring" aria-hidden="true"></span><span class="d3-chapter-orbit" aria-hidden="true"></span>
    <div class="d3-chapter-body">
      <span class="d3-chapter-dots" aria-hidden="true"><i></i><i></i><i></i></span>
      <h2${titleId ? ` id="${esc(titleId)}"` : ''}><span aria-hidden="true">·</span> ${esc(zone)} <span aria-hidden="true">·</span></h2>
      ${sub ? `<p class="d3-chapter-sub${isFloor ? '' : ' is-region'}">${esc(sub)}</p>` : ''}
      ${description ? `<p class="d3-chapter-desc"${titleId ? ` id="${esc(titleId)}-description"` : ''}>${esc(description)}</p>` : ''}
    </div>`;
}

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장이 막힌 브라우저에서는 매번 보여 줘도 된다 */ }
}

/** 이 저장 기록에서 이 층의 표제를 아직 안 봤으면 true를 돌려주고 본 것으로 적는다. */
export function chapterDue(slotId, placeId) {
  const seen = read(SEEN_KEY + slotId, []);
  if (!Array.isArray(seen) || seen.includes(placeId)) return false;
  write(SEEN_KEY + slotId, [...seen, placeId].slice(-400));
  return true;
}

let open = null;

export function closeChapter() {
  if (!open) return;
  const {el, timer, onKey, focusBack} = open;
  open = null;
  clearTimeout(timer);
  document.removeEventListener('keydown', onKey, true);
  el.classList.add('is-leaving');
  setTimeout(() => el.remove(), 320);
  focusBack?.focus?.({preventScroll: true});
}

export function showChapter(host, {kind = 'floor', zone, floor = null, subtitle = '', boss = false, description = ''}) {
  closeChapter();
  const auto = read(AUTO_KEY, true) !== false;
  const isFloor = kind === 'floor' && floor !== null && floor !== undefined;
  const sub = isFloor ? `Floor ${floor}${boss ? ' · Zone Boss' : ''}` : subtitle;
  const ariaLabel = isFloor ? `${floor}층 ${zone}에 들어선다` : `${zone}에 들어선다`;
  const el = document.createElement('div');
  el.className = 'd3-chapter' + (isFloor ? '' : ' is-town');
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', ariaLabel);
  el.innerHTML = `<div class="d3-chapter-tools">
      <button type="button" data-chapter="auto" aria-pressed="${auto}" title="잠시 뒤 저절로 넘어가기">자동 →</button>
      <button type="button" data-chapter="skip">넘기기</button>
    </div>
    ${chapterContent({zone,sub,description,isFloor})}`;
  const state = {el, timer: 0, focusBack: document.activeElement};
  const arm = on => { clearTimeout(state.timer); state.timer = on ? setTimeout(closeChapter, HOLD_MS) : 0; };
  state.onKey = event => {
    if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); closeChapter(); }
  };
  el.addEventListener('click', event => {
    const button = event.target.closest('[data-chapter]');
    if (button?.dataset.chapter === 'auto') {
      const next = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(next));
      write(AUTO_KEY, next);
      arm(next);
      event.stopPropagation();
      return;
    }
    closeChapter();
  });
  document.addEventListener('keydown', state.onKey, true);
  host.append(el);
  open = state;
  el.querySelector('[data-chapter="skip"]').focus({preventScroll: true});
  arm(auto);
}
