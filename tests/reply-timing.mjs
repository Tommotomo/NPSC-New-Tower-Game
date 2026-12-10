import test from 'node:test';
import assert from 'node:assert/strict';
import {createReplyTiming,cleanReplyTiming} from '../dist/game/reply-timing.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {createModelClient} from '../dist/game/model-client.js';
import {requestHistorySection} from '../dist/ui/request-history.js';

test('timings include preparation and saves after the model, survive reload and render independently of token counts',async()=>{
  let clock=0;const timing=createReplyTiming({now:()=>clock});
  const saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
  const history=createModelRequestHistory({storage:()=>storage});
  const selection={provider:'openai',model:'test',configuredProviders:['openai']};
  const client=createModelClient({history,fetch:async url=>{
    if(url.endsWith('settings'))return Response.json(selection);
    clock+=20000;return Response.json({text:'응답',provider:'openai',model:'test'});
  }});
  await client.getSettings();
  timing.measure('prepare',()=>clock+=300);
  await timing.measure('saveBefore',async()=>{clock+=700;timing.transfer('saveBefore',1024);});
  await timing.measure('model',()=>client.generate({system:'규칙',prompt:'내용'},{timing,context:{turn:1}}));
  assert.equal(history.list()[0].status,'received');assert.equal(history.list()[0].timing.complete,false);
  await timing.measure('saveAfter',async()=>{clock+=500;timing.transfer('saveAfter',2048);});
  timing.measure('render',()=>clock+=100);timing.finish('shown');
  const row=createModelRequestHistory({storage:()=>storage}).list()[0];
  assert.equal(row.timing.totalMs,21600);assert.equal(row.timing.phases.model,20000);
  assert.equal(row.timing.phases.saveAfter,500);assert.equal(row.timing.complete,true);
  const html=requestHistorySection([row]);
  assert.match(html,/화면 표시까지 21.6초/);assert.match(html,/저장 전송량 3 KB/);assert.match(html,/답변 저장/);
  clock+=100;timing.finish('failed');assert.equal(timing.snapshot().outcome,'shown');
});

test('rejected and interrupted measurements remain honest, and arbitrary fields never persist',async()=>{
  let clock=0;const timing=createReplyTiming({now:()=>clock});
  await assert.rejects(timing.measure('model',async()=>{clock+=250;throw Error('failed');}));
  timing.finish('failed');assert.equal(timing.snapshot().phases.model,250);
  assert.deepEqual(cleanReplyTiming({totalMs:5,phases:{model:4,password:'secret',saveAfter:-1},transfers:{saveAfter:42},complete:true,outcome:'secret'}),
    {totalMs:5,phases:{model:4},transfers:{saveAfter:42},complete:true,outcome:''});
  assert.equal(cleanReplyTiming({totalMs:NaN}),null);
});
