// 편지 시스템 핵심 규칙: 저장 구조·이관·우편 거점·배달 시간·받는 이·편지 쓰기·수신 발생·약속·동봉·기본 서술·일지/장면 연결.
// 언제 누구에게서 무엇이 오는지, 동봉품·약속·신뢰는 모두 이 모듈(게임)이 결정한다. 모델은 본문만 쓴다.
import {guildRescueLetters} from './guild.js';
import {refreshLetterMemories} from './chapter-memory.js';
import {letterGist, letterText} from './mail-memory.js';
import {characterCount} from './model-limits.js';
import {validRoleEffort} from './model-effort.js';
import {MAIL_STATIONERY} from './mail-stationery-data.js';
import {chooseMailStationery} from './mail-paper-choice.js';
import {fallbackPaperRemark, paperReaction} from './mail-paper-reaction.js';
import {placeById, PLACES} from './data.js';
import {castCanon} from './cast-canon-data.js';
import {characterSpeechSamples} from './cast-library.js';
import {towerNpcs} from './tower-npc-data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {characterAffinities} from './affinity.js';
import {isRomanticStage, relationshipValue} from './relationship-value.js';
import {keywordAnswer} from './personal-stories.js';
import {partyRoster, travellingParty} from './party.js';
import {deterministicMailId, hash32, initialMail, markTrigger, postInstitutionMail} from './mail-delivery.js';
import {personalArcMailDeliveryMultiplier} from './personal-arcs.js';
export {deterministicMailId, initialMail};
import {adventureDay, settleBankInterest, backyardDay, calendarDateAt, calendarDateForAdventureDay, calendarDayIndex, formatWorldClock, travelMinutes, worldTime} from './world-clock.js';
import {combatEngaged} from './combat-rules.js';
import {canaanSecretStage, canaanUnlocked} from './canaan.js';
import {homeCitySpec, homeDwellingName, isHomeCity} from './home-city.js';
import {giftBlockForTarget, resolveGiftPresentation} from './gift-system.js';
import {giftBonusForItem} from './field-crafting.js';
import {isReservedExpeditionReward} from './expedition.js';
import {reservedNpcItem} from './tower-npc-services.js';
import {jobKeepsakeItems} from './job-quest-data.js';
import {ANIMALS, catById, STRAY_FOODS, coatLabel, recordSheet, recordBaseName} from './cat-data.js';
import {isFixedNpcRecipient, petAdoptedInfo, petBirthInfo} from './cats.js';
import {
  ALL_FIXED_MAIL_NAMES,
  ALL_TOWER_NPC_MAIL_NAMES,
  CANAAN_CAST,
  FIXED_MAIL_PROFILES,
  FLOOR38_CAST,
  MAIL_FREQUENCIES,
  MAIL_LIMITS,
  MAIL_SLOTS,
  RESIDENT_MAIL_PROFILES,
  TOWER_NPC_MAIL_PROFILES,
  TOWN_SPECIALTY_GIFT_BY_PLACE,
  fixedMailProfile,
  mailTierRules,
  outpostForPlace,
  towerNpcMailProfile,
} from './mail-data.js';
import {processRandomMail, randomLetterBody, randomMailSceneLine, randomMailSchedules, restoreRandomMail, validRandomMail} from './random-mail.js';
import {hasPorchTeaLetter, isGateOpenBond} from './gate-notes-data.js';
import {porchFallbackMemory} from './porch-memory.js';

const DAY_MINUTES = 24 * 60;
const FIXED_SET = new Set(ALL_FIXED_MAIL_NAMES);
const SPECIAL_SET = new Set(ALL_TOWER_NPC_MAIL_NAMES);
const CAST_BY_NAME = new Map(castCanon.map(c => [c.name, c]));
const TOWER_NPC_BY_NAME = new Map(towerNpcs.map(n => [n.name, n]));
const TOWER_NPC_BY_ID = new Map(towerNpcs.map(n => [n.id, n]));
const KEEPSAKE_IDS = new Set(jobKeepsakeItems.map(i => i.id));
const TOWER_INNER_CITIES = new Set(['tower0', 'bellgate', 'redforge', 'sailport', 'floodgarden', 'forestEntrance']);
const NON_APPOINTMENT_PLACES = new Set(['prep', 'hall', 'gate', 'forestEntrance', 'promisehold']);
const EAST_PASS_PLACES = new Set(['feverbloom', 'glowmarsh', 'snowcrest', 'scalemere', 'sunveil']);
const FLOOR_BY_NUM = new Map(TOWER_FLOORS.map(f => [f.floor, f]));
const ZONE_BOSS_FLOOR = new Map();
for (const f of TOWER_FLOORS) {
  ZONE_BOSS_FLOOR.set(f.zoneId, Math.max(ZONE_BOSS_FLOOR.get(f.zoneId) || 0, f.floor));
}
const BOSS_FLOOR_TO_ZONE = new Map([...ZONE_BOSS_FLOOR.entries()].map(([z, fl]) => [fl, z]));
const ANIMAL_FOOD_BY_ID = new Map([...STRAY_FOODS, ...ANIMALS.map(a => a.food)].filter(Boolean).map(f => [f.id, f.name]));
const ANIMAL_GROWTH_WAIT = 3 * DAY_MINUTES;

export const MAIL_TOPIC_LABELS = Object.freeze({
  daily_episode: '일상 해프닝',
  small_dilemma: '작은 고민',
  season_taste: '계절과 먹거리',
  memory_spark: '문득 떠오른 기억',
  town_scene: '동네 풍경',
  curious_ask: '궁금한 질문',
  craft_habit: '손일과 취미',
  around_people: '주변 이야기',
  small_wish: '다음에 해 보고 싶은 일',
  writing_moment: '편지를 쓰게 된 순간',
  specific_checkin: '구체적인 안부',
  pet_growth: '반려동물 근황',
  pet_settle: '반려동물 첫 소식',
  pet_update: '반려동물 성장 소식',
  recent_story: '최근 함께한 일의 여운',
});

const GREETING_TOPICS = Object.freeze([
  {
    id: 'daily_episode',
    prompt: '요즘 머무는 곳에서 겪은 사소하고 구체적인 일상 해프닝 하나를 들려주고, 등반자의 최근 하루도 어땠는지 묻는다',
  },
  {
    id: 'small_dilemma',
    prompt: '일·수련·생활에서 생긴 자잘한 고민이나 선택지 하나를 털어놓고 등반자의 생각을 묻는다',
  },
  {
    id: 'season_taste',
    prompt: '요즘 날씨와 계절에 어울리는 음식·차·물건 이야기를 꺼내며 등반자의 취향이나 근황을 묻는다',
  },
  {
    id: 'memory_spark',
    requiresShared: true,
    prompt: '예전에 등반자와 함께 겪은 장면 하나가 문득 떠오른 계기를 말하고, 그때의 소회나 못 다 한 말을 나눈다',
  },
  {
    id: 'town_scene',
    prompt: '자신이 있는 거점·마을의 요즘 분위기나 소소한 동네 소문을 전하며 등반자가 머무는 곳의 풍경을 궁금해한다',
  },
  {
    id: 'curious_ask',
    chatty: true,
    prompt: '등반자에게 평소 궁금했던 사적인 질문이나 호기심 한 가지를 먼저 건네며 답장을 기대한다',
  },
  {
    id: 'craft_habit',
    prompt: '요즘 몰두하고 있는 일·수련·정리·취미의 구체적인 근황을 전한다',
  },
  {
    id: 'around_people',
    prompt: '주변 사람이나 아는 얼굴과 겪은 짧은 이야기를 전하다가 등반자 생각이 났다고 자연스럽게 잇는다',
  },
  {
    id: 'small_wish',
    chatty: true,
    prompt: '다음에 틈이 나면 함께 해 보고 싶은 사소한 일(차 한 잔, 산책, 구경 등 — 구체적 날짜 약속은 appointment가 있을 때만)을 꺼낸다',
  },
  {
    id: 'writing_moment',
    prompt: '지금 편지지를 펼치게 된 구체적인 계기(바람 소리, 창밖 풍경, 문득 눈에 띈 물건 등)에서 이야기를 시작한다',
  },
  {
    id: 'specific_checkin',
    prompt: '막연하게 잘 지내냐고 묻기보다 요즘 잠자리·식사·동행 분위기 중 하나를 콕 집어 다정하게 안부를 묻는다',
  },
]);

export function adoptedPetsFor(state, recipientName, now = null) {
  const homes = state?.tower?.cats?.homes;
  if (!recipientName || !Array.isArray(homes) || !homes.length) return [];
  const cur = Number.isFinite(now) ? now : (state?.clock?.elapsedMinutes ?? 0);
  return homes
    .filter(rec => rec?.recipient?.name === recipientName)
    .map(rec => {
      const named = catById.get(rec.id);
      const base = rec.stray || named;
      const species = base?.species === 'dog' ? '강아지' : '고양이';
      const name = rec.nickname || recordBaseName(rec) || '아이';
      const sheet = recordSheet(rec);
      const coat = sheet ? coatLabel(sheet) : '';
      const temper = rec.look?.temper || base?.temper || '';
      const foodId = typeof base?.food === 'string' ? base.food : base?.food?.id;
      const favoriteFood = (typeof base?.food === 'object' ? base?.food?.name : '') || ANIMAL_FOOD_BY_ID.get(foodId) || '';
      const at = Number.isFinite(rec.at) ? rec.at : 0;
      const daysTogether = Math.max(0, Math.floor((cur - at) / DAY_MINUTES));
      const bornInNest = rec.bornAt !== undefined;
      const birth = petBirthInfo(state, rec);
      const adopted = petAdoptedInfo(state, rec);
      const isFixedNpc = isFixedNpcRecipient(rec.recipient);
      let growthStage;
      if (bornInNest) {
        if ((cur - rec.bornAt) < ANIMAL_GROWTH_WAIT) growthStage = '아직 아주 어린 새끼';
        else if (daysTogether <= 7) growthStage = '새끼 때보다 부쩍 자라는 중';
        else growthStage = '어엿하게 제법 자란 모습';
      } else {
        if (daysTogether <= 3) growthStage = '새 집에 막 적응하는 중';
        else if (daysTogether <= 10) growthStage = '집안에 익숙해져 부쩍 편안해진 모습';
        else growthStage = '이제 집안 식구처럼 완전히 자리 잡음';
      }
      return {
        id: rec.id,
        name,
        species,
        coat,
        temper,
        favoriteFood,
        at,
        daysTogether,
        bornInNest,
        growthStage,
        recipient: rec.recipient,
        isFixedNpc,
        birthday: birth?.monthDay ?? null,
        bornDate: birth?.iso ?? null,
        birthdayLabel: birth?.label ?? '',
        birthdayShort: birth?.shortLabel ?? '',
        birthdayToday: Boolean(birth?.today),
        adoptedDate: adopted?.iso ?? null,
        adoptedDateLabel: adopted?.label ?? '',
        adoptedDateShort: adopted?.shortLabel ?? '',
      };
    })
    .sort((a, b) => b.at - a.at);
}

function petTopicPrompt(pet, angleIndex) {
  const label = `${pet.species} 「${pet.name}」`;
  const stage = pet.growthStage;
  const idx = Math.abs(angleIndex) % 3;
  if (idx === 0) {
    return `등반자에게서 입양한 ${label}(${stage})가 요즘 얼마나 자라고 어떻게 지내는지 구체적인 성장·근황 일화를 들려준다`;
  }
  if (idx === 1) {
    return `입양한 ${label}을(를) 돌보며 생긴 사소한 궁금증(먹이·잠버릇·놀아 주기 등)을 등반자에게 물어본다`;
  }
  return `입양한 ${label}의 귀여운 버릇이나 집안에서 벌어진 소소한 해프닝을 자랑하듯 전한다`;
}

function hasSharedSceneFor(state, name) {
  let count = 0;
  for (const line of state?.log || []) {
    if (line?.audience === 'player') continue;
    if ((line?.role === 'companion' && line.speaker === name) || (Array.isArray(line?.people) && line.people.includes(name))) {
      count++;
      if (count >= 2 || (line.turn ?? 0) > 0) return true;
    }
  }
  return false;
}

export function pickProactiveTopic(state, name, {tone = '편함', seed = 0, pets = null, excludeIds = null, travellingTogether = travellingParty(state).includes(name)} = {}) {
  const mail = mailState(state);
  const recentTopics = Array.isArray(excludeIds)
    ? excludeIds
    : mail.inbox.filter(m => m.from === name && m.topicId).slice(0, 5).map(m => m.topicId);
  const adopted = Array.isArray(pets) ? pets : adoptedPetsFor(state, name);
  const priorPetCount = mail.inbox.filter(m => m.from === name && (m.topicId === 'pet_growth' || m.topicId === 'pet_settle' || m.topicId === 'pet_update')).length;

  // 반려동물을 입양한 인물이라면 최근 2통에 없었을 때 주기적으로 아이 근황/질문을 화제로 올린다.
  if (adopted.length > 0 && !recentTopics.slice(0, 2).includes('pet_growth') && !recentTopics.slice(0, 1).includes('pet_settle')) {
    if (priorPetCount === 0 || seed % 3 === 0) {
      const pet = adopted[priorPetCount % adopted.length];
      return {id: 'pet_growth', prompt: petTopicPrompt(pet, priorPetCount + seed)};
    }
  }

  const taciturn = tone === '차갑고 짧게' || name === '사공묵' || name === '편도아';
  const hasShared = hasSharedSceneFor(state, name);
  const eligible = GREETING_TOPICS.filter(t => (!t.chatty || !taciturn) && (!t.requiresShared || hasShared)
    && !(travellingTogether && t.id === 'town_scene'));
  const fresh = eligible.filter(t => !recentTopics.includes(t.id));
  const pool = fresh.length ? fresh : eligible.filter(t => !recentTopics.slice(0, 2).includes(t.id));
  const finalPool = pool.length ? pool : eligible;
  const chosen = finalPool[Math.abs(seed) % finalPool.length];
  return {id: chosen.id, prompt: chosen.prompt};
}

// 최근에 만나 커다란 서사(여러 턴의 깊은 장면·전투/사건 동행 등)가 있었던 인물을 판별한다.
function recentBigStoryFor(state, name) {
  const curTurn = state?.turn ?? 0;
  if (curTurn < 1 || !Array.isArray(state?.log) || !state.log.length) return null;
  const minTurn = Math.max(1, curTurn - 20);
  const byTurn = new Map();
  for (const line of state.log) {
    if (!line || line.audience === 'player') continue;
    const t = line.turn ?? 0;
    if (t < minTurn || t > curTurn) continue;
    let bucket = byTurn.get(t);
    if (!bucket) {
      bucket = {turn: t, involved: false, chars: 0, major: false};
      byTurn.set(t, bucket);
    }
    if (
      (line.role === 'companion' && line.speaker === name) ||
      (Array.isArray(line.people) && line.people.includes(name)) ||
      (line.person === name && (line.partyAction || line.affinityEvent || line.cityEvent || line.worldEvent || line.rpChange))
    ) {
      bucket.involved = true;
    }
    if (['gm', 'companion', 'player'].includes(line.role) && typeof line.text === 'string') {
      bucket.chars += line.text.trim().length;
    }
    if (
      line.cityEvent ||
      line.worldEvent ||
      line.combatTactic ||
      line.jobAction ||
      line.rpChange ||
      (line.partyAction === 'leave' && line.person === name)
    ) {
      bucket.major = true;
    }
  }

  const involvedTurns = [...byTurn.values()].filter(b => b.involved).sort((a, b) => a.turn - b.turn);
  if (involvedTurns.length < 2) return null;

  // 3턴 이내로 이어진 만남을 하나의 서사 묶음으로 보고 가장 최근 묶음을 평가한다.
  let cluster = [involvedTurns.at(-1)];
  for (let i = involvedTurns.length - 2; i >= 0; i--) {
    if (cluster[0].turn - involvedTurns[i].turn <= 3) cluster.unshift(involvedTurns[i]);
    else break;
  }
  const turnCount = cluster.length;
  const textChars = cluster.reduce((sum, b) => sum + b.chars, 0);
  const major = cluster.some(b => b.major);
  const isBig = turnCount >= 4 || (turnCount >= 3 && textChars >= 350) || (major && turnCount >= 2 && textChars >= 180);
  if (!isBig) return null;
  return {
    startTurn: cluster[0].turn,
    endTurn: cluster.at(-1).turn,
    turnCount,
    textChars,
    major,
  };
}

const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;
const nonEmpty = s => typeof s === 'string' && s.trim().length > 0;

// null은 전체 편지 빈도 따름, 0은 연인 안부만 끔, 양수는 게임 내 발송 간격이다.
function validLoverGreetingDays(days) {
  return days === null || (Number.isInteger(days) && days >= 0 && days <= MAIL_LIMITS.maxLoverGreetingDays);
}

function validSettings(s) {
  if (!plain(s)) return false;
  if (!Object.hasOwn(MAIL_FREQUENCIES, s.frequency)) return false;
  if (s.loverGreetingDays !== undefined && !validLoverGreetingDays(s.loverGreetingDays)) return false;
  if (typeof s.institutions !== 'boolean' || typeof s.useGuide !== 'boolean') return false;
  if (s.letterModel !== undefined && (typeof s.letterModel !== 'string' || s.letterModel.length > 200)) return false;
  if (s.letterEffort !== undefined && !validRoleEffort(s.letterEffort, {allowScene: true})) return false;
  return true;
}

function validCourier(entry, person) {
  if (entry.handDelivered !== undefined && (entry.handDelivered !== true || entry.express || entry.courier !== undefined ||
      entry.sentAt == null || entry.arriveAt !== entry.sentAt)) return false;
  // 배달자 표시가 없던 옛 특급은 수신인에 관계없이 원새벽이 부친 기록이다.
  return entry.courier === undefined ||
    (entry.express === true && entry.courier === expressCourier(person));
}

function validOutboxEntry(entry) {
  if (!plain(entry) || !nonEmpty(entry.id)) return false;
  if (entry.noReply !== undefined && typeof entry.noReply !== 'boolean') return false;
  if (entry.noReply && (entry.replyScheduled || entry.status === 'replied' || entry.extras?.appointment || entry.extras?.apology)) return false;
  // 11.1절: toKind는 고정 인물과 탑 안 특별 인물 둘뿐이다. 다른 값은 저장 검증에서 거절한다.
  if (entry.toKind === 'fixed') {
    if (!FIXED_SET.has(entry.to)) return false;
  } else if (entry.toKind === 'special') {
    if (!SPECIAL_SET.has(entry.to)) return false;
  } else {
    return false;
  }
  if (typeof entry.text !== 'string' || !entry.text.trim()) return false;
  if (entry.text.length > MAIL_LIMITS.maxBody && characterCount(entry.text) > MAIL_LIMITS.maxBody) return false;
  if (entry.sentAt !== null && !whole(entry.sentAt)) return false;
  if (entry.arriveAt !== null && !whole(entry.arriveAt)) return false;
  if (typeof entry.express !== 'boolean' || !validCourier(entry, entry.to)) return false;
  if (!['draft', 'transit', 'delivered', 'replied', 'returned'].includes(entry.status)) return false;
  if (entry.extras !== undefined && !plain(entry.extras)) return false;
  return true;
}

function validInboxEntry(entry) {
  if (!plain(entry) || !nonEmpty(entry.id) || !nonEmpty(entry.from)) return false;
  if (!['fixed', 'special', 'resident', 'institution', 'random'].includes(entry.fromKind)) return false;
  if (!['reply', 'greeting', 'event', 'resident', 'institution_letter', 'notice', 'random'].includes(entry.kind)) return false;
  if (!validCourier(entry, entry.from)) return false;
  if (entry.kept !== undefined && typeof entry.kept !== 'boolean') return false;
  if (entry.loverSchedule !== undefined && typeof entry.loverSchedule !== 'boolean') return false;
  if (entry.travellingTogether !== undefined && typeof entry.travellingTogether !== 'boolean') return false;
  if (!whole(entry.sentAt) || !whole(entry.arriveAt)) return false;
  if (entry.openedAt !== null && entry.openedAt !== undefined && !whole(entry.openedAt)) return false;
  return true;
}

function validAppointmentEntry(entry) {
  if (!plain(entry) || !nonEmpty(entry.id) || !nonEmpty(entry.with) || !nonEmpty(entry.place)) return false;
  if (!whole(entry.day) || !MAIL_SLOTS.some(s => s.id === entry.slot)) return false;
  if (entry.calendarDay !== undefined && !Number.isSafeInteger(entry.calendarDay)) return false;
  if (!['proposed', 'confirmed', 'declined', 'done', 'missed'].includes(entry.status)) return false;
  return true;
}

function validBodyEntry(body) {
  if (!plain(body)) return false;
  if (typeof body.greeting !== 'string' || !Array.isArray(body.paragraphs) || typeof body.closing !== 'string' ||
      typeof body.signature !== 'string' || typeof body.postscript !== 'string' || typeof body.gist !== 'string') return false;
  if (body.rewriteId !== undefined && (typeof body.rewriteId !== 'string' || body.rewriteId.length > 64)) return false;
  if (!['model', 'fallback', 'template'].includes(body.source)) return false;
  return true;
}

export function validMail(mail) {
  if (mail === undefined) return true;
  if (!plain(mail) || mail.version !== 1) return false;
  if (!validSettings(mail.settings)) return false;
  if (!Array.isArray(mail.outbox) || !mail.outbox.every(validOutboxEntry)) return false;
  if (!Array.isArray(mail.inbox) || !mail.inbox.every(validInboxEntry)) return false;
  if (!Array.isArray(mail.appointments) || !mail.appointments.every(validAppointmentEntry)) return false;
  if (!plain(mail.bodies) || !Object.values(mail.bodies).every(validBodyEntry)) return false;
  if (mail.meta !== undefined && (!plain(mail.meta) || !whole(mail.meta.syncedAt) || !Array.isArray(mail.meta.seededTriggers))) return false;
  if (!validRandomMail(mail.random)) return false;
  return true;
}

// 기존 세이브 이관 시 과거 사건에 대한 편지를 소급 발송하지 않도록 이미 완료된 사건 키를 미리 기록한다.
function collectCompletedTriggers(state) {
  const keys = new Set();
  const cleared = state?.tower?.clearedFloors || [];
  for (const fl of cleared) {
    const zone = BOSS_FLOOR_TO_ZONE.get(fl);
    if (zone) {
      keys.add(`boss:${zone}`);
      keys.add(`inst:guild_clerk:${zone}`);
      for (const npc of towerNpcs) keys.add(`special_clear:${npc.name}:${zone}`);
    }
  }
  for (const line of state?.log || []) {
    if (line.combatTactic?.crisis) keys.add(`rescue:${line.id}`);
    if (line.role === 'system' && line.cityEvent) {
      keys.add(`city:${line.cityEvent}`);
    }
    if (line.role === 'system' && line.worldEvent?.resolved) {
      keys.add(`world:${line.worldEvent.id}`);
    }
    if (line.role === 'system' && line.jobAction && ['advance', 'awaken'].includes(line.jobAction)) {
      keys.add(`job:${line.id}`);
    }
    if (line.role === 'system' && line.affinityEvent && ['insult', 'betrayal'].includes(line.affinityEvent)) {
      keys.add(`conflict:${line.person}:${line.id}`);
    }
  }
  const jobStage = state?.career?.stage || 0;
  if (jobStage >= 2) keys.add(`job_stage:${state.career.jobId}:${jobStage}`);
  for (const [placeId, prof] of Object.entries(RESIDENT_MAIL_PROFILES)) {
    const seen = new Set((state?.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));
    if (prof.triggerEvents.some(ev => seen.has(ev))) keys.add(`resident:${placeId}`);
  }
  const clearedDeliveries = Object.values(state?.field?.quests || {}).filter(q => q?.status === 'claimed').length;
  for (const milestone of [5, 20, 50]) {
    if (clearedDeliveries >= milestone) keys.add(`inst:caravan:${milestone}`);
  }
  if (canaanUnlocked(state)) keys.add(`inst:canaan:${canaanSecretStage(state)}`);
  for (const name of ALL_FIXED_MAIL_NAMES) {
    const story = recentBigStoryFor(state, name);
    if (story) keys.add(`story:${name}:${story.endTurn}`);
  }
  const now = state?.clock?.elapsedMinutes ?? 0;
  for (const rec of state?.tower?.cats?.homes || []) {
    const owner = rec?.recipient?.name;
    if (!owner) continue;
    const days = Math.max(0, Math.floor((now - (rec.at ?? 0)) / DAY_MINUTES));
    if (days >= 2) keys.add(`pet_settle:${owner}:${rec.id}`);
    const cycle = Math.floor(days / 10);
    if (cycle >= 1) keys.add(`pet_update:${owner}:${rec.id}:${cycle}`);
  }
  return [...keys];
}

export function restoreMail(state) {
  if (!state?.field) return false;
  if (!state.field.mail) {
    const mail = initialMail();
    mail.meta.syncedAt = state.clock?.elapsedMinutes ?? 0;
    // 이미 진행한 기존 슬롯은 과거 사건을 소급하지 않는다.
    mail.meta.seededTriggers = collectCompletedTriggers(state);
    restoreRandomMail(mail, state.clock ? adventureDay(state.clock) : 0);
    state.field.mail = mail;
    return true;
  }
  const m = state.field.mail;
  if (!m.settings) m.settings = initialMail().settings;
  if (m.settings.loverGreetingDays === undefined) m.settings.loverGreetingDays = null;
  if (m.settings.letterModel === undefined) m.settings.letterModel = 'scene';
  if (!Array.isArray(m.outbox)) m.outbox = [];
  if (!Array.isArray(m.inbox)) m.inbox = [];
  if (!Array.isArray(m.appointments)) m.appointments = [];
  if (!plain(m.bodies)) m.bodies = {};
  if (!plain(m.meta)) m.meta = {syncedAt: state.clock?.elapsedMinutes ?? 0, seededTriggers: [], lastSeenDay: {}};
  if (!Array.isArray(m.meta.seededTriggers)) m.meta.seededTriggers = [];
  if (!plain(m.meta.lastSeenDay)) m.meta.lastSeenDay = {};
  restoreRandomMail(m, state.clock ? adventureDay(state.clock) : 0);
  return false;
}

export function mailState(state) {
  if (!state?.field) return initialMail();
  if (!state.field.mail) restoreMail(state);
  return state.field.mail;
}

// ------------------------------------------------------------------ 우편 거점 · 배달 시간 · 삯

function currentTowerFloor(state) {
  const m = /^tower(\d+)$/u.exec(state?.place || '');
  return m ? Number(m[1]) : null;
}

function hasOpenBaseHere(state, floor) {
  const rooms = state?.tower?.specialRooms;
  const room = Array.isArray(rooms)
    ? rooms.find(r => r && r.floor === floor)
    : (rooms?.[floor] || rooms?.[String(floor)]);
  return Boolean(room && (room.type === 'outpost' || room.type === 'base') && (room.opened || room.visited || state.tower?.inRoom === floor));
}

function towerNpcStopHere(state, floor, npcId) {
  const lists = [state?.tower?.npcPlacements, state?.tower?.regionalNpcStops];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    const stop = list.find(s => s && s.floor === floor && s.npcId === npcId && s.met);
    if (stop) return true;
  }
  return false;
}

function hasRegisteredUpperPostbox(state, floor) {
  const boxes = state?.tower?.npcState?.NPC07?.postboxes || state?.tower?.upperPostboxes || [];
  return floor >= 101 && Array.isArray(boxes) && boxes.includes(floor);
}

export function postalContext(state) {
  const place = state?.place || 'bellgate';
  const hour = state?.clock ? worldTime(state).hour : 12;
  if (place === 'promisehold') {
    return {
      canWrite: true, canSend: false, canReceive: false, inTower: false, surcharge: 0,
      placeLabel: '약속의 땅', outpostName: '우편 불가',
      ruleText: '예배당 지하 성소에는 공식 우편이 닿지 않는다. 가나안 간부 편지는 바깥 폐구역의 가나안 비밀 연락함을 거친다.',
    };
  }
  const floor = currentTowerFloor(state);
  if (floor !== null && floor > 0) {
    const present = new Set([state.encounter, ...(state.scenePeople || []), ...(state.partyMembers || [])].filter(Boolean));
    if (hasOpenBaseHere(state, floor)) {
      return {
        canWrite: true, canSend: true, canReceive: true, inTower: true, surcharge: 0,
        placeLabel: `${floor}층 · 임시 거점`, outpostName: '승강 바구니 우편',
        ruleText: '연 임시 거점의 승강 바구니로 편지를 부치고 받을 수 있다.',
      };
    }
    if (present.has('원새벽')) {
      return {
        canWrite: true, canSend: true, canReceive: true, inTower: true, surcharge: 0,
        placeLabel: `${floor}층 · 원새벽`, outpostName: '원새벽 직송',
        ruleText: '원새벽을 만난 층에서는 편지를 바로 부치고 받을 수 있다.',
      };
    }
    if (state.tower?.npcRoom === 'NPC01' || towerNpcStopHere(state, floor, 'NPC01') || present.has('마고')) {
      return {
        canWrite: true, canSend: true, canReceive: false, inTower: true, surcharge: 2,
        placeLabel: `${floor}층 · 마고의 수레`, outpostName: '마고 수레 (부치기 +2닢)',
        ruleText: '마고의 수레에서 편지를 부칠 수 있다(삯 +2닢). 도착 우편은 0층 길드 우편함에서 기다린다.',
      };
    }
    if (floor >= 101 && (state.tower?.npcRoom === 'NPC07' || towerNpcStopHere(state, floor, 'NPC07') || present.has('모로') || hasRegisteredUpperPostbox(state, floor))) {
      return {
        canWrite: true, canSend: true, canReceive: true, inTower: true, surcharge: 0,
        placeLabel: `${floor}층 · 상층 우편함`, outpostName: '모로의 상층 우편함',
        ruleText: '모로의 상층 우편함에서 편지를 부치고 받을 수 있다.',
      };
    }
    return {
      canWrite: true, canSend: false, canReceive: false, inTower: true, surcharge: 0,
      placeLabel: placeById[place]?.name || `${floor}층`, outpostName: '쓰기만 가능 · 보관',
      ruleText: '탑 안에서 쓴 편지는 「부칠 편지」로 보관된다. 도착한 우편은 0층 길드 우편함에서 기다린다.',
    };
  }
  const outpost = outpostForPlace(place, hour);
  return {
    canWrite: true, canSend: true, canReceive: true, inTower: false, surcharge: 0,
    placeLabel: `${placeById[place]?.name || place} · ${outpost.name}`,
    outpostName: outpost.name,
    ruleText: outpost.note,
  };
}

// 두 장소 사이 걸어서 가는 최단 게임 이동 시간(분)
function shortestWalkMinutes(fromId, toId) {
  if (!fromId || !toId || fromId === toId) return 0;
  if (!Object.hasOwn(placeById, fromId) || !Object.hasOwn(placeById, toId)) return 60;
  const dist = new Map([[fromId, 0]]);
  const queue = [fromId];
  while (queue.length) {
    queue.sort((a, b) => dist.get(a) - dist.get(b));
    const cur = queue.shift();
    if (cur === toId) return dist.get(cur);
    const base = dist.get(cur);
    for (const next of placeById[cur]?.exits || []) {
      if (next === 'promisehold') continue;
      const step = travelMinutes(cur, next, []);
      const alt = base + (Number.isFinite(step) && step > 0 ? step : 30);
      if (alt < (dist.get(next) ?? Infinity)) {
        dist.set(next, alt);
        if (!queue.includes(next)) queue.push(next);
      }
    }
  }
  return 180;
}

export function formatEtaRelative(state, targetElapsed) {
  if (!state?.clock || !Number.isFinite(targetElapsed)) return '도착 예정 미정';
  const nowDay = adventureDay(state.clock, state.clock.elapsedMinutes);
  const futureClock = {...state.clock, elapsedMinutes: targetElapsed};
  const futureDay = adventureDay(state.clock, targetElapsed);
  const wt = worldTime({...state, clock: futureClock});
  const diffDays = futureDay - nowDay;
  const dayWord = diffDays <= 0 ? '오늘' : diffDays === 1 ? '내일' : diffDays === 2 ? '모레' : `${wt.month}월 ${wt.dayOfMonth}일`;
  const part = wt.hour < 12 ? '아침쯤' : wt.hour < 17 ? '낮쯤' : '저녁쯤';
  return `${dayWord} ${part}`;
}

function expressCourier(to) {
  return CANAAN_CAST.includes(to) ? 'kuduni' : 'saebyeok';
}

export function expressLabel(courier) {
  return courier === 'kuduni' ? '쿠두니 특급' : '원새벽 특급';
}

export function kuduniDescription(state) {
  const home = canaanUnlocked(state) ? '약속의 땅 성구실에서 온 ' : '';
  return home + '쿠두니는 키가 1m인 잿빛 쥐 인수다. 가나안의 편지와 답장을 품에 꼭 안고 와서 두 앞발로 살며시 내민다.';
}

export function canUseExpress(state, to) {
  const courier = expressCourier(to);
  const kuduni = courier === 'kuduni';
  const unlocked = partyRoster(state).known.includes(kuduni ? to : '원새벽');
  const today = state?.clock ? adventureDay(state.clock) : 0;
  const usedToday = mailState(state).outbox.some(o => o.express && o.sentAt !== null &&
    (o.courier ?? 'saebyeok') === courier && adventureDay(state.clock, o.sentAt) === today);
  const discount = !kuduni && relationshipValue(characterAffinities(state).get('원새벽')) >= MAIL_LIMITS.expressDiscountScore;
  const label = expressLabel(courier);
  return {
    courier, label, unlocked, usedToday,
    available: unlocked && !usedToday,
    fee: discount ? MAIL_LIMITS.expressFeeDiscount : MAIL_LIMITS.expressFeeBase,
    reason: !unlocked ? (kuduni ? '받는 이를 만난 뒤에 쓸 수 있다.' : '원새벽을 만난 뒤에 쓸 수 있다.')
      : usedToday ? '오늘 ' + label + ' 한도(1통)를 이미 썼다.' : '',
  };
}

export const MAIL_STATIONERY_FEE = 1;

export function mailStationeryId(place) {
  return typeof place === 'string' && Object.hasOwn(MAIL_STATIONERY, place) ? place : 'plain';
}

// 답장에 쓴 종이(entry.stationery)와 등반자에게서 받은 종이(sent.stationery)는 별개다.
export function playerLetterForReply(state, mail, entry) {
  if (entry.kind !== 'reply' || !entry.replyToOutboxId ||
      (entry.fromKind !== 'fixed' && entry.fromKind !== 'special')) return null;
  const sent = mail.outbox.find(o => !o.noReply && o.id === entry.replyToOutboxId && o.to === entry.from &&
    o.toKind === entry.fromKind && (o.status === 'delivered' || o.status === 'replied'));
  if (!sent) return null;
  const letter = {text:sent.text, sentAt:sent.sentAt, handDelivered:sent.handDelivered === true};
  const id = mailStationeryId(sent.stationery);
  if (id === 'plain') return letter;

  const {motif, detail} = MAIL_STATIONERY[id];
  // 초대 전에도 살 수 있는 색유리 편지지에는 편지함에서 보이는 그림만 남긴다.
  const hidden = id === 'promisehold' && !canaanUnlocked(state);
  const paper = hidden ? {motif:'녹금빛 유리창', detail} : {town:placeById[id].name, motif, detail};
  if (!hidden && CAST_BY_NAME.get(entry.from)?.hometown?.place === id) paper.hometown = true;
  paper.reaction = paperReaction(mail, entry, sent, paper);
  return {...letter, paper};
}

function stationeryCost(stationery) {
  return mailStationeryId(stationery) === 'plain' ? 0 : MAIL_STATIONERY_FEE;
}

function presentRecipients(state, roster = partyRoster(state)) {
  return new Set(roster.present.filter(name => name !== state.player?.name && (FIXED_SET.has(name) || SPECIAL_SET.has(name))));
}

export function computeDelivery(state, {to, toKind, express = false, hand = false, stationery}) {
  const now = state?.clock?.elapsedMinutes ?? 0;
  // 편지지 값은 특급 할인과 무관하며, 실제로 부칠 때 거점 삯과 함께 한 번만 받는다.
  const stationeryFee = stationeryCost(stationery);
  if (hand) {
    if (express) throw new Error('손으로 전할 때는 특급을 함께 쓸 수 없어.');
    if (!presentRecipients(state).has(to)) throw new Error('같은 일행이거나 지금 같은 장면에 있는 사람에게만 손으로 전할 수 있어.');
    return {minutes:0, fee:stationeryFee, stationeryFee, arriveAt:now, etaLabel:'즉시 전달',
      destinationPlace:state.place, express:false, handDelivered:true};
  }
  const ctx = postalContext(state);
  const surcharge = ctx.surcharge + stationeryFee;
  if (express) {
    const exp = canUseExpress(state, to);
    const minutes = MAIL_LIMITS.expressMinutes;
    return {
      minutes,
      fee: exp.fee + surcharge,
      stationeryFee,
      arriveAt: now + minutes,
      etaLabel: formatEtaRelative(state, now + minutes),
      destinationPlace: toKind === 'special' ? '탑 안 우편로' : (fixedMailProfile(to)?.receivePlace || 'bellgate'),
      express: true, service: exp,
    };
  }
  const fromPlace = ctx.inTower ? 'tower0' : (state?.place || 'bellgate');
  let minutes;
  let baseFee;
  let destPlace;
  if (toKind === 'special') {
    const npc = TOWER_NPC_BY_NAME.get(to);
    const minFloor = npc?.floorRanges?.[0]?.[0] ?? 1;
    minutes = minFloor >= 101 ? MAIL_LIMITS.topFloorMinutes : MAIL_LIMITS.upperFloorMinutes;
    baseFee = 3;
    destPlace = minFloor >= 101 ? '상층 우편함' : '0층 길드 승강 바구니';
  } else {
    const prof = fixedMailProfile(to);
    destPlace = prof?.receivePlace || 'bellgate';
    if (destPlace === 'tower38') {
      minutes = MAIL_LIMITS.upperFloorMinutes;
      baseFee = 3;
    } else {
      const targetPlaceId = destPlace === 'canaan_board' ? 'bellgate' : destPlace;
      const walk = shortestWalkMinutes(fromPlace, targetPlaceId);
      minutes = Math.max(MAIL_LIMITS.minDeliveryMinutes, walk * 3);
      // 거점 규칙 대기 가산: 네갈래 동쪽 고갯길(+24h unless sea-merchant 완료), 윤슬개(이틀 간격 배 대기)
      const seenEvents = new Set((state?.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));
      const seaMerchantDone = seenEvents.has('sea-merchant') ||
        Object.values(state?.field?.quests || {}).some(q => q && (q.id === 'sea-merchant' || q.id === 'quest.sea-merchant') && q.status === 'claimed');
      if (EAST_PASS_PLACES.has(fromPlace) !== EAST_PASS_PLACES.has(targetPlaceId) && !seaMerchantDone) {
        minutes += DAY_MINUTES;
      }
      if (fromPlace === 'glimmercove' || targetPlaceId === 'glimmercove') {
        const curDay = state?.clock ? adventureDay(state.clock) : 0;
        if (curDay % 2 === 1) minutes += DAY_MINUTES;
      }
      baseFee = TOWER_INNER_CITIES.has(targetPlaceId) ? 1 : 2;
    }
  }
  const arcMailMult = personalArcMailDeliveryMultiplier(state);
  if (arcMailMult < 1 && minutes > 0) minutes = Math.max(30, Math.round(minutes * arcMailMult));
  return {
    minutes,
    fee: baseFee + surcharge,
    stationeryFee,
    arriveAt: now + minutes,
    etaLabel: formatEtaRelative(state, now + minutes),
    destinationPlace: destPlace,
    express: false,
  };
}

// ------------------------------------------------------------------ 받는 이 목록 · 동봉 · 약속 후보

export function hasMetTowerNpc(state, name) {
  const npc = TOWER_NPC_BY_NAME.get(name);
  if (!npc) return false;
  if (name === '마고' && state?.tower?.magoMet) return true;
  for (const list of [state?.tower?.npcPlacements, state?.tower?.regionalNpcStops]) {
    if (Array.isArray(list) && list.some(s => s && s.met && s.npcId === npc.id)) return true;
  }
  const visits = state?.tower?.npcVisits?.[npc.id];
  if ((typeof visits === 'number' && visits > 0) || (visits && visits.count > 0)) return true;
  if (state?.tower?.npcRoom === npc.id) return true;
  return (state?.log || []).some(l => l.person === name || l.speaker === name || l.npcId === npc.id || l.npcEncounter?.id === npc.id || l.npcEncounter?.name === name);
}

// 동행 중에도 연인·약혼자·부부는 우편을 주고받는다. 신뢰가 높다는 이유만으로는 허용하지 않는다.
function excludedMailCompanions(state, affinities) {
  return new Set(travellingParty(state).filter(name => !isRomanticStage(affinities.get(name)?.confirmed)));
}

function lastContactDay(state, name, travellingPartner) {
  const mail = mailState(state);
  // 함께 걷는 하루하루가 안부 대기를 초기화하지 않도록 실제 서신 왕래만 센다.
  let latest = travellingPartner ? 0 : (mail.meta?.lastSeenDay?.[name] ?? 0);
  for (const o of mail.outbox) {
    if (o.to === name && o.sentAt !== null) latest = Math.max(latest, adventureDay(state.clock, o.sentAt));
  }
  for (const m of mail.inbox) {
    if (m.from === name) latest = Math.max(latest, adventureDay(state.clock, m.arriveAt));
  }
  return latest;
}

function lastGreetingDay(state, name) {
  const mail = mailState(state);
  let latest = -999;
  for (const m of mail.inbox) {
    if (m.from === name && m.kind === 'greeting') {
      latest = Math.max(latest, adventureDay(state.clock, m.sentAt));
    }
  }
  return latest;
}

export function nextGreetingDaysRemaining(state, name) {
  const affinities = characterAffinities(state);
  if (excludedMailCompanions(state, affinities).has(name)) return null;
  return greetingDaysRemaining(state, name, effectiveGreetingTier(state, name, affinities.get(name)));
}

function effectiveGreetingTier(state, name, affinity) {
  const tier = mailTierRules(affinity);
  if (tier.sendsGreeting) return tier;
  const trust = relationshipValue(affinity);
  // 평상 「트인 사이」 · 찻자리 계기 편지 예외: 신뢰 10~29여도 12일 간격으로 먼저 안부를 보낸다.
  if (trust >= 10 && trust < 30 && (isGateOpenBond(state, name) || hasPorchTeaLetter(state, name))) {
    return {band: 'open_bond', sendsGreeting: true, silentDays: 7, gapDays: 12, replyMult: 1, tone: '편함'};
  }
  return tier;
}

function greetingDaysRemaining(state, name, tier) {
  const mail = mailState(state);
  const freq = MAIL_FREQUENCIES[mail.settings.frequency] || MAIL_FREQUENCIES['보통'];
  if (!tier.sendsGreeting) return null;
  const days = tier.band === 'lover' ? mail.settings.loverGreetingDays ?? (freq.id === '많이' ? 1 : null) : null;
  if (days === 0 || (days === null && !Number.isFinite(freq.intervalMult))) return null;
  const today = state?.clock ? adventureDay(state.clock) : 0;
  const lastSent = lastGreetingDay(state, name);
  if (days !== null) {
    // 첫 안부는 모험 시작일부터, 이후에는 마지막 발송일부터 센다. 동행·답장·자정 뒤 배달은 무관하다.
    return Math.max(0, Math.max(0, lastSent) + days - today);
  }
  const needSilent = Math.max(1, Math.round(tier.silentDays * freq.intervalMult));
  const needGap = Math.max(1, Math.round(tier.gapDays * freq.intervalMult));
  const travellingPartner = tier.band === 'lover' && travellingParty(state).includes(name);
  const sinceContact = today - lastContactDay(state, name, travellingPartner);
  const sinceGreet = today - lastSent;
  const waitSilent = Math.max(0, needSilent - sinceContact);
  const waitGap = Math.max(0, needGap - sinceGreet);
  return Math.max(waitSilent, waitGap);
}

function awaitingMailReply(out) {
  return !out.noReply && (out.status === 'transit' || out.status === 'delivered');
}

// 일반 동료는 손으로만 전할 수 있다. 우편과 안부 대상은 기존 규칙을 지킨다.
export function eligibleMailRecipients(state, {includeHand = false} = {}) {
  const roster = partyRoster(state);
  const present = presentRecipients(state, roster);
  const affinities = characterAffinities(state);
  const excluded = excludedMailCompanions(state, affinities);
  const mail = mailState(state);
  const awaiting = new Set(mail.outbox.filter(awaitingMailReply).map(o => o.to));
  const list = [];

  for (const name of ALL_FIXED_MAIL_NAMES) {
    const canHand = present.has(name);
    const handOnly = excluded.has(name);
    if (!roster.known.includes(name) || (handOnly && !(includeHand && canHand))) continue;
    const aff = affinities.get(name) || {score: 0, stage: '얼굴만 아는 사이', confirmed: null, canApologize: false};
    const prof = fixedMailProfile(name);
    const deliv = computeDelivery(state, {to: name, toKind: 'fixed', express: false});
    // All recipients share the same chronicle replay. Replaying it again for
    // every greeting estimate made opening the composer stall on long saves.
    const rem = handOnly ? null : greetingDaysRemaining(state, name, effectiveGreetingTier(state, name, aff));
    const placeLabel = prof.receivePlace === 'tower38' ? '38층 붉은 갓 장터'
      : prof.receivePlace === 'canaan_board' ? '가나안 비밀 연락함'
      : (placeById[prof.receivePlace]?.name || prof.receivePlace);
    list.push({
      id: name,
      name,
      toKind: 'fixed', canHand, handOnly,
      stage: aff.stage,
      ...(roster.travellers.includes(name) ? {travellingTogether: true} : {}),
      score: aff.score,
      ...(Number.isInteger(aff.trust) ? {trust: aff.trust} : {}),
      canApologize: Boolean(aff.canApologize),
      awaitingReply: awaiting.has(name),
      receivePlace: prof.receivePlace,
      receivePlaceName: placeLabel,
      nextGreetingDays: rem,
      nextGreetingLabel: awaiting.has(name) ? '답장 대기 중'
        : rem === null ? '안부 안 옴'
        : rem === 0 ? '곧 안부 가능'
        : `다음 안부까지 ${rem}일`,
      fee: deliv.fee,
      etaLabel: deliv.etaLabel,
      minutes: deliv.minutes,
    });
  }

  for (const name of ALL_TOWER_NPC_MAIL_NAMES) {
    const canHand = present.has(name);
    const handOnly = !hasMetTowerNpc(state, name);
    if (handOnly && !(includeHand && canHand)) continue;
    const npc = TOWER_NPC_BY_NAME.get(name);
    const deliv = computeDelivery(state, {to: name, toKind: 'special', express: false});
    list.push({
      id: name,
      name,
      toKind: 'special', canHand, handOnly,
      role: `${npc.role} · ${npc.floors}`,
      stage: '탑 안 특별 인물',
      score: null,
      canApologize: false,
      awaitingReply: awaiting.has(name),
      receivePlace: deliv.destinationPlace,
      receivePlaceName: deliv.destinationPlace,
      nextGreetingDays: null,
      nextGreetingLabel: awaiting.has(name) ? '답장 대기 중' : '안부 없음 (구역 완주 축하)',
      fee: deliv.fee,
      etaLabel: deliv.etaLabel,
      minutes: deliv.minutes,
    });
  }

  return list;
}

export function eligibleAppointmentPlaces(state, recipientName) {
  if (FLOOR38_CAST.includes(recipientName)) {
    return [{id: 'tower38', name: '38층 붉은 갓 장터'}];
  }
  const visited = state?.visited || ['bellgate'];
  const out = [];
  for (const id of visited) {
    if (NON_APPOINTMENT_PLACES.has(id)) continue;
    const place = placeById[id];
    if (!place) continue;
    if (Number.isInteger(place.towerFloor) && place.towerFloor > 0) continue;
    out.push({id, name: place.name});
  }
  return out.length ? out : [{id: 'bellgate', name: '종문성'}];
}

export function eligibleAppointmentDays(state) {
  const baseDay = state?.clock ? adventureDay(state.clock) : 0;
  const baseCal = state?.clock ? calendarDayIndex(state.clock) : 0;
  const days = [];
  for (let d = MAIL_LIMITS.appointmentMinDays; d <= MAIL_LIMITS.appointmentMaxDays; d++) {
    const wt = state?.clock
      ? calendarDateAt(state.clock, baseCal + d)
      : worldTime({...state, clock: {...state.clock, elapsedMinutes: d * DAY_MINUTES}});
    days.push({
      day: baseDay + d,
      calendarDay: baseCal + d,
      offset: d,
      label: `${wt.month}월 ${wt.dayOfMonth}일 (${d === 2 ? '이틀 뒤' : `${d}일 뒤`})`,
      shortLabel: `${wt.month}월 ${wt.dayOfMonth}일`,
    });
  }
  return days;
}

export function isGiftableMailItem(item) {
  if (!item || !item.id) return false;
  if (item.category === '의뢰품' || item.categoryId === 'quest' || item.wearSlot || item.bound) return false;
  if (KEEPSAKE_IDS.has(item.id) || isReservedExpeditionReward(item.id) || reservedNpcItem(item.id)) return false;
  if (item.id === 'item.town.canaan-waymark' || item.id === 'item.mago.bell') return false;
  if (['date', 'companion-hp', 'confess', 'engage', 'marry'].includes(item.giftKind)) return false;
  if (item.category === '기념품' && !(Number.isFinite(item.price) && item.price > 0) && !(Number.isFinite(item.giftBonus) && item.giftBonus > 0)) return false;
  if (item.categoryId || item.category) {
    return giftBonusForItem(item) > 0;
  }
  return true;
}

export function sentCountToday(state) {
  const mail = mailState(state);
  const today = state?.clock ? adventureDay(state.clock) : 0;
  return mail.outbox.filter(o => o.sentAt !== null && adventureDay(state.clock, o.sentAt) === today).length;
}

// ------------------------------------------------------------------ 편지 쓰기 · 부치기 · 보관분 발송

function addMailLog(state, text, letterMeta, extra = {}) {
  state.log.push({
    id: globalThis.crypto.randomUUID(),
    role: 'system',
    text,
    place: state.place,
    turn: state.turn,
    letter: letterMeta,
    ...extra,
  });
}

export function composeMail(state, {to, toKind, text, extras = {}, express = false, hand = false, noReply = false, stationery}, itemResolver = null) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 마친 뒤 편지를 쓸 수 있어.');
  if (combatEngaged(state)) throw new Error('교전 중에는 편지를 쓸 수 없어.');
  const mail = mailState(state);
  const body = String(text || '').trim();
  const length = characterCount(body);
  if (length < MAIL_LIMITS.minBody) throw new Error(`본문은 ${MAIL_LIMITS.minBody}자 이상 적어 줘.`);
  if (length > MAIL_LIMITS.maxBody) throw new Error(`본문은 ${MAIL_LIMITS.maxBody}자 안으로 적어 줘.`);

  const recipients = eligibleMailRecipients(state, {includeHand:hand});
  const target = recipients.find(r => r.id === to && r.toKind === toKind);
  if (!target) throw new Error('지금 편지를 보낼 수 있는 받는 이가 아니야.');
  if (target.awaitingReply) throw new Error(`${target.name}의 답장이 오기 전에는 한 통 더 보낼 수 없어.`);
  if (noReply && (extras?.appointment || extras?.apology)) throw new Error('약속과 사과는 답장이 필요해. 답장 금지를 먼저 해제해 줘.');

  const ctx = postalContext(state);
  const isFixed = toKind === 'fixed';
  const cleanExtras = {item: null, appointment: null, apology: false};

  if (isFixed && extras) {
    if (extras.item) {
      const itemId = String(extras.item);
      if ((state.items?.[itemId] || 0) < 1) throw new Error('가방에 동봉할 물건이 없어.');
      const itemObj = itemResolver?.(itemId) || {id: itemId, name: itemId};
      if (!isGiftableMailItem(itemObj)) throw new Error('의뢰품이나 팔 수 없는 기념품은 동봉할 수 없어.');
      cleanExtras.item = {
        id: itemId,
        name: itemObj.name || itemId,
        ...(itemObj.category ? {category: itemObj.category} : {}),
        ...(itemObj.categoryId ? {categoryId: itemObj.categoryId} : {}),
        ...(itemObj.subcategory ? {subcategory: itemObj.subcategory} : {}),
        ...(Number.isFinite(itemObj.price) ? {price: itemObj.price} : {}),
        ...(Number.isInteger(itemObj.giftBonus) ? {giftBonus: itemObj.giftBonus} : {}),
        ...(itemObj.tasteTag ? {tasteTag: itemObj.tasteTag} : {}),
        ...(itemObj.giftKind ? {giftKind: itemObj.giftKind} : {}),
        ...(itemObj.bypassDailyCap ? {bypassDailyCap: true} : {}),
      };
    }
    if (extras.appointment) {
      const {place, day, slot} = extras.appointment;
      const validPlaces = eligibleAppointmentPlaces(state, to);
      if (!validPlaces.some(p => p.id === place)) throw new Error('약속 장소로 고를 수 없는 곳이야.');
      const curDay = adventureDay(state.clock);
      if (!Number.isSafeInteger(day) || day < curDay + MAIL_LIMITS.appointmentMinDays || day > curDay + MAIL_LIMITS.appointmentMaxDays) {
        throw new Error('약속 날짜는 이틀 뒤부터 열나흘 뒤 사이로 골라 줘.');
      }
      if (!MAIL_SLOTS.some(s => s.id === slot)) throw new Error('약속 시간대를 확인해 줘.');
      const hasExisting = mail.appointments.some(a => a.with === to && (a.status === 'proposed' || a.status === 'confirmed'));
      if (hasExisting) throw new Error(`${to}과는 이미 잡힌 약속이 있어.`);
      const calendarDay = calendarDayIndex(state.clock) + (day - curDay);
      cleanExtras.appointment = {place, day, calendarDay, slot};
    }
    if (extras.apology) cleanExtras.apology = true;
  }

  const useExpress = Boolean(express);

  const id = deterministicMailId(state.id, to, `out:${state.clock.elapsedMinutes}:${mail.outbox.length}`, mail.outbox.length);
  const deliv = computeDelivery(state, {to, toKind, express: useExpress, hand, stationery});
  if (useExpress && !deliv.service.available) throw new Error(deliv.service.reason);
  const letter = {id, to, toKind, text:body, extras:cleanExtras, stationery:mailStationeryId(stationery),
    stationeryFee:deliv.stationeryFee, ...(noReply ? {noReply:true} : {}), replyScheduled:false};

  if (!hand && !ctx.canSend) {
    // 탑 안(예외 거점 외) 또는 약속의 땅: 부칠 편지로 보관
    const draft = {
      ...letter,
      sentAt: null, arriveAt: null, express: useExpress,
      status: 'draft', fromPlace: state.place, fee: deliv.fee,
    };
    mail.outbox.unshift(draft);
    state.field.revision++;
    addMailLog(state, `부칠 편지 보관 · ${to}에게 쓸 편지를 편지 가방에 넣어 두었다.`, {id, action: 'draft', to, toKind});
    return {entry: draft, sent: false};
  }

  sendPreparedLetter(state, mail, letter, deliv, itemResolver);
  return {entry:letter, sent:true};
}

export function dispatchDraftMail(state, outboxId, itemResolver = null, {hand = false} = {}) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 마친 뒤 편지를 부칠 수 있어.');
  if (combatEngaged(state)) throw new Error('교전 중에는 편지를 부칠 수 없어.');
  const ctx = postalContext(state);
  if (!hand && !ctx.canSend) throw new Error(ctx.ruleText);
  const mail = mailState(state);
  const entry = mail.outbox.find(o => o.id === outboxId && o.status === 'draft');
  if (!entry) throw new Error('보관된 편지를 찾을 수 없어.');
  if (!hand && entry.toKind === 'fixed' && excludedMailCompanions(state, characterAffinities(state)).has(entry.to)) {
    throw new Error('동행 중에는 연인·약혼자·배우자에게만 편지를 부칠 수 있어.');
  }
  if (mail.outbox.some(o => o.to === entry.to && awaitingMailReply(o))) {
    throw new Error(entry.to + '의 답장이 오기 전에는 한 통 더 보낼 수 없어.');
  }
  const deliv = computeDelivery(state, hand ? {...entry, hand:true, express:false} : entry);
  if (deliv.express && !deliv.service.available) throw new Error(deliv.service.reason);
  return sendPreparedLetter(state, mail, entry, deliv, itemResolver);
}

function sendPreparedLetter(state, mail, entry, deliv, itemResolver) {
  const draft = entry.status === 'draft';
  const hand = deliv.handDelivered;
  if (sentCountToday(state) >= MAIL_LIMITS.maxDailySend) {
    throw new Error(`하루에 보낼 수 있는 편지 한도(${MAIL_LIMITS.maxDailySend}통)를 모두 채웠어.`);
  }
  if ((state.field.coins || 0) < deliv.fee) {
    throw new Error(hand ? '고급 편지지 값 ' + deliv.fee + '닢이 부족해.' : `우편 삯(동화 ${deliv.fee}닢)이 부족해.`);
  }
  if (entry.extras?.item) {
    const itemId = entry.extras.item.id;
    if ((state.items?.[itemId] || 0) < 1) throw new Error(`동봉할 물건(${entry.extras.item.name})이 가방에 없어.`);
    const itemObj = (draft && itemResolver?.(itemId)) || entry.extras.item;
    if (!isGiftableMailItem(itemObj)) throw new Error('동봉할 수 없는 물건이야.');
    if (hand) {
      const reason = giftBlockForTarget(state, itemObj, entry.to);
      if (reason) throw new Error(reason);
    }
    state.items[itemId] -= 1;
    if (state.items[itemId] <= 0) delete state.items[itemId];
  }
  state.field.coins -= deliv.fee;
  const now = state.clock.elapsedMinutes;
  entry.express = deliv.express;
  if (hand) entry.handDelivered = true;
  if (entry.express) entry.courier = deliv.service.courier;
  entry.sentAt = now;
  entry.arriveAt = deliv.arriveAt;
  entry.fromPlace = state.place;
  entry.fee = deliv.fee;
  entry.stationeryFee = deliv.stationeryFee;
  entry.status = 'transit';
  if (draft) {
    const draftIdx = mail.outbox.indexOf(entry);
    if (draftIdx > 0) {
      mail.outbox.splice(draftIdx, 1);
      mail.outbox.unshift(entry);
    }
  } else {
    mail.outbox.unshift(entry);
  }
  state.field.revision++;
  const message = hand
    ? `편지 전달 · ${entry.to}에게 편지를 손으로 전했다${deliv.fee ? ' (고급 편지지 ' + deliv.fee + '닢)' : ''}.`
    : `${draft ? '보관 편지' : '편지'} 부침 · ${entry.to}에게 ${entry.express ? deliv.service.label + '으로 ' : ''}편지를 부쳤다 (${postalContext(state).outpostName} · 삯 ${deliv.fee}닢 · ${deliv.etaLabel} 도착 예정).`;
  addMailLog(state, message, {id:entry.id, action:'send', to:entry.to, toKind:entry.toKind, express:entry.express,
    ...(hand ? {handDelivered:true} : {})});
  // 시계를 진행하거나 다른 우편·사건을 발생시키지 않고 이 한 통만 즉시 정산한다.
  if (hand) processOutboxDeliveries(state, now, itemResolver, entry);
  return entry;
}

export function deleteDraftMail(state, outboxId) {
  const mail = mailState(state);
  const idx = mail.outbox.findIndex(o => o.id === outboxId && o.status === 'draft');
  if (idx < 0) return false;
  mail.outbox.splice(idx, 1);
  state.field.revision++;
  return true;
}

// ------------------------------------------------------------------ 수신 · 답장 · 안부 · 계기 · 주민 · 기관 동기화

function pushInboxOnce(state, entry, affinities) {
  const mail = mailState(state);
  if (mail.inbox.some(m => m.id === entry.id)) return false;
  // 개봉 전에 파티가 바뀌어도 편지를 보낼 당시의 상황을 기억한다.
  if (entry.fromKind === 'fixed' && travellingParty(state).includes(entry.from)) {
    entry.travellingTogether = true;
    entry.fromPlaceId = state.place;
    entry.fromPlace = (placeById[state.place]?.name || state.place) + ' · 동행 중';
  }
  // 발신 시 고른 종이와 발신인이 부담한 값은 열람·다시 쓰기 때 바꾸지 않는다.
  if (entry.fromKind === 'fixed' || entry.fromKind === 'special') {
    entry.stationery = mailStationeryId(chooseMailStationery(state, entry, affinities));
    entry.stationeryFee = stationeryCost(entry.stationery);
  }
  mail.inbox.unshift(entry);
  return true;
}

function npcBusyUntil(state, name) {
  const sched = state?.career?.npcActivities?.scheduled || [];
  let maxEnd = 0;
  for (const goal of sched) {
    if (Array.isArray(goal.names) && goal.names.includes(name) && Number.isFinite(goal.finishAt)) {
      maxEnd = Math.max(maxEnd, goal.finishAt);
    }
  }
  return maxEnd;
}

function decideAppointmentAcceptance(to, appt, trust) {
  if (FLOOR38_CAST.includes(to)) {
    return appt.place === 'tower38' && trust >= 30;
  }
  const cast = CAST_BY_NAME.get(to);
  const isHaunt = Boolean(cast?.haunts?.includes(appt.place) || cast?.hometown?.place === appt.place || fixedMailProfile(to)?.receivePlace === appt.place);
  return trust >= (isHaunt ? 30 : 60);
}

export function appointmentCalendarDay(clock, appt) {
  if (!clock || !appt) return 0;
  if (Number.isSafeInteger(appt.calendarDay)) return appt.calendarDay;
  const day = Number.isFinite(appt.day) ? appt.day : adventureDay(clock);
  return calendarDayIndex(clock) + (day - adventureDay(clock));
}

export function formatDayLabel(state, dayIndex) {
  if (!state?.clock || !Number.isFinite(dayIndex)) return '';
  const d = calendarDateForAdventureDay(state.clock, dayIndex);
  return `${d.month}월 ${d.dayOfMonth}일`;
}

export function formatAppointmentDay(state, appt) {
  if (!state?.clock || !appt) return '';
  const d = calendarDateAt(state.clock, appointmentCalendarDay(state.clock, appt));
  return `${d.month}월 ${d.dayOfMonth}일`;
}

function processOutboxDeliveries(state, now, itemResolver, justSent = null) {
  const mail = mailState(state);
  const affinities = characterAffinities(state);

  for (const out of justSent ? [justSent] : mail.outbox) {
    if (out.status !== 'transit' || out.arriveAt === null || out.arriveAt > now) continue;

    // 1) 동봉 선물 도착 시 선물 규칙 정산 (고정 인물만)
    let giftSummary = '';
    if (out.toKind === 'fixed' && out.extras?.item && !out.giftSettled) {
      out.giftSettled = true;
      const itemObj = {...out.extras.item, ...(itemResolver?.(out.extras.item.id) || {})};
      const basePoints = giftBonusForItem(itemObj) || 2;
      const block = giftBlockForTarget(state, itemObj, out.to);
      if (!block) {
        const res = resolveGiftPresentation(state, itemObj, out.to, basePoints);
        const reaction = res.extra?.giftAction?.reaction || 'neutral';
        const reactionText = reaction === 'love' ? '매우 기뻐함'
          : reaction === 'like' ? '좋아함'
          : reaction === 'dislike' ? '별로 좋아하지 않음'
          : '선물 정산';
        giftSummary = `동봉한 ${itemObj.name}을(를) 받았다 (${reactionText})`;
        addMailLog(
          state,
          `편지 동봉 선물 · ${out.to}에게 ${itemObj.name}이(가) 닿았다 (${reactionText}).`,
          {id: out.id, action: 'gift', to: out.to},
          res.extra || {}
        );
      } else {
        giftSummary = `동봉한 ${itemObj.name}을(를) 받았다`;
      }
    }

    // 2) 신뢰가 없는 구버전의 적대 수치(-60 이하)만 반송한다.
    const isFixed = out.toKind === 'fixed';
    const aff = isFixed ? affinities.get(out.to) : null;
    const trust = relationshipValue(aff);
    if (isFixed && trust <= -60) {
      out.status = 'returned';
      out.returnedReason = '받지 않음 (신뢰 −60 이하 · 뜯지 않은 채 돌아옴)';
      addMailLog(state, `편지 반송 · ${out.to}에게 보낸 편지가 「받지 않음」 표식과 함께 돌아왔다.`, {id: out.id, action: 'return', to: out.to});
      continue;
    }

    out.status = 'delivered';
    // 답장 금지 편지도 본문과 동봉품은 전달하되 답장과 답례는 예약하지 않는다.
    if (out.noReply || out.replyScheduled) continue;
    out.replyScheduled = true;

    // 3) 답장 생성 예약
    const prof = isFixed ? fixedMailProfile(out.to) : towerNpcMailProfile(out.to);
    const tier = isFixed ? mailTierRules(aff) : {replyMult: 1, tone: '친근'};
    const baseHours = prof?.replyHours || 8;
    const writeMinutes = Math.max(60, Math.round(baseHours * 60 * tier.replyMult));
    const busyUntil = isFixed ? npcBusyUntil(state, out.to) : 0;
    const replySentAt = Math.max(out.arriveAt, busyUntil) + writeMinutes;
    const returnDuration = out.handDelivered ? 0 : out.express ? MAIL_LIMITS.expressMinutes : Math.max(MAIL_LIMITS.minDeliveryMinutes, (out.arriveAt - out.sentAt));
    const replyArriveAt = replySentAt + returnDuration;

    const must = [];
    if (giftSummary) must.push(giftSummary);
    if (out.extras?.apology) must.push('등반자의 사과를 받았다');
    if (!isFixed && prof?.nextFloorHint) must.push(prof.nextFloorHint);

    let replyAppt = null;
    if (isFixed && out.extras?.appointment) {
      const accepted = decideAppointmentAcceptance(out.to, out.extras.appointment, trust);
      const dayText = formatAppointmentDay(state, out.extras.appointment);
      const placeName = placeById[out.extras.appointment.place]?.name || out.extras.appointment.place;
      if (accepted) {
        let finalDay = out.extras.appointment.day;
        let finalCalDay = appointmentCalendarDay(state.clock, out.extras.appointment);
        if (busyUntil > out.arriveAt && adventureDay(state.clock, busyUntil) >= finalDay) {
          const pushedDay = Math.min(adventureDay(state.clock) + 14, adventureDay(state.clock, busyUntil) + 1);
          finalCalDay += pushedDay - finalDay;
          finalDay = pushedDay;
          must.push(`독립 활동 때문에 약속을 ${formatAppointmentDay(state, {day: finalDay, calendarDay: finalCalDay})} ${out.extras.appointment.slot} · ${placeName}으로 미루어 수락했다`);
        } else {
          must.push(`${dayText} ${out.extras.appointment.slot} ${placeName}에서 만나자는 약속을 수락했다`);
        }
        replyAppt = {
          id: `appt-${hash32(state.id + '|' + out.id).toString(16)}`,
          with: out.to,
          place: out.extras.appointment.place,
          day: finalDay,
          calendarDay: finalCalDay,
          slot: out.extras.appointment.slot,
          status: 'confirmed',
        };
      } else {
        must.push(`${dayText} ${out.extras.appointment.slot} ${placeName} 약속은 사정상 어렵다고 정중히 거절했다`);
      }
    }

    // 선물 답례 1회 (고정 인물, 동봉 선물을 처음 받았을 때)
    let enclosed = null;
    const giftReturnKey = `gift_return:${out.to}`;
    if (isFixed && out.extras?.item && !mail.meta.seededTriggers.includes(giftReturnKey) && trust >= 10) {
      mail.meta.seededTriggers.push(giftReturnKey);
      const specId = TOWN_SPECIALTY_GIFT_BY_PLACE[prof.receivePlace] || 'item.gift.wildflower';
      enclosed = {id: specId, reason: '선물 답례'};
    }

    const fromPlaceId = isFixed ? prof.receivePlace : (TOWER_NPC_BY_NAME.get(out.to)?.floors || '탑 안');
    const fromPlaceLabel = fromPlaceId === 'tower38' ? '38층 붉은 갓 장터'
      : fromPlaceId === 'canaan_board' ? '가나안 비밀 연락함'
      : (placeById[fromPlaceId]?.name ? `${placeById[fromPlaceId].name} · ${outpostForPlace(fromPlaceId).name}` : fromPlaceId);

    const replyId = deterministicMailId(state.id, out.to, `reply:${out.id}`, 0);
    pushInboxOnce(state, {
      id: replyId,
      kind: 'reply',
      from: out.to,
      fromKind: out.toKind,
      fromPlace: fromPlaceLabel,
      cause: `reply:${out.id}`,
      sentAt: replySentAt,
      arriveAt: replyArriveAt,
      must,
      enclosed,
      appointment: replyAppt,
      openedAt: null,
      envelopeDesc: prof?.envelope || '단정하게 접힌 답장 봉투다.',
      replyToOutboxId: out.id,
      apologyReply: Boolean(out.extras?.apology),
      tone: tier.tone,
      express: out.express,
      ...(out.courier ? {courier: out.courier} : {}),
    }, affinities);
  }

  if (justSent) return;
  // 답장을 쓴 뒤에도 곁에 있으면 우편 거점이 없어도 직접 받는다.
  let present;
  for (const out of mail.outbox) {
    if (out.status === 'delivered' && !out.noReply) {
      const reply = mail.inbox.find(m => m.replyToOutboxId === out.id && m.arriveAt <= now);
      if (reply) {
        if (out.handDelivered && (present ??= presentRecipients(state)).has(out.to)) {
          reply.handDelivered = true;
          reply.travellingTogether = travellingParty(state).includes(out.to);
          reply.fromPlaceId = state.place;
          reply.fromPlace = (placeById[state.place]?.name || state.place) + ' · 손으로 전달';
        }
        out.status = 'replied';
      }
    }
  }
}

function triggerLettersToday(state, today) {
  const mail = mailState(state);
  return mail.inbox.filter(m => m.kind === 'event' && adventureDay(state.clock, m.sentAt) === today).length;
}

function processTriggerLetters(state, now, today) {
  const mail = mailState(state);
  if (triggerLettersToday(state, today) >= 1) return;
  const affinities = characterAffinities(state);
  const roster = partyRoster(state);
  const excluded = excludedMailCompanions(state, affinities);
  const seenEvents = new Set((state.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));

  const trySendEvent = (key, sender, cause, must, delayMinutes = 180, topicId = null) => {
    if (triggerLettersToday(state, today) >= 1) return false;
    if (!FIXED_SET.has(sender) || excluded.has(sender)) return false;
    if (!markTrigger(mail, key)) return false;
    const prof = fixedMailProfile(sender);
    const placeName = prof.receivePlace === 'tower38' ? '38층 붉은 갓 장터'
      : prof.receivePlace === 'canaan_board' ? '가나안 비밀 연락함'
      : `${placeById[prof.receivePlace]?.name || prof.receivePlace} · ${outpostForPlace(prof.receivePlace).name}`;
    const id = deterministicMailId(state.id, sender, cause, 0);
    return pushInboxOnce(state, {
      id, kind: 'event', from: sender, fromKind: 'fixed', fromPlace: placeName, cause,
      sentAt: now, arriveAt: now + delayMinutes,
      must, enclosed: null, appointment: null, openedAt: null,
      envelopeDesc: prof.envelope,
      tone: mailTierRules(affinities.get(sender)).tone,
      ...(topicId ? {topicId} : {}),
    }, affinities);
  };

  const trustOf = name => relationshipValue(affinities.get(name));
  const byTrust = (a, b) => trustOf(b) - trustOf(a);

  // 1) 구역 보스 격퇴 → 신뢰 30 이상인 인물 중 가장 신뢰가 높은 사람
  for (const fl of state.tower?.clearedFloors || []) {
    const zone = BOSS_FLOOR_TO_ZONE.get(fl);
    if (!zone) continue;
    const key = `boss:${zone}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    const floorObj = FLOOR_BY_NUM.get(fl);
    const candidates = ALL_FIXED_MAIL_NAMES
      .filter(n => roster.known.includes(n) && !excluded.has(n) && trustOf(n) >= 30)
      .sort(byTrust);
    if (candidates.length) {
      if (trySendEvent(key, candidates[0], key, [`길드 게시로 ${floorObj?.zoneName || zone} ${fl}층 보스를 넘었다는 소식을 들었다`], 240)) return;
    }
  }

  // 2) 위기 철수로 구조됨 → 연인 또는 신뢰 90 이상
  const rescueLine = (state.log || []).findLast(l => l.combatTactic?.crisis);
  if (rescueLine && !mail.meta.seededTriggers.includes(`rescue:${rescueLine.id}`)) {
    const close = ALL_FIXED_MAIL_NAMES
      .filter(n => roster.known.includes(n) && !excluded.has(n) && (trustOf(n) >= 90 || isRomanticStage(affinities.get(n)?.confirmed)))
      .sort(byTrust);
    if (close.length) {
      if (trySendEvent(`rescue:${rescueLine.id}`, close[0], `rescue:${rescueLine.id}`, ['구난소 종 소식을 듣고 위기 철수로 구조됐다는 소식을 들었다'], DAY_MINUTES)) return;
    }
  }

  // 3) 고향 마을 고유 사건 해결 → 그 마을이 고향인 인물 (만난 적 있음)
  for (const cast of castCanon) {
    const home = cast.hometown?.place;
    if (!home || !roster.known.includes(cast.name) || excluded.has(cast.name)) continue;
    const profRes = RESIDENT_MAIL_PROFILES[home];
    if (!profRes) continue;
    const solved = profRes.triggerEvents.find(ev => seenEvents.has(ev));
    if (!solved) continue;
    const key = `home_event:${cast.name}:${home}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    if (trySendEvent(key, cast.name, key, [`고향 ${profRes.placeName}에서 등반자 이름을 들었다`], 360)) return;
  }

  // 4) 갈등(모욕·배신) 기록 3일 뒤, 구버전 반송 대상은 제외
  for (const line of state.log || []) {
    if (line.role !== 'system' || !['insult', 'betrayal'].includes(line.affinityEvent) || !line.person) continue;
    const key = `conflict:${line.person}:${line.id}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    if (trustOf(line.person) <= -60 || excluded.has(line.person)) continue;
    if (trySendEvent(key, line.person, key, ['둘 사이에 갈등이 있었다. 먼저 손을 내밀지 따질지는 인물의 성격대로 쓴다'], 3 * DAY_MINUTES)) return;
  }

  // 5) 그리 친하지 않아도 최근에 만나 커다란 서사(여러 턴의 깊은 장면·큰 사건)를 함께 겪은 인물
  const presentNow = new Set([state.encounter, ...(state.scenePeople || []), ...travellingParty(state)].filter(Boolean));
  const storyCandidates = [];
  for (const name of ALL_FIXED_MAIL_NAMES) {
    if (!roster.known.includes(name) || presentNow.has(name)) continue;
    const trust = trustOf(name);
    if (trust <= -60) continue;
    const story = recentBigStoryFor(state, name);
    if (!story) continue;
    const key = `story:${name}:${story.endTurn}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    const recentStoryMail = mail.inbox.find(m => m.from === name && typeof m.cause === 'string' && m.cause.startsWith(`story:${name}:`));
    if (recentStoryMail) {
      const prevTurn = Number(recentStoryMail.cause.split(':')[2] || 0);
      const prevDay = adventureDay(state.clock, recentStoryMail.sentAt);
      if (Math.abs(story.endTurn - prevTurn) < 8 || (today - prevDay) < 5) continue;
    }
    storyCandidates.push({name, trust, story, key});
  }
  storyCandidates.sort((a, b) => (b.story.endTurn - a.story.endTurn) || (b.story.turnCount - a.story.turnCount));
  for (const cand of storyCandidates) {
    const must = cand.trust < 30
      ? [
          '아직 아주 가까운 사이는 아니지만, 최근 함께 겪은 큰 일이 계속 마음에 남아 먼저 편지를 보낸다',
          '최근 함께 겪은 그 사건이나 대화에서 남은 여운, 뒤늦게 전하고 싶은 말이나 궁금한 점 한 가지를 적는다',
        ]
      : [
          '최근 함께 겪은 큰 일의 여운이 남아 먼저 편지를 보낸다',
          '그 일 이후의 생각이나 정리된 마음, 그리고 등반자에게 묻고 싶은 말을 적는다',
        ];
    if (trySendEvent(cand.key, cand.name, cand.key, must, 360, 'recent_story')) return;
  }
}

// 등반자에게서 고양이·강아지를 입양한 집(고정 인물 또는 바깥 주민)에서 아이의 적응·성장 근황이나 질문을 보낸다.
function processPetAdoptionLetters(state, now, today) {
  const homes = state?.tower?.cats?.homes;
  if (!Array.isArray(homes) || !homes.length) return;
  const mail = mailState(state);
  const freq = MAIL_FREQUENCIES[mail.settings.frequency] || MAIL_FREQUENCIES['보통'];
  const petLettersToday = mail.inbox.filter(m =>
    (m.topicId === 'pet_settle' || m.topicId === 'pet_update') && adventureDay(state.clock, m.sentAt) === today
  ).length;
  if (petLettersToday >= 1) return;

  const affinities = characterAffinities(state);
  const excluded = excludedMailCompanions(state, affinities);
  const owners = [...new Set(homes.map(r => r?.recipient?.name).filter(Boolean))];
  const unopenedPetUpdates = mail.inbox.filter(m => m.topicId === 'pet_update' && m.openedAt === null).length;

  for (const owner of owners) {
    const isFixed = FIXED_SET.has(owner);
    const aff = isFixed ? affinities.get(owner) : null;
    if (isFixed) {
      if (excluded.has(owner) || relationshipValue(aff) <= -60) continue;
    }
    const lastFromOwner = mail.inbox.find(m => m.from === owner);
    if (lastFromOwner) {
      const daysSinceLast = today - adventureDay(state.clock, lastFromOwner.sentAt);
      if (daysSinceLast < (isFixed ? 3 : 5)) continue;
    }

    const pets = adoptedPetsFor(state, owner, now);
    if (!pets.length) continue;

    const sendPetMail = (key, topicId, must, pet) => {
      if (!markTrigger(mail, key)) return false;
      const id = deterministicMailId(state.id, owner, key, 0);
      if (isFixed) {
        const prof = fixedMailProfile(owner);
        const placeName = prof.receivePlace === 'tower38' ? '38층 붉은 갓 장터'
          : prof.receivePlace === 'canaan_board' ? '가나안 비밀 연락함'
          : `${placeById[prof.receivePlace]?.name || prof.receivePlace} · ${outpostForPlace(prof.receivePlace).name}`;
        return pushInboxOnce(state, {
          id,
          kind: 'event',
          from: owner,
          fromKind: 'fixed',
          fromPlace: placeName,
          cause: key,
          sentAt: now,
          arriveAt: now + 240,
          must,
          enclosed: null,
          appointment: null,
          openedAt: null,
          envelopeDesc: prof.envelope,
          tone: mailTierRules(aff).tone,
          topicId,
        }, affinities);
      }
      const placeId = pet.recipient?.place;
      const placeName = (placeId && placeById[placeId]?.name) || '마을';
      return pushInboxOnce(state, {
        id,
        kind: 'resident',
        from: owner,
        fromKind: 'resident',
        fromPlace: placeName,
        cause: key,
        sentAt: now,
        arriveAt: now + 360,
        must,
        enclosed: null,
        appointment: null,
        openedAt: null,
        envelopeDesc: '작은 발자국 얼룩이 살짝 묻어 있는 소박한 편지 봉투다.',
        tone: '소박하고 서툰 감사',
        topicId,
      });
    };

    // 1) 입양 후 2일 이상 지난 아이의 첫 적응 소식
    for (const pet of pets) {
      if (pet.daysTogether < 2) continue;
      const settleKey = `pet_settle:${owner}:${pet.id}`;
      if (mail.meta.seededTriggers.includes(settleKey)) continue;
      const coatPart = pet.coat ? `${pet.coat} · ` : '';
      const must = [
        `등반자에게서 입양한 ${pet.species} 「${pet.name}」(${coatPart}${pet.growthStage})가 새 집에 어떻게 적응하고 있는지 근황을 전한다`,
        `${pet.name}을(를) 돌보며 겪은 귀여운 일화 하나와, 먹이·습관·돌봄에 관해 등반자에게 묻고 싶은 질문 하나를 적는다`,
      ];
      if (sendPetMail(settleKey, 'pet_settle', must, pet)) return;
    }

    // 2) 일반 안부 편지가 오지 않는 집(친밀도가 낮은 고정 인물·바깥 입양 가정)의 주기적 성장·근황 소식
    const receivesRegularGreeting = isFixed && mailTierRules(aff).sendsGreeting;
    if (!receivesRegularGreeting && freq.dailyCap > 0 && unopenedPetUpdates < 2) {
      for (const pet of pets) {
        const cycle = Math.floor(pet.daysTogether / 10);
        if (cycle < 1) continue;
        const updateKey = `pet_update:${owner}:${pet.id}:${cycle}`;
        if (mail.meta.seededTriggers.includes(updateKey)) continue;
        const angle = cycle + hash32(`${owner}|${pet.id}`);
        const must = [petTopicPrompt(pet, angle)];
        if (sendPetMail(updateKey, 'pet_update', must, pet)) return;
      }
    }
  }
}

function processResidentLetters(state, now) {
  const mail = mailState(state);
  const seenEvents = new Set((state.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));
  for (const [placeId, prof] of Object.entries(RESIDENT_MAIL_PROFILES)) {
    const key = `resident:${placeId}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    const solved = prof.triggerEvents.find(ev => seenEvents.has(ev));
    if (!solved) continue;
    markTrigger(mail, key);
    const id = deterministicMailId(state.id, prof.sender, key, 0);
    pushInboxOnce(state, {
      id,
      kind: 'resident',
      from: prof.sender,
      fromKind: 'resident',
      fromPlace: prof.placeName,
      cause: key,
      sentAt: now,
      arriveAt: now + 360,
      must: [`${prof.placeName}의 사건(${solved})을 끝까지 도와주어 감사하다`, prof.custom],
      enclosed: null,
      appointment: null,
      openedAt: null,
      envelopeDesc: prof.envelope,
      tone: '소박하고 서툰 감사',
    });
  }
}

// 길드 구조로 데려온 사람의 서툰 감사 편지. 구조 한 건에 한 통, 인계 사흘 뒤에 닿는다.
function processGuildRescueLetters(state, now) {
  const mail = mailState(state);
  for (const letter of guildRescueLetters(state)) {
    const key = `guild-rescue:${letter.id}`;
    if (mail.meta.seededTriggers.includes(key)) continue;
    const arriveAt = letter.minute + 3 * 1440;
    const sentAt = Math.min(now, letter.minute + 2 * 1440);
    markTrigger(mail, key);
    pushInboxOnce(state, {
      id: deterministicMailId(state.id, letter.sender, key, 0),
      kind: 'resident',
      from: letter.sender,
      fromKind: 'resident',
      fromPlace: letter.placeName,
      cause: key,
      sentAt,
      arriveAt: Math.max(arriveAt, sentAt + 60),
      must: letter.must,
      enclosed: null,
      appointment: null,
      openedAt: null,
      envelopeDesc: '귀퉁이가 접힌 누런 종이 봉투. 길드 지부 주소 위에 이름이 두 번 고쳐 적혀 있다.',
      tone: '소박하고 서툰 감사',
    });
  }
}

function processTowerNpcCelebrations(state, now) {
  const mail = mailState(state);
  const cleared = new Set(state.tower?.clearedFloors || []);
  for (const npc of towerNpcs) {
    if (!hasMetTowerNpc(state, npc.name)) continue;
    const prof = towerNpcMailProfile(npc.name);
    for (const [minFl, maxFl] of npc.floorRanges) {
      for (const [bossFl, zone] of BOSS_FLOOR_TO_ZONE.entries()) {
        if (bossFl < minFl || bossFl > maxFl || !cleared.has(bossFl)) continue;
        const key = `special_clear:${npc.name}:${zone}`;
        if (mail.meta.seededTriggers.includes(key)) continue;
        // 인물당 구역 완주 축하 1회
        if (mail.inbox.some(m => m.from === npc.name && m.kind === 'event')) continue;
        markTrigger(mail, key);
        const floorObj = FLOOR_BY_NUM.get(bossFl);
        const id = deterministicMailId(state.id, npc.name, key, 0);
        pushInboxOnce(state, {
          id,
          kind: 'event',
          from: npc.name,
          fromKind: 'special',
          fromPlace: npc.floors,
          cause: key,
          sentAt: now,
          arriveAt: now + (minFl >= 101 ? MAIL_LIMITS.topFloorMinutes : MAIL_LIMITS.upperFloorMinutes),
          must: [`${floorObj?.zoneName || zone}(${bossFl}층) 완주를 축하한다`, prof.nextFloorHint],
          enclosed: null,
          appointment: null,
          openedAt: null,
          envelopeDesc: prof.envelope,
          tone: '반가움',
        });
        break;
      }
    }
  }
}

function processInstitutionMail(state, now) {
  const mail = mailState(state);
  if (!mail.settings.institutions) return;
  const affinities = characterAffinities(state);
  const playerName = state.player?.name || '등반자';
  const dateText = formatDayLabel(state, adventureDay(state.clock, now));

  const context = {slotId:state.id, playerName, now, dateText};
  const pushInst = (...args) => postInstitutionMail(mail, context, ...args);

  // 1) 0층 길드 서기 — 구역 완주
  for (const fl of state.tower?.clearedFloors || []) {
    const zone = BOSS_FLOOR_TO_ZONE.get(fl);
    if (!zone) continue;
    const floorObj = FLOOR_BY_NUM.get(fl);
    pushInst(
      'guild_clerk',
      `inst:guild_clerk:${zone}`,
      `${floorObj?.zoneName || zone} (${fl}층) 구역 완주 등재 축하`,
      [`귀환 장부에 ${floorObj?.zoneName || zone} ${fl}층 완주 기록이 등재되었다`]
    );
  }

  // 2) 종루와 구난소 (첫 구조 서한 1회) & 0층 길드 회계 (구조비 통지)
  const crisisLines = (state.log || []).filter(l => l.combatTactic?.crisis);
  if (crisisLines.length > 0) {
    pushInst(
      'rescue',
      'inst:rescue:first',
      '위기 철수 구조 확인 및 안부 서한',
      ['첫 위기 철수 구조가 무사히 마쳐졌다. 다음 원정 전 장비를 점검하길 권한다']
    );
    const lastCrisis = crisisLines.at(-1);
    pushInst(
      'guild_acct',
      `inst:guild_acct:${lastCrisis.id}`,
      '위기 철수 구조비 정산 내역 통지',
      ['구조비 정산 완료'],
      [
        `${dateText} 원정 위기 철수 시 집행된 구난소 구조비 정산 내역을 통지합니다.`,
        '· 집행 구분: 0층 길드 구난소 구조비 (정산 완료 · 추가 납부 없음)',
      ]
    );
  }

  // 3) 주민회 위새봄 — 종루 소식 결말 참여
  for (const line of state.log || []) {
    if (line.role === 'system' && line.worldEvent?.resolved) {
      const bonus = relationshipValue(affinities.get('위새봄')) >= 30 ? '여백(추신)에 사담 한 줄을 붙인다' : '';
      pushInst(
        'council',
        `world:${line.worldEvent.id}`,
        `종루 소식 「${line.worldEvent.title || line.worldEvent.id}」 결말 등재 확인`,
        [`종루 소식 결말에 참여해 주어 감사하다`, ...(bonus ? [bonus] : [])]
      );
      if (isHomeCity(state, line.place) && !line.worldEvent.late) {
        const home = homeCitySpec(state);
        pushInst(
          'council',
          `home-world:${line.worldEvent.id}`,
          `${home.cityName} 이웃 감사 인사 — 「${line.worldEvent.title || line.worldEvent.id}」`,
          [`자기 주거 도시(${home.cityName})의 일에 앞장서 주어 이웃들이 감사 인사를 전한다`],
          [
            `${homeDwellingName(state, home)}에 사시는 ${playerName} 님께, 우리 ${home.cityName}의 일(「${line.worldEvent.title || line.worldEvent.id}」)에 발 벗고 나서 주셔서 이웃들을 대표해 깊이 감사드립니다.`,
            '동네 일이 무사히 매듭지어져 골목 모두가 한숨 놓았습니다. 다음에 거처로 돌아오실 때 따뜻한 차라도 꼭 한 잔 나누고 싶습니다.',
          ]
        );
      }
    }
  }

  // 4) 상단과 운송 조합 — 의뢰 5·20·50회 감사장 통지
  const claimedQuests = Object.values(state.field?.quests || {}).filter(q => q?.status === 'claimed').length;
  for (const count of [5, 20, 50]) {
    if (claimedQuests >= count) {
      pushInst(
        'caravan',
        `inst:caravan:${count}`,
        `의뢰 누적 ${count}회 달성 감사장`,
        [`누적 ${count}회 달성 감사`],
        [
          `상단과 운송 조합을 대표하여 등반자 ${playerName} 님의 의뢰 ${count}회 완수에 깊이 감사드립니다.`,
          `앞으로도 탑 안팎의 물자와 소식이 안전히 오가길 기원합니다.`,
        ]
      );
    }
  }

  // 5) 백종 수도회 — 눈마루 고유 사건 완료
  const seenEvents = new Set((state.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));
  if (seenEvents.has('saint-record')) {
    pushInst(
      'abbey',
      'inst:abbey:snowcrest',
      '눈마루 대성당 기록 확인에 대한 감사 서한',
      ['눈마루의 고유 사건을 끝까지 살펴 주어 백종 수도회를 대표해 감사한다']
    );
  }

  // 6) 가나안 회람 — 약속의 땅 성소를 연 등반자만 (비밀 단계 준수)
  if (canaanUnlocked(state)) {
    const stage = canaanSecretStage(state);
    pushInst(
      'canaan',
      `inst:canaan:${stage}`,
      `가나안 성소 밀서 (${stage}단계)`,
      [`가나안의 열린 단계(${stage}/5) 범위 안에서 예배당 지하 성소 「약속의 땅」의 동향을 전한다`]
    );
  }

  // 7) 뒤뜰 관리인 통지 — 뒤뜰이 열려 있고 7일 이상 비웠을 때
  const yard = state.tower?.yard;
  if (yard && state.tower?.clearedFloors?.includes(10)) {
    const lastYardDay = Math.max(0, yard.fetchDay ?? 0, ...(yard.plots || []).map(p => p.wet ?? 0));
    const curDay = backyardDay(state.clock);
    if (curDay - lastYardDay >= 7 && (yard.plots || []).some(p => p.seed)) {
      pushInst(
        'yard_keeper',
        `inst:yard_keeper:${Math.floor(curDay / 7)}`,
        '0층 뒤뜰 작물·고양이 방 근황 쪽지',
        ['뒤뜰을 7일 넘게 비움'],
        [
          '등반자님께서 일주일 넘게 바쁘신 듯하여 뒤뜰 관리인이 대신 안부 쪽지를 남깁니다.',
          '작물은 시들지 않고 그대로 자라고 있으며, 고양이들도 둥지 방에서 잘 지내고 있습니다. 편하실 때 0층 뒤뜰이나 마을에서 들러 주세요.',
        ]
      );
    }
  }
}

function processGreetingLetters(state, now, today) {
  const mail = mailState(state);
  const freq = MAIL_FREQUENCIES[mail.settings.frequency] || MAIL_FREQUENCIES['보통'];
  const separateLovers = mail.settings.loverGreetingDays > 0;
  if (!separateLovers && freq.dailyCap <= 0) return;

  // 직접 정한 연인 주기도 미개봉 안부 한도는 공유한다.
  const unopenedGreetings = mail.inbox.filter(m => m.kind === 'greeting' && m.openedAt == null).length;
  if (unopenedGreetings >= MAIL_LIMITS.maxUnopenedGreetings) return;

  // 별도 주기로 보낸 편지는 일반 안부의 발송 한도를 쓰지 않는다. 이후 설정을 바꿔도 발송 당시 기준을 유지한다.
  const recentWindowCount = mail.inbox.filter(m =>
    m.kind === 'greeting' && !m.loverSchedule && (today - adventureDay(state.clock, m.sentAt)) < freq.capDays
  ).length;
  let regularLeft = freq.dailyCap - recentWindowCount;
  if (!separateLovers && regularLeft <= 0) return;

  const roster = partyRoster(state);
  const affinities = characterAffinities(state);
  const excluded = excludedMailCompanions(state, affinities);

  const candidates = [];
  for (const name of ALL_FIXED_MAIL_NAMES) {
    if (!roster.known.includes(name) || excluded.has(name)) continue;
    const aff = affinities.get(name);
    const tier = effectiveGreetingTier(state, name, aff);
    if (!tier.sendsGreeting) continue;
    const rem = greetingDaysRemaining(state, name, tier);
    if (rem === null || rem > 0) continue;
    candidates.push({
      name,
      trust: relationshipValue(aff),
      tier,
      isLover: tier.band === 'lover',
      tie: hash32(`${state.id}|greeting|${today}|${name}`),
    });
  }
  if (!candidates.length) return;

  // 연인 우선, 그다음 신뢰가 높은 사람, 동점이면 슬롯+날짜 고정 해시로 결정
  candidates.sort((a, b) => (Number(b.isLover) - Number(a.isLover)) || (b.trust - a.trust) || (a.tie - b.tie));
  let slots = MAIL_LIMITS.maxUnopenedGreetings - unopenedGreetings;
  for (const chosen of candidates) {
    if (slots <= 0) break;
    const loverSchedule = separateLovers && chosen.isLover;
    if (!loverSchedule && regularLeft <= 0) break;
    if (!loverSchedule) regularLeft--;
    slots--;
    const prof = fixedMailProfile(chosen.name);
    const {tier} = chosen;
    const placeId = prof.receivePlace;
    const placeName = placeId === 'tower38' ? '38층 붉은 갓 장터'
      : placeId === 'canaan_board' ? '가나안 비밀 연락함'
      : `${placeById[placeId]?.name || placeId} · ${outpostForPlace(placeId).name}`;

    // 신뢰 60 이상 첫 안부에 지역 특산품 1회 동봉
    let enclosed = null;
    const specKey = `greeting_spec:${chosen.name}`;
    if (chosen.trust >= 60 && !mail.meta.seededTriggers.includes(specKey)) {
      mail.meta.seededTriggers.push(specKey);
      enclosed = {id: TOWN_SPECIALTY_GIFT_BY_PLACE[placeId] || 'item.gift.wildflower', reason: '지역 특산품'};
    }

    // 신뢰 60 이상이고 진행 중 약속이 없으면 1/2 확률(고정 해시)로 만날 약속 제안
    let proposedAppt = null;
    const hasAppt = mail.appointments.some(a => a.with === chosen.name && (a.status === 'proposed' || a.status === 'confirmed'));
    if (chosen.trust >= 60 && !hasAppt && (chosen.tie % 2 === 0)) {
      const apptPlace = FLOOR38_CAST.includes(chosen.name) ? 'tower38'
        : (placeId === 'canaan_board' ? 'bellgate' : placeId);
      if (Object.hasOwn(placeById, apptPlace)) {
        const slot = MAIL_SLOTS[chosen.tie % MAIL_SLOTS.length].id;
        const offset = 3 + (chosen.tie % 4);
        proposedAppt = {
          id: `appt-${hash32(`${state.id}|prop|${today}|${chosen.name}`).toString(16)}`,
          with: chosen.name,
          place: apptPlace,
          day: today + offset,
          calendarDay: calendarDayIndex(state.clock) + offset,
          slot,
          status: 'proposed',
        };
      }
    }

    const cause = `greeting:${today}`;
    const id = deterministicMailId(state.id, chosen.name, cause, 0);
    const topic = pickProactiveTopic(state, chosen.name, {tone: tier.tone, seed: chosen.tie});
    const must = [topic.prompt];
    if (enclosed) must.push('작은 지역 특산품을 함께 넣었다');
    if (proposedAppt) {
      must.push(`${formatAppointmentDay(state, proposedAppt)} ${proposedAppt.slot}에 ${placeById[proposedAppt.place]?.name || proposedAppt.place}에서 만나자고 청했다`);
    }
    pushInboxOnce(state, {
      id,
      kind: 'greeting',
      ...(loverSchedule ? {loverSchedule: true} : {}),
      from: chosen.name,
      fromKind: 'fixed',
      fromPlace: placeName,
      cause,
      sentAt: now,
      arriveAt: now + 180,
      must,
      enclosed,
      appointment: proposedAppt,
      openedAt: null,
      envelopeDesc: prof.envelope,
      tone: tier.tone,
      topicId: topic.id,
    }, affinities);
  }
}

function processAppointments(state, now, today) {
  const mail = mailState(state);
  const wt = worldTime(state);
  const todayCal = calendarDayIndex(state.clock);
  for (const appt of mail.appointments) {
    if (appt.status !== 'confirmed') continue;
    const slotInfo = MAIL_SLOTS.find(s => s.id === appt.slot) || MAIL_SLOTS[1];
    const apptCal = appointmentCalendarDay(state.clock, appt);
    // 약속 날 + 시간대에 약속 장소에 도착했으면 인물이 반드시 나와 만남이 성사된다.
    if (todayCal === apptCal && state.place === appt.place && wt.hour >= slotInfo.startHour && wt.hour < slotInfo.endHour) {
      appt.status = 'done';
      appt.note = `${formatAppointmentDay(state, appt)} ${appt.slot} 약속한 자리에서 만났다 (신뢰 최대 +2).`;
      if (!state.scenePeople.includes(appt.with) && !state.partyMembers.includes(appt.with)) {
        state.scenePeople.push(appt.with);
      }
      if (!state.encounter) state.encounter = appt.with;
      addMailLog(
        state,
        `약속 만남 · ${placeById[appt.place]?.name || appt.place}에서 약속한 ${appt.with}을(를) 만났다.`,
        {id: appt.id, action: 'appointment-met', with: appt.with},
        {cityEvent: `mail-appt:${appt.id}`, people: [appt.with]}
      );
      continue;
    }
    // 약속 시간대가 지나면 벌칙 없이 「기다리다 간다」 쪽지만 남는다.
    if (todayCal > apptCal || (todayCal === apptCal && wt.hour >= slotInfo.endHour)) {
      appt.status = 'missed';
      appt.note = '거점에 「기다리다 간다」는 쪽지가 남아 있다. (벌칙 없음)';
      addMailLog(
        state,
        `약속 쪽지 · ${appt.with}이(가) ${placeById[appt.place]?.name || appt.place} 거점에 「기다리다 간다」는 쪽지를 남겼다.`,
        {id: appt.id, action: 'appointment-missed', with: appt.with}
      );
    }
  }
}

/**
 * 시간 경과·이동·편지함 열기 시 호출한다. 턴을 쓰지 않으며 결정론적으로 편지와 약속을 정산한다.
 */
export function syncMailState(state, itemResolver = null) {
  if (!state?.field || !state.clock) return false;
  restoreMail(state);
  settleBankInterest(state);
  const mail = state.field.mail;
  const now = state.clock.elapsedMinutes;
  const today = adventureDay(state.clock, now);
  mail.meta.lastSeenDay ??= {};
  for (const person of [state.encounter, ...(state.scenePeople || []), ...(state.partyMembers || [])]) {
    if (person && FIXED_SET.has(person)) {
      mail.meta.lastSeenDay[person] = Math.max(mail.meta.lastSeenDay[person] || 0, today);
    }
  }

  processOutboxDeliveries(state, now, itemResolver);
  processTriggerLetters(state, now, today);
  processResidentLetters(state, now);
  processGuildRescueLetters(state, now);
  processTowerNpcCelebrations(state, now);
  processInstitutionMail(state, now);
  processPetAdoptionLetters(state, now, today);
  processGreetingLetters(state, now, today);
  processAppointments(state, now, today);
  const post = postalContext(state);
  processRandomMail(state, now, today, {outpostName: post.canReceive && !post.inTower ? post.outpostName : '길드 우편함'});

  mail.meta.syncedAt = now;
  return true;
}

// ------------------------------------------------------------------ 도착한 편지 조회 · 봉투 뜯기 · 기본 서술 · 약속 응답

function compareInboxOrder(a, b) {
  return ((a.kind === 'random') - (b.kind === 'random'))
    || (b.arriveAt ?? 0) - (a.arriveAt ?? 0)
    || (b.sentAt ?? 0) - (a.sentAt ?? 0);
}

export function visibleInbox(state) {
  const mail = mailState(state);
  const now = state?.clock?.elapsedMinutes ?? 0;
  const ctx = postalContext(state);
  return mail.inbox
    .filter(m => {
      if (m.arriveAt > now) return false;
      // 이미 뜯은 편지는 어디서나 다시 읽을 수 있다. 안 뜯은 새 봉투는 받을 수 있는 곳에서만 들어온다.
      if (m.openedAt != null) return true;
      return ctx.canReceive || m.handDelivered;
    })
    .sort(compareInboxOrder);
}

export function waitingAtGuildCount(state) {
  const mail = mailState(state);
  const now = state?.clock?.elapsedMinutes ?? 0;
  const ctx = postalContext(state);
  if (ctx.canReceive) return 0;
  return mail.inbox.filter(m => m.arriveAt <= now && m.openedAt == null && !m.handDelivered).length;
}

export function mailHasDue(state) {
  if (!state?.field) return false;
  const inbox = visibleInbox(state);
  // 잡우편은 수첩 갈피의 점을 켜지 않는다(인물·기관 편지만).
  if (inbox.some(m => m.openedAt == null && m.kind !== 'random')) return true;
  const mail = mailState(state);
  return mail.appointments.some(a => a.status === 'proposed');
}

export function unreadArrivalNotice(state) {
  const ctx = postalContext(state);
  const unread = visibleInbox(state).filter(m => m.openedAt == null);
  if (!unread.length) return null;
  const countWord = unread.length === 1 ? '한 통' : unread.length === 2 ? '두 통' : `${unread.length}통`;
  if (unread.every(m => m.handDelivered)) return `손으로 받은 답장이 ${countWord} 있다.`;
  return `${ctx.outpostName}에 편지 ${countWord}이 와 있다.`;
}

// 인물 편지에는 말투 견본과 작문용 지시를 그대로 싣지 않는다.
// 답장에 포함된 선물 반응, 사과, 약속의 결정은 이미 정해진 내용만 옮긴다.
function personalLetterLines(state, entry, prof) {
  const {register, local = FALLBACK_LINES[register]}=prof;
  const say=(plain, pado, quiet, formal)=>({banmal:plain,dialect:pado,polite:quiet,formal})[register];
  const reply=entry.kind==='reply';
  const facts=Array.isArray(entry.must) ? entry.must : [];
  const first=facts[0] || '';
  const lines=[];
  if (entry.travellingTogether) {
    lines.push(reply
      ? say('네 편지, 옆에서 몰래 한 번 더 읽었어.', '니 편지, 옆에서 슬쩍 한 번 더 읽었다.', '편지 잘 받았어요. 바로 옆에서 읽으려니 괜히 웃음이 나요.', '편지 잘 받았습니다. 곁에 두고 여러 번 읽었습니다.')
      : say('늘 같이 걷는데도 글로 전하고 싶은 말이 있더라.', '맨날 같이 댕기는데도 글로 하고 싶은 말이 있더라.', '오늘은 나란히 걷다가 편지를 쓰고 싶어졌어요.', '함께 걷다가 말로 다 전하지 못한 마음을 적습니다.'));
  } else {
    lines.push(reply ? local.received : (entry.fromPlace || '여기')+local.news);
  }
  if (reply) {
    const parcel=facts.find(line=>line.startsWith('동봉한 '));
    if (parcel) {
      const name=parcel.slice(4).split('을(를)')[0];
      const reaction=parcel.includes('별로 좋아하지 않음') ? say('내 취향은 아니야.','내는 이런 거 잘 안 쓴다.','저한테는 조금 안 맞아서요⋯.','제 취향과는 조금 다릅니다.')
        : /매우 기뻐함|좋아함/u.test(parcel) ? say('마음에 들어.','마음에 든다.','마음에 들어요.','마음에 듭니다.') : '';
      lines.push(name+', '+say('잘 받았어.','잘 받았다.','잘 받았어요.','잘 받았습니다.')+(reaction?' '+reaction:''));
    }
    if (facts.includes('등반자의 사과를 받았다')) lines.push(say('사과는 읽었어.','사과한 건 읽었다.','사과하신 말씀도 읽었어요⋯.','사과하신 말씀도 읽었습니다.'));
    const decline=facts.find(line=>line.includes('약속은 사정상 어렵다고'));
    if (decline) lines.push(decline.split(' 약속은')[0]+say(' 약속은 어려워.','에는 못 간다.','에는 못 갈 것 같아요⋯.','에는 뵙기 어렵습니다.'));
  } else if (entry.topicId?.startsWith('pet_')) {
    const pet=first.match(/「[^」]+」/u)?.[0] || '작은 녀석';
    lines.push(pet+say(' 말이야. 전에도 밥때를 이렇게 잘 알았어?',' 말이다. 원래 밥때 되면 이래 잘 일어나나?',' 말인데요⋯. 예전에도 밥때가 되면 먼저 일어났어요?',' 이야기입니다. 예전에도 식사 때가 되면 먼저 일어나곤 했습니까?'));
  } else if (entry.topicId==='recent_story' || entry.topicId==='memory_spark') {
    lines.push(say('그날 일이 자꾸 생각나. 넌 어떻게 기억해?','그날 일 생각나나? 내는 가끔 생각난다.','그날 일은⋯ 어떻게 기억하세요?','그날 일이 생각났습니다. 어느 대목이 가장 기억에 남으십니까?'));
  } else if (entry.cause?.startsWith('conflict:')) {
    lines.push(say('지난 일은 아직 얘기가 안 끝났어.','그날 일 그냥 넘길 끼가?','그날 일은⋯ 아직 마음에 남아 있어요.','지난 일에 관해 더 드릴 말씀이 있습니다.'));
  } else if (entry.cause?.startsWith('rescue:')) {
    lines.push(say('구조됐다는 소식 들었어. 지금은 어때?','구조됐다 카더라. 다친 덴 없나?','구조되셨다고 들었어요⋯. 지금은 좀 어떠세요?','구조되셨다고 들었습니다. 지금은 좀 어떠십니까?'));
  } else if (entry.cause?.startsWith('boss:') || entry.cause?.startsWith('home_event:')) {
    const news=first.replace('등반자 이름',state.player.name+' 이름').replace(/들었다$/u,say('들었어.','들었다.','들었어요⋯.','들었습니다.'));
    lines.push(news);
  } else if (entry.kind==='greeting') {
    // 발신자가 고른 화제를 살리고 장면이나 약속을 새로 확정하지 않는다.
    const topics={
      daily_episode:say('오늘은 종이에 먹을 엎질러서 두 번 썼어. 그쪽은 어때?','먹이 번져가 다시 쓴다. 니는 오늘 뭐 했노?','먹이 좀 번졌어요⋯. 오늘은 어떻게 보내셨어요?','먹이 번져서 한 장을 새로 썼습니다. 오늘은 어떻게 지내셨습니까?'),
      small_dilemma:say('먼저 쉬면 일을 끝내기 싫고, 일부터 하면 쉴 틈이 없어. 넌 어떻게 해?','일 끝내고 묵을까, 묵고 일할까. 니 같으면 우짤래?','일을 좀 남겨 두고 쉬어도⋯ 괜찮을까요?','일을 어디까지 마쳐야 마음 편히 쉴 수 있을까요?'),
      season_taste:say('요즘은 찬 게 좋아, 따뜻한 게 좋아?','따신 거 묵을래, 시원한 거 묵을래?','요즘은 어떤 차를 드세요⋯?','요즘 즐겨 드시는 차가 있으십니까?'),
      town_scene:say('여긴 사람 발소리가 한참 이어져. 그쪽은 좀 조용해?','여는 종일 발소리가 난다. 그짝은 좀 조용하나?','여긴 발소리가 좀 많이 나요⋯. 거긴 어때요?','여기는 이 시간에도 오가는 사람이 많습니다. 그쪽은 어떠십니까?'),
      curious_ask:say('전에 물어보려던 건데, 쉴 때는 주로 뭐 해?','니는 일 없을 때 뭐 하노?','저기⋯ 쉬는 날엔 주로 뭘 하세요?','쉬는 날을 어떻게 보내시는지 여쭤봐도 되겠습니까?'),
      craft_habit:say('자주 쓰는 건 왼손 닿는 쪽에 놨어. 꺼낼 때마다 훨씬 편해.','맨날 쓰는 거 손 닿는 데 놔두이 편하네.','자주 쓰는 것들은⋯ 왼쪽에 모아 뒀어요.','자주 쓰는 물건을 가까이 옮겼습니다. 손이 한결 편해졌습니다.'),
      around_people:say('아까 누가 네 이름을 부르는 줄 알았어. 한 글자가 다르더라.','아까 니 부르는 줄 알았다. 이름 한 자가 다르데.','비슷한 이름을 듣고⋯ 잠깐 돌아봤어요.','비슷한 이름이 들려서 잠깐 돌아봤습니다. 한 글자가 달랐습니다.'),
      small_wish:say('시간 나면 차 한 잔 할래?','담에 내하고 차 한 잔 할래?','언제⋯ 차 한 잔 같이 마셔도 될까요?','편하실 때 차 한 잔 같이하시겠습니까?'),
      writing_moment:say('창에 종이 한 장이 자꾸 부딪쳐. 꺼낸 김에 네게 써.','종이가 자꾸 팔랑대길래 잡아 놓고 쓴다.','창가에 앉으니까⋯ 편지가 쓰고 싶어졌어요.','창가에 앉았다가 이 편지를 쓰기 시작했습니다.'),
      specific_checkin:say('어젯밤엔 몇 시간 잤어?','어젯밤엔 좀 잤나?','어제는⋯ 잠 좀 주무셨어요?','어제는 몇 시간이나 주무셨습니까?'),
    };
    if (topics[entry.topicId]) lines.push(topics[entry.topicId]);
  }
  const appt=entry.appointment;
  if (appt) {
    const at=formatAppointmentDay(state,appt)+' '+appt.slot+' '+(placeById[appt.place]?.name || appt.place);
    if (facts.some(line=>line.includes('미루어 수락했다'))) lines.push(say('날짜는 뒤로 미뤘어.','날짜는 좀 미뤘다.','날짜는 좀 미뤘어요⋯.','날짜는 뒤로 미뤘습니다.'));
    lines.push(at+(reply ? say('에서 봐.','에서 보자.','에서 봬요.','에서 뵙겠습니다.') : say('에서 볼까?','에서 볼래?','에서 뵐까요⋯?','에서 뵐 수 있을까요?')));
  }
  return lines;
}

// 7.7절 기본 서술 (모델이 없거나 연습/기본 서술 선택 시)
export function buildFallbackLetter(state, entry) {
  const playerName = state?.player?.name || '등반자';
  const mail = mailState(state);
  if (entry.kind === 'notice' && mail.bodies[entry.id]) return mail.bodies[entry.id];
  if (entry.kind === 'random') return randomLetterBody(entry);

  const isFixed = entry.fromKind === 'fixed';
  const isSpecial = entry.fromKind === 'special';
  const cast = isFixed ? CAST_BY_NAME.get(entry.from) : null;
  const towerNpc = isSpecial ? TOWER_NPC_BY_NAME.get(entry.from) : null;
  const prof = isFixed ? fixedMailProfile(entry.from) : isSpecial ? towerNpcMailProfile(entry.from) : null;

  const speechSample = (cast ? characterSpeechSamples(cast)[0] : '') || towerNpc?.dialogue || '';
  const mustLines = Array.isArray(entry.must) && entry.must.length ? entry.must : ['별일 없이 잘 지내는지 안부를 전한다.'];
  const tone = entry.tone || '편함';
  // 모델 없이 쓰는 편지도 인물의 말씨(반말·해요체·하십시오체·사투리)를 따른다.
  const register = (isFixed || isSpecial) ? (prof?.register || 'formal') : 'formal';
  const say = FALLBACK_LINES[register] || FALLBACK_LINES.formal;
  const casual = register === 'banmal' || register === 'dialect';

  const greeting = entry.fromKind === 'institution' ? `등반자 ${playerName} 님께,`
    : entry.fromKind === 'resident' ? `${playerName} 등반자님께,`
    : tone === '차갑고 짧게' ? `${playerName}.`
    : tone === '친밀' || casual ? `${playerName}에게,`
    : `${playerName} 님께,`;

  const paragraphs = [];
  const received = playerLetterForReply(state, mail, entry);
  const remark = fallbackPaperRemark(received?.paper, entry, register);
  const personal = isFixed && (prof?.local || entry.travellingTogether || remark);
  if (personal) {
    paragraphs.push(...personalLetterLines(state,entry,prof));
  } else if (remark) {
    // 특별 인물의 다음 만남 단서는 남기되, 그림 이야기와 무관한 예문은 덧붙이지 않는다.
    paragraphs.push(say.received, ...(Array.isArray(entry.must) ? entry.must : []));
  } else if (entry.kind === 'reply') {
    paragraphs.push(`${say.received} ${mustLines.join('. ')}.`);
  } else if (entry.fromKind === 'resident') {
    const intro = (entry.topicId === 'pet_settle' || entry.topicId === 'pet_update')
      ? '잘 지내시나요? 입양한 아이 소식을 꼭 전해 드리고 싶었어요.'
      : '글씨를 자주 쓰지 않아 서툴지만 꼭 고맙다고 전하고 싶었어요.';
    paragraphs.push(`${intro} ${mustLines.join('. ')}.`);
  } else if (entry.fromKind === 'institution') {
    paragraphs.push(`${entry.formal?.subject || '안내'} 건으로 서한을 올립니다. ${mustLines.join('. ')}.`);
  } else {
    paragraphs.push(`${entry.fromPlace}${say.news} ${mustLines.join('. ')}.`);
  }
  const porchMemory=(isFixed || isSpecial) ? porchFallbackMemory(state,entry.from,register) : '';
  if (porchMemory) paragraphs.push(porchMemory);
  if (!personal && !remark) {
    paragraphs.push(speechSample ? `“${speechSample}” ${say.farewell}` : say.until);
  }

  const closing = entry.travellingTogether
    ? ({banmal:'다음 길도 같이 걷자.', dialect:'다음 길도 같이 가자.', polite:'다음 길도 같이 걸어요.', formal:'다음 길도 함께 걷겠습니다.'})[register]
    : prof?.closing || (entry.fromKind === 'institution' ? '이상 서한을 마칩니다.' : say.closing);
  const signature = entry.from;
  const postscript = entry.enclosed ? (prof?.local?.enclosed || say.enclosed) : '';
  const gist = `${entry.from}: ${(personal ? paragraphs.join(' ') : (mustLines[0] || entry.kind)).slice(0, 44)}`;
  // The conversation stays inside the reply, not in the shared mail summary.
  const answer = isFixed && received && keywordAnswer(state, entry.from, received.text);
  if (answer) paragraphs.push(answer);
  else if (remark) paragraphs.push(remark);

  return {
    greeting,
    paragraphs,
    closing,
    signature,
    postscript,
    gist: gist.slice(0, 60),
    source: entry.kind === 'notice' ? 'template' : 'fallback',
    provider: '',
    model: '',
    writtenAt: state?.clock?.elapsedMinutes ?? 0,
  };
}

// 모델 없이 쓰는 기본 편지의 말씨별 문장(mail-data.js의 register).
const FALLBACK_LINES = Object.freeze({
  banmal: {received: '보내 준 편지 잘 받았어.', news: '에서 소식 전해.', farewell: '몸 성히 다음 걸음 이어 가.',
    until: '다음에 또 길에서 보자.', closing: '몸 조심해.', enclosed: '작은 거 하나 같이 넣었어. 챙겨 둬.'},
  dialect: {received: '보내 준 편지 잘 받았데이.', news: '에서 소식 전한데이.', farewell: '몸 성히 다음 걸음 이어 가래이.',
    until: '다음에 또 길에서 보재이.', closing: '몸 조심하래이.', enclosed: '작은 거 하나 같이 넣었다. 챙겨 두래이.'},
  polite: {received: '보내 주신 편지 잘 받았어요.', news: '에서 소식 전해요.', farewell: '몸 성히 다음 걸음 이어 가세요.',
    until: '다음에 또 길에서 봬요.', closing: '무사하시길 바라요.', enclosed: '작은 물건 하나 같이 넣었어요. 챙겨 두세요.'},
  formal: {received: '보내 주신 편지를 잘 받았습니다.', news: '에서 소식을 전합니다.', farewell: '모쪼록 몸 성히 다음 걸음을 이어 가시길 바랍니다.',
    until: '다음에 다시 길 위에서 뵙기를 기다리겠습니다.', closing: '무사하시길 빕니다.', enclosed: '작은 물건을 함께 넣었으니 챙겨 두십시오.'},
});

export function cachedMailBody(state, mailId) {
  const body = mailState(state).bodies?.[mailId];
  if (!body || typeof body !== 'object') return null;
  if (!nonEmpty(body.greeting) || !Array.isArray(body.paragraphs) || !body.paragraphs.length) return null;
  return body;
}

export function openMailEntry(state, mailId, bodyObj, {isRewrite = false} = {}) {
  const mail = mailState(state);
  const entry = mail.inbox.find(m => m.id === mailId);
  if (!entry) throw new Error('편지를 찾을 수 없어.');
  const now = state.clock.elapsedMinutes;
  const firstOpen = entry.openedAt == null;

  if (isRewrite && (firstOpen || state.pendingReply)) throw new Error('장면을 마치고 읽은 편지에서 다시 시도해 줘.');
  const rewriteId = isRewrite ? globalThis.crypto.randomUUID() : bodyObj.rewriteId;
  const body = {
    greeting: bodyObj.greeting,
    paragraphs: [...bodyObj.paragraphs],
    closing: bodyObj.closing,
    signature: bodyObj.signature,
    postscript: bodyObj.postscript || '',
    gist: bodyObj.gist || '',
    source: bodyObj.source || 'fallback',
    provider: bodyObj.provider || '',
    model: bodyObj.model || '',
    writtenAt: now,
    ...(rewriteId ? {rewriteId} : {}),
  };
  if (isRewrite) refreshLetterMemories(state, entry, body);
  mail.bodies[mailId] = body;

  if (firstOpen) {
    entry.openedAt = now;
    // 8.2절: 봉투를 뜯을 때 동봉품이 가방에 들어온다(게임 정산)
    if (entry.enclosed && !entry.enclosed.received) {
      entry.enclosed.received = true;
      const itemId = entry.enclosed.id;
      state.items[itemId] = (state.items[itemId] || 0) + 1;
    }
    // 8.1절: 수락된 약속 또는 인물의 약속 제안을 약속 장부에 반영
    if (entry.appointment) {
      const existing = mail.appointments.find(a => a.id === entry.appointment.id);
      if (!existing) {
        mail.appointments.unshift({
          id: entry.appointment.id,
          with: entry.appointment.with || entry.from,
          place: entry.appointment.place,
          day: entry.appointment.day,
          ...(Number.isSafeInteger(entry.appointment.calendarDay) ? {calendarDay: entry.appointment.calendarDay} : {}),
          slot: entry.appointment.slot,
          status: entry.appointment.status,
          mailId: entry.id,
          createdAt: now,
          note: entry.appointment.status === 'confirmed'
            ? '「알아둔 일정」에 오름 · 그 시간대에 가면 반드시 만남 (신뢰 최대 +2)'
            : `${entry.from}이(가) 먼저 청한 약속이다. 턴 없이 답할 수 있다.`,
        });
      }
    }
    state.field.revision++;
    addMailLog(
      state,
      `편지 열람 · ${entry.from}의 편지를 뜯어 읽었다${entry.enclosed ? ' (동봉품 수령)' : ''}.`,
      {
        id: entry.id,
        action: 'open',
        from: entry.from,
        fromKind: entry.fromKind,
        kind: entry.kind,
        replyToOutboxId: entry.replyToOutboxId || null,
        apology: Boolean(entry.apologyReply),
      }
    );
  }
  return {entry, body: mail.bodies[mailId], firstOpen};
}

export function respondToAppointment(state, apptId, accept) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 마친 뒤 응답해 줘.');
  const mail = mailState(state);
  const appt = mail.appointments.find(a => a.id === apptId && a.status === 'proposed');
  if (!appt) throw new Error('응답할 수 있는 약속 제안을 찾을 수 없어.');
  appt.status = accept ? 'confirmed' : 'declined';
  appt.note = accept
    ? '「알아둔 일정」에 오름 · 그 시간대에 가면 반드시 만남 (신뢰 최대 +2)'
    : '약속 제안을 정중히 사양했다 (벌칙 없음).';
  // 편지 항목의 약속 표시도 동기화
  const m = mail.inbox.find(x => x.id === appt.mailId);
  if (m?.appointment) m.appointment.status = appt.status;
  state.field.revision++;
  addMailLog(
    state,
    `약속 응답 · ${appt.with}의 만남 제안(${placeById[appt.place]?.name || appt.place} · ${appt.slot})에 「${accept ? '가겠다' : '어렵다'}」고 답했다.`,
    {id: appt.id, action: 'appointment', with: appt.with, decision: appt.status}
  );
  return appt;
}

export function updateMailSettings(state, patch = {}) {
  const mail = mailState(state);
  if (patch.frequency !== undefined && Object.hasOwn(MAIL_FREQUENCIES, patch.frequency)) {
    mail.settings.frequency = patch.frequency;
  }
  if (validLoverGreetingDays(patch.loverGreetingDays)) {
    mail.settings.loverGreetingDays = patch.loverGreetingDays;
  }
  if (typeof patch.institutions === 'boolean') mail.settings.institutions = patch.institutions;
  if (typeof patch.useGuide === 'boolean') mail.settings.useGuide = patch.useGuide;
  if (typeof patch.letterModel === 'string' && patch.letterModel.length <= 200) {
    mail.settings.letterModel = patch.letterModel;
  }
  if (patch.letterEffort !== undefined && validRoleEffort(patch.letterEffort, {allowScene: true})) {
    if (!patch.letterEffort || patch.letterEffort === 'model') delete mail.settings.letterEffort;
    else mail.settings.letterEffort = patch.letterEffort;
  }
  state.field.revision++;
  return {...mail.settings};
}

// ------------------------------------------------------------------ 장면 요약 · 일정 · 자유 입력 · 탑 NPC 재회 인사

// 11.2절: 장면 요청에 mail 한 줄을 더한다. 지금 현장에 있는 인물과 주고받은 최근 편지 요지 둘까지 + 진행 중 약속 한 줄.
export function mailSceneSummary(state, {addressed, words = ''} = {}) {
  const mail = state?.field?.mail;
  if (!mail) return null;
  const present = new Set([state.encounter, ...(state.scenePeople || []), ...(state.partyMembers || [])].filter(Boolean));
  const randomLine = randomMailSceneLine(state);
  if (!present.size) return randomLine || null;
  const now = state.clock?.elapsedMinutes ?? 0;
  const aboutMail = /편지|답장|서신|우편|추신|봉투|동봉/u.test(words);
  const focus = addressed || (aboutMail ? state.encounter : null);
  const rank = m => (m.from === focus ? 2 : 0) + (aboutMail && m.openedAt != null ? 1 : 0);
  const candidates = mail.inbox.filter(m => present.has(m.from) && m.arriveAt <= now)
    .sort((a, b) => rank(b) - rank(a) || b.arriveAt - a.arriveAt);
  const recent = candidates.slice(0, 2);
  // 예전 편지를 방금 다시 쓴 경우에도 가장 최근에 도착한 편지와 함께 기억한다.
  if (candidates.length > 2 && recent[0].openedAt != null) {
    let latest = recent[1].arriveAt;
    for (const m of candidates.slice(1)) {
      if (m.openedAt == null || m.from !== recent[0].from) continue;
      const body = mail.bodies[m.id];
      if (!body?.rewriteId || body.writtenAt < latest) continue;
      latest = body.writtenAt;
      recent[1] = m;
    }
  }
  const gists = recent.map((m, i) => {
    if (m.openedAt == null) return `${m.from}: 편지를 보냈으나 등반자가 아직 읽지 않음`;
    const body = mail.bodies[m.id];
    const includeText = aboutMail || body?.rewriteId || body?.writtenAt > m.openedAt;
    const text = includeText ? letterText(body, aboutMail && (i === 0 || body?.rewriteId) ? 1600 : 180) : '';
    const gist = letterGist(body) || m.cause;
    return `${m.from}의 편지 요지: ${gist}` + (text ? ` (보관 본문: ${text})` : '');
  });
  // 직접 건넨 원문은 둘만 있을 때 그 편지 이야기를 꺼내면 수신인에게만 상기시킨다.
  if (aboutMail && present.size === 1) {
    const [person] = present;
    const handed = (!focus || focus === person) && presentRecipients(state).has(person) && mail.outbox.find(o => o.handDelivered && o.to === person &&
      (o.status === 'delivered' || o.status === 'replied') && o.sentAt <= now);
    if (handed) gists.push(`${person}에게 이미 손으로 건넨 편지${handed.noReply ? ' (답장 금지)' : ''} 원문: ${handed.text}`);
  }
  const activeAppt = mail.appointments.find(a => a.status === 'confirmed' && present.has(a.with));
  const apptLine = activeAppt
    ? `진행 중 약속: ${activeAppt.with} · ${formatAppointmentDay(state, activeAppt)} ${activeAppt.slot} · ${placeById[activeAppt.place]?.name || activeAppt.place}`
    : '';
  if (!gists.length && !apptLine && !randomLine) return null;
  return [...gists, ...(apptLine ? [apptLine] : []), ...(randomLine ? [randomLine] : [])].join(' / ');
}

// 5.5절: 탑 안 특별 인물의 답장을 읽은 뒤 다음에 만나면 인사말이 바뀐다.
export function towerNpcReunionMailGreeting(state, npcName) {
  const mail = state?.field?.mail;
  if (!mail) return null;
  const hasReadReply = mail.inbox.some(m => m.from === npcName && m.fromKind === 'special' && m.kind === 'reply' && m.openedAt !== null);
  if (!hasReadReply) return null;
  return towerNpcMailProfile(npcName)?.reunionGreeting || null;
}

// 8.1절: 수락된 약속은 「알아둔 일정」에 오른다.
export function mailAppointmentSchedules(state) {
  const mail = state?.field?.mail;
  if (!mail || !state.clock) return [];
  const todayCal = calendarDayIndex(state.clock);
  const wt = worldTime(state);
  return mail.appointments
    .filter(a => a.status === 'confirmed')
    .map(a => {
      const slotInfo = MAIL_SLOTS.find(s => s.id === a.slot) || MAIL_SLOTS[1];
      const apptCal = appointmentCalendarDay(state.clock, a);
      const dayOffset = apptCal - todayCal;
      const dayLabel = formatAppointmentDay(state, a);
      const isToday = dayOffset === 0;
      const open = isToday && wt.hour >= slotInfo.startHour && wt.hour < slotInfo.endHour;
      return {
        id: a.id,
        with: a.with,
        place: a.place,
        placeName: placeById[a.place]?.name || a.place,
        day: a.day,
        calendarDay: apptCal,
        dayLabel,
        slot: a.slot,
        hours: `${dayLabel} ${a.slot} (${slotInfo.hours})`,
        dayOffset, startHour: slotInfo.startHour, endHour: slotInfo.endHour,
        open,
        dDay: dayOffset <= 0 ? '오늘' : dayOffset === 1 ? '내일' : `${dayOffset}일 뒤`,
      };
    })
    .concat(randomMailSchedules(state).map(s => {
      const slotInfo = MAIL_SLOTS.find(x => x.id === s.slot) || MAIL_SLOTS[1];
      const schedCal = appointmentCalendarDay(state.clock, s);
      const dayOffset = schedCal - todayCal;
      const dayLabel = formatAppointmentDay(state, s);
      const open = dayOffset === 0 && wt.hour >= slotInfo.startHour && wt.hour < slotInfo.endHour;
      return {
        id: s.id,
        kind: 'random',
        with: s.label,
        place: s.place,
        placeName: placeById[s.place]?.name || s.place,
        day: s.day,
        calendarDay: schedCal,
        dayLabel,
        slot: s.slot,
        hours: `${dayLabel} ${s.slot} (${slotInfo.hours})`,
        dayOffset, startHour: slotInfo.startHour, endHour: slotInfo.endHour,
        open,
        dDay: dayOffset <= 0 ? '오늘' : dayOffset === 1 ? '내일' : `${dayOffset}일 뒤`,
      };
    }));
}

// 4.2절: 자유 입력에 "○○에게 편지를 쓴다"고 적으면 편지함을 여는 제안이 뜬다.
export function detectWriteMailIntent(state, words) {
  const text = String(words || '').trim();
  if (!text || !/편지|서신|답장/u.test(text)) return null;
  if (!/(?:쓴다|쓰려|적는다|적으려|보낸다|보내려|부친다|부치려|열어|확인)/u.test(text)) return null;
  const recipients = eligibleMailRecipients(state, {includeHand:true});
  const matched = recipients.find(r => text.includes(r.name)) || null;
  return {
    recipient: matched?.name || null,
    toKind: matched?.toKind || null,
    label: matched ? `편지함에서 ${matched.name}에게 편지 쓰기` : '등반자 수첩 Ⅳ 편지함 열기',
  };
}

// 10절: 일지 검색에 잡히는 편지 본문 (보낸 편지 + 뜯은 편지)
export function searchMailForJournal(state, query = '') {
  const mail = state?.field?.mail;
  if (!mail) return [];
  const needle = String(query || '').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/gu, '');
  const results = [];
  const formatElapsedDate = elapsed => {
    if (!state?.clock || !Number.isFinite(elapsed)) return '';
    const wt = worldTime({...state, clock: {...state.clock, elapsedMinutes: elapsed}});
    return `${wt.month}월 ${wt.dayOfMonth}일`;
  };
  for (const m of mail.inbox) {
    if (m.openedAt === null) continue;
    const body = mail.bodies[m.id];
    if (!body) continue;
    const full = [m.from, m.fromPlace, body.greeting, ...body.paragraphs, body.closing, body.signature, body.postscript].filter(Boolean).join('\n');
    if (needle && !full.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/gu, '').includes(needle)) continue;
    results.push({
      id: m.id,
      direction: '받은 편지',
      person: m.from,
      placeName: m.fromPlace,
      dateLabel: formatElapsedDate(m.arriveAt),
      gist: body.gist,
      fullText: [body.greeting, ...body.paragraphs, body.closing, body.signature, body.postscript ? `추신. ${body.postscript}` : ''].filter(Boolean).join('\n\n'),
    });
  }
  for (const o of mail.outbox) {
    if (o.status === 'draft') continue;
    const full = [o.to, o.text].join('\n');
    if (needle && !full.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/gu, '').includes(needle)) continue;
    results.push({
      id: o.id,
      direction: '보낸 편지',
      person: o.to,
      placeName: placeById[o.fromPlace]?.name || o.fromPlace,
      dateLabel: o.sentAt !== null ? formatElapsedDate(o.sentAt) : '보관 중',
      gist: o.text.slice(0, 60),
      fullText: o.text,
    });
  }
  return results;
}

// 받은 편지 간직하기 — 어떤 편지든 켜고 끈다. 간직한 편지는 「간직함」 거름에 모이고, 잡우편 30일 정리에서 빠진다.
export function toggleMailKept(state, mailId) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 마친 뒤 해 줘.');
  const mail = mailState(state);
  const entry = mail.inbox.find(m => m.id === mailId);
  if (!entry) throw new Error('편지를 찾을 수 없어.');
  entry.kept = !entry.kept;
  state.field.revision++;
  return {kept: entry.kept, from: entry.from};
}
