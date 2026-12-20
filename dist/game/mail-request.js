import {memoriesFor,MEMORY_RULE} from './prior-bonds.js';
// 7.3~7.5절 편지 모델 요청 조립기.
// 인물은 자기가 아는 것(shared + 7.5절 경로로 닿은 heard)만 재료로 쓴다.
// 등반자 시트의 비밀·메모 칸, 혼자 한 일, 가방과 재화, 다른 인물과의 호감, 열리지 않은 비밀 단계는 절대 넣지 않는다.
import {placeById} from './data.js';
import {castCanon} from './cast-canon-data.js';
import {towerNpcs} from './tower-npc-data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {characterAffinities} from './affinity.js';
import {asksForConfidence,privateConversation} from './personal-stories.js';
import {recallScenes} from './scene-memory.js';
import {characterMemoryLinesForPerson} from './chapter-memory.js';
import {buildRomanticMemoryDossier, isRomanticPartner, romanticMemoryLinesForPerson} from './romantic-memory.js';
import {letterGist, letterReference, letterText} from './mail-memory.js';
import {porchMemoryLinesForPerson} from './porch-memory.js';
import {adventureDay, worldTime, worldWeather} from './world-clock.js';
import {canaanSceneRule, CANAAN_EXECUTIVES} from './canaan.js';
import {getJobView} from './job-system.js';
import {
  FIXED_MAIL_PROFILES,
  INSTITUTION_MAIL_PROFILES,
  RESIDENT_MAIL_PROFILES,
  TOWER_NPC_MAIL_PROFILES,
  fixedMailProfile,
  privateSpeechSamples,
  mailTierRules,
  towerNpcMailProfile,
} from './mail-data.js';
import {adoptedPetsFor, formatAppointmentDay, MAIL_TOPIC_LABELS, kuduniDescription, mailState, pickProactiveTopic, playerLetterForReply} from './mail.js';
import {castAgeLabel, characterSpeechSamples} from './cast-library.js';
import {effectiveSceneLimit, SCENE_LIMIT} from './model-limits.js';
import {LETTER_MAX_CHARS} from './letter-schema.js';

const CAST_BY_NAME = new Map(castCanon.map(c => [c.name, c]));
const TOWER_NPC_BY_NAME = new Map(towerNpcs.map(n => [n.name, n]));
const FLOOR_BY_NUM = new Map(TOWER_FLOORS.map(f => [f.floor, f]));
const ZONE_BOSS_FLOOR = new Map();
for (const f of TOWER_FLOORS) ZONE_BOSS_FLOOR.set(f.zoneId, Math.max(ZONE_BOSS_FLOOR.get(f.zoneId) || 0, f.floor));
const BOSS_FLOOR_TO_ZONE = new Map([...ZONE_BOSS_FLOOR.entries()].map(([z, fl]) => [fl, z]));
const TOWER_INNER_CITIES = new Set(['tower0', 'bellgate', 'redforge', 'sailport', 'floodgarden', 'forestEntrance']);

const clip = (text, max) => {
  const s = String(text ?? '').trim();
  return s.length <= max ? s : s.slice(0, Math.max(0, max - 1)) + '…';
};

function hash32(text) {
  let h = 2166136261 >>> 0;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const TOWER_TALK_RE = /탑|보스|등반|원정|구역|주파|클리어|\d+\s*층/u;

// 7.3절 고정 시스템 지침
export const LETTER_SYSTEM_PROMPT = [
  '너는 탑 등반 세계의 한 인물(또는 기관)이 되어 등반자에게 보내는 편지 한 통을 쓴다.',
  '- sender의 말투와 버릇, 편지 버릇을 따른다. 서술자의 목소리, 편지 밖의 지문, 해설을 쓰지 않는다.',
  '- sender의 「말씨」(반말·존댓말, 사투리, 어미)를 인사부터 추신까지 모든 문장에 지킨다. 말투 예문과 맺음말 예시의 어미를 본뜬다.',
  '- senderPastLines는 sender가 지금까지 등반자 앞에서 실제로 한 말이다. 그 말씨·호칭·성격·감정의 결과 어긋나지 않게 쓰고, 문장을 그대로 옮기지는 않는다.',
  '- letter.distance는 마음의 거리일 뿐 말씨가 아니다. 반말을 쓰는 인물이 서먹하다고 존댓말로 바꾸지 않고, 존댓말을 쓰는 인물이 가까워졌다고 반말로 바꾸지 않는다.',
  '- shared는 함께 겪은 일이고 heard는 전해 들은 일이다. heard는 들었다고만 쓰며, 두 목록에 없는 등반자의 행적을 지어내지 않는다.',
  '- shared의 [평상] 기억은 sender 본인이 먹은 다과와 반응, 실제 나눈 대화, 남긴 부탁 쪽지, 받은 물건과 건넨 답례다. 이번 화제나 답장에 관련된 경험을 구체적으로 자연스럽게 반영하되 매 편지에 모두 나열하지 않는다. 등반자 부재 중 방문은 함께 겪은 대화로 바꾸지 않고, 과거의 답례를 이번 편지의 새 동봉품으로 쓰지 않는다.',
  '- heard는 참고용 소문일 뿐 필수 항목이 아니다. 이번 편지의 화제와 자연스럽게 어울릴 때만 짧게 쓰고, 매 편지 끝에 탑 돌파 층수를 습관처럼 덧붙이지 않는다.',
  '- pastLetters는 이전에 보낸 편지의 현재 보관 내용이다. 같은 편지에 대한 shared의 기억과 다르면 보관 본문을 따른다. 이미 다룬 화제·소식·인사 전개나 비슷한 맺음 패턴을 되풀이하지 말고 새로운 이야깃거리를 꺼낸다.',
  '- must의 항목은 모두 본문에 넣는다. letter.replyHook이 있으면 등반자 편지에 답한 뒤 자연스럽게 그 화제를 이어 간다.',
  '- 뻔한 안부 인사만 반복하지 말고, sender의 일상·관심사·생각에서 나온 구체적인 작은 사건이나 장면을 능동적으로 꺼낸다. 냉랭하거나 과묵한 성격이 아니라면 등반자가 답장하고 싶어질 구체적인 질문이나 화두를 하나 건넨다.',
  '- adoptedPets가 있으면 등반자에게서 입양해 키우는 고양이·강아지 정보다. 입양일과 생일이 적혀 있으면 그 날짜도 기억해 자연스럽게 반영하고, 화제에 어울릴 때 아이의 성장·버릇·근황을 나누거나 돌봄 질문을 건넬 수 있다.',
  '- enclosed에 없는 물건이나 돈을 넣었다고 쓰지 않는다. appointment에 없는 만남을 약속하지 않는다.',
  '- secretRule의 범위를 넘는 비밀은 쓰거나 암시하지 않는다.',
  '- senderNow에서 한 가지 이상을 구체적인 물건이나 장면으로 쓴다.',
  '- letter.travellingTogether가 참이면 지금 함께 여행하는 사이로 쓴다. 곁에서 말로 다 못 한 마음을 편지에 담고, 멀리 떨어져 있거나 재회를 기다린다는 설정을 만들지 않는다.',
  '- 날짜는 letter.dateLine을 따르고 한국어로 쓴다. letter.length는 평소 분량의 참고치다. 등반자의 편지는 끝까지 읽되 그 길이에 맞출 필요는 없다.',
  `- 인사부터 서명과 추신까지 합쳐 최소 150자, 최대 ${LETTER_MAX_CHARS.toLocaleString('ko-KR')}자다. 평소에는 인물답게 필요한 말만 쓰고 끝낸다. 꼭 털어놓고 싶은 속마음이나 구체적으로 답할 사연이 많을 때만 평소보다 길게 쓴다. 상한을 채우려고 같은 말이나 안부를 반복하거나 새 화제를 보태지 않는다.`,
  '- signature에는 봉투의 발신자인 letter.signatureName을 그대로 반드시 포함한다. 성을 빼거나 별명·관계 호칭만으로 대신하지 않는다. 이름 뒤의 올림·드림 등은 sender의 말씨에 맞춘다.',
  '- 제공된 JSON 형식의 객체 하나만 낸다: {"version":1,"greeting":"첫 줄 인사","paragraphs":["문단1","..."],"closing":"맺음말","signature":"서명","postscript":"추신 또는 빈 문자열","gist":"장면에 넘길 요지 한 줄(60자 안)"}',
].join('\n');

function lengthGuide(entry, tone) {
  if (entry.fromKind === 'resident' || tone === '차갑고 짧게' || ['사공묵', '편도아', '단우주', '권파도', '사현서', '사현우', '주연호', '채이레'].includes(entry.from)) {
    return '짧게 (200~350자)';
  }
  if (entry.kind === 'event' || entry.fromKind === 'institution') {
    return '보통 (350~600자)';
  }
  return tone === '친밀' ? '평소 450~800자. 가까운 사이라도 할 말이 적으면 짧게 쓴다.' : '보통 (350~600자)';
}

// 반말 인물의 예문 가운데 남에게 존대한 줄은 편지 말씨를 흐린다. 반말·사투리 인물은 존댓말 예문을 뺀다(하나도 안 남으면 그대로).
const POLITE_ENDING = /(?:습니다|습니까|십시오|세요|어요|아요|해요|예요|이에요|군요|네요|죠|지요|ㅂ니다)(?=[.!?？⋯…,\s]|$)|(?:니다|니까)(?=[.!?？⋯…,\s]|$)/u;
function registerSamples(samples, register) {
  if (register !== 'banmal' && register !== 'dialect') return samples;
  const plain = samples.filter(line => !POLITE_ENDING.test(line));
  return plain.length ? plain : samples;
}

// 신뢰 단계의 어조 이름(격식·편함·친밀…)을 그대로 넘기면 모델이 말씨를 바꾼다. 마음의 거리로만 풀어 넘긴다.
const DISTANCE = {
  '격식': '아직 서먹한 사이. 조심스럽고 예의를 갖추되 말씨는 그대로',
  '편함': '편하게 안부를 나누는 사이',
  '친밀': '아주 가까운 사이. 속마음을 조금 더 드러낸다',
  '차갑고 짧게': '마음이 상해 냉랭한 사이. 짧고 건조하게',
  '반가움': '오랜만이라 반가운 사이',
  '친근': '편하게 안부를 나누는 사이',
  '공문': '공적인 연락',
  '소박하고 서툰 감사': '도움을 받은 고마움',
};
function letterDistance(tone) {
  return DISTANCE[tone] || tone;
}

function dateLineFor(state, elapsed) {
  if (!state?.clock) return '';
  const wt = worldTime({...state, clock: {...state.clock, elapsedMinutes: elapsed}});
  return `${wt.month}월 ${wt.dayOfMonth}일`;
}

// 7.4절: 함께 있던 장면 발췌 (최근 장면 + 편지마다 회전하는 과거 장면 + 등반자 편지 관련 장면, 각 220자 이내)
function sharedSceneExcerpts(state, personName, playerLetterText = '', {seedKey = '', isRecentStory = false, maxCount = 5} = {}) {
  if (!personName) return [];
  // 같은 턴에 다른 사람의 편지나 평상 정산이 있어도, 그 장면의 목격 지식으로 섞지 않는다.
  const privateEvents=new Set((state.log || []).filter(entry=>entry.gateAction || entry.letter).map(entry=>entry.id));
  const all = recallScenes(state, personName, {limit: 40, snippetLength: 220, includeRecent: false});
  // 해당 인물이 실제로 현장에 있었던 턴만 남긴다(단순 언급 제외)
  const shared = all.filter(sc =>
    sc.people?.includes(personName) ||
    sc.entries.some(e => e.speaker === personName)
  );
  if (!shared.length) return [];

  const chosen = [];
  const seenTurns = new Set();
  const addScene = sc => {
    if (!sc || seenTurns.has(sc.turn) || chosen.length >= maxCount) return;
    seenTurns.add(sc.turn);
    const lines = sc.entries
      .filter(e => e.audience !== 'player' && !privateEvents.has(e.id))
      .map(e => `${e.speaker}: ${e.text}`)
      .join(' / ');
    chosen.push(clip(`[${sc.turn}턴 · ${sc.placeName}] ${lines}`, 220));
  };

  const ordered = [...shared].sort((a, b) => a.turn - b.turn);
  if (isRecentStory) {
    // 최근 큰 서사 편지: 가장 최근 3개 장면을 우선 담아 직전 사건의 맥락을 충분히 살린다.
    addScene(ordered.at(-1));
    addScene(ordered.at(-2));
    addScene(ordered.at(-3));
    addScene(ordered[0]);
  } else {
    // 가장 최근 장면 1개는 유지하되, 나머지 과거 장면은 편지마다 회전시켜 같은 기억만 되풀이하지 않게 한다.
    addScene(ordered.at(-1));
    const earlier = ordered.slice(0, -1);
    if (earlier.length >= 3 && seedKey) {
      const h = hash32(seedKey);
      addScene(earlier[h % earlier.length]);
      addScene(earlier[(h + Math.max(1, Math.floor(earlier.length / 2))) % earlier.length]);
    } else {
      addScene(ordered[0]);
      addScene(ordered.at(-2));
    }
  }
  // 등반자 편지의 낱말과 가장 가까운 2
  if (playerLetterText) {
    const related = recallScenes(state, `${personName} ${playerLetterText}`, {limit: 10, snippetLength: 220, includeRecent: false})
      .filter(sc => sc.people?.includes(personName) || sc.entries.some(e => e.speaker === personName));
    for (const sc of related) {
      addScene(sc);
      if (chosen.length >= maxCount) break;
    }
  }
  return chosen;
}

// 인물이 등반자 앞에서 실제로 한 말(대사 기록). 첫 만남 1줄과 최근 대사를 시간 순으로 최대 6줄 넘긴다.
// 개인 시트 열람처럼 등반자만 본 줄(audience: 'player')은 빼고, 같은 말은 한 번만 넣는다.
export function senderPastLines(state, personName, {limit = 6, max = 120} = {}) {
  if (!personName) return [];
  const spoken = (state.log || []).filter(line =>
    line?.role === 'companion' && line.speaker === personName && line.audience !== 'player' &&
    typeof line.text === 'string' && line.text.trim().length >= 6);
  const seen = new Set(), unique = [];
  for (const line of spoken) {
    const key = line.text.trim();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(line);
  }
  if (!unique.length) return [];
  const picked = unique.length <= limit ? unique : [unique[0], ...unique.slice(-(limit - 1))];
  const plain = text => text.replace(/\s+/g, ' ').trim().replace(/^["“「]+|["”」]+$/g, '');
  return picked.map(line => `[${line.turn ?? 0}턴] 「${clip(plain(line.text), max)}」`);
}

function priorSenderLetterHistory(state, sender, currentMailId = null) {
  const mail = state?.field?.mail;
  if (!mail || !sender) return {causes: new Set(), bodyText: ''};
  const causes = new Set();
  const texts = [];
  for (const m of mail.inbox || []) {
    if (m.id === currentMailId || m.from !== sender) continue;
    if (m.cause) causes.add(m.cause);
    if (m.openedAt !== null && mail.bodies?.[m.id]) {
      const b = mail.bodies[m.id];
      texts.push([b.greeting, ...(b.paragraphs || []), b.closing, b.postscript, b.gist].filter(Boolean).join(' '));
    }
  }
  return {causes, bodyText: texts.join('\n')};
}

// 7.5절 소식이 닿는 길: 인물이 없던 자리의 일을 아는 편지를 원천 차단하고, 이미 언급한 보스 돌파 소식 반복을 막는다.
export function buildHeardNews(state, entry, {playerLetterText = ''} = {}) {
  const news = [];
  const now = state?.clock?.elapsedMinutes ?? 0;
  const today = state?.clock ? adventureDay(state.clock, now) : 0;
  const prior = priorSenderLetterHistory(state, entry?.from, entry?.id);
  const isBossEvent = Boolean(
    (entry?.kind === 'event' && typeof entry.cause === 'string' && (entry.cause.startsWith('boss:') || entry.cause.startsWith('special_clear:'))) ||
    entry?.instId === 'guild_clerk'
  );
  const playerAskedTower = TOWER_TALK_RE.test(String(playerLetterText || ''));
  const mentionedBoss = (fl, zone, zoneName) =>
    prior.causes.has(`boss:${zone}`) ||
    prior.causes.has(`special_clear:${entry?.from}:${zone}`) ||
    prior.bodyText.includes(`${fl}층`) ||
    (zoneName ? prior.bodyText.includes(zoneName) : false);

  // 탑 안 특별 인물: 자기가 다니는 층 범위의 구역 보스 격퇴만 안다. 바깥 도시·마을 일은 모른다.
  if (entry.fromKind === 'special') {
    const npc = TOWER_NPC_BY_NAME.get(entry.from);
    if (!npc) return [];
    const cleared = [...(state.tower?.clearedFloors || [])].reverse();
    const allowRoutineBoss = isBossEvent || !entry.kind || playerAskedTower || (hash32(`${entry.id || entry.from}|specialBoss`) % 4 === 0);
    if (!allowRoutineBoss) return [];
    const cap = (isBossEvent || !entry.kind) ? 2 : 1;
    for (const fl of cleared) {
      const zone = BOSS_FLOOR_TO_ZONE.get(fl);
      if (!zone) continue;
      const inRange = npc.floorRanges.some(([lo, hi]) => fl >= lo && fl <= hi);
      if (!inRange) continue;
      const fObj = FLOOR_BY_NUM.get(fl);
      if (!isBossEvent && entry.kind && mentionedBoss(fl, zone, fObj?.zoneName)) continue;
      news.push(`${fObj?.zoneName || zone} ${fl}층 보스가 격퇴되었다는 탑 안 소식`);
      if (news.length >= cap) break;
    }
    return news;
  }

  // 주민의 편지: 마을 사건과 풍습만
  if (entry.fromKind === 'resident') {
    return news;
  }

  const castName = entry.fromKind === 'institution' ? INSTITUTION_MAIL_PROFILES[entry.instId]?.castName : entry.from;
  const cast = castName ? CAST_BY_NAME.get(castName) : null;
  const prof = castName ? fixedMailProfile(castName) : null;
  const inTowerCity = prof ? TOWER_INNER_CITIES.has(prof.receivePlace) || prof.receivePlace === 'tower38' : true;
  const delayDays = inTowerCity ? 1 : 3;

  // 보스 돌파 축하 편지·길드 서기 공문은 해당 구역 보스 기록을 우선 넣는다.
  if (isBossEvent) {
    const targetZone = typeof entry.cause === 'string' && entry.cause.includes(':') ? entry.cause.split(':').at(-1) : null;
    const cleared = [...(state.tower?.clearedFloors || [])].reverse();
    for (const fl of cleared) {
      const zone = BOSS_FLOOR_TO_ZONE.get(fl);
      if (!zone) continue;
      if (targetZone && zone !== targetZone) continue;
      const fObj = FLOOR_BY_NUM.get(fl);
      news.push(`길드 게시: ${fObj?.zoneName || zone} ${fl}층 보스를 넘었다`);
      break;
    }
  }

  // 1) 비보스 공공·고향·지인 소식 (이미 이 인물이 지난 편지에서 언급한 소식은 제외)
  const worldResolved = (state.log || []).findLast(l => l.role === 'system' && l.worldEvent?.resolved);
  if (worldResolved && news.length < 3) {
    const title = worldResolved.worldEvent.title || worldResolved.worldEvent.id;
    if (!prior.bodyText.includes(title)) {
      news.push(`연대기: 종루 소식 「${title}」의 결말이 났다`);
    }
  }
  const crisis = (state.log || []).findLast(l => l.combatTactic?.crisis);
  if (crisis && news.length < 3 && !prior.causes.has(`rescue:${crisis.id}`) && !prior.bodyText.includes('위기 철수')) {
    news.push('구난소 종 소식: 등반자가 위기 철수로 구조되었다');
  }

  // 2) 고향 소식: 인물의 고향 마을에서 등반자가 해결한 사건 (사흘 뒤)
  if (cast?.hometown?.place && news.length < 3 && today >= delayDays) {
    const resProf = RESIDENT_MAIL_PROFILES[cast.hometown.place];
    const seenEvents = new Set((state.log || []).filter(l => l.role === 'system' && l.cityEvent).map(l => l.cityEvent));
    if (resProf && resProf.triggerEvents.some(ev => seenEvents.has(ev)) && !prior.causes.has(`home_event:${castName}:${cast.hometown.place}`) && !prior.bodyText.includes(resProf.placeName)) {
      news.push(`고향 ${resProf.placeName}에서 등반자가 마을 일을 도왔다는 소문`);
    }
  }

  // 3) 지인 소식: 정본에 관계가 적힌 인물이 등반자와 동행했던 기록 한 줄 (지인이 일행을 떠난 뒤)
  if (cast?.relationships?.length && news.length < 3) {
    const activeParty = new Set(state.partyMembers || []);
    const relNames = new Set(cast.relationships.map(r => r.name));
    const formerAllyLine = (state.log || []).findLast(l =>
      l.role === 'system' && l.partyAction === 'leave' && relNames.has(l.person) && !activeParty.has(l.person)
    );
    if (formerAllyLine && !prior.bodyText.includes(formerAllyLine.person)) {
      news.push(`${formerAllyLine.person}에게서 ${placeById[formerAllyLine.place]?.name || formerAllyLine.place}까지 함께 다녔다는 이야기를 들었다`);
    }
  }

  // 4) 일반 안부·답장의 구역 보스 소식: 가장 최근 돌파한 구역 보스 1건만 검사하되, 이미 언급했으면 과거 층으로 되돌아가지 않는다.
  if (!isBossEvent && news.length < 3) {
    const allowBoss = !entry?.kind || playerAskedTower || (hash32(`${entry.id || entry.from || ''}|bossHeard`) % 4 === 0);
    if (allowBoss) {
      const latestBossFloor = [...(state.tower?.clearedFloors || [])].reverse().find(fl => BOSS_FLOOR_TO_ZONE.has(fl));
      if (latestBossFloor !== undefined) {
        const zone = BOSS_FLOOR_TO_ZONE.get(latestBossFloor);
        const fObj = FLOOR_BY_NUM.get(latestBossFloor);
        if (!mentionedBoss(latestBossFloor, zone, fObj?.zoneName)) {
          news.push(`길드 게시: ${fObj?.zoneName || zone} ${latestBossFloor}층 보스를 넘었다`);
        }
      }
    }
  }

  return news.slice(0, 3).map(line => clip(line, 100));
}

function buildSenderBlock(state, entry, {adoptedPets = []} = {}) {
  if (entry.fromKind === 'special') {
    const npc = TOWER_NPC_BY_NAME.get(entry.from);
    const prof = towerNpcMailProfile(entry.from);
    return clip([
      `이름: ${npc?.name || entry.from} (${npc?.role || '탑 주민'}, ${npc?.origin || ''})`,
      prof?.speech ? `말씨: ${prof.speech}` : '',
      `표식: ${npc?.sign || ''}`,
      `서비스: ${npc?.service || ''}`,
      `재회 규칙: ${npc?.reunion || ''}`,
      `대사 예문: "${npc?.dialogue || ''}"`,
      `편지 버릇: ${prof?.habit || ''}`,
      prof?.closing ? `맺음말 예시: ${prof.closing}` : '',
    ].filter(Boolean).join('\n'), 900);
  }
  if (entry.fromKind === 'resident') {
    const placeId = Object.keys(RESIDENT_MAIL_PROFILES).find(k => RESIDENT_MAIL_PROFILES[k].sender === entry.from);
    const prof = RESIDENT_MAIL_PROFILES[placeId];
    if (adoptedPets.length) {
      return clip([
        `이름·역할: ${entry.from} (${entry.fromPlace} · 등반자에게서 반려동물을 입양한 집)`,
        '말씨: 다정하고 정중한 해요체 존댓말.',
        prof?.custom ? `마을 풍습: ${prof.custom}` : '',
        '편지 버릇: 글씨에 익숙하지 않아도 입양한 고양이·강아지 이야기를 반갑고 세세하게 적는 따뜻한 이웃.',
      ].filter(Boolean).join('\n'), 500);
    }
    return clip([
      `이름·역할: ${entry.from} (${entry.fromPlace} 주민)`,
      '말씨: 투박하고 공손한 해요체 존댓말.',
      `마을 풍습: ${prof?.custom || ''}`,
      '편지 버릇: 글씨에 익숙하지 않은 평범한 마을 주민. 투박하고 짧은 감사 문장.',
    ].join('\n'), 500);
  }
  if (entry.fromKind === 'institution') {
    const inst = INSTITUTION_MAIL_PROFILES[entry.instId] || {};
    const cast = inst.castName ? CAST_BY_NAME.get(inst.castName) : null;
    const castProf = inst.castName ? fixedMailProfile(inst.castName) : null;
    return clip([
      `기관·작성자: ${entry.from}`,
      `기관 성격: ${inst.orgDesc || ''}`,
      entry.formal ? `공문 서식: 발신=${entry.formal.sender} / 수신=${entry.formal.recipient} / 건명=${entry.formal.subject} / 날짜=${entry.formal.date}` : '',
      '말씨: 공문은 하십시오체로 쓴다. 작성자 개인의 말버릇은 맺음말이나 추신에만 살짝 묻어난다.',
      cast ? `작성자 말투 예문: ${characterSpeechSamples(cast).slice(0, 2).join(' / ')}` : '',
      castProf ? `작성자 편지 버릇: ${castProf.habit}` : '편지 버릇: 정중하고 명확한 공문 문체.',
    ].filter(Boolean).join('\n'), 900);
  }
  const cast = CAST_BY_NAME.get(entry.from);
  const prof = fixedMailProfile(entry.from);
  // 말씨와 말투 예문을 앞에 둔다. 요약·세부가 길어 잘리더라도 말씨는 남아야 한다.
  const samples = registerSamples(privateSpeechSamples(entry.from, cast ? characterSpeechSamples(cast) : []), prof?.register).slice(0, 3);
  const age = cast ? castAgeLabel(cast, state) : '';
  const senderMeta = [cast?.gender, age, cast?.role].filter(Boolean).join(' · ');
  return clip([
    `이름·역할: ${cast?.name || entry.from} (${senderMeta})`,
    prof?.speech ? `말씨: ${prof.speech}` : '',
    cast?.profile?.voice ? `말투 지시: ${cast.profile.voice}` : '',
    samples.length ? `말투 예문: ${samples.map(line => `「${line}」`).join(' / ')}` : '',
    prof?.habit ? `편지 버릇: ${prof.habit}` : '',
    prof?.closing ? `맺음말 예시: ${prof.closing}` : '',
    cast?.summary ? `요약: ${cast.summary}` : '',
    cast?.details?.length ? `세부: ${cast.details.slice(0, 2).join(' / ')}` : '',
    cast?.profile?.behavior?.length ? `행동: ${cast.profile.behavior[0]}` : '',
  ].filter(Boolean).join('\n'), 1100);
}

function buildSenderNowBlock(state, entry) {
  if (entry.handDelivered) return `있는 곳: ${entry.fromPlace}. 답장을 직접 건넬 수 있는 자리다.`;
  if (entry.fromKind === 'special') {
    const npc = TOWER_NPC_BY_NAME.get(entry.from);
    const floorNum = npc?.floorRanges?.[0]?.[0] || 1;
    const fObj = FLOOR_BY_NUM.get(floorNum);
    return clip(`자리: ${npc?.floors || '탑 안'} (${npc?.condition || ''}). 구역 환경: ${fObj?.environment || '탑 내부 통로'}.`, 300);
  }
  const prof = entry.fromKind === 'fixed' ? fixedMailProfile(entry.from) : null;
  const placeId = entry.travellingTogether ? entry.fromPlaceId
    : prof?.receivePlace === 'canaan_board' ? 'bellgate'
    : (prof?.receivePlace && placeById[prof.receivePlace] ? prof.receivePlace : 'bellgate');
  const place = placeById[placeId];
  const weather = worldWeather({...state, place: placeId});
  const parts = [
    `있는 곳: ${entry.fromPlace} (${place?.description ? clip(place.description, 110) : ''})`,
    weather?.label ? `날씨: ${weather.label}` : '',
  ];
  // 공개된 최근 독립 활동 1건
  const completedActs = (state.career?.npcActivities?.completed || []).filter(a => a.names?.includes(entry.from));
  if (completedActs.length) {
    parts.push(`최근 근황: ${completedActs.at(-1).reason || '근처에서 수련을 마쳤다'}`);
  }
  return clip(parts.filter(Boolean).join(' / '), 300);
}

function buildRecipientBlock(state) {
  // 등반자 시트의 비밀·메모 칸은 절대 넣지 않는다! 겉으로 보이는 인상·이름·성별·직업만.
  const p = state.player || {};
  const jobView = getJobView(state);
  const jobName = jobView?.branch?.name || jobView?.job?.name || p.job || '등반자';
  return clip([
    `이름: ${p.name || '등반자'}`,
    p.gender ? `성별: ${p.gender}` : '',
    `직업: ${jobName}`,
    p.appearance ? `겉으로 보이는 인상: ${clip(p.appearance, 140)}` : '',
  ].filter(Boolean).join(' / '), 300);
}

function buildBondBlock(state, entry, {adoptedPets = []} = {}) {
  if (entry.fromKind === 'special') {
    const npc = TOWER_NPC_BY_NAME.get(entry.from);
    const visits = state.tower?.npcVisits?.[npc?.id] || (entry.from === '마고' && state.tower?.magoMet ? 1 : 0);
    return clip(`탑 안 특별 인물 · 만난 횟수 ${visits}회 · 신뢰 수치 없음`, 300);
  }
  if (entry.fromKind === 'resident') {
    return adoptedPets.length
      ? '등반자에게서 고양이·강아지를 입양해 정성껏 키우고 있는 따뜻한 이웃.'
      : '마을 일을 도와준 등반자에 대한 감사.';
  }
  const targetName = entry.fromKind === 'institution' ? INSTITUTION_MAIL_PROFILES[entry.instId]?.castName : entry.from;
  if (!targetName) return '기관과 등반자 사이의 공적 연락.';
  const aff = characterAffinities(state).get(targetName);
  const romanticDossier = isRomanticPartner(state, targetName)
    ? buildRomanticMemoryDossier(state, targetName, {maxArchiveLines: 0})
    : null;
  const parts = [
    `관계 단계: ${aff?.stage || '얼굴만 아는 사이'}`,
    romanticDossier?.ringStatus || '',
    aff?.canApologize ? '풀리지 않은 갈등이 남아 있음' : '',
  ];
  if (romanticDossier?.giftsExchanged?.length) {
    parts.push(`주고받은 선물: ${romanticDossier.giftsExchanged.slice(-8).join(' / ')}`);
  } else {
    const gifts = (state.log || []).filter(l => l.giftAction?.person === targetName).slice(-2).map(l => l.text);
    if (gifts.length) parts.push(`최근 선물: ${gifts.join(' / ')}`);
  }
  if (romanticDossier?.placesTraveledTogether?.citiesAndVillages?.length) {
    parts.push(`함께 여행·방문한 곳: ${romanticDossier.placesTraveledTogether.citiesAndVillages.slice(-8).join(' / ')}`);
  }
  return clip(parts.filter(Boolean).join(' · '), romanticDossier ? 900 : 300);
}

function formatAdoptedPetsBlock(pets, {isFixed = false} = {}) {
  return pets.slice(0, 3).map(pet => {
    const details = [
      pet.species,
      pet.coat,
      pet.temper ? `성격 ${pet.temper}` : '',
      isFixed && pet.adoptedDateLabel ? `입양일 ${pet.adoptedDateLabel}` : '',
      isFixed && pet.birthdayLabel ? `생일 ${pet.birthdayLabel}${pet.birthdayToday ? ' · 오늘 생일' : ''}` : '',
      `입양 ${pet.daysTogether}일째`,
      pet.growthStage,
      pet.favoriteFood ? `좋아하는 먹이: ${pet.favoriteFood}` : '',
    ].filter(Boolean).join(' · ');
    return clip(`「${pet.name}」(${details})`, 160);
  });
}

const PAPER_REACTION = {
  quiet: '그림은 알아보되 이번 답장에서는 언급하지 않는다.',
  asked: '편지지에 관해 직접 물은 내용에 네 말씨로 짧게 답한다.',
  optional: '본문에 먼저 답하고, 화제에 어울릴 때만 한마디 곁들인다. sender의 성격과 버릇, letter.distance에 맞춰 눈길이 간 세부 하나를 짚는다. hometown이 참이면 네 고향 풍경이다. 억지스럽거나 앞 편지와 비슷하면 생략한다.',
};

function paperGuidance(paper) {
  return [
    'playerStationery는 등반자가 골라 보낸 고급 편지지 하단의 그림이다. 지금 네가 답장을 쓰는 종이와 구별한다.',
    'town은 그림 속 마을이다. town이 없으면 지명을 추측하지 않는다. 그림만 보고 발신지, 방문 경험, 고른 이유나 비용을 단정하지 않는다. 함께한 추억은 shared에 근거가 있을 때만 꺼낸다.',
    PAPER_REACTION[paper.reaction],
    '그림 설명을 나열하거나 의례적으로 정성을 칭찬하지 않는다. 판단 기준과 필드 이름은 편지에 쓰지 않는다.',
  ].join('\n');
}

export function buildMailRequest(state, mailId, {extraGuidance = ''} = {}) {
  const mail = mailState(state);
  const entry = mail.inbox.find(m => m.id === mailId);
  if (!entry) throw new Error('요청할 편지를 찾을 수 없어.');

  const outboxEntry = playerLetterForReply(state, mail, entry);
  const playerStationery = outboxEntry?.paper;
  // 발송할 때 검증한 등반자의 원문은 마지막 질문까지 답장과 다시 쓰기에 전달한다.
  const playerLetterText = outboxEntry?.text ?? '';
  const targetName = entry.fromKind === 'fixed' || entry.fromKind === 'special'
    ? entry.from
    : (entry.fromKind === 'institution' ? INSTITUTION_MAIL_PROFILES[entry.instId]?.castName || null : null);

  const aff = targetName && entry.fromKind !== 'special' ? characterAffinities(state).get(targetName) : null;
  const tone = entry.tone || (aff ? mailTierRules(aff).tone : '정중');

  // 등반자에게서 고양이·강아지를 입양한 집(고정 인물 또는 바깥 주민)의 반려동물 목록
  const adoptedPets = (entry.fromKind === 'fixed' || entry.fromKind === 'resident')
    ? adoptedPetsFor(state, entry.from, entry.sentAt || state?.clock?.elapsedMinutes || 0)
    : [];
  const adoptedPetLines = formatAdoptedPetsBlock(adoptedPets, {isFixed: entry.fromKind === 'fixed'});

  // 이 인물과 주고받은 지난 편지의 요지 최근 5개 (최신 순)
  const pastLetters = mail.inbox
    .filter(m => m.id !== entry.id && m.from === entry.from && m.openedAt != null && letterGist(mail.bodies[m.id]))
    .sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0))
    .slice(0, 5)
    .map(m => {
      const label = m.topicId && MAIL_TOPIC_LABELS[m.topicId] ? ` [${MAIL_TOPIC_LABELS[m.topicId]}]` : '';
      const body = mail.bodies[m.id];
      const gist = clip(`${dateLineFor(state, m.sentAt)}${label}: ${letterGist(body)}`, 75);
      return body.rewriteId || body.writtenAt > m.openedAt ? `${gist} (보관 본문: ${letterText(body)})` : gist;
    });

  // 비밀 규칙: 가나안 관련 인물·기관이면 열린 단계까지만 canaanSceneRule을 넘긴다.
  let secretRule = null;
  const isCanaan = CANAAN_EXECUTIVES.includes(entry.from) || entry.instId === 'canaan';
  if (isCanaan) {
    const fakeState = {...state, encounter: CANAAN_EXECUTIVES.includes(entry.from) ? entry.from : '모세'};
    secretRule = canaanSceneRule(fakeState);
  }

  const isRomanticSender = Boolean(targetName && entry.fromKind === 'fixed' && isRomanticPartner(state, targetName));
  const isRecentStory = entry.topicId === 'recent_story' || (typeof entry.cause === 'string' && entry.cause.startsWith('story:'));
  const maxShared = isRomanticSender ? 8 : ((adoptedPetLines.length && pastLetters.length >= 3) ? 4 : 5);
  // 직접 주고받은 편지의 질문만 사용한다. 발송 뒤의 일기와 기관 명의의 편지는 제외한다.
  const personalReply = Boolean(outboxEntry);
  const personalQuestion=entry.fromKind==='fixed' && personalReply && asksForConfidence(playerLetterText,targetName);
  const currentLetter = letterReference(mail, entry);
  const memoryNotes = targetName
    ? characterMemoryLinesForPerson(state, targetName, {
        includeAdoptedPets: entry.fromKind !== 'fixed' || !adoptedPetLines.length,
        query: personalReply ? playerLetterText : '',
        queryDay: personalReply ? adventureDay(state.clock,outboxEntry.sentAt) : undefined,
        throughDay: adventureDay(state.clock,entry.sentAt),
      }).filter(line => !currentLetter(line)).map(line => clip(`[기억 쪽지] ${line}`, 220))
    : [];
  const romanticArchiveNotes = isRomanticSender
    ? romanticMemoryLinesForPerson(state, targetName, {
        query: playerLetterText,
        maxArchiveLines: 8,
      }).filter(line => !currentLetter(line)).map(line => clip(line, 260))
    : [];
  const porchMemories=targetName ? porchMemoryLinesForPerson(state,targetName,{limit:isRomanticSender ? 6 : 4,max:260,query:playerLetterText}) : [];
  const shared = targetName
    ? [
        ...memoryNotes,
        ...romanticArchiveNotes,
        ...porchMemories,
        ...sharedSceneExcerpts(state, targetName, playerLetterText, {
          seedKey: entry.id,
          isRecentStory,
          maxCount: Math.max(isRomanticSender ? 3 : 1, maxShared - porchMemories.length),
        }),
      ]
    : [];

  const pastLines = targetName ? senderPastLines(state, targetName) : [];
  const apptDate = entry.fromKind !== 'special' && entry.appointment ? formatAppointmentDay(state, entry.appointment) : '';
  const must = (Array.isArray(entry.must) ? entry.must : []).map(line => {
    if (!apptDate || typeof line !== 'string') return line;
    if (/^\d{1,2}월\s*\d{1,2}일(?=\s+(?:아침|낮|저녁)(?:\s|에).*(?:약속을 수락했다|만나자고 청했다))/u.test(line)) {
      return line.replace(/^\d{1,2}월\s*\d{1,2}일/u, apptDate);
    }
    if (/^독립 활동 때문에 약속을\s+\d{1,2}월\s*\d{1,2}일(?=\s+(?:아침|낮|저녁))/u.test(line)) {
      return line.replace(/^(독립 활동 때문에 약속을\s+)\d{1,2}월\s*\d{1,2}일/u, `$1${apptDate}`);
    }
    return line;
  });

  // 플레이어가 짧은 안부만 보낸 답장일 때는 NPC가 먼저 능동적인 화제·질문을 하나 덧붙이도록 유도한다.
  let replyHook = null;
  const taciturn = tone === '차갑고 짧게' || entry.from === '사공묵' || entry.from === '편도아';
  if (entry.kind === 'reply' && entry.fromKind === 'fixed' && !taciturn && !must.length && playerStationery?.reaction !== 'asked') {
    if (playerLetterText.length < 120) {
      const hook = pickProactiveTopic(state, entry.from, {tone, seed: hash32(entry.id), pets: adoptedPets, travellingTogether: Boolean(entry.travellingTogether)});
      replyHook = hook.prompt;
    }
  }

  const topicLabel = entry.topicId && MAIL_TOPIC_LABELS[entry.topicId] ? MAIL_TOPIC_LABELS[entry.topicId] : null;

  const priorBonds=entry.fromKind==='fixed' ? memoriesFor(state.player,[targetName]) : [];
  const context = {
    ...(priorBonds.length ? {priorBonds} : {}),
    letter: {
      kind: entry.kind,
      length: lengthGuide(entry, tone),
      distance: letterDistance(tone),
      ...(entry.travellingTogether ? {travellingTogether: true} : {}),
      dateLine: dateLineFor(state, entry.sentAt),
      signatureName: entry.from,
      ...(outboxEntry?.handDelivered ? {receivedByHand:true} : {}),
      ...(entry.handDelivered ? {delivery:'등반자에게 답장을 손으로 건넴'} : {}),
      ...(entry.courier === 'kuduni' ? {delivery: kuduniDescription(state)} : {}),
      ...(topicLabel ? {topic: topicLabel} : {}),
      ...(replyHook ? {replyHook} : {}),
    },
    sender: buildSenderBlock(state, entry, {adoptedPets}),
    ...(personalQuestion ? {privateTalk:privateConversation(targetName,aff,state.player,playerLetterText)} : {}),
    senderNow: buildSenderNowBlock(state, entry),
    recipient: buildRecipientBlock(state),
    bond: buildBondBlock(state, entry, {adoptedPets}),
    ...(adoptedPetLines.length ? {adoptedPets: adoptedPetLines} : {}),
    ...(pastLines.length ? {senderPastLines: pastLines} : {}),
    shared,
    heard: buildHeardNews(state, entry, {playerLetterText}),
    ...(playerLetterText ? {playerLetter: playerLetterText} : {}),
    ...(playerStationery ? {playerStationery} : {}),
    ...(pastLetters.length ? {pastLetters} : {}),
    must,
    enclosed: entry.fromKind === 'special' ? null : (entry.enclosed ? entry.enclosed.reason || entry.enclosed.id : null),
    appointment: entry.fromKind === 'special' ? null : (entry.appointment
      ? `${apptDate} ${entry.appointment.slot} · ${placeById[entry.appointment.place]?.name || entry.appointment.place} (${entry.appointment.status === 'confirmed' ? '확정' : '제안'})`
      : null),
    ...(secretRule ? {secretRule} : {}),
  };

  const guidance = String(extraGuidance || '').trim();
  const system = [
    priorBonds.length && MEMORY_RULE,
    LETTER_SYSTEM_PROMPT,
    outboxEntry?.handDelivered && '등반자가 네게 직접 건넨 편지에 답한다. 건네받은 편지에 우편 배달이나 기다린 시간을 지어내지 않는다.',
    guidance && `\n[다시 쓰기 추가 지침]\n${clip(guidance, 600)}`,
    playerStationery && paperGuidance(playerStationery),
    personalQuestion && '보낸 이의 개인사는 privateTalk에 열린 범위만 말한다. 비어 있으면 그 인물의 말씨로 거절한다. 다른 인물이나 기관의 비밀을 추측하지 않는다.',
  ].filter(Boolean).join('\n');

  let prompt = JSON.stringify(context);
  const mailSceneLimit = effectiveSceneLimit(isRomanticSender);
  const mailTooLong = () => system.length + prompt.length > mailSceneLimit;
  for (const list of [context.heard, context.pastLetters, context.senderPastLines, context.shared, context.adoptedPets]) {
    while (Array.isArray(list) && list.length && mailTooLong()) {
      list.pop();
      prompt = JSON.stringify(context);
    }
  }
  if (mailTooLong() && context.sender?.background) {
    context.sender = {...context.sender, background: clip(context.sender.background, 240)};
    prompt = JSON.stringify(context);
  }

  return {
    system,
    prompt,
    context,
    useGuide: Boolean(mail.settings.useGuide),
    letterModel: mail.settings.letterModel || 'scene',
    ...(isRomanticSender ? {extendedMemory: true} : {}),
  };
}
