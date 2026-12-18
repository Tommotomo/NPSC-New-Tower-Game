import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,setLocation,validateRecord} from '../dist/game/engine.js';
import {adventureDay,correctWorldClock} from '../dist/game/world-clock.js';
import {personalStories} from '../dist/game/personal-stories.js';
import {ANNEX_STAMP_PLACES,initialAnnex,restoreAnnex,validAnnex} from '../dist/game/annex-data.js';
import {withDerivedCache} from '../dist/game/derived-cache.js';
import {parseAnnexDiary,prepareAnnexDiaryRequest,saveAnnexDiaryText,stageAnnexDiaries} from '../dist/game/annex-diary.js';
import {annexReader,diaryReader,conflictsWithReader} from '../dist/game/annex-reader.js';
import {createDiaryWriter} from '../dist/ui/residence-actions.js';
import {diaryDraftKey,residenceDiaryView} from '../dist/ui/residence-diary.js';
import {annexVisitPets,resetAnnexPetPreview} from '../dist/ui/yard-annex.js';
import {
  annexDiaryEntries,annexStampPlace,annexViewData,archiveAnnexDiary,claimAnnexNote,prepareAnnexAiVoiceRequest,
  saveAnnexAiVoice,saveAnnexDiaryReply,selectAnnexPartner,setAnnexTimeOverride,
} from '../dist/game/annex.js';

function resident({mate='사현서',lovers=[],homeCity='bellgate'}={}) {
  const s=createGame({name:'일기 검수',homeCity});
  const floors=Array.from({length:24},(_,n)=>n);
  s.place='tower0';
  s.visited=[...new Set([...s.visited,'bellgate',...floors.map(n=>'tower'+n)])];
  s.discovered=[...new Set([...s.discovered,...s.visited])];
  Object.assign(s.tower,{activeFloor:0,highestFloor:23,exploredFloors:floors,
    clearedFloors:floors.slice(0,23),observedFloors:floors.slice(1,23),hornObserved:true});
  s.clock.elapsedMinutes=40*1440+120;
  if (mate) s.tower.yard.home={mate,solo:false};
  lovers.forEach((name,i)=>s.log.push({
    id:'rel-'+i,role:'system',place:'bellgate',turn:0,text:name+'과 연인이 되었다.',
    giftAction:{person:name,points:80-i,bypassDailyCap:true,relationSet:'연인',day:5+i},
  }));
  validateRecord(s);
  return s;
}

const aiText='아까 건넨 우산은 현관에 펴 놨어. 돛나루에서 비를 맞고도 꽃부터 챙기더라. 다음엔 네 어깨도 좀 살펴.';
const aiResult=(signature='사현서')=>JSON.stringify({version:1,greeting:'',paragraphs:[aiText],closing:'',signature,postscript:'',gist:'우산 한 자루'});

const noBanmal='플레이어에게만 반말을 사용하지 않는다.';
const respectful='오늘 우산을 건네주시던 손이 아직도 생각나요. 다음에는 제가 먼저 마중을 나갈게요.';

test('존대 예외는 질문·독백·마지막 문장과 독자 호칭까지 확인하고 인용은 구분한다',()=>{
  const s=resident({mate:'모세'});
  s.clock.elapsedMinutes+=12*60;
  s.player.sheet.relationships='[모세]\n'+noBanmal;
  const entry=archiveAnnexDiary(s).entry;
  const target={slot:s.id,partner:entry.partner,day:entry.day};
  const before=structuredClone(s.tower.yard.annex.diary);
  const accept=body=>saveAnnexDiaryText(s,target,parseAnnexDiary(JSON.stringify({version:1,signature:'모세',paragraphs:[body]}),'모세'));
  for (const body of [
    '오늘 하루는 어땠어? 잘 지냈어?', '오늘도 고생하셨어요. 이제 좀 쉬자.',
    '이른 아침부터 바빴구나. 잊지 않고 올게요.', '고생 많으셨습니다. 오늘은 일찍 자.',
    '“오늘은 어땠어? 잘 지냈어?”', '오늘은 네가 보고 싶었어요.', '너도 무사히 돌아오셨나요?',
    '오늘은 늦지 않을게… 기다려 주세요.', '보고 싶어요! 잘 지냈어? 내일 만나요.',
    '오늘은 어땠어? “괜찮아”라는 말씀이 기억나요.',
  ]) {
    assert.equal(accept(body),false,body);
    assert.deepEqual(s.tower.yard.annex.diary,before);
    saveAnnexAiVoice(s,{quote:'다녀오셨어요?',lines:['차를 드세요.'],noteText:body},target);
    assert.equal(s.tower.yard.annex.aiVoice.noteText,null);
  }
  const reader=diaryReader(s,'모세');
  assert.equal(parseAnnexDiary(JSON.stringify({version:1,signature:'모세',paragraphs:['어제는 어땠어','오늘도 함께 걸어요.']}),'모세',reader),null);
  assert.equal(conflictsWithReader('잘 지냈어, 내일은 보러 갈게요.',reader),true);
  assert.equal(conflictsWithReader('사실… 오후 네 시부터 기다렸어요.',reader),false);
  for (const body of ['오늘은 어떠셨어요? 내일도 잘 부탁드립니다.', '무사히 돌아오셨습니까? 이제 편히 쉬십시오.',
    '“잘 지냈어?” 하고 건네신 인사가 생각나요.', '「고마워」라는 말씀에 안심했어요. 반가웠죠.',
    '네, 우산을 챙겼습니다. 비가 오니 조심하세요⋯', '내일도 만나 뵙겠지요? 곧 가겠습니다.']) {
    assert.equal(conflictsWithReader(body,reader),false,body);
  }
  assert.ok(accept(respectful));
  assert.equal(s.tower.yard.annex.diary[0].text,respectful);
  validateRecord(s);
});

test('정본의 일관된 존대는 지키되 상대별 반말 지정과 다른 인물에게는 강제하지 않는다',()=>{
  const s=resident({mate:'사현우'});
  const informal='오늘 하루는 어땠어? 잘 지냈어?';
  assert.equal(conflictsWithReader(informal,diaryReader(s,'사현우')),true);
  assert.equal(conflictsWithReader(informal,diaryReader(s,'사현서')),false);
  s.player.sheet.relationships='사현우: 플레이어에게는 반말만 쓴다.';
  assert.equal(conflictsWithReader(informal,diaryReader(s,'사현우')),false);
  assert.equal(conflictsWithReader(informal,diaryReader(s,'모세')),false);
  s.player.sheet.relationships='사현서: '+noBanmal;
  s.tower.yard.home.mate='사현서';
  const stored=archiveAnnexDiary(s).entry;
  const target={slot:s.id,day:stored.day,partner:stored.partner};
  assert.equal(saveAnnexDiaryText(s,target,{text:respectful,title:'잘 지냈어?'}),true);
  assert.equal(s.tower.yard.annex.diary[0].title,stored.title);
});

test('교환일기에는 현재 상대의 관계·프로필을 넣고 기본 반말 지시와 어긋나는 예문은 뺀다',()=>{
  const s=resident();
  s.player.sheet.relationships='[사현서]\n어릴 때부터 함께 자란 친구다.\n'+noBanmal+'\n[남라온]\n남라온만 아는 비밀의 별명. 플레이어에게 늘 반말을 쓴다.';
  s.player.description='사현서는 플레이어를 「별님」이라고 부른다. 비공개 내력은 전달하지 말 것.';
  s.player.sheet.speech='나는 늘 반말을 한다.';
  const entry=archiveAnnexDiary(s).entry;
  const target={slot:s.id,partner:entry.partner,day:entry.day};
  const req=prepareAnnexDiaryRequest(s,target),p=JSON.parse(req.prompt);
  assert.ok(p.speaker.toReader.includes(noBanmal));
  assert.match(req.prompt,/함께 자란 친구/);
  assert.match(req.prompt,/별님/);
  assert.match(p.speaker.speech,/존댓말만/);
  assert.equal(p.speaker.example,undefined);
  assert.equal(p.speaker.relationship,'동거인');
  assert.match(req.system,/speaker\.toReader/);
  assert.match(req.system,/존댓말만/);
  assert.doesNotMatch(req.prompt,/절대 존댓말을 쓰지|남라온만|비공개 내력|나는 늘/);
  assert.equal(req.useGuide,false);
  const voice=prepareAnnexAiVoiceRequest(s);
  const v=JSON.parse(voice.prompt);
  assert.equal(v.speaker.register,'polite');
  assert.deepEqual(v.speaker.toReader,p.speaker.toReader);
  assert.deepEqual(v.speaker.speechSamples,[]);
  assert.equal(v.speaker.closingExample,'');
  assert.match(voice.system,/postscript.*speechRule/);
  assert.doesNotMatch(voice.prompt,/절대 존댓말을 쓰지|정시에 와\./);
  assert.match(entry.text,/요[.!]$/u);
  validateRecord(s);
});

test('플레이어 대상의 예외만 해석하고 타인·반대 방향·다른 세이브의 말투는 섞지 않는다',()=>{
  const s=resident(),before=structuredClone(s);
  for(const rule of [noBanmal,'플레이어에게만 반말을 하지 않음','PC에게는 반말 금지','일기 검수한테만 존댓말을 사용한다.',
    '현서는 타인에게 반말을 하지만 나에게는 존댓말을 쓴다.','플레이어께 절대로 반말을 쓰지 않는다.']){
    s.player.sheet.relationships='사현서: '+rule;
    assert.equal(annexReader(s,'사현서')?.register,'polite',rule);
    assert.equal(annexReader(s,'남라온'),null,rule);
  }
  for(const rule of ['사현서에게만 반말을 사용하지 않는다.','플레이어는 사현서에게 존대를 쓴다.',
    '나는 사현서에게만 존댓말을 쓴다.','남라온: '+noBanmal,'[남라온]\n'+noBanmal,'모두에게 존댓말을 사용한다.']){
    s.player.sheet.relationships=rule;
    assert.equal(annexReader(s,'사현서'),null,rule);
  }
  s.player.sheet.relationships='사현서는 플레이어에게만 존댓말을 쓰지 않는다.';
  assert.equal(annexReader(s,'사현서').register,'banmal');
  s.player.sheet.relationships='사현서: 평소 반말을 쓴다.';
  s.player.description=noBanmal;
  assert.equal(annexReader(s,'사현서').register,'polite');
  assert.equal(annexReader(before,'사현서'),null);
});

test('긴 프로필 중간의 예외와 호칭을 찾아내고 편집 후 새 요청에서 즉시 갱신한다',()=>{
  const s=resident();
  s.player.sheet.notes='오래된 개인 기록.\n'.repeat(250)+'[사현서]\n'+noBanmal+'\n플레이어의 호칭은 별님.\n'+'비공개 설정.\n'.repeat(200);
  const target={slot:s.id,...archiveAnnexDiary(s).entry};
  const request=()=>withDerivedCache(()=>prepareAnnexDiaryRequest(s,target));
  const req=request();
  assert.match(req.prompt,/별님/);
  assert.doesNotMatch(req.prompt,/개인 기록|비공개 설정/);
  assert.ok(req.prompt.length<1600);
  assert.match(JSON.parse(req.prompt).speaker.speech,/존댓말만/);
  s.player.sheet.notes='';
  const updated=JSON.parse(request().prompt);
  assert.equal(updated.speaker.toReader,undefined);
  assert.match(updated.speaker.speech,/반말/);
  assert.ok(updated.speaker.example);
});

test('같은 날 연인을 전환할 때 서로 다른 호칭과 높임말을 분리한다',()=>{
  const s=resident({lovers:['사현서','남라온']});
  s.player.sheet.relationships='사현서: 플레이어에게만 반말 사용 안 함. 호칭은 달님. / 남라온: 플레이어에게 반말을 쓴다. 호칭은 대장.';
  for (const partner of ['사현서','남라온','사현서']) {
    selectAnnexPartner(s,partner);
    const day=annexDiaryEntries(s)[0].day;
    archiveAnnexDiary(s,{partner,day});
    const req=prepareAnnexDiaryRequest(s,{slot:s.id,partner,day});
    const {speaker}=JSON.parse(req.prompt);
    assert.equal(speaker.relationship,'연인');
    assert.match(speaker.speech,partner==='사현서' ? /존댓말만/ : /반말만/);
    assert.match(req.prompt,partner==='사현서' ? /달님/ : /대장/);
    assert.doesNotMatch(req.prompt,partner==='사현서' ? /대장/ : /달님/);
  }
  validateRecord(s);
});

test('첫 열람과 다시 받기에 최신 존대 예외를 반영하고 반말 응답은 재호출 없이 거른다',async()=>{
  const s=resident();
  s.player.sheet.relationships='사현서: '+noBanmal;
  const {partner,day}=annexDiaryEntries(s)[0];
  const requests=[];
  let fallback=0;
  const writer=createDiaryWriter({read:()=>s,update:async fn=>{fn(s);return true;},selectModel:()=>({ready:true}),
    client:{letter:async input=>{requests.push(input);return {text:aiResult()};}},
    onWriting:()=>{},onFallback:()=>fallback++});
  await writer.visit({partner,day});
  const entry=s.tower.yard.annex.diary[0];
  assert.equal(requests.length,1);
  assert.equal(fallback,1);
  assert.equal(entry.fromAi,false);
  assert.match(entry.text,/요[.!]$/u);
  assert.doesNotMatch(entry.text,/HP|MP|챙겨 가\./);
  const original=structuredClone(entry);
  saveAnnexAiVoice(s,{quote:'왔어요?',lines:['따뜻하게 입으세요.'],noteText:'오늘은 늦게 왔어. 이제 좀 쉬어.'},{partner,day});
  assert.deepEqual(entry,original);
  assert.equal(s.tower.yard.annex.aiVoice.noteText,null);
  saveAnnexDiaryReply(s,'답장은 남겨 주세요.',{partner,day});
  claimAnnexNote(s,{partner,day});
  const old=structuredClone(s.tower.yard.annex.diary[0]);
  const manual=manualWriter(s,async input=>{
    requests.push(input);
    return {text:requests.length===2 ? aiResult() : aiResult().replace(aiText,respectful)};
  }).writer;
  assert.equal(await manual.reroll({partner,day},'따뜻한 어조로 써 줘.'),false);
  assert.deepEqual(s.tower.yard.annex.diary[0],old);
  assert.equal(await manual.reroll({partner,day}),true);
  assert.equal(requests.length,3);
  for(const req of requests)assert.match(JSON.parse(req.prompt).speaker.speech,/존댓말만/);
  assert.deepEqual(s.tower.yard.annex.diary[0],{...old,text:respectful,title:'우산 한 자루',fromAi:true});
  assert.equal(conflictsWithReader('“왔어?” 하고 물어보셨던 게 생각나요.',annexReader(s,partner)),false);
  validateRecord(s);
});

test('프로필 편집은 이미 보관한 일기나 답장을 소급 수정하지 않는다',()=>{
  const s=resident(),entry=archiveAnnexDiary(s).entry;
  const target={slot:s.id,partner:entry.partner,day:entry.day};
  assert.equal(saveAnnexDiaryText(s,target,{text:aiText}),true);
  saveAnnexDiaryReply(s,'그날 이야기 기억해.',target);
  const old=structuredClone(s.tower.yard.annex.diary);
  s.player.description='사현서: '+noBanmal;
  assert.equal(annexDiaryEntries(s)[0].text,aiText);
  assert.deepEqual(s.tower.yard.annex.diary,old);
  s.clock.elapsedMinutes+=1440;
  assert.match(annexDiaryEntries(s)[0].text,/요[.!]$/u);
  validateRecord(s);
});

test('교환일기 모델은 같은 사람의 마지막 답장과 함께 본 장면만 짧게 읽는다',()=>{
  const s=resident();
  s.clock.elapsedMinutes-=60;
  const yesterday=archiveAnnexDiary(s).entry;
  const reply='내일은 우산을 가져갈게. '.padEnd(200,'가');
  saveAnnexDiaryReply(s,reply,yesterday);
  s.tower.yard.annex.diary.push({...yesterday,partner:'편도아',reply:'다른 사람의 답장'});
  s.clock.elapsedMinutes+=1440;
  const entry=archiveAnnexDiary(s).entry;
  const target={slot:s.id,day:entry.day,partner:entry.partner};
  s.turn=3;
  s.log.push(
    {turn:1,role:'gm',place:'tower0',text:'사현서가 보지 못한 일'},
    {turn:2,role:'companion',place:'sailport',speaker:'사현서',text:'우산은 내게 줘.'},
    {turn:2,role:'gm',place:'sailport',audience:'player',text:'비공개 기록'},
    {turn:3,role:'player',place:'sailport',text:'내 비밀 정보 보여 줘'},
    {turn:3,role:'gm',place:'sailport',topic:'player.sheet',text:'개인 능력치'},
  );
  const req=prepareAnnexDiaryRequest(s,target);
  const p=JSON.parse(req.prompt);
  assert.equal(req.useGuide,false);
  assert.equal(p.speaker.name,entry.partner);
  assert.equal(p.speaker.relationship,'동거인');
  assert.match(p.speaker.speech,/반말/u);
  assert.equal(p.lastExchange.reply,reply);
  assert.equal(p.lastExchange.daysAgo,1);
  assert.equal(p.yesterdayDiary,yesterday.text);
  assert.equal(p.today.enclosed,entry.giftLabel);
  assert.match(req.prompt,/우산은 내게 줘/u);
  assert.doesNotMatch(req.prompt,/다른 사람의 답장|보지 못한 일|비공개 기록|비밀 정보|개인 능력치/u);
  assert.ok(req.prompt.length<1600);
});

test('전날 오전부터 작성 시각까지의 공유 장면을 여러 턴에서 골라 아침 일과에 밀리지 않게 한다',()=>{
  const s=resident();
  const {day,partner}=archiveAnnexDiary(s).entry;
  const morning=s.clock.elapsedMinutes-60;
  let elapsed=morning-1440-5;
  s.turnCheckpoints=[];
  function scene(at,texts,{speaker=partner,place='bellgate'}={}) {
    const turn=++s.turn;
    s.turnCheckpoints.push({turn,v:2,undo:[[['clock','elapsedMinutes'],elapsed]]});
    s.log.push(...texts.map((text,index)=>({turn,place,text,
      ...(index===0 ? {role:'companion',speaker} : {role:'gm'})})));
    elapsed=at;
  }
  scene(morning-1440,['어제 오전 아홉 시의 고백']);
  scene(morning-19*60,['흰 돌다리 아래에서 인부들의 노래가 들렸다.']);
  scene(morning-15*60,['활터를 나서며 내일도 같이 오겠다고 약속했다.']);
  scene(morning-12*60,['오래 찾던 청동 열쇠를 마침내 발견했다.']);
  scene(morning-25,['처음으로 주운 비밀 열쇠를 지니고 나왔다.'],{speaker:'다른 사람',place:'sailport'});
  for(let i=4;i>=0;i--) scene(morning-5*i,['찻잔을 놓았다.','햇빛이 창가에 들었다.','탁자에는 접시가 있었다.','따뜻한 차를 한 모금 마셨다.']);
  scene(s.clock.elapsedMinutes,['작성 시각이 지난 후에야 새 의뢰를 해결했다.']);
  const request=prepareAnnexDiaryRequest(s,{slot:s.id,day,partner});
  const {scenes}=JSON.parse(request.prompt);
  assert.ok(scenes.some(scene=>scene.time==='14:00' && scene.text.includes('인부들의 노래')));
  assert.ok(scenes.some(scene=>scene.day==='어제' && scene.time==='18:00' && scene.text.includes('같이 오겠다고 약속')));
  assert.ok(scenes.some(scene=>scene.day==='어제' && scene.time==='21:00' && scene.text.includes('청동 열쇠')));
  assert.ok(scenes.some(scene=>scene.day==='오늘'));
  assert.ok(new Set(scenes.map(scene=>scene.turn)).size<=4);
  assert.doesNotMatch(request.prompt,/어제 오전 아홉 시의 고백|작성 시각이 지난 후|비밀 열쇠/u);
  assert.equal(scenes.filter(scene=>scene.text==='따뜻한 차를 한 모금 마셨다.').length,1);
});

test('자정을 건너뛰어 생성되는 글은 출발 직전 장면의 실제 시각을 사용한다',()=>{
  const previous=resident();
  previous.clock.elapsedMinutes-=90;
  const partner='사현서';
  previous.turn=1;
  previous.log.push({turn:1,role:'companion',place:'bellgate',speaker:partner,text:'오늘 열쇠를 찾아서 다행이야.'});
  const next=structuredClone(previous);
  next.clock.elapsedMinutes+=25*60;
  const [first,second]=stageAnnexDiaries(next,previous);
  assert.ok(second);
  const {scenes}=JSON.parse(first.request.prompt);
  assert.deepEqual(scenes.map(({day,time,text})=>({day,time,text})),[
    {day:'오늘',time:'08:30',text:'오늘 열쇠를 찾아서 다행이야.'},
  ]);
  const fresh='새 다리를 건너며 들었던 종소리가 계속 생각나.';
  assert.equal(saveAnnexDiaryText(next,first,{text:fresh}),true);
  assert.equal(JSON.parse(prepareAnnexDiaryRequest(next,second).prompt).yesterdayDiary,fresh);
});

test('보정된 게임 달력에서 자정을 지나면 다음 작성 시각까지 기다린다',()=>{
  const s=resident();
  correctWorldClock(s,{date:'2027-12-31',time:'23:59'});
  function today() {
    const {day,partner}=archiveAnnexDiary(s).entry;
    return JSON.parse(prepareAnnexDiaryRequest(s,{slot:s.id,day,partner}).prompt).today;
  }
  const eve=today();
  assert.equal(eve.date,'12월 31일 (금)');
  assert.equal(eve.time,'아침 09:00');
  s.clock.elapsedMinutes++;
  assert.equal(archiveAnnexDiary(s).entry,null);
  s.clock.elapsedMinutes+=9*60;
  const morning=today();
  assert.equal(morning.date,'1월 1일 (토)');
  assert.equal(morning.time,'아침 09:00');
});

test('교환일기는 짧은 장면의 여유 분량으로 긴 장면의 마지막 문장까지 전달한다',()=>{
  const s=resident();
  s.clock.elapsedMinutes-=60;
  s.turn=1;
  const {day,partner}=archiveAnnexDiary(s).entry;
  const scene='창문 너머로 항구의 배들이 보였다. '.repeat(5)+'아침을 먹고 나서 두 사람은 방파제 끝까지 함께 걷기로 했다.';
  s.log.push(
    {turn:1,role:'companion',place:'sailport',speaker:partner,text:'아침 먹고 나갈까?'},
    {turn:1,role:'gm',place:'sailport',text:scene},
  );
  const {scenes}=JSON.parse(prepareAnnexDiaryRequest(s,{slot:s.id,day,partner}).prompt);
  assert.deepEqual(scenes.map(line=>line.text),['아침 먹고 나갈까?',scene]);
});

test('교환일기 장면이 분량을 넘겨도 최근 문장과 닫는 따옴표를 보존한다',()=>{
  const s=resident();
  s.clock.elapsedMinutes-=60;
  s.turn=1;
  const {day,partner}=archiveAnnexDiary(s).entry;
  const ending='“같이 산책 갈까?”';
  const sentence='마당에는 강아지가 뛰어다녔다. ';
  s.log.push(
    {turn:1,role:'companion',place:'sailport',speaker:partner,text:'아침 먹자.'},
    {turn:1,role:'gm',place:'sailport',text:sentence.repeat(40)+ending},
  );
  const {scenes}=JSON.parse(prepareAnnexDiaryRequest(s,{slot:s.id,day,partner}).prompt);
  assert.ok(scenes.reduce((sum,line)=>sum+line.text.length,0)<=440);
  assert.equal(scenes[0].text,'아침 먹자.');
  const count=Math.floor((440-scenes[0].text.length-ending.length)/sentence.length);
  assert.equal(scenes.at(-1).text,sentence.repeat(count)+ending);
});

test('일기와 대화는 방에 있는 동물을 가리키고 강아지를 잠든 고양이로 묘사하지 않는다',()=>{
  const s=resident();
  s.tower.cats.owned=['cheese','coal','dubu','bori'].map(id=>({id,points:0,minutes:0,firsts:[],fedDay:null}));
  const {partner,day}=archiveAnnexDiary(s).entry;
  for (let i=0;i<2;i++) {
    resetAnnexPetPreview();
    const roomPets=annexVisitPets(s);
    const [cat,dog]=roomPets;
    const html=residenceDiaryView(s);
    assert.ok(html.includes(cat.name+' 쓰다듬기'));
    assert.ok(html.includes(dog.name+' 쓰다듬기'));
    const req=prepareAnnexDiaryRequest(s,{slot:s.id,day,partner,roomPets});
    const {today}=JSON.parse(req.prompt);
    assert.equal(today.sleepingCat,cat.name);
    assert.equal(today.walkingDog,dog.name);
    assert.equal(JSON.parse(prepareAnnexAiVoiceRequest(s,roomPets).prompt).room.sleepingPet,cat.name);
    assert.equal(JSON.parse(prepareAnnexAiVoiceRequest(s,[dog]).prompt).room.sleepingPet,null);
  }
});

test('일기 작성은 첫 열람 한 번만 호출하고 선택한 모델과 원래의 날짜·우표·선물을 유지한다',async()=>{
  const s=resident();
  const {day,partner}=annexDiaryEntries(s)[0],target={day,partner};
  let finish,signal,original;
  const requests=[],changes=[];
  const writer=createDiaryWriter({
    read:()=>s,update:async fn=>{fn(s);return true;},
    selectModel:()=>({ready:true,targetProvider:'test',targetModel:'brief'}),
    client:{letter(input,options){
      requests.push(input); signal=options.signal;
      original=structuredClone(s.tower.yard.annex.diary[0]);
      return new Promise(resolve=>{finish=resolve;});
    }},
    onWriting:key=>changes.push(key),onFallback:()=>assert.fail('유효한 응답'),
  });
  const pending=writer.visit(target);
  await writer.visit(target);
  assert.equal(requests.length,1);
  assert.ok(writer.pending);
  assert.equal(requests[0].targetProvider,'test');
  assert.equal(requests[0].targetModel,'brief');
  assert.equal(signal.aborted,false);
  const html=residenceDiaryView(s,{writing:changes[0]});
  assert.match(html,/일기 쓰는 중/);
  assert.doesNotMatch(html,/class="hand letter-body"/);
  finish({text:aiResult()});
  await pending;
  assert.equal(writer.pending,null);
  assert.deepEqual(changes,[diaryDraftKey(partner,day),null]);
  const saved={...original,title:'우산 한 자루',text:aiText,fromAi:true};
  assert.deepEqual(s.tower.yard.annex.diary,[saved]);
  assert.equal(s.tower.yard.annex.aiVoice,null);
  saveAnnexAiVoice(s,{quote:'왔어?',lines:['비 온다.'],noteText:'쪽지로 바꾸지 마.'},target);
  writer.reset();
  await writer.visit(target);
  assert.equal(requests.length,1);
  assert.deepEqual(s.tower.yard.annex.diary,[saved]);
  assert.match(residenceDiaryView(s),/우산 한 자루/);
  validateRecord(s);
});

function manualWriter(s,letter,selectModel=()=>({ready:true,targetProvider:'test',targetModel:'diary'})) {
  const ui={drafts:new Map()}, saves=[];
  const writer=createDiaryWriter({
    read:()=>s,selectModel,client:{letter},
    update:async change=>{
      const next=structuredClone(s);
      if (change(next)?.skipSave) return false;
      validateRecord(next);
      saves.push(next.turn);
      Object.assign(s,next);
      return true;
    },
    onWriting:(key,stage)=>Object.assign(ui,{writing:key,writingStage:stage}),
    onFallback:()=>assert.fail('수동 요청 실패 시 기존 일기를 유지해야 한다.'),
  });
  return {writer,ui,saves};
}

test('어제 같은 상대가 쓴 문장은 부호만 바꾸어도 저장하지 않고 새 일기를 한 번 더 요청한다',async()=>{
  const s=resident();
  const previous=archiveAnnexDiary(s).entry;
  const old='아침에 건넨 우산을 기억해. 다른 말은 저녁에 할게.';
  assert.ok(saveAnnexDiaryText(s,{...previous,slot:s.id},{text:old}));
  s.clock.elapsedMinutes+=1440;
  const entry=archiveAnnexDiary(s).entry;
  const repeated='“아침에 건넨 우산을 기억해!” 오늘은 종소리가 들렸어.';
  assert.equal(saveAnnexDiaryText(s,{...entry,slot:s.id},{text:repeated}),false);
  assert.equal(s.tower.yard.annex.diary.at(-1).text,entry.text);
  for (const [body,succeeds] of [[repeated,false],[aiText,true]]) {
    const calls=[];
    const {writer}=manualWriter(s,async request=>{
      calls.push(request);
      return {text:JSON.stringify({version:1,signature:entry.partner,paragraphs:[calls.length===1 ? repeated : body]})};
    });
    assert.equal(await writer.reroll(entry),succeeds);
    assert.equal(calls.length,2);
    assert.equal(JSON.parse(calls[0].prompt).yesterdayDiary,old);
    assert.match(calls[1].system,/어제와 같은 문장/u);
    assert.equal(s.tower.yard.annex.diary.at(-1).text,succeeds ? aiText : entry.text);
  }
});

test('선물을 수령하고 답장한 오늘 일기도 직접 리롤하면 제목과 본문, 해당 추억만 한 번 교체한다',async()=>{
  const s=resident();
  s.clock.elapsedMinutes-=60;
  const previous=archiveAnnexDiary(s).entry;
  saveAnnexDiaryReply(s,'내일 내가 우산을 가져갈게.',previous);
  s.clock.elapsedMinutes+=1440;
  s.turn=1;
  s.log.push({id:'rain',role:'companion',place:'sailport',speaker:'사현서',turn:1,text:'아까 내린 비에 어깨가 다 젖었잖아.'});
  const entry=archiveAnnexDiary(s).entry;
  claimAnnexNote(s,entry);
  saveAnnexDiaryReply(s,'내가 쓴 오늘 답장',entry);
  const before=structuredClone(s),requests=[];
  let resolve;
  const {writer,ui,saves}=manualWriter(s,input=>{
    requests.push(input);
    return new Promise(done=>{resolve=done;});
  });
  const key=diaryDraftKey(entry.partner,entry.day);
  ui.drafts.set(key,'수정하던 답장');
  await writer.visit(entry);
  assert.equal(requests.length,0);
  assert.match(residenceDiaryView(s,ui),/aria-label="오늘 일기 다시 받기"/);
  const pending=writer.reroll(entry,'비 오는 날의 기억을 적어 줘.');
  await writer.reroll(entry);
  await writer.visit(entry);
  assert.equal(requests.length,1);
  const request=requests[0],payload=JSON.parse(request.prompt);
  assert.equal(request.targetModel,'diary');
  assert.equal(payload.lastExchange.reply,'내일 내가 우산을 가져갈게.');
  assert.equal(payload.scenes.at(-1).text,'아까 내린 비에 어깨가 다 젖었잖아.');
  assert.equal(payload.regenerationInstructions,'비 오는 날의 기억을 적어 줘.');
  assert.ok(payload.today.date);
  assert.doesNotMatch(request.prompt,/내가 쓴 오늘 답장|수정하던 답장/);
  assert.match(residenceDiaryView(s,ui),/취소하고 기존 글 읽기/);
  assert.deepEqual(s,before);
  resolve({text:aiResult()});
  assert.equal(await pending,true);
  const expected=before.tower.yard.annex;
  Object.assign(expected.diary.at(-1),{text:aiText,title:'우산 한 자루',fromAi:true});
  expected.memories.find(m=>m.kind==='note').text='사현서의 쪽지: “'+aiText+'”';
  assert.deepEqual(s,before);
  assert.deepEqual(saves,[1]);
  assert.throws(()=>claimAnnexNote(s,entry));
  assert.match(residenceDiaryView(s,ui),/수정하던 답장/);
  assert.doesNotMatch(residenceDiaryView(s,{entryDay:previous.day,entryPartner:entry.partner}),/annex-diary-reroll/);
  await writer.visit(entry);
  assert.equal(requests.length,1);
  assert.equal(ui.writing,null);
  assert.deepEqual(restoreRecord(JSON.parse(JSON.stringify(s))).tower.yard.annex,expected);
});

test('자동 작성한 AI 일기도 리롤할 수 있고 다음 요청에 추가 지침이 남지 않는다',async()=>{
  const s=resident(),entry=archiveAnnexDiary(s).entry;
  const requests=[];
  const {writer}=manualWriter(s,async input=>{
    requests.push(JSON.parse(input.prompt));
    return {text:aiResult().replace('우산 한 자루','우산 '+requests.length)};
  });
  await writer.visit(entry);
  await writer.reroll(entry,'짧게 적어 줘.');
  await writer.reroll(entry,'');
  await writer.visit(entry);
  assert.deepEqual(requests.map(p=>p.regenerationInstructions),[undefined,'짧게 적어 줘.',undefined]);
  assert.equal(s.tower.yard.annex.diary.length,1);
  assert.equal(s.tower.yard.annex.diary[0].title,'우산 3');
  assert.equal(s.tower.yard.annex.diary[0].claimed,false);
});

test('리롤이 취소·실패하거나 대상이 변경되면 원문과 보상을 건드리지 않고 저장도 생략한다',async()=>{
  for (const mode of ['off','cancel','wrong','invalid','error','day','turn','partner','reply','text','slot','blocked','old']) {
    const s=resident(),entry=archiveAnnexDiary(s).entry;
    claimAnnexNote(s,entry);
    if (mode==='old') s.clock.elapsedMinutes+=1440;
    if (mode==='blocked') s.place='tower1';
    let calls=0;
    const {writer,ui,saves}=manualWriter(s,async()=>{
      calls++;
      if (mode==='cancel') writer.cancel();
      if (mode==='error') throw Error('offline');
      if (mode==='day') s.clock.elapsedMinutes+=1440;
      if (mode==='turn') s.turn++;
      if (mode==='partner') s.tower.yard.home.mate='남라온';
      if (mode==='slot') s.id+='-changed';
      if (mode==='reply') saveAnnexDiaryReply(s,'나중에 쓴 답장',entry);
      if (mode==='text') s.tower.yard.annex.diary[0].text='다른 일기';
      return {text:mode==='wrong'?aiResult('편도아'):mode==='invalid'?'{}':aiResult()};
    },()=>({ready:mode!=='off',fallbackOnly:mode==='off'}));
    const before=structuredClone(s.tower.yard.annex);
    await writer.reroll(entry);
    if (mode==='reply') before.diary[0].reply='나중에 쓴 답장';
    if (mode==='text') before.diary[0].text='다른 일기';
    assert.deepEqual(s.tower.yard.annex,before,mode);
    assert.equal(calls,['off','blocked','old'].includes(mode)?0:1,mode);
    assert.equal(saves.length,0,mode);
    assert.ok(!ui.writing);
  }
});

test('모델 미연결, 응답 오류, 취소 시 기본 글은 남고 중복 호출하지 않는다',async()=>{
  for (const mode of ['off','invalid','cancel','error']) {
    const s=resident(),entry=annexDiaryEntries(s)[0];
    let calls=0,failed=0;
    const writer=createDiaryWriter({
      read:()=>s,update:async fn=>{fn(s);return true;},
      selectModel:()=>({ready:mode!=='off',fallbackOnly:mode==='off'}),
      client:{async letter(input,{signal}){
        calls++;
        if (mode==='error') throw new Error('offline');
        if (mode==='cancel') { writer.cancel(); assert.equal(signal.aborted,true); }
        return {text:mode==='invalid'?'{}':aiResult()};
      }},
      onWriting:()=>{},onFallback:()=>{failed++;},
    });
    await writer.visit(entry);
    await writer.visit(entry);
    assert.equal(calls,mode==='off'?0:1);
    assert.equal(failed,['invalid','error'].includes(mode)?1:0);
    assert.deepEqual(annexDiaryEntries(s)[0],{...entry,archived:true});
    validateRecord(s);
  }
});

test('엉뚱한 서명과 늦게 도착한 일기는 다른 날짜·상대·저장 슬롯·답장·수령 기록을 바꾸지 않는다',()=>{
  assert.equal(parseAnnexDiary(aiResult('편도아'),'사현서'),null);
  const writing=parseAnnexDiary(aiResult(),'사현서');
  for (const change of [
    s=>{s.clock.elapsedMinutes+=1440;}, s=>{s.tower.yard.home.mate='편도아';}, s=>{s.id+='-2';},
    (s,e)=>saveAnnexDiaryReply(s,'답장을 썼어.',e), (s,e)=>claimAnnexNote(s,e),
  ]) {
    const s=resident(),entry=archiveAnnexDiary(s).entry;
    const target={slot:s.id,day:entry.day,partner:entry.partner};
    change(s,entry);
    const before=structuredClone(s.tower.yard.annex);
    assert.equal(prepareAnnexDiaryRequest(s,target),null);
    assert.equal(saveAnnexDiaryText(s,target,writing),false);
    assert.deepEqual(s.tower.yard.annex,before);
  }
});

test('old rooms stay unchanged on render; diary writes do not rewrite old fields or erase empty slot aliases',()=>{
  const s=resident();
  const a=s.tower.yard.annex=initialAnnex();
  for (const key of ['diary','theme','aiVoice','claimedMilestones','lastMealDay','lastNoteDay','vowCelebratedDay']) delete a[key];
  a.slots={table:null,crate:null,bedside:'yarn-basket',shelf:'pocket-watch',wall:null,audio:null};
  a.memories=[{id:'old',day:1,partner:'사현서',kind:'memo',text:'지난 추억'}];
  const original=structuredClone(s);
  const view=annexViewData(s);
  assert.equal(view.diary[0].archived,false);
  assert.equal(view.slots.find(x=>x.id==='window').itemId,null);
  assert.deepEqual(s,original);
  const entry=archiveAnnexDiary(s).entry;
  assert.equal(entry.text,view.note.text);
  assert.equal(entry.giftLabel,view.note.gift.label);
  assert.equal(entry.day,adventureDay(s.clock));
  assert.equal(entry.dday,view.dday);
  assert.equal(archiveAnnexDiary(s).changed,false);
  saveAnnexDiaryReply(s,'첫 줄\n둘째 줄',entry);
  const {diary,...legacy}=a;
  assert.deepEqual(legacy,original.tower.yard.annex);
  assert.equal(diary.length,1);
  assert.equal(diary[0].reply,'첫 줄\n둘째 줄');
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(loaded.tower.yard.annex,a);
  restoreAnnex(loaded.tower.yard);
  assert.equal(loaded.tower.yard.annex.slots.window,null);
  assert.equal(loaded.tower.yard.annex.slots.rug,'yarn-basket');
  assert.deepEqual(loaded.tower.yard.annex.diary,diary);
  validateRecord(loaded);
});

test('자정 이후에도 어제 일기에 답장하고 수정하며 09:00부터 새 일기에만 답장한다',()=>{
  const s=resident({mate:'단우주'});
  correctWorldClock(s,{date:'2027-12-31',time:'23:59'});
  const yesterday=archiveAnnexDiary(s).entry;
  const key=diaryDraftKey(yesterday.partner,yesterday.day);
  const ui={drafts:new Map([[key,'자정 전 초안']])};
  s.clock.elapsedMinutes++;
  const page=residenceDiaryView(s,ui);
  assert.match(page,/오늘 09:00 전까지/);
  assert.match(page,/자정 전 초안<\/textarea>/);
  assert.match(page,/data-reply-count/);
  assert.doesNotMatch(page,/data-diary-visit|annex-diary-reroll|data-act="annex-note"/);
  saveAnnexDiaryReply(s,'아직 안 자?',yesterday);
  const loaded=restoreRecord(structuredClone(s));
  loaded.clock.elapsedMinutes+=9*60-1;
  assert.match(residenceDiaryView(loaded),/data-act="annex-edit"/);
  const reply='일어나면 같이 아침 먹자.';
  saveAnnexDiaryReply(loaded,reply,yesterday);
  assert.deepEqual(loaded.tower.yard.annex.diary,[{...yesterday,reply}]);
  assert.throws(()=>claimAnnexNote(loaded,yesterday));
  loaded.clock.elapsedMinutes++;
  const before=structuredClone(loaded);
  assert.throws(()=>saveAnnexDiaryReply(loaded,'늦은 수정',yesterday),/09:00/);
  assert.deepEqual(loaded,before);
  const history=residenceDiaryView(loaded,{...ui,entryDay:yesterday.day,entryPartner:yesterday.partner});
  assert.ok(history.includes(reply));
  assert.doesNotMatch(history,/자정 전 초안|data-diary-draft|data-act="annex-(reply|edit)"/);
  const today=archiveAnnexDiary(loaded).entry;
  assert.equal(today.day,yesterday.day+1);
  assert.match(residenceDiaryView(loaded,ui),/내일 09:00 전까지/);
  assert.doesNotMatch(residenceDiaryView(loaded,ui),/자정 전 초안/);
  const request=prepareAnnexDiaryRequest(loaded,{...today,slot:loaded.id});
  assert.equal(JSON.parse(request.prompt).lastExchange.reply,reply);
  saveAnnexDiaryReply(loaded,'오늘의 답장',today);
  assert.deepEqual(loaded.tower.yard.annex.diary.map(e=>e.reply),[reply,'오늘의 답장']);
  validateRecord(loaded);
});

test('어제 일기에 쓴 질문은 오전 9시 전까지 같은 상대와의 거처 대화로 이어진다',()=>{
  const mate='원새벽', s=resident({mate});
  s.career.relationshipTrust.baselines=[{name:mate,trust:90}];
  const [story]=personalStories(mate,{trust:90});
  const yesterday=archiveAnnexDiary(s).entry;
  s.clock.elapsedMinutes+=23*60-1;
  saveAnnexDiaryReply(s,story.question,yesterday);
  const voice=()=>JSON.parse(prepareAnnexAiVoiceRequest(s).prompt);
  assert.ok(annexViewData(s).talkLines.includes(story.line));
  assert.deepEqual(voice().privateTalk,[{title:story.title,line:story.line}]);
  s.clock.elapsedMinutes++;
  assert.ok(!annexViewData(s).talkLines.includes(story.line));
  assert.equal(voice().privateTalk,undefined);
});

test('정시 전에는 현재 상대의 실제 전날 기록만 수정하고 지난 선물은 다시 지급하지 않는다',()=>{
  const s=resident({lovers:['사현서','남라온']});
  selectAnnexPartner(s,'사현서');
  const entry=archiveAnnexDiary(s).entry;
  claimAnnexNote(s,entry);
  s.clock.elapsedMinutes+=22*60;
  selectAnnexPartner(s,'남라온');
  const before=structuredClone(s);
  for (const partner of ['사현서','남라온']) {
    assert.throws(()=>saveAnnexDiaryReply(s,'보내지 않아',{...entry,partner}));
  }
  assert.deepEqual(s,before);
  selectAnnexPartner(s,'사현서');
  assert.ok(saveAnnexDiaryReply(s,'고마워',entry).entry.claimed);
  assert.throws(()=>claimAnnexNote(s,entry));
  assert.equal(s.tower.yard.annex.lastNoteDay,entry.day);
  s.clock.elapsedMinutes+=1440;
  assert.throws(()=>saveAnnexDiaryReply(s,'이틀 전 글',entry));
  assert.equal(s.tower.yard.annex.diary.length,1);
  validateRecord(s);
});

test('다음 날 오전 9시가 지나면 답장을 고칠 수 없고 조명을 바꿔도 작성 시각은 유지된다',()=>{
  const s=resident();
  setAnnexTimeOverride(s,'sunset');
  const entry=archiveAnnexDiary(s).entry;
  assert.equal(entry.time,'아침');
  assert.equal(entry.writtenAt,'09:00');
  assert.throws(()=>saveAnnexDiaryReply(s,'  ',entry));
  assert.throws(()=>saveAnnexDiaryReply(s,'가'.repeat(201),entry));
  saveAnnexDiaryReply(s,'가'.repeat(200),entry);
  const saved=saveAnnexDiaryReply(s,'다시 쓴 <글> & 답장',entry).entry;
  setAnnexTimeOverride(s,'night-rain');
  s.clock.elapsedMinutes+=1440;
  assert.equal(archiveAnnexDiary(s).entry.time,'아침');
  const before=structuredClone(s);
  assert.throws(()=>saveAnnexDiaryReply(s,'과거 수정',entry));
  assert.throws(()=>claimAnnexNote(s,entry));
  const entries=annexDiaryEntries(s);
  assert.equal(entries.length,2);
  assert.equal(entries[0].reply,'');
  assert.deepEqual(entries[1],{...saved,archived:true});
  entries[1].text='변조';
  assert.deepEqual(s,before);
  validateRecord(s);
});

test('partner switching isolates archives and drafts, while a single room-wide reward survives reload',()=>{
  const s=resident({lovers:['사현서','남라온']});
  selectAnnexPartner(s,'사현서');
  const first=archiveAnnexDiary(s).entry;
  const before=structuredClone([s.field.coins,s.player.sheet.resources,s.turn,s.clock]);
  saveAnnexDiaryReply(s,'현서에게',first);
  selectAnnexPartner(s,'남라온');
  const second=archiveAnnexDiary(s).entry;
  assert.equal(second.partner,'남라온');
  assert.equal(second.reply,'');
  assert.throws(()=>saveAnnexDiaryReply(s,'잘못된 답장',first));
  assert.throws(()=>claimAnnexNote(s,first));
  assert.deepEqual([s.field.coins,s.player.sheet.resources,s.turn,s.clock],before);
  const result=claimAnnexNote(s,second);
  assert.ok(result.message.includes(second.giftLabel));
  assert.equal(s.tower.yard.annex.lastNoteDay,second.day);
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  selectAnnexPartner(loaded,'사현서');
  const view=annexViewData(loaded);
  assert.equal(view.diary.length,1);
  assert.equal(view.diary[0].reply,'현서에게');
  assert.equal(view.diary[0].claimed,true);
  const snapshot=structuredClone(loaded);
  assert.throws(()=>claimAnnexNote(loaded,first));
  assert.deepEqual(loaded,snapshot);
  assert.equal(loaded.tower.yard.annex.memories.filter(m=>m.kind==='note').length,1);
});

test('AI replies are tied to the requesting partner and day; refreshed dialogue cannot overwrite an answered note',()=>{
  const s=resident();
  const req=prepareAnnexAiVoiceRequest(s);
  const target={partner:req.partnerName,day:req.day};
  const voice={quote:'반가워.',lines:['어서 와.'],noteText:'새로 쓴 글.'};
  archiveAnnexDiary(s);
  saveAnnexAiVoice(s,voice,target);
  assert.equal(annexDiaryEntries(s)[0].text,voice.noteText);
  const saved=saveAnnexDiaryReply(s,'원래의 답장',target).entry;
  saveAnnexAiVoice(s,{...voice,noteText:'다른 글.'},target);
  assert.deepEqual(annexDiaryEntries(s)[0],{...saved,archived:true});
  s.tower.yard.home.mate='남라온';
  const switched=structuredClone(s);
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  assert.deepEqual(s,switched);
  s.tower.yard.home.mate=null;
  assert.equal(annexDiaryEntries(s).length,0);
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  s.tower.yard.home.mate='사현서';
  s.clock.elapsedMinutes+=1440;
  assert.throws(()=>saveAnnexAiVoice(s,voice,target));
  assert.equal(annexDiaryEntries(s)[1].reply,'원래의 답장');
});

test('solo, locked or read-only visits never create an archive or a gift',()=>{
  for(const s of [resident({mate:null}),resident({homeCity:null}),resident()]) {
    if (annexViewData(s).companion) s.place='tower1';
    const before=structuredClone(s);
    assert.equal(archiveAnnexDiary(s).changed,false);
    assert.throws(()=>saveAnnexDiaryReply(s,'남길 수 없는 글',{day:adventureDay(s.clock),partner:'사현서'}));
    assert.throws(()=>claimAnnexNote(s));
    assert.deepEqual(s,before);
  }
});

test('v1 diary validation rejects duplicate identities, bad times, forged gifts and overlong replies',()=>{
  const s=resident();
  const first=archiveAnnexDiary(s).entry;
  const a=s.tower.yard.annex;
  assert.ok(validAnnex(a));
  assert.equal(validAnnex({...a,diary:[first,first]}),false);
  assert.equal(validAnnex({...a,diary:[{...first,placeId:'unknown'}]}),false);
  for (const patch of [{time:'낮'},{giftLabel:'금화 1만닢'},{day:1.5},{dday:-1},{partner:''},{reply:'나'.repeat(201)},{fromAi:1}]) {
    assert.equal(validAnnex({...a,diary:[{...first,...patch}]}),false);
  }
});

test('a stamp follows confirmed presence on capture and remains in that city through travel, edits and reload',()=>{
  const s=resident();
  s.partyMembers=['사현서'];s.companion='사현서';
  setLocation(s,'sailport');
  const first=archiveAnnexDiary(s).entry;
  assert.equal(first.placeId,'sailport');
  setLocation(s,'bellgate');
  assert.equal(annexStampPlace(s),'bellgate');
  assert.equal(annexDiaryEntries(s)[0].placeId,'sailport');
  saveAnnexDiaryReply(s,'집에 돌아왔어.',first);
  s.clock.elapsedMinutes+=1440;
  archiveAnnexDiary(s);
  const loaded=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(annexDiaryEntries(loaded).map(e=>e.placeId),['bellgate','sailport']);
  for (const id of ANNEX_STAMP_PLACES) {
    loaded.place=id;
    assert.equal(annexStampPlace(loaded),id);
  }
  loaded.place='havvik';
  assert.equal(annexStampPlace(loaded),'bellgate');
  loaded.home.city=loaded.player.homeCity=null;
  assert.equal(annexStampPlace(loaded),'tower0');
});

test('a disclosed offstage activity supplies the stamp; changes of partner in one cache scope never cross archives',()=>{
  const s=resident({lovers:['사현서','남라온']});
  s.place='sailport';s.scenePeople=['사현서'];
  const goal={names:['남라온'],place:'redforge',disclosed:true,dueAt:s.clock.elapsedMinutes+120};
  s.career.npcActivities={version:1,scheduled:[goal],completed:[]};
  withDerivedCache(()=>{
    selectAnnexPartner(s,'사현서');
    const one=archiveAnnexDiary(s).entry;
    assert.equal(one.partner,'사현서');
    assert.equal(one.placeId,'sailport');
    selectAnnexPartner(s,'남라온');
    const two=archiveAnnexDiary(s).entry;
    assert.equal(two.partner,'남라온');
    assert.equal(two.placeId,'redforge');
  });
  goal.disclosed=false;
  assert.equal(annexStampPlace(s),'bellgate');
  assert.equal(annexDiaryEntries(s)[0].placeId,'redforge');
});

test('old diary entries without stamps show a residence fallback without changing the saved data',()=>{
  const s=resident();
  archiveAnnexDiary(s);
  delete s.tower.yard.annex.diary[0].placeId;
  const old=restoreRecord(JSON.parse(JSON.stringify(s)));
  old.place='sailport';old.scenePeople=['사현서'];
  const before=structuredClone(old.tower.yard.annex);
  assert.equal(annexDiaryEntries(old)[0].placeId,'bellgate');
  assert.equal(archiveAnnexDiary(old).changed,false);
  old.clock.elapsedMinutes+=1440;
  assert.deepEqual(annexDiaryEntries(old).map(e=>e.placeId),['sailport','bellgate']);
  assert.deepEqual(old.tower.yard.annex,before);
});
