import {historyList} from './history-pages.js';
// 등반자 수첩 Ⅲ 인연 · 기록: 내력(프로필), 일행과 만난 사람, 임무.
// 일행 조작·인물 기록·인연 행은 기존 화면이 그린 것을 조각으로 옮겨 쓰고, 임무는 현장 수첩과 같은 자료로 새로 그린다.
import {escapeHTML as h} from './shared.js';
import {npcPortrait, operatorPortrait} from './tactical-intel.js';
import {partyControls} from './party-controls.js';
import {buildRelationEntries, relationRowHTML, wrapRemovableRelationRow} from './status-notebook.js';
import {jobRecordSection} from './job-record.js';
import {playerAnswers} from './player-editor.js';
import {sourceSceneLink} from './scene-archive.js';
import {affinityReading} from './affinity.js';
import {companionView} from './views.js';
import {companionPatronageBlock, patronageSouvenirShelf} from './companion-patronage.js';
import {fieldView} from '../game/field-kit.js';
import {homeCitySpec, homeDwellingName} from '../game/home-city.js';
import {partyRoster, MAX_PARTY_SIZE} from '../game/party.js';
import {companionHealth} from '../game/party-health.js';
import {slices, plainWords, plainText} from './climber-book-growth.js';
import {ARROW, questSettles} from './climber-book.js';

// ---------------------------------------------------------------- 왼쪽: 내력
function profile(state, model) {
  const fields = new Map(model.identity.fields.map(([id, , value]) => [id, value]));
  const facts = [model.identity.description, model.identity.gender, fields.get('bio')].filter(Boolean).join(' · ');
  const homeSpec = state ? homeCitySpec(state) : null;
  const homeDwelling = state ? homeDwellingName(state, homeSpec) : '';
  const homeLabel = homeSpec ? `${homeSpec.cityName} · ${homeDwelling}` : homeDwelling;
  const rows = [['등반 동기', fields.get('origin'), true], ['이능', fields.get('ability')], ['칭호', fields.get('title')], ['거처', homeLabel]]
    .filter(([, value]) => value).map(([label, value, serif]) => `<div><dt><i class="cb-star">✦</i>${h(label)}</dt><dd${serif ? ' class="is-serif"' : ''}>${h(value)}</dd></div>`).join('');
  const record = slices(jobRecordSection(state));
  const shelf = record.pick ? record.pick('.job-record-shelf') : '';
  const count = record.pick ? (record.node('.job-record-count')?.textContent || '').replace(/^기념품\s*/u, '') : '';
  const locked = state.pendingReply ? ' disabled title="진행 중인 장면을 마친 뒤 편집할 수 있다."' : '';
  return `<section class="cb-col cb-profile" aria-label="등반자 기록">
    <div class="cb-profile-space" aria-hidden="true">${operatorPortrait(state?.player, {body: true})}</div>
    <div class="cb-profile-body">
    <i class="cb-en">Profile</i>
    <h2 class="cb-name is-md">${h(model.identity.name)}</h2>
    ${facts ? `<p class="cb-profile-facts">${h(facts)}</p>` : ''}
    <dl class="cb-facts">${rows}</dl>
    ${shelf ? `<div class="cb-keepsakes"><p class="cb-kicker"><i class="cb-star">✦</i>스승의 기념품${count ? ` <b>${h(count)}</b>` : ''}</p>${shelf}</div>` : ''}
    ${patronageSouvenirShelf(state)}
    <div class="cb-profile-acts"><button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="book-edit-profile"${locked}>프로필 편집</button></div>
    <details class="cb-backstory" data-notebook-detail="book-backstory"><summary>인물상 · 배경 전문${ARROW}</summary><div class="cb-answers">${playerAnswers(state.player, model.career.level)}</div></details>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- 가운데: 인연
function trustOf(record) {
  if (!record) return null;
  const value = record.trust ?? record.score ?? 0;
  return {value, label: record.trust !== undefined ? '신뢰' : '호감', stage: record.stage || ''};
}

function mateCard(state, model, name, actions, selected) {
  const trust = trustOf(model.affinities.get(name));
  const health = companionHealth(state, name);
  const down = health && health.current <= 0;
  const pct = trust ? Math.max(0, Math.min(100, Math.abs(trust.value))) : 0;
  // 함께 걷는 동안 받는 혜택을 한 줄로.
  const perks = slices(affinityReading(model.affinities.get(name), {showNext: true, travelling: true, alive: !down}));
  const perkLine = perks.nodes ? perks.nodes('.affinity-perk-chip').map(node => plainText(node.textContent.trim())).join(' · ') : '';
  const gearEntry = (model.companionEquipment || []).find(entry => entry.name === name) || null;
  const gearTag = gearEntry
    ? (gearEntry.canEquip
      ? `<span class="ds-badge ds-badge--status cb-mate-gear dossier-mono" data-tone="info" title="${h(name)} 착용 장비 ${gearEntry.equippedCount}/${gearEntry.slots.length}">장비 ${h(gearEntry.equippedCount)}/${h(gearEntry.slots.length)}</span>`
      : gearEntry.equippedCount > 0
        ? `<span class="ds-badge ds-badge--status cb-mate-gear is-muted dossier-mono" data-tone="neutral" title="${h(gearEntry.reason)}">장비 ${h(gearEntry.equippedCount)}</span>`
        : `<span class="ds-badge ds-badge--status cb-mate-gear is-muted dossier-mono" data-tone="neutral" title="${h(gearEntry.reason)}">장비 60+</span>`)
    : '';
  return `<article class="cb-mate${selected ? ' is-selected' : ''}" data-party-member="${h(name)}">
    <button type="button" class="cb-mate-face" data-act="book-person" data-id="${h(name)}" aria-pressed="${selected}" aria-label="${h(name)} 인물 기록 ${selected ? '접기' : '보기'}">
      ${npcPortrait(name, state, {size: 'm'})}
      ${trust?.stage ? `<span class="cb-mate-stage">${h(trust.stage)}</span>` : ''}
      <span class="cb-mate-name"><b>${h(name)}</b>${health ? `<small>${down ? '전투 불능' : `체력 ${h(health.current)} / ${h(health.maximum)}`}</small>` : ''}</span>
    </button>
    <div class="cb-mate-body">
      ${trust ? `<p class="cb-mate-trust"><small>${trust.label}</small><b>${h(trust.value)}</b><i> / 100</i>${trust.stage ? `<em>${h(trust.stage)}</em>` : ''}${gearTag}</p><span class="cb-bar"><i style="width:${pct}%"></i></span>` : `<p class="cb-mate-trust"><small>아직 쌓인 신뢰 기록이 없다</small>${gearTag}</p>`}
      ${perkLine ? `<p class="cb-mate-perks">${h(perkLine)}</p>` : ''}
      <div class="ds-btn-group cb-mate-acts" data-layout="hug">${actions}</div>
    </div>
  </article>`;
}

// 고른 사람의 인물 기록(옛 동반자 창의 내용)
function personRecord(state, model, name) {
  const view = slices(companionView({state, places: [{id: state.place, name: model.place.location}], selectedCompanion: name}));
  if (!view.pick || view.node('.companion-profile')?.dataset.companionProfile !== name) return '';
  plainWords(view.root);
  const sheet = view.node('.vx-partner');
  for (const drop of sheet.querySelectorAll('.companion-profile-picker, .party-arrangement, .vx-person-head')) drop.remove();
  // 선물과 취향 기록은 「만난 사람」 줄에 있던 것을 여기로 가져온다.
  const entry = buildRelationEntries(model).find(row => row.name === name);
  const gifts = entry ? slices(relationRowHTML(entry, state)).pick?.('.sb-gift-block') || '' : '';
  const patronage = companionPatronageBlock(state, name, {
    affinities: model.affinities,
    revision: model.fieldRevision,
    busy: Boolean(state.pendingReply),
    scope: 'person',
  });
  return `<section class="cb-person" aria-label="${h(name)} 인물 기록"><div class="cb-sec is-sm"><h3>${h(name)}</h3><span class="cb-en">Record</span><button type="button" class="cb-link cb-cnt" data-act="book-person" data-id="${h(name)}">접기</button></div>${sheet.innerHTML}${gifts}${patronage}</section>`;
}

function bonds(state, model, {relationFilter, relationSort, person}) {
  const roster = partyRoster(state);
  const party = slices(partyControls(state));
  // 일행 조작 단추는 기존 화면이 정한 그대로 쓴다. 일행은 카드에, 그 밖의 사람은 아래 목록의 펼침 안에 둔다.
  const actionsOf = new Map();
  for (const row of party.nodes ? party.nodes('.party-member') : []) actionsOf.set(row.dataset.partyMember, row.querySelector('.party-actions')?.innerHTML || '');
  const selected = roster.travellers.includes(person) || person === (state.encounter || state.companion) ? person : null;
  const mates = roster.travellers.map(name => mateCard(state, model, name, actionsOf.get(name) || '', name === selected)).join('');
  const free = Math.max(0, MAX_PARTY_SIZE - 1 - roster.travellers.length);
  const slots = free ? `<p class="cb-free"><span aria-hidden="true">${'<i>+</i>'.repeat(Math.min(free, 4))}</span>빈자리 ${free} · 아래에서 사람을 골라 만나거나 동행을 정한다</p>` : '';

  const entries = buildRelationEntries(model);
  // 일행은 위 카드에 있으므로 「지금 곁에」 목록에서는 뺀다(전체·이전 목록에는 그대로 나온다).
  const nearby = entry => entry.isCurrent && !entry.isParty;
  const here = entries.filter(nearby).length;
  const filter = ['all', 'current', 'past'].includes(relationFilter) ? relationFilter : 'all';
  const sort = relationSort === 'recent' ? 'recent' : 'score';
  const list = entries
    .filter(entry => filter === 'all' ? true : filter === 'current' ? nearby(entry) : !entry.isCurrent)
    .sort((a, b) => sort === 'score'
      ? (b.score - a.score) || (Number(b.isCurrent) - Number(a.isCurrent)) || (Number(b.isParty) - Number(a.isParty)) || (b.recency - a.recency) || (a.index - b.index)
      : (Number(b.isCurrent) - Number(a.isCurrent)) || (b.recency - a.recency) || (b.score - a.score) || (a.index - b.index));
  const chip = (key, label) => `<button type="button" class="ds-chip ds-chip--sm cb-chip" data-act="relation-filter" data-id="${key}" aria-pressed="${filter === key}">${label}</button>`;
  const listed = new Set(entries.map(entry => entry.name));
  // 어디서 만났는지(지금 곁에 있으면 이곳, 아니면 마지막으로 본 곳)를 단계 옆에 붙인다.
  const lastSeen = new Map(model.pastPeople.map(person => [person.name, person]));
  const whereOf = entry => {
    if (entry.isCurrent) return `${model.place.location}에 있음`;
    const past = lastSeen.get(entry.name);
    return [past?.place && `${past.place}에서`, past?.travelled ? '이전 동행' : past?.helped ? '이전 협력' : ''].filter(Boolean).join(' · ');
  };
  const focus = state.encounter || state.companion;
  const rows = list.map(entry => {
    const acts = !entry.isParty && actionsOf.get(entry.name);
    const where = whereOf(entry);
    return plainText(relationRowHTML(entry, state))
      .replace(/(<span class="sb-rel-stage"[^>]*>)([^<]*)(<\/span>)/u, (all, open, text, close) => `${open}${text}${where ? ' · ' + h(where) : ''}${close}`)
      .replace('<summary class="sb-rel-head">', `<summary class="sb-rel-head"><span class="cb-rel-face" aria-hidden="true">${npcPortrait(entry.name, null, {size: 's'})}</span><b class="cb-rel-num${entry.score >= 30 ? ' is-high' : ''}">${entry.hasAffinity ? h(entry.score) : '–'}</b>${entry.name === focus ? '<i class="cb-rel-talk">대화 상대</i>' : ''}`)
      .replace('<div class="sb-rel-body">', `<div class="sb-rel-body">${acts ? `<div class="party-actions">${acts}</div>` : ''}`);
  }).join('');
  // 신뢰 기록이 아직 없는 현장 인물도 빠뜨리지 않는다.
  const strangers = roster.present.filter(name => !roster.travellers.includes(name) && !listed.has(name))
    .map(name => wrapRemovableRelationRow(
      `<details class="sb-rel-row" data-notebook-detail="rel:${h(name)}" data-rel-person="${h(name)}"><summary class="sb-rel-head"><span class="cb-rel-face" aria-hidden="true">${npcPortrait(name, null, {size: 's'})}</span><b class="cb-rel-num">–</b><span class="sb-rel-name">${h(name)}</span><span class="sb-rel-stage">처음 보는 사람 · ${h(model.place.location)}에 있음</span></summary><div class="sb-rel-body"><div class="party-actions">${actionsOf.get(name) || ''}</div></div></details>`,
      name,
      state,
    )).join('');
  const notes = [
    ...model.reportedRelationships.map(r => `<li><b>${h(r.name)}</b>${h(r.value)}</li>`),
    model.relationships ? `<li class="is-note">${h(model.relationships)}</li>` : '',
  ].join('');

  return `<section class="cb-col cb-bonds" aria-label="인연과 일행">
    <div class="cb-sec"><h3>인연</h3><span class="cb-en">Bonds</span><span class="cb-cnt">만난 사람 <b>${entries.length}</b></span></div>
    <p class="cb-kicker cb-sub"><span><i class="cb-star">✦</i>일행</span><span><b>${roster.travellers.length + 1}</b> / ${MAX_PARTY_SIZE} · 등반자 포함</span></p>
    ${mates ? `<div class="cb-mates${roster.travellers.length === 1 ? ' is-solo' : ''}">${mates}</div>` : '<p class="cb-empty">지금은 혼자 걷고 있다. 장면에서 만난 사람이 여기에 적힌다.</p>'}
    ${slots}
    ${selected ? personRecord(state, model, selected) : ''}
    <div class="cb-meet">${party.pick ? party.pick('.party-picker') : ''}${state.pendingReply ? '<p class="cb-empty">진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있다.</p>' : ''}</div>
    <p class="cb-kicker cb-sub"><span><i class="cb-star">✦</i>만난 사람</span><span class="ds-chip-group cb-chips">${chip('current', `지금 곁에 ${here}`)}${chip('all', `전체 ${entries.length}`)}${chip('past', `이전 ${entries.filter(entry => !entry.isCurrent).length}`)}<button type="button" class="ds-chip ds-chip--sm cb-chip" data-act="relation-sort" data-id="${sort === 'score' ? 'recent' : 'score'}" aria-label="정렬 기준 바꾸기">${sort === 'score' ? '신뢰순' : '최근순'} ↓</button></span></p>
    ${rows || (filter !== 'past' && strangers) ? `<div class="cb-rels">${rows}${filter !== 'past' ? strangers : ''}</div>` : `<p class="cb-empty">${filter === 'current' ? '지금 곁에 있는 사람이 없다.' : filter === 'past' ? '이전에 만난 사람이 없다.' : '아직 만난 사람이 없다.'}</p>`}
    ${filter === 'current' && entries.length > here ? `<p class="cb-more"><button type="button" class="cb-link" data-act="relation-filter" data-id="all">원정에서 만난 사람 ${entries.length}명 모두 보기 ${ARROW}</button></p>` : ''}
    ${notes ? `<div class="cb-relnotes"><p class="cb-kicker"><i class="cb-star">✦</i>등반자가 적어 둔 관계</p><ul>${notes}</ul></div>` : ''}
  </section>`;
}

// ---------------------------------------------------------------- 오른쪽: 임무
const STATUS = {offered: '수락 가능', active: '진행 중', ready: '완료 가능', claimed: '완료'};
const stampOf = quest => quest.status === 'active' && questSettles(quest) ? (quest.action === 'deliver-quest' ? '납품 가능' : '수행 가능') : STATUS[quest.status];
const ACTION = {claim: '완료 · 보상 받기', accept: '수락', 'deliver-quest': '납품 · 보상 받기', 'work-quest': '현장 수행 · 보상 받기'};

function questKind(quest) {
  if (quest.job) return [quest.purpose || '전직 시험', `${quest.branchName || quest.jobName} ${quest.part}편`];
  if (quest.followup) return ['인연', '후속 의뢰'];
  if (quest.bond) return ['인연', ''];
  if (quest.boardKind === 'daily') return ['일일', ''];
  if (quest.boardKind === 'arrival') return [/긴급/u.test(quest.name + ' ' + (quest.reasonTag || '')) ? '긴급' : '즉석', quest.reasonTag || ''];
  return [quest.dynamic ? '역할극' : '현장', ''];
}

function questButtons(quest, revision) {
  const base = `data-act="field-action" data-id="${h(quest.id)}" data-revision="${h(revision)}"`;
  const blocked = quest.blocked ? ` disabled title="${h(quest.blocked)}"` : '';
  const settle = quest.action === 'claim' || (quest.settlesQuest && !quest.blocked);
  let main = '';
  if (quest.action) {
    main = `<button type="button" class="ds-btn ${settle ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--sm cb-btn is-sm${settle ? ' is-primary' : ''}" ${base} data-command="${h(quest.action)}" aria-label="${h(quest.name + ' · ' + (quest.actionLabel || ACTION[quest.action] || ''))}"${blocked}>${h(quest.actionLabel || ACTION[quest.action] || '진행')}</button>`;
  } else if (quest.job && quest.status === 'active') {
    main = quest.currentStepSkill
      ? `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="open-job-tab">직업 수첩 열기</button>`
      : `<button type="button" class="ds-btn ds-btn--secondary ds-btn--sm cb-btn is-sm" data-act="focus-job-rp">장면으로 돌아가기</button>`;
  }
  const cancel = quest.canCancel ? `<button type="button" class="cb-link" ${base} data-command="cancel" aria-label="${h(quest.name + ' · 의뢰 중단')}"${quest.cancelBlocked ? ` disabled title="${h(quest.cancelBlocked)}"` : ''}>의뢰 중단</button>` : '';
  return {main, cancel};
}

function questHint(quest) {
  return (quest.action && quest.blocked) || (!quest.action && quest.canCancel && quest.cancelBlocked) || (quest.status === 'active' && !quest.action && (quest.rpHint || quest.skillHint)) || '';
}

const rewardText = label => plainText(label)
  .replace(/금화\s*(\d+)닢/gu, '금 $1')
  .replace(/은화\s*(\d+)닢/gu, '은 $1')
  .replace(/동화\s*(\d+)닢/gu, '동 $1');

// 맡은 일: 한 장씩 펼쳐 보인다.
function heldQuest(quest, revision) {
  const [kind, extra] = questKind(quest);
  const {main, cancel} = questButtons(quest, revision);
  const next = quest.status === 'ready' ? quest.progress : (quest.nextStep || quest.objective);
  const steps = quest.steps?.length > 1 ? `<ul class="cb-checks">${quest.steps.map(step => `<li class="${step.done ? 'is-done' : ''}"><i class="cb-dia${step.done ? ' is-on' : ''}"></i>${h(step.label)}</li>`).join('')}</ul>` : '';
  const rpChoices = quest.job && quest.status === 'active' && quest.options?.length
    ? `<div class="cb-rp-choices"><small>롤플레이로 고를 수 있는 길</small><ul>${quest.options.map(option => `<li>${h(option.label)}${option.branch ? ` <small>(${h(option.branch)})</small>` : ''}</li>`).join('')}</ul></div>`
    : '';
  const hint = questHint(quest);
  const source = sourceSceneLink('제안받은 장면', quest.createdTurn);
  return `<article class="cb-quest is-${h(quest.status)}${questSettles(quest) ? ' is-due' : ''}" data-quest-id="${h(quest.id)}"${quest.bond ? ' tabindex="-1"' : ''}>
    <p class="cb-quest-kick"><span><i class="cb-star">✦</i>${h([kind, extra, quest.location].filter(Boolean).join(' · '))}</span><span class="ds-badge ds-badge--status cb-stamp" data-tone="${questSettles(quest) || quest.status === 'claimed' ? 'success' : 'info'}">${stampOf(quest)}</span></p>
    <h4>${h(quest.name)}</h4>
    ${quest.description ? `<p class="cb-quest-desc">${h(quest.description)}</p>` : ''}
    <p class="cb-quest-next"><i class="cb-dia"></i><span>${h(next)}</span><b>${h(quest.completedSteps ?? 0)} / ${h(quest.totalSteps ?? 1)}</b></p>
    ${steps}
    ${rpChoices}
    <p class="cb-quest-foot"><span>보상 · ${h(rewardText(quest.rewardLabel))}</span><span class="ds-btn-group cb-quest-acts" data-layout="hug">${cancel}${main || (quest.status === 'active' ? '<i>현장 롤플레이 진행 중</i>' : '')}</span></p>
    ${hint ? `<p class="cb-quest-hint">${h(hint)}</p>` : ''}
    ${source ? `<p class="cb-quest-source">${source}</p>` : ''}
  </article>`;
}

// 받을 수 있는 일: 한 줄씩. 눌러 펼치면 내용이 보인다.
function offeredQuest(quest, revision) {
  const [kind, extra] = questKind(quest);
  const {main} = questButtons(quest, revision);
  const hint = questHint(quest);
  const source = sourceSceneLink('제안받은 장면', quest.createdTurn);
  return `<article class="cb-offer" data-quest-id="${h(quest.id)}"${quest.bond ? ' tabindex="-1"' : ''}>
    <details data-notebook-detail="book-quest-${h(quest.id)}">
      <summary><span class="cb-offer-kick"><i class="ds-badge ds-badge--status cb-tag${kind === '긴급' ? ' is-urgent' : ''}" data-tone="${kind === '긴급' ? 'danger' : 'neutral'}">${h(kind)}</i>${h([extra, quest.location].filter(Boolean).join(' · '))}</span><b>${h(quest.name)}</b><small>${h(rewardText(quest.rewardLabel))}</small>${quest.quotaFull ? '<small class="cb-offer-quota">오늘은 받을 수 없다 · 오늘 현장 의뢰 할당량을 모두 채웠다</small>' : ''}</summary>
      <div class="cb-offer-body">${quest.description ? `<p>${h(quest.description)}</p>` : ''}<p class="cb-quest-next"><i class="cb-dia"></i><span>${h(quest.objective)}</span></p>${hint ? `<p class="cb-quest-hint">${h(hint)}</p>` : ''}${source ? `<p class="cb-quest-source">${source}</p>` : ''}</div>
    </details>
    ${main}
  </article>`;
}

function quests(state, model) {
  const kit = fieldView(state);
  const {mission} = model;
  const order = quest => (questSettles(quest) ? 0 : 1);
  const held = kit.quests.filter(q => q.status === 'ready' || q.status === 'active').sort((a, b) => order(a) - order(b));
  const offered = kit.quests.filter(q => q.status === 'offered');
  const done = kit.quests.filter(q => q.status === 'claimed');
  const cleared = mission.status === 'completed';
  const goal = `<article class="cb-quest is-goal${cleared ? ' is-claimed' : ''}">
    <p class="cb-quest-kick"><span><i class="cb-star">✦</i>${mission.status === 'opening' ? '등반 경로' : '조사 목표'} · ${h(model.place.location)}</span><span class="ds-badge ds-badge--status cb-stamp" data-tone="${cleared ? 'success' : 'info'}">${cleared ? '완료' : '진행 중'}</span></p>
    <h4 class="is-lg">${h(mission.name)}</h4>
    <p class="cb-quest-desc">${h(mission.text)}</p>
    <p class="cb-quest-foot"><span>${mission.reward ? '보상 · ' + h(rewardText(mission.reward)) : h(mission.statusLabel || '')}</span><span class="cb-quest-acts"><button type="button" class="cb-link" data-act="focus-objective">지도에서 보기</button></span></p>
  </article>`;
  const stage = {signs: '징후', sighted: '목격', responded: '대응 기록'};
  const threats = [mission.boss, mission.sideEncounter].map((encounter, index) => encounter ? `<details class="cb-threat" data-notebook-detail="${index === 1 ? 'forest-monster' : 'floor-threat'}"><summary><b>${h(index === 1 ? '선택 조우 · ' + (encounter.name || '샛길의 흔적') : (encounter.name || '현장의 징후'))}</b><small>${h(stage[encounter.stage] || '')}</small></summary><p>${h(encounter.evidence)}</p></details>` : '').join('');
  return `<section class="cb-sheet cb-quests" data-surface="parchment" aria-label="임무"><div class="cb-sheet-in">
    <div class="cb-sec"><h3>임무</h3><span class="cb-en">Commission</span><span class="cb-cnt">맡은 일 <b>${held.length}</b></span></div>
    ${goal}${threats}
    ${held.map(quest => heldQuest(quest, kit.revision)).join('')}
    <div class="cb-sec is-sm"><h3>이곳에서 받을 수 있는 일</h3><span class="cb-cnt">${h(model.place.location)} · <b>${offered.length}</b></span></div>
    ${offered.length ? offered.map(quest => offeredQuest(quest, kit.revision)).join('') : '<p class="cb-empty">지금 이곳에 새로 들어온 일은 없다.</p>'}
    ${done.length ? `<details class="cb-done" data-notebook-detail="book-quests-done"><summary>끝낸 일 <b>${done.length}</b>${ARROW}</summary>${historyList('book-quests', state.id, done, quest => `<li><details><summary><b>${h(quest.name)}</b><small>${h([questKind(quest)[0], quest.location].filter(Boolean).join(' · '))}</small></summary><div class="cb-done-body">${quest.description ? `<p>${h(quest.description)}</p>` : ''}<p class="cb-quest-next"><i class="cb-dia is-on"></i><span>${h(quest.objective)}</span></p><p class="cb-done-reward">보상 · ${h(rewardText(quest.rewardLabel))}</p>${sourceSceneLink('제안받은 장면', quest.createdTurn) ? `<p class="cb-quest-source">${sourceSceneLink('제안받은 장면', quest.createdTurn)}</p>` : ''}</div></details></li>`, {tag:'ol'})}</details>` : ''}
  </div></section>`;
}

export function bookPageThree(state, model, {relationFilter = 'all', relationSort = 'score', person = null} = {}) {
  return profile(state, model) + bonds(state, model, {relationFilter, relationSort, person}) + quests(state, model);
}
