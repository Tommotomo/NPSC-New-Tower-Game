// 뒤뜰 7번째 갈피 「평상」 화면 (찻자리 2차 · 12월 10일).
// [상태 띠] → [왼쪽: 평상 552×212 + 찻상 · 평상 차림 패널 | 오른쪽: 요청함 588×214 + 손님/흔적/펼친 쪽지 패널] → [아래: 방명록 · 인연 · 일지]
// 요청함은 제공 원본에서 최종 표시 크기로 추출한 그림을 1배로 쓴다. 종이의 기울기는 원본에 포함되어 있다.
// 화면 글자는 페이퍼로지, 펼친 쪽지 본문은 발신인별 손글씨.
import {dsBadge, dsIcon, dsStatusBar, dsStatusChip, escapeHTML as h, formatDuration} from './shared.js';
import {dsButton, dsQtyAction} from './ds/primitives.js';
import {handwritingAttr} from './handwriting-map.js';
import {
  gateItemName,
  gateNotesView,
  PORCH_DECO_SLOTS,
  PORCH_PROPS,
  TASTE_SHORT_LABELS,
} from '../game/gate-notes.js';
import {KITCHEN_ICON_BY_ITEM, kitchenDishByItem} from '../game/kitchen-data.js';
import {josa} from '../game/cats.js';
import {YARD_SHEET_DIR, yardSheetOf} from './yard-sheets.js';
import {assignPorchSeats, PORCH_SEATS as SEATS} from './porch-people-core.js';
import {backyardMinutes} from '../game/world-clock.js';
import {PORCH_SLOT_HOURS} from '../game/gate-notes-data.js';
import {porchTrayCap} from '../game/yard-upgrades-data.js';
import {porchSpecialView} from '../game/porch-special.js';
import {porchDialogue, porchSpecialControls} from './porch-special.js';

const ART = './assets/yard/';
const BOARD_ART = `${ART}request-board/`;
// 정원 원본 276×106 → 화면 552×212. 인물·음식·장식은 표시 좌표를 사용한다.
const MOB = {w:29, h:40};
// 뒤뜰 통합 시트가 있는 손님(yard-sheets.js)은 그 시트를 2배로 쓴다(멍냥이 방 · 목장과 같은 배율): 48px 칸 → 96px, 발끝 = 칸 아래 가운데.
// 줄: 대기 0~4 · 걷기 5~9(정면 · 정면 비스듬 · 옆 · 뒤 비스듬 · 뒤), 비스듬 · 옆은 오른쪽을 본다.
// 아직 앉은 그림이 없어 의자에서는 오른쪽 테이블을 향한 정면 비스듬 대기를 쓴다.
const SHEET = {cell:96, idleRow:{down:0, downSide:1}};
// 기분 → 말풍선 아이콘 [파일, w, h] · 앉은 표정 칸(row 3)
const MOOD_IC = Object.freeze({
  heart:['icon-love', 9, 8],
  note:['icon-ok', 9, 9],
  dots:['icon-talk', 9, 9],
  drop:['icon-meh', 7, 9],
  bang:['icon-ask', 9, 9],
  star:['icon-found', 9, 9],
});
const MOOD_SIT = Object.freeze({heart:0, note:1, dots:2, drop:3, bang:1, star:1});
const SLOT_TIMES = PORCH_SLOT_HOURS.map(hour=>String(hour).padStart(2,'0')+':00');

// 최종 화면 픽셀 좌표. 종이마다 원본 비율과 압정을 보존한다.
const PIN_SLOTS = [{x:132,y:38}, {x:300,y:45}, {x:466,y:48}];
// 인물별 GATE_PAPERS 설정 → [그림, 원본 표시 폭, 높이, 스티커, 폭, 높이].
// 부탁/답례/찻자리 등 출처가 달라도 같은 인물은 같은 종이를 사용한다.
const PAPER_ART = {
  notebook:['paper-lined',112,129,'cup',30,33],
  minutes:['paper-floral',112,129,'ribbon',28,24],
  timetable:['paper-sticky',102,96,'star',24,23],
  patrol:['paper-postcard',124,99,'leaf',26,28],
  kraft:['paper-torn',110,112,'cup',30,33],
  cloth:['paper-folded',116,120,'paw',28,25],
};

// 시간대 · 날씨 색 보정 (오브젝트 층) — 행: R G B 계수 · 더할 값
const GRADES = {
  mist:[[0.765,0,0,-0.014],[0,0.851,0,-0.005],[0,0,1.159,-0.025]],
  sunset:[[1.234,0,0,-0.139],[0,0.957,0,-0.087],[0,0,0.915,-0.048]],
  rain:[[0.527,0,0,-0.071],[0,0.595,0,-0.063],[0,0,0.771,-0.057]],
  night:[[0.627,0,0,-0.1],[0,0.654,0,-0.076],[0,0,0.795,-0.06]],
  snow:[[0.96,0,0.02,0.03],[0,0.98,0.02,0.04],[0,0.02,1.0,0.07]],
};
const gradeFilters = ()=>`<svg class="gate-defs" data-ds-svg="defs" width="0" height="0" aria-hidden="true" focusable="false">${Object.entries(GRADES).map(([k,m])=>
  `<filter id="gate-g-${k}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${m.map(r=>`${r[0]} ${r[1]} ${r[2]} 0 ${r[3]}`).join(' ')} 0 0 0 1 0"/></filter>`).join('')}</svg>`;
const gradeStyle = k=>k ? ` style="filter:url(#gate-g-${k})"` : '';

const chip = (label,tone='')=>dsStatusChip(label,tone,'');

const ICON_CUP = dsIcon('cup', {size: 'lg', className: 'gate-ico'});
const ICON_PARCEL = dsIcon('package', {size: 'lg', className: 'gate-ico'});
const catIcon = cat=>cat==='tea' ? ICON_CUP : ICON_PARCEL;

const span = minutes => formatDuration(minutes,{days:false,keepMinutesUnderHours:Infinity});

function defaultSelection(view) {
  const reply=view.notes.find(n=>n.kind==='reply');
  if (reply) return {kind:'note', id:reply.id};
  const ready=view.notes.find(n=>n.canGive);
  if (ready) return {kind:'note', id:ready.id};
  if (view.guests.length) return {kind:'guest', id:view.guests[0].person};
  if (view.teaGuests.length) return {kind:'tea', id:view.teaGuests[0].person};
  if (view.notes.length) return {kind:'note', id:view.notes[0].id};
  if (view.traces.length) return {kind:'trace', id:'traces'};
  return {kind:'empty', id:null};
}

function resolveSelection(view, pick) {
  if (pick?.kind==='guest' && (view.guests.some(g=>g.person===pick.id) || view.visitReplies?.some(g=>g.person===pick.id))) return pick;
  if (pick?.kind==='tea' && view.teaGuests.some(g=>g.person===pick.id)) return pick;
  if (pick?.kind==='trace' && view.traces.length) return pick;
  if (pick?.kind==='note' && view.notes.some(n=>n.id===pick.id)) return pick;
  if (pick?.kind==='reply' && view.replies?.some(n=>n.id===pick.id)) return pick;
  return defaultSelection(view);
}

// ------------------------------------------------------------------ 공통 조각

function panelHead(title, meta, badge='') {
  return `<div class="gate-panel-head">
    <div class="gate-panel-title"><b>${title}</b>${badge ? `<span class="gate-panel-badges">${badge}</span>` : ''}</div>
    <span class="gate-panel-meta">${h(meta)}</span>
  </div>`;
}

function label(text, right='') {
  return `<div class="gate-label"><b>${h(text)}</b>${right ? `<span>${h(right)}</span>` : ''}</div>`;
}

function itemRow(icon, name, sub, button, {wish=false, on=false}={}) {
  return `<li class="gate-item${wish ? ' is-wish' : ''}${on ? ' is-on' : ''}">
    <span class="gate-item-ico">${icon}</span>
    <span class="gate-item-text"><b>${name}</b><small>${sub}</small></span>
    ${button}
  </li>`;
}

const reasonAttr = reason=>reason ? `title="${h(reason)}"` : '';
const trayName = (name,quality)=>quality && !/★$/u.test(name) ? `${name} ${'★'.repeat(quality)}` : name;

function disclosure(key,title,content,{className='',hint=''}={}) {
  return `<details class="ds-disclosure gate-disclosure ${className}" data-gate-collapse="${h(key)}">
    <summary><b>${h(title)}</b>${hint ? `<span class="gate-panel-meta">${h(hint)}</span>` : ''}${dsIcon('chevron-down',{size:'sm'})}</summary>
    <div class="gate-disclosure-content">${content}</div>
  </details>`;
}

function rewardList(rewards=[],{received=false,eta='',fallback=''}={}) {
  if (!rewards.length && !fallback) return '';
  const returned=rewards.filter(item=>item.returned);
  const gifts=rewards.filter(item=>!item.returned);
  const text=items=>items.map(item=>`${h(item.name)} ${h(item.qty)}개`).join(' · ');
  return `<div class="gate-reward" role="group" aria-label="${received ? '가방에 들어옴' : '받을 답례'}" data-received="${received}">
    <div class="gate-reward-head">${dsIcon(received ? 'circle-check' : 'package',{size:'sm'})}<b>${received ? '가방에 들어옴' : '받을 답례'}</b>
      ${eta ? `<span>${h(eta)}</span>` : ''}</div>
    ${returned.length ? `<p><span>내 몫으로 남긴 것</span> ${text(returned)}</p>` : ''}
    ${gifts.length || fallback ? `<p><span>답례품</span> ${gifts.length ? text(gifts) : h(fallback)}</p>` : ''}
  </div>`;
}

// ------------------------------------------------------------------ 상태 띠

function statusBar(view) {
  const reply=view.notes.find(n=>n.kind==='reply');
  const guest=view.guests[0] || view.teaGuests[0];
  const lead=reply ? `${reply.from}의 답례가 가방에 들어왔어.`
    : guest ? `${josa(guest.unmet ? '손님' : guest.person,'이','가')} 평상에 들렀어.`
    : view.notes.some(n=>n.canGive) ? '가방에서 넣을 수 있는 부탁이 있어.'
    : '평상은 지금 조용해.';
  return dsStatusBar({className:'yard-status yard-pet-status gate-status',
    start:`<span class="gate-lead"><i class="gate-lead-dot" aria-hidden="true"></i><span>${h(lead)}</span></span>${view.frequency==='끔' ? chip('방문 끔') : ''}`});
}

// ------------------------------------------------------------------ 왼쪽 위: 평상 장면

function porchActors(view, sel, state) {
  return assignPorchSeats([
    ...view.guests.map(g=>({
      kind:'note', key:JSON.stringify(['note',g.person,state.tower?.yard?.gate?.steps?.[g.person]?.at ?? null]),
      person:g.person, preferredSeat:'G', mood:'bang', rare:false, unmet:false,
      act:'gate-pick-guest', active:sel.kind==='guest' && sel.id===g.person,
    })),
    ...view.teaGuests.map(g=>({
      kind:'tea', key:JSON.stringify(['tea',g.person,g.arrivedSlot || null]),
      // 예전 세 번째 단골 자리 G는 가운데 의자로 표시한다. 첫 인사·귀한 손님은 대문에 둔다.
      person:g.person, preferredSeat:g.seat==='G' && !g.first && !g.rare ? 'C' : g.seat,
      mood:g.rare ? 'star' : (g.mood || 'note'),
      rare:Boolean(g.rare), unmet:Boolean(g.unmet), act:'gate-pick-tea',
      active:sel.kind==='tea' && sel.id===g.person,
    })),
  ]);
}

function porchStage(view, sel, state) {
  const sc=view.scene;
  const deco=(view.tea.propSpecs || []).filter(Boolean).map(p=>
    `<img class="gate-prop" src="${ART}porch-props/${h(p.file)}" width="${p.w}" height="${p.h}" style="left:${p.x-p.ax}px;top:${p.y-p.ay}px" alt="${h(p.name)}" title="${h(p.name)}" draggable="false">`).join('');

  let trayObj='', ui='';
  view.tea.tray.filter(t=>t.itemId).forEach(t=>{
    // 정원 위에서는 18×18 공용 그림을 2배로 쓴다. 목록·가방은 품목별 아이콘을 유지한다.
    const kind=kitchenDishByItem.get(t.itemId)?.kind;
    const picture=['tea','drink','brew'].includes(kind) ? 'tea' : 'food';
    trayObj+=`<img class="gate-dish" src="${ART}porch-props/porch-${picture}-shared.png" width="36" height="36" style="left:${t.x-18}px;top:${t.y-36}px" alt="${h(t.name)}" title="${h(t.label)} · ${h(t.name)}" draggable="false">`;
    if (t.fresh && t.warm) {
      trayObj+=`<i class="gate-steam" style="left:${t.x-4}px;top:${t.y-48}px" aria-hidden="true"></i>`;
    }
    if (t.qty > 1) {
      ui+=`<span class="gate-dish-qty" style="left:${t.x+14}px;top:${t.y-10}px">×${t.qty}</span>`;
    }
  });

  // 방문 흔적도 통일된 18×18 원본을 36×36으로 표시한다.
  if (view.traces.length) {
    const activeTrace=sel.kind==='trace';
    const emptyTable=view.tea.tray.find(t=>!t.itemId);
    // 비어 있는 상판에 접시를 둔다. 세 음식이 모두 있으면 왼쪽 돌 받침에 꾸러미만 둔다.
    const traceX=emptyTable ? emptyTable.x-32 : 178, traceY=emptyTable ? emptyTable.y-36 : 24;
    trayObj+=`<button type="button" class="gate-trace${activeTrace ? ' is-selected' : ''}" data-act="gate-pick-trace" data-id="traces" style="left:${traceX}px;top:${traceY}px;width:${emptyTable ? 64 : 36}px" title="다녀간 흔적 ${view.traces.length}명 · 눌러 보기" aria-label="다녀간 흔적 보기">
      ${emptyTable ? `<img src="${ART}porch-props/porch-empty-shared.png" width="36" height="36" style="left:0;top:0" alt="" draggable="false">` : ''}
      <img src="${ART}porch-props/porch-gift-shared.png" width="36" height="36" style="left:${emptyTable ? 32 : 0}px;top:0" alt="" draggable="false">
    </button>`;
  }

  // 모든 손님(쪽지 손님 + 찻자리 손님)을 y좌표 오름차순으로 정렬(아래쪽일수록 앞)
  const actorList=view.porchActors.filter(a=>a.seatKey).map(a=>({...a,pos:SEATS[a.seatKey]}));
  actorList.sort((a,b)=>a.pos.y - b.pos.y);

  let mobs='', peek='';
  for (const a of actorList) {
    const p=a.pos;
    const sheet=yardSheetOf(a.person);
    const actorData=`data-porch-actor="${h(a.key)}" data-porch-seat="${a.seatKey}" data-porch-head="${sheet ? sheet.head*2 : p.sit ? 34 : 40}"`;
    const relatedData=`data-porch-for="${h(a.key)}"`;
    let mobHtml, head;
    if (sheet) {
      // 세 의자 모두 오른쪽에 테이블이 있다. 저장 좌석 R도 좌우 반전하지 않는다.
      const row=p.sit ? SHEET.idleRow.downSide : SHEET.idleRow.down;
      const style=`left:${p.x-18}px;top:${p.y-64}px;z-index:${p.y+24};--iy:${-row*SHEET.cell}px;--fl:1`;
      mobHtml=`<button type="button" class="gate-npc" ${actorData} data-act="${a.act}" data-id="${h(a.person)}" style="${style}" title="${h(a.person)}" aria-label="${h(a.person)}"><i style="background-image:url('${YARD_SHEET_DIR}${h(sheet.file)}')"></i></button>`;
      head=p.y-sheet.head*2;
    } else {
      const col=p.sit ? (MOOD_SIT[a.mood] ?? 1) : 0;
      const row=p.sit ? 3 : 0;
      const endPos=`${-col*MOB.w}px ${-row*MOB.h}px`;
      const mobStyle=`left:${p.x-14}px;top:${p.y-MOB.h}px`;
      mobHtml=`<button type="button" class="gate-mob" ${actorData} data-act="${a.act}" data-id="${h(a.person)}" data-end="${endPos}" style="${mobStyle}" title="${h(a.person)}" aria-label="${h(a.person)}"><i style="background-position:${endPos}"></i></button>`;
      head=p.sit ? p.y-34 : p.y-40;
    }
    if (a.seatKey==='F') peek+=mobHtml;
    else mobs+=mobHtml;

    const by=head-34;
    const bub=a.rare ? 'emo-gold.png' : a.kind==='note' ? 'emo-green.png' : 'emo-cream.png';
    const [icFile, iw, ih]=MOOD_IC[a.mood] || MOOD_IC.dots;
    const icLeft=Math.floor((15 - iw) / 2)*2;
    const icTop=(2 + Math.floor((9 - ih) / 2))*2;
    ui+=`<span class="gate-emo" ${relatedData} style="left:${p.x-14}px;top:${by}px;background-image:url('${ART}porch-ui/${bub}')" aria-hidden="true"><img src="${ART}porch-ui/${icFile}.png" width="${iw*2}" height="${ih*2}" style="left:${icLeft}px;top:${icTop}px" alt=""></span>`;
    if (a.rare) {
      ui+=`<i class="gate-spark" ${relatedData} style="left:${p.x+8}px;top:${head-4}px" aria-hidden="true"></i>`;
    }

    const ny=p.clip ? p.clip+2 : p.y+2;
    const nameLabel=a.unmet ? '?' : h(a.person);
    const nameTitle=a.seatKey==='F' ? `담장 너머 · ${nameLabel}` : `${h(a.person)} · 평상 손님`;
    ui+=`<button type="button" class="gate-name${a.active ? ' is-selected' : ''}" ${relatedData} data-act="${a.act}" data-id="${h(a.person)}" style="left:${p.x}px;top:${ny}px" aria-pressed="${a.active}" aria-label="${nameTitle}" title="${nameTitle}">${nameLabel}</button>`;
  }

  const light=view.tea.propSpecs.find(p=>p?.glow);
  const glow=sc.period==='밤' && light ? `<span class="gate-glow" style="left:${light.glow[0]-light.glow[2]/2}px;top:${light.glow[1]-light.glow[2]/2}px;width:${light.glow[2]}px;height:${light.glow[2]}px" aria-hidden="true"></span>` : '';
  const wx=sc.weather==='rain' ? `<span class="gate-wx is-splash" aria-hidden="true"></span><span class="gate-wx is-rain"${sc.period==='밤' ? gradeStyle('night') : ''} aria-hidden="true"></span>`
    : sc.weather==='snow' ? '<span class="gate-wx is-snow" aria-hidden="true"></span>' : '';
  const peekBox=`<div class="gate-peek"${gradeStyle(sc.grade)}>${peek}</div>`;
  const caption=view.guests.length
    ? `${josa(view.guests[0].person,'이','가')} 대문 앞에서 기다려`
    : view.teaGuests.length
      ? `${sc.label} · 손님 ${view.teaGuests.length}명`
      : view.atPorchPlace ? sc.label : '0층 · 거처 도시에서 손님을 맞아';

  return `<section class="gate-scene" aria-label="평상">
    ${gradeFilters()}
    <div class="gate-stage" data-map="${h(sc.map)}" data-porch-save="${h(state.id)}" data-porch-turn="${state.turn}" data-porch-time="${backyardMinutes(state.clock)}">
      <div class="gate-world"${gradeStyle(sc.world)}>
        <img class="gate-map" src="${ART}porch-garden.png" width="552" height="212"${gradeStyle(sc.grade)} alt="" draggable="false">
        ${peekBox}
        <div class="gate-obj"${gradeStyle(sc.grade)}>${deco}${trayObj}${mobs}</div>
        ${glow}${wx}
      </div>
      ${ui}
      <button type="button" class="gate-board-hot" data-act="gate-focus-cork" title="나무 게시판 · 코르크판 보기" aria-label="코르크판 보기"></button>
      <span class="gate-caption" aria-hidden="true">${h(caption)}</span>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ 오른쪽 위: 코르크판

function noteWhen(note, mDay) {
  const ago=Math.max(0, (mDay ?? note.postedAt) - (note.postedAt ?? 0));
  const time=note.kind==='reply' || note.src!=='tea' ? '06:00' : SLOT_TIMES[note.postedSlot ?? 0];
  return `${ago===0 ? '오늘' : ago===1 ? '어제' : ago+'일 전'} ${time}`;
}

// 판 위에는 이름·시간과 답례 상태만. 내용은 기존 선택 동작으로 펼쳐 본다.
function noteCard(note, sel, slotIndex, mDay) {
  const slot=PIN_SLOTS[slotIndex];
  const active=sel.kind==='note' && sel.id===note.id;
  const when=noteWhen(note,mDay);
  const paper=Object.hasOwn(PAPER_ART,note.paper) ? note.paper : 'notebook';
  const [file,pw,ph,name,sw,sh]=PAPER_ART[paper];
  const sticker=`<img class="gate-sticker" src="${BOARD_ART}${name}.png" width="${sw}" height="${sh}" alt="" draggable="false">`;
  const missing=note.qty-Math.max(0,...(note.bag || []).map(item=>item.count||0));
  const state=note.kind==='reply' ? '답례 도착' : note.boxed ? '접수됨' : note.canGive ? '준비됨' : note.cat==='pet' ? '나들이 부탁' : `${Math.max(1,missing)}개 부족`;
  const tone=note.kind==='reply' || note.canGive ? 'success' : note.boxed ? 'info' : 'neutral';
  return `<button type="button" class="gate-pin-card${note.canGive ? ' is-ready' : ''}" data-pin-slot="${slotIndex}" data-note-paper="${paper}"${when.length>10?' data-long-date':''} data-act="gate-pick-note" data-id="${h(note.id)}" aria-pressed="${active}" aria-label="${h(note.from)}의 쪽지 · ${h(state)}"
    style="--pin-left:${slot.x-Math.floor(pw/2)}px;--pin-top:${slot.y}px;--pin-width:${pw}px;--pin-height:${ph}px;background-image:url('${BOARD_ART}${file}.png')">
    <span class="gate-pin-text"${handwritingAttr(note.from)}><strong class="gate-pin-from">${h(note.from)}</strong><span class="gate-pin-when">${h(when)}</span>${dsBadge({label:state,tone,className:'gate-pin-status',attrs:'data-surface="parchment"'})}</span>
    ${sticker}
  </button>`;
}

function corkboard(view, sel) {
  const cards=view.notes.slice(0,3).map((note,i)=>noteCard(note, sel, i, view.morningDay));
  for (let i=cards.length; i<3; i++) {
    cards.push(`<div class="gate-pin-empty" data-pin-slot="${i}" style="--pin-left:${PIN_SLOTS[i].x-51}px;--pin-top:${PIN_SLOTS[i].y+7}px" aria-hidden="true"><b>빈 자리</b><span>손님 몫</span><img class="gate-sticker" src="${BOARD_ART}clover.png" width="26" height="31" alt="" draggable="false"></div>`);
  }
  return `<section class="gate-cork" id="gate-cork" aria-label="요청함">
    <div class="gate-cork-board">
      <h3 class="gate-cork-title">요청함</h3>
      <img class="gate-board-decor is-bird" src="${BOARD_ART}bird.png" width="32" height="26" alt="" draggable="false">
      <img class="gate-board-decor is-star" src="${BOARD_ART}star.png" width="24" height="23" alt="" draggable="false">
      <img class="gate-board-decor is-book" src="${BOARD_ART}book.png" width="48" height="32" alt="" draggable="false">
      ${cards.join('')}
      <span class="gate-cork-count" aria-label="쪽지 ${Math.min(view.notes.length,3)}개, 최대 3개">${Math.min(view.notes.length,3)} / 3</span>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ 왼쪽 가운데: 찻상 · 평상 차림

function dishIcon(itemId) {
  const icon=itemId ? KITCHEN_ICON_BY_ITEM.get(itemId) : null;
  return icon ? `<img src="${h(icon)}" width="36" height="36" alt="" draggable="false">` : ICON_CUP;
}

function teaPanel(state, view) {
  const pct=Math.round(view.chance * 100);
  const nightNoLight=view.slotIdx===3 && !view.tea.deco?.light;
  const cap=view.tea.trayCap ?? porchTrayCap(state);
  const count=view.tea.tray.reduce((sum,item)=>sum+(item.qty || 0),0);
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';

  const trayRows=view.tea.tray.map((t,i)=>{
    const meta=t.itemId
      ? [t.label, t.tagLabel, t.fresh && t.warm ? '김 오름' : ''].filter(Boolean).join(' · ')
      : t.label;
    return itemRow(
      `<span class="gate-dish-box">${t.itemId ? dishIcon(t.itemId) : ''}</span>`,
      t.itemId ? `${h(trayName(t.name,t.quality))} ×${t.qty}` : '빈 자리',
      h(meta),
      t.itemId ? dsButton({label:'치우기',size:'sm',action:'gate-tea',id:`clear:${i}`,ariaLabel:`${t.name} 가방에 도로 넣기`,disabled:Boolean(view.block),attrs:reasonAttr(view.block)}) : '',
      {on:Boolean(t.itemId)});
  }).join('');

  const smellsHtml=Object.entries(TASTE_SHORT_LABELS).map(([k,lbl])=>{
    const v=view.smells[k] || 0;
    return `<span class="gate-smell-tag${v ? ' is-on' : ''}">${h(lbl)}${v ? ` <span class="ds-badge ds-badge--count" data-tone="accent" aria-label="세기 ${Math.min(3, v)}">${Math.min(3, v)}</span>` : ''}</span>`;
  }).join('');

  const bag=view.tea.bag.length
    ? `<ul class="gate-item-list gate-bag">${view.tea.bag.map(it=>{
        const index=view.tea.tray.findIndex(entry=>entry.itemId===it.id && entry.qty<cap);
        const slot=index>=0 ? index : view.tea.tray.findIndex(entry=>!entry.itemId);
        const max=slot===-1 ? 0 : Math.min(it.count,cap-(view.tea.tray[slot].qty || 0));
        const reason=view.block || (max<1 ? '찻상에 빈자리가 없어.' : '');
        const button={label:'올리기',size:'sm',action:'gate-tea',id:it.id,ariaLabel:`${it.name} 찻상에 올리기`,disabled:Boolean(reason),attrs:[reasonAttr(reason),slot>=0 ? `data-slot="${slot}"` : ''].join(' ')};
        const action=max>1 ? dsQtyAction({size:'sm',attrs:'data-gate-qty-row',stepper:{max,value:1,label:`${it.name} 올릴 수량`,disabled:Boolean(reason),attrs:'data-gate-qty'},button:{...button,variant:'secondary'}})
          : dsButton(button);
        return itemRow(`<span class="gate-dish-box">${dishIcon(it.id)}</span>`,h(trayName(it.name,it.quality)),`${h(it.tagLabel)} · 보유 ${it.count}개`,action);
      }).join('')}</ul>`
    : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="plate">가방에 차나 다과가 없어. 주방에서 차를 끓이거나 요리해 올려 둬.</p>';

  const decoItems=PORCH_PROPS.map(p=>{
    const slot=PORCH_DECO_SLOTS.find(s=>s.id===p.slot),current=view.tea.deco?.[p.slot],on=current===p.id;
    const action=on ? '치우기' : current ? '바꾸기' : '놓기';
    return `<button type="button" class="gate-deco" data-act="gate-prop" data-id="${h(p.id)}" aria-pressed="${on}" aria-label="${h(p.name)} · ${action}" title="${h(p.note)}"${off}>
      <span class="gate-deco-view" data-mount="${h(p.mount)}"><img src="${ART}porch-props/${h(p.file)}" width="${p.w}" height="${p.h}" alt="" draggable="false"></span>
      <span class="gate-deco-label"><b>${h(p.name)}</b><small>${on ? '배치됨' : action}</small></span>
      <span class="gate-deco-detail">${h(slot.label)}<br>${h(p.fx)}</span>
    </button>`;
  }).join('');

  return `<section class="gate-panel gate-tea" aria-label="찻상 · 평상 차림">${disclosure('tray','찻상 · 평상 차림',`
    <div class="gate-block">
      ${label('다과 세 자리', `한 자리 ${cap}개까지`)}
      <ul class="gate-item-list">${trayRows}</ul>
      <p class="gate-panel-meta">손님이 먹은 다과는 한 개씩 줄어들어. 치운 다과는 가방으로 돌아와.</p>
    </div>
    ${disclosure('tray-bag','가방에서 다과 올리기',bag,{hint:`${view.tea.bag.length}종`})}
    ${disclosure('tray-deco','꾸미기',`<div class="gate-deco-grid">${decoItems}</div>`,{hint:`${PORCH_DECO_SLOTS.length}자리`})}
    ${disclosure('tray-scent','방문 확률과 끌림',`<div class="gate-acts">${chip(`끌림 ${view.attraction}`)}${chip(nightNoLight ? '밤에는 불빛 필요' : `다음 판정 ${view.nextSlotLabel} · ${pct}%`,nightNoLight ? 'warn' : 'point')}</div>
      <p class="gate-panel-meta">${view.slotVisitorArrived ? '이번 시간대에는 손님이 다녀갔어.' : '차림이 취향과 겹치면 손님이 들를 가능성이 높아.'}</p>
      <div class="gate-smells">${smellsHtml}</div>`)}
  `,{className:'gate-tray-disclosure',hint:`다과 ${count}개`})}</section>`;
}

// ------------------------------------------------------------------ 오른쪽 가운데: 손님 · 흔적 · 펼친 쪽지

function memoSheet(person, paper, text, stamp='') {
  return `<div class="gate-sheet" data-paper="${h(paper)}">
    <i class="gate-tape" aria-hidden="true"></i>
    ${stamp}
    <p class="gate-hand"${handwritingAttr(person)}><span class="hand-prose">${h(text)}</span></p>
  </div>`;
}

function guestSwitcher(view, sel, compact=false) {
  const tabs=[];
  const guestButton=(kind,id,title,description,pressed)=>dsButton({
    action:`gate-pick-${kind}`,id,ariaLabel:`${title} · ${description}`,size:'sm',variant:'secondary',pressed,
    label:title,attrs:`title="${h(description)}"`,
  });
  for (const g of view.guests) {
    const on=sel.kind==='guest' && sel.id===g.person;
    tabs.push(guestButton('guest',g.person,g.person,'대문 · 쪽지 손님',on));
  }
  for (const g of view.teaGuests) {
    const on=sel.kind==='tea' && sel.id===g.person;
    const title=g.unmet && g.seat==='F' ? '???' : g.person;
    const sub=g.rare ? '대문 앞 · 귀한 손님' : `${g.seatLabel} · ${g.first ? '처음' : '또 옴'}`;
    tabs.push(guestButton('tea',g.person,title,sub,on));
  }
  if (view.traces.length) {
    const on=sel.kind==='trace';
    tabs.push(guestButton('trace','traces','다녀간 흔적',`${view.traces.length}명`,on));
  }
  if (tabs.length <= (compact ? 0 : 1)) return '';
  return `<div class="gate-gtabs${compact ? ' gate-quick-guests' : ''}" role="group" aria-label="평상 손님 선택">${tabs.join('')}</div>`;
}

function guestPanel(view, guest, sel) {
  const reason=view.block || (!view.atPorchPlace ? '0층이나 거처 도시에서만 맞이할 수 있어.' : '');
  const days=Number.isInteger(guest.daysLeft) ? ` · ${guest.daysLeft}일 더 기다림` : '';
  const memo=guest.entry?.reply || '';
  return `<section class="gate-panel gate-letter" aria-label="평상 손님">
    ${guestSwitcher(view, sel)}
    ${panelHead(`${h(guest.person)} · 쪽지 손님`, `쪽지를 주고받은 이웃${days}`, chip('평상 방문','point'))}
    ${porchDialogue(guest.dialogue,{person:guest.person,action:'gate-visit',blocked:reason,greet:true})}
    ${guest.dialogue?.reply ? '' : '<p class="gate-panel-meta">인사를 나누면 트인 사이가 돼.</p>'}
    ${memo ? disclosure(`visit-${guest.person}`,'지난 답례 쪽지',memoSheet(guest.person,guest.entry?.paper || 'notebook',memo)) : ''}
  </section>`;
}

function teaGuestPanel(view, gst, sel, state) {
  const reason=view.block || (!view.atPorchPlace ? '0층이나 거처 도시에서만 직접 맞이할 수 있어.' : '');
  if (gst.rare) {
    const special=porchSpecialView(state,gst.person);
    if (['보리 영감','소해'].includes(gst.person)) return `<section class="gate-panel gate-letter" aria-label="평상 특별 손님">
      ${guestSwitcher(view,sel)}
      ${panelHead(h(gst.person),h(special?.title || '이번 시간대 방문이 끝났어'),chip('귀한 손님','warn'))}
      ${special ? porchSpecialControls(special,reason) : ''}
    </section>`;
    const dotom=gst.person==='도톰', shopId=dotom ? 'dotom' : 'mago';
    const shopName=dotom ? '도톰의 식재료 좌판' : '마고의 짐수레';
    const stockText=dotom ? '다른 마을의 요리 식재료 12종을 랜덤으로 가져와. 품목마다 10개씩 현지 정가로 팔아.' : '명품·특주 장비와 상급 마력석을 살 수 있어. 각 물품은 1개 한정이야.';
    return `<section class="gate-panel gate-letter" aria-label="평상 손님">
      ${guestSwitcher(view, sel)}
      ${panelHead(`${h(gst.person)} · 귀한 손님`, '다과와 장식이 풍성할 때 가끔 들르는 떠돌이 상인', chip('귀한 손님','warn'))}
      <p class="gate-say">“${h(gst.ex)}”</p>
      <p class="gate-text">상점의 「${h(shopName)}」에서 구경해 봐. ${stockText} 다음 시간대가 되면 ${h(gst.person)}${dotom ? '이' : '가'} 길을 떠나.</p>
      <div class="gate-acts">${dsButton({label:`${shopName} 구경하기`,variant:'primary',action:'open-panel',id:'field',disabled:Boolean(view.block),attrs:`data-field-tab="shop" data-shop-id="${shopId}" ${reasonAttr(view.block)}`})}</div>
    </section>`;
  }

  const aff=gst.affinity || {stage:'얼굴만 아는 사이', score:0};
  const badges=chip(gst.badge, gst.first ? 'warn' : 'point')
    + chip(`${aff.stage} · ${aff.score}`)
    + (gst.hasLetter ? chip('계기 편지','ok') : '')
    + (gst.stayLabel ? chip(h(gst.stayLabel)) : '');

  let share='';
  if (gst.done?.share) {
    const sh=gst.done.share;
    share=`<div class="gate-step">
      <div class="gate-step-head"><b>다과 나눔</b>${chip(sh.label, sh.bad ? 'sub' : 'ok')}${sh.rev ? chip(`취향 · ${sh.rev}`,'warn') : ''}</div>
      <p class="gate-step-line">${h(sh.item)} · “${h(sh.line)}”</p>
      ${rewardList(sh.rewards,{received:true})}
    </div>`;
  } else {
    const rows=(gst.shareOptions || []).map(t=>{
      const blocked=reason || t.reason || '';
      const button=dsButton({label:'1개 나누기',size:'sm',action:'gate-share',id:gst.person,ariaLabel:`${t.name} 1개 나누기`,
        disabled:Boolean(blocked),attrs:`data-slot="${t.idx}" ${reasonAttr(blocked)}`});
      return `<li class="gate-offer"><div class="gate-offer-head"><b>${h(trayName(t.name,t.quality))}</b><span class="gate-panel-meta ds-num">찻상 ${h(t.qty)}개</span></div>
        ${rewardList(t.rewards)}${blocked && !reason ? `<p class="gate-panel-meta">${h(blocked)}</p>` : ''}<div class="gate-acts">${button}</div></li>`;
    });
    share=`<div class="gate-step">
      <div class="gate-step-head"><b>다과 나누기</b></div>
      ${rows.length ? `<ul class="gate-offers">${rows.join('')}</ul><p class="gate-panel-meta">직접 대접하지 않아도 손님이 다과를 먹으면 같은 답례를 남겨.</p>` :
        '<p class="gate-panel-meta">찻상에 다과를 올려 두면 나눌 수 있어.</p>'}
    </div>`;
  }

  let favor='';
  if (gst.done?.favor) {
    const fv=gst.done.favor;
    favor=`<div class="gate-step">
      <div class="gate-step-head"><b>짧은 부탁</b>${chip('부탁을 들어줌','ok')}</div>
      <p class="gate-step-line">${h(fv.line)}</p>
      ${rewardList(fv.rewards,{received:true})}
      ${fv.gift ? `<p class="gate-panel-meta">방명록에 남음 · ${h(fv.gift)}</p>` : ''}
    </div>`;
  } else {
    const f=gst.favor;
    const choose=(choice,label)=>dsButton({label,size:'sm',action:'gate-favor',id:gst.person,disabled:Boolean(reason),
      attrs:`data-choice="${h(choice)}" ${reasonAttr(reason)}`});
    const options=f.needCat
      ? f.bag?.length ? f.bag.map(item=>`<li class="gate-offer"><div class="gate-offer-head"><b>${h(item.name)}</b><span class="gate-panel-meta ds-num">가방 ${item.count}개 → ${item.count-1}개</span></div>
        ${rewardList(item.rewards)}<div class="gate-acts">${choose(item.id,`${item.name} 1개 건네기`)}</div></li>`).join('') : ''
      : (f.pick || []).map(choice=>choose(choice,choice)).join('');
    favor=`<div class="gate-step">
      <div class="gate-step-head"><b>짧은 부탁</b></div>
      <p class="gate-step-line">“${h(f.q)}”</p>
      ${!options ? `<p class="gate-panel-meta">가방에 ${h(f.needLabel)}이(가) 없어.</p>` : f.needCat ? `<ul class="gate-offers">${options}</ul>` : `<div class="gate-acts">${options}</div>`}
    </div>`;
  }

  return `<section class="gate-panel gate-letter" aria-label="평상 찻자리 손님">
    ${guestSwitcher(view, sel)}
    ${panelHead(h(gst.person), `${gst.seatLabel} · 좋아하는 때: ${gst.favoriteSlotLabel}`, badges)}
    ${porchDialogue(gst.dialogue,{person:gst.person,action:'gate-talk',blocked:reason}) || `<p class="gate-say">“${h(gst.ex)}”</p>`}
    <div class="gate-steps">${share}${favor}</div>
  </section>`;
}

function tracePanel(view, sel) {
  const rows=view.traces.map(tr=>`<li class="gate-person-row">
    <div class="gate-person-top">
      <b>${h(tr.person)}</b>
      ${chip('다녀감','sub')}
      ${tr.slotLabel ? `<span class="gate-person-stage">${h(tr.slotLabel)}</span>` : ''}
    </div>
    <p class="gate-panel-meta">${tr.ate ? `${h(josa(tr.ate,'을','를'))} 먹고 갔어.` : '평상에서 잠시 쉬고 갔어.'}</p>
    ${rewardList(tr.rewards,{received:true})}
  </li>`).join('');
  return `<section class="gate-panel gate-letter" aria-label="다녀간 흔적">
    ${guestSwitcher(view, sel)}
    ${panelHead('다녀간 흔적', '손님이 다녀간 자리', chip(`${view.traces.length}명`))}
    <ul class="gate-people-list">${rows}</ul>
    <div class="gate-block is-foot">
      <div class="gate-acts">
        ${dsButton({label:'흔적 거두기',size:'sm',action:'gate-clear-traces',disabled:Boolean(view.block),attrs:reasonAttr(view.block)})}
      </div>
    </div>
  </section>`;
}

function replyPanel(note,archived=false) {
  return `<section class="gate-panel gate-letter" aria-label="답례 쪽지">
    ${panelHead(`${h(note.from)}의 답례`, note.repeated ? '또 부탁' : '첫 부탁', chip(archived ? '간직한 쪽지' : '답례 도착','ok'))}
    ${memoSheet(note.from, note.paper, note.body, '<span class="gate-stamp is-reply">답례</span>')}
    ${note.givenItem ? `<p class="gate-panel-meta">건넨 물건 · ${h(note.givenItem)}</p>` : ''}
    ${rewardList(note.rewards,{received:true,fallback:note.rewardName ? `${note.rewardName} 1개` : ''})}
    ${note.tasteLabel || note.revealRel ? `<div class="gate-facts">
      ${note.tasteLabel ? `<p><span>알아낸 취향</span> <b>${h(note.tasteLabel)}</b></p>` : ''}
      ${note.revealRel ? `<p><span>알아낸 인연</span> <b>${h(note.revealRel.with)}</b> <span>· ${h(note.revealRel.note)}</span></p>` : ''}
    </div>` : ''}
    ${archived ? '' : `<div class="gate-acts">${dsButton({label:'쪽지 간직하기',size:'sm',action:'gate-dismiss',id:note.id,variant:'primary'})}</div>`}
  </section>`;
}

function requestPanel(view, note) {
  const needText=note.cat==='pet' ? '멍냥이 하루 나들이' : `${note.catLabel} ${note.qty}개`;
  const badge=note.kind==='again' ? chip('또 부탁','point')
    : note.src==='tea' ? chip('찻자리에서 남김','warn')
    : note.cold ? chip('서먹한 사이 · 첫 부탁','sub')
    : chip('첫 부탁','point');
  const aff=note.affinity || {};
  const meta=[aff.stage, note.daysLeft!==null ? `${note.daysLeft}일 남음` : ''].filter(Boolean).join(' · ');
  const wish=note.wishLabel
    ? `<p class="gate-panel-meta">더 반가운 물건 · ${h(note.wishLabel)}</p>`
    : '';

  let action='';
  if (note.boxed) {
    const pet=note.boxed.itemId.startsWith('pet:');
    const itemLabel=note.boxed.name || (pet ? '멍냥이 나들이 약속' : gateItemName(note.boxed.itemId));
    const leftText=note.settleLeft!==null ? `아침 6시까지 약 ${span(note.settleLeft)}` : '다음 아침 6시 전달';
    action=`<div class="gate-offer"><div class="gate-offer-head"><b>${h(itemLabel)}${pet ? '' : ` ${note.qty}개`}</b>${chip('접수됨','sub')}</div>
      ${rewardList(note.boxed.rewards,{eta:'다음 아침 6시'})}
      <div class="gate-acts">${dsButton({label:'도로 꺼내기',size:'sm',action:'gate-take',id:note.id,disabled:Boolean(view.block),attrs:reasonAttr(view.block)})}
      <span class="gate-panel-meta">${h(leftText)}</span></div></div>`;
  } else if (note.bag.length) {
    const sorted=[...note.bag].sort((a,b)=>Number(Boolean(b.isWish))-Number(Boolean(a.isWish)) || (b.count || 0)-(a.count || 0));
    const preferred=sorted.find(it=>it.isPet || it.count>=note.qty) || sorted[0];
    const row=(it,recommended=false)=>{
      const enough=it.isPet || it.count >= note.qty;
      const reason=view.block || (!enough ? `${note.qty-it.count}개 더 필요해.` : '');
      const btnText=it.isPet ? '하루 맡기기' : `${note.qty}개 넣기`;
      const sub=it.isPet ? `${it.sub} · 나들이 뒤 돌아옴` : enough ? `가방 ${it.count}개 → ${it.count-note.qty}개` : `가방 ${it.count}개 · ${note.qty-it.count}개 부족`;
      const btn=dsButton({label:btnText,size:'sm',action:'gate-put',id:note.id,ariaLabel:`${it.name} ${btnText}`,
        variant:recommended ? 'primary' : 'secondary',disabled:Boolean(reason),attrs:`data-item="${h(it.id)}" ${reasonAttr(reason)}`});
      return `<li class="gate-offer">
        ${label(it.isPet ? it.name : `${trayName(it.name,it.quality)} ${note.qty}개`,sub)}
        ${enough ? rewardList(it.rewards,{eta:'다음 아침 6시'}) : ''}
        <div class="gate-acts">${btn}${recommended && enough ? '<span class="gate-panel-meta">아침 6시 전까지 회수 가능</span>' : ''}</div>
      </li>`;
    };
    const others=sorted.filter(it=>it!==preferred);
    action=`<ul class="gate-offers">${row(preferred,true)}</ul>${others.length
      ? disclosure(`request-${note.id}`,'다른 물건',`<ul class="gate-offers">${others.map(it=>row(it)).join('')}</ul>`,{hint:`${others.length}종`}) : ''}`;
  } else {
    action=`${label('가방에서 넣기')}<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="shelf">지금 가방에 맞는 ${h(note.catLabel)}이(가) 없어. 텃밭 · 목장 · 주방 · 연구실에서 마련해 넣어 줘.</p>`;
  }

  return `<section class="gate-panel gate-letter" aria-label="펼친 쪽지">
    ${panelHead(`${h(note.from)}의 쪽지`, meta, badge)}
    ${memoSheet(note.from, note.paper, note.body, note.boxed ? '<span class="gate-stamp is-box">접수</span>' : '')}
    <div class="gate-block">
      <div class="gate-strip">
        ${catIcon(note.cat)}<span class="gate-strip-label">부탁한 물건</span><b class="gate-strip-need">${h(needText)}</b>
      </div>
      ${wish}
    </div>
    <div class="gate-block is-foot">${action}</div>
  </section>`;
}

function letterPanel(view, sel, state) {
  if (sel.kind==='guest') {
    const guest=view.guests.find(g=>g.person===sel.id);
    if (guest) return guestPanel(view, guest, sel);
    const answered=view.visitReplies?.find(g=>g.person===sel.id);
    if (answered) return guestPanel(view, answered, sel);
  }
  if (sel.kind==='tea') {
    const gst=view.teaGuests.find(g=>g.person===sel.id);
    if (gst) return teaGuestPanel(view, gst, sel, state);
  }
  if (sel.kind==='trace' && view.traces.length) {
    return tracePanel(view, sel);
  }
  if (sel.kind==='note') {
    const note=view.notes.find(n=>n.id===sel.id);
    if (note) return note.kind==='reply' ? replyPanel(note) : requestPanel(view, note);
  }
  if (sel.kind==='reply') {
    const note=view.replies?.find(n=>n.id===sel.id);
    if (note) return replyPanel(note,true);
  }
  return `<section class="gate-panel gate-letter" aria-label="펼친 쪽지">
    ${panelHead('손님 · 펼친 쪽지', '평상 손님이나 코르크판 쪽지를 누르면 여기에 펼쳐져')}
    <div class="ds-empty ds-empty--compact gate-empty-card" data-empty-art="mailbox">
      <strong>지금 펼쳐 볼 쪽지나 손님이 없어</strong>
      <p>왼쪽 찻상에 다과와 장식을 차려 두면 시간대가 바뀔 때 이웃이 들러. 아침 6시에는 부탁 쪽지도 꽂혀.</p>
    </div>
  </section>`;
}

// ------------------------------------------------------------------ 아래: 방명록 · 인연 · 일지

function bondsPanel(view, sel) {
  const bookCells=view.book.map(b=>{
    const cls=b.met ? 'is-met' : b.traced ? 'is-trace' : 'is-unseen';
    const title=b.met || b.traced
      ? `${b.person} · 방문 ${b.visits}회${b.slots.length ? ` (${b.slots.join('·')})` : ''}${b.liked.length ? ` · 좋아한 다과: ${b.liked.join(', ')}` : ''}`
      : `미방문 · 좋아하는 시간대: ${b.favoriteSlotLabel}?`;
    return `<span class="gate-book-cell ${cls}" title="${h(title)}"><b>${b.met || b.traced ? h(b.person) : '?'}</b><small>${b.met || b.traced ? `${b.visits}회` : h(b.favoriteSlotLabel)+'?'}</small></span>`;
  }).join('');

  const people=view.people.length
    ? `<ul class="gate-people-list">${view.people.map(p=>`<li class="gate-person-row">
      <div class="gate-person-top">
        <b>${h(p.person)}</b>
        ${chip(p.stepLabel, p.openBond ? 'ok' : p.step===3 ? 'point' : '')}
        <span class="gate-person-stage">${h(p.stage)} · ${p.score}</span>
      </div>
      ${p.tasteLabel || p.rel ? `<div class="gate-person-meta">
        ${p.tasteLabel ? `<span class="gate-taste-tag">${dsIcon('heart-filled', {size:'xs'})} ${h(p.tasteLabel)}</span>` : ''}
        ${p.rel ? `<span>인연 · ${h(p.rel.with)}</span>` : ''}
      </div>` : ''}
    </li>`).join('')}</ul>`
    : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="mailbox">아직 쪽지를 주고받은 이웃이 없어.</p>';
  const logs=view.log.length
    ? `<ul class="gate-log-list">${view.log.slice(0,8).map(l=>`<li>${h(l)}</li>`).join('')}</ul>`
    : '<p class="ds-empty ds-empty--compact yard-empty" data-empty-art="ledger">평상 기록이 아직 없어.</p>';
  const greetings=(view.missedGreetings || []).map(({person,dialogue})=>disclosure(
    `greeting-${dialogue.visitKey}`,`${person}의 인사`,
    porchDialogue(dialogue,{person,action:'gate-reply-greeting',blocked:view.block}),
  )).join('');
  const replyRows=(view.replies || []).map(note=>`<li class="gate-offer-head">
    <b>${h(note.from)}${note.repeated ? ' · 또 부탁' : ''}</b>
    ${dsButton({label:'쪽지 다시 읽기',ariaLabel:`${note.from}의 답례 쪽지 다시 읽기`,variant:'secondary',size:'sm',action:'gate-pick-reply',id:note.id,pressed:sel.kind==='reply' && sel.id===note.id})}
  </li>`).join('');
  return `<section class="gate-panel gate-bonds" aria-label="방명록 · 인연 · 일지">
    <div class="gate-panel-title"><b>방명록 · 인연 · 일지</b><span class="gate-panel-meta">다녀간 손님 ${view.bookMetCount}/${view.book.length}명 · 쪽지 이웃 ${view.people.length}명</span></div>
    ${greetings ? `<div class="gate-block">${label('남긴 인사')}${greetings}</div>` : ''}
    <div class="gate-block">
      ${label(`평상 방명록 (${view.bookMetCount}/${view.book.length})`, '직접 만난 손님은 밝게 · 흔적만 남긴 손님은 흐리게')}
      <div class="gate-book-grid">${bookCells}</div>
    </div>
    <div class="gate-bonds-grid">
      <div class="gate-block">${label('주고받은 이웃')}${people}</div>
      <div class="gate-block">${label('최근 평상 일지')}${logs}</div>
    </div>
    ${replyRows ? disclosure('archived-replies','간직한 답례 쪽지',`<ul class="gate-offers">${replyRows}</ul>`,{hint:`${view.replies.length}장`}) : ''}
  </section>`;
}

export function gateView(state, {pick=null}={}) {
  const view=gateNotesView(state);
  const sel=resolveSelection(view, pick);
  view.porchActors=porchActors(view,sel,state);
  const seats=new Map(view.porchActors.filter(a=>a.kind==='tea').map(a=>[a.person,a.seatKey]));
  view.teaGuests=view.teaGuests.map(g=>({...g,seatLabel:SEATS[seats.get(g.person)]?.label || '대문 대기'}));
  return `<div class="yard-room yard-gate">
    ${statusBar(view)}
    ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
    <div class="gate-layout">
      <div class="gate-col">
        ${porchStage(view, sel, state)}
        ${guestSwitcher(view, sel, true)}
        ${teaPanel(state, view)}
      </div>
      <div class="gate-col">
        ${corkboard(view, sel)}
        <div class="gate-details" tabindex="-1">
          <div class="gate-detail-return">${dsButton({label:'선택한 자리로 돌아가기',icon:'arrow-left',variant:'ghost',size:'sm',action:'gate-back-to-selection'})}</div>
          ${letterPanel(view, sel, state)}
        </div>
      </div>
    </div>
    ${bondsPanel(view, sel)}
  </div>`;
}
