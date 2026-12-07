// 종루 소식 · 장면 팝업 「소식」 (프로젝트 문서 EXPLORE-NEWS-PLAN.md 4.2 · 4.8절).
// 이 파일은 그리기만 한다. 수락 · 착수 · 결말 · 설정은 모두 현장 행동(field-action)이다.
import {escapeHTML as h,icon} from './shared.js';
import {EVIDENCE_KINDS,EVIDENCE_LABEL,RUMORS_TO_FORESEE,worldEventBells,worldEventsView} from '../game/world-events.js';
import {townStanding} from '../game/town-standing.js';
import {discoveredSchedules,scheduleActions} from '../game/event-schedules.js';
import {mailAppointmentSchedules} from '../game/mail.js';
import {worldTime} from '../game/world-clock.js';
import {renderMoney} from './money.js';
import {scheduleOpenCount,schedulePopupContents} from './event-schedules.js';
import {npcGrowthPopupSection} from './scene-activities.js';

const KIND_ICON = {measure:'hand', testimony:'chat', record:'book'};
const disabledAttr = on => on ? ' disabled' : '';

function command(type, id, revision, inner, {className = 'news-btn', role = '', disabled = false, label = '', pressed = null} = {}) {
  return '<button type="button" class="'+h(className)+'" data-act="field-action" data-command="'+h(type)+'" data-id="'+h(id)+'" data-revision="'+h(revision)+'"'+
    (role ? ' data-role="'+h(role)+'"' : '')+(label ? ' aria-label="'+h(label)+'"' : '')+(pressed === null ? '' : ' aria-pressed="'+pressed+'"')+
    ' data-popover-stay'+disabledAttr(disabled)+'>'+inner+'</button>';
}

export function standingMarks(level) {
  return '<span class="news-standing-dia" aria-hidden="true">'+[1,2,3].map(i => '<i'+(i <= level ? ' class="f"' : '')+'></i>').join('')+'</span>';
}

function ticks(card) {
  if (card.ticks.paused) return '<span class="news-ticks is-paused">'+icon('pause')+h(card.ticks.label)+'</span>';
  if (!card.ticks.total) return '';
  return '<span class="news-ticks'+(card.climax.open && card.climax.clocked ? ' is-now' : '')+'" title="'+h(card.ticks.label)+'"><span aria-hidden="true">'+
    Array.from({length:card.ticks.total}, (_, i) => '<i'+(i < card.ticks.filled ? ' class="f"' : '')+'></i>').join('')+'</span><small>'+h(card.ticks.label)+'</small></span>';
}

function tags(card) {
  return '<span class="news-tag" data-category="'+h(card.category)+'">'+h(card.categoryLabel)+'</span>'+
    '<span class="news-tag is-temper" data-temper="'+h(card.temper.id)+'" title="'+h(card.temper.note)+'">'+h(card.temper.label)+'</span>'+
    (card.isHomeCity ? '<span class="news-tag is-home">내 주거 도시</span>' : '')+
    (card.seasonal ? '<span class="news-tag is-season">절기 · '+h(card.season)+'</span>' : '')+
    (card.far ? '<span class="news-tag is-far">먼 소식</span>' : '')+
    (card.here ? '<span class="news-tag is-here">이곳</span>' : '');
}

function evidenceBars(card) {
  return '<div class="news-evidence" role="group" aria-label="모은 근거">'+EVIDENCE_KINDS.map(kind => {
    const value = card.evidence[kind];
    const mine = card.role?.kind === kind;
    return '<span class="news-ev'+(mine ? ' is-mine' : '')+'"'+(mine ? ' title="내 역할이 잘 모으는 근거"' : '')+'>'+icon(KIND_ICON[kind])+'<b>'+h(EVIDENCE_LABEL[kind])+'</b>'+
      '<span class="news-ev-bar" aria-hidden="true">'+[0,1,2].map(i => '<i'+(i < value ? ' class="f"' : '')+'></i>').join('')+'</span><small>'+h(value)+'</small></span>';
  }).join('')+'</div>';
}

function routesHTML(card) {
  const rows = card.routes.map(route =>
    '<li class="news-route'+(route.done ? ' is-done' : '')+(route.roleFit ? ' is-fit' : '')+'"><span class="news-route-kind">'+h(route.kindLabel)+'</span>'+
    '<span class="news-route-text"><span>'+h(route.see)+'</span><small>'+h(route.wayLabel)+(route.item ? ' · '+h(route.itemName)+' (가방 '+h(route.have)+')' : '')+
    (route.roleFit && !route.done ? ' · 역할이 맞음' : '')+'</small></span><span class="news-route-note">'+(route.done ? icon('check') : '')+h(route.note)+'</span></li>').join('');
  return '<div class="news-block"><b class="news-k">찾을 곳</b><ul class="news-routes">'+rows+'</ul>'+
    (card.here ? '<p class="news-hint">'+icon('compass')+'둘러보기에서 한 바퀴 돌면 근거가 눈에 띈다.</p>'
      : '<p class="news-hint">'+icon('pin')+h(card.placeName)+'에 가서 둘러봐야 근거를 모을 수 있다.</p>')+'</div>';
}

function endingsHTML(card, view) {
  const busy = view.busy;
  const blocked = card.settle?.blocked || '';
  const buttons = card.endings.map(ending => {
    const off = busy || Boolean(blocked) || !ending.unlocked;
    const sub = ending.free ? '근거 없이도 고를 수 있다' : ending.unlocked ? (ending.needsText ? '근거 · '+ending.needsText : '') : '모자람 · '+ending.missingText;
    return command('wev-step', card.id, view.revision,
      '<strong>'+(ending.hidden ? icon('star') : '')+h(ending.label)+'</strong><small>'+h(sub)+'</small>', {
        className:'news-ending'+(ending.unlocked ? '' : ' is-locked')+(ending.hidden ? ' is-hidden' : ''), role:ending.id, disabled:off,
        label:card.title+' 결말 · '+ending.label+(ending.unlocked ? '' : ' (잠김)'),
      });
  }).join('');
  return '<div class="news-block"><b class="news-k">결말 · '+h(card.settle.minutes)+'분</b><div class="news-endings">'+buttons+'</div>'+
    (blocked ? '<p class="news-hint is-wait">'+h(blocked)+'</p>' : '')+
    (card.chosenBefore ? '<p class="news-hint">예전에 고른 길 「'+h(card.chosenBefore)+'」은 근거 없이도 열려 있다.</p>' : '')+'</div>';
}

function acceptedCard(card, view, open) {
  const role = card.role;
  const head = '<summary><span class="news-line">'+tags(card)+ticks(card)+'</span><span class="news-title">'+h(card.title)+'</span>'+
    '<span class="news-sub">'+h(card.placeName)+' · '+h(role.label)+(card.status === 'lapsed' ? ' · 절정을 놓쳤다' : '')+'</span></summary>';
  const parts = [];
  if (card.status === 'lapsed') {
    parts.push('<p class="news-hint is-wait">절정이 지나 사건은 등반자 없이 결말을 맞았다. 해 둔 몫으로 늦은 결말을 받을 수 있다(결말 XP 절반).</p>');
    parts.push('<div class="news-actions">'+(card.late ? command('wev-late', card.id, view.revision, '늦은 결말 받기', {className:'news-btn is-primary', disabled:view.busy}) : '')+
      command('wev-abandon', card.id, view.revision, '손 떼기', {className:'news-btn is-quiet', disabled:view.busy})+'</div>');
    return '<details class="news-card is-active is-lapsed" name="news-card" data-news-card="'+h(card.id)+'"'+(open ? ' open' : '')+'>'+head+'<div class="news-body">'+parts.join('')+'</div></details>';
  }
  parts.push('<p class="news-role"><b>내 역할</b>'+h(role.label)+' — '+h(role.summary)+'<small>'+h(role.kindLabel)+'을 잘 모은다</small></p>');
  parts.push('<p class="news-climax'+(card.climax.open && card.climax.clocked ? ' is-now' : '')+'">'+icon('bell')+'<b>절정</b><span>'+h(card.climax.text)+'</span></p>');
  if (card.nominated && card.nominated.role === role.id) parts.push('<p class="news-hint is-nominated">'+icon('star')+h(card.nominated.person)+'의 지명 부탁 · 결말을 내면 +25 XP</p>');
  if (card.start) {
    parts.push('<div class="news-block"><b class="news-k">착수</b><p class="news-goal">'+h(card.start.goal)+'</p>'+
      '<div class="news-actions">'+command('wev-step', card.id, view.revision, '착수 · '+h(card.start.minutes)+'분', {className:'news-btn is-primary', disabled:view.busy || Boolean(card.start.blocked)})+'</div>'+
      (card.start.blocked ? '<p class="news-hint is-wait">'+h(card.start.blocked)+'</p>' : '')+'</div>');
  } else {
    parts.push(evidenceBars(card));
    parts.push(routesHTML(card));
    parts.push(endingsHTML(card, view));
  }
  parts.push('<div class="news-foot"><span>'+(card.reward.coins ? renderMoney(card.reward.coins)+' · ' : '')+'근거마다 '+h(card.reward.evidenceXp)+' XP · 결말 100 XP</span>'+
    command('wev-abandon', card.id, view.revision, '손 떼기', {className:'news-btn is-quiet', disabled:view.busy})+'</div>');
  return '<details class="news-card is-active" name="news-card" data-news-card="'+h(card.id)+'"'+(open ? ' open' : '')+'>'+head+'<div class="news-body">'+parts.join('')+'</div></details>';
}

function openCard(card, view, open, {foreseen = false} = {}) {
  const off = view.busy || !view.canAccept;
  const roles = card.roles.map(role => command('wev-accept', card.id, view.revision,
    '<strong>'+h(role.label)+(role.nominated ? ' '+icon('star') : '')+'</strong><small>'+h(role.summary)+' · '+h(role.kindLabel)+'을 잘 모은다</small>', {
      className:'news-role-btn'+(role.nominated ? ' is-nominated' : ''), role:role.id, disabled:off, label:card.title+' · '+role.label+' 역할로 수락'}))
    .join('');
  const head = '<summary><span class="news-line">'+tags(card)+ticks(card)+'</span><span class="news-title">'+h(card.title)+'</span>'+
    '<span class="news-sub">'+h(card.placeName)+' · '+h(card.startLabel)+'–'+h(card.endLabel)+(foreseen ? ' · 내일 종이 울린다' : ' · 남은 '+h(card.daysLeft)+'일')+'</span></summary>';
  const parts = [];
  if (foreseen) parts.push('<p class="news-hint is-nominated">'+icon('star')+'소문 조각 '+RUMORS_TO_FORESEE+'개를 모아 먼저 알아챘다. 지금 나서면 증언 하나를 들고 시작한다.</p>');
  else if (card.rumors) parts.push('<p class="news-hint">소문 조각 '+h(card.rumors)+' / '+RUMORS_TO_FORESEE+' · 다 모으고 수락하면 증언 하나를 들고 시작한다.</p>');
  if (card.follows) parts.push('<p class="news-follows"><b>앞선 일</b>'+h(card.follows.dateLabel)+' 「'+h(card.follows.title)+'」 · '+h(card.follows.line)+'</p>');
  parts.push('<p class="news-notice">'+h(card.notice)+'</p>');
  parts.push('<p class="news-omen"><b>징후</b>'+h(card.omen)+'</p>');
  parts.push('<p class="news-climax">'+icon('bell')+'<b>절정</b><span>'+h(card.climax.clocked ? card.climax.text : '정해진 때가 없다 · '+card.climax.where)+'</span></p>');
  if (card.nominated) parts.push('<p class="news-hint is-nominated">'+icon('star')+h(card.nominated.person)+'이(가) 「'+h(card.nominated.roleLabel)+'」을 직접 맡겼다. 동네 사람에게 오는 지명 부탁이다.</p>');
  parts.push('<div class="news-roles" role="group" aria-label="'+h(card.title)+' 참여 역할"><b class="news-k">역할을 골라 수락</b>'+roles+'</div>');
  if (!view.canAccept) parts.push('<p class="news-hint is-wait">사건은 동시에 '+h(view.acceptedLimit)+'건까지 참여할 수 있다.</p>');
  if (!foreseen) {
    parts.push('<div class="news-foot"><span>'+(card.reward.coins ? renderMoney(card.reward.coins)+' · ' : '')+'근거마다 25 XP · 결말 100 XP</span><span class="news-foot-actions">'+
      command('wev-watch', card.id, view.revision, card.watching ? '관심 거두기' : '관심 두기', {className:'news-btn is-quiet', pressed:card.watching, disabled:view.busy})+
      command('wev-hide', card.id, view.revision, '숨기기', {className:'news-btn is-quiet', disabled:view.busy})+'</span></div>');
  }
  return '<details class="news-card" name="news-card" data-news-card="'+h(card.id)+'"'+(open ? ' open' : '')+'>'+head+'<div class="news-body">'+parts.join('')+'</div></details>';
}

// ── 「오늘」 띠 (시안 NS-B): 지금부터 열두 시간 안의 소식 절정 · 일정 · 편지 약속을 한 줄 시간표에 ──
const TODAY_SPAN = 720;
const COUNT_WORD = {2:'둘이', 3:'셋이', 4:'넷이', 5:'다섯이'};
const MAIL_ICON = '<span class="icon scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="6" width="16" height="12"/><path d="M4 7l8 6 8-6"/></svg></span>';

export function todayItems(state, view) {
  const t = worldTime(state);
  const now = t.hour * 60 + t.minute;
  const from0 = Math.floor(t.hour / 3) * 180 - now;
  const items = [];
  for (const card of view.accepted) {
    if (card.climax?.clocked && !card.climax.missed && Number.isFinite(card.climax.startIn)) {
      items.push({kind:'news', label:card.title, from:card.climax.startIn, to:card.climax.startIn + card.climax.length, ref:card});
    }
  }
  for (const row of discoveredSchedules(state)) {
    if (row.complete) continue;
    const length = row.end - row.start;
    const from = row.open ? row.start - now : row.nextMinutes;
    if (from === null || from === undefined) continue;
    items.push({kind:'schedule', label:row.name, from, to:from + length, ref:row});
  }
  for (const row of mailAppointmentSchedules(state)) {
    if (!Number.isFinite(row.dayOffset)) continue;
    const from = row.dayOffset * 1440 + row.startHour * 60 - now;
    items.push({kind:'mail', label:row.with, from, to:row.dayOffset * 1440 + row.endHour * 60 - now, ref:row});
  }
  const shown = items.filter(item => item.to > from0 && item.from < from0 + TODAY_SPAN).sort((a, b) => a.from - b.from).slice(0, 5);
  let clash = null;
  for (const item of shown) {
    const together = shown.filter(other => other.from <= item.from && item.from < Math.max(other.to, other.from + 1)).length;
    if (together >= 2 && (!clash || together > clash.count)) clash = {count:together, at:item.from, until:Math.min(...shown.filter(o => o.from <= item.from && item.from < o.to).map(o => o.to))};
  }
  return {now, from0, items:shown, clash, hours:[0, 3, 6, 9, 12].map(step => (Math.floor(t.hour / 3) * 3 + step) % 24)};
}

function todayHTML(state, view) {
  const today = todayItems(state, view);
  const pct = minutes => Math.max(0, Math.min(100, (minutes - today.from0) / TODAY_SPAN * 100));
  const clockAt = minutes => String(Math.floor((((today.now + minutes) % 1440) + 1440) % 1440 / 60)).padStart(2, '0');
  const warn = today.clash ? '<span class="news-today-warn">'+icon('alert-circle')+h(clockAt(today.clash.at))+'시에 '+h(COUNT_WORD[today.clash.count] || today.clash.count+'개가')+' 겹친다</span>' : '';
  const head = '<h3 class="news-hd">오늘'+warn+'</h3>';
  if (!today.items.length) return '<section class="news-today is-empty" aria-label="오늘">'+head+'<p class="news-empty-line">앞으로 열두 시간 동안 잡힌 때가 없다.</p></section>';
  const ico = {news:icon('bell'), schedule:icon('calendar'), mail:MAIL_ICON};
  const kindLabel = {news:'소식 절정', schedule:'일정', mail:'편지 약속'};
  const rows = today.items.map((item, index) => {
    const left = pct(item.from), right = pct(item.to);
    const when = clockAt(item.from)+'시';
    // 이름표는 칸 안에 넣되, 칸이 좁으면 옆에 둔다. 오른쪽 끝 가까이면 왼쪽으로 붙여 팝업 밖으로 나가지 않게 한다.
    const width = Math.max(2, right - left);
    const label = (side, at) => '<span class="news-tl-lb is-'+item.kind+(side === 'left' ? ' is-left' : '')+'" style="'+(side === 'left' ? 'right:'+(100 - at).toFixed(2) : 'left:'+at.toFixed(2))+'%">'+h(item.label)+'</span>';
    const block = item.kind === 'news'
      ? '<span class="news-tl-pt" style="left:'+left.toFixed(2)+'%"></span>'+label(left > 55 ? 'left' : 'right', left)
      : width >= 26
        ? '<span class="news-tl-blk is-'+item.kind+'" style="left:'+left.toFixed(2)+'%;width:'+width.toFixed(2)+'%">'+h(item.label)+'</span>'
        : '<span class="news-tl-blk is-'+item.kind+' is-bare" style="left:'+left.toFixed(2)+'%;width:'+width.toFixed(2)+'%"></span>'+(left > 55 ? label('left', left) : label('right', left + width));
    const center = item.kind === 'news' ? left : (left + right) / 2;
    return '<button type="button" class="news-tl-row" data-today-item="'+index+'" aria-expanded="false" aria-controls="news-today-card-'+index+'" style="--c:'+(center / 100).toFixed(4)+'" aria-label="'+h(kindLabel[item.kind]+' · '+item.label+' · '+when+' · 자세히')+'">'+
      '<span class="news-tl-ic is-'+item.kind+'">'+ico[item.kind]+'</span><span class="news-tl-track">'+block+'</span></button>'+todayCardHTML(state, item, index, {kindLabel, ico, center});
  }).join('');
  const clashBand = today.clash ? '<span class="news-tl-clash" style="left:'+pct(today.clash.at).toFixed(2)+'%;width:'+Math.max(1, pct(today.clash.until) - pct(today.clash.at)).toFixed(2)+'%"></span>' : '';
  return '<section class="news-today" aria-label="오늘, 지금부터 열두 시간">'+head+
    '<div class="news-tl"><div class="news-tl-ax" aria-hidden="true">'+today.hours.map(hour => '<span>'+h(hour)+'</span>').join('')+'</div>'+
    '<div class="news-tl-field"><div class="news-tl-under" aria-hidden="true">'+clashBand+'<span class="news-tl-now" style="left:'+pct(0).toFixed(2)+'%"></span></div>'+rows+'</div></div></section>';
}

// 「오늘」 띠의 쪽지 카드 (시안 TD-B): 칸을 누르면 그 아래에 뜬다. 시간 · 장소 · 이동 시간과 지금 할 수 있는 일.
function untilLabel(item) {
  if (item.from <= 0 && item.to > 0) return '지금';
  if (item.to <= 0) return '지났다';
  return item.from < 60 ? item.from+'분 뒤' : Math.round(item.from / 60)+'시간 뒤';
}
function clockText(minutes) {
  const m = ((minutes % 1440) + 1440) % 1440;
  return String(Math.floor(m / 60)).padStart(2, '0')+':'+String(m % 60).padStart(2, '0');
}
function todayCardHTML(state, item, index, {kindLabel, ico, center}) {
  const busy = Boolean(state.pendingReply);
  const ref = item.ref || {};
  const now = todayNow(state);
  const span = clockText(now + item.from)+(item.kind === 'news' ? '' : '–'+clockText(now + item.to));
  const {place, placeName} = ref;
  const here = place === state.place;
  const meta = [
    '<span>'+icon('calendar')+h(span)+'</span>',
    placeName ? '<span>'+icon('pin')+h(item.kind === 'news' && ref.climax?.where ? placeName+' · '+ref.climax.where : placeName)+'</span>' : '',
    item.kind === 'schedule' ? '<span>'+icon('chevron-right')+h(ref.travelMinutes === 0 ? '지금 여기' : ref.travelMinutes === null ? '가 본 길 없음' : '이동 '+ref.travelMinutes+'분')+'</span>' : (here ? '<span>'+icon('chevron-right')+'지금 여기</span>' : ''),
  ].join('');
  const mapBtn = place && !here ? '<button type="button" class="news-card-btn" data-act="map-focus-here" data-id="'+h(place)+'">'+icon('pin')+'지도에서 길 보기</button>' : '';
  let main = '';
  if (item.kind === 'schedule' && here) {
    const choices = busy ? [] : scheduleActions(state).filter(option => option.scheduleEvent?.id === ref.id && option.scheduleEvent.branch !== 'wait');
    if (choices.length) main = choices.map(option => '<button type="button" class="news-card-btn is-primary" data-act="discover-city" data-id="'+h(option.id)+'" data-turn="'+h(state.turn)+'">'+h(option.aliases?.[0] || option.label)+'</button>').join('');
    else if (ref.canWait && !ref.received) main = '<button type="button" class="news-card-btn is-primary" data-act="discover-city" data-id="'+h(ref.waitId)+'" data-turn="'+h(state.turn)+'"'+(busy ? ' disabled' : '')+'>시작까지 기다리기 · '+h(ref.nextMinutes)+'분</button>';
  } else if (item.kind === 'news') {
    main = '<button type="button" class="news-card-btn'+(mapBtn ? '' : ' is-primary')+'" data-today-goto="'+h(ref.id)+'">'+icon('bell')+'소식 카드 보기</button>';
  }
  const actions = mapBtn || main ? '<div class="news-card-acts">'+mapBtn+main+'</div>' : '';
  const status = item.kind === 'schedule' && ref.received ? '이번 회차 받음' : untilLabel(item);
  return '<div class="news-tl-card is-'+item.kind+'" id="news-today-card-'+index+'" data-today-card="'+index+'" role="group" aria-label="'+h(item.label)+'" style="--c:'+(center / 100).toFixed(4)+'" hidden>'+
    '<span class="news-tl-caret" aria-hidden="true"></span>'+
    '<div class="news-card-head"><span class="news-card-ic is-'+item.kind+'">'+ico[item.kind]+'</span><span class="news-card-name"><b>'+h(item.kind === 'mail' ? item.label+' · 편지 약속' : item.label)+'</b><small>'+h(kindLabel[item.kind])+'</small></span><span class="news-card-when">'+h(status)+'</span></div>'+
    '<div class="news-card-meta">'+meta+'</div>'+actions+'</div>';
}
function todayNow(state) {
  const t = worldTime(state);
  return t.hour * 60 + t.minute;
}

// 접힌 줄: 일정 목록과 동료 일정. 지금 참여할 수 있는 일정이 있으면 접힌 줄에 「지금 참여」를 단다.
function scheduleFoldHTML(state, action) {
  const source = state.pendingReply ? {...state, pendingReply:undefined} : state;
  const count = discoveredSchedules(source).filter(row => !row.complete).length + mailAppointmentSchedules(source).length;
  const open = scheduleOpenCount(state);
  return '<details class="news-more news-fold" data-news-fold="schedule"><summary>'+icon('calendar')+'<span>일정</span><span class="news-fold-n">'+h(count)+'</span>'+
    (open ? '<span class="news-fold-now">지금 참여 '+h(open)+'</span>' : '')+'</summary><div class="news-fold-body">'+schedulePopupContents(state, action)+npcGrowthPopupSection(state, action)+'</div></details>';
}

// 여파는 둘러보기에서 기척으로 본다. 여기서는 수와 길만 알린다.
function aftermathRowHTML(view) {
  if (!view.here.aftermath.length) return '';
  return '<button type="button" class="news-more news-fold-row" data-scene-popup="explore" aria-haspopup="dialog" title="둘러보기 열기">'+icon('repeat')+'<span>여파</span><span class="news-fold-n">'+h(view.here.aftermath.length)+'</span>'+
    '<span class="news-fold-go">'+icon('compass')+'둘러보기에서 보인다</span></button>';
}

function chronicleHTML(view) {
  if (!view.chronicle.length) return '<p class="news-empty-line">아직 결말이 난 사건이 없다.</p>';
  const rows = [...view.chronicle].sort((a, b) => Number(b.watched || b.completed) - Number(a.watched || a.completed)).slice(0, 40);
  return '<ol class="news-chronicle">'+rows.map(row => '<li'+(row.completed ? ' data-completed="true"' : '')+'><span class="news-date">'+h(row.dateLabel)+'</span><div><strong>'+h(row.title)+'</strong>'+
    '<small>'+h(row.categoryLabel)+' · '+h(row.placeName)+(row.watched ? ' · 관심 둔 소식' : '')+'</small><p>'+h(row.line)+'</p>'+(row.involvement ? '<p class="news-involve">'+h(row.involvement)+'</p>' : '')+'</div></li>').join('')+'</ol>';
}

function settingsHTML(view) {
  const toggle = (key, on, label, note) => '<div class="news-setting"><div><strong>'+h(label)+'</strong><small>'+h(note)+'</small></div>'+
    command('wev-setting', key+':'+(on ? '0' : '1'), view.revision, on ? '켜짐' : '꺼짐', {className:'news-switch', pressed:on, disabled:view.busy, label:label+(on ? ' 끄기' : ' 켜기')})+'</div>';
  const chips = (rows, aria) => '<div class="news-chips" role="group" aria-label="'+h(aria)+'">'+rows.join('')+'</div>';
  return '<div class="news-settings">'+
    '<div class="news-setting is-stack"><div><strong>새 소식 빈도</strong><small>게임 날짜 기준. 끄면 새 사건이 생기지 않고 참여 중인 사건은 남는다.</small></div>'+
    chips(view.cadences.map(row => command('wev-setting', 'cadence:'+row.value, view.revision, h(row.label), {className:'news-chip', pressed:row.active, disabled:view.busy || row.active, label:'새 소식 '+row.label})), '새 소식 빈도')+'</div>'+
    '<div class="news-setting is-stack"><div><strong>받을 분류</strong><small>끈 분류는 다음 소식부터 빠진다.</small></div>'+
    chips(view.categories.map(row => command('wev-setting', 'category:'+row.id+':'+(row.enabled ? '0' : '1'), view.revision, h(row.label), {className:'news-chip', pressed:row.enabled, disabled:view.busy})), '받을 소식 분류')+'</div>'+
    toggle('paused', view.settings.paused, '시계 멈춤', '켜면 모든 사건이 느긋하게 돈다. 절정 시각이 없고, 수락한 사건은 손을 뗄 때까지 결말을 기다린다.')+
    toggle('rumors', view.settings.rumors, '배경 소문', '켜면 지금 있는 곳의 수락하지 않은 사건이 주변 사람의 잡담 한 줄로만 장면에 들린다.')+'</div>';
}

export function newsPopupContents(state, action = 'discover-city') {
  if (!state?.field || !state.clock) return '<p class="news-empty-line">아직 종루 소식이 닿지 않았다.</p>';
  const view = worldEventsView(state);
  const standing = townStanding(state);
  const status = '<p class="news-status"><span class="news-where">'+h(view.here.placeName)+'</span>'+
    (standing.count || standing.level ? '<span class="news-standing" title="'+h(standing.next ? '다음 「'+standing.next.label+'」까지 한 일 '+standing.next.left+(standing.next.newsLeft ? ' · 소식 결말 '+standing.next.newsLeft : '') : '')+'">'+standingMarks(standing.level)+h(standing.label)+'</span>' : '')+
    '<span class="news-when">'+h(view.dateLabel)+' · 참여 '+h(view.activeCount)+' / '+h(view.acceptedLimit)+'</span></p>';
  const parts = [status, todayHTML(state, view)];
  if (view.accepted.length) {
    const first = view.accepted.find(card => card.here) || view.accepted[0];
    parts.push('<section class="news-group" aria-label="참여 중"><h3 class="news-hd">참여 중<span>'+h(view.activeCount)+' / '+h(view.acceptedLimit)+'</span></h3>'+
      view.accepted.map(card => acceptedCard(card, view, card === first)).join('')+'</section>');
  }
  if (view.foreseen.length) {
    parts.push('<section class="news-group" aria-label="먼저 알아챈 소식"><h3 class="news-hd">먼저 알아챈 소식</h3>'+
      view.foreseen.map(card => openCard(card, view, false, {foreseen:true})).join('')+'</section>');
  }
  if (view.open.length) {
    parts.push('<section class="news-group" aria-label="새 소식"><h3 class="news-hd">새 소식<span>'+h(view.open.length)+'건</span></h3>'+
      view.open.map((card, index) => openCard(card, view, !view.accepted.length && index === 0)).join('')+'</section>');
  } else {
    parts.push('<p class="news-empty-line">'+(view.enabled ? '지금 종루에 걸린 새 소식은 없다. 며칠 지나면 다음 종이 울린다.' : '새 소식 받기가 꺼져 있다. 아래 소식 설정에서 다시 켤 수 있다.')+'</p>');
  }
  parts.push(scheduleFoldHTML(state, action));
  parts.push(aftermathRowHTML(view));
  parts.push('<details class="news-more"><summary>연대기 · 지난 소식 '+h(view.chronicle.length)+'건</summary>'+chronicleHTML(view)+'</details>');
  if (view.hidden.length) {
    parts.push('<details class="news-more"><summary>숨긴 소식 '+h(view.hidden.length)+'건</summary><ul class="news-hidden">'+view.hidden.map(card =>
      '<li><span>'+h(card.title)+' <small>'+h(card.placeName)+' · 남은 '+h(card.daysLeft)+'일</small></span>'+
      command('wev-unhide', card.id, view.revision, '다시 보기', {className:'news-btn is-quiet', disabled:view.busy})+'</li>').join('')+'</ul></details>');
  }
  parts.push('<details class="news-more"><summary>소식 설정</summary>'+settingsHTML(view)+'</details>');
  return '<div class="news" data-news>'+parts.filter(Boolean).join('')+'</div>';
}

// 장면 위 종소리 한 줄. 새 소식은 「알겠다」로 접고, 절정은 결말을 고를 때까지 남는다.
export function newsBellBanner(state) {
  const bells = worldEventBells(state);
  const parts = [];
  for (const card of bells.climax) {
    parts.push('<div class="scene-mail-banner news-bell is-climax" role="status"><span>'+icon('bell')+' 종루에서 종이 길게 울린다 — 「'+h(card.title)+'」 절정, '+h(card.climax.relative)+'. 결말을 고를 때다.</span>'+
      '<button type="button" class="scene-mail-banner-btn" data-scene-popup="news" aria-haspopup="dialog">소식 보기</button></div>');
  }
  if (bells.fresh) {
    const off = state.pendingReply ? ' disabled' : '';
    parts.push('<div class="scene-mail-banner news-bell" role="status"><span>'+icon('bell')+' 종루에서 종이 세 번 울린다 — 「'+h(bells.fresh.title)+'」</span>'+
      '<button type="button" class="scene-mail-banner-btn" data-scene-popup="news" aria-haspopup="dialog">소식 보기</button>'+
      '<button type="button" class="scene-mail-banner-btn" data-act="field-action" data-command="wev-heard" data-id="'+h(bells.fresh.id)+'" data-revision="'+h(bells.revision)+'"'+off+'>알겠다</button></div>');
  }
  return parts.join('');
}

// 소식 단추에 다는 점: 아직 듣지 않은 새 소식 수, 또는 지금 열린 절정.
export function newsTriggerBadge(state) {
  if (!state?.field?.worldEvents || !state.clock) return null;
  const bells = worldEventBells(state);
  if (bells.climax.length) return {text:'!', now:true};
  const view = worldEventsView(state);
  return view.unheard ? {text:String(view.unheard), now:false} : null;
}

// 수첩 · 다른 화면이 쓰는 짧은 요약.
export function worldEventsTitle(state) {
  const view = worldEventsView(state);
  return {title:'종루 소식', sub:'등반 '+view.day+'일차 · '+view.dateLabel+' · 참여 '+view.activeCount+' / '+view.acceptedLimit+' · 새 소식 '+view.open.length+'건'};
}
