import {dsIcon, escapeHTML as h} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {formatMoney} from '../game/currency.js';
import {KEEPSAKE_STAGE_LABELS, PROJECT_STAGE_LABELS} from '../game/companion-patronage-data.js';
import {canUnlockKeepsakeTier, canUnlockProjectTier, patronageRefundAmount, patronageSouvenirs, patronageStatus} from '../game/companion-patronage.js';
import {combatEngaged} from '../game/combat-rules.js';
import {partyRoster} from '../game/party.js';

export function companionPatronageBlock(state, person, {affinities = null, revision = 0, busy = false, scope = 'record', surface = 'parchment'} = {}) {
  const status = patronageStatus(state, person, affinities);
  if (!status) return '';
  const {spec, relation, keepsakeTier, projectTier, projectDone, engraved, album, journey} = status;
  const isDark = surface === 'dark';
  const rev = h(revision);
  const who = h(person);
  const busyReason = busy ? '진행 중인 장면을 먼저 마쳐 줘.' : '';

  const tierSteps = KEEPSAKE_STAGE_LABELS.map((label, idx) => {
    const done = keepsakeTier > idx;
    const isNext = keepsakeTier === idx && canUnlockKeepsakeTier(relation, idx);
    const open = canUnlockKeepsakeTier(relation, idx);
    const cls = done ? 'is-done' : isNext ? 'is-next' : open ? 'is-open' : 'is-locked';
    const ico = done ? dsIcon('circle-check', {size: 'xs'}) : isNext ? dsIcon('spark', {size: 'xs'}) : dsIcon('lock', {size: 'xs'});
    const stateText = done ? '완료' : isNext ? '주문 가능' : label;
    return `<div class="cb-patron-pill ${cls}">
      <span class="cb-patron-pill-top">${ico}<span>${idx + 1}단계 · ${h(stateText)}</span></span>
      <span class="cb-patron-pill-name">${h(spec.keepsake.tiers[idx])}</span>
    </div>`;
  }).join('');

  const keepsakeDisabled = busy || !status.canBuyKeepsake;
  const keepsakeTitle = busyReason || status.keepsakeBlock;
  const keepsakeAction = keepsakeTier >= 3
    ? `<span class="ds-badge ds-badge--status cb-patron-done" data-tone="success">${dsIcon('star-filled', {size: 'xs'})}생활 명품 완성</span>`
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyKeepsake && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-keepsake" data-id="keepsake:${who}" data-person="${who}" data-revision="${rev}"${keepsakeDisabled ? ` disabled title="${h(keepsakeTitle)}"` : ''}>${status.keepsakeUnlocked ? `${keepsakeTier + 1}단계 맞추기 · ${h(formatCompactMoney(status.nextKeepsakeCost))}` : `${h(status.nextKeepsakeStageLabel)} 필요`}</button>`;

  const projectSteps = PROJECT_STAGE_LABELS.map((label, idx) => {
    const done = projectTier > idx;
    const isNext = projectTier === idx && canUnlockProjectTier(relation, idx);
    const open = canUnlockProjectTier(relation, idx);
    const cls = done ? 'is-done' : isNext ? 'is-next' : open ? 'is-open' : 'is-locked';
    const ico = done ? dsIcon('circle-check', {size: 'xs'}) : isNext ? dsIcon('spark', {size: 'xs'}) : dsIcon('lock', {size: 'xs'});
    const stateText = done ? '완료' : isNext ? '후원 가능' : label;
    return `<div class="cb-patron-pill ${cls}">
      <span class="cb-patron-pill-top">${ico}<span>${idx + 1}단계 · ${h(stateText)}</span></span>
      <span class="cb-patron-pill-name">${h(spec.project.tiers[idx])}</span>
      <span class="cb-patron-pill-cost">${h(formatCompactMoney(spec.project.tierCosts[idx]))}</span>
    </div>`;
  }).join('');

  const projectDisabled = busy || !status.canBuyProject;
  const projectTitle = busyReason || status.projectBlock;
  const projectAction = projectDone
    ? `<span class="ds-badge ds-badge--status cb-patron-done" data-tone="success">${dsIcon('check', {size: 'xs'})}숙원 완공</span>`
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyProject && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-project" data-id="${h(spec.project.id)}" data-person="${who}" data-revision="${rev}"${projectDisabled ? ` disabled title="${h(projectTitle)}"` : ''}>${status.projectUnlocked ? `${projectTier + 1}단계 후원 · ${h(formatCompactMoney(status.nextProjectCost))}` : `${h(status.nextProjectStageLabel)} 필요`}</button>`;

  const engraveDisabled = busy || !status.canEngrave;
  const engraveTitle = busyReason || status.engraveBlock;

  const albumDisabled = busy || !status.canBuyAlbum;
  const albumTitle = busyReason || status.albumBlock;
  const albumAction = album
    ? `<span class="ds-badge ds-badge--status cb-patron-done" data-tone="success">${dsIcon('check', {size: 'xs'})}양장 화첩 제본 완료</span>`
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyAlbum && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-album" data-id="album:${who}" data-person="${who}" data-revision="${rev}"${albumDisabled ? ` disabled title="${h(albumTitle)}"` : ''}>${status.albumUnlocked ? `화첩 제본 · ${h(formatCompactMoney(status.albumCost))}` : '아는 사이 10+ 필요'}</button>`;

  const hasUnlockedAny = keepsakeTier > 0 || projectTier > 0 || Boolean(engraved) || Boolean(album);
  const presentHere = partyRoster(state).present.includes(person);
  const inCombat = combatEngaged(state);
  const sceneBlock = busyReason || (inCombat ? '전투를 마친 뒤에 여유롭게 꺼낼 수 있어.' : !presentHere ? `${person}와(과) 지금 같은 자리에 있을 때 바로 장면으로 이어갈 수 있어.` : '');
  const refundCoins = hasUnlockedAny ? patronageRefundAmount(state, person) : 0;
  const resetConfirm = `${person}의 동료 후원(애장품·숙원·각인·화첩)을 초기화하고 사용한 ${formatMoney(refundCoins)}을(를) 전액 돌려받을까요?\n가방에 보관된 해당 후원 기념품도 함께 회수되며, 1단계부터 AI 반응 장면과 함께 다시 진행할 수 있습니다.`;
  const sceneBar = hasUnlockedAny ? `<div class="cb-patron-scene-bar">
        <span class="cb-patron-scene-hint">${presentHere ? '후원한 애장품·숙원 이야기를 지금 장면에서 바로 꺼내 AI 반응 장면을 볼 수 있습니다.' : '같은 자리에 있을 때 꺼내면 AI 반응 장면으로 이어집니다.'}</span>
        <div class="ds-btn-group cb-patron-scene-acts" data-layout="hug">
          <button type="button" class="ds-btn ds-btn--sm ds-btn--danger cb-btn is-sm" data-act="field-action" data-command="patron-reset" data-id="reset:${who}" data-person="${who}" data-revision="${rev}" data-confirm="${h(resetConfirm)}"${busy ? ` disabled title="${h(busyReason)}"` : ''}>${dsIcon('refresh', {size: 'xs'})}초기화 · ${h(formatCompactMoney(refundCoins))} 환불</button>
          <button type="button" class="ds-btn ds-btn--sm ds-btn--secondary cb-btn is-sm" data-act="patron-scene" data-id="scene:${who}" data-person="${who}"${sceneBlock ? ` disabled title="${h(sceneBlock)}"` : ''}>${dsIcon('spark', {size: 'xs'})}지금 장면에서 꺼내기</button>
        </div>
      </div>` : '';

  const summaryDisplay = String(status.summaryLine || '').replace(/\s*✓/gu, ' 완료');

  return `<details class="cb-patron${isDark ? ' is-dark' : ''}" data-notebook-detail="patron:${h(scope)}:${who}" data-patron-person="${who}">
    <summary class="cb-patron-head">
      <span class="cb-patron-title">${dsIcon('crown', {size: 'sm'})}${isDark ? '동료 후원 · 애장품 &amp; 숙원' : '동료 후원 · 생활 애장품 &amp; 숙원'}</span>
      <span class="cb-patron-head-right">
        <span class="ds-badge ds-badge--status cb-patron-sum" data-tone="${hasUnlockedAny ? 'accent' : 'neutral'}">${h(summaryDisplay)}</span>
        ${dsIcon('chevron-down', {size: 'xs', className: 'cb-patron-chev'})}
      </span>
    </summary>
    <div class="cb-patron-body" data-surface="${isDark ? 'dark' : 'parchment'}">
      <section class="cb-patron-sec" aria-label="${who} 생활 애장품">
        <div class="cb-patron-row">
          <div class="cb-patron-info">
            <div class="cb-patron-name">
              <strong>${h(spec.keepsake.name)}</strong>
              <span class="ds-badge ds-badge--status cb-patron-tag" data-tone="neutral">생활 소장품</span>
              <span class="ds-badge ds-badge--status ds-num" data-tone="accent">${keepsakeTier} / 3단계</span>
            </div>
            <p class="cb-patron-desc">${keepsakeTier >= 3
              ? `최종 명품 완성: <b>${h(spec.keepsake.tiers[2])}</b> · 수집품 「${h(spec.keepsake.decorName)}」 가방(기념품) 보관 · AI 장면 영구 반영`
              : `다음 주문 (${keepsakeTier + 1}단계 · ${h(status.nextKeepsakeStageLabel)}): <b>${h(spec.keepsake.tiers[keepsakeTier])}</b> · 전용 대사 &amp; AI 장면 묘사${keepsakeTier === 2 ? ` · 수집품 「${h(spec.keepsake.decorName)}」 가방 보관` : ''}`}</p>
          </div>
          <div class="cb-patron-act">${keepsakeAction}</div>
        </div>
        <div class="cb-patron-pills">${tierSteps}</div>
        ${status.currentKeepsakeQuote ? `<blockquote class="cb-patron-quote">${h(status.currentKeepsakeQuote)}</blockquote>` : ''}
      </section>

      <section class="cb-patron-sec" aria-label="${who} 숙원 프로젝트">
        <div class="cb-patron-row">
          <div class="cb-patron-info">
            <div class="cb-patron-name">
              <strong>${h(spec.project.title)}</strong>
              <span class="ds-badge ds-badge--status cb-patron-tag" data-tone="info">숙원 프로젝트</span>
              <span class="ds-badge ds-badge--status ds-num" data-tone="accent">${projectTier} / 3단계</span>
              <span class="ds-badge ds-badge--status cb-patron-tag" data-tone="neutral">총 ${h(formatCompactMoney(spec.project.cost))}</span>
            </div>
            <p class="cb-patron-desc">${h(spec.project.summary)}${projectDone
              ? ` · 3단계 완공 완료`
              : ` · 다음 후원 (${projectTier + 1}단계 · ${h(status.nextProjectStageLabel)}): <b>${h(spec.project.tiers[projectTier])}</b>`}</p>
            <p class="cb-patron-reward">${dsIcon('gift', {size: 'xs'})}3단계 완공 보상 · 기념품 「${h(spec.project.rewardName)}」 가방 보관 · 프로필 진열 · AI 장면 묘사</p>
          </div>
          <div class="cb-patron-act">${projectAction}</div>
        </div>
        <div class="cb-patron-pills">${projectSteps}</div>
        ${status.currentProjectQuote ? `<blockquote class="cb-patron-quote${projectDone ? ' is-ok' : ''}">${h(status.currentProjectQuote)}</blockquote>` : ''}
      </section>

      <div class="cb-patron-grid">
        <section class="cb-patron-box" data-patron-form-host aria-label="${who} 맞춤 각인">
          <div class="cb-patron-box-head">
            <strong>맞춤 각인 증표</strong>
            <span class="cb-patron-price">${renderMoney(status.engravingCost)}</span>
          </div>
          <p class="cb-patron-desc">${engraved ? `새긴 문구: <b>“${h(engraved.text)}”</b>` : '직접 적은 한 줄(최대 60자)을 동료가 AI 장면에서 기억하고 꺼냅니다.'}</p>
          <div class="cb-patron-engrave-row">
            <input type="text" class="ds-input ds-input--sm cb-patron-input" maxlength="60" value="${h(engraved?.text || '')}" placeholder="예: 언제든 무사히 돌아와" data-patron-field="text" aria-label="${who}에게 새길 각인 문구"${engraveDisabled ? ' disabled' : ''}>
            <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="field-action" data-command="patron-engrave" data-id="engrave:${who}" data-person="${who}" data-patron-form="engrave" data-revision="${rev}"${engraveDisabled ? ` disabled title="${h(engraveTitle)}"` : ''}>${engraved ? '문구 변경' : '각인 주문'}</button>
          </div>
        </section>

        <section class="cb-patron-box" aria-label="${who} 여정 화첩">
          <div class="cb-patron-box-head">
            <strong>「우리의 여정」 양장 화첩</strong>
            <span class="cb-patron-price">${renderMoney(status.albumCost)}</span>
          </div>
          <p class="cb-patron-desc">${album ? `「${h(album.title)}」 (${h(album.summary || journey.summary)})` : `실제 동행 기록(${h(journey.summary)})을 양장본으로 묶어 가방 보관·프로필 진열과 AI 회상 문맥을 남깁니다.`}</p>
          <div class="cb-patron-box-foot">${albumAction}</div>
        </section>
      </div>
      ${sceneBar}
    </div>
  </details>`;
}

export function patronageSouvenirShelf(state) {
  const items = patronageSouvenirs(state);
  if (!items.length) return '';
  const chips = items.map(item =>
    `<span class="cb-patron-souvenir"><em class="dossier-mono">${h(item.kind)}</em><b>${h(item.name)}</b><small>${h(item.person)}</small></span>`
  ).join('');
  return `<div class="cb-keepsakes cb-patron-shelf">
    <p class="cb-kicker"><i class="cb-star" aria-hidden="true">✦</i>동료 후원 기념품 <b>${items.length}</b></p>
    <div class="cb-patron-souvenirs">${chips}</div>
  </div>`;
}
