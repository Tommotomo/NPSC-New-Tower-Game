// 경량 길드 장면 헬퍼(장면 위 길드 버튼 · 구조/합동 원정 배너 · 통합 행동 행).
// 무거운 길드 회관 모달(guild.js · guild-hall.js · guild-people.js)을 초기 번들에서 지연 로딩할 수 있도록 분리했다.
import {dsIcon, escapeHTML as h, renderButton} from './shared.js';
import {
  RESCUE_STEP_NAMES, currentGuildBranch, withSubject, guildBadge, guildGreeting, guildRescueBoard,
} from '../game/guild.js';
import {activeExpeditionView} from '../game/guild-expedition.js';
import {extraNpcPortrait, localNpcPortrait, npcPortraitUrl} from '../game/portraits.js';

const PIN = dsIcon('pin', {size: 'xs'});
const CREST = dsIcon('shield', {size: 'md'});

export function guildFace(name, className = 'guild-face') {
  const src = npcPortraitUrl(name);
  const local = src ? localNpcPortrait(src, {size: 's'}) || src : extraNpcPortrait('s');
  return `<img class="${className}" src="${h(local)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
}

export function guildActButton(command, id, revision, label, {extra = '', className = 'guild-btn', size = 'md', disabled = false, choice = ''} = {}) {
  const isPrimary = /\bis-primary\b/u.test(className);
  const dsCls = `ds-btn ${isPrimary ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--${size} ${className}`;
  return renderButton({
    action: 'field-action',
    className: dsCls,
    attrs: `data-command="${h(command)}" data-id="${h(id)}" data-revision="${h(revision)}"${choice ? ` data-choice="${h(choice)}"` : ''}${extra}${disabled ? ' disabled' : ''}`,
    contentHTML: `<span>${h(label)}</span>`,
  });
}

export function diamonds(steps, compact = false) {
  return `<ol class="guild-steps${compact ? ' is-compact' : ''}" aria-label="구조 단계">${steps.map(step =>
    `<li class="${step.done ? 'is-done' : step.now ? 'is-now' : ''}"><i aria-hidden="true"></i><span>${h(step.name)}</span></li>`).join('')}</ol>`;
}

export function guildSceneButton(state) {
  if (!currentGuildBranch(state)) return '';
  const badge = guildBadge(state);
  return renderButton({
    action: 'open-panel',
    className: 'tower-btn secondary linked-action-btn guild-open',
    attrs: `data-id="guild" data-guild-tab="board" aria-haspopup="dialog" title="길드 게시판 · 장부 · 회보"${badge ? ' data-guild-pin="true"' : ''}`,
    contentHTML: `${CREST}<span>길드 게시판</span>${badge ? `<span class="guild-pin-badge" aria-label="붉은 핀">${PIN}</span>` : ''}`,
  });
}

export function guildSceneBanners(state, {actions = true} = {}) {
  const revision = state.field?.revision ?? 0;
  const parts = [];
  const greeting = guildGreeting(state);
  if (greeting) {
    parts.push(`<div class="scene-mail-banner guild-banner is-greeting" role="status"><span>✦ ${h(withSubject(greeting.name))} 길에서 손을 흔든다. ${h(greeting.floor)}층에서 데려온 사람이다.</span><div class="ds-btn-group scene-mail-banner-actions" data-layout="hug">${
      guildActButton('guild-greet', greeting.id, revision, '인사를 받는다', {className: 'is-primary scene-mail-banner-btn', size: 'sm'})}</div></div>`);
  }
  const active = guildRescueBoard(state).active;
  if (active) parts.push(rescueStrip(active) + (actions && active.here && active.choices.length ? rescueActions(state, active) : ''));
  const expedition = activeExpeditionView(state);
  if (expedition) parts.push(expeditionStrip(expedition) + (actions ? expeditionActions(state, expedition) : ''));
  return parts.join('');
}

export function guildSceneActions(state) {
  return rescueActions(state) + expeditionActions(state);
}

function classifyGuildMetaTone(tag) {
  if (/선제공격(?!\s*없음)|[−-]\s*\d.*(?:HP|MP)|(?:HP|MP)\s*[−-]\s*\d|피해|위험|\+\s*\d+분/u.test(tag)) return 'risk';
  if (/[−-]\s*\d+분|해소|회복|확보|보상/u.test(tag)) return 'good';
  if (/판정|절충|말 전하기/u.test(tag)) return 'accent';
  return '';
}

function renderInlineMeta(tags) {
  return tags.map((tag, index) => {
    const tone = classifyGuildMetaTone(tag);
    return `${index > 0 ? '<span class="d3-act-meta-sep" aria-hidden="true">·</span>' : ''}<span class="d3-act-meta-item${tone ? ' is-' + tone : ''}">${h(tag)}</span>`;
  }).join('');
}

export function guildUnifiedActions(state) {
  const revision = state.field?.revision ?? 0;
  const headerTags = [];
  const previewParts = [];
  const chunks = [];
  let count = 0;

  const active = guildRescueBoard(state).active;
  if (active && active.here && active.choices.length) {
    const stepName = RESCUE_STEP_NAMES[active.nextStep - 1];
    headerTags.push(`구조 ${active.nextStep}/4 · ${stepName}`);
    previewParts.push(`구조 ${active.choices.length}`);
    count += active.choices.length;
    chunks.push(active.choices.map(choice => {
      const minuteTag = `${choice.minutes}분`;
      const meta = [...choice.tags.filter(tag => tag !== minuteTag), minuteTag];
      return renderButton({
        action: 'field-action',
        className: 'd3-act-row is-rescue' + (choice.talk ? ' is-talk' : ''),
        attrs: `data-command="guild-rescue-step" data-id="${h(active.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML: `<span class="d3-act-row-kind"><span class="d3-act-pill">구조</span><span class="d3-act-step">${choice.talk ? '짝에게' : h(stepName)}</span></span>`
          + `<span class="d3-act-row-label">${h(choice.label)}</span>`
          + `<span class="d3-act-row-meta">${renderInlineMeta(meta)}<span class="d3-act-row-go" aria-hidden="true">›</span></span>`,
      });
    }).join(''));
  }

  const expedition = activeExpeditionView(state);
  if (expedition && expedition.here && expedition.choices.length) {
    const actName = expedition.acts[expedition.nextAct - 1].name;
    headerTags.push(`합동 ${expedition.nextAct}/${expedition.acts.length} · ${actName}`);
    previewParts.push(`합동 ${expedition.choices.length}`);
    count += expedition.choices.length;
    if (expedition.sceneText) chunks.push(`<p class="d3-act-note">${h(expedition.sceneText)}</p>`);
    chunks.push(expedition.choices.map(choice => {
      const talk = choice.side === '절충' || choice.side === '말 전하기';
      const time = choice.tags.filter(tag => /분$/u.test(tag));
      const rest = choice.tags.filter(tag => !/분$/u.test(tag));
      const meta = [...rest, ...time];
      return renderButton({
        action: 'field-action',
        className: 'd3-act-row is-rescue is-expedition' + (talk ? ' is-talk' : ''),
        attrs: `data-command="guild-expedition-act" data-id="${h(expedition.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML: `<span class="d3-act-row-kind"><span class="d3-act-pill">합동</span><span class="d3-act-step">${h(choice.side || actName)}</span></span>`
          + `<span class="d3-act-row-label">${h(choice.label)}</span>`
          + `<span class="d3-act-row-meta">${renderInlineMeta(meta)}<span class="d3-act-row-go" aria-hidden="true">›</span></span>`,
      });
    }).join(''));
  }

  return {count, headerTags, previewParts, html: chunks.join('')};
}

function expeditionStrip(view) {
  const next = view.nextAct ? view.acts[view.nextAct - 1].name : '';
  const crew = [view.leader, view.companion].filter(Boolean);
  return `<section class="guild-strip is-expedition" aria-label="길드 합동 원정 진행">
    <div class="guild-strip-main">
      <span class="guild-strip-kicker">${CREST} ${view.kind === 'overseas' ? '해외 원정' : '합동 원정'} · ${h(view.floorName)}</span>
      <strong>「${h(view.title)}」</strong>
      ${diamonds(view.acts, true)}
    </div>
    <div class="guild-strip-side">
      <span class="guild-strip-pair">${crew.map(name => guildFace(name, 'guild-mini')).join('')}<span>${view.companion ? '대장 · 동행' : '대장'}<b>${h(crew.join(' · '))}</b></span></span>
      <span class="guild-strip-next">${next ? `다음 · ${h(next)}${view.here ? '' : ` — ${h(view.where)}`}` : ''}</span>
    </div>
  </section>`;
}

let expeditionActionsOpenKey = null;
const expeditionActionsKey = (state, view) => view ? JSON.stringify([state.id, state.turn, view.id, view.nextAct]) : null;
export function setExpeditionActionsOpen(open, state) {
  expeditionActionsOpenKey = open ? expeditionActionsKey(state, activeExpeditionView(state)) : null;
}

export function expeditionActions(state, view = activeExpeditionView(state), {open = null} = {}) {
  if (!view || !view.here || !view.choices.length) return '';
  const revision = state.field?.revision ?? 0;
  const actName = view.acts[view.nextAct - 1].name;
  const opened = open ?? (expeditionActionsOpenKey === expeditionActionsKey(state, view));
  return `<details class="guild-acts guild-fold-acts guild-expedition-acts is-expedition" data-guild-expedition-fold${opened ? ' open' : ''} aria-label="원정 행동">
    <summary><span class="guild-acts-title">원정 행동</span><span class="guild-acts-step">${h(view.nextAct)} / ${h(view.acts.length)} · ${h(actName)} · 선택 ${h(view.choices.length)}</span>${view.relay && view.nextAct === 2 ? '<span class="guild-acts-route">말 전하기</span>' : ''}<span class="guild-acts-toggle" aria-hidden="true"></span></summary>
    ${view.sceneText ? `<p class="guild-acts-text">${h(view.sceneText)}</p>` : ''}
    <div class="guild-acts-grid">
    ${view.choices.map(choice => {
      const talk = choice.side === '절충' || choice.side === '말 전하기';
      const time = choice.tags.filter(tag => /분$/u.test(tag)), rest = choice.tags.filter(tag => !/분$/u.test(tag));
      return renderButton({
        action: 'field-action',
        className: 'guild-arow' + (talk ? ' is-talk' : ''),
        attrs: `data-command="guild-expedition-act" data-id="${h(view.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML: `<span class="guild-arow-k">${h(choice.side || actName)}</span><span class="guild-arow-x">${h(choice.label)}</span><span class="guild-arow-meta">${rest.map(tag =>
          `<span class="guild-tag">${h(tag)}</span>`).join('')}${time.map(tag => `<span class="guild-tag is-time">${h(tag)}</span>`).join('')}</span>`,
      });
    }).join('')}
    </div>
  </details>`;
}

function rescueStrip(active) {
  const next = active.nextStep ? RESCUE_STEP_NAMES[active.nextStep - 1] : '';
  return `<section class="guild-strip" aria-label="길드 구조 의뢰 진행">
    <div class="guild-strip-main">
      <span class="guild-strip-kicker">${PIN} 구조 의뢰 · ${h(active.floorName)}</span>
      <strong>${h(active.person.name)} — ${h(active.kindName)}</strong>
      ${diamonds(active.steps, true)}
    </div>
    <div class="guild-strip-side">
      ${active.solo ? '<span class="guild-strip-pair is-solo">혼자 간다</span>' : `<span class="guild-strip-pair">${guildFace(active.partner, 'guild-mini')}<span>구조 짝<b>${h(active.partner)}</b></span></span>`}
      <span class="guild-strip-next">${next ? `다음 · ${h(next)}${active.here ? '' : ` — ${h(active.where)}`}` : ''}</span>
    </div>
  </section>`;
}

let rescueActionsOpenKey = null;
const rescueActionsKey = (state, active) => active ? JSON.stringify([state.id, state.turn, active.id]) : null;
export function setRescueActionsOpen(open, state) {
  rescueActionsOpenKey = open ? rescueActionsKey(state, guildRescueBoard(state).active) : null;
}

export function rescueActions(state, active = guildRescueBoard(state).active) {
  if (!active || !active.here || !active.choices.length) return '';
  const revision = state.field?.revision ?? 0;
  const stepName = RESCUE_STEP_NAMES[active.nextStep - 1];
  return `<details class="guild-acts guild-fold-acts guild-rescue-acts" data-guild-rescue-fold${rescueActionsOpenKey === rescueActionsKey(state, active) ? ' open' : ''} aria-label="구조 행동">
    <summary><span class="guild-acts-title">구조 행동</span><span class="guild-acts-step">${h(active.nextStep)} / 4 · ${h(stepName)}</span>${active.route && active.nextStep === 3 ? `<span class="guild-acts-route">${h(active.route.label)}</span>` : ''}<span class="guild-acts-toggle" aria-hidden="true"></span></summary>
    <div class="guild-acts-grid">
    ${active.choices.map(choice => {
      const minuteTag = `${choice.minutes}분`;
      const extraTags = choice.tags.filter(tag => tag !== minuteTag);
      return renderButton({
        action: 'field-action',
        className: 'guild-arow' + (choice.talk ? ' is-talk' : ''),
        attrs: `data-command="guild-rescue-step" data-id="${h(active.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML: `<span class="guild-arow-k">${choice.talk ? '짝에게' : h(stepName)}</span><span class="guild-arow-x">${h(choice.label)}</span><span class="guild-arow-meta">${extraTags.map((tag, index) =>
          `<span class="guild-tag${index === 0 && /−/.test(tag) ? ' is-go' : ''}">${h(tag)}</span>`).join('')}<span class="guild-tag is-time">${h(minuteTag)}</span></span>`,
      });
    }).join('')}
    </div>
  </details>`;
}
