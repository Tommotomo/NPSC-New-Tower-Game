// 한 계정(또는 한 기기 보관소) 안의 여러 등반자 캐릭터가 하나의 세계관과 시간선을 공유하는 발자취 엔진.
// - 각 캐릭터는 초경량 구조화 패킷(state.field.worldFootprint)만 남기며 추가 AI 호출이나 DB 마이그레이션이 필요 없다.
// - 모든 행적·혼인·숙원 후원·회보 기고·층 돌파에는 절대 세계 달력 시각(worldAt, 분 단위 epoch)을 기록해
//   현재 플레이 중인 캐릭터의 시각(nowEpoch)보다 미래의 일은 소문·회보·대화로 역류하지 않는다.
// - 단, 세계선 어딘가에서 이미 다른 내 캐릭터와 약혼·결혼한 NPC는 타임라인 분기(중복 연애·중복 결혼) 방지를 위해
//   중복 고백·약혼·결혼·기념일 선물을 받지 않으며, 숙원 프로젝트 완수도 세계관 유일 사실로 정착한다.
import {characterAffinities} from './affinity.js';
import {COMPANION_PATRONAGE_DATA} from './companion-patronage-data.js';
import {catById,recordBaseName} from './cat-data.js';
import {isFixedNpcRecipient} from './cats.js';
import {getCharacterLevel} from './character-progression.js';
import {JOB_CATALOG} from './job-catalog.js';
import {placeById} from './data.js';
import {GAZETTE_DAYS, angleById, gazetteTopicById} from './guild-gazette-data.js';
import {HOME_CITIES} from './home-city-data.js';
import {
  adventureDay,
  backyardMinutes,
  isValidIsoDate,
  nextMorningStartDateFromEpoch,
  recordedTurnMinutes,
  worldDateFromEpoch,
  worldEpochForAdventureDay,
  worldEpochMinutes,
} from './world-clock.js';

const FOOTPRINT_VERSION = 1;
const DAY_MINUTES = 24 * 60;
const MAX_BONDS = 32;
const MAX_ACQUAINTANCES = 28;
const MAX_PROJECTS = 28;
const MAX_PETS = 16;
const MAX_ARTICLES = 16;
const MAX_WORLD_EVENTS = 16;
const MAX_FLOOR_RECORDS = 200;
const MAX_ROUTES = 64;

const jobsById = new Map(JOB_CATALOG.map(job => [job.id, job]));
const projectById = new Map(
  Object.entries(COMPANION_PATRONAGE_DATA).map(([person, spec]) => [spec.project.id, {person, ...spec.project}])
);

const plain = v => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const int = v => Number.isSafeInteger(v);
const str = (v, max = 200) => typeof v === 'string' && v.length <= max;
const clip = (text, max) => {
  const cleaned = String(text ?? '').replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return cleaned.length <= max ? cleaned : cleaned.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
};

// ------------------------------------------------------------------ 스코프 레지스트리 (테스트 격리 + 클라우드/로컬 자동 연동)

const stateToScope = new WeakMap();
const idToScope = new Map();
const objectScopes = new WeakMap();
let activeUiScope = null;

export function createWorldScope(persistStorage = null, storageKey = 'npsc:world-footprints:v1') {
  const footprints = new Map();
  if (persistStorage) {
    try {
      const raw = persistStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (typeof item?.id === 'string' && item.id && validWorldFootprint(item)) {
              footprints.set(item.id, item);
            }
          }
        }
      }
    } catch { /* Ignore corrupted cache mirror. */ }
  }
  const persist = () => {
    if (!persistStorage) return;
    try {
      persistStorage.setItem(storageKey, JSON.stringify([...footprints.values()]));
    } catch { /* Storage quota or private browsing must never interrupt saves. */ }
  };
  const api = {
    footprints,
    set(idOrFp, maybeFp, updatedAt) {
      const id = typeof idOrFp === 'string' ? idOrFp : idOrFp?.id;
      const fp = typeof idOrFp === 'string' ? maybeFp : idOrFp;
      if (typeof id !== 'string' || !id || !validWorldFootprint(fp)) return;
      const clean = {...fp};
      delete clean.id;
      delete clean.updatedAt;
      const effectiveUpdatedAt = updatedAt ?? fp.updatedAt;
      footprints.set(id, {
        ...clean,
        id,
        ...(typeof effectiveUpdatedAt === 'string' ? {updatedAt: effectiveUpdatedAt} : {}),
      });
      idToScope.set(id, api);
      persist();
    },
    delete(id) {
      if (idToScope.get(id) === api) idToScope.delete(id);
      if (footprints.delete(id)) persist();
    },
    retainOnly(validIds) {
      const keep = new Set(validIds);
      let changed = false;
      for (const id of [...footprints.keys()]) {
        if (!keep.has(id)) {
          if (idToScope.get(id) === api) idToScope.delete(id);
          footprints.delete(id);
          changed = true;
        }
      }
      if (changed) persist();
    },
    clear() {
      for (const id of footprints.keys()) {
        if (idToScope.get(id) === api) idToScope.delete(id);
      }
      footprints.clear();
      persist();
    },
  };
  for (const id of footprints.keys()) idToScope.set(id, api);
  return api;
}

export function scopeForObject(host, persistStorage = null, storageKey = 'npsc:world-footprints:v1') {
  if (!host || (typeof host !== 'object' && typeof host !== 'function')) return createWorldScope();
  let scope = objectScopes.get(host);
  if (!scope) {
    scope = createWorldScope(persistStorage, storageKey);
    objectScopes.set(host, scope);
  }
  return scope;
}

export function bindWorldScope(state, scope) {
  if (state && typeof state === 'object' && scope) {
    stateToScope.set(state, scope);
    if (typeof state.id === 'string' && state.id) idToScope.set(state.id, scope);
  }
  return state;
}

export function setActiveWorldScope(scope) {
  activeUiScope = scope || null;
  return activeUiScope;
}

export function getActiveWorldScope() {
  return activeUiScope;
}

export function worldScopeOf(state) {
  if (!state || typeof state !== 'object') return null;
  return stateToScope.get(state) || (typeof state.id === 'string' && idToScope.get(state.id)) || null;
}

// 테스트나 인메모리 시나리오에서 여러 캐릭터 슬롯을 하나의 공유 세계선으로 묶고 동기화한다.
export function linkWorldStates(states = [], existingScope = null) {
  const scope = existingScope || createWorldScope();
  for (const s of states) {
    if (!s || typeof s !== 'object') continue;
    bindWorldScope(s, scope);
    syncWorldFootprint(s, {scope, register: true});
  }
  return scope;
}

// ------------------------------------------------------------------ 검증 (validField 호환)

export function validWorldFootprint(fp) {
  if (!plain(fp) || fp.version !== FOOTPRINT_VERSION) return false;
  if (fp.id !== undefined && (!str(fp.id, 160) || !fp.id)) return false;
  if (!str(fp.name, 200) || !fp.name) return false;
  if (typeof fp.isolated !== 'boolean') return false;
  if (!isValidIsoDate(fp.startDate) || !int(fp.startEpoch) || !int(fp.nowEpoch)) return false;
  if (!str(fp.title, 120) || !int(fp.level) || fp.level < 1 || fp.level > 300) return false;
  if (!str(fp.origin, 160) || !str(fp.homeLabel, 140)) return false;
  if (!int(fp.highestFloor) || fp.highestFloor < 0 || fp.highestFloor > 500) return false;
  if (!int(fp.turn) || fp.turn < 0) return false;
  if (fp.updatedAt !== undefined && !str(fp.updatedAt, 64)) return false;

  if (!Array.isArray(fp.bonds) || fp.bonds.length > MAX_BONDS) return false;
  for (const b of fp.bonds) {
    if (!plain(b) || !str(b.person, 60) || !['약혼자', '부부'].includes(b.stage) || !int(b.worldAt)) return false;
    if (b.tokenName !== undefined && !str(b.tokenName, 100)) return false;
    if (b.place !== undefined && !str(b.place, 80)) return false;
  }

  if (!Array.isArray(fp.acquaintances) || fp.acquaintances.length > MAX_ACQUAINTANCES) return false;
  for (const a of fp.acquaintances) {
    if (!plain(a) || !str(a.person, 60) || !str(a.relation, 40) || !int(a.worldAt)) return false;
  }

  if (!Array.isArray(fp.projects) || fp.projects.length > MAX_PROJECTS) return false;
  for (const p of fp.projects) {
    if (!plain(p) || !str(p.projectId, 80) || !str(p.person, 60) || !str(p.title, 120) || !int(p.worldAt)) return false;
    if (p.stage !== undefined && (!int(p.stage) || p.stage < 1 || p.stage > 3)) return false;
  }

  if (!Array.isArray(fp.rehomedPets) || fp.rehomedPets.length > MAX_PETS) return false;
  for (const pet of fp.rehomedPets) {
    if (!plain(pet) || !str(pet.person, 60) || !str(pet.petName, 60) || !str(pet.species, 20) || !int(pet.worldAt)) return false;
  }

  if (!Array.isArray(fp.gazetteArticles) || fp.gazetteArticles.length > MAX_ARTICLES) return false;
  for (const art of fp.gazetteArticles) {
    if (!plain(art) || !int(art.issue) || !str(art.title, 120) || !str(art.topic, 60) || !str(art.angle, 40) || !int(art.worldAt)) return false;
    if (art.person !== undefined && !str(art.person, 60)) return false;
    if (art.say !== undefined && !str(art.say, 220)) return false;
  }

  if (!Array.isArray(fp.worldEvents) || fp.worldEvents.length > MAX_WORLD_EVENTS) return false;
  for (const ev of fp.worldEvents) {
    if (!plain(ev) || !str(ev.id, 80) || !str(ev.place, 60) || !str(ev.placeName, 80) || !str(ev.line, 180) || !int(ev.worldAt)) return false;
  }

  if (!Array.isArray(fp.clearedFloors) || fp.clearedFloors.length > MAX_FLOOR_RECORDS) return false;
  for (const pair of fp.clearedFloors) {
    if (!Array.isArray(pair) || pair.length !== 2 || !int(pair[0]) || pair[0] < 1 || pair[0] > 500 || !int(pair[1])) return false;
  }

  if (!Array.isArray(fp.floorRoutes) || fp.floorRoutes.length > MAX_ROUTES) return false;
  for (const r of fp.floorRoutes) {
    if (!plain(r) || !int(r.floor) || !str(r.routeId, 32) || !int(r.worldAt)) return false;
  }

  return true;
}

// ------------------------------------------------------------------ 발자취 추출 (상태 → 초경량 타임스탬프 패킷)

function climberJobLabel(state) {
  const career = state?.career;
  if (career?.jobId) {
    const job = jobsById.get(career.jobId);
    if (job) {
      const branch = career.branchId && job.branches?.find(b => b.id === career.branchId);
      const stageIdx = Math.max(0, Math.min((job.stages?.length || 1) - 1, (career.stage || 1) - 1));
      return clip(branch?.stages?.[Math.max(0, (career.stage || 3) - 3)] || branch?.name || job.stages?.[stageIdx] || job.name, 60);
    }
  }
  const sheetTitle = state?.player?.sheet?.title || state?.player?.sheet?.job || '';
  return clip(sheetTitle || '등반자', 60);
}

function climberHomeLabel(state) {
  const cityId = state?.home?.city ?? state?.player?.homeCity ?? null;
  const customDwelling = clip(state?.player?.homeDwelling || '', 48);
  if (cityId && HOME_CITIES[cityId]) {
    const spec = HOME_CITIES[cityId];
    return clip(`${spec.cityName}(${customDwelling || spec.dwelling})`, 100);
  }
  return customDwelling ? clip(customDwelling, 100) : '';
}

function computeTurnEpochs(state, nowEpoch) {
  const log = state?.log;
  const map = new Map();
  if (!Array.isArray(log) || !log.length || !state?.clock) return map;
  let elapsed = 0;
  let prevPlace = log[0]?.place || state.place;
  let start = 0;
  while (start < log.length) {
    const turn = log[start].turn;
    let end = start + 1;
    while (end < log.length && log[end].turn === turn) end++;
    const lines = log.slice(start, end);
    if (turn > 0) {
      elapsed += recordedTurnMinutes(prevPlace, lines);
    }
    prevPlace = lines.find(l => l.role === 'player')?.place ?? lines[0]?.place ?? prevPlace;
    map.set(turn, Math.min(nowEpoch, worldEpochMinutes(state.clock, elapsed)));
    start = end;
  }
  return map;
}

export function extractWorldFootprint(state, {isolated} = {}) {
  if (!state?.id || !state?.player?.name || !state?.clock || !isValidIsoDate(state.clock.startDate)) return null;
  const prevIsolated = state.field?.worldFootprint?.isolated === true;
  const isIsolated = typeof isolated === 'boolean' ? isolated : prevIsolated;
  const startEpoch = worldEpochMinutes(state.clock, 0);
  const nowEpoch = worldEpochMinutes(state.clock, state.clock.elapsedMinutes);
  const log = Array.isArray(state.log) ? state.log : [];
  const turnEpochs = computeTurnEpochs(state, nowEpoch);
  const epochAtTurn = turn => turnEpochs.get(turn) ?? nowEpoch;

  // 1) 관계 (약혼·부부 정착 + 깊은 지인)
  const bonds = [];
  const acquaintances = [];
  if (log.length) {
    const affinities = characterAffinities(state);
    for (const [person, rec] of affinities.entries()) {
      if (!person || person === state.player.name) continue;
      if (rec.stage === '부부' || rec.stage === '약혼자') {
        const targetStage = rec.stage;
        const receipt = log.findLast(line =>
          line?.role === 'system' && (
            (line.giftAction?.person === person && (line.giftAction.relationSet === targetStage || (targetStage === '부부' && line.giftAction.kind === 'marry') || (targetStage === '약혼자' && line.giftAction.kind === 'engage')))
            || (line.rpChange?.field === 'relationship' && line.rpChange.person === person && line.rpChange.value === targetStage)
          )
        );
        const worldAt = receipt ? epochAtTurn(receipt.turn) : nowEpoch;
        const tokenName = receipt?.giftAction?.itemName ? clip(receipt.giftAction.itemName, 80) : undefined;
        const placeName = receipt?.place ? (placeById[receipt.place]?.name || undefined) : undefined;
        bonds.push({
          person: clip(person, 60),
          stage: targetStage,
          worldAt,
          ...(tokenName ? {tokenName} : {}),
          ...(placeName ? {place: clip(placeName, 60)} : {}),
        });
      } else if (['연인', '절친', '친구'].includes(rec.stage) && (rec.score ?? 0) >= 60) {
        const lastMet = log.findLast(line =>
          (line.role === 'companion' && line.speaker === person)
          || (line.partyAction && line.person === person)
          || (line.giftAction?.person === person)
        );
        acquaintances.push({
          person: clip(person, 60),
          relation: rec.stage === '연인' ? '깊은 인연' : rec.stage,
          worldAt: lastMet ? epochAtTurn(lastMet.turn) : startEpoch,
        });
      }
    }
  }

  // 2) NPC 숙원 후원 (세계관 유일 사실 · 1~3단계 진행 중 포함 중복 착공 방지)
  const projects = [];
  const projectStageById = new Map();
  for (const pid of (Array.isArray(state.field?.patronage?.projects) ? state.field.patronage.projects : [])) {
    projectStageById.set(pid, 3);
  }
  const projectStages = plain(state.field?.patronage?.projectStages) ? state.field.patronage.projectStages : {};
  for (const [person, stageVal] of Object.entries(projectStages)) {
    const pid = COMPANION_PATRONAGE_DATA[person]?.project?.id;
    if (pid && int(stageVal) && stageVal >= 1) {
      projectStageById.set(pid, Math.max(projectStageById.get(pid) || 0, Math.min(3, stageVal)));
    }
  }
  for (const [pid, stage] of projectStageById.entries()) {
    const info = projectById.get(pid);
    if (!info) continue;
    const receipt = log.findLast(line =>
      line?.role === 'system' && line.fieldAction === 'patron-project'
      && (line.patronageAction?.projectId === pid || line.patronageAction?.person === info.person || line.fieldId === `project:${info.person}`)
    );
    projects.push({
      projectId: clip(pid, 80),
      person: clip(info.person, 60),
      title: clip(info.title, 100),
      ...(stage < 3 ? {stage} : {}),
      worldAt: receipt ? epochAtTurn(receipt.turn) : nowEpoch,
    });
  }

  // 3) 고정 NPC에게 분양한 반려동물
  const rehomedPets = [];
  const homes = Array.isArray(state.tower?.cats?.homes) ? state.tower.cats.homes : [];
  const nowBm = backyardMinutes(state.clock);
  for (const rec of homes) {
    if (!rec?.recipient?.name || !isFixedNpcRecipient(rec.recipient)) continue;
    const animal = rec.stray || catById.get(rec.id);
    const petName = clip(rec.nickname || recordBaseName(rec) || '반려동물', 50);
    const species = animal?.species === 'dog' ? '강아지' : '고양이';
    const deltaMinutes = Number.isSafeInteger(rec.adoptedAt) ? Math.max(0, nowBm - rec.adoptedAt) : 0;
    const worldAt = Math.max(startEpoch, nowEpoch - deltaMinutes);
    rehomedPets.push({
      person: clip(rec.recipient.name, 60),
      petName,
      species,
      worldAt,
    });
    if (rehomedPets.length >= MAX_PETS) break;
  }

  // 4) 길드 회보 「돌아온 이름」 제출 기사 (실제 발행일 아침 기준 타임스탬프!)
  const gazetteArticles = [];
  const rawArticles = Array.isArray(state.field?.guild?.gazette?.articles) ? state.field.guild.gazette.articles : [];
  for (const art of rawArticles) {
    if (!art || art.status !== 'submitted' || !Number.isSafeInteger(art.issue)) continue;
    const topicName = gazetteTopicById.get(art.topic)?.name || '길드 소식';
    const angleLabel = angleById.get(art.angle)?.label || '사실 기록';
    const pubAdvDay0 = art.issue * GAZETTE_DAYS; // issue 1 publishes on day 11 (0-indexed day 10)
    const pubEpoch = worldEpochForAdventureDay(state.clock, pubAdvDay0, 8 * 60);
    const named = art.tier !== 'anon' && !art.anon;
    gazetteArticles.push({
      issue: art.issue,
      title: clip(art.title || `${topicName} 기록`, 100),
      topic: clip(topicName, 50),
      angle: clip(angleLabel, 32),
      ...(named && art.person ? {person: clip(art.person, 50)} : {}),
      ...(art.say ? {say: clip(art.say, 180)} : {}),
      worldAt: pubEpoch,
    });
    if (gazetteArticles.length >= MAX_ARTICLES) break;
  }

  // 5) 해결한 종루 사건
  const worldEvents = [];
  const seenWe = new Set();
  for (let i = log.length - 1; i >= 0 && worldEvents.length < MAX_WORLD_EVENTS; i--) {
    const line = log[i];
    if (line?.role !== 'system' || !line.worldEvent?.resolved || !line.worldEvent.id) continue;
    if (seenWe.has(line.worldEvent.id)) continue;
    seenWe.add(line.worldEvent.id);
    const placeId = line.place || 'bellgate';
    worldEvents.unshift({
      id: clip(line.worldEvent.id, 80),
      place: clip(placeId, 60),
      placeName: clip(placeById[placeId]?.name || placeId, 60),
      line: clip(line.text, 160),
      worldAt: epochAtTurn(line.turn),
    });
  }

  // 6) 층 돌파 시점 ([floor, worldAt]) 및 대체 공략(우회/보존)
  const clearedSet = new Set(Array.isArray(state.tower?.clearedFloors) ? state.tower.clearedFloors : []);
  const firstFloorTurn = new Map();
  for (const line of log) {
    const fl = placeById[line?.place]?.towerFloor;
    if (Number.isSafeInteger(fl) && fl >= 1 && clearedSet.has(fl)) {
      firstFloorTurn.set(fl, line.turn);
    }
  }
  const clearedFloors = [...clearedSet]
    .filter(fl => Number.isSafeInteger(fl) && fl >= 1 && fl <= 500)
    .sort((a, b) => a - b)
    .slice(0, MAX_FLOOR_RECORDS)
    .map(fl => [fl, firstFloorTurn.has(fl) ? epochAtTurn(firstFloorTurn.get(fl)) : nowEpoch]);

  const highestFloor = clearedFloors.length
    ? clearedFloors[clearedFloors.length - 1][0]
    : Math.max(0, ...(state.tower?.exploredFloors || [0]).filter(n => Number.isSafeInteger(n)));

  const floorRoutes = [];
  const outcomes = state.tower?.routeBook?.outcomes;
  if (plain(outcomes)) {
    for (const [flKey, out] of Object.entries(outcomes)) {
      const fl = Number(flKey);
      if (!Number.isSafeInteger(fl) || fl < 1 || !['bypass', 'preserve'].includes(out?.routeId)) continue;
      const flAt = firstFloorTurn.has(fl) ? epochAtTurn(firstFloorTurn.get(fl)) : nowEpoch;
      floorRoutes.push({floor: fl, routeId: out.routeId, worldAt: flAt});
      if (floorRoutes.length >= MAX_ROUTES) break;
    }
  }

  let level = 1;
  try { level = Math.max(1, Math.min(300, getCharacterLevel(state) || 1)); } catch { level = 1; }

  const footprint = {
    version: FOOTPRINT_VERSION,
    name: clip(state.player.name, 80),
    isolated: isIsolated,
    startDate: state.clock.startDate,
    startEpoch,
    nowEpoch,
    title: climberJobLabel(state),
    level,
    origin: clip(state.player.origin || '', 120),
    homeLabel: climberHomeLabel(state),
    highestFloor,
    turn: Number.isSafeInteger(state.turn) ? state.turn : 0,
    bonds: bonds.slice(0, MAX_BONDS),
    acquaintances: acquaintances.slice(0, MAX_ACQUAINTANCES),
    projects: projects.slice(0, MAX_PROJECTS),
    rehomedPets,
    gazetteArticles,
    worldEvents,
    clearedFloors,
    floorRoutes,
  };
  return validWorldFootprint(footprint) ? footprint : null;
}

// 아직 한 번도 새로 열어 저장하지 않은 구버전 세이브의 head(일지 제외)에서도 기본 발자취를 복원한다.
export function extractWorldFootprintFromHead(head, fallbackId = '') {
  if (!plain(head)) return null;
  const saved = head.field?.worldFootprint;
  if (validWorldFootprint(saved)) {
    const clean = {...saved};
    delete clean.id;
    delete clean.updatedAt;
    return clean;
  }
  return extractWorldFootprint({...head, id: head.id || fallbackId, log: []});
}

export function syncWorldFootprint(state, {isolated, scope, register = true} = {}) {
  if (!state?.field || typeof state.field !== 'object') return null;
  const fp = extractWorldFootprint(state, {isolated});
  if (!fp) return null;
  state.field.worldFootprint = fp;
  const targetScope = scope || worldScopeOf(state);
  if (register && targetScope && state.id) targetScope.set(state.id, fp, state.updatedAt);
  return fp;
}

// ------------------------------------------------------------------ 세계선 조회 · 타임라인 필터링 (A1 · A2 · A3)

// 현재 캐릭터와 연동되는 형제 등반자 발자취 목록 (본인 제외, 동명 분기/백업 슬롯 제외, 독립 세계선 제외)
export function linkedSiblingFootprints(state, {scope: explicitScope} = {}) {
  if (!state || state.field?.worldFootprint?.isolated === true) return [];
  const scope = explicitScope || worldScopeOf(state);
  if (!scope) return [];
  const selfId = state.id;
  const selfName = (state.player?.name || '').trim();
  const out = [];
  for (const fp of scope.footprints.values()) {
    if (!fp || fp.isolated) continue;
    if (fp.id === selfId) continue;
    if (selfName && fp.name.trim() === selfName) continue;
    out.push(fp);
  }
  return out.sort((a, b) => a.startEpoch - b.startEpoch || a.id.localeCompare(b.id));
}

// A1: 새 캐릭터 생성 시 기존 세계선의 가장 앞선 날짜 다음 날 아침(08:00) 시작일 및 요약 미리보기
export function accountWorldTimelinePreview({scope = activeUiScope, excludeName = ''} = {}) {
  if (!scope) return {hasSiblings: false, recommendedStartDate: null, latestDateLabel: '', climbers: []};
  const cleanExclude = String(excludeName || '').trim();
  const active = [...scope.footprints.values()]
    .filter(fp => fp && !fp.isolated && (!cleanExclude || fp.name.trim() !== cleanExclude))
    .sort((a, b) => b.nowEpoch - a.nowEpoch);
  if (!active.length) {
    return {hasSiblings: false, recommendedStartDate: null, latestDateLabel: '', climbers: []};
  }
  const maxEpoch = active[0].nowEpoch;
  const latestDate = worldDateFromEpoch(maxEpoch);
  const recommendedStartDate = nextMorningStartDateFromEpoch(maxEpoch);
  const climbers = active.slice(0, 6).map(fp => ({
    id: fp.id,
    name: fp.name,
    title: fp.title,
    level: fp.level,
    highestFloor: fp.highestFloor,
    dateLabel: worldDateFromEpoch(fp.nowEpoch).label,
    bonds: fp.bonds.map(b => `${b.person}(${b.stage})`),
  }));
  return {
    hasSiblings: true,
    maxEpoch,
    latestDateLabel: latestDate.label,
    recommendedStartDate,
    climbers,
  };
}

export function resolveNewCharacterStartDate({worldStartMode, worldStartDate, excludeName = '', scope = activeUiScope} = {}) {
  if (worldStartMode === 'custom') {
    if (!isValidIsoDate(worldStartDate)) throw Error('직접 지정할 시작 날짜(YYYY-MM-DD)를 확인해 줘.');
    return {startDate: worldStartDate, isolated: false};
  }
  if (worldStartMode === 'isolated') {
    return {startDate: null, isolated: true};
  }
  if (worldStartMode === 'today') {
    return {startDate: null, isolated: false};
  }
  if (worldStartMode === 'continue') {
    const preview = accountWorldTimelinePreview({scope, excludeName});
    return {startDate: preview.recommendedStartDate || null, isolated: false};
  }
  return {startDate: null, isolated: false};
}

// A2 & A3: 특정 NPC의 약혼·결혼 독점 정착 조회.
// (부부 > 약혼자 > 시간순 우선. 미래 시점 혼인이라도 중복 연애/혼인은 막되, knownNow:false로 미래 스포를 막는다.)
export function worldBondLockForNpc(state, person) {
  if (!state || !person) return null;
  const siblings = linkedSiblingFootprints(state);
  if (!siblings.length) return null;
  const nowEpoch = worldEpochMinutes(state.clock);
  let best = null;
  for (const fp of siblings) {
    for (const bond of fp.bonds) {
      if (bond.person !== person) continue;
      const rank = bond.stage === '부부' ? 2 : 1;
      const candidate = {
        person,
        stage: bond.stage,
        climberId: fp.id,
        climberName: fp.name,
        climberTitle: fp.title,
        tokenName: bond.tokenName || '',
        place: bond.place || '',
        worldAt: bond.worldAt,
        dateLabel: worldDateFromEpoch(bond.worldAt).label,
        knownNow: bond.worldAt <= nowEpoch,
        rank,
      };
      if (
        !best
        || candidate.rank > best.rank
        || (candidate.rank === best.rank && candidate.worldAt < best.worldAt)
      ) {
        best = candidate;
      }
    }
  }
  return best;
}

// A3: 특정 NPC의 숙원 프로젝트 완수 정착 조회.
export function worldPatronageProjectForNpc(state, person) {
  if (!state || !person) return null;
  const siblings = linkedSiblingFootprints(state);
  if (!siblings.length) return null;
  const nowEpoch = worldEpochMinutes(state.clock);
  let best = null;
  for (const fp of siblings) {
    for (const proj of fp.projects) {
      if (proj.person !== person) continue;
      const stage = proj.stage || 3;
      const candidate = {
        person,
        projectId: proj.projectId,
        title: proj.title,
        stage,
        completed: stage >= 3,
        climberId: fp.id,
        climberName: fp.name,
        worldAt: proj.worldAt,
        dateLabel: worldDateFromEpoch(proj.worldAt).label,
        knownNow: proj.worldAt <= nowEpoch,
      };
      if (
        !best
        || candidate.stage > best.stage
        || (candidate.stage === best.stage && candidate.worldAt < best.worldAt)
      ) best = candidate;
    }
  }
  return best;
}

function highestFloorAtEpoch(fp, targetEpoch) {
  if (targetEpoch < fp.startEpoch) return 0;
  let best = 0;
  for (const [floor, at] of fp.clearedFloors) {
    if (at <= targetEpoch && floor > best) best = floor;
  }
  if (!fp.clearedFloors.length && fp.nowEpoch <= targetEpoch) return fp.highestFloor;
  return best;
}

// 현재 캐릭터의 시각(targetEpoch = nowEpoch)까지 실제로 일어난 형제 등반자들의 발자취만 투영한다(미래 역류 차단).
export function siblingClimbersAtEpoch(state, targetEpoch = worldEpochMinutes(state?.clock)) {
  const siblings = linkedSiblingFootprints(state);
  const active = [];
  for (const fp of siblings) {
    if (fp.startEpoch > targetEpoch) continue; // 아직 탑에 발을 들이기 전인 미래 등반자
    const highestFloor = highestFloorAtEpoch(fp, targetEpoch);
    const bonds = fp.bonds.filter(b => b.worldAt <= targetEpoch);
    const acquaintances = fp.acquaintances.filter(a => a.worldAt <= targetEpoch);
    const projects = fp.projects.filter(p => p.worldAt <= targetEpoch);
    const rehomedPets = fp.rehomedPets.filter(p => p.worldAt <= targetEpoch);
    const gazetteArticles = fp.gazetteArticles.filter(a => a.worldAt <= targetEpoch);
    const worldEvents = fp.worldEvents.filter(e => e.worldAt <= targetEpoch);
    const floorRoutes = fp.floorRoutes.filter(r => r.worldAt <= targetEpoch);
    const started = fp.turn > 0 || highestFloor > 0 || bonds.length > 0 || projects.length > 0 || gazetteArticles.length > 0 || worldEvents.length > 0;
    if (!started) continue;
    active.push({
      id: fp.id,
      name: fp.name,
      title: fp.nowEpoch <= targetEpoch ? fp.title : '등반자',
      level: fp.nowEpoch <= targetEpoch ? fp.level : Math.max(1, highestFloor || 1),
      origin: fp.origin,
      homeLabel: fp.nowEpoch <= targetEpoch ? fp.homeLabel : '',
      highestFloor,
      bonds,
      acquaintances,
      projects,
      rehomedPets,
      gazetteArticles,
      worldEvents,
      floorRoutes,
    });
  }
  return active;
}

// ------------------------------------------------------------------ 길드 명부 · 회보 · 종루 소문 투영 (0 모델 토큰 UI & 배경)

export function sharedGuildBoardEntries(state) {
  if (!state?.clock) return [];
  const nowEpoch = worldEpochMinutes(state.clock);
  return siblingClimbersAtEpoch(state, nowEpoch).map(fp => {
    const highlights = [];
    if (fp.highestFloor > 0) highlights.push(`탑 ${fp.highestFloor}층 돌파`);
    for (const ev of fp.worldEvents.slice(-2)) {
      highlights.push(`${ev.placeName} 사건 매듭`);
    }
    for (const art of fp.gazetteArticles.slice(-1)) {
      highlights.push(`회보 기고 「${art.title}」`);
    }
    for (const proj of fp.projects.slice(-1)) {
      highlights.push(`${proj.person} 숙원 후원(${proj.title})`);
    }
    return {
      id: fp.id,
      name: fp.name,
      title: fp.title,
      highestFloor: fp.highestFloor,
      homeLabel: fp.homeLabel,
      summary: highlights.length ? highlights.join(' · ') : '종문성에 이름을 올린 등반자',
    };
  });
}

export function sharedGazetteGuestSnapshot(state, issueEndEpoch) {
  if (!state?.clock) return {bets: [], guestArticles: []};
  const capEpoch = Number.isSafeInteger(issueEndEpoch)
    ? Math.min(issueEndEpoch, worldEpochMinutes(state.clock))
    : worldEpochMinutes(state.clock);
  const climbers = siblingClimbersAtEpoch(state, capEpoch);
  const bets = climbers
    .filter(c => c.highestFloor > 0)
    .slice(0, 2)
    .map(c => ({who: c.name, highestFloor: c.highestFloor, title: c.title, line: `등반 기록 ${c.highestFloor}층 (${c.title})`}));
  const guestArticles = climbers
    .flatMap(c => c.gazetteArticles.map(art => ({
      author: c.name,
      issue: art.issue,
      topic: art.topic,
      angle: art.angle,
      title: art.title,
      person: art.person || '',
      say: art.say || '',
      worldAt: art.worldAt,
    })))
    .sort((a, b) => b.worldAt - a.worldAt)
    .slice(0, 3);
  return {bets, guestArticles};
}

export function sharedTownChronicleLines(state, placeId = state?.place) {
  if (!state?.clock || !placeId) return [];
  const nowEpoch = worldEpochMinutes(state.clock);
  const climbers = siblingClimbersAtEpoch(state, nowEpoch);
  const lines = [];
  for (const c of climbers) {
    for (const ev of c.worldEvents) {
      if (ev.place !== placeId) continue;
      const dateLabel = worldDateFromEpoch(ev.worldAt).shortLabel;
      lines.push(`${dateLabel} · 등반자 ${c.name}의 행적 — ${ev.line}`);
    }
  }
  return lines.slice(-2);
}

// ------------------------------------------------------------------ 초절약 조건부 RP 프롬프트 문맥 (비관련 턴 0토큰!)

const OTHER_CLIMBER_QUERY_RE = /다른\s*등반자|선배\s*등반자|앞서\s*간\s*등반자|유명한\s*등반자|등반자\s*(?:소문|명부|기록|이름)|길드\s*(?:명부|게시판|회보)|돌아온\s*이름|누가\s*먼저|소문/u;
const ROMANCE_INQUIRY_RE = /약혼|결혼|청혼|배우자|남편|아내|연인|사귀|고백|좋아해|사랑해|반지|임자|만나는\s*사람/u;
const FLOOR_TRACE_RE = /흔적|화덕|공략|우회|보존|선행|길목|표식|남긴/u;

export function sharedWorldPromptContext(state, {present = [], words = '', previousWords = ''} = {}) {
  if (!state?.clock) return null;
  const nowEpoch = worldEpochMinutes(state.clock);
  const siblingsNow = siblingClimbersAtEpoch(state, nowEpoch);
  const allSiblings = linkedSiblingFootprints(state);
  if (!siblingsNow.length && !allSiblings.length) return null;

  const text = `${words || ''} ${previousWords || ''}`;
  const presentSet = new Set(present.filter(Boolean));
  const npcBonds = [];
  const romanceGuards = [];

  // 1) 현장에 있는 NPC가 실제로 겪어 아는 다른 등반자와의 직접 인연만 1줄 추출
  for (const npc of presentSet) {
    const bondLock = worldBondLockForNpc(state, npc);
    if (bondLock) {
      if (bondLock.knownNow) {
        const ringNote = bondLock.tokenName ? `(${bondLock.tokenName})` : '';
        npcBonds.push(`${npc}: 등반자 ${bondLock.climberName}(${bondLock.climberTitle})과(와) ${bondLock.stage} 사이다${ringNote}`);
      } else if (ROMANCE_INQUIRY_RE.test(words || '')) {
        // 미래 시점 혼인 예정 NPC에게 고백·청혼·연애 시도 시 미래 배우자 이름은 스포일러하지 않고 정중히 거절만 시킨다.
        romanceGuards.push(`${npc}: 현재 다른 연애나 혼인 제안을 받아들이지 않고 정중히 사양한다(미래 인연 이름을 미리 언급하지 않는다)`);
      }
    }

    const proj = worldPatronageProjectForNpc(state, npc);
    if (proj && proj.knownNow) {
      npcBonds.push(proj.completed
        ? `${npc}: 등반자 ${proj.climberName}의 후원으로 숙원 「${proj.title}」을 이룬 인연이 있다`
        : `${npc}: 등반자 ${proj.climberName}의 후원으로 숙원 「${proj.title}」(${proj.stage}/3단계)을 진행 중이다`);
    }

    for (const c of siblingsNow) {
      for (const pet of c.rehomedPets) {
        if (pet.person === npc) {
          npcBonds.push(`${npc}: 등반자 ${c.name}에게서 입양한 ${pet.species} 「${pet.petName}」을 키우고 있다`);
        }
      }
      // 약혼/부부·숙원·반려동물로 이미 들어간 경우가 아니면 절친 인연만 간결히 보탠다
      if (!npcBonds.some(line => line.startsWith(`${npc}:`) && line.includes(c.name))) {
        const acq = c.acquaintances.find(a => a.person === npc && (a.relation === '절친' || a.relation === '깊은 인연'));
        if (acq) {
          npcBonds.push(`${npc}: 등반자 ${c.name}(${c.title})과(와) 함께 탑을 오르내린 ${acq.relation} 사이다`);
        }
      }
    }
  }

  // 2) 플레이어가 직접 그 등반자 이름을 부르거나 길드 명부·회보·소문·선행 등반자를 물었을 때만 공공 기록 주입
  const publicRecords = [];
  const mentionedClimbers = siblingsNow.filter(c => c.name && text.includes(c.name));
  const asksPublicClimbers = OTHER_CLIMBER_QUERY_RE.test(words || '');

  const targets = mentionedClimbers.length
    ? mentionedClimbers
    : asksPublicClimbers
      ? siblingsNow.slice(0, 3)
      : [];

  for (const c of targets) {
    const parts = [`${c.name}(${c.title})`];
    if (c.highestFloor > 0) parts.push(`최고 ${c.highestFloor}층 돌파`);
    if (c.homeLabel) parts.push(`거처 ${c.homeLabel}`);
    for (const b of c.bonds) parts.push(`${b.person}과(와) ${b.stage}`);
    for (const p of c.projects.slice(-1)) parts.push(`${p.person}의 숙원 「${p.title}」 후원`);
    for (const ev of c.worldEvents.slice(-1)) parts.push(`${ev.placeName} 사건 해결`);
    for (const art of c.gazetteArticles.slice(-1)) parts.push(`길드 회보 「${art.title}」 기고`);
    publicRecords.push(clip(parts.join(' · '), 200));
  }

  // 3) 같은 탑 층에서 흔적·우회·화덕을 살필 때 선행 등반자의 대체 공략 흔적 1줄
  const activeFloor = placeById[state.place]?.towerFloor;
  if (Number.isSafeInteger(activeFloor) && activeFloor >= 1 && FLOOR_TRACE_RE.test(words || '')) {
    for (const c of siblingsNow) {
      const route = c.floorRoutes.find(r => r.floor === activeFloor);
      if (route) {
        const kindLabel = route.routeId === 'bypass' ? '우회 통로' : '보존 해법';
        publicRecords.push(`이 층(${activeFloor}층)에는 앞서 지나간 등반자 ${c.name}이(가) 남긴 ${kindLabel} 흔적이 남아 있다`);
        break;
      }
    }
  }

  if (!npcBonds.length && !romanceGuards.length && !publicRecords.length) return null;

  return {
    ...(npcBonds.length ? {npcBonds: npcBonds.slice(0, 4)} : {}),
    ...(romanceGuards.length ? {romanceGuards: romanceGuards.slice(0, 2)} : {}),
    ...(publicRecords.length ? {publicRecords: publicRecords.slice(0, 4)} : {}),
  };
}
