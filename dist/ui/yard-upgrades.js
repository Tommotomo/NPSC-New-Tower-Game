// 뒤뜰 편의 증축 UI 조각 (텃밭 · 목장 · 주방·평상 공통)
import {dsIcon, escapeHTML as h} from './shared.js';
import {formatCompactMoney} from './money.js';
import {pantrySubView,yardUpgradeList} from '../game/yard-upgrades.js';

export function yardUpgradeCards(state,group) {
  const list = yardUpgradeList(state,group);
  const ownedCount = list.filter(u=>u.owned).length;
  const rows = list.map(u=>{
    const action = u.owned
      ? `<span class="ds-badge ds-badge--status yard-upg-done dossier-mono" data-tone="success">${dsIcon('check', {size: 'xs'})}완공</span>`
      : `<button type="button" class="ds-btn ds-btn--sm ${u.canBuy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cat-btn is-mini" data-act="yard-upgrade-buy" data-id="${h(u.id)}"${u.canBuy ? '' : ` disabled title="${h(u.blockReason)}"`}><span>${u.reqMet ? `짓기 · ${h(formatCompactMoney(u.cost))}` : `선행 필요`}</span></button>`;
    return `<li class="yard-upg-row${u.owned ? ' is-owned' : ''}">
      <div class="yard-upg-info">
        <div class="yard-upg-top">
          <b>${h(u.name)}</b>
          <span class="ds-badge ds-badge--status yard-upg-tag dossier-mono" data-tone="accent">${h(u.tag)}</span>
        </div>
        <p class="yard-upg-desc">${h(u.desc)}</p>
        ${!u.owned && !u.reqMet ? `<small class="yard-upg-req">선행 시설: ${h(u.reqName)}</small>` : ''}
      </div>
      <div class="yard-upg-act">${action}</div>
    </li>`;
  }).join('');
  return {
    ownedCount,
    totalCount:list.length,
    html:`<ul class="yard-upg-list">${rows}</ul>`,
  };
}

export function pantrySubSection(state) {
  const view = pantrySubView(state);
  if (!view.owned) return '';
  const towns = view.available.length
    ? view.available.map(t=>{
      const on = view.selected.includes(t.region);
      const itemNames = t.items.map(i=>i.name).join(' · ');
      return `<button type="button" class="ds-chip ds-chip--sm yard-upg-town${on ? ' is-active' : ''}" data-act="kitchen-pantry-town" data-id="${h(t.region)}" aria-pressed="${on}" title="${h(t.name+' 지역 식재: '+itemNames)}">${on ? dsIcon('check', {size: 'xs'}) : ''}${h(t.name)}</button>`;
    }).join('')
    : '<span class="ds-empty ds-empty--inline yard-empty">방문한 도시가 아직 없다.</span>';
  const btnLabel = view.daysLeft > 0
    ? `배달 대기 (${view.daysLeft}일 남음)`
    : `정기 배달 받기 · ${formatCompactMoney(view.cost)}`;
  return `<div class="yard-upg-pantry">
    <div class="yard-upg-pantry-head">
      <b>도시 식재료 정기 장보기 (${view.selected.length}/${view.maxTowns}곳)</b>
      <button type="button" class="ds-btn ds-btn--sm ${view.canDeliver ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cat-btn is-mini" data-act="kitchen-pantry-deliver"${view.canDeliver ? '' : ` disabled title="${h(view.blockReason)}"`}><span>${h(btnLabel)}</span></button>
    </div>
    <p class="yard-upg-desc">고른 도시의 지역 식재를 각 2개씩 3일마다 뒤뜰에서 수령한다.</p>
    <div class="ds-chip-group yard-upg-towns" role="group" aria-label="정기 장보기 도시 선택">${towns}</div>
  </div>`;
}
