import test from 'node:test';
import {setHousemate} from '../dist/game/yard.js';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {adventureDay,worldTime,worldWeather,correctWorldClock} from '../dist/game/world-clock.js';
import {annexDiarySchedule,annexWritingTime} from '../dist/game/annex-time.js';
import {ANNEX_VOICE_PROFILES} from '../dist/game/annex-voice.js';
import {towerNpcs} from '../dist/game/tower-npc-data.js';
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
  const s=home('연혜성',8,59);
  s.player.sheet.relationships='[사현서]\n플레이어에게만 반말을 사용하지 않는다.';
  s.ui.rpFocus=true;
  advanceScene(s,{kind:'act',text:'/관계 사현서 연인',expectedTurn:s.turn},true);
  assert.equal(needsSceneModel(s,s.pendingReply.id),false);
  finishScene(s,s.pendingReply.id);
  // 연인이 되어도 동거인은 직접 정한다. 안채와 뒤뜰은 동거인 한 사람만 따른다.
  assert.equal(annexViewData(s).companion.name,'연혜성');
  setHousemate(s,'사현서');
  assert.equal(annexViewData(s).companion.name,'사현서');
  assert.equal(worldTime(s).time,'08:59');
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
  assert.equal(today.time,'아침 09:00');
  const loaded=restoreRecord(structuredClone(s));
  const entry=annexViewData(loaded).diary[0];
  assert.equal(entry.fromAi,false);
  assert.match(entry.text,/요[.!]$/u);
  assert.doesNotMatch(entry.text,/지냈어|어땠어/);
  validateRecord(loaded);
});

test('모든 동거인이 조명·날짜·저장 슬롯과 무관하게 게임 시각 아침 09:00에 일기를 쓴다',()=>{
  const names=new Set([...Object.keys(ANNEX_VOICE_PROFILES),...towerNpcs.map(npc=>npc.name),'새로 등록한 동거인']);
  for (const name of names) {
    const slot=annexWritingTime(name);
    assert.deepEqual(slot,{period:'아침',hour:9,time:'09:00'},name);
    const s=home(name,8,59);
    assert.equal(annexDiarySchedule(s,name).remaining,1,name);
    assert.equal(annexDiarySchedule(s,name).due,false,name);
    assert.deepEqual(dueAnnexDiaries(s),[],name);
    assert.equal(annexViewData(s).note,null,name);
    s.clock.elapsedMinutes++;
    assert.equal(annexDiarySchedule(s,name).remaining,0,name);
    assert.equal(annexDiarySchedule(s,name).due,true,name);
    assert.equal(dueAnnexDiaries(s).length,1,name);
    const first=archiveAnnexDiary(s).entry;
    assert.equal(first.time,'아침',name);
    assert.equal(first.writtenAt,'09:00',name);
    assert.deepEqual(dueAnnexDiaries(s),[],name);
    setAnnexTimeOverride(s,'night-rain');
    s.clock.elapsedMinutes+=1440+15;
    assert.equal(archiveAnnexDiary(s).entry.writtenAt,'09:00',name);
    assert.ok(validAnnex(s.tower.yard.annex));
  }
});

for (const mate of ['사현서','연혜성','모세']) {
  const stamp='아침 09:00';
  test(mate+'의 '+stamp+' 정시에 수첩을 열지 않아도 한 번만 쓰고 재접속 때 다시 청구하지 않는다',async()=>{
    const s=home(mate,8,59);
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

test('08:59에 시작한 턴은 확정 뒤 한 번만 09:00 일기를 남긴다',async()=>{
  const s=home('모세',8,59);
  const {writer,requests}=harness(s);
  advanceScene(s,{kind:'act',text:'잠시 주변을 살핀다.',expectedTurn:s.turn},true);
  assert.equal(worldTime(s).time,'08:59');
  assert.ok(worldTime(s.pendingReply.scene).hour>=9);
  await writer.tick();
  assert.equal(requests.length,0);
  const before=structuredClone(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(annexDiarySchedule(s,'모세').due,true);
  const clock=structuredClone(s.clock);
  await writer.tick(before);
  await writer.tick(before);
  assert.equal(requests.length,1);
  assert.equal(requests[0].payload.today.time,'아침 09:00');
  assert.deepEqual(s.clock,clock);
  assert.deepEqual(s.tower.yard.annex.diary.map(e=>[e.day,e.writtenAt]),[[adventureDay(clock),'09:00']]);
  validateRecord(s);
});

test('어제 일기는 08:59까지 자동으로 보이고 09:00에 오늘 일기로 넘어간다',async()=>{
  const s=home('모세',9);
  const yesterday=archiveAnnexDiary(s).entry;
  s.clock.elapsedMinutes+=1440-1;
  assert.equal(worldTime(s).time,'08:59');
  assert.equal(annexViewData(s).note,null);
  for(const options of [{},{entryPartner:yesterday.partner,entryDay:yesterday.day}]) {
    const html=residenceDiaryView(s,options);
    assert.ok(html.includes(yesterday.text));
    assert.match(html,/data-diary-draft/);
    assert.doesNotMatch(html,/annex-diary-reroll|data-act="annex-note"/);
  }
  assert.throws(()=>claimAnnexNote(s));
  const {writer,requests}=harness(s);
  await writer.tick();
  await writer.reroll(yesterday);
  assert.equal(requests.length,0);
  const before=structuredClone(s);
  s.clock.elapsedMinutes++;
  await writer.tick(before);
  assert.equal(requests.length,1);
  assert.equal(annexViewData(s).diary[0].day,yesterday.day+1);
  assert.ok(residenceDiaryView(s).includes(text));
});

test('이전 시각이 찍힌 저장 기록을 덮어쓰지 않고 다음 일기부터 09:00에 쓴다',async()=>{
  for(const [mate,period,hour] of [['사현서','아침',7],['연혜성','낮',13],['모세','밤',22]]) {
    const s=home(mate,23);
    stageAnnexDiaries(s,null);
    const legacy=s.tower.yard.annex.diary[0];
    legacy.time=period;
    legacy.writtenAt=String(hour).padStart(2,'0')+':00';
    const original=structuredClone(legacy);
    validateRecord(s);
    const loaded=restoreRecord(structuredClone(s));
    const {writer,requests}=harness(loaded);
    await writer.tick();
    assert.equal(requests.length,0);
    assert.equal(annexViewData(loaded).diary[0].writtenAt,original.writtenAt);
    loaded.clock.elapsedMinutes+=10*60-1;
    assert.equal(worldTime(loaded).time,'08:59');
    await writer.tick();
    assert.equal(requests.length,0);
    const before=structuredClone(loaded);
    loaded.clock.elapsedMinutes++;
    await writer.tick(before);
    assert.equal(requests.length,1);
    assert.equal(requests[0].payload.today.time,'아침 09:00');
    const [prior,current]=loaded.tower.yard.annex.diary;
    assert.deepEqual(prior,original);
    assert.equal(current.writtenAt,'09:00');
    assert.equal(current.day,prior.day+1);
    validateRecord(loaded);
  }
});

test('오늘 작성 전에는 이틀 전 글을 읽되 선물·답장·다시 받기를 열지 않는다',async()=>{
  const s=home('모세',9);
  const entry=archiveAnnexDiary(s).entry;
  s.clock.elapsedMinutes+=2*1440-1;
  assert.equal(worldTime(s).time,'08:59');
  const v=annexViewData(s);
  assert.equal(v.note,null);
  assert.equal(v.diary[0].day,entry.day);
  const waiting=residenceDiaryView(s);
  assert.match(waiting,/매일 아침 09:00/);
  assert.match(waiting,/지난 일기 읽기/);
  const past=residenceDiaryView(s,{entryPartner:entry.partner,entryDay:entry.day});
  assert.ok(past.includes(entry.text));
  assert.match(past,/첫 화면으로/);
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
    const s=home('사현서',9);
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

test('연말에 09:00 직전을 건너뛴 장면은 출발일 일기를 남기고 새해 첫날 09:00까지 기다린다',async()=>{
  const s=home('모세',8,59);
  correctWorldClock(s,{date:'2027-12-31',time:'08:59'});
  const previous=structuredClone(s);
  previous.pendingReply={id:'waiting'};
  const newYear='창문을 열자 새해 첫 바람이 기분 좋게 불어왔어요.';
  const {writer,requests}=harness(s,{respond:({speaker,today})=>letter(speaker.name,
    today.date.startsWith('1월') ? newYear : text)});
  s.clock.elapsedMinutes+=1440;
  assert.equal(worldTime(s).time,'08:59');
  await writer.tick(previous);
  await writer.tick(previous);
  assert.equal(requests.length,1);
  const [entry]=s.tower.yard.annex.diary;
  assert.equal(entry.day,adventureDay(s.clock)-1);
  assert.equal(entry.writtenAt,'09:00');
  assert.equal(requests[0].payload.today.date,'12월 31일 (금)');
  assert.equal(requests[0].payload.today.time,'아침 09:00');
  assert.equal(entry.text,text);
  assert.equal(annexViewData(s).note,null);
  assert.equal(previous.tower.yard.annex,undefined);
  s.clock.elapsedMinutes++;
  await writer.tick();
  assert.equal(requests.length,2);
  assert.equal(requests[1].payload.today.date,'1월 1일 (토)');
  assert.equal(requests[1].payload.today.time,'아침 09:00');
  assert.equal(requests[1].payload.yesterdayDiary,text);
  assert.equal(s.tower.yard.annex.diary[1].text,newYear);
  validateRecord(s);
});

test('하루를 넘는 이동 중에는 출발일과 도착일만 차례로 작성하고 과거 글을 대량 요청하지 않는다',async()=>{
  const s=home('연혜성',8,55);
  const before=structuredClone(s);
  s.clock.elapsedMinutes+=5*1440+15;
  const {writer,requests}=harness(s);
  await writer.tick(before);
  const today=adventureDay(s.clock);
  assert.deepEqual(s.tower.yard.annex.diary.map(e=>[e.day,e.fromAi]),[[today-5,true],[today,true]]);
  assert.equal(requests.length,2);
  assert.ok(requests.every(r=>r.payload.today.time==='아침 09:00'));
  validateRecord(s);
});

test('늦게 열거나 다시 받아도 정시의 날짜·시각·날씨를 사용하며 실제 시계는 유지한다',async()=>{
  const s=home('사현서',9);
  s.place='bellgate';
  correctWorldClock(s,{date:'2028-02-29',time:'09:00'});
  const expected=worldWeather(s).label;
  s.clock.elapsedMinutes+=14*60;
  const original=structuredClone(s.clock);
  const {writer,requests}=harness(s);
  await writer.tick();
  await writer.reroll(s.tower.yard.annex.diary[0]);
  assert.equal(requests.length,2);
  for (const {payload} of requests) {
    assert.equal(payload.today.date,'2월 29일 (화)');
    assert.equal(payload.today.time,'아침 09:00');
    assert.equal(payload.today.weather,expected);
  }
  assert.deepEqual(s.clock,original);
});

test('대기 중인 장면·해금 전·혼자 살 때는 호출하지 않고 탑 안에서는 작성만 허용한다',async()=>{
  const s=home('사현서',9);
  const {writer,requests}=harness(s);
  s.pendingReply={id:'pending'};
  await writer.tick();
  assert.equal(dueAnnexDiaries(home(null,9)).length,0);
  const locked=home('사현서',9);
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
  const s=home('사현서',9);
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
    const current=home('사현서',9);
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
  const s=home('연혜성',9);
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
    const s=home('연혜성',9);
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
  const s=home('모세',9);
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
