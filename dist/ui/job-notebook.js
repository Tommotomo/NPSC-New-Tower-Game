import {manaSlotPips} from './mana-slots.js';
import {usesManaSlots,skillManaPrice,skillManaLabel} from '../game/mana-slots.js';
const fieldManaLabel=(skill,ability=false)=>skill.manaSlots!=null?'마나 '+(ability?skill.abilityManaSlots:skill.manaSlots)+'칸':(ability?skill.abilityCost:skill.cost)+' MP';
import {advanceJob, equipJobWeapon, getJobView, learnJob, restJobMana, switchJob, useJobSkill, weaponSwapUsed} from '../game/job-system.js';
import {equipmentIcon} from '../game/equipment-art.js';
import {jobEmblemHTML, jobGlyph} from './job-marks.js';
import {actionButton, dsIcon, escapeHTML as h, renderDisclosure} from './shared.js';
import {attackFor,combatLoadout,combatEngaged,currentCombatRole,learnedCombatSkills,usesLegacyCombatRules} from '../game/combat-rules.js';
import {combatSkillProfile} from '../game/expedition-combat.js';
import {JOB_CATALOG} from '../game/job-catalog.js';
import {effectiveStat} from '../game/stat-growth.js';
import {playResource} from '../game/play-resources.js';
import {HEALER_GUARD_ID,HEALER_GUARD_NAMES,TIER_LABEL,describeRoleSkill,fieldText,flexAttackFor,healerGuardSpec,roleHeading,roleSpec} from '../game/skill-roles.js';
import {jobStoryShelf, mentorSuggestedBranch} from '../game/job-quests.js';
import {vowEffects} from '../game/vow-data.js';
import {breakVow, takeVow, vowView} from '../game/vows.js';
import {branchTraitView, chooseBranchTrait} from '../game/branch-traits.js';
import {branchTraitId} from '../game/career-jobs.js';

export const JOB_MILESTONES = [
  [15, '기본직'], [30, '전문직'], [50, '1차 각성'], [75, '2차 각성'],
  [100, '최종 각성'], [150, '개척기'], [200, '전승'],
];

const milestoneFullLabels = [
  [15, '기본직 선택'], [30, '전문직 선택'], [50, '1차 각성'], [75, '2차 각성'],
  [100, '최종 각성'], [150, '개척기 창안'], [200, '개척기 전승'],
];

function command(label, action, id, state, view, locked, mode, extraClass = 'sb-job-button') {
  const attrs = [`data-id="${h(id)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`];
  if (mode) attrs.push(`data-mode="${h(mode)}"`);
  if (locked) attrs.push('data-job-locked');
  if (locked || state.pendingReply) attrs.push('disabled');
  return actionButton(label, action, '', extraClass, attrs.join(' '));
}

function arms(weapon, sidearm) {
  return [weapon && '주무기 ' + weapon, sidearm && '보조 무기 ' + sidearm].filter(Boolean).join(' · ');
}

function trainingBadge(discipline) {
  if (!discipline) return '';
  return `${discipline.stat} 15+ · 절약 1 · 30+ · 절약 2`;
}

function trainingDetail(discipline) {
  if (!discipline) return '';
  return '주 능력치 '+discipline.stat+' · 15 이상 절약 1, 30 이상 절약 2. 슬롯 모드에서는 합계 2부터 1칸 절약 (최소 1칸)' +
    (discipline.mentor ? ' · 수련 참고 '+discipline.mentor+(discipline.place ? ' ('+discipline.place+')' : '') : '')+
    (discipline.specialty ? ' · '+discipline.specialty : '');
}

const catalogJobs = new Map(JOB_CATALOG.map(job => [job.id, job]));
const STAT_KEYS = ['STR','DEX','INT','VIT','WIS','LUK'];

function climberStats(state) {
  return Object.fromEntries(STAT_KEYS.map(key => [key, effectiveStat(state, key) ?? 0]));
}

// 기술 설명: 분류 · 계산식 · 효과 · 비용 · 현장. 서사 문장은 화면에 싣지 않는다.
function skillSheetHTML(state, {spec, attack, mpCost, cooldown, field, manaSlots, flexStat = false}) {
  const d = describeRoleSkill(spec, {attack, stats: climberStats(state), maxHp: playResource(state, 'hp').maximum, mpCost, cooldown, flexStat});
  const row = (label, value, note = '') => value ? `<div><dt>${h(label)}</dt><dd>${h(value)}${note ? `<small>${h(note)}</small>` : ''}</dd></div>` : '';
  return `<dl class="skill-role-sheet">
    ${row('분류', d.heading + ' · ' + d.kind)}
    ${row('계산식', d.formula + (d.now != null ? ' → 지금 ' + d.now : ''), d.base ? d.base + (d.baseNow != null ? ' (지금 ' + d.baseNow + ')' : '') : '')}
    ${row('효과', d.effect)}
    ${row('비용',usesManaSlots(state)?'마나 '+(manaSlots ?? skillManaPrice(state,{tier:spec.tier}).manaSlots)+'칸 · 대기 '+(cooldown ?? spec.cooldown)+'라운드':d.cost)}
    ${row('현장', field)}
  </dl>`;
}

function catalogSkillSheet(state, jobId, skill, tier, branchId = null) {
  if (!skill?.combat) return '';
  const spec = roleSpec(skill.combat, tier);
  const attack = attackFor(catalogJobs.get(jobId));
  const flexStat = flexAttackFor(branchId, skill.id) === attack;
  return skillSheetHTML(state, {spec, attack, flexStat, field: fieldText(skill.effect, skill.power)});
}

// 직업 선택지의 대표 기술. 기본 직업이면 기본직(1단계), 갈래면 전문직(2단계) 기준.
function optionSkillSheet(state, option) {
  const isJob = Array.isArray(option.branches);
  return catalogSkillSheet(state, isJob ? option.id : state.career.jobId, option.skill, isJob ? 1 : 2, isJob ? null : option.id);
}

function healerGuardCard(state, view) {
  const role = currentCombatRole(state);
  if (role?.role !== 'healer') return '';
  const spec = healerGuardSpec(role.tier, {bonus: vowEffects(state.career).skillBonus, trait: branchTraitId(state.career, state.career.branchId)});
  const name = HEALER_GUARD_NAMES[state.career.jobId] || '호신의 일격';
  return `<div class="skill-card skill-guard-card" data-notebook-detail="job-skill-healer-guard">
    <div class="skill-title-row"><strong>${h(name)}</strong><span class="micro-pill is-point">힐러 호신기 · 준비 칸 밖 고정</span></div>
    ${skillSheetHTML(state, {spec, attack: attackFor(catalogJobs.get(state.career.jobId)), manaSlots:combatSkillProfile(state,HEALER_GUARD_ID).manaSlots})}
  </div>`;
}

function candidateMark(option, view, size = 20) {
  if (view.stage < 2) return jobEmblemHTML(option.id, size);
  const skill = view.skills.find(skill => skill.id === option.id);
  return skill ? jobGlyph('ef-' + skill.effect, size) : jobEmblemHTML(view.branch.id, size);
}

function choiceList(state, view) {
  if (!view.options.length) return '';
  const nextLabel = milestoneFullLabels.find(([level]) => level === view.nextLevel)?.[1] || '다음 전직';
  const chips = view.options.length > 1
    ? `<div class="cand-chips" role="group" aria-label="전직 후보 선택">${view.options.map((option, idx) => {
        const statHint = option.training ? `${option.training.stat} 15+` : (option.weapon || '각성');
        return `<button type="button" class="ds-chip cand-chip" data-act="job-cand-pick" data-id="${h(option.id)}" aria-pressed="${idx === 0}">
          ${candidateMark(option, view)}
          <span class="cand-chip-meta"><b class="cand-chip-name">${h(option.name)}</b><small class="cand-chip-stat dossier-mono">${h(statHint)}</small></span>
        </button>`;
      }).join('')}</div>`
    : '';

  // 2편에서 고른 방식. 고르라는 뜻이 아니라 스승이 본 것을 적어 둔 것이다.
  const seen = view.stage === 1 ? mentorSuggestedBranch(state) : null;
  const panels = view.options.map((option, idx) => {
    const mentorNote = seen?.branchId === option.id
      ? `<p class="cand-mentor-note"><span class="micro-pill is-sub dossier-mono">스승이 본 길</span> ${h(seen.mentor)}이(가) 그날 등반자가 「${h(seen.label)}」 쪽을 고르는 것을 보았다. 선택은 여전히 등반자의 몫이다.</p>`
      : '';
    const branches = option.branches?.length
      ? `<div class="cand-branches"><span class="dossier-mono cand-sub-k">전문직 분기</span><ul class="sb-job-branches" aria-label="이후 전문직">${option.branches.map(branch =>
          `<li><strong>${jobEmblemHTML(branch.id, 16)}${h(branch.name)}</strong> · ${h(branch.action)} <small>${h(arms(branch.weapon, branch.sidearm))}</small></li>`
        ).join('')}</ul></div>`
      : '';
    const titles = option.titles?.map((name, index) => 'Lv.' + [50,75,100][index] + ' ' + name).join(' → ');
    const exam = option.exam;
    let button;
    if (view.stage === 0 && exam && !exam.claimed) {
      if (exam.active) {
        button = `<div class="cand-exam-box"><span class="micro-pill is-point dossier-mono">입문 시험 진행 중</span><small>${h(exam.placeName)}에서 ${h(exam.issuer)}과(와) 롤플레이로 진행하세요.</small><button type="button" class="ds-btn ds-btn--primary ds-btn--sm sb-job-button cand-confirm-btn" data-act="focus-job-rp">장면으로 돌아가기</button></div>`;
      } else if (exam.open && view.level >= (view.nextLevel || 15)) {
        button = `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm sb-job-button cand-confirm-btn" data-act="field-action" data-command="accept" data-id="${h(exam.id)}" data-revision="${h(state.field.revision)}"${state.pendingReply ? ' disabled' : ''}>${h(option.name)} 입문 시험 수락 · ${h(exam.issuer)} (${h(exam.placeName)})</button>`;
      } else {
        button = command(exam.reason || `${option.name} (Lv.${view.nextLevel || 15} 해금)`, 'job-advance', option.id, state, view, true, null, 'sb-job-button cand-confirm-btn');
      }
    } else {
      const confirmLabel = view.canAdvance ? `${option.name} 선택` : `${option.name} (Lv.${view.nextLevel || ''} 해금)`;
      button = command(confirmLabel, 'job-advance', option.id, state, view, !view.canAdvance, null, 'sb-job-button cand-confirm-btn');
    }
    return `<div class="cand-detail" data-cand-panel="${h(option.id)}"${idx === 0 ? '' : ' hidden'}>
      <div class="cand-detail-row">
        <span class="micro-pill is-point">${candidateMark(option, view, 16)}${h(option.name)}</span>
        ${option.weapon ? `<span class="micro-pill">${h(arms(option.weapon, option.sidearm))}</span>` : ''}
        ${option.training ? `<span class="micro-pill is-sub dossier-mono">${h(trainingBadge(option.training))}</span>` : ''}
      </div>
      <p class="cand-detail-desc">${h(option.text)}</p>
      ${option.training ? `<small class="cand-training-note">${h(trainingDetail(option.training))}</small>` : ''}
      ${option.skill ? `<div class="cand-skill-preview"><span class="micro-pill is-ok">${jobGlyph('ef-' + option.skill.effect, 13)}대표 기술 · ${h(option.skill.name)}${option.skill.combat ? ' · ' + h(roleHeading(roleSpec(option.skill.combat, 1))) : ''}</span>${optionSkillSheet(state, option)}</div>` : ''}
      ${titles ? `<small class="cand-titles dossier-mono">${h(titles)}</small>` : ''}
      ${mentorNote}
      ${branches}
      ${button}
    </div>`;
  }).join('');

  const reqExam = view.requiredExam && !view.requiredExam.claimed ? view.requiredExam : null;
  const examBanner = reqExam ? (reqExam.active
    ? `<div class="cand-exam-box"><span class="micro-pill is-point dossier-mono">${h(reqExam.purpose)} 진행 중</span><small>「${h(reqExam.title)}」 · ${h(reqExam.placeName)}에서 ${h(reqExam.issuer)}과(와) 롤플레이로 진행하세요.</small><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="focus-job-rp">장면으로 돌아가기</button></div>`
    : reqExam.open
      ? `<div class="cand-exam-box"><span class="micro-pill is-sub dossier-mono">${h(reqExam.purpose)} 필요</span><small>「${h(reqExam.title)}」 · ${h(reqExam.issuer)} (${h(reqExam.placeName)})</small><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="field-action" data-command="accept" data-id="${h(reqExam.id)}" data-revision="${h(state.field.revision)}"${state.pendingReply ? ' disabled' : ''}>시험 수락하기</button></div>`
      : '') : '';

  const examReady = (view.stage === 0 && view.level >= (view.nextLevel || 15)) || Boolean(reqExam && (reqExam.open || reqExam.active));
  const badgeText = view.canAdvance ? '전직 가능' : examReady ? '전직 시험' : (view.nextLevel ? `Lv.${view.nextLevel} 해금` : '조건 필요');
  const mastery = view.masteryNext ? `<div class="job-mastery-line"><span class="dossier-mono">숙련치 ${h(fmt(view.masteryNow))} / ${h(fmt(view.masteryNext))}</span><span class="job-roster-bar" aria-hidden="true"><span style="width:${Math.min(100, Math.round(100 * view.masteryNow / view.masteryNext))}%"></span></span></div>` : '';
  const bodyHTML = `${view.reason ? `<p class="advance-reason">${h(view.reason)}</p>` : ''}${examBanner}${mastery}${chips}${panels}`;

  if (!view.canAdvance && !examReady) {
    return `<section class="advance-box">
      <details class="sb-detail advance-details" data-notebook-detail="job-choices-${h(view.stage)}">
        <summary class="advance-summary">
          <span class="advance-summary-left"><strong>Lv.${h(view.nextLevel || '')} · ${h(nextLabel)}</strong></span>
          <span class="advance-badge is-lock dossier-mono">${h(badgeText)}</span>
        </summary>
        <div class="advance-body">${bodyHTML}</div>
      </details>
    </section>`;
  }

  return `<section class="advance-box${view.canAdvance ? ' is-ready' : ''}" aria-label="전직 선택">
    <div class="advance-head">
      <strong>Lv.${h(view.nextLevel || '')} · ${h(nextLabel)}</strong>
      <span class="advance-badge dossier-mono">${h(badgeText)}</span>
    </div>
    ${bodyHTML}
  </section>`;
}

const stageNames = ['', '기본직', '전문직', '1차 각성', '2차 각성', '최종 각성'];
const fmt = n => Number(n).toLocaleString('ko-KR');

// 배운 직업 줄. 칸 4개(배운 직업 · 빈 칸 · 잠긴 칸)와 지금 직업 표시, 전환·배우기 버튼.
function jobRosterSection(state, view) {
  const roster = view.roster;
  if (!roster.learned.length) return '';
  const cells = roster.learned.map(row => {
    const pct = row.next ? Math.min(100, Math.round(100 * row.mastery / row.next)) : 100;
    const masteryText = row.next ? `숙련 ${fmt(row.mastery)} / ${fmt(row.next)}` : '숙련 완료';
    const action = row.active
      ? `<span class="job-roster-now dossier-mono">사용 중</span>`
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button job-roster-switch" data-act="job-switch" data-id="${h(row.jobId)}" data-turn="${h(state.turn)}" data-job-stage="${h(view.stage)}"${row.canSwitch ? '' : ' data-job-locked disabled'} title="${h(row.reason || row.name + '(으)로 바꾸기 · 턴을 쓰지 않는다')}">전환</button>`;
    return `<li class="job-roster-cell${row.active ? ' is-active' : ''}${row.ready ? ' is-ready' : ''}">
      <span class="job-roster-mark">${jobEmblemHTML(row.branchId || row.jobId, 20)}</span>
      <span class="job-roster-copy">
        <b>${h(row.title)}</b>
        <small>${h(row.name)}${row.branchName && row.branchName !== row.title ? ' · ' + h(row.branchName) : ''} · ${h(stageNames[row.stage])}${row.primary ? ' · 본직' : ''}</small>
        <span class="job-roster-bar" aria-hidden="true"><span style="width:${pct}%"></span></span>
        <small class="job-roster-mastery dossier-mono">${h(row.ready ? '다음 단계 열림' : masteryText)}</small>
      </span>
      ${action}
    </li>`;
  });
  for (let i = roster.learned.length; i < roster.maxSlots; i++) {
    const at = [15, 50, 100, 150][i];
    if (i < roster.slots) {
      cells.push(`<li class="job-roster-cell is-open"><span class="job-roster-copy"><b>빈 칸</b><small>아래에서 새 직업을 배울 수 있다</small></span></li>`);
    } else if (roster.vowCap != null && i >= roster.vowCap) {
      cells.push(`<li class="job-roster-cell is-locked"><span class="job-roster-copy"><b>닫힌 칸</b><small>${h(roster.vowName)}</small></span></li>`);
    } else {
      cells.push(`<li class="job-roster-cell is-locked"><span class="job-roster-copy"><b>Lv.${h(at)}</b><small>직업 칸이 열린다</small></span></li>`);
    }
  }
  const learn = roster.openSlots && roster.learnable.length ? renderDisclosure({
    className: 'sb-detail job-learn-box',
    attrs: 'data-notebook-detail="job-learn"',
    open: false,
    summaryHTML: `<strong>새 직업 배우기</strong><span class="dossier-mono">빈 칸 ${h(roster.openSlots)}</span>`,
    bodyHTML: `${roster.learnReason ? `<p class="advance-reason">${h(roster.learnReason)}</p>` : ''}
      <p class="job-learn-note">새 직업도 스승의 입문 시험을 롤플레이로 마쳐야 배운다. 그 직업으로 받은 XP가 숙련치로 쌓여 전직·각성이 열리며, 배운 직업은 잊지 않는다.</p>
      <ul class="job-learn-list">${roster.learnable.map(job => {
        const exam = job.exam;
        const btn = exam?.claimed
          ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="job-learn" data-id="${h(job.id)}" data-turn="${h(state.turn)}" data-job-stage="${h(view.stage)}"${roster.canLearn ? '' : ' data-job-locked disabled'}>${h(job.name)} 배우기</button>`
          : exam?.active
            ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="focus-job-rp">입문 시험 진행 중 · ${h(exam.placeName)}</button>`
            : exam?.open && roster.canLearn
              ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="field-action" data-command="accept" data-id="${h(exam.id)}" data-revision="${h(state.field.revision)}"${state.pendingReply ? ' disabled' : ''}>${h(job.name)} 입문 시험 수락 (${h(exam.placeName)})</button>`
              : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-job-locked disabled title="${h(exam?.reason || roster.learnReason || '')}">${h(job.name)} 입문 불가</button>`;
        return `<li>
        <span class="job-learn-head">${jobEmblemHTML(job.id, 16)}<b>${h(job.name)}</b><small class="dossier-mono">${h(arms(job.weapon, job.sidearm))}${job.training ? ' · ' + h(job.training.stat) : ''}</small></span>
        <small>${h(job.text)}</small>
        ${btn}
      </li>`;
      }).join('')}</ul>`,
  }) : '';
  return `<section class="job-roster" aria-label="배운 직업">
    <div class="sb-block-label dossier-mono job-sec-kicker"><span>JOBS · 배운 직업</span><span>${h(roster.learned.length)} / ${h(roster.maxSlots)}</span></div>
    <ol class="job-roster-list">${cells.join('')}</ol>
    ${learn}
  </section>`;
}

// 다른 배운 직업의 기술. 전투 준비 3칸 가운데 1칸에 넣을 수 있다.
function crossSkillList(state) {
  if (usesLegacyCombatRules(state)) return '';
  const cross = learnedCombatSkills(state).filter(row => row.cross);
  if (!cross.length) return '';
  const loadout = combatLoadout(state), engaged = combatEngaged(state);
  const used = cross.some(row => loadout.includes(row.id));
  const rows = cross.map(row => {
    const prepared = loadout.includes(row.id);
    const locked = engaged || state.pendingReply || (!prepared && (used || loadout.length >= 3));
    return `<li><span><b>${h(row.name)}</b><small>${h(row.jobName)} · ${h(row.kind)}${row.mastered ? ' · 개척기' : ''}</small></span>
      <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="combat-loadout" data-id="${h(row.id)}" aria-pressed="${prepared}"${locked ? ' disabled' : ''}>${prepared ? '빼기' : '곁기술로 준비'}</button></li>`;
  }).join('');
  return renderDisclosure({
    className: 'sb-detail job-cross-box',
    attrs: 'data-notebook-detail="job-cross"',
    open: used,
    summaryHTML: `<strong>곁기술 · 다른 직업의 기술</strong><span class="dossier-mono">${used ? '1 / 1' : '0 / 1'}</span>`,
    bodyHTML: `<p class="job-learn-note">전투 준비 3칸 가운데 1칸에 넣는다. 마나가 1칸 더 들며 최대 3칸까지 소모한다. 수련·무기의 절약 효과를 함께 받는다.</p><ul class="job-cross-list">${rows}</ul>`,
  });
}

const storyStatus = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료', locked:'잠김'};

// 지금 직업(또는 입문 진행 중 직업)의 스승 시험 로드맵(1~5편).
function mentorStories(state) {
  const shelf = jobStoryShelf(state);
  if (!shelf?.rows.length) return '';
  const done = shelf.rows.filter(row => row.status === 'claimed').length;
  const open = shelf.rows.some(row => row.status === 'offered' || row.status === 'active' || row.status === 'ready');
  const rows = shelf.rows.map(row => `<li class="job-story-row" data-status="${h(row.status)}">
      <span class="job-story-part dossier-mono">${h(row.part)}편</span>
      <span class="job-story-copy"><b>${h(row.title)}</b> <small class="dossier-mono">${h(row.purpose)}</small>${row.branchName ? ` <small>${h(row.branchName)}</small>` : ''}<small class="job-story-progress">${h(row.rpHint || row.progress || row.place)}</small></span>
      ${row.canAccept
        ? `<button type="button" class="ds-btn ds-btn--primary ds-btn--sm sb-job-button job-story-accept" data-act="field-action" data-command="accept" data-id="${h(row.id)}" data-revision="${h(state.field.revision)}"${state.pendingReply ? ' disabled' : ''}>수락</button>`
        : `<span class="job-story-state dossier-mono">${h(storyStatus[row.status] || '')}</span>`}
    </li>`).join('');
  return renderDisclosure({
    className: 'sb-detail job-story-box',
    attrs: 'data-notebook-detail="job-stories"',
    open,
    summaryHTML: `<strong>스승의 시험 · ${h(shelf.mentor)}</strong><span class="dossier-mono">${h(done)} / ${h(shelf.rows.length)}</span>`,
    bodyHTML: `${shelf.note ? `<p class="job-story-note">${h(shelf.note)}</p>` : ''}<ol class="job-story-list">${rows}</ol>
      <small class="job-story-help">수락 뒤 모든 진행은 해당 장소의 롤플레이 장면에서 직접 이어 간다. 기술 시연 단계는 그 장소에서 아래 기술 버튼으로 시연하면 장면으로 이어진다.</small>`,
  });
}

// 1편 입문 시험의 기술 시연 단계에서만 임시로 열리는 수습 시연 카드.
function trialSkillSection(state, view) {
  const skill = view.trialSkill;
  if (!skill) return '';
  const modes = [
    ['standard', '입문 시연', fieldManaLabel(skill), true, ''],
    ['ability', '이능 응용', fieldManaLabel(skill,true), skill.canAbility && view.mana.current >= skill.abilityCost, 'is-ability'],
    ['trait', '형질 응용', fieldManaLabel(skill), skill.canTrait, 'is-trait'],
  ];
  const castButtons = modes.map(([mode, label, costLabel, available, cls]) => {
    const locked = !skill.canUse || !available;
    const attrs = [`data-id="${h(skill.skillId)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`, `data-mode="${h(mode)}"`];
    if (locked) attrs.push('data-job-locked');
    if (locked || state.pendingReply) attrs.push('disabled');
    return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button cast-btn ${cls}" data-act="job-use" ${attrs.join(' ')}>
      <span>${h(label)}</span><small class="dossier-mono">${h(costLabel)}</small>
    </button>`;
  }).join('');
  return `<section class="advance-box is-ready job-trial-skill" aria-label="입문 시험 수습 시연">
    <div class="advance-head">
      <strong>입문 시연 · ${h(skill.skillName)}</strong>
      <span class="advance-badge dossier-mono">${h(skill.jobName)} · ${h(skill.placeName)}</span>
    </div>
    <p class="skill-desc">${h(skill.text)}</p>
    <small class="job-story-help">스승 ${h(skill.mentor)} 앞에서 기술을 시연하면 롤플레이 장면으로 이어진다.</small>
    ${!skill.canUse && skill.reason ? `<small class="skill-block-reason">${h(skill.reason)}</small>` : ''}
    <div class="skill-cast-bar sb-job-actions" role="group" aria-label="${h(skill.skillName)} 입문 시연">${castButtons}</div>
  </section>`;
}

function skillList(state, view) {
  if (!view.skills.length) return '';
  const effects = {
    insight:'단서 조사', focus:'조우 해결', guard:'방호 · HP 회복',
    recover:'HP 회복', rally:'준비 · MP 회복',
  };
  const cards = view.skills.map((skill, idx) => {
    const tactical=!usesLegacyCombatRules(state),engaged=tactical&&combatEngaged(state),combat=tactical?combatSkillProfile(state,skill.id):null;
    const prepared=combatLoadout(state).includes(skill.id);
    const isAwakening = skill.kind === '각성기';
    const onCd = skill.remaining > 0;
    const modes = [
      ['standard', '기본 사용', fieldManaLabel(skill), true, ''],
      ['ability', '이능 응용', fieldManaLabel(skill,true), skill.canAbility && view.mana.current >= skill.abilityCost, 'is-ability'],
      ['trait', '형질 응용', fieldManaLabel(skill), skill.canTrait, 'is-trait'],
    ];
    const castButtons = modes.map(([mode, label, costLabel, available, cls]) => {
      const combatMode=engaged?combatSkillProfile(state,skill.id,mode):null;
      const locked = engaged?!combatMode.canUse:!skill.canUse || !available;
      const attrs = [`data-id="${h(skill.id)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`, `data-mode="${h(mode)}"`];
      if (locked) attrs.push('data-job-locked');
      if (locked || state.pendingReply) attrs.push('disabled');
      return `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button cast-btn ${cls}" data-act="job-use" ${attrs.join(' ')}>
        <span>${h(label)}</span><small class="dossier-mono">${h(combatMode?skillManaLabel(combatMode)+' · '+combatMode.cooldown+'공방 대기':costLabel)}</small>
      </button>`;
    }).join('');
    const mastery = skill.mastered ? (view.stage === 7 ? '전승' : '개척기') : '';
    return `<details class="skill-card${isAwakening ? ' is-awakening' : ''}${skill.trialDemo ? ' is-trial-demo' : ''}" data-notebook-detail="job-skill-${h(skill.id)}"${idx === 0 || skill.trialDemo ? ' open' : ''}>
      <summary class="skill-summary">
        <div class="skill-ico-box">
          ${jobGlyph('ef-' + skill.effect, 20)}
          <span class="skill-lv-tag dossier-mono">${h(skill.level)}</span>
        </div>
        <div class="skill-main">
          <div class="skill-title-row">
            <strong>${h(skill.name)}</strong>
            <span class="skill-leds dossier-mono">
              <span class="syn-led${skill.canAbility ? ' is-on-ability' : ''}" title="${h(skill.abilitySource || '이능 조건 미충족')}">이능</span>
              <span class="syn-led${skill.canTrait ? ' is-on-trait' : ''}" title="${h(skill.traitSource || '형질 조건 미충족')}">형질</span>
            </span>
          </div>
          <div class="skill-pills">
            ${skill.trialDemo ? `<span class="micro-pill is-point">시험 시연 차례</span>` : ''}
            ${skill.combat ? `<span class="micro-pill is-point">${h(roleHeading(roleSpec(skill.combat, skill.tier)))}</span>` : ''}
            <span class="micro-pill is-sub">${jobGlyph('ef-' + skill.effect, 11)}현장 · ${h(effects[skill.effect] || skill.kind)}</span>
            <span class="micro-pill dossier-mono">${h(fieldManaLabel(skill))}</span>
            ${onCd ? `<span class="micro-pill is-warn dossier-mono">대기 ${h(skill.remaining)}T</span>` : `<span class="micro-pill dossier-mono">쿨 ${h(skill.cooldown)}T</span>`}
            ${mastery ? `<span class="micro-pill is-point">${h(mastery)}</span>` : ''}
          </div>
        </div>
        <span class="skill-chev" aria-hidden="true">›</span>
      </summary>
      <div class="skill-drawer">
        ${skill.combat ? skillSheetHTML(state, {spec: roleSpec(skill.combat, skill.tier, {bonus: (skill.mastered ? 0.2 * (view.stage === 7 ? 2 : 1) : 0) + vowEffects(state.career).skillBonus, trait: skill.tier >= 2 ? branchTraitId(state.career, state.career.branchId) : null}),
          attack: attackFor(catalogJobs.get(state.career.jobId)),
          flexStat: flexAttackFor(state.career.branchId, skill.id) === attackFor(catalogJobs.get(state.career.jobId)),
          field: fieldText(skill.effect, skill.effectivePower),
          ...(combat?.skillRoles ? {mpCost: combat.mpCost, cooldown: combat.cooldown, manaSlots:combat.manaSlots} : {})}) : `<p class="skill-desc">${h(skill.text)}</p>`}
        ${tactical?`<p>전투 준비 · ${h(combat.stat)}${combat.remaining?' · 남은 대기 '+h(combat.remaining)+'공방':''}</p>
        <button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="combat-loadout" data-id="${h(skill.id)}" aria-pressed="${prepared}"${engaged||state.pendingReply||(!prepared&&combatLoadout(state).length>=3)?' disabled':''}>${prepared?'전투 준비에서 빼기':'전투 기술로 준비'}</button>`:''}
        <div class="skill-syn-list">
          ${skill.ability ? `<div class="skill-syn-row ability${skill.canAbility ? ' is-match' : ''}"><b>이능</b><span>${h(skill.abilitySource || '조건 미충족')} · ${h(skill.ability)}${skill.canAbility && view.mana.current < skill.abilityCost ? ' (MP 부족)' : ''}</span></div>` : ''}
          ${skill.trait ? `<div class="skill-syn-row trait${skill.canTrait ? ' is-match' : ''}"><b>형질</b><span>${h(skill.traitSource || '조건 미충족')} · ${h(skill.trait)}${skill.minimumStrength ? ' (강도 수치 기입 시 ' + skill.minimumStrength + ' 이상)' : ''}</span></div>` : ''}
        </div>
        ${!skill.canUse && skill.reason ? `<small class="skill-block-reason">${h(skill.reason)}</small>` : ''}
        <div class="skill-cast-bar sb-job-actions" role="group" aria-label="${h(skill.name)} 사용 방식">${castButtons}</div>
      </div>
    </details>`;
  }).join('');

  const missing = [!view.affinities.ability && '이능', !view.affinities.trait && '생체 형질'].filter(Boolean);
  return `<div class="sb-block-label dossier-mono job-sec-kicker"><span>JOB SKILLS · 직업 기술</span><span>${view.skills.length}개 습득</span></div>
    ${missing.length ? `<small class="job-syn-missing">${h(missing.join(' · '))} 응용은 해당 등반자 설정이 필요합니다.</small>` : ''}
    <div class="skill-deck">${healerGuardCard(state, view)}${cards}</div>`;
}

function weaponStanceGrid(state, view) {
  if (view.canClaimWeapons) {
    return `<div class="weapon-claim-row">${command('견습 무기 받기', 'job-equip', 'main', state, view, false, null, 'sb-job-button cand-confirm-btn')}</div>`;
  }
  const mainIcon = equipmentIcon(view.weapon);
  const sideIcon = equipmentIcon(view.sidearm);
  const slots = [
    ['main', '주무기', view.weapon, mainIcon, '공격 +10% · XP +5', ''],
    ['side', '보조 무기', view.sidearm, sideIcon, '절약 +1 · 쿨 -1', 'is-side'],
  ];
  return `<div class="weapon-stance-grid" role="group" aria-label="전직 무기 스탠스 교체">${slots.map(([slot, role, name, ico, buff, cls]) => {
    const active = view.activeWeaponSlot === slot;
    const owned = view.ownedWeaponSlots[slot];
    const inner = `
      <div class="weapon-stance-ico">${ico ? `<img class="px" src="${h(ico)}" width="16" height="16" alt="" loading="lazy">` : ''}</div>
      <div class="weapon-stance-info">
        <div class="weapon-stance-role dossier-mono"><span>${h(role)}</span><span>${active ? dsIcon('check',{size:'xs'})+'장착' : owned ? '교체' : '미보유'}</span></div>
        <span class="weapon-stance-name">${h(name)}</span>
        <span class="weapon-stance-buff">${h(buff)}</span>
      </div>`;
    if (active) {
      return `<div class="weapon-stance-btn ${cls} is-active" aria-current="true">${inner}</div>`;
    }
    const swapUsed = weaponSwapUsed(state);
    const disabled = !owned || state.pendingReply || swapUsed ? ' data-job-locked disabled' : '';
    return `<button type="button" class="weapon-stance-btn ${cls}" data-act="job-equip" data-id="${slot}" data-turn="${h(state.turn)}" data-job-stage="${h(view.stage)}" aria-label="${h(role + ' ' + name + (owned ? '로 교체' : ' 미보유'))}"${swapUsed ? ' title="이번 라운드에는 이미 무기를 바꿨습니다."' : ''}${disabled}>${inner}</button>`;
  }).join('')}</div>`;
}

export function renderJobNotebook(state, view) {
  const nextLabel = milestoneFullLabels.find(([level]) => level === view.nextLevel)?.[1] || '';
  const career = [view.job?.name, view.branch?.name].filter(name => name && name !== view.title);
  const conditions = {100:'100층 귀환자의 인장 획득', 150:'101층 이후 첫 탐사', 200:'200층 정상 조우 완료'};
  const progressPct = view.stage > 0 ? Math.min(86, ((view.stage - 1) / 6) * 86) : 0;

  const milestoneNodes = JOB_MILESTONES.map(([level, shortLabel], index) => {
    const step = index + 1;
    const isDone = step < view.stage;
    const isCurrent = step === view.stage;
    const isReady = step === view.stage + 1 && view.canAdvance;
    const cls = isDone ? 'is-done' : isCurrent ? 'is-current' : isReady ? 'is-ready' : '';
    const full = milestoneFullLabels[index][1];
    const cond = conditions[level] ? ` · ${conditions[level]}` : '';
    return `<div class="ms-node ${cls}" title="Lv.${level} ${h(full)}${h(cond)}"${isCurrent ? ' aria-current="step"' : ''}>
      <span class="ms-dot"></span><span class="ms-lv dossier-mono">${level}</span>
    </div>`;
  }).join('');

  const roadmapItems = milestoneFullLabels.map(([level, label], index) =>
    `<li${index + 1 === view.stage ? ' aria-current="step"' : ''}><b class="dossier-mono">Lv.${level}</b> ${h(label)}${conditions[level] ? ' · ' + h(conditions[level]) : ''}</li>`
  ).join('');

  const activeJob = view.branch || view.job;
  const noviceIcon = activeJob ? null : equipmentIcon(view.equippedWeapon || view.weapon);
  const lastUse = view.lastUse;
  const modeNames = {standard:'기본', ability:'이능 응용', trait:'형질 응용'};
  const xpText = view.nextXp ? `${view.xp}/${view.nextXp} XP` : `MAX (+${view.surplusXp} XP)`;

  const manaStrip = view.stage ? (() => {
    const maxMp = view.mana.maximum;
    const pct = maxMp ? Math.min(100, Math.round(100 * view.mana.current / maxMp)) : 0;
    const slots=view.mana.slots;
    const label = slots?'마나 슬롯':view.mana.sheet ? '시트 MP' : '원정 마나';
    return `<div class="job-mana-strip">
      <div class="job-mana-meta">
        <div class="job-mana-top dossier-mono"><span>${label} (호흡 정비 ${slots?'+1칸':'+4'})</span><b>${slots?slots.current+' / '+slots.maximum+'칸':h(view.mana.current)+' / '+h(maxMp ?? '미기록')+' MP'}</b></div>
        ${slots?manaSlotPips(slots):`<div class="job-mana-bar"><div class="job-mana-fill" style="width:${pct}%"></div></div>`}
      </div>
      ${command('호흡 정비', 'job-rest', 'mana', state, view, maxMp === null || view.mana.current >= maxMp, null, 'sb-job-button job-rest-btn')}
    </div>`;
  })() : '';

  const sheetTraitsText = view.traits.type || view.traits.strength !== null || view.traits.senses.length
    ? [view.traits.type, ...view.traits.senses, view.traits.strength === null ? '' : '강도 ' + view.traits.strength].filter(Boolean).join(' · ')
    : '';

  return `<section class="sb-job" aria-label="원정 직업과 기술">
    <section class="job-hero">
      <div class="job-hero-top">
        <div class="job-emblem">
          ${activeJob ? jobEmblemHTML(activeJob.id, 32) : noviceIcon ? `<img class="px" src="${h(noviceIcon)}" width="32" height="32" alt="" loading="lazy">` : ''}
          ${!activeJob ? `<span class="job-emblem-slot dossier-mono">${view.activeWeaponSlot === 'side' ? 'SIDE' : 'MAIN'}</span>` : ''}
        </div>
        <div class="job-hero-meta">
          <div class="job-hero-kicker dossier-mono">
            <small>원정 직업 · Lv.${h(view.level)}</small>
            <span class="job-xp-pill">${h(xpText)}</span>
          </div>
          <h3 class="job-hero-title" tabindex="-1" data-job-heading>${h(view.title || view.branch?.name || view.job?.name || '견습 등반자')}</h3>
          <div class="job-crumb">
            ${career.length ? `<span>${h(career.join(' › '))}</span>` : ''}
            ${view.training ? `<span class="stat-chip dossier-mono">${h(trainingBadge(view.training))}</span>` : ''}
          </div>
        </div>
      </div>

      ${view.level === 200 ? `<p class="job-mastery-note">초과 ${h(view.masteryStep)} XP마다 선택한 개척기 위력 +1 (최대 +2) · 현재 +${h(view.masteryBonus)}</p>` : ''}

      <div class="milestone-wrap">
        <div class="milestone-head dossier-mono">
          <span>전직 단계</span>
          <span class="milestone-next-pill${view.canAdvance ? ' is-ready' : ''}">${view.nextLevel ? `NEXT · Lv.${h(view.nextLevel)} ${h(nextLabel)}` : 'MAX TIER'}</span>
        </div>
        <div class="milestone-track" aria-label="전직 7단계 진행도">
          <div class="milestone-progress-line" style="width:${progressPct}%"></div>
          ${milestoneNodes}
        </div>
      </div>

      <details class="sb-detail job-info-details" data-notebook-detail="job-milestones">
        <summary class="job-info-summary dossier-mono"><span>전직 조건 · 무기/기술 규칙 ⓘ</span></summary>
        <div class="job-rule-drawer">
          <div><b>주무기</b>: 라운드 전투 직접 공격 피해 +10%(최소 +1) · 관찰·해결 기술로 주 단서나 조우 완료 시 경험치 +5</div>
          <div><b>전투 중 교체</b>: 주무기 ↔ 보조 무기만, 라운드당 1번. 바꾼 라운드에는 무기 효과가 없고 다음 라운드부터 붙는다</div>
          <div><b>보조 무기</b>: 절약 +1 · 각성기 대기 -1. 절약 합계 2부터 1칸 감소 (스킬 최소 1칸)</div>
          <div><b>여러 직업</b>: Lv.15·50·100·150에 직업 칸이 하나씩 열린다. 전투 밖에서 언제든 바꾸고 턴은 들지 않는다. 둘째 직업부터는 그 직업으로 받은 XP(숙련치)가 차야 전직·각성한다</div>
          <div><b>기술 응용</b>: 이능 응용 위력 +1 · 형질 응용 대기 -1턴 (1턴 소모)</div>
          ${view.training ? `<div><b>수련</b>: ${h(trainingDetail(view.training))}</div>` : ''}
          ${sheetTraitsText ? `<div><b>시트 형질</b>: ${h(sheetTraitsText)}</div>` : ''}
          <ol class="sb-job-roadmap">${roadmapItems}</ol>
        </div>
      </details>
    </section>

    ${jobRosterSection(state, view)}
    ${vowSection(state)}
    ${traitSection(state)}
    ${weaponStanceGrid(state, view)}
    ${manaStrip}
    ${choiceList(state, view)}
    ${mentorStories(state)}
    ${trialSkillSection(state, view)}
    ${!usesLegacyCombatRules(state)?`<section class="advance-box" aria-label="전투 준비 기술"><strong>전투 준비 · ${combatLoadout(state).length}/3</strong><p>${combatLoadout(state).map(id=>learnedCombatSkills(state).find(row=>row.id===id)?.name).filter(Boolean).map(h).join(' · ')||'전투에 사용할 기술을 아래에서 골라 주세요.'}</p><small>${combatEngaged(state)?'교전 중에는 준비 구성이 고정됩니다.':'배운 기술을 최대 3개 준비할 수 있습니다. 준비 변경은 턴을 쓰지 않습니다.'}</small></section>`:''}
    ${crossSkillList(state)}
    ${skillList(state, view)}
    ${view.prepared ? `<div class="job-status-foot is-buff"><b>준비됨</b> · 다음 판정·현장 발견에 ${h(view.prepared.name)} (위력 ${h(view.prepared.power)}) 적용</div>` : ''}
    ${lastUse ? `<small class="job-last-use dossier-mono">최근 사용 · ${h(lastUse.turn)}턴 · ${h(lastUse.name)} · ${h(modeNames[lastUse.mode])}</small>` : ''}
  </section>`;
}

// 등반 서약. 직업이 없어도 맺을 수 있어 배운 직업 줄 아래에 늘 둔다.
function vowSection(state) {
  const view = vowView(state);
  const attrs = `data-slot="${h(state.id)}" data-revision="${h(state.field.revision)}"`;
  const status = view.current ? view.current.name : view.restDays ? `쉬는 중 · ${view.restDays}일 남음` : '맺지 않음';
  const items = view.rows.map(row => {
    const button = row.active
      ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="vow-break" ${attrs}${view.canBreak ? '' : ' disabled'} title="${h(view.breakReason || '내려놓으면 모험 시간 30일 뒤에 새 서약을 맺을 수 있다')}">내려놓기</button>`
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="vow-take" data-id="${h(row.id)}" data-name="${h(row.name)}" ${attrs}${row.canTake ? '' : ' disabled'} title="${h(row.blocked || row.name + ' 맺기')}">맺기</button>`;
    return `<li class="job-vow-row${row.active ? ' is-active' : ''}" data-vow="${h(row.id)}">
        <span class="job-learn-head"><b>${h(row.name)}</b><small class="dossier-mono">${h(row.active ? '맺음' : row.line)}</small></span>
        <small>제약 · ${h(row.limit)}</small>
        <small>보상 · ${h(row.reward)}</small>
        ${button}
      </li>`;
  }).join('');
  return renderDisclosure({
    className: 'sb-detail job-learn-box job-vow-box',
    attrs: 'data-notebook-detail="job-vow"',
    open: false,
    summaryHTML: `<strong>등반 서약</strong><span class="dossier-mono">${h(status)}</span>`,
    bodyHTML: `<p class="job-learn-note">제약 하나를 스스로 지고 보상 하나를 받는다. 한 번에 하나만 맺는다. 내려놓으면 모험 시간 30일 뒤에야 새 서약을 맺는다. 전투 효과는 라운드 전투에 붙는다.</p>
      <ul class="job-learn-list">${items}</ul>`,
  });
}

// 갈래 특성. 전직한 뒤(지금 직업의 갈래)에만 보인다. 역할군에 딸린 두 특성 가운데 하나를 고른다.
function traitSection(state) {
  const view = branchTraitView(state);
  if (!view) return '';
  const attrs = `data-slot="${h(state.id)}" data-revision="${h(state.field.revision)}" data-branch="${h(view.branchId)}"`;
  const chosen = view.rows.find(row => row.active);
  const items = view.rows.map(row => `<li class="job-vow-row${row.active ? ' is-active' : ''}" data-trait="${h(row.id)}">
        <span class="job-learn-head"><b>${h(row.name)}</b>${row.active ? '<small class="dossier-mono">고름</small>' : ''}</span>
        <small>${h(row.text)}</small>
        ${row.active ? '' : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm sb-job-button" data-act="trait-choose" data-id="${h(row.id)}" data-name="${h(row.name)}" ${attrs}${row.canTake ? '' : ' disabled'} title="${h(row.blocked || row.name + ' 고르기')}">${chosen ? '바꾸기' : '고르기'}</button>`}
      </li>`).join('');
  return renderDisclosure({
    className: 'sb-detail job-learn-box job-trait-box',
    attrs: 'data-notebook-detail="job-trait"',
    open: false,
    summaryHTML: `<strong>갈래 특성</strong><span class="dossier-mono">${h(chosen ? chosen.name : '고르지 않음')}</span>`,
    bodyHTML: `<p class="job-learn-note">${h(view.branchName)}(${h(view.roleLabel)})의 기술이 기우는 쪽을 고른다. 전문직 기술과 각성기에 붙고 기본직 기술에는 붙지 않는다. 고른 뒤 모험 시간 30일이 지나야 바꿀 수 있다${view.restDays ? ` (지금 ${h(view.restDays)}일 남음)` : ''}.</p>
      <ul class="job-learn-list">${items}</ul>`,
  });
}

export function applyTraitAction(state, {id, branch, slot, revision}) {
  if (slot !== state.id) throw Error('현재 등반자의 수첩을 다시 열어 주세요.');
  const result = chooseBranchTrait(state, branch, id, Number(revision));
  if (!result.ok) throw Error(result.reason);
  return result;
}

export function applyVowAction(state, {act, id, slot, revision}) {
  if (slot !== state.id) throw Error('현재 등반자의 수첩을 다시 열어 주세요.');
  const result = act === 'vow-take' ? takeVow(state, id, Number(revision)) : breakVow(state, Number(revision));
  if (!result.ok) throw Error(result.reason);
  return result;
}

export function applyNotebookJobAction(state, data) {
  if (Number(data.turn) !== state.turn || Number(data.jobStage) !== getJobView(state).stage) {
    throw Error('원정 기록이 바뀌었어. 현재 직업과 기술을 다시 확인해 줘.');
  }
  let result;
  if (data.act === 'job-advance') result = advanceJob(state, data.id);
  else if (data.act === 'job-equip') result = equipJobWeapon(state, data.id);
  else if (data.act === 'job-use') result = useJobSkill(state, data.id, data.mode);
  else if (data.act === 'job-rest') result = restJobMana(state);
  else if (data.act === 'job-learn') result = learnJob(state, data.id);
  else if (data.act === 'job-switch') result = switchJob(state, data.id);
  else throw Error('알 수 없는 직업 행동이야.');
  if (!result.ok) throw Error(result.reason);
  return result;
}
