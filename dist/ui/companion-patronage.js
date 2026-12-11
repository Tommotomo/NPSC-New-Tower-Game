import {escapeHTML as h} from './shared.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {KEEPSAKE_STAGE_LABELS} from '../game/companion-patronage-data.js';
import {canUnlockKeepsakeTier, patronageSouvenirs, patronageStatus} from '../game/companion-patronage.js';

export function companionPatronageBlock(state, person, {affinities = null, revision = 0, busy = false, scope = 'record'} = {}) {
  const status = patronageStatus(state, person, affinities);
  if (!status) return '';
  const {spec, relation, keepsakeTier, projectDone, engraved, album, journey} = status;
  const rev = h(revision);
  const who = h(person);
  const busyReason = busy ? '진행 중인 장면을 먼저 마쳐 줘.' : '';

  const tierPills = KEEPSAKE_STAGE_LABELS.map((label, idx) => {
    const done = keepsakeTier > idx;
    const open = canUnlockKeepsakeTier(relation, idx);
    const cls = done ? 'is-done' : open ? 'is-open' : 'is-locked';
    const mark = done ? '✓' : open ? '○' : '·';
    return `<span class="cb-patron-pill ${cls} dossier-mono">${mark} ${idx + 1}단계 (${h(label)})</span>`;
  }).join('');

  const keepsakeDisabled = busy || !status.canBuyKeepsake;
  const keepsakeTitle = busyReason || status.keepsakeBlock;
  const keepsakeAction = keepsakeTier >= 3
    ? '<span class="cb-patron-done dossier-mono">★ 생활 명품 완성</span>'
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyKeepsake && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-keepsake" data-id="keepsake:${who}" data-person="${who}" data-revision="${rev}"${keepsakeDisabled ? ` disabled title="${h(keepsakeTitle)}"` : ''}>${status.keepsakeUnlocked ? `${keepsakeTier + 1}단계 맞추기 · ${h(formatCompactMoney(status.nextKeepsakeCost))}` : `${h(status.nextKeepsakeStageLabel)} 필요`}</button>`;

  const projectDisabled = busy || !status.canBuyProject;
  const projectTitle = busyReason || status.projectBlock;
  const projectAction = projectDone
    ? '<span class="cb-patron-done dossier-mono">✓ 후원 완료</span>'
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyProject && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-project" data-id="${h(spec.project.id)}" data-person="${who}" data-revision="${rev}"${projectDisabled ? ` disabled title="${h(projectTitle)}"` : ''}>${status.projectUnlocked ? `숙원 후원 · ${h(formatCompactMoney(spec.project.cost))}` : '동료 30+ 필요'}</button>`;

  const engraveDisabled = busy || !status.canEngrave;
  const engraveTitle = busyReason || status.engraveBlock;

  const albumDisabled = busy || !status.canBuyAlbum;
  const albumTitle = busyReason || status.albumBlock;
  const albumAction = album
    ? '<span class="cb-patron-done dossier-mono">✓ 양장 화첩 제본 완료</span>'
    : `<button type="button" class="ds-btn ds-btn--sm ${status.canBuyAlbum && !busy ? 'ds-btn--primary is-primary' : 'ds-btn--secondary'} cb-btn is-sm" data-act="field-action" data-command="patron-album" data-id="album:${who}" data-person="${who}" data-revision="${rev}"${albumDisabled ? ` disabled title="${h(albumTitle)}"` : ''}>${status.albumUnlocked ? `화첩 제본 · ${h(formatCompactMoney(status.albumCost))}` : '아는 사이 10+ 필요'}</button>`;

  return `<details class="cb-patron" data-notebook-detail="patron:${h(scope)}:${who}" data-patron-person="${who}">
    <summary class="cb-patron-head">
      <span class="cb-patron-title"><i class="cb-star" aria-hidden="true">✦</i>동료 후원 · 생활 애장품 &amp; 숙원</span>
      <span class="cb-patron-sum dossier-mono">${h(status.summaryLine)}</span>
    </summary>
    <div class="cb-patron-body" data-surface="parchment">
      <section class="cb-patron-sec" aria-label="${who} 생활 애장품">
        <div class="cb-patron-row">
          <div class="cb-patron-info">
            <div class="cb-patron-name"><strong>${h(spec.keepsake.name)}</strong><span class="cb-patron-tag dossier-mono">생활 소장품</span></div>
            <div class="cb-patron-pills">${tierPills}</div>
            <p class="cb-patron-desc">${keepsakeTier >= 3
              ? `최종 명품 완성: <b>${h(spec.keepsake.tiers[2])}</b> · 수집품 「${h(spec.keepsake.decorName)}」 획득 · AI 장면 영구 반영`
              : `다음 주문 (${keepsakeTier + 1}단계 · ${h(status.nextKeepsakeStageLabel)}): <b>${h(spec.keepsake.tiers[keepsakeTier])}</b> · 전용 대사 &amp; AI 장면 묘사${keepsakeTier === 2 ? ` · 수집품 「${h(spec.keepsake.decorName)}」` : ''}`}</p>
          </div>
          <div class="cb-patron-act">${keepsakeAction}</div>
        </div>
        ${status.currentKeepsakeQuote ? `<blockquote class="cb-patron-quote">${h(status.currentKeepsakeQuote)}</blockquote>` : ''}
      </section>

      <section class="cb-patron-sec" aria-label="${who} 숙원 프로젝트">
        <div class="cb-patron-row">
          <div class="cb-patron-info">
            <div class="cb-patron-name"><strong>${h(spec.project.title)}</strong><span class="cb-patron-tag dossier-mono">동료 30+</span></div>
            <p class="cb-patron-desc">${h(spec.project.summary)}</p>
            <p class="cb-patron-reward">보상 · 기념품 「${h(spec.project.rewardName)}」 · 프로필 진열 · AI 장면 영구 기억</p>
          </div>
          <div class="cb-patron-act">${projectAction}</div>
        </div>
        ${projectDone ? `<blockquote class="cb-patron-quote is-ok">${h(spec.project.quote)}</blockquote>` : ''}
      </section>

      <div class="cb-patron-grid">
        <section class="cb-patron-box" data-patron-form-host aria-label="${who} 맞춤 각인">
          <div class="cb-patron-box-head">
            <strong>맞춤 각인 증표</strong>
            <span class="dossier-mono">${renderMoney(status.engravingCost)}</span>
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
            <span class="dossier-mono">${renderMoney(status.albumCost)}</span>
          </div>
          <p class="cb-patron-desc">${album ? `「${h(album.title)}」 (${h(album.summary || journey.summary)})` : `실제 동행 기록(${h(journey.summary)})을 양장본으로 묶어 프로필 진열과 AI 회상 문맥을 남깁니다.`}</p>
          <div class="cb-patron-box-foot">${albumAction}</div>
        </section>
      </div>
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
