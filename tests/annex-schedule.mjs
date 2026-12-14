import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {adventureDay,worldTime,worldWeather,correctWorldClock} from '../dist/game/world-clock.js';
import {annexDiarySchedule,annexWritingTime} from '../dist/game/annex-time.js';
import {ANNEX_VOICE_PROFILES} from '../dist/game/annex-voice.js';
import {validAnnex} from '../dist/game/annex-data.js';
import {annexViewData,archiveAnnexDiary,claimAnnexNote,saveAnnexDiaryReply,saveAnnexAiVoice,setAnnexTimeOverride} from '../dist/game/annex.js';
import {dueAnnexDiaries,prepareAnnexDiaryRequest,stageAnnexDiaries} from '../dist/game/annex-diary.js';
import {createDiaryWriter} from '../dist/ui/residence-actions.js';
import {residenceDiaryView} from '../dist/ui/residence-diary.js';
import {setImmediate as flush} from 'node:timers/promises';
import {advanceScene,finishScene,needsSceneModel} from '../dist/game/reply-turn.js';

function home(mate,hour,minute=0) {
  const s=createGame({name:'이서연',homeCity:'bellgate'});
  const floors=Array.from({length:24},(_,n)=>n);
  s.place='tower0';
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
  s.clock.elapsedMinutes=40*1440+(hour-8)*60+minute;
  if (mate) s.tower.yard.home={mate,solo:false};
  return s;
}

const text='책장을 넘기다 지난번에 같이 꽂아 둔 꽃잎을 찾았어요. 그날 웃으시던 얼굴이 떠올랐어요.';
const letter=(signature,body=text)=>({text:JSON.stringify({version:1,signature,gist:'꽃잎 한 장',paragraphs:[body]})});
function harness(s,{respond,selectModel,update,getStore}={}) {
  const requests=[],events=[];
  const writer=createDiaryWriter({
    read:()=>s,getStore,
    update:update ?? (async change=>{
      const next=structuredClone(s);
      if (change(next)?.skipSave) return false;
      Object.assign(s,next);
      return true;
    }),
    client:{letter:async(input,options)=>{
      const payload=JSON.parse(input.prompt);
      requests.push({...input,payload});
      return respond ? respond(payload,options) : letter(payload.speaker.name);
    }},
    selectModel:selectModel ?? (()=>({ready:true,targetProvider:'test',targetModel:'diary'})),
    onWriting:key=>events.push(key),onFallback:()=>events.push('fallback'),
  });
  return {writer,requests,events};
}

test('/관계로 확정한 연인의 일기는 플레이어 전용 존대 규칙과 고정 시각을 동시에 지킨다',async()=>{
  const s=home('연혜성',6,59);
  s.player.sheet.relationships='[사현서]\n플레이어에게만 반말을 사용하지 않는다.';
  s.ui.rpFocus=true;
  advanceScene(s,{kind:'act',text:'/관계 사현서 연인',expectedTurn:s.turn},true);
  assert.equal(needsSceneModel(s,s.pendingReply.id),false);
  finishScene(s,s.pendingReply.id);
  assert.equal(annexViewData(s).companion.name,'사현서');
  assert.equal(worldTime(s).time,'06:59');
  const {writer,requests}=harness(s,{respond:()=>letter('사현서','오늘 하루는 어땠어? 잘 지냈어?')});
  await writer.tick();
  assert.equal(requests.length,0);
  const before=structuredClone(s);
  s.clock.elapsedMinutes++;
  await writer.tick(before);
  assert.equal(requests.length,1);
  const {speaker,today}=requests[0].payload;
  assert.equal(speaker.name,'사현서');
  assert.equal(speaker.relationship,'연인');
  assert.match(speaker.speech,/존댓말만/);
  assert.equal(today.time,'아침 07:00');
  const loaded=restoreRecord(structuredClone(s));
  const entry=annexViewData(loaded).diary[0];
  assert.equal(entry.fromAi,false);
  assert.match(entry.text,/요[.!]$/u);
  assert.doesNotMatch(entry.text,/지냈어|어땠어/);
  validateRecord(loaded);
});

test('생활 습관에 따라 시각이 고정되고 조명·날짜·저장 슬롯에 영향을 받지 않는다',()=>{
  const times=new Set();
  for (const name of Object.keys(ANNEX_VOICE_PROFILES)) {
    const slot=annexWritingTime(name);
    const s=home(name,slot.hour-1,59);
    assert.equal(annexDiarySchedule(s,name).remaining,1,name);
    assert.equal(annexViewData(s).note,null,name);
    s.clock.elapsedMinutes++;
    const first=archiveAnnexDiary(s).entry;
    assert.equal(first.time,slot.period,name);
    assert.equal(first.writtenAt,slot.time,name);
    setAnnexTimeOverride(s,'night-rain');
    s.clock.elapsedMinutes+=1440+15;
    assert.equal(archiveAnnexDiary(s).entry.writtenAt,slot.time,name);
    assert.ok(validAnnex(s.tower.yard.annex));
    times.add(slot.time);
  }
  assert.deepEqual([...times].sort(),['07:00','13:00','22:00']);
});

for (const [mate,hour,stamp] of [['사현서',7,'아침 07:00'],['연혜성',13,'낮 13:00'],['모세',22,'밤 22:00']]) {
  test(mate+'의 '+stamp+' 정시에 수첩을 열지 않아도 한 번만 쓰고 재접속 때 다시 청구하지 않는다',async()=>{
    const s=home(mate,hour-1,59);
    s.player.sheet.relationships=mate+': 플레이어에게만 반말을 사용하지 않는다.';
    const {writer,requests}=harness(s);
    await writer.tick();
    assert.equal(requests.length,0);
    assert.equal(archiveAnnexDiary(s).ok,false);
    assert.throws(()=>claimAnnexNote(s));
    assert.throws(()=>saveAnnexDiaryReply(s,'아직 안 돼',{day:adventureDay(s.clock),partner:mate}));
    const before=structuredClone(s);
    s.clock.elapsedMinutes++;
    const now=structuredClone(s.clock);
    await Promise.all([writer.tick(before),writer.tick(),writer.tick()]);
    const [entry]=s.tower.yard.annex.diary;
    assert.deepEqual(s.clock,now);
    assert.equal(requests.length,1);
    assert.equal(requests[0].targetModel,'diary');
    assert.equal(requests[0].payload.today.time,stamp);
    assert.match(requests[0].payload.speaker.speech,/존댓말만/);
    assert.equal(entry.text,text);
    assert.ok(entry.fromAi && entry.autoId);
    assert.match(residenceDiaryView(s),new RegExp(stamp));
    validateRecord(s);
    const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
    const after=harness(loaded);
    await after.writer.tick();
    await after.writer.visit(entry);
    assert.equal(after.requests.length,0);
    loaded.clock.elapsedMinutes+=1440;
    await after.writer.tick();
    assert.equal(after.requests[0].payload.today.time,stamp);
    assert.equal(loaded.tower.yard.annex.diary.length,2);
  });
}

test('정시 전에는 지난 글만 읽을 수 있고 선물·답장·다시 받기를 열지 않는다',async()=>{
  const s=home('모세',22);
  const entry=archiveAnnexDiary(s).entry;
  s.clock.elapsedMinutes+=8*60;
  const v=annexViewData(s);
  assert.equal(v.note,null);
  assert.equal(v.diary[0].day,entry.day);
  const waiting=residenceDiaryView(s);
  assert.match(waiting,/매일 밤 22:00/);
  assert.match(waiting,/지난 일기 읽기/);
  const past=residenceDiaryView(s,{entryPartner:entry.partner,entryDay:entry.day});
  assert.ok(past.includes(entry.text));
  assert.match(past,/오늘로 돌아가기/);
  for (const html of [waiting,past]) assert.doesNotMatch(html,/data-diary-visit|annex-diary-reroll|data-diary-draft|data-act="annex-note"/);
  saveAnnexAiVoice(s,{quote:'좋은 아침이에요.',lines:['잘 주무셨나요?'],noteText:'아침에 보내는 편지예요.'});
  assert.equal(s.tower.yard.annex.aiVoice.noteText,null);
  assert.equal(archiveAnnexDiary(s).entry,null);
  assert.equal(s.tower.yard.annex.diary.length,1);
  assert.throws(()=>claimAnnexNote(s));
  const {writer,requests}=harness(s);
  await writer.reroll(entry);
  assert.equal(requests.length,0);
});

test('실패·잘못된 말투·모델 미연결 때 정시에 저장한 기본 글을 지키고 다시 받기는 명시적으로만 한다',async()=>{
  for (const mode of ['error','bad','register','off']) {
    const s=home('사현서',7);
    s.player.sheet.relationships='사현서: 플레이어에게만 반말을 사용하지 않는다.';
    const expected=annexViewData(s).note.text;
    const {writer,requests}=harness(s,{respond:()=>{
      assert.equal(s.tower.yard.annex.diary[0].text,expected);
      if (mode==='error') throw Error('offline');
      if (mode==='bad') return {text:'bad'};
      return letter('사현서','오늘 하루는 어땠어? 잘 지냈어?');
    },selectModel:()=>({ready:mode!=='off',fallbackOnly:mode==='off'})});
    await writer.tick();
    const entry=s.tower.yard.annex.diary[0];
    assert.equal(entry.fromAi,false);
    assert.equal(entry.text,expected);
    assert.match(expected,/요[.!]/);
    writer.reset();
    await writer.visit(entry);
    await writer.tick();
    assert.equal(requests.length,mode==='off' ? 0 : 1);
    saveAnnexAiVoice(s,{quote:'어서 와요.',lines:['오셨군요.'],noteText:'다른 글이 들어왔어요.'});
    assert.equal(s.tower.yard.annex.diary[0].text,expected);
    const loaded=restoreRecord(structuredClone(s));
    const again=harness(loaded);
    await again.writer.tick();
    assert.equal(again.requests.length,0);
    assert.ok(await again.writer.reroll(entry));
    assert.equal(again.requests.length,1);
    assert.equal(loaded.tower.yard.annex.diary[0].text,text);
  }
});

test('밤을 건너뛰는 확정된 장면은 출발일의 일기로 남고 다음 날 밤까지 기다린다',async()=>{
  const s=home('모세',21,59);
  correctWorldClock(s,{date:'2027-12-31',time:'21:59'});
  const previous=structuredClone(s);
  previous.pendingReply={id:'waiting'};
  const {writer,requests}=harness(s);
  s.clock.elapsedMinutes+=10*60+1;
  assert.equal(worldTime(s).time,'08:00');
  await writer.tick(previous);
  await writer.tick(previous);
  assert.equal(requests.length,1);
  const [entry]=s.tower.yard.annex.diary;
  assert.equal(entry.day,adventureDay(s.clock)-1);
  assert.equal(entry.writtenAt,'22:00');
  assert.equal(requests[0].payload.today.date,'12월 31일 (금)');
  assert.equal(requests[0].payload.today.time,'밤 22:00');
  assert.equal(entry.text,text);
  assert.equal(annexViewData(s).note,null);
  assert.equal(previous.tower.yard.annex,undefined);
  s.clock.elapsedMinutes+=14*60;
  await writer.tick();
  assert.equal(requests[1].payload.today.date,'1월 1일 (토)');
  assert.equal(requests[1].payload.today.time,'밤 22:00');
  validateRecord(s);
});

test('하루를 넘는 이동 중에는 출발일과 도착일만 차례로 작성하고 과거 글을 대량 요청하지 않는다',async()=>{
  const s=home('연혜성',12,55);
  const before=structuredClone(s);
  s.clock.elapsedMinutes+=5*1440+15;
  const {writer,requests}=harness(s);
  await writer.tick(before);
  const today=adventureDay(s.clock);
  assert.deepEqual(s.tower.yard.annex.diary.map(e=>[e.day,e.fromAi]),[[today-5,true],[today,true]]);
  assert.equal(requests.length,2);
  assert.ok(requests.every(r=>r.payload.today.time==='낮 13:00'));
  validateRecord(s);
});

test('늦게 열거나 다시 받아도 정시의 날짜·시각·날씨를 사용하며 실제 시계는 유지한다',async()=>{
  const s=home('사현서',7);
  s.place='bellgate';
  correctWorldClock(s,{date:'2028-02-29',time:'07:00'});
  const expected=worldWeather(s).label;
  s.clock.elapsedMinutes+=16*60;
  const original=structuredClone(s.clock);
  const {writer,requests}=harness(s);
  await writer.tick();
  await writer.reroll(s.tower.yard.annex.diary[0]);
  assert.equal(requests.length,2);
  for (const {payload} of requests) {
    assert.equal(payload.today.date,'2월 29일 (화)');
    assert.equal(payload.today.time,'아침 07:00');
    assert.equal(payload.today.weather,expected);
  }
  assert.deepEqual(s.clock,original);
});

test('대기 중인 장면·해금 전·혼자 살 때는 호출하지 않고 탑 안에서는 작성만 허용한다',async()=>{
  const s=home('사현서',7);
  const {writer,requests}=harness(s);
  s.pendingReply={id:'pending'};
  await writer.tick();
  assert.equal(dueAnnexDiaries(home(null,8)).length,0);
  const locked=home('사현서',8);
  locked.tower.clearedFloors=[];
  assert.equal(dueAnnexDiaries(locked).length,0);
  assert.equal(requests.length,0);
  delete s.pendingReply;
  s.place='tower1';s.tower.activeFloor=1;
  assert.equal(archiveAnnexDiary(s).ok,false);
  await writer.tick();
  assert.equal(requests.length,1);
  assert.equal(s.tower.yard.annex.diary[0].text,text);
  assert.throws(()=>claimAnnexNote(s));
});

test('대상·저장 성공 여부와 기존 기록을 확인한 뒤에만 요청하고 늦은 응답은 원래 기본 글에만 적용한다',async()=>{
  const s=home('사현서',7);
  const failed=harness(s,{update:async fn=>{fn(structuredClone(s));return false;}});
  await failed.writer.tick();
  assert.equal(failed.requests.length,0);
  const [job]=stageAnnexDiaries(s,null);
  const e=s.tower.yard.annex.diary[0];
  assert.ok(prepareAnnexDiaryRequest(s,job));
  assert.equal(prepareAnnexDiaryRequest(s,{...job,autoId:crypto.randomUUID()}),null);
  const copy=structuredClone(e);
  delete e.autoId;delete e.writtenAt;e.time='밤비';
  validateRecord(s);
  const loaded=harness(s);
  await loaded.writer.tick();
  assert.equal(loaded.requests.length,0);
  assert.equal(annexViewData(s).diary[0].time,'밤비');
  Object.assign(e,copy);
  for (const invalid of [{autoId:'x'},{time:'낮'},{writtenAt:'08:48'}]) {
    assert.equal(validAnnex({...s.tower.yard.annex,diary:[{...copy,...invalid}]}),false);
  }
  for (const mode of ['partner','slot','cancel','reply','claim','replaced']) {
    const current=home('사현서',7);
    let release;
    const {writer}=harness(current,{respond:()=>new Promise(resolve=>{release=resolve;})});
    const writing=writer.tick();
    await flush();
    const stored=current.tower.yard.annex.diary[0];
    if (mode==='partner') current.tower.yard.home.mate='남라온';
    if (mode==='slot') current.id+='-other';
    if (mode==='cancel') writer.reset();
    if (mode==='reply') saveAnnexDiaryReply(current,'기본 글에 답장했어.',stored);
    if (mode==='claim') claimAnnexNote(current,stored);
    if (mode==='replaced') stored.autoId=crypto.randomUUID();
    const original=structuredClone(current);
    release(letter('사현서'));
    await writing;
    assert.deepEqual(current,original,mode);
  }
});

test('다른 서신과 장면이 끝나면 재개하고 기다리는 사이에는 비용을 중복 발생시키지 않는다',async()=>{
  const s=home('연혜성',13);
  let busy=true,complete;
  const {writer,requests}=harness(s,{selectModel:()=>({busy,ready:!busy}),respond:()=>new Promise(resolve=>{complete=resolve;})});
  const writing=writer.tick();
  await flush();
  assert.equal(requests.length,0);
  assert.equal(s.tower.yard.annex.diary.length,1);
  busy=false;
  for (let i=0;!complete && i<30;i++) await new Promise(resolve=>setTimeout(resolve,50));
  s.pendingReply={id:'in-progress'};
  complete(letter('연혜성'));
  await flush();
  assert.equal(s.tower.yard.annex.diary[0].fromAi,false);
  delete s.pendingReply;
  await writing;
  assert.equal(requests.length,1);
  assert.equal(s.tower.yard.annex.diary[0].fromAi,true);
});

test('다른 장면의 잠금 해제 중 도착한 AI 본문은 최신 기록에만 적용한다',async()=>{
  for (const mode of ['normal','reset','switch','answered']) {
    const s=home('연혜성',13);
    const answer=Promise.withResolvers(),released=Promise.withResolvers();
    let busy=false,waits=0;
    let store={afterReply(slot,work){
      assert.equal(slot,s.id);
      if (!busy) return work();
      waits++;
      return released.promise.then(work);
    }};
    const {writer,requests}=harness(s,{getStore:()=>store,respond:()=>answer.promise});
    const writing=writer.tick();
    await flush();
    assert.equal(requests.length,1);
    busy=true;
    answer.resolve(letter('연혜성'));
    await flush();
    const entry=s.tower.yard.annex.diary[0];
    assert.equal(entry.fromAi,false);
    assert.equal(waits,1);
    if (mode==='reset') writer.reset();
    if (mode==='switch') store={};
    if (mode==='answered') saveAnnexDiaryReply(s,'이미 답장했어요.',entry);
    s.ui.draft='기다리는 동안 작성한 초안';
    const before=structuredClone(s);
    released.resolve();
    await writing;
    if (mode==='normal') assert.equal(s.tower.yard.annex.diary[0].text,text);
    else assert.deepEqual(s,before);
    assert.equal(s.ui.draft,'기다리는 동안 작성한 초안');
    assert.equal(requests.length,1);
  }
});

test('잠금 해제를 확인하지 못하면 자동 서신을 청구하지 않고 나중에 한 번만 다시 확인한다',async()=>{
  const s=home('모세',22);
  let open=false;
  const store={afterReply:async(slot,work)=>open && work()};
  const {writer,requests}=harness(s,{getStore:()=>store});
  const before=structuredClone(s);
  await writer.tick();
  assert.equal(requests.length,0);
  assert.deepEqual(s,before);
  open=true;
  await writer.tick();
  await writer.tick();
  assert.equal(requests.length,1);
  assert.equal(s.tower.yard.annex.diary.length,1);
});
