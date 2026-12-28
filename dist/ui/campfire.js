import {CAMP_WAIT_HOURS, NAP_HOURS, WAKE_HOURS, restPlan, worldTime} from '../game/world-clock.js';
import {campfireRestPreview,CAMPFIRE_MANA_SLOTS_PER_HOUR,CAMPFIRE_MAX_EFFECTIVE_HOURS} from '../game/campfire.js';
import {innStayPreview, townInn} from '../game/town-inns.js';
import {placeById} from '../game/data.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {diaryStampUrl} from './residence-art.js';
import {dsIcon, escapeHTML as h, icon, popupHead, sigil} from './shared.js';

function formatRestDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins ? `${hours}시간 ${mins}분` : `${hours}시간`;
}

function clockToArcDeg(hourFloat) {
  // 12:00(좌 180°) → 18:00(135°) → 00:00(정점 90°) → 06:00(45°) → 12:00(우 0°)
  const norm = ((hourFloat % 24) + 24) % 24;
  const rel = norm >= 12 ? norm - 12 : norm + 12;
  return 180 - (rel / 24) * 180;
}

function arcPoint(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180;
  return {x: +(cx + r * Math.cos(rad)).toFixed(1), y: +(cy - r * Math.sin(rad)).toFixed(1)};
}

function buildArcSpanPaths(cx, cy, r, startDeg, endDeg, minutes) {
  if (minutes >= 1440) {
    return `<path class="rest-arc-span" d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" />`;
  }
  const pStart = arcPoint(cx, cy, r, startDeg);
  const pEnd = arcPoint(cx, cy, r, endDeg);
  if (startDeg >= endDeg) {
    return `<path class="rest-arc-span" d="M ${pStart.x} ${pStart.y} A ${r} ${r} 0 0 1 ${pEnd.x} ${pEnd.y}" />`;
  }
  // 정오(12:00) 경계를 넘어 우측(0°)에서 좌측(180°)으로 이어지는 구간 분할
  const rightEdge = {x: +(cx + r).toFixed(1), y: cy};
  const leftEdge = {x: +(cx - r).toFixed(1), y: cy};
  return `<path class="rest-arc-span" d="M ${pStart.x} ${pStart.y} A ${r} ${r} 0 0 1 ${rightEdge.x} ${rightEdge.y}" />`
    + `<path class="rest-arc-span" d="M ${leftEdge.x} ${leftEdge.y} A ${r} ${r} 0 0 1 ${pEnd.x} ${pEnd.y}" />`;
}

export function restTimeArcHTML(state, minutes, {mode = 'camp', isOvernight = false} = {}) {
  let startHour = 21, startMin = 0, nowTime = '21:00';
  try {
    const wt = worldTime(state);
    if (wt && Number.isFinite(wt.hour)) {
      startHour = wt.hour;
      startMin = wt.minute || 0;
      nowTime = wt.time;
    }
  } catch { /* fallback */ }
  const safeMins = Math.max(15, Number(minutes) || 60);
  const startTotal = startHour * 60 + startMin;
  const endTotal = startTotal + safeMins;
  const nextDay = Math.floor(endTotal / 1440) > 0;
  const endMod = ((endTotal % 1440) + 1440) % 1440;
  const endHour = Math.floor(endMod / 60);
  const endMin = endMod % 60;
  const endTime = `${String(endHour).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;

  const cx = 190, cy = 108, r = 82;
  const startDeg = clockToArcDeg(startTotal / 60);
  const endDeg = clockToArcDeg(endMod / 60);
  const pStart = arcPoint(cx, cy, r, startDeg);
  const pEnd = arcPoint(cx, cy, r, endDeg);
  const startNight = startHour >= 19 || startHour < 5;
  const endNight = endHour >= 19 || endHour < 5;
  const gradId = `rest-arc-grad-${mode}`;

  const ticks = [
    [12, '정오'],
    [18, '18:00'],
    [0, '자정'],
    [6, '06:00'],
    [11.99, '12:00'],
  ].map(([hr, label]) => {
    const deg = hr === 11.99 ? 0 : clockToArcDeg(hr);
    const p1 = arcPoint(cx, cy, r - 5, deg);
    const p2 = arcPoint(cx, cy, r + 4, deg);
    const pt = arcPoint(cx, cy, r + 16, deg);
    const anchor = deg > 165 ? 'start' : deg < 15 ? 'end' : 'middle';
    const tx = deg > 165 ? pt.x - 10 : deg < 15 ? pt.x + 10 : pt.x;
    return `<line class="rest-arc-tick-line" x1="${p1.x}" y1="${p1.y}" x2="${p2.x}" y2="${p2.y}" />`
      + `<text class="rest-arc-tick" x="${tx}" y="${pt.y}" text-anchor="${anchor}" dominant-baseline="middle">${label}</text>`;
  }).join('');

  const spanText = `${nowTime} → ${nextDay ? '익일 ' : ''}${endTime}`;
  const durText = `${formatRestDuration(safeMins)} ${isOvernight ? '숙면' : '경과'}`;

  return `<svg class="rest-arc-svg" data-ds-svg="chart" viewBox="0 0 380 124" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="var(--ds-status-info, #7FC2DE)" />
        <stop offset="52%" stop-color="var(--ds-p-accent-ember-sub, #E9B98A)" />
        <stop offset="100%" stop-color="var(--ds-accent-solid, #FF6E20)" />
      </linearGradient>
    </defs>
    <circle class="rest-arc-star" cx="88" cy="30" r="1.2" />
    <circle class="rest-arc-star" cx="136" cy="18" r="1.4" />
    <circle class="rest-arc-star" cx="242" cy="17" r="1.3" />
    <circle class="rest-arc-star" cx="292" cy="32" r="1.2" />
    <line class="rest-arc-horizon" x1="28" y1="${cy}" x2="352" y2="${cy}" />
    <path class="rest-arc-track" d="M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}" />
    <path class="rest-arc-inner" d="M ${cx - r + 9} ${cy} A ${r - 9} ${r - 9} 0 0 1 ${cx + r - 9} ${cy}" />
    ${ticks}
    <g stroke="url(#${gradId})">${buildArcSpanPaths(cx, cy, r, startDeg, endDeg, safeMins)}</g>
    <g class="rest-arc-marker is-start" transform="translate(${pStart.x},${pStart.y})">
      <circle r="8" />
      <text x="0" y="0.5" text-anchor="middle" dominant-baseline="middle">${startNight ? '☾' : '☀'}</text>
    </g>
    <g class="rest-arc-marker is-end" transform="translate(${pEnd.x},${pEnd.y})">
      <circle r="9" />
      <text x="0" y="0.5" text-anchor="middle" dominant-baseline="middle">${endNight ? '☾' : '☀'}</text>
    </g>
    <text class="rest-arc-span-label" x="${cx}" y="${cy - 32}" text-anchor="middle">${h(spanText)}</text>
    <text class="rest-arc-dur-label" x="${cx}" y="${cy - 11}" text-anchor="middle">${h(durText)}</text>
  </svg>`;
}

function manaRecoveryRow(info,{full=false}={}) {
  if(info.mp.maximum===null) return '';
  const pool=info.mana || info.mp,unit=info.mana ? '칸' : '';
  const after=pool.after ?? pool.maximum;
  const text=pool.gain>0
    ? `${pool.current} → ${after}/${pool.maximum}${unit} (+${pool.gain}${unit})${full ? ' · 완전 회복' : ''}`
    : `${pool.current}/${pool.maximum}${unit} · 가득 참`;
  return `<li><span>${info.mana ? '마나' : '마나 (MP)'}</span><strong class="dossier-mono${pool.gain>0 ? ' is-gain' : ''}">${text}</strong></li>`;
}

export function chooseCampfireTime(button,state) {
  const doc=button.ownerDocument;
  if (state.pendingReply || doc.querySelector('.campfire-dialog, .inn-dialog')) return;
  const modal=doc.createElement('dialog');
  modal.className='campfire-dialog';
  modal.setAttribute('aria-labelledby','campfire-title');
  const innInfo=innStayPreview(state);
  const inn=innInfo?.inn || townInn(state.place);
  function options(kind,values) {
    return values.map(value=>{
      const wait=kind==='camp-wait';
      const label=wait ? value+'시간' : String(value).padStart(2,'0')+':00';
      return `<label><input type="radio" name="camp-duration" data-kind="${kind}" value="${value}"${wait && value===1 ? ' checked autofocus' : ''}><span>${label}</span></label>`;
    }).join('');
  }
  modal.innerHTML=`<form method="dialog">
    ${popupHead({titleId:'campfire-title',code:'CAMP',titleHTML:'모닥불',closeLabel:'모닥불 닫기',closeAttrs:'data-dialog-close'})}
    <div class="campfire-body">
    <div class="rest-time-arc" data-rest-arc data-rest-mode="camp"></div>
    <fieldset><legend>시간 보내기</legend><div class="campfire-options">${options('camp-wait',CAMP_WAIT_HOURS)}</div></fieldset>
    <fieldset><legend>잠들기 · 다음 날</legend><div class="campfire-options">${options('rest-until-morning',WAKE_HOURS)}</div></fieldset>
    <div class="rest-vital-grid" data-rest-vital-grid></div>
    <ul class="inn-recovery-list campfire-recovery-list" aria-label="모닥불 회복 예정" aria-live="polite"></ul>
    ${inn ? `<p class="campfire-inn-hint">완전 회복·피로 해소·동료 완전 회복은 <strong>${h(inn.name)}</strong>(${innInfo?.free ? '무료' : renderMoney(innInfo ? innInfo.price : inn.price)})에서 숙박할 수 있어.</p>` : ''}
    <p class="campfire-plan" aria-live="polite">예정 시각 <strong class="campfire-arrival"></strong></p>
    <div class="ds-btn-group campfire-actions" data-layout="primary-wide"><button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-act="campfire-cancel">취소</button>
      <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-act="campfire-confirm">시간 보내기</button></div>
    </div>
  </form>`;
  const form=modal.querySelector('form');
  const confirm=form.querySelector('[data-act="campfire-confirm"]');
  const recoveryList=form.querySelector('.campfire-recovery-list');
  const arcHost=form.querySelector('[data-rest-arc]');
  const vitalHost=form.querySelector('[data-rest-vital-grid]');
  function selectedCommand() {
    const radio=form.querySelector(':checked'), value=Number(radio.value), kind=radio.dataset.kind;
    return kind==='camp-wait' ? {kind,hours:value} : {kind,hour:value};
  }
  function preview() {
    const command=selectedCommand();
    const info=campfireRestPreview(state,command);
    if (arcHost) arcHost.innerHTML=restTimeArcHTML(state,info.minutes,{mode:'camp',isOvernight:command.kind==='rest-until-morning'});
    if (vitalHost) vitalHost.innerHTML=homeVitalGridHTML(info,{full:false});
    const rows=[];
    if (info.hp.maximum !== null) {
      rows.push(`<li><span>체력 (HP)</span><strong class="dossier-mono${info.hp.gain > 0 ? ' is-gain' : ''}">${info.hp.gain > 0 ? `${info.hp.current} → ${info.hp.after} (+${info.hp.gain})` : `${info.hp.current}/${info.hp.maximum} · 가득 참`}</strong></li>`);
    }
    rows.push(manaRecoveryRow(info));
    if (info.companions.length) {
      const compText=info.companions.map(c=>`${c.name} ${c.current}→${c.after} (+${c.gain})`).join(', ');
      rows.push(`<li><span>동행자 회복</span><strong class="dossier-mono is-gain">${h(compText)}</strong></li>`);
    }
    rows.push(`<li><span>${info.mana ? '체력 회복 비율' : '회복 비율'}</span><strong class="dossier-mono">본인 ${info.playerPercent}%${info.companions.length ? ` · 동료 ${info.companionPercent}%` : ''}${info.capped ? ' · 상한 적용' : ''}</strong></li>`);
    if(info.mana) rows.push(`<li><span>마나 회복 기준</span><strong class="dossier-mono">1시간당 ${CAMPFIRE_MANA_SLOTS_PER_HOUR}칸 · 한 번에 최대 ${CAMPFIRE_MAX_EFFECTIVE_HOURS*CAMPFIRE_MANA_SLOTS_PER_HOUR}칸</strong></li>`);
    recoveryList.innerHTML=rows.join('');
    form.querySelector('.campfire-arrival').textContent=`${info.plan.label} (${formatRestDuration(info.minutes)})`;
    confirm.textContent=command.kind==='camp-wait' ? '시간 보내기' : '잠들기';
  }
  preview();
  form.addEventListener('change',preview);
  modal.addEventListener('keydown',event=>{
    if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
  });
  form.querySelector('[data-act="campfire-cancel"]').addEventListener('click',()=>modal.close());
  form.querySelector('[data-dialog-close]').addEventListener('click',()=>modal.close());
  return new Promise(resolve=>{
    let chosen;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if (!modal.open || confirm.disabled) return;
      chosen=selectedCommand();
      confirm.disabled=true;
      modal.close();
    });
    modal.addEventListener('close',()=>{
      modal.remove();
      if (!chosen && button.isConnected) button.focus({preventScroll:true});
      resolve(chosen);
    },{once:true});
    doc.body.append(modal);
    modal.showModal();
  });
}

function napOptionsHTML() {
  return NAP_HOURS.map(hours =>
    `<label><input type="radio" name="inn-rest-choice" data-kind="nap" value="${hours}"><span>${hours}시간</span></label>`
  ).join('');
}

function wakeOptionsHTML() {
  return WAKE_HOURS.map(hour => {
    const label = String(hour).padStart(2, '0') + ':00';
    return `<label><input type="radio" name="inn-rest-choice" data-kind="inn-rest" value="${hour}"${hour === 8 ? ' checked autofocus' : ''}><span>${label}</span></label>`;
  }).join('');
}

function homeVitalGridHTML(preview, {full = true} = {}) {
  const hpCur = preview.hp.current ?? 0;
  const hpMax = preview.hp.maximum;
  const hpGain = preview.hp.gain || 0;
  const hpAfter = full ? hpMax : (preview.hp.after ?? hpCur + hpGain);
  const hpPct = hpMax > 0 ? Math.max(0, Math.min(100, Math.round((hpCur / hpMax) * 100))) : 100;
  const hpAfterPct = hpMax > 0 ? Math.max(hpPct, Math.min(100, Math.round((hpAfter / hpMax) * 100))) : 100;
  const hpCard = hpMax !== null
    ? `<div class="home-vital-card">
        <div class="home-vital-head">
          <span class="home-vital-label">체력</span>
          <span class="home-vital-vals dossier-mono"><strong>${hpGain > 0 ? `${h(hpCur)} → ${h(hpAfter)}` : `${h(hpCur)}/${h(hpMax)}`}</strong><em class="home-vital-delta${hpGain > 0 ? ' is-ok' : ''}">${hpGain > 0 ? `+${h(hpGain)}` : (hpCur >= hpMax ? '가득 참' : '+0')}</em></span>
        </div>
        <div class="home-gauge-track" aria-hidden="true">
          ${hpGain > 0 ? `<div class="home-gauge-gain is-hp" style="width:${hpAfterPct}%"></div>` : ''}
          <div class="home-gauge-cur is-hp" style="width:${hpPct}%"></div>
        </div>
      </div>`
    : '';

  let manaCard = '';
  if (preview.mp.maximum !== null) {
    if (preview.mana) {
      const mCur = preview.mana.current;
      const mMax = preview.mana.maximum;
      const mGain = preview.mana.gain || 0;
      const mAfter = full ? mMax : (preview.mana.after ?? mCur + mGain);
      const pips = Array.from({length: mMax}, (_, idx) => {
        const cls = idx < mCur ? 'is-current' : idx < mAfter ? 'is-gain' : '';
        return `<span class="home-mana-pip${cls ? ' ' + cls : ''}"></span>`;
      }).join('');
      manaCard = `<div class="home-vital-card">
        <div class="home-vital-head">
          <span class="home-vital-label">마나</span>
          <span class="home-vital-vals dossier-mono"><strong>${mGain > 0 ? `${h(mCur)} → ${h(mAfter)}칸` : `${h(mCur)}/${h(mMax)}칸`}</strong><em class="home-vital-delta${mGain > 0 ? ' is-sky' : ''}">${mGain > 0 ? `+${h(mGain)}칸` : (mCur >= mMax ? '가득 참' : '+0칸')}</em></span>
        </div>
        <div class="home-mana-pips" aria-hidden="true">${pips}</div>
      </div>`;
    } else {
      const mCur = preview.mp.current ?? 0;
      const mMax = preview.mp.maximum;
      const mGain = preview.mp.gain || 0;
      const mAfter = full ? mMax : (preview.mp.after ?? mCur + mGain);
      const mPct = mMax > 0 ? Math.max(0, Math.min(100, Math.round((mCur / mMax) * 100))) : 100;
      const mAfterPct = mMax > 0 ? Math.max(mPct, Math.min(100, Math.round((mAfter / mMax) * 100))) : 100;
      manaCard = `<div class="home-vital-card">
        <div class="home-vital-head">
          <span class="home-vital-label">마나</span>
          <span class="home-vital-vals dossier-mono"><strong>${mGain > 0 ? `${h(mCur)} → ${h(mAfter)}` : `${h(mCur)}/${h(mMax)}`}</strong><em class="home-vital-delta${mGain > 0 ? ' is-sky' : ''}">${mGain > 0 ? `+${h(mGain)}` : (mCur >= mMax ? '가득 참' : '+0')}</em></span>
        </div>
        <div class="home-gauge-track" aria-hidden="true">
          ${mGain > 0 ? `<div class="home-gauge-gain is-mp" style="width:${mAfterPct}%"></div>` : ''}
          <div class="home-gauge-cur is-mp" style="width:${mPct}%"></div>
        </div>
      </div>`;
    }
  }
  return hpCard + manaCard;
}

function homeStatusChipsHTML(info, napPreview = null) {
  if (napPreview) {
    const chips = [];
    if (napPreview.companions.length) {
      chips.push(`<span class="home-status-chip is-gain">동행자 회복 · ${h(napPreview.companions.map(c => `${c.name} ${c.current}→${c.after} (+${c.gain})`).join(', '))}</span>`);
    }
    chips.push('<span class="home-status-chip">낮잠은 시간당 체력 10% · 마나 1칸 회복 (환경 해소·아침 버프는 다음 날 숙박 시)</span>');
    return chips.join('');
  }
  const exposures = [
    info.exposure.fatigue > 0 && `환경 피로 ${info.exposure.fatigue}`,
    info.exposure.wet > 0 && `젖음 ${info.exposure.wet}`,
    info.exposure.wind > 0 && `바람 피로 ${info.exposure.wind}`,
  ].filter(Boolean);
  return [
    exposures.length
      ? `<span class="home-status-chip is-gain">환경 상태 · ${h(exposures.join(' · '))} → 해소</span>`
      : '<span class="home-status-chip">환경 상태 · 쾌적 (이상 없음)</span>',
    ...(info.companions.length
      ? [`<span class="home-status-chip is-gain">동행자 완전 회복 · ${h(info.companions.map(c => `${c.name} ${c.current}→${c.maximum}`).join(', '))}</span>`]
      : []),
  ].join('');
}

export function homeDwellingDialogHTML(state, info) {
  const cityName = info.homeCityName || placeById[state.place]?.name || '주거 도시';
  const art = placeById[info.homeCityId || state.place]?.art || '';
  const vitalCards = homeVitalGridHTML(info, {full: true});
  const statusChips = homeStatusChipsHTML(info);

  const perkItems = [
    {tag: '휴식 버프', title: '집밥의 여운', desc: info.homeMorningBuffDesc || '환경 피로 경감', tone: 'ok'},
    ...(info.homePerkTitle ? [{tag: '도시 특전', title: info.homePerkTitle, desc: info.homePerkSummary, tone: 'em'}] : []),
    ...(info.homeResidentBenefit ? [{tag: '상시 단골', title: `${cityName} 주민 혜택`, desc: info.homeResidentBenefit, tone: 'sub'}] : []),
  ];
  if (info.focusBonus) {
    const byName = info.focusBy?.stage === '시설' || info.focusBy?.stage === '주거 도시'
      ? info.focusBy.name
      : info.focusBy?.name
        ? `${info.focusBy.name} ${info.focusBy.stage || '연인'}`
        : '연인';
    perkItems.push({tag: '기상 집중', title: `${byName} 보너스`, desc: '다음 판정 집중(+1) 부여', tone: 'sky'});
  }
  if (info.homePetBonus) {
    perkItems.push({tag: '동행 펫', title: '주간 정 보너스', desc: `동행 중인 ${info.homePetBonus.name}와 거처 휴식 시 정 상승`, tone: 'sky'});
  }
  const perkRowsHTML = perkItems.map(item =>
    `<li class="home-perk-row"><span class="home-perk-badge is-${item.tone} dossier-mono">${h(item.tag)}</span><div class="home-perk-copy"><strong>${h(item.title)}</strong><span class="home-perk-sep" aria-hidden="true">·</span><span>${h(item.desc)}</span></div></li>`
  ).join('');

  return `<form method="dialog" class="home-dialog-form">
    <header class="home-hero">
      ${art ? `<img class="home-hero-art" src="${h(art)}" alt="" aria-hidden="true">` : ''}
      <div class="home-hero-top">
        <div class="home-hero-id">
          <span class="home-hero-sigil" aria-hidden="true">${sigil('home')}</span>
          <div class="home-hero-titles">
            <div class="home-hero-kicker-row">
              <span class="home-hero-kicker">내 거처 · ${h(cityName)}</span>
              <span class="ds-badge ds-badge--status home-free-badge dossier-mono" data-tone="success">무료 휴식</span>
            </div>
            <h2 id="inn-title">${h(info.inn.name)}</h2>
          </div>
        </div>
        <button type="button" class="ds-btn ds-btn--icon ds-btn--sm window-control popup-close" aria-label="내 거처 창 닫기" title="닫기" data-dialog-close>${dsIcon('x', {size: 'sm'})}</button>
      </div>
      <p class="home-hero-flavor">${h(info.inn.flavor)}</p>
    </header>
    <div class="campfire-body home-dialog-body">
      <section class="home-section" aria-label="휴식 회복 예정">
        <div class="home-section-head">
          <h3><i aria-hidden="true">✦</i>휴식 회복 예정</h3>
          <span class="home-section-sub dossier-mono" data-home-recovery-sub>다음 날 아침 완전 회복</span>
        </div>
        ${vitalCards ? `<div class="home-vital-grid" data-home-vital-grid>${vitalCards}</div>` : ''}
        <div class="home-status-chips" data-home-status-chips>${statusChips}</div>
      </section>
      <section class="home-section" data-home-perks-section aria-label="주거 도시 혜택">
        <div class="home-section-head">
          <h3><i class="is-sub" aria-hidden="true">✦</i>주거 도시 혜택</h3>
          <span class="home-section-sub is-sub dossier-mono" data-home-perks-sub>${h(cityName)} 단골</span>
        </div>
        <ul class="home-perk-list">${perkRowsHTML}</ul>
      </section>
      <fieldset class="home-nap-group">
        <legend>낮잠자기</legend>
        <div class="campfire-options">${napOptionsHTML()}</div>
      </fieldset>
      <div class="rest-time-arc is-compact" data-rest-arc data-rest-mode="home"></div>
      <fieldset class="home-wake-group">
        <div class="home-wake-head">
          <legend>기상 시각 · 다음 날 아침</legend>
          <p class="campfire-plan" aria-live="polite">예정 <strong class="campfire-arrival dossier-mono"></strong></p>
        </div>
        <div class="campfire-options">${wakeOptionsHTML()}</div>
      </fieldset>
      ${info.blocked ? `<p class="inn-blocked" role="alert">${h(info.blocked)}</p>` : ''}
      <div class="ds-btn-group campfire-actions home-primary-actions" data-layout="primary-wide">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-act="inn-cancel">취소</button>
        <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-act="inn-confirm"${info.blocked ? ' disabled' : ''}>거처에서 쉬기 · 무료</button>
      </div>
    </div>
    <footer class="home-manage-bar" data-ds-btn-group data-layout="hug" aria-label="거처 관리">
      <button type="button" class="ds-btn ds-btn--ghost ds-btn--sm home-util-btn" data-act="inn-edit-home">${dsIcon('edit', {size: 'xs'})}<span>거처 설정</span></button>
      <button type="button" class="ds-btn ds-btn--danger ds-btn--sm home-util-btn is-danger" data-act="inn-leave-home" data-id="${h(info.homeCityId)}" data-revision="${h(state.field?.revision ?? 0)}" title="${h(cityName + ' 「' + info.inn.name + '」 거처 정리 · 비용 없음')}"${state.pendingReply ? ' disabled' : ''}>${dsIcon('key', {size: 'xs'})}<span>거처 정리</span></button>
    </footer>
  </form>`;
}

function townInnRecoveryRowsHTML(info, napPreview = null) {
  const rows = [];
  if (napPreview) {
    if (napPreview.hp.maximum !== null) {
      rows.push(`<li class="is-vital-dup"><span>체력 (HP)</span><strong class="dossier-mono${napPreview.hp.gain > 0 ? ' is-gain' : ''}">${napPreview.hp.gain > 0 ? `${napPreview.hp.current} → ${napPreview.hp.after} (+${napPreview.hp.gain})` : `${napPreview.hp.current}/${napPreview.hp.maximum} · 가득 참`}</strong></li>`);
    }
    rows.push(manaRecoveryRow(napPreview).replace('<li>', '<li class="is-vital-dup">'));
    if (napPreview.companions.length) {
      const compText = napPreview.companions.map(c => `${c.name} ${c.current}→${c.after} (+${c.gain})`).join(', ');
      rows.push(`<li><span>동행자 회복</span><strong class="dossier-mono is-gain">${h(compText)}</strong></li>`);
    }
    rows.push(`<li><span>낮잠 회복</span><strong class="dossier-mono">무료 · 본인 ${napPreview.playerPercent}%${napPreview.companions.length ? ` · 동료 ${napPreview.companionPercent}%` : ''}</strong></li>`);
    return rows.join('');
  }
  if (info.hp.maximum !== null) {
    rows.push(`<li class="is-vital-dup"><span>체력 (HP)</span><strong class="dossier-mono${info.hp.gain > 0 ? ' is-gain' : ''}">${info.hp.gain > 0 ? `${info.hp.current} → ${info.hp.maximum} (+${info.hp.gain})` : `${info.hp.current}/${info.hp.maximum} · 가득 참`}</strong></li>`);
  }
  rows.push(manaRecoveryRow(info,{full:true}).replace('<li>', '<li class="is-vital-dup">'));
  const exposures = [
    info.exposure.fatigue > 0 && `환경 피로 ${info.exposure.fatigue}`,
    info.exposure.wet > 0 && `젖음 ${info.exposure.wet}`,
    info.exposure.wind > 0 && `바람 피로 ${info.exposure.wind}`,
  ].filter(Boolean);
  rows.push(`<li><span>환경 상태</span><strong class="dossier-mono${exposures.length ? ' is-gain' : ''}">${exposures.length ? `${h(exposures.join(' · '))} → 해소` : '이상 없음'}</strong></li>`);
  if (info.companions.length) {
    const compText = info.companions.map(c => `${c.name} ${c.current}→${c.maximum}`).join(', ');
    rows.push(`<li><span>동행자 회복</span><strong class="dossier-mono is-gain">${h(compText)}</strong></li>`);
  }
  if (info.focusBonus) {
    const byName = info.focusBy?.stage === '시설' || info.focusBy?.stage === '주거 도시'
      ? info.focusBy.name
      : info.focusBy?.name
        ? `${info.focusBy.name} ${info.focusBy.stage || '연인'}`
        : '연인';
    rows.push(`<li><span>${h(byName)} 기상 보너스</span><strong class="dossier-mono is-gain">다음 판정 집중(+1) 부여</strong></li>`);
  }
  return rows.join('');
}

export function chooseInnStay(button, state) {
  const doc = button.ownerDocument;
  const info = innStayPreview(state, 8);
  if (!info || state.pendingReply || doc.querySelector('.campfire-dialog, .inn-dialog')) return;
  const modal = doc.createElement('dialog');
  modal.className = info.isHome ? 'campfire-dialog inn-dialog is-home-dialog' : 'campfire-dialog inn-dialog';
  modal.setAttribute('aria-labelledby', 'inn-title');

  const overnightLabel = info.isHome ? '거처에서 쉬기 · 무료' : info.free ? '숙박하기 · 무료' : `숙박하기 · ${formatCompactMoney(info.price)}`;
  if (info.isHome) {
    modal.innerHTML = homeDwellingDialogHTML(state, info);
  } else {
    const discountTag = info.free && info.discountBy
      ? ` <em class="inn-discount-tag dossier-mono">${h(info.discountBy.name)} 무료</em>`
      : info.discount > 0 && info.discountBy
        ? ` <em class="inn-discount-tag dossier-mono">${h(info.discountBy.name)} 할인 −${h(formatCompactMoney(info.discount))}</em>`
        : '';
    const origPriceHTML = info.discount > 0 ? `<s class="inn-price-orig">${h(formatCompactMoney(info.basePrice))}</s> ` : '';
    const priceDisplay = info.free ? '<strong class="dossier-mono">무료</strong>' : renderMoney(info.price);
    const cityName = placeById[state.place]?.name || '마을';
    const stampUrl = diaryStampUrl(state.place);
    let dayLabel = '';
    try {
      const wt = worldTime(state);
      if (wt?.day) dayLabel = ` · 제${wt.day}일차`;
    } catch { /* ignore */ }

    modal.innerHTML = `<form method="dialog">
      ${popupHead({titleId:'inn-title',code:'INN',titleHTML:h(info.inn.name),closeLabel:'휴식 창 닫기',closeAttrs:'data-dialog-close'})}
      <div class="campfire-body">
      <div class="rest-time-arc" data-rest-arc data-rest-mode="inn"></div>
      <section class="inn-ledger-card" data-surface="parchment" aria-label="여관 숙박부">
        <div class="inn-ledger-top">
          <div class="inn-ledger-meta">
            <span class="inn-ledger-kicker dossier-mono">${h(cityName)} 숙박원장${h(dayLabel)}</span>
            <p class="inn-flavor">${h(info.inn.flavor)}</p>
          </div>
          ${stampUrl
            ? `<span class="inn-ledger-stamp" aria-hidden="true"><img src="${h(stampUrl)}" alt="" width="48" height="54"></span>`
            : `<span class="inn-ledger-seal dossier-mono" aria-hidden="true"><span>${h(cityName.slice(0, 4))}</span><small>숙박</small></span>`}
        </div>
        <div class="inn-cost-row">
          <span>1박 숙박비 ${origPriceHTML}${priceDisplay}${discountTag}</span>
          <span class="inn-wallet">보유 ${renderMoney(info.coins, {balance: true})}</span>
        </div>
        <div class="rest-vital-grid is-parchment" data-inn-vital-grid>${homeVitalGridHTML(info, {full: true})}</div>
        <ul class="inn-recovery-list" aria-label="숙박 회복 예정">${townInnRecoveryRowsHTML(info)}</ul>
      </section>
      <fieldset class="home-nap-group"><legend>낮잠자기</legend><div class="campfire-options">${napOptionsHTML()}</div></fieldset>
      <fieldset><legend>기상 시각 · 다음 날 아침</legend><div class="campfire-options">${wakeOptionsHTML()}</div></fieldset>
      <p class="campfire-plan" aria-live="polite">기상 예정 <strong class="campfire-arrival"></strong></p>
      ${info.blocked ? `<p class="inn-blocked" role="alert">${h(info.blocked)}</p>` : ''}
      <div class="ds-btn-group campfire-actions" data-layout="primary-wide">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-act="inn-cancel">취소</button>
        <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-act="inn-confirm"${info.blocked ? ' disabled' : ''}>${overnightLabel}</button>
      </div>
      </div>
    </form>`;
  }

  const form = modal.querySelector('form');
  const confirm = form.querySelector('[data-act="inn-confirm"]');
  const blockedNote = form.querySelector('.inn-blocked');
  const arcHost = form.querySelector('[data-rest-arc]');
  function selectedRestCommand() {
    const radio = form.querySelector('input[name="inn-rest-choice"]:checked');
    const value = Number(radio?.value || 8);
    return radio?.dataset.kind === 'nap' ? {kind: 'nap', hours: value} : {kind: 'inn-rest', hour: value};
  }
  function syncPreview() {
    const command = selectedRestCommand();
    const isNap = command.kind === 'nap';
    if (isNap) {
      const nap = campfireRestPreview(state, command);
      if (arcHost) arcHost.innerHTML = restTimeArcHTML(state, nap.minutes, {mode: info.isHome ? 'home' : 'inn', isOvernight: false});
      form.querySelector('.campfire-arrival').textContent = `${nap.plan.label} (${formatRestDuration(nap.minutes)})`;
      if (info.isHome) {
        const sub = form.querySelector('[data-home-recovery-sub]');
        if (sub) sub.textContent = `낮잠 ${command.hours}시간 · 체력 ${nap.playerPercent}% 회복`;
        const grid = form.querySelector('[data-home-vital-grid]');
        if (grid) grid.innerHTML = homeVitalGridHTML(nap, {full: false});
        const chips = form.querySelector('[data-home-status-chips]');
        if (chips) chips.innerHTML = homeStatusChipsHTML(info, nap);
        form.querySelector('[data-home-perks-section]')?.classList.add('is-nap-inactive');
        const perksSub = form.querySelector('[data-home-perks-sub]');
        if (perksSub) perksSub.textContent = '다음 날 아침 휴식 시 적용';
      } else {
        const vGrid = form.querySelector('[data-inn-vital-grid]');
        if (vGrid) vGrid.innerHTML = homeVitalGridHTML(nap, {full: false});
        const list = form.querySelector('.inn-recovery-list');
        if (list) list.innerHTML = townInnRecoveryRowsHTML(info, nap);
      }
      if (blockedNote) blockedNote.hidden = !state.pendingReply;
      confirm.disabled = Boolean(state.pendingReply);
      confirm.textContent = info.isHome ? `거처에서 낮잠 자기 · ${command.hours}시간` : `낮잠 자기 · ${command.hours}시간 · 무료`;
      return;
    }
    const plan = restPlan(state, {kind: 'rest-until-morning', hour: command.hour});
    if (arcHost) arcHost.innerHTML = restTimeArcHTML(state, plan.minutes, {mode: info.isHome ? 'home' : 'inn', isOvernight: true});
    form.querySelector('.campfire-arrival').textContent = plan.label;
    if (info.isHome) {
      const sub = form.querySelector('[data-home-recovery-sub]');
      if (sub) sub.textContent = '다음 날 아침 완전 회복';
      const grid = form.querySelector('[data-home-vital-grid]');
      if (grid) grid.innerHTML = homeVitalGridHTML(info, {full: true});
      const chips = form.querySelector('[data-home-status-chips]');
      if (chips) chips.innerHTML = homeStatusChipsHTML(info);
      form.querySelector('[data-home-perks-section]')?.classList.remove('is-nap-inactive');
      const perksSub = form.querySelector('[data-home-perks-sub]');
      if (perksSub) perksSub.textContent = `${info.homeCityName || placeById[state.place]?.name || '주거 도시'} 단골`;
    } else {
      const vGrid = form.querySelector('[data-inn-vital-grid]');
      if (vGrid) vGrid.innerHTML = homeVitalGridHTML(info, {full: true});
      const list = form.querySelector('.inn-recovery-list');
      if (list) list.innerHTML = townInnRecoveryRowsHTML(info);
    }
    if (blockedNote) blockedNote.hidden = false;
    confirm.disabled = Boolean(info.blocked);
    confirm.textContent = overnightLabel;
  }
  syncPreview();
  form.addEventListener('change', syncPreview);
  modal.addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  form.querySelector('[data-act="inn-cancel"]').addEventListener('click', () => modal.close());
  form.querySelector('[data-dialog-close]').addEventListener('click', () => modal.close());

  return new Promise(resolve => {
    let chosen;
    form.querySelector('[data-act="inn-edit-home"]')?.addEventListener('click', () => {
      if (!modal.open) return;
      chosen = {kind: 'edit-home'};
      modal.close();
    });
    form.querySelector('[data-act="inn-leave-home"]')?.addEventListener('click', () => {
      if (!modal.open) return;
      chosen = {
        kind: 'leave-home',
        id: info.homeCityId,
        cityName: info.homeCityName,
        dwelling: info.inn.name,
        revision: state.field?.revision ?? 0,
      };
      modal.close();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!modal.open || confirm.disabled) return;
      chosen = selectedRestCommand();
      confirm.disabled = true;
      modal.close();
    });
    modal.addEventListener('close', () => {
      modal.remove();
      if (!chosen && button.isConnected) button.focus({preventScroll: true});
      resolve(chosen);
    }, {once: true});
    doc.body.append(modal);
    modal.showModal();
  });
}
