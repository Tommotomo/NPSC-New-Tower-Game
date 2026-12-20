import {manaSlotMeter} from './mana-slots.js';
// 등반자 수첩(리뉴얼): 화면 전체를 쓰는 책. 현재 펼친 쪽만 그린다.
// 쪽을 넘겨도 저장 기록은 바뀌지 않는다. 행동 단추는 기존 처리기(data-act)를 그대로 쓴다.
import {dsIcon, escapeHTML as h} from './shared.js';
import {statusData, hudStatusData} from './status-data.js';
import {operatorPortrait} from './tactical-intel.js';
import {localNpcPortrait, npcPortraitUrl} from '../game/portraits.js';
import {partyPerson} from '../game/party.js';
import {fieldView,fieldQuestView} from '../game/field-kit.js';
import {equipmentPanel} from './equipment.js';
import {moneyParts} from '../game/currency.js';
import {statGrowthView} from '../game/stat-growth.js';
import {statEffectRows} from '../game/stat-effects.js';
import {combatDamageProfile} from '../game/expedition-combat.js';
import {npcEffectiveStats, npcProgress} from '../game/npc-progression.js';
import {companionHealth} from '../game/party-health.js';
import {bookPageTwo, plainText} from './climber-book-growth.js';
import {bookPageThree} from './climber-book-bonds.js';
import {bookPageFour} from './climber-book-mail.js';
import {mailHasDue} from '../game/mail.js';
import {residenceDiaryView} from './residence-diary.js';
import {BOOK_TABS, bookTab, residenceDue} from './climber-book-tabs.js';

export {BOOK_TABS, bookTab};

const STAT_KO = {STR:'근력', DEX:'민첩', INT:'지능', VIT:'체력', WIS:'지혜', LUK:'행운'};
export const STAT_TIERS = [15, 30, 50, 80];
const BACK = dsIcon('chevron-left', {size: 'sm'});
export const ARROW = dsIcon('arrow-right', {size: 'xs'});

export function bookMeter(label, current, max, tone) {
  const pct = max ? Math.max(0, Math.min(100, current / max * 100)) : 0;
  return `<div class="cb-meter" data-tone="${h(tone)}"><div class="cb-meter-top"><span>${h(label)}</span><span><b>${h(current)}</b><i> / ${h(max)}</i></span></div><div class="cb-bar"><i style="width:${pct.toFixed(1)}%"></i></div></div>`;
}

/** 레벨은 1~200. 숫자 자리는 세 자리 폭으로 고정해서 자릿수가 달라도 옆 칸이 움직이지 않는다. */
export function bookLevel(career, {note = ''} = {}) {
  const need = Math.max(0, (career.nextXp || 0) - (career.xp || 0));
  const pct = career.nextXp ? Math.max(0, Math.min(100, career.xp / career.nextXp * 100)) : 100;
  return `<div class="cb-level">
    <span class="cb-level-num"><i>Lv</i><b data-d3-track="book-level">${h(career.level)}</b></span>
    <span class="cb-level-xp"><span class="cb-meter-top"><span>원정 경험치</span><span>${career.nextXp ? `<b>${h(career.xp)}</b><i> / ${h(career.nextXp)}</i>` : '<b>최고</b>'}</span></span><span class="cb-bar" data-tone="xp"><i style="width:${pct.toFixed(1)}%"></i></span></span>
  </div>
  <p class="cb-level-note">${career.nextXp ? `다음 레벨까지 ${h(need)}` : '최고 레벨'}${note ? ' · ' + h(note) : ''}</p>`;
}

export function stageNote(career) {
  return career.nextLevel && career.nextLevel > career.level ? `다음 전직 단계 Lv.${career.nextLevel}까지 ${career.nextLevel - career.level}레벨` : '';
}

// 인물 뒤의 궤도: 기울기가 다른 타원 셋이 아주 느리게 흔들리고, 작은 원들이 서로 다른 속도와 방향으로 돈다.
function orbits() {
  const ring = (i, rx, ry, tilt, stroke, dots) => {
    const d = `M ${310 - rx} 310 a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
    const marks = dots.map(([r, fill, dur, off, rev]) =>
      `<circle r="${r}" fill="${fill}"><animateMotion dur="${dur}s" begin="-${off}s" repeatCount="indefinite" calcMode="linear"${rev ? ' keyPoints="1;0" keyTimes="0;1"' : ''}><mpath href="#cb-orb${i}"/></animateMotion></circle>`).join('');
    return `<g class="cb-orb cb-orb${i}"><g transform="rotate(${tilt} 310 310)"><path id="cb-orb${i}" d="${d}" fill="none" stroke="${stroke}" stroke-width="1"/>${marks}</g></g>`;
  };
  return `<svg class="cb-orbits" data-ds-svg="artwork" viewBox="0 0 620 620" aria-hidden="true">${
    ring(1, 290, 96, -12, 'rgba(var(--d3-em-rgb,255,110,32),.7)', [[9, 'var(--d3-em,#FF6E20)', 150, 26, false]])}${
    ring(2, 276, 78, 14, 'rgba(239,230,214,.46)', [[6, '#EFE6D6', 210, 58, true], [3.5, '#EFE6D6', 210, 160, true]])}${
    ring(3, 214, 168, -30, 'rgba(239,230,214,.22)', [[4.5, 'rgba(239,230,214,.7)', 260, 100, false]])}</svg>`;
}

// 왼쪽 아래 구석: 화면보다 훨씬 큰 원의 한 자락. 작은 원 하나가 그 선을 따라 지나간다.
function cornerArc() {
  const cx = -200, cy = 1120, r = 620;
  const at = deg => [cx + r * Math.cos(deg * Math.PI / 180), cy + r * Math.sin(deg * Math.PI / 180)];
  const [x0, y0] = at(-92), [x1, y1] = at(-4);
  return `<svg class="cb-corner" data-ds-svg="artwork" viewBox="0 0 1400 900" preserveAspectRatio="xMinYMax meet" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="1"/><path id="cb-corner-path" d="M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}" fill="none"/><circle r="3.5" fill="rgba(255,255,255,.5)"><animateMotion dur="84s" begin="-30s" repeatCount="indefinite" calcMode="linear"><mpath href="#cb-corner-path"/></animateMotion></circle></svg>`;
}

function gearTotals(equipment) {
  const sum = {};
  for (const slot of equipment) {
    for (const source of [slot.item?.baseStats, slot.item?.enhancement?.stats]) {
      for (const [code, amount] of Object.entries(source || {})) if (Number.isFinite(amount)) sum[code] = (sum[code] || 0) + amount;
    }
  }
  return Object.entries(sum).filter(([, v]) => v).sort((a, b) => b[1] - a[1]).map(([code, v]) => `${STAT_KO[code] || code} ${v > 0 ? '+' : ''}${v}`).join(' · ');
}

function effectRows(model) {
  const lines = [...(model.effects || []), ...(model.affinityPerks?.activeSummaryLines || [])];
  const rows = lines.map(line => {
    const [head, ...rest] = String(line).split(' · ');
    return `<li><b>${h(head)}</b>${h(plainText(rest.join(' · ')))}</li>`;
  });
  if (model.place?.environment) rows.push(`<li><b>${h(model.place.environment)}</b>${h(model.place.location || '')}의 환경</li>`);
  return rows;
}

// ---------------------------------------------------------------- Ⅰ 능력 · 장비
function gearWearerSwitcher(model, activeWearer) {
  const companions = model.companionEquipment || [];
  if (!companions.length) return '';
  const playerCount = model.equipment.filter(slot => Boolean(slot.item)).length;
  const chips = [
    `<button type="button" class="ds-chip ds-chip--sm cb-gear-chip" data-act="book-gear-wearer" data-id="" aria-pressed="${!activeWearer}"><span>등반자</span><b class="ds-chip__count dossier-mono">${playerCount}/${model.equipment.length}</b></button>`,
    ...companions.map(entry => {
      const pressed = activeWearer === entry.name;
      const status = !entry.travelling
        ? `보관 ${entry.equippedCount}`
        : entry.canEquip
          ? `${entry.equippedCount}/${entry.slots.length}`
          : `${entry.score}/${entry.minScore}`;
      return `<button type="button" class="ds-chip ds-chip--sm cb-gear-chip${!entry.canEquip ? ' is-locked' : ''}" data-act="book-gear-wearer" data-id="${h(entry.name)}" aria-pressed="${pressed}" title="${h(entry.canEquip ? entry.name + ' 착용 장비' : entry.reason)}"><span>${h(entry.name)}</span><b class="ds-chip__count dossier-mono">${h(status)}</b></button>`;
    }),
  ].join('');
  return `<div class="ds-chip-group cb-gear-switch" role="group" aria-label="장비 착용자 전환">${chips}</div>`;
}

function companionGearMeta(state, entry) {
  const eff = npcEffectiveStats(state, entry.name);
  const progress = npcProgress(state, entry.name);
  const health = companionHealth(state, entry.name);
  const roleLabel = entry.summary?.plan?.roleLabel || '';
  const statLine = Object.entries(STAT_KO)
    .map(([code, label]) => {
      const eq = eff.equip?.[code] || 0;
      return `<span>${h(label)} <b>${h(eff.stats[code])}</b>${eq > 0 ? `<em class="dossier-mono">+${eq}</em>` : ''}</span>`;
    }).join('');
  const metaParts = [
    progress && `Lv.${progress.level}`,
    roleLabel,
    health && `HP ${health.current}/${health.maximum}`,
    `${entry.scoreLabel} ${entry.score}/100`,
  ].filter(Boolean).join(' · ');
  return `<div class="cb-gear-ally-meta">
    <p class="cb-gear-ally-head"><strong>${h(entry.name)}</strong><span class="dossier-mono">${h(metaParts)}</span></p>
    <div class="cb-gear-ally-stats">${statLine}</div>
  </div>`;
}

function pageOne(state, model, gearWearer = null) {
  const career = model.career;
  const fields = new Map(model.identity.fields.map(([id, , value]) => [id, value]));
  const lineage = [career.job?.name, career.branch?.name].filter(Boolean).join(' › ');
  const kicker = [career.title || career.branch?.name || career.job?.name || '견습 등반자', lineage].filter(Boolean).join(' · ');
  const tags = [model.identity.gender, fields.get('bio'), fields.get('rank') && fields.get('rank') + '급'].filter(Boolean)
    .map(text => `<span class="ds-badge ds-badge--status cb-tag" data-tone="neutral">${h(text)}</span>`).join('');
  const effects = new Map(statEffectRows(state, career.training?.stat || null).map(row => [row.key, row]));
  const scores = model.attributes.map(([, , score]) => Number.isFinite(score) ? score : 0);
  const top = Math.max(...scores), total = scores.reduce((a, b) => a + b, 0);
  const stats = model.attributes.map(([code, label, score]) => {
    const value = Number.isFinite(score) ? score : 0, next = effects.get(code)?.next;
    const pips = STAT_TIERS.map(tier => `<i class="cb-dia${value >= tier ? ' is-on' : ''}" title="구간 ${tier}"></i>`).join('');
    return `<li class="cb-stat${value === top ? ' is-top' : ''}"><span class="cb-stat-name">${h(label)}</span><span class="cb-stat-pips" aria-label="도달한 구간">${pips}</span><span class="cb-stat-next">${next ? `다음 구간 ${h(next)}까지 ${h(next - value)}` : '최고 구간'}</span><b class="cb-stat-val">${h(score ?? '–')}</b></li>`;
  }).join('');
  const damage = combatDamageProfile(state);
  const best = Math.max(...damage.map(mode => mode.damage));
  const attacks = damage.map(mode => `<span class="cb-atk${mode.damage === best ? ' is-top' : ''}"><i>${h(mode.label)}</i><b>${h(mode.damage)}</b></span>`).join('');
  const points = statGrowthView(state).available;
  const ability = fields.get('ability');
  const quote = String(model.skills || '').split(/\n+/)[0].split(/(?<=[.。!?])\s/)[0].trim();
  const activeCompanion = gearWearer ? (model.companionEquipment || []).find(entry => entry.name === gearWearer) || null : null;
  let stripMain = quote ? quote.replace(/[.。]$/u, '') : '';
  let stripSub = ability ? `이능 · ${ability}` : '';
  if (activeCompanion) {
    const comp = partyPerson(activeCompanion.name, state);
    const rawNote = String(comp?.progression?.note || comp?.summary || comp?.craft || comp?.role || '').trim();
    const firstSent = rawNote.split(/\n+/)[0].split(/(?<=[.。!?])\s/)[0].trim().replace(/[.。]$/u, '');
    stripMain = firstSent || comp?.profile?.title || comp?.role || activeCompanion.name;
    const roleLabel = activeCompanion.summary?.plan?.roleLabel || '';
    const subParts = [activeCompanion.name, comp?.profile?.title || comp?.role, roleLabel]
      .filter((v, i, arr) => Boolean(v) && arr.indexOf(v) === i);
    stripSub = subParts.join(' · ');
  }
  const switcher = gearWearerSwitcher(model, activeCompanion?.name || null);
  const totals = gearTotals(model.equipment);
  const rows = effectRows(model);
  const rightGear = activeCompanion
    ? `${switcher}${companionGearMeta(state, activeCompanion)}<div class="cb-gear">${equipmentPanel(activeCompanion.slots, model.fieldRevision, state.pendingReply, {
        person: activeCompanion.name,
        title: `${activeCompanion.name} 착용 장비`,
        canEquip: activeCompanion.canEquip,
        lockReason: activeCompanion.reason,
        summary: activeCompanion.summary,
        detailPrefix: `cb-ceq-${activeCompanion.name}`,
      })}</div>`
    : `${switcher}<div class="cb-gear">${equipmentPanel(model.equipment, model.fieldRevision, state.pendingReply)}</div>
      ${totals ? `<p class="cb-gear-sum"><span>장비로 얻는 능력</span><b>${h(totals)}</b></p>` : ''}
      ${rows.length ? `<aside class="cb-kraft" aria-label="지금 걸린 효과"><h3>지금 걸린 효과</h3><ul>${rows.join('')}</ul></aside>` : ''}`;
  return `<section class="cb-col cb-left" aria-label="등반자 능력">
      <p class="cb-kicker"><i class="cb-star">✦</i>${h(kicker)}</p>
      <h2 class="cb-name">${h(model.identity.name)}</h2>
      <div class="cb-tags">${tags}</div>
      ${bookLevel(career, {note: stageNote(career)})}
      <div class="cb-meters">${model.vitals.map(v => (v.key==='mp' && manaSlotMeter(state,{className:'cb-meter'})) || bookMeter(v.label, v.current, v.max, v.key)).join('')}</div>
      <div class="cb-sec"><h3>능력</h3><span class="cb-en">Parameter</span><span class="cb-cnt">합계 <b>${h(total)}</b></span></div>
      <ul class="cb-stats">${stats}</ul>
      <div class="cb-atks">${attacks}</div>
      <button type="button" class="cb-jump${points > 0 ? ' has-points' : ''}" data-act="status-tab" data-id="job"><span>능력치 올리기는 <b>II 전직 · 강화</b>에서</span><span>남은 포인트 <b>${h(points)}</b>${ARROW}</span></button>
    </section>
    <div class="cb-center">
      ${activeCompanion ? `<span class="cb-center-wearer dossier-mono" aria-live="polite">✦ ${h(activeCompanion.name)} · 착용 장비 초상 동기화</span>` : ''}
      ${stripMain ? `<p class="cb-strip"><span>${h(stripMain)}</span>${stripSub ? `<small>${h(stripSub)}</small>` : ''}</p>` : ''}
    </div>
    <section class="cb-col cb-right" aria-label="${h(activeCompanion ? activeCompanion.name + ' 착용 장비' : '착용 장비')}">
      ${rightGear}
    </section>`;
}

/** 리뉴얼 화면 결의 등반자 수첩. */
// 보상을 바로 받을 수 있는 임무: 완료 가능이거나, 진행 중이지만 지금 납품·수행으로 끝낼 수 있는 것.
export function questSettles(quest) {
  return quest.status === 'ready' || (quest.status === 'active' && Boolean(quest.action) && Boolean(quest.settlesQuest) && !quest.blocked);
}
// 수첩 갈피와 장면 바로가기의 알림을 한 곳에서 판정한다.
export function bookDue(state, model = hudStatusData(state)) {
  return {
    job: statGrowthView(state).available > 0 || Boolean(model.career?.canAdvance),
    quest: fieldQuestView(state).some(questSettles),
    annex: residenceDue(state),
    mail: mailHasDue(state),
  };
}

function purseHTML(amount) {
  return moneyParts(amount, true).filter(unit => unit.id !== 'gem' || unit.amount > 0)
    .map(unit => `<span class="ds-currency__unit money-part" data-unit="${unit.id}"><span class="ds-currency__label money-name">${h(String(unit.label).replace(/화$/u, ''))}</span><b>${h(unit.amount.toLocaleString('ko-KR'))}</b></span>`).join('');
}

function pageHTML(state, selected, model, {relationFilter = 'all', relationSort = 'score', person = null, personLoreTab = 'profile', gearWearer = null, annex = {}, mailUI = null, modelReady = false} = {}) {
  switch (selected) {
    case 'status': return pageOne(state, model, gearWearer);
    case 'job': return bookPageTwo(state, model);
    case 'quest': return bookPageThree(state, model, {relationFilter, relationSort, person, loreTab: personLoreTab});
    case 'annex': return residenceDiaryView(state, annex);
    case 'mail': return bookPageFour(state, {mailUI, modelReady});
    default: return pageOne(state, model, gearWearer);
  }
}

function heroPortraitSpec(state, selected, model, gearWearer) {
  if (selected === 'status' && gearWearer) {
    const activeCompanion = (model.companionEquipment || []).find(entry => entry.name === gearWearer) || null;
    if (activeCompanion) {
      const sourceUrl = npcPortraitUrl(activeCompanion.name);
      const cutout = sourceUrl ? localNpcPortrait(sourceUrl, {size: 'l', cutout: true}) : '';
      const fallback = sourceUrl ? (localNpcPortrait(sourceUrl, {size: 'l', cutout: false}) || sourceUrl) : '';
      const src = cutout || fallback;
      if (src) {
        return {
          wearer: activeCompanion.name,
          artHtml: `<img class="cb-hero-companion-img" src="${h(src)}" alt="" decoding="async" draggable="false">`,
        };
      }
    }
  }
  return {wearer: '', artHtml: operatorPortrait(state?.player, {body: true})};
}

// 이미 펼쳐진 수첩에서 탭 전환·쪽 내부 갱신만 수행할 때 바깥 껍질·초상화·SVG 궤도를 다시 직렬화하지 않는다.
export function renderClimberBookPatch(state, activeTab = 'status', options = {}) {
  const selected = bookTab(activeTab);
  const model = selected === 'annex' ? hudStatusData(state) : statusData(state);
  const heroSpec = heroPortraitSpec(state, selected, model, options.gearWearer ?? null);
  return {
    selected,
    model,
    due: bookDue(state, model),
    purseHtml: purseHTML(model.currency.amount),
    pageHtml: pageHTML(state, selected, model, options),
    heroWearer: heroSpec.wearer,
    heroArtHtml: heroSpec.artHtml,
  };
}

export function renderClimberBook(state, activeTab = 'status', {id = 'play-status-rail', relationFilter = 'all', relationSort = 'score', person = null, personLoreTab = 'profile', gearWearer = null, annex = {}, mailUI = null, modelReady = false, open = true} = {}) {
  if (!open) return `<aside id="${h(id)}" class="play-rail climber-book" aria-label="등반자 수첩"></aside>`;
  const selected = bookTab(activeTab);
  const model = selected === 'annex' ? hudStatusData(state) : statusData(state);
  const prefix = id + '-book';
  const due = bookDue(state, model);
  const tabs = BOOK_TABS.map(([key, numeral, label]) =>
    `<button type="button" class="ds-tab" role="tab" id="${h(prefix)}-tab-${key}" aria-controls="${h(prefix)}-panel-${key}" aria-selected="${key === selected}" tabindex="${key === selected ? 0 : -1}" data-act="status-tab" data-id="${key}"><i aria-hidden="true">${numeral}</i><span class="ds-tab__label">${label}</span>${due[key] ? '<span class="ds-badge ds-badge--dot cb-dot" role="img" aria-label="할 일 있음"></span>' : ''}</button>`).join('');
  const money = purseHTML(model.currency.amount);
  const pageOpts = {relationFilter, relationSort, person, personLoreTab, gearWearer, annex, mailUI, modelReady};
  const body = BOOK_TABS.map(([key]) =>
    `<div role="tabpanel" class="cb-page cb-page-${key}" id="${h(prefix)}-panel-${key}" aria-labelledby="${h(prefix)}-tab-${key}" data-sb-page="${key}"${key === selected ? '' : ' hidden'}>${key === selected ? pageHTML(state, key, model, pageOpts) : ''}</div>`).join('');
  // 인물 초상은 Ⅲ·Ⅳ·Ⅴ에서 CSS([data-active-tab])로 숨기고 DOM에 유지해, 탭 왕복 시 Base64 재디코딩을 막는다.
  const heroSpec = heroPortraitSpec(state, selected, model, gearWearer);
  const hero = `<div class="cb-glow"></div>${orbits()}<div class="cb-art" data-hero-wearer="${h(heroSpec.wearer)}">${heroSpec.artHtml}</div>`;
  return `<aside id="${h(id)}" class="play-rail climber-book" data-active-tab="${h(selected)}" aria-label="등반자 수첩">
    <div class="cb-bg" aria-hidden="true"></div><div class="cb-crumple" aria-hidden="true"></div>${cornerArc()}
    <div class="cb-hero" aria-hidden="true">${hero}</div>
    ${state?.player?.avatar || state?.player?.bodyAvatar ? '' : '<p class="cb-art-hint">등반자 그림이 아직 없다 · III 인연 · 기록의 「프로필 편집」에서 넣을 수 있다</p>'}
    <header class="cb-top">
      <button type="button" class="ds-btn ds-btn--icon ds-btn--md cb-back d3-sheet-close" data-act="d3-sheet-close" aria-label="수첩 닫기" title="닫기 (Esc)">${BACK}</button>
      <span class="cb-title"><small>CLIMBER'S NOTE</small><b>등반자 수첩</b></span>
      <nav class="ds-tabs ds-tabs--primary cb-tabs sb-tabs" role="tablist" aria-label="수첩 쪽">${tabs}<span class="cb-tab-slider" data-cb-slider aria-hidden="true"></span></nav>
      <span class="cb-purse" data-amount="${h(model.currency.amount)}">${money}</span>
    </header>
    <div class="cb-pages sb-sheets">${body}</div>
    <div class="cb-grain is-w" aria-hidden="true"></div><div class="cb-grain is-k" aria-hidden="true"></div>
  </aside>`;
}
