import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {catSignFloors} from '../dist/game/cats.js';
import {ANNEX_ENABLED,annexBadgeCount,annexOpen,annexPromptContext} from '../dist/game/annex.js';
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
