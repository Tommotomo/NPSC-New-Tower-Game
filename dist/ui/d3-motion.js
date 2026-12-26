// 리뉴얼(D-3) 움직임: 체력·마나·경험치 증감 표시, 레벨 업 연출, 전직 · 각성 의식, 상단 숫자 구르기.
// 숫자 세기와 막대 이동은 play-motion이 맡고, 여기서는 그 위에 얹는 효과만 다룬다.
import {jobEmblemHTML} from './job-marks.js';

const root = document.documentElement;
const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const last = new Map();
let slot = null, frame = 0, levelUp = null, jobSeen = null, jobRite = null;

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
  ribbon.innerHTML = `<b>경지 상승</b><i>Lv.${levelUp.level}</i>`;
  ribbon.style.setProperty('--d3-lv-skip', (left - 2400) + 'ms');
  wrap.classList.add('is-levelup');
  wrap.style.setProperty('--d3-lv-skip', (left - 2400) + 'ms');
  wrap.append(ribbon);
  setTimeout(paintLevelUp, left + 30);
}

/* ---------- 전직 · 각성 의식 ----------
   새 직업을 배우거나(배운 직업 수가 늘거나) 지금 직업의 단계가 오르면, 레벨 업 리본이 뜨는 초상 자리에서
   직업 문장이 모서리에 인장처럼 찍히고 → 금박 테두리가 한 바퀴 돌고 → 리본이 들어온다(2.6초). 직업을 바꾸기만 한 것은 의식이 아니다.
   수첩을 펼친 동안에는 초상이 가려져 있으니 문양 칸만 한 번 눌러 주고, 의식은 수첩을 덮을 때까지 미룬다. */
export const JOB_RITE_MS = 2600;
const text = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));

/** 지난 값과 지금 값을 견줘 의식을 치를 일인지. 직업 전환(같은 수의 직업, 다른 직업)과 되감기(값이 줄어듦)는 아니다. */
export function jobRiteDue(before, now) {
  if (!before || !now || !now.id) return false;
  if (now.count > before.count) return true;
  return now.id === before.id && now.stage > before.stage;
}

export function jobRiteHTML({emblem, title = '', rite = '전직'}) {
  return `<i class="d3-jobrite-line is-t"></i><i class="d3-jobrite-line is-r"></i><i class="d3-jobrite-line is-b"></i><i class="d3-jobrite-line is-l"></i>`
    + `<span class="d3-jobrite-seal">${jobEmblemHTML(emblem, 34)}</span>`
    + `<span class="d3-jobrite-ribbon"><b>${text(rite)}</b>${title ? `<i>${text(title)}</i>` : ''}</span>`;
}

function readJob(el) {
  const d = el.dataset;
  return {id: d.d3Job || '', stage: Number(d.d3JobStage) || 0, count: Number(d.d3JobCount) || 0,
    emblem: d.d3JobEmblem || '', title: d.d3JobTitle || '', rite: d.d3JobRite || '전직'};
}

function paintJobRite() {
  if (!jobRite) return;
  const bookOpen = Boolean(document.querySelector('.play-desk.notebook-open'));
  const wrap = document.querySelector('.d3-hero-wrap'), face = wrap?.querySelector('.d3-hero-face');
  if (jobRite.until === null) {
    // 아직 시작 전: 초상이 보일 때(수첩이 덮였을 때) 시작한다.
    if (bookOpen || !face || document.hidden) return;
    jobRite.until = performance.now() + JOB_RITE_MS;
  }
  const left = jobRite.until - performance.now();
  if (left <= 0) { jobRite = null; wrap?.querySelector('.d3-jobrite')?.remove(); return; }
  if (!wrap || !face || wrap.querySelector('.d3-jobrite')) return;
  const box = document.createElement('span');
  box.className = 'd3-jobrite';
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = jobRiteHTML(jobRite);
  // 초상 칸의 자리와 크기를 그대로 덮는다(화면 폭마다 초상 크기가 다르다).
  const a = wrap.getBoundingClientRect(), b = face.getBoundingClientRect();
  box.style.left = (b.left - a.left) + 'px';
  box.style.top = (b.top - a.top) + 'px';
  box.style.width = b.width + 'px';
  box.style.height = b.height + 'px';
  box.style.setProperty('--d3-jr-skip', (left - JOB_RITE_MS) + 'ms');
  wrap.append(box);
  setTimeout(paintJobRite, left + 30);
}

function scanJob() {
  const el = document.querySelector('.d3-hero-job[data-d3-job]');
  if (!el) return;
  const now = readJob(el);
  const before = jobSeen;
  jobSeen = now;
  if (document.hidden || !now.emblem || !jobRiteDue(before, now)) return;
  jobRite = {emblem: now.emblem, title: now.title, rite: now.rite, until: null};
  // 수첩 Ⅱ의 문양 칸은 그 자리에서 한 번 눌러 준다.
  const mark = document.querySelector('.play-desk.notebook-open .cb-emblem');
  if (mark) { mark.classList.remove('is-rite'); void mark.offsetWidth; mark.classList.add('is-rite'); setTimeout(() => mark.classList.remove('is-rite'), 900); }
}

function scan() {
  frame = 0;
  if (root.dataset.visualTheme !== 'd3') return;
  const id = document.querySelector('.d3-left')?.dataset.slot ?? slot;
  if (id !== slot) { last.clear(); slot = id; levelUp = null; jobSeen = null; jobRite = null; }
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
  scanJob();
  paintJobRite();
}

const inTooltip = node => {
  const el = node?.nodeType === 1 ? node : node?.parentElement;
  return Boolean(el && (el.id === 'npsc-custom-tooltip' || el.closest?.('.npsc-tooltip')));
};
new MutationObserver(records => {
  const relevant = records.some(r => {
    if (inTooltip(r.target)) return false;
    const nodes = [...r.addedNodes, ...r.removedNodes];
    return !nodes.length || nodes.some(n => !inTooltip(n));
  });
  if (relevant && !frame) frame = requestAnimationFrame(scan);
}).observe(document.body, {subtree: true, childList: true});
scan();
