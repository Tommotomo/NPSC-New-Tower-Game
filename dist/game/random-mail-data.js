// 잡우편 자료 — 인물이 아닌 곳에서 오는 편지(모델 호출 없음).
// 기획: 프로젝트 문서 claude/RANDOM-MAIL-PLAN.md
//
// ── 원고 한 종의 형식 ──────────────────────────────────────────────
// id          '갈래.장소.이름'. 저장에 남으니 바꾸지 않는다.
// weight      같은 갈래 안에서 뽑힐 무게(기본 3). 연쇄의 뒤 단계는 0.
// once        한 번만 온다.
// cooldownDays 다시 올 수 있기까지 날수. 비우면 갈래 기본값.
// when        등장 조건(RANDOM_MAIL_CONDITIONS).
// from        보낸 이 이름 후보.  place  부친 곳 장소 id(모르면 null).
// envelope    봉투 겉 묘사 후보.  subject 건명·제목 후보(장면 알림과 요지에도 쓴다).
// greeting    첫 줄 후보.
// body        문단 칸의 배열. 칸 하나가 문단 하나다.
//             칸 = 문자열 | 문자열 배열(하나 고름) | {chance: 0~1, alts: [...]}(그 확률로만 넣음)
// closing     맺음말 후보.  signature 서명 후보.  postscript 추신 후보(''은 추신 없음).
// vars        이 종에서만 쓰는 빈칸 값 후보. 예: {닢: [1, 2]}. 한 통 안에서는 같은 값을 쓴다.
// reactions   편지지 아래 반응 단추(간직·버림은 늘 있다). RANDOM_MAIL_REACTIONS.
// coupon      {shop: 장소 id, off: 닢 빈칸 이름 또는 숫자, days}  할인 쪽지(3닢 이하, 1회).
// schedule    {label, inDays: [최소, 최대], place}  「알아둔 일정」에 적을 것.
// mapMark     {place} 또는 {floor: 'reached'}  지도에 물음표 하나(이미 있는 곳만).
// look        장난편지 등의 표시 효과. RANDOM_MAIL_LOOKS.
// formal      true면 발신·수신·건명·날짜 서식으로 보인다.
// chain       {id, step, afterDays: [최소, 최대], advanceOn: 반응}  짧은 연쇄.
//             step 0은 보통 뽑기로 오고, 다음 단계는 앞 단계에서 advanceOn 반응을 고른 뒤 afterDays 지나 온다.
//
// ── 빈칸 ───────────────────────────────────────────────────────────
// {이름} 또는 조사를 붙인 {이름:은} 꼴. 조사는 받침에 맞춰 은/는, 이/가, 을/를, 과/와, 으로/로, 아/야, 이나/나, 이랑/랑, 이라/라, 이에요/예요로 바뀐다.
// 늘 있는 값: 등반자 거점 장소 날씨 요일 계절 날짜 월 번호
// 조건이 있어야 쓰는 값: 층·구역(when.minFloor ≥ 1) · 직업(when.hasJob 또는 when.job) · 고양이(when.flag에 'cat')

import {GUILD_MAIL} from './random-mail/guild.js';
import {TOWN_MAIL} from './random-mail/town.js';
import {NATION_MAIL} from './random-mail/nation.js';
import {FLYER_MAIL} from './random-mail/flyer.js';
import {INVITE_MAIL} from './random-mail/invite.js';
import {PRANK_MAIL} from './random-mail/prank.js';
import {CHAINLETTER_MAIL} from './random-mail/chainletter.js';
import {MISDELIVERED_MAIL} from './random-mail/misdelivered.js';
import {MYSTERY_MAIL} from './random-mail/mystery.js';
import {FAN_MAIL} from './random-mail/fan.js';
import {NEWS_MAIL} from './random-mail/news.js';
import {BILL_MAIL} from './random-mail/bill.js';
import {POSTCARD_MAIL} from './random-mail/postcard.js';
import {ANIMAL_MAIL} from './random-mail/animal.js';
import {HOME_MAIL} from './random-mail/home.js';

export const RANDOM_MAIL_VERSION = 1;

// 4.1절 빈도. 하루 평균은 뽑기의 기대값, 최대·상한은 넘지 않는다.
export const RANDOM_MAIL_FREQUENCIES = Object.freeze({
  끔: {id: '끔', perDay: 0, dailyMax: 0, unopenedCap: 0},
  적게: {id: '적게', perDay: 0.7, dailyMax: 1, unopenedCap: 6},
  보통: {id: '보통', perDay: 1.5, dailyMax: 3, unopenedCap: 10},
  많이: {id: '많이', perDay: 3, dailyMax: 5, unopenedCap: 16},
});

// 3절 갈래. weight는 갈래 뽑기 무게, cooldownDays는 같은 종이 다시 오기까지의 기본 날수.
export const RANDOM_MAIL_CATEGORIES = Object.freeze({
  guild: {id: 'guild', label: '길드 회람', stamp: '회람', weight: 12, cooldownDays: 20, paper: '길드 문장이 옅게 찍힌 회람지'},
  town: {id: 'town', label: '고을 공문', stamp: '공문', weight: 10, cooldownDays: 20, paper: '줄 친 서식지'},
  nation: {id: 'nation', label: '나라의 편지', stamp: '국서', weight: 3, cooldownDays: 40, paper: '푸른 비늘 무늬가 비치는 두꺼운 종이'},
  flyer: {id: 'flyer', label: '가게 전단', stamp: '전단', weight: 18, cooldownDays: 12, paper: '누런 갱지'},
  invite: {id: 'invite', label: '초대 · 구인', stamp: '초대', weight: 4, cooldownDays: 30, paper: '모서리를 접은 고운 종이'},
  prank: {id: 'prank', label: '장난편지', stamp: '???', weight: 10, cooldownDays: 15, paper: '공책을 찢은 종이'},
  chainletter: {id: 'chainletter', label: '행운의 편지', stamp: '행운', weight: 2, cooldownDays: 45, paper: '몇 번이나 베껴 쓴 얇은 종이'},
  misdelivered: {id: 'misdelivered', label: '잘못 온 편지', stamp: '오배송', weight: 6, cooldownDays: 30, paper: '남의 이름이 적힌 봉투'},
  mystery: {id: 'mystery', label: '정체 모를 쪽지', stamp: '???', weight: 6, cooldownDays: 25, paper: '어디서 왔는지 모를 종잇조각'},
  fan: {id: 'fan', label: '팬레터', stamp: '응원', weight: 5, cooldownDays: 25, paper: '삐뚤빼뚤 줄을 그은 편지지'},
  news: {id: 'news', label: '소식지 · 호외', stamp: '호외', weight: 6, cooldownDays: 20, paper: '잉크가 덜 마른 얇은 인쇄지'},
  bill: {id: 'bill', label: '고지서', stamp: '독촉', weight: 4, cooldownDays: 30, paper: '도장 칸이 있는 납작한 용지'},
  postcard: {id: 'postcard', label: '엽서', stamp: '엽서', weight: 9, cooldownDays: 20, paper: '한쪽에 그림이 있는 빳빳한 엽서'},
  animal: {id: 'animal', label: '동물 우편', stamp: '발자국', weight: 3, cooldownDays: 14, paper: '종이인지 잎사귀인지 모를 것'},
  home: {id: 'home', label: '이웃 소식', stamp: '이웃', weight: 8, cooldownDays: 14, paper: '문틈에 끼워 두던 익숙한 편지지'},
});

export const RANDOM_MAIL_ALWAYS_VARS = Object.freeze(['등반자', '거점', '장소', '날씨', '요일', '계절', '날짜', '월', '번호']);
export const RANDOM_MAIL_GUARDED_VARS = Object.freeze({
  층: 'minFloor',
  구역: 'minFloor',
  직업: 'job',
  고양이: 'cat',
  주거도시: 'home',
  거처: 'home',
});

// {날씨} 빈칸에 넣을 말. worldWeather(state).id → 「○○ 날」 꼴.
export const RANDOM_MAIL_WEATHER_PHRASES = Object.freeze({
  'clear': '맑은 날',
  'clear-night': '맑은 밤',
  'partly-cloudy': '구름 조금 낀 날',
  'overcast': '흐린 날',
  'windy': '바람 부는 날',
  'mist': '안개 낀 날',
  'rain': '가랑비 오는 날',
  'shower': '소나기 쏟아지는 날',
  'snow': '눈 내리는 날',
  'heavy-snow': '함박눈 펑펑 내리는 날',
  'indoor-calm': '바깥이 조용한 날',
  'indoor-night': '등불 켠 밤',
});

export function seasonOfMonth(month) {
  const m = Number(month);
  if (m >= 3 && m <= 5) return '봄';
  if (m >= 6 && m <= 8) return '여름';
  if (m >= 9 && m <= 11) return '가을';
  return '겨울';
}

// 4.3절 등장 조건. 값은 모두 게임 상태에서 바로 계산한다.
export const RANDOM_MAIL_CONDITIONS = Object.freeze([
  'minFloor', 'maxFloor',      // 가장 높이 오른 층
  'visited', 'notVisited',     // 장소 id 배열. visited는 모두 가 봤어야, notVisited는 하나도 안 가 봤어야
  'anyVisited',                // 장소 id 배열 중 하나라도
  'job', 'hasJob',             // 기본 직업 id 배열 / 직업이 있음
  'weather',                   // 날씨 id 배열(받는 날 기준)
  'season',                    // '봄' '여름' '가을' '겨울' 배열
  'weekday',                   // '일'~'토' 배열
  'flag',                      // 'cat'(뒤뜰에 고양이) 'yard'(뒤뜰을 연 적 있음) 'sentFourways'(네갈래 편지 나무로 부친 적) 'rescued'(위기 철수 구조) 'zoneClear'(구역 보스 격퇴)
  'minDay',                    // 모험 며칠째부터
]);

export const RANDOM_MAIL_REACTIONS = Object.freeze({
  return: {id: 'return', label: '돌려보낸다'},
  chainOn: {id: 'chainOn', label: '이어 쓴다'},
  coupon: {id: 'coupon', label: '쪽지를 챙긴다'},
  schedule: {id: 'schedule', label: '일정에 적는다'},
  mapMark: {id: 'mapMark', label: '지도에 표시한다'},
  reply: {id: 'reply', label: '짧게 답을 남긴다'},
});

export const RANDOM_MAIL_LOOKS = Object.freeze({
  mirror: '거울에 비춰야 읽히는 거꾸로 쓴 글',
  crayon: '색연필로 꾹꾹 눌러 쓴 글',
  glyph: '글자 대신 그림 기호',
  stain: '물에 젖어 번진 글',
  tiny: '아주 작은 글씨',
  stamp: '도장과 발자국',
  cutout: '여기저기서 오려 붙인 글자',
});

export const RANDOM_MAIL_TEMPLATES = Object.freeze([
  ...GUILD_MAIL,
  ...TOWN_MAIL,
  ...NATION_MAIL,
  ...FLYER_MAIL,
  ...INVITE_MAIL,
  ...PRANK_MAIL,
  ...CHAINLETTER_MAIL,
  ...MISDELIVERED_MAIL,
  ...MYSTERY_MAIL,
  ...FAN_MAIL,
  ...NEWS_MAIL,
  ...BILL_MAIL,
  ...POSTCARD_MAIL,
  ...ANIMAL_MAIL,
  ...HOME_MAIL,
]);

export const RANDOM_MAIL_BY_ID = new Map(RANDOM_MAIL_TEMPLATES.map(t => [t.id, t]));

// ── 조합기 ─────────────────────────────────────────────────────────

function hashString(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function randomMailRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashString(String(seed));
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(list, rng) {
  if (!Array.isArray(list)) return list;
  if (!list.length) return '';
  return list[Math.floor(rng() * list.length)];
}

const JOSA_PAIRS = Object.freeze({
  은: ['은', '는'], 는: ['은', '는'],
  이: ['이', '가'], 가: ['이', '가'],
  을: ['을', '를'], 를: ['을', '를'],
  과: ['과', '와'], 와: ['과', '와'],
  으로: ['으로', '로'], 로: ['으로', '로'],
  아: ['아', '야'], 야: ['아', '야'],
  이나: ['이나', '나'], 나: ['이나', '나'],
  이랑: ['이랑', '랑'], 랑: ['이랑', '랑'],
  이라: ['이라', '라'], 라: ['이라', '라'],
  이에요: ['이에요', '예요'], 예요: ['이에요', '예요'],
});
export const RANDOM_MAIL_JOSA = Object.freeze(Object.keys(JOSA_PAIRS));

export function attachJosa(word, particle) {
  const pair = JOSA_PAIRS[particle];
  if (!pair) return word + particle;
  const text = String(word ?? '');
  const last = text.charCodeAt(text.length - 1);
  if (!(last >= 0xAC00 && last <= 0xD7A3)) {
    // 숫자로 끝나면 읽는 소리로 받침을 본다(1·3·6·7·8·0은 받침 있음).
    const digit = text.match(/(\d)$/u)?.[1];
    if (digit !== undefined) {
      const has = '136780'.includes(digit);
      if (particle === '으로' || particle === '로') return text + (digit === '1' || digit === '7' || digit === '8' ? '로' : has ? '으로' : '로');
      return text + (has ? pair[0] : pair[1]);
    }
    return text + pair[0] + '(' + pair[1] + ')';
  }
  const jong = (last - 0xAC00) % 28;
  if (particle === '으로' || particle === '로') return text + (jong === 0 || jong === 8 ? '로' : '으로');
  return text + (jong === 0 ? pair[1] : pair[0]);
}

const SLOT_RE = /\{([가-힣]+)(?::([가-힣]+))?\}/gu;

export function templatePlaceholders(text) {
  const out = [];
  for (const m of String(text).matchAll(SLOT_RE)) out.push({name: m[1], josa: m[2] || null});
  return out;
}

function fill(text, values) {
  return String(text).replace(SLOT_RE, (whole, name, josa) => {
    if (!Object.hasOwn(values, name)) return whole;
    const value = String(values[name]);
    return josa ? attachJosa(value, josa) : value;
  });
}

function resolveSlot(slot, rng) {
  if (typeof slot === 'string') return slot;
  if (Array.isArray(slot)) return pick(slot, rng);
  if (slot && typeof slot === 'object') {
    const roll = rng();
    const alt = pick(slot.alts, rng);
    return roll < (slot.chance ?? 1) ? alt : null;
  }
  return null;
}

// ctx: {등반자, 거점, 장소, 날씨, 요일, 계절, 날짜, 월, 번호, 층?, 구역?, 직업?, 고양이?}
// seed: 편지 id(같은 id면 같은 원고).
export function composeRandomLetter(template, ctx, seed = template.id) {
  const rng = randomMailRng(String(seed) + '|' + template.id);
  const varPicks = {};
  for (const [name, options] of Object.entries(template.vars || {})) varPicks[name] = pick(options, rng);
  const values = {...ctx, ...varPicks};
  const one = list => fill(pick(list, rng), values);
  const from = one(template.from);
  const subject = one(template.subject);
  const envelope = one(template.envelope);
  const greeting = one(template.greeting);
  const paragraphs = [];
  for (const slot of template.body) {
    const text = resolveSlot(slot, rng);
    if (text) paragraphs.push(fill(text, values));
  }
  const closing = one(template.closing);
  const signature = one(template.signature);
  const postscript = one(template.postscript);
  const category = RANDOM_MAIL_CATEGORIES[template.cat];
  return {
    templateId: template.id,
    category: template.cat,
    stamp: category?.stamp || '',
    paper: category?.paper || '',
    look: template.look,
    formal: template.formal,
    from,
    fromPlace: template.place,
    subject,
    envelope,
    greeting,
    paragraphs,
    closing,
    signature,
    postscript,
    gist: subject.slice(0, 60),
    vars: varPicks,
  };
}

// ── 자료 검사 ───────────────────────────────────────────────────────

function textsOf(template) {
  const texts = [];
  const push = value => {
    if (typeof value === 'string') texts.push(value);
    else if (Array.isArray(value)) value.forEach(push);
    else if (value && typeof value === 'object' && Array.isArray(value.alts)) value.alts.forEach(push);
  };
  for (const key of ['from', 'envelope', 'subject', 'greeting', 'closing', 'signature', 'postscript']) push(template[key]);
  for (const slot of template.body || []) push(slot);
  return texts;
}

function guardSatisfied(template, guard) {
  const when = template.when || {};
  if (guard === 'minFloor') return Number(when.minFloor) >= 1;
  if (guard === 'job') return when.hasJob === true || (Array.isArray(when.job) && when.job.length > 0);
  if (guard === 'cat') return Array.isArray(when.flag) && when.flag.includes('cat');
  if (guard === 'home') return Array.isArray(when.flag) && when.flag.includes('home');
  return false;
}

// 문제 목록을 돌려준다. 빈 배열이면 통과.
export function validateRandomMailTemplates(templates = RANDOM_MAIL_TEMPLATES, {placeIds = null, jobIds = null} = {}) {
  const problems = [];
  const ids = new Set();
  const chains = new Map();
  const say = (t, msg) => problems.push(`${t?.id || '(id 없음)'}: ${msg}`);
  for (const t of templates) {
    if (!t.id || typeof t.id !== 'string') { say(t, 'id가 없다'); continue; }
    if (ids.has(t.id)) say(t, 'id가 겹친다');
    ids.add(t.id);
    if (!RANDOM_MAIL_CATEGORIES[t.cat]) say(t, `모르는 갈래 ${t.cat}`);
    if (!t.id.startsWith(t.cat + '.')) say(t, 'id가 갈래 이름으로 시작하지 않는다');
    for (const key of ['from', 'envelope', 'subject', 'greeting', 'closing', 'signature']) {
      if (!Array.isArray(t[key]) || !t[key].length || t[key].some(x => typeof x !== 'string' || !x.trim())) say(t, `${key} 후보가 비었다`);
    }
    if (!Array.isArray(t.postscript) || !t.postscript.length) say(t, 'postscript 후보가 없다(없으면 [\'\'])');
    if (!Array.isArray(t.body) || !t.body.length) say(t, '본문 칸이 없다');
    else if (!t.body.some(slot => typeof slot === 'string' || Array.isArray(slot))) say(t, '반드시 들어가는 본문 칸이 하나도 없다');
    for (const slot of t.body || []) {
      if (Array.isArray(slot) && (!slot.length || slot.some(x => typeof x !== 'string' || !x.trim()))) say(t, '본문 칸에 빈 후보가 있다');
      if (slot && typeof slot === 'object' && !Array.isArray(slot) && (!(slot.chance > 0 && slot.chance <= 1) || !Array.isArray(slot.alts) || !slot.alts.length)) say(t, '확률 칸 형식이 틀렸다');
    }
    for (const text of textsOf(t)) {
      for (const {name, josa} of templatePlaceholders(text)) {
        if (josa && !RANDOM_MAIL_JOSA.includes(josa)) say(t, `모르는 조사 ${josa}`);
        if (RANDOM_MAIL_ALWAYS_VARS.includes(name)) continue;
        if (Object.hasOwn(t.vars || {}, name)) continue;
        const guard = RANDOM_MAIL_GUARDED_VARS[name];
        if (!guard) { say(t, `모르는 빈칸 {${name}}`); continue; }
        if (!guardSatisfied(t, guard)) say(t, `{${name}} 빈칸에 필요한 조건이 when에 없다`);
      }
      const leftover = text.replace(SLOT_RE, '');
      if (/[{}]/u.test(leftover)) say(t, `중괄호가 남는다: ${text.slice(0, 30)}`);
    }
    for (const [name, options] of Object.entries(t.vars || {})) {
      if (!Array.isArray(options) || !options.length) say(t, `vars.${name} 후보가 없다`);
    }
    for (const key of Object.keys(t.when || {})) {
      if (!RANDOM_MAIL_CONDITIONS.includes(key)) say(t, `모르는 조건 ${key}`);
    }
    for (const r of t.reactions || []) {
      if (!RANDOM_MAIL_REACTIONS[r]) say(t, `모르는 반응 ${r}`);
    }
    if ((t.reactions || []).includes('coupon')) {
      const c = t.coupon;
      const off = typeof c?.off === 'string' ? t.vars?.[c.off] : [c?.off];
      if (!c || !c.shop || !Array.isArray(off) || off.some(n => !(Number.isInteger(n) && n >= 1 && n <= 3)) || !(c.days > 0)) say(t, '할인 쪽지 형식이 틀렸거나 3닢을 넘는다');
      // 할인 단추가 있으면 본문에도 할인 문장이 반드시 들어가야 한다(확률 칸이 아닌 곳에).
      const mentions = slot => (typeof slot === 'string' && slot.includes('{닢}')) || (Array.isArray(slot) && slot.every(x => x.includes('{닢}')));
      if (!(t.body || []).some(mentions)) say(t, '할인 쪽지가 있는데 할인 문장이 늘 들어가는 칸에 없다');
    } else if (t.coupon) say(t, 'coupon이 있는데 반응에 coupon이 없다');
    if ((t.reactions || []).includes('schedule') && !(t.schedule?.label && Array.isArray(t.schedule.inDays))) say(t, '일정 형식이 틀렸다');
    if ((t.reactions || []).includes('mapMark') && !(t.mapMark?.place || t.mapMark?.floor)) say(t, '지도 표시 형식이 틀렸다');
    if (t.look && !RANDOM_MAIL_LOOKS[t.look]) say(t, `모르는 표시 효과 ${t.look}`);
    if (placeIds) {
      const places = [t.place, t.coupon?.shop, t.schedule?.place, t.mapMark?.place, ...(t.when?.visited || []), ...(t.when?.notVisited || []), ...(t.when?.anyVisited || [])].filter(Boolean);
      for (const p of places) if (!placeIds.has(p)) say(t, `정본에 없는 장소 id ${p}`);
    }
    if (jobIds && Array.isArray(t.when?.job)) {
      for (const j of t.when.job) if (!jobIds.has(j)) say(t, `정본에 없는 직업 id ${j}`);
    }
    if (t.chain) {
      const {id, step} = t.chain;
      if (!id || !Number.isInteger(step) || step < 0) say(t, '연쇄 형식이 틀렸다');
      else {
        if (!chains.has(id)) chains.set(id, []);
        chains.get(id).push(t);
        if (step > 0 && t.weight !== 0) say(t, '연쇄 뒤 단계는 weight 0이어야 한다');
        if (step > 0 && !(Array.isArray(t.chain.afterDays) && t.chain.afterDays.length === 2)) say(t, '연쇄 뒤 단계에 afterDays가 없다');
      }
    }
  }
  for (const [id, list] of chains) {
    const steps = list.map(t => t.chain.step).sort((a, b) => a - b);
    steps.forEach((s, i) => { if (s !== i) problems.push(`연쇄 ${id}: 단계 번호가 0부터 이어지지 않는다 (${steps.join(',')})`); });
    for (const t of list) {
      const next = list.find(x => x.chain.step === t.chain.step + 1);
      if (next && !(t.reactions || []).includes(t.chain.advanceOn)) problems.push(`연쇄 ${id}: ${t.id}에 다음 단계로 가는 반응 ${t.chain.advanceOn}이 없다`);
    }
  }
  return problems;
}

export function randomMailStats(templates = RANDOM_MAIL_TEMPLATES) {
  const byCat = {};
  for (const t of templates) byCat[t.cat] = (byCat[t.cat] || 0) + 1;
  return {total: templates.length, byCat};
}
