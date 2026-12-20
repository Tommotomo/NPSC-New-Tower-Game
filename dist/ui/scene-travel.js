import {escapeHTML as h, popupHead} from './shared.js';
import {placeById} from '../game/data.js';
import {continentInfo, continentOf} from '../game/continents-data.js';
import {formatWorldClock} from '../game/world-clock.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {diaryStampUrl} from './residence-art.js';

export function voyageTicketHTML(state, quote) {
  const route = quote.route;
  const isAir = route.kind === 'air';
  const isStrait = route.kind === 'strait';
  const fromPlace = placeById[quote.from] || {name: quote.from, region: ''};
  const toPlace = placeById[quote.to] || {name: quote.toName, region: ''};
  const fromCont = continentInfo(continentOf(quote.from));
  const toCont = quote.toContinent || continentInfo(continentOf(quote.to));
  const stampUrl = diaryStampUrl(quote.from);
  const routeSerial = String(route.id || 'VOYAGE').replace(/^v\./, 'V-').toUpperCase();
  const modeLabel = isAir ? '하늘 기류 비행' : isStrait ? '해협 횡단' : '원양 항해';
  const departVerb = isAir ? '이륙' : '출항';
  const arriveVerb = isAir ? '착륙' : '입항';

  let scheduleHTML = `<span class="voyage-ticket-sched-dur dossier-mono">${quote.hours}시간 ${isAir ? '비행' : '항해'}</span>`;
  try {
    if (state?.clock) {
      const departClock = formatWorldClock(state);
      const arriveClock = formatWorldClock({clock: {...state.clock, elapsedMinutes: state.clock.elapsedMinutes + quote.minutes}});
      scheduleHTML = `<span>${h(departClock)} ${departVerb}</span><span class="voyage-ticket-sched-arrow" aria-hidden="true">→</span><strong class="voyage-ticket-sched-arr">${h(arriveClock)} ${arriveVerb}</strong>`;
    }
  } catch { /* fallback */ }

  const notes = [];
  if (route.evenDayOnly) notes.push('짝수 날 운항');
  if (Array.isArray(quote.notes) && quote.notes.length) notes.push(...quote.notes);
  const notesHTML = notes.length
    ? `<div class="voyage-ticket-notes">${notes.map(n => `<span class="voyage-ticket-note dossier-mono">${h(n)}</span>`).join('')}</div>`
    : '';
  const coins = state?.field?.coins ?? 0;

  return `<div class="voyage-ticket-wrap">
    <article class="voyage-ticket${isAir ? ' is-air' : ''}" data-surface="parchment" aria-label="${h(route.name)} 승선권">
      <img class="voyage-ticket-compass" src="./assets/mail/ocean-compass.svg" alt="" aria-hidden="true">
      <div class="voyage-ticket-frame">
        <div class="voyage-ticket-main">
          <div class="voyage-ticket-top">
            <div class="voyage-ticket-id">
              <span class="voyage-ticket-serial dossier-mono">NO. ${h(routeSerial)} · ${isAir ? '뜬돌 기류원부' : '원양 해로원부'}</span>
              <strong class="voyage-ticket-route">${h(route.name)} <small>${h(route.vessel)}</small></strong>
            </div>
            <span class="voyage-ticket-dur dossier-mono">${quote.hours}시간 ${isAir ? '비행' : '항해'}</span>
          </div>

          <div class="voyage-ticket-ports">
            <div class="voyage-ticket-port">
              <span class="voyage-ticket-port-kicker">${departVerb}지</span>
              <strong class="voyage-ticket-port-name">${h(fromPlace.name)}</strong>
              <span class="voyage-ticket-port-sub">${h(fromCont.name)}${fromPlace.region ? ' · ' + h(fromPlace.region) : ''}</span>
            </div>
            <div class="voyage-ticket-lane" aria-hidden="true">
              <span class="voyage-ticket-lane-line"><i>✦</i></span>
              <span class="voyage-ticket-lane-tag dossier-mono">${modeLabel}</span>
            </div>
            <div class="voyage-ticket-port is-dest">
              <span class="voyage-ticket-port-kicker">도착지</span>
              <strong class="voyage-ticket-port-name">${h(toPlace.name)}</strong>
              <span class="voyage-ticket-port-sub">${h(toCont.name)} · ${h(toCont.climate || '')}</span>
            </div>
          </div>

          <div class="voyage-ticket-sched dossier-mono">${scheduleHTML}</div>
          ${notesHTML}
          ${route.prose ? `<p class="voyage-ticket-prose">“${h(route.prose)}”</p>` : ''}
        </div>

        <aside class="voyage-ticket-stub" aria-label="승선 검표권">
          <div class="voyage-ticket-stub-top">
            <div>
              <span class="voyage-ticket-stub-kicker dossier-mono">승선 검표권</span>
              <strong class="voyage-ticket-stub-office">${h(fromPlace.name)} ${isAir ? '계류소' : '항무국'}</strong>
            </div>
            <div class="voyage-ticket-postmark" aria-hidden="true">
              ${stampUrl
                ? `<span class="voyage-ticket-stamp"><img src="${h(stampUrl)}" alt="" width="44" height="50"></span>`
                : `<span class="voyage-ticket-port-seal dossier-mono"><span>${h(fromPlace.name.slice(0, 4))}</span><small>${departVerb}</small></span>`}
              <img class="voyage-ticket-wax" src="./assets/mail/wax-overseas.webp" alt="" width="34" height="34">
            </div>
          </div>

          <dl class="voyage-ticket-fare">
            <div><dt>승선 운임</dt><dd class="dossier-mono">${renderMoney(quote.fare)}</dd></div>
            <div><dt>보유 금전</dt><dd class="dossier-mono">${renderMoney(coins, {balance: true})}</dd></div>
          </dl>

          <p class="voyage-ticket-perk">✓ 선실 휴식 · 체력·마력 회복</p>
        </aside>
      </div>
    </article>
  </div>`;
}

export function confirmSceneTravel(button, destinationName, options = null) {
  const doc=button.ownerDocument;
  if (button.disabled || doc.querySelector('.scene-travel-dialog, .campfire-dialog, .regeneration-dialog')) return Promise.resolve(false);
  const voyage = options?.voyage || null;
  const modal=doc.createElement('dialog');
  modal.setAttribute('aria-labelledby','scene-travel-title');

  if (voyage) {
    const isAir = voyage.route?.kind === 'air';
    const code = isAir ? 'SKYWAY' : voyage.route?.kind === 'strait' ? 'STRAIT' : 'VOYAGE';
    const actionWord = isAir ? '승선 · 이륙하기' : '승선 · 출항하기';
    modal.className = 'scene-travel-dialog is-voyage-ticket';
    modal.dataset.voyageKind = voyage.route?.kind || 'sea';
    modal.innerHTML = `<form method="dialog">
      ${popupHead({titleId:'scene-travel-title',code,titleHTML:`${h(voyage.route.name)} 승선 확인`,closeLabel:'출항 취소',closeAttrs:'data-dialog-close'})}
      ${voyageTicketHTML(options?.state, voyage)}
      <div class="ds-btn-group scene-travel-actions" data-layout="primary-wide">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-travel-cancel autofocus>취소</button>
        <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-travel-confirm>${actionWord} (${h(formatCompactMoney(voyage.fare))})</button>
      </div>
    </form>`;
  } else {
    const name=String(destinationName);
    const last=name.codePointAt(name.length-1), final=last>=0xac00 && last<=0xd7a3 ? (last-0xac00)%28 : 0;
    const direction=final && final!==8 ? '으로' : '로';
    modal.className='scene-travel-dialog';
    modal.innerHTML=`<form method="dialog">
      ${popupHead({titleId:'scene-travel-title',code:'MOVE',titleHTML:`${h(name)}${direction} 이동할까요?`,closeLabel:'이동 취소',closeAttrs:'data-dialog-close'})}
      <div class="ds-btn-group scene-travel-actions" data-layout="equal">
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--md" data-travel-cancel autofocus>취소</button>
        <button type="submit" class="ds-btn ds-btn--primary ds-btn--md" data-travel-confirm>이동</button>
      </div>
    </form>`;
  }

  return new Promise(resolve=>{
    let confirmed=false, outsideStart=false;
    const confirm=modal.querySelector('[data-travel-confirm]');
    modal.querySelector('[data-travel-cancel]').addEventListener('click',()=>modal.close());
    modal.querySelector('[data-dialog-close]').addEventListener('click',()=>modal.close());
    modal.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();
      event.stopPropagation();
      if (!modal.open || confirm.disabled) return;
      confirmed=true;
      confirm.disabled=true;
      modal.close();
    });
    modal.addEventListener('keydown',event=>{
      // Game shortcuts must not act on the scene underneath this confirmation.
      event.stopPropagation();
      if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
    });
    const outside=event=>{
      const box=modal.getBoundingClientRect();
      return event.target===modal && (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom);
    };
    modal.addEventListener('pointerdown',event=>{outsideStart=outside(event);});
    modal.addEventListener('click',event=>{
      if (outsideStart && outside(event)) modal.close();
      outsideStart=false;
    });
    modal.addEventListener('close',()=>{
      modal.remove();
      if (button.isConnected) button.focus({preventScroll:true});
      resolve(confirmed);
    },{once:true});
    doc.body.append(modal);
    modal.showModal();
  });
}
