// 뒤뜰 7번째 갈피 「평상」 화면 (D-1안).
// [위: 지금 할 일 1줄 안내 | 왼쪽: 평상 552×212 (1× 픽셀맵 · 1× 24px 소품 · 이름만 픽셀 말풍선) + 코르크판 3칸 | 오른쪽: 단일 카드 3 서브탭(지금 보기 · 찻상 차리기 · 인연 · 일지)]
import {escapeHTML as h} from './shared.js';
import {gateNotesView,PORCH_PROPS} from '../game/gate-notes.js';
import {josa} from '../game/cats.js';

const ART = './assets/yard/';
const GUEST_SLOTS = [
  {x:264, y:146},
  {x:418, y:146},
];

const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const hr=Math.floor(m/60), mi=m%60;
  if (hr) return hr+'시간'+(mi ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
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

// ------------------------------------------------------------------ 왼쪽: 평상 장면 + 코르크판

function porchStage(view, sel) {
  const prop=view.tea.propSpec;
  const propHtml=prop
    ? `<img class="gate-prop${prop.shadow ? ' has-shadow' : ''}" src="${ART}porch-props/${h(prop.file)}" width="24" height="24" style="left:${prop.x-12}px;top:${prop.y-24}px" alt="${h(prop.name)}" title="${h(prop.name)}" draggable="false">`
    : '';
  // 손님 말풍선 ①안 확정: 얼굴 이미지 없이 둥근 네모 픽셀 말풍선 안에 이름만 표시.
  const guestsHtml=view.guests.slice(0,2).map((guest,idx)=>{
    const pos=GUEST_SLOTS[idx] || GUEST_SLOTS[0];
    const active=sel.kind==='guest' && sel.id===guest.person;
    return `<button type="button" class="gate-bubble${active ? ' is-selected' : ''}" data-act="gate-pick-guest" data-id="${h(guest.person)}" style="left:${pos.x}px;top:${pos.y}px" aria-pressed="${active}" aria-label="${h(guest.person)} · 평상에서 기다리는 중">
      <span class="gate-bubble-name">${h(guest.person)}</span>
      <span class="gate-bubble-heart" aria-hidden="true">♥</span>
    </button>`;
  }).join('');
  const noteText=view.guests.length
    ? '말풍선을 눌러 손님을 맞이하세요'
    : view.atPorchPlace
      ? '답례 다음 아침에 이웃이 평상으로 찾아온다'
      : '0층 · 거처 도시로 돌아오면 평상 손님을 맞는다';

  return `<section class="cat-nest yard-field gate-scene" aria-label="평상">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage gate-stage" style="background-image:url('${ART}porch.png')">
        ${propHtml}
        ${guestsHtml}
        <span class="cat-nest-note" aria-hidden="true">${h(noteText)}</span>
      </div>
    </div>
  </section>`;
}

function corkboard(view, sel) {
  const cards=view.notes.slice(0,3).map(note=>{
    const active=sel.kind==='note' && sel.id===note.id;
    const stamp=note.kind==='reply'
      ? '<span class="gate-stamp is-reply">답례</span>'
      : note.boxed
        ? '<span class="gate-stamp is-box">접수</span>'
        : '';
    const pinClass=note.kind==='reply' ? 'is-reply' : note.canGive ? 'is-ready' : note.boxed ? 'is-box' : '';
    const sub=note.kind==='reply'
      ? `답례 도착 · ${note.rewardName}`
      : note.boxed
        ? '내일 아침 6시 전달'
        : `${note.catLabel} ${note.qty}`;
    const excerpt=note.body.length > 34 ? note.body.slice(0,33)+'…' : note.body;
    return `<button type="button" class="gate-pin-card${active ? ' is-selected' : ''}" data-act="gate-pick-note" data-id="${h(note.id)}" aria-pressed="${active}" style="background-image:url('${ART}gate-papers/${h(note.paperSpec.file)}')">
      <i class="gate-pin ${pinClass}" aria-hidden="true"></i>
      ${stamp}
      <strong class="gate-pin-from">${h(note.from)}</strong>
      <span class="gate-pin-body">${h(excerpt)}</span>
      <span class="gate-pin-meta">${h(sub)}</span>
    </button>`;
  });
  while (cards.length < 3) {
    cards.push(`<div class="gate-pin-empty" aria-hidden="true"><span>빈 자리</span><small>아침 6시에 새 쪽지</small></div>`);
  }
  return `<section class="yard-block gate-cork-wrap" aria-label="코르크판">
    <h3 class="yard-head">코르크판 ${chip(view.notes.length+' / 3')}<span class="yard-status-gap"></span><span class="yard-head-note">7일 지나면 벌칙 없이 내려감</span></h3>
    <div class="gate-cork">${cards.join('')}</div>
  </section>`;
}

// ------------------------------------------------------------------ 오른쪽: 3 서브탭

function focusGuestPanel(view, guest) {
  const blocked=Boolean(view.block) || !view.atPorchPlace;
  const reason=view.block || (!view.atPorchPlace ? '0층이나 거처 도시에서만 맞이할 수 있어.' : '');
  const teaLine=view.tea.itemName
    ? `<p class="gate-tea-hint">찻상에 올려 둔 <b>${h(view.tea.itemName)}</b> 한 잔을 함께 내어 준다.</p>`
    : '<p class="gate-tea-hint is-muted">「찻상 차리기」에서 차를 올려 두면 맞이할 때 함께 내어 준다.</p>';
  return `<div class="gate-focus-card is-guest">
    <div class="gate-focus-head">
      <div class="gate-focus-who">
        <strong>${h(guest.person)}</strong>
        ${chip('평상 방문 대기','point')}
        ${guest.daysLeft!==null ? chip(guest.daysLeft+'일 남음') : ''}
      </div>
    </div>
    <p class="gate-focus-lead">쪽지 부탁을 들어준 뒤 처음으로 직접 찾아왔다. 평상에서 인사를 나누면 <b>「트인 사이」</b>가 된다.</p>
    ${teaLine}
    <div class="gate-reward-list">
      <span>호감 +3 (1회 · 하루 한도 안)</span>
      <span>트인 사이: 아는 사이여도 12일 간격 안부 편지 · 둘러보기 기척 가중</span>
    </div>
    <div class="gate-focus-actions">
      <button type="button" class="cat-btn is-primary" data-act="gate-visit" data-id="${h(guest.person)}"${blocked ? ` disabled title="${h(reason)}"` : ''}><span>평상으로 나가 맞이하기</span></button>
    </div>
  </div>`;
}

function focusReplyPanel(note) {
  return `<div class="gate-focus-card is-reply">
    <div class="gate-paper-sheet" style="background-image:url('${ART}gate-papers/${h(note.paperSpec.file)}')">
      <span class="gate-stamp is-reply">답례</span>
      <div class="gate-paper-top">
        <strong>${h(note.from)}의 답례</strong>
        <small>${h(note.paperSpec.label)}</small>
      </div>
      <p class="gate-paper-text">“${h(note.body)}”</p>
    </div>
    <div class="gate-unlock-grid">
      <div class="gate-unlock-row"><em>답례품 수령</em><b>${h(note.rewardName)} 1개</b></div>
      ${note.tasteLabel ? `<div class="gate-unlock-row"><em>알아낸 취향</em><b>♥ ${h(note.tasteLabel)}</b></div>` : ''}
      ${note.revealRel ? `<div class="gate-unlock-row"><em>알아낸 인연</em><b>${h(note.revealRel.with)} — ${h(note.revealRel.note)}</b></div>` : ''}
    </div>
    <p class="gate-focus-note">내일 아침 6시가 지나면 0층이나 거처 도시 평상 앞에 ${h(josa(note.from,'이','가'))} 직접 찾아온다.</p>
    <div class="gate-focus-actions">
      <button type="button" class="cat-btn is-primary" data-act="gate-dismiss" data-id="${h(note.id)}"><span>확인하고 수첩에 간직</span></button>
    </div>
  </div>`;
}

function focusRequestPanel(view, note) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const needText=note.cat==='pet' ? '멍냥이 하루 나들이 맡기기' : `${note.catLabel} ${note.qty}개`;
  const kindBadge=note.kind==='again' ? chip('또 부탁 · +2')
    : note.cold ? chip('서먹한 사이 · 첫 부탁','sub')
    : chip('첫 부탁 · +4 / 반가운 것 +6','point');

  let actionSection='';
  if (note.boxed) {
    const itemLabel=note.boxed.itemId.startsWith('pet:') ? '멍냥이 나들이 약속' : `${h(note.boxed.itemId)}`;
    const leftText=note.settleLeft!==null ? `약 ${span(note.settleLeft)} 뒤 (아침 6시)` : '다음 아침 6시';
    actionSection=`<div class="gate-boxed-box">
      <p><b>쪽지함에 접수됨</b> · ${h(leftText)}에 전해지고 답례 쪽지가 온다.${note.boxed.isWish ? ' <em>★ 더 반가운 것</em>' : ''}</p>
      <button type="button" class="cat-btn is-mini" data-act="gate-take" data-id="${h(note.id)}"${off}><span>아침 전에 도로 꺼내기</span></button>
    </div>`;
  } else if (note.bag.length) {
    const rows=note.bag.map(it=>{
      const enough=it.isPet || it.count >= note.qty;
      const btnOff=view.block ? off : (!enough ? ` disabled title="${note.qty}개가 필요해."` : '');
      const btnText=it.isPet ? '하루 맡기기' : `${note.qty}개 넣기`;
      return `<li class="gate-bag-row${it.isWish ? ' is-wish' : ''}">
        <div class="gate-bag-info">
          <b>${it.isWish ? '<span class="gate-wish-star">★</span> ' : ''}${h(it.name)}</b>
          <small>${it.isPet ? h(it.sub)+' · 데리고 돌아옴' : `보유 ${it.count}개`}${it.isWish ? ' · 더 반가운 것' : ''}</small>
        </div>
        <button type="button" class="cat-btn is-mini${it.isWish && enough ? ' is-primary' : ''}" data-act="gate-put" data-id="${h(note.id)}" data-item="${h(it.id)}"${btnOff}><span>${btnText}</span></button>
      </li>`;
    }).join('');
    actionSection=`<div class="gate-give-wrap">
      <h4 class="gate-subhead">가방에서 바로 넣기 <small>턴 · 시간 · 모델 호출 0</small></h4>
      <ul class="gate-bag-list">${rows}</ul>
    </div>`;
  } else {
    actionSection=`<p class="yard-empty">지금 가방에 맞는 ${h(note.catLabel)}이(가) 없어. 텃밭 · 목장 · 주방 · 연구실에서 마련해 넣어 줘.</p>`;
  }

  return `<div class="gate-focus-card">
    <div class="gate-paper-sheet" style="background-image:url('${ART}gate-papers/${h(note.paperSpec.file)}')">
      ${note.boxed ? '<span class="gate-stamp is-box">접수</span>' : ''}
      <div class="gate-paper-top">
        <strong>${h(note.from)}</strong>
        <small>${h(note.paperSpec.label)}${note.daysLeft!==null ? ` · ${note.daysLeft}일 남음` : ''}</small>
      </div>
      <p class="gate-paper-text">“${h(note.body)}”</p>
    </div>
    <div class="gate-need-bar">
      <span>받는 것 <b>${h(needText)}</b></span>
      ${kindBadge}
    </div>
    ${note.wishLabel ? `<p class="gate-wish-hint">쪽지 힌트 · <b>${h(note.wishLabel)}</b>이면 더 반가워한다.</p>` : ''}
    ${actionSection}
  </div>`;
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
    <strong>지금 펼쳐 볼 쪽지가 없다</strong>
    <p>아침 6시가 지나면 만난 적 있는 이웃(호감 −29~29) 가운데 한 명이 부탁 쪽지를 꽂아 둔다. 7일 안에 못 들어줘도 벌칙은 없다.</p>
  </div>`;
}

function teaPanel(view) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const propBtns=PORCH_PROPS.map(p=>{
    const on=view.tea.prop===p.id;
    return `<button type="button" class="gate-prop-btn${on ? ' is-selected' : ''}" data-act="gate-prop" data-id="${h(p.id)}" aria-pressed="${on}"${off}>
      <img src="${ART}porch-props/${h(p.file)}" width="24" height="24" alt="" draggable="false">
      <span><b>${h(p.name)}</b><small>${on ? '놓여 있음' : '놓기'}</small></span>
    </button>`;
  }).join('');
  const teaRows=view.tea.bag.length
    ? view.tea.bag.map(it=>{
      const on=view.tea.itemId===it.id;
      return `<li class="gate-bag-row${on ? ' is-wish' : ''}">
        <div class="gate-bag-info"><b>${h(it.name)}</b><small>보유 ${it.count}개</small></div>
        <button type="button" class="cat-btn is-mini${on ? ' is-primary' : ''}" data-act="gate-tea" data-id="${on ? '' : h(it.id)}"${off}><span>${on ? '치우기' : '찻상에 올리기'}</span></button>
      </li>`;
    }).join('')
    : '<p class="yard-empty">가방에 차나 다과가 없어. 주방에서 차를 끓이거나 상점에서 구해 올려 둬.</p>';

  return `<div class="gate-tea-panel">
    <div class="gate-tea-section">
      <h4 class="gate-subhead">평상 찻상 ${view.tea.itemName ? chip(view.tea.itemName,'ok') : chip('비어 있음')}</h4>
      <p class="gate-focus-note">차나 다과를 올려 두면 대문 손님을 맞이할 때 따뜻한 한 잔을 함께 내어 준다.</p>
      <ul class="gate-bag-list">${teaRows}</ul>
    </div>
    <div class="gate-tea-section">
      <h4 class="gate-subhead">처마 · 평상 소품 <small>1× 원본 픽셀</small></h4>
      <div class="gate-prop-grid">${propBtns}</div>
    </div>
  </div>`;
}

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
    : '<p class="yard-empty">아직 쪽지를 주고받은 이웃이 없다.</p>';

  const logs=view.log.length
    ? `<ul class="gate-log-list">${view.log.slice(0,8).map(l=>`<li>${h(l)}</li>`).join('')}</ul>`
    : '<p class="yard-empty">평상 기록이 아직 없다.</p>';

  return `<div class="gate-people-panel">
    <h4 class="gate-subhead">주고받은 이웃 ${chip(view.people.length+'명')}</h4>
    ${rows}
    <h4 class="gate-subhead">최근 평상 일지</h4>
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
    <div class="yard-status gate-guide-bar">
      ${view.guests.length ? chip('손님 '+view.guests.length,'point') : ''}
      ${chip('쪽지 '+view.notes.length+'/3')}
      ${view.boxCount ? chip('접수 '+view.boxCount,'sub') : ''}
      <span class="gate-guide-text">${h(view.guide)}</span>
    </div>
    <div class="yard-pane is-pet-layout is-gate-layout">
      ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
      <div class="yard-pet-left">
        ${porchStage(view, sel)}
        ${corkboard(view, sel)}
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
