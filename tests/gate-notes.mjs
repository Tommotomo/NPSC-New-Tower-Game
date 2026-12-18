import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {nextGreetingDaysRemaining} from '../dist/game/mail.js';
import {strollPool} from '../dist/game/stroll.js';
import {restoreYard} from '../dist/game/yard.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {GARDEN_CROPS} from '../dist/game/yard-data.js';
import {RANCH_PRODUCE_ITEMS} from '../dist/game/ranch-data.js';
import {LAB_PROJECTS} from '../dist/game/lab-data.js';
import {itemMatchesCategory,PORCH_FREQUENCIES,porchFrequency,validGate} from '../dist/game/gate-notes-data.js';
import {buildChapterSummaryRequest} from '../dist/game/chapter-memory.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {act} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {correctWorldClock,worldTime} from '../dist/game/world-clock.js';
import {
  GATE_NOTES_28,
  GATE_PAPERS,
  PORCH_PROPS,
  clearPorchTraces,
  dismissGateReply,
  doPorchFavor,
  gateBadgeCount,
  gateDossierFor,
  gateNotesView,
  gatePromptContext,
  gateSceneSummary,
  hasPorchTeaLetter,
  isGateOpenBond,
  nextGateMorningAt,
  porchAttraction,
  porchChance,
  porchScene,
  porchSmells,
  putGateItem,
  setPorchDeco,
  setPorchProp,
  setPorchTea,
  settleGateNotes,
  sharePorchTea,
  startPorchTeaTalk,
  startPorchVisit,
  takeGateItem,
  waitingPorchGuests,
  gateSettlementDue,
  updatePorchSettings,
} from '../dist/game/gate-notes.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {gateView} from '../dist/ui/yard-gate.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

const DAY_MIN = 24 * 60;

function makeState({cleared=22, known=['편도아','사현서','단우주','권파도','채이레'], place='tower0', id='gate-test-slot'}={}) {
  const state=createGame({name:'평상 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  state.place=place;
  state.visited=[...new Set([...state.visited,'bellgate','sailport','orchardfold',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{
    activeFloor:0,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),
    hornObserved:true,
  });
  state.id=id;
  // 실제 실행 날짜에 따라 날씨와 손님 확률이 바뀌지 않게 고정한다.
  state.clock={startDate:'2026-12-11',elapsedMinutes:0};
  state.tower.cats.signs=catSignFloors(state.id);
  known.forEach((name,idx)=>{
    state.log.push({id:`meet-${idx}`, role:'companion', place:'bellgate', turn:0, speaker:name, text:`안녕, ${name}입니다.`});
  });
  validateRecord(state);
  return state;
}

const later=(state,min)=>{ state.clock={...state.clock, elapsedMinutes:state.clock.elapsedMinutes+min}; return state; };

test('28명 정본 원고가 모두 존재하고 규격과 호환된다', () => {
  assert.equal(GATE_NOTES_28.length, 28);
  const canonNames=new Set(castCanon.map(c=>c.name));
  for (const entry of GATE_NOTES_28) {
    assert.ok(canonNames.has(entry.person), `정본 누락: ${entry.person}`);
    assert.ok(Object.hasOwn(GATE_PAPERS, entry.paper), `종이 규격 오류: ${entry.person}`);
    assert.ok(entry.body.length > 5 && entry.coldBody.length > 5 && entry.reply.length > 5);
  }
});

test('고정 시드: 같은 슬롯 · 같은 날짜면 같은 인물의 쪽지가 꽂힌다', () => {
  const a=makeState({id:'fixed-seed-1', known:['편도아','사현서','단우주','권파도','위새봄']});
  const b=makeState({id:'fixed-seed-1', known:['편도아','사현서','단우주','권파도','위새봄']});
  const ra=settleGateNotes(a);
  const rb=settleGateNotes(b);
  assert.ok(ra?.posted);
  assert.equal(ra.posted, rb.posted);
  assert.equal(a.tower.yard.gate.board[0].id, b.tower.yard.gate.board[0].id);
  validateRecord(a);
});

test('열린 시설 판정: 목장 · 연구실 미개방 시 해당 갈래 쪽지는 꽂히지 않는다', () => {
  // 10층만 클리어: 텃밭/주방 열림, 목장(15층)/연구실(20층) 미개방
  const s=makeState({cleared:10, known:['편도아','채이레']}); // 편도아=ranch(fiber), 채이레=lab(tool)
  const res=settleGateNotes(s);
  assert.equal(res, null);
  assert.equal(s.tower.yard.gate.board.length, 0);

  // 연구실(20층) 개방하면 채이레 쪽지가 꽂힌다 (다음 날 아침 6시)
  const sOpen=makeState({cleared:20, known:['편도아','채이레'], id:'gate-lab-open'});
  const res2=settleGateNotes(sOpen);
  assert.ok(['편도아','채이레'].includes(res2?.posted));
  validateRecord(sOpen);
  // 목장(15층) 미개방 · 연구실(20층) 개방 검증: 채이레만 열림 확인
  const sLabOnly=makeState({cleared:20, known:['채이레'], id:'gate-lab-only'});
  assert.equal(settleGateNotes(sLabOnly)?.posted, '채이레');
  validateRecord(sLabOnly);
});

test('건네기 · 꺼내기 · 탑 안 아침 6시 정산 · 방문 · 트인 사이 전체 흐름', () => {
  const s=makeState({cleared:22, known:['편도아']});
  // 아침 6시 첫 쪽지 꽂기
  const posted=settleGateNotes(s);
  assert.equal(posted.posted, '편도아');
  const note=s.tower.yard.gate.board[0];
  assert.equal(note.from, '편도아');
  assert.equal(note.cat, 'fiber');

  // 가방에 양털(더 반가운 것) 2개 지급
  s.items['item.ranch.wool.white']=2;
  const turnBefore=s.turn;
  const minBefore=s.clock.elapsedMinutes;

  // 넣기: 턴 · 게임 시간 소모 0
  const put=putGateItem(s, note.id, 'item.ranch.wool.white');
  assert.equal(put.ok, true);
  assert.equal(put.isWish, true);
  assert.equal(s.turn, turnBefore);
  assert.equal(s.clock.elapsedMinutes, minBefore);
  assert.equal(s.items['item.ranch.wool.white'], undefined);

  // 아침 6시 전 도로 꺼내기
  const took=takeGateItem(s, note.id);
  assert.equal(took.ok, true);
  assert.equal(s.items['item.ranch.wool.white'], 2);

  // 다시 넣고 탑 안(tower3)으로 들어가도 아침 6시가 지나면 답례 정산됨
  putGateItem(s, note.id, 'item.ranch.wool.white');
  s.place='tower3';
  const waitMin=nextGateMorningAt(s) - s.clock.elapsedMinutes;
  later(s, waitMin);
  const settled=settleGateNotes(s);
  assert.deepEqual(settled.replies, ['편도아']);
  assert.equal(s.tower.yard.gate.steps['편도아'].step, 2);
  // 호감 +6 (더 반가운 것, 하루 한도 안)
  assert.equal(characterAffinities(s).get('편도아').score, 6);
  // 답례품 수령 & 취향·인연 공개
  const dossier=gateDossierFor(s, '편도아');
  assert.equal(dossier.taste.tag, 'textile');
  assert.ok(dossier.rel?.with);

  // 답례 다음 날 아침 6시: step 3(평상 방문 대기) 승격
  later(s, DAY_MIN);
  const arrived=settleGateNotes(s);
  assert.deepEqual(arrived.arrivals, ['편도아']);
  assert.equal(s.tower.yard.gate.steps['편도아'].step, 3);
  // 탑 안에서는 방문 손님이 보이지 않는다
  assert.equal(waitingPorchGuests(s).length, 0);

  // 0층으로 돌아오면 평상 앞에 서 있다
  s.place='tower0';
  assert.equal(waitingPorchGuests(s).length, 1);
  assert.equal(waitingPorchGuests(s)[0].person, '편도아');

  // 찻상 차리기 + 소품 변경 (0턴)
  const chamomileItem=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  s.items[chamomileItem]=1;
  assert.equal(setPorchTea(s, chamomileItem).ok, true);
  assert.equal(setPorchProp(s, 'porch-books').ok, true);

  // 가벼운 인사도 트인 사이(+3). 찻상과 본편에는 손대지 않는다.
  const visit=startPorchVisit(s, '편도아');
  assert.equal(visit.ok, true);
  assert.equal(visit.declaration,undefined);
  assert.equal(visit.dialogue.reply,visit.dialogue.greeting);
  assert.equal(s.tower.yard.gate.tea.tray[0].itemId,chamomileItem);
  assert.throws(()=>startPorchVisit(s,'편도아'), /기다리는 손님/);
  assert.equal(isGateOpenBond(s, '편도아'), true);
  assert.equal(characterAffinities(s).get('편도아').score, 9); // +6 + +3
  assert.equal(gatePromptContext(s),null);

  // 답례 카드 정리
  const rep=s.tower.yard.gate.board.find(n=>n.kind==='reply');
  if (rep) assert.equal(dismissGateReply(s, rep.id).ok, true);
  validateRecord(s);
});

test('트인 사이 특전: 아는 사이(10~29) 안부 편지 12일 예외 · 둘러보기 사람 기척 가중 · 7일 또 부탁 · 동료(30) 졸업', () => {
  const s=makeState({cleared:22, known:['단우주']});
  // 호감 12 (아는 사이)
  s.log.push({id:'aff-1', role:'system', place:'bellgate', turn:0, affinityShift:{person:'단우주', points:12}, text:'호감 테스트'});
  assert.equal(nextGreetingDaysRemaining(s, '단우주'), null, '트인 사이 전에는 아는 사이 안부 없음');

  // 트인 사이 설정
  settleGateNotes(s);
  s.tower.yard.gate.steps['단우주']={step:4, at:0, taste:'book'};
  s.tower.yard.gate.board=[];
  assert.notEqual(nextGreetingDaysRemaining(s, '단우주'), null, '트인 사이면 아는 사이도 안부 편지 대상');

  // 둘러보기: 단우주 고장(bellgate)에서 talk 기척 가중 2
  s.place='bellgate';
  const pool=strollPool(s, {stories:[], moves:[]});
  const talkCue=pool.find(c=>c.kind==='talk');
  if (talkCue) assert.equal(talkCue.weight, 2);

  // 7일 뒤 또 부탁 생성 (+2)
  later(s, 8 * DAY_MIN);
  s.tower.yard.gate.lastMorning=-1;
  const r=settleGateNotes(s);
  assert.equal(r?.posted, '단우주');
  const ag=s.tower.yard.gate.board.find(n=>n.from==='단우주' && n.kind==='again');
  assert.ok(ag);

  // 동료(30)가 되면 졸업하여 새 부탁이 오지 않는다
  s.tower.yard.gate.board=[];
  s.log.push({id:'aff-2', role:'system', place:'bellgate', turn:0, affinityShift:{person:'단우주', points:20}, text:'동료 승격'});
  later(s, 10 * DAY_MIN);
  const r2=settleGateNotes(s);
  assert.equal(r2?.posted ?? null, null);
  s.place='tower0';
  validateRecord(s);
});

test('서먹한 사이: 갈등 기록 없으면 보통 점수(+4), 갈등 기록 있으면 사과 규칙(+8)', () => {
  const breadItem=kitchenDishById.get('kitchen.hearth-bread').itemIds[0];
  // 1) 갈등 없이 점수만 낮은 서먹한 사이 (-10)
  const s1=makeState({cleared:22, known:['사현서']});
  s1.log.push({id:'neg-1', role:'system', place:'bellgate', turn:0, affinityShift:{person:'사현서', points:-10}, text:'어색함'});
  settleGateNotes(s1);
  const n1=s1.tower.yard.gate.board[0];
  assert.equal(n1.cold, true);
  s1.items[breadItem]=2; // 일반 빵 (wish 아님 → +4)
  putGateItem(s1, n1.id, breadItem);
  later(s1, DAY_MIN);
  settleGateNotes(s1);
  assert.equal(characterAffinities(s1).get('사현서').score, -6, '갈등 기록 없는 서먹한 사이는 보통 +4');

  // 2) 갈등 기록(insult → repairLimit 생성)이 있는 서먹한 사이
  const s2=makeState({cleared:22, known:['사현서']});
  s2.turn=1;
  s2.log.push({id:'act-1', role:'player', place:'bellgate', turn:1, text:'사현서에게 험한 말을 한다.'});
  s2.log.push({id:'conf-1', role:'system', place:'bellgate', turn:1, replyTo:'act-1', person:'사현서', affinityEvent:'insult', text:'갈등 발생'});
  const scoreAfterConflict=characterAffinities(s2).get('사현서').score;
  assert.ok(characterAffinities(s2).get('사현서').canApologize);
  settleGateNotes(s2);
  const n2=s2.tower.yard.gate.board[0];
  s2.items[breadItem]=2;
  putGateItem(s2, n2.id, breadItem);
  later(s2, DAY_MIN);
  settleGateNotes(s2);
  assert.equal(characterAffinities(s2).get('사현서').score, scoreAfterConflict + 8, '갈등 기록 있는 서먹한 사이는 사과 규칙 +8');
});

test('7일 만료는 벌칙이 없고, 탑 안 · 장면 진행 중에는 넣기/꺼내기가 막힌다', () => {
  const s=makeState({cleared:22, known:['단우주']});
  settleGateNotes(s);
  const note=s.tower.yard.gate.board[0];
  const teaItem=kitchenDishById.get('kitchen.barley-tea').itemIds[0];
  s.items[teaItem]=1;

  // 탑 안 차단
  s.place='tower5';
  assert.throws(() => putGateItem(s, note.id, teaItem), /탑 안에서는/);

  // 진행 중 장면 차단
  s.place='tower0';
  s.pendingReply={id:'p1', turn:1};
  assert.throws(() => putGateItem(s, note.id, teaItem), /진행 중인 장면/);
  delete s.pendingReply;

  // 7일 만료 (벌칙 0)
  later(s, 8 * DAY_MIN);
  const res=settleGateNotes(s);
  assert.ok(res.expired.includes('단우주'));
  assert.equal(characterAffinities(s).get('단우주').score, 0);
  validateRecord(s);
});

test('기존 슬롯 복구 및 화면 렌더링: 7갈피 · 2배 장식 · 흰 모브와 이름표 · 초록 기분 말풍선', () => {
  const s=makeState({cleared:22, known:['편도아']});
  delete s.tower.yard.gate;
  restoreYard(s.tower);
  // 기존 슬롯도 빈 쪽지함으로 문제없이 열리고 검증을 통과한다
  assert.equal(gateNotesView(s).notes.length, 0);
  validateRecord(s);

  settleGateNotes(s);
  s.tower.yard.gate.steps['편도아']={step:3, at:0, visitUntil:99, taste:'textile'};
  assert.equal(gateBadgeCount(s),0,'인사를 기다리는 손님은 미완료 건수에서 뺀다');

  const html=backyardWindowView(s, {tab:'gate'});
  assert.match(html, /data-id="gate"[^>]*>(?:<span class="ds-tab__label">)?평상/);
  assert.match(html, /porch-garden\.png" width="552" height="212"/);
  assert.match(html, /porch-props\/porch-hanging-shared\.png" width="44" height="40"/);
  // 장면 칸은 평상 그림 높이(212) 그대로: 다른 탭의 336px 틀을 쓰지 않는다
  assert.match(html, /class="gate-stage"/);
  assert.doesNotMatch(html, /cat-nest-scroll/);
  // 개발용 문구는 화면에 나오지 않는다
  assert.doesNotMatch(html, /모델 호출/);
  // 2차 사람 표시: 뒤뜰 통합 시트가 있는 손님은 그 시트(없으면 흰 모브) + 발밑 흰 이름표 + 머리 위 초록 말풍선(쪽지 손님)
  assert.match(html, /class="gate-npc"[^>]*data-id="편도아"/);
  assert.match(html, /character\/npc-08\.png/);
  assert.doesNotMatch(html, /class="gate-mob/);
  assert.match(html, /class="gate-name[^"]*"[^>]*>편도아<\/button>/);
  assert.match(html, /porch-ui\/emo-green\.png/);
  assert.doesNotMatch(html, /portraits-cutout/);
  assert.match(html, /찻상 · 평상 차림/);
  assert.match(html, /주고받은 이웃/);
  assert.match(html, /평상 방명록/);
  validateRecord(s);
});

test('평상 장식 4칸 · 다과 3자리(가방 차감 · 5개 상한 · 치우기 복원) · 예전 슬롯 마이그레이션', () => {
  const s=makeState({cleared:22, known:['편도아']});
  settleGateNotes(s);
  const g=s.tower.yard.gate;
  assert.equal(PORCH_PROPS.length, 8);
  assert.deepEqual(g.tea.deco, {light:null, eaves:'porch-spice', deckL:null, deckR:null});
  assert.deepEqual(g.tea.props, ['porch-spice']);

  // 네 자리에 하나씩 장착하고 각각 해제할 수 있다.
  setPorchProp(s, 'porch-books');
  setPorchProp(s, 'porch-lantern');
  setPorchProp(s, 'porch-flower');
  assert.deepEqual(g.tea.deco, {
    light:'porch-lantern', eaves:'porch-spice', deckL:'porch-books', deckR:'porch-flower',
  });
  assert.equal(g.tea.props.length, 4);

  assert.throws(()=>setPorchDeco(s, 'light', 'porch-books'), /그 자리에 놓을 수 없는/);
  validateRecord(s);

  const html=gateView(s);
  assert.equal((html.match(/class="gate-prop"/g) || []).length, 4);
  assert.equal((html.match(/class="gate-deco"/g) || []).length, 8);
  assert.match(html, /porch-props\/porch-light-shared\.png" width="24" height="40"/);
  assert.match(html, /data-gate-collapse="tray-deco"[\s\S]*<b>꾸미기<\/b>[^\n]*4자리/);
  assert.doesNotMatch(html, /종이 등불|은 촛대|유리 풍경|숯화로|광석 진열|우산꽂이/);

  // 같은 장식을 다시 누르면 그 칸만 해제
  const res=setPorchProp(s, 'porch-lantern');
  assert.match(res.message, /치웠다/);
  assert.equal(g.tea.deco.light, null);
  assert.equal(g.tea.props.length, 3);

  // 다과 3자리: 올리면 가방에서 1개씩 차감, 한 자리 5개 상한, 치우기(clear:0)로 가방 복원
  const teaId=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  s.items[teaId]=6;
  for (let k=0; k<5; k++) assert.equal(setPorchTea(s, teaId).ok, true);
  assert.equal(s.items[teaId], 1);
  assert.equal(g.tea.tray[0].qty, 5);
  assert.equal(g.tea.tray[0].fresh, true);
  assert.throws(()=>setPorchTea(s, teaId), /5개까지/);
  assert.equal(setPorchTea(s, 'clear:0').ok, true);
  assert.equal(g.tea.tray[0], null);
  assert.equal(s.items[teaId], 6);
  validateRecord(s);

  // 예전 슬롯(prop 하나 · props 여러 개)은 칸별 deco로 자동 마이그레이션
  g.tea={itemId:null, prop:'porch-umbrella', setAt:0};
  restoreYard(s.tower);
  assert.equal(s.tower.yard.gate.tea.deco.deckR, 'porch-flower');
  assert.deepEqual(gateNotesView(s).tea.props, ['porch-flower']);
  g.tea={itemId:null, prop:'porch-windbell', props:['porch-windbell','porch-brazier'], setAt:0};
  restoreYard(s.tower);
  assert.deepEqual(s.tower.yard.gate.tea.props, ['porch-spice','porch-books']);
  validateRecord(s);
});

test('평상 요청함: 이름 · 시간 · 답례 표시, 오른쪽 펼친 쪽지 전문', () => {
  const s=makeState({cleared:22, known:['단우주']});
  settleGateNotes(s);
  const view=gateNotesView(s);
  assert.ok(view.notes.length >= 1);
  const html=gateView(s);
  assert.match(html, /class="gate-cork-title">요청함<\/h3>/);
  assert.match(html, /class="gate-pin-card[^"]*"/);
  assert.match(html, /class="gate-pin-from">단우주<\/strong>/);
  assert.match(html, /class="gate-pin-when">오늘 06:00<\/span>/);
  assert.match(html, /class="gate-sheet" data-paper="/);
  assert.match(html, /class="gate-hand"/);
  assert.match(html, /aria-label="찻상 · 평상 차림"/);
  assert.match(html, /aria-label="방명록 · 인연 · 일지"/);
  assert.doesNotMatch(html, /yard-pet-subtab/);

  // 모든 종이에 장식이 있어도 답례 상태를 글자로 구분할 수 있다.
  const note=s.tower.yard.gate.board[0];
  const teaId=kitchenDishById.get('kitchen.barley-tea').itemIds[0];
  s.items[teaId]=1;
  putGateItem(s, note.id, teaId);
  later(s, nextGateMorningAt(s) - s.clock.elapsedMinutes);
  settleGateNotes(s);
  const replyHtml=gateView(s);
  assert.match(replyHtml, /class="gate-sticker" src="\.\/assets\/yard\/request-board\//);
  assert.match(replyHtml, /class="ds-badge ds-badge--status gate-pin-status"[^>]*>답례 도착<\/span>/);
  assert.match(replyHtml, /class="gate-reward"[^>]*aria-label="가방에 들어옴"/);
  validateRecord(s);
});

test('인물별 종이는 찻자리에서 남긴 부탁과 답례에도 동일하고, 여섯 성격별 종이를 유지한다', () => {
  const s=makeState();
  settleGateNotes(s);
  const papers=new Set();
  for (const entry of GATE_NOTES_28) {
    const note={id:'paper-check', from:entry.person, kind:'first', paper:entry.paper,
      cat:entry.category, qty:entry.qty, postedAt:0, postedSlot:0, cold:false};
    s.tower.yard.gate.board=[note];
    const image=html=>html.match(/class="gate-pin-card[\s\S]*?background-image:url\('([^']+)'\)/)?.[1];
    const ordinary=image(gateView(s));
    assert.ok(ordinary, entry.person);
    papers.add(ordinary);
    note.src='tea';
    const teaHtml=gateView(s);
    assert.equal(image(teaHtml), ordinary, `${entry.person}: 찻자리 출처가 종이를 덮어쓰면 안 됨`);
    assert.ok(teaHtml.includes(`data-note-paper="${entry.paper}"`));
    note.kind='reply';
    assert.equal(image(gateView(s)), ordinary, `${entry.person}: 답례에도 같은 종이`);
  }
  assert.equal(papers.size, 6);
});

test('찻자리 끌림: 다과 · 장식 · 밤 불빛에 따라 방문 확률이 달라진다', () => {
  const s=makeState({cleared:22, known:['편도아','권파도','하늘','원새벽','위새봄'], id:'porch-p2-slot'});
  settleGateNotes(s); // 초기 기준 슬롯 기록

  // 다과 없음 · 허브 선반 1개 → T=2, 다과 없음 ×0.4
  const tEmpty=porchAttraction(s);
  assert.ok(tEmpty >= 2);
  const pEmpty=porchChance(s);
  assert.ok(pEmpty > 0 && pEmpty < 0.2);

  // 다과 2자리(따뜻한 캐모마일 차 + 꿀 케이크) + 장식 2개 추가 → 끌림 상승
  const teaId=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  const cakeId='item.gift.honey-cake';
  s.items[teaId]=3;
  s.items[cakeId]=2;
  setPorchTea(s, teaId);
  setPorchTea(s, cakeId);
  setPorchProp(s, 'porch-books');
  setPorchProp(s, 'porch-flower');
  const smells=porchSmells(s);
  assert.equal(smells.tea, 2); // 갓 올린 따뜻한 차 = 2
  assert.equal(smells.sweet, 1);
  assert.equal(smells.book, 1);
  assert.equal(smells.flora, 1);
  assert.equal(smells.spice_drink, 1);
  assert.equal(smells.textile, undefined);
  assert.ok(porchAttraction(s) > tEmpty);
  assert.ok(porchChance(s) > pEmpty);

  // 밤(21시 이후): 불빛 없으면 확률 0, 야외 랜턴을 걸면 > 0
  const toNight=s.clock.elapsedMinutes + (22 - 8) * 60;
  s.clock={...s.clock, elapsedMinutes:toNight};
  assert.equal(porchScene(s).period, '밤');
  assert.equal(porchChance(s), 0);
  setPorchProp(s, 'porch-lantern');
  assert.ok(porchChance(s) > 0);

  validateRecord(s);
});

function makeTeaState() {
  const s=makeState({cleared:22, known:['편도아','권파도','하늘','원새벽','위새봄'], id:'porch-p2-slot'});
  settleGateNotes(s);
  const teaId=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  const cakeId='item.gift.honey-cake';
  s.items[teaId]=3;
  s.items[cakeId]=2;
  setPorchTea(s, teaId);
  setPorchTea(s, cakeId);
  setPorchProp(s, 'porch-books');
  setPorchProp(s, 'porch-flower');
  setPorchProp(s, 'porch-lantern');
  return s;
}

test('평상 손님: 다음 시간대에 직접 맞이하며 같은 저장은 같은 손님을 재현한다', () => {
  const s=makeTeaState();
  // 08:00 → 09:00: 중간 시간대를 건너뛰지 않아 방문 흔적이 다과를 먼저 소모하지 않는다.
  later(s, 60);
  const replay=structuredClone(s);
  const result=settleGateNotes(s);
  const replayResult=settleGateNotes(replay);
  const g=s.tower.yard.gate;
  assert.ok(result?.teaArrivals.length > 0, '시간대 전환으로 평상 찻자리 손님이 들른다');
  assert.deepEqual(g.guests.map(guest=>guest.person), result.teaArrivals);
  assert.deepEqual(g.traces, []);
  assert.equal(g.tea.tray.reduce((sum,item)=>sum+(item?.qty || 0),0), 2);
  assert.deepEqual(result, replayResult);
  assert.deepEqual(g.guests, replay.tower.yard.gate.guests);
  assert.equal(gateSettlementDue(s), false);
  assert.equal(settleGateNotes(s), null, '같은 시각에 다시 열어도 추가 방문을 만들지 않는다');
  validateRecord(s);
  validateRecord(replay);
});

test('평상 방문 흔적: 건너뛴 시간대의 손님은 다과를 소모하고 현재 손님과 구분된다', () => {
  const s=makeTeaState();
  const initialChance=porchChance(s);
  const g=s.tower.yard.gate;
  // 08:00 → 다음 날 04:00 → 10:00: 지나간 저녁과 아침의 흔적 손님이 한 개씩 먹고 간다.
  for (const [minutes,remaining] of [[20 * 60,1],[6 * 60,0]]) {
    later(s, minutes);
    const result=settleGateNotes(s);
    assert.equal(result?.teaTraces.length, 1);
    assert.deepEqual(result.teaArrivals, []);
    assert.deepEqual(g.guests, []);
    assert.equal(g.traces.length, 2 - remaining);
    assert.equal(g.tea.tray.reduce((sum,item)=>sum+(item?.qty || 0),0), remaining);
    assert.equal(settleGateNotes(s), null, '같은 시각에는 흔적과 다과 소모를 중복 정산하지 않는다');
    validateRecord(s);
  }
  assert.ok(porchChance(s) < initialChance, '다과가 소진되면 이후 방문 확률도 내려간다');
});

test('평상 외출: 탑 안에서는 방문 흔적 · 다과 소모 · 호감이 남고 돌아와 흔적을 거둔다', () => {
  const sAway=makeState({cleared:22, known:['편도아','권파도','하늘','원새벽','위새봄'], id:'porch-away-slot'});
  const teaId=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  const cakeId='item.gift.honey-cake';
  settleGateNotes(sAway);
  sAway.items[teaId]=5;
  sAway.items[cakeId]=5;
  setPorchTea(sAway, teaId);
  setPorchTea(sAway, cakeId);
  setPorchProp(sAway, 'porch-lantern');
  setPorchProp(sAway, 'porch-books');
  setPorchProp(sAway, 'porch-flower');
  sAway.place='tower3';
  later(sAway, 60);
  const result=settleGateNotes(sAway);
  assert.ok(result?.teaTraces.length >= 1, '자리 비운 사이 다녀간 흔적이 남는다');
  assert.deepEqual(sAway.tower.yard.gate.guests, []);
  assert.equal(sAway.tower.yard.gate.tea.tray.reduce((sum,item)=>sum+(item?.qty || 0),0), 1);
  const tracedPerson=sAway.tower.yard.gate.traces[0].person;
  assert.ok(characterAffinities(sAway).get(tracedPerson).score >= 1, '흔적 손님 호감 +1 반영');
  sAway.place='tower0';
  const traceHtml=gateView(sAway, {pick:{kind:'trace', id:'traces'}});
  assert.match(traceHtml, /porch-empty-shared\.png/);
  assert.match(traceHtml, /porch-gift-shared\.png/);
  assert.match(traceHtml, /흔적 거두기/);
  assert.equal(clearPorchTraces(sAway).ok, true);
  assert.equal(sAway.tower.yard.gate.traces.length, 0);
  validateRecord(sAway);
});

test('찻자리 2단계: 다과 나누기 · 짧은 부탁 · 차 마시며 대화(계기 편지) · 방명록 · 특수 연출 UI', () => {
  const s=makeState({cleared:22, known:['편도아','권파도'], id:'porch-interact-slot'});
  // 편도아를 아는 사이(12)로 만들어 계기 편지 해금을 검증
  s.log.push({id:'aff-pda', role:'system', place:'bellgate', turn:0, affinityShift:{person:'편도아', points:12}, text:'호감 초기치'});
  assert.equal(nextGreetingDaysRemaining(s, '편도아'), null, '계기 편지 전에는 아는 사이 안부 편지 없음');

  settleGateNotes(s);
  const teaId=kitchenDishById.get('kitchen.chamomile').itemIds[0];
  s.items[teaId]=3;
  setPorchTea(s, teaId);
  setPorchProp(s, 'porch-books');

  // 편도아(방석) + 채이레(담장 너머) + 마고(귀한 손님) 배치
  s.tower.yard.gate.guests=[
    {person:'편도아', rare:false, seat:'L', first:true, unmet:false, mood:'bang', ex:'차 향이 나서요.', done:{}, arrivedSlot:'1:1'},
    {person:'채이레', rare:false, seat:'F', first:true, unmet:true, mood:'bang', ex:'반짝였다.', done:{}, arrivedSlot:'1:1'},
    {person:'마고', rare:true, seat:'G', mood:'star', ex:'보따리 좀 펴고 간다?', done:{}, arrivedSlot:'1:1'},
  ];
  validateRecord(s);

  // 장면 렌더링: 김 · 담장 너머 잘림 · 귀한 손님 금색 말풍선/반짝임 · 방명록 확인
  const html=gateView(s, {pick:{kind:'tea', id:'편도아'}});
  assert.match(html, /class="gate-steam"/);
  assert.doesNotMatch(html, /gate-steam is-intense/);
  assert.match(html, /class="gate-peek"/);
  assert.match(html, /담장 너머 · \?/);
  assert.match(html, /porch-ui\/emo-gold\.png/);
  assert.match(html, /class="gate-spark"/);
  assert.match(html, /class="gate-book-grid"/);

  // ① 다과 나누기 (편도아 likes tea → +3, 취향 공개, 다과 1개 소모)
  const shareRes=sharePorchTea(s, '편도아', 0);
  assert.equal(shareRes.ok, true);
  assert.equal(shareRes.reaction.points, 3);
  assert.equal(s.tower.yard.gate.tea.tray[0], null);
  assert.equal(characterAffinities(s).get('편도아').score, 15); // 12 + 3
  assert.ok(s.tower.yard.gate.book['편도아'].reveals.length >= 1);

  // ② 짧은 부탁 (편도아 선택형 → +2)
  const favorRes=doPorchFavor(s, '편도아', '쪽빛');
  assert.equal(favorRes.ok, true);
  assert.equal(characterAffinities(s).get('편도아').score, 17); // 15 + 2

  // 찻자리에서 답한 한마디만으로 안부 편지를 연다.
  const talkRes=startPorchTeaTalk(s, '편도아','b','1:1');
  assert.equal(talkRes.ok, true);
  assert.match(talkRes.dialogue.reply,/두 마리/);
  assert.equal(talkRes.declaration,undefined);
  assert.equal(hasPorchTeaLetter(s, '편도아'), true);
  assert.notEqual(nextGreetingDaysRemaining(s, '편도아'), null, '계기 편지 해금 후 아는 사이도 안부 편지 대상');
  assert.equal(gatePromptContext(s),null);

  // 시간대가 지나 편도아가 떠나면 첫 방문이므로 코르크판에 접힌 쪽지(src:'tea')를 남긴다
  s.tower.yard.gate.board=[];
  later(s, 6 * 60);
  settleGateNotes(s);
  const teaNote=s.tower.yard.gate.board.find(n=>n.from==='편도아' && n.src==='tea');
  assert.ok(teaNote, '처음 온 찻자리 손님이 떠나며 접힌 쪽지를 남긴다');
  const noteHtml=gateView(s, {pick:{kind:'note', id:teaNote.id}});
  assert.match(noteHtml, /data-note-paper="cloth"/);
  assert.match(noteHtml, /request-board\/paper-folded\.png/);
  validateRecord(s);
});

test('28명 정본 정합성: 모든 wish ID가 실제 아이템이며 요구 갈래와 일치하고, relTarget이 정본 인연에 존재한다', () => {
  const validIds=new Set([
    ...GARDEN_CROPS.flatMap(c=>[c.cropId,c.ripeId].filter(Boolean)),
    ...RANCH_PRODUCE_ITEMS.map(x=>x.id),
    ...LAB_PROJECTS.map(p=>p.result.id),
    'item.gift.wildflower','item.gift.black-tea','item.gift.caramel-box','item.gift.honey-cake','item.gift.meat-pie','item.town.barley-ration',
  ]);
  const canonByName=new Map(castCanon.map(c=>[c.name,c]));
  for (const e of GATE_NOTES_28) {
    const c=canonByName.get(e.person);
    assert.ok(c, `정본 누락: ${e.person}`);
    assert.ok((c.relationships || []).some(r=>r.name===e.relTarget), `정본 인연 불일치: ${e.person} -> ${e.relTarget}`);
    assert.ok(Array.isArray(e.againCats) && e.againCats.length >= 2, `againCats 누락: ${e.person}`);
    assert.ok(Array.isArray(e.againTemplates) && e.againTemplates.length >= 2, `againTemplates 누락: ${e.person}`);
    for (const id of e.wish?.itemIds || []) {
      assert.ok(validIds.has(id), `존재하지 않는 wish itemId: ${e.person} -> ${id}`);
      assert.ok(itemMatchesCategory(id, e.category), `갈래 불일치 wish itemId: ${e.person} (${e.category}) -> ${id}`);
    }
    for (const did of e.wish?.dishIds || []) {
      const dish=kitchenDishById.get(did);
      assert.ok(dish, `존재하지 않는 wish dishId: ${e.person} -> ${did}`);
      assert.ok(itemMatchesCategory(dish.itemId, e.category), `갈래 불일치 wish dishId: ${e.person} (${e.category}) -> ${did}`);
    }
  }
});

test('두 번째 이후 쪽지(또 부탁): 인물별 전용 갈래와 고유 말투 템플릿이 유지된다', () => {
  const s=makeState({cleared:22, known:['권파도']});
  settleGateNotes(s);
  s.tower.yard.gate.steps['권파도']={step:4, at:0, taste:'hearty'};
  s.tower.yard.gate.board=[];
  later(s, 8 * DAY_MIN);
  s.tower.yard.gate.lastMorning=-1;
  const res=settleGateNotes(s);
  assert.equal(res?.posted, '권파도');
  const note=s.tower.yard.gate.board.find(n=>n.from==='권파도' && n.kind==='again');
  assert.ok(note);
  assert.ok(['hearty','soup','bread','tea'].includes(note.cat), '권파도 전용 againCats 안에서 선택');
  assert.match(note.body, /아이가/u, '권파도 경상도 사투리 반말 유지');
  assert.doesNotMatch(note.body, /지난번엔 고마웠어요\. 혹시 남는/, '공용 일괄 문구 미사용');
  const dish={hearty:'guild-stew',soup:'cloud-soup',bread:'hearth-bread',tea:'barley-tea'}[note.cat];
  const item=kitchenDishById.get('kitchen.'+dish).itemIds[0];
  s.items[item]=note.qty;
  putGateItem(s,note.id,item);
  later(s,nextGateMorningAt(s)-s.clock.elapsedMinutes);
  settleGateNotes(s);
  const delivered=s.log.findLast(l=>l.gateAction?.kind==='again' && l.gateAction.person==='권파도');
  assert.match(delivered.text,/니 거까지/u);
  assert.match(delivered.gateAction.replySummary,/아이제/u);
  assert.equal(delivered.gateAction.points,2);
  validateRecord(s);
});

test('캐릭터 기억 보존: 쪽지 내역이 편지처럼 장 요약(gateNoteExchanges · eligibleCharacters)과 실시간 장면(gateNotes)에 반영된다', () => {
  const s=makeState({cleared:22, known:['편도아'], place:'tower0'});
  s.turn=2;
  settleGateNotes(s);
  const note=s.tower.yard.gate.board[0];
  s.items['item.ranch.wool.white']=2;
  putGateItem(s, note.id, 'item.ranch.wool.white');

  // 아직 정산 전(step 1)에는 상대가 모른다 → gateSceneSummary 없음
  assert.equal(gateSceneSummary(s, ['편도아']), null);

  // 다음 아침 6시 정산
  later(s, nextGateMorningAt(s) - s.clock.elapsedMinutes);
  settleGateNotes(s);

  // 1) 실시간 장면 기억: 편도아가 자리에 있을 때만 gateNotes 제공
  assert.match(gateSceneSummary(s, ['편도아']) || '', /하얀 양털 ×2/);
  assert.equal(gateSceneSummary(s, ['남라온']), null);

  // 2) 장 요약 기억: 편도아가 물리적으로 자리에 없던 턴이더라도 eligibleCharacters와 gateNoteExchanges에 포함되고, 타인 턴의 present는 오염시키지 않는다
  s.turn=3;
  s.log.push({id:'t3-p', role:'player', place:'bellgate', turn:3, text:'종문성 광장을 둘러본다.'});
  s.log.push({id:'t3-g', role:'gm', place:'bellgate', turn:3, text:'광장에 아침 종소리가 울린다.'});
  const req=buildChapterSummaryRequest(s, {fromTurn:1, toTurn:3, trigger:'manual'});
  const payload=JSON.parse(req.prompt);
  assert.ok(req.eligibleCharacters.includes('편도아'), '쪽지를 주고받은 편도아가 기억 쪽지 대상에 포함됨');
  assert.ok(Array.isArray(payload.gateNoteExchanges) && payload.gateNoteExchanges.length >= 1);
  const delivered=payload.gateNoteExchanges.find(event=>event.person==='편도아' && event.kind==='first');
  assert.match(delivered.givenItem, /하얀 양털 ×2/);
  assert.ok(delivered.reply?.length > 5);
  const turn3=payload.turns.find(t=>t.turn===3);
  assert.ok(!turn3?.present?.includes('편도아'), '지식 경계: 물리적으로 없던 턴의 present에 섞이지 않음');

  // 3) 장면 프롬프트 주입: 편도아가 encounter일 때 scene.gateNotes가 포함된다
  s.encounter='편도아';
  act(s, '편도아에게 인사를 건넨다.', 'tower0');
  const turnId=s.log.findLast(l=>l.role==='player').id;
  const turnReq=buildTurnRequest(s, turnId);
  const scenePacket=JSON.parse(turnReq.prompt);
  assert.match(scenePacket.gateNotes || '', /편도아.*하얀 양털 ×2/);
});

test('평상 빈도: 기존 기록은 보통으로 복구하고 다섯 설정을 기록별로 저장한다', () => {
  let legacy=makeState();
  settleGateNotes(legacy);
  delete legacy.tower.yard.gate.settings;
  assert.equal(validGate(legacy.tower.yard.gate), true, '이전 저장 형식도 허용');
  assert.equal(porchFrequency(legacy), '보통');
  legacy=restoreRecord(legacy);
  assert.deepEqual(legacy.tower.yard.gate.settings, {frequency:'보통',notifications:false});
  assert.deepEqual(updatePorchSettings(legacy,{notifications:true}),{frequency:'보통',notifications:true});
  assert.equal(restoreRecord(legacy).tower.yard.gate.settings.notifications,true);
  assert.deepEqual(Object.keys(PORCH_FREQUENCIES), ['끔','적게','보통','많이','아주 많이']);
  for (const frequency of Object.keys(PORCH_FREQUENCIES)) {
    const s=makeState();
    updatePorchSettings(s, {frequency});
    const saved=restoreRecord(JSON.parse(JSON.stringify(s)));
    assert.equal(porchFrequency(saved), frequency);
    validateRecord(saved);
  }
  assert.equal(porchFrequency(makeState()), '보통', '다른 등반 기록의 설정은 바뀌지 않음');
  legacy.tower.yard.gate.settings.frequency='잘못된 값';
  assert.equal(validGate(legacy.tower.yard.gate), false);
  legacy=restoreRecord(legacy);
  assert.equal(porchFrequency(legacy), '보통');
});

test('평상 빈도: 확률과 일일 한도가 함께 바뀌고 밤 불빛 조건은 유지된다', () => {
  const s=makeState();
  const chances=[];
  const caps=[];
  for (const frequency of Object.keys(PORCH_FREQUENCIES)) {
    updatePorchSettings(s, {frequency});
    chances.push(porchChance(s));
    caps.push(gateNotesView(s).todayCap);
  }
  assert.equal(chances[0], 0);
  for (let i=1;i<chances.length;i++) assert.ok(chances[i] > chances[i-1], `${chances}`);
  assert.ok(chances.at(-1) <= 0.95);
  assert.deepEqual(caps, [0,2,4,4,4]);
  s.tower.yard.gate.tea.deco.light=null;
  assert.equal(porchChance(s, 3), 0, '아주 많이도 불빛 없는 밤에는 방문하지 않음');
});

test('평상 빈도: 실제 하루 방문 수가 단계에 따라 늘고 일일 한도를 넘지 않는다', () => {
  const totals=[];
  for (const [frequency,spec] of Object.entries(PORCH_FREQUENCIES)) {
    let total=0;
    for (let seed=0;seed<24;seed++) {
      const s=makeTeaState();
      s.id=`frequency-day-${seed}`;
      updatePorchSettings(s, {frequency});
      for (let hour=0;hour<15;hour++) {
        later(s, 60);
        settleGateNotes(s);
        assert.ok(s.tower.yard.gate.todayCount <= spec.dailyCap, `${frequency}: 하루 한도`);
        assert.ok((s.tower.yard.gate.dropSlot?.n || 0) <= spec.dropIns, `${frequency}: 시간대별 들락날락 한도`);
      }
      total += s.tower.yard.gate.todayCount;
    }
    totals.push(total);
  }
  assert.equal(totals[0], 0);
  for (let i=1;i<totals.length;i++) assert.ok(totals[i] >= totals[i-1], `시간대 한도 안의 하루 방문 합계 ${totals}`);
  assert.ok(totals.at(-1)>totals[1], '같은 시간대 한도 안에서도 높은 빈도는 더 자주 방문한다');
});

test('평상 빈도: 설정 변경은 시간·턴·방문 이력을 보존하고 낮춘 한도를 적용한다', () => {
  const s=makeTeaState();
  later(s, 60);
  settleGateNotes(s);
  const g=s.tower.yard.gate;
  g.todayCount=6;
  const before=structuredClone(s);
  for (const frequency of ['많이','끔','아주 많이','적게']) updatePorchSettings(s, {frequency});
  before.tower.yard.gate.settings.frequency='적게';
  assert.deepEqual(s, before, '빈도 이외의 상태는 그대로');
  for (const frequency of ['없는 값','__proto__',null,{}]) {
    assert.equal(updatePorchSettings(s, {frequency}), null);
    assert.deepEqual(s, before, '잘못된 값은 상태를 바꾸지 않음');
  }
  s.pendingReply={id:'frequency-pending',turn:1};
  assert.equal(updatePorchSettings(s, {frequency:'많이'}), null);
  delete s.pendingReply;
  later(s, 480);
  const result=settleGateNotes(s);
  assert.equal(g.todayCount, 6, '빈도를 낮춰도 오늘 온 손님 수는 보존');
  assert.equal(result?.teaArrivals.length || 0, 0, '새 한도를 이미 채웠다면 더 오지 않음');
  assert.equal(result?.teaTraces.length || 0, 0);
});

test('평상 빈도 끔: 손님은 자연스럽게 떠나고 새 방문·흔적 없이 쪽지 답례와 약속은 이어진다', () => {
  const s=makeTeaState();
  later(s, 60);
  settleGateNotes(s);
  const present=structuredClone(s.tower.yard.gate.guests);
  assert.ok(present.length);
  updatePorchSettings(s, {frequency:'끔'});
  assert.deepEqual(s.tower.yard.gate.guests, present, '이미 와 있는 손님을 내보내지 않음');
  const count=s.tower.yard.gate.todayCount;
  for (let hour=0;hour<14;hour++) {
    later(s, 60);
    const result=settleGateNotes(s);
    assert.equal(result?.teaArrivals.length || 0, 0);
  }
  assert.equal(s.tower.yard.gate.todayCount, count);
  assert.equal(s.tower.yard.gate.guests.length, 0);
  s.place='tower3';
  later(s, 2 * DAY_MIN);
  assert.equal(settleGateNotes(s)?.teaTraces.length || 0, 0, '부재 중 보충 방문도 꺼짐');

  const notes=makeState({known:['편도아']});
  updatePorchSettings(notes, {frequency:'끔'});
  assert.equal(settleGateNotes(notes).posted, '편도아');
  notes.items['item.ranch.wool.white']=2;
  const note=notes.tower.yard.gate.board[0];
  assert.equal(putGateItem(notes, note.id, 'item.ranch.wool.white').ok, true);
  later(notes, nextGateMorningAt(notes) - notes.clock.elapsedMinutes);
  assert.deepEqual(settleGateNotes(notes).replies, ['편도아']);
  later(notes, DAY_MIN);
  assert.deepEqual(settleGateNotes(notes).arrivals, ['편도아']);
  assert.equal(waitingPorchGuests(notes)[0].person, '편도아');
  validateRecord(notes);
});

test('평상 빈도 화면: 세계 · 생활 설정에 다섯 옵션·일일 한도·선택 상태를 표시한다', () => {
  const s=makeState();
  updatePorchSettings(s, {frequency:'아주 많이'});
  const html=gameSettingsView({state:s});
  const world=html.split('id="settings-drawer-panel-world"')[1].split('id="settings-drawer-panel-ai"')[0];
  const buttons=[...world.matchAll(/<button[^>]*data-act="porch-setting-freq"[^>]*>[\s\S]*?<\/button>/g)].map(m=>m[0]);
  assert.equal(buttons.length, 5);
  assert.equal(buttons.filter(b=>b.includes('aria-pressed="true"')).length, 1);
  assert.match(buttons.at(-1), /data-id="아주 많이" aria-pressed="true"/);
  assert.match(buttons.at(-1), /하루 최대 4명/);
  assert.match(html, /같은 시간대에는 새 손님이 한 명만/);
  for (const options of [{busy:true},{preview:true},{state:{...s,pendingReply:{id:'pending'}}}]) {
    const disabledHtml=gameSettingsView({state:s,...options});
    assert.equal([...disabledHtml.matchAll(/data-act="porch-setting-freq"[^>]*disabled/g)].length, 5);
  }
  updatePorchSettings(s, {frequency:'끔'});
  assert.match(gateView(s), /방문 끔/);
});

test('평상 날짜는 뒤뜰 날짜를 따른다: 설정에서 날짜를 앞으로 바꾸면 쪽지 아침 · 시간대 판정이 함께 넘어가고, 뒤로 바꿔도 되감기지 않는다', () => {
  const s=makeState({id:'porch-date-jump'});
  settleGateNotes(s);
  const g=s.tower.yard.gate;
  const morning0=g.lastMorning;
  const slot0=g.lastSlotKey;
  const t0=worldTime(s);
  const dateAt=(n)=>new Date(Date.UTC(t0.year,t0.month-1,t0.dayOfMonth+n)).toISOString().slice(0,10);
  assert.equal(correctWorldClock(s,{date:dateAt(2),time:t0.time}), true);
  assert.equal(gateSettlementDue(s), true, '날짜를 넘기면 평상 정산이 다시 돈다');
  settleGateNotes(s);
  assert.equal(g.lastMorning, morning0 + 2, '쪽지 아침도 이틀 넘어간다');
  assert.notEqual(g.lastSlotKey, slot0, '같은 시간대라도 날짜가 바뀌면 새 시간대로 판정한다');
  // 날짜를 뒤로 돌려도 평상 날짜는 되감기지 않는다.
  correctWorldClock(s,{date:dateAt(0),time:t0.time});
  settleGateNotes(s);
  assert.equal(g.lastMorning, morning0 + 2);
  validateRecord(s);
});
