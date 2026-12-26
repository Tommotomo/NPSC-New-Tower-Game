import {getCharacterLevel} from './character-progression.js';
import {combatEngaged} from './combat-rules.js';
import {formatMoney} from './currency.js';
import {adventureDay,settleBankInterest} from './world-clock.js';
import {savingsForecast,settleSavings,validAccrual} from './deposit-interest.js';
import {affiliationBankDepositBlock} from './affiliations.js';

export const BANK_ACTIONS = Object.freeze({deposit:'입금', withdraw:'출금', borrow:'대출', repay:'상환'});
const EMPTY_ACCOUNT = Object.freeze({savings:0, principal:0, interest:0});
const whole = n => Number.isSafeInteger(n) && n >= 0;

// 계좌가 없던 세이브는 첫 거래 전까지 원본을 바꾸지 않고 빈 계좌로 읽는다.
export function validBank(account) {
  if (account === undefined) return true;
  if (!account || typeof account !== 'object' || Array.isArray(account)) return false;
  const {savings, principal, interest} = account;
  return whole(savings) && whole(principal) && whole(interest) &&
    interest <= principal && whole(principal + interest) && validAccrual(account.accrual);
}

function currentAccount(state) {
  return settleSavings(state.field.bank ?? EMPTY_ACCOUNT, adventureDay(state.clock));
}

export function bankView(state) {
  const account = currentAccount(state);
  const {savings, principal, interest} = account;
  const level = getCharacterLevel(state);
  const limit = level * 100; // 등반자 레벨당 은화 1닢. 이자는 원금 한도와 별도로 기록한다.
  const cash = state.field.coins;
  const debt = principal + interest;
  const blocked = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
    : combatEngaged(state) ? '전투가 끝나면 은행을 이용할 수 있어.' : '';
  const depositBlocked = affiliationBankDepositBlock(state);
  const max = {
    deposit: depositBlocked ? 0 : Math.min(cash, Number.MAX_SAFE_INTEGER - savings),
    withdraw: Math.min(savings, Number.MAX_SAFE_INTEGER - cash),
    borrow: Math.min(Math.max(0, limit - principal), Number.MAX_SAFE_INTEGER - cash),
    repay: Math.min(cash, debt),
  };
  return {cash, savings, principal, interest, debt, level, limit, max, blocked, depositBlocked, depositInterest:savingsForecast(account)};
}

// 화면의 예상 잔액과 실제 정산은 같은 계산을 쓰며, 거래할 때 현재 상태로 다시 검증한다.
export function bankQuote(view, action, amount) {
  if (typeof action !== 'string' || !Object.hasOwn(BANK_ACTIONS, action)) return {error:'은행 업무를 다시 선택해 줘.'};
  if (view.blocked) return {error:view.blocked};
  if (action === 'deposit' && view.depositBlocked) return {error:view.depositBlocked};
  if (!whole(amount) || !amount) return {error:'동화 1닢 이상을 정수로 입력해 줘.'};
  if (amount > view.max[action]) {
    if (action === 'repay' && amount > view.debt) return {error:'남은 상환액보다 많이 갚을 수 없어.'};
    if ((action === 'deposit' || action === 'repay') && amount > view.cash) return {error:'보유금이 부족해.'};
    if (action === 'withdraw' && amount > view.savings) return {error:'예금 잔액이 부족해.'};
    if (action === 'borrow' && amount > view.limit - view.principal) return {error:'대출 한도를 초과했어.'};
    return {error:'잔액이 저장 한도를 넘게 돼.'};
  }
  let {cash, savings, principal, interest} = view;
  // 대출 건마다 5%를 동화 단위로 올림한다. 날짜가 지나도 추가 이자는 없다.
  const fee = action === 'borrow' ? Math.ceil(amount / 20) : 0;
  if (action === 'deposit') {
    cash -= amount;
    savings += amount;
  } else if (action === 'withdraw') {
    cash += amount;
    savings -= amount;
  } else if (action === 'borrow') {
    cash += amount;
    principal += amount;
    interest += fee;
  } else {
    const paidInterest = Math.min(interest, amount);
    cash -= amount;
    interest -= paidInterest;
    principal -= amount - paidInterest;
  }
  return {cash, savings, principal, interest, fee, debt:principal + interest};
}

export function transactBank(state, action, amount) {
  const result = bankQuote(bankView(state), action, amount);
  if (result.error) throw Error(result.error);
  const {cash, savings, principal, interest, debt, fee} = result;
  const day = adventureDay(state.clock) + 1;
  const note = action === 'borrow' ? ' · 이자 ' + formatMoney(fee) : '';
  const balance = action === 'deposit' || action === 'withdraw' ? '예금 ' + formatMoney(savings)
    : action === 'repay' && debt === 0 ? '상환 완료' : '갚을 금액 ' + formatMoney(debt);
  const message = '종루은행 · ' + BANK_ACTIONS[action] + ' ' + formatMoney(amount) + note + ' · ' + balance;
  settleBankInterest(state);
  state.field.coins = cash;
  state.field.bank = {savings, principal, interest, accrual:currentAccount(state).accrual};
  return {message, transaction:{action, amount, day, fee, cash}};
}
