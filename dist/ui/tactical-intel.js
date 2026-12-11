import {placeById, PRACTICE} from '../game/data.js';
import {derivedView} from '../game/derived-cache.js';
import {fieldView} from '../game/field-kit.js';
import {floorSceneContext} from '../game/floor-world.js';
import {canEnterFloor} from '../game/tower-db.js';
import {isCampaignOpening} from '../game/campaign-opening.js';
import {extraNpcPortrait,localNpcPortrait,npcPortraitUrl} from '../game/portraits.js';
import {npcPortraitLevel,partyAdmission,withTravelPartners} from '../game/party.js';
import {companionHealth} from '../game/party-health.js';
import {npcProgress} from '../game/npc-progression.js';
import {presenceStatusData} from './status-data.js';
import {affinityReading} from './affinity.js';
import {castCurrentJobLabel, castPerson} from '../game/cast-library.js';
import {actionButton, escapeHTML as h, themeLabel} from './shared.js';

const presenceLabels = {party:'파티원', npc:'현장 NPC', extra:'엑스트라'};
const presenceOrder = {party:0, npc:1, extra:2};
const genericPartyRoles = new Set(['장면에서 만난 인물', '이 장면에서 만남', '직접 등록한 인물']);
const isPresenceCharacter = person => person.kind === 'party' || Boolean(castPerson(person.name));

const activeToasts = new Map();

const TOAST_CLOSE_ICON = '<svg viewBox="0 0 14 14" width="12" height="12" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

// A modal <dialog> sits in the browser's top layer, so page-level toasts would hide behind it.
// While one is open, toasts go into a stack inside that dialog instead.
function toastContainer() {
  const modal = [...document.querySelectorAll('dialog[open]')].pop();
  if (!modal) return document.getElementById('toast-container');
  let host = modal.querySelector(':scope > .dossier-toast-container');
  if (!host) {
    host = document.createElement('div');
    host.className = 'dossier-toast-container is-in-dialog';
    host.setAttribute('aria-live', 'polite');
    modal.prepend(host);
  }
  return host;
}

/**
 * One toast style for every HUD message.
 * tone: 'info' (default, steel) · 'notice' (blocked action, steel) · 'error' (vermilion).
 * sticky: stays until closed or its action is used (used for save failures).
 * Hovering or focusing a toast pauses its timer.
 */
const TOAST_BADGES = {
  'SFX ON':'효과음 켜짐','SFX OFF':'효과음 꺼짐','RP FOCUS ON':'몰입 모드','RP FOCUS OFF':'몰입 모드 해제','ITEM USE':'사용','PURCHASED':'구매',
  'REWARD':'보상','QUEST CANCEL':'의뢰 취소','QUEST':'의뢰','ITEM GET':'얻음','ITEM USED':'사용','QUEST ACCEPTED':'의뢰 수락','NEW QUEST':'새 의뢰',
  'THEME':'화면','TARGET':'목적지','QUEST REMOVED':'의뢰 정리','QUEST READY':'의뢰 완료','PROFILE':'등반자','MAP':'지도','LAYOUT':'화면 너비',
  'INN REST':'여관','FONT SIZE':'글자 크기','NEW CLUE':'새 단서','CLUE':'단서','HEAL':'회복','HP':'체력 회복','ERROR':'연결 실패','OFFLINE':'연결 실패','SAVED':'저장',
};
// 리뉴얼은 알림 머리말도 우리말로 보인다. 'MOVE // T-03' 같은 기록 표기는 앞말과 턴만 남긴다.
export function toastBadge(badge) {
  const text = String(badge ?? '');
  if (Object.hasOwn(TOAST_BADGES,text)) return TOAST_BADGES[text];
  const coded = /^([A-Z][A-Z ]*) \/\/ T-0*(\d+)$/u.exec(text);
  if (coded) return ({MOVE:'이동',INSPECT:'조사'}[coded[1]] || coded[1]) + ' · ' + coded[2] + '턴';
  // 'CL-01 // 제목', 'INTEL // 제목' 같은 코드 머리말은 우리말 갈래와 제목만 남긴다.
  const labelled = /^([A-Z][A-Z0-9-]*) \/\/ (.+)$/u.exec(text);
  if (labelled) return (/^(CL|INTEL)/u.test(labelled[1]) ? '단서 · ' : '') + labelled[2];
  return text;
}

export function showToast(badge, text, options = {}) {
  badge = toastBadge(badge);
  const container = toastContainer();
  if (!container) return {dismiss() {}};
  const {
    duration = 3400,
    actionLabel = '',
    onAction = null,
    onExpire = null,
    countdown = false,
    id = '',
    tone = 'info',
    detail = '',
    sticky = false,
  } = options || {};

  if (id && activeToasts.has(id)) {
    activeToasts.get(id).dismiss({silent: true});
  }

  const actionable = Boolean(actionLabel && typeof onAction === 'function');
  const item = document.createElement('div');
  item.className = 'dossier-toast' + (actionable ? ' is-actionable' : '');
  item.dataset.tone = tone === 'error' || tone === 'notice' ? tone : 'info';
  if (actionable || sticky) item.dataset.stickyAction = 'true';
  if (sticky) item.dataset.sticky = 'true';
  if (id) item.dataset.toastId = id;
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');

  const totalSec = Math.max(1, Math.ceil(duration / 1000));
  const actionHTML = actionable
    ? `<button type="button" class="dossier-toast-action dossier-mono" data-toast-action>${h(actionLabel)}${countdown && !sticky ? ` <span class="dossier-toast-sec" data-toast-sec>(${totalSec}초)</span>` : ''}</button>`
    : '';
  const progressHTML = sticky ? '' : `<span class="dossier-toast-progress" style="animation-duration:${duration}ms" aria-hidden="true"></span>`;

  item.innerHTML = progressHTML
    + `<div class="dossier-toast-main"><span class="dossier-toast-badge dossier-mono">${h(badge)}</span>`
    + `<span class="dossier-toast-text">${h(text)}${detail ? `<small class="dossier-toast-detail">${h(detail)}</small>` : ''}</span></div>`
    + `<div class="dossier-toast-tools">${actionHTML}`
    + `<button type="button" class="dossier-toast-close" data-toast-close aria-label="알림 닫기" title="닫기">${TOAST_CLOSE_ICON}</button></div>`;

  let closed = false;
  let expireTimer = 0;
  let tickTimer = 0;
  let remaining = duration;
  let startedAt = 0;
  let paused = false;
  const progress = item.querySelector('.dossier-toast-progress');

  function cleanup({silent = false, expired = false} = {}) {
    if (closed) return;
    closed = true;
    window.clearTimeout(expireTimer);
    window.clearInterval(tickTimer);
    if (id && activeToasts.get(id)?.item === item) activeToasts.delete(id);
    item.remove();
    if (expired && !silent && typeof onExpire === 'function') {
      try { onExpire(); } catch {}
    }
  }

  const left = () => paused ? remaining : remaining - (Date.now() - startedAt);
  function run() {
    if (closed || sticky) return;
    paused = false;
    startedAt = Date.now();
    expireTimer = window.setTimeout(() => cleanup({expired: true}), Math.max(0, remaining));
    if (progress) progress.style.animationPlayState = 'running';
  }
  function hold() {
    if (closed || sticky || paused) return;
    window.clearTimeout(expireTimer);
    remaining = left();
    paused = true;
    if (progress) progress.style.animationPlayState = 'paused';
  }
  item.addEventListener('pointerenter', hold);
  item.addEventListener('pointerleave', () => { if (!item.contains(document.activeElement)) run(); });
  item.addEventListener('focusin', hold);
  item.addEventListener('focusout', event => { if (!item.contains(event.relatedTarget) && !item.matches(':hover')) run(); });

  item.querySelector('[data-toast-action]')?.addEventListener('click', () => {
    if (closed) return;
    cleanup({silent: true});
    onAction();
  });
  item.querySelector('[data-toast-close]')?.addEventListener('click', () => cleanup({expired: true}));
  if (actionable && countdown && !sticky) {
    const secEl = item.querySelector('[data-toast-sec]');
    tickTimer = window.setInterval(() => {
      if (closed || !secEl) return;
      secEl.textContent = `(${Math.max(1, Math.ceil(left() / 1000))}초)`;
    }, 250);
  }

  container.appendChild(item);
  while (container.children.length > 3) {
    const victim = [...container.children].find(node => node !== item && !node.dataset.stickyAction) || container.firstElementChild;
    if (!victim || victim === item) break;
    victim.remove();
  }

  run();
  const handle = {item, dismiss: opts => cleanup(opts)};
  if (id) activeToasts.set(id, handle);
  return handle;
}

export function operatorPortraitSVG(presetId = '') {
  const hair = presetId === 'baek-eunjae' ? '#d4d8de' : presetId === 'yeon-woojin' ? '#2c313a' : '#181a1f';
  const coat = presetId === 'yeon-woojin' ? '#cfd4dc' : '#262930';
  const eyes = presetId === 'baek-youngwon' ? '#7ea8be' : presetId === 'baek-eunjae' ? '#eef0f3' : '#181a1f';
  return `<svg viewBox="0 0 64 64" class="dossier-portrait-svg" aria-hidden="true">
    <rect width="64" height="64" fill="#171a1f"/>
    <line x1="0" y1="16" x2="64" y2="16" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
    <line x1="16" y1="0" x2="16" y2="64" stroke="rgba(255,255,255,0.05)" stroke-width="1"/>
    <circle cx="32" cy="23" r="10" fill="#d8d4d0"/>
    <path d="M21 24 C20 13, 28 9, 35 10 C42 11, 45 17, 43 25 C41 18, 37 16, 32 16 C27 16, 23 19, 21 24Z" fill="${hair}"/>
    <rect x="27" y="23" width="3" height="1.6" fill="${eyes}"/>
    <rect x="34" y="23" width="3" height="1.6" fill="${eyes}"/>
    <path d="M12 64 C14 46, 22 40, 32 40 C42 40, 50 46, 52 64 Z" fill="${coat}"/>
    <path d="M25 40 L32 51 L39 40 L36 38 L32 45 L28 38 Z" fill="var(--point)"/>
  </svg>`;
}

export function npcPortraitSVG(name = '') {
  const hash = [...String(name)].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const hair = hash % 3 === 0 ? '#232830' : hash % 3 === 1 ? '#3b424c' : '#1c2128';
  return `<svg viewBox="0 0 64 64" class="dossier-portrait-svg" aria-hidden="true">
    <rect width="64" height="64" fill="#171c22"/>
    <line x1="0" y1="20" x2="64" y2="20" stroke="rgba(126,168,190,0.08)" stroke-width="1"/>
    <circle cx="32" cy="23" r="10" fill="#d4d0cc"/>
    <path d="M20 22 C22 10, 32 8, 42 13 C45 16, 45 22, 43 26 C40 18, 34 16, 26 17 Z" fill="${hair}"/>
    <rect x="27" y="23" width="3" height="1.8" fill="var(--sub)"/>
    <rect x="34" y="23" width="3" height="1.8" fill="var(--sub)"/>
    <path d="M12 64 C14 46, 22 40, 32 40 C42 40, 50 46, 52 64 Z" fill="#323740"/>
    <path d="M22 42 L32 54 L42 42" fill="none" stroke="var(--sub)" stroke-width="1.8"/>
  </svg>`;
}

// 두상(avatar)은 일행 칸·대화·저장 목록, 반신(bodyAvatar)은 수첩 능력 화면에 쓴다.
// 한쪽만 있으면 다른 쪽을 대신 쓴다(반신은 CSS로 윗부분을 잘라 두상처럼 보인다).
export function operatorPortrait(player = {}, {body = false} = {}) {
  const fallback = operatorPortraitSVG(player?.presetId);
  const pick = value => typeof value === 'string' ? value.trim() : '';
  const head = pick(player?.avatar), half = pick(player?.bodyAvatar);
  const src = body ? (half || head) : (head || half);
  if (!src) return fallback;
  const kind = body ? (half ? 'body' : 'head') : (head ? 'head' : 'body');
  return `${fallback}<img class="dossier-portrait-img" src="${h(src)}" alt="${h((player?.name || '등반자') + (body ? ' 반신 이미지' : ' 두상 이미지'))}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-portrait-img data-portrait-kind="${kind}">`;
}

export function npcPortrait(name = '', state, {size = 'm', cutout = false} = {}) {
  const fallback = npcPortraitSVG(name);
  const src = npcPortraitUrl(name);
  const localSrc = src ? localNpcPortrait(src, {size, cutout}) : extraNpcPortrait(size);
  const image = `<img class="dossier-portrait-img" src="${h(localSrc)}"${src ? ` data-portrait-original="${h(src)}"` : ''} alt="${h(src ? name : name + ' 공용 실루엣 초상')}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-portrait-img>`;
  const level = state ? npcPortraitLevel(state, name) : null;
  if (level === null) return fallback + image;
  const label = level === '???' ? '레벨 미확인' : '레벨 ' + level;
  const text = level === '???' ? level : 'LV.' + String(level).padStart(2,'0');
  return `${fallback}${image}<span class="sb-lv-badge dossier-mono" role="img" aria-label="${label}" title="${label}">${text}</span>`;
}

export function objectiveTargetRoom(state) {
  if (!state) return 'bellgate';
  const here = placeById[state.place];
  if (here?.id === 'forestEntrance') return canEnterFloor(state,1).ok ? 'tower1' : 'tower0';
  if (Number.isInteger(here?.towerFloor)) {
    if (here.ascentTo && state.tower?.clearedFloors?.includes(here.towerFloor)) return here.ascentTo;
    return state.place;
  }
  const known = new Set([state.place, ...(state.discovered || []), ...(state.visited || []), ...(here?.exits || [])]);
  if (isCampaignOpening(state)) return known.has('redforge') ? 'redforge' : state.place;
  if (!here?.region) {
    if (!state.completed && known.has('gate')) return 'gate';
    if (state.completed && known.has('hall')) return 'hall';
  }
  const field = fieldView(state);
  const ready = field.quests.find(q => q.status === 'ready' && known.has(q.returnTo));
  if (ready) return ready.returnTo;
  const active = field.quests.find(q => q.status === 'active' && known.has(q.returnTo));
  if (active) return active.returnTo;
  const nextExit = (here?.exits || []).find(id => !state.visited?.includes(id) && known.has(id));
  return nextExit || state.place;
}

export function collectFieldClues(state) {
  return derivedView(state, 'clues', computeFieldClues);
}

function computeFieldClues(state) {
  if (!state) return [];
  const here = placeById[state.place];
  const discoveries = new Set(state.field?.discoveries || []);
  const cityEvents = new Set();
  const usedItems = new Set();
  let hallInspected = false;
  for (const entry of state.log || []) {
    if (entry.place === 'hall' && entry.sceneAction === 'inspect') hallInspected = true;
    if (entry.role === 'system' && entry.cityEvent) cityEvents.add(entry.cityEvent);
    if (entry.role === 'system' && entry.fieldAction === 'use' && entry.fieldId) usedItems.add(entry.fieldId);
  }

  if (!here?.region) {
    const clues = [
      {
        id: 'prep-plan',
        code: 'CL-01',
        title: '준비실의 접힌 도면',
        desc: '작업대 위 도면 귀퉁이의 쇳가루 지문과 반달 홈 위치. 문지방 조사 판정에 +1 보정을 준다.',
        hint: '준비실 작업대에서 도면을 조사하면 해금된다.',
        unlocked: Boolean(state.practice?.prepared),
      },
      {
        id: 'hall-line',
        code: 'CL-02',
        title: '바닥의 가느다란 선',
        desc: '중앙 홀 아치 아래 돌바닥 틈새를 따라 통로 입구 문지방까지 뻗은 미세 각인.',
        hint: '중앙 홀에서 바닥의 선을 조사하면 해금된다.',
        unlocked: hallInspected,
      },
      {
        id: 'gate-rune',
        code: 'CL-03',
        title: PRACTICE.title,
        desc: '통로 입구 문지방의 반달 모양 흠집과 맞물리는 황동 표식. 연습층 진입을 인증한다.',
        hint: '통로 입구에서 문지방의 표식을 조사해 완료하면 해금된다.',
        unlocked: Boolean(state.completed),
      },
      {
        id: 'gate-draft',
        code: 'CL-04',
        title: discoveries.has('tracing') ? '문지방 탁본 기록' : '숨은 바람길과 울림',
        desc: discoveries.has('tracing')
          ? '도면의 반달과 실제 문지방 홈을 겹쳐 뜬 탁본 기록. 중앙 홀 의뢰와 연결된다.'
          : discoveries.has('wick')
            ? '촛불이 기운 자리에서 통로 아래 숨은 통풍구를 확인했다. 문지방 조사에 +1.'
            : '양초나 탁본 두루마리, 신호 방울 같은 현장 도구로 통로의 숨은 구조를 밝힐 수 있다.',
        hint: '준비실 보급품(탁본 두루마리·밀랍 양초·신호 방울)을 통로 입구에서 사용하면 해금된다.',
        unlocked: discoveries.has('tracing') || discoveries.has('wick') || discoveries.has('gateBell'),
      },
    ];
    return clues;
  }

  const floor = floorSceneContext(state);
  const clues = [
    {
      id: 'sector-situation',
      code: 'CL-01',
      title: floor.situation,
      desc: floor.beat,
      hint: '현재 구역의 현장 상황이다.',
      unlocked: true,
    },
  ];
  if (floor.boss) {
    clues.push({
      id: 'floor-threat',
      code: 'CL-02',
      title: floor.boss.name || (Number.isInteger(here.towerFloor) ? '조우 단서' : '외곽 징후 포착'),
      desc: floor.boss.evidence,
      hint: Number.isInteger(here.towerFloor) ? '원정 행동에서 현장의 단서를 관찰할 수 있다.' : '동네 둘러보기로 외곽 현장을 확인하면 상세가 갱신된다.',
      unlocked: true,
    });
  } else if (state.place === 'bellgate') {
    clues.push(
      {
        id: 'bellgate-bread',
        code: 'CL-02',
        title: '맷돌골 화덕의 반달빵',
        desc: '공동 화덕 돌턱의 따뜻한 빵과 교대 짐꾼들의 탑문 소식.',
        hint: '종문성에서 동네 둘러보기로 화덕 주변을 살피면 해금된다.',
        unlocked: cityEvents.has('share-bread'),
      },
      {
        id: 'bellgate-bottle',
        code: 'CL-03',
        title: '푸른 끈 국병의 행선지',
        desc: '맷돌골 제분공이 맡긴 푸른 끈 국병. 중층 돛나루의 잔교 식당으로 전해 달라는 부탁이다.',
        hint: '종문성 화덕 곁에서 제분공과 이야기를 나누면 해금된다.',
        unlocked: cityEvents.has('carry-bottle') || cityEvents.has('return-bottle'),
      },
    );
  }
  if (Number.isInteger(here.towerFloor)) {
    if (floor.sideEncounter) {
      clues.push({id:'forest-monster',code:'CL-03',title:'선택 조우 · '+(floor.sideEncounter.name || '샛길의 흔적'),
        desc:floor.sideEncounter.evidence,unlocked:true});
    }
    return clues;
  }
  const latestFieldFinding = (state.log || []).findLast(entry => entry.role === 'system' && entry.fieldAction === 'use' && entry.place === state.place);
  clues.push({
    id: 'local-finding',
    code: 'CL-' + String(clues.length + 1).padStart(2, '0'),
    title: latestFieldFinding ? '현장 도구 기록' : '미발견 현장 단서',
    desc: latestFieldFinding ? latestFieldFinding.text : '이 구역의 보급품을 현장에서 사용하면 기록이 남는다.',
    hint: '현재 구역 상점의 물품을 가방에서 사용하면 해금된다.',
    unlocked: Boolean(latestFieldFinding) || usedItems.size > 0,
  });
  return clues;
}

function presencePartyActions(state, person, members, index) {
  const name = `data-name="${h(person.name)}"`;
  const locked = Boolean(state.pendingReply);
  const waiting = '장면 응답이 끝나면 파티를 변경할 수 있습니다.';
  const hintId = `presence-action-hint-${index}`;
  const hint = text => text ? `<p class="presence-action-note" id="${hintId}">${h(text)}</p>` : '';
  if (person.kind !== 'party') {
    const {group,blocked} = partyAdmission(members,person.name,state.player.name);
    const note = locked ? waiting : blocked || (group.length > 1 ? `함께 합류하는 인물 · ${group.slice(1).join(', ')}` : '');
    const join = actionButton('파티 맺기','party-change','','presence-action is-join',
      `${name} data-command="join"${blocked ? ' data-presence-locked' : ''}${locked || blocked ? ' disabled' : ''}${note ? ` aria-describedby="${hintId}"` : ''}`);
    return `<div class="presence-action-row" data-presence-actions>${join}${hint(note)}</div>`;
  }

  const disabled = locked ? ` disabled aria-describedby="${hintId}"` : '';
  const promptId = `presence-action-prompt-${index}`;
  return `<div class="presence-action-row" data-presence-actions>
      ${actionButton('추방하기','presence-confirm','','presence-action',`${name} data-command="leave"${disabled}`)}
      ${actionButton('파티 해산','presence-confirm','','presence-action',`${name} data-command="disband"${disabled}`)}
      ${hint(locked ? waiting : '')}
    </div>
    <div class="presence-action-row" data-presence-confirmation hidden>
      <p class="presence-action-note" id="${promptId}" data-presence-prompt></p>
      ${actionButton('취소','presence-cancel','','presence-action',`${name} aria-describedby="${promptId}"`)}
      ${actionButton('확인','party-change','','presence-action is-destructive',`${name} data-command="" aria-describedby="${promptId}"${locked ? ' disabled' : ''}`)}
    </div>`;
}

export function setPresenceConfirmation(card, command, state) {
  const panel = card.querySelector('[data-presence-confirmation]');
  if (!panel) return;
  const confirm = panel.querySelector('[data-act="party-change"]');
  const previous = confirm.dataset.command;
  card.querySelector('[data-presence-actions]').hidden = Boolean(command);
  panel.hidden = !command;
  confirm.dataset.command = command || '';
  if (!command) {
    if (previous && card.open) card.querySelector(`[data-act="presence-confirm"][data-command="${previous}"]`)?.focus();
    return;
  }
  const disbanding = command === 'disband';
  const names = disbanding ? state.partyMembers : withTravelPartners([card.dataset.presencePerson],state.player.name);
  panel.querySelector('[data-presence-prompt]').textContent = (disbanding
    ? '파티를 해산하면 다음 파티원 전원이 떠납니다. '
    : '다음 인물을 파티에서 추방할까요? ') + names.join(' · ');
  confirm.textContent = disbanding ? '파티 해산' : '추방하기';
  panel.querySelector('[data-act="presence-cancel"]').focus();
}

export function focusPresenceCard(host, name, index) {
  // 같은 인물이 오른쪽 칸과 팝업에 함께 있을 수 있다. 팝업이 열려 있으면 팝업 안에서, 아니면 보이는 카드에서 고른다.
  const pop = openPresencePopover(host);
  const all = [...host.querySelectorAll('[data-presence-person]')];
  const shown = pop ? [...pop.querySelectorAll('[data-presence-person]')] : all.filter(card => card.getClientRects().length);
  const cards = shown.length ? shown : all;
  const next = cards.find(card => card.dataset.presencePerson === name) || cards[Math.min(index,cards.length - 1)];
  (next?.querySelector('summary') || host.querySelector('.presence-manage-btn'))?.focus();
}

function presenceCompanionHeal(state, person, health, kit) {
  if (person.kind !== 'party' || !health || health.current >= health.maximum) return '';
  const locked = Boolean(state.pendingReply);
  const items = (kit.bag || []).filter(item => item.companionHeal > 0)
    .sort((a, b) => b.companionHeal - a.companionHeal)
    .slice(0, 4);
  const statusNote = health.current === 0 ? '전투 불능 · 치료 필요' : `HP ${health.current}/${health.maximum}`;
  if (!items.length) {
    return `<div class="presence-heal-row"><span class="presence-heal-label dossier-mono">${h(statusNote)} · 가방에 회복 물품 없음</span></div>`;
  }
  const btns = items.map(item => actionButton(
    `${item.name} +${item.companionHeal} (×${item.quantity})`,
    'field-action',
    '',
    'presence-action is-heal',
    `data-command="heal-companion" data-id="${h(item.id)}" data-person="${h(person.name)}" data-revision="${h(kit.revision)}" aria-label="${h(`${person.name}에게 ${item.name} 사용 · HP +${item.companionHeal}`)}"${locked ? ' disabled' : ''}`,
  )).join('');
  return `<div class="presence-heal-row" data-presence-heal>
    <span class="presence-heal-label dossier-mono">동료 치료 (${h(statusNote)})</span>
    <div class="presence-heal-actions">${btns}</div>
  </div>`;
}

function presenceTelemetry(health, progress, id) {
  const rows = [];
  if (health) {
    const hpPct = health.maximum > 0
      ? Number(Math.max(0, Math.min(100, (100 * health.current) / health.maximum)).toFixed(2))
      : 0;
    const isDown = health.current === 0;
    const isInjured = !isDown && health.current < health.maximum;
    const hpState = isDown ? 'down' : isInjured ? 'injured' : '';
    const hpAria = `HP ${health.current}/${health.maximum}${isDown ? ' · 전투 불능' : ''}`;
    rows.push(`<div class="presence-meter-row is-hp"${hpState ? ` data-state="${hpState}"` : ''} aria-label="${h(hpAria)}">
      <span class="presence-meter-key dossier-mono"><i class="presence-meter-dot" aria-hidden="true"></i>HP</span>
      <div class="presence-hp-track" aria-hidden="true"><div class="presence-hp-fill" style="width:${hpPct}%"></div></div>
      <span class="presence-meter-val dossier-mono">${h(health.current)}/${h(health.maximum)}</span>
    </div>`);
  }
  if (progress) {
    const isMax = !progress.nextXp;
    const expPct = isMax
      ? 100
      : Number(Math.max(0, Math.min(100, (100 * progress.xp) / progress.nextXp)).toFixed(2));
    const expState = isMax ? 'max' : expPct >= 85 ? 'near' : '';
    const expValue = isMax ? 'MAX' : `${progress.xp}/${progress.nextXp}`;
    const expAria = isMax
      ? 'EXP 최고 레벨'
      : `EXP ${progress.xp}/${progress.nextXp}`;
    rows.push(`<div class="presence-meter-row is-exp"${expState ? ` data-state="${expState}"` : ''} aria-label="${h(expAria)}">
      <span class="presence-meter-key dossier-mono"><i class="presence-meter-dot" aria-hidden="true"></i>EXP</span>
      <div class="presence-exp-wrap" aria-hidden="true">
        <span class="presence-exp-bracket dossier-mono">[</span>
        <div class="presence-exp-track"><div class="presence-exp-fill" style="width:${expPct}%"></div></div>
        <span class="presence-exp-bracket dossier-mono">]</span>
      </div>
      <span class="presence-meter-val dossier-mono">${h(expValue)}</span>
    </div>`);
  }
  return rows.length ? `<div class="presence-telemetry" id="${h(id)}">${rows.join('')}</div>` : '';
}

// 주변의 단서는 접고 펼 수 있다. 리뉴얼(D-3)은 접힌 채 시작하고, 다른 화면 결은 예전처럼 펼친 채 둔다.
// 오른쪽 칸이 다시 그려져도 사용자가 고른 상태를 유지한다.
let cluesOpen = null;
export function setCluesOpen(open) { cluesOpen = Boolean(open); }

/** 일지 창 「주변의 단서」 갈피: 지금 장소의 단서 목록. */
export function fieldCluesPage(state) {
  const clues = collectFieldClues(state);
  const unlocked = clues.filter(c => c.unlocked).length;
  const list = clues.map(c => `<button type="button" class="intel-clue-btn${c.unlocked ? ' is-open' : ''}" data-act="inspect-clue" data-clue-id="${h(c.id)}" data-clue-code="${h(c.code)}" data-clue-title="${h(c.unlocked ? c.title : '미발견 단서')}" data-clue-desc="${h(c.unlocked ? c.desc : '')}"${c.unlocked ? '' : ' disabled'}>
      <span class="intel-clue-row"><span class="intel-clue-name"><span class="dossier-mono intel-clue-code d3-hide">${h(c.code)}</span>${h(c.unlocked ? c.title : '미발견 단서')}</span>
        <span class="dossier-mono intel-clue-state">${c.unlocked ? '발견' : '미발견'}</span></span>
      ${c.unlocked ? `<span class="intel-clue-desc">${h(c.desc)}</span>` : ''}</button>`).join('');
  return {count: unlocked + ' / ' + clues.length,
    html: `<section class="journal-clues" aria-label="주변의 단서"><header class="journal-clues-head"><h3>주변의 단서</h3><span>${unlocked} / ${clues.length} 발견</span></header>
      ${clues.length ? `<div class="journal-clues-list">${list}</div>` : '<p class="journal-clues-empty">이곳에서 찾을 단서가 아직 없다.</p>'}</section>`};
}
function cluesOpenNow() {
  if (cluesOpen !== null) return cluesOpen;
  return globalThis.document?.documentElement?.dataset?.visualTheme !== 'd3';
}

function presenceCardHTML(state, model, kit, person, index, extraClass = '') {
  const isParty = person.kind === 'party';
  const isHelper = model.helpers.includes(person.name);
  const health = companionHealth(state,person.name);
  const progress = isParty ? npcProgress(state,person.name) : null;
  const isDown = Boolean(health && health.current === 0);
  const currentJob = castCurrentJobLabel(person.progression);
  const partyRole = person.role && !genericPartyRoles.has(person.role) ? person.role : '';
  const description = isParty
    ? [isHelper && '현장 협력', state.encounter === person.name && '대화 중', partyRole].filter(Boolean).join(' · ')
    : [isHelper && '현장 협력', state.encounter === person.name && '대화 중', person.role, currentJob].filter(Boolean).join(' · ');
  const showQuote = !isParty && Boolean(person.speech);
  const telemetryHTML = isParty ? presenceTelemetry(health, progress, `presence-telemetry-${index}`) : '';
  const telemetryId = telemetryHTML ? ` presence-telemetry-${index}` : '';
  const quoteId = showQuote ? ` presence-quote-${index}` : '';
  return `
    <article class="presence-card${extraClass ? ' '+extraClass : ''}" data-kind="${person.kind}"${isDown ? ' data-down="true"' : ''}>
      <details class="presence-person" name="presence-party-actions" data-presence-person="${h(person.name)}">
        <summary class="presence-summary" aria-label="${h(person.name)} 파티 행동" aria-describedby="presence-info-${index}${telemetryId}${quoteId}">
          <div class="presence-card-top" id="presence-info-${index}">
            <div class="presence-avatar">${npcPortrait(person.name,state,{size:'s'})}</div>
            <div class="presence-meta">
              <div class="presence-head-block">
                <div class="presence-name-row">
                  <div class="presence-identity">
                    <strong class="presence-name">${h(person.name)}</strong>
                    ${isParty && currentJob ? `<span class="presence-job">${h(currentJob)}</span>` : ''}
                  </div>
                  <span class="dossier-mono presence-status">${presenceLabels[person.kind]}</span>
                </div>
                ${description ? `<div class="dossier-mono presence-role">${h(description)}</div>` : ''}
              </div>
              ${affinityReading(person.affection)}
            </div>
          </div>
          ${telemetryHTML}
          ${showQuote ? `<p class="presence-quote" id="presence-quote-${index}">"${h(person.speech)}"</p>` : ''}
        </summary>
        <div class="presence-party-menu" role="group" aria-label="${h(person.name)} 파티 행동">
          ${presenceCompanionHeal(state,person,health,kit)}
          ${presencePartyActions(state,person,model.party,index)}
        </div>
      </details>
    </article>
  `;
}

const PRESENCE_POP_ID = 'presence-local-pop';
const CHEVRON = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';
const CROSS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>';

function presenceLocalHead(count) {
  const more = count > 1
    ? `<button type="button" class="presence-local-more" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="이곳의 인물 ${count}명 모두 보기"><b>${count}</b>명 · 모두 보기${CHEVRON}</button>`
    : '';
  return `<div class="presence-local-head"><span class="presence-local-title">이곳의 인물</span>${more}</div>`;
}

// 리뉴얼 오른쪽 칸(1안): 곁에 있는 이들은 얼굴 한 줄로 줄이고, 누르면 전원 팝업이 열린다.
// 칸이 넉넉할 때만 카드 목록을 보이는 것은 스타일이 맡는다(d3-home.css).
const PRESENCE_STRIP_FACES = 2;
function presenceStrip(state, locals) {
  const chips = locals.slice(0, PRESENCE_STRIP_FACES).map(person => `<button type="button" class="presence-chip" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="${h(person.name)} · 곁에 있는 이들 보기"><span class="presence-chip-face" aria-hidden="true">${npcPortrait(person.name,state,{size:'s'})}</span><span class="presence-chip-name">${h(person.name)}</span></button>`).join('');
  const rest = locals.length - PRESENCE_STRIP_FACES;
  const more = rest > 0
    ? `<button type="button" class="presence-strip-more" popovertarget="${PRESENCE_POP_ID}" aria-haspopup="dialog" aria-label="곁에 있는 이들 ${locals.length}명 모두 보기">외 <b>${rest}</b>명${CHEVRON}</button>`
    : '';
  return `<div class="presence-strip d3-only" role="group" aria-label="곁에 있는 이들 ${locals.length}명"><span class="presence-strip-count">곁에 <b>${locals.length}</b></span>${chips}${more}</div>`;
}

function presenceLocalPopover(state, model, kit, locals) {
  const cards = locals.map((person,index) => presenceCardHTML(state,model,kit,person,'pop-'+index)).join('');
  return `<div class="presence-local-pop" id="${PRESENCE_POP_ID}" popover role="dialog" aria-labelledby="${PRESENCE_POP_ID}-title">
    <header class="presence-local-pop-head"><h3 id="${PRESENCE_POP_ID}-title">이곳의 인물 <b>${locals.length}</b>명</h3><button type="button" class="presence-local-pop-close" popovertarget="${PRESENCE_POP_ID}" popovertargetaction="hide" aria-label="이곳의 인물 닫기" title="닫기">${CROSS}</button></header>
    <div class="presence-local-pop-list">${cards}</div>
  </div>`;
}

// :popover-open을 모르는 브라우저는 선택자에서 오류를 낸다.
export function openPresencePopover(root = globalThis.document) {
  try { return root?.querySelector('.presence-local-pop:popover-open') || null; } catch { return null; }
}

// 팝업은 최상위 층에 떠서 오른쪽 칸(넘치면 잘리는 칸)에 갇히지 않는다. 자리는 「모두 보기」 바로 아래, 폭은 칸에 맞춘다.
export function placePresencePopover(pop) {
  const doc = pop.ownerDocument, view = doc.defaultView;
  // 여는 단추가 여럿이다(얼굴 한 줄의 얼굴 · 「외 N명」, 목록 머리줄의 「모두 보기」). 지금 화면에 보이는 것을 기준으로 삼는다.
  const triggers = [...doc.querySelectorAll(`[popovertarget="${pop.id}"]:not([popovertargetaction="hide"])`)];
  const shown = triggers.filter(node => node.getClientRects?.().length);
  const trigger = shown.find(node => node.matches?.('.presence-strip-more, .presence-local-more')) || shown[0] || triggers[0];
  if (!trigger || !view) return;
  const anchor = trigger.getBoundingClientRect();
  const column = (trigger.closest('.play-tool') || trigger.closest('.presence-panel') || trigger).getBoundingClientRect();
  const width = Math.max(260, Math.min(column.width, 380, view.innerWidth - 24));
  const left = Math.max(12, Math.min(column.right - width, view.innerWidth - width - 12));
  const below = view.innerHeight - anchor.bottom - 18, above = anchor.top - 18;
  // 열기 전이라 잴 수 없으니 카드 수로 높이를 어림한다(머리줄·여백 66, 카드 한 장 66 + 사이 6).
  const need = 66 + pop.querySelectorAll('.presence-card').length * 72;
  pop.style.left = Math.round(left)+'px';
  pop.style.width = Math.round(width)+'px';
  if (need <= below || below >= above) {
    pop.style.top = Math.round(anchor.bottom + 6)+'px';
    pop.style.bottom = 'auto';
    pop.style.maxHeight = Math.round(below)+'px';
  } else {
    pop.style.top = 'auto';
    pop.style.bottom = Math.round(view.innerHeight - anchor.top + 6)+'px';
    pop.style.maxHeight = Math.round(above)+'px';
  }
}

export function bindPresencePopover(doc = globalThis.document) {
  if (!doc || doc.presencePopoverBound) return;
  doc.presencePopoverBound = true;
  doc.addEventListener('beforetoggle', event => {
    if (event.newState === 'open' && event.target.matches?.('.presence-local-pop')) placePresencePopover(event.target);
  }, true);
  // 팝업 안에서 카드를 펼치면 펼친 행동 줄이 보이게 스크롤을 맞춘다.
  doc.addEventListener('toggle', event => {
    const card = event.target;
    if (card.open && card.matches?.('.presence-local-pop .presence-person')) card.closest('.presence-card').scrollIntoView({block:'nearest'});
  }, true);
  doc.defaultView?.addEventListener('resize', () => {
    const pop = openPresencePopover(doc);
    if (pop) placePresencePopover(pop);
  });
}

export function renderPresenceIntelPanel(state) {
  const model = presenceStatusData(state);
  const kit = {get bag(){return fieldView(state).bag;},get revision(){return state.field.revision;}};
  const nearby = model.nearby
    .filter(isPresenceCharacter)
    .sort((left,right) => presenceOrder[left.kind] - presenceOrder[right.kind]);
  const activeCount = nearby.length;

  const badgeHTML = activeCount > 0
    ? `<span class="dossier-mono presence-count is-active">● ${activeCount}${themeLabel(' ACTIVE', '명')}</span>`
    : `<span class="dossier-mono presence-count">○ 0${themeLabel(' ACTIVE', '명')}</span>`;

  // 리뉴얼 오른쪽 칸은 남는 높이만 쓰므로 현장 인물이 여럿이면 한 명만 보이고 나머지는 잘렸다.
  // 넓은 화면에서는 첫 인물(대화 중인 인물) 카드와 인원수를 두고, 전원은 작은 팝업에서 본다.
  const renewal = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3';
  const locals = nearby.filter(person => person.kind !== 'party')
    .sort((left,right) => (right.name === state.encounter) - (left.name === state.encounter));
  const grouped = renewal && locals.length > 1;
  let peopleHTML;
  if (!activeCount) {
    peopleHTML = `
      <div class="presence-empty">
        <div class="presence-empty-title">현재 대면 중인 인물이 없습니다</div>
        <div class="presence-empty-sub">주변 조사, 인접 구역 이동 또는 만남 관리에서 인물을 불러올 수 있습니다.</div>
        ${actionButton('만남·동행 관리 ›', 'open-panel', '', 'presence-manage-inline', 'data-id="companion"')}
      </div>
    `;
  } else {
    // 칸이 넉넉한 화면에서는 셋까지 카드로 보인다. 둘째 · 셋째에 is-near를 붙여 스타일이 고르게 한다.
    peopleHTML = nearby.map((person,index) => presenceCardHTML(state,model,kit,person,index,
      grouped && person.kind !== 'party' && person !== locals[0] ? (locals.indexOf(person) < 3 ? 'is-overflow is-near' : 'is-overflow') : '')).join('');
  }
  const localHeadHTML = renewal && locals.length ? presenceStrip(state,locals) + presenceLocalHead(locals.length) : '';
  // 얼굴 한 줄에서는 카드가 보이지 않으므로 한 명뿐이어도 팝업으로 행동을 연다.
  const localPopHTML = renewal && locals.length ? presenceLocalPopover(state,model,kit,locals) : '';

  const clues = renewal ? [] : collectFieldClues(state);
  const unlockedCount = clues.filter(c => c.unlocked).length;
  // 리뉴얼에서는 주변의 단서를 일지 창의 갈피로 옮겼다(오른쪽 칸에는 두지 않는다).
  const cluesHTML = globalThis.document?.documentElement?.dataset?.visualTheme === 'd3' ? '' : `
    <details class="intel-clues" data-intel-clues${cluesOpenNow() ? ' open' : ''}>
      <summary class="intel-clues-head dossier-mono">
        <span>${themeLabel('FIELD CLUES', '주변의 단서')}</span>
        <span class="intel-clues-count">${unlockedCount} / ${clues.length}</span>
      </summary>
      <div class="intel-clues-list">
        ${clues.map(c => `
          <button type="button" class="intel-clue-btn${c.unlocked ? ' is-open' : ''}" data-act="inspect-clue" data-clue-id="${h(c.id)}" data-clue-code="${h(c.code)}" data-clue-title="${h(c.unlocked ? c.title : '미발견 단서')}" data-clue-desc="${h(c.unlocked ? c.desc : c.hint)}">
            <span class="intel-clue-row">
              <span class="intel-clue-name"><span class="dossier-mono intel-clue-code">${h(c.code)}</span>${h(c.unlocked ? c.title : '미발견 단서')}</span>
              <span class="dossier-mono intel-clue-state">${c.unlocked ? themeLabel('OPEN', '발견') : themeLabel('LOCK', '미발견')}</span>
            </span>
            ${c.unlocked ? `<span class="intel-clue-desc">${h(c.desc)}</span>` : ''}
          </button>
        `).join('')}
      </div>
    </details>
  `;

  return `
    <section class="dossier-panel presence-panel" aria-label="현장 대면 및 단서">
      <div class="dossier-panel-head hatch-strip">
        <span class="dossier-stamp">${themeLabel('[ ↘ PRESENCE // INTEL ]', '곁에 있는 이들')}</span>
        <div class="presence-head-actions">
          ${badgeHTML}
          ${actionButton('MANAGE ›', 'open-panel', '', 'presence-manage-btn dossier-mono', 'data-id="companion" aria-label="동반자 및 만남 관리 열기"', '인연 ›')}
        </div>
      </div>
      ${localHeadHTML}
      <div class="presence-body">
        ${peopleHTML}
        ${cluesHTML}
      </div>
      ${localPopHTML}
    </section>
  `;
}
