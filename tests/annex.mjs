import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
import {catSignFloors} from '../dist/game/cats.js';
import {
  ANNEX_ENABLED,
  ANNEX_PROPS,
  ANNEX_SLOTS,
  addAnnexMemo,
  annexBadgeCount,
  annexOpen,
  annexPromptContext,
  annexTimeOfDay,
  annexViewData,
  doAnnexRoutine,
  placeAnnexProp,
  selectAnnexPartner,
  setAnnexTimeOverride,
  startAnnexScene,
} from '../dist/game/annex.js';
import {correctWorldClock,worldTime,worldWeather} from '../dist/game/world-clock.js';
import {initialAnnex} from '../dist/game/annex-data.js';
import {backyardWindowView,houseWindowView} from '../dist/ui/yard.js';
import {annexView} from '../dist/ui/yard-annex.js';

function makeState({cleared=22, homeCity='bellgate', lovers=[]}={}) {
  const state=createGame({
    name:'별채 검수',
    homeCity,
    sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:80,maxHp:100,mp:30,maxMp:40}},
  });
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  state.place='tower0';
  state.visited=[...new Set([...state.visited,'bellgate','sailport',...floors.map(n=>'tower'+n)])];
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{
    activeFloor:0,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),
    observedFloors:floors.slice(1).filter(n=>n<=cleared),
    hornObserved:true,
  });
  state.id='annex-test-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  lovers.forEach(({name, stage='연인', score=70, day=1}, idx)=>{
    state.log.push({
      id:`love-${idx}`, role:'system', place:'bellgate', turn:0,
      text:`${name}과(와) ${stage} 사이가 되었다.`,
      giftAction:{person:name, points:score, bypassDailyCap:true, relationSet:stage, day, token:{kind:'confess', label:'고백', itemId:'item.gift.camellia', itemName:'동백 꽃다발', day, place:'종문성'}},
    });
  });
  validateRecord(state);
  return state;
}

test('미해금 상태(거처 없음 또는 10층 미완료)에는 별채 탭 자체가 숨겨진다', () => {
  assert.equal(ANNEX_ENABLED, true);
  // 10층 완료 + 연인 있어도 거처가 없으면 잠김
  const noHome=makeState({cleared:22, homeCity:null, lovers:[{name:'사현서', stage:'연인', score:75, day:1}]});
  assert.equal(annexOpen(noHome), false);
  assert.equal(annexBadgeCount(noHome), 0);

  const houseHtml=houseWindowView(noHome, {tab:'kitchen'});
  assert.doesNotMatch(houseHtml, /data-id="annex"/);
  assert.doesNotMatch(houseHtml, />별채</);

  const fallback=houseWindowView(noHome, {tab:'annex'});
  assert.doesNotMatch(fallback, /yard-annex/);

  // 거처가 있어도 10층 미완료면 잠김
  const early=makeState({cleared:5, homeCity:'bellgate'});
  assert.equal(annexOpen(early), false);
  validateRecord(noHome);
  validateRecord(early);
});

test('10층 완료 + 거처 정착만으로도 연인 없이 별채가 열리고 솔로 모드 일상·꾸미기·메모·장면이 동작한다', () => {
  const s=makeState({cleared:10, homeCity:'bellgate', lovers:[]});
  assert.equal(annexOpen(s), true);

  const html=houseWindowView(s, {tab:'annex'});
  assert.match(html, /data-act="house-tab" data-id="annex"/);
  assert.match(html, /종문성/);
  assert.match(html, /오늘의 휴식 시간/);
  assert.match(html, /별채 꾸미기 서랍/);
  assert.doesNotMatch(html, /♥ 연인/);

  // 솔로 일상(차 마시기) · 메모 · 장면 RP
  const hpBefore=s.player.sheet.resources.hp;
  assert.equal(doAnnexRoutine(s, 'tea').ok, true);
  assert.ok(s.player.sheet.resources.hp > hpBefore);
  assert.equal(addAnnexMemo(s, '종문성 거처 별채를 처음 꾸몄다.').ok, true);
  assert.ok(annexViewData(s).memories.some(m=>m.text.includes('처음 꾸몄다')));
  assert.equal(placeAnnexProp(s, 'window', 'wildflower-vase').ok, true);

  const sc=startAnnexScene(s);
  assert.equal(sc.ok, true);
  assert.equal(sc.partner, null);
  assert.ok(annexPromptContext(s)?.note.includes('안채 별채'));
  validateRecord(s);
});

test('별채는 안채 창 탭으로 표시되고 뒤뜰 창에는 나타나지 않으며 연인 모드 B안 시안 구성을 유지한다', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}]});
  assert.equal(annexOpen(s), true);

  // 뒤뜰 창에는 별채 탭이 없어야 한다.
  const yardHtml=backyardWindowView(s, {tab:'cats'});
  assert.doesNotMatch(yardHtml, /data-id="annex"/);
  assert.doesNotMatch(yardHtml, />별채</);

  // 안채 창에 별채 탭과 전체 B안 UI가 표시된다.
  const html=houseWindowView(s, {tab:'annex'});
  assert.match(html, /data-act="house-tab" data-id="annex"[^>]*>(?:<span class="ds-tab__label">)?별채.*♥ 약혼자/);
  assert.match(html, /yard-bench annex-hero/);
  assert.match(html, /annex-quote-box/);
  assert.match(html, /차 마시며 쉬기/);
  assert.match(html, /장비 함께 손질/);
  assert.match(html, /저녁 식탁 차리기/);
  assert.match(html, /별채에서 장면 RP 이어가기/);
  assert.match(html, /우리의 연대기 &amp; 공간 진화/);
  assert.match(html, /기념일 &amp; 서약 준비/);
  assert.match(html, /별채 꾸미기 서랍/);
  assert.doesNotMatch(html, /portraits-cutout/);
  assert.match(html, /annex-decor\/glow-vase\.png" width="24" height="24"/);
  validateRecord(s);
});

test('오늘의 둘만의 시간(차/정비/만찬) · 시간대 전환 · 메모 · 장면 RP 문맥 1줄', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}]});
  const scoreBefore=characterAffinities(s).get('사현서').score;
  const hpBefore=s.player.sheet.resources.hp;
  const turnBefore=s.turn;

  // 차 마시며 쉬기: 호감 +2 + HP/MP 회복, 0턴
  const r=doAnnexRoutine(s, 'tea');
  assert.equal(r.ok, true);
  assert.equal(s.turn, turnBefore);
  assert.equal(characterAffinities(s).get('사현서').score, scoreBefore + 2);
  assert.ok(s.player.sheet.resources.hp > hpBefore);
  assert.throws(() => doAnnexRoutine(s, 'gear'), /이미 마쳤어/);

  // 시간대 전환(아침/노을/밤·비)
  assert.equal(setAnnexTimeOverride(s, 'night-rain').ok, true);
  assert.equal(annexTimeOfDay(s).file, 'annex-night-rain.png');
  assert.equal(setAnnexTimeOverride(s, 'morning').ok, true);
  assert.equal(annexTimeOfDay(s).file, 'annex-morning.png');

  // 한 줄 메모
  assert.equal(addAnnexMemo(s, '오늘 노을빛이 유난히 따뜻했다.').ok, true);
  assert.ok(annexViewData(s).memories.some(m=>m.text.includes('노을빛')));

  // 별채 장면 RP 이어가기: 탑 안 차단, 0층 성공 + 문맥 1줄
  s.place='tower5';
  assert.throws(() => startAnnexScene(s), /탑 안에서는/);
  s.place='tower0';
  const sc=startAnnexScene(s);
  assert.equal(sc.ok, true);
  assert.match(sc.declaration, /사현서/);
  assert.ok(annexPromptContext(s)?.note.includes('차 마시며 쉬기'));
  validateRecord(s);
});

test('5슬롯 단계 해금 · 주방 요리 탁자 배치 · 꾸미기 모드 핀 · 다중 연인 전환', () => {
  const s=makeState({lovers:[
    {name:'사현서', stage:'연인', score:72, day:1},
    {name:'편도아', stage:'부부', score:96, day:1},
  ]});
  assert.equal(ANNEX_SLOTS.length, 5);
  assert.equal(ANNEX_PROPS.length, 12);

  // 부부(rank 3)인 편도아가 기본 선택되며 5슬롯 모두 개방
  assert.equal(annexViewData(s).partner.name, '편도아');
  const doaHtml=annexView(s, {slot:'table', decorMode:true});
  assert.match(doaHtml, /annex-name-bubble[\s\S]*?>편도아<\/span>/);
  assert.equal((doaHtml.match(/class="annex-slot-pin/g) || []).length, 5);

  // 주방 요리를 둘만의 탁자에 직접 배치
  const cressTea=kitchenDishById.get('kitchen.cress-tea').itemIds[0];
  s.items[cressTea]=1;
  assert.equal(placeAnnexProp(s, 'table', cressTea).ok, true);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='table').itemId, cressTea);

  // 연인(rank 1)인 사현서로 전환하면 벽면(약혼자)/러그(부부) 슬롯은 단계 잠금
  assert.equal(selectAnnexPartner(s, '사현서').ok, true);
  assert.throws(() => placeAnnexProp(s, 'wall', 'sailport-frame'), /약혼자 단계/);
  assert.throws(() => placeAnnexProp(s, 'rug', 'yarn-basket'), /부부 단계/);
  assert.equal(placeAnnexProp(s, 'window', 'wildflower-vase').ok, true);
  assert.equal(placeAnnexProp(s, 'window', null).ok, true);
  validateRecord(s);
});

function clockState(date, time, place='gate') {
  const state={clock:{startDate:'2026-06-01',elapsedMinutes:0},place};
  correctWorldClock(state,{date,time});
  return state;
}

test('별채 자동 배경은 게임 시계의 아침·낮·저녁·밤 경계를 따른다', () => {
  const cases=[
    ['00:00','밤','night-rain'], ['04:59','밤','night-rain'],
    ['05:00','아침','morning'], ['08:59','아침','morning'],
    ['09:00','낮','morning'], ['16:59','낮','morning'],
    ['17:00','저녁','sunset'], ['20:59','저녁','sunset'],
    ['21:00','밤','night-rain'], ['23:59','밤','night-rain'],
  ];
  for (const [time,period,id] of cases) {
    // 실내 날씨로 비의 우선 적용을 제외하고 시간 경계를 검증한다.
    const state=clockState('2026-06-01',time);
    assert.equal(worldTime(state).period,period,time);
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,id,time);
    assert.equal(scene.file,`annex-${id}.png`,time);
    assert.equal(scene.isOverride,false,time);
  }
});

test('별채 자동 배경은 실제 날씨 객체의 비를 아침과 저녁에도 반영한다', () => {
  for (const [date,time] of [['2026-06-12','08:00'],['2026-07-03','18:00']]) {
    const state=clockState(date,time,'bellgate');
    assert.equal(worldWeather(state).id,'rain',`${date} ${time}: 비가 오는 고정 날짜`);
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,'night-rain');
    assert.equal(scene.file,'annex-night-rain.png');
    assert.equal(scene.isOverride,false);
  }
});

test('별채 수동 분위기는 자동 날씨보다 우선하고 자동 복귀 시 비를 다시 반영한다', () => {
  const state=clockState('2026-07-03','18:00','bellgate');
  assert.equal(worldWeather(state).id,'rain');
  state.tower={yard:{annex:initialAnnex()}};
  for (const mode of ['morning','sunset','night-rain']) {
    state.tower.yard.annex.timeOverride=mode;
    const scene=annexTimeOfDay(state);
    assert.equal(scene.id,mode);
    assert.equal(scene.isOverride,true);
  }
  state.tower.yard.annex.timeOverride=null;
  assert.equal(annexTimeOfDay(state).id,'night-rain');
  assert.equal(annexTimeOfDay(state).isOverride,false);
});
