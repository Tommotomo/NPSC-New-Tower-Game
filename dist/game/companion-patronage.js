import {
  ALBUM_MIN_SCORE,
  COMPANION_PATRONAGE_DATA,
  KEEPSAKE_MIN_SCORES,
  KEEPSAKE_STAGE_LABELS,
  MAX_ENGRAVING_LENGTH,
  PATRONAGE_PRICES,
  PROJECT_MIN_SCORES,
  PROJECT_STAGE_LABELS,
  patronAlbumItemId,
  patronDecorItemId,
  patronProjectItemId,
} from './companion-patronage-data.js';
import {characterAffinities} from './affinity.js';
import {perkSpecForRecord} from './affinity-perks.js';
import {combatEngaged} from './combat-rules.js';
import {formatMoney} from './currency.js';
import {placeById} from './data.js';
import {partyRoster, travellingParty} from './party.js';
import {adventureDay} from './world-clock.js';
import {worldPatronageProjectForNpc} from './account-world.js';

export const PATRONAGE_ACTIONS = Object.freeze([
  'patron-keepsake',
  'patron-project',
  'patron-engrave',
  'patron-album',
  'patron-reset',
]);

export function isPatronageEligibleName(state, person) {
  return Boolean(
    typeof person === 'string' &&
    Object.hasOwn(COMPANION_PATRONAGE_DATA, person) &&
    person !== state?.player?.name
  );
}

function relationSummary(state, person, affinitiesMap = null) {
  const affinities = affinitiesMap || characterAffinities(state);
  const record = affinities.get(person) || null;
  const spec = perkSpecForRecord(record || {name: person, score: 0, stage: '얼굴만 아는 사이', confirmed: null});
  const travelling = travellingParty(state).includes(person);
  return {
    met: Boolean(record) || travelling,
    travelling,
    score: spec.effectiveScore,
    scoreLabel: spec.trust !== undefined ? '신뢰' : '호감도',
    stage: spec.stage,
    isNegative: spec.isNegative,
    isRomantic: spec.isRomantic,
  };
}

export function canUnlockKeepsakeTier(relation, tierIndex) {
  if (!relation || relation.isNegative) return false;
  if (tierIndex < 0 || tierIndex >= KEEPSAKE_MIN_SCORES.length) return false;
  if (relation.isRomantic) return true;
  return relation.score >= KEEPSAKE_MIN_SCORES[tierIndex];
}

export function canUnlockProjectTier(relation, tierIndex) {
  if (!relation || relation.isNegative) return false;
  if (tierIndex < 0 || tierIndex >= PROJECT_MIN_SCORES.length) return false;
  if (relation.isRomantic) return true;
  return relation.score >= PROJECT_MIN_SCORES[tierIndex];
}

function projectTierOf(stored, person, projectId) {
  if (stored?.projects?.includes(projectId)) return 3;
  return Math.max(0, Math.min(3, stored?.projectStages?.[person] || 0));
}

// 함께 걸은 층수·방문 도시를 일지(log)에서 읽기 전용으로 집계한다.
export function companionJourneyStats(state, person) {
  const floors = new Set();
  const cities = new Set();
  let withPlayer = false;
  const checkPlace = placeId => {
    const place = placeById[placeId];
    if (!place) return;
    if (place.towerFloor > 0) floors.add(place.towerFloor);
    else if (place.id && !['hall', 'gate', 'prep', 'forestEntrance'].includes(place.id)) cities.add(place.id);
  };
  for (const line of state?.log || []) {
    if (!line) continue;
    if (line.role === 'system') {
      if (line.partyAction === 'join' && line.person === person) withPlayer = true;
      if (line.partyAction === 'leave' && line.person === person) withPlayer = false;
      if (Array.isArray(line.ascentParty) && line.ascentParty.includes(person)) {
        withPlayer = true;
        checkPlace(line.place);
      }
    }
    if (withPlayer && line.place) checkPlace(line.place);
  }
  if (travellingParty(state).includes(person) && state?.place) checkPlace(state.place);
  const parts = [];
  if (floors.size > 0) parts.push(`함께 오른 ${floors.size}개 층`);
  if (cities.size > 0) parts.push(`함께 들른 도시 ${cities.size}곳`);
  return {
    floors: floors.size,
    cities: cities.size,
    summary: parts.length ? `${parts.join(' · ')} 수록` : '함께 걸어온 여정 기록 수록',
  };
}

export function patronageStatus(state, person, affinitiesMap = null) {
  if (!isPatronageEligibleName(state, person)) return null;
  const spec = COMPANION_PATRONAGE_DATA[person];
  const rel = relationSummary(state, person, affinitiesMap);
  const stored = state?.field?.patronage || {};
  const coins = state?.field?.coins ?? 0;

  const keepsakeTier = Math.max(0, Math.min(3, stored.keepsakes?.[person] || 0));
  const nextKeepsakeCost = keepsakeTier < 3 ? PATRONAGE_PRICES.keepsakeTiers[keepsakeTier] : 0;
  const nextKeepsakeStageLabel = keepsakeTier < 3 ? KEEPSAKE_STAGE_LABELS[keepsakeTier] : '';
  const keepsakeUnlocked = keepsakeTier < 3 && canUnlockKeepsakeTier(rel, keepsakeTier);

  let keepsakeBlock = '';
  if (keepsakeTier >= 3) keepsakeBlock = '이미 3단계 생활 명품을 완성했어.';
  else if (rel.isNegative) keepsakeBlock = `${person}과는 현재 관계가 서먹해 후원하기 어려워.`;
  else if (!keepsakeUnlocked) {
    keepsakeBlock = `${keepsakeTier + 1}단계 생활 애장품은 ${nextKeepsakeStageLabel} 달성 후 맞출 수 있어 (현재 ${rel.scoreLabel} ${rel.score}).`;
  } else if (coins < nextKeepsakeCost) {
    keepsakeBlock = `${formatMoney(nextKeepsakeCost)}이 필요해.`;
  }

  const projectTier = projectTierOf(stored, person, spec.project.id);
  const ownProjectDone = projectTier >= 3;
  const sharedProject = !ownProjectDone ? worldPatronageProjectForNpc(state, person) : null;
  const projectDone = ownProjectDone || Boolean(sharedProject?.knownNow && sharedProject.completed);
  const nextProjectCost = projectTier < 3 ? spec.project.tierCosts[projectTier] : 0;
  const nextProjectStageLabel = projectTier < 3 ? PROJECT_STAGE_LABELS[projectTier] : '';
  const projectUnlocked = !projectDone && !sharedProject && projectTier < 3 && canUnlockProjectTier(rel, projectTier);
  let projectBlock = '';
  if (ownProjectDone) projectBlock = '이미 3단계 숙원 후원을 마쳤어.';
  else if (sharedProject) {
    projectBlock = sharedProject.knownNow
      ? (sharedProject.completed
        ? `이미 등반자 ${sharedProject.climberName}의 후원으로 이루어진 숙원이야.`
        : `이미 등반자 ${sharedProject.climberName}의 후원으로 진행 중인 숙원이야 (${sharedProject.stage}/3단계).`)
      : '이 숙원은 다른 인연으로 이어질 예정이라 중복 후원할 수 없어.';
  } else if (rel.isNegative) projectBlock = `${person}과는 현재 관계가 서먹해 후원하기 어려워.`;
  else if (!projectUnlocked) {
    projectBlock = `${projectTier + 1}단계 숙원 후원은 ${nextProjectStageLabel} 달성 후 진행할 수 있어 (현재 ${rel.scoreLabel} ${rel.score}).`;
  } else if (coins < nextProjectCost) {
    projectBlock = `${formatMoney(nextProjectCost)}이 필요해.`;
  }

  const engraved = stored.engraved?.[person] || null;
  const engravingCost = PATRONAGE_PRICES.engraving;
  let engraveBlock = '';
  if (rel.isNegative) engraveBlock = `${person}과는 현재 관계가 서먹해 각인 선물을 건네기 어려워.`;
  else if (!rel.met) engraveBlock = '먼저 장면에서 만난 인물에게만 각인 증표를 남길 수 있어.';
  else if (coins < engravingCost) engraveBlock = `${formatMoney(engravingCost)}이 필요해.`;

  const album = (stored.albums || []).find(entry => entry.person === person) || null;
  const albumCost = PATRONAGE_PRICES.album;
  const albumUnlocked = !rel.isNegative && (rel.travelling || rel.isRomantic || rel.score >= ALBUM_MIN_SCORE);
  let albumBlock = '';
  if (album) albumBlock = '이미 여정 화첩을 제본했어.';
  else if (rel.isNegative) albumBlock = `${person}과는 현재 관계가 서먹해 화첩을 묶기 어려워.`;
  else if (!albumUnlocked) {
    albumBlock = `여정 화첩 제본은 아는 사이(${rel.scoreLabel} ${ALBUM_MIN_SCORE}+) 또는 동행 중일 때 열려 (현재 ${rel.score}).`;
  } else if (coins < albumCost) {
    albumBlock = `${formatMoney(albumCost)}이 필요해.`;
  }

  const journey = companionJourneyStats(state, person);
  const summaryParts = [
    `생활 애장품 ${keepsakeTier}/3`,
    ownProjectDone
      ? '숙원 ✓'
      : sharedProject?.knownNow
        ? (sharedProject.completed ? `숙원 ✓(${sharedProject.climberName})` : `숙원 ${sharedProject.stage}/3(${sharedProject.climberName})`)
        : projectTier > 0
          ? `숙원 ${projectTier}/3`
          : (projectUnlocked ? '숙원 가능' : `숙원 ${PROJECT_MIN_SCORES[0]}+`),
    engraved ? '각인 있음' : null,
    album ? '화첩 ✓' : null,
  ].filter(Boolean);

  return {
    person,
    spec,
    relation: rel,
    keepsakeTier,
    nextKeepsakeCost,
    nextKeepsakeStageLabel,
    keepsakeUnlocked,
    keepsakeBlock,
    canBuyKeepsake: !keepsakeBlock,
    currentKeepsakeQuote: keepsakeTier > 0 ? spec.keepsake.quotes[keepsakeTier - 1] : '',
    projectTier,
    nextProjectCost,
    nextProjectStageLabel,
    currentProjectQuote: projectTier > 0 ? spec.project.quotes[projectTier - 1] : '',
    projectDone,
    ownProjectDone,
    sharedProjectPatron: sharedProject?.knownNow ? sharedProject.climberName : null,
    projectUnlocked,
    projectBlock,
    canBuyProject: !projectBlock,
    engraved,
    engravingCost,
    engraveBlock,
    canEngrave: !engraveBlock,
    album,
    albumCost,
    albumUnlocked,
    albumBlock,
    canBuyAlbum: !albumBlock,
    journey,
    summaryLine: summaryParts.join(' · '),
  };
}

// 등반자 수첩 프로필 선반 및 거처 진열 연동용 수집품 목록
export function patronageSouvenirs(state) {
  const stored = state?.field?.patronage;
  if (!stored) return [];
  const items = [];
  for (const [person, spec] of Object.entries(COMPANION_PATRONAGE_DATA)) {
    if (stored.projects?.includes(spec.project.id)) {
      items.push({
        id: spec.project.id,
        kind: '숙원',
        name: spec.project.rewardName,
        person,
      });
    }
    if ((stored.keepsakes?.[person] || 0) >= 3) {
      items.push({
        id: 'ks.' + person,
        kind: '애장품',
        name: spec.keepsake.decorName,
        person,
      });
    }
  }
  for (const album of stored.albums || []) {
    items.push({
      id: 'alb.' + album.person,
      kind: '화첩',
      name: album.title,
      person: album.person,
    });
  }
  return items;
}

// AI 장면 프롬프트 주입: 현재 장면에 등장 중인 인물(presentNames)만 1인 1줄로 요약.
// 기존 scene.relationshipTokens(우정/고백/약혼/결혼/호신부)와 중복되는 내용은 넣지 않는다.
export function patronagePromptContext(state, presentNames = []) {
  const stored = state?.field?.patronage;
  if (!stored || !Array.isArray(presentNames) || !presentNames.length) return [];
  const seen = new Set();
  const notes = [];
  for (const person of presentNames) {
    if (seen.has(person) || !Object.hasOwn(COMPANION_PATRONAGE_DATA, person)) continue;
    seen.add(person);
    const spec = COMPANION_PATRONAGE_DATA[person];
    const parts = [];
    const tier = stored.keepsakes?.[person] || 0;
    if (tier > 0) {
      parts.push(`생활 애장품 ${tier}단계(${spec.keepsake.tiers[tier - 1]}) — ${spec.keepsake.prompt}`);
    }
    const pTier = projectTierOf(stored, person, spec.project.id);
    if (pTier >= 3) {
      parts.push(`숙원 후원 완료(${spec.project.title}) — ${spec.project.prompt}`);
    } else if (pTier > 0) {
      parts.push(`숙원 후원 ${pTier}/3단계 진행 중(${spec.project.title} · ${spec.project.tiers[pTier - 1]} 완료) — ${spec.project.summary}`);
    }
    const eng = stored.engraved?.[person];
    if (eng?.text) {
      parts.push(`등반자가 증표에 새겨 준 문구: “${eng.text}”`);
    }
    const album = (stored.albums || []).find(entry => entry.person === person);
    if (album) {
      parts.push(`양장본 「${album.title}」(${album.summary || '함께 걸어온 여정'})을 소중히 간직하고 있다`);
    }
    if (parts.length) notes.push({person, note: parts.join(' / ')});
  }
  return notes;
}

function hasBatchim(word) {
  const s = String(word || '').trim();
  if (!s) return false;
  const code = s.charCodeAt(s.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return false;
}

function withAndParticle(word) {
  const s = String(word || '').trim();
  if (!s) return '등반자와';
  const code = s.charCodeAt(s.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return s + ((code - 0xac00) % 28 === 0 ? '와' : '과');
  return s + '과(와)';
}

function objectParticle(word) {
  return hasBatchim(word) ? '을' : '를';
}

function ensurePatronageBucket(state) {
  state.field.patronage ??= {};
  return state.field.patronage;
}

function grantPatronageItem(state, itemId) {
  if (!itemId) return;
  state.items ??= {};
  if (!(state.items[itemId] > 0)) state.items[itemId] = 1;
}

// 기존 세이브에서 이미 해금한 후원 수집품·기념품도 가방에 자동 반영한다(읽기 전용 계산).
export function hasUnlockedPatronageItem(state, item) {
  const stored = state?.field?.patronage;
  if (!stored || !item?.patronageKind || !item.patronagePerson) return false;
  const person = item.patronagePerson;
  if (item.patronageKind === 'project') {
    const pid = item.patronageProjectId || COMPANION_PATRONAGE_DATA[person]?.project?.id;
    return Boolean(pid && stored.projects?.includes(pid));
  }
  if (item.patronageKind === 'decor') {
    return (stored.keepsakes?.[person] || 0) >= 3;
  }
  if (item.patronageKind === 'album') {
    return Boolean((stored.albums || []).some(entry => entry.person === person));
  }
  return false;
}

export function patronageBagQuantity(state, item) {
  const owned = state?.items?.[item.id] || 0;
  if (owned > 0) return owned;
  return hasUnlockedPatronageItem(state, item) ? 1 : 0;
}

export function patronageAlbumFor(state, person) {
  return (state?.field?.patronage?.albums || []).find(entry => entry.person === person) || null;
}

// 특정 동료의 현재 후원 상태를 기준으로 사용한 동화 총액을 정확히 계산한다(중복 환불 불가).
export function patronageRefundAmount(state, person) {
  if (!isPatronageEligibleName(state, person)) return 0;
  const stored = state?.field?.patronage;
  if (!stored) return 0;
  const spec = COMPANION_PATRONAGE_DATA[person];
  let total = 0;

  const tier = stored.keepsakes?.[person] || 0;
  for (let i = 0; i < tier && i < PATRONAGE_PRICES.keepsakeTiers.length; i++) {
    total += PATRONAGE_PRICES.keepsakeTiers[i];
  }
  const stageTier = stored.projectStages?.[person] || 0;
  if (stageTier > 0) {
    for (let i = 0; i < stageTier && i < spec.project.tierCosts.length; i++) {
      total += spec.project.tierCosts[i];
    }
  } else if (stored.projects?.includes(spec.project.id)) {
    // 3단계 개편 이전 세이브에서 단일 완료한 숙원은 당시 실제 지불한 비용(legacyCost)만 환불한다.
    total += spec.project.legacyCost;
  }
  const hasEngraved = Boolean(stored.engraved?.[person]?.text);
  let engraveCount = 0;
  for (let i = (state?.log?.length || 0) - 1; i >= 0; i--) {
    const line = state.log[i];
    if (!line || line.role !== 'system') continue;
    if (line.fieldAction === 'patron-reset' && line.patronageReset?.person === person) break;
    if (line.fieldAction === 'patron-engrave' && (line.patronageAction?.person === person || line.fieldId === `engrave:${person}`)) {
      engraveCount += 1;
    }
  }
  if (hasEngraved) engraveCount = Math.max(1, engraveCount);
  total += engraveCount * PATRONAGE_PRICES.engraving;

  if ((stored.albums || []).some(entry => entry.person === person)) {
    total += PATRONAGE_PRICES.album;
  }
  return total;
}

export function patronageDeclaration(action) {
  if (!action?.person) return '';
  const {kind, person, title, detail, engravedText} = action;
  if (kind === 'keepsake') {
    return `맞춰 둔 생활 애장품 「${title}」${objectParticle(title)} 꺼내 ${person}에게 건넨다.`;
  }
  if (kind === 'project') {
    if (action.tier && action.tier < 3) {
      return `${person}의 숙원 「${title}」 ${action.tier}단계(${action.stageTitle || detail}) 후원을 마쳤다고 전하며 다음 준비를 함께 살핀다.`;
    }
    return `${person}의 숙원 「${title}」 후원을 마쳤다고 전하며 기념품 「${detail}」${objectParticle(detail)} 받아 든다.`;
  }
  if (kind === 'engrave') {
    return `“${engravedText}”라고 문구를 새긴 맞춤 증표를 꺼내 ${person}에게 건넨다.`;
  }
  if (kind === 'album') {
    return `함께 걸어온 기록을 묶은 양장 화첩 「${title}」 한 권을 꺼내 ${person}에게 건네며 페이지를 펼친다.`;
  }
  return `${person}에게 준비해 둔 후원 물건을 꺼내 보여 주며 이야기를 나눈다.`;
}

export function performPatronageActionDetail(state, {type, person, text} = {}) {
  if (!isPatronageEligibleName(state, person)) {
    throw Error('고정 인물에게만 동료 후원을 진행할 수 있어.');
  }
  const status = patronageStatus(state, person);
  const spec = status.spec;
  const day = state.clock ? adventureDay(state.clock) + 1 : 1;

  if (type === 'patron-keepsake') {
    if (status.keepsakeBlock) throw Error(status.keepsakeBlock);
    const nextTier = status.keepsakeTier + 1;
    const cost = status.nextKeepsakeCost;
    state.field.coins -= cost;
    const bucket = ensurePatronageBucket(state);
    bucket.keepsakes = {...(bucket.keepsakes || {}), [person]: nextTier};
    const itemName = spec.keepsake.tiers[nextTier - 1];
    const quote = spec.keepsake.quotes[nextTier - 1];
    if (nextTier === 3) grantPatronageItem(state, patronDecorItemId(person));
    const extra = nextTier === 3 ? ` · 수집품 「${spec.keepsake.decorName}」 가방(기념품)에 보관` : '';
    const action = {
      type,
      kind: 'keepsake',
      person,
      tier: nextTier,
      title: itemName,
      detail: `${spec.keepsake.name} ${nextTier}단계${nextTier === 3 ? ` (수집품 「${spec.keepsake.decorName}」 포함)` : ''}`,
      quote,
      prompt: spec.keepsake.prompt,
    };
    action.declaration = patronageDeclaration(action);
    return {
      text: `${person} 생활 애장품 ${nextTier}단계 「${itemName}」 완성 (${formatMoney(cost)} 사용${extra}) · ${quote}`,
      action,
    };
  }

  if (type === 'patron-project') {
    if (status.projectBlock) throw Error(status.projectBlock);
    const nextTier = status.projectTier + 1;
    const cost = status.nextProjectCost;
    state.field.coins -= cost;
    const bucket = ensurePatronageBucket(state);
    bucket.projectStages = {...(bucket.projectStages || {}), [person]: nextTier};
    const stageTitle = spec.project.tiers[nextTier - 1];
    const quote = spec.project.quotes[nextTier - 1];
    if (nextTier === 3) {
      if (!bucket.projects?.includes(spec.project.id)) {
        bucket.projects = [...(bucket.projects || []), spec.project.id];
      }
      grantPatronageItem(state, patronProjectItemId(spec.project.id));
    }
    const action = {
      type,
      kind: 'project',
      person,
      projectId: spec.project.id,
      tier: nextTier,
      stageTitle,
      title: spec.project.title,
      detail: nextTier === 3 ? spec.project.rewardName : stageTitle,
      summary: spec.project.summary,
      quote,
      prompt: nextTier === 3
        ? spec.project.prompt
        : `등반자의 후원으로 숙원 「${spec.project.title}」 ${nextTier}단계(${stageTitle})가 진척된 일을 반갑게 여긴다`,
    };
    action.declaration = patronageDeclaration(action);
    const text = nextTier === 3
      ? `${person} 숙원 후원 3단계 완공 「${spec.project.title}」 (${formatMoney(cost)} 사용 · 기념품 「${spec.project.rewardName}」 가방(기념품)에 보관) · ${quote}`
      : `${person} 숙원 후원 ${nextTier}단계 「${stageTitle}」 완료 (${formatMoney(cost)} 사용 · ${spec.project.title} ${nextTier}/3단계) · ${quote}`;
    return {text, action};
  }

  if (type === 'patron-engrave') {
    if (status.engraveBlock) throw Error(status.engraveBlock);
    const cleaned = String(text ?? '').replace(/[\u0000-\u001f\u007f]/gu, '').trim();
    if (!cleaned) throw Error('증표에 새길 짧은 문구를 입력해 줘.');
    if (cleaned.length > MAX_ENGRAVING_LENGTH) {
      throw Error(`각인 문구는 최대 ${MAX_ENGRAVING_LENGTH}자까지 새길 수 있어.`);
    }
    const cost = status.engravingCost;
    state.field.coins -= cost;
    const bucket = ensurePatronageBucket(state);
    bucket.engraved = {...(bucket.engraved || {}), [person]: {text: cleaned, day}};
    const action = {
      type,
      kind: 'engrave',
      person,
      title: '맞춤 각인 증표',
      detail: `새긴 문구: “${cleaned}”`,
      engravedText: cleaned,
      quote: '',
      prompt: `등반자가 “${cleaned}”라는 문구를 직접 새겨 준 증표를 소중히 받아 든다`,
    };
    action.declaration = patronageDeclaration(action);
    return {
      text: `${person}에게 맞춤 각인 증표를 주문해 건넸다 (${formatMoney(cost)} 사용) · 새긴 문구: “${cleaned}”`,
      action,
    };
  }

  if (type === 'patron-album') {
    if (status.albumBlock) throw Error(status.albumBlock);
    const cost = status.albumCost;
    const playerName = String(state.player?.name || '등반자').trim() || '등반자';
    const title = `${withAndParticle(playerName)} ${person}의 여정 화첩`.slice(0, 80);
    const summary = status.journey.summary.slice(0, 120);
    state.field.coins -= cost;
    const bucket = ensurePatronageBucket(state);
    bucket.albums = [...(bucket.albums || []), {person, title, day, summary}];
    grantPatronageItem(state, patronAlbumItemId(person));
    const action = {
      type,
      kind: 'album',
      person,
      title,
      detail: summary,
      albumSummary: summary,
      quote: '',
      prompt: `함께 오른 탑과 들른 도시의 기록(${summary})을 양장 화첩으로 엮어 서로 한 권씩 간직한다`,
    };
    action.declaration = patronageDeclaration(action);
    return {
      text: `양장본 「${title}」 제본 완료 (${formatMoney(cost)} 사용 · ${summary}) · 한 권을 ${person}에게 건네고 한 권을 가방(기념품)에 보관했다.`,
      action,
    };
  }

  if (type === 'patron-reset') {
    const refund = patronageRefundAmount(state, person);
    const stored = state.field?.patronage;
    const hasAny = Boolean(
      stored && (
        (stored.keepsakes?.[person] || 0) > 0 ||
        (stored.projectStages?.[person] || 0) > 0 ||
        stored.projects?.includes(spec.project.id) ||
        stored.engraved?.[person] ||
        (stored.albums || []).some(entry => entry.person === person)
      )
    );
    if (!hasAny) throw Error('초기화할 동료 후원 기록이 없어.');
    if (!Number.isSafeInteger(state.field.coins + refund)) {
      throw Error('보유금이 저장 한도에 도달해 환불할 수 없어.');
    }
    state.field.coins += refund;
    if (stored.keepsakes && Object.hasOwn(stored.keepsakes, person)) {
      const nextKeepsakes = {...stored.keepsakes};
      delete nextKeepsakes[person];
      if (Object.keys(nextKeepsakes).length) stored.keepsakes = nextKeepsakes;
      else delete stored.keepsakes;
    }
    if (stored.projectStages && Object.hasOwn(stored.projectStages, person)) {
      const nextStages = {...stored.projectStages};
      delete nextStages[person];
      if (Object.keys(nextStages).length) stored.projectStages = nextStages;
      else delete stored.projectStages;
    }
    if (Array.isArray(stored.projects)) {
      const nextProjects = stored.projects.filter(id => id !== spec.project.id);
      if (nextProjects.length) stored.projects = nextProjects;
      else delete stored.projects;
    }
    if (stored.engraved && Object.hasOwn(stored.engraved, person)) {
      const nextEngraved = {...stored.engraved};
      delete nextEngraved[person];
      if (Object.keys(nextEngraved).length) stored.engraved = nextEngraved;
      else delete stored.engraved;
    }
    if (Array.isArray(stored.albums)) {
      const nextAlbums = stored.albums.filter(entry => entry.person !== person);
      if (nextAlbums.length) stored.albums = nextAlbums;
      else delete stored.albums;
    }
    if (!Object.keys(stored).length) delete state.field.patronage;
    if (state.items) {
      delete state.items[patronDecorItemId(person)];
      delete state.items[patronProjectItemId(spec.project.id)];
      delete state.items[patronAlbumItemId(person)];
    }
    return {
      text: `${person} 동료 후원 기록 초기화 완료 · 사용한 ${formatMoney(refund)} 전액 환불 (관련 후원 기념품 회수). 1단계부터 다시 진행할 수 있어.`,
      reset: {person, refund},
    };
  }

  throw Error('알 수 없는 동료 후원 명령이야.');
}

export function performPatronageAction(state, args = {}) {
  return performPatronageActionDetail(state, args).text;
}

// 이미 해금한 동료 후원 항목을 현재 장면에서 바로 꺼내 AI 반응 장면을 이어간다(재화 소모 없음).
export function startPatronageScene(state, person, requestedKind = null) {
  if (!isPatronageEligibleName(state, person)) {
    throw Error('고정 인물과의 후원 이야기만 장면으로 이어갈 수 있어.');
  }
  if (combatEngaged(state)) {
    throw Error('전투를 마친 뒤에 여유롭게 꺼낼 수 있어.');
  }
  const present = partyRoster(state).present;
  if (!present.includes(person)) {
    throw Error(`${withAndParticle(person)} 지금 같은 자리에 있을 때 장면에서 꺼낼 수 있어.`);
  }
  const status = patronageStatus(state, person);
  const spec = status.spec;
  const available = [];
  if (status.keepsakeTier > 0) {
    const tier = status.keepsakeTier;
    const itemName = spec.keepsake.tiers[tier - 1];
    available.push({
      type: 'patron-keepsake',
      kind: 'keepsake',
      person,
      tier,
      title: itemName,
      detail: `${spec.keepsake.name} ${tier}단계${tier === 3 ? ` (수집품 「${spec.keepsake.decorName}」 포함)` : ''}`,
      quote: spec.keepsake.quotes[tier - 1],
      prompt: spec.keepsake.prompt,
    });
  }
  if (status.projectTier > 0) {
    const pTier = status.projectTier;
    const stageTitle = spec.project.tiers[pTier - 1];
    const quote = spec.project.quotes[pTier - 1];
    available.push({
      type: 'patron-project',
      kind: 'project',
      person,
      projectId: spec.project.id,
      tier: pTier,
      stageTitle,
      title: spec.project.title,
      detail: pTier === 3 ? spec.project.rewardName : stageTitle,
      summary: spec.project.summary,
      quote,
      prompt: pTier === 3
        ? spec.project.prompt
        : `등반자의 후원으로 숙원 「${spec.project.title}」 ${pTier}단계(${stageTitle})가 진척된 일을 반갑게 여긴다`,
    });
  }
  if (status.engraved?.text) {
    available.push({
      type: 'patron-engrave',
      kind: 'engrave',
      person,
      title: '맞춤 각인 증표',
      detail: `새긴 문구: “${status.engraved.text}”`,
      engravedText: status.engraved.text,
      quote: '',
      prompt: `등반자가 “${status.engraved.text}”라는 문구를 새겨 준 증표를 소중히 간직하고 있다`,
    });
  }
  if (status.album) {
    available.push({
      type: 'patron-album',
      kind: 'album',
      person,
      title: status.album.title,
      detail: status.album.summary || status.journey.summary,
      albumSummary: status.album.summary || status.journey.summary,
      quote: '',
      prompt: `함께 걸어온 기록(${status.album.summary || status.journey.summary})을 묶은 양장 화첩을 함께 펼쳐 본다`,
    });
  }
  if (!available.length) {
    throw Error('아직 이 동료에게 진행한 후원 기록이 없어.');
  }

  let picked = requestedKind ? available.find(row => row.kind === requestedKind) : null;
  if (!picked) {
    // 가장 최근에 진행한 후원 항목 우선
    for (let i = (state.log?.length || 0) - 1; i >= 0; i--) {
      const prev = state.log[i]?.patronageAction;
      if (prev?.person === person) {
        picked = available.find(row => row.kind === prev.kind) || null;
        if (picked) break;
      }
    }
  }
  picked ??= available[0];
  const action = {...picked, replay: true, declaration: patronageDeclaration(picked)};
  if (Array.isArray(state.log)) {
    state.log.push({
      id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `patron-scene-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      role: 'system',
      place: state.place,
      turn: state.turn ?? 0,
      text: `동료 후원 장면 · ${person}에게 「${action.title}」 이야기를 꺼냈다.`,
      patronageAction: action,
    });
  }
  return {ok: true, person, declaration: action.declaration, action};
}

// narration.js용 방금 전한 동료 후원 문맥: 직전 플레이어 턴 이후~현재 턴 사이에 발생한 patronageAction만 1회 전달.
export function recentPatronageContext(state, presentNames = [], beforeIndex = null) {
  const log = state?.log;
  if (!Array.isArray(log) || !log.length || !Array.isArray(presentNames) || !presentNames.length) return null;
  const start = Number.isInteger(beforeIndex) ? Math.min(beforeIndex - 1, log.length - 1) : log.length - 1;
  const resetPeople = new Set();
  for (let i = start; i >= 0; i--) {
    const line = log[i];
    if (!line) continue;
    if (line.role === 'player') break;
    if (line.role === 'system' && line.patronageReset?.person) {
      resetPeople.add(line.patronageReset.person);
      continue;
    }
    if (line.role === 'system' && line.patronageAction?.person && !resetPeople.has(line.patronageAction.person) && presentNames.includes(line.patronageAction.person)) {
      const a = line.patronageAction;
      return {
        person: a.person,
        kind: a.kind,
        ...(a.tier ? {tier: a.tier} : {}),
        ...(a.stageTitle ? {stageTitle: a.stageTitle} : {}),
        title: a.title,
        detail: a.detail,
        ...(a.summary ? {summary: a.summary} : {}),
        ...(a.quote ? {quote: a.quote} : {}),
        ...(a.prompt ? {prompt: a.prompt} : {}),
        ...(a.engravedText ? {engravedText: a.engravedText} : {}),
        ...(a.albumSummary ? {albumSummary: a.albumSummary} : {}),
      };
    }
  }
  return null;
}
