import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {ANNEX_ENABLED,annexBadgeCount,annexOpen,annexPromptContext,annexTimeOfDay} from '../dist/game/annex.js';
import {correctWorldClock,worldTime,worldWeather} from '../dist/game/world-clock.js';
import {initialAnnex} from '../dist/game/annex-data.js';
import {backyardWindowView} from '../dist/ui/yard.js';

function makeState({cleared=22, lovers=[]}={}) {
  const state=createGame({name:'별채 비활성화 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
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
  state.id='annex-disabled-slot';
  state.tower.cats.signs=catSignFloors(state.id);
  lovers.forEach(({name, stage='연인', score=75, day=1}, idx)=>{
    state.log.push({
      id:`love-${idx}`, role:'system', place:'bellgate', turn:0,
      text:`${name}과(와) ${stage} 사이가 되었다.`,
      giftAction:{person:name, points:score, bypassDailyCap:true, relationSet:stage, day},
    });
  });
  validateRecord(state);
  return state;
}

test('별채가 비활성화(ANNEX_ENABLED=false)되어 있으면 연인이 있어도 탭과 배지가 완전히 숨겨진다', () => {
  assert.equal(ANNEX_ENABLED, false);
  const s=makeState({lovers:[{name:'사현서', stage:'약혼자', score:85, day:1}]});
  assert.equal(annexOpen(s), false);
  assert.equal(annexBadgeCount(s), 0);
  assert.equal(annexPromptContext(s), null);

  const html=backyardWindowView(s, {tab:'cats'});
  assert.doesNotMatch(html, /data-id="annex"/);
  assert.doesNotMatch(html, />별채</);

  // 강제로 tab:'annex'를 열어도 고양이 방으로 안전하게 폴백한다
  const fallback=backyardWindowView(s, {tab:'annex'});
  assert.doesNotMatch(fallback, /yard-annex/);

  // 기존에 저장된 tower.yard.annex 데이터도 저장 형식 검증을 정상 통과한다
  s.tower.yard.annex=initialAnnex();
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
