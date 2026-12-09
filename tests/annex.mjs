import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {kitchenDishById} from '../dist/game/kitchen-data.js';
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
  setAnnexTimeOverride,
  startAnnexScene,
} from '../dist/game/annex.js';
import {backyardWindowView} from '../dist/ui/yard.js';
import {annexView} from '../dist/ui/yard-annex.js';

function makeState({cleared=22, lovers=[]}={}) {
  const state=createGame({name:'별채 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:80,maxHp:100,mp:30,maxMp:40}}});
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
  const fallback=backyardWindowView(s, {tab:'annex'});
  assert.doesNotMatch(fallback, /yard-annex/);
  validateRecord(s);
});

test('B안 시안 구성: 양피지 카드 · 한마디 대사 · 3택 일상 · 연대기 3단계 · 꾸미기 서랍 · 얼굴 썸네일 없음', () => {
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:82, day:1}]});
  assert.equal(annexOpen(s), true);

  const html=backyardWindowView(s, {tab:'annex'});
  assert.match(html, /data-id="annex"[^>]*>별채.*♥ 약혼자/);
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
