// 바깥 마을 던전 화면. 입구 카드(팝업) · 왼쪽 포스터 · 종이 위 규칙 띠와 방 단면 · 종이 아래 던전 행동 띠 · 오른쪽 방 지도.
// 시안: 디자인 캔버스 「바깥 마을 던전」 줄(OD-Gate · OD-Inside · OD-End). 그림은 방 데이터(공기/잠김 · 주머니 수 · 이어진 방)로 그린다.
// 규칙과 수치는 game/outer-dungeons.js의 화면 모델이 정한다. 여기서는 그리기만 한다.
import {dsBadge, dsButton, dsIcon, dsSigil, escapeHTML as h, icon, renderButton} from './shared.js';
import {dsOpenDialog} from './ds/primitives.js';
import {insideOuterDungeon, outerDungeonGateView, outerDungeonView} from '../game/outer-dungeons.js';
import {outerCombatSite} from '../game/outer-dungeon-state.js';
import {cityActions} from '../game/city-exploration.js';
import {expeditionActionPad} from './expedition-action-pad.js';
import {formatWorldClock, worldWeather, worldWeekday} from '../game/world-clock.js';

const WATER_ICON = Object.freeze({air:'bubble', flooded:'wave', sill:'shell'});
const KIND_LABEL = Object.freeze({gate:'어귀', fork:'갈림', boss:'주인', end:'끝자리'});
const ACT_SIGIL = Object.freeze({clue:'clue', rest:'rest', gather:'gather', move:'move'});

export const inOuterDungeon = state => Boolean(insideOuterDungeon(state));
// 리뉴얼(D-3) 결에서는 행동 띠와 방 지도가 어두운 책상 위에 놓인다. 다른 결에서는 종이 표면으로 그려 글자가 읽히게 한다.
// v2.5 C15: D-3에서는 장면 위 표면(stage, 순백 알파 테두리), 그 밖에서는 양피지.
const paperAttr = () => globalThis.document?.documentElement?.dataset?.visualTheme === 'd3' ? ' data-surface="stage"' : ' data-surface="parchment"';

// 게이지 한 줄. 색만으로 알리지 않도록 숫자를 함께 적는다.
function gauge(rule, {size = 'md'} = {}) {
  if (rule.valueLabel) return `<span class="od-rule-value${rule.low ? ' is-low' : ''}" data-rule="${h(rule.id)}">${h(rule.valueLabel)}</span>`;
  const drops = Array.from({length:rule.max}, (_,i) => `<i class="${i < rule.now ? 'is-on' : ''}"></i>`).join('');
  return `<span data-rule="${h(rule.id)}" class="od-gauge od-gauge--${size}${rule.low ? ' is-low' : ''}" role="img" aria-label="${h(rule.meterName || rule.name)} ${h(rule.now)} / ${h(rule.max)}">`
    + `${rule.meterName ? `<span class="od-gauge-label" aria-hidden="true">${h(rule.meterName)}</span>` : ''}<span class="od-gauge-drops" aria-hidden="true">${drops}</span><b>${h(rule.now)}</b><small>/ ${h(rule.max)}</small></span>`;
}

function tideMeter(tide) {
  if (!tide) return '';
  return tide.ebb
    ? `<span class="od-tide" aria-hidden="true"><i style="width:${Math.max(4, Math.min(100, tide.percent))}%"></i></span><b>${h(tide.leftText)}</b><small>남음</small>`
    : `<b>${h(tide.leftText)}</b><small>뒤 썰물</small>`;
}

// ------------------------------------------------------------------ 입구

// 장면 종이 메뉴 줄 맨 앞의 입구 단추. 입구 구역에 서 있을 때만 생긴다.
export function outerDungeonGateButton(state) {
  const view = outerDungeonGateView(state);
  if (!view) return '';
  const title = view.blocked ? view.name+' · '+view.blocked : view.name+' · 입구 카드 열기';
  return renderButton({
    action:'outer-dungeon-open',
    className:'tower-btn secondary linked-action-btn od-gate-open',
    attrs:`data-turn="${h(state.turn)}" data-od="${h(view.id)}" aria-haspopup="dialog" title="${h(title)}"${state.pendingReply ? ' disabled' : ''}`,
    contentHTML:`${icon('stairs-down')}<span>${h(view.name)}</span>`,
  });
}

// 세로 단면: 수면에서 끝자리까지 내려가는 방 사슬. 입구 카드와 방 지도가 함께 쓴다.
function chain(rooms, {compact = false,glyph} = {}) {
  return `<ol class="od-chain${compact ? ' is-compact' : ''}">` + rooms.map(room => {
    const tags = [
      room.kind !== 'hall' && room.kind !== 'air' ? KIND_LABEL[room.kind] : '',
      room.bags ? '주머니 '+room.bagsLeft+' / '+room.bags : '',
      room.gather && room.looked ? (room.gathered ? '오늘 거둠' : '거둘 것 있음') : '',
      room.boss && room.bossSettled ? '지나감' : '',
      room.erased ? '포자로 길 지워짐' : room.thread ? '방울 실' : '',
    ].filter(Boolean);
    const state = [room.here ? '지금 있는 방' : room.reached ? '지나온 방' : '아직 가 보지 않은 방', room.terrain, ...tags].join(', ');
    return `<li class="od-chain-room is-${h(room.water)} is-${h(room.kind)}${room.here ? ' is-here' : ''}${room.reached ? ' is-reached' : ''}${room.erased ? ' is-erased' : ''}${room.fork ? ' is-fork' : ''}" aria-label="${h(room.name)} · ${h(state)}">`
      + `<span class="od-chain-node" aria-hidden="true">${dsIcon(room.kind === 'boss' ? 'target' : glyph || WATER_ICON[room.water], {size:'xs'})}</span>`
      + `<span class="od-chain-name">${h(compact ? room.short : room.name)}</span>`
      + (tags.length ? `<span class="od-chain-tags">${tags.map(tag => `<em>${h(tag)}</em>`).join('')}</span>` : '')
      + '</li>';
  }).join('') + '</ol>';
}

function gateRow(done, label, note) {
  return `<li class="od-gate-row${done ? ' is-done' : ''}">${dsIcon(done ? 'circle-check' : 'lock', {size:'sm'})}<span class="od-gate-row-text"><b>${h(label)}</b>${note ? `<small>${h(note)}</small>` : ''}</span>`
    + dsBadge({label:done ? '갖춤' : '아직', tone:done ? 'success' : 'neutral'}) + '</li>';
}

function gateDialogHTML(view) {
  const rule = view.rule;
  const water=rule.id==='breath';
  const drops={...rule,now:rule.start,low:false};
  const entryChoices=view.entryChoices ?? [{id:view.actionId,label:water ? '내려간다' : '들어간다'}];
  const lines = rule.lines.map(line => `<li class="is-${h(line.tone)}">${h(line.text)}</li>`).join('');
  const tide = view.tide;
  const party=(view.companions ? '일행 '+view.companions+'명과 들어간다' : '혼자 들어간다')
    +(water ? view.companions ? ' · 숨방에서 주머니를 '+view.bagNeed+'개씩 빌려야 한다'
      : ' · 일행이 있으면 한 명마다 주머니를 하나 더 빌려야 한다' : '');
  const debt = view.debt.length
    ? `<p class="od-gate-debt">${dsIcon('alert-triangle', {size:'sm'})}<span>지난번에 채우지 않은 주머니가 있다. ${h(view.debt.map(row => row.name+' '+row.count+'개').join(' · '))}. 그 방의 주머니는 비어 있고, 나올 때 함께 채워 걸 수 있다.</span></p>` : '';
  return `<form method="dialog" class="od-gate-form">
    <header class="ds-modal__header">
      <div class="ds-modal__heading">${dsSigil('move', {size:'sm'})}
        <div class="ds-modal__heading-copy"><span class="ds-modal__kicker">${h(view.gateName)} 아래 · ${h(view.code)}</span><h2 class="ds-modal__title" id="od-gate-title">${h(view.fullName)}</h2></div>
      </div>
      ${dsButton({variant:'icon', size:'sm', icon:'x', ariaLabel:'입구 카드 닫기', attrs:'data-modal-close data-od-close title="닫기"'})}
    </header>
    <div class="ds-modal__body od-gate-body">
      <aside class="od-gate-cut" aria-label="${h(view.name)} 단면">
        <span class="od-gate-surface">${dsIcon(water ? 'wave' : 'stairs-down', {size:'xs'})}${water ? '수면' : '어귀'} · ${h(view.gateName)}</span>
        ${chain(view.rooms,{glyph:water ? undefined : rule.icon})}
      </aside>
      <div class="od-gate-info">
        <p class="od-gate-summary">${h(view.summary)}</p>
        <dl class="od-gate-stats">
          <div><dt>지금 깊이</dt><dd><b>${h(view.base)}</b><small>층 상당 · Lv ${h(view.level)}에 맞춤</small></dd></div>
          <div><dt>방</dt><dd><b>${h(view.roomCount)}</b><small>칸</small></dd></div>
          <div><dt>마주칠 것</dt><dd><b>${h(view.foeCount)}</b><small>일반종</small><b>1</b><small>주인</small></dd></div>
        </dl>
        <section class="od-gate-sect"><h3>들어가는 조건</h3><ul class="od-gate-rows">${gateRow(view.need.done, view.need.label, view.need.done ? '' : view.need.reason)}</ul></section>
        ${view.perks.length ? `<section class="od-gate-sect"><h3>마을에서 한 일</h3><ul class="od-gate-rows">${view.perks.map(perk => gateRow(perk.done, perk.label, perk.effect)).join('')}</ul></section>` : ''}
        <section class="od-gate-sect"><h3>규칙 · ${h(rule.name)}</h3>
          <div class="od-gate-rule">${gauge(drops, {size:'lg'})}${rule.bonus ? dsBadge({label:'빚 없음 +'+rule.bonus, tone:'success'}) : ''}</div>
          <ul class="od-gate-lines">${lines}</ul>
          ${view.status ? dsBadge({label:view.status,tone:view.blocked ? 'warning' : 'info',icon:rule.icon}) : ''}
          ${view.mask==null ? '' : dsBadge({label:view.mask ? '유황 마스크 지님' : '유황 마스크 없음',tone:view.mask ? 'success' : 'neutral',icon:'shield'})}
          ${view.goggles==null ? '' : dsBadge({label:view.goggles ? '소금 눈부심 색안경 지님' : '소금 눈부심 색안경 없음',tone:view.goggles ? 'success' : 'neutral',icon:'eye'})}
          ${view.cedar==null ? '' : dsBadge({label:view.cedar ? '서고 삼나무 제습 목패 지님' : '서고 삼나무 제습 목패 없음',tone:view.cedar ? 'success' : 'neutral',icon:'leaf'})}
          ${view.coat==null ? '' : dsBadge({label:view.coat ? '납실 안감 외투 지님' : '납실 안감 외투 없음',tone:view.coat ? 'success' : 'neutral',icon:'shield'})}
          ${tide ? `<p class="od-gate-tide"><span class="od-gate-tide-now">${dsIcon(tide.ebb ? 'moon' : 'wave', {size:'sm'})}<b>${h(tide.label)}</b>${tideMeter(tide)}</span><small>${h(tide.note)}</small></p>` : ''}
        </section>
        ${debt}
      </div>
    </div>
    <footer class="ds-modal__footer od-gate-foot">
      <span class="od-gate-party">${dsIcon('users', {size:'sm'})}${h(party)}</span>
      <div class="ds-btn-group" data-layout="hug" data-align="end">
        ${dsButton({label:'가방 확인', variant:'secondary', size:'md', icon:'package', attrs:'data-od-bag'})}
        ${entryChoices.map((choice,i)=>dsButton({label:choice.label+' · '+view.minutes+'분',variant:i===0 ? 'primary' : 'secondary',size:'md',
          icon:i===0 ? 'stairs-down' : 'sword',type:'submit',disabled:Boolean(view.blocked),
          attrs:`data-od-enter="${h(choice.id)}"`+(view.blocked ? ` title="${h(view.blocked)}"` : '')})).join('')}
      </div>
    </footer>
  </form>`;
}

// 입구 카드를 띄운다. 「내려간다」면 {kind:'enter', id}, 「가방 확인」이면 {kind:'bag'}, 닫으면 undefined.
export function chooseOuterDungeonEntry(button, state) {
  const doc = button.ownerDocument;
  const view = outerDungeonGateView(state);
  if (!view || state.pendingReply || doc.querySelector('dialog.od-gate')) return Promise.resolve(undefined);
  const modal = doc.createElement('dialog');
  modal.className = 'ds-modal ds-modal--lg od-gate';
  modal.dataset.odTone = view.tone;
  modal.setAttribute('aria-labelledby', 'od-gate-title');
  modal.innerHTML = gateDialogHTML(view);
  const form = modal.querySelector('form');
  return new Promise(resolve => {
    let chosen;
    form.querySelector('[data-od-close]').addEventListener('click', () => modal.close());
    form.querySelector('[data-od-bag]').addEventListener('click', () => { chosen = {kind:'bag'}; modal.close(); });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const enter=event.submitter ?? form.querySelector('[data-od-enter]');
      if (!modal.open || enter.disabled) return;
      enter.disabled = true;
      chosen={kind:'enter',id:enter.dataset.odEnter};
      modal.close();
    });
    modal.addEventListener('keydown', event => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    doc.body.append(modal);
    // v2.4: DS 대화상자 제어기 — 고르지 않고 닫으면 연 단추로 포커스가 돌아간다.
    dsOpenDialog(modal, {opener: button, restoreFocus: () => !chosen, onClose: () => { modal.remove(); resolve(chosen); }});
  });
}

// ------------------------------------------------------------------ 던전 안

// 왼쪽 위 포스터: 탑 층 포스터처럼 큰 숫자로 몇 번째 방인지 보인다.
export function outerDungeonPoster(state) {
  const view = outerDungeonView(state);
  if (!view) return '';
  const room = view.room;
  const clock = formatWorldClock(state).replace(' · ', ' ('+worldWeekday(state)+') · ');
  const tag = KIND_LABEL[room.kind] || room.waterLabel;
  return `<section class="scene-poster is-floor od-poster" data-od-tone="${h(view.tone)}" aria-label="지금 있는 곳">
    <div class="scene-poster-num"><span class="scene-poster-floor">${h(view.step)}</span><span class="scene-poster-side"><span class="od-poster-of">/ ${h(view.steps)}번째 방</span><span class="scene-poster-tag">${h(tag)}</span></span></div>
    <div class="scene-poster-rule" aria-hidden="true"></div>
    <h2 class="scene-poster-title">${h(view.name)} <span class="scene-poster-place">${h(room.name)}</span></h2>
    ${view.end ? '' : `<p class="scene-poster-desc">${h(room.arrive)}</p>`}
    <p class="scene-poster-meta">${h(clock)} · ${h(worldWeather(state).label)}</p>
  </section>`;
}

// 방 단면: 천장의 공기, 수면, 벽 고리의 주머니, 양쪽으로 이어진 방. 방마다 그림을 따로 두지 않고 데이터로 그린다.
function roomCut(view) {
  const room = view.room;
  const back = view.actions.filter(row => row.move && !row.move.forward).map(row => row.target);
  const next = view.actions.filter(row => row.move?.forward).map(row => row.target);
  const line=view.steam?.lined ? `<span class="od-cut-spot">${dsIcon('link',{size:'xs'})}높이 맨 안내줄</span>` : '';
  const hooks = room.bags
    ? `<span class="od-cut-hooks" aria-hidden="true">${Array.from({length:room.bags}, (_,i) => `<i class="${i < room.bagsLeft ? 'is-full' : 'is-empty'}">${dsIcon('pouch', {size:'sm'})}</i>`).join('')}</span>` : '';
  const spot = room.gather && room.looked ? `<span class="od-cut-spot${room.gather.done ? ' is-done' : ''}">${dsIcon('diamond', {size:'xs'})}${h(room.gather.spot)}</span>` : '';
  const boss = room.boss && !room.boss.settled ? `<span class="od-cut-boss">${dsIcon('shell', {size:'md'})}${h(room.boss.name)}</span>` : '';
  const alt = [room.name, room.waterLabel, view.steam?.obscured ? '김에 가려 앞이 보이지 않음' : view.steam?.lined ? '높이 맨 안내줄' : '', room.bags ? '공기주머니 '+room.bagsLeft+'개 남음' : '', back.length ? '돌아가는 쪽 '+[...new Set(back)].join(', ') : '', next.length ? '내려가는 쪽 '+[...new Set(next)].join(', ') : ''].filter(Boolean).join('. ');
  return `<div class="od-cut ${view.rule.id==='breath' ? 'is-'+h(room.water) : 'is-mainland'}${view.steam?.obscured ? ' is-steamed' : ''}" role="img" aria-label="${h(alt)}">
    <span class="od-cut-way is-back" aria-hidden="true">${back.length ? dsIcon('chevron-left', {size:'xs'})+h([...new Set(back)].join(' · ')) : ''}</span>
    <span class="od-cut-mid" aria-hidden="true">${hooks}${boss}${spot}${line}${view.leafGuide ? `<span class="od-cut-spot">${dsIcon('leaf',{size:'xs'})}누운 잎 · ${h(view.leafGuide)}</span>` : ''}</span>
    <span class="od-cut-way is-next" aria-hidden="true">${next.length ? h([...new Set(next)].join(' · '))+dsIcon('chevron-right', {size:'xs'}) : ''}</span>
  </div>`;
}

function endPanel(view) {
  const {end,room} = view;
  const loot = end.loot.map(row => dsBadge({label:row.name+(row.quantity > 1 ? ' ×'+row.quantity : ''),tone:'neutral',icon:row.icon})).join('');
  const flute = dsBadge({label:end.keepsake.name,tone:'accent',icon:'shell'});
  const cargo = end.cargo ? dsBadge({label:end.cargo,tone:'warning',icon:'book'}) : '';
  const deeds = end.deeds.map(deed => `<li>${h(deed)}</li>`).join('');
  return `<section class="od-end" aria-label="${h(room.name)}">
    <figure class="od-end-figure">
      <img src="${h(end.image)}" alt="${h(end.imageAlt)}" width="1440" height="480" decoding="async">
      <figcaption>${h(end.scene)}</figcaption>
    </figure>
    <div class="od-end-record">
      <section class="od-end-carry" aria-label="가지고 올라가는 것">
        <h3>가지고 올라가는 것</h3>
        <div class="od-end-loot">${loot}${flute}${cargo}${end.keepsake.received ? '' : `<small>${view.rule.id==='breath' ? '물 위에서 상군 잠녀에게 받는다' : '마을로 돌아갈 때 받는다'}</small>`}</div>
        ${deeds ? `<div class="od-end-deeds"><strong>단골 표식 · 한 일</strong><ul>${deeds}</ul></div>` : ''}
      </section>
      ${end.chronicle ? `<aside class="od-end-note"><h3>${dsIcon('book',{size:'sm'})}연대기에 한 줄</h3><p>${h(end.chronicle)}</p></aside>` : ''}
    </div>
  </section>`;
}

// 방 단면은 접어 둔다: 「방 단면」 한 줄(이름표 + 방 상태 배지)만 종이를 차지하고, 누르면 단면 그림이 펼쳐진다.
// 읽는 종이를 넓게 쓰려는 것(12월 20일). 펼친 상태는 화면을 다시 그려도 남는다.
let roomCutOpen = false;
globalThis.document?.addEventListener?.('toggle', event => {
  if (event.target?.matches?.('details.od-room')) roomCutOpen = event.target.open;
}, true);

// 장면 종이 맨 위: 규칙 띠와 방 단면. 종이 위에 놓이므로 종이 표면 색을 쓴다.
export function outerDungeonStrip(state) {
  const view = outerDungeonView(state);
  if (!view) return '';
  const room = view.room;
  const tide = view.tide;
  const badges = [
    dsBadge({label:room.waterLabel,tone:'info',icon:view.rule.id==='breath' ? WATER_ICON[room.water] : view.rule.icon}),
    room.bags ? dsBadge({label:'주머니 '+room.bagsLeft+' / '+room.bags,tone:'neutral'}) : '',
    view.anchored==null ? '' : dsBadge({label:view.anchored ? '매듭 고정' : '매듭을 걸지 않음',tone:view.anchored ? 'success' : 'warning'}),
    view.steam?.obscured ? dsBadge({label:'김에 가림 · 줄 필요',tone:'warning',icon:'mist'})
      : view.steam?.lined ? dsBadge({label:'안내줄 설치',tone:'success',icon:'link'}) : '',
    view.mask==null ? '' : dsBadge({label:view.mask ? '유황 마스크 지님' : '유황 마스크 없음',tone:view.mask ? 'success' : 'neutral',icon:'shield'}),
    view.goggles==null ? '' : dsBadge({label:view.goggles ? '색안경 지님' : '색안경 없음',tone:view.goggles ? 'success' : 'neutral',icon:'eye'}),
    view.notary==null ? '' : dsBadge({label:view.notary ? '공증인 동행' : '공증인과 떨어짐',tone:view.notary ? 'success' : 'warning',icon:'key'}),
    view.cedar ? dsBadge({label:'삼나무 제습 목패',tone:'success',icon:'leaf'}) : '',
    view.archiveWet ? dsBadge({label:'젖은 책과 기록',tone:'warning',icon:'book'}) : '',
    view.coat ? dsBadge({label:'납실 안감 외투',tone:'success',icon:'shield'}) : '',
    view.spore?.thread ? dsBadge({label:'방울 실 · 길 남음',tone:'success',icon:'bell'})
      : view.spore?.erased ? dsBadge({label:'포자로 길 지워짐',tone:'warning',icon:'mist'}) : '',
    view.clockwork==null ? '' : dsBadge({label:view.clockwork ? '태엽 장치 열림' : '태엽 장치 닫힘',tone:view.clockwork ? 'success' : 'warning',icon:'key'}),
    view.birdWarning ? dsBadge({label:view.birdWarning+' · 맹수 경보',tone:'warning',icon:'eye'}) : '',
    view.roundChange ? dsBadge({label:view.roundChange.rounds===1
      ? (view.roundChange.withdraws ? '이번 라운드 뒤 어귀로 철수' : '이번 라운드 '+view.roundChange.label)
      : view.roundChange.rounds+'라운드 뒤 '+view.roundChange.label,tone:'info'})
      : dsBadge({label:room.looked ? '살핀 방' : '아직 살피지 않음',tone:room.looked ? 'success' : 'neutral'}),
  ].join('');
  return `<section class="od-strip" data-surface="parchment" data-od-tone="${h(view.tone)}" aria-label="${h(view.name)}의 규칙과 지금 방">
    <div class="od-rule">
      <div class="od-rule-main"><span class="od-rule-name">${view.rule.id==='breath' ? '' : dsIcon(view.rule.icon,{size:'sm'})}${h(view.rule.name)}</span>${gauge(view.rule)}</div>
      ${view.rule.id==='breath' ? `<dl class="od-rule-kv"><dt>빌린 주머니</dt><dd>${dsIcon('pouch', {size:'sm'})}<b>${h(view.borrowed.count)}</b>${view.borrowed.count ? `<small>갚는 데 ${h(view.borrowed.minutes)}분</small>` : '<small>빚 없음</small>'}</dd></dl>` : ''}
      ${view.status ? `<dl class="od-rule-kv"><dt>지금 조건</dt><dd><small>${h(view.status)}</small></dd></dl>` : ''}
      ${tide ? `<dl class="od-rule-kv${tide.ebb ? ' is-ebb' : ''}" title="${h(tide.note)}"><dt>${h(tide.label)}</dt><dd>${tideMeter(tide)}</dd></dl>` : ''}
      <dl class="od-rule-kv"><dt>지금 깊이</dt><dd><b>${h(view.base)}</b><small>층 상당</small></dd></dl>
    </div>
    ${view.end ? endPanel(view) : `<details class="od-room"${roomCutOpen ? ' open' : ''}>
      <summary class="od-room-cap"><span class="od-room-cap-label">방 단면</span><span class="od-room-cap-rule" aria-hidden="true"></span>${badges}<span class="od-room-cap-toggle" aria-hidden="true">${dsIcon('chevron-down', {size:'xs'})}</span></summary>
      ${roomCut(view)}
    </details>`}
  </section>`;
}

// 막힌 행동은 응답을 기다리는 동안의 잠금이 풀려도 다시 켜지지 않게 표시해 둔다(data-activity-locked).
const lockAttr = (row, pending) => row.blocked ? ' disabled data-activity-locked' : pending ? ' disabled' : '';

function actionCard(row, turn, pending) {
  const off = lockAttr(row, pending);
  const title = row.blocked ? ` title="${h(row.blocked)}"` : '';
  const text = row.label.replace(/\s*\([^)]*\)\s*$/u, '');
  const meta = [];
  if (row.bag) meta.push(dsBadge({label:'숨 +'+row.bag.gain, tone:'info'}), dsBadge({label:'남은 '+row.bag.left, tone:'neutral'}));
  else if (row.verb === 'look') meta.push(dsBadge({label:row.minutes+'분', tone:'neutral'}), dsBadge({label:'처음 +25 XP', tone:'accent'}));
  else meta.push(dsBadge({label:row.minutes+'분', tone:'neutral'}));
  if (row.ruleCost) meta.push(dsBadge({label:row.ruleCost,tone:'info'}));
  return `<button type="button" class="od-card" data-act="discover-city" data-id="${h(row.id)}" data-turn="${h(turn)}"${title}${off}>`
    + (row.kind === 'combat' ? dsIcon('sword', {size:'md'}) : dsSigil(ACT_SIGIL[row.kind] || 'clue', {size:'md'}))
    + `<span class="od-card-body"><b>${h(text)}</b><span class="od-card-meta">${meta.join('')}</span>${row.blocked ? `<small class="od-card-why">${h(row.blocked)}</small>` : ''}</span></button>`;
}

function moveButton(row, turn, pending, rule) {
  const move = row.move;
  const off = lockAttr(row, pending);
  const title = row.blocked ? ` title="${h(row.blocked)}"` : move.note ? ` title="${h(move.note)}"` : '';
  const glyph=rule.id==='breath' ? WATER_ICON[move.water] : rule.icon;
  const way = row.label.replace(/\s*\([^)]*\)\s*$/u, '');
  return `<button type="button" class="od-move${move.forward ? ' is-forward' : ' is-back'}${move.empties ? ' is-last-breath' : ''}" data-act="discover-city" data-id="${h(row.id)}" data-turn="${h(turn)}"${title}${off}>`
    + `<span class="od-move-cost">${dsIcon(glyph, {size:'xs'})}${h(move.summary)}${move.empties ? '<em>어귀로 돌아간다</em>' : move.alert ? `<em>${h(move.alert)}</em>` : ''}</span>`
    + `<span class="od-move-to">${dsIcon(move.forward ? 'stairs-down' : 'arrow-back-up', {size:'sm'})}<span>${h(way)}</span></span>`
    + (row.blocked ? `<small class="od-move-why">${h(row.blocked)}</small>` : '') + '</button>';
}

// 어귀와 끝자리의 귀환. 빌린 주머니가 있으면 「숨방의 빚」 띠로 두 길을 나란히 보인다.
function leaveBand(view, turn, pending) {
  const repay = view.actions.find(row => row.verb === 'leave-repay');
  const plain = view.actions.find(row => row.verb === 'leave');
  if (!plain) return '';
  const button = (row,variant,label,glyph) => dsButton({label,variant,size:'md',icon:glyph,action:'discover-city',id:row.id,
    attrs:`data-turn="${h(turn)}"${lockAttr(row,pending)}`+(row.blocked ? ` title="${h(row.blocked)}"` : '')});
  if (!repay) return `<div class="od-leave">${button(plain,'secondary',plain.label,'arrow-back-up')}${plain.blocked ? `<small>${h(plain.blocked)}</small>` : ''}</div>`;
  const owed = view.owed;
  return `<div class="od-debt" title="빌린 주머니만큼 채워 걸고 올라가는 것이 이 마을의 풍습이다">
    <p class="od-debt-head"><b>숨방의 빚</b><span class="od-debt-count">${h(owed.total)}</span><span class="od-debt-bags" aria-hidden="true">${Array.from({length:owed.total}, () => dsIcon('pouch', {size:'sm'})).join('')}</span><span class="od-debt-rooms">${h(owed.rooms.map(row => row.name+' '+row.count).join(' · '))}</span></p>
    <ul class="od-debt-ends">
      <li class="is-plus">${dsIcon('circle-check', {size:'xs'})}채워 걸면 빚 없음 · 불턱의 대접 · 다음에 숨 +${h(owed.creditGain)}</li>
      <li class="is-minus">${dsIcon('alert-triangle', {size:'xs'})}그냥 올라가면 다음에 그 방 주머니가 비어 있다</li>
    </ul>
    <div class="ds-btn-group od-debt-actions" data-layout="hug" data-align="end">${button(plain, 'secondary', plain.label, 'arrow-back-up')}${button(repay, 'primary', repay.label, 'pouch')}</div>
  </div>`;
}

// 종이 아래 던전 행동 띠: 문양 카드(살피기 · 규칙 행동 · 채집)와 이동 단추, 어귀 · 끝자리에서는 귀환.
export function outerDungeonDock(state) {
  const view = outerDungeonView(state);
  if (!view) return '';
  const pending = Boolean(state.pendingReply);
  if (outerCombatSite(state)) {
    const available=cityActions(pending ? {...state,pendingReply:undefined} : state);
    const fieldIds=new Set(view.actions.map(row=>row.id));
    const combat=available.filter(row=>!fieldIds.has(row.id));
    return (combat.length ? expeditionActionPad(state,combat,'discover-city') : '')
      +(view.actions.length ? `<div class="od-cards">${view.actions.map(row=>actionCard(row,state.turn,pending)).join('')}</div>` : '');
  }
  const cards = view.actions.filter(row => !row.move && !row.leave);
  const moves = view.actions.filter(row => row.move);
  const count = view.actions.length;
  const leave = leaveBand(view, state.turn, pending);
  const roomActions = `<div class="od-dock-body">
      ${cards.length ? `<div class="od-cards">${cards.map(row => actionCard(row, state.turn, pending)).join('')}</div>` : ''}
      <div class="od-moves" role="group" aria-label="방 이동">${moves.map(row => moveButton(row, state.turn, pending, view.rule)).join('')}</div>
    </div>`;
  if (view.end) return `<section class="od-dock is-end"${paperAttr()} data-od-tone="${h(view.tone)}" aria-label="끝자리에서 돌아가기">
    ${leave}
    <details class="od-end-route"${view.cleared && !view.end.choiceRequired ? '' : ' open'}>
      <summary>${view.end.choiceRequired ? h(view.end.choiceHint || '기록 상자에서 할 일') : view.cleared ? '끝자리 행동' : '끝자리 기록과 방 이동'}</summary>
      ${roomActions}
    </details>
  </section>`;
  return `<section class="od-dock"${paperAttr()} data-od-tone="${h(view.tone)}" aria-label="던전 행동">
    <header class="od-dock-head"><b>던전 행동</b><span class="od-dock-count">${h(count)}</span><span class="od-dock-where">${h(view.name)} · ${h(view.room.name)}</span></header>
    ${roomActions}
    ${leave}
  </section>`;
}

// 오른쪽 칸: 지도 대신 방 지도. 수면에서 아래로 내려가는 사슬과 지금까지의 기록.
export function outerDungeonMapPanel(state) {
  const view = outerDungeonView(state);
  if (!view) return '';
  const reached = view.rooms.filter(room => room.reached).length;
  const water=view.rule.id==='breath';
  return `<section class="dossier-panel pathway-panel od-map"${paperAttr()} data-od-tone="${h(view.tone)}" aria-label="방 지도">
    <header class="od-map-head"><h3>방 지도</h3><span class="od-map-name">${h(view.fullName)}</span><span class="od-map-step"><b>${h(view.step)}</b> / ${h(view.steps)}</span></header>
    <div class="od-map-body">
      <span class="od-map-surface">${dsIcon(water ? 'wave' : 'stairs-down', {size:'xs'})}${water ? '수면' : '어귀'}</span>
      ${chain(view.rooms,{compact:true,glyph:water ? undefined : view.rule.icon})}
    </div>
    <ul class="od-map-legend" aria-hidden="true"><li class="is-here">지금</li><li class="is-reached">지나온 방</li>${water ? `<li>${dsIcon('bubble', {size:'xs'})}숨방</li><li>${dsIcon('wave', {size:'xs'})}잠긴 방</li>` : ''}</ul>
    <dl class="od-map-log">
      ${view.cleared ? `<div><dt>공략 기록</dt><dd>${dsBadge({label:'끝자리 도달',tone:'success'})}</dd></div>` : ''}
      <div><dt>발을 들인 방</dt><dd><b>${h(reached)}</b> / ${h(view.rooms.length)}</dd></div>
      <div><dt>살핀 방</dt><dd><b>${h(view.lookedCount)}</b> / ${h(view.rooms.length)}</dd></div>
      <div><dt>오늘 거둔 자리</dt><dd><b>${h(view.gatherToday)}</b></dd></div>
      <div><dt>들어간 횟수</dt><dd><b>${h(view.entered)}</b></dd></div>
    </dl>
  </section>`;
}
