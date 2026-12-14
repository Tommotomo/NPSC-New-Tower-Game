import assert from 'node:assert/strict';
import test from 'node:test';
import {createModelClient} from '../dist/game/model-client.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {createReplyTiming} from '../dist/game/reply-timing.js';
import {requestHistorySection} from '../dist/ui/request-history.js';
import {applyResponseSchema,applyPlainFormat,decodeResponseText,resetStructuredOutputModes,
  sceneResponseSchema,validateStructuredScene} from '../dist/game/scene-schema.js';
import {generateModelScene} from '../server/providers.js';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';

const provider='anthropic',model='claude-opus-4-6',key='unused-fixture-key';
const prompt=JSON.stringify({rpFocus:true}),system='문장과 문단을 유지한다.';
const schema=sceneResponseSchema(prompt);
const prose='깊은 숲에서 바람이 불었다.\n나뭇잎이 흔들렸다. 🍃';
const wire={version:1,scene:[{speaker:'',text:prose},{speaker:'누리',text:'여기야.'}]};
const canonical={version:1,scene:[{gm:prose},wire.scene[1]],updates:[],partyEvents:[],questUpdates:[],
  itemUpdates:[],coinUpdates:[],discoveries:[],travel:null};

function memory(){
  const items=new Map();
  return {getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v)};
}
function sse(packets) {
  return new Response(packets.map(p=>'data: '+JSON.stringify(p)+'\n\n').join(''),{headers:{'content-type':'text/event-stream'}});
}
async function direct(fetcher,selected={provider,model}){
  resetStructuredOutputModes();
  const storage=memory(), history=createModelRequestHistory({storage:()=>storage});
  let calls=0;
  const client=createModelClient({localFallback:true,history,storage,fetch:async(url,options)=>{
    if(url==='/api/game-model/settings')return Response.json({},{status:404});
    const body=JSON.parse(options.body);
    assert.equal(body.model,selected.model);
    assert.equal(body.max_tokens,4096);
    assert.equal(body.output_config?.effort,undefined);
    assert.equal(body.thinking,undefined);
    return fetcher(body,++calls);
  }});
  await client.getSettings();
  await client.saveSettings({...selected,key});
  return {client,history,read:()=>createModelRequestHistory({storage:()=>storage}).list()[0],calls:()=>calls};
}

test('Opus keeps the prose intact and makes only empty change fields optional',()=>{
  for(const id of [model,'claude-opus-4-5-20251101','claude-3-opus-20240229','claude-opus-5-5']){
    const body=applyResponseSchema({model:id,system,output_config:{effort:'high'}},provider,schema);
    assert.equal(body.output_config.effort,'high');
    assert.ok(body.system.startsWith(system));
    assert.deepEqual(body.output_config.format.schema.required,['version','scene']);
    assert.deepEqual(JSON.parse(decodeResponseText(JSON.stringify(wire),provider,schema,'schema',id)),canonical);
    assert.equal(schema.required.length,9);
    const regular=sceneResponseSchema('{}');
    const normal=applyResponseSchema({model:id,system},provider,regular).output_config.format.schema;
    assert.deepEqual(normal.required,['version','scene','choices']);
    assert.throws(()=>decodeResponseText(JSON.stringify(wire),provider,regular,'schema',id),/형식/);
    const opening=sceneResponseSchema('{"responseKind":"opening"}');
    const first=applyResponseSchema({model:id,system},provider,opening);
    assert.deepEqual(first.output_config.format.schema.required,['title','scene','choices']);
    assert.doesNotMatch(first.system,/장면 출력/);
  }
  const other=applyResponseSchema({model:'claude-sonnet-4-6',system},provider,schema);
  assert.deepEqual(other.output_config.format.schema.required,schema.required);
  assert.throws(()=>decodeResponseText(JSON.stringify(wire),provider,schema,'schema','claude-sonnet-4-6'),/형식/);
  for (const bad of [{...wire,updates:[{field:'hp'}]},{...wire,travel:null},{...wire,extra:true},{version:1},{version:1,scene:[]}]){
    assert.throws(()=>decodeResponseText(JSON.stringify(bad),provider,schema,'schema',model),/형식/);
  }
});

test('Opus browser and Worker accept the same sparse change, with no automatic generation retry',async()=>{
  resetStructuredOutputModes();
  const change={action:'gain',amount:2,reason:'',evidence:'일행은 동화 두 닢을 받았다.'};
  const text=JSON.stringify({...wire,scene:[...wire.scene,{speaker:'',text:change.evidence}],coinUpdates:[change]});
  const expected={...canonical,scene:[...canonical.scene,{gm:change.evidence}],coinUpdates:[change]};
  const {client,calls,read}=await direct(()=>Response.json({content:[{type:'text',text}],stop_reason:'end_turn'}));
  const answer=await client.generate({system,prompt});
  const hosted=await generateModelScene({provider,model,key,system,prompt},async(_url,opts)=>{
    const body=JSON.parse(opts.body);
    assert.equal(body.max_tokens,4096);
    assert.equal(body.output_config.effort,undefined);
    assert.deepEqual(body.output_config.format.schema.required,['version','scene']);
    return sse([{type:'content_block_delta',delta:{type:'text_delta',text}},{type:'message_delta',delta:{stop_reason:'end_turn'}}]);
  });
  assert.deepEqual(JSON.parse(answer.text),expected);
  assert.equal(validateStructuredScene(JSON.parse(hosted.text)),true);
  assert.deepEqual(JSON.parse(hosted.text),expected);
  assert.equal(calls(),1);
  assert.equal(read().stopReason,'end_turn');
  assert.equal(read().firstSceneMs,undefined);
});

test('Opus schema rejection uses compact plain JSON, preserves nested changes, and never shortens the narrative',async()=>{
  const coin={action:'gain',amount:3,evidence:'동화 세 닢을 받았다.'};
  const sparse={version:1,scene:[...canonical.scene,{gm:coin.evidence}],coinUpdates:[coin]};
  const {client,read,calls}=await direct((body,n)=>{
    if (n===1) return Response.json({error:{message:'Schema is too complex for compilation.'}},{status:400});
    assert.equal(body.output_config,undefined);
    const instructions=body.system.map(block=>block.text).join('\n');
    assert.match(instructions,/변경이 없는 .* 키는 생략/);
    assert.doesNotMatch(instructions,/모든 키를 쓰고/);
    return Response.json({content:[{type:'text',text:JSON.stringify(sparse)}],stop_reason:'end_turn'});
  });
  const answer=JSON.parse((await client.generate({system,prompt})).text);
  assert.deepEqual(answer,{...canonical,scene:sparse.scene,coinUpdates:[{...coin,reason:null}]});
  assert.equal(read().plainFormat,true);
  assert.equal(read().schemaRetried,true);
  assert.match(requestHistorySection([read()]),/스키마 거절 후 재요청/);
  await client.generate({system,prompt});
  assert.equal(read().schemaRetried,false);
  assert.equal(calls(),3);
  assert.throws(()=>decodeResponseText('{"version":1}',provider,schema,'plain',model),/형식/);
  const plain=applyPlainFormat({model:'claude-sonnet-4-6',system},provider,schema);
  assert.match(plain.system,/모든 키를 쓰고/);
  const routed=applyPlainFormat({model:'anthropic/claude-opus-4.6',messages:[{role:'system',content:system}]},'openrouter',schema);
  assert.match(routed.messages[0].content,/변경이 없는 .* 키는 생략/);
});

test('first data and first readable sentence start are distinct, survive reload and exclude setup and usage frames',async()=>{
  let clock=0;
  const timing=createReplyTiming({now:()=>clock});
  const storage=memory(),history=createModelRequestHistory({storage:()=>storage});
  const client=createModelClient({history,fetch:async url=>{
    if(url.endsWith('settings'))return Response.json({provider,model,configuredProviders:[provider]});
    const frames=[
      [120,null],
      [300,{type:'telemetry',telemetry:{phase:'sent',provider,model,system,prompt,maxOutput:4096}}],
      [400,{type:'telemetry',telemetry:{phase:'usage',usage:{input:4000,output:1}}}],
      [900,{type:'delta',text:'{"version":1,"scene":[{"speaker":"누리","text":"'}],
      [1250,{type:'delta',text:'\\uC5'}],
      [1500,{type:'delta',text:'EC기'}],
      [2000,{type:'delta',text:'야."}]}'}],
      [3800,{text:JSON.stringify(canonical),provider,model}],
    ];
    return new Response(new ReadableStream({pull(controller){
      if (!frames.length) { controller.close(); return; }
      const [ms,data]=frames.shift(); clock=1000+ms;
      controller.enqueue(new TextEncoder().encode(data?JSON.stringify(data)+'\n':'\n'));
    }},{highWaterMark:0}),{headers:{'content-type':'application/x-ndjson'}});
  }});
  await client.getSettings();
  clock=1000;
  const deltas=[];
  await timing.measure('model',()=>client.generate({system,prompt},{timing,onDelta:t=>deltas.push(t)}));
  timing.finish();
  const row=createModelRequestHistory({storage:()=>storage}).list()[0];
  assert.equal(deltas.length,4);
  assert.equal(row.firstDeltaMs,900);
  assert.equal(row.firstSceneMs,1500);
  assert.equal(row.timing.phases.model,3800);
  assert.equal(row.timing.totalMs,4800);
  assert.equal(row.streaming,true);
  assert.match(requestHistorySection([row]),/첫 응답 0.9초 · 첫 본문 1.5초/);
  assert.doesNotMatch(JSON.stringify(row),/여기야|누리|나뭇잎/);
});

test('stream and JSON distinguish max_tokens from malformed JSON or a normal finish exactly at the cap',async()=>{
  for (const stream of [false,true]) for(const reason of ['max_tokens','end_turn','bad-json']){
    const stop=reason==='bad-json'?'end_turn':reason;
    const text=reason==='end_turn' ? JSON.stringify(wire) : '{"version":1,"scene":[{"speaker":"","text":"첫 줄';
    const usage={input_tokens:18000,output_tokens:4096};
    const {client,read,calls}=await direct(body=>{
      assert.equal(!!body.stream,stream);
      return stream ? sse([
        {type:'message_start',message:{usage:{input_tokens:18000,output_tokens:1}}},
        {type:'content_block_delta',delta:{type:'text_delta',text}},
        {type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:4096}},
      ]) : Response.json({content:[{type:'text',text}],usage,stop_reason:stop});
    });
    const operation=client.generate({system,prompt},stream?{onDelta:()=>{}}:{});
    if(reason==='end_turn')await operation;
    else await assert.rejects(operation,{code:reason==='max_tokens' ? 'output_truncated':'incomplete_scene'});
    const row=read(),html=requestHistorySection([row]);
    assert.equal(row.usage.output,4096);
    assert.equal(row.stopReason,stop);
    assert.equal(row.status,reason==='end_turn'?'received':'failed');
    assert.equal(calls(),1);
    assert.equal(row.firstSceneMs!=null,stream);
    if(reason==='max_tokens'){
      assert.match(html,/출력 한도로 중단/);
      assert.match(html,/출력 토큰 한도에 도달/);
    }else assert.doesNotMatch(html,/출력 한도로 중단/);
    assert.doesNotMatch(html,/실패 이유가 기록되지 않았어/);
  }
});

test('a buffered reply is not mistaken for a live first token, unknown stop strings never enter history',async()=>{
  const {client,read}=await direct(()=>Response.json({content:[{type:'text',text:JSON.stringify(wire)}],stop_reason:'end_turn'}));
  await client.generate({system,prompt},{onDelta:()=>{}});
  assert.equal(read().buffered,true);
  assert.equal(read().firstDeltaMs,undefined);
  assert.equal(read().firstSceneMs,undefined);
  const blocked=await direct(()=>Response.json({content:[],stop_reason:'private-reason-999',stop_sequence:'private-999'}));
  await assert.rejects(blocked.client.generate({system,prompt}),{code:'incomplete_scene'});
  assert.doesNotMatch(JSON.stringify(blocked.read()),/private-|unused-fixture-key/);
  assert.doesNotMatch(requestHistorySection([{...read(),stopReason:'<script>private-999'}]),/private-999/);
});

test('a real RP turn keeps 8 paragraphs unchanged, does not commit its preview and applies travel only once',async()=>{
  const evidence='단비와 남라온은 푸른 돛이 나부끼는 돛나루에 도착했다.';
  const scene=Array.from({length:8},(_,i)=>({gm:evidence.slice(0,i===0?evidence.length:0)
    +('길가의 나무 사이로 비친 오후의 햇살이 돌계단을 금빛으로 물들였다. ').repeat(3)}));
  const travel={destination:'sailport',evidence};
  const length=scene.reduce((n,p)=>n+p.gm.length,0);
  assert.ok(length>=800 && length<=1500);
  for(const fallback of [false,true]){
    const state=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
    state.ui.replyMode='ai';
    state.ui.rpFocus=true;
    advanceScene(state,{kind:'act',text:'우리 바닷바람 좀 쐬러 가 볼까?',expectedTurn:state.turn},true);
    const id=state.pendingReply.id,request=buildSceneRequest(state,id);
    assert.match(request.system,/800~1,500자, 6~10문단/);
    const original=JSON.stringify(state);
    const payload=fallback ? {version:1,scene,travel} :
      {version:1,scene:scene.map(({gm})=>({speaker:'',text:gm})),travel:[travel]};
    const text=JSON.stringify(payload);
    const {client,calls}=await direct((body,n)=>{
      assert.equal(body.messages[0].content,request.prompt);
      assert.equal(body.stream,true);
      if(fallback && n===1)return Response.json({error:{code:'schema_too_complex'}},{status:400});
      return sse([
        {type:'content_block_delta',delta:{type:'text_delta',text:text.slice(0,110)}},
        {type:'content_block_delta',delta:{type:'text_delta',text:text.slice(110)}},
        {type:'message_delta',delta:{stop_reason:'end_turn'}},
      ]);
    });
    const snapshots=[];
    const result=await client.generate(request,{onDelta:()=>snapshots.push(JSON.stringify(state))});
    assert.deepEqual(snapshots,[original,original]);
    assert.deepEqual(JSON.parse(result.text).scene,scene);
    assert.equal(state.place,'bellgate');
    finishScene(state,id,result);
    assert.equal(state.turn,1);
    assert.equal(state.place,'sailport');
    assert.equal(state.log.filter(e=>e.rpFastTravel).length,1);
    assert.equal(calls(),fallback?2:1);
    validateRecord(state);
  }
});

test('the hosted path keeps an explicit length stop even without final usage',async()=>{
  const history=createModelRequestHistory({storage:()=>null});
  const client=createModelClient({history,fetch:async url=>{
    if(url.endsWith('settings'))return Response.json({provider,model,configuredProviders:[provider]});
    const frames=[];
    try{
      await generateModelScene({provider,model,key,system,prompt,
        onTelemetry:telemetry=>frames.push({type:'telemetry',telemetry}),
        onDelta:text=>frames.push({type:'delta',text})},
        async()=>sse([
          {type:'content_block_delta',delta:{type:'text_delta',text:'{"scene":[{"speaker":"","text":"시작'}},
          {type:'message_delta',delta:{stop_reason:'max_tokens'}},
        ]));
    }catch(error){
      frames.push({error:error.message,code:error.code,status:error.status,telemetry:error.telemetry});
    }
    return new Response(frames.map(f=>JSON.stringify(f)+'\n').join(''),{headers:{'content-type':'application/x-ndjson'}});
  }});
  await client.getSettings();
  await assert.rejects(client.generate({system,prompt},{onDelta:()=>{}}),{code:'output_truncated'});
  const row=history.list()[0];
  assert.equal(row.usage,null);
  assert.equal(row.stopReason,'max_tokens');
  assert.equal(row.failureCode,'output_truncated');
  assert.ok(row.firstSceneMs>=0);
});
