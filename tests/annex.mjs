import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {catSignFloors} from '../dist/game/cats.js';
import {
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
  startAnnexScene,
} from '../dist/game/annex.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {annexView} from '../dist/ui/yard-annex.js';

const DAY_MIN = 24 * 60;

function makeState({cleared=22, lovers=[]}={}) {
  const state=createGame({name:'별채 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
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

test('미해금 상태에는 별채 탭 자체가 숨겨진다(잠김 탭 없음)', () => {
  const s=makeState({lovers:[]});
  assert.equal(annexOpen(s), false);
  assert.equal(annexBadgeCount(s), 0);
  const html=backyardWindowView(s, {tab:'cats'});
  assert.doesNotMatch(html, /data-id="annex"/);
  assert.doesNotMatch(html, />별채</);
  // 강제로 tab:'annex'를 넘겨도 고양이 방으로 안전하게 폴백
  const fallback=backyardWindowView(s, {tab:'annex'});
  assert.doesNotMatch(fallback, /yard-annex/);
  validateRecord(s);
});

test('연인 · 약혼자 · 부부 관계가 있으면 별채가 열리고 8번째 탭이 표시된다', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'연인', score:75, day:1}]});
  assert.equal(annexOpen(s), true);
  assert.equal(annexBadgeCount(s), 1);

  const html=backyardWindowView(s, {tab:'annex'});
  assert.match(html, /data-id="annex"[^>]*>별채/);
  assert.match(html, /yard-annex/);
  // 사용자 확정: 얼굴 썸네일 없이 이름과 배지만 표시
  assert.doesNotMatch(html, /portraits-cutout/);
  assert.match(html, /annex-partner-name">사현서<\/strong>/);
  assert.match(html, /♥ 연인/);
  assert.match(html, /D\+1/);
  // 1×(24×24px) 소품 배치
  assert.match(html, /annex-decor\/glow-vase\.png" width="24" height="24"/);
  validateRecord(s);
});

test('오늘의 별채 일상(하루 1회 +2, 0턴) · 기억 서랍 · 메모 · 장면 문맥 1줄', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}]});
  const scoreBefore=characterAffinities(s).get('사현서').score;
  const turnBefore=s.turn;
  const minBefore=s.clock.elapsedMinutes;

  const r=doAnnexRoutine(s, 'tea');
  assert.equal(r.ok, true);
  assert.equal(s.turn, turnBefore);
  assert.equal(s.clock.elapsedMinutes, minBefore);
  assert.equal(characterAffinities(s).get('사현서').score, scoreBefore + 2);
  assert.equal(annexBadgeCount(s), 0);

  // 같은 날 중복 일상 차단
  assert.throws(() => doAnnexRoutine(s, 'hearth'), /이미 마쳤어/);

  // 기억 서랍 한 줄 메모 추가
  assert.equal(addAnnexMemo(s, '오늘 노을빛이 유난히 따뜻했다.').ok, true);
  assert.ok(annexViewData(s).memories.some(m=>m.text.includes('노을빛')));

  // 별채 장면 열기: 0층에서만 가능, 문맥 1줄 반환
  s.place='tower5';
  assert.throws(() => startAnnexScene(s), /탑 안에서는/);
  s.place='tower0';
  const sc=startAnnexScene(s);
  assert.equal(sc.ok, true);
  assert.match(sc.declaration, /사현서/);
  assert.ok(annexPromptContext(s)?.note.includes('뒤뜰 별채'));
  validateRecord(s);
});

test('꾸미기 5슬롯 배치 · 이동 · 비우기 · 소품 해금 및 연인 전환', () => {
  const s=makeState({lovers:[
    {name:'사현서', stage:'연인', score:72, day:1},
    {name:'편도아', stage:'부부', score:96, day:1},
  ]});
  assert.equal(ANNEX_SLOTS.length, 5);
  assert.equal(ANNEX_PROPS.length, 12);

  // 부부인 편도아가 기본 우선 선택됨, 사현서로 전환 가능
  assert.equal(annexViewData(s).partner.name, '편도아');
  // 스프라이트 없는 연인은 얼굴 없이 픽셀 이름 말풍선으로 표시
  const doaHtml=annexView(s, {sub:'today'});
  assert.match(doaHtml, /annex-name-bubble[\s\S]*?>편도아<\/span>/);
  assert.doesNotMatch(doaHtml, /portraits-cutout/);

  assert.equal(selectAnnexPartner(s, '사현서').ok, true);
  assert.equal(annexViewData(s).partner.name, '사현서');

  // 소품 배치 · 이동 · 비우기 (0턴)
  assert.equal(placeAnnexProp(s, 'wall', 'sailport-frame').ok, true);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='wall').propId, 'sailport-frame');
  // 같은 소품을 다른 슬롯으로 옮기면 원래 자리는 비워짐
  assert.equal(placeAnnexProp(s, 'shelf', 'sailport-frame').ok, true);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='wall').propId, null);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='shelf').propId, 'sailport-frame');
  // 비우기
  assert.equal(placeAnnexProp(s, 'shelf', null).ok, true);
  assert.equal(annexViewData(s).slots.find(sl=>sl.id==='shelf').propId, null);

  // 꾸미기 모드 렌더링 확인 (핀 5개)
  const decorHtml=annexView(s, {sub:'decor', slot:'wall', decorMode:true});
  assert.equal((decorHtml.match(/class="annex-slot-pin/g) || []).length, 5);

  // 시간대 맵 전환 확인
  s.clock={...s.clock, elapsedMinutes:10 * 60};
  const morning=annexTimeOfDay(s);
  assert.ok(['morning','sunset','night-rain'].includes(morning.id));
  s.clock={...s.clock, elapsedMinutes:s.clock.elapsedMinutes + DAY_MIN};
  validateRecord(s);
});
