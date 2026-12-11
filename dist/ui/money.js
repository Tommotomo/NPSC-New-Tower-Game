import {moneyParts} from '../game/currency.js';
import {gameNumber} from './play-motion.js';
import {escapeHTML as h} from './shared.js';

const SHORT_UNIT = {gem: '보석', gold: '금', silver: '은', copper: '동'};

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
