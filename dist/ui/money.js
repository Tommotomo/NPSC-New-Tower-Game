import {moneyParts} from '../game/currency.js';
import {gameNumber} from './play-motion.js';
import {escapeHTML as h} from './shared.js';

const SHORT_UNIT = {gem: '보석', gold: '금', silver: '은', copper: '동'};

// 재화 표기 단일화(v2.4): UI 글자(알림·툴팁·안내)에서 「동화 N닢」「은화 1닢」「N닢」을 중립 표기 「동 N」「은 1」로 바꾼다.
// 이야기 본문·편지·대사(인물의 말)는 바꾸지 않는다 — 렌더 경계에서 UI 글자에만 쓴다.
const COIN_WORD = {금화: '금', 은화: '은', 동화: '동'};
export function normalizeCurrencyText(text) {
  return String(text ?? '')
    .replace(/(금화|은화|동화)\s*([\d,]+)\s*닢/gu, (_, unit, n) => `${COIN_WORD[unit]} ${n}`)
    .replace(/([+−-]?)([\d,]+)\s*닢/gu, (_, sign, n) => `동 ${sign}${n}`);
}

// 숫자 하나를 중립 재화 문구로(동 단위 합계 → 「은 1 · 동 50」).
export function formatCoinPhrase(total) {
  const n = Math.max(0, Math.floor(Number(total) || 0));
  return n ? formatCompactMoney(n) : '동 0';
}

export function formatCompactMoney(total) {
  return moneyParts(total, false)
    .map(unit => `${SHORT_UNIT[unit.id] || unit.label} ${unit.amount.toLocaleString('ko-KR')}`)
    .join(' · ');
}

export function renderMoney(total, {all = false, balance = false} = {}) {
  const units = moneyParts(total, all).filter(unit => !(all && unit.id === 'gem' && unit.amount === 0));
  const parts = units.map(unit => {
    const key = unit.id === 'copper' ? 'coin' : 'wallet:' + unit.id;
    const count = balance ? gameNumber(key, unit.amount) : h(unit.amount.toLocaleString('ko-KR'));
    const unitShort = SHORT_UNIT[unit.id] || String(unit.label).replace(/화$/u, '');
    return `<span class="ds-currency__unit money-part" data-unit="${unit.id}" aria-label="${h(unit.label)} ${h(unit.amount.toLocaleString('ko-KR'))}${h(unit.counter)}"><span class="ds-currency__label money-name" aria-hidden="true">${h(unitShort)}</span><b>${count}</b></span>`;
  });
  return `<span class="ds-currency tower-money">${parts.join('')}</span>`;
}
