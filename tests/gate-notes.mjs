import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {nextGreetingDaysRemaining} from '../dist/game/mail.js';
import {strollPool} from '../dist/game/stroll.js';
import {restoreYard} from '../dist/game/yard.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {catSignFloors} from '../dist/game/cats.js';
import {
  GATE_NOTES_28,
  GATE_PAPERS,
  dismissGateReply,
  gateBadgeCount,
  gateDossierFor,
  gateNotesView,
  gatePromptContext,
  isGateOpenBond,
  nextGateMorningAt,
  putGateItem,
  setPorchProp,
  setPorchTea,
  settleGateNotes,
  startPorchVisit,
  takeGateItem,
  waitingPorchGuests,
} from '../dist/game/gate-notes.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {gateView} from '../dist/ui/yard-gate.js';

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
  assert.equal(setPorchProp(s, 'porch-brazier').ok, true);

  // 맞이하기: +3(1회) · 트인 사이(step 4) · 장면 문맥 1줄
  const visit=startPorchVisit(s, '편도아');
  assert.equal(visit.ok, true);
  assert.match(visit.declaration, /편도아/);
  assert.match(visit.declaration, /캐모마일 차/);
  assert.equal(isGateOpenBond(s, '편도아'), true);
  assert.equal(characterAffinities(s).get('편도아').score, 9); // +6 + +3
  assert.ok(gatePromptContext(s)?.note.includes('쪽지 부탁을 들어준 사이'));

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

test('기존 슬롯 복구 및 화면 렌더링: 7갈피 · 1× 원본 장식 · 이름만 픽셀 말풍선 · 스티커 없음', () => {
  const s=makeState({cleared:22, known:['편도아']});
  delete s.tower.yard.gate;
  restoreYard(s.tower);
  // 기존 슬롯도 빈 쪽지함으로 문제없이 열리고 검증을 통과한다
  assert.equal(gateNotesView(s).notes.length, 0);
  validateRecord(s);

  settleGateNotes(s);
  s.tower.yard.gate.steps['편도아']={step:3, at:0, visitUntil:99, taste:'textile'};
  assert.ok(gateBadgeCount(s) >= 1);

  const html=backyardWindowView(s, {tab:'gate'});
  assert.match(html, /data-id="gate"[^>]*>평상/);
  assert.match(html, /porch\.png/);
  assert.match(html, /porch-props\/porch-windbell\.png" width="16" height="40"/);
  // 장면 칸은 평상 그림 높이(212) 그대로: 다른 탭의 336px 틀을 쓰지 않는다
  assert.match(html, /class="gate-stage"/);
  assert.doesNotMatch(html, /cat-nest-scroll/);
  // 개발용 문구는 화면에 나오지 않는다
  assert.doesNotMatch(html, /모델 호출/);
  // 말풍선 ①안: 이름만 있고 얼굴 이미지 없음
  assert.match(html, /class="gate-bubble[^"]*"[\s\S]*?>편도아<\/span>/);
  assert.doesNotMatch(html, /portraits-cutout/);
  // 스티커(decors) 없음
  assert.doesNotMatch(html, /decor-/);

  const teaHtml=gateView(s, {sub:'tea'});
  assert.match(teaHtml, /찻상에 올릴 차/);
  const peopleHtml=gateView(s, {sub:'people'});
  assert.match(peopleHtml, /주고받은 이웃/);
  validateRecord(s);
});

test('평상 장식: 하나만 건다 · 다른 것을 누르면 바꿔 걸고 같은 것을 누르면 치운다 · 예전 슬롯도 하나로', () => {
  const s=makeState({cleared:22, known:['편도아']});
  settleGateNotes(s);
  const g=s.tower.yard.gate;
  assert.deepEqual(g.tea.props, ['porch-windbell']);

  setPorchProp(s, 'porch-brazier');
  assert.deepEqual(g.tea.props, ['porch-brazier']);
  assert.equal(g.tea.prop, 'porch-brazier');
  setPorchProp(s, 'porch-lantern');
  assert.deepEqual(g.tea.props, ['porch-lantern']);
  validateRecord(s);

  const html=gateView(s);
  assert.match(html, /종이 등불 걸림 · 하나만 걸 수 있어/);
  assert.equal((html.match(/class="gate-prop"/g) || []).length, 1);
  assert.match(html, /porch-props\/porch-lantern\.png" width="24" height="40" style="left:450px;top:16px"/);

  const res=setPorchProp(s, 'porch-lantern');
  assert.match(res.message, /치웠다/);
  assert.deepEqual(g.tea.props, []);
  assert.doesNotMatch(gateView(s), /class="gate-prop"/);
  validateRecord(s);

  // 예전 슬롯(prop 하나) · 잠깐 있던 여러 개 걸기 저장은 첫 장식 하나로 줄인다
  g.tea={itemId:null, prop:'porch-umbrella', setAt:0};
  validateRecord(s);
  assert.deepEqual(gateNotesView(s).tea.props, ['porch-umbrella']);
  g.tea={itemId:null, prop:'porch-windbell', props:['porch-windbell','porch-brazier'], setAt:0};
  validateRecord(s);
  settleGateNotes(s);
  assert.deepEqual(s.tower.yard.gate.tea.props, ['porch-windbell']);
});

test('평상 쪽지: 코르크판은 첫 구절만, 오른쪽에 손글씨 전문과 바로 넣기', () => {
  const s=makeState({cleared:22, known:['단우주']});
  settleGateNotes(s);
  const view=gateNotesView(s);
  assert.ok(view.notes.length >= 1);
  const html=gateView(s);
  assert.match(html, /class="gate-pin-card"[^>]*data-paper="/);
  assert.match(html, /class="gate-sheet" data-paper="/);
  assert.match(html, /class="gate-hand"/);
  // B안: 찻상(왼쪽) · 코르크판(오른쪽) · 인연 · 일지(아래)가 한 화면에, 보조 탭 없음
  assert.match(html, /gate-cork\.png/);
  assert.match(html, /aria-label="찻상"/);
  assert.match(html, /aria-label="인연 · 일지"/);
  assert.doesNotMatch(html, /yard-pet-subtab/);
});
