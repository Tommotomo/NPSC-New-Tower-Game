import {escapeHTML as h,renderDisclosure} from './shared.js';
import {personalStories} from '../game/personal-stories.js';
import {relationshipValue} from '../game/relationship-value.js';
import {partyRoster} from '../game/party.js';
import {AFFINITY_PERK_TIERS, TRUST_PERK_TIERS, perkSpecForRecord} from '../game/affinity-perks.js';

const signed = points => points > 0 ? '+'+points : String(points);

// 인연 기록과 편지함은 같은 수치를 표시한다. 신뢰가 없는 이전 기록만 호감도를 쓴다.
export function relationshipMetric(record) {
  const isTrust = Number.isInteger(record?.trust);
  const value = relationshipValue(record, null);
  if (value === null) return null;
  const label = isTrust ? '신뢰' : '호감도';
  return {
    value,
    isTrust,
    label,
    text: `${label} ${value}${isTrust ? '/100' : '점'}`,
    stage: record.stage || '',
    confirmed: Boolean(record.confirmed),
    pct: Math.max(0, Math.min(100, isTrust ? value : Math.abs(value))),
    isNegative: !isTrust && value < 0,
  };
}

// Use the same eligibility as a private conversation. A locked row has no story text.
export function personalStoryReading(name,record,scope,state) {
  const rows=personalStories(name,record,state.player);
  if (!rows.length) return '';
  const count=rows.filter(row=>row.open).length;
  const focus=state.encounter || state.companion;
  const present=count && focus===name ? partyRoster(state).present : [];
  const alone=present.length===1 && present[0]===name;
  const ready=alone && !state.pendingReply;
  const hint=!count ? '' : state.pendingReply ? '장면이 끝나면 질문을 쓸 수 있어요.'
    : ready ? '키워드를 눌러 질문을 쓰고, 원하는 말투로 고쳐 보내세요.'
    : name==='채이레' && present.includes('위새봄') ? '신뢰 61부터 새봄을 먼저 보내고 이레와 둘이 있을 때 물어보세요.'
    : '단둘이 대화할 때 질문을 쓸 수 있어요.';
  const items=rows.map((row,i)=>{
    if (!row.open) return '<div class="story-cue is-locked"><span>'+h(row.condition)+'에 '+(i?'두 번째':'첫')+' 키워드 공개</span></div>';
    const label=ready ? '질문 쓰기' : row.condition;
    return '<button type="button" class="story-cue" data-act="ask-story-keyword" data-name="'+h(name)+'" data-keyword="'+i+
      '" aria-label="'+h(name)+' · '+h(row.keyword)+' 질문 쓰기"'+(ready?'':' disabled')+'><strong>'+h(row.keyword)+'</strong><span>'+label+'</span></button>';
  }).join('');
  const keywords='<section class="story-keywords" aria-label="'+h(name)+' 비밀 키워드"><div class="story-keywords-head"><b>비밀 키워드</b><span>'+count+' / '+rows.length+
    '</span></div>'+items+(hint?'<p>'+h(hint)+'</p>':'')+'</section>';
  // Keep the full texts behind a separate, deliberate disclosure.
  if (!count) return keywords;
  const body=rows.filter(row=>row.open).map(row=>
    '<p><strong>'+h(row.title)+'</strong></p><p>'+h(row.scene)+'</p><p>“'+h(row.line)+'”</p>'+
      (row.margin ? '<p><strong>플레이어만 읽는 여백</strong><br>'+h(row.margin)+'</p>' : '')).join('');
  return keywords+renderDisclosure({summary:'둘만의 이야기 · '+count+'/'+rows.length+' · 전문 보기',
    attrs:'data-notebook-detail="story:'+scope+':'+h(name)+'"',
    bodyHTML:'<div class="archive-prose">'+body+'</div>'});
}

function renderPerkBadges(spec, {travelling = null, alive = true} = {}) {
  if (spec.isNegative) {
    return '<div class="affinity-perks is-inactive"><small class="affinity-perk-status">동행 패시브 · 관계 악화로 비활성</small></div>';
  }
  const statusLabel = travelling === true && !alive
    ? '행동 불능 · 치료 후 재발동'
    : travelling === false
      ? '동행 시 발동'
      : '동행 패시브';
  const chips = spec.activeBadges.length
    ? spec.activeBadges.map(badge => `<span class="affinity-perk-chip dossier-mono">${h(badge)}</span>`).join('')
    : '<span class="affinity-perk-chip is-muted dossier-mono">기본 방어 +1</span>';
  const nextLine = spec.nextUnlock
    ? `<small class="affinity-perk-next">해금 예정 · ${h(spec.nextUnlock.stage)}${spec.nextUnlock.minScore != null ? ` (${h(signed(spec.nextUnlock.minScore))}점)` : ''} — ${h(spec.nextUnlock.summary)}</small>`
    : '';
  const inactiveClass = travelling === true && !alive ? ' is-inactive' : travelling === false ? ' is-standby' : '';
  return `<div class="affinity-perks${inactiveClass}">
    <div class="affinity-perk-head"><small class="affinity-perk-status">${h(statusLabel)}</small><div class="affinity-perk-chips">${chips}</div></div>
    ${nextLine}
  </div>`;
}

export function affinityPerkRoadmap(record, {travelling = false, alive = true} = {}) {
  const spec = perkSpecForRecord(record);
  const rows = (record?.trust===undefined ? AFFINITY_PERK_TIERS : TRUST_PERK_TIERS).map(tier => {
    const unlocked = !spec.isNegative && (tier.romantic ? spec.isRomantic : spec.effectiveScore >= tier.minScore);
    const active = unlocked && travelling && alive;
    const stateLabel = active ? '활성' : unlocked ? (travelling && !alive ? '치료 필요' : '동행 시 활성') : '미해금';
    const stateClass = active ? 'is-active' : unlocked ? 'is-unlocked' : 'is-locked';
    const stateTone = active ? 'success' : unlocked ? (travelling && !alive ? 'warning' : 'info') : 'neutral';
    const reqText = tier.romantic ? '확정 관계' : `${signed(tier.minScore)}점+`;
    return `<li class="affinity-roadmap-row ${stateClass}" data-perk-tier="${h(tier.id)}">
      <div class="affinity-roadmap-head">
        <b class="affinity-roadmap-stage">${h(tier.stage)}</b>
        <span class="affinity-roadmap-req dossier-mono">${h(reqText)}</span>
        <span class="ds-badge ds-badge--status affinity-roadmap-state dossier-mono" data-tone="${stateTone}">${h(stateLabel)}</span>
      </div>
      <p class="affinity-roadmap-desc">${h(tier.summary)}</p>
    </li>`;
  }).join('');
  return `<ul class="affinity-perk-roadmap" aria-label="${record?.trust===undefined ? '호감도' : '신뢰'} 단계별 동행 패시브">${rows}</ul>`;
}

export function affinityReading(record, {showNext=false, showPerks=showNext, travelling=null, alive=true}={}) {
  if (!record) return '';
  const {stage,score,nextStage,nextScore} = record;
  const spec = showPerks ? perkSpecForRecord(record) : null;
  const perksHTML = spec ? renderPerkBadges(spec, {travelling, alive}) : '';
  if (Number.isInteger(record.trust)) {
    const profile=perkSpecForRecord(record),next=profile.nextUnlock;
    const hint=showNext ? profile.isNegative ? '관계 악화 · 협력을 다시 받아들이는 계기가 필요해.'
      : next ? `다음 공통 혜택 · ${next.stage}` : '모든 공통 신뢰 혜택 해금' : '';
    return `<div class="affinity-reading"><div class="affinity-labels"><strong>${h(stage)}</strong><span>${record.confirmed ? '확정된 관계 · ' : ''}신뢰 ${h(record.trust)} / 100</span></div>
      <div class="affinity-track" aria-hidden="true"><div class="is-positive" style="left:0;width:${record.trust}%"></div></div>
      ${hint ? '<small class="affinity-next">'+h(hint)+'</small>' : ''}${perksHTML}</div>`;
  }
  if (nextScore === null && stage !== '절친') {
    return '<div class="affinity-reading"><div class="affinity-labels"><strong>'+h(stage)+'</strong><span>확정된 관계 · 호감도 '+h(signed(score))+'점</span></div>'+perksHTML+'</div>';
  }
  let hint = '';
  if (showNext) {
    if (nextScore !== null) hint = (score < 0 ? '관계 회복' : '다음 단계')+' · '+nextStage+' ('+signed(nextScore)+'점)';
    else hint = score === 100 ? '호감도 만점 · 연인은 두 사람이 사귀기로 한 장면에서 기록돼.' : '최고 관계 단계';
  }
  return `<div class="affinity-reading">
    <div class="affinity-labels"><strong>${h(stage)}</strong><span>호감도 ${h(signed(score))}점</span></div>
    <div class="affinity-track" aria-hidden="true"><div class="${score<0 ? 'is-negative' : 'is-positive'}" style="width:${Math.abs(score)/2}%"></div></div>
    ${hint ? '<small class="affinity-next">'+h(hint)+'</small>' : ''}
    ${perksHTML}</div>`;
}
