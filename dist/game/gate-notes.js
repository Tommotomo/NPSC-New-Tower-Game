// 뒤뜰 7번째 갈피 「평상」 핵심 규칙.
// 아직 가깝지 않은 고정 인물(28명, 호감 -29~29)이 아침 6시마다 부탁 쪽지를 꽂고,
// 쪽지함에 물건을 넣으면 다음 아침 6시 답례 쪽지(답례품 · 숨은 취향 1 · 정본 인연 1),
// 그다음 아침 평상(대문 앞) 방문 → 「트인 사이」로 이어진다.
// 맞이와 짧은 대화도 이 창 안에서 끝난다. 본편 턴 · 시계 · 현장 인물은 바꾸지 않는다.
import {mentionsPorch,porchDialogue} from './porch-dialogue.js';
import {porchTrayCap} from './yard-upgrades-data.js';
import {depositPorchRewards,porchRewards,validRewardList} from './porch-rewards.js';
import {
  GATE_AGAIN_COOLDOWN_DAYS,
  GATE_BOARD_LIMIT,
  GATE_CATEGORIES,
  GATE_EXPIRE_DAYS,
  GATE_LOG_LIMIT,
  GATE_MORNING_HOUR,
  GATE_NOTE_BY_PERSON,
  GATE_NOTES_28,
  GATE_PAPERS,
  GATE_PEOPLE_SET,
  GATE_VISIT_WAIT_DAYS,
  PORCH_CATCHUP_SLOTS,
  PORCH_CLOSE_REST_DAYS,
  PORCH_DAILY_GUEST_CAP,
  PORCH_DECO_SLOTS,
  PORCH_FREQUENCIES,
  PORCH_DROPIN_STAY_MIN,
  PORCH_GUEST_REST_DAYS,
  PORCH_PROP_BY_ID,
  PORCH_PROPS,
  PORCH_RARE_GUEST,
  PORCH_REACT,
  PORCH_SPECIAL_GUESTS,
  PORCH_SLOTS,
  PORCH_SLOT_HOURS,
  PORCH_TONE_LINES,
  PORCH_TRAY_MAX,
  PORCH_TRAY_SLOTS,
  TASTE_LABELS,
  TASTE_SHORT_LABELS,
  gateItemName,
  gateNoteBody,
  hasPorchTeaLetter,
  hasMetPorchSpecial,
  initialGate,
  isGateOpenBond,
  isTeaTrayItem,
  isWarmTeaItem,
  itemMatchesCategory,
  itemMatchesWish,
  porchDecoIds,
  porchFrequency,
  porchGuestProfile,
  restoreGate,
  teaItemQuality,
  teaItemTasteTag,
} from './gate-notes-data.js';
import {castCanon} from './cast-canon-data.js';
import {characterAffinities} from './affinity.js';
import {tasteProfileFor} from './gift-system.js';
import {partyRoster,travellingParty} from './party.js';
import {npcOnActivity} from './npc-activities.js';
import {canaanSecretStage} from './canaan.js';
import {homeCitySpec,isAtHomeCity} from './home-city.js';
import {atBackyard,catRoster,josa} from './cats.js';
import {labOpen,yardBlock,yardHome,yardOpen} from './yard.js';
import {ranchOpen} from './ranch.js';
import {backyardDay,backyardMinutes,isRainyWeather,isSnowyWeather,worldTime,worldWeather} from './world-clock.js';
import {porchMemoryLinesForPerson} from './porch-memory.js';

export {
  GATE_BOARD_LIMIT,
  GATE_CATEGORIES,
  GATE_NOTE_BY_PERSON,
  GATE_NOTES_28,
  GATE_PAPERS,
  PORCH_DAILY_GUEST_CAP,
  PORCH_DECO_SLOTS,
  PORCH_PROPS,
  PORCH_RARE_GUEST,
  PORCH_SLOTS,
  PORCH_TRAY_MAX,
  PORCH_TRAY_SLOTS,
  TASTE_SHORT_LABELS,
  gateItemName,
  hasPorchTeaLetter,
  isGateOpenBond,
  isWarmTeaItem,
  teaItemQuality,
  teaItemTasteTag,
} from './gate-notes-data.js';

const DAY_MINUTES = 24 * 60;
const CAST_BY_NAME = new Map(castCanon.map(c=>[c.name,c]));
const CANAAN_SPOILER_RE = /세뇌|여동생|가짜\s*오빠|기억을\s*잃은/u;

const plain = v=>Boolean(v) && typeof v==='object' && !Array.isArray(v);

function hash32(text) {
  let h=2166136261;
  for (let i=0; i<text.length; i++) h=Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function gateOf(state) {
  return state?.tower?.yard?.gate || null;
}

function ensureGate(state) {
  const yard=state?.tower?.yard;
  if (!plain(yard)) return null;
  restoreGate(yard);
  return yard.gate;
}

export function updatePorchSettings(state, patch={}) {
  if (!state || state.pendingReply) return null;
  const changesFrequency=typeof patch.frequency==='string' && Object.hasOwn(PORCH_FREQUENCIES, patch.frequency);
  const changesNotifications=typeof patch.notifications==='boolean';
  if (!changesFrequency && !changesNotifications) return null;
  const g=ensureGate(state);
  if (!g) return null;
  // 설정을 바꿔도 오늘 방문 수 · 손님 쉼 · 이미 한 판정은 초기화하지 않는다.
  if (changesFrequency) g.settings.frequency=patch.frequency;
  if (changesNotifications) g.settings.notifications=patch.notifications;
  return {...g.settings};
}

export function pushGateLog(state, text) {
  const g=ensureGate(state);
  if (!g) return text;
  const line=String(text || '').slice(0,240);
  if (!line) return '';
  g.log.unshift(line);
  g.log.length=Math.min(g.log.length,GATE_LOG_LIMIT);
  const y=state?.tower?.yard;
  if (Array.isArray(y?.log)) {
    y.log.unshift(('평상 · '+line).slice(0,240));
    y.log.length=Math.min(y.log.length,20);
  }
  return line;
}

// ------------------------------------------------------------------ 시각 · 시설 판정

// 평상의 날짜(쪽지 · 손님 쉼 · 하루 손님 수 · 시간대 판정)는 텃밭 · 주방 · 목장과 같은 뒤뜰 날짜를 쓴다.
// 설정에서 날짜를 앞으로 바꾸면 함께 넘어가고, 뒤로 바꿔도 되감기지 않는다. 시각 · 시간대는 화면 시계를 따른다.
// (기록 줄의 day · 최근 만남 판정은 다른 기록과 맞추려고 모험 날짜 그대로 둔다.)
function porchTime(state) {
  const t=worldTime(state);
  return {...t, day:backyardDay(state.clock) + 1};
}

// 현재 화면 시계 기준 가장 최근에 지난 아침 6시의 날짜 인덱스.
export function gateMorningDay(state) {
  const t=porchTime(state);
  return t.hour < GATE_MORNING_HOUR ? t.day - 1 : t.day;
}

// 다음 아침 6시까지의 뒤뜰 분 (ranch-shipping.js nextPickupAt과 동일 규칙).
export function nextGateMorningAt(state) {
  const {hour,minute}=porchTime(state);
  let until=(GATE_MORNING_HOUR*60-(hour*60+minute)+DAY_MINUTES)%DAY_MINUTES;
  if (until===0) until=DAY_MINUTES;
  return backyardMinutes(state.clock)+until;
}

export function gateFacilityOpen(state, category) {
  const spec=GATE_CATEGORIES[category];
  if (!spec) return false;
  if (spec.facility==='yard') return yardOpen(state);
  if (spec.facility==='ranch') return ranchOpen(state);
  if (spec.facility==='lab') return labOpen(state);
  if (spec.facility==='pet') return yardOpen(state) && catRoster(state).some(r=>r.owned);
  return false;
}

// 평상 방문은 0층 문턱도시 또는 플레이어 주거 도시에서만 맞이할 수 있다.
export function canReceivePorchVisitHere(state) {
  return atBackyard(state) || isAtHomeCity(state);
}

// 동행은 아니어도 현재 장면에 있는 사람을 동시에 평상에 앉히지 않는다.
// 같이 사는 동거인도 자기 집 평상의 손님이 아니다.
export function porchUnavailablePeople(state) {
  return new Set([...travellingParty(state),...(state.scenePeople || []),...(state.collaborators || []),state.encounter,state.companion,yardHome(state).mate]);
}

// ------------------------------------------------------------------ 인연 공개 (가나안 비밀 단계 준수)

function resolveCanonRel(state, person) {
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const cast=CAST_BY_NAME.get(person);
  const rels=Array.isArray(cast?.relationships) ? cast.relationships : [];
  if (!rels.length) return null;
  const allowSecret=canaanSecretStage(state) >= 4;
  const safe=rels.filter(r=>allowSecret || !CANAAN_SPOILER_RE.test(r.note || ''));
  if (!safe.length) return null;
  const picked=safe.find(r=>r.name===entry?.relTarget) || safe[0];
  return {with:picked.name, note:picked.note};
}

function personHomePlaces(person) {
  const cast=CAST_BY_NAME.get(person);
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const set=new Set();
  if (entry?.homePlace) set.add(entry.homePlace);
  if (cast?.hometown?.place) set.add(cast.hometown.place);
  for (const h of cast?.haunts || []) set.add(h);
  return set;
}

function metRecently(state, person, withinDays=7) {
  const curDay=worldTime(state).day;
  const log=state?.log || [];
  for (let i=log.length-1; i>=0 && i>=log.length-160; i--) {
    const line=log[i];
    if (!line) continue;
    const hit=line.person===person || line.speaker===person ||
      (Array.isArray(line.people) && line.people.includes(person)) ||
      (line.giftAction?.person===person);
    if (!hit) continue;
    if (Number.isFinite(line.day)) return curDay-line.day <= withinDays;
    return true;
  }
  return false;
}

// ------------------------------------------------------------------ 후보 선별 · 또 부탁 생성

function activeRequests(g) {
  return (g?.board || []).filter(n=>n.kind==='first' || n.kind==='again');
}

function pickAgainSpec(state, person, day) {
  const entry=GATE_NOTE_BY_PERSON.get(person);
  const openFallback=['tea','bread','sweet','crop','hearty','soup','flora','fiber','ranch_food','tool']
    .filter(cat=>gateFacilityOpen(state,cat));
  const charCats=(Array.isArray(entry?.againCats) ? entry.againCats : [entry?.category])
    .filter(cat=>cat && cat!=='pet' && gateFacilityOpen(state,cat));
  const pool=charCats.length ? charCats : (openFallback.length ? openFallback : ['tea']);
  const cat=pool[hash32(`${state.id || 'slot'}|gate-again-cat|${day}|${person}`) % pool.length];
  const qty=cat==='crop' ? 2 : 1;
  const catLabel=GATE_CATEGORIES[cat]?.label || '물건';
  const templates=Array.isArray(entry?.againTemplates) && entry.againTemplates.length
    ? entry.againTemplates
    : ['지난번엔 고마웠어요. 혹시 남는 {cat} {qty}개쯤 있으면 쪽지함에 부탁해도 될까요.'];
  const tpl=templates[hash32(`${state.id || 'slot'}|gate-again-tpl|${day}|${person}`) % templates.length];
  return {
    cat,
    qty,
    body:tpl.replaceAll('{cat}', catLabel).replaceAll('{qty}', String(qty)),
  };
}

function selectMorningCandidate(state, g, morningDay) {
  if (!yardOpen(state)) return null;
  // 아침 6시 쪽지는 최대 2장까지, 3번째 자리는 찻자리 손님 몫으로 남긴다.
  if (activeRequests(g).length >= 2) return null;

  const roster=partyRoster(state);
  const known=new Set(roster.known || []);
  const party=new Set([...travellingParty(state),yardHome(state).mate]);
  const affinities=characterAffinities(state);
  const homeCityId=homeCitySpec(state)?.cityId || null;

  const onBoard=new Set(g.board.map(n=>n.from));
  const inBox=new Set(g.box.map(b=>b.from));

  const candidates=[];
  for (const entry of GATE_NOTES_28) {
    const name=entry.person;
    if (!known.has(name) && !affinities.has(name)) continue;
    if (party.has(name)) continue;
    if (npcOnActivity(state,name)) continue;
    if (onBoard.has(name) || inBox.has(name)) continue;

    const aff=affinities.get(name) || {score:0};
    const score=aff.score ?? 0;
    // 대상: 호감 -29 ~ 29. -30 이하는 경계(사과 편지 쪽), 30 이상은 동료(졸업).
    if (score < -29 || score >= 30) continue;

    const st=g.steps[name];
    const step=st?.step ?? 0;
    // 이미 답례 수령(2) 또는 대문 방문 대기(3) 중이면 새 부탁을 꽂지 않는다.
    if (step===2 || step===3) continue;

    if (step < 4) {
      if (!gateFacilityOpen(state, entry.category)) continue;
      candidates.push({
        person:name,
        kind:'first',
        cold:score < 0,
        priorityFirst:1,
        priorityRecent:metRecently(state,name,7) ? 1 : 0,
        priorityHome:homeCityId && personHomePlaces(name).has(homeCityId) ? 1 : 0,
        tie:hash32(`${state.id || 'slot'}|gate|${morningDay}|${name}`),
      });
    } else {
      // 트인 사이: 7일 간격 「또 부탁」 (동료 30 미만일 때만).
      const lastAgain=g.again[name] ?? -999;
      if (morningDay - lastAgain < GATE_AGAIN_COOLDOWN_DAYS) continue;
      if (!yardOpen(state)) continue;
      candidates.push({
        person:name,
        kind:'again',
        cold:false,
        priorityFirst:0,
        priorityRecent:metRecently(state,name,7) ? 1 : 0,
        priorityHome:homeCityId && personHomePlaces(name).has(homeCityId) ? 1 : 0,
        tie:hash32(`${state.id || 'slot'}|gate|${morningDay}|${name}`),
      });
    }
  }

  if (!candidates.length) return null;
  candidates.sort((a,b)=>
    (b.priorityFirst - a.priorityFirst) ||
    (b.priorityRecent - a.priorityRecent) ||
    (b.priorityHome - a.priorityHome) ||
    (a.tie - b.tie)
  );
  return candidates[0];
}

// ------------------------------------------------------------------ 아침 6시 정산 (ranch-shipping.js 패턴)

function appendGateSystemLog(state, text, gateAction=null) {
  if (!Array.isArray(state?.log)) return;
  const entry={
    id:globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `gate-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,
    role:'system',
    place:state.place || 'tower0',
    turn:state.turn ?? 0,
    day:worldTime(state).day,
    text,
    ...(gateAction ? {gateAction} : {}),
  };
  state.log.push(entry);
}

function rememberGateNote(state, note) {
  appendGateSystemLog(state, `평상 부탁 쪽지 · ${note.from}: ${gateNoteBody(note)}`,
    {person:note.from,kind:'note',noteId:note.id,noteText:gateNoteBody(note)});
}

// 정산 대상이 있는지(열 때 불필요한 저장을 피하기 위한 확인).
export function gateSettlementDue(state) {
  if (!yardOpen(state) || !state?.clock) return false;
  const g=gateOf(state);
  if (!g) return true;
  const now=backyardMinutes(state.clock);
  if (g.box.some(b=>b.settleAt <= now)) return true;
  if (gateMorningDay(state) > g.lastMorning) return true;
  if (g.lastSlotKey !== porchSlotKey(state)) return true;
  if (porchBeatDue(g, now)) return true;
  return porchRerollDue(state, g, porchSlotKey(state));
}

// 들락날락: 게임 시간 1시간마다 한 번 · 머물던 손님이 일어날 때가 됐을 때.
function porchBeatKey(now) { return String(Math.floor(now / 60)); }
function porchBeatDue(g, now) {
  if (g.beatKey !== porchBeatKey(now)) return true;
  return (g.guests || []).some(x=>Number.isSafeInteger(x.leaveAt) && x.leaveAt <= now);
}

// 이번 시간대 판정 뒤 차림이 좋아졌는지(확률이 1%p 넘게 올랐고, 이번 시간대에 온 손님이 아직 없음).
function porchRerollDue(state, g, curKey) {
  const roll=g.slotRoll;
  if (!roll || roll.key!==curKey || !Number.isFinite(roll.p)) return false;
  if (porchSlotUsed(state,g,curKey)) return false;
  return porchChance(state) > roll.p + 0.01;
}

// ------------------------------------------------------------------ 찻자리 시간대 판정 · 끌림 · 손님

export function porchSlotIndex(state) {
  if (!state?.clock) return 1;
  const p=porchTime(state).period;
  const idx=PORCH_SLOTS.indexOf(p);
  return idx>=0 ? idx : 1;
}

// 새벽(0~5시)의 밤은 전날 밤과 같은 시간대로 친다.
export function porchSlotKey(state) {
  if (!state?.clock) return '';
  const t=porchTime(state);
  const idx=porchSlotIndex(state);
  return `${idx===3 && t.hour<5 ? t.day-1 : t.day}:${idx}`;
}

function slotOrdinal(key) {
  const [d,i]=String(key || '').split(':').map(Number);
  return Number.isSafeInteger(d) && Number.isSafeInteger(i) ? d*4+i : null;
}

function porchSlotUsed(state,g,key) {
  if (g.arrivalSlots?.[key]) return true;
  const t=porchTime(state), index=porchSlotIndex(state), current=key===porchSlotKey(state);
  if ((g.guests || []).some(guest=>guest.arrivedSlot===key
      || (current && guest.arrivedSlot===`${t.day}:${index}`))) return true;
  if (g.dropSlot?.key===key && g.dropSlot.n>0) return true;
  if (g.arrivalSlots!==undefined || !current) return false;
  // 옛 저장에서 이미 떠났거나 맞이한 손님도 같은 시간대 재방문의 구실이 되지 않는다.
  const age=(t.hour*60+t.minute-PORCH_SLOT_HOURS[index]*60+DAY_MINUTES)%DAY_MINUTES;
  const now=backyardMinutes(state.clock), start=now-age;
  return (g.traces || []).some(trace=>trace.day===t.day && trace.slot===index)
    || Object.values(g.steps || {}).some(visit=>visit?.step>=3 && Number.isSafeInteger(visit.at) && visit.at>=start && visit.at<=now);
}

function recordPorchArrival(g,key) {
  g.arrivalSlots={...(g.arrivalSlots || {}),[key]:true};
  // 시각을 뒤로 고치거나 자정을 지나도 같은 시간대 한도가 되살아나지 않게 최근 사흘을 보관한다.
  g.arrivalSlots=Object.fromEntries(Object.entries(g.arrivalSlots)
    .sort(([a],[b])=>slotOrdinal(b)-slotOrdinal(a)).slice(0,12));
}

function arrivePromisedPorchGuest(state,g,mDay,now,key,summary) {
  if (porchSlotUsed(state,g,key)) return;
  const party=porchUnavailablePeople(state);
  const waiting=Object.entries(g.steps).filter(([person,rec])=>rec?.step===2 && Number.isSafeInteger(rec.replyDay)
    && mDay>rec.replyDay && !party.has(person) && !npcOnActivity(state,person));
  waiting.sort(([a,x],[b,y])=>x.replyDay-y.replyDay || (x.at || 0)-(y.at || 0) || a.localeCompare(b,'ko'));
  const next=waiting[0];
  if (!next) return;
  const [person,rec]=next;
  rec.step=3; rec.at=now; rec.visitUntil=mDay+GATE_VISIT_WAIT_DAYS; rec.visitSlot=key;
  recordPorchArrival(g,key);
  summary.arrivals.push(person);
  pushGateLog(state,`${josa(person,'이','가')} 평상 대문 앞에 찾아왔다`);
}

function porchWeatherKey(state) {
  if (!state?.clock) return 'clear';
  const t=porchTime(state);
  const w=worldWeather(state);
  const winter=t.month===12 || t.month<=2;
  if (isRainyWeather(w.id)) return winter ? 'snow' : 'rain';
  if (isSnowyWeather(w.id)) return 'snow';
  if (w.id==='windy') return 'wind';
  if (w.id==='mist') return 'mist';
  return 'clear';
}

export function porchSmells(state) {
  const g=gateOf(state) || initialGate();
  const m={};
  for (const t of g.tea?.tray || []) {
    if (!t?.itemId) continue;
    const tag=teaItemTasteTag(t.itemId);
    m[tag]=(m[tag] || 0) + (t.fresh && isWarmTeaItem(t.itemId) ? 2 : 1);
  }
  for (const id of porchDecoIds(g.tea?.deco)) {
    const p=PORCH_PROP_BY_ID.get(id);
    if (p?.tag) m[p.tag]=(m[p.tag] || 0) + 1;
  }
  return m;
}

export function porchAttraction(state) {
  const g=gateOf(state) || initialGate();
  const deco=g.tea?.deco || {};
  let T=0;
  for (const t of g.tea?.tray || []) {
    if (!t?.itemId) continue;
    T += 3;
    if (teaItemQuality(t.itemId) >= 2) T += 1;
    if (t.fresh && isWarmTeaItem(t.itemId)) T += 1;
  }
  T += porchDecoIds(deco).length * 2;
  const wx=porchWeatherKey(state);
  if (wx==='snow') T = Math.round(T * 0.7);
  return T;
}

export function porchChance(state, slotIdx=porchSlotIndex(state)) {
  const g=gateOf(state) || initialGate();
  if (slotIdx===3 && !g.tea?.deco?.light) return 0;
  const T=porchAttraction(state);
  let p=Math.min(0.75, 0.10 + 0.04 * T);
  const hasTray=(g.tea?.tray || []).some(Boolean);
  if (!hasTray) p *= 0.4;
  return Math.min(0.95, p * PORCH_FREQUENCIES[porchFrequency(state)].chance);
}

function hashUnit(text) {
  return hash32(text) / 4294967296;
}

function recordPorchBook(g, person, day, slotIdx, kind, likedItem=null) {
  if (!GATE_PEOPLE_SET.has(person)) return;
  const slotName=PORCH_SLOTS[slotIdx] || '낮';
  const cur=g.book[person] || {firstDay:day, visits:0, met:false, liked:[], slots:[], reveals:[]};
  cur.visits = (cur.visits || 0) + 1;
  if (kind==='met') cur.met=true;
  if (!Array.isArray(cur.slots)) cur.slots=[];
  if (!cur.slots.includes(slotName)) cur.slots.push(slotName);
  if (!Array.isArray(cur.liked)) cur.liked=[];
  if (likedItem && !cur.liked.includes(likedItem)) cur.liked.push(likedItem);
  if (!Array.isArray(cur.reveals)) cur.reveals=[];
  g.book[person]=cur;
}

function bestTrayIndexFor(g, person) {
  const prof=tasteProfileFor(person);
  let best=0, bi=-1;
  (g.tea?.tray || []).forEach((t,i)=>{
    if (!t?.itemId) return;
    const tag=teaItemTasteTag(t.itemId);
    const s=prof.loves.includes(tag) ? 3 : prof.likes.includes(tag) ? 2 : prof.dislikes.includes(tag) ? -1 : 1;
    if (s > best) { best=s; bi=i; }
  });
  return bi;
}

function consumeTraySlot(g, idx) {
  if (!Array.isArray(g.tea?.tray) || idx<0 || idx>=g.tea.tray.length) return null;
  const t=g.tea.tray[idx];
  if (!t) return null;
  const itemId=t.itemId;
  g.tea.tray[idx]=t.qty > 1 ? {...t, qty:t.qty - 1} : null;
  g.tea.itemId=g.tea.tray.find(Boolean)?.itemId || null;
  return itemId;
}

function archiveReply(g,note) {
  if (note.kind!=='reply') return;
  g.replies=[note,...(g.replies || []).filter(n=>n.id!==note.id)].slice(0,80);
}

// 지급이 끝난 쪽지만 기록으로 옮긴다. 진행 중인 부탁이나 접수품은 자리를 지킨다.
function makeBoardRoom(g) {
  while (g.board.length>=GATE_BOARD_LIMIT) {
    const oldest=g.board.filter(n=>n.kind==='reply').sort((a,b)=>a.postedAt-b.postedAt)[0];
    if (!oldest) return false;
    archiveReply(g,g.board.splice(g.board.indexOf(oldest),1)[0]);
  }
  return true;
}

function postTeaNoteIfRoom(state, g, person, day, slotIdx) {
  if (!GATE_PEOPLE_SET.has(person)) return false;
  if (g.board.some(n=>n.from===person) || g.box.some(b=>b.from===person)) return false;
  const st=g.steps[person];
  if ((st?.step ?? 0) >= 1) return false;
  const entry=GATE_NOTE_BY_PERSON.get(person);
  if (!entry || !gateFacilityOpen(state, entry.category)) return false;
  const aff=characterAffinities(state).get(person);
  const score=aff?.score ?? 0;
  if (score < -29 || score >= 30 || !makeBoardRoom(g)) return false;
  const now=backyardMinutes(state.clock);
  g.board.push({
    id:`gate-tea:${day}:${slotIdx}:${person}`,
    from:person,
    kind:'first',
    src:'tea',
    cat:entry.category,
    qty:entry.qty,
    postedAt:day,
    postedSlot:slotIdx,
    cold:score < 0,
    paper:entry.paper,
  });
  if (!g.steps[person]) g.steps[person]={step:0, at:now};
  rememberGateNote(state, g.board.at(-1));
  return true;
}

// 같은 사람의 미답 인사는 한 장만 둔다. 방명록을 읽거나 방문 흔적을 치워도 사라지지 않는다.
function leavePorchGreeting(g,person,visitKey,kind='tea') {
  const entries=g.greetings ??= [];
  const prior=entries.findIndex(row=>row.person===person);
  if (prior!==-1) {
    if (!entries[prior].choice || entries[prior].visitKey===visitKey) return;
    entries.splice(prior,1);
  }
  entries.unshift({person,visitKey,kind,choice:''});
}

function leaveOnePorchGuest(state, g, gst, day, slotIdx) {
  if (!gst.done?.share && !porchUnavailablePeople(state).has(gst.person)) {
    const key=gst.arrivedSlot || g.lastSlotKey || porchSlotKey(state);
    autoServeTea(state,g,gst,day,slotIdx,key);
  }
  if (!gst.done?.talk) leavePorchGreeting(g,gst.person,gst.arrivedSlot || g.lastSlotKey || porchSlotKey(state));
  if (gst.close || !GATE_PEOPLE_SET.has(gst.person)) {
    g.restClose={...(g.restClose || {}), [gst.person]:day + PORCH_CLOSE_REST_DAYS};
    pushGateLog(state, `단골 ${josa(gst.person,'이','가')} 평상에서 일어났다`);
    return;
  }
  g.rest[gst.person]=day + PORCH_GUEST_REST_DAYS;
  const bookRec=g.book[gst.person];
  const isFirstVisit=Boolean(gst.first) || (bookRec?.visits ?? 0) <= 1;
  if (isFirstVisit && postTeaNoteIfRoom(state, g, gst.person, day, slotIdx)) {
    pushGateLog(state, `${josa(gst.person,'이','가')} 평상을 떠나며 코르크판에 첫 부탁 쪽지를 남겼다`);
  } else {
    pushGateLog(state, `${josa(gst.person,'이','가')} 평상에서 조용히 일어났다`);
  }
}

function leavePorchGuests(state, g, day, prevSlotIdx) {
  if (!Array.isArray(g.guests) || !g.guests.length) return [];
  const left=[];
  for (const gst of g.guests) {
    if (gst.rare) {
      if (!gst.done?.specialTalk && PORCH_SPECIAL_GUESTS.some(spec=>spec.name===gst.person && spec.activity)) {
        leavePorchGreeting(g,gst.person,gst.arrivedSlot || g.lastSlotKey || porchSlotKey(state),'special');
      }
      continue;
    }
    leaveOnePorchGuest(state, g, gst, day, prevSlotIdx);
    left.push(gst.person);
  }
  g.guests=[];
  return left;
}

// 들락날락 한 박자: 머문 시간이 다 된 손님은 일어나고, 자리가 비어 있으면 끌림만큼 새 손님이 잠깐 들른다.
// 이번 시간대에 아직 아무도 오지 않았을 때만 추가 방문을 시도한다.
function porchBeat(state, g, day, slotIdx, slotKey, now, summary) {
  const staying=[];
  for (const gst of g.guests || []) {
    if (Number.isSafeInteger(gst.leaveAt) && gst.leaveAt <= now && !gst.rare) {
      leaveOnePorchGuest(state, g, gst, day, slotIdx);
      summary.teaLeft.push(gst.person);
    } else staying.push(gst);
  }
  g.guests=staying;
  const beatKey=porchBeatKey(now);
  if (g.beatKey === beatKey) return;
  g.beatKey=beatKey;
  if (!g.dropSlot || g.dropSlot.key !== slotKey) g.dropSlot={key:slotKey, n:0};
  if (g.dropSlot.n >= PORCH_FREQUENCIES[porchFrequency(state)].dropIns) return;
  if (porchSlotUsed(state,g,slotKey)) return;
  if (!canReceivePorchVisitHere(state)) return;
  const seated=g.guests.filter(x=>!x.rare).length;
  if (seated >= 2) return;
  const p=porchChance(state, slotIdx);
  const gate=seated ? p * 0.4 : p;
  const before=new Set(g.guests.map(x=>x.person));
  const res=rollPorchSlot(state, g, day, slotIdx, {gate, salt:'|d' + beatKey, dropIn:true, slotKey});
  const stay=PORCH_DROPIN_STAY_MIN + Math.floor(hashUnit(`stay|${state.id || ''}|${beatKey}`) * 61);
  let n=0;
  for (const gst of g.guests) {
    if (before.has(gst.person) || gst.rare) continue;
    gst.dropIn=true;
    gst.leaveAt=now + stay;
    n += 1;
  }
  if (n) g.dropSlot={key:slotKey, n:g.dropSlot.n + n};
  summary.teaArrivals.push(...res.arrived);
  summary.teaTraces.push(...res.traced);
}

// 평상을 열지 않은 채 지나가도 직접 나눈 다과와 똑같이 처리한다. 손님이 싫어하는 것은 건드리지 않는다.
function autoServeTea(state,g,gst,day,slot,slotKey) {
  const person=gst.person;
  const idx=bestTrayIndexFor(g,person);
  if (idx<0 && gst.arrivedSlot) return;
  if (idx>=0) serveTea(state,g,gst,idx,slotKey,true);
  const share=gst.done?.share;
  g.traces.push({person,day,slot,ate:share?.item || null,points:share?.points || 0,
    reaction:share?.label || '',line:share?.line || '',rewards:share?.rewards || []});
  if (g.traces.length>12) g.traces.shift();
  if (!share) pushGateLog(state, `${josa(person,'이','가')} 평상에서 쉬고 갔다`);
}

function rollPorchSlot(state, g, day, slotIdx, opts={}) {
  const arrived=[];
  const traced=[];
  const slotKey=opts.slotKey || `${day}:${slotIdx}`;
  if (porchSlotUsed(state,g,slotKey)) return {arrived,traced};
  const key=`slot|${state.id || 'slot'}|${day}|${slotIdx}`;
  const p=porchChance(state, slotIdx);
  const gateP=Number.isFinite(opts.gate) ? opts.gate : p;
  const r1=hashUnit(key + '|a' + (opts.salt || ''));
  const dailyCap=PORCH_FREQUENCIES[porchFrequency(state)].dailyCap;
  if (gateP <= 0 || r1 >= gateP || g.todayCount >= dailyCap) {
    return {arrived, traced};
  }

  const roster=partyRoster(state);
  const known=new Set(roster.known || []);
  const party=porchUnavailablePeople(state);
  const affinities=characterAffinities(state);
  const smells=porchSmells(state);
  const smellTags=Object.keys(smells);
  const trayTags=(g.tea?.tray || []).filter(Boolean).map(t=>teaItemTasteTag(t.itemId));
  const decoCount=porchDecoIds(g.tea?.deco).length;
  const trayCount=(g.tea?.tray || []).filter(Boolean).length;
  const wx=porchWeatherKey(state);
  const atPorch=!opts.trace && canReceivePorchVisitHere(state);

  const candidates=[];
  for (const entry of GATE_NOTES_28) {
    const name=entry.person;
    if (party.has(name) || npcOnActivity(state, name)) continue;
    if ((g.rest?.[name] ?? -999) > day) continue;
    if (g.guests.some(x=>x.person===name)) continue;
    const st=g.steps[name];
    if (st?.step===2 || st?.step===3) continue;
    const score=affinities.get(name)?.score ?? 0;
    if (score <= -30 || score >= 30) continue;

    const met=known.has(name) || affinities.has(name) || Boolean(g.book?.[name]?.met);
    const prof=tasteProfileFor(name);
    let w=met ? 1 : 0.5;
    for (const tag of smellTags) {
      if (prof.loves.includes(tag)) w += 3;
      else if (prof.likes.includes(tag)) w += 1;
    }
    if (trayTags.some(tag=>prof.dislikes.includes(tag))) w *= 0.3;
    if (porchGuestProfile(name).slot===slotIdx) w *= 1.5;
    candidates.push({name, w, met});
  }

  // 친한 손님(호감 30 이상): 쪽지 없이 단골로 들러 차려 둔 다과를 먹고 간다. 한 시간대에 한 명까지, 2일 쉼.
  const playerName=state.player?.name;
  for (const [name,aff] of affinities) {
    if (!name || name===playerName || PORCH_SPECIAL_GUESTS.some(guest=>guest.name===name)) continue;
    if ((aff?.score ?? 0) < 30) continue;
    if (party.has(name) || npcOnActivity(state, name)) continue;
    if ((g.restClose?.[name] ?? -999) > day || (g.rest?.[name] ?? -999) > day) continue;
    if (g.guests.some(x=>x.person===name)) continue;
    const st=g.steps[name];
    if (st?.step===2 || st?.step===3) continue;
    const prof=tasteProfileFor(name);
    let w=0.8;
    for (const tag of smellTags) {
      if (prof.loves.includes(tag)) w += 2;
      else if (prof.likes.includes(tag)) w += 1;
    }
    if (trayTags.some(tag=>prof.dislikes.includes(tag))) w *= 0.3;
    if (!trayCount) w *= 0.3;
    candidates.push({name, w, met:true, close:true});
  }

  candidates.sort((a,b)=>(b.w - a.w) || a.name.localeCompare(b.name,'ko'));
  const picked=[];
  const pickWeighted=(salt)=>{
    const closeTaken=picked.some(n=>candidates.find(c=>c.name===n)?.close);
    const pool=candidates.filter(c=>!picked.includes(c.name) && !(closeTaken && c.close));
    if (!pool.length) return null;
    const sum=pool.reduce((acc,c)=>acc+c.w, 0);
    let x=hashUnit(key + salt) * sum;
    for (const c of pool) {
      x -= c.w;
      if (x <= 0) return c;
    }
    return pool[pool.length - 1];
  };

  // 특별 손님은 서로 겹치지 않는 확률 구간에서 한 명만 고른다. 모든 손님의 시간대 한도를 공유한다.
  let specialRoll=hashUnit(key + '|rare');
  const special=PORCH_SPECIAL_GUESTS.find(guest=>{
    if (guest.requiresMeeting && !hasMetPorchSpecial(state,guest.npcId)) return false;
    const rate=wx==='rain' && guest.rainRate ? guest.rainRate : guest.rate;
    const selected=specialRoll<rate;
    specialRoll-=rate;
    return selected;
  });
  const rareOk=special && atPorch && !opts.trace && !opts.dropIn && trayCount >= special.needTray && decoCount >= special.needDeco
    && !party.has(special.name) && !npcOnActivity(state,special.name)
    && (day - (g.rareSeenDay ?? -999)) >= PORCH_GUEST_REST_DAYS;
  if (rareOk) {
    picked.push(special.name);
    g.rareSeenDay=day;
    g.todayCount += 1;
    g.guests.push({
      person:special.name,
      rare:true,
      seat:'G',
      mood:'star',
      ex:special.ex,
      marketPlace:state.place,
      done:{},
      arrivedSlot:slotKey,
    });
    arrived.push(special.name);
    pushGateLog(state, special.arrival ? '귀한 손님 · '+special.arrival : special.name==='도톰' ? '귀한 손님 · 도톰이 평상 대문 앞에 식재료 좌판을 폈다' : '귀한 손님 · 마고가 평상 대문 앞에 보따리를 폈다');
  } else {
    const firstPick=pickWeighted('|p1');
    if (firstPick) picked.push(firstPick.name);
  }

  const candByName=new Map(candidates.map(c=>[c.name,c]));
  for (const name of picked) {
    if (PORCH_SPECIAL_GUESTS.some(guest=>guest.name===name)) continue;
    const info=candByName.get(name);
    if (!info) continue;
    g.todayCount += 1;
    const bi=bestTrayIndexFor(g, name);
    const trayItemId=bi >= 0 ? g.tea.tray[bi]?.itemId : null;
    const trayItemName=trayItemId ? gateItemName(trayItemId) : null;
    const prevVisits=g.book?.[name]?.visits ?? 0;
    const isFirst=!info.close && (!info.met || prevVisits===0);
    if (info.close) {
      const rc=Object.fromEntries(Object.entries(g.restClose || {}).filter(([,v])=>v > day));
      g.restClose={...rc, [name]:day + PORCH_CLOSE_REST_DAYS};
    }

    if (!atPorch) {
      if (!info.close) g.rest[name]=day + PORCH_GUEST_REST_DAYS;
      recordPorchBook(g, name, day, slotIdx, 'trace');
      leavePorchGreeting(g, name, slotKey);
      autoServeTea(state,g,{person:name},day,slotIdx,slotKey);
      if (isFirst) postTeaNoteIfRoom(state, g, name, day, slotIdx);
      traced.push(name);
      continue;
    }

    const gp=porchGuestProfile(name);
    const exRaw=wx==='rain' ? gp.ex[1]
      : (trayItemName && hashUnit(`${name}|ex|${day}|${slotIdx}`) < 0.5 ? gp.ex[2] : gp.ex[0]);
    const ex=exRaw.replaceAll('{item}', trayItemName || '차');

    const taken=new Set(g.guests.map(x=>x.seat));
    // 대문 방문 대기(쪽지 손님)가 있으면 G 자리 우선 점유 고려
    if (waitingPorchGuests(state).length) taken.add('G');
    let seat=!info.met ? 'F' : (isFirst ? 'G' : (!taken.has('L') ? 'L' : !taken.has('R') ? 'R' : 'G'));
    if (taken.has(seat)) seat=['L','R','G','F'].find(s=>!taken.has(s)) || 'L';

    const mood=isFirst ? 'bang' : 'note';

    g.guests.push({
      person:name,
      rare:false,
      close:Boolean(info.close),
      seat,
      first:isFirst,
      unmet:!info.met,
      mood,
      ex,
      done:{},
      arrivedSlot:slotKey,
    });
    // 자리에 있더라도 직접 응대하지 않았다면 방문만 기록한다.
    recordPorchBook(g, name, day, slotIdx, 'trace');
    arrived.push(name);
    pushGateLog(state, `${josa(name,'이','가')} 평상 찻자리에 들렀다`);
  }

  if (arrived.length || traced.length) recordPorchArrival(g,slotKey);
  return {arrived, traced};
}

// 아침 6시 정산 + 시간대 전환 찻자리 손님 정산.
// 탑 안에 있어도 답례 · 쪽지 갱신 · 자리 비운 사이 흔적은 정산된다.
export function settleGateNotes(state) {
  if (!yardOpen(state) || !state?.clock) return null;
  const g=ensureGate(state);
  if (!g) return null;
  const now=backyardMinutes(state.clock);
  const t=porchTime(state);
  const mDay=gateMorningDay(state);
  const curSlotIdx=porchSlotIndex(state);
  const curSlotKey=porchSlotKey(state);
  if (!g.arrivalSlots?.[curSlotKey] && porchSlotUsed(state,g,curSlotKey)) recordPorchArrival(g,curSlotKey);
  else if (!g.arrivalSlots) g.arrivalSlots={};
  const dueBox=g.box.filter(b=>b.settleAt <= now);
  const morningAdvanced=mDay > g.lastMorning;
  const slotInit=!g.lastSlotKey;
  const slotChanged=!slotInit && g.lastSlotKey !== curSlotKey;
  const reroll=!slotInit && !slotChanged && porchRerollDue(state, g, curSlotKey);
  const beat=!slotInit && porchBeatDue(g, now);
  if (!dueBox.length && !morningAdvanced && !slotChanged && !slotInit && !reroll && !beat) return null;

  const summary={replies:[], posted:null, arrivals:[], expired:[], teaArrivals:[], teaTraces:[], teaLeft:[]};
  const affinities=characterAffinities(state);

  // 1) 쪽지함에 넣어 둔 물건 정산 (아침 6시 지남)
  if (dueBox.length) {
    const remainingBox=[];
    for (const item of g.box) {
      if (item.settleAt > now) { remainingBox.push(item); continue; }
      const entry=GATE_NOTE_BY_PERSON.get(item.from);
      const boardIdx=g.board.findIndex(n=>n.id===item.noteId);
      const orig=boardIdx>=0 ? g.board[boardIdx] : null;
      if (!entry || (orig && !['first','again'].includes(orig.kind)) || g.replies.some(r=>r.id===item.noteId)) continue;
      const first=!orig || orig.kind==='first';
      const kind=first ? 'first' : 'again';
      const givenItem=item.itemId.startsWith('pet:')
        ? (catRoster(state).find(r=>'pet:'+r.id===item.itemId)?.name || '멍냥이') + ' 하루 나들이'
        : gateItemName(item.itemId) + (item.qty > 1 ? ` ×${item.qty}` : '');

      // 옛 저장의 미정산 접수만 처음 견적을 낸다. 이미 답례가 된 쪽지는 다시 지급하지 않는다.
      const rewards=boxedRewards(state,item,kind);
      const rewardItem=depositPorchRewards(state,rewards);
      const reply=first ? entry.reply : entry.againReply || '잘 받았어요. 고마워요!';
      const card={
        id:item.noteId, from:item.from, kind:'reply', cat:orig?.cat || entry.category,
        qty:item.qty, postedAt:mDay, paper:entry.paper, replyText:reply,
        givenItem, rewards, repeated:!first, isWish:Boolean(item.isWish),
      };
      const action={
        person:item.from, kind, noteId:item.noteId, noteText:orig ? gateNoteBody(orig) : '',
        points:first ? (item.isWish ? 6 : 4) : 2, givenItem, qty:item.qty, rewards, rewardItem,
      };
      if (first) {
        const aff=affinities.get(item.from);
        const isCold=Boolean(orig?.cold) || ((aff?.score ?? 0) < 0);
        const apology=isCold && Boolean(aff?.canApologize || aff?.canReconcile);
        const rel=resolveCanonRel(state,item.from);
        const taste=entry.taste;
        Object.assign(action,{apology,wish:card.isWish,taste,reply,...(rel ? {rel} : {})});
        Object.assign(card,{rewardItem:entry.rewardItem,revealTaste:taste,usedApology:apology,...(rel ? {revealRel:rel} : {})});
        g.steps[item.from]={step:2,at:now,replyDay:mDay,taste,givenItem,...(rel ? {rel} : {})};
      } else {
        action.replySummary=reply;
        g.again[item.from]=mDay;
        if (g.steps[item.from]) g.steps[item.from].lastAgainItem=givenItem;
      }

      if (boardIdx>=0) g.board[boardIdx]=card;
      else if (makeBoardRoom(g)) g.board.unshift(card);
      else archiveReply(g,card);
      const line=`${item.from} · ${givenItem} 전달 → 가방에 들어옴 · ${rewardItem}${first ? ' · 취향 공개' : ''}`;
      appendGateSystemLog(state,`평상 쪽지 답례 · ${line} · “${reply}”`,action);
      pushGateLog(state,line);
      summary.replies.push(item.from);
    }
    g.box=remainingBox;
  }

  // 2) 아침 6시가 새로 지난 경우: 오래 기다린 약속 만료 처리 · 새 쪽지 1장
  if (morningAdvanced) {
    // 2a) 오래 기다린 약속 손님의 대기를 해제한다. 새 약속 방문은 아래에서 시간대당 한 명씩 배정한다.
    for (const [person,rec] of Object.entries(g.steps)) {
      if (rec?.step===3 && Number.isSafeInteger(rec.visitUntil) && mDay > rec.visitUntil) {
        // 7일이 지나면 대문을 비운다. 방명록의 인사로 언제든 같은 인연을 이을 수 있다.
        rec.left=true;
        rec.visitSlot ||= 'visit-'+(rec.at ?? 0);
        delete rec.visitUntil;
        pushGateLog(state, `${josa(person,'이','가')} 방명록에 인사를 남기고 돌아갔다`);
      }
    }

    // 2b) 7일 지난 미접수 부탁 만료 (벌칙 없음)
    const inBoxIds=new Set(g.box.map(b=>b.noteId));
    const kept=[];
    for (const n of g.board) {
      if ((n.kind==='first' || n.kind==='again') && !inBoxIds.has(n.id) && (mDay - n.postedAt) >= GATE_EXPIRE_DAYS) {
        summary.expired.push(n.from);
        pushGateLog(state, `${personLabel(n.from)}: 「다른 데서 구했어요, 고마워요」 쪽지가 내려갔다`);
        continue;
      }
      if (n.kind==='expired' && (mDay - n.postedAt) >= 2) continue;
      kept.push(n);
    }
    g.board=kept;

    // 2c) 새 쪽지 1장 꽂기 (판에 최대 3장)
    const cand=selectMorningCandidate(state, g, mDay);
    if (cand && makeBoardRoom(g)) {
      const entry=GATE_NOTE_BY_PERSON.get(cand.person);
      if (cand.kind==='first') {
        const note={
          id:`gate:${mDay}:${cand.person}`,
          from:cand.person,
          kind:'first',
          src:'morning',
          cat:entry.category,
          qty:entry.qty,
          postedAt:mDay,
          postedSlot:0,
          cold:cand.cold,
          paper:entry.paper,
        };
        g.board.push(note);
        rememberGateNote(state, note);
        if (!g.steps[cand.person]) g.steps[cand.person]={step:0, at:now};
        summary.posted=cand.person;
        pushGateLog(state, `${josa(cand.person,'이','가')} 코르크판에 쪽지를 꽂았다`);
      } else {
        const spec=pickAgainSpec(state, cand.person, mDay);
        const note={
          id:`gate-again:${mDay}:${cand.person}`,
          from:cand.person,
          kind:'again',
          src:'morning',
          cat:spec.cat,
          qty:spec.qty,
          postedAt:mDay,
          postedSlot:0,
          cold:false,
          paper:entry.paper,
          body:spec.body,
        };
        g.board.push(note);
        rememberGateNote(state, note);
        g.again[cand.person]=mDay;
        summary.posted=cand.person;
        pushGateLog(state, `${josa(cand.person,'이','가')} 짧은 부탁 쪽지를 남겼다`);
      }
    }

    g.lastMorning=mDay;
  }

  // 약속을 오래 기다린 손님부터 우선한다. 나머지는 취소하지 않고 다음 시간대까지 step 2로 기다린다.
  arrivePromisedPorchGuest(state,g,mDay,now,curSlotKey,summary);

  // 3) 시간대 전환: 이전 찻자리 손님 배웅 · 새 시간대 손님 판정
  if (slotInit) {
    g.lastSlotKey=curSlotKey;
    g.todayDay=t.day;
  } else if (slotChanged) {
    const [,prevSlotStr]=g.lastSlotKey.split(':');
    const prevSlotIdx=Number.isSafeInteger(Number(prevSlotStr)) ? Number(prevSlotStr) : 0;
    if (g.todayDay !== t.day) {
      g.todayDay=t.day;
      g.todayCount=0;
      for (const tr of g.tea?.tray || []) if (tr) tr.fresh=false;
    }
    summary.teaLeft.push(...leavePorchGuests(state, g, t.day, prevSlotIdx));
    // 평상 탭을 안 연 사이 지나간 바로 앞 시간대 하나는 절반 확률로 「자리 비운 사이」 흔적으로 보충한다.
    const from=slotOrdinal(g.lastSlotKey), to=slotOrdinal(curSlotKey);
    if (from!==null && to!==null && to - from > 1) {
      for (let o=Math.max(from + 1, to - PORCH_CATCHUP_SLOTS); o < to; o++) {
        const d=Math.floor(o / 4), si=o % 4;
        const keep=g.todayCount;
        if (d!==t.day) g.todayCount=0;
        const miss=rollPorchSlot(state, g, d, si, {trace:true, salt:'|miss', gate:porchChance(state, si) * 0.5});
        if (d!==t.day) g.todayCount=keep;
        summary.teaTraces.push(...miss.traced, ...miss.arrived);
      }
    }
    const pNow=porchChance(state, curSlotIdx);
    const slotRes=rollPorchSlot(state, g, t.day, curSlotIdx, {slotKey:curSlotKey});
    summary.teaArrivals=slotRes.arrived;
    summary.teaTraces.push(...slotRes.traced);
    g.slotRoll={key:curSlotKey, p:Math.round(pNow * 1000) / 1000};
    g.lastSlotKey=curSlotKey;
  } else if (reroll) {
    // 차림이 좋아졌으면 이번 시간대를 한 번 더: 이번 시간대 전체 확률이 지금 확률과 같아지도록 (p-p0)/(1-p0).
    const p0=g.slotRoll.p, pNow=porchChance(state, curSlotIdx);
    const gate=(pNow - p0) / Math.max(0.0001, 1 - p0);
    const slotRes=rollPorchSlot(state, g, t.day, curSlotIdx, {gate, salt:'|re' + Math.round(pNow * 100), slotKey:curSlotKey});
    summary.teaArrivals=slotRes.arrived;
    summary.teaTraces.push(...slotRes.traced);
    g.slotRoll={key:curSlotKey, p:Math.round(pNow * 1000) / 1000};
  }
  // 4) 한 시간마다 떠날 손님을 배웅하고, 아직 방문이 없던 시간대만 다시 판정한다.
  if (!slotInit) porchBeat(state, g, t.day, curSlotIdx, curSlotKey, now, summary);
  else g.beatKey=porchBeatKey(now);

  if (!summary.replies.length && !summary.posted && !summary.arrivals.length && !summary.expired.length
      && !summary.teaArrivals.length && !summary.teaTraces.length && !summary.teaLeft.length) return null;
  return summary;
}

function personLabel(name) { return name || '이웃'; }

// ------------------------------------------------------------------ 창 행동 (턴 · 시간 · 모델 0)

function guardGate(state) {
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}

function boxedRewards(state,box,kind) {
  return validRewardList(box.rewards,box.from,box.itemId,kind,box.qty)
    ? box.rewards : porchRewards(state,box.from,box.itemId,box.qty,kind);
}

// 쪽지함에 물건 넣기 (또는 모세의 멍냥이 하루 맡기기).
export function putGateItem(state, noteId, itemId) {
  guardGate(state);
  settleGateNotes(state);
  const g=ensureGate(state);
  const note=g?.board.find(n=>n.id===noteId && (n.kind==='first' || n.kind==='again'));
  if (!note) throw new Error('이미 내려간 쪽지야.');
  if (g.box.some(b=>b.noteId===noteId)) throw new Error('이미 쪽지함에 넣어 둔 부탁이야.');

  const entry=GATE_NOTE_BY_PERSON.get(note.from);
  if (!itemMatchesCategory(itemId, note.cat)) throw new Error('이 쪽지에서 부탁한 갈래의 물건이 아니야.');

  let isWish=false;
  let itemLabel='';

  if (note.cat==='pet') {
    const petId=itemId.slice(4);
    const pet=catRoster(state).find(r=>r.owned && r.id===petId);
    if (!pet) throw new Error('데리고 있는 멍냥이를 골라 줘.');
    isWish=pet.duty==='lap' || pet.species==='cat';
    itemLabel=pet.name;
  } else {
    const have=state.items?.[itemId] || 0;
    if (have < note.qty) throw new Error(`${gateItemName(itemId)}이(가) ${note.qty}개 필요해.`);
    state.items[itemId]=have - note.qty;
    if (state.items[itemId] <= 0) delete state.items[itemId];
    isWish=note.kind==='first' && itemMatchesWish(itemId, entry?.wish);
    itemLabel=gateItemName(itemId)+(note.qty>1 ? ` ×${note.qty}` : '');
  }

  const now=backyardMinutes(state.clock);
  const settleAt=nextGateMorningAt(state);
  const rewards=porchRewards(state,note.from,itemId,note.qty,note.kind);
  g.box.push({noteId, from:note.from, itemId, qty:note.qty, placedAt:now, settleAt, isWish,rewards});
  if (note.kind==='first') {
    g.steps[note.from]={...(g.steps[note.from] || {}), step:1, at:now};
  }
  const msg=note.cat==='pet'
    ? `${note.from}에게 ${itemLabel} 하루 나들이를 약속했다 · 내일 아침 6시 정산`
    : `${note.from} 쪽지함에 넣음 · ${itemLabel} · 다음 아침 6시에 전해진다`;
  pushGateLog(state, msg);
  return {ok:true, message:msg, isWish,rewards};
}

// 다음 아침 6시 전에 쪽지함에서 도로 꺼내기.
export function takeGateItem(state, noteId) {
  guardGate(state);
  const g=ensureGate(state);
  const idx=g?.box.findIndex(b=>b.noteId===noteId) ?? -1;
  if (idx<0) throw new Error('쪽지함에 들어 있는 물건이 없어.');
  const now=backyardMinutes(state.clock);
  const item=g.box[idx];
  if (item.settleAt <= now) {
    settleGateNotes(state);
    throw new Error('이미 아침 6시가 지나 전해졌어.');
  }
  g.box.splice(idx,1);
  if (!item.itemId.startsWith('pet:') && state.items) {
    state.items[item.itemId]=(state.items[item.itemId] || 0) + item.qty;
  }
  if (g.steps[item.from]?.step===1) {
    g.steps[item.from].step=0;
  }
  const label=item.itemId.startsWith('pet:') ? '멍냥이 나들이 약속' : gateItemName(item.itemId)+(item.qty>1 ? ` ×${item.qty}` : '');
  const msg=`쪽지함에서 ${label}을(를) 도로 꺼냈다.`;
  pushGateLog(state, msg);
  return {ok:true, message:msg};
}

// 답례 쪽지 확인하고 코르크판에서 내려두기.
export function dismissGateReply(state, noteId) {
  const g=ensureGate(state);
  if (!g) return {ok:false};
  const idx=g.board.findIndex(n=>n.id===noteId && (n.kind==='reply' || n.kind==='expired'));
  if (idx<0) return {ok:false};
  const [removed]=g.board.splice(idx,1);
  archiveReply(g,removed);
  return {ok:true, message:`${removed.from}의 답례 쪽지를 수첩에 간직했다.`};
}

// ------------------------------------------------------------------ 찻상 차리기 · 계절 소품

function porchTea(g) {
  g.tea={...(g.tea || {})};
  if (!Array.isArray(g.tea.tray) || g.tea.tray.length!==PORCH_TRAY_SLOTS.length) g.tea.tray=[null,null,null];
  if (!g.tea.deco || typeof g.tea.deco!=='object') g.tea.deco={light:null, eaves:null, deckL:null, deckR:null};
  return g.tea;
}

// 다과 세 자리. 같은 다과가 있는 자리 또는 빈 자리에 고른 만큼 한 번에 올린다.
// 'clear:N' → N번 자리를 비우고 남은 수량을 가방으로 돌려준다. slot을 주면 그 자리에 올린다.
export function setPorchTea(state, itemId, slot=null, qty=1) {
  guardGate(state);
  const g=ensureGate(state);
  const tea=porchTea(g);
  if (!itemId) {
    tea.itemId=null; tea.setAt=0;
    return {ok:true, message:'평상 찻상을 비웠다.'};
  }
  if (typeof itemId==='string' && itemId.startsWith('clear:')) {
    const i=Number(itemId.slice(6));
    const cur=tea.tray[i];
    if (!cur) return {ok:true, message:'이미 비어 있는 자리야.'};
    state.items[cur.itemId]=(state.items?.[cur.itemId] || 0)+cur.qty;
    tea.tray[i]=null;
    tea.itemId=tea.tray.find(Boolean)?.itemId || null;
    const name=gateItemName(cur.itemId);
    return {ok:true, message:`${PORCH_TRAY_SLOTS[i].label}의 ${josa(name,'을','를')} 가방에 도로 넣었다.`};
  }
  if (!isTeaTrayItem(itemId)) throw new Error('평상에는 차나 다과만 올릴 수 있어.');
  if (!Number.isSafeInteger(qty) || qty<1) throw new Error('다과 수량을 확인해 줘.');
  if ((state.items?.[itemId] || 0) < qty) throw new Error('가방에 그만큼의 다과가 없어.');
  let i=Number.isSafeInteger(slot) && slot>=0 && slot<PORCH_TRAY_SLOTS.length ? slot : tea.tray.findIndex(t=>t?.itemId===itemId);
  if (i<0) i=tea.tray.findIndex(t=>!t);
  if (i<0) throw new Error('다과 세 자리가 모두 찼어 · 하나를 먼저 치워 줘.');
  const cur=tea.tray[i];
  if (cur && cur.itemId!==itemId) throw new Error('그 자리에는 다른 다과가 있어.');
  const trayCap=porchTrayCap(state);
  if ((cur?.qty || 0)+qty>trayCap) throw new Error(`한 자리에 ${trayCap}개까지 올릴 수 있어.`);
  state.items[itemId]-=qty;
  if (state.items[itemId] <= 0) delete state.items[itemId];
  const now=backyardMinutes(state.clock);
  const warm=isWarmTeaItem(itemId);
  tea.tray[i]=cur ? {...cur, qty:cur.qty+qty, ...(warm ? {fresh:true} : {})} : {itemId, qty, at:now, ...(warm ? {fresh:true} : {})};
  tea.itemId=tea.tray.find(Boolean)?.itemId || null;
  tea.setAt=now;
  const name=gateItemName(itemId);
  return {ok:true, message:`${PORCH_TRAY_SLOTS[i].label}에 ${josa(name,'을','를')} 올렸다 (${tea.tray[i].qty}/${trayCap}).`};
}

// 장식 여덟 종류: 네 자리 중 같은 자리의 장식은 교체하고, 다시 누르면 치운다.
export function setPorchDeco(state, slotId, propId) {
  guardGate(state);
  const g=ensureGate(state);
  const tea=porchTea(g);
  if (!PORCH_DECO_SLOTS.some(s=>s.id===slotId)) throw new Error('없는 장식 칸이야.');
  if (!propId) {
    tea.deco={...tea.deco, [slotId]:null};
  } else {
    const prop=PORCH_PROP_BY_ID.get(propId);
    if (!prop || prop.slot!==slotId) throw new Error('그 자리에 놓을 수 없는 장식이야.');
    tea.deco={...tea.deco, [slotId]:tea.deco[slotId]===prop.id ? null : prop.id};
  }
  tea.props=porchDecoIds(tea.deco);
  tea.prop=tea.props[0] || null;
  const now=tea.deco[slotId] ? PORCH_PROP_BY_ID.get(tea.deco[slotId]) : null;
  const label=PORCH_DECO_SLOTS.find(s=>s.id===slotId).label;
  return {ok:true, message:now ? `${label}에 ${josa(now.name,'을','를')} ${now.mount==='hang' ? '걸어' : '놓아'} 두었다.` : `${label} 장식을 치웠다.`};
}

// 예전 「gate-prop」 버튼 호환: 그 장식의 칸에서 켜고 끈다.
export function setPorchProp(state, propId) {
  if (!propId) {
    guardGate(state);
    const tea=porchTea(ensureGate(state));
    tea.deco={light:null, eaves:null, deckL:null, deckR:null}; tea.props=[]; tea.prop=null;
    return {ok:true, message:'평상 장식을 모두 치웠다.'};
  }
  const prop=PORCH_PROP_BY_ID.get(propId);
  if (!prop) throw new Error('없는 평상 장식이야.');
  return setPorchDeco(state, prop.slot, prop.id);
}

// 평상 장면: 시간대 · 날씨 → 맵과 색 보정 이름 (그림은 ui가 고른다).
// 시간대 아침 · 낮 · 저녁 · 밤(worldTime.period), 날씨 가랑비 → 비(겨울 12~2월은 눈), 안개 → 아침 맵.
export function porchScene(state) {
  if (!state?.clock) return {period:'낮', weather:'clear', map:'day', grade:'', world:'', label:'낮'};
  const t=porchTime(state);
  const w=worldWeather(state);
  const winter=t.month===12 || t.month<=2;
  const weather=isRainyWeather(w.id) ? (winter ? 'snow' : 'rain') : isSnowyWeather(w.id) ? 'snow' : w.id==='windy' ? 'wind' : w.id==='mist' ? 'mist' : 'clear';
  const p=t.period;
  let map='day', grade='', world='';
  if (weather==='snow') { map='snow'; grade='snow'; world=p==='아침' ? 'mist' : p==='저녁' ? 'sunset' : p==='밤' ? 'night' : ''; }
  else if (p==='밤') { map='night'; grade='night'; }
  else if (weather==='rain') { map='rain'; grade='rain'; }
  else if (p==='아침' || weather==='mist') { map='mist'; grade='mist'; }
  else if (p==='저녁') { map='sunset'; grade='sunset'; }
  const wLabel={clear:'', wind:' · 바람', mist:' · 안개', rain:' · 비', snow:' · 눈'}[weather];
  return {period:p, time:t.time, weather, map, grade, world, label:`${p} ${t.time}${wLabel}`};
}

// ------------------------------------------------------------------ 찻자리 손님 상호작용 (다과 나누기 · 부탁 · 대화 · 흔적)

// ① 다과 나누기 (0턴): 올려 둔 다과 1개를 나누고 호감 · 취향 1개 공개.
export function sharePorchTea(state, person, trayIdx) {
  guardGate(state);
  if (porchUnavailablePeople(state).has(person)) throw new Error('지금 본편에 함께 있는 사람이야.');
  if (!canReceivePorchVisitHere(state)) throw new Error('0층이나 거처 도시에서만 다과를 나눌 수 있어.');
  const g=ensureGate(state);
  const gst=(g.guests || []).find(x=>x.person===person && !x.rare);
  if (!gst) throw new Error('지금 평상에 앉아 있는 손님이 아니야.');
  if (gst.done?.share) throw new Error('이미 이번 자리에서 다과를 나눴어.');
  const idx=Number(trayIdx);
  const slot=Array.isArray(g.tea?.tray) ? g.tea.tray[idx] : null;
  if (!slot?.itemId) throw new Error('그 자리에 올려 둔 다과가 없어.');
  return serveTea(state,g,gst,idx,gst.arrivedSlot || porchSlotKey(state),false);
}

function serveTea(state,g,gst,idx,slotKey,automatic) {
  const person=gst.person;
  const itemId=consumeTraySlot(g, idx);
  const rewards=porchRewards(state,person,itemId);
  const rewardItem=depositPorchRewards(state,rewards);
  const itemName=gateItemName(itemId);
  const tag=teaItemTasteTag(itemId);
  const prof=tasteProfileFor(person);
  const k=prof.loves.includes(tag) ? 'love'
    : prof.likes.includes(tag) ? 'like'
    : prof.dislikes.includes(tag) ? 'dis'
    : 'ok';
  const react=PORCH_REACT[k];
  const toneLines=PORCH_TONE_LINES[prof.tone] || PORCH_TONE_LINES.warm;
  const line=toneLines[k];

  // 취향 하나 공개 (나눈 다과 태그 우선, 이미 공개됐으면 미공개 태그 중 하나)
  const inBook=GATE_PEOPLE_SET.has(person);
  const book=inBook ? (g.book[person] || (g.book[person]={firstDay:porchTime(state).day, visits:1, met:false, liked:[], slots:[], reveals:[]}))
    : {reveals:[], liked:[]};
  if (!automatic) book.met=true;
  if (!Array.isArray(book.reveals)) book.reveals=[];
  if (!Array.isArray(book.liked)) book.liked=[];
  const pool=[
    ...prof.loves.map(x=>({tier:'좋아함', tag:x})),
    ...prof.likes.map(x=>({tier:'괜찮아함', tag:x})),
    ...prof.dislikes.map(x=>({tier:'싫어함', tag:x})),
  ];
  const seenTags=new Set(book.reveals.map(r=>r.tag));
  const reveal=pool.find(p=>p.tag===tag && !seenTags.has(p.tag)) || pool.find(p=>!seenTags.has(p.tag)) || null;
  let revText='';
  if (reveal) {
    book.reveals.push(reveal);
    revText=`${reveal.tier} · ${TASTE_SHORT_LABELS[reveal.tag] || reveal.tag}`;
    if (inBook && reveal.tier==='좋아함' && !g.steps[person]?.taste) {
      g.steps[person]={...(g.steps[person] || {step:0, at:backyardMinutes(state.clock)}), taste:reveal.tag};
    }
  }
  if (k!=='dis' && !book.liked.includes(itemName)) book.liked.push(itemName);

  gst.mood=react.mood;
  gst.done={...(gst.done || {}), share:{item:itemName,label:react.label,points:react.points,line,rev:revText,bad:k==='dis',rewards}};
  const kind=automatic ? 'tea-trace' : 'tea-share';
  const msg=`${person} · ${itemName} ${automatic ? '먹고 감' : '나눔'} · ${react.label} → 가방에 들어옴 · ${rewardItem}`;
  appendGateSystemLog(state,'평상 다과 · '+msg,{
    person,kind,[automatic ? 'traceKey' : 'shareKey']:`${kind}:${slotKey}:${person}`,
    points:react.points,item:itemName,reaction:react.label,line,rewards,rewardItem,absent:automatic,
  });
  pushGateLog(state, msg);
  return {ok:true, message:msg, reaction:react, line, rev:revText,rewards};
}

// ② 짧은 부탁 들어주기 (0턴): 선택 또는 물건 1개 건네기 → 호감 +2.
export function doPorchFavor(state, person, choice='') {
  guardGate(state);
  if (porchUnavailablePeople(state).has(person)) throw new Error('지금 본편에 함께 있는 사람이야.');
  if (!canReceivePorchVisitHere(state)) throw new Error('0층이나 거처 도시에서만 부탁을 들어줄 수 있어.');
  const g=ensureGate(state);
  const gst=(g.guests || []).find(x=>x.person===person && !x.rare);
  if (!gst) throw new Error('지금 평상에 앉아 있는 손님이 아니야.');
  if (gst.done?.favor) throw new Error('이미 이번 자리의 부탁을 들어줬어.');

  const favor=porchGuestProfile(person).favor;
  let line='';
  let givenItem='', pickedChoice='';
  let rewards=[];
  if (favor.needCat) {
    const itemId=choice;
    if (!itemId || !itemMatchesCategory(itemId, favor.needCat) || (state.items?.[itemId] || 0) < 1) {
      throw new Error(`건넬 ${favor.needLabel || '물건'}을 다시 골라 줘.`);
    }
    rewards=porchRewards(state,person,itemId,1,'tea-favor');
    state.items[itemId]-=1;
    if (state.items[itemId] <= 0) delete state.items[itemId];
    line=`${gateItemName(itemId)} 1개를 건넸다.`;
    givenItem=`${gateItemName(itemId)} ×1`;
  } else {
    const picked=favor.pick?.includes(choice) ? choice : (favor.pick?.[0] || '고른다');
    pickedChoice=picked;
    line=`「${picked}」${josa(picked,'을','를')} 골라 주었다.`;
  }

  gst.mood='note';
  if (g.book[person]) g.book[person].met=true;
  const rewardItem=depositPorchRewards(state,rewards);
  gst.done={...(gst.done || {}), favor:{line,gift:favor.gift,rewards}};

  const t=porchTime(state);
  const sIdx=porchSlotIndex(state);
  const msg=`${person} · ${givenItem || pickedChoice} → ${rewardItem ? '가방에 들어옴 · '+rewardItem : '방명록에 남음 · '+favor.gift}`;
  appendGateSystemLog(
    state,
    '평상 짧은 부탁 · '+msg,
    {person, kind:'tea-favor', favorKey:`tea-favor:${t.day}:${sIdx}:${person}`, points:2, gift:favor.gift,rewards,rewardItem,
      request:favor.q, ...(givenItem ? {givenItem,qty:1} : {choice:pickedChoice})}
  );
  pushGateLog(state, msg);
  return {ok:true, message:msg, gift:favor.gift,rewards};
}

// 평상 안의 짧은 대화는 기존 본편 장면용 visit/tea-talk 기록과 구분한다.
export function recordPorchDialogue(state, person, dialogue, {visit=false,absent=false}={}) {
  const {visitKey,greeting,choiceLabel,reply}=dialogue;
  const message=`${person} · ${absent ? '남긴 인사에 답장' : visit ? '첫인사' : '평상에서 나눈 말'} · “${reply}”`;
  appendGateSystemLog(state,message,{
    kind:'porch-dialogue', person, absent, greeting, choice:choiceLabel, reply, talkKey:visitKey,
    ...(visit ? {points:3,visitKey:'gate-visit:'+person} : {}),
  });
  pushGateLog(state,message);
  return {ok:true,person,dialogue,message:visit ? `${josa(person,'과','와')} 트인 사이가 됐어.` : message};
}

function checkGreeting(visitKey,expected,choice,allowEmpty=false) {
  if (expected!==undefined && expected!==visitKey) throw Error('손님이 바뀌었어. 인사를 다시 확인해 줘.');
  if (!allowEmpty && !choice) throw Error('답을 골라 줘.');
}

export function startPorchTeaTalk(state, person, choice, expected) {
  guardGate(state);
  if (!canReceivePorchVisitHere(state)) throw Error('0층이나 거처 도시에서만 평상 대화를 나눌 수 있어.');
  const g=ensureGate(state);
  const gst=g.guests.find(x=>x.person===person && !x.rare);
  if (!gst || porchUnavailablePeople(state).has(person)) throw Error('지금 평상에 앉아 있는 손님이 아니야.');
  const key=gst.arrivedSlot || porchSlotKey(state);
  if (gst.done?.talk) throw Error('이번 인사에는 이미 답했어.');
  checkGreeting(key,expected,choice);
  const dialogue=porchDialogue(person,key,choice);
  if (GATE_PEOPLE_SET.has(person)) g.teaLetter[person]=true;
  if (g.book[person]) g.book[person].met=true;
  gst.mood='heart';
  gst.done={...gst.done,talk:true,talkChoice:choice};
  return recordPorchDialogue(state,person,dialogue);
}

// 찻상 위 다녀간 흔적(빈 접시 · 꾸러미) 거두기.
export function clearPorchTraces(state) {
  guardGate(state);
  const g=ensureGate(state);
  if (!g?.traces?.length) return {ok:true, message:'거둘 흔적이 없어.'};
  const names=[...new Set(g.traces.map(t=>t.person))].join(', ');
  g.traces=[];
  const msg=`다녀간 흔적을 정갈히 거뒀다 (${names}).`;
  pushGateLog(state, msg);
  return {ok:true, message:msg};
}

// ------------------------------------------------------------------ 대문 손님과 방명록

export function waitingPorchGuests(state) {
  if (!yardOpen(state) || !canReceivePorchVisitHere(state)) return [];
  const g=gateOf(state);
  if (!g) return [];
  const party=porchUnavailablePeople(state);
  const list=[];
  for (const [person,rec] of Object.entries(g.steps || {})) {
    if (rec?.step!==3 || rec.left) continue;
    if (party.has(person) || npcOnActivity(state,person)) continue;
    const entry=GATE_NOTE_BY_PERSON.get(person);
    if (!entry) continue;
    list.push({
      person,
      entry,
      dialogue:porchDialogue(person,appointmentKey(rec)),
      visitUntil:rec.visitUntil ?? null,
      daysLeft:Number.isSafeInteger(rec.visitUntil) ? Math.max(0, rec.visitUntil - gateMorningDay(state)) : null,
      taste:rec.taste || entry.taste,
      rel:rec.rel || null,
    });
  }
  return list;
}

function appointmentKey(rec) {
  return rec.visitSlot || 'visit-'+(rec.at ?? 0);
}

function missedAppointment(rec,key) {
  return rec?.step===3 && (rec.left || (rec.visitSlot && rec.visitSlot!==key));
}

function porchGreetingsView(g,key) {
  const visitReplies=[],missedGreetings=[];
  for (const [person,rec] of Object.entries(g.steps)) {
    const finished=rec.step===4 && rec.greetingChoice!==undefined;
    if (!finished && !missedAppointment(rec,key)) continue;
    const dialogue=porchDialogue(person,appointmentKey(rec),rec.greetingChoice,finished);
    const destination=finished && !rec.byNote ? visitReplies : missedGreetings;
    destination.push({person,kind:'visit',dialogue});
  }
  for (const {person,visitKey,kind,choice} of g.greetings || []) {
    missedGreetings.push({person,kind,dialogue:porchDialogue(person,visitKey,choice)});
  }
  return {visitReplies,missedGreetings};
}

function finishPorchVisit(state,g,person,choice,expected,byNote) {
  const rec=g.steps[person];
  if (!rec || rec.step!==3) throw Error('지금 답할 수 있는 첫인사가 아니야.');
  const key=appointmentKey(rec);
  checkGreeting(key,expected,choice,!byNote);
  const dialogue=porchDialogue(person,key,choice,true);
  Object.assign(rec,{step:4,at:backyardMinutes(state.clock),visitSlot:key,greetingChoice:choice,byNote});
  delete rec.visitUntil;
  delete rec.left;
  if (!byNote) {
    const time=porchTime(state);
    recordPorchBook(g,person,time.day,porchSlotIndex(state),'met');
  }
  return recordPorchDialogue(state,person,dialogue,{visit:true,absent:byNote});
}

export function startPorchVisit(state,person,choice='',expected) {
  guardGate(state);
  if (!waitingPorchGuests(state).some(guest=>guest.person===person)) throw Error('지금 평상 앞에 기다리는 손님이 아니야.');
  return finishPorchVisit(state,ensureGate(state),person,choice,expected,false);
}

// 미응답 인사에만 한 번 답한다. 떠난 손님의 상점, 물품 교환, 현장 행동은 열지 않는다.
export function replyPorchGreeting(state,person,choice,visitKey) {
  guardGate(state);
  const g=ensureGate(state);
  const rec=g.steps[person];
  if (missedAppointment(rec,porchSlotKey(state)) && appointmentKey(rec)===visitKey) {
    return finishPorchVisit(state,g,person,choice,visitKey,true);
  }
  const row=g.greetings?.find(r=>r.person===person && r.visitKey===visitKey);
  if (!row || row.choice) throw Error('이미 답했거나 남아 있지 않은 인사야.');
  checkGreeting(row.visitKey,visitKey,choice);
  const dialogue=porchDialogue(person,visitKey,choice);
  row.choice=choice;
  if (row.kind==='tea' && GATE_PEOPLE_SET.has(person)) g.teaLetter[person]=true;
  return recordPorchDialogue(state,person,dialogue,{absent:true});
}

// 이전 버전에서 이미 시작한 본편 방문 장면만 복원한다.
export function gatePromptContext(state) {
  const log=state?.log || [];
  const curTurn=state?.turn ?? 0;
  for (let i=log.length-1; i>=0 && i>=log.length-8; i--) {
    const line=log[i];
    if (line?.role==='system' && (line.gateAction?.kind==='visit' || line.gateAction?.kind==='tea-talk')) {
      const diff=curTurn - (line.turn ?? 0);
      if (diff >= 0 && diff <= 1) {
        const person=line.gateAction.person;
        const entry=GATE_NOTE_BY_PERSON.get(person);
        if (line.gateAction.kind==='tea-talk') {
          return {
            person,
            note:`평상 찻자리에 들른 사이. 처마 아래서 차를 나누며 소소한 안부와 일상을 편하게 나눈다.`,
          };
        }
        return {
          person,
          note:entry?.visitLine || '쪽지 부탁을 들어준 사이. 처음으로 사적인 이야기를 나눈다.',
        };
      }
      break;
    }
  }
  return null;
}

// narration.js용 실시간 장면 기억 (mailSceneSummary 패턴):
// 현재 장면에 있는 인물 중 평상 쪽지를 주고받아 정산이 끝난 사람(step >= 2)의 쪽지 인연을 한 줄로 전한다.
export function gateSceneSummary(state, presentNames=null, query='') {
  const steps=state?.tower?.yard?.gate?.steps;
  const present=new Set(
    (Array.isArray(presentNames)
      ? presentNames
      : [state.encounter, state.companion, ...(state.scenePeople || []), ...(state.partyMembers || [])]
    ).filter(Boolean)
  );
  if (!present.size) return null;
  const lines=[];
  for (const name of present) {
    const memories=porchMemoryLinesForPerson(state,name,{limit:3,max:240,beforeTurn:state.turn,query,matchDialogue:true});
    if (memories.length) lines.push(`${name}: ${memories.join(' / ')}`);
    const rec=steps?.[name];
    if (!rec || (rec.step ?? 0) < 2 || (rec.greetingChoice!==undefined && !mentionsPorch(query))) {
      if (lines.length>=3) break;
      continue;
    }
    const given=rec.givenItem ? `(${rec.givenItem})` : '';
    const extra=rec.lastAgainItem ? ` · 최근 ${rec.lastAgainItem} 부탁도 들어줌` : '';
    if (rec.step >= 4) {
      lines.push(`${name}: 평상 쪽지 부탁${given}을 계기로 ${rec.byNote ? '방명록으로 인사를 주고받아' : '평상에서 인사해'} 트인 사이${extra}`);
    } else if (rec.left) {
      lines.push(`${name}: 평상 쪽지 부탁${given}의 답례와 방명록에 인사를 남겼다`);
    } else if (rec.step === 3) {
      lines.push(`${name}: 평상 쪽지 부탁${given}의 답례를 남겼고, 평상 대문 앞에서 인사를 기다리는 중`);
    } else {
      lines.push(`${name}: 평상 쪽지 부탁${given}을 들어주고 답례 쪽지를 받은 사이`);
    }
    if (lines.length >= 3) break;
  }
  return lines.length ? lines.join(' / ') : null;
}

// ------------------------------------------------------------------ 수첩 Ⅲ 인물 기록 · 배지 · 화면 뷰

export function gateDossierFor(state, person) {
  const rec=state?.tower?.yard?.gate?.steps?.[person];
  if (!rec) return null;
  const openBond=(rec.step ?? 0) >= 4;
  const taste=rec.taste ? {tag:rec.taste, label:TASTE_LABELS[rec.taste] || rec.taste} : null;
  const rel=rec.rel || null;
  const entry=GATE_NOTE_BY_PERSON.get(person);
  return {
    step:rec.step ?? 0,
    openBond,
    taste,
    rel,
    replyExcerpt:rec.step >= 2 ? (entry?.reply || '') : '',
  };
}

export function gateBadgeCount(state) {
  if (!yardOpen(state)) return 0;
  const g=gateOf(state);
  if (!g) return 0;
  const inBoxIds=new Set(g.box.map(b=>b.noteId));
  return g.board.filter(n=>n.kind==='reply' || (['first','again'].includes(n.kind) &&
    !inBoxIds.has(n.id) && matchingBagItems(state,n.cat).some(it=>it.count>=n.qty))).length;
}

export function matchingBagItems(state, category, wish=null) {
  if (category==='pet') {
    return catRoster(state)
      .filter(r=>r.owned)
      .map(r=>({
        id:'pet:'+r.id,
        name:r.name,
        count:1,
        isWish:r.duty==='lap' || r.species==='cat',
        isPet:true,
        sub:r.species==='dog' ? '강아지' : '고양이',
      }))
      .sort((a,b)=>Number(b.isWish)-Number(a.isWish));
  }
  const items=[];
  for (const [id,count] of Object.entries(state?.items || {})) {
    if (!(count > 0)) continue;
    if (!itemMatchesCategory(id,category)) continue;
    items.push({
      id,
      name:gateItemName(id),
      count,
      quality:teaItemQuality(id),
      isWish:itemMatchesWish(id,wish),
      isPet:false,
    });
  }
  items.sort((a,b)=>(Number(b.isWish)-Number(a.isWish)) || (b.count - a.count) || a.name.localeCompare(b.name,'ko'));
  return items;
}

export function teaTrayBagItems(state) {
  const list=[];
  for (const [id,count] of Object.entries(state?.items || {})) {
    if (!(count > 0) || !isTeaTrayItem(id)) continue;
    const tag=teaItemTasteTag(id);
    list.push({
      id,
      name:gateItemName(id),
      count,
      tag,
      tagLabel:TASTE_SHORT_LABELS[tag] || tag,
      quality:teaItemQuality(id),
      warm:isWarmTeaItem(id),
    });
  }
  list.sort((a,b)=>(b.quality - a.quality) || a.name.localeCompare(b.name,'ko'));
  return list;
}

const SEAT_LABELS = Object.freeze({L:'테이블 1 · 왼쪽', R:'테이블 3 · 오른쪽', G:'대문 앞', F:'담장 너머'});
const NEXT_SLOT_TIMES = Object.freeze(PORCH_SLOTS.map((_,i)=>{
  const next=(i+1)%PORCH_SLOTS.length;
  return `${PORCH_SLOTS[next]} ${String(PORCH_SLOT_HOURS[next]).padStart(2,'0')}:00`;
}));

export function gateNotesView(state) {
  const g=gateOf(state) || initialGate();
  const decoIds=porchDecoIds(g.tea?.deco);
  const now=state?.clock ? backyardMinutes(state.clock) : 0;
  const mDay=state?.clock ? gateMorningDay(state) : 0;
  const curDay=state?.clock ? porchTime(state).day : 1;
  const slotIdx=porchSlotIndex(state);
  const affinities=characterAffinities(state);
  const boxByNote=new Map(g.box.map(b=>[b.noteId,b]));
  const guests=waitingPorchGuests(state);
  const atPorch=canReceivePorchVisitHere(state);

  const busy=porchUnavailablePeople(state);
  const teaGuests=atPorch ? (g.guests || []).filter(gst=>!busy.has(gst.person)).map(gst=>{
    if (gst.rare) {
      return {
        ...gst,
        rare:true,
        seatLabel:SEAT_LABELS[gst.seat] || '대문 앞',
        badge:'귀한 손님',
        ex:gst.ex || PORCH_SPECIAL_GUESTS.find(guest=>guest.name===gst.person)?.ex || PORCH_RARE_GUEST.ex,
        done:gst.done || {},
      };
    }
    const gp=porchGuestProfile(gst.person);
    const aff=affinities.get(gst.person) || {score:0, stage:'얼굴만 아는 사이'};
    const favor=gp.favor;
    const favorBag=favor.needCat ? matchingBagItems(state, favor.needCat).filter(it=>!it.isPet && it.count >= 1)
      .map(it=>({...it,rewards:porchRewards(state,gst.person,it.id,1,'tea-favor')})) : [];
    return {
      ...gst,
      rare:false,
      dialogue:gst.done?.talk && !gst.done.talkChoice ? null : porchDialogue(gst.person,gst.arrivedSlot || porchSlotKey(state),gst.done?.talkChoice),
      seatLabel:SEAT_LABELS[gst.seat] || '마루',
      badge:gst.close ? '단골 · 친한 사이' : gst.seat==='F' ? '처음 보는 얼굴' : gst.first ? '처음 온 손님' : '또 온 손님',
      stayLabel:Number.isSafeInteger(gst.leaveAt) && state?.clock
        ? (()=>{ const m=Math.max(0, gst.leaveAt - backyardMinutes(state.clock)); return m >= 60 ? `잠깐 들름 · ${Math.round(m/60)}시간쯤 머묾` : '잠깐 들름 · 곧 일어남'; })()
        : '',
      favoriteSlotLabel:PORCH_SLOTS[gp.slot] || '낮',
      affinity:aff,
      hasLetter:hasPorchTeaLetter(state, gst.person) || isGateOpenBond(state, gst.person),
      shareOptions:(g.tea?.tray || []).flatMap((t,idx)=>t?.itemId ? [{
        idx,itemId:t.itemId,name:gateItemName(t.itemId),qty:t.qty,quality:teaItemQuality(t.itemId),
        rewards:porchRewards(state,gst.person,t.itemId),
      }] : []),
      favor:{
        q:favor.q,
        needCat:favor.needCat || null,
        needLabel:favor.needLabel || '',
        pick:favor.pick || null,
        gift:favor.gift,
        bag:favorBag,
        canGive:!favor.needCat || favorBag.length > 0,
      },
      done:gst.done || {},
    };
  }) : [];

  const traces=(g.traces || []).map(tr=>({
    ...tr,
    slotLabel:PORCH_SLOTS[tr.slot] || '',
  }));

  const noteView=n=>{
    const entry=GATE_NOTE_BY_PERSON.get(n.from);
    const box=boxByNote.get(n.id);
    const boxed=box ? {...box,name:box.itemId.startsWith('pet:') ? '멍냥이 나들이 약속' : gateItemName(box.itemId),
      rewards:boxedRewards(state,box,n.kind)} : null;
    const cat=GATE_CATEGORIES[n.cat] || {label:n.cat};
    const bag=boxed || n.kind==='reply' || n.kind==='expired' ? [] : matchingBagItems(state, n.cat, n.kind==='first' ? entry?.wish : null)
      .map(it=>({...it,rewards:porchRewards(state,n.from,it.id,n.qty,n.kind)}));
    const canGive=!boxed && bag.some(it=>it.count >= n.qty);
    const body=gateNoteBody(n);
    return {
      ...n,
      paperSpec:GATE_PAPERS[n.paper] || GATE_PAPERS.notebook,
      catLabel:cat.label,
      wishLabel:n.kind==='first' ? (entry?.wish?.label || '') : '',
      body,
      boxed,
      bag,
      canGive,
      settleLeft:boxed ? Math.max(0, boxed.settleAt - now) : null,
      daysLeft:(n.kind==='first' || n.kind==='again') ? Math.max(0, GATE_EXPIRE_DAYS - (mDay - n.postedAt)) : null,
      rewardName:n.rewardItem ? gateItemName(n.rewardItem) : '',
      rewards:n.rewards || (n.rewardItem ? [{id:n.rewardItem,name:gateItemName(n.rewardItem),qty:1,original:true}] : []),
      tasteLabel:n.revealTaste ? (TASTE_LABELS[n.revealTaste] || n.revealTaste) : '',
      affinity:affinities.get(n.from) || {score:0, stage:'얼굴만 아는 사이'},
    };
  };
  const notes=g.board.map(noteView);
  const replies=(g.replies || []).map(noteView);

  // 주고받은 사람 목록
  const people=Object.entries(g.steps || {}).map(([person,rec])=>{
    const aff=affinities.get(person) || {score:0, stage:'얼굴만 아는 사이'};
    const graduated=(aff.score ?? 0) >= 30;
    const stepLabel=graduated ? '동료 졸업'
      : rec.step>=4 ? '트인 사이'
      : rec.step===3 ? (rec.left ? '인사 남김' : '평상 방문 대기')
      : rec.step===2 ? '답례 수령'
      : rec.step===1 ? '쪽지함 접수'
      : '부탁 진행';
    return {
      person,
      step:rec.step ?? 0,
      stepLabel,
      graduated,
      openBond:(rec.step ?? 0)>=4,
      score:aff.score ?? 0,
      stage:aff.stage || '얼굴만 아는 사이',
      tasteLabel:rec.taste ? (TASTE_LABELS[rec.taste] || rec.taste) : '',
      rel:rec.rel || null,
    };
  }).sort((a,b)=>(b.step - a.step) || (b.score - a.score) || a.person.localeCompare(b.person,'ko'));

  // 방명록 (28명)
  const book=GATE_NOTES_28.map(entry=>{
    const b=g.book?.[entry.person] || null;
    const gp=porchGuestProfile(entry.person);
    return {
      person:entry.person,
      met:Boolean(b?.met),
      traced:Boolean(b && !b.met),
      visits:b?.visits ?? 0,
      slots:b?.slots || [],
      liked:b?.liked || [],
      reveals:b?.reveals || [],
      favoriteSlotLabel:PORCH_SLOTS[gp.slot] || '낮',
    };
  });
  const bookMetCount=book.filter(b=>b.met || b.traced).length;

  const attraction=porchAttraction(state);
  const chance=porchChance(state);
  const smells=porchSmells(state);
  const todayCount=g.todayDay===curDay ? (g.todayCount || 0) : 0;
  const frequency=porchFrequency(state);

  // 지금 할 일 한 줄 안내
  let guide=frequency==='끔' ? '평상 손님 방문이 꺼져 있어 · 설정의 일반 · 화면에서 빈도를 바꿀 수 있어.' : '다과와 장식을 차려 두면 시간대가 바뀔 때마다 이웃이 평상에 들러.';
  if (guests.length) {
    guide=`${josa(guests[0].person,'이','가')} 평상에서 기다리고 있어 · 맞이하기를 눌러 첫 인사를 나눠 봐.`;
  } else if (teaGuests.length) {
    const firstTea=teaGuests[0];
    const specialActivity=PORCH_SPECIAL_GUESTS.find(guest=>guest.name===firstTea.person)?.activity;
    guide=firstTea.rare && specialActivity ? `${josa(firstTea.person,'이','가')} 평상에 찾아왔어 · ${specialActivity} 이야기를 들어 봐.` : firstTea.rare
      ? `귀한 손님 ${josa(firstTea.person,'이','가')} 대문 앞에 ${firstTea.person==='도톰' ? '식재료 좌판을' : '보따리를'} 폈어 · 잠시 들러 구경해 봐.`
      : `${josa(firstTea.person,'이','가')} 평상 찻자리에 들렀어 · 다과를 나누거나 이야기를 걸어 봐.`;
  } else if (traces.length) {
    guide=`자리를 비운 사이 ${traces.length}명이 다녀간 흔적이 찻상에 있어 · 눌러 확인해 봐.`;
  } else if (notes.some(n=>n.kind==='reply')) {
    const rep=notes.find(n=>n.kind==='reply');
    guide=`${rep.from}의 답례 쪽지가 도착했어 · 코르크판에서 확인해 봐.`;
  } else if (notes.some(n=>n.canGive)) {
    const ready=notes.find(n=>n.canGive);
    guide=`${ready.from}의 부탁을 지금 바로 들어줄 수 있어 · 쪽지를 눌러 물건을 넣어 줘.`;
  } else if (g.box.length) {
    guide=`쪽지함에 ${g.box.length}건이 접수돼 있어 · 다음 아침 6시에 전해지고 답례가 와.`;
  } else if (notes.length) {
    guide=`코르크판에 부탁 쪽지 ${notes.length}장이 꽂혀 있어 · 물건이 모이면 쪽지함에 넣어 줘.`;
  }

  return {
    open:yardOpen(state),
    block:yardBlock(state),
    atPorchPlace:atPorch,
    guests,
    ...porchGreetingsView(g,porchSlotKey(state)),
    teaGuests,
    traces,
    notes,
    replies,
    boxCount:g.box.length,
    people,
    book,
    bookMetCount,
    log:g.log || [],
    tea:{
      trayCap:porchTrayCap(state),
      itemId:g.tea?.itemId || null,
      itemName:g.tea?.itemId ? gateItemName(g.tea.itemId) : '',
      deco:Object.fromEntries(PORCH_DECO_SLOTS.map(s=>[s.id,decoIds.find(id=>PORCH_PROP_BY_ID.get(id).slot===s.id) || null])),
      props:decoIds,
      propSpecs:decoIds.map(id=>PORCH_PROP_BY_ID.get(id)),
      tray:PORCH_TRAY_SLOTS.map((slot,i)=>{
        const t=Array.isArray(g.tea?.tray) ? g.tea.tray[i] : null;
        const tag=t ? teaItemTasteTag(t.itemId) : null;
        return {
          ...slot,
          itemId:t?.itemId || null,
          qty:t?.qty || 0,
          name:t ? gateItemName(t.itemId) : '',
          tag,
          tagLabel:tag ? (TASTE_SHORT_LABELS[tag] || tag) : '',
          quality:t ? teaItemQuality(t.itemId) : 0,
          warm:t ? isWarmTeaItem(t.itemId) : false,
          fresh:Boolean(t?.fresh),
        };
      }),
      bag:teaTrayBagItems(state),
    },
    attraction,
    chance,
    smells,
    todayCount,
    frequency,
    todayCap:PORCH_FREQUENCIES[frequency].dailyCap,
    slotIdx,
    slotKey:porchSlotKey(state),
    slotVisitorArrived:porchSlotUsed(state,g,porchSlotKey(state)),
    nextSlotLabel:NEXT_SLOT_TIMES[slotIdx] || '아침 05:00',
    slotRolled:g.slotRoll?.key===porchSlotKey(state),
    slotRollPct:g.slotRoll?.key===porchSlotKey(state) ? Math.round((g.slotRoll.p || 0) * 100) : null,
    scene:porchScene(state),
    morningDay:mDay,
    guide,
    badge:gateBadgeCount(state),
  };
}
