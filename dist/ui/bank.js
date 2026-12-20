import {BANK_ACTIONS, bankQuote, bankView} from '../game/bank.js';
import {SAVINGS_DAYS, SAVINGS_PERCENT} from '../game/deposit-interest.js';
import {dsIcon, escapeHTML as h} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {confirmDialog} from './confirm-dialog.js';

const BANK_SEAL_SVG = `<svg class="bank-seal" data-ds-svg="artwork" viewBox="0 0 56 56" aria-hidden="true" focusable="false">
  <rect x="3" y="3" width="50" height="50" fill="none" stroke="currentColor" stroke-width="2"/>
  <rect x="7" y="7" width="42" height="42" fill="none" stroke="currentColor" stroke-width=".9" stroke-dasharray="3 1.8"/>
  <path d="M28 13c-5.5 0-9 4.2-9 9.8v6.2l-3 3.5h24l-3-3.5v-6.2c0-5.6-3.5-9.8-9-9.8z" fill="none" stroke="currentColor" stroke-width="1.5"/>
  <circle cx="28" cy="36" r="2.2" fill="currentColor"/>
  <text x="28" y="45.5" text-anchor="middle" font-size="7.5" font-weight="700" letter-spacing="1.4" fill="currentColor">종루은행</text>
</svg>`;

const copper = total => total.toLocaleString('ko-KR') + '동';
const amountLabel = total => total >= 100 ? `${copper(total)} (${formatCompactMoney(total)})` : copper(total);
const hints = {
  deposit:'매일 예금에서 대출 원금을 뺀 금액으로 이자를 계산해. 1동 미만은 다음 정산으로 넘겨.',
  withdraw:'찾은 돈은 바로 보유금에 더해져.',
  borrow:'빌릴 때 한 번만 이자 5%가 붙어. 이자는 동화 단위로 올림해. 상환 기한은 없어.',
  repay:'이자부터 갚고 나머지는 원금에서 빠져. 갚은 원금만큼 다시 빌릴 수 있어.',
};

function recentBankTransactions(state) {
  const rows = [];
  for (let i = state.log.length - 1; i >= 0 && rows.length < 5; i--) {
    const line = state.log[i], tx = line.bankTransaction;
    if (line.fieldAction !== 'bank' || !tx || !Object.hasOwn(BANK_ACTIONS, tx.action)) continue;
    if (![tx.amount, tx.cash, tx.day, tx.fee].every(n => Number.isSafeInteger(n) && n >= 0)) continue;
    const credit = tx.action === 'withdraw' || tx.action === 'borrow';
    rows.push(`<tr><td>${tx.day}일차</td><td>${BANK_ACTIONS[tx.action]}${tx.fee ? `<small>이자 ${copper(tx.fee)}</small>` : ''}</td>
      <td class="${credit ? 'is-credit' : ''}">${credit ? '+' : '−'}${copper(tx.amount)}</td><td>${copper(tx.cash)}</td></tr>`);
  }
  return `<section class="bank-history"><h4>최근 거래</h4>${rows.length
    ? `<div class="ds-table-wrap"><table class="ds-table" aria-label="최근 은행 거래"><thead><tr><th scope="col">날짜</th><th scope="col">거래</th><th scope="col" class="is-num">보유금 변동</th><th scope="col" class="is-num">거래 후 보유금</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`
    : '<p class="ds-empty ds-empty--compact" data-empty-art="ledger">첫 거래를 마치면 이곳에 내역이 남아.</p>'}</section>`;
}

function bankEntry(view, mode, revision) {
  const max = view.max[mode];
  const empty = {deposit:'입금할 보유금이 없어.', withdraw:'찾을 예금이 없어.',
    repay:view.debt ? '상환에 쓸 보유금이 없어.' : '갚을 대출이 없어.', borrow:'더 빌릴 수 있는 금액이 없어.'};
  const error = view.blocked || (!max && empty[mode]);
  const disabled = error ? ' disabled' : '';
  const label = BANK_ACTIONS[mode];
  const all = mode === 'borrow' || (mode === 'repay' && max < view.debt) ? '최대' : '전액';
  return `<div class="bank-amount-label"><strong>${label} 금액</strong><span>최대 ${copper(max)}</span></div>
    <div class="bank-amount-row">
      <label><input type="text" class="ds-input ds-input--sm" inputmode="numeric" autocomplete="off" maxlength="22" data-bank-amount
        placeholder="0" aria-label="${label} 금액 (동화)"${disabled}><span>동</span></label>
      ${[10,100].map(n => `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-bank-add="${n}"${max < n || error ? ' disabled' : ''}>+${n}</button>`).join('')}
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm" data-bank-add="max"${disabled}>${all}</button>
    </div>
    <div class="bank-estimate" aria-live="polite" aria-atomic="true">${h(error || hints[mode])}</div>
    <button type="button" data-act="field-action" data-command="bank" data-id="${mode}" data-revision="${revision}" class="ds-btn ds-btn--primary bank-submit" disabled>${mode === 'borrow' ? '대출받기' : label + '하기'}</button>`;
}

function savingsSummary(view) {
  const {left, expected, lastDay, lastAmount} = view.depositInterest;
  const accrued = left > 0 ? Math.max(0, Math.min(SAVINGS_DAYS, SAVINGS_DAYS - left)) : 0;
  const estimate = left ? `${left}일 뒤 ${expected ? '+' + copper(expected) + ' 예상' : '1동 미만 이월'}`
    : view.savings === Number.MAX_SAFE_INTEGER ? '예금 한도 도달'
    : view.savings ? '대출 원금 초과분부터 적립' : '';
  const stamps = Array.from({length: SAVINGS_DAYS}, (_, idx) => {
    const filled = left > 0 && idx < accrued;
    const next = left > 0 && idx === accrued;
    return `<i class="bank-stamp-pip${filled ? ' is-filled' : ''}${next ? ' is-next' : ''}" title="복리 적립 ${idx + 1}일차"></i>`;
  }).join('');
  return `<div class="bank-yield">
    <strong>${SAVINGS_DAYS}일마다 ${SAVINGS_PERCENT}% 복리</strong>
    ${estimate ? `<span>${estimate}</span>` : ''}
    <div class="bank-stamp-track" aria-hidden="true">${stamps}</div>
    ${lastAmount ? `<small>최근 지급 · ${lastDay + 1}일차 +${copper(lastAmount)}</small>` : ''}
  </div>`;
}

function bankPane(state, selected) {
  const view = bankView(state);
  const mode = Object.hasOwn(BANK_ACTIONS, selected) ? selected : 'deposit';
  const {savings, principal, interest, debt, level, limit} = view;
  const isD3 = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';
  return `<section class="kit-bank" aria-label="종루은행 계좌">
    <div class="bank-main">
      <section class="bank-statement"${isD3 ? ' data-surface="parchment"' : ''}>
        <header class="bank-passbook-head">
          <div>
            <span class="bank-passbook-kicker">종루은행 예금원장</span>
            <h4>예금 잔액</h4>
          </div>
          ${BANK_SEAL_SVG}
        </header>
        <div class="bank-savings">${renderMoney(savings)}</div>
        ${savingsSummary(view)}
        <dl>
          <div><dt>갚을 금액</dt><dd>${renderMoney(debt)}</dd></div>
          <div class="bank-breakdown"><dt>원금 ${formatCompactMoney(principal)}</dt><dd>대출 이자 ${formatCompactMoney(interest)}</dd></div>
          <div><dt>추가 대출 가능</dt><dd>${renderMoney(view.max.borrow)}</dd></div>
        </dl>
        <p class="bank-limit-foot">${dsIcon('coins', {size: 'xs'})}<span>레벨 ${level} · 한도 ${formatCompactMoney(limit)}</span><br><span>(레벨당 은화 1닢)</span></p>
      </section>
      <section class="bank-counter" data-bank-view="${h(JSON.stringify(view))}">
        <div class="ds-segmented bank-modes" role="group" aria-label="은행 업무">
          ${Object.entries(BANK_ACTIONS).map(([key,label]) => `<button type="button" class="ds-segmented__item" data-bank-mode="${key}" aria-pressed="${key === mode}">${label}</button>`).join('')}
        </div>
        <div class="bank-entry">${bankEntry(view,mode,state.field.revision)}</div>
      </section>
    </div>
    ${recentBankTransactions(state)}
  </section>`;
}

function readAmount(input) {
  const value = input.value.trim();
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) ? Number(value.replaceAll(',','')) : NaN;
}

function refreshEstimate(counter, view) {
  const input = counter.querySelector('[data-bank-amount]');
  const submit = counter.querySelector('.bank-submit');
  const mode = submit.dataset.id;
  const amount = readAmount(input);
  const result = bankQuote(view, mode, amount);
  const output = counter.querySelector('.bank-estimate');
  const invalid = Boolean(input.value && result.error);
  input.setAttribute('aria-invalid', String(invalid));
  output.classList.toggle('is-error', invalid);
  submit.disabled = Boolean(result.error);
  submit.dataset.quantity = result.error ? '' : String(amount);
  if (result.error) {
    output.textContent = input.value ? result.error : hints[mode];
    return;
  }
  const balance = mode === 'deposit' || mode === 'withdraw'
    ? `예금 ${copper(result.savings)}` : `갚을 금액 ${copper(result.debt)}`;
  const note = mode === 'borrow' ? `이자 5% (올림) ${copper(result.fee)} · 기한 없음`
    : mode === 'repay' && !result.debt ? '전액 상환' : amountLabel(amount);
  output.innerHTML = `<span>${note}</span><strong>거래 후 보유금 ${copper(result.cash)} · ${balance}</strong>`;
}

function bindBankControls(page) {
  page.addEventListener('click', event => {
    const button = event.target.closest?.('[data-bank-mode],[data-bank-add]');
    if (!button || button.disabled) return;
    const counter = button.closest('.bank-counter');
    const view = JSON.parse(counter.dataset.bankView);
    if (button.dataset.bankMode) {
      const mode = button.dataset.bankMode;
      if (button.getAttribute('aria-pressed') === 'true') return;
      const {revision} = counter.querySelector('.bank-submit').dataset;
      for (const b of counter.querySelectorAll('[data-bank-mode]')) b.setAttribute('aria-pressed', String(b === button));
      counter.querySelector('.bank-entry').innerHTML = bankEntry(view,mode,revision);
    } else {
      const input = counter.querySelector('[data-bank-amount]');
      const mode = counter.querySelector('.bank-submit').dataset.id;
      const add = button.dataset.bankAdd;
      input.value = String(add === 'max' ? view.max[mode] : (readAmount(input) || 0) + Number(add));
      refreshEstimate(counter,view);
    }
  });
  page.addEventListener('input', event => {
    if (!event.target.matches?.('[data-bank-amount]')) return;
    const counter = event.target.closest('.bank-counter');
    refreshEstimate(counter, JSON.parse(counter.dataset.bankView));
  });
  page.addEventListener('keydown', event => {
    if (!event.target.matches?.('[data-bank-amount]') || event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    if (!event.repeat) event.target.closest('.bank-counter').querySelector('.bank-submit').click();
  });
}

function confirmBankLoan(state, amount, trigger) {
  const result = bankQuote(bankView(state), 'borrow', amount);
  if (result.error) {
    return confirmDialog({title:'대출 금액을 확인해 줘', message:result.error, showCancel:false, trigger}).then(() => false);
  }
  return confirmDialog({
    title: `${copper(amount)}을 빌릴까요?`,
    message:`지금 보유금에 ${copper(amount)}이 들어와요. 이번 대출 이자는 ${copper(result.fee)}이에요 (5%, 동화 단위 올림).\n기존 대출을 포함해 갚을 금액은 ${copper(result.debt)}이에요. 추가 이자와 상환 기한은 없어요.`,
    confirmLabel:'대출받기', code:'BANK', trigger,
  });
}

export {bankPane, bindBankControls, confirmBankLoan};
