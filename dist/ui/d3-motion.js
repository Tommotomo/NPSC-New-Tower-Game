// 리뉴얼(D-3) 움직임: 체력·마나·경험치 증감 표시, 레벨 업 연출, 상단 숫자 구르기.
// 숫자 세기와 막대 이동은 play-motion이 맡고, 여기서는 그 위에 얹는 효과만 다룬다.
const root = document.documentElement;
const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const last = new Map();
let slot = null, frame = 0, levelUp = null;

const still = () => reduce?.matches || document.hidden;
const pad = value => String(value).padStart(2, '0');

function showDelta(el, diff) {
  const row = el.closest('.d3-meter-row, .d3-mate-hp');
  const meter = el.closest('.d3-meter, .d3-mate');
  if (!row) return;
  const note = document.createElement('span');
  note.className = 'd3-delta ' + (diff > 0 ? 'is-up' : 'is-down');
  note.setAttribute('aria-hidden', 'true');
  note.textContent = (diff > 0 ? '+' : '−') + Math.abs(diff);
  row.append(note);
  note.animate([{opacity: 0, transform: 'translateY(4px)'}, {opacity: 1, transform: 'translateY(-6px)', offset: .25}, {opacity: 0, transform: 'translateY(-18px)'}],
    {duration: 1100, easing: 'ease-out'}).finished.catch(() => {}).finally(() => note.remove());
  if (meter) {
    const cls = diff > 0 ? 'is-gain' : 'is-loss';
    meter.classList.remove('is-gain', 'is-loss');
    void meter.offsetWidth;
    meter.classList.add(cls);
    setTimeout(() => meter.classList.remove(cls), 900);
  }
}

function roll(el, from, to) {
  el.querySelector('.d3-roll')?.remove();
  const up = to > from;
  const strip = document.createElement('span');
  strip.className = 'd3-roll';
  strip.setAttribute('aria-hidden', 'true');
  strip.innerHTML = `<span>${pad(up ? from : to)}</span><span>${pad(up ? to : from)}</span>`;
  el.classList.add('is-rolling');
  el.append(strip);
  strip.animate(up ? [{transform: 'translateY(0)'}, {transform: 'translateY(-50%)'}] : [{transform: 'translateY(-50%)'}, {transform: 'translateY(0)'}],
    {duration: 560, easing: 'cubic-bezier(.2,.8,.2,1)'}).finished.catch(() => {}).finally(() => { strip.remove(); el.classList.remove('is-rolling'); });
}

// 레벨 업은 2.4초 동안 이어진다. 그 사이 왼쪽 칸이 다시 그려져도 남은 시간만큼 이어서 보여 준다.
function paintLevelUp() {
  if (!levelUp) return;
  const left = levelUp.until - performance.now();
  const wrap = document.querySelector('.d3-hero-wrap');
  if (left <= 0) { levelUp = null; wrap?.classList.remove('is-levelup'); wrap?.querySelector('.d3-levelup')?.remove(); return; }
  if (!wrap || wrap.querySelector('.d3-levelup')) return;
  const ribbon = document.createElement('span');
  ribbon.className = 'd3-levelup';
  ribbon.setAttribute('aria-hidden', 'true');
  ribbon.innerHTML = `<b>LEVEL UP</b><i>${levelUp.level}</i>`;
  ribbon.style.setProperty('--d3-lv-skip', (left - 2400) + 'ms');
  wrap.classList.add('is-levelup');
  wrap.style.setProperty('--d3-lv-skip', (left - 2400) + 'ms');
  wrap.append(ribbon);
  setTimeout(paintLevelUp, left + 30);
}

function scan() {
  frame = 0;
  if (root.dataset.visualTheme !== 'd3') return;
  const id = document.querySelector('.d3-left')?.dataset.slot ?? slot;
  if (id !== slot) { last.clear(); slot = id; levelUp = null; }
  for (const el of document.querySelectorAll('[data-d3-track]')) {
    const key = el.dataset.d3Track, value = Number(el.dataset.d3Value);
    if (!Number.isFinite(value)) continue;
    const before = last.get(key);
    last.set(key, value);
    if (before === undefined || before === value || still()) continue;
    if (el.dataset.d3Kind === 'roll') roll(el, before, value);
    else if (el.dataset.d3Kind === 'level') { if (value > before) levelUp = {level: value, until: performance.now() + 2400}; }
    else showDelta(el, value - before);
  }
  paintLevelUp();
}

new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(scan); })
  .observe(document.body, {subtree: true, childList: true});
scan();
