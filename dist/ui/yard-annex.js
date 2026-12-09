// 뒤뜰 8번째 갈피 「별채」 화면 (B안 확정).
// 연인 · 약혼자 · 부부 관계일 때만 탭이 열린다. 우측 카드는 얼굴 썸네일 없이 이름과 배지만 표시한다.
// 맵(552×336) 1× 원본 · 소품 5슬롯 1×(24×24px) · 멍냥이 방석 2×(64×64px) · 뒤뜰 스프라이트 2×(96×96px) 또는 이름 말풍선.
import {escapeHTML as h} from './shared.js';
import {catSprite} from './cats.js';
import {catRoster} from '../game/cats.js';
import {ANNEX_MEMO_MAX_LEN,ANNEX_ROUTINES,annexViewData} from '../game/annex.js';

const ART = './assets/yard/';
const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

// 별채를 열 때마다 보유 고양이(없으면 강아지) 중 한 마리를 무작위로 골라 방석에 눕힌다.
let annexPetPick = {slot:null, id:null, lastId:null};
export function resetAnnexPetPreview() {
  annexPetPick = {slot:null, id:null, lastId:annexPetPick.id || annexPetPick.lastId};
}
function pickAnnexPet(state, fallbackPet) {
  const owned=catRoster(state).filter(r=>r.owned);
  if (!owned.length) return fallbackPet || null;
  const cats=owned.filter(r=>r.species==='cat');
  const pool=cats.length ? cats : owned;
  const slot=state?.id ?? '';
  if (annexPetPick.slot===slot && annexPetPick.id) {
    const kept=pool.find(p=>p.id===annexPetPick.id);
    if (kept) return kept;
  }
  const choices=pool.length > 1 && annexPetPick.lastId
    ? pool.filter(p=>p.id!==annexPetPick.lastId)
    : pool;
  const picked=choices[Math.floor(Math.random()*choices.length)] || pool[0];
  annexPetPick={slot, id:picked.id, lastId:picked.id};
  return picked;
}

function annexStage(state, view, {decorMode, activeSlot}) {
  const propsHtml=view.slots.map(slot=>{
    if (!slot.prop) return '';
    return `<img class="annex-prop${slot.shadow ? ' has-shadow' : ''}" src="${ART}annex-decor/${h(slot.prop.file)}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.prop.name)}" title="${h(slot.label+' · '+slot.prop.name)}" draggable="false">`;
  }).join('');

  const pinsHtml=decorMode ? view.slots.map(slot=>{
    const sel=slot.id===activeSlot;
    return `<button type="button" class="annex-slot-pin${sel ? ' is-selected' : ''}${slot.prop ? ' is-filled' : ''}" data-act="annex-slot" data-id="${h(slot.id)}" style="left:${slot.x}px;top:${slot.y-12}px" aria-pressed="${sel}" title="${h(slot.label+(slot.prop ? ' · '+slot.prop.name : ' · 비어 있음'))}">
      <span>${slot.prop ? '✦' : '+'}</span><em>${h(slot.label)}</em>
    </button>`;
  }).join('') : '';

  // 스프라이트가 등록된 연인과 내 캐릭터는 yard-people.js가 직접 걷고 상호작용하도록 그린다.
  // 스프라이트가 없는 연인만 얼굴 이미지 없이 픽셀 이름 말풍선으로 표시한다.
  const partnerBubbleHtml=!view.partner.sprite
    ? `<span class="gate-bubble annex-name-bubble" style="left:380px;top:186px" aria-label="${h(view.partner.name)}"><span class="gate-bubble-name">${h(view.partner.name)}</span><span class="gate-bubble-heart" aria-hidden="true">♥</span></span>`
    : '';

  const pet=pickAnnexPet(state, view.pet);
  // 방석 정중앙(y:192..222)에 쏙 들어가도록 top:178px로 배치. yard-duty-cat 클래스로 캐릭터가 다가가 쓰다듬기 상호작용도 한다.
  const petHtml=pet
    ? `<span class="annex-pet yard-duty-cat" data-pet-id="${h(pet.id)}" data-duty="annex" style="left:458px;top:178px" title="${h(pet.name)}">${catSprite(pet.sheet,{size:32,pose:'sleep',dir:0})}</span>`
    : '';

  return `<section class="cat-nest yard-field annex-scene" aria-label="별채">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage annex-stage" data-annex-partner="${h(view.partner.name)}" style="background-image:url('${ART}${h(view.tod.file)}')">
        ${propsHtml}
        ${partnerBubbleHtml}
        ${petHtml}
        ${pinsHtml}
        <span class="cat-nest-note" aria-hidden="true">${h(decorMode ? '자리 핀을 눌러 소품을 고르세요' : view.tod.label)}</span>
      </div>
    </div>
  </section>`;
}

function footprintBox(view) {
  const tokensHtml=view.tokens.length
    ? `<div class="annex-token-strip">${view.tokens.map(t=>`<span class="yard-chip" data-tone="point">★ ${h(t.label)} · ${h(t.day)}일차</span>`).join('')}</div>`
    : '';
  const recent=view.memories.slice(0,3);
  const listHtml=recent.length
    ? `<ul class="gate-log-list">${recent.map(m=>`<li><b>${m.day}일차</b> · ${h(m.text)}</li>`).join('')}</ul>`
    : '<p class="yard-empty">오늘의 시간을 함께 보내면 이곳에 둘만의 발자취가 쌓인다.</p>';
  return `<section class="yard-block annex-foot-box" aria-label="둘만의 발자취">
    <h3 class="yard-head">둘만의 발자취 ${chip('D+'+view.partner.daysTogether,'point')}<span class="yard-status-gap"></span><span class="yard-head-note">일상 누적 ${view.routineCount}회</span></h3>
    ${tokensHtml}
    ${listHtml}
  </section>`;
}

function todayPanel(view) {
  const block=view.block;
  const done=view.routineDoneToday;
  const cards=ANNEX_ROUTINES.map(r=>{
    const isScene=r.id==='scene';
    const disabled=isScene
      ? Boolean(block) || !view.atAnnexPlace
      : Boolean(block) || done;
    const reason=block
      || (isScene && !view.atAnnexPlace ? '0층이나 거처 도시에서만 별채 장면을 열 수 있어.' : '')
      || (!isScene && done ? '오늘의 별채 일상은 이미 마쳤어.' : '');
    const picked=done && view.lastRoutineId===r.id;
    const act=isScene ? 'annex-scene' : 'annex-routine';
    const btnLabel=isScene ? '장면 열기' : (picked ? '오늘 완료' : '함께하기');
    return `<li class="annex-routine-card${picked ? ' is-done' : ''}">
      <div class="annex-routine-body">
        <div class="annex-routine-top"><b>${h(r.label)}</b><small>${h(r.sub)}</small></div>
        <p>${h(r.desc)}</p>
      </div>
      <button type="button" class="cat-btn is-mini${isScene || !done ? ' is-primary' : ''}" data-act="${act}" data-id="${h(r.id)}"${disabled ? ` disabled title="${h(reason)}"` : ''}><span>${btnLabel}</span></button>
    </li>`;
  }).join('');

  return `<div class="annex-today-panel">
    <p class="gate-focus-lead">${done ? '오늘의 별채 일상을 이미 나누었다. 원하면 언제든 둘만의 장면으로 이어갈 수 있다.' : '하루에 한 번, 둘만의 조용한 시간을 골라 보낼 수 있다. (호감 +2 · 하루 한도 안 · 벌칙 없음)'}</p>
    <ul class="annex-routine-list">${cards}</ul>
  </div>`;
}

function decorPanel(view, activeSlot) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const slot=view.slots.find(s=>s.id===activeSlot) || view.slots[0];

  const slotBtns=view.slots.map(s=>`<button type="button" class="annex-slot-tab${s.id===slot.id ? ' is-selected' : ''}" data-act="annex-slot" data-id="${h(s.id)}" aria-pressed="${s.id===slot.id}">
    <b>${h(s.label)}</b><small>${s.prop ? h(s.prop.name) : '비어 있음'}</small>
  </button>`).join('');

  const propCards=view.props.map(p=>{
    const here=slot.propId===p.id;
    const elsewhere=p.placedIn && p.placedIn!==slot.id;
    const dis=Boolean(view.block) || !p.unlocked;
    const title=view.block || (!p.unlocked ? p.unlockLabel : p.note);
    return `<button type="button" class="annex-prop-btn${here ? ' is-selected' : ''}${p.unlocked ? '' : ' is-locked'}" data-act="annex-place" data-id="${h(slot.id)}" data-prop="${here ? '' : h(p.id)}" aria-pressed="${here}"${dis ? ` disabled title="${h(title)}"` : ` title="${h(title)}"`}>
      <img src="${ART}annex-decor/${h(p.file)}" width="24" height="24" alt="" draggable="false">
      <span>
        <b>${h(p.name)}</b>
        <small>${!p.unlocked ? h(p.unlockLabel) : here ? '이 자리에 놓임 · 눌러서 비우기' : elsewhere ? '다른 자리에서 옮기기' : '놓기'}</small>
      </span>
    </button>`;
  }).join('');

  return `<div class="annex-decor-panel">
    <div class="annex-slot-bar" role="group" aria-label="꾸미기 자리">${slotBtns}</div>
    <div class="annex-slot-head">
      <span><b>${h(slot.label)}</b> · ${h(slot.hint)}</span>
      ${slot.prop ? `<button type="button" class="cat-btn is-mini" data-act="annex-place" data-id="${h(slot.id)}" data-prop=""${off}><span>비우기</span></button>` : ''}
    </div>
    <div class="annex-prop-grid">${propCards}</div>
  </div>`;
}

function memoryPanel(view) {
  const tokens=view.tokens.length
    ? `<div class="annex-token-strip">${view.tokens.map(t=>`<span class="yard-chip" data-tone="point">★ ${h(t.label)} · ${h(t.itemName)} (${t.day}일차)</span>`).join('')}</div>`
    : '<p class="yard-empty">선물 증표가 쌓이면 이곳에 함께 기록된다.</p>';

  const rows=view.memories.length
    ? `<ul class="annex-memory-list">${view.memories.map(m=>`<li><span class="annex-mem-day dossier-mono">${m.day}일차</span><span>${h(m.text)}</span></li>`).join('')}</ul>`
    : '<p class="yard-empty">아직 기억 서랍이 비어 있다.</p>';

  return `<div class="annex-memory-panel">
    <h4 class="gate-subhead">주고받은 증표</h4>
    ${tokens}
    <div class="annex-memo-form" data-annex-memo-form>
      <input type="text" name="annex-memo" maxlength="${ANNEX_MEMO_MAX_LEN}" placeholder="둘만의 짧은 한 줄을 기억 서랍에 남긴다…" aria-label="기억 서랍 한 줄 메모">
      <button type="button" class="cat-btn is-mini is-primary" data-act="annex-memo"><span>남기기</span></button>
    </div>
    <h4 class="gate-subhead">기억 서랍 ${chip(view.memories.length+'줄')}</h4>
    ${rows}
  </div>`;
}

export function annexView(state, {sub='today', slot='crate', decorMode=false}={}) {
  const view=annexViewData(state);
  if (!view.open) {
    return `<div class="yard-room"><p class="yard-notice">연인 이상의 인연이 맺어진 뒤에 별채가 열린다.</p></div>`;
  }
  const activeSub=['today','decor','memory'].includes(sub) ? sub : 'today';
  const activeSlot=view.slots.some(s=>s.id===slot) ? slot : view.slots[0].id;
  const showPins=Boolean(decorMode) || activeSub==='decor';

  const partnerSwitch=view.partners.length > 1
    ? `<span class="annex-switch" role="group" aria-label="함께할 연인">${view.partners.map(p=>`<button type="button" class="cat-btn is-mini${p.name===view.partner.name ? ' is-primary' : ''}" data-act="annex-partner" data-id="${h(p.name)}"><span>${h(p.name)}</span></button>`).join('')}</span>`
    : '';

  const subTabs=[
    ['today','오늘의 시간'],
    ['decor','방 꾸미기'],
    ['memory','기억 서랍'+(view.memories.length ? ` ${view.memories.length}` : '')],
  ].map(([id,label])=>`<button type="button" class="yard-pet-subtab" role="tab" data-act="annex-sub" data-id="${id}" aria-selected="${id===activeSub}">${h(label)}</button>`).join('');

  const rightBody=activeSub==='decor' ? decorPanel(view, activeSlot)
    : activeSub==='memory' ? memoryPanel(view)
    : todayPanel(view);

  return `<div class="yard-room yard-annex">
    <div class="yard-status annex-status-bar">
      <strong class="annex-status-name">${h(view.partner.name)}</strong>
      ${chip('♥ '+view.partner.stage,'point')}
      ${chip('D+'+view.partner.daysTogether,'sub')}
      ${chip(view.tod.label)}
      ${partnerSwitch}
      <span class="yard-status-gap"></span>
      <button type="button" class="cat-btn is-mini${showPins ? ' is-primary' : ''}" data-act="annex-decor-toggle" aria-pressed="${showPins}"><span>${showPins ? '꾸미기 완료' : '꾸미기 모드'}</span></button>
    </div>
    <div class="yard-pane is-pet-layout is-annex-layout">
      ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
      <div class="yard-pet-left">
        ${annexStage(state, view, {decorMode:showPins, activeSlot})}
        ${footprintBox(view)}
      </div>
      <div class="yard-pet-right">
        <section class="yard-pet-subpanel annex-right-panel" aria-label="별채">
          <!-- 사용자 결정: 얼굴 썸네일 없이 캐릭터 이름과 배지만 표시 -->
          <div class="annex-partner-head">
            <strong class="annex-partner-name">${h(view.partner.name)}</strong>
            ${chip('♥ '+view.partner.stage,'point')}
            ${chip('D+'+view.partner.daysTogether,'sub')}
            <span class="yard-status-gap"></span>
            <span class="annex-partner-score dossier-mono">호감 ${view.partner.score}</span>
          </div>
          <div class="yard-pet-subtabs is-three" role="tablist" aria-label="별채 보기">${subTabs}</div>
          <div class="yard-pet-subbody annex-right-body">${rightBody}</div>
        </section>
      </div>
    </div>
  </div>`;
}
