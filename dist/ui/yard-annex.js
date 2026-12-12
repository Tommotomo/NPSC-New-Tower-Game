// 안채 「별채」 화면 (확정 B안 시안 구현).
// 상단 상태 띠(로즈 관계 배지 · 상대 전환 · 아침/노을/밤·비 · 꾸미기 모드)
// + 상단 2열(좌: 552×336 라이브 룸 | 우: 양피지 집중 카드 · 한마디 대사 · 오늘의 둘만의 시간 3택 · 로즈 RP 버튼)
// + 하단 2열(좌: 우리의 연대기 & 공간 진화 · 기념일/서약 준비 · 기억 한 줄 | 우: 별채 꾸미기 서랍 5슬롯).
import {dsIcon, escapeHTML as h} from './shared.js';
import {catSprite} from './cats.js';
import {catRoster} from '../game/cats.js';
import {kitchenIconPath} from '../game/kitchen-data.js';
import {ANNEX_MEMO_MAX_LEN,ANNEX_ROUTINES,annexViewData} from '../game/annex.js';

const ART = './assets/yard/';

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
  // 배치된 1×(24×24px) 픽셀 소품 또는 탁자 위 주방 요리 아이콘
  const propsHtml=view.slots.map(slot=>{
    if (slot.locked || !slot.itemId) return '';
    if (slot.prop) {
      return `<img class="annex-prop${slot.shadow ? ' has-shadow' : ''}" src="${ART}annex-decor/${h(slot.prop.file)}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.prop.name)}" title="${h(slot.label+' · '+slot.prop.name)}" draggable="false">`;
    }
    if (slot.dish) {
      return `<img class="annex-prop is-dish" src="${h(kitchenIconPath(slot.dish.icon))}" width="24" height="24" style="left:${slot.x-12}px;top:${slot.y-24}px" alt="${h(slot.itemName)}" title="${h(slot.label+' · '+slot.itemName)}" draggable="false">`;
    }
    return '';
  }).join('');

  // 꾸미기 모드 ON일 때만 방 위에 5개 슬롯 핀을 띄운다 (평소 감상 모드는 방 그대로 깔끔하게).
  const pinsHtml=decorMode ? view.slots.map(slot=>{
    const sel=slot.id===activeSlot;
    const sub=slot.locked ? (slot.minRank===2 ? '약혼자 해금' : '부부 해금') : (slot.itemName || '비어 있음');
    return `<button type="button" class="annex-slot-pin${sel ? ' is-selected' : ''}${slot.locked ? ' is-locked' : ''}" data-act="annex-slot" data-id="${h(slot.id)}" style="left:${slot.x}px;top:${slot.y-12}px" aria-pressed="${sel}" title="${h(slot.label+' · '+sub)}">
      <b>${slot.locked ? '🔒 ' : '📍 '}${h(slot.label)}</b>
      <small>${h(sub)}</small>
    </button>`;
  }).join('') : '';

  // 스프라이트가 등록된 연인과 내 캐릭터는 yard-people.js가 직접 이동·마주보기·쓰다듬기 상호작용을 수행한다.
  // 스프라이트가 없는 연인만 얼굴 이미지 없이 픽셀 이름 말풍선으로 표시한다.
  const partnerBubbleHtml=view.partner && !view.partner.sprite
    ? `<span class="gate-bubble annex-name-bubble" style="left:380px;top:186px" aria-label="${h(view.partner.name)}"><span class="gate-bubble-name">${h(view.partner.name)}</span><span class="gate-bubble-heart" aria-hidden="true">♥</span></span>`
    : '';

  const pet=pickAnnexPet(state, view.pet);
  // 방석 정중앙(y:192..222)에 쏙 들어가도록 top:178px. yard-duty-cat으로 쓰다듬기 상호작용 연동.
  const petHtml=pet
    ? `<span class="annex-pet yard-duty-cat" data-pet-id="${h(pet.id)}" data-duty="annex" style="left:458px;top:178px" title="${h(pet.name)}">${catSprite(pet.sheet,{size:32,pose:'sleep',dir:0})}</span>`
    : '';

  const noteText=decorMode
    ? '꾸미기 모드 · 핀을 눌러 아래 서랍에서 소품을 교체'
    : `감상 모드 · ${view.tod.title}`;

  return `<section class="cat-nest yard-field annex-scene" aria-label="별채">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage annex-stage" data-annex-partner="${h(view.partner?.name || '')}" style="background-image:url('${ART}${h(view.tod.file)}')">
        ${propsHtml}
        ${partnerBubbleHtml}
        ${petHtml}
        ${pinsHtml}
        <span class="cat-nest-note" aria-hidden="true">${h(noteText)}</span>
      </div>
    </div>
  </section>`;
}

// 상단 우측: 양피지 집중 카드 (얼굴 썸네일 없음 · 연인 또는 거처 정보 + 한마디 + 오늘의 일상 3택 + RP CTA)
function heroParchmentCard(view) {
  const done=view.routineDoneToday;
  const block=view.block;
  const partner=view.partner;
  const sceneOff=Boolean(block) || !view.atAnnexPlace;
  const sceneReason=block || (!view.atAnnexPlace ? '0층이나 거처 도시에서만 별채 장면으로 이어갈 수 있어.' : '');

  const routineRows=ANNEX_ROUTINES.map(r=>{
    const picked=done && view.lastRoutineId===r.id;
    const dis=Boolean(block) || done;
    const reason=block || (done ? (partner ? '오늘의 둘만의 시간은 이미 마쳤어.' : '오늘의 휴식 시간은 이미 마쳤어.') : '');
    const label=partner ? r.label : (r.id==='gear' ? '장비 손질하기' : r.label);
    const eff=partner ? r.eff : r.eff.replace(/ · 호감 \+2/u,'');
    return `<button type="button" class="annex-routine-btn${picked ? ' is-picked' : ''}" data-act="annex-routine" data-id="${h(r.id)}"${dis ? ` disabled title="${h(reason)}"` : ` title="${h(r.desc)}"`}>
      <span class="annex-routine-copy">
        <strong><i aria-hidden="true">${r.icon}</i> ${h(label)}</strong>
        <small>${h(eff)}</small>
      </span>
      <span class="annex-routine-cta">${picked ? '✓ 완료' : (partner ? '함께하기' : '쉬어가기')}</span>
    </button>`;
  }).join('');

  const headWho=partner
    ? `<strong>${h(partner.name)}</strong><span class="annex-rose-pill">♥ ${h(partner.stage)}</span>`
    : `<strong>${h(view.homeCity?.dwelling || '안채 별채')}</strong><span class="annex-rose-pill">${h(view.homeCity?.name || '내 거처')}</span>`;
  const dayPill=partner ? `<span class="annex-day-pill dossier-mono">D+${partner.daysTogether}</span>` : '';
  const quoteText=partner
    ? partner.quote
    : '“여정을 마치고 돌아와 숨을 고르는 조용한 내 방이다. 소품을 놓아두고 차 한 잔 기울여 보자.”';

  return `<section class="yard-bench annex-hero" aria-label="${partner ? '오늘의 둘만의 시간' : '오늘의 휴식 시간'}">
    <div class="annex-hero-head">
      <div class="annex-hero-who">${headWho}</div>
      ${dayPill}
    </div>
    <p class="annex-quote-box">${h(quoteText)}</p>
    <div class="annex-routine-wrap">
      <div class="annex-routine-head">
        <b>${partner ? '오늘의 둘만의 시간 (1일 1회 선택)' : '오늘의 휴식 시간 (1일 1회 선택)'}</b>
        <span>${done ? '완료됨' : '1개 고르기'}</span>
      </div>
      <div class="annex-routine-stack">${routineRows}</div>
    </div>
    <button type="button" class="annex-scene-cta" data-act="annex-scene"${sceneOff ? ` disabled title="${h(sceneReason)}"` : ''}>
      별채에서 장면 RP 이어가기 →
    </button>
  </section>`;
}

// 하단 좌측: 우리의 연대기 & 공간 진화 + 기념일 & 서약 준비 + 기억 한 줄
function chronicleCard(view) {
  const partner=view.partner;
  const stepsHtml=view.timeline.map(st=>`<div class="annex-stage-box${st.reached ? ' is-reached' : ''}">
    <b>${st.reached ? '♥ ' : '○ '}${h(st.stage)}</b>
    <span>${h(st.desc)}</span>
    <small class="dossier-mono">${h(st.dayText)}</small>
  </div>`).join('');

  const checksHtml=view.checklist.map(c=>`<span class="annex-check-item${c.ok ? ' is-ok' : ''}">${c.ok ? '✓' : '○'} ${h(c.label)}</span>`).join('');

  const recentMem=view.memories.slice(0,2);
  const memRows=recentMem.length
    ? `<ul class="annex-mini-mem">${recentMem.map(m=>`<li><b class="dossier-mono">${m.day}일차</b><span>${h(m.text)}</span></li>`).join('')}</ul>`
    : '';

  return `<section class="annex-panel annex-chronicle" aria-label="${partner ? '우리의 연대기 및 공간 진화' : '공간 진화 및 방 기록'}">
    <div class="annex-panel-head">
      <h3>${partner ? '우리의 연대기 &amp; 공간 진화' : '공간 진화 &amp; 방 기록'}</h3>
      <span class="annex-rose-mono dossier-mono">${partner ? `D+${partner.daysTogether}` : h(view.homeCity?.name || '거처')}</span>
    </div>
    <div class="annex-stage-grid">${stepsHtml}</div>
    <div class="annex-vow-box">
      <div class="annex-vow-head">
        <b>기념일 &amp; 서약 준비 (선택)</b>
        <span class="dossier-mono">${partner ? `다음 D+${view.nextMilestone} 기념일` : '연인 이상 단계 시 연동'}</span>
      </div>
      <div class="annex-check-list">${checksHtml}</div>
    </div>
    <div class="annex-mem-strip">
      ${memRows}
      <div class="annex-memo-form" data-annex-memo-form>
        <input type="text" name="annex-memo" maxlength="${ANNEX_MEMO_MAX_LEN}" placeholder="${partner ? '둘만의 기록 한 줄 남기기…' : '방 기록 한 줄 남기기…'}" aria-label="별채 기록 한 줄 메모">
        <button type="button" class="cat-btn is-mini" data-act="annex-memo"><span>남기기</span></button>
      </div>
    </div>
  </section>`;
}

// 하단 우측: 별채 꾸미기 서랍 (5슬롯 상시 전환 + 2열 소품/주방 요리 카드)
function decorDrawerCard(view, activeSlot) {
  const slot=view.slots.find(s=>s.id===activeSlot) || view.slots[0];
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';

  const slotTabs=view.slots.map(s=>`<button type="button" class="ds-chip ds-chip--sm annex-drawer-tab${s.id===slot.id ? ' is-selected' : ''}${s.locked ? ' is-locked' : ''}" data-act="annex-slot" data-id="${h(s.id)}" aria-pressed="${s.id===slot.id}">
    ${s.locked ? dsIcon('lock', {size: 'xs'}) : ''}<span>${h(s.short)}</span>
  </button>`).join('');

  let bodyHtml='';
  if (slot.locked) {
    const need=slot.minRank===2 ? '약혼자' : '부부';
    bodyHtml=`<div class="annex-drawer-locked">이 슬롯은 <b>${need}</b> 단계에서 열립니다. 관계를 이어가며 별채 공간을 완성해 보세요.</div>`;
  } else {
    const cards=slot.items.map(item=>{
      const on=slot.itemId===item.id;
      const dis=Boolean(view.block) || !item.unlocked;
      const ico=item.isKitchen
        ? `<img class="annex-drawer-ico" src="${h(item.iconSrc)}" width="24" height="24" alt="" draggable="false">`
        : `<img class="annex-drawer-ico" src="${ART}annex-decor/${h(item.file)}" width="24" height="24" alt="" draggable="false">`;
      const reason=view.block || (!item.unlocked ? item.unlockLabel : item.sub);
      return `<button type="button" class="annex-drawer-item${on ? ' is-equipped' : ''}${item.unlocked ? '' : ' is-locked'}" data-act="annex-place" data-id="${h(slot.id)}" data-prop="${on ? '' : h(item.id)}" aria-pressed="${on}"${dis ? ` disabled title="${h(reason)}"` : ` title="${h(reason)}"`}>
        ${ico}
        <span class="annex-drawer-copy">
          <b>${h(item.name)}</b>
          <small>${h(item.unlocked ? item.sub : item.unlockLabel)}</small>
        </span>
        <span class="annex-drawer-state">${!item.unlocked ? '잠김' : on ? '배치됨' : '놓기'}</span>
      </button>`;
    }).join('');
    bodyHtml=`<div class="annex-drawer-grid">${cards}</div>`;
  }

  return `<section class="annex-panel annex-drawer" aria-label="별채 꾸미기 서랍">
    <div class="annex-panel-head">
      <h3>별채 꾸미기 서랍 · <em>${h(slot.label)}</em></h3>
      <div class="ds-chip-group annex-drawer-tabs" role="group" aria-label="꾸미기 자리">${slotTabs}</div>
    </div>
    ${bodyHtml}
    ${!slot.locked && slot.itemId ? `<div class="annex-drawer-foot"><span>현재 배치: <b>${h(slot.itemName)}</b></span><button type="button" class="cat-btn is-mini" data-act="annex-place" data-id="${h(slot.id)}" data-prop=""${off}><span>자리 비우기</span></button></div>` : ''}
  </section>`;
}

export function annexView(state, {slot='table', decorMode=false}={}) {
  const view=annexViewData(state);
  if (!view.open) {
    return `<div class="yard-room"><p class="yard-notice">10층 공략을 마치고 마을에 거처를 정착하면 별채가 열린다.</p></div>`;
  }
  const activeSlot=view.slots.some(s=>s.id===slot) ? slot : 'table';

  const leftStatus=view.partner
    ? `<span class="annex-rose-badge">♥ ${h(view.partner.stage)} · D+${view.partner.daysTogether}</span>
      <span class="annex-bar-label">상대:</span>
      <div class="annex-bar-group" role="group" aria-label="별채 상대">${view.partners.map(p=>`<button type="button" class="annex-bar-btn${p.name===view.partner.name ? ' is-rose-on' : ''}" data-act="annex-partner" data-id="${h(p.name)}" aria-pressed="${p.name===view.partner.name}">${h(p.name)}</button>`).join('')}</div>`
    : `<span class="annex-rose-badge">${h(view.homeCity?.name || '거처')} · ${h(view.homeCity?.dwelling || '안채 별채')}</span>`;
  const timeBtns=view.timeModes.map(tm=>`<button type="button" class="annex-bar-btn${view.tod.id===tm.id ? ' is-on' : ''}" data-act="annex-time" data-id="${h(tm.id)}" aria-pressed="${view.tod.id===tm.id}">${h(tm.label)}</button>`).join('');

  return `<div class="yard-room yard-annex">
    <div class="yard-status annex-status-bar">
      ${leftStatus}
      <span class="yard-status-gap"></span>
      <div class="annex-bar-group" role="group" aria-label="별채 시간대">${timeBtns}</div>
      <button type="button" class="annex-edit-btn${decorMode ? ' is-on' : ''}" data-act="annex-decor-toggle" aria-pressed="${decorMode}">${decorMode ? '✦ 꾸미기 모드 ON' : '꾸미기 모드'}</button>
    </div>
    ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
    <div class="annex-top-grid">
      <div class="yard-pet-left annex-stage-col">
        ${annexStage(state, view, {decorMode, activeSlot})}
      </div>
      <div class="yard-pet-right annex-hero-col">
        ${heroParchmentCard(view)}
      </div>
    </div>
    <div class="annex-bottom-grid">
      ${chronicleCard(view)}
      ${decorDrawerCard(view, activeSlot)}
    </div>
  </div>`;
}
