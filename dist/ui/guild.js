// 등반자 길드 화면 (GUILD-PLAN.md 10절 시안). 길드 창구 창(게시판·장부·회보), 장면의 붉은 핀 알림,
// 구조 단계 띠와 구조 행동 칸. 상태를 바꾸는 단추는 모두 field-action으로 보낸다.
import {dsIcon, dsQtyAction, escapeHTML as h, renderButton} from './shared.js';
import {placeById} from '../game/data.js';
import {formatCompactMoney, renderMoney} from './money.js';
import {
  RESCUE_STEP_NAMES, currentGuildBranch, withSubject, guildBadge, guildCounterView, guildGreeting, guildRescueBoard,
} from '../game/guild.js';
import {visibleBoardQuests} from '../game/board-quests.js';
import {fieldQuestView} from '../game/field-kit.js';
import {activeExpeditionView, expeditionPostings} from '../game/guild-expedition.js';
import {ANGLES, GAZETTE_NAME, REVIEW_WORDINGS, TITLE_MAX, consentAnswer, gazetteDeskView, gazetteIssue, publishedIssues} from '../game/guild-gazette.js';
import {effectiveGuildContext} from '../game/guild-hall.js';
import {withDerivedCache} from '../game/derived-cache.js';
import {sharedGuildBoardEntries} from '../game/account-world.js';
import {guildFace as face, normalizeGuildUiOptions, renderGuildHallShell} from './guild-hall.js';

export const GUILD_TABS = Object.freeze([['lounge', '휴게실'], ['board', '게시판'], ['training', '훈련장'], ['press', '회보실']]);

const PIN = dsIcon('pin', {size: 'xs'});
const CREST = dsIcon('shield', {size: 'md'});
const LANTERN_ICON = '<svg class="guild-gaz-lantern" data-ds-svg="artwork" viewBox="0 0 44 28" width="24" height="16" aria-hidden="true"><path d="M16 23 L16 11 Q22 4 28 11 L28 23 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M22 10 Q25 14 22 18 Q19 14 22 10 Z" fill="currentColor"/><line x1="12" y1="23" x2="32" y2="23" stroke="currentColor" stroke-width="1.6"/></svg>';

// 등반패 지부별 도장 1안(고전 목판 이형 잉크 인장) 규격.
const BRANCH_STAMP_SPEC = Object.freeze({
  hq:          {shape:'scallop', tilt:-5, code:'0층 · 본부'},
  bellgate:    {shape:'arch',    tilt:4,  code:'제1 · 지부'},
  redforge:    {shape:'gear',    tilt:-6, code:'제2 · 지부'},
  sailport:    {shape:'compass', tilt:5,  code:'제3 · 지부'},
  floodgarden: {shape:'ripple',  tilt:-4, code:'제4 · 지부'},
  fourways:    {shape:'octagon', tilt:6,  code:'바깥 · 출장'},
});

function inkFilterDefs(id) {
  return `<defs><filter id="${id}" x="-14%" y="-14%" width="128%" height="128%">`
    + '<feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves="3" seed="5" result="t"/>'
    + '<feDisplacementMap in="SourceGraphic" in2="t" scale="1.25" xChannelSelector="R" yChannelSelector="G" result="d"/>'
    + '<feTurbulence type="fractalNoise" baseFrequency="0.68" numOctaves="2" seed="17" result="s"/>'
    + '<feComponentTransfer in="s" result="a"><feFuncA type="table" tableValues="0.58 0.88 1 1 0.94 0.72"/></feComponentTransfer>'
    + '<feComposite in="d" in2="a" operator="in"/></filter></defs>';
}

function branchEmblemPaths(id) {
  if (id === 'hq') {
    return '<path d="M-16 14 L-16 -2 A16 16 0 0 1 16 -2 L16 14" fill="none" stroke="currentColor" stroke-width="1.9"/>'
      + '<path d="M-11 14 L-11 -1 A11 11 0 0 1 11 -1 L11 14" fill="none" stroke="currentColor" stroke-width="1.1" opacity="0.8"/>'
      + '<path d="M0 -15 L2.4 -8 L9 -5.5 L2.4 -3 L0 3.5 L-2.4 -3 L-9 -5.5 L-2.4 -8 Z" fill="currentColor"/>'
      + '<line x1="-19" y1="14" x2="19" y2="14" stroke="currentColor" stroke-width="1.8"/>'
      + '<line x1="-14" y1="17.5" x2="14" y2="17.5" stroke="currentColor" stroke-width="1.1" opacity="0.8"/>';
  }
  if (id === 'bellgate') {
    return '<line x1="-15" y1="-13" x2="15" y2="-13" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M0 -13 L0 -9 M-10 8 C-10 -2, -7 -9, 0 -9 C7 -9, 10 -2, 10 8 L13 11 L-13 11 Z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/>'
      + '<circle cx="0" cy="14" r="2.2" fill="currentColor"/>'
      + '<path d="M-16 1 Q-19 5 -16 9 M16 1 Q19 5 16 9" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity="0.78"/>';
  }
  if (id === 'redforge') {
    return '<path d="M-15 4 L15 4 L11 10 L-10 10 L-15 6 Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>'
      + '<path d="M-7 10 L-10 16 L10 16 L7 10" fill="none" stroke="currentColor" stroke-width="1.7"/>'
      + '<path d="M-12 -11 L10 1 M12 -11 L-10 1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'
      + '<path d="M-15 -8 L-9 -14 L-6 -11 L-12 -5 Z" fill="currentColor"/>'
      + '<path d="M9 -13 Q14 -12 15 -7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'
      + '<path d="M0 -16 Q3 -11 0 -7 Q-3 -11 0 -16 Z" fill="currentColor"/>';
  }
  if (id === 'sailport') {
    return '<line x1="0" y1="-15" x2="0" y2="9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
      + '<path d="M1 -13 Q14 -4 11 6 L1 6 Z" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
      + '<path d="M-2 -10 Q-11 -3 -9 5 L-2 5 Z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>'
      + '<path d="M-15 11 Q-10 8 -5 11 T5 11 T15 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'
      + '<path d="M-11 16 Q-6 13 0 16 T11 16" fill="none" stroke="currentColor" stroke-width="1.2" opacity="0.75" stroke-linecap="round"/>';
  }
  if (id === 'floodgarden') {
    return '<path d="M-17 9 L-17 1 A17 11 0 0 1 17 1 L17 9" fill="none" stroke="currentColor" stroke-width="1.7"/>'
      + '<path d="M-9 9 A9 9 0 0 1 9 9" fill="none" stroke="currentColor" stroke-width="1.5"/>'
      + '<path d="M-14 -12 Q-2 -15 12 -9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'
      + '<path d="M-8 -12 Q-10 -5 -8 1 M0 -13 Q-1 -6 1 0 M7 -11 Q9 -5 7 1" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/>'
      + '<path d="M-16 14 Q-8 11 0 14 T16 14" fill="none" stroke="currentColor" stroke-width="1.35" opacity="0.82"/>';
  }
  return '<path d="M0 -16 L3 -3 L16 0 L3 3 L0 16 L-3 3 L-16 0 L-3 -3 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<path d="M-9 -9 L9 9 M9 -9 L-9 9" stroke="currentColor" stroke-width="1.1" opacity="0.7"/>'
    + '<circle cx="0" cy="0" r="3.4" fill="currentColor"/><circle cx="0" cy="-16" r="1.4" fill="currentColor"/>';
}

function branchStampFrame(shape, done) {
  const sw = done ? 2.1 : 1.2;
  const dash = done ? '' : ' stroke-dasharray="3.5 3.5"';
  if (shape === 'scallop') {
    const pts = Array.from({length:32}, (_, i) => {
      const a = (i / 32) * Math.PI * 2, r = i % 2 === 0 ? 54 : 50.5;
      return `${(60 + Math.cos(a) * r).toFixed(1)},${(60 + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="currentColor" stroke-width="${sw}"${dash}/>`
      + `<circle cx="60" cy="60" r="46" fill="none" stroke="currentColor" stroke-width="1.1"${dash}/>`;
  }
  if (shape === 'gear') {
    const pts = Array.from({length:24}, (_, i) => {
      const a = (i / 24) * Math.PI * 2, r = i % 2 === 0 ? 53.5 : 49.5;
      return `${(60 + Math.cos(a) * r).toFixed(1)},${(60 + Math.sin(a) * r).toFixed(1)}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="currentColor" stroke-width="${done ? 2 : 1.2}"${dash}/>`
      + `<circle cx="60" cy="60" r="45.5" fill="none" stroke="currentColor" stroke-width="1.1"${dash}/>`;
  }
  if (shape === 'octagon') {
    const ring = radius => Array.from({length:8}, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      return `${(60 + Math.cos(a) * radius).toFixed(1)},${(60 + Math.sin(a) * radius).toFixed(1)}`;
    }).join(' ');
    return `<polygon points="${ring(54)}" fill="none" stroke="currentColor" stroke-width="${sw}"${dash}/>`
      + `<polygon points="${ring(48)}" fill="none" stroke="currentColor" stroke-width="1" opacity="0.8"${dash}/>`;
  }
  if (shape === 'compass') {
    const ticks = done ? Array.from({length:16}, (_, i) => {
      const a = (i / 16) * Math.PI * 2, r1 = i % 4 === 0 ? 45.5 : 48, r2 = 52;
      return `<line x1="${(60 + Math.cos(a) * r1).toFixed(1)}" y1="${(60 + Math.sin(a) * r1).toFixed(1)}" x2="${(60 + Math.cos(a) * r2).toFixed(1)}" y2="${(60 + Math.sin(a) * r2).toFixed(1)}" stroke="currentColor" stroke-width="${i % 4 === 0 ? 1.5 : 0.9}" opacity="0.8"/>`;
    }).join('') : '';
    return `<circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="${sw}"${dash}/>`
      + `<circle cx="60" cy="60" r="45.5" fill="none" stroke="currentColor" stroke-width="1"${dash}/>${ticks}`;
  }
  if (shape === 'ripple') {
    return `<circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="${done ? 2 : 1.2}"${dash}/>`
      + '<circle cx="60" cy="60" r="47.5" fill="none" stroke="currentColor" stroke-width="0.95" stroke-dasharray="6 3" opacity="0.85"/>'
      + '<circle cx="60" cy="60" r="43.5" fill="none" stroke="currentColor" stroke-width="0.85" opacity="0.65"/>';
  }
  return `<circle cx="60" cy="60" r="53" fill="none" stroke="currentColor" stroke-width="${sw}"${dash}/>`
    + '<circle cx="60" cy="60" r="47" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2.5 2.5" opacity="0.85"/>';
}

function branchStampSVG(stamp, filterId) {
  const spec = BRANCH_STAMP_SPEC[stamp.id] || {shape:'arch', tilt:-5, code:'길드 · 지부'};
  const short = stamp.name.replace(/ (본부|지부|출장소)$/u, '');
  const codeY = spec.shape === 'octagon' ? 28.5 : 25;
  const codeSize = spec.shape === 'octagon' ? 6.6 : 7.4;
  const nameSize = short.length >= 4 ? 11.5 : 13;
  const filt = stamp.done ? ` filter="url(#${filterId})"` : '';
  return `<svg class="guild-stamp-svg" data-ds-svg="artwork" viewBox="0 0 120 120" aria-hidden="true" focusable="false">`
    + `<g transform="rotate(${stamp.done ? spec.tilt : 0} 60 60)"${filt}>`
    + (stamp.done ? '<circle cx="60" cy="60" r="50" fill="currentColor" opacity="0.07"/>' : '')
    + branchStampFrame(spec.shape, stamp.done)
    + `<text x="60" y="${codeY}" text-anchor="middle" fill="currentColor" font-size="${codeSize}" letter-spacing="0.8" opacity="0.88">${h(spec.code)}</text>`
    + `<g transform="translate(60,53) scale(0.9)" opacity="${stamp.done ? 0.96 : 0.62}">${branchEmblemPaths(stamp.id)}</g>`
    + '<line x1="25" y1="74" x2="95" y2="74" stroke="currentColor" stroke-width="0.9" opacity="0.72"/>'
    + `<text class="guild-stamp-name" x="60" y="88.5" text-anchor="middle" fill="currentColor" font-size="${nameSize}" font-weight="600">${h(short)}</text>`
    + `<text x="60" y="100" text-anchor="middle" fill="currentColor" font-size="8.5" letter-spacing="0.8" opacity="0.88">${h(stamp.grade)}</text>`
    + '</g></svg>';
}

function headerSealSVG() {
  const fid = 'guild-seal-ink';
  return `<svg class="guild-seal-svg" data-ds-svg="artwork" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${inkFilterDefs(fid)}`
    + `<g filter="url(#${fid})" transform="rotate(-8 32 32)">`
    + '<circle cx="32" cy="32" r="27" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-width="2"/>'
    + '<circle cx="32" cy="32" r="22.5" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="2.5 2"/>'
    + '<text x="32" y="23.5" text-anchor="middle" fill="currentColor" font-size="7" letter-spacing="1">길드</text>'
    + '<text class="guild-stamp-name" x="32" y="38.5" text-anchor="middle" fill="currentColor" font-size="14" font-weight="600">도장</text>'
    + '<text x="32" y="49" text-anchor="middle" fill="currentColor" font-size="6.5">✦ ✦</text>'
    + '</g></svg>';
}

function gazetteChopSVG(text, filterId) {
  return `<svg class="guild-gaz-chop-svg" data-ds-svg="artwork" viewBox="0 0 132 42" aria-hidden="true" focusable="false">`
    + `<g filter="url(#${filterId})" opacity="0.88">`
    + '<rect x="3" y="3" width="126" height="36" rx="1.5" fill="none" stroke="currentColor" stroke-width="2.2"/>'
    + '<rect x="7" y="7" width="118" height="28" rx="1" fill="none" stroke="currentColor" stroke-width="0.85"/>'
    + `<text class="guild-stamp-name" x="66" y="25.5" text-anchor="middle" fill="currentColor" font-size="12.5" font-weight="600" letter-spacing="1.2">${h(text)}</text>`
    + '</g></svg>';
}

function gazetteClerkSealSVG(filterId) {
  return `<svg class="guild-gaz-clerk-svg" data-ds-svg="artwork" viewBox="0 0 110 110" aria-hidden="true" focusable="false">`
    + `<g filter="url(#${filterId})" transform="rotate(-10 55 55)" opacity="0.84">`
    + '<circle cx="55" cy="55" r="46" fill="none" stroke="currentColor" stroke-width="2.1"/>'
    + '<circle cx="55" cy="55" r="40" fill="none" stroke="currentColor" stroke-width="0.9" stroke-dasharray="3 2"/>'
    + '<line x1="17" y1="42" x2="93" y2="42" stroke="currentColor" stroke-width="0.9"/>'
    + '<line x1="17" y1="68" x2="93" y2="68" stroke="currentColor" stroke-width="0.9"/>'
    + '<text x="55" y="32" text-anchor="middle" fill="currentColor" font-size="8.2" letter-spacing="1">등반자 길드</text>'
    + '<text class="guild-stamp-name" x="55" y="59" text-anchor="middle" fill="currentColor" font-size="13" font-weight="600">서기 검열</text>'
    + '<text x="55" y="83" text-anchor="middle" fill="currentColor" font-size="8.2" letter-spacing="0.8">공식 발행</text>'
    + '</g></svg>';
}

function act(command, id, revision, label, {extra = '', className = 'guild-btn', size = 'md', disabled = false, choice = ''} = {}) {
  const isPrimary = /\bis-primary\b/u.test(className);
  const dsCls = `ds-btn ${isPrimary ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--${size} ${className}`;
  return renderButton({action:'field-action', className:dsCls,
    attrs:`data-command="${h(command)}" data-id="${h(id)}" data-revision="${h(revision)}"${choice ? ` data-choice="${h(choice)}"` : ''}${extra}${disabled ? ' disabled' : ''}`,
    contentHTML:`<span>${h(label)}</span>`});
}

function diamonds(steps, compact = false) {
  return `<ol class="guild-steps${compact ? ' is-compact' : ''}" aria-label="구조 단계">${steps.map(step =>
    `<li class="${step.done ? 'is-done' : step.now ? 'is-now' : ''}"><i aria-hidden="true"></i><span>${h(step.name)}</span></li>`).join('')}</ol>`;
}

// ---------------------------------------------------------------- 장면

// 길드가 있는 마을에서는 롤플레이 박스 좌측 상단에 「길드 게시판」 단추를 고정한다. 새 붉은 핀이 있으면 핀 표시를 붙인다.
export function guildSceneButton(state) {
  if (!currentGuildBranch(state)) return '';
  const badge = guildBadge(state);
  return renderButton({action:'open-panel', className:'tower-btn secondary linked-action-btn guild-open',
    attrs:`data-id="guild" data-guild-tab="board" aria-haspopup="dialog" title="길드 게시판 · 장부 · 회보"${badge ? ' data-guild-pin="true"' : ''}`,
    contentHTML:`${CREST}<span>길드 게시판</span>${badge ? `<span class="guild-pin-badge" aria-label="붉은 핀">${PIN}</span>` : ''}`});
}

// 장면 위의 길드 알림: 구한 사람의 인사, 맡은 구조의 단계 띠, 합동 원정 진행 띠.
// (붉은 핀 여부는 길드 게시판 버튼·게시판 탭 배지로 표시하고, 장면 위 배너는 띄우지 않는다.)
export function guildSceneBanners(state, {actions = true} = {}) {
  const revision = state.field?.revision ?? 0;
  const parts = [];
  const greeting = guildGreeting(state);
  if (greeting) parts.push(`<div class="scene-mail-banner guild-banner is-greeting" role="status"><span>✦ ${h(withSubject(greeting.name))} 길에서 손을 흔든다. ${h(greeting.floor)}층에서 데려온 사람이다.</span><div class="ds-btn-group scene-mail-banner-actions" data-layout="hug">${
    act('guild-greet', greeting.id, revision, '인사를 받는다', {className:'is-primary scene-mail-banner-btn', size:'sm'})}</div></div>`);
  const active = guildRescueBoard(state).active;
  if (active) parts.push(rescueStrip(active) + (actions && active.here && active.choices.length ? rescueActions(state, active) : ''));
  const expedition = activeExpeditionView(state);
  if (expedition) parts.push(expeditionStrip(expedition) + (actions ? expeditionActions(state, expedition) : ''));
  return parts.join('');
}

// 리뉴얼 결의 장면 아래 행동 칸: 구조 행동과 합동 원정 행동.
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

// 리뉴얼(D-3) 통합 「원정 행동」 칸에 넣을 구조·합동 원정 행 데이터.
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

  return { count, headerTags, previewParts, html: chunks.join('') };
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
      <span class="guild-strip-pair">${crew.map(name => face(name, 'guild-mini')).join('')}<span>${view.companion ? '대장 · 동행' : '대장'}<b>${h(crew.join(' · '))}</b></span></span>
      <span class="guild-strip-next">${next ? `다음 · ${h(next)}${view.here ? '' : ` — ${h(view.where)}`}` : ''}</span>
    </div>
  </section>`;
}

// 원정 행동 칸. 지금 막을 할 수 있는 자리에서만 보인다.
// 구조 행동 · 일반 원정 행동처럼 기본은 접고(장면 글을 가리지 않게), 같은 원정 · 턴에서 펼친 상태를 유지한다.
// 펼치면 선택지를 가로로 늘어선 카드로 보인다. 창구 양피지 안에서는 처음부터 펼쳐 둔다.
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
      return renderButton({action:'field-action', className:'guild-arow'+(talk ? ' is-talk' : ''),
        attrs:`data-command="guild-expedition-act" data-id="${h(view.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML:`<span class="guild-arow-k">${h(choice.side || actName)}</span><span class="guild-arow-x">${h(choice.label)}</span><span class="guild-arow-meta">${rest.map(tag =>
          `<span class="guild-tag">${h(tag)}</span>`).join('')}${time.map(tag => `<span class="guild-tag is-time">${h(tag)}</span>`).join('')}</span>`});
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
      ${active.solo ? '<span class="guild-strip-pair is-solo">혼자 간다</span>' : `<span class="guild-strip-pair">${face(active.partner, 'guild-mini')}<span>구조 짝<b>${h(active.partner)}</b></span></span>`}
      <span class="guild-strip-next">${next ? `다음 · ${h(next)}${active.here ? '' : ` — ${h(active.where)}`}` : ''}</span>
    </div>
  </section>`;
}

// 원정 행동처럼 기본은 접고, 같은 의뢰·턴에서 펼친 상태를 유지한다.
let rescueActionsOpenKey = null;
const rescueActionsKey = (state, active) => active ? JSON.stringify([state.id, state.turn, active.id]) : null;
export function setRescueActionsOpen(open, state) {
  rescueActionsOpenKey = open ? rescueActionsKey(state, guildRescueBoard(state).active) : null;
}

// 구조 행동 칸. 지금 단계를 할 수 있는 자리에서만 보인다.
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
      return renderButton({action:'field-action', className:'guild-arow'+(choice.talk ? ' is-talk' : ''),
        attrs:`data-command="guild-rescue-step" data-id="${h(active.id)}" data-choice="${h(choice.key)}" data-revision="${h(revision)}"${state.pendingReply ? ' disabled' : ''}`,
        contentHTML:`<span class="guild-arow-k">${choice.talk ? '짝에게' : h(stepName)}</span><span class="guild-arow-x">${h(choice.label)}</span><span class="guild-arow-meta">${extraTags.map((tag, index) =>
          `<span class="guild-tag${index === 0 && /−/.test(tag) ? ' is-go' : ''}">${h(tag)}</span>`).join('')}<span class="guild-tag is-time">${h(minuteTag)}</span></span>`});
    }).join('')}
    </div>
  </details>`;
}

// ---------------------------------------------------------------- 창구 창

export function guildWindowView(state, options = {}) {
  return withDerivedCache(() => {
    const view = guildCounterView(state);
    return renderGuildHallShell(state, options, {
      view,
      PIN,
      CREST,
      act,
      renderBoardPane,
      ledgerTab,
      gazetteRead,
      gazetteWrite,
    });
  });
}

// 창 제목 (시안 GW-B): 지점에 있으면 지점 이름과 도장 칸, 원격이면 연결 지부와 도장 트랙을 표시한다.
export function guildWindowTitle(state) {
  return withDerivedCache(() => {
    const view = guildCounterView(state);
    const ctx = effectiveGuildContext(state);
    const done = view.stamps.filter(stamp => stamp.done).length;
    const track = `<span class="guild-track" role="img" aria-label="등반패 도장 ${done} / ${view.stamps.length}">${view.stamps.map(stamp =>
      `<i class="${stamp.done ? 'is-done' : ''}" title="${h(stamp.name)}${stamp.done ? ' · 도장' : ''}"></i>`).join('')}</span>`;
    const branch = view.branch || ctx.branch;
    const kicker = view.open
      ? '등반자 길드 회관 · ' + branch.note.split(/[.。]\s*/u)[0]
      : ctx.readOnly ? '등반자 길드 회관 · 열람 · 모의전'
      : ctx.pigeon ? '등반자 길드 회관 · 전서구 원격 연락망'
      : '등반자 길드 회관 · 원격 열람';
    return {
      kicker,
      title:view.open ? branch.name : `${branch.name} (회관)`,
      extra:`<span class="guild-title-extra"><span class="guild-title-stamps">${track}<small>등반패 도장 <b>${h(done)}</b> / ${h(view.stamps.length)}</small></span>${
        view.stamped ? `<span class="guild-seal" role="img" aria-label="이 지점 도장을 받았다" title="이 지점 도장을 받았다">${headerSealSVG()}</span>` : ''}</span>`,
    };
  });
}

function boardItems(state, view, ctx = effectiveGuildContext(state)) {
  const items = [];
  const rescue = view.rescue;
  const questViews = new Map(fieldQuestView(state).filter(q => q.board).map(q => [q.id, q]));
  for (const offer of view.purchase.offers) items.push({id:offer.pick, group:'purchase', offer});
  if (rescue.active) items.push({id:rescue.active.id, group:'pin', rescue:rescue.active});
  else if (rescue.pin) items.push({id:rescue.pin.id, group:'pin', rescue:rescue.pin});
  for (const posting of expeditionPostings(state, view.branch || ctx.branch)) items.push({id:posting.id, group:'expedition', expedition:posting});
  for (const quest of visibleBoardQuests(state).filter(q => q.place === state.place)) {
    items.push({id:quest.id, group:'daily', quest, qView:questViews.get(quest.id) || null, status:state.field?.quests?.[quest.id] || 'open'});
  }
  return items;
}

export function resolveSelectedBoardItem(state, rawOptions = {}) {
  const ui = normalizeGuildUiOptions(rawOptions);
  if (ui.topTab !== 'board') return null;
  return withDerivedCache(() => {
    const view = guildCounterView(state);
    const ctx = effectiveGuildContext(state);
    const all = boardItems(state, view, ctx);
    const filtered = filterBoardItems(all, ui.boardSub);
    return filtered.find(item => item.id === ui.pick) || filtered.find(item => item.group === 'pin') || filtered[0] || null;
  });
}

function filterBoardItems(items, boardSub = 'all') {
  if (boardSub === 'purchase') return items.filter(i => i.group === 'purchase');
  if (boardSub === 'daily') return items.filter(i => i.group === 'daily');
  if (boardSub === 'expedition') return items.filter(i => i.group === 'pin' || i.group === 'expedition');
  return items;
}

function renderBoardPane(state, view, ui, ctx) {
  const allItems = boardItems(state, view, ctx);
  const items = filterBoardItems(allItems, ui.boardSub);
  // 고른 것이 없으면 붉은 핀을 먼저 펼치고, 핀이 없으면 맨 위 묶음(전리품 수매)의 첫 칸을 펼친다.
  const selected = items.find(item => item.id === ui.pick) || items.find(item => item.group === 'pin') || items[0] || null;
  const purchase = view.purchase;
  const rescue = view.rescue;
  const showPurchase = ui.boardSub === 'all' || ui.boardSub === 'purchase';
  const showExpedition = ui.boardSub === 'all' || ui.boardSub === 'expedition';
  const showDaily = ui.boardSub === 'all' || ui.boardSub === 'daily';

  const pinCards = allItems.filter(item => item.group === 'pin').map(item => rescueCard(item, selected));
  const pinEmpty = !rescue.enrolled
    ? `<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="board">구조 명부에 이름이 없어 붉은 핀이 오지 않는다. ${rescue.canEnroll ? '회보실 > 장부 갈피에서 이름을 올릴 수 있다.' : '10층 이상 공략하면 이름을 올릴 수 있다.'}</p>`
    : `<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="board">지금 꽂힌 붉은 핀이 없다.${rescue.nextDay ? ' 다음 핀은 등반 ' + h(rescue.nextDay) + '일차 무렵.' : ''}</p>`;
  const daily = allItems.filter(item => item.group === 'daily');
  const expeditions = allItems.filter(item => item.group === 'expedition');

  const detailHTML = `<aside class="guild-detail guild-parch" data-surface="parchment" aria-label="${selected?.offer ? '고른 수매 품목' : '고른 의뢰'}">${selected ? (selected.offer ? purchaseDetail(state, selected.offer, view, ui.quantity, ctx) : selected.rescue ? rescueDetail(state, selected.rescue, view, ctx) : selected.expedition ? expeditionDetail(state, selected.expedition, view, ctx) : questDetail(state, selected, view)) : '<div class="guild-parch-in"><p class="ds-empty ds-empty--compact guild-empty" data-empty-art="board">고를 의뢰가 없다.</p></div>'}</aside>`;

  const html = `<div class="guild-board">
    <div class="guild-list">
      ${showPurchase ? `<div class="guild-gh"><b>전리품 수매</b><span>길드 수매</span><em>${purchase.offers.length ? '세 품목 · ' + h(purchase.changes) + ' 바뀜' : '첫 층 공략 뒤'}</em></div>
      ${allItems.filter(item => item.group === 'purchase').map(item => purchaseCard(item, selected)).join('') || '<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="crate">아직 길드가 사들일 전리품이 없다. 탑의 층을 하나라도 공략하면 수매 품목이 붙는다.</p>'}` : ''}
      ${showExpedition ? `<div class="guild-gh"><b>붉은 핀</b><span>구조 의뢰</span><em>${rescue.enrolled ? '구조 명부 등록' : '명부 미등록'}</em></div>
      ${pinCards.join('') || pinEmpty}
      <div class="guild-gh"><b>원정 공고</b><span>합동 원정</span><em>${expeditions.length}건</em></div>
      ${expeditions.map(item => expeditionCard(item, selected)).join('') || '<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="board">지금 붙은 원정 공고가 없다.</p>'}` : ''}
      ${showDaily ? `<div class="guild-gh"><b>일일 의뢰</b><span>${h(placeById[state.place]?.name || '')} 게시판</span><em>${daily.length}건</em></div>
      ${daily.map(item => questCard(item, selected)).join('') || '<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="board">오늘 이 게시판에 붙은 일일 의뢰가 없다.</p>'}` : ''}
    </div>
  </div>`;
  const counts = {
    all:allItems.length,
    expedition:pinCards.length + expeditions.length,
    daily:daily.length,
    purchase:allItems.filter(item => item.group === 'purchase').length,
  };
  return {detailHTML, html, briefingKey:selected ? `${selected.group}:${selected.id}` : '', counts};
}

// 전리품 수매 (시안 「전리품 활용처 화면 시안」 수매 판). 카드에는 길드 값과 상점 값을 나란히, 양피지에는 납품할 수를 고르는 칸을 둔다.
function purchaseCard(item, selected) {
  const o = item.offer;
  return `<button type="button" class="guild-card is-purchase${selected?.id === item.id ? ' is-selected' : ''}${o.max ? '' : ' is-idle'}" data-act="guild-pick" data-id="${h(item.id)}" aria-pressed="${selected?.id === item.id}">
    <span class="guild-card-top"><span class="ds-badge ds-badge--status guild-kind is-named" data-tone="accent">수매</span><span class="ds-badge ds-badge--status guild-kind">${h(o.zoneLabel)}</span><span class="guild-buy-price">${renderMoney(o.price)} <small>· 상점 ${renderMoney(o.shopPrice)}</small></span></span>
    <span class="guild-card-t">${h(o.name)}</span>
    <span class="guild-card-d">${h(o.note)}</span>
    <span class="guild-card-foot guild-buy-foot"><span>가진 것 <b>${h(o.owned)}</b></span><em>납품 <b>${h(o.sold)}</b> / ${h(o.sold + o.left)}</em></span>
  </button>`;
}

function purchaseDetail(state, o, view, quantity, ctx = effectiveGuildContext(state)) {
  const purchase = view.purchase;
  const count = o.max ? Math.min(o.max, Math.max(1, Number.isSafeInteger(quantity) ? quantity : o.max)) : 0;
  const why = !ctx.atBranch ? '전리품 실물 납품은 길드 지점 창구에서만 할 수 있다.'
    : o.left <= 0 ? '이번 이레 수매 한도를 채웠다. ' + purchase.changes + ' 품목이 바뀐다.'
    : o.owned <= 0 ? '가방에 이 전리품이 없다. ' + o.zoneRange + '에서 구해 오면 받는다.'
    : o.spare <= 0 ? '장착한 한 점뿐이라 납품할 수 없다.' : '';
  const canDeliver = ctx.atBranch && count > 0 && !state.pendingReply;
  const qtyAction = dsQtyAction({
    size:'sm',
    className:'guild-buy-qty-action',
    stepper:{
      value:count,
      min:o.max ? 1 : 0,
      max:Math.max(0, o.max),
      disabled:!ctx.atBranch || !o.max || Boolean(state.pendingReply),
      label:'납품할 수',
      decLabel:'하나 줄이기',
      incLabel:'하나 늘리기',
      inputLabel:'납품 수량 입력',
      className:'guild-buy-stepper',
    },
    button:act('guild-purchase', o.id, view.revision, '납품하기', {
      className:'guild-btn is-primary',
      size:'sm',
      disabled:!canDeliver,
      choice:String(count || 1),
    }),
  });
  return `<div class="guild-parch-in">
    <div class="guild-detail-head"><span class="guild-ph">전리품 수매</span><h3 class="guild-ptitle">「${h(o.name)}」</h3></div>
    <p class="guild-pnote">이번 이레 동안 길드가 상점 값의 세 배로 사들인다. 품목마다 다섯 개까지 받는다.</p>
    <dl class="guild-kv guild-buy-kv"><dt>구역</dt><dd>${h(o.zoneLabel)} · ${h(o.zoneRange)}</dd><dt>길드 값</dt><dd>${renderMoney(o.price)}</dd><dt>상점 값</dt><dd>${renderMoney(o.shopPrice)}</dd><dt>가진 것</dt><dd><b>${h(o.owned)}</b>개</dd><dt>이번 수매</dt><dd><b>${h(o.sold)}</b> / ${h(purchase.limit)}</dd><dt>바뀌는 날</dt><dd>${h(purchase.changes)}</dd></dl>
    ${why ? `<p class="guild-pnote guild-buy-why">${h(why)}</p>` : ''}
    <div class="guild-buy-row" data-guild-buy-host data-unit-price="${h(o.price)}"><span class="guild-buy-total">납품 합계 <span class="guild-buy-sum" data-guild-buy-sum>${renderMoney(o.price * count)}</span></span>${qtyAction}</div>
  </div>`;
}

function rescueCard(item, selected) {
  const r = item.rescue;
  return `<button type="button" class="guild-card${selected?.id === item.id ? ' is-selected' : ''}" data-act="guild-pick" data-id="${h(item.id)}" aria-pressed="${selected?.id === item.id}">
    <span class="guild-card-top"><span class="ds-badge ds-badge--status guild-kind is-pin" data-tone="danger">${PIN}${r.accepted ? '맡은 구조' : '붉은 핀'}</span><span class="ds-badge ds-badge--status guild-kind">${h(r.floorName)}</span>${r.named ? '<span class="ds-badge ds-badge--status guild-kind is-named" data-tone="accent">이름 있는 의뢰</span>' : ''}</span>
    <span class="guild-card-t">${h(r.person.name)} — ${h(r.kindName)}</span>
    <span class="guild-card-d">${h(r.intro)}</span>
    <span class="guild-card-foot">${r.solo ? '혼자 간다' : `${face(r.partner, 'guild-mini')}구조 짝 ${h(r.partner)}`}<em>${r.accepted ? h(r.steps.filter(step => step.done).length) + '/4' : h(r.branchName)}</em></span>
  </button>`;
}

function expeditionCard(item, selected) {
  const e = item.expedition;
  const crew = [e.leader, e.companion].filter(Boolean);
  const badge = e.accepted ? '합류한 원정' : e.kind === 'overseas' ? '해외 원정' : e.kind === 'story' ? '이야기 공고' : '정기 공고';
  const quoted = e.kind === 'story' || e.kind === 'overseas';
  return `<button type="button" class="guild-card is-expedition${selected?.id === item.id ? ' is-selected' : ''}" data-act="guild-pick" data-id="${h(item.id)}" aria-pressed="${selected?.id === item.id}">
    <span class="guild-card-top"><span class="ds-badge ds-badge--status guild-kind${e.accepted || e.kind === 'overseas' ? ' is-named' : ''}"${e.accepted || e.kind === 'overseas' ? ' data-tone="accent"' : ''}>${badge}</span><span class="ds-badge ds-badge--status guild-kind">${h(e.floorName)}</span></span>
    <span class="guild-card-t">${quoted ? '「' + h(e.title) + '」' : h(e.title)}</span>
    <span class="guild-card-d">${h(e.purpose)}</span>
    <span class="guild-card-foot">${crew.map(name => face(name, 'guild-mini')).join('')}${h(crew.join(' · '))}<em>${e.accepted ? h(e.acts.filter(act => act.done).length) + '/' + h(e.acts.length) : h(e.branchName)}</em></span>
  </button>`;
}

function expeditionDetail(state, e, view, ctx = effectiveGuildContext(state)) {
  const revision = view.revision;
  const active = activeExpeditionView(state);
  const quoted = e.kind === 'story' || e.kind === 'overseas';
  const rows = [
    ['대장', e.leader], ...(e.companion ? [['동행', e.companion]] : []), ...(e.extras.length ? [['함께', e.extras.join(' · ')]] : []),
    ['목적지', e.floorName], ['출발 점검', e.branchName],
    ['보상', '원정 +' + e.reward.xp + ' XP · ' + formatCompactMoney(e.reward.coins) + (e.reward.keepsake ? ' · ' + e.reward.keepsake : ' · 재료 1') + ' · ' + e.reward.affinity],
  ];
  const button = e.accepted
    ? act('guild-expedition-drop', e.id, revision, '원정에서 빠지기', {size:'sm', disabled:ctx.readOnly, extra:` data-confirm="${h(quoted
      ? '「' + e.title + '」 원정에서 빠질까요? 공고는 게시판에 다시 붙고, 합류하면 출발 점검부터 다시 합니다.'
      : '이 정기 공고에서 빠질까요? 이번 회차 공고는 다시 붙지 않습니다.')}"`})
    : act('guild-expedition-join', e.id, revision, '합류하기', {className:'guild-btn is-primary', size:'sm', disabled:!ctx.atBranch || Boolean(active) || Boolean(state.pendingReply)});
  return `<div class="guild-parch-in">
    <div class="guild-detail-top">
      <div class="guild-detail-head">
        <span class="guild-ph">${e.kind === 'overseas' ? '해외 원정 공고' : e.kind === 'story' ? '이야기 공고' : '정기 공고'}</span>
        <h3 class="guild-ptitle">${quoted ? '「' + h(e.title) + '」' : h(e.title)}</h3>
      </div>
      <div class="guild-crew">${[e.leader, e.companion].filter(Boolean).map((name, index) => `<span>${face(name, 'guild-face')}<span><b>${h(name)}</b><small>${index ? '동행' : '대장'}</small></span></span>`).join('')}</div>
    </div>
    <p class="guild-pnote">${h(e.purpose)}</p>
    ${e.accepted ? diamonds(e.acts) : ''}
    <dl class="guild-kv">${rows.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v)}</dd>`).join('')}</dl>
    ${e.accepted && e.nextAct ? `<p class="guild-pnote">다음 · ${h(e.acts[e.nextAct - 1].name)} — ${h(e.where)}${e.here ? ' (지금 여기서 할 수 있다)' : ''}</p>` : ''}
    ${e.accepted && e.here ? expeditionActions(state, e, {open:true}) : ''}
    ${!e.accepted && active ? '<p class="guild-pnote">합류한 원정을 먼저 마쳐야 새 공고에 합류할 수 있다.</p>' : ''}
    <div class="ds-btn-group guild-parch-foot" data-layout="equal" style="--ds-btn-cols:1">${button}</div>
  </div>`;
}

function questCard(item, selected) {
  const q = item.quest;
  const status = {active:'진행 중', claimed:'완료', open:''}[item.status] ?? '';
  return `<button type="button" class="guild-card is-daily${selected?.id === item.id ? ' is-selected' : ''}" data-act="guild-pick" data-id="${h(item.id)}" aria-pressed="${selected?.id === item.id}">
    <span class="guild-card-top"><span class="ds-badge ds-badge--status guild-kind">${h(q.reasonTag || '의뢰')}</span>${status ? `<span class="ds-badge ds-badge--status guild-kind is-status" data-tone="success">${h(status)}</span>` : ''}</span>
    <span class="guild-card-t">${h(q.name)}</span>
    <span class="guild-card-foot">${h(q.issuer || '')}<em>${renderMoney(q.coins || 0)}</em></span>
  </button>`;
}

function rescueDetail(state, r, view, ctx = effectiveGuildContext(state)) {
  const revision = view.revision;
  const originName = placeById[r.person.origin]?.name || '';
  const rawJob = String(r.person.job || '').trim();
  const roleLabel = originName && !rawJob.startsWith(originName) ? `${originName} ${rawJob}`.trim() : (rawJob || originName);
  const rows = [
    ['조난자', r.person.name + (r.victim || !roleLabel ? '' : ' · ' + roleLabel)],
    ...(r.client ? [['의뢰인', r.client]] : []),
    ['층', r.floorName],
    ['조난', r.kindName + ' — ' + r.cause],
    ['구조 짝', r.solo ? '부를 수 있는 사람이 없어 혼자 간다(시간 두 배)' : r.partner + ' · ' + r.method],
    ['장부', r.branchName],
    ['받는 곳', r.handoffName],
    ['경로', r.route.label + ' ' + (r.route.minutes > 0 ? '+' : '−') + Math.abs(r.route.minutes) + '분' + (r.route.helped ? ' · 동료 도움 −15분' : '')],
    ['보상', '원정 +' + r.reward.xp + ' XP · ' + formatCompactMoney(r.reward.coins) + (r.reward.keepsake ? ' · ' + r.reward.keepsake : '') + (r.solo ? '' : ' · ' + r.partner + ' 신뢰')],
  ];
  const button = r.accepted
    ? act('guild-rescue-drop', r.id, revision, '구조 의뢰 내려놓기', {className:'guild-btn', size:'sm', disabled:ctx.readOnly, extra:' data-confirm="구조 의뢰를 내려놓을까요? 이 의뢰는 다시 붙지 않습니다."'})
    : act('guild-rescue-accept', r.id, revision, '붉은 핀 뽑기', {className:'guild-btn is-primary', size:'sm', disabled:!ctx.atBranch || Boolean(view.rescue.active) || Boolean(state.pendingReply)});
  return `<div class="guild-parch-in">
    <div class="guild-detail-head">
      <span class="guild-ph">${r.accepted ? '맡은 구조' : '귀환 장부에서 나온 이름'}</span>
      <h3 class="guild-ptitle">${h(r.person.name)}</h3>
    </div>
    ${r.accepted ? diamonds(r.steps) : `<p class="guild-pnote">${h(r.intro)}${r.endDay ? ' 이 핀은 등반 ' + h(r.endDay) + '일차 아침까지 붙어 있다. 받지 않으면 다른 등반대가 데려온다.' : ''}</p>`}
    <dl class="guild-kv">${rows.map(([k, v]) => `<dt>${h(k)}</dt><dd>${h(v)}</dd>`).join('')}</dl>
    ${r.accepted && r.nextStep ? `<p class="guild-pnote">다음 · ${h(RESCUE_STEP_NAMES[r.nextStep - 1])} — ${h(r.where)}${r.here ? ' (지금 여기서 할 수 있다)' : ''}</p>` : ''}
    ${r.accepted && r.here ? rescueActions(state, r) : ''}
    <div class="ds-btn-group guild-parch-foot" data-layout="equal" style="--ds-btn-cols:1">${button}</div>
  </div>`;
}

function questDetail(state, item, view) {
  const q = item.quest;
  const qv = item.qView;
  const revision = view.revision;
  const actionLabel = qv?.actionLabel || (qv?.action === 'accept' ? '의뢰 맡기' : qv?.action === 'claim' ? '보수 정산하기' : '');
  const primaryBtn = qv?.action
    ? act(qv.action, q.id, revision, actionLabel, {
      className:'guild-btn is-primary',
      size:'sm',
      disabled:Boolean(qv.blocked) || Boolean(state.pendingReply),
      extra:qv.blocked ? ` title="${h(qv.blocked)}"` : '',
    })
    : '';
  const cancelBtn = qv?.canCancel
    ? act('cancel', q.id, revision, '의뢰 중단', {size:'sm', disabled:Boolean(qv.cancelBlocked) || Boolean(state.pendingReply)})
    : '';
  return `<div class="guild-parch-in">
    <div class="guild-detail-head">
      <span class="guild-ph">${h(q.reasonTag || '게시판 의뢰')}</span>
      <h3 class="guild-ptitle">${h(q.name)}</h3>
    </div>
    <p class="guild-pnote">${h(q.description || '')}</p>
    <dl class="guild-kv"><dt>의뢰인</dt><dd>${h(q.issuer || '')}</dd><dt>할 일</dt><dd>${h(q.objective || '')}</dd><dt>보수</dt><dd>${qv?.rewardLabel ? h(qv.rewardLabel) : renderMoney(q.coins || 0)}</dd>${qv?.progress ? `<dt>진행</dt><dd>${h(qv.progress)}</dd>` : ''}</dl>
    ${qv?.blocked ? `<p class="guild-pnote guild-buy-why">${h(qv.blocked)}</p>` : ''}
    <div class="ds-btn-group guild-parch-foot" data-layout="equal" style="--ds-btn-cols:${primaryBtn && cancelBtn ? 2 : 1}">
      ${cancelBtn}${primaryBtn}
      ${!primaryBtn && !cancelBtn ? renderButton({action:'open-panel', className:'ds-btn ds-btn--secondary ds-btn--sm guild-btn',
        attrs:`data-id="field" data-field-tab="quests" data-quest-id="${h(q.id)}"`, contentHTML:'<span class="ds-btn__label">의뢰 수첩에서 보기</span>'}) : ''}
    </div>
  </div>`;
}

function ledgerTab(state, view, ctx = effectiveGuildContext(state)) {
  const revision = view.revision;
  const route = view.route;
  const rescue = view.rescue;
  const canRemoteDesk = ctx.atBranch || ctx.pigeon;
  const routeBlock = route
    ? `<div class="guild-route-now"><span>적어 둔 행선지</span><b>${h(route.toName)}</b><small>귀환 예정 ${h(route.dueLabel)} · ${h(route.branchName)}에서 적음${route.late ? ' · 예정을 넘겼다' : ''}</small></div>
      <div class="ds-btn-group guild-row" data-layout="equal">${act('guild-route-close', 'clear', revision, '행선지 지우기', {disabled:!canRemoteDesk || Boolean(state.pendingReply)})}${act('guild-route-close', 'stamp', revision, '귀환 도장 받기', {className:'guild-btn is-primary', disabled:!canRemoteDesk || !route.reached || Boolean(state.pendingReply)})}</div>
      ${route.reached ? '' : '<p class="guild-help">행선지에 다녀오면 귀환 도장을 받을 수 있다.</p>'}`
    : `<div class="guild-form" data-guild-form-host>
        <label><span>행선지</span><select class="ds-select" data-guild-field="to"${!canRemoteDesk ? ' disabled' : ''}>${view.destinations.map(entry => `<option value="${h(entry.id)}">${h(entry.name)}</option>`).join('')}</select></label>
        <label><span>귀환 예정</span><select class="ds-select" data-guild-field="due"${!canRemoteDesk ? ' disabled' : ''}>${view.dueOptions.map(entry => `<option value="${h(entry.id)}">${h(entry.label)}</option>`).join('')}</select></label>
        ${renderButton({action:'field-action', className:'ds-btn ds-btn--primary ds-btn--md guild-btn is-primary', attrs:`data-command="guild-route" data-id="" data-guild-form="true" data-revision="${h(revision)}"${!canRemoteDesk || state.pendingReply ? ' disabled' : ''}`, contentHTML:'<span>적고 떠나기</span>'})}
      </div>
      <p class="guild-help">적고 떠난 길에서 위기 철수하면 구조비가 절반이다. 길드가 어디로 찾으러 갈지 알기 때문이다. "안 적으면 아무도 찾으러 안 가요."</p>`;
  const enroll = rescue.enrolled
    ? `<div class="guild-switch is-on"><span><b>구조 명부</b><small>이름이 올라 있다 · 사흘에 한 번 붉은 핀</small></span>${act('guild-enroll', 'off', revision, '명부에서 내리기', {disabled:!ctx.atBranch})}</div>`
    : `<div class="guild-switch"><span><b>구조 명부</b><small>${rescue.canEnroll ? '이름을 올리면 공략한 층에서 사흘마다 조난 한 건이 온다' : '10층 이상 공략한 등반자만 올릴 수 있다 (지금 최고 ' + h(rescue.highest) + '층)'}</small></span>${
      act('guild-enroll', 'on', revision, '이름 올리기', {className:'guild-btn is-primary', disabled:!ctx.atBranch || !rescue.canEnroll})}</div>`;
  // 공략 수당: 새로 공략한 층의 수당을 이 창구(또는 전서구 연락망)에서 한꺼번에 받는다.
  const due = view.stipend;
  const stipend = due.floors.length
    ? `<div class="guild-switch is-on"><span><b>받을 수당 · ${renderMoney(due.coins)}</b><small>${due.floors.length === 1 ? h(due.from) + '층' : h(due.from) + '~' + h(due.to) + '층 사이 ' + h(due.floors.length) + '개 층'}의 공략 기록 · 층이 높을수록, 구역 보스 층일수록 많다</small></span>${
      act('guild-stipend', 'claim', revision, '수당 받기', {className:'guild-btn is-primary', disabled:!canRemoteDesk || Boolean(state.pendingReply)})}</div>`
    : `<div class="guild-switch"><span><b>받을 수당 없음</b><small>층을 새로 공략하면 장부에 쌓인다 · 한 층에 한 번${due.paid ? ' · 지금까지 ' + h(due.paid) + '개 층분 수령' : ''}</small></span>${
      act('guild-stipend', 'claim', revision, '수당 받기', {disabled:true})}</div>`;
  const stamps = `<div class="guild-stamps"><svg class="guild-svg-defs" data-ds-svg="defs" width="0" height="0" aria-hidden="true">${inkFilterDefs('guild-pass-ink')}</svg>${view.stamps.map(stamp =>
    `<span class="guild-stamp${stamp.done ? ' is-done' : ''}" data-branch="${h(stamp.id)}" role="img" aria-label="${h(stamp.name)}${stamp.done ? ' · 도장 획득' : ' · 미획득'}" title="${h(stamp.grade + ' · ' + stamp.name)}${stamp.done ? ' (획득)' : ' (미획득)'}">${branchStampSVG(stamp, 'guild-pass-ink')}</span>`).join('')}</div>`;
  const returns = view.returns.slice(0, 6).map(entry => `<li><span>${h(entry.toName)}</span><em>${entry.action === 'late' ? '늦은 귀환' : '귀환 도장'}</em></li>`).join('');
  const peerClimbers = sharedGuildBoardEntries(state);
  const peerSection = peerClimbers.length
    ? `<h4 class="guild-sub">길드 명부에 오른 등반자</h4><ul class="guild-lines">${peerClimbers.map(peer => `<li><span><b>${h(peer.name)}</b> <small>(${h(peer.title)})</small></span><small>${h(peer.summary)}</small></li>`).join('')}</ul>`
    : '';
  return `<div class="guild-ledger">
    <div class="guild-ledger-left">
      <section><h3 class="guild-sec">공략 수당</h3>${stipend}</section>
      <section><h3 class="guild-sec">행선지 적기</h3>${routeBlock}</section>
      <section><h3 class="guild-sec">구조 명부</h3>${enroll}</section>
      <section><h3 class="guild-sec">등반패 도장 <em>${view.stamps.filter(s => s.done).length}/${view.stamps.length}</em></h3>${stamps}</section>
    </div>
    <section class="guild-ledger-right" aria-label="귀환 장부">
      <div class="guild-parch-in">
        <div class="guild-ledger-summary-head">
          <span class="guild-ph">최근 귀환 도장 기록</span>
          ${renderButton({
            action:'guild-press-sub',
            className:'ds-btn ds-btn--secondary ds-btn--xs guild-btn',
            attrs:'data-id="chronicle"',
            contentHTML:`<span class="ds-btn__label">구조 · 귀환록 (${h(view.saved.length)})</span>${dsIcon('chevron-right', {size:'xs'})}`,
          })}
        </div>
        ${view.returns.length
          ? `<ul class="guild-lines">${returns}</ul>`
          : '<p class="guild-pnote">아직 찍힌 귀환 도장이 없다. 위에서 행선지를 적고 다녀오면 이곳에 귀환 기록이 남으며, 구조로 돌아온 사람과 구조 짝은 「귀환록 · 승급」 갈피에 수록된다.</p>'}
        ${peerSection}
      </div>
    </section>
  </div>`;
}

const TIER_LABEL = {refuse:'취재 거절', anon:'익명 한 줄', name:'이름과 한 마디', more:'한 마디 더'};

function gazetteBetRow(line) {
  const match = /^(.*?)\s*—\s*(?:(.*?)\s*·\s*)?(?:다음 층\s*)?배당\s*([\d.]+)$/u.exec(String(line || '').trim());
  if (!match) return `<p>${h(line)}</p>`;
  const [, who, detail, odds] = match;
  return `<div class="guild-gaz-odds-row"><span class="guild-gaz-odds-who">${h(who)}${detail ? `<small>${h(detail)}</small>` : ''}</span><span class="guild-gaz-odds-dots" aria-hidden="true"></span><b class="guild-gaz-odds-val">×${h(odds)}</b></div>`;
}

function gazetteNextItem(line) {
  const match = /^(「[^」]+」)\s*·\s*(.+)$/u.exec(String(line || '').trim());
  if (!match) return `<p>${h(line)}</p>`;
  return `<div class="guild-gaz-exp-card"><b>${h(match[1])}</b><span>${h(match[2])}</span></div>`;
}

function gazetteColumnHTML(col) {
  const id = col.id || '';
  if (id === 'bets') {
    return `<section class="guild-paper-col guild-gaz-bet" data-col="bets"><header class="guild-gaz-bet-head"><h4>${h(col.name)}</h4><span>${h(col.by)}</span></header><div class="guild-gaz-bet-body">${col.lines.map(gazetteBetRow).join('')}</div></section>`;
  }
  if (id === 'lost') {
    return `<section class="guild-paper-col guild-gaz-lost" data-col="lost"><span class="guild-gaz-pin" aria-hidden="true"></span><header class="guild-gaz-lost-head"><h4>${h(col.name)}</h4><span>${h(col.by)}</span></header>${col.lines.map(line => `<p>${h(line)}</p>`).join('')}</section>`;
  }
  if (id === 'omen') {
    return `<section class="guild-paper-col guild-gaz-omen" data-col="omen"><header class="guild-gaz-omen-head"><h4>✦ ${h(col.name)}</h4><span>${h(col.by)}</span></header>${col.lines.map(line => `<p>${h(line)}</p>`).join('')}</section>`;
  }
  if (id === 'returned') {
    return `<section class="guild-paper-col guild-gaz-returned" data-col="returned"><header class="guild-gaz-returned-head"><h4>「${h(col.name)}」</h4>${LANTERN_ICON}</header>${col.lines.map(line => `<p>${h(line)}</p>`).join('')}<footer class="guild-gaz-returned-foot"><span>귀환 장부 대조</span><span>${h(col.by)}</span></footer></section>`;
  }
  if (id === 'next') {
    return `<section class="guild-paper-col guild-gaz-next" data-col="next"><header class="guild-gaz-bar"><h4>${h(col.name)}</h4><span>${h(col.by)}</span></header><div class="guild-gaz-exp-list">${col.lines.map(gazetteNextItem).join('')}</div></section>`;
  }
  if (id === 'council') {
    return `<section class="guild-paper-col guild-gaz-council" data-col="council"><header class="guild-gaz-council-head"><h4>${h(col.name)}</h4><span>${h(col.by)}</span></header>${col.lines.map(line => `<p>${h(line)}</p>`).join('')}</section>`;
  }
  return `<section class="guild-paper-col guild-gaz-plain" data-col="${h(id)}"><header class="guild-gaz-bar"><h4>${h(col.name)}</h4><span>${h(col.by)}</span></header>${col.lines.map(line => `<p>${h(line)}</p>`).join('')}</section>`;
}

function gazetteRead(state, pick) {
  const issues = publishedIssues(state);
  const desk = gazetteDeskView(state);
  // 첫 호가 나오기 전에는 읽을 것이 없으니 기고하기를 바로 보인다.
  if (!issues.length) return gazetteWrite(state, {waiting:desk});
  const chosen = Number(String(pick || '').replace(/^issue:/u, '')) || issues[0];
  const issue = gazetteIssue(state, issues.includes(chosen) ? chosen : issues[0]);
  const byId = new Map(issue.columns.map(col => [col.id, col]));
  const stacks = [['roads', 'omen'], ['bets', 'lost'], ['mail', 'returned'], ['next', 'council']];
  const used = new Set(stacks.flat());
  const extras = issue.columns.filter(col => !used.has(col.id));
  const gridHTML = stacks.map(pair => {
    const items = pair.map(id => byId.get(id)).filter(Boolean);
    return items.length ? `<div class="guild-gaz-stack">${items.map(gazetteColumnHTML).join('')}</div>` : '';
  }).join('') + (extras.length ? `<div class="guild-gaz-stack">${extras.map(gazetteColumnHTML).join('')}</div>` : '');

  const toolbar = `<div class="guild-gazette-toolbar">
    <div class="ds-chip-group" role="group" aria-label="발행된 호">${issues.map(n =>
      `<button type="button" class="ds-chip ds-chip--sm" data-act="guild-pick" data-id="issue:${n}" aria-pressed="${n === issue.issue}"><span><b>제${h(n)}호</b> · ${h(n * 10 + 1)}일차</span></button>`
    ).join('')}</div>
    ${renderButton({
      action:'guild-tab',
      className:'ds-btn ds-btn--secondary ds-btn--sm guild-gazette-mode',
      attrs:'data-id="gazette-write"',
      contentHTML:`${dsIcon('edit', {size:'xs'})}<span class="ds-btn__label">원고 기고 (${h(desk.submitted)}/3)</span>`,
    })}
  </div>`;

  return `<div class="guild-gazette">${toolbar}
    <div class="guild-gazette-read">
      <article class="guild-paper guild-parch" data-surface="parchment" aria-label="회보 제${h(issue.issue)}호">
        <svg class="guild-svg-defs" data-ds-svg="defs" width="0" height="0" aria-hidden="true">${inkFilterDefs('guild-gaz-ink')}</svg>
        <div class="guild-paper-in">
          <header class="guild-paper-head guild-gaz-mast">
            <div class="guild-gaz-mast-left">
              <div class="guild-gaz-issue-blk" aria-hidden="true">
                <small>정기</small><b>${h(issue.issue)}호</b><span>${h(issue.publishDay)}일차</span>
              </div>
              <div class="guild-gaz-mast-copy">
                <span class="guild-gaz-kicker"><b>등반자 길드 회보</b> · 제${h(issue.issue)}호 · ${h(issue.range[0])}~${h(issue.range[1])}일차 정기 특보</span>
                <h3>「${h(issue.name)}」</h3>
              </div>
            </div>
            <div class="guild-gaz-chop" aria-hidden="true">${gazetteChopSVG('본부 공식 발행', 'guild-gaz-ink')}</div>
          </header>

          <section class="guild-gaz-hero" aria-label="회보 표지 판화">
            <div class="guild-gaz-ear">
              <div><small>0층 · 본부 발행</small><b>문턱도시 본부</b><span>마른 우물 광장 돌집</span></div>
              <p>매 10일 아침 발행<br>각 지부 창구 비치</p>
            </div>
            <div class="guild-gaz-plate">
              <div class="guild-gaz-plate-in">
                <div class="guild-gaz-engraving" role="img" aria-label="등반자 길드 회보 탑 전경 동판화"></div>
                <span class="guild-gaz-caption">문턱도시 본부 · 등반자 길드 정기 회보</span>
              </div>
            </div>
            <div class="guild-gaz-ear">
              <div><small>정기 회보 · 제${h(issue.issue)}호</small><b>등반 ${h(issue.publishDay)}일차</b><span>${h(issue.range[0])}~${h(issue.range[1])}일차 소식</span></div>
              <p>기고 원고 수시 접수<br>길드원 무료 열람</p>
            </div>
          </section>

          ${issue.cover ? `<div class="guild-gaz-cover"><span>✦ 이번 호 표지 기고</span><b>${h(issue.cover)}</b></div>` : ''}
          ${issue.articles.length ? `<section class="guild-paper-articles">${issue.articles.map(article => `<div class="guild-paper-article"><small>${h(article.topic)} · ${h(article.angle)}</small><h4>${h(article.title)}</h4><p>${h(article.body)}</p></div>`).join('')}</section>` : ''}
          <section class="guild-paper-cols guild-gaz-grid">${gridHTML}</section>

          <footer class="guild-gaz-foot">
            <span class="guild-gaz-foot-org">등반자 길드 정기 회보 · 문턱도시 본부 인쇄국</span>
            <span class="guild-gaz-foot-seal"><span>본부 서기 검열 완료</span>${gazetteClerkSealSVG('guild-gaz-ink')}</span>
          </footer>
        </div>
      </article>
    </div>
  </div>`;
}

function gazetteWrite(state, {waiting = null} = {}) {
  const desk = gazetteDeskView(state);
  const toolbar = `<div class="guild-gazette-toolbar">
    <span class="guild-gazette-status">제${h(desk.issue)}호 원고 접수 · 등반 ${h(desk.publishDay)}일차 아침 발행 (${h(desk.submitted)}/3편)</span>
    ${!waiting ? renderButton({
      action:'guild-tab',
      className:'ds-btn ds-btn--secondary ds-btn--sm guild-gazette-mode',
      attrs:'data-id="gazette"',
      contentHTML:`${dsIcon('book', {size:'xs'})}<span class="ds-btn__label">발행 회보 읽기</span>`,
    }) : ''}
  </div>`;
  return `<div class="guild-gazette">${toolbar}
    ${waiting ? `<p class="guild-gazette-first"><b>「${h(GAZETTE_NAME)}」</b> 첫 호는 등반 ${h(waiting.publishDay)}일차 아침에 나온다. 그때까지 읽을 호가 없다.</p>` : ''}
    <p class="guild-help">취재는 인물이 있는 곳에서 15분, 원고는 길드 지점 창구에서 넘긴다. 실린 인물이 허락하는 만큼만 실린다.</p>
    <div class="guild-desk">${desk.assignments.map(assignment => deskCard(state, desk, assignment)).join('')}</div>
  </div>`;
}

function deskCard(state, desk, assignment) {
  const article = assignment.article;
  const revision = desk.revision;
  if (article?.status === 'submitted') {
    return `<section class="guild-desk-card is-done"><span class="ds-badge ds-badge--status guild-kind is-status" data-tone="success">넘김</span><h4>${h(assignment.name)}</h4><p class="guild-pnote">「${h(article.title)}」 · ${h(article.person)}</p></section>`;
  }
  if (article) return draftForm(state, desk, assignment, article);
  const people = assignment.people.length ? assignment.people.map(person => `<div class="guild-desk-person">
      ${person.generated ? '' : face(person.name, 'guild-mini')}<span><b>${h(person.name)}</b><small>${h(TIER_LABEL[person.tier])} · ${person.ok ? '지금 취재할 수 있다' : h(person.where) + '에서'}</small></span>
      ${act('guild-interview', assignment.id, revision, '취재하기', {size:'sm', choice:person.name, disabled:!person.ok || person.tier === 'refuse' || Boolean(state.pendingReply)})}
    </div>`).join('') : '<p class="ds-empty ds-empty--compact guild-empty" data-empty-art="frame">말해 줄 사람이 아직 없다.</p>';
  return `<section class="guild-desk-card"><span class="ds-badge ds-badge--status guild-kind">${assignment.review ? '사고·구조 기사 · 검토' : '취재 과제'}</span><h4>${h(assignment.name)}</h4>${people}</section>`;
}

function draftForm(state, desk, assignment, article) {
  const revision = desk.revision;
  const consent = assignment.review ? consentAnswer(state, article) : null;
  const named = article.tier !== 'anon';
  return `<section class="guild-desk-card guild-parch is-draft" data-surface="parchment" data-guild-form-host>
    <div class="guild-parch-in">
      <span class="guild-ph">원고 · ${h(assignment.name)}</span>
      <p class="guild-memo"><b>취재 메모</b> ${named ? h(article.person) : '이름을 밝히지 말아 달라는 한 사람'} — "${h(article.say)}"${article.more ? ` "${h(article.more)}"` : ''}</p>
      <fieldset class="guild-radio"><legend>각도</legend>${ANGLES.map((angle, index) => `<label><input type="radio" class="ds-radio-native ds-radio--sm" name="angle-${h(assignment.id)}" value="${h(angle.id)}" data-guild-field="angle"${index === 1 ? ' checked' : ''}> ${h(angle.label)}</label>`).join('')}</fieldset>
      <label class="guild-title-field"><span>제목</span><input type="text" class="ds-input ds-input--sm" maxlength="${TITLE_MAX}" data-guild-field="title" placeholder="${h(assignment.name)}, ${named ? h(article.person) : '이름 없는 한 사람'}의 말" autocomplete="off"></label>
      ${assignment.review ? `<fieldset class="guild-radio"><legend>검토 · 주연호가 고르게 한 문장</legend>${REVIEW_WORDINGS.map((row, index) => `<label><input type="radio" class="ds-radio-native ds-radio--sm" name="wording-${h(assignment.id)}" value="${h(row.id)}" data-guild-field="wording"${index === 1 ? ' checked' : ''}> ${h(row.label)} <small>${h(row.note)}</small></label>`).join('')}</fieldset>
        <p class="guild-pnote">태사랑이 다녀와 전한다. "${consent === 'nod' ? '고개를 끄덕였어요.' : '좋다고 했어요.'}"</p>
        ${consent === 'nod' ? `<label class="guild-title-field"><span>이름</span><select class="ds-select ds-select--sm" data-guild-field="anon"><option value="name">이름을 싣는다</option><option value="anon">이름을 뺀다</option></select></label>` : ''}` : ''}
      <div class="ds-btn-group guild-parch-foot" data-layout="equal">${act('guild-article-drop', assignment.id, revision, '메모 버리기')}${renderButton({action:'field-action', className:'ds-btn ds-btn--primary ds-btn--md guild-btn is-primary',
        attrs:`data-command="guild-article-submit" data-id="${h(assignment.id)}" data-guild-form="true" data-revision="${h(revision)}"${!desk.atBranch || state.pendingReply ? ' disabled' : ''}`,
        contentHTML:`<span>원고 넘기기${assignment.review ? ' · 15분' : ''}</span>`})}</div>
      ${desk.atBranch ? '' : '<p class="guild-help">원고는 길드 지점 창구에서 넘긴다.</p>'}
    </div>
  </section>`;
}
