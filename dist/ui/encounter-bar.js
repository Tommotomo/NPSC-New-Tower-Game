import {activeEncounterDetails} from '../game/floor-world.js';
import {combatRoundView} from '../game/combat-round.js';
import {usesLegacyCombatRules} from '../game/combat-rules.js';
import {enemyCombatTrait} from '../game/combat-traits.js';
import {escapeHTML as h, icon} from './shared.js';

// 리뉴얼 전투 지휘줄: 적 한 줄 끝에 라운드와 적 의도를 붙이고, 나머지 설명은 「자세히」로 접는다.
function roundInfo(view, trait, clue) {
  if (!view) return '';
  const intent = view.intent;
  const target = intent.aoe ? '파티 전원' : intent.target?.name || '';
  const rows = [
    intent.hint ? `<p><b>적 의도 · ${h(intent.label)}</b>${h(intent.hint)}</p>` : '',
    intent.secondary ? `<p><b>추격</b>${h(intent.secondary.target?.name || '')} (위력 60%)</p>` : '',
    view.enemyStatuses.length ? `<p><b>적 상태</b>${h(view.enemyStatuses.join(' · '))}</p>` : '',
    trait ? `<p><b>${h(trait.name)}</b>${h(trait.hint)}</p>` : '',
    clue ? `<p><b>대응 단서</b>${h(clue)}</p>` : '',
  ].filter(Boolean).join('');
  return `<div class="encounter-round d3-only"><span class="encounter-round-no">Round ${h(view.round)}</span>
      <span class="encounter-round-intent">${view.phase === 2 ? '2페이즈 · ' : ''}적 의도 <b>${h(intent.label)}${target ? ' → ' + h(target) : ''}</b>${intent.preemptive ? ' <small>선제</small>' : ''}</span>
      ${rows ? `<details class="encounter-more" name="d3-combat-pop"><summary>자세히</summary><div class="encounter-more-body">${rows}</div></details>` : ''}</div>`;
}

const SIGILS = {
  zoneBoss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><path d="M5 21h14"/></svg>',
  floorBoss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  side: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 12l6-6"/></svg>',
};

function encounterTier(kind, hasHealth) {
  if (kind === '구역 보스') return {cls: 'is-zone-boss', sigil: SIGILS.zoneBoss};
  if (kind === '층 보스' || hasHealth) return {cls: 'is-floor-boss', sigil: SIGILS.floorBoss};
  return {cls: 'is-side', sigil: SIGILS.side};
}

function encounterBar({name,kind,appearance,appearanceLabel='외관',clue,hp,maxHp,roundHTML=''}) {
  const hasHealth = Number.isFinite(hp) && maxHp > 0;
  const pct = hasHealth ? Math.max(0, Math.min(100, Math.round(100 * hp / maxHp))) : 0;
  const {cls, sigil} = encounterTier(kind, hasHealth);
  const facts = [
    appearance ? `<div class="encounter-obs"><dt class="dossier-mono">${h(appearanceLabel)}</dt><dd>${h(appearance)}</dd></div>` : '',
    clue ? `<div class="encounter-clue">${icon('bulb')}<div class="encounter-clue-body"><dt class="dossier-mono">대응 단서</dt><dd>${h(clue)}</dd></div></div>` : '',
  ].filter(Boolean).join('');

  const key = 'enc:' + name;
  const rangeAttr = hasHealth ? ` data-number-range-for="${h(key)}" data-number-range-max="${maxHp}"` : '';

  return `<article class="encounter-bar ${cls}" data-encounter-tier="${cls.slice(3)}"${rangeAttr}>
    <div class="encounter-bar-top">
      <div class="encounter-sigil" aria-hidden="true">${sigil}</div>
      <div class="encounter-bar-main">
        <header class="encounter-bar-head">
          <div class="encounter-name-group">
            <span class="encounter-kind dossier-mono">${h(kind)}</span>
            <h3>${h(name)}</h3>
          </div>
          ${hasHealth ? `<span class="encounter-hp dossier-mono"><small>HP</small> <strong data-game-number="${h(key)}" data-game-value="${hp}">${hp}</strong><span class="encounter-hp-max"> / ${maxHp}</span><span class="encounter-hp-pct${pct <= 35 ? ' is-low' : ''}" data-game-number="${h(key)}:pct" data-game-value="${pct}" data-game-suffix="%">${pct}%</span></span>` : '<span class="encounter-state dossier-mono">비전투 조우</span>'}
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
      const trait = usesLegacyCombatRules(state) ? null : enemyCombatTrait(view.floor);
      encounters = encounters.map(row => row.name === view.enemy ? {...row, roundHTML: roundInfo(view, trait, row.clue)} : row);
    }
  }
  return encounters.length ? '<section class="stage-encounters" aria-label="현장 조우" tabindex="0">'+encounters.map(encounterBar).join('')+'</section>' : '';
}
