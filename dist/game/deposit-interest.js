// 모험 날짜가 바뀔 때의 순예금을 7일간 합산한다. 7일에 20%이므로 35동·일마다 이자 1동이다.
export const SAVINGS_DAYS = 7;
export const SAVINGS_PERCENT = 20;
const UNITS_PER_COPPER = SAVINGS_DAYS * 100 / SAVINGS_PERCENT;
const MAX = Number.MAX_SAFE_INTEGER;
const whole = n => Number.isSafeInteger(n) && n >= 0;

export function validAccrual(record) {
  if (record === undefined) return true;
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  const {day, days, earned, carry, lastDay, lastAmount} = record;
  return whole(day) && whole(days) && days < SAVINGS_DAYS && days <= day &&
    whole(earned) && earned <= Math.floor(MAX / UNITS_PER_COPPER) * days + days &&
    whole(carry) && carry < UNITS_PER_COPPER &&
    whole(lastDay) && lastDay <= day && whole(lastAmount);
}

// 시간 경과, 백업 복원, 화면에 표시할 예상액이 모두 같은 계산을 쓴다.
// 계좌를 직접 변경하지 않아 아직 확정되지 않은 장면과 미리보기가 원본에 영향을 주지 않는다.
export function settleSavings(account, today, startDay = today, onPayment) {
  if (!account || (account.accrual && account.accrual.day >= today)) return account;
  const ledger = account.accrual ? {...account.accrual}
    : {day:startDay, days:0, earned:0, carry:0, lastDay:0, lastAmount:0};
  let savings = account.savings;
  while (ledger.day < today) {
    const net = Math.max(0, savings - account.principal);
    if ((!net && !ledger.earned) || savings === MAX) {
      // 지급할 이자가 없는 빈 계좌는 다음 예금일부터 새 주기를 시작한다.
      ledger.day = today;
      ledger.days = 0;
      ledger.earned = 0;
      break;
    }
    const span = Math.min(today - ledger.day, SAVINGS_DAYS - ledger.days);
    // 매우 큰 예금도 안전한 정수로 처리하도록 나눗셈 후 날짜 수를 곱한다.
    const units = ledger.carry + (net % UNITS_PER_COPPER) * span;
    ledger.earned += Math.floor(net / UNITS_PER_COPPER) * span + Math.floor(units / UNITS_PER_COPPER);
    ledger.carry = units % UNITS_PER_COPPER;
    ledger.days += span;
    ledger.day += span;
    if (ledger.days === SAVINGS_DAYS) {
      const payment = Math.min(MAX - savings, ledger.earned);
      if (payment > 0) {
        savings += payment;
        ledger.lastDay = ledger.day;
        ledger.lastAmount = payment;
        onPayment?.(ledger.day, payment, savings);
      }
      ledger.days = 0;
      ledger.earned = 0;
    }
  }
  return {...account, savings, accrual:ledger};
}

export function savingsForecast(account) {
  const {day, days, lastDay, lastAmount, earned} = account.accrual;
  const net = Math.max(0, account.savings - account.principal);
  const active = (net > 0 || earned > 0) && account.savings < MAX;
  const left = active ? SAVINGS_DAYS - days : 0;
  const expected = left ? settleSavings(account, day + left).savings - account.savings : 0;
  return {net, left, expected, lastDay, lastAmount};
}
