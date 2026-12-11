import {
  ALBUM_MIN_SCORE,
  COMPANION_PATRONAGE_DATA,
  KEEPSAKE_MIN_SCORES,
  KEEPSAKE_STAGE_LABELS,
  MAX_ENGRAVING_LENGTH,
  PATRONAGE_PRICES,
  PROJECT_MIN_SCORE,
} from './companion-patronage-data.js';
import {characterAffinities} from './affinity.js';
import {perkSpecForRecord} from './affinity-perks.js';
import {formatMoney} from './currency.js';
import {placeById} from './data.js';
import {travellingParty} from './party.js';
import {adventureDay} from './world-clock.js';

export const PATRONAGE_ACTIONS = Object.freeze([
  'patron-keepsake',
  'patron-project',
  'patron-engrave',
  'patron-album',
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

  const projectDone = Boolean(stored.projects?.includes(spec.project.id));
  const projectUnlocked = !rel.isNegative && (rel.isRomantic || rel.score >= PROJECT_MIN_SCORE);
  let projectBlock = '';
  if (projectDone) projectBlock = '이미 후원을 마친 숙원이야.';
  else if (rel.isNegative) projectBlock = `${person}과는 현재 관계가 서먹해 후원하기 어려워.`;
  else if (!projectUnlocked) {
    projectBlock = `숙원 프로젝트 후원은 동료(${rel.scoreLabel} ${PROJECT_MIN_SCORE}+) 이상부터 열려 (현재 ${rel.score}).`;
  } else if (coins < spec.project.cost) {
    projectBlock = `${formatMoney(spec.project.cost)}이 필요해.`;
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
    projectDone ? '숙원 ✓' : (projectUnlocked ? '숙원 가능' : '숙원 30+'),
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
    projectDone,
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
    if (stored.projects?.includes(spec.project.id)) {
      parts.push(`숙원 후원 완료(${spec.project.title}) — ${spec.project.prompt}`);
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

function withAndParticle(word) {
  const s = String(word || '').trim();
  if (!s) return '등반자와';
  const code = s.charCodeAt(s.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return s + ((code - 0xac00) % 28 === 0 ? '와' : '과');
  return s + '과(와)';
}

function ensurePatronageBucket(state) {
  state.field.patronage ??= {};
  return state.field.patronage;
}

export function performPatronageAction(state, {type, person, text} = {}) {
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
    const extra = nextTier === 3 ? ` · 수집품 「${spec.keepsake.decorName}」 획득` : '';
    return `${person} 생활 애장품 ${nextTier}단계 「${itemName}」 완성 (${formatMoney(cost)} 사용${extra}) · ${quote}`;
  }

  if (type === 'patron-project') {
    if (status.projectBlock) throw Error(status.projectBlock);
    const cost = spec.project.cost;
    state.field.coins -= cost;
    const bucket = ensurePatronageBucket(state);
    bucket.projects = [...(bucket.projects || []), spec.project.id];
    return `${person} 숙원 후원 「${spec.project.title}」 완료 (${formatMoney(cost)} 사용 · 기념품 「${spec.project.rewardName}」 획득) · ${spec.project.quote}`;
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
    return `${person}에게 맞춤 각인 증표를 주문해 건넸다 (${formatMoney(cost)} 사용) · 새긴 문구: “${cleaned}”`;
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
    return `양장본 「${title}」 제본 완료 (${formatMoney(cost)} 사용 · ${summary}) · 한 권을 ${person}에게 건네고 한 권을 간직했다.`;
  }

  throw Error('알 수 없는 동료 후원 명령이야.');
}
