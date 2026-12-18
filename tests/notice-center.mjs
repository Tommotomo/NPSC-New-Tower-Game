import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {updatePorchSettings} from '../dist/game/gate-notes.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {sceneReading, sceneView} from '../dist/ui/views.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {
  NOTICE_CATEGORIES,
  classifyNotice,
  collectNewSystemLogNotices,
  collectNotices,
  deriveBadgeForSystemEntry,
  inferNoticeAction,
  isSceneInlineSystemEntry,
  markAllNoticesRead,
  normalizeNoticeBadge,
  noticeCenterPopover,
  noticeCenterTrigger,
  recordRuntimeNotice,
  resetNoticeStoreForTests,
  setNoticeStoreContext,
  unreadNoticeCount,
} from '../dist/ui/notice-center.js';

test('normalizeNoticeBadge converts legacy English badges into Korean labels', () => {
  assert.equal(normalizeNoticeBadge('NAP REST'), '낮잠 휴식');
  assert.equal(normalizeNoticeBadge('CAMP REST'), '모닥불 휴식');
  assert.equal(normalizeNoticeBadge('INN REST'), '여관 휴식');
  assert.equal(normalizeNoticeBadge('BGM'), '배경 음악');
  assert.equal(normalizeNoticeBadge('ITEM USE'), '물품 사용');
  assert.equal(normalizeNoticeBadge('MOVE // T-04'), '이동 · 4턴');
  assert.equal(normalizeNoticeBadge('INSPECT // T-12'), '조사 · 12턴');
});

test('classifyNotice maps all 7 gameplay and system notice categories accurately', () => {
  assert.equal(NOTICE_CATEGORIES.length, 8);
  assert.equal(classifyNotice({badge: '일정 대기', text: '사흘 소식배 대기 · 20분 · 사건 참여·보상 없음'}), 'news');
  assert.equal(classifyNotice({badge: '평상', text: '평상 부탁 쪽지 · 탁나비: 채석장 쉼참이 똑 떨어졌어.'}), 'yard');
  assert.equal(classifyNotice({badge: '납품 상자', text: '수거꾼이 4개를 가져갔다 · 동화 120닢'}), 'yard');
  assert.equal(classifyNotice({badge: '선물', text: '사현서에게 붉은 순무 절임 ×1을 건넸다 · 호감도 +4'}), 'social');
  assert.equal(classifyNotice({badge: '동봉품 수령', text: '차무연의 편지에서 동봉품을 꺼내 가방에 넣었습니다.'}), 'social');
  assert.equal(classifyNotice({badge: 'QUEST READY', text: '「부두 점검」 의뢰를 완료 처리할 수 있습니다.'}), 'quest');
  assert.equal(classifyNotice({badge: '길드 · 붉은 핀', text: '구조 의뢰를 수락했습니다.'}), 'quest');
  assert.equal(classifyNotice({badge: '장비 강화', text: '노을쇠 단검 +3 강화 성공'}), 'supply');
  assert.equal(classifyNotice({badge: 'INN REST', text: '여관 숙박으로 완전히 회복했습니다.'}), 'travel');
  assert.equal(classifyNotice({badge: '저장 실패', text: '동기화 오류', tone: 'error'}), 'system');
  assert.equal(classifyNotice({badge: 'FONT SIZE', text: '현재 장면 글자 크기: 15px'}), 'system');
});

test('roleplay scene hides routine system logs while preserving combat receipts, rolls, and bond offers', () => {
  const state = createGame({name: '단비'});
  state.turn = 3;
  state.log.push(
    {id: 'sys-wait', role: 'system', place: state.place, turn: 3, text: '사흘 소식배 대기 · 20분 · 사건 참여·보상 없음', scheduleEvent: {id: 'boat', branch: 'wait'}},
    {id: 'sys-gate', role: 'system', place: state.place, turn: 3, text: '평상 부탁 쪽지 · 탁나비: 채석장 쉼참이 똑 떨어졌어.', gateAction: {person: '탁나비', kind: 'note'}},
    {id: 'sys-combat', role: 'system', place: state.place, turn: 3, text: '마력 공격 · 피해 42 · 남은 HP 18 / 60', combatHit: {enemy: '들개'}},
    {id: 'sys-bond', role: 'system', place: state.place, turn: 3, text: '함께 공방 문을 살펴보자고 제안한다.', bondOffer: 'bond.test'},
    {id: 'roll-1', role: 'roll', place: state.place, turn: 3, text: '조사 판정 성공 (14)'},
  );

  assert.equal(isSceneInlineSystemEntry(state.log.find(e => e.id === 'sys-wait')), false);
  assert.equal(isSceneInlineSystemEntry(state.log.find(e => e.id === 'sys-gate')), false);
  assert.equal(isSceneInlineSystemEntry(state.log.find(e => e.id === 'sys-combat')), true);
  assert.equal(isSceneInlineSystemEntry(state.log.find(e => e.id === 'sys-bond')), true);

  const html = sceneReading(state);
  assert.doesNotMatch(html, /사흘 소식배 대기/u);
  assert.doesNotMatch(html, /평상 부탁 쪽지/u);
  assert.match(html, /scene-combat-receipt/);
  assert.match(html, /data-quest-id="bond\.test"/);
  assert.match(html, /조사 판정 성공/);
});

test('bag and supply panel no longer renders inline kit-feedback banners', () => {
  const state = createGame({name: '단비'});
  const html = fieldKitPanel(state, 'bag', {feedback: '사현서에게 붉은 순무 절임을 선물했다.'});
  assert.doesNotMatch(html, /class="kit-feedback"/);
  assert.doesNotMatch(html, /사현서에게 붉은 순무 절임을 선물했다/);
});

test('roleplay header mounts the notice trigger at the right end of linked-actions and mounts the popover', () => {
  resetNoticeStoreForTests();
  const state = createGame({name: '단비'});
  setNoticeStoreContext(state);
  const html = sceneView({state, companion: null});
  const linkedStart = html.indexOf('class="linked-actions"');
  const hubPos = html.indexOf('data-scene-popup="hub"', linkedStart);
  const noticeBtnPos = html.indexOf('data-notice-popup="open"', linkedStart);
  assert.ok(linkedStart > 0 && hubPos > linkedStart && noticeBtnPos > hubPos, 'notice trigger sits at the right end of linked-actions');
  assert.match(html, /id="notice-center-popup"[^>]*popover="manual" role="dialog"/);
  assert.match(html, /안내 모아보기/);
  for (const cat of NOTICE_CATEGORIES) {
    assert.ok(html.includes(`data-nc-cat="${cat.id}"`), `missing category tab ${cat.id}`);
  }
});

test('porch log notices are quiet by default', () => {
  resetNoticeStoreForTests();
  const state = createGame({name:'조용한 평상'});
  setNoticeStoreContext(state);
  state.log.push({id:'porch-note',role:'system',place:state.place,turn:0,text:'평상 부탁 쪽지',
    gateAction:{person:'탁나비',kind:'note'}});
  assert.deepEqual(collectNewSystemLogNotices(state),[]);
  assert.ok(collectNotices(state).every(item=>item.id!=='log:porch-note'));
});

test('new system log notices and runtime toasts merge without duplicates and track unread counts', () => {
  resetNoticeStoreForTests();
  const state = createGame({name: '단비'});
  state.id = 'slot-notice-test';
  updatePorchSettings(state,{notifications:true});
  // Pre-existing historical log entry seeded as already read
  state.log.push({id: 'old-log-1', role: 'system', place: state.place, turn: 1, text: '첫 방문 · 종문성 · 원정 +10 XP', firstVisits: ['bellgate']});
  setNoticeStoreContext(state);
  assert.equal(unreadNoticeCount(state), 0);

  // Simulate a new turn appending a gate note and a schedule wait without explicit toasts
  state.turn = 2;
  state.log.push(
    {id: 'new-wait', role: 'system', place: state.place, turn: 2, text: '사흘 소식배 대기 · 20분 · 사건 참여·보상 없음', scheduleEvent: {id: 'boat', branch: 'wait'}},
    {id: 'new-gate', role: 'system', place: state.place, turn: 2, text: '평상 부탁 쪽지 · 탁나비: 밭 작물 셋만 빨리 보내 줘.', gateAction: {person: '탁나비', kind: 'note'}},
  );
  const fresh = collectNewSystemLogNotices(state);
  assert.equal(fresh.length, 2);
  assert.equal(fresh[0].category, 'news');
  assert.equal(fresh[0].badge, '일정 대기');
  assert.equal(fresh[1].category, 'yard');
  assert.equal(fresh[1].badge, '평상 부탁 쪽지');
  assert.equal(unreadNoticeCount(state), 2);

  // Runtime notice matching an existing same-turn log entry must deduplicate
  recordRuntimeNotice({badge: '평상', text: '평상 부탁 쪽지 · 탁나비: 밭 작물 셋만 빨리 보내 줘.', slotId: state.id, turn: 2, place: state.place});
  // Separate runtime notice (no log entry) is preserved
  recordRuntimeNotice({badge: '저장 실패', text: '네트워크 연결이 끊어졌습니다.', tone: 'error', slotId: state.id, turn: 2, place: state.place});

  const all = collectNotices(state);
  const gateMatches = all.filter(item => item.text.includes('탁나비'));
  assert.equal(gateMatches.length, 1, 'duplicate gate note merged into one entry');
  assert.ok(all.some(item => item.category === 'system' && item.tone === 'error'));
  assert.equal(unreadNoticeCount(state), 3);

  const trig = noticeCenterTrigger(state);
  assert.match(trig, /class="ds-badge ds-badge--dot notice-trigger-badge" data-notice-unread-badge aria-hidden="true"><\/span>/);
  assert.match(trig, /aria-label="안내 모아보기 · 새 안내 3건"/);
  const pop = noticeCenterPopover(state);
  assert.match(pop, /탁나비/);
  assert.match(pop, /평상 열기/);

  markAllNoticesRead(state);
  assert.equal(unreadNoticeCount(state), 0);
  const readTrig = noticeCenterTrigger(state);
  assert.match(readTrig, /data-notice-unread-badge hidden aria-hidden="true"><\/span>/);
});

test('deriveBadgeForSystemEntry and inferNoticeAction produce intuitive Korean labels and jump targets', () => {
  const gateEntry = {role: 'system', text: '평상 부탁 쪽지 · 탁나비: 순무 좀 줘', gateAction: {person: '탁나비', kind: 'note'}};
  assert.equal(deriveBadgeForSystemEntry(gateEntry), '평상 부탁 쪽지');
  assert.deepEqual(inferNoticeAction({category: 'yard', badge: '평상 부탁 쪽지', text: gateEntry.text}), {label: '평상 열기', panel: 'cat', tab: 'gate'});
  assert.deepEqual(inferNoticeAction({category: 'yard', badge: '주방', text: '화덕에서 요리가 완성됐다'}), {label: '주방 열기', panel: 'house', tab: 'kitchen'});
  assert.deepEqual(inferNoticeAction({category: 'yard', badge: '연구실', text: '연구실 과제가 끝났다'}), {label: '연구실 열기', panel: 'house', tab: 'lab'});
  assert.equal(deriveBadgeForSystemEntry({annexAction:{kind:'tea'}}), '거처 · 일기');
  assert.deepEqual(inferNoticeAction({category:'yard', text:'안채 우리 방에서 보낸 시간'}), {label:'거처 · 일기 열기', panel:'book', tab:'annex'});
  for (const badge of ['별채','내 방','우리 방','거처 · 일기','교환일기']) {
    const category=classifyNotice({badge});
    assert.deepEqual(inferNoticeAction({category, badge, text:'오늘의 일상 완료'}), {label:'거처 · 일기 열기', panel:'book', tab:'annex'});
  }
  assert.deepEqual(inferNoticeAction({category: 'news', badge: '일정 대기', text: '사흘 소식배 대기 · 20분'}), {label: '일정표 보기', popup: 'schedule'});
  assert.deepEqual(inferNoticeAction({category: 'social', badge: '동봉품 수령', text: '편지에서 동봉품을 꺼냈다'}), {label: '편지함 열기', panel: 'book', tab: 'mail'});

  // Gift field action classifies cleanly under social
  const state = createGame({name: '단비'}, {firstMeeting: '사현서', travelTogether: true});
  state.items['item.gift.clockwork-bird'] = 2;
  const receipt = performFieldAction(state, {type: 'gift', id: 'item.gift.clockwork-bird', person: '사현서', expectedRevision: state.field.revision});
  const logEntry = state.log.at(-1);
  assert.equal(classifyNotice({entry: logEntry}), 'social');
  assert.equal(deriveBadgeForSystemEntry(logEntry), '선물');
  assert.ok(receipt.includes('사현서'));
});

test('notice-center.css uses balanced braces and zero hardcoded orange hex/rgba accents', () => {
  const css = readFileSync(new URL('../dist/ui/notice-center.css', import.meta.url), 'utf8');
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  for (const ch of stripped) {
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; assert.ok(depth >= 0); }
  }
  assert.equal(depth, 0);
  const withoutFallbacks = stripped.replace(/var\(--[a-z0-9-]+\s*,\s*(?:[^()]|\([^()]*\))+\)/gi, '');
  assert.doesNotMatch(withoutFallbacks, /#FF6E20|#C2500F|#96400A|#D4560C|rgba\(\s*255,\s*110,\s*32/i);
});
