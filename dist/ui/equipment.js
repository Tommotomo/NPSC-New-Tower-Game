import {actionButton, dsButton, dsButtonGroup, dsIcon, dsStepper, escapeHTML as h} from './shared.js';
import {weaponTypeLabel} from '../game/equipment.js';
import {canEditDynamicItemStats, MAX_CUSTOM_ITEM_STAT} from '../game/gear-stats.js';
import {STAT_FIELDS} from '../game/stat-fields.js';

const SLOT_CODES = {weapon:'WPN', armor:'ARM', accessory:'ACC', stone1:'GEM', stone2:'GEM'};

function emptySlotSvg(id) {
  if (id === 'weapon') return dsIcon('sword', {size: 'lg', className: 'equip-empty-glyph'});
  if (id === 'armor') return dsIcon('shield', {size: 'lg', className: 'equip-empty-glyph'});
  if (/^stone\d$/.test(id)) return dsIcon('diamond', {size: 'lg', className: 'equip-empty-glyph'});
  return dsIcon('ring', {size: 'lg', className: 'equip-empty-glyph'});
}

function wearButton(item, slot, revision, worn, busy, extraClass = '', {person = '', disabledReason = '', size = 'xs'} = {}) {
  const label = worn ? '해제' : '장착';
  const variant = worn ? 'ds-btn--secondary' : 'ds-btn--primary';
  const cls = ['ds-btn', variant, `ds-btn--${size}`, 'equipment-button', extraClass].filter(Boolean).join(' ');
  const targetLabel = (person ? person + ' · ' : '') + item.name + ' · ' + slot.label + ' ' + label;
  const personAttr = person ? ` data-person="${h(person)}"` : '';
  const disabled = busy || Boolean(disabledReason);
  const title = busy ? '진행 중인 장면을 먼저 마쳐 주세요.' : disabledReason;
  return actionButton(label, 'field-action', '', cls,
    `data-command="${worn ? 'unequip' : 'equip'}" data-id="${h(item.id)}" data-slot="${h(slot.id)}"${personAttr} data-revision="${h(revision)}" aria-label="${h(targetLabel)}"${disabled ? ` disabled${title ? ` title="${h(title)}"` : ''}` : ''}`);
}

export function spareCountFor(candidate) {
  return Number.isInteger(candidate.spareQuantity) ? candidate.spareQuantity : candidate.quantity;
}

export function holdersSummary(candidate) {
  const holders = candidate.equippedHolders || [];
  if (!holders.length) return '';
  return [...new Set(holders.map(entry => entry.owner || '등반자'))].join('·');
}

export function equipmentPanel(equipment, revision, busy, options = {}) {
  const {
    person = null,
    title = '착용 장비',
    canEquip = true,
    lockReason = '',
    summary = null,
    detailPrefix = 'equip-slot',
  } = options;
  const equippedCount = equipment.filter(slot => Boolean(slot.item)).length;
  const slots = equipment.map(slot => {
    const {item} = slot;
    const code = SLOT_CODES[slot.id] || 'EQP';
    // 마력석: 같은 사람의 다른 칸에 이미 끼운 돌은 이 칸의 후보에서 뺀다.
    const elsewhere = new Set(equipment.filter(other => other.kind === slot.kind && other.id !== slot.id && other.item).map(other => other.item.id));
    const eligible = slot.candidates.filter(candidate => candidate.id !== item?.id && !elsewhere.has(candidate.id));
    const available = eligible.filter(candidate => spareCountFor(candidate) > 0);
    const occupied = eligible.filter(candidate => spareCountFor(candidate) <= 0);
    const isWarn = Boolean(item?.condition && /마모|손상|주의|파손|금/.test(item.condition));
    const candRows = [
      ...available.map(candidate => {
        const spare = spareCountFor(candidate);
        const qtyTag = candidate.quantity > 1 ? ` <small class="equip-spare-tag dossier-mono">여분 ${spare}/${candidate.quantity}</small>` : '';
        const candStats = [
          slot.kind === 'weapon' && weaponTypeLabel(candidate),
          candidate.baseStatsSummary && `${candidate.dynamic ? '추가' : '기본'} ${candidate.baseStatsSummary}`,
          candidate.enhancement?.summary && `강화 ${candidate.enhancement.summary}`,
        ].filter(Boolean).join(' · ');
        return `
      <li class="equip-cand-row">
        <img src="${h(candidate.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false">
        <div class="equip-cand-meta">
          <strong>${h(candidate.name)}${candidate.gearTier ? ` <em class="ds-badge ds-badge--status kit-gear-tier dossier-mono" data-tone="info">${h(candidate.gearTier)}</em>` : ''}${candidate.enhancement ? ` <em class="ds-badge ds-badge--status equip-enh-badge dossier-mono" data-tone="warning">+${h(candidate.enhancement.level)}</em>` : ''}${qtyTag}</strong>
          ${candStats ? `<small class="equip-stat-inline dossier-mono">${h(candStats)}</small>` : (candidate.condition || candidate.description ? `<small>${h(candidate.condition || candidate.description)}</small>` : '')}
        </div>
        ${wearButton(candidate, slot, revision, false, busy, 'eq-mini-btn is-primary', {person})}
      </li>`;
      }),
      ...occupied.map(candidate => {
        const who = holdersSummary(candidate);
        const candStats = [
          slot.kind === 'weapon' && weaponTypeLabel(candidate),
          candidate.baseStatsSummary && `${candidate.dynamic ? '추가' : '기본'} ${candidate.baseStatsSummary}`,
          candidate.enhancement?.summary && `강화 ${candidate.enhancement.summary}`,
        ].filter(Boolean).join(' · ');
        return `
      <li class="equip-cand-row is-occupied">
        <img src="${h(candidate.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false">
        <div class="equip-cand-meta">
          <strong>${h(candidate.name)}${who ? ` <em class="equip-holder-tag">${h(who)} 착용 중</em>` : ''}</strong>
          ${candStats ? `<small class="equip-stat-inline dossier-mono">${h(candStats)}</small>` : ''}
        </div>
        <span class="ds-badge ds-badge--status equip-no-spare dossier-mono" data-tone="neutral">여분 없음</span>
      </li>`;
      }),
    ].join('');
    const itemStats = [
      slot.kind === 'weapon' && weaponTypeLabel(item),
      item?.baseStatsSummary && `${item.dynamic ? '추가' : '기본'} ${item.baseStatsSummary}`,
      item?.enhancement?.summary && `강화 ${item.enhancement.summary}`,
    ].filter(Boolean).join(' · ');
    const drawerSummary = item
      ? `교체 (${available.length})`
      : `장착 (${available.length})`;
    const hasDrawer = canEquip && (available.length > 0 || occupied.length > 0);
    return `<section class="equipment-slot equip-slot-card${item ? ' is-equipped' : ''}" data-equipment-slot="${h(slot.id)}" aria-label="${h((person ? person + ' ' : '') + slot.label)}">
      <div class="equip-slot-head">
        <div class="equip-slot-kicker dossier-mono">
          <h5 tabindex="-1" data-equipment-heading class="slot-code"><span class="d3-hide">${h(code)} · </span>${h(slot.label)}</h5>
          ${item?.condition ? `<span class="ds-badge ds-badge--status cond-dot${isWarn ? ' is-warn' : ''}" data-tone="${isWarn ? 'warning' : 'success'}" aria-hidden="true">${h(item.condition)}</span><span class="sr-only">장비 상태 · ${h(item.condition)}</span>` : ''}
        </div>
        ${item ? `<div class="equip-slot-btns">${wearButton(item, slot, revision, true, busy, 'eq-mini-btn is-unequip', {person})}</div>` : ''}
      </div>
      <div class="equip-slot-top">
        <div class="equip-ico-frame">
          ${item ? `<img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false">` : emptySlotSvg(slot.id)}
        </div>
        <div class="equip-slot-info">
          <div class="equipment-current">
            ${item ? `<strong class="equip-slot-name">${h(item.name)}</strong>${item.gearTier ? `<span class="ds-badge ds-badge--status kit-gear-tier dossier-mono" data-tone="info">${h(item.gearTier)}</span>` : ''}${item.enhancement ? `<span class="ds-badge ds-badge--status equip-enh-badge dossier-mono" data-tone="warning">+${h(item.enhancement.level)}</span>` : ''}` : '<span class="equipment-empty equip-slot-name is-empty">비어 있음 · 미착용</span>'}
          </div>
          ${itemStats ? `<div class="equip-stat-pills dossier-mono">${h(itemStats)}</div>` : ''}
          <div class="equip-slot-sub${item?.description ? ' equipment-description' : ''}">${item ? h(item.description || '장착 중인 장비') : (!canEquip ? '장착 조건 미충족' : available.length ? `가방에 장착 가능 ${available.length}종` : occupied.length ? '모든 보유 장비가 착용 중' : '장착 가능한 보유 장비 없음')}</div>
        </div>
      </div>
      ${hasDrawer ? `<details class="equipment-options equip-drawer-details" data-notebook-detail="${h(detailPrefix)}-${h(slot.id)}">
        <summary class="equip-drawer-summary dossier-mono"><span>${h(drawerSummary)}</span></summary>
        <div class="equip-drawer">
          <ul class="equip-cand-list">${candRows}</ul>
        </div>
      </details>` : ''}
      ${item ? bagCustomStatsControl(item, {revision, busy}, {detailPrefix: `${detailPrefix}-stats-${slot.id}`}) : ''}
    </section>`;
  }).join('');
  const lockBanner = !canEquip && lockReason
    ? `<p class="equip-lock-note">${h(lockReason)}${equippedCount > 0 ? ' 기존에 착용한 장비는 언제든 해제할 수 있어.' : ''}</p>`
    : '';
  const summaryFooter = summary && (summary.statSummary || summary.effectsSummary)
    ? `<div class="equip-combat-summary">
        ${summary.statSummary ? `<p class="equip-combat-stats"><span>장비 능력치</span><b class="dossier-mono">${h(summary.statSummary)}</b></p>` : ''}
        ${summary.effects?.length ? `<div class="equip-combat-chips">${summary.effects.map(eff => `<span class="ds-badge ds-badge--status equip-combat-chip dossier-mono" data-tone="info">${h(eff)}</span>`).join('')}</div>` : ''}
      </div>`
    : '';
  const personAttr = person ? ` data-companion-equipment="${h(person)}"` : '';
  return `<section class="equipment-panel${person ? ' is-companion-panel' : ''}"${personAttr} aria-label="${h(title)}">
    <div class="equip-panel-head dossier-mono"><h4>${h(title)}</h4><span>${equippedCount} / ${equipment.length} 장착</span></div>
    ${lockBanner}
    <div class="equip-rack">${slots}</div>
    ${summaryFooter}
  </section>`;
}

export function companionEquipmentRetrievalBlock(entry, revision, busy) {
  if (!entry || entry.travelling || !entry.equippedCount) return '';
  const held = (entry.slots || []).filter(slot => Boolean(slot.item));
  if (!held.length) return '';
  const rows = held.map(slot => {
    const item = slot.item;
    const stats = [item.baseStatsSummary, item.enhancement?.summary].filter(Boolean).join(' · ');
    return `<li class="sb-rel-gear-row">
      <span class="sb-rel-gear-info">
        <em class="dossier-mono">[${h(slot.label)}]</em>
        <strong>${h(item.name)}${item.enhancement ? ` +${h(item.enhancement.level)}` : ''}</strong>
        ${stats ? `<small class="dossier-mono">${h(stats)}</small>` : ''}
      </span>
      ${wearButton(item, slot, revision, true, busy, 'eq-mini-btn is-unequip', {person: entry.name})}
    </li>`;
  }).join('');
  return `<div class="sb-rel-gear-hold" data-companion-equipment="${h(entry.name)}">
    <div class="sb-taste-head dossier-mono">장착 보관 중인 장비 · ${held.length}점 (언제든 회수 가능)</div>
    <ul class="sb-rel-gear-list">${rows}</ul>
  </div>`;
}

export function bagEquipmentControl(item, field) {
  if (!item.wearSlot) return '';
  const kin = field.equipment.filter(entry => (entry.kind || entry.id) === item.wearSlot);
  // 마력석처럼 칸이 여럿이면 끼운 칸, 빈 칸, 첫 칸 순서로 보여 준다.
  const slot = kin.find(entry => entry.item?.id === item.id) || kin.find(entry => !entry.item) || kin[0];
  if (!slot) return '';
  const worn = slot.item?.id === item.id;
  if (!worn && !slot.candidates.some(candidate => candidate.id === item.id)) return '';
  const spare = spareCountFor(item);
  const companionRows = (field.companionEquipment || []).filter(entry =>
    entry.canEquip || entry.slots.some(s => s.item?.id === item.id)
  );
  const playerDisabled = !worn && spare <= 0 ? '남은 여분이 없어 다른 착용자에서 먼저 해제해 주세요.' : '';
  const playerRow = `<div class="bag-equipment"><span>${companionRows.length ? '등반자 · ' : ''}${h(slot.label)} · ${worn ? '착용 중' : (spare <= 0 ? '여분 없음' : '미착용')}</span>${wearButton(item, slot, field.revision, worn, field.busy, '', {disabledReason: playerDisabled, size: 'sm'})}</div>`;
  if (!companionRows.length) return playerRow;
  const stockLine = `<div class="bag-equip-stock dossier-mono">보유 ${h(item.quantity)} · 여분 ${h(spare)}</div>`;
  const allyHtml = companionRows.map(entry => {
    const allyKin = entry.slots.filter(s => (s.kind || s.id) === item.wearSlot);
    const allySlot = allyKin.find(s => s.item?.id === item.id) || allyKin.find(s => !s.item) || allyKin[0];
    if (!allySlot) return '';
    const allyWorn = allySlot.item?.id === item.id;
    const statusText = allyWorn
      ? (entry.travelling ? '착용 중' : '보관 중')
      : spare <= 0 ? '여분 없음' : '미착용';
    const disabledReason = !allyWorn && spare <= 0 ? '남은 여분이 없어 다른 착용자에서 먼저 해제해 주세요.'
      : !allyWorn && !entry.canEquip ? (entry.reason || '장착할 수 없습니다.') : '';
    return `<div class="bag-equipment is-companion"><span>${h(entry.name)} · ${h(allySlot.label)} · ${h(statusText)}</span>${wearButton(item, allySlot, field.revision, allyWorn, field.busy, '', {person: entry.name, disabledReason, size: 'sm'})}</div>`;
  }).join('');
  return `<div class="bag-equipment-group">${stockLine}${playerRow}${allyHtml}</div>`;
}

export function bagCustomStatsControl(item, field = {}, {detailPrefix = 'custom-stats'} = {}) {
  if (!canEditDynamicItemStats(item)) return '';
  const revision = field?.revision ?? 0;
  const busy = Boolean(field?.busy);
  const stats = item.customStats || item.baseStats || {};
  const hasStats = Boolean(item.baseStatsSummary);
  const panelId = `${detailPrefix}-${item.id}-panel`;
  const closedLabel = hasStats ? '능력치 수정' : '능력치 설정';
  const fieldsHTML = STAT_FIELDS.map(({key, label}) => {
    const raw = stats[key];
    const value = Number.isInteger(raw) && raw > 0 ? Math.min(MAX_CUSTOM_ITEM_STAT, raw) : 0;
    const inputId = `${detailPrefix}-${item.id}-${key}`;
    return `<div class="bag-custom-stats__field">
      <label class="bag-custom-stats__label" for="${h(inputId)}"><span class="bag-custom-stats__name">${h(label)}</span><small class="bag-custom-stats__code dossier-mono">${h(key)}</small></label>
      ${dsStepper({
        id: inputId,
        value,
        min: 0,
        max: MAX_CUSTOM_ITEM_STAT,
        size: 'sm',
        disabled: busy,
        label: `${item.name} ${label} 추가 능력치`,
        inputLabel: `${item.name} ${label}(${key}) 수치 입력`,
        inputAttrs: `data-custom-stat="${h(key)}"`,
        className: 'bag-custom-stats__stepper',
      })}
    </div>`;
  }).join('');
  const saveAttrs = `data-command="set-item-stats" data-revision="${h(revision)}" data-custom-stats-form="save"`;
  const resetAttrs = `data-command="set-item-stats" data-revision="${h(revision)}" data-custom-stats-mode="reset"`;
  const buttons = hasStats
    ? [
        {label: '초기화', variant: 'secondary', action: 'field-action', id: item.id, disabled: busy, attrs: resetAttrs, ariaLabel: `${item.name} 추가 능력치 초기화`},
        {label: '능력치 저장', variant: 'primary', action: 'field-action', id: item.id, disabled: busy, attrs: saveAttrs, ariaLabel: `${item.name} 추가 능력치 저장`},
      ]
    : [
        {label: '능력치 저장', variant: 'primary', action: 'field-action', id: item.id, disabled: busy, attrs: saveAttrs, ariaLabel: `${item.name} 추가 능력치 저장`},
      ];
  const actionsHTML = dsButtonGroup({
    layout: 'equal',
    size: 'sm',
    className: 'bag-custom-stats__actions',
    label: `${item.name} 추가 능력치 저장`,
    buttons,
  });
  const toggleBtn = dsButton({
    label: closedLabel,
    variant: 'secondary',
    size: 'sm',
    action: 'custom-stats-toggle',
    id: item.id,
    pressed: false,
    className: 'equipment-button bag-custom-stats__toggle',
    ariaLabel: `${item.name} ${closedLabel}`,
    attrs: `aria-expanded="false" aria-controls="${h(panelId)}" data-closed-label="${h(closedLabel)}"`,
  });
  return `<div class="bag-custom-stats" data-custom-stats-host>
    <div class="bag-custom-stats__head">
      <span class="bag-custom-stats__head-copy">추가 능력치 · 장면 장비</span>
      ${toggleBtn}
    </div>
    <div class="bag-custom-stats__body" id="${h(panelId)}" hidden>
      <p class="bag-custom-stats__note">장면에서 얻은 장비 전용 · 착용 시 캐릭터 능력치에 바로 반영돼요 (0~${MAX_CUSTOM_ITEM_STAT}).</p>
      <div class="bag-custom-stats__grid">${fieldsHTML}</div>
      ${actionsHTML}
    </div>
  </div>`;
}

export function itemChoiceControls(item, revision) {
  if (!Array.isArray(item.choices)) return '';
  if (!item.choices.length) return item.blocked ? `<p class="equipment-description">${h(item.blocked)}</p>` : '';
  const choices = item.choices.map(choice => {
    const attrs = `data-command="rain-zone" data-id="${h(choice.id)}" data-revision="${h(revision)}"${choice.blocked ? ' disabled' : ''}`;
    return `<li>${actionButton(choice.label,'field-action','','ds-btn ds-btn--secondary ds-btn--xs equipment-button',attrs)}${choice.blocked ? `<small>${h(choice.blocked)}</small>` : ''}</li>`;
  }).join('');
  return `<details class="equipment-options rain-options"><summary>첫비를 내릴 구역 선택</summary><ul>${choices}</ul></details>`;
}

export function focusAfterEquipmentAction(host, previous) {
  if (!host || !['equip','unequip','rain-zone','set-item-stats'].includes(previous.dataset.command)) return false;
  const slot = previous.closest('[data-equipment-slot]')?.dataset.equipmentSlot;
  const person = previous.dataset.person || previous.closest('[data-companion-equipment]')?.dataset.companionEquipment || '';
  const item = previous.closest('[data-item-id]')?.dataset.itemId;
  let next;
  if (slot) {
    const scope = person ? host.querySelector(`[data-companion-equipment="${CSS.escape(person)}"]`) : host;
    next = (scope || host).querySelector(`[data-equipment-slot="${CSS.escape(slot)}"] [data-equipment-heading]`);
  } else if (item) {
    const dock = host.querySelector(`[data-item-id="${CSS.escape(item)}"]`);
    next = (previous.dataset.command === 'set-item-stats' && dock?.querySelector('.bag-custom-stats__toggle'))
      || (person && dock?.querySelector(`.bag-equipment button[data-person="${CSS.escape(person)}"]`))
      || dock?.querySelector('.bag-equipment button, .rain-options summary')
      || dock?.querySelector('[data-act$="item-close"]')
      || host.querySelector('[data-act$="category"][aria-pressed="true"], [data-act="bag-item"], [data-act="field-tab"][aria-selected="true"]');
  } else if (person) {
    next = host.querySelector(`[data-companion-equipment="${CSS.escape(person)}"] button`)
      || host.querySelector(`[data-rel-person="${CSS.escape(person)}"] summary`);
  }
  next?.focus({preventScroll:true});
  return Boolean(next);
}
