import test from 'node:test';
import assert from 'node:assert/strict';
import {historyList,bindHistoryPages} from '../dist/ui/history-pages.js';
import {createGame} from '../dist/game/engine.js';
import {journalArchive,hydrateJournalExchange,bindJournalSearch} from '../dist/ui/scene-archive.js';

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


test('collapsed journal rows defer prose but opening and editing use the current complete record',()=>{
  const state=createGame({name:'기록 검증'});state.turn=1;
  const player={id:crypto.randomUUID(),turn:1,place:state.place,role:'player',text:'내가 한 질문'};
  const answer={id:crypto.randomUUID(),turn:1,place:state.place,role:'gm',text:'아직 펼치지 않은 답변 전체'};
  state.log=[player,answer];
  const before=JSON.stringify(state);
  const html=journalArchive(state,{lazy:true});
  assert.match(html,/data-journal-lazy/);
  assert.doesNotMatch(html,/아직 펼치지 않은 답변 전체|data-act="edit-log"|data-act="delete-turn-answer"/);
  assert.equal(JSON.stringify(state),before);
  state.log[1]={...answer,text:'수정된 답변 전체'};
  const body={outerHTML:''},archive={dataset:{journalSlot:state.id}};
  let lazy=true;
  const node={open:true,dataset:{exchange:'1'},hasAttribute:name=>name==='data-journal-lazy' && lazy,closest:()=>archive,querySelector:()=>body,removeAttribute:()=>{lazy=false;}};
  assert.equal(hydrateJournalExchange(node,state),true);
  assert.match(body.outerHTML.replace(/<[^>]*>/g,''),/수정된 답변 전체/);
  assert.match(body.outerHTML,/data-act="edit-log"/);
  assert.match(body.outerHTML,/data-act="delete-turn-answer"/);
  assert.equal(hydrateJournalExchange(node,state),false);
  assert.match(journalArchive(state,{lazy:true,editingLogId:answer.id}),/class="log-edit-form"/);
  lazy=true;archive.dataset.journalSlot='different-character';
  assert.equal(hydrateJournalExchange(node,state),false);
});

test('journal typing coalesces searches, waits for IME completion and cancels after reset',async()=>{
  const state=createGame({name:'기록 검증'});state.turn=1;
  state.log=[{id:'line',turn:1,place:state.place,role:'player',text:'마지막 문장'}];
  const listeners=new Map(),writes=[];
  const host={set innerHTML(value){writes.push(value);}};
  const archive={dataset:{journalSlot:state.id},querySelector:()=>host,hasAttribute:()=>true};
  const field={value:'마',isConnected:true,matches:()=>true,closest:()=>archive};
  const controls=bindJournalSearch({addEventListener:(name,fn)=>listeners.set(name,fn)},()=>state);
  listeners.get('input')({target:field});
  field.value='마지막';listeners.get('input')({target:field,isComposing:true});
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,0);
  field.value='마지막 문장';listeners.get('compositionend')({target:field});
  listeners.get('input')({target:field});
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,1);assert.match(writes[0],/검색 결과 1장면/);
  assert.equal(controls.options().query,'마지막 문장');assert.equal(controls.options().lazy,true);
  field.value='다음';listeners.get('input')({target:field});controls.reset();
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,1);assert.equal(controls.options().query,'');
});


test('journal mail search pages ten letters and hydrates a selected full letter without exposing drafts',async()=>{
  const state=createGame({name:'우편 검증'});
  state.field.mail={inbox:[],bodies:{},outbox:Array.from({length:25},(_,i)=>({id:'letter-'+i,to:'받는 사람',status:'sent',sentAt:null,
    fromPlace:state.place,text:'검색어 '+String(i)+' '+'.'.repeat(80)+' 펼친 편지의 마지막 문장 '+i}))};
  state.field.mail.outbox.push({id:'draft',status:'draft',to:'받는 사람',text:'검색어 비공개 초안'});
  const html=journalArchive(state,{query:'검색어',lazy:true});
  assert.equal((html.match(/data-mail-journal=/g)||[]).length,10);
  assert.match(html,/편지함 기록 25통/);assert.match(html,/data-act="journal-mail-more"/);
  assert.doesNotMatch(html,/펼친 편지의 마지막 문장|비공개 초안/);
  const writes=[],listeners=new Map(),field={value:'검색어'};
  const archive={dataset:{journalSlot:state.id},querySelector:()=>field,hasAttribute:()=>true};
  const controls=bindJournalSearch({addEventListener:(name,fn)=>listeners.set(name,fn)},()=>state);
  controls.search('검색어');
  const button={dataset:{act:'journal-mail-more',historyAuto:'true'},closest:()=>archive,
    insertAdjacentHTML:(_position,text)=>writes.push(text),remove:()=>{}};
  listeners.get('click')({target:{closest:()=>button}});
  assert.equal((writes[0].match(/data-mail-journal=/g)||[]).length,10);
  assert.match(writes[0],/data-mail-journal="letter-10"/);assert.doesNotMatch(writes[0],/data-mail-journal="letter-0"/);
  assert.equal(controls.options().mailVisible,20);
  const body={outerHTML:''};let lazy=true;
  const node={open:true,dataset:{mailJournal:'letter-15',journalMailQuery:'검색어'},closest:()=>archive,
    hasAttribute:name=>name==='data-journal-mail-lazy' && lazy,querySelector:()=>body,removeAttribute:()=>{lazy=false;}};
  assert.equal(hydrateJournalExchange(node,state),true);
  assert.match(body.outerHTML,/펼친 편지의 마지막 문장 15/);
  await Promise.resolve();
});


test('pending and new journal searches cannot replace an unsaved inline edit',async()=>{
  const state=createGame({name:'초안 검증'});state.turn=1;
  const id=crypto.randomUUID();
  state.log=[{id,turn:1,place:state.place,role:'player',text:'원래 문장'}];
  let editing=null,draft='아직 저장하지 않은 수정 초안';
  const listeners=new Map(),writes=[];
  const host={set innerHTML(value){writes.push(value);draft='덮어쓴 초안';}};
  const field={value:'원래',isConnected:true,matches:()=>true,closest:()=>archive};
  const archive={dataset:{journalSlot:state.id},querySelector:selector=>selector==='[data-journal-search]' ? field : host,
    querySelectorAll:()=>[],hasAttribute:()=>true};
  const controls=bindJournalSearch({addEventListener:(name,fn)=>listeners.set(name,fn)},()=>state,()=>editing);
  listeners.get('input')({target:field});
  // Editing can start after input but before the debounce callback executes.
  editing=id;
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,0);assert.equal(draft,'아직 저장하지 않은 수정 초안');
  assert.equal(field.value,'');assert.equal(controls.options().query,'');
  const html=journalArchive(state,{...controls.options(),editingLogId:id});
  assert.match(html,/<input[^>]*data-journal-search[^>]* disabled/);
  field.value='편집 중 검색';listeners.get('input')({target:field});
  controls.search('외부 출처 링크');
  assert.equal(field.value,'');assert.equal(controls.options().query,'');
  listeners.get('journal-refresh')({target:archive});
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,0);assert.equal(draft,'아직 저장하지 않은 수정 초안');
  editing=null;field.value='원래';listeners.get('input')({target:field});
  await new Promise(resolve=>setTimeout(resolve,170));
  assert.equal(writes.length,1);assert.equal(controls.options().query,'원래');
  assert.doesNotMatch(journalArchive(state,{...controls.options()}),/<input[^>]*data-journal-search[^>]* disabled/);
});
