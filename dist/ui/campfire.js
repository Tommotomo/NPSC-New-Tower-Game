import {CAMP_WAIT_HOURS, WAKE_HOURS, restPlan} from '../game/world-clock.js';
import {campfireRestPreview,CAMPFIRE_MANA_SLOTS_PER_HOUR,CAMPFIRE_MAX_EFFECTIVE_HOURS} from '../game/campfire.js';
import {innStayPreview, townInn} from '../game/town-inns.js';
import {renderMoney} from './money.js';
import {escapeHTML as h, popupHead} from './shared.js';

function formatRestDuration(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins ? `${hours}시간 ${mins}분` : `${hours}시간`;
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
    <fieldset><legend>시간 보내기</legend><div class="campfire-options">${options('camp-wait',CAMP_WAIT_HOURS)}</div></fieldset>
    <fieldset><legend>잠들기 · 다음 날</legend><div class="campfire-options">${options('rest-until-morning',WAKE_HOURS)}</div></fieldset>
    <ul class="inn-recovery-list campfire-recovery-list" aria-label="모닥불 회복 예정" aria-live="polite"></ul>
    ${inn ? `<p class="campfire-inn-hint">완전 회복·피로 해소·동료 완전 회복은 <strong>${h(inn.name)}</strong>(${innInfo?.free ? '무료' : `동화 ${innInfo ? innInfo.price : inn.price}닢`})에서 숙박할 수 있어.</p>` : ''}
    <p class="campfire-plan" aria-live="polite">예정 시각 <strong class="campfire-arrival"></strong></p>
    <div class="campfire-actions"><button type="button" data-act="campfire-cancel">취소</button>
      <button type="submit" data-act="campfire-confirm">시간 보내기</button></div>
    </div>
  </form>`;
  const form=modal.querySelector('form');
  const confirm=form.querySelector('[data-act="campfire-confirm"]');
  const recoveryList=form.querySelector('.campfire-recovery-list');
  function selectedCommand() {
    const radio=form.querySelector(':checked'), value=Number(radio.value), kind=radio.dataset.kind;
    return kind==='camp-wait' ? {kind,hours:value} : {kind,hour:value};
  }
  function preview() {
    const command=selectedCommand();
    const info=campfireRestPreview(state,command);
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

export function chooseInnStay(button, state) {
  const doc = button.ownerDocument;
  const info = innStayPreview(state, 8);
  if (!info || state.pendingReply || doc.querySelector('.campfire-dialog, .inn-dialog')) return;
  const modal = doc.createElement('dialog');
  modal.className = 'campfire-dialog inn-dialog';
  modal.setAttribute('aria-labelledby', 'inn-title');

  const recoveryRows = [];
  if (info.hp.maximum !== null) {
    recoveryRows.push(`<li><span>체력 (HP)</span><strong class="dossier-mono${info.hp.gain > 0 ? ' is-gain' : ''}">${info.hp.gain > 0 ? `${info.hp.current} → ${info.hp.maximum} (+${info.hp.gain})` : `${info.hp.current}/${info.hp.maximum} · 가득 참`}</strong></li>`);
  }
  recoveryRows.push(manaRecoveryRow(info,{full:true}));
  const exposures = [
    info.exposure.fatigue > 0 && `환경 피로 ${info.exposure.fatigue}`,
    info.exposure.wet > 0 && `젖음 ${info.exposure.wet}`,
    info.exposure.wind > 0 && `바람 피로 ${info.exposure.wind}`,
  ].filter(Boolean);
  recoveryRows.push(`<li><span>환경 상태</span><strong class="dossier-mono${exposures.length ? ' is-gain' : ''}">${exposures.length ? `${h(exposures.join(' · '))} → 해소` : '이상 없음'}</strong></li>`);
  if (info.companions.length) {
    const compText = info.companions.map(c => `${c.name} ${c.current}→${c.maximum}`).join(', ');
    recoveryRows.push(`<li><span>동행자 회복</span><strong class="dossier-mono is-gain">${h(compText)}</strong></li>`);
  }
  if (info.isHome) {
    recoveryRows.push(`<li><span>주거 도시 혜택</span><strong class="dossier-mono is-gain">집밥의 여운 (환경 피로 경감)</strong></li>`);
    if (info.homePerkTitle) {
      recoveryRows.push(`<li><span>${h(info.homePerkTitle)}</span><strong class="dossier-mono is-gain">${h(info.homePerkSummary)}</strong></li>`);
    }
  }
  if (info.focusBonus) {
    const byName = info.focusBy?.stage === '시설' || info.focusBy?.stage === '주거 도시'
      ? info.focusBy.name
      : info.focusBy?.name
        ? `${info.focusBy.name} ${info.focusBy.stage || '연인'}`
        : '연인';
    recoveryRows.push(`<li><span>${h(byName)} 기상 보너스</span><strong class="dossier-mono is-gain">다음 판정 집중(+1) 부여</strong></li>`);
  }

  const wakeOptions = WAKE_HOURS.map(hour => {
    const label = String(hour).padStart(2, '0') + ':00';
    return `<label><input type="radio" name="inn-wake" value="${hour}"${hour === 8 ? ' checked autofocus' : ''}><span>${label}</span></label>`;
  }).join('');

  const discountTag = info.free && info.discountBy
    ? ` <em class="inn-discount-tag dossier-mono">${h(info.discountBy.name)} 무료</em>`
    : info.discount > 0 && info.discountBy
      ? ` <em class="inn-discount-tag dossier-mono">${h(info.discountBy.name)} 할인 −${h(info.discount)}닢</em>`
      : '';
  const origPriceHTML = info.discount > 0 ? `<s class="inn-price-orig">${h(info.basePrice)}</s> ` : '';
  const priceDisplay = info.free ? '<strong class="dossier-mono">무료</strong>' : renderMoney(info.price);
  const submitLabel = info.isHome ? '거처에서 쉬기 · 무료' : info.free ? '숙박하기 · 무료' : `숙박하기 · 동화 ${info.price}닢`;

  modal.innerHTML = `<form method="dialog">
    ${popupHead({titleId:'inn-title',code:info.isHome ? 'HOME' : 'INN',titleHTML:h(info.isHome ? '내 거처 · '+info.inn.name : info.inn.name),closeLabel:'휴식 창 닫기',closeAttrs:'data-dialog-close'})}
    <div class="campfire-body">
    <p class="inn-flavor">${h(info.inn.flavor)}</p>
    <div class="inn-cost-row">
      <span>1박 숙박비 ${origPriceHTML}${priceDisplay}${discountTag}</span>
      <span class="inn-wallet">보유 ${renderMoney(info.coins, {balance: true})}</span>
    </div>
    <ul class="inn-recovery-list" aria-label="숙박 회복 예정">${recoveryRows.join('')}</ul>
    <fieldset><legend>기상 시각 · 다음 날 아침</legend><div class="campfire-options">${wakeOptions}</div></fieldset>
    <p class="campfire-plan" aria-live="polite">기상 예정 <strong class="campfire-arrival"></strong></p>
    ${info.blocked ? `<p class="inn-blocked" role="alert">${h(info.blocked)}</p>` : ''}
    <div class="campfire-actions">
      ${info.isHome ? '<button type="button" data-act="inn-edit-home">거처 설정</button>' : ''}
      <button type="button" data-act="inn-cancel">취소</button>
      <button type="submit" data-act="inn-confirm"${info.blocked ? ' disabled' : ''}>${submitLabel}</button>
    </div>
    </div>
  </form>`;

  const form = modal.querySelector('form');
  const confirm = form.querySelector('[data-act="inn-confirm"]');
  function selectedHour() {
    return Number(form.querySelector('input[name="inn-wake"]:checked')?.value || 8);
  }
  function syncPreview() {
    const plan = restPlan(state, {kind: 'rest-until-morning', hour: selectedHour()});
    form.querySelector('.campfire-arrival').textContent = plan.label;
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
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!modal.open || confirm.disabled) return;
      chosen = {kind: 'inn-rest', hour: selectedHour()};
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
