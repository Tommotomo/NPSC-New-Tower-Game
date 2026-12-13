// 안채 「내 방 / 우리 방(별채)」 화면 (Phase 1 리뉴얼 · 고양이 방 A안 통일 2열 구조 · 테마컬러 기준).
// 좌측: 552×336 인터랙티브 라이브 룸 + 장식형 D-Day 타임라인 & 기념 인장 플레이트
// 우측: 양피지 집중 카드(동적 대사 · 오늘의 식탁/출발 준비 · 장면 RP CTA) + 3 서브 탭(함께하는 일상 · 추억 앨범 · 방 꾸미기)
import {dsIcon, escapeHTML as h} from './shared.js';
import {catSprite} from './cats.js';
import {catRoster} from '../game/cats.js';
import {kitchenIconPath} from '../game/kitchen-data.js';
import {ANNEX_MEMO_MAX_LEN,annexViewData} from '../game/annex.js';

const ART = './assets/yard/';

// 방을 열 때마다 보유 고양이(없으면 강아지) 중 한 마리를 무작위로 골라 방석에 눕힌다.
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

// 기념일 당일 / 수령 가능 시 방 상단에 드리우는 장식 가랜드 SVG
function anniversaryGarlandSvg() {
  const flags=Array.from({length:15},(_,i)=>{
    const x=26+i*35, y=10+Math.round(Math.sin(i*0.65)*4);
    const tone=i%3===0 ? 'var(--pet-em)' : i%3===1 ? 'var(--pet-sub)' : 'var(--pet-t1)';
    return `<polygon points="${x},${y} ${x+18},${y} ${x+9},${y+13}" fill="${tone}" opacity="0.88"/>`;
  }).join('');
  return `<svg class="annex-garland" viewBox="0 0 552 30" aria-hidden="true">
    <path d="M12 10 Q140 20 276 12 Q412 20 540 10" fill="none" stroke="rgba(233,185,138,.65)" stroke-width="1.2"/>
    ${flags}
  </svg>`;
}

function annexStage(state, view, {decorMode, activeSlot, talkBubble}) {
  // 배경 1×(24×24px) 픽셀 소품 또는 탁자 위 주방 요리 아이콘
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

  // 감상 모드(꾸미기 OFF)에서는 방 안 오브젝트를 직접 눌러 상호작용할 수 있다.
  const hotspots=[];
  if (!decorMode) {
    if (view.note && !view.note.claimed && !view.block) {
      hotspots.push(`<button type="button" class="annex-hotspot is-note" data-act="annex-note" style="left:112px;top:208px" title="${h(view.note.from+'가 남긴 깜짝 쪽지 확인')}" aria-label="탁자 위 깜짝 쪽지 확인"><span class="annex-note-env" aria-hidden="true">✉</span></button>`);
    }
    if (view.tableDish && !view.routineDoneToday && !view.block) {
      hotspots.push(`<button type="button" class="annex-hotspot is-dish-hit" data-act="annex-routine" data-id="meal" style="left:148px;top:182px" title="${h(view.tableDish.name+' 함께 먹기')}" aria-label="${h(view.tableDish.name+' 함께 먹기')}"></button>`);
    }
    const audioSlot=view.slots.find(s=>s.id==='audio');
    if (audioSlot?.itemId==='bell-horn-mini') {
      hotspots.push(`<button type="button" class="annex-hotspot is-audio" data-act="annex-bgm" style="left:418px;top:134px" title="축음기 태엽 감기 · 안채 BGM 다음 곡" aria-label="축음기 BGM 전환"><span class="annex-audio-note" aria-hidden="true">♪</span></button>`);
    }
  }

  // 꾸미기 모드 ON일 때만 방 위에 6개 슬롯 핀을 띄운다.
  const pinsHtml=decorMode ? view.slots.map(slot=>{
    const sel=slot.id===activeSlot;
    const lockText=slot.minRank===2 ? '약혼자 / D+14' : '부부 / D+30';
    const sub=slot.locked ? lockText : (slot.itemName || '비어 있음');
    return `<button type="button" class="annex-slot-pin${sel ? ' is-selected' : ''}${slot.locked ? ' is-locked' : ''}" data-act="annex-slot" data-id="${h(slot.id)}" style="left:${slot.x}px;top:${slot.y-12}px" aria-pressed="${sel}" title="${h(slot.label+' · '+sub)}">
      <b>${slot.locked ? '🔒 ' : '📍 '}${h(slot.label)}</b>
      <small>${h(sub)}</small>
    </button>`;
  }).join('') : '';

  // 스프라이트가 없는 동거인/연인만 이름 말풍선으로 표시 (29명 NPC는 yard-people.js가 직접 이동·상호작용)
  const partnerBubbleHtml=view.companion && !view.companion.sprite
    ? `<span class="gate-bubble annex-name-bubble" style="left:380px;top:186px" aria-label="${h(view.companion.name)}"><span class="gate-bubble-name">${h(view.companion.name)}</span>${view.companion.isRomantic ? '<span class="gate-bubble-heart" aria-hidden="true">♥</span>' : ''}</span>`
    : '';

  const pet=pickAnnexPet(state, view.pet);
  const petHtml=pet
    ? `<button type="button" class="annex-pet yard-duty-cat" data-act="annex-pet" data-pet-id="${h(pet.id)}" data-duty="annex" style="left:458px;top:178px" title="${h(pet.name+' 쓰다듬기')}" aria-label="${h(pet.name+' 쓰다듬기')}">${catSprite(pet.sheet,{size:32,pose:'sleep',dir:0})}</button>`
    : '';

  // 말 걸기/상호작용 직후 방 위 말풍선
  const talkBubbleHtml=talkBubble
    ? `<div class="annex-talk-pop" role="status">${h(talkBubble)}</div>`
    : '';

  const showGarland=view.claimableMilestones.length > 0 || view.feastDoneToday;
  const themeStyle=view.theme?.filter && view.theme.filter !== 'none'
    ? `<span class="annex-theme-veil" style="backdrop-filter:${h(view.theme.filter)};-webkit-backdrop-filter:${h(view.theme.filter)}" aria-hidden="true"></span>`
    : '';

  const ddayRibbon=`<div class="annex-dday-ribbon${view.claimableMilestones.length ? ' is-celebrate' : ''}">
    <span class="annex-dday-ribbon-who">${view.mode==='romance' ? `<i class="annex-heart-glyph" aria-hidden="true">♥</i> ${h(view.companion.name)}` : view.companion ? h(view.companion.name) : h(view.homeCity.name)}</span>
    <strong class="dossier-mono">D+${view.dday}</strong>
  </div>`;

  const cozyPill=`<span class="annex-cozy-float dossier-mono">아늑함 Lv.${view.cozyTier.lv} · ${view.cozy}/${view.cozyMax}</span>`;
  const noteText=decorMode
    ? '꾸미기 모드 · 핀을 눌러 오른쪽 서랍에서 소품 교체'
    : `${view.tod.title} · ${view.companion ? '캐릭터·쪽지·축음기·반려동물 클릭' : '탁자·축음기·반려동물 클릭'}`;

  return `<section class="cat-nest yard-field annex-scene" aria-label="${h(view.roomLabel)}">
    <div class="cat-nest-scroll">
      <div class="cat-nest-stage annex-stage" data-annex-partner="${h(view.companion?.name || '')}" style="background-image:url('${ART}${h(view.tod.file)}')">
        ${themeStyle}
        ${showGarland ? anniversaryGarlandSvg() : ''}
        ${propsHtml}
        ${hotspots.join('')}
        ${partnerBubbleHtml}
        ${petHtml}
        ${pinsHtml}
        ${talkBubbleHtml}
        ${ddayRibbon}
        ${cozyPill}
        <span class="cat-nest-note" aria-hidden="true">${h(noteText)}</span>
      </div>
    </div>
  </section>`;
}

// 좌측 하단: 장식형 D-Day 기념 플레이트 (브라스 모서리 · 인장 메달리온 · 별자리 타임라인 SVG · 생활 요약 스트립)
function ddayChroniclePlate(view) {
  const milestones=view.milestones;
  const n=milestones.length;
  const xs=milestones.map((_,i)=>Math.round(32 + (i * (446 / (n - 1)))));

  // 진행 선분 길이 계산 (구간별 부드러운 보간)
  let fillX=xs[0];
  if (view.dday >= milestones[n - 1].day) {
    fillX=xs[n - 1];
  } else {
    let prevDay=0, prevX=xs[0] - 18;
    for (let i=0;i<n;i++) {
      const m=milestones[i];
      if (view.dday >= m.day) {
        fillX=xs[i]; prevDay=m.day; prevX=xs[i];
      } else {
        const ratio=Math.max(0, Math.min(1, (view.dday - prevDay) / Math.max(1, m.day - prevDay)));
        fillX=Math.round(prevX + (xs[i] - prevX) * ratio);
        break;
      }
    }
  }

  const nodesSvg=milestones.map((m,i)=>{
    const x=xs[i], y=28;
    const isNext=!m.reached && m.day===view.nextMilestone;
    const gem=m.claimable
      ? `<circle cx="${x}" cy="${y}" r="11" fill="var(--pet-em-soft)" stroke="var(--pet-em)" stroke-width="1" stroke-dasharray="2 2"/>
         <polygon points="${x},${y-7} ${x+7},${y} ${x},${y+7} ${x-7},${y}" fill="var(--pet-em)" stroke="#fff6e8" stroke-width="1.2"/>`
      : m.claimed
        ? `<polygon points="${x},${y-6} ${x+6},${y} ${x},${y+6} ${x-6},${y}" fill="var(--pet-em)" stroke="var(--pet-sub)" stroke-width="1"/>`
        : m.reached
          ? `<polygon points="${x},${y-6} ${x+6},${y} ${x},${y+6} ${x-6},${y}" fill="var(--pet-sub)" stroke="var(--pet-t1)" stroke-width="1"/>`
          : `<polygon points="${x},${y-5} ${x+5},${y} ${x},${y+5} ${x-5},${y}" fill="var(--pet-deep)" stroke="${isNext ? 'var(--pet-em)' : 'var(--pet-ln)'}" stroke-width="${isNext ? '1.4' : '1'}"/>`;
    const topColor=m.claimable ? 'var(--pet-em-hi)' : m.claimed ? 'var(--pet-sub)' : 'var(--pet-t3)';
    const botColor=m.claimable || m.reached ? 'var(--pet-t1)' : 'var(--pet-t3)';
    return `<g class="annex-tl-node">
      <text x="${x}" y="12" text-anchor="middle" fill="${topColor}" font-size="9.5" font-weight="${m.claimable ? '700' : '500'}">${m.claimable ? '★ '+h(m.seal) : m.claimed ? '✓ '+h(m.seal) : h(m.seal)}</text>
      ${gem}
      <text x="${x}" y="49" text-anchor="middle" fill="${botColor}" font-size="10" font-weight="${m.claimable ? '700' : '600'}" class="dossier-mono">D+${m.day}</text>
    </g>`;
  }).join('');

  const claimedSeals=milestones.filter(m=>m.claimed)
    .map(m=>`<span class="annex-wax-seal" title="${h('D+'+m.day+' '+m.title+' · '+m.rewardName)}">${h(m.seal)}</span>`).join('');

  const claimBanner=view.claimableMilestones.length ? (()=>{
    const mark=view.claimableMilestones[0];
    const meta=milestones.find(m=>m.day===mark);
    return `<div class="annex-milestone-cta">
      <div class="annex-milestone-copy">
        <strong>✦ D+${mark} ${h(meta.title)} 도달!</strong>
        <span>${h(meta.rewardName)} 인장 · ${h(meta.bonus)}</span>
      </div>
      <button type="button" class="cat-btn is-mini is-primary" data-act="annex-milestone" data-id="${mark}"${view.block ? ` disabled title="${h(view.block)}"` : ''}><span>축하 &amp; 인장 받기</span></button>
    </div>`;
  })() : '';

  const emblemGlyph=view.mode==='romance'
    ? '<text x="38" y="25" text-anchor="middle" class="annex-medallion-heart" font-size="11">♥</text>'
    : '<text x="38" y="25" text-anchor="middle" fill="var(--pet-em-hi)" font-size="11">✦</text>';

  return `<section class="annex-dday-plate" aria-label="함께 쌓인 시간과 기념일">
    <span class="annex-plate-corner is-tl" aria-hidden="true"></span>
    <span class="annex-plate-corner is-tr" aria-hidden="true"></span>
    <span class="annex-plate-corner is-bl" aria-hidden="true"></span>
    <span class="annex-plate-corner is-br" aria-hidden="true"></span>

    <div class="annex-plate-top">
      <div class="annex-medallion" aria-hidden="true">
        <svg viewBox="0 0 76 76" width="76" height="76">
          <circle cx="38" cy="38" r="35" fill="none" stroke="var(--pet-ln)" stroke-width="1" stroke-dasharray="3 3" opacity="0.75"/>
          <circle cx="38" cy="38" r="30" fill="var(--pet-deep)" stroke="var(--pet-em)" stroke-width="1.35"/>
          <circle cx="38" cy="38" r="26" fill="none" stroke="var(--pet-ls)" stroke-width="0.8"/>
          ${emblemGlyph}
          <text x="38" y="45" text-anchor="middle" fill="var(--pet-t1)" font-size="15.5" font-weight="700" class="dossier-mono">D+${view.dday}</text>
          <text x="38" y="57" text-anchor="middle" fill="var(--pet-t3)" font-size="8.5">${h(view.ddayLabel)}</text>
        </svg>
      </div>

      <div class="annex-plate-summary">
        <div class="annex-plate-kicker">
          <span>${h(view.homeCity.name)} · ${h(view.homeCity.dwelling)}</span>
          <span class="annex-plate-next dossier-mono">다음 D+${view.nextMilestone} (${Math.max(0, view.nextMilestone - view.dday)}일 남음)</span>
        </div>
        <div class="annex-plate-title">
          <strong>${view.companion ? `${h(view.companion.name)}와 함께하는 ${h(view.roomLabel)}` : `고요한 ${h(view.roomLabel)}`}</strong>
          ${claimedSeals ? `<span class="annex-seal-row">${claimedSeals}</span>` : ''}
        </div>
        <div class="annex-plate-metrics">
          <span><b>아늑함</b> Lv.${view.cozyTier.lv} (${view.cozy}/${view.cozyMax})</span>
          <i aria-hidden="true"></i>
          <span><b>추억</b> ${view.album.length}장</span>
          <i aria-hidden="true"></i>
          <span><b>효과</b> ${h(view.cozyTier.perk)}</span>
        </div>
      </div>
    </div>

    ${claimBanner}

    <div class="annex-constellation-wrap" aria-label="기념일 타임라인">
      <svg class="annex-constellation" viewBox="0 0 510 58" preserveAspectRatio="xMidYMid meet">
        <line x1="20" y1="28" x2="490" y2="28" stroke="var(--pet-ls)" stroke-width="2" stroke-dasharray="4 3"/>
        <line x1="20" y1="28" x2="${fillX}" y2="28" stroke="var(--pet-em)" stroke-width="2.2"/>
        ${nodesSvg}
      </svg>
    </div>
  </section>`;
}

// 우측 상단: 양피지 집중 카드 (테마컬러 기반 · 동적 대사 · 선택형 AI 대화 · 오늘의 식탁/출발 준비 · 장면 RP CTA)
function heroParchmentCard(view, talkText, {aiBusy=false}={}) {
  const done=view.routineDoneToday;
  const block=view.block;
  const comp=view.companion;
  const sceneOff=Boolean(block) || !view.atAnnexPlace;
  const sceneReason=block || (!view.atAnnexPlace ? `0층이나 거처 도시에서만 ${view.roomLabel} 장면으로 이어갈 수 있어.` : '');

  const mealMode=Boolean(view.tableDish);
  const leftActId=mealMode ? 'meal' : 'tea';
  const leftLabel=mealMode ? `🍽️ ${view.tableDish.name}` : '☕ 차 마시며 쉬기';
  const leftSub=mealMode
    ? (done && view.lastRoutineId==='meal' ? '오늘 함께 나눠 먹음' : (comp?.isRomantic ? '함께 식사 · HP/MP 회복 · 호감 +2' : '탁자 요리 식사 · HP/MP 회복'))
    : (done && view.lastRoutineId==='tea' ? '오늘 차를 나누며 쉼' : (comp?.isRomantic ? `체력·마나 +${view.cozyTier.restPct}% · 호감 +2` : `체력·마나 +${view.cozyTier.restPct}% 회복`));

  const rightLabel=comp ? '🕯️ 함께 출발 준비' : '🕯️ 출발 전 장비 손질';
  const rightSub=done && view.lastRoutineId==='gear'
    ? '오늘의 집중 +1 적용됨'
    : (comp?.isRomantic ? '오늘의 집중 +1 · 호감 +2' : '오늘의 집중 +1 (1일 1회)');

  const headWho=comp
    ? `<strong>${h(comp.name)}</strong><span class="annex-stage-pill${comp.isRomantic ? ' is-romance' : ''}">${comp.isRomantic ? '<i class="annex-heart-glyph" aria-hidden="true">♥</i> ' : ''}${h(comp.stage)}</span>`
    : `<strong>${h(view.homeCity.dwelling)}</strong><span class="annex-stage-pill">${h(view.homeCity.name)}</span>`;

  const displayQuote=talkText ? `“${talkText}”` : view.quote;
  const aiOn=Boolean(view.aiVoice?.active);
  const aiBtnTitle=aiBusy
    ? '오늘의 대화를 생성하는 중…'
    : aiOn
      ? `서신 모델로 오늘의 대화·쪽지 다시 받기 (${view.aiVoice.model || 'AI'})`
      : '서신 모델 1회 호출로 기억·상황을 반영한 오늘의 대사·쪽지 받기';

  return `<section class="yard-bench annex-hero" aria-label="${h(view.roomLabel)} 오늘의 시간">
    <div class="annex-hero-head">
      <div class="annex-hero-who">${headWho}</div>
      <div class="annex-hero-right">
        ${comp ? `<button type="button" class="annex-talk-mini" data-act="annex-talk" title="곁에서 말 걸기 (기억·상황 대사 순환)">말 걸기</button>` : ''}
        ${comp ? `<button type="button" class="annex-talk-mini is-ai${aiOn ? ' is-done' : ''}${aiBusy ? ' is-busy' : ''}" data-act="annex-ai-voice"${(aiBusy || block) ? ' disabled' : ''} title="${h(aiBtnTitle)}">${aiBusy ? '✦ 생성 중…' : aiOn ? '✦ AI 다시 받기' : '✦ AI 대화'}</button>` : ''}
        <span class="annex-day-pill dossier-mono">D+${view.dday}</span>
      </div>
    </div>
    <p class="annex-quote-box">${aiOn && !talkText ? `<span class="annex-ai-tag" title="${h(view.aiVoice.model || '서신 모델 생성')}">✦ AI</span>` : ''}${h(displayQuote)}</p>
    <div class="annex-quick-grid">
      <button type="button" class="annex-routine-btn${done && view.lastRoutineId===leftActId ? ' is-picked' : ''}" data-act="annex-routine" data-id="${leftActId}"${(block || done) ? ` disabled title="${h(block || '오늘 일상은 이미 마쳤어.')}"` : ''}>
        <span class="annex-routine-copy">
          <strong>${h(leftLabel)}</strong>
          <small>${h(leftSub)}</small>
        </span>
        <span class="annex-routine-cta">${done && view.lastRoutineId===leftActId ? '✓' : (mealMode ? '먹기' : '쉬기')}</span>
      </button>
      <button type="button" class="annex-routine-btn${done && view.lastRoutineId==='gear' ? ' is-picked' : ''}" data-act="annex-routine" data-id="gear"${(block || done) ? ` disabled title="${h(block || '오늘 일상은 이미 마쳤어.')}"` : ''}>
        <span class="annex-routine-copy">
          <strong>${h(rightLabel)}</strong>
          <small>${h(rightSub)}</small>
        </span>
        <span class="annex-routine-cta">${done && view.lastRoutineId==='gear' ? '✓' : '준비'}</span>
      </button>
    </div>
    <button type="button" class="annex-scene-cta" data-act="annex-scene"${sceneOff ? ` disabled title="${h(sceneReason)}"` : ''}>
      ${h(view.roomLabel)}에서 장면 RP 이어가기 →
    </button>
  </section>`;
}

// 우측 하단 서브 탭 ① 함께하는 일상 (깜짝 쪽지 · 오늘의 식탁 차리기 · 기념 만찬)
function dailySubPanel(view) {
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const noteCard=view.note ? `<div class="annex-note-card${view.note.claimed ? ' is-claimed' : ''}">
    <div class="annex-note-head">
      <b>✉ ${h(view.note.from)}가 탁자에 남긴 쪽지</b>
      <span>${view.note.claimed ? '확인 완료' : view.note.fromAi ? '✦ AI 새 쪽지' : '새 쪽지'}</span>
    </div>
    <p class="annex-note-text">“${h(view.note.text)}”</p>
    <div class="annex-note-foot">
      <small>동봉: ${h(view.note.gift.label)}</small>
      <button type="button" class="cat-btn is-mini${view.note.claimed ? '' : ' is-primary'}" data-act="annex-note"${(view.block || view.note.claimed) ? ' disabled' : ''}><span>${view.note.claimed ? '수령 완료' : '쪽지 읽고 받기'}</span></button>
    </div>
  </div>`
    : '<p class="yard-sub-note">아래 「함께 사는 사람」에서 동거인을 정하거나 연인이 생기면 탁자 위에 깜짝 쪽지와 선물이 놓인다.</p>';

  const dishBtns=view.bagDishes.length ? `<div class="annex-dish-grid">${view.bagDishes.slice(0,6).map(d=>{
    const on=view.tableDish?.id===d.id;
    return `<button type="button" class="annex-drawer-item${on ? ' is-equipped' : ''}" data-act="annex-place" data-id="table" data-prop="${on ? '' : h(d.id)}"${off}>
      <img class="annex-drawer-ico" src="${h(d.iconSrc)}" width="24" height="24" alt="" draggable="false">
      <span class="annex-drawer-copy"><b>${h(d.name)}</b><small>${h(d.sub)}</small></span>
      <span class="annex-drawer-state">${on ? '올려둠' : '올리기'}</span>
    </button>`;
  }).join('')}</div>`
    : '<p class="yard-empty">가방에 올려 둘 주방 요리가 없어. 안채 「주방」에서 요리를 만들어 탁자에 올려 봐.</p>';

  const checksHtml=view.checklist.map(c=>`<span class="annex-check-item${c.ok ? ' is-ok' : ''}">${c.ok ? '✓' : '○'} ${h(c.label)}</span>`).join('');
  const feastBtnOff=Boolean(view.block) || !view.feastReady;
  const feastReason=view.block || (view.feastDoneToday ? '오늘은 이미 기념 만찬을 열었어.' : '특식 · 옷감 · 제철 꽃을 모두 준비하면 열 수 있어.');
  const feastCard=`<div class="annex-vow-box">
    <div class="annex-vow-head">
      <b>기념 만찬 · 서약 준비</b>
      <span class="dossier-mono">${view.checklist.filter(c=>c.ok).length} / ${view.checklist.length}</span>
    </div>
    <div class="annex-check-list">${checksHtml}</div>
    <button type="button" class="cat-btn is-mini${view.feastReady ? ' is-primary' : ''}" data-act="annex-feast"${feastBtnOff ? ` disabled title="${h(feastReason)}"` : ''}><span>${view.feastDoneToday ? '✓ 오늘 기념 만찬 완료' : '준비물로 기념 만찬 열기'}</span></button>
  </div>`;

  return `${noteCard}
    <div class="annex-sub-sec">
      <div class="annex-sub-head"><b>오늘의 식탁 차리기</b><span>올려 두면 방에 표시되고 함께 식사 가능</span></div>
      ${dishBtns}
    </div>
    ${feastCard}`;
}

// 우측 하단 서브 탭 ② 추억 앨범 (실제 세이브의 편지·선물·평상·장 요약·모험·기념일 + 수동 메모 통합)
const ALBUM_FILTERS = Object.freeze([
  ['all', '전체', null],
  ['기념일', '기념일', new Set(['기념일','입주'])],
  ['편지·선물', '편지·선물', new Set(['편지','선물','쪽지'])],
  ['모험', '이야기·모험', new Set(['이야기','모험'])],
  ['일상', '일상·평상', new Set(['일상','식탁','평상','식구'])],
  ['내 메모', '내 메모', new Set(['내 메모'])],
]);

function albumSubPanel(view, filter='all') {
  const active=ALBUM_FILTERS.find(([id])=>id===filter) || ALBUM_FILTERS[0];
  const cur=active[0];
  const rows=active[2] ? view.album.filter(m=>active[2].has(m.tag)) : view.album;

  const filterBar=`<div class="annex-album-filters" role="group" aria-label="추억 분류">${ALBUM_FILTERS.map(([id,lbl,set])=>{
    const cnt=set ? view.album.filter(m=>set.has(m.tag)).length : view.album.length;
    return `<button type="button" class="annex-bar-btn${cur===id ? ' is-on' : ''}" data-act="annex-album-filter" data-id="${h(id)}" aria-pressed="${cur===id}">${h(lbl)} <small class="dossier-mono">${cnt}</small></button>`;
  }).join('')}</div>`;

  const listHtml=rows.length
    ? `<ul class="annex-album-list">${rows.slice(0,100).map(m=>`<li class="annex-album-row${m.tag==='기념일' ? ' is-anniv' : ''}">
        <b class="dossier-mono">${h(m.dayLabel || ('D+'+m.day))}</b>
        <span class="annex-album-tag">${h(m.tag)}</span>
        <span class="annex-album-text">${h(m.text)}</span>
      </li>`).join('')}</ul>`
    : '<p class="yard-empty">이 갈래에 쌓인 추억이 아직 없어.</p>';

  return `${filterBar}
    ${listHtml}
    <div class="annex-memo-form" data-annex-memo-form>
      <input type="text" name="annex-memo" maxlength="${ANNEX_MEMO_MAX_LEN}" placeholder="${view.companion ? '우리 방 추억 한 줄 남기기…' : '내 방 추억 한 줄 남기기…'}" aria-label="추억 앨범 한 줄 메모">
      <button type="button" class="cat-btn is-mini is-primary" data-act="annex-memo"><span>남기기</span></button>
    </div>`;
}

// 우측 하단 서브 탭 ③ 방 꾸미기 (고양이 방 방식: 아늑함 게이지 + 테마 4종 + 6슬롯 교체)
function decorSubPanel(view, activeSlot, decorMode) {
  const slot=view.slots.find(s=>s.id===activeSlot) || view.slots[0];
  const off=view.block ? ` disabled title="${h(view.block)}"` : '';
  const pct=Math.round(view.cozy / view.cozyMax * 100);

  const cozyCard=`<div class="annex-cozy-box">
    <div class="annex-cozy-head">
      <b>아늑함 Lv.${view.cozyTier.lv} · ${h(view.cozyTier.label)}</b>
      <span class="dossier-mono">${view.cozy} / ${view.cozyMax}</span>
    </div>
    <span class="yard-progress" aria-hidden="true"><i style="width:${pct}%"></i></span>
    <small>${h(view.cozyTier.perk)}</small>
  </div>`;

  const themeBtns=`<div class="annex-theme-grid">${view.themes.map(t=>{
    const on=view.theme.id===t.id;
    return `<button type="button" class="annex-theme-btn${on ? ' is-on' : ''}" data-act="annex-theme" data-id="${h(t.id)}" aria-pressed="${on}"${off} title="${h(t.note)}">
      <span class="annex-theme-swatches"><i style="background:${t.swatch1}"></i><i style="background:${t.swatch2}"></i></span>
      <span class="annex-theme-name">${h(t.name)}</span>
      <small>${h(t.tag)}</small>
    </button>`;
  }).join('')}</div>`;

  const slotTabs=view.slots.map(s=>`<button type="button" class="ds-chip ds-chip--sm annex-drawer-tab${s.id===slot.id ? ' is-selected' : ''}${s.locked ? ' is-locked' : ''}" data-act="annex-slot" data-id="${h(s.id)}" aria-pressed="${s.id===slot.id}">
    ${s.locked ? dsIcon('lock', {size: 'xs'}) : ''}<span>${h(s.short)}</span>
  </button>`).join('');

  let slotBody='';
  if (slot.locked) {
    const need=slot.minRank===2 ? '약혼자 단계 또는 입주 D+14' : '부부 단계 또는 입주 D+30';
    slotBody=`<div class="annex-drawer-locked">이 자리는 <b>${need}</b>에서 열립니다.</div>`;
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
    slotBody=`<div class="annex-drawer-grid">${cards}</div>`;
  }

  return `${cozyCard}
    <div class="annex-sub-sec">
      <div class="annex-sub-head"><b>방 분위기 테마</b><button type="button" class="annex-edit-btn${decorMode ? ' is-on' : ''}" data-act="annex-decor-toggle" aria-pressed="${decorMode}">${decorMode ? '✦ 자리 핀 ON' : '방 자리 핀 보기'}</button></div>
      ${themeBtns}
    </div>
    <div class="annex-sub-sec">
      <div class="annex-sub-head"><b>소품 자리 · <em>${h(slot.label)}</em></b><div class="ds-chip-group annex-drawer-tabs" role="group" aria-label="꾸미기 자리">${slotTabs}</div></div>
      ${slotBody}
      ${!slot.locked && slot.itemId ? `<div class="annex-drawer-foot"><span>현재 배치: <b>${h(slot.itemName)}</b></span><button type="button" class="cat-btn is-mini" data-act="annex-place" data-id="${h(slot.id)}" data-prop=""${off}><span>비우기</span></button></div>` : ''}
    </div>`;
}

export function annexView(state, {slot='table', decorMode=false, sub='daily', albumFilter='all', talkText=null, aiBusy=false}={}) {
  const view=annexViewData(state);
  if (!view.open) {
    return `<div class="yard-room"><p class="yard-notice">10층 공략을 마치고 마을에 거처를 정착하면 내 방이 열린다.</p></div>`;
  }
  const activeSlot=view.slots.some(s=>s.id===slot) ? slot : 'table';
  const subKey=['album','decor'].includes(sub) ? sub : 'daily';

  const leftStatus=view.partners.length
    ? `<span class="annex-top-badge${view.mode==='romance' ? ' is-romance' : ''}">${view.mode==='romance' ? '<i class="annex-heart-glyph" aria-hidden="true">♥</i> ' : ''}${h(view.partner.stage)} · D+${view.dday}</span>
      ${view.partners.length > 1 ? `<span class="annex-bar-label">상대:</span><div class="annex-bar-group" role="group" aria-label="함께하는 상대">${view.partners.map(p=>`<button type="button" class="annex-bar-btn${p.name===view.partner.name ? ' is-on' : ''}" data-act="annex-partner" data-id="${h(p.name)}" aria-pressed="${p.name===view.partner.name}">${h(p.name)}</button>`).join('')}</div>` : ''}`
    : `<span class="annex-top-badge">${h(view.homeCity.name)} · ${h(view.roomLabel)} · D+${view.dday}</span>`;

  const timeBtns=view.timeModes.map(tm=>`<button type="button" class="annex-bar-btn${view.tod.id===tm.id ? ' is-on' : ''}" data-act="annex-time" data-id="${h(tm.id)}" aria-pressed="${view.tod.id===tm.id}">${h(tm.label)}</button>`).join('');

  const noteUnread=view.note && !view.note.claimed ? 1 : 0;

  return `<div class="yard-room yard-annex">
    <div class="yard-status annex-status-bar">
      ${leftStatus}
      <span class="yard-chip" data-tone="ok">아늑함 Lv.${view.cozyTier.lv}</span>
      <span class="yard-status-gap"></span>
      <div class="annex-bar-group" role="group" aria-label="방 시간대">${timeBtns}</div>
      <button type="button" class="annex-edit-btn${decorMode ? ' is-on' : ''}" data-act="annex-decor-toggle" aria-pressed="${decorMode}">${decorMode ? '✦ 꾸미기 ON' : '꾸미기 핀'}</button>
    </div>
    <div class="yard-pane is-pet-layout is-annex-layout">
      ${view.block ? `<p class="yard-notice" data-kind="blocked">${h(view.block)}</p>` : ''}
      <div class="yard-pet-left">
        ${annexStage(state, view, {decorMode, activeSlot, talkBubble:talkText})}
        ${ddayChroniclePlate(view)}
      </div>
      <div class="yard-pet-right">
        ${heroParchmentCard(view, talkText, {aiBusy})}
        <section class="yard-pet-subpanel annex-subpanel" aria-label="일상, 추억 앨범, 방 꾸미기">
          <div class="yard-pet-subtabs is-three" data-ds-tabs="panel" data-layout="fixed" role="tablist" aria-label="${h(view.roomLabel)} 메뉴">
            <button type="button" class="yard-pet-subtab" role="tab" tabindex="${subKey==='daily' ? 0 : -1}" data-act="annex-sub" data-id="daily" aria-selected="${subKey==='daily'}"><span class="ds-tab__label">함께하는 일상</span>${noteUnread ? '<span class="ds-badge ds-badge--count" data-tone="accent">쪽지</span>' : ''}</button>
            <button type="button" class="yard-pet-subtab" role="tab" tabindex="${subKey==='album' ? 0 : -1}" data-act="annex-sub" data-id="album" aria-selected="${subKey==='album'}"><span class="ds-tab__label">추억 앨범</span><span class="ds-badge ds-badge--count" data-tone="${subKey==='album' ? 'accent' : 'neutral'}">${view.album.length}</span></button>
            <button type="button" class="yard-pet-subtab" role="tab" tabindex="${subKey==='decor' ? 0 : -1}" data-act="annex-sub" data-id="decor" aria-selected="${subKey==='decor'}"><span class="ds-tab__label">방 꾸미기</span><span class="ds-badge ds-badge--count" data-tone="${subKey==='decor' ? 'accent' : 'neutral'}">${view.cozy}/${view.cozyMax}</span></button>
          </div>
          <div class="yard-pet-subbody annex-subbody" role="tabpanel" aria-label="함께하는 일상"${subKey==='daily' ? '' : ' hidden'}>${dailySubPanel(view)}</div>
          <div class="yard-pet-subbody annex-subbody" role="tabpanel" aria-label="추억 앨범"${subKey==='album' ? '' : ' hidden'}>${albumSubPanel(view, albumFilter)}</div>
          <div class="yard-pet-subbody annex-subbody" role="tabpanel" aria-label="방 꾸미기"${subKey==='decor' ? '' : ' hidden'}>${decorSubPanel(view, activeSlot, decorMode)}</div>
        </section>
      </div>
    </div>
  </div>`;
}
