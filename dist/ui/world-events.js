// 종루 소식 · 장면 팝업 「소식」 (프로젝트 문서 EXPLORE-NEWS-PLAN.md 4.2 · 4.8절).
// 이 파일은 그리기만 한다. 수락 · 착수 · 결말 · 설정은 모두 현장 행동(field-action)이다.
import {escapeHTML as h,icon} from './shared.js';
import {EVIDENCE_KINDS,EVIDENCE_LABEL,RUMORS_TO_FORESEE,worldEventBells,worldEventsView} from '../game/world-events.js';
import {townStanding} from '../game/town-standing.js';
import {renderMoney} from './money.js';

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

// 지금 이 도시의 여파. 참여 중 · 새 소식을 밀어내지 않도록 접어서 그 아래에 둔다(내가 함께한 결말이 있으면 펼친다).
function hereHTML(view) {
  if (!view.here.aftermath.length) return '';
  const mine = view.here.aftermath.some(row => row.involved);
  return '<details class="news-group is-here" aria-label="지금 이 도시"'+(mine ? ' open' : '')+'><summary class="news-hd">지금 '+h(view.here.placeName)+'<span>여파 '+h(view.here.aftermath.length)+'</span></summary>'+
    view.here.aftermath.map(row => '<p class="news-after"><b>「'+h(row.title)+'」</b>'+h(row.line)+'<small>'+(row.involved ? '내가 함께한 결말 · ' : '')+'거리에 '+h(row.daysLeft)+'일 더 남는다 · 둘러보기에 여파 기척</small></p>').join('')+'</details>';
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

export function newsPopupContents(state) {
  if (!state?.field || !state.clock) return '<p class="news-empty-line">아직 종루 소식이 닿지 않았다.</p>';
  const view = worldEventsView(state);
  const standing = townStanding(state);
  const status = '<p class="news-status"><span class="news-where">'+h(view.here.placeName)+'</span>'+
    (standing.count || standing.level ? '<span class="news-standing" title="'+h(standing.next ? '다음 「'+standing.next.label+'」까지 한 일 '+standing.next.left+(standing.next.newsLeft ? ' · 소식 결말 '+standing.next.newsLeft : '') : '')+'">'+standingMarks(standing.level)+h(standing.label)+'</span>' : '')+
    '<span class="news-when">'+h(view.dateLabel)+' · 참여 '+h(view.activeCount)+' / '+h(view.acceptedLimit)+'</span></p>';
  const parts = [status];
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
  parts.push(hereHTML(view));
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
      '<button type="button" class="scene-mail-banner-btn" data-scene-popup="news" data-scene-tab-open="news" aria-haspopup="dialog">소식 보기</button></div>');
  }
  if (bells.fresh) {
    const off = state.pendingReply ? ' disabled' : '';
    parts.push('<div class="scene-mail-banner news-bell" role="status"><span>'+icon('bell')+' 종루에서 종이 세 번 울린다 — 「'+h(bells.fresh.title)+'」</span>'+
      '<button type="button" class="scene-mail-banner-btn" data-scene-popup="news" data-scene-tab-open="news" aria-haspopup="dialog">소식 보기</button>'+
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
