// 등반자 수첩 Ⅱ 전직 · 강화: 전직 단계 길, 직업과 무기 태세, 능력치 나누기(강화), 직업 기술.
// 직업 쪽 행동(무기 바꿔 들기·호흡 정비·기술 사용·전직)은 기존 전직 수첩이 그린 것을 조각으로 옮겨 쓴다.
import {escapeHTML as h} from './shared.js';
import {renderJobNotebook, JOB_MILESTONES} from './job-notebook.js';
import {jobEmblemHTML} from './job-marks.js';
import {JOB_CATALOG} from '../game/job-catalog.js';
import {statGrowthView} from '../game/stat-growth.js';
import {resetButton} from './stat-allocation.js';
import {statEffectRows} from '../game/stat-effects.js';
import {combatDamageProfile, partyCombatSupport} from '../game/expedition-combat.js';
import {bookLevel, stageNote, STAT_TIERS} from './climber-book.js';

const PLUS = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M6 2v8M2 6h8" stroke="currentColor" stroke-width="1.6"/></svg>';

// 옛 수첩이 그린 마크업에서 필요한 조각만 꺼낸다. (문서가 없는 환경에서는 통째로 돌려준다)
export function slices(html) {
  let holder = null;
  try {
    holder = globalThis.document?.createElement?.('template') || null;
    if (holder) holder.innerHTML = html;
  } catch { holder = null; }
  if (!holder?.content?.querySelector) return {pick: null, all: html};
  return {
    pick: selector => holder.content.querySelector(selector)?.outerHTML || '',
    pickAll: selector => [...holder.content.querySelectorAll(selector)].map(node => node.outerHTML),
    node: selector => holder.content.querySelector(selector),
    nodes: selector => [...holder.content.querySelectorAll(selector)],
    root: holder.content,
    all: html,
  };
}

// 옮겨 온 조각에 남은 약어를 풀어 쓴다. (쿨 1T → 대기 1턴, 2 MP → 마나 2)
const PLAIN = [[/쿨\s*(\d+)T/gu, '대기 $1턴'], [/쿨/gu, '대기'], [/스킬/gu, '기술'], [/(\d+(?:\s*\/\s*\d+)?)\s*MP/gu, '마나 $1'], [/MP/gu, '마나'], [/(\d+(?:\s*\/\s*\d+)?)\s*HP/gu, '체력 $1'], [/HP/gu, '체력'], [/XP/gu, '경험치']];
export function plainText(text) {
  let out = String(text ?? '');
  if (!/[A-Z쿨]/u.test(out)) return out;
  for (const [from, to] of PLAIN) out = out.replace(from, to);
  return out;
}
export function plainWords(root) {
  const doc = globalThis.document;
  if (!root || !doc?.createTreeWalker) return;
  const walker = doc.createTreeWalker(root, 4);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let text = node.nodeValue;
    if (!/[A-Z쿨]/u.test(text)) continue;
    for (const [from, to] of PLAIN) text = text.replace(from, to);
    if (text !== node.nodeValue) node.nodeValue = text;
  }
}

// 단계마다 열리는 기술 이름. 익힌 기술을 먼저 쓰고, 아직 못 익힌 단계는 직업 목록에서 찾는다.
function stageSkills(career) {
  const job = JOB_CATALOG.find(entry => entry.id === career.job?.id);
  const branch = job?.branches?.find(entry => entry.id === career.branch?.id);
  const learned = new Map((career.skills || []).map(skill => [skill.level, skill.name]));
  const mastered = (career.skills || []).find(skill => skill.mastered)?.name;
  return [
    learned.get(15) || job?.skill?.name || '',
    learned.get(30) || branch?.skill?.name || '',
    learned.get(50) || branch?.awakenings?.[0]?.name || '',
    learned.get(75) || branch?.awakenings?.[1]?.name || '',
    learned.get(100) || branch?.awakenings?.[2]?.name || '',
    career.stage >= 1 ? (mastered ? '개척 · ' + mastered : '익힌 기술 하나를 개척') : '',
    career.stage >= 1 ? (mastered && career.stage >= 7 ? '전승 · ' + mastered : '개척기 전승') : '',
  ];
}

function track(career) {
  const last = JOB_MILESTONES.length - 1;
  const at = level => {
    // 단계 사이를 같은 간격으로 놓고, 그 사이에서는 레벨에 비례해 채운다.
    const next = JOB_MILESTONES.findIndex(([lv]) => level < lv);
    if (next === -1) return 100;
    const from = next === 0 ? 0 : JOB_MILESTONES[next - 1][0], to = JOB_MILESTONES[next][0];
    const base = next === 0 ? 0 : (next - 1) / last * 100;
    return next === 0 ? 0 : base + (level - from) / (to - from) * (100 / last);
  };
  const now = at(career.level);
  const nextIndex = JOB_MILESTONES.findIndex(([lv]) => lv === career.nextLevel);
  const skills = stageSkills(career);
  // 레벨이 단계 눈금과 겹치면 「지금」 표시는 그 눈금이 대신한다.
  const onNode = JOB_MILESTONES.some(([lv]) => lv === career.level);
  const nodes = JOB_MILESTONES.map(([level, label], index) => {
    const state = index + 1 <= career.stage ? 'done' : index === nextIndex ? 'next' : 'lock';
    const here = level === career.level ? '<em class="cb-ms-now">지금</em>' : '';
    return `<li class="cb-ms is-${state}" style="left:${(index / last * 100).toFixed(2)}%"${index + 1 === career.stage ? ' aria-current="step"' : ''}><b>${level}</b><i></i><span>${h(label)}${here}</span>${skills[index] ? `<small title="${h(skills[index])}">${h(skills[index])}</small>` : ''}</li>`;
  }).join('');
  const lockFrom = nextIndex >= 0 ? nextIndex / last * 100 : 100;
  return `<div class="cb-track" aria-label="전직 단계">
    <p class="cb-kicker"><i class="cb-star">✦</i>전직 단계${career.reason ? ' · ' + h(career.reason) : ''}</p>
    <div class="cb-track-line"><span class="cb-track-fill" style="width:${now.toFixed(2)}%"></span>${lockFrom < 100 ? `<span class="cb-track-lock" style="left:${lockFrom.toFixed(2)}%"></span>` : ''}${onNode ? '' : `<span class="cb-track-now" style="left:${now.toFixed(2)}%"><em>지금 <b>${h(career.level)}</b></em></span>`}<ol>${nodes}</ol></div>
  </div>`;
}

// 1 올리면 바뀌는 것: 공격 수치, 1마다 붙는 효과, 구간에 닿으면 새로 열리는 효과.
function previewLine(state, code, label, value, row, damageNow, support) {
  const growth = state.career.statGrowth;
  // 동료 지원은 등반자 능력치 배분과 무관하다. 원래 기록에서 구한 값을 그대로 쓴다.
  const after = combatDamageProfile({...state, career: {...state.career, statGrowth: {...growth, allocated: {...growth.allocated, [code]: (growth.allocated?.[code] || 0) + 1}}}}, null, support);
  const parts = after.map((mode, index) => mode.damage !== damageNow[index]?.damage ? `${mode.label} ${damageNow[index]?.damage} → <b>${mode.damage}</b>` : '').filter(Boolean);
  if (row?.perPoint) parts.push(h(plainText(row.perPoint.replace(/^투자\s*1P마다\s*/u, ''))));
  if (row?.next && value + 1 >= row.next && row.gains?.length) parts.push(`구간 ${row.next} 도달 · ${h(plainText(row.gains.join(' · ')))}`);
  if (!parts.length) parts.push(row?.next ? `수치만 오른다 · 구간 ${row.next}까지 ${row.next - value - 1} 남음` : '수치만 오른다');
  return `<span class="cb-prev-k">${h(label)} ${h(value)} → ${h(value + 1)}</span>${parts.join('<i>·</i>')}`;
}

function growth(state, model) {
  const view = statGrowthView(state), open = view.available > 0 && !state.pendingReply;
  const effects = new Map(statEffectRows(state, model.career.training?.stat || null).map(row => [row.key, row]));
  const revision = state.field.revision;
  const support = partyCombatSupport(state);
  const damageNow = combatDamageProfile(state, null, support);
  const values = model.attributes.map(([, , score]) => Number.isFinite(score) ? score : 0);
  const topCode = model.attributes[values.indexOf(Math.max(...values))]?.[0];
  const previews = [];
  const rows = model.attributes.map(([code, label, score]) => {
    const value = Number.isFinite(score) ? score : 0, row = effects.get(code), invested = view.allocated[code] || 0;
    const ticks = STAT_TIERS.map(tier => `<i class="${value >= tier ? 'is-on' : ''}" style="left:${tier}%"></i>`).join('');
    const attrs = `data-act="stat-invest" data-id="${code}" data-slot="${h(state.id)}" data-revision="${revision}"`;
    previews.push(`<p id="cb-prev-${code}" data-for="${code}"${code === topCode ? ' data-default' : ''}>${previewLine(state, code, label, value, row, damageNow, support)}</p>`);
    return `<li class="cb-grow" data-stat-code="${code}">
      <span class="cb-grow-name"><b>${h(label)}</b><small>${row?.next ? `${h(row.next)}까지 ${h(row.next - value)}` : '최고 구간'}</small></span>
      <span class="cb-grow-bar" title="구간 15 · 30 · 50 · 80 · 투자 +${invested}"><span style="width:${Math.min(100, value)}%"></span>${ticks}</span>
      <b class="cb-grow-val">${h(score ?? '–')}</b>
      <span class="cb-grow-btns"><button type="button" class="cb-grow-plus" ${attrs}${open ? '' : ' disabled'} aria-label="${h(label)} 1 올리기" aria-describedby="cb-prev-${code}">${PLUS}</button>${open && view.available >= 2 ? `<button type="button" class="cb-grow-all" ${attrs} data-amount="max" aria-label="${h(label)}에 남은 ${view.available}포인트 모두 쓰기" title="남은 포인트 모두">모두</button>` : ''}</span>
    </li>`;
  }).join('');
  const damage = damageNow.map(mode => `<span>${h(mode.label)} <b>${h(mode.damage)}</b></span>`).join('');
  return `<section class="cb-sheet cb-growth" aria-label="능력치 강화"><div class="cb-sheet-in">
    <div class="cb-growth-head"><span><i class="cb-en">Growth</i><h3 tabindex="-1" data-growth-heading>강화</h3><small>레벨이 오를 때마다 포인트 1을 얻는다</small></span><span class="cb-growth-points${view.available > 0 ? ' has-points' : ''}"><small>남은 포인트</small><b data-growth-points>${h(view.available)}</b><small>지금까지 ${h(view.spent)} 사용</small></span></div>
    <ul class="cb-grows">${rows}</ul>
    <div class="cb-growth-preview" aria-live="off"><span class="cb-prev-h">1 올리면 바뀌는 것</span>${previews.join('')}</div>
    <div class="cb-growth-foot"><div class="cb-growth-dmg">${damage}</div><p>${state.pendingReply ? '진행 중인 장면을 마치면 올릴 수 있다.' : '올리면 바로 적용된다. 구간(15 · 30 · 50 · 80)을 넘을 때 효과가 커진다.'}</p>${resetButton(state, 'cb-growth-reset')}</div>
  </div></section>`;
}

export function bookPageTwo(state, model) {
  const career = model.career;
  const job = slices(renderJobNotebook(state, career));
  // 문서가 없는 환경(시험)에서는 옛 전직 수첩을 통째로 한 단에 둔다.
  if (!job.pick) return `${track(career)}${growth(state, model)}<section class="cb-col cb-skills" aria-label="직업 기술">${job.all}</section>`;
  const lineage = [career.job?.name, career.branch?.name].filter(Boolean).join(' › ');
  const emblemId = career.branch?.id || career.job?.id;
  const title = career.title || career.branch?.name || career.job?.name || '견습 등반자';
  // 옛 수첩의 안내 글귀 가운데 새 구성과 어긋나는 것만 고쳐 쓴다.
  const manaLabel = job.node('.job-mana-top>span'); if (manaLabel) manaLabel.textContent = '마나';
  const manaValue = job.node('.job-mana-top>b'); if (manaValue) manaValue.textContent = manaValue.textContent.replace(/\s*MP/u, '');
  const storyHelp = job.node('.job-story-help');
  if (storyHelp) storyHelp.textContent = '수락은 여기나 Ⅲ 인연 · 기록의 「임무」에서 한다. 진행은 시험 장소의 장면에서 스승과 롤플레이로 하고, 기술을 쓰는 단계는 그 장소에서 오른쪽 기술을 쓰면 시연 장면으로 이어진다.';
  job.node('.sb-job-roadmap')?.remove();
  // 배운 직업 줄은 옛 수첩의 작은 머리말 대신 책의 단 머리말을 쓴다.
  job.node('.job-roster>.sb-block-label')?.remove();
  const roster = career.roster;
  plainWords(job.root);
  const advance = job.pick('.advance-box:not([aria-label="전투 준비 기술"]):not(.job-trial-skill)');
  // 1편 입문 시험의 기술 단계에서만 잠깐 열리는 수습 시연 카드. 기술 목록보다 위에 둔다.
  const trial = job.pick('.job-trial-skill');
  const ready = job.pick('.advance-box[aria-label="전투 준비 기술"]');
  const known = (career.skills || []).length;
  return `${track(career)}
    <section class="cb-col cb-job" aria-label="원정 직업">
      ${emblemId ? `<span class="cb-emblem" role="img" aria-label="${h(title)} 직업 문양">${jobEmblemHTML(emblemId, 44)}</span>` : ''}
      <p class="cb-kicker"><i class="cb-star">✦</i>원정 직업${lineage ? ' · ' + h(lineage) : ''}</p>
      <h2 class="cb-name is-lg" tabindex="-1" data-job-heading>${h(title)}</h2>
      ${bookLevel(career, {note: stageNote(career)})}
      ${roster?.learned.length ? `<div class="cb-sec is-sm"><h3>배운 직업</h3><span class="cb-cnt"><b>${h(roster.learned.length)}</b> / ${h(roster.maxSlots)}</span></div>` : ''}
      ${job.pick('.job-roster')}
      <div class="cb-sec is-sm"><h3>무기 태세</h3></div>
      ${job.pick('.weapon-stance-grid')}${job.pick('.weapon-claim-row')}
      ${job.pick('.job-mana-strip')}
      ${job.pick('.job-story-box')}
    </section>
    ${growth(state, model)}
    <section class="cb-col cb-skills" aria-label="직업 기술">
      ${career.canAdvance && advance ? `<div class="cb-advance is-open">${advance}</div>` : ''}
      ${trial ? `<div class="cb-trial">${trial}</div>` : ''}
      <div class="cb-sec"><h3>직업 기술</h3><span class="cb-en">Skills</span><span class="cb-cnt"><b>${h(known)}</b>개 익힘</span></div>
      ${ready ? `<div class="cb-ready">${ready}</div>` : ''}
      ${job.pick('.job-cross-box')}
      ${job.pick('.skill-deck') || '<p class="cb-empty">아직 익힌 기술이 없다. 레벨 15에 첫 직업을 고른다.</p>'}
      ${job.pick('.job-status-foot')}${job.pick('.job-last-use')}
      ${!career.canAdvance && advance ? `<div class="cb-advance">${advance}</div>` : ''}
      ${job.pick('.job-info-details')}
    </section>`;
}
