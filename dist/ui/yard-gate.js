// 뒤뜰 7번째 갈피 「평상」 화면 (12월 10일 시안 · 디자인 캔버스 「평상 탭 레이아웃 시안」).
// [상태 띠: 지금 할 일 한 줄 + 쪽지·손님·접수 수 | 왼쪽: 평상 552×212(1× 픽셀) + 나무 테 + 코르크판 3칸 | 오른쪽: 상자형 서브 탭 3개(지금 보기 · 찻상 차리기 · 인연 · 일지)]
// 치수·글자 크기는 멍냥이 방 A안(.yard-pet-*)을 따른다. 화면 글자는 페이퍼로지, 인물이 쓴 쪽지 글만 손글씨(강원교육현옥샘).
import {escapeHTML as h} from './shared.js';
import {gateItemName,gateNotesView,PORCH_PROPS} from '../game/gate-notes.js';
import {josa} from '../game/cats.js';

const ART = './assets/yard/';
const GUEST_SLOTS = [
  {x:264, y:146},
  {x:418, y:146},
];

const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

// 찻잔 · 꾸러미 선 아이콘 (currentColor)
const ICON_CUP = '<svg class="gate-ico" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7h11v4a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5z M14 8.5h1.5a2 2 0 0 1 0 4H14 M6 2.5c0 1.2 1 1.2 1 2.4 M9.5 2.5c0 1.2 1 1.2 1 2.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
const ICON_PARCEL = '<svg class="gate-ico" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 6.5 10 3l7 3.5v7L10 17l-7-3.5z M3 6.5 10 10l7-3.5 M10 10v7 M6.5 4.8l7 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
const catIcon = cat=>cat==='tea' ? ICON_CUP : ICON_PARCEL;

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const hr=Math.floor(m/60), mi=m%60;
  if (hr) return hr+'시간'+(mi ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

// 쪽지 첫 구절: 첫 문장(마침표 · 물음표 · 줄임표까지), 길면 자른다.
function firstLine(text, max=24) {
  const t=String(text || '').trim();
  const m=t.match(/^.+?(?:[.?!…]|$)/u);
  const s=(m ? m[0] : t).trim();
  return s.length > max ? s.slice(0,max-1)+'…' : s;
}

function defaultSelection(view) {
  if (view.guests.length) return {kind:'guest', id:view.guests[0].person};
  const reply=view.notes.find(n=>n.kind==='reply');
  if (reply) return {kind:'note', id:reply.id};
  const ready=view.notes.find(n=>n.canGive);
  if (ready) return {kind:'note', id:ready.id};
  if (view.notes.length) return {kind:'note', id:view.notes[0].id};
  return {kind:'empty', id:null};
}

function resolveSelection(view, pick) {
  if (pick?.kind==='guest' && view.guests.some(g=>g.person===pick.id)) return pick;
  if (pick?.kind==='note' && view.notes.some(n=>n.id===pick.id)) return pick;
  return defaultSelection(view);
}

// ------------------------------------------------------------------ 상태 띠

function statusBar(view) {
  const who=view.guests[0]?.person
    || view.notes.find(n=>n.kind==='reply')?.from
    || view.notes.find(n=>n.canGive)?.from
    || '';
  let lead=h(view.guide);
  if (who) lead=lead.replace(h(who), `<b>${h(who)}</b>`);
  const hotNotes=view.notes.some(n=>n.canGive || n.kind==='reply');
  const count=(label,value,hot)=>`<span class="gate-count">${h(label)} <b${hot ? ' data-hot="true"' : ''}>${h(value)}</b></span>`;
  return `<div class="yard-status yard-pet-status gate-status">
    <span class="gate-lead"><i class="gate-lead-dot" aria-hidden="true"></i><span>${lead}</span></span>
    <span class="yard-status-gap"></span>
    ${count('쪽지', view.notes.length+'/3', hotNotes)}
    <span class="yard-status-sep" aria-hidden="true">|</span>
    ${count('손님', String(view.guests.length), view.guests.length > 0)}
    <span class="yard-status-sep" aria-hidden="true">|</span>
    ${count('접수', String(view.boxCount), false)}
    <span class="yard-status-sep" aria-hidden="true">|</span>
    <span class="gate-count">다음 쪽지 · 아침 6시</span>
  </div>`;
}

// ------------------------------------------------------------------ 왼쪽: 평상 장면 + 코르크판

function propImg(p) {
  return `<img class="gate-prop" src="${ART}porch-props/${h(p.file)}" width="${p.w}" height="${p.h}" style="left:${p.x-p.ax}px;top:${p.y-p.ay}px" alt="${h(p.name)}" title="${h(p.name)}" draggable="false">`;
}

function porchStage(view, sel) {
  const propsHtml=(view.tea.propSpecs || []).map(propImg).join('');
  // 손님 말풍선 ①안 확정: 얼굴 이미지 없이 둥근 네모 픽셀 말풍선 안에 이름만 표시.
  const guestsHtml=view.guests.slice(0,2).map((guest,idx)=>{
    const pos=GUEST_SLOTS[idx] || GUEST_SLOTS[0];
    const active=sel.kind==='guest' && sel.id===guest.person;
    return `<button type="button" class="gate-bubble${active ? ' is-selected' : ''}" data-act="gate-pick-guest" data-id="${h(guest.person)}" style="left:${pos.x}px;top:${pos.y}px" aria-pressed="${active}" aria-label="${h(guest.person)} · 평상에서 기다리는 중">
      <span class="gate-bubble-name">${h(guest.person)}</span>
      <span class="gate-bubble-heart" aria-hidden="true">♥</span>
    </button>`;
  }).join('');
  const caption=view.guests.length
    ? `${josa(view.guests[0].person,'이','가')} 평상에서 기다려`
    : view.tea.itemName
      ? `찻상 · ${view.tea.itemName}`
      : view.atPorchPlace ? '찻상이 비어 있어' : '0층 · 거처 도시에서 손님을 맞아';

  return `<div class="gate-stage-wrap">
      <div class="gate-stage" style="background-image:url('${ART}porch.png')">
        ${propsHtml}
        ${guestsHtml}
        <span class="gate-caption" aria-hidden="true">${h(caption)}</span>
      </div>
    </div>`;
}

function noteCard(note, sel) {
  const active=sel.kind==='note' && sel.id===note.id;
  const stamp=note.kind==='reply'
    ? '<span class="gate-stamp is-reply">답례</span>'
    : note.boxed
      ? '<span class="gate-stamp is-box">접수</span>'
      : '';
  const pinClass=note.kind==='reply' ? 'is-reply' : note.canGive ? 'is-ready' : note.boxed ? 'is-box' : '';
  const need=note.kind==='reply'
    ? `답례 · ${note.rewardName}`
    : note.boxed
      ? '내일 아침 전달'
      : note.cat==='pet' ? '멍냥이 맡기기' : `${note.catLabel} ${note.qty}`;
  const days=note.daysLeft!==null ? `${note.daysLeft}일` : '';
  return `<button type="button" class="gate-pin-card" data-paper="${h(note.paper)}" data-act="gate-pick-note" data-id="${h(note.id)}" aria-pressed="${active}">
    <i class="gate-pin ${pinClass}" aria-hidden="true"></i>
    ${stamp}
    <strong class="gate-pin-from">${h(note.from)}</strong>
    <span class="gate-pin-body gate-hand">${h(firstLine(note.body))}</span>
    <span class="gate-pin-meta"><b>${h(need)}</b><span>${h(days)}</span></span>
  </button>`;
}

function porchFrame(view, sel) {
  const cards=view.notes.slice(0,3).map(note=>noteCard(note, sel));
  while (cards.length < 3) {
    cards.push('<div class="gate-pin-empty" aria-hidden="true"><b>빈 자리</b><span>아침 6시에 새 쪽지</span></div>');
  }
  const hint=view.guests.length
    ? '말풍선을 누르면 오른쪽에서 맞이할 수 있어. 손님은 7일 동안 기다려.'
    : '쪽지를 누르면 오른쪽에 펼쳐져. 7일이 지나도 못 들어주면 벌칙 없이 내려가.';
  return `<section class="gate-frame" aria-label="평상과 코르크판">
      ${porchStage(view, sel)}
      <div class="gate-rail" aria-hidden="true"></div>
      <div class="gate-cork">${cards.join('')}</div>
    </section>
    <p class="yard-pet-hint gate-frame-hint">${h(hint)}</p>`;
}

// ------------------------------------------------------------------ 오른쪽: 지금 보기

function personHead(name, sub, badge) {
  return `<div class="gate-head">
    <div class="gate-head-id"><strong>${h(name)}</strong><span>${h(sub)}</span></div>
    ${badge}
  </div>`;
}

function memoSheet(paper, text, stamp='') {
  return `<div class="gate-sheet" data-paper="${h(paper)}">
    <i class="gate-tape" aria-hidden="true"></i>
    ${stamp}
    <p class="gate-hand">${h(text)}</p>
  </div>`;
}

function focusGuestPanel(view, guest) {
  const blocked=Boolean(view.block) || !view.atPorchPlace;
  const reason=view.block || (!view.atPorchPlace ? '0층이나 거처 도시에서만 맞이할 수 있어.' : '');
  const days=guest.daysLeft!==null ? ` · ${guest.daysLeft}일 더 기다림` : '';
  const memo=guest.entry?.reply || '';
  const tea=view.tea.itemName
    ? `<div class="gate-strip is-ok">${ICON_CUP}<span class="gate-strip-text"><small>찻상에 올려 둔 차</small><b>${h(view.tea.itemName)} 한 잔을 함께 내어 줘</b></span></div>`
    : `<div class="gate-strip">${ICON_CUP}<span class="gate-strip-text"><small>찻상이 비어 있어</small><b>「찻상 차리기」에서 차를 올려 두면 함께 내어 줘</b></span></div>`;
  return `${personHead(guest.person, `평상 손님${days}`, chip('평상 방문','point'))}
    ${memo ? memoSheet(guest.entry?.paper || 'notebook', memo) : ''}
    <p class="gate-lead-text">쪽지 부탁을 들어준 뒤 처음으로 직접 찾아왔어. 평상에서 인사를 나누면 <b>「트인 사이」</b>가 돼.</p>
    ${tea}
    <div class="gate-facts">
      <p><span>맞이하면</span> <b>호감 +3</b> <span>· 한 번, 하루 한도 안에서</span></p>
      <p><span>트인 사이</span> <b>12일마다 안부 편지</b> <span>· 둘러보기에서 자주 마주침</span></p>
    </div>
    <div class="gate-acts">
      <button type="button" class="cat-btn is-primary" data-act="gate-visit" data-id="${h(guest.person)}"${blocked ? ` disabled title="${h(reason)}"` : ''}><span>평상으로 나가 맞이하기</span></button>
      <span class="yard-pet-hint">${h(blocked ? reason : '장면이 한 턴 이어져.')}</span>
    </div>`;
}

function focusReplyPanel(note) {
  return `${personHead(note.from, `${note.paperSpec.label} · 답례 쪽지`, chip('답례 도착','ok'))}
    ${memoSheet(note.paper, note.body, '<span class="gate-stamp is-reply">답례</span>')}
    <div class="gate-facts">
      <p><span>답례품</span> <b>${h(note.rewardName)} 1개</b></p>
      ${note.tasteLabel ? `<p><span>알아낸 취향</span> <b>♥ ${h(note.tasteLabel)}</b></p>` : ''}
      ${note.revealRel ? `<p><span>알아낸 인연</span> <b>${h(note.revealRel.with)}</b> <span>· ${h(note.revealRel.note)}</span></p>` : ''}
    </div>
    <div class="gate-acts">
      <button type="button" class="cat-btn is-primary" data-act="gate-dismiss" data-id="${h(note.id)}"><span>확인하고 수첩에 간직</span></button>
      <span class="yard-pet-hint">내일 아침 6시가 지나면 ${h(josa(note.from,'이','가'))} 평상으로 찾아와.</span>
    </div>`;
}

function focusRequestPanel(view, note) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const needText=note.cat==='pet' ? '멍냥이 하루 나들이' : `${note.catLabel} ${note.qty}개`;
  const badge=note.kind==='again' ? chip('또 부탁','point')
    : note.cold ? chip('서먹한 사이 · 첫 부탁','sub')
    : chip('첫 부탁','point');
  const gains=note.kind==='again'
    ? chip('호감 +2')
    : `${chip(note.cold ? '사과 대신 부탁' : '호감 +4')}${note.wishLabel ? chip('★ 더 반가운 것 +6','warn') : ''}`;
  const aff=note.affinity || {};
  const sub=[aff.stage, Number.isFinite(aff.score) ? `호감 ${aff.score}` : '', note.daysLeft!==null ? `${note.daysLeft}일 남음` : ''].filter(Boolean).join(' · ');
  const hasWish=note.bag.some(it=>it.isWish);
  const wish=note.wishLabel
    ? `<p class="gate-wish">쪽지 귀퉁이 · <b>${h(note.wishLabel)}</b>이면 더 반가워해.${hasWish ? '' : ' 지금 가방엔 없어.'}</p>`
    : '';

  let action='';
  if (note.boxed) {
    const itemLabel=note.boxed.itemId.startsWith('pet:') ? '멍냥이 나들이 약속' : gateItemName(note.boxed.itemId);
    const leftText=note.settleLeft!==null ? `약 ${span(note.settleLeft)} 뒤(아침 6시)` : '다음 아침 6시';
    action=`<div class="gate-strip is-box">
      ${catIcon(note.cat)}
      <span class="gate-strip-text"><small>쪽지함에 접수됨${note.boxed.isWish ? ' · ★ 더 반가운 것' : ''}</small><b>${h(itemLabel)} · ${h(leftText)}에 전해져</b></span>
      <button type="button" class="cat-btn is-mini" data-act="gate-take" data-id="${h(note.id)}"${off}><span>도로 꺼내기</span></button>
    </div>`;
  } else if (note.bag.length) {
    const firstOk=note.bag.find(it=>it.isWish && (it.isPet || it.count >= note.qty)) || note.bag.find(it=>it.isPet || it.count >= note.qty);
    const rows=note.bag.map(it=>{
      const enough=it.isPet || it.count >= note.qty;
      const btnOff=view.block ? off : (!enough ? ` disabled title="${note.qty}개가 필요해."` : '');
      const btnText=it.isPet ? '하루 맡기기' : `${note.qty}개 넣기`;
      const subText=it.isPet ? `${it.sub} · 데리고 돌아옴` : `보유 ${it.count}개`;
      return `<li class="gate-item${it.isWish ? ' is-wish' : ''}">
        <span class="gate-item-ico">${catIcon(note.cat)}</span>
        <span class="gate-item-text"><b>${it.isWish ? '★ ' : ''}${h(it.name)}</b><small>${h(subText)}${it.isWish ? ' · 더 반가운 것' : ''}</small></span>
        <button type="button" class="cat-btn is-mini${it===firstOk ? ' is-primary' : ''}" data-act="gate-put" data-id="${h(note.id)}" data-item="${h(it.id)}"${btnOff}><span>${btnText}</span></button>
      </li>`;
    }).join('');
    action=`<div class="gate-give">
      <div class="gate-give-head"><b>가방에서 넣기</b><span>아침 6시 전엔 도로 꺼낼 수 있어</span></div>
      <ul class="gate-item-list">${rows}</ul>
    </div>`;
  } else {
    action=`<p class="yard-empty">지금 가방에 맞는 ${h(note.catLabel)}이(가) 없어. 텃밭 · 목장 · 주방 · 연구실에서 마련해 넣어 줘.</p>`;
  }

  return `${personHead(note.from, sub, badge)}
    ${memoSheet(note.paper, note.body, note.boxed ? '<span class="gate-stamp is-box">접수</span>' : '')}
    <div class="gate-strip">
      ${catIcon(note.cat)}<span class="gate-strip-label">받는 것</span><b class="gate-strip-need">${h(needText)}</b>
      <span class="yard-status-gap"></span>${gains}
    </div>
    ${wish}
    ${action}`;
}

function nowPanel(view, sel) {
  if (sel.kind==='guest') {
    const guest=view.guests.find(g=>g.person===sel.id);
    if (guest) return focusGuestPanel(view, guest);
  }
  if (sel.kind==='note') {
    const note=view.notes.find(n=>n.id===sel.id);
    if (note) return note.kind==='reply' ? focusReplyPanel(note) : focusRequestPanel(view, note);
  }
  return `<div class="gate-empty-card">
    <strong>지금 펼쳐 볼 쪽지가 없어</strong>
    <p>아침 6시가 지나면 만난 적 있는 이웃 가운데 한 명이 부탁 쪽지를 꽂아 둬. 7일 안에 못 들어줘도 벌칙은 없어.</p>
  </div>`;
}

// ------------------------------------------------------------------ 오른쪽: 찻상 차리기

function teaPanel(view) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const teaRows=view.tea.bag.length
    ? `<ul class="gate-item-list">${view.tea.bag.map(it=>{
      const on=view.tea.itemId===it.id;
      return `<li class="gate-item${on ? ' is-on' : ''}">
        <span class="gate-item-ico">${ICON_CUP}</span>
        <span class="gate-item-text"><b>${h(it.name)}</b><small>보유 ${it.count}개${on ? ' · 올려 둠' : ''}</small></span>
        <button type="button" class="cat-btn is-mini" data-act="gate-tea" data-id="${on ? '' : h(it.id)}"${off}><span>${on ? '치우기' : '올리기'}</span></button>
      </li>`;
    }).join('')}</ul>`
    : '<p class="yard-empty">가방에 차나 다과가 없어. 주방에서 차를 끓이거나 상점에서 구해 올려 둬.</p>';

  const hung=view.tea.props || [];
  const decoTiles=PORCH_PROPS.map(p=>{
    const on=hung.includes(p.id);
    return `<button type="button" class="gate-deco" data-act="gate-prop" data-id="${h(p.id)}" aria-pressed="${on}" title="${h(p.note)}"${off}>
      <span class="gate-deco-view" data-mount="${h(p.mount)}"><img src="${ART}porch-props/${h(p.file)}" width="${p.w}" height="${p.h}" alt="" draggable="false"></span>
      <span class="gate-deco-label"><b>${h(p.name)}</b><small>${on ? '걸림' : '걸기'}</small></span>
    </button>`;
  }).join('');

  return `<div class="gate-section">
      <div class="gate-section-head"><b>평상 찻상</b>${view.tea.itemName ? chip(view.tea.itemName,'ok') : chip('비어 있음')}</div>
      <p class="yard-pet-hint">올려 둔 차는 평상 손님을 맞이할 때 한 잔 함께 내어 줘. 맞이하기 전엔 줄지 않아.</p>
      ${teaRows}
    </div>
    <div class="gate-section is-split">
      <div class="gate-section-head"><b>처마 · 평상 장식</b><span>${PORCH_PROPS.length}개 중 ${hung.length}개 걸림</span></div>
      <div class="gate-deco-grid">${decoTiles}</div>
    </div>`;
}

// ------------------------------------------------------------------ 오른쪽: 인연 · 일지

function peoplePanel(view) {
  const rows=view.people.length
    ? `<ul class="gate-people-list">${view.people.map(p=>`<li class="gate-person-row">
      <div class="gate-person-top">
        <b>${h(p.person)}</b>
        ${chip(p.stepLabel, p.openBond ? 'ok' : p.step===3 ? 'point' : '')}
        <span class="gate-person-stage">${h(p.stage)} (${p.score})</span>
      </div>
      ${p.tasteLabel || p.rel ? `<div class="gate-person-meta">
        ${p.tasteLabel ? `<span>♥ ${h(p.tasteLabel)}</span>` : ''}
        ${p.rel ? `<span>인연 · ${h(p.rel.with)}</span>` : ''}
      </div>` : ''}
    </li>`).join('')}</ul>`
    : '<p class="yard-empty">아직 쪽지를 주고받은 이웃이 없어.</p>';

  const logs=view.log.length
    ? `<ul class="gate-log-list">${view.log.slice(0,8).map(l=>`<li>${h(l)}</li>`).join('')}</ul>`
    : '<p class="yard-empty">평상 기록이 아직 없어.</p>';

  return `<div class="gate-section">
      <div class="gate-section-head"><b>주고받은 이웃</b>${chip(view.people.length+'명')}</div>
      ${rows}
    </div>
    <div class="gate-section is-split">
      <div class="gate-section-head"><b>최근 평상 일지</b></div>
      ${logs}
    </div>`;
}

export function gateView(state, {sub='now', pick=null}={}) {
  const view=gateNotesView(state);
  const activeSub=['now','tea','people'].includes(sub) ? sub : 'now';
  const sel=resolveSelection(view, pick);

  const subTabs=[
    ['now','지금 보기'],
    ['tea','찻상 차리기'],
    ['people','인연 · 일지'+(view.people.length ? ` ${view.people.length}` : '')],
  ].map(([id,label])=>`<button type="button" class="yard-pet-subtab" role="tab" data-act="gate-sub" data-id="${id}" aria-selected="${id===activeSub}">${h(label)}</button>`).join('');

  const rightBody=activeSub==='tea' ? teaPanel(view)
    : activeSub==='people' ? peoplePanel(view)
    : nowPanel(view, sel);

  return `<div class="yard-room yard-gate">
    ${statusBar(view)}
    <div class="yard-pane is-pet-layout is-gate-layout">
      ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
      <div class="yard-pet-left">
        ${porchFrame(view, sel)}
      </div>
      <div class="yard-pet-right">
        <section class="yard-pet-subpanel gate-right-panel" aria-label="평상 살피기">
          <div class="yard-pet-subtabs is-three" role="tablist" aria-label="평상 보기">${subTabs}</div>
          <div class="yard-pet-subbody gate-right-body">${rightBody}</div>
        </section>
      </div>
    </div>
  </div>`;
}
