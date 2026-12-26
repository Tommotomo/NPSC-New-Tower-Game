import {activeEncounterDetails} from '../game/floor-world.js';
import {combatRoundView} from '../game/combat-round.js';
import {usesLegacyCombatRules} from '../game/combat-rules.js';
import {enemyCombatTrait} from '../game/combat-traits.js';
import {escapeHTML as h, icon, dsIcon} from './shared.js';

// 리뉴얼 전투 지휘줄: 적 한 줄 끝에 라운드와 적 의도를 붙이고, 나머지 설명은 「자세히」로 접는다.
// 전투 중의 다른 조우(비전투 조우 · 선택 조우)는 줄을 따로 차지하지 않고 적 줄 끝의 칩 하나로 접는다. 누르면 외관과 단서가 뜬다.
function otherEncounters(rows) {
  if (!rows.length) return '';
  const state = row => Number.isFinite(row.hp) && row.maxHp > 0 ? 'HP ' + row.hp + ' / ' + row.maxHp : '비전투 조우';
  const body = rows.map(row => `<p><b>${h(row.name)} · ${h(row.kind)}</b>${h(state(row))}</p>`
    + (row.appearance ? `<p><b>${h(row.appearanceLabel || '외관')}</b>${h(row.appearance)}</p>` : '')
    + (row.clue ? `<p><b>대응 단서</b>${h(row.clue)}</p>` : '')).join('');
  const label = rows.length === 1 ? rows[0].name + ' · ' + state(rows[0]) : '다른 조우';
  return `<details class="encounter-more encounter-others" name="d3-combat-pop"><summary aria-label="${h('다른 조우 ' + rows.length + '건 · ' + label)}"><span class="encounter-others-count">+${rows.length}</span><span class="encounter-others-label">${h(label)}</span></summary><div class="encounter-more-body">${body}</div></details>`;
}

function roundInfo(view, trait, clue, others = []) {
  if (!view) return '';
  const intent = view.intent;
  const target = intent.aoe ? '파티 전원' : intent.target?.name || '';
  const rows = [
    intent.hint ? `<p><b>적 의도 · ${h(intent.label)}</b>${h(intent.hint)}</p>` : '',
    intent.secondary ? `<p><b>추격</b>${h(intent.secondary.target?.name || '')} (위력 60%)</p>` : '',
    view.enemyStatuses.length ? `<p><b>적 상태</b>${h(view.enemyStatuses.join(' · '))}</p>` : '',
    trait ? `<p><b>${h(trait.name)}</b>${h(trait.hint)}</p>` : '',
    view.zoneModifier ? `<p><b>구역 변조 · ${h(view.zoneModifier.name)}</b>${h(view.zoneModifier.text)}</p>` : '',
    clue ? `<p><b>대응 단서</b>${h(clue)}</p>` : '',
  ].filter(Boolean).join('');
  return `<div class="encounter-round d3-only"><span class="encounter-round-no">${h(view.round)}공방</span>
      <span class="encounter-round-intent">${view.phase === 2 ? '<em class="encounter-phase-chip">2페이즈</em> · ' : ''}적 의도 <b>${h(intent.label)}${target ? ' → ' + h(target) : ''}</b>${intent.preemptive ? ' <small>선제</small>' : ''}</span>
      ${otherEncounters(others)}
      ${rows ? `<details class="encounter-more" name="d3-combat-pop"><summary>자세히</summary><div class="encounter-more-body">${rows}</div></details>` : ''}</div>`;
}

const SIGILS = {
  zoneBoss: dsIcon('crown', {size: 'md'}),
  floorBoss: dsIcon('target', {size: 'md'}),
  side: dsIcon('radar', {size: 'sm'}),
};

function encounterTier(kind, hasHealth) {
  if (kind === '구역 보스') return {cls: 'is-zone-boss', sigil: SIGILS.zoneBoss};
  if (kind === '일반종') return {cls: 'is-side', sigil: SIGILS.side};
  if (kind === '층 보스' || hasHealth) return {cls: 'is-floor-boss', sigil: SIGILS.floorBoss};
  return {cls: 'is-side', sigil: SIGILS.side};
}

function encounterBar({name,kind,appearance,appearanceLabel='외관',clue,hp,maxHp,roundHTML='',phaseTwo=false,specialIntent=false}) {
  const hasHealth = Number.isFinite(hp) && maxHp > 0;
  const pct = hasHealth ? Math.max(0, Math.min(100, Math.round(100 * hp / maxHp))) : 0;
  const {cls, sigil} = encounterTier(kind, hasHealth);
  const isPhaseTwo = Boolean(phaseTwo || (cls === 'is-zone-boss' && hasHealth && hp * 2 <= maxHp));
  const facts = [
    appearance ? `<div class="encounter-obs"><dt class="dossier-mono">${h(appearanceLabel)}</dt><dd>${h(appearance)}</dd></div>` : '',
    clue ? `<div class="encounter-clue">${icon('bulb')}<div class="encounter-clue-body"><dt class="dossier-mono">대응 단서</dt><dd>${h(clue)}</dd></div></div>` : '',
  ].filter(Boolean).join('');

  const key = 'enc:' + name;
  const stateAttrs = (isPhaseTwo ? ' data-phase="2"' : '') + (specialIntent ? ' data-special-intent="1"' : '');
  const rangeAttr = hasHealth ? ` data-number-range-for="${h(key)}" data-number-range-max="${maxHp}"` : '';

  return `<article class="encounter-bar ${cls}" data-encounter-tier="${cls.slice(3)}"${stateAttrs}${rangeAttr}>
    <div class="encounter-bar-top">
      <div class="encounter-sigil" aria-hidden="true">${sigil}</div>
      <div class="encounter-bar-main">
        <header class="encounter-bar-head">
          <div class="encounter-name-group">
            <span class="ds-badge ds-badge--status encounter-kind dossier-mono" data-tone="${cls === 'is-zone-boss' ? 'danger' : cls === 'is-floor-boss' ? 'warning' : 'info'}">${h(kind)}</span>
            <h3>${h(name)}</h3>
          </div>
          ${hasHealth ? `<span class="encounter-hp dossier-mono"><small>HP</small> <strong data-game-number="${h(key)}" data-game-value="${hp}">${hp}</strong><span class="encounter-hp-max"> / ${maxHp}</span><span class="ds-badge ds-badge--status encounter-hp-pct${pct <= 35 ? ' is-low' : ''}" data-tone="${pct <= 35 ? 'danger' : 'warning'}" data-game-number="${h(key)}:pct" data-game-value="${pct}" data-game-suffix="%">${pct}%</span></span>` : '<span class="ds-badge ds-badge--status encounter-state dossier-mono" data-tone="info">비전투 조우</span>'}
        </header>
        ${hasHealth ? `<div class="encounter-health" role="meter" aria-label="${h(name)} 체력" aria-valuemin="0" aria-valuemax="${maxHp}" aria-valuenow="${hp}">
          <i class="encounter-health-fill" style="width:var(--play-number-level, ${pct}%)"></i><span class="encounter-health-grid" aria-hidden="true"></span></div>` : ''}
      </div>
    </div>
    ${facts ? `<dl class="encounter-facts">${facts}</dl>` : ''}
    ${roundHTML}
  </article>`;
}

export function sceneEncounterBars(state) {
  let encounters = activeEncounterDetails(state);
  if (encounters.length && globalThis.document?.documentElement?.dataset?.visualTheme === 'd3') {
    const view = combatRoundView(state);
    if (view) {
      const trait = view.site || usesLegacyCombatRules(state) ? null : enemyCombatTrait(view.floor);
      const specialIntent = Boolean(view.intent?.special || view.intent?.preemptive);
      const others = encounters.filter(row => row.name !== view.enemy);
      // 싸우는 적이 조우 목록에 있으면 그 한 줄만 그리고 나머지는 칩으로 접는다. 없으면(목록과 이름이 어긋난 기록) 지금처럼 모두 그린다.
      if (others.length < encounters.length) encounters = encounters.filter(row => row.name === view.enemy).map(row => ({
        ...row,
        phaseTwo: view.phase === 2,
        specialIntent,
        roundHTML: roundInfo(view, trait, row.clue, others),
      }));
    }
  }
  return encounters.length ? '<section class="stage-encounters" aria-label="현장 조우" tabindex="0">'+encounters.map(encounterBar).join('')+'</section>' : '';
}
