// 잡우편 배달 — 날마다 뽑기, 등장 조건, 쿨다운·상한, 연쇄, 반응(간직·버림·할인 쪽지·일정·지도 표시).
// 모델은 부르지 않는다. 원고는 random-mail-data.js의 조각을 편지 id 씨앗으로 조합한다.
// mail.js가 이 파일을 부른다. 이 파일은 mail.js를 부르지 않는다(순환 방지).
import {
  RANDOM_MAIL_BY_ID,
  RANDOM_MAIL_CATEGORIES,
  RANDOM_MAIL_FREQUENCIES,
  RANDOM_MAIL_REACTIONS,
  RANDOM_MAIL_TEMPLATES,
  RANDOM_MAIL_WEATHER_PHRASES,
  composeRandomLetter,
  randomMailRng,
  seasonOfMonth,
} from './random-mail-data.js';
import {placeById} from './data.js';
import {TOWER_FLOORS, TOWER_ZONES} from './tower-db-data.js';
import {JOB_CATALOG} from './job-catalog.js';
import {catById,recordBaseName} from './cat-data.js';
import {adventureDay, calendarDayIndex, worldTime, worldWeather} from './world-clock.js';
import {homeCitySpec, homeDwellingName} from './home-city.js';

const DAY = 24 * 60;
const CATCH_UP_DAYS = 3;
const KEEP_DAYS = 30;
const MAX_MARKS = 6;
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const whole = n => Number.isSafeInteger(n) && n >= 0;
const JOB_NAME = new Map(JOB_CATALOG.map(j => [j.id, j.name]));
const ZONE_BOSS_FLOORS = new Set();
{
  const top = new Map();
  for (const f of TOWER_FLOORS) top.set(f.zoneId, Math.max(top.get(f.zoneId) || 0, f.floor));
  for (const fl of top.values()) ZONE_BOSS_FLOORS.add(fl);
}

export const RANDOM_MAIL_DEFAULT_FREQUENCY = '보통';

// ------------------------------------------------------------------ 저장 구조

export function initialRandomMail(today = 0) {
  // 처음 만든 날(기존 세이브 이관 포함)은 굴리지 않는다. 다음 게임 날부터 온다.
  return {version: 1, lastRolledDay: today, history: {}, chains: {}, coupons: [], marks: [], schedules: []};
}

export function validRandomMail(r) {
  if (r === undefined) return true;
  if (!plain(r) || r.version !== 1 || !Number.isSafeInteger(r.lastRolledDay)) return false;
  if (!plain(r.history) || !plain(r.chains)) return false;
  if (!Array.isArray(r.coupons) || !Array.isArray(r.marks) || !Array.isArray(r.schedules)) return false;
  return true;
}

export function restoreRandomMail(mail, today = 0) {
  if (!plain(mail)) return;
  if (!plain(mail.settings)) mail.settings = {};
  if (!Object.hasOwn(RANDOM_MAIL_FREQUENCIES, mail.settings.random)) mail.settings.random = RANDOM_MAIL_DEFAULT_FREQUENCY;
  if (!Array.isArray(mail.settings.randomOff)) mail.settings.randomOff = [];
  if (!validRandomMail(mail.random) || mail.random === undefined) mail.random = initialRandomMail(today);
}

function randomState(mail, today) {
  restoreRandomMail(mail, today);
  return mail.random;
}

// ------------------------------------------------------------------ 조건과 빈칸 값

function dayStartMinutes(state, now, today, day) {
  const t = worldTime(state);
  const sinceMidnight = t.hour * 60 + t.minute;
  return now - sinceMidnight - (today - day) * DAY;
}

function ownedCatName(state) {
  const owned = state?.tower?.cats?.owned;
  if (!Array.isArray(owned)) return null;
  const activeId = state.tower.cats.active?.id;
  const sorted = [...owned].sort((a, b) => (a.id === activeId ? -1 : 0) - (b.id === activeId ? -1 : 0));
  for (const rec of sorted) {
    const entry = rec?.stray ? rec.stray : catById.get(rec?.id);
    const species = entry?.species || 'cat';
    if (species !== 'cat') continue;
    const name = rec.nickname || recordBaseName(rec);
    if (name) return String(name);
  }
  return null;
}

export function randomMailFacts(state, now = state?.clock?.elapsedMinutes ?? 0) {
  const t = worldTime(state);
  const highest = Number.isSafeInteger(state?.tower?.highestFloor) ? state.tower.highestFloor : 0;
  const visited = new Set(Array.isArray(state?.visited) ? state.visited : []);
  const flags = new Set();
  if (ownedCatName(state)) flags.add('cat');
  if (state?.tower?.yard && (state.tower.yard.seen?.length || state.tower.yard.plots?.some(p => p?.seed) || ownedCatName(state))) flags.add('yard');
  if ((state?.log || []).some(line => line?.combatTactic?.crisis)) flags.add('rescued');
  if ((state?.tower?.clearedFloors || []).some(fl => ZONE_BOSS_FLOORS.has(fl))) flags.add('zoneClear');
  if ((state?.field?.mail?.outbox || []).some(o => o.fromPlace === 'fourways' && o.sentAt !== null)) flags.add('sentFourways');
  if (homeCitySpec(state)) flags.add('home');
  return {
    floor: highest,
    visited,
    jobId: state?.career?.jobId || null,
    weatherId: worldWeather(state).id,
    season: seasonOfMonth(t.month),
    weekday: t.weekday,
    flags,
    day: (state?.clock ? adventureDay(state.clock, now) : 0) + 1,
  };
}

export function randomTemplateEligible(t, facts) {
  const w = t.when || {};
  if (Number.isFinite(w.minFloor) && facts.floor < w.minFloor) return false;
  if (Number.isFinite(w.maxFloor) && facts.floor > w.maxFloor) return false;
  if (Array.isArray(w.visited) && !w.visited.every(p => facts.visited.has(p))) return false;
  if (Array.isArray(w.notVisited) && w.notVisited.some(p => facts.visited.has(p))) return false;
  if (Array.isArray(w.anyVisited) && !w.anyVisited.some(p => facts.visited.has(p))) return false;
  if (w.hasJob === true && !facts.jobId) return false;
  if (Array.isArray(w.job) && !w.job.includes(facts.jobId)) return false;
  if (Array.isArray(w.weather) && !w.weather.includes(facts.weatherId)) return false;
  if (Array.isArray(w.season) && !w.season.includes(facts.season)) return false;
  if (Array.isArray(w.weekday) && !w.weekday.includes(facts.weekday)) return false;
  if (Array.isArray(w.flag) && !w.flag.every(f => facts.flags.has(f))) return false;
  if (Number.isFinite(w.minDay) && facts.day < w.minDay) return false;
  return true;
}

function zoneNameForFloor(floor) {
  const zone = TOWER_ZONES.find(z => floor >= z.startFloor && floor <= z.endFloor);
  return zone?.name || '탑';
}

function receivePlaceName(state) {
  const place = state?.place || 'tower0';
  if (/^tower\d+$/u.test(place) && place !== 'tower0') return '문턱도시';
  if (place === 'tower0') return '문턱도시';
  return placeById[place]?.name || '문턱도시';
}

export function randomMailVars(state, facts, {outpostName = '길드 우편함', seed = ''} = {}) {
  const t = worldTime(state);
  const rng = randomMailRng('vars|' + seed);
  const vars = {
    등반자: state?.player?.name || '등반자',
    거점: outpostName,
    장소: receivePlaceName(state),
    날씨: RANDOM_MAIL_WEATHER_PHRASES[facts.weatherId] || '맑은 날',
    요일: facts.weekday,
    계절: facts.season,
    날짜: `${t.month}월 ${t.dayOfMonth}일`,
    월: String(t.month),
    번호: String(1 + Math.floor(rng() * 60)),
  };
  if (facts.floor >= 1) {
    vars.층 = String(facts.floor);
    vars.구역 = zoneNameForFloor(facts.floor);
  }
  if (facts.jobId && JOB_NAME.has(facts.jobId)) vars.직업 = JOB_NAME.get(facts.jobId);
  const cat = ownedCatName(state);
  if (cat) vars.고양이 = cat;
  const home = homeCitySpec(state);
  if (home) {
    vars.주거도시 = home.cityName;
    vars.거처 = homeDwellingName(state, home);
  }
  return vars;
}

// ------------------------------------------------------------------ 편지 한 통 만들기

function slotHash(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function makeEntry(state, template, {id, sentAt, arriveAt, vars}) {
  const letter = composeRandomLetter(template, vars, id);
  const placeName = template.place ? (placeById[template.place]?.name || '') : '';
  const entry = {
    id,
    kind: 'random',
    from: letter.from,
    fromKind: 'random',
    fromPlace: placeName || '보낸 곳 모름',
    cause: `random:${template.id}`,
    templateId: template.id,
    cat: template.cat,
    vars,
    subject: letter.subject,
    sentAt: Math.max(0, sentAt),
    arriveAt: Math.max(0, arriveAt),
    openedAt: null,
    envelopeDesc: letter.envelope,
    enclosed: null,
    appointment: null,
    kept: false,
    reaction: null,
  };
  if (template.formal) {
    const wt = worldTime({...state, clock: {...state.clock, elapsedMinutes: entry.arriveAt}});
    entry.formal = {sender: letter.from, recipient: `등반자 ${vars.등반자}`, subject: letter.subject, date: `${wt.month}월 ${wt.dayOfMonth}일`};
  }
  return entry;
}

export function randomLetterBody(entry) {
  const template = RANDOM_MAIL_BY_ID.get(entry?.templateId);
  if (!template) {
    return {greeting: '', paragraphs: ['(종이가 낡아 글씨를 읽을 수 없다.)'], closing: '', signature: entry?.from || '', postscript: '', gist: '읽을 수 없는 편지', source: 'template'};
  }
  const letter = composeRandomLetter(template, entry.vars || {}, entry.id);
  return {
    greeting: letter.greeting,
    paragraphs: letter.paragraphs,
    closing: letter.closing,
    signature: letter.signature,
    postscript: letter.postscript,
    gist: letter.gist,
    source: 'template',
  };
}

// ------------------------------------------------------------------ 날마다 뽑기

function pickWeighted(list, weightOf, rng) {
  const total = list.reduce((s, x) => s + Math.max(0, weightOf(x)), 0);
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const x of list) {
    roll -= Math.max(0, weightOf(x));
    if (roll < 0) return x;
  }
  return list[list.length - 1];
}

function unopenedRandomCount(mail) {
  return mail.inbox.filter(m => m.kind === 'random' && m.openedAt === null).length;
}

function rollDay(state, mail, day, now, today, facts, helpers) {
  const r = mail.random;
  const freq = RANDOM_MAIL_FREQUENCIES[mail.settings.random] || RANDOM_MAIL_FREQUENCIES[RANDOM_MAIL_DEFAULT_FREQUENCY];
  if (!freq.dailyMax) return 0;
  const rng = randomMailRng(`random-day|${state.id || 'slot'}|${day}`);
  let count = 0;
  for (let k = 0; k < freq.dailyMax; k++) if (rng() < freq.perDay / freq.dailyMax) count++;
  const off = new Set(mail.settings.randomOff || []);
  const startedChains = new Set(Object.keys(r.chains));
  let delivered = 0;
  for (let k = 0; k < count; k++) {
    if (unopenedRandomCount(mail) >= freq.unopenedCap) break;
    const eligible = RANDOM_MAIL_TEMPLATES.filter(t => {
      if (t.weight <= 0 || off.has(t.cat)) return false;
      if (t.chain && (t.chain.step !== 0 || startedChains.has(t.chain.id))) return false;
      const last = r.history[t.id];
      if (Number.isSafeInteger(last)) {
        if (t.once) return false;
        const cd = t.cooldownDays ?? RANDOM_MAIL_CATEGORIES[t.cat].cooldownDays;
        if (day - last < cd) return false;
      }
      return randomTemplateEligible(t, facts);
    });
    if (!eligible.length) break;
    const cats = [...new Set(eligible.map(t => t.cat))];
    const cat = pickWeighted(cats, c => RANDOM_MAIL_CATEGORIES[c].weight, rng);
    const pool = eligible.filter(t => t.cat === cat);
    const template = pickWeighted(pool, t => t.weight, rng);
    if (!template) continue;
    const id = `rmail-${slotHash(`${state.id || 'slot'}|${day}|${k}|${template.id}`)}-${k}`;
    if (mail.inbox.some(m => m.id === id)) continue;
    const start = dayStartMinutes(state, now, today, day);
    const arriveAt = start + (7 * 60) + Math.floor(rng() * 12 * 60);
    const vars = randomMailVars(state, facts, {outpostName: helpers.outpostName, seed: id});
    const entry = makeEntry(state, template, {id, sentAt: arriveAt - 120 - Math.floor(rng() * 240), arriveAt, vars});
    mail.inbox.unshift(entry);
    r.history[template.id] = day;
    if (template.chain && template.chain.step === 0) r.chains[template.chain.id] = {step: 0, dueAt: null, delivered: true};
    delivered++;
  }
  return delivered;
}

function deliverDueChains(state, mail, now, facts, helpers) {
  const r = mail.random;
  for (const [chainId, ch] of Object.entries(r.chains)) {
    if (!plain(ch) || ch.delivered || !whole(ch.dueAt) || ch.dueAt > now) continue;
    const template = RANDOM_MAIL_TEMPLATES.find(t => t.chain?.id === chainId && t.chain.step === ch.step);
    if (!template) { ch.delivered = true; continue; }
    const id = `rmail-${slotHash(`${state.id || 'slot'}|chain|${chainId}|${ch.step}`)}-c${ch.step}`;
    if (!mail.inbox.some(m => m.id === id)) {
      const vars = randomMailVars(state, facts, {outpostName: helpers.outpostName, seed: id});
      mail.inbox.unshift(makeEntry(state, template, {id, sentAt: ch.dueAt - 180, arriveAt: ch.dueAt, vars}));
      r.history[template.id] = facts.day - 1;
    }
    ch.delivered = true;
  }
}

function cleanup(state, mail, now, today) {
  const r = mail.random;
  const keepFrom = now - KEEP_DAYS * DAY;
  const removed = new Set();
  mail.inbox = mail.inbox.filter(m => {
    if (m.kind !== 'random' || m.kept || m.openedAt === null || m.openedAt >= keepFrom) return true;
    removed.add(m.id);
    return false;
  });
  for (const id of removed) delete mail.bodies[id];
  r.coupons = r.coupons.filter(c => !(c.used || c.until < now) || (now - (c.usedAt ?? c.until)) < 3 * DAY);
  const todayCal = calendarDayIndex(state.clock);
  r.schedules = r.schedules.filter(s => Number.isSafeInteger(s.calendarDay) ? s.calendarDay >= todayCal - 1 : s.day >= today - 1);
  r.marks = r.marks.filter(mk => mk.place !== state.place).slice(0, MAX_MARKS);
}

// mail.js의 syncMailState가 부른다. helpers: {outpostName}
export function processRandomMail(state, now, today, helpers = {}) {
  const mail = state.field.mail;
  const r = randomState(mail, today);
  const facts = randomMailFacts(state, now);
  cleanup(state, mail, now, today);
  deliverDueChains(state, mail, now, facts, helpers);
  const from = Math.max(r.lastRolledDay + 1, today - CATCH_UP_DAYS + 1);
  for (let day = from; day <= today; day++) rollDay(state, mail, day, now, today, facts, helpers);
  if (today > r.lastRolledDay) r.lastRolledDay = today;
}

// ------------------------------------------------------------------ 반응

function addLog(state, text, meta) {
  state.log.push({
    id: globalThis.crypto.randomUUID(),
    role: 'system',
    text,
    place: state.place,
    turn: state.turn,
    letter: meta,
  });
}

export function randomMailReactions(entry) {
  const template = RANDOM_MAIL_BY_ID.get(entry?.templateId);
  return (template?.reactions || []).filter(r => RANDOM_MAIL_REACTIONS[r]);
}

export function reactToRandomMail(state, mailId, reaction) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 마친 뒤 해 줘.');
  const mail = state.field.mail;
  const now = state.clock.elapsedMinutes;
  const today = adventureDay(state.clock, now);
  const r = randomState(mail, today);
  const entry = mail.inbox.find(m => m.id === mailId && m.kind === 'random');
  if (!entry) throw new Error('편지를 찾을 수 없어.');
  if (entry.openedAt === null) throw new Error('먼저 편지를 읽어 줘.');
  const template = RANDOM_MAIL_BY_ID.get(entry.templateId);
  let result = {reaction, message: ''};

  if (reaction === 'keep') {
    entry.kept = !entry.kept;
    result.message = entry.kept ? '편지를 「간직함」에 넣었다. 자동 정리에서 빠진다.' : '편지를 간직함에서 뺐다.';
  } else if (reaction === 'discard') {
    mail.inbox = mail.inbox.filter(m => m.id !== mailId);
    delete mail.bodies[mailId];
    result.message = `${entry.from}의 편지를 버렸다.`;
  } else {
    if (!template || !template.reactions.includes(reaction)) throw new Error('이 편지에는 그 반응을 할 수 없어.');
    if (entry.reaction) throw new Error('이 편지에는 이미 반응했어.');
    entry.reaction = reaction;
    const rng = randomMailRng('react|' + entry.id);
    if (reaction === 'coupon') {
      const c = template.coupon;
      const letter = composeRandomLetter(template, entry.vars || {}, entry.id);
      const off = typeof c.off === 'string' ? Number(letter.vars[c.off]) : Number(c.off);
      const placeName = placeById[c.shop]?.name || c.shop;
      r.coupons.unshift({id: entry.id, shop: c.shop, off, until: now + c.days * DAY, used: false, from: entry.from});
      result.message = `할인 쪽지를 챙겼다. ${placeName} 가게에서 한 번 ${off}닢을 깎는다(${c.days}일 안).`;
    } else if (reaction === 'schedule') {
      const s = template.schedule;
      const [lo, hi] = s.inDays;
      const day = today + lo + Math.floor(rng() * (hi - lo + 1));
      const calendarDay = calendarDayIndex(state.clock) + (day - today);
      r.schedules = r.schedules.filter(x => x.id !== entry.id);
      r.schedules.push({id: entry.id, label: s.label, place: s.place, day, calendarDay, slot: '낮'});
      result.message = `「알아둔 일정」에 적었다 · ${s.label} (${day - today}일 뒤 낮, ${placeById[s.place]?.name || s.place}).`;
    } else if (reaction === 'mapMark') {
      const mk = template.mapMark;
      const floor = mk.floor === 'reached' ? (state.tower?.highestFloor || 0) : null;
      const place = mk.place || (floor >= 1 ? `tower${floor}` : null);
      if (place && placeById[place]) {
        r.marks = [{id: entry.id, place, title: template.cat === 'guild' ? '길드 회람' : entry.subject || '편지 표시'}, ...r.marks.filter(x => x.place !== place)].slice(0, MAX_MARKS);
        result.message = `지도에 물음표를 하나 그렸다 · ${placeById[place].name}. 그곳에 가면 지워진다.`;
      } else {
        result.message = '표시할 자리를 찾지 못했다.';
      }
    } else if (reaction === 'return') {
      result.message = '봉투 뒤에 「제 것이 아닙니다」라고 적어 우편함에 돌려보냈다.';
    } else if (reaction === 'reply') {
      result.message = '짧은 답을 적어 우편함에 넣었다.';
    } else if (reaction === 'chainOn') {
      result.message = '편지를 베껴 세 사람에게 보냈다. 장난이다.';
    }
    if (template.chain && template.chain.advanceOn === reaction) {
      const next = RANDOM_MAIL_TEMPLATES.find(t => t.chain?.id === template.chain.id && t.chain.step === template.chain.step + 1);
      if (next) {
        const [lo, hi] = next.chain.afterDays;
        const days = lo + Math.floor(rng() * (hi - lo + 1));
        r.chains[template.chain.id] = {step: next.chain.step, dueAt: now + days * DAY, delivered: false};
        result.chained = true;
      }
    }
  }
  state.field.revision++;
  addLog(state, `잡우편 · ${result.message}`, {id: entry.id, action: 'random-react', reaction, from: entry.from});
  return result;
}

export function openAllRandomMail(state, isVisible) {
  const mail = state.field.mail;
  const now = state.clock.elapsedMinutes;
  let n = 0;
  for (const m of mail.inbox) {
    if (m.kind !== 'random' || m.openedAt !== null || m.arriveAt > now || !isVisible(m)) continue;
    mail.bodies[m.id] = {...randomLetterBody(m), provider: '', model: '', writtenAt: now};
    m.openedAt = now;
    n++;
  }
  if (n) {
    state.field.revision++;
    addLog(state, `잡우편 · 안 뜯은 잡우편 ${n}통을 한꺼번에 읽었다.`, {id: `random-all-${now}`, action: 'random-open-all', count: n});
  }
  return n;
}

// ------------------------------------------------------------------ 할인 쪽지 · 일정 · 지도

export function usableMailCoupon(state, place) {
  const r = state?.field?.mail?.random;
  if (!r) return null;
  const now = state.clock?.elapsedMinutes ?? 0;
  const list = r.coupons.filter(c => !c.used && c.shop === place && c.until >= now);
  return list.sort((a, b) => b.off - a.off || a.until - b.until)[0] || null;
}

export function spendMailCoupon(state, couponId) {
  const r = state?.field?.mail?.random;
  const c = r?.coupons.find(x => x.id === couponId);
  if (!c || c.used) return false;
  c.used = true;
  c.usedAt = state.clock?.elapsedMinutes ?? 0;
  return true;
}

export function activeMailCoupons(state) {
  const r = state?.field?.mail?.random;
  if (!r) return [];
  const now = state.clock?.elapsedMinutes ?? 0;
  return r.coupons.filter(c => !c.used && c.until >= now);
}

export function randomMailSchedules(state) {
  const r = state?.field?.mail?.random;
  if (!r || !state.clock) return [];
  const today = adventureDay(state.clock);
  const todayCal = calendarDayIndex(state.clock);
  return r.schedules.filter(s => Number.isSafeInteger(s.calendarDay) ? s.calendarDay >= todayCal : s.day >= today);
}

export function randomMailMapMarks(state) {
  const r = state?.field?.mail?.random;
  if (!r) return new Map();
  return new Map(r.marks.map(mk => [mk.place, {kind: 'mail', title: mk.title}]));
}

export function randomMailSceneLine(state) {
  if (!state?.clock) return null;
  const today = adventureDay(state.clock);
  const todayCal = calendarDayIndex(state.clock);
  const here = randomMailSchedules(state).find(s =>
    (Number.isSafeInteger(s.calendarDay) ? s.calendarDay === todayCal : s.day === today) && s.place === state.place
  );
  return here ? `오늘 이곳: ${here.label}(편지로 알게 된 일. 열리는지는 장면이 정한다)` : null;
}

export function updateRandomMailSettings(state, {frequency, toggleCat, allCats} = {}) {
  const mail = state.field.mail;
  restoreRandomMail(mail, adventureDay(state.clock));
  if (frequency !== undefined && Object.hasOwn(RANDOM_MAIL_FREQUENCIES, frequency)) mail.settings.random = frequency;
  if (allCats === 'on') mail.settings.randomOff = [];
  else if (allCats === 'off') mail.settings.randomOff = Object.keys(RANDOM_MAIL_CATEGORIES);
  if (toggleCat && RANDOM_MAIL_CATEGORIES[toggleCat]) {
    const off = new Set(mail.settings.randomOff);
    if (off.has(toggleCat)) off.delete(toggleCat);
    else off.add(toggleCat);
    mail.settings.randomOff = [...off];
  }
  state.field.revision++;
  return {random: mail.settings.random, randomOff: [...mail.settings.randomOff]};
}

// 디자인 미리보기와 테스트용: 정한 종 하나를 지금 바로 편지함에 넣는다(조건·상한을 보지 않는다).
export function forceRandomMail(state, templateId, {outpostName = '길드 우편함'} = {}) {
  const template = RANDOM_MAIL_BY_ID.get(templateId);
  if (!template) throw new Error(`모르는 잡우편 ${templateId}`);
  const mail = state.field.mail;
  const now = state.clock.elapsedMinutes;
  const today = adventureDay(state.clock, now);
  const r = randomState(mail, today);
  const facts = randomMailFacts(state, now);
  const id = `rmail-${slotHash(`${state.id || 'slot'}|force|${templateId}|${mail.inbox.length}`)}-f`;
  const vars = randomMailVars(state, facts, {outpostName, seed: id});
  const entry = makeEntry(state, template, {id, sentAt: now - 120, arriveAt: now, vars});
  mail.inbox.unshift(entry);
  r.history[template.id] = facts.day - 1;
  if (template.chain) r.chains[template.chain.id] = {step: template.chain.step, dueAt: null, delivered: true};
  return entry;
}
