import {placeById} from '../game/data.js';
import {porchNotificationsEnabled} from '../game/gate-notes-data.js';
import {dsIcon, escapeHTML as h, icon, popupHead, renderButton} from './shared.js';
import {renderSystemReceipt} from './combat-log.js';
import {clampPopupHeight, clampPopupPlace, clampPopupWidth} from './scene-popovers.js';

export const NOTICE_CATEGORIES = Object.freeze([
  Object.freeze({id: 'all', label: '전체'}),
  Object.freeze({id: 'news', label: '소식 · 일정'}),
  Object.freeze({id: 'quest', label: '의뢰 · 길드'}),
  Object.freeze({id: 'social', label: '인물 · 편지'}),
  Object.freeze({id: 'supply', label: '보급 · 성장'}),
  Object.freeze({id: 'yard', label: '뒤뜰 · 평상'}),
  Object.freeze({id: 'travel', label: '탐사 · 휴식'}),
  Object.freeze({id: 'system', label: '시스템'}),
]);

export const NOTICE_CATEGORY_LABELS = Object.freeze(
  Object.fromEntries(NOTICE_CATEGORIES.map(row => [row.id, row.label])),
);

const SHORT_CATEGORY_LABELS = Object.freeze({
  all: '전체',
  news: '소식',
  quest: '의뢰',
  social: '인물',
  supply: '보급',
  yard: '뒤뜰',
  travel: '탐사',
  system: '시스템',
});

const VALID_CATEGORIES = new Set(NOTICE_CATEGORIES.map(row => row.id).filter(id => id !== 'all'));
const ANNEX_NOTICE = /^(?:안채 )?(?:별채|우리 방|내 방|거처 · 일기|교환일기|둘만의 기록)(?:\s|$)/u;

const NORMALIZED_BADGES = Object.freeze({
  'SFX ON': '효과음 켜짐',
  'SFX OFF': '효과음 꺼짐',
  'BGM': '배경 음악',
  'RP FOCUS ON': 'RP 집중',
  'RP FOCUS OFF': 'RP 집중 해제',
  'ITEM USE': '물품 사용',
  'ITEM USED': '물품 소비',
  'ITEM GET': '물품 획득',
  'PURCHASED': '물품 구매',
  'REWARD': '보상',
  'QUEST CANCEL': '의뢰 취소',
  'QUEST': '의뢰',
  'QUEST ACCEPTED': '의뢰 수락',
  'NEW QUEST': '새 의뢰',
  'QUEST REMOVED': '의뢰 정리',
  'QUEST READY': '의뢰 완료',
  'THEME': '화면',
  'TARGET': '목적지',
  'PROFILE': '등반자',
  'MAP': '지도',
  'LAYOUT': '화면 너비',
  'INN REST': '여관 휴식',
  'NAP REST': '낮잠 휴식',
  'CAMP REST': '모닥불 휴식',
  'FONT SIZE': '글자 크기',
  'HEAL': '회복',
  'HP': '체력 회복',
  'ERROR': '연결 실패',
  'OFFLINE': '연결 실패',
  'SAVED': '저장',
  'PREVIEW': '미리보기',
});

const FIELD_ACTION_LABELS = Object.freeze({
  equip: '장비 장착',
  unequip: '장비 해제',
  'repair-gear': '장비 수리',
  'repair-all-gear': '장비 일괄 수리',
  'home-settle': '거처 정착 · 이사',
  'home-leave': '거처 정리',
  'rain-zone': '첫비의 물뿌리개',
  'town-buy': '물품 구매',
  'town-sell': '물품 되팔기',
  sell: '물품 되팔기',
  buy: '물품 구매',
  'dungeon-buy': '던전 물품 구매',
  'mago-buy': '마고 거래',
  'mago-reserve': '마고 예약',
  'dotom-buy': '도톰 식재료 구매',
  'rp-item-recovery': '물품 복구',
  'rp-item-cheat': '치트 지급',
  use: '물품 사용',
  craft: '연구실 제작',
  enhance: '장비 강화',
  'mine-ore': '광맥 채굴',
  'claim-supply': '길드 일일 보급',
  'stone-fuse': '마석 융합',
  'floor-dismantle': '장비 분해',
  gift: '선물',
  'heal-companion': '동료 치료',
  accept: '의뢰 수락',
  cancel: '의뢰 취소',
  claim: '의뢰 보상',
  'deliver-quest': '의뢰 납품 · 완료',
  'work-quest': '의뢰 수행 · 완료',
  'bond-task': '인연 의뢰 · 완료',
  'job-step': '직업 이야기',
  'inn-rest': '여관 휴식',
  'wev-accept': '종루 소식 · 수락',
  'wev-abandon': '종루 소식 · 손 떼기',
  'wev-watch': '종루 소식',
  'wev-hide': '종루 소식',
  'wev-unhide': '종루 소식',
  'wev-setting': '소식 설정',
  'wev-step': '종루 소식',
  'wev-late': '종루 소식 · 결말',
  'wev-heard': '종루 소식',
  'guild-register': '길드 · 등반패 도장',
  'guild-enroll': '길드 · 구조 명부',
  'guild-route': '길드 · 행선지 적기',
  'guild-route-close': '길드 · 귀환 장부',
  'guild-rescue-accept': '길드 · 붉은 핀',
  'guild-rescue-step': '길드 · 구조 의뢰',
  'guild-rescue-drop': '길드 · 구조 의뢰',
  'guild-pin-seen': '길드 · 붉은 핀',
  'guild-greet': '길드 · 구한 사람',
  'guild-expedition-join': '길드 · 원정 합류',
  'guild-expedition-act': '길드 · 합동 원정',
  'guild-expedition-drop': '길드 · 합동 원정',
  'guild-interview': '길드 회보 · 취재',
  'guild-article-submit': '길드 회보 · 원고',
  'guild-article-drop': '길드 회보',
  'guild-purchase': '길드 매점',
  'stroll-sweep': '둘러보기 · 한 바퀴',
  'stroll-deep': '둘러보기 · 더 깊이',
});

export function normalizeNoticeBadge(badge) {
  const text = String(badge ?? '').trim();
  if (!text) return '안내';
  if (Object.hasOwn(NORMALIZED_BADGES, text)) return NORMALIZED_BADGES[text];
  const coded = /^([A-Z][A-Z ]*) \/\/ T-0*(\d+)$/u.exec(text);
  if (coded) return ({MOVE: '이동', INSPECT: '조사'}[coded[1]] || coded[1]) + ' · ' + coded[2] + '턴';
  return text;
}

/**
 * 롤플레이 본문(#scene-reading-scroll)에 인라인 카드로 유지할 system 로그 판별.
 * 전투/보상 정산, 인연 의뢰 제안(의뢰 보기 버튼 포함)만 본문에 남기고,
 * 그 외 일반 system 기록(소식배 대기, 평상 부탁 쪽지, 목장, 이동, 휴식, 능력치, 선물 등)은
 * 단일 통합 알림 + 카테고리별 안내 모아보기로 이관한다.
 */
export function isSceneInlineSystemEntry(entry) {
  if (!entry || entry.role !== 'system') return false;
  if (entry.bondOffer || entry.odFoe?.reward) return true;
  if (entry.combatRound || entry.combatHit || entry.enemyStrike || entry.combatTactic) return true;
  if (
    entry.fieldAction ||
    entry.firstVisits ||
    entry.gateAction ||
    entry.annexAction ||
    entry.statInvestment ||
    entry.statReset ||
    entry.partyAction ||
    entry.scheduleEvent ||
    entry.gift ||
    entry.companionHeal
  ) {
    return false;
  }
  const text = String(entry.text || '');
  if (/(?:전투 격퇴|조우 완료|전투 스킬\s*「|반격\s*·|보스 강공|가한 피해|받은 피해|피해\s+\d+)/u.test(text)) {
    return Boolean(renderSystemReceipt(entry));
  }
  return false;
}

export function classifyNotice({badge = '', text = '', tone = 'info', category = '', entry = null} = {}) {
  if (category && VALID_CATEGORIES.has(category)) return category;
  const cleanBadge = String(badge ?? '').trim() ? normalizeNoticeBadge(badge) : '';
  const body = String(text || entry?.text || '');
  const combined = `${cleanBadge} ${body}`;
  const fa = String(entry?.fieldAction || '');

  if (tone === 'error') return 'system';
  if (
    (cleanBadge && (
      /^(?:저장|저장 실패|가져오기 실패|연결 실패|요청 중단|행동 지움|로그 |복구 완료|장 요약|효과음|배경 음악|화면|글자 크기|RP 집중|기록 관리|서신 받을 모델|안내|미리보기|등반자)$/u.test(cleanBadge) ||
      /(?:평상 설정|편지 설정|소식 설정|장기 기억 설정)/u.test(cleanBadge)
    )) ||
    fa === 'wev-setting'
  ) {
    return 'system';
  }

  // 뒤뜰 · 평상
  if (
    entry?.gateAction ||
    entry?.annexAction ||
    fa === 'dotom-buy' ||
    ANNEX_NOTICE.test(cleanBadge) ||
    /^(?:평상|납품 상자|고양이 방|강아지 방|동물 가족|뒤뜰|목장|텃밭|주방|도톰)/u.test(cleanBadge) ||
    /(?:평상 부탁 쪽지|평상 답례|평상 찻자리|평상 단골|납품 상자|목장 가축|목장 가공|부화기|고양이 방|강아지 방|별채|둘만의 기록|수거꾼이)/u.test(body)
  ) {
    return 'yard';
  }

  // 소식 · 일정
  if (
    entry?.scheduleEvent ||
    entry?.worldEvent ||
    fa.startsWith('wev-') ||
    fa.startsWith('stroll-') ||
    fa === 'guild-interview' ||
    fa === 'guild-article-submit' ||
    fa === 'guild-article-drop' ||
    /^(?:종루 소식|둘러보기|일정|약속 확정|길드 회보)/u.test(cleanBadge) ||
    /(?:소식배|대기 · \d+분|종루 소식|둘러보기|알아둔 일정)/u.test(body)
  ) {
    return 'news';
  }

  // 의뢰 · 길드
  if (
    entry?.bondOffer ||
    entry?.rpQuestOf ||
    fa.startsWith('guild-') ||
    ['accept', 'cancel', 'claim', 'deliver-quest', 'work-quest', 'bond-task', 'job-step'].includes(fa) ||
    /^(?:의뢰|새 의뢰|인연 의뢰|보상|길드|직업 이야기)/u.test(cleanBadge) ||
    /(?:의뢰를? (?:수락|완료|등록|취소|철회|중단)|인연 의뢰)/u.test(body)
  ) {
    return 'quest';
  }

  // 인물 · 편지
  if (
    entry?.gift ||
    entry?.companionHeal ||
    entry?.partyAction ||
    entry?.affinityEvent ||
    entry?.mailId ||
    fa === 'gift' ||
    fa === 'heal-companion' ||
    /^(?:선물|동료 치료|파티|동행|만난 사람|편지|동봉품 수령|잡우편|보관 삭제)/u.test(cleanBadge) ||
    /(?:에게 .*선물|(?:호감도|신뢰)\s*[+−-]|동봉품을 꺼내|편지를? (?:부쳤|보관|새로 받)|잡우편|함께 만남 ·|동행에 합류|동행에서 떠났)/u.test(body)
  ) {
    return 'social';
  }

  // 보급 · 성장
  if (
    entry?.statInvestment ||
    entry?.statReset ||
    entry?.magoTrade ||
    entry?.magoReservation ||
    entry?.crafted ||
    entry?.itemId ||
    entry?.rpItemRecoveryOf ||
    fa === 'rp-item-cheat' ||
    ['use', 'buy', 'sell', 'town-buy', 'town-sell', 'dungeon-buy', 'mago-buy', 'mago-reserve', 'equip', 'unequip', 'repair-gear', 'repair-all-gear', 'craft', 'enhance', 'mine-ore', 'claim-supply', 'stone-fuse', 'floor-dismantle'].includes(fa) ||
    /^(?:물품|장비|연구실|광맥|길드 일일 보급|마고|능력치|마석|전직|회복|체력 회복)/u.test(cleanBadge) ||
    /(?:능력치 포인트|×\d+\s*(?:획득|소비|반납|사용)|장비 (?:장착|해제|수리|강화)|강화 성공)/u.test(body)
  ) {
    return 'supply';
  }

  // 탐사 · 휴식
  if (
    entry?.firstVisits ||
    entry?.combatRound ||
    entry?.combatHit ||
    entry?.enemyStrike ||
    entry?.combatTactic ||
    ['inn-rest', 'home-settle', 'home-leave', 'rain-zone'].includes(fa) ||
    /^(?:이동|조사|첫 방문|여관|낮잠|모닥불|거처|주거 도시|첫비|지도|목적지|전투 정산)/u.test(cleanBadge) ||
    /(?:구역으로 이동|현장 조사를 진행|여관 숙박|낮잠으로|모닥불 곁에서|첫 방문 ·|→|전투 격퇴|조우 완료)/u.test(combined)
  ) {
    return 'travel';
  }

  return 'system';
}

export function deriveBadgeForSystemEntry(entry, category = '') {
  const text = String(entry?.text || '');
  const fa = String(entry?.fieldAction || '');
  if (entry?.bondOffer) return '인연 의뢰';
  if (entry?.combatRound || entry?.combatHit || entry?.enemyStrike || entry?.combatTactic) return '전투 정산';
  if (entry?.gateAction) {
    if (entry.gateAction.kind === 'note' || /^평상 부탁 쪽지/u.test(text)) return '평상 부탁 쪽지';
    if (entry.gateAction.kind === 'reply' || /^평상 답례/u.test(text)) return '평상 답례 쪽지';
    if (/^평상 찻자리/u.test(text)) return '평상 찻자리';
    if (/^평상 단골/u.test(text)) return '평상 단골';
    return '평상';
  }
  if (entry?.annexAction || /^별채/u.test(text)) return '거처 · 일기';
  if (entry?.scheduleEvent || /대기 · \d+분/u.test(text)) return '일정 대기';
  if (fa && Object.hasOwn(FIELD_ACTION_LABELS, fa)) return FIELD_ACTION_LABELS[fa];
  if (entry?.gift) return '선물';
  if (entry?.companionHeal) return '동료 치료';
  if (entry?.firstVisits || /^첫 방문/u.test(text)) return '첫 방문';
  if (entry?.statInvestment) return '능력치 투자';
  if (entry?.statReset) return '능력치 초기화';
  if (entry?.partyAction || /^함께 만남/u.test(text)) return '동행 · 만남';
  if (/^납품 상자/u.test(text)) return '납품 상자';
  if (/^(?:목장|부화기|작은 우리)/u.test(text) || /당번을 맡겼|파견대가/u.test(text)) return '목장';
  if (/고양이|강아지|놓아줌/u.test(text)) return '반려동물';
  if (/낮잠/u.test(text)) return '낮잠 휴식';
  if (/모닥불/u.test(text)) return '모닥불 휴식';
  if (/여관|숙박/u.test(text)) return '여관 휴식';
  if (/→/u.test(text)) return '이동';
  const cat = category || classifyNotice({entry});
  return NOTICE_CATEGORY_LABELS[cat] || '안내';
}

export function inferNoticeAction(item) {
  const cat = item?.category || 'system';
  const text = `${item?.badge || ''} ${item?.text || ''}`;
  if (ANNEX_NOTICE.test(item?.badge || '') || (cat === 'yard' && /별채|둘만의 기록|안채 (?:우리|내) 방/u.test(text))) {
    return {label: '거처 · 일기 열기', panel: 'book', tab: 'annex'};
  }
  if (cat === 'yard') {
    if (/평상/u.test(text)) return {label: '평상 열기', panel: 'cat', tab: 'gate'};
    if (/목장|납품 상자|가축|부화기|수거꾼/u.test(text)) return {label: '목장 열기', panel: 'cat', tab: 'ranch'};
    if (/강아지/u.test(text)) return {label: '강아지 방', panel: 'cat', tab: 'dogs'};
    if (/고양이|동물 가족/u.test(text)) return {label: '고양이 방', panel: 'cat', tab: 'cats'};
    if (/텃밭/u.test(text)) return {label: '텃밭 열기', panel: 'cat', tab: 'garden'};
    if (/주방/u.test(text)) return {label: '주방 열기', panel: 'house', tab: 'kitchen'};
    if (/연구실/u.test(text)) return {label: '연구실 열기', panel: 'house', tab: 'lab'};
    if (/안채/u.test(text)) return {label: '안채 열기', panel: 'house', tab: ''};
    return {label: '뒤뜰 열기', panel: 'cat', tab: ''};
  }
  if (cat === 'social') {
    if (/편지|동봉품|잡우편|서신/u.test(text)) return {label: '편지함 열기', panel: 'book', tab: 'mail'};
    return {label: '인연 · 동행', panel: 'companion', tab: ''};
  }
  if (cat === 'news') {
    if (/둘러보기/u.test(text)) return {label: '둘러보기', popup: 'explore'};
    if (/일정|대기|약속/u.test(text)) return {label: '일정표 보기', popup: 'schedule'};
    return {label: '소식 보기', popup: 'news'};
  }
  if (cat === 'quest') {
    if (/길드|붉은 핀|구조|원정|회보/u.test(text)) return {label: '길드 게시판', panel: 'guild', tab: ''};
    return {label: '의뢰 보기', panel: 'field', tab: 'quests', questId: item?.questId || ''};
  }
  if (cat === 'supply') {
    if (/능력치|전직/u.test(text)) return {label: '능력 · 전직', panel: 'book', tab: 'status'};
    if (/상점|구매|되팔기|마고|도톰/u.test(text)) return {label: '상점 열기', panel: 'field', tab: 'shop'};
    return {label: '가방 열기', panel: 'field', tab: 'bag'};
  }
  return null;
}

// ------------------------------------------------------------------ 슬롯별 런타임 안내 저장소 & 읽음 상태

const MAX_RUNTIME_NOTICES = 160;
const MAX_DISPLAY_NOTICES = 220;
const RUNTIME_KEY_PREFIX = 'npsc:tower:notices:v1:';
const READ_KEY_PREFIX = 'npsc:tower:notices-read:v1:';

const runtimeBySlot = new Map(); // slotId -> Array<RuntimeNotice>
const readBySlot = new Map();    // slotId -> Set<string> (notice ids marked read)
const baselineSeededSlots = new Set();
const seenLogIdsBySlot = new Map(); // slotId -> Set<string>
const recentEmittedBySlot = new Map(); // slotId -> Array<{norm, badge, category, ts}>

let activeSlotId = 'default';
let activeTurn = 0;
let activePlace = '';
let noticeCenterOpen = false;
let openFromToastHandler = null;
let onStoreChangeHandler = null;
let runtimeSeq = 0;

function canPersist() {
  try {
    const doc = globalThis.document;
    if (doc?.documentElement?.dataset?.preview === 'design' || doc?.documentElement?.dataset?.preview === 'fonts') return false;
    return Boolean(globalThis.localStorage);
  } catch {
    return false;
  }
}

function normText(value) {
  return String(value ?? '').trim().replace(/\s+/gu, ' ').replace(/[.。!！]+$/u, '');
}

function loadRuntime(slotId) {
  if (runtimeBySlot.has(slotId)) return runtimeBySlot.get(slotId);
  let rows = [];
  if (canPersist()) {
    try {
      const raw = JSON.parse(globalThis.localStorage.getItem(RUNTIME_KEY_PREFIX + slotId) || '[]');
      if (Array.isArray(raw)) {
        rows = raw.filter(r => r && typeof r.id === 'string' && typeof r.text === 'string').slice(0, MAX_RUNTIME_NOTICES);
      }
    } catch { rows = []; }
  }
  runtimeBySlot.set(slotId, rows);
  return rows;
}

function saveRuntime(slotId, rows) {
  if (!canPersist()) return;
  try {
    globalThis.localStorage.setItem(RUNTIME_KEY_PREFIX + slotId, JSON.stringify(rows.slice(0, MAX_RUNTIME_NOTICES)));
  } catch { /* ignore quota errors */ }
}

function loadReadSet(slotId) {
  if (readBySlot.has(slotId)) return readBySlot.get(slotId);
  let set = new Set();
  if (canPersist()) {
    try {
      const raw = JSON.parse(globalThis.localStorage.getItem(READ_KEY_PREFIX + slotId) || '[]');
      if (Array.isArray(raw)) set = new Set(raw.filter(v => typeof v === 'string').slice(-400));
    } catch { set = new Set(); }
  }
  readBySlot.set(slotId, set);
  return set;
}

function saveReadSet(slotId, set) {
  if (!canPersist()) return;
  try {
    globalThis.localStorage.setItem(READ_KEY_PREFIX + slotId, JSON.stringify([...set].slice(-400)));
  } catch { /* ignore quota errors */ }
}

export function resetNoticeStoreForTests() {
  runtimeBySlot.clear();
  readBySlot.clear();
  baselineSeededSlots.clear();
  seenLogIdsBySlot.clear();
  recentEmittedBySlot.clear();
  activeSlotId = 'default';
  activeTurn = 0;
  activePlace = '';
  noticeCenterOpen = false;
  runtimeSeq = 0;
}

export function setNoticeStoreContext(state) {
  if (!state) return;
  const slotId = String(state.id || 'default');
  activeSlotId = slotId;
  activeTurn = Number(state.turn ?? 0);
  activePlace = String(state.place || '');
  if (!baselineSeededSlots.has(slotId)) {
    seedSlotBaseline(state);
  }
}

export function seedSlotBaseline(state) {
  if (!state) return;
  const slotId = String(state.id || 'default');
  const seen = seenLogIdsBySlot.get(slotId) || new Set();
  const read = loadReadSet(slotId);
  const firstSeed = !baselineSeededSlots.has(slotId);
  for (const entry of state.log || []) {
    if (entry?.role === 'system' && entry.id) {
      seen.add(entry.id);
      if (firstSeed) read.add('log:' + entry.id);
    }
  }
  seenLogIdsBySlot.set(slotId, seen);
  baselineSeededSlots.add(slotId);
  if (firstSeed) saveReadSet(slotId, read);
}

export function registerNoticeCenterHooks({onOpenFromToast = null, onChange = null} = {}) {
  openFromToastHandler = onOpenFromToast;
  onStoreChangeHandler = onChange;
}

export function openNoticeCenterFromToast(notice = null) {
  if (typeof openFromToastHandler === 'function') openFromToastHandler(notice);
}

export function recordRuntimeNotice({
  badge = '',
  text = '',
  detail = '',
  tone = 'info',
  category = '',
  logId = '',
  slotId = activeSlotId,
  turn = activeTurn,
  place = activePlace,
} = {}) {
  const cleanText = String(text ?? '').trim();
  if (!cleanText) return null;
  const key = String(slotId || 'default');
  const cleanBadge = normalizeNoticeBadge(badge);
  const fullText = detail ? `${cleanText} (${detail})` : cleanText;
  const cat = classifyNotice({badge: cleanBadge, text: fullText, tone, category});
  const now = Date.now();
  const norm = normText(fullText);

  const recent = recentEmittedBySlot.get(key) || [];
  recent.push({norm, shortNorm: normText(cleanText), badge: cleanBadge, category: cat, ts: now});
  recentEmittedBySlot.set(key, recent.filter(row => now - row.ts < 4000).slice(-24));

  // If this notice directly mirrors a state.log entry (logId supplied), mark read if open and don't duplicate in runtime store.
  if (logId) {
    const id = 'log:' + logId;
    if (noticeCenterOpen) {
      const read = loadReadSet(key);
      read.add(id);
      saveReadSet(key, read);
    }
    onStoreChangeHandler?.();
    return {id, category: cat, badge: cleanBadge, text: fullText, tone, turn, place};
  }

  const rows = loadRuntime(key);
  // Deduplicate immediate consecutive identical runtime notice within 1.5s
  const head = rows[0];
  if (head && normText(head.text) === norm && head.badge === cleanBadge && now - (head.ts || 0) < 1500) {
    return head;
  }

  const id = `rt:${now}:${++runtimeSeq}`;
  const item = {
    id,
    category: cat,
    badge: cleanBadge,
    text: fullText,
    tone: tone === 'error' || tone === 'notice' ? tone : 'info',
    turn: Number.isFinite(turn) ? turn : 0,
    place: String(place || ''),
    ts: now,
  };
  rows.unshift(item);
  if (rows.length > MAX_RUNTIME_NOTICES) rows.length = MAX_RUNTIME_NOTICES;
  saveRuntime(key, rows);

  if (noticeCenterOpen) {
    const read = loadReadSet(key);
    read.add(id);
    saveReadSet(key, read);
  }
  onStoreChangeHandler?.();
  return item;
}

/**
 * state.log에 새로 추가된 비인라인 system 기록을 감지해
 * 아직 토스트로 안내되지 않은 항목만 통합 알림으로 자동 발송한다.
 */
export function collectNewSystemLogNotices(state) {
  if (!state || !Array.isArray(state.log)) return [];
  const slotId = String(state.id || 'default');
  if (!baselineSeededSlots.has(slotId)) {
    seedSlotBaseline(state);
    return [];
  }
  const seen = seenLogIdsBySlot.get(slotId) || new Set();
  const recent = (recentEmittedBySlot.get(slotId) || []).filter(row => Date.now() - row.ts < 3500);
  const fresh = [];
  const porchNotices = porchNotificationsEnabled(state);

  for (const entry of state.log) {
    if (entry?.role !== 'system' || !entry.id || seen.has(entry.id)) continue;
    seen.add(entry.id);
    if (entry.gateAction && !porchNotices) continue;
    if (isSceneInlineSystemEntry(entry)) continue;
    const text = String(entry.text || '').trim();
    if (!text) continue;
    const norm = normText(text);
    const category = classifyNotice({entry});
    const badge = deriveBadgeForSystemEntry(entry, category);
    const alreadyAnnounced = recent.some(r =>
      r.norm === norm ||
      r.shortNorm === norm ||
      (r.norm && norm.includes(r.norm)) ||
      (norm && r.norm.includes(norm)) ||
      (entry.fieldAction === 'inn-rest' && r.badge === '여관 휴식') ||
      (entry.gateAction?.kind === 'note' && r.badge === '평상' && r.norm.includes('부탁 쪽지')) ||
      (entry.gateAction?.kind === 'reply' && r.badge === '평상' && r.norm.includes('답례 쪽지'))
    );
    if (alreadyAnnounced) continue;
    fresh.push({entry, id: 'log:' + entry.id, logId: entry.id, category, badge, text});
  }
  seenLogIdsBySlot.set(slotId, seen);
  return fresh;
}

function placeLabel(placeId) {
  if (!placeId) return '';
  return placeById[placeId]?.name || String(placeId);
}

/**
 * state.log(영구 system 기록) + 슬롯 런타임 버퍼(토스트·오류·설정)를
 * 중복 없이 최신순 단일 목록으로 병합한다.
 */
export function collectNotices(state) {
  if (!state) return [];
  const slotId = String(state.id || 'default');
  if (!baselineSeededSlots.has(slotId)) seedSlotBaseline(state);
  const read = loadReadSet(slotId);
  const merged = [];
  const logNormsByTurn = new Map();

  const porchNotices = porchNotificationsEnabled(state);
  const logEntries = (state.log || []).filter(entry => entry?.role === 'system' && String(entry.text || '').trim()
    && (!entry.gateAction || porchNotices));
  for (let i = logEntries.length - 1; i >= 0; i -= 1) {
    const entry = logEntries[i];
    const id = 'log:' + (entry.id || i);
    const text = String(entry.text || '').trim();
    const category = classifyNotice({entry});
    const badge = deriveBadgeForSystemEntry(entry, category);
    const turn = Number(entry.turn ?? 0);
    const norm = normText(text);
    const set = logNormsByTurn.get(turn) || new Set();
    set.add(norm);
    logNormsByTurn.set(turn, set);

    merged.push({
      id,
      logId: entry.id || '',
      source: 'log',
      category,
      badge,
      text,
      tone: 'info',
      turn,
      place: placeLabel(entry.place),
      unread: !read.has(id),
      questId: entry.bondOffer || (typeof entry.fieldId === 'string' && category === 'quest' ? entry.fieldId : ''),
      order: i,
    });
  }

  const runtime = loadRuntime(slotId);
  const runtimeItems = [];
  for (let i = 0; i < runtime.length; i += 1) {
    const row = runtime[i];
    const norm = normText(row.text);
    const turnSet = logNormsByTurn.get(Number(row.turn ?? 0));
    const duplicatesLog = Boolean(
      turnSet && (
        turnSet.has(norm) ||
        [...turnSet].some(existing => existing.includes(norm) || norm.includes(existing))
      ),
    );
    if (duplicatesLog) continue;
    runtimeItems.push({
      id: row.id,
      source: 'runtime',
      category: classifyNotice({badge: row.badge, text: row.text, tone: row.tone, category: row.category}),
      badge: normalizeNoticeBadge(row.badge),
      text: row.text,
      tone: row.tone || 'info',
      turn: Number(row.turn ?? 0),
      place: placeLabel(row.place),
      unread: !read.has(row.id),
      ts: row.ts || 0,
      order: 1000000 - i,
    });
  }

  // Sort: higher turn first; within same turn, runtime newest first then latest log index first.
  const all = [...runtimeItems, ...merged].sort((a, b) => {
    if (b.turn !== a.turn) return b.turn - a.turn;
    if (a.source !== b.source) return a.source === 'runtime' ? -1 : 1;
    return b.order - a.order;
  });

  return all.slice(0, MAX_DISPLAY_NOTICES);
}

export function unreadNoticeCount(state) {
  return collectNotices(state).filter(row => row.unread).length;
}

export function markAllNoticesRead(state) {
  if (!state) return;
  const slotId = String(state.id || 'default');
  const read = loadReadSet(slotId);
  for (const item of collectNotices(state)) read.add(item.id);
  saveReadSet(slotId, read);
  onStoreChangeHandler?.();
}

export function markNoticeRead(state, noticeId) {
  if (!state || !noticeId) return;
  const slotId = String(state.id || 'default');
  const read = loadReadSet(slotId);
  read.add(noticeId);
  saveReadSet(slotId, read);
}

// ------------------------------------------------------------------ UI 렌더링 (우측 상단 트리거 & 모아보기 팝업)

export function noticeCenterTrigger(state = null) {
  const unread = state ? unreadNoticeCount(state) : 0;
  const title = unread > 0 ? `안내 모아보기 · 새 안내 ${unread}건` : '안내 모아보기';
  const badgeHTML = unread > 0
    ? '<span class="ds-badge ds-badge--dot notice-trigger-badge" data-notice-unread-badge aria-hidden="true"></span>'
    : '<span class="ds-badge ds-badge--dot notice-trigger-badge" data-notice-unread-badge hidden aria-hidden="true"></span>';
  return renderButton({
    glyph: 'bell',
    contentHTML: `<span class="notice-trigger-label">안내</span>${badgeHTML}`,
    className: 'tower-btn secondary linked-action-btn notice-center-trigger',
    attrs: `data-notice-popup="open" aria-label="${h(title)}" title="${h(title)}" aria-haspopup="dialog" aria-expanded="false" aria-controls="notice-center-popup"`,
  });
}

function renderNoticeListHTML(items, {category = 'all', query = '', highlightId = ''} = {}) {
  const q = String(query || '').trim().toLowerCase();
  const filtered = items.filter(item => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    const catName = NOTICE_CATEGORY_LABELS[item.category] || '';
    return `${item.badge} ${item.text} ${item.place} ${catName}`.toLowerCase().includes(q);
  });

  if (!filtered.length) {
    const msg = q ? `「${query.trim()}」와 일치하는 안내가 없습니다.` : '이 카테고리에 기록된 안내가 아직 없습니다.';
    return {count: 0, html: `<p class="nc-empty">${h(msg)}</p>`};
  }

  const html = `<ul class="nc-list">${filtered.map(item => {
    const shortCat = SHORT_CATEGORY_LABELS[item.category] || '안내';
    const showCat = category === 'all' && shortCat && shortCat !== item.badge;
    const meta = [item.place, `${item.turn}턴`].filter(Boolean).join(' · ');
    const action = inferNoticeAction(item);
    const ctaHTML = action
      ? `<button type="button" class="nc-cta" data-notice-jump="${h(action.panel || '')}" data-notice-jump-tab="${h(action.tab || '')}" data-notice-jump-popup="${h(action.popup || '')}" data-notice-jump-quest="${h(action.questId || '')}" aria-label="${h(action.label)}" title="${h(action.label)}">↗</button>`
      : '';
    return `<li class="nc-card${item.unread ? ' is-unread' : ''}${highlightId === item.id ? ' is-highlight' : ''}" data-tone="${h(item.tone || 'info')}" data-notice-id="${h(item.id)}" data-notice-cat="${h(item.category)}">
      <div class="nc-card-head">
        ${item.unread ? '<i class="nc-unread-dot" aria-hidden="true"></i>' : ''}
        <strong class="nc-badge">${h(item.badge)}</strong>
        ${showCat ? `<span class="nc-cat-label">${h(shortCat)}</span>` : ''}
        <span class="nc-meta dossier-mono">${h(meta)}</span>
        ${ctaHTML}
      </div>
      <p class="nc-text">${h(item.text)}</p>
    </li>`;
  }).join('')}</ul>`;

  return {count: filtered.length, html};
}

function renderCategoryDropdownHTML(items, activeCategory = 'all', {open = false} = {}) {
  const curLabel = SHORT_CATEGORY_LABELS[activeCategory] || '전체';
  const curCount = activeCategory === 'all' ? items.length : items.filter(row => row.category === activeCategory).length;
  const options = NOTICE_CATEGORIES.map(cat => {
    const rows = cat.id === 'all' ? items : items.filter(item => item.category === cat.id);
    const hasUnread = rows.some(item => item.unread);
    const active = activeCategory === cat.id;
    const classes = ['nc-filter-opt', active ? 'is-active' : '', rows.length === 0 ? 'is-empty' : ''].filter(Boolean).join(' ');
    return `<button type="button" role="option" class="${classes}" data-nc-cat="${h(cat.id)}" aria-selected="${active}">` +
      `<span class="nc-filter-opt-label">${hasUnread ? '<i class="nc-cat-dot" aria-hidden="true"></i>' : ''}${h(cat.label)}</span>` +
      `<small class="nc-filter-opt-count dossier-mono">${rows.length}</small>` +
      `</button>`;
  }).join('');
  return `<button type="button" class="nc-filter-trigger" data-nc-filter-toggle aria-haspopup="listbox" aria-expanded="${open}" aria-label="안내 분류 선택 (${h(curLabel)} ${curCount}건)">` +
    `<span>${h(curLabel)}</span><small class="dossier-mono">${curCount}</small><span class="nc-filter-caret" aria-hidden="true">▾</span></button>` +
    `<div class="nc-filter-menu${open ? ' is-open' : ''}" data-nc-filter-menu role="listbox" aria-label="안내 분류">${options}</div>`;
}

export function noticeCenterBodyHTML(state, {category = 'all', query = '', highlightId = '', searchOpen = false} = {}) {
  const items = collectNotices(state);
  const {count, html: listHTML} = renderNoticeListHTML(items, {category, query, highlightId});
  const showSearch = Boolean(searchOpen || String(query || '').trim());
  return `<div class="nc-search-bar" data-nc-search-bar${showSearch ? '' : ' hidden'}>` +
      `${dsIcon('search', {size: 'xs'})}` +
      `<input type="search" class="nc-search-input" data-nc-search value="${h(query)}" placeholder="인물·아이템·키워드 검색…" aria-label="안내 검색">` +
      `<span class="nc-count dossier-mono" data-nc-count>${count}건</span>` +
    `</div>` +
    `<div class="nc-scroll" data-nc-list>${listHTML}</div>`;
}

export function noticeCenterPopover(state, {category = 'all', query = '', highlightId = '', filterOpen = false, searchOpen = false} = {}) {
  const context = [state?.id || '', state?.place || '', state?.turn ?? 0].join('/');
  const items = collectNotices(state);
  const filterHTML = `<div class="nc-filter-wrap" data-nc-filter-host>${renderCategoryDropdownHTML(items, category, {open: filterOpen})}</div>`;
  const toolsHTML = `<div class="nc-head-tools">` +
    `<button type="button" class="nc-head-icon" data-nc-search-toggle aria-expanded="${Boolean(searchOpen || query)}" aria-label="안내 검색" title="검색">${dsIcon('search', {size: 'xs'})}</button>` +
    `<button type="button" class="nc-read-all" data-nc-read-all title="모든 새 안내를 읽음으로 표시">모두 읽음</button>` +
    `</div>`;
  const headHTML = popupHead({
    titleId: 'notice-center-title',
    code: 'NOTICES',
    titleHTML: '안내 모아보기',
    closeLabel: '안내 모아보기 닫기',
    closeAttrs: 'data-scene-popup-close data-notice-popup-close',
    extraHTML: `${filterHTML}${toolsHTML}`,
  });
  const resizeCorner =
    '<span class="hub-resize-corner" data-nc-resize="corner" role="separator" aria-orientation="horizontal" tabindex="0" ' +
    'aria-label="안내 모아보기 우측 하단 크기 조절, 끌거나 방향키로 크기를 바꾸고 Home으로 기본 크기" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Home" ' +
    'title="끌어서 크기 조절 · 두 번 누르면 기본 크기">' +
    `${dsIcon('resize-handle', {size: 'xs'})}</span>`;

  return `<div class="notice-center-host" data-notice-context="${h(context)}">` +
    `<section id="notice-center-popup" class="scene-popover notice-center-popover" data-notice-popover popover="manual" role="dialog" aria-modal="false" aria-labelledby="notice-center-title" tabindex="-1">` +
      `${headHTML}` +
      `<div class="scene-popover-body nc-body" data-nc-body>${noticeCenterBodyHTML(state, {category, query, highlightId, searchOpen})}</div>` +
      `${resizeCorner}` +
    `</section></div>`;
}

// ------------------------------------------------------------------ 인터랙션 바인딩 (드래그·리사이즈·필터·검색·바로가기)

const validPlace = place => Boolean(place) && Number.isFinite(place.left) && Number.isFinite(place.top);
const validSize = value => Number.isFinite(value) && value >= 220;
const NC_DEFAULT_WIDTH = 420;

export function bindNoticeCenter(root, {getState, onJump} = {}) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const events = new win.AbortController();
  const opts = {signal: events.signal};

  let open = false;
  let drag = null;
  let resize = null;
  let activeCategory = 'all';
  let searchQuery = '';
  let highlightId = '';
  let filterOpen = false;
  let searchOpen = false;

  const storeKey = () =>
    (doc.documentElement.dataset.preview === 'design' ? 'npsc:tower:preview-notice-popup' : 'npsc:tower:notice-popup') +
    (doc.documentElement.dataset.visualTheme === 'd3' ? ':d3' : '');

  function readBox() {
    try {
      const raw = JSON.parse(win.localStorage?.getItem(storeKey()) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  }
  function saveBox(patch) {
    try {
      const next = {...readBox(), ...patch};
      if (patch.place === null) { delete next.left; delete next.top; }
      if (patch.size === null) { delete next.width; delete next.height; }
      delete next.place;
      delete next.size;
      if (Object.keys(next).length) win.localStorage?.setItem(storeKey(), JSON.stringify(next));
      else win.localStorage?.removeItem(storeKey());
    } catch { /* ignore */ }
  }

  const triggerEl = () => root.querySelector('[data-notice-popup="open"]');
  const panelEl = () => root.querySelector('[data-notice-popover]');

  function viewportEdges() {
    const vp = win.visualViewport;
    const leftEdge = (vp?.offsetLeft || 0) + 12;
    const topEdge = (vp?.offsetTop || 0) + 12;
    const rightEdge = leftEdge + (vp?.width || win.innerWidth) - 24;
    const bottomEdge = topEdge + (vp?.height || win.innerHeight) - 24;
    return {leftEdge, topEdge, rightEdge, bottomEdge};
  }

  function markHead(panel) {
    const head = panel?.querySelector('.popup-head');
    if (!head || head.dataset.popupDrag) return;
    head.dataset.popupDrag = 'true';
    head.tabIndex = 0;
    head.setAttribute('role', 'group');
    head.setAttribute('aria-label', '안내 모아보기 제목 표시줄, 끌거나 방향키로 옮기고 Home으로 처음 자리');
    head.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight ArrowUp ArrowDown Home');
    head.title = '끌어서 옮기기 · 두 번 누르면 처음 자리';
  }

  function position() {
    if (!open) return;
    const panel = panelEl();
    const trigger = triggerEl();
    if (!panel?.isConnected || !trigger) return close();
    const {leftEdge, topEdge, rightEdge, bottomEdge} = viewportEdges();
    const stored = readBox();
    const rawW = resize ? resize.width : (validSize(stored.width) ? stored.width : NC_DEFAULT_WIDTH);
    const rawH = resize ? resize.height : (validSize(stored.height) ? stored.height : null);
    const width = clampPopupWidth(rawW, {leftEdge, rightEdge});
    markHead(panel);
    const moved = resize ? resize.place : drag ? drag.place : (validPlace(stored) ? {left: stored.left, top: stored.top} : null);
    if (moved) {
      const place = clampPopupPlace(moved, {leftEdge, topEdge, rightEdge, bottomEdge, width});
      const height = clampPopupHeight(rawH, {topEdge, bottomEdge, top: place.top});
      Object.assign(panel.style, {
        width: width + 'px',
        height: height ? height + 'px' : '',
        left: place.left + 'px',
        top: place.top + 'px',
        maxHeight: Math.max(0, bottomEdge - place.top) + 'px',
      });
      return;
    }
    const anchor = trigger.getBoundingClientRect();
    const top = Math.max(topEdge, Math.min(anchor.bottom + 8, bottomEdge - 140));
    const height = clampPopupHeight(rawH, {topEdge, bottomEdge, top});
    Object.assign(panel.style, {
      width: width + 'px',
      height: height ? height + 'px' : '',
      left: Math.max(leftEdge, Math.min(anchor.right - width, rightEdge - width)) + 'px',
      top: top + 'px',
      maxHeight: Math.max(0, bottomEdge - top) + 'px',
    });
  }

  function syncTriggerBadge() {
    const state = getState?.();
    const trigger = triggerEl();
    if (!trigger) return;
    const unread = state ? unreadNoticeCount(state) : 0;
    const badge = trigger.querySelector('[data-notice-unread-badge]');
    const title = unread > 0 ? `안내 모아보기 · 새 안내 ${unread}건` : '안내 모아보기';
    trigger.setAttribute('aria-label', title);
    trigger.title = title;
    trigger.setAttribute('aria-expanded', String(open));
    if (badge) {
      badge.textContent = '';
      badge.hidden = unread <= 0;
    }
  }

  function syncHeaderControls(panel, state) {
    if (!panel || !state) return;
    const filterHost = panel.querySelector('[data-nc-filter-host]');
    if (filterHost) {
      filterHost.innerHTML = renderCategoryDropdownHTML(collectNotices(state), activeCategory, {open: filterOpen});
    }
    const searchToggle = panel.querySelector('[data-nc-search-toggle]');
    if (searchToggle) {
      const expanded = Boolean(searchOpen || searchQuery);
      searchToggle.setAttribute('aria-expanded', String(expanded));
      searchToggle.classList.toggle('is-active', expanded);
    }
  }

  function refreshBody({preserveSearchFocus = false} = {}) {
    const panel = panelEl();
    const state = getState?.();
    if (!panel || !state) return;
    syncHeaderControls(panel, state);
    const body = panel.querySelector('[data-nc-body]');
    if (!body) return;
    const hadSearchFocus = preserveSearchFocus && doc.activeElement?.matches?.('[data-nc-search]');
    const selStart = hadSearchFocus ? doc.activeElement.selectionStart : null;
    const selEnd = hadSearchFocus ? doc.activeElement.selectionEnd : null;
    body.innerHTML = noticeCenterBodyHTML(state, {category: activeCategory, query: searchQuery, highlightId, searchOpen});
    if (hadSearchFocus) {
      const nextInput = body.querySelector('[data-nc-search]');
      if (nextInput) {
        nextInput.focus({preventScroll: true});
        if (selStart !== null && selEnd !== null) {
          try { nextInput.setSelectionRange(selStart, selEnd); } catch {}
        }
      }
    }
    if (highlightId) {
      body.querySelector(`[data-notice-id="${win.CSS?.escape ? win.CSS.escape(highlightId) : highlightId}"]`)?.scrollIntoView({block: 'nearest'});
    }
  }

  function openPanel({category = null, focusId = ''} = {}) {
    const panel = panelEl();
    const state = getState?.();
    if (!panel || !state) return;
    if (category && (category === 'all' || VALID_CATEGORIES.has(category))) activeCategory = category;
    highlightId = focusId || '';
    filterOpen = false;
    searchOpen = Boolean(searchQuery);
    open = true;
    noticeCenterOpen = true;
    markAllNoticesRead(state);
    refreshBody();
    if (panel.showPopover) {
      if (!panel.matches(':popover-open')) panel.showPopover();
    } else {
      panel.hidden = false;
    }
    panel.classList.add('is-open');
    syncTriggerBadge();
    position();
    (panel.querySelector('[data-notice-popup-close]') || panel).focus({preventScroll: true});
  }

  function close({restoreFocus = false} = {}) {
    const panel = panelEl();
    if (!open && !panel?.classList.contains('is-open')) return;
    open = false;
    filterOpen = false;
    noticeCenterOpen = false;
    drag = null;
    resize = null;
    highlightId = '';
    if (panel) {
      panel.classList.remove('is-dragging', 'is-resizing', 'is-open', 'is-kept');
      if (panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
      if (!panel.showPopover) panel.hidden = true;
    }
    syncTriggerBadge();
    if (restoreFocus) triggerEl()?.focus({preventScroll: true});
  }

  function sync() {
    const panel = panelEl();
    syncTriggerBadge();
    if (!panel) {
      open = false;
      noticeCenterOpen = false;
      return;
    }
    if (open) {
      panel.classList.add('is-kept', 'is-open');
      if (panel.showPopover) {
        if (!panel.matches(':popover-open')) panel.showPopover();
      } else {
        panel.hidden = false;
      }
      refreshBody({preserveSearchFocus: true});
      position();
    } else if (!panel.showPopover) {
      panel.hidden = true;
    }
  }

  // 드래그 이동 & 우측 하단 크기 조절
  root.addEventListener('pointerdown', event => {
    if (!open || event.button !== 0) return;
    const panel = panelEl();
    if (!panel) return;
    const corner = event.target.closest?.('[data-nc-resize]');
    if (corner && panel.contains(corner)) {
      const box = panel.getBoundingClientRect();
      resize = {
        pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
        startLeft: box.left, startTop: box.top, startWidth: box.width, startHeight: box.height,
        width: box.width, height: box.height, place: {left: box.left, top: box.top}, moved: false, corner,
      };
      corner.setPointerCapture?.(event.pointerId);
      event.preventDefault();
      return;
    }
    const head = event.target.closest?.('.popup-head');
    if (!head || !panel.contains(head) || event.target.closest('button, a, input, select, textarea')) return;
    const box = panel.getBoundingClientRect();
    drag = {pointer: event.pointerId, startX: event.clientX, startY: event.clientY, left: box.left, top: box.top, place: {left: box.left, top: box.top}, moved: false, head};
    head.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  }, opts);

  root.addEventListener('pointermove', event => {
    const panel = panelEl();
    if (resize && event.pointerId === resize.pointer) {
      const dx = event.clientX - resize.startX, dy = event.clientY - resize.startY;
      if (!resize.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      resize.moved = true;
      panel?.classList.add('is-resizing');
      const {leftEdge, topEdge, rightEdge, bottomEdge} = viewportEdges();
      const w = clampPopupWidth(resize.startWidth + dx, {leftEdge, rightEdge});
      const hVal = clampPopupHeight(resize.startHeight + dy, {topEdge, bottomEdge, top: resize.startTop});
      resize.width = w;
      resize.height = hVal;
      resize.place = {left: Math.min(resize.startLeft, rightEdge - w), top: resize.startTop};
      position();
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    drag.moved = true;
    panel?.classList.add('is-dragging');
    drag.place = {left: drag.left + dx, top: drag.top + dy};
    position();
  }, opts);

  function endPointer(event) {
    const panel = panelEl();
    if (resize && event.pointerId === resize.pointer) {
      const {moved, corner} = resize;
      corner.releasePointerCapture?.(event.pointerId);
      panel?.classList.remove('is-resizing');
      if (moved && open && panel) {
        const box = panel.getBoundingClientRect();
        saveBox({width: Math.round(box.width), height: Math.round(box.height), left: Math.round(box.left), top: Math.round(box.top)});
      }
      resize = null;
      position();
      return;
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const {moved, head} = drag;
    head.releasePointerCapture?.(event.pointerId);
    panel?.classList.remove('is-dragging');
    if (moved && open && panel) {
      const box = panel.getBoundingClientRect();
      saveBox({left: Math.round(box.left), top: Math.round(box.top)});
    }
    drag = null;
    position();
  }
  root.addEventListener('pointerup', endPointer, opts);
  root.addEventListener('pointercancel', endPointer, opts);

  root.addEventListener('dblclick', event => {
    const panel = panelEl();
    if (!open || !panel) return;
    if (event.target.closest?.('[data-nc-resize]') && panel.contains(event.target)) {
      saveBox({size: null});
      position();
      return;
    }
    const head = event.target.closest?.('.popup-head');
    if (head && panel.contains(head) && !event.target.closest('button')) {
      saveBox({place: null});
      position();
    }
  }, opts);

  root.addEventListener('input', event => {
    const input = event.target.closest?.('[data-nc-search]');
    if (!input || !panelEl()?.contains(input)) return;
    searchQuery = input.value;
    const state = getState?.();
    if (!state) return;
    const items = collectNotices(state);
    const {count, html} = renderNoticeListHTML(items, {category: activeCategory, query: searchQuery, highlightId});
    const panel = panelEl();
    const listHost = panel.querySelector('[data-nc-list]');
    const countEl = panel.querySelector('[data-nc-count]');
    if (listHost) listHost.innerHTML = html;
    if (countEl) countEl.textContent = `${count}건`;
  }, opts);

  root.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-notice-popup="open"]');
    if (trigger && !trigger.disabled) {
      event.preventDefault();
      if (open) close({restoreFocus: true});
      else openPanel();
      return;
    }
    const panel = panelEl();
    if (!open || !panel?.contains(event.target)) return;

    if (event.target.closest('[data-notice-popup-close]')) {
      event.preventDefault();
      close({restoreFocus: true});
      return;
    }

    const readAll = event.target.closest('[data-nc-read-all]');
    if (readAll) {
      event.preventDefault();
      filterOpen = false;
      const state = getState?.();
      if (state) markAllNoticesRead(state);
      refreshBody();
      syncTriggerBadge();
      return;
    }

    const filterToggle = event.target.closest('[data-nc-filter-toggle]');
    if (filterToggle) {
      event.preventDefault();
      filterOpen = !filterOpen;
      const state = getState?.();
      if (state) syncHeaderControls(panel, state);
      return;
    }

    const searchToggle = event.target.closest('[data-nc-search-toggle]');
    if (searchToggle) {
      event.preventDefault();
      filterOpen = false;
      if (searchOpen || searchQuery) {
        searchOpen = false;
        searchQuery = '';
        refreshBody();
      } else {
        searchOpen = true;
        refreshBody();
        panel.querySelector('[data-nc-search]')?.focus({preventScroll: true});
      }
      return;
    }

    const catBtn = event.target.closest('[data-nc-cat]');
    if (catBtn) {
      event.preventDefault();
      activeCategory = catBtn.dataset.ncCat || 'all';
      filterOpen = false;
      highlightId = '';
      refreshBody();
      panel.querySelector('[data-nc-filter-toggle]')?.focus({preventScroll: true});
      return;
    }

    if (filterOpen && !event.target.closest('[data-nc-filter-host]')) {
      filterOpen = false;
      const state = getState?.();
      if (state) syncHeaderControls(panel, state);
    }

    const jumpBtn = event.target.closest('[data-notice-jump]');
    if (jumpBtn) {
      event.preventDefault();
      const info = {
        panel: jumpBtn.dataset.noticeJump || '',
        tab: jumpBtn.dataset.noticeJumpTab || '',
        popup: jumpBtn.dataset.noticeJumpPopup || '',
        questId: jumpBtn.dataset.noticeJumpQuest || '',
      };
      close();
      onJump?.(info);
    }
  }, opts);

  doc.addEventListener('pointerdown', event => {
    if (!open) return;
    const panel = panelEl();
    if (panel && !panel.contains(event.target) && !event.target.closest?.('[data-notice-popup]') && !event.target.closest?.('.dossier-toast-container')) {
      close();
    }
  }, {...opts, capture: true});

  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && open) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (filterOpen) {
        filterOpen = false;
        const panel = panelEl();
        const state = getState?.();
        if (panel && state) syncHeaderControls(panel, state);
        panel?.querySelector('[data-nc-filter-toggle]')?.focus({preventScroll: true});
        return;
      }
      close({restoreFocus: true});
    }
  }, {...opts, capture: true});

  win.addEventListener('resize', position, opts);
  doc.addEventListener('scroll', position, {...opts, capture: true, passive: true});
  win.visualViewport?.addEventListener('resize', position, opts);
  win.visualViewport?.addEventListener('scroll', position, opts);

  registerNoticeCenterHooks({
    onOpenFromToast(notice) {
      openPanel({category: notice?.category || 'all', focusId: notice?.id || ''});
    },
    onChange() {
      syncTriggerBadge();
      if (open) refreshBody({preserveSearchFocus: true});
    },
  });

  sync();
  return {
    sync,
    open: openPanel,
    close,
    refreshBadge: syncTriggerBadge,
    isOpen: () => open,
    destroy() { close(); events.abort(); },
  };
}
