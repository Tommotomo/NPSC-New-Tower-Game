import {historyList} from './history-pages.js';
// 등반자 수첩 Ⅲ 인연 · 기록: 내력(프로필), 일행과 인물 도시에, 임무.
// 1안(단일 스크롤 에디토리얼 도시에 · 무테두리 통합 헤더 · 5대 섹션) 규격을 따른다.
import {actionButton, dsIcon, escapeHTML as h} from './shared.js';
import {priorBond} from '../game/prior-bonds.js';
import {npcPortrait, operatorPortrait} from './tactical-intel.js';
import {partyMemberActionsHTML, partyPickerHTML} from './party-controls.js';
import {buildRelationEntries, relationRowHTML, wrapRemovableRelationRow} from './status-notebook.js';
import {jobRecordSection} from './job-record.js';
import {playerAnswers} from './player-editor.js';
import {sourceSceneLink} from './scene-archive.js';
import {affinityPerkRoadmap, personalStoryReading, relationshipMetric} from './affinity.js';
import {companionPatronageBlock, patronageSouvenirShelf} from './companion-patronage.js';
import {fieldView} from '../game/field-kit.js';
import {homeCitySpec, homeDwellingName} from '../game/home-city.js';
import {castIdentityKnown, MAX_PARTY_SIZE, partyPerson, partyRoster, storyIntroduction} from '../game/party.js';
import {castCareerLabel, castPerson, cleanSpeechSample} from '../game/cast-library.js';
import {companionHealth} from '../game/party-health.js';
import {characterAffinities} from '../game/affinity.js';
import {AFFINITY_PERK_TIERS, perkSpecForRecord, TRUST_PERK_TIERS} from '../game/affinity-perks.js';
import {usesManaSlots} from '../game/mana-slots.js';
import {npcEffectiveStats, npcGrowthPower, npcProgress} from '../game/npc-progression.js';
import {npcActivityContext, npcGrowthActions, npcTrainingRequirements} from '../game/npc-activities.js';
import {STAT_FIELDS} from '../game/stat-fields.js';
import {companionGrowthPlan, GROWTH_CAP} from '../game/companion-growth.js';
import {giftHistoryForPerson} from '../game/gift-system.js';
import {gateDossierFor} from '../game/gate-notes.js';
import {catRoster} from '../game/cats.js';
import {expeditionBonds} from '../game/bond-records.js';
import {sceneSpeaker} from '../game/scene-memory.js';
import {holdersSummary, spareCountFor} from './equipment.js';
import {plainText, slices} from './climber-book-growth.js';
import {ARROW, questSettles} from './climber-book.js';
import {diaryOrnamentUrl} from './residence-art.js';
import {localNpcPortrait, npcPortraitUrl} from '../game/portraits.js';
import {handwritingAttr} from './handwriting-map.js';

const FOLIO_CAST = Object.freeze('차무연 사현서 사현우 원새벽 사공묵 백해든 위재이 편도아 단우주 하늘 남라온 채이레 도의현 위새봄 해원결 천태율 권파도 연혜성 주연호 태사랑 명이한 탁나비 남궁헌 강서하 모세 미리암 카인 윤가람 마고 도톰'.split(' '));

// 수첩에 표시할 때만 소제목 앞을 나눈다. 이미 있는 줄바꿈과 시각·주소 표기는 유지한다.
function recordLines(text) {
  return (text || '')
    .replace(/(\S)[ \t]*(?=\[[^\[\]\r\n]+\])/gu,'$1\n')
    .replace(/(\S[ \t]+|[.!?。！？…\]])(?=[\p{L}][\p{L}\p{N}·_-]*[ \t]*[:：](?!\/\/))/gu,
      before=>before.trimEnd()+'\n');
}

// ---------------------------------------------------------------- 왼쪽: 내력
function profile(state, model) {
  const fields = new Map(model.identity.fields.map(([id, , value]) => [id, value]));
  const facts = [recordLines(model.identity.description), model.identity.gender, fields.get('bio')].filter(Boolean).join(' · ');
  const homeSpec = state ? homeCitySpec(state) : null;
  const homeDwelling = state ? homeDwellingName(state, homeSpec) : '';
  const homeLabel = homeSpec ? `${homeSpec.cityName} · ${homeDwelling}` : homeDwelling;
  const rows = [['등반 동기', recordLines(fields.get('origin')), true], ['이능', fields.get('ability')], ['칭호', fields.get('title')], ['거처', homeLabel]]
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
    <details class="cb-backstory" data-notebook-detail="book-backstory"><summary>인물상 · 배경 전문${ARROW}</summary><div class="cb-answers">${playerAnswers(state.player, model.career.level, recordLines)}</div></details>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- 가운데: 인연 & 캐릭터 도시에 (1안 무테두리 리뉴얼)
const STAT_LABEL_MAP = new Map(STAT_FIELDS.map(f => [f.key, f.label]));
const STAT_CODE_RE = /\b(STR|DEX|INT|VIT|WIS|LUK)\b/g;
const plainStats = text => plainText(text).replace(STAT_CODE_RE, code => STAT_LABEL_MAP.get(code) || code);

function paragraphsHTML(text) {
  return String(text || '').trim().split(/\n\s*\n/).filter(Boolean).map(p => `<p>${h(p)}</p>`).join('');
}

function rarityForTier(tier) {
  const s = String(tier || '');
  if (/전설|신화/u.test(s)) return 'legendary';
  if (/영웅|최상/u.test(s)) return 'epic';
  if (/희귀|중급|상급/u.test(s)) return 'rare';
  if (/고급/u.test(s)) return 'uncommon';
  return 'common';
}

function slotEmptyIcon(slotId) {
  if (slotId === 'weapon') return dsIcon('sword', {size: 'sm'});
  if (slotId === 'armor') return dsIcon('shield', {size: 'sm'});
  if (/^stone\d$/.test(slotId)) return dsIcon('diamond', {size: 'sm'});
  return dsIcon('ring', {size: 'sm'});
}

function gearTagFor(name, gearEntry) {
  if (!gearEntry) return '';
  if (gearEntry.canEquip) {
    return `<span class="ds-badge ds-badge--status ds-num" data-tone="info" title="${h(name)} 착용 장비 ${gearEntry.equippedCount}/${gearEntry.slots.length}">장비 ${h(gearEntry.equippedCount)}/${h(gearEntry.slots.length)}</span>`;
  }
  if (gearEntry.equippedCount > 0) {
    return `<span class="ds-badge ds-badge--status ds-num" data-tone="neutral" title="${h(gearEntry.reason)}">장비 ${h(gearEntry.equippedCount)}</span>`;
  }
  return `<span class="ds-badge ds-badge--status ds-num" data-tone="neutral" title="${h(gearEntry.reason)}">장비 60+</span>`;
}

// 상단 통합 히어로 (무테두리 · 무그라데이션 · 중복 정보 제로)
function heroCard(state, model, name, actions, selected, {travelling = true} = {}) {
  const person = partyPerson(name, state);
  const record = model.affinities.get(name) || characterAffinities(state).get(name) || null;
  const trust = relationshipMetric(record);
  const health = travelling ? companionHealth(state, name) : null;
  const down = health && health.current <= 0;
  const hpPct = health && health.maximum > 0 ? Math.max(0, Math.min(100, Math.round(health.current / health.maximum * 100))) : 0;
  const progress = travelling ? npcProgress(state, name) : null;
  const introduced = storyIntroduction(state, name);
  const careerLabel = person?.progression ? castCareerLabel(person.progression) : '';
  const levelTag = progress ? `Lv.${progress.level}` : person?.progression?.level ? `Lv.${person.progression.level}` : '';
  const roleBits = [
    person?.gender,
    person?.age,
    introduced ? '장면에서 만난 인물' : person?.role,
    [careerLabel, levelTag].filter(Boolean).join(' '),
  ].filter(Boolean).join(' · ');
  const gearEntry = (model.companionEquipment || []).find(entry => entry.name === name) || null;
  const gearTag = gearTagFor(name, gearEntry);
  const toggleBtn = `<button type="button" class="ds-btn ds-btn--ghost ds-btn--xs cb-hero-toggle" data-act="book-person" data-id="${h(name)}" aria-expanded="${selected}">${selected ? '접기' : '상세 보기'}${dsIcon(selected ? 'chevron-up' : 'chevron-down', {size: 'xs'})}</button>`;

  const hpMetric = health
    ? `<div class="ds-metric${hpPct <= 25 ? ' is-low' : ''}" data-tone="hp">
        <div class="ds-metric__head">
          <span class="ds-metric__label">체력</span>
          <span class="ds-metric__value">${down ? '전투 불능' : `${h(health.current)}<span class="ds-metric__max"> / ${h(health.maximum)}</span>`}</span>
        </div>
        <div class="ds-metric__track"><span class="ds-metric__fill" style="--ds-metric-pct:${hpPct}%"></span></div>
      </div>`
    : '';

  const trustMetric = trust
    ? `<div class="ds-metric${trust.isNegative ? ' is-low' : ''}" data-tone="accent">
        <div class="ds-metric__head">
          <span class="ds-metric__label">${h(trust.label)}</span>
          <span class="ds-metric__value">${trust.isTrust ? `${h(trust.value)}<span class="ds-metric__max"> / 100</span>` : `${trust.value > 0 ? '+' : ''}${h(trust.value)}점`}</span>
        </div>
        <div class="ds-metric__track"><span class="ds-metric__fill" style="--ds-metric-pct:${trust.pct}%"></span></div>
      </div>`
    : `<div class="cb-hero-notrust">아직 쌓인 신뢰 기록이 없다</div>`;

  const ornament = diaryOrnamentUrl(name);
  const ornamentHTML = ornament
    ? `<span class="cb-hero-ornament" aria-hidden="true"><img src="${h(ornament)}" alt="" loading="lazy" decoding="async" draggable="false"></span>`
    : '';

  return `<article class="cb-mate is-hero${selected ? ' is-selected' : ''}" data-party-member="${h(name)}"${ornament ? ' data-has-ornament="1"' : ''}>
    ${ornamentHTML}
    <button type="button" class="cb-mate-face" data-act="book-person" data-id="${h(name)}" aria-pressed="${selected}" aria-label="${h(name)} 인물 기록 ${selected ? '접기' : '보기'}">
      ${npcPortrait(name, state, {size: 'm'})}
    </button>
    <div class="cb-hero-main">
      <div class="cb-hero-top">
        <h3 class="cb-hero-name">${h(name)}</h3>
        ${trust?.stage ? `<span class="ds-badge ds-badge--status" data-tone="${trust.isNegative ? 'danger' : 'accent'}">${h(trust.stage)}</span>` : ''}
        ${gearTag}
        <span class="cb-hero-top-r">${toggleBtn}</span>
      </div>
      <div class="cb-hero-meta">
        ${roleBits ? `<span>${h(roleBits)}</span>` : ''}
        <span class="cb-hero-loc">${dsIcon('map-pin', {size: 'xs'})}${h(model.place.location)}${trust?.confirmed ? ' · 확정된 관계' : ''}</span>
      </div>
      <div class="cb-hero-metrics${hpMetric ? '' : ' is-single'}">${hpMetric}${trustMetric}</div>
      ${actions ? `<div class="ds-btn-group cb-mate-acts" data-layout="hug">${actions}</div>` : ''}
    </div>
  </article>`;
}

// 다인 일행: 인물 미선택 시 컴팩트 목록 행, 선택 시 상단 전환 스트립
function partyStrip(state, model, travellers, selected) {
  const pills = travellers.map(name => {
    const trust = relationshipMetric(model.affinities.get(name));
    const health = companionHealth(state, name);
    const down = health && health.current <= 0;
    const isSel = name === selected;
    const sub = [trust?.stage, health ? (down ? '전투 불능' : `체력 ${health.current}/${health.maximum}`) : ''].filter(Boolean).join(' · ');
    return `<button type="button" class="cb-party-pill${isSel ? ' is-selected' : ''}" data-act="book-person" data-id="${h(name)}" aria-pressed="${isSel}">
      <span class="ds-thumb ds-thumb--sm ds-thumb--portrait" aria-hidden="true">${npcPortrait(name, state, {size: 's'})}</span>
      <span class="cb-party-pill-body">
        <span class="cb-party-pill-top"><b>${h(name)}</b><span class="ds-num">${trust ? h(trust.value) : '–'}</span></span>
        ${sub ? `<span class="cb-party-pill-sub">${h(sub)}</span>` : ''}
      </span>
    </button>`;
  }).join('');
  return `<div class="cb-party-strip" role="group" aria-label="동행 중인 일행 선택">${pills}</div>`;
}

function compactMateRow(state, model, name, actions) {
  const trust = relationshipMetric(model.affinities.get(name));
  const health = companionHealth(state, name);
  const down = health && health.current <= 0;
  const gearEntry = (model.companionEquipment || []).find(entry => entry.name === name) || null;
  const sub = [
    trust?.stage,
    trust?.text,
    health ? (down ? '전투 불능' : `체력 ${health.current}/${health.maximum}`) : '',
  ].filter(Boolean).join(' · ');
  return `<article class="cb-mate is-row" data-party-member="${h(name)}">
    <button type="button" class="cb-mate-face is-sm" data-act="book-person" data-id="${h(name)}" aria-pressed="false" aria-label="${h(name)} 인물 기록 보기">
      ${npcPortrait(name, state, {size: 's'})}
    </button>
    <div class="cb-mate-row-info">
      <div class="cb-mate-row-top">
        <button type="button" class="cb-mate-row-name" data-act="book-person" data-id="${h(name)}">${h(name)}</button>
        ${gearTagFor(name, gearEntry)}
      </div>
      <span class="cb-mate-row-sub">${h(sub || '동행 중')}</span>
    </div>
    <div class="ds-btn-group cb-mate-acts" data-layout="hug">${actions}<button type="button" class="ds-btn ds-btn--ghost ds-btn--sm" data-act="book-person" data-id="${h(name)}">상세${dsIcon('chevron-down', {size: 'xs'})}</button></div>
  </article>`;
}

// ---------------------------------------------------------------- 섹션 ①: 동행 패시브 혜택 & 로드맵
function perksSection(state, name, affinity, {travelling, alive}) {
  if (!affinity) return '';
  const spec = perkSpecForRecord(affinity);
  const manaSlotMode = usesManaSlots(state);
  const isTrust = Number.isInteger(affinity.trust);

  let statusTone = 'success';
  let statusText = '동행 중 · 활성';
  if (spec.isNegative) {
    statusTone = 'danger';
    statusText = '관계 악화 · 비활성';
  } else if (travelling && !alive) {
    statusTone = 'warning';
    statusText = '행동 불능 · 치료 필요';
  } else if (!travelling) {
    statusTone = 'neutral';
    statusText = '동행 시 발동';
  } else if (!spec.nextUnlock) {
    statusTone = 'success';
    statusText = '동행 중 · 전체 해금';
  }

  const combatRows = [];
  if (!spec.isNegative) {
    if (spec.assist > 0) combatRows.push(['협공 피해', `+${spec.assist}`]);
    if (spec.guard > 0) combatRows.push(['방어 엄호', `+${spec.guard}`]);
    if (spec.combatSkillMpDiscount > 0) combatRows.push([manaSlotMode ? '전투 기술 절약' : '전투 기술 마나', `−${spec.combatSkillMpDiscount}`]);
    if (spec.companionHealBonusRate > 0) combatRows.push(['동료 치료 보너스', `+${Math.round(spec.companionHealBonusRate * 100)}%`]);
    combatRows.push(['전용 장비 착용', spec.effectiveScore >= 60 ? '5슬롯 해금' : '신뢰 60+ 해금']);
  }

  const lifeRows = [];
  if (!spec.isNegative) {
    if (spec.shopBuyDiscountRate > 0 || spec.shopSellBonusRate > 0) {
      const buy = spec.shopBuyDiscountRate > 0 ? `−${Math.round(spec.shopBuyDiscountRate * 100)}%` : '';
      const sell = spec.shopSellBonusRate > 0 ? `+${Math.round(spec.shopSellBonusRate * 100)}%` : '';
      lifeRows.push([buy && sell ? '상점 구매 / 매각' : buy ? '상점 구매' : '상점 매각', [buy, sell].filter(Boolean).join(' / ')]);
    }
    if (spec.enhanceDiscountRate > 0) lifeRows.push(['장비 강화 공임', `−${Math.round(spec.enhanceDiscountRate * 100)}%`]);
    if (spec.miningPrimaryBonus > 0) lifeRows.push(['채굴 주광석', `+${spec.miningPrimaryBonus} · 보조 확정`]);
    else if (spec.miningSecondaryGuaranteed) lifeRows.push(['채굴 보조 원석', '확정']);
    if (spec.craftDailyBonus > 0) lifeRows.push(['제작 추가 (×2)', `1일 ${spec.craftDailyBonus}회`]);
    if (spec.innFree) lifeRows.push(['여관 숙박', `무료${spec.innMorningFocus ? ' + 기상 집중' : ''}`]);
    else if (spec.innDiscount > 0) lifeRows.push(['여관 숙박', `−${spec.innDiscount}동${spec.innMorningFocus ? ' + 기상 집중' : ''}`]);
  }

  const renderRows = rows => rows.length
    ? `<ul class="cb-perk-list">${rows.map(([k, v]) => `<li class="cb-perk-row"><span>${h(k)}</span><b class="ds-num">${h(v)}</b></li>`).join('')}</ul>`
    : '<p class="cb-muted-note">아직 해금된 혜택이 없다.</p>';

  const cleanPerkText = text => {
    let out = plainText(text).replace(/스킬/gu, '기술').replace(/(\d+)닢/gu, '$1동');
    if (manaSlotMode) out = out.replace(/기술\s*마나\s*(?:소모\s*)?/gu, '기술 절약 ');
    return out;
  };
  const tiers = isTrust ? TRUST_PERK_TIERS : AFFINITY_PERK_TIERS;
  const unlockedCount = spec.isNegative ? 0 : tiers.filter(t => (t.romantic ? spec.isRomantic : spec.effectiveScore >= t.minScore)).length;
  const nextLine = spec.nextUnlock
    ? `<p class="cb-perk-next-line">${dsIcon('spark', {size: 'xs'})}<span>다음 해금 · <b>${h(spec.nextUnlock.stage)}</b>${spec.nextUnlock.minScore != null ? ` (${spec.nextUnlock.minScore}점+)` : ''} — ${h(cleanPerkText(spec.nextUnlock.summary))}</span></p>`
    : '';
  const roadmapHTML = affinityPerkRoadmap(affinity, {travelling, alive})
    .replace(/(<p class="affinity-roadmap-desc">)([^<]*)(<\/p>)/gu, (_, open, txt, close) => `${open}${cleanPerkText(txt)}${close}`);

  const rulesHTML = `<div class="cb-rules-grid">
    <div class="cb-rule-cell"><b>자연 동행 상승</b><p>현장 사건·협력 +2점, 24시간 동행마다 +2점 (하루 최대 6점)</p></div>
    <div class="cb-rule-cell"><b>대화 · 롤플레이</b><p>새 대화 +1점, 감사·격려 +2점 (자연 상승 합산 하루 최대 10점)</p></div>
    <div class="cb-rule-cell"><b>갱신 · 확정 관계</b><p>게임 시각 00:00 갱신 · ${isTrust ? '신뢰 100 만점 · 연인·약혼은 장면에서 확정 기록' : '90점 절친 · 100점 만점 · 연인은 장면에서 확정 기록'}</p></div>
  </div>`;

  return `<section class="cb-dsec" aria-label="동행 패시브 혜택">
    <div class="cb-dsec-head">
      <h4 class="cb-dsec-title">${dsIcon('spark', {size: 'sm'})}동행 패시브 혜택</h4>
      <span class="ds-badge ds-badge--status" data-tone="${statusTone}">${h(statusText)}</span>
    </div>
    ${spec.isNegative
      ? '<p class="cb-muted-note">관계 악화로 동행 패시브가 비활성 상태입니다. 사과와 화해로 신뢰를 회복하면 다시 활성화됩니다.</p>'
      : `<div class="cb-perk-cols${!travelling || !alive ? ' is-standby' : ''}">
          <div class="cb-perk-col">
            <p class="cb-subhead">${dsIcon('sword', {size: 'xs'})}전투 지원</p>
            ${renderRows(combatRows)}
          </div>
          <div class="cb-perk-col">
            <p class="cb-subhead">${dsIcon('coins', {size: 'xs'})}생활 · 원정</p>
            ${renderRows(lifeRows)}
          </div>
        </div>`}
    ${nextLine}
    <details class="ds-disclosure cb-disclosure" data-notebook-detail="perk-roadmap:${h(name)}">
      <summary>
        <span>단계별 혜택 로드맵 (${unlockedCount}/${tiers.length} 해금) · 관계 변화 규칙</span>
        ${dsIcon('chevron-down', {size: 'xs', className: 'cb-disclosure-chev'})}
      </summary>
      <div class="cb-disclosure-body">
        ${roadmapHTML}
        ${rulesHTML}
      </div>
    </details>
  </section>`;
}

// ---------------------------------------------------------------- 섹션 ②: 착용 장비 (착용 강조 + 빈 칸 2×2 컴팩트)
function equipmentSection(state, name, compEquip, revision) {
  if (!compEquip) return '';
  const busy = Boolean(state.pendingReply);
  const slots = compEquip.slots || [];
  const equippedSlots = slots.filter(s => Boolean(s.item));
  const emptySlots = slots.filter(s => !s.item);
  const summaryBits = [compEquip.summary?.statSummary, compEquip.summary?.effectsSummary].filter(Boolean).join(' · ');

  const wearBtn = (item, slot, worn, extraCls = '') => {
    const label = worn ? '해제' : '장착';
    const variant = worn ? 'ds-btn--ghost' : 'ds-btn--primary';
    const targetLabel = `${name} · ${item.name} · ${slot.label} ${label}`;
    return actionButton(label, 'field-action', '', `ds-btn ${variant} ds-btn--xs equipment-button ${extraCls}`.trim(),
      `data-command="${worn ? 'unequip' : 'equip'}" data-id="${h(item.id)}" data-slot="${h(slot.id)}" data-person="${h(name)}" data-revision="${h(revision)}" aria-label="${h(targetLabel)}"${busy ? ' disabled title="진행 중인 장면을 먼저 마쳐 주세요."' : ''}`);
  };

  const candidateDrawer = (slot, available, occupied) => {
    const rows = [
      ...available.map(cand => {
        const spare = spareCountFor(cand);
        const qtyTag = cand.quantity > 1 ? `<span class="cb-eq-spare ds-num">여분 ${h(spare)}/${h(cand.quantity)}</span>` : '';
        const candStats = [cand.baseStatsSummary && `기본 ${cand.baseStatsSummary}`, cand.enhancement?.summary && `강화 ${cand.enhancement.summary}`].filter(Boolean).join(' · ');
        return `<li class="cb-eq-cand">
          <span class="ds-thumb ds-thumb--sm ds-thumb--pixel"><img src="${h(cand.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false"></span>
          <div class="cb-eq-cand-meta">
            <strong>${h(cand.name)}${cand.gearTier ? `<span class="ds-badge ds-badge--rarity" data-rarity="${rarityForTier(cand.gearTier)}">${h(cand.gearTier)}</span>` : ''}${cand.enhancement ? `<span class="ds-badge ds-badge--status" data-tone="warning">+${h(cand.enhancement.level)}</span>` : ''}${qtyTag}</strong>
            ${candStats ? `<small class="is-stat ds-num">${h(plainStats(candStats))}</small>` : (cand.condition || cand.description ? `<small>${h(cand.condition || cand.description)}</small>` : '')}
          </div>
          ${wearBtn(cand, slot, false)}
        </li>`;
      }),
      ...occupied.map(cand => {
        const who = holdersSummary(cand);
        const candStats = [cand.baseStatsSummary && `기본 ${cand.baseStatsSummary}`, cand.enhancement?.summary && `강화 ${cand.enhancement.summary}`].filter(Boolean).join(' · ');
        return `<li class="cb-eq-cand is-occupied">
          <span class="ds-thumb ds-thumb--sm ds-thumb--pixel"><img src="${h(cand.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false"></span>
          <div class="cb-eq-cand-meta">
            <strong>${h(cand.name)}${who ? `<span class="cb-eq-holder">${h(who)} 착용 중</span>` : ''}</strong>
            ${candStats ? `<small class="ds-num">${h(plainStats(candStats))}</small>` : ''}
          </div>
          <span class="ds-badge ds-badge--status" data-tone="neutral">여분 없음</span>
        </li>`;
      }),
    ].join('');
    return `<div class="cb-eq-drawer"><ul class="cb-eq-cand-list">${rows}</ul></div>`;
  };

  const candidatesOf = slot => {
    const elsewhere = new Set(slots.filter(o => o.kind === slot.kind && o.id !== slot.id && o.item).map(o => o.item.id));
    const eligible = (slot.candidates || []).filter(c => c.id !== slot.item?.id && !elsewhere.has(c.id));
    return {
      available: eligible.filter(c => spareCountFor(c) > 0),
      occupied: eligible.filter(c => spareCountFor(c) <= 0),
    };
  };

  const equippedHTML = equippedSlots.map(slot => {
    const {item} = slot;
    const {available, occupied} = candidatesOf(slot);
    const hasDrawer = compEquip.canEquip && (available.length > 0 || occupied.length > 0);
    const isWarn = Boolean(item.condition && /마모|손상|주의|파손|금/.test(item.condition));
    const itemStats = [item.baseStatsSummary && `기본 ${item.baseStatsSummary}`, item.enhancement?.summary && `강화 ${item.enhancement.summary}`].filter(Boolean).join(' · ');
    return `<section class="cb-eq-featured" data-equipment-slot="${h(slot.id)}" aria-label="${h(name + ' ' + slot.label)}">
      <div class="cb-eq-featured-row">
        <span class="ds-thumb ds-thumb--md ds-thumb--pixel"><img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false"></span>
        <div class="cb-eq-featured-meta">
          <div class="cb-eq-kicker">
            <h5 tabindex="-1" data-equipment-heading>${h(slot.label)}</h5>
            ${item.condition ? `<span class="ds-badge ds-badge--status" data-tone="${isWarn ? 'warning' : 'success'}">${h(item.condition)}</span>` : ''}
          </div>
          <div class="cb-eq-name-row">
            <strong>${h(item.name)}</strong>
            ${item.gearTier ? `<span class="ds-badge ds-badge--rarity" data-rarity="${rarityForTier(item.gearTier)}">${h(item.gearTier)}</span>` : ''}
            ${item.enhancement ? `<span class="ds-badge ds-badge--status" data-tone="warning">+${h(item.enhancement.level)}</span>` : ''}
          </div>
          ${itemStats ? `<p class="cb-eq-stats ds-num">${h(plainStats(itemStats))}</p>` : ''}
          ${item.description ? `<p class="cb-eq-desc">${h(item.description)}</p>` : ''}
        </div>
        <div class="ds-btn-group cb-eq-btns" data-layout="hug">
          ${wearBtn(item, slot, true)}
        </div>
      </div>
      ${hasDrawer ? `<details class="cb-eq-details" data-notebook-detail="ceq-${h(name)}-${h(slot.id)}">
        <summary class="ds-btn ds-btn--secondary ds-btn--xs cb-eq-summary">교체 (${available.length})</summary>
        ${candidateDrawer(slot, available, occupied)}
      </details>` : ''}
    </section>`;
  }).join('');

  const emptyHTML = emptySlots.length ? `<div class="cb-eq-empty-grid">${emptySlots.map(slot => {
    const {available, occupied} = candidatesOf(slot);
    const hasDrawer = compEquip.canEquip && (available.length > 0 || occupied.length > 0);
    const subText = !compEquip.canEquip ? '장착 조건 미충족'
      : available.length ? `장착 가능 ${available.length}종`
      : occupied.length ? '보유 장비 착용 중'
      : '보유 장비 없음';
    return `<section class="cb-eq-empty-tile" data-equipment-slot="${h(slot.id)}" aria-label="${h(name + ' ' + slot.label)}">
      <div class="cb-eq-empty-main">
        <span class="cb-eq-empty-glyph" aria-hidden="true">${slotEmptyIcon(slot.id)}</span>
        <div class="cb-eq-empty-info">
          <h5 tabindex="-1" data-equipment-heading>${h(slot.label)}</h5>
          <small>${h(subText)}</small>
        </div>
        ${!hasDrawer ? '<span class="ds-badge ds-badge--status" data-tone="neutral">비어 있음</span>' : ''}
      </div>
      ${hasDrawer ? `<details class="cb-eq-details" data-notebook-detail="ceq-${h(name)}-${h(slot.id)}">
        <summary class="ds-btn ${available.length > 0 ? 'ds-btn--primary' : 'ds-btn--secondary'} ds-btn--xs cb-eq-summary">장착 (${available.length})</summary>
        ${candidateDrawer(slot, available, occupied)}
      </details>` : ''}
    </section>`;
  }).join('')}</div>` : '';

  const lockNote = !compEquip.canEquip && compEquip.reason
    ? `<p class="cb-lock-note">${dsIcon('lock', {size: 'xs'})}<span>${h(compEquip.reason)}${compEquip.equippedCount > 0 ? ' 기존에 착용한 장비는 언제든 해제할 수 있습니다.' : ''}</span></p>`
    : '';

  return `<section class="cb-dsec cb-equip-sec" data-companion-equipment="${h(name)}" aria-label="${h(name)} 착용 장비">
    <div class="cb-dsec-head">
      <h4 class="cb-dsec-title">${dsIcon('shield', {size: 'sm'})}착용 장비</h4>
      <div class="cb-dsec-meta">
        <span class="ds-num"><b>${h(compEquip.equippedCount)}</b> / ${h(slots.length)} 장착</span>
      </div>
    </div>
    ${summaryBits ? `<p class="cb-eq-summary-line"><span>장비 합계</span><b class="ds-num">${h(plainStats(summaryBits))}</b></p>` : ''}
    ${lockNote}
    ${equippedHTML}
    ${emptyHTML}
  </section>`;
}

// ---------------------------------------------------------------- 섹션 ③: 성장과 수련 (대시보드)
function growthSection(state, name) {
  const progress = npcProgress(state, name);
  if (!progress) return '';
  const {ready, profile: gProfile, requirements} = npcTrainingRequirements(state, name);
  const activity = npcActivityContext(state, name);
  const actions = npcGrowthActions(state).filter(action => action.npcActivity?.kind === 'training' && action.people.includes(name));
  const eff = npcEffectiveStats(state, name);
  const plan = companionGrowthPlan(name);
  const power = npcGrowthPower(state, name);
  const statLabel = key => STAT_LABEL_MAP.get(key) || key;

  const xpPct = progress.nextXp ? Math.max(0, Math.min(100, Math.round(progress.xp / progress.nextXp * 100))) : 100;
  const statCells = STAT_FIELDS.map(({key, label}) => {
    const val = eff.stats[key] ?? 0;
    const grow = Math.max(0, (progress.stats[key] ?? 0) - (progress.baseStats[key] ?? 0));
    const eq = eff.equip?.[key] || 0;
    const isMain = plan?.roleStat === key;
    return `<div class="cb-stat-cell${isMain ? ' is-main' : ''}">
      <span class="cb-stat-cell-k">${isMain ? dsIcon('star-filled', {size: 'xs'}) : ''}${h(label)}</span>
      <span class="cb-stat-cell-v ds-num">${h(val)}${grow > 0 ? `<em class="is-grow" title="레벨 성장">+${grow}</em>` : ''}${eq > 0 ? `<em class="is-eq" title="착용 장비 보정">+${eq}</em>` : ''}</span>
    </div>`;
  }).join('');

  const combatEffects = [
    power.damagePct > 100 ? `피해 +${power.damagePct - 100}%${power.flatDamage ? ` (+${power.flatDamage})` : ''}` : (power.flatDamage ? `직접 피해 +${power.flatDamage}` : ''),
    power.healPct > 100 ? `회복 +${power.healPct - 100}%${power.flatHeal ? ` (+${power.flatHeal})` : ''}` : '',
    power.pct ? `기술 효과 +${power.pct}%p` : '',
    power.hp ? `최대 체력 +${power.hp}` : '',
    power.armor ? `피격 방어 +${power.armor}` : '',
  ].filter(Boolean);

  const uniqueOrder = plan ? [...new Set(plan.order)].map(statLabel) : [];
  const orderHTML = plan
    ? `<span class="cb-build-order">${plan.order.slice(0, 4).map(k => `<span>${h(statLabel(k))}</span>`).join(dsIcon('chevron-right', {size: 'xs'}))}</span>`
    : `<span class="cb-muted-note">${h(progress.statPoints)}포인트 전문 분야 배분</span>`;

  const ruleText = plan
    ? `오른 1점마다 ${statLabel(plan.attack)} 피해 +2% · 지혜 회복 +2% · 체력 최대 체력 +3 · ${statLabel(plan.roleStat)} 기술 효과 +0.5%p (성장 각 ${GROWTH_CAP}점 상한 · 장비 능력치 별도 합산)`
    : '';

  const doneEvents = Math.min(ready.count, ready.required);
  const pips = Array.from({length: Math.max(1, ready.required)}, (_, i) =>
    `<i class="cb-dia${i < doneEvents ? ' is-on' : ''}"></i>`
  ).join('');
  const reason = progress.lastGrowth?.reason || '아직 확인된 성장 활동이 없다.';

  const checkItems = [
    `<li class="${ready.ready ? 'is-ok' : 'is-wait'}">${dsIcon(ready.ready ? 'circle-check' : 'clock', {size: 'xs'})}<span>서로 다른 관련 현장 사건 (${h(doneEvents)} / ${h(ready.required)}건)</span></li>`,
    ...requirements.map(req => `<li class="is-wait">${dsIcon('info-circle', {size: 'xs'})}<span>${h(req)}</span></li>`),
    `<li class="is-wait">${dsIcon('notes', {size: 'xs'})}<span>최근 성장 · ${h(reason)}${activity.current ? ` / 진행 중 · ${h(activity.current.goal)} (남은 ${h(activity.current.remainingMinutes)}분)` : activity.recent ? ` / 독립 활동 · ${h(activity.recent.goal)} (${activity.recent.status === 'completed' ? '완료' : '중단'})` : ''}</span></li>`,
  ].join('');

  const trainButtons = actions.map(action =>
    actionButton(action.label, 'discover-city', '', 'ds-btn ds-btn--primary ds-btn--sm',
      `data-id="${h(action.id)}" data-turn="${h(state.turn)}"${state.pendingReply ? ' disabled' : ''}`)
  ).join('');

  return `<section class="cb-dsec" aria-label="성장과 수련">
    <div class="cb-dsec-head">
      <h4 class="cb-dsec-title">${dsIcon('bolt', {size: 'sm'})}성장과 수련</h4>
      <span class="cb-dsec-meta ds-num">출발 Lv.${h(progress.baseLevel)} → 현재 <b>Lv.${h(progress.level)}</b></span>
    </div>

    <div class="cb-npcg-head">
      <span class="cb-npcg-lv"><small>Lv.</small><b>${h(progress.level)}</b></span>
      <div class="ds-metric" data-tone="accent">
        <div class="ds-metric__head">
          <span class="ds-metric__label">${h(gProfile.growthType)}</span>
          <span class="ds-metric__value">${progress.nextXp ? `${h(progress.xp)}<span class="ds-metric__max"> / ${h(progress.nextXp)} 경험치 (다음까지 ${h(progress.nextXp - progress.xp)})</span>` : '최고 레벨'}</span>
        </div>
        <div class="ds-metric__track"><span class="ds-metric__fill" style="--ds-metric-pct:${xpPct}%"></span></div>
      </div>
    </div>

    <div class="ds-kv ds-kv--grid-3 cb-stat-grid" role="list" aria-label="기본 능력치">${statCells}</div>

    <div class="cb-build-rows">
      <div class="cb-build-row">
        <span class="cb-build-k">자동 투자${plan ? ` (${h(plan.roleLabel)} · ${h(statLabel(plan.roleStat))} 중심)` : ''}</span>
        ${orderHTML}
      </div>
      <div class="cb-build-row">
        <span class="cb-build-k">성장·장비 통합 전투 보정</span>
        <div class="cb-bonus-chips">
          ${combatEffects.length
            ? combatEffects.map(effText => `<span class="ds-badge ds-badge--status ds-num" data-tone="accent">${h(effText)}</span>`).join('')
            : '<span class="cb-muted-note">아직 적용된 추가 보정 없음</span>'}
        </div>
      </div>
      ${ruleText ? `<details class="cb-disclosure is-subtle" data-notebook-detail="growth-rule:${h(name)}">
        <summary><span>${dsIcon('info-circle', {size: 'xs'})}성장 보정 계산 규칙 보기</span>${dsIcon('chevron-down', {size: 'xs', className: 'cb-disclosure-chev'})}</summary>
        <p class="cb-rule-note">${h(ruleText)}</p>
      </details>` : ''}
    </div>

    <div class="cb-train-block">
      <div class="cb-train-head">
        <strong class="cb-train-title">${dsIcon('target', {size: 'sm'})}${h(gProfile.trainingLabel)}</strong>
        <div class="cb-train-meta">
          <span class="ds-badge ds-badge--status" data-tone="info">숙련 ${h(progress.mastery)}회 완료</span>
          <span class="cb-train-pips" aria-label="사건 진행 ${h(doneEvents)}/${h(ready.required)}">${pips}<b class="ds-num">${h(doneEvents)}/${h(ready.required)}</b></span>
        </div>
      </div>
      <ul class="cb-train-checks">${checkItems}</ul>
      <div class="cb-train-foot">
        <p class="cb-train-limit">${h(gProfile.limits.join(' '))}</p>
        ${trainButtons ? `<div class="ds-btn-group" data-layout="hug">${trainButtons}</div>`
          : `<span class="cb-muted-note">${h(ready.ready ? '참가자와 장소·관계 조건을 갖추면 수련할 수 있습니다.' : '관련 현장 사건을 더 겪은 뒤 수련할 수 있습니다.')}</span>`}
      </div>
    </div>
  </section>`;
}

// ---------------------------------------------------------------- 섹션 ④: 교류 · 취향 & 동료 후원
function socialSection(state, model, name) {
  const giftHistory = giftHistoryForPerson(state, name);
  const gateInfo = gateDossierFor(state, name);
  const patronage = companionPatronageBlock(state, name, {
    affinities: model.affinities,
    revision: model.fieldRevision,
    busy: Boolean(state.pendingReply),
    scope: 'person',
    surface: 'dark',
  });

  const tokensHTML = giftHistory.tokens.length
    ? `<div class="cb-token-row">${giftHistory.tokens.map(t =>
        `<span class="ds-badge ds-badge--status" data-tone="warning">${dsIcon('star-filled', {size: 'xs'})}${h(t.label)} · ${h(t.itemName)} (${h(t.day)}일차 ${h(t.place)})</span>`
      ).join('')}</div>`
    : '';

  const loves = [
    ...(gateInfo?.taste ? [`${gateInfo.taste.label} · 쪽지`] : []),
    ...giftHistory.discovered.filter(d => d.reaction === 'love').map(d => d.itemName),
  ];
  const likes = giftHistory.discovered.filter(d => d.reaction === 'like').map(d => d.itemName);
  const dislikes = giftHistory.discovered.filter(d => d.reaction === 'dislike').map(d => d.itemName);
  const neutrals = giftHistory.discovered.filter(d => !['love', 'like', 'dislike'].includes(d.reaction)).map(d => d.itemName);
  const hasTastes = loves.length || likes.length || dislikes.length || neutrals.length;

  const tasteRow = (label, items, tone, icoName) => items.length
    ? `<div class="cb-taste-row"><span class="cb-taste-label">${h(label)}</span><div class="cb-taste-chips">${items.map(it =>
        `<span class="ds-badge ds-badge--status" data-tone="${tone}">${icoName ? dsIcon(icoName, {size: 'xs'}) : ''}${h(it)}</span>`
      ).join('')}</div></div>`
    : '';

  const tastesHTML = hasTastes
    ? `<div class="cb-taste-rows">
        ${tasteRow('매우 좋아함', loves, 'success', 'heart-filled')}
        ${tasteRow('좋아함', likes, 'info', 'check')}
        ${tasteRow('보통', neutrals, 'neutral', '')}
        ${tasteRow('별로', dislikes, 'danger', 'x')}
      </div>`
    : '<p class="cb-muted-note">직접 선물을 건네거나 평상 쪽지를 주고받으며 취향을 알아갈 수 있습니다.</p>';

  const gateNoteHTML = gateInfo && (gateInfo.rel || gateInfo.replyExcerpt)
    ? `<div class="cb-gate-note">
        <span class="cb-gate-note-head">${dsIcon('notes', {size: 'xs'})}평상 쪽지 · 알아낸 인연</span>
        ${gateInfo.rel ? `<p><b>${h(gateInfo.rel.with)}</b> — ${h(gateInfo.rel.note)}</p>` : ''}
        ${gateInfo.replyExcerpt ? `<p class="is-quote">“${h(gateInfo.replyExcerpt)}”</p>` : ''}
      </div>`
    : '';

  const adoptedPets = castPerson(name)
    ? catRoster(state).filter(row => !row.owned && row.recipient?.name === name)
    : [];
  const adoptedPetsHTML = adoptedPets.length
    ? `<div class="cb-gate-note">
        <span class="cb-gate-note-head">${dsIcon('heart-filled', {size: 'xs'})}입양해 키우는 반려동물</span>
        ${adoptedPets.map(pet => {
          const bits = [
            pet.adoptedDateLabel ? `입양일 ${pet.adoptedDateLabel}` : '',
            pet.birthdayLabel ? `생일 ${pet.birthdayLabel}${pet.birthdayToday ? ' · 오늘 생일!' : ''}` : '',
          ].filter(Boolean).join(' · ');
          return `<p><b>${h(pet.name)}</b> (${h(pet.speciesLabel)})${bits ? ` — ${h(bits)}` : ''}</p>`;
        }).join('')}
      </div>`
    : '';

  return `<section class="cb-dsec" aria-label="교류와 동료 후원">
    <div class="cb-dsec-head">
      <h4 class="cb-dsec-title">${dsIcon('gift', {size: 'sm'})}교류 · 취향 &amp; 동료 후원</h4>
      <div class="cb-dsec-meta">
        <span class="ds-num">오늘 선물 ${h(giftHistory.giftedToday)}/${h(giftHistory.limit)}</span>
        <span class="ds-badge ds-badge--status" data-tone="${giftHistory.canGiftToday ? 'success' : 'neutral'}">${giftHistory.canGiftToday ? '선물 가능' : '오늘 완료'}</span>
      </div>
    </div>
    ${tokensHTML}
    ${tastesHTML}
    ${gateNoteHTML}
    ${adoptedPetsHTML}
    ${patronage}
  </section>`;
}

// ---------------------------------------------------------------- 섹션 ⑤: 최근 대사 & 인물 기록 (L3 세그먼트)
function recordSection(state, person, loreTab) {
  const name = person.name;
  const introduced = storyIntroduction(state, name);
  const latest = state.log.findLast(entry => entry.role === 'companion' && sceneSpeaker(entry, state) === name &&
    (!state.pendingReply || entry.turn !== state.pendingReply.turn));
  const bonds = expeditionBonds(state).filter(record => record.people.includes(name));

  const quoteHTML = latest
    ? `<div class="cb-quote-block">
        <div class="cb-quote-head"><span>${dsIcon('blockquote', {size: 'xs'})}최근 장면 속 대사</span>${latest.turn ? `<small class="ds-num">${h(latest.turn)}턴</small>` : ''}</div>
        <blockquote>${h(latest.text)}</blockquote>
      </div>`
    : '';

  const summaryCols = [];
  if (person.progression?.note) {
    summaryCols.push(`<div class="cb-summary-col"><p class="cb-subhead">${dsIcon('compass', {size: 'xs'})}원정에서 맡는 일</p><p class="cb-prose-p">${h(person.progression.note)}</p></div>`);
  }
  if (introduced?.evidence) {
    summaryCols.push(`<div class="cb-summary-col"><p class="cb-subhead">${dsIcon('spark', {size: 'xs'})}첫 만남</p><div class="cb-prose">${paragraphsHTML(introduced.evidence)}</div></div>`);
  }
  if (bonds.length) {
    summaryCols.push(`<div class="cb-summary-col"><p class="cb-subhead">${dsIcon('users', {size: 'xs'})}이번 원정 인연 <span class="ds-badge ds-badge--count">${bonds.length}</span></p>${bonds.map(b => `<p class="cb-prose-p"><b>${h(b.people.join(' · '))}</b> · ${h(b.note)}</p>`).join('')}</div>`);
  }

  // L3 세그먼트 탭 동적 구성 (내용이 있는 항목만 표시)
  const hasBg = Boolean(person.craft && (!introduced || person.expedition || castIdentityKnown(state, name)));
  const hasApp = Boolean(!introduced && person.appearance);
  const hasManner = Boolean(!introduced && person.manner);
  const hasSpeech = Boolean(!introduced && person.speech?.length);
  const preRels = introduced ? [] : [...(person.relationships || [])];
  const shared=priorBond(state.player,name);
  if (shared) preRels.unshift({player:true,name:state.player.name,note:shared.relation,paragraphs:shared.story ? [shared.story] : []});

  const tabs = [];
  if (hasBg || hasApp) {
    const content = [
      hasBg ? `<div class="cb-lore-part"><p class="cb-subhead">${dsIcon('book', {size: 'xs'})}인물 배경</p><div class="cb-prose">${paragraphsHTML(person.craft)}</div></div>` : '',
      hasApp ? `<div class="cb-lore-part"><p class="cb-subhead">${dsIcon('users', {size: 'xs'})}외견</p><div class="cb-prose">${paragraphsHTML(person.appearance)}</div></div>` : '',
    ].filter(Boolean).join('');
    tabs.push({id: 'profile', label: hasBg && hasApp ? '배경 · 외견' : hasBg ? '인물 배경' : '외견', body: content});
  }
  if (hasManner || hasSpeech) {
    const speechHTML = hasSpeech
      ? `<div class="cb-lore-part"><p class="cb-subhead">${dsIcon('chat', {size: 'xs'})}말투 샘플</p>${person.voice ? `<div class="cb-prose">${paragraphsHTML(person.voice)}</div>` : ''}<div class="cb-speech-list">${person.speech.map(line => `<div class="cb-speech-item">${dsIcon('blockquote', {size: 'xs'})}<span>${h(cleanSpeechSample(line))}</span></div>`).join('')}</div></div>`
      : '';
    const content = [
      hasManner ? `<div class="cb-lore-part"><p class="cb-subhead">${dsIcon('notebook', {size: 'xs'})}행동 양식</p><div class="cb-prose">${paragraphsHTML(person.manner)}</div></div>` : '',
      speechHTML,
    ].filter(Boolean).join('');
    tabs.push({id: 'manner', label: hasManner && hasSpeech ? '행동 · 말투' : hasManner ? '행동 양식' : '말투 샘플', body: content});
  }
  if (preRels.length) {
    const canonRelNotes = new Map((castPerson(name)?.relationships || []).map(r => [r.name, r.note || '']));
    const relsHTML = `<div class="cb-prerel-list">${preRels.map((rel, idx) => {
      const note = rel.note || canonRelNotes.get(rel.name) || '';
      return `<details class="cb-prerel-row" data-notebook-detail="pre-rel:${h(name)}:${h(rel.name)}"${idx === 0 ? ' open' : ''}>
        <summary>
          <span class="ds-thumb ds-thumb--sm ds-thumb--portrait" aria-hidden="true">${rel.player ? operatorPortrait(state.player) : npcPortrait(rel.name, null, {size: 's'})}</span>
          <span class="cb-prerel-info"><b>${h(rel.name)}</b>${note ? `<small>${h(note)}</small>` : ''}</span>
          ${dsIcon('chevron-down', {size: 'xs', className: 'cb-disclosure-chev'})}
        </summary>
        <div class="cb-prerel-body">${(rel.paragraphs || []).map(paragraphsHTML).join('')}</div>
      </details>`;
    }).join('')}</div>`;
    tabs.push({id: 'rels', label: '등반 전 인연', count: preRels.length, body: relsHTML});
  }

  const activeTab = tabs.find(t => t.id === loreTab) || tabs[0] || null;
  const loreSwitch = tabs.length > 1
    ? `<div class="ds-tabs ds-tabs--segmented cb-lore-tabs" role="tablist" aria-label="${h(name)} 인물 기록 분류">${tabs.map(t =>
        `<button type="button" id="cb-lore-tab-${h(t.id)}" aria-controls="cb-lore-panel" class="ds-tab" role="tab" data-act="book-person-lore" data-id="${h(t.id)}" aria-selected="${t.id === activeTab.id}" tabindex="${t.id === activeTab.id ? 0 : -1}"><span class="ds-tab__label">${h(t.label)}</span>${t.count ? `<span class="ds-badge ds-badge--count">${h(t.count)}</span>` : ''}</button>`
      ).join('')}</div>`
    : '';

  const atlasLink = person.canon || person.expedition
    ? `<a class="ds-btn ds-btn--ghost ds-btn--xs cb-atlas-link" href="https://tommotomo.github.io/NPSC-Tower-Atlas/#people/${encodeURIComponent(name)}" target="_blank" rel="noopener noreferrer">${dsIcon('book', {size: 'xs'})}도시록 전문 열기${dsIcon('arrow-up-right', {size: 'xs'})}</a>`
    : '';

  if (!quoteHTML && !summaryCols.length && !activeTab && !atlasLink) return '';

  return `<section class="cb-dsec" aria-label="최근 대사 및 인물 기록">
    <div class="cb-dsec-head">
      <h4 class="cb-dsec-title">${dsIcon('notebook', {size: 'sm'})}최근 대사 &amp; 인물 기록</h4>
      ${atlasLink}
    </div>
    ${quoteHTML}
    ${summaryCols.length ? `<div class="cb-summary-cols${summaryCols.length === 1 ? ' is-single' : ''}">${summaryCols.join('')}</div>` : ''}
    ${loreSwitch}
    ${activeTab ? `<div class="cb-lore-body"${loreSwitch ? ` role="tabpanel" id="cb-lore-panel" aria-labelledby="cb-lore-tab-${h(activeTab.id)}"` : ''}>${activeTab.body}</div>` : ''}
  </section>`;
}

function personVignetteBanner(state, person, name) {
  const sourceUrl = npcPortraitUrl(name);
  const cutoutRaw = sourceUrl ? localNpcPortrait(sourceUrl, {size: 'l', cutout: true}) : '';
  const cutoutUrl = cutoutRaw && cutoutRaw.includes('/portraits-cutout/') ? cutoutRaw : '';
  const latest = (state?.log || []).findLast(entry => entry.role === 'companion' && sceneSpeaker(entry, state) === name &&
    (!state.pendingReply || entry.turn !== state.pendingReply.turn));
  const rawQuote = latest?.text
    ? String(latest.text).trim().replace(/^["“”'‘’]+|["“”'‘’]+$/gu, '')
    : person?.speech?.[0] ? cleanSpeechSample(person.speech[0]) : '';
  const quoteText = rawQuote.length > 96 ? rawQuote.slice(0, 95).trimEnd() + '…' : rawQuote;
  if (!cutoutUrl && !quoteText) return '';
  const handAttr = handwritingAttr(name);
  const sourceTag = latest ? '최근 장면의 한마디' : '인물 필체 메모';
  return `<div class="cb-person-vignette" data-has-cutout="${cutoutUrl ? '1' : '0'}">
    ${cutoutUrl ? `<span class="cb-person-cutout" aria-hidden="true"><img src="${h(cutoutUrl)}" alt="" loading="lazy" decoding="async" draggable="false"></span>` : ''}
    ${quoteText ? `<figure class="cb-person-handquote" data-surface="parchment">
      <figcaption class="cb-person-handquote-kicker dossier-mono">✦ ${h(name)} · ${sourceTag}</figcaption>
      <p class="cb-person-handquote-text"${handAttr}>“${h(quoteText)}”</p>
    </figure>` : ''}
  </div>`;
}

// 고른 사람의 인물 도시에 (무테두리 · 무그라데이션 · 5대 섹션)
function personRecord(state, model, name, {loreTab = 'profile', includeHero = false} = {}) {
  const person = partyPerson(name, state);
  if (!person) return '';
  const roster = partyRoster(state);
  const travelling = roster.travellers.includes(name);
  const affinity = model.affinities.get(name) || characterAffinities(state).get(name) || null;
  const compHealth = travelling ? companionHealth(state, name) : null;
  const alive = !travelling || (compHealth?.current ?? 0) > 0;
  const compEquip = (model.companionEquipment || []).find(entry => entry.name === name)
    || (person.canon ? fieldView(state).companionEquipment?.find(entry => entry.name === name) : null)
    || null;
  const showEquip = Boolean(compEquip && (travelling || compEquip.equippedCount > 0));
  const vignette = personVignetteBanner(state, person, name);

  return `<section class="cb-person" data-companion-profile="${h(name)}" aria-label="${h(name)} 인물 기록">
    ${includeHero ? heroCard(state, model, name, partyMemberActionsHTML(state, name), true, {travelling}) : ''}
    ${vignette}
    ${perksSection(state, name, affinity, {travelling, alive})}
    ${person.canon ? personalStoryReading(name,affinity,'book',state) : ''}
    ${showEquip ? equipmentSection(state, name, compEquip, model.fieldRevision) : ''}
    ${travelling ? growthSection(state, name) : ''}
    ${socialSection(state, model, name)}
    ${recordSection(state, person, loreTab)}
  </section>`;
}

function ornamentFolio(state, model, entries, selected) {
  const entryByName = new Map(entries.map(e => [e.name, e]));
  const partySet = new Set(partyRoster(state).travellers);
  let unlocked = 0;
  const cells = FOLIO_CAST.map(name => {
    const entry = entryByName.get(name);
    const inParty = partySet.has(name);
    const met = Boolean(entry || inParty || storyIntroduction(state, name));
    if (met) unlocked += 1;
    const orn = diaryOrnamentUrl(name);
    const rec = model.affinities.get(name) || characterAffinities(state).get(name) || null;
    const trust = relationshipMetric(rec);
    const stage = trust?.stage || (met ? '조우' : '미조우');
    const isRomantic = Boolean(rec?.confirmed && /연인|약혼|혼인|부부/u.test(String(rec.confirmed)));
    const isSel = selected === name;
    if (!met) {
      return `<span class="cb-folio-plate is-unmet" title="아직 만나지 않은 인물의 인장 자리" aria-label="미조우 인장">
        <span class="cb-folio-art" aria-hidden="true">${orn ? `<img src="${h(orn)}" alt="" loading="lazy" draggable="false">` : ''}</span>
        <span class="cb-folio-meta"><b>???</b><small>미조우</small></span>
      </span>`;
    }
    return `<button type="button" class="cb-folio-plate is-met${isSel ? ' is-selected' : ''}${isRomantic ? ' is-romantic' : ''}" data-act="book-person" data-id="${h(name)}" aria-pressed="${isSel}" title="${h(name)} · ${h(stage)}${trust ? ` (${trust.value})` : ''} — 눌러서 인물 기록 보기">
      <span class="cb-folio-art" aria-hidden="true">${orn ? `<img src="${h(orn)}" alt="" loading="lazy" draggable="false">` : ''}</span>
      <span class="cb-folio-meta"><b>${h(name)}</b><small>${h(stage)}</small></span>
    </button>`;
  }).join('');
  return `<details class="cb-ornament-folio" data-notebook-detail="bond-ornament-folio">
    <summary class="cb-folio-summary">
      <span><i class="cb-star">✦</i>인연 오너먼트 인장첩</span>
      <span class="cb-folio-count ds-num"><b>${unlocked}</b> / ${FOLIO_CAST.length}</span>
      ${ARROW}
    </summary>
    <div class="cb-folio-grid" role="group" aria-label="인연 오너먼트 인장첩">${cells}</div>
  </details>`;
}

function bonds(state, model, {relationFilter, relationSort, person, loreTab}) {
  const roster = partyRoster(state);
  const entries = buildRelationEntries(model);
  const selected = person && (roster.travellers.includes(person) || person === (state.encounter || state.companion) || entries.some(e => e.name === person)) ? person : null;
  const selectedInParty = Boolean(selected && roster.travellers.includes(selected));

  let matesHTML = '';
  if (!roster.travellers.length) {
    matesHTML = '<p class="cb-empty">지금은 혼자 걷고 있다. 장면에서 만난 사람이 여기에 적힌다.</p>';
  } else if (roster.travellers.length === 1) {
    const only = roster.travellers[0];
    matesHTML = `<div class="cb-mates is-solo">${heroCard(state, model, only, partyMemberActionsHTML(state, only), only === selected)}</div>`;
  } else if (selectedInParty) {
    matesHTML = `${partyStrip(state, model, roster.travellers, selected)}<div class="cb-mates is-solo">${heroCard(state, model, selected, partyMemberActionsHTML(state, selected), true)}</div>`;
  } else {
    matesHTML = `<div class="cb-mates">${roster.travellers.map(name => compactMateRow(state, model, name, partyMemberActionsHTML(state, name))).join('')}</div>`;
  }

  const free = Math.max(0, MAX_PARTY_SIZE - 1 - roster.travellers.length);
  const slots = free ? `<p class="cb-free"><span aria-hidden="true">${'<i>+</i>'.repeat(Math.min(free, 4))}</span>빈자리 ${free} · 아래에서 사람을 골라 만나거나 동행을 정한다</p>` : '';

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
  const lastSeen = new Map(model.pastPeople.map(p => [p.name, p]));
  const whereOf = entry => {
    if (entry.isCurrent) return `${model.place.location}에 있음`;
    const past = lastSeen.get(entry.name);
    return [past?.place && `${past.place}에서`, past?.travelled ? '이전 동행' : past?.helped ? '이전 협력' : ''].filter(Boolean).join(' · ');
  };
  const focus = state.encounter || state.companion;
  const rows = list.map(entry => {
    const acts = !entry.isParty && partyMemberActionsHTML(state, entry.name);
    const where = whereOf(entry);
    return plainText(relationRowHTML(entry, state))
      .replace(/(<span class="sb-rel-stage"[^>]*>)([^<]*)(<\/span>)/u, (all, open, text, close) => `${open}${text}${where ? ' · ' + h(where) : ''}${close}`)
      .replace('<summary class="sb-rel-head">', `<summary class="sb-rel-head"><span class="cb-rel-face" aria-hidden="true">${npcPortrait(entry.name, null, {size: 's'})}</span><b class="cb-rel-num${entry.score >= 30 ? ' is-high' : ''}">${entry.hasAffinity ? h(entry.score) : '–'}</b>${entry.name === focus ? '<i class="cb-rel-talk">대화 상대</i>' : ''}`)
      .replace('<div class="sb-rel-body">', `<div class="sb-rel-body">${acts ? `<div class="party-actions">${acts}</div>` : ''}`);
  }).join('');
  // 신뢰 기록이 아직 없는 현장 인물도 빠뜨리지 않는다.
  const strangers = roster.present.filter(name => !roster.travellers.includes(name) && !listed.has(name))
    .map(name => wrapRemovableRelationRow(
      `<details class="sb-rel-row" data-notebook-detail="rel:${h(name)}" data-rel-person="${h(name)}"><summary class="sb-rel-head"><span class="cb-rel-face" aria-hidden="true">${npcPortrait(name, null, {size: 's'})}</span><b class="cb-rel-num">–</b><span class="sb-rel-name">${h(name)}</span><span class="sb-rel-stage">처음 보는 사람 · ${h(model.place.location)}에 있음</span></summary><div class="sb-rel-body"><div class="party-actions">${partyMemberActionsHTML(state, name)}</div></div></details>`,
      name,
      state,
    )).join('');
  const notes = [
    ...model.reportedRelationships.map(r => `<li><b>${h(r.name)}</b>${h(r.value)}</li>`),
    model.relationships ? `<li class="is-note">${h(recordLines(model.relationships))}</li>` : '',
  ].join('');

  return `<section class="cb-col cb-bonds" aria-label="인연과 일행">
    <div class="cb-sec"><h3>인연</h3><span class="cb-en">Bonds</span><span class="cb-cnt">만난 사람 <b>${entries.length}</b></span></div>
    <p class="cb-kicker cb-sub"><span><i class="cb-star">✦</i>일행</span><span><b>${roster.travellers.length + 1}</b> / ${MAX_PARTY_SIZE} · 등반자 포함</span></p>
    ${matesHTML}
    ${slots}
    ${selected ? personRecord(state, model, selected, {loreTab, includeHero: !selectedInParty}) : ''}
    ${ornamentFolio(state, model, entries, selected)}
    <div class="cb-meet">${partyPickerHTML(state)}${state.pendingReply ? '<p class="cb-empty">진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있다.</p>' : ''}</div>
    <p class="cb-kicker cb-sub"><span><i class="cb-star">✦</i>만난 사람</span><span class="ds-chip-group cb-chips">${chip('current', `지금 곁에 ${here}`)}${chip('all', `전체 ${entries.length}`)}${chip('past', `이전 ${entries.filter(entry => !entry.isCurrent).length}`)}<button type="button" class="ds-chip ds-chip--sm cb-chip" data-act="relation-sort" data-id="${sort === 'score' ? 'recent' : 'score'}" aria-label="정렬 기준 바꾸기">${sort === 'score' ? '신뢰순' : '최근순'} ↓</button></span></p>
    ${rows || (filter !== 'past' && strangers) ? `<div class="cb-rels">${rows}${filter !== 'past' ? strangers : ''}</div>` : `<p class="cb-empty">${filter === 'current' ? '지금 곁에 있는 사람이 없다.' : filter === 'past' ? '이전에 만난 사람이 없다.' : '아직 만난 사람이 없다.'}</p>`}
    ${filter === 'current' && entries.length > here ? `<p class="cb-more"><button type="button" class="ds-btn ds-btn--link cb-link" data-act="relation-filter" data-id="all">원정에서 만난 사람 ${entries.length}명 모두 보기 ${ARROW}</button></p>` : ''}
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
  const cancel = quest.canCancel ? `<button type="button" class="ds-btn ds-btn--link cb-link" ${base} data-command="cancel" aria-label="${h(quest.name + ' · 의뢰 중단')}"${quest.cancelBlocked ? ` disabled title="${h(quest.cancelBlocked)}"` : ''}>의뢰 중단</button>` : '';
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
    <p class="cb-quest-foot"><span>${mission.reward ? '보상 · ' + h(rewardText(mission.reward)) : h(mission.statusLabel || '')}</span><span class="cb-quest-acts"><button type="button" class="ds-btn ds-btn--link cb-link" data-act="focus-objective">지도에서 보기</button></span></p>
  </article>`;
  const stage = {signs: '징후', sighted: '목격', responded: '대응 기록'};
  const threats = [mission.boss, mission.sideEncounter].map((encounter, index) => encounter ? `<details class="cb-threat" data-notebook-detail="${index === 1 ? 'forest-monster' : 'floor-threat'}"><summary><b>${h(index === 1 ? '선택 조우 · ' + (encounter.name || '샛길의 흔적') : (encounter.name || '현장의 징후'))}</b><small>${h(stage[encounter.stage] || '')}</small></summary><p>${h(encounter.evidence)}</p></details>` : '').join('');
  return `<section class="cb-sheet cb-quests" data-surface="parchment" aria-label="임무"><div class="cb-sheet-in">
    <div class="cb-sec"><h3>임무</h3><span class="cb-en">Commission</span><span class="cb-cnt">맡은 일 <b>${held.length}</b></span></div>
    ${goal}${threats}
    ${held.map(quest => heldQuest(quest, kit.revision)).join('')}
    <div class="cb-sec is-sm"><h3>이곳에서 받을 수 있는 일</h3><span class="cb-cnt">${h(model.place.location)} · <b>${offered.length}</b></span></div>
    ${offered.length ? offered.map(quest => offeredQuest(quest, kit.revision)).join('') : '<p class="cb-empty">지금 이곳에 새로 들어온 일은 없다.</p>'}
    ${done.length ? `<details class="cb-done" data-notebook-detail="book-quests-done"><summary>끝낸 일 <b>${done.length}</b>${ARROW}</summary>${historyList('book-quests', state.id, done, quest => `<li><details><summary><b>${h(quest.name)}</b><small>${h([questKind(quest)[0], quest.location].filter(Boolean).join(' · '))}</small></summary><div class="cb-done-body">${quest.description ? `<p>${h(quest.description)}</p>` : ''}<p class="cb-quest-next"><i class="cb-dia is-on"></i><span>${h(quest.objective)}</span></p><p class="cb-done-reward">보상 · ${h(rewardText(quest.rewardLabel))}</p>${sourceSceneLink('제안받은 장면', quest.createdTurn) ? `<p class="cb-quest-source">${sourceSceneLink('제안받은 장면', quest.createdTurn)}</p>` : ''}</div></details></li>`, {tag: 'ol'})}</details>` : ''}
  </div></section>`;
}

export function bookPageThree(state, model, {relationFilter = 'all', relationSort = 'score', person = null, loreTab = 'profile'} = {}) {
  return profile(state, model) + bonds(state, model, {relationFilter, relationSort, person, loreTab}) + quests(state, model);
}
