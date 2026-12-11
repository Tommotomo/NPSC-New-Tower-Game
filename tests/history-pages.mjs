import test from 'node:test';
import assert from 'node:assert/strict';
import {historyList,bindHistoryPages} from '../dist/ui/history-pages.js';
import {createGame} from '../dist/game/engine.js';
import {journalArchive} from '../dist/ui/scene-archive.js';

test('history starts at ten, appends ten without replacing previous rows and resets for another character',()=>{
  const items=Array.from({length:32},(_,i)=>({id:i,text:'기록 '+i})),saved=structuredClone(items);
  const render=item=>`<p>${item.text}</p>`;
  const html=historyList('test','one',items,render);
  assert.equal((html.match(/<p>/g)||[]).length,10);
  const listeners=new Map();bindHistoryPages({addEventListener:(type,fn)=>listeners.set(type,fn)});
  const appended=[];
  const rows={insertAdjacentHTML:(where,text)=>appended.push(text),children:[]};
  const host={querySelector:()=>rows};
  const button={dataset:{historyKey:'test',historyAuto:'true'},closest:()=>host};
  listeners.get('click')({target:{closest:()=>button}});
  assert.equal((appended[0].match(/<p>/g)||[]).length,10);
  assert.ok(appended[0].includes('기록 10') && !appended[0].includes('기록 0<'));
  assert.equal((historyList('test','one',items,render).match(/<p>/g)||[]).length,20);
  assert.equal((historyList('test','two',items,render).match(/<p>/g)||[]).length,10);
  assert.deepEqual(items,saved);
});

test('journal displays ten scenes while search and source-turn links still reach all saved history',()=>{
  const state=createGame({name:'기록 검증'});
  state.log=[];state.turn=40;
  for(let turn=1;turn<=40;turn++)state.log.push({id:'line-'+turn,turn,place:state.place,role:'player',text:`장면 ${turn} ${turn===2 ? '오래된 보물문장' : ''}`});
  const before=JSON.stringify(state);
  const initial=journalArchive(state);
  assert.equal((initial.match(/data-exchange=/g)||[]).length,10);
  assert.match(initial,/전체 40장면/);
  assert.match(journalArchive(state,{query:'오래된 보물문장'}),/data-exchange="2"/);
  assert.match(journalArchive(state,{query:'2턴'}),/data-exchange="2"/);
  assert.equal((journalArchive(state,{visible:20}).match(/data-exchange=/g)||[]).length,20);
  assert.equal(JSON.stringify(state),before);
});
